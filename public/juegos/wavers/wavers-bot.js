// Las computadoras de «Carrera de wavers»: manejan con el mismo manejo.js que una persona (bot.js) y mandan lo mismo que un teléfono. Corren en la sala (cloudflare-juegos/src/computadoras.ts),
// en la prueba y en la práctica. También siguen por quien se fue (`AUSENTE`). Nadie corre más rápido a escondidas por ir atrás: la fuerza de cada una sale de la dificultad y de su lugar.
import * as M from "./manejo.js";
import { crearBot } from "./bot.js";
import { crearCosas, IMPACTO } from "./objetos.js";
import * as R from "./wavers-reglas.js";
const PASO = 1 / 60, MANDA = 64;
/** Qué tan buenas son: [la más floja, la mejor]. */
export const FUERZA = { 1: [0.05, 0.5], 2: [0.3, 0.8], 3: [0.55, 0.95], 4: [0.75, 1] };
const cm = (v) => Math.round(v * 100);
/** Lo que manda un teléfono de por dónde va. */
export const foto = (w) => ({ p: [cm(w.x), cm(w.y), cm(w.z)], a: Math.round(w.a * 1000) % 6283, v: Math.round(w.v * 10), i: w.i, o: Math.round(w.om * 100), m: R.banderas(w) });
/** La waver de alguien a partir de lo que sabe la sala. */
export function retoma(P, p, v) { const w = M.nueva(P, { v }); Object.assign(w, { x: p.x, y: p.y, z: p.z, a: p.a, i: p.i, v: p.v, recorre: p.e, oro: p.oro }); w.lat = P.lat(w.x, w.z, w.i); if (Math.abs(w.lat) > P.M(w.i).w + P.M(w.i).g + 1 || p.m & (R.B.cae | R.B.saca)) { const c = P.M(w.i); Object.assign(w, { x: c.x, z: c.z, y: c.y, a: c.a, lat: 0 }); } if (!P.M(w.i).piso && !M.sigueVolando(w, P)) { w.aire = w.planea = true; w.vy = 0; } return w; }

