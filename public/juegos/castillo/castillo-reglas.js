// Reglas de «Castillos en Playa Ángel» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Hasta 4 en la playa de nubes de Skypiea. Tu misión es hacer el castillo más alto… pero nadie te obliga: puedes pasarte la partida tirando los de los demás, aunque pierdas.
//   · Caminas y hay dos botones. CONSTRUIR (el bueno): junto a TU castillo, cada toque le sube un pedazo; mientras más alto, más cuesta. PATADA (el malo): si hay alguien
//     cerca, sale volando; si lo que tienes enfrente es un castillo ajeno, le tumbas un piso (10 metros).
//   · Tirar castillos NO da nada: ni un metro. Solo se cuenta cuánto tiró cada quien, y se dice al final. Lo que se cae se vuelve a levantar más rápido (`ESCOMBRO`).
//   · Antes de tumbar un piso hay que tomar vuelo (`carga`): se ve venir y un golpe lo detiene. Y al que tira un piso le da risa (`RISA`): ahí se queda, y si le pegan sale más lejos.
//   · A quien avientan contra un castillo también le tumba un piso con el cuerpo. Quien se sale de la playa cae al mar de nubes y tarda en volver.
//   · El Dial: cae uno cada ratito en medio. En tu castillo sube un piso completo de un toque; pateando con él, le tumba DOS a otro. Cada quien decide.
//   · En Difícil y Extremo, los rayos de Enel caen donde estás parado (avisan con un círculo).
//   · Los últimos `MAREA` ms se construye al doble. Al terminar sube la marea, se miden los castillos y GANA EL MÁS ALTO: `score` son metros completos, los mismos que se ven.
//     Con los mismos metros gana quien tiró menos; si también son iguales, quien llegó primero a esa altura.
//   · Sacrificio: los dos que vuelan regresan a los `REGRESA` ms; mientras no están, una nube cuida su castillo. Uno por partida.
//
// Nadie manda su posición ni qué tiró: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = patada · 2 = construir, v: a quién le dio en su pantalla }. La sala lo forma en
// `cola` y espera `GRACIA` antes de contarlo; `cuenta` es la MISMA en la sala y en cada teléfono: por eso cada quien ve lo suyo al instante y siempre acaba en lo mismo.
// Lo que va a caer (`rng`, `prox…`) nunca sale en `view`. Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "castillo", MIN = 2, MAX = 4, REGRESAN = true;
export const RUMBOS = 32, VEL = 4.3;
/** Lo que mide una persona; de qué tan cerca del centro de un castillo ya no pasas; desde dónde alcanzas a construir el tuyo y a patear los demás; qué tan adentro de la playa están. */
export const CUERPO = 0.45, SOLIDO = 1.42, OBRA = 2.25, PATEA = 2.2, ADENTRO = 2.35;
/** Un piso, en metros. Cada toque dura `PALA`; el primer piso son `TOQUES` toques y cada piso pide `MAS` más. Lo que ya habías levantado sube `ESCOMBRO` veces más rápido. */
export const PISO = 10, PALA = 300, TOQUES = 10, MAS = 4, ESCOMBRO = 1.6;
/** La patada a una persona (medido en La foto de SE BUSCA): hasta dónde llega enfrente y atrás, qué es «enfrente», qué tan lejos manda, cuánto vuela, cuánto queda tirada, cuánto en el mar, cuánto
 *  después no le pueden volver a dar, cada cuánto se puede y cuánto te detiene. */
