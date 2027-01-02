// Quien juega solo en la prueba, en la sala privada y en las simulaciones. Solo ve lo mismo que una persona: las puertas rotas, las que ya son pared y a los demás. Nunca mira `sabe`.
import * as R from "./puertas-reglas.js";
import * as M from "./puertas-mapa.js";
import { caminantes } from "../motor/computadora.js";
/** `listo` 0–1: qué tan rápido reacciona. Regresa `piensa(vista, hora)` → { d, g, a, v } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random) {
  let sig = 0, ronda = -1, fila = -1, meta = -1, lance = 0; const malo = 0.25 + azar() * 0.6, miedo = azar(); // miedo = qué tanto espera a que otro abra
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.juega(s, seat) || s.corte || t < s.wait + 60 || t < sig) return null; if (ronda !== s.ronda) { ronda = s.ronda; fila = -1; sig = t + 60 + azar() * 340; return null; }
    if (p.de >= 0) { sig = t + 190 + azar() * 190; return { d: p.d, g: 1 }; } if (R.caido(p, t)) return null; sig = t + 80 + azar() * (200 - listo * 110); const me = R.donde(s, seat, t), f = M.FILAS[p.fi];
    let X = me.x * 0.6, Z = M.META - 3, frena = false;
    if (f) {
      const l = Array.from({ length: f.n }, (_, j) => f.base + j), abiertas = l.filter((k) => s.rotas[k]), quedan = l.filter((k) => !s.rotas[k] && !s.marcas[k]), lejos = (k) => Math.abs(M.puertaX(k) - me.x), dist = me.z - f.z;
      if (abiertas.length) { meta = abiertas.sort((a, b) => lejos(a) - lejos(b))[0]; fila = p.fi; } else if (fila !== p.fi || !quedan.includes(meta)) { // escoge una que nadie sepa; mejor si alguien más ya va para otra
        fila = p.fi; meta = quedan.map((k) => [lejos(k) + azar() * 3.5, k]).sort((a, b) => a[0] - b[0])[0]?.[1] ?? f.base; }
      X = M.puertaX(meta); Z = f.z - 1.4; const delante = s.players.some((q, j) => j !== seat && R.juega(s, j) && q.fi === p.fi && q.z < me.z - 0.4 && q.z > f.z);
      if (!abiertas.length && miedo > 0.55 && dist < 2.6 && dist > 1.3 && s.players.some((q, j) => j !== seat && R.juega(s, j) && q.fi === p.fi) && (t % 5000 < 1500) && !delante) frena = true; // el miedoso deja pasar a otro
      if (dist > 1.5 && Math.abs(X - me.x) > 0.5) Z = Math.max(f.z + 1, me.z - Math.max(0.6, Math.abs(X - me.x) * 1.1 + (dist - 2.2) * 0.5));
    }
    // los garrotes: si va a pegar, espera atrás de la sombra o le saca la vuelta
    const c = R.cada(s), e = R.seg(s, t); if (c && !s.duelo) M.GARROTE.forEach((o, j) => { const g = M.garrote(j, e, c), va = g.baja >= 0 || g.falta < 1, d = me.z - o.z; if (!va || azar() > 0.55 + listo * 0.4) return; if (M.debajo(o, me.x, me.z, 0.5)) { Z = me.z - 3; frena = false; } else if (d > 0 && d < o.f + 2.2 && M.debajo({ ...o, f: 9 }, me.x, o.z, 0.4)) { if (d < o.f + 1) frena = true; X = o.s > 0 ? -2.6 : 2.6; } });
    const d = frena ? -1 : R.rumbo(X - me.x, Z - me.z);
    if (s.maldad && R.puede(s, seat, t)) {
      if (p.ag >= 0) { // lo lanza contra una puerta que nadie sabe, o para atrás
        if (!lance) lance = t + 250 + azar() * 900; const h = R.hacia(d >= 0 ? d : p.f); if (t > lance && (f && me.z - f.z < 5.5 && h.z < -0.8 || t > p.agT - 450)) { lance = 0; const atras = !f || azar() < 0.35; return { d: atras ? 12 + Math.floor(azar() * 9) : d >= 0 ? d : 48, a: 1 }; }
      } else { lance = 0; const v = R.apunta(s, seat, t); if (v >= 0 && azar() < malo * 0.22) return { d: d >= 0 ? d : p.d, a: 1, v }; }
    }
    if (me.aire && !p.cl && p.ag < 0 && azar() < 0.25 && f && s.rotas[meta]) return { d, g: 1 }; if (!me.aire && d >= 0 && azar() < 0.012) return { d, g: 1 };
    return d === p.d ? null : { d };
  };
}
/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.75, 0.5, 0.4, 0.65, 0.45, 0.55, 0.35][i % 8]));
