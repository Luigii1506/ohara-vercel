// Quien juega solo: brinca cada vuelta con un error que crece cuando la cuerda cambia de velocidad o hace un truco. Ver motor/computadora.js.
import { AGARRA } from "./cuerda-reglas.js";
import { volando } from "../motor/computadora.js";
const FALLA = [55, 62, 78, 95], campana = () => { let u = 0; for (let i = 0; i < 6; i++) u += Math.random(); return (u - 3) / 0.707; };
export function crearBots(lugares) {
  const plan = new Map(lugares.map((i) => [i, new Map()])), va = {}, suelta = [];
  return (s, t, juega) => {
    if (s.phase !== "play" || volando(s)) return;
    for (const i of lugares) {
      const p = s.players[i], mio = plan.get(i); if (!p.in || p.out !== null) continue;
      for (const q of s.vueltas) {
        const key = `${q.n}:${s.round}:${Boolean(s.sac?.fin)}`; if (q.r || mio.has(key)) continue; // tras un sacrificio cambian las horas
        const prev = s.vueltas.find((x) => x.n === q.n - 1), falla = Math.hypot(FALLA[i], prev ? Math.abs(q.d - prev.d) * 0.16 : 0, q.b !== 1 ? 70 : 0) * campana(), corto = q.d < 950;
        mio.set(key, { at: q.at - (corto ? 200 : 300) + falla, h: corto ? 60 + Math.random() * 60 : AGARRA });
      }
      for (const x of mio.values()) if (!x.done && t >= x.at) { x.done = true; const j = (va[i] = Math.max(va[i] ?? 0, p.saltos.at(-1)?.i ?? 0) + 1); if (juega(i, { j, a: x.at })) suelta.push({ i, j, t: x.at + x.h, h: x.h }); }
    }
    for (let k = suelta.length - 1; k >= 0; k--) if (t >= suelta[k].t) { const { i, j, h } = suelta.splice(k, 1)[0]; juega(i, { j, h }); }
  };
}
