// «La carta enterrada»: música de isla (marimba, bajo y percusión), más apurada cuando sale el cofre, y los efectos. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Melodía propia en la menor con aire de aventura
const TUNE = [69, 0, 72, 76, 0, 74, 72, 0, 71, 0, 72, 74, 0, 71, 67, 0, 69, 0, 72, 76, 0, 79, 77, 76, 74, 0, 76, 72, 0, 0, 0, 0, 77, 0, 76, 74, 0, 72, 74, 0, 76, 0, 74, 72, 0, 71, 69, 0, 65, 0, 69, 72, 0, 71, 69, 0, 68, 0, 71, 76, 0, 0, 0, 0];
const BASS = [45, 43, 45, 48, 41, 45, 41, 40], CHORD = [[57, 60, 64], [55, 59, 62], [57, 60, 64], [55, 60, 64], [57, 60, 65], [57, 60, 64], [57, 60, 65], [56, 59, 64]];
let beat = 0, modo = "busca";
/** «busca» = la isla · «cofre» = todos corren · «suave» = intro y podio. */
export const musica = (m) => { modo = m; };
s.melodia((at) => {
  const i = beat++ % 64, m = s.musica, bar = Math.floor(i / 8), q = i % 8, prisa = modo === "cofre", paso = prisa ? 0.108 : 0.148, up = prisa ? 2 : 0;
  if (q === 0 || q === 3 || q === 6) nota(hz(BASS[bar] + up), at, paso * 2.2, 0.26, "triangle", m); if (prisa || q % 4 === 0) { nota(q % 4 ? 90 : 78, at, 0.16, prisa ? 0.34 : 0.24, "sine", m, 40); }
  if (q % 4 === 2) soplo(at, 0.07, prisa ? 0.16 : 0.09, 1900, 900, m); soplo(at, 0.03, q % 2 ? 0.05 : 0.026, 7600, 5600, m); // maracas
  if (q === 2 || q === 5 || q === 7) for (const c of CHORD[bar]) nota(hz(c + 12 + up), at, paso * 0.9, 0.028, "square", m);
  const n = TUNE[i]; if (n && modo !== "suave") { nota(hz(n + up), at, paso * 2.6, 0.13, "sine", m); nota(hz(n + up + 12), at, paso * 1.2, 0.05, "triangle", m); if (prisa) nota(hz(n + up), at, paso * 1.4, 0.04, "sawtooth", m); }
  if (modo === "suave" && q % 2 === 0) nota(hz(CHORD[bar][(q / 2) % 3] + 12), at, paso * 3, 0.07, "sine", m);
  return paso;
});
export function efecto(name, v = 1, lleno = 0) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle", d = 0) => list.forEach((n, i) => n && nota(hz(n), t + d + i * gap, len, vol, type));
  const bum = (vol = 0.6, d = 0) => { nota(120, t + d, 0.6, vol, "sine", undefined, 32); nota(210, t + d, 0.16, vol * 0.5, "square", undefined, 50); soplo(t + d, 0.4, vol * 0.7, 1800, 160); };
  if (name === "pala") { soplo(t, 0.1, 0.3 * v, 1500, 500); nota(190, t, 0.07, 0.16 * v, "triangle", undefined, 90); soplo(t + 0.13, 0.22, 0.2 * v, 700, 2600); }
  if (name === "frio") { up([79, 74], 0.09, 0.3, 0.1 * v, "sine"); soplo(t, 0.4, 0.05 * v, 5200, 3000); }
  if (name === "tibio") up([69, 72], 0.09, 0.24, 0.14 * v);
  if (name === "caliente") up([69, 74, 78], 0.075, 0.26, 0.15 * v, "triangle");
  if (name === "arde") { up([69, 74, 78, 81, 86], 0.055, 0.3, 0.13 * v, "square"); soplo(t, 0.5, 0.2 * v, 500, 2600); }
  if (name === "cofre") { bum(0.4); up([62, 66, 69, 74, 78, 81, 86], 0.05, 0.7, 0.13, "square", 0.05); up([50, 57, 62], 0, 1.2, 0.08, "sawtooth"); }
  if (name === "clava") { nota(230, t, 0.09, 0.22 * v, "square", undefined, 120); soplo(t, 0.08, 0.26 * v, 1200, 400); nota(hz(67 + Math.round(lleno * 19)), t + 0.02, 0.12, 0.09 * v); } // sube de tono conforme se llena
  if (name === "mia") up([74, 78, 81], 0.05, 0.12, 0.13 * v, "square");
  if (name === "mecha") { nota(300, t, 0.6, 0.08 * v, "sine", undefined, 900); soplo(t, 1, 0.12 * v, 7200, 5200); }
  if (name === "abanica") { soplo(t, 0.2, 0.22 * v, 700, 3200); soplo(t + 0.1, 0.16, 0.12 * v, 2800, 700); }
  if (name === "golpe") { nota(880, t, 0.5, 0.14 * v, "triangle", undefined, 700); nota(1320, t, 0.35, 0.07 * v, "sine"); nota(150, t, 0.24, 0.5 * v, "sine", undefined, 44); soplo(t, 0.1, 0.34 * v, 2600, 600); }
  if (name === "vuela") nota(420, t, 0.42, 0.09 * v, "sine", undefined, 1100);
  if (name === "bomba") { bum(0.85 * v); soplo(t, 0.9, 0.3 * v, 900, 90); }
  if (name === "splash") { soplo(t, 0.7, 0.42 * v, 2400, 300); soplo(t + 0.1, 1.1, 0.14 * v, 6500, 2600); nota(140, t, 0.3, 0.3 * v, "sine", undefined, 45); }
  if (name === "carne") { soplo(t, 0.09, 0.2, 1500, 500); up([72, 76, 79, 84], 0.06, 0.16, 0.13, "square", 0.08); }
  if (name === "flores") { up([81, 85, 88, 93, 97], 0.07, 0.5, 0.08, "sine"); soplo(t, 0.7, 0.07, 3200, 6200); }
  if (name === "campana") for (let i = 0; i < 3; i++) { const d = i * 0.62; for (const [k, a] of [[1, 0.2], [2.02, 0.1], [2.76, 0.07], [5.4, 0.03]]) nota(hz(57) * k, t + d, 2.2 / k ** 0.4, a, "sine"); soplo(t + d, 0.05, 0.12, 3200, 1200); }
  if (name === "turno") { nota(hz(38), t, 1.2, 0.3, "triangle"); up([69, 76, 81], 0.05, 0.4, 0.13, "square"); }
  if (name === "cuenta") nota(hz(81), t, 0.1, 0.16, "square");
  if (name === "entra") up([74, 81], 0.08, 0.25, 0.14);
  if (name === "no") nota(170, t, 0.09, 0.12, "square", undefined, 120);
  if (name === "nadie") up([65, 62, 58, 53], 0.15, 0.4, 0.12, "square");
  if (name === "gana") { up([69, 69, 69, 73, 0, 71, 73, 76, 0, 81, 85, 88], 0.12, 0.6, 0.15, "square"); up([45, 52, 57, 61], 0, 1.7, 0.08, "sawtooth"); }
}
