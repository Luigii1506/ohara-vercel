// «Póker en el Gran Tesoro»: un swing de casino (contrabajo caminando, escobillas, piano y una trompeta con sordina) que se pone tenso cuando alguien va con todo. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Vuelta propia en re menor: [bajo de la barra (4 pasos), acorde]
const VUELTA = [[[38, 41, 45, 47], [57, 60, 65, 69]], [[43, 47, 50, 53], [59, 62, 65, 69]], [[36, 40, 43, 45], [55, 59, 64, 67]], [[41, 45, 48, 47], [57, 60, 64, 69]], [[46, 50, 53, 55], [58, 62, 65, 69]], [[40, 43, 46, 48], [55, 58, 62, 67]], [[45, 49, 52, 55], [55, 61, 64, 70]], [[38, 45, 43, 40], [57, 60, 64, 69]]];
// Dos corcheas por tiempo (swing), ocho por barra
const TROMPETA = [0, 0, 69, 72, 74, 0, 72, 69, 0, 71, 0, 74, 77, 0, 0, 0, 76, 0, 74, 72, 0, 67, 0, 0, 0, 69, 72, 76, 0, 0, 0, 0, 0, 0, 77, 0, 74, 70, 0, 0, 67, 70, 0, 74, 0, 0, 72, 0, 73, 0, 76, 0, 79, 0, 76, 73, 74, 0, 0, 0, 0, 0, 0, 0];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada) | "mesa" (la partida) | "todo" (las cartas ya están boca arriba) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.12; const m = s.musica, i = beat++, q = i % 64, barra = Math.floor(q / 8), c = VUELTA[barra], paso = q % 8, fuerte = paso % 2 === 0, tiempo = paso >> 1;
  if (modo === "todo") { if (i % 2 === 0) { nota(hz(38), at, 0.24, 0.3, "triangle", m); nota(58, at, 0.16, 0.34, "sine", m, 36); } soplo(at, 0.03, 0.05, 8000, 6000, m); if (i % 16 === 0) for (const n of [57, 60, 63, 66]) nota(hz(n), at, 2.2, 0.018, "sawtooth", m); if (i % 16 === 8) for (const n of [58, 61, 64, 67]) nota(hz(n), at, 2.2, 0.018, "sawtooth", m); return 0.17; }
  const calma = modo === "calma", largo = calma ? 0.5 : 0.46, dur = fuerte ? largo * 0.63 : largo * 0.37; // el swing: larga, corta
  if (fuerte) { nota(hz(c[0][tiempo]), at, largo * 0.95, 0.26, "triangle", m); nota(hz(c[0][tiempo] - 12), at, largo * 0.7, 0.1, "sine", m); }
  if (!calma) { soplo(at, fuerte ? 0.09 : 0.04, fuerte && tiempo % 2 ? 0.1 : 0.05, 5200, 3600, m); if (fuerte && tiempo % 2) soplo(at, 0.03, 0.07, 9500, 8000, m); }
  if ((paso === 3 || paso === 6) && (barra % 2 || paso === 3)) for (const n of c[1]) nota(hz(n), at, 0.2, 0.03, "triangle", m);
  const n = TROMPETA[q]; if (n && (!calma || barra < 4)) { nota(hz(n), at, dur * (TROMPETA[(q + 1) % 64] ? 1.1 : 2.4), calma ? 0.02 : 0.03, "sawtooth", m); nota(hz(n) * 1.004, at, dur * 1.2, 0.014, "square", m); }
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type)), tin = (at, k = 1) => { nota(3100 + Math.random() * 900, at, 0.07, 0.07 * v * k, "triangle"); nota(5200 + Math.random() * 1400, at, 0.05, 0.04 * v * k, "sine"); soplo(at, 0.018, 0.1 * v * k, 6500, 4200); };
  if (name === "carta") { soplo(t, 0.085, 0.24 * v, 2600, 5200); soplo(t + 0.07, 0.03, 0.2 * v, 1500, 700); }
  if (name === "voltea") { soplo(t, 0.05, 0.3 * v, 4200, 1600); nota(240, t + 0.02, 0.06, 0.14 * v, "triangle", undefined, 120); }
  if (name === "baraja") for (let i = 0; i < 16; i++) soplo(t + i * 0.026, 0.02, 0.13 * v, 3000 + (i % 3) * 700, 1600);
  if (name === "pone") for (let i = 0; i < 4; i++) tin(t + i * 0.045 + Math.random() * 0.01);
  if (name === "muchas") for (let i = 0; i < 12; i++) tin(t + i * 0.034 + Math.random() * 0.012, 1.1);
  if (name === "junta") for (let i = 0; i < 7; i++) tin(t + i * 0.03, 0.7);
  if (name === "pasa") { for (const d of [0, 0.13]) { nota(170, t + d, 0.06, 0.34 * v, "sine", undefined, 88); soplo(t + d, 0.025, 0.2 * v, 900, 400); } }
  if (name === "retira") { soplo(t, 0.16, 0.2 * v, 3200, 900); nota(300, t, 0.18, 0.07 * v, "triangle", undefined, 170); }
  if (name === "todo") { nota(98, t, 0.7, 0.45 * v, "sine", undefined, 42); up([62, 65, 68, 74], 0.07, 0.6, 0.13, "sawtooth"); for (let i = 0; i < 18; i++) tin(t + 0.12 + i * 0.03, 1.2); }
  if (name === "turno") { nota(hz(81), t, 0.14, 0.17 * v, "sine"); nota(hz(86), t + 0.1, 0.34, 0.19 * v, "sine"); }
  if (name === "tic") nota(hz(v > 1 ? 88 : 83), t, 0.05, 0.13, "square");
  if (name === "extra") { nota(hz(76), t, 0.1, 0.15 * v, "square"); nota(hz(76), t + 0.16, 0.1, 0.15 * v, "square"); }
  if (name === "gana") up([62, 65, 69, 74, 77, 81], 0.075, 0.5, 0.14);
  if (name === "ganas") { up([62, 65, 69, 74, 0, 69, 74, 77, 81, 86], 0.085, 0.7, 0.17); for (let i = 0; i < 16; i++) tin(t + 0.3 + i * 0.045, 1.2); }
  if (name === "pierdes") { nota(hz(62), t, 0.28, 0.12, "sawtooth", undefined, hz(60)); nota(hz(58), t + 0.26, 0.5, 0.12, "sawtooth", undefined, hz(53)); }
  if (name === "oro") { nota(420, t, 0.9, 0.12 * v, "sine", undefined, 1900); for (let i = 0; i < 14; i++) nota(1700 + i * 190, t + 0.1 + i * 0.05, 0.3, 0.05 * v, "sine"); nota(1244, t + 0.95, 1.1, 0.16 * v, "triangle"); nota(2489, t + 0.95, 0.8, 0.07 * v, "sine"); }
  if (name === "suspenso") { nota(110, t, 1.2, 0.16 * v, "sawtooth", undefined, 220); for (let i = 0; i < 12; i++) soplo(t + i * 0.09, 0.05, 0.05 + i * 0.012, 1800, 1200); }
  if (name === "ciegas") { nota(hz(69), t, 0.5, 0.14, "sine"); nota(hz(74), t + 0.18, 0.5, 0.14, "sine"); nota(hz(77), t + 0.36, 0.8, 0.14, "sine"); }
  if (name === "gesto") { nota(620, t, 0.07, 0.12 * v, "sine", undefined, 900); nota(930, t + 0.06, 0.09, 0.1 * v, "sine"); }
  if (name === "toma") { nota(900, t, 0.06, 0.12 * v, "sine"); nota(1350, t + 0.05, 0.09, 0.12 * v, "sine"); }
  if (name === "focos") for (let i = 0; i < 10; i++) { nota(900 + i * 120, t + i * 0.05, 0.05, 0.05 * v, "square"); }
  if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square");
  if (name === "ya") up([74, 77, 81, 86], 0.055, 0.36, 0.16, "square");
  if (name === "entra") up([74, 79], 0.08, 0.25, 0.14);
  if (name === "fin") { up([57, 62, 65, 69, 74, 77, 81], 0.09, 0.8, 0.14, "sawtooth"); nota(73, t, 0.9, 0.5 * v, "sine", undefined, 40); for (let i = 0; i < 30; i++) tin(t + 0.5 + i * 0.05, 1); }
}
