// Dressrosa: el pueblo como puras cajas. Sin dibujos: lo usan igual los teléfonos, las computadoras y la sala.
//   x = de poniente a oriente · z = de norte (−) a sur (+) · y = altura. Todo en metros; Ohara chan mide 2.1.
// El CENTRO (x < 24): una calle, una casa de dos pisos con escalera, una azotea que baja a la plaza, la juguetería, el mercado con sus puestos, el callejón y el huerto de girasoles.
// El PUERTO (x > 24): el almacén con su segundo piso, la cantina con terraza (un puente los une), el jardín de setos, el muelle y un barco. Con 2 o 3 personas está cerrado (`tope`): sería demasiado lugar.
export const PASO = 0.46, ALTO = 1.95, RADIO = 0.4, ORILLA = { x0: -24, x1: 56, z0: -14.5, z1: 22.6 };
/** Hasta dónde se puede ir: todo el pueblo, o solo el centro. */
export const GRANDE = 56, CHICO = 23.9;

export const CAJAS = [];
/** Una caja. `m` = material (muro, piedra, madera, losa, teja, liso) · `s` false = solo se ve. */
const caja = (x0, y0, z0, x1, y1, z1, m = "muro", c = "#ffffff", o = {}) => { const b = { x0, y0, z0, x1, y1, z1, m, c, s: true, v: true, ...o }; CAJAS.push(b); return b; };
/** Una pared con huecos [desde, hasta, abajo, arriba] a lo largo. `eje` "x": corre en x y está en z = `f`. */
function pared(eje, f, a, b, y0, y1, c, huecos = [], g = 0.3, m = "muro") {
  const pon = (p, q, h0, h1) => q - p > 0.01 && h1 - h0 > 0.01 && (eje === "x" ? caja(p, h0, f - g / 2, q, h1, f + g / 2, m, c) : caja(f - g / 2, h0, p, f + g / 2, h1, q, m, c));
  let p = a; for (const [d, h, lo, hi] of [...huecos].sort((u, v) => u[0] - v[0])) { pon(p, d, y0, y1); pon(d, h, y0, lo); pon(d, h, hi, y1); p = h; } pon(p, b, y0, y1);
}
/** Escalera maciza: `n` escalones desde (x, z) hacia `dir` (+x, -x, +z, -z). */
function escalera(x, z, dir, ancho, n, alto, fondo, y0 = 0, m = "madera", c = "#c98f55") {
  for (let i = 0; i < n; i++) { const p = i * fondo, q = p + fondo, h = y0 + ((i + 1) * alto) / n; if (dir === "+x") caja(x + p, y0, z, x + q, h, z + ancho, m, c); if (dir === "-x") caja(x - q, y0, z, x - p, h, z + ancho, m, c); if (dir === "+z") caja(x, y0, z + p, x + ancho, h, z + q, m, c); if (dir === "-z") caja(x, y0, z - q, x + ancho, h, z - p, m, c); }
}
/** Puertas y pasos que ningún objeto puede tapar: [x, z, radio, altura]. */
export const LIBRES = [];
const libre = (x, z, r = 1.2, y = 0) => LIBRES.push([x, z, r, y]);
/** Para dibujar: ventanas, puertas y toldos. */
export const ADORNOS = [];
const P = 2.6, V0 = 1.05, V1 = 2.35; // alto de las puertas y de las ventanas

