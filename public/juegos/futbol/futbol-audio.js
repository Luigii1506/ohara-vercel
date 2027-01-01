// «Futbol pirata»: batucada de estadio con palmas y una tonada pirata de trompetas, que se aprieta en los últimos segundos y en el gol de oro. Todo con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en sol mayor, en cuatro (16 semicorcheas por compás, 8 compases)
const CANTO = [
  [67, 0, 0, 71, 0, 0, 74, 0, 74, 0, 72, 0, 71, 0, 0, 0], [69, 0, 0, 72, 0, 0, 76, 0, 76, 0, 74, 0, 72, 0, 0, 0], [71, 0, 0, 74, 0, 0, 79, 0, 78, 0, 76, 0, 74, 0, 71, 0], [72, 0, 71, 0, 69, 0, 67, 0, 69, 0, 0, 0, 0, 0, 0, 0],
  [67, 0, 0, 71, 0, 0, 74, 0, 74, 0, 76, 0, 78, 0, 0, 0], [79, 0, 0, 76, 0, 0, 72, 0, 72, 0, 74, 0, 76, 0, 0, 0], [74, 0, 0, 71, 0, 0, 67, 0, 69, 0, 71, 0, 72, 0, 74, 0], [71, 0, 69, 0, 66, 0, 69, 0, 67, 0, 0, 0, 67, 0, 0, 0],
];
const BAJO = [43, 45, 47, 38, 43, 48, 43, 38], ACORDE = [[67, 71, 74], [69, 72, 76], [67, 71, 74], [66, 69, 74], [67, 71, 74], [67, 72, 76], [67, 71, 74], [66, 69, 72]], SURDO = [1, 0, 0, 0, 0.5, 0, 0, 0, 0.9, 0, 0, 0.4, 0.6, 0, 0, 0], CAJA = [0.3, 0.2, 0.2, 0.9, 0.2, 0.2, 0.8, 0.2, 0.3, 0.2, 0.9, 0.2, 0.7, 0.2, 0.5, 0.3];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada, podio) | "juego" | "casi" (los últimos segundos y el gol de oro) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 16) % 8, p = i % 16, calma = modo === "calma", casi = modo === "casi", dur = casi ? 0.104 : calma ? 0.135 : 0.118, n = CANTO[c][p], v = Math.floor(i / 128) % 2;
  if (p % 8 === 0) { nota(hz(BAJO[c]), at, dur * 5, 0.24, "triangle", m); nota(hz(BAJO[c]), at, dur * 2.6, 0.05, "sawtooth", m); } if (p % 8 === 6) nota(hz(BAJO[c] + 7), at, dur * 1.8, 0.13, "triangle", m); if ([3, 6, 10].includes(p)) ACORDE[c].forEach((x) => nota(hz(x), at, dur * 1.2, 0.02, "sawtooth", m));
  if (n && !(calma && v === 0 && c % 4 > 1)) { nota(hz(n), at, dur * 2, 0.045, "sawtooth", m); nota(hz(n) * 1.004, at, dur * 2, 0.042, "square", m); if (v || casi) nota(hz(n - 12), at, dur * 1.8, 0.04, "sawtooth", m); }
  const k = calma ? 0.5 : 1; if (SURDO[p]) nota(92, at, 0.2, 0.34 * SURDO[p] * k, "sine", m, 48); if (!calma) { soplo(at, 0.045, 0.05 * CAJA[p] * (casi ? 1.3 : 1), 3400, 1800, m); if (p % 4 === 2) nota(1180, at, 0.05, 0.03, "square", m, 1180); } if ((c % 4 === 3 && [8, 10, 12, 13, 14].includes(p)) || (casi && p % 4 === 0)) soplo(at, 0.03, 0.12 * k, 2200, 1500, m); // las palmas de la grada
  return dur;
});
/** El silbato: dos tonos que tiemblan. */
const pito = (t, d, v) => { for (let i = 0; i < d / 0.022; i++) { nota(i % 2 ? 2480 : 2250, t + i * 0.022, 0.03, 0.075 * v, "square"); } soplo(t, d, 0.05 * v, 5200, 4200); };
/** La grada gritando. */
const gritos = (t, d, v) => { soplo(t, d, 0.3 * v, 620, 1500); soplo(t + 0.08, d * 0.9, 0.2 * v, 1500, 900); for (let i = 0; i < 9; i++) nota(250 + ((i * 97) % 260), t + i * 0.05, d * 0.8, 0.02 * v, "sawtooth", undefined, 340 + ((i * 61) % 240)); };
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "pase") { nota(200, t, 0.09, 0.42 * v, "sine", undefined, 95); soplo(t, 0.04, 0.22 * v, 2400, 900); }
  if (name === "tirazo") { nota(165, t, 0.2, 0.75 * v, "sine", undefined, 48); soplo(t, 0.07, 0.5 * v, 3000, 500); soplo(t + 0.03, 0.4, 0.22 * v, 700, 3600); nota(520, t, 0.07, 0.12 * v, "square", undefined, 150); }
  if (name === "toma") nota(240, t, 0.07, 0.2 * v, "sine", undefined, 150); if (name === "pared") { nota(170, t, 0.08, 0.24 * v, "triangle", undefined, 90); soplo(t, 0.04, 0.12 * v, 1200, 500); } if (name === "tapa") { nota(150, t, 0.12, 0.45 * v, "sine", undefined, 70); soplo(t, 0.06, 0.3 * v, 1800, 500); }
  if (name === "burla") { soplo(t, 0.22, 0.24 * v, 900, 3200); up([79, 83, 86], 0.045, 0.1, 0.07, "square"); } if (name === "pique") soplo(t, 0.22, 0.24 * v, 700, 2600); if (name === "pide") up([81, 88], 0.08, 0.1, 0.09, "square");
  if (name === "burlado") { soplo(t, 0.9, 0.24 * v, 700, 1500); up([72, 76, 79, 84], 0.055, 0.16, 0.11, "square"); nota(150, t + 0.05, 0.16, 0.4 * v, "sine", undefined, 70); }
  if (name === "barre") { soplo(t, 0.28, 0.3 * v, 1800, 600); nota(300, t, 0.14, 0.06 * v, "triangle", undefined, 180); } if (name === "quita") { soplo(t, 0.07, 0.42 * v, 3000, 500); nota(210, t, 0.13, 0.42 * v, "sine", undefined, 80); up([79, 84], 0.06, 0.12, 0.08, "square"); }
  if (name === "resbala") { nota(520, t, 0.34, 0.2 * v, "triangle", undefined, 1500); nota(1500, t + 0.32, 0.2, 0.12 * v, "triangle", undefined, 380); nota(120, t + 0.42, 0.14, 0.5 * v, "sine", undefined, 60); soplo(t + 0.42, 0.08, 0.3 * v, 1400, 400); }
  if (name === "tomate") { soplo(t, 0.05, 0.42 * v, 900, 300); soplo(t + 0.03, 0.17, 0.3 * v, 2300, 420); nota(190, t, 0.11, 0.42 * v, "sine", undefined, 62); nota(320, t + 0.05, 0.08, 0.1 * v, "square", undefined, 120); } if (name === "tomatazo") { nota(140, t, 0.17, 0.5 * v, "sine", undefined, 50); soplo(t, 0.12, 0.36 * v, 1700, 420); }
  if (name === "avienta") { soplo(t, 0.3, 0.14 * v, 700, 2200); nota(330, t, 0.22, 0.05 * v, "triangle", undefined, 720); }
  if (name === "palo") { nota(860, t, 0.5, 0.3 * v, "triangle", undefined, 820); nota(1730, t, 0.34, 0.12 * v, "sine"); soplo(t, 0.04, 0.4 * v, 3600, 1200); soplo(t + 0.1, 0.7, 0.2 * v, 900, 500); }
  if (name === "ataja") { nota(130, t, 0.14, 0.45 * v, "sine", undefined, 70); soplo(t, 0.07, 0.35 * v, 1500, 500); up([76, 79], 0.07, 0.12, 0.07); } if (name === "despeja") { nota(180, t, 0.12, 0.5 * v, "sine", undefined, 70); soplo(t, 0.06, 0.3 * v, 2400, 700); }
  if (name === "silbato") pito(t, 0.42, v); if (name === "silbato3") { pito(t, 0.2, v); pito(t + 0.3, 0.2, v); pito(t + 0.6, 0.7, v); } if (name === "grada") gritos(t, 1.6, 0.8 * v);
  if (name === "gol") { gritos(t, 2.6, 1.25 * v); soplo(t, 0.14, 0.3 * v, 4200, 2400); nota(82, t, 0.5, 0.5 * v, "sine", undefined, 40); up([67, 71, 74, 79, 0, 74, 79, 83], 0.09, 0.42, 0.15, "square"); up([55, 0, 0, 62, 0, 0, 67], 0.09, 0.4, 0.12, "sawtooth"); }
  if (name === "entra") up([74, 81], 0.07, 0.2, 0.12); if (name === "tic") nota(hz(v > 1 ? 88 : 83), t, 0.05, 0.13, "square"); if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square"); if (name === "fin") { gritos(t + 0.2, 2.4, v); up([67, 71, 74, 79, 83], 0.09, 0.6, 0.15, "square"); }
  if (name === "gana") { gritos(t, 2.2, 0.8 * v); up([67, 71, 74, 79, 0, 76, 79, 84, 0, 83, 81, 79], 0.11, 0.6, 0.15); up([55, 0, 59, 0, 62, 0, 60, 0, 64, 0, 62, 0, 55], 0.11, 0.5, 0.1, "sawtooth"); for (let i = 0; i < 16; i++) nota(hz(83 + [0, 4, 7, 12][i % 4]), t + 1.2 + i * 0.06, 0.3, 0.045); }
}
