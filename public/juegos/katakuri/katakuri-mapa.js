// La torre de dulces de «La subida de Katakuri»: por dónde va el camino, qué tan alto está el piso y dónde va cada trampa a cada hora. Lo usan las reglas (sala y teléfonos) y el dibujo: lo que se ve ES lo que se pisa y lo que pega.
// Es la pista de Slime Climb, tramo por tramo (medida cuadro por cuadro del video del dueño, slime.mp4; dueño 2026-12-31: «una réplica exacta, eso es lo que quiero»):
//   corral que se cierra en embudo y rampa en curva → 1 triángulos que rebotan → 2 tres puños de lado a lado → 3 rampa con cañón y bolas → 4 escalones altos con puños → 5 piso que se mueve hacia la orilla, con torres que van de lado a lado
//   → 6 troncos ENCIMA de ese mismo piso (si te caes, te regresa al 5) → 7 piso resbaloso con martillos → 8 pasillo angosto con cuatro puños → 9 el final en L, resbaloso y sin orillas: primero torres, luego tres bolas que cuelgan.
// Medidas en metros; una persona mide 1.1. Los tramos van a lo largo de x, cada uno con su ancho, y el siguiente queda hacia −z y más alto: por eso los puños salen SIEMPRE de la pared de −z y, si te tiran para +z, caes al tramo de abajo.
// Solo sumas, restas, multiplicar, dividir y raíz (el seno sale de una tabla redondeada): dan lo mismo en la sala y en todos los teléfonos.
/** Hasta dónde llega un tramo (−L a L), lo largo de uno, y «aquí no hay piso». */
export const L = 15.5, LARGO = L * 2, NADA = -99;
/** El cuerpo y qué escalón se sube sin brincar. */
export const CUERPO = 0.34, ESCALON = 0.36;

/**
 * Los tramos, en orden. `m` = media anchura · `piso` = [desde, hasta, alto al empezar, alto al acabar] a lo largo del camino · `barda` = caminando no te caes · `resbala` = piso resbaloso hasta ese metro ·
 * `cerca` = reja baja (se puede brincar) junto al tramo de abajo, [desde, hasta]: que nadie corte la vuelta.
 */
export const CARRILES = [
  { k: "rebotes", m: 3.2, piso: [[0, 23, 1.6, 1.6], [23, 31, 1.6, 3.6]], barda: true },
  { k: "punos", m: 2.7, piso: [[0, 23, 3.6, 3.6], [23, 31, 3.6, 5.6]], barda: true, cerca: [0, 3.4] },
  { k: "bolas", m: 3, piso: [[0, 31, 5.6, 9]], barda: true, cerca: [0, 3.4] },
  { k: "escalones", m: 2.7, piso: [[0, 4, 9, 9], [4, 11, 9.95, 9.95], [11, 18, 10.9, 10.9], [18, 25, 11.85, 11.85], [25, 31, 11.85, 13.2]], barda: true, cerca: [0, 3] },
  { k: "cinta", m: 3.3, piso: [[0, 31, 13.2, 13.2]], barda: false },
  { k: "troncos", m: 2.5, piso: [[0, 4.6, 13.2, 15.7], [4.6, 6, 15.7, 15.7], [6, 23, 13.2, 13.2], [23, 25, 15.7, 15.7], [25, 31, 15.7, 17.6]], barda: false, cerca: [0, 3.6] },
  { k: "martillos", m: 4, piso: [[0, 24, 17.6, 18.1], [24, 31, 18.1, 19.8]], barda: false, resbala: 24, cerca: [0, 3.4] },
  { k: "pasillo", m: 1.9, piso: [[0, 25, 19.8, 19.8], [25, 31, 19.8, 22]], barda: true, cerca: [0, 4.6] },
  { k: "final", m: 3.7, piso: [[0, 31, 22, 22]], barda: false, resbala: 99 },
];
export const N = CARRILES.length, FIN = N - 1, CIMA = 22;
/** Para dónde va cada tramo (−1 = −x): el primero va hacia −x y la torre crece a su derecha, como en el original. */
export const sentido = (k) => (k % 2 ? 1 : -1), xDe = (k, u) => sentido(k) * (u - L), uDe = (k, x) => x * sentido(k) + L;
const ZS = CARRILES.reduce((l, c, k) => { l.push(k ? l[k - 1] - CARRILES[k - 1].m - c.m : 0); return l; }, []);
/** A lo largo de qué z va cada tramo · su orilla de afuera (+z) y su pared (−z). */
export const zDe = (k) => ZS[k], afuera = (k) => ZS[k] + CARRILES[k].m, pared = (k) => ZS[k] - CARRILES[k].m;

