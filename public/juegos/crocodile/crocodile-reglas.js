// Reglas de «Las arenas de Crocodile» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// De 2 a 8 personas en el desierto de Alabasta, sobre 7 piedras de seis lados: la del centro (arena, no es de nadie) y una de cada color de las cartas.
//   · Sale una carta: TODAS las piedras que no son de ese color (también la del centro) se hunden en `aviso` ms. Quien no llegó se hunde con ellas.
//     Mientras una piedra se hunde todavía se puede correr sobre ella, más lento (`HUNDE`). Luego vuelven a subir y sale otro color, cada vez más rápido.
//   · Caminando NUNCA te caes por la orilla: te detiene. Solo te traga la arena si no llegaste a tiempo o si te avientan cuando las demás ya se hundieron.
//   · Un botón: Empujar. Es corto (`EMPUJE`): estorba y, en el momento justo, tira.
//   · Más adelante la arena se come la orilla de la piedra que se salva (`come`): cada vez caben menos.
//   · Difícil y Extremo: las que se hunden salen con otro color (`cambia`). Extremo: a veces la arena tapa los colores y hay que acordarse (`tapa`).
//   · SIEMPRE 3 arenas. +1 a cada quien que siga de pie cada vez que alguien cae; en la última vale DOBLE. GANA QUIEN TENGA MÁS PUNTOS: el marcador es el resultado.
//     Empate en primer lugar = una arena más solo ellos y el último de pie se lleva 1 punto. Si los últimos caen al mismo tiempo, el que estaba más cerca de llegar cuenta como el último (`cerca`).
//   · Sacrificio: los dos que vuelan regresan en la arena que sigue.
//
// Nadie manda su posición: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1, g: 1 = empujar }. La sala lo forma en `cola` y espera `GRACIA` antes de contarlo;
// `cuenta` es la MISMA en la sala y en cada teléfono. El color que sigue (`rng`, `sigue`) nunca sale en `view`: se sabe `PREVIO` ms antes, para que a todos les aparezca a la vez.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "crocodile", MIN = 2, MAX = 8, REGRESAN = true, ARENAS = 3;
export const RUMBOS = 32, VEL = 4.2, HUNDE = 0.6;
/** Las piedras: del centro a la punta y del centro al lado. El centro es la 0; las de color, 1 a 6 alrededor. */
export const LADO = 2.35, APO = (LADO * Math.sqrt(3)) / 2;
const EJES = [30, 90, 150].map((g) => ({ x: Math.cos((g * Math.PI) / 180), z: Math.sin((g * Math.PI) / 180) }));
export const PIEDRAS = [{ x: 0, z: 0 }, ...Array.from({ length: 6 }, (_, i) => { const a = ((30 + i * 60) * Math.PI) / 180; return { x: 2 * APO * Math.cos(a), z: 2 * APO * Math.sin(a) }; })];
/** Cuánto perdona la orilla cuando se hunden · cuánto se quedan abajo · cuánto tardan en verse subir. */
export const PERDONA = 0.2, ABAJO = 1150, SUBE = 420;
/** Empujar: hasta dónde llega enfrente y a los lados, qué tan lejos manda, cuánto vuela, cuánto queda mareado (con el vuelo), cuánto después no lo pueden volver a empujar, cada cuánto se puede. */
export const ALCANCE = 1.6, PEGADO = 1, EMPUJE = 1.4, VUELO = 240, MAREO = 460, INMUNE = 1300, ENFRIA = 2200, QUIETO = 160;
/** La entrada: el desierto con el nombre · Crocodile vuelve todo arena movediza · una jugada de muestra. */
export const TOMAS = { lugar: 2700, crocodile: 3500, muestra: 7600 }, INTRO = TOMAS.lugar + TOMAS.crocodile + TOMAS.muestra;
export const LISTA = 2900, FIN = 2900, EMPATE = 3800, SIGUE = 2600, PRIMERA = 900, CAIDA = 1100;
export const PASO = 50, GRACIA = 160, ATRAS = 420, LATIDO = 400, PREVIO = 450, NUNCA = 3_600_000;
const BORRA = 1800;

/** t0 = ms para llegar en el primer color · dec = qué tanto baja en cada uno · min = lo menos · resp = de descanso, con todo arriba · desde, come, chico = en qué color empieza la arena a
 *  comerse la orilla, cuánto cada vez y hasta dónde · cambia = cada cuántos colores salen con otro color (0 = nunca) · tapa = cada cuánto se tapan (0–1). */
