// «Duelo en el Coliseo»: marcha de gladiadores (tambores, cuerdas y cornos), el estadio, el corazón cuando se tapan las manos y los golpes. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Marcha propia en re menor
const TUNE = [62, 0, 0, 62, 65, 0, 69, 0, 67, 0, 65, 0, 64, 0, 60, 0, 62, 0, 0, 65, 69, 0, 74, 0, 72, 0, 70, 0, 69, 0, 0, 0, 70, 0, 0, 70, 74, 0, 70, 0, 69, 0, 65, 0, 62, 0, 65, 0, 64, 0, 0, 67, 64, 0, 61, 0, 62, 0, 0, 0, 0, 0, 0, 0];
const BASS = [38, 36, 38, 33, 34, 38, 33, 38], CHORD = [[62, 65, 69], [60, 64, 67], [62, 65, 69], [57, 61, 64], [58, 62, 65], [62, 65, 69], [57, 61, 64], [62, 65, 69]];
let beat = 0, modo = "marcha";
/** «marcha» = todo · «elige» = tambores y cuerdas, sin melodía · «tapa» = nada más el corazón. */
export const musica = (m) => { if (m !== modo) { modo = m; beat = 0; } };
s.melodia((at) => {
  const i = beat++ % 64, m = s.musica, bar = Math.floor(i / 8), q = i % 8, paso = modo === "elige" ? 0.128 : 0.142;
  if (modo === "tapa") { if (i % 6 === 0) { nota(62, at, 0.22, 0.95, "sine", m, 36); nota(58, at + 0.2, 0.26, 0.7, "sine", m, 34); } if (i % 2 === 0) nota(hz(86 + (i % 12 === 0 ? 1 : 0)), at, 0.05, 0.035, "square", m); if (i % 12 === 0) nota(hz(38), at, 1.6, 0.09, "sawtooth", m); return 0.125; }
  if (q === 0 || q === 3 || q === 6) { nota(q ? 92 : 78, at, 0.3, q ? 0.34 : 0.55, "sine", m, 38); soplo(at, 0.09, q ? 0.1 : 0.17, 240, 90, m); }
  if (q === 4) { soplo(at, 0.13, 0.2, 1500, 700, m); nota(180, at, 0.1, 0.12, "triangle", m, 90); } if (modo === "elige" && q % 2) soplo(at, 0.03, 0.06, 6800, 5200, m);
  if (q % 2 === 0) nota(hz(BASS[bar]), at, paso * 1.6, 0.13, "sawtooth", m); nota(hz(CHORD[bar][q % 3] + 12), at, paso * 0.8, 0.026, "sawtooth", m);
  if (q === 0) for (const c of CHORD[bar]) nota(hz(c), at, paso * 7, 0.022, "sawtooth", m);
  const n = TUNE[i]; if (n && modo === "marcha") { nota(hz(n), at, paso * 2.4, 0.085, "sawtooth", m); nota(hz(n) * 1.005, at, paso * 2.4, 0.05, "square", m); nota(hz(n + 12), at, paso * 1.8, 0.03, "triangle", m); }
  return paso;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle", d = 0) => list.forEach((n, i) => n && nota(hz(n), t + d + i * gap, len, vol, type));
  const ruge = (len, vol, d = 0) => { for (let i = 0; i < 5; i++) soplo(t + d + i * 0.05, len * (0.6 + i * 0.1), vol * 0.5, 420 + i * 260, 900 + i * 300); };
  const bum = (vol = 0.6, d = 0) => { nota(120, t + d, 0.6, vol, "sine", undefined, 32); nota(210, t + d, 0.16, vol * 0.5, "square", undefined, 50); soplo(t + d, 0.4, vol * 0.7, 1800, 160); };
  if (name === "ruge") ruge(1.6 + v, 0.24 * v);
  if (name === "corno") { up([50, 57, 62], 0, 1.5, 0.12, "sawtooth"); up([50, 57, 62, 69], 0.0, 1.2, 0.07, "square", 0.02); up([62, 62, 69], 0.16, 0.5, 0.1, "sawtooth", 0.5); }
  if (name === "reja") { for (let i = 0; i < 9; i++) { nota(320 + (i % 3) * 60, t + i * 0.085, 0.06, 0.07, "square", undefined, 160); soplo(t + i * 0.085, 0.05, 0.1, 2400, 1200); } soplo(t, 0.9, 0.14, 160, 420); }
  if (name === "paso") { nota(105, t, 0.12, 0.2 * v, "sine", undefined, 48); soplo(t, 0.07, 0.08 * v, 700, 260); }
  if (name === "fuego") { soplo(t, 0.75, 0.34, 300, 1900); nota(74, t, 0.5, 0.22, "sawtooth", undefined, 140); }
  if (name === "ficha") { bum(0.42); up([74, 78, 81], 0.03, 0.4, 0.09, "square"); }
  if (name === "capa") { soplo(t, 0.34, 0.24, 500, 2600); soplo(t + 0.12, 0.4, 0.14, 1800, 500); }
  if (name === "haki") { bum(0.75); nota(48, t, 1.3, 0.34, "sawtooth", undefined, 30); soplo(t, 1.1, 0.24, 90, 900); for (let i = 0; i < 6; i++) soplo(t + 0.08 + i * 0.11, 0.07, 0.24, 6200, 2400); }
  if (name === "chispa") { soplo(t, 0.06, 0.12, 7000, 2600); nota(1500, t, 0.05, 0.04, "square", undefined, 300); }
  if (name === "vs") { bum(0.7); up([50, 57, 62, 66], 0, 1.4, 0.09, "sawtooth"); }
  if (name === "ronda") { nota(hz(38), t, 1.6, 0.3, "triangle"); nota(hz(62), t, 1.8, 0.16, "triangle"); nota(hz(62) * 1.5, t, 1.2, 0.07, "sine"); soplo(t, 0.7, 0.1, 5200, 2600); }
  if (name === "elige") { up([69, 74, 81], 0.06, 0.22, 0.14, "square"); }
  if (name === "mano") { const n = [57, 64, 71][v] ?? 60; nota(hz(n), t, 0.1, 0.14, "triangle", undefined, hz(n + 7)); soplo(t, 0.05, 0.09, 1400 + v * 900, 700); }
  if (name === "tapa") { soplo(t, 0.4, 0.3, 3000, 160); nota(150, t, 0.6, 0.4, "sawtooth", undefined, 40); nota(hz(38), t + 0.05, 1, 0.16, "square"); }
  if (name === "golpe") { nota(88 + v * 14, t, 0.32, 0.62, "sine", undefined, 36); soplo(t, 0.12, 0.26, 900, 200); nota(hz(50 + v * 3), t, 0.3, 0.1, "square"); }
  if (name === "ya") { bum(0.8); soplo(t, 0.5, 0.3, 5200, 900); up([74, 81, 86, 93], 0.02, 0.5, 0.08, "square"); }
  if (name === "carga") { nota(120, t, 0.45, 0.16, "sawtooth", undefined, 620); soplo(t, 0.45, 0.16, 300, 3000); }
  if (name === "snip") { soplo(t, 0.05, 0.3, 7600, 4200); nota(2200, t, 0.06, 0.09, "square", undefined, 900); nota(2900, t + 0.05, 0.09, 0.06, "triangle", undefined, 2400); }
  if (name === "envuelve") { soplo(t, 0.3, 0.26, 700, 2400); nota(260, t, 0.3, 0.16, "sine", undefined, 90); }
  if (name === "pum") { bum(1); soplo(t, 0.9, 0.3, 900, 110); ruge(1.8, 0.24, 0.12); }
  if (name === "vuela") nota(900, t, 0.8, 0.12, "sine", undefined, 220);
  if (name === "cae") { nota(130, t, 0.22, 0.4, "sine", undefined, 44); soplo(t, 0.2, 0.22, 800, 200); }
  if (name === "splash") { soplo(t, 0.7, 0.5, 2400, 300); soplo(t + 0.1, 1.2, 0.16, 6500, 2600); nota(140, t, 0.3, 0.34, "sine", undefined, 45); }
  if (name === "empate") { bum(0.5); up([69, 0, 69, 68], 0.1, 0.22, 0.13, "square", 0.1); ruge(1, 0.14, 0.15); }
  if (name === "punto") { up([62, 66, 69, 74, 78], 0.075, 0.4, 0.13, "square"); up([50, 57, 62], 0, 0.9, 0.07, "sawtooth"); }
  if (name === "pierde") up([65, 62, 58, 53], 0.13, 0.35, 0.12, "square");
  if (name === "cuete") { nota(500, t, 0.35, 0.05, "sine", undefined, 1700); nota(110, t + 0.36, 0.4, 0.26, "sine", undefined, 40); soplo(t + 0.36, 0.7, 0.2, 5200, 700); }
  if (name === "cuenta") nota(hz(81), t, 0.1, 0.16, "square");
  if (name === "entra") up([74, 81], 0.08, 0.25, 0.14);
  if (name === "gana") { up([62, 62, 62, 66, 0, 64, 66, 69, 0, 74, 78, 81, 86], 0.13, 0.7, 0.15, "square"); up([50, 57, 62, 66], 0, 1.8, 0.08, "sawtooth"); ruge(3.2, 0.28); }
}
