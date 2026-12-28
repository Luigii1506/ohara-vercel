// Reglas de «Duelo en el Coliseo», sin sala: node prueba-coliseo.mjs
import * as J from "../public/juegos/coliseo/coliseo-reglas.js";
import { conSacrificio } from "../public/juegos/motor/sacrificio-reglas.js";
const R = conSacrificio(J); let bad = 0; const ok = (what, good) => { if (!good) bad++; console.log(good ? "✓" : "✗", what); };
const hasta = (s, phase) => { let n = 0; while (s.phase !== phase && !s.over && n++ < 50) R.advance(s, R.wakeAt(s)); return s; };

ok("piedra gana a tijera, papel a piedra, tijera a papel", J.contra(0, 2) === 1 && J.contra(1, 0) === 1 && J.contra(2, 1) === 1 && J.contra(2, 0) === -1 && J.contra(1, 1) === 0);
{ const s = R.create(2, 7, 1000, { level: 2 }); ok("Normal: 5 s a la vista y 3 tapados", (hasta(s, "abre"), s.until - s.at === 5000) && (hasta(s, "tapa"), s.until - s.at === 3000)); }
{
  const s = R.create(2, 7, 1000, { level: 2 }); ok("en la entrada no se elige", !R.move(s, 0, { p: 1 }, 1100)); hasta(s, "abre");
  ok("a la vista se ve lo que trae cada quien", R.move(s, 0, { p: 1 }, s.at + 10) && R.view(s).players[0].p === 1); ok("jugada inválida", !R.move(s, 0, { p: 3 }, s.at) && !R.move(s, 5, { p: 1 }, s.at) && !R.move(s, 0, null, s.at));
  hasta(s, "tapa"); R.move(s, 1, { p: 0 }, s.at + 5); R.move(s, 0, { p: 2 }, s.at + 6); const v = JSON.stringify(R.view(s));
  ok("tapado no se sabe nada (ni el azar)", R.view(s).players.every((p) => p.p === null) && !v.includes("rng") && R.view(s).vs === null);
  R.advance(s, R.wakeAt(s)); ok("lo cambiado a escondidas es lo que cuenta", s.phase === "choca" && s.vs.p.join() === "2,0" && s.vs.won === 1 && s.players[1].w === 1); ok("ya destapado no se cambia", !R.move(s, 0, { p: 1 }, s.at + 5));
}
{ const s = R.create(2, 3, 0, { level: 2 }); hasta(s, "abre"); for (const i of [0, 1]) R.move(s, i, { p: 1 }, s.at + 5); hasta(s, "choca"); ok("empate: no cuenta y se repite la misma ronda", s.vs.won === -1 && (hasta(s, "abre"), s.round === 1 && s.empates === 1 && s.players.every((p) => p.w === 0 && p.p === null))); }
for (const gana of [1, 2, 3]) {
  let worst = 0; for (let seed = 1; seed <= 300; seed++) { const s = R.create(2, seed * 977, 0, { level: 4, gana }); let n = 0; while (!s.over && n++ < 2000) R.advance(s, R.wakeAt(s)); worst = Math.max(worst, n); const p = R.places(s); if (!s.over || p[0].score !== gana || p[1].score >= gana) { ok(`a ${gana}, semilla ${seed}`, false); break; } }
  ok(`a ${gana}: 300 partidas sin que nadie toque nada terminan con un ganador`, worst < 2000);
}
{ const n = [0, 0]; for (let seed = 1; seed <= 4000; seed++) { const s = R.create(2, seed * 7919, 0, { gana: 1 }); while (!s.over) R.advance(s, R.wakeAt(s)); n[R.places(s)[0].seat]++; } ok(`parejo entre los dos lugares (${n.join(" / ")})`, Math.abs(n[0] - n[1]) < 260); }
{ const s = R.create(2, 5, 0, {}); hasta(s, "abre"); const left = s.until - 2000; R.resume(s, 62000, 2000); ok("pausa: queda el mismo tiempo", s.until - 62000 === left); ok("con dos no hay sacrificio", !R.move(s, 0, { x: 1 }, s.at + 60000)); ok("se puede guardar y leer", JSON.stringify(JSON.parse(JSON.stringify(s))) === JSON.stringify(s)); }
{
  const s = R.create(2, 9, 1000, { level: 2 }); hasta(s, "tapa"); const u = s.until; R.move(s, 0, { p: 0 }, u - 900); R.move(s, 1, { p: 0 }, u - 900);
  ok("«es la última» no vale antes de tiempo", !R.move(s, 0, { p: 0, f: 1 }, u - 1000) && R.wakeAt(s) === u + J.ESPERA); R.move(s, 0, { p: 0, f: 1 }, u + 40);
  ok("con internet lento (0.7 s), lo último que escogió sí cuenta", R.move(s, 1, { p: 1 }, u + 650) && R.move(s, 1, { p: 1, f: 1 }, u + 700) && R.wakeAt(s) === u); ok("nadie ve quién ya confirmó", !JSON.stringify(R.view(s)).includes('"f"'));
  ok("ya confirmada no se cambia", !R.move(s, 1, { p: 2 }, u + 710)); R.advance(s, u + 710); ok("gana lo último que escogió", s.vs.p.join() === "0,1" && s.vs.won === 1);
}
console.log(bad ? `${bad} mal` : "TODO BIEN"); process.exit(bad ? 1 : 0);
