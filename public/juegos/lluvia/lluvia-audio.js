// «Lluvia de tesoros»: música de la gruta y efectos, todo hecho con código. La música se apura conforme se acaban los tesoros.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Aventura en re menor: arpegio de marimba, bajo pizzicato y campanitas de gota de agua.
const ACORDES = [[50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [48, 55, 60, 64, 67], [45, 52, 57, 61, 64]], ARP = [0, 2, 3, 4, 3, 2, 1, 2], TUNE = [81, 0, 0, 77, 0, 76, 74, 0, 74, 0, 77, 0, 82, 0, 81, 0, 79, 0, 0, 76, 0, 79, 84, 0, 81, 0, 79, 76, 73, 0, 76, 0];
let beat = 0, prisa = 0;
export const apura = (k) => (prisa = Math.min(1, Math.max(0, k)));
s.melodia((at) => {
  const i = beat++ % 64, c = ACORDES[(i >> 3) % 4], m = s.musica, n = TUNE[i % 32];
  nota(hz(c[ARP[i % 8]] + 12), at, 0.2, 0.055, "triangle", m); if (i % 8 === 0 || i % 8 === 3 || i % 8 === 6) nota(hz(c[0] - 12), at, 0.3, 0.24, "triangle", m);
  if (n && i >= 32) { nota(hz(n), at, 0.3, 0.075, "sine", m); nota(hz(n + 12), at + 0.01, 0.16, 0.022, "triangle", m); }
  if (i % 4 === 0) nota(95, at, 0.13, 0.32, "sine", m, 42); if (i % 8 === 4) soplo(at, 0.09, 0.13, 1900, 900, m); if (i % 2) soplo(at, 0.02, 0.035 + prisa * 0.03, 8000, 6500, m); if (prisa > 0.6 && i % 4 === 2) nota(95, at, 0.1, 0.22, "sine", m, 45);
  return 0.158 - prisa * 0.038;
});
const ESCALA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
/** Cayó al cofre: monedas. Mientras más seguidos (`racha`), más agudo; se oye que vas bien sin ver nada. */
export function atrapa(k, mine = true, racha = 0) {
  if (!s.listo) return; const t = s.hora, v = mine ? 1 : 0.4, up = ESCALA[Math.min(ESCALA.length - 1, Math.floor(Math.max(0, racha - 1) / 2))], b = 79 + up;
  nota(hz(b), t, 0.09, 0.11 * v, "square"); nota(hz(b + 5), t + 0.045, 0.2, 0.09 * v, "square"); soplo(t, 0.05, 0.07 * v, 6500, 9000);
  if (k === 1) nota(hz(b + 12), t + 0.09, 0.3, 0.08 * v, "triangle"); if (k === 2) [12, 16, 19, 24].forEach((n, i) => nota(hz(b + n), t + 0.08 + i * 0.045, 0.35, 0.08 * v, "triangle"));
}
export function efecto(name) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "bomba") { nota(140, t, 0.5, 0.42, "sawtooth", undefined, 35); soplo(t, 0.6, 0.5, 1800, 120); nota(hz(84), t + 0.25, 0.12, 0.06, "square"); nota(hz(88), t + 0.38, 0.12, 0.06, "square"); }
  if (name === "boom") soplo(t, 0.3, 0.12, 900, 150);
  if (name === "falla") nota(160, t, 0.16, 0.1, "sine", undefined, 80);
  if (name === "mueve") soplo(t, 0.06, 0.05, 2600, 1500);
  if (name === "racha") up([88, 91, 95, 100], 0.05, 0.35, 0.1);
  if (name === "turno") { up([79, 84, 91], 0.08, 0.3, 0.16); soplo(t, 0.25, 0.1, 1200, 4000); }
  if (name === "cuenta") nota(hz(72), t, 0.16, 0.2, "square");
  if (name === "tic") nota(1500, t, 0.04, 0.08, "square");
  if (name === "fin") up([84, 79, 76, 72], 0.1, 0.3, 0.16, "square");
  if (name === "entra") up([72, 79], 0.08, 0.25, 0.14);
  if (name === "gana") { up([60, 64, 67, 72, 0, 67, 72, 76, 79, 84, 88], 0.11, 0.7, 0.16); for (let i = 0; i < 12; i++) nota(hz(96 + [0, 2, 4, 7, 9][i % 5]), t + 1.2 + i * 0.07, 0.3, 0.05); }
}
