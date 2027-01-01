// Las jugadas de muestra de la entrada de «La subida de Katakuri»: son las reglas de verdad con dos personas que corren solas.
//   0 los puños: una espera y pasa; a la otra la tiran al piso de abajo · 1 agarrar: una detiene a la otra y la jala para atrás (sin maldad: el piso que se mueve se lleva a quien se queda parada) · 2 el final: una llega y a la otra la tira la bola que cuelga.
// `SEMILLAS` = las partidas en que sale bien (se buscaron con cloudflare-juegos/prueba-katakuri.mjs --muestra): si cambian las reglas, el mapa o los que juegan solos, volver a buscarlas.
import * as R from "./katakuri-reglas.js";
import * as M from "./katakuri-mapa.js";
import { crearBot } from "./katakuri-bot.js";
/** En qué ms empieza cada una, y cuándo acaba la última. */
export const PARTES = [0, 2800, 5000], MFIN = 7600, SEMILLAS = [545, 1, 16];
export const dura = (k) => (PARTES[k + 1] ?? MFIN) - PARTES[k];
const azarDe = (n) => () => { n = (n + 0x6d2b79f5) >>> 0; let t = n; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const Z = M.ELE.z1;
/** Dónde empiezan las dos en cada parte: [x, z, rumbo]. */
const LUGARES = [[[M.xDe(1, 3.2), M.zDe(1) - 0.8, 0], [M.xDe(1, 4), M.zDe(1) + 0.9, 0]], [[M.xDe(4, 21.4), M.zDe(4) - 0.5, 32], [M.xDe(4, 22.9), M.zDe(4) - 0.2, 32]], [[M.XB - 0.5, Z - 9, 48], [M.XB + 0.7, Z - 3.8, 48]]];
/** Una de las partes, desde cero. */
export function parte(k, n, semilla, maldad = true) {
  const s = R.create(n, semilla, 0, { level: k ? 1 : 2, maldad, vidas: 1 }); Object.assign(s, { phase: "play", at: 0, ya: 0, wait: 0, until: R.NUNCA, foto: R.NUNCA, hechos: [], movio: true, sale: k === 2 ? -160000 : -20000, k, ...(k === 2 ? {} : { libreMasa: true }) }); // solo en el final cuenta la masa
  s.players.forEach((p, i) => { if (i > 1) return void (p.in = false); const [x, z, f] = LUGARES[k][i]; Object.assign(p, { x, z, y: M.suelo(x, z), d: -1, f, av: M.avance(x, z) }); });
  s.bots = [crearBot(0, 1, azarDe(semilla)), null]; s.qs = [0, 0]; s.otra = 0; return s;
}
/** Avanza la muestra hasta ese milisegundo. */
export function anda(s, hasta) {
  while (s.ya < hasta) {
    const t = s.ya + 1, da = (i, d, a) => { const p = s.players[i]; if (R.juega(s, i) && !s.corte && (d !== p.d || a)) R.forma(s, { i, q: ++s.qs[i], t, d, ...(a === "g" ? { g: 1 } : a ? { a: 1, v: 1 - i } : {}) }); };
    if (t >= s.otra) {
      s.otra = t + 60; const A = s.players[0], B = s.players[1];
      if (s.k === 1 && s.maldad) { da(0, 32, t > 420 && A.ag < 0 && !A.mal); da(1, 33); } else { const a = R.juega(s, 0) ? s.bots[0](s, t) : null; if (a && !a.a) da(0, a.d, a.g ? "g" : 0); if (s.k !== 1) da(1, s.k ? 48 : 0); } void B;
    } R.cuenta(s, s.ya + R.PASO);
  } return s;
}
export function crearMuestra() { let s = null, n0 = ""; return { get s() { return s; }, en(m, n, maldad = true) { const k = m < PARTES[1] ? 0 : m < PARTES[2] ? 1 : 2, e = m - PARTES[k], llave = `${n}${maldad}`; if (!s || s.k !== k || e < s.ya - 100 || n0 !== llave) { n0 = llave; s = parte(k, n, SEMILLAS[k], maldad); } return anda(s, e); }, reinicia() { s = null; } }; }
