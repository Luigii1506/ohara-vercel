// Reglas de «La carta enterrada» (dueño 2026-12-27), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Hasta 4 en una isla. En algún lugar de la arena hay una carta enterrada: escarbas y la banderita dice qué tan cerca estuvo (Frío, Tibio,
// Caliente, ¡Ardiendo!). Las banderas las ven TODOS. O le das un palazo a un rival y lo mandas volando.
//   · Quien le atina destapa el cofre: ahí todos corren. Cada quien le da sus paladas (`cofre`) y la primera persona que complete las suyas se la lleva.
//   · En la arena también hay carne (corres más) y bombas de Buggy (sales volando). Nunca junto a la carta.
//   · Si tardan, Robin les enseña la zona con un círculo, y luego otro más chico: siempre se acaba.
//   · Se juegan `cartas` cartas (1–3). Gana quien junte más; empate en primer lugar = una carta más, solo ellos (máx. 2 veces).
// Nadie manda su posición: el teléfono manda hacia dónde camina y a qué hora, y la sala y todos los teléfonos sacan la MISMA cuenta (`donde`).
//   { q: número, t: hora, d: rumbo 0–31 o −1 (parado), e: 1 = una palada, g: 1 = un palazo }
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md). `ligero` = lo que solo es caminar no manda todo el estado.
export const KEY = "carta", MIN = 2, MAX = 4;
export const RUMBOS = 32, VEL = 3.5, CARNE = 6500, RAPIDO = 0.38; // unidades por segundo; con carne, 38 % más
/** Una palada; de qué tan lejos se escarba; de qué tan lejos se le puede dar al cofre; qué tan separados van los hoyos. */
export const ADELANTE = 0.72, ALCANCE_COFRE = 1.55, SEPARA = 0.8;
/** Palazo: hasta dónde llega, qué tan lejos manda, cuánto vuela, cuánto queda mareado, cuánto después no le pueden volver a pegar, cada cuánto se puede. */
export const ALCANCE = 1.95, EMPUJE = 2.9, VUELO = 480, MAREO = 1250, AGUA = 2300, INMUNE = 1300, ENFRIA = 1100, AMAGO = 240;
export const INTRO = 5600, LISTOS = 3200, GANA = 5200, EMPATE = 4400, SIGUE = 2600;
const ATRAS = 260, HEATS = 2;

/** r = la isla · atina = así de cerca ya es la carta · bandas = ¡Ardiendo!, Caliente, Tibio (más lejos = Frío) · pala = ms de una palada ·
 *  cofre = paladas para llevársela · zona = a los cuántos segundos enseña Robin cada círculo · se = las banderas se borran · tope = segundos por carta. */
export const NIVEL = {
  1: { r: 7, atina: 0.95, bandas: [1.9, 3.2, 5], pala: 620, cofre: 4, zona: [24, 40], se: 0, carne: 3, bomba: 1, tope: 80 },
  2: { r: 8.2, atina: 0.8, bandas: [1.7, 2.8, 4.4], pala: 680, cofre: 5, zona: [34, 54], se: 0, carne: 4, bomba: 4, tope: 95 },
  3: { r: 9, atina: 0.72, bandas: [1.45, 2.3, 3.6], pala: 700, cofre: 6, zona: [46, 68], se: 8000, carne: 4, bomba: 8, tope: 110 },
  4: { r: 9.6, atina: 0.64, bandas: [1.2, 1.9, 2.8], pala: 720, cofre: 7, zona: [60, 84], se: 3500, carne: 3, bomba: 14, tope: 125 },
};
const ZONA = [3.6, 2.1];
/** Qué salió en un hoyo: 0 Frío · 1 Tibio · 2 Caliente · 3 ¡Ardiendo! · 4 la carta · 5 carne · 6 bomba · −1 = su bandera ya se borró. */
export const HOYO = { frio: 0, tibio: 1, caliente: 2, arde: 3, carta: 4, carne: 5, bomba: 6 };

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), corta = (n) => Math.round(n * 1000) / 1000;
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la cámara. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;

