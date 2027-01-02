// Quien juega solo en «La ruta del Grand Line»: en el tablero decide como cualquiera (solo con lo que se ve) y en el juego de la ronda juega la computadora de ese juego.
//   crearBots = conBots(BOTS, GAMES) → lugares → paso(s, t, juega). BOTS = { juego: crearBots }; GAMES = sus reglas (por `relleno`, los que maneja la sala en los wavers).
import { pasos } from "./ruta-mapa.js";
import { PRECIO, ROBA_PON, escoge, faltaPara, orden, turno } from "./ruta-reglas.js";
const azar = (n) => Math.floor(Math.random() * n), uno = (l) => l[azar(l.length)];

/** ¿Usa algo antes de tirar? */
function objeto(s, i) {
  const p = s.players[i], va = orden(s).find((j) => j !== i), f = faltaPara(s, p.n), tengo = (o) => p.ob.includes(o); if (p.uso) return null;
  if (tengo("burst") && p.oro >= PRECIO && f > 4) return { u: "burst" };
  if (tengo("justo") && p.oro >= PRECIO && f >= 1 && f <= 10) return { u: "justo", n: f };
  if (tengo("room") && p.oro >= PRECIO) { const c = s.players.map((q, j) => [faltaPara(s, q.n), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0])[0]; if (c && c[0] > 0 && c[0] + 5 < f) return { u: "room", a: c[1] }; }
  if (tengo("doble") && !p.lento && (f > 8 || p.ob.length > 2) && Math.random() < 0.7) return { u: "doble" };
  if (tengo("lento") && Math.random() < 0.6) return { u: "lento", a: va };
  if (tengo("bomba") && Math.random() < 0.6) return { u: "bomba" }; return null;
}
function decide(s) {
  const { i, ops } = s.op, p = s.players[i];
  if (s.phase === "cruce") return Math.random() < 0.85 ? s.op.def : azar(ops.length);
  if (s.phase === "elige") return azar(ops.length);
  if (s.phase === "reta") return Math.random() < 0.6 ? s.op.def : azar(ops.length);
  if (s.phase === "perona") { const pon = ops.findIndex((o) => o.q === "pon"), rico = ops.reduce((m, o, k) => (o.q === "oro" && (m < 0 || s.players[o.a].oro > s.players[ops[m].a].oro) ? k : m), -1); if (pon >= 0 && p.oro >= ROBA_PON) return pon; return rico >= 0 && s.players[ops[rico].a].oro >= 7 ? rico : -1; }
  const sobra = p.oro - (faltaPara(s, p.n) < 9 ? PRECIO : 4), l = ops.map((o, k) => [o, k]).filter(([o]) => ({ doble: 5, lento: 4, bomba: 5, justo: 9, room: 10, burst: 18 })[o] <= sobra); return l.length ? uno(l)[1] : -1;
}
export const conBots = (BOTS, GAMES = {}) => (lugares) => {
  let k = -1, cuando = 0, dentro = null, id = -1; const yaCargo = new Set();
  return (s, t, juega) => {
    if (s.phase === "juego") {
      const g = s.juego; if (id !== g.id) { id = g.id; dentro = BOTS[g.key]([...new Set([...g.quien.flatMap((q, j) => (lugares.includes(q) ? [j] : [])), ...(GAMES[g.key]?.relleno?.(g.s) ?? [])])]); }
      return dentro(g.s, t, (j, d) => (g.quien[j] === undefined ? false : juega(g.quien[j], { g: g.id, j: d })));
    }
    if (s.k !== k) { k = s.k; cuando = t + 700 + azar(1100); yaCargo.clear(); }
    if (s.phase === "orden") { for (const i of lugares) if (!s.orden.includes(i) && t > s.at + 500 + i * 260) juega(i, { k: s.k, d: 1 }); return; }
    if (s.phase === "anuncia") { for (const i of lugares) if (!yaCargo.has(i)) { yaCargo.add(i); juega(i, { l: 1, g: s.juego.id }); } return; }
    if (t < cuando) return; const i = turno(s);
    if (s.phase === "tira" && lugares.includes(i)) { const o = objeto(s, i); if (!o || !juega(i, { k: s.k, ...o })) juega(i, { k: s.k, d: 1 }); cuando = t + 900; return; }
    if (escoge(s) && lugares.includes(s.op.i)) { juega(s.op.i, { k: s.k, o: decide(s) }); cuando = t + 900; }
  };
};
