// La torre de dulces de «La subida de Katakuri»: por dónde va el camino, qué tan alto está el piso y dónde va cada trampa a cada hora. Lo usan las reglas (sala y teléfonos) y el dibujo: lo que se ve ES lo que se pisa y lo que pega.
// Es la pista de Slime Climb (medida del video del dueño, slime.mp4): carriles en zigzag, uno junto al otro y cada uno más alto que el anterior; entre carril y carril, una vuelta redonda.
// Medidas en metros; una persona mide 1.1. Los carriles van a lo largo de x y el siguiente queda hacia −z: por eso los puños salen SIEMPRE de la pared de −z y, si te caen para +z, vas a dar al carril de abajo.
// Solo sumas, restas, multiplicar, dividir y raíz (el seno sale de una tabla redondeada): dan lo mismo en la sala y en todos los teléfonos.
/** De centro a centro de dos carriles, media anchura para pisar, hasta dónde llega un carril (−L a L), lo largo de uno y el radio de las vueltas. */
export const PASILLO = 5.6, MEDIO = 2.6, L = 13, LARGO = L * 2, R_VUELTA = 5.4, ARCO = 8.8, NADA = -99;
/** El cuerpo y qué escalón se sube sin brincar. */
export const CUERPO = 0.34, ESCALON = 0.36;

/** Los carriles, en orden. `piso` = [desde, hasta, alto al empezar, alto al acabar] a lo largo del camino (0–26) · `barda` = caminando no te caes · `resbala` = caramelo · `medio` = más angosto: de −z no hay nada (`desde` esos metros). */
export const CARRILES = [
  { k: "salida", piso: [[0, 19, 0, 0], [19, 26, 0, 2.6]], barda: true },
  { k: "punos", piso: [[0, 19, 2.6, 2.6], [19, 26, 2.6, 5]], barda: true },
  { k: "ruedas", piso: [[0, 26, 5, 7.8]], barda: true },
  { k: "escalones", piso: [[0, 5, 7.8, 7.8], [5, 10.5, 8.6, 8.6], [10.5, 16, 9.4, 9.4], [16, 20, 10.2, 10.2], [20, 26, 10.2, 12.4]], barda: true },
  { k: "torres", piso: [[0, 19, 12.4, 12.4], [19, 26, 12.4, 14.8]], barda: true },
  { k: "rollos", piso: [[0, 4, 14.8, 14.8], [4, 19, 12.4, 12.4], [19, 20, 14.8, 14.8], [20, 26, 14.8, 16.6]], barda: true },
  { k: "brazos", piso: [[0, 19, 16.6, 16.6], [19, 26, 16.6, 19]], barda: false, resbala: 19 },
  { k: "final", piso: [[0, 26, 19, 20.2]], barda: false, resbala: 26, medio: 2, desde: 6.5 },
];
export const N = CARRILES.length, FIN = N - 1, CIMA = 20.2, ZF = -FIN * PASILLO;
/** Para dónde va cada carril (1 = +x) y a lo largo de qué z. */
export const sentido = (k) => (k % 2 ? -1 : 1), zDe = (k) => -k * PASILLO, xDe = (k, u) => sentido(k) * (u - L), uDe = (k, x) => x * sentido(k) + L;
/** La salida (antes del primer carril) y la meta (la mesa de la merienda, después del último). */
export const SALIDA = { x0: -L - 5, x1: -L, z0: -MEDIO, z1: MEDIO }, META = { x0: -L - 9, x1: -L, z0: ZF - 4, z1: ZF + 4 };
/** Rollos de crema para brincar en el primer carril: enseñan el brinco. [desde, hasta, alto] */
export const VALLAS = [[5.2, 5.9, 0.62], [15.6, 16.3, 0.62]];
/** Rollos de pastel que giran sobre el hueco: [desde, hasta, a qué lado, hacia dónde gira]. Miden R_ROLLO y te van llevando a `GIRA` m/s. */
export const ROLLOS = [[4, 11.6, -1.35, 1], [4, 11.6, 0.85, -1], [11.6, 19, 0.2, 1]], R_ROLLO = 1.15, GIRA = 1.15;
/** Columnas de pastel pegadas a la pared, junto a los rollos: de ese lado no hay hueco donde quedarse atorado. [desde, hasta, a partir de qué lado, alto] */
export const COLUMNAS = [[4, 11.6, -2.45, 15.9], [11.6, 19, -0.95, 15.9]];

