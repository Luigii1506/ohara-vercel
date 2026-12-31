// La isla de Jaya de «Los pájaros del sur»: dónde hay suelo, qué tan alto y por dónde se sube. Lo usan las reglas (sala y teléfonos) y el dibujo: lo que se ve ES lo que se pisa.
// Medidas en metros; una persona mide 1.1. +x = este (Mock Town), +z = sur (el barco varado), −x = oeste (el tocón gigante), −z = norte (la casa de Cricket). En medio, la montaña de tres pisos.
// Solo sumas, restas, multiplicar, dividir y raíz: dan exactamente lo mismo en la sala y en todos los teléfonos (nada de sin / hypot en lo que se cuenta).
/** Hasta dónde se camina, lo que mide el cuerpo y qué escalón se sube sin saltar. */
export const R_ISLA = 26, CUERPO = 0.36, ESCALON = 0.56;
/** Los pisos de la montaña y los corrales: a qué distancia del centro y qué tan grandes. */
export const PISOS = [0, 2.4, 5, 8], R_CORRAL = 20.4, CORRAL = 2.3;

const C = (x, z, r, h, k) => ({ t: "c", x, z, r, h, k }), B = (x0, z0, x1, z1, h, k) => ({ t: "b", x0, z0, x1, z1, h, k });
/** Subida: (x, z) = arriba, baja hacia (ux, uz) a lo largo de `l`, `w` = la mitad de lo ancho, de `h1` a `h0`. */
const S = (x, z, ux, uz, l, w, h0, h1, k) => ({ t: "s", x, z, ux, uz, l, w, h0, h1, h: h1, k });
const [, P1, P2, P3] = PISOS;
export const MONTE = [
  C(0, 0, 9.2, P1, "p1"), C(-6.2, -5.2, 5.2, P1, "p1"), C(6.6, -4.6, 4.6, P1, "p1"), C(5.6, 5.8, 4.8, P1, "p1"), C(-6.4, 5.2, 4.4, P1, "p1"),
  C(-1.2, -1.4, 5, P2, "p2"), C(3.4, -2.6, 3.6, P2, "p2"), C(-3.2, 2.2, 3, P2, "p2"),
  C(-1, -2.2, 2.9, P3, "p3"),
];
export const SUBIDAS = [
  S(9, 0, 1, 0, 5.2, 1.5, 0, P1, "tierra"), S(-9, 0, -1, 0, 5.2, 1.5, 0, P1, "tierra"), S(0, 9, 0, 1, 5.2, 1.5, 0, P1, "tierra"), S(0, -9, 0, -1, 5.2, 1.5, 0, P1, "tierra"),
  S(0.8, 3.0, 0, 1, 4.4, 1.25, P1, P2, "tierra"), S(-5.5, -3.5, -1, 0, 4.4, 1.25, P1, P2, "tierra"), S(6.15, -4.66, 0.8, -0.6, 4.4, 1.25, P1, P2, "tierra"),
  S(1.7, -2.4, 1, 0, 4.7, 1.15, P2, P3, "escalera"),
];
/** Los cuatro lugares con techo: de ahí también se vuela. */
export const TECHOS = [
  B(18, -3.7, 21.8, -0.15, 3.1, "taberna"), B(18.9, 1.05, 23.1, 4.2, 2.6, "tienda"), S(22.6, 0.45, -1, 0, 4.2, 0.62, 0, 2.6, "escalera"),
  B(-2.7, -22.5, 2.7, -19.6, 3.2, "cricket"), S(0, -22.4, 0, -1, 3.7, 1, 0, 3.2, "tabla"),
  C(-20, 0, 2.5, 3, "tocon"), S(-22.3, 0, -1, 0, 3.6, 0.95, 0, 3, "raiz"),
  B(-3.4, 19, 3.4, 22, 2.8, "barco"), S(0, 21.9, 0, 1, 3.9, 1, 0, 2.8, "tabla"),
];
/** Troncos y piedras: `h` alta = no se sube. */
const T = (x, z, r, v) => ({ ...C(x, z, r, 99, "arbol"), v }), P = (x, z, r, h) => C(x, z, r, h, "piedra");
export const ESTORBOS = [
  T(-8.7, -7.3, 0.6, 0), T(8.3, 8.1, 0.6, 1), T(-8.3, 7.1, 0.55, 2), T(5.1, -8, 0.5, 3), T(-4.6, -8.7, 0.45, 1), T(4.6, 9.1, 0.42, 2),
  T(15, 14.6, 0.75, 0), T(-15.2, 14.2, 0.75, 1), T(-14.8, -14.8, 0.75, 2), T(14.6, -15.2, 0.75, 3), T(17.6, 17, 0.5, 2), T(-17.8, 16.8, 0.5, 0), T(-17.2, -17.6, 0.5, 3), T(17.4, -17.4, 0.5, 1),
  P(12.8, 17.6, 0.95, 1.1), P(-12.4, 17.4, 0.9, 1), P(-12.6, -17.8, 1, 1.2), P(12.2, -17.8, 0.9, 1), P(16.6, 11.6, 0.6, 0.5), P(-16.4, 11.2, 0.62, 0.5), P(-11.6, -16.2, 0.55, 0.5), P(11.4, -16.4, 0.55, 0.5),
];
export const FORMAS = [...MONTE, ...SUBIDAS, ...TECHOS, ...ESTORBOS];
/** Lo mismo, separado: así cada cuenta recorre una lista corta. */
const redondas = FORMAS.filter((f) => f.t === "c"), cuadradas = FORMAS.filter((f) => f.t === "b"), subidas = FORMAS.filter((f) => f.t === "s"), RAIZ = 0.7;