export function crearBots(lugares) {
  const gente = new Map(); let cual = "", P = null, cosas = null, antes = 0;
  const nace = (s, i) => {
    const [a, b] = FUERZA[s.level] ?? FUERZA[2], k = s.players.length > 1 ? ((i * 5 + s.carrera * 3 + Math.round(s.sale)) % s.players.length) / (s.players.length - 1) : 0.5, habil = a + (b - a) * k, p = s.players[i];
    const w = retoma(P, p, R.tope(s) * (0.955 + 0.045 * habil)); return { i, habil, w, bot: crearBot((Math.round(s.sale) % 9973) + i * 31 + 3, habil), c: p.c, manda: 0, m: -1, q: p.q, usa: 0, ip: {}, sale: habil > 0.3 ? 0.4 + habil * 0.6 : 0 };
  };
  return (s, t, juega) => {
    if (s.phase !== "play" || t < s.wait) { if (s.phase !== "play") gente.clear(); antes = t; return; }
    const key = `${s.carrera}|${s.sale}`; if (key !== cual) { cual = key; gente.clear(); P = R.pista(s); cosas = crearCosas(P, R.tope(s)); antes = t; } if (t < s.sale) { antes = t; return; }
    for (let i = 0; i < s.players.length; i++) { const p = s.players[i]; if (!p.compu && !lugares.includes(i) && p.fin === null && !p.auto && t - Math.max(p.h, s.sale) > R.AUSENTE) { const b = R.toma(s, i); if (b) gente.delete(i); } } // se fue: sigo yo
    const van = s.players.flatMap((p, i) => (p.compu || lugares.includes(i) || p.auto ? [i] : [])); for (const i of van) if (!gente.has(i)) gente.set(i, nace(s, i)); for (const i of gente.keys()) if (!van.includes(i)) gente.delete(i);
    const h = R.hora(s, t), todos = s.players.map((p, i) => gente.get(i)?.w ?? { x: p.x, y: p.y, z: p.z, a: p.a, v: p.v, i: p.i, recorre: p.e, lat: 0, cae: p.m & R.B.cae, saca: p.m & R.B.saca, pierre: p.m & R.B.pierre, mantra: p.m & R.B.mantra, m: p.m, aire: false, turbo: 0 }), rec = (i) => todos[i].recorre;
    cosas.cuadra(s.cosas); cosas.mueve(t, (j) => ({ rec: todos[j].recorre, lat: todos[j].lat, y: todos[j].y })); for (const b of cosas.vivas.values()) if (b.k === "thor") b.donde = todos[b.j];
    const orden = R.carrera(s, rec), tirado = s.cosas.filter((c) => c.k === "nube").map((c) => ({ i: c.n, lat: P.lat(c.p[0] / 100, c.p[2] / 100, c.n), r: 1 })); let n = Math.min(12, Math.max(0, Math.round((t - antes) / 1000 / PASO))); if (!n) return; antes += n * PASO * 1000; if (t - antes > 300) antes = t;
    for (const g of gente.values()) {
      const p = s.players[g.i], w = g.w; if (p.fin !== null) { if (t - s.sale - p.fin > 2500) continue; }
      if (g.c !== p.c) { gente.delete(g.i); continue; }
      if (g.sale) { M.turbo(w, g.sale, 1.25, 8); g.sale = 0; } w.oro = p.oro; if (p.ch > t && M.entero(w)) w.chico = (p.ch - t) / 1000; else if (p.ch <= t) w.chico = 0;
      for (let k = 0; k < n; k++) { M.avanza(w, g.bot.piensa(w, P, PASO, h - (n - 1 - k) * PASO, tirado), P, PASO); M.rebufo(w, todos, PASO); } for (const o of todos) if (o !== w && !o.m) M.empuja(w, o); w.pasa.length = 0;
      if (p.fin !== null) continue; const di = (d) => juega(g.i, { q: ++g.q, t, c: p.c, bot: 1, ...d }); g.q = Math.max(g.q, p.q);
      // Lo que le pega
      if (M.entero(w)) {
        const o = cosas.toca({ s: g.i, x: w.x, y: w.y, z: w.z, rec: w.recorre }, t); if (o) { const tapa = (o.k === "tiburon" || o.k === "bola") && p.obj.some((q) => q.k === "nube" && t >= q.r); if (!tapa) { M.golpea(w, o.k === "thor" ? "vuela" : "gira"); } else w.inm = 0.8; di({ h: o.id, ...(tapa ? { tapa: 1 } : {}) }); if (o.k !== "thor") cosas.quita(o.id); }
        else { const j = todos.findIndex((q, j) => j !== g.i && (q.mantra || q.pierre) && Math.hypot(q.x - w.x, q.z - w.z) < 1.9 && Math.abs(q.y - w.y) < 3); if (j >= 0 && M.golpea(w, "gira")) di({ h: -1 - j }); else { const k = leDio(s, g.i, w, todos, t); if (k >= 0 && g.ip[k] !== s.players[k].ip) { g.ip[k] = s.players[k].ip; if (M.golpea(w, "gira")) di({ h: -1 - k }); } } }
      }
      if (t - g.manda >= MANDA || R.banderas(w) !== g.m) { g.manda = t; g.m = R.banderas(w); di(foto(w)); }
      // Cajas y oro
      if (!w.cae && !w.saca) { for (let b = 0; b < P.cajas.length; b++) { const q = P.cajas[b]; if (s.objetos && t >= s.cajas[b] && t >= p.ct + R.OTRA_CAJA && Math.abs(q.x - w.x) < 1.6 && Math.abs(q.z - w.z) < 1.6 && Math.abs(q.y - w.y) < 3) { di({ b }); break; } } const l = []; P.oros.forEach((q, b) => { if (t >= s.oros[b] && Math.abs(q.x - w.x) < 1.4 && Math.abs(q.z - w.z) < 1.4 && Math.abs(q.y - w.y) < 2) l.push(b); }); if (l.length) di({ g: l }); }
      objeto(s, P, g, p, w, t, orden, todos, cosas, di);
    }
  };
}
/** ¿Quién acaba de usar su Dial de impacto aquí junto? (−1 = nadie) */
export const leDio = (s, yo, w, todos, t) => s.players.findIndex((q, k) => k !== yo && q.ip && t >= q.ip && t - q.ip < 450 && Math.hypot(todos[k].x - w.x, todos[k].z - w.z) < IMPACTO.r && Math.abs(todos[k].y - w.y) < 5);
/** Cuándo usa lo que trae. */
function objeto(s, P, g, p, w, t, orden, todos, cosas, di) {
  const loco = R.frenetico(p, t), hay = R.listos(p, t); if ((!hay.length && !loco) || w.cae > 0 || w.saca > 0 || w.pierre > 0 || w.golpe > 0) { g.usa = Math.max(g.usa, t + 350); return; } if (t < g.usa) return;
  const a = g.bot.azar, yo = orden.indexOf(g.i), sig = todos[orden[yo - 1]], tras = todos[orden[yo + 1]], dS = sig ? sig.recorre - w.recorre : 999, dT = tras ? w.recorre - tras.recorre : 999, recto = Math.abs(P.M(w.i + 20).curva) < 0.011 && !w.aire, ahi = [...cosas.vivas.values()].some((b) => (b.k === "tiburon" && b.j === g.i && w.recorre - b.rec < 16) || (b.k === "thor" && b.j === g.i && t > b.t1 - 420));
  const quiere = (k) => (k === "oro" ? 1 : k === "dial" || k === "tres" ? (recto && w.turbo <= 0 ? 1 : 0) : k === "nube" ? (dT < 14 || a() < 0.04 ? -1 : 0) : k === "bola" ? (dS > 3 && dS < 26 && recto ? 1 : dT < 12 && a() < 0.1 ? -1 : 0) : k === "tiburon" ? (dS < 90 ? 1 : 0) : k === "impacto" ? (ahi || todos.some((q) => q !== w && Math.hypot(q.x - w.x, q.z - w.z) < IMPACTO.r - 1.5) ? 1 : 0) : 1);
  const lista = loco ? [{ k: p.fk }] : hay; let u = -1, d = 0; for (let i = 0; i < lista.length && !d; i++) { d = loco ? (["nube"].includes(p.fk) ? -1 : 1) : quiere(lista[i].k); if (d) u = i; } if (!d) { g.usa = t + 220; return; }
  const k = lista[u].k, f = foto(w); aplica(w, k, loco ? 0.9 : 1); g.usa = t + (loco ? 430 : 700 + a() * (2600 - g.habil * 1500)); di({ u, d, p: d < 0 || k !== "nube" ? atras(w, k === "nube" ? 1.7 : 0) : f.p, a: f.a, i: w.i, ...(k === "impacto" ? { x: cosas.cerca({ s: g.i, x: w.x, y: w.y, z: w.z }) } : {}) });
}
const atras = (w, m) => [cm(w.x - Math.cos(w.a) * m), cm(w.y), cm(w.z - Math.sin(w.a) * m)];
/** Lo que un objeto le hace a quien lo usa (igual en la pantalla de cada quien). */
export function aplica(w, k) {
  if (k === "dial" || k === "tres") M.turbo(w, M.DIAL.t, M.DIAL.f, 4); if (k === "mantra") w.mantra = M.MANTRA.t; if (k === "silbato") { w.pierre = M.PIERRE.t; w.golpe = 0; w.r = -1; w.aire = w.planea = false; w.der = 0; } if (k === "oro") w.oro = Math.min(10, w.oro + 3); if (k === "impacto") w.inm = Math.max(w.inm, 0.5);
}
