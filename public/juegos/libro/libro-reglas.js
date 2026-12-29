// Reglas de «El libro de Mont-d'Or» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es la mecánica de Booksquirm (Mario Party 4 y Superstars), con sus tiempos medidos. De 2 a 8 personas paradas sobre un libro gigante abierto:
//   · Atrás hay otra página parada. Cae hacia la cámara y aplasta a todos, menos a quien esté donde la página trae un HOYO. Luego cae la que sigue, cada vez más rápido.
//   · Cada página son 6 cuadros (2 filas × 3 columnas): texto (macizo), dibujo (la misma figura, pero sin hoyo) u hoyo (sol, luna o estrella). Al principio trae 3 hoyos, luego 2 y al final 1.
//   · Al caer se voltea: lo de ARRIBA de la página cae ADELANTE (cerca de la cámara) y lo de abajo cae atrás. Ese es el chiste del juego.
//   · Un solo control: caminar. Los cuerpos son macizos: caminando contra alguien lo vas empujando. Caben varios en un hoyo, pero no todos.
//   · 3 libros. +1 a cada quien que siga de pie cada vez que alguien queda aplastado; en el último vale DOBLE. GANA QUIEN TENGA MÁS PUNTOS: el marcador es el resultado.
//     Los que aplasta la misma página quedan iguales. Empate en primer lugar = un libro más solo ellos; si ahí caen juntos, gana quien estaba más cerca de un hoyo (`cerca`).
//   · Sacrificio: los dos que vuelan regresan en el libro que sigue.
//   · Maldad (solo si el dueño la prende): un botón de Empujar. Ver `ALCANCE`.
//
// Nadie manda su posición: el teléfono manda { q: número, t: hora, d: rumbo 0–31 o −1 } (con maldad, también { g: 1, v: a quién le dio en su pantalla }). La sala lo forma en `cola` y espera `GRACIA` antes de contarlo; `cuenta` es la MISMA en la sala y en cada
// teléfono. Las páginas que ya se ven (la que cae y las paradas atrás, que se asoman por los hoyos) van en `pags`; el azar (`rng`) nunca sale en `view`.
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "libro", MIN = 2, MAX = 8, REGRESAN = true, LIBROS = 3;
/** Cruzar un cuadro toma ~0.65 s y de una esquina a la otra ~1.45 s, como en el original. `CUERPO` = medio cuerpo: dos no caben más cerca que el doble. */
export const RUMBOS = 32, VEL = 4.3, CUERPO = 0.36;
/** La página: 3 columnas de `CW` por 2 filas de `CH`. La bisagra está atrás (z = −HONDO/2); x a la derecha, z hacia la cámara. */
export const CW = 2.7, CH = 3.3, ANCHO = CW * 3, HONDO = CH * 2, ORILLA = 0.3;
/** Cuánto perdona la orilla de un hoyo (de centro a orilla): medio cuerpo afuera todavía se salva. */
export const PERDONA = 0.26;
/** La entrada: la biblioteca con el nombre · Mont-d'Or abre su libro · una jugada de muestra. */
export const TOMAS = { lugar: 2700, montdor: 3500, muestra: 7300 }, INTRO = TOMAS.lugar + TOMAS.montdor + TOMAS.muestra;
export const LISTA = 3000, FIN = 2900, EMPATE = 3900, SIGUE = 2600, PRIMERA = 700, CAIDA = 1500;
export const PASO = 50, GRACIA = 160, ATRAS = 420, LATIDO = 400, NUNCA = 3_600_000, ADELANTE = 4;
const BORRA = 1800;
/**
 * Maldad (dueño 2026-12-28, `options.maldad`; apagada = el juego de siempre, sin un solo dato de más): un botón de Empujar, para sacar a alguien del hoyo justo
 * cuando cae la página. Es el mismo empujón de La estampida: enfrente llega `ALCANCE` y pegaditos `PEGADO`; manda `EMPUJE` más allá en `VUELO` ms, cada `ENFRIA`, y a
 * quien empujaron no se le puede empujar otra vez en `INMUNE`. Si se empujan entre sí casi a la vez, cuentan los dos (`CHOQUE`). `CULPA` = si te atrapa la página
 * poco después de que te empujaron, se dice quién fue.
 */
export const ALCANCE = 1.7, PEGADO = 1.15, FRENTE = 0.2, EMPUJE = 1.7, VUELO = 250, INMUNE = 900, ENFRIA = 1300, AMAGO = 130, TOLERA = 0.6, CHOQUE = 160, CULPA = 1400;

