// Reglas de «La carta enterrada» (dueño 2026-12-27), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Hasta 4 en una isla. En algún lugar de la arena hay una carta enterrada: escarbas (cada hoyo son DOS paladas; el que quedó a medias lo puede
// acabar cualquiera) y la banderita dice qué tan cerca estuvo (Frío, Tibio, Caliente, ¡Ardiendo!). Las banderas las ven TODOS. O le das un palazo a
// un rival y lo mandas volando.
//   · Quien le atina destapa el cofre y empieza la batalla (dueño 2026-12-27: «que no sea tan fácil cogerla… una batalla campal»): cada quien
//     llena SU barra a paladas y quien la llena se la lleva. La barra NUNCA baja sola ni con un palazo (solo te tumba): solo una bomba te quita un
//     pedazo. SIN límite de tiempo, ni buscando ni en la pelea (dueño 2026-12-27).
//   · Bombas de Buggy: asoman en la arena con la mecha prendida (las ven todos). Escarbas junto a una y es tuya (una a la vez); al aventarla cae en
//     el cofre si está a tu alcance (si no, en el rival más cercano) y deja mareados a todos los de su círculo, también a ti. Siguen saliendo.
//   · También hay carne enterrada (corres más). Nunca junto a la carta.
//   · Si tardan, Robin les enseña la zona con un círculo, luego otro más chico y al final casi el lugar exacto: así siempre se acaba.
//   · Si nadie toca nada en `QUIETOS` (todos se fueron), esa carta se cierra para que la mesa no se quede colgada.
//   · Se juegan `cartas` cartas (1–3). Gana quien junte más; empate en primer lugar = una carta más, solo ellos (máx. 2 veces).
// Nadie manda su posición: el teléfono manda hacia dónde camina y a qué hora, y la sala y todos los teléfonos sacan la MISMA cuenta (`donde`).
//   { q: número, t: hora, d: rumbo 0–31 o −1 (parado), e: 1 = una palada, g: 1 = un palazo, b: 1 = avienta su bomba }
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md). `ligero` = lo que solo es caminar no manda todo el estado.
export const KEY = "carta", MIN = 2, MAX = 4;
export const RUMBOS = 32, VEL = 3.9, CARNE = 6500, RAPIDO = 0.38; // unidades por segundo; con carne, 38 % más
/** De qué tan lejos se escarba; de qué tan lejos se le puede dar al cofre; qué tan separados van los hoyos (menos que `atina`: ningún hoyo puede tapar
 *  la carta); a qué distancia de donde apuntas se acaba un hoyo a medias. */
export const ADELANTE = 0.72, ALCANCE_COFRE = 1.5, SEPARA = 0.7, MEDIO = 0.72;
/** El cofre es sólido: nadie se para a menos de esto de su centro (le das la vuelta). */
export const SOLIDO = 0.9;
/** Palazo: hasta dónde llega enfrente (lo que mide la pala más el cuerpo) y a los lados o atrás, qué tan lejos manda, cuánto vuela, cuánto queda mareado, cuánto después no le pueden volver a pegar, cada cuánto se puede. */
export const ALCANCE = 1.65, ATRAS_PEGA = 1.1, EMPUJE = 2.9, VUELO = 480, MAREO = 1250, AGUA = 2300, INMUNE = 1300, ENFRIA = 1100, AMAGO = 240;
/** Lo que dura una palada al cofre (o al recoger una bomba); a quien no la encontró, cuánto le dura el impulso para llegar. */
export const SACA = 520, IMPULSO = 3500;
/** Bomba: de qué tan lejos se recoge, hasta dónde se avienta, cuánto tarda en estallar, su círculo (el dibujado; en la pura orilla, `ORILLA`, perdona), qué tan lejos manda y cuánto marea. */
export const AGARRA = 1.15, TIRO = 7, MECHA = 1050, BOOM = 2.5, ORILLA = 0.12, SOPLA = 2.5, ATURDE = 2100;
export const INTRO = 5600, LISTOS = 3200, GANA = 5200, EMPATE = 4400, SIGUE = 2600;
/** Sin límite de tiempo: una hora que nunca llega. */
export const NUNCA = 1e15, QUIETOS = 90_000;
const ATRAS = 260, HEATS = 2;

