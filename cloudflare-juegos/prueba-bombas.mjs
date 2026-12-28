// Pruebas de las reglas de «Bombazo en Alabasta» (sin sala): node cloudflare-juegos/prueba-bombas.mjs [--sim]
import * as G from "../public/juegos/bombas/bombas-reglas.js";
import { crearBot } from "../public/juegos/bombas/bombas-bot.js";
import { conSacrificio } from "../public/juegos/motor/sacrificio-reglas.js";
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log("  MAL ·", m); } };
const T0 = 1_700_000_000_000, corre = (g, s, t) => { let w, n = 0; while ((w = g.wakeAt(s)) !== null && w <= t && n++ < 5000) g.advance(s, t); };
const azarDe = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Un patio sin barriles, ya jugando, con la gente donde se diga. */
function patio(n, at, options = {}) { const s = G.create(n, 7, T0, { level: 2, gana: 1, ...options }); s.m = s.m.replaceAll("+", "."); s.oc = {}; corre(G, s, T0 + G.INTRO); at.forEach(([x, z], i) => Object.assign(s.players[i], { x, z, r: 2 })); return s; }
const T = T0 + G.INTRO, cerca = (a, b, e = 0.03) => Math.abs(a - b) < e; let qn = 0; const mv = (s, i, t, d, extra = {}) => G.move(s, i, { q: ++qn, t, d, ...extra }, t);
const muro = (s, x, z) => (s.m = s.m.slice(0, G.casilla(x, z)) + "+" + s.m.slice(G.casilla(x, z) + 1));

