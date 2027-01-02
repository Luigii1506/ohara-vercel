// Prueba de las reglas de «Los recuerdos de Pudding», sin sala: node prueba-memorama.mjs [partidas] [--sim]
import assert from "node:assert/strict";
import * as R from "../public/juegos/memorama/memorama-reglas.js";
import { crearBots } from "../public/juegos/memorama/memorama-bot.js";
const N = Number(process.argv[2]) || 12, copia = (x) => JSON.parse(JSON.stringify(x));
/** Una partida con computadoras. `quien(i)` = ¿esta persona sí juega? · `cada(s, antes)` = revisar en cada paso. */
function partida(n, seed, op, { quien = () => true, pausa = 0, cada, PASO = 32 } = {}) {
  let t = 1_700_000_000_000; const t0 = t, s = R.create(n, seed, t, op), bots = crearBots(s.players.map((_, i) => i).filter(quien)); let cambios = 0, visto = "", q = 0;
  while (!s.over) {
    assert(t - t0 < 30 * 60_000, `nunca termina (${s.phase})`); t += PASO; let w, k = 0; while ((w = R.wakeAt(s)) !== null && w <= t) { assert(k++ < 50, `se traba en ${s.phase}`); R.advance(s, t); cada?.(s); } if (s.over) break;
    if (pausa && Math.random() < pausa) { const z = t; t += 3000 + Math.random() * 40000; R.resume(s, t, z); assert(R.wakeAt(s) >= t); }
    if (s.cambio && visto !== `${s.b}.${s.cambio.l}`) { visto = `${s.b}.${s.cambio.l}`; cambios++; } bots(copia({ ...s, cara: 0, arte: 0, vista: 0 }), t, (i, d) => { q++; return R.move(s, i, d, t); }); cada?.(s);
  }
  return { s, dura: (t - t0 - R.INTRO) / 1000, cambios, lugares: R.places(s) };
}
let juegos = 0;
for (let n = 2; n <= 8; n++) for (let k = 0; k < N; k++) {
  const level = 1 + (k % 4), juntos = k % 2 === 1, tableros = [0, 1, 2][k % 3]; juegos++;
  const { s, lugares } = partida(n, 7919 * k + n, { level, juntos, tableros }, { pausa: k % 5 ? 0 : 0.002, cada(s) {
    const v = copia(R.view(s)); for (const x of ["rng", "cara", "arte", "vista", "cola", "orden", "sigue"]) assert(!(x in v), `se escapa ${x}`); if (!s.mesa.length) return;
    const cuenta = new Map(); s.mesa.forEach((q, c) => { const g = cuenta.get(s.cara[c]) ?? []; g.push(q); cuenta.set(s.cara[c], g); }); for (const [, g] of cuenta) { assert.equal(g.length, 2, "un personaje sin su pareja"); assert.equal(g[0], g[1], "media pareja ganada"); }
    for (const o of s.abre) { assert.equal(o.k, s.cara[o.c], "enseña otra carta"); assert(!R.movida(s, o.c), "se mueve una volteada"); } assert.equal(new Set(s.abre.map((o) => o.c)).size, s.abre.length);
    if (!juntos) assert(s.abre.length <= 2); assert(s.abre.filter((o) => !o.x).length <= (juntos ? n : 1));
    if (R.NIVEL[level].dibujos) for (const k of cuenta.keys()) assert.deepEqual(s.cara.flatMap((q, c) => (q === k ? [s.arte[c]] : [])).sort(), [0, 1], "la pareja trae el mismo dibujo");
  } });
  assert.equal(s.b, R.tableros(tableros, juntos) + (s.extra ? 1 : 0)); const suma = s.players.reduce((a, p) => a + p.pts, 0); assert.equal(suma, (R.cartas(n, juntos) / 2) * R.tableros(tableros, juntos) + (s.extra ? 1 : 0), "no cuadran las parejas");
  assert.deepEqual(lugares.map((p) => p.place), Array.from({ length: n }, (_, i) => i + 1)); assert(lugares[0].score > lugares[1].score, "empate en primer lugar"); if (!juntos) assert(s.players.every((p) => p.robo === 0));
}
// Nadie toca nada (o solo una persona): también termina
for (const juntos of [false, true]) { const { s, dura } = partida(5, 9, { juntos }, { quien: () => false }); assert(s.over && dura < 120, `se queda colgada ${dura}`); assert.equal(R.places(s).length, 5); const b = partida(4, 11, { juntos }, { quien: (i) => i === 2 }); assert.equal(b.lugares[0].seat, 2); }
// Clásico, paso por paso
{ const s = R.create(3, 5, 0, { level: 2 }); let t; const va = () => { t = R.wakeAt(s); R.advance(s, t); }; while (s.phase !== "juega") va(); const i = s.turno, j = (i + 1) % 3, a = 0, b = s.cara.findIndex((k, c) => c && k === s.cara[a]), x = s.cara.findIndex((k, c) => c && k !== s.cara[a]), n = s.n; t += 10;
  for (const d of [null, 3, {}, { c: 1 }, { c: -1, n }, { c: 99, n }, { c: "1", n }, { c: 1, n: n + 1 }]) assert.equal(R.move(s, i, d, t), false, JSON.stringify(d)); assert.equal(R.move(s, j, { c: a, n }, t), false, "tocó sin ser su turno");
  assert(R.move(s, i, { c: a, n }, t)); assert.equal(R.move(s, i, { c: a, n }, t), false, "la misma carta dos veces"); assert(R.move(s, i, { c: b, n }, t + 900)); assert.equal(s.players[i].pts, 1); assert.equal(R.move(s, i, { c: x, n }, t + 901), false, "una tercera"); va(); assert.equal(s.turno, i, "atinó y no siguió"); assert.equal(s.n, n + 1);
  const l = s.mesa.flatMap((q, c) => (q < 0 ? [c] : [])), c1 = l[0], c2 = l.find((c) => s.cara[c] !== s.cara[c1]); t += 10; assert.equal(R.move(s, i, { c: a, n: s.n }, t), false, "una que ya no está"); R.move(s, i, { c: c1, n: s.n }, t); R.move(s, i, { c: c2, n: s.n }, t + 500); assert.equal(s.players[i].mal, 1); va(); assert.equal(s.turno, j, "falló y no pasó el turno"); assert.equal(s.abre.length, 0);
  t += 10; R.move(s, j, { c: c1, n: s.n }, t); va(); assert.equal(s.turno, (j + 1) % 3, "se le acabó el tiempo con una abierta"); assert.equal(s.abre.length, 0); }
