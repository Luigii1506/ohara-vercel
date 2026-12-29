// Quien juega solo en la prueba de «La cara de Mr. 2»: va punto por punto, jala poquito a poco y nunca le queda perfecta.
import { abierta, LARGO, metido, parecido, PUNTOS } from "./mueca-reglas.js";
/** `mano` = qué tan bien lo hace (0–1). Regresa fn(t, muestra, desde, hasta) → lo jalado a esa hora. */
export function crearBot(mano = 0.6, rnd = Math.random) {
  let clave = "", plan = [];
  return (now, t, at, until) => {
    const id = `${at}`; if (id !== clave) {
      clave = id; const van = PUNTOS.map((_, k) => k).filter((k) => Math.hypot(t[k * 2], t[k * 2 + 1]) > 1).sort(() => rnd() - 0.5), dura = until - at, paso = Math.min(3600, (dura * 0.86) / Math.max(1, van.length)); let h = at + 700 + rnd() * 1300;
      const error = () => (rnd() + rnd() - 1) * (150 - mano * 125); plan = van.map((k) => { const a = h, b = h + paso * (0.4 + rnd() * 0.35); h += paso * (0.8 + rnd() * 0.3); const x = t[k * 2] + error(), y = t[k * 2 + 1] + error(); return rnd() > 0.97 - (1 - mano) * 0.25 ? null : { k, a, b, x, y, pasado: 1 + rnd() * 0.3 }; }).filter(Boolean);
    }
    const d = Array(PUNTOS.length * 2).fill(0); for (const p of plan) { const q = Math.min(1, Math.max(0, (now - p.a) / (p.b - p.a))); if (!q) continue; const e = q < 0.7 ? (q / 0.7) * p.pasado : p.pasado + (1 - p.pasado) * ((q - 0.7) / 0.3), l = Math.hypot(p.x, p.y) * e, c = l > LARGO ? LARGO / l : 1; d[p.k * 2] = Math.round(p.x * e * c); d[p.k * 2 + 1] = Math.round(p.y * e * c); }
    return d;
  };
}

/**
 * Con maldad: hace lo suyo, arregla lo que le jalaron, de vez en cuando se mete a la cara de otro (casi siempre a la que va mejor) y, si ve una mano en la suya, a
 * veces alcanza a darle un manazo. Regresa piensa(vista, hora) → lo que manda (sin `n`) o null. `malo` 0–1 = qué tan seguido se le antoja.
 */
export function crearTravieso(seat, mano = 0.6, malo = 0.5, rnd = Math.random) {
  const suyo = crearBot(mano, rnd), N = PUNTOS.length; let parte = 0, lejos = 0, antes = 0, antojo = 0, plan = null, vio = 0, pega = 0, chueco = Array(N).fill(0);
  return (s, t) => {
    if (s.at !== parte) { parte = s.at; lejos = 0; antes = t; antojo = t + 4000 + rnd() * 9000; plan = null; vio = 0; chueco = Array(N).fill(0); } const p = s.players[seat], dt = t - antes; antes = t;
    const en = metido(s, seat);
    if (en >= 0) { // en la cara de otro: escoge una parte, la jala y la suelta
      lejos += dt; const q = s.players[en]; if (!plan || plan.en !== en) { const k = Math.floor(rnd() * N), a = rnd() * Math.PI * 2, l = 260 + rnd() * 200; plan = { en, k, x0: q.d[k * 2], y0: q.d[k * 2 + 1], x: Math.cos(a) * l, y: Math.sin(a) * l, de: t + 450 + rnd() * 500, dura: 380 + rnd() * 350 }; }
      if (t < plan.de) return null; const w = Math.min(1, (t - plan.de) / plan.dura), m = { j: en, c: [plan.k, Math.round(plan.x0 + (plan.x - plan.x0) * w), Math.round(plan.y0 + (plan.y - plan.y0) * w)] }; if (w === 1) { m.s = 1; plan = null; } return m;
    }
    plan = null; if (p.dentro) { if (vio !== p.dentro.t) { vio = p.dentro.t; pega = rnd() < 0.3 + mano * 0.35 ? t + 520 + rnd() * 900 : Infinity; } if (t >= pega) { pega = Infinity; return { z: 1 }; } }
    if (t >= antojo && s.until - t > 2500) { antojo = t + (5000 + rnd() * 9000) / Math.max(0.1, malo * 1.6); const van = s.players.map((_, j) => j).filter((j) => abierta(s, seat, j, t)).sort((a, b) => parecido(s.t, s.players[b].d) - parecido(s.t, s.players[a].d)); if (van.length) return { e: van[rnd() < 0.65 ? 0 : Math.floor(rnd() * van.length)] }; }
    const d = suyo(t - lejos, s.t, s.at, s.until), c = []; // lo suyo, sin el rato que anduvo de metiche; lo que le jalaron lo arregla cuando se da cuenta
    for (let k = 0; k < N; k++) { const x = d[k * 2] - p.d[k * 2], y = d[k * 2 + 1] - p.d[k * 2 + 1], l = Math.hypot(x, y); if (l < 2 || p.dentro?.k === k) { chueco[k] = 0; continue; } if (l > 170 && !chueco[k]) chueco[k] = t + 700 + rnd() * 1500; if (chueco[k] > t) continue; const q = l > 170 || chueco[k] ? Math.min(1, 120 / l) : 1; c.push(k, Math.round(p.d[k * 2] + x * q), Math.round(p.d[k * 2 + 1] + y * q)); }
    return c.length ? { j: seat, c } : null;
  };
}

/** Los que juegan solos en una mesa (motor/computadora.js). */
export function crearBots(lugares) {
  const bots = lugares.map((i) => ({ i, piensa: null, hizo: 0 })), MANO = [0.86, 0.72, 0.5, 0.3], MALO = [0.5, 0.7, 0.35, 1];
  return (s, t, juega) => {
    if (s.phase !== "jala") return;
    for (const b of bots) {
      const { i } = b, p = s.players[i]; if (!p.juega || p.f) continue; if (t >= s.until) { juega(i, { d: p.d, f: 1 }); continue; } if (t - b.hizo < 130) continue; b.hizo = t;
      b.piensa ??= s.maldad ? crearTravieso(i, MANO[i], MALO[i]) : crearBot(MANO[i]);
      if (s.maldad) { const x = b.piensa(s, t); if (x) juega(i, x.c ? { ...x, n: p.n + 1 } : x); continue; }
      const d = b.piensa(t, s.t, s.at, s.until); if (d.join() !== p.d.join()) juega(i, { d });
    }
  };
}
