// «El berrinche de Big Mom»: vals de caja de música en la mesa, cuerdas de puntitas mientras escogen, silencio mientras mastica y el grito. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
let que = "calma", beat = 0;
/** calma = el vals · intriga = de puntitas · fiesta = el vals rápido con bombo · nada = silencio */
export const ponte = (m) => { if (que !== m) { que = m; beat = 0; } };
// Tonada propia, en tres tiempos.
const TUNE = [79, 0, 76, 84, 0, 0, 83, 0, 79, 81, 0, 0, 77, 0, 74, 81, 0, 0, 79, 0, 77, 76, 0, 0, 76, 0, 79, 88, 0, 86, 84, 0, 81, 83, 0, 0, 81, 79, 77, 76, 0, 74, 72, 0, 0, 0, 79, 0], BAJO = [48, 48, 53, 55, 48, 57, 50, 55, 48, 52, 53, 55, 53, 50, 48, 48], PASOS = [57, 0, 60, 0, 59, 57, 0, 56, 57, 0, 64, 0, 63, 0, 60, 0];
const bombo = (at, v, out) => { nota(120, at, 0.2, v, "sine", out, 46); soplo(at, 0.03, v * 0.25, 700, 250, out); };
s.melodia((at) => {
  const i = beat++, m = s.musica; if (que === "nada") return 0.12;
  if (que === "intriga") { const n = PASOS[i % 16]; if (n) { nota(hz(n), at, 0.11, 0.2, "triangle", m); nota(hz(n - 12), at, 0.13, 0.2, "sine", m); } if (i % 8 === 4) soplo(at, 0.04, 0.06, 5200, 3600, m); if (i % 32 === 30) nota(hz(84), at, 0.3, 0.05, "sine", m, hz(82)); return 0.19; }
  const n = TUNE[i % 48], r = i % 3, b = BAJO[Math.floor(i / 3) % 16], rapido = que === "fiesta"; if (n) { nota(hz(n), at, 0.34, 0.14, "triangle", m); nota(hz(n + 12), at, 0.22, 0.05, "sine", m); } if (r === 0) { nota(hz(b - 12), at, 0.3, 0.26, "sine", m); if (rapido) bombo(at, 0.3, m); } else { nota(hz(b + 4), at, 0.1, 0.07, "square", m); nota(hz(b + 7), at, 0.1, 0.06, "square", m); soplo(at, 0.03, rapido ? 0.08 : 0.04, 6000, 7600, m); } return rapido ? 0.145 : 0.185;
});
export function efecto(name, v = 0) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "elige") { nota(hz([72, 74, 76, 77, 79, 81, 83, 84, 86][v] ?? 79), t, 0.12, 0.14, "triangle"); soplo(t, 0.04, 0.05, 3000, 5000); }
  if (name === "turno") up([76, 79, 84], 0.08, 0.28, 0.17);
  if (name === "pasa") nota(hz(72), t, 0.1, 0.07, "triangle");
  if (name === "agarra") { nota(300, t, 0.12, 0.14, "sine", undefined, 620); soplo(t, 0.09, 0.08, 1200, 2600); }
  if (name === "avienta") { soplo(t, 0.34, 0.22, 500, 3000); nota(260, t, 0.38, 0.1, "sine", undefined, 900); }
  if (name === "traga") { nota(210, t, 0.18, 0.36, "sine", undefined, 70); nota(520, t + 0.03, 0.1, 0.1, "square", undefined, 180); soplo(t, 0.09, 0.26, 1400, 300); }
  if (name === "masca") { soplo(t, 0.06, 0.2, 900 + Math.random() * 500, 320); nota(130 + Math.random() * 50, t, 0.07, 0.16, "sine", undefined, 80); }
  if (name === "duda") { nota(hz(57), t, 0.5, 0.1, "sine", undefined, hz(59)); nota(hz(63), t, 0.5, 0.06, "sine", undefined, hz(65)); }
  if (name === "bien") { up([79, 84, 88, 91], 0.065, 0.4, 0.17); nota(hz(67), t, 0.5, 0.1, "sine", undefined, hz(72)); }
  if (name === "helada") { nota(1900, t, 0.35, 0.07, "sine", undefined, 300); soplo(t, 0.05, 0.16, 4200, 2200); nota(58, t + 0.1, 0.5, 0.3, "sine"); }
  if (name === "cuenta") { nota(92 + v * 16, t, 0.42, 0.5, "sawtooth", undefined, 52 + v * 10); nota(hz(50 + v * 2), t, 0.36, 0.2, "square", undefined, hz(44 + v * 2)); soplo(t, 0.12, 0.3, 500, 160); }
  if (name === "grito") { // una voz enorme que sube, se sostiene y se rompe, con su eco
    for (const [d, k] of [[0, 1], [0.13, 0.4], [0.27, 0.2]]) { nota(330, t + d, 0.22, 0.2 * k, "sawtooth", undefined, 830); nota(830, t + d + 0.2, 0.9, 0.2 * k, "sawtooth", undefined, 690); nota(846, t + d + 0.2, 0.9, 0.14 * k, "square", undefined, 640); nota(415, t + d + 0.1, 1.05, 0.16 * k, "sawtooth", undefined, 300); soplo(t + d, 1.15, 0.5 * k, 1500, 2600); } nota(64, t, 1.1, 0.55, "sine", undefined, 36); for (let k = 0; k < 9; k++) soplo(t + 0.1 + k * 0.11, 0.1, 0.24, 320, 120);
  }
  if (name === "vuela") { nota(300, t, 0.9, 0.17, "sine", undefined, 1700); soplo(t, 0.7, 0.24, 700, 4200); }
  if (name === "embarra") { nota(150, t, 0.16, 0.5, "sine", undefined, 60); soplo(t, 0.08, 0.4, 1800, 400); nota(900, t + 0.46, 0.8, 0.07, "sine", undefined, 260); nota(1230, t + 0.5, 0.7, 0.04, "triangle", undefined, 420); }
  if (name === "rebota") { nota(hz(67 + v * 5), t, 0.2, 0.24, "triangle", undefined, hz(79 + v * 5)); soplo(t, 0.05, 0.24, 1600, 500); }
  if (name === "rayo") { for (let k = 0; k < 6; k++) soplo(t + k * 0.035, 0.06, 0.5, 5200 - k * 600, 700); nota(70, t, 0.9, 0.5, "sine", undefined, 30); nota(1500, t, 0.12, 0.16, "square", undefined, 130); }
  if (name === "trueno") { for (let k = 0; k < 7; k++) soplo(t + k * 0.1, 0.24, 0.26 - k * 0.026, 260, 90); nota(52, t, 1, 0.3, "sine", undefined, 32); }
  if (name === "plaf") { nota(170, t, 0.2, 0.4, "sine", undefined, 62); soplo(t, 0.16, 0.34, 900, 240); up([84, 79], 0.09, 0.16, 0.09); }
  if (name === "llora") for (let k = 0; k < 4; k++) { nota(620 - k * 24, t + k * 0.42, 0.34, 0.14, "sawtooth", undefined, 410 - k * 18); soplo(t + k * 0.42, 0.3, 0.1, 1300, 700); }
  if (name === "golpe") { nota(95, t, 0.26, 0.55, "sine", undefined, 38); soplo(t, 0.08, 0.3, 500, 150); nota(hz(88), t + 0.02, 0.08, 0.05, "triangle"); }
  if (name === "plato") { nota(hz(91 + (v % 4) * 2), t, 0.28, 0.08, "triangle"); nota(hz(98), t, 0.2, 0.04, "sine"); soplo(t, 0.03, 0.14, 4200, 2600); }
  if (name === "abre") { up([88, 91, 95, 100, 103], 0.04, 0.34, 0.09); soplo(t, 0.3, 0.13, 1500, 6500); }
  if (name === "esconde") { nota(hz(52), t, 0.26, 0.2, "sawtooth", undefined, hz(46)); up([63, 60], 0.09, 0.2, 0.12); }
  if (name === "susurro") { up([69, 68, 67, 66], 0.11, 0.16, 0.13); soplo(t, 0.5, 0.06, 2600, 1300); }
  if (name === "señala") up([81, 88], 0.06, 0.14, 0.14, "square");
  if (name === "tic") { nota(1250, t, 0.05, 0.13, "square"); soplo(t, 0.02, 0.07, 5200, 3000); }
  if (name === "libra") up([72, 76, 79, 84, 79, 84, 88], 0.085, 0.4, 0.16);
  if (name === "fiesta") { bombo(t, 0.5); up([67, 72, 76, 79, 84], 0.085, 0.4, 0.17); soplo(t + 0.3, 0.4, 0.12, 2000, 7000); }
  if (name === "fin") { bombo(t, 0.5); up([72, 76, 79, 84, 88, 91, 96], 0.07, 0.6, 0.17); }
  if (name === "entra") up([76, 81], 0.08, 0.25, 0.14);
  if (name === "reina") { for (let k = 0; k < 3; k++) nota([65, 49, 73][k], t, 1.3, 0.32, "sawtooth", undefined, [62, 46, 69][k]); soplo(t, 0.9, 0.3, 300, 110); up([45, 51, 57], 0.14, 0.9, 0.2, "square"); }
  if (name === "gana") { up([72, 76, 79, 84, 0, 79, 84, 88, 91, 96], 0.11, 0.7, 0.17); for (let i = 0; i < 12; i++) nota(hz(96 + ((i * 5) % 14)), t + 1.2 + i * 0.07, 0.3, 0.05); }
}
