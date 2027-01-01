// La jugada de muestra de la entrada: una derrapa en la primera curva, sale el turbo y le avienta un tiburón del cielo a la de adelante. Corren con las mismas reglas de siempre (manejo.js, bot.js, objetos.js),
// y como todo sale de la misma cuenta, en todas las pantallas se ve igual.
import * as M from "./manejo.js";
import { crearBot } from "./bot.js";
import { crearCosas } from "./objetos.js";
import { deWaver } from "./corredores.js";
const PASO = 1 / 60;
export function crearMuestra(P0, tope, objetos) {
  const P = { ...P0, olas: [], bolas: [], rayos: [] }; // en la muestra nada estorba
  let i0 = 30; for (let i = 30; i < P.N; i++) if (Math.abs(P.M(i).curva) > 0.013) { i0 = i; break; } const pon = (atras, lat, v, k, habil) => { const i = (((i0 - atras) % P.N) + P.N) % P.N, w = M.nueva(P, { v }), q = P.M(i); Object.assign(w, { i, lat, x: q.x - q.tz * lat, z: q.z + q.tx * lat, y: P.alto(q.x - q.tz * lat, q.z + q.tx * lat, i), a: q.a, v: v * 0.95, recorre: i * P.paso }); return { w, bot: crearBot(k, habil), an: { ...w }, v: {} }; };
  const l = [pon(34, -1, tope, 11, 1), pon(14, 1.8, tope * 0.93, 23, 0.55), pon(4, -3, tope * 0.95, 37, 0.6), pon(-6, 2.6, tope * 0.95, 41, 0.6)], cosas = crearCosas(P, tope); let n = 0, t0 = 0, derr = 0, turbo = 0, tiro = 0, dio = 0;
  const paso = (pasa) => { n++; const t = n * PASO; for (const g of l) { Object.assign(g.an, { x: g.w.x, y: g.w.y, z: g.w.z, a: g.w.a }); M.avanza(g.w, g.bot.piensa(g.w, P, PASO, t), P, PASO); if (g === l[0]) pasa.push(...g.w.pasa.map((q) => [...q])); g.w.pasa.length = 0; } const w = l[0].w; if (w.der && !derr) derr = t; if (derr && !turbo && w.turbo > 0) turbo = t; if (derr && !turbo && t > 3.1) { M.turbo(w, 1.2, M.FUERZA, 2); w.der = 0; w.nivel = 0; turbo = t; pasa.push(["turbo", 2]); } if (!derr && t > 1.6) derr = t;
    if (objetos && !tiro && t > 4.1) { tiro = t; cosas.pon({ id: 1, k: "tiburon", i: 0, t: t * 1000, p: [w.x * 100, w.y * 100, w.z * 100], a: w.a * 1000, n: w.i, j: 1, e: w.recorre, d: 1 }); } cosas.mueve(t * 1000, () => ({ rec: l[1].w.recorre, lat: l[1].w.lat, y: l[1].w.y })); if (tiro && !dio && cosas.toca({ s: 1, x: l[1].w.x, y: l[1].w.y, z: l[1].w.z, rec: l[1].w.recorre }, t * 1000)) { dio = t; cosas.quita(1); M.golpea(l[1].w, "gira"); } };
  return { /** `s` = segundos desde que empezó la jugada. */ en(s) {
    const pasa = [], antes = [tiro, dio], n0 = n; while ((n + 1) * PASO <= s && n < 900) paso(pasa); const k = Math.min(1, (s - n * PASO) / PASO); void t0;
    return { vistas: l.map((g) => deWaver(g.w, g.an, k, g.v)), cosas, t: n * PASO * 1000, nuevo: n > n0 && n - n0 < 20, pasa, lanza: !antes[0] && tiro > 0 && n - n0 < 20, le: !antes[1] && dio > 0 && n - n0 < 20, mira: 0, texto: tiro && s > tiro - 0.5 ? "usa" : objetos && s > 3.9 ? "usa" : turbo ? "turbo" : "derrapa" };
  } };
}
