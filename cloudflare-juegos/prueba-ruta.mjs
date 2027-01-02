// «La ruta del Grand Line» completa, sin sala ni internet y con el reloj acelerado: node prueba-ruta.mjs [partidas] [--largo] [--juegos]
// Partidas enteras con computadoras (tablero + los juegos de verdad), pausas, lo secreto que no se escape, los lugares, y que gane quien juega mejor. --juegos = cada juego adentro del tablero con todas las cantidades de gente.
import { conSacrificio } from "../public/juegos/motor/sacrificio-reglas.js";
import { JUEGOS, duelos, salen } from "../public/juegos/ruta/ruta-juegos.js";
import * as M from "../public/juegos/ruta/ruta-mapa.js";
import * as X from "../public/juegos/ruta/ruta-reglas.js";
import { conBots } from "../public/juegos/ruta/ruta-bot.js";
const GAMES = {}, BOTS = {}; for (const k of Object.keys(JUEGOS)) { const G = await import(`../public/juegos/${k}/${k}-reglas.js`); GAMES[k] = JUEGOS[k].sac ? conSacrificio(G) : G; BOTS[k] = (await import(`../public/juegos/${k}/${k}-bot.js`)).crearBots; }
const R = X.conJuegos(GAMES), crear = conBots(BOTS, GAMES), args = process.argv.slice(2), N = Number(args.find((a) => /^\d+$/.test(a)) ?? 1); let mal = 0;
const ok = (b, t) => { if (!b) { mal++; console.log("✗", t); } }, m = (l) => l.reduce((a, b) => a + b, 0) / (l.length || 1);
// El mapa: todo lleva a todos lados y nadie se queda en una tienda.
for (let i = 0; i < M.NODOS.length; i++) ok(M.LUGARES.every((l) => M.pasos(i, l) < 99), `desde ${i} no se llega a todos`);
ok(M.LUGARES.every((l) => M.NODOS[l].t === "A"), "el Poneglyph va en casillas de oro");

const visto = {}, tiempos = {};
function partida(n, o, { pausa = false, quien = null, solo = null, mudos = [], tope = 90 * 60_000 } = {}) {
  let now = 1_700_000_000_000; let t0 = now; const s = R.create(n, (Math.random() * 2 ** 32) >>> 0, now, o), paso = crear(Array.from({ length: n }, (_, i) => i).filter((i) => !mudos.includes(i))); let fase = "", vale = 0, no = 0, peso = 0, kt = 0;
  while (!s.over && now - t0 < tope) {
    now += s.phase === "juego" ? 16 : 40; let w, q = 0; while ((w = R.wakeAt(s)) !== null && w <= now && q++ < 400) { R.advance(s, now); if (s.phase === "juego") break; } if (s.over) break;
    if (solo && s.phase === "ronda") s.lista = [solo];
    if (s.phase !== fase) { const antes = fase; fase = s.phase; if (fase === "juego") { kt = now; visto[s.juego.key] = (visto[s.juego.key] ?? 0) + 1; } if (antes === "juego" && s.juego) { (tiempos[s.juego.key] ??= []).push((now - kt) / 1000); } quien?.(s, now);
      const v = R.view(s), txt = JSON.stringify(v); ok(!/"(rng|bolsa|seed)"/.test(txt), `se escapa algo en ${fase}`); ok(txt === JSON.stringify(JSON.parse(txt)), "no es JSON"); peso = Math.max(peso, txt.length);
      for (const p of s.players) ok(Number.isInteger(p.oro) && p.oro >= 0 && p.pon >= 0 && p.ob.length <= X.CARGA && M.NODOS[p.n], `cuentas raras ${JSON.stringify(p)}`); ok(s.players.every((p) => !M.dePaso(p.n)) || !["tira", "cae", "ronda"].includes(fase), `parado en una tienda (${fase})`);
      if (pausa && Math.random() < 0.3) { const at = now; now += 40_000; t0 += 40_000; const c = JSON.parse(JSON.stringify(s)); for (const k of Object.keys(s)) delete s[k]; Object.assign(s, c); R.resume(s, now, at); } }
    paso(s, now, (i, d) => { const x = R.move(s, i, d, now); x ? vale++ : no++; return x; });
  }
  const pl = R.places(s); ok(s.over && pl?.length === n && pl.every((p, i) => p.place === i + 1), `no acabó: ${n} personas, ${s.phase} ${s.juego?.key ?? ""} ronda ${s.ronda}`); return { s, pl: pl ?? [], min: (now - t0) / 60_000, vale, no, peso };
}
if (args.includes("--juegos")) for (const k of Object.keys(JUEGOS)) { const j = JUEGOS[k]; if (j.e === "duelo") continue; for (let n = j.de; n <= j.a; n += j.a > 4 ? 2 : 1) for (const level of [1, 4]) partida(n, { level, rondas: 4, duelos: 0, entradas: 0 }, { solo: k }); console.log("·", k.padEnd(11), `${Math.round(Math.min(...tiempos[k]))}–${Math.round(Math.max(...tiempos[k]))} s`); }
else {
  for (const n of args.includes("--largo") ? [2, 3, 4, 5, 6, 7, 8] : [2, 4, 8]) for (const level of [1, 2, 3, 4]) for (let q = 0; q < N; q++) { const c = level % 2, a = partida(n, { level, rondas: [4, 6, 8, 10][level - 1], cortos: c, entradas: c }, { pausa: level === 3 });
    console.log(`${n}p nivel ${level} · ${a.s.rondas} rondas · ${a.min.toFixed(1)} min · ${a.pl.map((p) => `${a.s.players[p.seat].pon}P ${a.s.players[p.seat].oro}o ${a.s.players[p.seat].gano}g`).join(" | ")} · no valen ${((a.no / (a.vale + a.no)) * 100).toFixed(0)}% · vista ${(a.peso / 1024).toFixed(1)} KB`); }
  const B = []; for (let q = 0; q < 6 * N; q++) { const a = partida(4, { level: 2, rondas: 6, cortos: 1 }); const g = a.s.players[a.pl[0].seat].gano; B.push(g === Math.max(...a.s.players.map((p) => p.gano))); } console.log(`gana quien más juegos ganó: ${Math.round(m(B.map(Number)) * 100)} % de ${B.length}`);
  const nadie = partida(3, { level: 2, rondas: 8 }, { mudos: [0, 1, 2] }); ok(nadie.s.ronda <= 3 && nadie.min < 9, `si todos se van sigue ${nadie.min.toFixed(1)} min`); console.log("todos se fueron:", nadie.min.toFixed(1), "min");
  const uno = partida(4, { level: 2, rondas: 4, cortos: 1 }, { mudos: [2] }); console.log("uno no toca nada:", uno.min.toFixed(1), "min");
  const faltan = [...salen(4), ...salen(8), ...duelos()].filter((k) => !visto[k]); console.log("no salieron:", [...new Set(faltan)].join(" ") || "ninguno");
}
console.log(mal ? `✗ ${mal} mal` : "✓ todo bien"); process.exit(mal ? 1 : 0);
