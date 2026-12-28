// «El tesoro de Thriller Bark»: música de puntitas (contrabajo pellizcado, clavecín y campanitas de caja de música), los ronquidos de Moria,
// el oro y el susto. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en re menor, a escondidas
const TUNE = [62, 0, 65, 0, 69, 0, 68, 0, 65, 0, 62, 0, 61, 0, 0, 0, 62, 0, 65, 0, 70, 0, 69, 0, 65, 67, 65, 0, 64, 0, 0, 0, 62, 0, 65, 0, 69, 0, 74, 0, 73, 0, 70, 0, 69, 0, 0, 0, 67, 0, 65, 0, 64, 0, 61, 0, 62, 0, 0, 57, 62, 0, 0, 0];
const BASS = [38, 0, 45, 0, 38, 0, 44, 0, 38, 0, 45, 0, 37, 0, 45, 0, 38, 0, 45, 0, 34, 0, 41, 0, 33, 0, 40, 0, 33, 0, 37, 0], ACORDE = [[62, 65, 69], [61, 64, 67], [62, 65, 70], [61, 64, 69]];
let beat = 0, dur = 0.19, tenso = 0, modo = "adentro";
/** Entre más adentro, más rápido y con más nervio (0–1). `modo`: "adentro" | "afuera" | "nada" (silencio antes del susto) | "susto". */
export const tension = (k) => ((tenso = Math.min(1, Math.max(0, k))), (dur = 0.19 - tenso * 0.05)), ponte = (m) => (modo = m);
s.melodia((at) => {
  const i = beat++, m = s.musica, q = i % 64; if (modo === "nada") return 0.12;
  if (modo === "susto") { const n = [38, 38, 41, 38, 44, 38, 43, 41][i % 8]; nota(hz(n), at, 0.13, 0.2, "sawtooth", m); nota(hz(n + 24), at, 0.09, 0.05, "square", m); if (i % 4 === 0) nota(80, at, 0.16, 0.4, "sine", m, 38); if (i % 4 === 2) soplo(at, 0.09, 0.2, 1600, 900, m); return 0.125; }
  const b = BASS[q % 32], n = TUNE[q], vuelta = Math.floor(i / 64) % 2, fuera = modo === "afuera";
  if (b) { nota(hz(b), at, 0.2, 0.26, "triangle", m); nota(hz(b + 12), at, 0.07, 0.05, "square", m); }
  if (q % 4 === 2) ACORDE[Math.floor(q / 16)].forEach((c, k) => nota(hz(c), at + k * 0.008, 0.1, 0.028, "sawtooth", m)); // clavecín
  if (n) { nota(hz(n + (vuelta ? 12 : 0)), at, dur * 1.5, 0.075, "triangle", m); if (fuera || vuelta) { nota(hz(n + 24), at, 0.5, 0.03, "sine", m); nota(hz(n + 24) * 2.76, at, 0.09, 0.008, "sine", m); } }
  if (q % 8 === 4) soplo(at, 0.035, 0.05 + tenso * 0.05, 5200, 3400, m); if (tenso > 0.35 && q % 8 === 0) nota(62, at, 0.13, 0.22 + tenso * 0.2, "sine", m, 40);
  if (tenso > 0.6 && q % 2) soplo(at, 0.03, 0.045, 6800, 5200, m);
  return dur;
});
const ESCALA = [0, 2, 4, 7, 9, 12, 14, 16];
export function efecto(name, v = 0) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "ronca") { soplo(t, 0.95, 0.11, 150, 330); nota(58, t, 0.9, 0.09, "sawtooth", undefined, 82); for (let i = 0; i < 9; i++) nota(70 + i * 2, t + i * 0.09, 0.07, 0.05, "square"); soplo(t + 1.25, 0.8, 0.07, 1500, 420); nota(720, t + 1.25, 0.6, 0.022, "sine", undefined, 380); }
  if (name === "murmura") for (let i = 0; i < 7; i++) nota(96 + ((i * 37) % 44), t + i * 0.13 + ((i * 5) % 3) * 0.03, 0.12, 0.13, "sawtooth", undefined, 84 + ((i * 23) % 40));
  if (name === "sombra") { nota(110, t, 1.1, 0.1, "sawtooth", undefined, 220); nota(116, t, 1.1, 0.08, "sawtooth", undefined, 233); soplo(t, 1, 0.1, 260, 1800); }
  if (name === "ojo") { nota(hz(86), t, 0.5, 0.12, "sine", undefined, hz(87)); nota(hz(74), t, 0.16, 0.16, "square"); nota(hz(80), t + 0.13, 0.5, 0.16, "square"); }
  if (name === "pop") { nota(700, t, 0.05, 0.16, "sine", undefined, 1700); soplo(t, 0.04, 0.1, 3000, 5000); }
  if (name === "paso") { soplo(t, 0.05, 0.05, 420, 240); nota(150, t, 0.05, 0.035, "sine", undefined, 90); }
  if (name === "vela") { soplo(t, 0.28, 0.12, 500, 2600); nota(hz(81), t + 0.05, 0.3, 0.035, "sine", undefined, hz(88)); }
  if (name === "moneda") { const n = 83 + ESCALA[v % 8]; nota(hz(n), t, 0.26, 0.055, "sine"); nota(hz(n) * 2.4, t, 0.09, 0.022, "sine"); }
  if (name === "montana") for (let i = 0; i < 14; i++) nota(hz(84 + ESCALA[(i * 3) % 8]), t + i * 0.045, 0.22, 0.045, "sine");
  if (name === "elige") { nota(hz(72 + v * 5), t, 0.1, 0.15, "square"); nota(hz(79 + v * 5), t + 0.07, 0.16, 0.13, "square"); }
  if (name === "ya") nota(hz(91), t, 0.12, 0.05, "sine");
  if (name === "tic") nota(hz(v < 1 ? 88 : 81), t, 0.05, 0.12, "square");
  if (name === "redoble") for (let i = 0; i < 14; i++) soplo(t + i * 0.045, 0.045, 0.05 + i * 0.009, 1700, 1000);
  if (name === "destapa") { up([67, 74, 79], 0.02, 0.35, 0.13, "square"); soplo(t, 0.2, 0.2, 900, 3600); }
  if (name === "corre") { for (let i = 0; i < 9; i++) soplo(t + i * 0.085, 0.05, 0.09, 520, 260); nota(500, t, 0.35, 0.06, "triangle", undefined, 1150); }
  if (name === "salvo") { up([74, 78, 81, 86], 0.07, 0.34, 0.14); }
  if (name === "crac") { soplo(t, 0.05, 0.3, 2600, 900); nota(210, t, 0.07, 0.18, "square", undefined, 90); }
  if (name === "grito") { nota(98, t, 1.5, 0.34, "sawtooth", undefined, 52); nota(147, t, 1.4, 0.24, "sawtooth", undefined, 73); nota(104, t + 0.02, 1.4, 0.24, "square", undefined, 50); soplo(t, 1.3, 0.5, 700, 180); nota(70, t, 0.8, 0.6, "sine", undefined, 30); [74, 77, 80, 83].forEach((n) => nota(hz(n), t, 0.8, 0.07, "sawtooth")); }
  if (name === "fantasma") { nota(480 + v * 60, t, 0.75, 0.08, "sine", undefined, 860 + v * 60); nota(500 + v * 60, t + 0.1, 0.7, 0.05, "sine", undefined, 640); soplo(t, 0.6, 0.06, 900, 2200); }
  if (name === "horo") for (let i = 0; i < 6; i++) nota(hz(i % 2 ? 79 : 84), t + i * 0.13, 0.12, 0.11, "triangle", undefined, hz(i % 2 ? 76 : 81));
  if (name === "llora") { nota(740, t, 0.4, 0.07, "triangle", undefined, 560); nota(780, t + 0.48, 0.6, 0.07, "triangle", undefined, 480); }
  if (name === "pierde") up([67, 65, 64, 61], 0.13, 0.36, 0.14, "square");
  if (name === "puerta") { nota(74, t, 0.9, 0.16, "sawtooth", undefined, 48); soplo(t, 0.8, 0.1, 240, 120); soplo(t + 0.8, 0.12, 0.35, 220, 90); }
  if (name === "campana") { for (const [k, w] of [[1, 0.2], [2.01, 0.1], [2.76, 0.07], [5.4, 0.03]]) nota(147 * k, t, 2.4 / k ** 0.4, w, "sine"); }
  if (name === "salta") { nota(320, t, 0.12, 0.11, "triangle", undefined, 690); soplo(t, 0.06, 0.05, 900, 2400); }
  if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square");
  if (name === "entra") up([74, 81], 0.08, 0.25, 0.14);
  if (name === "gana") { up([62, 66, 69, 74, 0, 69, 74, 78, 81, 86, 90], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(96 + ESCALA[(i * 3) % 8]), t + 1.1 + i * 0.06, 0.3, 0.05); }
}
