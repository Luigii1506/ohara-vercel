// «El corte de Sanji»: un vals de café con acordeón para el Baratie; mientras se corta, puro bajo de puntitas y el reloj de la cocina que se apura; en los platos, un
// redoble hasta que se para el último número. Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia, en do: un vals de tres tiempos (cada renglón = 4 compases de 6 corcheas)
const VALS = [
  67, 0, 72, 0, 76, 0, 79, 0, 0, 77, 76, 0, 74, 0, 77, 0, 81, 0, 79, 0, 0, 0, 0, 0,
  67, 0, 71, 0, 74, 0, 77, 0, 0, 76, 74, 0, 76, 0, 79, 0, 84, 0, 83, 0, 79, 0, 0, 0,
  81, 0, 84, 0, 81, 0, 79, 0, 0, 80, 79, 0, 77, 0, 76, 0, 74, 0, 76, 0, 0, 0, 72, 0,
  74, 0, 77, 0, 81, 0, 79, 0, 76, 0, 71, 0, 72, 0, 0, 79, 76, 79, 84, 0, 0, 0, 0, 0,
];
const BAJO = [48, 48, 50, 43, 43, 43, 48, 48, 53, 48, 50, 45, 50, 43, 48, 48], ACORDE = [[64, 67], [64, 67], [65, 69], [62, 65], [62, 65], [62, 65], [64, 67], [64, 67], [65, 69], [64, 67], [65, 69], [61, 67], [65, 69], [62, 65], [64, 67], [64, 67]];
const PASITO = [48, 0, 55, 0, 51, 0, 55, 50, 48, 0, 55, 0, 53, 51, 50, 47];
let beat = 0, modo = "cafe", prisa = 0;
/** «cafe» = el vals · «corte» = de puntitas con el reloj (`apura` 0–1) · «platos» = suspenso · «nada» = solo el mar. */
export const musica = (m) => { if (m !== modo) { modo = m; beat = 0; } };
export const apura = (k) => { prisa = k; };
/** Acordeón: dos lengüetas casi iguales y un poquito de aire. */
const acordeon = (f, at, len, vol, out) => { nota(f, at, len, vol, "sawtooth", out); nota(f * 1.006, at, len, vol * 0.8, "square", out); nota(f / 2, at, len, vol * 0.35, "triangle", out); };
const pizz = (f, at, vol, out, len = 0.18) => { nota(f, at, len, vol, "triangle", out, f * 0.99); nota(f * 2, at, len * 0.4, vol * 0.2, "square", out); };
const bombo = (at, vol, out) => { nota(125, at, 0.18, vol, "sine", out, 44); soplo(at, 0.03, vol * 0.3, 1800, 500, out); };
s.melodia((at) => {
  const m = s.musica, i = beat++; if (modo === "nada") { if (i % 5 === 0) soplo(at, 1.3, 0.05, 420, 800, m); return 0.24; }
  if (modo === "corte") {
    const paso = 0.2 - prisa * 0.075, q = i % 16, n = PASITO[q]; if (n) pizz(hz(n), at, 0.24, m); if (q % 4 === 0) nota(hz(n - 12 || 36), at, paso * 1.6, 0.16, "sine", m); nota(q % 2 ? 1500 : 2050, at, 0.03, 0.045 + prisa * 0.03, "square", m); if (prisa > 0.45 && q % 4 === 2) bombo(at, 0.3 * prisa, m); if (prisa > 0.6) acordeon(hz([63, 65, 67, 68][q >> 2]), at, paso * 0.7, 0.012 * prisa, m); return paso;
  }
  if (modo === "platos") { const q = i % 12; if (q % 3 === 0) pizz(hz([48, 51, 55, 54][q / 3]), at, 0.16, m); if (q % 6 === 4) nota(1900, at, 0.03, 0.03, "square", m); return 0.19; }
  const q = i % 96, c = (q / 6) | 0, paso = 0.158, n = VALS[q]; if (n) { let l = 1; while (l < 6 && VALS[(q + l) % 96] === 0) l++; acordeon(hz(n), at, paso * l * 0.95, 0.042, m); } if (q % 6 === 0) pizz(hz(BAJO[c]), at, 0.22, m, 0.34); if (q % 6 === 2 || q % 6 === 4) { for (const a of ACORDE[c]) pizz(hz(a), at, 0.045, m, 0.12); soplo(at, 0.05, 0.035, 7000, 5200, m); } return paso;
});
/** `v` = según el efecto (0–1 o cuántos lleva). */
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, d = 0, type = "square") => list.forEach((n, i) => n && nota(hz(n), t + d + i * gap, len, vol, type));
  const bum = (vol = 0.6, d = 0, f = 118) => { nota(f, t + d, 0.5, vol, "sine", undefined, 30); soplo(t + d, 0.3, vol * 0.5, 1500, 130); }, campana = (n, vol = 0.12, d = 0) => { nota(hz(n), t + d, 1.1, vol, "sine"); nota(hz(n) * 2.76, t + d, 0.5, vol * 0.35, "sine"); nota(hz(n) * 5.4, t + d, 0.2, vol * 0.16, "sine"); };
  if (name === "sierra") { soplo(t, 0.2, 0.42, v ? 2600 : 1500, v ? 1500 : 2700); soplo(t, 0.19, 0.2, v ? 5200 : 3600, v ? 3800 : 5600); nota(v ? 150 : 118, t, 0.18, 0.1, "sawtooth", undefined, v ? 112 : 156); }
  if (name === "zas") { nota(2600, t, 0.5, 0.09, "sine", undefined, 4200); nota(3900, t + 0.01, 0.42, 0.05, "sine", undefined, 5300); soplo(t, 0.14, 0.5, 8200, 2600); bum(0.55, 0.05, 150); soplo(t + 0.06, 0.12, 0.25, 700, 200); }
  if (name === "carne") { nota(150, t, 0.22, 0.6, "sine", undefined, 46); soplo(t, 0.16, 0.4, 900, 180); soplo(t + 0.02, 0.05, 0.2, 2400, 900); }
  if (name === "desliza") { soplo(t, 0.42, 0.22, 700, 3600); nota(420, t, 0.32, 0.04, "sine", undefined, 1200); }
  if (name === "plato") { campana(88, 0.09); campana(91, 0.07, 0.05); soplo(t, 0.05, 0.16, 5200, 2600); }
  if (name === "gira") nota(520 + v * 620, t, 0.04, 0.05, "square");
  if (name === "para") { nota([330, 440, 660][v], t, 0.14, 0.13, "square"); bum(v === 2 ? 0.7 : 0.35, 0, v === 2 ? 130 : 180); if (v === 2) soplo(t, 0.6, 0.16, 7600, 2400); }
  if (name === "gano") up([72, 76, 79, 84], 0.07, 0.3, 0.1);
  if (name === "perfecto") { up([72, 76, 79, 84, 88, 91], 0.06, 0.5, 0.09, 0, "triangle"); for (let i = 0; i < 4; i++) campana(96 + i * 3, 0.06, 0.3 + i * 0.07); }
  if (name === "chueco") up([58, 54, 51], 0.12, 0.3, 0.1, 0, "sawtooth");
  if (name === "campana") { campana(84, 0.14); campana(84, 0.12, 0.17); }
  if (name === "titulo") { bum(0.5); up([60, 64, 67, 72, 76, 79], 0.055, 0.7, 0.07, 0, "triangle"); campana(96, 0.1, 0.38); campana(100, 0.08, 0.5); }
  if (name === "ficha") { bum(0.45); up([67, 72, 76], 0.05, 0.36, 0.08, 0.03); soplo(t, 0.16, 0.16, 900, 4200); }
  if (name === "hola") up([72, 76, 79, 84, 88], 0.055, 0.5, 0.06, 0, "triangle");
  if (name === "splash") { soplo(t, 0.9, 0.42, 1900, 300); soplo(t + 0.1, 0.7, 0.2, 5200, 1100); bum(0.5, 0, 80); }
  if (name === "muu") { nota(150, t, 0.9, 0.13, "sawtooth", undefined, 112); nota(226, t + 0.03, 0.85, 0.07, "sawtooth", undefined, 168); }
  if (name === "salta") { nota(260, t, 0.3, 0.12, "square", undefined, 940); soplo(t, 0.45, 0.26, 700, 4600); }
  if (name === "patada") { bum(1, 0, 130); bum(0.6, 0.06, 74); for (const e of [0, 0.008, 0.018]) soplo(t + e, 0.06, 0.6, 6400, 1500); soplo(t + 0.05, 0.9, 0.34, 1400, 180); }
  if (name === "vuela") { nota(1500, t, 1.0, 0.09, "sine", undefined, 420); soplo(t, 1.0, 0.16, 3600, 500); }
  if (name === "brilla") up([91, 98, 103], 0.05, 0.6, 0.07, 0, "sine");
  if (name === "cae") { nota(180, t, 0.18, 0.34, "sine", undefined, 55); soplo(t, 0.14, 0.2, 900, 200); }
  if (name === "ronda") { campana(84, 0.13); up([72, 79], 0.12, 0.34, 0.08, 0.02); }
  if (name === "empate") { bum(0.8, 0, 90); up([60, 61, 60, 61, 60, 66], 0.1, 0.24, 0.08, 0, "sawtooth"); }
  if (name === "ya") { up([84, 91], 0.06, 0.3, 0.1); bum(0.4); }
  if (name === "tic") nota(v ? 1300 : 980, t, 0.05, 0.09, "square");
  if (name === "lava") { up([64, 60, 57], 0.14, 0.34, 0.09, 0, "triangle"); for (let i = 0; i < 6; i++) nota(500 + (i % 3) * 210, t + 0.5 + i * 0.13, 0.09, 0.05, "sine", undefined, 1100 + (i % 2) * 300); }
  if (name === "cuete") { nota(500, t, 0.35, 0.05, "sine", undefined, 1700); nota(110, t + 0.36, 0.4, 0.26, "sine", undefined, 40); soplo(t + 0.36, 0.7, 0.2, 5200, 700); }
  if (name === "entra") up([76, 81], 0.08, 0.3, 0.1);
  if (name === "gana") { up([72, 76, 79, 84, 0, 81, 84, 88, 0, 86, 84, 88, 91, 96], 0.11, 0.5, 0.1); for (const d of [0, 0.44, 0.88, 1.1, 1.43]) bombo(t + d, 0.6); campana(96, 0.1, 1.45); }
}
