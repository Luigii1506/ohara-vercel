// Reglas de «El hielo de Aokiji» (dueño 2026-12-30), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Sale de Hex-A-Gone (Fall Guys): de 2 a 8 personas sobre 3, 4 o 5 pisos de hielo (`PISOS`, se escoge), uno encima del otro.
//   · El hielo que pisas se rompe a los `aguanta` ms, camines o no, y no regresa en toda la ronda. La primera pisada manda: que llegue alguien más no lo reinicia.
//   · Si te quedas sin piso caes al de abajo; del último, al mar: miras hasta la siguiente ronda. GANA LA ÚLTIMA PERSONA QUE NO SE CAE.
//   · Un botón: Brincar. Otra vez en el aire = LANZARTE hacia adelante: llegas más lejos (libra 3 hoyos si le atinas al momento), pero caes de panza y tardas `tirado` ms en pararte.
//   · Correr gasta casi 4 veces más hielo que brincar de uno en uno: ahí está la habilidad. Se friega rompiéndole el piso a otro o empujándolo con el cuerpo.
//   · A los `sol` segundos sale el sol y el hielo se derrite de la orilla al centro, en todos los pisos: ninguna ronda es eterna. Con más pisos sale más tarde (`solDe`).
//   · Rondas: 3, 2 y 1 puntos a las últimas en caer (con 3 personas cuentan dos lugares; con 2, uno). Empate en primer lugar = una ronda más solo esas personas. NUNCA hay empate:
//     si caen en el mismo milisegundo gana quien rompió menos hielos.
//   · Sacrificio: los dos que vuelan salen de esa ronda, sin puntos, y regresan en la que sigue.
//
// Nadie manda su posición: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = brincar, 2 = lanzarse }. La sala lo forma en `cola` y espera `GRACIA` antes de
// contarlo; `cuenta` es la MISMA en la sala y en cada teléfono (como en «Las arenas de Crocodile»). Lo que pasa a mitad de un paso (caer, romperse) usa su hora exacta.
// El azar (`rng`) nunca sale en `view`. Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "hielo", MIN = 2, MAX = 8, REGRESAN = true;
export const RUMBOS = 32, VEL = 4.2, CUERPO = 0.38;
/** Cuántos pisos de hielo se pueden escoger (los mismos valores en `ICE_FLOORS` de lib/chests/rules.ts). */
export const PISOS = [3, 4, 5];
/** El hielo: hexágonos con la punta hacia la cámara. Lado a lado · del centro al lado · entre filas · cuánto perdona la orilla. */
export const ANCHO = 1.5, APO = ANCHO / 2, FILA = (ANCHO * Math.sqrt(3)) / 2, PIE = 0.25;
/** El brinco: qué tan fuerte sale y qué tan rápido lo jala el suelo (0.7 s, 1.64 de alto) · lo que dura completo. */
export const BRINCO = 9.4, GRAVE = 27, VUELO = Math.round((2000 * BRINCO) / GRAVE);
/** Lanzarse: qué tan rápido sale · desde cuándo después del brinco (así nadie se lanza por picarle dos veces). */
export const LANZA = 6.8, DESDE = 200;
/** Todavía puedes brincar recién salido del hielo · un toque antes de caer se guarda · lo que tarda en bajar un piso · qué tanto se controla mientras cae. */
export const COYOTE = 90, GUARDA = 120, CAE = 620, AIRE = 0.85;
/** El hielo rebota este rato antes de irse: es la señal para brincar. */
export const REBOTA = 180;
/** El sol: cuánto avisa antes del primer anillo · cada cuánto se va otro. */
export const AVISA = 1500, ANILLO = 4000, SOL_DUELO = 20;
/** Los puntos de cada ronda · cuántas rondas se pueden escoger (los mismos valores en `countsOf` de lib/chests/rules.ts). */
export const PREMIO = [3, 2, 1], RONDAS = [1, 2, 3, 5];
/** La entrada: el mar con el nombre · Aokiji lo congela · una jugada de muestra. */
export const TOMAS = { lugar: 3600, aokiji: 3400, muestra: 7800 }, INTRO = TOMAS.lugar + TOMAS.aokiji + TOMAS.muestra;
export const LISTA = 2600, FIN = 2900, EMPATE = 3200, SIGUE = 2600, CAIDA = 1300;
export const PASO = 50, GRACIA = 160, ATRAS = 420, LATIDO = 400, NUNCA = 3_600_000;
/** En la práctica (mientras esperas) el hielo se vuelve a congelar. */
export const VUELVE = 3200;
const BORRA = 1800, GUARDADO = 600;