/** ms entre una página y la que sigue, medidos del original (Superstars). De ahí en adelante, 3.5 % más corto cada vez. */
const TIEMPOS = [4900, 4900, 4400, 3900, 3600, 3300, 3000, 2850, 2700, 2500, 2400, 2350, 2150, 2100, 2050];
/** k = por cuánto se multiplican esos tiempos · min = lo menos · tres, dos = hasta qué página trae 3 y 2 hoyos (luego 1). Normal = el original. */
export const NIVEL = { 1: { k: 1.2, min: 1500, tres: 10, dos: 17 }, 2: { k: 1, min: 850, tres: 8, dos: 14 }, 3: { k: 0.86, min: 800, tres: 6, dos: 10 }, 4: { k: 0.76, min: 750, tres: 4, dos: 7 } };
/** Cada libro empieza ya más rápido que el anterior: a qué página «del original» equivale su primera. */
export const ARRANCA = [0, 2, 4], DUELO = 6;

const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; let t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const corta = (n) => Math.round(n * 1000) / 1000, sube = (t) => Math.ceil(t / PASO) * PASO, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** Rumbo → hacia dónde. 0 = a la derecha, 8 = hacia la cámara. */
export const hacia = (d) => { const a = (d / RUMBOS) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a) }; };
export const rumbo = (x, z) => ((Math.round((Math.atan2(z, x) / (Math.PI * 2)) * RUMBOS) % RUMBOS) + RUMBOS) % RUMBOS;
export const vivo = (p) => p.in && p.out === null;
export const depie = (s) => s.players.filter(vivo).length;
/** Cuánto vale cada aplastado en este libro. */
export const vale = (s) => (s.duelo ? 0 : s.ronda === LIBROS ? 2 : 1);

// ---------- La página ----------
/** Los cuadros van de 0 a 5: 0–2 la fila de ABAJO de la página parada (cae atrás), 3–5 la de ARRIBA (cae adelante). Aquí, su centro ya en el piso. */
export const centro = (c) => ({ x: ((c % 3) - 1) * CW, z: c < 3 ? -CH / 2 : CH / 2 });
/** Qué trae un cuadro: 0–5 texto · 10, 11, 12 dibujo · 20, 21, 22 hoyo (sol, luna, estrella). */
export const esHoyo = (q) => q >= 20, figura = (q) => q % 10, hoyos = (g) => g.c.flatMap((q, c) => (esHoyo(q) ? [c] : []));
/** Las tres figuras, como polígonos. «Arriba» en la página parada es +y; ya en el piso, +y es hacia la cámara. Con esto MISMO se dibujan y se cuentan. */
export const FIGURAS = [
  Array.from({ length: 60 }, (_, i) => { const a = (i / 60) * Math.PI * 2, r = 1.12 + 0.07 * Math.cos(a * 12); return [r * Math.cos(a), r * Math.sin(a)]; }), // el sol: una galleta de orilla ondulada
  (() => { const R = 1.22, r = 0.84, cx = 0.8, cy = 0.27, p = [], d = Math.hypot(cx, cy), base = Math.atan2(cy, cx), a = Math.acos((R * R + d * d - r * r) / (2 * R * d)), b = Math.acos((r * r + d * d - R * R) / (2 * r * d)); for (let i = 0; i <= 34; i++) { const g = base + a + ((Math.PI * 2 - 2 * a) * i) / 34; p.push([R * Math.cos(g), R * Math.sin(g)]); } for (let i = 1; i < 26; i++) { const g = base + Math.PI + b - (2 * b * i) / 26; p.push([cx + r * Math.cos(g), cy + r * Math.sin(g)]); } return p.map(([x, y]) => [x + 0.02, y]); })(), // la luna: un cuernito
  Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? 0.72 : 1.32; return [r * Math.cos(a), r * Math.sin(a) - 0.06]; }), // la estrella, gordita
];
/** Dónde pararse en cada una: la luna es más gorda de un lado. */
export const EN_MEDIO = [[0, 0], [-0.62, -0.2], [0, 0]];
/** Qué tan afuera de esa figura está el punto (0 = adentro) y por dónde se entra más cerca. */
function fuera(f, x, y) {
  const p = FIGURAS[f]; let dentro = false, best = Infinity, bx = 0, by = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[j], [cx, cy] = p[i]; if (cy > y !== ay > y && x < ((ax - cx) * (y - cy)) / (ay - cy) + cx) dentro = !dentro;
    const dx = cx - ax, dy = cy - ay, k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1), qx = ax + dx * k, qy = ay + dy * k, l = (x - qx) ** 2 + (y - qy) ** 2; if (l < best) { best = l; bx = qx; by = qy; }
  }
  return dentro ? { l: 0, x, y } : { l: Math.sqrt(best), x: bx, y: by };
}
/** El hoyo más cercano de esa página: qué tan afuera está (0 = adentro), cuál es y por dónde se entra. */
export function hoyoCerca(g, x, z) { let b = { l: Infinity, c: -1, x, z }; for (const c of hoyos(g)) { const o = centro(c), q = fuera(figura(g.c[c]), x - o.x, z - o.z); if (q.l < b.l) b = { l: q.l, c, x: o.x + q.x, z: o.z + q.y }; } return b; }
export const salvo = (g, x, z) => hoyoCerca(g, x, z).l <= PERDONA;
/** Cómo va cayendo: 0 = parada · 1 = ya cayó. Se inclina despacio y al final se viene de golpe (a 45° cuando le falta un octavo). */
export function cayendo(g, t) { const u = clamp((t - g.de) / (g.cae - g.de), 0, 1); return 0.1 * u + 0.9 * u ** 6; }
/** Cuánto tarda la página número `n` de ese libro, desde que cae la anterior. */
export function periodo(level, n) { const c = NIVEL[level], u = TIEMPOS.length - 1; return Math.max(c.min, (n <= u ? TIEMPOS[n] : TIEMPOS[u] * 0.965 ** (n - u)) * c.k); }
export const cuantos = (level, n) => (n < NIVEL[level].tres ? 3 : n < NIVEL[level].dos ? 2 : 1);

