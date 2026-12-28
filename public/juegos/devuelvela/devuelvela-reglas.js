// Reglas de «¡Devuélvela!» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// 1 contra 1: Luffy (lugar 1) y Garp (lugar 2) se regresan la MISMA bala de cañón a puñetazos. Cada golpe va más rápido; a quien no le pega, le explota.
//   · Dos botones: GOLPE (recta y rápida) y GLOBO (lenta y muy alta, para que el otro le pegue antes de tiempo).
//   · UN solo golpe por bala: quien le pega al aire ya no la alcanza. Por eso el globo engaña y picarle muchas veces no sirve.
//   · Según qué tan justo le pegas: «perfecto» = sale en llamas y más rápida · «bien» · «apenas» = se va lenta y el otro la tiene fácil.
//   · Un globo cachado perfecto es un REMATE (la bala más rápida). Tres perfectos seguidos = la bala sale con HAKI.
//   · Mientras más dura el intercambio, más justo hay que pegarle: siempre se acaba.
// Cada teléfono decide su golpe con la hora de la sala y lo ve al instante (`devuelve` es la MISMA cuenta en los dos lados); la sala espera `GRACIA`
// a quien tiene lento el internet. El teléfono manda { r: ronda, n: qué golpe del intercambio, t: hora en que tocó, k: 1 golpe | 0 globo }.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "devuelvela", MIN = 2, MAX = 2;
/** La entrada (ms): el mar con los dos barcos, Usopp, llega Luffy, llega Garp, frente a frente y una jugada de muestra. */
export const TOMAS = { mar: 3400, usopp: 2200, entra: 2900, cara: 2700, muestra: 6300 }, INTRO = TOMAS.mar + TOMAS.usopp + TOMAS.entra * 2 + TOMAS.cara + TOMAS.muestra;
export const RONDA = 2500, PUNTO = 4300, FINAL = 9400, SAQUE = 1900;
/** Cuánto se espera un golpe que viene en camino por internet, y cuánto se queda la bala en el puño antes de salir. */
export const GRACIA = 380, PEGADA = { apenas: 70, bien: 85, perfecto: 120 };
/** Lo primero que se ignora de cada bala (el segundo toque de quien le picó dos veces). */
export const SORDO = 110;
/** Hasta dónde se estira el puño para pegarle antes de que llegue (parte del vuelo): el golpe truena en el instante en que tocas, sin esperar a la bala. */
export const ALCANZA = 0.3;
/** `vuelo` = [el primero, el más rápido al que llega] · `sube` = qué tan pronto se acelera · ventanas en ms: [antes, después] de que llegue. */
export const NIVEL = {
  1: { vuelo: [1600, 720], sube: 0.91, perfecto: [80, 70], bien: [175, 140], apenas: [270, 205] },
  2: { vuelo: [1400, 540], sube: 0.88, perfecto: [64, 56], bien: [145, 115], apenas: [220, 165] },
  3: { vuelo: [1200, 430], sube: 0.86, perfecto: [52, 46], bien: [120, 98], apenas: [185, 140] },
  4: { vuelo: [1040, 350], sube: 0.84, perfecto: [42, 38], bien: [98, 82], apenas: [155, 120] },
};
/** Por cuánto se multiplica el vuelo de cada bala. */
export const TIPO = { recta: 1, fuego: 0.82, remate: 0.66, haki: 0.68, floja: 1.4, globo: 1.8 }, GLOBO_MIN = 1080, HAKI = 3;

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Qué tan justo hay que pegarle al golpe `n`: 1 = completo; después del 9 se va cerrando. */
export const justo = (n) => Math.max(0, Math.min(1, 1 - (n - 9) * 0.028));
/** Las ventanas de esta bala, ya cerradas: { perfecto, bien, apenas } = [antes, después]. */
export function ventanas(level, n) { const k = justo(n), v = NIVEL[level]; return { perfecto: v.perfecto.map((x) => x * k), bien: v.bien.map((x) => x * k), apenas: v.apenas.map((x) => x * k) }; }
/** Cuánto vuela la bala que sale en el golpe `n`. */
export function vuelo(level, n, tipo) {
  const { vuelo: [a, b], sube } = NIVEL[level], base = b + (a - b) * sube ** n; if (tipo === "saque") return SAQUE;
  return Math.round(tipo === "globo" ? Math.max(GLOBO_MIN, base * TIPO.globo) : Math.max(b * 0.7, base * TIPO[tipo]));
}
/** Cómo le pegó quien tocó en `t`: "perfecto" | "bien" | "apenas" | null (le pegó al aire). */
export function juzga(level, pel, t) { const d = t - pel.llega, v = ventanas(level, pel.n), cabe = ([a, b]) => a > 0 && d >= -a && d <= b; return cabe(v.perfecto) ? "perfecto" : cabe(v.bien) ? "bien" : cabe(v.apenas) ? "apenas" : null; }
/** El golpe de `seat` en `t` sobre lo que se ve (`v` = estado o vista): { pel, golpe, racha } o null si le pegó al aire. La misma cuenta en la sala y en el teléfono. */
export function devuelve(v, seat, t, k) {
  const { pel, level } = v, q = juzga(level, pel, t); if (!q) return null; let racha = q === "perfecto" ? v.players[seat].racha + 1 : 0;
  let tipo = q === "apenas" ? "floja" : !k ? "globo" : q === "bien" ? "recta" : pel.tipo === "globo" ? "remate" : "fuego"; if (k && racha >= HAKI) { tipo = "haki"; racha = 0; }
  const dura = pel.llega - pel.sale, at = Math.max(t, pel.llega - dura * ALCANZA), n = pel.n + 1, sale = at + PEGADA[q] + (tipo === "haki" ? 90 : 0);
  return { racha, golpe: { i: seat, q, k: k ? 1 : 0, t, at, n, u: Math.min(0, (at - pel.llega) / dura), de: pel.tipo }, pel: { n, de: seat, a: 1 - seat, tipo, sale, llega: sale + vuelo(level, n, tipo), fallo: null } };
}

