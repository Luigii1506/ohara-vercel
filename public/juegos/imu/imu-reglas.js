// Reglas de «La luz de Imu» (dueño 2026-12-29), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// UNO contra los demás: Imu y de 2 a 8 que se esconden en la Sala del Trono Vacío. Imu lo es TODA la partida: el lugar con el color más chico (`options.lugares`).
//   · oscuro  se apaga la luz: los demás corren a esconderse. En un escondite chico cabe UNO; en uno grande, tres. Con el botón sacas a alguien y te quedas su lugar.
//             Imu no ve NADA: solo oye los empujones y los gritos.
//   · vio     (solo si alguien se quedó sin esconderse) «¡Te vi!»: salen volando.
//   · apunta  nadie se mueve. Imu pasea su luz y marca con tinta dónde va a caer. Escoge A CIEGAS: nada le dice quién está dónde (así lo quiso el dueño).
//   · cae     la luz del cielo borra esos escondites para siempre, con todo y quien estuviera adentro.
//   · luz     se prende todo: Imu ve dónde estaban los que se salvaron… y para la siguiente, ¿se quedaron ahí o se movieron?
//   · Con 4 o más vivos caen dos; con menos, una. El último juega la FINAL: tres escondites y una sola luz.
//   · Fantasmas: quien muere sigue jugando. Una vez por ronda le hace «¡Bu!» a un vivo y lo saca de su escondite; si a ese lo atrapan en esa ronda, el fantasma REVIVE
//     en su lugar (una vez por persona, uno por ronda y pocos por partida: `reviven`, para que no se haga eterno).
//   · GANA EL ÚLTIMO QUE QUEDE; si Imu borra a todos, gana Imu.
//
// Nadie manda su posición: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = el botón }; Imu manda { q, a: [x, z] } su luz, { q, m: escondite } marcar o
// desmarcar, { q, f: 1 } lanzar. `cuenta` es la MISMA en la sala y en cada teléfono (como en «La plaga de Queen»).
// SECRETO: `para(vista, lugar)` le quita a Imu, a quien mira y a OBS dónde está cada quien hasta que se prende la luz. La sala SIEMPRE manda la vista por ahí.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "imu", MIN = 3, MAX = 9;
export const RUMBOS = 32, VEL = 4.4, VEL_FANTASMA = 5.2, CUERPO = 0.36;
/** Empujar: hasta dónde llega enfrente y a los lados, qué tan lejos manda, cuánto vuela, cuánto queda mareado, cuánto después no lo pueden volver a empujar, cada cuánto se puede. */
export const ALCANCE = 1.75, PEGADO = 1.2, EMPUJE = 1.75, VUELO = 380, MAREO = 780, INMUNE = 1100, ENFRIA = 1600, QUIETO = 160;
/** Los últimos momentos de lo oscuro ya no se empuja ni se asusta: a quien sacas siempre le queda tiempo de buscar otro. */
export const SIN_EMPUJAR = 1500, SIN_BU = 2400, BU = 1.9;
/** La entrada: la Sala del Trono Vacío con el nombre · Imu se sienta en el trono · una jugada de muestra. */
export const TOMAS = { lugar: 2600, imu: 4000, muestra: 9300 }, INTRO = TOMAS.lugar + TOMAS.imu + TOMAS.muestra;
/** «¡Te vi!» · se prende la luz · y si alguien revivió, un momento más · el final. */
export const VIO = 3000, LUZ = 2700, REVIVE = 1300, FIN = 3600;
/** El ataque: la primera vez y la final se ven completas (la X de tinta, el cielo que se abre); luego más corto · entre una luz y otra · lo que tardan en volar. */
export const ABRE = [3500, 2300], CADA = 2000, VUELAN = 3100;
export const PASO = 50, GRACIA = 160, ATRAS = 420, LATIDO = 350, SIGUE = 2600;
const BORRA = 1800;
/** Cuántos fantasmas pueden revivir en toda la partida. */
export const reviven = (n) => (n >= 6 ? 2 : 1);
/** Cómo se van: lo escoge la sala para que todos vean lo mismo. Con la luz · en bola, si eran tres · a quien vieron afuera. */
export const MODOS = ["ceniza", "cohete", "papel", "quemado", "globo", "hoyo"], MODOS_VIO = ["mano", "pinball", "resorte"];

