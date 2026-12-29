// «Las manotas de Robin»: arpa y pizzicato misteriosos para Robin en la entrada; en el juego, un ritmo juguetón de palmas que se apura cuando alguien ya va
// a perder. El manotazo es lo que más se oye. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia, en la menor: de puntitas, como quien trae un secreto
const TUNE = [69, 0, 72, 76, 0, 75, 76, 0, 72, 0, 71, 69, 0, 68, 69, 0, 74, 0, 77, 81, 0, 80, 77, 0, 76, 0, 74, 72, 71, 0, 0, 0, 69, 0, 72, 76, 0, 79, 78, 0, 77, 0, 76, 74, 0, 72, 74, 0, 76, 0, 80, 83, 0, 81, 80, 77, 76, 74, 72, 71, 69, 0, 0, 0];
const BAJO = [45, 52, 45, 52, 50, 57, 52, 56, 45, 52, 50, 57, 52, 56, 45, 45], ACORDE = [[60, 64], [60, 64], [62, 65], [59, 64], [60, 64], [62, 65], [59, 62], [60, 64]];
// En el juego: el mismo tema, picado y con palmas
const RIFF = [57, 0, 60, 57, 64, 0, 63, 64, 57, 0, 60, 57, 67, 0, 64, 60, 62, 0, 65, 62, 69, 0, 68, 65, 64, 0, 68, 64, 71, 68, 64, 62];
let beat = 0, modo = "arpa", prisa = 0;
/** «arpa» = la entrada · «juego» = palmas y riff (`apura` 0–1) · «nada» = puro viento. */
export const musica = (m) => { if (m !== modo) { modo = m; beat = 0; } };
export const apura = (k) => { prisa = k; };
const pizz = (f, at, vol, out, len = 0.16) => { nota(f, at, len, vol, "triangle", out, f * 0.995); nota(f * 2, at, len * 0.5, vol * 0.25, "square", out); };
const arpa = (f, at, vol, out) => { nota(f, at, 0.8, vol, "triangle", out); nota(f * 2.002, at, 0.4, vol * 0.3, "sine", out); };
const bombo = (at, vol, out) => { nota(135, at, 0.18, vol, "sine", out, 42); soplo(at, 0.03, vol * 0.3, 1800, 500, out); };
const palma = (at, vol, out) => { for (const d of [0, 0.011, 0.024]) soplo(at + d, d ? 0.07 : 0.02, vol, 2600, 1300, out); };
s.melodia((at) => {
  const m = s.musica, i = beat++; if (modo === "nada") { if (i % 6 === 0) soplo(at, 1.4, 0.05, 300, 700, m); return 0.2; }
  if (modo === "juego") {
    const paso = 0.128 - prisa * 0.03, q = i % 32, b = q % 8; if (b === 0 || b === 5) bombo(at, 0.46, m); if (b === 2 || b === 6) palma(at, 0.2, m); if (q % 2) soplo(at, 0.025, 0.05, 8600, 6400, m); if (prisa > 0.5 && b === 7) palma(at + paso / 2, 0.12, m);
    const n = RIFF[q]; if (n) { pizz(hz(n), at, 0.12, m); if (prisa > 0.4) nota(hz(n + 12), at, paso, 0.022, "square", m); } if (b % 4 === 0) nota(hz([33, 33, 38, 40][q >> 3] + (b ? 7 : 0)), at, paso * 2.6, 0.2, "triangle", m); return paso;
  }
  const q = i % 64, paso = q % 2 ? 0.125 : 0.175, n = TUNE[q]; if (n) arpa(hz(n), at, 0.1, m); if (q % 4 === 0) pizz(hz(BAJO[q >> 2]), at, 0.17, m, 0.28); if (q % 4 === 2) for (const a of ACORDE[q >> 3]) pizz(hz(a), at, 0.04, m); if (q % 8 === 6) palma(at, 0.05, m); return paso;
});
/** `v` = según el efecto (0–1 o cuántos lleva). */
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, d = 0, type = "square") => list.forEach((n, i) => n && nota(hz(n), t + d + i * gap, len, vol, type));
  const bum = (vol = 0.6, d = 0, f = 118) => { nota(f, t + d, 0.5, vol, "sine", undefined, 30); soplo(t + d, 0.34, vol * 0.6, 1600, 130); };
  /** Una cachetada: el chasquido, el cuerpo y el eco de la plaza. */
  const cachetada = (vol, d = 0) => { for (const e of [0, 0.007, 0.016]) soplo(t + d + e, 0.045, vol, 7200, 1900); soplo(t + d + 0.018, 0.17, vol * 0.75, 2400, 420); nota(310, t + d, 0.13, vol * 0.7, "triangle", undefined, 95); soplo(t + d + 0.16, 0.12, vol * 0.13, 3000, 900); soplo(t + d + 0.31, 0.12, vol * 0.07, 2400, 700); };
  if (name === "salta") { nota(300, t, 0.15, 0.13, "square", undefined, 720); soplo(t, 0.1, 0.08, 1200, 2600); }
  if (name === "voltea") { nota(720, t, 0.2, 0.09, "triangle", undefined, 1500); soplo(t, 0.22, 0.2, 900, 4200); }
  if (name === "boton") { bum(0.62, 0, 160); up([84, 91], 0.045, 0.16, 0.07, 0.01, "sine"); soplo(t, 0.05, 0.3, 1500, 500); }
  if (name === "nada") { nota(190, t, 0.12, 0.3, "sine", undefined, 80); soplo(t, 0.08, 0.14, 700, 250); }
  if (name === "brota") { soplo(t, 0.24, 0.32, 500, 5200); nota(180, t, 0.2, 0.12, "sawtooth", undefined, 540); up([81, 85, 88], 0.028, 0.2, 0.045, 0, "sine"); }
  if (name === "plaf") { cachetada(0.72); bum(0.6, 0, 190); }
  if (name === "plafote") { cachetada(0.95); bum(1, 0, 120); bum(0.5, 0.09, 70); soplo(t + 0.08, 1.1, 0.24, 900, 90); }
  if (name === "esquiva") { soplo(t, 0.2, 0.34, 4600, 700); nota(1250, t, 0.17, 0.05, "sine", undefined, 480); }
  if (name === "regresa") { cachetada(0.72); up([76, 72, 67, 60], 0.07, 0.2, 0.09, 0.1, "triangle"); }
  if (name === "aviso") { up([57, 60, 63, 66], 0.09, 0.26, 0.07, 0, "sawtooth"); soplo(t, 0.7, 0.12, 300, 1700); }
  if (name === "cae") { nota(180, t, 0.18, 0.34, "sine", undefined, 55); soplo(t, 0.14, 0.2, 900, 200); }
  if (name === "lento") { nota(330, t, 0.5, 0.12, "sine", undefined, 70); soplo(t, 0.5, 0.12, 2200, 200); }
  if (name === "vuela") { nota(1900, t, 1.25, 0.1, "sine", undefined, 380); soplo(t, 1.2, 0.16, 3600, 500); }
  if (name === "brilla") { up([91, 98, 103], 0.05, 0.6, 0.07, 0, "sine"); }
  if (name === "titulo") { bum(0.6); up([57, 64, 69, 72, 76, 81], 0.05, 0.8, 0.06, 0, "triangle"); palma(t + 0.42, 0.3); palma(t + 0.56, 0.3); }
  if (name === "ficha") { bum(0.5); palma(t + 0.12, 0.28); up([64, 69, 76], 0.05, 0.4, 0.07, 0.03); }
  if (name === "hola") up([69, 72, 76, 81, 84, 88], 0.05, 0.5, 0.06, 0, "triangle");
  if (name === "risa") up([67, 71, 67, 71, 67, 71], 0.09, 0.08, 0.07, 0, "square");
  if (name === "vs") { bum(0.9); palma(t, 0.4); up([45, 52, 57, 60], 0, 1.1, 0.07, 0, "sawtooth"); }
  if (name === "ronda") { palma(t, 0.3); palma(t + 0.14, 0.3); palma(t + 0.28, 0.4); bum(0.5, 0.28); up([69, 76], 0.12, 0.4, 0.08, 0.28); }
  if (name === "ya") { up([81, 88], 0.06, 0.3, 0.1); bum(0.4); }
  if (name === "tiempo") { for (const d of [0, 0.16, 0.32]) { nota(1180, t + d, 0.3, 0.1, "square", undefined, 1170); soplo(t + d, 0.05, 0.1, 6000, 3000); } }
  if (name === "tic") nota(v ? 1300 : 980, t, 0.05, 0.08, "square");
  if (name === "subita") { bum(0.9, 0, 90); up([57, 58, 57, 58, 57, 63], 0.1, 0.24, 0.08, 0, "sawtooth"); }
  if (name === "punto") { up([69, 73, 76, 81, 0, 80, 81], 0.085, 0.34, 0.11); bombo(t, 0.5); bombo(t + 0.34, 0.5); }
  if (name === "pierde") up([69, 67, 64, 60, 57], 0.13, 0.36, 0.1, 0, "triangle");
  if (name === "cuete") { nota(500, t, 0.35, 0.05, "sine", undefined, 1700); nota(110, t + 0.36, 0.4, 0.26, "sine", undefined, 40); soplo(t + 0.36, 0.7, 0.2, 5200, 700); }
  if (name === "entra") up([76, 81], 0.08, 0.3, 0.1);
  if (name === "gana") { up([69, 73, 76, 81, 0, 78, 81, 85, 0, 83, 81, 85, 88, 93], 0.11, 0.5, 0.11); for (const d of [0, 0.44, 0.88, 1.1, 1.43]) { bombo(t + d, 0.6); palma(t + d, 0.3); } }
}
