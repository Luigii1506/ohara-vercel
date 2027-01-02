// «La batalla de Marineford»: la partida completa, igual en la sala (cloudflare-juegos) y en cada teléfono. Cómo se pelea va en marineford-pelea.js.
// Entrada → cada quien escoge su peleador → 3, 2, 1 → la pelea → el final. Gana quien queda con vidas; nunca hay empate (`orden`).
//
// Nadie manda dónde está: el teléfono manda lo que tocó y en qué CUADRO (1/60 s desde `t0`), y la sala y todos los teléfonos sacan la misma cuenta. Lo de los demás llega un poco
// tarde: cada teléfono regresa a ese cuadro y vuelve a contar hasta ahora (`crearEspejo`), como los juegos de pelea en línea. Así lo tuyo siempre responde al instante.
import { PERSONAJES, QUIENES, cuenta, empieza, orden, paso } from "./marineford-pelea.js";
export * from "./marineford-pelea.js";
export const KEY = "marineford", MIN = 2, MAX = 4;

export const INTRO = 16000, ESCOGE = 15000, LISTOS = 3300, CIERRE = 4600;
/** Ya escogieron todos: se espera esto por si alguien se arrepiente. */
export const TODOS = 1600;
export const CUADRO = 1000 / 60;
/** La sala espera lo que viene en camino este número de cuadros (0.2 s) y manda la pelea completa cada `LATIDO`. */
export const GRACIA = 12, LATIDO = 500;
/** Si nadie toca nada en 50 segundos, se acaba. */
const QUIETOS = 50 * 60, ESPERA = 3000;
/** La dificultad cambia qué tanto duele y qué tan lejos sales volando. `bot` = qué tan buenas son las computadoras. */
export const NIVEL = { 1: { k: { empuje: 0.88, dano: 0.88 }, bot: 1 }, 2: { k: {}, bot: 2 }, 3: { k: { empuje: 1.1, dano: 1.12 }, bot: 3 }, 4: { k: { empuje: 1.22, dano: 1.3 }, bot: 3 } };
/** Lo que se puede escoger (los mismos valores en lib/chests/rules.ts). El primero es el de siempre. */
export const ESCOGIBLE = { vidas: [3, 1, 2, 5], dura: [240, 120, 180, 360] };

export const cuadroDe = (s, now) => Math.floor((now - s.t0) / CUADRO);

export function create(count, seed, now, options) {
  const de = (k) => (ESCOGIBLE[k].includes(options?.[k]) ? options[k] : ESCOGIBLE[k][0]);
  return { phase: "intro", at: now, until: now + INTRO, level: NIVEL[options?.level] ? options.level : 2, vidas: de("vidas"), dura: de("dura"), over: false, dormidos: false, wait: 0, sig: 0, rng: (seed >>> 0) || 7, t0: 0, ult: 0, b: null, q: [], players: Array.from({ length: count }, () => ({ w: null, ok: false, q: 0, n: 0 })) };
}
const dado = (s, n) => { let x = s.rng | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; s.rng = x >>> 0; return s.rng % n; };
const fase = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
export const wakeAt = (s) => (s.over ? null : s.phase === "play" ? s.sig : s.until);

const eje = (v) => (Number.isFinite(v) ? Math.max(-10, Math.min(10, Math.round(v))) : 0);
/**
 * Escogiendo: { w: peleador, ok?: 0 } (ok 0 = solo lo está viendo). Peleando: { q: número de jugada, n: cuadro, x, y, h, k?, d?, c? } (marineford-pelea.js).
 * Un toque que llega tarde cuenta en su cuadro si todavía cabe; si no, en el primero que se pueda.
 */
export function move(s, seat, d, now) {
  const p = s.players[seat]; if (!p || s.over || !d || typeof d !== "object") return false;
  if (s.phase === "escoge") {
    if (!QUIENES.includes(d.w) || (p.w === d.w && (p.ok || d.ok === 0))) return false; p.w = d.w; if (d.ok !== 0) p.ok = true;
    if (s.players.every((o) => o.ok)) s.until = Math.min(s.until, now + TODOS); return true;
  }
  if (s.phase !== "play" || !Number.isInteger(d.q) || d.q <= p.q || d.q > p.q + 2000 || !Number.isInteger(d.n)) return false;
  const c = cuadroDe(s, now), n = Math.max(s.b.n + 1, p.n, c - GRACIA + 1, Math.min(c + 2, d.n)), e = { n, i: seat, s: d.q, x: eje(d.x), y: eje(d.y), h: (d.h | 0) & 15 };
  if (typeof d.k === "string" && "asjeg".includes(d.k) && d.k.length === 1 && now >= s.wait) { e.k = d.k; if (typeof d.d === "string" && "udlr".includes(d.d) && d.d.length === 1) e.d = d.d; if (d.c) e.c = 1; }
  p.q = d.q; p.n = n; s.ult = Math.max(s.ult, n); ordena(s.q, e); if (s.q.length > 400) s.q.shift(); return true;
}
/** Una jugada de la pelea no cambia nada más: a todos les llega solo eso, con el cuadro donde de verdad contó. */
export const ligero = (s, seat, d) => (s.phase === "play" ? (s.q.findLast((e) => e.i === seat && e.s === d.q) ?? null) : null);
const antes = (a, b) => a.n - b.n || a.i - b.i || a.s - b.s;
const ordena = (q, e) => { let j = q.length; while (j && antes(q[j - 1], e) > 0) j--; q.splice(j, 0, e); };