/** r = la isla · atina = así de cerca ya es la carta (tu hoyo toca el cofre) · bandas = ¡Ardiendo!, Caliente, Tibio (más lejos = Frío) · pala = ms de
 *  cada palada (un hoyo son dos) · cofre = paladas para llenar la barra · quita = lo que te baja una bomba (de 100) · zona = a los cuántos segundos
 *  enseña Robin cada círculo · se = las banderas se borran · bomba = cuántas asoman. */
export const NIVEL = {
  1: { r: 9.6, atina: 0.95, bandas: [1.8, 3.2, 5.2], pala: 480, cofre: 12, quita: 20, zona: [30, 48, 66], se: 0, carne: 5, bomba: 4 },
  2: { r: 11.4, atina: 0.88, bandas: [1.6, 2.7, 4.2], pala: 540, cofre: 15, quita: 22, zona: [40, 62, 84], se: 0, carne: 7, bomba: 5 },
  3: { r: 12.4, atina: 0.84, bandas: [1.45, 2.3, 3.4], pala: 570, cofre: 18, quita: 24, zona: [46, 68, 92], se: 8000, carne: 7, bomba: 5 },
  4: { r: 13.4, atina: 0.82, bandas: [1.3, 1.95, 2.8], pala: 600, cofre: 20, quita: 26, zona: [54, 76, 104], se: 3500, carne: 6, bomba: 6 },
};
/** Los círculos de Robin (parte de la isla) y cada cuánto sale otra bomba: buscando y en plena batalla. */
const ZONA = [0.42, 0.24, 0.1], OTRA = 9000, OTRA_PELEA = 3800;
/** Qué salió en un hoyo: 0 Frío · 1 Tibio · 2 Caliente · 3 ¡Ardiendo! · 4 la carta · 5 carne · −1 = su bandera ya se borró. */
export const HOYO = { frio: 0, tibio: 1, caliente: 2, arde: 3, carta: 4, carne: 5 };

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), corta = (n) => Math.round(n * 1000) / 1000;
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la cámara. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;

/** ¿Dónde está a esa hora? La misma cuenta para todos. `f` = el cofre (si ya salió): no se atraviesa. */
export function donde(p, t, r, f = null) {
  if (p.k && t < p.k.u) { const u = Math.min(1, Math.max(0, (t - p.k.a) / VUELO)); return { x: p.k.x0 + (p.k.x1 - p.k.x0) * u, z: p.k.z0 + (p.k.z1 - p.k.z0) * u }; }
  if (p.d < 0 || t <= p.t) return { x: p.x, z: p.z };
  const m = (VEL * (t - p.t + RAPIDO * Math.max(0, Math.min(t, p.c) - p.t))) / 1000, h = hacia(p.d), { x, z } = f ? rodea(p, h, m, f) : { x: p.x + h.x * m, z: p.z + h.z * m }, l = Math.hypot(x, z);
  return l > r ? { x: (x * r) / l, z: (z * r) / l } : { x, z };
}
/** Camina `m` hacia `h`; si se topa con el cofre se resbala por la orilla hasta librarlo (si va derechito al centro, ahí se queda). */
function rodea(p, h, m, f) {
  const dx = p.x - f.x, dz = p.z - f.z, va = dx * h.x + dz * h.z, n = dz * h.x - dx * h.z, lado = n < 0 ? -1 : 1, recto = { x: p.x + h.x * m, z: p.z + h.z * m };
  if (va >= 0 || Math.abs(n) >= SOLIDO) return recto; const m0 = Math.max(0, -va - Math.sqrt(SOLIDO * SOLIDO - n * n)); if (m <= m0) return recto;
  const a0 = Math.asin(Math.abs(n) / SOLIDO), k = Math.tan(a0 / 2), sale = k > 1e-4 ? SOLIDO * Math.log(1 / k) : Infinity, falta = m - m0, a = falta >= sale ? Math.PI / 2 : 2 * Math.atan(k * Math.exp(falta / SOLIDO)), mas = Math.max(0, falta - sale);
  return { x: f.x - h.x * Math.cos(a) * SOLIDO - h.z * Math.sin(a) * SOLIDO * lado + h.x * mas, z: f.z - h.z * Math.cos(a) * SOLIDO + h.x * Math.sin(a) * SOLIDO * lado + h.z * mas };
}
/** Si quedó encima del cofre, lo hace a un lado. */
function aparta(q, f, d) { const x = q.x - f.x, z = q.z - f.z, l = Math.hypot(x, z); if (l >= SOLIDO) return q; const h = l < 0.05 ? hacia((d + RUMBOS / 2) % RUMBOS) : { x: x / l, z: z / l }; return { x: corta(f.x + h.x * SOLIDO), z: corta(f.z + h.z * SOLIDO) }; }
/** Qué tan llena trae su barra (0–100). */
export const lleva = (p) => p.co;
/** Dónde caería su palada: el cofre si lo tiene cerca; una bomba que asoma (si no trae); el hoyo a medias al que apunta; si no, enfrente (tantito más
 *  allá si ahí ya hay hoyo).
 *  null = ahí no se puede. En plena batalla ya nadie hace hoyos. */
