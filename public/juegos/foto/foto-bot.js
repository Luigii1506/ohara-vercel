// Quien juega solo en la prueba y en las simulaciones. Solo ve lo mismo que una persona.
import * as R from "./foto-reglas.js";
import { caminantes } from "../motor/computadora.js";
/** `listo` 0–1: qué tan rápido reacciona y qué tan bien le atina. `estilo`: "normal" | "quieto" (llega al centro y nunca empuja) | "loco" (empuja sin parar) | "tarde" (espera junto al centro y empuja con el grito).
 *  Regresa `piensa(vista, hora)` → { d, g } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random, estilo = "normal") {
  let sig = 0, antes = -2, foto = 0, dx0 = 0, dz0 = 0, ve = 0, lugar = -1;
  if (estilo === "normal" && listo > 0.85) estilo = "experto";
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.vivo(p) || t < s.wait + 150 || R.tirado(p, t) || t < sig) return null; const l = R.lugarEn(s, t), me = R.donde(p, t, s.r), b = R.blanco(l, s.r);
    if (foto !== s.n || l !== lugar) { foto = s.n; lugar = l; ve = t + 180 + (1 - listo) * 500 + azar() * 250; const a = azar() * 6.283, k = (0.3 + azar() * 0.7) * (1.5 - listo * 1.35); dx0 = Math.cos(a) * k; dz0 = Math.sin(a) * k; } if (t < ve) return null;
    const grito = s.grito !== null && t >= s.grito + 120 + (1 - listo) * 160;
    if (R.puedePegar(p, t) && estilo !== "quieto") { const who = R.alcance(s, seat, t); if (who >= 0) { const suyo = R.lejos(R.donde(s.players[who], t, s.r), b), mio = R.lejos(me, b), ganas = estilo === "loco" ? 0.9 : estilo === "tarde" ? (grito ? 0.95 : 0) : grito ? 0.55 : suyo < mio ? 0.2 + listo * 0.12 : 0.05; if (suyo < R.BRONCE + 0.5 && azar() < ganas) { sig = t + 190; return { d: p.d, g: 1 }; } } }
    if (estilo === "experto") { // va por el centro y guarda su empujón para quien le puede quitar la foto
      const cargado = R.puedePegar(p, t), who = cargado ? R.alcance(s, seat, t) : -1; if (who >= 0) { const q = s.players[who], o = R.donde(q, t, s.r), suyo = R.lejos(o, b), mio = R.lejos(me, b); if ((grito && suyo < 1.6) || (R.puedePegar(q, t + 150) && mio < 0.9 && suyo < 1.7) || (suyo < R.ORO && azar() < 0.1)) { sig = t + 200; return { d: R.rumbo(o.x - me.x, o.z - me.z), g: 1 }; } }
      const falta = Math.hypot(b.x - me.x, b.z - me.z), d = falta < 0.15 ? -1 : R.rumbo(b.x - me.x, b.z - me.z); sig = t + 60; return d === p.d ? null : { d };
    }
    if (estilo === "normal" && R.puedePegar(p, t) && azar() < (1 - listo) * 0.1) { sig = t + 190; return { d: p.d, g: 1 }; } // quien apenas empieza le pica por picarle
    let x = b.x + dx0, z = b.z + dz0; if (estilo === "tarde" && !grito) { const a = R.lejos(me, b) || 1; x = b.x + ((me.x - b.x) / a) * 1.3; z = b.z + ((me.z - b.z) / a) * 1.3; }
    const ex = x - me.x, ez = z - me.z, falta = Math.hypot(ex, ez), d = falta < 0.17 ? -1 : R.rumbo(ex, ez); sig = t + 60 + azar() * (200 - listo * 130); if (d === p.d && d === antes) return null; antes = d; return { d };
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.65, 0.5, 0.4][i]));
