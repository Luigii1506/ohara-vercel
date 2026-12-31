// Pruebas de «Escondidos en Dressrosa» (sin sala, sin internet): node cloudflare-juegos/prueba-dressrosa.mjs [partidas]
import assert from "node:assert/strict";
const DE = "../public/juegos/dressrosa/", R = await import(`${DE}dressrosa-reglas.js`), M = await import(`${DE}mapa.js`), { TIPOS, LISTA } = await import(`${DE}tipos.js`), { crearBots } = await import(`${DE}dressrosa-bot.js`), { CENTRO, TODO } = await import(`${DE}acomodos.js`);
const N = Number(process.argv[2]) || 3, bien = (t) => console.log("  ✓", t), sinCosas = (s) => ({ ...s, hist: 0 });
// ---- El mapa: a todas las zonas se llega con cualquier acomodo ----
for (const [L, tope] of [[CENTRO, M.CHICO], [TODO, M.GRANDE]]) for (let k = 0; k < L.length; k++) { const l = R.cosasDe(k, tope), grid = M.rejilla(l), red = M.caminos(grid, tope); for (const z of M.ZONAS) { if (z.x0 > tope || z.n < 5 || /puesto|repisa|mesa|barra|mostrador/.test(z.id)) continue; const hay = red.nodos.filter((n) => n.x > z.x0 && n.x < z.x1 && n.z > z.z0 && n.z < z.z1 && Math.abs(n.y - z.y) < 0.3).length; assert(hay > 6, `acomodo ${k}: no se llega a ${z.id} (${hay})`); } for (const [x, z] of M.LUGARES) assert(M.cabe(x, z, 0, M.RADIO, M.ALTO, grid), "el arranque está libre"); }
bien("con los 48 acomodos se llega a todas las zonas");
// ---- A todos les toca buscar ----
for (let n = 2; n <= 8; n++) { const t = R.create(n, n * 91, 0, {}).turnos, c = Array(n).fill(0); for (const r of t) for (const i of r) c[i]++; assert(c.every((k) => k === c[0]) && t.every((r) => r.length && r.length < n), `${n}: ${JSON.stringify(t)}`); } bien("a todos les toca ser Sugar las mismas veces");
// ---- Los secretos ----
{
  const s = R.create(5, 7, 0, { lugares: [0, 1, 2, 3, 4] }); R.advance(s, s.until); assert.equal(s.phase, "esconde"); const sugar = s.players.findIndex((p) => p.rol === "busca"), e = s.players.findIndex((p) => p.rol === "esconde"), p = s.players[e], t = s.at + 100, cerca = R.cosasDe(s.mapa, s.tope).filter((o) => Math.hypot(o.x - p.x, o.z - p.z) < 6); assert(cerca.length, "hay algo que copiar junto al arranque");
  assert(!R.move(s, e, { q: 1, t, k: LISTA.indexOf(LISTA.find((k) => !R.cosasDe(s.mapa, s.tope).some((o) => o.k === k && Math.hypot(o.x - p.x, o.z - p.z) < 8))) }, t), "no se copia lo que no está cerca"); assert(R.move(s, e, { q: 1, t, k: LISTA.indexOf(cerca[0].k) }, t)); assert(!R.move(s, sugar, { q: 1, t, p: [0, 0, 0], g: 0, m: 1, c: s.players[sugar].c }, t), "Sugar no se mueve mientras se esconden");
  for (const quien of [sugar, -1]) { const v = JSON.stringify(R.para(R.view(s), quien)); assert(!v.includes(`"o":${p.o}`) && !v.includes(`[${p.o},`), "a Sugar y a OBS no les llega nada"); const w = JSON.parse(v); assert(w.players.every((q) => q.rol !== "esconde" || q.x === null) && !w.cosas.length); assert(!R.toca(s, { e: 1 }, quien)); }
  R.advance(s, s.until); assert.equal(s.phase, "busca"); for (const quien of [sugar, -1, s.players.findIndex((q, i) => q.rol === "esconde" && i !== e)]) { const w = JSON.parse(JSON.stringify(R.para(R.view(s), quien))); assert(w.players[e].x === null && w.players[e].k === null && w.players[e].o === 0, "nadie sabe quién es"); assert(w.cosas.some((c) => c[0] === p.o)); assert(!("rng" in w) && !("hist" in w)); } assert(R.para(R.view(s), e).players[e].o === p.o);
  const bit = (R.move(s, e, { q: 2, t: s.at + 60, p: [Math.round(p.x * 100) + 5, 0, Math.round(p.z * 100)], g: 3, m: 1, c: p.c }, s.at + 60), R.ligero(s, e, { p: [] })); assert(bit.o === p.o && bit.i === undefined, "el pedacito de un disfrazado no dice de quién es");
  // Atravesar paredes o correr de más no se vale
  const a = [p.x, p.z]; for (const [x, z] of [[-7, -7], [a[0] + 6, a[1]]]) assert(!R.move(s, e, { q: p.q + 1, t: s.at + 120, p: [x * 100, 0, z * 100], g: 0, m: 1, c: p.c }, s.at + 120), "no se brinca de lugar");
  // Tocar: al equivocado, y luego a quien es
  const b = s.players[sugar], o = R.cosasDe(s.mapa, s.tope).find((q) => Math.abs(q.y) < 0.1), antes = s.until; b.x = o.x + 1.2; b.z = o.z; assert(R.move(s, sugar, { q: b.q + 1, x: o.id }, s.at + 200)); assert.equal(s.until, antes, "equivocarse no baja el reloj"); assert(b.cast > s.at && !R.move(s, sugar, { q: b.q + 1, x: p.o }, s.at + 900), "tieso no puede tocar");
  const t2 = b.cast + 10; b.x = p.x + 1; b.z = p.z; b.y = p.y; assert(R.move(s, sugar, { q: b.q + 1, x: p.o }, t2)); assert(p.rol === "ayuda" && p.k === null && b.score === 2 && s.players.filter((q) => q.rol === "esconde").every((q) => q.score === 1)); assert(R.para(R.view(s), sugar).players[e].x !== null);
  // Pausa: todo se recorre
  const falta = s.until - (t2 + 100), z = structuredClone(s); R.resume(z, t2 + 50100, t2 + 100); assert.equal(z.until - (t2 + 50100), falta + R.SIGUE); assert(!R.move(z, sugar, { q: b.q + 1, x: null }, t2 + 50200));
  R.advance(s, s.until); assert.equal(s.phase, "corte"); assert(s.players.filter((q) => q.rol === "esconde").every((q) => q.gano === 4)); assert(R.para(R.view(s), -1).players.every((q) => q.x !== null), "al final de la ronda se enseña todo"); assert(JSON.stringify(sinCosas(s)).length < 6000);
}
bien("secretos, paredes, equivocarse, encontrar, pausa y puntos");
{ const s = R.create(4, 3, 0, { quietos: true }); R.advance(s, s.until); const e = s.players.findIndex((p) => p.rol === "esconde"), p = s.players[e]; p.k = 0; R.advance(s, s.until); assert(!R.move(s, e, { q: 1, t: s.at + 50, p: [Math.round(p.x * 100), 0, Math.round(p.z * 100)], g: 9, m: 0, c: p.c }, s.at + 50) && !R.cambia(s, p)); const u = s.until; R.advance(s, s.at + R.DORMIDA); assert(s.phase === "corte" && u > s.at, "si Sugar no se mueve, se acaba"); bien("«Quietos» y Sugar dormida"); }
// ---- Partidas completas con computadoras ----
for (let n = 2; n <= 8; n += n < 4 ? 1 : 2) for (const level of n === 4 ? [1, 2, 3, 4] : [2]) {
  let hallados = 0, posibles = 0, mal = 0, dura = 0, cpu = 0, peor = 0, rebota = 0, pide = 0, bits = 0, zonas = {};
  for (let g = 0; g < N; g++) {
    let t = 1000; const s = R.create(n, g * 7717 + n * 31 + level, t, { level, quietos: g % 3 === 2 }), paso = crearBots(s.players.map((_, i) => i)); let fase = ""; while (!s.over) {
      const w = R.wakeAt(s); if (w <= t) { R.advance(s, t); if (s.phase === "corte" && fase !== "corte") { posibles += s.players.length - s.turnos[s.ronda].length; hallados += s.players.filter((p) => p.rol === "ayuda").length; for (const p of s.players) if (p.rol === "esconde") { const z = M.zonaDe(p).id; zonas[z] = (zonas[z] ?? 0) + 1; } } fase = s.phase; }
      const a = performance.now(); paso(s, t, (i, d) => { pide++; const c = s.players[i].c, ok = R.move(s, i, d, t); if (s.players[i].c !== c) rebota++; if (ok && R.ligero(s, i, d)) bits++; return ok; }); const ms = performance.now() - a; cpu += ms; peor = Math.max(peor, ms); t += 16; assert(t < 2e6, "la partida se acaba"); for (const p of s.players) assert(Number.isFinite(p.x) && M.cabe(p.x, p.z, p.y + 0.02, 0.15, 0.4), "nadie queda dentro de una pared");
    }
    const l = R.places(s); assert.equal(new Set(l.map((q) => q.place)).size, n); assert(l.every((q, i) => !i || l[i - 1].score >= q.score)); mal += s.players.reduce((k, p) => k + p.mal, 0); dura += t - 1000;
  }
  console.log(`  ${n} personas · ${R.NIVEL[level] && ["", "Fácil", "Normal", "Difícil", "Extremo"][level]}: dura ${(dura / N / 60000).toFixed(1)} min · encuentran ${Math.round((hallados / posibles) * 100)} % · se equivocan ${(mal / N).toFixed(0)} · ${((cpu / dura) * 100).toFixed(1)} % de un procesador (lo peor ${peor.toFixed(0)} ms) · regresos ${rebota} · ${(bits / (dura / 1000) ).toFixed(0)} pedacitos/s`);
}
console.log("Todo bien.");
