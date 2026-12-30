// Quien juega solo en la prueba, en la sala privada y en las simulaciones. Solo ve lo mismo que una persona.
import * as R from "./bandera-reglas.js";
import { caminantes } from "../motor/computadora.js";
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), TAU = Math.PI * 2;
/** `listo` 0–1: qué tan rápido reacciona y qué tan bien juega · `malo` 0–1: qué tanto prefiere pegarle a la gente que ir por la bandera. Regresa `piensa(vista, hora)` → { d, g, v } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random, malo = 0.12) {
  let sig = 0, antes = -2, vuelta = azar() < 0.5 ? 1 : -1, cambia = 0, tras = -1, harto = 0, vi = -1, desdeCuando = 0;
  /** Rodea las columnas y no se para en lo que se va a hundir. */
  function libre(s, t, me, dx, dz) {
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    for (const h of s.postes) { const ax = h.x - me.x, az = h.z - me.z, d = Math.hypot(ax, az), va = (ax * dx + az * dz) / (d || 1); if (d < h.r + 1.2 && va > 0.4) { const lado = ax * dz - az * dx > 0 ? 1 : -1; dx += (-az / d) * -lado * 1.2; dz += (ax / d) * -lado * 1.2; } }
    const q = Math.hypot(me.x, me.z), roto = (x, z) => Math.hypot(x, z) > s.r * R.PIEDRA - 0.2 && s.placas.some((b) => b.n === R.placaDe(x, z) && t < b.v && t > b.a + (1 - listo) * 700); if (roto(me.x, me.z) || roto(me.x + dx * 1.1, me.z + dz * 1.1)) { dx -= (me.x / (q || 1)) * 1.6; dz -= (me.z / (q || 1)) * 1.6; }
    return R.rumbo(dx, dz);
  }
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.vivo(p) || t < s.wait + 150 || t < sig || R.tirado(p, t)) return null; const me = R.donde(s, p, t), b = R.ondea(s, t), con = R.lleva(s, seat); sig = t + 70 + azar() * (240 - listo * 150); if (t > cambia) { cambia = t + 1600 + azar() * 2600; vuelta = azar() < 0.5 ? 1 : -1; }
    if (vi !== s.ban.m) { vi = s.ban.m; desdeCuando = t + (1 - listo) * 380 * azar(); } if (t < desdeCuando && !con) return null; // tarda en darse cuenta de que cambió de manos
    const otros = s.players.flatMap((q, i) => (i !== seat && R.vivo(q) ? [{ i, q, o: R.donde(s, q, t) }] : [])).map((e) => ({ ...e, l: lejos(e.o, me) })), puede = R.puedePegar(s, seat, t); let dx = 0, dz = 0, g = null;
    if (con) { // a correr: lejos de los que vienen, sin irse a la orilla
      const vienen = otros.filter((e) => !R.tirado(e.q, t)), cerca = vienen.slice().sort((x, y) => x.l - y.l)[0]; for (const e of vienen) { const k = 1 / Math.max(0.4, e.l - 0.4) ** 2; dx += ((me.x - e.o.x) / (e.l || 1)) * k; dz += ((me.z - e.o.z) / (e.l || 1)) * k; }
      const q = Math.hypot(me.x, me.z); if (q > s.r * 0.5) { const k = 0.16 * (q / s.r) ** 3, u = Math.max(0, q / s.r - 0.55) * 0.9; dx -= (me.x / q) * k + (-me.z / q) * -vuelta * u * 0.35; dz -= (me.z / q) * k + (me.x / q) * -vuelta * u * 0.35; }
      if (puede && cerca && cerca.l < 2.1 && azar() < 0.1 + listo * 0.5) g = { x: cerca.o.x - me.x, z: cerca.o.z - me.z };
    } else {
      const due = s.ban.who >= 0 ? otros.find((e) => e.i === s.ban.who) : null; if (tras >= 0 && t > harto) tras = -1; if (tras < 0 && azar() < malo * 0.12) { const l = otros.filter((e) => e.i !== s.ban.who); if (l.length) { tras = l[Math.floor(azar() * l.length)].i; harto = t + 1500 + azar() * 2000; } }
      const presa = tras >= 0 ? otros.find((e) => e.i === tras) : due; if (presa) { const lead = Math.min(0.55, presa.l / 8) * listo, h = presa.q.d >= 0 && !presa.q.k ? R.hacia(presa.q.d) : { x: 0, z: 0 }; dx = presa.o.x + h.x * lead * R.VEL - me.x; dz = presa.o.z + h.z * lead * R.VEL - me.z; }
      else { const falta = p.no - t; dx = s.ban.x - me.x; dz = s.ban.z - me.z; if (falta > 250 && lejos(s.ban, me) < 1.3) { dx = -dz * vuelta; dz = (s.ban.x - me.x) * vuelta; } }
      if (puede) { const who = R.alcance(s, seat, t); if (who >= 0) { const e = otros.find((q) => q.i === who), q = R.lleva(s, who) ? 0.25 + listo * 0.6 : s.ban.who < 0 && lejos(e.o, s.ban) < 2 ? 0.12 + listo * 0.35 : who === tras ? 0.5 : 0.02 + malo * 0.12; if (azar() < q) g = { x: e.o.x - me.x, z: e.o.z - me.z }; } }
    }
    if (g) { const d = R.rumbo(g.x, g.z); antes = d; return { d, g: 1, v: R.apunta(s, seat, t, d) }; } const d = Math.abs(dx) + Math.abs(dz) < 0.02 ? -1 : libre(s, t, me, dx + (azar() - 0.5) * (1 - listo) * 0.5 * Math.hypot(dx, dz), dz + (azar() - 0.5) * (1 - listo) * 0.5 * Math.hypot(dx, dz)); void b; void TAU; if (d === p.d && d === antes) return null; antes = d; return { d };
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). Uno es más malo: prefiere pegar. */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.62, 0.5, 0.42, 0.56, 0.45, 0.58, 0.5][i], Math.random, i % 4 === 3 ? 0.6 : 0.1));
