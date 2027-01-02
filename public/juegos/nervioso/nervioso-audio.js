// «El Nervioso de Hawkins»: música de suspenso (koto y tambor) que se apura con las cartas, y la cuenta que va subiendo de nota: con los ojos en la carta se oye en qué número va. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
let beat = 0, modo = "calma", prisa = 0;
/** "calma" (esperando, entrada) | "juego" | "subita" (el siguiente decide) | "nada". */
export const ponte = (m) => (modo = m);
/** 0–1: qué tan rápido van las cartas. */
export const apura = (k) => (prisa = k);
const KOTO = [62, 0, 63, 67, 0, 69, 0, 67, 63, 0, 62, 0, 57, 0, 0, 0, 62, 0, 63, 67, 0, 74, 0, 72, 69, 0, 67, 63, 62, 0, 0, 0], BAJO = [38, 38, 43, 38, 38, 45, 43, 41];
s.melodia((at) => {
  if (modo === "nada") return 0.12; const m = s.musica, i = beat++, q = i % 32, paso = modo === "calma" ? 0.3 : modo === "subita" ? 0.16 : 0.235 - prisa * 0.06, n = KOTO[q];
  if (n && (modo !== "subita" || q % 2 === 0)) { nota(hz(n), at, 0.5, 0.055, "triangle", m); nota(hz(n + 12), at, 0.16, 0.02, "sine", m); }
  if (q % 4 === 0) { nota(hz(BAJO[(i >> 2) % 8]), at, paso * 3.4, 0.17, "triangle", m); if (modo !== "calma") nota(74, at, 0.18, 0.34, "sine", m, 42); }
  if (modo !== "calma" && q % 4 === 2) soplo(at, 0.03, 0.06, 7000, 5200, m); if (modo === "subita" && q % 2) nota(66, at, 0.12, 0.3, "sine", m, 40); if (modo === "juego" && q % 16 === 14) nota(104, at, 0.1, 0.16, "sine", m, 70);
  return paso;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle") => list.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol, type));
  if (name === "carta") { soplo(t, 0.05, 0.2, 3000, 5600); nota(hz(60 + [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21][v - 1]), t, 0.17, 0.16, "triangle"); nota(190, t, 0.05, 0.14, "sine", undefined, 90); }
  if (name === "oculta") { soplo(t, 0.05, 0.2, 3000, 5600); nota(190, t, 0.06, 0.18, "sine", undefined, 90); }
  if (name === "plaf") { nota(150, t, 0.16, 0.5 * v, "sine", undefined, 48); soplo(t, 0.09, 0.42 * v, 2400, 500); soplo(t, 0.025, 0.3 * v, 7000, 3500); }
  if (name === "bien") { nota(hz(81), t + 0.03, 0.12, 0.13, "sine"); nota(hz(88), t + 0.09, 0.22, 0.13, "sine"); }
  if (name === "mal") { nota(hz(51), t, 0.34, 0.2, "sawtooth", undefined, hz(45)); nota(hz(50), t + 0.02, 0.34, 0.14, "square", undefined, hz(44)); }
  if (name === "ultimo") { nota(hz(67), t, 0.16, 0.14, "sawtooth"); nota(hz(63), t + 0.15, 0.16, 0.14, "sawtooth"); nota(hz(58), t + 0.3, 0.5, 0.15, "sawtooth", undefined, hz(53)); }
  if (name === "pila") for (let i = 0; i < 12; i++) soplo(t + i * 0.045, 0.03, 0.22, 2600 + (i % 3) * 700, 1500);
  if (name === "nadie") { nota(hz(70), t, 0.2, 0.1, "sine"); nota(hz(65), t + 0.2, 0.34, 0.1, "sine"); }
  if (name === "amago") soplo(t, 0.14, 0.24 * v, 900, 3600);
  if (name === "subita") { nota(110, t, 1.1, 0.16, "sawtooth", undefined, 220); nota(73, t, 0.7, 0.5, "sine", undefined, 40); }
  if (name === "ronda") { nota(92, t, 0.5, 0.5, "sine", undefined, 46); up([62, 69, 74], 0.1, 0.5, 0.15); }
  if (name === "gana") up([62, 67, 69, 74, 79, 81], 0.075, 0.5, 0.14);
  if (name === "ganas") up([62, 67, 69, 74, 0, 74, 79, 81, 86], 0.085, 0.7, 0.17);
  if (name === "cuenta") nota(hz(74), t, 0.16, 0.2, "square");
  if (name === "entra") up([74, 79], 0.08, 0.25, 0.14);
  if (name === "magia") for (let i = 0; i < 9; i++) nota(900 + i * 170, t + i * 0.05, 0.25, 0.05, "sine");
  if (name === "fin") { up([57, 62, 67, 69, 74, 79, 81], 0.09, 0.8, 0.14, "sawtooth"); nota(73, t, 0.9, 0.5, "sine", undefined, 40); }
}
