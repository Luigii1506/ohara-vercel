// Quien juega solo en la prueba, en la sala privada y en las simulaciones. Cada quien ve lo mismo que una persona a esa hora.
import * as R from "./banaro-reglas.js";
import { volando as parada } from "../motor/computadora.js";
const azar = (a, b) => a + Math.random() * (b - a), lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), SALTO = (R.VEL * R.BRINCO) / 1000;

/** Quien corre. `listo` 0–1: qué tan bien calcula el brinco y qué tan pronto ve lo que viene. `piensa(vista, hora)` → { d, g } o null (nada nuevo). */
export function crearCorredor(seat, listo = 0.6) {
  const vio = new Map(); let sig = 0, carril = null, deja = 0, meta = null, plan = null;
  /** ¿Se puede pisar ahí? Ni en la grieta ni en una placa abierta (o que ya se va a abrir). */
  const malo = (s, x, z, t) => { if (R.enGrieta(s, x, z)) return true; const q = R.placa(s, x, z, 0); return Boolean(q && q.r && t + 350 >= q.r); };
  return function piensa(s, t) {
    const p = s.players[seat]; if (R.atado(p, t)) { carril = null; meta = null; plan = null; return p.d >= 0 ? { d: -1 } : null; } if (t < sig) return null; sig = t + azar(45, 85); const me = R.donde(s, p, t), salta = R.puede(s, p, t);
    const h = p.d >= 0 ? R.hacia(p.d) : { x: 0, z: 0 }; let brinca = false, gigante = null, cuando = Infinity;
    for (const c of s.cosas) {
      if (!vio.has(c.id)) vio.set(c.id, { t: t + azar(140, 300) + (1 - listo) * 260, e: azar(-1, 1) * (30 + (1 - listo) * 150), falla: Math.random() < 0.05 + (1 - listo) * 0.22 }); const w = vio.get(c.id); if (t < w.t) continue;
      const o = R.va(s, c, Math.max(t, c.at)); if (o.z > me.z + 1) continue; const vz = c.dz * c.v - h.z * R.VEL, falta = Math.max(0, c.at - t) / 1000 + (me.z - o.z) / Math.max(0.5, vz); if (falta < -0.1 || falta > 2.6 || R.topa(s, c) < t + falta * 1000) continue; const q = R.va(s, c, t + falta * 1000), x = me.x + h.x * R.VEL * falta;
      if (c.k === R.CHICO) { if (Math.abs(q.x - x) < 0.95 && !w.falla && falta * 1000 < 250 + w.e && falta > 0) brinca = true; } else if (falta < cuando && Math.abs(q.x - me.x) < R.ANCHO[1] + 0.7) { cuando = falta; gigante = { ...q, id: c.id }; }
    }
    const da = (d, g) => (d === p.d && !(g && salta) ? null : { d, ...(g && salta ? { g: 1 } : {}) }), w = R.ancho(s, me.z) - 0.4;
    /** Da ese paso solo si hay piso; si no, brinca (si del otro lado hay dónde caer) o se espera. */
    const pisa = (dx, dz, g) => { const d = R.rumbo(dx, dz), v = R.hacia(d), en = (m) => [me.x + v.x * m, me.z + v.z * m]; if (R.altura(p, t) > 0) return da(d, false); if (g || (!malo(s, ...en(0.3), t) && !malo(s, ...en(0.5), t))) return da(d, g); if (salta && !malo(s, ...en(SALTO), t + R.BRINCO)) return da(d, true); return malo(s, ...en(0.3), t) ? da(-1, false) : da(d, false); };
    if (gigante) { // a un lado, o al cráter que quede a la mano
      const pega = Math.abs(gigante.x - me.x) < R.ANCHO[1] + 0.3; if (meta?.id !== gigante.id) { const lado = [-1, 1].map((g) => ({ g, x: gigante.x + g * (R.ANCHO[1] + 0.65) })).filter((l) => Math.abs(l.x) < w).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0], pozo = s.hoyos.filter((q) => lejos(q, me) < cuando * R.VEL * 0.85 && q.z < me.z + 1.5).sort((a, b) => lejos(a, me) - lejos(b, me))[0]; meta = { id: gigante.id, ...(pozo && (!lado || lejos(pozo, me) < Math.abs(lado.x - me.x) + 0.4) ? { x: pozo.x, z: pozo.z, h: true } : { x: lado?.x ?? 0, z: null }) }; }
      if (pega || meta.h) { const dx = meta.x - me.x, dz = meta.h ? meta.z - me.z : -0.4; return meta.h && Math.hypot(dx, dz) < 0.3 ? da(-1, false) : pisa(dx, dz, brinca); }
    } else meta = null;
    if (carril === null || t > deja) { deja = t + azar(900, 2200); carril = me.x + azar(-1.8, 1.8); }
    let x = Math.max(-w, Math.min(w, carril)); const falta = me.z - R.GRIETA;
    if (falta > 0 && falta < 5.5) { // la grieta: por el puente o de un brinco
      plan ??= Math.random() < 0.25 + listo * 0.6 ? { brinca: true, e: azar(-1, 1) * (1 - listo) * 0.35 } : { brinca: false };
      if (!plan.brinca) { x = s.puente; if (Math.abs(me.x - s.puente) > 0.5) return pisa(x - me.x, falta < R.HUECO + 1 ? 0.05 : -Math.min(1.2, Math.abs(x - me.x) * 0.8), brinca); return pisa((x - me.x) * 0.5, -1.6, brinca); }
      if (falta < R.HUECO + 0.32 + plan.e && !malo(s, me.x, me.z - SALTO, t)) return da(24, true);
      if (falta < R.HUECO + 1.2) return da(24, brinca);
    } else if (falta < 0) plan = null;
    // Los muros: por el lado más cercano
    const m = s.muros.find((q) => q.z < me.z && me.z - q.z < 2.4 && Math.abs(q.x - me.x) < R.MURO[0] + R.PEGADO + 0.12); if (m) { const l = [-1, 1].map((g) => m.x + g * (R.MURO[0] + R.PEGADO + 0.3)).filter((q) => Math.abs(q) < w).sort((a, b) => Math.abs(a - me.x) - Math.abs(b - me.x))[0]; if (l !== undefined) { carril = x = l; deja = t + 700; return pisa((l - me.x) * 2.2, -1, brinca); } }
    return pisa((x - me.x) * (Math.abs(me.x) > w - 0.1 ? 2 : 0.5), -1.6, brinca);
  };
}
/** Akainu: escoge a alguien, calcula por dónde va a ir y suelta. `listo` 0–1: qué tan bien se anticipa. */
export function crearAkainu(seat, listo = 0.6) {
  let sig = 0, tira = 0, luz = null, tras = -1, k = 0, err = 0, manda = 0, antes = 0;
  return function piensa(s, t) {
    luz ??= { x: s.mira.x, z: s.mira.z }; const b = R.boca(s), dt = Math.min(0.1, (t - antes) / 1000); antes = t; const at = (i) => R.donde(s, s.players[i], t);
    if (t > sig || tras < 0 || R.ausente(s.players[tras], t)) { sig = t + azar(500, 1100); const l = s.players.flatMap((p, i) => (R.ausente(p, t) ? [] : [{ i, k: (s.b - at(i).z) * 0.18 + (R.rodando(p, t) || t < p.inm ? -3 : 0) + azar(0, 2.2) }])).sort((x, y) => y.k - x.k); tras = l[0]?.i ?? -1; err = azar(-1, 1) * (0.3 + (1 - listo) * 1.5); k = R.cual(s, Math.random() < 0.3 ? 1 : 0); }
    if (tras < 0) return null; const p = s.players[tras], o = at(tras), h = !R.atado(p, t) && p.d >= 0 ? R.hacia(p.d) : { x: 0, z: 0 }; let f = 1; for (let n = 0; n < 4; n++) f = (R.sale(s) + (lejos({ x: o.x + h.x * R.VEL * f, z: o.z + h.z * R.VEL * f }, b) / R.rapidez(s, k)) * 1000) / 1000;
    const va = { x: Math.max(-s.a, Math.min(s.a, o.x + h.x * R.VEL * f * 0.8 + err)), z: Math.max(-s.b + 0.5, Math.min(s.b, o.z + h.z * R.VEL * f)) }, l = lejos(va, luz) || 1, m = Math.min(l, (7 + l * 5) * dt); luz.x += ((va.x - luz.x) / l) * m; luz.z += ((va.z - luz.z) / l) * m;
    const a = [Math.round(luz.x * 100) / 100, Math.round(luz.z * 100) / 100]; if (R.dispone(s, t) && t > tira && lejos(va, luz) < 0.9) { tira = t + azar(180, 480) + (1 - listo) * 260; err = azar(-1, 1) * (0.3 + (1 - listo) * 1.5); const q = k; k = R.cual(s, Math.random() < 0.3 ? 1 : 0); return { f: a, k: q, t }; }
    if (t - manda < 90) return null; manda = t; return { a, k };
  };
}
/** Los que juegan solos en una mesa (motor/computadora.js). */
export function crearBots(lugares, listos) {
  const bots = lugares.map((i) => ({ i, gente: crearCorredor(i, listos?.[i] ?? [0.6, 0.7, 0.5, 0.45, 0.65, 0.5, 0.6, 0.55, 0.5][i] ?? 0.5), jefe: crearAkainu(i, listos?.[i] ?? 0.55) }));
  return (s, t, juega) => {
    if (s.phase !== "play" || t < s.wait || parada(s)) return; const v = structuredClone(R.view(s)); R.cuenta(v, t); if (v.phase !== "play" || v.corte) return;
    for (const b of bots) { const p = s.players[b.i], d = (p.jefe ? b.jefe : b.gente)(v, t); if (d) juega(b.i, { q: p.q + 1, t, ...d }); }
  };
}
