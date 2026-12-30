// Las reglas de «La luz de Imu» sin sala: node cloudflare-juegos/prueba-imu.mjs [partidas] [--sim]
import * as R from "../public/juegos/imu/imu-reglas.js";
import { crearBots } from "../public/juegos/imu/imu-bot.js";
let malas = 0; const ok = (nombre, bien, extra = "") => { if (!bien) malas += 1; console.log(`${bien ? "✓" : "✗ FALLÓ"} ${nombre}${extra ? ` · ${extra}` : ""}`); };
const copia = (x) => JSON.parse(JSON.stringify(x)), T0 = 1_000_000;
/** Una partida completa. `cada(s, t)` la revisa en cada momento. `quietos` = lugares que no tocan nada. */
function juega(n, level = 2, seed = Math.floor(Math.random() * 2 ** 31), { cada, lugares, quietos = [], pausa = 0, lag = 0, paso = 16 } = {}) {
  const s = R.create(n, seed, T0, { level, lugares }), bots = crearBots(s.players.map((_, i) => i).filter((i) => !quietos.includes(i))); let t = T0, w, tarde = []; const fin = T0 + 15 * 60_000;
  while (!s.over && t < fin) {
    t += paso; while ((w = R.wakeAt(s)) !== null && w <= t) R.advance(s, t); if (pausa && s.phase === "oscuro" && Math.random() < pausa) { R.resume(s, t + 5000, t); t += 5000; }
    bots(s, t, (i, d) => { if (lag) { tarde.push({ i, d, t: t + lag * (0.5 + Math.random()) }); return true; } return R.move(s, i, d, t); }); tarde = tarde.filter((m) => { if (m.t > t) return true; R.move(s, m.i, { ...m.d, q: s.players[m.i].q + 1 }, t); return false; }); cada?.(s, t);
  }
  return { s, t: (t - T0) / 1000 };
}
if (process.argv.includes("--sim")) {
  const N = Number(process.argv[2]) || 200;
  for (const level of [1, 2, 3, 4]) { console.log(`\nDificultad ${level}`); for (const n of [3, 4, 5, 7, 9]) { let seg = 0, imu = 0, ron = [], rev = 0, vio = 0, total = 0, emp = 0; for (let i = 0; i < N; i++) { const { s, t } = juega(n, level, undefined, { paso: 40 }); seg += t; imu += s.gana === s.jefe; ron.push(s.ronda); rev += s.players.filter((p) => p.rev).length; vio += s.players.filter((p) => R.MODOS_VIO.includes(p.modo)).length; total += s.players.filter((p) => !p.jefe && p.out !== null).length; emp += s.players.reduce((a, p) => a + p.emp, 0); } ron.sort((a, b) => a - b); console.log(`  1 vs ${n - 1}: gana Imu ${Math.round((100 * imu) / N)} % · rondas ${(ron.reduce((a, b) => a + b) / N).toFixed(1)} (90 % ≤ ${ron[Math.floor(N * 0.9)]}, máx ${ron.at(-1)}) · ${Math.round(seg / N)} s · reviven ${(rev / N).toFixed(1)} · los vio afuera ${Math.round((100 * vio) / total)} % · empujones ${(emp / N).toFixed(1)}`); } }
  process.exit(0);
}
const N = Number(process.argv[2]) || 60;

