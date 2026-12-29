// Quien juega solo en las pruebas de «Las manotas de Robin» (y en la jugada contra la computadora). No hace trampa: ve lo que pasó `ve` ms después,
// como una persona, y con eso decide. `crearBot({ level, ve, muerde, ataca })` → bot.piensa(est, i, t) → "b" | "m" | null
import { AVISO, cuenta, NIVEL, seAburre, VOLTEA } from "./manotas-reglas.js";
/** Por dificultad: cuánto tarda en reaccionar, qué tanto cae con un brinco falso y cada cuánto se avienta (ms). */
const COMO = { 1: { ve: 560, muerde: 0.36, ataca: 2300 }, 2: { ve: 475, muerde: 0.32, ataca: 1700 }, 3: { ve: 420, muerde: 0.28, ataca: 1350 }, 4: { ve: 365, muerde: 0.26, ataca: 1050 } };
export function crearBot({ level = 2, rnd = Math.random, ...como } = {}) {
  const N = NIVEL[level], c = { ...COMO[level], ...como }; let plan = null, visto = null, vio = null, yoVe = 0, proximo = 0, robin = 0, salto = null;
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;
  return { c, piensa(b, i, t) {
    const yo = b.p[i], el = b.p[1 - i]; if (!proximo) proximo = t + 500 + rnd() * c.ataca; if (b.fin) return null;
    if (yo.s !== null && plan) { if (yo.k === null && t >= plan.t) { plan = null; return "m"; } return null; } if (yo.s === null) plan = null; else return null;
    if (t < yo.l) return null;
    // Vio brincar al otro: a veces se adelanta
    if (el.s !== null && visto !== el.s) { visto = el.s; salto = rnd() < c.muerde ? el.s + c.ve * 0.72 + gauss() * 60 : null; }
    if (salto !== null && t >= salto) { salto = null; return "b"; }
    // Vio la voltereta (o la mano que ya salió): brinca
    const sale = el.k !== null ? el.k : b.mano?.de === 1 - i && b.mano.r1 === null ? b.mano.t - N.caida : null;
    if (sale !== null) { if (vio !== sale) { vio = sale; salto = null; yoVe = sale + c.ve + gauss() * 78; } if (t >= yoVe) { yoVe = Infinity; return "b"; } return null; }
    const R = seAburre(b); if (t > R - AVISO + c.ve && robin !== R) { const llega = R + N.mano + (b.par === i ? N.vuelta : 0) * 1; if (t >= llega - N.salto * 0.5 + gauss() * 30) { robin = R; return "b"; } return null; }
    if (b.mano && t < b.mano.fin - N.caida - VOLTEA - 60) return null;
    if (t >= proximo && el.s === null) { proximo = t + c.ataca * (0.45 + rnd() * 1.1); const q = rnd(); if (q < 0.42) plan = { t: t + VOLTEA + rnd() * 50 }; else if (q < 0.8) plan = { t: t + N.salto * (0.45 + rnd() * 0.36) }; else plan = { t: Infinity }; return "b"; }
    // El otro ya viene cayendo: es el momento
    if (el.s !== null && el.k === null && t - el.s > c.ve && t - el.s < N.salto * 0.6 && rnd() < 0.012) return "m";
    return null;
  } };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export function crearBots(lugares) {
  let bots = null;
  return (s, t, juega) => {
    if (s.phase !== "juego") return; bots ??= lugares.map((i) => ({ i, bot: crearBot({ level: s.level }) })); const b = cuenta(s.base, s.q, t);
    for (const { i, bot } of bots) { const a = bot.piensa(b, i, t); if (a) juega(i, { r: s.round, n: s.players[i].n + 1, a, t: Math.round(t) }); }
  };
}