// Todos a la vez: la pareja es de quien voltea la segunda, y cuenta la hora del toque
{ const s = R.create(3, 6, 0, { level: 1, juntos: true }); let t; const va = () => { t = R.wakeAt(s); R.advance(s, t); }; while (s.phase !== "juega") va(); const a = 0, b = s.cara.findIndex((k, c) => c && k === s.cara[a]); t += 50; assert(R.move(s, 0, { c: a, b: 1, t }, t)); va(); assert.equal(s.abre.length, 1);
  t += 400; const t1 = t; assert(R.move(s, 2, { c: b, b: 1, t: t1 }, t1)); assert(R.move(s, 1, { c: b, b: 1, t: t1 - 40 }, t1 + 20)); va(); assert.equal(s.players[1].pts, 1, "ganó quien tocó después"); assert.equal(s.players[1].robo, 1); assert.equal(s.players[2].pts, 0); assert.equal(s.players[2].mal, 0);
  t += 2000; while (R.wakeAt(s) <= t) R.advance(s, t); const l = s.mesa.flatMap((q, c) => (q < 0 ? [c] : [])), c1 = l[0], c2 = l.find((c) => s.cara[c] !== s.cara[c1]), c3 = l.find((c) => c !== c1 && c !== c2); R.move(s, 0, { c: c1, b: 1, t }, t); R.move(s, 0, { c: c2, b: 1, t }, t); va(); assert.equal(s.players[0].mal, 1); t += 900; R.move(s, 0, { c: c3, b: 1, t }, t); va(); assert(!s.abre.some((o) => o.c === c3), "tocó castigado"); }
console.log(`✓ ${juegos} partidas de 2 a 8, las dos formas y las 4 dificultades`);
if (process.argv.includes("--sim")) for (const juntos of [false, true]) for (const level of [1, 2, 3, 4]) console.log(juntos ? "a la vez" : "clásico ", `nivel ${level}`, [2, 3, 4, 6, 8].map((n) => { const r = Array.from({ length: 8 }, (_, k) => partida(n, k * 31 + n, { level, juntos })); return `${n}: ${Math.round(r.reduce((a, x) => a + x.dura, 0) / 8)}s (${(r.reduce((a, x) => a + x.cambios, 0) / 8).toFixed(1)} cambios)`; }).join(" · "));