/** La salida: un corral ancho, el embudo y una rampa angosta en curva (`R` de radio, `a` de media anchura). El corral se recorre hacia −z y la curva te deja en el primer tramo. */
export const SALIDA = { R: 5, a: 1.7, x: L + 5, z: 5, embudo: 4.2, ancho: 5.6, fondo: 11.4, fila: 9, h: 1.6 };
/** El final en L: el primer pedazo corre junto a todo el pasillo; al fondo el camino da vuelta a la derecha (−z) y sigue angosto, de `x0` a `x1`. */
export const ELE = { x0: -L, x1: -L + 4.6, z1: pared(FIN), z0: pared(FIN) - 17 };
export const XB = (ELE.x0 + ELE.x1) / 2, UB = uDe(FIN, XB);
/** La meta: la mesa de la merienda. Desde la raya se ve hacia −z. `enMeta(a, b)` = a metros después de la raya, b a la derecha. */
export const META = { x0: XB - 4.4, x1: XB + 4.4, z0: ELE.z0 - 9, z1: ELE.z0 };
export const enMeta = (a, b = 0) => ({ x: XB + b, z: META.z1 - a });

/** Los triángulos que rebotan: [a cuánto, a qué lado, giro en vueltas]. Por arriba te avientan alto (con eso se llega directo al segundo tramo); de lado, te botan para atrás. */
export const TRI = { r: 1.5, h: 0.5 }, TRIANGULOS = [[7.4, 1.05, 0.02], [13, -1.25, 0.2], [18.6, 0.75, 0.1]].map(([u, q, g]) => ({ k: 0, x: xDe(0, u), z: zDe(0) + q, y: 1.6, g }));
/** Los troncos: [desde, hasta, a qué lado]. Dos parejos y luego uno en medio. Redondos: en la orilla te resbalas. Van en alto (`Y_TRONCO` = su lomo): si te caes, quedas en el piso que se mueve y te lleva por debajo. */
export const TRONCOS = [[6, 14.7, -1.2], [6, 14.7, 1.1], [13.2, 23, -0.05]], R_TRONCO = 0.76, Y_TRONCO = 15.7, BAJO = 15;
/** El piso que se mueve (todo el tramo 5 y lo de abajo de los troncos): a cuántos m/s te lleva a la orilla · cada cuánto hay una unión. */
export const CINTA = 2.5, UNION = 5.166;

const perfil = (k, u) => { const l = CARRILES[k].piso, v = u < 0 ? 0 : u > LARGO ? LARGO : u; for (const [a, b, p, q] of l) if (v <= b) { if (v < a) continue; return p + ((q - p) * (v - a)) / (b - a); } return l[l.length - 1][3]; };
export const altoDe = (k) => CARRILES[k].piso[0][2], alto = perfil;
/** En qué tramo cae esa z (−1 = afuera). */
export const carrilEn = (z) => { if (z >= afuera(0)) return -1; for (let k = 0; k < N; k++) if (z >= pared(k)) return k; return -1; };
/** Las vueltas: medio círculo del ancho de los dos tramos que junta. */
export const VUELTAS = Array.from({ length: N - 1 }, (_, k) => { const R = CARRILES[k].m + CARRILES[k + 1].m; return { k, s: sentido(k), x: sentido(k) * L, z: afuera(k) - R, R, h: perfil(k + 1, 0) }; });
export function vueltaEn(x, z) { const s = x > L ? 1 : x < -L ? -1 : 0; if (!s) return null; for (const v of VUELTAS) if (v.s === s) { const dx = x - v.x, dz = z - v.z; if (dx * dx + dz * dz < v.R * v.R) return v; } return null; }
/** ¿Está en el corral, el embudo o la curva? Regresa su alto o NADA. */
function salida(x, z) {
  const S = SALIDA; if (z >= S.z) { const d = z - S.z, w = d < S.embudo ? S.a + ((S.ancho - S.a) * d) / S.embudo : S.ancho, e = x - S.x; return d <= S.fondo && e < w && e > -w ? 0 : NADA; }
  const a = x - L, b = S.z - z; if (a < 0) return NADA; const r2 = a * a + b * b; return r2 > (S.R - S.a) ** 2 && r2 < (S.R + S.a) ** 2 ? (S.h * b) / (a + b) : NADA;
}
export const enSalida = (x, z) => x > L && z > pared(0) + 0.5;

