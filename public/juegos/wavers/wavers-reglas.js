// Reglas de «Carrera de wavers» (dueño 2026-12-31: «lo más cerca de Mario Kart»), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Carrera de 2 a 8 por Skypiea, de una pista o la copa de las 3, con objetos. El plan y lo medido del original: docs/juego-wavers.md. Cómo se maneja: manejo.js · las pistas: pistas.js · los objetos: objetos.js.
//   · Siempre corren 8: los lugares que falten los llenan computadoras (`llena`). Van al final de `players` y no salen en `places`: los lugares de la gente se cuentan solo entre ellos.
//   · CADA TELÉFONO manda dónde va su waver, como en Dressrosa: a esta velocidad, corregirla se sentiría como jalones. La sala revisa que se pueda (qué tan rápido, por dónde, que pase por toda la pista).
//   · A quién le pega algo lo dice el teléfono de quien lo recibe: si en tu pantalla lo esquivaste, lo esquivaste. Qué objeto te sale lo escoge la sala (`rng`, NUNCA sale en `view`).
//   · Aquí casi todo viaja en pedacitos (`bit`): `recibe()` hace lo mismo con cada uno en la sala y en los teléfonos; cada `LATIDO` va todo completo.
//   · Puntos por carrera: 10, 8, 6, 5, 4, 3, 2 y 1. Empate = quien llegó mejor en la última. Cuando llega el primero, a los demás les quedan `CIERRA`.
// Pruebas: cloudflare-juegos/prueba-wavers.mjs.
import { arma } from "./pista.js";
import { PISTAS } from "./pistas.js";
import { NIVEL } from "./manejo.js";
import { ESPERA, FRENESI, FRENETICO, NUBE, OBJETOS, RAIGO, THOR, sortea } from "./objetos.js";
export const KEY = "wavers", MIN = 2, MAX = 8, CUPO = 8;
export { NIVEL };
/** Lo que se puede escoger (los mismos en lib/chests/rules.ts). pista: 0 = una al azar · 1 a 3 = esa · 4 = la copa de las 3. objetos: 0 = sin · 1 = como el original · 2 = muchos. */
export const ESCOGE = { pista: [0, 1, 2, 3, 4], vueltas: [1, 2, 3], objetos: [0, 1, 2], traes: [1, 2, 3] };
export const PUNTOS = [10, 8, 6, 5, 4, 3, 2, 1];
/** La entrada: el vuelo por la pista · Gan Fall · una jugada de muestra. */
export const TOMAS = { lugar: 5200, gan: 3800, muestra: 6600 }, INTRO = TOMAS.lugar + TOMAS.gan + TOMAS.muestra;
/** El semáforo · el vuelo por la pista antes de cada carrera de la copa · la tabla al terminar cada una · el final · cada cuánto va todo · lo que se espera al primero en llegar · después de una pausa. */
export const SEMAFORO = 4300, VUELO = 4200, CORTE = 7500, UNICA = 5600, FIN = 2800, LATIDO = 2500, CIERRA = 30000, SIGUE = 2600, MAXIMO = 420000;
/** Una caja usada tarda esto en volver · lo que pasa antes de que la misma persona abra otra (una fila de cajas = un objeto) · el oro · la ruleta. */
export const CAJA = 1500, OTRA_CAJA = 700, ORO = { vuelve: 5000, tope: 10 }, RULETA = 2300;
/** Sin mandar nada este rato, la computadora maneja por ti hasta que regreses. */
export const AUSENTE = 5000;
/** Las banderitas de cada waver (`m`). */
export const B = { der: 1, derecha: 2, n1: 4, n2: 8, turbo: 16, aire: 32, planea: 64, cae: 128, saca: 256, golpe: 512, vuela: 1024, mantra: 2048, pierre: 4096, chico: 8192, frena: 16384, inm: 32768, hop: 65536, ramal: 131072, truco: 262144 };
export const banderas = (w) => (w.der ? B.der | (w.der > 0 ? B.derecha : 0) | (w.nivel << 2) : 0) | (w.turbo > 0 ? B.turbo : 0) | (w.aire ? B.aire : 0) | (w.planea ? B.planea : 0) | (w.cae > 0 ? B.cae : 0) | (w.saca > 0 ? B.saca : 0) | (w.golpe > 0 ? B.golpe | (w.gk === "vuela" ? B.vuela : 0) : 0) | (w.mantra > 0 ? B.mantra : 0) | (w.pierre > 0 ? B.pierre : 0) | (w.chico > 0 ? B.chico : 0) | (w.frena ? B.frena : 0) | (w.inm > 0 ? B.inm : 0) | (w.hop > 0 ? B.hop : 0) | (w.r >= 0 ? B.ramal : 0) | (w.gracia > 0 ? B.truco : 0);

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Las pistas ya armadas: pesan, y son siempre las mismas. */
const hechas = new Map(); export function pistaDe(n, espejo = false) { const k = `${n}|${espejo}`; if (!hechas.has(k)) { if (hechas.size > 3) hechas.delete(hechas.keys().next().value); hechas.set(k, arma(PISTAS[n], espejo)); } return hechas.get(k); }
export const pista = (s) => pistaDe(s.pistas[s.carrera], s.espejo);
/** Qué pistas tocan. Se sabe desde que esperan (`previo`), para que cada teléfono la tenga lista al empezar. */
/** Sí o no: Studio los manda como 1 y 0. */
const si = (v, d = true) => (v === undefined || v === null ? d : Boolean(v));
export const cuales = (op, seed) => (op?.pista === 4 ? [0, 1, 2] : [op?.pista >= 1 && op.pista <= 3 ? op.pista - 1 : (seed >>> 0) % 3]);
export const previo = (op, seed) => ({ pistas: cuales(op, seed), espejo: si(op?.espejo, false), ayuda: si(op?.ayuda), llena: si(op?.llena), level: op?.level, traes: op?.traes, objetos: op?.objetos, vueltas: op?.vueltas });

