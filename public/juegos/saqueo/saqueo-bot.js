// Quien juega solo en la prueba y en las simulaciones. Solo ve lo mismo que una persona.
import * as R from "./saqueo-reglas.js";
import { caminantes } from "../motor/computadora.js";
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** `listo` 0–1: qué tan rápido reacciona y qué tan bien escoge. `guardia` = se queda cuidando su barco (para probar que no conviene). `ambicion` = con cuánto encima ya se regresa a dejarlo. Regresa `piensa(vista, hora)` → { d, g } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random, guardia = false, ambicion = 4 + azar() * 7) {
  let sig = 0, plan = null, antes = -2, sigue = 0;
  function escoge(s, t, me) {
    const p = s.players[seat], n = s.players.length, mio = R.barco(n, seat, s.r); const falta = s.until - t, lleva = R.carga(p), lleno = lleva >= ambicion || (lleva && (s.extras || falta < 2500 + (lejos(me, mio) / (R.VEL * R.paso(p))) * 1000)); if (lleno) return { ...mio, casa: true }; let best = null, top = 0; if (lleva) { top = (lleva * 0.3) / (1 + lejos(me, mio) / 4); best = { ...mio, casa: true }; } const di = (x, z, v, mas = {}) => { const k = v * (0.75 + azar() * (0.6 - listo * 0.3)); if (k > top) { top = k; best = { x, z, ...mas }; } };
    if (guardia) { const l = s.players.map((q, i) => (i !== seat && R.vivo(q) ? R.donde(q, t, s.r) : null)).filter((o) => o && lejos(o, mio) < 3).sort((a, b) => lejos(a, mio) - lejos(b, mio))[0]; return l ?? { ...mio, casa: true }; }
    for (const q of s.cosas) { const d = lejos(q, me), espera = Math.max(0, q.at - t - d * 230) / 1000; di(q.x, q.z, (q.k === R.LINTERNA ? 1.6 : R.VALE[q.k]) / (1.2 + d / 4 + espera + (lejos(q, mio) / 4) * (1 + R.FRENA[q.k])), { id: q.id }); }
    s.players.forEach((q, j) => {
      if (j === seat || !R.vivo(q)) return; const o = R.donde(q, t, s.r), b = R.barco(n, j, s.r), arriba = q.pila.at(-1); if (q.trae.length && t > q.inm - 500) di(o.x, o.z, (R.carga(q) * 0.6) / (1 + lejos(o, me) / 2.5), { tras: j });
      const lider = q.score === Math.max(...s.players.map((o) => o.score)); if (arriba && !s.extras && t > q.prot - lejos(b, me) * 230) di(b.x, b.z, (R.VALE[arriba.k] + 0.6) / (2.2 + lejos(b, me) / 4 + (lejos(b, mio) / 4) * 1.2) * (lejos(o, b) < 3.5 ? 0.45 : 1) * (lider ? 1.9 : 1.2), { robo: j });
    }); return best;
  }
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.vivo(p) || t < s.wait + 200 || R.tirado(p, t) || t < sig) return null; const me = R.donde(p, t, s.r);
    if (R.puedePegar(p, t)) { const who = R.alcance(s, seat, t); if (who >= 0) { const q = s.players[who]; if (azar() < (q.trae.length || q.roba?.j === seat ? 0.12 + listo * 0.3 : p.trae.length ? 0.05 + listo * 0.1 : 0.03)) { sig = t + 200; return { d: p.d, g: 1 }; } } }
    if (!plan || t > sigue || (plan.id && !s.cosas.some((q) => q.id === plan.id)) || (plan.casa && !p.trae.length) || (plan.robo !== undefined && !s.players[plan.robo].pila.length)) { plan = escoge(s, t, me); sigue = t + 500 + azar() * 700; } if (!plan) return null;
    if (plan.tras !== undefined) { const o = R.donde(s.players[plan.tras], t, s.r); plan.x = o.x; plan.z = o.z; } let dx = plan.x - me.x, dz = plan.z - me.z; for (const b of s.rayos) if (lejos(b, me) < R.RAYO + 0.4 && azar() < listo) { dx += (me.x - b.x) * 3; dz += (me.z - b.z) * 3; }
    const l = Math.hypot(dx, dz), d = l < (plan.robo !== undefined ? 0.8 : 0.3) ? -1 : R.rumbo(dx, dz); sig = t + 70 + azar() * (240 - listo * 170); if (d === p.d && d === antes) return null; antes = d; return { d };
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.65, 0.5, 0.4][i]));
