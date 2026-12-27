// «Ohara chan dice»: cada dirección tiene su nota, así también se memoriza de oído. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
const NOTA = [79, 72, 76, 67]; // arriba · izquierda · derecha · abajo
const BASS = [48, 48, 53, 53, 55, 55, 48, 55], TUNE = [72, 0, 76, 0, 79, 76, 0, 72, 77, 0, 81, 0, 79, 77, 0, 74, 76, 0, 79, 0, 83, 79, 0, 76, 79, 84, 0, 79, 76, 0, 72, 0];
let beat = 0;
s.melodia((at) => { // tambores de cubierta y una flauta
  const i = beat++ % 64, n = i < 32 || i % 32 > 15 ? TUNE[i % 32] : 0, m = s.musica;
  if (n) nota(hz(n), at, 0.2, 0.09, "triangle", m); if (i % 4 === 0) { nota(hz(BASS[(i >> 3) % 8]), at, 0.3, 0.24, "triangle", m); nota(120, at, 0.14, 0.4, "sine", m, 48); } if (i % 4 === 2) soplo(at, 0.09, 0.16, 1900, 900, m); if (i % 2) soplo(at, 0.03, 0.06, 6000, 5000, m);
  return 0.165;
});
export function paso(m, mine = false) { if (!s.listo) return; const t = s.hora, f = hz(NOTA[m]); nota(f, t, 0.3, mine ? 0.26 : 0.2, "triangle"); nota(f * 2, t, 0.16, 0.07, "square"); nota(130, t, 0.12, 0.35, "sine", undefined, 55); }
/** El gis en la pizarra. */
export function gis() { if (!s.listo) return; const t = s.hora; soplo(t, 0.07, 0.16, 5200, 3600); soplo(t + 0.09, 0.09, 0.13, 4600, 6200); }
export function efecto(name) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle", d = 0) => list.forEach((n, i) => n && nota(hz(n), t + d + i * gap, len, vol, type));
  if (name === "mal") { nota(190, t, 0.35, 0.3, "sawtooth", undefined, 70); soplo(t, 0.25, 0.25, 900, 200); }
  if (name === "bien") up([76, 79, 84], 0.06, 0.3, 0.16);
  if (name === "turno") { up([84, 91], 0.09, 0.3, 0.16); soplo(t, 0.2, 0.1, 1200, 4000); }
  if (name === "mira") up([67, 72], 0.1, 0.25, 0.14);
  if (name === "cuenta") nota(hz(72), t, 0.16, 0.2, "square");
  if (name === "ronda") up([72, 76, 79, 84], 0.07, 0.35, 0.14);
  if (name === "fuera") up([67, 65, 62, 55], 0.15, 0.35, 0.18);
  if (name === "entra") up([72, 79], 0.08, 0.25, 0.14);
  if (name === "tic") nota(1500, t, 0.04, 0.08, "square");
  if (name === "gana") { up([60, 64, 67, 72, 0, 67, 72, 76, 79, 84, 88], 0.11, 0.7, 0.16); for (let i = 0; i < 12; i++) nota(hz(96 + [0, 2, 4, 7, 9][i % 5]), t + 1.2 + i * 0.07, 0.3, 0.05); }
}
