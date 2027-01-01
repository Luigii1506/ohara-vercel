// Quien juega solo: se fija en lo que pisan los demás y casi siempre se le queda; donde no sabe, adivina. No ve el camino antes de que alguien lo pise.
// Ver motor/computadora.js.
import { AMAGO, empujaA, enPie, listo, SALTO } from "./puente-reglas.js";
import { volando } from "../motor/computadora.js";
const MEMORIA = [0.72, 0.62, 0.7, 0.56], SUYO = 0.93; // qué tanto se le queda lo que pisa otro, y lo que pisa él
export function crearBots(lugares) {
  const bots = lugares.map((i) => ({ i, ronda: 0, f: -2, at: 0, malo: false, sabe: {} })), visto = {};
  const piensa = (s, b, p, t) => { const f = p.f + 1; b.f = f; b.malo = s.maldad && !b.sabe[f] && Math.random() < 0.6; b.at = Math.max(t, listo(p)) + (b.sabe[f] ? 70 + Math.random() * 240 : 420 + Math.random() * 1000); };
  return (s, t, juega) => {
    if (s.phase !== "play" || volando(s)) return;
    for (const b of bots) if (b.ronda !== s.ronda) Object.assign(b, { ronda: s.ronda, f: -2, sabe: {} });
    s.players.forEach((p, j) => { const id = `${s.ronda}·${p.f}·${p.t}`; if (p.f < 0 || !p.t || visto[j] === id) return; visto[j] = id; for (const b of bots) if (Math.random() < (b.i === j ? SUYO : MEMORIA[b.i % 4])) b.sabe[p.f] = true; });
    for (const b of bots) {
      const { i } = b, p = s.players[i]; if (!enPie(p)) { b.f = -2; continue; } if (s.cierra !== null) return; if (b.f !== p.f + 1) piensa(s, b, p, t);
      if (b.malo && t > listo(p) + 160 && t >= s.wait && empujaA(s, i, t) >= 0) { b.malo = false; if (juega(i, { r: s.ronda, e: 1, t })) b.at = t + AMAGO + SALTO + 260 + Math.random() * 200; }
      if (t < b.at || t < s.wait || p.f + 1 >= s.filas) continue; const f = p.f + 1;
      if (!juega(i, { r: s.ronda, f, s: b.sabe[f] ? s.camino[f] : Math.random() < 0.5 ? 0 : 1, t })) b.at = t + 200;
    }
  };
}
