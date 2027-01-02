// Reglas del sacrificio en los 5 juegos, sin sala ni navegador:   node prueba-sacrificio-reglas.mjs
import { conSacrificio, activos, puede, sale, DURA } from "../public/juegos/motor/sacrificio-reglas.js";
const ok = (name, v) => { if (!v) { console.log("✗ FALLA", name); process.exitCode = 1; } return v; };
// Hasta la hora `to`; en la cuerda todos saltan (si no, a los 10 s ya no queda nadie).
const corre = (R, s, to, t) => { for (; t <= to; t += 20) { let w, n = 0; while ((w = R.wakeAt(s)) !== null && w <= t && n++ < 500) R.advance(s, w); if (s.vueltas) for (const v of s.vueltas) if (!v.r && t >= v.at - 220 && t < v.at - 200) s.players.forEach((p, i) => { p.jj = (p.jj ?? 0) + 1; R.move(s, i, { j: p.jj, a: t }, t); R.move(s, i, { j: p.jj, h: 260 }, t); }); } };
for (const name of ["dice", "domino", "lluvia", "haki", "cuerda", "bombas", "puente"]) { // kaido y carta: vuelven en la ronda siguiente (sus pruebas están en prueba-kaido.mjs y prueba-carta.mjs)
  const G = await import(`../public/juegos/${name}/${name}-reglas.js`), R = conSacrificio(G); let bien = 0; const victimas = new Set(), vistas = new Set();
  for (let seed = 1; seed <= 120; seed++) {
    let t = 1e6; const s = R.create(4, seed, t, { level: 1 + (seed % 4), lives: 3, mode: "normal" });
    ok(`${name}: antes de empezar no se puede`, !R.move(s, 0, { x: 1 }, t + 10));
    while (s.phase !== "play") { t = R.wakeAt(s); R.advance(s, t); } const ini = t; ok(`${name}: al empezar está apagado`, sale(s, 0, t + 400) && !puede(s, 0, t + 400) && !R.move(s, 0, { x: 1 }, t + 400));
    ok(`${name}: la pausa no cuenta`, (() => { const c = structuredClone(s), l = c.libre; R.resume(c, t + 5000, t + 100); return c.libre >= l + 4900; })());
    t = s.libre + seed * 3; corre(R, s, t, ini); if (s.phase === "empate" || s.phase === "fin" || t < (s.wait || 0)) continue; ok(`${name}: a su hora`, (name === "dice" ? s.libre > ini && s.libre < ini + 10000 : s.libre - ini === ({ domino: 5000, puente: 5000 }[name] ?? 10000)));
    const a = seed % 4; if (!activos(s).includes(a) || activos(s).length < 4) continue; // ya le había tocado
    ok(`${name}: basura no vale`, !R.move(s, a, { x: 2 }, t) && !R.move(s, 9, { x: 1 }, t));
    ok(`${name}: con 4 sí`, puede(R.view(s), a, t) && R.move(s, a, { x: 1 }, t)); const { b, vivos, v } = s.sac; victimas.add((b - a + 4) % 4); vistas.add(v);
    ok(`${name}: se lleva a otro`, b !== a && vivos.length === 2 && !vivos.includes(a) && !vivos.includes(b));
    ok(`${name}: nadie más mientras vuelan`, !R.move(s, vivos[0], { x: 1 }, t + 5) && R.wakeAt(s) === t + DURA);
    const quieto = JSON.stringify(s.players); R.resume(s, t + 9000, t + 1000); ok(`${name}: la pausa del dueño corre la animación`, s.sac.end === t + DURA + 8000 && JSON.stringify(s.players) === quieto);
    t = s.sac.end; R.advance(s, t); ok(`${name}: quedan 2 y sigue`, activos(s).sort().join() === vivos.slice().sort().join() && !s.over && R.wakeAt(s) >= t);
    ok(`${name}: con 2 ya no se puede`, !puede(s, vivos[0], t + 4000) && !R.move(s, vivos[0], { x: 1 }, t + 4000));
    let n = 0; while (!s.over && n++ < 5000) R.advance(s, R.wakeAt(s)); const p = R.places(s);
    ok(`${name}: termina y en orden`, p?.length === 4 && vivos.includes(p[0].seat) && vivos.includes(p[1].seat) && p[2].seat === b && p[3].seat === a && p.every((r, i) => r.place === i + 1)); bien++;
    ok(`${name}: queda apuntado quién y a quién, una vez, y no sale a los teléfonos`, JSON.stringify(R.sacrificios(s)) === JSON.stringify([[a, b, s.sac.t0]]) && !("muertes" in R.view(s)));
    // Con 3: gana al instante quien se queda
    t = 1e6; const q = R.create(3, seed, t, { level: 2, lives: 1, mode: "facil" }); while (q.phase !== "play") { t = R.wakeAt(q); R.advance(q, t); } t = q.libre + 1; R.move(q, 0, { x: 1 }, t); R.advance(q, q.sac.end); const w = R.places(q);
    ok(`${name}: con 3 gana quien queda`, q.over && w[0].seat === q.sac.vivos[0] && w[1].seat === q.sac.b && w[2].seat === 0);
    const d = R.create(2, seed, 0, {}); while (d.phase !== "play") R.advance(d, R.wakeAt(d)); ok(`${name}: de 2 nunca`, !R.move(d, 0, { x: 1 }, R.wakeAt(d) - 100 > d.at ? d.at + 50 : d.at));
  }
  // Lo que elige el dueño: a los cuántos segundos, o que no exista.
  for (const [sac, ms] of [[{ on: true, sec: 3 }, 3000], [{ on: true, sec: 25 }, 25000], [{ on: false, sec: 3 }, null]]) {
    const s = R.create(4, 7, 1e6, { level: 1, lives: 3, mode: "facil", sac }); let ini = null; while (s.phase === "intro" || s.phase === "mira") { ini = R.wakeAt(s); R.advance(s, ini); }
    ok(`${name}: ${sac.on ? `a los ${sac.sec} s` : "sin kamikaze"}`, s.libre === (ms && ini + ms) && s.toque === (name === "cuerda"));
    if (!sac.on) { const v = R.view(s), t = ini + 100; ok(`${name}: sin kamikaze no sale ni se puede`, !sale(v, 0, t) && !R.move(s, 0, { x: 1 }, t)); }
  }
  ok(`${name}: la víctima y la animación son al azar`, victimas.size === 3 && vistas.size === 3); console.log(process.exitCode ? "✗" : "✓", name, `${bien} partidas`);
}