export function blanco(s, p, at) {
  if (s.f && lejos(s.f, at) <= ALCANCE_COFRE) return { x: s.f.x, z: s.f.z, cofre: true };
  if (!p.b) { let b = null, l = AGARRA; for (const q of s.cosas) { const d = lejos(q, at); if (d <= l) { l = d; b = q; } } if (b) return { x: b.x, z: b.z, bomba: true }; }
  if (s.f) return null; const h = hacia(p.f), apunta = { x: at.x + h.x * ADELANTE, z: at.z + h.z * ADELANTE }; let medio = null, cerca = MEDIO;
  for (const q of s.medios) { const d = lejos(q, apunta); if (d <= cerca) { cerca = d; medio = q; } } if (medio) return { x: medio.x, z: medio.z, medio: true };
  for (const k of [ADELANTE, ADELANTE + 0.35, ADELANTE - 0.35]) { const q = { x: at.x + h.x * k, z: at.z + h.z * k }, l = Math.hypot(q.x, q.z), m = s.r + 0.15; if (l > m) { q.x *= m / l; q.z *= m / l; } if (![...s.hoyos, ...s.cosas, ...s.medios].some((o) => lejos(o, q) < SEPARA)) return q; }
  return null;
}

const nuevo = () => ({ in: true, out: null, lvl: 0, n: 0, pal: 0, gol: 0, hoy: 0, q: 0, x: 0, z: 0, t: 0, d: -1, f: 24, c: 0, co: 0, b: 0, l: 0, e: null, k: null, g: 0, w: null, inm: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, cartas = [1, 2, 3].includes(options?.cartas) ? options.cartas : 3;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, cartas, carta: 1, heat: 0, r: NIVEL[level].r, wait: 0, rng: seed >>> 0, m: null, oc: [], f: null, zona: null, hoyos: [], medios: [], cosas: [], tiros: [], prox: 0, solos: NUNCA, g: null, players: Array.from({ length: count }, nuevo) };
  entierra(s); return s;
}
/** Reparte a la gente en círculo y entierra la carta (y las sorpresas) lejos de donde empiezan. */
function entierra(s) {
  const c = NIVEL[s.level], live = s.players.filter(vivo);
  live.forEach((p, i) => { const a = Math.PI / 2 + ((i + 0.5) / live.length) * Math.PI * 2, x = Math.cos(a) * s.r * 0.6, z = Math.sin(a) * s.r * 0.6; Object.assign(p, { x: corta(x), z: corta(z), t: 0, d: -1, f: rumbo(-x, -z), c: 0, co: 0, b: 0, l: 0, e: null, k: null, g: 0, w: null, inm: 0 }); });
  const punto = (m) => { const a = next(s) * Math.PI * 2, l = Math.sqrt(next(s)) * m; return { x: corta(Math.cos(a) * l), z: corta(Math.sin(a) * l) }; };
  for (let k = 0; k < 60; k++) { s.m = punto(s.r - 1.6); if (live.every((p) => lejos(p, s.m) > s.r * 0.42)) break; }
  s.oc = []; s.hoyos = []; s.medios = []; s.cosas = []; s.tiros = []; s.f = null; s.zona = null; s.g = null;
  for (let i = 0; i < c.carne; i++) for (let j = 0; j < 40; j++) { const q = punto(s.r - 0.4); if (lejos(q, s.m) > 2 && s.oc.every((o) => lejos(o, q) > 1.7)) { s.oc.push({ ...q, k: 5 }); break; } }
  for (let i = 0; i < c.bomba; i++) asoma(s, s.at);
}

