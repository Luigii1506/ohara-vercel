// Reglas de «Kizaru dispara» (dueño 2026-12-29), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// UNO contra los demás: Kizaru, en lo alto del Archipiélago Sabaody, y de 1 a 8 que corren hacia él. Kizaru lo es TODA la partida: el lugar con el color más chico (`options.lugares`); si son dos, los dos más chicos.
//   · Kizaru ES la luz y los refugios dan SOMBRA (del lado contrario a él): en la sombra no te toca. Apunta con el dedo y suelta: el rayo tarda `carga` ms en caer y se ve dónde.
//   · Trae `RAYOS` y al acabárselos recarga (`recarga`): esa es la ventana para cruzar, por eso no se mueve de su lugar (dueño 2026-12-30).
//   · Los refugios NUNCA se rompen: muchos al principio y muy pocos cerca de Kizaru (`PESO`).
//   · Quien corre: palanca y UN botón, Barrida: sales disparado hacia donde vas. Si te llevas a alguien de encuentro, lo sacas de la sombra (eso también es jugar).
//   · Es una CARRERA (dueño 2026-12-30: «lo de llegar primero sí me gusta»): en cada ronda solo cuentan los primeros que cruzan (`cupo`: 3, o menos si corren pocos) y ganan 3, 2 y 1 puntos (`PREMIO`).
//     Al llenarse los lugares, o a los `dura` segundos (destello), se acaba la ronda.
//   · Vidas sin límite (`vidas` 0): a quien le da la luz regresa a la salida a los `REGRESA` ms. Si se escogen vidas, sin ellas queda fuera de ESA ronda.
//   · A media ronda sube el AGUA por atrás (`borde`), hasta la mitad del camino (en un desempate, más: `hastaDonde`): nadie se queda escondido. La burbuja de la salida flota en su orilla y ahí se reaparece; a quien alcanza el agua se lo lleva igual que la luz.
//   · Cada ronda trae menos refugios y la luz cae más rápido (`grado`).
//   · Kizaru no tiene vidas ni puede ganar: gana quien junte más puntos.
//   · Puede haber DOS Kizarus (`kizarus`: 2, dueño 2026-12-31; desde `PARA_DOS` personas): uno a la izquierda y otro a la derecha (`foco`). Cada refugio da una sombra por
//     cada uno y solo estás a salvo de los dos donde se juntan. Comparten los rayos y recargan a la vez: si no, casi nunca habría ventana para cruzar.
//   · NUNCA hay empate en primer lugar (dueño 2026-12-30): sigue un desempate solo entre esas personas y el PRIMERO que pase se lleva el punto; si nadie pasa, otro más fácil y, si hay vidas, con una más (`MAS`: así no se hace eterno).
//     Los demás ven desde la línea (`ve`). De ahí para abajo, con los mismos puntos va primero quien llegó antes a ese número.
//
// Nadie manda su posición ni a quién le dio: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = la barrida }; Kizaru manda { q, a: [x, z] } hacia dónde apunta y
// { q, t, f: [x, z] } un rayo (con los tres rayos, `k` = cuál; también en `a`, al cambiar) y { q, t, w: cuál, v: [lugares] } a quiénes vio adentro del aro al caer (al instante, `v` va en el mismo tiro). La sala lo forma en `cola` y espera `GRACIA` antes de contarlo; `cuenta` es la MISMA en la sala y en cada teléfono (como en «La plaga de Queen»).
// El azar (`rng`) nunca sale en `view`. Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "kizaru", MIN = 2, MAX = 9;
export const RUMBOS = 32, VEL = 3.8, CUERPO = 0.34, DURA = 60;
/** La barrida: cuánto dura y qué tan lejos llega, cuánto tarda en pararse, cada cuánto se puede. */
export const BARRIDA = 260, LARGO = 2.6, PARA = 160, OTRA = 1500;
/** Llevarse a alguien de encuentro: desde dónde lo toca, qué tan lejos lo manda, cuánto vuela, cuánto queda en el piso, cuánto después no lo pueden volver a tumbar. */
export const TOPA = 0.82, EMPUJE = 1.9, VUELO = 340, MAREO = 620, INMUNE = 1100;
/** El rayo: hasta dónde alcanza el estallido (el aro que se ve) · cuenta si el aro le TOCA el cuerpo, no solo si le llega a los pies · lo menos que pasa entre uno y otro. */
export const ESTALLA = 1.55, ROCE = 0.3, ENTRE = 300;
/** Lo que Kizaru vio es lo que cuenta: su teléfono dice a quién tenía adentro del aro al caer (`v`), y vale si esa persona iba para allá hace menos de `DUDA` ms (lo que tarda el internet) · lo que avisa antes, por si va lento ·
 *  cuánto se le guarda un tiro que por el internet llegó antes de poderse. */
export const DUDA = 260, ANTES = 70, GUARDA = 220;
/** Disparo AL INSTANTE (`disparo`: 2, dueño 2026-12-31: «Kizaru debe disparar a la velocidad de la luz»): cae en el momento en que tira, sin aviso. Como ya nadie puede quitarse, el aro es más chico (`FINO`) y
 *  tarda más entre uno y otro (`NIVEL.entre`): hay que atinarle. Sin escogerlo (1), la luz tarda `carga` en caer y se ve dónde, como siempre. */