export const ALCANCE = 1.95, ATRAS_PEGA = 1.4, FRENTE = 0.1, EMPUJE = 2.4, VUELO = 380, MAREO = 700, AGUA = 1750, INMUNE = 650, ENFRIA = 380, AMAGO = 110;
/** El golpe sigue vivo un ratito por si alguien se cruza; si en TU pantalla le diste, cuenta aunque aquí vaya un poco más lejos; dos golpes casi a la vez cuentan los dos; al pegar te acercas. */
export const ACTIVO = 170, TOLERA = 0.7, CHOQUE = 160, IMAN = 0.55, CEDE = 0.15, SEPARA = 0.45;
/** Cuánto se ríe quien tiró un piso, cuánto más lejos sale si le pegan entonces, y desde qué tan lejos hay que venir volando para tumbar un piso con el cuerpo. */
export const RISA = 1250, BURLA = 1.55, CUERPAZO = 0.7;
/** El Dial: de qué tan cerca se agarra, cuánto sube en tu castillo y cuánto tumba en otro. */
export const AGARRA = 0.85, DIAL_SUBE = 10, DIAL_TUMBA = 20;
/** El rayo de Enel: su círculo, cuánto avisa y cuánto te deja tirado. */
export const RAYO = 1.45, AVISA = 1400, TOSTADO = 1100;
export const MAREA = 15_000, REGRESA = 3500, SIGUE = 2600;
/** La entrada: la playa con el nombre · Conis · una jugada de muestra (y 3, 2, 1). */
export const TOMAS = { lugar: 2300, conis: 2900, muestra: 9400 }, INTRO = TOMAS.lugar + TOMAS.conis + TOMAS.muestra;
/** El final: sube la marea y se miden los castillos. */
export const FIN = 5200;
export const CAE = 1300, PREVIO = 700;
export const PASO = 50, GRACIA = 180, ATRAS = 420, LATIDO = 450;
const BORRA = 1600;

/** r = la playa · carga = ms que se ve venir la patada a un castillo · obra = qué tanto rinde cada toque · dura = s · dial, rayo = cada cuántos segundos (0 = nunca) · rayos = cuántos a la vez. */
export const NIVEL = {
  1: { r: 6.1, carga: 600, obra: 1.25, dura: 80, dial: 12, rayo: 0, rayos: 0 },
  2: { r: 6.4, carga: 420, obra: 1, dura: 80, dial: 12, rayo: 0, rayos: 0 },
  3: { r: 6.7, carga: 380, obra: 0.92, dura: 80, dial: 11, rayo: 6.5, rayos: 1 },
  4: { r: 6.7, carga: 300, obra: 0.84, dura: 80, dial: 9, rayo: 5, rayos: 2 },
};

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const corta = (n) => Math.round(n * 1000) / 1000, entre = (s, sec) => Math.round(sec * 1000 * (0.75 + next(s) * 0.5));
export const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la cámara. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;
export const tirado = (p, t) => Boolean(p.k && t < p.k.u);
export const riendo = (p, t) => t < p.rie && !tirado(p, t);
/** Hacia dónde queda el castillo de cada quien: parejo y nunca donde toca Conis (atrás, al centro). El dibujo usa esta misma cuenta. */
export const angulo = (n, i) => Math.PI / 2 + ((i + (n === 3 ? 0 : 0.5)) / n) * Math.PI * 2;
const SITIOS = new Map();
/** Dónde está cada castillo. */
export function sitios(n, r) { const k = `${n}·${r}`; let l = SITIOS.get(k); if (!l) SITIOS.set(k, (l = Array.from({ length: n }, (_, i) => { const a = angulo(n, i); return { x: corta(Math.cos(a) * (r - ADENTRO)), z: corta(Math.sin(a) * (r - ADENTRO)), a }; }))); return l; }
export const casaDe = (s) => sitios(s.players.length, s.r);
/** Los metros que se ven (completos) y en qué piso va. */
export const metros = (p) => Math.floor(p.h + 1e-6);
/** ¿Ya viene la marea? */
export const marea = (s, t) => t >= s.until - MAREA;
/** Lo que sube el siguiente toque. */
export const sube = (s, p, t) => (PISO / (TOQUES + MAS * Math.floor(p.h / PISO + 1e-6))) * NIVEL[s.level].obra * (p.h < p.max - 1e-6 ? ESCOMBRO : 1) * (marea(s, t) ? 2 : 1);

