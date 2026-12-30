// «La fuga de Impel Down»: música de fuga (un bajo que camina de puntitas en re menor con tarola y campana) que se apura cuando sube el veneno. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia (16 corcheas por compás corto de 8, 16 compases)
const CANTO = [
  [74, 0, 0, 77, 0, 76, 74, 0], [69, 0, 0, 0, 0, 0, 68, 69], [74, 0, 0, 77, 0, 81, 79, 77], [76, 0, 0, 0, 0, 0, 0, 0],
  [74, 0, 0, 77, 0, 76, 74, 0], [72, 0, 70, 0, 69, 0, 0, 0], [70, 0, 74, 0, 77, 0, 76, 73], [74, 0, 0, 0, 0, 0, 0, 0],
  [82, 0, 81, 0, 79, 0, 77, 0], [81, 0, 77, 0, 74, 0, 0, 0], [79, 0, 77, 0, 76, 0, 74, 0], [77, 0, 73, 0, 69, 0, 0, 0],
  [82, 0, 81, 79, 77, 0, 79, 0], [81, 0, 0, 77, 74, 0, 77, 81], [86, 0, 85, 0, 82, 0, 79, 76], [74, 0, 81, 0, 74, 0, 0, 0],
], BAJO = [38, 38, 38, 45, 38, 41, 43, 38, 43, 38, 45, 45, 43, 38, 45, 38], CAMINA = [0, 0, 12, 0, 7, 0, 10, 11];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada, puntos, podio) | "pon" (escoger y poner) | "corre" | "veneno" (ya viene subiendo) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 8) % 16, p = i % 8, calma = modo === "calma", pon = modo === "pon", ven = modo === "veneno", dur = ven ? 0.112 : modo === "corre" ? 0.128 : pon ? 0.15 : 0.168, b = BAJO[c] + CAMINA[p], n = CANTO[c][p];
  if (p % 2 === 0 || !calma) { nota(hz(b), at, dur * 0.8, 0.22, "triangle", m); nota(hz(b), at, dur * 0.6, 0.035, "sawtooth", m); }
  if (n && !(pon && c % 4 > 1)) { nota(hz(n), at, dur * 1.5, 0.045, "square", m); nota(hz(n) * 1.005, at, dur * 1.7, 0.04, "triangle", m); if (!calma && !pon) nota(hz(n - 12), at, dur * 1.2, 0.026, "sawtooth", m); }
  if (pon && p % 4 === 2) { nota(2100, at, 0.035, 0.028, "triangle", m); soplo(at, 0.018, 0.03, 8000, 6000, m); }
  if (!calma && !pon) { if (p % 4 === 0) nota(120, at, 0.12, 0.32, "sine", m, 44); if (p % 4 === 2) soplo(at, 0.07, 0.12, 2400, 1100, m); soplo(at, 0.02, p % 2 ? 0.045 : 0.025, 9500, 7500, m); if (c % 4 === 3 && p > 5) soplo(at, 0.05, 0.1, 2600, 1400, m); }
  if (ven) { if (p === 0) { nota(hz(50), at, dur * 7, 0.05, "sawtooth", m, hz(51)); } if (p % 4 === 3) nota(88, at, 0.07, 0.14, "sine", m, 60); }
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "brinca") { nota(300, t, 0.13, 0.15 * v, "square", undefined, 720); soplo(t, 0.05, 0.06 * v, 1400, 3000); }
  if (name === "pared") { nota(380, t, 0.12, 0.15 * v, "square", undefined, 860); soplo(t, 0.07, 0.16 * v, 2400, 900); }
  if (name === "cae") { nota(150, t, 0.06, 0.14 * v, "sine", undefined, 80); soplo(t, 0.04, 0.06 * v, 900, 400); } if (name === "paso") soplo(t, 0.022, 0.05 * v, 1500, 800);
  if (name === "goma") { nota(160, t, 0.3, 0.3 * v, "sine", undefined, 640); nota(240, t + 0.02, 0.22, 0.09 * v, "square", undefined, 900); }
  if (name === "toma") up([76, 83], 0.05, 0.16, 0.13, "square"); if (name === "otro") up([71, 76], 0.05, 0.12, 0.06); if (name === "mueve") nota(880, t, 0.03, 0.04 * v, "triangle"); if (name === "gira") { nota(520, t, 0.07, 0.09 * v, "triangle", undefined, 780); }
  if (name === "pon") { nota(120, t, 0.16, 0.5 * v, "sine", undefined, 48); soplo(t, 0.09, 0.34 * v, 2200, 400); nota(hz(83), t + 0.05, 0.12, 0.07 * v, "square"); }
  if (name === "no") { nota(190, t, 0.1, 0.15 * v, "square", undefined, 130); nota(150, t + 0.11, 0.14, 0.15 * v, "square", undefined, 95); }
  if (name === "pum") { nota(130, t, 0.7, 0.6 * v, "sine", undefined, 28); soplo(t, 0.2, 0.5 * v, 5000, 900); soplo(t + 0.03, 0.8, 0.36 * v, 900, 80); }
  if (name === "canon") { nota(150, t, 0.2, 0.34 * v, "sine", undefined, 46); soplo(t, 0.09, 0.28 * v, 1800, 300); } if (name === "fuego") { soplo(t, 0.5, 0.2 * v, 500, 1700); nota(90, t, 0.3, 0.1 * v, "sawtooth", undefined, 150); }
  if (name === "golpe") { soplo(t, 0.1, 0.5 * v, 4200, 700); nota(240, t, 0.2, 0.45 * v, "sine", undefined, 60); nota(900, t + 0.05, 0.6, 0.09 * v, "square", undefined, 160); }
  if (name === "hunde") { nota(300, t, 0.7, 0.2 * v, "sine", undefined, 70); for (let i = 0; i < 6; i++) nota(260 + ((i * 131) % 260), t + 0.08 + i * 0.09, 0.07, 0.12 * v, "sine", undefined, 480 + ((i * 97) % 200)); }
  if (name === "sale") { up([79, 84, 88, 91], 0.06, 0.4, 0.15, "square"); soplo(t, 0.4, 0.1 * v, 3000, 7000); }
  if (name === "alarma") { for (let i = 0; i < 4; i++) { nota(620, t + i * 0.24, 0.12, 0.13 * v, "sawtooth", undefined, 760); nota(480, t + i * 0.24 + 0.12, 0.12, 0.13 * v, "sawtooth", undefined, 420); } nota(60, t, 1.4, 0.4 * v, "sine", undefined, 38); }
  if (name === "risa") for (let i = 0; i < 6; i++) { const f = 150 - (i % 2) * 26 + (i < 3 ? i * 9 : (6 - i) * 9); nota(f, t + i * 0.15, 0.13, 0.22 * v, "sawtooth", undefined, f * 0.7); nota(f * 2, t + i * 0.15, 0.1, 0.05 * v, "square", undefined, f * 1.4); }
  if (name === "reja") { for (let i = 0; i < 14; i++) nota(300 + ((i * 53) % 90), t + i * 0.055, 0.04, 0.1 * v, "square", undefined, 200); nota(80, t + 0.8, 0.5, 0.5 * v, "sine", undefined, 40); soplo(t + 0.8, 0.3, 0.3 * v, 1800, 300); }
  if (name === "publico") { soplo(t, 1.2, 0.14 * v, 700, 2000); soplo(t + 0.15, 1, 0.1 * v, 1500, 800); for (let i = 0; i < 6; i++) nota(220 + ((i * 97) % 220), t + i * 0.06, 0.7, 0.02 * v, "sawtooth", undefined, 330 + ((i * 61) % 160)); }
  if (name === "tic") nota(1200, t, 0.03, 0.06 * v, "square"); if (name === "punto") up([84, 91], 0.05, 0.14, 0.12, "square"); if (name === "entra") up([72, 79], 0.07, 0.2, 0.12);
  if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square"); if (name === "ya") up([74, 81, 86], 0.06, 0.34, 0.16, "square"); if (name === "ronda") up([62, 69, 74, 77], 0.08, 0.34, 0.14, "square"); if (name === "nadie") up([69, 65, 62, 57], 0.14, 0.34, 0.14, "sawtooth");
  if (name === "gana") { up([62, 69, 74, 78, 0, 74, 78, 81, 86, 90], 0.11, 0.7, 0.16); up([50, 0, 57, 0, 62, 0, 57, 0, 62], 0.11, 0.5, 0.1, "sawtooth"); for (let i = 0; i < 16; i++) nota(hz(86 + [0, 4, 7, 12][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.05); }
}
