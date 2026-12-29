// Prueba de las reglas de «La cara de Mr. 2», sin sala: node prueba-mueca.mjs [--sim]
import assert from "node:assert/strict";
import * as R from "../public/juegos/mueca/mueca-reglas.js";
import { crearBot } from "../public/juegos/mueca/mueca-bot.js";

const azar = (seed) => { let r = seed >>> 0; return () => { r = (r + 0x6d2b79f5) >>> 0; let t = r; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const ve = (s) => JSON.parse(JSON.stringify(R.view(s))), CERO = Array(R.PUNTOS.length * 2).fill(0);
/** Una partida completa. `manos` = qué tan bien juega cada quien (null = no toca nada). */
function juega(count, seed, { level = 2, caras = 3, manos = Array(count).fill(0.6), pausa = 0, cada } = {}) {
  const rnd = azar(seed ^ 0x9e3779b9), bots = manos.map((m) => (m === null ? null : crearBot(m, rnd))); let t = 1e6, pasos = 0; const s = R.create(count, seed, t, { level, caras });
  while (!s.over) {
    assert(pasos++ < 200, "nunca termina"); const w = R.wakeAt(s); assert(w >= t, "el despertador va para atrás");
    if (pausa && rnd() < pausa) { const z = t; t += 5000 + rnd() * 60000; R.resume(s, t, z); assert.equal(R.wakeAt(s) - t, w - z, "la pausa se come el tiempo"); continue; }
    if (s.phase === "jala") {
      for (let h = s.at + 100; h < s.until; h += 2500) { t = h; s.players.forEach((p, i) => { if (bots[i] && p.juega) assert(R.move(s, i, { d: bots[i](h, s.t, s.at, s.until) }, h)); }); cada?.(s); }
      t = s.until; s.players.forEach((p, i) => { if (bots[i] && p.juega) { const d = bots[i](t, s.t, s.at, s.until); assert(R.move(s, i, { d, f: 1 }, t)); assert.equal(R.move(s, i, { d: CERO }, t), false, "cambia después de la última"); } }); assert.equal(R.wakeAt(s), s.until + (s.players.every((p, i) => !p.juega || bots[i]) ? 0 : R.ESPERA));
    }
    t = R.wakeAt(s); R.advance(s, t); cada?.(s);
  }
  return { s, dura: t - 1e6, lugares: R.places(s) };
}

for (const n of [2, 3, 4]) for (let k = 0; k < 700; k++) {
  const level = 1 + (k % 4), caras = 1 + (k % 3), { s, lugares } = juega(n, 7919 * k + n, { level, caras, manos: Array.from({ length: n }, (_, i) => [0.2, 0.5, 0.7, 0.9][(i + k) % 4]), pausa: k % 5 ? 0 : 0.2, cada(s) {
    const v = ve(s); assert(!("rng" in v), "se escapa el azar"); assert(!JSON.stringify(v).includes('"f"')); if (s.phase === "intro" || s.phase === "desempate") assert.equal(v.t, null, "se sabe la mueca antes de tiempo");
    for (const p of s.players) for (let q = 0; q < R.PUNTOS.length; q++) assert(Math.hypot(p.d[q * 2], p.d[q * 2 + 1]) <= R.LARGO + 1.5, "jaló de más");
  } });
  assert.deepEqual(lugares.map((p) => p.place), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(new Set(lugares.map((p) => p.seat)).size, n);
  const [a, b] = lugares.map((p) => s.players[p.seat]); assert(a.pts > b.pts || (a.pts === b.pts && a.des > (b.des ?? -1)), "ganó quien no iba ganando");
  for (const p of s.players) { assert.equal(p.notas.length, caras); assert.equal(p.pts, p.notas.reduce((x, y) => x + y, 0)); assert(p.notas.every((x) => Number.isInteger(x) && x >= 0 && x <= 100)); }
  assert.equal(new Set(s.quienes).size, caras + 1, "se repite el personaje");
}
// Calificar: igualita = 100, sin tocar = 0, al revés = 0, y mientras más cerca más puntos
{ const s = { rng: 5 }; for (let k = 0; k < 3000; k++) { const t = R.mueca(s, 3 + (k % 7)), van = R.PUNTOS.filter((_, i) => t[i * 2] || t[i * 2 + 1]).length; assert.equal(van, 3 + (k % 7)); assert.equal(R.parecido(t, t), 100); assert.equal(R.parecido(t, CERO), 0); assert.equal(R.parecido(t, t.map((x) => -x)), 0); let antes = -1; for (const q of [0, 0.25, 0.5, 0.75, 0.9, 1]) { const x = R.parecido(t, t.map((v) => v * q)); assert(x >= antes); antes = x; } assert.deepEqual(R.limpia(t), t, "la muestra no se puede hacer"); } }
// Nadie toca nada: también termina
for (const n of [2, 3, 4]) { const { s, dura } = juega(n, 5 + n, { manos: Array(n).fill(null) }); assert(s.over && dura < 260000, `se queda colgada (${dura})`); }
// Uno se fue: los demás siguen y no gana
{ const { s, lugares } = juega(4, 77, { manos: [0.6, 0.6, null, 0.6] }); assert.equal(s.players[2].pts, 0); assert.equal(lugares[3].seat, 2); }
// Lo que no viene al caso no hace nada
{ const s = R.create(3, 3, 0, {}); assert.equal(R.move(s, 0, { d: CERO }, 10), false); R.advance(s, s.until); assert.equal(R.move(s, 0, { d: CERO }, s.at + 5), false, "jaló antes de tiempo"); R.advance(s, s.until); assert.equal(s.phase, "jala");
  for (const x of [null, 3, {}, { d: 1 }, { d: [1, 2] }, { d: CERO.map(() => "1") }, { d: CERO.map(() => NaN) }, { f: 1 }]) assert.equal(R.move(s, 0, x, s.at + 5), false); assert.equal(R.move(s, 9, { d: CERO }, s.at), false);
  assert.equal(R.move(s, 0, { d: CERO.map(() => 9999) }, s.at + 5), true); assert(Math.hypot(...s.players[0].d.slice(0, 2)) <= R.LARGO + 1); assert.deepEqual(R.ligero(s, 0, { d: [] }), { m: { i: 0, d: s.players[0].d } }); assert.equal(R.ligero(s, 0, { f: 1 }), null); }
console.log("ok: 2,100 partidas de 2, 3 y 4 personas en los 4 niveles");
if (process.argv.includes("--sim")) for (const level of [1, 2, 3, 4]) {
  const N = 1500, manos = [0.95, 0.8, 0.55, 0.25], suma = [0, 0, 0, 0], gana = [0, 0, 0, 0]; let d = 0, des = 0, hi = 0; for (let k = 0; k < N; k++) { const o = manos.map((_, i) => (i + k) % 4), { s, dura, lugares } = juega(4, k * 31 + level, { level, manos: o.map((i) => manos[i]) }); d += dura; hi = Math.max(hi, dura); des += s.final ? 1 : 0; s.players.forEach((p, i) => (suma[o[i]] += p.pts / 3)); gana[o[lugares[0].seat]]++; }
  console.log(`nivel ${level}: ${(d / N / 1000).toFixed(0)} s con entrada (máx ${(hi / 1000).toFixed(0)}) · nota media ${suma.map((x) => (x / N).toFixed(0)).join(" / ")} · gana ${gana.map((x) => ((x / N) * 100).toFixed(0) + "%").join(" / ")} · desempate ${((des / N) * 100).toFixed(1)} %`);
}
