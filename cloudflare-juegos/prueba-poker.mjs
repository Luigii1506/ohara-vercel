// Póker en el Gran Tesoro, solo reglas (sin sala): node prueba-poker.mjs [partidas] [--sim]
// Lo más importante: que NUNCA se cree ni se pierda un Berry, que nadie vea las cartas de otra persona y que los botes se repartan como en el reglamento.
import assert from "node:assert/strict";
import * as R from "../public/juegos/poker/poker-reglas.js";
import { crearBots } from "../public/juegos/poker/poker-bot.js";
import { categoria, chances, dice, evalua, mejores } from "../public/juegos/poker/poker-manos.js";

const N = Number(process.argv[2]) || 250, SIM = process.argv.includes("--sim"), c = (x) => "23456789TJQKA".indexOf(x[0]) * 4 + "shdc".indexOf(x[1]), cs = (x) => x.split(" ").map(c), ok = (que) => console.log("✓", que);
const suma = (s) => s.players.reduce((t, p) => t + p.m + p.tot, 0);
/** Un mazo con esas manos (en orden de lugar) y esa mesa. `d` = quién reparte: las cartas empiezan a su izquierda. */
function mazo(manos, mesa, d) {
  const n = manos.length, usa = new Set([...manos.flat(), ...mesa]), resto = Array.from({ length: 52 }, (_, i) => i).filter((x) => !usa.has(x)), out = []; for (let v = 0; v < 2; v++) for (let q = 1; q <= n; q++) out.push(manos[(d + q) % n][v]);
  return [...out, resto.pop(), ...mesa.slice(0, 3), resto.pop(), mesa[3], resto.pop(), mesa[4], ...resto];
}
const nueva = (n, o = {}) => { const s = R.create(n, 1, 0, { level: 2, entrada: 100, dura: 0, ...o }); R.advance(s, s.sig); return s; }, hasta = (s, f) => { for (let i = 0; i < 900 && !f(s); i++) { assert(R.wakeAt(s) !== null, "se acabó antes"); R.advance(s, R.wakeAt(s)); } assert(f(s), "nunca llegó"); return s; }, enTurno = (s) => hasta(s, (x) => x.paso === "turno"), manda = (s, j, n) => { enTurno(s); const i = s.turno; assert(R.move(s, i, { k: s.tn, j, n }, s.ini + 500), `no valió ${j} ${n}`); return i; };

// Manos
assert(evalua(cs("As Ks Qs Js Ts 2h 3d")) > evalua(cs("9s Ks Qs Js Ts 2h 3d"))); assert.equal(dice(evalua(cs("As 2h 3d 4c 5s 9h Kd"))), "Escalera al cinco"); assert(evalua(cs("2s 3h 4d 5c 6s 9h Kd")) > evalua(cs("As 2h 3d 4c 5s 9h Kd")));
assert.equal(evalua(cs("As Kh 9d 9c 5s 5h 2d")), evalua(cs("Ad Kc 9d 9c 5s 5h 3d"))); assert(evalua(cs("2s 2h 2d 2c As Ah Ad")) > evalua(cs("As Ah Ad Kc Ks Kh 2d"))); assert.equal(categoria(evalua(cs("2s 4s 6s 8s Ts Th Td"))), 5); assert.deepEqual(chances([cs("As Ah"), cs("Ks Kh")], cs("2d 3d 9c 9d 4h")), [100, 0]);
for (let k = 0; k < 4000; k++) { const m = Array.from({ length: 52 }, (_, i) => i).sort(() => Math.random() - 0.5).slice(0, k % 2 ? 7 : 6); assert.equal(evalua(mejores(m)), evalua(m)); } ok("qué mano gana, empates y las 5 cartas que se iluminan");

// Mano a mano: reparte quien pone la chica, habla primero antes de la mesa y al final después
{ const s = enTurno(nueva(2)); assert.equal(s.d, s.sb); assert.equal(s.turno, s.sb); manda(s, "c"); assert.equal(enTurno(s).turno, s.bb, "la grande no tuvo su turno"); manda(s, "c"); enTurno(s); assert.equal(s.calle, 1); assert.equal(s.turno, s.bb); const bb = s.bb; manda(s, "f"); assert(R.juega(s.players[bb]), "se retiró gratis"); } ok("mano a mano y el turno de la ciega grande");
// Con tres: habla primero quien va después de la grande
{ const s = enTurno(nueva(3)); assert.deepEqual([s.d, s.sb, s.bb, s.turno], [1, 2, 0, 1]); const antes = s.bb; hasta(s, (x) => x.n === 2); assert.equal(s.bb, (antes + 1) % 3); } ok("las ciegas avanzan una persona cada mano");

