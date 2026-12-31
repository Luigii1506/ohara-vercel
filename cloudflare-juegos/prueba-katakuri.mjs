// Reglas de «La subida de Katakuri», sin sala: node prueba-katakuri.mjs [partidas] [--muestra]
//   --muestra = busca partidas en que la jugada de la entrada sale bien (`SEMILLAS` de katakuri-muestra.js).
import * as R from "../public/juegos/katakuri/katakuri-reglas.js";
import * as M from "../public/juegos/katakuri/katakuri-mapa.js";
import { crearBot } from "../public/juegos/katakuri/katakuri-bot.js";
import { parte, anda, PARTE, MFIN, SEMILLAS } from "../public/juegos/katakuri/katakuri-muestra.js";
import { conSacrificio, volando } from "../public/juegos/motor/sacrificio-reglas.js";
let bad = 0; const ok = (what, good) => { if (!good) bad++; console.log(good ? "✓" : "✗", what); };
const { GRACIA, PASO } = R, K = conSacrificio(R), nuevo = (o = {}, n = 4, seed = 7, G = R) => G.create(n, seed, 1000, o), copia = (x) => JSON.parse(JSON.stringify(x));

// ---------- La jugada de muestra ----------
/** ¿Sale como se cuenta? Los puños: uno pasa y al otro le pegan. El final: uno llega y al otro se lo traga la masa. */
function saleBien(k, semilla, n = 2) {
  const p = parte(k, n, semilla), dura = k ? MFIN - PARTE : PARTE, hs = new Map(); for (let e = 500; e < dura + 500; e += 500) { anda(p, Math.min(e, dura)); for (const h of p.hechos) hs.set(h.key, h); } const [A, B] = p.players;
  if (!k) { const g = [...hs.values()].filter((h) => h.h === "pega"); return A.golpes === 0 && B.golpes === 1 && g[0].t > 700 && g[0].t < 1900 && M.avance(A.x, A.z) > M.TRAMO + 13; }
  return A.fin === "meta" && A.golpes === 0 && A.out < 3000 && B.fin === "masa" && B.out > 1100 && B.out < 2500;
}
if (process.argv.includes("--muestra")) { for (const k of [0, 1]) { const l = [], t0 = Date.now(); for (let q = 1; l.length < 6 && q < 4000 && Date.now() - t0 < 25000; q++) if (saleBien(k, q)) l.push(q); console.log(k ? "final:" : "puños:", l.join(", ") || "ninguna"); } process.exit(0); }

const hasta = (s, f, G = R) => { let n = 0; while (!f(s) && !s.over && n++ < 20000) G.advance(s, G.wakeAt(s)); if (n >= 20000) throw new Error("se quedó dando vueltas"); return s; };
/** Como la sala: despierta a su hora hasta que ya contó todo lo de `t`. */
const al = (s, t, G = R) => { let n = 0; while (!s.over && G.wakeAt(s) <= t) { G.advance(s, G.wakeAt(s)); if (n++ > 20000) throw new Error("se quedó dando vueltas"); } if (s.phase === "play" && !volando(s)) R.cuenta(s, t); return s; };
const empieza = (o, n = 4, seed = 7) => hasta(nuevo(o, n, seed), (q) => q.phase === "play");
/** Parado en el carril `k`, a `u` metros de su principio y `q` metros a un lado. */
const para = (s, i, k, u, q = 0) => { const x = M.xDe(k, u), z = M.zDe(k) + q; return Object.assign(s.players[i], { x, z, y: M.suelo(x, z), vx: 0, vz: 0, vy: 0, aire: 0, d: -1, k: 0, inm: 0, av: M.avance(x, z) }); };
const cima = (s, i) => Object.assign(s.players[i], { x: -M.L + 0.6, z: M.ZF, y: M.CIMA, vx: 0, vz: 0, vy: 0, aire: 0, d: 32, k: 0, inm: 1e14, av: M.TOTAL - 2 });
const manda = (s, i, d, t = s.ya, now = t, G = R) => G.move(s, i, { q: s.players[i].q + 1, t, d: s.players[i].d, ...d }, now), pts = (s) => s.players.map((p) => p.score).join();
let semilla = 5; const azar = () => ((semilla = (semilla * 16807) % 2147483647) % 1e6) / 1e6;

