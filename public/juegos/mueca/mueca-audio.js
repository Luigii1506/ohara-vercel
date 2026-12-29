// «La cara de Mr. 2»: música de cabaret (piano saltarín, tuba y platillo), hule que rechina, el puf de la Mane Mane y el redoble de la calificación. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia, en sol: 4 vueltas de 16
const TUNE = [79, 0, 79, 81, 83, 0, 79, 0, 81, 0, 81, 83, 84, 0, 81, 0, 83, 0, 86, 0, 84, 83, 81, 0, 79, 81, 83, 81, 79, 0, 74, 0, 79, 0, 79, 81, 83, 0, 86, 0, 88, 0, 86, 84, 83, 0, 81, 0, 78, 81, 84, 81, 78, 0, 74, 78, 79, 0, 83, 0, 79, 0, 0, 0], BAJO = [43, 50, 43, 50, 45, 50, 38, 50, 43, 47, 48, 45, 38, 50, 43, 38], AC = [[59, 62, 67], [60, 62, 66], [60, 64, 67]];
let beat = 0, prisa = 0; export const apura = (k) => (prisa = k);
const caja = (at, vol, out) => { soplo(at, 0.05, vol, 2600, 1800, out); nota(210, at, 0.05, vol * 0.5, "triangle", out, 150); };
s.melodia((at) => {
  const i = beat++, m = s.musica, n = TUNE[i % 64], r = i % 4, paso = 0.158 - prisa * 0.034; if (n) { nota(hz(n), at, 0.13, 0.1, "square", m); nota(hz(n), at, 0.2, 0.11, "triangle", m); }
  if (r === 0) nota(hz(BAJO[(i >> 2) % 16]), at, 0.19, 0.34, "triangle", m); if (r === 2) { for (const k of AC[[0, 0, 1, 1, 0, 2, 1, 0][(i >> 3) % 8]]) nota(hz(k), at, 0.08, 0.06, "square", m); caja(at, 0.1, m); } if (i % 2) soplo(at, 0.02, 0.035, 8000, 9000, m); return paso;
});
export function efecto(name, v = 0) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "agarra") { nota(420, t, 0.06, 0.16, "sine", undefined, 620); soplo(t, 0.03, 0.1, 1800, 2600); }
  if (name === "jala") { const f = 260 + v * 520; nota(f, t, 0.085, 0.055, "sawtooth", undefined, f * 1.16); nota(f * 1.5, t, 0.07, 0.04, "sine", undefined, f * 1.8); }
  if (name === "suelta") { const f = 180 + v * 260; nota(f * 1.7, t, 0.09, 0.2, "sine", undefined, f); nota(f, t + 0.08, 0.1, 0.15, "sine", undefined, f * 1.5); nota(f * 1.35, t + 0.17, 0.12, 0.09, "sine", undefined, f); }
  if (name === "limpia") { nota(900, t, 0.2, 0.2, "sine", undefined, 160); soplo(t + 0.16, 0.07, 0.3, 1500, 500); nota(150, t + 0.16, 0.12, 0.3, "sine", undefined, 90); }
  if (name === "boing") { const f = [196, 220, 247, 262, 294, 330, 349, 392, 440][v % 9]; nota(f, t, 0.13, 0.22, "sine", undefined, f * 2.1); nota(f * 2, t + 0.12, 0.2, 0.14, "sine", undefined, f * 1.4); soplo(t, 0.05, 0.12, 900, 2400); }
  if (name === "puf") { soplo(t, 0.26, 0.42, 700, 2600); nota(130, t, 0.18, 0.4, "sine", undefined, 60); up([91, 95, 98, 103], 0.045, 0.22, 0.08); }
  if (name === "giro") { soplo(t, 0.45, 0.16, 600, 3600); up([74, 78, 81, 86], 0.09, 0.2, 0.1); }
  if (name === "teatro") { up([67, 71, 74, 79, 0, 74, 79, 83], 0.12, 0.42, 0.15); soplo(t, 0.7, 0.12, 5200, 8600); soplo(t + 0.96, 0.8, 0.16, 5200, 9000); }
  if (name === "mr2") { up([62, 67, 71], 0.17, 0.2, 0.15, "square"); up([74, 79, 83, 86], 0.02, 0.6, 0.11); caja(t, 0.2); caja(t + 0.17, 0.2); caja(t + 0.34, 0.26); }
  if (name === "ya") { up([79, 83, 86], 0.05, 0.3, 0.15, "square"); caja(t, 0.3); }
  if (name === "tic") { nota(v ? 1320 : 880, t, 0.06, 0.16, "square"); soplo(t, 0.02, 0.1, 5000, 6000); }
  if (name === "tiempo") { for (let k = 0; k < 16; k++) nota(k % 2 ? 2350 : 2120, t + k * 0.028, 0.035, 0.14, "square"); soplo(t, 0.45, 0.12, 5200, 6400); }
  if (name === "redoble") { for (let q = 0; q < v; q += 0.052) caja(t + q, 0.05 + (q / v) * 0.13); }
  if (name === "cifra") { up([79 + v, 86 + v], 0.055, 0.26, 0.17); soplo(t, 0.04, 0.16, 5000, 7000); }
  if (name === "mejor") { up([67, 71, 74, 79, 83, 86, 91], 0.07, 0.5, 0.16); soplo(t + 0.42, 0.6, 0.18, 5200, 9000); }
  if (name === "igualita") { up([79, 83, 86, 91, 95, 98, 103], 0.05, 0.55, 0.15); up([91, 95, 98, 103], 0.09, 0.6, 0.08); soplo(t, 0.7, 0.15, 2600, 9000); }
  if (name === "nada") { nota(hz(62), t, 0.22, 0.14, "sawtooth", undefined, hz(59)); nota(hz(57), t + 0.24, 0.45, 0.14, "sawtooth", undefined, hz(50)); }
  if (name === "mete") { nota(330, t, 0.16, 0.16, "sine", undefined, 760); up([65, 68, 71], 0.07, 0.12, 0.1, "square"); } // alguien se metió a una cara
  if (name === "manazo") { soplo(t, 0.05, 0.62, 5200, 900); nota(300, t, 0.09, 0.4, "triangle", undefined, 90); nota(980, t + 0.05, 0.22, 0.12, "sine", undefined, 260); }
  if (name === "malo") up([62, 65, 61, 58], 0.085, 0.13, 0.13, "square"); if (name === "nel") nota(190, t, 0.13, 0.14, "square", undefined, 150);
  if (name === "entra") up([79, 83], 0.08, 0.25, 0.14);
  if (name === "gana") { up([67, 0, 67, 71, 74, 0, 71, 74, 79, 0, 83, 86, 91], 0.11, 0.6, 0.16); up([79, 83, 86, 91], 0.02, 1.2, 0.05); for (let i = 0; i < 12; i++) nota(hz(98 + ((i * 5) % 14)), t + 1.45 + i * 0.07, 0.3, 0.05); soplo(t + 1.3, 0.9, 0.2, 5200, 9000); }
}
