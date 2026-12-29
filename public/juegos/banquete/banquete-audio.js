// «La mesa de Luffy»: una tarantela de taberna (acordeón, contrabajo y palmas) que se va apurando; con la carne del Rey Marino entran los tambores. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en sol mayor, a 6/8 (12 corcheas por renglón)
const TUNE = [74, 0, 71, 74, 0, 79, 78, 0, 76, 74, 0, 0, 72, 0, 76, 79, 0, 76, 74, 71, 0, 67, 0, 0, 74, 0, 71, 74, 0, 79, 81, 0, 79, 78, 0, 76, 74, 76, 78, 79, 0, 74, 79, 0, 0, 0, 0, 0, 83, 0, 81, 79, 0, 78, 76, 0, 78, 79, 0, 0, 81, 0, 79, 78, 0, 76, 74, 0, 76, 78, 0, 0, 76, 78, 79, 81, 0, 76, 78, 0, 74, 71, 0, 0, 72, 74, 76, 74, 0, 78, 79, 0, 0, 0, 0, 0];
const ACORDE = [[43, 59, 62, 67], [43, 59, 62, 67], [48, 60, 64, 67], [43, 59, 62, 67], [43, 59, 62, 67], [50, 57, 62, 66], [50, 57, 60, 66], [43, 59, 62, 67], [40, 59, 64, 67], [48, 60, 64, 67], [50, 57, 62, 66], [47, 59, 62, 66], [48, 60, 64, 67], [47, 59, 62, 66], [50, 57, 60, 66], [43, 59, 62, 67]];
let beat = 0, modo = "calma", prisa = 0;
/** "calma" (esperando, entrada) | "mesa" (la partida) | "rey" (los últimos 12 s) | "nada". */
export const ponte = (m) => (modo = m);
/** 0–1: conforme se acaba el tiempo, más rápido. */
export const apura = (k) => (prisa = k);
const acordeon = (n, at, len, vol, m) => { nota(hz(n), at, len, vol, "sawtooth", m); nota(hz(n) * 1.006, at, len, vol * 0.7, "square", m); };
s.melodia((at) => {
  if (modo === "nada") return 0.12; const m = s.musica, i = beat++, q = i % 96, c = ACORDE[Math.floor(q / 6)], paso = q % 6, n = TUNE[q], calma = modo === "calma", rey = modo === "rey", dur = calma ? 0.178 : rey ? 0.118 : 0.152 - prisa * 0.024;
  if (paso === 0) { nota(hz(c[0]), at, dur * 2.6, 0.24, "triangle", m); nota(hz(c[0] - 12), at, dur * 2, 0.12, "sine", m); } if (paso === 3) nota(hz(c[0] + (Math.floor(q / 6) % 2 ? 7 : 5) - 5 + 7), at, dur * 1.8, 0.13, "triangle", m); // el contrabajo
  if (paso === 2 || paso === 3 || paso === 5) for (const k of [1, 2, 3]) nota(hz(c[k]), at, dur * 0.75, calma ? 0.018 : 0.026, "square", m); // el acompañamiento
  if (n) acordeon(n, at, dur * (TUNE[(q + 1) % 96] ? 0.95 : 1.8), calma ? 0.026 : 0.034, m);
  if (!calma) { if (paso === 0) nota(105, at, 0.11, 0.3, "sine", m, 48); if (paso === 3) { soplo(at, 0.045, 0.16, 1900, 1100, m); soplo(at + 0.012, 0.05, 0.13, 2300, 1200, m); } if (paso % 3) soplo(at, 0.022, 0.04, 8800, 6500, m); }
  if (rey) { if (paso % 3 === 0) nota(82, at, 0.16, 0.36, "sine", m, 38); if (n) nota(hz(n + 12), at, dur * 1.1, 0.016, "square", m); if (paso === 5) soplo(at, 0.05, 0.12, 1500, 900, m); }
  return dur;
});
let mordida = 0;
/** Cada bocado: un «ñam» que va subiendo mientras no paras. */
export function muerde(v = 1, racha = 0) { if (!s.listo) return; const t = s.hora, k = mordida++ % 3, f = 1 + Math.min(12, racha) * 0.018; soplo(t, 0.05, 0.3 * v, 2600 + k * 500, 900); nota((250 + k * 26) * f, t, 0.075, 0.2 * v, "triangle", undefined, 150 * f); nota((520 + k * 40) * f, t + 0.045, 0.05, 0.07 * v, "sine", undefined, 300 * f); }
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "estira") { nota(190, t, 0.32, 0.13 * v, "sawtooth", undefined, 760); nota(380, t, 0.3, 0.08 * v, "sine", undefined, 1500); }
  if (name === "agarra") { soplo(t, 0.05, 0.28 * v, 1800, 700); nota(420, t, 0.08, 0.12 * v, "square", undefined, 210); }
  if (name === "traga") { nota(330, t, 0.1, 0.2 * v, "sine", undefined, 130); nota(210, t + 0.09, 0.13, 0.22 * v, "sine", undefined, 520); up([0, 79, 83, 86], 0.05, 0.2, 0.09); }
  if (name === "tragacarne") { nota(330, t, 0.1, 0.24 * v, "sine", undefined, 130); up([0, 74, 79, 83, 86, 91], 0.055, 0.34, 0.14); }
  if (name === "alarma") for (let i = 0; i < 2; i++) nota(i ? 1240 : 930, t + i * 0.075, 0.075, 0.17 * v, "square");
  if (name === "roban") { nota(520, t, 0.16, 0.16 * v, "sawtooth", undefined, 200); nota(260, t + 0.12, 0.22, 0.14 * v, "sawtooth", undefined, 110); }
  if (name === "pincha") { nota(2600, t, 0.35, 0.16 * v, "triangle"); nota(3900, t, 0.24, 0.08 * v, "sine"); soplo(t, 0.05, 0.4 * v, 5200, 2200); nota(150, t, 0.1, 0.35 * v, "sine", undefined, 60); nota(700, t + 0.1, 0.24, 0.1 * v, "sawtooth", undefined, 1250); }
  if (name === "toma") { nota(900, t, 0.06, 0.12 * v, "sine"); nota(1350, t + 0.05, 0.09, 0.12 * v, "sine"); soplo(t + 0.05, 0.12, 0.12 * v, 4200, 6400); }
  if (name === "chorro") soplo(t, 0.3, 0.2 * v, 1500, 3400);
  if (name === "lumbre") { soplo(t, 0.95, 0.5 * v, 380, 1900); soplo(t + 0.1, 1.5, 0.24 * v, 900, 300); nota(120, t, 0.8, 0.26 * v, "sawtooth", undefined, 330); nota(880, t, 0.5, 0.09 * v, "sawtooth", undefined, 1500); }
  if (name === "sirve") { for (let i = 0; i < 4; i++) nota(hz(88 + [0, 5, 3, 7][i]), t + i * 0.035, 0.09, 0.045 * v, "sine"); soplo(t, 0.05, 0.1 * v, 3200, 1500); }
  if (name === "carne") { up([67, 71, 74, 79], 0.05, 0.4, 0.13, "square"); nota(98, t, 0.24, 0.3 * v, "sine", undefined, 46); }
  if (name === "viene") nota(1300, t, 0.9, 0.05 * v, "sine", undefined, 520);
  if (name === "vacio") nota(170, t, 0.09, 0.12 * v, "square", undefined, 110);
  if (name === "nada") { nota(420, t, 0.13, 0.12 * v, "sawtooth", undefined, 330); nota(310, t + 0.13, 0.24, 0.12 * v, "sawtooth", undefined, 210); }
  if (name === "sanji") { nota(98, t, 1.1, 0.2 * v, "sawtooth", undefined, 220); for (let i = 0; i < 6; i++) nota(i % 2 ? 620 : 590, t + i * 0.17, 0.12, 0.07 * v, "square"); }
  if (name === "ojo") { nota(1500, t, 0.5, 0.12 * v, "sawtooth", undefined, 760); nota(110, t, 0.5, 0.36 * v, "sine", undefined, 55); }
  if (name === "patada") { soplo(t, 0.09, 0.7 * v, 3000, 380); nota(160, t, 0.24, 0.55 * v, "sine", undefined, 44); nota(620, t, 0.08, 0.16 * v, "square", undefined, 150); }
  if (name === "rey") { up([55, 62, 67, 71, 74, 79, 83, 86], 0.07, 0.75, 0.13, "sawtooth"); nota(65, t, 0.8, 0.5 * v, "sine", undefined, 34); soplo(t, 0.6, 0.3 * v, 300, 2600); }
  if (name === "cae") { nota(74, t, 0.5, 0.6 * v, "sine", undefined, 32); soplo(t, 0.2, 0.45 * v, 1200, 240); }
  if (name === "hueso") up([79, 83, 86, 91, 95], 0.05, 0.4, 0.13);
  if (name === "eructo") { const d = 0.42 + 0.5 * v; for (let i = 0; i < 9; i++) { const q = i / 9; nota(88 - q * 22 + (i % 2) * 15, t + q * d, d / 7, 0.24, "sawtooth", undefined, 62 - q * 14 + (i % 2) * 12); soplo(t + q * d, d / 8, 0.16, 300 + (i % 2) * 180, 160); } }
  if (name === "campana") { nota(1568, t, 1.1, 0.13 * v, "sine"); nota(2349, t, 0.7, 0.06 * v, "sine"); }
  if (name === "tic") nota(hz(v > 1 ? 91 : 86), t, 0.05, 0.14, "square");
  if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square");
  if (name === "ya") up([74, 79, 83, 86], 0.055, 0.36, 0.16, "square");
  if (name === "entra") up([74, 79], 0.08, 0.25, 0.14);
  if (name === "regresa") { nota(900, t, 0.3, 0.09, "sine", undefined, 260); soplo(t + 0.28, 0.1, 0.24, 500, 180); }
  if (name === "fin") { for (let i = 0; i < 3; i++) nota(1568, t + i * 0.16, 0.4, 0.16, "sine"); nota(2093, t + 0.48, 0.9, 0.13, "sine"); }
  if (name === "gana") { up([67, 71, 74, 79, 0, 74, 79, 83, 86, 91], 0.11, 0.7, 0.16); for (let i = 0; i < 16; i++) nota(hz(91 + [0, 4, 7, 12][i % 4]), t + 1.1 + i * 0.06, 0.3, 0.045); }
}
