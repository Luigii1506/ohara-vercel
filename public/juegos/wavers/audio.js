// El sonido de «Carrera de wavers»: el motor de aire, los turbos, los objetos y una canción propia para cada pista (Playa Ángel: marimba y ukulele · Upper Yard: tambores y flauta · La tormenta
// de Enel: campanas y bajo que corre). En la última vuelta la música sube de tono y se apura. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s; let mot = null;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;

// ---------- La música ----------
// Cada renglón es un compás de 16. 0 = silencio. Melodías propias.
const TEMAS = {
  playa: { dur: 0.112, raiz: [53, 53, 58, 60, 50, 55, 60, 60], ac: [[65, 69, 72], [65, 69, 72], [65, 70, 74], [64, 67, 72], [65, 69, 74], [65, 70, 74], [64, 67, 72], [64, 70, 72]],
    canto: [[77, 0, 0, 81, 0, 0, 84, 0, 0, 86, 0, 84, 0, 81, 0, 0], [82, 0, 81, 0, 79, 0, 77, 0, 0, 0, 72, 0, 74, 0, 77, 0], [82, 0, 0, 86, 0, 0, 89, 0, 0, 86, 0, 84, 0, 82, 0, 0], [84, 0, 82, 0, 81, 0, 79, 0, 0, 0, 0, 0, 76, 0, 79, 0],
      [81, 0, 0, 84, 0, 0, 86, 0, 89, 0, 0, 86, 0, 84, 0, 0], [86, 0, 84, 0, 82, 0, 79, 0, 0, 0, 82, 0, 84, 0, 86, 0], [88, 0, 0, 86, 0, 0, 84, 0, 0, 82, 0, 0, 79, 0, 76, 0], [77, 0, 0, 0, 81, 0, 84, 0, 89, 0, 0, 0, 0, 0, 0, 0]] },
  bosque: { dur: 0.118, raiz: [50, 50, 46, 48, 50, 53, 46, 45], ac: [[62, 65, 69], [62, 65, 69], [62, 65, 70], [60, 64, 67], [62, 65, 69], [60, 65, 69], [62, 65, 70], [61, 64, 69]],
    canto: [[74, 0, 0, 0, 77, 0, 76, 0, 74, 0, 0, 69, 0, 0, 72, 0], [74, 0, 0, 0, 0, 0, 69, 0, 72, 0, 74, 0, 77, 0, 79, 0], [81, 0, 0, 0, 79, 0, 77, 0, 74, 0, 0, 70, 0, 0, 74, 0], [76, 0, 0, 0, 0, 0, 72, 0, 74, 0, 76, 0, 79, 0, 76, 0],
      [81, 0, 0, 0, 84, 0, 82, 0, 81, 0, 0, 77, 0, 0, 74, 0], [81, 0, 0, 84, 0, 0, 86, 0, 0, 0, 84, 0, 81, 0, 77, 0], [82, 0, 81, 0, 79, 0, 77, 0, 79, 0, 77, 0, 74, 0, 70, 0], [73, 0, 0, 0, 76, 0, 79, 0, 81, 0, 0, 0, 0, 0, 0, 0]] },
  tormenta: { dur: 0.1, raiz: [52, 48, 50, 47, 52, 48, 45, 47], ac: [[64, 67, 71], [64, 67, 72], [62, 66, 69], [63, 66, 71], [64, 67, 71], [64, 67, 72], [64, 69, 72], [63, 66, 71]],
    canto: [[76, 0, 0, 79, 0, 0, 83, 0, 0, 0, 81, 0, 79, 0, 78, 0], [79, 0, 0, 76, 0, 0, 72, 0, 0, 0, 76, 0, 79, 0, 84, 0], [81, 0, 0, 78, 0, 0, 74, 0, 0, 0, 78, 0, 81, 0, 86, 0], [83, 0, 0, 0, 0, 0, 87, 0, 83, 0, 78, 0, 75, 0, 78, 0],
      [88, 0, 0, 86, 0, 0, 83, 0, 0, 0, 79, 0, 83, 0, 86, 0], [84, 0, 0, 83, 0, 0, 79, 0, 0, 0, 76, 0, 79, 0, 84, 0], [81, 0, 84, 0, 88, 0, 84, 0, 81, 0, 79, 0, 76, 0, 72, 0], [75, 0, 78, 0, 83, 0, 87, 0, 90, 0, 0, 0, 0, 0, 0, 0]] },
};
let cual = "playa", modo = "nada", paso = 0;
/** "calma" (esperando, entrada, resultados) | "carrera" | "ultima" | "nada". */
export function ponte(m, pista = cual) { if (pista !== cual) { cual = pista; paso = 0; } modo = m; }
const marimba = (n, at, v, m) => { nota(hz(n), at, 0.28, 0.13 * v, "sine", m); nota(hz(n) * 4, at, 0.06, 0.035 * v, "sine", m); }, flauta = (n, at, v, m) => { nota(hz(n), at, 0.36, 0.1 * v, "triangle", m); nota(hz(n) * 2, at + 0.01, 0.24, 0.02 * v, "sine", m); soplo(at, 0.07, 0.03 * v, 3800, 2600, m); }, campana = (n, at, v, m) => { nota(hz(n), at, 0.42, 0.085 * v, "triangle", m); nota(hz(n) * 2.76, at, 0.22, 0.022 * v, "sine", m); nota(hz(n) * 2, at, 0.3, 0.03 * v, "square", m); }, VOZ = { playa: marimba, bosque: flauta, tormenta: campana };
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, q = TEMAS[cual], i = paso++, c = Math.floor(i / 16) % 8, p = i % 16, calma = modo === "calma", ult = modo === "ultima", sube = ult ? 2 : 0, dur = q.dur * (calma ? 1.28 : ult ? 0.86 : 1), n = q.canto[c][p], b = Math.floor(i / 128) % 2;
  if (n && !(calma && c % 4 === 3)) { VOZ[cual](n + sube, at, calma ? 0.75 : 1, m); if (b && !calma) VOZ[cual](n + sube - (cual === "bosque" ? 5 : 12), at, 0.4, m); }
  const r = q.raiz[c] + sube;
  if (cual === "playa") { if ([0, 6, 8, 14].includes(p)) nota(hz(r - 12 + (p === 6 || p === 14 ? 7 : 0)), at, dur * 2.2, 0.26, "triangle", m); if (p % 4 === 2) q.ac[c].forEach((x, k) => nota(hz(x + sube), at + k * 0.007, dur * 1.1, 0.035, "sawtooth", m)); }
  if (cual === "bosque") { if ([0, 3, 6, 8, 11, 14].includes(p)) nota(hz(r - 12 + (p === 11 ? 7 : 0)), at, dur * 1.7, 0.24, "triangle", m); if ([0, 3, 6, 10, 12].includes(p)) nota(p === 0 ? 105 : 150, at, 0.2, calma ? 0.16 : 0.32, "sine", m, p === 0 ? 48 : 78); if (p === 8 && !calma) q.ac[c].forEach((x) => nota(hz(x + sube), at, dur * 5, 0.022, "sawtooth", m)); }
  if (cual === "tormenta") { if (p % 2 === 0) nota(hz(r - 12 + (p % 8 === 6 ? 12 : 0)), at, dur * 1.5, calma ? 0.12 : 0.19, "sawtooth", m); if (p % 8 === 0) q.ac[c].forEach((x) => nota(hz(x + sube), at, dur * 6.5, 0.026, "square", m)); }
  if (!calma) { if (p % 4 === 0 && (cual !== "bosque" || ult)) nota(128, at, 0.12, 0.36, "sine", m, 44); if (p % 8 === 4) { soplo(at, 0.1, 0.17, 2300, 1300, m); nota(210, at, 0.06, 0.09, "triangle", m, 130); } if (p % 2 === 0) soplo(at, 0.025, p % 4 === 2 ? 0.07 : 0.035, 8600, 7200, m); if (ult && p % 2) soplo(at, 0.02, 0.04, 9000, 7600, m); } else if (p % 4 === 2) soplo(at, 0.03, 0.025, 7000, 5200, m);
  return dur;
});

