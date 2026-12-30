// «Las manos de Buggy»: música de circo (un galope con acordeón y platillos) que se pone tensa cuando se apagan las luces o a alguien le falta un corte. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en do mayor con sus escalitas cromáticas (8 corcheas por compás, 16 compases)
const CANTO = [
  [79, 78, 79, 76, 72, 0, 67, 0], [76, 75, 76, 72, 67, 0, 64, 0], [69, 68, 69, 72, 77, 0, 76, 74], [74, 0, 71, 0, 67, 0, 0, 0],
  [79, 78, 79, 76, 72, 0, 67, 0], [76, 75, 76, 79, 84, 0, 81, 0], [79, 0, 77, 76, 74, 73, 74, 71], [72, 0, 76, 0, 72, 0, 0, 0],
  [81, 0, 81, 80, 81, 0, 77, 0], [79, 0, 79, 78, 79, 0, 76, 0], [77, 76, 77, 74, 71, 0, 74, 0], [76, 75, 76, 79, 84, 0, 0, 0],
  [81, 0, 81, 80, 81, 84, 81, 77], [79, 78, 79, 76, 72, 76, 79, 84], [83, 82, 81, 80, 79, 78, 77, 74], [72, 0, 84, 0, 72, 0, 0, 0],
];
const BAJO = [48, 48, 41, 43, 48, 48, 43, 48, 41, 48, 43, 48, 41, 48, 43, 48], ACORDE = { 48: [60, 64, 67], 41: [60, 65, 69], 43: [59, 62, 67] };
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada, podio) | "juego" | "oscuro" (se apagaron las luces) | "casi" (a alguien le falta un corte) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 8) % 16, p = i % 8, calma = modo === "calma", osc = modo === "oscuro", casi = modo === "casi", dur = casi ? 0.108 : osc ? 0.12 : calma ? 0.158 : 0.128, baja = osc ? -1 : 0, b = BAJO[c], n = CANTO[c][p];
  if (p % 4 === 0) { nota(hz(b - 12 + (p ? 7 : 0)), at, dur * 1.7, 0.24, "triangle", m); nota(hz(b + (p ? 7 : 0)), at, dur * 1.2, 0.05, "sawtooth", m); } if (p % 4 === 2) ACORDE[b].forEach((x) => { nota(hz(x + baja), at, dur * 0.95, 0.03, "sawtooth", m); nota(hz(x + baja), at, dur * 0.95, 0.024, "square", m); }); // um-pa, um-pa
  if (n && !(calma && c % 4 === 3 && p > 3)) { const v = hz(n + (osc && p % 2 ? -1 : 0)); nota(v, at, dur * 1.25, 0.05, "square", m); nota(v * 1.006, at, dur * 1.25, 0.04, "sawtooth", m); if (!calma && c > 7) nota(v * 2, at, dur * 0.8, 0.014, "triangle", m); }
  if (!calma) { if (p % 4 === 0) nota(112, at, 0.12, 0.3, "sine", m, 46); if (p % 4 === 2) soplo(at, 0.06, 0.1, 2600, 1300, m); if (p % 2 || casi) soplo(at, 0.022, 0.04, 9500, 7500, m); if (c % 8 === 7 && p === 4) soplo(at, 0.5, 0.09, 7000, 4500, m); } if (osc || casi) { if (p % 2 === 0) nota(82, at, 0.06, 0.16, "sine", m, 60); }
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "avisa") { nota(330, t, 0.16, 0.05 * v, "triangle", undefined, 620); soplo(t, 0.16, 0.08 * v, 1200, 3000); }
  if (name === "sale") { soplo(t, 0.26, 0.36 * v, 700, 4200); nota(260, t, 0.2, 0.12 * v, "sawtooth", undefined, 760); for (let i = 0; i < 3; i++) soplo(t + 0.09 + i * 0.075, 0.05, 0.12 * v, 2600, 5200); }
  if (name === "gira") soplo(t, 0.06, 0.07 * v, 2200, 4200);
  if (name === "aire") { soplo(t, 0.13, 0.26 * v, 1200, 5200); nota(900, t, 0.09, 0.04 * v, "sawtooth", undefined, 1700); }
  if (name === "roce") { nota(2300, t, 0.07, 0.07 * v, "sawtooth", undefined, 1500); soplo(t, 0.05, 0.2 * v, 6000, 3000); }
  if (name === "corte") { soplo(t, 0.1, 0.5 * v, 6500, 900); nota(1900, t, 0.12, 0.1 * v, "sawtooth", undefined, 420); nota(200, t + 0.03, 0.2, 0.5 * v, "sine", undefined, 55); [0, 0.13, 0.22, 0.29].forEach((d, i) => nota(560 - i * 60, t + 0.2 + d, 0.07, 0.12 * v, "sine", undefined, 300 - i * 30)); }
  if (name === "clang") { for (const [f, l, k] of [[1480, 0.5, 0.13], [2217, 0.42, 0.09], [3130, 0.3, 0.06]]) nota(f, t, l, k * v, "triangle", undefined, f * 0.985); soplo(t, 0.05, 0.4 * v, 7000, 3200); nota(320, t, 0.09, 0.2 * v, "square", undefined, 150); }
  if (name === "atrapa") { nota(420, t, 0.06, 0.16 * v, "sine", undefined, 700); soplo(t, 0.05, 0.22 * v, 1600, 700); nota(hz(88), t + 0.05, 0.1, 0.05 * v, "triangle"); }
  if (name === "recoge") up([76, 83, 88], 0.05, 0.18, 0.12, "square"); if (name === "piso") { nota(150, t, 0.1, 0.3 * v, "sine", undefined, 62); soplo(t, 0.07, 0.2 * v, 1200, 300); } if (name === "pasito") nota(700 + Math.random() * 160, t, 0.03, 0.035 * v, "triangle", undefined, 480);
  if (name === "barril") { soplo(t, 0.18, 0.5 * v, 2600, 300); nota(170, t, 0.14, 0.4 * v, "sine", undefined, 60); for (let i = 0; i < 5; i++) nota(380 + ((i * 173) % 260), t + 0.03 + i * 0.045, 0.05, 0.1 * v, "square", undefined, 170); }
  if (name === "no") { nota(180, t, 0.09, 0.12 * v, "square", undefined, 120); }
  if (name === "luces") { nota(90, t, 0.3, 0.5 * v, "sine", undefined, 38); soplo(t, 0.08, 0.4 * v, 1800, 300); nota(hz(57), t + 0.25, 1.1, 0.12 * v, "sawtooth", undefined, hz(51)); }
  if (name === "oscuro") { nota(74, t, 0.12, 0.4 * v, "sine", undefined, 50); nota(70, t + 0.16, 0.12, 0.3 * v, "sine", undefined, 46); }
  if (name === "risa") for (let i = 0; i < 8; i++) { const f = 250 - (i % 2) * 46 + (i < 4 ? i * 12 : (8 - i) * 12); nota(f, t + i * 0.115, 0.1, 0.17 * v, "sawtooth", undefined, f * 0.72); nota(f * 2, t + i * 0.115, 0.08, 0.05 * v, "square", undefined, f * 1.5); }
  if (name === "redoble") { for (let i = 0; i < 26; i++) soplo(t + i * 0.045, 0.035, (0.05 + i * 0.006) * v, 1900, 900); soplo(t + 1.2, 0.8, 0.3 * v, 7500, 3500); }
  if (name === "publico") { soplo(t, 1.2, 0.15 * v, 700, 2000); soplo(t + 0.15, 1, 0.11 * v, 1500, 800); for (let i = 0; i < 6; i++) nota(260 + ((i * 97) % 220), t + i * 0.06, 0.7, 0.02 * v, "sawtooth", undefined, 360 + ((i * 61) % 160)); }
  if (name === "alarma") { up([79, 0, 79, 0, 84], 0.08, 0.2, 0.15, "sawtooth"); nota(73, t, 0.5, 0.4 * v, "sine", undefined, 50); }
  if (name === "regresa") up([67, 72, 79], 0.06, 0.24, 0.12); if (name === "entra") up([72, 79], 0.07, 0.2, 0.12); if (name === "punto") up([84, 91], 0.05, 0.14, 0.12, "square");
  if (name === "cuenta") nota(hz(72), t, 0.16, 0.2, "square"); if (name === "ya") up([72, 79, 84], 0.06, 0.34, 0.16, "square");
  if (name === "ronda") up([72, 76, 79, 84], 0.08, 0.34, 0.14, "square"); if (name === "fin") { nota(74, t, 1.1, 0.5, "sine", undefined, 36); up([72, 76, 79, 84, 88], 0.09, 0.6, 0.17, "square"); }
  if (name === "gana") { up([60, 67, 72, 76, 0, 72, 76, 79, 84, 88], 0.11, 0.7, 0.16); up([48, 0, 55, 0, 60, 0, 55, 0, 60], 0.11, 0.5, 0.1, "sawtooth"); for (let i = 0; i < 16; i++) nota(hz(84 + [0, 4, 7, 12][i % 4]), t + 1.05 + i * 0.06, 0.3, 0.05); }
}