// ---------- Caminar ----------
const LX = ANCHO / 2 + ORILLA - 0.1, LZ = HONDO / 2 + ORILLA - 0.1, dentroX = (x) => clamp(x, -LX, LX), dentroZ = (z) => clamp(z, -LZ, LZ);
const quiere = (p) => { if (p.k) return { x: (p.k.x * EMPUJE * 1000) / VUELO, z: (p.k.z * EMPUJE * 1000) / VUELO }; if (p.d < 0 || p.t < p.quieto) return { x: 0, z: 0 }; const h = hacia(p.d); return { x: h.x * VEL, z: h.z * VEL }; };
/** ¿Dónde está a esa hora? Para dibujar: adelanta un poco desde lo último contado, con lo que de verdad avanzó (`e`: menos si va empujando a alguien). */
export function donde(s, p, t) { if (t <= p.t || s.phase !== "play" || !vivo(p)) return { x: p.x, z: p.z }; const v = p.e ?? quiere(p), m = Math.min(t - p.t, 120) / 1000; return { x: dentroX(p.x + v.x * m), z: dentroZ(p.z + v.z * m) }; }
function clava(p, t) { if (t <= p.t) return; const v = quiere(p), m = (t - p.t) / 1000; p.x = dentroX(p.x + v.x * m); p.z = dentroZ(p.z + v.z * m); p.t = t; }
/** Nadie se encima: el que camina contra otro lo va empujando y avanza a la mitad. */
function choca(s) {
  const l = s.players.filter(vivo); for (let n = 0; n < 3; n++) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const a = l[i], b = l[j]; let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d >= CUERPO * 2) continue; if (d < 1e-4) { dx = Math.cos(i * 2 + j); dz = Math.sin(i * 2 + j); d = 1; }
    const m = (CUERPO * 2 - Math.min(d, CUERPO * 2)) / 2 / d; a.x = dentroX(a.x - dx * m); a.z = dentroZ(a.z - dz * m); b.x = dentroX(b.x + dx * m); b.z = dentroZ(b.z + dz * m);
  }
}