// ---------- El motor ----------
function motor() {
  if (mot || !s.listo) return; const out = s.lado(0), ctx = out.context, g = ctx.createGain(), f = ctx.createBiquadFilter(), a = ctx.createOscillator(), b = ctx.createOscillator(), n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = ctx.createGain(), buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  a.type = "sawtooth"; b.type = "triangle"; f.type = "lowpass"; f.frequency.value = 500; g.gain.value = 0; a.connect(f); b.connect(f); f.connect(g); g.connect(out); n.buffer = buf; n.loop = true; nf.type = "bandpass"; nf.Q.value = 0.9; ng.gain.value = 0; n.connect(nf); nf.connect(ng); ng.connect(out); a.start(); b.start(); n.start(); mot = { ctx, g, f, a, b, nf, ng };
}
/** v = 0 a 1.4 · der = derrapando */
export function sigue(v, der, aire, on) { if (on) motor(); if (!mot) return; const t = mot.ctx.currentTime, h = 62 + v * 78; mot.a.frequency.setTargetAtTime(h, t, 0.06); mot.b.frequency.setTargetAtTime(h * 2.01, t, 0.06); mot.f.frequency.setTargetAtTime(260 + v * 620, t, 0.08); mot.g.gain.setTargetAtTime(on ? 0.028 + v * 0.016 : 0, t, 0.1); mot.nf.frequency.setTargetAtTime(der ? 2600 : aire ? 700 : 1200, t, 0.06); mot.ng.gain.setTargetAtTime(on ? (der ? 0.07 : 0.01 + v * 0.02) : 0, t, 0.06); }