/** Los castillos son de bulto: quien camina contra uno se resbala por su orilla. */
function rodea(x, z, s) { for (const c of casaDe(s)) { const dx = x - c.x, dz = z - c.z, l = Math.hypot(dx, dz); if (l < SOLIDO) { const m = l < 0.01 ? null : SOLIDO / l; return m ? { x: c.x + dx * m, z: c.z + dz * m } : { x: c.x - Math.cos(c.a) * SOLIDO, z: c.z - Math.sin(c.a) * SOLIDO }; } } return { x, z }; }
/** ¿Dónde está a esa hora? La misma cuenta para todos. */
export function donde(p, t, s) {
  if (p.k && t < p.k.u) { const u = Math.min(1, Math.max(0, (t - p.k.a) / VUELO)); return { x: p.k.x0 + (p.k.x1 - p.k.x0) * u, z: p.k.z0 + (p.k.z1 - p.k.z0) * u }; }
  if (p.d < 0 || t <= p.t) return { x: p.x, z: p.z };
  const m = (VEL * (t - p.t)) / 1000, h = hacia(p.d), x = p.x + h.x * m, z = p.z + h.z * m, l = Math.hypot(x, z), k = l > s.r ? s.r / l : 1;
  return rodea(x * k, z * k, s);
}
/** Lo deja ahí a esa hora, para que lo que cambie cuente desde ese momento. */
function clava(s, p, t) { if (t <= p.t) return; const o = donde(p, t, s); p.x = o.x; p.z = o.z; p.t = t; }
function mueve(s, p, dx, dz) { const x = p.x + dx, z = p.z + dz, l = Math.hypot(x, z), m = l > s.r ? s.r / l : 1, o = rodea(x * m, z * m, s); p.x = o.x; p.z = o.z; }

/** h = lo alto de su castillo (metros) · max = lo más alto que ha estado · tiro = va a patear un castillo · rie = hasta cuándo se ríe · dial = lo trae · malo = metros que ha tirado. */
const nuevo = () => ({ in: true, out: null, vuelve: false, regresa: 0, score: 0, desde: 0, h: 0, max: 0, malo: 0, gol: 0, perdio: 0, x: 0, z: 0, t: 0, d: -1, f: 24, k: null, g: 0, w: null, o: 0, tiro: null, rie: 0, dial: false, inm: 0, prot: 0, q: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, r: NIVEL[level].r, wait: 0, foto: 0, ya: now, jugado: false, diales: [], rayos: [], cola: [], hechos: [], rng: seed >>> 0, sig: 1, proxDial: 0, proxRayo: 0, players: Array.from({ length: count }, nuevo) };
  s.players.forEach((_, i) => casa(s, i, now)); return s;
}
/** Junto a su castillo, del lado del centro, viéndolo. */
function casa(s, i, t) { const p = s.players[i], c = casaDe(s)[i], x = -Math.cos(c.a), z = -Math.sin(c.a); Object.assign(p, { x: corta(c.x + x * 1.9), z: corta(c.z + z * 1.9), t, d: -1, f: rumbo(-x, -z), k: null, w: null, tiro: null, rie: 0, inm: t + 700 }); }
const di = (s, h) => s.hechos.push(h);

// ---------- Lo que cae ----------
/** Solo la sala sabe qué viene: el teléfono no trae `rng` y se salta esto. */
function trae(s, t) {
  if (s.rng === undefined) return; const c = NIVEL[s.level], quedan = s.until - t;
  if (t >= s.proxDial) {
    if (s.diales.length || quedan < 6000) s.proxDial = t + 1500;
    else { s.proxDial = t + entre(s, c.dial); const a = next(s) * Math.PI * 2, l = Math.sqrt(next(s)) * 1.7, cae = t + PREVIO; s.diales.push({ id: s.sig++, m: 0, x: corta(Math.cos(a) * l), z: corta(Math.sin(a) * l), at: cae + CAE, cae }); }
  }
  if (c.rayo && t >= s.proxRayo && quedan > 3000) {
    s.proxRayo = t + entre(s, c.rayo); const van = s.players.filter((p) => vivo(p) && !tirado(p, t)); for (let k = 0; k < c.rayos && van.length; k++) { const [p] = van.splice(Math.floor(next(s) * van.length), 1), o = donde(p, t, s), a = t + PREVIO / 2 + k * 250; s.rayos.push({ id: s.sig++, x: corta(o.x), z: corta(o.z), a, u: Math.ceil((a + AVISA) / PASO) * PASO }); }
  }
}

