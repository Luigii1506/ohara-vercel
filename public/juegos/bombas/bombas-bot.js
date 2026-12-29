// Quien juega solo en la prueba y en las simulaciones. Solo ve lo mismo que una persona: el patio, las bombas, los poderes y a los demás.
import * as R from "./bombas-reglas.js";
import { caminantes } from "../motor/computadora.js";
const { W, H, DX, DZ, casilla } = R;
/** Cuándo arde cada casilla: [desde, hasta] del primer fuego que le toca (Infinity = nunca). Las cadenas también cuentan. */
function peligro(s, t, extra) {
  const bo = s.bo.map((b) => ({ x: b.x, z: b.z, r: b.r, u: Math.max(b.u, t) })); if (extra) bo.push(extra); const arde = new Array(W * H).fill(Infinity), fin = new Array(W * H).fill(-1);
  const brazos = (b) => { const c = [casilla(b.x, b.z)]; for (let d = 0; d < 4; d++) for (let i = 1; i <= b.r; i++) { const x = b.x + DX[d] * i, z = b.z + DZ[d] * i; if (x < 0 || z < 0 || x >= W || z >= H) break; const q = s.m[casilla(x, z)]; if (q === "#") break; c.push(casilla(x, z)); if (q === "+") break; } return c; };
  const c = bo.map(brazos); for (let k = 0; k < 4; k++) bo.forEach((b, i) => bo.forEach((o, j) => { if (i !== j && c[i].includes(casilla(o.x, o.z))) o.u = Math.min(o.u, b.u + 50); }));
  bo.forEach((b, i) => { for (const k of c[i]) { arde[k] = Math.min(arde[k], b.u); fin[k] = Math.max(fin[k], b.u + R.LLAMA); } });
  for (const e of s.ll) if (t < e.a + R.LLAMA) for (const [x, z] of R.fuego(e)) { arde[casilla(x, z)] = Math.min(arde[casilla(x, z)], e.a); fin[casilla(x, z)] = Math.max(fin[casilla(x, z)], e.a + R.LLAMA); }
  if (s.mda < 1e14) for (let i = s.md, u = s.mda; i < R.ESPIRAL.length && u < t + 3500; i++, u += i === R.PARA ? R.espera(s) : R.NIVEL[s.level].cae) { const k = casilla(...R.ESPIRAL[i]); arde[k] = Math.min(arde[k], u - 100); fin[k] = Infinity; }
  return { arde, fin };
}
/** Todos los lugares a los que llega sin quemarse: a qué hora y por dónde empieza. */
function camino(s, o, t, v, { arde, fin }, tapa = -1) {
  const paso = 1000 / v, seen = new Map([[casilla(o.x, o.z), { t, d: -1, n: 0, x: o.x, z: o.z }]]), q = [{ t, d: -1, n: 0, x: o.x, z: o.z }];
  for (let i = 0; i < q.length; i++) { const a = q[i]; for (let d = 0; d < 4; d++) { const x = a.x + DX[d], z = a.z + DZ[d], k = casilla(x, z); if (seen.has(k) || k === tapa || !R.libre(s, x, z)) continue; const u = a.t + paso; if (u + paso * 0.6 > arde[k] - 120 && u - paso * 0.6 < fin[k] + 60) continue; const b = { t: u, d: a.d < 0 ? d : a.d, n: a.n + 1, x, z }; seen.set(k, b); q.push(b); } }
  return q;
}
/** `listo` 0–1: qué tan rápido reacciona y qué tanto se fija. Regresa `piensa(vista, hora)` → { d, b, g } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random) {
  let sig = 0, meta = null, terco = 0;
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !p.in || t < s.wait + 300 || t < sig || (p.k && t < p.k.u)) return null; sig = t + 70 + azar() * (190 - listo * 130); const al = (d) => (p.c?.k === 3 && d >= 0 && azar() < 0.3 + listo * 0.6 ? (d + 2) % 4 : d), di = (d, m) => { const w = al(d), crudo = p.c?.k === 3 && p.d >= 0 ? (p.d + 2) % 4 : p.d; return w === crudo && !m ? null : { d: w, ...m }; };
    if (!R.vivo(p)) { // en pato: corre a donde haya alguien enfrente y avienta
      if (t < p.t) return null; const o = R.barda(p.x), l = R.adentro(p.x), hay = s.players.some((q) => R.vivo(q) && (l % 2 ? Math.abs(R.donde(s, q, t).x - R.donde(s, p, t).x) < 1.6 : Math.abs(R.donde(s, q, t).z - R.donde(s, p, t).z) < 1.6)); void o; if (t >= p.g && hay && azar() < 0.4 * listo) return { d: p.d, g: 1 }; if (t > terco) { terco = t + 700 + azar() * 1500; return di(Math.floor(azar() * 4)); } return null;
    }
    const at = R.donde(s, p, t), o = R.celda(at), v = R.velocidad(s, p), mapa = peligro(s, t), k0 = casilla(o.x, o.z), ve = camino(s, o, t, v, mapa), seguro = (a, m = mapa) => m.arde[casilla(a.x, a.z)] === Infinity;
    const ir = (a) => (a.n ? a.d : Math.abs(at.x - o.x) > 0.3 ? (at.x > o.x ? 2 : 0) : Math.abs(at.z - o.z) > 0.3 ? (at.z > o.z ? 3 : 1) : -1);
    if (mapa.arde[k0] < t + 900 + (1 - listo) * 300 || (mapa.arde[k0] < Infinity && azar() < 0.35 + listo * 0.65)) { const a = ve.find((q) => seguro(q)) ?? [...ve].sort((x, y) => mapa.arde[casilla(y.x, y.z)] - mapa.arde[casilla(x.x, x.z)])[0]; meta = null; if (p.puno && !a?.n && R.agarra(s, seat, t)?.b) return di(p.d, { g: 1 }); return a ? di(ir(a)) : null; }
    // ¿Conviene una bomba aquí? Solo si después alcanza a esconderse
    const alcanza = (a) => { let caja = 0, gente = 0; for (let d = 0; d < 4; d++) for (let i = 1; i <= p.r; i++) { const x = a.x + DX[d] * i, z = a.z + DZ[d] * i, q = s.m[casilla(x, z)]; if (q === "#" || q === undefined) break; if (q === "+") { caja++; break; } if (s.players.some((r, j) => j !== seat && R.vivo(r) && Math.round(R.donde(s, r, t).x) === x && Math.round(R.donde(s, r, t).z) === z)) gente++; } return { caja, gente }; };
    const aqui = alcanza(o); if ((aqui.gente || (aqui.caja && azar() < 0.55 + listo * 0.4)) && R.puedeDejar(s, seat, t) && azar() < 0.35 + listo * 0.5) { const m2 = peligro(s, t, { x: o.x, z: o.z, r: p.r, u: t + (p.c?.k === 4 ? 800 : R.NIVEL[s.level].mecha) }), sale = camino(s, o, t + (1 - listo) * 350, v, m2).find((q) => q.n && seguro(q, m2)); if (sale || azar() > 0.93 + listo * 0.07) { meta = null; return di(sale ? sale.d : p.d, { b: 1 }); } }
    if (p.puno && s.players.some((r, j) => j !== seat && R.vivo(r) && Math.abs(R.donde(s, r, t).x - o.x - DX[p.f] * 3) + Math.abs(R.donde(s, r, t).z - o.z - DZ[p.f] * 3) < 1) && R.agarra(s, seat, t) && azar() < 0.2) return di(p.d, { g: 1 });
    if (!meta || t > terco || (meta.x === o.x && meta.z === o.z)) {
      let best = null, val = -Infinity; for (const a of ve) { if (!seguro(a)) continue; const it = s.it.find((q) => q.x === a.x && q.z === a.z), w = alcanza(a), quien = Math.min(...s.players.map((r, j) => (j !== seat && R.vivo(r) ? Math.abs(R.donde(s, r, t).x - a.x) + Math.abs(R.donde(s, r, t).z - a.z) : 99))), n = (it ? (it.k === 5 ? -6 : 9) : 0) + Math.min(2, w.caja) * 3 + w.gente * 4 - quien * (0.12 + listo * 0.25) - a.n * 0.55 + azar() * 2.4 + (s.mda < t + 9000 ? -(Math.abs(a.x - 5) + Math.abs(a.z - 6)) * 0.9 : 0); if (n > val) { val = n; best = a; } }
      meta = best && { x: best.x, z: best.z }; terco = t + 1800;
    }
    const a = meta && ve.find((q) => q.x === meta.x && q.z === meta.z); if (!a) { meta = null; return di(ir({ n: 0 })); } return di(ir(a));
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.8, 0.6, 0.5, 0.4][i]));
