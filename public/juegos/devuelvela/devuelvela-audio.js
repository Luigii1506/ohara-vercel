// «¡Devuélvela!»: acordeón y tambores de barco en la entrada; en la pelea, la batería se acelera con el intercambio y cada golpe suena más agudo.
// Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia de marineros, en sol mayor
const TUNE = [67, 71, 74, 71, 76, 74, 71, 0, 72, 76, 79, 76, 74, 71, 67, 0, 69, 72, 76, 72, 74, 71, 67, 71, 69, 0, 74, 72, 71, 69, 67, 0, 79, 0, 78, 76, 74, 0, 71, 74, 76, 0, 74, 72, 71, 0, 67, 69, 71, 74, 79, 74, 76, 72, 69, 72, 74, 73, 74, 66, 67, 0, 67, 0];
const BASS = [43, 47, 48, 43, 45, 43, 50, 43], ACORDE = [[59, 62], [59, 62], [60, 64], [59, 62], [60, 64], [59, 62], [57, 60], [59, 62]];
// En la pelea: un riff en mi menor que no suelta
const RIFF = [52, 0, 52, 55, 0, 52, 57, 58, 52, 0, 52, 55, 0, 62, 59, 55, 48, 0, 48, 52, 0, 48, 55, 57, 50, 0, 50, 54, 0, 57, 59, 62];
let beat = 0, modo = "barco", prisa = 0;
/** «barco» = la tonada · «pelea» = batería y riff (`apura` 0–1) · «nada» = silencio con viento. */
export const musica = (m) => { if (m !== modo) { modo = m; beat = 0; } };
export const apura = (k) => { prisa = k; };
const acordeon = (f, at, len, vol, out) => { nota(f, at, len, vol, "sawtooth", out, f * 1.002); nota(f * 1.008, at, len, vol * 0.7, "square", out, f * 1.006); };
const bombo = (at, vol, out) => { nota(135, at, 0.2, vol, "sine", out, 42); soplo(at, 0.03, vol * 0.3, 1800, 500, out); };
const tarola = (at, vol, out) => { nota(210, at, 0.09, vol * 0.6, "triangle", out, 130); soplo(at, 0.13, vol, 4200, 1500, out); };
s.melodia((at) => {
  const m = s.musica, i = beat++; if (modo === "nada") { if (i % 6 === 0) soplo(at, 1.5, 0.07, 300, 700, m); return 0.2; }
  if (modo === "pelea") {
    const paso = 0.142 - prisa * 0.05, q = i % 32, b = q % 8; if (b === 0 || b === 3 || (prisa > 0.45 && b === 6)) bombo(at, 0.5, m); if (b === 4) tarola(at, 0.24, m); soplo(at, 0.028, q % 2 ? 0.05 : 0.085, 8200, 6200, m); if (prisa > 0.6 && b === 7) tarola(at + paso / 2, 0.12, m);
    const n = RIFF[q]; if (n) { nota(hz(n - 12), at, paso * 1.5, 0.12, "sawtooth", m, hz(n - 12)); nota(hz(n), at, paso * 1.2, 0.05, "square", m); if (prisa > 0.3) acordeon(hz(n + 12 + (prisa > 0.75 ? 3 : 0)), at, paso * 1.3, 0.028, m); } if (b === 0) nota(hz([28, 28, 24, 26][q >> 3]), at, paso * 6, 0.16, "triangle", m); return paso;
  }
  const q = i % 64, bar = q >> 3, b = q % 8, paso = 0.148, n = TUNE[q]; if (n) acordeon(hz(n), at, paso * (TUNE[q + 1] ? 1.05 : 1.9), 0.052, m); if (b % 4 === 0) { nota(hz(BASS[bar] - (b ? 5 : 0)), at, paso * 2, 0.17, "triangle", m); bombo(at, b ? 0.26 : 0.4, m); } if (b % 4 === 2) { for (const a of ACORDE[bar]) acordeon(hz(a), at, paso * 0.8, 0.02, m); tarola(at, 0.1, m); } if (b === 7) tarola(at, 0.06, m); return paso;
});
/** `v` = según el efecto (0–1 o el número de golpe). */
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, d = 0, type = "square") => list.forEach((n, i) => n && nota(hz(n), t + d + i * gap, len, vol, type));
  const bum = (vol = 0.6, d = 0, f = 118) => { nota(f, t + d, 0.6, vol, "sine", undefined, 30); soplo(t + d, 0.42, vol * 0.7, 1600, 130); };
  const metal = (vol, f = 900, d = 0, len = 0.5) => { for (const k of [1, 1.51, 2.27, 3.4]) nota(f * k, t + d, len / Math.sqrt(k), vol / k, "triangle", undefined, f * k * 0.985); };
  const tono = 1 + Math.min(1.1, v * 0.055); // mientras más largo el intercambio, más agudo
  if (name === "apenas") { nota(240, t, 0.12, 0.28, "triangle", undefined, 120); metal(0.05, 420, 0, 0.3); soplo(t, 0.07, 0.16, 1400, 500); }
  if (name === "bien") { bum(0.42, 0, 150); metal(0.1, 560 * tono); soplo(t, 0.06, 0.3, 3800, 900); }
  if (name === "perfecto") { bum(0.8, 0, 175); metal(0.17, 760 * tono, 0, 0.9); soplo(t, 0.1, 0.5, 6000, 900); nota(1500 * tono, t + 0.03, 0.34, 0.07, "sine", undefined, 2300 * tono); soplo(t + 0.1, 0.4, 0.16, 900, 3800); }
  if (name === "haki") { bum(1, 0, 95); metal(0.16, 380, 0, 1.2); nota(58, t, 0.8, 0.36, "sawtooth", undefined, 29); for (let i = 0; i < 6; i++) soplo(t + 0.05 + i * 0.05, 0.05, 0.24, 7000, 1500); }
  if (name === "globo") { nota(420, t, 0.4, 0.16, "sine", undefined, 1500); soplo(t, 0.12, 0.14, 1600, 3200); nota(300, t, 0.09, 0.2, "triangle", undefined, 480); }
  if (name === "silba") nota(1650, t, v, 0.055, "sine", undefined, 480);
  if (name === "carga") { nota(110, t, 0.42, 0.06, "sawtooth", undefined, 210); }
  if (name === "aire") soplo(t, 0.24, 0.34, 900, 3600);
  if (name === "canon") { bum(0.7, 0, 140); soplo(t, 0.3, 0.34, 2400, 240); nota(700, t + 0.06, 0.6, 0.05, "sine", undefined, 1250); }
  if (name === "lento") { nota(330, t, 0.5, 0.12, "sine", undefined, 70); soplo(t, 0.5, 0.12, 2200, 200); }
  if (name === "boom") { bum(1, 0, 105); bum(0.6, 0.09, 70); soplo(t, 0.16, 0.7, 6500, 900); soplo(t + 0.1, 1.5, 0.36, 700, 70); nota(62, t, 1.1, 0.42, "sawtooth", undefined, 25); }
  if (name === "cae") { nota(180, t, 0.2, 0.4, "sine", undefined, 55); soplo(t, 0.16, 0.24, 900, 200); }
  if (name === "salta") { nota(260, t, 0.16, 0.14, "square", undefined, 620); soplo(t, 0.12, 0.1, 1200, 2600); }
  if (name === "vuela") { nota(1900, t, 1.25, 0.1, "sine", undefined, 380); soplo(t, 1.2, 0.16, 3600, 500); }
  if (name === "brilla") { up([91, 98, 103], 0.05, 0.6, 0.07, 0, "sine"); metal(0.05, 2900, 0, 1.2); }
  if (name === "titulo") { bum(0.7); up([55, 62, 67, 71, 74], 0.06, 0.7, 0.06, 0, "sawtooth"); tarola(t + 0.3, 0.3); }
  if (name === "ficha") { bum(0.55); tarola(t + 0.12, 0.3); up([62, 67, 74], 0.05, 0.4, 0.07, 0.03); }
  if (name === "hola") up([74, 79, 83, 86], 0.075, 0.22, 0.09, 0);
  if (name === "vs") { bum(0.9); metal(0.12, 300, 0, 1.4); up([43, 50, 55, 58], 0, 1.1, 0.07, 0, "sawtooth"); }
  if (name === "ronda") { tarola(t, 0.3); tarola(t + 0.12, 0.2); tarola(t + 0.24, 0.3); bum(0.5, 0.36); up([67, 74], 0.12, 0.4, 0.08, 0.36); }
  if (name === "racha") { up([67, 71, 74, 79, 83], 0.05, 0.3, 0.1); tarola(t, 0.3); }
  if (name === "rayo") { soplo(t, 0.05, 0.12, 7000, 2600); }
  if (name === "punto") { up([67, 71, 74, 79, 0, 78, 79], 0.085, 0.34, 0.11); bombo(t, 0.5); bombo(t + 0.34, 0.5); }
  if (name === "pierde") up([67, 65, 62, 58, 55], 0.13, 0.36, 0.1, 0, "triangle");
  if (name === "cuete") { nota(500, t, 0.35, 0.05, "sine", undefined, 1700); nota(110, t + 0.36, 0.4, 0.26, "sine", undefined, 40); soplo(t + 0.36, 0.7, 0.2, 5200, 700); }
  if (name === "entra") up([74, 81], 0.08, 0.3, 0.1);
  if (name === "gana") { up([67, 71, 74, 79, 0, 76, 79, 84, 0, 83, 79, 83, 86, 91], 0.11, 0.5, 0.11); for (const d of [0, 0.44, 0.88, 1.1, 1.43]) bombo(t + d, 0.6); }
}
