// Pruebas de las reglas de «La carta enterrada» (sin sala): node cloudflare-juegos/prueba-carta.mjs [--sim]
import * as G from "../public/juegos/carta/carta-reglas.js";
import { crearBot } from "../public/juegos/carta/carta-bot.js";
import { conSacrificio } from "../public/juegos/motor/sacrificio-reglas.js";
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log("  MAL ·", m); } };
const T0 = 1_700_000_000_000, corre = (g, s, t) => { let w, n = 0; while ((w = g.wakeAt(s)) !== null && w <= t && n++ < 200) g.advance(s, t); };
const azarDe = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Una partida entera de bots; `lag` = ms que tarda en llegar cada jugada. */
function partida(seed, { level = 2, n = 4, cartas = 3, listo = [0.8, 0.65, 0.5, 0.35], g = G, extra } = {}) {
  const az = azarDe(seed * 77 + 1), s = g.create(n, seed, T0, { level, cartas }), bots = s.players.map((_, i) => crearBot(i, listo[i], az)), q = Array(n).fill(0), cola = []; let t = T0; const info = { durs: [], pelea: [], hoyos: [], at: 0 };
  while (!s.over && t < T0 + 1_500_000) {
    t += 16; const fase = s.phase, c = s.carta + s.heat * 10; corre(g, s, t);
    if (s.phase === "gana" && fase === "play") { info.durs.push((s.g.at - s.at0) / 1000); if (s.f) info.pelea.push((s.g.at - s.f.at) / 1000); info.hoyos.push(s.hoyos.length); } if (s.phase === "play" && fase !== "play") s.at0 = t;
    bots.forEach((b, i) => { const m = b(g.view(s), t); if (m) { if (m.f !== undefined) { cola.push({ at: t + 40, i, d: { q: ++q[i], t, d: m.f } }); cola.push({ at: t + 41, i, d: { q: ++q[i], t: t + 1, d: -1, e: 1 } }); } else cola.push({ at: t + 40, i, d: { q: ++q[i], t, d: m.d, e: m.e, g: m.g, b: m.b } }); } });
    while (cola.length && cola[0].at <= t) { const m = cola.shift(); g.move(s, m.i, m.d, t); } extra?.(s, t);
    for (const p of s.players) if (Math.hypot(p.x, p.z) > s.r + 0.01) ok(false, "alguien quedó fuera de la isla"); if (s.f && s.phase === "play") for (const p of s.players) { const o = G.donde(p, t, s.r, s.f); if (G.vivo(p) && !(p.k && t < p.k.u) && Math.hypot(o.x - s.f.x, o.z - s.f.z) < G.SOLIDO - 0.01) ok(false, "alguien quedó dentro del cofre"); }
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
/** Una mesa ya buscando, sin sorpresas enterradas ni bombas; `junto(i, dx)` pone a alguien junto a la carta. */
function mesa(n, seed, level = 2) { const s = G.create(n, seed, T0, { level }), t = T0 + G.INTRO; corre(G, s, t); s.oc = []; s.cosas = []; const q = Array(n).fill(0); return { s, t, N: G.NIVEL[level], haz: (i, t, d) => G.move(s, i, { q: ++q[i], t, d: -1, ...d }, t), junto: (i, dx, t) => Object.assign(s.players[i], { x: s.m.x + dx, z: s.m.z, t, f: dx < 0 ? 0 : 16 }) }; }
/** Lo destapa el 0, de dos paladas. */
function cofre(n, seed) { const M = mesa(n, seed), { s, N } = M; M.junto(0, -0.72, M.t); for (let i = 0; i < 2; i++) { M.haz(0, M.t, { e: 1 }); M.t += N.pala; corre(G, s, M.t); } return M; }
{ // Un hoyo son dos paladas
  const M = mesa(2, 7), { s, N } = M, [a, b] = s.players; let t = M.t; Object.assign(a, { x: 0, z: 0, t, f: 0 }); if (Math.hypot(s.m.x - 0.72, s.m.z) < 1.5) s.m = { x: -5, z: -5 };
  M.haz(0, t, { e: 1 }); t += N.pala; corre(G, s, t); ok(!s.hoyos.length && s.medios.length === 1 && a.hoy === 0, "una palada lo deja a medias, sin pista"); ok(G.blanco(s, a, a).medio, "la segunda cae en el mismo hoyo");
  M.haz(0, t, { e: 1 }); t += N.pala; corre(G, s, t); ok(s.hoyos.length === 1 && !s.medios.length && s.hoyos[0].x === 0.72 && a.hoy === 1, "la segunda lo acaba y dice la pista");
  Object.assign(a, { x: 0, z: 3, t, f: 0 }); M.haz(0, t, { e: 1 }); ok(M.haz(0, t + 120, { e: 1 }) && a.otra, "dos toques rápidos cuentan los dos"); t += N.pala * 2; corre(G, s, t); ok(s.hoyos.length === 2, "y sale el hoyo");
  Object.assign(a, { x: 0, z: -3, t, f: 0 }); M.haz(0, t, { e: 1 }); t += N.pala; corre(G, s, t); Object.assign(a, { x: -4, z: 4, t }); Object.assign(b, { x: 1.4, z: -3, t, f: 16 }); M.haz(1, t, { e: 1 }); t += N.pala; corre(G, s, t); ok(s.hoyos.length === 3 && b.hoy === 1, "otro puede acabar el que dejaste a medias");
  Object.assign(a, { x: 0, z: 0, t, f: 8 }); Object.assign(b, { x: 0, z: 1.44, t, f: 24 }); M.haz(0, t, { e: 1 }); M.haz(1, t, { e: 1 }); t += N.pala; corre(G, s, t); ok(s.hoyos.length === 4 && !s.medios.length, "los dos en el mismo lugar: una de cada quien");
  for (const l of [1, 2, 3, 4]) ok(G.SEPARA < G.NIVEL[l].atina, "ningún hoyo puede tapar la carta");
}
{ // La barra: sube a paladas, nunca baja sola ni con un palazo
  const M = cofre(3, 9), { s, N } = M, [a, b] = s.players, sube = 100 / N.cofre; let t = M.t; ok(s.f?.by === 0 && Math.abs(a.co - sube) < 1e-6 && !b.co, "destapa el cofre y empieza su barra"); ok(s.until >= G.NUNCA && G.wakeAt(s) < t + 60_000, "la batalla no tiene límite de tiempo"); ok(b.c > t && a.c <= t, "los demás corren más para llegar");
  M.junto(1, 1, t); for (let i = 0; i < 3; i++) { M.haz(0, t, { e: 1 }); M.haz(1, t, { e: 1 }); t += G.SACA; corre(G, s, t); } ok(Math.abs(a.co - 4 * sube) < 1e-6 && Math.abs(b.co - 3 * sube) < 1e-6, "cada quien llena la suya");
  const va = a.co; t += 20_000; corre(G, s, t); ok(s.phase === "play" && a.co === va, "no baja sola"); M.junto(0, -0.95, t); M.junto(1, -1.95, t); s.players[1].f = 0;
  M.haz(0, t, { e: 1 }); M.haz(1, t + 200, { g: 1 }); ok(a.k && a.e === null && a.co === va, "un palazo lo tumba y le corta la palada, pero no le quita barra");
  t += 600; M.junto(1, 1, t); let n = 0; while (s.phase === "play" && n++ < 30) { M.haz(1, t, { e: 1 }); t += G.SACA; corre(G, s, t); } ok(s.phase === "gana" && s.g.by === 1 && b.n === 1, "se la lleva quien llena su barra"); corre(G, s, s.until); ok(s.phase === "listos" && s.carta === 2 && !s.hoyos.length && !s.medios.length && !s.players.some((p) => p.co || p.b) && !s.tiros.length, "sigue la carta 2, limpia");
}
{ // El cofre es sólido y el palazo llega hasta donde llega la pala
  const M = cofre(2, 4), { s } = M, [a, b] = s.players, d = (o) => Math.hypot(o.x - s.f.x, o.z - s.f.z); let t = M.t; ok(d(a) >= G.SOLIDO - 0.002, "al salir hace a un lado a quien lo destapó");
  for (const lado of [0, 0.02, -0.3, 0.6, -0.85]) { Object.assign(a, { x: s.f.x - 2.5, z: s.f.z + lado, t, d: 0, c: 0, k: null }); let min = 9, antes = a; for (let k = 0; k <= 2400; k += 10) { const o = G.donde(a, t + k, 99, s.f); min = Math.min(min, d(o)); ok(Math.hypot(o.x - antes.x, o.z - antes.z) < G.VEL * 0.01 + 0.01, "sin brincos al rodearlo"); antes = o; } ok(min >= G.SOLIDO - 0.01, "nadie lo atraviesa"); ok(lado === 0 ? antes.x < s.f.x : antes.x > s.f.x + 0.5, "si no vas derechito al centro, le das la vuelta"); }
  const E = mesa(2, 6), [p, q] = E.s.players; Object.assign(p, { x: 0, z: 0, f: 0, t: E.t, d: -1 }); const da = (x, z) => (Object.assign(q, { x, z, t: E.t, d: -1 }), G.alcance(E.s, 0, E.t) === 1); ok(da(1.6, 0) && da(1.2, 0.9) && !da(1.75, 0), "enfrente llega lo que mide la pala"); ok(da(-1, 0) && !da(-1.3, 0) && !da(0, 1.3), "atrás y a los lados, solo pegado"); void b;
}
{ // Todos se fueron: la mesa no se queda colgada
  const M = cofre(2, 4), { s } = M; let t = M.t; M.junto(1, 1, t); for (let i = 0; i < 2; i++) { M.haz(1, t, { e: 1 }); t += G.SACA; corre(G, s, t); } corre(G, s, t + G.QUIETOS - 1500); ok(s.phase === "play", "sigue mientras alguien pueda volver"); for (let i = 0; i < 5; i++) corre(G, s, t + G.QUIETOS); ok(s.phase === "gana" && s.g.by === 1, "se la queda la barra más llena");
}
{ // Bombas: se recogen, una a la vez, caen en el cofre y marean a todos los del círculo
  const M = cofre(4, 12), { s, N } = M, [a, b, c, d] = s.players; let t = M.t; const m = Math.hypot(s.f.x, s.f.z) || 1, ux = -s.f.x / m, uz = -s.f.z / m; // hacia el centro de la isla
  Object.assign(d, { x: s.f.x + ux * 5, z: s.f.z + uz * 5, t }); s.cosas = [{ x: d.x + 0.5, z: d.z, at: t }]; ok(!M.haz(3, t, { b: 1 }) || !s.tiros.length, "sin bomba no hay nada que aventar"); M.haz(3, t, { e: 1 }); t += G.SACA; corre(G, s, t); ok(d.b === 1 && !s.cosas.length, "la recoge con una palada");
  s.cosas = [{ x: d.x + 0.5, z: d.z, at: t }]; M.haz(3, t, { e: 1 }); ok(!d.e, "solo cabe una"); s.cosas = [];
  M.junto(1, 0.95, t); Object.assign(c, { x: s.f.x + ux * 2.45, z: s.f.z + uz * 2.45, t }); M.junto(0, -0.95, t); M.haz(0, t, { e: 1 }); a.co = 60; const va = a.co; ok(M.haz(3, t, { b: 1 }) && s.tiros.length === 1 && s.tiros[0].x === s.f.x && d.b === 0, "la avienta al cofre"); ok(!a.k, "avisa antes de estallar");
  t += G.MECHA; corre(G, s, t); ok(a.k?.bomba && b.k?.bomba && !c.k && !d.k && !s.tiros.length, "marea a los del círculo y a nadie más"); ok(a.k.u - a.k.a >= G.ATURDE && Math.abs(a.co - (va + 100 / N.cofre * (G.MECHA >= G.SACA ? 1 : 0) - N.quita)) < 1e-6, "quedan mareados y pierden un pedazo"); ok(!G.escarba(s, a, t + 1000), "mareado no escarba"); ok(d.gol >= 2, "cuenta como golpes suyos");
  const E = mesa(2, 6), p = E.s.players[0]; Object.assign(p, { x: 0, z: 0, b: 1, t: E.t }); Object.assign(E.s.players[1], { x: 3, z: 0, t: E.t }); ok(G.mira(E.s, 0, E.t).x === 3, "sin cofre le apunta al rival más cercano"); Object.assign(E.s.players[1], { x: 0.6 }); E.haz(0, E.t, { b: 1 }); corre(G, E.s, E.t + G.MECHA); ok(p.k?.bomba, "si te quedas en el círculo también te toca"); ok(!/"prox"|"solos"/.test(JSON.stringify(G.view(E.s))), "no se sabe cuándo sale la otra");
}
{ // Pausa: nadie se mueve y todo sigue donde iba
  const s = G.create(2, 3, T0, {}); let t = T0 + G.INTRO; corre(G, s, t); G.move(s, 0, { q: 1, t, d: 4 }, t); t += 700; const was = G.donde(s.players[0], t, s.r), falta = s.solos - t, tr = (s.tiros.push({ x0: 0, z0: 0, x: 1, z: 1, a: t, u: t + 800, by: 1 }), s.tiros[0]); G.resume(s, t + 9000, t); const now = G.donde(s.players[0], s.wait, s.r);
  ok(Math.abs(was.x - now.x) + Math.abs(was.z - now.z) < 1e-6 && s.solos - s.wait === falta && tr.u - s.wait === 800, "la pausa no mueve nada"); ok(!G.move(s, 0, { q: 2, t: t + 9000, d: 0 }, t + 9000), "durante el 3, 2, 1 nadie camina");
}
{ // Nadie juega: se acaba solo, sin quedarse colgado
  const s = G.create(4, 1, T0, { level: 4, cartas: 1 }); let t = T0, n = 0; while (!s.over && n++ < 50) { t = G.wakeAt(s); G.advance(s, t); } ok(s.over && G.places(s).length === 4, "se acaba aunque nadie toque nada");
}
{ // Con sacrificio
  const K = conSacrificio(G); let hecho = false; const r = partida(21, { g: K, cartas: 2, extra: (s, t) => { if (!hecho && s.phase === "play" && s.libre && t > s.libre + 50) hecho = K.move(s, 2, { x: 1 }, t); } });
  ok(hecho && r.s.over && K.places(r.s).length === 4 && new Set(K.places(r.s).map((p) => p.place)).size === 4, "sacrificio a media búsqueda"); ok(K.places(r.s)[3].seat === 2, "quien se sacrifica queda atrás de los que siguieron");
}
for (const level of [1, 2, 3, 4]) {
  const pe = [], N = process.argv.includes("--sim") ? 200 : 40, d = [], h = [], all = [], wins = [0, 0, 0, 0], gol = []; let heats = 0, nadie = 0;
  for (let i = 1; i <= N; i++) { const r = partida(i * 13 + level, { level }); ok(r.s.over, "termina"); d.push(...r.durs); h.push(...r.hoyos); pe.push(...r.pelea); all.push(r.secs); wins[G.places(r.s)[0].seat]++; gol.push(r.s.players.reduce((a, p) => a + p.gol, 0)); if (r.s.heat) heats++; if (r.s.players.every((p) => !p.n)) nadie++; }
  const q = (a, k) => a.sort((x, y) => x - y)[Math.floor(a.length * k)], f = (x) => x.toFixed(0); console.log(`Nivel ${level}: por carta ${f(q(d, 0.1))}/${f(q(d, 0.5))}/${f(q(d, 0.9))} s · pelea ${f(q(pe, 0.1))}/${f(q(pe, 0.5))}/${f(q(pe, 0.9))} s · hoyos ${q(h, 0.5)} · partida ${f(q(all, 0.5))} s · palazos ${q(gol, 0.5)} · desempates ${heats}/${N} · ganan ${wins.join("/")} · nadie ${nadie}`);
}
console.log(bad ? `${bad} MAL` : "TODO BIEN"); process.exit(bad ? 1 : 0);
