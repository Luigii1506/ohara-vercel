// Reglas de «Póker en el Gran Tesoro» (dueño 2027-01-01: «un juego de poker texas holdem donde pueda apostar mis berries»), sin nada de dibujo. Las usan la sala
// (cloudflare-juegos/) y el teléfono. Es el Texas Hold'em sin límite de siempre, sin inventarle nada (reglas de torneo de la TDA):
//   · A cada quien 2 cartas que solo ve esa persona; en la mesa van saliendo 3, 1 y 1. Gana la mejor mano de 5 entre esas 7, o quien quede después de que los demás se retiran.
//   · En tu turno: pasar o pagar, subir, o retirarte. Subir = por lo menos lo que subió la última persona; con todo lo que tienes, siempre se puede.
//   · Si no te alcanza, juegas con lo que traes («todo») y solo compites por esa parte: lo demás va a otro bote.
//   · LO QUE TIENES ENFRENTE ES LO TUYO: entras con `entrada` y sales con lo que te quede. Se acaba cuando alguien se queda con todo o, pasado el tiempo, al terminar esa mano.
//     `score` = con cuánto terminó. Lo de todos junto siempre suma lo mismo que al empezar: nunca se crea ni se pierde nada (lo revisa prueba-poker.mjs, y otra vez Ohara antes de pagar).
//
// SECRETO: el mazo nunca sale en `view`, y `para` le manda a cada quien solo sus cartas; a los demás y a quien mira, nada hasta que se enseñan. Solo OBS ve las de todos (dueño 2027-01-01;
// `TODAS`, con una llave firmada por Ohara; se apaga con `vistas: 0`). Se baraja con el azar fuerte
// del sistema (crypto), NO con la semilla de la mesa: con una semilla de 32 bits alguien podría adivinar las demás cartas viendo las suyas.
// El teléfono manda { k: qué turno, j: "f" retirarse | "c" pasar o pagar | "r" subir, n: a cuánto } · { e: gesto } · { v: 1 } «aquí estoy» · { m: 1 } «enseño mis cartas».
// Contrato de un juego de mesa: ver cloudflare-juegos/README.md.
import { evalua } from "./poker-manos.js";
export const KEY = "poker", MIN = 2, MAX = 8;
/** El lugar de OBS en `para`: ve las cartas de todos. Lo da la llave que firma lib/chests/obs.ts, nunca un teléfono. */
export const TODAS = -2;
/** Con cuánto entra cada quien cuando no se juegan Berries de verdad. */
export const DE_JUEGO = 100;
export const ENTRADAS = [0, 50, 100, 200, 500], MINUTOS = [10, 15, 20, 30, 0];
/** turno = ms para decidir · banco = tiempo extra de toda la partida, se usa solo · ciega = cada cuánto suben. */
export const NIVEL = { 1: { turno: 30_000, banco: 25_000, ciega: 300_000 }, 2: { turno: 20_000, banco: 20_000, ciega: 240_000 }, 3: { turno: 14_000, banco: 12_000, ciega: 180_000 }, 4: { turno: 9000, banco: 8000, ciega: 120_000 } };
/** Las ciegas con 100 de entrada; con más, en proporción. */
const CIEGAS = [[1, 2], [2, 4], [3, 6], [5, 10], [8, 16], [12, 24], [20, 40], [30, 60], [50, 100], [80, 160], [120, 240], [200, 400], [300, 600], [500, 1000]];
/** La entrada: el casino con el nombre · Gild Tesoro · una mano de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2600, tesoro: 3000, muestra: 12_400 }, INTRO = TOMAS.lugar + TOMAS.tesoro + TOMAS.muestra;
/** Lo que dura cada cosa. */
export const REPARTE = 1500, JUNTA = 620, FLOP = 1250, CARTA = 850, ABREN = 1900, SUSPENSO = [1700, 1700, 2600], MUESTRA = 1900, PAGA = 3300, PAGA_SOLO = 2300, FUERA = 1500, FIN = 5200;
/** Un toque que salió a tiempo puede llegar un poquito tarde. */
export const GRACIA = 450;
/** A quien ya no contesta no se le espera: sus turnos pasan rápido hasta que toque algo. */
export const AUSENTE = 1500;
export const GESTOS = 6, CADA_GESTO = 1800;
/** Si en tantas manos seguidas nadie tocó nada, todos se fueron: se acaba y cada quien se queda con lo suyo. */
const SOLAS = 3;

