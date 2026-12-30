// «Boxeo pirata»: trompetas de feria para la entrada; en la pelea, batería y bajo que se aprietan cuando a alguien ya le queda poca vida. Los guantes son lo que más
// se oye: cada golpe suena distinto (seco el primero, más gordo el segundo, el gancho y el contragolpe truenan). Todo hecho con código.
import { crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Tonada propia, en re menor: la fanfarria del ring
const TUNE = [62, 0, 62, 62, 65, 0, 69, 0, 67, 65, 64, 65, 62, 0, 57, 0, 62, 0, 62, 62, 65, 0, 69, 0, 74, 72, 70, 69, 67, 0, 69, 0], BAJO = [38, 38, 41, 45, 43, 43, 36, 40];
// En la pelea: un riff corto que no estorba para oír venir el golpe
const RIFF = [50, 0, 0, 50, 53, 0, 50, 0, 48, 0, 0, 48, 45, 0, 48, 0, 50, 0, 0, 50, 53, 0, 57, 0, 55, 0, 53, 0, 48, 0, 49, 0];
let beat = 0, modo = "feria", prisa = 0;
/** «feria» = la entrada · «pelea» = batería y bajo (`apura` 0–1) · «nada» = el puro mar. */
export const musica = (m) => { if (m !== modo) { modo = m; beat = 0; } };
export const apura = (k) => { prisa = k; };
const bombo = (at, vol, out) => { nota(128, at, 0.17, vol, "sine", out, 40); soplo(at, 0.03, vol * 0.3, 1800, 500, out); }, tarola = (at, vol, out) => { soplo(at, 0.12, vol, 3600, 1400, out); nota(210, at, 0.08, vol * 0.5, "triangle", out, 140); }, trompeta = (f, at, len, vol, out) => { nota(f, at, len, vol, "sawtooth", out); nota(f * 1.004, at, len, vol * 0.5, "square", out); };
s.melodia((at) => {
  const m = s.musica, i = beat++; if (modo === "nada") { if (i % 6 === 0) soplo(at, 1.4, 0.05, 300, 700, m); return 0.2; }
  if (modo === "pelea") {
    const paso = 0.132 - prisa * 0.026, q = i % 32, b = q % 8; if (b === 0 || b === 3) bombo(at, 0.5, m); if (b === 4) tarola(at, 0.24, m); if (prisa > 0.45 && b === 7) tarola(at, 0.1, m); if (q % 2 === 0) soplo(at, 0.03, 0.06, 8600, 6400, m);
    const n = RIFF[q]; if (n) { nota(hz(n - 12), at, paso * 1.6, 0.2, "triangle", m); nota(hz(n), at, paso * 1.1, 0.045, "sawtooth", m); if (prisa > 0.5) nota(hz(n + 12), at, paso, 0.022, "square", m); } return paso;
  }
  const q = i % 32, paso = 0.15, n = TUNE[q]; if (n) trompeta(hz(n), at, 0.2, 0.055, m); if (q % 4 === 0) nota(hz(BAJO[q >> 2]), at, 0.34, 0.22, "triangle", m); if (q % 8 === 0) bombo(at, 0.42, m); if (q % 8 === 4) tarola(at, 0.16, m); if (q % 2) soplo(at, 0.025, 0.045, 8600, 6400, m); return paso;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (list, gap, len, vol, d = 0, type = "square") => list.forEach((n, i) => n && nota(hz(n), t + d + i * gap, len, vol, type));
  const bum = (vol = 0.6, d = 0, f = 118) => { nota(f, t + d, 0.5, vol, "sine", undefined, 30); soplo(t + d, 0.34, vol * 0.6, 1600, 130); };
  /** El guante contra la cara: el chasquido del cuero y el cuerpo. */
  const cuero = (vol, f = 210, d = 0) => { soplo(t + d, 0.035, vol, 5200, 1500); soplo(t + d + 0.012, 0.13, vol * 0.8, 1700, 320); nota(f, t + d, 0.15, vol * 0.95, "triangle", undefined, 62); };
  const campana = (d = 0, vol = 0.16) => { for (const [f, k] of [[1180, 1], [1770, 0.5], [2960, 0.3], [4130, 0.16]]) nota(f, t + d, 1.0, vol * k, "sine"); soplo(t + d, 0.02, vol, 7000, 4000); }, gente = (vol, len = 0.9, de = 500, a = 1300) => soplo(t, len, vol, de, a);
  if (name === "carga") { nota(180, t, 0.16, 0.13, "sawtooth", undefined, 420); nota(1900, t, 0.09, 0.05, "sine", undefined, 2500); }
  if (name === "cargote") { nota(110, t, 0.34, 0.17, "sawtooth", undefined, 440); up([76, 81, 88], 0.05, 0.14, 0.05, 0, "square"); }
  if (name === "sale") soplo(t, 0.11, 0.26, 900, 4200);
  if (name === "g1") cuero(0.6, 250); if (name === "g2") { cuero(0.7, 200); }
  if (name === "g3") { cuero(0.95, 170); bum(0.85, 0, 110); up([86, 81, 74], 0.03, 0.2, 0.06, 0.02); gente(0.2); }
  if (name === "g4") { cuero(1, 190); bum(1, 0, 130); up([81, 88, 93], 0.035, 0.3, 0.08, 0.02); gente(0.24); }
  if (name === "esquivo") { soplo(t, 0.16, 0.3, 700, 3400); }
  if (name === "zafa") { soplo(t, 0.2, 0.34, 4600, 700); up([83, 90], 0.05, 0.22, 0.08, 0, "sine"); }
  if (name === "lista") up([88, 93, 100], 0.035, 0.26, 0.07, 0, "triangle");
  if (name === "choque") { cuero(0.6, 320); nota(740, t, 0.2, 0.12, "square", undefined, 220); }
  if (name === "cansado") { nota(420, t, 0.55, 0.12, "sawtooth", undefined, 130); soplo(t + 0.1, 0.4, 0.14, 900, 300); }
  if (name === "abuu") { nota(210, t, 0.9, 0.09, "sawtooth", undefined, 150); nota(158, t, 0.9, 0.09, "sawtooth", undefined, 112); soplo(t, 0.9, 0.16, 420, 260); }
  if (name === "tomate") { soplo(t, 0.12, 0.6, 1500, 260); nota(260, t, 0.12, 0.3, "sine", undefined, 80); soplo(t + 0.08, 0.2, 0.18, 600, 200); }
  if (name === "nocaut") { cuero(1, 150); bum(1, 0, 150); bum(0.6, 0.1, 70); soplo(t + 0.08, 1.1, 0.26, 900, 90); gente(0.3, 1.6, 400, 1700); }
  if (name === "cae") { nota(150, t, 0.2, 0.42, "sine", undefined, 48); soplo(t, 0.16, 0.24, 900, 200); }
  if (name === "honk") { for (const d of [0, 0.2]) { nota(233, t + d, 0.17, 0.26, "sawtooth", undefined, 208); nota(311, t + d, 0.17, 0.16, "square", undefined, 277); } bum(0.7); }
  if (name === "vuela") { nota(1900, t, 1, 0.1, "sine", undefined, 420); soplo(t, 0.9, 0.16, 3600, 500); }
  if (name === "estrella") { nota(2637, t, 0.5, 0.16, "sine"); nota(3951, t + 0.06, 0.7, 0.12, "sine"); nota(5274, t + 0.14, 0.9, 0.07, "sine"); }
  if (name === "agua") { soplo(t, 1, 0.5, 700, 2600); soplo(t + 0.25, 1.1, 0.24, 2400, 500); nota(90, t, 0.4, 0.4, "sine", undefined, 40); }
  if (name === "campana") { campana(); } if (name === "campana3") { campana(); campana(0.24); campana(0.48); }
  if (name === "titulo") { bum(0.6); [62, 65, 69, 74].forEach((n, i) => trompeta(hz(n), t + i * 0.07, 0.7, 0.05)); campana(0.36, 0.12); }
  if (name === "ficha") { bum(0.5); up([62, 69, 74], 0.05, 0.4, 0.07, 0.03, "sawtooth"); }
  if (name === "hola") up([69, 74, 78, 81, 86], 0.055, 0.4, 0.06, 0, "triangle");
  if (name === "puf") { soplo(t, 0.3, 0.4, 500, 2600); up([72, 79, 84], 0.05, 0.3, 0.07, 0.05, "triangle"); }
  if (name === "vs") { bum(0.9); campana(0, 0.14); up([38, 45, 50, 53], 0, 1.1, 0.07, 0, "sawtooth"); }
  if (name === "ronda") { [62, 62, 69].forEach((n, i) => trompeta(hz(n), t + i * 0.14, i === 2 ? 0.5 : 0.12, 0.07)); tarola(t, 0.2); tarola(t + 0.14, 0.2); bombo(t + 0.28, 0.6); }
  if (name === "tic") nota(v ? 1300 : 980, t, 0.05, 0.08, "square");
  if (name === "subita") { bum(0.9, 0, 90); up([50, 51, 50, 51, 50, 56], 0.1, 0.24, 0.08, 0, "sawtooth"); }
  if (name === "punto") { up([69, 74, 78, 81, 0, 78, 81], 0.085, 0.34, 0.1); bombo(t, 0.5); bombo(t + 0.34, 0.5); }
  if (name === "pierde") up([69, 67, 65, 62, 57], 0.13, 0.36, 0.1, 0, "triangle");
  if (name === "cuenta") { nota(660, t, 0.12, 0.1, "square"); tarola(t, 0.2); }
  if (name === "cuete") { nota(500, t, 0.35, 0.05, "sine", undefined, 1700); nota(110, t + 0.36, 0.4, 0.26, "sine", undefined, 40); soplo(t + 0.36, 0.7, 0.2, 5200, 700); }
  if (name === "entra") up([74, 81], 0.08, 0.3, 0.1);
  if (name === "gana") { up([69, 74, 78, 81, 0, 78, 81, 86, 0, 83, 81, 86, 90, 93], 0.11, 0.5, 0.1); for (const d of [0, 0.44, 0.88, 1.1, 1.43]) { bombo(t + d, 0.6); tarola(t + d, 0.24); } gente(0.26, 2.4, 500, 1500); }
}
