// «Cuerda de fuego»: fiesta en la playa (tambor, palmas, bajo y acordeón) y efectos, todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en 6/8, en re menor
const TUNE = [62, 0, 65, 69, 0, 67, 65, 0, 64, 62, 0, 0, 60, 0, 64, 67, 0, 65, 64, 0, 62, 60, 0, 0, 62, 0, 65, 69, 0, 72, 74, 0, 72, 69, 0, 67, 65, 64, 62, 64, 0, 61, 62, 0, 0, 62, 0, 0];
const BASS = [38, 38, 36, 36, 34, 34, 33, 38], CHORD = [[62, 65, 69], [62, 65, 69], [60, 64, 67], [60, 64, 67], [58, 62, 65], [58, 62, 65], [57, 61, 64], [62, 65, 69]];
let beat = 0, paso = 0.155;
/** La fiesta se va apurando con la cuerda. */
export const apura = (k) => (paso = 0.155 - Math.min(1, Math.max(0, k)) * 0.045);
s.melodia((at) => {
  const i = beat++ % 192, m = s.musica, bar = Math.floor(i / 6) % 8, q = i % 6, n = TUNE[i % 48], full = i >= 48;
  if (q === 0) { nota(95, at, 0.2, 0.42, "sine", m, 42); nota(hz(BASS[bar]), at, 0.3, 0.22, "triangle", m); }
  if (q === 3) { soplo(at, 0.07, 0.22, 1900, 1300, m); soplo(at + 0.012, 0.06, 0.12, 2300, 1500, m); nota(hz(BASS[bar] + 7), at, 0.2, 0.13, "triangle", m); }
  if (q === 2 || q === 5) for (const c of CHORD[bar]) nota(hz(c), at, 0.09, 0.028, "square", m);
  if (q % 2) soplo(at, 0.025, 0.05, 7600, 6400, m);
  if (n && full) { nota(hz(n + 12), at, paso * 1.7, 0.05, "sawtooth", m); nota(hz(n + 12) * 1.004, at, paso * 1.7, 0.035, "square", m); if (i >= 96) nota(hz(n + 24), at, paso, 0.022, "triangle", m); }
  return paso;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "zum") { const f = 1 + v * 0.35; soplo(t, 0.3 / f, 0.34, 420 * f, 2100 * f); soplo(t + 0.03, 0.42 / f, 0.16, 1500 * f, 260); nota(75, t + 0.02, 0.22, 0.16, "sine", undefined, 45); }
  if (name === "salta") { nota(330, t, 0.13, 0.13, "triangle", undefined, 720); soplo(t, 0.07, 0.05, 900, 2200); }
  if (name === "cae") { nota(150, t, 0.09, 0.14, "sine", undefined, 65); soplo(t, 0.07, 0.07, 700, 300); }
  if (name === "pelo") up([84, 91], 0.05, 0.16, 0.1);
  if (name === "quema") { nota(190, t, 0.3, 0.4, "sawtooth", undefined, 60); soplo(t, 0.5, 0.42, 2600, 300); nota(420, t + 0.05, 0.9, 0.12, "square", undefined, 1500); }
  if (name === "splash") { soplo(t, 0.55, 0.42, 2400, 300); soplo(t + 0.1, 1.1, 0.13, 6500, 2600); nota(140, t, 0.25, 0.3, "sine", undefined, 50); }
  if (name === "prende") { soplo(t, 0.7, 0.36, 260, 2400); nota(70, t, 0.6, 0.26, "sawtooth", undefined, 150); }
  if (name === "rapido") up([69, 74, 77, 81], 0.06, 0.2, 0.14, "square");
  if (name === "fuera") up([67, 63, 60, 55], 0.12, 0.35, 0.15, "square");
  if (name === "turno") { up([74, 81, 86], 0.08, 0.3, 0.16); soplo(t, 0.25, 0.1, 1200, 4000); }
  if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square");
  if (name === "fin") up([86, 81, 77, 74], 0.1, 0.3, 0.16, "square");
  if (name === "entra") up([74, 81], 0.08, 0.25, 0.14);
  if (name === "gana") { up([62, 66, 69, 74, 0, 69, 74, 78, 81, 86, 90], 0.11, 0.7, 0.16); for (let i = 0; i < 12; i++) nota(hz(98 + [0, 2, 4, 7, 9][i % 5]), t + 1.2 + i * 0.07, 0.3, 0.05); }
}
