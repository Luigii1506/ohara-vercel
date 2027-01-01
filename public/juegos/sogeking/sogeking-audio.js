// «Sogeking contra Van Augur»: un duelo del oeste silbado, que se queda en puros latidos cuando la cosa se pone tensa; y el sonido de cada tiro. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz } = s; export const abrir = s.abrir, callar = s.callar;
let beat = 0, modo = "calma"; export const ponte = (m) => (modo = m);
const BAJO = [38, 38, 36, 36, 34, 34, 33, 33], SILBA = [69, 74, 0, 69, 74, 0, 0, 0, 65, 0, 67, 0, 62, 0, 0, 0, 69, 74, 0, 69, 74, 0, 77, 0, 76, 0, 72, 0, 74, 0, 0, 0];
s.melodia((at) => {
  if (modo === "nada") return 0.1; if (modo === "entra") return marcha(at); const m = s.musica, i = beat++, c = Math.floor(i / 8) % 8, p = i % 8, tenso = modo === "tenso", dur = tenso ? 0.15 : 0.17, b = BAJO[c];
  if (p === 0 || p === 3) s.nota(hz(b), at, dur * 2.6, 0.3, "triangle", m); if (!tenso && (p === 2 || p === 5 || p === 6)) { for (const k of [12, 19, 24]) s.nota(hz(b + k), at + (k - 12) * 0.0015, dur * 0.8, 0.035, "sawtooth", m); }
  if (p % 2 === 0) s.soplo(at, 0.03, p % 4 === 2 ? 0.12 : 0.06, 4800, 2600, m); if (tenso && p % 4 === 0) { s.nota(66, at, 0.13, 0.5, "sine", m, 44); s.nota(hz(b + 24), at, dur * 3.6, 0.03, "sawtooth", m); }
  const n = SILBA[(Math.floor(i / 2) + (c > 3 ? 16 : 0)) % 32]; if (p % 2 === 0 && n && !tenso) { s.nota(hz(n + 12), at, dur * 2.6, modo === "calma" ? 0.075 : 0.055, "sine", m); s.nota(hz(n + 12) * 1.006, at + 0.02, dur * 2.2, 0.025, "sine", m); s.soplo(at, 0.12, 0.012, 3200, 2600, m); } return dur;
});
/** La entrada: tambores de guerra, metales graves y el silbido del duelo encima. */
function marcha(at) { const m = s.musica, i = beat++, p = i % 8, c = Math.floor(i / 8) % 4, b = [38, 36, 34, 33][c], d = 0.15; if (p === 0 || p === 3 || p === 6) { s.nota(p ? 82 : 96, at, 0.24, p ? 0.42 : 0.62, "sine", m, 40); s.soplo(at, 0.09, p ? 0.12 : 0.2, 900, 160, m); } if (p === 0) for (const k of [0, 7, 12, 15]) { if (k === 15 && c === 1) continue; s.nota(hz(b + k), at, d * 7.4, 0.06, "sawtooth", m); } if (p % 2) s.soplo(at, 0.03, 0.09, 5200, 2800, m); if (c === 3 && p > 3) s.soplo(at, 0.07, 0.1 + p * 0.03, 1900, 700, m); const n = [69, 74, 0, 77, 76, 0, 72, 74][(Math.floor(i / 2)) % 8]; if (p % 2 === 0 && n) { s.nota(hz(n + 12), at, d * 2.8, 0.07, "sine", m); s.nota(hz(n), at, d * 2.2, 0.028, "square", m); } return d; }
/** `v` volumen · `f` tono · `lado` de −1 (izquierda) a 1 (derecha). */
export function efecto(n, v = 1, f = 1, lado = 0) {
  if (!s.listo || v < 0.01) return; const sale = lado ? s.lado(lado * 0.85) : undefined, nota = (a, b, c, d, e, g) => s.nota(a, b, c, d, e, sale, g), soplo = (a, b, c, d, e) => s.soplo(a, b, c, d, e, sale), t = s.hora, up = (l, g, d, k, y = "square") => l.forEach((x, i) => nota(hz(x), t + i * g, d, k * v, y));
  if (n === "tiro0") { nota(190, t, 0.16, 0.34 * v, "triangle", 620); nota(95, t, 0.12, 0.4 * v, "sine", 50); soplo(t, 0.1, 0.5 * v, 1200, 4200); soplo(t + 0.03, 0.5, 0.34 * v, 900, 260); } // la liga y la estrella de fuego
  if (n === "tiro1") { soplo(t, 0.05, 1 * v, 5200, 1800); soplo(t + 0.01, 0.42, 0.5 * v, 1500, 180); nota(150, t, 0.2, 0.6 * v, "sine", 40); soplo(t + 0.16, 0.6, 0.12 * v, 700, 220); } // el rifle y su eco en la isla
  if (n === "zumba") { soplo(t, 0.22, 0.42 * v, 6200, 900); nota(2400, t, 0.18, 0.06 * v, "sine", 700); }
  if (n === "pega") { soplo(t, 0.09, 0.55 * v, 2600 * f, 500); nota(210 * f, t, 0.09, 0.3 * v, "square", 90); } if (n === "rompe") { soplo(t, 0.5, 0.8 * v, 1800, 160); for (let i = 0; i < 6; i++) nota(260 - i * 24 + Math.random() * 60, t + i * 0.055, 0.08, 0.2 * v, "square", 80); nota(80, t, 0.32, 0.6 * v, "sine", 36); }
  if (n === "dio") { nota(hz(88), t, 0.09, 0.2 * v, "square"); nota(hz(95), t + 0.07, 0.24, 0.2 * v, "square"); soplo(t, 0.07, 0.5 * v, 3000, 900); } if (n === "medio") { nota(230, t, 0.3, 0.4 * v, "sawtooth", 60); soplo(t, 0.2, 0.6 * v, 1400, 200); }
  if (n === "vuela") { nota(320, t, 1.1, 0.2 * v, "sine", 1500); nota(323, t, 1.1, 0.08 * v, "square", 1500); } if (n === "estrella") up([96, 103, 108], 0.05, 0.4, 0.14, "sine"); if (n === "splash") { soplo(t, 0.7, 0.7 * v, 700, 2600); soplo(t + 0.1, 0.6, 0.4 * v, 3000, 500); } if (n === "cae") { nota(140, t, 0.16, 0.6 * v, "sine", 48); soplo(t, 0.14, 0.4 * v, 700, 180); }
  if (n === "abre0") { nota(300, t, 0.18, 0.13 * v, "triangle", 480); soplo(t, 0.14, 0.1 * v, 900, 1500); } if (n === "abre1") { nota(1500, t, 0.03, 0.12 * v, "square"); nota(2100, t + 0.05, 0.03, 0.1 * v, "square"); }
  if (n === "carga0") { nota(240, t, 0.22, 0.13 * v, "triangle", 420); } if (n === "carga1") { for (const [a, b] of [[0, 900], [0.09, 1300]]) { nota(b, t + a, 0.035, 0.2 * v, "square", 500); soplo(t + a, 0.04, 0.24 * v, 3600, 1400); } } if (n === "lista") nota(1250, t, 0.06, 0.12 * v, "sine", 1700); if (n === "nada") { nota(420, t, 0.04, 0.14 * v, "square", 260); }
  if (n === "brilla") { nota(2300, t, 0.24, 0.09 * v, "sine", 3300); nota(3100, t + 0.05, 0.2, 0.05 * v, "sine"); } if (n === "paso") { soplo(t, 0.05, 0.1 * v, 620 * f, 260); nota(110 * f, t, 0.05, 0.1 * v, "sine", 66); } if (n === "aire") soplo(t, 0.5, 0.3 * v, 500, 2600);
  if (n === "golpazo") { nota(92, t, 0.7, 0.85 * v, "sine", 30); soplo(t, 0.34, 0.7 * v, 1100, 110); for (const k of [38, 45, 50]) nota(hz(k), t, 0.9, 0.1 * v, "sawtooth"); }
  if (n === "trueno") { soplo(t, 0.06, 1 * v, 6500, 2200); soplo(t + 0.04, 0.9, 0.6 * v, 1300, 90); nota(74, t, 0.9, 0.7 * v, "sine", 28); for (const k of [50, 57, 62, 65]) nota(hz(k), t + 0.02, 1, 0.09 * v, "sawtooth"); }
  if (n === "choque") { soplo(t, 0.05, 1 * v, 7000, 3000); nota(1900, t, 0.5, 0.16 * v, "triangle", 2600); nota(2850, t, 0.4, 0.09 * v, "sine"); soplo(t + 0.03, 1, 0.6 * v, 1700, 100); nota(100, t, 0.8, 0.85 * v, "sine", 28); }
  if (n === "fuego") { soplo(t, 1.05, 0.5 * v, 500, 3600); nota(180, t, 1, 0.16 * v, "sawtooth", 720); }
  if (n === "tic") nota(880, t, 0.06, 0.14 * v, "square"); if (n === "ya") { up([74, 81, 86], 0.08, 0.35, 0.16); soplo(t, 0.2, 0.3 * v, 900, 4200); } if (n === "late") { nota(62, t, 0.12, 0.6 * v, "sine", 42); nota(56, t + 0.17, 0.12, 0.45 * v, "sine", 38); }
  if (n === "punto") up([74, 78, 81, 86], 0.07, 0.3, 0.16); if (n === "gana") up([69, 74, 78, 81, 78, 81, 86], 0.11, 0.42, 0.18); if (n === "alerta") { nota(700, t, 0.09, 0.2 * v, "square", 1000); nota(1000, t + 0.1, 0.18, 0.2 * v, "square", 1300); }
}