/** Qué tan alto está una subida a lo largo (`s` = metros desde arriba). */
const altura = (f, s) => (s <= 0 ? f.h1 : s >= f.l ? f.h0 : f.h1 + ((f.h0 - f.h1) * s) / f.l);
/** El suelo en ese punto. */
export function suelo(x, z) {
  let y = 0;
  for (const f of redondas) if (f.h > y) { const dx = x - f.x, dz = z - f.z; if (dx * dx + dz * dz < f.r * f.r) y = f.h; }
  for (const f of cuadradas) if (f.h > y && x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1) y = f.h;
  for (const f of subidas) if (f.h > y) { const dx = x - f.x, dz = z - f.z, s = dx * f.ux + dz * f.uz, q = dz * f.ux - dx * f.uz; if (s > -RAIZ && s < f.l && q < f.w && q > -f.w) { const h = altura(f, s); if (h > y) y = h; } }
  return y;
}
/** Saca a `o` de lo que le queda más alto que un escalón: se resbala por la pared. `c` = lo que mide. Regresa si chocó. */
export function libra(o, y, c = CUERPO) {
  let choco = false; const alto = y + ESCALON;
  for (let v = 0; v < 2; v++) {
    for (const f of redondas) { if (f.h <= alto) continue; const dx = o.x - f.x, dz = o.z - f.z, m = f.r + c, l2 = dx * dx + dz * dz; if (l2 >= m * m) continue; const l = Math.sqrt(l2); choco = true; if (l < 0.001) o.x = f.x + m; else { o.x = f.x + (dx * m) / l; o.z = f.z + (dz * m) / l; } }
    for (const f of cuadradas) {
      if (f.h <= alto || o.x <= f.x0 - c || o.x >= f.x1 + c || o.z <= f.z0 - c || o.z >= f.z1 + c) continue; choco = true;
      const a = o.x - f.x0 + c, b = f.x1 + c - o.x, d = o.z - f.z0 + c, e = f.z1 + c - o.z, m = Math.min(a, b, d, e); if (m === a) o.x = f.x0 - c; else if (m === b) o.x = f.x1 + c; else if (m === d) o.z = f.z0 - c; else o.z = f.z1 + c;
    }
    for (const f of subidas) {
      if (f.h <= alto) continue; const dx = o.x - f.x, dz = o.z - f.z, s = dx * f.ux + dz * f.uz, q = dz * f.ux - dx * f.uz; if (s <= -RAIZ || s >= f.l || q >= f.w + c || q <= -f.w - c || altura(f, s) <= alto) continue;
      choco = true; const m = q > 0 ? f.w + c - q : -f.w - c - q; o.x -= m * f.uz; o.z += m * f.ux;
    }
  }
  const l2 = o.x * o.x + o.z * o.z; if (l2 > R_ISLA * R_ISLA) { const l = Math.sqrt(l2); o.x = (o.x * R_ISLA) / l; o.z = (o.z * R_ISLA) / l; }
  return choco;
}

// ---------- Los corrales ----------
/** Ocho lugares, todos igual de lejos del centro y de la subida más cercana (a 22.5° de ella). */
const SENO = 0.382683, COSENO = 0.92388;
export const LUGARES = [[COSENO, SENO], [SENO, COSENO], [-SENO, COSENO], [-COSENO, SENO], [-COSENO, -SENO], [-SENO, -COSENO], [SENO, -COSENO], [COSENO, -SENO]].map(([x, z]) => ({ x: x * R_CORRAL, z: z * R_CORRAL }));
/** Cuáles se usan con cuánta gente: siempre repartidos. */
const REPARTE = { 1: [2], 2: [2, 6], 3: [2, 5, 0], 4: [1, 3, 5, 7], 5: [1, 3, 4, 6, 0], 6: [1, 2, 4, 5, 6, 0], 7: [0, 1, 2, 3, 4, 5, 6], 8: [0, 1, 2, 3, 4, 5, 6, 7] };
export const corralDe = (n, giro, i) => { const l = REPARTE[n], q = LUGARES[l[(i + giro) % n]]; return { x: q.x, z: q.z }; };

/** Donde nacen los pájaros: repartidos por toda la isla y todos los pisos. */
export const NIDOS = [
  [11.6, 11.2], [-11.8, 11], [-11.4, -11.8], [11.4, -11.6], [15.4, 3.6], [-15.6, 3.8], [3.6, 15.8], [-3.8, -15.6], [15.6, -3.8], [-15.4, -3.6], [-3.6, 16], [3.8, -15.8],
  [6.6, 6.9], [-7, 5.6], [-7.6, -4.4], [8.6, -5.2], [3.2, 7.4], [-2.6, 7.8], [-3.2, -7.6], [8, 2.4], [-7.9, 1.4], [2.4, -7.8], [5.4, 3.9],
  [-4.4, 2.6], [4.8, -0.8], [-4.9, -0.4], [2.6, 1.3], [-1, 2], [3.4, -5],
];
/** La cima: ahí baja el dorado. */
export const CIMA = { x: -1.4, z: -2.2 };