ok("la jugada de muestra sale bien (si no: --muestra y cambiar SEMILLAS)", SEMILLAS.every((q, k) => [2, 5, 8].every((n) => saleBien(k, q, n))));
{ const s = nuevo(); ok("por defecto Normal y 2 rondas; en la entrada nadie se mueve", s.level === 2 && s.rondas === 2 && !manda(s, 0, { d: 3 }, 1200)); hasta(s, (q) => q.phase === "play"); const t = s.at + 500;
  ok("nada raro vale", [null, 3, "x", {}, { q: 1 }, { q: 1, d: 64, t }, { q: 1, d: -2, t }, { q: 1.5, d: 1, t }, { q: 0, d: 1, t }, { q: 1, d: "3", t }, { q: 9e9, d: 1, t }, { q: 1, d: NaN, t }].every((d) => !R.move(s, 0, d, t)) && !R.move(s, 9, { q: 1, d: 1, t }, t)); ok("el mismo aviso dos veces no cuenta", R.move(s, 0, { q: 1, d: 1, t }, t) && !R.move(s, 0, { q: 1, d: 1, t }, t)); }
{ let mal = 0; for (let n = 1; n <= 8; n++) for (let r = 1; r <= 5; r++) { const s = nuevo({ rondas: 5 }, n, n * 9 + r); const l = s.players; if (l.some((p) => p.y !== l[0].y || Math.abs(p.x - l[0].x) > 0.001)) mal++; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (Math.hypot(l[i].x - l[j].x, l[i].z - l[j].z) < 0.55) mal++; } ok("todos salen de la misma raya, sin encimarse", !mal); }
{ let mal = 0, antes = -1; for (let a = 0; a <= M.TOTAL; a += 0.5) { const p = M.punto(a), v = M.avance(p.x, p.z); if (M.suelo(p.x, p.z) < -1 && a > 1 && a < M.TOTAL - 1) { /* un hueco: se brinca */ } if (v < antes - 0.6 || Math.abs(v - a) > 1.5) mal++; antes = v; } ok(`el camino mide ${M.TOTAL} m y lo que llevas siempre crece`, !mal); }

// ---------- Correr y brincar ----------
{ const s = empieza(), t = s.ya, x = para(s, 0, 4, 2).x; s.players[0].inm = 1e14; manda(s, 0, { d: 0 }, t); al(s, t + 700); ok("corre a su velocidad", Math.abs(Math.abs(s.players[0].x - x) - R.VEL * ((s.ya - t) / 1000)) < 0.8); }
{ const s = empieza(), t = s.ya; para(s, 0, 4, 1.5); const y = s.players[0].y; manda(s, 0, { d: -1, g: 1 }, t); let alto = 0; for (let k = t; k < t + 1200; k += 20) { al(s, k); alto = Math.max(alto, s.players[0].y - y); } ok(`el brinco sube ${alto.toFixed(2)} m y cae en el mismo lugar`, alto > 1.2 && alto < 1.8 && !s.players[0].aire && Math.abs(s.players[0].y - y) < 0.01); }

// ---------- La masa ----------
{ const s = empieza({}, 3), t = s.ya; let y = -99, sube = true; for (let e = t; e < t + 90000; e += 200) { const m = R.masa(s, e); if (m < y - 1e-9) sube = false; y = m; } ok("la masa solo sube, y llega hasta la cima a su hora", sube && R.masa(s, s.sale + R.lleno(s) * 1000) >= M.CIMA - 1); }
{ const s = empieza({}, 3); para(s, 0, 0, 3); para(s, 1, 6, 3); para(s, 2, 6, 3); al(s, s.sale + R.lleno(s) * 300); ok("a quien se queda abajo se lo traga y ya no se mueve; los de arriba siguen", s.players[0].fin === "masa" && s.players[0].out !== null && R.vivo(s.players[1]) && !manda(s, 0, { d: 3 }) && !s.corte); }
{ const s = nuevo({}, 4); hasta(s, (q) => q.over); ok(`nadie toca nada: se acaba solo, sin desempate (${Math.round((s.at - 1000) / 1000)} s)`, !s.duelo && s.ronda === 1 && R.places(s).length === 4); }

