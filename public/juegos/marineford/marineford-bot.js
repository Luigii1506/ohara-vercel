// Quien juega solo en «La batalla de Marineford». Sabe jugar con todos. No hace trampa: manda lo mismo que un teléfono y decide cada tantos cuadros, como una persona.
//   const bot = crearBot(lugar, nivel) → bot(b) = { x, y, h, k?, d? } de este cuadro. nivel: 1 flojo · 2 normal · 3 bueno
import { MEDIO, NIVEL, PERSONAJES, QUIENES, cuadroDe, cuenta, golpes } from "./marineford-reglas.js";
/** Hasta dónde llega cada golpe de cada quien, sacado de sus propios números. */
const LLEGA = Object.fromEntries(Object.entries(PERSONAJES).map(([q, P]) => [q, Object.fromEntries(Object.entries(P.golpes).map(([k, G]) => [k, Math.max(...G.m.map((m) => Math.abs(m[1]))) + (G.r ?? 0) + 0.35 + (G.avanza ? (G.avanza[1] - G.avanza[0]) * G.avanza[2] : 0)]))]));
/** De qué a qué distancia sirve su especial de tocar y el de abajo · `cada` = qué tan seguido usa el de abajo · `para` = con el de abajo también se defiende · `cruza` = qué tan seguido usa el de lado. Un peleador nuevo = su renglón aquí. */
const LEJOS = { luffy: { toca: [3.4, 6.6], abajo: [0, 2.2], cada: 0.02, para: true }, ace: { toca: [3, 12], abajo: [2.5, 7] }, mihawk: { toca: [3.6, 10], abajo: [0, 3], cada: 0.02, para: true }, crocodile: { toca: [3, 9], abajo: [1.5, 5], cruza: 0.12, escudo: true },
  kizaru: { toca: [3, 13], abajo: [0, 1.9], cada: 0.1, cruza: 0.14 }, hancock: { toca: [3, 9], abajo: [0, 2], cada: 0.14 }, buggy: { toca: [2.4, 8], abajo: [1, 4.5], cada: 0.12 }, barbablanca: { toca: [1.5, 4.2], abajo: [1.5, 7], cada: 0.1, piso: true } };