/** Un entero al azar de 0 a n − 1, parejo y que nadie puede adivinar. */
function azar(n) { const tope = Math.floor(4294967296 / n) * n, u = new Uint32Array(1); do crypto.getRandomValues(u); while (u[0] >= tope); return u[0] % n; }
function baraja() { const c = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = azar(i + 1); [c[i], c[j]] = [c[j], c[i]]; } return c; }

export const sigue = (p) => p.out === null;
/** Está en esta mano. */
export const juega = (p) => p.out === null && p.mano && !p.f;
const van = (s) => s.players.filter(juega);
/** Cuántas personas todavía pueden apostar en esta mano. */
const libres = (s) => van(s).filter((p) => !p.a).length;
const vuelta = (s, desde, sirve) => { const n = s.players.length; for (let k = 1; k <= n; k++) { const i = (desde + k + n) % n; if (sirve(s.players[i], i)) return i; } return -1; };
export const ciegasDe = (s) => CIEGAS[Math.min(s.nivel, CIEGAS.length - 1)].map((x) => x * s.base);
export const bote = (s) => s.players.reduce((t, p) => t + p.tot, 0);
/** Lo que tiene que poner para seguir. */
export const debe = (s, i) => Math.min(s.players[i].m, Math.max(0, s.tope - s.players[i].ap));
/** Hasta cuánto puede subir: [mínimo, máximo] en total de esta ronda; null = no puede (ya habló y lo que le subieron no completa una subida, o no le alcanza). */
export function subir(s, i) {
  const p = s.players[i], max = p.ap + p.m; if (max <= s.tope || (p.h && s.tope - p.ah < s.sube)) return null; if (!s.players.some((q, j) => j !== i && juega(q) && !q.a)) return null;
  return [Math.min(max, s.tope + s.sube), max];
}

export function create(count, _seed, now, options = {}) {
  const level = NIVEL[options.level] ? options.level : 2, entrada = ENTRADAS.includes(options.entrada) ? options.entrada : 0, E = entrada || DE_JUEGO, dura = MINUTOS.includes(options.dura) ? options.dura : 15;
  return {
    phase: "intro", at: now, until: now + INTRO, wait: 0, level, entrada, vistas: options.vistas !== 0, E, base: Math.max(1, Math.round(E / 100)), dura, finAt: null, cAt: null, nivel: 0, ultima: false, solas: 0, toco: false,
    players: Array.from({ length: count }, () => ({ m: E, m0: E, ap: 0, tot: 0, mano: false, f: false, a: false, h: false, ah: 0, u: null, c: [], ve: false, bk: NIVEL[level].banco, aus: false, out: null, lugar: 0, gan: 0, top: 0, e: null })),
    n: 0, d: -1, sb: -1, bb: count - 1, calle: 0, mesa: [], mazo: [], turno: -1, tn: 0, ini: 0, hasta: 0, extra: false, tope: 0, sube: 0, paso: "", sig: now + INTRO, desde: now, abierta: false, botes: [], cayeron: 0, hechos: [], hn: 0, over: false,
    ...(options.mazos ? { mazos: options.mazos } : {}), // solo las pruebas
  };
}
const di = (s, t, h) => { s.hechos.push({ ...h, t, k: ++s.hn }); if (s.hechos.length > 14) s.hechos.shift(); };
const pon = (s, t, paso, ms) => { s.paso = paso; s.desde = t; s.sig = t + ms; };