export const FINO = 0.8, CALMA = 250;
/** Los TRES rayos (`disparo`: 3, dueño 2026-12-31): Kizaru escoge cuál tira y cambia cuando quiera. 1 = normal, el de siempre · 2 = rápido, al instante · 3 = grande: agarra mucho más, pero avisa más tiempo (`LENTO`), gasta `GASTA` rayos
 *  y tarda `PESADO` en poder tirar otro. Todos salen del mismo montón, y la sombra salva igual de los tres. */
export const AMPLIO = 2.7, GASTA = 3, LENTO = 1.3, PESADO = 700, alcance = (k) => (k === 2 ? FINO : k === 3 ? AMPLIO : ESTALLA), gasta = (k) => (k === 3 ? GASTA : 1);
/** El que tiene escogido ese Kizaru · el que de verdad saldría: si ya no alcanzan los rayos para el grande, el normal (así nunca se queda trabado). */
export const tipo = (s, i = s.jefe) => (s.disparo === 3 ? (s.players[i]?.bala ?? 1) : s.disparo ?? 1), bala = (s, i = s.jefe, k = tipo(s, i)) => (gasta(k) > s.balas && s.balas > 0 ? 1 : k);
/** Quien vuela: cuándo reaparece (en su burbuja) y cuánto parpadea después sin que le puedan dar. */
export const REGRESA = 3000, PARPADEA = 700;
/** Entre rondas: cuánto se ve quién pasó (la última, menos) · y cuánto después de acomodarse salen otra vez. */
export const DESCANSO = 3800, ULTIMA = 2600, SALEN = 1700;
/** En cada desempate donde nadie pasa, el siguiente trae una vida más, hasta estas. */
export const MAS = 5;
/** Lo más que dura un desempate (segundos). */
export const CORTO = 40;
/** Lo que se puede escoger (`options`; los mismos valores en KIZARU_OPTIONS de lib/chests/rules.ts): cuántos Kizarus · rondas · vidas por ronda (0 = sin límite) · rayos antes de recargar · segundos por ronda. */
export const ESCOGE = { kizarus: [1, 2], rondas: [1, 2, 3, 5], vidas: [0, 1, 2, 3, 5], balas: [8, 15, 25], dura: [40, 60, 90], disparo: [1, 2, 3] };
/** La sombra: qué tan larga (desde la orilla del refugio) y cuánto se abre. */
export const SOMBRA = 1.75, ABRE = 0.1;
/** Lo que gana el 1.º, el 2.º y el 3.º de cada ronda. */
export const PREMIO = [3, 2, 1];
/** La salida es una burbuja de resina: ahí adentro la luz no entra. */
export const SALIDA = 1.5;
/** El agua: a qué parte de la ronda empieza a subir (en un desempate, antes) · cuánto antes del final se para. */
export const SUBE = 0.35, PRONTO = 0.2, LLENA = 3000;
/** La entrada: Sabaody con el nombre · Kizaru llega como un rayo · una jugada de muestra. */
export const TOMAS = { lugar: 2800, kizaru: 4200, muestra: 7600 }, INTRO = TOMAS.lugar + TOMAS.kizaru + TOMAS.muestra;
export const FIN = 5200, NUNCA = 1e14, PASO = 50, GRACIA = 160, ATRAS = 420, LATIDO = 350, SIGUE = 2600;
const BORRA = 1900;
/** Cómo sale volando: le van tocando en orden, así todos los teléfonos ven lo mismo desde el primer instante. `pantalla` = se estampa en el vidrio de la cámara. */
export const MODOS = ["cohete", "pantalla", "tostado", "rebote", "trompo", "estrella"];

