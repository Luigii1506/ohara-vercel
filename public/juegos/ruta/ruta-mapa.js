// El tablero de «La ruta del Grand Line»: las casillas, a dónde lleva cada una y dónde está. Lo usan las reglas, las computadoras y el dibujo: lo que se ve es lo que se camina.
//   t (qué hay) = A oro (+) · R marinos (−) · E algo pasa en esa isla · D duelo · C cofre con un objeto · T tienda de Nami y P Perona (se pasa por ahí, no cuentan como paso)
//   sig = a dónde sigue: con dos, se escoge. Siempre se avanza, nunca hacia atrás. Una vuelta completa son 33 pasos.
const PI = Math.PI, RX = 15, RZ = 15.6;
export const ISLAS = {
  cabo: ["Cabos Gemelos", "Twin Capes"], garden: ["Little Garden", "Little Garden"], drum: ["Isla Drum", "Drum Island"], alabasta: ["Alabasta", "Alabasta"], jaya: ["Jaya", "Jaya"], cielo: ["Skypiea", "Skypiea"],
  water: ["Water 7", "Water 7"], thriller: ["Thriller Bark", "Thriller Bark"], sabaody: ["Archipiélago Sabaody", "Sabaody Archipelago"], marineford: ["Marineford", "Marineford"],
};
// La vuelta grande, desde los Cabos Gemelos (abajo) hacia la izquierda.
const VUELTA = [
  ["A", "cabo"], ["A", "cabo"], ["R", "cabo"], ["A", "garden"], ["C", "garden"], ["A", "garden"], ["D", "garden"], ["R", "garden"], ["T", "drum"], ["A", "drum"], ["E", "drum"], ["A", "drum"],
  ["R", "alabasta"], ["A", "alabasta"], ["E", "alabasta"], ["C", "alabasta"], ["A", "alabasta"], ["E", "jaya"], ["R", "jaya"], ["A", "jaya"],
  ["A", "water"], ["E", "water"], ["A", "water"], ["C", "water"], ["A", "water"], ["P", "thriller"], ["E", "thriller"], ["R", "thriller"], ["D", "thriller"],
  ["A", "sabaody"], ["A", "sabaody"], ["T", "sabaody"], ["E", "sabaody"], ["A", "sabaody"], ["R", "cabo"], ["C", "cabo"],
];
export const NODOS = VUELTA.map(([t, isla], i) => { const a = (i / VUELTA.length) * 2 * PI, k = 1 + Math.sin(a * 5 + 0.6) * 0.035; return { t, isla, x: -Math.sin(a) * RX * k, y: 0, z: Math.cos(a) * RZ * k, sig: [(i + 1) % VUELTA.length] }; });
/** Un atajo: sale de `de`, pasa por `l` ([qué hay, x, z, alto]) y llega a `a`. */
const atajo = (de, a, isla, l) => { let antes = de; for (const [t, x, z, y = 0, otra] of l) { const k = NODOS.length; NODOS.push({ t, isla: otra ?? isla, x, y, z, sig: [] }); NODOS[antes].sig.push(k); antes = k; } NODOS[antes].sig.push(a); return antes; };
/** El camino del cielo: más largo, sin marinos y con la campana de oro. */
export const CIELO = NODOS.length; atajo(16, 20, "cielo", [["A", -5.6, -18.6, 2.6], ["C", -3, -20.8, 3.7], ["A", 0.3, -21.6, 4], ["E", 3.5, -20.6, 3.7], ["A", 5.7, -18.2, 2.5]]);
/** Por en medio: mucho más corto, pero con marinos. */
export const CENTRO = NODOS.length; atajo(11, 29, "marineford", [["R", -10.9, -3.2], ["A", -7.5, -1.3], ["R", -4, 0.2], ["D", -0.5, 1.2], ["R", 3.1, 2], ["C", 6.7, 2.9], ["A", 10.2, 4]]);
/** El tren marino: de Water 7 a Marineford. */
export const TREN = NODOS.length; atajo(23, CENTRO + 3, "marineford", [["A", 8.9, -8, 0], ["R", 6, -5.2, 0], ["A", 2.8, -2.2, 0]]);
/** ¿Se pasa sin contar? */
export const dePaso = (n) => NODOS[n].t === "T" || NODOS[n].t === "P";
/** Dónde puede estar el Poneglyph: solo en casillas de oro. */
export const LUGARES = [5, 11, 13, 19, 22, 24, 30, 33, CIELO + 2, CENTRO + 1, CENTRO + 6, TREN + 2, 1];
/** A dónde cae quien se lleva la corriente de Jaya, y a dónde regresa a todos el Aqua Laguna. */
export const SUBE = CIELO + 2, REGRESA = 18;
/** Cuántos pasos faltan de `de` a `a` por el camino más corto (los de paso no cuentan). */
export function pasos(de, a) {
  if (de === a) return 0; const d = new Map([[de, 0]]), cola = [de];
  while (cola.length) { let m = 0; for (let i = 1; i < cola.length; i++) if (d.get(cola[i]) < d.get(cola[m])) m = i; const n = cola.splice(m, 1)[0]; if (n === a) return d.get(n); for (const s of NODOS[n].sig) { const v = d.get(n) + (dePaso(s) ? 0 : 1); if (!d.has(s) || v < d.get(s)) { d.set(s, v); cola.push(s); } } }
  return 99;
}
