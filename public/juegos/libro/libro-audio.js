// «El libro de Mont-d'Or»: un vals travieso de fiesta de té (sol menor, clavecín y campanitas) que se acelera con las páginas, y los ruidos del libro. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en sol menor, compás de 3/4 (12 semicorcheas por compás, 8 compases)
const CANTO = [
  [74, 0, 79, 0, 82, 0, 81, 0, 79, 0, 78, 0], [79, 0, 0, 0, 74, 0, 70, 0, 0, 0, 74, 0], [75, 0, 79, 0, 84, 0, 82, 0, 81, 0, 79, 0], [81, 0, 0, 0, 78, 0, 74, 0, 0, 0, 0, 0],
  [82, 0, 81, 82, 86, 0, 82, 0, 79, 0, 82, 0], [84, 0, 82, 84, 87, 0, 84, 0, 79, 0, 75, 0], [74, 0, 78, 0, 81, 0, 84, 0, 82, 81, 79, 78], [79, 0, 82, 0, 86, 0, 91, 0, 0, 0, 0, 0],
];
const BAJO = [43, 43, 48, 38, 43, 48, 38, 43], ACORDE = [[58, 62], [58, 62], [60, 63], [57, 60], [58, 62], [60, 63], [57, 60], [58, 62]];
let beat = 0, modo = "calma", prisa = 0;
/** "calma" (esperando, entrada) | "libro" (el libro) | "ultimo" (el que vale doble y el desempate) | "nada". `corre(k)` 0–1 = qué tan rápido. */
export const ponte = (m) => (modo = m), corre = (k) => (prisa = k);
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 12) % 8, p = i % 12, calma = modo === "calma", ultimo = modo === "ultimo", dur = (calma ? 0.128 : ultimo ? 0.104 : 0.114) * (1 - (calma ? 0 : prisa) * 0.32), n = CANTO[c][p], v = Math.floor(i / 96) % 2;
  if (n) { nota(hz(n), at, dur * 1.7, 0.05, "square", m); nota(hz(n) * 1.005, at, dur * 1.2, 0.035, "sawtooth", m); nota(hz(n + 12), at, dur * 2.6, v || ultimo ? 0.05 : 0.026, "sine", m); if (ultimo) nota(hz(n - 12), at, dur * 1.3, 0.035, "triangle", m); }
  if (p === 0) { nota(hz(BAJO[c]), at, dur * 3, 0.26, "triangle", m); nota(hz(BAJO[c] + 12), at, dur * 1.4, 0.05, "square", m); if (!calma) nota(118, at, 0.13, 0.26, "sine", m, 52); }
  if (p === 4 || p === 8) { for (const a of ACORDE[c]) { nota(hz(a), at, dur * 1.2, 0.055, "triangle", m); nota(hz(a + 12), at, dur * 0.8, 0.022, "square", m); } soplo(at, 0.04, calma ? 0.035 : 0.075, 3600, 2200, m); }
  if (!calma && p % 2 === 0) soplo(at, 0.022, 0.035, 8800, 7200, m); if (ultimo && p % 4 === 2) soplo(at, 0.05, 0.06, 5200, 2600, m); return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "cruje") { for (let i = 0; i < 5; i++) nota(168 + i * 17 + Math.random() * 14, t + i * 0.055, 0.05, 0.05 * v, "sawtooth", undefined, 130 + i * 12); soplo(t, 0.34, 0.1 * v, 620, 1500); }
  if (name === "viene") { soplo(t, 0.42, 0.34 * v, 380, 3000); nota(92, t, 0.4, 0.16 * v, "sine", undefined, 210); }
  if (name === "cae") { nota(108, t, 0.42, 0.66 * v, "sine", undefined, 31); nota(210, t, 0.09, 0.26 * v, "square", undefined, 60); soplo(t, 0.2, 0.62 * v, 3200, 190); soplo(t + 0.05, 0.36, 0.2 * v, 900, 160); }
  if (name === "aplasta") { nota(520, t, 0.13, 0.26 * v, "square", undefined, 90); nota(170, t, 0.2, 0.36 * v, "sine", undefined, 46); soplo(t, 0.12, 0.34 * v, 2600, 360); }
  if (name === "sello") { nota(140, t, 0.1, 0.42 * v, "square", undefined, 56); soplo(t, 0.07, 0.3 * v, 1800, 420); nota(1240, t + 0.02, 0.26, 0.1 * v, "square", undefined, 1190); nota(1870, t + 0.02, 0.2, 0.06 * v, "square"); } // la reja
  if (name === "teatrapa") { nota(700, t, 0.5, 0.2, "sawtooth", undefined, 80); nota(74, t, 0.7, 0.5, "sine", undefined, 28); soplo(t, 0.5, 0.4, 2800, 200); up([67, 66, 63, 58], 0.16, 0.3, 0.13, "square"); }
  if (name === "salvo") up([86, 91], 0.05, 0.16, 0.09, "square"); if (name === "uf") up([79, 86, 91], 0.045, 0.15, 0.11, "square");
  if (name === "aire") { soplo(t, 0.12, 0.17 * v, 900, 2600); nota(210, t, 0.11, 0.07 * v, "triangle", undefined, 480); }
  if (name === "empuja") { soplo(t, 0.07, 0.5 * v, 3200, 500); nota(180, t, 0.17, 0.5 * v, "sine", undefined, 54); nota(640, t, 0.06, 0.12 * v, "square", undefined, 190); }
  if (name === "malo") [62, 65, 61, 58].forEach((n, i) => nota(hz(n), t + 0.1 + i * 0.085, 0.13, 0.13 * v, "square"));
  if (name === "punto") up([86, 94], 0.055, 0.15, 0.1, "square");
  if (name === "abre") { nota(66, t, 0.9, 0.3 * v, "sine", undefined, 112); soplo(t, 1, 0.3 * v, 240, 1900); for (let i = 0; i < 9; i++) soplo(t + 0.34 + i * 0.06, 0.05, 0.12 * v, 2400, 4600); }
  if (name === "topa") { nota(96, t, 0.3, 0.5 * v, "sine", undefined, 36); soplo(t, 0.22, 0.36 * v, 1500, 200); }
  if (name === "magia") up([79, 82, 86, 91, 94, 98], 0.05, 0.3, 0.07, "sine"); if (name === "llega") { nota(420, t, 0.12, 0.13 * v, "triangle", undefined, 180); soplo(t, 0.1, 0.13 * v, 1600, 500); }
  if (name === "risa") for (let i = 0; i < 6; i++) { nota(246 - (i % 2) * 30, t + i * 0.13, 0.1, 0.13, "sawtooth", undefined, 176); nota(492 - (i % 2) * 56, t + i * 0.13, 0.09, 0.05, "square", undefined, 372); }
  if (name === "arranca") { soplo(t, 0.3, 0.3 * v, 1400, 5200); soplo(t + 0.03, 0.2, 0.16 * v, 5200, 2600); }
  if (name === "entra") up([74, 82], 0.06, 0.16, 0.1); if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square"); if (name === "ya") up([74, 79, 86], 0.06, 0.34, 0.16, "square"); if (name === "ultimo") up([62, 0, 62, 0, 70, 74], 0.08, 0.3, 0.14, "sawtooth");
  if (name === "fin") { for (let i = 0; i < 3; i++) nota(784, t + i * 0.2, 0.16, 0.18, "square"); nota(1175, t + 0.6, 0.6, 0.16, "square"); }
  if (name === "gana") { up([74, 79, 82, 86, 0, 82, 86, 91, 94, 98], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(91 + [0, 3, 7, 12][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.05); }
}
