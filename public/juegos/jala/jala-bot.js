// Quien juega solo en «La cuerda de Enies Lobby»: ve el botón, tarda lo que tarda una persona, a veces se equivoca, y en el silbato aprieta y aguanta. Ver ../motor/computadora.js.
import * as R from "./jala-reglas.js";
const campana = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1; // −1 … 1, casi siempre cerca de 0
/** `listo` = qué tan rápido es cada uno (ms que tarda en ver y tocar); si no se dice, cada quien es distinto. */
export function crearBots(lugares, listo) {
  const B = new Map(lugares.map((i) => [i, { ms: listo?.[i] ?? 405 + Math.random() * 110, mal: 0.025 + Math.random() * 0.03, k: "", t: 0, g: null }]));
  return (s, t, juega) => {
    if (s.phase !== "jala" || s.fin || t < s.wait) return;
    const v = structuredClone(R.view(s)); R.cuenta(v, t); if (v.fin) return; // lo que ve un teléfono a esa hora: la sala todavía espera un poco antes de contarlo
    for (const [i, b] of B) {
      const p = v.players[i], q = () => s.players[i].q + 1, g = v.ag.find((x) => t >= x.a - 40 && t < x.u);
      if (g) { if (b.g !== g.a) { b.g = g.a; b.t = g.a + 290 + Math.max(-120, campana() * 130) + Math.random() * 60; b.suelta = Math.random() < 0.1 ? b.t + 900 : 0; b.va = false; } if (!b.va && t >= b.t) { b.va = true; juega(i, { q: q(), t, b: 0 }); } else if (b.va && b.suelta && t > b.suelta) { b.suelta = 0; b.va = false; b.t = t + 520; juega(i, { q: q(), t, b: -1 }); } continue; }
      const k = `${s.ronda}.${p.k}.${p.m}.${p.mal}.${b.g}`; if (k !== b.k) { b.k = k; b.t = Math.max(p.sl, t) + (p.m ? 90 + Math.random() * 90 : b.ms * (1 + campana() * 0.3)); continue; } if (t < b.t || R.resbalado(p, t)) continue;
      const bien = R.bits(p.b & ~p.m), malos = [0, 1, 2, 3].filter((x) => !(p.b & (1 << x))); b.t = t + 300; juega(i, { q: q(), t, b: Math.random() < b.mal && malos.length ? malos[Math.floor(Math.random() * malos.length)] : bien[0] });
    }
  };
}
