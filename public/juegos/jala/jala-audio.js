// «La cuerda de Enies Lobby»: tambores de galera y una saloma pirata («¡jala, jala!») que se aprieta en los últimos segundos. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia en re menor, 8 compases de 8 corcheas: pregunta y respuesta, como las salomas de los marineros
const CANTO = [[62, 0, 65, 67, 69, 0, 69, 0], [70, 69, 67, 0, 65, 0, 0, 0], [62, 0, 65, 67, 69, 0, 72, 0], [69, 0, 67, 65, 64, 0, 0, 0], [74, 0, 72, 70, 69, 0, 69, 0], [70, 0, 69, 67, 65, 67, 69, 0], [67, 0, 65, 64, 62, 0, 65, 0], [61, 0, 64, 0, 62, 0, 62, 0]];
const BAJO = [38, 43, 38, 45, 46, 43, 45, 38], ACORDE = [[62, 65, 69], [62, 67, 70], [62, 65, 69], [61, 64, 69], [62, 65, 70], [62, 67, 70], [61, 64, 69], [62, 65, 69]];
let beat = 0, modo = "calma"; /** "calma" (esperando, entrada, podio) | "juego" | "casi" (vale doble) | "nada". */ export const ponte = (m) => { if (m !== modo) modo = m; };
const tambor = (at, v, out, f = 96) => { nota(f, at, 0.26, v, "sine", out, 38); soplo(at, 0.05, v * 0.35, 900, 240, out); }, aro = (at, v, out) => { soplo(at, 0.03, v, 3200, 1700, out); nota(620, at, 0.03, v * 0.3, "square", out, 420); };
/** El «¡eeh-oh!» de la tripulación, sin palabras. */ const coro = (n, at, len, v, out) => { for (const d of [-0.06, 0, 0.07]) nota(hz(n + d), at, len, v, "sawtooth", out); nota(hz(n - 12), at, len, v * 0.8, "triangle", out); };
s.melodia((at) => {
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++;
  const casi = modo === "casi", calma = modo === "calma", dur = casi ? 0.148 : calma ? 0.21 : 0.178, c = (i >> 3) % 8, p = i % 8, n = CANTO[c][p], vuelta = (i >> 6) % 2, k = calma ? 0.55 : 1;
  if (p === 0 || p === 4) tambor(at, 0.5 * k, m); if (p === 3 || (casi && p % 2)) tambor(at, 0.26 * k, m, 120); if (p === 2 || p === 6) aro(at, 0.16 * k, m); if (!calma && p % 2) soplo(at, 0.025, 0.05, 8200, 6200, m);
  if (p % 4 === 0) nota(hz(BAJO[c] + (p ? 7 : 0)), at, dur * 3.2, 0.2, "triangle", m); if (p % 4 === 2) for (const a of ACORDE[c]) nota(hz(a), at, dur * 1.1, 0.024, "square", m);
  if (n) { if (c % 2 && !calma) coro(n - 12, at, dur * 1.8, 0.028, m); else { nota(hz(n), at, dur * 1.7, 0.06, "square", m); nota(hz(n) * 1.005, at, dur * 1.7, 0.05, "sawtooth", m); } if (vuelta || casi) nota(hz(n + 12), at, dur * 1.3, 0.022, "triangle", m); } return dur;
});
/** El silbato de Spandam. */ const pito = (t, d, v) => { for (let i = 0; i < d / 0.02; i++) nota(i % 2 ? 2540 : 2290, t + i * 0.02, 0.028, 0.08 * v, "square"); soplo(t, d, 0.05 * v, 5400, 4300); };
const gritos = (t, d, v) => { soplo(t, d, 0.26 * v, 620, 1500); soplo(t + 0.08, d * 0.9, 0.17 * v, 1500, 900); for (let i = 0; i < 8; i++) nota(250 + ((i * 97) % 260), t + i * 0.05, d * 0.8, 0.018 * v, "sawtooth", undefined, 340 + ((i * 61) % 240)); };
/** `v` = qué tan fuerte · `n` = cuántos seguidos lleva. */
export function efecto(name, v = 1, n = 0) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, type = "triangle", d = 0) => list.forEach((q, i) => q && nota(hz(q), t + d + i * gap, len, vol * v, type)), pum = (vol, f = 118, d = 0) => { nota(f, t + d, 0.5, vol * v, "sine", undefined, 30); soplo(t + d, 0.3, vol * 0.5 * v, 1500, 130); };
  if (name === "tira") { const q = [0, 2, 3, 5, 7, 8, 10, 12][Math.min(7, Math.floor(n / 8))]; nota(hz(62 + q), t, 0.055, 0.1 * v, "square"); nota(170, t, 0.06, 0.34 * v, "sine", undefined, 80); soplo(t, 0.045, 0.14 * v, 800, 1700); }
  if (name === "jalon") { nota(120, t, 0.2, 0.5 * v, "sine", undefined, 48); up([69, 76, 81], 0.035, 0.16, 0.1, "square"); soplo(t, 0.16, 0.26 * v, 500, 2600); }
  if (name === "cambia") up([81, 88], 0.045, 0.12, 0.13, "square"); if (name === "cambia2") up([81, 88, 81, 88], 0.045, 0.1, 0.13, "square"); if (name === "gigante") { pum(0.8, 130); up([62, 69, 74, 81, 86], 0.04, 0.34, 0.12, "square"); soplo(t, 0.35, 0.3 * v, 500, 4200); gritos(t + 0.05, 1.2, 0.7 * v); }
  if (name === "doble") { up([74, 79, 86], 0.03, 0.14, 0.1, "square"); nota(140, t, 0.12, 0.42 * v, "sine", undefined, 60); }
  if (name === "mal") { nota(520, t, 0.3, 0.14 * v, "triangle", undefined, 130); soplo(t, 0.2, 0.24 * v, 2600, 500); nota(110, t + 0.18, 0.16, 0.5 * v, "sine", undefined, 50); soplo(t + 0.18, 0.08, 0.3 * v, 1200, 300); }
  if (name === "silbato") pito(t, 0.62, v); if (name === "silbato3") { pito(t, 0.16, v); pito(t + 0.25, 0.16, v); pito(t + 0.5, 0.6, v); } if (name === "toma") soplo(t, 0.5, 0.14 * v, 400, 2200);
  if (name === "clava") { pum(0.5, 130); soplo(t, 0.16, 0.3 * v, 900, 200); } if (name === "suelta") { nota(420, t, 0.24, 0.14 * v, "triangle", undefined, 120); soplo(t, 0.2, 0.2 * v, 2200, 500); }
  if (name === "tiron") { soplo(t, 0.5, 0.5 * v, 300, 3600); pum(0.9, 90); up([50, 57, 62, 69], 0.05, 0.5, 0.11, "sawtooth"); gritos(t + 0.05, 1, 0.9 * v); } if (name === "nadie") { pum(0.5, 100); up([69, 68, 69], 0.1, 0.2, 0.1, "square"); }
  if (name === "latido") { nota(64, t, 0.14, 0.7 * v, "sine", undefined, 42); nota(58, t + 0.17, 0.16, 0.5 * v, "sine", undefined, 38); }
  if (name === "orilla") { nota(900, t, 0.5, 0.05 * v, "sine", undefined, 1500); soplo(t, 0.4, 0.16 * v, 1600, 400); } if (name === "grito") { nota(880 + n * 90, t, 1.05, 0.1 * v, "sawtooth", undefined, 210 + n * 20); nota(890 + n * 90, t, 1.05, 0.08 * v, "triangle", undefined, 215 + n * 20); soplo(t, 1, 0.1 * v, 3000, 500); }
  if (name === "boing") { nota(150, t, 0.5, 0.42 * v, "sine", undefined, 560); nota(300, t + 0.02, 0.45, 0.14 * v, "triangle", undefined, 1100); soplo(t, 0.1, 0.25 * v, 900, 300); } if (name === "lona") { nota(120, t, 0.3, 0.5 * v, "sine", undefined, 55); soplo(t, 0.16, 0.3 * v, 800, 250); } if (name === "cae") { pum(0.42, 150); }
  if (name === "grada") gritos(t, 1.6, 0.8 * v); if (name === "campana") for (const d of [0, 0.2, 0.4]) { nota(1175, t + d, 0.9, 0.12 * v, "sine"); nota(2960, t + d, 0.4, 0.04 * v, "sine"); nota(588, t + d, 0.7, 0.08 * v, "triangle"); }
  if (name === "prisa") { up([74, 77, 81, 86], 0.07, 0.3, 0.13, "square"); pum(0.6); } if (name === "subita") { pum(0.9, 90); up([57, 58, 57, 58, 57, 63], 0.1, 0.24, 0.1, "sawtooth"); }
  if (name === "titulo") { pum(0.7); up([50, 57, 62, 65, 69, 74], 0.05, 0.9, 0.08); gritos(t + 0.2, 1.4, 0.6 * v); } if (name === "ficha") { pum(0.5); up([62, 69, 74], 0.05, 0.4, 0.09); } if (name === "vs") { pum(1); up([38, 45, 50, 53], 0, 1.1, 0.09, "sawtooth"); } if (name === "risa") up([67, 71, 67, 71, 67, 71], 0.09, 0.08, 0.08, "square"); if (name === "enreda") { for (let i = 0; i < 4; i++) soplo(t + i * 0.09, 0.09, 0.24 * v, 600 + i * 300, 1800 + i * 300); nota(300, t, 0.4, 0.1 * v, "triangle", undefined, 900); }
  if (name === "entra") up([74, 81], 0.07, 0.2, 0.12); if (name === "tic") nota(hz(n > 1 ? 88 : 83), t, 0.05, 0.12 * v, "square"); if (name === "cuenta") { nota(hz(69), t, 0.16, 0.2 * v, "square"); tambor(t, 0.4 * v); } if (name === "ya") { up([74, 81], 0.06, 0.35, 0.14, "square"); pum(0.7); gritos(t, 1, 0.6 * v); }
  if (name === "ronda") { pum(0.6); up([62, 69, 74], 0.09, 0.4, 0.12, "square"); } if (name === "punto") { up([74, 77, 81, 86, 0, 84, 86], 0.085, 0.34, 0.13, "square"); gritos(t, 1.8, 0.8 * v); } if (name === "pierde") up([69, 67, 64, 62, 57], 0.13, 0.36, 0.11); if (name === "cuete") { nota(500, t, 0.35, 0.05 * v, "sine", undefined, 1700); nota(110, t + 0.36, 0.4, 0.26 * v, "sine", undefined, 40); soplo(t + 0.36, 0.7, 0.2 * v, 5200, 700); }
  if (name === "gana") { gritos(t, 2.2, 0.8 * v); up([62, 65, 69, 74, 0, 72, 74, 77, 0, 76, 74, 77, 81, 86], 0.11, 0.6, 0.14, "square"); up([38, 0, 45, 0, 50, 0, 43, 0, 48, 0, 45, 0, 38], 0.11, 0.5, 0.12, "sawtooth"); }
}
