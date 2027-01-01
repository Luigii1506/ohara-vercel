// Las computadoras de «Póker en el Gran Tesoro»: juegan con lo mismo que ve una persona (sus dos cartas, la mesa y las apuestas), nunca con las de los demás. Cada una con su forma de ser.
import { evalua } from "./poker-manos.js";
import { bote, debe, juega, subir } from "./poker-reglas.js";
/** De 0 a 1, qué tan buenas son dos cartas antes de ver la mesa. */
function inicio([a, b]) { const x = Math.max(a >> 2, b >> 2), y = Math.min(a >> 2, b >> 2), junto = x - y, mismo = (a & 3) === (b & 3); return x === y ? 0.5 + x * 0.04 : Math.min(0.94, 0.16 + x * 0.028 + y * 0.018 + (mismo ? 0.06 : 0) + (junto === 1 ? 0.05 : junto === 2 ? 0.025 : junto > 4 ? -0.04 : 0)); }
/** Con la mesa: contra manos al azar, cuántas veces gana. */
function fuerza(mias, mesa, rivales) {
  const quedan = []; for (let c = 0; c < 52; c++) if (!mias.includes(c) && !mesa.includes(c)) quedan.push(c); let gana = 0; const N = 70;
  for (let k = 0; k < N; k++) { const pide = 5 - mesa.length + rivales * 2; for (let i = 0; i < pide; i++) { const j = i + Math.floor(Math.random() * (quedan.length - i)); [quedan[i], quedan[j]] = [quedan[j], quedan[i]]; } const t = [...mesa, ...quedan.slice(0, 5 - mesa.length)], mia = evalua([...mias, ...t]); let bien = 1; for (let r = 0; r < rivales && bien; r++) { const o = 5 - mesa.length + r * 2, v = evalua([quedan[o], quedan[o + 1], ...t]); if (v > mia) bien = 0; else if (v === mia) bien = 0.5; } gana += bien; } return gana / N;
}
export function crearBots(lugares) {
  const ellas = new Map(lugares.map((i, k) => [i, { k: -1, a: 0, d: null, suelta: 0.35 + ((k * 37) % 50) / 100, farol: 0.05 + ((k * 23) % 12) / 100 }]));
  return (s, t, juegaCon) => {
    if (s.phase !== "play" || s.paso !== "turno" || t < s.wait) return; const i = s.turno, yo = ellas.get(i); if (!yo) return;
    if (yo.k !== s.tn) {
      const p = s.players[i], pago = debe(s, i), total = bote(s), rivales = s.players.filter((q, j) => j !== i && juega(q)).length, f = s.mesa.length ? fuerza(p.c, s.mesa, Math.min(3, rivales)) : Math.max(0, inicio(p.c) - (rivales - 1) * 0.02), r = subir(s, i), precio = pago / (total + pago || 1), farol = Math.random() < yo.farol && rivales < 3, bb = s.sube;
      let d = { j: "c" }; const quiere = f > 0.72 || (f > 0.58 && Math.random() < 0.45) || farol;
      if (r && quiere && (p.u === null || f > 0.8 || Math.random() < 0.3)) { const con = f > 0.9 && Math.random() < 0.4 ? r[1] : s.tope + Math.max(s.sube, Math.round((total + pago) * (0.4 + Math.random() * 0.45))); d = { j: "r", n: Math.min(r[1], Math.max(r[0], con)) }; if (d.n > r[1] * 0.7) d.n = r[1]; }
      else if (pago && f < precio + 0.1 - yo.suelta * 0.12 && !(pago <= bb && f > 0.3 && !s.mesa.length)) d = { j: "f" };
      Object.assign(yo, { k: s.tn, a: t + (d.j === "f" ? 900 : 1200) + Math.random() * 1900, d: { k: s.tn, ...d } });
    }
    if (t >= yo.a) { if (!juegaCon(i, yo.d)) juegaCon(i, { k: s.tn, j: "c" }); yo.a = t + 400; }
  };
}
