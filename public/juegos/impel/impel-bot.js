// Quien juega solo en la prueba, en la sala privada y en las simulaciones: escoge una pieza, la pone cerca de por donde se pasa y corre. Para correr busca su camino con la misma cuenta del juego
// (impel-busca.js) y luego se equivoca como la gente: aprieta tarde, se detiene a pensar y vuelve a buscar desde donde quedó.
import * as R from "./impel-reglas.js";
import { buscador } from "./impel-busca.js";
import { volando } from "../motor/computadora.js";
const azar = (a, b) => a + Math.random() * (b - a), uno = (l) => l[Math.floor(Math.random() * l.length)];

/** Por dónde pasa una ruta (para poner la pieza donde estorbe). */
function camino(m, ruta) { const e = R.nace(), l = []; let b = 0; for (const q of ruta) { R.pideBrinco(e, b, +q); b = +q; for (let i = 0; i < R.TRAMO; i++) R.paso(m, e, b); l.push([e.x + R.ANCHO / 2, e.y + R.ALTO / 2]); } return l; }

/** `listo` 0–1: qué tan poco se equivoca. `piensa(estado, hora, juega)` manda sus propias jugadas. */
export function crearBot(seat, listo = 0.6) {
  let ronda = -1, fase = "", hora = 0, pos = null, veces = 0, plan = null, busca = null, falla = 0, espera = 0, antes = 0, piensa = 36;
  const corre = (s, m, p, t, juega) => {
    const va = R.pasoDe(s, t), manda = (n, b) => juega(seat, { q: p.q + 1, n, b });
    if (plan) {
      const q = plan; while (q.k < q.ruta.length && q.n0 + q.k * R.TRAMO + q.tarde <= va + 2) {
        const b = +q.ruta[q.k], n = q.n0 + q.k * R.TRAMO + q.tarde; if (b !== q.b) {
          if (!q.tarde && q.k > 3 && Math.random() < falla) { q.tarde = Math.round(azar(3, 10)); q.corta = q.k + Math.round(azar(2, 6)); continue; } // aprieta tarde: ya no va a caer donde pensaba
          manda(n, b); q.b = b;
        }
        if (q.corta && q.k >= q.corta) { plan = null; espera = va + 4; return; } q.k++;
      }
      if (q.k >= q.ruta.length) { plan = null; espera = va + 12; } return;
    }
    if (va < espera) return; const yo = structuredClone(p); R.corre(m, yo, va); if (yo.fin) return;
    if (!busca) {
      if (!yo.e.su) { if (yo.b & 4) manda(va + 1, yo.b & 3); return; } // primero que caiga en algo
      if (yo.b) manda(va + 1, 0); const n0 = va + Math.round(azar(10, 26) + (1 - listo) * 26); yo.b = 0; yo.c = []; R.corre(m, yo, n0); if (yo.fin) return; busca = { n0, x: yo.e.x, y: yo.e.y, b: buscador(m, 3400, { e: { ...yo.e, vx: 0, gu: 0 }, n: n0 }, 14) }; return;
    }
    const r = busca.b.sigue(5, piensa); if (!r) return; const { n0, x, y } = busca, T = Math.round(m.T * 60), ruta = r.ruta ?? r.alto; busca = null; if (!ruta) { espera = va + 40; return; }
    let n = n0; while (n < va + 1) n += T; if (Math.abs(yo.e.x - x) > 0.02 || yo.e.y !== y) return; plan = { ruta, n0: n, k: 0, b: 0, tarde: 0, corta: 0 }; // las trampas van a ritmo: lo mismo vale una vuelta después
  };
  return function (s, t, juega) {
    piensa = Math.round(36 * Math.min(4, Math.max(1, (t - antes) / 16))); antes = t; // si la sala va lenta, piensa más en cada vuelta: así no se queda abajo
    const p = s.players[seat]; if (!p.in || volando(s)) return; if (s.phase !== fase || s.ronda !== ronda) { fase = s.phase; ronda = s.ronda; veces = 0; pos = null; if (fase === "escoge") hora = t + azar(700, 4200); if (fase === "pon") hora = t + azar(1200, 3600); if (fase === "lista") { plan = busca = null; espera = 0; falla = (1 - listo) * 0.16; } }
    if (s.phase === "escoge") { if (t < hora || p.tiene >= 0) return; juega(seat, { e: Math.random() < 0.5 ? 0 : uno([1, 2]) }); hora = t + 500; return; }
    if (s.phase === "pon") {
      if (p.puso || t < hora) return; const k = R.trae(p); if (!k) return;
      if (!pos) { // unos cuantos lugares por vuelta, cerca de por donde se pasa
        const l = camino(R.torre(s), s.ruta); for (let i = 0; i < 4 && !pos; i++) { veces++; const viejas = s.piezas.filter((q) => q.r < s.ronda), b = k === "bomba" ? uno(viejas) : null, [x, y] = uno(l.slice(6)), lejos = 1.6 + veces * 0.02, q = b ? { k, x: b.x, y: b.y, g: 0 } : { k, x: Math.floor(x + azar(-lejos, lejos)), y: Math.floor(y + azar(-lejos, lejos)), g: Math.random() < 0.4 ? 1 : 0 }; if (!R.cabe(s, q)) continue; const m = R.con(s, q), yo = m.malas.find((o) => !o.id); if (!(yo && R.tapada(yo) && veces < 60) && R.sirve(m, s.ruta)) pos = [q.x, q.y, q.g]; } // una trampa tapada no sirve de nada
        if (pos) { hora = t + azar(500, 2600); juega(seat, { f: pos }); } return;
      }
      const q = { k, x: pos[0], y: pos[1], g: pos[2] }; if (R.cabe(s, q) && R.sirve(R.con(s, q), s.ruta)) juega(seat, { p: pos }); else { pos = null; hora = t + 250; } return;
    }
    if (s.phase === "lista" && !busca && !plan) { const n0 = Math.round(azar(8, 24) + (1 - listo) * 40); busca = { n0, x: p.x0, y: 0, b: buscador(R.torre(s), 3400, { e: R.nace(p.x0), n: n0 }, 14) }; return; }
    if (s.phase === "lista" && busca) { if (!busca.r) busca.r = busca.b.sigue(5, piensa); return; }
    if (s.phase !== "play" || t < s.wait || p.fin) return;
    if (busca?.r) { const { r, n0 } = busca; busca = null; if (r.ruta ?? r.alto) plan = { ruta: r.ruta ?? r.alto, n0, k: 0, b: 0, tarde: 0, corta: 0 }; } corre(s, R.torre(s), p, t, juega);
  };
}
/** Los que juegan solos en una mesa (motor/computadora.js). */
export function crearBots(lugares, listos) { const bots = lugares.map((i) => crearBot(i, listos?.[i] ?? [0.62, 0.74, 0.5, 0.66, 0.56, 0.7, 0.45, 0.6][i] ?? 0.6)); return (s, t, juega) => { for (const b of bots) b(s, t, juega); }; }
