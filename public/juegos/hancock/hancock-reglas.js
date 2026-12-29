// Reglas de «La mirada de Hancock» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Uno contra los demás, por turnos: a quien le toca ser Hancock voltea hacia un lado y los otros también. Quien voltee HACIA EL MISMO LADO que ella se
// hace de piedra. Tiene `TIROS` miradas para hacer de piedra a todos; luego le toca a otro, y los de piedra regresan. Todos son Hancock.
//   · Cada mirada: `abre` = todos ven hacia dónde voltea cada quien y cómo cambia: se vale engañar · `tapa` = un velo de corazones los cubre, nadie ve
//     nada, pero TODAVÍA se puede cambiar · `gira` = se destapan todos a la vez.
//   · Lo que se elige tapado NUNCA sale en `view`: ni siquiera si alguien cambió.
//   · Quien no tocó nada se queda viendo de frente: a la que manda no le falla nadie, pero si era de los otros cuenta como piedra.
//   · Gana quien hizo más estatuas; si empatan, quien usó menos miradas; si siguen empatados en primer lugar, desempate: la verdadera Hancock voltea al
//     azar y quien voltee igual que ella se hace de piedra. Gana quien quede (si caen todos a la vez, se repite).
// El teléfono manda { p: 0 arriba | 1 derecha | 2 abajo | 3 izquierda } (como se ve en la pantalla) cada que cambia y, cuando se acaba el tiempo,
// { p, f: 1 } = «esta es la última». La sala destapa en cuanto tiene la de todos; a quien se le atoró el internet lo espera `ESPERA`.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "hancock", MIN = 2, MAX = 4;
export const ARRIBA = 0, DERECHA = 1, ABAJO = 2, IZQUIERDA = 3;
/** Miradas por turno. Con dos personas cada quien es Hancock dos veces (si no, se acaba en medio minuto). */
export const TIROS = 5, vueltas = (count) => (count === 2 ? 2 : 1);
/** Lo que dura cada parte (ms). La entrada: la isla · Hancock en su trono · una mirada de muestra. */
export const TOMAS = { isla: 3700, reina: 3500, muestra: 5300 }, INTRO = TOMAS.isla + TOMAS.reina + TOMAS.muestra;
export const TURNO = 3800, GIRA = 1550, PIEDRA = 2250, CIERRE = 2900, DESEMPATE = 4200, FINAL = 2600, ESPERA = 900;
/** Cuánto se ve y cuánto va tapado. `prisa` = cada mirada del mismo turno dura esto de la anterior. */
export const NIVEL = { 1: { abre: 3600, tapa: 1500, prisa: 1 }, 2: { abre: 2600, tapa: 1100, prisa: 1 }, 3: { abre: 1900, tapa: 850, prisa: 1 }, 4: { abre: 1600, tapa: 700, prisa: 0.88 } };
/** Tantas miradas de desempate y nadie queda solo (todos se fueron): lo decide la suerte. */
export const TOPE = 8;

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/**
 * `h` = el lugar de quien es Hancock (−1 = nadie todavía, o la verdadera en el desempate) · `turno` y `tiro` desde 1.
 * De cada quien: `est` estatuas que ha hecho · `usa` miradas que ha gastado · `veces` que lo hicieron de piedra · `piedra` ahorita · `juega` en esta parte ·
 * `p` hacia dónde voltea · `f` ya mandó la última · `des` hasta qué mirada del desempate duró (quien gana, la más alta).
 */
export function create(count, seed, now, options) {
  const s = { phase: "intro", at: now, until: now + INTRO, level: NIVEL[options?.level] ? options.level : 2, over: false, wait: 0, rng: seed >>> 0, orden: [], total: count * vueltas(count), turno: 0, h: -1, tiro: 0, vs: null, final: false, players: Array.from({ length: count }, () => ({ in: true, out: null, est: 0, usa: 0, veces: 0, piedra: false, juega: true, p: null, f: false, des: null })) };
  const lugares = s.players.map((_, i) => i); for (let i = lugares.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [lugares[i], lugares[j]] = [lugares[j], lugares[i]]; }
  for (let v = 0; v < vueltas(count); v++) s.orden.push(...lugares); return s;
}
/** ¿Esta persona puede voltear en esta mirada? */
export const activo = (s, i) => { const p = s.players[i]; return Boolean(p) && p.juega && !p.piedra; };
const listos = (s) => s.players.every((p, i) => !activo(s, i) || p.f);
export const dura = (s, que) => { const n = NIVEL[s.level]; return Math.max(que === "abre" ? 900 : 550, Math.round(n[que] * n.prisa ** (s.tiro - 1))); };
export const wakeAt = (s) => (s.over ? null : s.phase === "tapa" ? s.until + (listos(s) ? 0 : ESPERA) : s.until);