/** carga = ms de que suelta a que cae (0 al instante) · entre = ms entre un disparo y otro, solo al instante · recarga = ms · refugios = con 4 personas, en la primera ronda. */
export const NIVEL = {
  1: { carga: 640, entre: 700, recarga: 1800, refugios: 19 },
  2: { carga: 500, entre: 600, recarga: 1500, refugios: 16 },
  3: { carga: 450, entre: 520, recarga: 1400, refugios: 14 },
  4: { carga: 410, entre: 450, recarga: 1300, refugios: 12 },
};
/** Con poca gente recarga más lento y con mucha más rápido. */
export const RITMO = [2.1, 1.18, 1, 1.1, 1, 0.88, 0.86, 0.68];
/** Cuántos rayos trae antes de recargar, si no se escoge otra cosa. */
export const RAYOS = 15;
/** Qué tan difícil va: 0 en la primera ronda, uno más en cada una (máx. 3). Un desempate, como la última; si nadie lo gana, el siguiente se afloja cada vez más. */
export const grado = (s) => (s.duelo ? Math.max(-4, Math.min(3, s.rondas - 1) - s.fallas * 2) : Math.min(3, s.ronda - 1));
/** Cuánto tarda en caer la luz en esta ronda. */
export const carga = (s, k = tipo(s)) => (k === 2 ? 0 : Math.round((NIVEL[s.level].carga - 25 * grado(s)) * (k === 3 ? LENTO : 1)));
/** Lo menos que pasa después de tirar ese rayo y antes de otro (cualquiera) del mismo Kizaru. Al instante, cada ronda dispara más seguido; en los desempates, cada vez que nadie pasa tarda bastante más (`CALMA`), para que no se haga eterno. */
export const entre = (s, k = tipo(s)) => (k === 2 ? NIVEL[s.level].entre - 25 * grado(s) + (s.duelo ? CALMA * Math.min(12, s.fallas) : 0) : k === 3 ? PESADO : ENTRE);
export const recarga = (s) => Math.round(NIVEL[s.level].recarga * RITMO[Math.max(0, Math.min(7, gente(s) - 1))]);
/** La mitad del campo: a lo ancho (crece con la gente) y a lo largo. */
export const campo = (n) => ({ a: corta(5.4 + 0.24 * Math.max(0, n - 2)), b: 17 });
/** Los refugios: qué tan anchos y qué dibujo (ver mundo.js). */
export const REFUGIO = 0.74, DIBUJOS = 4;
/** Las filas donde puede haber uno (a qué parte de la mitad del campo), de la salida a la línea · qué tan llenas van: el último tramo es casi a descubierto. */
const FILAS = [0.74, 0.54, 0.33, 0.11, -0.12, -0.37, -0.64], PESO = [3, 3, 2.7, 2.2, 1.6, 1.1, 0.8];

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function corta(n) { return Math.round(n * 1000) / 1000; }
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), sube = (t) => Math.ceil(t / PASO) * PASO, tope = (v, m) => Math.max(-m, Math.min(m, v));
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la salida (la cámara), 24 = hacia Kizaru. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
/** Empujado · volando por la luz · ya pasó o quedó fuera de esta ronda · no está en el camino · no puede moverse. */
export const tirado = (p, t) => Boolean(p.k && t < p.k.u), volando = (p, t) => Boolean(p.v && t < p.v.u), acabo = (p) => Boolean(p.paso || p.muere || p.ve);
export const ausente = (p, t) => p.jefe || acabo(p) || volando(p, t), atado = (p, t) => ausente(p, t) || tirado(p, t) || t < p.quieto;
/** Con dos Kizarus: a cuánto del centro va cada uno · desde cuántas personas se puede (con menos, hay uno solo). */
export const SEPARA = 3, PARA_DOS = 4;
/** Los lugares de los Kizarus, el de la izquierda primero. */
export const jefes = (s) => s.jefes ?? [s.jefe];
/** Cuántos corren en la partida, juegue o no esta ronda. */
const gente = (s) => s.players.length - jefes(s).length;
/** Dónde está ese Kizaru (de dónde viene su luz). Sin decir cuál: en medio de los dos. */
export const FONDO = 2.6;
export const foco = (s, i = -1) => { const l = jefes(s), k = l.indexOf(i); return { x: l.length < 2 || k < 0 ? 0 : k ? SEPARA : -SEPARA, z: -s.b - FONDO }; };
/** Cuánto dura esta ronda, en ms: un desempate es corto. */
export const largo = (s) => (s.duelo ? Math.min(CORTO, s.dura) : s.dura) * 1000;
/** Cuándo empieza a subir el agua en esta ronda (0 = en la práctica no sube). */
export const subeDesde = (s) => (s.hasta ? s.sale + largo(s) * (s.duelo ? PRONTO : SUBE) : 0);
/** Hasta dónde llega el agua a esa hora (de ahí para atrás): la salida, hasta que sube; al final, la mitad del camino. En un desempate llega más cerca de la línea, y más cada vez que nadie pasa: así siempre se acaba. */
export const hastaDonde = (s) => (s.duelo ? -s.b * Math.min(0.75, 0.3 + 0.15 * s.fallas) : 0);
export function borde(s, t) { const a = subeDesde(s); if (!a) return s.b; const h = s.quieta || t, u = Math.min(1, Math.max(0, (h - a) / (s.hasta - LLENA - a))); return s.b + (hastaDonde(s) - s.b) * u; }
/** Dónde se reaparece: en la burbuja, que flota en la orilla del agua. */
const vado = (s, t) => { const z = borde(s, t); return corta(z - (z < s.b ? 1.3 : 0.75)); };
export const refugio = (s, id) => s.refugios.find((h) => h.id === id) ?? null;
/** ¿Ese punto está en la sombra de ese refugio, con la luz ahí? */
export function sombraDe(h, k, x, z) { const dx = h.x - k.x, dz = h.z - k.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, px = x - h.x, pz = z - h.z, va = px * ux + pz * uz, lado = Math.abs(px * uz - pz * ux); return va > -0.1 && va < h.r + SOMBRA && lado < h.r + 0.06 + Math.max(0, va) * ABRE; }
/** En la sombra de cuál refugio está (null = le da la luz). `j` = solo de la luz de ese Kizaru; sin él, de la de todos: casi siempre el mismo refugio, pero también vale uno para cada uno. */
export function sombra(s, x, z, j = -1) { const ks = (j < 0 ? jefes(s) : [j]).map((i) => foco(s, i)), tapa = (k) => s.refugios.find((h) => sombraDe(h, k, x, z)); return s.refugios.find((h) => ks.every((k) => sombraDe(h, k, x, z))) ?? (ks.length > 1 && ks.every(tapa) ? tapa(ks[0]) : null); }
/** ¿Está a salvo de la luz (de ese Kizaru o, sin decir cuál, de todos)? En la sombra o adentro de la burbuja de la salida. */
export const salvo = (s, x, z, t, j = -1) => z > borde(s, t) - SALIDA || Boolean(sombra(s, x, z, j));
/** Hacia dónde apunta ese Kizaru. */
export const miraDe = (s, i) => s.players[i]?.mira ?? s.mira;
/** Lo saca de los refugios y lo deja dentro del campo. */
function fuera(s, x, z) {
  for (const h of s.refugios) { const dx = x - h.x, dz = z - h.z, l = Math.hypot(dx, dz), m = h.r + CUERPO; if (l < m) { const k = l > 0.001 ? m / l : 0; x = k ? h.x + dx * k : h.x; z = k ? h.z + dz * k : h.z + m; } }
  return { x: tope(x, s.a - 0.3), z: Math.max(-s.b - 0.4, Math.min(s.b - 0.35, z)) };
}
/** A qué velocidad va moviéndose desde `p.t` (nada cambia a medio paso). */
function lleva(p) { if (p.s && p.t < p.s.u) { const v = p.t < p.s.c ? (LARGO * 1000) / BARRIDA : 1.6; return { x: p.s.dx * v, z: p.s.dz * v }; } if (p.d < 0 || atado(p, p.t)) return { x: 0, z: 0 }; const h = hacia(p.d); return { x: h.x * VEL, z: h.z * VEL }; }
/** ¿Dónde está a esa hora? La misma cuenta para todos. Solo adelanta un poco desde lo último contado (`cuenta` lo va dejando al día cada `PASO`). */
export function donde(s, p, t) {
  if (p.k && t < p.k.u) { const u = Math.min(1, Math.max(0, (t - p.k.a) / VUELO)); return { x: p.k.x0 + (p.k.x1 - p.k.x0) * u, z: p.k.z0 + (p.k.z1 - p.k.z0) * u }; }
  if (t <= p.t || s.phase !== "play" || ausente(p, t)) return { x: p.x, z: p.z }; const v = lleva(p), m = Math.min(t - p.t, 120) / 1000; return fuera(s, p.x + v.x * m, p.z + v.z * m);
}
function clava(s, p, t) { if (t <= p.t) return; const o = donde(s, p, t); p.x = o.x; p.z = o.z; p.t = t; }