// ---------- Los efectos ----------
/** `v` = qué tan fuerte (lo de lejos, menos) · `p` = de qué lado (−1 a 1) · `n` = cuál. */
export function efecto(name, v = 1, n = 0, p = 0) {
  if (!s.listo || v < 0.04) return; const t = s.hora + 0.005, o = p ? s.lado(p) : undefined, up = (l, gap, len, vol, type = "triangle") => l.forEach((x, i) => x && nota(hz(x), t + i * gap, len, vol * v, type, o)), N = (f, d, len, vol, type, a) => nota(f, t + d, len, vol * v, type, o, a), S = (d, len, vol, a, b) => soplo(t + d, len, vol * v, a, b, o);
  switch (name) {
    case "pip": N(440, 0, 0.18, 0.22, "square"); N(880, 0, 0.1, 0.06, "sine"); break;
    case "ya": N(880, 0, 0.6, 0.22, "square"); up([84, 88, 91], 0.05, 0.5, 0.12); break;
    case "chispa": for (let i = 0; i < 2; i++) N([0, 740, 988, 1318][n] * (i ? 1.5 : 1), i * 0.06, 0.14, 0.12, "triangle"); break;
    case "turbo": S(0, 0.4 + n * 0.06, 0.3, 500, 3200); N(180, 0, 0.32, 0.14, "sawtooth", 540); break;
    case "brinca": N(300, 0, 0.1, 0.1, "sine", 520); break;
    case "truco": up([79, 84, 88, 96], 0.05, 0.22, 0.14); S(0, 0.28, 0.2, 900, 4200); break;
    case "choca": S(0, 0.16, 0.35, 900, 160); N(120, 0, 0.14, 0.25, "sine", 50); break;
    case "caja": for (let i = 0; i < 4; i++) N(1040 * 1.2 ** i, i * 0.035, 0.1, 0.1, "triangle"); S(0, 0.12, 0.12, 5200, 2600); break;
    case "tic": N(1180 + n * 130, 0, 0.035, 0.05, "square"); break;
    case "listo": up([83, 88], 0.09, 0.2, 0.15); break;
    case "frenesi": up([76, 79, 83, 88, 91, 95, 100], 0.05, 0.3, 0.15, "square"); S(0, 0.5, 0.2, 800, 5200); break;
    case "oro": N(1568, 0, 0.07, 0.07, "square"); N(2093, 0.055, 0.16, 0.07, "square"); break;
    case "cae": N(700, 0, 0.8, 0.16, "sine", 120); break;
    case "saca": up([79, 84, 91], 0.07, 0.25, 0.12); for (let i = 0; i < 3; i++) S(i * 0.13, 0.1, 0.14, 700, 300); break;
    case "avienta": S(0, 0.2, 0.3, 600, 2600); N(330, 0, 0.16, 0.14, "triangle", 620); break;
    case "nube": N(260, 0, 0.22, 0.2, "sine", 110); S(0.03, 0.16, 0.16, 600, 240); break;
    case "pica": N(520, 0, 0.1, 0.12, "sine", 300); break;
    case "pega": S(0, 0.2, 0.5, 2600, 260); N(160, 0, 0.3, 0.45, "sine", 44); for (let i = 0; i < 3; i++) N(900 - i * 170, 0.06 + i * 0.1, 0.13, 0.1, "triangle", 520 - i * 90); break;
    case "ledi": up([88, 93], 0.07, 0.18, 0.14, "square"); break;
    case "tapa": N(620, 0, 0.16, 0.2, "triangle", 1100); S(0, 0.12, 0.2, 1800, 700); break;
    case "sirena": up([88, 84, 88, 84], 0.11, 0.1, 0.13, "square"); break;
    case "nubarron": N(70, 0, 1.1, 0.4, "sine", 36); S(0, 1, 0.24, 180, 90); break;
    case "trueno": S(0, 0.1, 0.8, 7800, 900); S(0.05, 1.1, 0.5, 700, 70); N(90, 0, 0.9, 0.6, "sine", 28); N(1800, 0, 0.08, 0.16, "sawtooth", 200); break;
    case "raigo": for (let i = 0; i < 4; i++) { S(i * 0.16, 0.12, 0.6, 7000, 800); N(110 - i * 12, i * 0.16, 0.5, 0.5, "sine", 30); } S(0.1, 1.8, 0.5, 500, 60); break;
    case "chico": N(880, 0, 0.5, 0.16, "sine", 1900); break;
    case "mantra": up([72, 76, 79, 84, 88, 91, 96], 0.045, 0.5, 0.12); break;
    case "silbato": for (let i = 0; i < 2; i++) { N(2300, i * 0.2, 0.17, 0.16, "sine", 2700); N(2340, i * 0.2, 0.17, 0.08, "square", 2740); } break;
    case "impacto": S(0, 0.5, 0.6, 300, 3800); N(70, 0, 0.6, 0.6, "sine", 30); N(1200, 0, 0.3, 0.1, "triangle", 300); break;
    case "viento": S(0, 0.9, 0.2, 400, 1700); up([72, 79, 84], 0.08, 0.4, 0.08); break;
    case "ola": S(0, 0.45, 0.26, 500, 1500); break;
    case "pasa": S(0, 0.3, 0.16, 1700, 420); break;
    case "sube": up([84, 91], 0.05, 0.12, 0.09, "square"); break;
    case "baja": up([79, 74], 0.06, 0.12, 0.07, "square"); break;
    case "ultima": up([79, 79, 79, 84, 0, 83, 84, 88], 0.085, 0.24, 0.17, "square"); up([55, 0, 55, 60], 0.17, 0.3, 0.14, "sawtooth"); break;
    case "meta": up([72, 76, 79, 84, 0, 79, 84], 0.12, 0.4, 0.17, "square"); up([48, 0, 55, 0, 60], 0.12, 0.5, 0.16); break;
    case "fila": N(640 + n * 46, 0, 0.09, 0.08, "triangle"); break;
    case "entra": up([74, 79], 0.07, 0.2, 0.12); break;
    case "gana": up([72, 76, 79, 84, 0, 83, 84, 88, 91, 96], 0.11, 0.7, 0.16); up([48, 0, 55, 0, 60, 0, 55, 0, 60], 0.11, 0.5, 0.12); for (let i = 0; i < 16; i++) N(hz(96 + [0, 4, 7, 12][i % 4]), 1.05 + i * 0.06, 0.3, 0.045, "sine"); break;
  }
}
