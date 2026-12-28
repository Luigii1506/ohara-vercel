// «El Mantra de Enel»: tambores del trueno, flauta del cielo y campanas. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Melodía propia: re menor con el cuarto grado subido, como de ruinas en las nubes
const FLAUTA = [74, 0, 0, 77, 76, 0, 74, 0, 69, 0, 0, 0, 72, 0, 74, 0, 76, 0, 0, 77, 81, 0, 80, 0, 77, 0, 76, 0, 74, 0, 0, 0, 82, 0, 0, 81, 77, 0, 79, 0, 81, 0, 0, 0, 76, 0, 77, 0, 74, 0, 76, 77, 76, 0, 73, 0, 74, 0, 0, 0, 0, 0, 0, 0];
const BAJO = [38, 38, 34, 34, 31, 34, 33, 38], ACORDE = [[62, 65, 69], [62, 65, 69], [58, 62, 65], [58, 62, 65], [55, 58, 62], [58, 62, 65], [57, 61, 64], [62, 65, 69]];
let beat = 0, modo = "cielo", prisa = 0;
/** «cielo» = la entrada y las pausas · «mantra» = mientras se adivina: solo pulso y campanitas, y `apura` (0–1) lo aprieta. */
export const musica = (m) => { if (m !== modo) { modo = m; beat = 0; } };
export const apura = (k) => { prisa = k; };
const tambor = (at, vol, out, f = 92) => { nota(f * 1.5, at, 0.4, vol, "sine", out, f * 0.48); nota(f * 2.7, at, 0.06, vol * 0.4, "triangle", out, f); soplo(at, 0.07, vol * 0.4, 500, 150, out); };
const flauta = (n, at, len, vol, out) => { nota(hz(n), at, len, vol, "triangle", out); nota(hz(n) * 2, at, len * 0.8, vol * 0.25, "sine", out); soplo(at, len * 0.6, vol * 0.28, hz(n) * 2, hz(n) * 2.1, out); };
const campana = (n, at, vol, out, len = 0.9) => { nota(hz(n), at, len, vol, "sine", out); nota(hz(n) * 2.76, at, len * 0.4, vol * 0.4, "sine", out); };
s.melodia((at) => {
  const m = s.musica, i = beat++;
  if (modo === "mantra") {
    const paso = 0.25 - prisa * 0.085, b = i % 8, c = Math.floor(i / 8) % 4; if (b === 0 || b === 3 || (prisa > 0.5 && b === 5)) tambor(at, b ? 0.34 : 0.6, m, b ? 104 : 78); if (b % 2) nota(1700, at, 0.025, 0.03 + prisa * 0.03, "square", m, 1100);
    if (b % 2 === 0) campana([74, 77, 81, 82][(b / 2 + c) % 4] + (prisa > 0.7 ? 1 : 0), at, 0.05, m, 0.35); if (b === 0) nota(hz([38, 38, 39, 37][c]), at, paso * 7, 0.13, "triangle", m); return paso;
  }
  const q = i % 64, bar = Math.floor(q / 8), b = q % 8, paso = 0.172;
  if (b === 0 || b === 3 || b === 6) tambor(at, b ? 0.34 : 0.62, m, b ? 100 : 78); if (b === 5 && bar % 2) { tambor(at, 0.24, m, 130); tambor(at + paso / 2, 0.24, m, 130); } if (b === 2 || b === 6) soplo(at, 0.05, 0.05, 6500, 4200, m);
  if (b % 4 === 0) nota(hz(BAJO[bar]), at, paso * 3.5, 0.15, "triangle", m); if (b === 0) for (const n of ACORDE[bar]) nota(hz(n), at, paso * 7.4, 0.032, "sawtooth", m); if (b % 2) campana(ACORDE[bar][(b >> 1) % 3] + 24, at, 0.02, m, 0.3);
  if (FLAUTA[q]) flauta(FLAUTA[q], at, paso * 2.4, 0.075, m); return paso;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, vol = 0.12, len = 0.7) => list.forEach((n, i) => n && campana(n, t + i * gap, vol, undefined, len));
  const trueno = (vol, d = 0) => { soplo(t + d, 0.1, vol * 1.1, 7500, 1400); nota(1900, t + d, 0.12, vol * 0.16, "sawtooth", undefined, 90); soplo(t + d + 0.05, 1.5, vol * 0.75, 420, 60); nota(66, t + d + 0.04, 1.1, vol * 0.7, "sawtooth", undefined, 28); }, gong = (vol, f = 98) => { for (const [k, w] of [[1, 1], [1.48, 0.6], [2.02, 0.5], [2.74, 0.34], [3.9, 0.2]]) nota(f * k, t, 2.8 / Math.sqrt(k), vol * w, "sine", undefined, f * k * 0.985); soplo(t, 0.3, vol * 0.8, 1200, 260); };
  if (name === "trueno") trueno(0.6 * v); if (name === "titulo") { trueno(0.4); gong(0.2, 73); up([62, 69, 74, 77, 81], 0.09, 0.09, 1.2); }
  if (name === "enel") { gong(0.14, 110); flauta(81, t + 0.1, 0.5, 0.1); flauta(80, t + 0.42, 0.3, 0.09); flauta(74, t + 0.66, 0.9, 0.1); }
  if (name === "llega") { soplo(t, 0.32, 0.16, 2600, 500); tambor(t + 0.3, 0.8); up([74 + v * 2, 81 + v * 2], 0.07, 0.1); }
  if (name === "marco") { gong(0.2, 87); up([69, 74, 77, 81, 86], 0.07, 0.09, 1); }
  if (name === "carta") { tambor(t, 0.7, undefined, 76); tambor(t + 0.15, 0.4, undefined, 104); tambor(t + 0.3, 0.7, undefined, 76); flauta(69, t + 0.3, 0.4, 0.08); }
  if (name === "dorada") { gong(0.22, 131); up([74, 78, 81, 86, 90, 93], 0.07, 0.1, 1.1); trueno(0.25, 0.1); }
  if (name === "nombre") nota(520 + v * 110, t, 0.08, 0.13, "triangle", undefined, 780 + v * 110);
  if (name === "abre") { soplo(t, 0.55, 0.24, 700, 4600); campana(86, t + 0.1, 0.07); }
  if (name === "etapa") { campana(69 + v * 2, t, 0.055, undefined, 0.5); soplo(t, 0.12, 0.05, 3000, 5000); }
  if (name === "toca") { nota(700, t, 0.07, 0.24, "triangle", undefined, 1050); tambor(t, 0.35, undefined, 140); }
  if (name === "bien") { const k = Math.min(5, v - 1) * 2; up([74 + k, 78 + k, 81 + k, 86 + k], 0.06, 0.16); }
  if (name === "otro") up([81, 86], 0.06, 0.06, 0.4); if (name === "mal") { trueno(0.75); nota(hz(50), t + 0.1, 0.5, 0.18, "sawtooth", undefined, hz(41)); } if (name === "cae") trueno(0.3);
  if (name === "tic") nota(1500, t, 0.03, 0.13, "square", undefined, 900);
  if (name === "carta-sale") { soplo(t, 0.3, 0.22, 900, 5200); up([74, 81, 86, 90], 0.05, 0.13, 1); tambor(t + 0.2, 0.7); }
  if (name === "nadie") { flauta(65, t, 0.3, 0.12); flauta(64, t + 0.28, 0.3, 0.12); flauta(62, t + 0.56, 0.8, 0.12); trueno(0.35, 0.5); }
  if (name === "susto") { nota(420, t, 0.55, 0.16, "square", undefined, 1500); nota(1500, t + 0.5, 0.35, 0.12, "square", undefined, 300); }
  if (name === "lider") up([81, 86, 90], 0.06, 0.09, 0.6); if (name === "cuenta") { nota(hz(74), t, 0.16, 0.18, "triangle"); tambor(t, 0.4); } if (name === "entra") up([74, 81], 0.08, 0.1);
  if (name === "gana") { up([62, 69, 74, 77, 81, 0, 77, 81, 86, 0, 81, 86, 89, 93], 0.115, 0.13, 1); for (const d of [0, 0.46, 0.92, 1.15, 1.5]) tambor(t + d, 0.6); gong(0.14, 98); }
}