/** aguanta = ms desde que se pisa (nunca menos de 450: con internet lento se rompería un hielo que todavía se ve entero) · sol = a los cuántos segundos · hoyos = parte del piso que ya no está al empezar · tirado = ms de panza. */
export const NIVEL = {
  1: { aguanta: 900, sol: 45, hoyos: 0, tirado: 450 },
  2: { aguanta: 650, sol: 40, hoyos: 0, tirado: 450 },
  3: { aguanta: 550, sol: 35, hoyos: 0.1, tirado: 400 },
  4: { aguanta: 500, sol: 30, hoyos: 0.18, tirado: 350 },
};

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const corta = (n) => Math.round(n * 1000) / 1000, sube = (t) => Math.ceil(t / PASO) * PASO;
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la cámara. */
const RUMBO = Array.from({ length: RUMBOS }, (_, d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; });
export const hacia = (d) => RUMBO[d];
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
/** Cuántos pisos tiene esta partida. */
export const pisosDe = (s) => s.pisos ?? 3;
/** A los cuántos segundos sale el sol: con más pisos, más tarde, para que sí se alcancen a jugar todos. */
export const solDe = (s) => Math.round(((s.duelo ? SOL_DUELO : NIVEL[s.level].sol) * pisosDe(s)) / 3);
export const vivo = (p) => p.in && p.out === null;
export const depie = (s) => s.players.filter(vivo).length;

// ---------- El piso ----------
/** Qué tan grande es según cuántas personas juegan esa ronda. */
export const radio = (n) => (n <= 3 ? 3 : n <= 5 ? 4 : 5);
const MAPAS = new Map();
/** Los hielos de un piso, SIEMPRE en este orden: la sala y los teléfonos los nombran igual. `anillo` = qué tan lejos del centro · `v` = sus vecinos. */
export function mapa(R) {
  let l = MAPAS.get(R); if (l) return l; l = [];
  for (let r = -R; r <= R; r++) for (let q = -R; q <= R; q++) if (Math.abs(q + r) <= R) l.push({ i: l.length, q, r, x: ANCHO * (q + r / 2), z: FILA * r, anillo: Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) });
  for (const h of l) h.v = l.filter((o) => o !== h && Math.max(Math.abs(o.q - h.q), Math.abs(o.r - h.r), Math.abs(o.q + o.r - h.q - h.r)) === 1).map((o) => o.i); MAPAS.set(R, l); return l;
}
const EJES = [0, 60, 120].map((g) => ({ x: Math.cos((g * Math.PI) / 180), z: Math.sin((g * Math.PI) / 180) }));
/** Cuánto falta (o sobra) para la orilla de ese hielo. Menos de 0 = adentro. */
export const orilla = (h, x, z) => Math.max(...EJES.map((e) => Math.abs((x - h.x) * e.x + (z - h.z) * e.z))) - APO;
/** Qué hielo te sostiene: el que tienes debajo o, si ya no está, el más cercano que alcance el pie. −1 = te caes. */
export function apoyo(R, esta, x, z) {
  let cual = -1, menos = PIE; for (const h of mapa(R)) { if (Math.abs(x - h.x) > 1.05 || Math.abs(z - h.z) > 1.2 || !esta(h.i)) continue; const o = orilla(h, x, z); if (o < menos) { menos = o; cual = h.i; } } return cual;
}
const bit = (l, i) => (l[i >> 5] >>> (i & 31)) & 1, quita = (l, i) => { l[i >> 5] = (l[i >> 5] | (1 << (i & 31))) >>> 0; };
/** El número de un hielo: piso × total + su lugar en el mapa. */
export const cuantos = (R) => 3 * R * (R + 1) + 1, idDe = (s, piso, i) => piso * cuantos(s.R) + i, pisoDe = (s, id) => Math.floor(id / cuantos(s.R)), hieloDe = (s, id) => mapa(s.R)[id % cuantos(s.R)];
/** A qué hora se derrite ese anillo. */
export const derrite = (s, anillo) => (s.sol ? s.sol + AVISA + (s.R - anillo) * ANILLO : Infinity);
/** Su pisada: [id, a qué hora se rompe, quién lo pisó]. */
export const pisada = (s, id) => s.rompe.find((r) => r[0] === id) ?? null;
/** A qué hora se rompe (Infinity = nadie lo ha tocado y no hay sol; 0 = no estaba desde antes). */
export function muere(s, id) { const n = cuantos(s.R), i = id % n; if (bit(s.roto[Math.floor(id / n)], i)) return 0; const r = pisada(s, id); return Math.min(r ? r[1] : Infinity, derrite(s, mapa(s.R)[i].anillo)); }
export function hay(s, id, t) { const m = muere(s, id); return t < m || Boolean(s.practica && m && t >= m + VUELVE); }
const sosten = (s, p, piso, t, x = p.x, z = p.z) => { const i = apoyo(s.R, (k) => hay(s, idDe(s, piso, k), t), x, z); return i < 0 ? -1 : idDe(s, piso, i); };

