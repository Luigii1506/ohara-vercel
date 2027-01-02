// «El ocho loco de Law»: una tonada traviesa de puerto (bajo saltarín, marimba, palmas y un acordeón chiquito) que se apura cuando a alguien le queda una carta. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Vuelta propia en sol menor: [bajo, quinta, acorde]
const VUELTA = [[43, 50, [58, 62, 67]], [43, 50, [58, 62, 67]], [48, 43, [60, 63, 67]], [43, 50, [58, 62, 67]], [51, 46, [58, 63, 67]], [53, 48, [57, 60, 65]], [50, 45, [57, 60, 66]], [43, 50, [58, 62, 67]]];
// Ocho corcheas por barra
const MARIMBA = [74, 0, 70, 74, 0, 79, 0, 77, 74, 0, 70, 67, 0, 70, 72, 0, 75, 0, 72, 75, 0, 79, 0, 75, 74, 72, 70, 0, 67, 0, 0, 0, 75, 0, 79, 75, 0, 82, 0, 79, 77, 0, 81, 77, 0, 72, 0, 69, 78, 0, 74, 78, 0, 81, 0, 78, 79, 0, 74, 70, 67, 0, 0, 0];
let beat = 0, modo = "calma";
/** "calma" (esperando, entrada) | "mesa" (la partida) | "ultima" (a alguien le queda una) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  if (modo === "nada") return 0.12; const m = s.musica, i = beat++, q = i % 64, c = VUELTA[q >> 3], paso = q % 8, ya = modo === "ultima", calma = modo === "calma", dur = ya ? 0.145 : calma ? 0.205 : 0.178;
  if (paso % 4 === 0) { nota(hz(c[paso ? 1 : 0]), at, dur * 1.7, 0.27, "triangle", m); nota(hz(c[paso ? 1 : 0] - 12), at, dur, 0.1, "sine", m); } if (ya && paso % 2 === 0) nota(62, at, 0.12, 0.3, "sine", m, 38);
  if (paso % 4 === 2) { for (const n of c[2]) nota(hz(n), at, dur * 0.7, 0.026, "square", m); if (!calma) { soplo(at, 0.05, 0.1, 2400, 1500, m); soplo(at + 0.012, 0.04, 0.07, 3200, 1800, m); } } if (!calma) soplo(at, 0.022, paso % 2 ? 0.035 : 0.055, 8200, 6400, m);
  const n = MARIMBA[q]; if (n && (!calma || q < 32)) { nota(hz(n), at, 0.2, calma ? 0.05 : 0.07, "sine", m); nota(hz(n) * 4, at, 0.05, 0.016, "sine", m); if (ya) nota(hz(n + 12), at, 0.1, 0.02, "triangle", m); } if (paso === 0 && !ya) for (const k of c[2]) nota(hz(k + 12), at, dur * 6, 0.006, "sawtooth", m);
  return dur;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "carta") { soplo(t, 0.085, 0.24 * v, 2600, 5200); soplo(t + 0.07, 0.03, 0.2 * v, 1500, 700); }
  if (name === "pone") { soplo(t, 0.05, 0.34 * v, 1900, 600); nota(190, t, 0.08, 0.26 * v, "triangle", undefined, 95); }
  if (name === "fuerte") { soplo(t, 0.12, 0.44 * v, 1500, 380); nota(130, t, 0.3, 0.5 * v, "sine", undefined, 44); }
  if (name === "baraja") for (let i = 0; i < 16; i++) soplo(t + i * 0.026, 0.02, 0.13 * v, 3000 + (i % 3) * 700, 1600);
  if (name === "mas") { nota(hz(55), t, 0.16, 0.16 * v, "sawtooth", undefined, hz(52)); nota(hz(51), t + 0.15, 0.34, 0.17 * v, "sawtooth", undefined, hz(46)); nota(90, t, 0.3, 0.4 * v, "sine", undefined, 42); }
  if (name === "salta") { nota(300, t, 0.2, 0.2 * v, "sine", undefined, 920); nota(hz(60), t + 0.2, 0.14, 0.12 * v, "square"); nota(hz(55), t + 0.33, 0.2, 0.12 * v, "square"); }
  if (name === "gira") { soplo(t, 0.34, 0.24 * v, 700, 4200); nota(260, t, 0.17, 0.14 * v, "triangle", undefined, 720); nota(720, t + 0.17, 0.2, 0.14 * v, "triangle", undefined, 260); }
  if (name === "room") { nota(120, t, 0.9, 0.3 * v, "sine", undefined, 520); nota(240, t, 0.8, 0.1 * v, "triangle", undefined, 1040); for (let i = 0; i < 6; i++) nota(1500 + i * 260, t + 0.2 + i * 0.05, 0.3, 0.05 * v, "sine"); soplo(t, 0.5, 0.16 * v, 500, 3800); }
  if (name === "turno") { nota(hz(79), t, 0.14, 0.18 * v, "sine"); nota(hz(86), t + 0.1, 0.34, 0.2 * v, "sine"); }
  if (name === "tic") nota(hz(v > 1 ? 88 : 83), t, 0.05, 0.13, "square");
  if (name === "no") { nota(hz(50), t, 0.09, 0.14 * v, "square"); nota(hz(47), t + 0.1, 0.13, 0.14 * v, "square"); }
  if (name === "ultima") { up([79, 83, 86, 91], 0.06, 0.4, 0.17, "square"); nota(98, t, 0.4, 0.4 * v, "sine", undefined, 45); }
  if (name === "ojo") { nota(hz(91), t, 0.07, 0.12 * v, "square"); nota(hz(91), t + 0.11, 0.07, 0.12 * v, "square"); }
  if (name === "cacha") { nota(880, t, 0.1, 0.2 * v, "square", undefined, 1500); nota(1500, t + 0.1, 0.1, 0.2 * v, "square", undefined, 880); nota(880, t + 0.2, 0.1, 0.2 * v, "square", undefined, 1500); nota(80, t, 0.4, 0.5 * v, "sine", undefined, 40); }
  if (name === "gana") up([62, 67, 70, 74, 79, 82], 0.075, 0.5, 0.14);
  if (name === "ganas") up([67, 70, 74, 79, 0, 74, 79, 82, 86, 91], 0.085, 0.7, 0.17);
  if (name === "pierdes") { nota(hz(62), t, 0.28, 0.12, "sawtooth", undefined, hz(60)); nota(hz(58), t + 0.26, 0.5, 0.12, "sawtooth", undefined, hz(53)); }
  if (name === "punto") nota(hz(84), t, 0.12, 0.14 * v, "sine");
  if (name === "gesto") { nota(620, t, 0.07, 0.12 * v, "sine", undefined, 900); nota(930, t + 0.06, 0.09, 0.1 * v, "sine"); }
  if (name === "toma") { nota(900, t, 0.06, 0.12 * v, "sine"); nota(1350, t + 0.05, 0.09, 0.12 * v, "sine"); }
  if (name === "sonar") for (const d of [0, 0.7]) { nota(1180, t + d, 0.9, 0.13 * v, "sine"); nota(1186, t + d + 0.02, 0.7, 0.05 * v, "sine"); }
  if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square");
  if (name === "entra") up([74, 79], 0.08, 0.25, 0.14);
  if (name === "fin") { up([55, 62, 67, 70, 74, 79, 82], 0.09, 0.8, 0.14, "sawtooth"); nota(73, t, 0.9, 0.5 * v, "sine", undefined, 40); }
}
