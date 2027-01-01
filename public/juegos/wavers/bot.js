// Quien corre sola: maneja con los mismos controles que una persona (`c` de manejo.js). `habil` de 0 a 1.
import { gira } from "./pista.js";
import { VUELTA, dedoPara, usa } from "./manejo.js";
export function crearBot(semilla, habil = 0.7) {
  let r = (semilla * 7919 + 13) % 2147483647; const azar = () => ((r = (r * 16807) % 2147483647) / 2147483647), c = { u: 0, toca: true, derrapa: false, manual: true, sola: false, cuida: true, ayuda: 0.8 }; let va = (azar() - 0.5) * 7, otra = 0, espera = 1 + azar() * 3;
  return { c, piensa(w, P, dt) {
    if ((otra -= dt) <= 0) { otra = 2 + azar() * 3; va = (azar() - 0.5) * 2 * (3.2 + (1 - habil) * 1.4); }
    const L = 7 + w.v * 0.5, M = (s) => P.M(w.i + Math.round((w.v * s) / P.paso)), q = P.M(w.i + Math.round(L / P.paso)), cur = M(0.95).curva, lat = Math.max(-4.4, Math.min(4.4, va * 0.5 + Math.sign(cur) * Math.min(3, Math.abs(cur) * 120) * habil)), x = q.x - q.tz * lat, z = q.z + q.tx * lat;
    const falta = gira(Math.atan2(z - w.z, x - w.x) - w.a + w.pat), pide = (falta * 2 * Math.max(w.v, 8)) / L;
    // Derrapando va viendo para adentro: suelta cuando ya ve hacia donde sigue el camino.
    if (w.der) { c.u = Math.max(-1, Math.min(1, w.der * dedoPara(pide * w.der, c.manual) + Math.sin(w.t * 11) * 0.75 * habil)); /* de lado a lado: carga sin dejar de ir a donde va */ const sobra = gira(M(0.95 - habil * 0.1).a - w.a) * w.der; if (sobra < -0.16 || (sobra < 0.03 && w.nivel >= 1)) c.derrapa = false; }
    else { c.u = Math.max(-1, Math.min(1, pide / VUELTA)); c.derrapa = Math.abs(cur) > 0.014 && gira(M(1.5).a - w.a) * Math.sign(cur) > 0.34 && Math.sign(pide) === Math.sign(cur) && Math.abs(pide) > 0.16; }
    if (w.dial && (espera -= dt) <= 0 && Math.abs(cur) < 0.01) { usa(w); espera = 1 + azar() * 3; } return c;
  } };
}
