// Reglas de «Kizaru dispara» (dueño 2026-12-29), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// UNO contra los demás: Kizaru, en lo alto del Archipiélago Sabaody, y de 1 a 8 que corren hacia él. Kizaru lo es TODA la partida: el lugar con el color más chico (`options.lugares`).
//   · Kizaru ES la luz y los refugios dan SOMBRA (del lado contrario a él): en la sombra no te toca. Apunta con el dedo y suelta: el rayo tarda `carga` ms en caer y se ve dónde.
//   · Trae 3 rayos (`rayos`: más con mucha gente); al acabárselos recarga (`recarga`). Ese es el momento de correr. En Difícil y Extremo recarga VIAJANDO al otro lado: todas las sombras giran.
//   · Un rayo a un refugio (o a quien está en su sombra) no le hace nada a la gente: rompe el refugio, que aguanta `aguanta`. Luego baja otro en una burbuja.
//   · Quien corre: palanca y UN botón, Barrida: sales disparado hacia donde vas. Si te llevas a alguien de encuentro, lo sacas de la sombra (eso también es jugar).
//   · Es una CARRERA: el PRIMERO que cruza la línea del fondo le da una PATADA en la cara (+1 para esa persona; Kizaru pierde un corazón). Kizaru se enoja y suelta un DESTELLO
//     que manda a volar a TODOS: regresan juntos a la salida y corre otro asalto. Por eso conviene fregar a quien va adelante.
//   · A quien le da la luz sale volando y regresa a la salida en una burbuja. Nadie queda fuera.
//   · Se le acaban los corazones (`corazones`, según cuánta gente) = LO DERROTARON. Aguanta `DURA` segundos = gana Kizaru. Cuánto dura se puede escoger (`options.dura`, ver `TIEMPOS`).
//   · Entre los que corren gana quien dio más patadas; con las mismas, quien llegó primero a ese número; sin patadas, quien llegó más cerca.
//
// Nadie manda su posición ni a quién le dio: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = la barrida }; Kizaru manda { q, a: [x, z] } hacia dónde apunta y
// { q, t, f: [x, z] } un rayo. La sala lo forma en `cola` y espera `GRACIA` antes de contarlo; `cuenta` es la MISMA en la sala y en cada teléfono (como en «La plaga de Queen»).
// Lo que va a venir (`rng`, `bajan`) nunca sale en `view`. Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "kizaru", MIN = 2, MAX = 9;
export const RUMBOS = 32, VEL = 3.8, CUERPO = 0.34, DURA = 90;
/** La barrida: cuánto dura y qué tan lejos llega, cuánto tarda en pararse, cada cuánto se puede. */
export const BARRIDA = 260, LARGO = 2.6, PARA = 160, OTRA = 1500;
/** Llevarse a alguien de encuentro: desde dónde lo toca, qué tan lejos lo manda, cuánto vuela, cuánto queda en el piso, cuánto después no lo pueden volver a tumbar. */
export const TOPA = 0.82, EMPUJE = 1.9, VUELO = 340, MAREO = 620, INMUNE = 1100;
/** El rayo: hasta dónde alcanza el estallido y cuánto alcanza si lo para un refugio · lo menos que pasa entre uno y otro. */
export const ESTALLA = 1.55, SALPICA = 1.15, ENTRE = 300;
/** Quien vuela: cuándo reaparece (en su burbuja) y cuánto parpadea después sin que le puedan dar. */
export const REGRESA = 2300, PARPADEA = 700;
/** La patada: lo que dura completa (sube, le pega, regresa a la salida) · cuándo le pega. */
export const PATADA = 2300, PEGA = 620;
/** El destello: cuánto tarda desde la patada · y cuánto después salen todos otra vez. */
export const DESTELLO = 1250, SALEN = 1900;
/** La sombra: qué tan larga (desde la orilla del refugio) y cuánto se abre. */
export const SOMBRA = 1.75, ABRE = 0.1;
/** La salida es una burbuja de resina: ahí adentro la luz no entra. */
export const SALIDA = 1.5;
/** La entrada: Sabaody con el nombre · Kizaru llega como un rayo · una jugada de muestra. */
export const TOMAS = { lugar: 2800, kizaru: 4200, muestra: 7600 }, INTRO = TOMAS.lugar + TOMAS.kizaru + TOMAS.muestra;
export const FIN = 6200, PASO = 50, GRACIA = 160, ATRAS = 420, LATIDO = 350, SIGUE = 2600, VIAJE = 800;
/** Un refugio nuevo tarda en bajar; los teléfonos lo saben `PREVIO` antes. */
export const BAJA = 1700, PREVIO = 500;
const BORRA = 1900;
/** Cómo sale volando: le van tocando en orden, así todos los teléfonos ven lo mismo desde el primer instante. `pantalla` = se estampa en el vidrio de la cámara. */
export const MODOS = ["cohete", "pantalla", "tostado", "rebote", "trompo", "estrella"];

