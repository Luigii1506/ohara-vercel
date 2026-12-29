// Quien juega solo: contesta en algún momento de la carta, casi siempre bien; a veces se le va. Ver motor/computadora.js.
import { volando } from "../motor/computadora.js";
const TINO = { 1: 0.9, 2: 0.82, 3: 0.74, 4: 0.66 };
export function crearBots(lugares) {
  const plan = new Map();
  return (s, t, juega) => {
    if (s.phase !== "play" || volando(s)) return;
    for (const i of lugares) {
      const p = s.players[i], key = `${s.i}·${i}`; if (!p.in || p.r) continue;
      if (!plan.has(key)) plan.set(key, { en: s.T * (0.24 + Math.random() ** 0.8 * 0.66), i: Math.random() < TINO[s.level] ? s.lote[s.i].ok : Math.floor(Math.random() * 4), no: Math.random() < 0.05 });
      const q = plan.get(key); if (!q.no && t - s.abre >= q.en) juega(i, { c: s.i, i: q.i, t: Math.round(q.en) });
    }
  };
}