// ---------- El empujón (solo con maldad) ----------
const volando = (p, t) => Boolean(p.k && t < p.k.u), apenas = (p, t) => Boolean(p.k && t - p.k.a <= CHOQUE), lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const puede = (s, p, t) => Boolean(s.maldad) && vivo(p) && (!volando(p, t) || apenas(p, t)) && t >= p.g + ENFRIA;
/** A quién le daría: enfrente hasta donde llega; a los lados y atrás, solo si está pegado. `v` = a quién le dio en la pantalla de quien empujó: ese manda. −1 = a nadie. */
export function alcance(s, seat, t, v = -1, f = s.players[seat].f) {
  const p = s.players[seat], o = donde(s, p, t), h = hacia(f); let who = -1, best = Infinity;
  s.players.forEach((q, i) => {
    if (i === seat || !vivo(q) || ((t < q.inm || volando(q, t)) && !(i === v && apenas(q, t)))) return; const a = donde(s, q, t), l = lejos(a, o), frente = l > 0.01 ? ((a.x - o.x) * h.x + (a.z - o.z) * h.z) / l : 1;
    if (l > (frente > FRENTE ? ALCANCE : PEGADO) + (i === v ? TOLERA : 0)) return; const k = l - 0.5 * frente - (i === v ? 9 : 0); if (k < best) { best = k; who = i; }
  });
  return who;
}
function empuja(s, i, t, q, v) {
  const p = s.players[i], who = alcance(s, i, t, v); clava(p, t); p.g = t; p.quieto = t + AMAGO; p.e = null; p.w = { a: t, v: who }; if (who < 0) return void di(s, { h: "aire", key: `g${i}.${q}`, i, t });
  const o = s.players[who], h = hacia(p.f); clava(o, t); let dx = o.x - p.x, dz = o.z - p.z; const l = Math.hypot(dx, dz) || 1; dx = dx / l + h.x * 0.9; dz = dz / l + h.z * 0.9; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; // hacia donde lo quieras mandar
  p.f = rumbo(dx, dz); const u = apenas(o, t) ? o.k.u : sube(t + VUELO); o.k = { a: t, u, x: corta(dx), z: corta(dz), by: i }; o.e = null; o.inm = u + INMUNE; o.por = { i, t }; di(s, { h: "empuja", key: `g${i}.${q}`, i, j: who, t, x: corta(o.x), z: corta(o.z) });
}

