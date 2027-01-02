// Las computadoras de «El Nervioso de Hawkins»: ven lo mismo que una persona (la carta, la cuenta y las manos de los demás) y tardan lo que una persona. Ver motor/computadora.js.
import { coincide, juega, LIMITE } from "./nervioso-reglas.js";
const campana = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
export function crearBots(lugares) {
  const ellas = lugares.map((i) => ({ i, k: -1, at: 0, r: 0, listo: true, calma: 450 + Math.random() * 130, z: -1, amaga: 0 }));
  return (s, t, juegaCon) => {
    if (s.phase !== "play" || s.paso !== "tira" || !s.carta || t < s.wait) return; const q = s.carta; if (t < q.at) return;
    for (const b of ellas) {
      if (!juega(s.players[b.i])) continue;
      if (b.k !== q.k) { b.k = q.k; const si = coincide(s), va = si ? Math.random() > 0.015 : Math.random() < 0.006; b.r = Math.round(b.calma + campana() * 190 + (q.o ? 60 : 0) + (Math.random() < 0.05 ? 450 : 0)); b.at = q.at + b.r; b.listo = !va || b.r > LIMITE; }
      if (s.z && s.z.at !== b.z && s.z.i !== b.i) { b.z = s.z.at; if (b.listo && Math.random() < 0.13) { b.r = Math.max(120, Math.round(t - q.at + 240 + Math.random() * 120)); b.at = q.at + b.r; b.listo = false; } }
      if (!b.listo && t >= b.at) { b.listo = true; juegaCon(b.i, { k: q.k, r: b.r, t: b.at }); }
      else if (s.maldad && b.listo && !coincide(s) && t > b.amaga && t - q.at < 250) { b.amaga = t + 9000 + Math.random() * 16000; if (Math.random() < 0.5) juegaCon(b.i, { z: 1 }); }
    }
  };
}
