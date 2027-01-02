// «La plaga de Queen»: el concierto de Queen (funk con bajo saltarín y palmas) que se va apagando cuando un infectado se acerca: queda el puro corazón. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en la menor (16 semicorcheas por compás, 8 compases)
const CANTO = [
  [76, 0, 76, 0, 79, 0, 76, 74, 0, 72, 0, 74, 76, 0, 0, 0], [76, 0, 76, 0, 79, 0, 81, 79, 0, 76, 0, 74, 72, 0, 69, 0], [74, 0, 74, 0, 77, 0, 74, 72, 0, 71, 0, 72, 74, 0, 0, 0], [76, 0, 74, 0, 72, 0, 71, 0, 69, 0, 0, 0, 0, 0, 69, 71],
  [81, 0, 0, 81, 0, 79, 0, 76, 0, 0, 79, 0, 76, 0, 74, 0], [77, 0, 0, 77, 0, 76, 0, 72, 0, 0, 74, 0, 76, 0, 0, 0], [79, 0, 0, 79, 0, 77, 0, 74, 0, 0, 77, 0, 74, 0, 71, 0], [76, 0, 80, 0, 83, 0, 80, 0, 88, 0, 0, 86, 0, 83, 0, 80],
];
const BAJO = [45, 45, 50, 52, 45, 41, 43, 40], ACORDE = [[69, 72, 76], [69, 72, 76], [65, 69, 74], [64, 68, 71], [69, 72, 76], [65, 69, 72], [67, 71, 74], [64, 68, 74]], RITMO = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada) | "show" (la ronda) | "duelo" (el desempate) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 16) % 8, p = i % 16, calma = modo === "calma", duelo = modo === "duelo", dur = duelo ? 0.103 : calma ? 0.134 : 0.115, n = CANTO[c][p], v = Math.floor(i / 128) % 2;
  if (RITMO[p]) { const b = BAJO[c] + (p % 8 === 3 || p === 13 ? 12 : p === 11 ? 7 : 0); nota(hz(b), at, dur * 1.35, 0.2, "triangle", m); nota(hz(b), at, dur * 0.8, 0.055, "sawtooth", m); }
  if (p % 4 === 2) ACORDE[c].forEach((x) => nota(hz(x), at, dur * 0.7, 0.024, "sawtooth", m)); // la guitarra, a contratiempo
  if (n && !(calma && v === 0 && p % 4)) { nota(hz(n), at, dur * 1.4, 0.046, "square", m); nota(hz(n) * 1.005, at, dur * 1.4, 0.03, "sawtooth", m); if (v) nota(hz(n + 12), at, dur * 0.8, 0.02, "triangle", m); }
  if (p % 4 === 0) nota(112, at, 0.13, calma ? 0.2 : 0.36, "sine", m, 44); if (p % 8 === 4) { soplo(at, 0.09, calma ? 0.09 : 0.17, 2800, 1200, m); soplo(at + 0.012, 0.05, 0.08, 1800, 900, m); } if (!calma && p % 2 === 0) soplo(at, 0.025, 0.05, 9000, 7000, m); if (duelo && p % 2) nota(150, at, 0.06, 0.13, "sine", m, 70);
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type)), vidrio = (a, k = 6) => { for (let i = 0; i < k; i++) nota(hz(96 + ((i * 7) % 17)), t + a + i * 0.028, 0.14, 0.05 * v, "sine"); };
  if (name === "latido") { nota(66, t, 0.13, 0.62 * v, "sine", undefined, 38); nota(58, t + 0.15, 0.16, 0.46 * v, "sine", undefined, 34); soplo(t, 0.05, 0.05 * v, 300, 120); }
  if (name === "aire") { soplo(t, 0.12, 0.16 * v, 900, 2600); nota(210, t, 0.11, 0.07 * v, "triangle", undefined, 480); }
  if (name === "empuja") { soplo(t, 0.07, 0.5 * v, 3200, 500); nota(180, t, 0.17, 0.5 * v, "sine", undefined, 54); nota(640, t, 0.06, 0.12 * v, "square", undefined, 190); }
  if (name === "cae") { nota(120, t, 0.16, 0.22 * v, "sine", undefined, 55); soplo(t, 0.13, 0.18 * v, 900, 260); }
  if (name === "agacha") nota(300, t, 0.14, 0.07 * v, "sawtooth", undefined, 130);
  if (name === "salta") { soplo(t, 0.24, 0.24 * v, 700, 3600); nota(150, t, 0.24, 0.13 * v, "sawtooth", undefined, 420); }
  if (name === "congela") { soplo(t, 0.5, 0.34 * v, 6800, 1400); for (let i = 0; i < 9; i++) nota(hz(100 - i * 2 + (i % 3) * 5), t + i * 0.035, 0.24, 0.06 * v, "sine"); nota(90, t, 0.4, 0.34 * v, "sine", undefined, 40); }
  if (name === "teagarra") { nota(880, t, 0.75, 0.2, "sawtooth", undefined, 1500); nota(932, t, 0.75, 0.16, "sawtooth", undefined, 1580); nota(70, t, 0.7, 0.55, "sine", undefined, 34); soplo(t, 0.75, 0.36, 5200, 900); }
  if (name === "rompe") { soplo(t, 0.16, 0.4 * v, 7600, 2400); vidrio(0, 8); nota(140, t, 0.12, 0.26 * v, "sine", undefined, 60); }
  if (name === "punto") up([84, 91], 0.055, 0.15, 0.1, "square");
  if (name === "contagias") up([69, 72, 76, 81, 88], 0.05, 0.22, 0.13, "square");
  if (name === "olla") { up([72, 76, 79, 84, 88, 91], 0.05, 0.34, 0.12); soplo(t, 0.4, 0.14 * v, 900, 5200); nota(160, t, 0.3, 0.2 * v, "sine", undefined, 420); }
  if (name === "puerta") { for (let i = 0; i < 4; i++) { nota(620, t + i * 0.34, 0.17, 0.15 * v, "sawtooth", undefined, 640); nota(880, t + i * 0.34 + 0.17, 0.17, 0.15 * v, "sawtooth", undefined, 860); } soplo(t, 1.5, 0.3 * v, 260, 90); nota(58, t, 1.4, 0.4 * v, "sine", undefined, 38); }
  if (name === "sale") { up([76, 81, 85, 88, 93], 0.055, 0.3, 0.13, "square"); soplo(t, 0.3, 0.16 * v, 1200, 5200); }
  if (name === "dispara") { soplo(t, 0.1, 0.5 * v, 5200, 900); nota(170, t, 0.2, 0.4 * v, "square", undefined, 60); nota(900, t + 0.04, 0.5, 0.06 * v, "sine", undefined, 1700); }
  if (name === "risa") for (let i = 0; i < 6; i++) { nota(250 - (i % 2) * 34, t + i * 0.15, 0.12, 0.15, "sawtooth", undefined, 190); nota(500 - (i % 2) * 60, t + i * 0.15, 0.1, 0.06, "square", undefined, 400); }
  if (name === "grito") { soplo(t, 1.5, 0.16, 900, 2400); soplo(t + 0.2, 1.4, 0.13, 1700, 1000); for (let i = 0; i < 6; i++) nota(560 + ((i * 97) % 300), t + i * 0.07, 0.9, 0.018, "sawtooth", undefined, 700 + ((i * 61) % 240)); }
  if (name === "tic") nota(hz(v > 1 ? 88 : 83), t, 0.05, 0.13, "square"); if (name === "cuenta") nota(hz(76), t, 0.16, 0.2, "square"); if (name === "ya") up([76, 83, 88], 0.06, 0.34, 0.16, "square");
  if (name === "ultimo") up([64, 0, 64, 0, 71, 76], 0.08, 0.3, 0.14, "sawtooth");
  if (name === "fin") { for (let i = 0; i < 3; i++) nota(880, t + i * 0.2, 0.16, 0.18, "square"); nota(1100, t + 0.6, 0.6, 0.16, "square"); }
  if (name === "gana") { up([69, 72, 76, 81, 0, 76, 81, 84, 88, 93], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(93 + [0, 3, 7, 12][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.05); }
}
/** Cada burbuja del caldero que estás llenando (`k` = 0–1 de lleno). */
export function burbuja(k) { if (!s.listo) return; const t = s.hora; nota(260 + k * 320 + Math.random() * 60, t, 0.09, 0.13, "sine", undefined, 520 + k * 560); nota(210 + k * 300, t + 0.07, 0.07, 0.07, "sine", undefined, 430 + k * 500); }