const nuevo = () => ({ jefe: false, lis: 0, quieto: 0, in: true, out: null, score: 0, x: 0, z: 0, t: 0, d: -1, f: 24, s: null, g: 0, k: null, v: null, vida: 0, paso: 0, lug: 0, muere: 0, ve: false, inm: 0, nt: 0, ult: 0, cerca: 0, veces: 0, emp: 0, mal: 0, q: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, col = options?.lugares, dos = options?.kizarus === 2 && count >= PARA_DOS, n = Math.max(1, count - (dos ? 2 : 1)), de = (k, d) => (ESCOGE[k].includes(options?.[k]) ? options[k] : d), vidas = de("vidas", 0), max = de("balas", RAYOS);
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, ...campo(n), jefe: 0, jefes: [0], gana: null, ronda: 1, rondas: de("rondas", 3), vidas, max, dura: de("dura", DURA), disparo: de("disparo", 1), wait: 0, foto: 0, ya: now, jugado: false, refugios: [], tiros: [], balas: max, rec: 0, sale: now + INTRO, hasta: 0, corte: 0, quieta: 0, movio: false, duelo: false, fallas: 0, mapa: 0, mira: { x: 0, z: 0 }, cola: [], hechos: [], rng: seed >>> 0, players: Array.from({ length: count }, nuevo) };
  const color = Array.isArray(col) && col.length === count ? col : s.players.map((_, i) => i); s.jefes = color.map((_, i) => i).sort((a, b) => color[a] - color[b]).slice(0, dos ? 2 : 1); s.jefe = s.jefes[0] ?? 0; for (const i of s.jefes) Object.assign(s.players[i], { jefe: true, bala: 1, mira: { x: foco(s, i).x, z: 0 } });
  const l = s.players.flatMap((p, i) => (p.jefe ? [] : [i])); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } l.forEach((i, k) => { const p = s.players[i]; p.x = corta(puesto(s, k, l.length)); p.z = corta(s.b - 0.75); p.t = now; p.cerca = p.z; p.vida = vidas; });
  s.mapa = Math.floor(next(s) * 2 ** 31); siembra(s); return s;
}
/** Dónde arranca cada quien en la salida. */
const puesto = (s, k, n) => (n < 2 ? 0 : -s.a + 0.75 + ((s.a * 2 - 1.5) * k) / (n - 1));
const di = (s, h) => s.hechos.push(h);
/** Los refugios de esta ronda: otros cada vez y menos conforme avanza. Salen de `mapa` (no de `rng`): así cada teléfono los pone igual que la sala. */
function siembra(s) {
  const de = { rng: (s.mapa + s.ronda * 7919) >>> 0 }, n = gente(s), total = Math.max(FILAS.length, Math.round(NIVEL[s.level].refugios * (0.82 + 0.045 * n)) - grado(s) * 2), cuantos = FILAS.map(() => 1), cabe = Math.min(4, Math.floor((s.a * 2 - 1.5) / 2.3)); s.refugios = [];
  for (let k = FILAS.length; k < total; k++) { let f = -1; FILAS.forEach((_, i) => { if (cuantos[i] < cabe && (f < 0 || PESO[i] / (cuantos[i] + 1) > PESO[f] / (cuantos[f] + 1))) f = i; }); if (f < 0) break; cuantos[f] += 1; }
  const usados = [0, 0, 0, 0], w = s.a - REFUGIO - 0.45, junto = 2.25; let id = s.ronda * 100;
  cuantos.forEach((c, f) => { const va = (w * 2 + junto) / c; for (let k = 0; k < c; k++) { // cada quien en su pedazo de la fila: nunca se enciman y siempre se cabe entre dos; de tres intentos, el más lejos de los demás
    let mejor = null, best = -1; for (let j = 0; j < 3; j++) { const q = { x: corta(-w + k * va + next(de) * (va - junto)), z: corta(FILAS[f] * s.b + (next(de) * 2 - 1) * 0.55) }, cerca = s.refugios.reduce((m, h) => Math.min(m, lejos(h, q)), 9); if (cerca > best) { best = cerca; mejor = q; } }
    id += 1; const v = (usados.indexOf(Math.min(...usados)) + (id % 3 === 0 ? 1 : 0)) % DIBUJOS; usados[v] += 1; s.refugios.push({ id, ...mejor, r: REFUGIO, v });
  } });
}