// ---------- Casa grande (dos pisos): x −12…−2, z −11.5…−3.5 ----------
const CREMA = "#ffe9bf", MAIZ = "#ffd479", CORAL = "#f7a072", CIELO = "#a9dcea", MENTA = "#bfe3b4", BLANCO = "#fff7e6", LADRILLO = "#e98b62";
const H = 3.4, G = 0.3;
{
  const c = CREMA; pared("x", -3.5, -12, -2, 0, H, c, [[-9.4, -7.8, 0, P], [-5.6, -4, V0, V1]]); pared("x", -11.5, -12, -2, 0, H, c, [[-4.7, -3.1, 0, P]]);
  pared("z", -12, -11.65, -3.35, 0, H, c, [[-6.6, -5.2, V0, V1]]); pared("z", -2, -11.65, -3.35, 0, H, c, [[-7.4, -6, V0, V1]]);
  pared("z", -6.8, -8.6, -3.65, 0, H, c, [[-7.6, -6, 0, P]]); // entre la sala y la cocina
  libre(-8.6, -3.5); libre(-3.9, -11.5); libre(-6.8, -6.8); libre(-11.2, -10.5, 1.3); // la última: el pie de la escalera
  escalera(-10.7, -11.35, "+x", 1.5, 12, H + 0.2, 0.4); // sube pegada al fondo
  // El piso de arriba, con el hueco de la escalera
  const y0 = H, y1 = H + 0.2, d = "#d7a066"; caja(-12, y0, -9.85, -2, y1, -3.5, "madera", d); caja(-12, y0, -11.5, -10.7, y1, -9.85, "madera", d); caja(-5.9, y0, -11.5, -2, y1, -9.85, "madera", d);
  caja(-10.7, y1, -9.9, -6.9, y1 + 0.95, -9.8, "madera", "#a86a3a"); // barandal
  const y = y1, t = y + 3; libre(-5.1, -10.6, 1.3, y);
  pared("x", -3.5, -12, -2, y, t, c, [[-9.6, -7.6, y, y + P], [-5.6, -4, y + V0, y + V1]]); pared("x", -11.5, -12, -2, y, t, c, [[-9, -7.6, y + V0, y + V1]]); pared("z", -12, -11.65, -3.35, y, t, c, [[-7.4, -6, y + V0, y + V1]]);
  pared("z", -2, -11.65, -3.35, y, t, c, [[-8.6, -7, y, y + P]]); pared("z", -6.8, -8.2, -3.65, y, t, c, [[-6.4, -4.8, y, y + P]]); libre(-8.6, -4, 1.1, y); libre(-2.2, -7.8, 1.3, y); libre(-6.8, -5.6, 1.2, y);
  // Balcón a la calle
  caja(-10.4, y - 0.2, -3.5, -6.8, y, -2.1, "madera", d); caja(-10.4, y, -2.2, -6.8, y + 0.95, -2.1, "liso", "#4c4a5c", { reja: "x" }); caja(-10.4, y, -3.35, -10.3, y + 0.95, -2.2, "liso", "#4c4a5c", { reja: "z" }); caja(-6.9, y, -3.35, -6.8, y + 0.95, -2.2, "liso", "#4c4a5c", { reja: "z" });
  caja(-12.15, t, -11.65, -1.85, t + 0.25, -3.35, "madera", "#b97c48"); ADORNOS.push({ t: "techo", x0: -12.5, x1: -1.5, z0: -12, z1: -3, y: t + 0.25, h: 1.9, c: LADRILLO });
  // Muebles fijos: cocina, mesa del comedor, cama y ropero
  caja(-6.4, 0, -4.5, -2.3, 0.95, -3.7, "madera", "#e8c088"); caja(-3, 0, -9, -2.3, 0.95, -7.7, "madera", "#e8c088"); caja(-11.7, 0, -7.6, -10.8, 1.6, -7, "madera", "#a86a3a"); caja(-10.6, 0.68, -6.8, -8.7, 0.8, -5.6, "madera", "#c98f55"); caja(-9.95, 0, -6.4, -9.35, 0.68, -6, "madera", "#a86a3a");
  caja(-11.7, y, -9.2, -9.6, y + 0.55, -7.6, "liso", "#f4f0e4", { cama: 1 }); caja(-3.1, y, -5.1, -2.3, y + 2, -3.8, "madera", "#a86a3a"); caja(-6.4, y, -4.6, -4.8, y + 0.8, -3.8, "madera", "#c98f55");
}
// ---------- Azotea: el techo plano de la casa de junto, con puente y escalera a la plaza ----------
{
  const y = H + 0.2; pared("x", -3.5, 0, 8, 0, y, CORAL); pared("x", -11.5, 0, 8, 0, y, CORAL); pared("z", 0, -11.65, -3.35, 0, y, CORAL); pared("z", 8, -11.65, -3.35, 0, y, CORAL); caja(-0.15, y - 0.2, -11.65, 8.15, y, -3.35, "losa", "#f3c9a0");
  caja(-2, y - 0.2, -8.9, 0, y, -6.7, "madera", "#c98f55"); caja(-2, y, -8.9, 0, y + 0.8, -8.82, "madera", "#a86a3a"); caja(-2, y, -6.78, 0, y + 0.8, -6.7, "madera", "#a86a3a");
  for (const [a, b, c, d] of [[-0.15, -11.65, 8.15, -11.4], [-0.15, -3.6, 8.15, -3.35], [-0.15, -11.4, 0.1, -8.9], [-0.15, -6.7, 0.1, -3.6], [7.9, -9.2, 8.15, -3.6]]) caja(a, y, b, c, y + 0.75, d, "muro", CORAL);
  escalera(12.95, -11.4, "-x", 2.1, 12, y, 0.4, 0, "piedra", "#e8d9bd"); libre(7.4, -10.4, 1.3, y); libre(0.6, -7.8, 1.3, y); libre(13.8, -10.4, 1.4); caja(3, y, -7.2, 5, y + 0.9, -6.2, "madera", "#c98f55"); // la mesa de la azotea
  ADORNOS.push({ t: "fachada", eje: "x", f: -3.35, a: 0.2, b: 7.8, y0: 0, y1: 3.4, cara: 1, puerta: 1 }, { t: "tendedero", x0: 0.2, x1: 7.7, z: -4.6, y: y + 2.2 });
}
// ---------- Juguetería: x −20…−10, z 3.5…11 ----------
{
  const c = CIELO, t = 4.2; pared("x", 3.5, -20, -10, 0, t, c, [[-15.9, -14.1, 0, P], [-19.2, -16.9, 0.75, 2.45], [-13.1, -10.8, 0.75, 2.45]]); pared("x", 11, -20, -10, 0, t, c, [[-19, -17.4, 0, P]]); pared("z", -20, 3.35, 11.15, 0, t, c); pared("z", -10, 3.35, 11.15, 0, t, c, [[7.6, 9.2, 0, P]]);
  libre(-15, 3.5, 1.4); libre(-18.2, 11); libre(-10, 8.4); caja(-20.15, t, 3.35, -9.85, t + 0.25, 11.15, "madera", "#b97c48"); ADORNOS.push({ t: "techo", x0: -20.5, x1: -9.5, z0: 3, z1: 11.5, y: t + 0.25, h: 1.7, c: "#d96a4a" }, { t: "letrero", x: -15, y: 3.32, z: 3.28, s: "JUGUETES" });
  for (const x of [-17.2, -13.4]) for (const y of [0.55, 1.25]) caja(x - 0.4, y, 5.6, x + 0.4, y + 0.08, 8.8, "madera", "#c98f55"); for (const x of [-17.2, -13.4]) { caja(x - 0.4, 0, 5.5, x + 0.4, 1.95, 5.6, "madera", "#a86a3a"); caja(x - 0.4, 0, 8.8, x + 0.4, 1.95, 8.9, "madera", "#a86a3a"); caja(x - 0.4, 1.95, 5.5, x + 0.4, 2.03, 8.9, "madera", "#c98f55"); }
  caja(-15.9, 0, 9.4, -12.4, 0.95, 10.1, "madera", "#e8c088"); // mostrador
}
// ---------- Mercado techado: x −8…6.5, z 3.5…11 ----------
{
  for (const x of [-7.7, -3, 1.7, 6.2]) for (const z of [3.8, 10.7]) caja(x - 0.2, 0, z - 0.2, x + 0.2, 3.3, z + 0.2, "piedra", "#f0dfc0");
  caja(-8, 3.3, 3.5, 6.5, 3.55, 11, "madera", "#b97c48"); ADORNOS.push({ t: "techo", x0: -8.5, x1: 7, z0: 3, z1: 11.5, y: 3.55, h: 1.5, c: "#e07a4a" });
  // Los puestos: tabla arriba y abajo hueco no, para que nadie se atore
  for (const [x0, z0, x1, z1] of [[-6.6, 5.1, -3.8, 6.1], [-6.6, 8.4, -3.8, 9.4], [-1.9, 5.1, 0.9, 6.1], [-1.9, 8.4, 0.9, 9.4], [2.8, 5.1, 5.4, 6.1], [2.8, 8.4, 5.4, 9.4]]) { caja(x0, 0, z0, x1, 0.88, z1, "madera", "#dba968"); ADORNOS.push({ t: "toldo", x0: x0 - 0.15, x1: x1 + 0.15, z0: z0 - 0.35, z1: z1 + 0.35, y: 2.5, c: ["#e4483a", "#2f8fd0", "#f0a51e", "#2fa565", "#f0a51e", "#e4483a"][Math.round(x0 * 1.3 + z0) % 6 < 0 ? 0 : Math.abs(Math.round(x0 * 1.3 + z0)) % 6] }); }
}
// ---------- Casas cerradas y la orilla del pueblo ----------
const cerrada = (x0, z0, x1, z1, h, c, techo, caras) => { caja(x0, 0, z0, x1, h, z1, "muro", c); if (techo) ADORNOS.push({ t: "techo", x0: x0 - 0.35, x1: x1 + 0.35, z0: z0 - 0.35, z1: z1 + 0.35, y: h, h: 1.6, c: techo }); for (const [eje, f, a, b, cara, puerta] of caras) ADORNOS.push({ t: "fachada", eje, f, a, b, y0: 0, y1: h, cara, puerta }); };
cerrada(-24, -11.5, -14, -3.5, 6.2, MENTA, "#d96a4a", [["x", -3.5, -23.6, -14.2, 1, 1], ["z", -14, -11.2, -3.8, 1, 0], ["x", -11.5, -23.6, -14.2, -1, 0]]);
{ // norte
  let x = -25; const C = [MAIZ, CIELO, BLANCO, CORAL, MENTA, CREMA], T = ["#d96a4a", "#e07a4a", "#c95a40"]; for (const [w, h] of [[8, 6.6], [7, 8], [9, 6], [8, 7.4], [9, 8.4], [9, 6.8]]) { const i = C.length && Math.round(Math.abs(x)) % 6; cerrada(x, -20, x + w, -14.5, h, C[i], T[i % 3], [["x", -14.5, x + 0.4, x + w - 0.4, 1, 1]]); x += w; }
  x = -25; for (const [w, h] of [[9, 6], [8, 7.6], [8, 6.4], [9, 8], [8, 6.6], [8, 7.6]]) { const i = (Math.round(Math.abs(x)) + 3) % 6; cerrada(x, 15, x + w, 20, h, C[i], T[(i + 1) % 3], [["x", 15, x + 0.4, x + w - 0.4, -1, 1]]); x += w; }
  // Entre el centro y el puerto: dos casas y dos pasos (el arco de en medio y el del huerto)
  for (const [z0, z1, h, i] of [[-14.5, -3.6, 7.6, 1], [3.6, 11.2, 8.4, 3]]) cerrada(24, z0, 28, z1, h, C[i], T[i % 3], [["z", 24, z0 + 0.4, z1 - 0.4, -1, 1], ["z", 28, z0 + 0.4, z1 - 0.4, 1, 1], ["x", z1, 24.3, 27.7, 1, 0]]);
  for (const s of [-1, 1]) caja(24.2, 0, s > 0 ? 2.9 : -3.6, 25.2, 4.2, s > 0 ? 3.6 : -2.9, "piedra", "#f0dfc0"); caja(24.2, 4.2, -3.6, 25.2, 5.2, 3.6, "piedra", "#f0dfc0"); ADORNOS.push({ t: "arco", x: 24.2, z: 0 });
  x = 25; for (const [w, h] of [[10, 7], [11, 8.6], [11, 6.6]]) { const i = Math.round(x) % 6; cerrada(x, -20, x + w, -14.5, h, C[i], T[i % 3], [["x", -14.5, x + 0.4, x + w - 0.4, 1, 1]]); x += w; }
  cerrada(25, 15, 29, 20, 6.8, C[2], T[0], [["x", 15, 25.3, 28.7, -1, 1], ["z", 29, 15.4, 19.6, 1, 0]]); cerrada(56, -14.5, 62, -3, 8, C[0], T[1], [["z", 56, -14.2, -3.4, -1, 1]]); cerrada(56, -3, 62, 6, 6.6, C[4], T[2], [["z", 56, -2.6, 5.6, -1, 1], ["x", 6, 56.3, 61.6, 1, 0]]);
  cerrada(-30, 3.5, -24, 15, 7, MAIZ, "#d96a4a", [["z", -24, 3.9, 14.6, 1, 1]]); cerrada(-30, -14.5, -24, -3.5, 8, CORAL, "#c95a40", [["z", -24, -14.2, -11.8, 1, 0]]);
  caja(-26, 0, -3.5, -24, 6.4, 3.5, "piedra", "#f0dfc0", { arco: 1 }); ADORNOS.push({ t: "porton", x: -23.98, z: 0 });
}
cerrada(-24, 3.5, -20.15, 7.6, 5.4, CREMA, "#c95a40", [["x", 3.5, -23.7, -20.5, -1, 1], ["x", 7.6, -23.7, -20.5, 1, 0]]);
// ---------- La plaza y el huerto ----------
export const FUENTE = { x: 16, z: 0.5 };
for (const [r, h] of [[2.5, 0.55]]) for (const [a, b] of [[1, 0.38], [0.92, 0.72], [0.72, 0.92], [0.38, 1]]) caja(FUENTE.x - r * a, 0, FUENTE.z - r * b, FUENTE.x + r * a, h, FUENTE.z + r * b, "piedra", "#f0dfc0", { v: false });
caja(FUENTE.x - 0.45, 0, FUENTE.z - 0.45, FUENTE.x + 0.45, 3, FUENTE.z + 0.45, "piedra", "#f0dfc0", { v: false });
caja(19.4, 0, 9.4, 22.4, 0.8, 11, "madera", "#c98f55"); // la tarima de la plaza
escalera(18.6, 9.6, "+x", 1.2, 2, 0.8, 0.4); libre(18, 10.2, 1);
for (const [x0, z0, x1, z1] of [[-22.6, 12.2, -14.2, 12.32], [-12.4, 12.2, -3, 12.32]]) caja(x0, 0, z0, x1, 0.8, z1, "madera", "#fff3da", { cerca: 1 }); // la cerca del huerto
for (const [x, z] of [[-13, -2.6], [-4.5, 2.6], [4, -2.6], [10.5, 5.5], [21.5, -8], [10.5, -4.4]]) { caja(x - 0.12, 0, z - 0.12, x + 0.12, 3.6, z + 0.12, "liso", "#4c4a5c", { v: false }); ADORNOS.push({ t: "farol", x, z }); }

