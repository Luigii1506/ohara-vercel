// El piso del concierto de Onigashima, por dentro: paredes, calderos y puertas. Lo usan las reglas, los que juegan solos y el dibujo: lo que se ve es lo que choca.
// Sin callejones sin salida: a cada cuarto se entra por dos lados y a cada pared se le puede dar la vuelta. Es igual de un lado y del otro (girado), para que ningún lugar tenga ventaja.
//   x = izquierda (−) a derecha (+) · z = fondo, donde canta Queen (−) a la cámara (+). En metros.
/** Lo ancho de una pared, lo que mide cada quien y el caldero. */
export const GRUESO = 0.5, CUERPO = 0.4, OLLA = 0.78;
const corta = (n) => Math.round(n * 1000) / 1000, hechos = new Map();
/** El lugar crece con cuánta gente juega: con 4 es más chico, para que siempre haya alguien cerca. */
export function mapa(n) {
  const c = Math.min(8, Math.max(4, n)); if (hechos.has(c)) return hechos.get(c); const e = 0.82 + (c - 4) * 0.045, k = (v) => corta(v * e), W = k(13), H = k(11.5), g = GRUESO / 2, muros = [];
  const h = (x0, x1, z) => muros.push({ x0: corta(k(x0) - g), x1: corta(k(x1) + g), z0: corta(k(z) - g), z1: corta(k(z) + g), eje: "x" }), v = (z0, z1, x) => muros.push({ x0: corta(k(x) - g), x1: corta(k(x) + g), z0: corta(k(z0) - g), z1: corta(k(z1) + g), eje: "z" });
  for (const s of [-1, 1]) { // el cuarto de en medio: cuatro entradas
    h(-4, -1.65, s * 3.5); h(1.65, 4, s * 3.5); v(-3.5, -1.55, s * 4); v(1.55, 3.5, s * 4);
    h(-2.3, 2.3, s * 7.3); v(-2.1, 2.1, s * 8.7); // lo que tapa cada puerta
    for (const q of [-1, 1]) { const [a, b] = q < 0 ? [-10.1, -6.9] : [6.9, 10.1]; h(a, b, s * 5.7); const [c0, c1] = s < 0 ? [-8.6, -5.7] : [5.7, 8.6]; v(c0, c1, q * 6.9); } // la escuadra de cada esquina
  }
  const m = { n: c, W, H, muros, ancho: corta(2.9 * e),
    ollas: [[-9.9, -8.6], [9.9, -8.6], [-9.9, 8.6], [9.9, 8.6], [0, 0]].map(([x, z]) => ({ x: k(x), z: k(z) })),
    /** Cada puerta: dónde está y hacia dónde sale. La de atrás pasa por abajo del escenario. */
    puertas: [{ x: 0, z: -H, nx: 0, nz: -1 }, { x: W, z: 0, nx: 1, nz: 0 }, { x: 0, z: H, nx: 0, nz: 1 }, { x: -W, z: 0, nx: -1, nz: 0 }],
    /** Dónde empiezan los sanos (en la orilla) y, en el desempate, los infectados. */
    afuera: [[0, -9.5], [4.7, 9.3], [-10.9, 0], [4.7, -9.3], [0, 9.5], [-4.7, -9.3], [10.9, 0], [-4.7, 9.3]].map(([x, z]) => ({ x: k(x), z: k(z) })) };
  hechos.set(c, m); return m;
}
/** Saca del muro, del caldero y de la orilla a quien se metió tantito. */
export function fuera(m, ollas, x, z, r = CUERPO) {
  for (let vez = 0; vez < 2; vez++) {
    for (const w of m.muros) {
      if (x < w.x0 - r || x > w.x1 + r || z < w.z0 - r || z > w.z1 + r) continue; const cx = Math.min(w.x1, Math.max(w.x0, x)), cz = Math.min(w.z1, Math.max(w.z0, z)), dx = x - cx, dz = z - cz, l = Math.sqrt(dx * dx + dz * dz);
      if (l >= r) continue; if (l > 0.0001) { x = cx + (dx / l) * r; z = cz + (dz / l) * r; continue; } const a = x - w.x0, b = w.x1 - x, c = z - w.z0, d = w.z1 - z, q = Math.min(a, b, c, d); if (q === a) x = w.x0 - r; else if (q === b) x = w.x1 + r; else if (q === c) z = w.z0 - r; else z = w.z1 + r;
    }
    for (const o of ollas) { const dx = x - o.x, dz = z - o.z, l = Math.sqrt(dx * dx + dz * dz), q = OLLA + r; if (l < q) { const k = l > 0.001 ? q / l : 0; x = k ? o.x + dx * k : o.x + q; z = k ? o.z + dz * k : o.z; } }
    x = Math.min(m.W - r, Math.max(r - m.W, x)); z = Math.min(m.H - r, Math.max(r - m.H, z));
  } return { x, z };
}
/** ¿Se ven? (ninguna pared en medio). `r` = qué tan gordo es lo que pasa. */
export function ve(m, ax, az, bx, bz, r = 0) {
  const dx = bx - ax, dz = bz - az; for (const w of m.muros) { let a = 0, b = 1; const corre = (p, d, lo, hi) => { if (Math.abs(d) < 1e-6) return p > lo && p < hi; let u = (lo - p) / d, q = (hi - p) / d; if (u > q) [u, q] = [q, u]; a = Math.max(a, u); b = Math.min(b, q); return a < b; }; if (corre(ax, dx, w.x0 - r, w.x1 + r) && corre(az, dz, w.z0 - r, w.z1 + r)) return false; } return true;
}
/** Hasta dónde llega derecho antes de topar. */
export function tope(m, ollas, x, z, dx, dz, largo) { let px = x, pz = z; for (let l = 0; l < largo - 0.001; ) { const q = Math.min(0.15, largo - l); l += q; const o = fuera(m, ollas, px + dx * q, pz + dz * q), va = (o.x - px) * dx + (o.z - pz) * dz; px = o.x; pz = o.z; if (va < q * 0.4) break; } return { x: px, z: pz }; }
