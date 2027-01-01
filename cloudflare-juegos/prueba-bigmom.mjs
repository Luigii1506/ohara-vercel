// Prueba de las reglas de «El berrinche de Big Mom», sin sala: node prueba-bigmom.mjs [partidas] [--sim]
import assert from "node:assert/strict";
import * as G from "../public/juegos/bigmom/bigmom-reglas.js";
import { conSacrificio, volando } from "../public/juegos/motor/sacrificio-reglas.js";
const R = conSacrificio(G), N = Number(process.argv[2]) || 400;
const azar = (seed) => { let r = seed >>> 0; return () => { r = (r + 0x6d2b79f5) >>> 0; let t = r; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const copia = (x) => JSON.parse(JSON.stringify(x)), ve = (s, i) => R.para(copia(R.view(s)), i);
/** Una partida. `toca(i)` = ¿esta persona sí juega? · `tarda` = ms que se tarda en escoger. */
function juega(count, seed, { level = 2, gana = 0, esconde = true, toca = () => true, tarda = () => 1800, pausa = 0, sacri = 0, cada } = {}) {
  const rnd = azar(seed ^ 0x9e3779b9), uno = (l) => l[Math.floor(rnd() * l.length)]; let t = 1e6, pasos = 0, turnos = 0; const s = R.create(count, seed, t, { level, fiestas: gana, esconde, sac: { on: true, sec: 1 } });
  while (!s.over) {
    assert(pasos++ < 6000, "nunca termina"); const w = R.wakeAt(s); assert(w >= t, `el despertador va para atrás (${s.phase})`);
    if (pausa && rnd() < pausa) { const z = t; t += 4000 + rnd() * 50000; R.resume(s, t, z); assert(R.wakeAt(s) >= t); cada?.(s); continue; }
    if (sacri && s.phase === "play" && !volando(s) && rnd() < sacri) { const v = G.vivos(s), i = uno(v); t = Math.max(t, s.libre ?? 0, s.wait); if (t < s.until && R.move(s, i, { x: 1 }, t)) { cada?.(s); t = R.wakeAt(s); R.advance(s, t); cada?.(s); continue; } }
    if (s.phase === "esconde" && toca(s.hide)) { const l = s.mesa.map((_, i) => i).sort(() => rnd() - 0.5).slice(0, G.cuantos(level, s.mesa.length)); t += 1500; assert(R.move(s, s.hide, { m: s.m, e: l }, t), "no dejó esconder"); }
    else if (s.phase === "play" && !volando(s)) { turnos++; if (toca(s.turno)) { const q = Math.max(t, s.wait) + tarda(); if (q < s.until) { t = q; assert(R.move(s, s.turno, { n: s.n, d: uno(G.quedan(s)) }, t), "no dejó aventar"); } } }
    cada?.(s); t = Math.max(t, R.wakeAt(s)); R.advance(s, t); cada?.(s);
  }
  return { s, dura: t - 1e6, turnos, lugares: R.places(s) };
}
let partidas = 0;
for (let n = 2; n <= 8; n++) for (let k = 0; k < N; k++) {
  const level = 1 + (k % 4), esconde = k % 3 !== 0, gana = [0, 0, 1, 2, 3][k % 5]; partidas++;
  const { s, lugares } = juega(n, 7919 * k + n, { level, esconde, gana, pausa: k % 7 ? 0 : 0.1, sacri: k % 2 ? 0.08 : 0, toca: (i) => k % 11 !== 0 || i !== 0, cada(s) {
    const abierta = ["mal", "libra", "gana", "over"].includes(s.phase);
    for (let i = -1; i < n; i++) { const v = ve(s, i); assert(!("rng" in v) && !("muertes" in v), "se escapa el azar"); if (!abierta && v.malos.length) assert(i === s.hide && esconde, `el lugar ${i} sabe cuál es el malo`); if (!abierta && i >= 0 && i === s.hide && s.malos.length && esconde) assert.deepEqual(v.malos, s.malos); }
    if (["play", "come", "bien"].includes(s.phase)) { assert(s.malos.length === G.cuantos(level, s.mesa.length)); assert(s.hide < 0 || !s.players[s.hide].in, "esconde alguien que sigue jugando"); if (s.hide >= 0) assert(esconde); }
    if (s.phase === "play" && !volando(s)) { assert(s.players[s.turno].in, "le toca a alguien que ya salió"); assert(G.quedan(s).some((d) => !s.malos.includes(d)), "ya no queda ninguno bueno"); }
    if (s.phase === "sirve") { assert.equal(new Set(s.mesa.map((d) => d.k)).size, s.mesa.length, "postre repetido"); assert(s.mesa.length > G.vivos(s).length || s.mesa.length === 9); assert(s.mesa.length >= 3); }
  } });
  assert.deepEqual(lugares.map((p) => p.place), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(new Set(lugares.map((p) => p.seat)).size, n); const w = s.players[lugares[0].seat]; assert.equal(w.gana, G.meta(gana, n)); assert(s.players.filter((p) => p.gana === w.gana).length === 1); assert.equal(s.gano, lugares[0].seat, "ganó quien no quedó al último");
  if (G.meta(gana, n) === 1) assert.deepEqual(lugares.slice(1).map((p) => s.players[p.seat].fue), Array.from({ length: n - 1 }, (_, i) => n - 1 - i), "los lugares no van por quién aguantó más");
}
// Nadie toca nada: también termina
for (let n = 2; n <= 8; n++) { const { s, dura } = juega(n, 50 + n, { toca: () => false }); assert(s.over && dura < 300000, `se queda colgada (${n}: ${dura})`); }
// Lo que no viene al caso no hace nada
{ const s = R.create(4, 3, 0, { level: 2 }); const va = () => { const t = R.wakeAt(s); R.advance(s, t); return t; }; let t; while (s.phase !== "play") t = va(); const i = s.turno, otro = (i + 1) % 4, malo = s.malos[0], bueno = s.mesa.findIndex((_, d) => d !== malo); t += 10;
  for (const x of [null, 3, {}, { d: 1 }, { n: s.n }, { n: s.n, d: 9 }, { n: s.n, d: -1 }, { n: s.n, d: "1" }, { n: s.n + 1, d: 1 }, { n: s.n, h: 77 }, { m: s.m, e: [0] }, { m: s.m, s: 0 }]) assert.equal(R.move(s, i, x, t), false, JSON.stringify(x)); assert.equal(R.move(s, otro, { n: s.n, d: bueno }, t), false, "aventó alguien que no le toca");
  assert(R.move(s, i, { n: s.n, h: 1 }, t)); assert.equal(R.move(s, i, { n: s.n, h: 1 }, t), false); assert(R.move(s, i, { n: s.n, h: null }, t)); assert(R.move(s, i, { n: s.n, d: bueno }, t)); assert.equal(R.move(s, i, { n: s.n, d: malo }, t), false, "aventó dos"); assert.equal(s.phase, "come"); va(); assert.equal(s.phase, "bien"); va(); assert.equal(s.turno, s.cola[(s.cola.indexOf(i) + 1) % 4]);
  t = s.at + 5; const j = s.turno; assert.equal(R.move(s, j, { n: s.n, d: bueno }, t), false, "aventó uno que ya no está"); assert(R.move(s, j, { n: s.n, d: malo }, t)); va(); assert.equal(s.phase, "mal"); assert.equal(s.players[j].in, false); va(); assert.equal(s.phase, "sirve"); assert.equal(s.hide, j); va(); assert.equal(s.phase, "esconde"); t = s.at + 50;
  assert.equal(R.move(s, i, { m: s.m, e: [0] }, t), false); for (const e of [[], [0, 1], [9], ["0"]]) assert.equal(R.move(s, j, { m: s.m, e }, t), false); assert(R.move(s, j, { m: s.m, e: [2] }, t)); assert.deepEqual(s.malos, [2]); assert.equal(R.move(s, j, { m: s.m, e: [1] }, R.wakeAt(s)), true, "antes de abrir todavía puede cambiar"); va(); va(); assert.equal(s.phase, "play");
  t = s.at + 20; assert(R.move(s, j, { m: s.m, s: 1 }, t)); assert.equal(R.move(s, j, { m: s.m, s: 2 }, t + 100), false, "señala demasiado seguido"); assert(R.move(s, j, { m: s.m, s: 2 }, t + 900)); assert.equal(R.move(s, i, { m: s.m, s: 0 }, t + 2000), false); }
console.log(`ok: ${partidas.toLocaleString("es-MX")} partidas de 2 a 8 personas en los 4 niveles`);
if (process.argv.includes("--sim")) {
  for (const level of [1, 2, 3, 4]) for (let n = 2; n <= 8; n++) { let d = 0, tu = 0, hi = 0; const M = 1500, gan = Array(n).fill(0); for (let k = 0; k < M; k++) { const x = juega(n, k * 97 + level, { level, tarda: () => Math.min(G.NIVEL[level].elige * 0.6, 2400) }); d += x.dura; hi = Math.max(hi, x.dura); tu += x.turnos; gan[x.s.cola.indexOf(x.lugares[0].seat)]++; } console.log(`nivel ${level} · ${n} personas: ${((d / M - G.INTRO) / 1000).toFixed(0)} s sin la entrada (máx. ${((hi - G.INTRO) / 1000).toFixed(0)}) · ${(tu / M).toFixed(1)} turnos · gana según su lugar en la fila: ${gan.map((g) => `${((g / M) * 100).toFixed(0)}`).join(" ")} %`); }
}