// ---------- El almacén del puerto: x 31…43, z −11.5…−4.5, con un segundo piso en L ----------
const A = 3.2; // qué tan alto está lo de arriba en el puerto
{
  const c = "#eec48a", t = 6.4, d = "#c98f55"; pared("x", -4.5, 31, 43, 0, t, c, [[34.6, 38.4, 0, 3.4], [32, 33.6, A + V0, A + V1], [40, 41.6, A + V0, A + V1]]); pared("x", -11.5, 31, 43, 0, t, c, [[32.4, 34, 0, P], [38.6, 40.2, A + V0, A + V1]]);
  pared("z", 31, -11.65, -4.35, 0, t, c, [[-9.6, -8, 0, P], [-7, -5.6, A + V0, A + V1]]); pared("z", 43, -11.65, -4.35, 0, t, c, [[-11.2, -9.6, A, A + P], [-7.6, -6.2, V0, V1]]); caja(30.85, t, -11.65, 43.15, t + 0.25, -4.35, "madera", "#b97c48"); ADORNOS.push({ t: "techo", x0: 30.5, x1: 43.5, z0: -12, z1: -4, y: t + 0.25, h: 1.9, c: "#c95a40" }, { t: "marco", eje: "x", f: -4.5, a: 34.6, b: 38.4, h: 3.4 }, { t: "marco", eje: "x", f: -11.5, a: 32.4, b: 34 }, { t: "marco", eje: "z", f: 31, a: -9.6, b: -8 }, { t: "marco", eje: "z", f: 43, a: -11.2, b: -9.6, y: A });
  caja(31, A - 0.2, -11.5, 34.8, A, -4.5, "madera", d); caja(34.8, A - 0.2, -11.5, 43, A, -9.2, "madera", d); escalera(41.3, -5.9, "-z", 1.5, 9, A, 0.367);
  caja(34.72, A, -9.2, 34.82, A + 0.95, -4.65, "madera", "#a86a3a"); caja(34.82, A, -9.28, 41.2, A + 0.95, -9.18, "madera", "#a86a3a"); // barandales
  libre(36.5, -4.5, 2); libre(33.2, -11.5); libre(31, -8.8); libre(42, -5.2, 1.3); libre(42.2, -10.2, 1.3, A); libre(34.5, -10.4, 1, A);
  for (const x of [35.6, 38.6]) { caja(x, 0, -8.4, x + 0.8, 1.7, -6.2, "madera", "#a86a3a"); } caja(31.2, A, -5.6, 32.6, A + 0.9, -4.7, "madera", d); // estantes y un baúl fijo
  caja(43, A - 0.2, -11.2, 46, A, -9.6, "madera", d); caja(43, A, -11.2, 46, A + 0.8, -11.12, "madera", "#a86a3a"); caja(43, A, -9.68, 46, A + 0.8, -9.6, "madera", "#a86a3a"); // el puente
}
// ---------- La cantina: x 46…55, z −11.5…−4.5, con terraza arriba ----------
{
  const c = "#f7a072", y = A; pared("x", -4.5, 46, 55, 0, y - 0.2, c, [[49.6, 51.2, 0, P], [46.8, 48.6, V0, V1], [52.4, 54.2, V0, V1]]); pared("x", -11.5, 46, 55, 0, y - 0.2, c, [[52.6, 54.2, 0, P]]); pared("z", 46, -11.65, -4.35, 0, y - 0.2, c, [[-7.6, -6, 0, P]]); pared("z", 55, -11.65, -4.35, 0, y - 0.2, c);
  caja(45.85, y - 0.2, -11.65, 55.15, y, -4.35, "losa", "#f3c9a0"); for (const [a, b, e, f] of [[45.85, -11.65, 50, -11.4], [51.4, -11.65, 55.15, -11.4], [45.85, -4.6, 55.15, -4.35], [45.85, -9.6, 46.1, -4.6], [54.9, -11.4, 55.15, -4.6]]) caja(a, y, b, e, y + 0.75, f, "muro", c);
  escalera(46, -13.05, "+x", 1.4, 10, y, 0.4, 0, "piedra", "#e8d9bd"); caja(50, y - 0.2, -13.05, 51.4, y, -11.65, "piedra", "#e8d9bd"); caja(50, y, -13.05, 51.4, y + 0.8, -12.97, "madera", "#a86a3a"); caja(51.32, y, -13.05, 51.4, y + 0.8, -11.65, "madera", "#a86a3a");
  libre(50.4, -4.5, 1.3); libre(53.4, -11.5); libre(46, -6.8); libre(45.2, -12.4, 1.2); libre(50.7, -11.4, 1.3, y); libre(46.4, -10.4, 1.3, y);
  caja(47, 0, -10.4, 51.6, 1.05, -9.6, "madera", "#c98f55"); caja(47, 0, -11.3, 51.6, 2, -11, "madera", "#a86a3a"); caja(52.6, 0, -7.6, 53.8, 0.8, -6.4, "madera", "#c98f55"); caja(47.4, 0, -7.6, 48.6, 0.8, -6.4, "madera", "#c98f55"); caja(48, y, -7.6, 49.4, y + 0.85, -6.3, "madera", "#c98f55"); // barra, repisa y mesas
  ADORNOS.push({ t: "letrero", x: 50.4, y: 3.9, z: -4.28, s: "CANTINA", giro: 0 }, { t: "marco", eje: "x", f: -4.5, a: 49.6, b: 51.2 }, { t: "marco", eje: "x", f: -11.5, a: 52.6, b: 54.2 }, { t: "marco", eje: "z", f: 46, a: -7.6, b: -6 }, { t: "sombrilla", x: 52.6, z: -8.4, y });
}
// ---------- La plazoleta del puerto ----------
export const TORO = { x: 50.6, z: 0.2 };
caja(TORO.x - 1.5, 0, TORO.z - 1, TORO.x + 1.5, 1.2, TORO.z + 1, "piedra", "#f0dfc0"); caja(36, 0, -0.9, 38.2, 1.05, 1.3, "madera", "#d8a062"); caja(36.3, 1.05, -0.6, 37.6, 2.05, 0.7, "madera", "#c98f55"); caja(43.6, 0, 0.6, 46.2, 0.9, 1.9, "madera", "#dba968"); ADORNOS.push({ t: "carreta", x: 44.9, z: 1.25 }, { t: "toro" });
// ---------- El jardín: setos para perderse. x 29.5…40.5, z 5…14 ----------
for (const [x0, z0, x1, z1] of [[29.5, 5, 33, 5.6], [35, 5, 40.5, 5.6], [29.5, 5.6, 30.1, 8], [29.5, 10, 30.1, 13.4], [39.9, 5.6, 40.5, 7.6], [39.9, 9.6, 40.5, 13.4], [29.5, 13.4, 33.4, 14], [35.4, 13.4, 40.5, 14], [32, 7.2, 37.6, 7.8], [32, 9.4, 32.6, 11.8], [34.6, 9.6, 38, 10.2], [34.6, 10.2, 35.2, 11.8], [37.4, 11.6, 38, 13.4]]) caja(x0, 0, z0, x1, 1.55, z1, "seto", "#ffffff");
for (const [x, z] of [[34, 5.3], [29.8, 9], [40.2, 8.6], [34.4, 13.7]]) libre(x, z, 0.9);
// ---------- El muelle y el barco ----------
caja(42.6, 0, 6.4, 45.4, 1.2, 8.2, "madera", "#c98f55"); caja(43, 1.2, 6.7, 44.6, 2.2, 7.9, "madera", "#d8a062"); caja(51.4, 0, 7.4, 53.6, 1.2, 10.4, "madera", "#d8a062"); caja(48, 0, 11.4, 49, 0.55, 12.4, "piedra", "#cfc3b0");
const invisible = (x0, z0, x1, z1, y0 = 0, y1 = 6) => caja(x0, y0, z0, x1, y1, z1, "liso", "#fff", { v: false });
invisible(29, 15, 45.9, 15.12); invisible(47.7, 15, 56, 15.12); invisible(56, 6, 56.12, 15.12); invisible(45.8, 15, 45.9, 17); invisible(47.7, 15, 47.8, 17);
{
  const X0 = 38, X1 = 53.4, Z0 = 17, Z1 = 22.4, y = 0.9; caja(46, -0.4, 14.9, 47.6, 0.3, 15.7, "madera", "#a86a3a"); caja(46, -0.4, 15.7, 47.6, 0.6, 16.4, "madera", "#a86a3a"); caja(46, -0.4, 16.4, 47.6, y, 17.1, "madera", "#a86a3a"); libre(46.8, 14.4, 1.3); libre(46.8, 17.6, 1.2, y); // la pasarela
  caja(X0, -1.6, Z0, X1, y, Z1, "madera", "#c98f55"); for (const [a, b, c, d] of [[X0, Z0, 45.9, Z0 + 0.16], [47.7, Z0, X1, Z0 + 0.16], [X0, Z1 - 0.16, X1, Z1], [X0, Z0 + 0.16, X0 + 0.16, Z1 - 0.16], [X1 - 0.16, Z0 + 0.16, X1, Z1 - 0.16]]) { caja(a, y, b, c, y + 0.9, d, "madera", "#a8442f"); invisible(a, b, c, d, y + 0.9, y + 6); }
  pared("z", 49.4, 18, 22.24, y, y + 2.7, "#fff0d2", [[19.4, 21, y, y + 2.5]], 0.2); pared("x", 18.1, 49.5, 53.24, y, y + 2.7, "#fff0d2", [[50.8, 52, y + 0.9, y + 1.9]], 0.2); caja(49.2, y + 2.7, 17.9, X1, y + 2.9, Z1, "madera", "#b97c48"); libre(49.4, 20.2, 1.1, y); caja(43.35, y, 19.45, 43.85, y + 7, 19.95, "madera", "#a86a3a"); ADORNOS.push({ t: "barco", x0: X0, x1: X1, z0: Z0, z1: Z1, y, mx: 43.6, mz: 19.7 }); caja(38.6, y, 20.6, 40, y + 0.9, 22, "madera", "#c98f55");
}
for (const [x, z] of [[30, -1.6], [39.6, 3.4], [47.6, 4.6], [55, 6.8], [54.6, -3.2], [44.4, -5.6]]) { caja(x - 0.12, 0, z - 0.12, x + 0.12, 3.6, z + 0.12, "liso", "#4c4a5c", { v: false }); ADORNOS.push({ t: "farol", x, z }); }