// ---------- Patadas ----------
/** Va saliendo volando: quien le pega casi a la vez que otro también le da. */
const saliendo = (p, t) => Boolean(p.k && t >= p.k.a && t - p.k.a <= CHOQUE && !p.k.rayo);
const alaVez = (p, t) => saliendo(p, t) && p.g < p.k.a;
/** Tiene las manos y los pies libres: ni tirado, ni riéndose, ni a media patada. */
export const libre = (p, t) => vivo(p) && !tirado(p, t) && !riendo(p, t) && !p.tiro;
export const puedePegar = (p, t) => libre(p, t) && t >= p.g + ENFRIA;
const desde = (s, p, t) => (saliendo(p, t) ? { x: p.k.x0, z: p.k.z0 } : donde(p, t, s));
/** Se le puede dar: ni tirado ni recién parado. */
export const blandito = (p, t) => vivo(p) && (saliendo(p, t) || (t >= p.inm && !tirado(p, t)));
/** A quién le daría: enfrente hasta donde llega; atrás, si está cerca. `v` = a quién le dio en la pantalla de quien pegó: ese manda. −1 = a nadie. */
export function alcance(s, seat, t, v = -1) {
  const p = s.players[seat], o = desde(s, p, t), h = hacia(p.f); let who = -1, best = Infinity;
  s.players.forEach((q, i) => {
    if (i === seat || !blandito(q, t)) return; const at = desde(s, q, t), l = lejos(at, o), frente = l > 0.01 ? ((at.x - o.x) * h.x + (at.z - o.z) * h.z) / l : 1;
    if (l > (frente > FRENTE ? ALCANCE : ATRAS_PEGA) + (i === v ? TOLERA : 0)) return; const k = l - 0.5 * frente - (i === v ? 9 : 0); if (k < best) { best = k; who = i; }
  });
  return who;
}
/** Lo mismo, si patea viendo hacia `d`: es lo que manda el teléfono (`v`). */
export const apunta = (s, seat, t, d) => { const p = s.players[seat], f = p.f; if (d >= 0) p.f = d; const who = alcance(s, seat, t); p.f = f; return who; };
/** Qué castillo ajeno tiene enfrente y a la mano (−1 = ninguno). Uno que cuida la nube no cuenta. */
export function muro(s, seat, t) {
  const p = s.players[seat], o = donde(p, t, s), h = hacia(p.f); let who = -1, best = PATEA;
  casaDe(s).forEach((c, i) => { if (i === seat || t < s.players[i].prot) return; const l = lejos(c, o); if (l < best && ((c.x - o.x) * h.x + (c.z - o.z) * h.z) / l > 0.3) { best = l; who = i; } });
  return who;
}
function pega(s, i, t, q, v) {
  const p = s.players[i], cruza = alaVez(p, t); if (!(cruza ? vivo(p) : libre(p, t)) || t < p.g + ENFRIA) return; const who = alcance(s, i, t, v); if (cruza && who < 0) return;
  if (who < 0) { // ¿un castillo? Toma vuelo: se ve venir
    const j = muro(s, i, t); if (j >= 0 && metros(s.players[j]) > 0) { const c = casaDe(s)[j]; clava(s, p, t); const u = Math.ceil((t + NIVEL[s.level].carga) / PASO) * PASO; p.f = rumbo(c.x - p.x, c.z - p.z); p.g = t; p.tiro = { a: t, u, j, q }; p.t = Math.max(p.t, u); p.w = null; di(s, { h: "vuelo", key: `t${i}.${q}`, i, j, t }); return; }
  }
  if (!cruza) { clava(s, p, t); p.t = Math.max(p.t, t + AMAGO); } p.g = t; p.w = { a: t, q, v: who }; di(s, { h: "aire", key: `g${i}.${q}`, i, t, x: corta(p.x), z: corta(p.z) }); if (who >= 0) dale(s, i, who, t, q);
}
/** La patada le dio: sale volando. Si va contra un castillo, ahí se estrella; si se sale de la playa, cae al mar de nubes. */
function dale(s, i, who, t, q) {
  const p = s.players[i], v = s.players[who], d = desde(s, p, t), entreDos = saliendo(v, t), o = desde(s, v, t), burla = riendo(v, t) || Boolean(v.tiro); let dx = o.x - d.x, dz = o.z - d.z; const l = Math.hypot(dx, dz); if (l < 0.05) ({ x: dx, z: dz } = hacia(p.f)); else { dx /= l; dz /= l; }
  p.f = rumbo(dx, dz); p.gol += 1; p.w.v = who; if (!tirado(p, t)) { clava(s, p, t); const m = Math.min(IMAN, Math.max(0, l - CUERPO * 2)); mueve(s, p, dx * m, dz * m); }
  const L = EMPUJE * (burla ? BURLA : 1) * (entreDos ? 0.6 : 1), x = entreDos ? v.k.x1 : o.x, z = entreDos ? v.k.z1 : o.z, a = entreDos ? v.k.a : t; vuela(s, who, o, { x: x + dx * L, z: z + dz * L }, a, i);
  di(s, { h: "pega", key: `h${i}.${q}`, i, j: who, t, x: corta(o.x), z: corta(o.z), burla, agua: v.k.agua });
}
function vuela(s, who, o, meta, a, by) {
  const v = s.players[who], L = Math.hypot(meta.x - o.x, meta.z - o.z) || 1, dx = (meta.x - o.x) / L, dz = (meta.z - o.z) / L; let d = L, choca = -1;
  casaDe(s).forEach((c, j) => { const px = c.x - o.x, pz = c.z - o.z, va = px * dx + pz * dz, n = Math.abs(px * dz - pz * dx); if (va <= 0 || n >= SOLIDO) return; const e = Math.max(0, va - Math.sqrt(SOLIDO * SOLIDO - n * n)); if (e < d) { d = e; choca = j; } });
  let x1 = o.x + dx * d, z1 = o.z + dz * d; const l = Math.hypot(x1, z1), agua = choca < 0 && l > s.r + 0.35, m = agua ? (s.r + 1.6) / l : l > s.r ? s.r / l : 1, b = agua ? (s.r - 0.45) / l : m; if (v.dial) { v.dial = false; suelta(s, o.x + dx * Math.min(0.6, d), o.z + dz * Math.min(0.6, d), a); }
  v.tiro = null; v.rie = 0; v.w = null; v.k = { x0: corta(o.x), z0: corta(o.z), x1: corta(x1 * m), z1: corta(z1 * m), a, u: a + (agua ? AGUA : MAREO), agua, by, ...(choca >= 0 && d >= CUERPAZO && choca !== by ? { choca } : {}) }; v.x = corta(x1 * b); v.z = corta(z1 * b); v.t = v.k.u; v.inm = v.k.u + INMUNE;
}
/** El Dial queda tirado ahí cerca. */
function suelta(s, x, z, t) { const l = Math.hypot(x, z), m = l > s.r - 0.4 ? (s.r - 0.4) / l : 1, o = rodea(x * m, z * m, s); s.diales.push({ id: s.sig === undefined ? -1 : s.sig++, m: 1, x: corta(o.x), z: corta(o.z), at: Math.ceil((t + 450) / PASO) * PASO, cae: null }); }
/** Se cae un pedazo del castillo de `j`. Regresa cuánto se cayó de verdad. */
function tumba(s, i, j, cuanto, t, como, key) {
  const v = s.players[j]; if (t < v.prot) return 0; const antes = metros(v), queda = Math.max(0, v.h - cuanto); v.h = queda; const n = antes - metros(v); v.score = metros(v); v.desde = t; v.perdio += n; if (s.players[i] && i !== j) s.players[i].malo += n;
  di(s, { h: "tumba", key, i, j, v: n, t, como }); return n;
}
/** Los golpes al aire que siguen vivos: si alguien se cruza, le dan. */
function sigue(s, t) { s.players.forEach((p, i) => { if (!p.w || p.w.v >= 0 || t > p.w.a + ACTIVO || !vivo(p) || tirado(p, t)) return; const who = alcance(s, i, t); if (who >= 0) dale(s, i, who, t, p.w.q); }); }

