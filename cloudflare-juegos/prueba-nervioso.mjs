// «El Nervioso de Hawkins», solo reglas (sin sala): node prueba-nervioso.mjs [partidas] [--sim]
import * as J from "../public/juegos/nervioso/nervioso-reglas.js";
import { crearBots } from "../public/juegos/nervioso/nervioso-bot.js";
const R = J, N = Number(process.argv[2]) || 60, SIM = process.argv.includes("--sim"); let mal = 0, bien = 0; const ok = (x, que) => { if (x) bien++; else { mal++; if (mal < 15) console.log("  ✗", que); } };
const total = (s) => s.players.reduce((n, p) => n + p.m.length, 0) + s.pila.length + (s.carta && s.paso === "tira" ? 1 : 0);
/** Avanza hasta que `f` diga. */
const hasta = (s, t, f, tope = 400) => { while (tope-- && !f(s)) { const w = R.wakeAt(s); t = Math.max(t, w); R.advance(s, t); } return t; };
/** Una partida recién empezada con las cartas que yo diga. */
function mesa(n, manos, options = {}) { const s = R.create(n, 7, 0, { level: 2, ...options }); let t = hasta(s, 0, (q) => q.phase === "play"); manos.forEach((m, i) => (s.players[i].m = m.map((v, k) => J.carta(v, (k + i) % 4)))); s.turno = 0; return [s, t]; }
const turna = (s, t) => hasta(s, t, (q) => q.carta), sig = (s, t) => { const k = s.carta?.k ?? 0; return hasta(s, t, (q) => q.carta && q.carta.k > k); };
const pega = (s, i, r, extra = {}) => { const at = s.carta.at + r; return R.move(s, i, { k: s.carta.k, r, t: at, ...extra }, at + 60); };

// Con 2 es la original: hasta el Rey, y dos iguales NO cuentan
{ let [s, t] = mesa(2, [[5, 3, 9], [5, 4, 9]]); ok(!s.corta && J.hasta(s) === 13, "con 2, hasta el 13"); ok(J.letra(1) === "A" && J.letra(13) === "K" && J.letra(1, true) === "1", "letras"); t = turna(s, t); t = sig(s, t); ok(J.valor(s.carta.c) === 5 && s.carta.a === 5 && J.coincide(s) === 0, "con 2, dos iguales no se pega"); t = sig(s, t); ok(J.coincide(s) === 1 && s.sig === null, "3 en la cuenta 3: se pega");
  ok(pega(s, 0, 400) && pega(s, 1, 500), "los dos pegan"); t = hasta(s, t, (q) => q.paso === "golpe"); ok(s.res.i === 1 && s.res.n === 3 && s.players[1].m.length === 5, "el último se lleva las 3"); ok(s.turno === 1, "y empieza"); t = hasta(s, t, (q) => q.carta && q.paso === "tira"); ok(s.carta.n === 1 && s.carta.de === 1, "se cuenta otra vez desde 1"); }
