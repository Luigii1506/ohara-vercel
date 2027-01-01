// Las jugadas de muestra de la entrada de «Las puertas de Enies Lobby»: las reglas de verdad con dos personas que siguen un guion, y con las puertas arregladas.
//   0 una se adelanta y se estampa; la otra, que venía atrás, ya sabe y pasa por la que sí abre · 1 agarrar: la carga y la lanza contra una puerta, que es pared (sin maldad: se avientan de clavado por la que ya está abierta) · 2 atrás de una puerta estaba Blueno.
// Revisarlas con cloudflare-juegos/prueba-puertas.mjs si cambian las reglas o el mapa.
import * as R from "./puertas-reglas.js";
import * as M from "./puertas-mapa.js";
/** En qué ms empieza cada una, y cuándo acaba la última. */
export const PARTES = [0, 2900, 5500], MFIN = 7700;
export const dura = (k) => (PARTES[k + 1] ?? MFIN) - PARTES[k];
/** La fila y las puertas de cada parte: [fila, { puerta: qué es }, las dos personas en [x, z]]. */
const F = M.FILAS, px = (f, j) => M.puertaX(F[f].base + j);
const PONE = [{ f: 0, sec: { 3: 0, 4: 1 }, van: [[px(0, 3), F[0].z + 5.4], [px(0, 3) + 0.5, F[0].z + 10.6]] }, { f: 1, sec: { 3: 0, 2: 1 }, van: [[px(1, 3) + 0.1, F[1].z + 6.2], [px(1, 3), F[1].z + 5.1]] }, { f: 2, sec: { 3: 2, 1: 1 }, van: [[px(2, 3), F[2].z + 5.6], [px(2, 2) + 0.2, F[2].z + 8.2]] }];
export function parte(k, n, maldad = true) {
  const Q = PONE[k], s = R.create(n, 5, 0, { level: 2, maldad }); Object.assign(s, { phase: "play", at: 0, ya: 0, wait: 0, until: R.NUNCA, foto: R.NUNCA, hechos: [], movio: true, sale: -20000, duelo: [0, 1], k, sec: Array(M.PUERTAS).fill(0), sabe: {}, rotas: {}, marcas: {} }); // (con `duelo`, los gigantes se están quietos)
  for (const [j, r] of Object.entries(Q.sec)) s.sec[F[Q.f].base + Number(j)] = r; s.players.forEach((p, i) => { if (i > 1) return void (p.in = false); const [x, z] = Q.van[i]; Object.assign(p, { x, z, y: 0, d: -1, f: 48, fi: Q.f, av: R.avance(z) }); }); return s;
}
/** Lo que hace cada quien: [ms, quién, hacia dónde ({x, z} o −1), y algo más]. */
const GUION = [
  (s, t, da) => { const B = s.players[1]; da(0, { x: px(0, 3), z: F[0].z - 3 }); if (t > 120) da(1, B.z > F[0].z + 4.4 && !s.marcas[F[0].base + 3] ? { x: px(0, 3) + 0.3, z: F[0].z } : { x: px(0, 4), z: B.z > F[0].z + 1.5 ? Math.min(B.z - 1.1, F[0].z + 1.5) : F[0].z - 4 }); },
  (s, t, da) => { const A = s.players[0], X = px(1, 3); if (!s.maldad) { s.rotas[F[1].base + 2] ??= 0; da(0, { x: px(1, 2), z: F[1].z - 4 }, t > 420 && "g", t > 600 && "g"); return da(1, { x: px(1, 2), z: F[1].z - 4 }); } da(1, { x: X, z: F[1].z - 4 }); if (A.mal) return da(0, { x: px(1, 3), z: A.z - 1 }, 0, 0, t > 1500 ? 0 : -1); da(0, { x: X, z: F[1].z - 4 }, t > 260 && A.ag < 0 && "a", t > 600 && A.ag >= 0 && "a"); },
  (s, t, da) => { da(0, { x: px(2, 3), z: F[2].z - 4 }); da(1, s.rotas[F[2].base + 3] ? -1 : { x: px(2, 2), z: F[2].z + 3 }, 0, 0, t > 900 ? -1 : 0); },
];
/** La cuenta hasta `hasta` ms. */
export function anda(s, hasta) {
  s.otra ??= 0; s.hizo ??= {}; while (s.ya + R.PASO <= hasta) {
    const t = s.ya + 1, da = (i, a, uno, dos, para = 0) => { const p = s.players[i]; if (!R.juega(s, i) || s.corte) return; const d = para < 0 || a === -1 ? -1 : R.rumbo(a.x - p.x, a.z - p.z), que = uno && !s.hizo[`1${i}`] ? [uno, `1${i}`] : dos && !s.hizo[`2${i}`] ? [dos, `2${i}`] : null; if (d === p.d && !que) return; if (que) s.hizo[que[1]] = 1; R.forma(s, { i, q: 1, t, d, ...(que?.[0] === "g" ? { g: 1 } : que ? { a: 1, v: 1 - i } : {}) }); };
    if (t >= s.otra) { s.otra = t + 40; GUION[s.k](s, t, da); } R.asoma(s, s.ya); R.cuenta(s, s.ya + R.PASO);
  } return s;
}
export function crearMuestra() { let s = null, n0 = ""; return { get s() { return s; }, en(m, n, maldad = true) { const k = m < PARTES[1] ? 0 : m < PARTES[2] ? 1 : 2, e = m - PARTES[k], llave = `${n}${maldad}`; if (!s || s.k !== k || e < s.ya - 100 || n0 !== llave) { n0 = llave; s = parte(k, n, maldad); } return anda(s, e); }, reinicia() { s = null; } }; }
