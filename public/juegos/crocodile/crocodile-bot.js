// Quien juega solo en la prueba y en las simulaciones. Solo ve lo mismo que una persona.
import * as R from "./crocodile-reglas.js";
/** `listo` 0–1: qué tan rápido reacciona y qué tan bien juega. Regresa `piensa(vista, hora)` → { d, g } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random) {
  let sig = 0, visto = -1, sale = 0, meta = { x: 0, z: 0 }, antes = -2, paseo = 0, ganas = 0;
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.vivo(p) || t < s.wait + 150 || t < sig || R.tirado(p, t)) return null; const me = R.donde(s, p, t), c = s.turno, corre = c && t >= c.de && t < c.sube; sig = t + 60 + azar() * 90;
    if (corre) {
      const k = c.k; if (visto !== c.de) { visto = c.de; sale = c.de + 400 + (1 - listo) * 560 + azar() * 380 + (azar() < 0.09 ? 650 : 0) + (c.tapa ? 260 : 0); const o = R.PIEDRAS[c.tapa && azar() > 0.55 + listo * 0.4 ? 1 + Math.floor(azar() * 6) : c.i]; meta = { x: o.x + (azar() - 0.5) * 2 * k, z: o.z + (azar() - 0.5) * 2 * k }; ganas = azar(); }
      if (c.tapa && t > c.cae + 150) { const o = R.PIEDRAS[c.i]; meta = { x: o.x, z: o.z }; } if (t < sale) return null;
    } else if (t > paseo) { paseo = t + 500 + azar() * 900; const a = azar() * 6.28, l = azar() < listo ? 0.6 + azar() * 0.7 : 1 + azar() * 4; meta = { x: Math.cos(a) * l, z: Math.sin(a) * l }; if (azar() < 0.25) meta = { ...me }; }
    if (R.puede(p, t) && (!corre || R.salvo(s, me.x, me.z, t) || azar() < 0.1)) { const who = R.alcance(s, seat, t); if (who >= 0) { const o = R.donde(s, s.players[who], t), dx = o.x - me.x, dz = o.z - me.z, l = Math.hypot(dx, dz) || 1; const abajo = R.fase(s, t + R.VUELO) === 2, fx = o.x + (dx / l) * R.EMPUJE, fz = o.z + (dz / l) * R.EMPUJE, tira = abajo && !R.salvo(s, fx, fz, t + R.VUELO, R.PERDONA); if (azar() < (tira ? 0.1 + listo * 0.3 : corre ? 0.03 + listo * 0.06 : 0.012) * (0.5 + ganas)) { antes = R.rumbo(dx, dz); return { d: antes, g: 1 }; } } }
    const dx = meta.x - me.x, dz = meta.z - me.z, d = Math.hypot(dx, dz) < 0.22 ? -1 : R.rumbo(dx, dz); if (d === p.d && d === antes) return null; antes = d; return { d };
  };
}
