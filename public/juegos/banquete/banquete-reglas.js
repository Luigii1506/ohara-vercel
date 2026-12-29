// Reglas de «La mesa de Luffy» (dueño 2026-12-29: «tú lo inventarás… que sea divertido y que se sienta premium»), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// De 2 a 8 en el comedor del Sunny, todos vestidos de Luffy y con brazos de goma. Sanji sirve y GANA QUIEN COMA MÁS en 60 segundos. Todo es tocar:
//   · TU PLATO = un bocado (+1). Con una mano comes y con la otra robas: se puede hacer todo a la vez.
//   · A OTRO (o su plato) = tu brazo se estira por toda la mesa y le roba lo de arriba: hasta `PUNO` piezas, o la carne completa. Cuenta hasta que llega a tu boca.
//   · LA MANO que viene a tu plato = le clavas el tenedor: suelta lo que traía (regresa a tu plato) y le duele `DUELE` ms. Comer te distrae de cuidar tu plato: ese es el chiste.
//   · EL CHILE y luego alguien = echa lumbre `LUMBRE` ms sin comer, robar ni defenderse. A ti NO te da nada: es pura maldad.
//   · La carne con hueso cae en el plato de alguien a la vista de todos: son `CARNE` bocados, y quien la robe se la lleva entera.
//   · En Difícil y Extremo, Sanji voltea a ver (avisa antes): la mano que ande robando se lleva una patada.
//   · Los últimos `FINAL` ms sale la carne del Rey Marino: es de todos, cada jalón son `JALON` bocados.
//   · `score` son los bocados, los mismos que se ven. Empatados gana quien robó menos; si también son iguales, quien llegó primero a ese número.
//   · Sacrificio: los dos que vuelan regresan a los `REGRESA` ms; mientras, una campana cuida su plato. Uno por partida.
//
// Aquí no hay posiciones: solo quién le hace qué a quién y a qué hora. Así cada pantalla acomoda la mesa como mejor se vea. El teléfono manda { q: número, t: hora, g: qué hizo, j: a quién, v: a qué mano }.
// La sala lo forma en `cola` y espera `GRACIA` antes de contarlo; `cuenta` es la MISMA en la sala y en cada teléfono: cada quien ve lo suyo al instante y siempre acaba en lo mismo.
// Lo que va a pasar (`rng`, `prox…`) nunca sale en `view`. Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "banquete", MIN = 2, MAX = 8, REGRESAN = true;
/** Lo que puede hacer un toque. */
export const COME = 1, ROBA = 2, PINCHA = 3, TOMA = 4, ENCHILA = 5, JALA = 6;
/** Cada cuánto cabe otro bocado · cuántas piezas caben en un plato · bocados de la carne con hueso · cuántas piezas se lleva una mano. */
export const MASTICA = 300, TOPE = 12, CARNE = 5, PUNO = 3;
/** Una pieza es 1; la carne es 10 + los bocados que le quedan. */
export const esCarne = (x) => x > 10, bocados = (x) => (x > 10 ? x - 10 : 1), suma = (l) => (l ?? []).reduce((t, x) => t + bocados(x), 0);
/** El tenedor: cada cuánto se puede y cuánto se queda sin robar la mano pinchada (y el susto, sin comer). */
export const TENEDOR = 330, DUELE = 2400, SUSTO = 450;
/** El chile: cuánto quema, cuánto después no te pueden volver a enchilar, cuánto tardas en tomar la botella, cuánto te dura en la mano y cuánto tarda en volver a la mesa. */
export const LUMBRE = 2800, INMUNE = 4200, ALCANZA = 260, AGUANTA = 5000, VUELVE = 1600;
/** El final: la carne del Rey Marino. Cuánto dura, bocados por persona, por jalón, y lo que tarda la mano en llegar y volver. */
export const FINAL = 12_000, REY = 20, JALON = 2, IDA_REY = 330, VUELTA_REY = 330;
/** Sanji voltea: cuánto avisa, cuánto se queda viendo y cuánto te deja sin mano. */
export const AVISA = 1100, VIENDO = 1500, PATEADA = 3200;
export const DURA = 60_000, REGRESA = 3500, SIGUE = 2600;
/** Lo que se ve venir la comida que avienta Sanji. */
export const VUELO = 620, PREVIO = 1100;
/** La entrada: el comedor con el nombre · Sanji · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2400, sanji: 2700, muestra: 10_300 }, INTRO = TOMAS.lugar + TOMAS.sanji + TOMAS.muestra;
/** El final: uno por uno sueltan el eructo y se ve quién comió más. */
export const FIN = 5600;
export const GRACIA = 180, ATRAS = 420, LATIDO = 450;
/** Nunca (no es Infinity: no viaja en JSON). */
const BORRA = 1700, NUNCA = 9e15;

