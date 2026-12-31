// «Barbanegra en Banaro»: una tonada de duelo del oeste (silbido y guitarra que galopa) que se acelera cuando Barbanegra traga pueblo, y los trancazos: barriles, casas y boliche. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en re menor (16 semicorcheas por compás, 8 compases)
const CANTO = [
  [69, 0, 0, 0, 74, 0, 72, 0, 74, 0, 0, 0, 69, 0, 0, 0], [65, 0, 0, 67, 69, 0, 0, 0, 0, 0, 0, 0, 62, 0, 64, 0], [65, 0, 0, 0, 70, 0, 69, 0, 67, 0, 65, 0, 67, 0, 0, 0], [64, 0, 0, 65, 64, 0, 61, 0, 57, 0, 0, 0, 0, 0, 0, 0],
  [74, 0, 0, 76, 77, 0, 0, 74, 76, 0, 72, 0, 69, 0, 0, 0], [70, 0, 0, 72, 74, 0, 0, 70, 72, 0, 69, 0, 65, 0, 0, 0], [67, 0, 70, 0, 74, 0, 70, 0, 69, 0, 67, 0, 65, 0, 64, 0], [62, 0, 0, 0, 0, 0, 57, 0, 62, 0, 0, 0, 0, 0, 0, 0],
];
const BAJO = [38, 41, 46, 45, 38, 46, 43, 38], ACORDE = [[62, 65, 69], [60, 65, 69], [62, 65, 70], [61, 64, 69], [62, 65, 69], [62, 65, 70], [62, 67, 70], [62, 65, 69]];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada) | "juego" | "corre" (está tragando: ¡a subir!) | "final" (los últimos 20 s) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 16) % 8, p = i % 16, q = p % 4, calma = modo === "calma", corre = modo === "corre", fin = modo === "final", dur = corre ? 0.092 : fin ? 0.1 : calma ? 0.14 : 0.114, n = CANTO[c][p], b = BAJO[c];
  if (p % 8 === 0) nota(hz(b), at, dur * 3, 0.24, "triangle", m); if (p % 8 === 4) nota(hz(b + 7), at, dur * 2.2, 0.17, "triangle", m);
  if (n) { const f = hz(n + (corre ? 12 : 0)); nota(f, at, dur * 2.6, 0.06, "sine", m); nota(f * 1.004, at, dur * 2.4, 0.034, "triangle", m); if (!calma) nota(f, at, dur * 0.7, 0.024, "sawtooth", m); }
  if (calma) { if (q === 2) nota(hz(ACORDE[c][(p >> 2) % 3]), at, dur * 1.8, 0.034, "triangle", m); if (p === 0) soplo(at, 0.9, 0.025, 700, 1500, m); return dur; }
  if (q !== 1) { const f = q === 0 ? 1 : 0.62; for (const x of ACORDE[c]) nota(hz(x), at, dur * 0.55, 0.021 * f, "sawtooth", m); soplo(at, 0.03, 0.05 * f, 5600, 3600, m); } // el galope: pam, pa-pam
  if (q === 0) nota(112, at, 0.12, 0.3, "sine", m, 44); if (p % 8 === 4) soplo(at, 0.08, 0.17, 2500, 1100, m); if (q === 2) nota(820, at, 0.03, 0.05, "square", m, 700); if (q === 3) nota(690, at, 0.03, 0.035, "square", m, 600);
  if (corre) { if (p % 2) nota(150, at, 0.05, 0.14, "sine", m, 74); if (q === 3) soplo(at, 0.05, 0.1, 3400, 2100, m); } if (fin && p % 2) nota(hz(b + 12 + (i % 4 ? 12 : 0)), at, dur * 0.8, 0.04, "sawtooth", m);
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type)), madera = (a, f, vol) => { nota(f, t + a, 0.07, vol * v, "square", undefined, f * 0.55); soplo(t + a, 0.05, vol * 0.9 * v, 1900, 600); };
  if (name === "barril") { soplo(t, 0.2, 0.3 * v, 420, 1700); nota(150, t, 0.2, 0.36 * v, "sine", undefined, 62); for (let i = 0; i < 6; i++) madera(0.14 + i * 0.085, 210 + (i % 2) * 60, 0.09); }
  if (name === "casa") { soplo(t, 0.42, 0.42 * v, 240, 1300); nota(88, t, 0.55, 0.6 * v, "sine", undefined, 34); for (let i = 0; i < 5; i++) { madera(0.2 + i * 0.16, 120 + (i % 2) * 30, 0.16); nota(62, t + 0.2 + i * 0.16, 0.13, 0.22 * v, "sine", undefined, 36); } }
  if (name === "pega") { for (let i = 0; i < 4; i++) madera(i * 0.032, 560 + ((i * 173) % 420), 0.2); nota(170, t, 0.2, 0.5 * v, "sine", undefined, 48); soplo(t, 0.12, 0.42 * v, 3200, 500); }
  if (name === "aplasta") { nota(96, t, 0.42, 0.85 * v, "sine", undefined, 28); soplo(t, 0.2, 0.6 * v, 1700, 240); madera(0.02, 300, 0.24); nota(520, t + 0.12, 0.3, 0.12 * v, "sine", undefined, 190); }
  if (name === "tedio") { nota(300, t, 0.3, 0.18, "square", undefined, 90); soplo(t, 0.4, 0.3, 3200, 400); }
  if (name === "brinca") { nota(260, t, 0.2, 0.2 * v, "triangle", undefined, 640); soplo(t, 0.12, 0.12 * v, 900, 2600); } if (name === "cae") { nota(120, t, 0.16, 0.22 * v, "sine", undefined, 55); soplo(t, 0.13, 0.18 * v, 900, 260); }
  if (name === "rompe") { for (let i = 0; i < 6; i++) madera(i * 0.04, 320 + ((i * 211) % 520), 0.13); soplo(t, 0.24, 0.26 * v, 2600, 420); } if (name === "rebota") { madera(0, 230, 0.2); nota(140, t, 0.12, 0.2 * v, "sine", undefined, 70); }
  if (name === "traga") { soplo(t, 1.7, 0.42 * v, 260, 2300); soplo(t + 0.2, 1.4, 0.2 * v, 1900, 320); nota(58, t, 1.7, 0.42 * v, "sine", undefined, 92); nota(116, t, 1.5, 0.09 * v, "sawtooth", undefined, 60); for (let i = 0; i < 7; i++) madera(0.2 + i * 0.17, 180 + ((i * 97) % 240), 0.07); }
  if (name === "listo") { nota(70, t, 0.3, 0.5 * v, "sine", undefined, 40); up([50, 57, 62], 0.06, 0.26, 0.14, "sawtooth"); } if (name === "click") nota(170, t, 0.07, 0.16, "square", undefined, 110);
  if (name === "hunde") { nota(330, t, 0.75, 0.24 * v, "sine", undefined, 46); soplo(t, 0.7, 0.3 * v, 1500, 160); nota(165, t + 0.08, 0.6, 0.07 * v, "sawtooth", undefined, 38); } if (name === "escupe") { nota(90, t, 0.3, 0.34 * v, "sine", undefined, 420); soplo(t, 0.22, 0.26 * v, 400, 2600); }
  if (name === "viento") { soplo(t, 2.6, 0.13 * v, 380, 1500); soplo(t + 1.2, 2.2, 0.1 * v, 1500, 420); [74, 81, 0, 77, 74].forEach((n, i) => n && nota(hz(n), t + 0.6 + i * 0.32, 0.5, 0.07 * v, "sine")); }
  if (name === "risa") for (let i = 0; i < 7; i++) { const f = i ? 150 - i * 6 : 210; nota(f, t + i * 0.16, i ? 0.13 : 0.2, 0.22, "sawtooth", undefined, f * 0.72); nota(f * 2.1, t + i * 0.16, 0.1, 0.05, "square", undefined, f * 1.5); }
  if (name === "punto") up([81, 88], 0.055, 0.15, 0.12, "square"); if (name === "tic") nota(hz(v > 1 ? 88 : 83), t, 0.05, 0.13, "square"); if (name === "cuenta") nota(hz(69), t, 0.16, 0.2, "square"); if (name === "ya") up([69, 74, 81], 0.06, 0.34, 0.16, "square");
  if (name === "fin") { for (let i = 0; i < 3; i++) nota(784, t + i * 0.2, 0.16, 0.16, "square"); nota(1047, t + 0.6, 0.6, 0.14, "square"); }
  if (name === "gana") { up([74, 77, 81, 86, 0, 81, 86, 89, 93, 98], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(98 + [0, 3, 7, 12][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.05); }
}
