// Quien juega solo en «Duelo de patadas» (la prueba, la jugada contra la computadora y la sala privada). No hace trampa: al otro lo ve como iba hace `ve` ms,
// como una persona, y calcula a ojo a dónde va. `crearBot({ level, ve, … })` → bot.piensa(b, i, t) → "b" | "p" | "r" | null
import { cuenta, PASO, puede } from "./patadas-reglas.js";
/** Por dificultad: cuánto tarda en ver · cada cuánto brinca (ms) · qué tan seguido patea cuando sí le da · qué tan seguido se quita. */
const COMO = { 1: { ve: 330, brinca: 900, tino: 0.5, quita: 0.35 }, 2: { ve: 250, brinca: 620, tino: 0.68, quita: 0.55 }, 3: { ve: 205, brinca: 460, tino: 0.8, quita: 0.7 }, 4: { ve: 165, brinca: 340, tino: 0.9, quita: 0.82 } };
export function crearBot({ level = 2, rnd = Math.random, ...como } = {}) {
  const c = { ...COMO[level], ...como }, vistos = []; let proximo = 0, piensa = 0, salto = null, alto = 0, peligro = null;
  return { c, piensa(b, i, t) {
    if (b.fin) return null; vistos.push(b); while (vistos.length > 1 && vistos[1].t <= t - c.ve) vistos.shift(); if (!proximo) proximo = t + 250 + rnd() * c.brinca; if (t < piensa) return null; piensa = t + 30;
    // Como cree que está todo: lo suyo de verdad y al otro calculado desde lo que alcanzó a ver
    const antes = vistos[0], atras = Math.max(0, b.t - antes.t), otro = atras >= PASO ? cuenta({ ...antes, fin: null, lim: Infinity }, [], antes.t + atras).p[1 - i] : antes.p[1 - i];
    const cree = (a) => { const s = { ...b, fin: null, lim: Infinity, ev: [], p: i ? [otro, b.p[1]] : [b.p[0], otro] }, r = cuenta(s, a ? [{ t: b.t + 1, i, a }] : [], b.t + 620); return r.fin ? (r.fin.pierde === i ? -1 : 1) : 0; }, yo = b.p[i];
    if (puede(yo, t)) {
      if (salto !== yo.t0) { salto = yo.t0; alto = 0.5 + rnd() * 1.3; } const va = cree("p"); if (va > 0 && rnd() < c.tino) return "p"; if (va < 0) return null;
      const queda = b.lim - t, lejos = Math.abs(yo.x) > Math.abs(otro.x); if (yo.vy < 0 && yo.y < alto && rnd() < (queda < 4000 && lejos ? 0.9 : 0.2) && Math.abs(otro.x - yo.x) > 2.9) return "p"; return null; // avanza
    }
    if (yo.e !== "piso") return null;
    if (otro.e === "patea" && peligro !== otro.t0 && cree(null) < 0) { peligro = otro.t0; if (rnd() < c.quita) return cree("r") >= 0 ? "r" : cree("b") >= 0 ? "b" : null; }
    if (t >= proximo) { proximo = t + (0.35 + rnd()) * c.brinca; return rnd() < 0.12 && Math.abs(yo.x) < 3.6 && Math.abs(otro.x - yo.x) < 2.4 ? "r" : "b"; }
    return null;
  } };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export function crearBots(lugares) {
  let bots = null, ronda = 0;
  return (s, t, juega) => {
    if (s.phase !== "juego") return; if (ronda !== s.round || !bots) { ronda = s.round; bots = lugares.map((i) => ({ i, bot: crearBot({ level: s.level }) })); } const b = cuenta(s.base, s.q, t);
    for (const { i, bot } of bots) { const a = bot.piensa(b, i, t); if (a) juega(i, { r: s.round, n: s.players[i].n + 1, a, t: Math.round(t) }); }
  };
}
