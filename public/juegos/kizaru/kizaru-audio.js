// «Kizaru dispara»: una tonada alegre de feria (Sabaody) con un bajo saltarín que se acelera cuando Kizaru recarga, y la luz: un silbido que baja y truena. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en re mayor (16 semicorcheas por compás, 8 compases)
const CANTO = [
  [78, 0, 0, 81, 0, 0, 78, 0, 76, 0, 74, 0, 76, 0, 0, 0], [78, 0, 0, 81, 0, 0, 83, 0, 81, 0, 0, 78, 0, 0, 0, 0], [79, 0, 0, 83, 0, 0, 79, 0, 78, 0, 76, 0, 74, 0, 0, 0], [76, 0, 78, 0, 79, 0, 76, 0, 73, 0, 0, 0, 69, 0, 73, 0],
  [86, 0, 0, 85, 0, 0, 83, 0, 81, 0, 0, 78, 0, 0, 81, 0], [83, 0, 0, 81, 0, 0, 79, 0, 78, 0, 0, 74, 0, 0, 0, 0], [79, 0, 78, 0, 76, 0, 79, 0, 81, 0, 83, 0, 85, 0, 0, 0], [86, 0, 0, 0, 81, 0, 78, 0, 74, 0, 0, 0, 0, 0, 0, 0],
];
const BAJO = [50, 47, 43, 45, 50, 43, 45, 50], ACORDE = [[66, 69, 74], [66, 71, 74], [67, 71, 74], [64, 69, 73], [66, 69, 74], [67, 71, 74], [67, 69, 73], [66, 69, 74]];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada) | "juego" | "corre" (Kizaru recarga: ¡a correr!) | "final" (los últimos 20 s) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 16) % 8, p = i % 16, calma = modo === "calma", corre = modo === "corre", fin = modo === "final", dur = corre ? 0.094 : fin ? 0.1 : calma ? 0.135 : 0.114, n = CANTO[c][p], up = corre ? 12 : 0;
  if (p % 4 === 0) nota(hz(BAJO[c] - (p % 8 ? 0 : 12)), at, dur * 2.4, 0.2, "triangle", m); if (p % 4 === 2) { nota(hz(BAJO[c] + 7), at, dur * 1.2, 0.1, "triangle", m); ACORDE[c].forEach((x) => nota(hz(x), at, dur * 0.9, 0.026, "square", m)); }
  if (n && !(calma && p % 4 === 2 && c % 2)) { nota(hz(n + up), at, dur * 1.7, 0.05, "square", m); nota(hz(n + up) * 1.006, at, dur * 1.7, 0.05, "triangle", m); if (c > 3) nota(hz(n + 12), at, dur, 0.018, "sine", m); }
  if (calma) { if (p % 8 === 0) soplo(at, 0.05, 0.05, 5200, 3400, m); return dur; }
  if (p % 4 === 0) nota(120, at, 0.12, 0.32, "sine", m, 46); if (p % 8 === 4) soplo(at, 0.09, 0.16, 2900, 1300, m); if (p % 2 === 0) soplo(at, 0.025, 0.045, 9000, 7200, m);
  if (corre) { if (p % 2) nota(165, at, 0.05, 0.12, "sine", m, 80); if (p % 4 === 3) soplo(at, 0.05, 0.1, 3400, 2100, m); } if (fin && p % 2) nota(hz(50 + (i % 4 ? 12 : 0)), at, dur * 0.8, 0.05, "sawtooth", m);
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type)), burbuja = (a, f) => nota(f, t + a, 0.09, 0.12 * v, "sine", undefined, f * 1.9);
  if (name === "pompas") for (let i = 0; i < 5; i++) burbuja(i * 0.07, 380 + ((i * 131) % 330)); if (name === "pompa") { nota(520, t, 0.05, 0.2 * v, "sine", undefined, 1500); soplo(t + 0.03, 0.05, 0.12 * v, 5200, 2600); } if (name === "entra") up([74, 81], 0.07, 0.2, 0.12);
  if (name === "carga") { nota(1500, t, 0.36, 0.075 * v, "sine", undefined, 3400); nota(760, t, 0.36, 0.05 * v, "sawtooth", undefined, 1700); }
  if (name === "rayo") { nota(3200, t, 0.16, 0.16 * v, "sawtooth", undefined, 240); soplo(t, 0.3, 0.5 * v, 6400, 380); nota(130, t + 0.02, 0.32, 0.55 * v, "sine", undefined, 36); nota(1900, t + 0.05, 0.22, 0.05 * v, "square", undefined, 500); }
  if (name === "grande") { nota(95, t, 0.75, 0.6 * v, "sine", undefined, 26); soplo(t + 0.05, 0.7, 0.45 * v, 3200, 160); nota(1500, t, 0.3, 0.1 * v, "sawtooth", undefined, 120); } if (name === "rapido") nota(4200, t, 0.08, 0.13 * v, "square", undefined, 900); if (name === "cambia") nota([620, 980, 330][v - 1], t, 0.09, 0.16, "triangle", undefined, [930, 1900, 210][v - 1]);
  if (name === "pega") { nota(230, t + 0.03, 0.14, 0.3 * v, "square", undefined, 90); soplo(t + 0.03, 0.12, 0.26 * v, 1500, 420); }
  if (name === "vuela") { nota(320, t, 0.7, 0.15 * v, "sine", undefined, 1900); nota(640, t + 0.06, 0.6, 0.05 * v, "triangle", undefined, 2600); } if (name === "tedio") { nota(300, t, 0.3, 0.2, "square", undefined, 90); soplo(t, 0.4, 0.36, 3200, 400); }
  if (name === "barre") { soplo(t, 0.26, 0.26 * v, 700, 3000); nota(190, t, 0.2, 0.07 * v, "triangle", undefined, 420); } if (name === "topa") { soplo(t, 0.07, 0.46 * v, 3000, 480); nota(175, t, 0.17, 0.46 * v, "sine", undefined, 52); nota(700, t, 0.06, 0.1 * v, "square", undefined, 220); } if (name === "cae") { nota(120, t, 0.16, 0.22 * v, "sine", undefined, 55); soplo(t, 0.13, 0.18 * v, 900, 260); }
  if (name === "viaja") { nota(420, t, 0.62, 0.09 * v, "sine", undefined, 2600); nota(424, t + 0.02, 0.62, 0.07 * v, "triangle", undefined, 1300); soplo(t, 0.6, 0.12 * v, 1400, 6200); } if (name === "listo") { up([81, 86, 93], 0.05, 0.2, 0.14, "square"); nota(1200, t, 0.3, 0.05 * v, "sawtooth", undefined, 2400); } if (name === "click") nota(170, t, 0.07, 0.16, "square", undefined, 110);
  if (name === "agua") { soplo(t, 1.5, 0.34 * v, 420, 2400); soplo(t + 0.9, 1.1, 0.26 * v, 2600, 500); nota(70, t, 1.3, 0.2 * v, "sine", undefined, 130); for (let i = 0; i < 6; i++) burbuja(0.35 + i * 0.12, 300 + ((i * 97) % 260)); } if (name === "chapuzon") { soplo(t, 0.34, 0.5 * v, 4200, 600); nota(300, t, 0.22, 0.26 * v, "sine", undefined, 90); for (let i = 0; i < 4; i++) burbuja(0.14 + i * 0.07, 420 + ((i * 131) % 300)); }
  if (name === "salta") { soplo(t, 0.55, 0.2, 500, 3200); nota(240, t, 0.55, 0.16, "triangle", undefined, 1150); } if (name === "patada") { soplo(t, 0.13, 0.8, 3800, 380); nota(150, t, 0.42, 0.85, "sine", undefined, 32); nota(900, t, 0.1, 0.2, "square", undefined, 150); up([74, 78, 81, 86], 0.055, 0.4, 0.16, "square"); }
  if (name === "destello") { nota(2200, t, 1.1, 0.1, "sine", undefined, 5200); soplo(t, 1.2, 0.5, 7200, 700); nota(70, t, 0.9, 0.55, "sine", undefined, 28); } if (name === "ting") { nota(3100, t, 0.5, 0.1 * v, "sine"); nota(4650, t + 0.02, 0.4, 0.05 * v, "sine"); }
  if (name === "poof") soplo(t, 0.24, 0.34 * v, 1300, 300); if (name === "rebota") { nota(210, t, 0.18, 0.3 * v, "sine", undefined, 620); } if (name === "vidrio") { soplo(t, 0.09, 0.5 * v, 2600, 700); nota(150, t, 0.16, 0.4 * v, "sine", undefined, 60); nota(900, t + 0.4, 0.55, 0.07 * v, "sine", undefined, 330); } if (name === "adios") { nota(500, t, 1.5, 0.14, "sine", undefined, 2600); nota(250, t, 1.4, 0.07, "sawtooth", undefined, 1200); }
  if (name === "punto") up([81, 88], 0.055, 0.15, 0.12, "square"); if (name === "malo") up([62, 61, 60, 66], 0.09, 0.16, 0.14, "sawtooth"); if (name === "risa") for (let i = 0; i < 6; i++) { nota(300 - (i % 2) * 40 - i * 6, t + i * 0.17, 0.15, 0.14, "sawtooth", undefined, 220); nota(600 - (i % 2) * 70, t + i * 0.17, 0.12, 0.05, "square", undefined, 460); }
  if (name === "tic") nota(hz(v > 1 ? 88 : 83), t, 0.05, 0.13, "square"); if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square"); if (name === "ya") up([74, 81, 86], 0.06, 0.34, 0.16, "square"); if (name === "fin") { for (let i = 0; i < 3; i++) nota(880, t + i * 0.2, 0.16, 0.18, "square"); nota(1100, t + 0.6, 0.6, 0.16, "square"); }
  if (name === "gana") { up([74, 78, 81, 86, 0, 81, 86, 90, 93, 98], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(98 + [0, 4, 7, 12][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.05); }
}
