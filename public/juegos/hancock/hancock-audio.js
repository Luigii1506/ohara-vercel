// «La mirada de Hancock»: música de encantadora de serpientes (flauta y tambor de mano), el redoble que se calla de golpe, el rayo de corazones y
// la piedra que cruje. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia (mi fa sol# la si do re)
const TUNE = [76, 0, 77, 76, 80, 0, 77, 76, 0, 74, 76, 0, 72, 0, 71, 0, 76, 0, 77, 80, 81, 0, 80, 77, 76, 0, 77, 0, 76, 0, 0, 0, 83, 0, 84, 83, 81, 0, 80, 81, 0, 80, 77, 0, 76, 0, 0, 0, 80, 81, 80, 77, 76, 0, 74, 72, 71, 0, 72, 74, 76, 0, 0, 0];
let beat = 0;
const dum = (at, vol, out) => { nota(128, at, 0.2, vol, "sine", out, 58); soplo(at, 0.03, vol * 0.3, 700, 300, out); }, tac = (at, vol, out) => { soplo(at, 0.045, vol, 3600, 2300, out); nota(520, at, 0.04, vol * 0.4, "triangle", out, 380); };
s.melodia((at) => {
  const i = beat++, m = s.musica, n = TUNE[i % 64], r = i % 8; if (n) { nota(hz(n - 12) * 0.985, at, 0.22, 0.07, "square", m, hz(n - 12)); nota(hz(n), at + 0.01, 0.24, 0.1, "triangle", m); }
  if (r === 0 || r === 4) dum(at, r ? 0.3 : 0.42, m); if (r === 1 || r === 3 || r === 6) tac(at, r === 3 ? 0.13 : 0.08, m); if (r === 0) nota(hz(Math.floor(i / 16) % 4 === 3 ? 41 : 40), at, 1.1, 0.13, "sawtooth", m); if (i % 32 === 30) for (let k = 0; k < 5; k++) soplo(at + k * 0.045, 0.04, 0.05, 6500, 8000, m); return 0.168;
});
export function efecto(name, v = 0) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "voltea") { soplo(t, 0.07, 0.13, 900, 2600); nota(hz([88, 83, 76, 81][v] ?? 81), t, 0.09, 0.09, "triangle"); }
  if (name === "tapa") { soplo(t, 0.22, 0.2, 2600, 600); nota(300, t, 0.2, 0.16, "sine", undefined, 120); }
  if (name === "redoble") { for (let q = 0, gap = 0.1; q < v - 0.04; q += gap) { const k = q / v; gap = 0.1 - k * 0.052; dum(t + q, 0.13 + k * 0.24, undefined); } } // se calla justo cuando se destapan
  if (name === "gong") { nota(98, t, 1.5, 0.32, "sine", undefined, 92); nota(196.7, t, 1.1, 0.1, "triangle"); nota(311, t, 0.8, 0.05, "square"); soplo(t, 0.12, 0.3, 1400, 400); }
  if (name === "rayo") { nota(hz(76), t, 0.42, 0.13, "sawtooth", undefined, hz(100)); up([88, 92, 95, 100], 0.05, 0.3, 0.11); soplo(t, 0.4, 0.12, 1500, 7000); }
  if (name === "flecha") { nota(hz(95), t, 0.18, 0.12, "sine", undefined, hz(83)); up([88, 91], 0.06, 0.14, 0.09); }
  if (name === "piedra") { for (let k = 0; k < 12; k++) soplo(t + k * 0.052, 0.045, 0.13 + (k % 3) * 0.05, 420 + ((k * 173) % 500), 160); nota(64, t + 0.6, 0.35, 0.5, "sine", undefined, 38); soplo(t + 0.6, 0.12, 0.3, 700, 200); }
  if (name === "rompe") { soplo(t, 0.2, 0.36, 2600, 500); for (let k = 0; k < 5; k++) nota(700 + ((k * 331) % 900), t + k * 0.03, 0.05, 0.07, "square", undefined, 300); }
  if (name === "salva") up([83, 88], 0.07, 0.2, 0.13);
  if (name === "nada") { nota(hz(64), t, 0.24, 0.12, "sawtooth", undefined, hz(60)); nota(hz(59), t + 0.22, 0.42, 0.12, "sawtooth", undefined, hz(53)); }
  if (name === "turno") { dum(t, 0.5); dum(t + 0.16, 0.4); up([64, 68, 71, 76, 80], 0.07, 0.4, 0.13); nota(52, t + 0.34, 0.6, 0.4, "sine", undefined, 40); }
  if (name === "cuenta") { dum(t, 0.4); nota(hz(76), t, 0.1, 0.1, "square"); }
  if (name === "ya") { tac(t, 0.2); up([76, 80, 83], 0.05, 0.22, 0.12, "square"); }
  if (name === "todos") { up([76, 80, 83, 88, 92, 95, 100], 0.065, 0.5, 0.15); soplo(t, 0.5, 0.12, 1800, 6500); }
  if (name === "entra") up([76, 80], 0.08, 0.25, 0.14);
  if (name === "isla") { [0, 0.18, 0.36, 0.62].forEach((d, i) => dum(t + d, i === 3 ? 0.62 : 0.36)); for (let k = 0; k < 9; k++) soplo(t + 0.6 + k * 0.05, 0.04, 0.05, 6500, 8200); }
  if (name === "gana") { up([64, 68, 71, 76, 0, 71, 76, 80, 83, 88, 92, 95], 0.11, 0.7, 0.16); for (let i = 0; i < 12; i++) nota(hz(100 + ((i * 5) % 14)), t + 1.3 + i * 0.07, 0.3, 0.05); }
}
