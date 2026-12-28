// Reglas de «El tesoro de Thriller Bark» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Entran a robar a la mansión de Moria mientras duerme. En cada cuarto hay más oro y se reparte entre los que siguen adentro. Luego cada quien
// escoge EN SECRETO «Sigo» o «Me voy» y todo se enseña a la vez.
//   · Quien se va guarda lo que trae en el costal. Si Moria despierta, los que siguen adentro pierden lo de esa noche (lo ya guardado, nunca).
//   · Moria avisa cómo duerme (`senal`): 0 ronca profundo · 1 habla dormido · 2 su sombra se mueve · 3 abre un ojo. Avisa, pero no siempre dice la verdad.
//   · En qué cuarto despierta (`despierta`) se sortea al empezar la noche y NUNCA sale en `view`, ni al final; tampoco qué escogió cada quien mientras se
//     escoge: solo si ya escogió (`ya`).
//   · Quien no escoge a tiempo, se va solo con lo que trae.
//   · Todos juegan todas las noches. La última vale doble: cualquiera puede ganar. Gana quien guardó más oro.
//   · Empate en primer lugar = una noche más solo ellos (máx. `EXTRAS`); si siguen iguales, la mejor noche, los cuartos que cruzó y al final la suerte.
//   · Sacrificio: los que vuelan pierden SOLO esa noche (`REGRESAN`, ver motor/sacrificio-reglas.js).
// El teléfono manda { r: qué noche, c: en qué cuarto, p: 0 me voy | 1 sigo }. Se puede cambiar hasta que se acaba el tiempo.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "thriller", MIN = 2, MAX = 4;
/** La entrada (ms): Thriller Bark en la niebla con el nombre, Moria dormido, Perona y una jugada de muestra. */
export const TOMAS = { lugar: 2700, moria: 2500, perona: 1900, muestra: 6900 }, INTRO = TOMAS.lugar + TOMAS.moria + TOMAS.perona + TOMAS.muestra;
/** NOCHE = afuera de la mansión, qué noche es · CUARTO = caminan al que sigue, se reparte el oro y se ve cómo duerme Moria · ENSENA = se ve qué escogió cada quien
 *  (a los `VOLTEA` ms) · SUSTO = despierta (a los `GRITO` ms) · CUENTAS = cuánto lleva guardado cada quien. */
export const NOCHE = 3000, CUARTO = 2700, ENSENA = 2500, VOLTEA = 650, SUSTO = 5000, GRITO = 1250, CUENTAS = 3600;
/** Lo que se espera a un teléfono con internet lento · 3, 2, 1 después de una pausa · lo menos que dura escoger · cuánto queda cuando ya escogieron todos. */
export const GRACIA = 300, SIGUE = 3000, MINIMO = 1500, LISTOS = 650, EXTRAS = 2, NOCHES = [3, 4, 5];
/** piensa = ms para escoger · riesgo = probabilidad de que despierte al entrar al cuarto 2, 3, 4… (el último siempre) · avisa = qué tan seguido sale cada señal
 *  cuando va a despertar en el cuarto que sigue [0], en el de después [1] o más adelante [2]. */