/** Dónde empieza cada quien. */
export const SALIDA = { x: 11.5, y: 0, z: 0.5, giro: Math.PI / 2 }; // quien busca, viendo hacia la calle
export const PLAZA = { x: 12.5, y: 0, z: 5 };
/** Donde arrancan los que se esconden: en la calle, junto a la plaza. Ahí no se pone nada. */
export const LUGARES = [[8.4, -1.2], [8.4, 1.2], [6.8, 0], [6.8, 2.2], [6.8, -2.2], [5.2, 1.1], [5.2, -1.1], [3.6, 0]]; for (const [x, z] of LUGARES) libre(x, z, 0.8); libre(SALIDA.x, SALIDA.z, 1.6);

// ---------- Los lugares donde hay objetos ----------
/** Una zona: su rectángulo, a qué altura, cuántos caben y de cuáles. `orilla` = pegados a la pared. */
export const ZONAS = [
  { id: "calle", es: "la calle", en: "the street", x0: -23.4, z0: -3, x1: 7.5, z1: 3, y: 0, n: 15, orilla: 1, k: ["barril", "caja", "maceta", "costal", "jarron", "cubeta"] },
  { id: "plaza", es: "la plaza", en: "the plaza", x0: 8.6, z0: -14, x1: 23.5, z1: 14.4, y: 0, n: 24, orilla: 0.75, k: ["barril", "maceta", "caja", "silla", "jarron", "tambor", "costal"] },
  { id: "callejon", es: "el callejón", en: "the alley", x0: -23.5, z0: -14.1, x1: 8, z1: -11.8, y: 0, n: 15, orilla: 1, k: ["barril", "caja", "cubeta", "costal", "canasta"] },
  { id: "pasillo", es: "el pasillo", en: "the passage", x0: -13.7, z0: -11.4, x1: -12.3, z1: -4, y: 0, n: 3, orilla: 1, k: ["barril", "caja", "cubeta"] },
  { id: "sala", es: "la casa", en: "the house", x0: -11.7, z0: -9.6, x1: -7, z1: -3.8, y: 0, n: 7, orilla: 0.8, k: ["silla", "maceta", "jarron", "cofre", "canasta"] },
  { id: "cocina", es: "la cocina", en: "the kitchen", x0: -6.5, z0: -11.2, x1: -2.3, z1: -4.6, y: 0, n: 7, orilla: 0.9, k: ["barril", "costal", "silla", "canasta", "cubeta"] },
  { id: "cocina_mesa", es: "la cocina", en: "the kitchen", x0: -6.3, z0: -4.4, x1: -2.4, z1: -3.8, y: 0.95, n: 4, k: ["jarron", "sandia", "canasta"] },
  { id: "sala_mesa", es: "la casa", en: "the house", x0: -10.4, z0: -6.6, x1: -8.9, z1: -5.8, y: 0.8, n: 2, k: ["jarron", "sandia"] },
  { id: "arriba", es: "el segundo piso", en: "upstairs", x0: -11.6, z0: -9.6, x1: -2.4, z1: -3.8, y: H + 0.2, n: 11, orilla: 0.85, k: ["silla", "cofre", "jarron", "maceta", "oso", "canasta"] },
  { id: "azotea", es: "la azotea", en: "the rooftop", x0: 0.3, z0: -11.2, x1: 7.7, z1: -3.8, y: H + 0.2, n: 10, orilla: 0.85, k: ["maceta", "caja", "barril", "silla", "cubeta", "jarron"] },
  { id: "jugueteria", es: "la juguetería", en: "the toy shop", x0: -19.7, z0: 3.9, x1: -10.3, z1: 10.7, y: 0, n: 15, orilla: 0.6, k: ["soldado", "oso", "caballito", "tambor", "bloques", "pelota"] },
  { id: "repisa1", es: "la juguetería", en: "the toy shop", x0: -17.5, z0: 5.9, x1: -16.9, z1: 8.5, y: 0.63, n: 0, k: ["pelota"] },
  { id: "repisa2", es: "la juguetería", en: "the toy shop", x0: -17.5, z0: 5.8, x1: -16.9, z1: 8.6, y: 2.03, n: 3, k: ["oso", "pelota", "bloques"] },
  { id: "repisa3", es: "la juguetería", en: "the toy shop", x0: -13.7, z0: 5.8, x1: -13.1, z1: 8.6, y: 2.03, n: 3, k: ["oso", "soldado", "bloques"] },
  { id: "mostrador", es: "la juguetería", en: "the toy shop", x0: -15.7, z0: 9.5, x1: -12.6, z1: 10, y: 0.95, n: 3, k: ["oso", "pelota", "bloques"] },
  { id: "mercado", es: "el mercado", en: "the market", x0: -7.6, z0: 3.9, x1: 6.2, z1: 10.7, y: 0, n: 16, orilla: 0.7, k: ["canasta", "costal", "caja", "barril", "sandia", "cubeta"] },
  ...[[-6.5, 5.2, -3.9, 6], [-6.5, 8.5, -3.9, 9.3], [-1.8, 5.2, 0.8, 6], [-1.8, 8.5, 0.8, 9.3], [2.9, 5.2, 5.3, 6], [2.9, 8.5, 5.3, 9.3]].map(([x0, z0, x1, z1], i) => ({ id: `puesto${i}`, es: "el mercado", en: "the market", x0, z0, x1, z1, y: 0.88, n: 3, k: i % 2 ? ["jarron", "sandia", "canasta"] : ["sandia", "canasta"] })),
  { id: "huerto", es: "el huerto", en: "the sunflower garden", x0: -23.4, z0: 11.4, x1: 7.8, z1: 14.5, y: 0, n: 20, orilla: 0.5, k: ["maceta", "maceta", "cubeta", "costal", "canasta", "barril"] },
  // ---- El puerto ----
  { id: "paso", es: "la plazoleta del puerto", en: "the harbor square", x0: 28.4, z0: -3.9, x1: 55.6, z1: 4.4, y: 0, n: 24, orilla: 0.6, k: ["barril", "caja", "costal", "maceta", "pescado", "ancla", "jarron"] },
  { id: "callejon2", es: "el callejón del puerto", en: "the harbor alley", x0: 28.4, z0: -14.1, x1: 55.6, z1: -11.8, y: 0, n: 14, orilla: 1, k: ["barril", "caja", "cubeta", "costal", "pescado"] },
  { id: "almacen", es: "el almacén", en: "the warehouse", x0: 31.3, z0: -11.2, x1: 41, z1: -4.8, y: 0, n: 14, orilla: 0.75, k: ["caja", "barril", "costal", "cofre", "ancla", "pescado", "timon"] },
  { id: "tapanco", es: "el tapanco del almacén", en: "the warehouse loft", x0: 31.3, z0: -11.2, x1: 42.7, z1: -4.8, y: A, n: 10, orilla: 0.7, k: ["caja", "costal", "cofre", "barril", "tambor", "timon"] },
  { id: "cantina", es: "la cantina", en: "the tavern", x0: 46.3, z0: -9.3, x1: 54.7, z1: -4.8, y: 0, n: 10, orilla: 0.6, k: ["silla", "silla", "barril", "jarron", "tambor", "canasta"] },
  { id: "barra", es: "la cantina", en: "the tavern", x0: 47.2, z0: -10.3, x1: 51.4, z1: -9.7, y: 1.05, n: 4, k: ["jarron", "sandia", "canasta"] },
  { id: "terraza", es: "la terraza de la cantina", en: "the tavern terrace", x0: 46.3, z0: -11.2, x1: 54.7, z1: -4.8, y: A, n: 10, orilla: 0.75, k: ["silla", "maceta", "jarron", "barril", "canasta"] },
  { id: "jardin", es: "el jardín", en: "the hedge garden", x0: 30.2, z0: 5.8, x1: 39.8, z1: 13.3, y: 0, n: 15, orilla: 0.8, k: ["maceta", "maceta", "cubeta", "jarron", "canasta", "costal"] },
  { id: "muelle", es: "el muelle", en: "the dock", x0: 41, z0: 5, x1: 55.6, z1: 14.6, y: 0, n: 18, orilla: 0.45, k: ["pescado", "barril", "caja", "ancla", "cubeta", "costal", "timon"] },
  { id: "orilla", es: "el muelle", en: "the dock", x0: 29.4, z0: 14.1, x1: 41, z1: 14.8, y: 0, n: 3, orilla: 0.6, k: ["barril", "cubeta", "pescado"] },
  { id: "cubierta", es: "el barco", en: "the ship", x0: 38.4, z0: 17.4, x1: 49, z1: 22, y: 0.9, n: 9, orilla: 0.7, k: ["barril", "caja", "cofre", "ancla", "timon", "pescado"] },
  { id: "camarote", es: "el camarote del barco", en: "the ship's cabin", x0: 49.7, z0: 18.4, x1: 53.1, z1: 22.1, y: 0.9, n: 5, orilla: 0.9, k: ["cofre", "barril", "silla", "costal"] },
];
/** En qué zona está (para decir dónde era). */
export const zonaDe = (p) => { let m = null, d = 1e9; for (const z of ZONAS) { const e = Math.max(0, z.x0 - p.x, p.x - z.x1) + Math.max(0, z.z0 - p.z, p.z - z.z1) + Math.abs(z.y - p.y) * 2; if (e < d - 1e-6) { d = e; m = z; } } return m; };

