// Quien corre sola: maneja con los mismos controles que una persona (`c` de manejo.js). `habil` de 0 a 1. Qué hace con los objetos está en wavers-bot.js.
import { gira } from "./pista.js";
import { VUELTA, bola, camino, dedoPara, metro, pica } from "./manejo.js";
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function crearBot(semilla, habil = 0.7) {
  let r = (semilla * 7919 + 13) % 2147483647; const azar = () => ((r = (r * 16807) % 2147483647) / 2147483647), c = { u: 0, toca: true, derrapa: false, manual: true, sola: false, cuida: habil > 0.25, ayuda: 0.8, n: 0, hora: 0 }; let va = (azar() - 0.5) * 7, otra = 0, hace = 0, atajo = false, pasando = false, brinco = false;
  /** `estorbos` = [{ i, lat, r }] lo que hay tirado en la pista. */
  return { c, azar, piensa(w, P, dt, hora = 0, estorbos = []) {
    c.hora = hora; if (w.truco === 1 && !brinco && azar() < 0.3 + habil * 0.65) pica(w, P, hora); brinco = w.truco > 0; if ((otra -= dt) <= 0) { otra = 2 + azar() * 3; va = (azar() - 0.5) * 2 * (3.2 + (1 - habil) * 1.4); }
    const C = camino(w, P), n = metro(w), L = 7 + w.v * 0.5, M = (s) => C.M(n + Math.round((w.v * s) / C.paso)), q = C.M(n + Math.round(L / C.paso)), cur = M(0.95).curva, tope = q.w - 2.3; let lat = clamp(va * 0.5 + Math.sign(cur) * Math.min(3, Math.abs(cur) * 120) * habil, -tope, tope);
    // Rodea lo que tiene enfrente: lo macizo, lo que frena y lo que hay tirado.
    if (w.r < 0 && (hace -= dt) <= 0) { hace = 0.12; const ve = []; for (let e = 4; e < w.v * 1.15; e += 4) { const m = P.M(w.i + e); for (const k of m.muros ?? []) ve.push([k.lat - k.r - 1.5, k.lat + k.r + 1.5]); for (const z of m.zonas ?? []) ve.push([z.l0 - 0.9, z.l1 + 0.9]); } const cerca = (i) => { let d = i - w.i; if (d < -P.N / 2) d += P.N; return d > 1 && d < w.v * 0.95; }; for (const b of P.bolas) if (cerca(b.i)) { const l = bola(P, b, hora + 0.5).lat; ve.push([l - 2.4, l + 2.4]); } for (const o of estorbos) if (cerca(o.i) && azar() < 0.6 + habil * 0.4) ve.push([o.lat - 1.9, o.lat + 1.9]); c.evita = ve; }
    if (w.r < 0 && c.evita?.length) { let mejor = lat, costo = Infinity; for (let l = -tope - 0.6; l <= tope + 0.6; l += 0.5) { const k = c.evita.reduce((s, [a, b]) => s + (l > a && l < b ? 6 : 0), 0) + Math.abs(l - w.lat) * 0.5 + Math.abs(l - lat) * 0.15; if (k < costo) { costo = k; mejor = l; } } lat = mejor; }
    // A veces toma el atajo
    let x = q.x - q.tz * lat, z = q.z + q.tx * lat; if (w.r >= 0) { x = q.x; z = q.z; } else if (P.ramales.length) { const A = P.ramales[0]; let d = A.i0 - w.i; if (d < -P.N / 2) d += P.N; const cerca = d < 45 && d > -16; if (cerca && !pasando) atajo = azar() < 0.1 + habil * 0.45; pasando = cerca; if (cerca && atajo && d < 24) { const e = A.M(Math.max(6, Math.round(L - d))); x = e.x; z = e.z; } }
    const falta = gira(Math.atan2(z - w.z, x - w.x) - w.a + w.pat), pide = (falta * 2 * Math.max(w.v, 8)) / L;
    // Derrapando va viendo para adentro: suelta cuando ya ve hacia donde sigue el camino.
    if (w.der) { c.u = clamp(w.der * dedoPara(pide * w.der, c.manual) + Math.sin(w.t * 11) * 0.75 * habil, -1, 1); /* de lado a lado: carga sin dejar de ir a donde va */ const sobra = gira(M(0.95 - habil * 0.1).a - w.a) * w.der; if (sobra < -0.16 || (sobra < 0.03 && w.nivel >= 1)) c.derrapa = false; }
    else { c.u = clamp(pide / VUELTA, -1, 1); c.derrapa = Math.abs(cur) > 0.014 && gira(M(1.5).a - w.a) * Math.sign(cur) > 0.34 && Math.sign(pide) === Math.sign(cur) && Math.abs(pide) > 0.16; } return c;
  } };
}
