// Reglas de «Barbanegra en Banaro», sin sala: node prueba-banaro.mjs [partidas]
import * as R from "../public/juegos/banaro/banaro-reglas.js";
import { crearBots } from "../public/juegos/banaro/banaro-bot.js";
let bad = 0; const ok = (what, good) => { if (!good) bad++; console.log(good ? "✓" : "✗", what); };
const { BARRIL, CASA } = R, nuevo = (o = {}, n = 5, seed = 7) => R.create(n, seed, 1000, o), copia = (x) => JSON.parse(JSON.stringify(x));
const hasta = (s, f) => { let n = 0; while (!f(s) && !s.over && n++ < 20000) R.advance(s, R.wakeAt(s)); if (n >= 20000) throw new Error("se quedó dando vueltas"); return s; };
/** Como la sala: despierta a su hora hasta que ya contó todo lo de `t`. */
const al = (s, t) => { let n = 0; while (!s.over && R.wakeAt(s) <= t) { R.advance(s, R.wakeAt(s)); if (n++ > 20000) throw new Error("se quedó dando vueltas"); } if (s.phase === "play") R.cuenta(s, t); return s; };
/** Una partida ya empezada, sin hoyos: solo pasa lo que uno pone. El lugar 0 es Barbanegra. */
const para = (s, i, x, z) => Object.assign(s.players[i], { x, z, t: s.ya, d: -1, k: null, v: null, s: null, inm: 0, quieto: 0 });
const limpia = (o, n) => { const s = hasta(nuevo(o, n), (q) => q.phase === "play"); s.hoyos = []; al(s, s.at + 1000); s.players.forEach((p, i) => p.jefe || para(s, i, (i - 2.5) * 1.6, 15)); return s; };
const manda = (s, i, d, t = s.ya, now = t) => R.move(s, i, { q: s.players[i].q + 1, t, ...(s.players[i].jefe ? {} : { d: -1 }), ...d }, now), hizo = (s, h) => s.hechos.filter((q) => q.h === h), pts = (s) => s.players.map((p) => p.score).join();
const cruza = (s, i, x = 0) => { para(s, i, x, -s.b + 0.5); manda(s, i, { d: 24 }); al(s, s.ya + 420); };
/** Cuándo le pasa encima a ese punto lo que se tira ahorita hacia ahí. */
const cuando = (s, x, z, k) => { manda(s, 0, { f: [x, z], k }); al(s, s.ya + 20); const c = s.cosas.at(-1); let t = c.at; while (R.va(s, c, t).z < z) t += 10; return t; };