{ // Caminar y esquinas
  const s = patio(2, [[1, 1], [9, 11]]), p = s.players[0], v = G.NIVEL[2].vel; ok(!mv(s, 0, T, 7) && !mv(s, 5, T, 0), "jugadas inválidas"); mv(s, 0, T, 0); ok(cerca(G.donde(s, p, T + 1000).x, 1 + v), "velocidad"); ok(cerca(G.donde(s, p, T + 60000).x, 9), "se para en la pared");
  ok(!G.move(s, 0, { q: qn, t: T + 10, d: 1 }, T + 10), "una repetida no cuenta"); mv(s, 0, T + 545, 1); let o = G.donde(s, p, T + 545); ok(cerca(o.x, 2.8, 0.02), "va en 2.8"); o = G.donde(s, p, T + 1500); ok(cerca(o.x, 3) && o.z > 2, "perdona la esquina de adelante"); 
  const s2 = patio(2, [[1, 1], [9, 11]]); mv(s2, 0, T, 0); mv(s2, 0, T + 400, 1); o = G.donde(s2, s2.players[0], T + 1200); ok(cerca(o.x, 3) && o.z > 1.5, "a media cuadra entre dos esquinas se va a la más cercana"); mv(s2, 0, T + 1201, 0); mv(s2, 0, T + 1230, -1); const a = G.donde(s2, s2.players[0], T + 9000); ok(cerca(a.x % 1, 0) || cerca(a.z % 1, 0), "siempre va por un carril");
}
{ // Bombas: cruz, paredes, barriles, cadena
  const s = patio(3, [[1, 1], [9, 11], [9, 1]]), M = G.NIVEL[2].mecha; muro(s, 3, 1); s.oc[G.casilla(3, 1)] = 1; mv(s, 0, T, -1, { b: 1 }); ok(s.bo.length === 1, "deja bomba"); mv(s, 0, T + 20, -1, { b: 1 }); ok(s.bo.length === 1, "una a la vez"); mv(s, 0, T + 30, 1); ok(G.donde(s, s.players[0], T + 700).z > 2.5, "sale de encima de su bomba"); mv(s, 0, T + 900, 3); ok(cerca(G.donde(s, s.players[0], T + 2400).z, 2), "ya no puede regresar: es pared"); mv(s, 0, T + 1500, 1); mv(s, 0, T + 2300, 0);
  corre(G, s, T + M + 60); const e = s.ll[0]; ok(e && e.n[0] === 2 && e.n[1] === 2 && e.n[2] === 0 && e.n[3] === 0, "cruz: se detiene en paredes"); ok(s.m[G.casilla(3, 1)] === "." && s.it.length === 1 && s.it[0].k === 1, "rompe el barril y sale lo que traía"); corre(G, s, T + M + 900); ok(s.it.length === 1, "el recién salido no se quema"); ok(G.vivo(s.players[0]), "escondido a la vuelta, vive");
  { const s = G.create(4, 7, T0, { level: 2, gana: 1 }); corre(G, s, T0 + G.INTRO); ok(s.players.every((p) => p.r === 1 && p.b === 1), "Normal empieza con 1 bomba y 1 casilla de alcance"); const a = patio(2, [[1, 1], [9, 11]]), p = a.players[0]; for (let i = 0; i < 9; i++) for (const k of [0, 1]) { a.it.push({ x: 1, z: 1, k, a: T }); corre(G, a, T + 60 * (2 * i + k + 1)); mv(a, 0, T + 60 * (2 * i + k + 1), -1); } ok(p.r === G.TOPE_FUEGO && p.b === G.TOPE_BOMBAS, "los poderes paran en su tope"); }
  const c = patio(2, [[1, 1], [9, 11]]); c.players[0].b = 2; mv(c, 0, T, 0, { b: 1 }); mv(c, 0, T + 620, 0, { b: 1 }); ok(c.bo.length === 2, "dos bombas"); mv(c, 0, T + 800, 1); corre(G, c, T + M + 200); ok(c.bo.length === 0 && c.ll.length === 2, "la primera truena a la segunda");
  const h = patio(2, [[1, 1], [9, 11]]); mv(h, 0, T, -1, { b: 1 }); corre(G, h, T + M + 400); ok(!G.vivo(h.players[0]) && h.players[0].por === 0, "si se queda, cae"); corre(G, h, T + M + 1500); ok(h.phase === "gana" && h.g.by === 1 && h.players[1].n === 1, "gana el que queda");
  const f = patio(2, [[1, 1], [9, 11]], { level: 1 }); mv(f, 0, T, -1, { b: 1 }); corre(G, f, T + 3600); ok(!G.vivo(f.players[0]), "un toque y fuera, también en Fácil");
}
{ // Lo que llega tarde: quien ya se había quitado, vive; quien no, no
  for (const [antes, vive] of [[200, true], [40, false]]) { const s = patio(2, [[1, 1], [9, 11]]), F = T + G.NIVEL[2].mecha; s.bo.push({ id: "x", by: 1, x: 1, z: 1, r: 2, a: T, u: F }); Object.assign(s.players[0], { x: 1, z: 3 }); corre(G, s, F + 15); G.move(s, 0, { q: ++qn, t: F - antes, d: 0 }, F + 15); corre(G, s, F + 900); ok(G.vivo(s.players[0]) === vive, `cuenta con su hora (${antes})`); }
}
{ // Bota, puño y mareo
  const s = patio(2, [[1, 1], [9, 11]]), p = s.players[0]; p.bota = true; s.bo.push({ id: "x", by: 1, x: 3, z: 1, r: 1, a: T, u: T + 9000 }); mv(s, 0, T, 0); corre(G, s, T + 3000); const b = s.bo[0]; ok(b.x === 9 && b.z === 1 && !b.m, `la patea hasta la pared (${b?.x})`);
  const u = patio(2, [[1, 1], [5, 1]]); Object.assign(u.players[0], { puno: true, f: 0 }); u.players[1].x = 4 + 0.2; u.players[1].x = 4; mv(u, 0, T, -1, { g: 1 }); ok(u.bo[0]?.v === 1 && u.bo[0].x === 4, "avienta 3 casillas"); corre(G, u, T + 700); ok(u.players[1].k && !u.bo[0].v, "a quien le cae queda mareado"); ok(!mv(u, 1, T + 800, 0) || cerca(G.donde(u, u.players[1], T + 1200).x, 4), "mareado no camina"); ok(G.donde(u, u.players[1], T + 2200).x > 4.4, "luego sí");
  const w = patio(2, [[9, 5], [1, 11]]); Object.assign(w.players[0], { puno: true, f: 0 }); mv(w, 0, T, -1, { g: 1 }); corre(G, w, T + 2000); ok(w.bo[0].x === 1, `da la vuelta al patio (${w.bo[0].x})`);
}
{ // Fantasma: al revés y contagio
  const s = patio(2, [[5, 1], [9, 11]]), p = s.players[0]; mv(s, 0, T, 0); G.donde(s, p, T); p.c = { k: 3, a: T, u: T + G.MALO }; mv(s, 0, T + 100, 2); ok(p.d === 0, "al revés"); p.c = { k: 2, a: T - 5000, u: T + 5000 }; Object.assign(s.players[1], { x: 9, z: 1, t: T, d: -1 }); corre(G, s, T + 800); ok(!p.c && s.players[1].c?.k === 2, "se lo pega al otro"); corre(G, s, T + 900 + G.MALO + 300); ok(!s.players[1].c && !p.c, "se quita solo");
}
{ // Quien cae suelta sus poderes, regados
  const s = patio(3, [[1, 1], [9, 11], [9, 1]]), M = G.NIVEL[2].mecha, p = s.players[0]; for (const k of [0, 1, 2, 3, 4, 5]) s.it.push({ x: 1, z: 1, k, a: T }); corre(G, s, T + 600); ok(p.tr.length === 5 && !s.it.length, "se acuerda de lo que juntó (el fantasma no)"); p.c = null; Object.assign(p, { b: 1 }); mv(s, 0, T + 600, -1, { b: 1 });
  corre(G, s, T + 600 + M + 400); ok(!G.vivo(p) && s.it.length === 5 && [0, 1, 2, 3, 4].every((k) => s.it.some((q) => q.k === k)), `caen regados (${s.it.length})`); ok(new Set(s.it.map((q) => G.casilla(q.x, q.z))).size === 5 && s.it.every((q) => s.m[G.casilla(q.x, q.z)] === "." && q.o[0] === 1 && q.o[1] === 1), "cada uno en su lugar, en piso libre"); ok(!p.tr.length, "ya no los trae");
  const q = s.it.find((e) => e.k === 1), j = s.players[1]; Object.assign(j, { x: q.x, z: q.z, t: q.a, d: -1, h: null }); const r = j.r; corre(G, s, q.a - 100); ok(j.r === r, "en el aire no se agarran"); corre(G, s, q.a + 200); ok(j.r === r + 1, "otro los puede recoger");
  const f = patio(2, [[1, 1], [9, 11]]); f.players[0].tr = [0, 1]; mv(f, 0, T, -1, { b: 1 }); corre(G, f, T + M + 400); ok(!f.it.length, "si ya ganó alguien, no");
}
{ // Pato y piedras
  const s = patio(3, [[1, 1], [9, 11], [9, 1]]), M = G.NIVEL[2].mecha; mv(s, 0, T, -1, { b: 1 }); corre(G, s, T + M + 400); const p = s.players[0]; ok(p.out !== null && s.phase === "play", "sigue el juego en pato"); const t = p.t + 2500; corre(G, s, t); mv(s, 0, t, 0); const a = G.donde(s, p, t + 1000); ok(a.z === 0 || a.x === 0 || a.x === 10 || a.z === 12, "corre por la barda"); mv(s, 0, t + 1000, -1, { g: 1 }); ok(s.bo.some((b) => b.pato), "avienta desde afuera"); ok(!G.agarra(s, 0, t + 1500), "tiene que esperar"); corre(G, s, t + 1800); const b = s.bo.find((q) => q.pato); ok(b && !b.v && s.m[G.casilla(b.x, b.z)] === ".", "cae adentro");
  const c = patio(2, [[1, 1], [9, 11]]); corre(G, c, T + G.NIVEL[2].sube * 1000 + 100); ok(c.m[G.casilla(1, 1)] === "#", "cae la primera piedra"); corre(G, c, T + G.NIVEL[2].sube * 1000 + 600); ok(c.players[0].piedra, "aplasta"); corre(G, c, T + 200_000); ok(c.over, "siempre se acaba");
  const n = G.NIVEL[2], w = patio(2, [[5, 7], [5, 5]]), cierra = T + n.sube * 1000 + (G.PARA - 1) * n.cae; corre(G, w, cierra + 3000); ok(w.phase === "play" && w.md === G.PARA, "cierran dos anillos y paran"); ok(w.m[G.casilla(3, 3)] !== "#" && w.m[G.casilla(7, 9)] !== "#", "el centro queda abierto"); corre(G, w, cierra + n.centro * 1000 + 200); ok(w.md === G.PARA + 1, "si nadie gana, siguen");
  const d = patio(2, [[5, 5], [5, 7]]); d.players.forEach((q) => (q.k = null)); d.bo.push({ id: "z", by: 0, x: 5, z: 6, r: 3, a: T, u: T + 1000 }); corre(G, d, T + 2100); ok(d.phase === "gana" && d.g.by === -1 && d.g.juntos.length === 2, "caen juntos: empate"); corre(G, d, T + 2100 + G.GANA + 100); ok(d.phase === "listos" && d.heat === 1 && d.players.every(G.vivo), "desempate");
}
{ // Pausa y lo que ve el teléfono
  const s = patio(2, [[1, 1], [9, 11]]); mv(s, 0, T, 0, { b: 1 }); const antes = G.donde(s, s.players[0], T + 800), queda = s.bo[0].u - (T + 800); G.resume(s, T + 60_000, T + 800); const t = T + 60_000 + G.SIGUE; ok(cerca(s.players[0].x, antes.x) && s.players[0].d === -1, "sigue donde iba"); ok(s.bo[0].u - t === queda, "la mecha también espera"); ok(!mv(s, 0, T + 61_000, 0), "en el 3, 2, 1 no se mueve"); ok(mv(s, 0, t, 0), "y luego sí");
  const v = JSON.stringify(G.view(G.create(4, 9, T0, { level: 3 }))); ok(!v.includes('"rng"') && !v.includes('"oc"'), "no enseña qué traen los barriles");
  const a = patio(2, [[1, 1], [9, 11]]); muro(a, 3, 1); mv(a, 0, T, -1, { b: 1 }); mv(a, 0, T + 20, 1); const e = structuredClone(G.view(a)); G.eco(e, T + 3000); corre(G, a, T + 3000); ok(e.m === a.m && e.ll[0]?.a === a.ll[0]?.a && !e.bo.length, "el teléfono truena a la misma hora que la sala"); 
}
/** Una partida entera de bots; cada jugada tarda en llegar. */
function partida(seed, { level = 2, n = 4, gana = 2, g = G, extra } = {}) {
  const az = azarDe(seed * 77 + 1), s = g.create(n, seed, T0, { level, gana }), bots = s.players.map((_, i) => crearBot(i, [0.9, 0.7, 0.55, 0.4][i], az)), q = Array(n).fill(0), cola = []; let t = T0;
  while (!s.over && t < T0 + 1_200_000) { t += 16; corre(g, s, t); const v = g.view(s); bots.forEach((b, i) => { const d = b(v, t); if (d) cola.push([t + 40 + az() * 80, i, { q: ++q[i], t, ...d }]); }); cola.sort((a, b) => a[0] - b[0]); while (cola[0]?.[0] <= t) { const [, i, d] = cola.shift(); g.move(s, i, d, t); } extra?.(s, t); if (!s.chueco) for (const p of s.players) if (G.vivo(p) && (s.chueco = !Number.isInteger(p.x) && !Number.isInteger(p.z))) ok(false, `fuera de su carril ${p.x} ${p.z}`); }
  return { s, secs: (t - T0) / 1000 };
}
for (let k = 1; k <= 12; k++) { const { s, secs } = partida(k, { level: 1 + (k % 4), n: 2 + (k % 3), gana: 1 + (k % 3) }), r = G.places(s); ok(s.over && r?.length === s.players.length && r[0].score >= r.at(-1).score && new Set(r.map((p) => p.seat)).size === r.length, `partida ${k}: ${secs} s`); }
{ const R = conSacrificio(G); let uso = 0; for (let k = 1; k <= 6; k++) { let ya = false; const { s } = partida(k, { g: R, extra(s, t) { if (!ya && s.phase === "play" && s.libre && t > s.libre + 500 && s.players.filter(G.vivo).length > 2) { const i = s.players.findIndex(G.vivo); if (R.move(s, i, { x: 1 }, t)) { ya = true; uso++; } } } }); ok(s.over && R.places(s).length === 4, "con sacrificio también se acaba"); } ok(uso > 0, "alguien se sacrificó"); }
if (process.argv.includes("--sim")) for (const level of [1, 2, 3, 4]) { const r = Array.from({ length: 12 }, (_, k) => partida(k + 50, { level })); console.log("nivel", level, "segundos", (r.reduce((a, b) => a + b.secs, 0) / 12).toFixed(0), "máx", Math.max(...r.map((x) => x.secs)).toFixed(0)); }
console.log(bad ? `${bad} MAL` : "TODO BIEN"); process.exit(bad ? 1 : 0);
