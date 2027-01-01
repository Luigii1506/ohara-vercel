// «La subida de Katakuri»: una caja de música de dulcería (celesta, contrabajo y escobillas) que se vuelve persecución cuando la masa está cerca. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en do menor con aire de vals apurado: doce corcheas por compás, 8 compases
const CANTO = [
  [79, 0, 78, 79, 0, 0, 75, 0, 74, 75, 0, 0], [72, 0, 71, 72, 0, 0, 67, 0, 0, 0, 0, 0], [77, 0, 76, 77, 0, 0, 74, 0, 73, 74, 0, 0], [71, 0, 70, 71, 0, 0, 74, 0, 0, 79, 0, 0],
  [84, 0, 83, 84, 0, 0, 79, 0, 78, 79, 0, 0], [80, 0, 79, 80, 0, 0, 75, 0, 0, 77, 0, 0], [79, 77, 75, 74, 0, 0, 77, 75, 74, 72, 0, 0], [71, 0, 74, 79, 0, 0, 72, 0, 0, 0, 0, 0],
];
const BAJO = [48, 44, 41, 43, 48, 44, 41, 43], ACORDE = [[60, 63, 67], [60, 63, 68], [60, 65, 68], [59, 62, 67], [60, 63, 67], [60, 63, 68], [60, 65, 68], [59, 62, 65]];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada, resultados) | "juego" | "casi" (la masa encima o queda un lugar) | "nada". */
export const ponte = (m) => (modo = m);
const celesta = (n, at, v, m) => { nota(hz(n), at, 0.42, 0.1 * v, "sine", m); nota(hz(n) * 3, at, 0.1, 0.03 * v, "sine", m); nota(hz(n) * 2, at, 0.2, 0.035 * v, "triangle", m); };
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 12) % 8, p = i % 12, calma = modo === "calma", casi = modo === "casi", dur = casi ? 0.108 : calma ? 0.168 : 0.13, n = CANTO[c][p], v = Math.floor(i / 96) % 2;
  if (p % 6 === 0) nota(hz(BAJO[c] - (p ? 5 : 0)), at, dur * 3, 0.24, "triangle", m); if (casi && p % 3 === 0) nota(hz(BAJO[c] - 12), at, dur * 1.4, 0.13, "sawtooth", m);
  if (p % 6 === 2 || p % 6 === 4) ACORDE[c].forEach((x, k) => nota(hz(x), at + k * 0.006, dur * 0.9, calma ? 0.022 : 0.03, "triangle", m));
  if (n && !(calma && c % 2 && !v)) { celesta(n, at, 1, m); if (v || casi) celesta(n + 12, at, 0.35, m); }
  if (!calma) { if (p % 6 === 0) nota(96, at, 0.12, 0.3, "sine", m, 46); if (p % 6 === 3) soplo(at, 0.08, 0.1, 2300, 1100, m); if (p % 2 === 0) soplo(at, 0.03, 0.045, 7800, 6200, m); if (casi && p % 3 === 1) soplo(at, 0.04, 0.07, 4200, 2400, m); } else if (p % 6 === 0) soplo(at, 0.05, 0.03, 5200, 3000, m);
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo || v < 0.03) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "salta") { nota(320, t, 0.14, 0.15 * v, "sine", undefined, 640); soplo(t, 0.09, 0.08 * v, 800, 1900); }
  if (name === "pisa") { nota(140, t, 0.13, 0.3 * v, "sine", undefined, 58); soplo(t, 0.09, 0.15 * v, 1200, 300); }
  if (name === "bota") { nota(170, t, 0.32, 0.32 * v, "sine", undefined, 760); nota(340, t + 0.02, 0.26, 0.1 * v, "triangle", undefined, 1200); soplo(t, 0.3, 0.14 * v, 500, 2400); }
  if (name === "clava") { soplo(t, 0.26, 0.24 * v, 700, 3000); nota(520, t, 0.2, 0.12 * v, "sine", undefined, 260); }
  if (name === "agarra") { soplo(t, 0.06, 0.3 * v, 2400, 700); nota(240, t, 0.14, 0.3 * v, "triangle", undefined, 420); nota(hz(67), t + 0.05, 0.12, 0.1 * v, "square"); }
  if (name === "jala") { soplo(t, 0.24, 0.3 * v, 500, 2600); nota(620, t, 0.26, 0.24 * v, "triangle", undefined, 150); nota(120, t + 0.12, 0.16, 0.34 * v, "sine", undefined, 52); }
  if (name === "falla") soplo(t, 0.1, 0.14 * v, 1500, 500);
  if (name === "pega") { soplo(t, 0.09, 0.42 * v, 2600, 500); nota(190, t, 0.18, 0.44 * v, "sine", undefined, 54); nota(820, t + 0.03, 0.22, 0.09 * v, "triangle", undefined, 380); }
  if (name === "puno") { soplo(t, 0.14, 0.5 * v, 3200, 300); nota(120, t, 0.3, 0.55 * v, "sine", undefined, 36); nota(900, t, 0.08, 0.12 * v, "square", undefined, 240); }
  if (name === "golpazo") { soplo(t, 0.12, 0.22 * v, 1700, 300); nota(92, t, 0.16, 0.26 * v, "sine", undefined, 44); }
  if (name === "traga") { [0, 0.12, 0.26].forEach((d, k) => nota(260 - k * 50, t + d, 0.17, 0.26 * v, "sine", undefined, 90 - k * 12)); soplo(t, 0.5, 0.26 * v, 900, 140); }
  if (name === "llega") { up([72, 76, 79, 84, 88, 91], 0.06, 0.45, 0.15); up([84, 0, 91, 0, 96], 0.09, 0.4, 0.06, "square"); }
  if (name === "bandera") { up([79, 84, 88, 91], 0.055, 0.34, 0.14); up([0, 91, 0, 96], 0.055, 0.3, 0.05, "square"); }
  if (name === "come") { soplo(t, 0.05, 0.2 * v, 1500, 500); soplo(t + 0.09, 0.05, 0.16 * v, 1200, 420); }
  if (name === "susto") { up([91, 0, 90], 0.09, 0.3, 0.16, "square"); nota(300, t, 0.3, 0.12 * v, "sawtooth", undefined, 900); }
  if (name === "enojo") { nota(70, t, 1.2, 0.5 * v, "sine", undefined, 34); soplo(t, 0.9, 0.34 * v, 260, 1500); up([48, 47, 48], 0.14, 0.7, 0.16, "sawtooth"); }
  if (name === "entra") up([74, 79], 0.07, 0.2, 0.12); if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square"); if (name === "ya") up([79, 83, 91], 0.06, 0.34, 0.16, "square");
  if (name === "fin") { nota(82, t, 0.9, 0.4, "sine", undefined, 38); up([72, 75, 79, 84], 0.09, 0.5, 0.15, "square"); }
  if (name === "gana") { up([72, 76, 79, 84, 0, 83, 84, 88, 91, 96], 0.11, 0.7, 0.16); up([48, 0, 55, 0, 60, 0, 55, 0, 60], 0.11, 0.5, 0.12); for (let i = 0; i < 16; i++) nota(hz(96 + [0, 4, 7, 12][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.045); }
}