/** ida, vuelta = ms del brazo · sirve = cada cuánto llega comida [al empezar, al final] · pone = piezas cada vez · carne = cada cuántos segundos cae una con hueso · mira = cada cuántos voltea Sanji (0 = nunca) · finta = a veces solo amaga. */
export const NIVEL = {
  1: { ida: 950, vuelta: 620, sirve: [1850, 1550], pone: 4, carne: 8, mira: 0, finta: 0 },
  2: { ida: 780, vuelta: 520, sirve: [1750, 1400], pone: 4, carne: 7, mira: 0, finta: 0 },
  3: { ida: 660, vuelta: 460, sirve: [1700, 1350], pone: 4, carne: 6.5, mira: 11, finta: 0 },
  4: { ida: 560, vuelta: 420, sirve: [1650, 1250], pone: 4, carne: 6, mira: 8, finta: 0.3 },
};

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const entre = (s, sec) => Math.round(sec * 1000 * (0.75 + next(s) * 0.5)), di = (s, h) => s.hechos.push(h);
export const vivo = (p) => p.in && p.out === null;
/** Está echando lumbre. */
export const enchilado = (p, t) => t < p.fue;
/** Le duele la mano de robar. */
export const adolorido = (p, t) => t < p.dol;
/** Su plato lo cuida la campana. */
export const tapado = (p, t) => t < p.tapa;
export const rey = (s, t) => t >= s.until - FINAL;
export const puedeComer = (p, t) => vivo(p) && !enchilado(p, t) && t >= p.listo - 15 && p.plato.length > 0;
/** Trae la botella en la mano. */
export const conChile = (s, i) => s.chile.i === i;
const mano = (p, t) => vivo(p) && !p.b && !enchilado(p, t) && !adolorido(p, t);
export const puedeRobar = (s, i, j, t) => i !== j && Boolean(s.players[j]) && mano(s.players[i], t) && !conChile(s, i) && vivo(s.players[j]) && !tapado(s.players[j], t);
export const puedeTomar = (s, i, t) => mano(s.players[i], t) && s.chile.i < 0 && t >= s.chile.t;
export const puedeEnchilar = (s, i, j, t) => { const q = s.players[j]; return i !== j && Boolean(q) && conChile(s, i) && mano(s.players[i], t) && vivo(q) && !tapado(q, t) && t >= q.inm; };
export const puedeJalar = (s, i, t) => Boolean(s.rey && s.rey.v > 0) && mano(s.players[i], t) && !conChile(s, i);
/** La mano de `k` viene por el plato de `i` (o ya se va con su comida) y todavía se puede pinchar. */
export const pinchable = (s, i, k, t) => { const b = s.players[k]?.b; return Boolean(b && b.j === i && (b.k === ROBA || b.k === ENCHILA) && t >= b.a + 40 && t < b.u); };
export const puedePinchar = (p, t) => vivo(p) && !enchilado(p, t) && t >= p.pin;
/** Qué tan estirado va un brazo a esa hora: 0 = en el hombro, 1 = hasta allá. */
export const largo = (b, t) => { if (t <= b.a) return 0; if (t < b.m) { const k = (t - b.a) / (b.m - b.a); return k * k * (3 - 2 * k); } const k = Math.min(1, (t - b.m) / (b.u - b.m)); return 1 - k ** 1.5; };
/** Cada cuánto sirve Sanji a esa hora: cada vez más seguido. */
const cada = (s, t) => { const [a, b] = NIVEL[s.level].sirve; return Math.round(a + (b - a) * Math.min(1, Math.max(0, (t - s.at) / DURA))); };