// ---------- Lo que hace cada botón ----------
export const puede = (s, p, t) => s.phase === "play" && !p.jefe && !atado(p, t) && !(p.s && t < p.s.u) && t >= p.g + OTRA;
/** ¿Ese Kizaru puede disparar ahorita? Los rayos son de los dos; el tiempo entre uno y otro, de cada quien. */
export const dispone = (s, t, i = s.jefe) => s.phase === "play" && s.balas > 0 && t >= (s.players[i]?.lis ?? 0) && t >= s.sale && !s.corte && !(s.rec && t < s.rec);
function barre(s, i, t, q) { const p = s.players[i], h = hacia(p.d >= 0 ? p.d : p.f); clava(s, p, t); p.g = t; const c = sube(t + BARRIDA); p.s = { a: t, c, u: c + PARA, dx: h.x, dz: h.z, n: q }; di(s, { h: "barre", key: `g${i}.${q}`, i, t }); }
/** El refugio que está entre ese Kizaru y ese punto (null = la luz llega). */
export const cubre = (s, x, z, t, j = s.jefe) => s.refugios.find((q) => lejos(q, { x, z }) < q.r) ?? (z > borde(s, t) - SALIDA ? null : sombra(s, x, z, j));
/** A quiénes toca el aro de un rayo ahí: `da` = les da la luz · `tapa` = están a salvo ([quién, qué refugio lo tapa; 0 = su burbuja]). El rayo cae SIEMPRE donde se apuntó: cada quien se salva por su propia sombra. */
export function dentro(s, x, z, t, j = s.jefe, k = bala(s, j)) {
  const da = [], tapa = []; s.players.forEach((p, i) => { if (ausente(p, t)) return; const o = donde(s, p, t); if (Math.hypot(o.x - x, o.z - z) >= alcance(k) + ROCE) return; if (t >= p.inm && !salvo(s, o.x, o.z, t, j)) da.push(i); else tapa.push([i, t < p.inm ? 0 : (sombra(s, o.x, o.z, j)?.id ?? 0)]); }); return { da, tapa };
}
/** `v` = al instante, a quiénes vio adentro del aro en ese momento (viene con el mismo tiro). */
function dispara(s, i, f, t, q, tarde = false, v = null, k = tipo(s, i)) {
  if (!dispone(s, t, i)) { const ya = Math.max(s.players[i].lis, s.rec ? s.rec + 1 : 0); if (!tarde && !s.corte && ya > t && ya - t <= GUARDA) forma(s, { i, q, t: ya, f, g: 1, ...(s.disparo === 3 ? { k } : {}), ...(v ? { v } : {}) }); return; } // llegó un poco antes de poderse: sale en cuanto se puede
  k = bala(s, i, k); s.balas -= gasta(k); s.players[i].lis = t + entre(s, k); if (k === 2) { s.players[i].mira = { x: f[0], z: f[1] }; if (!s.balas) s.rec = sube(t + recarga(s)); return cae(s, { i, id: `${i}.${q}`, x: f[0], z: f[1], k, v }, t); }
  const at = sube(t + carga(s, k)); s.tiros.push({ i, id: `${i}.${q}`, x: f[0], z: f[1], k, a: t, at }); s.players[i].mira = { x: f[0], z: f[1] }; di(s, { h: "apunta", key: `f${i}.${q}`, i, t, x: f[0], z: f[1], k });
  if (!s.balas) s.rec = sube(t + recarga(s));
}

