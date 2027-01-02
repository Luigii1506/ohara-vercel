// Cómo se mueve el cuerpo de los peleadores de «La batalla de Marineford»: poses, tiempos y la estela de cada golpe. Puro dibujo: NADA de aquí decide a qué le pega un golpe (eso es marineford-pelea.js).
//
// Una pose = cuánto gira cada parte, pensada viendo a la derecha: R = lo que queda cerca de la cámara, L = lo de atrás (al voltear a la izquierda se cambian solas).
//   sx sy sz espalda (dobla hacia adelante · tuerce · ladea) · hx hy hz cabeza · Rx Ry Rz brazo (− = para adelante y arriba · … · − = para afuera) Rf codo · rx rz pierna (− = para adelante · − = para afuera) rk rodilla rt tobillo · L y l igual ·
//   dx dy cuánto se mueve el cuerpo (hacia donde ve · para arriba) · g cuánto se inclina completo (+ hacia donde ve; −2π = voltereta para atrás) · v cuánto da la vuelta (2π = giro completo) · e qué tan estirado (1 normal, menos = aplastado)
// Un golpe = [cuándo, pose, cómo llega]. Cuándo: un cuadro, o "c" (ya preparado) · "d" (empieza a pegar) · "a" (acaba de pegar) · "s" (sigue el impulso) · "f" (acaba), con ±cuadros: "d-2". Cómo llega: i acelera · o frena · s suave · l parejo · b se pasa tantito.
import * as THREE from "three";

