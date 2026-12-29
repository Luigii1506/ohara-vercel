// Quien juega solo: reacciona en 200 a 350 ms desde que se ve la señal y de vez en cuando cae en un engaño. Ver motor/computadora.js.
export function crearBots(lugares) {
  let plan = [], visto = null, ya = null;
  return (s, t, juega) => {
    if (s.phase !== "guardia") { plan = []; visto = ya = null; return; }
    for (const i of lugares) {
      if (s.amago && s.amago !== visto && Math.random() < 0.09) plan.push({ i, at: s.amago.at + 260, r: null });
      if (s.ya !== null && ya !== s.ya) { const r = Math.round(200 + Math.random() * 150); plan.push({ i, at: s.ya + r + 16, r }); }
    }
    visto = s.amago; ya = s.ya; for (const x of plan) if (!x.done && t >= x.at) { x.done = true; juega(x.i, { r: x.r, t: x.at }); }
  };
}