const nuevo = () => ({ in: true, out: null, vuelve: false, score: 0, x: 0, z: 0, t: 0, d: -1, f: 8, e: null, q: 0, pg: 0, vida: 0, falto: 0 });
/** Lo que se le agrega a cada quien con maldad: g = su último empujón · w = para dibujarlo · k = lo van empujando · inm = hasta cuándo no le pueden dar · quieto = mientras empuja no camina · por = quién le dio · mal = a cuántos sacó del hoyo. */
const malo = () => ({ g: -9e9, w: null, k: null, inm: 0, quieto: 0, por: null });
export function create(count, seed, now, options) {
  const level = NIVEL[options?.level] ? options.level : 2;
  const s = { phase: "intro", at: now, until: now + INTRO, over: false, level, ronda: 0, duelo: 0, wait: 0, foto: 0, ya: now, jugado: false, pags: [], piso: [[0, 1, 2, 3, 4, 5], [2, 3, 4, 5, 0, 1]], n: 0, sig: 1, cola: [], hechos: [], gano: [], cerca: null, juntos: 0, rng: seed >>> 0, players: Array.from({ length: count }, nuevo) };
  if (options?.maldad === true) { s.maldad = true; for (const p of s.players) Object.assign(p, malo(), { mal: 0 }); } coloca(s, now); return s;
}
const di = (s, h) => s.hechos.push(h);
const revuelve = (s, l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
/** Todos en medio del libro, en rueda. */
function coloca(s, now) {
  const dentro = s.players.flatMap((p, i) => (p.in ? [i] : [])), n = dentro.length, giro = Math.floor(next(s) * n); s.pags = []; s.n = 0; s.sig = 1; s.hechos = []; s.cola = []; s.gano = []; s.cerca = null; s.juntos = 0; s.piso = [revuelve(s, [0, 1, 2, 3, 4, 5]), revuelve(s, [0, 1, 2, 3, 4, 5])];
  dentro.forEach((i, k) => { const a = ((k + giro) / n) * Math.PI * 2 + (n === 2 ? 0 : Math.PI / 2), l = n > 5 ? 1.7 : n > 2 ? 1.35 : 0.95; Object.assign(s.players[i], { x: corta(Math.cos(a) * l * 1.15), z: corta(Math.sin(a) * l), t: now, d: -1, f: 8, e: null, pg: 0, falto: 0 }, s.maldad ? malo() : null); });
}

// ---------- La cuenta ----------
/** Solo la sala sabe qué páginas siguen: el teléfono no trae `rng` y se salta esto. Siempre hay `ADELANTE` listas, para que por los hoyos se vea la de atrás. */
function trae(s) {
  if (s.rng === undefined) return; while (s.pags.length < ADELANTE) {
    const g = s.pags.at(-1), n = s.sig++, m = n - 1 + (s.duelo ? DUELO : ARRANCA[s.ronda - 1] ?? 0), k = cuantos(s.level, m), T = periodo(s.level, m); let orden, donde0; const antes = g ? hoyos(g).join() : "";
    do { orden = revuelve(s, [0, 1, 2, 3, 4, 5]); donde0 = orden.slice(0, k).sort((a, b) => a - b).join(); } while (donde0 === antes); // nunca basta con quedarse parado
    const falsos = Math.min(6 - k, 1 + Math.floor(next(s) * 3)), c = Array(6); orden.forEach((q, i) => { c[q] = i < k ? 20 + Math.floor(next(s) * 3) : i < k + falsos ? 10 + Math.floor(next(s) * 3) : Math.floor(next(s) * 6); });
    const base = g ? g.cae : sube(s.at + PRIMERA), de = g ? base + sube(clamp(T * 0.1, 100, 400)) : base; s.pags.push({ n, de, cae: g ? sube(base + T) : sube(base + Math.min(3300 * NIVEL[s.level].k, T * 0.86)), c });
  }
}
/** Cayó la página: quien no estaba en un hoyo queda atrapado en ella. Los que caen con la misma página no se dan puntos entre ellos. */
function aterriza(s, t) {
  const g = s.pags.shift(), list = []; s.n = g.n; s.piso = [g.c, s.piso[0]]; s.foto = Math.min(s.foto, t);
  s.players.forEach((p, i) => { if (!vivo(p)) return; const h = hoyoCerca(g, p.x, p.z); if (h.l > PERDONA) return list.push(i); p.vida += 1; if (h.l > 0) { p.x = corta(h.x); p.z = corta(h.z); } });
  di(s, { h: "cae", key: `p${s.ronda}.${s.duelo}.${g.n}`, t, n: g.n }); if (!list.length) return;
  for (const i of list) { const p = s.players[i]; p.falto = corta(hoyoCerca(g, p.x, p.z).l); p.d = -1; p.e = null; p.out = t; p.pg = g.n; }
  const k = vale(s), n = depie(s); for (const p of s.players) if (vivo(p)) p.score += k * list.length; if (!n) { s.cerca = [...list].sort((a, b) => s.players[a].falto - s.players[b].falto || a - b)[0]; s.juntos = list.length; }
  for (const i of list) { const p = s.players[i], por = p.por && t - p.por.t <= CULPA ? p.por.i : -1; if (por >= 0) s.players[por].mal += 1; if (s.maldad) p.k = null; di(s, { h: "aplasta", key: `x${i}.${s.ronda}.${s.duelo}`, i, t, x: p.x, z: p.z, n, k, ...(por >= 0 ? { por } : {}) }); } if (n <= 1) s.until = Math.min(s.until, t + CAIDA);
}
function pasa(s, t) {
  trae(s); const antes = s.players.map((p) => [p.x, p.z, p.t, Boolean(p.k) || p.t < p.quieto]); /* a quien van empujando (o empuja) no se le mide el paso */ for (const p of s.players) if (vivo(p)) { clava(p, t); if (p.d >= 0 && !p.k) p.f = p.d; if (p.k && t >= p.k.u) p.k = null; } choca(s);
  s.players.forEach((p, i) => { if (vivo(p)) { const m = (t - antes[i][2]) / 1000; p.e = m > 0.02 && !antes[i][3] ? { x: corta((p.x - antes[i][0]) / m), z: corta((p.z - antes[i][1]) / m) } : null; } });
  if (s.pags.length && t >= s.pags[0].cae) { aterriza(s, t); trae(s); } if (s.hechos.length) s.hechos = s.hechos.filter((h) => h.t > t - BORRA);
}
/** Lo de una persona, a su hora. */
function hace(s, m) { const p = s.players[m.i]; if (!vivo(p)) return; if (m.d !== p.d) { clava(p, m.t); p.d = m.d; p.e = null; } if (m.d >= 0) p.f = m.d; if (m.g && puede(s, p, m.t)) empuja(s, m.i, m.t, m.q, m.v); }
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
  p.q = data.q; forma(s, { i: seat, q: data.q, t, d: data.d, ...(s.maldad && data.g === 1 ? { g: 1, ...(Number.isInteger(data.v) && s.players[data.v] ? { v: data.v } : {}) } : {}) }); s.jugado = true; return true;
}
/** Basta con decirles a todos lo que hizo: cada teléfono lo cuenta igual que la sala. */
export const ligero = (s, seat, data) => { const m = s.cola.findLast((q) => q.i === seat && q.q === data.q); return m ? { m } : null; };