/** Sale otra bomba: lejos de la gente y, en la batalla, a unos pasos del cofre (hay que dejarlo para ir por ella). */
function asoma(s, at) {
  const live = s.players.filter(vivo);
  for (let j = 0; j < 40; j++) {
    const a = next(s) * Math.PI * 2, l = s.f ? 4.2 + next(s) * 3 : Math.sqrt(next(s)) * (s.r - 0.8), q = { x: corta((s.f?.x ?? 0) + Math.cos(a) * l), z: corta((s.f?.z ?? 0) + Math.sin(a) * l), at };
    if (Math.hypot(q.x, q.z) <= s.r - 0.6 && lejos(q, s.m) > 1.7 && live.every((p) => lejos(donde(p, at, s.r, s.f), q) > 1.6) && ![...s.hoyos, ...s.medios, ...s.cosas].some((o) => lejos(o, q) < 1.3)) { s.cosas.push(q); return; }
  }
}

const zonaAt = (s) => { const n = s.zona?.n ?? 0, sec = NIVEL[s.level].zona[n]; return s.f || sec === undefined ? Infinity : s.at + sec * 1000; };
export function wakeAt(s) {
  if (s.over) return null;
  if (s.phase !== "play") return s.until;
  return Math.min(s.until, s.practica ? Infinity : s.solos, s.prox, zonaAt(s), ...s.tiros.map((b) => b.u), ...s.players.map((p) => (vivo(p) && p.e ? p.e.u : Infinity)));
}

/** Cambia de rumbo. Si está ocupado (palada, mareo), camina para allá en cuanto se desocupe. */
export function camina(s, p, d, t) {
  if (d === p.d) return; if (t > p.t) { const o = donde(p, t, s.r, s.f); p.x = o.x; p.z = o.z; p.t = t; }
  p.d = d; if (d >= 0 && !p.e) p.f = d;
}
/** Una palada. Solo la empieza: lo que salga se sabe cuando la termina. */
export function escarba(s, p, t) {
  if (t < p.t && !(p.e && (p.e.m || p.e.u - t < 350))) return false;
  if (p.e) { p.otra = true; return true; } // llegó antes de acabar la anterior (o picó dos veces seguidas): sigue de corrido
  const o = donde(p, t, s.r, s.f), b = blanco(s, p, o); if (!b) return false;
  p.x = o.x; p.z = o.z; p.t = t + (b.cofre || b.bomba ? SACA : NIVEL[s.level].pala); p.e = { x: b.x, z: b.z, a: t, u: p.t, c: Boolean(b.cofre), b: Boolean(b.bomba), m: !b.cofre && !b.bomba && !b.medio }; if (b.cofre || lejos(b, o) > 0.05) p.f = rumbo(b.x - o.x, b.z - o.z); return true;
}
export const puedePegar = (p, t) => t >= p.g + ENFRIA && (t >= p.t || Boolean(p.e));
/** A quién le daría: hasta donde llega la pala enfrente, y a los lados o atrás solo si está pegado (de preferencia, el de enfrente). −1 = a nadie. */
export function alcance(s, seat, t) {
  const p = s.players[seat], o = donde(p, t, s.r, s.f), h = hacia(p.f); let who = -1, best = Infinity;
  s.players.forEach((q, i) => {
    if (i === seat || !vivo(q) || t < q.inm) return;
    const [a, b] = [donde(q, t, s.r, s.f), donde(q, t - 140, s.r, s.f)], at = lejos(a, o) < lejos(b, o) ? a : b, l = lejos(at, o), frente = l > 0.01 ? ((at.x - o.x) * h.x + (at.z - o.z) * h.z) / l : 1; // el rival se ve tantito atrás en su pantalla
    if (l > (frente > 0.4 ? ALCANCE : ATRAS_PEGA)) return; const k = l - 0.5 * frente; if (k < best) { best = k; who = i; }
  });
  return who;
}
function lanza(s, p, dx, dz, t, by, bomba = false) {
  const o = donde(p, t, s.r, s.f), x1 = o.x + dx * (bomba ? SOPLA : EMPUJE), z1 = o.z + dz * (bomba ? SOPLA : EMPUJE), l = Math.hypot(x1, z1), agua = l > s.r + 0.5, m = agua ? (s.r + 2.1) / l : 1;
  if (bomba) p.co = Math.max(0, p.co - NIVEL[s.level].quita); // solo las bombas quitan barra
  p.e = null; p.otra = false; p.k = { x0: corta(o.x), z0: corta(o.z), x1: corta(x1 * m), z1: corta(z1 * m), a: t, u: t + (agua ? AGUA : bomba ? ATURDE : MAREO), agua, by, bomba };
  const b = agua ? (s.r - 0.5) / l : Math.min(1, s.r / l); p.x = corta(x1 * b); p.z = corta(z1 * b); if (s.f) { const q = aparta(p, s.f, p.f); p.x = q.x; p.z = q.z; if (!agua) { p.k.x1 = q.x; p.k.z1 = q.z; } } p.t = p.k.u; p.inm = p.k.u + INMUNE;
}
function pega(s, seat, t) {
  const p = s.players[seat]; if (!puedePegar(p, t)) return false;
  const o = donde(p, t, s.r, s.f), who = alcance(s, seat, t); p.x = o.x; p.z = o.z; p.e = null; p.otra = false; p.g = t; p.t = t + AMAGO; p.w = { a: t, v: who };
  if (who >= 0) { const q = donde(s.players[who], t, s.r, s.f); let dx = q.x - o.x, dz = q.z - o.z; const l = Math.hypot(dx, dz); if (l < 0.05) ({ x: dx, z: dz } = hacia(p.f)); else { dx /= l; dz /= l; } p.f = rumbo(dx, dz); p.gol += 1; lanza(s, s.players[who], dx, dz, t, seat); }
  return true;
}

