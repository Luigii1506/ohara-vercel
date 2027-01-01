// Sonidos de la prueba de manejo: el motor de aire, el derrape y los turbos.
import { crearSonido, despierta } from "../motor/sonido.js";
const s = crearSonido(); let mot = null;
despierta(() => s.abrir());
function motor() { if (mot || !s.listo) return; const out = s.lado(0), ctx = out.context, g = ctx.createGain(), f = ctx.createBiquadFilter(), a = ctx.createOscillator(), b = ctx.createOscillator(), n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = ctx.createGain(), buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  a.type = "sawtooth"; b.type = "triangle"; f.type = "lowpass"; f.frequency.value = 500; g.gain.value = 0; a.connect(f); b.connect(f); f.connect(g); g.connect(out); n.buffer = buf; n.loop = true; nf.type = "bandpass"; nf.Q.value = 0.9; ng.gain.value = 0; n.connect(nf); nf.connect(ng); ng.connect(out); a.start(); b.start(); n.start(); mot = { ctx, g, f, a, b, nf, ng }; }
export const callar = (m) => s.callar(m);
/** v = 0 a 1.4 · der = derrapando */
export function sigue(v, der, aire, on) { motor(); if (!mot) return; const t = mot.ctx.currentTime, h = 62 + v * 78; mot.a.frequency.setTargetAtTime(h, t, 0.06); mot.b.frequency.setTargetAtTime(h * 2.01, t, 0.06); mot.f.frequency.setTargetAtTime(260 + v * 620, t, 0.08); mot.g.gain.setTargetAtTime(on ? 0.035 + v * 0.02 : 0, t, 0.1); mot.nf.frequency.setTargetAtTime(der ? 2600 : aire ? 700 : 1200, t, 0.06); mot.ng.gain.setTargetAtTime(on ? (der ? 0.075 : 0.012 + v * 0.022) : 0, t, 0.06); }
const ya = () => s.hora + 0.01, si = (f) => (...a) => s.listo && f(...a);
export const pip = si((alto) => s.nota(alto ? 880 : 440, ya(), alto ? 0.5 : 0.16, 0.22, "square"));
export const chispa = si((n) => { for (let i = 0; i < 2; i++) s.nota([0, 740, 988, 1318][n] * (i ? 1.5 : 1), ya() + i * 0.06, 0.14, 0.12, "triangle"); });
export const turbo = si((n) => { s.soplo(ya(), 0.35 + n * 0.1, 0.3, 500, 3200); s.nota(180, ya(), 0.3, 0.14, "sawtooth", undefined, 520); });
export const brinca = si(() => s.nota(300, ya(), 0.1, 0.1, "sine", undefined, 520));
export const choca = si(() => { s.soplo(ya(), 0.16, 0.35, 900, 160); s.nota(120, ya(), 0.14, 0.25, "sine", undefined, 50); });
export const caja = si(() => { for (let i = 0; i < 4; i++) s.nota(1040 * 1.2 ** i, ya() + i * 0.035, 0.1, 0.1, "triangle"); });
export const toca = si(() => s.nota(1250, ya(), 0.035, 0.05, "square"));
export const listo = si(() => { s.nota(988, ya(), 0.12, 0.15, "triangle"); s.nota(1318, ya() + 0.09, 0.22, 0.15, "triangle"); });
export const cae = si(() => s.nota(700, ya(), 0.8, 0.16, "sine", undefined, 120));
export const meta = si(() => [523, 659, 784, 1046].forEach((f, i) => s.nota(f, ya() + i * 0.13, i === 3 ? 0.7 : 0.16, 0.18, "square")));