// ---------- Cómo va cada quien ----------
/** p.p = en qué piso (0 = arriba) · p.h = qué hielo pisa (−1 = ninguno) y desde cuándo (`u`) · p.j = brincando { a: desde, f: hasta, l: se lanzó { t, h: a qué altura, d: hacia dónde } } ·
 *  p.c = cayendo { a, f, de: de qué piso, y: 1 = apenas se le fue el hielo, todavía puede brincar, l: { t, d } } · p.l = 1 si ya se lanzó desde que dejó el hielo · p.k = de panza hasta esa hora · p.n = hielos que rompió. */
export const vuela = (p, t) => Boolean(p.j && t < p.j.f), cayendo = (p) => Boolean(p.c), tirado = (p, t) => !p.j && !p.c && t < p.k, enpiso = (p) => !p.j && !p.c;
export const alto1 = (e) => Math.max(0, BRINCO * e - (GRAVE * e * e) / 2);
/** A qué altura van sus pies sobre su piso, brincando. */
export function alto(p, t) { const j = p.j; if (!j || t >= j.f) return 0; if (!j.l || t < j.l.t) return alto1(Math.max(0, t - j.a) / 1000); const e = (t - j.l.t) / 1000; return Math.max(0, j.l.h - (GRAVE * e * e) / 2); }
/** Se lanza a los `e` segundos del brinco: cuánto vuela en total (s) y qué tan lejos cae. */
export const lanzada = (e) => { const baja = Math.sqrt((2 * alto1(e)) / GRAVE); return { aire: e + baja, lejos: VEL * e + LANZA * baja }; };
/** A qué velocidad se mueve desde `p.t` (nada cambia hasta el siguiente momento: ver `proximo`). */
function lleva(p) {
  const l = p.j ? p.j.l : p.c?.l; if (l) { const h = RUMBO[l.d]; return { x: h.x * LANZA, z: h.z * LANZA }; } if (p.d < 0 || tirado(p, p.t)) return { x: 0, z: 0 }; const h = RUMBO[p.d], v = p.c ? VEL * AIRE : VEL; return { x: h.x * v, z: h.z * v };
}
/** Lo siguiente que le pasa solo: caer del brinco · llegar al piso de abajo · irse al mar · pararse. */
const proximo = (s, p) => (p.j ? p.j.f : p.c ? (p.c.y && p.c.de === pisosDe(s) - 1 ? p.c.a + COYOTE : p.c.f) : p.t < p.k ? p.k : Infinity);
/** ¿Dónde está a esa hora? La misma cuenta para todos. Solo adelanta un poco desde lo último contado (`cuenta` lo va dejando al día cada `PASO`). */
export function donde(s, p, t) {
  if (t <= p.t || s.phase !== "play" || !vivo(p)) return { x: p.x, z: p.z }; const v = p.e ?? lleva(p), m = (Math.min(t, proximo(s, p), p.t + 120) - p.t) / 1000; return { x: p.x + v.x * m, z: p.z + v.z * m };
}
function mueve(p, t) { if (t <= p.t) return; const v = lleva(p), m = (t - p.t) / 1000; p.x = corta(p.x + v.x * m); p.z = corta(p.z + v.z * m); p.t = t; }
/** Dónde va a caer si sigue así (brincando o cayendo): { x, z, piso, f, id } · id −1 = en un hoyo. */
export function caera(s, p, t) { const f = p.j ? p.j.f : p.c?.f; if (!f) return null; const o = donde(s, p, t), v = lleva(p), m = Math.max(0, f - Math.max(t, p.t)) / 1000, x = o.x + v.x * m, z = o.z + v.z * m, piso = p.c ? p.c.de + 1 : p.p; return { x, z, piso, f, id: piso < pisosDe(s) ? sosten(s, p, piso, f, x, z) : -1 }; }
/** Dónde caería si se lanza ya hacia `d`. */
export function lanzado(s, p, t, d = p.d >= 0 ? p.d : p.f) { const o = donde(s, p, t), h = RUMBO[d], baja = p.j ? Math.sqrt((2 * alto(p, t)) / GRAVE) : Math.max(0, p.c.f - t) / 1000, x = o.x + h.x * LANZA * baja, z = o.z + h.z * LANZA * baja, piso = p.c ? p.c.de + 1 : p.p, f = t + baja * 1000; return { x, z, piso, f, id: piso < pisosDe(s) ? sosten(s, p, piso, f, x, z) : -1 }; }

