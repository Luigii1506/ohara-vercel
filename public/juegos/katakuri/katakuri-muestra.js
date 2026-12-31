// La jugada de muestra de la entrada de «La subida de Katakuri»: son las reglas de verdad con dos personas que corren solas. Primero los puños (una espera, la otra no) y luego el final (la masa se traga a quien se queda).
// `SEMILLAS` = las partidas en que sale bien (se buscaron con cloudflare-juegos/prueba-katakuri.mjs --muestra): si cambian las reglas, el mapa o los que juegan solos, volver a buscarlas.
import * as R from "./katakuri-reglas.js";
import * as M from "./katakuri-mapa.js";
import { crearBot } from "./katakuri-bot.js";
export const PARTE = 3100, MFIN = 6400, SEMILLAS = [7, 8];
const azarDe = (n) => () => { n = (n + 0x6d2b79f5) >>> 0; let t = n; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Una de las dos partes, desde cero. */
export function parte(k, n, semilla) {
  const s = R.create(n, semilla, 0, { level: k ? 1 : 2 }); Object.assign(s, { phase: "play", at: 0, ya: 0, wait: 0, until: R.NUNCA, foto: R.NUNCA, hechos: [], movio: true, sale: k ? -113500 : -20000, k, ...(k ? {} : { libreMasa: true }) }); // en los puños la masa no cuenta: lo que se enseña es que el golpe avienta
  s.players.forEach((p, i) => { if (i > 1) return void (p.in = false); const c = k ? 7 : 1, u = k ? [13.2, 7.2][i] : [2.6, 1.2][i], q = k ? [0.2, 0.9][i] : [0.9, -0.5][i], x = M.xDe(c, u), z = M.zDe(c) + q; Object.assign(p, { x, z, y: M.suelo(x, z), d: -1, f: 32, av: M.avance(x, z) }); });
  s.bots = [crearBot(0, 1, azarDe(semilla)), null]; s.qs = [0, 0]; s.otra = 0; return s;
}
/** Avanza la muestra hasta ese milisegundo. */
export function anda(s, hasta) {
  while (s.ya < hasta) {
    const t = s.ya + 1, da = (i, d, g) => { const p = s.players[i]; if (R.juega(s, i) && !s.corte && (d !== p.d || g)) R.forma(s, { i, q: ++s.qs[i], t, d, ...(g ? { g: 1 } : {}) }); };
    if (t >= s.otra) { s.otra = t + 60; const a = R.juega(s, 0) ? s.bots[0](s, t) : null; if (a) da(0, a.d, a.g); da(1, 32); } R.cuenta(s, s.ya + R.PASO);
  } return s;
}
export function crearMuestra() { let s = null, n0 = 0; return { get s() { return s; }, en(m, n) { const k = m < PARTE ? 0 : 1, e = m - (k ? PARTE : 0); if (!s || s.k !== k || e < s.ya - 100 || n0 !== n) { n0 = n; s = parte(k, n, SEMILLAS[k]); } return anda(s, e); }, reinicia() { s = null; } }; }
