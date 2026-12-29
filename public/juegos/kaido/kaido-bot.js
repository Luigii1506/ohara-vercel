// Quien juega solo: camina un rato, se detiene y, al ver el ojo, suelta (tarde, como cualquiera). Ver motor/computadora.js.
import { enPie, puede, view } from "./kaido-reglas.js";
import { volando } from "../motor/computadora.js";
/** Hasta cuándo se avienta antes de soltar, según la dificultad. */
const TOPE = { 1: [1800, 3000], 2: [1100, 2600], 3: [600, 1700], 4: [300, 1000] };
export function crearBots(lugares) {
  const bots = lugares.map((i) => ({ i, rap: 250 + Math.random() * 170, ganas: Math.random(), at: 0, tira: null }));
  return (s, t, juega) => {
    if (s.phase !== "play" || volando(s) || t < s.wait || s.cierra !== null) return; const o = view(s).ojos.at(-1), [de, a] = TOPE[s.level];
    for (const e of bots) {
      const { i } = e, p = s.players[i]; if (!p.in) continue; if (!enPie(p)) { e.at = t + 350 + Math.random() * 500; continue; } e.tira ??= t + 5000 + Math.random() * 9000;
      const ve = t - e.rap - Math.random() * 90, malo = o && ve >= o.a && !(o.c !== null && ve >= o.c), tope = de + e.ganas * (a - de), n = p.n + 1;
      if (s.maldad && !p.on && t > e.tira && puede(s, p, t) && s.players.some((q, j) => j !== i && q.on && enPie(q))) { e.tira = t + 7000 + Math.random() * 12000; e.at = t + 1700; juega(i, { n, k: 1, t }); continue; }
      if (p.on && (malo || t - p.t0 > tope * (0.7 + Math.random() * 0.6))) { juega(i, { n, h: 0, t }); e.at = t + (malo ? 80 : 170 + Math.random() * 260); }
      else if (!p.on && !malo && t > e.at && t > s.abre + 200 + i * 70) juega(i, { n, h: 1, t });
    }
  };
}