// Con 3 o más: del 1 al 10 y dos iguales
{ let [s, t] = mesa(3, [[5, 3], [5, 4], [8, 9]]); ok(s.corta && J.hasta(s) === 10, "con 3, hasta el 10"); t = turna(s, t); t = sig(s, t); ok(J.coincide(s) === 2, "dos iguales: se pega"); pega(s, 2, 380); pega(s, 0, 700); t = hasta(s, t, (q) => q.paso === "golpe"); ok(s.res.i === 1 && s.res.tipo === "ultimo", "quien no pegó es el último"); }
// Gana quien tarda menos, no quien tiene mejor internet
{ let [s, t] = mesa(3, [[1, 3], [5, 4], [8, 9]]); t = turna(s, t); const at = s.carta.at; R.move(s, 0, { k: s.carta.k, r: 600, t: at + 600 }, at + 610); R.move(s, 1, { k: s.carta.k, r: 500, t: at + 500 }, at + 620); ok(s.cierra > at + 1200, "espera al que falta"); R.move(s, 2, { k: s.carta.k, r: 450, t: at + 450 }, at + 1150); t = hasta(s, t, (q) => q.paso === "golpe"); ok(s.res.i === 0 && s.res.orden[0][0] === 2, "manda la reacción, no cuándo llegó"); ok(!R.move(s, 0, { k: s.carta.k, r: 300 }, t + 10), "ya cerrado no cuenta"); }
// Nadie puede decir que reaccionó antes de que pasara
{ let [s, t] = mesa(3, [[1, 3], [5, 4], [8, 9]]); t = turna(s, t); ok(!R.move(s, 0, { k: s.carta.k, r: 200 }, s.carta.at - 100), "no se pega antes de que se voltee"); ok(!R.move(s, 0, { k: s.carta.k, r: 900 }, s.carta.at + 300), "no se puede decir una hora que no ha llegado"); ok(!R.move(s, 0, { k: 99, r: 300 }, s.carta.at + 400) && !R.move(s, 0, null, s.carta.at + 400) && !R.move(s, 0, { k: "1", r: 3 }, s.carta.at + 400), "basura"); ok(pega(s, 0, 300) && !pega(s, 0, 350), "un manotazo por carta"); }
// Equivocarse = te llevas la pila; si son varios, el primero
{ let [s, t] = mesa(3, [[4, 3, 2], [7, 4, 2], [8, 9, 9]]); t = turna(s, t); t = sig(s, t); const at = s.carta.at; R.move(s, 2, { k: s.carta.k, r: 420, t: at + 420 }, at + 440); R.move(s, 1, { k: s.carta.k, r: 400, t: at + 400 }, at + 500); t = hasta(s, t, (q) => q.paso === "golpe"); ok(s.res.tipo === "falla" && s.res.i === 1 && s.res.n === 2, "el primero que se equivocó se lleva la pila"); }
// Pegó tarde a la anterior: la que ya iba cayendo regresa a su dueño
{ let [s, t] = mesa(3, [[4, 3, 2], [7, 4, 2], [8, 9, 9]]); t = turna(s, t); const k = s.carta.k, at = s.carta.at, antes = total(s); t = sig(s, t); ok(R.move(s, 2, { k, r: 800, t: at + 800 }, Math.max(t, at + 820)), "vale contra la anterior"); t = hasta(s, t, (q) => q.paso === "golpe"); ok(s.res.i === 2 && s.res.n === 1 && s.players[1].m.length === 3, "la que no se había volteado regresa"); ok(total(s) === antes, "no se pierde ninguna"); }
// Sin cartas: todavía tiene que salvarse
for (const ultimo of [false, true]) { let [s, t] = mesa(3, [[1], [5, 4], [8, 9]]); t = turna(s, t); pega(s, 1, 400); pega(s, 2, ultimo ? 450 : 900); pega(s, 0, ultimo ? 800 : 500); t = hasta(s, t, (q) => q.paso === "golpe"); ok(s.res.gana === (ultimo ? -1 : 0), ultimo ? "último = no gana" : "sin cartas y se salvó = gana la ronda"); if (!ultimo) { t = hasta(s, t, (q) => q.phase === "fin"); ok(s.players[0].pts === 3 && s.players[1].pts === 2 && s.players[2].pts === 0, "3, 2 y nada"); } }
// Nadie tiene cartas: sigue Hawkins y gana el primero
{ let [s, t] = mesa(2, [[5], [7]]); t = turna(s, t); t = sig(s, t); t = sig(s, t); ok(s.sub && s.carta.de === -1, "sigue Hawkins"); t = hasta(s, t, (q) => J.coincide(q) && q.paso === "tira"); pega(s, 1, 400); pega(s, 0, 500); t = hasta(s, t, (q) => q.paso === "golpe"); ok(s.res.gana === 1, "gana el primero"); }
// Nadie pega: la pila se queda y se sigue
{ let [s, t] = mesa(3, [[1, 3], [5, 4], [8, 9]]); t = turna(s, t); t = hasta(s, t, (q) => q.paso === "golpe"); ok(s.res.tipo === "nadie" && s.pila.length === 1, "nadie pegó"); t = hasta(s, t, (q) => q.carta && q.paso === "tira"); ok(s.pila.length === 1 && s.carta.n === 1, "la pila se queda"); }
// Amagar
{ let [s, t] = mesa(3, [[4, 3, 2], [7, 4, 2], [8, 9, 9]]); t = turna(s, t); ok(!R.move(s, 0, { z: 1 }, s.carta.at + 50), "sin maldad no hay amago"); ok(!("z" in R.view(s)) || R.view(s).z === null, "ni se ve"); }
{ let [s, t] = mesa(3, [[4, 3, 2], [7, 4, 2], [8, 9, 9]], { maldad: true }); t = turna(s, t); const at = s.carta.at; ok(R.move(s, 0, { z: 1 }, at + 50) && !R.move(s, 0, { z: 1 }, at + 900), "uno cada rato"); R.move(s, 1, { k: s.carta.k, r: 400, t: at + 400 }, at + 420); t = hasta(s, t, (q) => q.paso === "golpe"); ok(s.res.i === 1 && s.res.mal === 0 && s.players[0].mal === 1, "cayó en el amago"); }
// Lo secreto no sale
{ let [s, t] = mesa(4, [[4, 3, 2], [7, 4, 2], [8, 9, 9], [1, 1, 1]]); t = turna(s, t); const v = R.view(s), j = JSON.stringify(v); ok(typeof v.players[0].m === "number" && !("sig" in v) && !("rng" in v) && !j.includes('"log"') && !j.includes("turno"), "ni las cartas ni cuándo cae la que sigue"); ok(j.length < 2600, `pesa ${j.length}`); }
// Practicar con una sola persona
{ const s = R.create(1, 3, 0, { level: 2, practica: true }); let t = 0; for (let k = 0; k < 400; k++) { t = R.wakeAt(s); R.advance(s, t); if (s.paso === "tira" && s.carta && J.coincide(s)) pega(s, 0, 400); } ok(!s.over && s.phase === "play" && s.k > 50, "la práctica no se acaba"); }