/** ¿Dónde está a esa hora? La misma cuenta para todos. */
export function donde(p, t, r) {
  if (p.k && t < p.k.u) { const u = Math.min(1, Math.max(0, (t - p.k.a) / VUELO)); return { x: p.k.x0 + (p.k.x1 - p.k.x0) * u, z: p.k.z0 + (p.k.z1 - p.k.z0) * u }; }
  if (p.d < 0 || t <= p.t) return { x: p.x, z: p.z };
  const m = (VEL * (t - p.t + RAPIDO * Math.max(0, Math.min(t, p.c) - p.t))) / 1000, h = hacia(p.d), x = p.x + h.x * m, z = p.z + h.z * m, l = Math.hypot(x, z);
  return l > r ? { x: (x * r) / l, z: (z * r) / l } : { x, z };
}
/** Dónde caería su palada: el cofre si lo tiene cerca; si no, enfrente (tantito más allá si ahí ya hay hoyo). null = ahí no se puede. */
export function blanco(s, p, at) {
  if (s.f && lejos(s.f, at) <= ALCANCE_COFRE) return { x: s.f.x, z: s.f.z, cofre: true };
  const h = hacia(p.f);
  for (const k of [ADELANTE, ADELANTE + 0.35, ADELANTE - 0.35]) { const q = { x: at.x + h.x * k, z: at.z + h.z * k }, l = Math.hypot(q.x, q.z), m = s.r + 0.15; if (l > m) { q.x *= m / l; q.z *= m / l; } if (!s.hoyos.some((o) => lejos(o, q) < SEPARA) && (!s.f || lejos(s.f, q) > 1.2)) return q; }
  return null;
}

const nuevo = () => ({ in: true, out: null, lvl: 0, n: 0, pal: 0, gol: 0, hoy: 0, q: 0, x: 0, z: 0, t: 0, d: -1, f: 24, c: 0, co: 0, e: null, k: null, g: 0, w: null, inm: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2, cartas = [1, 2, 3].includes(options?.cartas) ? options.cartas : 3;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, cartas, carta: 1, heat: 0, r: NIVEL[level].r, wait: 0, rng: seed >>> 0, m: null, oc: [], f: null, zona: null, hoyos: [], g: null, players: Array.from({ length: count }, nuevo) };
  entierra(s); return s;
}
/** Reparte a la gente en círculo y entierra la carta (y las sorpresas) lejos de donde empiezan. */
function entierra(s) {
  const c = NIVEL[s.level], live = s.players.filter(vivo);
  live.forEach((p, i) => { const a = Math.PI / 2 + ((i + 0.5) / live.length) * Math.PI * 2, x = Math.cos(a) * s.r * 0.6, z = Math.sin(a) * s.r * 0.6; Object.assign(p, { x: corta(x), z: corta(z), t: 0, d: -1, f: rumbo(-x, -z), c: 0, co: 0, e: null, k: null, g: 0, w: null, inm: 0 }); });
  const punto = (m) => { const a = next(s) * Math.PI * 2, l = Math.sqrt(next(s)) * m; return { x: corta(Math.cos(a) * l), z: corta(Math.sin(a) * l) }; };
  for (let k = 0; k < 60; k++) { s.m = punto(s.r - 0.7); if (live.every((p) => lejos(p, s.m) > 3.4)) break; }
  s.oc = [];
  for (const [k, n] of [[5, c.carne], [6, c.bomba]]) for (let i = 0; i < n; i++) for (let j = 0; j < 40; j++) { const q = punto(s.r - 0.4); if (lejos(q, s.m) > 2 && s.oc.every((o) => lejos(o, q) > 1.7)) { s.oc.push({ ...q, k }); break; } }
  s.hoyos = []; s.f = null; s.zona = null; s.g = null;
}

const zonaAt = (s) => { const n = s.zona?.n ?? 0, sec = NIVEL[s.level].zona[n]; return s.f || sec === undefined ? Infinity : s.at + sec * 1000; };
export function wakeAt(s) {
  if (s.over) return null;
  if (s.phase !== "play") return s.until;
  return Math.min(s.until, zonaAt(s), ...s.players.map((p) => (vivo(p) && p.e ? p.e.u : Infinity)));
}

