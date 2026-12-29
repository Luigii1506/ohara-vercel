// Quien juega solo en la prueba y en las simulaciones. Solo ve lo mismo que una persona: las banderas de todos, los rivales, las bombas y el cofre.
import * as R from "./carta-reglas.js";
import { volando } from "../motor/computadora.js";
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** `listo` 0–1: qué tan bien lee las banderas y qué tan rápido reacciona. Regresa `piensa(vista, hora)` → { d, e, g, b } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random) {
  let meta = null, sig = 0, sabe = "", antes = -2, terco = 0, quiere = 0;
  /** Un punto que cuadra con las banderas que recuerda; si no hay, el que menos se equivoca. */
  function busca(s, me) {
    const c = R.NIVEL[s.level], hoyos = s.hoyos.filter((h) => h.k >= 0 && h.k < 4 && azar() < 0.55 + listo * 0.45), lim = [0, ...c.bandas, 99]; let best = null, cost = Infinity;
    for (let i = 0; i < 70; i++) {
      const a = azar() * 6.283, l = Math.sqrt(azar()) * (s.r - 0.6), q = { x: Math.cos(a) * l, z: Math.sin(a) * l }; let mal = 0;
      for (const h of hoyos) { const d = lejos(h, q), k = 3 - h.k; mal += Math.max(0, lim[k] - d, d - lim[k + 1]); }
      if (s.zona) mal += Math.max(0, lejos(s.zona, q) - s.zona.r) * 2; if (s.hoyos.some((h) => lejos(h, q) < R.SEPARA)) mal += 3;
      const v = mal * (1.5 + listo * 3) + lejos(q, me) * 0.28 + azar() * (1.4 - listo); if (v < cost) { cost = v; best = q; }
    }
    return best;
  }
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.vivo(p) || t < s.wait + 250 || t < sig) return null; if (t < p.t && !p.e) return null; if (p.e) return null;
    const me = R.donde(p, t, s.r, s.f), key = `${s.carta}.${s.hoyos.length}.${Boolean(s.f)}.${s.zona?.n}`;
    if (key !== sabe) { sabe = key; meta = null; sig = t + 160 + azar() * (420 - listo * 260); return antes < 0 ? null : ((antes = -1), { d: -1 }); }
    const rival = R.puedePegar(p, t) ? R.alcance(s, seat, t) : -1, prisa = Boolean(s.f);
    if (rival >= 0 && azar() < (prisa ? 0.10 + listo * 0.12 : 0.012 + listo * 0.012)) { sig = t + 300; antes = -1; return { d: -1, g: 1 }; }
    // La bomba: al cofre cuando hay gente pegada y yo estoy fuera del círculo; buscando, al que se acerque
    if (p.b && R.puedeTirar(p, t)) {
      const q = R.mira(s, seat, t), yo = lejos(q, me) > R.BOOM + 0.25, van = s.players.filter((o, i) => i !== seat && R.vivo(o) && t >= o.inm && !(o.k && t < o.k.u) && lejos(R.donde(o, t, s.r, s.f), q) < R.BOOM - 0.3).length;
      if (yo && van && (s.f ? lejos(q, s.f) < 0.1 : azar() < 0.02) && azar() < 0.05 + listo * 0.1) { sig = t + 350; antes = -1; meta = null; return { d: -1, b: 1 }; }
    }
    if (!meta || t > terco) {
      const cerca = p.b ? null : s.cosas.filter((q) => lejos(q, me) < (s.f ? 6.5 : 3)).sort((a, b) => lejos(a, me) - lejos(b, me))[0], mia = s.f ? p.co : 0, alta = s.f ? Math.max(...s.players.map((o) => o.co)) : 0;
      quiere = cerca && azar() < (s.f ? (mia < alta ? 0.6 * listo : 0.18) : 0.4) ? 1 : 0; meta = quiere ? { x: cerca.x, z: cerca.z } : s.f ? { x: s.f.x, z: s.f.z } : busca(s, me); terco = t + (s.f ? 2600 : 5200);
    }
    if (quiere && (p.b || !s.cosas.some((q) => q.x === meta.x && q.z === meta.z))) { meta = null; quiere = 0; return null; }
    const d = lejos(meta, me), llega = quiere ? R.AGARRA - 0.3 : s.f ? R.ALCANCE_COFRE - 0.35 : R.ADELANTE + 0.12;
    if (d <= llega) { sig = t + (s.f ? 40 : 90) + azar() * (160 - listo * 100); const giro = R.rumbo(meta.x - me.x, meta.z - me.z); antes = -1; meta = s.f ? meta : null; return { d: -1, e: 1, f: giro }; }
    const w = R.rumbo(meta.x - me.x, meta.z - me.z); if (w === antes) return null; antes = w; sig = t + 80; return { d: w };
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export function crearBots(lugares) {
  const bots = lugares.map((i) => ({ i, piensa: crearBot(i, [0.6, 0.6, 0.45, 0.35][i]) }));
  return (s, t, juega) => {
    if (s.phase !== "play" || volando(s)) return;
    for (const { i, piensa } of bots) { const d = piensa(R.view(s), t); if (!d) continue; const { f, ...hace } = d, manda = (x) => juega(i, { q: s.players[i].q + 1, t, ...x }); if (f !== undefined) manda({ d: f }); manda(hace); } // primero se voltea
  };
}
