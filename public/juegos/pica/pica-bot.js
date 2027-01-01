// Quien juega solo en la prueba y en las salas privadas. Solo ve lo mismo que una persona: los muros que ya se asomaron.
// Piensa unos pasos adelante (`TRAMO` ms cada uno): prueba rumbos y brincos, tira los caminos malos y sigue con los mejores, como quien va viendo por dónde pasar.
import * as R from "./pica-reglas.js";
import { caminantes } from "../motor/computadora.js";
const TRAMO = 150, SUB = 3, DIRS = [-1, 24, 20, 28, 16, 0, 12, 4, 8];
/** Qué tan lejos le queda por dónde pasar de los muros que vienen: así se va acercando desde antes. */
function falta(s, x, z, l, aire, fin) {
  let mal = 0; for (const m of l) { const q = R.suyo(m.d, x, z), antes = q.u - m.u; if (antes < 0.3) continue; let w = 99; for (let i = 0; i < m.f.length; i++) if (m.f[i] !== "2") w = Math.min(w, Math.max(0, Math.abs(q.w - (i + 0.5) * R.COL + s.m) - (m.f[i] === "0" ? 0.42 : 0.5)) + (m.f[i] === "1" ? 0.3 : 0)); if (w > 90) continue; const hay = antes / m.v; mal += w * (fin ? 0.09 : 0.012) + Math.max(0, w / R.VEL + 0.1 - hay) * (fin ? 3 : 0.4); } return mal;
}
/** ¿Le viene algo bajo que brincar? */
const bajo = (s, c, l) => l.some((m) => { const q = R.suyo(m.d, c.x, c.z), d = q.u - m.u; return d > -1 && d < 1 + m.v * 0.3 && m.f[Math.min(m.f.length - 1, Math.max(0, Math.floor((q.w + s.m) / R.COL)))] === "1"; });
/** `listo` 0–1: qué tan rápido reacciona, qué tan lejos ve y cuánto se equivoca. Regresa `piensa(vista, hora)` → { d, b, g, v } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random) {
  let sig = 0, antes = -2, gana = 0, tira = 0; const hondo = Math.round(4 + listo * 8), ancho = Math.round(4 + listo * 16), torpe = Math.max(0, 1 - listo) * 1.7;
  /** Está fuera: le avienta un tomate a alguien, hacia donde va corriendo. No le atina siempre. */
  function tomate(s, p, t) {
    if (!R.avienta(s, p, t) || t < s.wait + 120) { tira = 0; return null; } if (!tira) tira = t + 250 + azar() * 2600; if (t < tira) return null; tira = 0; const l = s.players.filter((q) => R.dePie(q) && t >= q.tin), q = l[Math.floor(azar() * l.length)]; if (!q) return null;
    const a = R.donde(s, q, t), k = R.TOMA * (0.35 + azar() * 0.65), e = () => (azar() - 0.5) * (1.7 - listo), c = (n) => Math.min(s.m, Math.max(-s.m, n)); return { d: -1, o: [c(a.x + q.vx * k + e()), c(a.z + q.vz * k + e())] };
  }
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.maldad && s.phase === "play" && !R.dePie(p)) return tomate(s, p, t); if (s.phase !== "play" || !R.dePie(p) || t < s.wait + 120 || t < sig) return null; sig = t + 50 + azar() * Math.max(20, 260 - listo * 210); if (p.k || t < p.tr) return null;
    const me = R.donde(s, p, t), paso = TRAMO / SUB, m = (R.VEL * paso) / 1000, S = s.m; let caminos = [{ x: me.x, z: me.z, j: p.j, c: 0, d: -2, b: 0, ci: R.lleva(p, t) ? p.ci : 0 }];
    for (let k = 0; k < hondo; k++) {
      const h0 = t + k * TRAMO, l = Array.from({ length: SUB }, (_, i) => R.muros(s, h0 + (i + 1) * paso)), sale = new Map();
      for (const c of caminos) for (const b of !c.j && !(s.justo && c.ci) && bajo(s, c, l[0]) ? [0, 1] : [0]) for (const d of DIRS) {
        const h = d < 0 ? { x: 0, z: 0 } : R.hacia(d), y = { x: c.x, z: c.z, j: b ? { a: h0, y: 0, v: R.BRINCO } : c.j }; let mal = c.c + (b ? 0.12 : 0) + (k === 0 && d === p.d ? -0.1 : 0) + (k === 0 ? azar() * torpe : 0), ci = 0;
        for (let i = 0; i < SUB; i++) { const q = h0 + (i + 1) * paso; y.x += h.x * m; y.z += h.z * m; const al = R.alto(y, q), baja = Boolean(y.j) && (q - y.j.a) / 1000 > y.j.v / R.GRAVE; if (y.j && al <= 0 && baja) y.j = null; for (const o of l[i]) { const r = R.topa(s, y, al, o, baja); if (r === 1) { mal += 0.35; ci = c.ci || q; } else if (r === 3) { mal += 3.2; y.j = null; ci = c.ci || q; } } if (y.z < -S + 0.34) y.z = -S + 0.34; }
        const { x, z } = y; mal += Math.max(0, Math.abs(x) - (S - 1.6)) * 0.35 + Math.max(0, z - (S - 2)) * 0.35 + Math.max(0, -z - (S - 1.2)) * 0.2 + Math.hypot(x, z - 0.4) * 0.012 + falta(s, x, z, l[SUB - 1], Boolean(y.j), k === hondo - 1); if (Math.abs(x) > S || z > S) mal += 50;
        const key = `${Math.round(x * 2)},${Math.round(z * 2)},${y.j ? Math.round((h0 + TRAMO - y.j.a) / 150) + (y.j.v < 7 ? 9 : 0) : "s"}`, ya = sale.get(key); if (!ya || ya.c > mal) sale.set(key, { x, z, j: y.j, ci, c: mal, d: c.d === -2 ? d : c.d, b: c.d === -2 ? b : c.b });
      }
      caminos = [...sale.values()].sort((a, b) => a.c - b.c).slice(0, ancho);
    }
    const { d, b } = caminos[0];
    if (!b && R.puede(p, t) && t > gana) { const v = R.alcance(s, seat, t); if (v >= 0 && azar() < 0.12 + listo * 0.2) { const o = R.donde(s, s.players[v], t); gana = t + 1100 + azar() * 2200; antes = R.rumbo(o.x - me.x, o.z - me.z); return { d: antes, g: 1, v }; } }
    if (!b && d === p.d && d === antes) return null; antes = d; return { d, ...(b ? { b: 1 } : {}) };
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.62, 0.66, 0.5, 0.42, 0.55, 0.46, 0.6, 0.5][i]));
