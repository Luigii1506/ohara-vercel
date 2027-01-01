// Reglas de «El corte de Sanji» (dueño 2026-12-28), sin nada de dibujo. Las usan la sala (cloudflare-juegos/) y el teléfono.
// Es 2 contra 2, la mecánica de «Prime Cut» (Super Mario Party Jamboree), medida cuadro por cuadro:
//   · Cada pareja tiene la MISMA carne y un cuchillo larguísimo: uno mueve la punta de cerca y el otro la de lejos, solo a los lados. Entre los dos ponen la línea.
//   · A los 10 s se corta donde quedó y ahí mismo salen los dos platos con sus números (dueño 2027-01-01; antes se calificaban los 3 juntos al final): así al tercero se
//     llega sabiendo cómo van.
//   · Gana el corte la pareja que quedó más cerca de 50 y 50 (si quedan igual, los dos). El último vale doble (`vale`): aunque alguien vaya 2 a 0, todavía se lo pueden
//     empatar. Empatados después de los 3, una carne más.
// Aquí `puesto` = 0 rojo cerca · 1 rojo lejos · 2 azul cerca · 3 azul lejos. `p[puesto]` = el lugar de la mesa que lo lleva, o -1 = un ayudante del Baratie (si son
// 2 o 3). También ayuda a quien no toca nada en un buen rato, para no dejar solo a su compañero.
// El teléfono manda { r: corte, n: número, x: dónde va, t: hora } mientras se mueve y, al acabarse el tiempo, lo mismo con f: 1 = «aquí quedó». La sala corta en
// cuanto tiene la de todos, o `GRACIA` después (mientras tanto ya se ve la sierra).
//
// Contrato de un juego de mesa: el mismo de dice-reglas.js (ver cloudflare-juegos/README.md).
export const KEY = "corte", MIN = 2, MAX = 4;
/** La entrada (ms): el Baratie, Sanji, la patada al rey marino, las dos parejas y un corte de muestra (uno chueco y uno perfecto). */
export const TOMAS = { barco: 3200, sanji: 3300, patada: 3600, parejas: 3400, muestra: 6200 }, INTRO = TOMAS.barco + TOMAS.sanji + TOMAS.patada + TOMAS.parejas + TOMAS.muestra;
export const RONDA = 2300, JUEGO = 10_000, CORTA = 3000, FINAL = 6200;
export const CORTES = 3, EXTRAS = 3, GRACIA = 600;
/** Los platos de un corte: llegan · los números corren y se paran · se ve quién ganó y cómo van · se van. El último (y los desempates) se tarda más en decirlo. */
export const PLATOS = { entra: 1100, corren: 2300, lento: 3400, queda: 2300, sale: 400 };
export const decide = (s) => s.round >= CORTES;
export const corren = (s) => (decide(s) ? PLATOS.lento : PLATOS.corren);
/** Cuántos puntos da el corte número `i` (desde 0). */
export const vale = (i) => (i === CORTES - 1 ? 2 : 1);
/** Los puntos de cada equipo con los primeros `n` cortes. */
export const cuenta = (cortes, n = cortes.length) => [0, 1].map((e) => cortes.slice(0, n).reduce((a, c, i) => a + (c.g[e] ? vale(i) : 0), 0));
/** Sin tocar nada este rato, le ayudan. */
export const AUSENTE = 6000;
/** Medidas: hasta dónde llega la punta del cuchillo a los lados y qué tan lejos está del centro · la carne mide a lo mucho ±ANCHO por ±FONDO. */
export const B = 3.6, D = 2.45, ANCHO = 3.25, FONDO = 1.55;
/** En Extremo la carne va en un plato que gira (grados por segundo) y es más chica. */
export const GIRO = 22, REDONDO = 0.72;

const revuelve = (a) => { let t = (a + 0x6d2b79f5) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return (t ^ (t >>> 14)) >>> 0; };
const next = (s) => { s.rng = (s.rng + 0x6d2b79f5) >>> 0; return revuelve(s.rng) / 4294967296; };
/** El azar número `i` de una semilla: igual en la sala y en cada teléfono. */
const dado = (seed, i) => revuelve((seed + Math.imul(i + 1, 0x9e3779b1)) >>> 0) / 4294967296;

