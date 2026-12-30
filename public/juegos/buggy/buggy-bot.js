// Quien juega solo en la prueba, en la sala privada y en las simulaciones. Solo ve lo mismo que una persona.
import * as R from "./buggy-reglas.js";
import { caminantes } from "../motor/computadora.js";
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** `listo` 0–1: qué tan rápido reacciona y qué tan bien apunta · `malo` 0–1: qué tanto se avienta de cerca. Regresa `piensa(vista, hora)` → { d, g, v, a } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random, malo = 0.4) {
  let sig = 0, antes = -2, lado = azar() < 0.5 ? 1 : -1, cambia = 0, paciencia = 0, ronda = 0, vistas = new Map(), huye = 0, rumboHuye = 0;
  /** Rodea los barriles y no se va contra la carpa. */
  function libre(s, me, dx, dz) {
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    for (const b of s.barriles) { if (b.roto) continue; const ax = b.x - me.x, az = b.z - me.z, d = Math.hypot(ax, az), va = (ax * dx + az * dz) / (d || 1); if (d < 1.7 && va > 0.45) { const k = ax * dz - az * dx > 0 ? 1 : -1; dx += (-az / d) * -k * 1.1; dz += (ax / d) * -k * 1.1; } }
    const q = Math.hypot(me.x, me.z), orilla = Math.max(0, q / s.r - 0.72) * 4; if (orilla) { dx -= (me.x / q) * orilla; dz -= (me.z / q) * orilla; } return R.rumbo(dx, dz);
  }
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.vivo(p) || t < s.wait + 150 || t < sig) return null; const me = R.donde(s, p, t), con = R.armado(p); sig = t + 45 + azar() * (150 - listo * 90);
    if (ronda !== s.ronda) { ronda = s.ronda; paciencia = t + 500 + azar() * 1500; } if (t > cambia) { cambia = t + 900 + azar() * 1700; lado = azar() < 0.5 ? 1 : -1; }
    const otros = s.players.flatMap((q, i) => (i !== seat && R.vivo(q) ? [{ i, q, o: R.donde(s, q, t) }] : [])).map((e) => ({ ...e, l: lejos(e.o, me) })).sort((a, b) => a.l - b.l), c = R.NIVEL[s.level], manda = (d, x = {}) => { if (!x.g && d === antes && d === p.d) return null; antes = d; return { d, ...x }; };
    // Lo primero: ¿viene una mano? Tarda en darse cuenta, como la gente.
    for (const [i, q] of s.players.entries()) {
      const m = q.m; if (i === seat || !m || (m.e !== "avisa" && !R.filosa(m))) continue; const k = `${i}.${s.ronda}.${m.n}`; if (!vistas.has(k)) vistas.set(k, t + 170 + azar() * 160 + (1 - listo) * 320 * azar()); if (t < vistas.get(k)) continue;
      const y = R.mano(s, q, t), du = R.donde(s, q, t), h = m.e === "vuelta" ? { x: du.x - y.x, z: du.z - y.z } : R.apunte(m.f), hl = Math.hypot(h.x, h.z) || 1, hx = h.x / hl, hz = h.z / hl, ax = me.x - y.x, az = me.z - y.z, va = ax * hx + az * hz, de = ax * hz - az * hx; if (va < -0.4 || va > (m.e === "vuelta" ? hl : c.largo) + 0.6 || Math.abs(de) > R.ROCE + 0.3) continue;
      const l = Math.hypot(ax, az); if (con && l < 2.9 && m.e !== "avisa" && R.puede(p, t) && azar() < 0.25 + listo * 0.6) return manda(R.rumbo(-ax, -az), { g: 1, v: -1 }); if (!huye || t > huye) { const k2 = de >= 0 ? 1 : -1; huye = t + 260; rumboHuye = libre(s, me, hz * k2, -hx * k2); } return manda(rumboHuye);
    }
    if (vistas.size > 60) vistas.clear(); const luz = R.luz(s, t + 900), q = Math.hypot(me.x, me.z); if (q > luz - 0.3) return manda(R.rumbo(-me.x, -me.z), con && otros[0]?.l < 1.6 && R.puede(p, t) && azar() < 0.5 ? { g: 1, v: otros[0].i } : {}); const e = otros[0]; if (!e) return manda(-1);
    if (!con) { // sin mano: lejos de todos; si está tirada, por ella
      const m = p.m; if (m.e === "piso" || m.e === "cae") return manda(libre(s, me, m.x - me.x, m.z - me.z)); if (m.e === "avisa") return null; let dx = 0, dz = 0; for (const o of otros) { const k = 1 / Math.max(0.5, o.l) ** 2; dx += ((me.x - o.o.x) / o.l) * k; dz += ((me.z - o.o.z) / o.l) * k; } return manda(e.l > 4.6 ? R.rumbo(-dz * lado, dx * lado) : libre(s, me, dx + (azar() - 0.5) * 0.1, dz + (azar() - 0.5) * 0.1));
    }
    if (R.puede(p, t)) {
      const who = R.apunta(s, seat, t, R.rumbo(e.o.x - me.x, e.o.z - me.z)); if (who >= 0 && azar() < 0.22 + listo * 0.5) { const o = otros.find((x) => x.i === who).o; return manda(R.rumbo(o.x - me.x, o.z - me.z), { g: 1, v: who }); }
      // Aventarla: mejor si el otro anda sin mano o distraído
      const bueno = otros.filter((o) => o.l < c.largo * 0.92 && o.l > 1.5).sort((a, b) => (a.l + (a.q.m ? -2.5 : 0)) - (b.l + (b.q.m ? -2.5 : 0)))[0];
      if (bueno && t > paciencia) { paciencia = t + 400 + azar() * (2600 - listo * 1000) * (bueno.q.m ? 0.4 : 1); if (azar() < 0.3 + malo * 0.3 + (bueno.q.m ? 0.4 : 0)) { const w = bueno.q.d >= 0 ? R.hacia(bueno.q.d) : { x: 0, z: 0 }, ms = (c.avisa + 90 + bueno.l * 70) / 1000, k = 0.35 + listo * 0.65 * azar(), x = bueno.o.x + w.x * R.VEL * ms * k - me.x, z = bueno.o.z + w.z * R.VEL * ms * k - me.z, a = Math.atan2(z, x) + (azar() - 0.5) * (0.34 - listo * 0.26); return manda(R.rumbo(Math.cos(a), Math.sin(a)), { g: 2, a: R.giro(Math.cos(a), Math.sin(a)) }); } }
    }
    const cerca = e.q.m ? 1.1 : 4.3 - malo * 2.4, dx = (e.o.x - me.x) / e.l, dz = (e.o.z - me.z) / e.l, k = e.l > cerca + 0.9 ? 1 : e.l < cerca - 0.5 ? -0.8 : 0.1; return manda(libre(s, me, dx * k - dz * lado * 0.7, dz * k + dx * lado * 0.7));
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). Uno es más aventado que los demás. */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.55, 0.62, 0.42, 0.5, 0.56, 0.45, 0.6][i], Math.random, i % 4 === 3 ? 0.9 : 0.35));
