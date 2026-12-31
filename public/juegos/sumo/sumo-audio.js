// «El sumo de Wano»: tambores taiko, flauta y shamisen, y las tablillas de madera (hyoshigi) que se apuran mientras apuntan. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en escala miyako-bushi: re – mi♭ – sol – la – si♭ (8 corcheas por compás, 12 compases)
const CANTO = [
  [74, 0, 0, 75, 74, 0, 70, 0], [69, 0, 70, 69, 67, 0, 0, 0], [67, 0, 69, 70, 74, 0, 75, 0], [74, 0, 0, 0, 0, 0, 69, 70],
  [74, 0, 79, 0, 81, 0, 82, 81], [79, 0, 0, 75, 74, 0, 0, 0], [75, 74, 70, 0, 69, 0, 67, 0], [62, 0, 0, 0, 67, 69, 70, 0],
  [74, 74, 0, 75, 74, 70, 69, 0], [70, 70, 0, 74, 70, 69, 67, 0], [69, 0, 70, 0, 74, 75, 79, 81], [82, 0, 81, 79, 74, 0, 0, 0],
];
const BAJO = [38, 43, 43, 38, 38, 43, 39, 38, 38, 43, 45, 38], TAIKO = [3, 0, 1, 1, 2, 0, 1, 0], TAIKO2 = [3, 0, 2, 1, 2, 1, 3, 2];
let beat = 0, modo = "calma", prisa = 0;
/** "calma" (esperando, entrada, podio) | "apunta" (todos escogen: tambor bajito y tablillas) | "nada". */
export const ponte = (m) => (modo = m);
/** 0 → 1: se acaba el tiempo para apuntar. */
export const apura = (k) => (prisa = k);
const cuerda = (n, at, len, v, out) => { nota(hz(n), at, len, v, "sawtooth", out, hz(n) * 0.995); nota(hz(n) * 2, at, len * 0.35, v * 0.5, "square", out); soplo(at, 0.015, v * 0.7, 3200, 2400, out); };
const flauta = (n, at, len, v, out) => { nota(hz(n), at, len, v, "sine", out); nota(hz(n) * 2.001, at, len * 0.8, v * 0.16, "triangle", out); soplo(at, len * 0.4, v * 0.22, hz(n) * 2, hz(n) * 1.6, out); };
const taiko = (at, k, out) => { nota(k > 2 ? 104 : k > 1 ? 128 : 172, at, 0.26 + k * 0.05, 0.15 * k, "sine", out, k > 2 ? 46 : 62); soplo(at, 0.05, 0.05 * k, 900, 260, out); }, tabla = (at, v, out) => { nota(1480, at, 0.05, v, "square", out, 1180); nota(2230, at, 0.035, v * 0.6, "triangle", out); soplo(at, 0.02, v * 0.8, 4200, 2600, out); };
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 8) % 12, p = i % 8;
  if (modo === "apunta") { const dur = 0.2 - prisa * 0.07; if (p % 4 === 0) taiko(at, 2 + (prisa > 0.6 ? 1 : 0), m); if (p % 4 === 1) taiko(at, 1, m); if (prisa > 0.45 ? p % 2 === 0 || prisa > 0.8 : p === 0) tabla(at, 0.05 + prisa * 0.07, m); if (p === 0) cuerda(BAJO[c], at, 0.5, 0.05, m); return dur; }
  const dur = 0.205, n = CANTO[c][p]; if (TAIKO[p] && (c > 3 || p % 4 === 0)) taiko(at, (c % 4 === 3 ? TAIKO2 : TAIKO)[p] * 0.72, m); if (p === 0 || p === 5) cuerda(BAJO[c] + (p ? 12 : 0), at, 0.42, 0.055, m); if (n) { c < 4 || c > 7 ? flauta(n, at, dur * 2.2, 0.12, m) : cuerda(n, at, dur * 1.6, 0.05, m); }
  if (p === 4 && c % 2) tabla(at, 0.04, m); return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, pica = (list, gap, len, vol) => list.forEach((n, i) => n && cuerda(n, t + i * gap, len, vol * v)), sopla = (list, gap, len, vol) => list.forEach((n, i) => n && flauta(n, t + i * gap, len, vol * v));
  if (name === "apunta") nota(560, t, 0.05, 0.07 * v, "triangle", undefined, 840);
  if (name === "listos") { tabla(t, 0.22 * v); tabla(t + 0.2, 0.26 * v); tabla(t + 0.36, 0.3 * v); }
  if (name === "salen") { taiko(t, 4 * v); soplo(t, 0.5, 0.42 * v, 400, 3600); nota(170, t, 0.34, 0.2 * v, "sawtooth", undefined, 420); }
  if (name === "golpe") { nota(150, t, 0.24, 0.62 * v, "sine", undefined, 48); soplo(t, 0.09, 0.55 * v, 2600, 500); nota(320, t, 0.07, 0.22 * v, "square", undefined, 130); }
  if (name === "golpazo") { nota(120, t, 0.5, 0.8 * v, "sine", undefined, 34); soplo(t, 0.16, 0.7 * v, 3800, 380); nota(260, t, 0.1, 0.3 * v, "square", undefined, 90); tabla(t, 0.2 * v); }
  if (name === "vuela") { nota(340, t, 0.62, 0.14 * v, "triangle", undefined, 1240); soplo(t, 0.6, 0.2 * v, 900, 4400); }
  if (name === "cae") { nota(620, t, 0.55, 0.13 * v, "triangle", undefined, 150); nota(88, t + 0.5, 0.22, 0.45 * v, "sine", undefined, 42); soplo(t + 0.5, 0.18, 0.3 * v, 800, 200); }
  if (name === "cruje") { for (let i = 0; i < 9; i++) soplo(t + i * 0.045 + (i % 3) * 0.02, 0.05, (0.12 + (i % 4) * 0.05) * v, 900 - i * 40, 260); }
  if (name === "derrumbe") { nota(74, t, 0.9, 0.55 * v, "sine", undefined, 32); soplo(t, 0.9, 0.5 * v, 700, 110); for (let i = 0; i < 12; i++) nota(200 - i * 9, t + 0.08 + i * 0.055, 0.09, 0.14 * v, "square", undefined, 70); }
  if (name === "publico") { soplo(t, 1.3, 0.17 * v, 700, 2000); soplo(t + 0.15, 1.1, 0.12 * v, 1500, 800); for (let i = 0; i < 7; i++) nota(230 + ((i * 97) % 220), t + i * 0.06, 0.8, 0.022 * v, "sawtooth", undefined, 360 + ((i * 61) % 160)); }
  if (name === "uuh") { soplo(t, 0.7, 0.13 * v, 1100, 480); for (let i = 0; i < 5; i++) nota(300 + i * 34, t + i * 0.03, 0.6, 0.022 * v, "sawtooth", undefined, 190 + i * 20); }
  if (name === "panza") { nota(112, t, 0.2, 0.6 * v, "sine", undefined, 66); soplo(t, 0.05, 0.3 * v, 1400, 500); }
  if (name === "pisa") { taiko(t, 3 * v); soplo(t, 0.12, 0.2 * v, 500, 140); } if (name === "sal") soplo(t, 0.22, 0.09 * v, 6500, 3800);
  if (name === "risa") for (let i = 0; i < 6; i++) { const f = 168 - (i % 2) * 26 + (i < 3 ? i * 8 : (6 - i) * 7); nota(f, t + i * 0.16, 0.14, 0.2 * v, "sawtooth", undefined, f * 0.72); nota(f * 1.5, t + i * 0.16, 0.1, 0.05 * v, "square", undefined, f); }
  if (name === "redoble") { for (let i = 0; i < 14; i++) taiko(t + i * 0.075 - i * i * 0.0014, 1 + i * 0.16); taiko(t + 0.92, 4); tabla(t + 0.92, 0.25); }
  if (name === "regresa") pica([62, 67, 74], 0.06, 0.3, 0.07); if (name === "entra") sopla([74, 79], 0.08, 0.24, 0.15); if (name === "punto") sopla([79, 82, 86], 0.055, 0.28, 0.17); if (name === "no") nota(180, t, 0.09, 0.1 * v, "square", undefined, 120);
  if (name === "cuenta") { taiko(t, 2.4); tabla(t, 0.12); } if (name === "ronda") { taiko(t, 3); taiko(t + 0.16, 2); taiko(t + 0.26, 3); pica([62, 67, 69, 74], 0.06, 0.4, 0.07); } if (name === "fin") { taiko(t, 4); sopla([62, 67, 69, 74, 79, 81, 86], 0.07, 0.6, 0.18); }
  if (name === "gana") { sopla([62, 67, 69, 74, 0, 69, 74, 75, 79, 86], 0.12, 0.6, 0.2); for (let i = 0; i < 12; i++) taiko(t + i * 0.12, i % 3 ? 1.4 : 3); for (let i = 0; i < 12; i++) nota(hz(86 + [0, 1, 5, 7][i % 4]), t + 1.2 + i * 0.07, 0.3, 0.05); }
}