// Partidas completas, con pausas a media partida
const G = {}; for (const level of [1, 2, 3, 4]) for (const n of [2, 3, 4, 6, 8]) for (const maldad of [false, true]) for (let q = 0; q < N / 10; q++) {
  const s = R.create(n, (level * 7919 + n * 104729 + q * 31 + (maldad ? 5 : 0)) >>> 0, 0, { level, maldad, rondas: 1 + (q % 3) }), bots = crearBots(s.players.map((_, i) => i)); let t = 0, pausas = 0, baraja = 0, manotazos = 0, ronda = 0, desde = 0; const durar = [];
  while (!s.over && t < 1.2e6) { t += 16; let w; while ((w = R.wakeAt(s)) !== null && w <= t) { const antes = s.phase, pas = s.paso; R.advance(s, t); if (s.phase === "play" && antes === "lista") { baraja = total(s); desde = t; } if (s.phase === "fin" && antes === "play") durar.push(t - desde); if (s.paso === "golpe" && pas === "tira" && s.res.tipo !== "nadie" && s.res.tipo !== "falla") manotazos++; if (s.phase === "play" && !s.sub && baraja) ok(total(s) === baraja, `se perdieron cartas: ${total(s)} de ${baraja}`); }
    bots(s, t, (i, d) => R.move(s, i, d, t)); if (!SIM && s.phase === "play" && Math.random() < 0.00015) { const d = 3000; R.resume(s, t + d, t); t += d; pausas++; } ronda = s.ronda; }
  ok(s.over, `no terminó: nivel ${level}, ${n} personas`); const p = R.places(s); ok(p && p.length === n && new Set(p.map((x) => x.seat)).size === n && p[0].seat === s.gana, "lugares"); ok(p && p.every((x, i) => !i || x.score <= p[i - 1].score), "el marcador es el resultado"); const g = (G[`${level}/${n}`] ??= { t: [], r: [], m: 0, gana: {}, ro: 0 }); g.t.push(t); g.r.push(...durar); g.m += manotazos; g.ro += ronda; g.gana[s.gana] = (g.gana[s.gana] ?? 0) + 1;
}
if (SIM) for (const [k, g] of Object.entries(G)) { const o = g.r.sort((a, b) => a - b); console.log(`nivel ${k} personas: ronda ${(o[o.length >> 1] / 1000).toFixed(0)} s (9 de cada 10 < ${(o[Math.floor(o.length * 0.9)] / 1000).toFixed(0)}), un manotazo cada ${(o.reduce((a, b) => a + b, 0) / 1000 / g.m).toFixed(1)} s, gana por lugar ${JSON.stringify(g.gana)}`); }
console.log(mal ? `✗ ${mal} mal, ${bien} bien` : `✓ ${bien} revisiones bien`); process.exit(mal ? 1 : 0);
