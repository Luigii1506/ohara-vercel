// Las computadoras de «El ocho loco de Law»: ven lo mismo que una persona (su mano, la carta de arriba y cuántas le quedan a cada quien), nunca las cartas de los demás. Cada una con su forma de ser.
// Ver motor/computadora.js.
import { col, GESTOS, loco, LOCO4, MAS2, queda, seLePaso, sigue, val } from "./ocho-reglas.js";
export function crearBots(lugares) {
  const ellas = new Map(lugares.map((i, k) => [i, { k: -1, a: 0, d: null, saco: null, olvida: 0.12 + ((k * 31) % 20) / 100, grita: 0, deuda: null, ojo: new Map(), gesto: 0 }]));
  /** El color que más trae. */
  const favorito = (m) => { const n = [0, 0, 0, 0]; for (const c of m) if (!loco(c)) n[col(c)] += 1 + (val(c) > 9 ? 0.3 : 0); const top = Math.max(...n); return top ? n.indexOf(top) : Math.floor(Math.random() * 4); };
  function escoge(s, i) {
    const m = s.players[i].m, van = m.filter((c) => queda(s, c)); if (!van.length) return { j: "t" }; const a = s.players[sigue(s, i)].m.length, peligro = a <= 2, resto = (c) => { const l = [...m]; l.splice(l.indexOf(c), 1); return l; };
    const nota = (c) => { const r = resto(c), sig = r.filter((x) => loco(x) || col(x) === (loco(c) ? favorito(r) : col(c)) || val(x) === val(c)).length; return sig + (loco(c) ? (m.length > 3 && !peligro ? -6 : 1) : 0) + (c === LOCO4 ? (peligro ? 8 : 0) : val(c) > 9 && !loco(c) ? (peligro ? 5 : 0.8) : 0) + (val(c) === MAS2 && peligro ? 1 : 0) + Math.random() * 1.5; };
    const c = van.sort((x, y) => nota(y) - nota(x))[0], d = { j: "c", c }; if (loco(c)) d.o = favorito(resto(c)); if (s.siete && val(c) === 7) d.q = s.players.map((p, q) => [q, p.m.length]).filter(([q]) => q !== i && s.players[q].in).sort((x, y) => x[1] - y[1])[0][0]; return d;
  }
  return (s, t, juega) => {
    if (s.phase !== "play" || t < s.wait) return;
    for (const [i, yo] of ellas) {
      const p = s.players[i]; if (!p.in) continue;
      if (p.debe !== yo.deuda) { yo.deuda = p.debe; yo.grita = p.debe === null ? 0 : p.debe + (Math.random() < yo.olvida ? 9e6 : 500 + Math.random() * 500); } if (p.debe !== null && t >= yo.grita) { juega(i, { u: 1 }); continue; }
      // Cachar a quien se le pasó gritar
      s.players.forEach((q, j) => { if (j === i || q.debe === null || yo.ojo.get(j)?.de === q.debe) return; yo.ojo.set(j, { de: q.debe, a: q.debe + (Math.random() < 0.45 ? 9e6 : 1700 + Math.random() * 2600) }); }); for (const [j, o] of yo.ojo) if (t >= o.a) { yo.ojo.set(j, { ...o, a: 9e15 }); if (s.players[j].debe === o.de && seLePaso(s.players[j], t)) juega(i, { z: j }); }
      if (s.paso !== "turno" || s.turno !== i) continue;
      if (yo.k !== s.tn || yo.saco !== s.saco) { const otra = yo.k === s.tn; yo.k = s.tn; yo.saco = s.saco; yo.d = escoge(s, i); if (s.saco !== null && yo.d.j === "t") yo.d = { j: "p" }; yo.a = t + (otra ? 700 : 850) + Math.random() * (otra ? 500 : 1500); if (t > yo.gesto && Math.random() < 0.04) { yo.gesto = t + 15000; juega(i, { e: Math.floor(Math.random() * GESTOS) }); } }
      if (t >= yo.a) { if (!juega(i, { k: s.tn, ...yo.d })) juega(i, { k: s.tn, j: s.saco !== null ? "p" : "t" }); yo.a = t + 500; }
    }
  };
}
