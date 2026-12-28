// «Cacería en Thriller Bark»: un órgano embrujado a paso de vals que se va apurando, y los tiros, chillidos, oro, bombas y truenos. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en la menor, en tres: UM-pa-pa
const TUNE = [76, 0, 0, 0, 77, 76, 72, 0, 0, 0, 0, 0, 71, 0, 0, 0, 72, 74, 69, 0, 0, 0, 0, 0, 74, 0, 0, 0, 76, 74, 71, 0, 0, 0, 68, 0, 69, 0, 72, 0, 76, 0, 81, 0, 0, 0, 0, 0, 81, 0, 0, 80, 81, 0, 77, 0, 0, 0, 74, 0, 79, 0, 0, 77, 76, 0, 72, 0, 0, 0, 69, 0, 77, 0, 76, 0, 74, 0, 71, 0, 72, 0, 68, 0, 69, 0, 0, 0, 0, 0, 69, 0, 0, 0, 0, 0];
const BASS = [45, 45, 40, 45, 38, 40, 45, 45, 41, 45, 40, 41, 43, 45, 38, 40, 45, 45].slice(0, 16), ACORDE = [[60, 64, 69], [60, 64, 69], [59, 62, 68], [60, 64, 69], [57, 62, 65], [59, 62, 68], [60, 64, 69], [60, 64, 69], [57, 60, 65], [57, 62, 65], [59, 62, 67], [60, 64, 67], [57, 62, 65], [59, 64, 68], [60, 64, 69], [60, 64, 69]];
let beat = 0, prisa = 0, modo = "caza";
/** Cada oleada va más rápido (0–1). `modo`: "caza" | "calma" (entre oleadas) | "gigante" | "nada". */
export const tension = (k) => (prisa = Math.min(1, Math.max(0, k))), ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.12; const m = s.musica, i = beat++, q = i % 96, compas = Math.floor(q / 6), paso = q % 6, dur = (modo === "gigante" ? 0.112 : modo === "calma" ? 0.17 : 0.158 - prisa * 0.036), n = TUNE[q], c = ACORDE[compas % 16], alto = Math.floor(i / 96) % 2;
  if (paso === 0) { const b = BASS[compas % 16]; nota(hz(b), at, dur * 1.8, 0.27, "triangle", m); nota(hz(b - 12), at, dur * 2.4, 0.12, "sine", m); if (modo !== "calma") nota(84, at, 0.13, 0.32, "sine", m, 42); }
  if (paso === 2 || paso === 4) { c.forEach((x) => { nota(hz(x), at, dur * 0.9, 0.028, "sawtooth", m); nota(hz(x + 12), at, dur * 0.7, 0.012, "square", m); }); soplo(at, 0.035, 0.07, 5600, 3600, m); }
  if (n) for (const [k, v, t] of [[0, 0.06, "square"], [12, 0.036, "triangle"], [alto ? 7 : 19, 0.012, "sine"]]) nota(hz(n + k), at, dur * 1.9, v, t, m); // el órgano: la misma nota en varios tubos
  if (modo === "gigante" && paso % 2) { nota(hz(BASS[compas % 16] + 12), at, 0.07, 0.07, "sawtooth", m); soplo(at, 0.03, 0.06, 7000, 5200, m); }
  if (prisa > 0.45 && paso === 3) soplo(at, 0.07, 0.13, 1500, 800, m);
  return dur;
});
const ESCALA = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
export function efecto(name, v = 0) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "tiro") { nota(330, t, 0.07, 0.13, "triangle", undefined, 880); soplo(t, 0.05, 0.13, 2400, 5200); }
  if (name === "ajeno") { nota(300, t, 0.05, 0.03, "triangle", undefined, 700); }
  if (name === "vacio") { nota(150, t, 0.05, 0.08, "square", undefined, 110); }
  if (name === "falla") { soplo(t + 0.03, 0.12, 0.1, 1500, 500); nota(210, t + 0.03, 0.12, 0.06, "sine", undefined, 120); }
  if (name === "pega") { const n = 72 + ESCALA[Math.min(10, v)]; soplo(t, 0.05, 0.24, 3200, 900); nota(hz(n), t, 0.13, 0.17, "square"); nota(hz(n + 12), t + 0.045, 0.15, 0.1, "triangle"); nota(1900, t, 0.09, 0.05, "sine", undefined, 900); }
  if (name === "pegan") { soplo(t, 0.05, 0.07, 2600, 900); nota(1500, t, 0.07, 0.022, "sine", undefined, 800); }
  if (name === "oro") { soplo(t, 0.06, 0.26, 4200, 1500); up([84, 88, 91, 96, 100], 0.05, 0.42, 0.13, "triangle"); up([96, 100, 103, 108], 0.05, 0.3, 0.05, "sine"); }
  if (name === "oroajeno") up([84, 88, 91], 0.05, 0.25, 0.045);
  if (name === "carga") { for (let i = 0; i < 7; i++) nota(600 + i * 190, t + i * 0.028, 0.06, 0.09, "sawtooth"); up([79, 86], 0.09, 0.22, 0.13, "square"); }
  if (name === "apunta") up([74, 81], 0.07, 0.12, 0.12, "square");
  if (name === "trueno") { soplo(t, 0.09, 0.62, 7000, 2400); soplo(t + 0.03, 1.1, 0.5, 900, 90); nota(96, t, 0.9, 0.5, "sawtooth", undefined, 32); nota(2100, t, 0.12, 0.13, "square", undefined, 260); }
  if (name === "silba") nota(1900, t, 0.38, 0.06, "sine", undefined, 420);
  if (name === "bomba") { nota(140, t, 0.8, 0.6, "sine", undefined, 30); soplo(t, 0.2, 0.5, 4600, 900); soplo(t + 0.04, 0.8, 0.36, 800, 80); up([64, 60, 55], 0.12, 0.24, 0.1, "square"); }
  if (name === "bombajena") { nota(120, t, 0.4, 0.16, "sine", undefined, 40); soplo(t, 0.25, 0.12, 2600, 300); }
  if (name === "fantasma") { nota(560, t, 0.75, 0.1, "sine", undefined, 860); nota(590, t + 0.1, 0.8, 0.07, "sine", undefined, 300); up([67, 65, 63, 60], 0.17, 0.3, 0.08); }
  if (name === "robo") { nota(hz(70), t, 0.1, 0.13, "square"); nota(hz(64), t + 0.1, 0.2, 0.13, "square"); }
  if (name === "listo") nota(hz(93), t, 0.05, 0.045, "sine");
  if (name === "bandada") for (let i = 0; i < 9; i++) { nota(1500 + ((i * 317) % 900), t + i * 0.05, 0.09, 0.035, "sine", undefined, 900 + ((i * 211) % 500)); soplo(t + i * 0.06, 0.05, 0.07, 900, 400); }
  if (name === "risa") for (let i = 0; i < 6; i++) { nota(170 - i * 7, t + i * 0.15, 0.13, 0.2, "sawtooth", undefined, 120 - i * 5); nota(85 - i * 3, t + i * 0.15, 0.13, 0.14, "square"); }
  if (name === "horo") for (let i = 0; i < 6; i++) nota(hz(i % 2 ? 79 : 84), t + i * 0.13, 0.12, 0.11, "triangle", undefined, hz(i % 2 ? 76 : 81));
  if (name === "campana") for (const [k, w] of [[1, 0.2], [2.01, 0.1], [2.76, 0.07], [5.4, 0.03]]) nota(147 * k, t, 2.4 / k ** 0.4, w, "sine");
  if (name === "gigante") { nota(62, t, 1.4, 0.42, "sawtooth", undefined, 124); soplo(t, 1.3, 0.2, 200, 1800); up([57, 60, 64, 69, 72, 76, 81], 0.09, 0.8, 0.12, "sawtooth"); }
  if (name === "cae") { soplo(t, 0.3, 0.6, 5200, 500); nota(110, t, 1.1, 0.5, "sine", undefined, 30); up([81, 85, 88, 93, 97, 100], 0.07, 0.6, 0.13); for (let i = 0; i < 16; i++) nota(hz(96 + ESCALA[(i * 3) % 8]), t + 0.25 + i * 0.05, 0.25, 0.045); }
  if (name === "salta") { nota(320, t, 0.12, 0.11, "triangle", undefined, 690); soplo(t, 0.06, 0.05, 900, 2400); }
  if (name === "regresa") { nota(900, t, 0.35, 0.09, "sine", undefined, 260); soplo(t + 0.33, 0.1, 0.24, 500, 180); }
  if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square");
  if (name === "ya") up([81, 86], 0.05, 0.3, 0.17, "square");
  if (name === "entra") up([74, 81], 0.08, 0.25, 0.14);
  if (name === "gana") { up([57, 61, 64, 69, 0, 64, 69, 73, 76, 81, 85], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(93 + [0, 4, 7, 12][i % 4]), t + 1.1 + i * 0.06, 0.3, 0.05); }
}
