// Los que juegan solos en «La mesa de Luffy»: comen a su ritmo, ven venir las manos, roban al que más tiene y a veces echan chile. Cada quien con sus mañas; uno siempre es más malo.
//   const paso = crearBots([1, 2, 3]) → paso(s, t, juega) cada cuadro
import { volando } from "../motor/computadora.js";
import { COME, ENCHILA, JALA, PINCHA, ROBA, TOMA, adolorido, conChile, enchilado, esCarne, pinchable, puedeComer, puedeEnchilar, puedeJalar, puedePinchar, puedeRobar, puedeTomar, suma, vivo } from "./banquete-reglas.js";

const entre = (a, b) => a + Math.random() * (b - a);
/** ritmo = ms entre bocados · cuida = de cada mano que viene, qué tan seguido la ve · ve = lo que tarda en reaccionar · roba = descanso entre robos · malo = qué tanto le gusta el chile (0–1). */
export const manera = (o = {}) => ({ ritmo: entre(360, 470), cuida: entre(0.35, 0.65), ve: entre(330, 520), roba: entre(600, 1700), malo: Math.random() < 0.3 ? 0.9 : 0.2, ...o });
export function crearBots(lugares, maneras = {}) {
  const de = new Map(lugares.map((i, k) => [i, { ...manera(maneras[i] ?? (k === lugares.length - 1 ? { malo: 0.9, roba: entre(500, 1100) } : {})), come: 0, saca: 0, salsa: 0, visto: new Map(), echa: 0 }]));
  return (s, t, juega) => {
    if (s.phase !== "play" || t < s.wait || t > s.until || volando(s)) return;
    for (const [i, m] of de) {
      const p = s.players[i]; if (!vivo(p) || enchilado(p, t)) continue; let n = 0; const hace = (g, x = {}) => juega(i, { q: s.players[i].q + 1, t, g, ...x }) !== false && ++n;
      for (let k = 0; k < s.players.length; k++) { // las manos que vienen a su plato
        if (k === i || !pinchable(s, i, k, t)) continue; const b = s.players[k].b, id = `${k}.${b.q}`; if (!m.visto.has(id)) { if (m.visto.size > 40) m.visto.clear(); m.visto.set(id, Math.random() < m.cuida ? b.a + m.ve * entre(0.8, 1.5) : null); }
        const cuando = m.visto.get(id); if (cuando !== null && t >= cuando && puedePinchar(p, t)) { m.visto.set(id, null); hace(PINCHA, { j: k, v: b.q }); break; }
      }
      if (t >= m.come && puedeComer(p, t)) { m.come = t + m.ritmo * entre(0.85, 1.35); hace(COME); }
      if (n || p.b || adolorido(p, t)) continue;
      if (conChile(s, i)) { if (!m.echa) m.echa = t + entre(350, 900); if (t >= m.echa) { const van = s.players.flatMap((q, j) => (puedeEnchilar(s, i, j, t) ? [j] : [])).sort((a, b) => s.players[b].score - s.players[a].score); if (van.length) { m.echa = 0; hace(ENCHILA, { j: van[Math.random() < 0.6 ? 0 : Math.floor(Math.random() * van.length)] }); } } continue; }
      m.echa = 0; if (t >= m.salsa && puedeTomar(s, i, t)) { m.salsa = t + entre(900, 2200); if (Math.random() < m.malo * 0.45) { hace(TOMA); continue; } }
      if (puedeJalar(s, i, t)) { if (!m.jala) m.jala = t + entre(60, 260); if (t >= m.jala) { m.jala = 0; hace(JALA); } continue; }
      if (t < m.saca) continue;
      const van = s.players.flatMap((q, j) => (puedeRobar(s, i, j, t) && q.plato.length ? [[j, suma(q.plato.slice(-3)) + (q.plato.some(esCarne) ? 4 : 0) + Math.random() * 3]] : [])).sort((a, b) => b[1] - a[1]); m.saca = t + m.roba * entre(0.6, 1.4); if (van.length) hace(ROBA, { j: van[0][0] });
    }
  };
}