function nuevaMano(s, t) {
  const quedan = s.players.filter((p) => sigue(p) && p.m > 0); s.solas = s.toco ? 0 : s.solas + 1; s.toco = false;
  if (quedan.length < 2 || (s.finAt !== null && t >= s.finAt) || s.solas > SOLAS) return acaba(s, t);
  let subio = false; while (t >= s.cAt && s.nivel < CIEGAS.length - 1) { s.nivel++; s.cAt += NIVEL[s.level].ciega; subio = true; } const [sb, bb] = ciegasDe(s); if (subio) di(s, t, { h: "ciegas", a: sb, b: bb });
  s.n++; const c = s.mazos?.length ? s.mazos.shift() : baraja(); let k = 0;
  // La ciega grande siempre avanza a la siguiente persona: nadie la paga dos veces seguidas ni se la salta, aunque alguien haya salido.
  const vive = (p) => sigue(p) && p.m > 0; s.bb = vuelta(s, s.bb, vive); const atras = (i) => { for (let q = 1; q <= s.players.length; q++) { const j = (i - q + s.players.length * 2) % s.players.length; if (vive(s.players[j])) return j; } return i; };
  s.sb = atras(s.bb); s.d = quedan.length === 2 ? s.sb : atras(s.sb);
  for (const p of s.players) Object.assign(p, { mano: vive(p), m0: p.m, ap: 0, tot: 0, f: false, a: false, h: false, ah: 0, u: null, c: [], ve: false, gano: 0 });
  for (let v = 0; v < 2; v++) for (let q = 1, i = s.d; q <= s.players.length; q++) { i = (s.d + q) % s.players.length; if (s.players[i].mano) s.players[i].c.push(c[k++]); }
  s.mazo = c.slice(k); s.mesa = []; s.calle = 0; s.botes = []; s.turno = -1; s.abierta = false; s.cayeron = 0; s.tope = bb; s.sube = bb; paga(s, s.sb, sb); paga(s, s.bb, bb);
  pon(s, t, "reparte", REPARTE + quedan.length * 130);
}
/** Pone eso enfrente (o todo lo que tenga, si no le alcanza). */
function paga(s, i, n) { const p = s.players[i], x = Math.min(n, p.m); p.m -= x; p.ap += x; p.tot += x; if (!p.m) p.a = true; return x; }

/** ¿A esa persona le falta hablar? */
const falta = (s, i) => { const p = s.players[i]; return juega(p) && !p.a && (p.ap < s.tope || (!p.h && libres(s) > 1)); };
function turno(s, desde, t) {
  if (van(s).length < 2) return cierra(s, t); const i = vuelta(s, desde, (_, j) => falta(s, j)); if (i < 0) return cierra(s, t);
  s.turno = i; s.tn++; s.ini = t; s.extra = false; s.hasta = t + (s.players[i].aus ? AUSENTE : NIVEL[s.level].turno); s.paso = "turno"; s.desde = t; s.sig = s.hasta + (s.players[i].aus ? 0 : GRACIA);
}
function haz(s, i, j, n, t) {
  const p = s.players[i], antes = s.tope; if (s.extra) p.bk = Math.max(0, p.bk - Math.max(0, t - s.ini - NIVEL[s.level].turno)); let que = j, puso = 0;
  if (j === "f") p.f = true; else if (j === "c") { puso = paga(s, i, Math.max(0, s.tope - p.ap)); que = puso ? "c" : "p"; }
  else {
    puso = paga(s, i, n - p.ap); que = antes ? "r" : "b"; const mas = p.ap - antes; s.tope = p.ap;
    // Una subida completa les vuelve a dar la palabra a todos. Una incompleta (alguien con todo) solo se paga.
    if (mas >= s.sube) { s.sube = mas; for (const q of s.players) if (q !== p) q.h = false; }
  }
  p.h = true; p.ah = s.tope; if (p.a && que !== "f") que = "t"; p.u = { j: que, n: p.ap, t }; di(s, t, { h: que, i, n: que === "p" || que === "f" ? 0 : p.ap, p: puso }); s.turno = -1; turno(s, i, t);
}

