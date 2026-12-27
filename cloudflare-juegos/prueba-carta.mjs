// Pruebas de las reglas de «La carta enterrada» (sin sala): node cloudflare-juegos/prueba-carta.mjs [--sim]
import * as G from "../public/juegos/carta/carta-reglas.js";
import { crearBot } from "../public/juegos/carta/carta-bot.js";
import { conSacrificio } from "../public/juegos/motor/sacrificio-reglas.js";
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log("  MAL ·", m); } };
const T0 = 1_700_000_000_000, corre = (g, s, t) => { let w, n = 0; while ((w = g.wakeAt(s)) !== null && w <= t && n++ < 200) g.advance(s, t); };
const azarDe = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Una partida entera de bots; `lag` = ms que tarda en llegar cada jugada. */
function partida(seed, { level = 2, n = 4, cartas = 3, listo = [0.8, 0.65, 0.5, 0.35], g = G, extra } = {}) {
  const az = azarDe(seed * 77 + 1), s = g.create(n, seed, T0, { level, cartas }), bots = s.players.map((_, i) => crearBot(i, listo[i], az)), q = Array(n).fill(0), cola = []; let t = T0; const info = { durs: [], hoyos: [], at: 0 };
  while (!s.over && t < T0 + 900_000) {
    t += 16; const fase = s.phase, c = s.carta + s.heat * 10; corre(g, s, t);
    if (s.phase === "gana" && fase === "play") { info.durs.push((s.g.at - s.at0) / 1000); info.hoyos.push(s.hoyos.length); } if (s.phase === "play" && fase !== "play") s.at0 = t;
    bots.forEach((b, i) => { const m = b(g.view(s), t); if (m) { if (m.f !== undefined) { cola.push({ at: t + 40, i, d: { q: ++q[i], t, d: m.f } }); cola.push({ at: t + 41, i, d: { q: ++q[i], t: t + 1, d: -1, e: 1 } }); } else cola.push({ at: t + 40, i, d: { q: ++q[i], t, d: m.d, e: m.e, g: m.g } }); } });
    while (cola.length && cola[0].at <= t) { const m = cola.shift(); g.move(s, m.i, m.d, t); } extra?.(s, t);
    for (const p of s.players) if (Math.hypot(p.x, p.z) > s.r + 0.01) ok(false, "alguien quedó fuera de la isla");
  }
  return { s, secs: (t - T0) / 1000, ...info };
}