// ---------- Construir ----------
/** Está junto a su castillo. */
export const enObra = (s, i, t) => { const p = s.players[i]; return lejos(donde(p, t, s), casaDe(s)[i]) <= OBRA; };
export const puedeObrar = (s, i, t) => libre(s.players[i], t) && t >= s.players[i].o + PALA - 15 && enObra(s, i, t);
function obra(s, i, t, q) {
  const p = s.players[i]; if (!puedeObrar(s, i, t)) return; const c = casaDe(s)[i]; clava(s, p, t); p.f = rumbo(c.x - p.x, c.z - p.z); p.o = t; p.t = Math.max(p.t, t + PALA * 0.7); const antes = metros(p), piso = Math.floor(antes / PISO);
  if (p.dial) { p.dial = false; p.h += DIAL_SUBE; di(s, { h: "dial", key: `d${i}.${q}`, i, v: DIAL_SUBE, t }); } else p.h += sube(s, p, t);
  p.h = Math.round(p.h * 1e4) / 1e4; p.max = Math.max(p.max, p.h); const m = metros(p); if (m !== antes) { p.score = m; p.desde = t; } if (Math.floor(m / PISO) > piso) di(s, { h: "piso", key: `p${i}.${q}`, i, v: Math.floor(m / PISO), t });
}

