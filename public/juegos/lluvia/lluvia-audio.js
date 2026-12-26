// «Lluvia de tesoros»: música de cubierta y efectos, todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
const BASS = [45, 45, 52, 52, 50, 50, 52, 47], TUNE = [76, 0, 79, 81, 0, 79, 76, 0, 74, 0, 76, 79, 0, 76, 72, 0, 76, 0, 79, 81, 0, 84, 81, 0, 79, 81, 79, 76, 0, 74, 76, 0];
let beat = 0;
s.melodia((at) => { // marimba alegre con bajo saltón
  const i = beat++ % 64, n = TUNE[i % 32], m = s.musica;
  if (n && (i < 32 || i % 2 === 0)) { nota(hz(n), at, 0.16, 0.08, "sine", m); nota(hz(n + 12), at, 0.08, 0.03, "triangle", m); }
  if (i % 4 === 0) { nota(hz(BASS[(i >> 3) % 8]), at, 0.26, 0.22, "triangle", m); nota(110, at, 0.12, 0.34, "sine", m, 45); }
  if (i % 4 === 2) { nota(hz(BASS[(i >> 3) % 8] + 7), at, 0.14, 0.12, "triangle", m); soplo(at, 0.08, 0.14, 2000, 900, m); }
  if (i % 2) soplo(at, 0.025, 0.05, 7000, 6000, m);
  return 0.15;
});
/** Atrapó algo: más brillante mientras más vale. */
export function atrapa(k, mine = true) {
  if (!s.listo) return; const t = s.hora, v = mine ? 1 : 0.45;
  if (k === 0) { nota(hz(88), t, 0.12, 0.12 * v, "square"); nota(hz(95), t + 0.05, 0.22, 0.1 * v, "square"); }
  if (k === 1) [84, 88, 91].forEach((n, i) => nota(hz(n), t + i * 0.045, 0.25, 0.12 * v, "triangle"));
  if (k === 2) { [84, 88, 91, 96].forEach((n, i) => nota(hz(n), t + i * 0.05, 0.4, 0.13 * v, "triangle")); for (let i = 0; i < 6; i++) nota(hz(100 + [0, 3, 7][i % 3]), t + 0.25 + i * 0.05, 0.2, 0.04 * v); }
}
export function efecto(name) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "bomba") { nota(140, t, 0.5, 0.42, "sawtooth", undefined, 35); soplo(t, 0.6, 0.5, 1800, 120); nota(hz(84), t + 0.25, 0.12, 0.06, "square"); nota(hz(88), t + 0.38, 0.12, 0.06, "square"); }
  if (name === "boom") soplo(t, 0.3, 0.12, 900, 150);
  if (name === "falla") nota(160, t, 0.16, 0.1, "sine", undefined, 80);
  if (name === "mueve") soplo(t, 0.06, 0.05, 2600, 1500);
  if (name === "turno") { up([79, 84, 91], 0.08, 0.3, 0.16); soplo(t, 0.25, 0.1, 1200, 4000); }
  if (name === "cuenta") nota(hz(72), t, 0.16, 0.2, "square");
  if (name === "tic") nota(1500, t, 0.04, 0.08, "square");
  if (name === "fin") up([84, 79, 76, 72], 0.1, 0.3, 0.16, "square");
  if (name === "entra") up([72, 79], 0.08, 0.25, 0.14);
  if (name === "gana") { up([60, 64, 67, 72, 0, 67, 72, 76, 79, 84, 88], 0.11, 0.7, 0.16); for (let i = 0; i < 12; i++) nota(hz(96 + [0, 2, 4, 7, 9][i % 5]), t + 1.2 + i * 0.07, 0.3, 0.05); }
}