// ---------- Chocar, pisar y ver ----------
const C = 2, CX = (x) => Math.floor((x + 32) / C), CZ = (z) => Math.floor((z + 22) / C), key = (a, b) => a * 64 + b, celdas = new Map();
CAJAS.forEach((b, i) => { b.i = i; if (b.s) for (let a = CX(b.x0 - 0.6); a <= CX(b.x1 + 0.6); a++) for (let c = CZ(b.z0 - 0.6); c <= CZ(b.z1 + 0.6); c++) { const k = key(a, c); if (!celdas.has(k)) celdas.set(k, []); celdas.get(k).push(b); } });
const NADA = [], cerca = (x, z) => celdas.get(key(CX(x), CZ(z))) ?? NADA;
/** Los objetos de la ronda (cilindros), en la misma cuadrícula. */
export function rejilla(objetos) { const m = new Map(); for (const o of objetos) for (let a = CX(o.x - 1); a <= CX(o.x + 1); a++) for (let c = CZ(o.z - 1); c <= CZ(o.z + 1); c++) { const k = key(a, c); if (!m.has(k)) m.set(k, []); m.get(k).push(o); } return (x, z) => m.get(key(CX(x), CZ(z))) ?? NADA; }
const sinObjetos = () => NADA;
/** A qué altura está el piso debajo (lo más alto que se puede pisar desde `y`). */
export function suelo(x, z, y, r = RADIO * 0.62, objs = sinObjetos, menos = null) {
  let h = 0; for (const b of cerca(x, z)) { if (b.y1 > y + PASO || b.y1 <= h) continue; const dx = x - Math.max(b.x0, Math.min(b.x1, x)), dz = z - Math.max(b.z0, Math.min(b.z1, z)); if (dx * dx + dz * dz < r * r) h = b.y1; }
  for (const o of objs(x, z)) { const t = o.y + o.h; if (o === menos || o.fuera || t > y + PASO || t <= h) continue; if (Math.hypot(x - o.x, z - o.z) < o.r + r * 0.5) h = t; } return h;
}
/** ¿Cabe alguien parado aquí? */
export function cabe(x, z, y, r = RADIO, alto = ALTO, objs = sinObjetos, menos = null) {
  for (const b of cerca(x, z)) { if (b.y1 <= y + PASO || b.y0 >= y + alto) continue; const dx = x - Math.max(b.x0, Math.min(b.x1, x)), dz = z - Math.max(b.z0, Math.min(b.z1, z)); if (dx * dx + dz * dz < r * r) return false; }
  for (const o of objs(x, z)) if (o !== menos && !o.fuera && o.y + o.h > y + PASO && o.y < y + alto && Math.hypot(x - o.x, z - o.z) < o.r + r) return false; return true;
}
/** Mueve a alguien y lo resbala por las paredes. `p` = { x, y, z, vy, piso }; regresa si chocó. */
export function mueve(p, dx, dz, dt, { r = RADIO, alto = ALTO, objs = sinObjetos, menos = null, tope = GRANDE } = {}) {
  const pasos = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.16)); let choque = false;
  for (let i = 0; i < pasos; i++) {
    p.x += dx / pasos; p.z += dz / pasos;
    for (let k = 0; k < 3; k++) {
      let movio = false; for (const b of cerca(p.x, p.z)) {
        if (b.y1 <= p.y + PASO || b.y0 >= p.y + alto) continue; const qx = Math.max(b.x0, Math.min(b.x1, p.x)), qz = Math.max(b.z0, Math.min(b.z1, p.z)); let ex = p.x - qx, ez = p.z - qz, d = Math.hypot(ex, ez); if (d >= r) continue;
        if (d < 1e-5) { const s = [[p.x - b.x0, -1, 0], [b.x1 - p.x, 1, 0], [p.z - b.z0, 0, -1], [b.z1 - p.z, 0, 1]].sort((u, v) => u[0] - v[0])[0]; p.x += s[1] * (s[0] + r); p.z += s[2] * (s[0] + r); } else { p.x = qx + (ex / d) * r; p.z = qz + (ez / d) * r; } movio = choque = true;
      }
      for (const o of objs(p.x, p.z)) { if (o === menos || o.fuera || o.y + o.h <= p.y + PASO || o.y >= p.y + alto) continue; const ex = p.x - o.x, ez = p.z - o.z, d = Math.hypot(ex, ez) || 1e-4, R = o.r + r; if (d < R) { p.x = o.x + (ex / d) * R; p.z = o.z + (ez / d) * R; movio = choque = true; } }
      if (p.x > tope - r) { p.x = tope - r; choque = true; } if (!movio) break;
    }
  }
  // Caer, pisar y subir escalones
  const piso = suelo(p.x, p.z, p.y, r * 0.62, objs, menos); p.vy = (p.vy ?? 0) - 17 * dt; let y = p.y + p.vy * dt;
  if (p.vy > 0) for (const b of cerca(p.x, p.z)) if (b.y0 > p.y + 0.5 && b.y0 < y + alto && p.x > b.x0 - r * 0.6 && p.x < b.x1 + r * 0.6 && p.z > b.z0 - r * 0.6 && p.z < b.z1 + r * 0.6) { y = Math.max(p.y, b.y0 - alto); p.vy = 0; }
  if (y <= piso || (p.piso && p.vy <= 0 && y - piso < PASO)) { y = p.y < piso ? Math.min(piso, p.y + Math.max(7 * dt, (piso - p.y) * 0.35)) : piso; p.vy = 0; p.piso = true; } else p.piso = false; p.y = y; return choque;
}
/** Qué tan lejos llega la vista desde `o` hacia `d` (unitario) antes de una pared. */
export function rayo(ox, oy, oz, dx, dy, dz, max = 60) {
  let t = max; for (const b of CAJAS) {
    if (!b.s) continue; let lo = 0, hi = t;
    for (const [o, d, a, c] of [[ox, dx, b.x0, b.x1], [oy, dy, b.y0, b.y1], [oz, dz, b.z0, b.z1]]) { if (Math.abs(d) < 1e-7) { if (o < a || o > c) { lo = 1; hi = 0; break; } continue; } let p = (a - o) / d, q = (c - o) / d; if (p > q) [p, q] = [q, p]; if (p > lo) lo = p; if (q < hi) hi = q; if (lo > hi) break; }
    if (lo <= hi && lo > 0) t = lo;
  }
  if (dy < 0) t = Math.min(t, -oy / dy); return t;
}
export const seVe = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1; return rayo(a.x, a.y, a.z, dx / d, dy / d, dz / d, d) >= d - 0.05; };