/** carga = ms de que suelta a que cae · recarga = ms · refugios = con 4 personas · aguanta = rayos por refugio · repone = ms para que llegue otro · viaja = al recargar cambia de lado. */
export const NIVEL = {
  1: { carga: 620, recarga: 1800, refugios: 7, aguanta: 3, repone: 5000, viaja: false },
  2: { carga: 480, recarga: 1500, refugios: 5, aguanta: 2, repone: 6000, viaja: false },
  3: { carga: 450, recarga: 1450, refugios: 5, aguanta: 2, repone: 6500, viaja: true },
  4: { carga: 410, recarga: 1500, refugios: 4, aguanta: 2, repone: 7000, viaja: true },
};
/**
 * Cuántos segundos tiene que aguantar Kizaru (corta, normal, larga) y con cuántas patadas cae contra 1, 2, 3 y 4 o más. Van juntos a propósito: medido, una
 * patada de más y los que corren ya no ganan casi nunca (7 patadas en 90 s: 0 %). No mover uno sin el otro sin volver a simular.
 */
export const TIEMPOS = { 50: [1, 2, 2, 3], 90: [2, 3, 4, 5], 130: [3, 4, 6, 7] };
export const corazones = (n, dura = DURA) => TIEMPOS[dura][Math.max(1, Math.min(4, n)) - 1];
/** Con poca gente recarga más lento y con mucha más rápido, para que esté parejo (medido con miles de partidas, ver prueba-kizaru.mjs). */
export const RITMO = [2.1, 1.18, 1, 1.1, 1, 0.88, 0.86, 0.68];
/** Cuántos rayos trae: 3; con mucha gente, uno o dos más (en Extremo contra 7 u 8, tres). */
export const rayos = (n, level = 2) => (n <= 4 ? 3 : n <= 6 ? 4 : level === 4 ? 6 : 5);
export const recarga = (s) => Math.round(NIVEL[s.level].recarga * RITMO[Math.max(0, Math.min(7, s.players.length - 2))]);
/** La mitad del campo: a lo ancho (crece con la gente) y a lo largo. */
export const campo = (n) => ({ a: corta(3.9 + 0.17 * Math.max(0, n - 2)), b: 12 });
/** Los refugios: qué tan anchos y qué dibujo (ver mundo.js). */
export const REFUGIO = 0.74, DIBUJOS = 4;
/** Las filas donde puede haber uno (a qué parte de la mitad del campo). */
const FILAS = [0.66, 0.38, 0.1, -0.18, -0.46, -0.72];

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function corta(n) { return Math.round(n * 1000) / 1000; }
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), sube = (t) => Math.ceil(t / PASO) * PASO, tope = (v, m) => Math.max(-m, Math.min(m, v));
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la salida (la cámara), 24 = hacia Kizaru. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
/** Empujado · volando por la luz · dando la patada · no está en el campo · no puede moverse. */
export const tirado = (p, t) => Boolean(p.k && t < p.k.u), volando = (p, t) => Boolean(p.v && t < p.v.u), pateando = (p, t) => Boolean(p.pat && t < p.pat.u);
export const ausente = (p, t) => p.jefe || volando(p, t) || pateando(p, t), atado = (p, t) => ausente(p, t) || tirado(p, t) || t < p.quieto;
/** Dónde está Kizaru (de dónde viene la luz) a esa hora. */
export const FONDO = 2.6;
export function foco(s, t) { const w = s.viaje, u = w ? Math.min(1, Math.max(0, (t - w.a) / VIAJE)) : 1, e = u * u * (3 - 2 * u); return { x: w ? w.x0 + (w.x1 - w.x0) * e : s.lado, z: -s.b - FONDO }; }
export const refugio = (s, id) => s.refugios.find((h) => h.id === id) ?? null;
/** ¿Ya cayó y sigue en pie? */
export const firme = (h, t) => t >= h.at && h.n > 0;
/** ¿Ese punto está en la sombra de ese refugio, con la luz ahí? */
export function sombraDe(h, k, x, z) { const dx = h.x - k.x, dz = h.z - k.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, px = x - h.x, pz = z - h.z, va = px * ux + pz * uz, lado = Math.abs(px * uz - pz * ux); return va > -0.1 && va < h.r + SOMBRA && lado < h.r + 0.06 + Math.max(0, va) * ABRE; }
/** En la sombra de cuál refugio está (null = le da la luz). */
export function sombra(s, x, z, t) { const k = foco(s, t); return s.refugios.find((h) => firme(h, t) && sombraDe(h, k, x, z)) ?? null; }
/** ¿Está a salvo de la luz? En la sombra o adentro de la burbuja de la salida. */
export const salvo = (s, x, z, t) => z > s.b - SALIDA || Boolean(sombra(s, x, z, t));
/** Lo saca de los refugios y lo deja dentro del campo. */
function fuera(s, x, z, t) {
  for (const h of s.refugios) { if (!firme(h, t)) continue; const dx = x - h.x, dz = z - h.z, l = Math.hypot(dx, dz), m = h.r + CUERPO; if (l < m) { const k = l > 0.001 ? m / l : 0; x = k ? h.x + dx * k : h.x; z = k ? h.z + dz * k : h.z + m; } }
  return { x: tope(x, s.a - 0.3), z: Math.max(-s.b - 0.4, Math.min(s.b - 0.35, z)) };
}
/** A qué velocidad va moviéndose desde `p.t` (nada cambia a medio paso). */
function lleva(p) { if (p.s && p.t < p.s.u) { const v = p.t < p.s.c ? (LARGO * 1000) / BARRIDA : 1.6; return { x: p.s.dx * v, z: p.s.dz * v }; } if (p.d < 0 || atado(p, p.t)) return { x: 0, z: 0 }; const h = hacia(p.d); return { x: h.x * VEL, z: h.z * VEL }; }
/** ¿Dónde está a esa hora? La misma cuenta para todos. Solo adelanta un poco desde lo último contado (`cuenta` lo va dejando al día cada `PASO`). */
export function donde(s, p, t) {
  if (p.k && t < p.k.u) { const u = Math.min(1, Math.max(0, (t - p.k.a) / VUELO)); return { x: p.k.x0 + (p.k.x1 - p.k.x0) * u, z: p.k.z0 + (p.k.z1 - p.k.z0) * u }; }
  if (t <= p.t || s.phase !== "play" || ausente(p, t)) return { x: p.x, z: p.z }; const v = lleva(p), m = Math.min(t - p.t, 120) / 1000; return fuera(s, p.x + v.x * m, p.z + v.z * m, t);
}
function clava(s, p, t) { if (t <= p.t) return; const o = donde(s, p, t); p.x = o.x; p.z = o.z; p.t = t; }

