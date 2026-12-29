// «Castillos en Playa Ángel»: el arpa de Conis (Skypiea, tranquila y del cielo); al jugar se le suman bongós y flauta, y con la marea se apura con tambores. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en re mayor (16 corcheas por renglón)
const TUNE = [81, 0, 78, 0, 76, 78, 0, 74, 0, 0, 76, 78, 81, 0, 83, 0, 81, 0, 78, 0, 76, 74, 0, 71, 0, 0, 74, 76, 78, 0, 0, 0, 79, 0, 78, 0, 76, 79, 0, 83, 0, 0, 81, 79, 78, 0, 76, 0, 78, 0, 81, 0, 86, 83, 0, 81, 0, 78, 76, 0, 74, 0, 0, 0];
const ACORDE = [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61], [50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 59, 62], [50, 57, 62, 66]], ARPA = [0, 1, 2, 3, 2, 3, 1, 2];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada) | "playa" (la partida) | "marea" (los últimos 15 s) | "nada". */
export const ponte = (m) => (modo = m);
const cuerda = (n, at, vol, m, len = 0.7) => { nota(hz(n), at, len, vol, "triangle", m); nota(hz(n + 12), at, len * 0.45, vol * 0.34, "sine", m); };
s.melodia((at) => {
  if (modo === "nada") return 0.12; const m = s.musica, i = beat++, q = i % 64, compas = Math.floor(q / 8), paso = q % 8, marea = modo === "marea", calma = modo === "calma", dur = marea ? 0.122 : calma ? 0.2 : 0.162, n = TUNE[q], c = ACORDE[compas], otra = Math.floor(i / 64) % 2;
  cuerda(c[ARPA[paso]] + 12, at, 0.075, m, dur * 3); if (paso === 0) nota(hz(c[0] - 12 < 36 ? c[0] : c[0] - 12), at, dur * 5, 0.17, "sine", m); // el arpa y el fondo
  if (n && !(calma && paso % 2)) { cuerda(n, at, calma ? 0.09 : 0.075, m, dur * 2.6); if (!calma && otra) { nota(hz(n + 12), at, dur * 1.7, 0.03, "sine", m); nota(hz(n + 12) * 1.005, at + 0.01, dur * 1.6, 0.018, "sine", m); } } // la flauta entra a la segunda vuelta
  if (!calma) { if (paso === 0 || paso === 3 || paso === 6) nota(paso === 3 ? 250 : 175, at, 0.09, 0.2, "sine", m, paso === 3 ? 180 : 110); if (paso === 2 || paso === 5) nota(330, at, 0.06, 0.1, "sine", m, 240); if (paso % 2) soplo(at, 0.03, 0.045, 8200, 6000, m); }
  if (marea) { if (paso % 4 === 0) nota(96, at, 0.14, 0.34, "sine", m, 44); if (paso === 4) soplo(at, 0.09, 0.14, 2600, 900, m); if (n) nota(hz(n - 12), at, dur, 0.026, "sawtooth", m); }
  return dur;
});
/** Cada toque de construcción: una cuerda del arpa; mientras más alto el castillo, más aguda. */
const ESCALA = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86, 88, 90, 93, 95, 98]; let golpecito = 0;
export function obra(h, v = 1) { if (!s.listo) return; const t = s.hora, k = Math.min(ESCALA.length - 2, Math.floor(h / 9)) + (golpecito++ % 2); nota(hz(ESCALA[k]), t, 0.24, 0.15 * v, "triangle"); nota(hz(ESCALA[k] + 12), t, 0.1, 0.05 * v, "sine"); soplo(t, 0.05, 0.13 * v, 1900, 800); }
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "piso") { up([74, 78, 81, 86], 0.045, 0.34, 0.12); soplo(t, 0.08, 0.16 * v, 1600, 600); }
  if (name === "vuelo") { nota(150, t, 0.4, 0.13 * v, "sawtooth", undefined, 420); soplo(t, 0.4, 0.12 * v, 400, 2600); }
  if (name === "abanica") { soplo(t, 0.13, 0.17 * v, 900, 2600); nota(210, t, 0.12, 0.08 * v, "triangle", undefined, 500); }
  if (name === "golpe") { soplo(t, 0.07, 0.55 * v, 3400, 500); nota(170, t, 0.18, 0.5 * v, "sine", undefined, 52); nota(720, t, 0.06, 0.13 * v, "square", undefined, 190); nota(300, t + 0.06, 0.34, 0.09 * v, "triangle", undefined, 1000); }
  if (name === "derrumbe" || name === "derrumbon") { const g = name === "derrumbon" ? 1.35 : 1; soplo(t, 0.09, 0.6 * v, 2600, 500); nota(130, t, 0.34, 0.55 * v, "sine", undefined, 40); for (let i = 0; i < 8 * g; i++) { nota(230 - i * 14 + (i % 3) * 40, t + 0.07 + i * 0.06, 0.07, 0.16 * v, "square", undefined, 90); soplo(t + 0.07 + i * 0.06, 0.05, 0.2 * v, 1500 - i * 90, 300); } if (g > 1) nota(70, t + 0.1, 0.7, 0.45 * v, "sine", undefined, 32); }
  if (name === "cae") { nota(120, t, 0.16, 0.24 * v, "sine", undefined, 55); soplo(t, 0.14, 0.2 * v, 900, 260); }
  if (name === "splash") { soplo(t, 0.5, 0.36 * v, 2200, 320); soplo(t + 0.1, 0.6, 0.18 * v, 1100, 240); nota(520, t, 0.3, 0.08 * v, "sine", undefined, 150); }
  if (name === "alarma") for (let i = 0; i < 4; i++) nota(i % 2 ? 1250 : 940, t + i * 0.08, 0.07, 0.12 * v, "square");
  if (name === "agarra") { up([83, 88, 95], 0.05, 0.3, 0.13, "sine"); nota(hz(100), t + 0.14, 0.4, 0.05 * v, "sine"); }
  if (name === "caedial") nota(1500, t, 0.8, 0.04 * v, "sine", undefined, 620);
  if (name === "dialsube") { soplo(t, 0.35, 0.3 * v, 500, 4200); up([62, 69, 74, 78, 81, 86, 90, 93], 0.04, 0.4, 0.13); nota(110, t, 0.3, 0.3 * v, "sine", undefined, 260); }
  if (name === "apunta") { nota(480, t, 1.3, 0.045 * v, "sawtooth", undefined, 1300); for (let i = 0; i < 8; i++) soplo(t + i * 0.16, 0.03, 0.09 * v, 7000, 3000); }
  if (name === "rayo") { soplo(t, 0.05, 0.75 * v, 9000, 2500); soplo(t + 0.03, 0.7, 0.42 * v, 1600, 90); nota(90, t, 0.6, 0.45 * v, "sine", undefined, 34); nota(1700, t, 0.1, 0.12 * v, "sawtooth", undefined, 160); }
  if (name === "marea") { soplo(t, 1.5, 0.3 * v, 260, 2400); up([62, 66, 69, 74, 78, 81], 0.08, 0.7, 0.11, "sawtooth"); }
  if (name === "ola") { soplo(t, 1.7, 0.42 * v, 300, 1900); soplo(t + 1.4, 1.2, 0.26 * v, 1700, 250); }
  if (name === "heso") { up([62, 66, 69, 74, 78, 81, 86, 90, 93, 98], 0.05, 0.8, 0.1); }
  if (name === "tic") nota(hz(v > 1 ? 88 : 83), t, 0.05, 0.13, "square");
  if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square");
  if (name === "ya") up([78, 81, 86, 90], 0.055, 0.36, 0.16, "square");
  if (name === "entra") up([74, 81], 0.08, 0.25, 0.14);
  if (name === "regresa") { nota(900, t, 0.3, 0.09, "sine", undefined, 260); soplo(t + 0.28, 0.1, 0.24, 500, 180); }
  if (name === "fin") { for (let i = 0; i < 3; i++) nota(880, t + i * 0.2, 0.16, 0.18, "square"); nota(1100, t + 0.6, 0.6, 0.16, "square"); }
  if (name === "campeon") up([74, 78, 81, 86, 90, 93, 98], 0.07, 0.6, 0.15);
  if (name === "gana") { up([62, 66, 69, 74, 0, 69, 74, 78, 81, 86, 90], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(90 + [0, 3, 8, 12][i % 4]), t + 1.1 + i * 0.06, 0.3, 0.05); }
}
