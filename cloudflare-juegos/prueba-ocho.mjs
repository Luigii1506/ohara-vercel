// Las reglas de «El ocho loco de Law», sin sala: node prueba-ocho.mjs [partidas] [--sim]
//   Revisa que nunca se pierda ni se invente una carta, que nadie vea la mano de otro, que siempre gane una sola persona, pausas en cualquier momento y cada regla por separado.
import * as R from "../public/juegos/ocho/ocho-reglas.js";
import { crearBots } from "../public/juegos/ocho/ocho-bot.js";
const veces = Number(process.argv[2]) || 60, SIM = process.argv.includes("--sim"); let mal = 0; const ok = (x, t) => { if (!x) { mal++; console.log("MAL:", t); } };
const TODO = [...R.BARAJA].sort((a, b) => a - b).join();
function revisa(s, t) {
  if (s.phase === "play" || s.phase === "fin") { const l = [...s.mazo, ...s.pila, ...s.players.flatMap((p) => p.m)].sort((a, b) => a - b).join(); ok(l === TODO, `las cartas no cuadran (${s.paso})`); }
  const v = R.view(s), txt = JSON.stringify(R.para(v, -1)); ok(!txt.includes('"sec"') && !txt.includes('"todas"'), "quien mira recibió cartas"); ok(typeof v.mazo === "number", "salió el mazo"); const yo = R.para(v, 0); ok(!yo.sec && !yo.todas && yo.mias.join() === s.players[0].m.join(), "mi vista"); if (s.saco !== null) ok(R.para(v, s.turno).saco === s.saco && R.para(v, (s.turno + 1) % s.players.length).saco === null, "se vio la que tomó");
  if (s.phase === "play") ok(v.players.every((p) => p.c === null), "se vio una mano"); void t;
}
/** Una partida entera entre computadoras, con el reloj acelerado. */
function partida(n, o, { pausas = false, quietos = [], paso = 40 } = {}) {
  let t = 1000; const s = R.create(n, 1, t, o); let bots = crearBots(s.players.map((_, i) => i).filter((i) => !quietos.includes(i))), guardia = 0, prox = 9000;
  while (!s.over && guardia++ < 2e6) {
    t += paso; let w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); revisa(s, t); } if (s.over) break; bots(s, t, (i, d) => { const si = R.move(s, i, d, t); if (si) revisa(s, t); return si; });
    if (pausas && t > prox) { prox = t + 7000 + Math.random() * 9000; const antes = t; t += 5000; const copia = JSON.parse(JSON.stringify(s)); R.resume(copia, t, antes); Object.assign(s, copia); ok(s.sig > t, "la pausa se saltó un paso"); bots = crearBots(s.players.map((_, i) => i).filter((i) => !quietos.includes(i))); }
  }
  ok(s.over, "no se acabó"); const l = R.places(s); ok(l && l.length === n && new Set(l.map((p) => p.seat)).size === n && l[0].seat === s.gana, "lugares"); ok(l.slice(1).every((p, k) => k === 0 || p.score <= l[k].score), "orden"); return { s, t: t - 1000 - R.INTRO, l };
}
// ---------- Cada regla por separado ----------
const r = (v) => v, a = (v) => 16 + v, v = (x) => 32 + x, y = (x) => 48 + x;
/** Una mesa con esas manos y esa carta arriba; empieza el lugar 0. */
function mesa(manos, top, mazo = [], o = {}) { const s = R.create(manos.length, 1, 0, o); R.advance(s, s.sig); R.advance(s, s.sig); s.players.forEach((p, i) => (p.m = [...manos[i]])); s.pila = [top]; s.color = R.col(top); s.mazo = [...mazo, ...R.BARAJA.slice(0, 30)]; s.turno = 0; s.luego = 0; s.dir = 1; R.advance(s, s.sig); s.t = s.desde + 100; return s; }
const tira = (s, i, d) => { const t = Math.max(s.desde + 50, 0); return R.move(s, i, { k: s.tn, ...d }, t); }, corre = (s) => R.advance(s, s.sig);
{ const s = mesa([[r(3), a(5), v(9)], [a(1), a(2)], [a(1), a(2)]], r(5)); ok(!tira(s, 1, { j: "c", c: a(1) }), "jugó sin turno"); ok(!tira(s, 0, { j: "c", c: v(9) }), "echó una que no queda"); ok(tira(s, 0, { j: "c", c: a(5) }), "mismo número"); ok(s.color === 1, "el color cambia"); corre(s); ok(s.turno === 1, "sigue el otro"); }
{ const s = mesa([[r(R.SALTO), a(5), 1], [a(1), a(2)], [a(1), a(2)]], r(5)); tira(s, 0, { j: "c", c: r(R.SALTO) }); corre(s); ok(s.turno === 2, "te salto"); }
{ const s = mesa([[r(R.REVERSA), a(5), 1], [a(1), a(2)], [a(1), a(2)]], r(5)); tira(s, 0, { j: "c", c: r(R.REVERSA) }); corre(s); ok(s.turno === 2 && s.dir === -1, "reversa"); }
{ const s = mesa([[r(R.REVERSA), a(5), 1], [a(1), a(2)]], r(5)); tira(s, 0, { j: "c", c: r(R.REVERSA) }); corre(s); ok(s.turno === 0, "reversa de dos = vuelves a tirar"); }
{ const s = mesa([[r(R.MAS2), a(5), 1], [a(1), a(2)], [a(1), a(2)]], r(5)); tira(s, 0, { j: "c", c: r(R.MAS2) }); corre(s); ok(s.paso === "come" && s.players[1].m.length === 4, "+2 sin con qué contestar"); corre(s); ok(s.turno === 2 && s.players[0].dio === 2, "pierde su turno"); }
{ const s = mesa([[r(R.MAS2), a(5), 1], [a(R.MAS2), a(2), a(2)], [R.LOCO4, a(2), a(3)], [v(R.MAS2), a(2)]], r(5)); tira(s, 0, { j: "c", c: r(R.MAS2) }); corre(s); ok(s.paso === "turno" && s.turno === 1, "puede contestar"); ok(!tira(s, 1, { j: "c", c: a(2) }), "con castigo solo otro castigo"); tira(s, 1, { j: "c", c: a(R.MAS2) }); corre(s); ok(!tira(s, 2, { j: "c", c: R.LOCO4 }), "el loco pide color"); tira(s, 2, { j: "c", c: R.LOCO4, o: 2 }); corre(s); ok(s.players[3].m.length === 10 && s.paso === "come", "se comió 8"); ok(s.players[2].dio === 8, "a cuenta de quien lo remató"); }
{ const s = mesa([[r(R.MAS2), a(5), 1], [a(R.MAS2), a(2)], [1, 2]], r(5), [], { acumula: 0 }); tira(s, 0, { j: "c", c: r(R.MAS2) }); corre(s); ok(s.players[1].m.length === 4, "sin acumular se come aunque traiga"); }
{ const s = mesa([[a(5), a(6), a(7)], [a(1), a(2)]], r(3), [r(7), v(1)]); ok(tira(s, 0, { j: "t" }) && s.saco === r(7), "la que tomó sí queda"); ok(!tira(s, 0, { j: "t" }), "no toma dos"); ok(!tira(s, 0, { j: "c", c: a(5) }), "solo esa"); tira(s, 0, { j: "p" }); corre(s); ok(s.turno === 1, "se la quedó"); }
{ const s = mesa([[a(5), a(6), a(7)], [a(1), a(2)]], r(3), [v(1)]); tira(s, 0, { j: "t" }); ok(s.paso === "come", "no queda: pasa solo"); }
{ const s = mesa([[r(1), r(2)], [a(1), a(2)], [a(1), a(2)]], r(3)); tira(s, 0, { j: "c", c: r(1) }); const t = s.desde; ok(s.players[0].debe === t, "se le pasó gritar"); ok(!R.move(s, 1, { z: 0 }, t + 300), "le dan su ventaja"); ok(R.move(s, 1, { z: 0 }, t + R.VENTAJA + 10) && s.players[0].m.length === 3, "lo cacharon"); ok(!R.move(s, 2, { z: 0 }, t + R.VENTAJA + 30), "solo una vez"); }
{ const s = mesa([[r(1), r(2)], [a(1), a(2)], [a(1), a(2)]], r(3)); ok(R.move(s, 0, { u: 1 }, s.desde + 20), "grita antes"); tira(s, 0, { j: "c", c: r(1) }); ok(s.players[0].debe === null && !R.move(s, 1, { z: 0 }, s.desde + 2000), "ya gritó"); }
{ const s = mesa([[r(1), r(2)], [a(1), a(2)], [a(1), a(2)]], r(3)); tira(s, 0, { j: "c", c: r(1) }); ok(R.move(s, 0, { u: 1 }, s.desde + 900), "grita después"); ok(!R.move(s, 1, { z: 0 }, s.desde + 2000), "se salvó"); }
{ const s = mesa([[r(7), r(2), r(3)], [a(1)], [a(1), a(2)]], r(3), [], { siete: 1 }); ok(!tira(s, 0, { j: "c", c: r(7) }), "pide con quién"); tira(s, 0, { j: "c", c: r(7), q: 1 }); ok(s.players[0].m.join() === `${a(1)}` && s.players[1].m.length === 2 && s.players[0].debe === null, "cambiaron manos"); }
{ const s = mesa([[r(R.MAS2)], [a(1), a(2)], [a(1), a(2)]], r(3)); tira(s, 0, { j: "c", c: r(R.MAS2) }); corre(s); ok(s.phase === "fin" && s.mejor === 0 && s.players[1].m.length === 4, "ganar con +2"); ok(s.players.map((p) => p.pts).join() === "3,0,2" || s.players.map((p) => p.pts).join() === "3,0,1" || s.players[0].pts === 3, "puntos"); }
{ const s = mesa([[a(5)], [a(1), a(2)]], r(3)); s.mazo = []; s.pila = [v(1), v(2), r(3)]; tira(s, 0, { j: "t" }); ok(s.players[0].m.length === 2 && s.pila.length === 1, "se vuelve a barajar"); s.mazo = []; s.pila = [r(3)]; corre(s); ok(tira(s, 1, { j: "t" }) && s.players[1].m.length === 2, "sin mazo no toma"); }
{ const s = R.create(4, 1, 0, { level: 2 }); let n = 0; while (!s.over && n++ < 999) R.advance(s, s.sig); ok(s.over && n < 60, `todos dormidos: se acaba solo (${n})`); }
// ---------- Partidas enteras ----------
for (let k = 0; k < veces; k++) for (let n = 2; n <= 8; n++) partida(n, { level: 1 + (k % 4), rondas: 1 + (k % 3), cartas: R.CARTAS[k % 4], acumula: k % 5 ? 1 : 0, siete: k % 3 === 1 ? 1 : 0 }, { pausas: k % 4 === 2, quietos: k % 6 === 5 ? [1] : [] });
if (SIM) for (const c of [0, 5, 7, 10]) for (const n of [2, 3, 4, 6, 8]) {
  const N = veces, ms = [], gana = Array(n).fill(0); let tomo = 0, top = 0, duelos = 0; for (let k = 0; k < N; k++) { const q = partida(n, { level: 2, rondas: 1, cartas: c }); ms.push(q.t); gana[q.l[0].seat]++; tomo += q.s.players.reduce((x, p) => x + p.tomo, 0); top += q.s.ultima ? 1 : 0; duelos += q.s.duelo ? 1 : 0; }
  ms.sort((x, z) => x - z); console.log(`cartas ${c} · ${n} personas · mitad ${Math.round(ms[N >> 1] / 1000)} s · 9 de 10 en ${Math.round(ms[Math.floor(N * 0.9)] / 1000)} s · más larga ${Math.round(ms.at(-1) / 1000)} s · toman ${Math.round(tomo / N)} · por tiempo ${top} · gana ${gana.map((g) => Math.round((100 * g) / N)).join("/")} %`);
}
console.log(mal ? `${mal} cosas mal` : "Todo bien"); process.exit(mal ? 1 : 0);
