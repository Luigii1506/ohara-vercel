// Reglas de «Las manos de Buggy» (dueño 2026-12-30), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es la mecánica de Boomerang Fu: avientas tu mano con los cuchillos y regresa sola a ti; mientras anda fuera estás indefenso. De 2 a 8, todos contra todos, en la carpa de Buggy.
//   · Se camina y hay DOS botones. Aventar = la mano sale hacia donde ves (avisa antes: el brazo atrás y su raya en el piso), se para en la punta y regresa a donde estés TÚ. Corta de ida y
//     de regreso. Cuchillazo = corto, de frente: corta a quien tengas pegado y, si viene una mano, la desvía.
//   · Sin mano los dos botones se apagan. Ese es el riesgo de aventar.
//   · La mano desviada cae lejos y regresa caminando despacito; pasando encima la recoges antes. Nadie más la puede agarrar.
//   · Un corte y te desarmas: miras hasta la siguiente ronda. Si tu mano ya iba volando, todavía cuenta. Si dos se dan el cuchillazo casi a la vez, se cortan los dos.
//   · Cada corte es 1 punto. Gana el primero que junte `meta` (5, 7 o 10), y se acaba en ese instante: el marcador de la pantalla ES el resultado. Esconderse no da nada.
//   · Los barriles son de bulto y tapan: se rompen de un corte y la mano se regresa.
//   · Si la ronda se alarga, se apagan las luces: el reflector se encoge y más de 3 s en lo oscuro te saca (sin puntos para nadie).
//   · Sacrificio: los dos que vuelan regresan en la ronda siguiente.
//
// Nadie manda su posición ni a quién cortó su mano: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = cuchillazo · 2 = aventar, v: a quién le dio el cuchillazo en su pantalla,
// a: hacia dónde avienta (0–255) }. La sala lo forma en `cola` y espera `GRACIA` antes de contarlo; `cuenta` es la MISMA en la sala y en cada teléfono, por pasitos de `PASO` ms.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "buggy", MIN = 2, MAX = 8, REGRESAN = true;
export const RUMBOS = 32, GIROS = 256, VEL = 4.4, METAS = [5, 7, 10], META = 7;
/** Lo que mide una persona y un barril (del centro a la orilla), y qué tan cerca te corta una mano que vuela. */
export const CUERPO = 0.42, BARRIL = 0.52, ROCE = 0.7;
/** La mano: cuánto se para en la punta, qué tan rápido empieza y acaba regresando, de qué tan cerca la recoges, y desviada: cuánto vuela, qué tan lejos, cuánto espera y qué tan rápido camina. */
export const PUNTA = 200, SALE = 5, ACELERA = 23, TOPE_VEL = 19, RECOGE = 0.62, LEVANTA = 0.95, VUELA = 520, LEJOS = [3.2, 4.6], APARTE = 3.4, DUERME = 900, GATEA = 1.5;
/** El cuchillazo: hasta dónde llega enfrente y a los lados, qué es «enfrente», cuánto sigue vivo por si alguien se cruza, cuánto sirve para desviar, cada cuánto se puede y cuánto te detiene. */
export const ALCANCE = 1.75, PEGADO = 1.15, FRENTE = 0.15, ACTIVO = 150, DESVIA = 270, ZONA = 1.7, ENFRIA = 750, AMAGO = 120;
/** Si en TU pantalla le diste, cuenta aunque aquí ya vaya un poco más lejos; dos cuchillazos casi a la vez cuentan los dos. */
export const TOLERA = 0.7, CHOQUE = 160;
/** Qué tanto mueves a quien está parado al caminar contra él (0–1). */
export const CEDE = 0.35;
/** Las luces: en cuánto se encoge el reflector, hasta cuánto y cuánto aguantas en lo oscuro. */
export const ENCOGE = 13_000, CHIQUITO = 2, OSCURO = 3000;
/** La entrada: la carpa con el nombre · Buggy · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2600, buggy: 3600, muestra: 8200 }, INTRO = TOMAS.lugar + TOMAS.buggy + TOMAS.muestra;
/** Antes de cada ronda (3, 2, 1) · al acabar la ronda · al acabar la partida · después de una pausa. */
export const LISTA = 2400, FIN = 2900, FINAL = 3800, SIGUE = 2600, COLA = 700, RONDAS = 60;
/** Cada cuánto se cuenta (ms), cuánto espera la sala, hasta cuánto atrás acepta y cada cuánto manda todo el estado. */
export const PASO = 25, GRACIA = 160, ATRAS = 420, LATIDO = 350;
const BORRA = 2200;