function cierra(s, t) {
  s.turno = -1; // lo que nadie pagó, regresa
  const [x, y] = s.players.map((p, i) => ({ p, i })).filter((q) => q.p.ap).sort((a, b) => b.p.ap - a.p.ap), sobra = x ? x.p.ap - (y?.p.ap ?? 0) : 0;
  if (sobra > 0) { x.p.ap -= sobra; x.p.tot -= sobra; x.p.m += sobra; if (x.p.a) x.p.a = false; }
  pon(s, t, "junta", s.players.some((p) => p.ap) ? JUNTA : 60);
}
function calle(s, t) {
  const c = ++s.calle === 1 ? 3 : 1; s.mazo.shift(); s.mesa.push(...s.mazo.splice(0, c)); s.tope = 0; s.sube = ciegasDe(s)[1]; for (const p of s.players) Object.assign(p, { ap: 0, h: false, ah: 0, ...(juega(p) && !p.a ? { u: null } : {}) });
  pon(s, t, "calle", s.abierta ? SUSPENSO[s.calle - 1] + (c === 3 ? 500 : 0) : c === 3 ? FLOP : CARTA);
}
/** Los botes: por cada tanto que alguien con todo alcanzó a poner, quiénes compiten por él. */
export function botesDe(s) {
  const out = []; let hecho = 0; for (const L of [...new Set(s.players.filter(juega).map((p) => p.tot))].sort((a, b) => a - b)) {
    const v = s.players.reduce((t, p) => t + Math.min(p.tot, L) - Math.min(p.tot, hecho), 0), g = s.players.flatMap((p, i) => (juega(p) && p.tot >= L ? [i] : [])), ult = out.at(-1); hecho = L;
    if (!v) continue; if (ult && ult.g.length === g.length) ult.v += v; else out.push({ v, g });
  }
  const resto = bote(s) - out.reduce((t, b) => t + b.v, 0); if (resto && out.length) out.at(-1).v += resto; return out;
}
function reparteBotes(s, t) {
  const vivos = van(s), solo = vivos.length === 1, fuerza = s.players.map((p) => (juega(p) && !solo ? evalua([...p.c, ...s.mesa]) : 0)); s.botes = [];
  for (const b of botesDe(s).reverse()) {
    const top = Math.max(...b.g.map((i) => fuerza[i])), g = b.g.filter((i) => fuerza[i] === top), cada = Math.floor(b.v / g.length); let sobra = b.v - cada * g.length; const da = {};
    // Lo que no se puede partir parejo va de uno en uno, empezando a la izquierda de quien repartió.
    for (let q = 1; q <= s.players.length; q++) { const i = (s.d + q) % s.players.length; if (!g.includes(i)) continue; const x = cada + (sobra > 0 ? 1 : 0); sobra--; da[i] = x; const p = s.players[i]; p.m += x; p.gano = (p.gano ?? 0) + x; }
    s.botes.push({ v: b.v, g, da, solo, mano: solo ? null : top });
  }
  for (const p of s.players) { if (p.gano) { p.gan++; p.top = Math.max(p.top, p.gano); } p.ap = 0; p.tot = 0; p.a = false; }
  // Las que se quedaron sin nada: en la misma mano, va antes quien había empezado con más.
  const caen = s.players.filter((p) => p.mano && p.out === null && !p.m).sort((a, b) => a.m0 - b.m0); caen.forEach((p) => { p.out = s.n; p.lugar = ++s.cuenta; }); s.cayeron = caen.length; di(s, t, { h: "gana", b: s.botes.map((b) => [b.v, b.g]) }); for (const p of caen) di(s, t, { h: "fuera", i: s.players.indexOf(p) });
  pon(s, t, "paga", (solo ? PAGA_SOLO : PAGA + 900 * (s.botes.length - 1)) + (caen.length ? FUERA : 0));
}
function acaba(s, t) { s.phase = "fin"; s.at = t; s.until = s.sig = t + FIN; s.turno = -1; s.paso = ""; s.mesa = []; for (const p of s.players) p.mano = false; }

/** Lo que toca a esa hora. La sala la llama cuando `wakeAt` ya pasó. */
export function advance(s, now) {
  if (s.over || now < s.sig) return; const t = s.sig;
  if (s.phase === "intro") { s.phase = "play"; s.at = t; s.cuenta = 0; s.toco = true; s.cAt = t + NIVEL[s.level].ciega; s.finAt = s.dura ? t + s.dura * 60_000 : null; return nuevaMano(s, t); }
  if (s.phase === "fin") { s.phase = "over"; s.over = true; return; }
  if (s.finAt !== null && !s.ultima && t >= s.finAt) { s.ultima = true; di(s, t, { h: "ultima" }); }
  if (s.paso === "reparte") return turno(s, s.bb, t);
  if (s.paso === "turno") {
    const i = s.turno, p = s.players[i]; if (!p.aus && !s.extra && p.bk > 400) { s.extra = true; s.hasta += p.bk; s.sig = s.hasta + GRACIA; return; }
    p.aus = true; return haz(s, i, debe(s, i) ? "f" : "c", 0, t);
  }
  if (s.paso === "junta") {
    for (const p of s.players) p.ap = 0; if (van(s).length < 2) return reparteBotes(s, t);
    if (s.calle === 3) { if (s.abierta) return reparteBotes(s, t); for (const p of van(s)) p.ve = true; return pon(s, t, "muestra", MUESTRA); }
    if (!s.abierta && libres(s) < 2) { s.abierta = true; for (const p of van(s)) p.ve = true; di(s, t, { h: "abren" }); return pon(s, t, "abren", ABREN); } return calle(s, t);
  }
  if (s.paso === "abren") return calle(s, t);
  if (s.paso === "calle") return turno(s, s.d, t);
  if (s.paso === "muestra") return reparteBotes(s, t);
  if (s.paso === "paga") return nuevaMano(s, t);
}
export const wakeAt = (s) => (s.over ? null : s.sig);

