// «Los pájaros del sur»: marimba y tambores de isla (Jaya) que se apuran al final; al planear se oye el viento. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en sol mayor, de cuatro cuartos (16 semicorcheas por compás, 8 compases)
const CANTO = [
  [74, 0, 0, 79, 0, 0, 78, 0, 79, 0, 0, 74, 0, 0, 71, 0], [72, 0, 0, 76, 0, 0, 74, 0, 76, 0, 0, 72, 0, 0, 0, 0], [71, 0, 0, 74, 0, 0, 79, 0, 78, 0, 76, 0, 74, 0, 71, 0], [69, 0, 0, 72, 0, 0, 74, 0, 0, 0, 0, 0, 74, 76, 78, 0],
  [79, 0, 0, 83, 0, 0, 81, 0, 83, 0, 0, 79, 0, 0, 74, 0], [76, 0, 0, 79, 0, 0, 84, 0, 83, 0, 0, 79, 0, 0, 76, 0], [74, 0, 79, 0, 78, 0, 76, 0, 74, 0, 72, 0, 71, 0, 69, 0], [67, 0, 0, 71, 0, 0, 74, 0, 79, 0, 0, 0, 0, 0, 0, 0],
];
const BAJO = [43, 48, 43, 50, 43, 48, 50, 43], ACORDE = [[59, 62, 67], [60, 64, 67], [59, 62, 67], [57, 62, 66], [59, 62, 67], [60, 64, 67], [57, 62, 66], [59, 62, 67]], GOLPES = [1, 0, 0, 0.6, 0, 0, 0.8, 0, 0.5, 0, 0.7, 0, 0.9, 0, 0.5, 0.4];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada, podio) | "juego" | "casi" (los últimos 20 segundos) | "nada". */
export const ponte = (m) => (modo = m);
const marimba = (n, at, v, m) => { nota(hz(n), at, 0.34, 0.12 * v, "sine", m); nota(hz(n) * 4, at, 0.06, 0.035 * v, "sine", m); nota(hz(n), at, 0.12, 0.05 * v, "triangle", m); };
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 16) % 8, p = i % 16, calma = modo === "calma", casi = modo === "casi", dur = casi ? 0.098 : calma ? 0.142 : 0.12, n = CANTO[c][p], v = Math.floor(i / 128) % 2;
  if ([0, 3, 6, 8, 12].includes(p)) nota(hz(BAJO[c] + (p === 6 ? 7 : p === 12 ? 12 : 0)), at, dur * 2.6, p ? 0.17 : 0.24, "triangle", m);
  if (p % 4 === 2) ACORDE[c].forEach((x, k) => nota(hz(x + 12), at + k * 0.008, dur * 1.2, 0.026, "triangle", m)); // el ukelele, a contratiempo
  if (n && !(calma && v === 0 && c % 2)) { marimba(n, at, 1, m); if (v || casi) marimba(n + 12, at, 0.4, m); } if (!calma && v && !n && p % 2 === 1) marimba(ACORDE[c][(p >> 1) % 3] + 12, at, 0.28, m);
  const k = GOLPES[p] * (calma ? 0.45 : 1); if (k) { nota(p % 8 === 0 ? 105 : 190, at, 0.11, 0.26 * k, "sine", m, p % 8 === 0 ? 48 : 120); soplo(at, 0.03, 0.035 * k, 1900, 900, m); } if (p % 2 === 0) soplo(at, 0.03, (calma ? 0.025 : 0.05) * (p % 4 ? 1 : 0.6), 7600, 6000, m); if (casi && p % 4 === 0) soplo(at, 0.07, 0.12, 2600, 1100, m);
  return dur;
});
let soplado = 0; /** Se llama en cada cuadro: el viento mientras planeas. */
export function viento(k) { if (!k || !s.listo) return; const t = s.hora; if (t < soplado) return; soplado = t + 0.16; soplo(t, 0.42, 0.075 * k, 520 + Math.random() * 260, 900 + Math.random() * 500); }
/** El canto del pájaro del sur: «¡jo, jo, jooo!». */
const canto = (t, v, a = 1) => [0, 0.15, 0.3].forEach((d, k) => { nota(620 * a, t + d, k === 2 ? 0.34 : 0.11, 0.13 * v, "triangle", undefined, 860 * a); nota(1240 * a, t + d, k === 2 ? 0.3 : 0.09, 0.03 * v, "square", undefined, 1720 * a); });
const aleteo = (t, v, n = 3) => { for (let k = 0; k < n; k++) soplo(t + k * 0.055, 0.045, 0.17 * v, 900, 420); };
export function efecto(name, v = 1) {
  if (!s.listo || v < 0.03) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "canto") { canto(t, v); canto(t + 0.75, v * 0.6, 1.12); }
  if (name === "aire") { soplo(t, 0.12, 0.16 * v, 900, 2400); nota(230, t, 0.1, 0.06 * v, "triangle", undefined, 420); }
  if (name === "agarra") { aleteo(t, v, 3); nota(700, t, 0.13, 0.13 * v, "triangle", undefined, 1180); up([79, 83], 0.06, 0.16, 0.1, "square"); }
  if (name === "oro") { aleteo(t, v, 4); up([79, 83, 86, 91, 95], 0.055, 0.32, 0.14, "square"); }
  if (name === "salta") { nota(300, t, 0.13, 0.14 * v, "sine", undefined, 560); soplo(t, 0.1, 0.1 * v, 700, 1700); }
  if (name === "vuela") { aleteo(t, v * 1.3, 5); soplo(t, 0.55, 0.26 * v, 420, 2300); nota(392, t, 0.4, 0.09 * v, "triangle", undefined, 784); }
  if (name === "pisa") { nota(130, t, 0.15, 0.36 * v, "sine", undefined, 54); soplo(t, 0.12, 0.2 * v, 1100, 260); }
  if (name === "tira") { soplo(t, 0.24, 0.28 * v, 600, 2700); aleteo(t + 0.08, v, 4); nota(480, t, 0.24, 0.1 * v, "triangle", undefined, 960); }
  if (name === "cae") { nota(150, t, 0.13, 0.22 * v, "sine", undefined, 62); aleteo(t, v * 0.7, 2); }
  if (name === "quita") { soplo(t, 0.09, 0.42 * v, 2900, 500); nota(200, t, 0.16, 0.42 * v, "sine", undefined, 62); aleteo(t + 0.05, v, 4); nota(980, t + 0.03, 0.2, 0.13 * v, "triangle", undefined, 560); }
  if (name === "gol") { up([79, 83, 86], 0.07, 0.3, 0.15); aleteo(t, v * 0.6, 2); } if (name === "gol3") { up([79, 83, 86, 91, 95, 98], 0.07, 0.5, 0.17, "square"); nota(98, t, 0.6, 0.3 * v, "sine", undefined, 60); }
  if (name === "llegaoro") { up([86, 91, 95, 98, 0, 95, 98], 0.075, 0.5, 0.12); canto(t + 0.5, v * 0.9, 1.3); }
  if (name === "alarma") { up([83, 0, 83, 0, 90], 0.08, 0.2, 0.15, "sawtooth"); nota(80, t, 0.45, 0.34 * v, "sine", undefined, 52); }
  if (name === "entra") up([74, 79], 0.07, 0.2, 0.12);
  if (name === "tic") nota(hz(v > 1 ? 91 : 86), t, 0.05, 0.13, "square"); if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square"); if (name === "ya") up([79, 83, 91], 0.06, 0.34, 0.16, "square");
  if (name === "fin") { nota(82, t, 1, 0.45, "sine", undefined, 38); up([74, 79, 83, 86, 91], 0.09, 0.6, 0.17, "square"); }
  if (name === "gana") { up([67, 71, 74, 79, 0, 78, 79, 83, 86, 91], 0.11, 0.7, 0.16); up([43, 0, 50, 0, 55, 0, 50, 0, 55], 0.11, 0.5, 0.12); for (let i = 0; i < 16; i++) nota(hz(91 + [0, 4, 7, 12][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.045); canto(t + 2.1, 0.8); }
}
