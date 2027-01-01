// Los objetos de «Carrera de wavers» (docs/juego-wavers.md): cuáles hay, qué tan seguido salen según en qué lugar vas, y por dónde va cada cosa que se avienta. Sin dibujo: lo usan la
// sala, los que corren solos y cada teléfono, así que una bola va por el mismo camino en todas las pantallas.
import { gira } from "./pista.js";
/** oro = monedas · dial = turbo · tres = tres turbos · nube = se queda tirada · bola = sale derecho y rebota · tiburon = persigue al de adelante · thor = rayo al primero · raigo = encoge a los de adelante · mantra = nada te pega · silbato = Pierre te carga · impacto = tumba a los de cerca. */
export const OBJETOS = ["oro", "dial", "tres", "nube", "bola", "tiburon", "thor", "raigo", "mantra", "silbato", "impacto"];
/** Los que pueden salir iguales los tres (Frenesí). */
export const FRENESI = ["dial", "nube", "bola", "tiburon", "impacto"], FRENETICO = { t: 7000, cada: 420, /** Con dos iguales guardados, qué tan seguido la siguiente caja da el tercero. */ sale: 0.3 };
/** Qué sale: [hasta qué tan atrás (0 = primero, 1 = último), pesos]. Adelante, para defenderse; atrás, para remontar. */
const TABLA = [
  [0.01, { oro: 26, nube: 34, bola: 26, dial: 6, impacto: 8 }],
  [0.45, { oro: 8, nube: 16, bola: 22, tiburon: 17, dial: 24, impacto: 6 }],
  [0.76, { dial: 26, tres: 15, tiburon: 14, bola: 12, mantra: 9, thor: 9, raigo: 4, impacto: 7 }],
  [1.01, { dial: 12, tres: 28, mantra: 19, silbato: 21, tiburon: 8, raigo: 8, thor: 7 }],
];
/** Antes de estos segundos no salen; y entre dos iguales de toda la carrera tienen que pasar los segundos. */
export const ESPERA = { thor: [30, 30], raigo: [20, 60], silbato: [25, 0], mantra: [8, 0] };
/** Uno al azar. `atras` de 0 a 1 · `hora` = segundos de carrera · `ult` = a qué segundo salió el último de cada uno · `yaTiene` = lo que trae: no se repiten los grandes. */
export function sortea(rnd, atras, hora, ult, yaTiene = []) {
  const t = TABLA.find(([h]) => atras <= h)[1], l = Object.entries(t).filter(([k]) => { const e = ESPERA[k]; return !e || (hora >= e[0] && (!e[1] || ult[k] === undefined || hora - ult[k] >= e[1]) && !yaTiene.includes(k)); }); let r = rnd() * l.reduce((a, [, p]) => a + p, 0); for (const [k, p] of l) if ((r -= p) <= 0) return k; return l[0][0];
}
/** Cuánto duran y qué tan rápido van (veces la velocidad de la carrera). */
export const BOLA = { v: 1.5, t: 7, r: 0.75, rebota: 6 }, TIBURON = { v: 1.55, t: 9 }, NUBE = { r: 0.95, t: 70000, tope: 18 }, THOR = { avisa: 2300, r: 5.5 }, IMPACTO = { r: 8 }, RAIGO = { t: 5200, primero: 1500 };

/**
 * Las cosas que andan en la pista. `pon` cuando salen, `mueve(t, quien)` las lleva hasta la hora `t` (ms de la sala); `quien(j)` = { rec, lat, y, i } de quien persigue el tiburón.
 * Cada una queda con x, y, z, a (rumbo), n (metro), lat.
 */
