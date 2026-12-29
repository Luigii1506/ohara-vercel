// «Kaido dormido»: música de puntitas (pizzicato, cascabel y un tambor lejano), los ronquidos, el corazón y el tamborazo cuando abre el ojo. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en escala japonesa (mi fa la si do), a brinquitos
const TUNE = [64, 0, 65, 0, 69, 0, 0, 71, 0, 69, 65, 0, 64, 0, 0, 0, 64, 0, 65, 0, 69, 0, 71, 72, 0, 71, 0, 69, 71, 0, 0, 0, 76, 0, 72, 0, 71, 0, 0, 69, 0, 71, 69, 0, 65, 0, 0, 0, 64, 65, 0, 64, 0, 60, 0, 59, 0, 60, 0, 59, 57, 0, 0, 0], BASS = [45, 0, 0, 52, 0, 0, 45, 0, 41, 0, 0, 48, 0, 0, 40, 0];
let beat = 0, paso = 0.19;
/** 0 = de puntitas · 1 = con el tesoro a cuestas o con poco tiempo. */
export const apura = (k) => (paso = 0.19 - Math.min(1, Math.max(0, k)) * 0.05);
const pizz = (n, at, vol, out) => { nota(hz(n), at, 0.16, vol, "triangle", out); nota(hz(n) * 2.01, at, 0.06, vol * 0.4, "square", out); };
s.melodia((at) => {
  const i = beat++, m = s.musica, n = TUNE[i % 64], b = BASS[i % 16]; if (n) { pizz(n, at, 0.15, m); if (Math.floor(i / 64) % 2) pizz(n + 12, at + 0.012, 0.05, m); }
  if (b) { nota(hz(b), at, 0.24, 0.24, "sine", m); nota(hz(b + 12), at, 0.1, 0.05, "triangle", m); } if (i % 4 === 2) soplo(at, 0.035, 0.1, 6200, 7400, m); if (i % 16 === 0) nota(70, at, 0.4, 0.4, "sine", m, 40); if (i % 32 === 28) for (let k = 0; k < 3; k++) nota(1250 - k * 130, at + k * 0.05, 0.03, 0.05, "square", m); return paso;
});
export function efecto(name, v = 0) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "ronca") { for (let k = 0; k < 9; k++) nota(74 + (k % 2) * 9, t + k * 0.075, 0.08, 0.1 * (0.5 + k / 14), "sawtooth"); soplo(t, 0.75, 0.05, 260, 620); }
  if (name === "sopla") { soplo(t, 0.9, 0.055, 1500, 420); nota(660, t, 0.75, 0.022, "sine", undefined, 440); }
  if (name === "paso") { nota(150 + (v % 2) * 26, t, 0.05, 0.13, "sine", undefined, 90); soplo(t, 0.03, 0.035, 1500, 900); }
  if (name === "tira") { soplo(t, 0.2, 0.3, 700, 3400); nota(300, t, 0.16, 0.12, "triangle", undefined, 760); }
  if (name === "toc") { nota(980, t, 0.07, 0.34, "square", undefined, 300); nota(240, t, 0.16, 0.42, "sine", undefined, 80); soplo(t, 0.05, 0.3, 4200, 1200); }
  if (name === "malo") up([62, 65, 61, 58], 0.085, 0.13, 0.13);
  if (name === "pop") { nota(420, t, 0.09, 0.3, "sine", undefined, 1500); soplo(t, 0.05, 0.22, 3200, 5200); nota(105, t + 0.09, 0.34, 0.2, "sawtooth", undefined, 72); }
  if (name === "queja") { nota(98, t, 0.34, 0.16, "sawtooth", undefined, 78); nota(84, t + 0.3, 0.42, 0.13, "sawtooth", undefined, 66); }
  if (name === "abre") { nota(92, t, 0.9, 0.7, "sine", undefined, 34); soplo(t, 0.16, 0.42, 900, 200); nota(hz(88), t, 0.6, 0.1, "sawtooth", undefined, hz(87)); nota(hz(82), t, 0.6, 0.09, "sawtooth", undefined, hz(81)); nota(hz(100), t, 0.24, 0.07, "square"); }
  if (name === "corazon") { nota(68, t, 0.13, 0.5, "sine", undefined, 42); nota(62, t + 0.17, 0.12, 0.36, "sine", undefined, 40); }
  if (name === "cierra") { nota(hz(76), t, 0.4, 0.06, "sine", undefined, hz(69)); }
  if (name === "fuego") { soplo(t, 0.75, 0.6, 500, 2600); soplo(t + 0.05, 0.9, 0.4, 180, 90); nota(120, t, 0.7, 0.4, "sawtooth", undefined, 46); }
  if (name === "vuela") nota(1050, t, 0.85, 0.12, "triangle", undefined, 190);
  if (name === "cae") { nota(120, t, 0.22, 0.42, "sine", undefined, 48); soplo(t, 0.14, 0.24, 1100, 300); }
  if (name === "agarra") { up([76, 81, 84, 88, 93], 0.055, 0.32, 0.14); for (let k = 0; k < 6; k++) nota(2400 + ((k * 517) % 1500), t + 0.05 + k * 0.04, 0.09, 0.05, "sine"); }
  if (name === "pelo") up([88, 95], 0.06, 0.22, 0.13);
  if (name === "alerta") up([81, 76, 81, 76], 0.1, 0.12, 0.12, "square");
  if (name === "cuenta") { nota(180, t, 0.12, 0.34, "sine", undefined, 120); nota(hz(76), t, 0.1, 0.1, "square"); }
  if (name === "ya") { up([76, 81, 88], 0.07, 0.3, 0.14, "square"); nota(110, t, 0.4, 0.45, "sine", undefined, 48); }
  if (name === "sale") { up([69, 72, 76, 81, 84, 88], 0.07, 0.5, 0.16); soplo(t, 0.4, 0.1, 1800, 6200); }
  if (name === "nadie") up([65, 64, 60, 57], 0.15, 0.4, 0.14, "square");
  if (name === "entra") up([76, 81], 0.08, 0.25, 0.14);
  if (name === "taiko") { [0, 0.17, 0.34, 0.6].forEach((d, i) => nota(i === 3 ? 82 : 124, t + d, i === 3 ? 0.8 : 0.22, i === 3 ? 0.6 : 0.36, "sine", undefined, i === 3 ? 36 : 70)); }
  if (name === "gana") { up([64, 69, 71, 76, 0, 71, 76, 81, 83, 88, 93], 0.11, 0.7, 0.16); for (let i = 0; i < 12; i++) nota(hz(100 + ((i * 5) % 14)), t + 1.2 + i * 0.07, 0.3, 0.05); }
}