/** Cambia de rumbo. Si está ocupado (palada, mareo), camina para allá en cuanto se desocupe. */
export function camina(s, p, d, t) {
  if (d === p.d) return; if (t > p.t) { const o = donde(p, t, s.r); p.x = o.x; p.z = o.z; p.t = t; }
  p.d = d; if (d >= 0 && !p.e) p.f = d;
}
/** Una palada. Solo la empieza: lo que salga se sabe cuando la termina. */
export function escarba(s, p, t) {
  if (t < p.t && !(p.e && p.e.u - t < 350)) return false;
  if (p.e) { p.otra = true; return true; } // llegó tantito antes de acabar la anterior: sigue de corrido
  const o = donde(p, t, s.r), b = blanco(s, p, o); if (!b) return false;
  p.x = o.x; p.z = o.z; p.t = t + NIVEL[s.level].pala; p.e = { x: b.x, z: b.z, a: t, u: p.t, c: Boolean(b.cofre) }; if (b.cofre || lejos(b, o) > 0.05) p.f = rumbo(b.x - o.x, b.z - o.z); return true;
}
export const puedePegar = (p, t) => t >= p.g + ENFRIA && (t >= p.t || Boolean(p.e));
/** A quién le daría (el más cercano, de preferencia enfrente). −1 = a nadie. */
export function alcance(s, seat, t) {
  const p = s.players[seat], o = donde(p, t, s.r), h = hacia(p.f); let who = -1, best = Infinity;
  s.players.forEach((q, i) => {
    if (i === seat || !vivo(q) || t < q.inm) return;
    const [a, b] = [donde(q, t, s.r), donde(q, t - 140, s.r)], at = lejos(a, o) < lejos(b, o) ? a : b, l = lejos(at, o); if (l > ALCANCE) return; // el rival se ve tantito atrás en su pantalla
    const k = l - 0.5 * (l > 0.01 ? ((at.x - o.x) * h.x + (at.z - o.z) * h.z) / l : 1); if (k < best) { best = k; who = i; }
  });
  return who;
}
function lanza(s, p, dx, dz, t, by) {
  const o = donde(p, t, s.r), x1 = o.x + dx * EMPUJE, z1 = o.z + dz * EMPUJE, l = Math.hypot(x1, z1), agua = l > s.r + 0.5, m = agua ? (s.r + 2.1) / l : 1;
  p.e = null; p.otra = false; p.k = { x0: corta(o.x), z0: corta(o.z), x1: corta(x1 * m), z1: corta(z1 * m), a: t, u: t + (agua ? AGUA : MAREO), agua, by };
  const b = agua ? (s.r - 0.5) / l : Math.min(1, s.r / l); p.x = corta(x1 * b); p.z = corta(z1 * b); p.t = p.k.u; p.inm = p.k.u + INMUNE;
}
function pega(s, seat, t) {
  const p = s.players[seat]; if (!puedePegar(p, t)) return false;
  const o = donde(p, t, s.r), who = alcance(s, seat, t); p.x = o.x; p.z = o.z; p.e = null; p.otra = false; p.g = t; p.t = t + AMAGO; p.w = { a: t, v: who };
  if (who >= 0) { const q = donde(s.players[who], t, s.r); let dx = q.x - o.x, dz = q.z - o.z; const l = Math.hypot(dx, dz); if (l < 0.05) ({ x: dx, z: dz } = hacia(p.f)); else { dx /= l; dz /= l; } p.f = rumbo(dx, dz); p.gol += 1; lanza(s, s.players[who], dx, dz, t, seat); }
  return true;
}

/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "play" || !vivo(p) || now < s.wait - 400) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  for (let i = 0; i < 20 && s.phase === "play" && wakeAt(s) <= now; i++) advance(s, now); if (s.phase !== "play") return false;
  const t = Math.round(Math.max(s.wait, s.at, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); p.q = data.q;
  camina(s, p, data.d, t); if (data.e === 1) escarba(s, p, t); if (data.g === 1) pega(s, seat, t); return true;
}
/** Solo caminó: basta con decirles a todos eso (la sala manda este pedacito en vez de todo). */
export const ligero = (s, seat, data) => (data.e === 1 || data.g === 1 || !s.players[seat] ? null : { i: seat, p: s.players[seat] });

