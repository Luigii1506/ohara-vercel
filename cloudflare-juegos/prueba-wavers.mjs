// Carreras completas solo con computadoras, sin sala: que siempre terminen, que la sala acepte lo que manda cada quien y cuántos golpes y objetos hay.
//   node cloudflare-juegos/prueba-wavers.mjs [carreras por pista] [--sim]
import assert from "node:assert/strict";
const D = new URL("../public/juegos/wavers/", import.meta.url).href, R = await import(`${D}wavers-reglas.js`), { crearBots } = await import(`${D}wavers-bot.js`), { PISTAS } = await import(`${D}pistas.js`);
const N = Number(process.argv[2]) || 2, SIM = process.argv.includes("--sim");
function juega(n, op, seed) {
  let t = 1_000_000; const s = R.create(n, seed, t, op), bots = crearBots(s.players.map((_, i) => i)), c = { no: 0, si: 0, obj: {}, golpes: {}, bytes: 0, prim: {} }, copia = JSON.parse(JSON.stringify(R.view(s))); let fin = t + 20 * 60_000;
  while (!s.over && t < fin) { const w = R.wakeAt(s); if (w !== null && w <= t) { R.advance(s, t); Object.assign(copia, JSON.parse(JSON.stringify(R.view(s)))); }
    bots(s, t, (i, d) => { const antes = JSON.stringify(s.players[i].obj), ok = R.move(s, i, d, t); ok ? c.si++ : c.no++; if (!ok && d.p && d.u === undefined) (c.malo ??= []).push([i, d.i, s.players[i].i, s.players[i].m]); if (ok) { const b = JSON.parse(JSON.stringify(s.bit)); assert(b, "todo va en pedacitos"); assert(!("rng" in b)); c.bytes += JSON.stringify(b).length; R.recibe(copia, b); if (b.k === "b" && b.o) for (const o of b.o) c.obj[o.k] = (c.obj[o.k] ?? 0) + 1; if (b.k === "h") { const q = b.u !== undefined ? "tapó" : (b.o ?? "choque"); c.golpes[q] = (c.golpes[q] ?? 0) + 1; } const q = (v) => JSON.stringify({ ...v, h: 0, mala: 0, auto: 0 }); assert.equal(q(copia.players[b.i]), q(s.players[b.i]), `el teléfono y la sala cuentan distinto: ${b.k} ${antes}`); } return ok; }); t += 16; }
  return { s, c, dura: (t - 1_000_000) / 1000 };
}
for (let p = 1; p <= 3; p++) for (let k = 0; k < N; k++) {
  const n = 2 + ((k * 3 + p) % 7), nivel = SIM ? 1 + (k % 4) : 2, { s, c, dura } = juega(n, { level: nivel, pista: p, vueltas: 2 }, 77 + k * 991 + p); assert(s.over, "termina"); const l = R.places(s); assert.equal(l.length, n); assert.deepEqual(l.map((q) => q.place), l.map((_, i) => i + 1)); assert.equal(s.players.length, 8);
  const f = s.players.map((q) => q.fin).filter((q) => q !== null), g = Object.values(c.golpes).reduce((a, b) => a + b, 0); assert(f.length >= 5, "casi todos llegan"); assert(c.no < c.si * 0.02, `la sala rechazó ${c.no} de ${c.si} ${JSON.stringify(c.malo?.slice(0, 4))}`);
  console.log(`${PISTAS[p - 1].id} nivel ${nivel}, ${n} personas: ${dura.toFixed(0)} s · llegan en ${(Math.min(...f) / 1000).toFixed(1)}–${(Math.max(...f) / 1000).toFixed(1)} s · golpes por persona ${(g / 8).toFixed(1)} ${JSON.stringify(c.golpes)} · objetos ${JSON.stringify(c.obj)} · rechazadas ${c.no}/${c.si} · ${(c.bytes / dura / 1000).toFixed(1)} KB/s`);
}
{ const { s, dura } = juega(3, { level: 3, pista: 4, vueltas: 1, espejo: true }, 5); assert(s.over); assert.equal(s.players[0].mejor.length, 3); assert.equal(s.players.reduce((a, p) => a + p.score, 0), 3 * 39); assert(R.registro(s).length === 3); console.log(`copa de 3 al revés: ${dura.toFixed(0)} s`, R.places(s).map((q) => q.score).join("/")); }
{ const { s } = juega(2, { llena: false, objetos: 0 }, 9); assert.equal(s.players.length, 2); assert(s.over); console.log("2 personas, sin computadoras y sin objetos: bien"); }
for (const k of ["rng", "bit", "ult"]) assert(!(k in R.view(R.create(2, 1, 0, {}))), `${k} no sale en view`);
// Trampa: brincarse media pista o correr al doble no vale
{ let t = 1e6; const s = R.create(2, 3, t, { pista: 1 }); while (s.phase !== "play") R.advance(s, (t = s.until)); t = s.sale + 1000; const P = R.pista(s), q = P.M(400); assert(!R.move(s, 0, { q: 1, t, c: s.players[0].c, p: [q.x, q.y, q.z].map((v) => Math.round(v * 100)), a: 0, v: 300, i: 400, o: 0, m: 0 }, t)); assert(!R.move(s, 0, { q: 5, t, b: 3 }, t)); assert(!R.move(s, 0, { q: 6, t, u: 0, d: 1, p: [0, 0, 0], a: 0, i: 0 }, t)); console.log("trampas: no valen"); }
// Pausa: nada se pierde
{ let t = 1e6; const s = R.create(2, 3, t, { pista: 2 }); while (s.phase !== "play") R.advance(s, (t = s.until)); const a = s.sale; R.resume(s, t + 9000, t); assert.equal(s.sale, a + 9000 + R.SIGUE); console.log("pausa: bien"); }
console.log("Todo bien");