// ---------- La cuenta ----------
/** Se va volando y regresa a la salida en una burbuja; si se juega con vidas pierde una y, sin ellas, queda fuera de la ronda. `como`: "luz" (le cuenta a `j`, el Kizaru que tiró) · "agua" (se lo llevó) · "tiempo" (se acabó la ronda). */
function vuela(s, i, t, de, como = "luz", j = s.jefe) {
  const p = s.players[i], o = donde(s, p, t), dx = o.x - de.x, l = Math.abs(dx) || 1, culpa = p.k && t < p.k.a + 1500 ? p.k.by : -1, u = sube(t + REGRESA), fin = como === "tiempo"; p.k = null; p.s = null; p.d = -1;
  p.v = { a: t, u, ...(como === "luz" ? { j, k: de.k } : {}), x0: corta(o.x), z0: corta(o.z), dx: corta(l > 0.1 ? dx / l : 0), m: como === "agua" ? "agua" : MODOS[(p.veces + i * 5 + s.ronda * 2) % MODOS.length] }; p.x = corta(puesto(s, (i + p.veces) % 5, 5) * 0.9); p.z = vado(s, u); p.t = u; p.f = 24; p.inm = u + PARPADEA; p.vida = fin ? 0 : Math.max(0, p.vida - 1); if (fin || (s.vidas && !p.vida)) p.muere = t; p.veces += 1; if (como !== "luz") return -1;
  if (culpa >= 0) s.players[culpa].mal += 1; s.players[j].score += 1; return culpa;
}
/** Al instante no hay tiempo de que lleguen los pasos de los demás antes de que caiga: la sala mira un poquito más atrás. */
const duda = (k) => (k === 2 ? 340 : DUDA);
/** ¿Es cierto que Kizaru lo vio adentro? La sala guarda por dónde iba (`rastro`): si seguía derecho desde hace menos de `DUDA` ms, ahí estaba en su pantalla (vale también el último cuadro: llegar a la sombra justo cuando cae no alcanza). Solo decide la sala: un teléfono no lo da por hecho, o a alguien se le vería volar y luego «desvolar». */
function visto(s, w, i, t) {
  const p = s.players[i]; if (!s.rastro || !p || ausente(p, t) || t < p.inm) return false; const esta = (o) => lejos(o, w) < alcance(w.k) + ROCE + 0.05 && !salvo(s, o.x, o.z, t, w.i);
  return (s.rastro[i] ?? []).some((r) => { if (t - r.t > duda(w.k)) return false; const q = { ...r }; while (q.t < t) { if (t - q.t <= PASO && esta(q)) return true; clava(s, q, Math.min(t, q.t + PASO)); if (q.s && q.t >= q.s.u) q.s = null; if (q.k && q.t >= q.k.u) q.k = null; } return esta(q); });
}
/** Cae un rayo. */
function cae(s, w, t) {
  const { da, tapa } = dentro(s, w.x, w.z, t, w.i, w.k), quien = [...da, ...(w.v ?? []).filter((i) => !da.includes(i) && visto(s, w, i, t))], id = cubre(s, w.x, w.z, t, w.i)?.id ?? tapa.find(([i, h]) => h && !quien.includes(i))?.[1];
  const m = quien.map((i) => [i, vuela(s, i, t, w, "luz", w.i)]), salvos = tapa.filter(([i]) => !quien.includes(i));
  di(s, { h: "cae", key: `b${w.id}`, i: w.i, t, x: w.x, z: w.z, k: w.k, r: alcance(w.k), m: m.map(([i]) => i), v: m.map(([i]) => (s.vidas ? s.players[i].vida : -1)), por: m.map(([, c]) => c), ...(salvos.length ? { tapa: salvos } : {}), ...(id ? { id } : {}) }); s.foto = Math.min(s.foto, t);
}
/** Por dónde iba cada quien, solo en la sala (nunca sale en `view`). */
function apunta(s, t) { if (s.rng === undefined) return; const l = (s.rastro ??= []); s.players.forEach((p, i) => { if (p.jefe) return; l[i] = (l[i] ?? []).filter((r) => t - r.t <= duda(s.disparo === 1 ? 1 : 2) + PASO); if (!ausente(p, t)) l[i].push({ x: p.x, z: p.z, t: p.t, d: p.d, s: p.s, k: p.k, quieto: p.quieto }); }); }
/** Detrás de la línea, el lugar libre más cercano a donde iba. */
function libre(s, x0) { const l = []; for (let x = -s.a + 0.7; x <= s.a - 0.69; x += 0.96) if (!s.players.some((q) => (q.paso || q.ve) && Math.abs(q.x - x) < 0.8)) l.push(corta(x)); return l.reduce((m, q) => (Math.abs(q - x0) < Math.abs(m - x0) ? q : m), l[0] ?? x0); }
/** Cuántos corren en esta ronda · cuántos lugares cuentan: 3, y siempre alguien se queda fuera; en un desempate, uno solo · cuántos ya llegaron. */
export const corren = (s) => s.players.filter((p) => !p.jefe && !p.ve).length;
export const cupo = (s) => (s.duelo ? 1 : Math.max(1, Math.min(PREMIO.length, corren(s) - 1)));
export const llegaron = (s) => s.players.filter((p) => p.paso).length;
/** Cruzó la línea: sus puntos según en qué lugar llegó, y se queda festejando detrás. */
function llega(s, i, t) {
  const p = s.players[i], x0 = p.x, x = libre(s, x0), k = llegaron(s), n = s.duelo ? 1 : (PREMIO[k] ?? 0);
  p.score += n; if (n) p.ult = t - Math.min(PASO, Math.max(0, ((-s.b - p.z) / VEL) * 1000)); p.paso = t; p.lug = k + 1; p.s = null; p.k = null; p.d = -1; p.f = 8; p.cerca = -s.b; p.x = x; p.z = corta(-s.b - 0.85); p.t = t; di(s, { h: "pasa", key: `p${s.ronda}.${i}`, i, t, x: corta(x0), k: k + 1, n }); s.foto = Math.min(s.foto, t);
}
/** Quiénes van empatados en primer lugar (uno solo = ya hay quien gane). */
export function empatados(s) { const top = Math.max(...s.players.map((p) => (p.jefe ? -1 : p.score))); return s.players.flatMap((p, i) => (!p.jefe && p.score === top ? [i] : [])); }
/** ¿Hay otra ronda? Las que faltan y luego los desempates. Si nadie se movió en toda la ronda, ya no hay quien juegue. */
export const sigue = (s) => s.movio && (s.ronda < s.rondas || empatados(s).length > 1);
/** Se acabó la ronda. Por tiempo, un destello saca a los que seguían en el camino; si se llenaron los lugares (`listo`), se quedan parados donde iban. */
function cierra(s, t, listo = false) {
  s.tiros = []; s.corte = sube(t + (sigue(s) ? DESCANSO : ULTIMA)); s.quieta = t; s.foto = Math.min(s.foto, t); const m = [];
  s.players.forEach((p, i) => { if (p.jefe || acabo(p)) return; if (listo) { if (!volando(p, t)) { clava(s, p, t); p.d = -1; p.s = null; } p.quieto = s.corte + 9000; return; } if (volando(p, t)) { p.vida = 0; p.muere = t; } else vuela(s, i, t, foco(s), "tiempo"); m.push(i); }); if (m.length) di(s, { h: "brilla", key: `d${s.ronda}`, t, m });
}
/** La siguiente (después de la última, un desempate): los que juegan en la salida, Kizaru con todos sus rayos y otros refugios. */
function otra(s, t) {
  const juegan = s.ronda < s.rondas ? s.players.flatMap((p, i) => (p.jefe ? [] : [i])) : empatados(s); if (s.duelo) { s.fallas += 1; if (s.vidas) s.vidas = Math.max(s.vidas, Math.min(MAS, s.vidas + 1)); } s.duelo = s.ronda >= s.rondas; s.corte = s.quieta = 0; s.ronda += 1; s.sale = sube(t + SALEN); s.hasta = s.sale + largo(s); s.balas = s.max; s.rec = 0; for (const i of jefes(s)) s.players[i].lis = 0; s.movio = false; siembra(s); const n = juegan.length; let k = 0;
  for (const p of s.players) Object.assign(p, { paso: 0, lug: 0, muere: 0, ve: false });
  s.players.forEach((p, i) => { if (p.jefe) return; const va = juegan.includes(i), x = va ? puesto(s, (k++ + s.ronda * 2) % n, n) : libre(s, p.x); Object.assign(p, { ve: !va, x: corta(x), z: corta(va ? s.b - 0.75 : -s.b - 0.85), vida: va ? s.vidas : 0, k: null, v: null, s: null, d: -1, f: 24, g: 0, nt: 0, t: s.sale, quieto: s.sale, inm: s.sale + PARPADEA }); }); di(s, { h: "ronda", key: `r${s.ronda}`, t }); s.foto = Math.min(s.foto, t);
}
function pasa(s, t) {
  if (s.rec && t >= s.rec) { s.balas = s.max; s.rec = 0; di(s, { h: "listo", key: `l${t}`, t }); }
  s.players.forEach((p) => { if (p.jefe) return; clava(s, p, t); if (p.k && t >= p.k.u) p.k = null; if (p.s && t >= p.s.u) p.s = null; if (p.v && t >= p.v.u) p.v = null; if (p.d >= 0 && !p.s && !atado(p, t)) p.f = p.d; }); if (s.tiros.length || s.disparo !== 1) apunta(s, t);
  s.players.forEach((p, i) => { // la barrida se lleva a quien encuentre
    if (p.jefe || !p.s || t > p.s.c + 1 || p.s.topo) return; let who = -1, best = TOPA; s.players.forEach((q, j) => { if (j === i || atado(q, t) || t < q.inm || t < q.nt || q.z > borde(s, t) - SALIDA) return; const l = lejos(p, q), va = (q.x - p.x) * p.s.dx + (q.z - p.z) * p.s.dz; if (l < best && va > -0.15) { best = l; who = j; } }); if (who < 0) return;
    const q = s.players[who], l = best || 1; let dx = p.s.dx * 0.9 + ((q.x - p.x) / l) * 0.6, dz = p.s.dz * 0.9 + ((q.z - p.z) / l) * 0.6; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; const f = fuera(s, q.x + dx * EMPUJE, Math.max(-s.b + 0.4, q.z + dz * EMPUJE)); q.s = null; q.k = { x0: corta(q.x), z0: corta(q.z), x1: corta(f.x), z1: corta(f.z), a: t, u: sube(t + MAREO), by: i }; di(s, { h: "topa", key: `e${i}.${p.s.n}`, i, j: who, t, x: corta(q.x), z: corta(q.z) });
    q.x = q.k.x1; q.z = q.k.z1; q.t = q.k.u; q.inm = 0; q.nt = q.k.u + INMUNE; p.emp += 1; p.s = { ...p.s, topo: true, c: t, u: t + PARA };
  });
  if (s.tiros.length) { const ya = s.tiros.filter((w) => t >= w.at); if (ya.length) { s.tiros = s.tiros.filter((w) => t < w.at); for (const w of ya) cae(s, w, t); } }
  if (s.corte) { if (t >= s.corte) { if (sigue(s)) otra(s, t); else s.until = t; } return; } if (t < s.sale) return;
  const orilla = borde(s, t); if (orilla < s.b) { const m = s.players.flatMap((p, i) => (ausente(p, t) || t < p.inm || p.z <= orilla ? [] : [i])); if (m.length) { for (const i of m) vuela(s, i, t, foco(s), "agua"); di(s, { h: "moja", key: `m${t}`, t, m }); s.foto = Math.min(s.foto, t); } }
  const pasan = []; s.players.forEach((p, i) => { if (atado(p, t)) return; if (p.z < p.cerca) p.cerca = corta(p.z); if (p.z <= -s.b) pasan.push(i); });
  for (const i of pasan.sort((i, j) => s.players[i].z - s.players[j].z)) { llega(s, i, t); if (s.hasta && llegaron(s) >= cupo(s)) return cierra(s, t, true); } // se llenaron los lugares
  if (s.hasta && (t >= s.hasta || s.players.every((p) => p.jefe || acabo(p)))) cierra(s, t); // `hasta` 0 = la práctica: nunca se acaba
}
/** Lo que ya pasó hace rato se olvida. */
function limpia(s, t) {
  if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
}
/** Lo de una persona, a su hora. */
function hace(s, m) {
  const p = s.players[m.i]; if (p.jefe) { if (m.f) { if (m.k) p.bala = m.k; dispara(s, m.i, m.f, m.t, m.q, Boolean(m.g), m.v, m.k); } else if (m.v) { const w = s.tiros.find((q) => q.id === m.w); if (w) w.v = m.v; } return; }
  if (m.d >= 0 && !acabo(p)) s.movio = true; if (m.d !== p.d) { if (!atado(p, m.t)) clava(s, p, m.t); p.d = m.d; } if (m.d >= 0 && !p.s && !atado(p, m.t)) p.f = m.d; if (m.g && puede(s, p, m.t)) barre(s, m.i, m.t, m.q);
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
  const k = p.jefe && s.disparo === 3 && [1, 2, 3].includes(data.k) ? data.k : 0;
  if (p.jefe && data.a) { const a = punto(s, data.a); if (!a) return false; if (k) p.bala = k; p.q = data.q; p.mira = { x: a[0], z: a[1] }; return true; }
  const f = p.jefe ? punto(s, data.f) : null, v = p.jefe && (f ? (k || tipo(s, seat)) === 2 : typeof data.w === "string" && data.w.startsWith(`${seat}.`)) && Array.isArray(data.v) && data.v.length <= MAX && data.v.every((i) => Number.isInteger(i) && s.players[i] && !s.players[i].jefe) ? [...new Set(data.v)] : null; if (p.jefe ? !f && !v : !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); if (s.phase !== "play") return false; const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 300) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, ...(f ? { f, ...(k ? { k } : {}), ...(v ? { v } : {}) } : v ? { w: data.w.slice(0, 20), v } : { d: data.d, ...(data.g === 1 ? { g: 1 } : {}) }) }); s.jugado = true; return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. `l` = hacia dónde apunta el Kizaru `i`. */