/** avisa = ms que se ve venir antes de salir · ida = lo que tarda en llegar a la punta · largo = hasta dónde llega · apaga = a los cuántos ms se apagan las luces · r = la pista con 2 y con 8. */
export const NIVEL = {
  1: { avisa: 320, ida: 750, largo: 5.8, apaga: 30_000, r: [5.6, 8.0] },
  2: { avisa: 250, ida: 650, largo: 5.8, apaga: 25_000, r: [5.6, 8.0] },
  3: { avisa: 215, ida: 595, largo: 6.1, apaga: 21_000, r: [5.4, 7.8] },
  4: { avisa: 175, ida: 540, largo: 6.4, apaga: 17_000, r: [5.2, 7.6] },
};

const TAU = Math.PI * 2, corta = (n) => Math.round(n * 1000) / 1000;
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Un número 0–1 que da lo mismo en la sala y en los teléfonos (para dónde cae la mano desviada). */
const dado = (a, b) => { let t = (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(b + 1, 0xc2b2ae35)) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la cámara. */
export const hacia = (d) => { const a = (d / RUMBOS) * TAU; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / TAU) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
/** Lo mismo, más fino: hacia dónde se avienta la mano. */
export const apunte = (a) => { const q = (a / GIROS) * TAU; return { x: Math.cos(q), z: Math.sin(q) }; };
export const giro = (x, z) => ((Math.round((Math.atan2(z, x) / TAU) * GIROS) % GIROS) + GIROS) % GIROS;
/** ¿Sigue en la ronda? */
export const vivo = (p) => p.in && p.out === null;
/** ¿Tiene su mano (y puede usar los botones)? */
export const armado = (p) => vivo(p) && !p.m;
export const tamano = (level, n) => { const [a, b] = NIVEL[level].r; return corta(a + ((b - a) * (Math.min(8, Math.max(2, n)) - 2)) / 6); };
export const quedan = (s) => s.players.filter(vivo).length;

const nuevo = () => ({ in: true, out: null, vuelve: false, score: 0, ms: 0, x: 0, z: 0, vx: 0, vz: 0, d: -1, f: 24, g: 0, w: null, m: null, por: -1, quieto: 0, fue: 0, q: 0, tiros: 0, desvios: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, meta = METAS.includes(options?.meta) ? options.meta : META;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, meta, r: tamano(level, count), ronda: 0, wait: 0, latido: 0, ya: now, tocado: false, gana: -1, orden: [], barriles: [], cola: [], hechos: [], sal: 0, sig: 0, rng: seed >>> 0, players: Array.from({ length: count }, nuevo) };
  s.sal = Math.floor(next(s) * 2 ** 31); coloca(s); return s;
}
/** Todos en rueda, igual de lejos entre sí, viendo al centro; en cada ronda, otro orden y otros barriles. */
function coloca(s) {
  const n = s.players.length, l = s.players.map((_, i) => i), g = next(s) * TAU; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  l.forEach((i, k) => { const a = g + (k / n) * TAU, q = s.r * 0.78; Object.assign(s.players[i], { x: corta(Math.cos(a) * q), z: corta(Math.sin(a) * q), vx: 0, vz: 0, d: -1, f: rumbo(-Math.cos(a), -Math.sin(a)), g: 0, w: null, m: null, por: -1, quieto: 0, fue: 0, out: null }); });
  // Los barriles van parejos: entre los lugares de salida y uno cerca del centro. A nadie le tapan más que a otro.
  const k = n === 2 ? 4 : n >= 6 && n % 2 === 0 ? n / 2 : n, lejosC = s.r * (0.42 + next(s) * 0.12); s.barriles = Array.from({ length: k }, (_, i) => { const a = g + ((i + 0.5) / k) * TAU + (k === n / 2 ? Math.PI / n : 0); return { id: ++s.sig, x: corta(Math.cos(a) * lejosC), z: corta(Math.sin(a) * lejosC), roto: 0 }; });
  s.cola = []; s.hechos = []; s.orden = [];
}
const di = (s, h) => s.hechos.push(h);

// ---------- El suelo y las luces ----------
/** Hasta dónde llega la luz a esa hora (`s.r` = está todo prendido). */
export function luz(s, t) { if (s.phase !== "play") return s.r + 1; const e = t - s.at - NIVEL[s.level].apaga; return e <= 0 ? s.r + 1 : s.r - (s.r - CHIQUITO) * Math.min(1, e / ENCOGE); }
export const apagado = (s, t) => s.phase === "play" && t >= s.at + NIVEL[s.level].apaga;
const enPie = (s) => s.barriles.filter((b) => !b.roto);
/** Lo deja dentro de la pista y fuera de los barriles. */
function firme(s, x, z) {
  for (const b of s.barriles) { if (b.roto) continue; const dx = x - b.x, dz = z - b.z, l = Math.hypot(dx, dz), m = BARRIL + CUERPO; if (l < m) { const k = l > 0.001 ? m / l : 0; x = k ? b.x + dx * k : b.x + m; z = k ? b.z + dz * k : b.z; } }
  const l = Math.hypot(x, z), m = s.r - CUERPO; if (l > m) { x = (x * m) / l; z = (z * m) / l; } return { x, z };
}
/** ¿Dónde está a esa hora? La misma cuenta para todos (solo adelanta lo que falta del pasito). */
export function donde(s, p, t) { if (s.phase !== "play" || p.out !== null || t <= s.ya) return { x: p.x, z: p.z }; const m = Math.min(PASO * 3, t - s.ya); return { x: p.x + p.vx * m, z: p.z + p.vz * m }; }

// ---------- La mano ----------
// p.m = { a: cuándo apretó, s: cuándo sale, f: hacia dónde (0–255), x0, z0: de dónde salió, l: hasta dónde llega, e: "avisa" | "ida" | "punta" | "vuelta" | "cae" | "piso", t: desde cuándo está en eso,
//         x, z: dónde va, vx, vz, n: cuál tiro es, k: a cuántos cortó }
/** Lo que ha avanzado de ida: sale fuerte y va frenando (como en el original). */
const avance = (c, l, ms) => { const u = Math.min(1, ms / c.ida); return Math.min(l, c.largo * (1 - (1 - u) ** 2)); };
/** Cuándo llega a donde se va a parar (antes, si la carpa le queda cerca). */
const llegada = (c, l) => c.ida * (1 - Math.sqrt(Math.max(0, 1 - l / c.largo)));
/** Hasta dónde llega desde ahí sin salirse de la carpa. */
function tramo(s, x, z, h) { const b = x * h.x + z * h.z, c = x * x + z * z - (s.r + 0.35) ** 2; return corta(Math.max(0.6, Math.min(NIVEL[s.level].largo, -b + Math.sqrt(Math.max(0, b * b - c))))); }
/** Dónde está la mano a esa hora. */
export function mano(s, p, t) {
  const m = p.m; if (!m) return null; const c = NIVEL[s.level], h = apunte(m.f);
  if (m.e === "avisa") return { x: m.x0, z: m.z0 }; if (m.e === "ida") { const q = avance(c, m.l, Math.max(0, Math.min(t, s.ya + PASO * 3) - m.s)); return { x: m.x0 + h.x * q, z: m.z0 + h.z * q }; }
  if (m.e === "cae") { const u = Math.min(1, Math.max(0, (t - m.t) / VUELA)); return { x: m.x1 + (m.x - m.x1) * u, z: m.z1 + (m.z - m.z1) * u }; }
  const q = Math.min(PASO * 3, Math.max(0, t - s.ya)); return { x: m.x + (m.vx || 0) * q, z: m.z + (m.vz || 0) * q };
}
/** ¿Corta ahorita? */
export const filosa = (m) => Boolean(m && (m.e === "ida" || m.e === "punta" || m.e === "vuelta"));
/** ¿Hay un barril en medio? */
function tapa(s, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-6; for (const o of s.barriles) { if (o.roto) continue; const u = Math.max(0, Math.min(1, ((o.x - a.x) * dx + (o.z - a.z) * dz) / l2)); if (Math.hypot(a.x + dx * u - o.x, a.z + dz * u - o.z) < BARRIL * 0.8) return o; } return null;
}
function rompe(s, b, t, i) { b.roto = t; di(s, { h: "barril", key: `b${b.id}`, i, t, x: b.x, z: b.z }); }
function avienta(s, i, t, a) {
  const p = s.players[i], c = NIVEL[s.level]; if (!armado(p) || t < p.g + AMAGO) return; p.tiros += 1; const o = donde(s, p, t), h = apunte(a); p.f = rumbo(h.x, h.z); p.g = t; p.w = null; p.quieto = Math.max(p.quieto, t + c.avisa);
  p.m = { a: t, s: t + c.avisa, f: a, x0: corta(o.x), z0: corta(o.z), l: tramo(s, o.x, o.z, h), e: "avisa", t, x: corta(o.x), z: corta(o.z), vx: 0, vz: 0, n: p.tiros, k: 0 }; di(s, { h: "avisa", key: `m${i}.${s.ronda}.${p.tiros}`, i, t });
}
/** Se la desviaron: cae lejos, para el otro lado de quien la desvió, y nunca junto a su dueño (si no, desviarla no serviría de nada). */
function desvia(s, i, j, t) { // `i` = quien la desvió · `j` = de quién es
  const m = s.players[j].m, p = s.players[i], y = mano(s, s.players[j], t), n = m.n + i * 31 + j * 977 + s.ronda * 7919; let a = Math.atan2(y.z - p.z, y.x - p.x) + (dado(s.sal, n) - 0.5) * 1.7; const l = LEJOS[0] + (LEJOS[1] - LEJOS[0]) * dado(s.sal, n + 1); const w = donde(s, s.players[j], t); let o = null, mejor = -1;
  for (let k = 0; k < 13; k++) { const b = a + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35, x = p.x + Math.cos(b) * l, z = p.z + Math.sin(b) * l, d = Math.min(APARTE, Math.hypot(x - w.x, z - w.z)); if (Math.hypot(x, z) < s.r - 0.5 && d > mejor + 0.01) { o = { x, z }; mejor = d; if (d >= APARTE) break; } } o ??= firme(s, p.x + Math.cos(a) * l, p.z + Math.sin(a) * l); o = firme(s, o.x, o.z); p.desvios += 1;
  s.latido = Math.min(s.latido, t); Object.assign(m, { e: "cae", t, x1: corta(y.x), z1: corta(y.z), x: corta(o.x), z: corta(o.z), vx: 0, vz: 0 }); di(s, { h: "desvia", key: `d${j}.${s.ronda}.${m.n}`, i, j, t, x: corta(y.x), z: corta(y.z) });
}

// ---------- Cortar ----------
/** Lo acaban de cortar hace nada: su cuchillazo, que ya venía, también cuenta. */
const alaVez = (p, t) => p.in && p.out !== null && t - p.out <= CHOQUE && !p.m && p.g < p.out;
export const puede = (p, t) => armado(p) && t >= p.g + (p.w ? ENFRIA : AMAGO);
/** A quién le daría el cuchillazo: enfrente hasta donde llega; a los lados y atrás, solo si está pegado. Los barriles tapan. `v` = a quién le dio en la pantalla de quien lo tiró. −1 = a nadie. */
export function alcance(s, seat, t, v = -1, f = s.players[seat].f) {
  const p = s.players[seat], o = donde(s, p, t), h = hacia(f); let who = -1, best = Infinity;
  s.players.forEach((q, i) => {
    if (i === seat || !vivo(q)) return; const at = donde(s, q, t), l = lejos(at, o), frente = l > 0.01 ? ((at.x - o.x) * h.x + (at.z - o.z) * h.z) / l : 1;
    if (l > (frente > FRENTE ? ALCANCE : PEGADO) + (i === v ? TOLERA : 0) || tapa(s, o, at)) return; const k = l - 0.5 * frente - (i === v ? 9 : 0); if (k < best) { best = k; who = i; }
  });
  return who;
}
/** Lo mismo, si lo tira viendo hacia `d`: es lo que manda el teléfono (`v`). */
export const apunta = (s, seat, t, d) => alcance(s, seat, t, -1, d >= 0 ? d : s.players[seat].f);
function cuchillazo(s, i, t, q, v) {
  const p = s.players[i], cruza = alaVez(p, t); if (!cruza && !puede(p, t)) return; const who = alcance(s, i, t, v), o = donde(s, p, t); p.g = t; if (!cruza) p.quieto = Math.max(p.quieto, t + AMAGO);
  if (who >= 0) { const e = donde(s, s.players[who], t); if (lejos(e, o) > 0.05) p.f = rumbo(e.x - o.x, e.z - o.z); } p.w = { a: t, q, v: who }; di(s, { h: "tajo", key: `g${i}.${q}`, i, t }); if (who >= 0) return muere(s, i, who, t, "tajo");
  const h = hacia(p.f); for (const b of enPie(s)) { const l = lejos(b, o), k = ((b.x - o.x) * h.x + (b.z - o.z) * h.z) / (l || 1); if (l < ALCANCE + 0.25 && k > 0.45) { rompe(s, b, t, i); break; } }
}
/** Se desarma. `i` = quién lo cortó (−1 = la oscuridad). */
function muere(s, i, j, t, como) {
  const p = s.players[j]; if (!vivo(p) || s.gana >= 0) return; const o = donde(s, p, t); Object.assign(p, { x: corta(o.x), z: corta(o.z), vx: 0, vz: 0, d: -1, out: t, por: i, ms: p.ms + (t - s.at) }); if (p.m?.e === "avisa") p.m = null; s.orden.push(j); s.latido = Math.min(s.latido, t);
  if (i >= 0) { const c = s.players[i]; c.score += 1; if (como === "mano" && c.m) c.m.k += 1; } di(s, { h: "corte", key: `c${j}.${s.ronda}.${t}`, i, j, t, como, x: p.x, z: p.z, n: quedan(s), ...(como === "mano" && s.players[i].m?.k > 1 ? { k: s.players[i].m.k } : {}) });
  if (i >= 0 && s.players[i].score >= s.meta && s.gana < 0 && !s.practica) { s.gana = i; s.until = t; }
}

// ---------- La cuenta ----------
/** Qué tan cerca pasó una mano que se mueve de alguien que también se mueve, y en qué momento del pasito (0–1). */
function roza(m0, m1, a0, a1) { const x = m0.x - a0.x, z = m0.z - a0.z, dx = m1.x - m0.x - (a1.x - a0.x), dz = m1.z - m0.z - (a1.z - a0.z), l = dx * dx + dz * dz, u = l > 1e-9 ? Math.max(0, Math.min(1, -(x * dx + z * dz) / l)) : 0; return { d: Math.hypot(x + dx * u, z + dz * u), u }; }
/** Un pasito: caminan, vuelan las manos, y a ver a quién cortan. */
function pasa(s, t) {
  const c = NIVEL[s.level], dt = PASO / 1000, live = s.players.filter(vivo), antes = s.players.map((p) => ({ x: p.x, z: p.z }));
  for (const p of live) if (p.d >= 0 && t > p.quieto) { const h = hacia(p.d); p.f = p.d; p.x += h.x * VEL * dt; p.z += h.z * VEL * dt; }
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { // los cuerpos chocan
    const a = live[i], b = live[j]; let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz); if (l >= CUERPO * 2) continue; if (l < 0.001) { dx = 1; dz = 0; } else { dx /= l; dz /= l; }
    const wa = a.d >= 0 ? 1 : CEDE, wb = b.d >= 0 ? 1 : CEDE, sep = Math.min(CUERPO * 2 - l, 0.2), ka = (sep * wa) / (wa + wb); a.x -= dx * ka; a.z -= dz * ka; b.x += dx * (sep - ka); b.z += dz * (sep - ka);
  }
  s.players.forEach((p, i) => { if (!vivo(p)) return; const f = firme(s, p.x, p.z); p.x = corta(f.x); p.z = corta(f.z); p.vx = (p.x - antes[i].x) / PASO; p.vz = (p.z - antes[i].z) / PASO; });
  const cortes = [];
  s.players.forEach((p, i) => {
    const m = p.m; if (!m) return; if (m.e === "avisa") { if (t < m.s) return; m.e = "ida"; m.t = m.s; di(s, { h: "sale", key: `s${i}.${s.ronda}.${m.n}`, i, t: m.s, x: m.x0, z: m.z0 }); }
    const m0 = { x: m.x, z: m.z }, h = apunte(m.f), dueno = { x: p.x, z: p.z };
    if (m.e === "ida") {
      const q = avance(c, m.l, t - m.s); m.x = m.x0 + h.x * q; m.z = m.z0 + h.z * q; const b = tapa(s, m0, m);
      if (b) { rompe(s, b, t, i); m.x = b.x - h.x * 0.3; m.z = b.z - h.z * 0.3; m.e = "punta"; m.t = t - PUNTA + 60; } else if (t - m.s >= llegada(c, m.l)) { m.e = "punta"; m.t = t; }
    } else if (m.e === "punta") { if (t - m.t >= PUNTA) { m.e = "vuelta"; m.t = t; } }
    else if (m.e === "vuelta") {
      const l = lejos(m, dueno) || 1, v = Math.min(TOPE_VEL, SALE + (ACELERA * (t - m.t)) / 1000) * dt, k = Math.min(1, v / l); m.x += (dueno.x - m.x) * k; m.z += (dueno.z - m.z) * k; for (const b of enPie(s)) if (lejos(b, m) < BARRIL + 0.12) rompe(s, b, t, i);
      if (lejos(m, dueno) <= RECOGE) { if (p.out !== null) { Object.assign(m, { e: "piso", t, vx: 0, vz: 0 }); return; } p.m = null; p.g = t - AMAGO; p.w = null; di(s, { h: "atrapa", key: `r${i}.${s.ronda}.${m.n}`, i, t }); }
    } else if (m.e === "cae") { if (t - m.t >= VUELA) { m.e = "piso"; m.t = t; di(s, { h: "piso", key: `p${i}.${s.ronda}.${m.n}`, i, t, x: m.x, z: m.z }); } return; }
    else { // en el piso: regresa caminando; pasando encima se recoge
      if (p.out !== null) return; if (lejos(m, dueno) <= LEVANTA) { p.m = null; p.g = t - AMAGO; p.w = null; di(s, { h: "recoge", key: `r${i}.${s.ronda}.${m.n}`, i, t }); return; }
      if (t - m.t > DUERME) { const l = lejos(m, dueno), k = (GATEA * dt) / l; m.vx = ((dueno.x - m.x) * k) / PASO; m.vz = ((dueno.z - m.z) * k) / PASO; m.x = corta(m.x + (dueno.x - m.x) * k); m.z = corta(m.z + (dueno.z - m.z) * k); } return;
    }
    m.x = corta(m.x); m.z = corta(m.z); m.vx = (m.x - m0.x) / PASO; m.vz = (m.z - m0.z) / PASO;
    s.players.forEach((o, j) => { // ¿alguien la desvía? ¿a quién corta?
      if (j === i || !vivo(o)) return; const e = { x: o.x, z: o.z }, w = o.w; if (w && t - w.a <= DESVIA && !o.m) { const l = lejos(m, e), g = hacia(o.f), k = l > 0.01 ? ((m.x - e.x) * g.x + (m.z - e.z) * g.z) / l : 1; if (l < (k > -0.1 ? ZONA : PEGADO)) { cortes.push({ u: -1, i, j, d: true }); return; } }
      const q = roza(m0, m, antes[j], e); if (q.d < ROCE) cortes.push({ u: q.u, i, j });
    });
  });
  // En orden: primero los desvíos y luego quien cortó antes. A la misma hora exacta, un volado que sale igual en todas las pantallas.
  cortes.sort((a, b) => a.u - b.u || dado(s.sal, a.i + a.j * 9 + t) - dado(s.sal, b.i + b.j * 9 + t)); for (const k of cortes) { if (s.gana >= 0) break; if (!s.players[k.i].m || !filosa(s.players[k.i].m)) continue; if (k.d) { if (vivo(s.players[k.j])) desvia(s, k.j, k.i, t); } else muere(s, k.i, k.j, t, "mano"); }
  if (s.gana < 0) s.players.forEach((p, i) => { const w = p.w; if (!w || w.v >= 0 || t > w.a + ACTIVO || !armado(p)) return; const who = alcance(s, i, t); if (who >= 0) { w.v = who; muere(s, i, who, t, "tajo"); } }); // el cuchillazo sigue vivo un ratito: si alguien se cruza, le da
  if (s.gana < 0 && apagado(s, t)) { const l = luz(s, t), fuera = []; s.players.forEach((p, i) => { if (!vivo(p)) return; if (Math.hypot(p.x, p.z) > l) { p.fue += PASO; if (p.fue >= OSCURO) fuera.push(i); } else p.fue = Math.max(0, p.fue - PASO * 2); }); for (const i of fuera) muere(s, -1, i, t, "luz"); }
  if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
  if (s.practica) return void s.players.forEach((p) => { if (p.out !== null && t - p.out > 2200 && !p.m) { Object.assign(p, firme(s, -p.x * 0.8, -p.z * 0.8), { out: null, por: -1, fue: 0, g: 0, w: null, quieto: 0 }); } else if (p.out !== null && p.m?.e === "piso") p.m = null; });
  if (s.gana >= 0) return;
  if (quedan(s) < 2) { const vuela = s.players.some((p) => filosa(p.m)); s.solo ??= t; if (quedan(s) === 0 || !vuela || t - s.solo > 2500) s.until = Math.min(s.until, Math.max(t, s.solo + COLA)); } // una mano que ya iba volando todavía le puede dar al que queda
}
/** Lo de una persona, a su hora. */
function hace(s, m) {
  const p = s.players[m.i]; if (!vivo(p)) { if (m.g === 1 && alaVez(p, m.t)) cuchillazo(s, m.i, m.t, m.q, m.v); return; }
  s.tocado = true; p.d = m.d; if (m.d >= 0 && m.t >= p.quieto) p.f = m.d; if (m.g === 1) { if (m.d >= 0 && puede(p, m.t)) p.f = m.d; cuchillazo(s, m.i, m.t, m.q, m.v); } if (m.g === 2) avienta(s, m.i, m.t, m.a ?? Math.round((p.f / RUMBOS) * GIROS));
}
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  while (s.phase === "play" && s.ya < Math.min(hasta, s.until)) {
    const paso = (Math.floor(s.ya / PASO) + 1) * PASO; if (paso > hasta) break;
    while (s.cola.length && s.cola[0].t <= paso) { const m = s.cola.shift(); if (m.t >= s.wait && s.gana < 0) hace(s, m); } s.ya = paso; if (paso >= s.wait && s.gana < 0) pasa(s, paso);
  }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }
