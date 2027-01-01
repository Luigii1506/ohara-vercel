// «Las puertas de Enies Lobby»: una marcha de asalto (metales, redoblante y bombo) que se aprieta cuando queda un lugar o ya se ve la meta. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en re menor: ocho corcheas por compás, 8 compases
const CANTO = [
  [62, 0, 69, 0, 69, 67, 65, 67], [69, 0, 0, 62, 65, 0, 69, 0], [70, 0, 69, 67, 65, 0, 67, 0], [64, 0, 0, 0, 57, 61, 64, 67],
  [69, 0, 74, 0, 74, 72, 70, 72], [74, 0, 0, 69, 72, 0, 77, 0], [76, 74, 72, 70, 69, 0, 73, 0], [74, 0, 0, 0, 74, 0, 0, 0],
];
const BAJO = [38, 38, 34, 33, 38, 41, 34, 38], ACORDE = [[57, 62, 65], [57, 62, 65], [58, 62, 65], [57, 61, 64], [57, 62, 65], [60, 65, 69], [58, 62, 67], [57, 62, 66]];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada, resultados) | "juego" | "casi" (queda un lugar o ya se ve la meta) | "nada". */
export const ponte = (m) => (modo = m);
const metal = (n, at, l, v, m) => { nota(hz(n), at, l, 0.075 * v, "sawtooth", m); nota(hz(n) * 1.004, at, l, 0.05 * v, "square", m); nota(hz(n - 12), at, l * 1.1, 0.07 * v, "triangle", m); };
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 8) % 8, p = i % 8, calma = modo === "calma", casi = modo === "casi", dur = casi ? 0.142 : calma ? 0.196 : 0.164, n = CANTO[c][p], v = Math.floor(i / 64) % 2;
  if (p % 2 === 0) nota(hz(BAJO[c] + (p % 4 === 2 ? 7 : 0)), at, dur * 1.5, 0.22, "triangle", m); if (casi) nota(hz(BAJO[c] + 12), at, dur * 0.7, 0.055, "sawtooth", m);
  if (p === 2 || p === 6 || (!calma && p === 3)) ACORDE[c].forEach((x, k) => nota(hz(x), at + k * 0.004, dur * 0.8, calma ? 0.02 : 0.028, "triangle", m));
  if (n) { if (calma) { nota(hz(n), at, 0.36, 0.085, "triangle", m); nota(hz(n) * 2, at, 0.2, 0.025, "sine", m); } else { metal(n, at, dur * 1.2, 0.8, m); if (v || casi) metal(n + (c % 2 ? 4 : 7) - (c % 2 ? 1 : 0), at, dur, 0.28, m); } }
  if (!calma) { if (p % 4 === 0) nota(104, at, 0.14, 0.34, "sine", m, 44); if (p % 4 === 2) soplo(at, 0.1, 0.13, 2600, 1300, m); soplo(at, 0.035, p % 2 ? 0.035 : 0.055, 3600, 2400, m); if (p === 7 || (casi && p === 3)) soplo(at + dur / 2, 0.035, 0.06, 3200, 2200, m); } else if (p % 4 === 0) soplo(at, 0.05, 0.03, 3600, 2200, m);
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo || v < 0.03) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "salta") { nota(320, t, 0.14, 0.15 * v, "sine", undefined, 640); soplo(t, 0.09, 0.08 * v, 800, 1900); }
  if (name === "pisa") { nota(140, t, 0.13, 0.3 * v, "sine", undefined, 58); soplo(t, 0.09, 0.15 * v, 1200, 300); }
  if (name === "clava") { soplo(t, 0.26, 0.24 * v, 700, 3000); nota(520, t, 0.2, 0.12 * v, "sine", undefined, 260); }
  if (name === "toc") { nota(210, t, 0.09, 0.5 * v, "sine", undefined, 120); nota(430, t, 0.05, 0.2 * v, "triangle", undefined, 260); soplo(t, 0.03, 0.2 * v, 1400, 600); }
  if (name === "rompe") { soplo(t, 0.16, 0.55 * v, 3400, 420); nota(150, t, 0.2, 0.5 * v, "sine", undefined, 50); [0.03, 0.07, 0.12, 0.19, 0.27].forEach((d, k) => { nota(700 - k * 70 + Math.random() * 160, t + d, 0.06, 0.12 * v, "square", undefined, 300); soplo(t + d, 0.04, 0.2 * v, 2400 - k * 260, 900); }); }
  if (name === "pared") { nota(196, t, 0.9, 0.3 * v, "triangle", undefined, 188); nota(523, t, 0.6, 0.16 * v, "sine", undefined, 512); nota(811, t, 0.4, 0.1 * v, "sine", undefined, 800); nota(1290, t, 0.25, 0.06 * v, "sine"); nota(110, t, 0.14, 0.5 * v, "sine", undefined, 45); soplo(t, 0.05, 0.35 * v, 2600, 600); }
  if (name === "blueno") { soplo(t, 0.16, 0.55 * v, 3200, 260); nota(105, t, 0.34, 0.6 * v, "sine", undefined, 32); nota(900, t, 0.08, 0.13 * v, "square", undefined, 240); }
  if (name === "garrote") { nota(64, t, 0.55, 0.75 * v, "sine", undefined, 26); soplo(t, 0.32, 0.5 * v, 900, 120); soplo(t + 0.05, 0.4, 0.2 * v, 2400, 500); }
  if (name === "agarra") { soplo(t, 0.06, 0.3 * v, 2400, 700); nota(240, t, 0.16, 0.3 * v, "triangle", undefined, 460); nota(hz(69), t + 0.06, 0.12, 0.1 * v, "square"); }
  if (name === "lanza") { soplo(t, 0.34, 0.4 * v, 500, 3200); nota(260, t, 0.36, 0.26 * v, "triangle", undefined, 980); }
  if (name === "zafa") { nota(620, t, 0.24, 0.22 * v, "triangle", undefined, 180); up([79, 0, 74], 0.06, 0.16, 0.12, "square"); nota(120, t + 0.14, 0.16, 0.32 * v, "sine", undefined, 52); }
  if (name === "falla") soplo(t, 0.1, 0.14 * v, 1500, 500);
  if (name === "pega") { soplo(t, 0.09, 0.42 * v, 2600, 500); nota(190, t, 0.18, 0.44 * v, "sine", undefined, 54); nota(820, t + 0.03, 0.22, 0.09 * v, "triangle", undefined, 380); }
  if (name === "llega") { up([74, 78, 81, 86, 90, 93], 0.06, 0.45, 0.15); up([86, 0, 93, 0, 98], 0.09, 0.4, 0.06, "square"); }
  if (name === "entra") up([74, 79], 0.07, 0.2, 0.12); if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square"); if (name === "ya") up([74, 81, 86], 0.06, 0.34, 0.16, "square");
  if (name === "fin") { nota(82, t, 0.9, 0.4, "sine", undefined, 38); up([74, 78, 81, 86], 0.09, 0.5, 0.15, "square"); }
  if (name === "gana") { up([74, 78, 81, 86, 0, 85, 86, 90, 93, 98], 0.11, 0.7, 0.16); up([50, 0, 57, 0, 62, 0, 57, 0, 62], 0.11, 0.5, 0.12); for (let i = 0; i < 16; i++) nota(hz(98 + [0, 4, 7, 12][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.045); }
}