export function ligero(s, seat, data) { if (data?.a) { const { x, z } = miraDe(s, seat); return { l: [x, z], i: seat, ...(s.disparo === 3 ? { k: tipo(s, seat) } : {}) }; } const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; }

// ---------- Las fases: intro → play → fin → over ----------
export function wakeAt(s) { if (s.over) return null; return s.phase === "play" ? Math.min(s.foto, s.until + GRACIA) : s.until; }
function empieza(s, now) { s.phase = "play"; s.at = s.sale = now; s.ya = now; s.wait = 0; s.foto = now + LATIDO; s.cola = []; s.until = NUNCA; s.hasta = now + s.dura * 1000; for (const p of s.players) p.t = now; }
function acaba(s, now) {
  for (const p of s.players) { p.d = -1; p.s = null; } s.gana = mejores(s)[0] ?? s.jefe; s.tiros = []; s.cola = []; s.phase = "fin"; s.at = now; s.until = now + FIN;
}
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return empieza(s, now);
  if (s.phase === "play") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now >= s.until + GRACIA) { cuenta(s, s.until); acaba(s, now); } return; } s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => {
    for (const p of s.players) { for (const q of ["t", "g", "lis", "inm", "ult", "nt", "quieto", "paso", "muere"]) if (p[q]) p[q] += k; for (const o of [p.k, p.v, p.s]) if (o) for (const q of ["a", "c", "u"]) if (o[q]) o[q] += k; } for (const w of s.tiros) { w.a += k; w.at += k; } delete s.rastro;
    for (const h of s.hechos) h.t += k; for (const q of ["rec", "sale", "hasta", "corte", "quieta"]) if (s[q]) s[q] += k; s.at += k; s.until += k; s.ya += k; };
  if (s.phase !== "play") return corre(d); cuenta(s, pausedAt); const k = sube(d + SIGUE); s.cola = []; for (const p of s.players) { if (!atado(p, s.ya)) clava(s, p, Math.min(pausedAt, s.until)); p.d = -1; } corre(k); s.wait = s.ya; s.foto = s.wait + LATIDO;
}

/** Sin el azar ni por dónde iba cada quien. */
export const view = ({ rng, rastro, ...s }) => s;
/** Quién va mejor: más puntos; con los mismos (el primer lugar ya se desempató), quien llegó primero a ese número; sin puntos, quien llegó más cerca. */
export const orden = (a, b) => b.score - a.score || (a.score ? a.ult - b.ult : a.cerca - b.cerca);
export const mejores = (s) => s.players.map((_, i) => i).filter((i) => !s.players[i].jefe).sort((a, b) => orden(s.players[a], s.players[b]) || a - b);
/** Lugares: los que corrieron, por puntos. Kizaru siempre va al final y sin puntos: él no compite (sus aciertos van en `view`; si son dos, primero el que tuvo más). */
export function places(s) { if (!s.over) return null; const ks = [...jefes(s)].sort((a, b) => s.players[b].score - s.players[a].score || a - b); return [...mejores(s), ...ks].map((seat, i) => ({ seat, place: i + 1, score: ks.includes(seat) ? 0 : s.players[seat].score })); }
