// Quien juega solo en la prueba y en las simulaciones. Solo ve lo mismo que una persona: los dugongos que ya salieron de la puerta.
// Piensa unos pasos adelante (`TRAMO` ms cada uno): prueba rumbos, tira los caminos malos y sigue con los mejores, como quien va viendo los huecos.
import * as R from "./estampida-reglas.js";
import { caminantes } from "../motor/computadora.js";
const TRAMO = 140, PARTES = [1, 2, 3, 4], DIRS = [-1, 24, 20, 28, 16, 0, 12, 4, 8];
/** `listo` 0–1: qué tan rápido reacciona, qué tan lejos ve y cuánto se equivoca. Regresa `piensa(vista, hora)` → { d, g, v } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random) {
  let sig = 0, antes = -2, gana = 0; const hondo = Math.round(2 + listo * 6), ancho = Math.round(3 + listo * 17), torpe = Math.max(0, 1 - listo) * 2.6;
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.dePie(p) || t < s.wait + 120 || t < sig) return null; sig = t + 60 + azar() * Math.max(20, 300 - listo * 230); if (p.k) return null;
    const me = R.donde(s, p, t), w = s.w / 2, paso = TRAMO / PARTES.length, m = (R.VEL * paso) / 1000; let caminos = [{ x: me.x, z: me.z, c: 0, d: -2 }];
    for (let k = 0; k < hondo; k++) {
      const l = PARTES.map((q) => R.manada(s, t + k * TRAMO + q * paso).filter((o) => o.z > me.z - 7 && o.z < R.FIN_Z + 0.5)), sale = new Map();
      for (const c of caminos) for (const d of DIRS) {
        const h = d < 0 ? { x: 0, z: 0 } : R.hacia(d), y = { x: c.x, z: c.z }; let mal = c.c + (k === 0 && d === p.d ? -0.1 : 0) + (k === 0 ? azar() * torpe : 0);
        for (const vista of l) { y.x += h.x * m; y.z += h.z * m; for (const o of vista) if (R.saca(y, o)) mal += 0.2; if (y.z < -R.FIN_Z + 0.5) y.z = -R.FIN_Z + 0.5; } const { x, z } = y;
        mal += Math.max(0, Math.abs(x) - (w - 1.1)) * 0.9 + Math.max(0, z + 3.5) * 0.3 + Math.max(0, -z - 5.5) * 0.3; if (Math.abs(x) > w || z > R.FIN_Z) mal += 50; const key = `${Math.round(x * 2.5)},${Math.round(z * 2.5)}`, ya = sale.get(key); if (!ya || ya.c > mal) sale.set(key, { x, z, c: mal, d: c.d === -2 ? d : c.d });
      }
      caminos = [...sale.values()].sort((a, b) => a.c - b.c).slice(0, ancho);
    }
    const d = caminos[0].d;
    if (R.puede(p, t) && t > gana) { const v = R.alcance(s, seat, t); if (v >= 0 && azar() < 0.1 + listo * 0.2) { const o = R.donde(s, s.players[v], t), dx = o.x - me.x, dz = o.z - me.z; if (dz > -0.4 || Math.abs(o.x) > w - 2) { gana = t + 900 + azar() * 1800; antes = R.rumbo(dx, dz); return { d: antes, g: 1, v }; } } }
    if (d === p.d && d === antes) return null; antes = d; return { d };
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.62, 0.66, 0.5, 0.4, 0.55, 0.45, 0.6, 0.5][i]));
