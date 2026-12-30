// «La bandera de Barbablanca»: una marcha pirata a tambores (Marineford) que se aprieta cuando a alguien le falta poco para ganar. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en re menor, de seis octavos (12 semicorcheas por compás, 8 compases)
const CANTO = [
  [74, 0, 0, 74, 0, 76, 77, 0, 0, 76, 0, 74], [72, 0, 0, 72, 0, 74, 69, 0, 0, 0, 0, 69], [70, 0, 0, 70, 0, 72, 74, 0, 0, 77, 0, 76], [74, 0, 0, 73, 0, 74, 76, 0, 0, 0, 0, 0],
  [81, 0, 0, 81, 0, 79, 77, 0, 0, 76, 0, 77], [79, 0, 0, 79, 0, 77, 76, 0, 0, 72, 0, 0], [77, 0, 0, 77, 0, 76, 74, 0, 0, 70, 0, 72], [73, 0, 76, 0, 79, 0, 82, 0, 81, 0, 79, 76],
];
const BAJO = [38, 36, 34, 33, 38, 36, 34, 33], ACORDE = [[65, 69, 74], [64, 67, 72], [65, 70, 74], [64, 69, 73], [65, 69, 74], [64, 67, 72], [65, 70, 74], [64, 67, 73]], TAMBOR = [1, 0, 0, 0.5, 0, 0.4, 0.8, 0, 0, 0.5, 0.35, 0.5];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada, podio) | "juego" | "casi" (a alguien le falta poco) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 12) % 8, p = i % 12, calma = modo === "calma", casi = modo === "casi", dur = casi ? 0.094 : calma ? 0.142 : 0.116, n = CANTO[c][p], v = Math.floor(i / 96) % 2;
  if (p % 6 === 0) { nota(hz(BAJO[c] + (p ? 12 : 0)), at, dur * 4, 0.22, "triangle", m); nota(hz(BAJO[c] + (p ? 12 : 0)), at, dur * 2.4, 0.06, "sawtooth", m); } if (p % 6 === 3) nota(hz(BAJO[c] + 19), at, dur * 1.6, 0.1, "triangle", m);
  if (p % 6 === 4) ACORDE[c].forEach((x) => nota(hz(x), at, dur * 1.3, 0.024, "sawtooth", m)); // los metales, a contratiempo
  if (n && !(calma && v === 0 && c % 2)) { nota(hz(n), at, dur * 2, 0.05, "sawtooth", m); nota(hz(n) * 1.005, at, dur * 2, 0.045, "square", m); if (v || casi) nota(hz(n - 12), at, dur * 1.6, 0.04, "sawtooth", m); }
  const k = TAMBOR[p] * (calma ? 0.5 : 1); if (k) { nota(118, at, 0.14, 0.34 * k, "sine", m, 46); if (!calma) soplo(at, 0.05, 0.07 * k, 1300, 420, m); } if (!calma && p % 6 === 3) soplo(at, 0.08, 0.13, 2700, 1200, m); if (casi) { if (p % 2) nota(172, at, 0.05, 0.13, "sine", m, 84); if (p % 3 === 0) soplo(at, 0.025, 0.06, 9000, 7000, m); }
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "aire") { soplo(t, 0.12, 0.18 * v, 900, 2700); nota(210, t, 0.11, 0.07 * v, "triangle", undefined, 480); }
  if (name === "barre") { soplo(t, 0.34, 0.4 * v, 500, 3400); soplo(t + 0.08, 0.2, 0.2 * v, 2600, 700); nota(150, t, 0.28, 0.12 * v, "sawtooth", undefined, 330); }
  if (name === "golpe") { soplo(t, 0.08, 0.55 * v, 3200, 460); nota(190, t, 0.18, 0.55 * v, "sine", undefined, 50); nota(680, t, 0.06, 0.12 * v, "square", undefined, 190); }
  if (name === "suelta") { nota(1250, t + 0.03, 0.34, 0.12 * v, "sine", undefined, 520); nota(1880, t + 0.05, 0.2, 0.05 * v, "triangle", undefined, 900); soplo(t, 0.24, 0.12 * v, 2200, 800); }
  if (name === "planta") { nota(150, t, 0.14, 0.36 * v, "sine", undefined, 62); soplo(t, 0.09, 0.26 * v, 1700, 420); nota(960, t, 0.12, 0.05 * v, "triangle", undefined, 700); }
  if (name === "agarra") { up([74, 77, 81, 86], 0.05, 0.26, 0.14, "square"); soplo(t, 0.16, 0.16 * v, 1200, 4200); }
  if (name === "punto") nota(hz(v > 1 ? 93 : 88), t, 0.07, 0.085 * Math.min(1, v), "square"); if (name === "puntito") nota(hz(81), t, 0.05, 0.03 * v, "triangle");
  if (name === "cae") { nota(120, t, 0.16, 0.22 * v, "sine", undefined, 55); soplo(t, 0.13, 0.18 * v, 900, 260); }
  if (name === "rebota") { nota(520, t, 0.12, 0.1 * v, "sine", undefined, 820); nota(1240, t, 0.18, 0.05 * v, "sine"); }
  if (name === "agua") { soplo(t, 0.5, 0.5 * v, 2600, 300); nota(240, t, 0.2, 0.3 * v, "sine", undefined, 70); for (let i = 0; i < 5; i++) nota(420 + ((i * 137) % 380), t + 0.12 + i * 0.05, 0.08, 0.08 * v, "sine", undefined, 900 + ((i * 91) % 500)); }
  if (name === "sale") { soplo(t, 0.22, 0.22 * v, 700, 2800); nota(260, t, 0.2, 0.1 * v, "sine", undefined, 560); }
  if (name === "quiebra") { nota(74, t, 0.9, 0.7 * v, "sine", undefined, 28); soplo(t, 0.7, 0.42 * v, 900, 90); for (let i = 0; i < 9; i++) nota(1700 + ((i * 577) % 2100), t + i * 0.028, 0.07, 0.05 * v, "square", undefined, 700); }
  if (name === "truena") for (let i = 0; i < 6; i++) { soplo(t + i * 0.055, 0.05, (0.12 + (i % 3) * 0.06) * v, 5200 - i * 420, 1500); nota(1500 - i * 130, t + i * 0.055, 0.05, 0.05 * v, "square", undefined, 500); }
  if (name === "hunde") { soplo(t, 0.7, 0.44 * v, 1500, 160); nota(130, t, 0.6, 0.4 * v, "sine", undefined, 34); }
  if (name === "risa") for (let i = 0; i < 7; i++) { nota(146 - (i % 2) * 24, t + i * 0.16, 0.14, 0.24 * v, "sawtooth", undefined, 104); nota(292 - (i % 2) * 48, t + i * 0.16, 0.11, 0.07 * v, "square", undefined, 210); }
  if (name === "avienta") { soplo(t, 0.7, 0.34 * v, 400, 4200); nota(170, t, 0.6, 0.14 * v, "sawtooth", undefined, 760); }
  if (name === "grito") { soplo(t, 1.5, 0.17 * v, 700, 2000); soplo(t + 0.2, 1.4, 0.13 * v, 1500, 800); for (let i = 0; i < 6; i++) nota(230 + ((i * 97) % 200), t + i * 0.07, 0.9, 0.022 * v, "sawtooth", undefined, 330 + ((i * 61) % 160)); }
  if (name === "alarma") { up([81, 0, 81, 0, 88], 0.08, 0.2, 0.16, "sawtooth"); nota(73, t, 0.5, 0.4 * v, "sine", undefined, 50); }
  if (name === "regresa") up([69, 74, 81], 0.06, 0.24, 0.12); if (name === "entra") up([74, 81], 0.07, 0.2, 0.12);
  if (name === "tic") nota(hz(v > 1 ? 88 : 83), t, 0.05, 0.13, "square"); if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square"); if (name === "ya") up([74, 81, 86], 0.06, 0.34, 0.16, "square");
  if (name === "fin") { nota(74, t, 1.1, 0.5, "sine", undefined, 36); up([74, 77, 81, 86, 89], 0.09, 0.6, 0.17, "square"); }
  if (name === "gana") { up([62, 69, 74, 77, 0, 74, 77, 81, 86, 89], 0.11, 0.7, 0.16); up([50, 0, 57, 0, 62, 0, 57, 0, 62], 0.11, 0.5, 0.1, "sawtooth"); for (let i = 0; i < 16; i++) nota(hz(86 + [0, 3, 7, 12][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.05); }
}
