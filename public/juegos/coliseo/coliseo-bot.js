// Quien juega solo: cambia de mano mientras se ve y, tapado, la mitad de las veces cambia otra vez. No sabe lo que tapó el otro. Ver motor/computadora.js.
export function crearBots(lugares) {
  let plan = [], de = "";
  return (s, t, juega) => {
    if (s.phase !== "abre" && s.phase !== "tapa") return; const key = `${s.phase}${s.round}${s.empates}`;
    if (key !== de) { de = key; const dura = s.until - s.at; plan = lugares.flatMap((i) => { const n = s.phase === "abre" ? 2 + Math.floor(Math.random() * 4) : Math.random() < 0.5 ? 1 : 0; return Array.from({ length: n }, (_, q) => ({ i, at: s.at + dura * (0.12 + ((q + Math.random() * 0.8) / n) * 0.8), p: Math.floor(Math.random() * 3) })); }); }
    for (const x of plan) if (!x.done && t >= x.at) { x.done = true; juega(x.i, { p: x.p }); }
    if (s.phase === "tapa" && t >= s.until) for (const i of lugares) if (!s.players[i].f) juega(i, { f: 1 });
  };
}