// ---------- Las carnes: su orilla, a mano, en medidas del juego. Cada partida las estira y las voltea distinto ----------
export const CARNES = {
  lomo: [[-3, -0.2], [-2.6, 0.95], [-1.2, 1.25], [0.3, 1], [1.8, 1.2], [2.9, 0.6], [3.1, -0.4], [2.3, -1.15], [0.6, -1.2], [-1.2, -1], [-2.5, -1]],
  filete: [[-3.1, 0], [-2.4, 1.1], [-0.8, 1.4], [1, 1.2], [2.4, 0.7], [3.2, 0.1], [2.4, -0.5], [1, -1], [-0.8, -1.35], [-2.4, -1.05]],
  salmon: [[-3.1, -0.5], [-2.9, 0.5], [-1.5, 1.1], [0.4, 1.3], [2.1, 1.15], [3.1, 0.5], [3, -0.5], [1.6, -0.95], [-0.2, -1.2], [-1.9, -1.15]],
  solomillo: [[-3.1, -0.9], [-2.8, 0.3], [-1.6, 1.3], [0, 1.45], [1.4, 1], [2.4, 0.2], [3.15, -0.7], [2.2, -1.35], [0.2, -1.2], [-1.6, -1.4]],
  tira: [[-3.15, 0.5], [-2.2, 1.3], [-0.4, 1.2], [1.4, 0.95], [2.7, 0.3], [3.1, -0.7], [2.4, -1.3], [1, -0.95], [-0.8, -0.7], [-2.2, -1], [-3, -0.5]],
  tbone: [[-2.9, 1.1], [-1, 1.4], [1.1, 1.45], [2.8, 1], [3.05, 0.1], [2.1, -0.4], [1.1, -0.7], [0.4, -1.45], [-0.7, -1.5], [-1.3, -0.7], [-2.2, -0.35], [-3.1, 0.1]],
  chuleta: [[-3.1, 0], [-2.6, 1.1], [-1.2, 1.45], [0.2, 1.25], [1, 0.5], [2.2, 0.32], [2.9, 0.55], [3.2, 0.08], [2.9, -0.4], [2.2, -0.2], [0.9, -0.42], [0.1, -1.2], [-1.3, -1.45], [-2.6, -1.1]],
  manga: [[-3.2, 0.5], [-2.75, 0.22], [-1.95, 0.3], [-1.55, 1.1], [0, 1.5], [1.55, 1.1], [1.95, 0.3], [2.75, 0.22], [3.2, 0.5], [3.2, -0.5], [2.75, -0.22], [1.95, -0.3], [1.55, -1.1], [0, -1.5], [-1.55, -1.1], [-1.95, -0.3], [-2.75, -0.22], [-3.2, -0.5]],
  atun: [[-3.15, 0], [-2.2, 0.85], [-0.6, 1.35], [0.9, 1], [1.9, 0.36], [2.6, 0.95], [3.2, 1.25], [2.85, 0], [3.2, -1.25], [2.6, -0.95], [1.9, -0.36], [0.9, -1], [-0.6, -1.35], [-2.2, -0.85]],
  bota: [[-3, 1.4], [-1.5, 1.45], [-1.1, 0.4], [0.8, 0], [2.5, 0.2], [3.15, -0.6], [2.6, -1.4], [0, -1.45], [-2.4, -1.45], [-3.1, -0.4]],
  luna: [[-3.1, 1.25], [-2.95, -0.2], [-1.9, -1.2], [0, -1.5], [1.9, -1.2], [2.95, -0.2], [3.1, 1.25], [2.2, 0.7], [1.2, 0.05], [0, -0.15], [-1.2, 0.05], [-2.2, 0.7]],
  corazon: [[0, -1.5], [-1.6, -0.75], [-2.9, 0.3], [-2.7, 1.25], [-1.3, 1.45], [0, 0.6], [1.3, 1.45], [2.7, 1.25], [2.9, 0.3], [1.6, -0.75]],
  cacahuate: [[-3.1, 0], [-2.6, 1.3], [-1.4, 1.35], [-0.2, 0.55], [1, 1.15], [2.4, 1.4], [3.15, 0.3], [2.6, -1.2], [1.2, -1.3], [0, -0.5], [-1.2, -1.2], [-2.5, -1.3]],
  pierna: [[-3.15, 0.1], [-2.7, 1.05], [-1.4, 1.5], [0.1, 1.2], [1.1, 0.5], [2.1, 0.24], [2.7, 0.6], [3.2, 0.42], [3.05, 0], [3.2, -0.42], [2.7, -0.6], [2.1, -0.24], [1, -0.55], [-0.2, -1.25], [-1.6, -1.45], [-2.8, -0.85]],
};
/** Qué sale en cada dificultad. Nunca se repite en una partida. */
export const MENU = {
  1: ["lomo", "filete", "salmon", "manga", "solomillo", "tira"],
  2: ["solomillo", "tira", "tbone", "chuleta", "manga", "atun", "salmon"],
  3: ["bota", "luna", "corazon", "cacahuate", "pierna", "atun", "chuleta"],
  4: ["bota", "luna", "corazon", "cacahuate", "pierna", "atun", "manga", "tbone"],
};
/** Cómo se estira y se voltea esta carne `{ k, s, g }` (cuál, semilla, gira): `[x, z]` del dibujo → `[x, z]` de la tabla. Con esto también se le pintan el hueso y las vetas. */
export function molde(c) {
  const mx = dado(c.s, 0) < 0.5 ? -1 : 1, mz = dado(c.s, 1) < 0.5 ? -1 : 1, abre = (dado(c.s, 2) < 0.5 ? -1 : 1) * (0.14 + dado(c.s, 3) * 0.2), ladea = (dado(c.s, 4) - 0.5) * 0.16;
  const pasa = ([x, z]) => { const X = x * mx, Z = z * mz; return [X, Z * (1 + (abre * X) / 3.2) + X * ladea]; }, q = CARNES[c.k].map(([x, z], i) => pasa([x + (dado(c.s, 10 + i * 2) - 0.5) * 0.3, z + (dado(c.s, 11 + i * 2) - 0.5) * 0.2])); if (mx * mz < 0) q.reverse();
  const n = q.length, out = [], N = 7; for (let i = 0; i < n; i++) { const [a, b, d, e] = [q[(i + n - 1) % n], q[i], q[(i + 1) % n], q[(i + 2) % n]]; for (let j = 0; j < N; j++) { const u = j / N, u2 = u * u, u3 = u2 * u, w = [-0.5 * u + u2 - 0.5 * u3, 1 - 2.5 * u2 + 1.5 * u3, 0.5 * u + 2 * u2 - 1.5 * u3, -0.5 * u2 + 0.5 * u3]; out.push([0, 1].map((k) => a[k] * w[0] + b[k] * w[1] + d[k] * w[2] + e[k] * w[3])); } }
  const caja = [0, 1].map((k) => [Math.min(...out.map((p) => p[k])), Math.max(...out.map((p) => p[k]))]), [ax, az] = caja.map(([a, b]) => (b - a) / 2), k = c.g ? REDONDO : 1, sx = Math.min(1, ANCHO / ax) * k, sz = Math.min(1, FONDO / az) * k * (c.g ? 1.12 : 1);
  const ajusta = ([x, z]) => [(x - (caja[0][0] + caja[0][1]) / 2) * sx, (z - (caja[1][0] + caja[1][1]) / 2) * sz]; return { pts: out.map(ajusta), a: (p) => ajusta(pasa(p)), k };
}
/** La orilla de la carne como lista de puntos [x, z], con el centro de su caja en 0. */
export const forma = (c) => molde(c).pts;
/** Cuánto lleva girado el plato (radianes) a los `ms` de empezar el corte. */
export const vuelta = (c, ms) => (c.g ? (c.g * GIRO * Math.PI * Math.min(JUEGO, Math.max(0, ms))) / 180_000 : 0);
export const girada = (pts, a) => { if (!a) return pts; const k = Math.cos(a), s = Math.sin(a); return pts.map(([x, z]) => [x * k + z * s, z * k - x * s]); };
export const area = (q) => { let a = 0; for (let i = 0, n = q.length; i < n; i++) { const p = q[i], r = q[(i + 1) % n]; a += p[0] * r[1] - r[0] * p[1]; } return Math.abs(a) / 2; };
/** En qué x va el cuchillo a la altura `z`, con la punta de cerca en `x0` (z = D) y la de lejos en `x1` (z = -D). */
export const filo = (x0, x1, z) => x0 + ((x1 - x0) * (D - z)) / (2 * D);
/** Qué parte de la carne queda a la izquierda del cuchillo (0–1). */
export function izquierda(pts, x0, x1) {
  const f = ([x, z]) => x - filo(x0, x1, z), q = []; for (let i = 0, n = pts.length; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], fa = f(a), fb = f(b); if (fa <= 0) q.push(a); if (fa * fb < 0) { const u = fa / (fa - fb); q.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); } }
  return q.length < 3 ? 0 : area(q) / area(pts);
}
/** Los dos pedazos, en décimas de porcentaje: [izquierda, derecha]. Es lo que se ve y lo que decide. */
export const pedazos = (pts, x0, x1) => { const a = Math.round(izquierda(pts, x0, x1) * 1000); return [a, 1000 - a]; };
/** Dónde partiría a la mitad un cuchillo derechito. */
export function mitad(pts) { let a = -B, b = B; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (izquierda(pts, m, m) < 0.5) a = m; else b = m; } return (a + b) / 2; }

