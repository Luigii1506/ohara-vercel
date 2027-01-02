// Quien juega solo en la prueba, en la sala privada y en las simulaciones. Solo sabe lo que sabría una persona: lo que tiene a la vista, lo que siente cerca y qué calderos burbujean.
import * as R from "./plaga-reglas.js";
import { CUERPO, mapa, OLLA, ve } from "./plaga-mapa.js";
import { caminantes } from "../motor/computadora.js";
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), LADO = 0.55, redes = new Map();
/** El lugar en cuadritos, para saber por dónde se da la vuelta. */
function red(n) {
  const m = mapa(n); if (redes.has(m)) return redes.get(m); const w = Math.floor((m.W * 2) / LADO), h = Math.floor((m.H * 2) / LADO), ox = -((w - 1) * LADO) / 2, oz = -((h - 1) * LADO) / 2, libre = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = ox + i * LADO, z = oz + j * LADO; libre[j * w + i] = Math.abs(x) < m.W - 0.35 && Math.abs(z) < m.H - 0.35 && !m.muros.some((q) => x > q.x0 - 0.36 && x < q.x1 + 0.36 && z > q.z0 - 0.36 && z < q.z1 + 0.36) && !m.ollas.some((o) => lejos(o, { x, z }) < OLLA + 0.36) ? 1 : 0; }
  const pos = (c) => ({ x: ox + (c % w) * LADO, z: oz + Math.floor(c / w) * LADO }), celda = (p) => { const i = Math.round((p.x - ox) / LADO), j = Math.round((p.z - oz) / LADO); let best = -1, bd = 1e9; for (let r = 0; r < 4 && best < 0; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= w || z >= h || !libre[z * w + x]) continue; const d = lejos(pos(z * w + x), p); if (d < bd) { bd = d; best = z * w + x; } } return best; };
  const VA = [[1, 10], [-1, 10], [w, 10], [-w, 10], [w + 1, 14], [w - 1, 14], [-w + 1, 14], [-w - 1, 14]];
  /** Qué tan lejos queda cada cuadrito, caminando (en metros). `cierra(c, l)` = por ahí no. Por montones de la misma distancia: cada cuadrito se revisa una sola vez. */
  const N = w * h, fijos = new Map(), campo = (de, cierra = null) => {
    const d = new Float32Array(N).fill(1e9), q = [[]], u = LADO / 10, vez = new Int32Array(N).fill(1e9); for (const c of de) if (c >= 0) { vez[c] = 0; q[0].push(c); }
    for (let k = 0; k < q.length; k++) for (const c of q[k] ?? []) { if (vez[c] !== k || d[c] < 1e9) continue; d[c] = k * u; for (const [v, n] of VA) { const o = c + v, lado = (o % w) - (c % w); if (o < 0 || o >= N || !libre[o] || Math.abs(lado) > 1) continue; const l = k + n; if (l >= vez[o] || (n > 10 && (!libre[c + lado] || !libre[o - lado])) || (cierra && cierra(o, l * u))) continue; vez[o] = l; (q[l] ??= []).push(o); } }
    return d;
  };
  /** Lo que no se mueve (calderos, puertas) se saca una vez. */
  const fijo = (p) => { const c = celda(p); if (!fijos.has(c)) fijos.set(c, campo([c])); return fijos.get(c); };
  const g = { m, w, h, pos, celda, campo, fijo, VA }; redes.set(m, g); return g;
}
/** `listo` 0–1: qué tan rápido reacciona y qué tan bien juega. Regresa `piensa(vista, hora)` → { d, g } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random) {
  let sig = 0, antes = -2, meta = null, hasta = 0, ronda = "", tras = -1, suelta = 0, visto = null, valor = 0.6 + azar() * 0.5, ultimo = null, atorado = 0;
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.vivo(p) || t < s.wait + 150 || t < sig || R.tirado(p, t) || R.cayendo(p, t)) return null; if (ronda !== `${s.ronda}.${s.duelo}.${p.malo}`) { ronda = `${s.ronda}.${s.duelo}.${p.malo}`; meta = visto = null; tras = -1; }
    const G = red(s.players.length), m = G.m, me = R.donde(s, p, t), yo = G.celda(me); sig = t + 80 + azar() * (240 - listo * 150);
    const otros = s.players.flatMap((q, i) => { if (i === seat || !R.vivo(q)) return []; const o = R.donde(s, q, t); return [{ i, q, o, l: lejos(o, me), ve: ve(m, me.x, me.z, o.x, o.z) }]; }), siento = otros.filter((e) => e.ve || e.l < 3.4);
    /** Camina hacia allá dando la vuelta a lo que estorbe. */
    const camina = (d) => { let c = yo, f = yo; for (let k = 0; k < 9; k++) { let b = c; for (const [v] of G.VA) { const o = c + v; if (o >= 0 && o < d.length && Math.abs((o % G.w) - (c % G.w)) <= 1 && d[o] < d[b] - 0.01) b = o; } if (b === c) break; c = b; const q = G.pos(c); if (!k || (ve(m, me.x, me.z, q.x, q.z, CUERPO * 0.85) && !m.ollas.some((o) => { const dx = q.x - me.x, dz = q.z - me.z, u = Math.max(0, Math.min(1, ((o.x - me.x) * dx + (o.z - me.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(me.x + dx * u - o.x, me.z + dz * u - o.z) < OLLA + CUERPO * 0.9; }))) f = c; else break; } const q = G.pos(f); return f === yo ? -1 : R.rumbo(q.x - me.x, q.z - me.z); };
    const a = (q) => camina(G.campo([G.celda(q)])); let d = -1, g = 0; const puerta = s.puerta && m.puertas[s.puerta.i];
    if (!p.malo) {
      const malos = siento.filter((e) => e.q.malo && !R.tirado(e.q, t)), cerca = [...malos].sort((x, y) => x.l - y.l)[0], lleno = R.trabaja(s, seat, t), miedo = puerta ? 2 : lleno >= 0 ? 2.6 + valor * (1 - s.ollas[lleno].k / R.llena(s)) * 2.4 : 4.6;
      if (cerca && cerca.l < miedo) { // huir a donde llegue antes que ellos
        const dI = G.campo(malos.map((e) => G.celda(e.o))), mio = G.campo([yo], (c, l) => l > 9 || l + 0.5 > dI[c]); let best = -1, bk = -1e9; for (let c = 0; c < mio.length; c++) { if (mio[c] > 9) continue; const q = G.pos(c); let k = Math.min(dI[c], 12) - mio[c] * 0.35 + (ve(m, cerca.o.x, cerca.o.z, q.x, q.z) ? 0 : 1.6); if (puerta) k -= lejos(q, puerta) * 0.5; if (k > bk) { bk = k; best = c; } }
        d = best >= 0 && best !== yo ? camina(G.campo([best])) : R.rumbo(me.x - cerca.o.x, me.z - cerca.o.z); meta = null;
      } else if (puerta) d = lejos(me, puerta) < 1.4 ? R.rumbo(puerta.x + puerta.nx - me.x, puerta.z + puerta.nz - me.z) : camina(G.fijo({ x: puerta.x - puerta.nx * 0.5, z: puerta.z - puerta.nz * 0.5 }));
      else if (lleno >= 0 && lejos(me, s.ollas[lleno]) < R.CERCA - 0.15) d = -1;
      else {
        if (meta === null || !s.ollas[meta] || s.ollas[meta].ok || t > hasta) { const k = s.ollas.map((o, i) => (o.ok ? 1e9 : lejos(o, me) + azar() * 5 + siento.filter((e) => !e.q.malo && lejos(e.o, o) < 2.4).length * 6 - (o.k / R.llena(s)) * 5)); meta = k.indexOf(Math.min(...k)); hasta = t + 6000; if (k[meta] >= 1e9) meta = null; }
        if (meta !== null) d = camina(G.fijo(s.ollas[meta])); else if (s.duelo) d = -1;
      }
      if (R.puede(p, t)) { const who = R.alcance(s, seat, t); if (who >= 0) { const q = s.players[who], o = R.donde(s, q, t), ax = o.x - me.x, az = o.z - me.z; if (q.malo ? azar() < 0.2 + listo * 0.4 : (puerta && azar() < 0.1) || (malos.some((e) => { const bx = e.o.x - me.x, bz = e.o.z - me.z; return e.l < 6 && (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) || 1) > 0.35; }) && azar() < 0.1 + listo * 0.25)) { g = 1; d = R.rumbo(ax, az); } } }
    } else {
      const presas = siento.filter((e) => !e.q.malo); let mejor = presas.find((e) => e.i === tras && t < suelta); if (!mejor && presas.length) { mejor = presas.map((e) => ({ ...e, k: e.l + (R.tirado(e.q, t) ? -2.5 : 0) + azar() * 1.5 })).sort((x, y) => x.k - y.k)[0]; tras = mejor.i; suelta = t + 900 + azar() * 1500; }
      if (mejor) {
        visto = { x: mejor.o.x, z: mejor.o.z, t }; const lead = Math.min(0.5, mejor.l / 9) * listo, v = mejor.q.k ? { x: 0, z: 0 } : { x: mejor.q.vx, z: mejor.q.vz }; d = mejor.l < 2.2 && mejor.ve ? R.rumbo(mejor.o.x + v.x * lead - me.x, mejor.o.z + v.z * lead - me.z) : a({ x: mejor.o.x + v.x * lead, z: mejor.o.z + v.z * lead });
        const salto = R.NIVEL[s.level].salto; if (R.puede(p, t) && t > s.at + R.VENTAJA && mejor.ve) { const tt = 0.33, fx = mejor.o.x + v.x * tt - me.x, fz = mejor.o.z + v.z * tt - me.z, l = Math.hypot(fx, fz), h = R.rumbo(fx, fz); if (l < salto * (0.55 + listo * 0.4) && ve(m, me.x, me.z, me.x + fx, me.z + fz, 0.3) && azar() < 0.12 + listo * 0.4) { d = h; g = 1; } }
      } else { // patrulla: lo último que vio, la puerta, o el caldero que burbujea
        if (visto && (t - visto.t > 4000 || lejos(visto, me) < 1)) visto = null; if (!visto && (!meta || t > hasta || lejos(meta, me) < 1.8)) { const hierven = s.ollas.filter((o) => o.n > 0); meta = puerta ? { x: puerta.x - puerta.nx * (1 + azar() * 2), z: puerta.z - puerta.nz * (1 + azar() * 2) } : hierven.length && azar() < 0.5 + listo * 0.3 ? hierven[Math.floor(azar() * hierven.length)] : s.ollas.length ? s.ollas[Math.floor(azar() * s.ollas.length)] : m.afuera[Math.floor(azar() * 8)]; hasta = t + 3500 + azar() * 2500; }
        d = a(visto ?? meta);
      }
    }
    if (d >= 0 && ultimo && lejos(ultimo, me) < 0.05 && antes === d) { if (++atorado > 5) { atorado = 0; d = Math.floor(azar() * R.RUMBOS); } } else atorado = 0; ultimo = { ...me };
    if (!g && d === p.d && d === antes) return null; antes = d; return g ? { d, g: 1 } : { d };
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.65, 0.5, 0.4, 0.55, 0.45, 0.6, 0.5][i]));