/** El piso en ese punto. NADA = al vacío, a la masa. `yo` = qué tan alto vas: por debajo de los troncos se pasa. */
export function suelo(x, z, yo = 99) {
  if (enSalida(x, z)) return salida(x, z);
  if (z < ELE.z1) { if (z < META.z0) return NADA; if (z < META.z1) return x > META.x0 && x < META.x1 ? CIMA : NADA; return x > ELE.x0 && x < ELE.x1 ? CIMA : NADA; }
  if (x > L || x < -L) { const v = vueltaEn(x, z); return v ? v.h : NADA; }
  const k = carrilEn(z); if (k < 0) return NADA; if (k === FIN && x < ELE.x0) return NADA; const c = CARRILES[k], u = uDe(k, x), y = perfil(k, u);
  if (c.cerca && u > c.cerca[0] && u < c.cerca[1] && z > afuera(k) - 0.34) return perfil(k, u) + 1;
  if (c.k === "troncos" && yo > BAJO) for (const [a, b, d] of TRONCOS) if (u > a && u < b) { const e = z - ZS[k] - d, w = R_TRONCO * R_TRONCO - e * e; if (w > 0) { const h = Y_TRONCO - R_TRONCO + Math.sqrt(w); if (h > y) return h; } }
  return y;
}
/** Hacia dónde te lleva el piso (m/s en z): la cinta, o la orilla redonda de un tronco. `y` = qué tan alto estás. */
export function arrastra(x, z, y) {
  if (x > L || x < -L) return 0; const k = carrilEn(z); if (k === 4) return CINTA; if (k !== 5) return 0; const u = uDe(k, x); if (u <= 6 || u >= 23) return 0; if (y < BAJO) return CINTA;
  for (const [a, b, d] of TRONCOS) if (u > a && u < b) { const e = z - ZS[k] - d; if (e * e < R_TRONCO * R_TRONCO) return e > 0.4 ? (e - 0.4) * 5 : e < -0.4 ? (e + 0.4) * 5 : 0; } return 0;
}
/** ¿Ese piso resbala? */
export const resbala = (x, z) => { if (z < ELE.z1) return z > META.z1; if (x > L || x < -L) return false; const k = carrilEn(z); return k >= 0 && uDe(k, x) < (CARRILES[k].resbala ?? 0) && !(k === 6 && (z > afuera(6) - 0.5)); };
/** Las rejas altas (las vueltas y el corral): nadie se sale por ahí, ni rodando (`ALTA` = lo que miden). */
export const ALTA = 1.7;
export function reja(o, y) {
  const c = CUERPO + 0.1; if (o.x <= L && o.x >= -L && o.z > ELE.z1) return false;
  if (enSalida(o.x, o.z)) {
    const S = SALIDA, x = o.x, z = o.z; if (y > S.h + ALTA + 1) return false;
    if (z >= S.z) { const d = Math.min(z - S.z, S.fondo - c), w = (d < S.embudo ? S.a + ((S.ancho - S.a) * d) / S.embudo : S.ancho) - c, e = x - S.x; o.z = S.z + d; o.x = S.x + (e > w ? w : e < -w ? -w : e); return o.x !== x || o.z !== z; }
    const a = x - L, b = S.z - z; if (a < 0.7 && (z > S.a - c || z < c - S.a)) { o.x = L; return true; } const r = Math.sqrt(a * a + b * b), q = r > S.R + S.a - c ? S.R + S.a - c : r < S.R - S.a + c ? S.R - S.a + c : r; if (q === r) return false; o.x = L + (a * q) / r; o.z = S.z - (b * q) / r; return true;
  }
  if (o.z < META.z1) { if (y < CIMA - 0.5) return false; const x = Math.max(META.x0 + c, Math.min(META.x1 - c, o.x)), z = Math.max(META.z0 + c, o.z); if (o.z > META.z1 - 0.6 || (x === o.x && z === o.z)) return false; o.x = x; o.z = z; return true; }
  if (o.z < ELE.z1) return false; const v = VUELTAS.find((q) => q.s * o.x > 0 && y > q.h - 0.5 && y < q.h + ALTA && Math.abs(o.z - q.z) < q.R + 0.6); if (!v) return false; const dx = o.x - v.x, dz = o.z - v.z, l = Math.sqrt(dx * dx + dz * dz), r = v.R - c; if (l <= r) return false; o.x = v.x + (dx * r) / l; o.z = v.z + (dz * r) / l; return true;
}
/** La orilla de crema: hasta dónde se camina sin brincarla. Acomoda el punto. `y` = tu piso. */
export function orilla(o, y) {
  if (o.x > L || o.x < -L || o.z < ELE.z1) return void reja(o, y); const k = carrilEn(o.z - 0.3); if (k < 0) { if (o.z > afuera(0) - CUERPO) o.z = afuera(0) - CUERPO; return; }
  if (!CARRILES[k].barda) return; const tope = afuera(k) - CUERPO; if (o.z > tope && o.z < tope + 0.7 && perfil(k, uDe(k, o.x)) > y - 0.6 && suelo(o.x, afuera(k) + 0.25) < y - 0.6) o.z = tope;
}

