// «El hielo de Aokiji»: música de mar helado (cajita de música, contratiempos y viento) que se apura cuando sale el sol. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en la mayor con toques lidios (16 semicorcheas por compás, 8 compases)
const CANTO = [
  [81, 0, 85, 0, 88, 0, 85, 0, 87, 0, 85, 0, 81, 0, 0, 0], [80, 0, 83, 0, 88, 0, 83, 0, 85, 0, 83, 0, 80, 0, 0, 0], [78, 0, 81, 0, 85, 0, 88, 0, 87, 0, 0, 85, 81, 0, 0, 0], [80, 0, 81, 0, 83, 0, 85, 0, 87, 0, 88, 0, 0, 0, 76, 80],
  [93, 0, 0, 92, 88, 0, 85, 0, 87, 0, 88, 0, 85, 0, 0, 0], [92, 0, 0, 90, 88, 0, 83, 0, 85, 0, 87, 0, 83, 0, 0, 0], [90, 0, 88, 0, 85, 0, 81, 0, 83, 0, 85, 0, 87, 0, 85, 0], [88, 87, 85, 0, 83, 85, 87, 0, 88, 0, 92, 0, 93, 0, 0, 0],
];
const BAJO = [45, 40, 42, 40, 45, 40, 38, 40], ACORDE = [[57, 61, 64], [56, 59, 64], [57, 61, 66], [56, 59, 64], [57, 61, 64], [56, 59, 64], [57, 62, 66], [56, 59, 64]];
let beat = 0, modo = "calma", prisa = 0;
/** "calma" (esperando, entrada, podio) | "hielo" (la ronda) | "sol" (ya se derrite, y el desempate) | "nada". `corre(k)` 0–1 = qué tan rápido. */
export const ponte = (m) => (modo = m), corre = (k) => (prisa = k);
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 16) % 8, p = i % 16, calma = modo === "calma", sol = modo === "sol", dur = (calma ? 0.15 : sol ? 0.116 : 0.128) * (1 - (calma ? 0 : prisa) * 0.16), n = CANTO[c][p], v = Math.floor(i / 128) % 2;
  if (n) { nota(hz(n), at, 0.5, 0.075, "triangle", m); nota(hz(n + 12), at, 0.26, 0.028, "sine", m); nota(hz(n) * 3, at, 0.07, 0.012, "sine", m); if ((v || sol) && !calma) nota(hz(n - 12), at, dur * 1.4, 0.035, "square", m); }
  if (p % 8 === 0 || (!calma && (p === 6 || p === 11))) { nota(hz(BAJO[c]), at, dur * (calma ? 6 : 2.2), 0.2, "triangle", m); }
  if (calma) { if (p === 0) for (const a of ACORDE[c]) nota(hz(a), at, dur * 14, 0.026, "sine", m); if (p % 16 === 8) soplo(at, 1.4, 0.03, 500, 1500, m); return dur; }
  if (p % 4 === 2) for (const a of ACORDE[c]) nota(hz(a), at, 0.09, 0.032, "square", m); if (p % 8 === 0) nota(120, at, 0.15, 0.32, "sine", m, 48); if (p % 8 === 4) soplo(at, 0.09, 0.14, 2400, 1500, m); if (p % 2 === 0) soplo(at, 0.026, 0.045, 9000, 7600, m); if (sol && p % 4 === 3) soplo(at, 0.05, 0.08, 6400, 3000, m);
  return dur;
});
export function efecto(name, v = 1, k = 0) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  /** Vidrio: varias notitas agudas que no son de la escala. */
  const vidrio = (n, vol, de = 0) => { for (let i = 0; i < n; i++) nota(2100 + Math.random() * 3400, t + de + i * 0.021 + Math.random() * 0.018, 0.1 + Math.random() * 0.12, vol * v * (0.5 + Math.random() * 0.6), "sine"); };
  if (name === "pisa") { nota(1500 + Math.random() * 500, t, 0.045, 0.05 * v, "triangle", undefined, 900); soplo(t, 0.03, 0.07 * v, 5200, 3000); }
  if (name === "grieta") { soplo(t, 0.05, 0.17 * v, 3200 + k * 2600, 1700); nota(620 + k * 760, t, 0.06, 0.1 * v, "square", undefined, 300 + k * 300); soplo(t + 0.045, 0.035, 0.11 * v, 5200, 2600); }
  if (name === "truena") { soplo(t, 0.13, 0.34 * v, 4600, 900); nota(240, t, 0.13, 0.26 * v, "triangle", undefined, 70); vidrio(5, 0.045, 0.02); }
  if (name === "brinca") { nota(300, t, 0.16, 0.19 * v, "triangle", undefined, 760); nota(150, t, 0.1, 0.13 * v, "sine", undefined, 300); soplo(t, 0.08, 0.07 * v, 1200, 3000); }
  if (name === "lanza") { soplo(t, 0.26, 0.32 * v, 900, 4600); nota(480, t, 0.2, 0.17 * v, "triangle", undefined, 1350); nota(960, t + 0.02, 0.16, 0.06 * v, "square", undefined, 2100); }
  if (name === "cae") { nota(150, t, 0.13, 0.2 * v, "sine", undefined, 66); soplo(t, 0.07, 0.13 * v, 2600, 900); }
  if (name === "panza") { nota(120, t, 0.2, 0.44 * v, "sine", undefined, 44); soplo(t, 0.12, 0.34 * v, 2200, 380); soplo(t + 0.05, 0.3, 0.16 * v, 5200, 2200); vidrio(3, 0.03, 0.02); }
  if (name === "baja") { soplo(t, 0.6, 0.3 * v, 3000, 420); nota(760, t, 0.56, 0.12 * v, "sine", undefined, 240); }
  if (name === "agua") { soplo(t, 0.5, 0.46 * v, 1500, 260); nota(300, t, 0.3, 0.3 * v, "sine", undefined, 70); for (let i = 0; i < 5; i++) nota(420 + Math.random() * 520, t + 0.16 + i * 0.055, 0.07, 0.07 * v, "sine", undefined, 900); }
  if (name === "congela") { soplo(t, 0.5, 0.2 * v, 2400, 8800); [88, 92, 95, 100].forEach((n, i) => nota(hz(n), t + i * 0.05, 0.4, 0.075 * v, "sine")); vidrio(6, 0.035, 0.1); }
  if (name === "mar") { soplo(t, 1.5, 0.42 * v, 500, 6200); nota(70, t, 1.2, 0.4 * v, "sine", undefined, 38); for (let i = 0; i < 14; i++) nota(hz([81, 85, 88, 92, 93, 97][i % 6] + (i > 6 ? 12 : 0)), t + i * 0.055, 0.5, 0.055 * v, "sine"); vidrio(10, 0.03, 0.3); }
  if (name === "sol") { [81, 85, 88, 93, 97].forEach((n, i) => { nota(hz(n), t + i * 0.13, 1.4, 0.12 * v, "sine"); nota(hz(n) * 2.76, t + i * 0.13, 0.5, 0.025 * v, "sine"); }); soplo(t, 1.4, 0.1 * v, 700, 3600); }
  if (name === "anillo") { nota(66, t, 0.6, 0.42 * v, "sine", undefined, 30); soplo(t, 0.5, 0.3 * v, 1500, 240); soplo(t + 0.12, 0.3, 0.2 * v, 4200, 900); vidrio(6, 0.03, 0.04); }
  if (name === "bostezo") { nota(190, t, 0.9, 0.13, "sawtooth", undefined, 118); nota(382, t + 0.02, 0.85, 0.05, "triangle", undefined, 236); soplo(t, 0.9, 0.07, 700, 300); }
  if (name === "timbre") for (const d of [0, 0.17]) { nota(2350, t + d, 0.34, 0.1 * v, "sine"); nota(3140, t + d, 0.2, 0.05 * v, "sine"); }
  if (name === "punto") up([88, 95], 0.055, 0.17, 0.1, "square"); if (name === "cuenta") nota(hz(76), t, 0.16, 0.2, "square"); if (name === "ya") up([76, 83, 88], 0.06, 0.34, 0.16, "square"); if (name === "quedan") up([64, 0, 64, 0, 71, 76], 0.075, 0.26, 0.13, "square"); if (name === "entra") up([81, 88], 0.07, 0.2, 0.12);
  if (name === "fin") { for (let i = 0; i < 3; i++) nota(784, t + i * 0.18, 0.15, 0.16, "square"); nota(1175, t + 0.54, 0.6, 0.15, "square"); }
  if (name === "gana") { up([81, 85, 88, 93, 0, 88, 93, 97, 100, 105], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(93 + [0, 4, 7, 11][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.05); }
}