const nuevo = () => ({ jefe: false, quieto: 0, in: true, out: null, score: 0, x: 0, z: 0, t: 0, d: -1, f: 24, s: null, g: 0, k: null, v: null, pat: null, inm: 0, nt: 0, ult: 0, cerca: 0, veces: 0, emp: 0, mal: 0, q: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, col = options?.lugares, n = Math.max(1, count - 1), dura = TIEMPOS[options?.dura] ? options.dura : DURA, vidas = corazones(n, dura);
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, ...campo(n), jefe: 0, gana: null, vida: vidas, vidas, dura, wait: 0, foto: 0, ya: now, jugado: false, refugios: [], tiros: [], balas: rayos(n, level), carga: rayos(n, level), rec: 0, lis: 0, brilla: 0, sale: now + INTRO, asalto: 1, lado: 0, viaje: null, mira: { x: 0, z: 0 }, cola: [], hechos: [], rng: seed >>> 0, sig: 1, bajan: [], players: Array.from({ length: count }, nuevo) };
  if (Array.isArray(col) && col.length === count) s.jefe = col.reduce((m, c, i) => (c < col[m] ? i : m), 0); if (count) s.players[s.jefe].jefe = true;
  if (NIVEL[level].viaja) s.lado = corta(s.a * 0.92) * (next(s) < 0.5 ? -1 : 1);
  const l = s.players.flatMap((p, i) => (p.jefe ? [] : [i])); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } l.forEach((i, k) => { const p = s.players[i]; p.x = corta(puesto(s, k, l.length)); p.z = corta(s.b - 0.75); p.t = now; p.cerca = p.z; });
  const cuantos = Math.round(NIVEL[level].refugios * (0.82 + 0.045 * n)); s.total = cuantos; for (let i = 0; i < cuantos; i++) planta(s, now - BAJA, now); return s;
}
/** Dónde arranca cada quien en la salida. */
const puesto = (s, k, n) => (n < 2 ? 0 : -s.a + 0.75 + ((s.a * 2 - 1.5) * k) / (n - 1));
const di = (s, h) => s.hechos.push(h);
/** Un refugio en la fila que tenga menos: siempre hay por dónde irse acercando. */
function planta(s, cae, at) {
  const cuantos = FILAS.map((f) => s.refugios.filter((h) => Math.abs(h.z - f * s.b) < 1.25).length), min = Math.min(...cuantos), filas = FILAS.filter((_, i) => cuantos[i] === min), usados = [0, 0, 0, 0]; for (const h of s.refugios) usados[h.v] += 1; let mejor = null, best = -1;
  for (let j = 0; j < 14; j++) { const f = filas[Math.floor(next(s) * filas.length)], q = { x: corta((next(s) * 2 - 1) * (s.a - REFUGIO - 0.45)), z: corta(f * s.b + (next(s) * 2 - 1) * 0.55) }, cerca = s.refugios.reduce((m, h) => Math.min(m, lejos(h, q)), 9), gente = s.players.reduce((m, p) => (p.jefe ? m : Math.min(m, lejos(p, q))), 9), va = Math.min(cerca, 3.4) + (gente < 1.4 ? -2 : 0); if (va > best) { best = va; mejor = q; } }
  s.refugios.push({ id: s.sig++, ...mejor, r: REFUGIO, v: usados.indexOf(Math.min(...usados)), n: NIVEL[s.level].aguanta, cae, at }); s.refugios.at(-1).v = (s.refugios.at(-1).v + (s.sig % 3 === 0 ? 1 : 0)) % DIBUJOS;
}