/** Cuánto camino lleva quien está ahí (metros desde la fila de salida). `BASES` = dónde empieza cada tramo. */
const ARCO0 = 7.854, SAL = SALIDA.fila + ARCO0, arco = (k) => VUELTAS[k].R * 1.5708;
export const BASES = CARRILES.reduce((l, _, k) => { l.push(k ? l[k - 1] + LARGO + arco(k - 1) : SAL); return l; }, []), TOTAL = BASES[FIN] + UB + (ZS[FIN] - ELE.z0);
/** En qué tramo va quien lleva esos metros. */
export const tramoDe = (s) => { let k = 0; while (k < FIN && s >= BASES[k + 1] - 1.5) k++; return k; };
export function avance(x, z) {
  if (enSalida(x, z)) { if (z >= SALIDA.z) { const s = SALIDA.fila - (z - SALIDA.z); return s < 0 ? 0 : s; } const a = x - L, b = SALIDA.z - z; return SALIDA.fila + (ARCO0 * b) / (a + b || 1); }
  if (z < ELE.z1 && (x < ELE.x1 || z < META.z1)) return BASES[FIN] + UB + (ZS[FIN] - z);
  if (x >= -L && x <= L) { const k = z < ELE.z1 ? FIN : Math.max(0, carrilEn(z)), u = uDe(k, x); return k === FIN ? BASES[k] + Math.min(u, UB) + (x < ELE.x1 && z < ZS[k] ? ZS[k] - z : 0) : BASES[k] + u; }
  const v = VUELTAS.find((q) => q.s * x > 0 && Math.abs(z - q.z) < q.R + 0.2); if (!v) return 0; const a = (x - v.x) * v.s, b = z - v.z, f = a / (a + (b < 0 ? -b : b) || 1); return BASES[v.k] + LARGO + arco(v.k) * (b > 0 ? f / 2 : 1 - f / 2);
}
/** El punto del camino a esos metros, y hacia dónde va (para la cámara, los que juegan solos y la entrada). */
export function punto(s) {
  const S = SALIDA; if (s <= S.fila) return { x: S.x, z: S.z + S.fila - s, dx: 0, dz: -1 };
  if (s < SAL) { const a = ((s - S.fila) / ARCO0) * (Math.PI / 2); return { x: L + S.R * Math.cos(a), z: S.z - S.R * Math.sin(a), dx: -Math.sin(a), dz: -Math.cos(a) }; }
  let k = 0; while (k < FIN && s >= BASES[k + 1]) k++; const u = s - BASES[k], g = sentido(k); if (k === FIN && u > UB) return { x: XB, z: ZS[k] - (u - UB), dx: 0, dz: -1 }; if (u <= LARGO) return { x: xDe(k, u), z: ZS[k], dx: g, dz: 0 };
  const v = VUELTAS[k], r = v.R / 2, a = ((u - LARGO) / arco(k)) * Math.PI, zc = (ZS[k] + ZS[k + 1]) / 2; return { x: v.x + g * Math.sin(a) * r, z: zc + Math.cos(a) * r, dx: g * Math.cos(a), dz: -Math.sin(a) };
}