{ // quién es quién y las opciones
  const s = nuevo({ lugares: [4, 2, 7, 1, 5] }); ok("Barbanegra es el lugar más chico de la mesa", s.jefe === 3 && s.players[3].jefe && s.players.filter((p) => p.jefe).length === 1); ok("los demás arrancan abajo, separados", s.players.every((p) => p.jefe || p.z > s.b - 1) && new Set(s.players.filter((p) => !p.jefe).map((p) => p.x)).size === 4);
  const raro = nuevo({ rondas: 99, balas: "x", dura: -1, level: 9 }); ok("una opción que no existe = la de siempre", raro.rondas === 3 && raro.max === 15 && raro.dura === 60 && raro.level === 2); const o = nuevo({ rondas: 5, balas: 20, dura: 40, level: 4 }); ok("las opciones que sí existen se respetan", o.rondas === 5 && o.max === 20 && o.dura === 40 && o.level === 4); ok("el azar no sale en la vista", !("rng" in R.view(o)));
  for (const n of [1, 2, 9]) { const q = nuevo({}, n); hasta(q, (x) => x.phase === "play"); ok(`arranca con ${n}`, q.players.length === n); }
  let encima = 0; for (let k = 0; k < 300; k++) { const q = nuevo({ level: 1 + (k % 4) }, 2 + (k % 8), k * 977); q.hoyos.forEach((h, i) => { if (Math.abs(h.x) > q.a - R.HOYO || Math.abs(h.z) > q.b - 3 || q.hoyos.some((g, j) => j !== i && Math.hypot(g.x - h.x, g.z - h.z) < R.HOYO * 2)) encima++; }); if (q.hoyos.length < 3) encima++; } ok("hoyos: siempre 3 o más, adentro y sin encimarse", encima === 0);
}
{ // el barril
  const s = limpia(); para(s, 1, 0, 5); const t = cuando(s, 0, 5, BARRIL); ok("tirar gasta 1 de pueblo", s.balas === 14); al(s, t + 60); ok("el barril tumba a quien está enfrente", R.rodando(s.players[1], t + 60) && hizo(s, "pega").length === 1); ok("rueda cuesta abajo", s.players[1].k.z1 > s.players[1].k.z0 + 5); ok("a los demás no les hace nada", s.players.filter((p) => p.k).length === 1); ok("a Barbanegra se le cuenta", s.players[0].score === 1);
  const u = s.players[1].k.u; al(s, u + 50); const z = s.players[1].z; manda(s, 1, { d: 24 }); al(s, s.ya + 500); ok("al parar puede seguir subiendo", s.players[1].z < z - 1);
  const b = limpia(); para(b, 1, 0, 5); const tb = cuando(b, 0, 5, BARRIL); al(b, tb - 300); manda(b, 1, { g: 1 }); al(b, tb + 250); ok("brincando a tiempo, pasa por abajo", !b.players[1].k && hizo(b, "brinca").length === 1); al(b, tb + 700); ok("…y ya no le pega", !b.players[1].k);
  const c = limpia(); para(c, 1, 0, 5); const tc = cuando(c, 0, 5, BARRIL); al(c, tc - 900); manda(c, 1, { g: 1 }); al(c, tc + 60); ok("brincando demasiado pronto, le da", Boolean(c.players[1].k));
}
{ // la casa y el hoyo
  const s = limpia(); para(s, 1, 0, 5); const t = cuando(s, 0, 5, CASA); ok("la casa gasta 3", s.balas === 12 && s.cosas[0].k === CASA); al(s, t - 300); manda(s, 1, { g: 1 }); al(s, t + 60); ok("la casa no se brinca", Boolean(s.players[1].k)); ok("y te manda más lejos que el barril", s.players[1].k.z1 - s.players[1].k.z0 > R.TRAMO[BARRIL]);
  const h = limpia(); para(h, 1, 0, 5); para(h, 2, 1.2, 5); h.hoyos = [{ id: 1, x: 0, z: 5 }]; const th = cuando(h, 0, 5, CASA); al(h, th + 200); ok("metido en un hoyo, la casa le pasa por encima", !h.players[1].k); ok("a un lado del hoyo, sí le da", Boolean(h.players[2].k)); const tq = cuando(al(h, h.ya + 2000), 0, 5, BARRIL); al(h, tq + 60); ok("el barril sí cae en el hoyo", Boolean(h.players[1].k));
  const p = limpia(); p.balas = 2; manda(p, 0, { f: [0, 0], k: CASA }); al(p, p.ya + 20); ok("si no le alcanza para casa, sale barril", p.cosas[0].k === BARRIL && p.balas === 1);
  const q = limpia(); cuando(q, 0, 10, CASA); al(q, q.ya + 900); manda(q, 0, { f: [0, 10], k: BARRIL }); al(q, q.ya + 20); const fin = q.cosas[1]?.fin; al(q, fin + 60); ok("un barril que alcanza a una casa se rompe", fin > 0 && hizo(q, "rompe").length === 1 && q.cosas.length === 1);
}
{ // hacia dónde
  const s = limpia(); let afuera = 0, igual = 0; for (let k = 0; k < 400; k++) { const c = { k: k % 2, ...R.tiro(s, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 60), v: 8, at: 0 }; if (c.dz < 0.49) afuera++; for (let t = 0; t < 6000; t += 60) if (Math.abs(R.va(s, c, t).x) > s.a - R.ANCHO[c.k] + 0.01) afuera++; } ok("todo baja y rebota adentro de la cuesta", afuera === 0);
  const l = R.camino(s, 4, 0, BARRIL, 1); manda(s, 0, { f: [4, 0], k: BARRIL }); al(s, s.ya + 20); const c = s.cosas[0]; for (const o of l) { const q = R.va(s, c, c.at + ((o.z + s.b + R.BOCA) / (c.dz * c.v)) * 1000); igual = Math.max(igual, Math.abs(q.x - o.x)); } ok("va por donde decía la mira", igual < 0.02);
}
{ // tragar
  const s = limpia(); s.balas = 1; manda(s, 0, { f: [0, 0], k: BARRIL }); al(s, s.ya + 20); ok("sin pueblo, empieza a tragar", s.balas === 0 && s.rec > s.ya && hizo(s, "traga").length === 1); manda(s, 0, { f: [0, 0], k: BARRIL }, s.ya + 500); al(s, s.ya + 600); ok("mientras traga no puede tirar", s.cosas.length <= 1 && s.balas === 0);
  const a = limpia(), b = limpia(); for (const q of [a, b]) { para(q, 1, 0, 10); q.sale = 0; } b.rec = b.ya + 3000; for (const q of [a, b]) { manda(q, 1, { d: 24 }); al(q, q.ya + 1000); } ok("mientras traga, su viento ayuda a subir", b.players[1].z < a.players[1].z - 0.5); al(s, s.rec + 30); ok("al acabar trae todo otra vez", s.balas === s.max && !s.rec);
}
{ // llegar, los lugares y la oscuridad
  const s = limpia(); cruza(s, 1); ok("el primero que llega gana 3", s.players[1].score === 3 && s.players[1].lug === 1); cruza(s, 2, 1); ok("el segundo, 2; todavía queda un lugar", s.players[2].score === 2 && !s.corte); cruza(s, 3, -1); ok("el tercero, 1, y se acaba la ronda", s.players[3].score === 1 && s.corte > 0 && !s.players[4].paso); ok("quien ya llegó ya no se mueve", !manda(s, 1, { d: 8 }) || s.players[1].z < -s.b);
  al(s, s.corte + 100); ok("sigue la ronda 2, todos abajo y con sus puntos", s.ronda === 2 && pts(s) === "0,3,2,1,0" && s.players.every((p) => p.jefe || p.z > s.b - 1)); ok("en la ronda que sigue hay menos hoyos", s.hoyos.length < nuevo().hoyos.length);
  ok("lugares según cuántos corren", [1, 2, 3, 4, 8].map((n) => R.cupo(nuevo({}, n + 1))).join() === "1,1,2,3,3"); const o = limpia({}); al(o, o.hasta - 500); ok("la oscuridad ya subió hasta la mitad", Math.abs(R.borde(o, o.ya) - R.hastaDonde(o)) < 1.2); ok("y se tragó a los que se quedaron abajo", hizo(o, "hunde").length > 0 || o.players.some((p) => p.v) || o.players.every((p) => p.jefe || p.z < R.borde(o, o.ya)));
  const f = limpia({}); f.movio = true; al(f, f.hasta + 60); ok("si se acaba el tiempo, se cierra la ronda sin puntos", f.corte > 0 && pts(f) === "0,0,0,0,0");
}
{ // empate, nadie juega, uno solo
  const s = limpia({ rondas: 1 }); s.players[1].score = 3; s.players[2].score = 3; s.players[3].paso = s.ya; s.players[4].paso = s.ya; s.movio = true; al(s, s.hasta + 60); al(s, s.corte + 50); ok("con empate en primero, siguen solo esas personas", s.duelo && !s.players[1].ve && !s.players[2].ve && s.players[3].ve && s.players[4].ve); s.hoyos = []; al(s, s.sale + 60); cruza(s, 2); ok("el primero que llega gana el desempate", s.players[2].score === 4 && s.corte > 0); hasta(s, (q) => q.over); const l = R.places(s); ok("y es el primer lugar; Barbanegra, al final", l[0].seat === 2 && l.at(-1).seat === 0 && l.at(-1).score === 0);
  const n = hasta(nuevo(), (q) => q.over); ok("si nadie toca nada, se acaba en la primera ronda", n.ronda === 1 && R.places(n).length === 5); const u = hasta(nuevo({}, 1), (q) => q.over); ok("con una sola persona no truena", R.places(u).length === 1);
}
{ // pausa y cosas raras
  const s = limpia(); cuando(s, 0, 8, CASA); const c = s.cosas[0], a = R.va(s, c, s.ya).z, q = s.ya, h = s.hasta; R.resume(s, q + 9000, q); ok("después de la pausa todo sigue donde iba, con 3 segundos", Math.abs(R.va(s, s.cosas[0], s.ya).z - a) < 0.01 && s.wait === q + 9000 + R.SIGUE && s.hasta - h === 9000 + R.SIGUE);
  const r = limpia(); let vale = 0; for (const d of [null, {}, { q: 1 }, { q: 1.5, d: 3 }, { q: 1, d: 99 }, { q: 1, d: -4 }, { q: 999999, d: 1 }, { q: 1, d: "3" }]) if (R.move(r, 1, d, r.ya)) vale++; for (const d of [{ q: 1, f: "x" }, { q: 1, f: [NaN, 0] }, { q: 1, a: [1] }, { q: 1, d: 3 }]) if (R.move(r, 0, d, r.ya)) vale++; ok("nada raro se acepta", vale === 0); ok("quien corre no puede tirar", (manda(r, 1, { f: [0, 0] }), al(r, r.ya + 50), r.cosas.length === 0));
  const w = limpia(); w.players[0].q = 0; manda(w, 0, { a: [2, 3], k: 1 }); const l = R.ligero(w, 0, { a: 1 }); ok("apuntar manda solo un pedacito", l.l.join() === "2,3,1");
}
{ // la sala y los teléfonos cuentan lo mismo, aunque llegue tarde
  let peor = 0, veces = 0; for (let g = 0; g < 6; g++) { const n = 3 + g, s = nuevo({ level: 1 + (g % 4), rondas: 1 }, n, 91 + g), bots = crearBots(s.players.map((_, i) => i)); let now = s.until, tel = null; const cola = []; R.advance(s, now); tel = copia(R.view(s)); while (!s.over && s.phase === "play" && now < s.at + 60000) { now += 16; while (R.wakeAt(s) !== null && R.wakeAt(s) <= now) R.advance(s, now); bots(s, now, (i, d) => { const r = R.move(s, i, d, now); if (r) { const l = R.ligero(s, i, d); if (l?.m) cola.push([now + 90, copia(l.m)]); } return r; }); while (cola.length && cola[0][0] <= now) { const m = cola.shift()[1]; tel.players[m.i].q = m.q; R.forma(tel, m); } if (s.phase === "play") { R.cuenta(tel, Math.min(s.ya, now - R.GRACIA)); if (Math.abs(tel.ya - s.ya) < 1) veces++, s.players.forEach((p, i) => { peor = Math.max(peor, Math.hypot(p.x - tel.players[i].x, p.z - tel.players[i].z)); }); } } } ok(`el teléfono saca la misma cuenta que la sala (${veces} veces; peor: ${peor.toFixed(4)})`, veces > 1000 && peor < 0.001);
}
{ // partidas completas
  const N = Number(process.argv[2] ?? 12); let mal = 0, empates = 0; const dur = {}; for (const level of [1, 2, 3, 4]) for (const n of [2, 3, 5, 9]) for (let k = 0; k < Math.ceil(N / 4); k++) { const s = nuevo({ level }, n, k * 31 + n * 7 + level), bots = crearBots(s.players.map((_, i) => i)); let now = 1000; while (!s.over && now < 900000) { now += 33; while (!s.over && R.wakeAt(s) <= now) R.advance(s, now); if (!s.over) bots(s, now, (i, d) => R.move(s, i, d, now)); } const l = R.places(s); if (!l || l.length !== n) mal++; if (l && n > 2 && l[0].score && l[0].score === l[1].score && l[1].seat !== s.jefe) empates++; (dur[level] ??= []).push(now / 1000); }
  ok("todas terminan", mal === 0); ok("nunca queda empatado el primer lugar", empates === 0); console.log("  duran (con la entrada):", Object.entries(dur).map(([l, d]) => `nivel ${l} ${Math.round(d.reduce((a, b) => a + b, 0) / d.length)} s`).join(" · "));
}
console.log(bad ? `\n${bad} mal` : "\nTodo bien"); process.exit(bad ? 1 : 0);
