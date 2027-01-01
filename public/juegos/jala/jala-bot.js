// Quien juega solo en «La cuerda de Enies Lobby»: le pica a su ritmo al que brilla; cuando cambia, tarda en darse cuenta (y mientras le sigue picando al de antes), y a veces le da a uno apagado. Ver ../motor/computadora.js.
import * as R from "./jala-reglas.js";
const campana = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1; // −1 … 1, casi siempre cerca de 0
/** `listo` = cuántos toques por segundo da cada uno; si no se dice, cada quien es distinto. */
export function crearBots(lugares, listo) {
  const B = new Map(lugares.map((i) => [i, { ps: listo?.[i] ?? 5.8 + Math.random() * 1.5, mal: 0.004 + Math.random() * 0.006, ve: 0, b: 1, a: 0, t: 0, k: 0 }]));
  return (s, t, juega) => {
    if (s.phase !== "jala" || s.fin || t < s.wait) return; const g = R.brilla(s, t); if (!g) return;
    for (const [i, b] of B) {
      const p = s.players[i]; if (b.r !== s.ronda) { b.r = s.ronda; b.b = g.b; b.hoy = 0.95 + Math.random() * 0.1; } if (b.a !== g.a) { b.a = g.a; b.ve = t + (g === s.tan[0] ? 250 : 400) * (1 + campana() * 0.3); } if (t >= b.ve) b.b = g.b; if (t < b.t || t < s.tan[0].a + 180 || R.resbalado(p, t)) continue;
      const l = R.bits(b.b), malos = [0, 1, 2, 3].filter((x) => !(b.b & (1 << x))), ps = b.ps * b.hoy * (l.length > 2 ? 1.3 : l.length > 1 ? 1.2 : 1); b.t = Math.max(t, b.t + 16) + (1000 / ps) * (1 + campana() * 0.22) - 8;
      juega(i, { q: p.q + 1, t, b: malos.length && Math.random() < b.mal ? malos[Math.floor(Math.random() * malos.length)] : l[b.k++ % l.length] });
    }
  };
}