// ---------- Los puntos ----------
{ const s = empieza({}, 5); s.movio = true; cima(s, 3); al(s, s.ya + 600); ok("el primero en llegar gana 3 y la ronda sigue", pts(s) === "0,0,0,3,0" && !s.corte && s.players[3].fin === "meta"); cima(s, 1); al(s, s.ya + 600); cima(s, 0); al(s, s.ya + 600); ok("3, 2 y 1: al llenarse los lugares se acaba la ronda", pts(s) === "1,2,0,3,0" && s.corte > 0); const r = s.ronda; hasta(s, (q) => q.ronda > r); ok("en la que sigue corren todos otra vez, desde abajo", s.players.every((p) => R.vivo(p) && p.y < 3) && s.wait === s.sale); }
{ const s = empieza({}, 2); s.movio = true; cima(s, 1); al(s, s.ya + 600); ok("con 2 personas solo gana puntos una", pts(s) === "0,3" && s.corte > 0); }
{ const s = empieza({ rondas: 1 }, 4); s.movio = true; para(s, 0, 1, 5); para(s, 1, 3, 5); para(s, 2, 2, 5); para(s, 3, 0, 5); hasta(s, (q) => q.corte); ok("si no llega nadie, cuentan quienes subieron más", pts(s) === "1,3,2,0"); hasta(s, (q) => q.over); ok("y gana la que subió más", R.places(s)[0].seat === 1); }
{ const s = empieza({ rondas: 1 }, 4); s.movio = true; s.players[1].score = 3; s.players[2].score = 0; cima(s, 0); al(s, s.ya + 600); cima(s, 2); al(s, s.ya + 600); cima(s, 3); al(s, s.ya + 600); hasta(s, (q) => q.duelo); ok("empate en primer lugar: corren solo los empatados, desde media torre", s.duelo.join() === "0,1" && R.juega(s, 0) && R.juega(s, 1) && !R.juega(s, 2) && s.players[0].y > 5 && s.players[2].fin === "mira"); al(s, s.sale + 100); s.movio = true; cima(s, 1); al(s, s.ya + 600); hasta(s, (q) => q.over); const l = R.places(s); ok("gana quien llega primero, y el marcador no cambia", l[0].seat === 1 && l[1].seat === 0 && l[0].score === 3 && l[1].score === 3); }

// ---------- Lo que pega ----------
{ let pego = 0, saco = 0; for (let k = 1; k < 8; k++) for (let q = 0; q < 40; q++) { const s = empieza({ level: 3 }, 3, 11 + q); s.sale = s.ya - 20000 - q * 90; for (const i of [0, 1, 2]) para(s, i, k, 2 + ((q * 7 + i * 5) % 20), ((q % 5) - 2) * 0.5); const h0 = s.players.map((p) => p.golpes); const m = R.masa; void m; al(s, s.ya + 2500); s.players.forEach((p, i) => { if (p.golpes > h0[i]) { pego++; if (p.fin === "masa" && p.y > R.masa(s, s.ya) + 1) saco++; } }); } ok(`lo que pega avienta, no saca (${pego} golpes)`, pego > 60 && !saco); }
{ const s = empieza(), p = s.players[0]; let seguidos = 0, antes = 0; s.sale = s.ya - 5000; para(s, 0, 5, 8); for (let t = s.ya; t < s.ya + 1; t++); const fin = s.ya + 25000; let ult = -1e9; while (s.ya < fin && R.vivo(p)) { al(s, s.ya + 20); if (p.golpes > antes) { if (s.ya - ult < R.TUMBA + R.INMUNE - 40) seguidos++; ult = s.ya; antes = p.golpes; } } ok("después de un golpe nada te pega mientras parpadeas", !seguidos); }
{ const s = empieza(); s.players[0].d = -1; ok("lo de las trampas solo depende de la hora: igual para todos", JSON.stringify(M.ruedas(R.trampas(s).find((o) => o.t === "ruedas"), 12.5)) === JSON.stringify(M.ruedas(R.trampas(copia(s)).find((o) => o.t === "ruedas"), 12.5))); }

