// «La jaula de Doflamingo»: guitarra flamenca con castañuelas y palmas (Dressrosa) que se apura cuando la jaula se cierra. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en mi frigio: la menor – sol – fa – mi (8 corcheas por compás, 16 compases)
const CANTO = [
  [76, 0, 76, 77, 76, 74, 72, 0], [74, 0, 74, 76, 74, 72, 71, 0], [72, 0, 72, 74, 72, 71, 69, 0], [68, 0, 69, 71, 72, 71, 69, 68],
  [76, 81, 80, 81, 84, 0, 83, 81], [79, 0, 78, 79, 83, 0, 81, 79], [77, 76, 77, 81, 79, 77, 76, 74], [76, 77, 76, 74, 72, 71, 69, 68],
  [69, 0, 72, 76, 0, 81, 0, 80], [79, 0, 0, 78, 79, 0, 74, 0], [77, 0, 81, 0, 84, 83, 81, 79], [80, 0, 0, 77, 76, 0, 0, 0],
  [84, 83, 81, 80, 81, 0, 76, 0], [83, 81, 79, 78, 79, 0, 74, 0], [81, 79, 77, 76, 77, 81, 84, 86], [88, 0, 86, 84, 83, 81, 80, 76],
];
const ACORDE = [[45, 57, 60, 64], [43, 55, 59, 62], [41, 53, 57, 60], [40, 52, 56, 59]], CASTA = [2, 0, 1, 1, 2, 0, 1, 0], PALMA = [0, 0, 1, 0, 0, 1, 0, 1];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada, podio) | "juego" | "cierra" (la jaula se cierra) | "nada". */
export const ponte = (m) => (modo = m);
/** Una cuerda de guitarra: ataque seco y se apaga sola. */
const cuerda = (n, at, len, v, out) => { nota(hz(n), at, len, v, "triangle", out); nota(hz(n) * 2.002, at, len * 0.5, v * 0.3, "sawtooth", out); };
const casta = (at, v, out) => { soplo(at, 0.022, v, 3600, 2300, out); nota(1750, at, 0.02, v * 0.3, "square", out, 1100); };
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 8) % 16, p = i % 8, calma = modo === "calma", ya = modo === "cierra", dur = ya ? 0.118 : calma ? 0.17 : 0.136, a = ACORDE[c % 4], n = CANTO[c][p];
  if (p === 0 || p === 4) { cuerda(a[0] + (p ? 7 : 0), at, dur * 3, 0.24, m); } if (p === 0 || p === 3 || p === 6 || (ya && p % 2)) a.slice(1).forEach((x, k) => cuerda(x, at + k * 0.012, dur * (p === 6 ? 1 : 2), 0.06, m)); // rasgueo
  if (c % 4 === 3 && p === 7) for (let k = 0; k < 4; k++) a.slice(1).forEach((x) => cuerda(x, at + (k * dur) / 4, dur * 0.3, 0.035, m));
  if (n && !(calma && c % 4 === 3 && p > 3)) { cuerda(n, at, dur * 1.7, calma ? 0.09 : 0.11, m); if (!calma && c > 7) nota(hz(n - 12), at, dur, 0.03, "sawtooth", m); }
  if (!calma) { if (CASTA[p]) { casta(at, CASTA[p] * 0.06, m); if (p === 2 || p === 6) casta(at + dur / 2, 0.05, m); } if (PALMA[p]) soplo(at, 0.045, 0.13, 1500, 1100, m); if (p % 4 === 0) nota(98, at, 0.1, 0.3, "sine", m, 48); if (ya && p % 4 === 2) nota(82, at, 0.08, 0.24, "sine", m, 52); }
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type)), pica = (list, gap, len, vol) => list.forEach((n, i) => n && cuerda(n, t + i * gap, len, vol * v));
  if (name === "gira") nota(520, t, 0.045, 0.05 * v, "triangle", undefined, 760);
  if (name === "roce") { nota(1900, t, 0.06, 0.06 * v, "sawtooth", undefined, 900); soplo(t, 0.05, 0.16 * v, 5200, 2600); }
  if (name === "cae") { for (const [f, l, k] of [[988, 0.5, 0.14], [1480, 0.4, 0.09], [2217, 0.3, 0.05]]) nota(f, t, l, k * v, "triangle", undefined, f * 0.55); soplo(t, 0.12, 0.42 * v, 6200, 1200); nota(170, t, 0.2, 0.42 * v, "sine", undefined, 52); soplo(t + 0.3, 0.42, 0.26 * v, 700, 5200); nota(240, t + 0.3, 0.42, 0.1 * v, "sine", undefined, 1300); }
  if (name === "cuelga") { nota(hz(64), t, 0.16, 0.12 * v, "triangle", undefined, hz(59)); nota(hz(71), t + 0.09, 0.2, 0.09 * v, "triangle", undefined, hz(68)); }
  if (name === "punto") pica([76, 81, 88], 0.055, 0.3, 0.13); if (name === "ole") { pica([76, 80, 83, 88], 0.035, 0.34, 0.1); casta(t, 0.2 * v); casta(t + 0.08, 0.16 * v); casta(t + 0.14, 0.22 * v); }
  if (name === "cierra") { [57, 56, 53, 52].forEach((n, i) => { nota(hz(n), t + i * 0.17, 0.5, 0.15 * v, "sawtooth"); nota(hz(n - 12), t + i * 0.17, 0.5, 0.2 * v, "triangle"); }); soplo(t, 0.9, 0.24 * v, 1200, 6500); nota(62, t, 0.7, 0.45 * v, "sine", undefined, 40); }
  if (name === "risa") for (let i = 0; i < 7; i++) { const f = 196 - (i % 2) * 34 + (i < 3 ? i * 10 : (7 - i) * 8); nota(f, t + i * 0.135, 0.12, 0.18 * v, "sawtooth", undefined, f * 0.74); nota(f * 1.5, t + i * 0.135, 0.09, 0.05 * v, "square", undefined, f * 1.1); }
  if (name === "hilos") { soplo(t, 1.1, 0.26 * v, 900, 7000); for (let i = 0; i < 14; i++) nota(1400 + ((i * 331) % 1500), t + i * 0.055, 0.22, 0.045 * v, "triangle", undefined, 700 + ((i * 173) % 500)); nota(58, t + 0.75, 0.6, 0.6 * v, "sine", undefined, 34); }
  if (name === "rasgueo") { for (let k = 0; k < 10; k++) [52, 56, 59, 64].forEach((n) => cuerda(n, t + k * 0.055, 0.12, (0.03 + k * 0.006) * v)); [52, 56, 59, 64, 68].forEach((n) => cuerda(n, t + 0.6, 1, 0.12 * v)); casta(t + 0.6, 0.3 * v); }
  if (name === "publico") { soplo(t, 1.2, 0.15 * v, 700, 2000); soplo(t + 0.15, 1, 0.11 * v, 1500, 800); for (let i = 0; i < 6; i++) nota(260 + ((i * 97) % 220), t + i * 0.06, 0.7, 0.02 * v, "sawtooth", undefined, 360 + ((i * 61) % 160)); for (let i = 0; i < 9; i++) soplo(t + 0.1 + i * 0.12 + (i % 3) * 0.02, 0.04, 0.1 * v, 1700, 1200); }
  if (name === "rompe") { soplo(t, 0.9, 0.5 * v, 7500, 900); for (let i = 0; i < 16; i++) nota(2600 - i * 90, t + i * 0.04, 0.25, 0.05 * v, "triangle", undefined, 900); nota(110, t, 0.8, 0.6 * v, "sine", undefined, 32); }
  if (name === "regresa") pica([64, 69, 76], 0.06, 0.3, 0.1); if (name === "entra") pica([72, 76], 0.07, 0.24, 0.12); if (name === "no") nota(180, t, 0.09, 0.1 * v, "square", undefined, 120);
  if (name === "cuenta") { nota(hz(69), t, 0.16, 0.18, "square"); casta(t, 0.14); } if (name === "ya") { pica([69, 76, 81, 88], 0.045, 0.4, 0.16); casta(t, 0.3); }
  if (name === "ronda") pica([64, 68, 71, 76], 0.07, 0.4, 0.14); if (name === "fin") { nota(74, t, 1.1, 0.5, "sine", undefined, 36); pica([64, 68, 71, 76, 80, 83, 88], 0.07, 0.6, 0.17); }
  if (name === "gana") { up([57, 64, 69, 73, 0, 69, 73, 76, 81, 85], 0.11, 0.7, 0.16); pica([45, 0, 52, 0, 57, 0, 52, 0, 57], 0.11, 0.5, 0.14); for (let i = 0; i < 16; i++) { nota(hz(81 + [0, 4, 7, 12][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.05); casta(t + 1.05 + i * 0.06, 0.07); } }
}
