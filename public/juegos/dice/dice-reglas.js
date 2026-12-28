// Reglas de «Ohara chan dice» (dueño 2026-12-25), sin nada de dibujo. Las usa la sala (cloudflare-juegos/) y el teléfono.
// Ohara chan escribe un patrón en la pizarra, se queda completo unos segundos, se borra y todos lo repiten a la vez. Un error o tardarse = un corazón menos. Gana el último en pie.
//   · Fácil: UN patrón que crece un paso por ronda (3, 4, 5…).   · Normal: el mismo patrón, dos pasos más por ronda (4, 6, 8…: medido
//     del original: ~250 ms por flecha al escribir y ~0.37 s por flecha para memorizar).
//   · Difícil: cada ronda un patrón nuevo, cada vez más largo.   · Extremo: como Difícil, más largo y casi sin tiempo para verlo.
//   · Sin límite de rondas. Si los últimos caen en la misma ronda = empate: juegan otra vez SOLO ellos, desde el principio, las veces
//     que haga falta hasta que quede uno.
//
// Contrato de un juego de mesa (lo que la sala le pide a cualquiera; ver cloudflare-juegos/README.md):
//   create(count, seed, now, options) → estado (JSON puro)      wakeAt(s)  → cuándo llamar a advance (ms), o null
//   move(s, seat, data, now) → ¿cambió algo?                    advance(s, now) → pasa a la fase que sigue
//   resume(s, now, pausedAt) → sigue después de una pausa       view(s) → lo que se manda a TODOS (nada secreto)
//   places(s) → null, o [{ seat, place, score }] cuando terminó
export const KEY = "dice", MIN = 2, MAX = 4;
export const PASOS = 4; // 0 arriba · 1 izquierda · 2 derecha · 3 abajo
/** La entrada: el barco, la capitana y un patrón de muestra (dice.js, `entrada`). Entre rondas de lo mismo es corta (`OTRA`). */
export const INTRO = 10600;
const OTRA = 3300, ANTES = 900, DESPUES = 2300, EMPATE = 4200, GRACIA = 450;
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Fácil y Normal: el MISMO patrón crece; Difícil y Extremo: uno nuevo cada ronda. */
export const MODES = ["facil", "normal", "dificil", "extremo"];
export const grows = (mode) => mode === "facil" || mode === "normal";
const TOPE = 30, L1 = (level) => level - 1; // TOPE: lo que cabe en la pizarra
/** Cuántos pasos trae cada ronda. */
export const largo = (mode, level) =>
  Math.min(TOPE, mode === "facil" ? 2 + level : mode === "normal" ? 2 + level * 2 : mode === "extremo" ? 5 + L1(level) * 2 : 4 + Math.floor(L1(level) * 1.5));
/** Cuánto tarda en escribirse cada flecha en la pizarra. */
export const pulso = (mode, level) =>
  mode === "facil" ? Math.max(320, 480 - L1(level) * 20) : mode === "normal" ? Math.max(230, 340 - L1(level) * 22) : mode === "extremo" ? Math.max(150, 260 - L1(level) * 20) : Math.max(200, 330 - L1(level) * 20);
/** Cuánto se queda el patrón completo antes de borrarse. */
export const estudio = (mode, level, n) =>
  mode === "facil" ? 1000 + n * 480 : mode === "normal" ? 400 + n * 370 : mode === "extremo" ? 500 + n * Math.max(110, 230 - L1(level) * 20) : 600 + n * Math.max(190, 310 - L1(level) * 20);
/** Cuánto tiempo hay para repetirlos, por paso. */
const porPaso = (mode, level) =>
  mode === "facil" ? Math.max(520, 880 - L1(level) * 26) : mode === "normal" ? Math.max(480, 840 - L1(level) * 32) : mode === "extremo" ? Math.max(400, 760 - L1(level) * 42) : Math.max(480, 860 - L1(level) * 34);
export const plazo = (s) => 1800 + s.seq.length * porPaso(s.mode, s.level);

export function create(count, seed, now, options) {
  const vidas = Math.min(3, Math.max(1, Math.trunc(options?.lives) || 3));
  // `round` nunca se repite (cada intento es uno distinto); `level` es la ronda que se enseña y vuelve a 1 en cada desempate.
  return { phase: "intro", at: now, until: now + INTRO, round: 0, level: 0, heat: 0, again: false, played: false, seq: [], beat: 0, study: 0, rng: seed >>> 0, over: false,
    mode: MODES.includes(options?.mode) ? options.mode : "dificil", vidas,
    players: Array.from({ length: count }, () => ({ lives: vidas, step: 0, last: -1, state: "ok", good: 0, took: 0, right: 0, ms: 0, out: 0, lost: false })) };
}
const alive = (s) => s.players.filter((p) => p.lives > 0);
export const wakeAt = (s) => (s.over ? null : s.phase === "play" ? s.until + GRACIA : s.until);