/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || !p.in || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); if (!vivo(p) && !(data.g === 1 && alaVez(p, Number(data.t) || now))) return false;
  const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 300) return false;
  const g = data.g === 1 || data.g === 2 ? data.g : 0, a = Number.isInteger(data.a) && data.a >= 0 && data.a < GIROS; p.q = data.q;
  forma(s, { i: seat, q: data.q, t, d: data.d, ...(g ? { g } : {}), ...(g === 1 && Number.isInteger(data.v) && s.players[data.v] ? { v: data.v } : {}), ...(g === 2 && a ? { a: data.a } : {}) }); return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

/** Una ayudita al aventar con el dedo: si apuntas casi a alguien (o a donde va a estar cuando llegue la mano), va derechito ahí. No escoge por ti: solo quita lo chueco del dedo. */
export function punteria(s, seat, t, d) {
  const p = s.players[seat], c = NIVEL[s.level], h = hacia(d >= 0 ? d : p.f), o = donde(s, p, t); let a = giro(h.x, h.z), best = 0.24;
  s.players.forEach((q, i) => {
    if (i === seat || !vivo(q)) return; const e = donde(s, q, t); for (const lleva of [0, 1]) {
      let x = e.x, z = e.z; if (lleva && q.d < 0) continue; if (lleva) { const v = hacia(q.d); for (let k = 0; k < 3; k++) { const l = Math.min(c.largo * 0.98, Math.hypot(x - o.x, z - o.z)), ms = c.avisa + llegada(c, l); x = e.x + v.x * VEL * ms / 1000; z = e.z + v.z * VEL * ms / 1000; } }
      const dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz); if (l < 0.3 || l > c.largo + 0.9) continue; const b = Math.acos(Math.max(-1, Math.min(1, (dx * h.x + dz * h.z) / l))) * (lleva ? 0.9 : 1); if (b < best) { best = b; a = giro(dx, dz); }
    }
  });
  return a;
}