{ // Cuentas
  const s = G.create(4, 5, T0, { level: 2 }); ok(G.wakeAt(s) === T0 + G.INTRO, "la intro dura lo suyo"); let t = T0 + G.INTRO; corre(G, s, t); ok(s.phase === "play", "empieza");
  const v = JSON.stringify(G.view(s)); ok(!v.includes('"rng"') && !v.includes('"oc"') && !v.includes('"m"'), "la vista no enseña dónde está");
  const p = s.players[0]; ok(!G.move(s, 0, { q: 1, t, d: 99 }, t) && !G.move(s, 0, { q: 0, t, d: 0 }, t) && !G.move(s, 9, { q: 1, t, d: 0 }, t), "jugadas inválidas"); p.x = 0; p.z = 0;
  ok(G.move(s, 0, { q: 1, t, d: 0 }, t), "camina"); const a = G.donde(p, t + 1000, s.r); ok(Math.abs(a.x - G.VEL) < 1e-6, "velocidad"); ok(Math.hypot(...Object.values(G.donde(p, t + 60000, s.r))) <= s.r + 1e-6, "no se sale");
  ok(!G.move(s, 0, { q: 1, t: t + 100, d: 8 }, t + 100), "una jugada repetida no cuenta"); G.move(s, 0, { q: 2, t: t + 500, d: -1 }, t + 540); ok(Math.abs(p.x - G.VEL / 2) < 0.01, "se detiene donde dijo");
  // Palazo: el otro vuela, queda mareado y luego no le pueden volver a pegar
  const o = s.players[1]; t += 1000; Object.assign(o, { x: p.x + 1.2, z: 0, t }); ok(G.move(s, 0, { q: 3, t, d: -1, g: 1 }, t) && o.k?.by === 0 && p.gol === 1, "le pega"); ok(!G.escarba(s, o, t + 500), "mareado no escarba"); ok(!G.puedePegar(p, t + 500), "descanso del palazo");
  t += G.MAREO + 200; Object.assign(p, { x: o.x - 1, z: o.z, t: t - 100, g: 0 }); G.move(s, 0, { q: 4, t, d: -1, g: 1 }, t); ok(p.gol === 1, "recién levantado no le pegan");
  // Al agua
  t += 3000; Object.assign(o, { x: s.r - 0.5, z: 0, t, d: -1 }); Object.assign(p, { x: s.r - 1.6, z: 0, t, d: -1, g: 0 }); G.move(s, 0, { q: 5, t, d: -1, g: 1 }, t); ok(o.k.agua && Math.hypot(o.x, o.z) <= s.r, "sale volando al mar y regresa a la orilla");
}
{ // Atinarle: cofre, paladas de cada quien y quién se la lleva
  const s = G.create(3, 9, T0, { level: 2 }); let t = T0 + G.INTRO; corre(G, s, t); s.oc = []; const [a, b] = s.players, pala = G.NIVEL[2].pala; Object.assign(a, { x: s.m.x - 0.72, z: s.m.z, t, f: 0 }); let q = 0;
  G.move(s, 0, { q: ++q, t, d: -1, e: 1 }, t); t += pala; corre(G, s, t); ok(s.f?.by === 0 && a.co === 1, "destapa el cofre con su primera palada"); Object.assign(b, { x: s.m.x + 0.8, z: s.m.z, t, f: 16 }); let qb = 0;
  for (let i = 0; i < 2; i++) { G.move(s, 0, { q: ++q, t, d: -1, e: 1 }, t); G.move(s, 1, { q: ++qb, t, d: -1, e: 1 }, t); t += pala; corre(G, s, t); } ok(a.co === 3 && b.co === 2, "cada quien lleva las suyas");
  G.move(s, 0, { q: ++q, t, d: -1, e: 1 }, t); G.move(s, 1, { q: ++qb, t: t + 200, d: -1, g: 1 }, t + 200); ok(a.e === null && a.co === 3, "un palazo le corta la palada, pero no pierde las que lleva");
  t += 500; for (let i = 0; i < 3; i++) { t += 40; G.move(s, 1, { q: ++qb, t, d: -1, e: 1 }, t); t += pala; corre(G, s, t); } ok(s.phase === "gana" && s.g.by === 1 && b.n === 1, "se la lleva quien completa las suyas"); corre(G, s, s.until); ok(s.phase === "listos" && s.carta === 2 && !s.hoyos.length, "sigue la carta 2");
}
{ // Pausa: nadie se mueve y todo sigue donde iba
  const s = G.create(2, 3, T0, {}); let t = T0 + G.INTRO; corre(G, s, t); G.move(s, 0, { q: 1, t, d: 4 }, t); t += 700; const was = G.donde(s.players[0], t, s.r), falta = s.until - t; G.resume(s, t + 9000, t); const now = G.donde(s.players[0], s.wait, s.r);
  ok(Math.abs(was.x - now.x) + Math.abs(was.z - now.z) < 1e-6 && s.until - s.wait === falta, "la pausa no mueve nada"); ok(!G.move(s, 0, { q: 2, t: t + 9000, d: 0 }, t + 9000), "durante el 3, 2, 1 nadie camina");
}
{ // Nadie juega: se acaba solo, sin quedarse colgado
  const s = G.create(4, 1, T0, { level: 4, cartas: 1 }); let t = T0, n = 0; while (!s.over && n++ < 50) { t = G.wakeAt(s); G.advance(s, t); } ok(s.over && G.places(s).length === 4, "se acaba aunque nadie toque nada");
}
{ // Con sacrificio
  const K = conSacrificio(G); let hecho = false; const r = partida(21, { g: K, cartas: 2, extra: (s, t) => { if (!hecho && s.phase === "play" && s.libre && t > s.libre + 50) hecho = K.move(s, 2, { x: 1 }, t); } });
  ok(hecho && r.s.over && K.places(r.s).length === 4 && new Set(K.places(r.s).map((p) => p.place)).size === 4, "sacrificio a media búsqueda"); ok(K.places(r.s)[3].seat === 2, "quien se sacrifica queda atrás de los que siguieron");
}
for (const level of [1, 2, 3, 4]) {
  const N = process.argv.includes("--sim") ? 200 : 40, d = [], h = [], all = [], wins = [0, 0, 0, 0], gol = []; let heats = 0, nadie = 0;
  for (let i = 1; i <= N; i++) { const r = partida(i * 13 + level, { level }); ok(r.s.over, "termina"); d.push(...r.durs); h.push(...r.hoyos); all.push(r.secs); wins[G.places(r.s)[0].seat]++; gol.push(r.s.players.reduce((a, p) => a + p.gol, 0)); if (r.s.heat) heats++; if (r.s.players.every((p) => !p.n)) nadie++; }
  const q = (a, k) => a.sort((x, y) => x - y)[Math.floor(a.length * k)], f = (x) => x.toFixed(0); console.log(`Nivel ${level}: por carta ${f(q(d, 0.1))}/${f(q(d, 0.5))}/${f(q(d, 0.9))} s · hoyos ${q(h, 0.5)} · partida ${f(q(all, 0.5))} s · palazos ${q(gol, 0.5)} · desempates ${heats}/${N} · ganan ${wins.join("/")} · nadie ${nadie}`);
}
console.log(bad ? `${bad} MAL` : "TODO BIEN"); process.exit(bad ? 1 : 0);
