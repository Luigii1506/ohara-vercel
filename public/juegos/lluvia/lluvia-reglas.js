// Reglas de «Lluvia de tesoros» (dueño 2026-12-26), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Cuatro Ohara chan en la cubierta, cada una en su carril con una canasta en la cabeza. Del cielo caen monedas (1), gemas (3),
// estrellas (5) y bombas: la bomba quita 2 y marea un rato (no se puede mover ni atrapar). En un minuto gana quien junte más.
//   · A TODOS les cae lo mismo, a la misma hora y en el mismo lugar de su carril: nadie tiene un carril con más suerte.
//   · Cada carril tiene 3 lugares (izquierda, en medio, derecha). El teléfono manda a cuál se movió y a qué hora (la de la sala).
//   · Los niveles (1 Fácil … 4 Extremo) cambian qué tan seguido y qué tan rápido caen, cuántas bombas y cuántas caen juntas; dentro
//     del minuto todo va subiendo.
//   · Empate en primer lugar = desempate de 20 s SOLO para ellos, las veces que haga falta (máx. 3; si nadie juega, ya no se repite).
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "lluvia", MIN = 2, MAX = 4;
export const LUGARES = 3; // 0 izquierda · 1 en medio · 2 derecha
export const MONEDA = 0, GEMA = 1, ESTRELLA = 2, BOMBA = 3;
export const VALOR = [1, 3, 5, 0];
export const CASTIGO = 2, MAREO = 1600, DURA = 60000, DESEMPATE = 20000, SIGUE = 2600;
const INTRO = 4200, FIN = 2600, EMPATE = 4200, GRACIA = 320, ATRAS = 360, VISTA = 3600, BORRA = 1600, HEATS = 3;
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Cada nivel: [al empezar, al final del minuto]. gap = cada cuánto cae algo (ms) · fall = cuánto tarda en caer · bomb = qué parte son
 *  bombas · two = qué tan seguido caen dos a la vez (una casi siempre es bomba: hay que escoger). */
const NIVEL = {
  1: { gap: [950, 640], fall: [2100, 1550], bomb: [0.1, 0.2], two: [0, 0.12] },
  2: { gap: [820, 520], fall: [1850, 1300], bomb: [0.14, 0.25], two: [0.06, 0.24] },
  3: { gap: [700, 420], fall: [1600, 1080], bomb: [0.18, 0.3], two: [0.14, 0.34] },
  4: { gap: [590, 340], fall: [1400, 920], bomb: [0.22, 0.34], two: [0.22, 0.44] },
};
const mix = ([a, b], f) => a + (b - a) * f;
export function ritmo(level, f) {
  const c = NIVEL[level] ?? NIVEL[2], k = Math.min(1, Math.max(0, f));
  return { gap: Math.round(mix(c.gap, k)), fall: Math.round(mix(c.fall, k)), bomb: mix(c.bomb, k), two: mix(c.two, k) };
}
/** Qué tanto va del minuto (el desempate empieza ya rápido). */
const avance = (s, t) => (s.heat ? 0.6 + (0.4 * (t - s.at)) / DESEMPATE : (t - s.at) / DURA);
const tesoro = (s) => { const x = next(s); return x < 0.05 ? ESTRELLA : x < 0.23 ? GEMA : MONEDA; };

export function create(count, seed, now, options) {
  const level = [1, 2, 3, 4].includes(options?.level) ? options.level : 2;
  return { phase: "intro", at: now, until: now + INTRO, level, heat: 0, round: 0, played: false, over: false, rng: seed >>> 0, id: 0, next: 0, done: now, wait: 0, drops: [],
    players: Array.from({ length: count }, () => ({ slot: 1, score: 0, hs: 0, caught: 0, bombs: 0, lvl: 0, in: true, dizzy: 0, last: 0, hist: [[now, 1]] })) };
}
/** Dónde estaba a esa hora. */
function slotAt(p, t) { for (let i = p.hist.length - 1; i >= 0; i--) if (p.hist[i][0] <= t) return p.hist[i][1]; return p.hist[0][1]; }

export function wakeAt(s) {
  if (s.over) return null;
  if (s.phase !== "play") return s.until;
  let w = s.until + GRACIA;
  const open = s.drops.find((d) => !d.r); if (open) w = Math.min(w, open.at + GRACIA);
  if (s.next <= s.until - 250) w = Math.min(w, s.next - VISTA + 400); // pide más antes de que se vean
  return w;
}

