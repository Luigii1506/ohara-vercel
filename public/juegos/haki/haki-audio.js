// «Haki de armadura»: tambores de guerra y efectos, todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
const BASS = [40, 40, 43, 40, 38, 38, 36, 38], TUNE = [64, 0, 0, 67, 0, 64, 62, 0, 64, 0, 0, 67, 0, 69, 67, 0, 64, 0, 0, 67, 0, 64, 62, 0, 60, 0, 62, 0, 64, 0, 0, 0];
let beat = 0;
s.melodia((at) => { // tambor de cubierta con flauta de pirata
  const i = beat++ % 64, n = TUNE[i % 32], m = s.musica;
  if (i % 4 === 0) { nota(90, at, 0.22, 0.42, "sine", m, 40); nota(hz(BASS[(i >> 3) % 8]), at, 0.3, 0.2, "triangle", m); }
  if (i % 8 === 6) nota(90, at, 0.16, 0.26, "sine", m, 45);
  if (i % 4 === 2) soplo(at, 0.09, 0.2, 2600, 1200, m);
  if (i % 2) soplo(at, 0.03, 0.05, 7000, 6000, m);
  if (n && i >= 16) { nota(hz(n + 12), at, 0.2, 0.06, "triangle", m); nota(hz(n + 24), at, 0.08, 0.015, "sine", m); }
  return 0.16;
});
export function efecto(name, near = true) {
  if (!s.listo) return; const t = s.hora, v = near ? 1 : 0.4, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "mecha") soplo(t, 0.5, 0.05 * v, 5000, 7000);
  if (name === "lanza") { nota(70, t, 0.3, 0.22 * v, "sine", undefined, 40); soplo(t + 0.05, 0.5, 0.08 * v, 400, 1800); }
  if (name === "cañon") { nota(120, t, 0.45, 0.5 * v, "sine", undefined, 38); soplo(t, 0.55, 0.45 * v, 1400, 90); }
  if (name === "humo") soplo(t, 0.35, 0.18 * v, 900, 3000);
  if (name === "haki") { nota(hz(43), t, 0.18, 0.18 * v, "sawtooth", undefined, hz(55)); soplo(t, 0.14, 0.12 * v, 600, 2600); }
  if (name === "suelta") soplo(t, 0.1, 0.05 * v, 2400, 900);
  if (name === "clang") { [1240, 1860, 2510].forEach((f, i) => nota(f, t, 0.5 - i * 0.1, (0.12 - i * 0.03) * v, "square")); nota(hz(79), t + 0.02, 0.25, 0.08 * v, "triangle"); }
  if (name === "perfecto") { [1660, 2490, 3320].forEach((f, i) => nota(f, t, 0.6 - i * 0.12, (0.13 - i * 0.03) * v, "square")); up([84, 88, 91, 96], 0.05, 0.3, 0.12 * v); soplo(t, 0.35, 0.16 * v, 700, 5000); }
  if (name === "lejos") { nota(90, t, 0.4, 0.26 * v, "sine", undefined, 34); soplo(t, 0.5, 0.2 * v, 900, 80); }
  if (name === "golpe") { nota(150, t, 0.35, 0.45 * v, "sawtooth", undefined, 45); soplo(t, 0.4, 0.4 * v, 1600, 200); nota(hz(70), t + 0.2, 0.12, 0.06 * v, "square"); nota(hz(66), t + 0.32, 0.18, 0.06 * v, "square"); }
  if (name === "fuera") up([67, 63, 60, 55], 0.12, 0.35, 0.16 * v, "square");
  if (name === "turno") { up([79, 84, 91], 0.08, 0.3, 0.16); soplo(t, 0.25, 0.1, 1200, 4000); }
  if (name === "cuenta") nota(hz(72), t, 0.16, 0.2, "square");
  if (name === "tic") nota(1500, t, 0.04, 0.08, "square");
  if (name === "fin") up([84, 79, 76, 72], 0.1, 0.3, 0.16, "square");
  if (name === "entra") up([72, 79], 0.08, 0.25, 0.14);
  if (name === "gana") { up([60, 64, 67, 72, 0, 67, 72, 76, 79, 84, 88], 0.11, 0.7, 0.16); for (let i = 0; i < 12; i++) nota(hz(96 + [0, 2, 4, 7, 9][i % 5]), t + 1.2 + i * 0.07, 0.3, 0.05); }
}