const perfil = (k, u) => { const l = CARRILES[k].piso, v = u < 0 ? 0 : u > LARGO ? LARGO : u; for (const [a, b, p, q] of l) if (v <= b) { if (v < a) continue; return p + ((q - p) * (v - a)) / (b - a); } return l[l.length - 1][3]; };
export const altoDe = (k) => CARRILES[k].piso[0][2];
/** En qué carril cae esa z (−1 = afuera). */
export const carrilEn = (z) => { const k = Math.floor((PASILLO / 2 - z) / PASILLO); return k >= 0 && k < N ? k : -1; };
/** La vuelta que hay de ese lado: entre qué carriles y su centro. */
const VUELTAS = Array.from({ length: N - 1 }, (_, k) => ({ k, s: sentido(k), x: sentido(k) * L, z: zDe(k) - PASILLO / 2, h: CARRILES[k + 1].piso[0][2] }));
export { VUELTAS };
export function vueltaEn(x, z) { const s = x > L ? 1 : x < -L ? -1 : 0; if (!s) return null; for (const v of VUELTAS) if (v.s === s) { const dx = x - v.x, dz = z - v.z; if (dx * dx + dz * dz < R_VUELTA * R_VUELTA) return v; } return null; }

/** El piso en ese punto. NADA = al vacío, a la masa. */
export function suelo(x, z) {
  if (x > SALIDA.x0 && x <= SALIDA.x1 && z > SALIDA.z0 && z < SALIDA.z1) return 0;
  if (x > META.x0 && x <= META.x1 && z > META.z0 && z < META.z1) return CIMA;
  if (x > L || x < -L) { const v = vueltaEn(x, z); return v ? v.h : NADA; }
  const k = carrilEn(z); if (k < 0) return NADA; const c = CARRILES[k], q = z - zDe(k); const u = uDe(k, x); if (c.medio && u > c.desde && q < -c.medio) return NADA; let y = perfil(k, u);
  if (k === 0) { for (const [a, b, h] of VALLAS) if (u > a && u < b) y += h; }
  else if (c.k === "rollos") { for (const [a, b, d, h] of COLUMNAS) if (u > a && u < b && q < d) return h; for (const [a, b, d] of ROLLOS) if (u > a && u < b) { const e = q - d, w = R_ROLLO * R_ROLLO - e * e; if (w > 0) { const h = altoDe(k) - R_ROLLO + Math.sqrt(w); if (h > y) y = h; } } }
  return y;
}
/** Parado en un rollo: hacia dónde te lleva (m/s en z). `y` = qué tan alto estás. */
export function arrastra(x, z, y) {
  const k = carrilEn(z); if (k < 0 || CARRILES[k].k !== "rollos" || x > L || x < -L) return 0; const u = uDe(k, x), q = z - zDe(k);
  for (const [a, b, d, g] of ROLLOS) if (u > a && u < b) { const e = q - d; if (e * e < R_ROLLO * R_ROLLO && y > altoDe(k) - R_ROLLO + 0.02) return g * GIRA + (e > 0.62 ? (e - 0.62) * 7 : e < -0.62 ? (e + 0.62) * 7 : 0); } return 0;
}
/** ¿Ese piso es de caramelo? */
export const resbala = (x, z) => { if (x > L || x < -L) return false; const k = carrilEn(z); return k >= 0 && uDe(k, x) < (CARRILES[k].resbala ?? 0); };
/** La reja de las vueltas: nadie se sale por ahí, ni rodando (`ALTA` = lo que mide). */
export const ALTA = 1.7;
export function reja(o, y) { if (o.x <= L && o.x >= -L) return false; const v = VUELTAS.find((q) => q.s * o.x > 0 && y > q.h - 0.5 && y < q.h + ALTA && Math.abs(o.z - q.z) < R_VUELTA + 0.6); if (!v) return false; const dx = o.x - v.x, dz = o.z - v.z, l = Math.sqrt(dx * dx + dz * dz), r = R_VUELTA - CUERPO - 0.1; if (l <= r) return false; o.x = v.x + (dx * r) / l; o.z = v.z + (dz * r) / l; return true; }
/** Hasta dónde se puede caminar sin brincar la orilla: regresa el punto acomodado. `y` = tu piso. */
export function orilla(o, y) {
  const m = CUERPO;
  if (o.x <= -L && o.z > SALIDA.z0 - 0.4 && y < 1) { o.x = Math.max(o.x, SALIDA.x0 + m); o.z = Math.max(SALIDA.z0 + m, Math.min(SALIDA.z1 - m, o.z)); return; }
  if (o.x <= -L && y > CIMA - 0.5) { o.x = Math.max(o.x, META.x0 + m); if (o.x < -L - 0.5) o.z = Math.max(META.z0 + m, Math.min(META.z1 - m, o.z)); return; }
  if (o.x > L || o.x < -L) return void reja(o, y);
  const k = carrilEn(o.z); if (k < 0) { if (o.z > MEDIO - m && y < 3) o.z = MEDIO - m; return; } if (!CARRILES[k].barda) return; const tope = zDe(k) + MEDIO - m; if (o.z > tope && suelo(o.x, zDe(k) + PASILLO / 2 + 0.2) < y - 0.6 && perfil(k, uDe(k, o.x)) > y - 0.6) o.z = tope;
}