// ---------- Las parejas ----------
export const equipo = (puesto) => (puesto < 2 ? 0 : 1);
/**
 * Quién va en cada puesto. `lugares[i]` = el color del lugar i de la mesa (0 y 1 = rojo, 2 y 3 = azul): lo que se ve en Studio es con quién juegas. Si un equipo
 * se quedó sin nadie, se reparten; a quien le falta pareja le toca un ayudante y él va adelante.
 */
export function reparte(n, lugares) {
  const de = Array.from({ length: n }, (_, i) => (Number.isInteger(lugares?.[i]) && lugares[i] >= 0 && lugares[i] < 4 ? lugares[i] : i)), lista = Array.from({ length: n }, (_, i) => i).sort((a, b) => de[a] - de[b] || a - b);
  const t = [lista.filter((i) => de[i] < 2), lista.filter((i) => de[i] >= 2)]; for (const [a, b] of [[0, 1], [1, 0]]) while (t[a].length > 2 || (!t[b].length && t[a].length > 1)) t[b].push(t[a].pop());
  return t.flatMap((q) => [q[0] ?? -1, q[1] ?? -1]);
}
/** El puesto de cada lugar. */
export const puestoDe = (p, seat) => p.indexOf(seat);

/** El ayudante: llega con calma cerca de la mitad (nunca exacto) y más tarde se acomoda tantito. El mismo para las dos parejas. */
export function ayudante(c, ms, tarde = false) {
  const m = mitad(girada(forma(c), vuelta(c, JUEGO))), de = dado(c.s, 60) < 0.5 ? -1 : 1, meta = Math.max(-2.6, Math.min(2.6, m + de * (0.35 + dado(c.s, 61) * 0.5))), pasa = meta + de * (0.5 + dado(c.s, 62) * 0.4), otra = meta + (dado(c.s, 63) < 0.5 ? -1 : 1) * (0.14 + dado(c.s, 64) * 0.16);
  const s = (a, b) => { const u = Math.min(1, Math.max(0, (ms - a) / (b - a))); return u * u * (3 - 2 * u); }, borde = de * B;
  if (tarde) return borde + (meta - borde) * s(AUSENTE, AUSENTE + 2200); return borde + (pasa - borde) * s(500, 2900) + (meta - pasa) * s(3000, 4200) + (otra - meta) * s(6300, 7300);
}
/** Dónde empieza cada punta: en la orilla (los dos del mismo lado, como en el original). */
export const orilla = (c) => (dado(c.s, 60) < 0.5 ? -1 : 1) * B;
/** ¿Dónde va la punta de `puesto` en `t`? `memo` guarda la cuenta del ayudante si se pide muchas veces. */
export function punta(s, puesto, t) {
  const i = s.p[puesto], ms = t - s.at; if (i < 0) return ayudante(s.carne, ms); const p = s.players[i]; if (p.n > 0 && p.x !== null) return p.x; return ayudante(s.carne, ms, true);
}