export const NIVEL = {
  1: { piensa: 9000, riesgo: [0.05, 0.11, 0.18, 0.26, 0.36, 0.48, 0.65, 1], avisa: [[0, 0.05, 0.22, 0.73], [0.15, 0.47, 0.34, 0.04], [0.68, 0.28, 0.04, 0]] },
  2: { piensa: 7500, riesgo: [0.09, 0.17, 0.25, 0.33, 0.44, 0.58, 0.75, 1], avisa: [[0.04, 0.14, 0.32, 0.5], [0.3, 0.4, 0.23, 0.07], [0.6, 0.28, 0.1, 0.02]] },
  3: { piensa: 6000, riesgo: [0.14, 0.23, 0.32, 0.42, 0.54, 0.7, 1], avisa: [[0.13, 0.25, 0.32, 0.3], [0.36, 0.34, 0.2, 0.1], [0.55, 0.28, 0.12, 0.05]] },
  4: { piensa: 5000, riesgo: [0.2, 0.3, 0.4, 0.5, 0.65, 1], avisa: [[0.26, 0.3, 0.26, 0.18], [0.38, 0.32, 0.19, 0.11], [0.5, 0.29, 0.14, 0.07]] },
};
/** El cuarto más hondo al que se puede llegar (ahí Moria siempre despierta, si no antes). */
export const FONDO = 9;
/** Oro de cada cuarto [lo menos, lo más], de 60 en 60 para que se reparta parejo entre 1, 2, 3 o 4. */
const ORO = [[60, 120], [120, 240], [240, 360], [360, 540], [540, 780], [780, 1080], [1080, 1440], [1440, 1800], [1800, 2400]];

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Uno al azar según qué tan seguido sale cada quien. */
const saca = (s, pesos) => { let x = next(s) * pesos.reduce((a, b) => a + b, 0); for (let i = 0; i < pesos.length; i++) if ((x -= pesos[i]) < 0) return i; return pesos.length - 1; };
/** in = sigue adentro · bolsa = lo que trae en el costal · casa = lo que ya guardó · p = lo que escogió · fin = cómo le fue esta noche ("salvo" | "perdio" | "volo" | null) · gano = lo que guardó esta noche. */
const persona = (suerte) => ({ in: false, out: null, juega: true, casa: 0, bolsa: 0, p: null, fin: null, gano: 0, perdio: 0, mejor: 0, hondo: 0, extra: 0, suerte });
export const adentro = (p) => Boolean(p?.in && p.out === null);

export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, noches = NOCHES.includes(options?.noches) ? options.noches : 5;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, noches, noche: 1, extras: 0, doble: false, cuarto: 0, oro: 0, toca: 0, senal: 0, wait: 0, listos: false, despierta: 0, rng: seed >>> 0, players: [] };
  s.players = Array.from({ length: count }, () => persona(next(s))); for (const p of s.players) p.in = true; return s;
}
/** Empieza una noche: todos adentro (en un desempate, solo los empatados) y se sortea en qué cuarto despierta. */
function anochece(s, now) {
  const r = NIVEL[s.level].riesgo; let c = 2; while (c < r.length + 1 && next(s) >= r[c - 2]) c++;
  Object.assign(s, { phase: "noche", at: now, until: now + NOCHE, cuarto: 0, oro: 0, toca: 0, senal: 0, wait: 0, listos: false, doble: s.noche === s.noches, despierta: c });
  for (const p of s.players) Object.assign(p, { in: p.juega, out: null, bolsa: 0, p: null, fin: null, gano: 0, perdio: 0 });
}
/** Entran al cuarto que sigue: se reparte el oro y Moria avisa (o no). Si es el suyo, despierta. */
function entra(s, now) {
  s.cuarto += 1; s.at = now; s.wait = 0; s.listos = false; const live = s.players.filter(adentro); for (const p of s.players) p.p = null;
  for (const p of live) p.hondo += 1;
  if (s.cuarto >= s.despierta) { s.phase = "susto"; s.until = now + SUSTO; s.oro = s.toca = 0; s.senal = 3; for (const p of live) { p.perdio = p.bolsa; p.bolsa = 0; p.fin = "perdio"; } return; }
  const [a, b] = ORO[s.cuarto - 1], n = 60 * Math.round((a + next(s) * (b - a)) / 60) * (s.doble ? 2 : 1); s.oro = n; s.toca = n / live.length; for (const p of live) p.bolsa += s.toca;
  s.senal = saca(s, NIVEL[s.level].avisa[Math.min(2, s.despierta - s.cuarto - 1)]); s.phase = "cuarto"; s.until = now + CUARTO;
}
/** Se destapan todas a la vez. Quien se va guarda su costal. */
function ensena(s, now) {
  s.phase = "ensena"; s.at = now; s.until = now + ENSENA; s.wait = 0;
  for (const p of s.players) if (adentro(p)) { if (p.p === null) { p.p = 0; p.tarde = true; } else p.tarde = false; if (p.p === 0) { p.gano = p.bolsa; if (s.extras) p.extra += p.bolsa; else p.casa += p.bolsa; p.mejor = Math.max(p.mejor, p.bolsa); p.bolsa = 0; p.fin = "salvo"; } }
}
function cuentas(s, now) { for (const p of s.players) p.in = p.vuelve = false; // aquí ya se ven todos otra vez, también los que volaron
  s.phase = "cuentas"; s.at = now; s.until = now + CUENTAS; }
