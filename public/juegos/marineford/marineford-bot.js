// Quien juega solo en «La batalla de Marineford». Sabe jugar con todos. No hace trampa: manda lo mismo que un teléfono y decide cada tantos cuadros, como una persona.
//   const bot = crearBot(lugar, nivel) → bot(b) = { x, y, h, k?, d? } de este cuadro. nivel: 1 flojo · 2 normal · 3 bueno
import { MEDIO, NIVEL, PERSONAJES, QUIENES, cuadroDe, cuenta, golpes } from "./marineford-reglas.js";
/** Hasta dónde llega cada golpe de cada quien, sacado de sus propios números. */
const LLEGA = Object.fromEntries(Object.entries(PERSONAJES).map(([q, P]) => [q, Object.fromEntries(Object.entries(P.golpes).map(([k, G]) => [k, Math.max(...G.m.map((m) => Math.abs(m[1]))) + (G.r ?? 0) + 0.35 + (G.avanza ? (G.avanza[1] - G.avanza[0]) * G.avanza[2] : 0)]))]));
/** De qué a qué distancia sirve su especial de tocar · `tira` = qué tan seguido · `para` = con el de abajo también se defiende · `escudo` = su especial de lado le gana al escudo · `vuelve` = con el de lado regresa al escenario · `sitio` = a qué distancia le gusta pelear (a ratos; también se mete). Un peleador nuevo = su renglón aquí y su jugada en MAÑA. */
const LEJOS = { luffy: { toca: [3.4, 6.6], tira: 0.2, para: true, vuelve: [2.2, 6.6] }, ace: { toca: [3, 12], tira: 0.3, sitio: 4.2, vuelve: [4, 20] }, mihawk: { toca: [3.8, 10], tira: 0.28, para: true, sitio: 2.8 }, crocodile: { toca: [3, 9], tira: 0.2, sitio: 3.8, escudo: true }, kizaru: { toca: [2.6, 13], tira: 0.26, sitio: 4.6, vuelve: [4, 20] },
  hancock: { toca: [3, 9], tira: 0.1, sitio: 3.2, vuelve: [3.5, 20] }, buggy: { toca: [2.4, 5.8], tira: 0.24, sitio: 3.6 }, barbablanca: { toca: [1.4, 4.2], tira: 0.24, sitio: 2.6 } };