/** plato = lo que trae, lo último es lo de arriba · listo = desde cuándo cabe otro bocado · b = su brazo · dol, fue, inm, tapa = hasta cuándo le duele, quema, no se le puede enchilar, lo cuida la campana · robo, perdio, chil, pins = para el final. */
const nuevo = () => ({ in: true, out: null, vuelve: false, regresa: 0, score: 0, desde: 0, plato: [1, 1, 1, 1, 1, 1], listo: 0, b: null, dol: 0, fue: 0, inm: 0, pin: 0, tapa: 0, robo: 0, perdio: 0, chil: 0, pins: 0, tocaron: 0, q: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2;
  return { phase: "intro", at: now, until: now + INTRO, over: false, level, wait: 0, foto: 0, ya: now, jugado: false, chile: { i: -1, t: 0, u: 0 }, carnes: [], rey: null, mira: null, sirve: 0, plat: 0, cola: [], hechos: [], rng: seed >>> 0, sig: 1, proxCarne: 0, proxMira: 0, players: Array.from({ length: count }, nuevo) };
}

// ---------- Lo que pasa solo ----------
/** Solo la sala sabe qué viene: el teléfono no trae `rng` y se salta esto. */
function trae(s, t) {
  if (s.rng === undefined) return; const c = NIVEL[s.level];
  if (t >= s.proxCarne) {
    if (rey(s, t + PREVIO)) s.proxCarne = NUNCA;
    else { s.proxCarne = t + entre(s, c.carne); const cuantas = s.players.length > 4 ? 2 : 1; for (let k = 0; k < cuantas; k++) { // le toca a quien menos le han tocado
      const van = s.players.flatMap((p, i) => (vivo(p) && !s.carnes.some((q) => q.j === i) ? [i] : [])); if (!van.length) break; const menos = Math.min(...van.map((i) => s.players[i].tocaron)), le = van.filter((i) => s.players[i].tocaron === menos), j = le[Math.floor(next(s) * le.length)]; s.players[j].tocaron += 1; s.carnes.push({ id: s.sig++, j, a: t, at: t + PREVIO }); } }
  }
  if (c.mira && t >= s.proxMira) { if (s.until - t < 4000) s.proxMira = NUNCA; else { s.proxMira = t + entre(s, c.mira) + AVISA + VIENDO; const de = t + AVISA, finta = next(s) < c.finta; s.mira = { id: s.sig++, a: t, de, u: finta ? de : de + VIENDO, finta }; } }
}
/** Cuándo pasa lo siguiente. */
function proximo(s) {
  let t = s.sirve; if (s.rng !== undefined) t = Math.min(t, s.proxCarne, NIVEL[s.level].mira ? s.proxMira : NUNCA); for (const c of s.carnes) t = Math.min(t, c.at); if (s.chile.i >= 0) t = Math.min(t, s.chile.u); if (!s.rey) t = Math.min(t, s.until - FINAL); if (s.mira && !s.mira.ya) t = Math.min(t, s.mira.de);
  for (const p of s.players) { if (p.b) t = Math.min(t, p.b.ya ? p.b.u : p.b.m); if (p.vuelve && !p.in && p.regresa) t = Math.min(t, p.regresa); } return t;
}
const pon = (p, x) => { if (p.plato.length < TOPE || esCarne(x)) p.plato.push(x); };
function gana(s, i, v, t) { const p = s.players[i]; p.score += v; p.desde = t; }
/** Se le va el brazo de regreso con las manos vacías: lo que traía vuelve al plato de donde salió. */
function suelta(s, i, t, duele) { const p = s.players[i], b = p.b; if (!b) return; if (b.p?.length && b.j >= 0) s.players[b.j].plato.push(...b.p); if (b.k === ENCHILA || b.k === TOMA) s.chile = { i: -1, t: t + VUELVE, u: 0 }; p.b = null; p.dol = t + duele; p.listo = Math.max(p.listo, t + SUSTO); }
const robando = (p, t) => Boolean(p.b && (p.b.k === ROBA || p.b.k === ENCHILA) && t >= p.b.a);
const viendo = (s, t) => Boolean(s.mira && !s.mira.finta && t >= s.mira.de && t < s.mira.u);
function patea(s, i, t) { const b = s.players[i].b; di(s, { h: "patada", key: `k${i}.${b.q}`, i, j: b.j, q: b.q, t, l: largo(b, t) }); suelta(s, i, t, PATEADA); }

function pasa(s, t) {
  trae(s, t);
  if (t >= s.sirve) { s.sirve = t + cada(s, t); s.plat += 1; const c = NIVEL[s.level]; for (const p of s.players) for (let k = 0; k < c.pone; k++) pon(p, 1); di(s, { h: "sirve", key: `s${s.plat}`, i: -1, n: s.plat, t }); }
  if (!s.rey && rey(s, t)) { const v = REY * s.players.length; s.rey = { v, de: v, a: t }; di(s, { h: "rey", key: "rey", i: -1, t }); }
  if (s.carnes.some((c) => c.at <= t)) { for (const c of s.carnes) if (c.at <= t) { s.players[c.j].plato.push(10 + CARNE); di(s, { h: "carne", key: `c${c.id}`, i: c.j, t }); } s.carnes = s.carnes.filter((c) => c.at > t); }
  if (s.chile.i >= 0 && t >= s.chile.u) { const i = s.chile.i; if (s.players[i].b?.k === ENCHILA) s.chile.u = NUNCA; else { s.chile = { i: -1, t: t + VUELVE, u: 0 }; di(s, { h: "deja", key: `d${i}.${Math.round(t)}`, i, t }); } }
  if (s.mira && !s.mira.ya && t >= s.mira.de) { s.mira.ya = true; if (!s.mira.finta) s.players.forEach((p, i) => robando(p, t) && patea(s, i, t)); }
  s.players.forEach((p, i) => { // primero llegan todas las manos y luego regresan
    const b = p.b; if (!b || b.ya || t < b.m) return; b.ya = true; const v = s.players[b.j];
    if (b.k === JALA) { b.v = Math.min(JALON, s.rey.v); s.rey.v -= b.v; if (b.v) di(s, { h: "jalon", key: `j${i}.${b.q}`, i, v: b.v, t, fin: s.rey.v === 0 }); return; }
    if (b.k === ROBA) { b.p = []; if (vivo(v) && !tapado(v, t)) while (v.plato.length && b.p.length < PUNO) { const x = v.plato.at(-1); if (esCarne(x) && b.p.length) break; b.p.unshift(v.plato.pop()); if (esCarne(x)) break; } b.v = suma(b.p); di(s, { h: b.v ? "agarra" : "nada", key: `a${i}.${b.q}`, i, j: b.j, v: b.v, carne: b.p.some(esCarne), t }); return; }
    if (b.k === ENCHILA) { const si = vivo(v) && !tapado(v, t) && t >= v.inm; if (si) { v.fue = t + LUMBRE; v.inm = v.fue + INMUNE; p.chil += 1; } di(s, { h: si ? "lumbre" : "nada", key: `f${i}.${b.q}`, i, j: b.j, v: 0, t }); }
  });
  s.players.forEach((p, i) => {
    const b = p.b; if (!b?.ya || t < b.u) return; p.b = null;
    if (b.k === ENCHILA) s.chile = { i: -1, t: t + VUELVE, u: 0 };
    if (b.v) { gana(s, i, b.v, t); if (b.k === ROBA) { p.robo += b.v; s.players[b.j].perdio += b.v; } di(s, { h: "traga", key: `t${i}.${b.q}`, i, j: b.j, k: b.k, v: b.v, carne: Boolean(b.p?.some(esCarne)), t }); }
  });
  s.players.forEach((p, i) => { if (p.vuelve && !p.in && p.regresa && t >= p.regresa) { p.in = true; p.tapa = t + 900; di(s, { h: "vuelve", key: `v${i}`, i, t }); } });
  if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
}
/** Lo de una persona, a su hora. `r` = cuándo tocó de verdad, si por el internet llegó tarde: con eso se mide si masticaba o si la mano estaba ahí. */
function hace(s, m) {
  const { i, t, q, g, j, r = t } = m, p = s.players[i], c = NIVEL[s.level]; if (!vivo(p)) return;
  if (g === COME && puedeComer(p, t)) { const x = p.plato.pop(); if (bocados(x) > 1) p.plato.push(x - 1); p.listo = Math.max(p.listo, r) + MASTICA; gana(s, i, 1, t); di(s, { h: "come", key: `m${i}.${q}`, i, t, v: 1, carne: esCarne(x) }); }
  if (g === ROBA && puedeRobar(s, i, j, t)) { p.b = { k: ROBA, j, a: t, m: t + c.ida, u: t + c.ida + c.vuelta, q }; di(s, { h: "estira", key: `r${i}.${q}`, i, j, t }); if (viendo(s, t)) patea(s, i, t); }
  if (g === PINCHA && puedePinchar(p, t)) { p.pin = t + TENEDOR; const l = s.players[j], b = l?.b; if (b && b.q === m.v && pinchable(s, i, j, r)) { p.pins += 1; di(s, { h: "pincha", key: `p${j}.${b.q}`, i, j, t, l: largo(b, t), v: b.v ?? 0, chile: b.k === ENCHILA, q: b.q }); suelta(s, j, t, DUELE); } }
  if (g === TOMA && puedeTomar(s, i, t)) { s.chile = { i, t, u: t + AGUANTA }; p.b = { k: TOMA, j: -1, a: t, m: t + ALCANZA, u: t + ALCANZA * 2, q }; di(s, { h: "toma", key: `b${i}.${q}`, i, t }); }
  if (g === ENCHILA && puedeEnchilar(s, i, j, t)) { s.chile.u = NUNCA; p.b = { k: ENCHILA, j, a: t, m: t + c.ida, u: t + c.ida + c.vuelta, q }; di(s, { h: "estira", key: `r${i}.${q}`, i, j, t, chile: true }); if (viendo(s, t)) patea(s, i, t); }
  if (g === JALA && puedeJalar(s, i, t)) p.b = { k: JALA, j: -1, a: t, m: t + IDA_REY, u: t + IDA_REY + VUELTA_REY, q };
}
/** Avanza el juego hasta esa hora con lo que mandó cada quien. */
export function cuenta(s, hasta) {
  if (s.phase !== "play") return; const tope = Math.min(hasta, s.until);
  for (;;) {
    const e = Math.max(s.ya, proximo(s)), m = s.cola[0];
    if (m && m.t <= e && m.t <= tope) { s.cola.shift(); s.ya = Math.max(s.ya, m.t); if (m.t >= s.wait) hace(s, m); continue; } // a la misma hora, primero lo de la gente
    if (e > tope || e >= s.until) { s.ya = Math.max(s.ya, tope); return; } s.ya = e; pasa(s, e);
  }
}
/** Lo forma por hora (la misma hora: por lugar). */
export function forma(s, m) { let k = s.cola.length; while (k > 0 && (s.cola[k - 1].t > m.t || (s.cola[k - 1].t === m.t && s.cola[k - 1].i > m.i))) k--; s.cola.splice(k, 0, m); }

/** Se acepta un poco atrás por el internet, nunca antes de lo que ya se contó. */
export function move(s, seat, data, now) {
  const p = s.players[seat], llega = p?.vuelve && !p.in && p.regresa ? p.regresa + 1 : 0; // quien ya regresó en su pantalla aquí todavía no, y sus primeros toques sí valen
  if (!p || s.phase !== "play" || !(vivo(p) || (llega && now >= llega)) || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  const { q, g, j, v } = data ?? {}; if (!Number.isInteger(q) || q <= p.q || q > p.q + 5000 || !Number.isInteger(g) || g < COME || g > JALA) return false; const a = g === ROBA || g === PINCHA || g === ENCHILA; if (a && (!Number.isInteger(j) || j === seat || !s.players[j])) return false;
  cuenta(s, now - GRACIA); const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), r = Math.round(Math.min(now, Math.max(now - ATRAS, Number(data.t) || now))), t = Math.max(Math.ceil(s.ya), Math.ceil(s.wait), llega, ultima, r); if (t > s.until || s.cola.length > 200) return false;
  p.q = q; forma(s, { i: seat, q, t, g, ...(r < t && r >= s.wait ? { r } : {}), ...(a ? { j } : {}), ...(g === PINCHA && Number.isInteger(v) ? { v } : {}) }); s.jugado = true; return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases ----------
export function wakeAt(s) { if (s.over) return null; return s.phase === "play" ? Math.min(s.foto, s.until + GRACIA) : s.until; } // el estado completo, a hora fija
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") {
    s.phase = "play"; s.at = s.ya = now; s.until = now + DURA; s.wait = 0; s.foto = now + LATIDO; s.cola = []; s.hechos = []; s.sirve = now + 1300; s.chile = { i: -1, t: now + 1500, u: 0 }; for (const p of s.players) { p.listo = p.pin = now; p.inm = now + 4000; }
    s.proxCarne = now + 5000 + Math.round(next(s) * 1500); s.proxMira = NIVEL[s.level].mira ? now + 9000 + Math.round(next(s) * 3000) : NUNCA; return;
  }
  if (s.phase === "play") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now < s.until + GRACIA) return; cuenta(s, s.until); s.phase = "fin"; s.at = now; s.until = now + FIN; s.cola = []; s.carnes = []; s.mira = null; s.chile = { i: -1, t: 0, u: 0 }; for (const p of s.players) { p.b = null; p.fue = p.dol = p.tapa = 0; if (p.vuelve) p.in = true; } return; } // para el recuento ya están todos en su lugar
  for (const p of s.players) p.vuelve = false; s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) todo sigue donde iba, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; s.ya += d; return; }
  cuenta(s, pausedAt); const k = now + SIGUE - pausedAt; s.cola = [];
  s.players.forEach((p, i) => {
    if (p.vuelve && !p.in && !p.regresa) { if (p.b?.p?.length) s.players[p.b.j].plato.push(...p.b.p); if (conChile(s, i)) s.chile = { i: -1, t: pausedAt + VUELVE, u: 0 }; p.b = null; p.fue = p.dol = 0; p.regresa = pausedAt + REGRESA; p.tapa = p.regresa + 900; }
    if (p.regresa && !p.in) p.regresa += k; for (const q of ["listo", "dol", "fue", "inm", "pin", "tapa", "desde"]) if (p[q]) p[q] += k; if (p.b) { p.b.a += k; p.b.m += k; p.b.u += k; }
  });
  for (const c of s.carnes) { c.a += k; c.at += k; } if (s.mira) { s.mira.a += k; s.mira.de += k; s.mira.u += k; } if (s.rey) s.rey.a += k; for (const h of s.hechos) h.t += k; s.chile.t += k; if (s.chile.u) s.chile.u += k;
  s.at += k; s.until += k; s.sirve += k; s.proxCarne += k; s.proxMira += k; s.ya = s.wait = now + SIGUE; s.foto = s.wait + LATIDO;
}
/** Los que se quedan siguen comiendo, aunque sea uno solo: los que volaron regresan en unos segundos. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar ni lo que viene. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, sig, proxCarne, proxMira, ...s }) => ({ ...s, ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** De quien comió más a quien comió menos; empatados, quien robó menos; luego, quien llegó primero. */
export const orden = (s) => s.players.map((p, seat) => ({ seat, score: p.score, robo: p.robo, desde: p.desde })).sort((a, b) => b.score - a.score || a.robo - b.robo || a.desde - b.desde || a.seat - b.seat);
export function places(s) { return s.over ? orden(s).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score })) : null; }
/** El más ladrón: quien robó más bocados; empatados, quien enchiló más (−1 = nadie robó nada). */
export function ladron(s) { let who = -1; s.players.forEach((p, i) => { const w = s.players[who]; if (p.robo + p.chil && (who < 0 || p.robo > w.robo || (p.robo === w.robo && p.chil > w.chil))) who = i; }); return who; }
