// Quien juega solo en la prueba, en la sala privada y en las simulaciones. Cada quien ve lo mismo que una persona: Imu, A CIEGAS (`R.para`).
import * as R from "./imu-reglas.js";
const lejos = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), uno = (l) => l[Math.floor(Math.random() * l.length)];
/** Quien se esconde (y de fantasma, quien asusta). `listo` 0–1: qué tan rápido y qué tan travieso. `piensa(vista, hora)` → { d, g } o null (nada nuevo). */
export function crearEscondido(seat, listo = 0.6) {
  let ronda = -1, meta = -1, sig = 0, malo = false, otra = 0, tras = -1;
  /** Hacia allá, dándole la vuelta a lo que estorbe. */
  function rumbo(s, me, a, id) {
    let dx = a.x - me.x, dz = a.z - me.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    for (const h of s.sitios) { if (h.id === id) continue; const ax = h.x - me.x, az = h.z - me.z, d = Math.hypot(ax, az), va = (ax * dx + az * dz) / (d || 1); if (d < h.r + 0.95 && va > 0.35 && d < l) { const lado = ax * dz - az * dx > 0 ? -1 : 1; dx += (-az / d) * lado * 1.15; dz += (ax / d) * lado * 1.15; } }
    return R.rumbo(dx, dz);
  }
  const libres = (s) => s.sitios.filter((h) => R.cabe(s, h) || R.adentro(s, h.id).includes(seat));
  return function piensa(s, t) {
    const p = s.players[seat]; if (s.phase !== "oscuro" || t < s.wait + 150 || R.tirado(p, t)) return null; const me = R.donde(s, p, t);
    if (ronda !== s.ronda) { ronda = s.ronda; sig = t + 150 + Math.random() * (1500 - listo * 900); malo = Math.random() < 0.25 + listo * 0.35; otra = Math.random() < 0.22 ? s.at + 2500 + Math.random() * 2500 : 0; tras = -1; meta = p.en >= 0 && Math.random() < 0.45 ? p.en : (uno(libres(s).filter((h) => h.id !== p.en)) ?? s.sitios[0]).id; }
    if (t < sig) return null; sig = t + 80 + Math.random() * 130; const nada = p.d < 0 ? null : { d: -1 };
    if (R.fantasma(p)) { // fantasma: persigue a uno y lo asusta
      if (s.final || p.bu) return nada; if (tras < 0 || !R.vivo(s.players[tras])) tras = uno(R.vivos(s)) ?? -1; if (tras < 0) return nada; const o = R.donde(s, s.players[tras], t), l = lejos(o, me), d = R.rumbo(o.x - me.x, o.z - me.z); if (t < s.at + 1400 + (1 - listo) * 1500) return null;
      if (l < R.BU * 0.75 && R.puedeBu(s, p, t)) { if (R.vivos(s).length > 2 || Math.random() < 0.7) return { d: -1, g: 1 }; } return l < 0.7 ? nada : d === p.d ? null : { d };
    }
    if (p.en >= 0) { // ya está escondido: a veces se cambia, a veces saca a un compañero
      if (otra && t > otra && t < s.until - 3200) { otra = 0; const h = uno(libres(s).filter((q) => q.id !== p.en)); if (h) { meta = h.id; return p.d < 0 ? { d: rumbo(s, me, h, h.id) } : { d: -1 }; } }
      if (p.en !== meta && !otra) { if (p.d >= 0 && !p.solto) return { d: -1 }; const h = R.sitio(s, meta); if (h && R.cabe(s, h) && t < s.until - 2200) return { d: rumbo(s, me, h, h.id) }; meta = p.en; }
      if (malo && R.puede(s, p, t) && R.alcance(s, seat, t) >= 0 && Math.random() < 0.03 + listo * 0.05) { malo = false; return { d: -1, g: 1 }; } return nada;
    }
    let h = R.sitio(s, meta); if (!h || (!R.cabe(s, h) && (lejos(h, me) > 2.6 || !malo))) { const l = libres(s); h = l.sort((a, b) => lejos(a, me) - lejos(b, me))[0] ?? h; if (h) meta = h.id; } if (!h) return nada;
    const l = lejos(h, me), d = rumbo(s, me, h, h.id); if (!R.cabe(s, h) && l < h.r + 1.1 && R.puede(s, p, t) && R.alcance(s, seat, t) >= 0) { malo = Math.random() < 0.4; return { d: R.rumbo(h.x - me.x, h.z - me.z), g: 1 }; } // lleno: saca a alguien
    return d === p.d ? null : { d };
  };
}
/** Imu: pasea la luz, duda, marca y lanza. */
export function crearImu(seat, listo = 0.5) {
  let id = "", va = null, sig = 0, marca = 0, luz = { x: 0, z: 0 }, antes = 0, vi = [];
  return function piensa(s, t) {
    if (s.phase === "luz") vi = s.players.flatMap((p) => (R.vivo(p) && p.en >= 0 ? [p.en] : [])); if (s.phase !== "apunta") return null; const k = `${s.ronda}`; if (id !== k) { id = k; va = null; luz = { ...s.luz }; marca = t + 1500 + Math.random() * 1800; antes = t; sig = 0; }
    const dt = Math.min(0.1, (t - antes) / 1000), quedan = s.sitios.filter((h) => !s.tiros.includes(h.id)); if (!va || (lejos(va, luz) < 0.2 && t > sig)) { va = uno(s.sitios); sig = t + 350 + Math.random() * 600; }
    if (t > marca) { if (s.tiros.length < s.tope) { const pesos = quedan.map((h) => (h.cabe > 1 ? 1.5 : 1) * (vi.includes(h.id) ? 1 + listo * 0.6 : 1)), total = pesos.reduce((a, b) => a + b, 0); let r = Math.random() * total, i = 0; while (i < pesos.length - 1 && (r -= pesos[i]) > 0) i++; marca = t + 900 + Math.random() * 1300; va = quedan[i]; sig = t + 700; return { m: quedan[i].id }; } marca = t + 1e9; return { f: 1 }; }
    if (t - antes < 90) return null; const l = lejos(va, luz) || 1, m = Math.min(l, 6.5 * dt); luz.x += ((va.x - luz.x) / l) * m; luz.z += ((va.z - luz.z) / l) * m; antes = t; return m < 0.01 ? null : { a: [Math.round(luz.x * 100) / 100, Math.round(luz.z * 100) / 100] };
  };
}
/** Los que juegan solos en una mesa (motor/computadora.js). */
export function crearBots(lugares) {
  const bots = lugares.map((i) => ({ i, gente: crearEscondido(i, [0.6, 0.7, 0.5, 0.4, 0.65, 0.45, 0.6, 0.55, 0.5][i] ?? 0.5), imu: crearImu(i) }));
  return (s, t, juega) => {
    if (s.over || t < s.wait || !["oscuro", "apunta", "luz"].includes(s.phase)) return; const v = structuredClone(R.view(s)); R.cuenta(v, t); let ciega = null;
    for (const b of bots) { const p = s.players[b.i], d = p.jefe ? b.imu((ciega ??= R.para(v, b.i)), t) : b.gente(v, t); if (d) juega(b.i, { q: p.q + 1, t, ...d }); }
  };
}
