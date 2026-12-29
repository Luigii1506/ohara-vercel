// Reglas de «Las manotas de Robin», sin sala: node prueba-manotas.mjs [--sim]
import * as R from "../public/juegos/manotas/manotas-reglas.js";
import { crearBot } from "../public/juegos/manotas/manotas-bot.js";
let bad = 0; const ok = (what, good) => { if (!good) bad++; console.log(good ? "✓" : "✗", what); };
const paso = (s) => { const w = R.wakeAt(s); R.advance(s, w); return w; };
const nuevo = (o = {}, seed = 7) => { const s = R.create(2, seed, 1000, o); while (s.phase !== "juego") paso(s); s.c = [0, 0]; return s; };
/** `i` toca `a` en `t`; llega a la sala `lag` ms después. */
const toca = (s, i, a, t, lag = 40) => { const at = t + lag; while (!s.over && s.phase === "juego" && R.wakeAt(s) <= at) paso(s); s.c[i] = Math.max(s.c[i], s.players[i].n) + 1; return R.move(s, i, { r: s.round, n: s.c[i], a, t }, at); };
const va = (s, t) => { while (!s.over && s.phase === "juego" && R.wakeAt(s) <= t) paso(s); return s; };
const ver = (s, t) => R.cuenta(s.base, s.q, t), N = R.NIVEL[2], T = N.caida + R.VOLTEA;

{ const s = R.create(2, 7, 1000, {}); ok("por defecto a 2 rondas, Normal", s.gana === 2 && s.level === 2); ok("en la entrada no se toca", !R.move(s, 0, { r: 0, n: 1, a: "b", t: 1100 }, 1100)); paso(s); ok("ni en el anuncio", !R.move(s, 0, { r: 1, n: 1, a: "b", t: s.at }, s.at)); }
{ const s = nuevo(), t = s.at + 500; toca(s, 0, "m", t); const b = ver(s, t + T + N.mano + 5); ok("manotazo desde el piso: brinca, cae y le pega al otro", b.p[1].g === 1 && b.p[0].g === 0 && b.p[0].a === 1 && b.mano.r1 === "pega"); ok(`tarda ${T + N.mano} ms`, b.p[1].h === t + T + N.mano); }
{ const s = nuevo(), t = s.at + 500, llega = t + T + N.mano; toca(s, 0, "m", t); toca(s, 1, "b", llega - 300); const b = ver(s, llega + N.vuelta + 5); ok("si el otro la brinca, la mano se regresa", b.p[1].g === 0 && b.p[0].g === 1 && b.p[0].r === 1 && b.mano.r1 === "pasa" && b.mano.r2 === "pega"); }
{ const s = nuevo(), t = s.at + 500, llega = t + T + N.mano; toca(s, 0, "m", t); toca(s, 1, "b", llega - 60); ok("brincar cuando ya la tienes encima no alcanza", ver(s, llega + 5).p[1].g === 1); }
{ const s = nuevo(), t = s.at + 500; toca(s, 0, "b", t); toca(s, 1, "b", t + 60); toca(s, 0, "m", t + 330); const b = ver(s, t + 330 + N.caida + N.mano + 5); ok("brincó de adelantado: se espera y le pega cuando va cayendo", b.p[1].g === 1 && b.p[0].g === 0); }
{ const s = nuevo(), t = s.at + 500; toca(s, 0, "b", t); const b = ver(s, t + N.salto + 200); ok("brincar nomás (engañar) no hace nada", b.mano === null && b.p[0].g === 0 && R.libre(b.p[0], t + N.salto + 200)); }
{ const s = nuevo(), t = s.at + 500; toca(s, 0, "m", t); toca(s, 1, "m", t + 80); const b = ver(s, t + 1500); ok("si los dos se avientan, gana quien aplasta primero", b.p[1].g === 1 && b.p[0].g === 0 && b.n === 1); }
{ const s = nuevo(), t = s.at + 500; toca(s, 0, "m", t); toca(s, 0, "m", t + 100); toca(s, 0, "m", t + 200); const b = ver(s, t + 2500); ok("picarle muchas veces no saca más manos", b.n === 1); }
{ const s = nuevo(), t = s.at + 500; toca(s, 0, "b", t); toca(s, 0, "b", t + N.salto - 20); const b = ver(s, t + N.salto + R.ATERRIZA + 5); ok("un toque tantito antes de caer se guarda", b.p[0].s === t + N.salto + R.ATERRIZA); }
{ // Internet lento
  const s = nuevo(), t = s.at + 500, llega = t + T + N.mano; toca(s, 0, "m", t, 30); toca(s, 1, "b", llega - 120, 300); va(s, llega + 2000); ok("un brinco a tiempo que llega 300 ms tarde sí cuenta", s.base.p[1].g === 0 && s.base.p[0].g === 1);
  const z = nuevo(); toca(z, 0, "m", z.at + 500, 30); const a = ver(z, z.at + 1300), v = JSON.parse(JSON.stringify(R.view(z))), c = R.cuenta(v.base, v.q, z.at + 1300); ok("el teléfono y la sala sacan la misma cuenta", JSON.stringify(a) === JSON.stringify(c));
  const w = nuevo(); R.move(w, 0, { r: 1, n: 1, a: "b", t: w.at - 5000 }, w.at + 900); ok("nadie toca en el pasado", w.q[0].t > w.base.t); ok("ni en el futuro", R.move(w, 1, { r: 1, n: 1, a: "b", t: w.at + 9000 }, w.at + 900) && w.q.at(-1).t <= w.at + 940); ok("un toque repetido no cuenta dos veces", !R.move(w, 1, { r: 1, n: 1, a: "b", t: w.at + 950 }, w.at + 960)); }
{ const s = nuevo(), t = s.at; const b = ver(s, t + R.ABURRE + N.mano + N.vuelta + 5); ok("si nadie hace nada, Robin le pega a los dos", b.p[0].g === 1 && b.p[1].g === 1 && b.mano.de === -1); }
{ const s = nuevo(); let k = 0; while (s.phase === "juego" && k++ < 90) toca(s, 0, "m", Math.max(ver(s, s.base.t + 5000).p[0].l, s.base.t + 1500)); va(s, s.base ? 1e9 : 0); ok("con 5 manotazos se acaba la ronda", s.phase === "punto" && s.vs.won === 0 && s.vs.g[1] === 5 && s.vs.como === "golpes" && s.players[0].w === 1); }
{ const s = nuevo(); toca(s, 0, "m", s.at + 58_500 - 2000); s.base.ocio = s.at + 57_000; let n = 0; while (s.phase === "juego" && n++ < 200) paso(s); ok("a los 60 s pierde quien lleve más golpes", s.vs && ["tiempo", "golpes"].includes(s.vs.como)); }
for (const gana of [1, 2, 3]) { let good = true, max = 0; for (let seed = 1; seed <= 60; seed++) { const s = R.create(2, seed * 31, 0, { gana, level: 1 + (seed % 4) }); let n = 0; while (!s.over && n++ < 3000) paso(s); const p = R.places(s); max = Math.max(max, s.at); if (!s.over || p[0].score !== gana || p[1].score >= gana) good = false; } ok(`a ${gana}: sin que nadie toque, termina con ganador (${Math.round(max / 1000)} s)`, good); }
{ // Dos que brincan perfecto siempre: tampoco dura para siempre
  let good = true; for (const level of [1, 2, 3, 4]) { const s = nuevo({ level, gana: 1 }), M = R.NIVEL[level]; let n = 0, tocado = -1; while (s.phase === "juego" && n++ < 4000) { const b = ver(s, s.base.t), R0 = R.seAburre(b); if (tocado !== R0) { tocado = R0; for (const i of [0, 1]) toca(s, i, "b", R0 + M.mano + (b.par === i ? M.vuelta : 0) - M.salto / 2, 0); } paso(s); } if (!s.vs) good = false; else if (level === 2) console.log("  dos perfectos:", Math.round((s.at - R.INTRO - R.RONDA) / 1000), "s,", s.vs.como); } ok("ni brincando siempre perfecto dura para siempre", good); }
{ const s = nuevo(); toca(s, 0, "m", s.at + 500); va(s, s.at + 2500); const pa = s.at + 3000, g = s.base.p.map((p) => p.g).join(); R.resume(s, pa + 60_000, pa); ok("pausa: 3, 2, 1 y siguen con sus golpes", s.phase === "ronda" && s.sigue.g.join() === g); paso(s); ok("y con el tiempo que quedaba", s.phase === "juego" && s.base.p.map((p) => p.g).join() === g && s.base.lim - s.at === 57_000); }
{ const s = nuevo(); toca(s, 0, "m", s.at + 500); ok("se puede guardar y leer", JSON.stringify(JSON.parse(JSON.stringify(s))) === JSON.stringify(s)); ok("la vista es chiquita", JSON.stringify(R.view(s)).length < 1100); }