// ---------- Lo que hace cada botón ----------
export const puede = (s, p, t) => s.phase === "play" && !p.jefe && !atado(p, t) && !(p.s && t < p.s.u) && t >= p.g + OTRA;
/** ¿Kizaru puede disparar ahorita? */
export const dispone = (s, t) => s.phase === "play" && s.balas > 0 && t >= s.lis && t >= s.sale - 300 && !s.brilla && !(s.rec && t < s.rec);
function barre(s, i, t, q) { const p = s.players[i], h = hacia(p.d >= 0 ? p.d : p.f); clava(s, p, t); p.g = t; const c = sube(t + BARRIDA); p.s = { a: t, c, u: c + PARA, dx: h.x, dz: h.z, n: q }; di(s, { h: "barre", key: `g${i}.${q}`, i, t }); }
/** Dónde cae de verdad: si hay un refugio en medio, ahí. */
export function blanco(s, x, z, t) { const h = s.refugios.find((q) => firme(q, t) && lejos(q, { x, z }) < q.r + 0.22) ?? (z > s.b - SALIDA ? null : sombra(s, x, z, t)); if (!h) return { x, z, r: ESTALLA, id: 0 }; const k = foco(s, t), l = lejos(h, k) || 1; return { x: corta(h.x + ((k.x - h.x) / l) * h.r * 0.75), z: corta(h.z + ((k.z - h.z) / l) * h.r * 0.75), r: SALPICA, id: h.id }; }
function dispara(s, i, f, t, q) {
  if (!dispone(s, t)) return; const at = sube(t + NIVEL[s.level].carga); s.balas -= 1; s.lis = t + ENTRE; s.tiros.push({ id: `${i}.${q}`, x: f[0], z: f[1], a: t, at }); s.mira = { x: f[0], z: f[1] }; di(s, { h: "apunta", key: `f${i}.${q}`, i, t, x: f[0], z: f[1] });
  if (!s.balas) { s.rec = sube(t + recarga(s)); s.viajo = false; }
}

