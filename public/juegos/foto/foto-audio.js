// «La foto de SE BUSCA»: una persecución de pueblo con contrabajo, clarinete y platillos; en la última foto, más rápida y con tambores. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en re menor (16 corcheas por renglón)
const TUNE = [74, 0, 77, 76, 74, 0, 69, 0, 74, 77, 81, 0, 79, 77, 76, 0, 72, 0, 76, 74, 72, 0, 67, 0, 72, 76, 79, 0, 77, 76, 74, 0, 70, 0, 74, 77, 82, 0, 81, 79, 77, 0, 74, 0, 79, 77, 76, 74, 73, 0, 76, 79, 81, 79, 76, 73, 74, 0, 0, 86, 0, 81, 74, 0];
const BASS = [38, 45, 38, 41, 36, 43, 36, 40, 34, 41, 43, 34, 45, 40, 38, 33], ACORDE = [[62, 65, 69], [60, 64, 67], [58, 62, 65], [57, 61, 64]];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada) | "plaza" (la partida) | "doble" (la última foto y el desempate) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.12; const m = s.musica, q = beat++ % 64, paso = q % 8, renglon = Math.floor(q / 16), doble = modo === "doble", calma = modo === "calma", base = doble ? 0.112 : calma ? 0.17 : 0.136, dur = base * (paso % 2 ? 0.82 : 1.18), n = TUNE[q], c = ACORDE[renglon]; // con swing
  if (paso % 2 === 0) { const b = BASS[(renglon * 4 + Math.floor((q % 16) / 4)) % 16] + (paso % 4 ? 7 : 0); nota(hz(b), at, base * 1.7, 0.27, "triangle", m); nota(hz(b), at, 0.05, 0.05, "square", m); }
  if (paso === 2 || paso === 6) { c.forEach((x) => nota(hz(x), at, base * 0.7, 0.03, "triangle", m)); if (!calma) soplo(at, 0.05, 0.1, 6800, 3600, m); }
  if (!calma) soplo(at, 0.03, paso % 2 ? 0.05 : 0.03, 9500, 7500, m);
  if (n && !(calma && paso % 2)) { nota(hz(n), at, dur * 1.3, 0.05, "square", m); nota(hz(n), at, dur * 1.3, 0.06, "sine", m); }
  if (doble) { if (paso === 0 || paso === 3 || paso === 6) nota(110, at, 0.11, 0.32, "sine", m, 48); if (n) nota(hz(n - 12), at, dur, 0.028, "sawtooth", m); }
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "abanica") { soplo(t, 0.12, 0.16 * v, 700, 2300); nota(230, t, 0.1, 0.07 * v, "triangle", undefined, 420); }
  if (name === "golpe") { soplo(t, 0.07, 0.5 * v, 3000, 500); nota(165, t, 0.18, 0.5 * v, "sine", undefined, 52); nota(640, t, 0.06, 0.12 * v, "square", undefined, 190); nota(300, t + 0.06, 0.32, 0.08 * v, "triangle", undefined, 950); }
  if (name === "rebota") { nota(520, t, 0.09, 0.14 * v, "triangle", undefined, 760); nota(780, t + 0.05, 0.1, 0.09 * v, "sine", undefined, 540); }
  if (name === "cae") { nota(120, t, 0.16, 0.24 * v, "sine", undefined, 55); soplo(t, 0.14, 0.2 * v, 900, 260); }
  if (name === "brinca") { nota(330, t, 0.24, 0.13 * v, "square", undefined, 900); soplo(t, 0.2, 0.12 * v, 700, 2400); }
  if (name === "planta") { nota(140, t, 0.13, 0.26 * v, "sine", undefined, 60); up([81, 88], 0.05, 0.16, 0.1, "square"); }
  if (name === "fuego") { up([86, 93], 0.07, 0.16, 0.18, "square"); soplo(t, 0.1, 0.22 * v, 4200, 1400); nota(900, t + 0.12, 1.6, 0.05 * v, "sine", undefined, 3600); for (let i = 0; i < 14; i++) nota(1500, t + 0.16 + i * 0.11, 0.03, 0.05 * v, "square"); } // el flash cargando
  if (name === "clic") { soplo(t, 0.03, 0.6 * v, 8000, 3000); nota(1900, t, 0.025, 0.22 * v, "square"); soplo(t + 0.07, 0.03, 0.4 * v, 6000, 2200); nota(1300, t + 0.075, 0.03, 0.16 * v, "square"); soplo(t, 0.5, 0.36 * v, 2400, 160); nota(90, t, 0.3, 0.42 * v, "sine", undefined, 40); }
  if (name === "clicmudo") { nota(1500, t, 0.03, 0.2 * v, "square"); nota(1000, t + 0.08, 0.03, 0.16 * v, "square"); }
  if (name === "p1") up([74, 77], 0.06, 0.18, 0.12);
  if (name === "p2") up([74, 77, 81], 0.06, 0.22, 0.13);
  if (name === "p5") { up([74, 78, 81, 86, 90], 0.055, 0.4, 0.15, "square"); for (let i = 0; i < 8; i++) nota(hz(98 + ((i * 5) % 12)), t + 0.18 + i * 0.035, 0.12, 0.05 * v, "sine"); }
  if (name === "p0") { nota(300, t, 0.2, 0.12 * v, "sawtooth", undefined, 220); nota(230, t + 0.2, 0.34, 0.12 * v, "sawtooth", undefined, 150); }
  if (name === "cartel") { soplo(t, 0.16, 0.24 * v, 900, 3200); nota(105, t + 0.14, 0.16, 0.36 * v, "sine", undefined, 50); }
  if (name === "doble") { up([62, 65, 69, 74, 77, 81], 0.075, 0.6, 0.13, "sawtooth"); soplo(t, 0.6, 0.2 * v, 300, 2600); }
  if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square");
  if (name === "ya") up([81, 86, 93], 0.06, 0.32, 0.16, "square");
  if (name === "entra") up([74, 81], 0.08, 0.25, 0.14);
  if (name === "regresa") { nota(900, t, 0.3, 0.09, "sine", undefined, 260); soplo(t + 0.28, 0.1, 0.24, 500, 180); }
  if (name === "fin") { for (let i = 0; i < 3; i++) nota(hz(81), t + i * 0.18, 0.14, 0.18, "square"); nota(hz(86), t + 0.54, 0.6, 0.18, "square"); soplo(t + 0.54, 0.5, 0.2, 4000, 900); }
  if (name === "gana") { up([62, 66, 69, 74, 0, 69, 74, 78, 81, 86, 90], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(93 + [0, 4, 7, 12][i % 4]), t + 1.1 + i * 0.06, 0.3, 0.05); }
}