export const puedeTirar = (p, t) => p.b > 0 && (t >= p.t || Boolean(p.e));
/** Dónde caería su bomba: en el cofre si alcanza; si no, en el rival más cercano; si no hay nadie, enfrente. */
export function mira(s, seat, t) {
  const p = s.players[seat], o = donde(p, t, s.r, s.f); if (s.f && lejos(s.f, o) <= TIRO) return { x: s.f.x, z: s.f.z };
  let q = null, l = TIRO; s.players.forEach((r, i) => { if (i === seat || !vivo(r)) return; const a = donde(r, t, s.r, s.f), d = lejos(a, o); if (d <= l) { l = d; q = a; } }); if (q) return { x: corta(q.x), z: corta(q.z) };
  const h = hacia(p.f), x = o.x + h.x * 4.5, z = o.z + h.z * 4.5, m = Math.min(1, s.r / Math.hypot(x, z)); return { x: corta(x * m), z: corta(z * m) };
}
export function avienta(s, seat, t) {
  const p = s.players[seat]; if (!puedeTirar(p, t)) return false;
  const o = donde(p, t, s.r, s.f), q = mira(s, seat, t); p.x = o.x; p.z = o.z; p.e = null; p.otra = false; p.b = 0; p.l = t; p.t = t + AMAGO; if (lejos(q, o) > 0.05) p.f = rumbo(q.x - o.x, q.z - o.z);
  s.tiros.push({ x0: corta(o.x), z0: corta(o.z), x: q.x, z: q.z, a: t, u: t + MECHA, by: seat }); return true;
}
/** ¡Pum! Vuelan todos los que estén en su círculo, también quien la aventó. */
function estalla(s, b) {
  for (const [i, q] of s.players.entries()) {
    if (!vivo(q) || (q.k && b.u < q.k.u) || b.u < q.inm) continue; const o = donde(q, b.u, s.r, s.f), l = lejos(o, b); if (l > BOOM - ORILLA) continue;
    const h = l < 0.05 ? hacia(q.f) : { x: (o.x - b.x) / l, z: (o.z - b.z) / l }; lanza(s, q, h.x, h.z, b.u, b.by, true); if (i !== b.by) s.players[b.by].gol += 1;
  }
}

