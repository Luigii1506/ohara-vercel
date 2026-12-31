// Las computadoras de «Sogeking contra Van Augur»: la prueba (#prueba=1) y la sala privada («Invitar a jugar»). Mandan lo mismo que un teléfono y solo tiran a lo que se ve desde donde están.
//   Se esconde mientras recarga → escoge por qué lado asomarse → si ve a alguien, tarda en reaccionar, acomoda la mira y dispara (con error: ver `PULSO`) → se vuelve a tapar. A veces solo se asoma y se mete, para que gastes tu tiro.
import * as R from "./sogeking-reglas.js";
import { ANCHO, PLANOS, TIPOS, alla, hacia, mueve, ojo, seVe } from "./escondites.js";
const azar = Math.random, entre = (a, b) => a + azar() * (b - a), PASITO = 45, campana = () => (azar() + azar() + azar() - 1.5) / 0.87;
/** ve = lo que tarda en reaccionar (ms) · error = qué tanto falla (metros en el rival) · calma = cuánto se queda escondida. */
const PULSO = { 1: { ve: [900, 1500], error: 0.85, calma: [900, 2200] }, 2: { ve: [650, 1150], error: 0.6, calma: [700, 1800] }, 3: { ve: [480, 850], error: 0.42, calma: [500, 1500] }, 4: { ve: [340, 620], error: 0.3, calma: [400, 1200] } };

export function crearBots(lugares) {
  const bots = lugares.map((i) => ({ i, c: -1, p: null, antes: 0, g: 0, a: 0, plan: "tapa", hasta: 0, va: null, lado: 1, cual: 0, vio: 0, mira: null, mando: 0, ult: "" }));
  return (s, t, juega) => {
    if (s.phase !== "duelo" || t < s.wait) return; const L = PULSO[s.level];
    for (const b of bots) {
      const yo = s.players[b.i], el = R.donde(s.hist[1 - b.i], t - 130), /* te ve con el retraso de un teléfono */ vivos = s.cub[b.i], suyos = s.cub[1 - b.i]; if (!yo || t - b.antes < PASITO) continue; const dt = Math.min(0.12, (t - (b.antes || t - PASITO)) / 1000); b.antes = t;
      if (b.c !== yo.c || !b.p) Object.assign(b, { c: yo.c, p: { x: yo.x, z: yo.z }, plan: "tapa", hasta: t + entre(500, 1500), va: null, cual: PLANOS[s.plano].sale, lado: azar() < 0.5 ? 1 : -1, g: 0, a: 0, vio: 0, mira: null });
      const quedan = PLANOS[s.plano].l.map((_, n) => n).filter((n) => vivos[n]), lista = R.lista(s, yo, t), veo = seVe(b.p, el, s.plano, vivos, suyos, s.lejos, s.aguante);
      if (b.plan === "tapa") {
        if (!quedan.length) { b.plan = "corre"; b.va = null; } else {
          if (!vivos[b.cual]) b.cual = quedan.reduce((m, n) => (Math.abs(PLANOS[s.plano].l[n].x - b.p.x) < Math.abs(PLANOS[s.plano].l[m].x - b.p.x) ? n : m)); const c = PLANOS[s.plano].l[b.cual], q = TIPOS[c.k]; b.va = { x: c.x + (q.hueco ? b.lado * 1.05 : 0), z: c.z + q.d / 2 + 0.8 };
          if (t > b.hasta && lista) { if (azar() < 0.3 && quedan.length > 1) { b.cual = quedan[Math.floor(azar() * quedan.length)]; b.hasta = t + entre(600, 1200); } else { b.lado = azar() < 0.72 ? -b.lado : b.lado; const x = q.hueco && azar() < 0.6 ? c.x : c.x + b.lado * (q.w / 2 + 0.55), lado2 = Math.abs(x) > ANCHO - 0.6 ? c.x - b.lado * (q.w / 2 + 0.55) : x; b.va = { x: lado2, z: c.z + q.d / 2 + 0.5 }; b.plan = "asoma"; b.amaga = azar() < 0.28; b.hasta = t + (b.amaga ? entre(330, 520) : entre(2200, 4200)); b.vio = 0; b.mira = null; } }
        }
      } else if (b.plan === "corre") { if (!b.va || Math.hypot(b.va.x - b.p.x, b.va.z - b.p.z) < 0.3) b.va = { x: entre(-5.8, 5.8), z: entre(0.8, 4) }; if (quedan.length) b.plan = "tapa"; }
      else if (t > b.hasta || !lista) { b.plan = "tapa"; b.hasta = t + (b.amaga && lista ? entre(250, 700) : entre(...L.calma)); b.amaga = false; b.vio = 0; }
      let dispara = false, con = false;
      if (veo && lista && b.plan !== "tapa") {
        if (!b.vio) { b.vio = t + entre(...L.ve); const e = L.error * (s.lejos / 25) ** 0.35 * (Math.abs(b.p.x - (b.va?.x ?? b.p.x)) > 0.4 ? 1.35 : 1); b.mira = { x: campana() * e, y: 1.5 + campana() * e * 0.8 }; }
        const o = ojo(b.p), q = alla(el, b.mira.y, s.lejos); q[0] += b.mira.x; const h = hacia(o, q), k = Math.min(1, dt * 9); b.g += (h.g - b.g) * k; b.a += (h.a - b.a) * k; con = b.vio - t < 700; if (t > b.vio && Math.hypot(h.g - b.g, h.a - b.a) < 0.012) dispara = true;
      } else { b.vio = 0; b.g += ((b.plan === "asoma" ? -b.p.x * 0.02 : 0) - b.g) * Math.min(1, dt * 3); b.a *= 1 - Math.min(1, dt * 3); if (b.plan === "asoma" && b.hasta - t < 700 && lista && quedan.length && s.aguante && azar() < 0.05) { const l = PLANOS[s.plano].l.map((_, n) => n).filter((n) => suyos[n]), c = PLANOS[s.plano].l[l[Math.floor(azar() * l.length)]]; if (c) { const h = hacia(ojo(b.p), alla({ x: c.x + 0.8, z: c.z }, 1.6, s.lejos)); b.g = h.g; b.a = h.a; dispara = true; } } } // nadie a la vista: le pega a un escondite
      if (b.va) { const dx = b.va.x - b.p.x, dz = b.va.z - b.p.z, d = Math.hypot(dx, dz), v = (con ? R.VEL_MIRA : R.VEL * 0.92) * dt; if (d > 0.05) mueve(b.p, (dx / d) * Math.min(d, v), (dz / d) * Math.min(d, v), s.plano, vivos); }
      const m = { p: [Math.round(b.p.x * 100), Math.round(b.p.z * 100)], g: Math.round(b.g * 1e4), a: Math.round(b.a * 1e4), m: con ? 1 : 0, c: yo.c }, k = JSON.stringify(m), avisa = s.balas.some((q) => q.i !== b.i && q.fin <= t && yo.t < q.fin); if (!dispara && !avisa && (k === b.ult || t - b.mando < 85)) continue; b.ult = k; b.mando = t;
      juega(b.i, { q: yo.q + 1, t, ...m, ...(dispara ? { f: 1, e: [Math.round(el.x * 100), Math.round(el.z * 100)] } : {}) }); if (dispara) { b.plan = quedan.length ? "tapa" : "corre"; b.hasta = t + entre(...L.calma); b.vio = 0; }
    }
  };
}