// ---------- Las trampas ----------
const T256 = Array.from({ length: 257 }, (_, i) => Math.round(Math.sin((i / 256) * Math.PI * 2) * 1e6) / 1e6);
/** Seno por vueltas (0–1), igual en todos los aparatos. */
export const seno = (v) => { const f = (v - Math.floor(v)) * 256, i = Math.floor(f); return T256[i] + (T256[i + 1] - T256[i]) * (f - i); };
const dado = (a, b) => { let t = (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(b + 1, 0xc2b2ae35)) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Los puños: alto, cuánto se asoman antes, y los tiempos de cada golpe (s, con un ciclo de 3): se asoma y tiembla, empuja, se queda, regresa. Llegan de lado a lado: no hay orilla donde esconderse. */
export const PUNO = { h: 2, pico: 0.3, asoma: 0.42, sale: 0.5, queda: 0.55, vuelve: 0.75 };
export const BOLA = { r: 1.3, v: 7, vuela: 0.9, sale: 43, cae: 28.6 }, TORRE = { r: 0.66, h: 2.3 }, MARTILLO = { l: 1.45, r: 0.5, h: 1, poste: 0.3 }, COLGANTE = { r: 1.25, lado: 3.5 };
/**
 * Lo que hay en la torre en esta partida: sale de `mapa` (un número) y de la dificultad, así cada teléfono lo pone igual que la sala.
 * `ritmo` = qué tan seguido va todo (1 = normal; menos = más rápido) · `g` = cuántas rondas van (cada una, un poco más rápido).
 */
export function trampas(mapa, c, g = 0) {
  const k = c.ritmo * (g > 2 ? 0.82 : 1 - g * 0.06), r = (n) => dado(mapa, n), l = [];
  const puno = (carril, u, w, T, f, id) => l.push({ t: "puno", id, k: carril, x: xDe(carril, u), z: pared(carril), y: perfil(carril, u), w, llega: CARRILES[carril].m * 2, T: T * k, f });
  const a = r(2), d = r(1) < 0.5 ? 0.37 : 0.63; [6.6, 12.7, 18.8].forEach((u, i) => puno(1, u, 1.4, 3, a + i * d, i)); const b = r(3); [7.9, 14.9, 21.9].forEach((u, i) => puno(3, u, 1.4, 2.9, b + i * 0.4, 3 + i)); const e = r(5), h = r(6) < 0.5 ? 0.3 : 0.7; [7.2, 11.8, 16.4, 21].forEach((u, i) => puno(7, u, 1.2, 2.8, e + i * h, 6 + i));
  l.push({ t: "bolas", id: 10, k: 2, cada: c.cada * k, f: r(4), m: mapa });
  const ta = CARRILES[4].m - TORRE.r; for (let i = 0; i < c.torres; i++) { const u = UNION * (i + 1) * (c.torres > 5 ? 5 / c.torres : 1); l.push({ t: "torre", id: 20 + i, k: 4, x: xDe(4, u), z: ZS[4], y: 13.2, a: ta, T: (3.3 + r(30 + i) * 0.6) * k, f: r(40 + i), s: i % 2 ? 1 : -1 }); }
  const M = [[3.4, -2.1], [5.6, 1.9], [8.6, -0.5], [11.2, 2.5], [11.6, -2.7], [14.6, 0.5], [17.4, -2.2], [18, 2.4], [20.8, 0.1], [22.6, -2.7]], cuales = { 6: [0, 1, 2, 5, 7, 8], 8: [0, 1, 2, 3, 4, 5, 6, 7], 9: [0, 1, 2, 3, 4, 5, 6, 7, 8] }[c.martillos] ?? M.map((_, i) => i);
  cuales.forEach((n, i) => { const [u, q] = M[n]; l.push({ t: "martillo", id: 30 + n, k: 6, x: xDe(6, u), z: ZS[6] + q, y: perfil(6, u), T: (2.05 + r(50 + n) * 0.3) * k, f: r(60 + n), s: i % 3 === 1 ? 1 : -1 }); });
  for (let i = 0; i < c.fin; i++) { const u = 4 + (i * 18.5) / (c.fin - 1); l.push({ t: "torre", id: 45 + i, k: FIN, x: xDe(FIN, u), z: ZS[FIN], y: CIMA, a: CARRILES[FIN].m - TORRE.r, T: (3.5 + r(80 + i) * 0.6) * k, f: r(70 + i), s: i % 2 ? 1 : -1 }); }
  const q = r(71); for (let i = 0; i < 3; i++) l.push({ t: "colgante", id: 60 + i, k: FIN, x: XB, z: ELE.z1 - 2.4 - i * 5.2, y: CIMA, T: 3.4 * k, f: q + i * 0.3 });
  return l;
}
/** Un puño a esa hora: `e` = cuánto sale de la pared (m), `v` = a cuántos m/s empuja (0 = quieto o de regreso) y `avisa` (0–1). */
export function puno(o, t) {
  const f = t / o.T + o.f, k = o.T / 3, s = (f - Math.floor(f)) * o.T, P = PUNO, A = P.asoma * k, S = P.sale * k, Q = P.queda * k, B = P.vuelve * k, de = o.T - A - S - Q - B, D = o.llega - P.pico; if (s < de) return { e: 0, v: 0, avisa: 0 }; let q = s - de;
  if (q < A) return { e: P.pico, v: 0, avisa: q / A }; q -= A; if (q < S) { const x = q / S; return { e: P.pico + D * x * (2 - x), v: (D * (2 - 2 * x)) / S, avisa: 0 }; } q -= S; if (q < Q) return { e: o.llega, v: 0, avisa: 0 }; q -= Q; const v = 1 - q / B; return { e: o.llega * v * v * (3 - 2 * v), v: 0, avisa: 0 };
}
/** Las bolas del cañón: [cuál, x, y del centro, z, a cuánto va del tramo] de cada una a esa hora. Salen volando del cañón, caen arriba de la rampa y bajan; en la vuelta brincan la reja y se pierden en la masa. */
export function bolas(o, t) {
  const B = BOLA, l = [], dura = B.vuela + (B.cae + 15) / B.v, n1 = Math.floor(t / o.cada + o.f), n0 = Math.floor((t - dura) / o.cada + o.f) + 1, lado = (n) => (dado(o.m + 17, n) * 2 - 1) * (CARRILES[2].m - B.r); let antes = lado(n0 - 1);
  for (let n = n0; n <= n1; n++) {
    let q = lado(n); if (q - antes < 0.9 && antes - q < 0.9) q = -q; antes = lado(n); const d = t - (n - o.f) * o.cada; let u, y; if (d < B.vuela) { const f = d / B.vuela; u = B.sale + (B.cae - B.sale) * f; y = perfil(2, B.cae) + (1 - f) * 4.4 + f * (1 - f) * 7; } else { u = B.cae - (d - B.vuela) * B.v; const w = -0.5 - u; y = w <= 0 ? perfil(2, u) : 5.6 + w * 1.05 - w * w * 0.1; if (d - B.vuela < 0.3) { const f = (d - B.vuela) / 0.3; y += f * (1 - f) * 1.6; } }
    l.push([n, xDe(2, u), y + B.r, ZS[2] + q, u]);
  } return l;
}
/** Una torre de donas que va de lado a lado: su z y para dónde va. */
export const torre = (o, t) => { const v = t / o.T + o.f; return { z: o.z + seno(v) * o.a * o.s, v: seno(v + 0.25) * o.s }; };
/** El martillo: hacia dónde apunta. */
export const martillo = (o, t) => { const v = (t / o.T) * o.s + o.f; return { x: seno(v + 0.25), z: seno(v) }; };
/** La bola que cuelga cruza el camino de lado a lado: su x, qué tan alto y para dónde va. */
export const colgante = (o, t) => { const v = t / o.T + o.f, a = seno(v); return { x: o.x + a * COLGANTE.lado, y: o.y + COLGANTE.r + 0.12 + a * a * 1.1, v: seno(v + 0.25) }; };
/** Hasta dónde llega la masa (alto) a los `t` segundos. `T` = en cuánto llega a la cima. */
export const masa = (t, T, de = -2.6) => { if (t < 4) return de; const k = (t - 4) / (T - 4), y = de + (CIMA - 0.55 - de) * k; return y > CIMA - 0.55 ? CIMA - 0.55 : y; };
