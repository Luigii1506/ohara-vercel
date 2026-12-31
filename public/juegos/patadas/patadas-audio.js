// «Duelo de patadas»: aire de Alabasta. En la entrada, una melodía de desierto con su tambor de mano; en el duelo, el puro tambor y un bajo que aprietan cuando se
// acaba el tiempo. Lo que más se oye son las patadas: el viento cuando salen, el zapato que truena y el «cuac» del cisne. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia, en la escala del desierto (re, mi♭, fa♯, sol, la, si♭, do)
const TUNE = [62, 0, 66, 67, 69, 0, 70, 69, 67, 0, 66, 67, 66, 63, 62, 0, 69, 0, 70, 72, 74, 0, 72, 70, 69, 67, 66, 67, 63, 0, 62, 0], BAJO = [38, 38, 43, 38, 45, 43, 39, 38];
const RIFF = [38, 0, 38, 0, 0, 39, 0, 38, 38, 0, 42, 0, 43, 0, 42, 39];
let beat = 0, modo = "plaza", prisa = 0;
/** «plaza» = la entrada · «duelo» = tambor y bajo (`apura` 0–1) · «nada» = el viento del desierto. */
export const musica = (m) => { if (m !== modo) { modo = m; beat = 0; } };
export const apura = (k) => { prisa = k; };
const dum = (at, vol, out) => { nota(118, at, 0.2, vol, "sine", out, 62); soplo(at, 0.03, vol * 0.25, 900, 300, out); }, tek = (at, vol, out) => { nota(520, at, 0.05, vol * 0.6, "triangle", out, 380); soplo(at, 0.04, vol, 5200, 2600, out); }, oud = (f, at, len, vol, out) => { nota(f, at, len, vol, "sawtooth", out); nota(f * 2.003, at, len * 0.5, vol * 0.35, "triangle", out); }, flauta = (f, at, len, vol, out) => { nota(f, at, len, vol, "triangle", out); nota(f * 1.006, at, len, vol * 0.4, "square", out); };
// El ritmo del tambor de mano: dum tek · tek dum · tek ·
const RITMO = [1, 0, 2, 0, 0, 2, 0, 2, 1, 0, 1, 0, 2, 0, 0, 2];
s.melodia((at) => {
  const m = s.musica, i = beat++; if (modo === "nada") { if (i % 6 === 0) soplo(at, 1.5, 0.05, 260, 620, m); return 0.2; }
  if (modo === "duelo") {
    const paso = 0.128 - prisa * 0.03, q = i % 16, r = RITMO[q]; if (r === 1) dum(at, 0.52, m); if (r === 2) tek(at, 0.15, m); if (prisa > 0.4 && q % 2) tek(at, 0.06, m); if (prisa > 0.4 && q % 4 === 0) dum(at, 0.3, m);
    const n = RIFF[q]; if (n) { nota(hz(n), at, paso * 1.7, 0.2, "triangle", m); oud(hz(n + 12), at, paso * 1.2, 0.036, m); if (prisa > 0.5) oud(hz(n + 24), at, paso, 0.018, m); } return paso;
  }
  const q = i % 32, paso = 0.155, n = TUNE[q], r = RITMO[q % 16]; if (n) { flauta(hz(n + 12), at, 0.24, 0.05, m); oud(hz(n), at, 0.2, 0.026, m); } if (q % 4 === 0) nota(hz(BAJO[q >> 2]), at, 0.42, 0.2, "triangle", m); if (r === 1) dum(at, 0.42, m); if (r === 2) tek(at, 0.12, m); if (q % 8 === 6) soplo(at, 0.09, 0.05, 9000, 7000, m); return paso;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, d = 0, type = "square") => list.forEach((n, i) => n && nota(hz(n), t + d + i * gap, len, vol, type));
  const bum = (vol = 0.6, d = 0, f = 118) => { nota(f, t + d, 0.5, vol, "sine", undefined, 30); soplo(t + d, 0.34, vol * 0.6, 1600, 130); }, gente = (vol, len = 0.9, de = 500, a = 1300) => soplo(t, len, vol, de, a);
  /** El pie contra el otro: seco arriba, gordo abajo. */
  const suela = (vol, f = 200, d = 0) => { soplo(t + d, 0.04, vol, 6200, 1800); soplo(t + d + 0.014, 0.15, vol * 0.85, 1900, 260); nota(f, t + d, 0.18, vol, "triangle", undefined, 52); }, cuac = (d = 0, vol = 0.12) => { nota(620, t + d, 0.1, vol, "sawtooth", undefined, 430); nota(930, t + d, 0.08, vol * 0.5, "square", undefined, 640); };
  const campana = (d = 0, vol = 0.16) => { for (const [f, k] of [[392, 1], [784, 0.6], [1180, 0.5], [2090, 0.2]]) nota(f, t + d, 1.6, vol * k, "sine"); soplo(t + d, 0.02, vol, 7000, 4000); };
  if (name === "brinca") { soplo(t, 0.14, 0.2, 500, 2100); nota(230 * v, t, 0.15, 0.13, "triangle", undefined, 520 * v); }
  if (name === "patea") { soplo(t, 0.2, 0.42, 4200, 700); nota(880 * v, t, 0.17, 0.09, "sawtooth", undefined, 240 * v); }
  if (name === "cisne") { soplo(t, 0.2, 0.36, 3600, 800); cuac(); }
  if (name === "atras") { soplo(t, 0.13, 0.22, 1700, 500); nota(420, t, 0.1, 0.08, "triangle", undefined, 260); }
  if (name === "piso") { soplo(t, 0.07, 0.15, 900, 260); nota(130, t, 0.08, 0.16, "sine", undefined, 70); }
  if (name === "pisada") { soplo(t, 0.12, 0.26, 1100, 220); nota(120, t, 0.13, 0.3, "sine", undefined, 48); }
  if (name === "choque") { suela(0.7, 330); nota(1560, t, 0.4, 0.09, "sine"); nota(2330, t, 0.3, 0.06, "sine"); gente(0.14, 0.5); }
  if (name === "pega") { suela(1, 185); bum(0.9, 0, 128); up([86, 81, 74], 0.03, 0.2, 0.05, 0.02); gente(0.22); }
  if (name === "cara") { suela(1, 230); bum(1, 0, 140); up([93, 86, 78], 0.03, 0.28, 0.07, 0.02); gente(0.28); }
  if (name === "nocaut") { suela(1, 150); bum(1, 0, 150); bum(0.6, 0.1, 70); soplo(t + 0.08, 1.1, 0.26, 900, 90); gente(0.3, 1.6, 400, 1700); }
  if (name === "vuela") { nota(1700, t, 0.8, 0.09, "sine", undefined, 380); soplo(t, 0.7, 0.16, 3400, 500); }
  if (name === "cae") { nota(150, t, 0.2, 0.42, "sine", undefined, 48); soplo(t, 0.2, 0.26, 900, 200); }
  if (name === "pared") { bum(1, 0, 96); bum(0.7, 0.07, 60); soplo(t, 0.7, 0.6, 1400, 120); for (let i = 0; i < 6; i++) nota(160 + Math.random() * 220, t + 0.16 + i * 0.09, 0.07, 0.12, "triangle", undefined, 80); }
  if (name === "patitas") nota(300 * v, t, 0.05, 0.05, "square", undefined, 240 * v);
  if (name === "truena") { soplo(t, 1.6, 0.4, 420, 60); nota(58, t, 1.3, 0.3, "sine", undefined, 28); }
  if (name === "llueve") soplo(t, 5.5, 0.085, 5200, 6400);
  if (name === "arco") up([74, 78, 81, 86, 90, 93, 98], 0.075, 0.8, 0.05, 0, "sine");
  if (name === "campana") campana(); if (name === "campana3") { campana(0, 0.2); campana(0.42, 0.18); campana(0.84, 0.16); }
  if (name === "titulo") { bum(0.6); [62, 66, 69, 74].forEach((n, i) => oud(hz(n), t + i * 0.07, 0.8, 0.055)); campana(0.36, 0.1); }
  if (name === "ficha") { bum(0.5); up([62, 66, 74], 0.05, 0.4, 0.06, 0.03, "sawtooth"); }
  if (name === "hola") up([74, 78, 79, 81, 86], 0.055, 0.4, 0.06, 0, "triangle");
  if (name === "cuac") { cuac(0, 0.13); cuac(0.15, 0.13); }
  if (name === "puf") { soplo(t, 0.3, 0.4, 500, 2600); up([74, 78, 81], 0.05, 0.3, 0.06, 0.05, "triangle"); }
  if (name === "vs") { bum(0.9); campana(0, 0.14); up([38, 45, 50, 54], 0, 1.1, 0.07, 0, "sawtooth"); }
  if (name === "ronda") { dum(t, 0.6); tek(t + 0.13, 0.24); tek(t + 0.26, 0.24); dum(t + 0.39, 0.7); [62, 66, 69].forEach((n, i) => flauta(hz(n + 12), t + i * 0.13, i === 2 ? 0.5 : 0.12, 0.06)); }
  if (name === "ya") { dum(t, 0.7); tek(t, 0.3); up([74, 81], 0.05, 0.3, 0.08); }
  if (name === "tic") nota(v ? 1300 : 980, t, 0.05, 0.08, "square");
  if (name === "raya") { up([62, 66, 69, 74], 0.05, 0.6, 0.06, 0, "triangle"); soplo(t, 0.8, 0.12, 2400, 6800); }
  if (name === "mide") up([60 + v * 5, 67 + v * 5], 0.06, 0.24, 0.09);
  if (name === "moneda") for (let i = 0; i < 9; i++) nota(2100 + (i % 2) * 260, t + i * 0.1, 0.09, 0.05, "sine");
  if (name === "punto") { up([69, 74, 78, 81, 0, 78, 81], 0.085, 0.34, 0.09); dum(t, 0.5); dum(t + 0.34, 0.5); }
  if (name === "pierde") up([69, 67, 66, 63, 62], 0.13, 0.36, 0.1, 0, "triangle");
  if (name === "empate") up([69, 69, 0, 66, 69], 0.1, 0.26, 0.08, 0, "triangle");
  if (name === "cuete") { nota(500, t, 0.35, 0.05, "sine", undefined, 1700); nota(110, t + 0.36, 0.4, 0.26, "sine", undefined, 40); soplo(t + 0.36, 0.7, 0.2, 5200, 700); }
  if (name === "entra") up([74, 81], 0.08, 0.3, 0.1);
  if (name === "gana") { up([69, 74, 78, 81, 0, 78, 81, 86, 0, 84, 81, 86, 90, 93], 0.11, 0.5, 0.09); for (const d of [0, 0.44, 0.88, 1.1, 1.43]) { dum(t + d, 0.6); tek(t + d, 0.24); } gente(0.26, 2.4, 500, 1500); }
}
