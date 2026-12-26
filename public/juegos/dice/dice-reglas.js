// Reglas de «Ohara chan dice» (dueño 2026-12-25), sin nada de dibujo. Las usa la sala (cloudflare-juegos/) y el teléfono.
// Ohara chan enseña unos pasos y los 4 los repiten a la vez. Un error o tardarse = una vida menos. Gana el último en pie.
//
// Contrato de un juego de mesa (lo que la sala le pide a cualquiera; ver cloudflare-juegos/README.md):
//   create(count, seed, now) → estado (JSON puro)      wakeAt(s)  → cuándo llamar a advance (ms), o null
//   move(s, seat, data, now) → ¿cambió algo?           advance(s, now) → pasa a la fase que sigue
//   view(s) → lo que se manda a TODOS (nada secreto)   places(s) → null, o [{ seat, place, score }] cuando terminó
export const KEY = "dice", MIN = 2, MAX = 4;
export const VIDAS = 3, PASOS = 4; // 0 arriba · 1 izquierda · 2 derecha · 3 abajo
const INTRO = 4200, ANTES = 900, DESPUES = 2300, GRACIA = 450, ULTIMA = 24;
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export const largo = (round) => Math.min(14, 3 + Math.floor((round - 1) * 0.75));
/** Cuánto dura cada paso que enseña, y cuánto tiempo hay para repetir. */
export const pulso = (round) => Math.max(330, 700 - (round - 1) * 38);
export const plazo = (round) => 1800 + largo(round) * Math.max(480, 860 - (round - 1) * 34);

export function create(count, seed, now) {
  return { phase: "intro", at: now, until: now + INTRO, round: 0, seq: [], beat: 0, rng: seed >>> 0, over: false,
    players: Array.from({ length: count }, () => ({ lives: VIDAS, step: 0, last: -1, state: "ok", right: 0, ms: 0, out: 0, lost: false })) };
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
  else { p.right += 1; if (p.step === s.seq.length) { p.state = "done"; p.ms += Math.max(0, now - s.at); } }
  if (s.phase === "play" && s.players.every((q) => q.state !== "ok")) s.until = Math.min(s.until, now + 350 - GRACIA);
  return true;
}

function show(s, now) {
  s.round += 1; s.beat = pulso(s.round); s.seq = [];
  // Nunca tres iguales seguidos: no se distinguen.
  while (s.seq.length < largo(s.round)) { const m = Math.floor(next(s) * PASOS), n = s.seq.length; if (n > 1 && s.seq[n - 1] === m && s.seq[n - 2] === m) continue; s.seq.push(m); }
  for (const p of s.players) { p.step = 0; p.last = -1; p.lost = false; p.state = p.lives > 0 ? "ok" : "out"; }
  s.phase = "show"; s.at = now + ANTES; s.until = s.at + s.seq.length * s.beat;
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro" || s.phase === "reveal") {
    if (s.phase === "reveal" && (alive(s).length < 2 || s.round >= ULTIMA)) { s.phase = "over"; s.over = true; s.at = s.until = now; return; }
    return show(s, now);
  }
  if (s.phase === "show") {
    s.phase = "play"; s.at = s.until; s.until = s.at + plazo(s.round);
    return;
  }
  for (const p of s.players) if (p.state === "ok" || p.state === "fail") { p.state = "fail"; p.lost = true; p.lives -= 1; if (!p.lives) p.out = s.round; }
  s.phase = "reveal"; s.at = now; s.until = now + DESPUES;
}

export const view = ({ rng, ...s }) => s; // sin el azar: diría las rondas que vienen

/** Lugares: quien aguantó más; en la misma ronda, quien acertó más pasos y luego quien fue más rápido. */
export function places(s) {
  if (!s.over) return null;
  const rank = s.players.map((p, seat) => ({ seat, k: [p.lives > 0 ? ULTIMA + 1 : p.out, p.lives, p.right, -p.ms], score: p.right }));
  rank.sort((a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return b.k[i] - a.k[i]; return a.seat - b.seat; });
  return rank.map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
