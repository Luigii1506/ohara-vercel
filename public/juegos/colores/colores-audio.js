// «La trampa de colores»: un vals tranquilo de día de campo (ukulele, silbido y campanitas) que, cuando truena el volcán, se vuelve carrera con tambores. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en fa mayor, a cuatro tiempos (8 corcheas por compás, 16 compases)
const TUNE = [72, 0, 77, 0, 81, 79, 77, 0, 74, 0, 77, 0, 82, 81, 77, 0, 79, 0, 76, 0, 72, 74, 76, 0, 77, 79, 81, 0, 77, 0, 0, 0, 84, 0, 81, 0, 77, 79, 81, 0, 82, 0, 79, 0, 74, 77, 79, 0, 81, 79, 77, 0, 76, 0, 79, 0, 77, 0, 72, 0, 77, 0, 0, 0, 81, 0, 81, 84, 86, 0, 84, 0, 82, 0, 82, 81, 79, 0, 74, 0, 79, 0, 79, 81, 82, 0, 79, 0, 81, 79, 77, 76, 72, 0, 0, 0, 74, 0, 77, 0, 82, 0, 81, 0, 81, 0, 77, 0, 74, 77, 79, 0, 76, 77, 79, 0, 82, 81, 79, 76, 77, 0, 81, 0, 77, 0, 0, 0];
const BASS = [41, 46, 36, 41, 41, 46, 36, 41, 38, 43, 36, 41, 46, 38, 36, 41], ACORDE = [[65, 69, 72], [65, 70, 74], [64, 67, 72], [65, 69, 72], [65, 69, 72], [65, 70, 74], [64, 67, 70], [65, 69, 72], [65, 69, 74], [67, 70, 74], [64, 67, 72], [65, 69, 72], [65, 70, 74], [65, 69, 74], [64, 67, 70], [65, 69, 72]];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada) | "pinta" (la partida) | "volcan" (los últimos 15 s) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.12; const m = s.musica, i = beat++, q = i % 128, compas = Math.floor(q / 8), paso = q % 8, volcan = modo === "volcan", calma = modo === "calma", dur = volcan ? 0.125 : calma ? 0.2 : 0.165, n = TUNE[q], c = ACORDE[compas];
  if (paso === 0 || paso === 4) { const b = BASS[compas] + (paso ? 7 : 0); nota(hz(b), at, dur * 1.8, 0.24, "triangle", m); if (volcan) nota(hz(b), at, dur, 0.06, "sawtooth", m); }
  if (paso === 2 || paso === 6 || (paso === 5 && !calma)) c.forEach((x, k) => nota(hz(x), at + k * 0.011, dur * 1.1, 0.032, "triangle", m)); // el ukulele
  if (!calma && paso % 2) soplo(at, 0.025, 0.05, 8200, 6400, m); // la maraca
  if (n && !(calma && paso % 2)) { nota(hz(n + 12), at, dur * 1.5, 0.05, "sine", m); nota(hz(n), at, dur * 1.3, 0.05, "triangle", m); if (paso === 0) nota(hz(n + 24), at, 0.5, 0.018, "sine", m); } // el silbido y la campanita
  if (!calma && (paso === 0 || paso === 4)) nota(88, at, 0.12, 0.3, "sine", m, 44); if (!calma && paso === 4) soplo(at, 0.07, 0.11, 2600, 900, m);
  if (volcan) { nota(paso % 2 ? 140 : 104, at, 0.1, paso === 3 || paso === 6 ? 0.34 : 0.18, "sine", m, 54); if (n) nota(hz(n - 12), at, dur, 0.035, "sawtooth", m); }
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "brocha") { soplo(t, 0.09, 0.05 * v, 1300 + Math.random() * 500, 700); }
  if (name === "cierra") { soplo(t, 0.3, 0.22 * v, 700, 3600); up([72, 77, 81, 84, 89], 0.045, 0.32, 0.14); nota(260, t, 0.22, 0.2 * v, "sine", undefined, 620); }
  if (name === "cierramucho") { soplo(t, 0.45, 0.32 * v, 500, 4600); up([65, 69, 72, 77, 81, 84, 89, 93], 0.045, 0.45, 0.15); for (let i = 0; i < 10; i++) nota(hz(96 + ((i * 5) % 12)), t + 0.12 + i * 0.035, 0.14, 0.045 * v, "sine"); }
  if (name === "mancha") { soplo(t, 0.16, 0.42 * v, 1500, 260); nota(310, t, 0.16, 0.24 * v, "sine", undefined, 90); nota(520, t + 0.05, 0.08, 0.08 * v, "triangle", undefined, 240); }
  if (name === "abanica") { soplo(t, 0.12, 0.17 * v, 900, 2600); nota(230, t, 0.1, 0.08 * v, "triangle", undefined, 480); }
  if (name === "golpe") { soplo(t, 0.07, 0.55 * v, 3400, 500); nota(165, t, 0.18, 0.5 * v, "sine", undefined, 50); nota(700, t, 0.06, 0.13 * v, "square", undefined, 190); nota(300, t + 0.06, 0.32, 0.09 * v, "triangle", undefined, 1000); }
  if (name === "avienta") { nota(420, t, 0.4, 0.07 * v, "sine", undefined, 980); }
  if (name === "bote") { nota(1150, t, 0.1, 0.13 * v, "square", undefined, 760); nota(1720, t + 0.02, 0.22, 0.07 * v, "triangle"); }
  if (name === "arcoiris") { up([77, 81, 84, 89, 93, 96], 0.055, 0.45, 0.15); soplo(t, 0.35, 0.36 * v, 900, 4200); nota(150, t, 0.25, 0.4 * v, "sine", undefined, 52); }
  if (name === "risa") for (let i = 0; i < 7; i++) { nota(610 + (i % 2 ? -70 : 60) - i * 16, t + i * 0.12, 0.09, 0.13 * v, "triangle", undefined, 430); nota(1220 - i * 30, t + i * 0.12, 0.06, 0.04 * v, "square", undefined, 860); }
  if (name === "tristeza") { [72, 71, 70, 69].forEach((n, i) => { nota(hz(n), t + i * 0.24, i === 3 ? 0.7 : 0.26, 0.11 * v, "sawtooth"); nota(hz(n - 12), t + i * 0.24, 0.26, 0.09 * v, "triangle"); }); }
  if (name === "galope") for (let i = 0; i < 12; i++) { nota(105, t + i * 0.115, 0.06, 0.26 * v, "triangle", undefined, 55); soplo(t + i * 0.115, 0.035, 0.1 * v, 900, 300); }
  if (name === "ruge") { nota(210, t, 0.8, 0.13 * v, "sawtooth", undefined, 70); nota(318, t, 0.7, 0.08 * v, "square", undefined, 96); soplo(t, 0.75, 0.2 * v, 1300, 260); }
  if (name === "silba") nota(1500, t, 0.8, 0.05 * v, "sine", undefined, 320);
  if (name === "roca") { soplo(t, 0.4, 0.5 * v, 1700, 130); nota(96, t, 0.35, 0.5 * v, "sine", undefined, 34); }
  if (name === "volcan") { soplo(t, 1.9, 0.62 * v, 900, 80); nota(70, t, 1.5, 0.55 * v, "sine", undefined, 28); nota(118, t, 0.9, 0.22 * v, "sawtooth", undefined, 40); for (let i = 0; i < 6; i++) soplo(t + 0.25 + i * 0.16, 0.18, 0.2 * v, 1800 - i * 180, 200); }
  if (name === "choque") { nota(1950, t, 0.5, 0.06 * v, "square", undefined, 1820); nota(2740, t, 0.42, 0.05 * v, "triangle"); soplo(t, 0.09, 0.18 * v, 7000, 3000); }
  if (name === "cae") { nota(120, t, 0.16, 0.24 * v, "sine", undefined, 55); soplo(t, 0.14, 0.2 * v, 900, 260); }
  if (name === "sube") nota(hz(60 + v * 24), t, 0.09, 0.075, "triangle");
  if (name === "topa") { nota(hz(67), t, 0.2, 0.17 * v, "square"); nota(hz(72), t + 0.07, 0.3, 0.15 * v, "square"); }
  if (name === "sorbo") { soplo(t, 0.28, 0.07, 1600, 3400); }
  if (name === "tic") nota(hz(v > 1 ? 88 : 83), t, 0.05, 0.13, "square");
  if (name === "cuenta") nota(hz(77), t, 0.16, 0.2, "square");
  if (name === "ya") up([77, 84, 89], 0.06, 0.34, 0.16, "square");
  if (name === "entra") up([72, 79], 0.08, 0.25, 0.14);
  if (name === "regresa") { nota(900, t, 0.3, 0.09, "sine", undefined, 260); soplo(t + 0.28, 0.1, 0.24, 500, 180); }
  if (name === "fin") { for (let i = 0; i < 3; i++) nota(880, t + i * 0.2, 0.16, 0.2, "square"); nota(1100, t + 0.6, 0.6, 0.18, "square"); soplo(t + 0.6, 0.5, 0.2, 4000, 900); }
  if (name === "gana") { up([65, 69, 72, 77, 0, 72, 77, 81, 84, 89, 93], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(93 + [0, 4, 7, 12][i % 4]), t + 1.1 + i * 0.06, 0.3, 0.05); }
}
