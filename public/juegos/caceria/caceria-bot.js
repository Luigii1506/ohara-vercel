// Quien juega solo: le tira a lo que ve (primero lo dorado), le atina según quién es, y avienta sus rayos. Ver motor/computadora.js.
import { blanco, DORADO, GIGANTE, pos, RECARGA, tirado, vuela } from "./caceria-reglas.js";
import { volando } from "../motor/computadora.js";
const TINO = [0.8, 0.72, 0.58, 0.44];
export function crearBots(lugares) {
  const bots = lugares.map((i) => ({ i, at: 0, n: 0 }));
  return (s, t, juega) => {
    if (s.phase !== "play" || volando(s) || t < s.wait) return;
    for (const b of bots) {
      const { i } = b, p = s.players[i]; if (!p.in || t < b.at || tirado(p, t)) continue;
      if (p.rayos && Math.random() < 0.02) { const a = s.players.flatMap((_, j) => (blanco(s, i, j, t) ? [j] : [])); if (a.length) { b.at = t + 300; juega(i, { r: a[Math.floor(Math.random() * a.length)] }); continue; } }
      const ve = s.bats.filter((q) => vuela(q, t) && t - q.at > 550 && (q.k < 3 || q.k === GIGANTE || Math.random() < 0.012)); if (!ve.length) continue; ve.sort((x, y) => (y.k === DORADO) - (x.k === DORADO) || Math.random() - 0.5);
      const q = pos(ve[0], t), falla = Math.random() < TINO[i] ? 0.35 : 2; b.at = t + RECARGA + 180 + Math.random() * (i === 0 ? 300 : 700); b.n = Math.max(b.n, p.n) + 1; juega(i, { n: b.n, p: [q.x + (Math.random() - 0.5) * falla, q.y + (Math.random() - 0.5) * falla], t });
    }
  };
}
