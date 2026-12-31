// Quien juega solo en la prueba, en la sala privada y en las simulaciones. Solo ve lo mismo que una persona.
import * as R from "./pajaros-reglas.js";
import { suelo, SUBIDAS, PISOS, CORRAL } from "./pajaros-mapa.js";
import { caminantes } from "../motor/computadora.js";
const L = (x, z) => Math.sqrt(x * x + z * z), piso = (y) => (y < 1.2 ? 0 : y < 3.7 ? 1 : y < 6.5 ? 2 : 3);
/** Cada subida: de qué piso a cuál, dónde empieza y dónde acaba. */
const RAMPAS = SUBIDAS.map((f) => ({ a: piso(f.h0), b: piso(f.h1), bx: f.x + f.ux * (f.l + 0.5), bz: f.z + f.uz * (f.l + 0.5), mx: f.x + f.ux * f.l * 0.5, mz: f.z + f.uz * f.l * 0.5, tx: f.x - f.ux * 1.1, tz: f.z - f.uz * 1.1, f }));
/** ¿Hay pared en línea recta? */
function tapa(x, z, y, X, Z) { const l = L(X - x, Z - z), n = Math.ceil(l / 0.45); for (let i = 1; i < n; i++) { const g = suelo(x + ((X - x) * i) / n, z + ((Z - z) * i) / n); if (g > y + 0.75) return true; if (g < y) y = g; else y = g; } return false; }
/** Hacia dónde caminar para llegar a (X, Z) que está en el piso `q`. */
export function camino(me, X, Z, q) {
  const m = piso(me.y); for (const r of RAMPAS) { const dx = me.x - r.f.x, dz = me.z - r.f.z, s = dx * r.f.ux + dz * r.f.uz, w = Math.abs(dz * r.f.ux - dx * r.f.uz); if (s > -0.2 && s < r.f.l && w < r.f.w && me.y > R_(r.f.h0) && q >= r.b) return [r.tx - me.x, r.tz - me.z]; }
  if (q > m) { let best = null, d = Infinity; for (const r of RAMPAS) if (r.a === m) { const k = L(r.bx - me.x, r.bz - me.z) + (tapa(me.x, me.z, me.y, r.bx, r.bz) ? 6 : 0) + 0.7 * L(X - r.tx, Z - r.tz); if (k < d) { d = k; best = r; } } if (best) { if (L(best.bx - me.x, best.bz - me.z) < 1.1) return [best.tx - me.x, best.tz - me.z]; X = best.bx; Z = best.bz; } }
  if (!tapa(me.x, me.z, me.y, X, Z)) return [X - me.x, Z - me.z];
  // rodear la montaña por el lado más corto
  const a = Math.atan2(me.z, me.x), b = Math.atan2(Z, X); let e = b - a; while (e > Math.PI) e -= Math.PI * 2; while (e < -Math.PI) e += Math.PI * 2; const w = a + Math.sign(e || 1) * 0.42, r = [16, 8.2, 5.2, 2][m]; return [Math.cos(w) * r - me.x, Math.sin(w) * r - me.z];
}
const R_ = (h) => h + 0.12; void PISOS;
/** `listo` 0–1: qué tan rápido reacciona · `malo` 0–1: qué tanto prefiere quitárselos a los demás. Regresa `piensa(vista, hora)` → { d, g, v } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random, malo = 0.15) {
  let sig = 0, meta = null, harto = 0, atora = { x: 0, z: 0, t: 0 }, tuerce = 0, tuerceD = 0;
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.juega(s, seat) || t < s.wait + 150 || t < sig || R.aturdido(p, t)) return null; sig = t + 80 + azar() * (240 - listo * 140); const me = R.donde(s, seat, t); let X, Z, q = 0, g = 0, v;
    if (t > atora.t) { if (L(me.x - atora.x, me.z - atora.z) < 0.5 && p.d >= 0) { tuerce = t + 500 + azar() * 500; tuerceD = Math.floor(azar() * R.RUMBOS); meta = null; } atora = { x: me.x, z: me.z, t: t + 900 }; }
    if (p.b >= 0) { const c = R.casa(s, seat); X = c.x; Z = c.z; const l = L(X - me.x, Z - me.z), h = R.hacia(p.f); if (R.puede(s, seat, t) && l < 7.5 && l > CORRAL + 1 && me.y < 1 && (h.x * (X - me.x) + h.z * (Z - me.z)) / l > 0.95 && azar() < 0.1 * listo) g = 1; }
    else {
      const a0 = meta && s.aves.find((a) => a.id === meta), sirve = (a) => a && a.m !== 2 && !(a.m === 1 && a.de === seat) && !(a.m === 3 && (a.de === seat || !R.vivo(s.players[a.de]) || s.duelo)) && !(s.duelo && a.v < 2);
      if (!sirve(a0) || t > harto) { let best = Infinity; meta = null; for (const a of s.aves) { if (!sirve(a)) continue; const y = piso(a.y), k = L(a.x - me.x, a.z - me.z) + Math.max(0, y - piso(me.y)) * 5 - (a.v - 1) * 7 + (a.m === 1 ? 7 - malo * 12 : 0) + (a.m === 3 ? 13 - malo * 14 : 0) + azar() * 5; if (k < best) { best = k; meta = a.id; } } harto = t + 3500 + azar() * 3500; }
      const a = s.aves.find((o) => o.id === meta); if (!a) return p.d < 0 ? null : { d: -1 }; X = a.x; Z = a.z; q = piso(a.y);
      const id = R.alcanza(s, seat, t); if (id >= 0 && R.puede(s, seat, t)) { const o = s.aves.find((b) => b.id === id); if (azar() < (o.m === 0 ? 0.35 + listo * 0.5 : (id === meta ? 0.3 : 0.06) + malo * 0.4)) { g = 1; v = id; } }
    }
    let [dx, dz] = p.b >= 0 && p.aire ? [X - me.x, Z - me.z] : camino(me, X, Z, q); if (t < tuerce) { const h = R.hacia(tuerceD); dx = h.x; dz = h.z; } const e = (azar() - 0.5) * (1 - listo) * 0.5, d = L(dx, dz) < 0.15 ? -1 : R.rumbo(dx - dz * e, dz + dx * e); if (d === p.d && !g) return null; return { d, ...(g ? { g: 1, ...(v !== undefined ? { v } : {}) } : {}) };
  };
}
/** Los que juegan solos en una mesa (motor/computadora.js). Uno es más malo: prefiere quitar. */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.62, 0.5, 0.42, 0.56, 0.45, 0.58, 0.5][i], Math.random, i % 4 === 3 ? 0.7 : 0.12));