const az = (a, b) => a + Math.random() * (b - a);
export function crearBot(i, nivel = 2) {
  const N = { 1: { piensa: [22, 40], pega: 0.4, cubre: 0.05 }, 2: { piensa: [11, 22], pega: 0.72, cubre: 0.2 }, 3: { piensa: [6, 12], pega: 0.92, cubre: 0.4 } }[nivel]; let hasta = 0, x = 0, y = 0, h = 0, suelta = 0, gana = 0;
  return (b) => {
    const p = b.p[i], n = b.n, out = (k, d) => ({ x, y, h, k, d }); if (suelta && n >= suelta) { h = 0; suelta = 0; }
    const fuera = Math.abs(p.x) > MEDIO - 0.2 && p.pis < 0, lado = p.x > 0 ? -1 : 1;
    const ido = b.p.find((q) => q.i !== i && q.v > 0 && Math.abs(q.x) > MEDIO + 0.3 && q.pis < 0 && !["fuera", "espera", "orilla", "sube"].includes(q.e) && q.x * p.x > 0 && Math.abs(q.x - p.x) < 9 && q.y < 6);
    if (ido && nivel > 1 && (p.e === "aire" || p.e === "piso") && n >= hasta) { // pelear afuera: así se pierde una de cada tres vidas en Flash Party
      const dx = ido.x - p.x, dy = ido.y - p.y, s = Math.sign(dx) || 1, seguro = p.br > 0 && p.coh && Math.abs(p.x) < MEDIO + 5 && p.y > -3.5;
      if (p.e === "piso" && Math.random() < 0.06 * nivel) { x = s * 10; y = 0; h = 0; hasta = n + 5; if (Math.abs(dx) > LEJOS[p.q].toca[0] && Math.abs(dy) < 1.6 && Math.random() < 0.5) return out("s"); return out(Math.abs(p.x) > MEDIO - 2.5 ? "j" : undefined); }
      if (p.e === "aire" && seguro && Math.abs(p.x) > MEDIO - 1.5) { x = s * 10; y = 0; h = 0; if (Math.abs(dx) < 1.3 && dy < -0.9 && dy > -3.4) { hasta = n + 20; return out("a", "d"); } if (Math.abs(dx) < LLEGA[p.q].frente - 0.4 && Math.abs(dy) < 1.7) { hasta = n + 20; return out("a", dx > 0 ? "r" : "l"); } return out(); }
    }
    if (p.e === "fuera" || p.e === "preso") return out();
    if (p.e === "orilla") { if (p.t < 16) { x = y = 0; return out(); } const r = Math.random(); if (r < 0.03) return out("j"); if (r < 0.06) return out("a"); if (r < 0.09) return out("e"); x = r < 0.14 ? lado * 10 : x; return out(); }
    if (fuera && p.e !== "aturde") { // regresar
      x = lado * 10; y = 0; h = 0; if (p.e !== "aire" || n < hasta) return out(); const lejos = Math.abs(p.x) - MEDIO;
      if (p.vy < 0 && p.y < 1) { if (p.br > 0 && p.y < -0.5) { hasta = n + 14; return out("j"); } if (p.lado && lejos > 4) { hasta = n + 20; return out("s", lado > 0 ? "r" : "l"); } if (p.coh && p.y < -3.4) { hasta = n + 30; return out("s", "u"); } } return out();
    }
    if (p.e === "aturde") { x = -Math.sign(p.lx) * 10 || 0; y = 0; h = 0; return Math.random() < 0.03 * nivel ? out("e") : out(); }
    if (p.e === "tirado") return Math.random() < 0.05 ? out(Math.random() < 0.5 ? "a" : "j") : out();
    if (p.e === "tiene") { x = (Math.abs(p.x + p.f * 3) > MEDIO - 3 || Math.random() < 0.5 ? p.f : -p.f) * 10; return p.t > 12 ? out() : ((x = 0), out()); }
    if (p.e === "espera") { x = 0; return p.t > 50 ? out("j") : out(); }
    if (n < hasta) return out(); hasta = n + az(...N.piensa) | 0;
    const o = b.p.filter((q) => q.i !== i && q.v > 0 && q.e !== "fuera" && q.e !== "espera").sort((a, c) => Math.abs(a.x - p.x) + Math.abs(a.y - p.y) * 1.5 - Math.abs(c.x - p.x) - Math.abs(c.y - p.y) * 1.5)[0]; h = 0; y = 0; if (!o) { x = Math.abs(p.x) > 3 ? lado * 5 : 0; return out(); }
    const L = LLEGA[p.q], X = LEJOS[p.q]; const dx = o.x - p.x, dy = o.y - p.y, D = dx > 0 ? "r" : "l", s = Math.sign(dx) || 1, cerca = Math.abs(dx), r = Math.random(), piso = p.pis >= 0;
    x = cerca > 1.6 ? s * 10 : 0; if (piso && Math.abs(p.x + s * 2) > MEDIO && Math.abs(o.x) > MEDIO) x = 0;
    if (piso && o.e === "ataca" && cerca < 3.4 && o.t < (golpes(o)[o.a].de ?? 0) && r < N.cubre) { if (LEJOS[p.q].para && Math.random() < 0.35) return out("s", "d"); h = 4; suelta = n + 16; x = 0; return out("e"); }
    if (Math.random() > N.pega) return piso && Math.random() < 0.12 ? out("j") : out();
    if (piso) {
      if (dy > 2 && cerca < 2 && dy < 4) return r < 0.6 ? out("a", "u") : out(); if (dy > 1.5) return r < 0.45 ? out("j") : out(); if (dy < -2 && p.pis > 0) { y = -10; x = 0; hasta = n + 9; return out(); }
      if (b.o.some((t) => t.i !== i && Math.abs(t.x - p.x) < 2.6 && Math.abs(t.y - p.y) < 1.8 && t.v * (p.x - t.x) > 0) && Math.random() < N.cubre * 1.8) { if (Math.random() < 0.4) return out("j"); h = 4; suelta = n + 14; x = 0; return out("e"); }
      if (o.e === "escudo" && cerca < 2.4) return out("g", D); if (o.e === "escudo" && X.escudo && cerca < L.lado - 0.5) return out("s", D); if (gana > n) return out();
      if (o.e === "piedra" && cerca < L.fuerte - 0.3 && o.st > 16) { if (Math.sign(p.f) !== s && cerca > 0.6) x = s * 6; else x = 0; h = 1; suelta = n + Math.min(70, Math.max(3, o.st - 14)) | 0; hasta = suelta + 6; return out("a", D); } // no se puede mover: el golpe más cargado que alcance
      if (cerca < L.j1 - 0.1) {
        if (o.pct > 65 && r < 0.45) { h = 1; const z = Math.random(), otro = z < 0.2 ? "u" : z < 0.4 ? "d" : null; suelta = n + az(otro ? 16 : 4, 30) | 0; gana = suelta + 10; return out("a", otro ?? D); }
        if (r < 0.6) { h = Math.random() < 0.6 ? 1 : 0; suelta = n + 30; if (Math.sign(p.f) !== s) x = s * 6; return out("a"); } return r < 0.74 ? out("a", "d") : r < 0.86 ? out("a", "u") : r < 0.95 ? out("g", D) : out("s", "d");
      }
      if (cerca < L.fuerte && o.pct > 55 && r < 0.3) return out("a", D); if (cerca > X.toca[0] && cerca < X.toca[1] && Math.abs(dy) < 1.4 && r < 0.3) { p.f === s || (x = s * 6); h = r < 0.1 ? 2 : 0; suelta = n + 40; return out("s"); }
      if (cerca > X.abajo[0] && cerca < X.abajo[1] && (!X.piso || o.pis === p.pis) && r > 0.36 && r < 0.36 + (X.cada ?? 0.08)) return out("s", "d"); if (cerca < L.lado && r > 1 - (X.cruza ?? 0.08)) return out("s", D); if (r > 0.8 && r < 0.9) return out("j"); return out();
    }
    if (cerca < L.frente - 0.5 && Math.abs(dy) < 1.8) return out("a", Math.random() < 0.35 && cerca < L.giro ? null : D); if (dy > 1 && cerca < 1.6 && dy < 4 && r < 0.6) return out("a", "u"); if (dy < -1 && cerca < 1.2 && dy > -4 && Math.abs(p.x) < MEDIO - 1) return out("a", "d"); if (dy > 2 && p.br && p.vy < 0 && r < 0.5) return out("j"); return out();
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