/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || !vivo(p) || now < s.wait - 400) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  for (let i = 0; i < 20 && s.phase === "play" && wakeAt(s) <= now; i++) advance(s, now); if (s.phase !== "play") return false;
  const t = Math.round(Math.max(s.wait, s.at, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); p.q = data.q; s.solos = now + QUIETOS;
  camina(s, p, data.d, t); if (data.e === 1) escarba(s, p, t); if (data.g === 1) pega(s, seat, t); if (data.b === 1) avienta(s, seat, t); return true;
}
/** Solo caminó: basta con decirles a todos eso (la sala manda este pedacito en vez de todo). */
export const ligero = (s, seat, data) => (data.e === 1 || data.g === 1 || data.b === 1 || !s.players[seat] ? null : { i: seat, p: s.players[seat] });

/** Terminó una palada: ¿qué salió? */
function sale(s, i) {
  const p = s.players[i], e = p.e, t = e.u, c = NIVEL[s.level]; p.e = null;
  if (e.c && s.f) { p.co = Math.min(100, p.co + 100 / c.cofre); p.pal += 1; if (p.co > 99.9) return gana(s, i, t); }
  else if (e.b) { const n = s.cosas.findIndex((q) => q.x === e.x && q.z === e.z); if (n >= 0 && !p.b) { s.cosas.splice(n, 1); p.b = 1; } } // si alguien se la ganó, ni modo
  else if (!s.f && e.m && !s.medios.some((q) => lejos(q, e) < 0.5)) s.medios.push({ x: corta(e.x), z: corta(e.z), by: i, at: t }); // la primera: queda a medias
  else if (!s.f && !s.hoyos.some((q) => lejos(q, e) < 0.4)) { // la segunda: ¡hoyo! (si alguien lo acabó antes, ni modo)
    s.medios = s.medios.filter((q) => lejos(q, e) > 0.5); const l = lejos(e, s.m), o = s.oc.findIndex((q) => lejos(q, e) < 0.8); p.hoy += 1; let k;
    if (l <= c.atina) { k = 4; const f = { x: s.m.x, z: s.m.z, by: i, at: t };
      for (const q of s.players) if (vivo(q)) { if (q !== p && t > q.t) { const at = donde(q, t, s.r); q.x = at.x; q.z = at.z; q.t = t; } if (q !== p) q.c = Math.max(q.c, t + IMPULSO); if (q.e && lejos(q.e, s.m) < 1.2) q.e = { ...q.e, x: s.m.x, z: s.m.z, c: true, b: false, m: false }; q.co = 0; Object.assign(q, aparta(q, f, q.f)); } // el cofre sale y hace a un lado a quien esté encima
      s.f = f; p.co = 100 / c.cofre; p.pal += 1; s.prox = t + 1500; s.zona = null; s.medios = []; s.cosas = s.cosas.filter((q) => lejos(q, s.f) > 2); }
    else if (o >= 0) k = s.oc.splice(o, 1)[0].k; else k = l < c.bandas[0] ? 3 : l < c.bandas[1] ? 2 : l < c.bandas[2] ? 1 : 0;
    s.hoyos.push({ x: corta(k === 4 ? s.m.x : e.x), z: corta(k === 4 ? s.m.z : e.z), k, by: i, at: t });
    if (k === 5) p.c = t + CARNE;
  }
  if (p.otra && !p.k) { p.otra = false; escarba(s, p, t); } p.otra = false;
}
function gana(s, i, t) { // i = −1: todos se fueron y nadie la sacó
  if (i >= 0) { s.players[i].n += 1; if (s.heat) s.players[i].lvl += 1; }
  s.phase = "gana"; s.g = { by: i, at: t, x: s.m.x, z: s.m.z }; s.tiros = []; s.at = t; s.until = t + GANA;
  for (const p of s.players) { const o = donde(p, t, s.r, s.f); if (!p.k || t >= p.k.u) { p.x = o.x; p.z = o.z; p.t = t; } p.d = -1; p.e = null; Object.assign(p, aparta(p, s.m, p.f)); }
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "play") {
    const w = wakeAt(s); if (w > now) return; const i = s.players.findIndex((p) => vivo(p) && p.e && p.e.u === w); if (i >= 0) return sale(s, i);
    const n0 = s.tiros.findIndex((b) => b.u === w); if (n0 >= 0) return estalla(s, s.tiros.splice(n0, 1)[0]);
    if (w === s.solos && !s.practica) { let best = -1; s.players.forEach((p, k) => { if (vivo(p) && p.co > (s.players[best]?.co ?? 0)) best = k; }); return gana(s, best, w); } // nadie toca nada desde hace rato: se la queda la barra más llena
    if (w === s.prox) { s.prox = w + (s.f ? OTRA_PELEA : OTRA); if (s.cosas.length < NIVEL[s.level].bomba) asoma(s, w); return; }
    const n = s.zona?.n ?? 0, r = corta(s.r * ZONA[n]), a = next(s) * Math.PI * 2, l = next(s) * r * 0.62; s.zona = { x: corta(s.m.x + Math.cos(a) * l), z: corta(s.m.z + Math.sin(a) * l), r, n: n + 1, at: w }; return;
  }
  if (s.phase === "gana") {
    const live = s.players.filter(vivo);
    if (s.heat ? s.g.by < 0 && s.heat < HEATS : s.carta < s.cartas) { if (s.heat) s.heat += 1; else s.carta += 1; s.phase = s.heat ? "empate" : "listos"; s.at = now; s.until = now + (s.heat ? EMPATE : LISTOS); return entierra(s); }
    const best = Math.max(...live.map((p) => p.n)), tied = live.filter((p) => p.n === best);
    if (!s.heat && tied.length > 1 && (best > 0 || s.players.some((p) => p.hoy))) { for (const p of s.players) if (!tied.includes(p)) p.in = false; for (const p of tied) p.lvl += 1; s.heat = 1; s.phase = "empate"; s.at = now; s.until = now + EMPATE; return entierra(s); }
    s.phase = "over"; s.over = true; s.at = s.until = now; return;
  }
  s.phase = "play"; s.at = now; s.wait = 0; s.until = NUNCA; s.solos = now + QUIETOS; s.prox = now + OTRA; for (const p of s.players) p.t = now; // intro · listos · empate
}