export function crearCosas(P, tope, largo = P.largo) {
  const vivas = new Map(), PASO = 1000 / 60;
  const arranca = (o) => ({ ...o, h: o.t, a: (o.a ?? 0) / 1000, x: o.p[0] / 100, y: o.p[1] / 100, z: o.p[2] / 100, n: o.n, lat: P.lat(o.p[0] / 100, o.p[2] / 100, o.n), reb: 0, rec: o.e ?? 0, acabo: false });
  const bola = (b) => { const d = (tope * (b.d < 0 ? 0.9 : BOLA.v) * PASO) / 1000; b.x += Math.cos(b.a) * d; b.z += Math.sin(b.a) * d; b.n = P.busca(b.x, b.z, b.n); b.lat = P.lat(b.x, b.z, b.n); const q = P.M(b.n), w = q.w + q.g - 0.5, m = Math.abs(b.lat); if (m > w) { const s = Math.sign(b.lat), fuera = Math.sin(gira(b.a - q.a)) * s; if (fuera > 0) { b.a = 2 * q.a - b.a; b.reb++; b.toco = b.h; } b.x += q.tz * s * (m - w); b.z -= q.tx * s * (m - w); } const y = P.alto(b.x, b.z, b.n); if (!q.piso) { b.vy = (b.vy ?? 2) - 0.25; b.y += b.vy / 60; if (b.y < y - 12) b.acabo = true; } else { b.vy = 0; b.y += (y - b.y) * 0.4; } if (b.h - b.t > BOLA.t * 1000 || b.reb > BOLA.rebota) b.acabo = true; };
  const tiburon = (b, j) => { const falta = j ? j.rec - b.rec : 99, v = tope * TIBURON.v * (falta > 60 ? 1.25 : 1); b.rec += (v * PASO) / 1000; b.n = ((Math.round(b.rec / P.paso) % P.N) + P.N) % P.N; if (j && falta < 30) { b.lat += (j.lat - b.lat) * 0.07; b.y2 = j.y; } else { b.lat += (Math.max(-3, Math.min(3, b.lat)) - b.lat) * 0.05; b.y2 = undefined; } const q = P.M(b.n), k = b.rec / P.paso - Math.floor(b.rec / P.paso), s = P.M(b.n + 1), cx = q.x + (s.x - q.x) * k, cz = q.z + (s.z - q.z) * k; b.a = q.a; b.x = cx - q.tz * b.lat; b.z = cz + q.tx * b.lat; b.y += ((b.y2 ?? q.y + 0.6) - b.y) * 0.16; if (b.h - b.t > TIBURON.t * 1000) b.acabo = true; };
  return {
    vivas, pon: (o) => { if (!vivas.has(o.id) && !(vivas.size > 60)) vivas.set(o.id, arranca(o)); }, quita: (id) => vivas.delete(id), limpia: () => vivas.clear(),
    /** Deja solo las que dice la sala y agrega las que falten. */
    cuadra(lista) { const ids = new Set(lista.map((o) => o.id)); for (const id of vivas.keys()) if (!ids.has(id)) vivas.delete(id); for (const o of lista) this.pon(o); },
    mueve(t, quien) { for (const b of vivas.values()) { if (b.k === "nube" || b.k === "thor" || b.acabo) continue; let n = 0; while (b.h + PASO <= t && n++ < 600 && !b.acabo) { b.h += PASO; if (b.k === "bola") bola(b); else tiburon(b, quien(b.j)); } } },
    /** ¿Cuál me pega ahorita? `yo` = { s: lugar, x, y, z, rec, i }. Regresa el objeto (o null). */
    toca(yo, t) {
      for (const b of vivas.values()) {
        if (b.acabo || (b.i === yo.s && t - b.t < 900)) continue;
        if (b.k === "tiburon") { if (b.j === yo.s && b.rec > yo.rec - 1.4 && t - b.t > 150) return b; continue; }
        if (b.k === "thor") { if (t < b.t1 || t > b.t1 + 260) continue; if (b.j === yo.s) return b; const j = b.donde; if (j && Math.hypot(j.x - yo.x, j.z - yo.z) < THOR.r) return b; continue; }
        if (Math.abs(b.y - yo.y) < 1.5 && Math.hypot(b.x - yo.x, b.z - yo.z) < (b.k === "bola" ? BOLA.r : NUBE.r) + 0.62) return b;
      } return null;
    },
    /** Lo que rompe un Dial de impacto: lo que ande cerca y El Thor que venga por ti. */
    cerca: (yo, r = IMPACTO.r) => [...vivas.values()].filter((b) => (b.k === "thor" ? b.j === yo.s : Math.hypot(b.x - yo.x, b.z - yo.z) < r && Math.abs(b.y - yo.y) < 5)).map((b) => b.id).slice(0, 6),
  };
}