// Subir: mínimo lo que subieron antes; una subida incompleta no les devuelve la palabra
{ const s = enTurno(nueva(4)), a = s.turno; assert.deepEqual(R.subir(s, a), [4, 100]); assert(!R.move(s, a, { k: s.tn, j: "r", n: 3 }, s.ini + 1)); assert(!R.move(s, a, { k: s.tn, j: "r", n: 101 }, s.ini + 1)); assert(!R.move(s, a, { k: s.tn, j: "r", n: 10.5 }, s.ini + 1)); assert(!R.move(s, (a + 1) % 4, { k: s.tn, j: "c" }, s.ini + 1), "jugó fuera de turno"); assert(!R.move(s, a, { k: s.tn - 1, j: "c" }, s.ini + 1), "valió un toque viejo");
  manda(s, "r", 10); assert.deepEqual(R.subir(s, enTurno(s).turno), [18, 100]); const b = manda(s, "r", 30); assert.deepEqual(R.subir(s, enTurno(s).turno), [50, 100]); void b;
  const t = enTurno(nueva(3)); t.players[t.sb].m = 14; /* la chica solo alcanza 15 */ const x = manda(t, "r", 12); manda(t, "r", 15); assert.equal(t.tope, 15); manda(t, "c"); enTurno(t); assert.equal(t.turno, x); assert.equal(R.subir(t, x), null, "una subida incompleta le devolvió la palabra"); assert(R.move(t, x, { k: t.tn, j: "c" }, t.ini + 1)); } ok("cuánto se puede subir y las subidas incompletas");

// Tres con todo y botes separados: 20, 50 y 100
{ const s = R.create(3, 1, 0, { entrada: 100, dura: 0, mazos: [mazo([cs("As Ah"), cs("Ks Kh"), cs("Qs Qh")], cs("2d 3d 9c 8d 4h"), 1)] }); s.players[0].m = 20; s.players[1].m = 50; s.players[2].m = 230; R.advance(s, s.sig); assert.equal(suma(s), 300); for (let k = 0; k < 3; k++) { enTurno(s); const i = s.turno, r = R.subir(s, i); manda(s, r ? "r" : "c", r?.[1]); if (s.paso !== "turno") break; }
  hasta(s, (x) => x.paso === "paga"); assert.deepEqual(s.players.map((p) => p.m), [60, 60, 180]); assert.equal(s.botes.length, 2); assert.equal(suma(s), 300); assert(s.players.every((p) => p.ve)); } ok("botes separados: cada quien compite por lo que pudo poner, y lo que sobra regresa");
// Empate: se parte y el que sobra es de la izquierda de quien repartió
{ const s = R.create(3, 1, 0, { entrada: 100, dura: 0, mazos: [mazo([cs("2s 3h"), cs("2h 3s"), cs("7c 8c")], cs("As Kd Qh Jc Ts"), 1)] }); R.advance(s, s.sig); manda(s, "r", 7); manda(s, "r", 14); manda(s, "c"); manda(s, "c"); enTurno(s); while (s.calle < 3 || s.paso === "turno") { enTurno(s); manda(s, "c"); if (s.paso !== "turno") R.advance(s, s.sig); if (s.paso === "muestra") break; } hasta(s, (x) => x.paso === "paga"); assert.deepEqual(s.players.map((p) => p.m), [100, 100, 100]); } ok("empate: se reparte parejo");
{ const s = R.create(3, 1, 0, { entrada: 100, dura: 0, mazos: [mazo([cs("2s 3h"), cs("2h 3s"), cs("7c 8c")], cs("As Kd Qh Jc Ts"), 1)] }); R.advance(s, s.sig); manda(s, "c"); assert.equal(manda(s, "f"), s.sb); while (s.paso !== "paga") { if (s.paso === "turno") manda(s, "c"); else R.advance(s, s.sig); } assert.deepEqual(s.players.map((p) => p.m), [101, 100, 99]); } ok("el Berry que sobra es de la izquierda de quien repartió, y quien se retira pierde lo que puso");

// Secretos: lo que sale de la sala no trae las cartas de nadie más
{ const s = enTurno(nueva(5)), v = R.view(s); for (let i = -1; i < 5; i++) { const m = R.para(v, i), t = JSON.stringify(m); assert(!("sec" in m) && !("mazo" in m) && !t.includes('"mazo')); assert(m.players.every((p) => p.c === null)); assert.deepEqual(m.mias, i < 0 ? [] : s.players[i].c); }
  while (s.paso === "turno") manda(s, "f"), s.paso === "turno" || hasta(s, (x) => x.paso === "paga" || x.paso === "turno"); const w = s.players.findIndex((p) => p.gano); assert.equal(R.para(R.view(s), -1).players[w].c, null, "ganó sin enseñar y se vieron"); assert(!R.move(s, (w + 1) % 5, { m: 1 }, s.desde + 10)); assert(R.move(s, w, { m: 1 }, s.desde + 10)); assert.equal(R.para(R.view(s), -1).players[w].c.length, 2); } ok("nadie ve las cartas de otra persona, ni quien solo mira");
{ const s = enTurno(nueva(5)), m = R.para(R.view(s), R.TODAS); assert.deepEqual(m.todas, s.players.map((p) => p.c)); assert(!("sec" in m) && !("mazo" in m)); for (let i = -1; i < 5; i++) assert(!("todas" in R.para(R.view(s), i)));
  const q = R.create(3, 1, 0, { vistas: 0 }); R.advance(q, q.sig); assert(!("todas" in R.para(R.view(q), R.TODAS)) && !("sec" in R.para(R.view(q), R.TODAS))); } ok("solo OBS ve las de todos, y con «No» tampoco");

