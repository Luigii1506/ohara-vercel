// Quien juega solo en la prueba, en la sala privada y en las simulaciones. Solo ve lo mismo que una persona: prueba en su cabeza unas cuantas cosas (`REGLAS.ensaya`) y hace la mejor, con más o menos tino.
import * as R from "./katakuri-reglas.js";
import * as M from "./katakuri-mapa.js";
import { caminantes } from "../motor/computadora.js";
const GIROS = [0, -5, 5, -10, 10, -16, 16];
/** `listo` 0–1: qué tan rápido reacciona y qué tan seguido se equivoca. Regresa `piensa(vista, hora)` → { d, g } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random) {
  let sig = 0, ronda = -1, gusto = 0, harto = 0; const malo = azar() * 0.1;
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.juega(s, seat) || s.corte || t < s.wait + 60 || t < sig) return null; if (ronda !== s.ronda) { ronda = s.ronda; sig = t + 80 + azar() * 320; gusto = (azar() - 0.5) * 2.6; return null; }
    if (R.caido(p, t)) return null; if (p.de >= 0) { sig = t + 170 + azar() * 160; return { d: p.d, g: 1 }; } /* lo agarraron: a zafarse */ sig = t + 90 + azar() * (230 - listo * 130); const me = R.donde(s, seat, t), av = M.avance(me.x, me.z);
    // el punto del camino un poco adelante, corrido a su gusto para que no vayan todos en fila
    const a = M.punto(av + 3.4), k = me.z < M.ELE.z1 ? M.FIN : M.carrilEn(me.z), en = k >= 0 && Math.abs(me.x) < M.L, c = en ? M.CARRILES[k] : null, tipo = c?.k ?? "", ancho = c ? (k === M.FIN && av > M.BASES[k] + 16 ? 1.1 : c.m - 1) : 1; let q = Math.max(-ancho, Math.min(ancho, gusto * (c ? c.m / 2.6 : 0.3))), X = a.x + a.dz * q, Z = a.z - a.dx * q;
    if (tipo === "cinta") Z -= 1.1; // el piso lo va jalando a la orilla: se pega a la pared
    if (tipo === "troncos") { const u = M.uDe(k, me.x); if (u < 23.4) { if (u > 6 && me.y < M.BAJO) { X = M.xDe(4, 31); Z = M.zDe(4) - 0.6; } else if (u > 3.2) { const w = u < 13.5 ? (me.z - M.zDe(k) > -0.05 ? 1.1 : -1.2) : -0.05; X = M.xDe(k, u < 5.4 ? u + 0.9 : u + 2); Z = M.zDe(k) + w; } } }
    const abajo = tipo === "troncos" && me.y < M.BAJO && M.uDe(k, me.x) > 6, derecho = tipo === "troncos" && !abajo ? 2.2 : 0; // se cayó de los troncos: a darle la vuelta · arriba, lo que importa es ir derecho
    if (s.maldad && p.ag < 0 && !me.aire && azar() < malo && R.puede(s, seat, t)) { const v = R.apunta(s, seat, t); if (v >= 0) return { d: p.d, a: 1, v }; }
    const base = R.rumbo(X - me.x, Z - me.z), ve = 520 + listo * 420, meta = Math.hypot(X - me.x, Z - me.z), prueba = [];
    const vale = (d, g) => { const r = R.ensaya(s, seat, t, d, g, ve, base), f = r.p, a1 = M.avance(f.x, f.z) - av, cae = f.y < me.y - 1.6 || M.suelo(f.x, f.z, f.y) < me.y - 1.6; return (r.golpe ? -9 + r.golpe / 400 : 0) + (cae ? -11 : 0) + (abajo ? (meta - Math.hypot(X - f.x, Z - f.z)) * 0.9 : a1 - Math.abs(f.z - Z) * derecho) - Math.hypot(X - f.x, Z - f.z) * 0.12 - (g ? 0.35 : 0); };
    for (const h of GIROS) { const d = (base + h + 64) % 64; prueba.push([vale(d, 0), d, 0]); if (!me.aire && Math.abs(h) < 11) prueba.push([vale(d, 1), d, 1]); } prueba.push([vale(-1, 0) + 0.4, -1, 0]);
    prueba.sort((x, y) => y[0] - x[0]); let [, d, g] = prueba[0]; if (azar() > 0.62 + listo * 0.36) { d = base; g = 0; } // se distrae: sigue derecho sin fijarse
    if (d >= 0 || me.aire) harto = 0; else if (++harto > 5) { harto = 0; d = base; g = tipo === "troncos" ? 1 : 0; } // ya esperó mucho: se avienta
    if (g && me.aire) g = 0; if (d === p.d && !g) return null; return { d, ...(g ? { g: 1 } : {}) };
  };
}
/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.7, 0.5, 0.4, 0.62, 0.45, 0.55, 0.35][i % 8]));
