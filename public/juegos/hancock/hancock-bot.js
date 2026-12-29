// Quien juega solo: voltea varias veces mientras se ve, y tapado a veces cambia. No sabe lo que tapó nadie. Ver motor/computadora.js.
import { activo } from "./hancock-reglas.js";
const azar = (n) => Math.floor(Math.random() * n);
export function crearBots(lugares) {
  let plan = {}, de = "";
  return (s, t, juega) => {
    if (s.phase !== "abre" && s.phase !== "tapa") return; const key = `${s.turno}.${s.tiro}.${s.phase}`, dura = s.until - s.at;
    if (key !== de) { de = key; plan = Object.fromEntries(lugares.map((i) => [i, s.phase === "abre" ? Array.from({ length: 2 + azar(3) }, (_, q) => s.at + 200 + azar(300) + (q * dura) / 4) : Math.random() < 0.5 ? [s.at + 100 + azar(Math.max(50, dura - 250))] : []])); }
    for (const i of lugares) { if (!activo(s, i)) continue; while (plan[i].length && plan[i][0] <= t) { plan[i].shift(); juega(i, { p: azar(4) }); } if (s.phase === "tapa" && t >= s.until) juega(i, { p: s.players[i].p, f: 1 }); }
  };
}