export const NIVEL = {
  1: { t0: 4000, dec: 0.9, min: 1400, resp: 1100, desde: 6, come: 0.1, chico: 0.42, cambia: 0, tapa: 0 },
  2: { t0: 3200, dec: 0.88, min: 1150, resp: 1000, desde: 4, come: 0.1, chico: 0.4, cambia: 0, tapa: 0 },
  3: { t0: 2900, dec: 0.885, min: 1100, resp: 1000, desde: 4, come: 0.12, chico: 0.38, cambia: 2, tapa: 0 },
  4: { t0: 2700, dec: 0.875, min: 1050, resp: 1000, desde: 4, come: 0.12, chico: 0.36, cambia: 2, tapa: 0.35 },
};

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), corta = (n) => Math.round(n * 1000) / 1000, sube = (t) => Math.ceil(t / PASO) * PASO;
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la cámara. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;
export const tirado = (p, t) => Boolean(p.k && t < p.k.u), vuela = (p, t) => Boolean(p.k && t < p.k.a + VUELO), atado = (p, t) => tirado(p, t) || t < p.quieto;
export const depie = (s) => s.players.filter(vivo).length;
/** Cuánto vale cada caída en esta arena. */
export const vale = (s) => (s.duelo ? 0 : s.ronda === ARENAS ? 2 : 1);

// ---------- Las piedras ----------
/** Qué tan afuera está del centro de esa piedra, contra sus lados (menos de `APO` = adentro). */
export const orillaDe = (i, x, z) => Math.max(...EJES.map((e) => Math.abs((x - PIEDRAS[i].x) * e.x + (z - PIEDRAS[i].z) * e.z)));
export const piedraEn = (x, z) => { let b = 0, m = Infinity; for (let i = 0; i < 7; i++) { const l = Math.hypot(x - PIEDRAS[i].x, z - PIEDRAS[i].z); if (l < m) { m = l; b = i; } } return b; };
/** Lo deja dentro de esa piedra (de tamaño `k`). */
function adentro(i, x, z, k = 1) { const m = APO * k, c = PIEDRAS[i]; for (let n = 0; n < 2; n++) for (const e of EJES) { const l = (x - c.x) * e.x + (z - c.z) * e.z; if (l > m) { x -= e.x * (l - m); z -= e.z * (l - m); } else if (l < -m) { x -= e.x * (l + m); z -= e.z * (l + m); } } return { x, z }; }
/** De qué tamaño está la piedra que se salva: la arena le come la orilla mientras corren. */
export function tam(s, t) { const c = s.turno; if (!c || c.k === 1 || t >= c.sube) return 1; return 1 - (1 - c.k) * Math.max(0, Math.min(1, (t - c.de) / (c.cae - c.de))); }
/** Las demás ya no están: 0 = arriba · 1 = se están hundiendo · 2 = ya no hay nada. */
export const fase = (s, t) => { const c = s.turno; return !c || t < c.cae || t >= c.sube ? 0 : t < c.hondo ? 1 : 2; };
/** ¿Está en la que se salva? */
export const salvo = (s, x, z, t, perdona = 0) => Boolean(s.turno) && orillaDe(s.turno.i, x, z) <= APO * tam(s, t) + perdona;
function lleva(s, p, x, z, t) { if (atado(p, p.t) || p.d < 0) return { x: 0, z: 0 }; const h = hacia(p.d), v = VEL * (fase(s, t) === 1 && !salvo(s, x, z, t) ? HUNDE : 1); return { x: h.x * v, z: h.z * v }; }
/** Caminando siempre queda sobre piedra: con todo arriba, cualquiera; si las demás ya se hundieron, la que se salva. */
const pisa = (s, p, x, z, t) => { if (fase(s, t) !== 2) return adentro(piedraEn(x, z), x, z); const o = adentro(s.turno.i, x, z, tam(s, t)); return salvo(s, x, z, t, PERDONA) || salvo(s, p.x, p.z, t, PERDONA) ? o : { x, z }; }; // quien no llegó se queda donde iba: se lo traga la arena
/** ¿Dónde está a esa hora? La misma cuenta para todos. Solo adelanta un poco desde lo último contado (`cuenta` lo va dejando al día cada `PASO`). */
export function donde(s, p, t) {
  if (p.k && t < p.k.a + VUELO) { const u = Math.min(1, Math.max(0, (t - p.k.a) / VUELO)); return { x: p.k.x0 + (p.k.x1 - p.k.x0) * u, z: p.k.z0 + (p.k.z1 - p.k.z0) * u }; }
  if (t <= p.t || s.phase !== "play" || !vivo(p)) return { x: p.x, z: p.z }; const v = lleva(s, p, p.x, p.z, p.t), m = Math.min(t - p.t, 120) / 1000; if (!v.x && !v.z) return { x: p.x, z: p.z }; return pisa(s, p, p.x + v.x * m, p.z + v.z * m, t);
}
function clava(s, p, t) { if (t <= p.t) return; const o = donde(s, p, t); p.x = o.x; p.z = o.z; p.t = t; }

