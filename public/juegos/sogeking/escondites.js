// Las dos azoteas de «Sogeking contra Van Augur» como puras cajas, y todo lo que se mide con ellas: por dónde se camina, qué tapa a quién y a qué le pega un tiro. Sin dibujos: lo usan igual la
// sala, los teléfonos y las computadoras.
//   Cada quien cuenta desde SU azotea: x = hacia su derecha · z = qué tan lejos está de la orilla que da al rival (0 = en la orilla) · y = altura. Las dos son la misma, girada media vuelta: nadie trae ventaja.
//   Para un tiro todo se pasa a los ojos de quien dispara: X = su derecha, F = hacia enfrente (su orilla está en 0; la del rival, a `lejos` metros).
export const ANCHO = 7, FONDO = 6.2, RADIO = 0.42, OJOS = 1.55, ALTO = 2.1;
/** Lo que se le puede dar a alguien: la cabeza (así de grande se ve) y el cuerpo. */
export const CABEZA = { y: 1.58, rx: 0.66, ry: 0.54, rz: 0.6 }, CUERPO = { rx: 0.36, rz: 0.3, y1: 1.12 };

/** Los escondites: cuánto miden (ancho, fondo, alto). La aspillera es un muro con una ventana: por ahí se tira… y por ahí te dan. */
export const TIPOS = {
  muro: { w: 2.3, d: 0.55, h: 2.6 },
  cajas: { w: 2.2, d: 1.05, h: 2.6 },
  barriles: { w: 2.1, d: 0.95, h: 2.55 },
  chimenea: { w: 1.9, d: 1.2, h: 3.2 },
  diana: { w: 2.3, d: 0.4, h: 2.65 },
  aspillera: { w: 3.2, d: 0.5, h: 2.7, hueco: { x: 0.5, y0: 1.14, y1: 2.05 } },
};
const e = (k, x, z) => ({ k, x, z });
/** Cómo se acomodan en cada ronda. `sale` = detrás de cuál empiezan. */
export const PLANOS = [
  { sale: 1, l: [e("muro", -4.7, 1.5), e("cajas", 0, 2.6), e("barriles", 4.7, 1.5)] },
  { sale: 0, l: [e("diana", -4.8, 2.5), e("aspillera", 0, 1.2), e("chimenea", 4.9, 2.7)] },
  { sale: 2, l: [e("chimenea", -5.2, 1.6), e("diana", -1.7, 3), e("cajas", 1.8, 1.3), e("muro", 5.2, 2.9)] },
  { sale: 1, l: [e("barriles", -3.4, 1.2), e("muro", 3.4, 1.2), e("aspillera", 0, 3.5)] },
  { sale: 2, l: [e("aspillera", -4, 1.3), e("aspillera", 4, 1.3), e("diana", 0, 3)] },
  { sale: 0, l: [e("cajas", -5, 3), e("muro", -1.9, 1.3), e("barriles", 1.9, 1.3), e("chimenea", 5, 3)] },
];
/** Lo que tapa cada escondite, IGUAL a como se dibuja (`ARMA` en mundo.js; cambiar uno = cambiar el otro): entero y ya golpeado. Cajas [x0, x1, y0, y1, medio fondo] con el centro en 0. Antes era una sola caja
 *  y tapaba por donde se veía claro (dueño 2026-12-31: «puedo apuntar pero me sale la línea»). `node prueba-sogeking.mjs` no lo ve: comparar con el dibujo. */