// ---------- La cuenta ----------
function pasa(s, t) {
  trae(s, t); const n = s.players.length, listo = s.players.map((p) => vivo(p) && !tirado(p, t)), casas = casaDe(s);
  for (const [i, p] of s.players.entries()) if (listo[i] && p.d >= 0 && t > p.t) { const o = donde(p, t, s); if (casas.some((c) => lejos(o, c) < SOLIDO + 0.002) || Math.hypot(o.x, o.z) > s.r - 0.002) clava(s, p, t); }
  for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { // los cuerpos chocan: el que camina se detiene casi todo, el que está parado cede un poquito
    if (!listo[i] || !listo[j]) continue; const a = s.players[i], b = s.players[j], A = donde(a, t, s), B = donde(b, t, s); let dx = B.x - A.x, dz = B.z - A.z; const l = Math.hypot(dx, dz); if (l >= CUERPO * 2 - 0.001) continue;
    if (l < 0.001) { const h = hacia((i * 7 + j * 3) % RUMBOS); dx = h.x; dz = h.z; } else { dx /= l; dz /= l; }
    const wa = a.d >= 0 && t > a.t ? 1 : CEDE, wb = b.d >= 0 && t > b.t ? 1 : CEDE, sep = Math.min(CUERPO * 2 - l, SEPARA), ka = (sep * wa) / (wa + wb), kb = sep - ka; clava(s, a, t); clava(s, b, t); mueve(s, a, -dx * ka, -dz * ka); mueve(s, b, dx * kb, dz * kb);
  }
  sigue(s, t);
  s.players.forEach((p, i) => { // el que venía volando se estrella contra el castillo
    if (p.k?.choca !== undefined && t >= p.k.a + VUELO) { const j = p.k.choca; delete p.k.choca; tumba(s, p.k.by, j, PISO, t, "cuerpo", `c${i}.${Math.round(p.k.a)}`); }
    if (p.tiro && t >= p.tiro.u) { const { j, q } = p.tiro, x = p.dial; p.tiro = null; if (tumba(s, i, j, x ? DIAL_TUMBA : PISO, t, x ? "dial" : "pata", `z${i}.${q}`)) { p.dial = false; p.rie = t + RISA; p.t = Math.max(p.t, p.rie); } }
  });
  for (let c = s.diales.length - 1; c >= 0; c--) { const q = s.diales[c]; if (q.at > t) continue; let who = -1, best = AGARRA; for (let i = 0; i < n; i++) { const p = s.players[i]; if (!vivo(p) || tirado(p, t) || p.dial) continue; const l = lejos(donde(p, t, s), q); if (l < best) { best = l; who = i; } } if (who < 0) continue; s.diales.splice(c, 1); s.players[who].dial = true; di(s, { h: "agarra", key: `a${who}.${q.id}.${q.m}.${Math.round(q.at)}`, i: who, t, x: q.x, z: q.z }); }
  for (const b of s.rayos) if (b.u === t) { s.players.forEach((p, i) => { if (!vivo(p) || tirado(p, t) || t < p.inm) return; const o = donde(p, t, s); if (lejos(o, b) > RAYO - 0.05) return; if (p.dial) { p.dial = false; suelta(s, o.x, o.z, t); } clava(s, p, t); p.tiro = null; p.rie = 0; p.k = { x0: corta(o.x), z0: corta(o.z), x1: corta(o.x), z1: corta(o.z), a: t, u: t + TOSTADO, agua: false, by: -1, rayo: true }; p.x = p.k.x1; p.z = p.k.z1; p.t = p.k.u; p.inm = p.k.u + INMUNE; di(s, { h: "tostado", key: `e${b.id}.${i}`, i: -1, j: i, t, x: corta(o.x), z: corta(o.z) }); }); di(s, { h: "rayo", key: `y${b.id}`, i: -1, t, x: b.x, z: b.z }); }
  if (s.rayos.length) s.rayos = s.rayos.filter((b) => b.u > t); if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
  s.players.forEach((p, i) => { if (p.vuelve && !p.in && p.regresa && t >= p.regresa) { p.in = true; casa(s, i, t); p.prot = Math.max(p.prot, t + 1500); di(s, { h: "vuelve", key: `v${i}`, i, t }); } });
}
/** Lo de una persona, a su hora. */
function hace(s, m) { const p = s.players[m.i]; if (!vivo(p)) return; if (m.d !== p.d) { clava(s, p, m.t); p.d = m.d; } if (m.d >= 0 && !p.tiro && !riendo(p, m.t)) p.f = m.d; if (m.g === 1) pega(s, m.i, m.t, m.q, m.v); if (m.g === 2) obra(s, m.i, m.t, m.q); }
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
  const p = s.players[seat], llega = p?.vuelve && !p.in && p.regresa ? Math.ceil(p.regresa / PASO) * PASO + 1 : 0; // quien ya regresó en su pantalla aquí todavía no, y sus primeros pasos sí valen
  if (!p || s.phase !== "play" || !(vivo(p) || (llega && now >= llega)) || now < s.wait - 400 || now >= s.until + GRACIA) return false;
  if (!Number.isInteger(data?.q) || data.q <= p.q || data.q > p.q + 5000 || !Number.isInteger(data.d) || data.d < -1 || data.d >= RUMBOS) return false;
  cuenta(s, now - GRACIA); const ultima = s.cola.reduce((t, m) => (m.i === seat ? Math.max(t, m.t) : t), 0), t = Math.round(Math.max(Math.ceil(s.ya), s.wait, llega, ultima, Math.min(now, Math.max(now - ATRAS, Number(data.t) || now)))); if (t > s.until || s.cola.length > 200) return false;
  p.q = data.q; const g = data.g === 1 || data.g === 2 ? data.g : 0; forma(s, { i: seat, q: data.q, t, d: data.d, ...(g ? { g } : {}), ...(g === 1 && Number.isInteger(data.v) && s.players[data.v] ? { v: data.v } : {}) }); s.jugado = true; return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases ----------