// ---------- Pausa, sacrificio y la sala ----------
{ const s = empieza({}, 3), t = s.ya + 4000; para(s, 0, 6, 3); manda(s, 0, { d: 0 }); al(s, t); const e = R.seg(s, s.ya), p = { ...s.players[0] }, m = R.masa(s, s.ya); R.resume(s, s.ya + 60000, s.ya); ok("después de una pausa todo está donde estaba: la gente, la masa y las trampas", Math.abs(R.seg(s, s.ya) - e) < 0.03 && Math.abs(R.masa(s, s.ya) - m) < 0.02 && Math.abs(s.players[0].x - p.x) < 0.3 && s.wait === t + 60000 + R.SIGUE); }
{ const s = hasta(nuevo({ sac: { on: true, sec: 3 }, rondas: 2 }, 4, 7, K), (q) => q.phase === "play", K); for (const i of [0, 1, 2, 3]) para(s, i, 6, 3 + i); al(s, s.ya + 4000, K); s.movio = true; const va = K.move(s, 0, { x: 1 }, s.ya + GRACIA); hasta(s, (q) => !volando(q), K); const fuera = s.players.filter((p) => !p.in).length; hasta(s, (q) => q.ronda === 2, K); ok("los del sacrificio quedan fuera de esa ronda y regresan en la siguiente", va && fuera === 2 && s.players.every((p) => p.in && R.vivo(p))); }
{ const s = empieza(), fotos = []; let d = 0; for (let t = s.at + 20; t < s.at + 20000; t += 20) { while (R.wakeAt(s) <= t) { R.advance(s, t); fotos.push(t); } if (t % 60 === 0) s.players.forEach((_, i) => manda(s, i, { d: d++ % 64 }, t)); } ok("todos corriendo: el estado completo sale a su hora", fotos.length >= Math.floor(19_000 / R.LATIDO) && fotos.every((t, i) => !i || t - fotos[i - 1] <= R.LATIDO + 20)); }
{ let mal = 0; for (let k = 0; k < 6; k++) { const s = empieza({ level: 1 + (k % 4) }, 3, 40 + k); let d = 0; for (const i of [0, 1, 2]) para(s, i, (k + i * 2) % 8, 3); const fin = s.ya + 25000; while (s.ya < fin && !s.corte && s.phase === "play") { s.players.forEach((p, i) => { if (azar() < 0.1) d = Math.floor(azar() * 64); if (R.juega(s, i)) manda(s, i, { d, ...(azar() < 0.1 ? { g: 1 } : {}) }, s.ya); }); al(s, s.ya + 60); for (const p of s.players) if (R.vivo(p) && !p.aire && p.y < M.suelo(p.x, p.z) - 0.35) mal++; } } ok("corriendo a lo loco nadie se mete adentro del piso ni de una pared", !mal); }