export function create(count, seed, now, options) {
  const level = MENU[options?.level] ? options.level : 2;
  return { phase: "intro", at: now, until: now + INTRO, level, round: 0, extra: 0, over: false, wait: 0, rng: seed >>> 0, menu: [], p: reparte(count, options?.lugares), carne: null, cortes: [], desde: 0, w: [0, 0], gana: null, players: Array.from({ length: count }, () => ({ in: true, out: null, n: 0, x: null, f: false })) };
}
const pasa = (s, phase, now, ms) => { s.phase = phase; s.at = now; s.until = now + ms; };
const lista = (s) => s.players.every((p) => p.f);
export const wakeAt = (s) => (s.over ? null : s.phase === "juego" ? s.until + (lista(s) ? 0 : GRACIA) : s.until);

export function move(s, seat, data, now) {
  const p = s.players[seat]; if (!p || s.phase !== "juego" || p.f || !data || typeof data !== "object" || data.r !== s.round || !Number.isInteger(data.n) || data.n <= p.n || data.n > p.n + 2000) return false;
  const va = typeof data.x === "number" && Number.isFinite(data.x), fin = data.f === 1 && now >= s.until - 300; if (!va && !fin) return false;
  if (va) { p.x = Math.round(Math.min(B, Math.max(-B, data.x)) * 1000) / 1000; p.n = data.n; } if (fin) p.f = true; return true;
}
/** Mover el cuchillo no cambia nada más: basta con decir por dónde va. */
export const ligero = (s, seat, data) => { const p = s.players[seat]; return { r: s.round, i: seat, x: p.x, n: p.n, t: Number.isFinite(data.t) ? Math.round(data.t) : null, f: p.f ? 1 : 0 }; };