// ---------- Acomodar los objetos ----------
export const azarDe = (semilla) => { let s = semilla >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** ¿Se puede poner algo de radio `r` y alto `h` aquí? Regresa a qué distancia queda la pared (o null). */
export function lugar(x, z, y, r, h, puestos) {
  if (Math.abs(suelo(x, z, y + 0.05, 0.1) - y) > 0.03) return null; for (const [a, b, q, Y] of LIBRES) if (Math.abs(Y - y) < 1.2 && Math.hypot(x - a, z - b) < q + r) return null;
  for (const o of puestos) if (Math.abs(o.y - y) < 1.4 && Math.hypot(x - o.x, z - o.z) < o.r + r + 0.06) return null;
  let d = 9; for (const b of cerca(x, z)) { if (b.y1 <= y + 0.03 || b.y0 >= y + h) continue; d = Math.min(d, Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), z - Math.max(b.z0, Math.min(b.z1, z)))); } return d < r + 0.02 ? null : d - r;
}
/** Los objetos de una partida. `TIPOS` = objetos.js. Lo que tape un paso se quita. */
export function acomoda(semilla, TIPOS, tope = GRANDE) {
  const rnd = azarDe(semilla), out = []; for (const z of ZONAS) {
    if (z.x0 > tope) continue;
    for (let i = 0, t = 0; i < z.n && t < 600; t++) {
      const k = z.k[Math.floor(rnd() * z.k.length)], T = TIPOS[k], x = z.x0 + rnd() * (z.x1 - z.x0), q = z.z0 + rnd() * (z.z1 - z.z0), pegado = rnd() < (z.orilla ?? 0), d = lugar(x, q, z.y, T.r, T.h, out); if (d === null || (pegado && d > 0.22) || (z.y === 0 && !z.orilla && d < 0.2)) continue;
      out.push({ id: out.length, k, x, y: z.y, z: q, r: T.r, h: T.h, giro: Math.floor(rnd() * 8) * (Math.PI / 4) + (rnd() - 0.5) * 0.3, zona: z.id }); i++;
    }
  } return out;
}