const nuevo = () => ({ in: true, out: null, vuelve: false, score: 0, x: 0, z: 0, t: 0, d: -1, f: 8, p: 0, h: -1, u: 0, j: null, c: null, l: 0, k: 0, e: null, n: 0, o: 0, by: null, q: 0, vida: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, ronda: 0, rondas: RONDAS.includes(options?.rondas) ? options.rondas : 3, pisos: PISOS.includes(options?.pisos) ? options.pisos : 3, duelo: 0, wait: 0, foto: 0, ya: now, jugado: false, R: radio(count), roto: [], rompe: [], sol: 0, cola: [], hechos: [], gano: [], pts: [], juntos: null, rng: seed >>> 0, players: Array.from({ length: count }, nuevo) };
  if (options?.practica) s.practica = true; coloca(s, now); return s;
}
const di = (s, h) => s.hechos.push(h);
/** Todos arriba, en rueda y cada quien en medio de un hielo. La rueda gira en cada ronda. En Difícil y Extremo ya faltan hielos (nunca donde alguien empieza ni casi todos los de junto). */
function coloca(s, now) {
  const dentro = s.players.flatMap((p, i) => (p.in ? [i] : [])), n = dentro.length; s.R = radio(n); const m = mapa(s.R), rueda = m.filter((h) => h.anillo === s.R - 1).sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x)), giro = Math.floor(next(s) * rueda.length), casa = dentro.map((_, k) => rueda[(giro + Math.round((k * rueda.length) / n)) % rueda.length]);
  s.rompe = []; s.sol = 0; s.hechos = []; s.cola = []; s.gano = []; s.pts = []; s.juntos = null; s.roto = Array.from({ length: s.pisos }, () => [0, 0, 0]);
  const faltan = Math.round(m.length * NIVEL[s.level].hoyos); if (faltan && !s.practica) s.roto.forEach((l, piso) => { const orden = m.map((h) => h.i); for (let i = orden.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [orden[i], orden[j]] = [orden[j], orden[i]]; } let k = 0; for (const i of orden) { if (k >= faltan) break; if (!piso && casa.some((h) => h.i === i || (h.v.includes(i) && h.v.filter((o) => !bit(l, o)).length <= 4))) continue; quita(l, i); k += 1; } });
  dentro.forEach((i, k) => Object.assign(s.players[i], { x: corta(casa[k].x), z: corta(casa[k].z), t: now, d: -1, f: 8, p: 0, h: -1, u: 0, j: null, c: null, l: 0, k: 0, e: null, n: 0, o: k, by: null }));
}