const nuevo = (compu) => ({ compu, score: 0, gano: 0, llego: 0, q: 0, c: 0, t: 0, h: 0, auto: false, x: 0, y: 0, z: 0, a: 0, v: 0, i: 0, o: 0, m: 0, e: 0, vu: [], fin: null, oro: 0, obj: [], ct: 0, fr: 0, fk: null, fu: 0, ch: 0, ip: 0, mal: 0, dio: 0, mejor: [], mala: 0 });
export function create(count, seed, now, op) {
  const pick = (k, d) => (ESCOGE[k].includes(op?.[k]) ? op[k] : d), total = !si(op?.llena) ? count : Math.max(count, CUPO);
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level: NIVEL[op?.level] ? op.level : 2, pistas: cuales(op, seed), carrera: 0, vueltas: pick("vueltas", 2), objetos: pick("objetos", 1), traes: pick("traes", 3), frenesi: si(op?.frenesi), ayuda: si(op?.ayuda), espejo: si(op?.espejo, false), gente: count, sale: 0, wait: 0, foto: 0, cierra: 0, n: 0, cosas: [], cajas: [], oros: [], ult: {}, rng: seed >>> 0, bit: null, players: Array.from({ length: total }, (_, i) => nuevo(i >= count)) };
  s.grid = s.players.map((_, i) => i).map((i) => [next(s), i]).sort((a, b) => a[0] - b[0]).map((q) => q[1]); acomoda(s, now); return s;
}
/** Todos a la salida. En la copa, quien va ganando sale hasta atrás. */
function acomoda(s, now) {
  const P = pista(s); s.cosas = []; s.cajas = P.cajas.map(() => 0); s.oros = P.oros.map(() => 0); s.ult = {}; if (s.carrera) s.grid = s.players.map((_, i) => i).sort((a, b) => s.players[a].score - s.players[b].score || b - a);
  s.players.forEach((p, i) => { const l = salida(s, i), q = P.en((((P.N - Math.round(l.atras / P.paso)) % P.N) + P.N) % P.N, l.lat); Object.assign(p, { gano: 0, llego: 0, t: now, h: 0, auto: false, x: q.x, y: q.y, z: q.z, a: P.M(q.i).a, v: 0, i: q.i, o: 0, m: 0, e: -l.atras, vu: [], fin: null, oro: 0, obj: [], ct: 0, fr: 0, fk: null, fu: 0, ch: 0, ip: 0, mala: 0 }); p.c++; });
}
/** Dónde sale cada quien: de dos en dos, en zigzag. */
export function salida(s, i) { const l = s.grid.indexOf(i); return { atras: 5 + l * 3.3, lat: l % 2 ? 2.7 : -2.7 }; }
export const tope = (s) => NIVEL[s.level];
/** Segundos de carrera. */
export const hora = (s, t) => (t - s.sale) / 1000;
/** Cómo van: primero los que ya llegaron. `rec(i)` = por dónde va cada quien (si se sabe algo más nuevo que lo de la sala). */
export function carrera(s, rec = (i) => s.players[i].e) { return s.players.map((_, i) => i).sort((a, b) => { const p = s.players[a], q = s.players[b]; return p.fin !== null || q.fin !== null ? (p.fin ?? Infinity) - (q.fin ?? Infinity) || rec(b) - rec(a) : rec(b) - rec(a) || a - b; }); }
/** Lo que ya puede usar: cada objeto trae su propia ruleta (`r` = cuándo termina), así lo que ya traías nunca se esconde. El que sigue girando siempre va al final. */
export const listos = (p, t) => p.obj.filter((o) => t >= o.r);
const n3 = (l) => Array.isArray(l) && l.length === 3 && l.every((v) => Number.isInteger(v) && Math.abs(v) < 2e5);