/** Lo que cada quien sabe hacer de verdad: la jugada que lo vuelve distinto. Regresa [qué, hacia dónde, cuántos cuadros lo mantiene] o nada. `mio(k)` = lo suyo que anda volando. */
const MAÑA = {
  luffy: ({ cerca, dy, D, r, o }) => (cerca > 2.6 && cerca < 6.4 && Math.abs(dy) < 1.3 && o.e !== "escudo" && r < 0.32 ? ["s", D] : cerca < 2.2 && r > 0.985 ? ["s", "d"] : null),
  ace: ({ cerca, dy, D, r, o, mio, p, s }) => { const L = mio("luz").find((l) => Math.abs(l.x - o.x) < 1.7 && Math.abs(l.y - o.y - 1) < 2 && (l.x - p.x) * s > 0); if (L && cerca > 1.2 && r < 0.6) return Math.abs(L.y - p.y - 1) < 0.9 ? ["s"] : ["j"]; return !mio("luz").length && cerca > 2 && cerca < 6.5 && r < 0.3 ? ["s", "d"] : cerca > 1.5 && cerca < 5 && Math.abs(dy) < 1 && r > 0.9 ? ["s", D] : null; },
  mihawk: ({ cerca, dy, D, r, o }) => (cerca > 1.4 && cerca < 3.9 && Math.abs(dy) < 1.2 && o.e !== "escudo" && r < 0.36 ? ["s", D] : cerca > 2.9 && cerca < 3.7 && Math.abs(dy) < 0.8 && r > 0.86 ? ["a", "d"] : null),
  crocodile: ({ cerca, dy, D, r, o, mio, n }) => (Math.abs(dy) < 1.2 && cerca > 1.8 && cerca < 5.5 && o.seco <= n && r < (o.pesa >= n ? 0.6 : 0.16) ? ["s", D] : !mio("pesada").length && cerca > 1.6 && cerca < 4.8 && r < 0.36 ? ["s", "d"] : Math.abs(dy) < 1 && cerca > 3.5 && cerca < 4.7 && r > 0.6 ? ["a", "d"] : null),
  kizaru: ({ cerca, dy, D, r, mio, p, s }) => { const m = mio("espejo").find((m) => (m.x - p.x) * s > 0 && Math.abs(m.y - p.y - 1) < 1); if (m && r < 0.3) return ["s"]; return !mio("espejo").length && cerca > 3.2 && r < 0.16 ? ["s", "d"] : cerca > 4.6 && Math.abs(dy) < 2 && r < 0.2 ? ["s", D] : cerca > 2.6 && cerca < 6.6 && Math.abs(dy) < 1.5 && r > 0.95 ? ["s", null, 46] : cerca > 1.8 && cerca < 3.4 && r > 0.9 ? ["a", "d"] : null; },
  hancock: ({ cerca, dy, D, r, o, mio, s }) => (cerca < 3.2 && Math.abs(dy) < 1.4 && o.f === -s && r < (o.e === "aturde" || o.e === "tirado" || mio("beso").length ? 0.7 : 0.14) ? ["s", "d"] : !mio("beso").length && cerca > 2.6 && cerca < 9 && Math.abs(dy) < 1.4 && r < 0.34 ? ["s"] : cerca > 2 && cerca < 5.4 && dy > -1 && dy < 2.5 && r > 0.76 ? ["s", D] : null),
  buggy: ({ cerca, dy, D, r, mio, p, s }) => { const m = mio("mano")[0], z = mio("bomba")[0]; if (z && Math.abs(z.x - p.x) < 1.7 && (z.x - p.x) * s > 0 && Math.abs(z.y - p.y) < 1 && cerca > 1.9 && r < 0.6) return ["a"]; if (m && !m.reg) return (m.x - p.x) * s > 0 && Math.abs(m.x - p.x) > cerca - 0.2 && Math.abs(dy) < 1.6 && r < 0.5 ? ["s"] : r < 0.03 ? ["s"] : null; return cerca > 3.5 && Math.abs(dy) < 1 && r < 0.12 ? ["s", D] : !z && cerca > 1.6 && cerca < 5 && r < 0.32 ? ["s", "d"] : cerca > 2 && cerca < 7 && Math.abs(dy) < 1 && r > 0.8 ? ["a", "d"] : null; },
  barbablanca: ({ cerca, dy, D, r, o, mio, p, s }) => { const g = [...mio("quebrada"), ...mio("quebradota")].find((g) => (g.x - p.x) * s > 0 && Math.abs(g.x - p.x) < cerca + 1 && g.t < 52); if (cerca > 2.4 && cerca < 8.5 && Math.abs(dy) < 4 && r < (g ? 0.7 : 0.05)) return ["s", D]; return cerca < 7 && o.pis === p.pis && r > 0.91 ? ["s", "d"] : cerca < 1.9 && Math.abs(dy) < 1 && r > 0.84 ? ["a", "d"] : null; },
};
/** A medio golpe: enlazar (Luffy), los tres tajos (Mihawk) y manejar el carrito (Buggy). */
function sigue(p, o, nivel) {
  const dx = o.x - p.x, dy = o.y - p.y, D = dx > 0 ? "r" : "l", s = Math.sign(dx) || 1, G = golpes(p)[p.a], aire = p.pis < 0;
  if (p.q === "luffy" && p.toco && !p.b && p.t > G.de && Math.random() < [0.04, 0.1, 0.24][nivel - 1]) { if (Math.abs(dx) > 3.6 || Math.abs(dy) > 4) return p.br > 0 || !aire ? ["j"] : null; if (aire) return dy > 1.3 ? ["a", "u"] : dy < -1.2 && Math.abs(p.x) > MEDIO - 1 ? ["a", "d"] : ["a", Math.random() < 0.4 ? null : D]; return o.pct > 70 && Math.random() < 0.6 ? ["a", D] : dy > 1 ? (Math.random() < 0.5 ? ["j"] : ["a", "u"]) : [["a", "u"], ["a", "d"], ["s", D], ["j"]][(Math.random() * 4) | 0]; }
  if (G.serie && !p.b && p.t > G.a && p.t < G.serie[0] + 9 && Math.random() < (p.toco ? [0.12, 0.3, 0.5][nivel - 1] : 0.01)) { if (G.serie[2]) return ["s", o.pct > 90 && Math.abs(o.x) < MEDIO - 3 && Math.random() < 0.5 ? "u" : p.pis < 0 && Math.abs(o.x) > MEDIO ? "d" : D]; return ["s", D]; }
  return G.auto ? { x: Math.abs(p.x) > 8.6 && p.x * s > 0 ? -Math.sign(p.x) * 10 : s * 10, k: p.t > 96 || (p.t > 30 && Math.abs(p.x) > 10) ? "j" : null } : null;
}
const az = (a, b) => a + Math.random() * (b - a);
export function crearBot(i, nivel = 2) {
  const N = { 1: { piensa: [22, 40], pega: 0.4, cubre: 0.05 }, 2: { piensa: [11, 22], pega: 0.72, cubre: 0.2 }, 3: { piensa: [6, 12], pega: 0.92, cubre: 0.4 } }[nivel]; let hasta = 0, x = 0, y = 0, h = 0, suelta = 0, gana = 0, modo = 0, lejos1 = false; const ve = { a: null, t: 99, i: -1, veces: 0 };
  return (b) => {
    const p = b.p[i], n = b.n, out = (k, d) => ({ x, y, h, k, d }); if (suelta && n >= suelta) { h = 0; suelta = 0; }
    const fuera = Math.abs(p.x) > MEDIO - 0.2 && p.pis < 0, lado = p.x > 0 ? -1 : 1;
    const ido = b.p.find((q) => q.i !== i && q.v > 0 && Math.abs(q.x) > MEDIO + 0.3 && q.pis < 0 && !["fuera", "espera", "orilla", "sube"].includes(q.e) && q.x * p.x > 0 && Math.abs(q.x - p.x) < 9 && q.y < 6);
    if (ido && nivel > 1 && (p.e === "aire" || p.e === "piso") && n >= hasta) { // pelear afuera: así se pierde una de cada tres vidas en Flash Party
      const dx = ido.x - p.x, dy = ido.y - p.y, s = Math.sign(dx) || 1, seguro = p.br > 0 && p.coh && Math.abs(p.x) < MEDIO + 5 && p.y > -3.5;
      if (p.e === "piso" && Math.random() < 0.06 * nivel) { x = s * 10; y = 0; h = 0; hasta = n + 5; if (Math.abs(dx) > LEJOS[p.q].toca[0] && Math.abs(dy) < 1.6 && Math.random() < 0.5) return out("s"); return out(Math.abs(p.x) > MEDIO - 2.5 ? "j" : undefined); }
      if (p.e === "aire" && seguro && !p.man && Math.abs(p.x) > MEDIO - 1.5) { x = s * 10; y = 0; h = 0; if (Math.abs(dx) < 1.3 && dy < -0.9 && dy > -3.4) { hasta = n + 20; return out("a", "d"); } if (Math.abs(dx) < LLEGA[p.q].frente - 0.4 && Math.abs(dy) < 1.7) { hasta = n + 20; return out("a", dx > 0 ? "r" : "l"); } return out(); }
    }
    if (p.e === "fuera" || p.e === "preso") return out();
    if (p.e === "orilla") { if (p.t < 16) { x = y = 0; return out(); } const r = Math.random(); if (r < 0.03) return out("j"); if (r < 0.06) return out("a"); if (r < 0.09) return out("e"); x = r < 0.14 ? lado * 10 : x; return out(); }
    if (fuera && p.e !== "aturde") { // regresar
      x = lado * 10; y = 0; h = 0; const lejos = Math.abs(p.x) - MEDIO; if (p.e === "ataca" && (p.a === "sube" || p.a === "lado") && (p.q === "kizaru" || p.q === "buggy")) { const ax = lejos + 1, ay = 1 - p.y, z = Math.max(ax, ay, 1); x = (lado * 10 * ax) / z; y = Math.max(0, Math.min(10, (10 * ay) / z)); if (p.q === "buggy") { x = lado * 10; y = p.y < 1 ? 10 : 0; } return out(); } if (p.e !== "aire" || n < hasta) return out();
      if (p.vy < 0 && p.y < 1) { if (p.br > 0 && p.y < -0.5) { hasta = n + 14; return out("j"); } const V = LEJOS[p.q].vuelve; if (V && p.lado && lejos > V[0] && lejos < V[1] && (p.q !== "luffy" || (p.y > -5 && p.y < -0.6))) { hasta = n + 20; return out("s", lado > 0 ? "r" : "l"); } if (p.coh && p.y < (p.q === "buggy" ? -2.4 : -3.4)) { hasta = n + 30; return out("s", "u"); } } return out();
    }
    if (p.e === "aturde") { x = -Math.sign(p.lx) * 10 || 0; y = 0; h = 0; return Math.random() < 0.03 * nivel ? out("e") : out(); }
    if (p.e === "tirado") return Math.random() < 0.05 ? out(Math.random() < 0.5 ? "a" : "j") : out();
    if (p.e === "tiene") { x = (Math.abs(p.x + p.f * 3) > MEDIO - 3 || Math.random() < 0.5 ? p.f : -p.f) * 10; return p.t > 12 ? out() : ((x = 0), out()); }
    if (p.e === "espera") { x = 0; return p.t > 50 ? out("j") : out(); }
    const o = b.p.filter((q) => q.i !== i && q.v > 0 && q.e !== "fuera" && q.e !== "espera").sort((a, c) => Math.abs(a.x - p.x) + Math.abs(a.y - p.y) * 1.5 - Math.abs(c.x - p.x) - Math.abs(c.y - p.y) * 1.5)[0];
    if (o) { if (o.e === "ataca" && (o.a !== ve.a || o.t < ve.t || o.i !== ve.i)) { ve.veces = o.a === ve.a && o.i === ve.i ? Math.min(6, ve.veces + 1) : Math.max(0, ve.veces - 1); ve.a = o.a; ve.i = o.i; } ve.t = o.e === "ataca" ? o.t : 99; } // si le repiten lo mismo, se lo aprende
    if (p.e === "ataca" && o) { const z = sigue(p, o, nivel); if (Array.isArray(z)) { hasta = n + 2; return out(...z); } if (z) { x = z.x; y = 0; h = 0; return out(z.k ?? undefined); } }
    if (n < hasta || (suelta && p.e === "ataca")) return out(); hasta = n + az(...N.piensa) | 0; h = 0; y = 0; suelta = 0; if (!o) { x = Math.abs(p.x) > 3 ? lado * 5 : 0; return out(); }
    const L = LLEGA[p.q], X = LEJOS[p.q], dx = o.x - p.x, dy = o.y - p.y, D = dx > 0 ? "r" : "l", s = Math.sign(dx) || 1, cerca = Math.abs(dx), r = Math.random(), piso = p.pis >= 0, cubre = Math.min(0.93, N.cubre * (1 + ve.veces * 0.5));
    if (n > modo) { modo = n + az(60, 190); lejos1 = Boolean(X.sitio) && Math.random() < 0.6; } const sitio = lejos1 ? X.sitio : 1.6; x = cerca > sitio ? s * 10 : lejos1 && cerca < sitio - 1.2 && Math.abs(p.x - s * 2.5) < MEDIO ? -s * 10 : 0; if (piso && Math.abs(p.x + s * 2) > MEDIO && Math.abs(o.x) > MEDIO) x = 0;
    if (o.q === "hancock" && o.e === "ataca" && o.a === "abajo" && o.t < 17 && cerca < 4.2 && Math.random() < cubre * 2) { x = -s * 10; hasta = n + 12; return out(); } // al corazón se le da la espalda
    const truena = b.o.find((t) => t.i !== i && (t.k === "quebrada" || t.k === "quebradota") && t.t > 34 && Math.abs(t.x - p.x) < 2.8 && Math.abs(t.y - p.y - 1) < 2.4); if (truena && Math.random() < cubre * 2.4) { x = p.x > truena.x ? 10 : -10; if (Math.abs(p.x + x * 0.3) > MEDIO) x = -x; hasta = n + 14; return out(); }
    if (piso && o.e === "ataca" && cerca < 3.4 && o.t < (golpes(o)[o.a].de ?? 0) && r < cubre) { if (X.para && Math.random() < 0.35) return out("s", "d"); h = 4; suelta = n + 16; x = 0; return out("e"); }
    if (piso && o.e === "ataca" && ((o.q === "crocodile" && o.a === "lado" && o.t < 15) || (o.q === "barbablanca" && o.a === "abajo" && o.t > 9 && o.t < 25)) && Math.random() < cubre * 1.6) return out("j");
    if (piso && ve.veces > 2 && cerca < 2.8 && o.e !== "ataca" && r < 0.3) { h = 4; suelta = n + 18; x = 0; hasta = n + 7; return out("e"); } // ya sabe lo que viene: lo espera con el escudo
    if (o.e === "ataca" && cerca < L.fuerte - 0.2 && Math.abs(dy) < 1.2) { const G = golpes(o)[o.a], fin = G.a ?? G.tira?.[0] ?? G.rayo ?? 0; if (piso && !G.auto && !G.otra && o.t > fin && G.t - o.t > 9 && Math.random() < N.pega) { hasta = n + 14; return G.t - o.t > 17 ? out("a", D) : cerca < L.j1 - 0.1 ? out("g", D) : out(); } } // falló: se le cobra
    if (Math.random() > N.pega) return piso && Math.random() < 0.12 ? out("j") : out();
    if (piso) {
      if (dy > 2 && cerca < 2 && dy < 4) return r < 0.6 ? out("a", "u") : out(); if (dy > 1.5) return r < 0.45 ? out("j") : out(); if (dy < -2 && p.pis > 0) { y = -10; x = 0; hasta = n + 9; return out(); }
      if (b.o.some((t) => t.i !== i && Math.abs(t.x - p.x) < 2.6 && Math.abs(t.y - p.y) < 1.8 && t.v * (p.x - t.x) > 0) && Math.random() < Math.min(0.95, cubre * 2)) { if (Math.random() < 0.55) { x = s * 10; return out("j"); } h = 4; suelta = n + 14; x = 0; return out("e"); }
      if (o.e === "escudo" && cerca < 2.4) return out("g", D); if (o.e === "escudo" && X.escudo && cerca < L.lado - 0.5) return out("s", D); if (gana > n) return out();
      if (o.e !== "piedra") { const z = MAÑA[p.q]({ b, p, o, n, dx, dy, cerca, s, D, r: Math.random(), mio: (k) => b.o.filter((t) => t.i === i && t.k === k) }); if (z) { if (z[0] !== "j" && !z[1] && Math.sign(p.f) !== s) { x = s * 6; hasta = n + 1; return out(); } x = z[1] === "d" ? 0 : x; if (z[2]) { h = 2; suelta = n + z[2]; } return out(z[0], z[1]); } }
      if (o.e === "piedra" && cerca < L.fuerte - 0.3 && o.st > 16) { if (Math.sign(p.f) !== s && cerca > 0.6) x = s * 6; else x = 0; h = 1; suelta = n + Math.min(70, Math.max(3, o.st - 14)) | 0; hasta = suelta + 6; return out("a", D); } // no se puede mover: el golpe más cargado que alcance
      if (cerca < L.j1 - 0.1) {
        if (o.pct > 65 && r < 0.45) { h = 1; const z = Math.random(), otro = z < 0.2 ? "u" : z < 0.4 ? "d" : null; suelta = n + az(otro ? 16 : 4, 30) | 0; gana = suelta + 10; return out("a", otro ?? D); }
        if (r < 0.6) { h = Math.random() < 0.6 ? 1 : 0; suelta = n + 30; if (Math.sign(p.f) !== s) x = s * 6; return out("a"); } return r < 0.74 ? out("a", "d") : r < 0.86 ? out("a", "u") : out("g", D);
      }
      if (cerca < L.fuerte && o.pct > 55 && r < 0.3) return out("a", D); if (!p.man && cerca > X.toca[0] && cerca < X.toca[1] && Math.abs(dy) < 1.4 && r < X.tira) { p.f === s || (x = s * 6); h = r < X.tira * 0.3 && p.q !== "kizaru" ? 2 : 0; suelta = n + 40; return out("s"); } if (r > 0.8 && r < 0.9) return out("j"); return out();
    }
    if (p.q === "hancock" && p.lado && cerca > 1.8 && cerca < 4.6 && Math.abs(dy) < 1.6 && Math.abs(p.x) < MEDIO - 1 && r < 0.22) return out("s", D); if (cerca < L.frente - 0.5 && Math.abs(dy) < 1.8) return out("a", Math.random() < 0.35 && cerca < L.giro ? null : D); if (dy > 1 && cerca < 1.6 && dy < 4 && r < 0.6) return out("a", "u"); if (dy < -1 && cerca < 1.2 && dy > -4 && Math.abs(p.x) < MEDIO - 1) return out("a", "d"); if (dy > 2 && p.br && p.vy < 0 && r < 0.5) return out("j"); return out();
  };
}
/** Lo que usan la sala y la prueba: escogen a alguien y pelean viendo lo mismo que un teléfono a esa hora. */
export function crearBots(lugares) {
  const L = lugares.map((i) => ({ i, piensa: null, cuando: az(1500, 5200), va: "", n: -1 }));
  return (s, now, juega) => {
    if (s.phase === "escoge") { for (const o of L) if (!s.players[o.i].ok && now > s.at + o.cuando) { const libres = QUIENES.filter((q) => !s.players.some((p, i) => i !== o.i && p.w === q)), de = libres.length ? libres : QUIENES; juega(o.i, { w: de[(Math.random() * de.length) | 0] }); } return; }
    if (s.phase !== "play" || now < s.wait) return; const n = cuadroDe(s, now); if (n <= L[0]?.n || n < 0) return; const b = cuenta(s.b, s.q, n); if (b.fin) return;
    for (const o of L) { o.piensa ??= crearBot(o.i, NIVEL[s.level].bot); o.n = n; if (b.p[o.i].v <= 0) continue; const { x, y, h, k, d } = o.piensa(b), va = `${Math.round(x)},${Math.round(y)},${h}`; if (!k && va === o.va) continue; o.va = va; juega(o.i, { q: s.players[o.i].q + 1, n: n + 1, x, y, h, ...(k ? { k } : {}), ...(d ? { d } : {}) }); }
  };
}
