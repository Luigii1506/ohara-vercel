// «Las arenas de Crocodile»: música del desierto (frigio dominante, tambor de copa y panderos) que se acelera con la partida. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en re frigio dominante (16 semicorcheas por compás, 8 compases)
const CANTO = [
  [74, 0, 0, 75, 78, 0, 75, 0, 74, 0, 72, 0, 74, 0, 0, 0], [74, 0, 0, 75, 78, 0, 79, 0, 81, 0, 79, 78, 75, 0, 0, 0], [79, 0, 78, 0, 75, 0, 78, 0, 75, 0, 74, 0, 72, 0, 70, 0], [69, 0, 70, 0, 72, 0, 75, 0, 74, 0, 0, 0, 0, 0, 62, 66],
  [81, 0, 0, 82, 81, 0, 79, 0, 78, 0, 79, 0, 81, 0, 0, 0], [82, 0, 0, 84, 82, 0, 81, 0, 79, 0, 78, 0, 79, 0, 0, 0], [81, 79, 78, 0, 79, 78, 75, 0, 78, 75, 74, 0, 75, 74, 72, 0], [74, 0, 78, 0, 81, 0, 84, 82, 81, 0, 78, 0, 74, 0, 0, 0],
];
const BAJO = [38, 38, 43, 45, 38, 43, 39, 38], TAM = [2, 0, 1, 0, 1, 0, 2, 0, 2, 0, 1, 1, 1, 0, 1, 1];
let beat = 0, modo = "calma", prisa = 0;
/** "calma" (esperando, entrada) | "arena" (la ronda) | "ultima" (la que vale doble y el desempate) | "nada". `corre(k)` 0–1 = qué tan rápido. */
export const ponte = (m) => (modo = m), corre = (k) => (prisa = k);
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 16) % 8, p = i % 16, calma = modo === "calma", ultima = modo === "ultima", dur = (calma ? 0.142 : ultima ? 0.116 : 0.126) * (1 - (calma ? 0 : prisa) * 0.2), n = CANTO[c][p], v = Math.floor(i / 128) % 2;
  if (n && !(calma && v === 0 && p % 4 === 2)) { nota(hz(n), at, dur * 1.5, 0.05, "sawtooth", m); nota(hz(n) * 1.006, at, dur * 1.5, 0.04, "square", m); if (v || ultima) nota(hz(n - 12), at, dur * 1.2, 0.04, "triangle", m); if (p % 8 === 0) nota(hz(n + 1), at, 0.05, 0.035, "square", m); }
  if (p % 8 === 0 || p === 6 || p === 11) { nota(hz(BAJO[c]), at, dur * 2, 0.22, "triangle", m); nota(hz(BAJO[c] + 12), at, dur, 0.05, "sawtooth", m); }
  const k = TAM[p]; if (k === 2) nota(130, at, 0.16, calma ? 0.2 : 0.34, "sine", m, 58); if (k === 1) { nota(420, at, 0.05, calma ? 0.05 : 0.1, "triangle", m, 260); soplo(at, 0.035, calma ? 0.04 : 0.08, 3400, 1800, m); } if (!calma && p % 2 === 0) soplo(at, 0.03, 0.045, 8600, 7000, m); if (ultima && p % 4 === 2) soplo(at, 0.08, 0.12, 2600, 1100, m);
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "carta") { soplo(t, 0.08, 0.26 * v, 1800, 5200); nota(hz(81), t + 0.02, 0.2, 0.2 * v, "square"); nota(hz(88), t + 0.09, 0.26, 0.2 * v, "square"); nota(hz(69), t, 0.2, 0.2 * v, "triangle"); }
  if (name === "tic") { nota(hz(v > 1 ? 93 : 86), t, 0.045, 0.13, "square"); nota(150, t, 0.05, 0.2, "sine", undefined, 80); }
  if (name === "hunde") { nota(86, t, 0.8, 0.5 * v, "sine", undefined, 30); soplo(t, 0.9, 0.36 * v, 900, 160); soplo(t + 0.1, 0.7, 0.16 * v, 2600, 500); nota(58, t + 0.1, 0.6, 0.12 * v, "sawtooth", undefined, 34); }
  if (name === "sube") { soplo(t, 0.4, 0.22 * v, 260, 1500); nota(46, t, 0.38, 0.32 * v, "sine", undefined, 104); nota(hz(62), t + 0.34, 0.14, 0.16 * v, "triangle"); }
  if (name === "traga") { soplo(t, 0.6, 0.42 * v, 2600, 200); nota(420, t, 0.55, 0.2 * v, "sine", undefined, 60); nota(90, t + 0.05, 0.4, 0.4 * v, "sine", undefined, 32); for (let i = 0; i < 4; i++) nota(180 - i * 22, t + 0.3 + i * 0.08, 0.09, 0.12 * v, "sine", undefined, 90 - i * 10); }
  if (name === "tetraga") { nota(660, t, 0.6, 0.2, "sawtooth", undefined, 90); nota(70, t, 0.7, 0.5, "sine", undefined, 30); soplo(t, 0.8, 0.45, 3000, 200); }
  if (name === "brinca") { nota(230, t, 0.17, 0.2 * v, "triangle", undefined, 620); nota(115, t, 0.12, 0.16 * v, "sine", undefined, 260); soplo(t, 0.09, 0.08 * v, 900, 2400); }
  if (name === "gira") { soplo(t, 0.22, 0.24 * v, 700, 3600); nota(420, t, 0.2, 0.13 * v, "triangle", undefined, 1150); }
  if (name === "sentonazo") { nota(105, t, 0.26, 0.5 * v, "sine", undefined, 38); soplo(t, 0.18, 0.36 * v, 1300, 180); }
  if (name === "aplasta") { nota(340, t, 0.11, 0.34 * v, "square", undefined, 90); nota(150, t, 0.16, 0.42 * v, "sine", undefined, 52); soplo(t, 0.09, 0.4 * v, 2600, 420); nota(300, t + 0.07, 0.2, 0.22 * v, "triangle", undefined, 880); }
  if (name === "aplastaduro") { nota(120, t, 0.4, 0.62 * v, "sine", undefined, 30); nota(420, t, 0.14, 0.3 * v, "square", undefined, 60); soplo(t, 0.24, 0.55 * v, 3400, 200); soplo(t + 0.05, 0.16, 0.22 * v, 700, 260); nota(260, t + 0.1, 0.24, 0.22 * v, "triangle", undefined, 1040); }
  if (name === "cae") { nota(120, t, 0.16, 0.22 * v, "sine", undefined, 55); soplo(t, 0.13, 0.18 * v, 900, 260); }
  if (name === "tapa") soplo(t, 0.55, 0.3 * v, 600, 4200); if (name === "salvo") up([81, 86], 0.05, 0.16, 0.09, "square");
  if (name === "punto") up([86, 93], 0.055, 0.15, 0.1, "square");
  if (name === "risa") for (let i = 0; i < 7; i++) { nota(158 - (i % 2) * 22, t + i * 0.17, 0.14, 0.17, "sawtooth", undefined, 116); nota(316 - (i % 2) * 40, t + i * 0.17, 0.12, 0.06, "square", undefined, 240); }
  if (name === "tierra") { nota(62, t, 1.6, 0.55, "sine", undefined, 26); soplo(t, 1.7, 0.4, 420, 90); soplo(t + 0.2, 1.4, 0.18, 1900, 300); }
  if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square"); if (name === "ya") up([74, 81, 86], 0.06, 0.34, 0.16, "square"); if (name === "ultimo") up([62, 0, 62, 0, 69, 74], 0.08, 0.3, 0.14, "sawtooth");
  if (name === "fin") { for (let i = 0; i < 3; i++) nota(784, t + i * 0.2, 0.16, 0.18, "square"); nota(1175, t + 0.6, 0.6, 0.16, "square"); }
  if (name === "gana") { up([74, 78, 81, 86, 0, 81, 86, 90, 93, 98], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(93 + [0, 1, 5, 9][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.05); }
}