// ---------- Pisar, caerse, brincar ----------
/** La primera pisada pone la hora en que se rompe. */
function pisa(s, id, t, i) { const r = pisada(s, id), b = t + NIVEL[s.level].aguanta; if (!r || (s.practica && t >= r[1] + VUELVE)) { if (r) Object.assign(r, [id, b, i]); else s.rompe.push([id, b, i]); s.players[i].n += 1; } else if (b < r[1]) { s.players[r[2]].n -= 1; s.players[i].n += 1; r[1] = b; r[2] = i; } }
/** Al mar. `t` = la hora exacta en que se quedó sin piso. */
function sale(s, i, t) { const p = s.players[i]; p.out = t; p.j = p.c = p.e = null; p.k = 0; p.h = -1; p.d = -1; const n = depie(s); di(s, { h: "fuera", key: `x${i}.${s.ronda}.${s.duelo}`, i, by: p.by, t, x: p.x, z: p.z, n }); s.foto = Math.min(s.foto, t); if (n <= 1 && !s.practica) s.until = Math.min(s.until, t + CAIDA); }
/** Se quedó sin hielo. `coyote` = se le fue estando de pie (todavía alcanza a brincar); si no, cayó del aire en un hoyo. */
function cae(s, i, t, coyote) { const p = s.players[i]; p.j = p.e = null; p.k = 0; p.h = -1; if (!coyote && p.p === pisosDe(s) - 1) return sale(s, i, t); p.c = { a: t, f: t + CAE, de: p.p, ...(coyote ? { y: 1 } : {}) }; }
function llega(s, i, t, piso) { const p = s.players[i]; p.p = piso; const id = sosten(s, p, piso, t); if (id < 0) return cae(s, i, t, false); p.j = p.c = null; p.h = id; p.u = t; pisa(s, id, t, i); p.k = p.l ? t + NIVEL[s.level].tirado : 0; p.l = 0; p.by = null; }
/** Lo deja al día hasta esa hora, con lo que le pasa solo a su hora exacta. */
function alDia(s, i, t) {
  const p = s.players[i]; for (let n = 0; n < 9 && vivo(p); n++) { const f = proximo(s, p); mueve(p, Math.min(t, f)); if (f > t) return; if (p.j) llega(s, i, f, p.p); else if (p.c) { if (p.c.y && p.c.de === pisosDe(s) - 1) { sale(s, i, p.c.a); return; } if (p.c.de === pisosDe(s) - 1) { sale(s, i, f); return; } llega(s, i, f, p.c.de + 1); } else p.k = 0; }
}
/** De pie: ¿qué hielo pisa? Si se le fue, cae desde el momento en que se rompió. */
function suelo(s, i, t) {
  const p = s.players[i]; if (!vivo(p) || !enpiso(p)) return; const id = sosten(s, p, p.p, t); if (id >= 0) { if (id !== p.h) { p.h = id; p.u = t; pisa(s, id, t, i); } return; }
  const b = p.h >= 0 ? muere(s, p.h) : t, r = p.h >= 0 ? pisada(s, p.h) : null; p.by = r && r[2] !== i && b <= t ? r[2] : null; cae(s, i, b > 0 && b <= t && t - b < PASO + 1 ? b : t, true);
}
/** Lo que hace el botón ahorita: 1 = brincar · 2 = lanzarse · "guarda" = todavía no, pero en cuanto pueda brinca · null = nada. */
export function boton(s, p, t) {
  if (!vivo(p)) return null; if (p.j) { if (t >= p.j.f) return "guarda"; if (p.l) return p.j.f - t <= GUARDA ? "guarda" : null; if (t < p.j.a + DESDE) return null; return p.j.f - t <= GUARDA && caera(s, p, t).id >= 0 ? "guarda" : 2; }
  if (p.c) { if (p.c.y && t <= p.c.a + COYOTE) return 1; if (p.l || p.c.de === pisosDe(s) - 1) return p.c.f - t <= GUARDA ? "guarda" : null; return p.c.f - t <= GUARDA && caera(s, p, t).id >= 0 ? "guarda" : 2; } return t < p.k ? "guarda" : 1;
}
function aprieta(s, i, t, g) {
  const p = s.players[i]; if (g === 1) { if (!(enpiso(p) ? t >= p.k : p.c?.y && t <= p.c.a + COYOTE)) return; p.j = { a: t, f: t + VUELO }; p.c = p.e = null; p.h = -1; p.l = 0; p.by = null; return; }
  if (p.l) return; const d = p.d >= 0 ? p.d : p.f; if (p.j && t >= p.j.a + DESDE && t < p.j.f) { const h = corta(alto(p, t)); p.j = { a: p.j.a, f: Math.round(t + 1000 * Math.sqrt((2 * h) / GRAVE)), l: { t, h, d } }; } else if (p.c && p.c.de < pisosDe(s) - 1 && !(p.c.y && t <= p.c.a + COYOTE)) p.c.l = { t, d }; else return; p.l = 1; p.f = d;
}
/** De pie nadie se encima: quien camina contra otro lo va empujando y avanza a la mitad. Si los dos empujan, nadie avanza. */
function choca(s, t) {
  const l = s.players.filter((p) => vivo(p) && enpiso(p)), antes = l.map((p) => [p.x, p.z]); for (const p of l) p.e = null; let hubo = false;
  for (let n = 0; n < 3; n++) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const a = l[i], b = l[j]; if (a.p !== b.p) continue; let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d >= CUERPO * 2) continue; if (d < 1e-4) { dx = Math.cos(i * 2 + j); dz = Math.sin(i * 2 + j); d = 1; }
    const m = (CUERPO * 2 - Math.min(d, CUERPO * 2)) / 2 / d; a.x -= dx * m; a.z -= dz * m; b.x += dx * m; b.z += dz * m; hubo = true;
  }
  if (hubo) l.forEach((p, i) => { const dx = p.x - antes[i][0], dz = p.z - antes[i][1]; if (!dx && !dz) return; p.x = corta(p.x); p.z = corta(p.z); const v = lleva(p), k = 1000 / PASO; p.e = { x: corta(v.x + dx * k), z: corta(v.z + dz * k) }; });
}

