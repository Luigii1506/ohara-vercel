// «La ruta del Grand Line»: una canción de marineros para el tablero, más brava en el Nuevo Mundo, y los sonidos del dado, el oro y lo que pasa en cada isla. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
let que = "mar", beat = 0;
/** mar = el tablero · nuevo = el Nuevo Mundo · fiesta = el final · intriga = alguien escoge · nada = silencio */
export const ponte = (m) => { if (que !== m) { que = m; beat = 0; } };
// Tonada propia en 6/8: el acordeón lleva la melodía y el pie marca.
const TUNE = [69, 0, 74, 74, 0, 76, 77, 0, 76, 74, 0, 72, 69, 0, 67, 69, 0, 0, 65, 0, 67, 69, 0, 0, 69, 0, 74, 74, 0, 76, 77, 0, 79, 81, 0, 79, 77, 0, 76, 74, 0, 76, 74, 0, 0, 74, 0, 0, 77, 0, 81, 81, 0, 79, 77, 0, 79, 81, 0, 77, 79, 0, 76, 72, 0, 74, 76, 0, 0, 72, 0, 0, 77, 0, 81, 81, 0, 79, 77, 0, 76, 74, 0, 72, 69, 0, 74, 77, 0, 76, 74, 0, 0, 74, 0, 0];
const BAJO = [50, 50, 58, 57, 53, 48, 57, 50, 50, 50, 58, 57, 55, 57, 50, 50, 53, 53, 48, 48, 55, 55, 57, 57, 53, 53, 50, 50, 58, 57, 50, 50], PASOS = [62, 0, 65, 0, 69, 0, 68, 0, 62, 0, 65, 0, 64, 0, 61, 0];
s.melodia((at) => {
  const i = beat++, m = s.musica; if (que === "nada") return 0.12;
  if (que === "intriga") { const n = PASOS[i % 16]; if (n) { nota(hz(n), at, 0.12, 0.15, "triangle", m); nota(hz(n - 24), at, 0.16, 0.2, "sine", m); } if (i % 4 === 2) soplo(at, 0.03, 0.06, 6200, 4200, m); return 0.16; }
  const rudo = que === "nuevo", alto = que === "fiesta" ? 0 : 0, n = TUNE[i % 96], r = i % 6, b = BAJO[Math.floor(i / 3) % 32] - (rudo ? 0 : 0);
  if (n) { for (const [d, v] of [[0, 0.055], [0.04, 0.035]]) nota(hz(n + alto) * (1 + d * 0.08), at, 0.24, v, "sawtooth", m); nota(hz(n + 12), at, 0.14, 0.03, "triangle", m); if (rudo) nota(hz(n - 12), at, 0.22, 0.05, "square", m); }
  if (r === 0) { nota(hz(b - 12), at, 0.3, 0.3, "sine", m); nota(rudo ? 82 : 96, at, 0.14, rudo ? 0.5 : 0.34, "sine", m, 44); } if (r === 3) { nota(hz(b - 5), at, 0.22, 0.2, "sine", m); soplo(at, 0.06, rudo ? 0.3 : 0.16, 1800, 900, m); } if (r === 2 || r === 5) { nota(hz(b + 12), at, 0.09, 0.05, "triangle", m); nota(hz(b + 19), at, 0.09, 0.045, "triangle", m); } if (rudo && i % 2) soplo(at, 0.025, 0.08, 6800, 5200, m); if (que === "fiesta" && r === 3) soplo(at, 0.05, 0.2, 1500, 900, m);
  return rudo ? 0.125 : 0.145;
});
export function efecto(name, v = 0) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "elige") nota(hz(79), t, 0.07, 0.1, "triangle");
  if (name === "turno") up([74, 78, 81], 0.08, 0.3, 0.2);
  if (name === "pasa") nota(hz(74), t, 0.1, 0.07, "triangle");
  if (name === "gira") nota(900 + (v % 3) * 140, t, 0.03, 0.05, "square");
  if (name === "dado") { soplo(t, 0.06, 0.4, 2400, 900); nota(190, t, 0.12, 0.3, "triangle", undefined, 90); up([76, 83], 0.05, 0.3, 0.16); }
  if (name === "paso") { soplo(t, 0.04, 0.16, 1300, 600); nota(hz(67 + (v % 8) * 2), t, 0.1, 0.07, "triangle"); }
  if (name === "oro") for (let k = 0; k < Math.min(8, Math.max(1, v)); k++) { nota(hz(88 + (k % 3) * 2), t + k * 0.07, 0.16, 0.11, "triangle"); nota(hz(95 + (k % 3) * 2), t + k * 0.07 + 0.03, 0.2, 0.07, "sine"); }
  if (name === "menos") { nota(hz(60), t, 0.16, 0.16, "sawtooth", undefined, hz(56)); nota(hz(55), t + 0.15, 0.32, 0.16, "sawtooth", undefined, hz(48)); }
  if (name === "cofre") { soplo(t, 0.12, 0.2, 500, 1400); up([72, 76, 79, 84], 0.07, 0.4, 0.15); }
  if (name === "objeto") { up([79, 84, 88], 0.06, 0.3, 0.14); soplo(t, 0.2, 0.12, 900, 4200); }
  if (name === "llama") { up([69, 74, 78, 81], 0.1, 0.5, 0.13); nota(hz(50), t, 1, 0.2, "sine"); }
  if (name === "poneglyph") { [62, 66, 69, 74, 78, 81, 86, 90].forEach((n, i) => { nota(hz(n), t + i * 0.1, 1.1, 0.14, "triangle"); nota(hz(n + 12), t + i * 0.1 + 0.03, 0.8, 0.05, "sine"); }); nota(hz(38), t, 1.8, 0.3, "sine"); soplo(t + 0.7, 1, 0.14, 800, 6000); }
  if (name === "aparece") { up([81, 86, 90, 93], 0.06, 0.6, 0.12); soplo(t, 0.5, 0.14, 500, 4000); }
  if (name === "pum") { soplo(t, 0.6, 0.85, 700, 90); nota(120, t, 0.5, 0.6, "sine", undefined, 32); }
  if (name === "fantasma") { nota(hz(76), t, 0.7, 0.1, "sine", undefined, hz(64)); nota(hz(83), t + 0.14, 0.7, 0.07, "sine", undefined, hz(70)); soplo(t, 0.8, 0.1, 900, 2600); up([0, 0, 0, 86, 84, 86], 0.11, 0.1, 0.07, "square"); }
  if (name === "rayo") { nota(1500, t, 0.5, 0.12, "square", undefined, 180); soplo(t, 0.4, 0.2, 5200, 900); }
  if (name === "room") { nota(hz(45), t, 1, 0.26, "sine", undefined, hz(57)); nota(hz(69), t, 0.9, 0.08, "sawtooth", undefined, hz(81)); soplo(t, 0.8, 0.16, 600, 5200); }
  if (name === "vuela") { soplo(t, 1.1, 0.5, 300, 3600); nota(140, t, 1, 0.2, "sawtooth", undefined, 620); }
  if (name === "agua") { soplo(t, 1.7, 0.6, 240, 1900); nota(70, t, 1.2, 0.3, "sine", undefined, 130); }
  if (name === "arena") { soplo(t, 1.9, 0.42, 1200, 3600); soplo(t + 0.3, 1.5, 0.3, 500, 1600); }
  if (name === "nieve") { up([84, 88, 91, 96], 0.1, 0.6, 0.08, "sine"); soplo(t, 1.2, 0.08, 2600, 5200); }
  if (name === "sombra") { nota(hz(38), t, 1.5, 0.34, "sawtooth", undefined, hz(33)); [62, 61, 59, 56].forEach((n, i) => nota(hz(n), t + i * 0.16, 0.5, 0.1, "square")); }
  if (name === "burbuja") for (let k = 0; k < 9; k++) nota(360 + Math.random() * 500, t + k * 0.1, 0.12, 0.09, "sine", undefined, 900 + Math.random() * 500);
  if (name === "campana") { for (const [n, a] of [[62, 0.34], [74, 0.24], [81, 0.14], [86, 0.1]]) { nota(hz(n), t, 2.6, a, "sine"); nota(hz(n) * 1.007, t, 2.2, a * 0.5, "sine"); } soplo(t, 0.06, 0.4, 3200, 900); }
  if (name === "reto") { soplo(t, 0.16, 0.4, 6000, 2600); nota(1900, t, 0.25, 0.09, "square", undefined, 2600); up([50, 50, 57], 0.16, 0.3, 0.24, "sawtooth"); }
  if (name === "juego") { up([62, 69, 74, 78, 81], 0.07, 0.4, 0.18); nota(90, t, 0.3, 0.5, "sine", undefined, 45); soplo(t + 0.34, 0.5, 0.3, 4200, 7600); }
  if (name === "ronda") { nota(95, t, 0.24, 0.5, "sine", undefined, 50); nota(95, t + 0.22, 0.24, 0.5, "sine", undefined, 50); up([0, 0, 69, 74], 0.14, 0.4, 0.14); }
  if (name === "nuevo") { for (let k = 0; k < 6; k++) nota(80, t + k * 0.13, 0.2, 0.3 + k * 0.05, "sine", undefined, 42); up([0, 0, 0, 0, 0, 62, 65, 69, 74], 0.13, 0.9, 0.16, "sawtooth"); soplo(t, 1.6, 0.3, 200, 1500); }
  if (name === "tic") { nota(1250, t, 0.05, 0.13, "square"); soplo(t, 0.02, 0.07, 5200, 3000); }
  if (name === "entra") up([74, 81], 0.08, 0.25, 0.14);
  if (name === "brisa") { soplo(t, 3, 0.1, 400, 1500); up([62, 69, 74, 78, 81], 0.2, 1, 0.08); }
  if (name === "roger") { up([62, 66, 69, 74], 0.09, 0.6, 0.18); nota(hz(38), t, 0.9, 0.26, "sine"); }
  if (name === "redoble") for (let k = 0; k < 26; k++) soplo(t + k * 0.055, 0.045, 0.12 + k * 0.01, 1700, 900);
  if (name === "gana") { up([74, 78, 81, 86, 0, 81, 86, 90, 93, 98], 0.11, 0.7, 0.17); for (let i = 0; i < 12; i++) nota(hz(98 + ((i * 5) % 14)), t + 1.2 + i * 0.07, 0.3, 0.05); }
}
