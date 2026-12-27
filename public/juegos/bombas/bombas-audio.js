// «Bombazo en Alabasta»: música de bazar (darbuka, laúd y flauta en una escala del desierto), más apurada cuando caen piedras, y los efectos. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Melodía propia en re frigio dominante (re mi♭ fa♯ sol la si♭ do)
const TUNE = [74, 0, 75, 78, 0, 75, 74, 0, 72, 74, 75, 0, 74, 0, 0, 0, 78, 0, 79, 81, 0, 79, 78, 0, 75, 78, 79, 78, 75, 0, 74, 0, 81, 0, 82, 81, 79, 0, 78, 0, 79, 81, 79, 78, 75, 0, 78, 0, 74, 75, 78, 75, 74, 72, 70, 0, 72, 0, 74, 0, 74, 0, 0, 0];
const BASS = [38, 38, 39, 38, 43, 38, 39, 38]; let beat = 0, modo = "patio";
/** «patio» = la ronda · «piedras» = ya caen · «suave» = intro y podio. */
export const musica = (m) => { modo = m; };
s.melodia((at) => {
  const i = beat++ % 64, m = s.musica, bar = Math.floor(i / 8), q = i % 8, prisa = modo === "piedras", paso = prisa ? 0.103 : 0.136, up = prisa ? 1 : 0, suave = modo === "suave";
  if (q === 0 || q === 3 || q === 4) { nota(q === 4 ? 98 : 84, at, 0.17, suave ? 0.14 : 0.32, "sine", m, 44); } // dum
  if (q === 1 || q === 6 || (prisa && q === 7)) { soplo(at, 0.05, suave ? 0.05 : 0.13, 3400, 1500, m); nota(330, at, 0.04, 0.06, "triangle", m, 210); } // tek
  soplo(at, 0.025, q % 2 ? 0.04 : 0.02, 8200, 6400, m); if (q === 0 || q === 3 || q === 6) nota(hz(BASS[bar] + up), at, paso * 2.1, 0.24, "triangle", m);
  if (q % 2 === 1 && !suave) nota(hz(BASS[bar] + 24 + up + (q === 3 ? 7 : 0)), at, paso * 0.8, 0.03, "sawtooth", m);
  const n = TUNE[i]; if (n && !suave) { nota(hz(n + up), at, paso * 2.1, 0.09, "sawtooth", m); nota(hz(n + up), at, paso * 1.6, 0.1, "triangle", m); if (prisa) nota(hz(n + up + 12), at, paso * 1.2, 0.035, "square", m); }
  if (suave && q % 4 === 0) nota(hz([62, 66, 69, 74][(i / 4) % 4 | 0]), at, paso * 4, 0.07, "sine", m); return paso;
});
export function efecto(name, v = 1, n = 0) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle", d = 0) => list.forEach((k, i) => k && nota(hz(k), t + d + i * gap, len, vol, type));
  if (name === "pon") { nota(190, t, 0.1, 0.24 * v, "sine", undefined, 95); soplo(t + 0.03, 0.28, 0.05 * v, 6800, 5200); }
  if (name === "boom") { const k = 0.92 + (n % 5) * 0.05; nota(135 * k, t, 0.5, 0.6 * v, "sine", undefined, 34); nota(230 * k, t, 0.12, 0.24 * v, "square", undefined, 60); soplo(t, 0.34, 0.5 * v, 2100, 170); }
  if (name === "barril") { soplo(t, 0.09, 0.2 * v, 1600, 500); nota(260, t, 0.07, 0.12 * v, "square", undefined, 120); }
  if (name === "poder") up([74, 78, 81, 86], 0.045, 0.16, 0.12 * v, "square"); if (name === "malo") up([70, 66, 63, 57], 0.09, 0.26, 0.12 * v, "sawtooth");
  if (name === "patea") { nota(300, t, 0.1, 0.24 * v, "sine", undefined, 110); soplo(t, 0.13, 0.18 * v, 900, 2600); }
  if (name === "avienta") { nota(300, t, 0.3, 0.1 * v, "sine", undefined, 900); soplo(t, 0.24, 0.14 * v, 700, 3200); }
  if (name === "bota") nota(240, t, 0.1, 0.18 * v, "sine", undefined, 130);
  if (name === "marea") { nota(900, t, 0.4, 0.12 * v, "triangle", undefined, 640); nota(150, t, 0.16, 0.3 * v, "sine", undefined, 60); }
  if (name === "aguanta") { up([81, 76], 0.07, 0.16, 0.14 * v, "square"); soplo(t, 0.2, 0.2 * v, 2400, 500); }
  if (name === "cae") { nota(720, t, 0.75, 0.16 * v, "square", undefined, 120); up([67, 63, 58], 0.12, 0.2, 0.1 * v, "triangle", 0.08); }
  if (name === "pato") { for (const d of [0, 0.15]) { nota(520, t + d, 0.09, 0.12 * v, "sawtooth", undefined, 330); nota(780, t + d, 0.07, 0.05 * v, "square", undefined, 500); } }
  if (name === "piedra") { nota(88, t, 0.2, 0.34 * v, "sine", undefined, 36); soplo(t, 0.12, 0.26 * v, 800, 200); }
  if (name === "campana") for (let i = 0; i < 3; i++) { const d = i * 0.58; for (const [k, a] of [[1, 0.2], [2.02, 0.1], [2.76, 0.07], [5.4, 0.03]]) nota(hz(62) * k, t + d, 2 / k ** 0.4, a, "sine"); soplo(t + d, 0.05, 0.12, 3200, 1200); }
  if (name === "cuenta") nota(hz(81), t, 0.1, 0.16, "square"); if (name === "ya") up([74, 78, 81, 86], 0.05, 0.35, 0.14, "square"); if (name === "entra") up([74, 81], 0.08, 0.25, 0.14); if (name === "no") nota(170, t, 0.08, 0.09, "square", undefined, 120);
  if (name === "nadie") up([65, 62, 58, 53], 0.15, 0.4, 0.12, "square"); if (name === "gana") { up([74, 74, 74, 78, 0, 75, 78, 81, 0, 86, 90, 93], 0.115, 0.55, 0.14, "square"); up([50, 57, 62, 66], 0, 1.6, 0.08, "sawtooth"); }
}
