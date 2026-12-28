// «Davy Back: ¡al saqueo!»: una feria pirata (acordeón, tuba y pandero) que al final, cuando ya vale doble, se vuelve carrera con tambores. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en sol mayor, a dos tiempos (16 corcheas por renglón)
const TUNE = [79, 0, 83, 86, 0, 83, 79, 0, 81, 0, 84, 88, 0, 84, 81, 0, 86, 0, 90, 93, 91, 90, 86, 0, 83, 86, 83, 79, 0, 0, 74, 0, 79, 0, 83, 86, 0, 83, 79, 0, 88, 0, 91, 88, 84, 0, 81, 0, 86, 88, 86, 84, 83, 81, 78, 81, 79, 0, 83, 0, 79, 0, 0, 0, 88, 0, 88, 91, 0, 88, 83, 0, 84, 0, 84, 88, 0, 84, 79, 0, 81, 0, 81, 84, 0, 81, 78, 0, 86, 85, 86, 88, 86, 84, 83, 81];
const BASS = [43, 45, 50, 43, 43, 48, 50, 43, 40, 48, 45, 50], ACORDE = [[59, 62, 67], [60, 64, 69], [57, 62, 66], [59, 62, 67], [59, 62, 67], [60, 64, 67], [57, 60, 66], [59, 62, 67], [59, 64, 67], [60, 64, 67], [60, 64, 69], [57, 60, 66]];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada) | "feria" (la partida) | "doble" (los últimos 20 s) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.12; const m = s.musica, i = beat++, q = i % 96, compas = Math.floor(q / 8), paso = q % 8, doble = modo === "doble", calma = modo === "calma", dur = doble ? 0.118 : calma ? 0.178 : 0.146, n = TUNE[q], c = ACORDE[compas], otra = Math.floor(i / 96) % 2;
  if (paso === 0 || paso === 4) { const b = BASS[compas] + (paso ? 7 : 0) - (paso && BASS[compas] > 47 ? 12 : 0); nota(hz(b), at, dur * 1.5, 0.25, "triangle", m); nota(hz(b), at, dur * 1.1, 0.045, "sawtooth", m); } // la tuba
  if (paso === 2 || paso === 6) { c.forEach((x) => nota(hz(x + (otra ? 12 : 0)), at, dur * 0.8, 0.026, "sawtooth", m)); soplo(at, 0.045, 0.085, 7200, 4800, m); } // el acordeón y el pandero
  if (n && !(calma && paso % 2)) { nota(hz(n), at, dur * 1.35, 0.052, "square", m); nota(hz(n) * 1.006, at, dur * 1.35, 0.03, "sawtooth", m); nota(hz(n + 12), at, dur * 0.7, 0.026, "triangle", m); }
  if (!calma && (paso === 0 || paso === 4)) nota(92, at, 0.12, 0.34, "sine", m, 46);
  if (!calma && paso === 4) soplo(at, 0.09, 0.15, 2600, 900, m);
  if (doble) { nota(paso % 2 ? 150 : 118, at, 0.09, paso === 3 || paso === 6 ? 0.3 : 0.15, "sine", m, 62); if (n) nota(hz(n - 12), at, dur, 0.03, "sawtooth", m); }
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "agarra") { nota(hz(84), t, 0.07, 0.13 * v, "square"); nota(hz(91), t + 0.05, 0.16, 0.12 * v, "square"); }
  if (name === "agarracofre") { up([72, 79, 84, 88], 0.045, 0.2, 0.13, "square"); soplo(t, 0.08, 0.16 * v, 1800, 600); }
  if (name === "deja") { soplo(t, 0.07, 0.2 * v, 5200, 2600); up([79, 83, 86, 91], 0.055, 0.3, 0.14); for (let i = 0; i < 6; i++) nota(hz(98 + ((i * 5) % 12)), t + 0.05 + i * 0.035, 0.1, 0.045 * v, "sine"); }
  if (name === "dejamucho") { soplo(t, 0.12, 0.32 * v, 4800, 1200); up([67, 71, 74, 79, 83, 86, 91], 0.05, 0.42, 0.14); for (let i = 0; i < 14; i++) nota(hz(96 + ((i * 7) % 15)), t + 0.08 + i * 0.03, 0.12, 0.05 * v, "sine"); }
  if (name === "abanica") { soplo(t, 0.13, 0.17 * v, 900, 2600); nota(210, t, 0.12, 0.09 * v, "triangle", undefined, 520); }
  if (name === "golpe") { soplo(t, 0.07, 0.55 * v, 3400, 500); nota(170, t, 0.18, 0.5 * v, "sine", undefined, 52); nota(720, t, 0.06, 0.13 * v, "square", undefined, 190); nota(300, t + 0.06, 0.34, 0.09 * v, "triangle", undefined, 1000); }
  if (name === "cae") { nota(120, t, 0.16, 0.24 * v, "sine", undefined, 55); soplo(t, 0.14, 0.2 * v, 900, 260); }
  if (name === "splash") { soplo(t, 0.4, 0.42 * v, 3200, 420); soplo(t + 0.08, 0.5, 0.2 * v, 1400, 260); nota(420, t, 0.16, 0.09 * v, "sine", undefined, 130); }
  if (name === "alarma") for (let i = 0; i < 6; i++) nota(i % 2 ? 1250 : 940, t + i * 0.075, 0.07, 0.13 * v, "square");
  if (name === "robas") up([76, 79, 83, 88, 91], 0.05, 0.22, 0.14, "square");
  if (name === "roban") { up([76, 72, 68, 63], 0.095, 0.24, 0.16, "sawtooth"); soplo(t, 0.12, 0.2 * v, 1500, 400); }
  if (name === "robajeno") up([76, 83], 0.07, 0.16, 0.06);
  if (name === "noro") { nota(980, t, 0.85, 0.12 * v, "sine", undefined, 230); nota(1010, t + 0.05, 0.85, 0.08 * v, "triangle", undefined, 190); for (let i = 0; i < 7; i++) nota(620 - i * 55, t + i * 0.09, 0.1, 0.05 * v, "square"); }
  if (name === "rayo") { soplo(t, 0.16, 0.26 * v, 4200, 900); nota(1400, t, 0.6, 0.13 * v, "sine", undefined, 200); }
  if (name === "apunta") nota(520, t, 1.3, 0.05 * v, "sine", undefined, 1250);
  if (name === "galope") for (let i = 0; i < 12; i++) { nota(130, t + i * 0.105, 0.05, 0.2 * v, "triangle", undefined, 70); soplo(t + i * 0.105, 0.03, 0.1 * v, 1100, 400); }
  if (name === "relincha") { nota(620, t, 0.2, 0.1 * v, "sawtooth", undefined, 1080); nota(1050, t + 0.18, 0.5, 0.1 * v, "sawtooth", undefined, 480); }
  if (name === "paracaidas") nota(1500, t, 0.5, 0.025 * v, "sine", undefined, 760);
  if (name === "gigante") { up([55, 59, 62, 67, 71, 74, 79], 0.075, 0.7, 0.13, "sawtooth"); soplo(t, 0.7, 0.2 * v, 300, 2600); }
  if (name === "pistola") { soplo(t, 0.09, 0.7, 6400, 1500); soplo(t + 0.03, 0.55, 0.3, 1200, 120); nota(190, t, 0.22, 0.45, "square", undefined, 48); }
  if (name === "risa") for (let i = 0; i < 5; i++) { nota(330 - (i % 2) * 40, t + i * 0.17, 0.12, 0.13, "sawtooth", undefined, 255); nota(660 - (i % 2) * 80, t + i * 0.17, 0.1, 0.06, "square", undefined, 520); }
  if (name === "tic") nota(hz(v > 1 ? 88 : 83), t, 0.05, 0.13, "square");
  if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square");
  if (name === "ya") up([79, 86, 91], 0.06, 0.34, 0.16, "square");
  if (name === "entra") up([74, 81], 0.08, 0.25, 0.14);
  if (name === "regresa") { nota(900, t, 0.3, 0.09, "sine", undefined, 260); soplo(t + 0.28, 0.1, 0.24, 500, 180); }
  if (name === "fin") { for (let i = 0; i < 3; i++) nota(880, t + i * 0.2, 0.16, 0.2, "square"); nota(1100, t + 0.6, 0.6, 0.18, "square"); soplo(t + 0.6, 0.5, 0.2, 4000, 900); }
  if (name === "gana") { up([67, 71, 74, 79, 0, 74, 79, 83, 86, 91, 95], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(95 + [0, 4, 7, 12][i % 4]), t + 1.1 + i * 0.06, 0.3, 0.05); }
}