const nuevo = () => ({ in: true, out: null, vuelve: false, score: 0, x: 0, z: 0, t: 0, d: -1, f: 8, k: null, g: 0, w: null, quieto: 0, inm: 0, q: 0, emp: 0, vida: 0, falto: 0 });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, ronda: 0, duelo: 0, wait: 0, foto: 0, ya: now, jugado: false, col: [0, 1, 2, 3, 4, 5], col2: null, turno: null, prox: null, n: 0, cola: [], hechos: [], gano: [], cerca: null, rng: seed >>> 0, sigue: null, players: Array.from({ length: count }, nuevo) };
  coloca(s, now); return s;
}
const di = (s, h) => s.hechos.push(h);
const revuelve = (s, l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
/** Todos a la piedra del centro, en rueda; los colores, en otro orden cada arena. */
function coloca(s, now) {
  const dentro = s.players.flatMap((p, i) => (p.in ? [i] : [])), n = dentro.length, giro = Math.floor(next(s) * n); s.col = revuelve(s, [0, 1, 2, 3, 4, 5]); s.col2 = s.turno = s.prox = s.sigue = null; s.n = 0; s.hechos = []; s.cola = []; s.gano = []; s.cerca = null;
  dentro.forEach((i, k) => { const a = ((k + giro) / n) * Math.PI * 2 + Math.PI / 2, l = n > 5 ? 1.45 : n > 2 ? 1.2 : 0.8; Object.assign(s.players[i], { x: corta(Math.cos(a) * l), z: corta(Math.sin(a) * l), t: now, d: -1, f: 8, k: null, g: 0, w: null, quieto: 0, inm: 0, falto: 0 }); });
}

// ---------- Empujar ----------
export const puede = (p, t) => vivo(p) && !atado(p, t) && t >= p.g + ENFRIA;
/** A quién empujaría: enfrente hasta donde llega, a los lados o atrás solo si está pegado. −1 = a nadie. */
export function alcance(s, seat, t) {
  const p = s.players[seat], o = donde(s, p, t), h = hacia(p.f); let who = -1, best = Infinity;
  s.players.forEach((q, i) => { if (i === seat || !vivo(q) || t < q.inm || tirado(q, t)) return; const a = donde(s, q, t), l = lejos(a, o), frente = l > 0.01 ? ((a.x - o.x) * h.x + (a.z - o.z) * h.z) / l : 1; if (l > (frente > 0.3 ? ALCANCE : PEGADO)) return; const k = l - 0.5 * frente; if (k < best) { best = k; who = i; } });
  return who;
}
function empuja(s, i, t, q) {
  const p = s.players[i], who = alcance(s, i, t); clava(s, p, t); p.g = t; p.quieto = sube(t + QUIETO); p.w = { a: t, v: who };
  if (who < 0) return void di(s, { h: "aire", key: `g${i}.${q}`, i, t }); const v = s.players[who], o = donde(s, v, t); let dx = o.x - p.x, dz = o.z - p.z; const l = Math.hypot(dx, dz), h = hacia(p.f);
  if (l < 0.05) { dx = h.x; dz = h.z; } else { dx = dx / l + h.x * 0.8; dz = dz / l + h.z * 0.8; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; } // hacia donde lo quieras mandar, no solo derecho
  p.f = rumbo(dx, dz); p.emp += 1; const cae = t + VUELO, f = { x: o.x + dx * EMPUJE, z: o.z + dz * EMPUJE }, e = fase(s, cae) === 2 ? f : adentro(piedraEn(f.x, f.z), f.x, f.z); // con todo arriba la orilla lo detiene; si ya no hay nada, sale
  v.k = { x0: corta(o.x), z0: corta(o.z), x1: corta(e.x), z1: corta(e.z), a: t, u: sube(t + MAREO), by: i }; v.x = v.k.x1; v.z = v.k.z1; v.t = cae; v.inm = v.k.u + INMUNE; di(s, { h: "empuja", key: `g${i}.${q}`, i, j: who, t, x: corta(o.x), z: corta(o.z) });
}

// ---------- La cuenta ----------
/** Se los traga la arena: los que caen al mismo tiempo no se dan puntos entre ellos. */
function traga(s, list, t) {
  for (const i of list) { const p = s.players[i], o = donde(s, p, t), by = p.k && t < p.k.u + 500 ? p.k.by : null; p.x = corta(o.x); p.z = corta(o.z); p.t = t; p.d = -1; p.out = t; p.k = null; p.w = null; p.falto = corta(s.turno ? orillaDe(s.turno.i, o.x, o.z) - APO * tam(s, t) : 0); }
  const k = vale(s), n = depie(s); for (const p of s.players) if (vivo(p)) p.score += k * list.length; if (!n && list.length > 1) { s.cerca = [...list].sort((a, b) => s.players[a].falto - s.players[b].falto || a - b)[0]; s.players[s.cerca].score += k * (list.length - 1); }
  for (const i of list) { const p = s.players[i]; di(s, { h: "traga", key: `x${i}.${s.ronda}.${s.duelo}`, i, by: p.k?.by ?? s.cayo?.[i] ?? null, t, x: p.x, z: p.z, n, k }); } s.foto = Math.min(s.foto, t); if (n <= 1) s.until = Math.min(s.until, t + CAIDA);
}
function pasa(s, t) {
  trae(s, t); if (s.prox && t >= s.prox.de) { s.turno = s.prox; s.prox = null; s.n += 1; }
  if (s.turno && t >= s.turno.sube && s.col2) { s.col = s.col2; s.col2 = null; }
  const cae = []; s.players.forEach((p, i) => { if (!vivo(p)) return; clava(s, p, t); if (p.k && t >= p.k.u) p.k = null; if (p.d >= 0 && !atado(p, t)) p.f = p.d; p.vida += PASO; if (fase(s, t) === 2 && !vuela(p, t) && !salvo(s, p.x, p.z, t, PERDONA)) cae.push(i); });
  if (cae.length) { s.cayo = Object.fromEntries(cae.map((i) => [i, s.players[i].k?.by ?? null])); traga(s, cae, t); delete s.cayo; } if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
}
/** Cuánto dura cada color y de qué tamaño queda la piedra. Después de muchos se acaba el mínimo: ninguna arena es para siempre. */
export function ritmo(level, n) { const c = NIVEL[level], extra = n > 10 ? 0.92 ** (n - 10) : 1; return { T: sube(Math.max(c.min, c.t0 * c.dec ** n) * extra), S: sube(Math.max(450, 800 * c.dec ** n)), k: n < c.desde ? 1 : corta(Math.max(c.chico * (n > 11 ? 0.8 : 1), 1 - (n - c.desde + 1) * c.come)) }; }
/** Solo la sala sabe qué color sigue: el teléfono no trae `rng` y se salta esto. */
function trae(s, t) {
  if (s.rng === undefined || depie(s) <= 1) return; const c = NIVEL[s.level], v = s.turno;
  if (v && c.cambia && !s.col2 && s.sigue?.cambia && t >= v.hondo + 200 && t < v.sube) { const l = [0, 1, 2, 3, 4, 5].filter((i) => i !== v.i - 1), otro = revuelve(s, l.map((i) => s.col[i])); s.col2 = [...s.col]; l.forEach((i, k) => (s.col2[i] = otro[k])); s.sigue.cambia = false; s.foto = Math.min(s.foto, t); }
  if (s.prox) return; if (!s.sigue) { const n = s.n, tapa = c.tapa > 0 && n > 1 && next(s) < c.tapa, base = v ? v.sube : s.at; s.sigue = { de: sube(base + (v ? c.resp : PRIMERA) + (tapa ? 900 : 0)), tapa, cambia: c.cambia > 0 && n > 0 && n % c.cambia === 0 }; }
  if (t < s.sigue.de - PREVIO) return;
  const { T, S, k } = ritmo(s.level, s.n), de = Math.max(s.sigue.de, sube(t + 100)); let i; do i = 1 + Math.floor(next(s) * 6); while (v && i === v.i); const cae = de + T, hondo = cae + S; s.prox = { n: s.n, i, c: s.col[i - 1], carta: Math.floor(next(s) * 1000), de, cae, hondo, sube: hondo + ABAJO, k, ...(s.sigue.tapa ? { tapa: true } : {}) }; s.sigue = null; s.foto = Math.min(s.foto, t);
}
/** Lo de una persona, a su hora. */
function hace(s, m) { const p = s.players[m.i]; if (!vivo(p)) return; if (m.d !== p.d) { clava(s, p, m.t); p.d = m.d; } if (m.d >= 0 && !tirado(p, m.t)) p.f = m.d; if (m.g && puede(p, m.t)) empuja(s, m.i, m.t, m.q); }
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
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, ...(data.g === 1 ? { g: 1 } : {}) }); s.jugado = true; return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases: intro → (lista → play → fin) × 3 → over; con empate: empate → play → fin → over ----------
export function wakeAt(s) { if (s.over) return null; if (s.phase !== "play") return s.until; const avisa = s.sigue ? Math.max(s.sigue.de - PREVIO, s.ya + PASO, s.wait + PASO) + GRACIA : Infinity; /* que el color les llegue a tiempo */ return Math.min(s.foto, s.until + GRACIA, avisa); }
const regresa = (s, van) => s.players.forEach((p, i) => { p.in = !van || van.includes(i); p.out = null; p.vuelve = false; });
function lista(s, now) { s.ronda += 1; regresa(s); s.phase = "lista"; s.at = now; s.until = now + LISTA; coloca(s, now); }
function empieza(s, now) { s.phase = "play"; s.at = now; s.ya = now; s.wait = 0; s.foto = now + LATIDO; s.cola = []; s.until = now + NUNCA; for (const p of s.players) p.t = now; if (depie(s) <= 1) s.until = now; }
function acaba(s, now) {
  cuenta(s, s.until); for (const p of s.players) { if (vivo(p)) clava(s, p, s.ya); p.d = -1; p.k = null; } let w = s.players.flatMap((p, i) => (vivo(p) ? [i] : [])); if (!w.length && s.cerca !== null) w = [s.cerca];
  if (s.duelo && w.length) s.players[w[0]].score += 1; s.gano = w; s.phase = "fin"; s.at = now; s.until = now + FIN; s.cola = []; s.prox = s.sigue = null;
}
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return lista(s, now); if (s.phase === "lista" || s.phase === "empate") return empieza(s, now);
  if (s.phase === "play") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now >= s.until + GRACIA) acaba(s, now); return; }
  if (!s.duelo && s.ronda < ARENAS) return lista(s, now);
  const top = Math.max(...s.players.map((p) => p.score)), van = s.players.flatMap((p, i) => (p.score === top ? [i] : []));
  if (!s.duelo && s.jugado && van.length > 1) { s.duelo = 1; s.espera = null; regresa(s, van); s.phase = "empate"; s.at = now; s.until = now + EMPATE; return coloca(s, now); }
  regresa(s); s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`). */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => { for (const p of s.players) { for (const q of ["t", "g", "quieto", "inm"]) if (p[q]) p[q] += k; if (p.out !== null) p.out += k; if (p.k) { p.k.a += k; p.k.u += k; } if (p.w) p.w.a += k; } for (const c of [s.turno, s.prox]) if (c) for (const q of ["de", "cae", "hondo", "sube"]) c[q] += k; if (s.sigue) s.sigue.de += k; for (const h of s.hechos) h.t += k; s.at += k; s.until += k; s.ya += k; };
  if (s.phase !== "play") return corre(d); cuenta(s, pausedAt); const k = sube(d + SIGUE); s.cola = []; for (const p of s.players) { if (vivo(p)) clava(s, p, Math.min(pausedAt, s.until)); p.d = -1; } corre(k); s.wait = s.ya; s.foto = s.wait + LATIDO; if (depie(s) <= 1) s.until = Math.min(s.until, s.wait + 300);
}
/** Si solo queda una persona se acaba esa arena; los que volaron regresan en la que sigue. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar ni lo que viene. */
export const view = ({ rng, sigue, ...s }) => s;
/** Lugares: más puntos, nada más; con los mismos, quien aguantó más tiempo de pie en toda la partida. */
export function places(s) { if (!s.over) return null; return s.players.map((p, seat) => ({ seat, score: p.score, vida: p.vida })).sort((a, b) => b.score - a.score || b.vida - a.vida || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score })); }