/** Quien no escogió pelea con alguien que nadie más trae. */
function reparte(s) { for (const p of s.players) if (!p.w) { const L = QUIENES.filter((q) => !s.players.some((o) => o.w === q)); p.w = (L.length ? L : QUIENES)[dado(s, L.length || QUIENES.length)]; } }
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") return fase(s, "escoge", now, ESCOGE);
  if (s.phase === "escoge") { reparte(s); s.b = empieza(s.players.length, { vidas: s.vidas, dura: s.dura, k: NIVEL[s.level].k, quienes: s.players.map((p) => p.w) }); return fase(s, "listos", now, LISTOS); }
  if (s.phase === "listos") { s.t0 = s.until; s.sig = now + LATIDO; s.phase = "play"; s.at = s.until; s.until = null; return; }
  if (s.phase === "play") {
    const c = cuadroDe(s, now) - GRACIA; s.sig = now + LATIDO;
    if (c > s.b.n) { s.b = cuenta(s.b, s.q, c); s.q = s.q.filter((e) => e.n > c); s.b.ev = s.b.ev.filter((e) => e.n > c - 20); }
    if (s.b.fin) { s.q = []; s.phase = "fin"; s.at = Math.round(s.t0 + s.b.fin.n * CUADRO); s.until = Math.max(now + 400, s.at + CIERRE); } else if (c - s.ult > QUIETOS) { s.dormidos = true; s.phase = "over"; s.over = true; s.q = []; }
    return;
  }
  s.phase = "over"; s.over = true;
}
/** Después de una pausa todo sigue donde iba, con 3, 2, 1 y todos los botones sueltos. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt);
  if (s.phase !== "play") { s.at += d; s.until += d; if (s.t0) s.t0 += d; return; }
  const n = Math.max(0, cuadroDe(s, pausedAt)) + 3; s.players.forEach((p, i) => { p.n = Math.max(p.n, n); ordena(s.q, { n: p.n, i, s: p.q, x: 0, y: 0, h: 0 }); });
  s.t0 += d + ESPERA; s.at += d + ESPERA; s.wait = now + ESPERA; s.sig = now + LATIDO;
}
/** Lo que ven TODOS: aquí no hay azar ni nada escondido. */
export const view = ({ rng, sig, ult, ...s }) => s;
/** `score` = a cuántos sacó. */
export function places(s) { if (!s.over) return null; return (s.b ? orden(s.b) : s.players.map((_, i) => i)).map((seat, i) => ({ seat, place: i + 1, score: s.b?.p[seat].saco ?? 0 })); }

// ---------- La misma pelea, adelantada hasta ahorita ----------
/**
 * Guarda fotos de hace poquito: si llega un toque de hace 5 cuadros, regresa a esa foto y vuelve a contar hasta ahora.
 *   base(b, q) = lo que dice la sala, ya contado, y lo que sigue pendiente · mete(e) = un toque más · hasta(n) = avanza · b = la pelea ahorita · antes = dónde iba cada quien un cuadro antes
 */
export function crearEspejo() {
  let b = null, q = [], fotos = []; const yo = { get b() { return b; }, get q() { return q; }, antes: [] };
  const anda = (n) => { while (b.n < n) { if (!fotos.length || b.n % 5 === 0) { fotos.push(structuredClone(b)); if (fotos.length > 16) fotos.shift(); } if (b.n === n - 1) yo.antes = b.p.map((p) => [p.x, p.y]); const m = b.n + 1; paso(b, q.filter((e) => e.n === m)); } };
  yo.base = (b0, q0) => { const n = Math.max(b?.n ?? 0, b0.n); b = structuredClone(b0); q = [...q0].sort(antes); fotos = []; if (!yo.antes.length || n === b.n) yo.antes = b.p.map((p) => [p.x, p.y]); anda(Math.min(n, b0.n + 240)); };
  yo.mete = (e) => { const j = q.findIndex((o) => o.i === e.i && o.s === e.s), vieja = j < 0 ? null : q[j]; if (vieja?.n === e.n) return false; if (vieja) q.splice(j, 1); ordena(q, e); const de = Math.min(e.n, vieja?.n ?? e.n); if (!b || de > b.n) return false; const f = fotos.findLastIndex((o) => o.n < de); if (f < 0) return false; const n = b.n; b = structuredClone(fotos[f]); fotos.length = f; anda(n); return true; };
  yo.hasta = (n) => { if (!b || n <= b.n) return; if (q.length > 80) q = q.filter((e) => e.n > b.n - 90); anda(Math.min(n, b.n + 240)); };
  yo.vacia = () => { b = null; q = []; fotos = []; yo.antes = []; };
  return yo;
}
