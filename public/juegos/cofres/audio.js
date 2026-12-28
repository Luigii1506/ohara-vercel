// Música y efectos hechos con código (nada grabado). Melodía propia, tranquila, como caja de música.
import { bajaMusica } from "../motor/habla.js";
import { contexto } from "../motor/sonido.js";
let ctx, mio, master, music, noise, timer, beat = 0, nextAt = 0, rainy = false;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const CHORDS = [[48, 64, 67, 71], [45, 64, 67, 72], [41, 60, 65, 69], [43, 59, 65, 69]];
const TUNE = [76, 0, 79, 0, 83, 81, 0, 79, 76, 0, 72, 0, 74, 76, 0, 0, 77, 0, 81, 0, 84, 83, 0, 81, 79, 0, 74, 0, 71, 74, 0, 0];
export function unlock() {
  if (ctx) return ctx.resume();
  const c = contexto(); ctx = c.ctx; mio = c.mio; if (ctx.state !== "running") ctx.resume();
  master = ctx.createGain(); master.connect(c.salida);
  music = ctx.createGain(); music.gain.value = 0.5; music.connect(bajaMusica(ctx, c.salida));
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  nextAt = ctx.currentTime + 0.1; timer = setInterval(schedule, 60);
}
export const setMuted = (m) => { if (master) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.02); };
export const setMusic = (vol) => { if (music) music.gain.value = vol; };
export const setRain = (r) => { rainy = r; };
export const suspend = () => mio && ctx?.suspend();
export const resume = () => ctx?.resume();
function tone(f, at, len, vol, type = "sine", out = master, slide = 0) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + len);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(out); o.start(at); o.stop(at + len + 0.03);
}
function hiss(at, len, vol, from, to) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = "bandpass"; f.Q.value = 0.8; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  s.connect(f).connect(g).connect(master); s.start(at, Math.random() * 0.4, len);
}
function schedule() {
  if (ctx.state !== "running") return;
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
  while (nextAt < ctx.currentTime + 0.2) {
    const len = rainy ? 0.135 : 0.165, i = beat % 32, ch = CHORDS[i >> 3], n = TUNE[i];
    if (n) { tone(hz(n + (rainy ? 12 : 0)), nextAt, 0.5, 0.1, "triangle", music); tone(hz(n + 12), nextAt, 0.22, 0.035, "sine", music); }
    if (i % 4 === 0) tone(hz(ch[0] - (i % 8 ? -7 : 0)), nextAt, 0.42, 0.2, "sine", music);
    if (i % 2 === 1) tone(hz(ch[1 + ((i >> 1) % 3)]), nextAt, 0.2, 0.05, "triangle", music);
    beat++; nextAt += len;
  }
}
const SCALE = [0, 2, 4, 7, 9];
export function sfx(name, a = 0) {
  if (!ctx || ctx.state !== "running") return;
  const t = ctx.currentTime;
  if (name === "card") { const k = Math.min(a, 14); const n = 72 + SCALE[k % 5] + 12 * Math.floor(k / 5); tone(hz(n), t, 0.2, 0.16, "triangle"); tone(hz(n + 7), t + 0.05, 0.22, 0.09, "sine"); }
  if (name === "rare") [76, 80, 83, 88, 92].forEach((n, i) => tone(hz(n), t + i * 0.06, 0.45, 0.13, "triangle"));
  if (name === "jump") { tone(260, t, 0.22, 0.16, "sine", master, 620); hiss(t, 0.2, 0.09, 900, 2600); }
  if (name === "land") hiss(t, 0.32, 0.2, 1400, 300);
  if (name === "ramp") { tone(220, t, 0.45, 0.18, "triangle", master, 1100); hiss(t, 0.4, 0.14, 700, 3600); }
  if (name === "power") [60, 64, 67, 72, 76, 79].forEach((n, i) => tone(hz(n + 12), t + i * 0.05, 0.3, 0.12, "square"));
  if (name === "hit") { tone(170, t, 0.35, 0.4, "sawtooth", master, 48); hiss(t, 0.4, 0.45, 700, 160); }
  if (name === "step") hiss(t, 0.07, a ? 0.05 : 0.035, a ? 900 : 1500, a ? 500 : 700);
  if (name === "splash") hiss(t, 0.45, 0.22, 2400, 420);
  if (name === "kick") { tone(190, t, 0.16, 0.3, "sine", master, 80); hiss(t, 0.08, 0.1, 900, 400); }
  if (name === "coin") { const n = 88 + (a % 4) * 2; tone(hz(n), t, 0.12, 0.1, "square"); tone(hz(n + 5), t + 0.05, 0.3, 0.09, "square"); }
  if (name === "tick") { tone(95 + a * 70, t, 0.11, 0.42, "sine", master, 55); hiss(t, 0.04, 0.08, 1800, 900); }
  if (name === "creak") { tone(150, t, 0.3, 0.07, "sawtooth", master, 330); hiss(t, 0.25, 0.12, 500, 1900); }
  if (name === "thud") { tone(130, t, 0.2, 0.42, "sine", master, 50); hiss(t, 0.14, 0.18, 700, 200); }
  if (name === "poof") hiss(t, 0.5, 0.26, 1600, 250);
  if (name === "win") [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => { tone(hz(n + 12), t + i * 0.09, 0.5, 0.1, "square"); tone(hz(n), t + i * 0.09, 0.6, 0.14, "triangle"); });
  if (name === "over") [64, 60, 57, 52].forEach((n, i) => tone(hz(n), t + i * 0.17, 0.4, 0.17, "triangle"));
}
