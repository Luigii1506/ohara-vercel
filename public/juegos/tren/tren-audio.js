// Música y efectos hechos con código (nada grabado). Melodía propia en 6/8, de barco pirata.
import { bajaMusica } from "../motor/habla.js";
import { contexto } from "../motor/sonido.js";
let ctx, mio, master, music, noise, beat = 0, nextAt = 0, chuf = 0, mode = 0, muted = false, level = 0, turbo = false;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const CH = [[45, 57, 60, 64], [45, 57, 60, 64], [43, 55, 59, 62], [43, 55, 59, 62], [41, 57, 60, 65], [48, 55, 60, 64], [40, 56, 59, 64], [45, 57, 60, 64]];
const TUNE = [69, 0, 71, 72, 0, 69, 76, 0, 74, 72, 71, 69, 71, 0, 67, 74, 0, 71, 79, 0, 77, 74, 0, 71, 72, 0, 69, 77, 0, 76, 76, 0, 72, 67, 0, 72, 71, 0, 68, 76, 0, 74, 69, 0, 0, 81, 0, 0];
export function unlock() {
  if (ctx) return ctx.resume();
  const c = contexto(); ctx = c.ctx; mio = c.mio; if (ctx.state !== "running") ctx.resume(); master = ctx.createGain(); master.gain.value = muted ? 0 : 1; const lim = ctx.createDynamicsCompressor(); master.connect(lim).connect(c.salida); music = ctx.createGain(); music.gain.value = 0.42; music.connect(bajaMusica(ctx, lim));
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; nextAt = ctx.currentTime + 0.1; setInterval(schedule, 60);
}
export const setMuted = (m) => { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.02); };
export const setMusic = (v) => music?.gain.setTargetAtTime(v, ctx.currentTime, 0.1);
export const setZone = (z) => { mode = z; };
export const setTurbo = (v) => { turbo = v; };
export const setDrive = (v) => { level = v; };
export const suspend = () => mio && ctx?.suspend();
export const resume = () => ctx?.resume();
function tone(f, at, len, vol, type = "sine", out = master, slide = 0) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + len); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + len); o.connect(g).connect(out); o.start(at); o.stop(at + len + 0.03); }
function hiss(at, len, vol, from, to, out = master) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = "bandpass"; f.Q.value = 0.8; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + len); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len); s.connect(f).connect(g).connect(out); s.start(at, Math.random() * 0.4, len); }
function schedule() {
  if (ctx.state !== "running") return; if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
  while (nextAt < ctx.currentTime + 0.2) {
    const len = (0.152 - 0.03 * level) * (mode === 3 ? 0.84 : turbo ? 0.74 : 1), i = beat % 48, ch = CH[Math.floor(i / 6)], n = TUNE[i], up = Math.floor(beat / 48) % 4 === 3 || turbo ? 12 : 0, lead = ["triangle", "square", "sine", "sawtooth"][mode], v = [0.12, 0.05, 0.13, 0.055][mode];
    if (n) { tone(hz(n + up), nextAt, mode === 2 ? 0.6 : 0.26, v, lead, music); if (mode !== 1) tone(hz(n + 12 + up), nextAt, 0.14, 0.03, "sine", music); }
    if (i % 6 === 0) tone(hz(ch[0]), nextAt, 0.34, 0.26, "triangle", music); if (i % 6 === 3) tone(hz(ch[0] + 7), nextAt, 0.26, 0.17, "triangle", music);
    if (i % 3) tone(hz(ch[1 + (i % 3)]), nextAt, 0.13, 0.05, "square", music); if (i % 6 === 3) hiss(nextAt, 0.09, 0.13, 2200, 1200, music); if (i % 6 === 0) tone(110, nextAt, 0.12, 0.3, "sine", music, 45); if (mode === 1 && i % 2) hiss(nextAt, 0.04, 0.07, 5200, 4000, music);
    beat++; nextAt += len;
  }
}
/** El «chucu chucu»: se llama cada cuadro con lo que avanzó el tren. */
export function wheels(dist) { const n = Math.floor(dist / 2.6); if (n !== chuf) { chuf = n; if (ctx?.state === "running") hiss(ctx.currentTime, 0.1, n % 4 ? 0.05 : 0.1, n % 2 ? 900 : 1300, 420); } }
const SC = [0, 2, 4, 7, 9];
export function sfx(name, a = 0) {
  if (!ctx || ctx.state !== "running") return; const t = ctx.currentTime;
  if (name === "carta") { const k = Math.min(a, 14), n = 74 + SC[k % 5] + 12 * Math.floor(k / 5); tone(hz(n), t, 0.18, 0.17, "triangle"); tone(hz(n + 7), t + 0.04, 0.2, 0.09); }
  if (name === "tesoro") [76, 80, 83, 88, 92, 95].forEach((n, i) => tone(hz(n), t + i * 0.055, 0.45, 0.14, "triangle"));
  if (name === "farol") [64, 69, 73, 76, 81].forEach((n, i) => tone(hz(n), t + i * 0.08, 0.6, 0.14));
  if (name === "palanca") { tone(520, t, 0.06, 0.16, "square", master, 700); hiss(t, 0.04, 0.12, 2500, 1500); }
  if (name === "no") tone(150, t, 0.14, 0.16, "square", master, 110);
  if (name === "cambio") { hiss(t, 0.1, 0.25, 3200, 1400); tone(1250, t, 0.08, 0.08, "square"); tone(980, t + 0.09, 0.09, 0.08, "square"); }
  if (name === "salto") { tone(230, t, 0.24, 0.24, "triangle", master, 760); hiss(t, 0.18, 0.14, 700, 2600); }
  if (name === "cae") { tone(130, t, 0.16, 0.42, "sine", master, 48); hiss(t, 0.12, 0.24, 900, 260); }
  if (name === "pelo") { hiss(t, 0.22, 0.26, 700, 4200); [88, 93].forEach((n, i) => tone(hz(n), t + 0.05 + i * 0.06, 0.2, 0.1, "triangle")); }
  if (name === "rompe") { tone(190, t, 0.22, 0.42, "square", master, 60); hiss(t, 0.3, 0.45, 1600, 260); tone(hz(83), t + 0.03, 0.14, 0.1, "triangle"); }
  if (name === "cola") { hiss(t, 0.5, 0.3, 5200, 1800); tone(120, t, 0.75, 0.34, "sawtooth", master, 920); [72, 76, 79, 84, 88].forEach((n, i) => tone(hz(n), t + 0.12 + i * 0.05, 0.3, 0.12, "square")); }
  if (name === "canon") { tone(150, t, 0.22, 0.34, "sine", master, 46); hiss(t, 0.16, 0.26, 1000, 200); }
  if (name === "pito") for (const n of [68, 71]) tone(hz(n), t, 0.42, 0.07, "square", master, hz(n) * 1.03);
  if (name === "silbato") for (const [d, l] of [[0, 0.18], [0.26, 0.6]]) for (const n of [81, 85, 88]) { tone(hz(n), t + d, l, 0.08, "sine", master, hz(n) * 1.02); hiss(t + d, l, 0.04, 3000, 2600); }
  if (name === "choque") { tone(170, t, 0.4, 0.45, "sawtooth", master, 42); hiss(t, 0.5, 0.5, 800, 130); for (let i = 0; i < 5; i++) hiss(t + 0.08 + i * 0.07, 0.07, 0.16, 1800 - i * 200, 700); }
  if (name === "bum") { tone(110, t, 0.5, 0.5, "sine", master, 32); hiss(t, 0.6, 0.4, 500, 90); }
  if (name === "caida") tone(1100, t, 0.55, 0.07, "sine", master, 320);
  if (name === "risa") [0, 1, 2, 3, 4].forEach((i) => tone(560 - i * 38, t + i * 0.13, 0.11, 0.13, "sawtooth", master, 380 - i * 28));
  if (name === "zona") [57, 64, 69, 73, 76, 81].forEach((n, i) => tone(hz(n), t + i * 0.08, 0.7, 0.11, "triangle"));
  if (name === "trueno") { hiss(t, 1.5, 0.5, 420, 60); hiss(t, 0.12, 0.35, 3800, 900); tone(62, t, 1.1, 0.4, "sine", master, 30); }
  if (name === "aviso") [76, 0, 76, 0, 83, 88].forEach((n, i) => n && tone(hz(n), t + i * 0.09, 0.35, 0.15, "triangle"));
  if (name === "ganada") { [60, 64, 67, 72, 0, 67, 72, 76, 79, 84, 88].forEach((n, i) => { if (!n) return; tone(hz(n), t + i * 0.11, 0.7, 0.15, "triangle"); tone(hz(n + 12), t + i * 0.11, 0.5, 0.06, "square"); }); for (let i = 0; i < 14; i++) tone(hz(96 + SC[i % 5]), t + 1.2 + i * 0.07, 0.3, 0.05); }
  if (name === "fin") [69, 65, 62, 57].forEach((n, i) => tone(hz(n), t + 0.35 + i * 0.2, 0.45, 0.18, "triangle"));
  if (name === "record") [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => { tone(hz(n + 12), t + i * 0.09, 0.5, 0.09, "square"); tone(hz(n), t + i * 0.09, 0.6, 0.14, "triangle"); });
}
