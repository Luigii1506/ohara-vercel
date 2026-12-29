// Quien juega solo: toca parejo, y en los «¡ALTO!» a veces tarda en soltar. Ver motor/computadora.js.
import { volando } from "../motor/computadora.js";
export function crearBots(lugares) {
  const rapidez = [6.6, 8.1, 7.1, 5.4].map((r) => r * (0.92 + Math.random() * 0.16)), torpe = [0.25, 0.15, 0.35, 0.5]; let ronda = 0, sig = [], suelta = {};
  return (s, t, juega) => {
    if (s.phase !== "play" || volando(s)) return; if (ronda !== s.round) { ronda = s.round; sig = s.players.map(() => s.at + 250); suelta = {}; }
    for (const i of lugares) {
      const p = s.players[i]; if (!p.in || t > s.until || t < sig[i]) continue; const alto = s.altos.find((x) => t >= x.at && t < x.end);
      if (alto) { const key = `${alto.at}:${i}`; suelta[key] ??= alto.at + (Math.random() < torpe[i] ? 520 : 230); if (t > suelta[key]) continue; }
      sig[i] = t + (1000 / rapidez[i]) * (0.75 + Math.random() * 0.5); juega(i, { i: p.seq, t, d: [0] });
    }
  };
}