/** Una partida de dos de mentiras; ven lo del otro `lag` ms tarde. */
export function partida(level, A, B, seed = 1, gana = 1) {
  let q = (seed * 7919 + 13) >>> 0; const rnd = () => ((q = (q * 16807 + 11) % 2147483647) / 2147483647), s = nuevo({ level, gana }, seed); const bots = [A, B].map((o) => crearBot({ level, rnd, ...o })); let ms = 0, manos = 0;
  while (!s.over) { if (s.phase !== "juego") { paso(s); s.c = [0, 0]; continue; } const t0 = s.at; for (let t = t0; s.phase === "juego"; t += 10) { va(s, t); if (s.phase !== "juego") break; const b = ver(s, t); if (b.fin) continue; bots.forEach((x, i) => { const a = x.piensa(b, i, t); if (a) toca(s, i, a, t, 0); }); } ms += s.base.fin.t - t0; manos += s.base.n; }
  return { won: R.places(s)[0].seat, ms, manos, a: s.players.map((p) => p.a), r: s.players.map((p) => p.r) };
}
if (process.argv.includes("--sim")) {
  const junta = (level, A, B, n = 160) => { let w = 0, ms = 0, m = 0, a = 0, r = 0; for (let i = 0; i < n; i++) { const x = partida(level, A, B, i + 1); w += x.won === 0; ms += x.ms; m += x.manos; a += x.a[0] + x.a[1]; r += x.r[0] + x.r[1]; } return `${Math.round((w / n) * 100)}% gana A · ${Math.round(ms / n / 1000)} s por ronda · una mano cada ${(ms / m / 1000).toFixed(1)} s · le atinan ${Math.round((a / m) * 100)}%, se regresa ${Math.round((r / m) * 100)}%`; };
  const igual = {}, quieto = { ataca: 1e9, muerde: 0 }, fiera = { ataca: 700 };
  for (const level of [1, 2, 3, 4]) { console.log(`nivel ${level}`); for (const [que, A, B] of [["iguales", igual, igual], ["quien solo espera vs normal", quieto, igual], ["quien ataca mucho vs normal", fiera, igual], ["quien no cae en engaños vs normal", { muerde: 0 }, igual], ["rápido (−60 ms) vs normal", { ve: crearBot({ level }).c.ve - 60 }, igual]]) console.log(`  ${que}: ${junta(level, A, B)}`); }
}
console.log(bad ? `${bad} mal` : "TODO BIEN"); process.exit(bad ? 1 : 0);