/** oscuro, apunta = segundos · dos, tres = con cuántos vivos (o más) caen dos y tres luces · final = escondites de la final. */
export const NIVEL = {
  1: { oscuro: 10, apunta: 12, dos: 4, tres: 8, final: 3 },
  2: { oscuro: 8.5, apunta: 11, dos: 4, tres: 6, final: 3 },
  3: { oscuro: 7.5, apunta: 10, dos: 3, tres: 6, final: 3 },
  4: { oscuro: 6.5, apunta: 9, dos: 3, tres: 5, final: 2 },
};
/** Los escondites: cuántos caben y qué tan anchos son. El dibujo es `v` (ver mundo.js). */
export const CHICO = { r: 0.6, cabe: 1, dibujos: 5 }, GRANDE = { r: 1.02, cabe: 3, dibujos: 3 };
/** Dónde puede haber uno (a qué parte de la mitad del salón). */
const PUESTOS = [[-0.7, -0.73], [0, -0.77], [0.7, -0.73], [-0.37, -0.26], [0.37, -0.26], [-0.72, 0.22], [0, 0.2], [0.72, 0.22], [-0.37, 0.7], [0.37, 0.7]];

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), corta = (n) => Math.round(n * 1000) / 1000, sube = (t) => Math.ceil(t / PASO) * PASO, tope = (v, m) => Math.max(-m, Math.min(m, v));
const revuelve = (s, l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la cámara. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
const vuelta = (a, b) => { const d = Math.abs(a - b) % RUMBOS; return Math.min(d, RUMBOS - d); };
/** Sigue vivo · ya es fantasma · empujado · no puede moverse. */
export const vivo = (p) => !p.jefe && p.out === null, fantasma = (p) => !p.jefe && p.out !== null, tirado = (p, t) => Boolean(p.k && t < p.k.u), atado = (p, t) => tirado(p, t) || t < p.quieto;
export const vivos = (s) => s.players.flatMap((p, i) => (vivo(p) ? [i] : []));
/** Los que quedan contando a quien va a revivir cuando se prenda la luz. */
const quedan = (s) => vivos(s).length + (s.vuelve ? 1 : 0);
export const sitio = (s, id) => s.sitios.find((h) => h.id === id) ?? null;
export const adentro = (s, id) => s.players.flatMap((p, i) => (vivo(p) && p.en === id ? [i] : []));
export const cabe = (s, h) => adentro(s, h.id).length < h.cabe;
/** La mitad del salón: a lo ancho y a lo hondo. Crece con cuántos se esconden. */
export const salon = (n) => { const k = Math.max(0, Math.min(1, (n - 1 - 3) / 5)); return { a: corta(4.3 + 0.75 * k), b: corta(5 + 0.95 * k) }; };
/** Dónde queda cada quien adentro de un escondite. */
export const asiento = (h, k) => (h.cabe === 1 ? { x: h.x, z: h.z } : { x: corta(h.x + [-0.54, 0.54, 0][k]), z: corta(h.z + [0.04, 0.04, -0.06][k]) });

/** Lo deja dentro del salón y fuera de los escondites (los fantasmas los atraviesan). */
function fuera(s, p, x, z) {
  if (vivo(p)) for (const h of s.sitios) { const dx = x - h.x, dz = z - h.z, l = Math.hypot(dx, dz), m = h.r + CUERPO; if (l < m) { const k = l > 0.001 ? m / l : 0; x = k ? h.x + dx * k : h.x; z = k ? h.z + dz * k : h.z + m; } }
  return { x: tope(x, s.a - 0.3), z: tope(z, s.b - 0.3) };
}
/** ¿Dónde está a esa hora? La misma cuenta para todos. Solo adelanta un poco desde lo último contado (`cuenta` lo va dejando al día cada `PASO`). */
export function donde(s, p, t) {
  if (p.k && t < p.k.u) { const u = Math.min(1, Math.max(0, (t - p.k.a) / VUELO)); return { x: p.k.x0 + (p.k.x1 - p.k.x0) * u, z: p.k.z0 + (p.k.z1 - p.k.z0) * u }; }
  if (t <= p.t || s.phase !== "oscuro" || p.d < 0 || (vivo(p) && p.en >= 0) || p.jefe || atado(p, p.t)) return { x: p.x, z: p.z };
  const h = hacia(p.d), m = ((vivo(p) ? VEL : VEL_FANTASMA) * Math.min(t - p.t, 120)) / 1000; return fuera(s, p, p.x + h.x * m, p.z + h.z * m);
}
function clava(s, p, t) { if (t <= p.t) return; const o = donde(s, p, t); p.x = o.x; p.z = o.z; p.t = t; }

const nuevo = () => ({ jefe: false, in: true, out: null, score: 0, x: 0, z: 0, t: 0, d: -1, f: 8, en: -1, lu: 0, de: -1, solto: false, sal: null, k: null, g: 0, w: null, quieto: 0, inm: 0, bu: 0, sus: null, rev: 0, orden: 0, modo: null, emp: 0, sustos: 0, borro: 0, q: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, col = options?.lugares, n = count - 1;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, ...salon(count), ronda: 0, final: false, jefe: 0, gana: null, wait: 0, foto: 0, ya: now, jugado: false, sitios: [], quemados: [], tiros: [], tope: 0, luz: { x: 0, z: 0 }, golpes: [], vistos: [], vuelve: null, cola: [], hechos: [], rng: seed >>> 0, sig: 1, cayeron: 0, bolsa: [], bolsaV: [], players: Array.from({ length: count }, nuevo) };
  if (Array.isArray(col) && col.length === count) s.jefe = col.reduce((m, c, i) => (c < col[m] ? i : m), 0); if (count) s.players[s.jefe].jefe = true;
  monta(s, Math.max(1, n)); const l = revuelve(s, s.players.flatMap((p, i) => (p.jefe ? [] : [i]))); // entran por la puerta, al frente
  l.forEach((i, k) => { const p = s.players[i], fila = Math.floor(k / 4), en = Math.min(4, l.length - fila * 4); Object.assign(p, { x: corta(((k % 4) - (en - 1) / 2) * 1.05), z: corta(s.b - 0.45 - fila * 0.8), f: 24, t: now }); }); return s;
}
const di = (s, h) => s.hechos.push(h);
/** Cuántas luces caen con esos vivos. */
export const luces = (level, n) => { const c = NIVEL[level]; return n >= c.tres ? 3 : n >= c.dos ? 2 : 1; };

// ---------- Los escondites ----------
/** Cuántos debe haber para esos vivos: al empezar, uno por persona; ya jugando, los que queden mientras alcancen. Siempre sobra lugar para uno más que los que se esconden. */
const minimo = (n) => (n >= 4 ? 4 : 3);
function monta(s, n) {
  const libre = () => { const l = PUESTOS.map(([x, z]) => ({ x: corta(x * s.a), z: corta(z * s.b) })).filter((q) => !s.sitios.some((h) => lejos(h, q) < 1.2)), limpio = l.filter((q) => !s.quemados.some((m) => lejos(m, q) < 1.2)), de = limpio.length ? limpio : l; return de[Math.floor(next(s) * de.length)]; };
  const pone = (g, q = libre()) => { const c = g ? GRANDE : CHICO, usados = s.sitios.filter((h) => (h.cabe > 1) === g).map((h) => h.v), l = Array.from({ length: c.dibujos }, (_, i) => i), otros = l.filter((v) => !usados.includes(v)), de = otros.length ? otros : l; s.sitios.push({ id: s.sig++, ...q, r: c.r, cabe: c.cabe, v: de[Math.floor(next(s) * de.length)], n: s.ronda }); s.quemados = s.quemados.filter((m) => lejos(m, q) > 1.2); };
  if (s.final) { s.sitios = []; s.quemados = []; const c = NIVEL[s.level].final, z = corta(-0.12 * s.b); for (let i = 0; i < c; i++) pone(false, { x: corta((i - (c - 1) / 2) * (c > 2 ? 2.7 : 3.2)), z: corta(z + (i % 2 ? -0.7 : 0.35)) }); return; }
  const grandes = () => s.sitios.filter((h) => h.cabe > 1).length, cupo = () => s.sitios.reduce((k, h) => k + h.cabe, 0), quiere = s.ronda ? minimo(n) : Math.max(minimo(n), Math.min(8, n)), cuantosG = Math.max(1, Math.round(quiere * 0.34));
  for (let j = 0; j < 12 && (s.sitios.length < quiere || cupo() < n + 1) && s.sitios.length < PUESTOS.length; j++) pone(grandes() < cuantosG);
}

// ---------- Lo que hace cada botón ----------
export const puede = (s, p, t) => s.phase === "oscuro" && vivo(p) && !atado(p, t) && t >= p.g + ENFRIA && t >= s.at + 500 && t < s.until - SIN_EMPUJAR;
export const puedeBu = (s, p, t) => s.phase === "oscuro" && fantasma(p) && !p.bu && !s.final && t >= p.g + 700 && t >= s.at + 900 && t < s.until - SIN_BU;
/** A quién empujaría: enfrente hasta donde llega, a los lados o atrás solo si está pegado; a quien está escondido, desde la orilla de su escondite. −1 = a nadie. */
export function alcance(s, seat, t) {
  const p = s.players[seat], o = donde(s, p, t), h = hacia(p.f); let who = -1, best = Infinity;
  s.players.forEach((q, i) => {
    if (i === seat || !vivo(q) || t < q.inm || tirado(q, t)) return; const a = donde(s, q, t), junto = q.en >= 0 && q.en === p.en, l = junto ? 0.5 : Math.max(0.05, lejos(a, o) - (q.en >= 0 ? sitio(s, q.en).r * 0.85 : 0)), d = lejos(a, o), frente = d > 0.01 ? ((a.x - o.x) * h.x + (a.z - o.z) * h.z) / d : 1;
    if (!junto && l > (frente > 0.3 ? ALCANCE - (p.en >= 0 ? 0 : 0.2) : PEGADO)) return; const k = l - 0.55 * frente - (q.en >= 0 ? 0.25 : 0); if (k < best) { best = k; who = i; }
  });
  return who;
}
/** A quién le haría «¡Bu!»: al vivo más cerca. */
export function presa(s, seat, t) { const o = donde(s, s.players[seat], t); let who = -1, best = BU; s.players.forEach((q, i) => { if (!vivo(q) || t < q.inm || tirado(q, t)) return; const l = lejos(donde(s, q, t), o) - (q.en >= 0 ? 0.35 : 0); if (l < best) { best = l; who = i; } }); return who; }
/** Sale volando (y si estaba escondido, se queda sin su lugar). */
function lanza(s, i, dx, dz, t, by, m = EMPUJE) {
  const p = s.players[i], o = donde(s, p, t), h = p.en >= 0 ? sitio(s, p.en) : null, de = h ? { x: h.x + dx * (h.r + CUERPO), z: h.z + dz * (h.r + CUERPO) } : o; let f = fuera(s, p, de.x + dx * m, de.z + dz * m);
  if (h) { p.sal = { id: h.id, u: t + MAREO + 700 }; p.en = -1; if (lejos(f, h) < h.r + CUERPO + 0.1) f = fuera(s, p, h.x - dx * (h.r + CUERPO + m), h.z - dz * (h.r + CUERPO + m)); } // contra la pared: sale para el otro lado
  p.k = { x0: corta(o.x), z0: corta(o.z), x1: corta(f.x), z1: corta(f.z), a: t, u: sube(t + MAREO), by }; p.x = p.k.x1; p.z = p.k.z1; p.t = p.k.u; p.inm = p.k.u + INMUNE;
}
function entra(s, i, h, t) { const p = s.players[i], ocupados = adentro(s, h.id).map((j) => s.players[j].lu); p.lu = [0, 1, 2].find((k) => !ocupados.includes(k)) ?? 0; p.en = h.id; const a = asiento(h, p.lu); p.x = a.x; p.z = a.z; p.t = Math.max(p.t, t); p.de = p.d; p.solto = p.d < 0; p.f = 8; di(s, { h: "entra", key: `e${i}.${t}`, i, t, id: h.id }); }
function sale(s, i, d, t) { const p = s.players[i], h = sitio(s, p.en), v = hacia(d); p.en = -1; p.sal = { id: h.id, u: t + 450 }; const f = fuera(s, p, h.x + v.x * (h.r + CUERPO + 0.12), h.z + v.z * (h.r + CUERPO + 0.12)); p.x = f.x; p.z = f.z; p.t = t; p.f = d; di(s, { h: "sale", key: `s${i}.${t}`, i, t, id: h.id }); }
function empuja(s, i, t, q) {
  const p = s.players[i], who = alcance(s, i, t); clava(s, p, t); p.g = t; p.quieto = sube(t + QUIETO); p.w = { a: t, v: who }; if (who < 0) return void di(s, { h: "aire", key: `g${i}.${q}`, i, t });
  const v = s.players[who], o = donde(s, v, t), suyo = v.en, junto = suyo >= 0 && suyo === p.en, h = hacia(p.f); let dx = o.x - p.x, dz = o.z - p.z; const l = Math.hypot(dx, dz);
  if (l < 0.05) { dx = h.x; dz = h.z; } else { dx = dx / l + h.x * (junto ? 0.25 : 0.7); dz = dz / l + h.z * (junto ? 0.25 : 0.7); const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; }
  if (p.en < 0) p.f = rumbo(dx, dz); p.emp += 1; lanza(s, who, dx, dz, t, i); const lugar = suyo >= 0 && p.en < 0 ? sitio(s, suyo) : null; if (lugar) entra(s, i, lugar, t); // se queda con el lugar
  di(s, { h: "empuja", key: `g${i}.${q}`, i, j: who, t, x: corta(o.x), z: corta(o.z), id: suyo, ...(lugar ? { roba: 1 } : {}) });
}
function asusta(s, i, t, q) {
  const p = s.players[i], who = presa(s, i, t); clava(s, p, t); p.g = t; if (who < 0) return void di(s, { h: "aire", key: `g${i}.${q}`, i, t }); const v = s.players[who], o = donde(s, v, t); let dx = o.x - p.x, dz = o.z - p.z; const l = Math.hypot(dx, dz); if (l < 0.05) { const h = hacia(p.f); dx = h.x; dz = h.z; } else { dx /= l; dz /= l; }
  p.bu = t; p.sustos += 1; v.sus = { i, t }; const suyo = v.en; lanza(s, who, dx, dz, t, i); di(s, { h: "bu", key: `b${i}.${q}`, i, j: who, t, x: corta(o.x), z: corta(o.z), id: suyo });
}

// ---------- La cuenta (solo mientras está oscuro) ----------
function pasa(s, t) {
  s.players.forEach((p, i) => {
    if (p.jefe) return; clava(s, p, t); if (p.k && t >= p.k.u) { p.k = null; const h = vivo(p) && p.en < 0 ? s.sitios.find((q) => lejos(q, p) < q.r + CUERPO + 0.16 && cabe(s, q) && !(p.sal?.id === q.id && t < p.sal.u)) : null; if (h) return entra(s, i, h, t); } // cayó junto a otro con lugar: adentro
    if (atado(p, t) || p.d < 0 || (vivo(p) && p.en >= 0)) return; p.f = p.d; if (!vivo(p)) return; const d = hacia(p.d); let mejor = null, best = Infinity;
    for (const h of s.sitios) { const l = lejos(h, p); if (l > h.r + CUERPO + 0.14 || (p.sal?.id === h.id && t < p.sal.u) || ((h.x - p.x) * d.x + (h.z - p.z) * d.z) / (l || 1) < 0.25 || !cabe(s, h)) continue; if (l - h.r < best) { best = l - h.r; mejor = h; } } if (mejor) entra(s, i, mejor, t);
  });
  if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
}
/** Lo de una persona, a su hora. */
function hace(s, m) {
  const p = s.players[m.i]; if (p.jefe) return; if (m.d !== p.d) clava(s, p, m.t);
  if (vivo(p) && p.en >= 0) { p.d = m.d; if (m.d < 0) p.solto = true; else if (!atado(p, m.t) && (p.solto || vuelta(m.d, p.de) > 6)) sale(s, m.i, m.d, m.t); } else { p.d = m.d; if (m.d >= 0 && !tirado(p, m.t)) p.f = m.d; }
  if (m.g && puede(s, p, m.t)) empuja(s, m.i, m.t, m.q); else if (m.g && puedeBu(s, p, m.t)) asusta(s, m.i, m.t, m.q);
}
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  while (s.phase === "oscuro" && s.ya < Math.min(hasta, s.until)) {
    const paso = (Math.floor(s.ya / PASO) + 1) * PASO, fin = Math.min(hasta, s.until), m = s.cola[0];
    if (m && m.t <= paso && m.t <= fin) { s.cola.shift(); s.ya = Math.max(s.ya, m.t === paso ? paso - 0.5 : m.t); if (m.t >= s.wait) hace(s, m); continue; } // a la misma hora, primero lo de la gente
    if (paso > fin) { s.ya = fin; break; } s.ya = paso; if (paso >= s.wait) pasa(s, paso);
  }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }

// ---------- Lo que manda cada teléfono ----------
/** Imu: pasear la luz, marcar y lanzar. */
function apunta(s, p, data, now) {
  if (s.phase !== "apunta") return false;
  if (Array.isArray(data.a)) { const [x, z] = data.a; if (!Number.isFinite(x) || !Number.isFinite(z)) return false; s.luz = { x: corta(tope(x, s.a + 0.4)), z: corta(tope(z, s.b + 0.4)) }; p.q = data.q; return true; }
  if (Number.isInteger(data.m)) { if (!sitio(s, data.m)) return false; p.q = data.q; s.jugado = true; if (s.tiros.includes(data.m)) s.tiros = s.tiros.filter((k) => k !== data.m); else { if (s.tiros.length >= s.tope) s.tiros = s.tiros.slice(1); s.tiros = [...s.tiros, data.m]; } return true; }
  if (data.f === 1 && s.tiros.length === s.tope && now >= s.at + 600) { p.q = data.q; lanzaLuz(s, now); return true; } return false;
}
/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.over || !Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000) return false; if (p.jefe) return apunta(s, p, data, now);
  if (s.phase !== "oscuro" || now < s.wait - 400 || now >= s.until + GRACIA || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 300) return false;
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, ...(data.g === 1 ? { g: 1 } : {}) }); s.jugado = true; return true;
}
/** Basta con decirles lo que hizo: cada teléfono lo cuenta igual que la sala. `l` = la luz de Imu, que ven todos. */
export function ligero(s, seat, data) {
  if (s.players[seat]?.jefe) return s.phase === "apunta" && Array.isArray(data.a) ? { l: [s.luz.x, s.luz.z] } : null; const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null;
}

