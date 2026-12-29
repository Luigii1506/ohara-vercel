// Quien juega solo: se sabe el patrón y, mientras más largo, más se equivoca. Ver motor/computadora.js.
import { PASOS } from "./dice-reglas.js";
import { volando } from "../motor/computadora.js";
export function crearBots(lugares) {
  let ronda = null; const sig = {};
  return (s, t, juega) => {
    if (s.phase !== "play" || volando(s)) return;
    if (ronda !== s.round) { ronda = s.round; for (const i of lugares) sig[i] = t + 500 + Math.random() * 500; }
    for (const i of lugares) {
      const p = s.players[i]; if (p.state !== "ok" || t <= sig[i]) continue; const bien = Math.random() < 0.985 - s.level * 0.006;
      sig[i] = t + 260 + Math.random() * 260; juega(i, { r: s.round, i: p.step, m: bien ? s.seq[p.step] : (s.seq[p.step] + 1) % PASOS });
    }
  };
}