// ---------- Las fases: intro → (lista → play → fin) × 3 → over; con empate: empate → play → fin → over ----------
export function wakeAt(s) { if (s.over) return null; if (s.phase !== "play") return s.until; return Math.min(s.foto, s.until + GRACIA, s.pags.length ? s.pags[0].cae + GRACIA : Infinity); } // en cuanto cae una página, que todos sepan
const regresa = (s, van) => s.players.forEach((p, i) => { p.in = !van || van.includes(i); p.out = null; p.vuelve = false; });
function lista(s, now) { s.ronda += 1; regresa(s); s.phase = "lista"; s.at = now; s.until = now + LISTA; coloca(s, now); }
function empieza(s, now) { s.phase = "play"; s.at = now; s.ya = now; s.wait = 0; s.foto = now + LATIDO; s.cola = []; s.until = now + NUNCA; for (const p of s.players) p.t = now; if (depie(s) <= 1) s.until = now; else trae(s); }
function acaba(s, now) {
  cuenta(s, s.until); for (const p of s.players) { if (vivo(p)) clava(p, s.ya); p.d = -1; p.e = null; } let w = s.players.flatMap((p, i) => (vivo(p) ? [i] : [])); if (!w.length && s.duelo && s.cerca !== null) w = [s.cerca];
  if (s.duelo && w.length) s.players[w[0]].score += 1; s.gano = w; s.phase = "fin"; s.at = now; s.until = now + FIN; s.cola = [];
}
export function advance(s, now) {
  if (s.over) return; if (s.phase === "intro") return lista(s, now); if (s.phase === "lista" || s.phase === "empate") return empieza(s, now);
  if (s.phase === "play") { s.foto = now + LATIDO; cuenta(s, now - GRACIA); if (now >= s.until + GRACIA) acaba(s, now); return; }
  if (!s.duelo && s.ronda < LIBROS) return lista(s, now);
  const top = Math.max(...s.players.map((p) => p.score)), van = s.players.flatMap((p, i) => (p.score === top ? [i] : []));
  if (!s.duelo && s.jugado && van.length > 1) { s.duelo = 1; regresa(s, van); s.phase = "empate"; s.at = now; s.until = now + EMPATE; return coloca(s, now); }
  regresa(s); s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa (o de un sacrificio) todos siguen donde iban, parados, con 3, 2, 1 (`wait`); la página, también. */
export function resume(s, now, pausedAt) {
  if (s.over) return; const d = Math.max(0, now - pausedAt), corre = (k) => { for (const p of s.players) { if (p.t) p.t += k; if (p.out !== null) p.out += k; if (s.maldad) { p.g += k; p.inm += k; p.quieto += k; if (p.w) p.w.a += k; if (p.k) { p.k.a += k; p.k.u += k; } if (p.por) p.por.t += k; } } for (const g of s.pags) { g.de += k; g.cae += k; } for (const h of s.hechos) h.t += k; s.at += k; s.until += k; s.ya += k; };
  if (s.phase !== "play") return corre(d); cuenta(s, pausedAt); const k = sube(d + SIGUE); s.cola = []; for (const p of s.players) { if (vivo(p)) clava(p, Math.min(pausedAt, s.until)); p.d = -1; p.e = null; } corre(k); s.wait = s.ya; s.foto = s.wait + LATIDO; if (depie(s) <= 1) s.until = Math.min(s.until, s.wait + 300);
}
/** Si solo queda una persona se acaba ese libro; los que volaron regresan en el que sigue. */
export const queda = (s, i, now, t0) => resume(s, now, t0);

/** Sin el azar. */
export const view = ({ rng, ...s }) => s;
/** Lugares: más puntos, nada más; con los mismos, quien aguantó más páginas en toda la partida. */
export function places(s) { if (!s.over) return null; return s.players.map((p, seat) => ({ seat, score: p.score, vida: p.vida })).sort((a, b) => b.score - a.score || b.vida - a.vida || a.seat - b.seat).map((r, i) => ({ seat: r.seat, place: i + 1, score: r.score })); }
