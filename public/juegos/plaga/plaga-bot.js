// Quien juega solo en la prueba y en las simulaciones. Solo ve lo mismo que una persona.
import * as R from "./plaga-reglas.js";
import { caminantes } from "../motor/computadora.js";
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** `listo` 0–1: qué tan rápido reacciona y qué tan bien juega. Regresa `piensa(vista, hora)` → { d, g } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random) {
  let sig = 0, antes = -2, vuelta = azar() < 0.5 ? 1 : -1, cambia = 0, tras = -1, suelta = 0;
  /** Rodea el hielo y no se pega a la orilla. */
  function libre(s, t, me, dx, dz) {
    const r = R.radio(s, t); let l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    for (const h of s.hielos) { const ax = h.x - me.x, az = h.z - me.z, d = Math.hypot(ax, az), va = (ax * dx + az * dz) / (d || 1); if (d < h.r + 1.3 && va > 0.35) { const lado = ax * dz - az * dx > 0 ? 1 : -1; dx += (-az / d) * -lado * 1.3; dz += (ax / d) * -lado * 1.3; } }
    const l2 = Math.hypot(me.x, me.z); if (l2 > r - 1.4) { const ux = me.x / l2, uz = me.z / l2, va = dx * ux + dz * uz; if (va > 0) { dx -= ux * va * 1.15; dz -= uz * va * 1.15; if (Math.hypot(dx, dz) < 0.35) { dx = -uz * vuelta; dz = ux * vuelta; } } }
    return R.rumbo(dx, dz);
  }
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.vivo(p) || t < s.wait + 150 || t < sig || R.tirado(p, t) || R.cayendo(p, t)) return null; const me = R.donde(s, p, t); let dx = 0, dz = 0, g = 0; sig = t + 70 + azar() * (230 - listo * 150); if (t > cambia) { cambia = t + 2500 + azar() * 3000; vuelta = azar() < 0.5 ? 1 : -1; }
    const otros = s.players.flatMap((q, i) => (i !== seat && R.vivo(q) ? [{ i, q, o: R.donde(s, q, t) }] : [])).map((e) => ({ ...e, l: lejos(e.o, me) })), med = s.med && { x: s.med.x, z: s.med.z, l: lejos(s.med, me) };
    if (!p.malo) {
      const malos = otros.filter((e) => e.q.malo), cerca = malos.sort((a, b) => a.l - b.l)[0];
      for (const e of malos) { const k = 1 / Math.max(0.35, e.l - 0.5) ** 2; dx += ((me.x - e.o.x) / e.l) * k; dz += ((me.z - e.o.z) / e.l) * k; } const r = R.radio(s, t), l2 = Math.hypot(me.x, me.z); if (l2 > r * 0.55) { const k = 0.09 * (l2 / r) ** 2; dx -= (me.x / l2) * k; dz -= (me.z / l2) * k; }
      if (med && !p.esc && med.l < 6 && (!cerca || cerca.l > 2.4)) { dx += ((s.med.x - me.x) / med.l) * 0.5; dz += ((s.med.z - me.z) / med.l) * 0.5; } if (cerca && cerca.l > 5.5 && !med) { if (azar() < 0.5) return null; dx = -me.z * vuelta + (azar() - 0.5) * 4; dz = me.x * vuelta + (azar() - 0.5) * 4; }
      if (R.puede(p, t)) { const who = R.alcance(s, seat, t); if (who >= 0) { const q = s.players[who], o = R.donde(s, q, t), ax = o.x - me.x, az = o.z - me.z; if (q.malo ? azar() < 0.2 + listo * 0.4 : malos.some((e) => { const bx = e.o.x - me.x, bz = e.o.z - me.z; return e.l < 6 && (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) || 1) > 0.35; }) && azar() < 0.12 + listo * 0.3) g = 1; } }
    } else {
      const presas = otros.filter((e) => !e.q.malo); if (!presas.length) return null; let mejor = presas.find((e) => e.i === tras && t < suelta); if (!mejor) { mejor = presas.map((e) => ({ ...e, k: e.l + (R.tirado(e.q, t) ? -2.5 : 0) + (e.q.esc ? 2 : 0) + azar() * 1.5 })).sort((a, b) => a.k - b.k)[0]; tras = mejor.i; suelta = t + 900 + azar() * 1200; }
      const lead = Math.min(0.5, mejor.l / 9) * listo, v = mejor.q.k ? { x: 0, z: 0 } : { x: mejor.q.vx, z: mejor.q.vz }; dx = mejor.o.x + v.x * lead - me.x; dz = mejor.o.z + v.z * lead - me.z; if (med && med.l < 3 && med.l < mejor.l) { dx = s.med.x - me.x; dz = s.med.z - me.z; }
      const salto = R.NIVEL[s.level].salto; if (R.puede(p, t) && t > s.at + R.VENTAJA) { const tt = 0.33, fx = mejor.o.x + v.x * tt - me.x, fz = mejor.o.z + v.z * tt - me.z, l = Math.hypot(fx, fz), h = R.hacia(R.rumbo(fx, fz)); if (l < salto * (0.55 + listo * 0.4) && !s.hielos.some((q) => { const u = Math.max(0, Math.min(l, (q.x - me.x) * h.x + (q.z - me.z) * h.z)); return Math.hypot(me.x + h.x * u - q.x, me.z + h.z * u - q.z) < q.r + 0.2; }) && azar() < 0.15 + listo * 0.45) { antes = R.rumbo(fx, fz); return { d: antes, g: 1 }; } }
    }
    const d = Math.abs(dx) + Math.abs(dz) < 0.004 ? -1 : libre(s, t, me, dx, dz); if (!g && d === p.d && d === antes) return null; antes = d; return g ? { d: d < 0 ? p.d : R.rumbo(...(() => { const w = R.alcance(s, seat, t), o = R.donde(s, s.players[w], t); return [o.x - me.x, o.z - me.z]; })()), g: 1 } : { d };
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.65, 0.5, 0.4, 0.55, 0.45, 0.6, 0.5][i]));
