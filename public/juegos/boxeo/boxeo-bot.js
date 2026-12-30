// Quien juega solo en «Boxeo pirata» (la prueba, la jugada contra la computadora y la sala privada). No hace trampa: ve lo que pasó `ve` ms después, como una
// persona, y con eso decide. `crearBot({ level, ve, … })` → bot.piensa(est, i, t) → "g" | "e" | null
import { aire, conContra, cuenta, estado, NIVEL } from "./boxeo-reglas.js";
/** Por dificultad: cuánto tarda en reaccionar, cada cuánto se avienta (ms) y qué tanto aprovecha el contragolpe. */
const COMO = { 1: { ve: 560, ataca: 1500, listo: 0.62 }, 2: { ve: 455, ataca: 1150, listo: 0.7 }, 3: { ve: 398, ataca: 950, listo: 0.8 }, 4: { ve: 345, ataca: 780, listo: 0.88 } };
export function crearBot({ level = 2, rnd = Math.random, ...como } = {}) {
  const N = NIVEL[level], c = { ...COMO[level], ...como }, gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;
  let vio = null, esquivo = null, proximo = 0, plan = null, dolio = null, tuvo = null;
  return { c, piensa(b, i, t) {
    const yo = b.p[i], el = b.p[1 - i], e = estado(yo, t); if (b.fin) return null; if (!proximo) proximo = t + 350 + rnd() * c.ataca;
    // Vio venir el golpe: a ver si alcanza
    if (el.e === "arma" && vio !== el.t0) { vio = el.t0; esquivo = Math.max(t, el.t0 + (el.q === 4 ? 900 : c.ve - (el.q === 3 ? -40 : 0)) + gauss() * 105); }
    if (el.e !== "arma" && esquivo !== null && t > esquivo + 60) esquivo = null;
    if (esquivo !== null && t >= esquivo && el.e === "arma") { if (e === "libre" || (e === "arma" && t < yo.t0 + (yo.tc - yo.t0) * 0.5)) { esquivo = null; plan = null; return "e"; } if (e !== "libre") esquivo = null; }
    // Acaba de esquivar: contragolpe
    if (conContra(yo, t) && tuvo !== yo.k) { tuvo = yo.k; plan = rnd() < c.listo ? { t: t + 70 + rnd() * 190, a: "g" } : null; }
    // Le pegaron: a veces adivina el que sigue, a veces contesta
    if (yo.h && dolio !== yo.h.t && e === "herido") { dolio = yo.h.t; const q = rnd(); plan = yo.h.q >= 3 ? null : q < 0.44 ? { t: yo.l + rnd() * 90, a: "e" } : q < 0.7 ? { t: yo.l + 20 + rnd() * 120, a: "g" } : null; proximo = Math.max(proximo, yo.l + 200); }
    if (plan && t >= plan.t) { const { a } = plan; if (e === "libre") { plan = null; return a; } if (e !== "sigue" && e !== "herido") plan = null; return null; }
    if (plan || e !== "libre") { if (e === "sigue" && yo.c && !plan) plan = rnd() < 0.74 ? { t: yo.l + (rnd() < 0.55 ? 0 : 90 + rnd() * 330), a: "g" } : null; return null; }
    const a = aire(yo, t); if (el.e === "arma" || a < 1.6) return null;
    const vendido = estado(el, t) === "cansado" && t - el.t0 > c.ve; if (t >= proximo || (vendido && rnd() < 0.06)) { proximo = t + N.arma[0] + c.ataca * (0.4 + rnd() * 1.2) * (a < 3 ? 1.5 : 1); return "g"; }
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
