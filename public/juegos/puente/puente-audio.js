// «El puente Bari Bari»: la fiesta de Dressrosa (guitarra, palmas, castañuelas y cajón) y el cristal, todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en 12 tiempos, en mi frigio
const TUNE = [76, 0, 77, 76, 74, 0, 72, 0, 74, 76, 0, 0, 74, 0, 76, 74, 72, 0, 71, 0, 72, 74, 0, 0, 72, 0, 74, 72, 71, 0, 69, 0, 71, 72, 0, 0, 77, 76, 74, 72, 71, 0, 72, 71, 69, 68, 69, 71, 76, 0, 79, 77, 76, 0, 74, 0, 76, 77, 0, 0, 74, 0, 77, 76, 74, 0, 72, 0, 74, 76, 0, 0, 72, 71, 72, 74, 76, 0, 77, 0, 76, 74, 72, 0, 71, 0, 74, 72, 71, 0, 68, 0, 71, 0, 64, 0];
const BASS = [45, 43, 41, 40, 45, 43, 41, 40], CHORD = [[57, 60, 64], [55, 59, 62], [53, 57, 60], [52, 56, 59], [57, 60, 64], [55, 59, 62], [53, 57, 60], [52, 56, 59]], PALMA = new Set([2, 5, 7, 9, 11]);
let beat = 0, paso = 0.135, calla = false;
/** Se apura conforme se deshace el puente. */
export const apura = (k) => (paso = 0.135 - Math.min(1, Math.max(0, k)) * 0.034);
/** Mientras se enseña el camino: solo un latido, para concentrarse. */
export const silencio = (si) => (calla = si);
s.melodia((at) => {
  const i = beat++ % 192, m = s.musica, bar = Math.floor(i / 12) % 8, q = i % 12, n = TUNE[i % 96];
  if (calla) { if (q === 0 || q === 2) nota(q ? 62 : 72, at, 0.2, q ? 0.24 : 0.34, "sine", m, 38); if (q % 4 === 0) nota(hz(88), at, 0.04, 0.02, "triangle", m); return 0.135; }
  if (q === 0 || q === 6) nota(88, at, 0.18, 0.34, "sine", m, 44);
  if (PALMA.has(q)) { soplo(at, 0.05, 0.16, 2100, 1400, m); soplo(at + 0.011, 0.045, 0.09, 2600, 1700, m); }
  if (q % 3 === 0) { nota(hz(BASS[bar]), at, 0.26, 0.17, "triangle", m); CHORD[bar].forEach((c, k) => nota(hz(c), at + k * 0.012, 0.2, 0.032, "sawtooth", m)); }
  if (q === 10 || q === 11) for (let k = 0; k < 2; k++) nota(1500 + k * 160, at + (k * paso) / 2, 0.02, 0.05, "square", m);
  if (n) { nota(hz(n), at, paso * 1.9, 0.07, "triangle", m); nota(hz(n) * 1.003, at, paso * 1.3, 0.024, "sawtooth", m); if (i >= 96) nota(hz(n + 12), at, paso, 0.018, "triangle", m); }
  return paso;
});
const ESCALA = [0, 2, 4, 7, 9];
export function efecto(name, v = 0) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "salta") { nota(320, t, 0.12, 0.11, "triangle", undefined, 690); soplo(t, 0.06, 0.05, 900, 2400); }
  if (name === "tin") { const n = 76 + ESCALA[v % 5] + 12 * Math.floor(v / 5); nota(hz(n), t, 0.5, 0.15, "sine"); nota(hz(n + 12), t, 0.3, 0.06, "sine"); nota(hz(n) * 2.76, t, 0.12, 0.04, "sine"); }
  if (name === "luz") { const n = 79 + ESCALA[v % 5]; nota(hz(n), t, 0.22, 0.07, "sine"); nota(hz(n + 12), t, 0.12, 0.03, "sine"); }
  if (name === "camino") { up([76, 79, 83, 88, 91], 0.05, 0.6, 0.09, "sine"); soplo(t, 0.4, 0.05, 2500, 7000); }
  if (name === "borra") { up([88, 83, 79, 74], 0.05, 0.2, 0.07, "sine"); soplo(t, 0.35, 0.08, 5200, 900); }
  if (name === "quiebra") { soplo(t, 0.09, 0.5, 7200, 3600); soplo(t + 0.03, 0.4, 0.22, 5200, 2400); nota(190, t, 0.12, 0.3, "square", undefined, 70); for (let i = 0; i < 11; i++) nota(1900 + ((i * 733) % 2600), t + 0.03 + i * 0.034 + ((i * 7) % 3) * 0.012, 0.09, 0.055, "sine"); }
  if (name === "cae") { nota(980, t, 0.85, 0.12, "triangle", undefined, 150); soplo(t, 0.8, 0.08, 2400, 400); }
  if (name === "burbuja") { nota(260, t, 0.22, 0.16, "sine", undefined, 880); nota(420, t + 0.09, 0.18, 0.08, "sine", undefined, 1250); }
  if (name === "seva") { nota(hz(69), t, 0.16, 0.05, "square", undefined, hz(57)); soplo(t, 0.16, 0.1, 3400, 900); }
  if (name === "alerta") up([81, 76, 81, 76], 0.1, 0.12, 0.13, "square");
  if (name === "cuenta") nota(hz(76), t, 0.16, 0.2, "square");
  if (name === "ya") { up([76, 83, 88], 0.07, 0.32, 0.17, "square"); soplo(t, 0.25, 0.12, 1200, 4600); }
  if (name === "llega") { up([76, 80, 83, 88, 92], 0.07, 0.45, 0.16); soplo(t, 0.4, 0.1, 1800, 6200); }
  if (name === "nadie") up([67, 65, 64, 60], 0.14, 0.4, 0.15, "square");
  if (name === "entra") up([76, 83], 0.08, 0.25, 0.14);
  if (name === "barto") { up([64, 68, 71, 76, 0, 76, 77, 76], 0.075, 0.3, 0.13, "square"); soplo(t, 0.3, 0.12, 900, 3600); }
  if (name === "llora") { nota(720, t, 0.5, 0.09, "triangle", undefined, 560); nota(760, t + 0.55, 0.75, 0.09, "triangle", undefined, 480); }
  if (name === "gana") { up([64, 68, 71, 76, 0, 71, 76, 80, 83, 88, 92], 0.11, 0.7, 0.16); for (let i = 0; i < 12; i++) nota(hz(98 + ESCALA[i % 5]), t + 1.2 + i * 0.07, 0.3, 0.05); }
}