/** Cuánto camino lleva quien está ahí (metros desde la salida). */
export const TOTAL = N * LARGO + (N - 1) * ARCO, TRAMO = LARGO + ARCO;
export function avance(x, z) {
  if (x >= -L && x <= L) { const k = Math.max(0, carrilEn(z)); return k * TRAMO + uDe(k, x); }
  if (x < -L && z > SALIDA.z0 - 0.5) return x + L; if (x < -L && z < ZF + PASILLO / 2) return TOTAL + (-L - x);
  const v = VUELTAS.find((q) => q.s * x > 0 && Math.abs(z - q.z) < R_VUELTA + 0.2); if (!v) return 0; const f = (v.z + PASILLO / 2 - z) / PASILLO; return v.k * TRAMO + LARGO + ARCO * (f < 0 ? 0 : f > 1 ? 1 : f);
}
/** El punto del camino a esos metros, y hacia dónde va (para la cámara, los que juegan solos y la entrada). */
export function punto(s) {
  if (s <= 0) return { x: -L + s, z: 0, dx: 1, dz: 0 }; if (s >= TOTAL) return { x: -L - (s - TOTAL), z: ZF, dx: -1, dz: 0 };
  const k = Math.min(N - 1, Math.floor(s / TRAMO)), u = s - k * TRAMO, g = sentido(k); if (u <= LARGO) return { x: xDe(k, u), z: zDe(k), dx: g, dz: 0 };
  const v = VUELTAS[k], a = ((u - LARGO) / ARCO) * Math.PI; return { x: v.x + g * Math.sin(a) * (PASILLO / 2), z: v.z + Math.cos(a) * (PASILLO / 2), dx: g * Math.cos(a), dz: -Math.sin(a) };
}