function sirve(s, now) {
  if (!s.menu.length) { s.menu = [...MENU[s.level]]; for (let i = s.menu.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [s.menu[i], s.menu[j]] = [s.menu[j], s.menu[i]]; } }
  s.round += 1; s.carne = { k: s.menu.pop(), s: Math.floor(next(s) * 4294967296) >>> 0, g: s.level === 4 ? (next(s) < 0.5 ? -1 : 1) : 0 }; for (const p of s.players) Object.assign(p, { n: 0, x: null, f: false }); pasa(s, "ronda", now, RONDA);
}
/** Qué tan lejos de la mitad quedó, en décimas. */
export const falta = (pct) => Math.abs(pct[0] - 500);
export function advance(s, now) {
  if (s.over) return;
  if (s.phase === "intro") return sirve(s, now);
  if (s.phase === "ronda") { for (const p of s.players) p.n = 0; return pasa(s, "juego", now, JUEGO); }
  if (s.phase === "juego") {
    const fin = s.until, pts = girada(forma(s.carne), vuelta(s.carne, JUEGO)), x = [0, 1, 2, 3].map((q) => punta(s, q, fin)), pct = [0, 1].map((e) => pedazos(pts, x[e * 2], x[e * 2 + 1])), d = pct.map(falta);
    s.cortes.push({ c: s.carne, x, pct, g: [d[0] <= d[1], d[1] <= d[0]] }); return pasa(s, "corta", fin, CORTA);
  }
  if (s.phase === "corta") return pasa(s, "platos", now, PLATOS.entra + corren(s) + PLATOS.queda + PLATOS.sale);
  if (s.phase === "platos") {
    s.w = cuenta(s.cortes); s.desde = s.cortes.length; if (!decide(s)) return sirve(s, now);
    if (s.w[0] === s.w[1] && s.extra < EXTRAS) { s.extra += 1; return sirve(s, now); }
    const total = [0, 1].map((e) => s.cortes.reduce((a, c) => a + falta(c.pct[e]), 0)); s.gana = s.w[0] !== s.w[1] ? (s.w[0] > s.w[1] ? 0 : 1) : total[0] !== total[1] ? (total[0] < total[1] ? 0 : 1) : next(s) < 0.5 ? 0 : 1; return pasa(s, "final", now, FINAL);
  }
  s.phase = "over"; s.over = true; s.at = s.until = now;
}
/** Después de una pausa: a medio corte, el reloj sigue donde iba. */
export function resume(s, now, pausedAt) { if (s.over) return; const d = Math.max(0, now - pausedAt); s.at += d; s.until += d; }

/** Lo que ven TODOS: nunca qué carne sigue, ni cuánto salió este corte antes de sus platos. */
export const view = ({ rng, menu, ...s }) => ({ ...s, cortes: s.phase === "platos" || s.phase === "final" || s.over ? s.cortes : s.cortes.map((c, i) => (i < s.desde ? c : { c: c.c, x: c.x })) });

/** Los dos de la pareja que gana quedan en 1.º y los otros en 2.º. `score` = puntos. */
export function places(s) {
  if (!s.over) return null;
  return s.players.map((_, seat) => { const e = equipo(puestoDe(s.p, seat)); return { seat, place: e === s.gana ? 1 : 2, score: s.w[e] }; }).sort((a, b) => a.place - b.place || a.seat - b.seat);
}
