// Prueba de las reglas de «La mirada de Hancock», sin sala: node prueba-hancock.mjs [--sim]
import assert from "node:assert/strict";
import * as R from "../public/juegos/hancock/hancock-reglas.js";

const azar = (seed) => { let r = seed >>> 0; return () => { r = (r + 0x6d2b79f5) >>> 0; let t = r; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const ve = (s) => JSON.parse(JSON.stringify(R.view(s)));
/** Una partida completa. `quien(s, i, rnd)` = hacia dónde voltea cada quien (null = no toca nada). `cada` se llama con cada cambio. */
function juega(count, seed, { level = 2, quien = (s, i, rnd) => Math.floor(rnd() * 4), cada, pausa = 0 } = {}) {
  const rnd = azar(seed ^ 0x9e3779b9); let t = 1e6; const s = R.create(count, seed, t, { level }); let pasos = 0, clave = "";
  while (!s.over) {
    assert(pasos++ < 2000, "nunca termina"); const w = R.wakeAt(s); assert(w >= t, "el despertador va para atrás");
    if (pausa && rnd() < pausa) { const antes = w - t, z = t; t += 5000 + rnd() * 60000; R.resume(s, t, z); assert.equal(R.wakeAt(s) - t, antes, "la pausa se come el tiempo"); continue; }
    if (s.phase === "abre" || s.phase === "tapa") { const id = `${s.phase}${s.turno}${s.tiro}${s.final}`; if (id !== clave) { clave = id; s.players.forEach((p, i) => { const q = quien(s, i, rnd); if (q !== null) { const ok = R.move(s, i, { p: q }, t + 10); if (ok) cada?.(s); } }); } }
    if (s.phase === "tapa") { t = s.until; s.players.forEach((p, i) => { if (quien(s, i, rnd) !== null) R.move(s, i, { f: 1 }, t); }); }
    t = R.wakeAt(s); R.advance(s, t); cada?.(s);
  }
  return { s, dura: t - 1e6, lugares: R.places(s) };
}

for (const n of [2, 3, 4]) for (let k = 0; k < 1500; k++) {
  const level = 1 + (k % 4), { s, lugares } = juega(n, 7919 * k + n, { level, pausa: k % 5 ? 0 : 0.2, cada(s) {
    const v = ve(s), txt = JSON.stringify(v); assert(!("rng" in v), "se escapa el azar"); assert(!txt.includes('"f"'), "se sabe quién ya mandó la última");
    if (s.phase === "tapa") { assert(v.players.every((p) => p.piedra || p.p === null), "se ve hacia dónde voltean tapados"); assert.equal(v.vs, null); }
    if (s.phase === "abre" && s.tiro > 1 && !s.final) assert(s.players.some((p, i) => i !== s.h && !p.piedra), "sigue tirando sin nadie de pie");
    assert(s.players.every((p) => p.est <= (n - 1) * R.vueltas(n))); if (s.h >= 0) assert(!s.players[s.h].piedra, "Hancock de piedra");
  } });
  assert.deepEqual(lugares.map((p) => p.place), Array.from({ length: n }, (_, i) => i + 1)); assert.equal(new Set(lugares.map((p) => p.seat)).size, n);
  const [a, b] = lugares.map((p) => s.players[p.seat]); assert(a.est > b.est || (a.est === b.est && (a.usa < b.usa || (a.usa === b.usa && a.des > (b.des ?? 0)))), "ganó quien no iba ganando");
  for (let i = 0; i < n; i++) assert.equal(s.orden.filter((x) => x === i).length, R.vueltas(n), "no todos fueron Hancock");
}
// Nadie toca nada: también termina, y rápido
for (const n of [2, 3, 4]) { const { s, dura } = juega(n, 5 + n, { quien: () => null }); assert(s.over && dura < 200000, `se queda colgada (${dura})`); }
// Uno se fue: los demás siguen
{ const { s, lugares } = juega(4, 77, { quien: (s, i, rnd) => (i === 2 ? null : Math.floor(rnd() * 4)) }); assert(s.over); assert.equal(s.players[2].est, 0); assert(lugares[0].seat !== 2); }
// Lo que no viene al caso no hace nada
{ const s = R.create(4, 3, 0, {}); assert.equal(R.move(s, 0, { p: 1 }, 10), false); R.advance(s, s.until); R.advance(s, s.until); assert.equal(s.phase, "abre"); for (const x of [null, 3, {}, { p: 4 }, { p: -1 }, { p: "1" }, { f: 1 }]) assert.equal(R.move(s, 0, x, s.at + 5), false); assert.equal(R.move(s, 9, { p: 1 }, s.at), false);
  assert.equal(R.move(s, 0, { p: 1 }, s.at + 5), true); assert.equal(R.move(s, 0, { p: 1 }, s.at + 6), false); assert.equal(ve(s).players[0].p, 1); R.advance(s, s.until); assert.equal(R.move(s, 0, { f: 1 }, s.at + 5), false, "la última antes de tiempo");
  assert.equal(R.move(s, 0, { p: 2, f: 1 }, s.until), true); assert.equal(R.move(s, 0, { p: 3 }, s.until + 1), false, "cambia después de la última"); assert.equal(R.wakeAt(s), s.until + R.ESPERA); }

console.log("ok: 4,500 partidas de 2, 3 y 4 personas en los 4 niveles");
if (process.argv.includes("--sim")) for (const n of [4, 3, 2]) for (const level of [1, 2, 3, 4]) {
  const N = 6000; let d = 0, e = 0, all = 0, des = 0, tur = 0, g = 0, lo = 1e9, hi = 0; for (let k = 0; k < N; k++) { const { s, dura } = juega(n, k * 31 + level, { level }); d += dura; lo = Math.min(lo, dura); hi = Math.max(hi, dura); des += s.final ? 1 : 0; for (const p of s.players) { e += p.est; g += p.usa; } tur += s.total; if (s.players.some((p) => p.est === (n - 1) * R.vueltas(n))) all++; }
  console.log(`${n} personas · nivel ${level}: ${(d / N / 1000).toFixed(0)} s con entrada (${(lo / 1000).toFixed(0)}–${(hi / 1000).toFixed(0)}) · ${(e / tur).toFixed(2)} estatuas y ${(g / tur).toFixed(1)} miradas por turno · desempate ${((des / N) * 100).toFixed(0)} % · alguien hizo todas ${((all / N) * 100).toFixed(0)} %`);
}
