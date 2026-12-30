// Lo básico para hacer música y efectos con código. Cada juego pone su melodía y sus efectos encima.
import { bajaMusica } from "./habla.js";
/**
 * De dónde sale el sonido: abierto dentro de /juegos usa el que la gente ya prendió en la sala (components/juegos/envivo/sonido.ts): así suena
 * también en iPhone y aunque el juego se haya abierto solo. Si no, uno propio (`mio`). El prestado NUNCA se pausa aquí: al cerrarse el juego se
 * quedaría pausado para el que sigue; lo cuida la sala.
 */
let ultimo = null;
export function contexto() {
  let s = null; try { if (parent !== window) s = parent.oharaSonido?.() ?? null; } catch { /* otra página */ }
  if (!s) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; const ctx = new AC(); s = { ctx, salida: ctx.destination, mio: true }; }
  ultimo = s.ctx; return s;
}
/** ¿Ya se oye? (null = todavía no se intenta) */
export const suena = () => ultimo && ultimo.state === "running";
/**
 * Prende el sonido en cuanto el navegador lo deja. Si ya se tocó la página antes de entrar (el botón «Jugar», la sala), Android y computadora lo dejan
 * desde el primer segundo (menos en las pruebas de Studio: ahí el micrófono del live está abierto); si no (iPhone, o un link abierto directo), con el primer toque: al SOLTAR el dedo, porque apoyarlo no cuenta como toque en Android.
 */
export function despierta(abrir) {
  const ya = () => abrir(); let studio = false; try { studio = parent !== window && parent.location.pathname.startsWith("/studio"); } catch { /* otra página */ }
  if (!studio) document.hidden ? document.addEventListener("visibilitychange", ya, { once: true }) : ya();
  for (const n of ["pointerup", "touchend", "click", "keydown"]) addEventListener(n, ya, { passive: true, capture: true });
}
export function crearSonido() {
  let ctx, master, music, noise, muted = false, nextAt = 0, player = null;
  const hz = (n) => 440 * 2 ** ((n - 69) / 12);
  const me = {
    hz, get listo() { return ctx?.state === "running"; }, get hora() { return ctx?.currentTime ?? 0; }, get musica() { return music; },
    /** Los navegadores solo dejan sonar después de tocar la pantalla. */
    abrir() {
      if (ctx) { if (ctx.state !== "running") ctx.resume(); return; }
      const c = contexto(); if (!c) return; ctx = c.ctx; if (ctx.state !== "running") ctx.resume(); master = ctx.createGain(); master.gain.value = muted ? 0 : 1; const fin = ctx.createDynamicsCompressor(); fin.connect(c.salida); master.connect(fin);
      music = ctx.createGain(); music.gain.value = 0.36; music.connect(bajaMusica(ctx, fin)); noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      nextAt = ctx.currentTime + 0.1; setInterval(() => { if (ctx.state !== "running" || !player) return; if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05; while (nextAt < ctx.currentTime + 0.2) nextAt += player(nextAt); }, 60);
      if (c.mio) document.addEventListener("visibilitychange", () => (document.hidden ? ctx.suspend() : ctx.resume()));
    },
    /** Solo los efectos: la música tiene su propia salida (habla.js). */
    callar(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.02); },
    /** Una salida cargada a un lado: −1 izquierda, 1 derecha (para oír DE DÓNDE viene algo). */
    lado(p) { const n = ctx.createStereoPanner?.(); if (!n) return master; n.pan.value = Math.max(-1, Math.min(1, p)); n.connect(master); return n; },
    volumen(v) { music?.gain.setTargetAtTime(v, ctx.currentTime, 0.12); },
    /** `fn(hora)` toca un pedacito y regresa cuánto dura. */
    melodia(fn) { player = fn; },
    nota(f, at, len, vol, type = "sine", out = master, slide = 0) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + len); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + len); o.connect(g).connect(out); o.start(at); o.stop(at + len + 0.03); },
    soplo(at, len, vol, from, to, out = master) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = "bandpass"; f.Q.value = 0.8; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + len); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len); s.connect(f).connect(g).connect(out); s.start(at, Math.random() * 0.4, len); },
  };
  return me;
}
