// Quien juega solo en la prueba, contra la computadora y en las salas. Solo ve lo mismo que una persona: el piso y las grietas.
import * as R from "./hielo-reglas.js";
import { caminantes } from "../motor/computadora.js";
/** `como`: "corre" (se acaba el piso) · "brinca" (espera al rebote y salta al mejor hielo) · "corta" (brinca enfrente de quien tenga cerca).
 *  `listo` 0–1: qué tan bien juega. Regresa `piensa(vista, hora)` → { d, g } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random, como = "brinca") {
  let sig = 0, meta = null, antes = -2, tarde = 0, falla = false, piso = -1, corre = 0;
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.vivo(p) || t < s.wait + 150 || t < sig) return null; sig = t + 40 + azar() * 60;
    if (R.tirado(p, t)) return null; const me = R.donde(s, p, t), b = R.boton(s, p, t), m = R.mapa(s.R), nivel = p.c ? p.c.de + 1 : p.p, va = (o) => (Math.hypot(o.x - me.x, o.z - me.z) < 0.16 ? -1 : R.rumbo(o.x - me.x, o.z - me.z)), di = (d, g) => { if (!g && d === p.d && d === antes) return null; antes = d; return g ? { d, g } : { d }; };
    const vida = (i, a) => (nivel < R.pisosDe(s) ? R.muere(s, R.idDe(s, nivel, i)) - a : 0), bueno = (i, a) => vida(i, a) > 60, rico = (h, a) => h.v.filter((v) => vida(v, a) > 400).length;
    // En el aire: se acomoda hacia un hielo que aguante; si no alcanza, se lanza (o calcula mal)
    if (p.j || p.c) {
      const c = R.caera(s, p, t); if (!c || c.piso >= R.pisosDe(s)) return di(antes >= 0 ? antes : p.f); if (p.j?.l || p.c?.l) return null; const llega = c.f - t, alcanza = R.VEL * (p.c ? R.AIRE : 1) * llega / 1000 + 0.5;
      let best = -Infinity, cual = null; for (const h of m) { const l = Math.hypot(h.x - me.x, h.z - me.z); if (l > alcanza || !bueno(h.i, c.f)) continue; const v = rico(h, c.f) * 0.5 - (meta === h.i ? 0 : l * 0.3) + (vida(h.i, c.f) > 1e6 ? 2 : 0); if (v > best) { best = v; cual = h; } }
      if (cual && !falla) { meta = cual.i; return di(va(cual)); }
      if (b === 2 && !falla) { let d = -1, v = -Infinity; for (let k = 0; k < R.RUMBOS; k += 2) { const o = R.lanzado(s, p, t, k); if (o.id < 0) continue; const h = m[o.id % R.cuantos(s.R)], w = rico(h, o.f) + azar() * (1.5 - listo); if (w > v) { v = w; d = k; } } if (d >= 0 && (llega < 330 || azar() < 0.3)) { meta = null; return di(d, 2); } } return di(antes);
    }
    if (piso !== p.p || p.h < 0) { piso = p.p; meta = null; } const yo = m[(p.h >= 0 ? p.h : 0) % R.cuantos(s.R)], queda = p.h >= 0 ? R.muere(s, p.h) - t : 0;
    if (como === "corre" || t < corre) { // camina al vecino con más piso alrededor; si ya no hay, brinca
      const l = yo.v.map((i) => m[i]).filter((h) => bueno(h.i, t + 250)).sort((a, c) => rico(c, t) - rico(a, t) || (((a.i * 7 + seat) % 5) - ((c.i * 7 + seat) % 5))); if (l.length && (meta === null || !bueno(meta, t + 120) || !yo.v.includes(meta))) meta = l[azar() < 0.75 ? 0 : Math.floor(azar() * l.length)].i; if (l.length) return di(va(m[meta]));
    }
    // Espera al rebote y salta al mejor hielo que alcance (~2.9)
    if (tarde < t - 2000) { tarde = t + Math.max(0, queda - R.REBOTA - 40 + (1 - listo) * azar() * 200); falla = azar() < 0.05 + (1 - listo) * 0.14; if (azar() < 0.08) corre = t + 700 + azar() * 900; }
    if (t < tarde && queda > 150) { if (meta === null) return di(-1); return di(-1); }
    const f = t + R.VUELO; let best = -Infinity, cual = null, presa = null; if (como === "corta") { let l = 5; s.players.forEach((q, i) => { if (i === seat || !R.vivo(q) || q.p !== p.p) return; const o = R.donde(s, q, t), k = Math.hypot(o.x - me.x, o.z - me.z); if (k < l) { l = k; presa = { x: o.x + (q.d >= 0 ? R.hacia(q.d).x * 1.5 : 0), z: o.z + (q.d >= 0 ? R.hacia(q.d).z * 1.5 : 0) }; } }); }
    for (const h of m) { const l = Math.hypot(h.x - me.x, h.z - me.z); if (h.i === yo.i || l > R.VEL * 0.7 + 0.5 || l < 0.9 || !bueno(h.i, f)) continue; const v = rico(h, f) + (vida(h.i, f) > 1e6 ? 2 : 0) + azar() * (2.2 - listo * 1.6) - (l > 2.8 ? 0.7 : 0) - (presa ? Math.hypot(h.x - presa.x, h.z - presa.z) * 0.9 : 0); if (v > best) { best = v; cual = h; } }
    if (b !== 1) return null; tarde = 0; if (cual) { meta = cual.i; return di(va(cual), 1); } // no hay a dónde: brinca hacia el centro y a ver qué
    meta = null; let d = -1, l2 = 9; for (const h of m) if (h.i !== yo.i && bueno(h.i, f)) { const l = Math.hypot(h.x - me.x, h.z - me.z); if (l < l2) { l2 = l; d = va(h); } } return queda < 220 || d >= 0 ? di(d >= 0 ? d : va({ x: 0, z: 0 }), 1) : di(-1);
  };
}
const COMO = ["corre", "brinca", "corta", "brinca", "corre", "corta", "brinca", "corre"];
/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.65, 0.5, 0.45, 0.55, 0.5, 0.6, 0.5][i], Math.random, COMO[i]));
