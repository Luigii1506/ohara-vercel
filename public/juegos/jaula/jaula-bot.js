// Quien juega solo en la prueba, en la sala privada y en las simulaciones. Solo ve lo mismo que una persona: piensa unas cuantas vueltas que podría dar, mira cuál lo deja vivir más
// y con más lugar, y de vez en cuando le cierra el paso a alguien. Va leyendo los hilos que la sala ya tiene hechos (no copia el estado): por eso es ligero aunque jueguen siete.
import * as R from "./jaula-reglas.js";
import { volando } from "../motor/sacrificio-reglas.js";
/** Cada plan son tramos: [para qué lado, cuánto]. Las vueltas van en medios grados y lo derecho en pasitos. */
const PLANES = [[[0, 80]], [[-1, 54]], [[1, 54]], [[-1, 117]], [[1, 117]], [[-1, 216]], [[1, 216]], [[-1, 378]], [[1, 378]], [[-1, 720]], [[1, 720]], [[0, 9], [-1, 216]], [[0, 9], [1, 216]], [[0, 18], [-1, 360]], [[0, 18], [1, 360]]], VE = 66;
/** `listo` 0–1: cada cuánto piensa y qué tan fino maneja · `malo` 0–1: qué tanto se cruza. Regresa `piensa(estado, hora)` → { d } (a dónde apunta) o null (sigue igual). */
export function crearBot(seat, listo = 0.6, azar = Math.random, malo = 0.4) {
  let sig = 0, quiere = 0, ronda = -1, victima = -1, cambia = 0;
  return function piensa(s, t) {
    const p = s.players[seat]; if (!R.vivo(p) || t < sig) return null; if (ronda !== s.ronda) { ronda = s.ronda; quiere = 0; sig = t + 60 + azar() * 160; victima = -1; return null; } sig = t + 70 + azar() * (170 - listo * 110);
    const C = R.hilos(s), c = R.NIVEL[s.level], en = Math.max(s.n, Math.floor((t - s.at) / R.PASO)), dx = [], dz = []; const paso = (o, g) => { o.h = (o.h + g * c.w + R.GIROS) % R.GIROS; const q = R.hacia(o.h); o.x += q.x * c.v; o.z += q.z * c.v; };
    /** Dónde va alguien a esta hora, con lo que ya apretó. */
    const ahorita = (i, extra = 0) => { const q = s.players[i], o = { x: q.x, z: q.z, h: q.h, i }; let d = q.d; const l = s.cola.filter((m) => m.i === i); for (let n = s.n + 1; n <= en + extra; n++) { while (l.length && l[0].t <= R.hora(s, n)) d = l.shift().d; paso(o, R.giro(o.h, d, c.w)); if (i !== seat) { dx.push(o.x); dz.push(o.z); } } return o; };
    const otros = s.players.flatMap((q, i) => (i !== seat && R.vivo(q) ? [ahorita(i, 16)] : [])), yo = ahorita(seat), T2 = (R.TOCA + 500) ** 2;
    const pega = (x, z, n, mas) => { if (R.afuera(s, n + 6, x, z, mas) || R.toca(s, C, seat, en + 1, x, z, mas) >= 0) return true; for (let k = 0; k < dx.length; k++) { const a = dx[k] - x, b = dz[k] - z; if (a * a + b * b < T2) return true; } return false; };
    if (t > cambia) { cambia = t + 1500 + azar() * 2500; victima = azar() < malo && otros.length ? otros.map((o) => [Math.hypot(o.x - yo.x, o.z - yo.z), o.i]).sort((a, b) => a[0] - b[0])[0][1] : -1; }
    const presa = otros.find((o) => o.i === victima), meta = presa ? { x: presa.x + R.hacia(presa.h).x * 14000, z: presa.z + R.hacia(presa.h).z * 14000 } : null; let mejor = -1e9, elige = 0, cuanto = 0;
    for (const plan of PLANES) {
      const o = { x: yo.x, z: yo.z, h: yo.h }; let k = 0, libre = 0, f = 0, q = 0; for (; k < VE; k++) { while (f < plan.length && q * (plan[f][0] ? c.w : 1) >= plan[f][1]) { f++; q = 0; } paso(o, f < plan.length ? plan[f][0] : 0); q++; if (k % 2 && pega(o.x, o.z, en + k, k > 40 ? 500 : 250)) break; }
      if (k > VE * 0.6) for (let a = -3; a <= 3; a++) { const w = R.hacia((o.h + a * 60 + R.GIROS) % R.GIROS); let l = 0; while (l < 7 && !pega(o.x + w.x * (l + 1) * 4200, o.z + w.z * (l + 1) * 4200, en + k + l * 5, 0)) l++; libre += l; }
      const g = plan[0][0]; let vale = Math.min(k, VE) * 10 + libre * 6 + (g === quiere ? 14 : 0) + (g === 0 ? 8 : 0) + azar() * (60 - listo * 45); if (meta && k >= VE * 0.9) vale -= Math.hypot(o.x - meta.x, o.z - meta.z) / 900; if (vale > mejor) { mejor = vale; elige = g; cuanto = g ? Math.min(plan[0][1], 330) : 0; }
    }
    const va = s.cola.findLast((m) => m.i === seat)?.d ?? p.d, d = (yo.h + elige * cuanto + R.GIROS) % R.GIROS, falta = Math.abs(((d - (va ?? yo.h) + R.GIROS * 1.5) % R.GIROS) - R.GIROS / 2); quiere = elige; return falta <= c.w ? null : { d };
  };
}
/** Los que juegan solos en una mesa: `lugares` = cuáles. Uno es más aventado que los demás. */
export function crearBots(lugares) {
  const bots = lugares.map((i) => ({ i, piensa: crearBot(i, [0.62, 0.56, 0.66, 0.45, 0.52, 0.6, 0.48, 0.58][i], Math.random, i % 4 === 3 ? 0.85 : 0.35) }));
  return (s, t, juega) => { if (s.phase !== "play" || volando(s) || t < s.wait) return; for (const { i, piensa } of bots) { const d = piensa(s, t); if (d) juega(i, { q: s.players[i].q + 1, t, ...d }); } };
}