export function move(s, seat, d, now) { const va = juega(s, seat, d, now); if (va && s.bit.k !== "p" && s.bit.k !== "c") s.bit.q = s.players[seat].q; return va; }
function juega(s, seat, d, now) {
  s.bit = null; const p = s.players[seat]; if (!p || s.phase !== "play" || now < s.wait || now < s.sale - 50 || !Number.isInteger(d?.q) || d.q <= p.q || d.q > p.q + 20000) return false;
  const t = Math.round(Math.min(now, Math.max(now - 900, Number(d.t) || now))), P = pista(s);
  if (!d.bot) { if (p.auto && d.c === p.c) p.auto = false; if (d.c === p.c) p.h = now; }
  if (d.p && d.u === undefined) return camina(s, P, p, seat, d, t, now);
  p.q = d.q;
  if (Number.isInteger(d.b)) return caja(s, P, p, seat, d.b, now);
  if (Array.isArray(d.g)) { const l = d.g.filter((g) => Number.isInteger(g) && P.oros[g] && now >= s.oros[g] - 400 && Math.hypot(P.oros[g].x - p.x, P.oros[g].z - p.z) < 40).slice(0, 8); if (!l.length) return false; s.bit = { k: "g", i: seat, l, t: now }; return recibe(s, s.bit); }
  if (d.u !== undefined) return usa(s, P, p, seat, d, t, now);
  if (d.h !== undefined) return golpe(s, p, seat, d, now);
  return false;
}
function camina(s, P, p, seat, d, t, now) {
  if (d.c !== p.c || !n3(d.p) || p.fin !== null) return false; const [x, y, z] = d.p.map((v) => v / 100), v0 = tope(s), dt = Math.max(0, t - p.t) / 1000, salto = Math.hypot(x - p.x, z - p.z), i = Number.isInteger(d.i) ? ((d.i % P.N) + P.N) % P.N : -1, q = P.M(i), rescate = Boolean((Number(d.m) | p.m) & (B.cae | B.saca)); let av = i - p.i; if (av > P.N / 2) av -= P.N; if (av < -P.N / 2) av += P.N;
  const cerca = i >= 0 && (Math.hypot(q.x - x, q.z - z) < q.w + q.g + 15 || (q.ramal !== undefined || P.ramales.length ? P.ramales.some((C) => C.m.some((m, j) => j % 4 === 0 && Math.hypot(m.x - x, m.z - z) < C.M(j).w + 9)) : false));
  // ¿Se puede? Nadie va a más del doble, ni avanza más pista de la que recorrió, ni llega antes de tiempo.
  const ok = cerca && t >= p.t - 5 && (rescate ? salto < 190 && av < 185 : salto <= v0 * 2 * dt + 5 && av * P.paso <= salto * 1.5 + 9) && p.e + av * P.paso <= v0 * 1.5 * Math.max(0, (t - s.sale) / 1000) + 40;
  p.q = d.q; if (!ok) { if (++p.mala > 4) { p.mala = 0; p.c++; s.bit = { k: "c", i: seat, c: p.c }; return true; } return false; } p.mala = 0;
  const e = p.e + av * P.paso, bit = { k: "p", i: seat, q: d.q, t, p: d.p, a: Math.round(Number(d.a) || 0), v: Math.max(0, Math.min(1200, Math.round(Number(d.v) || 0))), n: i, o: Math.max(-400, Math.min(400, Math.round(Number(d.o) || 0))), m: Math.round(Number(d.m) || 0) & 524287, e: Math.round(e * 10) / 10 }, meta = P.largo * (p.vu.length + 1);
  if (e >= meta) { const u = p.t + ((t - p.t) * (meta - p.e)) / Math.max(0.01, e - p.e); bit.w = Math.round(u - s.sale); if (p.vu.length + 1 >= s.vueltas) bit.f = bit.w; }
  s.bit = bit; recibe(s, bit); if (bit.f !== undefined) llega(s, now); return true;
}
function caja(s, P, p, seat, b, now) {
  const c = P.cajas[b]; if (!c || !s.objetos || p.fin !== null || now < p.ct + OTRA_CAJA / 2 || Math.hypot(c.x - p.x, c.z - p.z) > 45 || (now < s.cajas[b] && now > s.cajas[b] - (s.objetos === 2 ? 900 : CAJA) + 350)) return false;
  const bit = { k: "b", i: seat, b, t: now }; if (p.obj.length < s.traes && !(p.fk && now < p.fr)) { // una caja = UN objeto (dueño 2027-01-01)
    const l = carrera(s), atras = l.length < 2 ? 0 : l.indexOf(seat) / (l.length - 1), h = hora(s, now), rnd = () => next(s), [u, v] = p.obj, par = s.frenesi && s.traes === 3 && v && u.k === v.k && FRENESI.includes(u.k) ? u.k : null;
    const k = par && rnd() < FRENETICO.sale * (s.objetos === 2 ? 2 : 1) ? par : sortea(rnd, atras, h, s.ult, p.obj.map((o) => o.k)); if (ESPERA[k]?.[1]) s.ult[k] = h; bit.o = { k, n: k === "tres" ? 3 : 1 }; if (k === par) bit.fk = k;
  } s.bit = bit; return recibe(s, bit);
}
/** ¿Está en Frenesí (juntó tres iguales)? Avienta ese sin parar y sin gastarlo. `antes` = lo que se perdona al empezar. */
export const frenetico = (p, t, antes = 0) => p.fk !== null && t < p.fr && t >= p.fr - FRENETICO.t - antes;
function usa(s, P, p, seat, d, t, now) {
  const loco = frenetico(p, now, 250), o = loco ? { k: p.fk } : p.obj[d.u]; if (!o || now < (o.r ?? 0) - 250 || p.fin !== null || !n3(d.p) || (loco && now < p.fu + FRENETICO.cada - 130) || Math.hypot(d.p[0] / 100 - p.x, d.p[2] / 100 - p.z) > 45) return false;
  const i = Number.isInteger(d.i) ? ((d.i % P.N) + P.N) % P.N : p.i, bit = { k: "u", i: seat, u: loco ? -1 : d.u, o: o.k, t: now }, base = { id: ++s.n, k: o.k, i: seat, t, p: d.p, a: Math.round(Number(d.a) || 0), n: i, d: d.d === -1 ? -1 : 1 };
  if (o.k === "nube") bit.x = base; if (o.k === "bola") { if (base.d < 0) base.a += 3142; bit.x = base; }
  if (o.k === "tiburon") { const l = carrera(s).filter((j) => s.players[j].fin === null), j = l[l.indexOf(seat) - 1]; if (j === undefined || base.d < 0) { base.k = "bola"; if (base.d < 0) base.a += 3142; } else base.j = j; base.e = p.e; bit.x = base; }
  if (o.k === "thor") { const j = carrera(s).find((q) => s.players[q].fin === null); if (j === undefined) return false; Object.assign(base, { j, t: now, t1: now + THOR.avisa }); bit.x = base; }
  if (o.k === "raigo") { const l = carrera(s), yo = l.indexOf(seat); bit.l = l.slice(0, yo).filter((j) => { const q = s.players[j]; return q.fin === null && !(q.m & (B.mantra | B.pierre)); }).map((j, k) => [j, Math.round(RAIGO.t - (k * RAIGO.primero) / 3)]); }
  if (o.k === "impacto") bit.r = (Array.isArray(d.x) ? d.x : []).filter((id) => s.cosas.some((c) => c.id === id)).slice(0, 6);
  s.bit = bit; return recibe(s, bit);
}
/** «Me pegó»: `h` = el objeto, o `-1 - j` = me llevó alguien con Mantra, con Pierre o con su Dial de impacto. */
function golpe(s, p, seat, d, now) {
  const o = d.h > 0 ? s.cosas.find((c) => c.id === d.h) : null, de = o ? o.i : d.h < 0 ? -1 - d.h : -1; if ((d.h > 0 && !o) || p.fin !== null || !Number.isInteger(de) || de >= s.players.length) return false;
  const bit = { k: "h", i: seat, j: de, t: now, ...(o ? { id: o.id, o: o.k } : {}) }; if (d.tapa && o && (o.k === "tiburon" || o.k === "bola")) { const u = p.obj.findIndex((q) => q.k === "nube"); if (u >= 0) bit.u = u; } s.bit = bit; return recibe(s, bit);
}
/** Lo que cambia con un pedacito. Igual en la sala y en los teléfonos. `ya` = ese teléfono ya se lo había descontado. `ch` = hasta cuándo está chiquito · `ip` = cuándo usó su Dial de impacto. */
export function recibe(s, b) {
  const p = s.players[b.i]; if (!p) return false; if (b.q > p.q) p.q = b.q;
  if (b.k === "p") { Object.assign(p, { t: b.t, x: b.p[0] / 100, y: b.p[1] / 100, z: b.p[2] / 100, a: b.a / 1000, v: b.v / 10, i: b.n, o: b.o / 100, m: b.m, e: b.e }); if (b.w !== undefined && b.w > (p.vu.at(-1) ?? 0)) p.vu.push(b.w); if (b.f !== undefined) { p.fin = b.f; p.obj = []; p.fk = null; } return true; }
  if (b.k === "c") { p.c = b.c; return true; }
  if (b.k === "g") { for (const g of b.l) s.oros[g] = b.t + ORO.vuelve; p.oro = Math.min(ORO.tope, p.oro + b.l.length); return true; }
  if (b.k === "b") { s.cajas[b.b] = b.t + (s.objetos === 2 ? 900 : CAJA); p.ct = b.t; if (b.o) { p.obj.push({ ...b.o, r: b.t + RULETA }); /* se agrega al final: así no pisa lo que ese teléfono ya usó y la sala todavía no sabe */ if (b.fk) { p.fk = b.fk; p.fr = b.t + RULETA + FRENETICO.t; } } return true; }
  if (b.k === "u") {
    if (!b.ya) { if (b.u < 0) p.fu = b.t; else { const o = p.obj[b.u]; if (o && --o.n <= 0) p.obj.splice(b.u, 1); } if (b.u < 0 && p.obj.length) p.obj = []; if (b.o === "oro") p.oro = Math.min(ORO.tope, p.oro + 3); } if (b.o === "impacto") p.ip = b.t; for (const [j, ms] of b.l ?? []) if (s.players[j]) s.players[j].ch = b.t + ms;
    if (b.x) { s.cosas.push(b.x); const l = s.cosas.filter((c) => c.k === "nube"); if (l.length > NUBE.tope) s.cosas.splice(s.cosas.indexOf(l[0]), 1); } if (b.r?.length) s.cosas = s.cosas.filter((c) => !b.r.includes(c.id)); return true;
  }
  if (b.k === "h") { if (b.id && b.o !== "thor") s.cosas = s.cosas.filter((c) => c.id !== b.id); if (b.u !== undefined) { p.obj.splice(b.u, 1); return true; } p.oro = Math.max(0, p.oro - 3); p.mal++; if (b.j >= 0 && b.j !== b.i && s.players[b.j]) s.players[b.j].dio++; return true; }
  return false;
}
/** Lo que se manda de cada jugada: siempre el pedacito. */
export const ligero = (s) => s.bit;
/** Los lugares que maneja una computadora: los que se llenaron y los de quien se fue. Esto lo lee la sala para tener despiertas a las computadoras. */
export const relleno = (s) => s.players.flatMap((p, i) => (p.compu ? [i] : []));
/** Alguien dejó de mandar: la computadora sigue por esa persona desde donde va (y su teléfono, al volver, toma ese lugar). */
export function toma(s, i) { const p = s.players[i]; if (p.auto || p.compu) return null; p.auto = true; p.c++; return { k: "c", i, c: p.c }; }

