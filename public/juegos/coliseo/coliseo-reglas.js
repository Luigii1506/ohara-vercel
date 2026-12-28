// Reglas de «Duelo en el Coliseo» (dueño 2026-12-27), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Piedra, papel o tijera, 1 contra 1, con todo el show: entran los dos, se miden y pelean a `gana` rondas.
//   · Cada ronda: `abre` (5 s) = todos ven qué mano traes y cómo la cambias: se vale engañar · `tapa` (3 s) = los puños se cubren de haki y nadie
//     ve nada, pero TODAVÍA puedes cambiar · `choca` = se destapan a la vez.
//   · Lo que se elige tapado NUNCA sale en `view`: ni siquiera si alguien cambió.
//   · Quien no eligió nada juega lo que le toque al azar (`suerte`), así una ronda nunca se queda parada.
//   · Empate = se repite la ronda, sin contar.
// El teléfono manda { p: 0 piedra | 1 papel | 2 tijera } cada que cambias y, cuando se acaba el tiempo, { p, f: 1 } = «esta es la última». La sala
// destapa en cuanto tiene las dos; si a una se le atoró el internet la espera `ESPERA`: lo último que escogiste siempre cuenta.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "coliseo", MIN = 2, MAX = 2;
export const PIEDRA = 0, PAPEL = 1, TIJERA = 2;
/** Lo que dura cada parte (ms). La entrada: coliseo, entra uno, entra el otro, frente a frente. */
export const TOMAS = { coliseo: 3600, entra: 4700, cara: 4000 }, INTRO = TOMAS.coliseo + TOMAS.entra * 2 + TOMAS.cara;
export const RONDA = 2300, CHOCA = 5600, EMPATE = 3500, FINAL = 7600, ESPERA = 900;
/** Cuánto se ve y cuánto va tapado. */
export const NIVEL = { 1: { abre: 7000, tapa: 4000 }, 2: { abre: 5000, tapa: 3000 }, 3: { abre: 4000, tapa: 2400 }, 4: { abre: 2500, tapa: 1800 } };

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** 1 = `a` le gana a `b` · -1 = pierde · 0 = empate. */
export const contra = (a, b) => (a === b ? 0 : (a - b + 3) % 3 === 1 ? 1 : -1);

export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, gana = [1, 2, 3].includes(options?.gana) ? options.gana : 2;
  return { phase: "intro", at: now, until: now + INTRO, level, gana, round: 0, empates: 0, over: false, wait: 0, rng: seed >>> 0, vs: null, players: Array.from({ length: count }, () => ({ in: true, out: null, w: 0, p: null, f: false })) };
}
export const wakeAt = (s) => (s.over ? null : s.phase === "tapa" ? s.until + (s.players.every((p) => p.f) ? 0 : ESPERA) : s.until);

export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || (s.phase !== "abre" && s.phase !== "tapa") || p.f || !data || typeof data !== "object") return false;
  const va = [0, 1, 2].includes(data.p), fin = data.f === 1 && s.phase === "tapa" && now >= s.until - 300; if (!fin && (!va || p.p === data.p)) return false;
  if (va) p.p = data.p; if (fin) p.f = true; return true;
}
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") { s.round = 1; return pasa(s, "ronda", now, RONDA); }
  if (s.phase === "ronda") { for (const p of s.players) { p.p = null; p.f = false; } s.vs = null; return pasa(s, "abre", now, NIVEL[s.level].abre); }
  if (s.phase === "abre") return pasa(s, "tapa", now, NIVEL[s.level].tapa);
  if (s.phase === "tapa") {
    const suerte = s.players.map((p) => p.p === null); for (const p of s.players) p.p ??= Math.floor(next(s) * 3);
    const [a, b] = s.players.map((p) => p.p), r = contra(a, b), won = r === 0 ? -1 : r > 0 ? 0 : 1;
    if (won >= 0) s.players[won].w += 1; s.vs = { p: [a, b], won, suerte, fin: won >= 0 && s.players[won].w >= s.gana };
    return pasa(s, "choca", now, s.vs.fin ? FINAL : won < 0 ? EMPATE : CHOCA);
  }
  if (s.vs.fin) { s.phase = "over"; s.over = true; s.at = s.until = now; return; }
  if (s.vs.won < 0) s.empates += 1; else { s.round += 1; s.empates = 0; }
  pasa(s, "ronda", now, RONDA);
}
/** Después de una pausa todo sigue donde iba. */
export function resume(s, now, pausedAt) { if (s.over) return; const d = Math.max(0, now - pausedAt); s.at += d; s.until += d; }

/** Lo que ven TODOS: tapado no se sabe nada de nadie. */
export const view = ({ rng, ...s }) => ({ ...s, players: s.players.map(({ f, ...p }) => (s.phase === "tapa" ? { ...p, p: null } : p)) });

/** `score` = rondas ganadas. */
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, score: p.w })).sort((a, b) => b.score - a.score).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
