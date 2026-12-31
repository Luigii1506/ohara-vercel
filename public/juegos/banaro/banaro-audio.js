// «Akainu en Marineford»: una marcha de guerra (tambores, metales y cuerdas que corren) que se acelera cuando a Akainu se le enfría el puño, y los golpes: magma, muros, hielo y agua. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en do menor (16 semicorcheas por compás, 8 compases)
const CANTO = [
  [67, 0, 0, 0, 72, 0, 0, 74, 75, 0, 0, 0, 74, 0, 72, 0], [74, 0, 0, 0, 70, 0, 0, 0, 67, 0, 0, 0, 0, 0, 0, 0], [68, 0, 0, 0, 72, 0, 0, 74, 75, 0, 0, 0, 77, 0, 75, 0], [74, 0, 0, 0, 0, 0, 71, 0, 67, 0, 0, 0, 0, 0, 0, 0],
  [79, 0, 0, 0, 75, 0, 0, 77, 79, 0, 0, 0, 80, 0, 79, 0], [77, 0, 0, 0, 74, 0, 0, 0, 70, 0, 0, 0, 74, 0, 0, 0], [75, 0, 0, 74, 72, 0, 0, 0, 68, 0, 0, 0, 71, 0, 74, 0], [72, 0, 0, 0, 0, 0, 67, 0, 72, 0, 0, 0, 0, 0, 0, 0],
];
const BAJO = [36, 43, 44, 43, 36, 46, 44, 36], ACORDE = [[60, 63, 67], [58, 62, 67], [60, 63, 68], [59, 62, 67], [60, 63, 67], [58, 62, 65], [60, 63, 68], [60, 63, 67]], CORRE = [0, 1, 2, 1];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada) | "juego" | "corre" (se le enfrió: ¡a subir!) | "final" (los últimos 20 s) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 16) % 8, p = i % 16, q = p % 4, calma = modo === "calma", corre = modo === "corre", fin = modo === "final", dur = corre ? 0.093 : fin ? 0.101 : calma ? 0.138 : 0.113, n = CANTO[c][p], b = BAJO[c];
  if (p % 8 === 0) { nota(hz(b), at, dur * 5, 0.24, "triangle", m); nota(hz(b + 12), at, dur * 3, 0.03, "sawtooth", m); } if (p === 6 || p === 14) nota(hz(b), at, dur * 1.6, 0.16, "triangle", m);
  if (n) { const f = hz(n + (corre ? 12 : 0)); nota(f, at, dur * 3.2, 0.036, "sawtooth", m); nota(f * 1.005, at, dur * 3.2, 0.028, "sawtooth", m); nota(f / 2, at, dur * 3, 0.05, "triangle", m); } // los metales
  if (calma) { if (p === 0) nota(70, at, 0.5, 0.26, "sine", m, 38); if (q === 2) nota(hz(ACORDE[c][(p >> 2) % 3]), at, dur * 2, 0.03, "triangle", m); return dur; }
  nota(hz(ACORDE[c][CORRE[q]] + 12), at, dur * 0.8, q === 0 ? 0.034 : 0.02, "sawtooth", m); // las cuerdas que corren
  if (p === 0 || p === 6 || p === 8 || (c % 2 && p === 14)) { nota(96, at, 0.22, 0.36, "sine", m, 40); soplo(at, 0.05, 0.08, 700, 200, m); } // el tambor grande
  if (p === 4 || p === 12) soplo(at, 0.11, 0.2, 2600, 1000, m); if (c % 4 === 3 && p > 11) soplo(at, 0.05, 0.13, 2900, 1300, m); if (q === 2) soplo(at, 0.03, 0.05, 6200, 4200, m);
  if (corre) { if (p % 2) nota(150, at, 0.05, 0.15, "sine", m, 74); if (q === 3) soplo(at, 0.05, 0.1, 3400, 2100, m); } if (fin && p % 2) nota(hz(b + 12 + (i % 4 ? 12 : 0)), at, dur * 0.8, 0.04, "sawtooth", m);
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type)), piedra = (a, f, vol) => { nota(f, t + a, 0.08, vol * v, "square", undefined, f * 0.45); soplo(t + a, 0.06, vol * v, 1200, 320); }, brasas = (n, vol) => { for (let i = 0; i < n; i++) soplo(t + 0.08 + i * 0.055, 0.03, vol * v, 2600 + ((i * 977) % 2600), 1500); };
  if (name === "chico") { soplo(t, 0.34, 0.4 * v, 380, 2100); nota(180, t, 0.26, 0.34 * v, "sine", undefined, 62); brasas(5, 0.1); }
  if (name === "gigante") { soplo(t, 0.8, 0.5 * v, 180, 1500); nota(92, t, 0.8, 0.62 * v, "sine", undefined, 32); nota(140, t, 0.5, 0.1 * v, "sawtooth", undefined, 48); brasas(10, 0.14); }
  if (name === "pega") { nota(180, t, 0.2, 0.52 * v, "sine", undefined, 48); soplo(t, 0.16, 0.46 * v, 3000, 420); brasas(5, 0.14); }
  if (name === "aplasta") { nota(98, t, 0.46, 0.85 * v, "sine", undefined, 28); soplo(t, 0.3, 0.6 * v, 1700, 220); piedra(0.02, 240, 0.2); brasas(7, 0.16); }
  if (name === "tedio") { nota(300, t, 0.3, 0.18, "square", undefined, 90); soplo(t, 0.4, 0.3, 3200, 400); }
  if (name === "brinca") { nota(260, t, 0.2, 0.2 * v, "triangle", undefined, 640); soplo(t, 0.12, 0.12 * v, 900, 2600); } if (name === "cae") { nota(120, t, 0.16, 0.22 * v, "sine", undefined, 55); soplo(t, 0.13, 0.18 * v, 900, 260); }
  if (name === "rompe") { soplo(t, 0.26, 0.34 * v, 2200, 380); nota(150, t, 0.2, 0.3 * v, "sine", undefined, 50); brasas(6, 0.14); } if (name === "rebota") { piedra(0, 210, 0.16); nota(130, t, 0.14, 0.22 * v, "sine", undefined, 64); }
  if (name === "muro") { nota(84, t, 0.36, 0.6 * v, "sine", undefined, 30); for (let i = 0; i < 8; i++) piedra(i * 0.05 + (i % 3) * 0.012, 150 + ((i * 137) % 260), 0.17); soplo(t, 0.4, 0.3 * v, 1300, 220); }
  if (name === "cristal") { for (let i = 0; i < 9; i++) nota(1500 + ((i * 613) % 2100), t + i * 0.022, 0.09, 0.09 * v, "triangle"); soplo(t, 0.2, 0.26 * v, 6400, 2400); } if (name === "cruje") { for (let i = 0; i < 5; i++) { nota(620 + ((i * 271) % 700), t + i * 0.075, 0.03, 0.12 * v, "square", undefined, 300); soplo(t + i * 0.075, 0.03, 0.14 * v, 4600, 2600); } }
  if (name === "agua") { soplo(t, 0.6, 0.42 * v, 2600, 300); nota(300, t, 0.34, 0.2 * v, "sine", undefined, 80); for (let i = 0; i < 5; i++) nota(420 + ((i * 191) % 420), t + 0.16 + i * 0.07, 0.07, 0.08 * v, "sine", undefined, 900); } if (name === "sale") { nota(120, t, 0.26, 0.3 * v, "sine", undefined, 480); soplo(t, 0.3, 0.26 * v, 700, 3200); }
  if (name === "enfria") { soplo(t, 1.6, 0.36 * v, 7200, 2200); soplo(t + 0.05, 1.1, 0.2 * v, 3600, 900); nota(200, t, 0.9, 0.2 * v, "sine", undefined, 50); for (let i = 0; i < 4; i++) piedra(0.2 + i * 0.16, 130 + i * 24, 0.08); }
  if (name === "listo") { soplo(t, 0.6, 0.4 * v, 240, 2400); nota(66, t, 0.5, 0.55 * v, "sine", undefined, 120); up([48, 55, 60], 0.06, 0.3, 0.13, "sawtooth"); brasas(5, 0.12); } if (name === "click") nota(170, t, 0.07, 0.16, "square", undefined, 110);
  if (name === "viento") { soplo(t, 2.6, 0.13 * v, 380, 1500); for (const a of [0.3, 1.0, 1.35, 2.1]) { nota(74, t + a, 0.5, 0.42 * v, "sine", undefined, 34); soplo(t + a, 0.4, 0.14 * v, 700, 160); } [60, 67, 72].forEach((n, i) => { nota(hz(n), t + 0.5 + i * 0.34, 0.9, 0.05 * v, "sawtooth"); nota(hz(n - 12), t + 0.5 + i * 0.34, 0.9, 0.08 * v, "triangle"); }); }
  if (name === "golpe") { for (const n of [43, 50, 55, 59]) nota(hz(n), t, 0.9, 0.07 * v, "sawtooth"); nota(90, t, 0.6, 0.5 * v, "sine", undefined, 34); soplo(t, 0.3, 0.2 * v, 900, 200); }
  if (name === "punto") up([81, 88], 0.055, 0.15, 0.12, "square"); if (name === "tic") nota(hz(v > 1 ? 88 : 83), t, 0.05, 0.13, "square"); if (name === "cuenta") nota(hz(69), t, 0.16, 0.2, "square"); if (name === "ya") up([67, 72, 79], 0.06, 0.34, 0.16, "square");
  if (name === "fin") { for (let i = 0; i < 3; i++) nota(784, t + i * 0.2, 0.16, 0.16, "square"); nota(1047, t + 0.6, 0.6, 0.14, "square"); }
  if (name === "gana") { up([72, 75, 79, 84, 0, 79, 84, 87, 91, 96], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(96 + [0, 3, 7, 12][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.05); }
}
