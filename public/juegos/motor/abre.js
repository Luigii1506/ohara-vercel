// En computadora sobra pantalla: la cámara que te sigue se abre hasta que se ve la cancha completa, mientras la gente quede de buen tamaño (`PX` pixeles por unidad). En una ventana chica se abre lo que quepa y te sigue menos.
// En el teléfono no cambia nada (`tactil`). `mia` = la toma que te sigue · `toda` = la de la cancha completa · las dos { x, y, z, w, h, tilt, dist, e }.
export function abre(mia, toda, tactil, PX = Math.min(50, Math.max(40, innerHeight / 18))) {
  const W = innerWidth, H = innerHeight; if (tactil || W <= H || H < 480) return mia;
  const h = Math.max(mia.h, Math.min(toda.h, H / PX)), de = (ve, chica, cabe) => Math.min(1, Math.max(0, (ve - chica) / Math.max(0.01, cabe - chica))), k = de(h, mia.h, toda.h), kx = Math.max(k, de((h * W) / H, mia.w, toda.w)), m = (a, b, q = k) => a + (b - a) * q; // 1 = ya cabe completa: la cámara se queda quieta
  return { ...mia, x: m(mia.x, toda.x, kx), y: m(mia.y, toda.y), z: m(mia.z, toda.z), w: Math.min(m(mia.w, toda.w, kx), Math.max(mia.w, W / PX)), h, tilt: m(mia.tilt, toda.tilt), dist: m(mia.dist, toda.dist) };
}
/** La cancha completa, de orilla a orilla, contando que lo que está más cerca de la cámara se ve más grande. `r` = medio ancho · `rz` = medio fondo · `alto` = lo que mide la gente (para que no se le corte la cabeza a quien está hasta atrás) · `y` = altura del piso. */
export function completa({ r, rz = r, y = 0, alto = 2.4, tilt = 0.92, dist = 34 }) {
  const c = Math.cos(tilt), s = Math.sin(tilt), ve = (b, z, z0) => ((b * c - (z - z0) * s) * dist) / (dist - (b * s + (z - z0) * c)); let z = 0; for (let i = 0; i < 12; i++) z -= (ve(alto, -rz, z) + ve(0, rz, z)) / 2 / s;
  let w = 0; for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); w = Math.max(w, (Math.cos(a) * r * dist) / (dist - (Math.sin(a) * rz - z) * c)); } return { x: 0, y, z, w: w * 2, h: ve(alto, -rz, z) * 2, tilt, dist };
}