// ---------- La cuenta ----------
/** Le dio la luz: vuela y regresa a la salida en una burbuja. */
function vuela(s, i, t, de, tiro = true) {
  const p = s.players[i], o = donde(s, p, t), dx = o.x - de.x, l = Math.abs(dx) || 1, culpa = p.k && t < p.k.a + 1500 ? p.k.by : -1; p.k = null; p.s = null; p.d = -1;
  p.v = { a: t, u: sube(t + REGRESA), x0: corta(o.x), z0: corta(o.z), dx: corta(l > 0.1 ? dx / l : 0), m: MODOS[(p.veces + i * 5 + s.asalto * 2) % MODOS.length] }; p.x = corta(puesto(s, (i + p.veces) % 5, 5) * 0.9); p.z = corta(s.b - 0.75); p.t = p.v.u; p.f = 24; p.inm = p.v.u + PARPADEA; if (!tiro) return -1; p.veces += 1; if (culpa >= 0) s.players[culpa].mal += 1; s.players[s.jefe].score += 1; return culpa;
}
/** Cae un rayo. */
function cae(s, w, t) {
  const b = blanco(s, w.x, w.z, t), quien = s.players.flatMap((p, i) => { if (ausente(p, t) || t < p.inm) return []; const o = donde(s, p, t); return lejos(o, b) < b.r + 0.12 && !salvo(s, o.x, o.z, t) ? [i] : []; }), h = b.id ? refugio(s, b.id) : null;
  const m = quien.map((i) => [i, vuela(s, i, t, b)]); if (h) { h.n -= 1; if (h.n <= 0) { h.roto = t; if (s.bajan) s.bajan.push(t + NIVEL[s.level].repone); } }
  di(s, { h: "cae", key: `b${w.id}`, t, x: b.x, z: b.z, r: b.r, m: m.map(([i]) => i), por: m.map(([, c]) => c), ...(h ? { id: h.id, n: h.n } : {}) }); s.foto = Math.min(s.foto, t);
}
function patea(s, i, t) {
  const p = s.players[i]; p.score += 1; p.ult = t; p.s = null; p.k = null; p.d = -1; p.pat = { a: t, u: sube(t + PATADA), x0: corta(p.x), n: p.score }; p.x = corta(puesto(s, i % 5, 5) * 0.9); p.z = corta(s.b - 0.75); p.t = p.pat.u; p.f = 24; p.inm = p.pat.u + PARPADEA; p.cerca = -s.b; s.vida -= 1;
  s.tiros = []; s.balas = s.carga; s.rec = 0; if (s.vida > 0) s.brilla = sube(t + DESTELLO); di(s, { h: "patada", key: `p${s.asalto}`, i, t, x: p.pat.x0, n: s.vida }); s.foto = Math.min(s.foto, t); // lo que estaba cargando se le apaga
}
/** El destello: vuelan todos y vuelven a empezar juntos. */
function destella(s, t) {
  s.brilla = 0; s.asalto += 1; s.sale = sube(t + SALEN); const m = [], n = s.players.length - 1; let k = 0;
  s.players.forEach((p, i) => { if (p.jefe) return; const lugar = corta(puesto(s, (k++ + s.asalto * 2) % n, n)); if (!ausente(p, t) && p.z < s.b - SALIDA) { vuela(s, i, t, foco(s, t), false); m.push(i); } for (const o of [p.v, p.pat]) if (o) o.u = s.sale; p.k = null; p.s = null; p.d = -1; p.quieto = p.t = s.sale; p.g = p.nt = 0; p.x = lugar; p.z = corta(s.b - 0.75); p.f = 24; p.inm = s.sale + PARPADEA; });
  di(s, { h: "brilla", key: `d${s.asalto}`, t, m }); s.foto = Math.min(s.foto, t);
}
function pasa(s, t) {
  if (s.bajan?.length && s.rng !== undefined && t >= s.bajan[0] && s.refugios.filter((h) => h.n > 0).length < s.total) { s.bajan.shift(); planta(s, t + PREVIO, sube(t + PREVIO + BAJA)); s.foto = Math.min(s.foto, t); }
  if (s.rec && t >= s.rec) { s.balas = s.carga; s.rec = 0; di(s, { h: "listo", key: `l${t}`, t }); } if (s.rec && NIVEL[s.level].viaja && !s.viajo && t >= s.rec - recarga(s) + NIVEL[s.level].carga + 150) { s.viajo = true; const x = -s.lado; s.viaje = { x0: s.lado, x1: x, a: t }; s.lado = x; di(s, { h: "viaja", key: `v${t}`, t, x }); }
  s.players.forEach((p) => { if (p.jefe) return; clava(s, p, t); if (p.k && t >= p.k.u) p.k = null; if (p.s && t >= p.s.u) p.s = null; if (p.v && t >= p.v.u) p.v = null; if (p.pat && t >= p.pat.u) p.pat = null; if (p.d >= 0 && !p.s && !atado(p, t)) p.f = p.d; });
  s.players.forEach((p, i) => { // la barrida se lleva a quien encuentre
    if (p.jefe || !p.s || t > p.s.c + 1 || p.s.topo) return; let who = -1, best = TOPA; s.players.forEach((q, j) => { if (j === i || atado(q, t) || t < q.inm || t < q.nt || q.z > s.b - SALIDA) return; const l = lejos(p, q), va = (q.x - p.x) * p.s.dx + (q.z - p.z) * p.s.dz; if (l < best && va > -0.15) { best = l; who = j; } }); if (who < 0) return;
    const q = s.players[who], l = best || 1; let dx = p.s.dx * 0.9 + ((q.x - p.x) / l) * 0.6, dz = p.s.dz * 0.9 + ((q.z - p.z) / l) * 0.6; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; const f = fuera(s, q.x + dx * EMPUJE, Math.max(-s.b + 0.4, q.z + dz * EMPUJE), t); q.s = null; q.k = { x0: corta(q.x), z0: corta(q.z), x1: corta(f.x), z1: corta(f.z), a: t, u: sube(t + MAREO), by: i }; di(s, { h: "topa", key: `e${i}.${p.s.n}`, i, j: who, t, x: corta(q.x), z: corta(q.z) });
    q.x = q.k.x1; q.z = q.k.z1; q.t = q.k.u; q.inm = 0; q.nt = q.k.u + INMUNE; p.emp += 1; p.s = { ...p.s, topo: true, c: t, u: t + PARA };
  });
  if (s.tiros.length) { const ya = s.tiros.filter((w) => t >= w.at); if (ya.length) { s.tiros = s.tiros.filter((w) => t < w.at); for (const w of ya) cae(s, w, t); } }
  if (s.brilla) { if (t >= s.brilla) destella(s, t); return; } // ya le pegaron: nadie más llega en este asalto
  for (let i = 0; i < s.players.length; i++) { const p = s.players[i]; if (atado(p, t)) continue; if (p.z < p.cerca) p.cerca = corta(p.z); if (p.z <= -s.b) { patea(s, i, t); if (s.vida <= 0) s.until = t; return; } }
}
/** Lo que ya pasó hace rato se olvida. */
function limpia(s, t) {
  if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA); if (s.refugios.some((h) => h.roto && t > h.roto + BORRA)) s.refugios = s.refugios.filter((h) => !(h.roto && t > h.roto + BORRA));
}
/** Lo de una persona, a su hora. */
function hace(s, m) {
  const p = s.players[m.i]; if (p.jefe) { if (m.f) dispara(s, m.i, m.f, m.t, m.q); return; }
  if (m.d !== p.d) { if (!atado(p, m.t)) clava(s, p, m.t); p.d = m.d; } if (m.d >= 0 && !p.s && !atado(p, m.t)) p.f = m.d; if (m.g && puede(s, p, m.t)) barre(s, m.i, m.t, m.q);
}
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  while (s.phase === "play" && s.ya < Math.min(hasta, s.until)) {
    const paso = (Math.floor(s.ya / PASO) + 1) * PASO, fin = Math.min(hasta, s.until), m = s.cola[0];
    if (m && m.t <= paso && m.t <= fin) { s.cola.shift(); s.ya = Math.max(s.ya, m.t === paso ? paso - 0.5 : m.t); if (m.t >= s.wait) hace(s, m); continue; } // a la misma hora, primero lo de la gente
    if (paso > fin) { s.ya = fin; break; } s.ya = paso; if (paso >= s.wait) { pasa(s, paso); limpia(s, paso); }
  }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }

