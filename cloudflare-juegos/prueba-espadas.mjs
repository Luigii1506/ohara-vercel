// Reglas de «Duelo de espadas», sin sala: node prueba-espadas.mjs
import * as R from "../public/juegos/espadas/espadas-reglas.js";
let bad = 0; const ok = (what, good) => { if (!good) bad++; console.log(good ? "✓" : "✗", what); };
const paso = (s) => { const w = R.wakeAt(s); R.advance(s, w); return w; };
const hasta = (s, phase) => { let n = 0; while (s.phase !== phase && !s.over && n++ < 90) paso(s); return s; };
/** Hasta que se enseña la señal. */
const senal = (s) => { hasta(s, "guardia"); while (s.ya === null) paso(s); return s.ya; };
/** Cada quien toca a los `r` ms (null = no toca). */
const juega = (s, a, b) => { const ya = senal(s); [a, b].map((r, i) => [r, i]).filter(([r]) => r !== null).sort((x, y) => x[0] - y[0]).forEach(([r, i]) => R.move(s, i, { r, t: ya + r }, ya + r + 40)); while (s.phase === "guardia") paso(s); return s.vs; };
const nuevo = (o = {}, seed = 7) => R.create(2, seed, 1000, o);

{ const s = nuevo(); ok("por defecto a 3 rondas, Normal", s.gana === 3 && s.level === 2); ok("en la entrada no se toca", !R.move(s, 0, { r: null, t: 1100 }, 1100)); hasta(s, "ronda"); ok("ni en el anuncio de ronda", !R.move(s, 0, { r: null, t: s.at }, s.at)); }
{ const s = nuevo(); const v = juega(s, 260, 230); ok("gana la más rápida", v.won === 1 && v.como === "corte" && v.r.join() === "260,230" && s.players[1].w === 1 && s.players[1].mejor === 230); }
{ // La de internet lento: su toque llega después, pero reaccionó antes
  const s = nuevo(), ya = senal(s); R.move(s, 0, { r: 300, t: ya + 300 }, ya + 320); ok("no se cierra al primer toque", R.wakeAt(s) >= ya + 300 + 800); R.move(s, 1, { r: 240, t: ya + 640 }, ya + 900); while (s.phase === "guardia") paso(s); ok("con internet lento gana quien reaccionó antes", s.vs.won === 1);
}
{ const s = nuevo(); hasta(s, "guardia"); const t = s.at + 700; ok("tocar antes de la señal cuenta", R.move(s, 0, { r: null, t }, t + 30)); ok("solo un toque", !R.move(s, 0, { r: null, t }, t + 40)); while (s.phase === "guardia") paso(s); ok("quien se adelanta pierde la ronda", s.vs.won === 1 && s.vs.como === "falta" && s.vs.antes[0] && s.vs.r[0] === null); }
{ const s = nuevo(); hasta(s, "guardia"); const t = s.at + 700; R.move(s, 0, { r: null, t }, t + 20); R.move(s, 1, { r: null, t: t - 60 }, t + 90); while (s.phase === "guardia") paso(s); ok("si las dos se adelantan, pierde la primera", s.vs.won === 0); }
{ const s = nuevo(), ya = senal(s); R.move(s, 0, { r: 60, t: ya + 60 }, ya + 90); ok("menos de 100 ms = adelantarse", s.players[0].f); const z = nuevo(), y = senal(z); R.move(z, 0, { r: 220, t: y }, y + 30); ok("una reacción que todavía no pudo pasar no vale", z.players[0].f); const q = nuevo(); hasta(q, "guardia"); R.move(q, 0, { r: 180, t: q.at + 500 }, q.at + 500); ok("inventar una reacción sin señal no vale", q.players[0].f); }
{ const s = nuevo(); ok("casi a la vez: chocan y se repite", juega(s, 250, 255).como === "choque" && s.players.every((p) => p.w === 0)); hasta(s, "ronda"); ok("la misma ronda", s.round === 1 && s.repes === 1); juega(s, 250, 255); hasta(s, "ronda"); ok("a la tercera decide el milisegundo", juega(s, 250, 249).won === 1); }
{ const s = nuevo(); ok("nadie toca: se repite", juega(s, null, null).como === "nadie"); hasta(s, "ronda"); juega(s, null, null); hasta(s, "ronda"); ok("a la tercera, la suerte", juega(s, null, null).como === "suerte" && s.vs.won >= 0); }
{ const s = nuevo(); ok("si solo toca una, gana esa", juega(s, null, 700).won === 1); }
for (const level of [1, 2, 3, 4]) {
  const { espera, amagos, cerca } = R.NIVEL[level]; let good = true, leak = true, n = [0, 0], most = 0, long = 0;
  for (let seed = 1; seed <= 1500; seed++) {
    const s = nuevo({ level }, seed * 977); hasta(s, "guardia"); const plan = s.plan, ya = plan.at(-1), f = plan.slice(0, -1), v = JSON.stringify(R.view(s)); if (/plan|rng|cierra/.test(v) || v.includes(String(ya.at)) || R.view(s).until !== null) leak = false;
    if (ya.k !== "ya" || ya.at - s.at < espera[0] - 1 || ya.at - s.at > espera[1] + 1 || f.length > amagos[1] || (f.length && ya.at - f.at(-1).at < cerca - 2) || f.some((q, i) => q.at - (i ? f[i - 1].at : s.at) < 998 || (i && q.k === f[i - 1].k))) good = false;
    n[0] += f.length; most = Math.max(most, f.length); long = Math.max(long, ya.at - s.at);
  }
  ok(`nivel ${level}: la espera y los amagos caen bien (${(n[0] / 1500).toFixed(2)} por ronda, hasta ${most}, lo más ${(long / 1000).toFixed(1)} s)`, good); ok(`nivel ${level}: la señal no se filtra`, leak);
}
{ const s = nuevo({ level: 4 }, 5); hasta(s, "guardia"); paso(s); const v = R.view(s); ok("el amago se enseña justo antes", v.amago && v.ya === null); const t = v.amago.at + 300; R.move(s, 1, { r: null, t }, t + 20); while (s.phase === "guardia") paso(s); ok("cayó en el engaño", s.vs.trampa === v.amago.k && s.vs.won === 0); }
for (const gana of [1, 2, 3]) {
  let good = true, worst = 0; for (let seed = 1; seed <= 300; seed++) { const s = nuevo({ level: 4, gana }, seed * 31); let n = 0; while (!s.over && n++ < 3000) paso(s); worst = Math.max(worst, n); const p = R.places(s); if (!s.over || p[0].score !== gana || p[1].score >= gana) good = false; } ok(`a ${gana}: 300 duelos sin que nadie toque terminan con ganadora`, good);
}
{ let ms = 0; const N = 400; for (let seed = 1; seed <= N; seed++) { const s = nuevo({}, seed * 7919); let q = seed; const r = () => 190 + ((q = (q * 16807) % 2147483647) % 170); while (!s.over) { juega(s, r(), r()); hasta(s, "ronda"); } ms += s.at - 1000; } ok(`un duelo Normal a 3 dura ~${Math.round(ms / N / 1000)} s`, ms / N < 140000); }
{ const s = nuevo(); hasta(s, "guardia"); R.resume(s, s.at + 60000, s.at + 500); ok("pausa en guardia: se vuelven a preparar", s.phase === "ronda" && s.plan.length === 0); const z = nuevo(); juega(z, 200, 300); const left = z.until - z.at; R.resume(z, z.at + 9000, z.at + 0); ok("pausa en el corte: queda el mismo tiempo", z.until - z.at === left); }
{ const s = nuevo(); juega(s, 200, 300); ok("se puede guardar y leer", JSON.stringify(JSON.parse(JSON.stringify(s))) === JSON.stringify(s)); ok("el registro no sale en view", !JSON.stringify(R.view(s)).includes("log") && R.registro(s)[0].t.join() === "200"); }
console.log(bad ? `${bad} mal` : "TODO BIEN"); process.exit(bad ? 1 : 0);