// Quien no contesta: tiempo extra una vez, se retira solo y ya no se le espera; al tocar, regresa
{ const s = enTurno(nueva(3)), i = s.turno, T = R.NIVEL[2]; R.advance(s, s.sig); assert.equal(s.turno, i); assert(s.extra); assert(R.move(s, i, { k: s.tn, j: "c" }, s.ini + T.turno + 5000)); assert.equal(s.players[i].bk, T.banco - 5000); const j = enTurno(s).turno; R.advance(s, s.sig); R.advance(s, s.sig); assert(s.players[j].aus && s.players[j].f); assert(R.move(s, j, { v: 1 }, s.desde + 10)); assert(!s.players[j].aus); } ok("el reloj, el tiempo extra y quien se fue");
{ const s = nueva(4); hasta(s, (x) => x.over); assert.equal(suma(s), 400); assert(s.n <= 5); assert.equal(R.places(s).length, 4); } ok("si todos se fueron se acaba y cada quien conserva lo suyo");
// Pausa
{ const s = enTurno(nueva(3)), falta = s.hasta - (s.ini + 4000); R.resume(s, s.ini + 99_000, s.ini + 4000); assert(!R.move(s, s.turno, { k: s.tn, j: "c" }, s.wait - 10)); assert.equal(s.hasta - s.wait, falta); } ok("después de una pausa nadie pierde tiempo");

// Partidas completas entre computadoras, con de todo: se van, regresan, tocan a lo loco
let manos = 0, min = 0, gana = Array(8).fill(0), largo = 0; const t0 = Date.now();
for (let g = 0; g < N; g++) {
  const n = 2 + (g % 7), E = R.ENTRADAS[g % 5] || 100, s = R.create(n, g, 0, { level: 1 + (g % 4), entrada: R.ENTRADAS[g % 5], dura: SIM ? 15 : R.MINUTOS[g % 5] }), lugares = [...Array(n).keys()], bots = crearBots(lugares), loco = g % 3 === 1 && !SIM; let t = 0;
  while (!s.over) {
    t = Math.max(t + 1, Math.min(R.wakeAt(s), t + 700)); while (R.wakeAt(s) !== null && R.wakeAt(s) <= t) { R.advance(s, t); if (s.phase !== "intro" && !s.over) assert.equal(suma(s), E * n, "se perdió o se creó un Berry"); }
    if (s.over) break; for (const p of s.players) assert(p.m >= 0 && Number.isInteger(p.m) && (p.out === null || p.m === 0));
    if (loco && Math.random() < 0.3) { const i = Math.floor(Math.random() * n), d = [{ k: s.tn, j: "r", n: Math.floor(Math.random() * 300) - 50 }, { k: s.tn, j: "x" }, { k: s.tn, j: "c", n: -5 }, { m: 1 }, { v: 1 }, { e: 2 }, null, { k: s.tn, j: "r", n: "9" }, { k: s.tn, j: "r", n: NaN }][Math.floor(Math.random() * 9)]; R.move(s, i, d, t); }
    if (loco && g % 2 && s.turno === 0) continue; bots(s, t, (i, d) => R.move(s, i, d, t)); if (g % 40 === 7 && Math.random() < 0.01) { R.resume(s, t + 5000, t); t += 5000; } largo = Math.max(largo, JSON.stringify(R.para(R.view(s), 0)).length);
    assert(t < 4 * 3600_000, "no se acaba");
  }
  const p = R.places(s); assert.equal(p.reduce((a, q) => a + q.score, 0), E * n); assert.deepEqual([...p].map((q) => q.place), lugares.map((k) => k + 1)); manos += s.n; min += t / 60_000; gana[p[0].seat]++;
}
ok(`${N} partidas completas: siempre suma lo mismo · ${(manos / N).toFixed(0)} manos y ${(min / N).toFixed(1)} min por partida · lo más que pesa un mensaje: ${largo} letras (${Date.now() - t0} ms)`); if (SIM) console.log("quién gana por lugar:", gana.join(" "));
