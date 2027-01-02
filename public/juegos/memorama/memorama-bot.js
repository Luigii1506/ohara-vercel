// Quien juega solo: se acuerda de lo que se ha volteado, pero no de todo (según la dificultad), y se le va olvidando. Cuando Pudding cambia cartas, a veces les sigue la pista y a veces no.
// Solo ve lo mismo que una persona: lo que está volteado en `abre`. Ver motor/computadora.js.
import { juega as entra, movida } from "./memorama-reglas.js";
const azar = (n) => Math.floor(Math.random() * n), uno = (l) => l[azar(l.length)], MEMORIA = { 1: 0.5, 2: 0.62, 3: 0.72, 4: 0.84 };
export function crearBots(lugares) {
  const B = lugares.map((i) => ({ i, sabe: new Map(), toca: 0, n: -1 })), vistas = new Set(); let tablero = -1, cambio = "";
  return (s, t, juega) => {
    if (s.b !== tablero) { tablero = s.b; vistas.clear(); cambio = ""; for (const b of B) { b.sabe.clear(); b.toca = 0; b.n = -1; } }
    if (s.phase !== "juega" && s.phase !== "cambia") return; const M = MEMORIA[s.level] ?? 0.62;
    for (const o of s.abre) { const k = `${o.c}.${o.t}`; if (vistas.has(k)) continue; vistas.add(k); for (const b of B) { if (Math.random() < (o.i === b.i ? M + 0.15 : M)) b.sabe.set(o.c, o.k); if (Math.random() < (1 - M) * 0.5 && b.sabe.size) b.sabe.delete(uno([...b.sabe.keys()])); } }
    if (s.cambio && cambio !== `${s.b}.${s.cambio.t}`) { cambio = `${s.b}.${s.cambio.t}`; for (const b of B) { const sigue = Math.random() < M, antes = new Map(b.sabe); for (const g of s.cambio.l) g.forEach((c, k) => { const a = g[(k + g.length - 1) % g.length]; if (!sigue) return; if (antes.has(a)) b.sabe.set(c, antes.get(a)); else b.sabe.delete(c); }); } }
    if (s.phase !== "juega" || t < s.wait) return;
    for (const b of B) {
      const { i, sabe } = b; if (!entra(s, i)) continue; if (!s.juntos) { if (s.turno !== i || s.abre.some((o) => o.x)) continue; const id = s.n * 2 + s.abre.length; if (b.n !== id) { b.n = id; b.toca = t + (s.abre.length ? 750 + azar(900) : 900 + azar(1000)); } } else if (t < s.players[i].libre) { b.toca = Math.max(b.toca, s.players[i].libre + 250 + azar(700)); continue; }
      if (t < b.toca) continue; const libres = s.mesa.flatMap((q, c) => (q < 0 && !movida(s, c) && !s.abre.some((o) => o.c === c) ? [c] : [])); if (!libres.length) continue;
      const mia = s.abre.find((o) => o.i === i && !o.x), conoce = (k, no) => libres.find((c) => c !== no && sabe.get(c) === k), nuevas = libres.filter((c) => !sabe.has(c)); let c = mia ? conoce(mia.k) : undefined;
      if (c === undefined && s.juntos) { const o = s.abre.find((q) => q.x !== 1 && conoce(q.k) !== undefined); if (o) c = conoce(o.k); }
      if (c === undefined && !mia) c = libres.find((a) => sabe.has(a) && conoce(sabe.get(a), a) !== undefined);
      c ??= uno(nuevas.length ? nuevas : libres); juega(i, s.juntos ? { c, b: s.b, t } : { c, n: s.n }); b.toca = t + 800 + azar(900);
    }
  };
}
