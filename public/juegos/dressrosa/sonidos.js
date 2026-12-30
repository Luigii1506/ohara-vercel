// Dressrosa (prueba): música de guitarra de puntitas que se pone tensa cuando Sugar está cerca, y los ruiditos de los juguetes. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s; export const abrir = s.abrir, callar = s.callar;
let beat = 0, modo = "calma"; export const ponte = (m) => (modo = m);
const BAJO = [45, 45, 43, 43, 41, 41, 40, 40], ARP = { 45: [57, 60, 64, 69], 43: [55, 59, 62, 67], 41: [53, 57, 60, 65], 40: [52, 56, 59, 64] }, CANTO = [76, 0, 0, 74, 72, 0, 71, 0, 74, 0, 0, 72, 71, 0, 67, 0, 72, 0, 0, 71, 69, 0, 65, 0, 68, 0, 71, 0, 76, 0, 0, 0];
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 8) % 8, p = i % 8, tenso = modo === "tenso", dur = tenso ? 0.13 : modo === "juego" ? 0.17 : 0.2, b = BAJO[c], a = ARP[b];
  if (p === 0 || p === 3 || p === 6) { nota(hz(b - 12), at, dur * 1.5, 0.26, "triangle", m); } const g = a[[0, 2, 1, 3, 2, 1, 3, 2][p]]; nota(hz(g), at, dur * 1.6, 0.07, "triangle", m); nota(hz(g) * 2.003, at, dur * 0.7, 0.018, "sawtooth", m); const n = CANTO[(Math.floor(i / 2) + (c > 3 ? 16 : 0)) % 32]; if (p % 2 === 0 && n && modo !== "calma") { nota(hz(n), at, dur * 1.8, 0.05, "square", m); }
  if (p % 4 === 2 || (tenso && p % 2)) { soplo(at, 0.03, 0.09, 4200, 2600, m); nota(1900, at, 0.02, 0.03, "square", m, 1200); } if (tenso && p % 4 === 0) nota(70, at, 0.12, 0.4, "sine", m, 46); return dur;
});
/** `v` volumen · `f` tono · `lado` de −1 (izquierda) a 1 (derecha). */
export function efecto(n, v = 1, f = 1, lado = 0) {
  if (!s.listo || v < 0.01) return; const sale = lado ? s.lado(lado * 0.85) : undefined, nota = (a, b, c, d, e, o, g) => s.nota(a, b, c, d, e, o ?? sale, g), soplo = (a, b, c, d, e) => s.soplo(a, b, c, d, e, sale), t = s.hora, up = (l, g, d, k, y = "triangle") => l.forEach((x, i) => nota(hz(x), t + i * g, d, k * v, y));
  if (n === "paso") { soplo(t, 0.05, 0.1 * v, 700 * f, 300); nota(120 * f, t, 0.05, 0.1 * v, "sine", undefined, 70); } if (n === "brinco") nota(300, t, 0.14, 0.14 * v, "sine", undefined, 620);
  if (n === "salta") { nota(210 * f, t, 0.07, 0.16 * v, "triangle", undefined, 130); soplo(t, 0.04, 0.12 * v, 1400, 500); }
  if (n === "aire") { soplo(t, 0.14, 0.3 * v, 900, 3600); } if (n === "no") { nota(200, t, 0.1, 0.24 * v, "square", undefined, 120); nota(150, t + 0.1, 0.2, 0.24 * v, "square", undefined, 80); soplo(t, 0.08, 0.35 * v, 1600, 400); }
  if (n === "puf") { soplo(t, 0.3, 0.4 * v, 500, 2600); nota(420, t, 0.18, 0.14 * v, "sine", undefined, 1100); } if (n === "atrapa") { up([72, 76, 79, 84, 88], 0.06, 0.3, 0.16, "square"); soplo(t, 0.25, 0.4 * v, 700, 4200); }
  if (n === "pii") { /* el silbidito: fiu-fiuuu */ nota(1150 * f, t, 0.16, 0.26 * v, "sine", undefined, 2100 * f); nota(1350 * f, t + 0.24, 0.17, 0.26 * v, "sine", undefined, 2000 * f); nota(2000 * f, t + 0.4, 0.26, 0.24 * v, "sine", undefined, 1050 * f); soplo(t, 0.6, 0.03 * v, 2400, 1800); } if (n === "tic") nota(880, t, 0.06, 0.12 * v, "square"); if (n === "ya") up([72, 79, 84], 0.09, 0.35, 0.16, "square");
  if (n === "late") { nota(62, t, 0.12, 0.6 * v, "sine", undefined, 42); nota(56, t + 0.17, 0.12, 0.45 * v, "sine", undefined, 38); } if (n === "gana") up([72, 76, 79, 84, 79, 84, 88], 0.11, 0.4, 0.17, "square"); if (n === "pierde") up([67, 65, 63, 60], 0.18, 0.4, 0.16, "sawtooth"); if (n === "alerta") { nota(700, t, 0.09, 0.2 * v, "square", undefined, 1000); nota(1000, t + 0.1, 0.18, 0.2 * v, "square", undefined, 1300); }
}
