// Quien juega solo. Antes de cada bala: cuándo se pone dura (`antes` ms antes, ± `falla`) y cuánto después se la quita. Ver motor/computadora.js.
import { volando } from "../motor/computadora.js";
const TINO = [{ antes: 90, falla: 90 }, { antes: 120, falla: 130 }, { antes: 160, falla: 190 }, { antes: 200, falla: 260 }];
export function crearBots(lugares) {
  const plan = new Map();
  return (s, t, juega) => {
    if (s.phase !== "play" || volando(s)) return;
    for (const i of lugares) {
      const p = s.players[i], de = (d) => `${d.id}:${i}:${Boolean(s.sac?.fin)}`; if (!p.in || p.out !== null || t < p.stun) continue; // tras un sacrificio cambian las horas
      for (const d of s.shots) if (!plan.has(de(d))) { const { antes, falla } = TINO[i]; plan.set(de(d), { on: d.at - antes + (Math.random() - 0.5) * 2 * falla, off: d.at + 60 + Math.random() * 90 }); }
      const dura = s.shots.some((d) => { const x = plan.get(de(d)); return t >= x.on && t < x.off; });
      if (dura !== p.on) juega(i, { h: dura ? 1 : 0, t });
    }
  };
}