// ---------- Las fases: intro → (oscuro → [vio] → apunta → cae → luz) × rondas → fin → over ----------
export function wakeAt(s) { if (s.over) return null; return s.phase === "oscuro" ? Math.min(s.foto, s.until + GRACIA) : s.until; }
const fase = (s, phase, now, dura) => { s.phase = phase; s.at = now; s.until = now + dura; };
function apaga(s, now) {
  const v = vivos(s); s.ronda += 1; s.final = v.length === 1; if (s.ronda > 1) monta(s, v.length); s.tiros = []; s.golpes = []; s.vistos = []; s.vuelve = null; s.hechos = []; s.cola = []; s.tope = luces(s.level, v.length); s.wait = 0; s.ya = now; s.foto = now + LATIDO; fase(s, "oscuro", now, (s.final ? 6.5 : NIVEL[s.level].oscuro) * 1000);
  s.players.forEach((p) => { Object.assign(p, { t: now, d: -1, k: null, g: 0, w: null, quieto: 0, inm: 0, bu: 0, sus: null, sal: null, solto: true }); if (!vivo(p)) return; if (p.en >= 0 && !sitio(s, p.en)) p.en = -1; if (s.final) { p.en = -1; p.x = 0; p.z = corta(s.b * 0.55); p.f = 24; } else if (p.en < 0) { const f = fuera(s, p, p.x, p.z); p.x = f.x; p.z = f.z; } });
}
/** Ya no está: guarda en qué lugar cayó y cómo se va. */
function elimina(s, i, modo) { const p = s.players[i]; p.out = s.ronda; p.orden = ++s.cayeron; p.modo = modo; p.d = -1; p.k = null; }
const saca = (s, bolsa, de) => { if (!s[bolsa].length) s[bolsa] = revuelve(s, [...de]); return s[bolsa].pop(); };
/** El que asustó a alguien que cayó en esta ronda regresa en su lugar: el del susto más reciente, y solo una vez por persona. */
function cambia(s) { if (s.vuelve || s.final || s.players.filter((p) => p.rev).length >= reviven(s.players.length)) return; const l = s.players.flatMap((p, j) => (p.out === s.ronda && p.sus && fantasma(s.players[p.sus.i]) && s.players[p.sus.i].out < s.ronda && !s.players[p.sus.i].rev ? [{ g: p.sus.i, j, t: p.sus.t }] : [])).sort((a, b) => b.t - a.t)[0]; if (l) s.vuelve = { i: l.g, por: l.j }; }
/** Se acabó el tiempo de esconderse. */
function prende(s, now) {
  cuenta(s, s.until); s.cola = []; const v = vivos(s); s.vistos = v.filter((i) => s.players[i].en < 0); for (const i of vivos(s)) { const p = s.players[i]; clava(s, p, s.ya); if (p.k) { p.k = null; } p.d = -1; }
  if (!s.vistos.length) return pideLuz(s, now); for (const i of s.vistos) elimina(s, i, saca(s, "bolsaV", MODOS_VIO)); s.players[s.jefe].borro += s.vistos.length; cambia(s); fase(s, "vio", now, VIO);
}
function pideLuz(s, now) { s.tope = Math.min(luces(s.level, vivos(s).length), s.sitios.length - 1); s.tiros = []; s.luz = { x: 0, z: corta(-s.b * 0.35) }; fase(s, "apunta", now, NIVEL[s.level].apunta * 1000); }
/** Cae la luz: se borran esos escondites con quien estuviera adentro. */
function lanzaLuz(s, now) {
  const quedan0 = s.sitios.filter((h) => !s.tiros.includes(h.id)).map((h) => h.id); while (s.tiros.length < s.tope && quedan0.length) s.tiros.push(quedan0.splice(Math.floor(next(s) * quedan0.length), 1)[0]);
  const abre = ABRE[s.ronda === 1 || s.final ? 0 : 1]; s.golpes = s.tiros.map((id, k) => { const m = adentro(s, id), h = sitio(s, id); for (const i of m) elimina(s, i, m.length === 3 ? "boliche" : saca(s, "bolsa", MODOS)); return { id, x: h.x, z: h.z, r: h.r, a: abre + k * CADA, m }; });
  s.players[s.jefe].borro += s.golpes.reduce((n, g) => n + g.m.length, 0); cambia(s); fase(s, "cae", now, abre + (s.golpes.length - 1) * CADA + VUELAN);
}
function amanece(s, now) {
  for (const g of s.golpes) { s.quemados.push({ x: g.x, z: g.z, r: g.r }); s.sitios = s.sitios.filter((h) => h.id !== g.id); } const n = quedan(s);
  if (s.vuelve) { const p = s.players[s.vuelve.i], m = s.players[s.vuelve.por]; Object.assign(p, { out: null, modo: null, orden: 0, rev: s.ronda, en: -1, x: m.x, z: m.z, f: 8, k: null }); const f = fuera(s, p, p.x, p.z); p.x = corta(f.x); p.z = corta(f.z); p.t = now; }
  for (const p of s.players) if (p.jefe || vivo(p)) p.score = s.ronda; if (!n || s.final) { s.gana = n ? vivos(s)[0] : s.jefe; return fase(s, "fin", now, FIN); } fase(s, "luz", now, LUZ + (s.vuelve ? REVIVE : 0));
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "oscuro") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now >= s.until + GRACIA) prende(s, now); return; }
  if (s.phase === "intro" || s.phase === "luz") return apaga(s, now); if (s.phase === "vio") return quedan(s) > 1 && vivos(s).length ? pideLuz(s, now) : amanece(s, now); // si ya solo queda uno, sigue la final
  if (s.phase === "apunta") return lanzaLuz(s, now); if (s.phase === "cae") return amanece(s, now); s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => { for (const p of s.players) { for (const q of ["t", "g", "quieto", "inm", "bu"]) if (p[q]) p[q] += k; if (p.k) { p.k.a += k; p.k.u += k; } if (p.w) p.w.a += k; if (p.sal) p.sal.u += k; if (p.sus) p.sus.t += k; } for (const h of s.hechos) h.t += k; s.at += k; s.until += k; s.ya += k; };
  if (s.phase !== "oscuro") return corre(d); cuenta(s, pausedAt); const k = sube(d + SIGUE); s.cola = []; for (const p of s.players) { if (!p.jefe) clava(s, p, Math.min(pausedAt, s.until)); p.d = -1; p.solto = true; } corre(k); s.wait = s.ya; s.foto = s.wait + LATIDO;
}