// ---------- Partidas completas ----------
{
  let mal = "", max = 0; const vistas = new Set(); for (let k = 0; k < N; k++) { const n = 3 + (k % 7), level = 1 + (k % 4); const { s, t } = juega(n, level, 1000 + k, { pausa: k % 5 === 0 ? 0.0005 : 0, lag: k % 3 === 0 ? 120 : 0, cada: (s) => {
    vistas.add(s.phase); for (const h of s.sitios) if (R.adentro(s, h.id).length > h.cabe) mal = `caben de más en ${h.id}`; if (s.phase !== "intro" && s.phase !== "over" && s.sitios.reduce((a, h) => a + h.cabe, 0) < R.vivos(s).length && s.phase === "oscuro") mal = "no alcanzan los escondites"; for (const p of s.players) if (!p.jefe && (Math.abs(p.x) > s.a || Math.abs(p.z) > s.b || Number.isNaN(p.x))) mal = `se salió del salón (${p.x}, ${p.z})`;
    for (let i = 0; i < s.sitios.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(s.sitios[i].x - s.sitios[j].x, s.sitios[i].z - s.sitios[j].z) < s.sitios[i].r + s.sitios[j].r + 0.5) mal = "dos escondites encimados"; if (s.players.filter((p) => p.jefe).length !== 1) mal = "no hay un Imu";
  } }); max = Math.max(max, t); if (!s.over) mal = `no terminó (n=${n}, nivel=${level})`; const l = R.places(s); if (!l || l.length !== n || new Set(l.map((p) => p.seat)).size !== n || l.some((p, i) => p.place !== i + 1)) mal = "lugares mal"; if (l && l[0].seat !== s.gana) mal = "el primero no es quien ganó"; if (s.gana !== s.jefe && l[1].seat !== s.jefe) mal = "si gana quien se escondía, Imu queda en segundo"; if (s.gana !== s.jefe && R.vivos(s).length !== 1) mal = "ganó alguien y quedaron más vivos"; }
  ok(`${N} partidas de 3 a 9 personas, con pausas e internet lento`, !mal, mal || `la más larga, ${Math.round(max)} s`); ok("pasa por todas las fases", ["intro", "oscuro", "vio", "apunta", "cae", "luz", "fin"].every((p) => vistas.has(p)), [...vistas].join(", "));
}
// ---------- Quién es Imu ----------
ok("Imu es el color más chico", R.create(4, 1, T0, { lugares: [3, 0, 2, 5] }).jefe === 1 && R.create(4, 1, T0, { lugares: [3, 6, 2, 5] }).jefe === 2 && R.create(4, 1, T0, {}).jefe === 0);
{ let igual = true; juega(5, 2, 77, { lugares: [4, 2, 0, 1, 3], cada: (s) => { if (s.jefe !== 2) igual = false; } }); ok("y lo es toda la partida", igual); }
// ---------- El secreto ----------
{
  let fuga = "", veces = 0, ruidos = 0; const revisa = (s, t) => { if (!["oscuro", "vio", "apunta", "cae"].includes(s.phase)) return; if (veces++ % 7) return; for (const seat of [-1, s.jefe]) { const v = copia(R.para(R.view(s), seat)); ruidos += v.hechos.length; if (v.cola.length) fuga = "la cola"; if (v.rng !== undefined || v.bolsa) fuga = "el azar"; v.players.forEach((p, i) => { const r = s.players[i]; if (r.jefe || (r.out === s.ronda && s.phase !== "oscuro")) return; if (p.x || p.z || p.en !== -1 || p.k || p.w || p.d !== -1 || p.sal || p.sus || p.emp || p.bu) fuga = `lugar ${i} en ${s.phase}: ${JSON.stringify(p)}`; }); for (const h of v.hechos) if (h.i !== undefined || h.j !== undefined || h.x !== undefined || h.id !== undefined) fuga = `un ruido dice de más: ${JSON.stringify(h)}`; }
    const otro = s.players.findIndex((p) => !p.jefe), w = R.para(R.view(s), otro); if (w.players[otro].x !== s.players[otro].x) fuga = "a quien se esconde sí se le enseña"; };
  for (let k = 0; k < 30; k++) juega(3 + (k % 7), 1 + (k % 4), 500 + k, { cada: revisa }); ok("a Imu, a quien mira y a OBS no se les escapa dónde está nadie", !fuga && ruidos > 0, fuga || `${veces} momentos, ${ruidos} ruidos`);
  const s = R.create(4, 5, T0, {}); R.advance(s, s.until); R.move(s, 1, { q: 1, t: s.at + 600, d: 4 }, s.at + 600); const bit = R.ligero(s, 1, { q: 1 }); ok("los pasos de la gente no le llegan a Imu ni a OBS", Boolean(bit?.m) && !R.toca(s, bit, s.jefe) && !R.toca(s, bit, -1) && R.toca(s, bit, 2)); ok("la luz de Imu sí la ven todos", R.toca({ ...s, phase: "apunta" }, { l: [0, 0] }, 2) && R.toca({ ...s, phase: "apunta" }, { l: [0, 0] }, -1));
}
// ---------- Esconderse, empujar, asustar ----------
const arma = (n = 5, seed = 9, level = 2) => { const s = R.create(n, seed, T0, { level }); R.advance(s, s.until); return s; }, ve = (s, i, h, lado = 1) => { const p = s.players[i]; p.x = h.x; p.z = h.z + lado * (h.r + R.CUERPO + 0.3); p.t = s.ya; }, anda = (s, ms) => { const f = s.ya + ms; for (let t = s.ya; t <= f; t += 16) while (R.wakeAt(s) !== null && R.wakeAt(s) <= t) R.advance(s, t); R.cuenta(s, f - 1); }, q = {}; const manda = (s, i, d, g, ms = 0) => R.move(s, i, { q: (q[i] = (s.players[i].q ?? 0) + 1), t: s.ya + 200 + ms, d, ...(g ? { g: 1 } : {}) }, s.ya + 200 + ms);
{
  const s = arma(), h = s.sitios.find((x) => x.cabe === 1); ve(s, 1, h); ok("caminar hacia un escondite te mete", manda(s, 1, 24) && (anda(s, 700), s.players[1].en === h.id), `en ${s.players[1].en}`);
  manda(s, 1, 24); anda(s, 300); ok("seguir empujando la palanca no te saca", s.players[1].en === h.id); manda(s, 1, -1); anda(s, 250); manda(s, 1, 8); anda(s, 300); ok("soltar y volver a caminar sí", s.players[1].en === -1);
  ve(s, 1, h); s.players[1].sal = null; manda(s, 1, 24); anda(s, 600); ve(s, 2, h); manda(s, 2, 24); anda(s, 500); ok("en uno chico no caben dos", s.players[1].en === h.id && s.players[2].en === -1);
  manda(s, 2, 24, true); anda(s, 300); ok("con el botón lo sacas y te quedas su lugar", s.players[2].en === h.id && s.players[1].en === -1 && s.players[1].k !== null, `${s.players[1].en} / ${s.players[2].en}`); manda(s, 2, -1); manda(s, 1, 0, true, 60); anda(s, 400); ok("mareado no puede empujar", s.players[2].en === h.id);
}
{
  const s = arma(6, 21), h = s.sitios.find((x) => x.cabe === 3); for (const i of [1, 2, 3]) { ve(s, i, h, i % 2 ? 1 : -1); manda(s, i, i % 2 ? 24 : 8); anda(s, 420); } ok("en uno grande caben tres", R.adentro(s, h.id).length === 3, `${R.adentro(s, h.id)}`); for (const i of [1, 2, 3]) s.players[i].inm = 0; manda(s, 1, -1, true); anda(s, 260); ok("y adentro también se pueden sacar", R.adentro(s, h.id).length === 2 && s.players[1].en === h.id);
}
{
  const s = arma(5, 33), h = s.sitios[0]; Object.assign(s.players[4], { out: 0, x: h.x + 0.8, z: h.z }); ve(s, 1, h); manda(s, 1, 24); anda(s, 1000); ok("un fantasma asusta y lo saca", s.players[1].en === h.id && manda(s, 4, -1, true) && (anda(s, 200), s.players[1].en === -1 && s.players[1].sus?.i === 4)); const b = s.players[4].bu; s.players[1].inm = 0; manda(s, 4, -1, true, 900); anda(s, 1200); ok("solo una vez por ronda", b > 0 && s.players[4].bu === b);
  s.players[1].en = h.id; s.players[1].k = null; s.players[2].en = s.sitios[1].id; s.players[3].en = s.sitios[2].id; while (s.phase === "oscuro") R.advance(s, Math.max(R.wakeAt(s), s.until + R.GRACIA)); ok("todos escondidos: Imu apunta sin «¡Te vi!»", s.phase === "apunta"); const t = s.at + 1000, jefe = s.jefe; let k = 1; for (const x of [h.id, s.sitios[3].id].slice(0, s.tope)) ok(`marca ${x}`, R.move(s, jefe, { q: k++, m: x }, t)); ok("lanza", R.move(s, jefe, { q: k++, f: 1 }, t) && s.phase === "cae"); ok("cae quien estaba adentro", s.players[1].out === 1 && Boolean(s.players[1].modo)); R.advance(s, s.until); ok("y el fantasma que lo asustó revive en su lugar", s.players[4].out === null && s.players[4].rev === 1 && s.phase === "luz"); ok("ese escondite ya no está", !s.sitios.some((x) => x.id === h.id));
}
{ // Imu
  const s = arma(5, 8); s.players.forEach((p, i) => { if (!p.jefe) { p.en = s.sitios[Math.min(i, s.sitios.length - 1)].id; } }); R.advance(s, s.until + R.GRACIA); const j = s.jefe; ok("quien se esconde no puede marcar", !R.move(s, 1, { q: 1, m: s.sitios[0].id }, s.at + 900)); ok("sin marcar todo no lanza", !R.move(s, j, { q: 1, f: 1 }, s.at + 900)); R.move(s, j, { q: 2, a: [99, -99] }, s.at + 900); ok("su luz no se sale del salón", Math.abs(s.luz.x) < s.a + 1 && Math.abs(s.luz.z) < s.b + 1); R.move(s, j, { q: 3, m: s.sitios[0].id }, s.at + 900); R.move(s, j, { q: 4, m: s.sitios[0].id }, s.at + 900); ok("tocar otra vez lo desmarca", s.tiros.length === 0); R.advance(s, s.until); ok("si se le acaba el tiempo, cae sola", s.phase === "cae" && s.golpes.length === s.tope);
}
{ const { s } = juega(4, 2, 12, { quietos: [0, 1, 2, 3] }); ok("si nadie toca nada, también se acaba", s.over && s.gana === s.jefe && s.ronda === 1); }
{ const { s } = juega(6, 2, 14, { quietos: [0] }); ok("si Imu se va, la luz cae sola y hay quien gane", s.over && s.gana !== null); }
console.log(malas ? `\n${malas} fallaron` : "\nTodo bien"); process.exit(malas ? 1 : 0);