/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return;
  const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; if (s.g) s.g.at += d; for (const p of s.players) if (p.k) { p.k.a += d; p.k.u += d; } return; }
  const k = d + SIGUE; s.wait = now + SIGUE;
  for (const p of s.players) {
    const o = donde(p, pausedAt, s.r, s.f); if (pausedAt > p.t) { p.x = o.x; p.z = o.z; p.t = pausedAt; } p.d = -1; p.t += k; p.c += k; p.g += k; p.l += k; p.inm += k;
    for (const x of [p.e, p.k]) if (x) { x.a += k; x.u += k; } if (p.w) p.w.a += k;
  }
  s.at += k; s.solos += k; s.prox += k; for (const h of [...s.hoyos, ...s.medios, ...s.cosas]) h.at += k; for (const b of s.tiros) { b.a += k; b.u += k; } if (s.f) s.f.at += k; if (s.zona) s.zona.at += k;
}

/** Sin el azar, sin dónde está la carta ni lo que hay enterrado. Las banderas que ya se borraron no dicen qué decían. */
export function view({ rng, m, oc, prox, solos, ...s }) {
  const se = NIVEL[s.level].se, last = Math.max(s.at, ...s.hoyos.map((h) => h.at));
  return { ...s, hoyos: se ? s.hoyos.map((h) => (h.k < 4 && last - h.at > se + 1500 ? { ...h, k: -1 } : h)) : s.hoyos };
}
/** Lugares: más cartas; luego quien ganó el desempate, más paladas al cofre, más palazos, más hoyos. `score` = cartas. */
export function places(s) {
  if (!s.over) return null;
  const rank = s.players.map((p, seat) => ({ seat, k: [p.lvl, p.n, p.pal, p.gol, p.hoy], score: p.n }));
  rank.sort((a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return b.k[i] - a.k[i]; return a.seat - b.seat; });
  return rank.map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score }));
}
