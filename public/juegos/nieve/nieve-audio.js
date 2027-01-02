// «Guerra de nieve en Drum»: una marcha de invierno con cascabeles, tuba y flautín; más rápida al final del turno. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en sol menor (16 corcheas por renglón)
const TUNE = [79, 0, 79, 82, 81, 79, 78, 0, 79, 0, 74, 0, 70, 72, 74, 0, 75, 0, 75, 79, 77, 75, 74, 0, 72, 0, 74, 75, 74, 0, 0, 0, 79, 0, 79, 82, 81, 79, 84, 0, 82, 0, 79, 0, 87, 86, 84, 82, 81, 0, 84, 81, 78, 0, 81, 78, 79, 0, 86, 0, 79, 0, 0, 0];
const BASS = [43, 38, 43, 46, 48, 43, 38, 42, 43, 38, 39, 43, 38, 42, 43, 38], ACORDE = [[67, 70, 74], [63, 67, 72], [67, 70, 75], [66, 69, 72]];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada) | "guerra" (el turno) | "prisa" (los últimos segundos) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.12; const m = s.musica, q = beat++ % 64, paso = q % 8, renglon = Math.floor(q / 16), prisa = modo === "prisa", calma = modo === "calma", dur = prisa ? 0.112 : calma ? 0.176 : 0.138, n = TUNE[q], c = ACORDE[renglon];
  soplo(at, 0.035, paso % 4 === 0 ? 0.13 : 0.06, 11000, 8600, m); if (paso % 2 === 0) nota(hz(108 + (paso % 4 ? 3 : 0)), at, 0.07, 0.012, "sine", m); // cascabeles
  if (paso % 4 === 0) { const b = BASS[(renglon * 4 + Math.floor((q % 16) / 4)) % 16]; nota(hz(b), at, dur * 1.9, 0.3, "triangle", m); nota(hz(b), at, dur * 1.4, 0.05, "sawtooth", m); }
  if (paso % 4 === 2) { c.forEach((x) => nota(hz(x), at, dur * 0.8, 0.034, "triangle", m)); if (!calma) soplo(at, 0.06, 0.13, 3600, 1500, m); }
  if (n) { nota(hz(n + (calma ? 0 : 12)), at, dur * 1.25, calma ? 0.07 : 0.05, "sine", m); nota(hz(n), at, dur * 1.2, 0.042, "square", m); }
  if (prisa) { if (paso === 0 || paso === 3 || paso === 6) nota(120, at, 0.1, 0.34, "sine", m, 50); if (n) nota(hz(n - 12), at, dur, 0.03, "sawtooth", m); }
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "hace") { for (let i = 0; i < 4; i++) soplo(t + i * 0.12, 0.09, 0.17 * v, 900 + i * 260, 2100 + i * 380); } // apretando la nieve
  if (name === "lista") { up([88, 95], 0.05, 0.16, 0.15, "square"); nota(hz(100), t + 0.1, 0.25, 0.06 * v, "sine"); }
  if (name === "tira") { soplo(t, 0.17, 0.3 * v, 500, 3000); nota(260, t, 0.13, 0.1 * v, "triangle", undefined, 620); }
  if (name === "pum") { soplo(t, 0.13, 0.52 * v, 3400, 420); nota(190, t, 0.13, 0.34 * v, "sine", undefined, 62); }
  if (name === "choca") { soplo(t, 0.16, 0.6 * v, 5200, 700); nota(300, t, 0.12, 0.26 * v, "square", undefined, 90); up([91, 96, 103], 0.03, 0.22, 0.09, "sine"); }
  if (name === "sol") { nota(620, t, 0.07, 0.2 * v, "square", undefined, 250); nota(240, t + 0.05, 0.3, 0.1 * v, "triangle", undefined, 700); soplo(t, 0.12, 0.4 * v, 2600, 420); }
  if (name === "hielo") { [84, 88, 91, 95, 98, 103, 107].forEach((n, i) => nota(hz(n), t + i * 0.028, 0.42 - i * 0.02, 0.1 * v, "sine")); soplo(t, 0.28, 0.26 * v, 8000, 2600); nota(2100, t + 0.2, 0.03, 0.16 * v, "square"); nota(1500, t + 0.25, 0.03, 0.12 * v, "square"); }
  if (name === "carga") { soplo(t, 0.16, 0.24 * v, 1200, 3600); nota(150, t, 0.16, 0.24 * v, "sine", undefined, 250); up([84, 91], 0.07, 0.2, 0.1, "sine"); } // lo levanta
  if (name === "baja") { nota(170, t, 0.16, 0.34 * v, "sine", undefined, 60); soplo(t, 0.14, 0.34 * v, 2200, 500); }
  if (name === "escudo") { [96, 103, 91].forEach((n, i) => nota(hz(n), t + i * 0.03, 0.3, 0.12 * v, "sine")); nota(1700, t, 0.04, 0.2 * v, "square"); soplo(t, 0.12, 0.4 * v, 5200, 900); }
  if (name === "rompe") { for (let i = 0; i < 9; i++) nota(1400 + ((i * 577) % 1900), t + i * 0.022, 0.08, 0.07 * v, "square"); soplo(t, 0.24, 0.34 * v, 7000, 1600); }
  if (name === "wapol") { up([55, 55, 55, 51, 58, 55], 0.13, 0.32, 0.17, "sawtooth"); up([67, 67, 67, 63, 70, 67], 0.13, 0.3, 0.07, "square"); nota(75, t, 0.5, 0.4 * v, "sine", undefined, 40); } // la fanfarria del rey
  if (name === "trota") { for (let i = 0; i < 8; i++) { nota(115, t + i * 0.17, 0.1, 0.2 * v, "sine", undefined, 55); soplo(t + i * 0.17, 0.06, 0.12 * v, 1600, 500); } }
  if (name === "isla") { soplo(t, 2.2, 0.16 * v, 300, 900); up([67, 74, 79, 82, 86, 91], 0.13, 0.9, 0.09, "sine"); }
  if (name === "kureha") up([79, 82, 86, 82, 91], 0.07, 0.24, 0.12);
  if (name === "corte") { soplo(t, 0.26, 0.3 * v, 700, 5200); }
  if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square");
  if (name === "ya") up([79, 86, 91], 0.06, 0.32, 0.16, "square");
  if (name === "tic") nota(hz(86), t, 0.05, 0.1 * v, "square");
  if (name === "bien") up([74, 79, 82, 86, 91], 0.06, 0.36, 0.14, "square");
  if (name === "todos") { up([67, 70, 74, 79, 82, 86], 0.075, 0.5, 0.15, "sawtooth"); soplo(t, 0.5, 0.2 * v, 400, 3200); }
  if (name === "nada") { nota(300, t, 0.2, 0.12 * v, "sawtooth", undefined, 220); nota(230, t + 0.2, 0.36, 0.12 * v, "sawtooth", undefined, 150); }
  if (name === "entra") up([74, 81], 0.08, 0.25, 0.14);
  if (name === "fin") { for (let i = 0; i < 3; i++) nota(hz(79), t + i * 0.18, 0.14, 0.18, "square"); nota(hz(86), t + 0.54, 0.6, 0.18, "square"); soplo(t + 0.54, 0.5, 0.2, 4000, 900); }
  if (name === "gana") { up([62, 67, 70, 74, 0, 70, 74, 79, 82, 86, 91], 0.11, 0.7, 0.16); for (let i = 0; i < 26; i++) nota(hz(91 + [0, 3, 7, 12][i % 4]), t + 1.1 + i * 0.07, 0.3, 0.045); }
}