const PI = Math.PI, TAU = PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const CANALES = ["sx", "sy", "sz", "hx", "hy", "hz", "Rx", "Ry", "Rz", "Rf", "Lx", "Ly", "Lz", "Lf", "rx", "rz", "rk", "rt", "lx", "lz", "lk", "lt", "dx", "dy", "g", "v", "e"];
const N = CANALES.length, IG = CANALES.indexOf("g"), IV = CANALES.indexOf("v"), IE = CANALES.indexOf("e"), ceros = () => { const a = new Float32Array(N); a[IE] = 1; return a; };
const lista = (o) => { const a = ceros(); for (const k in o) { const i = CANALES.indexOf(k); if (i < 0) throw new Error(`pose: ${k}`); a[i] = o[k]; } return a; };
const mas = (...o) => Object.assign({}, ...o);
const LLEGA = { i: (k) => k * k * k, o: (k) => 1 - (1 - k) ** 3, s: (k) => k * k * (3 - 2 * k), l: (k) => k, b: (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2 };

// ---------- Poses que se reutilizan ----------
const puño = { Lx: -1.15, Lf: -1.5, Ly: 0.3 }, // el brazo de atrás cuida la cara
  paso = { rx: 0.62, rk: 0.25, lx: -0.62, lk: 0.55 }, // un paso largo para adelante
  carga = { rx: 0.2, rk: 0.75, lx: -0.35, lk: 0.5, rz: -0.12, lz: 0.12 }, // el peso atrás, rodillas dobladas
  bolita = { sx: 0.6, hx: 0.35, rx: -1.9, rk: 2.1, lx: -1.9, lk: 2.1, Rx: -1, Rf: -1.3, Lx: -1, Lf: -1.3 },
  alas = { Rz: -1.25, Lz: 1.25 }, vuelo = { Rx: 0.9, Lx: 0.9, Rz: -0.5, Lz: 0.5 };

/** Puñetazo: se tuerce para atrás y suelta todo el hombro. `k` = qué tan fuerte · `m` = con cuál (1 el de cerca, −1 el de atrás). */
const puñete = (k = 1, m = 1, x = {}) => [
  ["c", mas(carga, { sy: -0.75 * m * k, sx: -0.1 * k, g: -0.12 * k, dx: -0.16 * k, e: 1 - 0.07 * k, hy: 0.45 * m * k }, m > 0 ? { ...puño, Rx: 0.7, Rf: -1.9, Rz: -0.3 } : { Rx: -1.15, Rf: -1.5, Lx: 0.7, Lf: -1.9, Lz: 0.3 }, x.c), "o"],
  ["d", mas(paso, { sy: 0.85 * m * k, sx: 0.2 * k, g: 0.16 * k, dx: 0.3 + 0.16 * k, dy: -0.03, hy: -0.5 * m * k }, m > 0 ? { Lx: 0.5, Lf: -1.8, Lz: 0.35 } : { Rx: 0.5, Rf: -1.8, Rz: -0.35 }, x.d), "i"],
  ["a", mas(paso, { sy: 1.05 * m * k, sx: 0.26 * k, g: 0.22 * k, dx: 0.36 + 0.18 * k, dy: -0.05, hy: -0.6 * m * k }, m > 0 ? { Lx: 0.65, Lf: -1.8, Lz: 0.35 } : { Rx: 0.65, Rf: -1.8, Rz: -0.35 }, x.a), "o"]];
/** Patada derecha: sube la rodilla, se echa para atrás y truena la pierna. */
const derecha = (k = 1, x = {}) => [
  ["c", mas({ rx: -1.5, rk: 2, lx: 0.1, lk: 0.5, sx: 0.25, g: -0.1, dx: -0.1, e: 0.95, Rx: -0.9, Rf: -1.5, Lx: -1.1, Lf: -1.5, v: 0.1 }, x.c), "o"],
  ["d", mas({ lx: 0.35, lk: 0.15, sx: -0.15, g: -0.42 * k, dx: 0.26 * k, dy: 0.06, Rx: 0.7, Rz: -0.8, Rf: -0.5, Lx: -0.9, Lz: 0.7, Lf: -1, v: 0.25, hx: 0.25, hy: -0.2 }, x.d), "i"],
  ["a", mas({ lx: 0.45, lk: 0.1, sx: -0.2, g: -0.55 * k, dx: 0.34 * k, dy: 0.08, Rx: 0.9, Rz: -0.9, Rf: -0.4, Lx: -0.9, Lz: 0.8, Lf: -0.9, v: 0.3, hx: 0.3, hy: -0.2 }, x.a), "o"]];
/** Lo mismo, pero antes da la vuelta completa. */
const girada = (k = 1, x = {}) => { const L = derecha(k, x); L[0][1] = mas({ rx: -0.5, rk: 1.6, lx: 0.1, lk: 0.6, sy: -0.8, hy: 0.7, e: 0.9, dx: -0.14, Rx: -0.6, Rf: -1.6, Lx: -0.6, Lf: -1.6 }, x.c); for (const q of L.slice(1)) q[1].v = (q[1].v ?? 0) + TAU; return [...L, ["f", { v: TAU }, "s"]]; };
/** Voltereta para atrás pateando: los pies van justo por donde pega. `de`/`a` = cuánto va volteado al empezar y al acabar. */
const marometa = (de, a, alto = 0.5, x = {}) => [
  ["c", mas(carga, { sx: 0.35, e: 0.78, dy: -0.04, Rx: 0.8, Lx: 0.8, Rf: -0.5, Lf: -0.5, hx: -0.3 }, x.c), "o"],
  ["d", mas({ g: -de, dy: alto * 0.75, dx: 0.1, lx: -0.5, lk: 1.3, Rx: -2.6, Lx: -2.6, sx: -0.35, hx: -0.4, v: 0.2 }, x.d), "i"],
  ["a", mas({ g: -a, dy: alto, dx: -0.05, lx: -0.8, lk: 1.6, Rx: -2.4, Lx: -2.4, sx: -0.3, hx: -0.4, v: 0.2 }, x.a), "l"],
  ["s", mas(bolita, { g: -TAU * 0.84, dy: alto * 0.55 }), "l"], ["s+5", { g: -TAU, e: 0.82, ...carga, Rz: -0.7, Lz: 0.7 }, "o"], ["f", { g: -TAU }, "s"]];
/** Coz: se echa al frente y patea para atrás. */
const coz = (k = 1, x = {}) => [
  ["c", mas({ rx: -1.5, rk: 1.9, lx: -1.1, lk: 1.5, sx: 0.6, g: 0.3, hx: -0.2, Rx: -1, Rf: -1.2, Lx: -1, Lf: -1.2 }, x.c), "o"],
  ["d", mas({ g: 1.12 * k, lx: -1.2, lk: 1.9, sx: 0.1, hx: -0.75, Rx: -2.3, Lx: -1.9, Rz: -0.3, Lz: 0.4, dx: -0.3, dy: 0.1, v: 0.2 }, x.d), "i"],
  ["a", mas({ g: 1.24 * k, lx: -1.3, lk: 1.9, sx: 0, hx: -0.85, Rx: -2.5, Lx: -2, Rz: -0.3, Lz: 0.4, dx: -0.38, dy: 0.12, v: 0.2 }, x.a), "o"]];
/** Codazo o revés para atrás: voltea con todo y hombro. */
const reves = (m = 1, x = {}) => [
  ["c", mas({ sy: 0.9 * m, hy: -0.4 * m, rx: -0.7, rk: 1, lx: 0.2, lk: 0.9, Rx: -1, Rf: -1.4, Lx: -1, Lf: -1.4, g: 0.1 }, x.c), "o"],
  ["d", mas({ v: -2.3, sy: -0.5 * m, hy: 0.2, rx: 0.5, rk: 0.6, lx: -0.7, lk: 0.9, g: -0.22, dx: -0.22, Rx: -0.8, Rf: -1.7, Lx: -0.8, Lf: -1.7 }, x.d), "i"],
  ["a", mas({ v: -2.5, sy: -0.8 * m, hy: 0.3, rx: 0.6, rk: 0.6, lx: -0.8, lk: 0.9, g: -0.3, dx: -0.3, Rx: -0.8, Rf: -1.7, Lx: -0.8, Lf: -1.7 }, x.a), "o"]];
/** A dos pies para abajo: voltereta hecha bola y se clava. */
const clavado = (x = {}, vuelta = TAU) => [
  ["c-2", mas(bolita, { g: vuelta * 0.72, dy: 0.28 }), "s"], ["c+1", mas(bolita, { g: vuelta, dy: 0.34, e: 0.9 }, x.c), "o"],
  ["d", mas({ g: vuelta, dy: -0.12, e: 1.14, Rx: -2.9, Lx: -2.9, Rz: -0.35, Lz: 0.35, sx: -0.12, hx: 0.3 }, x.d), "i"],
  ["a", mas({ g: vuelta, dy: -0.18, e: 1.1, Rx: -2.7, Lx: -2.7, Rz: -0.5, Lz: 0.5, sx: -0.1, hx: 0.35 }, x.a), "o"], ["s", { g: vuelta, ...vuelo, rx: -0.4, rk: 0.7, lx: -0.2, lk: 0.5 }, "s"], ["f", { g: vuelta }, "s"]];
/** Gancho para arriba: se agacha, se tuerce y sale con todo el cuerpo. */
const gancho = (k = 1, m = 1, x = {}) => [
  ["c", mas(carga, { sy: -0.9 * m, sx: 0.35, e: 0.76, g: 0.1, hx: -0.2 }, m > 0 ? { Rx: 0.5, Rf: -1, ...puño } : { Lx: 0.5, Lf: -1, Rx: -1.15, Rf: -1.5 }, x.c), "o"],
  ["d", mas({ sy: 0.5 * m, sx: -0.1, g: -0.06, dx: 0.3, dy: 0.1 * k, e: 1.06, rx: 0.5, rk: 0.1, lx: -0.5, lk: 0.5, hx: -0.3 }, m > 0 ? { Lx: 0.5, Lf: -1.6 } : { Rx: 0.5, Rf: -1.6 }, x.d), "i"],
  ["a", mas({ sy: 1.1 * m, sx: -0.3, g: -0.2, dx: 0.12, dy: 0.42 * k, e: 1.12, rx: 0.35, rk: 0.2, lx: -1.2, lk: 1.7, hx: -0.5, v: -0.3 }, m > 0 ? { Lx: 0.7, Lf: -1.2, Lz: 0.4 } : { Rx: 0.7, Rf: -1.2, Rz: -0.4 }, x.a), "o"],
  ["s", { sy: 0.5 * m, dy: 0.14, lx: -0.5, lk: 0.9, e: 1.02, ...alas }, "s"]];
/** Los dos brazos de un jalón. */
const ambos = (k = 1, x = {}) => [
  ["c", mas(carga, { sx: -0.3, g: -0.22 * k, dx: -0.2 * k, e: 0.92, Rx: 0.9, Lx: 0.9, Rf: -1.3, Lf: -1.3, hx: 0.2 }, x.c), "o"],
  ["d", mas(paso, { sx: 0.35, g: 0.2 * k, dx: 0.38 * k, hx: -0.3 }, x.d), "i"], ["a", mas(paso, { sx: 0.45, g: 0.3 * k, dx: 0.48 * k, dy: -0.05, hx: -0.4 }, x.a), "o"]];
/** Los dos brazos para arriba. */
const alcielo = (k = 1, x = {}) => [
  ["c", mas(carga, { sx: 0.55, e: 0.72, hx: 0.1, Rx: 0.5, Lx: 0.5, Rf: -0.7, Lf: -0.7 }, x.c), "o"],
  ["d", mas({ sx: -0.15, e: 1.08, dy: 0.12 * k, hx: -0.5, rx: 0.3, lx: -0.3, rk: 0.1, lk: 0.2 }, x.d), "i"], ["a", mas({ sx: -0.3, e: 1.14, dy: 0.26 * k, hx: -0.65, rx: 0.35, lx: -0.2, rk: 0.25, lk: 0.1 }, x.a), "o"]];
/** Barrida: casi sentado, una mano al piso. */
const barrida = (giro = 0, x = {}) => [
  ["c", mas({ sx: 0.5, e: 0.74, lx: -1.1, lk: 1.9, rx: -0.3, rk: 1.3, Lx: 0.4, Rx: -0.9, Rf: -1.2, hx: -0.2, sy: -0.5 }, x.c), "o"],
  ["d", mas({ g: -0.34, e: 0.72, dx: 0.18, dy: -0.1, lx: -1.3, lk: 2.1, Lx: 1.3, Lz: 0.5, Rx: -0.7, Rz: -0.9, sx: 0.15, hx: 0.1, v: 0.1 + giro * 0.3 }, x.d), "i"],
  ["a", mas({ g: -0.42, e: 0.72, dx: 0.24, dy: -0.1, lx: -1.3, lk: 2.1, Lx: 1.4, Lz: 0.5, Rx: -0.5, Rz: -1.1, sx: 0.1, hx: 0.15, v: 0.15 + giro }, x.a), "l"], ...(giro ? [["f", { v: giro }, "s"]] : [])];
/** Se barre por el piso corriendo. */
const desliza = (x = {}) => [
  ["c", mas({ e: 0.8, sx: 0.3, rx: -0.9, rk: 1, lx: -0.3, lk: 1, Lx: 0.6, Rx: -0.6 }, x.c), "o"],
  ["d", mas({ g: -0.98, dy: -0.34, dx: 0.1, lx: -0.5, lk: 1.9, sx: 0.35, hx: 0.5, Lx: 1.1, Lz: 0.5, Rx: -0.9, Rz: -0.9, Rf: -0.4, v: 0.1 }, x.d), "o"],
  ["a", mas({ g: -1.06, dy: -0.37, dx: 0.1, lx: -0.5, lk: 1.9, sx: 0.4, hx: 0.55, Lx: 1.2, Lz: 0.5, Rx: -1.1, Rz: -1.1, Rf: -0.3, v: 0.1 }, x.a), "l"], ["s", { g: -0.5, dy: -0.2, e: 0.85, lx: -0.9, lk: 1.6, rx: -0.9, rk: 1.2 }, "s"]];
/** Giros en el aire. */
const trompo = (vueltas, x = {}, g = 0.12) => [["c", mas(bolita, { v: -0.7, e: 0.88 }, x.c), "o"], ["d", mas({ v: TAU * 0.25, g }, x.d), "i"], ["a", mas({ v: TAU * vueltas, g }, x.a ?? x.d), "l"], ["f", { v: TAU * vueltas }, "s"]];
/** Tajos: el cuerpo se tuerce con la hoja. `m` = para qué lado la trae al empezar. */
const tajo = (k = 1, m = 1, x = {}) => [
  ["c", mas(carga, { sy: -0.8 * m * k, hy: 0.5 * m * k, sx: -0.12, g: -0.14 * k, dx: -0.18 * k, e: 0.94, Lx: -0.7, Lf: -0.9, Lz: 0.3 }, x.c), "o"],
  ["d", mas(paso, { sy: 0.15 * m, sx: 0.1, g: 0.06, dx: 0.25 * k, Lx: 0.3, Lz: 0.7 }, x.d), "i"],
  ["a", mas(paso, { sy: 0.95 * m * k, hy: -0.5 * m * k, sx: 0.32 * k, g: 0.22 * k, dx: 0.42 * k, dy: -0.05, Lx: 0.9, Lz: 0.8 }, x.a), "o"],
  ["s", mas(paso, { sy: 0.8 * m * k, hy: -0.45 * m * k, sx: 0.28 * k, g: 0.16 * k, dx: 0.34 * k, Lx: 0.7, Lz: 0.6 }, x.s), "s"]];
const tajoArriba = (k = 1, x = {}) => [
  ["c", mas(carga, { sy: 0.6, sx: 0.5, e: 0.78, g: 0.14, Lx: -0.3, Lz: 0.4, hx: -0.3 }, x.c), "o"], ["d", mas(paso, { sy: 0.1, sx: 0.05, dx: 0.24, e: 1, Lx: 0.4, Lz: 0.6 }, x.d), "i"],
  ["a", mas({ sy: -0.6, sx: -0.4, g: -0.28, dx: 0.02, dy: 0.24 * k, e: 1.1, rx: 0.4, lx: -0.9, lk: 1.2, hx: -0.5, Lx: 0.9, Lz: 0.9 }, x.a), "o"], ["s", { sy: -0.3, sx: -0.15, dy: 0.06, lx: -0.4, lk: 0.6 }, "s"]];
const tajoAbajo = (x = {}) => [["c", mas({ sx: -0.5, hx: 0.1, g: -0.2, dy: 0.2, e: 1.08, rx: 0.7, rk: 1.5, lx: 0.5, lk: 1.4, Lx: -2.6 }, x.c), "o"], ["d", mas({ sx: 0.45, g: 0.1, dy: -0.06, e: 1.1, rx: 0.25, rk: 0.3, lx: -0.9, lk: 1.5, hx: 0.35, Lx: -0.5, Lf: -0.6 }, x.d), "i"], ["a", mas({ sx: 0.5, g: 0.12, dy: -0.1, e: 1.08, rx: 0.3, rk: 0.3, lx: -0.95, lk: 1.6, hx: 0.4, Lx: -0.5, Lf: -0.6 }, x.a), "o"]];
/** Un gesto sin pegarle a nadie: llega, se queda y regresa. `t` = cuándo llega. */
const gesto = (c, d, a = d) => [["c", c, "o"], ["d", d, "i"], ["a", a, "o"]];

// ---------- Cada quien, cada golpe ----------
const COMUN = {
  agarra: ambos(0.8), tiraA: [["c", mas(carga, { v: -1.2, sy: -0.8, g: -0.2, e: 0.9 }), "o"], ["d", mas(paso, { v: 0.1, sy: 0.7, sx: 0.4, g: 0.35, dx: 0.3 }), "i"], ["a", mas(paso, { sy: 0.9, sx: 0.5, g: 0.42, dx: 0.35 }), "o"]],
  tiraB: [["c", mas({ sx: -0.5, e: 1.05, rx: -0.3, lx: 0.3, rk: 0.5, lk: 0.5 }), "o"], ["d", { sx: -1, g: -0.75, hx: -0.6, dy: 0.05, dx: -0.2, rx: 0.2, rk: 0.9, lx: -0.5, lk: 0.8 }, "i"], ["a", { sx: -1, g: -0.9, hx: -0.6, dx: -0.25, rx: 0, rk: 0.9, lx: -0.9, lk: 0.9 }, "o"]],
  parate: [["c", mas(bolita, { g: -1.2, dy: -0.3, e: 0.85 }), "o"], ["d", { g: -PI, dy: -0.3, v: 0, rz: -1.4, lz: 1.4, Rx: -3, Lx: -3 }, "i"], ["a", { g: -PI, dy: -0.3, v: TAU * 1.5, rz: -1.5, lz: 1.5, Rx: -3, Lx: -3 }, "l"], ["f", { g: -TAU, v: TAU * 2 }, "s"]], subeG: puñete(1.1),
};
const LUFFY = {
  j1: puñete(0.7), j2: puñete(0.75, -1), j3: ambos(1.05),
  // Una mano al piso y la pierna al cielo, de lado como acróbata
  arriba: [["c", mas(carga, { sx: 0.45, e: 0.76, Lx: 0.7, sy: 0.4, hx: -0.3 }), "o"], ["d", { g: -0.75, dy: -0.05, lx: -0.35, lk: 0.9, Lx: 2.3, Lz: 0.2, Rx: -0.6, Rz: -1.1, sx: -0.2, hx: -0.1, v: 0.25 }, "i"], ["a", { g: -1.25, dy: -0.02, dx: -0.2, lx: -0.55, lk: 1, Lx: 2.5, Lz: 0.2, Rx: -0.3, Rz: -1.3, sx: -0.3, hx: -0.2, v: 0.25 }, "o"], ["s", { g: -0.7, lx: -0.5, lk: 1.1, Lx: 1.8, e: 0.92, rx: -0.9, rk: 1 }, "s"]],
  barre: barrida(), fuerte: ambos(1.35, { c: { g: -0.38, dx: -0.3, e: 0.86, Rx: 1.3, Lx: 1.3, Rf: 0, Lf: 0, hy: 0 }, a: { lx: -0.9, lk: 0.8, rx: 0.85, g: 0.38 } }),
  // Parado de manos: la pierna sale recta para arriba
  cielo: [["c", mas(carga, { sx: 0.9, e: 0.7, g: 0.35, Rx: -1.2, Lx: -1.2, hx: -0.4 }), "o"], ["d", { g: PI * 0.72, dy: -0.18, Rx: -2.9, Lx: -2.9, lx: -0.6, lk: 1.4, sx: 0.1, hx: -0.5, v: 0.2 }, "i"], ["d+3", { g: PI, dy: -0.06, e: 1.1, Rx: -3, Lx: -3, lx: -0.9, lk: 1.8, hx: -0.5, v: 0.2 }, "o"], ["a", { g: PI * 1.03, dy: -0.04, e: 1.06, Rx: -3, Lx: -3, lx: -0.9, lk: 1.9, hx: -0.5, v: 0.2 }, "l"], ["s", mas(bolita, { g: TAU * 0.86, dy: 0.1 }), "l"], ["s+5", { g: TAU, e: 0.84, ...carga }, "o"], ["f", { g: TAU }, "s"]],
  vuelta: barrida(TAU), carrera: desliza(),
  giro: trompo(2, { d: { ...alas, rz: -0.9, lz: 0.9, rx: -0.2, lx: 0.2, g: 0.25 } }), frente: [["c", mas({ sy: -1.2, hy: 0.8, v: -0.6, rx: -0.8, rk: 1.2, lx: 0.3, lk: 1, Rx: 0.9, Rf: -1, Lx: -1.2, Lf: -0.8 }), "o"], ["d", { v: TAU, sy: 0.9, g: 0.5, dx: 0.2, rx: 0.8, rk: 0.4, lx: 0.3, lk: 0.9, Lx: 1, Lz: 0.5, hx: -0.4 }, "i"], ["a", { v: TAU, sy: 1.1, g: 0.62, dx: 0.28, rx: 0.9, rk: 0.4, lx: 0.4, lk: 0.9, Lx: 1.2, Lz: 0.5, hx: -0.5 }, "o"], ["f", { v: TAU }, "s"]],
  atras: coz(), techo: alcielo(1, { c: { ...bolita, e: 0.8 }, d: { rx: 0.3, lx: -0.9, lk: 1.4 }, a: { rx: 0.5, lx: -1, lk: 1.6 } }), pisa: clavado(),
  toca: puñete(1.25, 1, { c: { g: -0.3, dx: -0.28, e: 0.88 }, a: { g: 0.34 } }), metralla: [[0, mas(paso, { g: 0.2, sx: 0.25, dx: 0.1, hx: -0.2 }), "s"], ["f", mas(paso, { g: 0.24, sx: 0.3, dx: 0.14, hx: -0.2 }), "s"]],
  lado: ambos(1.2), llega: [[3, { g: 1.1, sx: -0.1, rx: 0.5, lx: 0.3, rk: 0.3, lk: 0.5, hx: -0.8, dy: 0.1, e: 1.08 }, "i"], [22, { g: 1.35, sx: -0.1, rx: 0.5, lx: 0.3, rk: 0.3, lk: 0.5, hx: -0.9, dy: 0.1, e: 1.1 }, "l"]],
  abajo: [[4, { sx: -0.2, hx: -0.1, Rz: -1.3, Lz: 1.3, rz: -0.5, lz: 0.5, v: -0.7, dy: 0.72 }, "b"], ["a", { sx: -0.15, hx: -0.05, Rz: -1.1, Lz: 1.1, rz: -0.55, lz: 0.55, v: -0.7, dy: 0.72 }, "s"]],
  sube: [["c", mas(carga, { sx: 0.7, e: 0.66, Rx: 0.6, Lx: 0.6, hx: -0.5 }), "o"], ["d", { e: 1.2, sx: -0.1, hx: -0.5, rx: 0.15, lx: 0.3, rk: 0.1, lk: 0.1 }, "i"], ["a", { e: 1.1, sx: -0.1, hx: -0.4, rx: 0.3, lx: -0.5, rk: 0.4, lk: 1.1 }, "o"]],
};
const ACE = {
  j1: puñete(0.65), j2: puñete(0.7, -1), j3: girada(1, { d: { dy: 0.14 } }), arriba: gancho(1, 1, { a: { v: 0.5 } }),
  barre: [["c", mas(carga, { sx: -0.1, Rx: -2, Rf: -0.5, e: 0.95, dy: 0.1, ...{ Lx: -0.8, Lf: -1 } }), "o"], ["d", { sx: 0.95, e: 0.7, dx: 0.24, lx: -1.1, lk: 1.7, rx: 0.5, rk: 1.5, hx: -0.5, Lx: 0.8, Lz: 0.5, sy: 0.5 }, "i"], ["a", { sx: 1.05, e: 0.68, dx: 0.28, lx: -1.1, lk: 1.7, rx: 0.5, rk: 1.5, hx: -0.6, Lx: 0.9, Lz: 0.5, sy: 0.6 }, "o"]],
  fuerte: puñete(1.45, 1, { c: { g: -0.36, dx: -0.34, e: 0.84, Rf: -1.4, Lx: -1.5, Lf: -0.1, Ly: 0 }, a: { g: 0.38, lx: -0.95, lk: 0.9, rx: 0.9, rk: 0.1, Lx: 0.9 } }),
  cielo: alcielo(1.3, { c: { sy: -0.6 }, d: { v: PI }, a: { v: TAU } }).concat([["f", { v: TAU }, "s"]]),
  vuelta: [["c", mas(carga, { sx: 0.6, e: 0.72, Rx: -1, Lx: -1, Rf: -1.5, Lf: -1.5, sy: -0.8 }), "o"], ["d", { e: 0.94, ...alas, rx: 0.3, lx: -0.3, v: PI * 0.6, hx: -0.2 }, "i"], ["a", { e: 1, Rz: -1.5, Lz: 1.5, rx: 0.3, lx: -0.3, v: TAU * 1.5, hx: -0.3 }, "o"], ["f", { v: TAU * 2 }, "s"]],
  carrera: derecha(1.25, { d: { g: -0.75, dy: 0.24, lx: 0.1, lk: 1.5 }, a: { g: -0.85, dy: 0.28, lx: 0.1, lk: 1.6 } }), giro: trompo(2, { d: { ...alas, rx: -0.5, rk: 1.3, lx: 0.2, lk: 0.5 } }, 0.3),
  frente: girada(1.05, { d: { g: -0.7, lx: -0.4, lk: 1.6 }, a: { g: -0.8, lx: -0.4, lk: 1.7 } }), atras: reves(-1), techo: marometa(1.5, 3.5, 0.35), pisa: clavado({ d: { Rx: 0.5, Lx: 0.5, Rz: -0.9, Lz: 0.9, g: TAU + 0.16 }, a: { Rx: 0.7, Lx: 0.7, Rz: -0.9, Lz: 0.9, g: TAU + 0.16 } }),
  toca: gesto({ sy: -0.3, Lx: 0.2, Lz: 0.9, Lf: -1.9, rx: 0.15, lx: -0.2, hx: 0.05 }, { sy: 0.35, v: 0.25, g: -0.1, dx: -0.04, Lx: 0.2, Lz: 1, Lf: -2, rx: 0.35, lx: -0.35, hz: 0.12 }, { sy: 0.3, v: 0.25, g: -0.16, dx: -0.1, Lx: 0.2, Lz: 1, Lf: -2, rx: 0.35, lx: -0.35, hz: 0.12 }),
  rafaga: [[0, mas(paso, { g: -0.06, v: 0.2, sx: 0.1 }), "s"], [6, mas(paso, { g: -0.16, v: 0.2, dx: -0.08, sx: 0.05 }), "o"], ["f", mas(paso, { g: -0.06, v: 0.2, sx: 0.1 }), "s"]],
  sopla: [[7, { v: -0.5, g: -0.12, hx: 0.12, hz: 0.18, Lz: 0.9, Lf: -2, rx: 0.1, lx: -0.5, lk: 0.5, sz: -0.1 }, "b"], [22, { v: -0.5, g: -0.14, hx: 0.05, hz: 0.2, Lz: 0.9, Lf: -2, rx: 0.1, lx: -0.5, lk: 0.5, sz: -0.1 }, "l"]],
  lado: [["c", mas(carga, { g: -0.3, sx: 0.4, e: 0.78, Rx: 0.8, Lx: 0.8 }), "o"], ["d", { g: 1.15, e: 1.14, hx: -0.8, Rx: 2.6, Lx: 2.6, rx: 0.3, lx: 0.5, dy: 0.12 }, "i"], ["a", { g: 1.25, e: 1.1, hx: -0.85, Rx: 2.7, Lx: 2.7, rx: 0.5, lx: 0.3, dy: 0.12 }, "l"], ["s", { g: 0.4, dy: 0.05, ...paso, ...alas }, "s"]],
  abajo: gesto({ sx: 0.3, e: 0.9, ...carga, hx: -0.2 }, { sx: -0.25, v: -0.5, hx: -0.25, rx: 0.3, lx: -0.3, dy: 0.04 }, { sx: -0.3, v: -0.5, hx: -0.3, rx: 0.3, lx: -0.3, dy: 0.06 }),
  sube: [["c", mas(carga, { sx: 0.6, e: 0.68, Rx: -0.6, Lx: -0.6 }), "o"], ["d", { e: 1.16, Rx: -2.9, Lx: 0.3, sx: -0.1, hx: -0.5, rx: 0.1, lx: -1.2, lk: 1.8 }, "i"], ["a", { v: TAU * 2, e: 1.08, Rx: -2.9, Lx: 0.4, Lz: 0.6, sx: -0.1, hx: -0.5, rx: 0.1, lx: -1.2, lk: 1.8 }, "l"], ["f", { v: TAU * 2 }, "s"]],
};
const MIHAWK = { // casi no se despeina: erguido, de un solo paso
  j1: tajo(0.75, 1), j2: tajo(0.75, -1), j3: tajo(1, 1, { c: { v: -0.4 } }), arriba: tajoArriba(0.9), barre: [["c", mas(carga, { sx: 0.35, e: 0.78, sy: -0.8, dx: -0.14 }), "o"], ["d", { lx: -1.35, lk: 1.3, rx: 1, rk: 0.3, e: 0.78, dx: 0.4, sx: 0.5, hx: -0.4, sy: 0.7, Lx: 0.9, Lz: 0.7 }, "i"], ["a", { lx: -1.4, lk: 1.35, rx: 1.05, rk: 0.3, e: 0.76, dx: 0.48, sx: 0.55, hx: -0.45, sy: 0.8, Lx: 1, Lz: 0.7 }, "o"]],
  fuerte: tajo(1.35, 1, { c: { sx: -0.35, hx: 0.1, Lx: -2.4, Lf: -0.5, e: 1.04 }, a: { sx: 0.75, e: 0.88, lx: -1, lk: 1 }, s: { sx: 0.7, e: 0.88, lx: -1, lk: 1 } }), cielo: tajoArriba(1.5, { c: { v: -0.4, e: 0.7 }, a: { v: TAU } }).slice(0, 3).concat([["f", { v: TAU }, "s"]]),
  vuelta: [["c", mas(carga, { sy: -1, sx: 0.3, e: 0.8 }), "o"], ["d", mas(paso, { sy: 0.3, e: 0.86, dx: 0.1, Lx: 0.4, Lz: 1 }), "i"], ["a", mas(paso, { v: TAU, sy: 0.3, e: 0.86, Lx: 0.4, Lz: 1.1 }), "s"], ["f", { v: TAU }, "s"]],
  carrera: tajo(1.1, 1, { d: { g: 0.3 }, a: { g: 0.36, rx: 1, lx: -1 } }), giro: [["c", { sy: -0.8, rx: -0.6, rk: 1, lx: 0.3, lk: 0.9 }, "o"], ["d", { g: 0.35, rx: -0.6, rk: 1.1, lx: 0.3, lk: 0.9, Lz: 1 }, "i"], ["a", { g: TAU, rx: -0.6, rk: 1.2, lx: 0.3, lk: 0.9, Lz: 1 }, "s"], ["f", { g: TAU }, "s"]],
  frente: tajo(1.1, 1, { c: { rx: -0.6, rk: 1.2, lx: 0.4, lk: 1, sx: -0.3 }, a: { rx: 0.7, rk: 0.7, lx: -0.8, lk: 1, g: 0.4 }, s: { rx: 0.6, rk: 0.7, lx: -0.7, lk: 1 } }), atras: reves(1, { d: { Lz: 0.8 }, a: { Lz: 0.9 } }), techo: tajoArriba(0.6, { c: { rx: -0.9, rk: 1.5, lx: -0.5, lk: 1.4, e: 0.84 } }), pisa: tajoAbajo(),
  toca: tajo(1, 1, { c: { Lx: -0.4 } }), corteG: [[14, { v: -0.5, sy: -1.1, hy: 0.8, sx: -0.3, g: -0.18, rx: 0.5, rk: 0.4, lx: -0.5, lk: 0.5, Lx: -1.6 }, "s"], [28, { v: -0.6, sy: -1.3, hy: 0.9, sx: -0.36, g: -0.24, dx: -0.16, rx: 0.5, rk: 0.6, lx: -0.5, lk: 0.7, Lx: -1.8 }, "l"], [33, mas(paso, { sy: 0.9, sx: 0.6, g: 0.3, dx: 0.45, lx: -1, lk: 1, Lx: 1, Lz: 0.9 }), "i"], [44, mas(paso, { sy: 1, sx: 0.65, g: 0.3, dx: 0.45, lx: -1, lk: 1, Lx: 1, Lz: 0.9 }), "o"]],
  lado: tajo(1, 1, { d: { g: 0.3 }, a: { g: 0.34 } }), lado2: tajo(1, -1, { d: { g: 0.2 }, a: { g: 0.3 } }), lado3: tajo(1.3, 1, { c: { v: -0.9 }, d: { v: TAU }, a: { v: TAU }, s: { v: TAU } }).concat([["f", { v: TAU }, "s"]]), lado3u: tajoArriba(1.3), lado3d: tajoAbajo({ d: { sx: 0.45, g: 0.1, dx: 0.2, e: 0.92 }, a: { sx: 0.55, g: 0.12, dx: 0.26, e: 0.86, hx: 0.1 } }),
  abajo: [[5, { v: -0.35, rx: 0.15, lx: -0.15, hx: 0.22, Lx: -0.9, Lf: -1.6, e: 1.02 }, "o"], [30, { v: -0.35, rx: 0.15, lx: -0.15, hx: 0.3, Lx: -0.9, Lf: -1.6, e: 1 }, "l"]], replica: tajo(1.4, 1, { d: { dx: 0.5 }, a: { dx: 0.62, g: 0.35 } }),
  sube: tajoArriba(1, { c: { e: 0.7 }, d: { e: 1.1 }, a: { e: 1.12, rx: 0.5, rk: 0.4 } }), agarra: puñete(0.6, -1), tiraA: COMUN.tiraA, parate: [["c", mas(carga, { e: 0.66, sx: 0.5 }), "o"], ["d", { e: 0.74, sx: 0.3, lx: -1, lk: 1.6, rx: 0.6, rk: 1.2 }, "i"], ["a", { e: 0.82, v: TAU, sx: 0.3, lx: -1, lk: 1.4, rx: 0.6, rk: 1 }, "s"], ["f", { v: TAU }, "s"]], subeG: tajo(1),
};
const CROCODILE = { // pesado: hombros grandes, pasos cortos, todo cae con su peso
  j1: puñete(0.85, -1, { c: { Lx: -1.6, Lf: -1.2 } }), j2: puñete(0.8), j3: gancho(0.5, -1, { a: { dy: 0.08, dx: 0.35 } }), arriba: gancho(0.9, -1), barre: [["c", mas(carga, { sx: -0.15, Rx: -2.4, Rf: -0.3, e: 0.96 }), "o"], ["d", { sx: 0.9, e: 0.72, lx: -1.2, lk: 1.8, rx: 0.4, rk: 1.6, hx: -0.6, Lx: 0.5, Lz: 0.4, dx: 0.1 }, "i"], [22, { sx: 0.95, e: 0.7, lx: -1.2, lk: 1.8, rx: 0.4, rk: 1.6, hx: -0.65, Lx: 0.5, Lz: 0.4, dx: 0.1 }, "s"]],
  fuerte: puñete(1.5, -1, { c: { v: -0.5, g: -0.34, dx: -0.32, e: 0.88, Lx: 0.9, Lf: -1.1 }, a: { g: 0.36, dx: 0.6, lx: -1, lk: 1 } }), cielo: alcielo(0.7), vuelta: [["c", mas(carga, { sx: 0.7, e: 0.68, Rx: -0.4, Lx: -0.4 }), "o"], ["d", { sx: 0.5, e: 0.72, ...alas, rx: 0.4, rk: 1, lx: -0.6, lk: 1.2, hx: -0.4 }, "i"], ["a", { sx: -0.1, e: 1, Rz: -1.6, Lz: 1.6, rx: 0.3, lx: -0.3, hx: -0.3 }, "o"]],
  carrera: [["c", mas(carga, { sy: 0.5, g: 0.1, e: 0.92 }), "o"], ["d", mas(paso, { g: 0.5, sy: 1.1, dx: 0.2, sx: 0.2, Rx: 0.3, Rf: -1.7, Lx: 0.3, Lf: -1.7, hx: -0.3, hy: -0.7 }), "i"], ["a", mas(paso, { g: 0.55, sy: 1.1, dx: 0.24, sx: 0.2, Rx: 0.3, Rf: -1.7, Lx: 0.3, Lf: -1.7, hx: -0.3, hy: -0.7, rx: -0.5, lx: 0.6 }), "l"]],
  giro: trompo(2.0, { d: { Rx: -1.3, Lx: -1.3, Rf: -1.9, Lf: -1.9, Ry: 0.7, Ly: -0.7, rx: -0.3, rk: 0.8, lx: 0.1, lk: 0.5 } }, 0), frente: puñete(1.2, -1, { c: { rx: -0.7, rk: 1.1, lx: 0.3, lk: 0.9, sx: -0.4, Lx: -2.7, Lf: -0.6 }, a: { sx: 0.6, g: 0.4, rx: 0.7, rk: 0.7, lx: -0.6, lk: 0.9 } }), atras: reves(1), techo: gancho(0.6, -1, { c: { rx: -0.9, rk: 1.5, lx: -0.5, lk: 1.4, e: 0.86 } }),
  pisa: clavado({ c: { g: 0 }, d: { Rx: -1.3, Lx: -1.3, Rf: -1.9, Lf: -1.9, Ry: 0.7, Ly: -0.7, hx: 0.45, Rz: 0, Lz: 0 }, a: { Rx: -1.3, Lx: -1.3, Rf: -1.9, Lf: -1.9, Ry: 0.7, Ly: -0.7, hx: 0.45, Rz: 0, Lz: 0 } }, 0),
  toca: [["c", { sx: -0.35, g: -0.14, Lx: 0.3, Lz: 0.5, rx: 0.4, lx: -0.4, lk: 0.5, e: 1.03 }, "o"], ["d", { sx: 1, g: 0.14, e: 0.72, dx: 0.2, lx: -1.3, lk: 1.8, rx: 0.7, rk: 1.5, hx: -0.7, Lx: 0.9, Lz: 0.5 }, "i"], [32, { sx: 1.05, g: 0.14, e: 0.7, dx: 0.22, lx: -1.3, lk: 1.8, rx: 0.7, rk: 1.5, hx: -0.75, Lx: 0.9, Lz: 0.5 }, "s"]],
  lado: puñete(1.3, -1), abajo: gesto({ sx: -0.4, hx: -0.1, e: 1.05, rx: 0.2, lx: -0.2 }, { sx: 0.7, e: 0.78, rx: 0.5, rk: 1.1, lx: -0.8, lk: 1.3, hx: -0.55, dx: 0.12 }, { sx: 0.75, e: 0.77, rx: 0.5, rk: 1.1, lx: -0.8, lk: 1.3, hx: -0.6, dx: 0.14 }),
  sube: [["c", mas(carga, { sx: 0.6, e: 0.7, Rx: -1.3, Lx: -1.3, Rf: -1.9, Lf: -1.9 }), "o"], ["d", { Rx: -1.3, Lx: -1.3, Rf: -1.9, Lf: -1.9, Ry: 0.7, Ly: -0.7, e: 1.1, hx: -0.3 }, "i"], ["a", { v: TAU * 3, Rx: -1.3, Lx: -1.3, Rf: -1.9, Lf: -1.9, Ry: 0.7, Ly: -0.7, e: 1.04, hx: -0.2 }, "l"], ["f", { v: TAU * 3 }, "s"]], agarra: puñete(0.9, -1),
};
const bolsa = { Lx: 0.15, Lz: 0.25, Lf: -0.9 }; // la otra mano, en la bolsa
const KIZARU = { // flojo, con una mano en la bolsa, y de pronto ya te pegó
  j1: derecha(0.7, { c: bolsa, d: { ...bolsa, Rx: 0.4, Rz: -0.3 }, a: { ...bolsa, Rx: 0.5, Rz: -0.3 } }), j2: derecha(0.95, { c: { rx: -2, ...bolsa }, d: { ...bolsa, Rx: 0.4, Rz: -0.3, g: -0.6 }, a: { ...bolsa, Rx: 0.4, Rz: -0.3, g: -0.7 } }), j3: girada(1.05, { d: { dy: 0.12 } }), arriba: marometa(1.55, 3.3, 0.55),
  barre: desliza({ d: { ...bolsa }, a: { ...bolsa } }), fuerte: derecha(1.5, { c: { rx: -2.1, rk: 2.3, g: 0.12, dx: -0.3, sx: 0.4, e: 0.88 }, d: { g: -0.95, dx: 0.4, dy: 0.12, lx: 0.5 }, a: { g: -1.05, dx: 0.5, dy: 0.14, lx: 0.55 } }), cielo: marometa(1.7, 3.1, 0.62, { a: { lx: 0, lk: 0.2, rz: -0.2 } }),
  vuelta: [["c", mas({ sx: 0.8, e: 0.7, Rx: -1.6, Lx: -1.6, rx: -0.5, rk: 1.5, lx: -0.5, lk: 1.5 }), "o"], ["d", { g: PI, dy: -0.28, Rx: -3, Lx: -3, rz: -1.45, lz: 1.45, v: 0 }, "i"], ["a", { g: PI, dy: -0.28, Rx: -3, Lx: -3, rz: -1.5, lz: 1.5, v: TAU * 1.5 }, "l"], ["s", mas(bolita, { g: TAU * 0.85, v: TAU * 2 }), "s"], ["f", { g: TAU, v: TAU * 2 }, "o"]],
  carrera: derecha(1.4, { d: { g: -1, dy: 0.22, lx: -0.7, lk: 1.7, ...bolsa }, a: { g: -1.08, dy: 0.24, lx: -0.7, lk: 1.8, ...bolsa } }), giro: trompo(2, { d: { rz: -1.35, lz: 1.35, Rx: -1, Rf: -1.6, Lx: -1, Lf: -1.6, g: 0.2 } }), frente: derecha(1.5, { c: { lx: -1.2, lk: 1.8 }, d: { g: -1.05, lx: -0.9, lk: 1.8 }, a: { g: -1.15, lx: -0.9, lk: 1.9 } }), atras: coz(1.05), techo: marometa(1.4, 3.7, 0.3),
  pisa: [["c", { rx: -2.6, rk: 0.3, lx: 0.1, lk: 0.8, g: -0.4, dy: 0.25, sx: 0.3, Rx: 0.6, Lx: 0.6, Rz: -0.6, Lz: 0.6 }, "o"], ["d", { g: -0.1, dy: -0.15, e: 1.1, lx: -1.5, lk: 2.2, Rx: 0.6, Lx: 0.6, Rz: -1, Lz: 1, hx: 0.4, sx: 0.1 }, "i"], ["a", { g: -0.06, dy: -0.2, e: 1.1, lx: -1.5, lk: 2.2, Rx: 0.8, Lx: 0.8, Rz: -1, Lz: 1, hx: 0.45, sx: 0.1 }, "o"]],
  toca: gesto({ ...bolsa, g: -0.05, rx: 0.1, lx: -0.1 }, { ...bolsa, g: -0.16, sy: 0.35, hz: 0.1, rx: 0.2, lx: -0.25, v: 0.15 }, { ...bolsa, g: -0.2, sy: 0.3, dx: -0.05, hz: 0.12, rx: 0.2, lx: -0.25, v: 0.15 }), lluvia: [[0, { sx: -0.35, hx: -0.35, v: -0.5, rx: 0.2, lx: -0.2, dy: 0.06 }, "s"], ["f", { sx: -0.4, hx: -0.4, v: -0.5, rx: 0.2, lx: -0.2, dy: 0.08 }, "s"]],
  lado: [[7, { e: 1.15, ...bolsa, Rx: -1, Rf: -1.5, hx: -0.1 }, "o"], [17, { e: 1.1, g: 0.3 }, "l"], [20, { e: 0.86, ...bolsa, ...carga }, "o"]], abajo: gesto({ ...bolsa, sy: 0.6 }, { Rx: 0.2, Rf: -0.9, sy: -0.5, g: -0.1, rx: 0.2, lx: -0.2, v: 0.1 }, { Rx: 0.2, Rf: -0.9, sy: -0.6, g: -0.12, rx: 0.2, lx: -0.2, v: 0.1 }),
  sube: [["c", mas(carga, { e: 0.72, sx: 0.5, hx: -0.4 }), "o"], ["d", { e: 1.15, ...alas, rx: 0.3, lx: -0.6, lk: 1 }, "i"], ["a", { e: 1.05, v: TAU, ...alas, rx: 0.3, lx: -0.6, lk: 1 }, "l"], ["f", { v: TAU }, "s"]], subeG: desliza(),
};
const gala = { Lz: 0.75, Lf: -2, Lx: 0.15 }; // la mano en la cintura
const HANCOCK = { // bailarina: espalda recta, piernas largas y la barbilla en alto
  j1: derecha(0.75, { c: gala, d: { ...gala, hx: -0.1 }, a: { ...gala, hx: -0.1 } }), j2: derecha(1, { c: { rx: -2.2, ...gala }, d: { ...gala, g: -0.65 }, a: { ...gala, g: -0.75 } }), j3: girada(1.05),
  // Parada de manos de ballet: una pierna al cielo y la otra abierta
  arriba: [["c", { rx: 0.5, rk: 1, lx: -0.1, lk: 0.6, e: 0.84, sx: 0.4, Rx: -0.6, Lx: -0.6 }, "o"], ["d", { g: -1.5, dy: 0.2, lx: -0.9, lk: 0, Rx: -2.9, Lx: -2.9, v: 0.15, hx: -0.3 }, "i"], ["a", { g: -2.95, dy: 0.1, lx: -1.5, lk: 0, Rx: -3, Lx: -3, v: 0.3, hx: -0.4, e: 1.06 }, "o"], ["s", { g: -TAU * 0.82, dy: 0.3, lx: -1.1, lk: 0.6, rx: -0.6, rk: 0.8, ...alas }, "l"], ["s+5", { g: -TAU, e: 0.86, ...carga, ...alas }, "o"], ["f", { g: -TAU }, "s"]],
  barre: [["c", { rx: -2.3, rk: 0.4, g: -0.3, dy: 0.12, e: 1.05, ...alas }, "o"], ["d", { g: 0.18, e: 0.84, dx: 0.22, lx: 0.5, lk: 1, sx: 0.3, ...alas, hx: -0.1 }, "i"], ["a", { g: 0.24, e: 0.8, dx: 0.28, lx: 0.6, lk: 1.2, sx: 0.35, Rx: 0.6, Lx: 0.6, Rz: -0.8, Lz: 0.8, hx: -0.1 }, "o"]],
  fuerte: girada(1.5, { c: { e: 0.84, dx: -0.3 }, d: { g: -0.9, dx: 0.42, dy: 0.1, ...alas }, a: { g: -1, dx: 0.5, dy: 0.12, ...alas } }), cielo: [["c", { ...bolita, e: 0.7 }, "o"], ["d", { g: -1.5, v: PI * 0.6, dy: 0.3, lx: -0.3, ...alas, e: 1.05 }, "i"], ["d+4", { g: -2.9, v: TAU, dy: 0.5, lx: 0.1, lk: 0.5, e: 1.1, Rz: -1.5, Lz: 1.5 }, "o"], ["a", { g: -3.05, v: TAU, dy: 0.55, lx: 0.1, lk: 0.5, e: 1.08, Rz: -1.5, Lz: 1.5 }, "l"], ["s", mas(bolita, { g: -TAU * 0.84, v: TAU, dy: 0.3 }), "l"], ["s+5", { g: -TAU, v: TAU, e: 0.84, ...carga, ...alas }, "o"], ["f", { g: -TAU, v: TAU }, "s"]],
  vuelta: [["c", { e: 0.78, sy: -0.8, rx: -0.4, rk: 1.6, lx: -0.4, lk: 1.2, Rx: -0.9, Rf: -1.5, Lx: -0.9, Lf: -1.5 }, "o"], ["d", { e: 0.9, g: -0.3, lx: -0.3, lk: 0.8, ...alas, v: 0.2 }, "i"], ["a", { e: 0.9, g: -0.1, lx: -0.3, lk: 0.8, Rz: -1.5, Lz: 1.5, v: TAU }, "s"], ["f", { v: TAU }, "s"]],
  carrera: derecha(1.35, { d: { g: -0.9, dy: 0.3, lx: 0.9, lk: 0.2, ...alas }, a: { g: -0.95, dy: 0.34, lx: 0.95, lk: 0.2, ...alas } }), giro: trompo(2, { d: { Rx: -2.8, Lx: -2.8, Rz: -0.3, Lz: 0.3, rx: -0.9, rk: 2, rz: -0.6, e: 1.1 } }, 0), frente: girada(1.3, { d: { g: -0.85, lx: 0.6, lk: 0.2, ...alas }, a: { g: -0.95, lx: 0.7, lk: 0.2, ...alas } }), atras: coz(1.05, { d: { ...alas, lx: -0.5, lk: 1.2 }, a: { ...alas, lx: -0.5, lk: 1.2 } }),
  techo: marometa(1.35, 3.6, 0.3, { d: { lx: 0.6, lk: 0 }, a: { lx: 0.5, lk: 0 } }), pisa: [["c-5", { rx: -1.2, rk: 1, g: -0.35, dy: 0.1, e: 0.92, ...alas }, "o"], ["d-3", { rx: -1.4, rk: 0.1, lx: -0.6, lk: 1.4, g: TAU * 0.62, dy: 0.32, ...alas }, "s"], ["d", { g: TAU * 0.97, dy: -0.12, lx: -1, lk: 2, ...alas, e: 1.1, hx: 0.3 }, "i"], ["a", { g: TAU, dy: -0.16, lx: -1, lk: 2.1, Rz: -1.5, Lz: 1.5, e: 1.1, hx: 0.35 }, "o"], ["f", { g: TAU }, "s"]],
  toca: gesto({ v: -0.5, hz: -0.15, sx: 0.1 }, { v: -0.3, g: 0.1, hz: 0.18, rx: -0.1, lx: 0.5, lk: 1.4, sx: 0.1 }, { v: -0.3, g: 0.14, hz: 0.22, rx: -0.1, lx: 0.6, lk: 1.6, sx: 0.12 }), flechas: [[12, { v: 0.2, sy: -0.4, rx: 0.3, lx: -0.35, hx: -0.05 }, "o"], [27, { v: 0.25, sy: -0.75, g: -0.16, dx: -0.1, rx: 0.4, lx: -0.45, hx: -0.1 }, "l"], [30, { v: 0.1, sy: 0.3, g: 0.12, dx: 0.1, rx: 0.5, lx: -0.5, lk: 0.3 }, "i"]],
  lado: [["c", { e: 0.74, ...carga, sx: 0.4 }, "o"], ["d", { g: -0.85, dy: 0.1, lx: -1, lk: 1.9, ...alas, v: 0.2, hx: 0.2 }, "i"], ["a", { g: -1.05, dy: 0.1, lx: -1, lk: 1.9, Rx: 0.8, Lx: 0.8, Rz: -0.9, Lz: 0.9, v: 0.2, hx: 0.25 }, "l"]], abajo: [["c", { v: -0.9, hz: -0.2, sx: -0.1, rx: 0.1 }, "o"], ["d", { v: -0.6, g: 0.16, sx: 0.15, hz: 0.25, lx: 0.5, lk: 1.5, dx: 0.1 }, "b"], ["a", { v: -0.6, g: 0.18, sx: 0.15, hz: 0.28, lx: 0.5, lk: 1.6, dx: 0.12 }, "l"]],
  sube: [["c", { e: 0.76, ...carga }, "o"], ["d", { rx: -1.5, rk: 1.5, lx: -1.5, lk: 1.2, lz: -0.2, ...gala, Rx: -0.4, Rf: -1.8, g: -0.12, hx: -0.15, v: -0.4, e: 1 }, "b"], ["f", { rx: -1.5, rk: 1.5, lx: -1.5, lk: 1.2, lz: -0.2, ...gala, Rx: -0.4, Rf: -1.8, g: -0.1, hx: -0.15, v: -0.4, e: 1 }, "l"]], subeG: derecha(1),
};
const muestra = { Lx: -0.3, Lz: 1.2, Lf: 0.2 }; // «¡damas y caballeros!»
const BUGGY = { // todo es un número de circo
  j1: puñete(0.6, 1, { d: muestra, a: muestra }), j2: puñete(0.6, -1), j3: ambos(0.9, { d: { hz: 0.15 } }), arriba: [["c", mas(carga, { e: 0.78, sx: 0.4, hx: -0.5 }), "o"], ["d", { g: -0.16, sx: -0.3, hx: -0.6, lx: -0.9, lk: 1.4, ...muestra, e: 1.06 }, "i"], ["a", { g: -0.24, sx: -0.4, hx: -0.7, lx: -1, lk: 1.5, ...muestra, e: 1.1, dy: 0.1 }, "o"]],
  barre: gesto({ e: 0.9, ...alas }, { v: -0.4, hx: 0.4, sx: 0.3, Rz: -0.8, Lz: 0.8, Rf: -1.6, Lf: -1.6 }), fuerte: puñete(1.3, 1, { c: { Lx: -1.57, Lf: 0, Ly: 0 }, d: muestra, a: { ...muestra, g: -0.2, dx: 0.1 } }), cielo: alcielo(1.1, { a: { lx: -1, lk: 1.5 } }),
  vuelta: [["c", mas(carga, { e: 0.66, sx: 0.5 }), "o"], ["d", { e: 0.72, hx: -0.3 }, "i"], ["a", { e: 0.9, hx: -0.4, v: TAU }, "l"], ["f", { v: TAU }, "s"]], carrera: [["c", { sx: -0.3, hx: -0.4 }, "o"], ["d", { sx: 0.3, g: 0.2, Rx: 1.2, Lx: 1.2, ...paso }, "i"], ["a", { sx: 0.35, g: 0.25, Rx: 1.3, Lx: 1.3, rx: -0.6, lx: 0.6 }, "l"]],
  giro: trompo(1, { d: { ...alas } }, 0), frente: puñete(1, 1, { c: { rx: -0.7, rk: 1.2, lx: 0.4, lk: 0.9 }, d: muestra, a: { ...muestra, rx: 0.6, rk: 0.8, lx: -0.5, lk: 1 } }), atras: coz(0.9), techo: [["c", { ...bolita, e: 0.84 }, "o"], ["d", { sx: -0.1, ...alas, rx: -0.3, rk: 0.8, lx: 0.2, lk: 0.6 }, "i"], ["a", { sx: -0.2, Rz: -1.5, Lz: 1.5, rx: -0.3, rk: 0.8, lx: 0.2, lk: 0.6 }, "o"]], pisa: clavado({ c: { g: 0 }, d: { Rx: -1, Lx: -1, Rf: -1.8, Lf: -1.8, hx: 0.5 }, a: { Rx: -1, Lx: -1, Rf: -1.8, Lf: -1.8, hx: 0.5 } }, 0),
  toca: puñete(1.1, 1, { d: muestra, a: muestra }), cuchillos: [[10, mas(carga, { Rx: -1.2, Rf: -1.8, sy: 0.9, hy: -0.5, g: -0.12 }), "o"], [18, mas(carga, { Rx: -1.2, Rf: -1.8, sy: 1, hy: -0.6, g: -0.18 }), "l"], [22, mas(paso, { Rx: 0.8, Rz: -0.8, sy: -0.8, hy: 0.4, g: 0.2, dx: 0.3 }), "i"], [32, mas(paso, { Rx: 0.9, Rz: -0.9, sy: -0.9, hy: 0.4, g: 0.22, dx: 0.32 }), "o"]], llama: gesto({ sx: -0.2 }, { sy: -0.3, hz: 0.15, g: -0.1, lx: -0.3 }),
  lado: [[8, { rx: -1.45, rk: 1.3, lx: -1.45, lk: 1.3, sx: 0.1, Rx: -1.2, Rf: -0.6, Lx: -2.6, e: 1, dy: -0.2 }, "o"], ["f", { rx: -1.45, rk: 1.3, lx: -1.45, lk: 1.3, sx: 0.1, Rx: -1.2, Rf: -0.6, Lx: -2.7, e: 1, dy: -0.2 }, "l"]], abajo: gesto({ sy: -0.6, hy: 0.5, sx: -0.1, Lx: -0.9, Lf: -1.8 }, { sx: 0.35, sy: 0.3, hx: -0.1, Lx: -0.6, Lf: -2, lx: -0.5, lk: 0.6, rx: 0.4 }),
  sube: [["c", { e: 0.76, ...carga }, "o"], ["d", { ...alas, e: 1.1, hx: -0.4 }, "i"], ["a", { Rz: -1.5, Lz: 1.5, hx: -0.3, v: TAU * 2, rx: -0.3, lx: 0.3 }, "l"], ["f", { v: TAU * 2 }, "s"]],
};
const BARBA = { // una montaña: planta los pies y lo demás se mueve
  j1: puñete(0.9), j2: puñete(0.95, -1), j3: tajo(1.1), arriba: tajoArriba(0.6), barre: [["c", { lx: -1.7, lk: 1.5, rx: 0.1, rk: 0.3, sx: -0.25, g: -0.16, e: 1.05, ...alas }, "o"], ["d", { lx: -0.5, lk: 0.5, rx: 0.4, rk: 0.5, e: 0.76, sx: 0.5, hx: -0.4, Rx: 0.6, Lx: 0.6, Rz: -0.6, Lz: 0.6 }, "i"], ["a", { lx: -0.5, lk: 0.5, rx: 0.4, rk: 0.5, e: 0.74, sx: 0.5, hx: -0.4, Rx: 0.6, Lx: 0.6, Rz: -0.7, Lz: 0.7 }, "o"]],
  fuerte: puñete(1.5, 1, { c: { v: -0.4, e: 0.88, g: -0.3 }, a: { lx: -1, lk: 0.9, rx: 0.9, g: 0.36 } }), cielo: gancho(0.35, -1, { c: { e: 0.74 }, a: { e: 1.12, lx: -0.3, lk: 0.4 } }), vuelta: MIHAWK.vuelta, carrera: CROCODILE.carrera, giro: [["c", { sy: -0.8, rx: -0.6, rk: 1, lx: 0.3, lk: 0.9 }, "o"], ["d", { rx: -0.4, rk: 0.9, lx: 0.3, lk: 0.9, v: 0.2, Lz: 1 }, "i"], ["a", { rx: -0.4, rk: 0.9, lx: 0.3, lk: 0.9, v: TAU, Lz: 1 }, "s"], ["f", { v: TAU }, "s"]],
  frente: MIHAWK.frente, atras: reves(-1), techo: gancho(0.45, 1, { c: { rx: -0.9, rk: 1.5, lx: -0.5, lk: 1.4, e: 0.86 } }), pisa: clavado({ c: { g: 0, e: 0.84 }, d: { Rx: -2.5, Lx: -2.5, Rz: -0.6, Lz: 0.6, hx: 0.5 }, a: { Rx: -2.2, Lx: -2.2, Rz: -0.8, Lz: 0.8, hx: 0.5 } }, 0),
  toca: puñete(1.3, 1, { c: { v: -0.3 } }), grietaG: [[18, { v: -0.2, ...alas, sx: -0.35, e: 1.04, rx: 0.5, lx: -0.5, rk: 0.3, lk: 0.3, g: -0.16, hx: 0.1 }, "s"], [33, { v: -0.2, Rz: -1.5, Lz: 1.5, sx: -0.45, e: 0.96, rx: 0.5, lx: -0.5, rk: 0.6, lk: 0.6, g: -0.24, dx: -0.2, hx: 0.15 }, "l"], [37, mas(paso, { sx: 0.5, g: 0.3, dx: 0.4, e: 0.92, hx: -0.4 }), "i"], [52, mas(paso, { sx: 0.55, g: 0.32, dx: 0.42, e: 0.9, hx: -0.4 }), "o"]],
  lado: [[12, { sx: -0.2, sy: -0.9, g: -0.2, rx: 0.4, rk: 0.4, lx: -0.5, lk: 0.5, v: -0.3, dx: -0.1 }, "o"], [18, { sx: -0.1, sy: -1, g: -0.24, rx: 0.4, rk: 0.6, lx: -0.5, lk: 0.7, v: -0.3, dx: -0.14, e: 0.94 }, "s"], [34, mas(paso, { sx: 0.5, sy: 0.8, g: 0.3, dx: 0.3, e: 0.9, hx: -0.3 }), "s"]],
  abajo: [["c", { sx: -0.5, e: 1.1, Rx: -2.8, Lx: -2.8, Rf: -0.5, Lf: -0.5, hx: 0.2, rx: 0.2, lx: -0.2, dy: 0.06 }, "s"], ["d", { sx: 1.1, e: 0.68, Rx: -0.9, Lx: -0.9, hx: -0.5, rx: 0.5, rk: 1.5, lx: -1.2, lk: 1.7, dx: 0.1 }, "i"], [44, { sx: 1.1, e: 0.68, Rx: -0.9, Lx: -0.9, hx: -0.5, rx: 0.5, rk: 1.5, lx: -1.2, lk: 1.7, dx: 0.1 }, "s"]], sube: [["c", { ...carga, sx: 0.5, e: 0.7, Rx: -0.9, Lx: -0.9, Rf: -1.6, Lf: -1.6 }, "o"], ["d", { Rz: -1.6, Lz: 1.6, sx: -0.3, e: 1.1, hx: -0.4, rx: 0.3, lx: -0.5, lk: 0.9 }, "i"], ["a", { Rz: -1.7, Lz: 1.7, sx: -0.35, e: 1.08, hx: -0.4, rx: 0.3, lx: -0.6, lk: 1 }, "o"]], agarra: puñete(0.8),
};
const TABLA = { luffy: LUFFY, ace: ACE, mihawk: MIHAWK, crocodile: CROCODILE, kizaru: KIZARU, hancock: HANCOCK, buggy: BUGGY, barbablanca: BARBA };

// ---------- Cuando no pega ----------
/** Cómo se para cada quien y qué tanto respira. */
const PARADO = {
  luffy: [{ rx: 0.28, rk: 0.2, lx: -0.32, lk: 0.35, Rx: -0.7, Rf: -1.5, Lx: -1.1, Lf: -1.4, sx: 0.12, sy: 0.15, e: 0.98 }, 0.2], ace: [{ rx: 0.2, lx: -0.25, lk: 0.2, Rx: -0.5, Rf: -1.3, Lx: -0.9, Lf: -1.2, sy: 0.25, hz: 0.06, g: -0.04 }, 0.15], mihawk: [{ rx: 0.12, lx: -0.12, Rx: -1, Rf: -2, Lx: -1, Lf: -2, Ry: 0.5, Ly: -0.5, hx: -0.06, v: -0.1 }, 0.06],
  crocodile: [{ rx: 0.18, lx: -0.18, rz: -0.08, lz: 0.08, Rz: -0.2, Lx: -0.5, Lf: -1.2, hx: -0.08, sx: -0.06, v: -0.15 }, 0.07], kizaru: [{ rx: 0.08, lx: -0.2, lk: 0.15, ...bolsa, Rx: 0.15, Rz: -0.25, Rf: -0.9, g: -0.07, hz: 0.07, sz: 0.05, v: -0.15 }, 0.07], hancock: [{ rx: 0.05, lx: -0.3, lk: 0.35, ...gala, Rx: 0.1, Rz: -0.25, hx: -0.14, sx: -0.1, v: -0.2 }, 0.08],
  buggy: [{ rx: 0.2, lx: -0.25, lk: 0.25, Rz: -0.95, Rf: -1.1, Lz: 0.95, Lf: -1.1, hx: -0.08, sx: -0.06, v: -0.25 }, 0.22], barbablanca: [{ rx: 0.24, lx: -0.24, rz: -0.12, lz: 0.12, Rx: -0.2, Rz: -0.35, Rf: -0.7, Lx: -0.2, Lz: 0.35, Lf: -0.7, sx: -0.04, v: -0.1 }, 0.07],
};
/** Subiendo y cayendo. */
const AIRE = {
  luffy: [{ Rx: -2.4, Lx: 0.5, Lz: 0.5, rx: 0.3, rk: 0.5, lx: -1.2, lk: 1.4, g: 0.1 }, { Rz: -1.7, Lz: 1.7, rx: -0.5, rk: 0.7, lx: 0.2, lk: 0.5, hx: 0.15 }], ace: [{ Rx: 0.5, Lx: -0.9, Lf: -1, rx: 0.4, rk: 0.7, lx: -1.1, lk: 1.5, g: 0.14 }, { Rz: -1.2, Lz: 1.3, rx: -0.3, rk: 0.6, lx: 0.15, lk: 0.7, hx: 0.15 }], mihawk: [{ Rx: 0.3, Lx: 0.3, rx: 0.2, rk: 0.4, lx: -0.5, lk: 0.9, g: 0.08 }, { Rx: 0.3, Lx: 0.3, Rz: -0.5, Lz: 0.5, rx: -0.15, rk: 0.4, lx: 0.1, lk: 0.3, hx: 0.12 }],
  crocodile: [{ Rx: 0.5, Lx: 0.3, rx: 0.1, rk: 0.6, lx: -0.5, lk: 0.9 }, { Rz: -0.9, Lz: 0.9, rx: -0.2, rk: 0.5, lx: 0.1, lk: 0.4, hx: 0.12 }], kizaru: [{ ...bolsa, Rx: 0.6, rx: 0.4, rk: 0.3, lx: -0.8, lk: 1.2, g: -0.1 }, { ...bolsa, Rz: -0.9, rx: -0.5, rk: 0.5, lx: 0.1, lk: 0.2, g: -0.12, hx: 0.12 }], hancock: [{ Rz: -1, Lz: 1, Rx: 0.5, Lx: 0.5, rx: 0.5, rk: 0.1, lx: -0.7, lk: 1.5, hx: -0.1 }, { Rz: -1.5, Lz: 1.5, rx: 0.15, lx: -0.3, lk: 0.9, hx: 0.05 }],
  buggy: [{ Rx: -2.5, Lx: -2.5, Rz: -0.5, Lz: 0.5, rx: -0.5, rk: 1.1, lx: 0.3, lk: 0.9 }, { Rz: -1.8, Lz: 1.8, rz: -0.5, lz: 0.5, rk: 0.6, lk: 0.6, hx: 0.2 }], barbablanca: [{ Rx: 0.4, Lx: 0.4, Rz: -0.5, Lz: 0.5, rx: 0.1, rk: 0.7, lx: -0.5, lk: 0.9 }, { Rz: -1, Lz: 1, rx: -0.3, rk: 0.6, lx: -0.1, lk: 0.5, hx: 0.15 }],
};
const QUIETO = Object.fromEntries(Object.entries({
  prep: { ...carga, e: 0.76, sx: 0.4, Rx: 0.7, Lx: 0.7, hx: -0.2 }, aterriza: { ...carga, e: 0.76, sx: 0.35, Rz: -0.8, Lz: 0.8, hx: -0.1 }, agacha: { e: 0.72, sx: 0.4, rx: -0.4, rk: 1.4, lx: -0.7, lk: 1.5, Rx: -0.9, Rf: -1.3, Lx: -1, Lf: -1.3, hx: -0.25 },
  cae: { g: 0.35, sx: -0.3, Rx: -2.5, Lx: -2.5, Rz: -0.5, Lz: 0.5, rx: 0.3, rk: 0.6, lx: -0.3, lk: 0.7, hx: 0.3 }, escudo: { e: 0.9, sx: 0.35, Rx: -1.3, Rf: -1.9, Lx: -1.3, Lf: -1.9, Ry: 0.5, Ly: -0.5, rx: 0.3, rk: 0.7, lx: -0.4, lk: 0.7, hx: 0.15 }, tiene: mas(paso, { sx: 0.1, g: -0.05, Rx: -1.4, Lx: -1.4 }), bola: { ...bolita }, para: { ...carga, e: 0.84, sx: 0.5, rk: 1.2, lk: 1.3 }, orilla: { sx: -0.1, rx: -0.5, rk: 0.9, lx: -0.15, lk: 0.5, hx: -0.35 },
  vuela: { sx: -0.45, hx: -0.5, Rx: -1.7, Lx: -1.5, Rz: -0.6, Lz: 0.6, rx: -0.9, rk: 0.3, lx: -1.2, lk: 0.7 }, mareado: { sz: 0.22, hz: -0.35, hx: 0.2, Rz: -0.3, Lz: 0.3, rk: 0.4, lk: 0.5, rx: -0.1, lx: -0.1, e: 0.95 }, piedra: { sx: -0.15, hx: -0.15, Rz: -0.9, Lz: 0.9, Rf: -0.9, Lf: -0.9, rx: 0.2, lx: -0.2 },
}).map(([k, o]) => [k, lista(o)]));
const DE_PIE = Object.fromEntries(Object.entries(PARADO).map(([k, [o, r]]) => [k, [lista(o), r]])), POR_AIRE = Object.fromEntries(Object.entries(AIRE).map(([k, [a, b]]) => [k, [lista(a), lista({ ...b, rx: (b.rx ?? 0) - 0.3, lx: (b.lx ?? 0) + 0.3, rz: (b.rz ?? 0) - 0.22, lz: (b.lz ?? 0) + 0.22 })]]));

// ---------- Los tiempos ----------
const hechas = new Map(), nada = ceros();
/** Cuándo pasa cada cosa de un golpe. */
function marcas(G) { const d = G.de ?? G.suelta ?? G.tira?.[0] ?? G.rayo ?? G.llama ?? Math.round(G.t * 0.35), a = Math.max(d + 2, G.a ?? d + 4), c = G.carga ?? Math.max(2, Math.round(d * 0.62)); return { c: Math.min(c, d - 1), d, a, s: Math.round(a + (G.t - a) * 0.4), f: G.t }; }
function claves(q, a, G, base) {
  const id = `${q}|${a}|${base === nada}`; let L = hechas.get(id); if (L) return L; const M = marcas(G), T = TABLA[q]?.[a] ?? COMUN[a] ?? gesto({ ...carga }, { ...paso });
  L = T.map(([w, o, e = "s"]) => { let t = w; if (typeof w === "string") { const m = /^([cdasf])([+-]\d+)?$/.exec(w); t = M[m[1]] + Number(m[2] ?? 0); } const v = lista(o); return { t, v, e: LLEGA[e] }; }).sort((x, y) => x.t - y.t);
  const fin = L.at(-1); if (fin.t < G.t - 1) { const v = Float32Array.from(base); v[IG] += Math.round(fin.v[IG] / TAU) * TAU; v[IV] += Math.round(fin.v[IV] / TAU) * TAU; L.push({ t: G.t, v, e: LLEGA.s }); } else if (base !== nada) { for (let i = 0; i < N; i++) if (i !== IG && i !== IV) fin.v[i] = base[i]; else fin.v[i] += base[i]; }
  hechas.set(id, L); return L;
}
/** Qué tan extendido va el brazo o la pierna que pega (0 = como lo trae el cuerpo, 1 = justo donde pega). */
export function estirado(G, t) { const M = marcas(G), ini = G.carga ? G.carga : M.c, vuelve = Math.max(5, (G.t - M.a) * 0.42); return t <= ini ? 0 : t < M.d ? LLEGA.i(clamp((t - ini) / Math.max(1, M.d - ini))) : t <= M.a + 1 ? 1 : 1 - LLEGA.s(clamp((t - M.a - 1) / vuelve)); }

const sal = new Float32Array(N), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), sp = new THREE.Quaternion(), EX = new THREE.Vector3(1, 0, 0), EY = new THREE.Vector3(0, 1, 0), EZ = new THREE.Vector3(0, 0, 1), cur = new THREE.Vector3();
const giraHueso = (g, h, e, a) => { q0.identity(); for (let o = h.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); sp.setFromAxisAngle(e, a); h.quaternion.premultiply(q1.copy(q0).invert().multiply(sp).multiply(q0)); };
const I = Object.fromEntries(CANALES.map((k, i) => [k, i]));
/** El cuerpo de un peleador: lleva su pose y pasa de una a otra sin brincos. `zurdo` = nunca cambia de mano al voltear (Crocodile y su garfio). */
export function crearCuerpo(g, q, { zurdo = false } = {}) {
  const c = ceros(), huesos = Object.values(g.bones), guardado = huesos.map((h) => ({ h, q: h.quaternion.clone(), p: h.position.clone() })), pata = {}; for (const l of ["L", "R"]) pata[l] = { shin: g.bones[`shin${l}`]?.position.y ?? 0.153, foot: g.bones[`foot${l}`]?.position.y ?? 0.24 };
  let nuevo = true, respira = Math.random() * 6, puesto = false;
  const me = {
    c, /** ¿Su mano derecha es la de cerca? */ cerca: (f) => (zurdo || f > 0 ? "R" : "L"), lejos: (f) => (zurdo || f > 0 ? "L" : "R"),
    limpia() { nuevo = true; },
    /** Regresa cada hueso a como lo dejó la animación: va antes de `g.update`. */
    antes() { if (puesto) for (const s of guardado) { s.h.quaternion.copy(s.q); s.h.position.copy(s.p); } puesto = false; },
    /** La pose de este cuadro. `G` = el golpe, `que` = qué está haciendo si no pega, `m` = { g, v } giros que van aparte. */
    mueve(p, G, que, dt, m = null, rapido = 30) {
      let T = null; respira += dt; const [pie, aire] = [DE_PIE[q] ?? DE_PIE.luffy, POR_AIRE[q] ?? POR_AIRE.luffy];
      if (G) { const enAire = p.pis < 0, L = claves(q, p.a, G, enAire ? nada : pie[0]), t = p.t; let i = 0; while (i < L.length && t > L[i].t) i++; if (i >= L.length) sal.set(L.at(-1).v); else { const b = L[i], a = L[i - 1], t0 = a?.t ?? 0, k = b.e(clamp((t - t0) / Math.max(1, b.t - t0))), de = a?.v ?? (enAire ? nada : pie[0]); for (let j = 0; j < N; j++) sal[j] = de[j] + (b.v[j] - de[j]) * k; } T = sal; rapido = 62; }
      else if (que === "pie") { sal.set(pie[0]); const s = Math.sin(respira * 4.2), k = pie[1]; sal[I.e] += s * 0.1 * k; sal[I.sx] += s * 0.16 * k; sal[I.hx] -= s * 0.16 * k; sal[I.Rx] += s * 0.4 * k; sal[I.Lx] += Math.sin(respira * 4.2 + 0.5) * 0.4 * k; sal[I.rk] += (1 - s) * 0.5 * k; sal[I.lk] += (1 - s) * 0.5 * k; T = sal; rapido = 15; }
      else if (que === "corre") { sal.set(nada); sal[I.g] = 0.16; sal[I.sx] = 0.14; sal[I.hx] = -0.2; if (q === "kizaru" || q === "mihawk") { sal[I.Lx] = 0.2; sal[I.Lf] = -0.7; } T = sal; rapido = 16; }
      else if (que === "nada") { sal.set(nada); T = sal; rapido = 14; }
      else if (que === "aire") { const k = clamp(0.5 - p.vy * 5); for (let j = 0; j < N; j++) sal[j] = aire[0][j] + (aire[1][j] - aire[0][j]) * k; sal[I.e] = 1 + clamp(Math.abs(p.vy) * 0.3, 0, 0.08); sal[IG] += clamp(p.vx * p.f * 1.3, -0.22, 0.22); T = sal; rapido = 18; }
      else { sal.set(QUIETO[que] ?? nada); T = sal; }
      if (m) { sal[IG] = m.g ?? sal[IG]; if (m.v !== undefined) sal[IV] = m.v; if (m.e) sal[IE] = m.e; if (m.dy) sal[I.dy] += m.dy; }
      for (const j of [IG, IV]) { while (c[j] - T[j] > PI) c[j] -= TAU; while (c[j] - T[j] < -PI) c[j] += TAU; }
      const k = nuevo ? 1 : 1 - Math.exp(-dt * rapido), kg = m?.ya ? 1 : k; for (let j = 0; j < N; j++) c[j] += (T[j] - c[j]) * (j === IG || j === IV ? kg : k); nuevo = false; return c;
    },
    /** Pone la pose en los huesos (después de `g.update`). */
    pon(f) {
      for (const s of guardado) { s.q.copy(s.h.quaternion); s.p.copy(s.h.position); } puesto = true; const B = g.bones, C = me.cerca(f), D = me.lejos(f), s = C === "R" ? 1 : -1, G = (h, e, a) => h && Math.abs(a) > 0.002 && giraHueso(g, h, e, a);
      G(B.spine, EX, c[I.sx] * 0.6); G(B.chest, EX, c[I.sx] * 0.4); G(B.spine, EY, c[I.sy] * 0.5 * s); G(B.chest, EY, c[I.sy] * 0.5 * s); G(B.spine, EZ, c[I.sz] * s); G(B.head, EX, c[I.hx]); G(B.head, EY, c[I.hy] * s); G(B.head, EZ, c[I.hz] * s);
      for (const [l, a, z] of [[C, "R", 1], [D, "L", 1]]) { const up = B[`upper${l}`], fo = B[`fore${l}`]; G(fo, EX, c[I[`${a}f`]]); G(up, EX, c[I[`${a}x`]]); G(up, EY, c[I[`${a}y`]] * s * z); G(up, EZ, c[I[`${a}z`]] * s * z); }
      for (const [l, a] of [[C, "r"], [D, "l"]]) { const th = B[`thigh${l}`], sh = B[`shin${l}`]; G(sh, EX, c[I[`${a}k`]]); G(th, EX, c[I[`${a}x`]]); G(th, EZ, c[I[`${a}z`]] * s); G(B[`foot${l}`], EX, c[I[`${a}t`]]); }
    },
    /** La pierna que pega: apunta a `a` (en el mundo) y se alarga hasta `max`. `k` = cuánto caso le hace. Regresa cuánto se alargó y deja en `rodilla` y `tobillo` dónde quedaron. */
    patea(l, a, k, max, rodilla, tobillo, gordo = 1, punta = 0.75) {
      const th = g.bones[`thigh${l}`], sh = g.bones[`shin${l}`], fo = g.bones[`foot${l}`]; th.getWorldPosition(cur); const dx = a.x - cur.x, dy = a.y - cur.y, dz = a.z - cur.z, L = Math.hypot(dx, dy, dz) || 1, dir = new THREE.Vector3(dx, dy, dz).divideScalar(L), nat = pata[l].shin + pata[l].foot, largo = Math.min(max, Math.max(nat, L - 0.1));
      const wq = th.getWorldQuaternion(new THREE.Quaternion()), eje = new THREE.Vector3(0, 1, 0).applyQuaternion(wq), d = new THREE.Quaternion().setFromUnitVectors(eje, dir), pq = th.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); q1.identity().slerp(d, k); th.quaternion.copy(pq.multiply(q1.multiply(wq)));
      sh.quaternion.slerp(q0.identity(), k); fo.quaternion.multiply(q1.setFromAxisAngle(EX, punta * k)); const mas = (largo - nat) * k; sh.position.y = pata[l].shin + mas * 0.12; fo.position.y = pata[l].foot + mas * 0.88; const z = 1 + (gordo - 1) * k; fo.scale.setScalar(z); th.updateWorldMatrix(true, true); sh.getWorldPosition(rodilla); fo.getWorldPosition(tobillo); return mas;
    },
    sueltaPata(l) { g.bones[`foot${l}`]?.scale.setScalar(1); },
  };
  return me;
}