/** `data` = { s: a qué lugar, t: a qué hora (la de la sala) }. Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat], to = data?.s;
  if (!p || s.phase !== "play" || !p.in || !Number.isInteger(to) || to < 0 || to >= LUGARES || to === p.slot) return false;
  let t = Number(data.t); if (!Number.isFinite(t)) t = now;
  t = Math.min(now, Math.max(t, now - ATRAS, s.done + 1, p.last));
  if (t < p.dizzy || t > s.until) return false; // mareada no se mueve
  p.slot = to; p.last = t; p.hist.push([t, to]); s.played = true;
  return true;
}

function spawn(s, now) {
  while (s.next <= now + VISTA && s.next <= s.until - 250) {
    const c = ritmo(s.level, avance(s, s.next)), a = Math.floor(next(s) * LUGARES), bomb = next(s) < c.bomb;
    s.drops.push({ id: ++s.id, at: s.next, f: c.fall, s: a, k: bomb ? BOMBA : tesoro(s) });
    if (next(s) < c.two) { let b = Math.floor(next(s) * (LUGARES - 1)); if (b >= a) b += 1; s.drops.push({ id: ++s.id, at: s.next, f: c.fall, s: b, k: bomb || next(s) >= 0.6 ? tesoro(s) : BOMBA }); }
    s.next += c.gap;
  }
}
/** Lo que cayó: 1 = la atrapó · 2 = le cayó la bomba · 0 = no. */
function land(s, d) {
  d.r = s.players.map((p) => {
    if (!p.in || d.at < p.dizzy || slotAt(p, d.at) !== d.s) return 0;
    if (d.k === BOMBA) { p.bombs += 1; p.dizzy = d.at + MAREO; if (s.heat) p.hs = Math.max(0, p.hs - CASTIGO); else p.score = Math.max(0, p.score - CASTIGO); return 2; }
    if (s.heat) p.hs += VALOR[d.k]; else p.score += VALOR[d.k];
    p.caught += 1; s.played = true; return 1;
  });
  s.done = d.at;
}
function play(s, now) {
  s.phase = "play"; s.round += 1; s.at = now; s.until = now + (s.heat ? DESEMPATE : DURA); s.drops = []; s.done = now; s.wait = 0;
  s.next = now + ritmo(s.level, avance(s, now)).fall + 600;
  for (const p of s.players) { p.dizzy = 0; p.last = now; p.hist = [[now, p.slot]]; if (p.in && s.heat) p.hs = 0; }
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro" || s.phase === "empate") return play(s, now);
  if (s.phase === "play") {
    for (const d of s.drops) if (!d.r && d.at + GRACIA <= now) land(s, d);
    for (const p of s.players) while (p.hist.length > 1 && p.hist[1][0] <= s.done) p.hist.shift();
    s.drops = s.drops.filter((d) => !d.r || d.at > now - BORRA);
    spawn(s, now);
    if (now >= s.until + GRACIA && s.drops.every((d) => d.r)) { s.phase = "fin"; s.at = now; s.until = now + FIN; }
    return;
  }
  // Se acabó el tiempo: ¿hay un primer lugar?
  const pts = (p) => (s.heat ? p.hs : p.score), live = s.players.filter((p) => p.in), top = Math.max(...live.map(pts)), tied = live.filter((p) => pts(p) === top);
  if (tied.length > 1 && s.heat < HEATS && (s.heat === 0 || s.played)) {
    for (const p of s.players) { p.in = tied.includes(p); if (p.in) p.lvl += 1; }
    s.heat += 1; s.played = false; s.phase = "empate"; s.at = now; s.until = now + EMPATE; return;
  }
  if (tied.length === 1) tied[0].lvl += 1;
  s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa todo sigue donde iba, con 3, 2, 1 (`wait`): lo que ya venía cayendo se queda arriba (`o` = dónde iba) hasta seguir. */
export function resume(s, now, pausedAt) {
  if (s.over) return;
  const d = Math.max(0, now - pausedAt);
  if (s.phase !== "play") { s.at += d; s.until += d; return; }
  const k = d + SIGUE; s.at += k; s.until += k; s.next += k; s.done += k; s.wait = now + SIGUE;
  for (const x of s.drops) { if (!x.r && pausedAt > x.at - x.f) x.o = Math.round(((pausedAt - x.at + x.f) / x.f) * 100) / 100; x.at += k; }
  for (const p of s.players) { if (p.dizzy) p.dizzy += k; p.last += k; for (const h of p.hist) h[0] += k; }
}

export const view = ({ rng, ...s }) => ({ ...s, players: s.players.map(({ hist, ...p }) => p) }); // sin el azar ni el historial

/** Lugares: más puntos; en empate, quien llegó más lejos en los desempates, luego su último desempate, luego lo atrapado y menos bombas. */
export function places(s) {
  if (!s.over) return null;
  const rank = s.players.map((p, seat) => ({ seat, k: [p.score, p.lvl, p.hs, p.caught, -p.bombs], score: p.score }));
  rank.sort((a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return b.k[i] - a.k[i]; return a.seat - b.seat; });
  return rank.map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
