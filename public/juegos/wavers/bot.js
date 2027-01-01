// Quien corre sola: maneja con los mismos controles que una persona (`c` de manejo.js). `habil` de 0 a 1.
import { gira } from "./pista.js";
import { DERRAPE, VUELTA, usa } from "./manejo.js";
export function crearBot(semilla, habil = 0.7) {
  let r = (semilla * 7919 + 13) % 2147483647; const azar = () => ((r = (r * 16807) % 2147483647) / 2147483647), c = { u: 0, toca: true, derrapa: false, experto: true, ayuda: true }; let va = (azar() - 0.5) * 7, otra = 0, espera = 1 + azar() * 3;
  return { c, piensa(w, P, dt) {
    if ((otra -= dt) <= 0) { otra = 2 + azar() * 3; va = (azar() - 0.5) * 2 * (3.6 + (1 - habil) * 1.6); }
    const lejos = 7 + w.v * 0.42, q = P.M(w.i + Math.round(lejos / P.paso)), cur = P.M(w.i + Math.round(w.v * 0.7)).curva, lat = Math.max(-4.9, Math.min(4.9, va * 0.55 + Math.sign(cur) * Math.min(3.6, Math.abs(cur) * 110) * habil)), x = q.x - q.tz * lat, z = q.z + q.tx * lat, falta = gira(Math.atan2(z - w.z, x - w.x) - w.a + w.patina), pide = falta * 3.1;
    if (w.der) { const k = w.der, p = pide * k; c.u = k * (p >= DERRAPE.base ? Math.min(1, Math.pow((p - DERRAPE.base) / DERRAPE.adentro, 1 / 1.25)) : Math.max(-1, (p - DERRAPE.base) / DERRAPE.afuera)); if (p < 0.04 || (p < 0.3 && w.nivel >= 1 && habil < 0.8) || (p < 0.16 && w.nivel >= 1)) c.derrapa = false; }
    else { c.u = Math.max(-1, Math.min(1, pide / VUELTA)); c.derrapa = Math.abs(pide) > 0.7 - habil * 0.32 && Math.abs(cur) > 0.02 - habil * 0.011; }
    if (w.dial && (espera -= dt) <= 0 && Math.abs(cur) < 0.01) { usa(w); espera = 1 + azar() * 3; } return c;
  } };
}