/** Sin el azar ni lo que viene. */
export const view = ({ rng, bolsa, bolsaV, sig, ...s }) => s;
/** ¿Ese lugar está a ciegas ahorita? Imu, quien solo mira y OBS, desde que se apaga la luz hasta que se vuelve a prender. */
export const ciego = (s, seat) => (seat < 0 || seat === s.jefe) && (s.phase === "oscuro" || s.phase === "vio" || s.phase === "apunta" || s.phase === "cae");
/** Lo que le toca ver a ese lugar. A ciegas: ni dónde está nadie, ni quién hizo qué; solo los ruidos (y a los que ya cayeron, que se ven volar). */
export function para(v, seat) {
  if (!ciego(v, seat)) return v; const RUIDO = { empuja: 1, bu: 1 };
  return { ...v, cola: [], hechos: v.hechos.flatMap((h) => (RUIDO[h.h] ? [{ h: h.h, key: `r${h.t}`, t: h.t }] : [])), players: v.players.map((p) => (p.jefe || (p.out === v.ronda && v.phase !== "oscuro") ? p : { ...nuevo(), in: p.in, out: p.out, score: p.score, rev: p.rev, orden: p.orden, modo: p.modo, q: p.q, oculto: true })) };
}
/** Un pedacito (`ligero`), ¿le llega a ese lugar? La luz de Imu, a todos; por dónde va la gente, a los que no están a ciegas. */
export const toca = (s, bit, seat) => Boolean(bit?.l) || !ciego(s, seat);
/** Lugares. Ganó quien se escondía: primero, Imu en segundo y los demás según cuánto duraron. Ganó Imu: Imu y luego los demás. Los que cayeron en la misma ronda: por la luz que les tocó. */
export function places(s) {
  if (!s.over) return null; const orden = s.players.map((p, seat) => ({ seat, score: p.score, k: seat === s.gana ? 1e6 : p.jefe ? 1e5 : p.out === null ? 1e4 : p.orden })).sort((a, b) => b.k - a.k || a.seat - b.seat); return orden.map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