export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || (s.phase !== "abre" && s.phase !== "tapa") || !activo(s, seat) || p.f || !data || typeof data !== "object") return false;
  const va = [0, 1, 2, 3].includes(data.p), fin = data.f === 1 && s.phase === "tapa" && now >= s.until - 300; if (!fin && (!va || p.p === data.p)) return false;
  if (va) p.p = data.p; if (fin) p.f = true; return true;
}
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
const mirada = (s, now) => { s.tiro += 1; s.vs = null; for (const p of s.players) { if (!p.piedra) p.p = null; p.f = false; } pasa(s, "abre", now, dura(s, "abre")); };
const turno = (s, now) => { s.turno += 1; s.h = s.orden[s.turno - 1]; s.tiro = 0; s.vs = null; for (const p of s.players) { p.p = null; p.f = p.piedra = false; p.juega = true; } pasa(s, "turno", now, TURNO); };
/** Quiénes van empatados en primer lugar. */
const primeros = (s) => { const m = Math.max(...s.players.map((p) => p.est)), a = s.players.map((_, i) => i).filter((i) => s.players[i].est === m), u = Math.min(...a.map((i) => s.players[i].usa)); return a.filter((i) => s.players[i].usa === u); };
const acaba = (s, now) => { s.phase = "over"; s.over = true; s.at = s.until = now; };

export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") return turno(s, now);
  if (s.phase === "turno" || s.phase === "desempate") return mirada(s, now);
  if (s.phase === "abre") return pasa(s, "tapa", now, dura(s, "tapa"));
  if (s.phase === "tapa") {
    const lado = s.final ? Math.floor(next(s) * 4) : s.players[s.h].p, cae = [], libra = [];
    s.players.forEach((p, i) => { if (i === s.h || !activo(s, i)) return; (p.p === null || p.p === lado ? cae : libra).push(i); });
    // En el desempate, si caen todos a la vez nadie queda fuera.
    const otra = s.final && !libra.length, ojo = otra ? [] : cae; for (const i of ojo) { const p = s.players[i]; p.piedra = true; if (s.final) p.des = s.tiro; else p.veces += 1; }
    if (!s.final) { const h = s.players[s.h]; h.est += ojo.length; h.usa += 1; }
    const queda = s.players.filter((p, i) => i !== s.h && activo(s, i)).length;
    s.vs = { lado, cae, libra, otra, fin: s.final ? queda === 1 || s.tiro >= TOPE : queda === 0 || s.tiro >= TIROS, todos: !s.final && queda === 0 };
    return pasa(s, "gira", now, cae.length ? PIEDRA : GIRA);
  }
  if (s.phase === "gira") {
    if (!s.vs.fin) return mirada(s, now);
    if (!s.final) return pasa(s, "cierre", now, CIERRE);
    const vivos = s.players.map((_, i) => i).filter((i) => activo(s, i)), gana = vivos[vivos.length === 1 ? 0 : Math.floor(next(s) * vivos.length)]; for (const i of vivos) s.players[i].des = i === gana ? 99 : 98;
    return pasa(s, "fin", now, FINAL);
  }
  if (s.phase === "cierre") {
    if (s.turno < s.total) return turno(s, now);
    const w = primeros(s); if (w.length === 1) return acaba(s, now);
    s.final = true; s.h = -1; s.tiro = 0; s.vs = null; s.players.forEach((p, i) => { p.juega = w.includes(i); p.piedra = false; p.p = null; p.f = false; }); return pasa(s, "desempate", now, DESEMPATE);
  }
  acaba(s, now);
}
/** Después de una pausa todo sigue donde iba. */
export function resume(s, now, pausedAt) { if (s.over) return; const d = Math.max(0, now - pausedAt); s.at += d; s.until += d; }

/** Lo que ven TODOS: tapado no se sabe nada de nadie (los de piedra se quedan como estaban). */
export const view = ({ rng, ...s }) => ({ ...s, players: s.players.map(({ f, ...p }) => (s.phase === "tapa" && !p.piedra ? { ...p, p: null } : p)) });

/** `score` = estatuas. En los demás lugares también desempata a quien menos hicieron de piedra. */
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, score: p.est, usa: p.usa, des: p.des ?? 0, veces: p.veces })).sort((a, b) => b.score - a.score || a.usa - b.usa || b.des - a.des || a.veces - b.veces || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