export function move(s, i, d, now) {
  const p = s.players[i]; if (!p || !d || typeof d !== "object" || s.phase !== "play" || now < s.wait) return false;
  if (d.e !== undefined) { if (!Number.isInteger(d.e) || d.e < 0 || d.e >= GESTOS || (p.e && now - p.e.t < CADA_GESTO)) return false; p.e = { g: d.e, t: now }; return true; }
  if (d.v) { s.toco = true; if (!p.aus) return false; p.aus = false; if (s.turno === i) { s.hasta = now + NIVEL[s.level].turno; s.ini = now; s.sig = s.hasta + GRACIA; } return true; }
  if (d.m) { if (s.paso !== "paga" || !p.c.length || p.ve || !p.gano) return false; p.ve = true; return true; }
  if (s.paso !== "turno" || s.turno !== i || d.k !== s.tn || now > s.sig) return false; const t = Math.min(now, s.hasta);
  if (d.j === "r") { const r = subir(s, i); if (!r || !Number.isInteger(d.n) || d.n > r[1] || d.n < r[0]) return false; } else if (d.j !== "f" && d.j !== "c") return false;
  s.toco = true; p.aus = false; haz(s, i, d.j === "f" && !debe(s, i) ? "c" : d.j, d.n, Math.max(s.desde, t)); return true; // retirarse gratis no existe: pasa
}
/** Un gesto no cambia nada más: basta mandar eso. */
export const ligero = (s, i, d) => (d?.e !== undefined ? { e: [i, s.players[i].e.g, s.players[i].e.t] } : null);

export function resume(s, now, pausedAt) {
  const mas = now - pausedAt + 3200; s.wait = now + 3200; for (const k of ["at", "until", "sig", "desde", "ini", "hasta", "cAt", "finAt"]) if (s[k] !== null) s[k] += mas; for (const p of s.players) { if (p.u) p.u.t += mas; if (p.e) p.e.t += mas; } for (const h of s.hechos) h.t += mas;
}

/** Lo que se manda. `sec` = las cartas de cada quien: `para` se las quita a los demás SIEMPRE antes de que salga de la sala. El mazo no sale nunca. */
export function view(s) { const { mazo, mazos, cuenta, toco, solas, ...v } = s; return { ...v, sec: s.players.map((p) => p.c), players: s.players.map(({ c, ...p }) => ({ ...p, c: p.ve ? c : null })) }; }
/** `i` = ese lugar; −1 = quien solo mira; `TODAS` = OBS (`todas` = las cartas de cada lugar). */
export function para(v, i) { const { sec, ...resto } = v; return { ...resto, mias: (i >= 0 && sec?.[i]) || [], ...(i === TODAS && v.vistas ? { todas: sec } : {}) }; }

/** Quién va en qué lugar: primero quien tiene más; luego quienes cayeron, del último al primero. Con lo mismo, quien ganó más botes. */
export const orden = (s) => s.players.map((p, seat) => ({ seat, p })).sort((a, b) => b.p.m - a.p.m || b.p.lugar * (b.p.out !== null) - a.p.lugar * (a.p.out !== null) || b.p.gan - a.p.gan || a.seat - b.seat).map(({ seat, p }, k) => ({ seat, place: k + 1, score: p.m }));
export const places = (s) => (s.over ? orden(s) : null);