const mejores = (s) => { const live = s.players.filter((p) => p.juega), k = (p) => p.casa * 1e7 + p.extra, top = Math.max(...live.map(k)); return live.filter((p) => k(p) === top); };

/** Quien voló en un sacrificio vuelve en la noche que sigue. */
export const REGRESAN = true;
/** Después de un sacrificio solo quedó una persona adentro: sigue ella sola, con todo el oro para ella. */
export const queda = (s, _i, now, t0) => resume(s, now, t0);

export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!adentro(p) || s.phase !== "play" || !data || data.r !== s.noche || data.c !== s.cuarto || (data.p !== 0 && data.p !== 1)) return false;
  if (now < s.wait || now >= s.until + GRACIA || p.p === data.p) return false;
  p.p = data.p; if (!s.listos && s.players.every((q) => !adentro(q) || q.p !== null)) { s.listos = true; s.until = Math.min(s.until, Math.max(s.at + MINIMO, now + LISTOS)); } return true;
}
export const wakeAt = (s) => (s.over ? null : s.phase === "play" ? s.until + GRACIA : s.until);
export function advance(s, now) {
  if (s.over || now < wakeAt(s)) return;
  if (s.phase === "intro") return anochece(s, now);
  if (s.phase === "noche") return entra(s, now);
  if (s.phase === "cuarto") { s.phase = "play"; s.at = now; s.until = now + NIVEL[s.level].piensa; return; }
  if (s.phase === "play") return ensena(s, now);
  if (s.phase === "ensena") { for (const p of s.players) if (p.p === 0) p.in = false; return s.players.some(adentro) ? entra(s, now) : cuentas(s, now); }
  if (s.phase === "susto") return cuentas(s, now);
  // Se acabó la noche
  if (s.noche < s.noches) { s.noche += 1; return anochece(s, now); }
  const top = mejores(s); if (top.length > 1 && s.extras < EXTRAS) { for (const p of s.players) { p.juega = top.includes(p); p.extra = 0; } s.extras += 1; s.noche += 1; return anochece(s, now); }
  s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) sigue donde iba; si estaban escogiendo, con 3, 2, 1. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), k = s.phase === "play" ? d + SIGUE : d; s.at += k; s.until += k;
  for (const p of s.players) if (p.vuelve && p.fin !== "volo") Object.assign(p, { perdio: p.bolsa, bolsa: 0, p: null, fin: "volo" }); // su costal se fue con ellos
  if (s.phase !== "play") return; s.wait = now + SIGUE;
  if (!s.listos && s.players.some(adentro) && s.players.every((q) => !adentro(q) || q.p !== null)) { s.listos = true; s.until = s.wait + LISTOS; } // los que faltaban, volaron
}
/** Sin el azar ni en qué cuarto despierta. Mientras se escoge, solo se sabe quién ya escogió. */
export function view({ rng, despierta, ...s }) {
  const tapa = s.phase === "play" || (s.phase !== "ensena" && s.phase !== "susto");
  return { ...s, players: s.players.map(({ suerte, p, ...q }) => ({ ...q, ya: p !== null, ...(tapa ? {} : { p }) })) };
}
/** Lugares: más oro guardado; en desempate, lo de la noche extra; luego la mejor noche, los cuartos que cruzó y la suerte. `score` = oro. */
export function places(s) {
  if (!s.over) return null;
  const rank = s.players.map((p, seat) => ({ seat, k: [p.casa, p.juega ? 1 : 0, p.extra, p.mejor, p.hondo, p.suerte], score: p.casa }));
  rank.sort((a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return b.k[i] - a.k[i]; return a.seat - b.seat; });
  return rank.map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
