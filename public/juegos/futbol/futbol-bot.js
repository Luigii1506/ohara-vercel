// Quien juega solo en la prueba, en la sala privada y en las simulaciones. Piensa con `piensa` de las reglas (lo mismo que quien completa un equipo), con su propia suerte.
import * as R from "./futbol-reglas.js";
import { caminantes } from "../motor/computadora.js";
/** `listo` 0–1: qué tan rápido reacciona y qué tan bien juega. Regresa `piensa(vista, hora)` → { d, g, a } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random) {
  let sig = 0; return function va(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || t < s.wait + 150 || t < sig || R.quieta(s, t)) return null; sig = t + 80 + azar() * (210 - listo * 130);
    if (s.gol) return p.d >= 0 && azar() < 0.4 ? { d: -1 } : null; const r = R.piensa(s, seat, t, azar, listo); if (r.d === p.d && !r.g && t - p.toca < 2500) return null; return { d: r.d, ...(r.g ? { g: r.g } : {}), ...(Number.isInteger(r.a) ? { a: r.a } : {}) };
  };
}
/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.58, 0.5, 0.52, 0.56, 0.48, 0.45, 0.5][i]));