export function move(s, seat, data, now) {
  const p = s.players[seat], m = data?.m;
  // Se acepta un pelo antes: el reloj de cada teléfono no es exacto. Repetido o de otra ronda = se ignora.
  const open = s.phase === "play" || (s.phase === "show" && now >= s.until - GRACIA);
  if (!p || !open || p.state !== "ok" || data.r !== s.round || data.i !== p.step || !(Number.isInteger(m) && m >= 0 && m < PASOS)) return false;
  p.last = m; p.step += 1;
  if (m !== s.seq[p.step - 1]) p.state = "fail";
  else { p.good += 1; s.played = true; if (p.step === s.seq.length) { p.state = "done"; p.took = Math.max(0, now - s.at); } }
  if (s.phase === "play" && s.players.every((q) => q.state !== "ok")) s.until = Math.min(s.until, now + 350 - GRACIA);
  return true;
}

function show(s, now) {
  s.round += 1; if (!s.again) s.level += 1;
  const want = largo(s.mode, s.level); s.beat = pulso(s.mode, s.level);
  if (!grows(s.mode)) s.seq = []; // difícil y extremo: siempre uno nuevo, también si se repite la ronda por una pausa
  // Nunca tres iguales seguidos: no se distinguen.
  while (s.seq.length < want) { const m = Math.floor(next(s) * PASOS), n = s.seq.length; if (n > 1 && s.seq[n - 1] === m && s.seq[n - 2] === m) continue; s.seq.push(m); }
  for (const p of s.players) { p.step = p.good = p.took = 0; p.last = -1; p.lost = false; p.state = p.lives > 0 ? "ok" : "out"; }
  s.again = false; s.phase = "show"; s.at = now + ANTES; s.study = estudio(s.mode, s.level, s.seq.length); s.until = s.at + s.seq.length * s.beat + s.study;
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro" || s.phase === "empate") return show(s, now);
  if (s.phase === "show") { s.phase = "play"; s.at = s.until; s.until = s.at + plazo(s); return; }
  if (s.phase === "reveal") {
    const left = alive(s).length;
    if (left > 1) return show(s, now);
    // Se quedaron sin corazones a la vez: van de nuevo solo ellos. Si en todo el desempate nadie tocó nada (se fueron), ya no se repite.
    if (!left && (s.heat === 0 || s.played)) {
      for (const p of s.players) if (p.lost) { p.lives = s.vidas; p.out = 0; p.lost = false; p.state = "ok"; p.step = 0; }
      s.heat += 1; s.level = 0; s.seq = []; s.played = false; s.phase = "empate"; s.at = now; s.until = now + EMPATE; return;
    }
    s.phase = "over"; s.over = true; s.at = s.until = now; return;
  }
  for (const p of s.players) { p.right += p.good; p.ms += p.took; p.good = p.took = 0; if (p.state === "ok" || p.state === "fail") { p.state = "fail"; p.lost = true; p.lives -= 1; if (!p.lives) p.out = s.round; } }
  s.phase = "reveal"; s.at = now; s.until = now + DESPUES;
}
/** Después de una pausa. A media ronda se vuelve a enseñar desde el principio (en pausa se pudo memorizar) y lo que llevaban no cuenta. */
export function resume(s, now, pausedAt) {
  if (s.over) return;
  if (s.phase !== "show" && s.phase !== "play") { const d = Math.max(0, now - pausedAt); s.at += d; s.until += d; return; }
  for (const p of s.players) { p.step = p.good = p.took = 0; p.last = -1; p.state = p.lives > 0 ? "ok" : "out"; }
  s.again = true; s.phase = "intro"; s.at = now; s.until = now + OTRA;
}

export const view = ({ rng, ...s }) => s; // sin el azar: diría las rondas que vienen

/** Lugares: quien aguantó más; en la misma ronda, quien acertó más pasos y luego quien fue más rápido. */
export function places(s) {
  if (!s.over) return null;
  const rank = s.players.map((p, seat) => ({ seat, k: [p.lives > 0 ? Infinity : p.out, p.right, -p.ms], score: p.right }));
  rank.sort((a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return b.k[i] - a.k[i]; return a.seat - b.seat; });
  return rank.map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