/** En la práctica, quien cayó al mar vuelve a caer del cielo. */
function cielo(s, i, t) { const h = mapa(s.R).find((o) => o.anillo === Math.max(0, s.R - 2) && o.i % 3 === i % 3) ?? mapa(s.R)[0]; Object.assign(s.players[i], { out: null, x: corta(h.x), z: corta(h.z), t, d: -1, p: 0, h: -1, j: null, c: { a: t, f: t + CAE, de: -1 }, l: 0, k: 0, e: null, by: null }); }

// ---------- La cuenta ----------
function pasa(s, t) {
  if (s.practica) s.players.forEach((p, i) => { if (p.in && p.out !== null && t > p.out + VUELVE / 2) cielo(s, i, t); });
  s.players.forEach((_, i) => alDia(s, i, t)); choca(s, t); s.players.forEach((p, i) => { suelo(s, i, t); if (!vivo(p)) return; p.vida += PASO; if (p.d >= 0 && !p.l && !tirado(p, t)) p.f = p.d; });
  if (s.rompe.some((r) => t > r[1] + (s.practica ? VUELVE : GUARDADO))) s.rompe = s.rompe.filter((r) => { if (t <= r[1] + (s.practica ? VUELVE : GUARDADO)) return true; if (!s.practica) quita(s.roto[pisoDe(s, r[0])], r[0] % cuantos(s.R)); return false; });
  if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
}
/** Lo de una persona, a su hora. */
function hace(s, m) { const p = s.players[m.i]; if (!vivo(p)) return; alDia(s, m.i, m.t); suelo(s, m.i, m.t); if (!vivo(p)) return; if (m.d !== p.d) { p.d = m.d; p.e = null; } if (m.d >= 0 && !p.l && !tirado(p, m.t)) p.f = m.d; if (m.g) aprieta(s, m.i, m.t, m.g); }
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  while (s.phase === "play" && s.ya < Math.min(hasta, s.until)) {
    const paso = (Math.floor(s.ya / PASO) + 1) * PASO, tope = Math.min(hasta, s.until), m = s.cola[0];
    if (m && m.t <= paso && m.t <= tope) { s.cola.shift(); s.ya = Math.max(s.ya, m.t === paso ? paso - 0.5 : m.t); if (m.t >= s.wait) hace(s, m); continue; } // a la misma hora, primero lo de la gente
    if (paso > tope) { s.ya = tope; break; } s.ya = paso; if (paso >= s.wait) pasa(s, paso);
  }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }
