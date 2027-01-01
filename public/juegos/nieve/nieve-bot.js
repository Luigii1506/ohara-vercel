// Quien juega solo en la prueba y en las simulaciones. Solo ve lo mismo que una persona.
import * as R from "./nieve-reglas.js";
import { caminantes } from "../motor/computadora.js";
/** `listo` 0–1: qué tan rápido reacciona, cuántas bolas alcanza a ver, qué tan bien esquiva y qué tan bien le atina. `estilo`: "normal" | "quieto" (parado, avienta derecho) | "loco" (corre y avienta sin ver).
 *  Regresa `piensa(vista, hora)` → { d, h } o null (nada nuevo). */
export function crearBot(seat, listo = 0.6, azar = Math.random, estilo = "normal") {
  let sig = 0, turno = -1, vistas = new Map(), va = null, vaU = 0, suelta = 0, espera = 0, h = 0, d = -1, esc = null, escU = 0;
  const di = (nd, nh) => { if (nd === d && nh === h) return null; d = nd; h = nh; return { d, h }; };
  /** Qué tan peligroso es irse para allá (0 = nadie me pega) con las bolas que ya vi venir. */
  function riesgo(s, o, nd, v, t, bolas) {
    let r = 0; const g = nd < 0 ? { x: 0, z: 0 } : R.hacia(nd), m = Math.sign(o.z);
    for (const b of bolas) for (let u = 0.04; u < 1.25; u += 0.06) { const q = R.vuela(s, b, t + u * 1000), x = Math.max(-R.ANCHO, Math.min(R.ANCHO, o.x + g.x * v * u)), z = m * Math.max(R.CERCA, Math.min(R.FONDO, (o.z + g.z * v * u) * m)), l = Math.hypot(q.x - x, q.z - z) - R.CUERPO - R.BOLA; if (l < 0.14) { r += (l < 0 ? 3 : 1) * (1.5 - u); break; } if ((q.z - z) * Math.sign(b.vz) > 0.8) break; }
    return r;
  }
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "play" || !R.vivo(p) || t < s.wait + 60) { if (s.phase !== "play") { h = 0; d = -1; } return null; }
    if (turno !== s.turno) { turno = s.turno; vistas = new Map(); va = null; suelta = 0; h = 0; d = -1; esc = null; escU = t + 1500; sig = t + 200 + azar() * 500; } if (t < sig) return null; sig = t + 50;
    const o = R.donde(p, t), n = R.NIVEL[s.level], lista = R.bola(s, p, t) >= 1;
    if (estilo === "quieto") { if (!p.h) return di(-1, 1); if (lista && !espera) espera = t + azar() * 600; if (lista && t >= espera) { espera = 0; return di(-1, 0); } return null; }
    if (estilo === "loco") { if (t > vaU) { vaU = t + 300 + azar() * 500; va = Math.floor(azar() * R.RUMBOS); } if (!p.h) return di(va, 1); if (lista && azar() < 0.2) return di(va, 0); return di(va, h); }
    const veo = s.bolas.filter((b) => { if (b.m !== p.m) return false; if (!vistas.has(b.id)) vistas.set(b.id, { t: b.t + 200 + (1 - listo) * 330 + azar() * 120, no: azar() < (1 - listo) ** 1.4 * 0.6 }); const v = vistas.get(b.id); return !v.no && t >= v.t; });
    // El compañero congelado de escudo: a veces va por él, lo lleva adelante de otro compañero (o de sí mismo) y lo baja para aventar.
    if (p.lleva >= 0) {
      if (!esc?.hasta) esc = { hasta: t + 1800 + azar() * 2600, x: 0, z: 0, u: 0 }; if (t > esc.hasta && !veo.length) { esc = null; escU = t + 3500 + azar() * 4000; return di(-1, 1); }
      if (t > esc.u) { esc.u = t + 600 + azar() * 500; const a = s.players.find((q, i) => i !== seat && q.m === p.m && R.vivo(q)), w = a && R.donde(a, t); esc.x = w ? w.x : Math.max(-3.4, Math.min(3.4, o.x + (azar() - 0.5) * 4)); esc.z = w ? Math.max(R.CERCA + R.ESCUDO + 0.2, w.z - 1.2) : 3 + azar() * 1.5; }
      const x = esc.x - o.x, z = esc.z - o.z; return di(Math.hypot(x, z) < 0.3 ? -1 : R.rumbo(x, z), 0);
    }
    if (p.m > 0 && t > escU) {
      escU = t + 900; const j = s.players.findIndex((q, i) => i !== seat && q.juega && q.m === p.m && q.hielo !== null && !(q.por >= 0) && R.lejos(q, o) < 4.2); esc = j >= 0 && azar() < 0.15 + listo * 0.4 ? { j, u: t + 2200 } : null; }
    if (esc?.u && p.m > 0 && !esc.hasta) {
      const q = s.players[esc.j]; if (t > esc.u || q.hielo === null || q.por >= 0) esc = null; else if (R.alcanza(s, seat, t) >= 0) { h = 0; suelta = 0; esc = null; return { d, h: 0, c: 1 }; } else if (!suelta) { const nd = R.rumbo(q.x - o.x, q.z - o.z); if (!veo.length || riesgo(s, o, nd, R.VEL * R.CARGA, t, veo) === 0) return di(nd, h); } }
    // Con la bola lista: a quién y hacia dónde.
    if (suelta && t >= suelta) { suelta = 0; return di(d, 0); }
    if (p.h && lista && !suelta) {
      let mejor = null; s.players.forEach((q, i) => {
        if (i === seat || !R.vivo(q) || q.m === p.m) return; const a = R.guiado(s, o, q, t + 60, 0.25 + listo * 0.7), w = R.donde(q, t), l = R.lejos(w, o), tapa = [...(p.m > 0 ? s.sol.filter((e) => !e.cae) : []), ...s.players.filter((e) => e !== q && e.m === q.m && e.hielo !== null)].some((e) => { const k = s.players.indexOf(e), c = k >= 0 ? R.sitio(s, k, t) : R.donde(e, t), z = Math.abs(c.z - o.z); return z < Math.abs(w.z - o.z) && Math.abs(o.x + Math.tan(a) * z - c.x) < 0.72; });
        const ganas = 10 - l + (q.d < 0 || t < q.t ? 2 : 0) - (tapa ? 9 * listo : 0) + azar(); if (!mejor || ganas > mejor.ganas) mejor = { a, l, tapa, ganas }; });
      if (mejor && !(mejor.tapa && azar() < listo * 0.9)) {
        const a = Math.max(-0.93, Math.min(0.93, mejor.a + ((azar() + azar() - 1) * (1 - listo) * 17 * Math.PI) / 180)) / R.CHUECO, nd = R.rumbo(Math.sin(a), -p.m * Math.cos(a)); if (!veo.length || riesgo(s, o, nd, R.VEL * R.CARGA, t, veo) === 0) { suelta = t + 60 + azar() * (60 + (1 - listo) * 260); return di(nd, 1); } } }
    if (suelta) { if (!veo.length || riesgo(s, o, d, R.VEL * R.CARGA, t, veo) === 0) return null; suelta = 0; } // si le va a caer una, primero se quita
    // A dónde quiere ir y, de ahí, el rumbo más seguro.
    if (t > vaU || !va) { vaU = t + 350 + azar() * 800; const z = 2 + azar() * 3.4; const van = s.players.flatMap((q, i) => (q.m === p.m && R.vivo(q) ? [i] : [])), k = van.indexOf(seat) - (van.length - 1) / 2, x = k * (6.4 / van.length) + (azar() * 2 - 1) * (R.ANCHO - 0.7) * (van.length > 1 ? 0.55 : 1); va = { x: Math.max(-R.ANCHO + 0.4, Math.min(R.ANCHO - 0.4, x)), z: p.m * z }; }
    const dx = va.x - o.x, dz = va.z - o.z, quiere = Math.hypot(dx, dz) < 0.3 ? -1 : R.rumbo(dx, dz), v = R.VEL * R.CARGA; let nd = quiere;
    if (veo.length && riesgo(s, o, quiere, v, t, veo) > 0) { let min = Infinity; for (let k = -1; k < 16; k++) { const c = k < 0 ? -1 : k * 4, r = riesgo(s, o, c, v, t, veo) + azar() * (1 - listo) * 1.2 + (k < 0 || c === d ? 0 : 0.05); if (r < min) { min = r; nd = c; } } }
    return di(nd, 1);
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export const crearBots = (lugares) => caminantes(R, lugares, (i) => crearBot(i, [0.6, 0.65, 0.5, 0.4][i]));
