// Quien juega solo en la prueba y en las simulaciones. Solo ve lo mismo que una persona.
import * as R from "./libro-reglas.js";
import { caminantes } from "../motor/computadora.js";
const medio = (g, c, h) => { const o = R.centro(c), m = R.EN_MEDIO[R.figura(g.c[h])]; return { x: o.x + m[0], z: o.z + m[1] }; };
/** `listo` 0–1: qué tan rápido lee la página y qué tan seguido se confunde de fila. Regresa `piensa(vista, hora)` → { d } o null (nada nuevo).
 *  Con maldad, también empuja ({ g: 1, v }): casi siempre cuando ya va a caer la página; `malo` 0–1 = qué tan seguido se le antoja. */
export function crearBot(seat, listo = 0.6, azar = Math.random, malo = 0.45) {
  let ganas = 0, sig = 0, visto = "", sale = 0, meta = null, corrige = Infinity, terco = 0;
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.vivo(p) || t < s.wait + 120 || t < sig) return null; sig = t + 50 + azar() * 60;
    const g = s.pags[0]; if (!g) return null; const me = R.donde(s, p, t), voltea = (c) => (c + 3) % 6; if (s.maldad && t >= ganas && R.puede(s, p, t)) { ganas = t + 160; const falta = g.cae - t, j = R.alcance(s, seat, t, -1); let who = j; if (who < 0) who = s.players.findIndex((q, i) => { if (i === seat || !R.vivo(q) || t < q.inm) return false; const a = R.donde(s, q, t); return Math.hypot(a.x - me.x, a.z - me.z) < R.ALCANCE - 0.15; }); if (who >= 0 && azar() < (falta < 650 && falta > 60 ? malo * 0.3 : malo * 0.04)) { const a = R.donde(s, s.players[who], t); ganas = t + 700 + azar() * 900; sig = t + 170; return { d: R.rumbo(a.x - me.x, a.z - me.z), g: 1, v: who }; } } const lejos = (c) => { const o = R.centro(c); return Math.hypot(o.x - me.x, o.z - me.z); };
    const cual = `${s.ronda}.${s.duelo}.${g.n}`; if (visto !== cual) { // cada libro vuelve a contar sus páginas desde 1 · una página nueva: la lee, escoge un hoyo y a veces se le olvida que se voltea
      visto = cual; const T = g.cae - g.de, list = R.hoyos(g).sort((a, b) => lejos(a) - lejos(b)), c = list[azar() < 0.72 ? 0 : Math.floor(azar() * list.length)], mal = azar() < 0.32 - listo * 0.32; sale = g.de + (260 + (1 - listo) * 420 + azar() * 300) * Math.min(1, 0.45 + T / 5000) + (azar() < 0.07 - listo * 0.06 ? 700 : 0);
      const o = medio(g, mal ? voltea(c) : c, c); meta = { x: o.x + (azar() - 0.5) * (1.1 - listo * 0.5), z: o.z + (azar() - 0.5) * (1.1 - listo * 0.5), c }; corrige = mal ? g.cae - T * (0.12 + listo * 0.4) + azar() * 150 : Infinity; terco = azar();
    }
    if (t >= corrige) { corrige = Infinity; const o = medio(g, meta.c, meta.c); meta = { x: o.x, z: o.z, c: meta.c }; } // vio la sombra: se había equivocado de fila
    if (t < sale) return p.d >= 0 && Math.hypot(meta.x - me.x, meta.z - me.z) > 9 ? { d: -1 } : null;
    const h = R.hoyoCerca(g, me.x, me.z), l = Math.hypot(meta.x - me.x, meta.z - me.z), d = l < 0.16 || (h.l === 0 && h.c === meta.c && l < 0.45 && terco < 0.7) ? -1 : R.rumbo(meta.x - me.x, meta.z - me.z); return d === p.d ? null : { d };
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.65, 0.5, 0.4, 0.55, 0.45, 0.6, 0.5][i]));
