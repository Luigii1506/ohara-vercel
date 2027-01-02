// El camino de «Las puertas de Enies Lobby»: las siete filas, qué tan ancho y qué tan alto va el piso y dónde pegan los garrotes de los gigantes. Lo usan las reglas (sala y teléfonos) y el dibujo: lo que se ve ES lo que se pisa.
// Las filas son las de la original (Door Dash, Fall Guys): 7, 7, 7, 6, 5, 4 y 3 puertas; al final, un escalón alto y un tramo corto a la meta.
// Medidas en metros; una persona mide 1.1. Se corre hacia −z, derecho. Solo sumas, restas, multiplicar y dividir: da lo mismo en la sala y en todos los teléfonos.
/** El cuerpo · de centro a centro de dos puertas · media puerta · medio grueso de la pared · alto de una puerta y de la pared. */
export const CUERPO = 0.34, ENTRE = 1.76, HOJA = 0.74, GRUESO = 0.25, ALTA = 2.3, PARED = 3.5;
/** Cada fila: cuántas puertas y en qué z. Entre la 3.ª y la 4.ª hay más lugar: ahí están los gigantes. */
const CUANTAS = [7, 7, 7, 6, 5, 4, 3], LUGAR = [-9, -20, -31, -51, -62, -73, -84];
export const FILAS = CUANTAS.map((n, i) => ({ i, n, z: LUGAR[i], base: CUANTAS.slice(0, i).reduce((a, b) => a + b, 0), m: (n * ENTRE) / 2 + 0.22 })), N = FILAS.length, PUERTAS = CUANTAS.reduce((a, b) => a + b, 0);
export const filaDe = (k) => FILAS.find((f) => k < f.base + f.n), puertaX = (k) => { const f = filaDe(k); return (k - f.base - (f.n - 1) / 2) * ENTRE; };
/** La puerta de esa fila que queda enfrente de esa x. */
export const enfrente = (f, x) => f.base + Math.max(0, Math.min(f.n - 1, Math.round(x / ENTRE + (f.n - 1) / 2)));
/** Dónde empieza y acaba todo: la salida, el escalón alto, la meta y el fondo de la plaza. */
export const FONDO = 6.5, SALE = { z: 2.6, duelo: -47.5 }, ESCALON = -89.5, META = -99, FIN = -111, TOTAL = -META;
/** Lo ancho (de −m a m). Después de cada fila se va cerrando hasta la que sigue. */
export function ancho(z) {
  if (z > FILAS[0].z) return FILAS[0].m; for (let i = 0; i < N - 1; i++) { const a = FILAS[i], b = FILAS[i + 1]; if (z > b.z) { const k = (a.z - 1.2 - z) / 4.5; return a.m + (b.m - a.m) * Math.max(0, Math.min(1, k)); } }
  const k = (ESCALON - z) / 4; return FILAS[N - 1].m + 2.6 * Math.max(0, Math.min(1, k)); // la plaza se abre
}
/** Lo alto: parejo, dos subidas antes de las filas 5 y 6, y al final el escalón. */
const PERFIL = [[-53, 0], [-58.5, 1.3], [-64, 1.3], [-69.5, 2.6], [ESCALON, 2.6]];
export function alto(z) {
  if (z >= PERFIL[0][0]) return 0; if (z < ESCALON) return 0; for (let i = 1; i < PERFIL.length; i++) { const [a, y] = PERFIL[i - 1], [b, w] = PERFIL[i]; if (z >= b) return y + ((w - y) * (a - z)) / (a - b); } return 0;
}

// ---------- Los gigantes: Oimo (a la derecha) y Kashii (a la izquierda) ----------
/** Cuánto avisa la sombra, cuánto se queda el garrote en el piso (s) y el lugar que aplasta cada uno: [de x, a x, z, medio fondo]. */
export const AVISA = 1.05, TIRADO = 0.5, GARROTE = [{ x0: -0.5, x1: 6.38, z: -38, f: 1.55, s: 1 }, { x0: -6.38, x1: 0.5, z: -44, f: 1.55, s: -1 }];
/** Cómo va ese garrote a esa hora (`e` = segundos, `cada` = cada cuánto pega): `n` = qué golpe sigue o va, `falta` = s para pegar, `baja` = s desde que pegó (−1 = está arriba). */
export function garrote(j, e, cada) { const q = e / cada + (j ? 0.8 : 0.3), n = Math.floor(q), baja = (q - n) * cada; return { n, baja: baja < TIRADO ? baja : -1, falta: cada - baja, llena: Math.max(0, 1 - (cada - baja) / AVISA) }; }
export const debajo = (o, x, z, c = 0) => x > o.x0 - c && x < o.x1 + c && z > o.z - o.f - c && z < o.z + o.f + c;