// ---------- La estela: por donde va pegando ----------
const TINTES = { filo: ["#f2fff9", "#8ff5cf", "#17795a"], aire: ["#ffffff", "#d9f3ff", "#5cb2e6"], haki: ["#ffe9e0", "#e0442e", "#2a1020"], fuego: ["#fff6c0", "#ffae2a", "#e23c12"], arena: ["#fff1c8", "#e3bb70", "#8d6430"], brilla: ["#ffffff", "#ffe556", "#ffab00"], amor: ["#ffffff", "#ffa6c4", "#e8326e"], sismo: ["#ffffff", "#cdf0ff", "#4f97d8"] };
const VS = "attribute vec2 w;varying vec2 k;void main(){k=w;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}";
/** Trazo de pincel: cabeza redonda, orilla de color, centro claro y la cola deshecha en rayas. */
const FS = `uniform vec3 a,b,c;uniform float borra,t,fuego;varying vec2 k;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){float u=k.x,v=abs(k.y);float r=n(vec2(u*mix(2.2,5.,fuego)+t*mix(3.,9.,fuego),k.y*mix(5.5,3.2,fuego)+7.));float come=u*1.05+borra*1.25+v*v*mix(.22,.5,fuego)+(r-.5)*mix(.75,.95,fuego);float q=1.-come;if(q<.1)discard;vec3 o=q>.62?a:q>.36?b:c;gl_FragColor=vec4(o,min(1.,(q-.1)*9.)*mix(.94,1.,fuego));
#include <colorspace_fragment>
}`;
export function crearEstelas(scene, cuantas = 3) {
  const S = 22, hojas = Array.from({ length: cuantas }, () => { const g = new THREE.BufferGeometry(), pos = new Float32Array((S + 1) * 9), w = new Float32Array((S + 1) * 6), idx = []; for (let i = 0; i <= S; i++) for (let j = 0; j < 3; j++) { w[(i * 3 + j) * 2] = i / S; w[(i * 3 + j) * 2 + 1] = j - 1; } for (let i = 0; i < S; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("w", new THREE.BufferAttribute(w, 2)); g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() }, borra: { value: 0 }, t: { value: 0 }, fuego: { value: 0 } }, vertexShader: VS, fragmentShader: FS })); m.frustumCulled = false; m.visible = false; m.renderOrder = 5; scene.add(m); return { m, pos, g, tinte: "" }; });
  const P = Array.from({ length: S + 1 }, () => [0, 0, 0]);
  return {
    apaga() { for (const h of hojas) h.m.visible = false; }, quita(i) { hojas[i].m.visible = false; }, todas: hojas.map((h) => h.m),
    /** `donde(u)` (0 la cabeza … 1 la cola) = [x, y, z] en el mundo · `r` = medio ancho · `borra` 0–1. */
    pinta(i, donde, r, tinte, borra, t, z = 0) {
      const h = hojas[i]; if (!h || borra >= 1) { if (h) h.m.visible = false; return; } for (let k = 0; k <= S; k++) P[k] = donde(k / S); let largo = 0; for (let k = 1; k <= S; k++) largo += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); if (largo < r * 0.5) { h.m.visible = false; return; }
      let nx = 0, ny = 1; for (let k = 0; k <= S; k++) { const a = P[Math.max(0, k - 1)], b = P[Math.min(S, k + 1)], dx = a[0] - b[0], dy = a[1] - b[1], L = Math.hypot(dx, dy); if (L > 1e-4) { nx = -dy / L; ny = dx / L; } const u = k / S, an = r * (u < 0.14 ? Math.sqrt(1 - (1 - u / 0.14) ** 2) : 1 - ((u - 0.14) / 0.86) ** 1.5 * 0.78); for (let j = 0; j < 3; j++) { const o = (k * 3 + j) * 3; h.pos[o] = P[k][0] + nx * an * (j - 1); h.pos[o + 1] = P[k][1] + ny * an * (j - 1); h.pos[o + 2] = P[k][2] + z; } }
      h.g.attributes.position.needsUpdate = true; const U = h.m.material.uniforms; if (h.tinte !== tinte) { h.tinte = tinte; ["a", "b", "c"].forEach((n, j) => U[n].value.set((TINTES[tinte] ?? TINTES.aire)[j])); U.fuego.value = tinte === "fuego" ? 1 : tinte === "arena" ? 0.6 : 0; } U.borra.value = borra; U.t.value = t; h.m.visible = true;
    },
  };
}

const g0 = new THREE.Quaternion(), g1 = new THREE.Quaternion(), g2 = new THREE.Quaternion();
/** Gira un hueso alrededor de un eje visto desde el cuerpo (lo usa Sengoku, al fondo). */
export const gira = (g, b, e, a) => { const h = g.bones[b]; if (!h || !a) return; g0.identity(); for (let o = h.parent; o && o !== g.root; o = o.parent) g0.premultiply(g1.copy(o.quaternion)); g2.setFromAxisAngle(e, a); h.quaternion.premultiply(g1.copy(g0).invert().multiply(g2).multiply(g0)); };
