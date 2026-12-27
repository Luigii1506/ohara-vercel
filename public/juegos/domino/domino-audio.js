// «Dominó de recompensas»: música de carrera y efectos, todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
const BASS = [45, 45, 41, 43], TUNE = [69, 0, 72, 69, 76, 0, 74, 72, 69, 0, 72, 74, 76, 74, 72, 0, 65, 0, 69, 72, 77, 0, 76, 74, 67, 0, 71, 74, 79, 77, 76, 74];
let beat = 0, prisa = false;
export const correr = (v) => { prisa = v; };
s.melodia((at) => {
  const i = beat++ % 64, n = TUNE[i % 32], m = s.musica, b = BASS[(i >> 3) % 4];
  if (i % 4 === 0) nota(110, at, 0.16, 0.4, "sine", m, 42);
  if (i % 2 === 0) nota(hz(b + (i % 4 ? 12 : 0)), at, 0.16, 0.17, "triangle", m);
  if (i % 4 === 2) soplo(at, 0.08, 0.2, 2400, 1300, m);
  soplo(at, 0.03, prisa ? 0.07 : 0.03, 7500, 6500, m);
  if (n) { nota(hz(n), at, 0.14, 0.055, "square", m); nota(hz(n + 12), at, 0.1, 0.03, "triangle", m); }
  return prisa ? 0.108 : 0.15;
});
/** Un cartel nuevo: «toc» de madera que va subiendo de tono con la racha. */
export function toque(n, near) {
  if (!s.listo) return; const t = s.hora, v = near ? 1 : 0.16;
  nota(hz(55 + (n % 24) * 0.5), t, 0.07, 0.26 * v, "triangle", undefined, hz(43)); soplo(t, 0.045, 0.2 * v, 1500, 700);
}
/** Cae un cartel: clac, clac, clac. */
export function clac(i, filas) { if (!s.listo) return; const t = s.hora, v = 0.6 + filas * 0.12; nota(260 + (i % 2) * 40 + Math.min(260, i * 2.2), t, 0.05, 0.16 * v, "square", undefined, 120); soplo(t, 0.05, 0.22 * v, 1900, 700); }
export function efecto(name) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "turno") { up([79, 84, 91], 0.07, 0.3, 0.17); soplo(t, 0.3, 0.14, 1200, 5000); }
  if (name === "cuenta") nota(hz(72), t, 0.16, 0.2, "square");
  if (name === "tic") { nota(1400, t, 0.05, 0.12, "square"); }
  if (name === "tiempo") { nota(hz(84), t, 0.7, 0.2, "square"); nota(hz(77), t, 0.7, 0.14, "square"); soplo(t, 0.4, 0.2, 5000, 800); }
  if (name === "alto") { nota(hz(81), t, 0.16, 0.2, "sawtooth"); nota(hz(75), t + 0.13, 0.4, 0.22, "sawtooth"); }
  if (name === "sigue") up([76, 83], 0.07, 0.2, 0.14);
  if (name === "regaño") { nota(190, t, 0.3, 0.34, "sawtooth", undefined, 60); soplo(t, 0.3, 0.3, 1500, 250); }
  if (name === "patada") { nota(150, t, 0.35, 0.5, "sine", undefined, 40); soplo(t, 0.22, 0.45, 1600, 300); }
  if (name === "salto") nota(hz(64), t, 0.18, 0.12, "square", undefined, hz(81));
  if (name === "tope") { nota(120, t, 0.4, 0.5, "sine", undefined, 38); soplo(t, 0.4, 0.4, 900, 120); up([84, 91], 0.06, 0.4, 0.12); }
  if (name === "entra") up([72, 79], 0.08, 0.25, 0.14);
  if (name === "gana") { up([60, 64, 67, 72, 0, 67, 72, 76, 79, 84, 88], 0.11, 0.7, 0.16); for (let i = 0; i < 12; i++) nota(hz(96 + [0, 2, 4, 7, 9][i % 5]), t + 1.2 + i * 0.07, 0.3, 0.05); }
}
