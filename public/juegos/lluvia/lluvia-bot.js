// Quien juega solo. Igual que una persona: va por el tesoro que sigue (a veces se equivoca) y, sin nada que perseguir, suelta y regresa al centro.
// Ver motor/computadora.js.
import { BOMBA } from "./lluvia-reglas.js";
import { volando } from "../motor/computadora.js";
const TINO = [0.97, 0.9, 0.84, 0.74];
export function crearBots(lugares) {
  const plan = new Map(), sig = [];
  return (s, t, juega) => {
    if (s.phase !== "play" || volando(s)) return;
    for (const i of lugares) {
      const p = s.players[i]; if (!p.in || t < (sig[i] ?? 0) || t < p.dizzy) continue;
      const near = s.drops.filter((q) => q.k !== BOMBA && q.at + 170 > t && q.at - t < 400), d = near.find((q) => q.at + 15 > t) ?? near.at(-1), key = d && `${d.id}:${i}`;
      if (d && !plan.has(key)) plan.set(key, Math.random() < TINO[i] ? d.s : Math.floor(Math.random() * 3));
      const bomba = !d && s.drops.some((q) => q.k === BOMBA && q.s === 1 && q.at > t - 40 && q.at - t < 380), to = d ? plan.get(key) : bomba ? (p.slot === 1 && Math.random() < TINO[i] ? 0 : p.slot) : 1;
      if (to !== p.slot) { sig[i] = t + 40 + Math.random() * 50; juega(i, { s: to, t }); }
    }
  };
}