export function wakeAt(s) { if (s.over) return null; return s.phase === "play" ? Math.min(s.foto, s.until + GRACIA) : s.until; } // el estado completo, a hora fija
function empieza(s, now) {
  const c = NIVEL[s.level]; s.phase = "play"; s.at = s.ya = now; s.wait = 0; s.foto = now + LATIDO; s.cola = []; s.diales = []; s.rayos = []; s.hechos = []; s.players.forEach((p, i) => { casa(s, i, now); p.inm = now + 1500; });
  s.until = Math.ceil((now + c.dura * 1000) / PASO) * PASO; s.proxDial = now + 7000 + Math.round(next(s) * 2500); s.proxRayo = now + entre(s, Math.max(9, c.rayo));
}
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") return empieza(s, now);
  if (s.phase === "play") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now < s.until + GRACIA) return; cuenta(s, s.until); s.phase = "fin"; s.at = now; s.until = now + FIN; s.cola = []; s.diales = []; s.rayos = []; for (const p of s.players) { if (p.in && !tirado(p, now)) clava(s, p, s.ya); p.d = -1; p.tiro = null; p.dial = false; } return; }
  for (const p of s.players) p.vuelve = false; s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt); if (s.phase !== "play") { s.at += d; s.until += d; s.ya += d; for (const p of s.players) { p.t += d; p.inm += d; if (p.k) { p.k.a += d; p.k.u += d; } } return; }
  cuenta(s, pausedAt); const k = now + SIGUE - pausedAt; s.cola = []; const alPaso = (t) => Math.ceil(t / PASO) * PASO;
  s.players.forEach((p, i) => {
    clava(s, p, pausedAt); if (p.vuelve && !p.in && p.dial) { p.dial = false; suelta(s, p.x, p.z, pausedAt); } p.d = -1; for (const q of ["t", "g", "o", "inm", "rie", "prot", "desde"]) if (p[q]) p[q] += k; if (p.k) { p.k.a += k; p.k.u += k; } if (p.w) p.w.a += k; if (p.tiro) { p.tiro.a += k; p.tiro.u = alPaso(p.tiro.u + k); }
    if (p.vuelve && !p.in && !p.regresa) { p.regresa = now + SIGUE + REGRESA; casa(s, i, now); p.prot = p.regresa + 1500; } else if (p.regresa && !p.in) p.regresa += k;
  });
  for (const q of s.diales) { q.at += k; if (q.cae) q.cae += k; } for (const b of s.rayos) { b.a += k; b.u = alPaso(b.u + k); } for (const h of s.hechos) h.t += k;
  s.at += k; s.until = alPaso(s.until + k); s.proxDial += k; s.proxRayo += k; s.ya = s.wait = now + SIGUE; s.foto = s.wait + LATIDO;
}
/** Los que se quedan siguen jugando, aunque sea uno solo: los que volaron regresan en unos segundos. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar ni lo que viene. Cuando los que volaron ya regresaron, el sacrificio ya no se ve. */
export const view = ({ rng, sig, proxDial, proxRayo, ...s }) => ({ ...s, ...(s.sac?.fin && s.players[s.sac.a].in ? { sac: null, libre: null } : {}) });
/** Del castillo más alto al más chico; con los mismos metros, quien tiró menos; luego, quien llegó primero. */
export const orden = (s) => s.players.map((p, seat) => ({ seat, score: p.score, malo: p.malo, desde: p.desde })).sort((a, b) => b.score - a.score || a.malo - b.malo || a.desde - b.desde || a.seat - b.seat);
export function places(s) { return s.over ? orden(s).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score })) : null; }
/** El villano: quien más metros tiró (−1 = nadie tiró nada, o hay dos iguales). */
export function villano(s) { const top = Math.max(...s.players.map((p) => p.malo)), van = s.players.flatMap((p, i) => (p.malo === top ? [i] : [])); return top > 0 && van.length === 1 ? van[0] : -1; }