/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || !vivo(p) || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 300) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, ...(data.g === 1 || data.g === 2 ? { g: data.g } : {}) }); s.jugado = true; return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Quién ganó la ronda ----------
/** Quien sigue de pie → quien cayó más tarde → a la misma hora, quien rompió menos hielos → quien pisó más tarde el suyo → como estaban en la rueda. Los del sacrificio no cuentan. */
export const orden = (s) => s.players.flatMap((p, i) => (p.in ? [i] : [])).sort((a, b) => { const x = s.players[a], y = s.players[b]; return (y.out ?? Infinity) - (x.out ?? Infinity) || x.n - y.n || y.u - x.u || x.o - y.o; });
/** Cuántos lugares cuentan: tres, y siempre alguien se queda sin puntos. En un desempate, uno solo. */
export const cupo = (s) => (s.duelo ? 1 : Math.max(1, Math.min(PREMIO.length, s.players.filter((p) => p.in || p.vuelve).length - 1)));
/** Quiénes van empatados en primer lugar (uno solo = ya hay quien gane). */
export function empatados(s) { const top = Math.max(...s.players.map((p) => p.score)); return s.players.flatMap((p, i) => (p.score === top ? [i] : [])); }

// ---------- Las fases: intro → (lista → play → fin) × rondas → over; con empate: empate → play → fin → over ----------
export function wakeAt(s) { return s.over ? null : s.phase === "play" ? Math.min(s.foto, s.until + GRACIA) : s.until; }
const regresa = (s, van) => s.players.forEach((p, i) => { p.in = !van || van.includes(i); p.out = null; p.vuelve = false; });
function lista(s, now) { s.ronda += 1; regresa(s); s.phase = "lista"; s.at = now; s.until = now + LISTA; coloca(s, now); }
function empieza(s, now) { s.phase = "play"; s.at = now; s.ya = now; s.wait = 0; s.foto = now + LATIDO; s.cola = []; s.until = now + NUNCA; s.sol = s.practica ? 0 : now + solDe(s) * 1000; for (const p of s.players) p.t = now; if (depie(s) <= 1 && !s.practica) s.until = now; }
function acaba(s, now) {
  cuenta(s, s.until); const l = orden(s), [a, b] = l, P = s.players; s.juntos = b !== undefined && P[a].out !== null && P[a].out === P[b].out ? [a, b] : null; s.gano = l.slice(0, 1); s.pts = l.slice(0, cupo(s)).map((i, k) => [i, s.duelo ? 1 : PREMIO[k]]); for (const [i, n] of s.pts) P[i].score += n;
  for (const p of P) { p.d = -1; p.e = null; } s.phase = "fin"; s.at = now; s.until = now + FIN; s.cola = [];
}
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return lista(s, now); if (s.phase === "lista" || s.phase === "empate") return empieza(s, now);
  if (s.phase === "play") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now >= s.until + GRACIA) acaba(s, now); return; }
  if (!s.duelo && s.ronda < s.rondas) return lista(s, now); const van = empatados(s);
  if (van.length > 1) { s.duelo += 1; s.espera = null; regresa(s, van); s.phase = "empate"; s.at = now; s.until = now + EMPATE; return coloca(s, now); }
  regresa(s); s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) todo sigue donde iba, con 3, 2, 1 (`wait`). Quien iba en el aire sigue su brinco. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => { for (const p of s.players) { p.t += k; if (p.u) p.u += k; if (p.k) p.k += k; if (p.out !== null) p.out += k; for (const o of [p.j, p.c]) if (o) { o.a += k; o.f += k; if (o.l) o.l.t += k; } } for (const r of s.rompe) r[1] += k; if (s.sol) s.sol += k; for (const h of s.hechos) h.t += k; s.at += k; s.until += k; s.ya += k; };
  if (s.phase !== "play") return corre(d); cuenta(s, pausedAt); const k = sube(d + SIGUE); s.cola = []; s.players.forEach((p, i) => { if (vivo(p)) alDia(s, i, Math.min(pausedAt, s.until)); if (vivo(p) && enpiso(p)) p.d = -1; p.e = null; }); corre(k); s.wait = s.ya; s.foto = s.wait + LATIDO; if (depie(s) <= 1 && !s.practica) s.until = Math.min(s.until, s.wait + 300);
}
/** Si solo queda una persona, gana la ronda; los que volaron regresan en la que sigue. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar. */
export const view = ({ rng, ...s }) => s;
/** Lugares: más puntos; de ahí para abajo, con los mismos, quien aguantó más tiempo de pie en toda la partida. */
export function places(s) { if (!s.over) return null; return s.players.map((p, seat) => ({ seat, score: p.score, vida: p.vida })).sort((a, b) => b.score - a.score || b.vida - a.vida || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score })); }