// ---------- Las trampas ----------
const T256 = Array.from({ length: 257 }, (_, i) => Math.round(Math.sin((i / 256) * Math.PI * 2) * 1e6) / 1e6);
/** Seno por vueltas (0–1), igual en todos los aparatos. */
export const seno = (v) => { const f = (v - Math.floor(v)) * 256, i = Math.floor(f); return T256[i] + (T256[i + 1] - T256[i]) * (f - i); };
const dado = (a, b) => { let t = (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(b + 1, 0xc2b2ae35)) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Los puños: media anchura, alto, hasta dónde llegan, y los tiempos de cada golpe (s): se asoma y tiembla, sale, se queda, regresa. */
export const PUNO = { w: 0.95, h: 1.55, llega: 3.7, asoma: 0.45, sale: 0.13, queda: 0.5, vuelve: 0.55 };
export const RUEDA = { r: 1.05, w: 0.62, v: 6.4 }, TORRE = { r: 0.62, h: 2.2 }, BRAZO = { l: 1.75, r: 0.2, h: 0.62, poste: 0.34 }, DONA = { r: 0.95, lado: 2.7 }, REBOTE = { r: 0.95 };
/** El mochi que rebota: te avienta al carril de arriba si vas para allá. [carril, a cuánto, a qué lado] */
export const REBOTES = [[0, 9.2, -1.2], [0, 12.6, 0.9], [6, 13.4, -1.75]].map(([k, u, q]) => ({ k, x: xDe(k, u), z: zDe(k) + q, y: perfil(k, u) }));
/**
 * Lo que hay en la torre en esta partida: sale de `mapa` (un número) y de la dificultad, así cada teléfono lo pone igual que la sala.
 * `ritmo` = qué tan seguido va todo (1 = normal; menos = más rápido) · `g` = cuántas rondas van (cada una, un poco más rápido).
 */
export function trampas(mapa, c, g = 0) {
  const k = c.ritmo * (g > 2 ? 0.82 : 1 - g * 0.06), r = (n) => dado(mapa, n), lado = (n) => (r(n) < 0.5 ? -1 : 1), l = [];
  const puno = (carril, u, T, f, id) => l.push({ t: "puno", id, k: carril, x: xDe(carril, u), z: zDe(carril) - PASILLO / 2, y: perfil(carril, u), T: T * k, f });
  const giro = lado(1) > 0, b = r(2); [4.6, 9.6, 14.6].forEach((u, i) => puno(1, u, 2.7, b + (giro ? i : 2 - i) * 0.36, i)); const e = r(3); [8, 13.4, 18].forEach((u, i) => puno(3, u, 2.5, e + i * 0.41, 3 + i));
  l.push({ t: "ruedas", id: 10, k: 2, cada: c.cada * k, f: r(4), m: mapa });
  const n = c.torres; for (let i = 0; i < n; i++) l.push({ t: "torre", id: 20 + i, k: 4, x: xDe(4, 3.4 + (i * 14) / (n - 1)), z: zDe(4), y: 12.4, a: 1.75, T: (3 + r(30 + i) * 0.7) * k, f: r(40 + i), s: i % 2 ? 1 : -1 });
  const m = c.brazos; for (let i = 0; i < m; i++) { const u = 3.6 + (i * 13) / (m - 1); l.push({ t: "brazo", id: 30 + i, k: 6, x: xDe(6, u), z: zDe(6) + (i % 2 ? 0.95 : -0.75) * (i === m - 1 && m > 3 ? 0.9 : 1), y: 16.6, T: (2.5 + r(50 + i) * 0.4) * k, f: r(60 + i), s: i % 2 ? 1 : -1 }); }
  for (let i = 0; i < 2; i++) l.push({ t: "torre", id: 40 + i, k: 7, x: xDe(7, 4 + i * 3.6), z: zDe(7), y: perfil(7, 4 + i * 3.6), a: 1.2, T: 2.9 * k, f: r(70) + i * 0.5, s: 1 });
  for (let i = 0; i < 3; i++) l.push({ t: "dona", id: 50 + i, k: 7, x: xDe(7, 12.6 + i * 4.3), z: zDe(7) + 0.35, y: perfil(7, 12.6 + i * 4.3), T: 2.9 * k, f: r(71) + i * 0.37 });
  return l;
}
/** Un puño a esa hora: cuánto sale de la pared (m) y si va saliendo (ahí te avienta) o avisando. */
export function puno(o, t) {
  const f = t / o.T + o.f, s = (f - Math.floor(f)) * o.T, P = PUNO, de = o.T - P.asoma - P.sale - P.queda - P.vuelve; if (s < de) return { e: 0, va: 0, avisa: 0 }; let q = s - de;
  if (q < P.asoma) return { e: 0.28, va: 0, avisa: q / P.asoma }; q -= P.asoma; if (q < P.sale) return { e: 0.28 + (P.llega - 0.28) * (q / P.sale), va: 1, avisa: 0 }; q -= P.sale; if (q < P.queda) return { e: P.llega, va: q < 0.06 ? 1 : 0, avisa: 0 }; q -= P.queda; const v = 1 - q / P.vuelve; return { e: P.llega * v * v * (3 - 2 * v), va: 0, avisa: 0 };
}
/** Las donas que bajan rodando: [cuál, x, y, z] de cada una a esa hora. Tres pistas; nunca dos seguidas en la misma. */
export function ruedas(o, t) {
  const l = [], dura = (LARGO + 7) / RUEDA.v, n1 = Math.floor(t / o.cada + o.f), n0 = Math.floor((t - dura) / o.cada + o.f) + 1; let antes = -1;
  for (let n = n0 - 1; n <= n1; n++) { let p = Math.floor(dado(o.m + 17, n) * 3); const q = Math.floor(dado(o.m + 17, n - 1) * 3); if (p === q) p = (p + 1 + (dado(o.m + 5, n) < 0.5 ? 1 : 0)) % 3; antes = p; if (n < n0) continue; const d = (t - (n - o.f) * o.cada) * RUEDA.v, u = LARGO + 1.5 - d, x = xDe(2, u); l.push([n, x, u > LARGO ? 7.8 : u < 0 ? 5 : perfil(2, u), zDe(2) + (p - 1) * 1.72]); } void antes;
  return l;
}
/** Una torre de donas que va de lado a lado: su z y para dónde va. */
export const torre = (o, t) => { const v = t / o.T + o.f; return { z: o.z + seno(v) * o.a * o.s, v: seno(v + 0.25) * o.s }; };
/** El brazo que gira: hacia dónde apunta. Son dos, uno de cada lado del poste. */
export const brazo = (o, t) => { const v = (t / o.T) * o.s + o.f; return { x: seno(v + 0.25), z: seno(v) }; };
/** La dona que cuelga: su z, qué tan alto y para dónde va. */
export const dona = (o, t) => { const v = t / o.T + o.f, a = seno(v); return { z: o.z + a * DONA.lado, y: o.y + 1.05 + a * a * 0.75, v: seno(v + 0.25) }; };
/** Hasta dónde llega la masa (alto) a los `t` segundos. `T` = en cuánto llega a la cima. */
export const masa = (t, T, de = -2.6) => { if (t < 4) return de; const k = (t - 4) / (T - 4), y = de + (CIMA - 0.55 - de) * k; return y > CIMA - 0.55 ? CIMA - 0.55 : y; };
