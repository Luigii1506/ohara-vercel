// Quien juega solo en la prueba y en las simulaciones. Solo ve lo mismo que una persona.
import * as R from "./castillo-reglas.js";
import { caminantes } from "../motor/computadora.js";
/** `listo` 0–1: qué tan rápido reacciona · `maldad` 0–1: 0 = solo construye y se defiende; 1 = se la pasa tirando castillos. Regresa `piensa(vista, hora)` → { d, g } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random, maldad = 0.35) {
  let sig = 0, plan = null, antes = -2, sigue = 0, harto = 0;
  function escoge(s, t, me) {
    const p = s.players[seat], casas = R.casaDe(s), mio = casas[seat], falta = s.until - t, top = Math.max(...s.players.map((q) => q.h)); let ataque = -1, gana = 0;
    s.players.forEach((q, j) => { if (j === seat || q.h < 4 || t < q.prot) return; const cuida = R.vivo(q) && !R.tirado(q, t) && R.lejos(R.donde(q, t, s), casas[j]) < 3 ? 0.45 : 1, k = (0.4 + (q.h / (top || 1)) * 1.1) * cuida * (0.6 + azar() * 0.8) / (1 + R.lejos(me, casas[j]) / 7); if (k > gana) { gana = k; ataque = j; } });
    const yoPuntero = p.h >= top - 0.01, final = falta < 11000 && !yoPuntero && top - p.h < 26 ? 0.55 : 0;
    if (p.dial) return ataque >= 0 && azar() < Math.max(maldad, final) ? { ataque } : { casa: true };
    const d = s.diales.find((q) => R.lejos(q, me) < 6 && q.at - t < 1500); if (d && azar() < 0.35 + listo * 0.4) return { dial: d.id, x: d.x, z: d.z };
    if (ataque >= 0 && azar() < Math.max(maldad * maldad * 0.85, final * 0.5)) return { ataque };
    return { casa: true };
  }
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.vivo(p) || t < s.wait + 200 || R.tirado(p, t) || R.riendo(p, t) || p.tiro || t < sig) return null; const me = R.donde(p, t, s), casas = R.casaDe(s), mio = casas[seat];
    if (R.puedePegar(p, t)) { // alguien a la mano: se defiende, o le pega por gusto
      const who = R.alcance(s, seat, t); if (who >= 0) { const q = s.players[who], o = R.donde(q, t, s), cerca = R.lejos(o, mio) < 2.7, ganas = q.dial ? 0.3 + listo * 0.3 : cerca || R.riendo(q, t) || q.tiro?.j === seat ? 0.12 + listo * 0.3 : 0.02 + maldad * 0.14; if (azar() < ganas) { sig = t + 220; antes = -2; return { d: R.rumbo(o.x - me.x, o.z - me.z), g: 1 }; } }
    }
    const ladron = s.players.findIndex((q, j) => j !== seat && R.vivo(q) && !R.tirado(q, t) && (q.tiro?.j === seat || (R.riendo(q, t) && R.lejos(R.donde(q, t, s), mio) < 2.6))); if (ladron >= 0 && R.lejos(me, mio) < 5 && t > harto && azar() < 0.05 + listo * 0.25) { plan = { tras: ladron }; sigue = t + 1300; harto = t + 2500; }
    if (!plan || t > sigue || (plan.dial && !s.diales.some((q) => q.id === plan.dial)) || (plan.ataque !== undefined && s.players[plan.ataque].h < 4)) { plan = escoge(s, t, me); sigue = t + (plan.casa ? 1600 : 3200) + azar() * 1800; }
    let x = mio.x, z = mio.z, llega = R.OBRA - 0.15;
    if (plan.ataque !== undefined) { ({ x, z } = casas[plan.ataque]); llega = R.PATEA - 0.15; if (R.lejos(me, casas[plan.ataque]) <= llega) { if (R.puedePegar(p, t)) { sig = t + 260; plan = azar() < maldad * 0.8 ? { ataque: plan.ataque } : null; sigue = t + 2600; antes = -2; return { d: R.rumbo(x - me.x, z - me.z), g: 1 }; } return null; } }
    else if (plan.tras !== undefined) { const o = R.donde(s.players[plan.tras], t, s); x = o.x; z = o.z; llega = 0.9; if (R.tirado(s.players[plan.tras], t)) plan = null; }
    else if (plan.dial) { ({ x, z } = plan); llega = 0.3; }
    else if (R.lejos(me, mio) <= llega) { if (R.puedeObrar(s, seat, t)) { sig = t + 60 + (1 - listo) * 60 * azar(); antes = -2; return { d: -1, g: 2 }; } return null; }
    let dx = x - me.x, dz = z - me.z; for (const b of s.rayos) if (R.lejos(b, me) < R.RAYO + 0.35 && azar() < listo) { dx += (me.x - b.x) * 4 + 0.1; dz += (me.z - b.z) * 4; }
    for (const [j, c] of casas.entries()) { const l = R.lejos(c, me); if (l < R.SOLIDO + 0.5 && c.x !== x && j >= 0) { const k = (c.x - me.x) * dz - (c.z - me.z) * dx > 0 ? 1 : -1; dx += (-(c.z - me.z) * -k) * 0.9; dz += ((c.x - me.x) * -k) * 0.9; } } // le da la vuelta al que estorba
    const l = Math.hypot(dx, dz), d = l < 0.2 ? -1 : R.rumbo(dx, dz); sig = t + 60 + azar() * (220 - listo * 160); if (d === p.d && d === antes) return null; antes = d; return { d };
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.65, 0.5, 0.4][i], Math.random, [0.1, 0.55, 0.3, 0.75][i]));