function llega(s, now) { const l = s.players.filter((p) => !p.compu), todos = l.every((p) => p.fin !== null); if (!s.cierra) s.cierra = now + CIERRA; s.until = Math.min(s.until, todos ? now + 2400 : s.cierra); }
export function wakeAt(s) { return s.over ? null : s.phase === "play" ? Math.min(s.foto, s.until) : s.until; }
function corre(s, now, vuelo) { s.phase = "play"; s.at = now; s.sale = now + vuelo + SEMAFORO; s.until = s.sale + MAXIMO; s.cierra = 0; s.foto = now + LATIDO; for (const p of s.players) { p.t = s.sale; p.h = s.sale; } }
/** Se acabó la carrera: los puntos de cada quien. */
function corta(s, now) {
  carrera(s).forEach((i, k) => { const p = s.players[i]; p.llego = k + 1; p.gano = PUNTOS[k] ?? 0; p.score += p.gano; p.mejor.push({ p: s.pistas[s.carrera], t: p.fin, v: p.vu.length ? Math.min(...p.vu.map((v, j) => v - (p.vu[j - 1] ?? 0))) : null, l: k + 1 }); });
  s.cosas = []; s.phase = "corte"; s.at = now; s.until = now + (s.pistas.length > 1 ? CORTE : UNICA);
}
export function advance(s, now) {
  if (s.over) return; s.bit = null; if (s.phase === "intro") return corre(s, now, 0);
  if (s.phase === "play") { s.foto = now + LATIDO; if (now >= s.until) return corta(s, now); s.cosas = s.cosas.filter((c) => (c.k === "nube" ? now - c.t < NUBE.t : c.k === "thor" ? now < c.t1 + 900 : now - c.t < 9500)); return; }
  if (s.phase === "corte") { if (s.carrera + 1 < s.pistas.length) { s.carrera++; acomoda(s, now); return corre(s, now, VUELO); } s.phase = "fin"; s.at = now; s.until = now + FIN; return; }
  s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Practicar mientras esperas: la misma pista, sin nadie más y sin que se acabe. */
export function ensaya(op, seed, now) { const s = create(1, seed, now, { ...op, pista: cuales(op, seed)[0] + 1, llena: false, frenesi: false }); corre(s, now, -SEMAFORO + 1200); s.vueltas = 999; s.until = now + 36e5; return s; }
/** Después de una pausa todo sigue donde iba, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const play = s.phase === "play", d = Math.max(0, now - pausedAt) + (play ? SIGUE : 0); for (const q of ["at", "until", "foto", "sale", "cierra"]) if (s[q]) s[q] += d; for (const p of s.players) { for (const q of ["t", "h", "ct", "fr", "fu", "ch", "ip"]) if (p[q]) p[q] += d; for (const o of p.obj) o.r += d; } for (const c of s.cosas) { c.t += d; if (c.t1) c.t1 += d; } s.cajas = s.cajas.map((v) => (v ? v + d : 0)); s.oros = s.oros.map((v) => (v ? v + d : 0)); if (play) s.wait = now + SIGUE;
}
/** Sin el azar ni el último pedacito. */
export const view = ({ rng, bit, ult, ...s }) => s;
/** Más puntos; con los mismos, quien llegó mejor en la última carrera. */
export const mejores = (s) => s.players.map((_, i) => i).sort((a, b) => s.players[b].score - s.players[a].score || s.players[a].llego - s.players[b].llego || a - b);
export function places(s) { if (!s.over) return null; return mejores(s).filter((i) => !s.players[i].compu).map((seat, k) => ({ seat, place: k + 1, score: s.players[seat].score })); }
/** Para el récord de cada pista: la mejor vuelta y el tiempo de cada quien. Solo para Ohara. */
export const registro = (s) => s.players.filter((p) => !p.compu).map((p) => ({ g: "wavers", nivel: s.level, espejo: s.espejo, vueltas: s.vueltas, auto: p.auto, carreras: p.mejor.map((m) => ({ pista: PISTAS[m.p].id, vuelta: m.v, total: m.t, lugar: m.l })) }));
export { OBJETOS };