const barril = (x, y, z = 0.46) => [[x - 0.44, x + 0.44, y - 0.43, y - 0.26, z], [x - 0.49, x + 0.49, y - 0.26, y + 0.26, z], [x - 0.44, x + 0.44, y + 0.26, y + 0.43, z]];
const redonda = (r, cy, abajo, corte) => { const l = []; for (let y = abajo; y < cy + r - 0.01; y += 0.115) { const m = y + 0.0575 - cy, w = Math.sqrt(Math.max(0, r * r - m * m)); if (!corte || m < 0) { l.push([-w, w, y, y + 0.115, 0.12]); continue; } const c = Math.sqrt(Math.max(0, 0.476 - m * m)); l.push([0.187 * m, w, y, y + 0.115, 0.12]); if (c) l.push([-c, c, y, y + 0.115, 0.12]); if (w > 1.258 * m) l.push([-w, -1.258 * m, y, y + 0.115, 0.12]); } return l; };
const FORMA = {
  muro: [[[-1.15, 1.15, 0, 2.6, 0.28]], [[-1.15, 1.15, 0, 2.15, 0.28], [-0.57, 0, 2.15, 2.6, 0.28]]],
  cajas: [[[-1.08, 1.08, 0, 2.1, 0.5], [-1.02, -0.48, 2.1, 2.58, 0.26], [-0.33, 0.37, 2.1, 2.58, 0.34], [0.52, 1.05, 2.1, 2.58, 0.26]], [[-1.08, 1.08, 0, 1.05, 0.5], [-0.13, 1.21, 1.05, 2.08, 0.62], [-0.23, 0.43, 2.08, 2.57, 0.33]]],
  barriles: [[...[-0.52, 0.52].flatMap((x) => [...barril(x, 0.42), ...barril(x, 1.27)]), [-0.2, 0.2, 0, 1.66, 0.3], ...barril(0, 2.1), [-1, 1, 1.69, 1.98, 0.24]], [...barril(-0.52, 0.42), ...barril(0.52, 0.42), [-0.2, 0.2, 0, 0.8, 0.3], ...barril(0.52, 1.27), ...barril(0.35, 2.1)]],
  chimenea: [[[-0.95, 0.95, 0, 3.12, 0.6], [-0.65, 0.65, 3.12, 3.5, 0.24]], [[-0.95, 0.95, 0, 2.45, 0.6]]],
  diana: [[[-1.1, 1.1, 0, 0.96, 0.1], ...redonda(1.15, 1.5, 0.96)], [[-1.1, 1.1, 0, 0.96, 0.1], ...redonda(1.15, 1.5, 0.96, true)]],
  aspillera: [[[-1.58, -0.5, 0, 2.68, 0.25], [0.5, 1.58, 0, 2.68, 0.25], [-0.5, 0.5, 0, 1.14, 0.25], [-0.5, 0.5, 2.05, 2.68, 0.25]], [[-1.58, -0.5, 0, 2.68, 0.25], [0.5, 1.58, 0, 2.05, 0.25], [-0.5, 0.5, 0, 1.14, 0.25], [-0.5, 0.95, 2.05, 2.68, 0.25]]],
};
/** Ya se ve golpeado: le queda la mitad o menos. `aguante` 0 = no se rompen. */
export const golpeado = (quedan, aguante) => aguante > 1 && quedan <= aguante / 2;
/** Las cajas de un escondite: [x0, x1, y0, y1, z0, z1]. */
const hechas = new Map();
export function cajasDe(plano, n, mal = false) {
  const key = plano * 20 + n * 2 + (mal ? 1 : 0); if (hechas.has(key)) return hechas.get(key); const c = PLANOS[plano].l[n], l = FORMA[c.k][mal ? 1 : 0].map(([a, b, y0, y1, z]) => [c.x + a, c.x + b, y0, y1, c.z - z, c.z + z]); hechas.set(key, l); return l;
}
/** Dónde empieza la ronda: pegado a su escondite, tapado. */
export const salida = (plano) => { const P = PLANOS[plano], c = P.l[P.sale]; return { x: c.x, z: Math.min(FONDO - 1.1, c.z + TIPOS[c.k].d / 2 + 1.5) }; };