export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, gana = [1, 2, 3].includes(options?.gana) ? options.gana : 3;
  const s = { phase: "intro", at: now, until: now + INTRO, level, gana, round: 0, over: false, wait: 0, rng: seed >>> 0, saque: 0, pel: null, golpe: null, vs: null, larga: 0, players: Array.from({ length: count }, () => ({ in: true, out: null, w: 0, racha: 0, perf: 0, hits: 0 })) };
  s.saque = next(s) < 0.5 ? 0 : 1; return s;
}
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
const limpia = (s) => { s.pel = s.golpe = s.vs = null; for (const p of s.players) p.racha = 0; };
/** Hasta cuándo puede llegar un golpe bueno a esta bala. */
const cierra = (s) => (s.pel.fallo !== null ? s.pel.llega + 220 : s.pel.llega + ventanas(s.level, s.pel.n).apenas[1] + GRACIA);
export const wakeAt = (s) => (s.over ? null : s.phase === "juego" ? cierra(s) : s.until);

export function move(s, seat, data, now) {
  const p = s.players[seat], pel = s.pel; if (!p || s.phase !== "juego" || !data || typeof data !== "object" || pel.a !== seat || pel.fallo !== null || data.r !== s.round || data.n !== pel.n) return false;
  const t = Number.isFinite(data.t) ? Math.min(now + 40, Math.max(now - 700, data.t)) : now; if (t < pel.sale + SORDO) return false;
  const h = devuelve(s, seat, t, data.k ? 1 : 0); if (!h) { if (t < pel.llega) { pel.fallo = t; return true; } return false; }
  // Si su toque tardó en llegar, la bala no sale tan adelantada: el otro siempre la ve venir casi completa.
  const v = h.pel.llega - h.pel.sale, tarde = Math.max(0, now - v * 0.2 - h.pel.sale); h.pel.sale += tarde; h.pel.llega += tarde;
  p.racha = h.racha; p.hits += 1; if (h.golpe.q === "perfecto") p.perf += 1; s.pel = h.pel; s.golpe = h.golpe; s.larga = Math.max(s.larga, h.pel.n); return true;
}
function saca(s, now) { limpia(s); pasa(s, "juego", now, 0); s.pel = { n: 0, de: -1, a: s.saque, tipo: "saque", sale: now, llega: now + SAQUE, fallo: null }; }
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") { s.round = 1; limpia(s); return pasa(s, "ronda", now, RONDA); }
  if (s.phase === "ronda") return saca(s, now);
  if (s.phase === "juego") {
    const { pel } = s, won = 1 - pel.a; s.players[won].w += 1; const fin = s.players[won].w >= s.gana;
    s.vs = { won, como: pel.fallo !== null ? "pronto" : "tarde", tipo: pel.tipo, n: pel.n, fin }; s.saque = pel.a; return pasa(s, "punto", now, fin ? FINAL : PUNTO);
  }
  if (s.vs.fin) { s.phase = "over"; s.over = true; s.at = s.until = now; return; }
  s.round += 1; limpia(s); pasa(s, "ronda", now, RONDA);
}
/** Después de una pausa todo sigue donde iba; si la bala iba en el aire, se vuelve a sacar (nadie pierde el punto por la pausa). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase === "juego") { limpia(s); return pasa(s, "ronda", now, RONDA); }
  s.at += d; s.until += d;
}
/** Lo que ven TODOS. */
export const view = ({ rng, saque, ...s }) => ({ ...s, until: s.phase === "juego" ? null : s.until, players: s.players.map((p) => ({ ...p })) });

/** `score` = puntos ganados. */
export function places(s) {
  if (!s.over) return null;
  return s.players.map((p, seat) => ({ seat, score: p.w })).sort((a, b) => b.score - a.score).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