// ---------- El teléfono y la sala: cada quien cuenta por su lado, con internet lento, y al final es lo mismo ----------
/** Lo que hace katakuri.js: lo último de la sala + los movimientos que llegaron después + los míos que faltan, contado hasta ahorita. */
function telefono(i) { const t = { base: null, eco: null, mios: [], q: 0, estado(v) { t.base = v; t.eco = null; t.mios = t.mios.filter((m) => m.q > v.players[i]?.q); }, pedacito(m) { if (!t.base || t.base.phase !== "play" || m.q <= t.base.players[m.i].q) return; t.base.players[m.i].q = m.q; R.forma(t.base, m); t.eco = null; if (m.i === i) t.mios = t.mios.filter((q) => q.q > m.q); }, manda(m) { t.mios.push(m); t.eco = null; }, ve(now) { if (!t.eco) { t.eco = copia(t.base); for (const m of t.mios) R.forma(t.eco, { ...m }); } R.cuenta(t.eco, now); return t.eco; } }; return t; }
let lugarMal = 0, lugares = 0; const duran = {};
function partida(seed, { n = 2 + (seed % 7), level = 1 + (seed % 4), rondas = 1 + (seed % 2), pausa = false, sacri = true, lagMax = seed % 5 ? 90 : 320 } = {}) {
  const s = K.create(n, seed * 991, 1000, { level, rondas, sac: { on: sacri, sec: 3 } }), bots = s.players.map((_, i) => crearBot(i, 0.35 + azar() * 0.5, azar)), lag = s.players.map(() => 15 + azar() * lagMax), tel = s.players.map((_, i) => telefono(i)), sube = [], baja = [], mal = []; let now = 1000, sacs = 0, pausas = 0, enPausa = null, fuga = 0, bytes = 0;
  const todos = () => { const v = copia(K.view(s)); if ("rng" in v) fuga++; bytes = Math.max(bytes, JSON.stringify(v).length); tel.forEach((_, i) => baja.push({ i, llega: now + lag[i], v })); }, olvida = () => { sube.length = 0; tel.forEach((t) => { t.mios = []; t.eco = null; }); }; todos();
  while (!s.over && now < 1000 + 900000) {
    now += 20; if (pausa && !enPausa && s.phase === "play" && !volando(s) && azar() < 0.0006) enPausa = now; if (enPausa) { if (now - enPausa > 3000) { K.resume(s, now, enPausa); enPausa = null; pausas++; olvida(); todos(); } continue; }
    let any = false, w, g = 0; while ((w = K.wakeAt(s)) !== null && w <= now) { K.advance(s, now); any = true; if (g++ > 60) { mal.push("vueltas de más"); break; } } if (any) todos(); if (s.over) break;
    for (let k = 0; k < sube.length; k++) if (sube[k].llega <= now) { const [q] = sube.splice(k--, 1); if (K.move(s, q.i, q.d, now)) { const bit = K.ligero(s, q.i, q.d); if (bit) { const c = copia(bit); tel.forEach((_, i) => baja.push({ i, llega: now + lag[i], m: c.m })); } else todos(); } }
    for (let k = 0; k < baja.length; k++) if (baja[k].llega <= now) { const [b] = baja.splice(k--, 1); if (b.v) tel[b.i].estado(copia(b.v)); else tel[b.i].pedacito({ ...b.m }); }
    if (s.players.some((p) => !Number.isFinite(p.x + p.y + p.z))) { mal.push("alguien quedó donde no se puede"); break; }
    if (s.phase !== "play" || volando(s) || now < s.wait || s.corte) continue; if (sacri && !s.sac && azar() < 0.001) for (let i = 0; i < n; i++) if (K.move(s, i, { x: 1 }, now)) { sacs++; todos(); olvida(); break; } if (volando(s)) continue;
    for (let i = 0; i < n; i++) { const t = tel[i]; if (t.base?.phase !== "play" || (t.base.sac && !t.base.sac.fin) || now < t.base.wait) continue; if (now % 60) continue; const e = t.ve(now); if (!pausas && !sacs && now % 420 === 0 && R.vivo(s.players[i])) { lugares++; const x = copia(K.view(s)); R.cuenta(x, now - GRACIA); const y = copia(t.base); for (const m of t.mios) R.forma(y, { ...m }); R.cuenta(y, now - GRACIA); if (Math.hypot(x.players[i].x - y.players[i].x, x.players[i].z - y.players[i].z) > 1) lugarMal++; }
      const d = bots[i](e, now); if (!d) continue; const m = { i, q: (t.q = Math.max(t.q, t.base.players[i].q) + 1), t: now, ...d }; t.manda(m); sube.push({ i, llega: now + lag[i], d: { q: m.q, t: m.t, d: m.d, ...(m.g ? { g: 1 } : {}) } }); }
  }
  const l = K.places(s), marca = K.view(s).players.map((p) => p.score); if (fuga) mal.push("se vio lo que venía");
  if (!s.over || !l) mal.push("no se acabó"); else { if (l.map((r) => r.seat).sort().join() !== s.players.map((_, i) => i).join()) mal.push("falta alguien"); if (l.some((r) => r.score !== marca[r.seat])) mal.push("el marcador dice otra cosa"); if (l.some((r, i) => r.place !== i + 1 || (i && r.score > l[i - 1].score))) mal.push("lugares"); if (l[1] && l[0].score === l[1].score && !s.duelo && s.movio) mal.push("empate en primer lugar"); todos(); for (const b of baja) if (b.v) tel[b.i].estado(copia(b.v)); if (tel.some((t) => t.base.players.map((p) => p.score).join() !== marca.join())) mal.push("un teléfono vio otra cosa"); }
  if (!pausas && !sacs) (duran[`${rondas} · nivel ${level}`] ??= []).push((now - 1000) / 1000); return { mal, sacs, pausas, bytes, duelo: Boolean(s.duelo) };
}
const N = Number(process.argv[2]) || 24, t0 = Date.now(), l = []; for (let k = 0; k < N && Date.now() - t0 < 55000; k++) l.push(partida(k + 1, { pausa: k % 3 === 0, sacri: k % 2 === 0 })); const malas = l.flatMap((r, k) => r.mal.map((m) => `${k + 1}: ${m}`));
ok(`${l.length} partidas de 2 a 8, con internet lento, ${l.reduce((n, r) => n + r.pausas, 0)} pausas, ${l.reduce((n, r) => n + r.sacs, 0)} sacrificios y ${l.filter((r) => r.duelo).length} desempates: todas terminan y todos ven lo mismo`, l.length >= Math.min(N, 4) && !malas.length); if (malas.length) console.log(malas.slice(0, 12).join("\n"));
ok(`tu lugar en tu pantalla es el de la sala (${lugarMal} de ${lugares} veces se movió más de 1 m)`, lugares > 100 && lugarMal / lugares < 0.02); console.log(`estado más grande: ${Math.max(...l.map((r) => r.bytes))} letras; duran, con la entrada: ${Object.entries(duran).sort().map(([k, v]) => `${k} = ${Math.round(v.reduce((a, b) => a + b) / v.length)} s`).join(", ")}`);
console.log(bad ? `\n${bad} MAL` : "\nTodo bien"); process.exit(bad ? 1 : 0);
