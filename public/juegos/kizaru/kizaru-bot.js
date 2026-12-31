// Quien juega solo en la prueba, en la sala privada y en las simulaciones. Cada quien ve lo mismo que una persona a esa hora.
import * as R from "./kizaru-reglas.js";
import { volando as parada } from "../motor/computadora.js";
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), azar = (a, b) => a + Math.random() * (b - a);

/** Quien corre. `listo` 0–1: qué tan rápido reacciona y qué tan bien escoge cuándo salir. `piensa(vista, hora)` → { d, g } o null (nada nuevo). */
export function crearCorredor(seat, listo = 0.6) {
  let meta = null, corre = false, deja = 0, sig = 0, sale = 0, vista = new Map(), malo = 0, lado = 1, vuelta = 0, mano = null;
  /** Hacia allá, dándole la vuelta a los refugios (siempre por el lado que escogió primero). */
  function rumbo(s, me, a, id, t) {
    const dx = a.x - me.x, dz = a.z - me.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l; let en = null, best = Infinity;
    for (const h of s.refugios) { if (h.id === id) continue; const ax = h.x - me.x, az = h.z - me.z, va = ax * ux + az * uz, lado = ax * uz - az * ux; if (va > 0 && va < l + h.r && va < 3.2 && Math.abs(lado) < h.r + 0.5 && va < best) { best = va; en = { h, lado }; } }
    if (!en) { mano = null; return R.rumbo(dx, dz); } const { h, lado: c } = en; if (mano?.id !== h.id) mano = { id: h.id, g: Math.abs(h.x) > s.a - h.r - 0.95 ? (h.x > 0 ? -1 : 1) : Math.abs(c) < 0.12 ? (Math.random() < 0.5 ? 1 : -1) : c > 0 ? -1 : 1 };
    const w = { x: h.x + uz * mano.g * (h.r + 0.6) - ux * 0.1, z: h.z - ux * mano.g * (h.r + 0.6) - uz * 0.1 }; return R.rumbo(w.x - me.x, w.z - me.z);
  }
  /** El lugar en la sombra de un refugio. */
  const atras = (s, h, t) => { const k = R.foco(s), l = lejos(h, k) || 1; return { x: h.x + ((h.x - k.x) / l) * (h.r + 0.62) + lado * 0.16, z: h.z + ((h.z - k.z) / l) * (h.r + 0.62) }; };
  return function piensa(s, t) {
    const p = s.players[seat]; if (R.atado(p, t)) { meta = null; sale = 0; corre = false; deja = 0; return p.d >= 0 ? { d: -1 } : null; } if (t < sig) return null; sig = t + azar(70, 130); const me = R.donde(s, p, t);
    // ¿viene un rayo hacia mí?
    for (const w of s.tiros) {
      if (!vista.has(w.id)) vista.set(w.id, t + azar(170, 330) + (1 - listo) * 210); if (t < vista.get(w.id) || t >= w.at || R.salvo(s, me.x, me.z, t, w.i)) continue; const falta = (w.at - t) / 1000, h = p.d >= 0 ? R.hacia(p.d) : { x: 0, z: 0 }, va = { x: me.x + h.x * R.VEL * falta, z: me.z + h.z * R.VEL * falta }; const r = R.alcance(w.k); if (lejos(va, w) > r + 0.35) continue;
      const dx = me.x - w.x, dz = me.z - w.z, l = Math.hypot(dx, dz) || 1, d = l < 0.15 ? R.rumbo(Math.random() < 0.5 ? 1 : -1, 0) : R.rumbo(dx / l + (dx > 0 ? 0.3 : -0.3), dz / l - 0.25); if (R.puede(s, p, t) && r - l > falta * R.VEL * 0.75 - 0.3) return { d, g: 1 }; return d === p.d ? null : { d };
    }
    const orilla = R.borde(s, t), moja = orilla < s.b && orilla - me.z < 0.85, aqui = R.sombra(s, me.x, me.z), enSalida = me.z > orilla - R.SALIDA + 0.1, sinLuz = s.balas === 0 || R.jefes(s).every((j) => lejos(R.miraDe(s, j), me) > 4.5), cerca = me.z < -s.b * 0.5, donde = enSalida ? -1 : (aqui?.id ?? 0), apurado = s.hasta && s.hasta - t < 20_000 ? 0.5 : 1;
    if (!corre && donde && donde !== deja) { // espera en la sombra hasta que se vea bien… o saca a alguien
      if (!sale) sale = t + (azar(200, 1100) + (1 - listo) * 600) * apurado;
      if (!moja && !(sinLuz && t > sale - 700 * listo - 300) && t < sale + 1500 * apurado) { // con el agua encima ya no espera
        if (aqui && malo < t && R.puede(s, p, t)) { malo = t + 2500; const q = s.players.find((o, j) => j !== seat && !R.atado(o, t) && lejos(R.donde(s, o, t), me) < 1.5); if (q && Math.random() < 0.18) { const o = R.donde(s, q, t); return { d: R.rumbo(o.x - me.x, o.z - me.z), g: 1 }; } }
        if (aqui) { const a = atras(s, aqui, t); if (lejos(a, me) > 0.3) { const d = rumbo(s, me, a, aqui.id, t); return d === p.d ? null : { d }; } } return p.d < 0 ? null : { d: -1 };
      }
      deja = donde; corre = true; meta = null; sale = 0;
    } else if (corre && !moja && donde && donde !== deja && (meta?.id === donde ? lejos(atras(s, aqui, t), me) < 0.5 : !sinLuz && Math.random() < 0.12)) { corre = false; sale = 0; return p.d < 0 ? null : { d: -1 }; }
    else if (!corre && !donde) corre = true;
    if (!meta) { // el siguiente: más adelante y no muy lejos; ya cerca, directo
      lado = Math.random() < 0.5 ? -1 : 1; const l = s.refugios.filter((h) => h.z < me.z - 1.2 && h.id !== deja).map((h) => ({ h, k: lejos(h, me) + Math.abs(h.x - me.x) * 0.5 + (h.z > me.z - 2 ? 2 : 0) + azar(0, 1.6) })).sort((a, b) => a.k - b.k);
      meta = (cerca && (sinLuz || Math.random() < 0.55)) || !l.length || me.z < -s.b * 0.72 ? { id: 0, x: Math.max(-s.a + 0.6, Math.min(s.a - 0.6, me.x + azar(-1.5, 1.5))), z: -s.b - 1 } : { id: (sinLuz && l[1] ? l[Math.random() < 0.5 ? 1 : 0] : l[0]).h.id };
    }
    const h = meta.id ? R.refugio(s, meta.id) : null, a = h ? atras(s, h, t) : meta; if (h && lejos(a, me) < 0.4) return p.d < 0 ? null : { d: -1 };
    let d = rumbo(s, me, a, h?.id, t); if (!sinLuz && lejos(a, me) > 2.2) { if (t > vuelta) { vuelta = t + azar(330, 700); lado = -lado; } const v = R.hacia(d); d = R.rumbo(v.x + -v.z * lado * 0.45 * listo, v.z + v.x * lado * 0.45 * listo); } // zigzag
    const g = R.puede(s, p, t) && !aqui && lejos(a, me) > 1.5 && Math.random() < 0.05 + 0.1 * listo + (me.z < -s.b + 3.2 ? 0.5 : 0) ? 1 : 0; return d === p.d && !g ? null : { d, ...(g ? { g } : {}) };
  };
}
/** Kizaru: sigue a alguien con la luz, le calcula por dónde va y dispara. `listo` 0–1: qué tan bien apunta. */
export function crearKizaru(seat, listo = 0.6) {
  let tras = -1, sig = 0, tira = 0, antes = 0, luz = null, err = { x: 0, z: 0 }, manda = 0, k3 = 1;
  const erra = (d) => { const m = (0.35 + (1 - listo) * 1.5) * (0.55 + d / 22), a = Math.random() * Math.PI * 2, r = Math.sqrt(-2 * Math.log(1 - Math.random() * 0.98)) * 0.55 * m; err = { x: Math.cos(a) * r, z: Math.sin(a) * r }; };
  return function piensa(s, t) {
    luz ??= { ...R.miraDe(s, seat) }; const k = R.foco(s, seat), otros = R.jefes(s).filter((j) => j !== seat), orilla = R.borde(s, t), dt = Math.min(0.1, (t - antes) / 1000), listoTiro = R.dispone(s, t, seat); antes = t; const at = (i) => R.donde(s, s.players[i], t), salvo = (i) => { const o = at(i); return R.salvo(s, o.x, o.z, t, seat); };
    if (t > sig || tras < 0 || R.ausente(s.players[tras], t)) { // ¿a quién? el que va más adelante y está en la luz; si son dos Kizarus, no los dos al mismo
      sig = t + azar(350, 900); const l = s.players.flatMap((p, i) => (p.jefe || R.ausente(p, t) ? [] : [i])).map((i) => { const o = at(i); return { i, k: (s.b - o.z) * 0.16 + (salvo(i) ? -2.6 : 0) + (o.z > orilla - R.SALIDA ? -4 : 0) - (otros.some((j) => lejos(R.miraDe(s, j), o) < 1.6) ? 1.2 : 0) + azar(0, 1.4) }; }).sort((a, b) => b.k - a.k); const cual = l[0]?.i ?? -1; if (cual !== tras) { tras = cual; erra(12); if (s.disparo === 3 && cual >= 0) { const o = at(cual), juntos = l.filter(({ i }) => !salvo(i) && lejos(at(i), o) < 2.6).length; k3 = juntos > 1 && s.balas >= R.GASTA ? 3 : Math.random() < 0.5 ? 2 : 1; } tira = t + azar(260, 520) + (1 - listo) * 320; }
    }
    if (tras < 0) return null; const p = s.players[tras], o = at(tras), h = !R.atado(p, t) && p.d >= 0 ? R.hacia(p.d) : { x: 0, z: 0 }, cual = s.disparo === 3 ? R.bala(s, seat, k3) : R.tipo(s, seat), falta = (R.carga(s, cual) / 1000) * (0.55 + 0.45 * listo), en = salvo(tras);
    const va = { x: Math.max(-s.a, Math.min(s.a, o.x + h.x * R.VEL * falta + err.x)), z: Math.min(s.b, o.z + h.z * R.VEL * falta + err.z) }, l = lejos(va, luz) || 1, m = Math.min(l, (9 + l * 5) * dt); luz.x += ((va.x - luz.x) / l) * m; luz.z += ((va.z - luz.z) / l) * m;
    if (listoTiro && t > tira && lejos(va, luz) < 0.7 && o.z < orilla - R.SALIDA - 0.2 && !en) { tira = t + azar(230, 460) + (1 - listo) * 250; erra(lejos(o, k)); return { f: [luz.x, luz.z], t, ...(s.disparo === 3 ? { k: cual } : {}) }; }
    if (t - manda < 90) return null; manda = t; return { a: [Math.round(luz.x * 100) / 100, Math.round(luz.z * 100) / 100], ...(s.disparo === 3 ? { k: k3 } : {}) };
  };
}
/** Los que juegan solos en una mesa (motor/computadora.js). */
export function crearBots(lugares, listos) {
  const bots = lugares.map((i) => ({ i, gente: crearCorredor(i, listos?.[i] ?? [0.6, 0.7, 0.5, 0.45, 0.65, 0.5, 0.6, 0.55, 0.5][i] ?? 0.5), kizaru: crearKizaru(i, listos?.[i] ?? 0.55) }));
  return (s, t, juega) => {
    if (s.phase !== "play" || t < s.wait || parada(s)) return; const v = structuredClone(R.view(s)); R.cuenta(v, t); if (v.phase !== "play" || v.corte) return;
    for (const b of bots) { const p = s.players[b.i], d = (p.jefe ? b.kizaru : b.gente)(v, t); if (d) juega(b.i, { q: p.q + 1, t, ...d }); }
  };
}
