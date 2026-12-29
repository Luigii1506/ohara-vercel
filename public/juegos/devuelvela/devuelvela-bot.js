// Quien juega solo: le pega cuando llega la bala, con un error que depende de la dificultad; a veces cae en el globo o lo hace. Ver motor/computadora.js.
const campana = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5, FALLA = { 1: 66, 2: 56, 3: 45, 4: 36 };
export function crearBots(lugares) {
  let plan = null;
  return (s, t, juega) => {
    const { pel } = s; if (s.phase !== "juego" || pel.fallo !== null || !lugares.includes(pel.a)) return; const id = `${s.round}·${pel.n}`;
    if (plan?.id !== id) { const cae = pel.tipo === "globo" && Math.random() < 0.13; plan = { id, at: cae ? pel.sale + (pel.llega - pel.sale) * 0.62 : pel.llega + campana() * FALLA[s.level] * (pel.tipo === "remate" || pel.tipo === "haki" ? 1.5 : 1), k: pel.n > 1 && Math.random() < 0.17 ? 0 : 1 }; }
    if (!plan.done && t >= plan.at) { plan.done = true; juega(pel.a, { r: s.round, n: pel.n, t: plan.at, k: plan.k }); }
  };
}
