// «Duelo de espadas»: shamisen y taiko en la entrada; en guardia, nada más viento, grillos y tu corazón. Con la señal, un gong que parte el silencio.
// Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Melodía propia en escala miyako-bushi (re, mi bemol, sol, la, si bemol)
const TUNE = [74, 0, 75, 74, 70, 0, 69, 0, 67, 0, 69, 70, 69, 0, 0, 0, 62, 0, 63, 67, 69, 0, 70, 69, 67, 0, 63, 0, 62, 0, 0, 0, 69, 0, 70, 74, 75, 0, 74, 0, 79, 0, 75, 74, 70, 0, 69, 0, 67, 69, 70, 0, 69, 67, 63, 0, 62, 0, 0, 62, 62, 0, 0, 0];
const BASS = [38, 38, 43, 38, 38, 43, 39, 38];
let beat = 0, modo = "lago", pulso = 0;
/** «lago» = todo · «calma» = viento, grillos y corazón (`tension` 0–1 lo apura) · «nada» = silencio. */
export const musica = (m) => { if (m !== modo) { modo = m; beat = 0; } };
export const tension = (k) => { pulso = k; };
/** Una cuerda jalada con la uña: ataque seco y un zumbidito. */
const cuerda = (f, at, len, vol, out) => { nota(f, at, len, vol, "sawtooth", out, f * 0.996); nota(f * 2.003, at, len * 0.45, vol * 0.5, "square", out); nota(f * 4.01, at, 0.05, vol * 0.5, "square", out); soplo(at, 0.018, vol * 1.4, 3600, 1800, out); };
const taiko = (at, vol, out, f = 88) => { nota(f * 1.5, at, 0.42, vol, "sine", out, f * 0.46); nota(f * 2.6, at, 0.07, vol * 0.4, "triangle", out, f); soplo(at, 0.08, vol * 0.45, 420, 130, out); };
s.melodia((at) => {
  const m = s.musica, i = beat++;
  if (modo === "nada") return 0.2;
  if (modo === "calma") {
    const paso = 0.5 - pulso * 0.17; if (i % 2 === 0) { nota(60, at, 0.2, 0.9, "sine", m, 36); nota(54, at + paso * 0.42, 0.24, 0.62, "sine", m, 33); }
    if (i % 5 === 0) for (let q = 0; q < 6; q++) nota(4300 + (i % 3) * 180, at + q * 0.045, 0.03, 0.028, "sine", m); if (i % 7 === 0) soplo(at, 3.4, 0.09, 260, 620, m); if (i % 11 === 5) cuerda(hz(50), at, 1.6, 0.05, m);
    return paso;
  }
  const q = i % 64, bar = Math.floor(q / 8), b = q % 8, paso = 0.158;
  if (b === 0 || b === 3 || b === 6) taiko(at, b ? 0.36 : 0.62, m, b ? 96 : 80); if (b === 5 && bar % 2) { taiko(at, 0.22, m, 120); taiko(at + paso / 2, 0.22, m, 120); } if (b === 4) nota(1900, at, 0.03, 0.05, "square", m, 1200);
  if (b % 4 === 0) nota(hz(BASS[bar]), at, paso * 3.4, 0.14, "triangle", m); const n = TUNE[q]; if (n) cuerda(hz(n), at, paso * 2.3, 0.075, m); if (b === 0) cuerda(hz(BASS[bar] + 12), at, 0.7, 0.05, m);
  if (bar > 3 && n && b % 2 === 0) nota(hz(n + 12), at, paso * 1.8, 0.035, "sine", m);
  return paso;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, d = 0) => list.forEach((n, i) => n && cuerda(hz(n), t + d + i * gap, len, vol));
  const gong = (vol, f = 98, d = 0) => { for (const [k, w] of [[1, 1], [1.48, 0.6], [2.02, 0.5], [2.74, 0.34], [3.9, 0.2], [5.3, 0.12]]) nota(f * k, t + d, 3.2 / Math.sqrt(k), vol * w, "sine", undefined, f * k * 0.985); soplo(t + d, 0.35, vol * 0.9, 1200, 260); };
  const metal = (vol, f = 2300, d = 0, len = 0.7) => { for (const k of [1, 1.37, 1.83, 2.41, 3.12]) nota(f * k, t + d, len / Math.sqrt(k), vol / k, "triangle", undefined, f * k * 0.99); soplo(t + d, 0.05, vol * 2, 7000, 3800); };
  const bum = (vol = 0.6, d = 0) => { nota(118, t + d, 0.62, vol, "sine", undefined, 31); soplo(t + d, 0.4, vol * 0.6, 1500, 140); };
  if (name === "ya") { gong(0.34, 104); bum(0.95); nota(hz(38), t, 0.9, 0.2, "sawtooth", undefined, hz(36)); }
  if (name === "titulo") { gong(0.22, 82); up([62, 63, 67, 69, 74], 0.09, 1.1, 0.09, 0.25); }
  if (name === "paso") { nota(620 + v * 90, t, 0.09, 0.07, "sine", undefined, 280); soplo(t, 0.16, 0.06, 1500, 600); }
  if (name === "ficha") { taiko(t, 0.7); taiko(t + 0.12, 0.5, undefined, 110); up([69, 74], 0.07, 0.6, 0.09, 0.05); }
  if (name === "mira") { nota(1300, t, 0.5, 0.05, "sine", undefined, 1340); taiko(t, 0.55, undefined, 70); soplo(t, 0.3, 0.09, 5200, 2600); }
  if (name === "saca") { soplo(t, 0.34, 0.2, 1800, 7200); metal(0.05, 2600, 0.2, 1.1); }
  if (name === "clac") { nota(1500, t, 0.035, 0.22, "square", undefined, 500); nota(420, t + 0.012, 0.07, 0.24, "triangle", undefined, 170); metal(0.035, 3100, 0.01, 0.4); }
  if (name === "vs") { bum(0.7); gong(0.16, 131); up([50, 57, 62, 63], 0, 1.3, 0.08); }
  if (name === "ronda") { taiko(t, 0.8, undefined, 78); taiko(t + 0.16, 0.45, undefined, 100); taiko(t + 0.32, 0.8, undefined, 78); up([62, 69], 0.16, 0.8, 0.07); }
  if (name === "guardia") { nota(2000, t, 0.04, 0.12, "square", undefined, 1100); soplo(t, 1.4, 0.08, 300, 900); }
  if (name === "arranca") { soplo(t, 0.26, 0.4, 700, 5200); nota(180, t, 0.2, 0.2, "sawtooth", undefined, 520); }
  if (name === "corte") { soplo(t, 0.2, 0.55, 7600, 900); metal(0.09, 2900, 0, 1.4); nota(900, t, 0.22, 0.14, "sawtooth", undefined, 110); bum(0.6, 0.03); }
  if (name === "aire") soplo(t, 0.24, 0.34, 900, 3600);
  if (name === "petalos") { soplo(t, 0.9, 0.24, 1400, 5200); metal(0.05, 1700, 0, 1.2); nota(hz(50), t, 0.7, 0.18, "sawtooth", undefined, hz(38)); }
  if (name === "splash") { soplo(t, 0.6, 0.42, 2400, 320); soplo(t + 0.1, 1.1, 0.13, 6500, 2600); nota(140, t, 0.3, 0.3, "sine", undefined, 45); }
  if (name === "choque") { metal(0.17, 1900, 0, 1.7); metal(0.1, 2550, 0.03, 1.2); bum(0.9); }
  if (name === "chispa") { soplo(t, 0.06, 0.13, 7000, 3000); nota(2400 + Math.random() * 900, t, 0.06, 0.05, "square", undefined, 1200); }
  if (name === "coco") { nota(760, t, 0.09, 0.34, "triangle", undefined, 240); nota(1180, t + 0.02, 0.12, 0.12, "sine", undefined, 700); taiko(t, 0.4, undefined, 130); }
  if (name === "falta") { up([70, 69, 63, 62], 0.1, 0.4, 0.11); taiko(t, 0.6); }
  if (name === "nadie") { up([62, 0, 0, 63], 0.2, 1, 0.08); soplo(t, 2, 0.12, 260, 700); }
  if (name === "punto") { up([62, 67, 69, 74, 75, 79], 0.075, 0.6, 0.12); taiko(t, 0.6); taiko(t + 0.225, 0.6); }
  if (name === "pierde") up([74, 70, 69, 63, 62], 0.12, 0.6, 0.1);
  if (name === "cuervo") for (const d of [0, 0.2, 0.42]) { nota(760, t + d, 0.15, 0.13, "sawtooth", undefined, 430); soplo(t + d, 0.14, 0.2, 1500, 800); }
  if (name === "farol") { bum(0.5); soplo(t, 0.3, 0.4, 4200, 500); for (let i = 0; i < 5; i++) soplo(t + 0.08 + i * 0.05, 0.04, 0.16, 6400, 2600); }
  if (name === "rayo") { soplo(t, 0.12, 0.6, 7000, 1200); soplo(t + 0.08, 1.5, 0.45, 420, 70); nota(70, t + 0.06, 1.1, 0.4, "sawtooth", undefined, 28); }
  if (name === "salud") { nota(300, t, 0.1, 0.2, "sawtooth", undefined, 420); nota(420, t + 0.1, 0.26, 0.2, "sawtooth", undefined, 300); metal(0.05, 2100, 0.12, 0.5); }
  if (name === "azul") { nota(hz(74), t, 0.5, 0.2, "square", undefined, hz(68)); bum(0.45); }
  if (name === "cuete") { nota(500, t, 0.35, 0.05, "sine", undefined, 1700); nota(110, t + 0.36, 0.4, 0.26, "sine", undefined, 40); soplo(t + 0.36, 0.7, 0.2, 5200, 700); }
  if (name === "entra") up([74, 81], 0.08, 0.4, 0.1);
  if (name === "gana") { up([62, 67, 69, 74, 0, 70, 74, 75, 79, 0, 74, 79, 81, 86], 0.115, 0.9, 0.12); for (const d of [0, 0.46, 0.92, 1.15, 1.5]) taiko(t + d, 0.6); gong(0.16, 98, 1.5); }
}
