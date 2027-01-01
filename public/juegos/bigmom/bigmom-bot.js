// Quien juega solo: duda entre dos o tres postres y avienta uno. Si le toca esconder, escoge cualquiera y luego señala uno: a veces miente. NO sabe cuál es el malo (solo el que
// escondió él mismo). Ver motor/computadora.js.
import { cuantos, quedan } from "./bigmom-reglas.js";
import { volando } from "../motor/sacrificio-reglas.js";
const azar = (n) => Math.floor(Math.random() * n), uno = (l) => l[azar(l.length)];
export function crearBots(lugares) {
  let de = "", plan = [];
  return (s, t, juega) => {
    if (volando(s) || t < (s.wait || 0)) return; const key = `${s.phase}${s.n}.${s.m}`;
    if (key !== de) {
      de = key; plan = []; const dura = s.until - s.at;
      if (s.phase === "play" && lugares.includes(s.turno)) { const l = quedan(s); let q = t + 350 + azar(300); for (let k = azar(3); k >= 0; k--) { const h = uno(l); plan.push([q, s.turno, { n: s.n, h }]); q += 380 + azar(520); } q = Math.min(q, s.at + dura * 0.75); plan.push([q, s.turno, { n: s.n, d: s.sen && Math.random() < 0.3 ? s.sen.d : uno(l) }]); }
      if (s.phase === "play" && s.hide >= 0 && lugares.includes(s.hide) && Math.random() < 0.5) plan.push([t + 300 + azar(900), s.hide, { m: s.m, s: uno(quedan(s)) }]);
      if (s.phase === "esconde" && lugares.includes(s.hide)) { const l = s.mesa.map((_, i) => i).sort(() => Math.random() - 0.5); plan.push([t + 900 + azar(900), s.hide, { m: s.m, e: l.slice(0, cuantos(s.level, l.length)) }]); }
      plan.sort((a, b) => a[0] - b[0]);
    }
    while (plan.length && plan[0][0] <= t) { const [, i, d] = plan.shift(); juega(i, d); }
  };
}
