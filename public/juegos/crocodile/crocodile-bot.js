// Quien juega solo en la prueba y en las simulaciones. Solo ve lo mismo que una persona.
import * as R from "./crocodile-reglas.js";
import { caminantes } from "../motor/computadora.js";
/** `listo` 0–1: qué tan rápido reacciona y qué tan bien juega. Regresa `piensa(vista, hora)` → { d, g, v } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random) {
  let sig = 0, visto = -1, sale = 0, meta = { x: 0, z: 0 }, antes = -2, paseo = 0, ganas = 0, presa = -1, dicho = 0, doble = false, salva = false;
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.vivo(p) || t < s.wait + 150) return null;
    const v = R.bajo(s, seat, t); if (v >= 0 && dicho !== p.j.a) { dicho = p.j.a; presa = -1; doble = azar() < 0.2 + listo * 0.5; return { d: p.d, v }; } // le cayó en la cabeza
    if (t < sig || R.tirado(p, t)) return null; const me = R.donde(s, p, t), c = s.turno, corre = c && t >= c.de && t < c.sube, aire = R.vuela(p, t); sig = t + 60 + azar() * 90;
    if (corre) {
      const k = c.k; if (visto !== c.de) { visto = c.de; salva = azar() < 0.25 + listo * 0.65; sale = c.de + 400 + (1 - listo) * 560 + azar() * 380 + (azar() < 0.09 ? 650 : 0) + (c.tapa ? 260 : 0); const o = R.PIEDRAS[c.tapa && azar() > 0.55 + listo * 0.4 ? 1 + Math.floor(azar() * 6) : c.i]; meta = { x: o.x + (azar() - 0.5) * 2 * k, z: o.z + (azar() - 0.5) * 2 * k }; ganas = azar(); presa = -1; }
      if (c.tapa && t > c.cae + 150) { const o = R.PIEDRAS[c.i]; meta = { x: o.x, z: o.z }; } if (t < sale && !aire) return null;
    } else if (t > paseo) { paseo = t + 500 + azar() * 900; const a = azar() * 6.28, l = azar() < listo ? 0.6 + azar() * 0.7 : 1 + azar() * 4; meta = { x: Math.cos(a) * l, z: Math.sin(a) * l }; if (azar() < 0.25) meta = { ...me }; }
    const libre = (q, i) => i !== seat && R.vivo(q) && !R.tirado(q, t) && t >= q.inm, a = R.puede(p, t), va = (o) => (Math.hypot(o.x - me.x, o.z - me.z) < 0.22 ? -1 : R.rumbo(o.x - me.x, o.z - me.z)), falta = corre ? Math.max(0, Math.hypot(R.PIEDRAS[c.i].x - me.x, R.PIEDRAS[c.i].z - me.z) - R.APO * c.k) / R.VEL * 1000 : 0, sirve = !corre || R.salvo(s, me.x, me.z, t) || c.hondo - t - falta > 900; // le sobra tiempo: primero estorba
    if (aire && presa >= 0 && libre(s.players[presa], presa)) { // va por su cabeza: lo sigue y, si ya está arriba, sentón
      const o = R.donde(s, s.players[presa], t); if (a === "senton" && doble && Math.hypot(o.x - me.x, o.z - me.z) < 0.5 + listo * 0.4) { presa = -1; return { d: (antes = p.d), g: 1 }; } const d = va(o); if (d === p.d) return null; antes = d; return { d };
    }
    if (a === "brinca") {
      if (salva && corre && R.fase(s, t) === 1 && !R.salvo(s, me.x, me.z, t) && c.hondo - t < 190) { salva = false; return { d: (antes = va(R.PIEDRAS[c.i])), g: 1 }; } // el brinco de último momento
      if (sirve && azar() < (!corre ? 0.07 : R.salvo(s, me.x, me.z, t) ? 0.03 : 0.12 + listo * 0.25) * (0.4 + ganas)) { let best = 2.5, who = -1; s.players.forEach((q, i) => { if (!libre(q, i)) return; const o = R.donde(s, q, t), l = Math.hypot(o.x - me.x, o.z - me.z); if (l < best && (!corre || R.salvo(s, me.x, me.z, t) === R.salvo(s, o.x, o.z, t))) { best = l; who = i; } }); if (who >= 0) { presa = who; doble = azar() < 0.25 + listo * 0.5; return { d: (antes = va(R.donde(s, s.players[who], t))), g: 1 }; } }
    }
    const d = va(meta); if (d === p.d && d === antes) return null; antes = d; return { d };
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.65, 0.5, 0.4, 0.55, 0.45, 0.6, 0.5][i]));