// ---------- Las fases: intro → (lista → play → fin) × las que hagan falta → over ----------
export function wakeAt(s) { if (s.over) return null; return s.phase === "play" ? Math.min(s.latido, s.until + GRACIA) : s.until; } // a hora fija: con todos corriendo no se puede posponer
function lista(s, now) { s.ronda += 1; for (const p of s.players) { p.in = true; p.vuelve = false; } coloca(s); delete s.solo; s.phase = "lista"; s.at = now; s.until = now + LISTA; }
/** Quienes van en primer lugar. */
export const primeros = (s) => { const top = Math.max(...s.players.map((p) => p.score)); return s.players.flatMap((p, i) => (p.score === top ? [i] : [])); };
function acaba(s) { for (const p of s.players) { p.vuelve = false; p.in = true; } s.phase = "over"; s.over = true; }
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return lista(s, now);
  if (s.phase === "lista") { s.phase = "play"; s.at = s.ya = Math.ceil(now / PASO) * PASO; s.wait = 0; s.tocado = false; s.until = now + 600_000; s.latido = now + LATIDO; return; }
  if (s.phase === "play") {
    s.latido = now + LATIDO; cuenta(s, now - GRACIA); if (now < s.until + GRACIA) return; cuenta(s, s.until + PASO); for (const p of s.players) { if (vivo(p)) p.ms += Math.max(0, s.until - s.at); p.d = -1; p.vx = p.vz = 0; }
    if (!s.tocado) s.dormidos = true; /* una ronda completa sin que nadie toque nada: todos se fueron */ s.para = Math.max(s.ya, s.until); s.phase = "fin"; s.at = now; s.until = now + (s.gana >= 0 ? FINAL : FIN); s.cola = []; return;
  }
  // Nadie llegó y ya van muchas rondas (o todos se fueron): gana quien lleve más
  if (s.gana < 0 && (s.dormidos || s.ronda >= RONDAS)) s.gana = s.players.some((p) => p.score) ? orden(s)[0].seat : -1; if (s.gana >= 0 || s.dormidos) { acaba(s); s.at = s.until = now; return; } lista(s, now);
}
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; return; }
  cuenta(s, pausedAt); const k = Math.ceil((d + SIGUE) / PASO) * PASO; s.cola = [];
  for (const p of s.players) { p.d = -1; p.vx = p.vz = 0; for (const q of ["g", "quieto"]) if (p[q]) p[q] += k; if (p.out !== null) p.out += k; if (p.w) p.w.a += k; if (p.m) for (const q of ["a", "s", "t"]) p.m[q] += k; if (!p.in) p.m = null; }
  for (const h of s.hechos) h.t += k; for (const b of s.barriles) if (b.roto) b.roto += k; if (s.solo) s.solo += k; s.at += k; s.until += k; s.ya += k; s.wait = s.ya; s.latido = s.wait + LATIDO;
}
/** Si después de un sacrificio queda uno solo, la ronda se acaba; los que volaron regresan en la que sigue. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, sig, ...s }) => ({ ...s, ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** Más cortes, nada más; con los mismos, quien aguantó más tiempo de pie en toda la partida. */
const orden = (s) => s.players.map((p, seat) => ({ p, seat })).sort((a, b) => (b.seat === s.gana) - (a.seat === s.gana) || b.p.score - a.p.score || b.p.ms - a.p.ms || a.seat - b.seat);
export function places(s) { if (!s.over) return null; return orden(s).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.p.score })); }