/** Un pasito, sin atravesar los escondites que siguen en pie (`vivos[n]` > 0) ni salirse de la azotea. Cambia `p`. */
export function mueve(p, dx, dz, plano, vivos) {
  const pasos = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2)); for (let k = 0; k < pasos; k++) { p.x += dx / pasos; p.z += dz / pasos; saca(p, plano, vivos); } return p;
}
function saca(p, plano, vivos) {
  for (let v = 0; v < 2; v++) PLANOS[plano].l.forEach((c, n) => {
    if (!vivos[n]) return; const t = TIPOS[c.k], x0 = c.x - t.w / 2, x1 = c.x + t.w / 2, z0 = c.z - t.d / 2, z1 = c.z + t.d / 2, qx = Math.max(x0, Math.min(x1, p.x)), qz = Math.max(z0, Math.min(z1, p.z)), ex = p.x - qx, ez = p.z - qz, d = Math.hypot(ex, ez); if (d >= RADIO) return;
    if (d > 1e-5) { p.x = qx + (ex / d) * RADIO; p.z = qz + (ez / d) * RADIO; return; }
    const s = [[p.x - x0, -1, 0], [x1 - p.x, 1, 0], [p.z - z0, 0, -1], [z1 - p.z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; p.x += s[1] * (s[0] + RADIO); p.z += s[2] * (s[0] + RADIO);
  });
  p.x = Math.max(-ANCHO + RADIO, Math.min(ANCHO - RADIO, p.x)); p.z = Math.max(RADIO + 0.12, Math.min(FONDO - RADIO, p.z));
}
/** ¿Se puede estar aquí? (con un poquito de perdón) */
export function cabe(x, z, plano, vivos, r = RADIO - 0.14) { if (Math.abs(x) > ANCHO - r || z < r || z > FONDO - r) return false; return !PLANOS[plano].l.some((c, n) => { if (!vivos[n]) return false; const t = TIPOS[c.k]; return Math.hypot(x - Math.max(c.x - t.w / 2, Math.min(c.x + t.w / 2, x)), z - Math.max(c.z - t.d / 2, Math.min(c.z + t.d / 2, z))) < r; }); }

/** Hacia dónde va un tiro: `g` = giro (derecha +), `a` = arriba +. En los ejes de quien dispara: [X, Y, F]. */
export const rumbo = (g, a) => [Math.sin(g) * Math.cos(a), Math.sin(a), Math.cos(g) * Math.cos(a)];
/** De un punto a otro: { g, a }. */
export const hacia = (o, q) => { const dx = q[0] - o[0], dy = q[1] - o[1], df = q[2] - o[2]; return { g: Math.atan2(dx, df), a: Math.atan2(dy, Math.hypot(dx, df)) }; };
export const ojo = (p) => [p.x, OJOS, -p.z];
/** Lo de la azotea del rival, visto por quien dispara. */
export const alla = (q, y, lejos) => [-q.x, y, lejos + q.z];
function caja(o, d, [x0, x1, y0, y1, f0, f1], max) {
  let lo = 0, hi = max; for (const [a, v, p, q] of [[o[0], d[0], x0, x1], [o[1], d[1], y0, y1], [o[2], d[2], f0, f1]]) { if (Math.abs(v) < 1e-9) { if (a < p || a > q) return null; continue; } let u = (p - a) / v, w = (q - a) / v; if (u > w) [u, w] = [w, u]; if (u > lo) lo = u; if (w < hi) hi = w; if (lo > hi) return null; } return lo > 0 ? lo : null;
}
/** El primer escondite con el que choca: { d: a cuántos metros, mio: es de mi azotea, n: cuál } o null. `mios` / `suyos` = cuántos tiros aguanta cada uno · `aguante` = los que aguantaban enteros. Al mío se le perdona la
 *  pura orilla (`ORILLA`): si por la mira se ve libre, el tiro sale. */
const ORILLA = 0.045;
export function choca(o, d, plano, mios, suyos, lejos, aguante, max = 90) {
  let m = null; PLANOS[plano].l.forEach((_, n) => {
    if (mios[n]) { // tapa solo si tampoco se libra tantito a los lados ni por arriba (así la orilla perdona y las cajas pegadas no dejan rendijas)
      const l = cajasDe(plano, n, golpeado(mios[n], aguante)), da = (dx, dy, tope) => { let r = null; for (const [x0, x1, y0, y1, z0, z1] of l) { const t = caja([o[0] + dx, o[1] + dy, o[2]], d, [x0, x1, y0, y1, -z1, -z0], r ?? tope); if (t !== null) r = t; } return r; };
      const t = da(0, 0, m?.d ?? max); if (t !== null && da(ORILLA, 0, max) !== null && da(-ORILLA, 0, max) !== null && da(0, ORILLA, max) !== null) m = { d: t, mio: true, n };
    }
    if (suyos[n]) for (const [x0, x1, y0, y1, z0, z1] of cajasDe(plano, n, golpeado(suyos[n], aguante))) { const t = caja(o, d, [-x1, -x0, y0, y1, lejos + z0, lejos + z1], m?.d ?? max); if (t !== null) m = { d: t, mio: false, n }; }
  }); return m;
}
/** ¿Le da a quien está en `q` (de la otra azotea)? `mas` = cuánto más grande cuenta. Regresa { d, cab } o null; `cab` false = al cuerpo, que NO cuenta (dueño 2026-12-31: «solo mueres si te disparan en la cabeza»). Sombreros, picos y alas tampoco. */
export function leDa(o, d, q, lejos, mas = 0) {
  const c = alla(q, CABEZA.y, lejos), rx = CABEZA.rx + mas, ry = CABEZA.ry + mas, rz = CABEZA.rz + mas, ox = (o[0] - c[0]) / rx, oy = (o[1] - c[1]) / ry, oz = (o[2] - c[2]) / rz, dx = d[0] / rx, dy = d[1] / ry, dz = d[2] / rz, A = dx * dx + dy * dy + dz * dz, B = ox * dx + oy * dy + oz * dz, D = B * B - A * (ox * ox + oy * oy + oz * oz - 1), cab = D >= 0 ? (-B - Math.sqrt(D)) / A : null;
  const cu = caja(o, d, [c[0] - CUERPO.rx - mas, c[0] + CUERPO.rx + mas, 0, CUERPO.y1, c[2] - CUERPO.rz - mas, c[2] + CUERPO.rz + mas], 200); if (cab !== null && cab > 0) return { d: cab, cab: true }; return cu === null ? null : { d: cu, cab: false };
}
/** ¿Desde aquí se le ve algo a quien está allá? Solo la cabeza, por en medio y por las orillas: es lo único que cuenta. */
export function seVe(p, q, plano, mios, suyos, lejos, aguante) {
  const o = ojo(p); return [[0, CABEZA.y], [-0.5, CABEZA.y], [0.5, CABEZA.y]].some(([x, y]) => { const c = alla(q, y, lejos); c[0] += x; const v = [c[0] - o[0], c[1] - o[1], c[2] - o[2]], l = Math.hypot(...v); return !choca(o, v.map((n) => n / l), plano, mios, suyos, lejos, aguante, l - 0.3); });
}
