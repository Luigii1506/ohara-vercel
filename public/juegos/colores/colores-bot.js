// Quien juega solo en la prueba y en las simulaciones. Solo ve lo mismo que una persona.
import * as R from "./colores-reglas.js";
import { caminantes } from "../motor/computadora.js";
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** `listo` 0–1: qué tan rápido reacciona y qué tan bien escoge. `estilo`: vuelta = qué tan seguido da vueltas para encerrar · tam = qué tan grandes · pelea = qué tan seguido busca pegarle a alguien. Regresa `piensa(vista, hora)` → { d, g } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random, estilo = {}) {
  const { vuelta = 0.6, tam = 1, pelea = 0.25 } = estilo; let sig = 0, plan = [], antes = -2, sigue = 0, tras = -1;
  const mide = (s, g, a, b) => { let n = 0; const l = lejos(a, b), pasos = Math.max(1, Math.ceil(l / R.CELDA)); for (let j = 1; j <= pasos; j++) for (const w of [-0.4, 0, 0.4]) { const x = a.x + ((b.x - a.x) * j) / pasos - ((b.z - a.z) / (l || 1)) * w, z = a.z + ((b.z - a.z) * j) / pasos + ((b.x - a.x) / (l || 1)) * w, k = R.cuadro(g, x, z); if (k >= 0) n += s.mapa[k] === seat + 1 ? 0 : s.mapa[k] ? 1.15 : 1; } return n / (0.6 + l); };
  function escoge(s, t, me) {
    const g = R.piso(s.level); tras = -1; if (azar() < pelea) { const o = s.players.map((p, i) => ({ i, l: i !== seat && R.vivo(p) && t > p.inm - 600 ? lejos(R.donde(p, t, s.level), me) : 99 })).sort((a, b) => a.l - b.l)[0]; if (o.l < 4) { tras = o.i; return [me]; } }
    for (const q of s.botes) if (lejos(q, me) < 4.5 && q.at - t < 700 && azar() < 0.5 + listo * 0.4) return [{ x: q.x, z: q.z, bote: q.id }];
    let best = [me], top = -1; const cree = () => 0.8 + azar() * (0.5 - listo * 0.3);
    for (let j = 0; j < 6 + listo * 12; j++) { const q = R.adentro((azar() * 2 - 1) * g.a, (azar() * 2 - 1) * g.b, g, 0.35), v = mide(s, g, me, q) * cree(); if (v > top && lejos(q, me) > 1) { top = v; best = [q]; } }
    if (azar() < vuelta) for (let j = 0; j < 3 + listo * 9; j++) { // una vuelta alrededor de un pedazo que no es suyo: conviene si adentro hay mucho
      const w = (1.8 + azar() * 2.8) * tam, h = (1.8 + azar() * 2.8) * tam, sx = azar() < 0.5 ? -1 : 1, sz = azar() < 0.5 ? -1 : 1, e = [[0, 0], [w * sx, 0], [w * sx, h * sz], [0, h * sz], [0, 0]].map(([x, z]) => R.adentro(me.x + x, me.z + z, g, 0.7)); let n = 0, l = 0; for (let k = 0; k < 4; k++) l += lejos(e[k], e[k + 1]);
      const x0 = Math.min(...e.map((q) => q.x)) - 0.5, x1 = Math.max(...e.map((q) => q.x)) + 0.5, z0 = Math.min(...e.map((q) => q.z)) - 0.5, z1 = Math.max(...e.map((q) => q.z)) + 0.5; for (let x = x0; x < x1; x += R.CELDA) for (let z = z0; z < z1; z += R.CELDA) { const k = R.cuadro(g, x, z); if (k >= 0 && s.mapa[k] !== seat + 1) n += s.mapa[k] ? 1.15 : 1; }
      const v = (n / (0.6 + l)) * cree() * (l > 14 ? 0.75 : 0.9); if (v > top) { top = v; best = e.slice(1); }
    }
    return best;
  }
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.vivo(p) || t < s.wait + 200 || R.tirado(p, t) || R.riendo(p, t) || t < sig) return null; if (typeof s.mapa === "string") s.mapa = R.abre(s.mapa); const me = R.donde(p, t, s.level);
    if (R.puedePegar(p, t) && R.alcance(s, seat, t) >= 0 && azar() < (tras >= 0 ? 0.25 + listo * 0.4 : 0.05 + listo * 0.16)) { sig = t + 220; tras = -1; return { d: p.d, g: 1 }; }
    while (plan.length && tras < 0 && lejos(plan[0], me) < 0.35) plan.shift(); if (!plan.length || t > sigue || (plan[0].bote && !s.botes.some((q) => q.id === plan[0].bote))) { plan = escoge(s, t, me); sigue = t + (tras >= 0 ? 1400 : plan.length > 1 ? 6000 : 1500 + azar() * 1200); }
    if (tras >= 0) { const q = s.players[tras]; if (!R.vivo(q) || t < q.inm - 600) { tras = -1; plan = []; return null; } plan = [R.donde(q, t, s.level)]; } if (!plan.length) return null;
    let dx = plan[0].x - me.x, dz = plan[0].z - me.z; for (const b of s.rocas) if (t >= b.a && lejos(b, me) < R.ROCA + 0.3 && azar() < listo) { dx += (me.x - b.x) * 4; dz += (me.z - b.z) * 4; }
    const d = Math.hypot(dx, dz) < 0.2 ? -1 : R.rumbo(dx, dz); sig = t + 60 + azar() * (220 - listo * 160); if (d === p.d && d === antes) return null; antes = d; return { d };
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.65, 0.5, 0.45][i]));
