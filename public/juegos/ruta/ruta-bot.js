// Quien juega solo en «La ruta del Grand Line»: en el tablero decide como cualquiera (solo con lo que se ve) y en el juego de la ronda juega la computadora de ese juego.
//   crearBots = conBots(BOTS, GAMES) → lugares → paso(s, t, juega). BOTS = { juego: crearBots }; GAMES = sus reglas (por `relleno`, los que maneja la sala en los wavers).
import { pasos } from "./ruta-mapa.js";
import { OBJETOS, PRECIO, ROBA_PON, escoge, faltaPara, orden, sirve } from "./ruta-reglas.js";
const azar = (n) => Math.floor(Math.random() * n), uno = (l) => l[azar(l.length)];

/** ¿Usa algo antes de tirar? */
function objeto(s, i) {
  const p = s.players[i], va = orden(s).find((j) => j !== i), f = faltaPara(s, p.n), tengo = (o) => p.ob.includes(o) && sirve(s, i, o); if (p.uso) return null;
  if (tengo("burst") && p.oro >= PRECIO && f > 4) return { u: "burst" };
  if (tengo("justo") && p.oro >= PRECIO && f >= 1 && f <= 10) return { u: "justo", n: f };
  if (tengo("room") && p.oro >= PRECIO) { const c = s.players.map((q, j) => [faltaPara(s, q.n), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0])[0]; if (c && c[0] > 0 && c[0] + 5 < f) return { u: "room", a: c[1] }; }
  if (tengo("doble") && (f > 8 || p.ob.length > 2) && Math.random() < 0.7) return { u: "doble" };
  if (tengo("lento") && Math.random() < 0.6) return { u: "lento", a: va };
  if (tengo("bomba") && Math.random() < 0.6) return { u: "bomba" }; return null;
}
function decide(s, i) {
  const { ops, def } = escoge(s, i), fase = s.phase === "mar" ? s.t[i].phase : s.phase, p = s.players[i];
  if (fase === "cruce") return Math.random() < 0.85 ? def : azar(ops.length);
  if (fase === "elige") return azar(ops.length);
  if (fase === "reta") return Math.random() < 0.6 ? def : azar(ops.length);
  if (fase === "perona") { const pon = ops.findIndex((o) => o.q === "pon"), rico = ops.reduce((m, o, k) => (o.q === "oro" && (m < 0 || s.players[o.a].oro > s.players[ops[m].a].oro) ? k : m), -1); if (pon >= 0 && p.oro >= ROBA_PON) return pon; return rico >= 0 && s.players[ops[rico].a].oro >= 7 ? rico : -1; }
  const sobra = p.oro - (faltaPara(s, p.n) < 9 ? PRECIO : 4), l = ops.map((o, k) => [o, k]).filter(([o]) => OBJETOS[o].$ <= sobra); return l.length ? uno(l)[1] : -1;
}
export const conBots = (BOTS, GAMES = {}) => (lugares) => {
  let cuando = 0, dentro = null, id = -1, id2 = -1; const yaCargo = new Set(), mios = {};
  return (s, t, juega) => {
    if (s.phase === "juego") {
      const g = s.juego; if (id !== g.id) { id = g.id; dentro = BOTS[g.key]([...new Set([...g.quien.flatMap((q, j) => (lugares.includes(q) ? [j] : [])), ...(GAMES[g.key]?.relleno?.(g.s) ?? [])])]); }
      return dentro(g.s, t, (j, d) => (g.quien[j] === undefined ? false : juega(g.quien[j], { g: g.id, j: d })));
    }
    if (s.phase === "anuncia") {
      const g = s.juego; if (id2 !== g.id) { id2 = g.id; yaCargo.clear(); cuando = t + 1500 + azar(1500); } for (const i of lugares) if (!yaCargo.has(i)) { yaCargo.add(i); juega(i, { l: 1, g: g.id }); }
      if (g.duelo && t > cuando) for (const i of lugares) if (!g.quien.includes(i) && g.votos[i] === undefined) { juega(i, { g: g.id, v: azar(2) }); cuando = t + 300 + azar(600); return; } return;
    }
    // Cada quien a su paso: todos navegan a la vez.
    for (const i of lugares) {
      const q = s.phase === "mar" ? s.t[i] : s; if (q.phase !== "tira" && !escoge(s, i)) continue; const m = (mios[i] ??= { k: -1, t: 0 }); if (m.k !== q.k) { m.k = q.k; m.t = t + 500 + azar(1300); } if (t < m.t) continue; m.t = t + 900;
      if (q.phase === "tira") { const o = objeto(s, i); if (!o || !juega(i, { k: q.k, ...o })) juega(i, { k: q.k, d: 1 }); } else juega(i, { k: q.k, o: decide(s, i) });
    }
  };
};
