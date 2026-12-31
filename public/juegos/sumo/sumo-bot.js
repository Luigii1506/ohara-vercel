// Quien juega solo en la prueba, en la sala privada y en las simulaciones. Nunca ve a dónde apuntan los demás: se imagina varias cosas que podrían hacer, prueba unos cuantos
// lanzamientos con las reglas de verdad (`lanza`) y se queda con el que mejor le sale. Ver motor/computadora.js.
import * as R from "./sumo-reglas.js";
import { volando } from "../motor/sacrificio-reglas.js";
const PI = Math.PI, flecha = (x, z, f) => { const m = Math.hypot(x, z) || 1, k = Math.min(100, Math.max(0, f)); return [Math.trunc((x / m) * k), Math.trunc((z / m) * k)]; };
/** `listo` 0–1: cuántos lanzamientos prueba y qué tan derecho le sale · `malo` 0–1: qué tanto busca sacar a alguien en vez de cuidarse. Regresa la flecha. */
export function piensa(s, seat, listo = 0.6, malo = 0.5, azar = Math.random) {
  const yo = s.players[seat], otros = s.players.flatMap((p, i) => (R.vivo(p) && i !== seat ? [{ i, x: p.x, z: p.z }] : [])), r = R.anillo(s), r2 = R.anillo(s, s.turno + 1), L = R.alcance(s), fuerza = (d) => (d / L) * 100;
  /** Lo que podría hacer alguien: irse contra el que tiene más cerca, meterse al centro o quedarse. */
  const supone = (o) => { const q = azar(); if (q < 0.4) { const v = [yo, ...otros.filter((w) => w !== o)].map((w) => [Math.hypot(w.x - o.x, w.z - o.z), w]).sort((a, b) => a[0] - b[0])[0]; return flecha(v[1].x - o.x, v[1].z - o.z, fuerza(v[0]) + azar() * 45); } const d = Math.hypot(o.x, o.z); return q < 0.75 ? flecha(-o.x + (azar() - 0.5) * r2, -o.z + (azar() - 0.5) * r2, fuerza(d) * (0.5 + azar() * 0.6)) : null; };
  const mundos = Array.from({ length: 2 + Math.round(listo * 2) }, () => otros.map((o) => ({ ...o, a: supone(o) }))), ideas = [null]; for (const o of otros) { const d = Math.hypot(o.x - yo.x, o.z - yo.z); for (const k of [8, 30, 60]) ideas.push(flecha(o.x - yo.x, o.z - yo.z, fuerza(d) + k)); }
  for (let k = 0; k < 5 + listo * 7; k++) { const a = azar() * 2 * PI, d = Math.sqrt(azar()) * Math.max(0.3, r2) * 0.85; ideas.push(flecha(Math.cos(a) * d - yo.x, Math.sin(a) * d - yo.z, fuerza(Math.hypot(Math.cos(a) * d - yo.x, Math.sin(a) * d - yo.z)))); }
  let mejor = -1e9, elige = null; for (const a of ideas) { let vale = (1 - listo) * azar() * 8; for (const m of mundos) { const j = R.lanza([{ i: seat, x: yo.x, z: yo.z, a }, ...m], r, r2, L, { paso: 0.025 }), f = j.fin.get(seat); vale += (f ? 9 + 3 * (1 - Math.hypot(f[0], f[1]) / Math.max(0.5, r2)) : (j.caen.find((c) => c.i === seat)?.n ?? 0) * 0.02 - 1) / mundos.length; for (const c of j.caen) if (c.i !== seat) vale += (c.j === seat ? 2 + malo * 4 : 1.5) / mundos.length; } if (vale > mejor) { mejor = vale; elige = a; } }
  if (!elige) return null; const g = (azar() - 0.5) * (1 - listo) * 0.5, k = 1 + (azar() - 0.5) * (1 - listo) * 0.4, c = Math.cos(g), e = Math.sin(g); return flecha(elige[0] * c - elige[1] * e, elige[0] * e + elige[1] * c, Math.hypot(...elige) * k);
}
/** Los que juegan solos en una mesa: `lugares` = cuáles. Apuntan, a veces cambian de idea y al acabarse el tiempo dicen «esta es la última». */
export function crearBots(lugares) {
  let num = -1, plan = []; const listo = [0.72, 0.6, 0.78, 0.5, 0.66, 0.55, 0.7, 0.6], malo = [0.5, 0.7, 0.4, 1, 0.5, 0.8, 0.3, 0.9];
  return (s, t, juega) => {
    if (s.phase !== "play" || volando(s) || t < s.wait) return;
    if (num !== s.num) { num = s.num; const dura = s.until - Math.max(s.at, s.wait); plan = lugares.flatMap((i) => Array.from({ length: Math.random() < 0.45 ? 2 : 1 }, (_, k) => ({ i, at: Math.max(s.at, s.wait) + dura * (0.15 + k * 0.4 + Math.random() * 0.3) }))); }
    for (const x of plan) if (!x.ya && t >= x.at) { x.ya = true; if (R.vivo(s.players[x.i])) { juega(x.i, { n: s.num, a: piensa(s, x.i, listo[x.i], malo[x.i]) }); return; } } // uno por vuelta: no se juntan
    if (t >= s.until) for (const i of lugares) if (R.vivo(s.players[i]) && !s.players[i].f) juega(i, { n: s.num, a: s.players[i].a, f: 1 });
  };
}