// La sala manda solo un pedacito cuando alguien camina (`ligero`): un sacrificio NUNCA, o nadie ve la animación (La carta y Bombazo, dueño 2026-12-30).
for (const name of ["dice", "domino", "lluvia", "haki", "cuerda", "carta", "bombas", "puente", "kaido", "caceria", "saqueo", "foto", "colores", "plaga", "crocodile", "estampida", "libro", "castillo", "banquete", "pajaros", "bandera", "buggy", "jaula", "sumo", "pica", "bigmom", "hielo", "impel", "katakuri", "puertas"]) {
  const G = await import(`../public/juegos/${name}/${name}-reglas.js`), R = conSacrificio(G), s = R.create(4, 7, 1e6, { level: 1, lives: 3, mode: "facil", sac: { on: true, sec: 1 } }); let t = 1e6, n = 0; while (!(s.phase === "play" && puede(s, 0, t)) && n++ < 4000) { t += 25; let w; while ((w = R.wakeAt(s)) !== null && w <= t) R.advance(s, w); }
  ok(`${name}: el sacrificio se manda completo`, R.move(s, 0, { x: 1 }, t) && Boolean(R.view(s).sac) && !R.ligero?.(s, 0, { x: 1 }));
}
if (!process.exitCode) console.log("✓ en todos, un sacrificio se manda completo");

// A lo loco: todos tocan sin parar (también en el 3, 2, 1), el dueño pausa y alguien se sacrifica: nunca truena, nunca se cicla y siempre termina.
const loco = { kaido: (s, p, t) => ({ n: p.n + 1, h: p.on ? 0 : 1, t: t - Math.random() * 300 }), dice: (s, p) => ({ r: s.round, i: p.step, m: Math.random() < 0.9 ? s.seq[p.step] : 0 }), domino: (s, p, t) => ({ i: p.seq, t, d: [0] }), lluvia: (s, p, t) => ({ s: Math.floor(Math.random() * 3), t: t - Math.random() * 300 }), haki: (s, p, t) => ({ h: p.on ? 0 : 1, t: t - Math.random() * 300 }), cuerda: (s, p, t) => { p.jj = p.jj ?? 0; return Math.random() < 0.5 ? { j: ++p.jj, a: t - Math.random() * 200 } : { j: p.jj, h: Math.random() * 400 }; }, bombas: (s, p, t) => ({ q: p.q + 1, t, d: Math.floor(Math.random() * 5) - 1, ...(Math.random() < 0.15 ? { b: 1 } : {}), ...(Math.random() < 0.1 ? { g: 1 } : {}) }), puente: (s, p, t) => ({ r: s.ronda, f: p.f + 1, s: Math.random() < 0.8 ? s.camino[p.f + 1] : 0, t: t - Math.random() * 300 }) };
for (const name of Object.keys(loco)) {
  const R = conSacrificio(await import(`../public/juegos/${name}/${name}-reglas.js`)); let conSac = 0, total = 0;
  for (let seed = 1; seed <= 250; seed++) {
    let t = 1e6, w, ticks = 0, hubo = 0; const s = R.create(4, seed, t, { level: 1 + (seed % 4), lives: 2, mode: "extremo" }), cuando = 200 + ((seed * 37) % 1200);
    while (!s.over && ticks++ < 40000) {
      t += 16; let c = 0; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); if (++c > 60) { ok(`${name}: no se cicla (semilla ${seed})`, false); s.over = true; break; } }
      if (ticks > cuando && !s.sac) for (let i = 0; i < 4 && !s.sac; i++) if (R.move(s, i, { x: 1 }, t)) hubo += 1;
      if (Math.random() < 0.0015) { R.resume(s, t + 3000, t); t += 3000; }
      s.players.forEach((p, i) => Math.random() < 0.12 && R.move(s, i, loco[name](s, p, t), t)); JSON.stringify(R.view(s));
    }
    ok(`${name}: termina (semilla ${seed})`, s.over && R.places(s)?.length === 4 && R.sacrificios(s).length === hubo && R.sacrificios(s).every(([a, b, at]) => a !== b && s.players[a] && s.players[b] && at > 1e6)); if (hubo) conSac++; total += hubo;
  }
  console.log(process.exitCode ? "✗" : "✓", name, `a lo loco, ${conSac} con sacrificio (${total} apuntados)`);
}
