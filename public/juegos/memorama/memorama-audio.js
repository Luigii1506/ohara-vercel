// «Los recuerdos de Pudding»: un vals de cafetería en caja de música, de puntitas cuando quedan pocas, y los sonidos de las cartas. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
let que = "calma", beat = 0;
/** calma = la cafetería · intriga = de puntitas · fiesta = con palmas · nada = silencio */
export const ponte = (m) => { if (que !== m) { que = m; beat = 0; } };
// Tonada propia, con swing.
const TUNE = [76, 0, 79, 0, 83, 81, 0, 79, 0, 76, 0, 74, 72, 0, 0, 0, 74, 0, 77, 0, 81, 79, 0, 77, 0, 74, 0, 71, 72, 0, 0, 0, 76, 0, 79, 0, 84, 83, 0, 81, 0, 79, 0, 77, 76, 0, 74, 0, 72, 0, 74, 76, 0, 79, 0, 77, 0, 74, 0, 71, 72, 0, 0, 0], BAJO = [48, 55, 57, 52, 50, 57, 55, 50, 48, 55, 53, 57, 50, 55, 48, 43], PASOS = [60, 0, 63, 0, 62, 0, 59, 0, 60, 0, 67, 66, 0, 63, 0, 0];
s.melodia((at) => {
  const i = beat++, m = s.musica; if (que === "nada") return 0.12;
  if (que === "intriga") { const n = PASOS[i % 16]; if (n) { nota(hz(n), at, 0.1, 0.18, "triangle", m); nota(hz(n - 12), at, 0.12, 0.18, "sine", m); } if (i % 4 === 2) soplo(at, 0.03, 0.06, 6200, 4200, m); return 0.17; }
  const n = TUNE[i % 64], r = i % 4, b = BAJO[Math.floor(i / 4) % 16]; if (n) { nota(hz(n), at, 0.3, 0.12, "triangle", m); nota(hz(n + 12), at, 0.2, 0.045, "sine", m); } if (r === 0) nota(hz(b - 12), at, 0.26, 0.24, "sine", m); if (r === 2) { nota(hz(b + 7), at, 0.09, 0.06, "triangle", m); nota(hz(b + 12), at, 0.09, 0.05, "triangle", m); soplo(at, 0.03, 0.06, 5400, 7400, m); } if (que === "fiesta" && r === 2) soplo(at, 0.05, 0.16, 1500, 900, m); return i % 2 ? 0.115 : 0.165;
});
export function efecto(name, v = 0) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "elige") nota(hz(79), t, 0.07, 0.08, "triangle");
  if (name === "voltea") { soplo(t, 0.07, 0.24, 1700, 4600); nota(520, t + 0.03, 0.07, 0.1, "triangle", undefined, 840); }
  if (name === "pone") { soplo(t, 0.035, 0.14, 3600, 1500); nota(hz(72 + (v % 5) * 2), t, 0.06, 0.035, "triangle"); }
  if (name === "reparte") up([67, 72, 76, 79], 0.08, 0.3, 0.12);
  if (name === "turno") up([76, 79, 84], 0.08, 0.28, 0.17);
  if (name === "pasa") nota(hz(72), t, 0.1, 0.07, "triangle");
  if (name === "par") { up([76, 79, 84, 88].map((n) => n + Math.min(4, v) * 2), 0.065, 0.45, 0.19); nota(hz(64 + Math.min(4, v) * 2), t, 0.5, 0.14, "sine"); }
  if (name === "parOtro") up([72, 76, 79], 0.07, 0.3, 0.1);
  if (name === "mal") { nota(hz(58), t, 0.18, 0.16, "sawtooth", undefined, hz(55)); nota(hz(54), t + 0.16, 0.3, 0.16, "sawtooth", undefined, hz(49)); }
  if (name === "malOtro") { nota(hz(60), t, 0.12, 0.08, "triangle", undefined, hz(57)); nota(hz(56), t + 0.12, 0.2, 0.08, "triangle", undefined, hz(52)); }
  if (name === "vuela") { soplo(t, 0.34, 0.15, 900, 4600); nota(420, t, 0.36, 0.07, "sine", undefined, 1100); }
  if (name === "llega") { nota(hz(88), t, 0.16, 0.14, "triangle"); nota(hz(95), t + 0.05, 0.25, 0.1, "sine"); }
  if (name === "ojo") { nota(hz(50), t, 0.7, 0.2, "sine", undefined, hz(62)); up([75, 81, 87], 0.06, 0.5, 0.09, "square"); soplo(t, 0.5, 0.12, 600, 3800); }
  if (name === "pelicula") for (let k = 0; k < 15; k++) { soplo(t + k * 0.075, 0.026, 0.17, 3200 + (k % 2) * 900, 2200); if (k % 3 === 0) nota(hz(60 + k), t + k * 0.075, 0.09, 0.05, "triangle"); }
  if (name === "tic") { nota(1250, t, 0.05, 0.13, "square"); soplo(t, 0.02, 0.07, 5200, 3000); }
  if (name === "fin") up([72, 76, 79, 84, 88], 0.08, 0.5, 0.15);
  if (name === "entra") up([76, 81], 0.08, 0.25, 0.14);
  if (name === "brisa") { soplo(t, 2.4, 0.05, 500, 1400); up([72, 79, 84, 88, 91], 0.16, 0.8, 0.07); }
  if (name === "pudding") up([79, 83, 86, 91, 95], 0.07, 0.5, 0.13);
  if (name === "gana") { up([72, 76, 79, 84, 0, 79, 84, 88, 91, 96], 0.11, 0.7, 0.17); for (let i = 0; i < 12; i++) nota(hz(96 + ((i * 5) % 14)), t + 1.2 + i * 0.07, 0.3, 0.05); }
}
