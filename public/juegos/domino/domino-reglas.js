// Reglas de «Dominó de recompensas» (dueño 2026-12-26), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Cada toque planta un cartel de SE BUSCA en tu fila. A los 10 segundos todas las filas caen a la vez y gana la más larga.
//   · Medido de un video (dueño 2026-12-26): 10 s exactos, un toque = una pieza, el número NO se enseña mientras tocas (solo se ve
//     crecer la fila) y al final las filas caen juntas contando; la que se acaba se queda con su número.
//   · Tope de `TOPE` carteles por segundo (con `JUNTOS` de colchón para dos dedos casi a la vez): más rápido que cualquier persona
//     con dos pulgares, pero un botón turbo no gana por mil.
//   · Niveles: 1 Fácil = puro tocar. 2–4 = además llega la Marina: «¡ALTO!». Quien toque mientras mira tira `CASTIGO` de sus carteles.
//     El reloj de los 10 s se detiene durante el alto: todos los niveles tienen el mismo tiempo para tocar.
//   · Empate en primer lugar = desempate de 5 s SOLO de ellos (máx. 3; si nadie toca ya no se repite).
// El teléfono manda { i: número del primer toque, t: hora (de la sala), d: [ms desde t de cada toque] }. Los toques van numerados: si se
// pierde un mensaje se vuelve a mandar y nunca cuentan dos veces.
//
// Cómo tocó cada quien (dueño 2026-12-27: «saber si están haciendo trampa»): la sala guarda a qué hora fue cada toque y el teléfono manda aparte
// { h: número del primer toque, r: ronda, k: con qué, w, a: pantalla, d: [ms desde el toque anterior, x, y, ms apretado, tamaño, …] }. No cambia el
// juego ni sale en `view`: al terminar va a Ohara (`registro`) y lo lee lib/chests/taps.ts. k: "t" dedo · "m" mouse · "k" teclado (x = qué tecla) ·
// "x" lo inventó un programa en la página.
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "domino", MIN = 2, MAX = 4;
export const TIEMPO = 10000, DESEMPATE = 5000, TOPE = 16, JUNTOS = 3, SIGUE = 2600;
/** Lo que tardan en voltearse, correr y patear el primer cartel. */
export const EMPUJE = 2900;
export const ALTOS = { 1: 0, 2: 1, 3: 2, 4: 4 }, CASTIGO = { 1: 0, 2: 3, 3: 5, 4: 8 }, REACCION = { 1: 0, 2: 450, 3: 380, 4: 320 };
/** La entrada: el muelle, Garp y una jugada de muestra (domino.js, `entrada`). */
export const INTRO = 11000;
const EMPATE = 4200, GRACIA = 700, AVISO = 450, HEATS = 3, COLA = 2200, OTRA = 420, LOTE = 40;
/** Lo que se guarda por persona (toda la partida, con desempates): la sala no puede con más. */
const GUARDA = 700, LENTO = 3000;
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Cuándo empieza a caer el cartel `i` (0 = el de adelante): arranca despacio y agarra vuelo. */
const CAE = [0]; export function caida(i) { while (CAE.length <= i) CAE.push(CAE[CAE.length - 1] + Math.max(52, 135 - CAE.length * 1.4)); return CAE[Math.max(0, i)]; }
/** Cuántos de una fila de `n` ya cayeron a los `ms` de la patada. */
export function caidos(n, ms) { if (ms < 0) return 0; let k = 0; while (k < n && caida(k) <= ms) k++; return k; }

const fresh = (now) => ({ n: 0, seq: 0, fuerza: JUNTOS, last: now, hurt: 0, oops: 0 });
export function create(count, seed, now, options) {
  const level = [1, 2, 3, 4].includes(options?.level) ? options.level : 1;
  return { phase: "intro", at: now, until: now + INTRO, level, heat: 0, round: 0, played: false, over: false, rng: seed >>> 0, wait: 0, altos: [], queue: [], toques: Array.from({ length: count }, () => ({ n: 0, r: [] })),
    players: Array.from({ length: count }, () => ({ ...fresh(now), in: true, score: 0, hs: 0, lvl: 0 })) };
}

/** Un toque a la hora `t`: 1 = plantó un cartel · 0 = demasiado seguido · −k = la Marina lo vio y se cayeron k. El teléfono usa la misma. */
export function toca(p, t, altos, level) {
  p.fuerza = Math.min(JUNTOS, p.fuerza + ((t - p.last) * TOPE) / 1000); p.last = t;
  if (altos.some((a) => t >= a.at + REACCION[level] && t < a.end)) {
    if (t - p.hurt < OTRA) return 0;
    const k = Math.min(p.n, CASTIGO[level]); p.hurt = t; p.oops += 1; p.n -= k; return -k;
  }
  if (p.fuerza < 1) return 0;
  p.fuerza -= 1; p.n += 1; return 1;
}
/** Cuánto lleva corriendo el reloj a la hora `t`, sin contar los altos (los que ya se conocen). */
export const corrido = (s, t) => Math.max(0, t - s.at - s.altos.reduce((all, a) => all + Math.max(0, Math.min(t, a.end) - a.at), 0));