/** Terminó una palada: ¿qué salió? */
function sale(s, i) {
  const p = s.players[i], e = p.e, t = e.u, c = NIVEL[s.level]; p.e = null;
  if (e.c && s.f) { p.co += 1; p.pal += 1; if (p.co >= c.cofre) return gana(s, i, t); }
  else if (!s.f) {
    const l = lejos(e, s.m), o = s.oc.findIndex((q) => lejos(q, e) < 0.75); p.hoy += 1; let k;
    if (l <= c.atina) { k = 4; s.f = { x: s.m.x, z: s.m.z, by: i, at: t }; for (const q of s.players) { if (q.e && lejos(q.e, s.m) < 1.2) q.e = { ...q.e, x: s.m.x, z: s.m.z, c: true }; q.co = 0; } p.co = 1; p.pal += 1; }
    else if (o >= 0) k = s.oc.splice(o, 1)[0].k; else k = l < c.bandas[0] ? 3 : l < c.bandas[1] ? 2 : l < c.bandas[2] ? 1 : 0;
    s.hoyos.push({ x: corta(k === 4 ? s.m.x : e.x), z: corta(k === 4 ? s.m.z : e.z), k, by: i, at: t });
    if (k === 5) p.c = t + CARNE;
    if (k === 6) { const o2 = donde(p, t, s.r), h = hacia(p.f), back = Math.hypot(o2.x - h.x, o2.z - h.z) > s.r + 1 ? 1 : -1; lanza(s, p, h.x * back, h.z * back, t, -1); }
  }
  if (p.otra && !p.k) { p.otra = false; escarba(s, p, t); } p.otra = false;
}
function gana(s, i, t) { // i = −1: se acabó el tiempo y nadie la sacó
  if (i >= 0) { s.players[i].n += 1; if (s.heat) s.players[i].lvl += 1; }
  s.phase = "gana"; s.g = { by: i, at: t, x: s.m.x, z: s.m.z }; s.at = t; s.until = t + GANA;
  for (const p of s.players) { const o = donde(p, t, s.r); if (!p.k || t >= p.k.u) { p.x = o.x; p.z = o.z; p.t = t; } p.d = -1; p.e = null; }
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "play") {
    const w = wakeAt(s); if (w > now) return; const i = s.players.findIndex((p) => vivo(p) && p.e && p.e.u === w); if (i >= 0) return sale(s, i);
    if (w === s.until) return gana(s, -1, w);
    const n = s.zona?.n ?? 0, r = ZONA[n], a = next(s) * Math.PI * 2, l = next(s) * r * 0.62; s.zona = { x: corta(s.m.x + Math.cos(a) * l), z: corta(s.m.z + Math.sin(a) * l), r, n: n + 1, at: w }; return;
  }
  if (s.phase === "gana") {
    const live = s.players.filter(vivo);
    if (s.heat ? s.g.by < 0 && s.heat < HEATS : s.carta < s.cartas) { if (s.heat) s.heat += 1; else s.carta += 1; s.phase = s.heat ? "empate" : "listos"; s.at = now; s.until = now + (s.heat ? EMPATE : LISTOS); return entierra(s); }
    const best = Math.max(...live.map((p) => p.n)), tied = live.filter((p) => p.n === best);
    if (!s.heat && tied.length > 1 && (best > 0 || s.players.some((p) => p.hoy))) { for (const p of s.players) if (!tied.includes(p)) p.in = false; for (const p of tied) p.lvl += 1; s.heat = 1; s.phase = "empate"; s.at = now; s.until = now + EMPATE; return entierra(s); }
    s.phase = "over"; s.over = true; s.at = s.until = now; return;
  }
  s.phase = "play"; s.at = now; s.wait = 0; s.until = now + NIVEL[s.level].tope * 1000; for (const p of s.players) p.t = now; // intro · listos · empate
}

/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return;
  const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; if (s.g) s.g.at += d; for (const p of s.players) if (p.k) { p.k.a += d; p.k.u += d; } return; }
  const k = d + SIGUE; s.wait = now + SIGUE;
  for (const p of s.players) {
    const o = donde(p, pausedAt, s.r); if (pausedAt > p.t) { p.x = o.x; p.z = o.z; p.t = pausedAt; } p.d = -1; p.t += k; p.c += k; p.g += k; p.inm += k;
    for (const x of [p.e, p.k]) if (x) { x.a += k; x.u += k; } if (p.w) p.w.a += k;
  }
  s.at += k; s.until += k; for (const h of s.hoyos) h.at += k; if (s.f) s.f.at += k; if (s.zona) s.zona.at += k;
}

/** Sin el azar, sin dónde está la carta ni lo que hay enterrado. Las banderas que ya se borraron no dicen qué decían. */
export function view({ rng, m, oc, ...s }) {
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