// ---------- Lo que manda cada teléfono ----------
const punto = (s, l) => (Array.isArray(l) && Number.isFinite(l[0]) && Number.isFinite(l[1]) ? [corta(tope(l[0], s.a + 0.6)), corta(tope(l[1], s.b + 0.6))] : null);
/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || now < s.wait - 400 || now >= s.until + GRACIA || !Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000) return false;
  if (p.jefe && data.a) { const a = punto(s, data.a); if (!a) return false; p.q = data.q; s.mira = { x: a[0], z: a[1] }; return true; }
  const f = p.jefe ? punto(s, data.f) : null; if (p.jefe ? !f : !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); if (s.phase !== "play") return false; const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 300) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, ...(f ? { f } : { d: data.d, ...(data.g === 1 ? { g: 1 } : {}) }) }); s.jugado = true; return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. `l` = hacia dónde apunta Kizaru. */
export function ligero(s, seat, data) { if (data?.a) return { l: [s.mira.x, s.mira.z] }; const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; }

// ---------- Las fases: intro → play → fin → over ----------
export function wakeAt(s) { if (s.over) return null; return s.phase === "play" ? Math.min(s.foto, s.until + GRACIA) : s.until; }
function empieza(s, now) { s.phase = "play"; s.at = s.sale = now; s.ya = now; s.wait = 0; s.foto = now + LATIDO; s.cola = []; s.until = now + s.dura * 1000; for (const p of s.players) p.t = now; for (const h of s.refugios) { h.cae = now - BAJA; h.at = now; } }
function acaba(s, now) {
  for (const p of s.players) { p.d = -1; p.s = null; } s.gana = s.vida <= 0 ? s.players.map((_, i) => i).filter((i) => i !== s.jefe).sort((a, b) => orden(s.players[a], s.players[b]) || a - b)[0] : s.jefe; s.tiros = []; s.cola = []; s.phase = "fin"; s.at = now; s.until = now + FIN;
}
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return empieza(s, now);
  if (s.phase === "play") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now >= s.until + GRACIA) { cuenta(s, s.until); acaba(s, now); } return; } s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => {
    for (const p of s.players) { for (const q of ["t", "g", "inm", "ult", "nt", "quieto"]) if (p[q]) p[q] += k; for (const o of [p.k, p.v, p.pat, p.s]) if (o) for (const q of ["a", "c", "u"]) if (o[q]) o[q] += k; } for (const h of s.refugios) { h.cae += k; h.at += k; if (h.roto) h.roto += k; } for (const w of s.tiros) { w.a += k; w.at += k; } if (s.viaje) s.viaje.a += k;
    for (const h of s.hechos) h.t += k; s.bajan = s.bajan.map((t) => t + k); for (const q of ["rec", "lis", "brilla", "sale"]) if (s[q]) s[q] += k; s.at += k; s.until += k; s.ya += k; };
  if (s.phase !== "play") return corre(d); cuenta(s, pausedAt); const k = sube(d + SIGUE); s.cola = []; for (const p of s.players) { if (!atado(p, s.ya)) clava(s, p, Math.min(pausedAt, s.until)); p.d = -1; } corre(k); s.wait = s.ya; s.foto = s.wait + LATIDO;
}

/** Sin el azar ni lo que viene. */
export const view = ({ rng, bajan, sig, total, ...s }) => s;
/** Quién va mejor de los que corren: más patadas; con las mismas, quien llegó primero a ese número; sin patadas, quien llegó más cerca. */
export const orden = (a, b) => b.score - a.score || (a.score ? a.ult - b.ult : a.cerca - b.cerca);
/** Lugares. Lo derrotaron: los que corrieron por patadas y Kizaru al último. Aguantó: Kizaru primero. El de Kizaru cuenta a cuántos mandó a volar. */
export function places(s) {
  if (!s.over) return null; const l = s.players.map((_, i) => i).filter((i) => i !== s.jefe).sort((a, b) => orden(s.players[a], s.players[b]) || a - b), todos = s.gana === s.jefe ? [s.jefe, ...l] : [...l, s.jefe]; return todos.map((seat, i) => ({ seat, place: i + 1, score: s.players[seat].score }));
}