// ---------- Los caminos de las computadoras ----------
const N = 0.5;
/** Todo lo que se puede caminar desde la salida: nodos con vecinos. */
export function caminos(objs = sinObjetos, tope = GRANDE) {
  const nodos = [], por = new Map(), id = (a, b, y) => `${a},${b},${Math.round(y / 0.9)}`, add = (a, b, y) => { const k = id(a, b, y); let n = por.get(k); if (!n) { n = { i: nodos.length, a, b, x: a * N, z: b * N, y, v: [] }; por.set(k, n); nodos.push(n); } return n; };
  add(Math.round(SALIDA.x / N), Math.round(SALIDA.z / N), 0);
  for (let i = 0; i < nodos.length && i < 20000; i++) { const n = nodos[i]; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = (n.a + p) * N, z = (n.b + q) * N; if (x < ORILLA.x0 || x > tope - 0.4 || z < ORILLA.z0 || z > ORILLA.z1) continue; const y = suelo(x, z, n.y, 0.2, objs); if (n.y - y > 0.75 || !cabe(x, z, y, 0.36, ALTO, objs) || !cabe((x + n.x) / 2, (z + n.z) / 2, Math.max(y, n.y), 0.3, ALTO, objs)) continue; n.v.push([add(n.a + p, n.b + q, y).i, Math.hypot(p, q) * N]); } }
  const cercano = (x, y, z) => { let m = null, d = 1e9; for (const n of nodos) { const e = (n.x - x) ** 2 + (n.z - z) ** 2 + ((n.y - y) * 3) ** 2; if (e < d) { d = e; m = n; } } return m; };
  function ruta(de, a) {
    const s = cercano(de.x, de.y, de.z), t = cercano(a.x, a.y, a.z), g = new Float32Array(nodos.length).fill(1e9), viene = new Int32Array(nodos.length).fill(-1), h = (n) => Math.hypot(n.x - t.x, n.z - t.z), cola = [[h(s), s.i]], saca = () => { const top = cola[0], u = cola.pop(); if (cola.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= cola.length) break; if (c + 1 < cola.length && cola[c + 1][0] < cola[c][0]) c++; if (cola[c][0] >= u[0]) break; cola[i] = cola[c]; i = c; } cola[i] = u; } return top; }, mete = (e) => { let i = cola.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (cola[p][0] <= e[0]) break; cola[i] = cola[p]; i = p; } cola[i] = e; };
    g[s.i] = 0; while (cola.length) { const [, i] = saca(); if (i === t.i) break; const n = nodos[i]; for (const [j, c] of n.v) { const q = g[i] + c; if (q < g[j] - 1e-4) { g[j] = q; viene[j] = i; mete([q + h(nodos[j]), j]); } } }
    if (s !== t && viene[t.i] < 0) return null; const r = []; for (let i = t.i; i >= 0; i = viene[i]) r.push(nodos[i]); return r.reverse();
  }
  return { nodos, cercano, ruta };
}
