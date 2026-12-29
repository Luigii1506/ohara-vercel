// «La estampida de los dugongos»: música de Alabasta (escala árabe, flauta y tambor darbuka) con el trote de la manada debajo, que crece con cuántos vienen. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en re, escala hijaz (16 semicorcheas por compás, 8 compases)
const CANTO = [
  [74, 0, 75, 78, 0, 75, 74, 0, 69, 0, 0, 74, 0, 75, 78, 0], [79, 0, 78, 75, 0, 78, 0, 75, 74, 0, 0, 0, 69, 0, 72, 0], [74, 0, 75, 78, 0, 79, 81, 0, 82, 0, 81, 79, 0, 78, 79, 0], [78, 0, 75, 0, 74, 0, 72, 0, 74, 0, 0, 0, 0, 0, 81, 82],
  [84, 0, 0, 82, 81, 0, 79, 0, 82, 0, 0, 81, 79, 0, 78, 0], [81, 0, 0, 79, 78, 0, 75, 0, 79, 0, 0, 78, 75, 0, 74, 0], [75, 0, 78, 79, 0, 81, 0, 82, 81, 79, 78, 0, 79, 78, 75, 0], [74, 0, 74, 75, 78, 0, 79, 81, 86, 0, 0, 0, 0, 0, 0, 0],
];
const BAJO = [38, 43, 38, 38, 48, 43, 51, 38], QUINTA = [45, 50, 45, 45, 55, 50, 46, 45], DUM = [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0], TAK = [0, 0, 1, 1, 0, 1, 0, 0, 0, 0, 1, 1, 0, 1, 0, 1];
let beat = 0, modo = "calma", trote = 0;
/** "calma" (esperando, entrada) | "corre" (la ronda) | "final" (la estampida final) | "nada". */
export const ponte = (m) => (modo = m);
/** Qué tanta manada viene (0–1): el retumbar del piso. */
export const manada = (k) => (trote = k);
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 16) % 8, p = i % 16, calma = modo === "calma", final = modo === "final", dur = final ? 0.098 : calma ? 0.132 : 0.112, n = CANTO[c][p], v = Math.floor(i / 128) % 2;
  if (p % 8 === 0 || (!calma && p % 8 === 3)) nota(hz(BAJO[c]), at, dur * 2.6, 0.24, "triangle", m); if (p % 8 === 6) nota(hz(QUINTA[c]), at, dur * 1.8, 0.16, "triangle", m); if (p === 0) for (const x of [BAJO[c] + 12, BAJO[c] + 19]) nota(hz(x), at, dur * 14, 0.018, "sawtooth", m);
  if (n) { const f = hz(n); nota(f, at, dur * 1.9, 0.07, "triangle", m); nota(f * 1.004, at, dur * 1.5, 0.026, "square", m); if (p % 4 === 0 && !calma) nota(hz(n + 1), at - 0.001, 0.045, 0.035, "triangle", m); if (v || final) nota(f * 2, at, dur * 1.1, 0.016, "square", m); }
  if (DUM[p] || (final && p % 4 === 0)) nota(105, at, 0.15, calma ? 0.24 : 0.42, "sine", m, 52); if (TAK[p]) { soplo(at, 0.045, calma ? 0.07 : 0.14, 3600, 1900, m); nota(330, at, 0.04, calma ? 0.03 : 0.06, "triangle", m, 240); } if (!calma && p % 2 === 0) soplo(at, 0.02, 0.045, 9000, 7600, m); // darbuka y panderetas
  if (trote > 0.03 && !calma) { const g = trote * (p % 4 === 0 ? 1 : 0.6); nota(58 + ((i * 7) % 5) * 5, at + ((i * 13) % 7) * 0.004, 0.09, 0.34 * g, "sine", m, 38); soplo(at, 0.08, 0.16 * g, 260, 110, m); }
  return dur;
});
let ultimaGota = 0;
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type)), kiu = (a, f = 1) => { nota(620 * f, t + a, 0.13, 0.1 * v, "triangle", undefined, 1180 * f); nota(1180 * f, t + a + 0.12, 0.16, 0.07 * v, "triangle", undefined, 760 * f); };
  if (name === "aire") { soplo(t, 0.12, 0.17 * v, 900, 2600); nota(210, t, 0.11, 0.07 * v, "triangle", undefined, 480); }
  if (name === "empuja") { soplo(t, 0.07, 0.5 * v, 3200, 500); nota(180, t, 0.17, 0.5 * v, "sine", undefined, 54); nota(640, t, 0.06, 0.12 * v, "square", undefined, 190); }
  if (name === "agarra") { nota(150, t, 0.13, 0.34 * v, "sine", undefined, 70); soplo(t, 0.06, 0.24 * v, 1500, 400); kiu(0.02, 0.9 + Math.random() * 0.3); }
  if (name === "resbala") { nota(1250, t, 0.5, 0.13 * v, "sine", undefined, 260); nota(1270, t, 0.5, 0.05 * v, "square", undefined, 265); }
  if (name === "splash") { soplo(t, 0.5, 0.5 * v, 2600, 320); soplo(t + 0.05, 0.75, 0.24 * v, 5200, 1100); nota(130, t, 0.24, 0.42 * v, "sine", undefined, 46); for (let i = 0; i < 4; i++) nota(520 + i * 140, t + 0.28 + i * 0.07, 0.09, 0.06 * v, "sine", undefined, 900 + i * 170); }
  if (name === "clavado") { if (t - ultimaGota < 0.09) return; ultimaGota = t; const f = 0.8 + Math.random() * 0.5; soplo(t, 0.18, 0.09 * v, 2200 * f, 520); nota(300 * f, t, 0.08, 0.045 * v, "sine", undefined, 120); }
  if (name === "clavadote") { soplo(t, 0.42, 0.24 * v, 1700, 260); nota(105, t, 0.22, 0.26 * v, "sine", undefined, 44); }
  if (name === "flota") { nota(360, t, 0.12, 0.13 * v, "sine", undefined, 760); nota(760, t + 0.09, 0.1, 0.08 * v, "sine", undefined, 980); }
  if (name === "lanza") { soplo(t, 0.55, 0.3, 500, 2600); nota(240, t, 0.5, 0.08, "triangle", undefined, 720); }
  if (name === "carne") { for (let i = 0; i < 4; i++) { nota(330 + i * 18, t + i * 0.1, 0.16, 0.13, "sawtooth", undefined, 420 + i * 22); nota(660 + i * 30, t + i * 0.1, 0.13, 0.04, "square", undefined, 820); } }
  if (name === "retumba") { for (let i = 0; i < 26; i++) { const k = i / 26; nota(52 + (i % 4) * 8, t + i * 0.062, 0.1, 0.1 + k * 0.34, "sine", undefined, 34); } soplo(t, 1.7, 0.2, 90, 420); }
  if (name === "kiu") for (let i = 0; i < 7; i++) kiu(i * 0.085 + Math.random() * 0.04, 0.8 + Math.random() * 0.5);
  if (name === "entra") up([79, 86], 0.07, 0.18, 0.1);
  if (name === "tic") nota(hz(v > 1 ? 88 : 83), t, 0.05, 0.13, "square"); if (name === "cuenta") nota(hz(76), t, 0.16, 0.2, "square"); if (name === "ya") up([74, 81, 86], 0.06, 0.34, 0.16, "square");
  if (name === "final") { for (let i = 0; i < 3; i++) { nota(196, t + i * 0.34, 0.26, 0.24, "sawtooth", undefined, 208); nota(294, t + i * 0.34, 0.26, 0.14, "sawtooth", undefined, 311); } soplo(t, 1.1, 0.16, 120, 700); }
  if (name === "ultimos") up([62, 0, 62, 0, 69, 74], 0.08, 0.3, 0.14, "sawtooth");
  if (name === "ronda") up([74, 78, 81, 86, 0, 81, 86], 0.09, 0.42, 0.15);
  if (name === "gana") { up([74, 75, 78, 81, 0, 78, 81, 86, 90, 93], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(93 + [0, 1, 4, 7][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.05); }
}
