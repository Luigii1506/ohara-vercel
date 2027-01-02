// «La batalla de Marineford»: la canción que escogió el dueño (musica.mp3, 2027-01-02), que se apura cuando a alguien le queda una vida; los efectos, con código.
import { crearCancion, crearSonido } from "../motor/sonido.js";
const s = crearSonido(), { hz, nota, soplo } = s;
export const abrir = s.abrir, callar = s.callar, volumen = s.volumen;
// Mientras baja la canción, o si no se pudo: tonada propia, una marcha en re menor (8 corcheas por compás, 16 compases)
const CANTO = [
  [74, 0, 74, 74, 77, 0, 74, 0], [81, 0, 79, 77, 76, 0, 72, 0], [74, 0, 74, 74, 77, 0, 81, 0], [84, 0, 82, 81, 79, 0, 76, 0],
  [82, 0, 82, 81, 79, 0, 77, 0], [81, 0, 79, 77, 74, 0, 0, 0], [76, 0, 77, 79, 76, 0, 73, 0], [74, 0, 0, 69, 74, 0, 0, 0],
  [86, 0, 84, 82, 81, 0, 77, 0], [84, 0, 82, 81, 79, 0, 76, 0], [82, 0, 81, 79, 77, 0, 74, 0], [81, 0, 79, 77, 76, 0, 73, 0],
  [74, 77, 81, 0, 86, 0, 81, 0], [82, 81, 79, 0, 84, 0, 79, 0], [81, 79, 77, 76, 77, 79, 81, 85], [86, 0, 81, 0, 86, 0, 0, 0],
];
const BAJO = [38, 36, 38, 36, 34, 38, 33, 38, 38, 36, 34, 33, 38, 36, 33, 38], ACORDE = { 38: [62, 65, 69], 36: [60, 64, 67], 34: [58, 62, 65], 33: [57, 61, 64] };
const cancion = crearCancion("musica.mp3", { de: 42.01, fin: 95.664 });
let beat = 0, modo = "calma", primera = 0;
/** "calma" (esperando, escogiendo, podio) | "juego" | "casi" (a alguien le queda una vida) | "nada". */
export const ponte = (m) => (modo = m);
s.melodia((at) => {
  // Pelea = empieza desde el principio. Los primeros segundos se espera a que baje, para no cambiar de tonada a media entrada.
  primera ||= at; if (cancion(at, s.musica, { on: modo !== "nada", fuerza: modo === "calma" ? 0.7 : 1, vel: modo === "casi" ? 1.06 : 1, desde: modo === "calma" ? 0 : 1 }) || at - primera < 5) return 0.25;
  if (modo === "nada") return 0.1; const m = s.musica, i = beat++, c = Math.floor(i / 8) % 16, p = i % 8, calma = modo === "calma", casi = modo === "casi", d = casi ? 0.158 : calma ? 0.23 : 0.182, b = BAJO[c], n = CANTO[c][p];
  if (!calma || p % 4 === 0) { const f = hz(b + (p % 4 === 3 ? 12 : 0)); nota(f, at, d * 0.95, 0.15, "sawtooth", m); nota(f, at, d * 1.1, 0.24, "triangle", m); }
  if (p === 0 || p === 3 || p === 6) ACORDE[b].forEach((x) => { nota(hz(x), at, d * (calma ? 2.6 : 1.3), 0.03, "sawtooth", m); nota(hz(x + 12), at, d, 0.012, "square", m); });
  if (n && !(calma && c % 2)) { const f = hz(n); nota(f, at, d * 1.5, 0.05, "sawtooth", m); nota(f * 1.005, at, d * 1.5, 0.036, "square", m); if (c > 7 && !calma) nota(f / 2, at, d * 1.4, 0.04, "sawtooth", m); }
  if (p % 4 === 0) { nota(105, at, 0.16, calma ? 0.22 : 0.42, "sine", m, 40); soplo(at, 0.05, 0.06, 900, 200, m); } if (!calma) { if (p % 4 === 2) { soplo(at, 0.11, 0.17, 2400, 1000, m); nota(190, at, 0.09, 0.14, "triangle", m, 110); } if (p % 2 || casi) soplo(at, 0.025, 0.045, 9000, 7500, m); if (c % 4 === 3 && p > 4) { soplo(at, 0.07, 0.1 + p * 0.01, 1900, 900, m); nota(150 - p * 8, at, 0.1, 0.24, "sine", m, 60); } if (c % 8 === 0 && p === 0) soplo(at, 0.9, 0.11, 7500, 4200, m); }
  return d;
});
export function efecto(name, v = 1) {
  if (!s.listo) return; const t = s.hora, up = (l, gap, len, vol, type = "triangle") => l.forEach((n, i) => n && nota(hz(n), t + i * gap, len, vol * v, type));
  if (name === "aire") soplo(t, 0.13, 0.12 * v, 700, 2200);
  if (name === "pega") { const k = Math.min(1, v / 14); soplo(t, 0.1 + k * 0.16, 0.5 + k * 0.4, 1900 - k * 900, 160); nota(190 - k * 80, t, 0.14 + k * 0.2, 0.5 + k * 0.4, "triangle", undefined, 45); if (k > 0.55) nota(70, t, 0.45, 0.8, "sine", undefined, 30); }
  if (name === "brinca") nota(300, t, 0.12, 0.13 * v, "sine", undefined, 620); if (name === "orilla") nota(520, t, 0.07, 0.15 * v, "square"); if (name === "agarra") nota(260, t, 0.1, 0.2 * v, "square", undefined, 160);
  if (name === "escudo") nota(900, t, 0.12, 0.16 * v, "triangle", undefined, 500); if (name === "perfecto") [1200, 1800].forEach((f, i) => nota(f, t + i * 0.05, 0.3, 0.2 * v, "sine"));
  if (name === "rompe") { soplo(t, 0.5, 0.6, 3000, 300); nota(700, t, 0.5, 0.25, "square", undefined, 90); } if (name === "fuera") { soplo(t, 0.7, 0.9, 260, 2600); nota(60, t, 0.7, 0.9, "sine", undefined, 28); } if (name === "agua") { soplo(t, 0.8, 0.6, 500, 2200); soplo(t + 0.12, 0.7, 0.35, 2600, 500); }
  if (name === "filo") { soplo(t, 0.16, 0.4, 5200, 1500); nota(1900, t, 0.2, 0.1 + Math.min(16, v) * 0.006, "triangle", undefined, 900); } if (name === "fuego") soplo(t, 0.22 * v, 0.34 * v, 300, 1500); if (name === "arena") soplo(t, 0.34 * v, 0.26 * v, 3200, 900);
  if (name === "luz") { nota(1500, t, 0.16, 0.16 * v, "sawtooth", undefined, 420); nota(2600, t, 0.2, 0.12 * v, "sine", undefined, 1300); soplo(t, 0.12, 0.16 * v, 7000, 2600); } if (name === "beso") { nota(620, t, 0.1, 0.2 * v, "sine", undefined, 1240); nota(1240, t + 0.07, 0.2, 0.12 * v, "sine", undefined, 1560); }
  if (name === "bomba") { soplo(t, 0.55, 0.9, 900, 70); nota(95, t, 0.5, 0.9, "triangle", undefined, 28); } if (name === "sismo") { soplo(t, 0.7, 0.55 * v, 420, 60); nota(62, t, 0.8, 0.85 * v, "sine", undefined, 26); [2100, 2900, 1700].forEach((f, i) => nota(f, t + i * 0.03, 0.07, 0.09 * v, "square", undefined, f * 0.5)); } if (name === "piedra") { soplo(t, 0.22, 0.4, 900, 300); [420, 360, 300].forEach((f, i) => nota(f, t + i * 0.045, 0.08, 0.2, "square", undefined, f * 0.7)); }
  if (name === "final") { soplo(t, 0.9, 1, 1800, 60); nota(110, t, 0.9, 1, "triangle", undefined, 30); nota(52, t, 1.2, 1, "sine", undefined, 26); }
  if (name === "regresa") { soplo(t, 0.5, 0.2, 400, 1800); up([62, 69, 74], 0.08, 0.3, 0.1, "sine"); } if (name === "subita") { nota(73, t, 1.2, 0.5, "sine", undefined, 40); up([62, 0, 62, 0, 68], 0.13, 0.4, 0.16, "sawtooth"); }
  if (name === "campana") { for (const [f, l, k] of [[220, 1.8, 0.2], [331, 1.4, 0.12], [587, 1, 0.07]]) nota(f, t, l, k * v, "triangle"); soplo(t, 0.05, 0.2, 3000, 1200); } if (name === "trueno") { soplo(t, 1.3, 0.5 * v, 300, 60); nota(48, t, 1.3, 0.6 * v, "sine", undefined, 26); }
  if (name === "entra") up([69, 74], 0.07, 0.2, 0.12); if (name === "escoge") up([74, 81], 0.05, 0.14, 0.14, "square"); if (name === "cuenta") nota(hz(69), t, 0.16, 0.2, "square"); if (name === "ya") up([69, 74, 81], 0.06, 0.34, 0.16, "square");
  if (name === "gana") { up([62, 69, 74, 77, 0, 74, 77, 81, 86, 89], 0.11, 0.7, 0.16); up([38, 0, 45, 0, 50, 0, 45, 0, 50], 0.11, 0.5, 0.12, "sawtooth"); soplo(t + 0.9, 1.2, 0.2, 7000, 3500); }
}