export function wakeAt(s) {
  if (s.over) return null;
  if (s.phase !== "play") return s.until;
  return s.queue.length ? Math.min(s.until + GRACIA, s.queue[0].at - AVISO) : s.until + GRACIA;
}
/** La ronda de ahorita en el registro de esa persona. */
function ronda(s, seat, n = s.round) {
  const all = s.toques?.[seat]; if (!all) return null;
  if (n === s.round && !all.r.some((r) => r.n === n)) all.r.push({ n, heat: s.heat, altos: [], t: [], tarde: 0, lag: 0, h: [] });
  return all.r.find((r) => r.n === n) ?? null;
}
/** Cómo tocó: solo se apunta. */
function apunta(s, seat, { h, r, k, w, a, d }) {
  const all = s.toques?.[seat], here = ronda(s, seat, r); if (!here || !Number.isInteger(h) || h < 0 || !["t", "m", "k", "x"].includes(k) || !Array.isArray(d) || d.length % 5 || d.length > 100) return;
  if ((all.m ?? 0) + d.length / 5 > GUARDA) return; const num = (v, top) => Math.min(top, Math.max(0, Math.round(Number(v)) || 0));
  all.m = (all.m ?? 0) + d.length / 5; here.h.push({ i: h, k, w: num(w, 9999), a: num(a, 9999), d: d.map((v, i) => num(v, i % 5 === 3 ? 999 : 9999)) });
}
export function move(s, seat, data, now) {
  if (data?.h !== undefined) { if (s.players[seat] && s.phase !== "intro") apunta(s, seat, data); return false; } // no se ve nada nuevo: no hay que avisarle a nadie
  const p = s.players[seat], from = Number(data?.i), base = Number(data?.t), list = data?.d;
  if (!p || s.phase !== "play" || !p.in || !Number.isInteger(from) || from < 0 || !Number.isFinite(base) || !Array.isArray(list) || list.length > LOTE) return false;
  let any = false;
  for (let k = 0; k < list.length; k++) {
    if (from + k < p.seq) continue; // ya se contó
    const t = Math.min(now, Math.max(base + Number(list[k]), p.last)); if (!Number.isFinite(t)) return any;
    p.seq = from + k + 1; any = true;
    if (t < s.at || t < s.wait || t > s.until) continue;
    const all = s.toques?.[seat], here = ronda(s, seat); if (here) { all.n += 1; if (here.t.length < GUARDA) here.t.push(Math.round(t - s.at)); here.lag = Math.max(here.lag, Math.round(now - t)); if (now - t > LENTO) here.tarde += 1; }
    toca(p, t, s.altos, s.level); s.played = true;
  }
  return any;
}

function play(s, now) {
  const time = s.heat ? DESEMPATE : TIEMPO, stops = s.heat ? Math.min(1, ALTOS[s.level]) : ALTOS[s.level];
  s.phase = "play"; s.round += 1; s.at = now; s.wait = 0; s.altos = []; s.queue = [];
  // Los altos: repartidos entre el segundo 1.8 y el último 1.2, nunca pegados.
  let extra = 0; const from = 1800, room = (time - from - 1200) / Math.max(1, stops);
  for (let i = 0; i < stops; i++) { const at = now + extra + from + room * i + next(s) * room * 0.6, len = 1000 + next(s) * 600; s.queue.push({ at: Math.round(at), end: Math.round(at + len) }); extra += len; }
  s.until = Math.round(now + time + extra);
  for (const p of s.players) Object.assign(p, fresh(now));
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro" || s.phase === "empate") return play(s, now);
  if (s.phase === "play") {
    while (s.queue.length && s.queue[0].at - AVISO <= now) s.altos.push(s.queue.shift());
    if (now < s.until + GRACIA) return;
    for (const all of s.toques ?? []) for (const r of all.r) if (r.n === s.round) r.altos = s.altos.map((a) => [a.at - s.at, a.end - s.at].map(Math.round));
    for (const p of s.players) if (p.in) { if (s.heat) p.hs = p.n; else p.score = p.n; }
    s.phase = "caida"; s.at = now; s.until = Math.round(now + EMPUJE + caida(Math.max(0, ...s.players.map((p) => p.n - 1))) + COLA); return;
  }
  // Ya cayeron todas: ¿hay una sola más larga?
  const live = s.players.filter((p) => p.in), top = Math.max(...live.map((p) => p.n)), tied = live.filter((p) => p.n === top);
  if (tied.length > 1 && s.heat < HEATS && s.played) {
    for (const p of s.players) { p.in = tied.includes(p); if (p.in) p.lvl += 1; }
    s.heat += 1; s.played = false; s.phase = "empate"; s.at = now; s.until = now + EMPATE; return;
  }
  if (tied.length === 1) tied[0].lvl += 1;
  s.phase = "over"; s.over = true; s.at = s.until = now;
}

/** Después de una pausa el reloj sigue donde iba, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return;
  const d = Math.max(0, now - pausedAt);
  if (s.phase !== "play") { s.at += d; s.until += d; return; }
  const k = d + SIGUE; s.at += k; s.until += k; s.wait = now + SIGUE;
  for (const a of [...s.altos, ...s.queue]) { a.at += k; a.end += k; }
  for (const p of s.players) { p.last += k; if (p.hurt) p.hurt += k; }
}
export const view = ({ rng, queue, toques, ...s }) => s; // sin el azar, los altos que vienen ni cómo toca cada quien
/** Para Ohara al terminar: cómo tocó cada lugar. */
export const registro = (s) => s.toques?.map((all) => ({ v: 1, level: s.level, n: all.n, r: all.r })) ?? null;

/** Lugares: la fila más larga; en empate, quien llegó más lejos en los desempates y luego su última fila. */
export function places(s) {
  if (!s.over) return null;
  const rank = s.players.map((p, seat) => ({ seat, k: [p.score, p.lvl, p.hs, -p.oops], score: p.score }));
  rank.sort((a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return b.k[i] - a.k[i]; return a.seat - b.seat; });
  return rank.map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
