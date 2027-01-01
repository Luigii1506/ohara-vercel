// «Los muros de Pica»: música de Dressrosa (guitarra flamenca en mi frigio, palmas y castañuelas) y piedra que retumba. La voz de Pica es agudísima: por eso todos se ríen. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en mi frigio (12 corcheas por compás, 8 compases): la cadencia andaluza la–sol–fa–mi
const CANTO = [
  [76, 0, 77, 76, 0, 74, 72, 0, 74, 72, 71, 0], [69, 0, 72, 76, 0, 77, 76, 0, 74, 0, 72, 0], [74, 0, 76, 74, 0, 72, 71, 0, 72, 71, 69, 0], [71, 0, 74, 79, 0, 77, 76, 0, 74, 0, 71, 0],
  [77, 0, 79, 81, 0, 79, 77, 0, 76, 77, 74, 0], [72, 0, 77, 81, 0, 84, 81, 0, 77, 0, 76, 0], [76, 77, 80, 0, 81, 80, 77, 0, 76, 0, 77, 76], [80, 0, 77, 76, 0, 74, 76, 0, 0, 0, 0, 0],
];
const BAJO = [45, 45, 43, 43, 41, 41, 40, 40], TRIADA = [[57, 60, 64], [57, 60, 64], [55, 59, 62], [55, 59, 62], [53, 57, 60], [53, 57, 60], [52, 56, 59], [52, 56, 59]], PALMA = [0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1], CASTA = [0, 1, 1, 0, 1, 1, 0, 0, 1, 0, 1, 1];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada) | "corre" (la ronda) | "furia" (Pica se enojó) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 12) % 8, p = i % 12, calma = modo === "calma", furia = modo === "furia", dur = furia ? 0.112 : calma ? 0.168 : 0.134, n = CANTO[c][p];
  const guitarra = (f, t, len, v) => { nota(f, t, len, v, "triangle", m); nota(f * 2.003, t, len * 0.5, v * 0.34, "sawtooth", m); };
  if (p === 0 || p === 6 || (!calma && p === 9)) { nota(hz(BAJO[c]), at, dur * 3, 0.26, "triangle", m); if (furia) nota(hz(BAJO[c] - 12), at, dur * 2.4, 0.16, "sawtooth", m); }
  if (p % 3 === 0 && (!calma || p % 6 === 0)) TRIADA[c].forEach((k, j) => guitarra(hz(k), at + j * 0.013, dur * 2.1, 0.04)); // rasgueo
  if (n) { guitarra(hz(n), at, dur * 2, 0.075); if (furia) nota(hz(n + 12), at, dur, 0.022, "square", m); }
  if (PALMA[p] && !calma) { soplo(at, 0.035, 0.2, 2600, 1500, m); soplo(at + 0.011, 0.03, 0.12, 3400, 1900, m); } if (CASTA[p]) nota(2100, at, 0.022, calma ? 0.022 : 0.045, "square", m, 1500);
  if (!calma && (p === 0 || p === 6 || (furia && p % 3 === 0))) nota(110, at, 0.14, 0.42, "sine", m, 46);
  return dur;
});
let ultimo = 0;
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "aire") { soplo(t, 0.12, 0.17 * v, 900, 2600); nota(210, t, 0.11, 0.07 * v, "triangle", undefined, 480); }
  if (name === "empuja") { soplo(t, 0.07, 0.5 * v, 3200, 500); nota(180, t, 0.17, 0.5 * v, "sine", undefined, 54); nota(640, t, 0.06, 0.12 * v, "square", undefined, 190); }
  if (name === "avienta") { soplo(t, 0.16, 0.14 * v, 700, 2400); nota(260, t, 0.14, 0.09 * v, "triangle", undefined, 620); }
  if (name === "tomate") { soplo(t, 0.05, 0.42 * v, 900, 300); soplo(t + 0.03, 0.17, 0.3 * v, 2300, 420); nota(190, t, 0.11, 0.42 * v, "sine", undefined, 62); nota(320, t + 0.05, 0.08, 0.1 * v, "square", undefined, 120); }
  if (name === "agarra") { nota(130, t, 0.16, 0.44 * v, "sine", undefined, 52); soplo(t, 0.09, 0.3 * v, 1100, 260); }
  if (name === "brinca") { nota(300, t, 0.16, 0.12 * v, "triangle", undefined, 720); soplo(t, 0.09, 0.07 * v, 900, 2200); }
  if (name === "tropieza") { nota(210, t, 0.16, 0.34 * v, "sine", undefined, 62); nota(760, t, 0.09, 0.1 * v, "square", undefined, 250); nota(520, t + 0.1, 0.22, 0.1 * v, "triangle", undefined, 190); }
  if (name === "asoma") { nota(62, t, 0.5, 0.3 * v, "sawtooth", undefined, 40); soplo(t, 0.55, 0.22 * v, 160, 620); for (let i = 0; i < 4; i++) nota(90 + (i % 3) * 14, t + i * 0.09, 0.08, 0.16 * v, "sine", undefined, 50); }
  if (name === "arranca") { if (t - ultimo < 0.12) return; ultimo = t; nota(84, t, 0.24, 0.4 * v, "sine", undefined, 36); soplo(t, 0.7, 0.16 * v, 420, 140); }
  if (name === "derrumbe") { soplo(t, 0.5, 0.26 * v, 900, 120); for (let i = 0; i < 5; i++) nota(150 - i * 14, t + i * 0.05 + Math.random() * 0.02, 0.07, 0.15 * v, "triangle", undefined, 60); }
  if (name === "resbala") { nota(1250, t, 0.5, 0.13 * v, "sine", undefined, 260); nota(1270, t, 0.5, 0.05 * v, "square", undefined, 265); }
  if (name === "plop") { soplo(t, 0.3, 0.34 * v, 3600, 700); nota(170, t, 0.18, 0.4 * v, "sine", undefined, 58); for (let i = 0; i < 4; i++) soplo(t + 0.09 + i * 0.06, 0.05, 0.1 * v, 5200, 3000); }
  if (name === "voz") { [0, 2, 4, 2, 5, 4, 7].forEach((k, i) => { nota(1240 * 2 ** (k / 12), t + i * 0.105, 0.09, 0.12 * v, "square", undefined, 1390 * 2 ** (k / 12)); nota(2480 * 2 ** (k / 12), t + i * 0.105, 0.08, 0.04 * v, "sine"); }); }
  if (name === "chillido") { nota(1300, t, 0.9, 0.18 * v, "square", undefined, 2150); nota(1310, t, 0.9, 0.09 * v, "sawtooth", undefined, 2190); }
  if (name === "risa") for (let i = 0; i < 9; i++) nota(560 + (i % 2) * 130 + Math.random() * 60, t + i * 0.085, 0.07, 0.1 * v, "triangle", undefined, 420);
  if (name === "retumba") { for (let i = 0; i < 20; i++) { const k = i / 20; nota(50 + (i % 4) * 8, t + i * 0.065, 0.11, 0.14 + k * 0.3, "sine", undefined, 32); } soplo(t, 1.5, 0.24, 90, 520); }
  if (name === "golpazo") { nota(70, t, 0.5, 0.6 * v, "sine", undefined, 28); soplo(t, 0.6, 0.36 * v, 700, 90); }
  if (name === "entra") up([76, 83], 0.07, 0.18, 0.1); if (name === "cuenta") nota(hz(76), t, 0.16, 0.2, "square"); if (name === "ya") up([76, 80, 83, 88], 0.055, 0.34, 0.15, "square");
  if (name === "ultimos") up([64, 0, 64, 0, 71, 76], 0.08, 0.3, 0.14, "sawtooth"); if (name === "ronda") up([76, 80, 83, 88, 0, 83, 88], 0.09, 0.42, 0.15);
  if (name === "gana") { up([76, 77, 80, 83, 0, 80, 83, 88, 92, 95], 0.11, 0.7, 0.16); for (let i = 0; i < 18; i++) nota(hz(95 + [0, 1, 4, 7][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.05); }
}
