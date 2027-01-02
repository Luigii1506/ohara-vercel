// Piezas de ropa hechas con código (sin bajar nada): sombreros, pelo y collares. Las pone motor/ropa.js con `tipo: "codigo"`.
// Cada una recibe `pon(geometría, color, contorno)` y arma la pieza en las medidas del modelo: piso en y = −0.5, centro de la cabeza en
// y = 1.08 (0.69 de ancho, 0.54 de alto, 0.6 de fondo), cuello en y = 0.58 y el frente hacia +z.
import * as THREE from "three";

const V = (x, y, z) => new THREE.Vector3(x, y, z), HEAD = [0, 1.08, 0];
/** Un mechón: un cono curvo que sale de `a` y termina en punta en `c`. `pico` = recto y filoso (menos de 1 = más gordo) en vez de hoja. */
function mechon(a, b, c, r, flat = 0.6, pico = 0) {
  const curve = new THREE.QuadraticBezierCurve3(V(...a), V(...b), V(...c)), N = 9, M = 9, pos = [], idx = [], p = V(0, 0, 0), t = V(0, 0, 0), s = V(0, 0, 0), u = V(0, 0, 0), out = V(a[0], a[1] - HEAD[1], a[2]).normalize();
  for (let i = 0; i <= N; i++) { const k = i / N, w = pico ? r * (1 - k) ** pico : r * Math.sin(Math.PI * Math.min(1, 0.32 + k * 0.68)); curve.getPoint(k, p); curve.getTangent(k, t); s.crossVectors(t, out).normalize(); u.crossVectors(s, t).normalize(); for (let j = 0; j < M; j++) { const q = (j / M) * 6.28319, x = Math.cos(q) * w, y = Math.sin(q) * w * flat; pos.push(p.x + s.x * x + u.x * y, p.y + s.y * x + u.y * y, p.z + s.z * x + u.z * y); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = i * M + j, w = i * M + ((j + 1) % M); idx.push(q, q + M, w, w, q + M, w + M); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal, c0 = curve.getPoint(0.4), d = V(pos[4 * M * 3] - c0.x, pos[4 * M * 3 + 1] - c0.y, pos[4 * M * 3 + 2] - c0.z); if (d.dot(V(n.getX(4 * M), n.getY(4 * M), n.getZ(4 * M))) < 0) { idx.reverse(); g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
export function junta(list) {
  const pos = [], nor = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); return g;
}
/** Parte cada triángulo en cuatro, `n` veces: para poder doblar una placa plana. */
const parte = (g, n) => { let p = g.attributes.position.array; for (let v = 0; v < n; v++) { const o = []; for (let i = 0; i < p.length; i += 9) { const a = [p[i], p[i + 1], p[i + 2]], b = [p[i + 3], p[i + 4], p[i + 5]], c = [p[i + 6], p[i + 7], p[i + 8]], m = (x, y) => x.map((q, k) => (q + y[k]) / 2), ab = m(a, b), bc = m(b, c), ca = m(c, a); o.push(...a, ...ab, ...ca, ...ab, ...b, ...bc, ...ca, ...bc, ...c, ...ab, ...bc, ...ca); } p = o; } const r = new THREE.BufferGeometry(); r.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); return r; };
const enCabeza = (az, el, k = 1) => { const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180; return [Math.sin(a) * Math.cos(e) * 0.69 * k, HEAD[1] + Math.sin(e) * 0.54 * k, Math.cos(a) * Math.cos(e) * 0.6 * k]; };
/** Casco de pelo: la parte de atrás y de arriba de la cabeza (deja libre la cara). */
function casco(k = 1.045) { const g = new THREE.SphereGeometry(1, 40, 28), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), face = Math.min(1, Math.max(0, (z - 0.12) * 4)) * Math.min(1, Math.max(0, (0.62 - y) * 6)), low = Math.min(1, Math.max(0, (-0.35 - y) * 5)), f = k - Math.max(face, low) * 0.16; p.setXYZ(i, x * 0.69 * f, HEAD[1] + y * 0.54 * f, z * 0.6 * f); } g.computeVertexNormals(); return g; }
/** Pelo liso: una cabeza un poco más grande recorrida hacia atrás y arriba; sale de la cara en una curva, sin orillas cuadradas. */
const liso = (k, atras, sube, desde = 0) => new THREE.SphereGeometry(1, 48, 32, 0, 6.2832, desde, Math.PI - desde).scale(0.69 * k, 0.54 * k, 0.6 * k).translate(0, HEAD[1] + sube, -atras);
/** Ala de sombrero: disco con grosor, `alza(ángulo)` = cuánto se levanta la orilla. */
function ala(r0, r1, y, alza, hondo = 1) { const N = 56, M = 8, g = new THREE.BufferGeometry(), pos = [], idx = [], put = (side) => { const base = pos.length / 3; for (let i = 0; i <= M; i++) for (let j = 0; j < N; j++) { const a = (j / N) * 6.28319, k = i / M, r = r0 + (r1 - r0) * k; pos.push(Math.sin(a) * r, y + alza(a) * k * k + side * 0.022 * (1 - k * 0.5), Math.cos(a) * r * hondo); } for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = base + i * N + j, w = base + i * N + ((j + 1) % N); side > 0 ? idx.push(q, q + N, w, w, q + N, w + N) : idx.push(q, w, q + N, w, w + N, q + N); } return base + M * N; }, top = put(1), bot = put(-1); for (let j = 0; j < N; j++) { const a = top + j, b = top + ((j + 1) % N), c = bot + j, d = bot + ((j + 1) % N); idx.push(a, c, b, b, c, d); } g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
const giraX = (g, a) => g.translate(0, -1.4, 0).rotateX(a).translate(0, 1.4, 0);

/** Pañoleta amarrada atrás: la tela, la orilla, los pliegues, el nudo y sus dos puntas. Regresa cómo ponerle algo encima. */
function panoleta(pon, color, linea) {
  const t = -0.3, gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], 0), k = 1.075, cap = new THREE.SphereGeometry(1, 40, 22, 0, 6.2832, 0, 1.42).scale(0.69 * k, 0.54 * k, 0.6 * k).translate(0, HEAD[1], 0), a = 1.42, y = Math.cos(a) * 0.54 * k, r = Math.sin(a);
  pon(gira(cap), color, 0.032); pon(gira(new THREE.TorusGeometry(1, 0.062, 10, 48).rotateX(Math.PI / 2).scale(0.69 * k * r, 1, 0.6 * k * r).translate(0, HEAD[1] + y, 0)), color, 0.022);
  pon(gira(junta([-62, -24, 24, 62].map((x) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[180 + x * 0.12, 14], [180 + x * 0.5, 34], [180 + x * 0.9, 52], [180 + x * 1.15, 62]].map(([az, el]) => V(...enCabeza(az, el, k * 1.004)))), 16, 0.013, 6)))), linea, 0);
  const z = -0.6 * k * r - 0.03, Y = HEAD[1] + y; pon(gira(junta([new THREE.SphereGeometry(0.13, 14, 10).scale(1, 1, 0.8).translate(0, Y, z), mechon([0.03, Y, z], [0.3, Y + 0.06, z - 0.22], [0.4, Y - 0.38, z - 0.3], 0.15, 0.3), mechon([-0.03, Y, z], [-0.26, Y + 0.16, z - 0.26], [-0.52, Y - 0.16, z - 0.36], 0.15, 0.3)])), color, 0.022);
  return { gira, k };
}

/** La pañoleta de Usopp: con los goggles de francotirador en la frente. */
function conGoggles(pon, color, linea) {
  const { gira, k } = panoleta(pon, color, linea), o = [], l = [];
  for (const s of [-1, 1]) { const [x, y, z] = enCabeza(s * 19, 30, k * 1.03), at = (g) => g.rotateX(-0.5).rotateY(s * 0.32).translate(x, y, z); o.push(at(new THREE.TorusGeometry(0.15, 0.04, 10, 26))); l.push(at(new THREE.CylinderGeometry(0.145, 0.145, 0.05, 24).rotateX(Math.PI / 2))); }
  o.push(new THREE.TorusGeometry(1, 0.04, 8, 56).rotateX(Math.PI / 2).scale(0.69 * k * 0.93, 1.3, 0.6 * k * 0.93).translate(0, HEAD[1] + 0.21, 0)); pon(gira(junta(o)), "#3a3440", 0.018); pon(gira(junta(l)), "#ffd45a", 0);
}
/** Falda de tablitas con su cinturón. */
function tablitas(pon, color, cinto) {
  const N = 72, M = 6, pos = [], idx = []; for (let i = 0; i <= M; i++) for (let j = 0; j < N; j++) { const k = i / M, a = (j / N) * 6.28319, r = 0.435 + k * 0.17 + Math.cos(a * 12) * 0.022 * k; pos.push(Math.sin(a) * r, 0.16 - k * 0.32, Math.cos(a) * r * 0.86); }
  for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * N + j, w = i * N + ((j + 1) % N); idx.push(q, q + N, w, w, q + N, w + N); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, color, 0.026);
  pon(new THREE.TorusGeometry(0.44, 0.036, 8, 48).rotateX(Math.PI / 2).scale(1, 1, 0.86).translate(0, 0.16, 0), cinto, 0.014);
}
/** Zapatilla de ballet con su listón (`s` = de qué lado). */
function zapatilla(pon, s) {
  pon(new THREE.SphereGeometry(1, 28, 20).scale(0.2, 0.13, 0.275).rotateY(s * 0.1).translate(s * 0.3, -0.395, 0.09), "#ff9fc8", 0.026);
  pon(junta([-0.245, -0.17].map((y, i) => new THREE.TorusGeometry(0.125, 0.026, 8, 26).rotateX(Math.PI / 2 + (i ? -0.35 : 0.35)).translate(s * 0.285, y, 0.01))), "#ff5d9a", 0.01);
}
/** Una placa curva pegada a la cabeza, entre dos ángulos de ancho y dos de alto. */
function placa(az0, az1, el0, el1, k, N = 26, M = 8) { const pos = [], idx = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) pos.push(...enCabeza(az0 + ((az1 - az0) * i) / N, el0 + ((el1 - el0) * j) / M, k)); for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i, w = q + N + 1; idx.push(q, q + 1, w + 1, q, w + 1, w); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
/** Una vuelta de peluche: bolitas alrededor de un aro. */
const peluche = (n, rx, rz, y, r, desde = 0, hasta = 6.2832) => Array.from({ length: n }, (_, i) => { const a = desde + ((hasta - desde) * i) / (Math.abs(hasta - desde) > 6.28 ? n : n - 1); return new THREE.SphereGeometry(r * (i % 2 ? 1 : 0.88), 10, 8).translate(Math.sin(a) * rx, y, Math.cos(a) * rz); });
/** Una pierna del short de boxeo: campana ancha, con su franja blanca a un lado. `s` = 1 la izquierda. */
const pierna = (pon, s) => { const g = new THREE.CylinderGeometry(0.225, 0.285, 0.36, 26, 1, true).scale(1, 1, 1.06).rotateZ(s * 0.26).translate(s * 0.265, -0.1, 0.02); pon(g, "jugador", 0.022); pon(new THREE.CylinderGeometry(0.287, 0.293, 0.055, 26, 1, true).scale(1, 1, 1.06).translate(0, -0.165, 0).rotateZ(s * 0.26).translate(s * 0.265, -0.1, 0.02), "#fff6e6", 0.016); pon(new THREE.CylinderGeometry(0.232, 0.291, 0.35, 8, 1, true, s > 0 ? Math.PI / 2 - 0.26 : -Math.PI / 2 - 0.26, 0.52).scale(1, 1, 1.06).rotateZ(s * 0.26).translate(s * 0.265, -0.1, 0.02), "#fff6e6", 0); };
/** Una bota de boxeo: caña alta, suela y agujetas de su color. */
const bota = (pon, s) => { const x = s * 0.36; pon(junta([new THREE.SphereGeometry(1, 22, 14).scale(0.135, 0.115, 0.215).translate(x, -0.385, 0.1), new THREE.CylinderGeometry(0.112, 0.12, 0.2, 20).translate(x - s * 0.02, -0.27, 0.0)]), "#fff6e6", 0.022); pon(new THREE.CylinderGeometry(1, 1, 0.055, 26).scale(0.142, 1, 0.225).translate(x, -0.465, 0.1), "jugador", 0.018); pon(new THREE.TorusGeometry(0.118, 0.024, 8, 24).rotateX(Math.PI / 2).translate(x - s * 0.02, -0.175, 0), "jugador", 0.012); pon(junta([0, 1, 2].map((i) => new THREE.CapsuleGeometry(0.014, 0.11, 4, 6).rotateZ(Math.PI / 2 + (i % 2 ? 0.35 : -0.35)).translate(x, -0.3 - i * 0.032, 0.125 + i * 0.05))), "jugador", 0); };
/** Un taco de futbol: negro con sus rayas y la calceta del color de su equipo. */
const taco = (pon, s) => { const x = s * 0.33; pon(new THREE.SphereGeometry(1, 24, 16).scale(0.15, 0.115, 0.25).rotateY(s * 0.06).translate(x, -0.395, 0.1), "#2c2a33", 0.024); pon(junta([0, 1].map((i) => new THREE.TorusGeometry(0.118, 0.016, 6, 22, 3.6).rotateZ(-0.23).rotateX(0.2).scale(1.2, 1, 1).translate(x, -0.39, 0.1 + i * 0.075))), "#ffffff", 0); pon(new THREE.CylinderGeometry(0.163, 0.15, 0.17, 22).translate(x - s * 0.03, -0.245, 0.01), "jugador", 0.022); pon(new THREE.TorusGeometry(0.158, 0.028, 8, 24).rotateX(Math.PI / 2).translate(x - s * 0.03, -0.165, 0.01), "#fff6e6", 0.012); pon(junta([-1, 1].flatMap((a) => [-0.1, 0.08, 0.24].map((z) => new THREE.CylinderGeometry(0.026, 0.02, 0.05, 8).translate(x + a * 0.07, -0.5, z)))), "#fff6e6", 0); };
export const CODIGO = {
  // ---------- Ace ----------
  pelo_ace(pon) { // sin patillas: los lados acaban arriba de la oreja y las mejillas quedan libres
    const list = [liso(1.055, 0.1, 0.07)]; for (const [az, w] of [[106, 0], [126, 1], [148, 0], [170, 1], [-168, 0], [-146, 1], [-124, 0], [-106, 1]]) list.push(mechon(enCabeza(az, -2, 0.98), enCabeza(az + (w ? 6 : -4), -26, 1.22), enCabeza(az + (w ? 12 : -8), -50, 1.14), 0.17));
    for (const s of [-1, 1]) for (const [az, m, to, el] of [[60, 68, 74, 8], [80, 90, 97, -12]]) list.push(mechon(enCabeza(s * az, 52, 0.98), enCabeza(s * m, 26, 1.13), enCabeza(s * to, el, 1.06), 0.15));
    for (const [az, to] of [[-34, -44], [-14, -26], [10, 20], [32, 46]]) list.push(mechon(enCabeza(az, 52, 0.99), enCabeza((az + to) / 2, 38, 1.14), enCabeza(to, 17, 1.09), 0.125));
    pon(junta(list), "#23202b", 0.028);
  },
  ace_sombrero(pon) { // vaquero naranja, con sus dos caritas (la feliz y la enojada) y las cuentas rojas
    const tilt = -0.1, crown = new THREE.SphereGeometry(1, 36, 24, 0, 6.29, 0, 1.72), p = crown.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), dent = Math.max(0, y - 0.55) * Math.exp(-x * x * 9) * 0.55; p.setXYZ(i, x * 0.6 * (1 - Math.max(0, y) * 0.1), 1.44 + y * 0.52 - dent, z * 0.56); } crown.computeVertexNormals();
    pon(giraX(crown, tilt), "#f0832b", 0.034); pon(giraX(ala(0.5, 1.02, 1.44, (a) => 0.36 * Math.sin(a) ** 2 - 0.05 * Math.cos(a), 0.92), tilt), "#f0832b", 0.03);
    const beads = []; for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283; beads.push(new THREE.SphereGeometry(0.058, 10, 8).translate(Math.sin(a) * 0.625, 1.545, Math.cos(a) * 0.585)); } pon(giraX(junta(beads), tilt), "#d92f2b", 0.016);
    for (const s of [-1, 1]) { const x = s * 0.17, at = (g, z) => giraX(g.rotateX(-0.12).translate(x, 1.7, 0.555 + z), tilt); pon(at(new THREE.CylinderGeometry(0.135, 0.135, 0.05, 22).rotateX(Math.PI / 2), 0), "#58b7ec", 0.02);
      const ink = [-1, 1].map((k) => new THREE.SphereGeometry(0.021, 8, 6).translate(k * 0.047, 0.03, 0)); ink.push(new THREE.TorusGeometry(0.062, 0.013, 6, 14, Math.PI).rotateZ(s < 0 ? Math.PI : 0).translate(0, s < 0 ? -0.018 : -0.082, 0)); pon(at(junta(ink), 0.032), "#1b1720", 0); }
  },
  ace_collar(pon) { const b = []; for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; b.push(new THREE.SphereGeometry(0.062, 10, 8).translate(Math.sin(a) * 0.32, 0.55 - Math.max(0, Math.cos(a)) * 0.13, Math.cos(a) * 0.3 + 0.02)); } pon(junta(b), "#d92f2b", 0.018); },
  // ---------- Foxy ----------
  pelo_foxy(pon, tono = "#54477c", punta = "#e98aa0") { // partido en dos: las dos mitades se paran como orejas de zorro
    const list = [casco(1.045), liso(1.03, 0.05, 0.03)], filo = [];
    for (const s of [-1, 1]) {
      list.push(mechon(enCabeza(s * 34, 46, 0.86), enCabeza(s * 44, 66, 1.5), [s * 0.86, 2.12, -0.02], 0.34, 0.72, 0.62), mechon(enCabeza(s * 72, 26, 0.9), enCabeza(s * 82, 40, 1.4), [s * 1.12, 1.62, -0.08], 0.24, 0.7, 0.7), mechon(enCabeza(s * 100, -8, 0.95), enCabeza(s * 104, -14, 1.35), [s * 1.06, 1.12, -0.16], 0.19, 0.7, 0.75), mechon(enCabeza(s * 26, 50, 0.98), enCabeza(s * 40, 34, 1.18), enCabeza(s * 62, 16, 1.12), 0.14));
      filo.push(mechon(enCabeza(s * 36, 58, 1.12), enCabeza(s * 46, 66, 1.62), [s * 0.82, 2.0, 0.11], 0.15, 0.4, 0.7));
    }
    for (const az of [140, 165, -165, -140]) list.push(mechon(enCabeza(az, -10, 0.98), enCabeza(az, -30, 1.25), enCabeza(az * 1.02, -46, 1.2), 0.17));
    pon(junta(list), tono, 0.03); pon(junta(filo), punta, 0);
  },
  /** El mismo pelo en azul noche: en el stream no se usa morado ni rosa (OBS los recorta). */ pelo_foxy_box(pon) { CODIGO.pelo_foxy(pon, "#39457e", "#f0924a"); },
  foxy_nariz(pon) { pon(new THREE.SphereGeometry(0.155, 24, 18).scale(1.05, 1, 1.05).translate(0, 1.05, 0.7), "#e8402f", 0.026); pon(new THREE.SphereGeometry(0.04, 12, 10).scale(1.3, 1, 0.6).translate(-0.05, 1.12, 0.84), "#ffd9cf", 0); },
  foxy_cuello(pon) { // el cuello de feria: picos amarillos y morados con cascabel
    const pico = (a, c) => { const g = new THREE.ConeGeometry(0.15, 0.36, 4, 1).scale(1, 1, 0.35).rotateX(Math.PI).translate(0, -0.13, 0).rotateX(-0.95).translate(0, 0.52, 0.27).rotateY(a); return [g, new THREE.SphereGeometry(0.048, 10, 8).translate(0, -0.33, 0).rotateX(-0.95).translate(0, 0.52, 0.27).rotateY(a), c]; }, picos = Array.from({ length: 10 }, (_, i) => pico((i / 10) * 6.283, i % 2));
    pon(junta(picos.filter((q) => q[2]).map((q) => q[0])), "#ffcf3f", 0.018); pon(junta(picos.filter((q) => !q[2]).map((q) => q[0])), "#8a5ad0", 0.018); pon(junta(picos.map((q) => q[1])), "#fff2b8", 0.012); pon(new THREE.TorusGeometry(0.29, 0.07, 10, 30).rotateX(Math.PI / 2).translate(0, 0.54, 0.02), "#ffcf3f", 0.018);
  },
  // ---------- Boa Hancock ----------
  boa_pelo(pon) { // negro, con el fleco derechito y los dos mechones largos a los lados (corte de princesa)
    const list = [liso(1.06, 0.07, 0.045)];
    for (const [az, to] of [[-40, -43], [-27, -29], [-13, -14], [0, 0], [13, 14], [27, 29], [40, 43]]) list.push(mechon(enCabeza(az * 0.8, 64, 0.99), enCabeza((az + to) / 2, 46, 1.13), enCabeza(to, 19, 1.075), 0.12));
    for (const s of [-1, 1]) list.push(mechon(enCabeza(s * 54, 46, 0.98), enCabeza(s * 62, 0, 1.12), [s * 0.6, 0.42, 0.3], 0.13, 0.6), mechon(enCabeza(s * 70, 38, 0.98), enCabeza(s * 78, -8, 1.14), [s * 0.66, 0.36, 0.12], 0.15, 0.6));
    pon(junta(list), "#2a2342", 0.028); pon(junta([-1, 1].map((s) => mechon(enCabeza(s * 20, 66, 1.075), enCabeza(s * 34, 58, 1.1), enCabeza(s * 50, 46, 1.09), 0.05, 0.35))), "#5a4c86", 0); // el brillo
  },
  boa_melena(pon) { // lo largo va pegado a la espalda: así voltea la cabeza y el pelo no se le mete al cuerpo
    const list = []; for (const [x, w, l] of [[-0.44, 0.2, 0.06], [-0.24, 0.23, -0.06], [0, 0.25, -0.1], [0.24, 0.23, -0.06], [0.44, 0.2, 0.06]]) list.push(mechon([x * 0.8, 1.02, -0.42], [x * 1.25, 0.5, -0.66], [x * 1.1, -0.26 + l, -0.5], w, 0.6));
    pon(junta(list), "#2a2342", 0.028);
  },
  boa_aretes(pon) { // dos serpientes doradas
    const list = []; for (const s of [-1, 1]) { const x = s * 0.72; list.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 15 }, (_, i) => { const k = i / 14, a = k * 9.4; return V(x + Math.sin(a) * 0.05, 0.92 - k * 0.36, 0.2 + Math.cos(a) * 0.05); })), 44, 0.022, 7), new THREE.SphereGeometry(0.042, 12, 10).scale(1, 0.8, 1.35).translate(x + 0.01, 0.55, 0.235), new THREE.SphereGeometry(0.045, 12, 10).translate(x, 0.95, 0.24)); } pon(junta(list), "#ffc93c", 0.012);
  },
  boa_blusa(pon) { // cruzada, del color de quien juega, con filos dorados
    const g = new THREE.CylinderGeometry(0.335, 0.455, 0.42, 52, 8, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getX(i), p.getZ(i)), k = 1 + 0.05 * Math.sin((y / 0.42 + 0.5) * 3.14159); let yy = y + 0.33; if (y > 0.19) yy -= 0.17 * Math.max(0, 1 - Math.abs(a) / 0.62); p.setXYZ(i, p.getX(i) * k, yy, p.getZ(i) * k * 0.88); } g.computeVertexNormals(); pon(g, "jugador", 0.026);
    const filo = [-1, 1].map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.235, 0.545, 0.235), V(s * 0.15, 0.46, 0.33), V(0, 0.365, 0.375), V(-s * 0.13, 0.26, 0.395), V(-s * 0.25, 0.14, 0.375)]), 26, 0.021, 7)); pon(junta(filo), "#ffc93c", 0.01);
    pon(new THREE.OctahedronGeometry(0.055).scale(1, 1.2, 0.6).translate(0, 0.365, 0.41), "#ff5d9a", 0.012);
  },
  boa_falda(pon) { // larga y abierta de un lado, con su cinturón de serpiente
    const N = 96, M = 10, pos = [], idx = [], abre = 0.62, A = (j) => abre + (j / N) * (6.28319 - 0.62); for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) { const k = i / M, a = A(j) - (1 - k) * 0.3 * Math.max(0, 1 - Math.abs(j / N - 0.5) * 2 < 0.12 ? 1 : 0), r = 0.45 + k * 0.17 + Math.cos(a * 9) * 0.02 * k; pos.push(Math.sin(a) * r, 0.16 - k * 0.6, Math.cos(a) * r * 0.88); }
    for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * (N + 1) + j; idx.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "#6b3a94", 0.024);
    const orilla = (k, grosor) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, n) => { const a = A((n / 59) * N), r = 0.455 + k * 0.17 + Math.cos(a * 9) * 0.02 * k; return V(Math.sin(a) * r, 0.16 - k * 0.6, Math.cos(a) * r * 0.88); })), 140, grosor, 6); pon(orilla(0.97, 0.022), "#ffc93c", 0.01);
    const flor = []; for (let i = 0; i < 11; i++) { const a = 1.1 + (i / 11) * 5.2, k = i % 2 ? 0.42 : 0.7, r = 0.468 + k * 0.17 + Math.cos(a * 9) * 0.02 * k; for (let q = 0; q < 5; q++) { const b = (q / 5) * 6.283; flor.push(new THREE.SphereGeometry(0.03, 8, 6).scale(1, 1, 0.3).translate(Math.cos(b) * 0.038, Math.sin(b) * 0.038, 0).rotateY(a).translate(Math.sin(a) * r, 0.16 - k * 0.6, Math.cos(a) * r * 0.88)); } } pon(junta(flor), "#ffb3d6", 0);
    pon(junta([new THREE.TorusGeometry(0.46, 0.035, 9, 60).rotateX(Math.PI / 2).scale(1, 1, 0.88).translate(0, 0.15, 0), new THREE.SphereGeometry(0.075, 16, 12).scale(1.25, 0.85, 0.7).translate(0.12, 0.15, 0.42)]), "#ffc93c", 0.014); pon(new THREE.SphereGeometry(0.017, 8, 6).translate(0.15, 0.17, 0.47), "#d8335f", 0);
  },
  // ---------- Las Kuja (quienes se salvan de Hancock) ----------
  pelo_kuja(pon) { CODIGO.pelo_nami((g, c, l) => pon(g, "#8a5236", l)); },
  kuja_tocado(pon) { // la vincha de su color con su piedra y dos plumas
    const t = -0.16, gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], 0), k = 1.13; pon(gira(new THREE.CylinderGeometry(0.93, 1, 0.19, 56, 2, true).scale(0.69 * k, 1, 0.6 * k).translate(0, HEAD[1] + 0.2, 0)), "jugador", 0.024);
    pon(gira(junta([0.105, 0.295].map((y, i) => new THREE.TorusGeometry(1, 0.026, 8, 56).rotateX(Math.PI / 2).scale(0.69 * k * (i ? 0.935 : 1), 1, 0.6 * k * (i ? 0.935 : 1)).translate(0, HEAD[1] + y, 0)))), "#ffc93c", 0.01); pon(gira(new THREE.OctahedronGeometry(0.115).scale(1, 1.15, 0.5).translate(0, HEAD[1] + 0.21, 0.6 * k)), "#ffffff", 0.018);
    pon(gira(junta([[0.5, 0.2, 1], [0.56, 0.02, 0.84]].map(([x, z, l]) => mechon([x, 1.3, z], [x + 0.34 * l, 1.72, z - 0.05], [x + 0.2 * l, 2.0 * (0.9 + l * 0.1), z - 0.22], 0.045, 2.9)))), "#fff6e6", 0.018); pon(gira(junta([[0.5, 0.2, 1], [0.56, 0.02, 0.84]].map(([x, z, l]) => mechon([x + 0.27 * l, 1.66, z - 0.02], [x + 0.31 * l, 1.86, z - 0.1], [x + 0.21 * l, 2.02 * (0.9 + l * 0.1), z - 0.215], 0.05, 1.9)))), "jugador", 0.01);
  },
  kuja_falda(pon) { // piel de leopardo, en picos
    const N = 80, M = 5, pos = [], idx = [], R = (a, k) => 0.445 + k * 0.15, Y = (a, k) => 0.16 - k * (0.27 + 0.075 * Math.abs(((a * 7) / 3.14159) % 2 - 1)); for (let i = 0; i <= M; i++) for (let j = 0; j < N; j++) { const k = i / M, a = (j / N) * 6.28319; pos.push(Math.sin(a) * R(a, k), Y(a, k), Math.cos(a) * R(a, k) * 0.88); }
    for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * N + j, w = i * N + ((j + 1) % N); idx.push(q, q + N, w, w, q + N, w + N); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "#f0b04a", 0.026);
    const m = []; for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283 + (i % 2) * 0.08, k = i % 2 ? 0.34 : 0.68, r = R(a, k) + 0.006; m.push(new THREE.SphereGeometry(0.036, 9, 6).scale(1.15, 0.85, 0.25).rotateY(a).translate(Math.sin(a) * r, Y(a, k), Math.cos(a) * r * 0.88)); } pon(junta(m), "#6b3a22", 0); pon(new THREE.TorusGeometry(0.45, 0.034, 8, 48).rotateX(Math.PI / 2).scale(1, 1, 0.88).translate(0, 0.16, 0), "#7a4a30", 0.012);
  },
  // ---------- Los que saquean ----------
  saqueo_panuelo(pon) { // la pañoleta con lunares, de su color
    const { gira, k } = panoleta(pon, "jugador", "#2a1220"), l = []; for (const [az, el] of [[0, 30], [-42, 34], [42, 34], [-22, 56], [22, 56], [84, 36], [-84, 36], [66, 60], [-66, 60], [126, 40], [-126, 40], [180, 52], [180, 24]]) { const q = enCabeza(az, el, k * 1.0), n = V(q[0] / 0.476, (q[1] - HEAD[1]) / 0.29, q[2] / 0.36).normalize(); l.push(new THREE.SphereGeometry(0.075, 14, 8).scale(1, 1, 0.18).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n)).translate(...q)); }
    pon(gira(junta(l)), "#ffffff", 0);
  },
  saqueo_parche(pon) { // el parche, con su cordón
    const [x, y, z] = enCabeza(38, 7, 1.0), n = V(x / 0.476, (y - HEAD[1]) / 0.29, z / 0.36).normalize(), at = (g) => g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n)).translate(x, y, z);
    pon(at(new THREE.SphereGeometry(0.17, 22, 14).scale(1, 1.02, 0.32)), "#1d1826", 0.016); pon(junta([[[38, 12], [26, 24], [14, 36]], [[44, 10], [70, 12], [100, 16], [140, 18]]].map((l) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l.map(([az, el]) => V(...enCabeza(az, el, 1.012)))), 20, 0.02, 7))), "#1d1826", 0);
  },
  // ---------- Garp, para verlo de cerca ----------
  pelo_garp_corto(pon) { // canoso, corto y peinado hacia atrás, con la barba cerrada
    const list = [liso(1.055, 0.07, 0.035)];
    for (const [az, w] of [[-58, 0.13], [-35, 0.15], [-12, 0.16], [12, 0.16], [35, 0.15], [58, 0.13]]) list.push(mechon(enCabeza(az, 40, 0.98), enCabeza(az * 1.1, 66, 1.34), enCabeza(az * 1.5, 88, 1.24), w * 1.25, 0.62)); // el copete, hacia atrás
    for (const [az, to] of [[112, 128], [142, 154], [180, 180], [-142, -154], [-112, -128]]) list.push(mechon(enCabeza(az, -8, 0.98), enCabeza((az + to) / 2, -26, 1.17), enCabeza(to, -40, 1.24), 0.16, 0.5)); // la nuca
    for (const s of [-1, 1]) for (const [az, el, to, k, r] of [[70, 14, -16, 1.12, 0.15], [63, -12, -38, 1.15, 0.16], [47, -34, -58, 1.18, 0.17], [25, -48, -74, 1.2, 0.17]]) list.push(mechon(enCabeza(s * az, el, 0.95), enCabeza(s * (az + 1), (el + to) / 2, 1.1), enCabeza(s * (az - 3), to, k), r, 0.5)); // patillas y barba
    list.push(mechon(enCabeza(0, -52, 0.95), enCabeza(0, -62, 1.14), enCabeza(0, -80, 1.28), 0.16, 0.6)); pon(junta(list), "#c6cad3", 0.026);
    pon(junta([-1, 1].map((s) => mechon(enCabeza(s * 1, -12, 1.0), enCabeza(s * 11, -11, 1.09), enCabeza(s * 25, -22, 1.05), 0.068, 0.7))), "#c6cad3", 0.02);
  },
  // ---------- Usopp ----------
  pelo_usopp(pon) { // negro y chino: puros rizos que se esponjan abajo de la pañoleta
    const list = [casco(1.03)]; for (let r = 0; r < 4; r++) { const el = [16, -4, -24, -42][r], n = [13, 13, 12, 9][r]; for (let i = 0; i < n; i++) { const az = 64 + r * 2 + (i / (n - 1)) * (232 - r * 4), [x, y, z] = enCabeza(az, el, [1.05, 1.16, 1.2, 1.14][r]); list.push(new THREE.SphereGeometry([0.15, 0.175, 0.18, 0.16][r] + (i % 2) * 0.02, 12, 9).translate(x, y, z)); } }
    pon(junta(list), "#241f2a", 0.026);
  },
  usopp_panuelo(pon) { conGoggles(pon, "#8f9a3e", "#5d6526"); }, // la pañoleta verde olivo con sus goggles de francotirador
  cazador_panuelo(pon) { conGoggles(pon, "jugador", "#2a1220"); }, // la misma, del color de quien juega
  usopp_nariz(pon) { pon(new THREE.CapsuleGeometry(0.075, 0.44, 8, 18).rotateX(Math.PI / 2 - 0.1).translate(0, 1.03, 0.83), "#fdf6f0", 0.026); }, // la nariz que lo dice todo
  usopp_tirantes(pon) { // el overol café: peto y tirantes
    pon(junta([-1, 1].map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.17, 0.2, 0.36), V(s * 0.2, 0.42, 0.3), V(s * 0.2, 0.55, 0.05), V(s * 0.17, 0.4, -0.26), V(s * 0.1, 0.1, -0.36)]), 22, 0.05, 8))), "#b98a4a", 0.02);
  },
  // ---------- Sabo ----------
  pelo_sabo(pon) {
    const list = [casco(1.05)]; for (const [az, w] of [[62, 1], [90, 0], [120, 1], [150, 0], [180, 1], [-150, 0], [-120, 1], [-90, 0], [-62, 1]]) list.push(mechon(enCabeza(az, 4, 0.98), enCabeza(az + (w ? 5 : -5), -24, 1.3), enCabeza(az + (w ? 18 : -18), -34, 1.36), 0.17));
    for (const [az, to] of [[-30, -48], [-8, -30], [12, 30], [34, 50]]) list.push(mechon(enCabeza(az, 54, 0.99), enCabeza((az + to) / 2, 36, 1.17), enCabeza(to, 12, 1.12), 0.14));
    pon(junta(list), "#f6cf4e", 0.028);
  },
  sabo_sombrero(pon) { // de copa, con los goggles azules
    const t = -0.06, body = new THREE.LatheGeometry([[0, 2.16], [0.5, 2.16], [0.56, 2.12], [0.53, 1.9], [0.5, 1.66], [0.53, 1.42], [0.56, 1.36]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 40);
    pon(giraX(body, t), "#26283a", 0.034); pon(giraX(ala(0.46, 0.93, 1.42, (a) => 0.16 * Math.sin(a) ** 2, 0.92), t), "#26283a", 0.03);
    pon(giraX(new THREE.CylinderGeometry(0.535, 0.55, 0.13, 40, 1, true).translate(0, 1.56, 0), t), "#8a5a34", 0.014);
    for (const s of [-1, 1]) { const at = (g, z) => giraX(g.rotateY(s * 0.32).translate(s * 0.2, 1.6, 0.5 + z), t); pon(at(new THREE.TorusGeometry(0.135, 0.045, 10, 26), 0), "#e0ad48", 0.018); pon(at(new THREE.SphereGeometry(0.125, 18, 12).scale(1, 1, 0.35), 0), "#6fd0ff", 0); }
  },
  sabo_corbata(pon) { pon(junta([[0, 0.5, 0.3, 0.13], [-0.09, 0.43, 0.3, 0.1], [0.1, 0.42, 0.3, 0.1], [0, 0.36, 0.33, 0.105], [0.01, 0.27, 0.335, 0.075]].map(([x, y, z, r]) => new THREE.SphereGeometry(r, 14, 10).scale(1, 1, 0.6).translate(x, y, z))), "#ffffff", 0.02); },
  // ---------- Gladiador del Coliseo (el disfraz de Luffy en Dressrosa) ----------
  glad_casco(pon) {
    const t = -0.17, Y = 1.3, dome = new THREE.SphereGeometry(1, 40, 24, 0, 6.29, 0, 1.7), p = dome.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.745, Y + p.getY(i) * 0.5, p.getZ(i) * 0.66 - 0.02); dome.computeVertexNormals(); pon(giraX(dome, t), "#f6b93c", 0.034);
    pon(giraX(ala(0.71, 0.95, Y - 0.03, (a) => -0.12 * Math.max(0, -Math.cos(a)), 0.92), t), "#f6b93c", 0.03);
    pon(giraX(new THREE.TorusGeometry(0.75, 0.055, 10, 48).rotateX(Math.PI / 2).scale(1, 1, 0.89).translate(0, Y + 0.03, -0.02), t), "#fff0c0", 0.018);
    const gemas = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; gemas.push(new THREE.SphereGeometry(0.062, 12, 10).translate(Math.sin(a) * 0.78, Y + 0.03, Math.cos(a) * 0.695 - 0.02)); } pon(giraX(junta(gemas), t), "jugador", 0.014);
    // Cresta: plumas de su color, de la frente a la nuca
    const riel = []; for (let i = 0; i <= 16; i++) { const a = -0.5 + (i / 16) * 2.2; riel.push(V(0, Y + Math.cos(a) * 0.51, -Math.sin(a) * 0.67 - 0.02)); } pon(giraX(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(riel), 30, 0.075, 10), t), "#fff0c0", 0.018);
    const plumas = []; for (let i = 0; i < 15; i++) { const k = i / 14, a = -0.42 + k * 2.1, c = Math.cos(a), s = Math.sin(a), l = 0.36 + Math.sin(k * 2.6 + 0.35) * 0.2, q = a + 0.38, x = i % 2 ? 0.02 : -0.02; plumas.push(mechon([x, Y + c * 0.5, -s * 0.66 - 0.02], [x, Y + c * 0.5 + Math.cos(q) * l * 0.6, -s * 0.66 - Math.sin(q) * l * 0.6], [x, Y + c * 0.5 + Math.cos(q + 0.25) * l, -s * 0.66 - Math.sin(q + 0.25) * l], 0.105, 1.25)); } pon(giraX(junta(plumas), t), "jugador", 0.024);
    // Alitas a los lados
    for (const s of [-1, 1]) pon(giraX(junta([[0.42, 0.2, 0.11], [0.3, 0.32, 0.095], [0.16, 0.4, 0.08]].map(([y, z, r]) => mechon([s * 0.72, Y + 0.05, 0.02], [s * 0.86, Y + 0.05 + y * 0.6, -z * 0.5], [s * 0.86, Y + 0.05 + y, -z], r, 0.45))), t), "#ffffff", 0.022);
  },
  // ---------- Gan Fall ----------
  gan_casco(pon) { // plateado, con la visera levantada, sus dos alitas y el penacho
    const Y = 1.2, k = 1.09, dome = new THREE.SphereGeometry(1, 40, 24, 0, 6.2832, 0, 1.62).scale(0.69 * k, 0.56 * k, 0.6 * k).translate(0, Y, -0.03), gira = (g) => giraX(g, -0.2); pon(gira(dome), "#d9e2ec", 0.034);
    pon(gira(new THREE.TorusGeometry(1, 0.06, 10, 48).rotateX(Math.PI / 2).scale(0.69 * k, 1, 0.6 * k).translate(0, Y - 0.02, -0.03)), "#f3c64a", 0.02);
    const vis = new THREE.SphereGeometry(1, 34, 12, 0.62, 1.9, 0.72, 0.62).scale(0.69 * 1.19, 0.56 * 1.19, 0.6 * 1.24).translate(0, Y + 0.02, -0.02); pon(gira(vis), "#aebccb", 0.026); pon(gira(junta([-0.3, -0.15, 0, 0.15, 0.3].map((x) => new THREE.BoxGeometry(0.05, 0.16, 0.04).rotateX(-0.75).translate(x, Y + 0.43, 0.575 - x * x * 0.7)))), "#39465a", 0);
    const pl = []; for (let i = 0; i < 9; i++) { const q = i / 8, a = 0.1 + q * 1.3, c = Math.cos(a), s = Math.sin(a), l = 0.5 - q * 0.12; pl.push(mechon([0, Y + c * 0.58, -s * 0.62], [0, Y + c * 0.58 + Math.cos(a + 0.3) * l * 0.7, -s * 0.62 - Math.sin(a + 0.3) * l * 0.7], [0, Y + c * 0.58 + Math.cos(a + 0.9) * l, -s * 0.62 - Math.sin(a + 0.9) * l], 0.12, 1.1)); } pon(gira(junta(pl)), "#ff6f5a", 0.024);
    for (const s of [-1, 1]) pon(gira(junta([[0.46, 0.2, 0.12], [0.32, 0.34, 0.1], [0.17, 0.42, 0.085]].map(([y, z, r]) => mechon([s * 0.74, Y + 0.04, 0.05], [s * 0.9, Y + 0.04 + y * 0.6, -z * 0.5], [s * 0.94, Y + 0.04 + y, -z], r, 0.45)))), "#ffffff", 0.022);
  },
  gan_barba(pon) { // bigotes caídos y barba en punta, con las mejillas libres
    const l = []; for (const s of [-1, 1]) for (const [x, y, r] of [[0.5, 0.52, 0.1], [0.36, 0.36, 0.115]]) l.push(mechon([s * 0.03, 0.965, 0.6], [s * x * 0.75, 0.95, 0.68], [s * x, y, 0.58], r, 0.6)); for (const [x, y, r] of [[-0.17, 0.3, 0.12], [0.17, 0.3, 0.12], [-0.07, 0.12, 0.13], [0.07, 0.12, 0.13], [0, 0.02, 0.14]]) l.push(mechon([x * 0.8, 0.8, 0.53], [x * 1.1, 0.6, 0.68], [x * 0.5, y, 0.6], r, 0.65)); pon(junta(l), "#ffffff", 0.024);
    pon(junta([-1, 1].map((s) => mechon([s * 0.18, 1.265, 0.57], [s * 0.34, 1.33, 0.6], [s * 0.56, 1.2, 0.5], 0.055, 0.7))), "#ffffff", 0.018);
  },
  gan_hombros(pon) { for (const s of [-1, 1]) { pon(junta([0, 1, 2].map((i) => new THREE.SphereGeometry(1, 22, 10, 0, 6.2832, 0, 1.5).scale(0.2 - i * 0.012, 0.15, 0.21 - i * 0.01).rotateZ(-s * (0.35 + i * 0.3)).translate(s * (0.36 + i * 0.055), 0.47 - i * 0.075, 0))), "#d9e2ec", 0.02); } pon(new THREE.TorusGeometry(0.235, 0.06, 10, 34).rotateX(Math.PI / 2).translate(0, 0.545, 0), "#f3c64a", 0.018); pon(new THREE.SphereGeometry(0.075, 14, 10).scale(1, 1.25, 0.6).translate(0, 0.4, 0.33), "#4fb6ee", 0.014); },
  // ---------- Doflamingo ----------
  pelo_doffy(pon) { const list = [casco(1.045)]; for (let r = 0; r < 4; r++) for (let i = 0; i < 9 - r; i++) { const az = -90 + (i / (8 - r)) * 180 + (r % 2) * 9 + (r > 1 ? 180 : 0), el = [44, 62, 58, 28][r]; list.push(mechon(enCabeza(az, el, 0.98), enCabeza(az + 5, el + 9, 1.17), enCabeza(az + 9, el + 20, 1.34), 0.14)); } pon(junta(list), "#f7d65c", 0.026); },
  doffy_lentes(pon, lente = "#ff5a7e") {
    for (const s of [-1, 1]) { const at = (g) => g.rotateY(s * 0.5).translate(s * 0.3, 1.13, 0.545), f = new THREE.Shape(); f.moveTo(s * -0.23, 0.06); f.lineTo(s * 0.27, 0.17); f.quadraticCurveTo(s * 0.31, 0, s * 0.17, -0.12); f.quadraticCurveTo(s * -0.08, -0.17, s * -0.23, 0.06); pon(at(new THREE.ExtrudeGeometry(f, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 2 })), lente, 0.018); }
    pon(junta([new THREE.CylinderGeometry(0.03, 0.03, 0.22, 10).rotateZ(Math.PI / 2).translate(0, 1.16, 0.6)]), "#ffcf4a", 0.014);
  },
  doffy_abrigo(pon, una = "#ff86b8", otra = "#ffb1d2") { // el abrigo de plumas rosas
    const a1 = [], a2 = []; for (let r = 0; r < 6; r++) { const n = 13 + r, y = 0.5 - r * 0.15; for (let i = 0; i < n; i++) { const k = i / (n - 1), a = 0.62 + k * (6.283 - 1.24), w = 0.42 + r * 0.055; (((i + r) % 2) ? a1 : a2).push(mechon([Math.sin(a) * w * 0.8, y + 0.08, Math.cos(a) * w * 0.72], [Math.sin(a) * (w + 0.17), y + 0.04, Math.cos(a) * (w + 0.14)], [Math.sin(a + 0.12) * (w + 0.16), y - 0.24, Math.cos(a + 0.12) * (w + 0.13)], 0.125, 0.6)); } }
    pon(junta(a1), una, 0.024); pon(junta(a2), otra, 0.024);
  },
  // ---------- Buscador de tesoros: la pañoleta del color de quien juega (desde arriba se sabe quién es quién) ----------
  panuelo_pirata(pon) {
    const { gira, k } = panoleta(pon, "jugador", "#2a1220");
    const enDomo = (g, az, el, alto = 1.02) => { const q = enCabeza(az, el, k * alto), n = V(q[0] / 0.476, (q[1] - HEAD[1]) / 0.29, q[2] / 0.36).normalize(), z = V(0, 1, 0).sub(n.clone().multiplyScalar(n.y)).normalize(), m = new THREE.Matrix4().makeBasis(V(0, 0, 0).crossVectors(z, n), z, n).setPosition(...q); return g.applyMatrix4(m); }; // pegado a la tela, viendo para afuera
    // La calavera (enfrente, arriba)
    const hueso = (r) => [new THREE.CapsuleGeometry(0.034, 0.44, 4, 10), ...[-1, 1].flatMap((s) => [-1, 1].map((x) => new THREE.SphereGeometry(0.05, 10, 8).translate(x * 0.036, s * 0.25, 0)))].map((g) => g.scale(1, 1, 0.5).rotateZ(r).translate(0, -0.03, 0));
    pon(gira(junta([...hueso(1.05), ...hueso(-1.05)].map((g) => enDomo(g, 0, 33, 1.0)))), "#ffffff", 0.012);
    pon(gira(junta([new THREE.SphereGeometry(0.155, 20, 14).scale(1, 0.92, 0.42).translate(0, 0.03, 0.02), new THREE.CapsuleGeometry(0.06, 0.08, 4, 10).rotateZ(Math.PI / 2).scale(1, 1, 0.5).translate(0, -0.12, 0.02)].map((g) => enDomo(g, 0, 33)))), "#ffffff", 0.014);
    pon(gira(junta([-1, 1].map((x) => new THREE.SphereGeometry(0.042, 12, 8).scale(1, 1.12, 0.4).translate(x * 0.062, 0.02, 0.078)).concat(new THREE.SphereGeometry(0.018, 8, 6).scale(1, 1, 0.5).translate(0, -0.045, 0.08)).map((g) => enDomo(g, 0, 33)))), "#1b1720", 0);
  },
  // ---------- Nico Robin ----------
  pelo_robin(pon) {
    const list = [casco(1.05)]; for (const [az, x] of [[74, 1], [98, 0], [124, 1], [152, 0], [180, 1], [-152, 0], [-124, 1], [-98, 0], [-74, 1]]) { const a = enCabeza(az, 8, 0.98), b = enCabeza(az, -30, 1.22), c = enCabeza(az + (x ? 5 : -5), -40, 1.05); list.push(mechon(a, [b[0], 0.72, b[2] - 0.04], [c[0] * 0.98, 0.02 + (x ? 0 : 0.08), Math.min(c[2], -0.1) - 0.14], 0.19, 0.55)); }
    for (const [az, to] of [[-38, -44], [-20, -23], [-3, -3], [14, 17], [32, 38]]) list.push(mechon(enCabeza(az, 58, 0.99), enCabeza((az + to) / 2, 42, 1.12), enCabeza(to, 15, 1.06), 0.125)); // fleco derechito
    pon(junta(list), "#262238", 0.028);
  },
  robin_sombrero(pon) {
    const tilt = -0.14, crown = new THREE.SphereGeometry(1, 36, 24, 0, 6.29, 0, 1.72), p = crown.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), dent = Math.max(0, y - 0.55) * Math.exp(-x * x * 9) * 0.6; p.setXYZ(i, x * 0.58 * (1 - Math.max(0, y) * 0.1), 1.46 + y * 0.5 - dent, z * 0.55); } crown.computeVertexNormals();
    pon(giraX(crown, tilt), "#8a5cc9", 0.034); pon(giraX(ala(0.5, 1.0, 1.45, (a) => 0.4 * Math.sin(a) ** 2 - 0.04 * Math.cos(a), 0.92), tilt), "#8a5cc9", 0.03); pon(giraX(new THREE.CylinderGeometry(0.6, 0.625, 0.13, 40, 1, true).scale(1, 1, 0.945).translate(0, 1.55, 0), tilt), "#fff4e4", 0.014);
    const flor = [new THREE.SphereGeometry(0.06, 10, 8).translate(0.3, 1.58, 0.53)]; for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; flor.push(new THREE.SphereGeometry(0.075, 10, 8).scale(1, 1, 0.45).translate(0.3 + Math.cos(a) * 0.1, 1.58 + Math.sin(a) * 0.1, 0.51)); } pon(giraX(junta(flor.slice(1)), tilt), "#ff8fc0", 0.014); pon(giraX(flor[0], tilt), "#ffd23a", 0.01);
  },
  // ---------- Alabasta: el manto del desierto, del color de quien juega, con su cordón dorado ----------
  alabasta_manto(pon) {
    const k = 1.09, dome = new THREE.SphereGeometry(1, 44, 30), p = dome.attributes.position; // cubre arriba, los lados y la nuca; deja libre la cara
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), cara = Math.min(1, Math.max(0, (z - 0.05) * 3.2)) * Math.min(1, Math.max(0, (0.6 - y) * 5)), f = k - cara * 0.24; p.setXYZ(i, x * 0.69 * f, HEAD[1] + y * 0.54 * f + 0.01, z * 0.6 * f); } dome.computeVertexNormals(); pon(dome, "jugador", 0.032);
    const cae = []; for (const [az, w] of [[72, 0], [98, 1], [124, 0], [152, 1], [180, 0], [-152, 1], [-124, 0], [-98, 1], [-72, 0]]) { const a = enCabeza(az, 6, 1.0), b = enCabeza(az, -24, 1.34), c = enCabeza(az, -36, 1.3); cae.push(mechon(a, [b[0], 0.78, b[2]], [c[0], 0.3 - w * 0.07, c[2] - 0.02], 0.215, 0.42)); } pon(junta(cae), "jugador", 0.026);
    for (const d of [0, 0.1]) pon(giraX(new THREE.TorusGeometry(1, 0.052, 10, 52).rotateX(Math.PI / 2).scale(0.69 * k * 0.9, 1, 0.6 * k * 0.9).translate(0, HEAD[1] + 0.25 + d, 0), -0.12), "#ffc93c", 0.016);
    pon(giraX(junta([new THREE.SphereGeometry(0.075, 14, 10).scale(1, 1.25, 0.6).translate(0, HEAD[1] + 0.3, 0.63)]), -0.12), "#4fd0f0", 0.014);
  },
  // ---------- Mr. 5 ----------
  pelo_mr5(pon) { const list = [casco(1.045)]; for (let r = 0; r < 5; r++) { const n = [14, 13, 11, 8, 4][r], el = [6, 26, 45, 63, 80][r]; for (let i = 0; i < n; i++) { const az = r < 2 ? 62 + (i / (n - 1)) * 236 : (i / n) * 360 + r * 17; list.push(mechon(enCabeza(az, el, 0.97), enCabeza(az + 7, el + 4, 1.17), enCabeza(az + 3, el + 9, 1.31), 0.115, 0.95)); } } pon(junta(list), "#2a2430", 0.026); },
  mr5_lentes(pon) { for (const s of [-1, 1]) { const at = (g) => g.rotateY(s * 0.42).translate(s * 0.27, 1.12, 0.56); pon(at(new THREE.CylinderGeometry(0.205, 0.205, 0.06, 30).rotateX(Math.PI / 2)), "#211c2b", 0.02); pon(at(new THREE.SphereGeometry(0.05, 10, 8).scale(1.5, 0.7, 0.3).rotateZ(0.6).translate(-0.07, 0.09, 0.035)), "#ffffff", 0); } pon(junta([new THREE.CylinderGeometry(0.024, 0.024, 0.2, 8).rotateZ(Math.PI / 2).translate(0, 1.14, 0.62)]), "#d9b05a", 0.012); },
  // ---------- Zoro ----------
  zoro_bandana(pon) { const { gira } = panoleta(pon, "#23463a", "#0f1f1a"); pon(gira(liso(1.03, 0.055, 0.045, 1.5)), "#4fb560", 0.024); }, // su bandana de pelear, con el pelo corto y liso asomando atrás
  zoro_aretes(pon) { for (const d of [-0.075, 0, 0.075]) { const [x, , z] = enCabeza(92, -8, 1.02); pon(new THREE.CapsuleGeometry(0.026, 0.12, 6, 12).translate(x, 0.93, z + d), "#ffcf4a", 0.014); } },
  zoro_espadas(pon) { // en la cintura: Wado (blanca) y Kitetsu (roja) envainadas, y la vaina morada de Enma, que trae en la mano
    const pone = (g, i) => g.rotateX(1.2 - i * 0.05).rotateY(0.34 + i * 0.06).translate(0.53 + i * 0.1, 0.12 - i * 0.075, 0.24 - i * 0.05); // el mango hacia adelante, la punta hacia atrás y abajo
    const vaina = (i, color) => { pon(pone(new THREE.CapsuleGeometry(0.062, 1.0, 8, 16).scale(1, 1, 0.78).translate(0, -0.6, 0), i), color, 0.022); pon(pone(junta([new THREE.CylinderGeometry(0.075, 0.075, 0.07, 18).scale(1, 1, 0.8).translate(0, -0.06, 0), new THREE.SphereGeometry(0.07, 16, 12).scale(1, 1.1, 0.8).translate(0, -1.13, 0), new THREE.TorusGeometry(0.066, 0.016, 8, 20).rotateX(Math.PI / 2).scale(1, 1, 0.8).translate(0, -0.3, 0)]), i), "#ffcf4a", 0.014); };
    const mango = (i, tela, rombo) => { pon(pone(new THREE.CylinderGeometry(0.125, 0.125, 0.04, 24).scale(1, 1, 0.82).translate(0, 0, 0), i), "#ffcf4a", 0.018); pon(pone(new THREE.CapsuleGeometry(0.054, 0.3, 8, 14).translate(0, 0.2, 0), i), tela, 0.02); pon(pone(junta([0, 1, 2].map((k) => new THREE.OctahedronGeometry(0.045).scale(0.8, 1, 1.35).translate(0, 0.1 + k * 0.1, 0))), i), rombo, 0); pon(pone(new THREE.CylinderGeometry(0.06, 0.056, 0.05, 14).translate(0, 0.4, 0), i), "#ffcf4a", 0.012); };
    vaina(0, "#fbf7ff"); mango(0, "#fbf7ff", "#b9b2d6"); vaina(1, "#c8263a"); mango(1, "#c8263a", "#2b1420"); vaina(2, "#6a45a8");
  },
  // ---------- Nami ----------
  pelo_nami(pon) { // naranja y corto: los lados a la altura de la barbilla con la punta hacia adelante, y el fleco de lado
    const list = [casco(1.055)]; for (const [az, w] of [[96, 1], [122, 0], [150, 1], [180, 0], [-150, 1], [-122, 0], [-96, 1]]) list.push(mechon(enCabeza(az, 6, 0.98), enCabeza(az, -26, 1.24), enCabeza(az + (w ? 8 : -8), -52, 1.12), 0.18, 0.55));
    for (const s of [-1, 1]) list.push(mechon(enCabeza(s * 66, 34, 0.99), enCabeza(s * 80, -12, 1.2), enCabeza(s * 60, -50, 1.12), 0.15), mechon(enCabeza(s * 84, 20, 0.99), enCabeza(s * 96, -20, 1.24), enCabeza(s * 78, -56, 1.16), 0.17));
    for (const [az, m, to, el, r] of [[22, 0, -30, 22, 0.13], [20, -20, -52, 14, 0.14], [18, -34, -68, 4, 0.13], [26, 40, 56, 16, 0.14], [30, 52, 70, 2, 0.12]]) list.push(mechon(enCabeza(az, 62, 0.99), enCabeza(m, 42, 1.15), enCabeza(to, el, 1.1), r));
    pon(junta(list), "#ff8a2a", 0.028);
  },
  nami_falda(pon) { // con tablitas y sus aros blancos
    tablitas(pon, "#ff9a35", "#ffffff");
    for (const s of [-1, 1]) pon(new THREE.TorusGeometry(0.062, 0.016, 8, 24).rotateX(-0.48).rotateY(s * 0.5).translate(s * 0.245, 0.0, 0.485), "#ffffff", 0);
  },
  // ---------- Enel (sin patillas y sin barba: el gorro le tapa todo el pelo) ----------
  enel_gorro(pon) {
    const k = 1.045, t = -0.24, gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], 0), a = 1.3, y = Math.cos(a) * 0.54 * k, r = Math.sin(a), dome = new THREE.SphereGeometry(1, 44, 26, 0, 6.2832, 0, a), p = dome.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), u = p.getY(i), z = p.getZ(i), atras = Math.max(0, -z) * u * 0.08; p.setXYZ(i, x * 0.69 * k, HEAD[1] + u * 0.54 * k * 1.03, z * 0.6 * k - atras); } dome.computeVertexNormals(); pon(gira(dome), "#eef0fa", 0.032);
    pon(gira(new THREE.TorusGeometry(1, 0.03, 12, 56).rotateX(Math.PI / 2).scale(0.69 * k * r, 1.9, 0.6 * k * r).translate(0, HEAD[1] + y, 0)), "#d9deef", 0.022);
    // Las costuras de la tela, de la frente a la nuca
    pon(gira(junta([-46, -16, 16, 46].map((x) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([14, 38, 62, 84].map((el) => V(...enCabeza(x, el, k * 1.012)))), 18, 0.011, 6)))), "#a9b1cc", 0);
    // Tantito pelo rubio, solo en la nuca (nada a los lados de la cara)
    pon(junta([128, 145, 163, 180, -163, -145, -128].map((az, i) => mechon(enCabeza(az, 16, 0.95), enCabeza(az, -6, 1.07), enCabeza(az + (i % 2 ? 4 : -4), -30, 1.0), 0.12, 0.45))), "#f3dc8c", 0.02);
  },
  enel_orejas(pon) { // los lóbulos larguísimos que le caen hasta el pecho, con su pieza dorada
    const piel = [], oro = [];
    for (const s of [-1, 1]) {
      const c = new THREE.CatmullRomCurve3([[0.71, 1.0, 0.1], [0.765, 0.88, 0.17], [0.7, 0.68, 0.33], [0.57, 0.5, 0.44], [0.47, 0.34, 0.47]].map(([x, y, z]) => V(s * x, y, z)));
      piel.push(new THREE.SphereGeometry(0.115, 16, 12).scale(0.55, 1.15, 0.9).translate(s * 0.7, 1.05, 0.06), new THREE.TubeGeometry(c, 30, 0.034, 10));
      oro.push(new THREE.BoxGeometry(0.125, 0.125, 0.06).rotateZ(0.785).translate(s * 0.465, 0.24, 0.475), new THREE.CylinderGeometry(0.048, 0.048, 0.05, 14).translate(s * 0.467, 0.345, 0.47));
    }
    pon(junta(piel), "#ffd3c4", 0.018); pon(junta(oro), "#ffc93c", 0.018);
  },
  enel_tambores(pon) { // el aro de su espalda con los cuatro tambores y su tomoe
    const Z = -0.6, Y = 1.0, R = 1.14, arco = [V(0.08, 0.36, -0.27), V(0.5, 0.34, -0.5), V(0.95, 0.56, Z)]; for (let i = 0; i <= 30; i++) { const a = -0.08 + (i / 30) * (Math.PI + 0.16); arco.push(V(Math.cos(a) * R, Y + Math.sin(a) * R * 0.94, Z)); } arco.push(V(-0.95, 0.56, Z), V(-0.5, 0.34, -0.5), V(-0.08, 0.36, -0.27));
    pon(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arco), 90, 0.034, 8), "#ffc93c", 0.018);
    const madera = [], oro = [], piel = [], tinta = [];
    for (const g of [16, 62, 118, 164]) {
      const a = (g * Math.PI) / 180, x = Math.cos(a) * R, y = Y + Math.sin(a) * R * 0.94, at = (q) => q.rotateX(-0.1).rotateY(x * -0.1).translate(x, y, Z + 0.06);
      madera.push(at(new THREE.CylinderGeometry(0.285, 0.285, 0.26, 32).rotateX(Math.PI / 2))); for (const z of [-0.12, 0.12]) oro.push(at(new THREE.TorusGeometry(0.29, 0.03, 8, 32).translate(0, 0, z)));
      for (let i = 0; i < 12; i++) { const b = (i / 12) * 6.283; oro.push(at(new THREE.SphereGeometry(0.018, 6, 5).translate(Math.cos(b) * 0.292, Math.sin(b) * 0.292, 0.06))); }
      piel.push(at(new THREE.CylinderGeometry(0.262, 0.262, 0.03, 32).rotateX(Math.PI / 2).translate(0, 0, 0.135)));
      for (let n = 0; n < 3; n++) for (let i = 0; i < 16; i++) { const k = i / 15, b = (n / 3) * 6.283 + a - k * 2.05, d = 0.105 + k * 0.088; tinta.push(at(new THREE.CircleGeometry(0.066 * (1 - k) ** 0.75 + 0.006, 14).translate(Math.cos(b) * d, Math.sin(b) * d, 0.166 + n * 0.0006))); }
    }
    pon(junta(madera), "#9c4a34", 0.026); pon(junta(oro), "#ffc93c", 0.014); pon(junta(piel), "#fff3d6", 0); pon(junta(tinta), "#241a2c", 0);
  },
  enel_brazo(pon) { pon(junta([0.012, 0.055, 0.098].map((d) => new THREE.TorusGeometry(0.098, 0.028, 8, 20).rotateX(Math.PI / 2).rotateZ(0.75).translate(0.43 + d * 0.72, 0.31 - d * 0.72, 0))), "#ffc93c", 0.014); },
  enel_brazo_d(pon) { pon(junta([0.012, 0.055, 0.098].map((d) => new THREE.TorusGeometry(0.098, 0.028, 8, 20).rotateX(Math.PI / 2).rotateZ(-0.75).translate(-0.43 - d * 0.72, 0.31 - d * 0.72, 0))), "#ffc93c", 0.014); },
  enel_faja(pon) { // la tela azul cielo, amarrada a la cintura y cayendo enfrente
    pon(junta([0.17, 0.1].map((y, i) => new THREE.TorusGeometry(1, 0.062, 10, 44).rotateX(Math.PI / 2).scale(0.37 + i * 0.03, 1, 0.33 + i * 0.03).rotateZ(i ? -0.08 : 0.07).translate(0, y, 0))), "#8dbbf2", 0.022);
    pon(junta([new THREE.SphereGeometry(0.095, 14, 10).scale(1, 0.9, 0.8).translate(0.13, 0.11, 0.37), mechon([0.12, 0.1, 0.38], [0.22, -0.06, 0.52], [0.12, -0.33, 0.46], 0.105, 0.35), mechon([0.15, 0.1, 0.38], [0.36, 0, 0.48], [0.36, -0.24, 0.45], 0.085, 0.35)]), "#6fa3e8", 0.02);
  },
  // ---------- Isla del Cielo: las alitas de la espalda ----------
  alas_cielo(pon) {
    const list = []; for (const s of [-1, 1]) for (const [x, y, r] of [[0.66, 0.96, 0.2], [0.86, 0.72, 0.19], [0.84, 0.45, 0.165], [0.66, 0.26, 0.13]]) list.push(mechon([s * 0.13, 0.44, -0.27], [s * x * 0.8, 0.42 + (y - 0.42) * 0.75, -0.44], [s * x, y, -0.4], r, 0.5));
    pon(junta(list), "#ffffff", 0.024);
  },
  // ---------- Mihawk ----------
  pelo_mihawk(pon) {
    const list = [casco(1.045)]; for (const [az, w] of [[66, 0], [90, 1], [116, 0], [144, 1], [172, 0], [-160, 1], [-132, 0], [-108, 1], [-84, 0], [-64, 1]]) list.push(mechon(enCabeza(az, 0, 0.98), enCabeza(az + (w ? 4 : -4), -22, 1.14), enCabeza(az + (w ? 9 : -9), -44, 1.05), 0.15));
    for (const s of [-1, 1]) list.push(mechon(enCabeza(s * 60, 16, 0.99), enCabeza(s * 57, -6, 1.09), enCabeza(s * 50, -30, 1.04), 0.085)); // patillas en punta
    pon(junta(list), "#2a2533", 0.026);
  },
  mihawk_sombrero(pon) { // ala ancha, levantada de un lado, con su gran pluma del color de quien juega
    const t = -0.1, crown = new THREE.CylinderGeometry(0.5, 0.6, 0.42, 40, 4).translate(0, 1.66, 0), p = crown.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.86) p.setY(i, p.getY(i) - 0.12 * Math.exp(-(p.getX(i) ** 2) * 14)); crown.computeVertexNormals();
    pon(giraX(crown, t), "#2b2836", 0.034); pon(giraX(ala(0.46, 1.16, 1.47, (a) => 0.3 * Math.max(0, Math.sin(a)) ** 2 + 0.1 * Math.max(0, -Math.sin(a)) ** 2 - 0.03 * Math.cos(a), 0.92), t), "#2b2836", 0.03);
    pon(giraX(new THREE.CylinderGeometry(0.585, 0.612, 0.13, 40, 1, true).translate(0, 1.54, 0), t), "#f4c04a", 0.014);
    const pluma = []; for (let i = 0; i < 9; i++) { const k = i / 8, x = 0.5 + k * 0.16, y = 1.62 + Math.sin(k * 2.5) * 0.42, z = 0.12 - k * 1.05; for (const s of [-1, 1]) pluma.push(mechon([x, y, z], [x + s * 0.13, y + 0.07, z - 0.16], [x + s * 0.17, y - 0.06, z - 0.42], 0.1 + Math.sin(k * 3) * 0.05, 0.5)); } pon(giraX(junta(pluma), t), "jugador", 0.022);
  },
  mihawk_cruz(pon) { const at = (g) => g.rotateX(-0.12).translate(0, 0.33, 0.335); pon(at(junta([new THREE.BoxGeometry(0.052, 0.23, 0.04), new THREE.BoxGeometry(0.15, 0.05, 0.04).translate(0, 0.035, 0)])), "#ffd052", 0.014); const l = []; for (let i = 0; i <= 14; i++) { const a = -0.95 + (i / 14) * 1.9; l.push(V(Math.sin(a) * 0.29, 0.5 - Math.cos(a) * 0.05 + Math.abs(a) * 0.05, Math.cos(a) * 0.29 + 0.03)); } pon(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l), 26, 0.015, 6), "#ffd052", 0); },
  // ---------- Bartolomeo ----------
  pelo_barto(pon) { // la cresta de gallo, verde y altísima, peinada hacia atrás
    const lado = [], cresta = [], punto = (g, x, k, y = 0) => { const a = (g * Math.PI) / 180; return [x, HEAD[1] + Math.sin(a) * 0.54 * k + y, Math.cos(a) * 0.6 * k]; };
    for (const [az, w] of [[84, 1], [106, 0], [128, 1], [152, 0], [176, 1], [-162, 0], [-138, 1], [-114, 0], [-84, 1]]) lado.push(mechon(enCabeza(az, 6, 0.98), enCabeza(az + (az > 0 ? 6 : -6), -20, 1.2), enCabeza(az + (az > 0 ? 12 : -12), -38 - w * 8, 1.14), 0.15, 0.5));
    for (const [g, l, r] of [[52, 0.5, 0.15], [66, 0.74, 0.18], [82, 0.92, 0.2], [99, 0.98, 0.2], [117, 0.92, 0.2], [136, 0.82, 0.19], [156, 0.7, 0.18], [178, 0.56, 0.16]]) for (const x of [-0.15, 0.15, 0]) { const m = x ? 0.8 : 1, a = punto(g, x, 0.9), b = punto(g + 3, x * 1.5, 1 + l * 0.75 * m), c = punto(g + 17, x * 1.2, 1 + l * 1.28 * m); cresta.push(mechon(a, b, c, r, 0.75, 0)); }
    pon(casco(1.045), "#1f8a45", 0.028); pon(junta(lado), "#1f8a45", 0.026); pon(junta(cresta), "#3fc864", 0.028);
  },
  barto_arete(pon) { // la argolla de la nariz y los aretes
    pon(new THREE.TorusGeometry(0.05, 0.016, 10, 24, 4.9).rotateZ(2.26).translate(0, 0.975, 0.63), "#ffd052", 0.014);
    for (const s of [-1, 1]) { const [x, , z] = enCabeza(s * 90, -8, 1.03); pon(new THREE.TorusGeometry(0.085, 0.022, 8, 20).rotateY(Math.PI / 2).translate(x, 0.88, z), "#ffd052", 0.014); }
  },
  barto_cuello(pon) { // la piel del cuello de su abrigo
    const a1 = [], a2 = []; for (let r = 0; r < 2; r++) for (let i = 0; i < 17; i++) { const a = 0.5 + (i / 16) * (6.283 - 1), w = 0.36 + r * 0.05, y = 0.56 - r * 0.1; ((i + r) % 2 ? a1 : a2).push(mechon([Math.sin(a) * w * 0.8, y, Math.cos(a) * w * 0.72], [Math.sin(a) * (w + 0.15), y + 0.05, Math.cos(a) * (w + 0.13)], [Math.sin(a + 0.1) * (w + 0.17), y - 0.17, Math.cos(a + 0.1) * (w + 0.14)], 0.11, 0.6)); }
    pon(junta(a1), "#f2e6c8", 0.022); pon(junta(a2), "#fff6df", 0.022);
  },
  // ---------- Shanks ----------
  pelo_shanks(pon) { // sin patillas: los lados acaban arriba de la oreja y las mejillas quedan libres
    const list = [liso(1.06, 0.1, 0.07)]; for (const [az, w] of [[104, 0], [126, 1], [150, 0], [174, 1], [-162, 0], [-138, 1], [-114, 0]]) list.push(mechon(enCabeza(az, 0, 0.98), enCabeza(az + (w ? 4 : -4), -22, 1.14), enCabeza(az + (w ? 9 : -9), -42, 1.07), 0.17));
    for (const s of [-1, 1]) for (const [az, m, to, el] of [[60, 68, 74, 6], [80, 90, 97, -14]]) list.push(mechon(enCabeza(s * az, 52, 0.98), enCabeza(s * m, 26, 1.13), enCabeza(s * to, el, 1.06), 0.15));
    for (const [az, m, to] of [[-10, -36, -56], [-4, -24, -40], [6, 20, 38], [12, 36, 56], [2, -8, -20], [6, 8, 18]]) list.push(mechon(enCabeza(az, 62, 0.99), enCabeza(m, 40, 1.17), enCabeza(to, 14, 1.1), 0.125));
    pon(junta(list), "#d9342c", 0.028);
  },
  // ---------- Gecko Moria ----------
  pelo_moria(pon) { // morado y parado en picos, como una llamarada; las mejillas quedan libres
    const list = [liso(1.055, 0.1, 0.06)]; for (const [az, el, to, up, k, r] of [[0, 74, 0, 84, 2.05, 0.26], [-40, 62, -34, 74, 1.86, 0.24], [40, 62, 34, 74, 1.86, 0.24], [-84, 46, -76, 60, 1.72, 0.23], [84, 46, 76, 60, 1.72, 0.23], [180, 58, 180, 68, 1.9, 0.25], [140, 44, 140, 54, 1.72, 0.24], [-140, 44, -140, 54, 1.72, 0.24], [112, 22, 116, 34, 1.58, 0.21], [-112, 22, -116, 34, 1.58, 0.21], [158, 16, 160, 26, 1.56, 0.22], [-158, 16, -160, 26, 1.56, 0.22], [180, -12, 180, -8, 1.44, 0.2], [130, -8, 134, -4, 1.4, 0.18], [-130, -8, -134, -4, 1.4, 0.18]]) list.push(mechon(enCabeza(az, el, 0.94), enCabeza(az, el - 4, 1.3), enCabeza(to, up, k), r, 0.72, 0.8));
    for (const [az, to] of [[-16, -9], [0, 0], [16, 9]]) list.push(mechon(enCabeza(az * 1.3, 66, 0.98), enCabeza(az, 56, 1.12), enCabeza(to, 40, 1.07), 0.12)); pon(junta(list), "#8a4fc4", 0.03);
  },
  moria_cuernos(pon) { // dos cuernos en la frente, del color de su piel, con sus anillos
    const c = [], a = []; for (const s of [-1, 1]) { const curva = new THREE.QuadraticBezierCurve3(V(...enCabeza(s * 34, 40, 0.94)), V(...enCabeza(s * 46, 46, 1.5)), V(...enCabeza(s * 34, 58, 1.86))); c.push(mechon(curva.v0.toArray(), curva.v1.toArray(), curva.v2.toArray(), 0.155, 0.95, 0.72)); for (const k of [0.16, 0.3, 0.44]) a.push(new THREE.TorusGeometry(0.155 * (1 - k) ** 0.72 + 0.006, 0.019, 8, 22).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), curva.getTangentAt(k))).translate(...curva.getPoint(k).toArray())); }
    pon(junta(c), "#efe4ff", 0.026); pon(junta(a), "#a58cc9", 0.008);
  },
  moria_orejas(pon) { const o = [], d = []; for (const s of [-1, 1]) { o.push(mechon([s * 0.62, 1.04, 0], [s * 0.86, 1.14, -0.02], [s * 1.12, 1.4, -0.1], 0.17, 0.42, 0.75)); d.push(new THREE.TorusGeometry(0.075, 0.02, 8, 20).rotateY(0.4 * s).translate(s * 0.76, 0.9, 0.02)); } pon(junta(o), "#fdf6f0", 0.026); pon(junta(d), "#ffc93c", 0.012); },
  moria_cuello(pon) { // el cuello alto del abrigo, con la vuelta naranja, y su cruz
    const N = 40, alto = (a) => 0.28 + 0.36 * Math.abs(Math.sin(a / 2)) ** 1.5, tira = (r, y0, extra, k) => { const g = new THREE.BufferGeometry(), pos = [], idx = []; for (let i = 0; i <= N; i++) { const a = 0.78 + (i / N) * (6.2832 - 1.56), h = alto(a) * k + extra; for (let j = 0; j <= 6; j++) { const u = j / 6, q = r + u * u * 0.42 * k; pos.push(Math.sin(a) * q, y0 + h * u, Math.cos(a) * q * 0.92); } } for (let i = 0; i < N; i++) for (let j = 0; j < 6; j++) { const q = i * 7 + j; idx.push(q, q + 1, q + 7, q + 7, q + 1, q + 8); } g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    pon(tira(0.36, 0.44, 0.02, 1), "#3a2b52", 0.03); pon(tira(0.33, 0.45, 0, 0.94), "#ff8a2e", 0);
    const cad = []; for (let i = 0; i <= 16; i++) { const a = -1 + (i / 16) * 2; cad.push(new THREE.SphereGeometry(0.03, 8, 6).translate(Math.sin(a) * 0.36, 0.5 - Math.cos(a) * 0.2, 0.2 + Math.cos(a) * 0.24)); } pon(junta(cad), "#ffc93c", 0.012);
    pon(junta([new THREE.BoxGeometry(0.09, 0.32, 0.06).translate(0, 0.12, 0.47), new THREE.BoxGeometry(0.24, 0.09, 0.06).translate(0, 0.17, 0.47)]), "#ffc93c", 0.02);
  },
  // ---------- Perona ----------
  pelo_perona(pon) { // rosa, con fleco y dos coletas larguísimas de caireles
    const list = [liso(1.06, 0.09, 0.06)]; for (const [az, m, to] of [[-20, -34, -46], [-10, -20, -28], [0, -4, -9], [10, 14, 12], [20, 30, 30], [30, 42, 48]]) list.push(mechon(enCabeza(az * 0.7, 66, 0.99), enCabeza(m, 44, 1.14), enCabeza(to, 20, 1.08), 0.135));
    for (const s of [-1, 1]) { list.push(mechon(enCabeza(s * 58, 46, 0.98), enCabeza(s * 72, 18, 1.12), enCabeza(s * 70, -20, 1.08), 0.11)); const x0 = 0.7; list.push(new THREE.SphereGeometry(0.19, 16, 12).translate(s * x0, 1.3, -0.14)); for (let i = 0; i < 9; i++) { const k = i / 8, r = 0.215 * (1 - k * 0.62) + Math.sin(k * 3) * 0.03; list.push(new THREE.SphereGeometry(1, 16, 12).scale(r, 0.125, r).rotateZ(s * 0.34).translate(s * (x0 + 0.17 + Math.sin(k * 2.4) * 0.16), 1.16 - i * 0.165, -0.14 + (i % 2) * 0.03)); } }
    pon(junta(list), "#ff8fc6", 0.028); pon(junta([-1, 1].flatMap((s) => [mechon([s * 0.68, 1.36, -0.02], [s * 0.86, 1.58, 0.04], [s * 1.02, 1.42, 0.06], 0.12, 0.35), mechon([s * 0.68, 1.36, -0.02], [s * 0.6, 1.6, 0.06], [s * 0.46, 1.62, 0.1], 0.11, 0.35), new THREE.SphereGeometry(0.075, 12, 10).translate(s * 0.68, 1.38, 0.03)])), "#2c2036", 0.018);
  },
  perona_corona(pon) { // la coronita dorada, de lado, con su cruz
    const at = (g) => g.rotateZ(-0.22).translate(0.16, 1.66, 0.04), N = 7, p = [new THREE.CylinderGeometry(0.235, 0.215, 0.13, 28, 1, true), new THREE.TorusGeometry(0.217, 0.028, 8, 30).rotateX(Math.PI / 2).translate(0, -0.06, 0)]; for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832; p.push(new THREE.ConeGeometry(0.078, 0.2, 8).scale(1, 1, 0.55).rotateY(a).translate(Math.sin(a) * 0.232, 0.13, Math.cos(a) * 0.232), new THREE.SphereGeometry(0.037, 10, 8).translate(Math.sin(a) * 0.232, 0.25, Math.cos(a) * 0.232)); } pon(at(junta(p)), "#ffc93c", 0.02);
    pon(at(new THREE.SphereGeometry(0.19, 20, 12, 0, 6.2832, 0, 1.5).translate(0, -0.02, 0)), "#e23a4e", 0.01); pon(at(junta([0, 1, 2, 3, 4, 5, 6].map((i) => new THREE.SphereGeometry(0.03, 8, 6).translate(Math.sin((i + 0.5) / N * 6.2832) * 0.242, 0, Math.cos((i + 0.5) / N * 6.2832) * 0.242)))), "#e23a4e", 0.008);
  },
  perona_capa(pon) { // la capita roja con orilla de peluche y su corbata
    const g = new THREE.CylinderGeometry(0.34, 0.7, 0.46, 44, 6, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getX(i), p.getZ(i)), k = 1 + Math.sin(a * 11) * 0.035 * (0.5 - y / 0.46); p.setXYZ(i, p.getX(i) * k, y + 0.36, p.getZ(i) * k * 0.9); } g.computeVertexNormals(); pon(g, "#e23a4e", 0.026);
    const b = []; for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.2832; b.push(new THREE.SphereGeometry(0.072, 10, 8).translate(Math.sin(a) * 0.7, 0.13, Math.cos(a) * 0.63)); } for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; b.push(new THREE.SphereGeometry(0.075, 10, 8).translate(Math.sin(a) * 0.34, 0.57, Math.cos(a) * 0.31)); } pon(junta(b), "#ffffff", 0.016);
    pon(junta([mechon([0.02, 0.47, 0.38], [0.2, 0.62, 0.48], [0.3, 0.44, 0.44], 0.1, 0.4), mechon([-0.02, 0.47, 0.38], [-0.2, 0.62, 0.48], [-0.3, 0.44, 0.44], 0.1, 0.4), new THREE.SphereGeometry(0.06, 12, 10).translate(0, 0.48, 0.42), mechon([0, 0.45, 0.42], [0.02, 0.3, 0.55], [0.07, 0.12, 0.6], 0.075, 0.35)]), "#2c2036", 0.016);
  },
  perona_falda(pon) { // negra y esponjada, con encaje blanco
    const falda = (r0, r1, y0, y1, n, o) => { const g = new THREE.CylinderGeometry(r0, r1, y0 - y1, 60, 5, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getX(i), p.getZ(i)), k = 1 + Math.sin(a * n) * o * (0.5 - y / (y0 - y1)); p.setXYZ(i, p.getX(i) * k, y + (y0 + y1) / 2, p.getZ(i) * k * 0.92); } g.computeVertexNormals(); return g; };
    pon(falda(0.3, 0.6, 0.14, -0.2, 14, 0.06), "#ffffff", 0.016); pon(falda(0.31, 0.63, 0.15, -0.15, 12, 0.05), "#3a2b4a", 0.022);
  },
  perona_sombrilla(pon) { // la sombrilla roja, recargada en el hombro
    const at = (g) => g.rotateX(-0.95).rotateZ(-0.34).translate(0.44, 0.34, -0.06), N = 8, c = new THREE.SphereGeometry(1.06, 48, 14, 0, 6.2832, 0, 1.12), p = c.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), l = Math.hypot(x, z), o = 1 - 0.09 * l * Math.abs(Math.sin((a * N) / 2)); p.setXYZ(i, x * o, y * 0.86 + 0.9 + 0.1 * l * Math.abs(Math.sin((a * N) / 2)), z * o); } c.computeVertexNormals(); pon(at(c), "#d92f45", 0.028);
    const e = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.2832, o = 1 - 0.085 * Math.abs(Math.sin((a * N) / 2)); e.push(new THREE.SphereGeometry(0.075, 8, 6).translate(Math.sin(a) * 0.955 * o, 1.27 + 0.09 * Math.abs(Math.sin((a * N) / 2)), Math.cos(a) * 0.955 * o)); } pon(at(junta(e)), "#ffffff", 0.016); pon(at(junta([new THREE.CylinderGeometry(0.028, 0.028, 2.2, 10).translate(0, 0.86, 0), new THREE.ConeGeometry(0.05, 0.2, 10).translate(0, 1.92, 0)])), "#2c2036", 0.016);
  },
  // ---------- Kaido ----------
  pelo_kaido(pon) { // negro, liso y larguísimo hacia atrás; sin patillas: las mejillas quedan libres
    const list = [liso(1.06, 0.1, 0.075)]; for (const [az, w] of [[100, 0], [118, 1], [138, 0], [158, 1], [180, 0], [-158, 1], [-138, 0], [-118, 1], [-100, 0]]) { const a = enCabeza(az, 14, 0.98), b = enCabeza(az, -26, 1.26); list.push(mechon(a, [b[0], 0.66, b[2] - 0.08], [b[0] * 1.02, -0.2 + w * 0.12, Math.min(b[2], -0.2) - 0.26], 0.2, 0.55)); }
    for (const s of [-1, 1]) for (const [az, m, to, el] of [[16, 34, 58, 30], [40, 62, 84, 20], [66, 84, 98, 2]]) list.push(mechon(enCabeza(s * az, 66, 0.99), enCabeza(s * m, 50, 1.13), enCabeza(s * to, el, 1.08), 0.16)); // peinado hacia atrás, con la frente libre
    pon(junta(list), "#2a2440", 0.028);
  },
  kaido_cuernos(pon) { // enormes, hacia los lados y luego hacia arriba
    const cuerno = [], aros = []; for (const s of [-1, 1]) {
      const c = new THREE.CatmullRomCurve3([[0.44, 1.36, 0.06], [0.82, 1.42, 0.12], [1.16, 1.62, 0.14], [1.3, 2.0, 0.08], [1.2, 2.42, 0]].map(([x, y, z]) => V(s * x, y, z))), N = 26, M = 14, pos = [], idx = [], f = c.computeFrenetFrames(N), p = V(0, 0, 0);
      for (let i = 0; i <= N; i++) { const k = i / N, r = 0.185 * (1 - k) ** 0.62 + 0.004 + (k < 0.6 ? Math.sin(k * 58) * 0.008 : 0); c.getPointAt(k, p); for (let j = 0; j < M; j++) { const a = (j / M) * 6.28319, x = Math.cos(a) * r, y = Math.sin(a) * r, n = f.normals[i], b = f.binormals[i]; pos.push(p.x + n.x * x + b.x * y, p.y + n.y * x + b.y * y, p.z + n.z * x + b.z * y); } }
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = i * M + j, w = i * M + ((j + 1) % M); idx.push(q, w, q + M, w, w + M, q + M); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); cuerno.push(g);
      for (const k of [0.1, 0.2]) { const at = c.getPointAt(k), t = c.getTangentAt(k); aros.push(new THREE.TorusGeometry(0.185 * (1 - k) ** 0.62 + 0.012, 0.028, 8, 26).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), t)).translate(at.x, at.y, at.z)); }
    } pon(junta(cuerno), "#fff0cf", 0.03); pon(junta(aros), "#ffc93c", 0.014);
  },
  kaido_bigote(pon) { // dos bigotes largos y delgados que le caen, y su barbita
    const list = []; for (const s of [-1, 1]) list.push(mechon([s * 0.05, 0.965, 0.605], [s * 0.5, 0.98, 0.78], [s * 0.6, 0.36, 0.62], 0.052, 0.5), mechon([s * 0.05, 0.965, 0.605], [s * 0.42, 1.0, 0.8], [s * 0.5, 0.6, 0.68], 0.045, 0.6));
    for (const [x, l] of [[-0.07, 0.08], [0, 0], [0.07, 0.08]]) list.push(mechon([x, 0.6, 0.35], [x * 1.4, 0.46, 0.52], [x * 1.1, 0.24 + l, 0.44], 0.075, 0.5)); pon(junta(list), "#2a2440", 0.018);
  },
  kaido_cuello(pon) { // el cuello de piel y la cuerda sagrada cruzada
    const a1 = [], a2 = []; for (let r = 0; r < 2; r++) for (let i = 0; i < 18; i++) { const a = 0.55 + (i / 17) * (6.283 - 1.1), w = 0.38 + r * 0.06, y = 0.55 - r * 0.1; ((i + r) % 2 ? a1 : a2).push(mechon([Math.sin(a) * w * 0.8, y, Math.cos(a) * w * 0.72], [Math.sin(a) * (w + 0.17), y + 0.07, Math.cos(a) * (w + 0.15)], [Math.sin(a + 0.1) * (w + 0.2), y - 0.18, Math.cos(a + 0.1) * (w + 0.17)], 0.12, 0.6)); }
    pon(junta(a1), "#ff9ec6", 0.022); pon(junta(a2), "#ffc6de", 0.022);
  },
  kaido_cuerda(pon) { // la cuerda trenzada de la cintura, con sus papelitos
    const c = [], N = 26; for (let i = 0; i < N; i++) { const a = (i / N) * 6.283; c.push(new THREE.SphereGeometry(0.085, 10, 8).scale(1.25, 0.8, 0.8).rotateZ(0.6).rotateY(a).translate(Math.sin(a) * 0.43, 0.1, Math.cos(a) * 0.37)); } pon(junta(c), "#f3e2b4", 0.018);
    const w = []; for (const x of [-0.2, 0.02, 0.24]) for (let k = 0; k < 3; k++) w.push(new THREE.BoxGeometry(0.075, 0.085, 0.014).rotateZ(k % 2 ? 0.5 : -0.5).translate(x + (k % 2) * 0.03, 0 - k * 0.075, 0.44)); pon(junta(w), "#ffffff", 0.012);
  },
  // ---------- Ladrones de Wano: el pañuelo amarrado bajo la nariz, del color de quien juega ----------
  ladron_panuelo(pon) {
    const k = 1.085, dome = new THREE.SphereGeometry(1, 44, 30), p = dome.attributes.position; // cubre todo menos la cara
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), cara = Math.min(1, Math.max(0, (z - 0.12) * 3.4)) * Math.min(1, Math.max(0, (0.62 - y) * 5)), f = k - cara * 0.24; p.setXYZ(i, x * 0.69 * f, HEAD[1] + y * 0.54 * f + 0.01, z * 0.6 * f - (y < -0.5 ? 0.03 : 0)); } dome.computeVertexNormals(); pon(dome, "jugador", 0.032);
    // La orilla de la tela alrededor de la cara
    const aro = []; for (let i = 0; i <= 40; i++) { const a = -2.62 + (i / 40) * 5.24; aro.push(V(Math.sin(a) * 0.63, HEAD[1] + 0.04 + Math.cos(a) * 0.4, 0.36 - Math.abs(Math.sin(a)) * 0.2)); } pon(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(aro), 60, 0.05, 10), "jugador", 0.02);
    // Los puntitos blancos
    const lun = []; for (const [az, el] of [[0, 52], [-34, 44], [34, 44], [-17, 72], [17, 72], [64, 34], [-64, 34], [96, 20], [-96, 20], [80, 60], [-80, 60], [130, 40], [-130, 40], [180, 30], [152, 8], [-152, 8], [180, 62], [118, -10], [-118, -10]]) { const q = enCabeza(az, el, k * 1.004), n = V(q[0] / 0.476, (q[1] - HEAD[1]) / 0.29, q[2] / 0.36).normalize(); lun.push(new THREE.SphereGeometry(0.062, 12, 8).scale(1, 1, 0.25).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n)).translate(...q)); } pon(junta(lun), "#ffffff", 0);
    // El nudo bajo la barbilla
    pon(junta([new THREE.SphereGeometry(0.1, 14, 10).scale(1.1, 0.85, 0.8).translate(0, 0.6, 0.42), mechon([0.03, 0.6, 0.42], [0.2, 0.66, 0.56], [0.36, 0.5, 0.5], 0.1, 0.35), mechon([-0.03, 0.6, 0.42], [-0.2, 0.66, 0.56], [-0.36, 0.5, 0.5], 0.1, 0.35)]), "jugador", 0.02);
  },
  ladron_bulto(pon) { // el bulto en la espalda: tela verde con remolinos blancos, llena de tesoro
    const Y = 0.62, Zb = -0.72, bola = new THREE.SphereGeometry(0.52, 30, 22).scale(1, 0.92, 0.9), p = bola.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + Math.sin(x * 9 + y * 4) * 0.02 + Math.sin(z * 11) * 0.02; p.setXYZ(i, x * n, y * n, z * n); } bola.computeVertexNormals(); pon(bola.translate(0, Y, Zb), "#2fa36b", 0.032);
    const rem = []; for (const [az, el] of [[180, 4], [128, 24], [-128, 24], [120, -28], [-120, -28], [180, 52], [180, -46], [90, 0], [-90, 0]]) { const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180, n = V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), c = []; for (let i = 0; i <= 18; i++) { const t = i / 18, r = 0.03 + t * 0.085, g = t * 8; c.push(V(Math.cos(g) * r, Math.sin(g) * r, 0)); } rem.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 34, 0.016, 5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n)).translate(n.x * 0.525, Y + n.y * 0.49, Zb + n.z * 0.475)); } pon(junta(rem), "#ffffff", 0);
    pon(junta([new THREE.SphereGeometry(0.12, 12, 10).translate(0, Y + 0.5, Zb + 0.06), mechon([0.04, Y + 0.5, Zb], [0.24, Y + 0.76, Zb], [0.42, Y + 0.6, Zb - 0.06], 0.13, 0.35), mechon([-0.04, Y + 0.5, Zb], [-0.24, Y + 0.76, Zb], [-0.42, Y + 0.6, Zb - 0.06], 0.13, 0.35)]), "#2fa36b", 0.022);
    for (const [x, y, z] of [[0.2, 0.36, 0.2], [-0.18, 0.4, 0.14], [0.02, 0.45, -0.24]]) pon(new THREE.CylinderGeometry(0.1, 0.1, 0.035, 18).rotateX(0.7 + x).rotateZ(x * 2).translate(x, Y + y, Zb + z), "#ffcf4a", 0.014);
  },
  // ---------- Conis (Skypiea: pelo rubio con sus dos bolitas de antena, trenzas al frente y vestido coral) ----------
  pelo_conis(pon) {
    const list = [casco(1.05), liso(1.035, 0.06, 0.02)]; for (const s of [-1, 1]) for (const [az, m, to, el, r] of [[6, 24, 46, 20, 0.15], [4, 38, 62, 6, 0.14], [2, 12, 28, 32, 0.12]]) list.push(mechon(enCabeza(s * az, 70, 0.99), enCabeza(s * m, 44, 1.14), enCabeza(s * to, el, 1.08), r));
    for (const s of [-1, 1]) { list.push(mechon(enCabeza(s * 62, 26, 0.99), enCabeza(s * 76, -6, 1.14), enCabeza(s * 66, -36, 1.08), 0.12)); [[0.62, 0.74, 0.3, 0.115], [0.6, 0.58, 0.38, 0.115], [0.56, 0.43, 0.43, 0.105], [0.53, 0.29, 0.45, 0.095]].forEach(([x, y, z, r]) => list.push(new THREE.SphereGeometry(r, 16, 12).scale(1, 0.92, 0.9).translate(s * x, y, z))); list.push(mechon([s * 0.52, 0.18, 0.45], [s * 0.53, 0.08, 0.48], [s * 0.5, -0.02, 0.46], 0.085, 0.7));
      // las dos antenas: un mechón que sube, se dobla hacia afuera y acaba en una bolita
      list.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.1, 1.56, 0.08), V(s * 0.17, 1.86, 0.1), V(s * 0.36, 2.02, 0.12), V(s * 0.54, 1.93, 0.13)]), 22, 0.042, 9), new THREE.SphereGeometry(0.155, 20, 16).translate(s * 0.6, 1.84, 0.13)); }
    pon(junta(list), "#ffe08c", 0.026); pon(junta([-1, 1].flatMap((s) => [new THREE.TorusGeometry(0.075, 0.032, 8, 18).rotateX(Math.PI / 2).translate(s * 0.525, 0.205, 0.45), new THREE.TorusGeometry(0.06, 0.026, 8, 18).rotateY(s * 0.9).rotateZ(s * -0.5).translate(s * 0.49, 1.96, 0.13)])), "#ff7d8e", 0.012);
  },
  conis_vestido(pon) { // coral, con su cuello rosa claro y el cierre
    const g = new THREE.CylinderGeometry(0.335, 0.455, 0.42, 52, 8, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.05 * Math.sin((p.getY(i) / 0.42 + 0.5) * 3.14159); p.setXYZ(i, p.getX(i) * k, p.getY(i) + 0.33, p.getZ(i) * k * 0.88); } g.computeVertexNormals(); pon(g, "#ff7f7a", 0.026);
    pon(junta([new THREE.CylinderGeometry(0.3, 0.355, 0.15, 44, 1, true).scale(1, 1, 0.9).translate(0, 0.545, 0), new THREE.TorusGeometry(0.352, 0.032, 8, 44).rotateX(Math.PI / 2).scale(1, 1, 0.9).translate(0, 0.475, 0), ...[-1, 1].map((s) => new THREE.TorusGeometry(0.15, 0.04, 8, 22).rotateY(Math.PI / 2).rotateZ(s * 0.35).translate(s * 0.4, 0.41, 0))]), "#ffd3dc", 0.016);
    pon(junta([new THREE.BoxGeometry(0.03, 0.34, 0.02).rotateX(-0.2).translate(0, 0.32, 0.385), new THREE.TorusGeometry(0.036, 0.013, 6, 16).translate(0, 0.46, 0.365)]), "#fff6e0", 0.006);
  },
  conis_falda(pon) {
    const N = 80, M = 8, pos = [], idx = []; for (let i = 0; i <= M; i++) for (let j = 0; j < N; j++) { const k = i / M, a = (j / N) * 6.28319, r = 0.435 + k * 0.21 + Math.cos(a * 10) * 0.024 * k; pos.push(Math.sin(a) * r, 0.17 - k * 0.42, Math.cos(a) * r * 0.88); } for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * N + j, w = i * N + ((j + 1) % N); idx.push(q, q + N, w, w, q + N, w + N); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "#ff7f7a", 0.026); pon(new THREE.TorusGeometry(0.445, 0.036, 8, 48).rotateX(Math.PI / 2).scale(1, 1, 0.88).translate(0, 0.16, 0), "#ffd3dc", 0.014);
    pon(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 80 }, (_, j) => { const a = (j / 80) * 6.28319, r = 0.648 + Math.cos(a * 10) * 0.024; return V(Math.sin(a) * r, -0.245, Math.cos(a) * r * 0.88); }), true), 160, 0.026, 6, true), "#ffd3dc", 0.01);
  },
  // ---------- Sugar (Dressrosa: pelo aguamarina cortito con fleco y su vestido azul y blanco) ----------
  pelo_sugar(pon) {
    const list = [casco(1.07), liso(1.055, 0.07, 0.03)]; for (const [az, m, to] of [[-30, -40, -52], [-18, -24, -33], [-7, -10, -15], [5, 4, 3], [16, 21, 22], [28, 38, 46]]) list.push(mechon(enCabeza(az * 0.7, 66, 0.99), enCabeza(m, 44, 1.15), enCabeza(to, 14, 1.09), 0.14, 0.62));
    for (const s of [-1, 1]) for (const [az, el, k] of [[62, -30, 0.14], [84, -40, 0.16], [112, -44, 0.17], [142, -46, 0.17]]) list.push(mechon(enCabeza(s * az, 24, 1), enCabeza(s * az, -8, 1.17), enCabeza(s * (az - 9), el, 1.13), k, 0.6));
    pon(junta(list), "#6fd3cb", 0.028);
  },
  sugar_vestido(pon) { CODIGO.conis_vestido((g, c, l) => pon(g, c === "#ff7f7a" ? "#2f7fe0" : c === "#ffd3dc" ? "#ffffff" : "#ffc53a", l)); },
  sugar_falda(pon) {
    CODIGO.conis_falda((g, c, l) => pon(g, c === "#ff7f7a" ? "#2f7fe0" : "#ffffff", l)); const l = []; for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.28319, k = i % 2 ? 0.34 : 0.72, r = 0.452 + k * 0.21; l.push(new THREE.SphereGeometry(0.036, 10, 8).scale(1, 1, 0.4).rotateY(a).translate(Math.sin(a) * r, 0.17 - k * 0.42, Math.cos(a) * r * 0.88)); } pon(junta(l), "#ffffff", 0);
  },
  // ---------- Miss Goldenweek (como en OP04-065: sombrerote rojo con remaches y cinta verde, trenzas de bolitas) ----------
  pelo_semana(pon) {
    const list = [casco(1.05), liso(1.035, 0.06, 0.02)]; for (const [az, m, to] of [[-24, -34, -48], [-12, -20, -30], [0, -5, -11], [10, 12, 9], [18, 30, 28], [28, 42, 48]]) list.push(mechon(enCabeza(az * 0.7, 64, 0.99), enCabeza(m, 42, 1.13), enCabeza(to, 21, 1.08), 0.13));
    const ligas = []; for (const s of [-1, 1]) { list.push(mechon(enCabeza(s * 60, 40, 0.98), enCabeza(s * 74, 12, 1.12), enCabeza(s * 74, -24, 1.08), 0.11)); [[0.7, 0.98, 0.15], [0.86, 0.8, 0.175], [0.98, 0.56, 0.165], [1.05, 0.33, 0.13]].forEach(([x, y, r], i, l) => { list.push(new THREE.SphereGeometry(r, 18, 14).scale(1, 1.08, 1).translate(s * x, y, -0.06)); const q = l[i + 1]; if (q) ligas.push(new THREE.SphereGeometry(0.075, 12, 10).translate((s * (x + q[0])) / 2, (y + q[1]) / 2, -0.06)); }); list.push(mechon([s * 1.05, 0.28, -0.06], [s * 1.13, 0.16, -0.06], [s * 1.2, 0.08, -0.04], 0.1, 0.7)); }
    pon(junta(list), "#8a3128", 0.028); pon(junta(ligas), "#7ed0ff", 0.014);
  },
  semana_sombrero(pon) {
    const t = -0.14, copa = new THREE.CylinderGeometry(0.62, 0.55, 0.74, 44, 6), p = copa.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 + Math.sin((y + 0.37) * 4.2) * 0.02; p.setXYZ(i, p.getX(i) * k, y + 1.78, p.getZ(i) * k * 0.94); } copa.computeVertexNormals();
    pon(giraX(copa, t), "#e8485a", 0.034); pon(giraX(ala(0.5, 1.22, 1.42, (a) => -0.05 - 0.1 * Math.sin(a) ** 2, 0.94), t), "#e8485a", 0.034); pon(giraX(new THREE.TorusGeometry(0.61, 0.035, 8, 44).rotateX(Math.PI / 2).scale(1, 1, 0.94).translate(0, 2.15, 0), t), "#ff7d86", 0.012);
    const v1 = [], v2 = []; for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.28319; (i % 2 ? v1 : v2).push(new THREE.CylinderGeometry(0.588, 0.576, 0.19, 5, 1, true, a, 6.28319 / 18).scale(1, 1, 0.94).translate(0, 1.53, 0)); } pon(giraX(junta(v1), t), "#2f9a4e", 0.012); pon(giraX(junta(v2), t), "#a6db4c", 0.012);
    const b = []; for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9) * 6.28319; b.push(new THREE.SphereGeometry(0.056, 12, 10).translate(Math.sin(a) * 0.61, 1.88, Math.cos(a) * 0.575)); } pon(giraX(junta(b), t), "#ffd23a", 0.012);
  },
  semana_falda(pon) { tablitas(pon, "#fff8ec", "#e8485a"); },
  semana_pincel(pon) { // su pincel gigante, cruzado en la espalda
    const at = (g) => g.rotateZ(-0.62).translate(0, 0.42, -0.5); pon(at(new THREE.CylinderGeometry(0.045, 0.07, 2.1, 12)), "#7a4fc4", 0.018); pon(at(new THREE.CylinderGeometry(0.12, 0.085, 0.26, 16).translate(0, 1.14, 0)), "#d7dbe6", 0.016);
    const c = new THREE.SphereGeometry(1, 22, 18), p = c.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y > 0 ? (1 - y) ** 0.7 * 0.9 + 0.1 * (1 - y) : 1; p.setXYZ(i, p.getX(i) * 0.2 * k, 1.48 + y * (y > 0 ? 0.42 : 0.24), p.getZ(i) * 0.2 * k); } c.computeVertexNormals(); pon(at(c), "#ff9a3d", 0.02);
  },
  // ---------- Los que pintan: boina del color de quien juega y overol manchado ----------
  pelo_pintor(pon) {
    const list = [casco(1.045)]; for (const [az, w] of [[84, 1], [108, 0], [134, 1], [160, 0], [-174, 1], [-148, 0], [-122, 1], [-96, 0]]) list.push(mechon(enCabeza(az, 4, 0.98), enCabeza(az, -20, 1.18), enCabeza(az + (w ? 8 : -8), -42, 1.12), 0.15, 0.6)); for (const [az, m, to] of [[-20, -34, -50], [-4, -16, -28], [12, 4, -4], [24, 34, 42]]) list.push(mechon(enCabeza(az, 56, 0.99), enCabeza(m, 40, 1.14), enCabeza(to, 22, 1.09), 0.13)); pon(junta(list), "#4a3230", 0.026);
  },
  pintor_boina(pon) {
    const at = (g) => g.rotateX(-0.16).rotateZ(-0.2).translate(0.07, 1.46, -0.05), c = new THREE.SphereGeometry(1, 44, 26), p = c.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * 0.86, y * (y > 0 ? 0.32 : 0.2) + 0.12 + Math.max(0, x) * -0.05, z * 0.8); } c.computeVertexNormals(); pon(at(c), "jugador", 0.034);
    pon(at(new THREE.TorusGeometry(0.62, 0.06, 10, 44).rotateX(Math.PI / 2).scale(1, 1, 0.92).translate(0, -0.06, 0)), "jugador", 0.02); pon(at(mechon([0, 0.4, 0], [0.02, 0.54, 0.02], [0.1, 0.62, 0.02], 0.055, 1, 0.4)), "jugador", 0.016);
  },
  pintor_overol(pon) { // el peto con su bolsa, los tirantes y las gotas de pintura
    const peto = new THREE.CylinderGeometry(0.385, 0.43, 0.36, 22, 1, true, -0.72, 1.44).scale(1, 1, 0.92).translate(0, 0.28, 0.02); pon(peto, "#fff1d6", 0.022); pon(new THREE.CylinderGeometry(0.418, 0.436, 0.14, 14, 1, true, -0.34, 0.68).scale(1, 1, 0.94).translate(0, 0.22, 0.03), "#ffe0a8", 0.014);
    const t = []; for (const s of [-1, 1]) t.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.23, 0.44, 0.35], [0.24, 0.6, 0.22], [0.22, 0.62, -0.05], [0.16, 0.48, -0.3], [0.1, 0.2, -0.4]].map(([x, y, z]) => V(s * x, y, z))), 24, 0.042, 8)); pon(junta(t), "#fff1d6", 0.016); pon(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.052, 12, 10).scale(1, 1, 0.5).translate(s * 0.23, 0.42, 0.375))), "#ffc93c", 0.012);
    for (const [c, l] of [["#ff5fa0", [[-0.1, 0.34, 0.05], [0.13, 0.16, 0.035]]], ["#35b6ff", [[0.06, 0.37, 0.036], [-0.15, 0.2, 0.045]]], ["#ffc93c", [[0.0, 0.25, 0.045]]]]) pon(junta(l.map(([x, y, r]) => new THREE.SphereGeometry(r, 12, 8).scale(1, 1, 0.3).translate(x, y, Math.sqrt(0.185 - x * x) * 0.96 + 0.015))), c, 0);
  },
  // ---------- Queen ----------
  pelo_queen(pon) { // rubio, peinado hacia atrás, con su trenza larguísima
    const list = [liso(1.06, 0.1, 0.085)]; for (const s of [-1, 1]) for (const [az, m, to, el] of [[12, 30, 60, 34], [36, 60, 86, 22], [64, 84, 102, 4]]) list.push(mechon(enCabeza(s * az, 66, 0.99), enCabeza(s * m, 50, 1.13), enCabeza(s * to, el, 1.08), 0.16)); pon(junta(list), "#ffd24a", 0.028);
    const c = new THREE.CatmullRomCurve3([[0, 1.5, -0.42], [0, 1.44, -0.78], [0.05, 0.98, -0.96], [-0.04, 0.42, -0.86], [0.03, -0.06, -0.9]].map((p) => V(...p))), nudos = []; for (let i = 0; i < 11; i++) { const p = c.getPointAt(i / 10), r = 0.17 - i * 0.006; nudos.push(new THREE.SphereGeometry(r, 14, 10).scale(1.15, 0.86, 1).rotateZ(i % 2 ? 0.5 : -0.5).translate(p.x + (i % 2 ? 0.045 : -0.045), p.y, p.z)); } pon(junta(nudos), "#ffd24a", 0.026);
    pon(junta([new THREE.TorusGeometry(0.11, 0.045, 8, 20).rotateX(Math.PI / 2).translate(0.03, -0.16, -0.9)]), "#2a2036", 0.014); pon(mechon([0.03, -0.16, -0.9], [0.06, -0.3, -0.95], [0, -0.46, -0.9], 0.13, 0.8), "#ffd24a", 0.022);
  },
  queen_lentes(pon) { // lentes oscuros redondos, con su orilla dorada
    const l = [], o = []; for (const s of [-1, 1]) { const at = (g) => g.rotateX(-0.06).rotateY(s * 0.42).translate(s * 0.265, 1.125, 0.575); l.push(at(new THREE.SphereGeometry(0.205, 26, 14).scale(1, 0.86, 0.22))); o.push(at(new THREE.TorusGeometry(0.205, 0.03, 8, 30).scale(1, 0.86, 1))); } o.push(new THREE.CylinderGeometry(0.026, 0.026, 0.16, 8).rotateZ(Math.PI / 2).translate(0, 1.16, 0.62)); pon(junta(l), "#2b1a3a", 0); pon(junta(o), "#ffc93c", 0.012);
    pon(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.045, 10, 8).scale(1.5, 0.5, 0.4).rotateZ(0.7).translate(s * 0.265 - 0.06, 1.2, 0.635))), "#ffffff", 0);
  },
  queen_bigote(pon) { // bigote de puntas largas hacia arriba, su barbita y el puro
    const list = []; for (const s of [-1, 1]) list.push(mechon([s * 0.02, 0.945, 0.61], [s * 0.42, 0.8, 0.82], [s * 0.74, 1.14, 0.6], 0.062, 0.6)); for (const x of [-0.06, 0.06]) list.push(mechon([x, 0.62, 0.36], [x * 1.3, 0.46, 0.5], [x * 0.4, 0.24, 0.45], 0.08, 0.55)); pon(junta(list), "#ffd24a", 0.018);
    const puro = (g) => g.rotateX(1.25).rotateY(0.5).translate(0.2, 0.83, 0.68); pon(puro(new THREE.CylinderGeometry(0.045, 0.05, 0.3, 12)), "#8a5230", 0.014); pon(puro(new THREE.CylinderGeometry(0.047, 0.047, 0.05, 12).translate(0, 0.17, 0)), "#ff7a2a", 0.01);
  },
  queen_tirantes(pon) { // tirantes negros con su calavera al frente
    pon(junta([-1, 1].map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.2, 0.12, 0.37), V(s * 0.23, 0.4, 0.32), V(s * 0.21, 0.56, 0.05), V(s * 0.17, 0.4, -0.27), V(s * 0.1, 0.1, -0.37)]), 22, 0.056, 8))), "#2a2036", 0.02);
    pon(junta([new THREE.SphereGeometry(0.125, 18, 12).scale(1, 0.95, 0.5).translate(0, 0.35, 0.39), new THREE.BoxGeometry(0.13, 0.08, 0.07).translate(0, 0.24, 0.41)]), "#fff3dc", 0.016); pon(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.034, 10, 8).scale(1, 1.2, 0.5).translate(s * 0.05, 0.34, 0.455))), "#2a2036", 0);
  },
  queen_brazo(pon) { // el brazo de máquina
    const d = (k) => [0.36 + k * 0.72, 0.38 - k * 0.72], seg = (k, r, h) => { const [x, y] = d(k); return new THREE.CylinderGeometry(r, r, h, 18).rotateZ(0.785).translate(x, y, 0); }; pon(junta([seg(0.06, 0.12, 0.13), seg(0.2, 0.135, 0.12)]), "#9aa3b8", 0.018); pon(junta([seg(0.13, 0.1, 0.06), seg(0.28, 0.1, 0.05)]), "#ffc93c", 0.012);
  },
  // ---------- Samuráis de Wano: el sombrero de paja puntiagudo (kasa) del color de quien juega ----------
  samurai_kasa(pon) {
    const t = -0.17, N = 24, p = []; for (let i = 0; i <= N; i++) { const k = i / N; p.push(new THREE.Vector2(0.001 + k * 1.06, 1.98 - k * 0.66 - Math.sin(k * Math.PI) * 0.055)); } for (let i = N; i >= 0; i--) { const k = i / N; p.push(new THREE.Vector2(0.001 + k * 1.04, 1.93 - k * 0.655 - Math.sin(k * Math.PI) * 0.055)); } pon(giraX(new THREE.LatheGeometry(p, 44), t), "jugador", 0.034);
    pon(giraX(junta([[0.36, 0.026], [0.74, 0.026]].map(([k, r]) => new THREE.TorusGeometry(k * 1.06, r, 6, 52).rotateX(Math.PI / 2).translate(0, 1.985 - k * 0.66 - Math.sin(k * Math.PI) * 0.055, 0))), t), "#fff3dc", 0); pon(giraX(new THREE.TorusGeometry(1.055, 0.038, 8, 60).rotateX(Math.PI / 2).translate(0, 1.305, 0), t), "#fff3dc", 0.016);
    pon(giraX(junta([new THREE.SphereGeometry(0.075, 14, 10).translate(0, 2.0, 0)]), t), "#ffc93c", 0.016); pon(junta([-1, 1].map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.66, 1.34, 0.08), V(s * 0.68, 1.0, 0.16), V(s * 0.4, 0.66, 0.36), V(0, 0.56, 0.44)]), 18, 0.026, 6))), "#fff3dc", 0.01);
  },
  pelo_samurai(pon) { // negro, corto, con su colita
    const list = [liso(1.05, 0.08, 0.06)]; for (const s of [-1, 1]) for (const [az, m, to, el] of [[8, 22, 44, 26], [34, 56, 76, 16], [62, 82, 98, 0]]) list.push(mechon(enCabeza(s * az, 66, 0.99), enCabeza(s * m, 48, 1.12), enCabeza(s * to, el, 1.07), 0.15)); list.push(mechon([0, 1.3, -0.56], [0.03, 1.36, -0.98], [0, 0.86, -1.02], 0.16, 0.8)); pon(junta(list), "#2f2838", 0.026); pon(new THREE.TorusGeometry(0.12, 0.045, 8, 20).rotateX(0.35).translate(0, 1.3, -0.66), "#ffc93c", 0.014);
  },
  // ---------- Discípulos de los dugongos: la gorra de su color (desde arriba es lo que se ve) con rayas de caparazón y la cinta de Kung-Fu amarrada atrás ----------
  pelo_discipulo(pon) { // negro y corto: solo asoma bajo la gorra
    const list = [liso(1.06, 0.075, 0.03)]; for (const s of [-1, 1]) for (const [az, m, to, el] of [[34, 56, 76, 16], [62, 82, 98, 0]]) list.push(mechon(enCabeza(s * az, 60, 0.99), enCabeza(s * m, 46, 1.08), enCabeza(s * to, el, 1.06), 0.14)); pon(junta(list), "#2f2838", 0.026);
  },
  discipulo_cinta(pon) {
    { const giro = (g) => g.translate(0, -HEAD[1], 0).rotateX(-0.2).translate(0, HEAD[1], 0), E = [0.69 * 1.13, 0.54 * 1.2, 0.6 * 1.17], en = (el, az, e = 1.006) => { const c = Math.cos(el) * e; return V(Math.sin(az) * c * E[0], HEAD[1] + 0.045 + Math.sin(el) * e * E[1], Math.cos(az) * c * E[2] - 0.045); }, raya = (...q) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q), 14, 0.021, 6);
      pon(giro(new THREE.SphereGeometry(1, 48, 20, 0, 6.2832, 0, 1.36).scale(...E).translate(0, HEAD[1] + 0.045, -0.045)), "jugador", 0.03);
      const l = []; for (let k = 0; k < 6; k++) { const az = (k / 6) * 6.2832, az2 = ((k + 1) / 6) * 6.2832; l.push(raya(en(1.08, az), en(1.1, (az + az2) / 2), en(1.08, az2)), raya(en(1.08, az), en(0.72, az), en(0.3, az))); } pon(giro(junta(l)), "#fff6df", 0); }
    const t = -0.2, k = 1.135, gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], 0), Y = HEAD[1] + 0.2, r = 0.93; pon(gira(new THREE.TorusGeometry(1, 0.075, 10, 60).rotateX(Math.PI / 2).scale(0.69 * k * r, 1.45, 0.6 * k * r).translate(0, Y, 0)), "jugador", 0.026);
    const z = -0.6 * k * r - 0.05; pon(gira(junta([new THREE.SphereGeometry(0.14, 14, 10).scale(1, 0.9, 0.8).translate(0, Y, z), mechon([0.04, Y, z], [0.42, Y + 0.16, z - 0.24], [0.72, Y - 0.26, z - 0.42], 0.17, 0.26), mechon([-0.04, Y, z], [-0.34, Y + 0.26, z - 0.3], [-0.82, Y - 0.04, z - 0.5], 0.17, 0.26)])), "jugador", 0.024);
    const [x0, y0, z0] = [0, Y + 0.035, 0.6 * k * r + 0.075]; pon(gira(junta([new THREE.CylinderGeometry(0.13, 0.13, 0.05, 24).rotateX(Math.PI / 2 - 0.1).translate(x0, y0, z0)])), "#fff6df", 0.016); pon(gira(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.045, 12, 9).scale(1, 0.95, 0.5).translate(s * 0.045, y0 - 0.02, z0 + 0.03)))), "#8a5634", 0);
  },
  // ---------- Crocodile ----------
  pelo_croc(pon) { // negro, peinado hacia atrás hasta la nuca
    const list = [liso(1.06, 0.11, 0.075)]; for (const s of [-1, 1]) for (const [az, m, to, el] of [[8, 26, 52, 34], [32, 56, 84, 20], [60, 82, 104, 0], [84, 104, 126, -20]]) list.push(mechon(enCabeza(s * az, 66, 0.99), enCabeza(s * m, 50, 1.13), enCabeza(s * to, el, 1.09), 0.15));
    for (const az of [128, 154, 180, -154, -128]) list.push(mechon(enCabeza(az, 4, 1), enCabeza(az, -26, 1.26), enCabeza(az * 1.01, -52, 1.24), 0.18)); list.push(mechon(enCabeza(-10, 62, 1.02), enCabeza(-26, 48, 1.26), enCabeza(-34, 14, 1.13), 0.055, 0.7)); pon(junta(list), "#2a2734", 0.028);
    const luz = []; for (const az of [-30, 0, 30]) luz.push(mechon(enCabeza(az * 0.7, 70, 1.12), enCabeza(az, 78, 1.17), enCabeza(az * 1.3 + 180, 72, 1.12), 0.03, 0.4)); pon(junta(luz), "#57526b", 0);
  },
  croc_puro(pon) { const puro = (g) => g.rotateX(1.3).rotateY(0.42).translate(0.17, 0.83, 0.7); pon(puro(new THREE.CylinderGeometry(0.052, 0.058, 0.36, 14)), "#8a5230", 0.016); pon(puro(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 14).translate(0, -0.06, 0)), "#ffc93c", 0.01); pon(puro(new THREE.CylinderGeometry(0.054, 0.054, 0.05, 14).translate(0, 0.2, 0)), "#ff7a2a", 0.012); },
  croc_arete(pon) { pon(junta([new THREE.TorusGeometry(0.085, 0.026, 8, 22).rotateY(0.5).translate(0.7, 0.86, 0.04), new THREE.SphereGeometry(0.04, 10, 8).translate(0.71, 0.76, 0.05)]), "#ffc93c", 0.014); },
  croc_piel(pon) { // el cuello de piel del abrigo y su pañuelo azul
    const a = [], b = []; for (let r = 0; r < 3; r++) for (let i = 0; i < 15; i++) { const k = i / 14, g = 0.5 + k * (6.283 - 1), w = 0.36 + r * 0.075, y = 0.6 - r * 0.085; (((i + r) % 2) ? a : b).push(mechon([Math.sin(g) * w * 0.85, y, Math.cos(g) * w * 0.78], [Math.sin(g) * (w + 0.17), y + 0.05, Math.cos(g) * (w + 0.13)], [Math.sin(g + 0.14) * (w + 0.2), y - 0.17, Math.cos(g + 0.14) * (w + 0.16)], 0.125, 0.7)); } pon(junta(a), "#4b4656", 0.024); pon(junta(b), "#625c70", 0.024);
    pon(junta([[0, 0.5, 0.31, 0.12], [-0.08, 0.42, 0.33, 0.09], [0.09, 0.41, 0.33, 0.09], [0, 0.34, 0.35, 0.09]].map(([x, y, z, r]) => new THREE.SphereGeometry(r, 14, 10).scale(1, 1, 0.6).translate(x, y, z))), "#3f8fc0", 0.018);
  },
  croc_garfio(pon) { // el garfio dorado
    const u = 0.7071, d = (k, l = 0, z = 0) => V(0.36 + k * 0.72 + l * u, 0.38 - k * 0.72 + l * u, z), p = d(0.24), q = d(0.37); pon(new THREE.CylinderGeometry(0.115, 0.135, 0.19, 20).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), q.clone().sub(p).normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, 0), "#ffc93c", 0.02);
    const c = new THREE.CatmullRomCurve3([d(0.36), d(0.5, -0.02), d(0.66, 0.03), d(0.76, 0.17), d(0.72, 0.34), d(0.58, 0.4), d(0.46, 0.33)]), N = 30, M = 12, pos = [], idx = [], fr = c.computeFrenetFrames(N), o = V(0, 0, 0); for (let i = 0; i <= N; i++) { c.getPointAt(i / N, o); const r = 0.092 * (1 - (i / N) ** 3) + 0.004; for (let j = 0; j < M; j++) { const a = (j / M) * 6.28319, x = Math.cos(a) * r, y = Math.sin(a) * r, n = fr.normals[i], b = fr.binormals[i]; pos.push(o.x + n.x * x + b.x * y, o.y + n.y * x + b.y * y, o.z + n.z * x + b.z * y); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + ((j + 1) % M); idx.push(a, b, a + M, b, b + M, a + M); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "#ffc93c", 0.02);
  },
  // ---------- La foto de SE BUSCA: el tricornio del color de quien juega y la gorra del fotógrafo de la Marina ----------
  novato_sombrero(pon0) {
    const E = 0.87, pon = (g, ...a) => pon0(g.translate(0, -1.3, 0).scale(E, E, E).translate(0, 1.3, 0), ...a);
    const t = -0.12, sube = (a) => 0.33 - 0.27 * Math.cos(3 * a), copa = new THREE.SphereGeometry(1, 40, 20, 0, 6.2832, 0, 1.62).scale(0.63, 0.5, 0.57).translate(0, 1.42, 0); pon(giraX(copa, t), "jugador", 0.03); pon(giraX(ala(0.5, 1.02, 1.4, sube, 0.94), t), "jugador", 0.034);
    const orla = []; for (let i = 0; i < 60; i++) { const a = (i / 60) * 6.28319; orla.push(V(Math.sin(a) * 1.02, 1.4 + sube(a), Math.cos(a) * 1.02 * 0.94)); } pon(giraX(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(orla, true), 120, 0.042, 8, true), t), "#ffcf3f", 0.012);
    pon(giraX(junta([new THREE.SphereGeometry(0.15, 18, 12).scale(1, 0.92, 0.5).translate(0, 1.63, 0.53), new THREE.BoxGeometry(0.15, 0.09, 0.08).translate(0, 1.5, 0.56), ...[-1, 1].map((s) => new THREE.CylinderGeometry(0.026, 0.026, 0.5, 8).rotateZ(s * 1.05).translate(0, 1.55, 0.51))]), t), "#fff8ea", 0.016); pon(giraX(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.038, 10, 8).scale(1, 1.2, 0.6).translate(s * 0.06, 1.63, 0.605))), t), "#2a2036", 0);
    pon(giraX(junta([mechon([0.5, 1.5, -0.12], [0.98, 2.05, -0.42], [0.66, 2.36, -0.98], 0.17, 0.32), mechon([0.48, 1.5, -0.2], [0.7, 1.92, -0.66], [0.3, 1.98, -1.1], 0.13, 0.32)]), t), "#ffffff", 0.02);
  },
  attachan_gorra(pon) { // gorra blanca de la Marina, de lado, con su listón azul y un foquito de flash
    const at = (g) => g.rotateX(-0.2).rotateZ(-0.12).translate(0.03, 1.47, -0.05), c = new THREE.SphereGeometry(1, 44, 24), p = c.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * 0.8, y * (y > 0 ? 0.3 : 0.16) + 0.2, p.getZ(i) * 0.75); } c.computeVertexNormals(); pon(at(c), "#ffffff", 0.032);
    pon(at(new THREE.CylinderGeometry(0.63, 0.655, 0.19, 44, 1, true).scale(1, 1, 0.92).translate(0, 0.02, 0)), "#2f62b8", 0.024); pon(at(new THREE.SphereGeometry(1, 36, 10, 0, 6.2832, 0, 0.9).scale(0.62, 0.11, 0.5).rotateX(0.32).translate(0, -0.1, 0.42)), "#23407c", 0.022);
    pon(at(junta([new THREE.CylinderGeometry(0.1, 0.1, 0.07, 22).rotateX(Math.PI / 2).translate(0, 0.05, 0.6)])), "#ffcf3f", 0.014); pon(at(new THREE.SphereGeometry(0.062, 14, 10).scale(1, 1, 0.5).translate(0, 0.05, 0.64)), "#eafaff", 0);
  },
  // ---------- La plaga: cuernos de hielo ----------
  plaga_cuernos(pon) {
    const tramo = (a, b, r0, r1, n = 6) => { const A = V(...a), B = V(...b), d = B.clone().sub(A), l = d.length(), g = new THREE.CylinderGeometry(r1, r0, l, n).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate(A.x, A.y, A.z).toNonIndexed(); g.computeVertexNormals(); return g; }, big = [], chico = [];
    for (const s of [-1, 1]) { big.push(tramo([s * 0.36, 1.4, 0.06], [s * 0.72, 1.66, 0.12], 0.2, 0.155), tramo([s * 0.69, 1.62, 0.12], [s * 0.86, 2.02, 0.1], 0.16, 0.1), tramo([s * 0.85, 1.98, 0.1], [s * 0.76, 2.42, 0.04], 0.105, 0.001)); chico.push(tramo([s * 0.16, 1.55, 0.02], [s * 0.24, 1.95, -0.02], 0.12, 0.001, 5), tramo([s * 0.5, 1.3, -0.24], [s * 0.86, 1.52, -0.42], 0.12, 0.001, 5), tramo([s * 0.24, 1.42, -0.36], [s * 0.36, 1.82, -0.62], 0.13, 0.001, 5)); }
    chico.push(tramo([0, 1.55, -0.1], [0, 2.08, -0.16], 0.14, 0.001, 5)); pon(junta(big), "#d3f3ff", 0.032); pon(junta(chico), "#8fd4ff", 0.026);
  },
  // ---------- Franky (Water 7): copete azul, nariz de metal, lentes en la frente y sus brazotes con estrellas ----------
  pelo_franky(pon) {
    const en = (x, y, z, k = 1) => [x * (0.47 - y * 0.06) * k, 1.74 + y * 0.33 * k + Math.max(0, z) ** 2 * 0.2, 0.24 + z * 0.56 * k + y * 0.05]; // el copete: un rollo enorme que se sale hacia adelante
    const list = [liso(1.05, 0.07, 0.05)], rollo = new THREE.SphereGeometry(1, 40, 28), p = rollo.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...en(p.getX(i), p.getY(i), p.getZ(i))); rollo.computeVertexNormals(); list.push(rollo);
    for (const s of [-1, 1]) for (const [az, m, to, el, r] of [[30, 54, 88, 26, 0.17], [58, 82, 108, 8, 0.16], [84, 104, 124, -10, 0.15]]) list.push(mechon(enCabeza(s * az, 58, 0.99), enCabeza(s * m, 44, 1.14), enCabeza(s * to, el, 1.08), r));
    for (const az of [140, 165, -165, -140]) list.push(mechon(enCabeza(az, -2, 0.98), enCabeza(az, -24, 1.16), enCabeza(az, -42, 1.1), 0.16));
    pon(junta(list), "#38c6f0", 0.032); pon(junta([-0.55, 0, 0.55].map((k) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-8, 18, 45, 72, 100, 128].map((e) => { const a = (e * Math.PI) / 180, h = Math.sqrt(1 - k * k); return V(...en(k, Math.sin(a) * h, Math.cos(a) * h, 1.005)); })), 28, 0.017, 6))), "#1f8fc4", 0);
  },
  franky_lentes(pon) { // los lentes oscuros, subidos en la frente
    const l = [], o = []; for (const s of [-1, 1]) { const at = (g) => g.rotateX(-0.42).rotateY(s * 0.34).translate(s * 0.225, 1.405, 0.545); l.push(at(new THREE.SphereGeometry(0.17, 24, 14).scale(1.12, 0.72, 0.25))); o.push(at(new THREE.TorusGeometry(0.17, 0.03, 8, 28).scale(1.12, 0.72, 1))); } o.push(new THREE.CylinderGeometry(0.028, 0.028, 0.14, 8).rotateZ(Math.PI / 2).translate(0, 1.42, 0.6)); pon(junta(l), "#26212f", 0); pon(junta(o), "#ff8a2b", 0.014);
    pon(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.04, 10, 8).scale(1.6, 0.5, 0.4).rotateZ(0.6).translate(s * 0.225 - 0.05, 1.455, 0.6))), "#ffffff", 0);
  },
  franky_nariz(pon) { pon(new THREE.CapsuleGeometry(0.06, 0.1, 8, 16).scale(1.1, 1, 0.9).rotateX(-0.12).translate(0, 1.04, 0.635), "#b9c3d2", 0.02); pon(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.016, 8, 6).translate(s * 0.045, 1.09, 0.67))), "#6d7788", 0); },
  franky_cadena(pon) { const b = []; for (let i = 0; i < 20; i++) { const a = -1.35 + (i / 19) * 2.7; b.push(new THREE.TorusGeometry(0.045, 0.02, 7, 14).rotateY(i % 2 ? 1.2 : 0.2).rotateY(a).translate(Math.sin(a) * 0.31, 0.52 - Math.cos(a) * 0.12, Math.cos(a) * 0.31 + 0.03)); } pon(junta(b), "#ffc93c", 0.014); },
  franky_brazo(pon, s = 1) { // antebrazos enormes, con su estrella azul
    const d = (k) => [s * (0.36 + k * 0.72), 0.38 - k * 0.72], [x, y] = d(0.19); pon(new THREE.CapsuleGeometry(0.168, 0.16, 10, 22).rotateZ(s * 0.785).translate(x, y, 0), "#fdf6f0", 0.028); pon(junta([0.045, 0.335].map((k) => { const [a, b] = d(k); return new THREE.CylinderGeometry(0.135, 0.135, 0.05, 22).rotateZ(s * 0.785).translate(a, b, 0); })), "#e8463a", 0.016);
    const f = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 + Math.PI / 2, r = i % 2 ? 0.055 : 0.128; f[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } pon(junta([0, Math.PI].map((q) => new THREE.ExtrudeGeometry(f, { depth: 0.03, bevelEnabled: false }).translate(0, 0, 0.15).rotateY(q).translate(x, y, 0))), "#2f7fe0", 0);
  },
  franky_brazo_d(pon) { CODIGO.franky_brazo(pon, -1); },
  // ---------- Rob Lucci (CP9): sombrero de copa, melena negra, traje y su paloma Hattori ----------
  pelo_lucci(pon) {
    const list = [liso(1.055, 0.08, 0.05)]; for (const [az, x] of [[78, 1], [100, 0], [124, 1], [150, 0], [180, 1], [-150, 0], [-124, 1], [-100, 0], [-78, 1]]) { const a = enCabeza(az, 8, 0.98), b = enCabeza(az, -30, 1.24), c = enCabeza(az + (x ? 6 : -6), -40, 1.16); list.push(mechon(a, [b[0], 0.76, b[2] - 0.04], [c[0], 0.2 + (x ? 0 : 0.08), Math.min(c[2], -0.06) - 0.12], 0.18, 0.55)); }
    for (const s of [-1, 1]) { list.push(mechon(enCabeza(s * 22, 60, 0.99), enCabeza(s * 46, 34, 1.15), enCabeza(s * 60, -4, 1.09), 0.13), mechon(enCabeza(s * 50, 50, 0.98), enCabeza(s * 68, 6, 1.15), [s * 0.64, 0.62, 0.2], 0.14, 0.6)); } pon(junta(list), "#28232f", 0.028);
  },
  lucci_sombrero(pon) { // de copa, con la cinta del color de quien juega
    const t = -0.08, body = new THREE.LatheGeometry([[0, 2.2], [0.53, 2.2], [0.585, 2.16], [0.55, 1.92], [0.52, 1.66], [0.545, 1.42], [0.57, 1.36]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 40);
    pon(giraX(body, t), "#322c3c", 0.034); pon(giraX(ala(0.46, 0.92, 1.42, (a) => 0.17 * Math.sin(a) ** 2, 0.92), t), "#322c3c", 0.03); pon(giraX(new THREE.CylinderGeometry(0.54, 0.565, 0.17, 40, 1, true).translate(0, 1.55, 0), t), "jugador", 0.014);
  },
  lucci_corbata(pon) { pon(junta([new THREE.OctahedronGeometry(0.085).scale(1.05, 0.8, 0.6).translate(0, 0.5, 0.33), new THREE.ConeGeometry(0.1, 0.36, 4).scale(1, 1, 0.42).rotateX(Math.PI).translate(0, 0.3, 0.385).toNonIndexed()]), "jugador", 0.018); },
  lucci_hattori(pon) { // la paloma, parada en el ala del sombrero, con su corbatita
    const at = (g) => g.scale(1.25, 1.25, 1.25).rotateY(0.25).translate(0.7, 1.55, 0.2), W = "#ffffff"; pon(at(junta([new THREE.SphereGeometry(0.17, 20, 14).scale(0.9, 1.05, 1.15).translate(0, 0.12, 0), new THREE.SphereGeometry(0.125, 20, 14).translate(0, 0.35, 0.07), mechon([0, 0.1, -0.12], [0, 0.1, -0.3], [0, -0.02, -0.42], 0.1, 0.5)])), W, 0.022);
    pon(at(junta([-1, 1].map((s) => mechon([s * 0.13, 0.2, 0.06], [s * 0.21, 0.08, -0.08], [s * 0.12, -0.02, -0.27], 0.11, 0.4)))), "#dfe5f0", 0.016); pon(at(new THREE.ConeGeometry(0.034, 0.1, 10).rotateX(Math.PI / 2).translate(0, 0.335, 0.22)), "#ffb23a", 0.012);
    pon(at(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.024, 10, 8).translate(s * 0.066, 0.385, 0.172)))), "#17121c", 0); pon(at(junta([new THREE.OctahedronGeometry(0.036).translate(0, 0.235, 0.17), new THREE.ConeGeometry(0.045, 0.14, 4).rotateX(Math.PI).scale(1, 1, 0.5).translate(0, 0.15, 0.2).toNonIndexed()])), "jugador", 0.01);
  },
  // ---------- El CP9: Kaku, Jabra y Kalifa (La cuerda de Enies Lobby) ----------
  kaku_pelo(pon) { // naranja y corto: lo que se le ve debajo de la gorra
    const list = [new THREE.SphereGeometry(1, 30, 16, Math.PI + 0.12, Math.PI - 0.24, 1, 1.15).scale(0.69 * 1.05, 0.6 * 1.05, 0.6 * 1.05).translate(0, HEAD[1], 0)]; for (const [az, w] of [[100, 1], [118, 0], [138, 1], [160, 0], [180, 1], [-160, 0], [-138, 1], [-118, 0], [-100, 1]]) list.push(mechon(enCabeza(az, 2, 0.98), enCabeza(az, -20, 1.16), enCabeza(az + (w ? 7 : -7), -40, 1.1), 0.14, 0.6)); pon(junta(list), "#ff9838", 0.026);
  },
  kaku_nariz(pon) { pon(new THREE.BoxGeometry(0.16, 0.15, 0.62, 2, 2, 4).rotateX(0.05).translate(0, 1.03, 0.86), "#fdf6f0", 0.026); }, // larga y cuadrada
  kaku_gorra(pon) { // negra, con la visera larga y su franja del color de quien juega
    const t = -0.16, k = 1.12, gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], 0), a = 1.3, y = HEAD[1] + Math.cos(a) * 0.56 * k, r = Math.sin(a) * k, N = "#37313f";
    pon(gira(new THREE.SphereGeometry(1, 40, 22, 0, 6.2832, 0, a).scale(0.69 * k, 0.6 * k, 0.6 * k).translate(0, HEAD[1], 0)), N, 0.03); pon(gira(new THREE.CylinderGeometry(1, 1.02, 0.11, 48, 1, true).scale(0.69 * r, 1, 0.6 * r).translate(0, y + 0.03, 0)), "jugador", 0.02);
    const v = new THREE.SphereGeometry(1, 34, 10, 0, 6.2832, 0, Math.PI / 2).scale(0.5, 0.1, 0.56).translate(0, y - 0.03, 0.56); pon(gira(v), N, 0.026); pon(gira(new THREE.SphereGeometry(0.05, 12, 8).scale(1, 0.6, 1).translate(0, HEAD[1] + 0.6 * k, 0)), "#ffffff", 0.012); pon(gira(junta([-1, 1].map((s) => new THREE.BoxGeometry(0.05, 0.2, 0.03).rotateX(-0.75).translate(s * 0.07, HEAD[1] + 0.43, 0.475 * k)))), "#ffffff", 0);
  },
  kaku_cuello(pon) { // el cuello alto de la chamarra, con su cierre
    pon(new THREE.CylinderGeometry(0.315, 0.37, 0.2, 44, 1, true).scale(1, 1, 0.92).translate(0, 0.53, 0), "#37313f", 0.024); pon(new THREE.TorusGeometry(0.317, 0.026, 8, 44).rotateX(Math.PI / 2).scale(1, 1, 0.92).translate(0, 0.63, 0), "#ffffff", 0.01);
    pon(junta([new THREE.BoxGeometry(0.035, 0.5, 0.02).rotateX(-0.16).translate(0, 0.33, 0.375), new THREE.TorusGeometry(0.04, 0.014, 6, 16).translate(0, 0.5, 0.36)]), "#ffd45a", 0.006);
  },
  jabra_pelo(pon) { // negro, todo para atrás, con las dos antenitas de la frente
    const list = [liso(1.05, 0.075, 0.04)]; for (const [az, m, to, el, r] of [[-30, -36, -44, -8, 0.13], [-12, -14, -18, 10, 0.12], [12, 14, 18, 10, 0.12], [30, 36, 44, -8, 0.13]]) list.push(mechon(enCabeza(az, 40, 1), enCabeza(m, 66, 1.16), enCabeza(az + 180 - to, 50 + el, 1.07), r)); for (const s of [-1, 1]) list.push(mechon(enCabeza(s * 9, 52, 1), [s * 0.16, 1.86, 0.62], [s * 0.44, 1.78, 0.86], 0.05, 0.6));
    pon(junta(list), "#2a2632", 0.028);
  },
  jabra_trenza(pon) { // la trenza que le llega a las rodillas
    const b = [], y0 = 0.86; for (let i = 0; i < 8; i++) { const k = i / 7, r = 0.15 * (1 - k * 0.42); b.push(new THREE.SphereGeometry(1, 16, 12).scale(r * 1.1, r * 0.9, r * 0.85).rotateZ(i % 2 ? 0.5 : -0.5).translate((i % 2 ? 1 : -1) * 0.035, y0 - i * 0.155, -0.62 - Math.sin(k * 3) * 0.06)); } pon(junta(b), "#2a2632", 0.024);
    pon(new THREE.TorusGeometry(0.085, 0.034, 8, 20).rotateX(Math.PI / 2).translate(0, y0 - 1.17, -0.63), "jugador", 0.014); pon(mechon([0, y0 - 1.16, -0.63], [0.02, y0 - 1.26, -0.66], [0, y0 - 1.42, -0.62], 0.085, 0.8), "#2a2632", 0.018);
  },
  jabra_bigote(pon) { pon(junta([-1, 1].map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.06, 0.965, 0.625), V(s * 0.2, 0.94, 0.66), V(s * 0.31, 0.8, 0.64), V(s * 0.35, 0.6, 0.62)]), 20, 0.02, 7))), "#2a2632", 0.01); },
  kalifa_pelo(pon) { // rubio y lacio, con el fleco de lado
    const list = [liso(1.06, 0.07, 0.045)]; for (const [az, m, to, el, r] of [[14, -6, -24, 24, 0.14], [14, -24, -46, 16, 0.15], [12, -42, -66, 0, 0.15], [20, 36, 50, 18, 0.14], [26, 52, 70, 0, 0.14]]) list.push(mechon(enCabeza(az, 62, 0.99), enCabeza(m, 44, 1.15), enCabeza(to, el, 1.09), r));
    for (const s of [-1, 1]) list.push(mechon(enCabeza(s * 68, 36, 0.98), enCabeza(s * 76, -8, 1.14), [s * 0.64, 0.4, 0.16], 0.15, 0.6)); pon(junta(list), "#ffdf6e", 0.028);
  },
  kalifa_melena(pon) { const list = []; for (const [x, w, l] of [[-0.42, 0.2, 0.08], [-0.22, 0.23, -0.04], [0, 0.25, -0.08], [0.22, 0.23, -0.04], [0.42, 0.2, 0.08]]) list.push(mechon([x * 0.8, 1.02, -0.42], [x * 1.25, 0.5, -0.66], [x * 1.05, -0.12 + l, -0.52], w, 0.6)); pon(junta(list), "#ffdf6e", 0.028); },
  kalifa_lentes(pon) { // angostos, de secretaria
    const aro = (s) => { const a = 0.17, b = 0.095, r = 0.05, p = []; for (const [cx, cy, d] of [[a - r, b - r, 0], [-a + r, b - r, 1], [-a + r, -b + r, 2], [a - r, -b + r, 3]]) for (let i = 0; i <= 4; i++) { const q = ((d + i / 4) * Math.PI) / 2; p.push(V(cx + Math.cos(q) * r, cy + Math.sin(q) * r, 0)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, true), 70, 0.02, 7, true).rotateZ(s * 0.1).rotateX(-0.04).rotateY(s * 0.4).translate(s * 0.265, 1.09, 0.61); };
    pon(junta([aro(-1), aro(1), new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8).rotateZ(Math.PI / 2).translate(0, 1.11, 0.665), ...[-1, 1].map((s) => new THREE.CylinderGeometry(0.017, 0.017, 0.4, 8).rotateX(Math.PI / 2).rotateY(s * -0.36).translate(s * 0.59, 1.12, 0.3))]), "#3a2f4a", 0.008);
  },
  kalifa_vestido(pon) { CODIGO.conis_vestido((g, c, l) => pon(g, c === "#ff7f7a" ? "#433b52" : c === "#ffd3dc" ? "#ffffff" : "#ffd45a", l)); },
  kalifa_falda(pon) { CODIGO.conis_falda((g, c, l) => pon(g, c === "#ff7f7a" ? "#433b52" : "jugador", l)); },
  // ---------- Spandam: la máscara de cuero que le detiene la cara ----------
  pelo_spandam(pon) { CODIGO.pelo_sabo((g, c, l) => pon(g, "#b9a4dc", l)); },
  spandam_mascara(pon) {
    const k = 1.03, aro = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([az, el]) => V(...enCabeza(az, el, k)))), 40, r, 7), banda = [aro([[-88, -24], [-56, -28], [-28, -30], [0, -31], [28, -30], [56, -28], [88, -24]], 0.05), aro([[-88, 34], [-50, 39], [0, 42], [50, 39], [88, 34]], 0.05), aro([[0, 42], [0, 26], [0, 10], [0, -6]], 0.04)];
    for (const s of [-1, 1]) banda.push(aro([[s * 72, 36], [s * 71, 10], [s * 70, -26]], 0.05)); pon(junta(banda), "#8f5a34", 0.02); const rem = []; for (const [az, el] of [[0, 42], [-71, 34], [71, 34], [-70, -26], [70, -26], [-34, 40], [34, 40], [-34, -30], [34, -30]]) rem.push(new THREE.SphereGeometry(0.036, 10, 8).translate(...enCabeza(az, el, k + 0.06))); pon(junta(rem), "#ffd45a", 0.01);
  },
  // ---------- Mr. 2 Bon Clay ----------
  pelo_mr2(pon) { // negro, corto y aplastado hacia atrás, con su remolino en la frente; las mejillas quedan libres
    const list = [liso(1.05, 0.08, 0.05)]; for (const [az, w] of [[112, 0], [138, 1], [164, 0], [-164, 1], [-138, 0], [-112, 1]]) list.push(mechon(enCabeza(az, 2, 0.98), enCabeza(az + (w ? 4 : -4), -16, 1.13), enCabeza(az + (w ? 8 : -8), -34, 1.06), 0.17));
    for (const s of [-1, 1]) { for (const [az, m, to, el] of [[60, 68, 74, 4], [80, 90, 97, -14]]) list.push(mechon(enCabeza(s * az, 52, 0.98), enCabeza(s * m, 26, 1.13), enCabeza(s * to, el, 1.06), 0.16)); for (const [a, b, c, e] of [[10, 38, 62, 18], [8, 28, 50, 27], [4, 14, 32, 36]]) list.push(mechon(enCabeza(s * a, 62, 0.99), enCabeza(s * b, 48, 1.15), enCabeza(s * c, e, 1.08), 0.15)); }
    list.push(mechon(enCabeza(-4, 62, 0.98), enCabeza(4, 74, 1.34), enCabeza(16, 50, 1.3), 0.12, 0.7)); pon(junta(list), "#262036", 0.028);
  },
  mr2_cisnes(pon) { // los dos cisnes le salen de los hombros, y su cuello de holanes
    const W = "#ffffff", cuello = [], pico = [], ojo = []; for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V(s * 0.3, 0.2, -0.36), V(s * 0.58, 0.5, -0.5), V(s * 0.98, 0.72, -0.4), V(s * 1.06, 1.16, -0.3), V(s * 0.86, 1.5, -0.24), V(s * 0.98, 1.72, -0.1), V(s * 1.16, 1.62, 0.06)]); cuello.push(new THREE.TubeGeometry(c, 46, 0.085, 12), new THREE.SphereGeometry(0.145, 20, 14).scale(0.95, 0.95, 1.12).translate(s * 1.15, 1.62, 0.06)); pico.push(new THREE.ConeGeometry(0.062, 0.24, 12).rotateX(Math.PI / 2 + 0.25).translate(s * 1.17, 1.57, 0.28)); for (const q of [-1, 1]) ojo.push(new THREE.SphereGeometry(0.026, 10, 8).scale(1, 1.4, 1).translate(s * 1.15 + q * 0.08, 1.66, 0.17)); }
    pon(junta(cuello), W, 0.026); pon(junta(pico), "#ffa53a", 0.016); pon(junta(ojo), "#17121c", 0);
    const a1 = [], a2 = []; for (let i = 0; i < 20; i++) { const a = 0.3 + (i / 19) * (6.283 - 0.6), w = 0.36; (i % 2 ? a1 : a2).push(new THREE.SphereGeometry(0.095, 12, 9).scale(1, 0.62, 1).translate(Math.sin(a) * w * 0.95, 0.52, Math.cos(a) * w * 0.86)); } pon(junta(a1), "#8fd8f2", 0.018); pon(junta(a2), "#c6eefc", 0.018);
  },
  bailarina_tutu(pon) { CODIGO.mr2_tutu((g, c, l) => pon(g, c === "#ffffff" ? c : "jugador", l)); }, // el de quien juega, de su color
  mr2_zapatillaL(pon) { zapatilla(pon, 1); }, mr2_zapatillaR(pon) { zapatilla(pon, -1); },
  mr2_holanes(pon) { CODIGO.mr2_cisnes((g, c, l) => (c === "#8fd8f2" || c === "#c6eefc") && pon(g, c, l)); }, // el puro cuello, sin los cisnes
  mr2_tutu_crema(pon) { CODIGO.mr2_tutu((g, c, l) => pon(g, c === "#ffd3e6" ? "#ffe0b0" : c === "#ff5d9a" ? "#ff6a3c" : c, l)); },
  mr2_zapatilla_coralL(pon) { zapatilla((g, c, l) => pon(g, c === "#ff9fc8" ? "#ff8f5e" : "#e8502a", l), 1); }, mr2_zapatilla_coralR(pon) { zapatilla((g, c, l) => pon(g, c === "#ff9fc8" ? "#ff8f5e" : "#e8502a", l), -1); },
  // ---------- Vivi (Alabasta): pelo celeste con su cola larga, y vestido blanco con azul y oro ----------
  pelo_vivi(pon) {
    const list = [casco(1.055), liso(1.04, 0.075, 0.035)]; for (const s of [-1, 1]) { for (const [az, m, to, el, r] of [[5, 26, 50, 16, 0.15], [4, 40, 66, 0, 0.14], [2, 12, 30, 30, 0.12]]) list.push(mechon(enCabeza(s * az, 70, 0.99), enCabeza(s * m, 44, 1.15), enCabeza(s * to, el, 1.09), r)); list.push(mechon(enCabeza(s * 66, 26, 0.99), enCabeza(s * 82, -14, 1.17), enCabeza(s * 70, -56, 1.12), 0.12)); }
    for (const [x, z, r] of [[0, 0, 0.27], [-0.17, 0.05, 0.2], [0.17, 0.05, 0.2]]) list.push(mechon([x * 0.4, 1.42, -0.52], [x * 1.9, 1.35, -1.12 + z], [x * 2.3, 0.02 + z * 2, -0.86], r, 0.8)); // la cola
    pon(junta(list), "#6cc9ee", 0.028); pon(junta([new THREE.TorusGeometry(0.15, 0.05, 10, 26).rotateX(0.95).translate(0, 1.44, -0.62)]), "#ffc93c", 0.014);
  },
  vivi_aretes(pon) { for (const s of [-1, 1]) { const [x, , z] = enCabeza(s * 86, -10, 1.06); pon(new THREE.TorusGeometry(0.075, 0.024, 8, 22).rotateY(1.2).translate(x, 0.9, z + 0.04), "#ffc93c", 0.01); } },
  vivi_vestido(pon) { CODIGO.conis_vestido((g, c, l) => pon(g, c === "#ff7f7a" ? "#fffaf0" : c === "#ffd3dc" ? "#3a92d8" : "#ffc93c", l)); },
  vivi_falda(pon) { CODIGO.conis_falda((g, c, l) => pon(g, c === "#ff7f7a" ? "#fffaf0" : "#ffc93c", l)); pon(new THREE.CylinderGeometry(0.452, 0.46, 0.09, 44, 1, true).scale(1, 1, 0.9).translate(0, 0.13, 0), "#3a92d8", 0.012); },
  mr2_tutu(pon) { // tres capas de tul, paradas como plato
    const capa = (r, y, cae, n, f) => { const N = 96, M = 6, pos = [], idx = []; for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) { const k = i / M, a = (j / N) * 6.28319, q = 0.33 + (r - 0.33) * k; pos.push(Math.sin(a) * q, y - cae * k * k + Math.sin(a * n + f) * 0.035 * k, Math.cos(a) * q * 0.94); } for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * (N + 1) + j; idx.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    pon(capa(0.7, 0.06, 0.13, 13, 0), "#8fd8f2", 0.016); pon(capa(0.76, 0.12, 0.08, 15, 1), "#ffd3e6", 0.016); pon(capa(0.68, 0.17, 0.03, 14, 2), "#ffffff", 0.016); pon(new THREE.TorusGeometry(0.4, 0.045, 9, 50).rotateX(Math.PI / 2).scale(1, 1, 0.9).translate(0, 0.17, 0), "#ff5d9a", 0.014);
  },
  // ---------- Sanji: el fleco rubio que le tapa un ojo, su corbata y el cigarro ----------
  pelo_sanji(pon) {
    const list = [liso(1.055, 0.085, 0.045)]; for (const [az, x] of [[74, 0], [98, 1], [124, 0], [152, 1], [180, 0], [-152, 1], [-124, 0], [-98, 1], [-74, 0]]) list.push(mechon(enCabeza(az, 6, 0.98), enCabeza(az, -26, 1.16), enCabeza(az + (x ? 5 : -5), -46, 1.09), 0.16, 0.6));
    for (const [az, m, to, el, r] of [[-24, -42, -62, 25, 0.12], [-34, -62, -80, 8, 0.13], [-10, -20, -36, 33, 0.09]]) list.push(mechon(enCabeza(az, 62, 0.99), enCabeza(m, 44, 1.13), enCabeza(to, el, 1.08), r));
    for (const [az, m, to, el, r] of [[-6, 8, 13, -16, 0.13], [6, 24, 24, -24, 0.15], [18, 38, 36, -28, 0.16], [30, 54, 50, -26, 0.16], [42, 68, 64, -22, 0.15]]) list.push(mechon(enCabeza(az, 62, 0.99), enCabeza(m, 34, 1.22), enCabeza(to, el, 1.1), r)); pon(junta(list), "#ffd95a", 0.026);
  },
  sanji_corbata(pon) { pon(junta([new THREE.OctahedronGeometry(0.08).scale(1.05, 0.8, 0.6).translate(0, 0.5, 0.33), new THREE.ConeGeometry(0.095, 0.38, 4).scale(1, 1, 0.42).rotateX(Math.PI).translate(0, 0.29, 0.385).toNonIndexed()]), "#231f2e", 0.016); },
  sanji_cigarro(pon) {
    const c = (g) => g.scale(1.15, 1.15, 1.15).rotateX(1.42).rotateY(-0.95).rotateZ(0.12).translate(-0.27, 0.86, 0.64); pon(c(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 12)), "#ffffff", 0.012); pon(c(new THREE.CylinderGeometry(0.031, 0.031, 0.07, 12).translate(0, -0.1, 0)), "#e8a04a", 0); pon(c(new THREE.SphereGeometry(0.036, 12, 10).translate(0, 0.13, 0)), "#ff6a2a", 0.008);
  },
  // ---------- Sogeking contra Van Augur ----------
  soge_mascara(pon) { // su máscara: capucha amarilla con la frente de rayas azul marino, los tres picos y los goggles arriba (la cara queda libre: ahí va la X de Ohara chan)
    const k = 1.085, cap = (desde, hasta, r) => new THREE.SphereGeometry(1, 44, 20, 0, 6.2832, desde, hasta - desde).scale(0.69 * r, 0.54 * r, 0.6 * r), t = -0.24, gira = (g) => g.rotateX(t).translate(0, HEAD[1], 0);
    pon(gira(cap(0, 1.3, k)), "#27376b", 0.03);
    // las rayas amarillas de la frente, de lado a lado
    const raya = (a) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 15 }, (_, i) => { const u = -1.25 + (i / 14) * 2.5, e = a + 0.24 * Math.abs(u) ** 1.5; return V(Math.sin(u) * Math.cos(e) * 0.69 * (k + 0.012), Math.sin(e) * 0.54 * (k + 0.012), Math.cos(u) * Math.cos(e) * 0.6 * (k + 0.012)); })), 30, 0.034, 8); pon(gira(junta([raya(0.62), raya(0.95), raya(1.24)])), "#f7cf3a", 0);
    pon(gira(new THREE.TorusGeometry(1, 0.075, 12, 52).rotateX(Math.PI / 2).scale(0.69 * k * 0.965, 1, 0.6 * k * 0.965).translate(0, Math.cos(1.3) * 0.54 * k, 0)), "#f7cf3a", 0.024);
    // la capucha: atrás y a los lados, hasta la barbilla
    { const g = new THREE.SphereGeometry(1, 48, 26, 0, 6.2832, 1.2, 1.35), p = g.attributes.position, ix = g.index.array, keep = []; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.69 * 1.075, HEAD[1] + p.getY(i) * 0.54 * 1.075, p.getZ(i) * 0.6 * 1.075); for (let i = 0; i < ix.length; i += 3) { let z = -9; for (let j = 0; j < 3; j++) z = Math.max(z, p.getZ(ix[i + j]) - Math.abs(p.getX(ix[i + j])) * 0.08); if (z < 0.12) keep.push(ix[i], ix[i + 1], ix[i + 2]); } g.setIndex(keep); g.computeVertexNormals(); pon(g, "#f7cf3a", 0.026); }
    // los picos: uno a cada lado y el de atrás, como hojas
    for (const s of [-1, 1]) pon(junta([mechon([s * 0.6, 1.26, -0.02], [s * 1.02, 1.36, -0.05], [s * 1.36, 1.8, -0.12], 0.25, 0.4), mechon([s * 0.62, 1.12, -0.05], [s * 0.94, 1.08, -0.1], [s * 1.2, 1.3, -0.18], 0.16, 0.4)]), "#f7cf3a", 0.03);
    pon(junta([mechon([0, 1.5, -0.3], [0, 1.98, -0.42], [0.06, 2.3, -0.74], 0.27, 0.4)]), "#f7cf3a", 0.03);
    // los goggles, subidos en la frente
    const o = [], v = [], n = []; for (const s of [-1, 1]) { const at = (g) => g.rotateX(-0.42).rotateY(s * 0.36).translate(s * 0.235, 1.515, 0.5); o.push(at(new THREE.CylinderGeometry(0.155, 0.175, 0.13, 24).rotateX(Math.PI / 2))); v.push(at(new THREE.SphereGeometry(0.115, 20, 12).scale(1, 1, 0.45).translate(0, 0, 0.065))); for (let i = 0; i < 6; i++) n.push(at(new THREE.SphereGeometry(0.02, 8, 6).translate(Math.cos(i * 1.047) * 0.138, Math.sin(i * 1.047) * 0.138, 0.072))); }
    pon(junta(o), "#f2b21f", 0.022); pon(junta(v), "#3d2320", 0.01); pon(junta(n), "#8a5a14", 0); pon(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.032, 10, 8).rotateX(-0.42).translate(s * 0.235 - 0.045, 1.59, 0.585))), "#ffffff", 0);
  },
  soge_rizos(pon) { const l = []; for (let r = 0; r < 2; r++) for (let i = 0; i < 9 - r; i++) { const [x, y, z] = enCabeza(112 + (i / (8 - r)) * 136, [-26, -48][r], [1.12, 1.12][r]); l.push(new THREE.SphereGeometry(0.15 + (i % 2) * 0.02, 12, 9).translate(x, y, z)); } pon(junta(l), "#241f22", 0.024); }, // el pelo chino que se le sale por la nuca
  soge_nariz(pon) { const a = Math.PI / 2 - 0.1; pon(new THREE.CapsuleGeometry(0.078, 0.44, 8, 18).rotateX(a).translate(0, 1.03, 0.83), "#fdf6f0", 0.026); pon(junta([0.14, 0.05, -0.04].map((y) => new THREE.TorusGeometry(0.08, 0.011, 6, 20).rotateX(Math.PI / 2).translate(0, y, 0).rotateX(a).translate(0, 1.03, 0.83))), "#8d8178", 0); }, // la nariz de la máscara, con sus anillos
  soge_capa(pon) { capaLarga(pon, "#a3202c", "#7c141f"); pon(junta([new THREE.TorusGeometry(0.36, 0.105, 12, 36).rotateX(Math.PI / 2).scale(1.05, 1, 0.92).translate(0, 0.56, 0.01), new THREE.TorusGeometry(0.33, 0.085, 10, 32).rotateX(Math.PI / 2 + 0.16).scale(1.05, 1, 0.95).translate(0, 0.47, 0.04)]), "#a3202c", 0.022); }, // la capa vino, enrollada en el cuello
  augur_sombrero(pon) { // el sombrerote negro: una media luna que se dobla sobre los hombros, con las puntas hacia abajo
    const N = 44, M = 16, pos = [], idx = []; for (let i = 0; i <= N; i++) { const u = -1 + (i / N) * 2, w = Math.max(0.002, (1 - Math.abs(u) ** 2.1)) ** 0.75, cx = u * 1.32, cy = 1.63 - 0.46 * Math.abs(u) ** 1.9, cz = -0.03 - 0.1 * u * u; for (let j = 0; j < M; j++) { const a = (j / M) * 6.28319, z = Math.cos(a) * 0.86 * w, y = Math.sin(a) * 0.115 * w; pos.push(cx, cy + y + 0.1 * (z / 0.86) ** 2 * (z > 0 ? -0.55 : 0.9), cz + z); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = i * M + j, w = i * M + ((j + 1) % M); idx.push(q, w, q + M, w, w + M, q + M); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(giraX(g, -0.1), "#262a36", 0.034);
    pon(giraX(new THREE.SphereGeometry(1, 40, 20, 0, 6.2832, 0, 1.55).scale(0.64, 0.44, 0.58).translate(0, 1.6, -0.02), -0.1), "#262a36", 0.034); pon(giraX(new THREE.CylinderGeometry(0.632, 0.655, 0.11, 44, 1, true).scale(1, 1, 0.91).translate(0, 1.69, -0.02), -0.1), "#5b6273", 0.01);
  },
  pelo_augur(pon) { // cobrizo y chino, hasta los hombros
    const list = [liso(1.03, 0.08, 0.05)]; for (let r = 0; r < 4; r++) { const el = [4, -16, -36, -56][r], n = [11, 12, 12, 10][r]; for (let i = 0; i < n; i++) { const az = 72 + (i / (n - 1)) * 216, [x, y, z] = enCabeza(az, el, [1.06, 1.13, 1.16, 1.12][r]); list.push(new THREE.SphereGeometry(0.135 + ((i + r) % 2) * 0.03, 11, 8).translate(x, y - r * 0.02, z)); } } pon(junta(list), "#9a4f2a", 0.024);
  },
  augur_lente(pon) { // el monóculo de francotirador, con su retícula, y el lente delgado del otro ojo
    const at = (s) => (g) => g.rotateX(-0.05).rotateY(s * 0.4).translate(s * 0.262, 1.12, 0.6), m = at(-1), f = at(1); pon(m(new THREE.CylinderGeometry(0.2, 0.215, 0.1, 30).rotateX(Math.PI / 2)), "#d9a035", 0.02); pon(m(new THREE.SphereGeometry(0.172, 26, 14).scale(1, 1, 0.3).translate(0, 0, 0.045)), "#1fb7ae", 0);
    pon(m(junta([new THREE.BoxGeometry(0.33, 0.016, 0.012), new THREE.BoxGeometry(0.016, 0.33, 0.012), new THREE.TorusGeometry(0.085, 0.009, 6, 26)]).translate(0, 0, 0.1)), "#0e3b40", 0); pon(m(new THREE.CapsuleGeometry(0.02, 0.075, 4, 8).rotateZ(-0.7).translate(-0.075, 0.075, 0.105)), "#eafffb", 0);
    pon(f(new THREE.TorusGeometry(0.165, 0.02, 8, 30)), "#d9a035", 0.008); pon(junta([new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8).rotateZ(Math.PI / 2).translate(0, 1.15, 0.64), ...[-1, 1].map((s) => new THREE.CylinderGeometry(0.018, 0.018, 0.44, 8).rotateX(Math.PI / 2).rotateY(s * -0.36).translate(s * 0.585, 1.15, 0.3))]), "#d9a035", 0.008);
  },
  augur_capa(pon) { // la capa negra, con el cuello parado y las balas cruzadas en el pecho
    capaLarga(pon, "#2b303c", "#4a5364"); const N = 34, pos = [], idx = []; for (let i = 0; i <= N; i++) { const a = 0.95 + (i / N) * (6.2832 - 1.9), h = Math.sin((i / N) * Math.PI) ** 0.6; for (const [r, y] of [[0.35, 0.44], [0.5, 0.46 + 0.26 * h]]) pos.push(Math.sin(a) * r, y, Math.cos(a) * r * 0.94); } for (let i = 0; i < N; i++) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "#2b303c", 0.024);
    const l = [], b = []; for (let i = 0; i <= 12; i++) { const k = i / 12, x = -0.27 + k * 0.54, y = 0.47 - k * 0.46, z = Math.sqrt(Math.max(0.01, 0.13 - x * x * 0.75)) + 0.035; l.push(V(x, y, z)); if (i % 2) b.push(new THREE.CapsuleGeometry(0.024, 0.075, 4, 8).rotateZ(-0.7).translate(x, y, z + 0.045)); } pon(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l), 26, 0.045, 7), "#6b4426", 0.014); pon(junta(b), "#ffcf4a", 0.008);
  },
  // ---------- Kizaru dispara: el almirante y los que se cuelan en Sabaody ----------
  pelo_kizaru(pon) { // negro, corto y chinito: bolitas apretadas sobre una cabeza de pelo; las mejillas quedan libres
    const list = [liso(1.045, 0.085, 0.06)], b = (az, el, r, k = 1.045) => { const [x, y, z] = enCabeza(az, el, k); list.push(new THREE.SphereGeometry(r, 9, 7).translate(x, y + 0.02, z)); };
    for (let f = 0; f < 6; f++) { const n = [22, 21, 18, 14, 9, 4][f], el = [-14, 6, 26, 45, 63, 80][f]; for (let i = 0; i < n; i++) { const az = f < 2 ? 78 + (i / (n - 1)) * 204 : f === 2 ? 58 + (i / (n - 1)) * 244 : (i / n) * 360 + f * 13; b(az, el, 0.092 + ((i * 7 + f) % 3) * 0.012); } } for (const az of [-40, -24, -8, 8, 24, 40]) b(az, 37 + (Math.abs(az) < 10 ? 3 : 0), 0.088); for (let i = 0; i < 13; i++) b(112 + (i / 12) * 136, -33, 0.09, 1.03); pon(junta(list), "#2f2934", 0.024);
  },
  kizaru_lentes(pon) { // sus lentes ámbar, con el armazón oscuro
    const l = [], o = [], b = []; for (const s of [-1, 1]) { const at = (g) => g.rotateX(-0.05).rotateY(s * 0.42).translate(s * 0.262, 1.125, 0.572); l.push(at(new THREE.SphereGeometry(0.2, 28, 14).scale(1.06, 0.86, 0.24))); o.push(at(new THREE.TorusGeometry(0.2, 0.026, 8, 32).scale(1.06, 0.86, 1))); b.push(at(new THREE.CapsuleGeometry(0.022, 0.13, 4, 8).rotateZ(-0.7).translate(-0.05, 0.05, 0.058)), at(new THREE.SphereGeometry(0.02, 8, 6).translate(0.045, -0.05, 0.055))); }
    o.push(new THREE.CylinderGeometry(0.024, 0.024, 0.15, 8).rotateZ(Math.PI / 2).translate(0, 1.15, 0.622)); for (const s of [-1, 1]) o.push(new THREE.CylinderGeometry(0.02, 0.02, 0.44, 8).rotateX(Math.PI / 2).rotateY(s * -0.36).translate(s * 0.585, 1.16, 0.28)); pon(junta(l), "#f08a1c", 0); pon(junta(o), "#4a2a1a", 0.01); pon(junta(b), "#ffe9b0", 0);
  },
  kizaru_corbata(pon) { // camisa verde y corbata naranja (la suya es lila, pero OBS recorta el morado)
    pon(junta([-1, 1].map((s) => new THREE.ConeGeometry(0.15, 0.23, 4).scale(1, 1, 0.34).rotateX(Math.PI).rotateZ(s * 0.5).translate(s * 0.13, 0.5, 0.325).toNonIndexed())), "#2f7a55", 0.014);
    pon(junta([new THREE.OctahedronGeometry(0.075).scale(1.05, 0.85, 0.6).translate(0, 0.5, 0.375), new THREE.ConeGeometry(0.095, 0.4, 4).scale(1, 1, 0.42).rotateX(Math.PI).translate(0, 0.27, 0.41).toNonIndexed()]), "#ff9a3d", 0.016);
  },
  kizaru_capa(pon) { // el abrigo de almirante, puesto en los hombros: blanco, con charreteras de oro y su «Justicia» en la espalda
    const N = 40, M = 16, pos = [], idx = [], at = (u, v, k = 0) => { const a = Math.PI + (u - 0.5) * 3.9, r = 0.4 + 0.27 * v ** 0.8 + Math.cos(a * 9) * 0.02 * v + k, y = 0.6 - v * 0.98 - 0.1 * Math.cos((u - 0.5) * Math.PI) * v; return [Math.sin(a) * r * 1.06, y, Math.cos(a) * r * 0.9 - 0.06 * v]; };
    for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) pos.push(...at(j / N, i / M)); for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * (N + 1) + j, w = q + N + 1; idx.push(q, w, q + 1, q + 1, w, w + 1); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "#ffffff", 0.024);
    const orilla = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), 40, r, 6), uno = Array.from({ length: 41 }, (_, i) => at(i / 40, 0.985, 0.004)); pon(junta([orilla(uno, 0.022), orilla(Array.from({ length: 12 }, (_, i) => at(0, i / 11, 0.004)), 0.022), orilla(Array.from({ length: 12 }, (_, i) => at(1, i / 11, 0.004)), 0.022)]), "#2f5fb0", 0);
    pon(new THREE.TorusGeometry(0.4, 0.075, 10, 36, 3.9).rotateX(Math.PI / 2).rotateY(Math.PI / 2 + 1.95 + Math.PI).scale(1.06, 1, 0.9).translate(0, 0.6, 0), "#ffffff", 0.02); // el cuello del abrigo
    for (const s of [-1, 1]) { pon(new THREE.CylinderGeometry(0.17, 0.19, 0.06, 22).rotateZ(s * -0.32).translate(s * 0.43, 0.61, -0.02), "#ffc93c", 0.018); const f = []; for (let i = 0; i < 11; i++) { const a = -1.9 + (i / 10) * 3.8 + (s > 0 ? Math.PI / 2 : -Math.PI / 2); f.push(new THREE.CapsuleGeometry(0.026, 0.11, 4, 7).translate(s * 0.45 + Math.sin(a) * 0.18, 0.52, -0.02 + Math.cos(a) * 0.17)); } pon(junta(f), "#f0a81e", 0.012); }
    // 正義: cada raya es una tira pegada a la tela (x de −1 a 1 y y de 0 a 1 dentro de su cuadro)
    const raya = (cy, l) => l.map(([x0, y0, x1, y1]) => { const p = (x, y) => at(0.5 + x * 0.086, cy + y * 0.36, 0.014), n = 5, t = Math.abs(x1 - x0) > Math.abs(y1 - y0) ? [0, 0.062] : [0.2, 0], v = [], ix = []; for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n; v.push(...p(x - t[0] / 2, y - t[1] / 2), ...p(x + t[0] / 2, y + t[1] / 2)); if (i < n) { const q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; });
    pon(junta([...raya(0.1, [[-0.9, 0.06, 0.9, 0.06], [0, 0.06, 0, 0.94], [0, 0.48, 0.72, 0.48], [-0.56, 0.42, -0.56, 0.94], [-1, 0.94, 1, 0.94]]), ...raya(0.53, [[-0.45, 0, -0.25, 0.09], [0.45, 0, 0.25, 0.09], [-0.8, 0.13, 0.8, 0.13], [-0.62, 0.25, 0.62, 0.25], [-1, 0.38, 1, 0.38], [0, 0.13, 0, 0.38], [-0.95, 0.62, 1, 0.62], [-0.42, 0.46, -0.42, 1], [-0.9, 0.84, -0.05, 0.76], [0.2, 0.45, 0.72, 1], [0.72, 1, 0.95, 0.9], [0.78, 0.7, 0.05, 0.96], [0.62, 0.46, 0.8, 0.54], [-0.42, 0.46, -0.8, 0.5]])]), "#23283a", 0);
  },
  sabaody_gorra(pon) { // la gorra de Sabaody Park, del color de quien juega, con dos resortes y sus burbujas de resina
    const t = -0.2, k = 1.07, gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], 0), a = 1.36, y = HEAD[1] + Math.cos(a) * 0.54 * k, r = Math.sin(a) * k;
    pon(gira(new THREE.SphereGeometry(1, 40, 22, 0, 6.2832, 0, a).scale(0.69 * k, 0.56 * k, 0.6 * k).translate(0, HEAD[1], 0)), "jugador", 0.03); pon(gira(new THREE.TorusGeometry(1, 0.058, 10, 48).rotateX(Math.PI / 2).scale(0.69 * r, 1, 0.6 * r).translate(0, y, 0)), "#fff8ea", 0.02);
    { const g = new THREE.SphereGeometry(1, 34, 10, 0, 6.2832, 0, Math.PI / 2).scale(0.46, 0.09, 0.42).translate(0, y - 0.02, 0.56); pon(gira(g), "#fff8ea", 0.02); }
    const res = [], bol = [], luz = []; for (const s of [-1, 1]) { const pts = [], p0 = V(s * 0.27, 1.6, -0.1), p1 = V(s * 0.47, 2.03, -0.14); for (let i = 0; i <= 44; i++) { const q = (i / 44) * 4.5 * 6.2832; pts.push(p0.clone().lerp(p1, i / 44).add(V(Math.cos(q) * 0.045, 0, Math.sin(q) * 0.045))); } res.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.019, 6)); bol.push(new THREE.SphereGeometry(0.19, 22, 16).translate(s * 0.51, 2.18, -0.14)); for (const z of [0.13, -0.17]) luz.push(new THREE.SphereGeometry(0.058, 10, 8).scale(1.3, 0.8, 0.5).rotateZ(0.6).translate(s * 0.51 - 0.06, 2.26, z - 0.14)); }
    pon(junta(res), "#ffc93c", 0.01); pon(junta(bol), "#a6ecff", 0.024); pon(junta(luz), "#ffffff", 0);
  },
  // ---------- El libro de Mont-d'Or: el del sombrero de copa con listón rosa, y los invitados a la fiesta de té con su pastelito ----------
  pelo_montdor(pon) { // rubio, disparado hacia los lados en mechones largos, con rayas más oscuras; las mejillas quedan libres
    const a = [liso(1.05, 0.09, 0.06)], b = []; for (const s of [-1, 1]) [[74, 34, 1.75, 0.16], [80, 18, 1.98, 0.17], [84, 0, 2.02, 0.17], [92, -18, 1.86, 0.16], [104, -36, 1.62, 0.15]].forEach(([az, el, l, r], i) => (i % 2 ? b : a).push(mechon(enCabeza(s * (az + 16), el * 0.7, 0.92), enCabeza(s * az, el, 1.32), enCabeza(s * (az - 4), el + 10, l), r, 0.7)));
    for (const [az, m, to] of [[-30, -42, -56], [-10, -22, -34], [10, 22, 34], [30, 42, 56]]) a.push(mechon(enCabeza(az, 58, 0.99), enCabeza(m, 40, 1.14), enCabeza(to, 20, 1.1), 0.12)); for (const az of [130, 160, 190, 220]) b.push(mechon(enCabeza(az, 2, 0.98), enCabeza(az, -22, 1.22), enCabeza(az, -46, 1.2), 0.17)); pon(junta(a), "#ffe07a", 0.028); pon(junta(b), "#f0b43a", 0.028);
  },
  montdor_sombrero(pon) { // de copa, alto y morado casi negro, con su listón rosa y el moño
    const t = -0.1, y0 = 1.42, body = new THREE.LatheGeometry([[0, 2.36], [0.55, 2.36], [0.61, 2.31], [0.55, 2.02], [0.5, 1.7], [0.52, 1.44], [0.55, 1.36]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 40); pon(giraX(body, t), "#33264a", 0.034); pon(giraX(ala(0.46, 0.98, y0, (a) => 0.2 * Math.sin(a) ** 2, 0.92), t), "#33264a", 0.03);
    pon(giraX(new THREE.CylinderGeometry(0.525, 0.56, 0.22, 40, 1, true).translate(0, 1.58, 0), t), "#ff7fb8", 0.016); const m = (g) => giraX(g.rotateY(0.62).translate(0.32, 1.6, 0.46), t); pon(m(junta([mechon([0, 0, 0], [0.16, 0.2, 0], [0.34, 0.08, 0], 0.13, 0.6), mechon([0, 0, 0], [-0.16, 0.2, 0], [-0.34, 0.08, 0], 0.13, 0.6)])), "#ff9ccb", 0.018); pon(m(new THREE.SphereGeometry(0.085, 14, 10).translate(0, 0.02, 0.04)), "#ff5d9f", 0.014);
  },
  montdor_nariz(pon) { const c = new THREE.ConeGeometry(0.1, 0.62, 18).rotateX(Math.PI / 2 + 0.16).translate(0, 0.97, 0.88); pon(c, "#fbe9e0", 0.022); }, // larga y puntiaguda
  montdor_huesos(pon) { // las costillas blancas sobre el traje negro
    const l = []; for (const s of [-1, 1]) for (const [y, r, de, a] of [[0.44, 0.4, 0.5, 0.62], [0.33, 0.425, 0.44, 0.76], [0.22, 0.445, 0.42, 0.8], [0.11, 0.46, 0.44, 0.7]]) l.push(new THREE.TorusGeometry(r, 0.029, 8, 18, a).rotateX(Math.PI / 2).rotateY(s > 0 ? de + a - Math.PI / 2 : -(Math.PI / 2 + de)).scale(1, 1, 0.96).translate(0, y, 0)); pon(junta(l), "#fbf7ea", 0.012);
  },
  montdor_brazo(pon, s = 1) { const at = (k, r) => new THREE.SphereGeometry(r, 12, 8).translate(s * (0.36 + k * 0.72), 0.38 - k * 0.72, 0.1), q = new THREE.CapsuleGeometry(0.032, 0.13, 6, 12).rotateZ(s * 0.785).translate(s * (0.36 + 0.12 * 0.72), 0.38 - 0.12 * 0.72, 0.115); pon(junta([q, at(0.03, 0.045), at(0.21, 0.045)]), "#fbf7ea", 0.012); },
  montdor_brazo_d(pon) { CODIGO.montdor_brazo(pon, -1); },
  pastelito_gorro(pon) { // un pastelito de sombrero: el capacillo, tres vueltas de betún de su color y su cereza
    const at = (g) => g.scale(0.86, 0.84, 0.86).rotateX(-0.14).rotateZ(-0.1).translate(0.03, 1.45, -0.03), N = 72, pos = [], idx = []; for (let i = 0; i < 2; i++) for (let j = 0; j < N; j++) { const a = (j / N) * 6.28319, r = (i ? 0.6 : 0.47) + Math.cos(a * 18) * 0.028; pos.push(Math.sin(a) * r, i ? 0.32 : -0.03, Math.cos(a) * r * 0.94); } for (let j = 0; j < N; j++) { const w = (j + 1) % N; idx.push(j, w, j + N, w, w + N, j + N); } const c = new THREE.BufferGeometry(); c.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); c.setIndex(idx); c.computeVertexNormals(); pon(at(c), "#fff3da", 0.028);
    const b = []; [[0.45, 0.2, 0.38], [0.31, 0.17, 0.6], [0.16, 0.13, 0.78]].forEach(([R, r, y], n) => { for (let j = 0, k = [9, 7, 5][n]; j < k; j++) { const a = ((j + n * 0.5) / k) * 6.28319; b.push(new THREE.SphereGeometry(r, 18, 12).scale(1, 0.86, 1).translate(Math.sin(a) * R, y, Math.cos(a) * R * 0.94)); } }); b.push(new THREE.SphereGeometry(0.42, 20, 12).scale(1, 0.7, 1).translate(0, 0.42, 0)); pon(at(junta(b)), "jugador", 0.026);
    pon(at(new THREE.SphereGeometry(0.12, 18, 14).translate(0, 0.97, 0)), "#ff3b4f", 0.02); pon(at(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 1.06, 0), V(0.05, 1.17, 0), V(0.13, 1.25, 0.02)]), 8, 0.017, 6)), "#5c8a3a", 0.01); const g = []; for (let i = 0; i < 13; i++) { const a = i * 2.4, q = i / 13, R = 0.62 - q * 0.42, y = 0.4 + q * 0.42; g.push(new THREE.CapsuleGeometry(0.02, 0.06, 4, 8).rotateZ(i).rotateY(a).translate(Math.sin(a) * R, y, Math.cos(a) * R * 0.94)); } pon(at(junta(g)), "#fff6c8", 0);
  },
  pastelito_mono(pon) { pon(junta([mechon([0, 0.5, 0.34], [0.12, 0.6, 0.38], [0.25, 0.53, 0.33], 0.1, 0.6), mechon([0, 0.5, 0.34], [-0.12, 0.6, 0.38], [-0.25, 0.53, 0.33], 0.1, 0.6)]), "jugador", 0.018); pon(new THREE.SphereGeometry(0.062, 14, 10).translate(0, 0.51, 0.38), "#ffcf4a", 0.012); },
  // ---------- Charlotte Pudding: pelo chocolate con dos coletas, el vestido de la chocolatería y su tercer ojo (se abre con escala, ver memorama.js) ----------
  pelo_pudding(pon) {
    const l = [casco(1.06), liso(1.045, 0.07, 0.03)]; for (const s of [-1, 1]) for (const [az, m, to, r] of [[4, 20, 30, 0.13], [10, 34, 46, 0.14], [18, 48, 60, 0.13]]) l.push(mechon(enCabeza(s * az, 70, 0.99), enCabeza(s * m, 50, 1.15), enCabeza(s * to, 16, 1.09), r, 0.6));
    for (const s of [-1, 1]) { l.push(mechon(enCabeza(s * 62, 30, 0.99), enCabeza(s * 74, 2, 1.13), enCabeza(s * 66, -26, 1.1), 0.1)); for (const [dx, dz, y, r] of [[0.14, 0, -0.02, 0.2], [0.26, 0.1, 0.1, 0.16], [0.04, -0.12, 0.04, 0.17]]) l.push(mechon([s * 0.68, 1.02, -0.2], [s * (0.98 + dx), 0.84, -0.16 + dz], [s * (0.8 + dx), 0.24 + y, -0.02 + dz], r, 0.75)); }
    pon(junta(l), "#7b4526", 0.028); pon(junta([-1, 1].flatMap((s) => [new THREE.TorusGeometry(0.12, 0.05, 10, 20).rotateY(Math.PI / 2).rotateZ(s * -0.5).translate(s * 0.74, 0.99, -0.2), new THREE.SphereGeometry(0.075, 12, 10).translate(s * 0.77, 1.1, -0.08)])), "#ff8fa8", 0.018);
  },
  pudding_ojo(pon) { // en medio de la frente, entre los dos lados del fleco
    const at = (g, z) => g.rotateX(-0.42).translate(0, 1.4, z); pon(at(new THREE.SphereGeometry(1, 24, 16).scale(0.15, 0.105, 0.045), 0.575), "#ffffff", 0.018); pon(at(new THREE.SphereGeometry(1, 20, 14).scale(0.077, 0.085, 0.03), 0.61), "#c2571d", 0); pon(at(new THREE.SphereGeometry(1, 16, 12).scale(0.036, 0.046, 0.02), 0.632), "#1c0f16", 0); pon(at(new THREE.SphereGeometry(0.019, 10, 8).translate(0.03, 0.032, 0), 0.648), "#ffffff", 0);
  },
  pudding_vestido(pon) { CODIGO.conis_vestido((g, c, l) => pon(g, c === "#ff7f7a" ? "#ffb0bf" : c === "#ffd3dc" ? "#fff6e6" : "#7b4526", l)); },
  pudding_falda(pon) {
    CODIGO.conis_falda((g, c, l) => pon(g, c === "#ff7f7a" ? "#8a4d30" : "#fff6e6", l)); const S = new THREE.Shape(); S.moveTo(-0.2, 0.17); S.lineTo(0.2, 0.17); S.quadraticCurveTo(0.33, -0.1, 0.2, -0.17); S.quadraticCurveTo(0, -0.24, -0.2, -0.17); S.quadraticCurveTo(-0.33, -0.1, -0.2, 0.17); // el mandil
    const g = parte(new THREE.ShapeGeometry(S, 10).toNonIndexed(), 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = 0.47 + ((0.17 - y) / 0.42) * 0.215; p.setXYZ(i, x, y, Math.sqrt(Math.max(0.01, r * r - x * x)) * 0.88); } g.computeVertexNormals(); pon(g, "#fff6e6", 0.014);
    const H = new THREE.Shape(); H.moveTo(0, -0.07); H.bezierCurveTo(-0.13, 0.02, -0.07, 0.1, 0, 0.045); H.bezierCurveTo(0.07, 0.1, 0.13, 0.02, 0, -0.07); pon(new THREE.ExtrudeGeometry(H, { depth: 0.02, bevelEnabled: false }).rotateX(-0.45).translate(0, -0.03, 0.525), "#ff6f8d", 0.008);
  },
  bombon_gorro(pon) { // un bombón de sombrero: capacillo y chorritos de su color, y un corazón arriba
    const at = (g) => g.scale(0.88, 0.86, 0.88).rotateX(-0.14).rotateZ(-0.09).translate(0.03, 1.42, -0.03), N = 72, pos = [], idx = []; for (let i = 0; i < 2; i++) for (let j = 0; j < N; j++) { const a = (j / N) * 6.28319, r = (i ? 0.68 : 0.5) + Math.cos(a * 18) * 0.03; pos.push(Math.sin(a) * r, i ? 0.24 : -0.05, Math.cos(a) * r * 0.94); } for (let j = 0; j < N; j++) { const w = (j + 1) % N; idx.push(j, w, j + N, w, w + N, j + N); } const c = new THREE.BufferGeometry(); c.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); c.setIndex(idx); c.computeVertexNormals(); pon(at(c), "jugador", 0.028);
    const R = 0.57, H = 0.56, sobre = (x, z, k = 1.02) => { const q = Math.min(0.98, Math.hypot(x, z)); return V(x * R * k, 0.1 + Math.sqrt(1 - q * q) * H * k, z * R * k * 0.94); }; pon(at(new THREE.SphereGeometry(1, 32, 16, 0, 6.28319, 0, 1.6).scale(R, H, R * 0.94).translate(0, 0.1, 0)), "#6a3820", 0.028);
    const zig = []; for (let i = 0; i <= 10; i++) zig.push(sobre(-0.82 + i * 0.164, (i % 2 ? 0.62 : -0.3) * Math.sqrt(1 - (-0.82 + i * 0.164) ** 2) + 0.12)); const fino = []; for (let i = 0; i < 10; i++) for (let k = 0; k < 6; k++) { const a = zig[i], b = zig[i + 1], x = (a.x + (b.x - a.x) * (k / 6)) / (R * 1.02), z = (a.z + (b.z - a.z) * (k / 6)) / (R * 1.02 * 0.94); fino.push(sobre(x, z)); } pon(at(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fino), 110, 0.034, 7)), "jugador", 0.01);
    const S = new THREE.Shape(); S.moveTo(0, -0.17); S.bezierCurveTo(-0.3, 0.05, -0.17, 0.25, 0, 0.11); S.bezierCurveTo(0.17, 0.25, 0.3, 0.05, 0, -0.17); pon(at(new THREE.ExtrudeGeometry(S, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 2 }).translate(0, 0.84, -0.035)), "jugador", 0.022);
  },
  // ---------- Big Mom: la melena rosa que explota hacia los lados, Napoleón de sombrero (con su paliacate), el vestidote de bolas y la capa ----------
  bigmom_pelo(pon) { // todo el volumen va a los lados y hacia abajo, en picos; la cara queda libre
    const a = [liso(1.08, 0.12, 0.03, 0.2)], b = [], c = [];
    for (const s of [-1, 1]) {
      // [de dónde sale: ángulo, alto] · [por dónde pasa] · [punta] · grueso
      for (const [az, el, m, t, r, l] of [
        [70, 34, [0.98, 1.5, 0.3], [1.34, 1.3, 0.34], 0.2, a], [76, 20, [1.1, 1.36, 0.26], [1.62, 1.12, 0.3], 0.24, b], [80, 6, [1.14, 1.2, 0.24], [1.74, 0.86, 0.3], 0.26, a], [80, -8, [1.12, 1.0, 0.3], [1.62, 0.56, 0.36], 0.26, b],
        [78, -22, [1.0, 0.82, 0.34], [1.34, 0.3, 0.42], 0.24, a], [74, -34, [0.84, 0.68, 0.36], [1.02, 0.18, 0.44], 0.2, b],
        [98, 30, [1.16, 1.5, -0.04], [1.66, 1.4, -0.06], 0.25, b], [104, 12, [1.26, 1.24, -0.1], [1.88, 1.0, -0.12], 0.28, a], [106, -6, [1.24, 0.98, -0.08], [1.8, 0.62, -0.06], 0.28, b], [106, -24, [1.1, 0.74, -0.04], [1.5, 0.24, 0.02], 0.27, a],
        [130, 20, [1.02, 1.34, -0.5], [1.5, 1.14, -0.6], 0.3, a], [136, -4, [1.02, 0.96, -0.56], [1.48, 0.6, -0.66], 0.3, b], [140, -26, [0.86, 0.7, -0.58], [1.14, 0.16, -0.66], 0.28, a], [166, 6, [0.4, 1.0, -0.94], [0.56, 0.4, -1.06], 0.3, b],
      ]) l.push(mechon(enCabeza(s * az, el, 0.9), [s * m[0], m[1], m[2]], [s * t[0], t[1], t[2]], r, 0.72, 0.62));
      for (const [p, q, t] of [[[0.76, 1.2, 0.42], [1.06, 1.16, 0.5], [1.34, 0.98, 0.48]], [[0.76, 1.0, 0.48], [1.02, 0.88, 0.55], [1.24, 0.62, 0.54]], [[0.9, 1.34, 0.28], [1.2, 1.36, 0.28], [1.46, 1.22, 0.26]]]) c.push(mechon([s * p[0], p[1], p[2]], [s * q[0], q[1], q[2]], [s * t[0], t[1], t[2]], 0.085, 0.5, 0.7));
    }
    pon(junta(a), "#fb8db0", 0.034); pon(junta(b), "#f4739d", 0.03); pon(junta(c), "#ffb6cb", 0.012);
  },
  bigmom_sombrero(pon) { // Napoleón: bicornio frambuesa con ribete dorado, la calavera con cuernos y, atrás, su plumaje de nube; debajo, el paliacate
    const R = "#c2315f", OSC = "#8e2249", ORO = "#f2c230", inc = -0.13, at = (g) => giraX(g.translate(0, -1.4, 0).scale(0.9, 0.88, 0.94).translate(0, 1.41, 0), inc);
    // Silueta del ala de enfrente (media, de la orilla de abajo a la punta y de regreso por arriba).
    const S = new THREE.Shape(); S.moveTo(0, 1.4); S.bezierCurveTo(0.55, 1.4, 0.98, 1.5, 1.28, 1.72); S.bezierCurveTo(1.34, 1.84, 1.3, 1.98, 1.2, 2.04); S.bezierCurveTo(1.04, 1.9, 0.9, 1.78, 0.78, 1.82); S.bezierCurveTo(0.64, 1.88, 0.72, 2.06, 0.66, 2.26); S.bezierCurveTo(0.58, 2.54, 0.3, 2.66, 0, 2.66);
    const med = S.getPoints(16), todo = [...med, ...med.slice(1, -1).reverse().map((p) => new THREE.Vector2(-p.x, p.y))], F = new THREE.Shape(todo), dobla = (x, y) => 0.68 - x * x * 0.42 + (y - 1.4) * 0.05;
    const hoja = (esc, z) => { const g = new THREE.ExtrudeGeometry(F, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3, curveSegments: 1, steps: 1 }), fino = parte(g.toNonIndexed(), 3), p = fino.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * esc, y = 1.4 + (p.getY(i) - 1.4) * esc; p.setXYZ(i, x, y, z * (dobla(x, y) + p.getZ(i) * z - 0.05)); } fino.computeVertexNormals(); return fino; };
    pon(at(hoja(1, 1)), R, 0.034); pon(at(hoja(0.97, -1)), OSC, 0.03); pon(at(new THREE.SphereGeometry(1, 34, 20, 0, 6.2832, 0, 1.7).scale(0.7, 0.9, 0.56).translate(0, 1.5, 0)), OSC, 0.02);
    const orilla = med.slice(18).concat(med.slice(18, -1).reverse().map((p) => new THREE.Vector2(-p.x, p.y))).map((p) => V(p.x, p.y, dobla(p.x, p.y) + 0.02)); pon(at(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(orilla), 130, 0.062, 10)), ORO, 0.018);
    for (const s of [-1, 1]) pon(at(new THREE.SphereGeometry(0.075, 14, 10).scale(1, 1, 0.6).translate(s * 0.9, 1.68, dobla(0.9, 1.68) + 0.06)), "#ef8a3a", 0.014);
    // La calavera: cabeza, mandíbula, cuernos, ojos amarillos, y los dos sables con su rizo celeste.
    const f = (g, x, y, dz = 0.05) => at(g.translate(x, y, dobla(x, y) + dz)), H = "#fffaf0";
    pon(junta([f(new THREE.SphereGeometry(1, 26, 18).scale(0.27, 0.24, 0.09), 0, 2.2), f(new THREE.SphereGeometry(1, 20, 12).scale(0.19, 0.12, 0.085), 0, 2.02), f(new THREE.SphereGeometry(1, 18, 10).scale(0.14, 0.065, 0.07), 0, 1.84), ...[-1, 1].map((s) => at(mechon([s * 0.2, 2.24, dobla(0.2, 2.2) + 0.05], [s * 0.46, 2.26, dobla(0.4, 2.3) + 0.05], [s * 0.4, 2.5, dobla(0.4, 2.5) + 0.06], 0.085, 0.5, 0.6)))]), H, 0.018);
    pon(junta([-1, 1].map((s) => f(new THREE.SphereGeometry(1, 18, 12).scale(0.082, 0.085, 0.05), s * 0.115, 2.19, 0.12))), "#ffcf2e", 0.014); pon(junta([...[-1, 1].map((s) => f(new THREE.SphereGeometry(0.026, 10, 8), s * 0.105, 2.19, 0.17)), f(new THREE.SphereGeometry(1, 8, 6).scale(0.026, 0.036, 0.02), 0, 2.08, 0.14), ...[-0.1, -0.035, 0.035, 0.1].map((x) => f(new THREE.BoxGeometry(0.011, 0.09, 0.02), x, 1.97, 0.125)), ...[-0.05, 0.05].map((x) => f(new THREE.BoxGeometry(0.011, 0.07, 0.02), x, 1.845, 0.115))]), "#1a1216", 0);
    pon(junta([-1, 1].map((s) => at(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.24, 1.72], [0.42, 1.7], [0.55, 1.8], [0.55, 1.96], [0.45, 2.0], [0.4, 1.92]].map(([x, y]) => V(s * x, y, dobla(x, y) + 0.06))), 26, 0.045, 8)))), "#8fdcf2", 0.014);
    pon(junta([-1, 1].map((s) => f(new THREE.CapsuleGeometry(0.034, 0.15, 6, 10).rotateZ(s * 0.85), s * 0.34, 1.9, 0.11))), "#e8903a", 0.014);
    // El paliacate añil de puntos dorados y el plumaje de nube.
    pon(new THREE.SphereGeometry(1, 40, 22, 0, 6.2832, 0, 1.06).scale(0.69 * 1.1, 0.54 * 1.1, 0.6 * 1.12).translate(0, HEAD[1], 0), "#3b3f93", 0.03); pon(junta([-52, -36, -20, -4, 12, 28, 44].map((az, i) => { const [x, y, z] = enCabeza(az, 33 + (i % 2) * 4, 1.11); return new THREE.SphereGeometry(0.03, 10, 8).translate(x, y, z); })), "#ffd45a", 0);
    const nube = []; for (const [x, y, z, r] of [[-0.3, 2.3, -0.5, 0.3], [0.1, 2.5, -0.5, 0.33], [0.5, 2.42, -0.5, 0.34], [0.86, 2.2, -0.5, 0.33], [1.1, 1.9, -0.52, 0.3], [0.6, 1.98, -0.7, 0.38], [0.1, 2.1, -0.72, 0.38], [0.84, 2.5, -0.58, 0.25], [1.24, 2.12, -0.58, 0.22], [0.34, 2.72, -0.56, 0.24]]) nube.push(new THREE.SphereGeometry(r, 18, 14).translate(x, y, z)); pon(junta(nube), "#fdf8ff", 0.034);
  },
  bigmom_vestido(pon) { // enorme: campana rosa con bolas frambuesa, dos bolsas de busto, encaje dorado y holán blanco
    const perfil = (y) => { const k = (0.46 - y) / 0.9; return 0.5 + 0.5 * Math.sin(Math.min(1, k) * 1.5) ; }, HZ = 0.84, en = (a, y, d = 0) => { const r = perfil(y) + d; return [Math.sin(a) * r, y, Math.cos(a) * r * HZ + 0.04]; };
    const N = 64, M = 16, pos = [], idx = []; for (let i = 0; i <= M; i++) for (let j = 0; j < N; j++) pos.push(...en((j / N) * 6.28319, 0.46 - (i / M) * 0.9)); for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * N + j, w = i * N + ((j + 1) % N); idx.push(q, q + N, w, w, q + N, w + N); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "#ffa3b4", 0.036); pon(new THREE.SphereGeometry(1, 30, 10, 0, 6.2832, 0, 1.5708).scale(0.5, 0.1, 0.42).translate(0, 0.45, 0.04), "#ffffff", 0);
    const busto = [-1, 1].map((s) => new THREE.SphereGeometry(1, 30, 22).scale(0.33, 0.27, 0.3).translate(s * 0.27, 0.26, 0.32)); pon(junta(busto), "#ffa3b4", 0.03);
    // Una bola pegada a la tela: un disco que sigue la curva.
    const disco = (f, r, n = 22) => { const p = [...f(0, 0)], ix = []; for (const q of [0.5, 1]) for (let i = 0; i < n; i++) { const a = (i / n) * 6.28319; p.push(...f(Math.cos(a) * r * q, Math.sin(a) * r * q)); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; ix.push(0, 1 + i, 1 + j, 1 + i, 1 + n + i, 1 + n + j, 1 + i, 1 + n + j, 1 + j); } const d = new THREE.BufferGeometry(); d.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); d.setIndex(ix); d.computeVertexNormals(); return d; };
    const b = [], tela = (a, y, r) => b.push(disco((u, v) => en(a + u / perfil(y), y + v, 0.012), r)); for (let i = 0; i < 12; i++) { tela((i / 12) * 6.28319, -0.3, 0.125); tela(((i + 0.5) / 12) * 6.28319, -0.1, 0.085); } for (let i = 0; i < 18; i++) tela((i / 18) * 6.28319 + 0.1, 0.03 + (i % 2) * 0.05, 0.034);
    for (const s of [-1, 1]) for (const [a, e, r] of [[-0.75, 0.25, 0.27], [0.02, 0.5, 0.3], [0.72, 0.2, 0.27], [-0.3, -0.25, 0.28], [0.4, -0.4, 0.25], [1.15, -0.35, 0.2], [-1.2, -0.25, 0.2]]) b.push(disco((u, v) => { const A = s * a + u, E = e + v; return [s * 0.27 + Math.sin(A) * Math.cos(E) * 0.341, 0.26 + Math.sin(E) * 0.281, 0.32 + Math.cos(A) * Math.cos(E) * 0.311]; }, r)); pon(junta(b), "#d6284f", 0);
    const o = [], h = []; for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const A = s * (-0.95 + i * 0.3), E = 0.95 - 0.12 * Math.abs(i - 4); o.push(new THREE.SphereGeometry(0.058, 12, 8).scale(1, 1, 0.55).translate(s * 0.27 + Math.sin(A) * Math.cos(E) * 0.34, 0.26 + Math.sin(E) * 0.29, 0.32 + Math.cos(A) * Math.cos(E) * 0.31)); } for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.28319, [x, y, z] = en(a, 0.44, 0.0); if (z < 0.2) o.push(new THREE.SphereGeometry(0.058, 10, 8).translate(x, y + 0.01, z)); } pon(junta(o), "#eda63a", 0.014);
    for (let i = 0; i < 34; i++) { const [x, , z] = en((i / 34) * 6.28319, -0.43, -0.01); h.push(new THREE.SphereGeometry(0.1, 12, 8).scale(1, 0.72, 1).translate(x, -0.43, z)); } pon(junta(h), "#ffffff", 0.018);
  },
  bigmom_capa(pon) { // blanca, enorme, con el forro amarillo que se asoma en los hombros
    const hoja = (d, arriba, abajo, N = 30, M = 12) => { const pos = [], idx = []; for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) { const k = i / M, a = Math.PI + (j / N - 0.5) * (3.5 - k * 0.5), r = (0.56 + k * 0.86 + Math.cos(j * 1.4) * 0.05 * k) + d, y = arriba - k * (arriba - abajo) + Math.cos(j * 1.4) * 0.04 * k; pos.push(Math.sin(a) * r, y, Math.cos(a) * r * 0.72 - 0.04); } for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * (N + 1) + j; idx.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    pon(hoja(0, 0.58, -0.46), "#f4f1fb", 0.034); pon(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 15 }, (_, j) => { const a = Math.PI + (j / 14 - 0.5) * 3.7; return V(Math.sin(a) * 0.55, 0.57, Math.cos(a) * 0.41 - 0.02); })), 50, 0.075, 10), "#ffd63a", 0.022);
  },
  bigmom_brazo(pon, s = 1) { const at = (g, k, z = 0) => g.rotateZ(s * 0.785).translate(s * (0.36 + k * 0.72), 0.38 - k * 0.72, z); pon(at(new THREE.SphereGeometry(1, 26, 18).scale(0.2, 0.29, 0.2), 0.1), "#ffffff", 0.03); // brazos gordos; en el izquierdo, el corazón tatuado
    if (s > 0) { const c = new THREE.Shape(); c.moveTo(0, -0.1); c.bezierCurveTo(0.17, 0.02, 0.1, 0.13, 0, 0.055); c.bezierCurveTo(-0.1, 0.13, -0.17, 0.02, 0, -0.1); pon(new THREE.ExtrudeGeometry(c, { depth: 0.01, bevelEnabled: false }).scale(0.8, 0.8, 1).translate(0.47, 0.27, 0.205), "#e0264a", 0); } },
  bigmom_brazo_d(pon) { CODIGO.bigmom_brazo(pon, -1); },
  bigmom_mano(pon, s = 1) { const at = (g, k, z = 0) => g.rotateZ(s * 0.785).translate(s * (0.36 + k * 0.72), 0.38 - k * 0.72, z); pon(at(new THREE.SphereGeometry(1, 24, 16).scale(0.155, 0.24, 0.155), 0.38), "#ffffff", 0.028); pon(junta([-0.085, -0.028, 0.028, 0.085].map((d) => new THREE.SphereGeometry(0.034, 12, 8).translate(s * (0.36 + 0.56 * 0.72 + d * 0.8), 0.38 - 0.56 * 0.72 + d * 0.8, 0.115 - Math.abs(d) * 0.3))), "#ffc53a", 0.01); },
  bigmom_mano_d(pon) { CODIGO.bigmom_mano(pon, -1); },
  // ---------- Los cocineros del Baratie: gorro alto, pañuelo y mandil del color de su equipo ----------
  cocinero_gorro(pon) {
    const t = -0.12, copa = new THREE.SphereGeometry(1, 60, 26), p = copa.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), k = 1 + Math.cos(a * 9) * 0.05 * Math.max(0, 1 - Math.abs(y)) ** 0.4; p.setXYZ(i, x * 0.74 * k + Math.max(0, y) * 0.05, 2.02 + y * (y > 0 ? 0.3 : 0.4), z * 0.7 * k); } copa.computeVertexNormals();
    pon(giraX(copa, t), "#ffffff", 0.034); pon(giraX(new THREE.CylinderGeometry(0.6, 0.565, 0.46, 44, 1, true).scale(1, 1, 0.92).translate(0, 1.6, 0), t), "#ffffff", 0.03); pon(giraX(new THREE.CylinderGeometry(0.6, 0.588, 0.17, 44, 1, true).scale(1, 1, 0.92).translate(0, 1.49, 0), t), "jugador", 0.02);
    const pl = []; for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28319; pl.push(new THREE.CylinderGeometry(0.009, 0.009, 0.22, 5).translate(Math.sin(a) * 0.602, 1.7, Math.cos(a) * 0.554)); } pon(giraX(junta(pl), t), "#c9d3e2", 0);
  },
  pelo_luffy(pon) { // negro, corto y alborotado, con el fleco en picos
    const list = [casco(1.055)]; for (const [az, m, to, el, r] of [[-50, -62, -72, 14, 0.15], [-30, -44, -50, 22, 0.15], [-12, -20, -27, 27, 0.14], [8, 6, 0, 29, 0.13], [22, 26, 27, 25, 0.14], [38, 50, 54, 18, 0.15], [58, 70, 78, 8, 0.15]]) list.push(mechon(enCabeza(az, 64, 0.99), enCabeza(m, 48, 1.15), enCabeza(to, el, 1.1), r));
    for (const [az, el, k] of [[88, -14, 1.27], [112, -30, 1.3], [136, -18, 1.33], [160, -36, 1.3], [184, -20, 1.34], [-154, -36, 1.3], [-130, -18, 1.33], [-106, -30, 1.3], [-86, -14, 1.27]]) list.push(mechon(enCabeza(az, 26, 0.97), enCabeza(az, 2, 1.24), enCabeza(az * 1.03, el, k), 0.19, 0.6));
    for (const [az, el, k] of [[60, 34, 1.36], [120, 40, 1.38], [180, 48, 1.36], [-120, 40, 1.38], [-60, 36, 1.35], [20, 72, 1.34], [-150, 70, 1.36]]) list.push(mechon(enCabeza(az, 72, 0.96), enCabeza(az, 62, 1.24), enCabeza(az, el, k), 0.17, 0.7)); pon(junta(list), "#2b2733", 0.028);
  },
  comelon_sombrero(pon) { // el sombrero de paja colgado en la espalda: así se come a gusto
    const gira = (g) => g.rotateX(-1.36).translate(0, 0.86, -0.82), trazo = (r, y, a, l) => new THREE.TorusGeometry(r, 0.011, 5, 8, l).rotateX(Math.PI / 2).rotateY(a).translate(0, y, 0), l = [];
    pon(gira(ala(0.4, 0.86, 0, (a) => 0.05 + Math.sin(a * 2) * 0.03)), "#ffd83a", 0.034); pon(gira(new THREE.SphereGeometry(0.5, 36, 18, 0, 6.2832, 0, Math.PI / 2).scale(1, 0.82, 1)), "#ffd83a", 0.03); pon(gira(new THREE.CylinderGeometry(0.485, 0.512, 0.14, 40, 1, true).translate(0, 0.075, 0)), "jugador", 0.018);
    for (const [r, n, y] of [[0.6, 9, 0.035], [0.74, 12, 0.055]]) for (let i = 0; i < n; i++) l.push(trazo(r, y, (i / n) * 6.2832 + r, 0.22)); for (const [r, y, n] of [[0.45, 0.2, 9], [0.36, 0.3, 7], [0.2, 0.385, 4]]) for (let i = 0; i < n; i++) l.push(trazo(r, y, (i / n) * 6.2832 + y * 9, 0.3)); pon(gira(junta(l)), "#ee9d24", 0);
    pon(junta([-1, 1].map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.4, 0.84, -0.66), V(s * 0.36, 0.64, -0.3), V(s * 0.24, 0.56, 0.12)]), 14, 0.02, 6))), "#d8452f", 0.008);
  },
  comelon_babero(pon) { // la servilleta de quien va en serio a comer: amarrada atrás, en su color y con la orilla blanca
    const c = (r, a, t0, t1) => new THREE.SphereGeometry(1, 26, 14, Math.PI / 2 - a, a * 2, t0, t1 - t0).scale(0.45 * r, 0.42 * r, 0.44 * r).translate(0, 0.17, 0.0);
    pon(c(1, 0.92, 0.42, 1.62), "#fffaf0", 0.016); pon(c(1.035, 0.78, 0.42, 1.46), "jugador", 0);
    pon(new THREE.TorusGeometry(0.262, 0.05, 10, 34).rotateX(Math.PI / 2).scale(1, 1, 0.95).translate(0, 0.545, 0.02), "jugador", 0.016);
    pon(junta([new THREE.SphereGeometry(0.075, 12, 9).translate(0, 0.54, -0.27), mechon([0.02, 0.54, -0.28], [0.24, 0.66, -0.4], [0.38, 0.5, -0.46], 0.11, 0.35), mechon([-0.02, 0.54, -0.28], [-0.24, 0.66, -0.4], [-0.38, 0.5, -0.46], 0.11, 0.35)]), "jugador", 0.018);
  },
  cocinero_filipina(pon) { // el pañuelo amarrado y los dos renglones de botones
    pon(junta([new THREE.TorusGeometry(0.265, 0.075, 10, 34).rotateX(Math.PI / 2).scale(1, 0.95, 0.95).translate(0, 0.545, 0.03), new THREE.SphereGeometry(0.085, 14, 10).scale(1.05, 0.9, 0.8).translate(0, 0.5, 0.34), mechon([-0.02, 0.5, 0.36], [-0.1, 0.42, 0.44], [-0.13, 0.26, 0.41], 0.085, 0.4), mechon([0.02, 0.5, 0.36], [0.1, 0.42, 0.44], [0.13, 0.26, 0.41], 0.085, 0.4)]), "jugador", 0.018);
    const b = []; for (const s of [-1, 1]) for (const [y, z] of [[0.41, 0.35], [0.29, 0.385], [0.17, 0.4]]) b.push(new THREE.SphereGeometry(0.03, 12, 8).scale(1, 1, 0.6).translate(s * 0.19, y, z - 0.035)); pon(junta(b), "#ffc93c", 0.01);
  },
  cocinero_puno(pon, s = 1) { const x = s * (0.36 + 0.2 * 0.72), y = 0.38 - 0.2 * 0.72; pon(new THREE.CylinderGeometry(0.128, 0.128, 0.085, 22).rotateZ(s * 0.785).translate(x, y, 0), "jugador", 0.018); },
  cocinero_puno_d(pon) { CODIGO.cocinero_puno(pon, -1); },
  cocinero_mandil(pon) { // de la cintura para abajo, abierto atrás, con su bolsa y su moño
    const N = 40, M = 5, pos = [], idx = []; for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) { const k = i / M, a = (j / N - 0.5) * 3.7, r = 0.452 + k * 0.1 + Math.cos(a * 7) * 0.01 * k; pos.push(Math.sin(a) * r, 0.13 - k * 0.42, Math.cos(a) * r * 0.9); }
    for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * (N + 1) + j; idx.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "jugador", 0.024);
    pon(new THREE.CylinderGeometry(0.5, 0.532, 0.16, 16, 1, true, -0.42, 0.84).scale(1, 1, 0.93).translate(0, -0.05, 0.014), "#ffffff", 0.012); pon(junta([new THREE.TorusGeometry(0.455, 0.038, 8, 48).rotateX(Math.PI / 2).scale(1, 1, 0.9).translate(0, 0.135, 0), mechon([0.02, 0.13, -0.42], [0.22, 0.26, -0.5], [0.24, 0.04, -0.5], 0.075, 0.4), mechon([-0.02, 0.13, -0.42], [-0.22, 0.26, -0.5], [-0.24, 0.04, -0.5], 0.075, 0.4), new THREE.SphereGeometry(0.055, 10, 8).translate(0, 0.13, -0.44)]), "#ffffff", 0.014);
  },
  // ---------- Guerra de nieve en Drum ----------
  pelo_wapol(pon) { // morado, en picos que se le salen de la capucha por los lados y arriba de las cejas
    const l = []; for (const s of [-1, 1]) for (const [az, el, to, up, k, r] of [[70, 20, 84, 34, 1.42, 0.16], [76, 4, 92, 8, 1.52, 0.17], [74, -12, 90, -18, 1.46, 0.16], [66, -26, 80, -40, 1.32, 0.14]]) l.push(mechon(enCabeza(s * az, el, 0.94), enCabeza(s * (az + 6), (el + up) / 2, 1.2), enCabeza(s * to, up, k), r, 0.62, 0.85));
    for (const [az, to] of [[-30, -46], [-12, -20], [12, 20], [30, 46]]) l.push(mechon(enCabeza(az, 52, 0.99), enCabeza((az + to) / 2, 40, 1.1), enCabeza(to, 27, 1.1), 0.11)); pon(junta(l), "#6b46c8", 0.028);
  },
  wapol_capucha(pon) { // la piel de un White Walkie: la cabezota del animal le queda de gorro
    const k = 1.13, cap = new THREE.SphereGeometry(1, 44, 24, 0, 6.2832, 0, 1.3).scale(0.69 * k, 0.6 * k, 0.6 * k).translate(0, 1.1, -0.05), t = -0.2; pon(giraX(junta([cap, new THREE.SphereGeometry(1, 30, 20).scale(0.43, 0.25, 0.36).translate(0, 1.7, 0.33), ...[-1, 1].flatMap((s) => [new THREE.SphereGeometry(0.135, 16, 12).scale(1, 1.1, 0.7).translate(s * 0.5, 1.79, -0.1), new THREE.SphereGeometry(0.13, 16, 12).translate(s * 0.25, 1.92, 0.2)])]), t), "#f6f8ff", 0.034);
    pon(giraX(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.075, 12, 10).scale(1, 1.1, 0.5).translate(s * 0.5, 1.8, -0.02))), t), "#f2b8c6", 0); const n = []; for (const s of [-1, 1]) { n.push(new THREE.SphereGeometry(0.062, 14, 12).scale(1, 1.25, 0.6).translate(s * 0.255, 1.95, 0.315), new THREE.SphereGeometry(0.034, 10, 8).scale(1, 0.7, 0.6).translate(s * 0.12, 1.76, 0.675)); } pon(giraX(junta(n), t), "#241a2c", 0);
    pon(giraX(junta([-0.24, -0.08, 0.08, 0.24].map((x) => new THREE.BoxGeometry(0.11, 0.1, 0.06).translate(x, 1.505, 0.6 - Math.abs(x) * 0.3))), t), "#fff6d8", 0.012); pon(junta([...peluche(24, 0.83, 0.74, 1.12, 0.12, 1.2, 5.08), ...peluche(18, 0.62, 0.56, 0.74, 0.13, 1.35, 4.93)]), "#ffffff", 0.02);
  },
  wapol_mandibula(pon) { // la quijada de hojalata, con sus remaches y los dientes
    pon(placa(-50, 50, -47, -11, 1.075), "#a9b5c8", 0.03); pon(junta([placa(-51, 51, -14, -10, 1.1, 26, 2), placa(-51, 51, -48, -43, 1.1, 26, 2), placa(-3, 3, -45, -12, 1.1, 2, 6)]), "#8593ab", 0.012); pon(placa(-37, 37, -32, -20, 1.105, 20, 4), "#ffffff", 0.014);
    const l = [new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-37, -18, 0, 18, 37].map((a) => V(...enCabeza(a, -26, 1.115)))), 20, 0.011, 5)]; for (const a of [-26, -13, 0, 13, 26]) l.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-31, -26, -21].map((e) => V(...enCabeza(a, e, 1.115)))), 6, 0.011, 5)); pon(junta(l), "#241a2c", 0);
    pon(junta([-45, -30, -15, 15, 30, 45].flatMap((a) => [new THREE.SphereGeometry(0.026, 10, 8).translate(...enCabeza(a, -12, 1.12)), new THREE.SphereGeometry(0.026, 10, 8).translate(...enCabeza(a, -45, 1.12))])), "#e6ecf7", 0);
  },
  wapol_armadura(pon) { // la panza de hojalata con sus remaches y las agujetas al frente
    const g = new THREE.SphereGeometry(1, 40, 28, 0, 6.2832, 0.5, 2.1).scale(0.52, 0.42, 0.45).translate(0, 0.2, 0.05); pon(g, "#9fb0c9", 0.03); pon(junta([[0.36, 0.455, 0.385], [0.1, 0.51, 0.44]].map(([y, x, z]) => new THREE.TorusGeometry(1, 0.045, 6, 48).rotateX(Math.PI / 2).scale(x, 0.6, z).translate(0, y, 0.05))), "#7889a6", 0.012);
    const r = []; for (const [y, x, z] of [[0.36, 0.475, 0.405], [0.1, 0.53, 0.46]]) for (let i = -3; i <= 3; i++) if (i) { const a = i * 0.36; r.push(new THREE.SphereGeometry(0.026, 10, 8).translate(Math.sin(a) * x, y, 0.05 + Math.cos(a) * z)); } pon(junta(r), "#eef3fb", 0);
    const x = []; for (const y of [0.18, 0.3]) for (const s of [-1, 1]) x.push(new THREE.CapsuleGeometry(0.014, 0.15, 4, 8).rotateZ(s * 0.85).translate(0, y, 0.515 - Math.abs(y - 0.2) * 0.2)); pon(junta(x), "#4a3a3a", 0);
  },
  wapol_zigzag(pon) { // el cinturón y los picos morados y blancos de su short
    const z = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; z.push(new THREE.ConeGeometry(0.1, 0.17, 4).scale(1, 1, 0.35).rotateX(Math.PI).rotateY(a).translate(Math.sin(a) * 0.49, -0.13, Math.cos(a) * 0.43 + 0.03).toNonIndexed()); } pon(junta(z), "#7a4fd0", 0.014); pon(new THREE.TorusGeometry(1, 0.06, 8, 48).rotateX(Math.PI / 2).scale(0.485, 0.9, 0.43).translate(0, -0.05, 0.03), "#7a4a2c", 0.018); pon(new THREE.BoxGeometry(0.17, 0.14, 0.06).translate(0, -0.05, 0.47), "#ffcf3f", 0.016);
  },
  wapol_mono(pon) { // su moño de rey, del color de quien juega, con las patas de la piel colgando
    pon(junta([mechon([0.02, 0.5, 0.42], [0.3, 0.7, 0.5], [0.42, 0.42, 0.42], 0.15, 0.5), mechon([-0.02, 0.5, 0.42], [-0.3, 0.7, 0.5], [-0.42, 0.42, 0.42], 0.15, 0.5), new THREE.SphereGeometry(0.095, 14, 12).translate(0, 0.51, 0.45)]), "jugador", 0.022); pon(junta([...peluche(15, 0.44, 0.4, 0.55, 0.115, 0.55, 5.73)]), "#ffffff", 0.018);
  },
  pelo_kureha(pon) { // blanco, largo y ondulado, peinado hacia atrás
    const l = [liso(1.06, 0.1, 0.055)]; for (const s of [-1, 1]) for (const [az, w, y] of [[84, 0.16, 0.46], [104, 0.18, 0.2], [126, 0.2, -0.02]]) { const a = enCabeza(s * az, 16, 0.98), q = (s * az * Math.PI) / 180, X = Math.sin(q), Z = Math.cos(q); l.push(mechon(a, [X * 0.98, 0.78, Z * 0.86 - 0.05], [X * 0.8, y, Z * 0.8 - 0.1], w, 0.6)); }
    for (const [az, to] of [[-26, -58], [26, 58], [0, 26]]) l.push(mechon(enCabeza(az, 62, 0.99), enCabeza((az + to) / 2, 48, 1.12), enCabeza(to, 32, 1.12), 0.13)); pon(junta(l), "#f1eefb", 0.028);
  },
  kureha_melena(pon) { const l = []; for (const [x, w, y] of [[-0.42, 0.2, -0.16], [-0.22, 0.23, -0.3], [0, 0.25, -0.24], [0.22, 0.23, -0.34], [0.42, 0.2, -0.14]]) { l.push(mechon([x * 0.8, 1.02, -0.42], [x * 1.4, 0.5, -0.74], [x * 1.05 + 0.06, y, -0.5], w, 0.6)); } pon(junta(l), "#f1eefb", 0.028); },
  kureha_lentes(pon) { // los lentes, subidos en la frente
    const t = -0.42, l = [], o = []; for (const s of [-1, 1]) { const at = (g) => g.rotateX(t).rotateY(s * 0.36).translate(s * 0.24, 1.47, 0.52); l.push(at(new THREE.SphereGeometry(0.17, 24, 14).scale(1.12, 0.8, 0.22))); o.push(at(new THREE.TorusGeometry(0.17, 0.026, 8, 28).scale(1.12, 0.8, 1))); } o.push(new THREE.CylinderGeometry(0.024, 0.024, 0.13, 8).rotateZ(Math.PI / 2).translate(0, 1.5, 0.575)); pon(junta(l), "#3a4f8f", 0); pon(junta(o), "#c9d4e8", 0.014);
  },
  kureha_huesos(pon) { // los huesos cruzados de su blusa
    const at = (g) => g.rotateX(-0.12).translate(0, 0.3, 0.35); pon(at(junta([-1, 1].flatMap((s) => [new THREE.CapsuleGeometry(0.026, 0.22, 6, 10).rotateZ(s * 0.8), ...[-1, 1].flatMap((k) => [-1, 1].map((q) => new THREE.SphereGeometry(0.036, 10, 8).translate(-s * k * 0.1 + q * 0.024 * s, k * 0.1 + q * 0.024, 0)))]))), "#ffffff", 0.014);
  },
  kureha_flamas(pon) { // las llamas anaranjadas de la chamarra
    const a1 = [], a2 = []; for (let i = 0; i < 15; i++) { const a = 0.62 + (i / 14) * (6.2832 - 1.24), x = Math.sin(a), z = Math.cos(a), h = i % 2 ? 0.12 : 0.24; a1.push(mechon([x * 0.56, -0.2, z * 0.5], [x * 0.55, -0.08, z * 0.49], [x * 0.47 + 0.02, h, z * 0.42], 0.1, 0.35)); a2.push(mechon([x * 0.58, -0.2, z * 0.52], [x * 0.57, -0.12, z * 0.51], [x * 0.52 + 0.015, h - 0.13, z * 0.46], 0.06, 0.35)); } pon(junta(a1), "#ff8a2c", 0.012); pon(junta(a2), "#ffd04a", 0);
  },
  drum_casco(pon) { // el gorro de los soldados: casco gris con su vuelta de peluche y orejeras
    const k = 1.1, t = -0.06; pon(giraX(new THREE.SphereGeometry(1, 40, 20, 0, 6.2832, 0, 1.24).scale(0.69 * k, 0.62 * k, 0.6 * k).translate(0, 1.13, 0), t), "#8d98ab", 0.032); pon(giraX(junta([new THREE.TorusGeometry(1, 0.05, 8, 40, 2.3).rotateZ(0.42).scale(0.67, 0.69, 1).rotateY(Math.PI / 2).translate(0, 1.13, 0), new THREE.SphereGeometry(0.1, 14, 10).translate(0, 1.84, 0)]), t), "#6b7488", 0.02);
    pon(junta([...peluche(24, 0.76, 0.67, 1.34, 0.105), ...[-1, 1].flatMap((s) => [new THREE.SphereGeometry(0.17, 14, 12).scale(0.6, 1.25, 1).translate(s * 0.75, 1.06, 0.02), new THREE.SphereGeometry(0.13, 14, 12).scale(0.6, 1.1, 1).translate(s * 0.68, 0.83, 0.06)])]), "#f3efe6", 0.02); pon(new THREE.SphereGeometry(0.1, 16, 12).scale(1, 1, 0.5).translate(0, 1.55, 0.63), "#6b46c8", 0.016);
  },
  drum_panuelo(pon) { pon(placa(-66, 66, -50, -14, 1.06), "#2f3444", 0.026); pon(junta(peluche(17, 0.42, 0.38, 0.55, 0.105, 0.35, 5.93)), "#e4dfd2", 0.018); }, // media cara tapada por el frío y el cuello de peluche
  chopper_nariz(pon) { // la naricita azul de Chopper
    pon(new THREE.SphereGeometry(0.085, 18, 14).scale(1.25, 0.85, 0.8).translate(0, 1.04, 0.63), "#3f8fe0", 0.016);
  },
  chopper_sombrero(pon) { // el gorro de Chopper, del color de quien juega: copa alta, ala, la X y los cuernos
    const t = -0.1, copa = new THREE.LatheGeometry([[0.001, 1.98], [0.3, 1.965], [0.48, 1.88], [0.57, 1.72], [0.6, 1.54], [0.61, 1.36]].map(([x, y]) => new THREE.Vector2(x, y)), 40).scale(1, 1, 0.92); pon(giraX(copa, t), "jugador", 0.032); pon(giraX(ala(0.52, 0.98, 1.36, (a) => 0.1 - 0.16 * Math.cos(a), 0.94), t), "jugador", 0.032);
    const at = (g) => giraX(g.rotateX(-0.1).translate(0, 1.66, 0.555), t); pon(at(junta([-1, 1].map((s) => new THREE.CapsuleGeometry(0.05, 0.25, 6, 12).scale(1, 1, 0.55).rotateZ(s * 0.8)))), "#ffffff", 0.014);
    const c = []; for (const s of [-1, 1]) for (const [a, b, r] of [[[0.5, 1.48, -0.05], [0.86, 1.9, -0.1], 0.088], [[0.68, 1.68, -0.08], [1.04, 1.74, -0.02], 0.07], [[0.77, 1.8, -0.09], [0.7, 2.16, -0.12], 0.068]]) { const A = V(s * a[0], a[1], a[2]), B = V(s * b[0], b[1], b[2]), d = B.clone().sub(A), l = d.length(); c.push(new THREE.CapsuleGeometry(r, l, 8, 12).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate(A.x, A.y, A.z)); } pon(giraX(junta(c), t), "#9a6238", 0.028);
  },
  nieve_bufanda(pon) { // peluche en el cuello y la bufanda blanca volando hacia atrás
    pon(junta(peluche(19, 0.4, 0.37, 0.545, 0.115)), "#ffffff", 0.02); pon(junta([mechon([0.14, 0.52, -0.32], [0.34, 0.42, -0.7], [0.22, 0.12, -0.92], 0.13, 0.35), mechon([0.02, 0.52, -0.34], [0.06, 0.32, -0.74], [-0.12, -0.06, -0.8], 0.13, 0.35)]), "#fff3da", 0.02);
  },
  nieve_guante(pon, s = 1) { pon(junta([new THREE.SphereGeometry(0.13, 16, 12).translate(s * 0.63, 0.06, 0.02), new THREE.SphereGeometry(0.06, 12, 10).translate(s * 0.57, 0.1, 0.13)]), "#fff3da", 0.02); },
  nieve_guante_d(pon) { CODIGO.nieve_guante(pon, -1); },
  // ---------- Imu y los que se cuelan en Mary Geoise ----------
  imu_pelo(pon) { // negro violeta, largo y partido en medio: enmarca la cara
    const list = [liso(1.055, 0.075, 0.045)];
    for (const s of [-1, 1]) { for (const [az, m, to, el] of [[6, 26, 46, 26], [16, 42, 58, 14], [30, 56, 68, 2]]) list.push(mechon(enCabeza(s * az, 70, 0.98), enCabeza(s * m, 50, 1.15), enCabeza(s * to, el, 1.09), 0.15)); list.push(mechon(enCabeza(s * 58, 44, 0.98), enCabeza(s * 68, 0, 1.15), [s * 0.62, 0.3, 0.32], 0.14, 0.6), mechon(enCabeza(s * 76, 38, 0.98), enCabeza(s * 84, -8, 1.18), [s * 0.72, 0.14, 0.12], 0.17, 0.6)); }
    pon(junta(list), "#243145", 0.028); pon(junta([-1, 1].flatMap((s) => [mechon(enCabeza(s * 20, 64, 1.085), enCabeza(s * 38, 54, 1.13), enCabeza(s * 54, 38, 1.11), 0.05, 0.35), mechon(enCabeza(s * 66, 28, 1.1), enCabeza(s * 72, 8, 1.16), enCabeza(s * 74, -14, 1.12), 0.04, 0.35)])), "#5c77a2", 0);
  },
  imu_melena(pon) { const l = []; for (const [x, w, y] of [[-0.5, 0.19, -0.2], [-0.27, 0.24, -0.36], [0, 0.27, -0.42], [0.27, 0.24, -0.36], [0.5, 0.19, -0.2]]) l.push(mechon([x * 0.8, 1.02, -0.4], [x * 1.4, 0.42, -0.74], [x * 1.2, y, -0.62], w, 0.6)); pon(junta(l), "#243145", 0.028); },
  imu_corona(pon) { // alta y negra, con picos y filo de oro: la silueta que se conoce de Imu
    const t = -0.1, N = 120, M = 6, K = 8, pos = [], idx = [], alto = (a) => { const f = (((a / 6.28319) * K + 0.5) % 1 + 1) % 1, pico = 1 - Math.abs(f * 2 - 1), n = Math.round((a / 6.28319) * K) % K, grande = [0.86, 0.5, 0.42, 0.36, 0.34, 0.36, 0.42, 0.5][(n + K) % K]; return 0.2 + grande * pico ** 1.25; }, R = (y) => 0.555 + y * 0.17, P = (a, y, k = 0) => [Math.sin(a) * (R(y) + k), 1.53 + y, Math.cos(a) * (R(y) + k) * 0.9];
    for (let i = 0; i <= M; i++) for (let j = 0; j < N; j++) { const a = (j / N) * 6.28319; pos.push(...P(a, (alto(a) * i) / M)); } for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * N + j, w = i * N + ((j + 1) % N); idx.push(q, w, q + N, w, w + N, q + N); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(giraX(g, t), "#31435f", 0.03);
    pon(giraX(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: N }, (_, j) => V(...P((j / N) * 6.28319, alto((j / N) * 6.28319)))), true, "catmullrom", 0.1), 300, 0.022, 6, true), t), "#ffc93c", 0.012);
    pon(giraX(junta([new THREE.TorusGeometry(0.562, 0.056, 10, 56).rotateX(Math.PI / 2).scale(1, 1, 0.9).translate(0, 1.54, 0), ...Array.from({ length: K }, (_, n) => { const a = (n / K) * 6.28319; return new THREE.SphereGeometry(n ? 0.042 : 0.062, 12, 10).translate(...P(a, alto(a) + (n ? 0.03 : 0.05))); })]), t), "#ffc93c", 0.016);
    pon(giraX(new THREE.OctahedronGeometry(0.105).scale(0.8, 1.5, 0.45).translate(...P(0, 0.27, 0.02)), t), "#ff602f", 0.02); pon(giraX(junta([-1, 1, 2, -2].map((n) => new THREE.OctahedronGeometry(0.055).scale(0.8, 1.3, 0.5).rotateY((n / K) * 6.28319).translate(...P((n / K) * 6.28319, 0.2, 0.02)))), t), "#ff602f", 0.012);
  },
  imu_cuello(pon) { // el cuello alto que se abre atrás de la cabeza, con el filo de oro
    const N = 48, alto = (a) => 0.24 + 0.62 * Math.abs(Math.sin(a / 2)) ** 1.7, A = (i) => 0.62 + (i / N) * (6.2832 - 1.24), at = (a, u, k = 0) => { const q = 0.36 + k + u * u * 0.44; return V(Math.sin(a) * q, 0.44 + alto(a) * u, Math.cos(a) * q * 0.95); }, tira = (k) => { const g = new THREE.BufferGeometry(), pos = [], idx = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= 7; j++) pos.push(...at(A(i), j / 7, k).toArray()); for (let i = 0; i < N; i++) for (let j = 0; j < 7; j++) { const q = i * 8 + j; idx.push(q, q + 1, q + 8, q + 8, q + 1, q + 9); } g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    pon(tira(0), "#2e3e58", 0.028); pon(tira(-0.03), "#c24d2a", 0); pon(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: N + 1 }, (_, i) => at(A(i), 1))), 120, 0.024, 7), "#ffc93c", 0.012); pon(new THREE.OctahedronGeometry(0.085).scale(1, 1.3, 0.6).translate(0, 0.42, 0.42), "#ffc93c", 0.016);
  },
  imu_tunica(pon) { // hasta el piso, abierta enfrente, con la orilla de oro
    const N = 96, M = 12, pos = [], idx = [], A = (j) => 0.16 + (j / N) * (6.28319 - 0.32), at = (a, k) => { const r = 0.43 + k * 0.25 + k * k * 0.1 * Math.max(0, -Math.cos(a)) * 2 + Math.cos(a * 10) * 0.018 * k; return V(Math.sin(a) * r, 0.2 - k * 0.68, Math.cos(a) * r * 0.9); };
    for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) pos.push(...at(A(j), i / M).toArray()); for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * (N + 1) + j; idx.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "#2e3e58", 0.026);
    const tubo = (f, n, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: n }, (_, i) => f(i / (n - 1)))), n * 2, r, 6); pon(junta([tubo((k) => at(A(k * N), 0.965), 70, 0.027), tubo((k) => at(A(0), k * 0.97), 9, 0.024), tubo((k) => at(A(N), k * 0.97), 9, 0.024), new THREE.TorusGeometry(0.44, 0.04, 9, 56).rotateX(Math.PI / 2).scale(1, 1, 0.9).translate(0, 0.19, 0)]), "#ffc93c", 0.012);
    const sol = []; for (let i = 0; i < 9; i++) { const a = 0.8 + (i / 8) * 4.68, p = at(a, 0.72); sol.push(new THREE.OctahedronGeometry(0.05).scale(0.8, 1.5, 0.35).rotateY(a).translate(p.x * 1.012, p.y, p.z * 1.012)); } pon(junta(sol), "#ff9e6d", 0);
  },
  // ---------- Barbablanca y su flota ----------
  pelo_roger(pon) { // negro, peinado para atrás en picos; las mejillas quedan libres
    const list = [liso(1.06, 0.1, 0.07)]; for (const [az, w] of [[100, 0], [122, 1], [146, 0], [170, 1], [-166, 0], [-142, 1], [-118, 0]]) list.push(mechon(enCabeza(az, 4, 0.98), enCabeza(az + (w ? 4 : -4), -18, 1.2), enCabeza(az + (w ? 10 : -10), -34, 1.24), 0.18));
    for (const [az, to, el] of [[-34, -52, 66], [-12, -20, 72], [12, 20, 72], [34, 52, 66], [60, 84, 46], [-60, -84, 46]]) list.push(mechon(enCabeza(az, 48, 0.98), enCabeza(az * 1.1, 62, 1.3), enCabeza(to, el, 1.42), 0.15, 0.7, 0.8)); pon(junta(list), "#2b2733", 0.028);
  },
  roger_bigote(pon) { // largo, delgado y con las puntas enroscadas hacia arriba
    const l = []; for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([[0.02, 0.95, 0.66], [0.2, 0.9, 0.655], [0.42, 0.93, 0.6], [0.62, 1.06, 0.5], [0.7, 1.22, 0.44], [0.6, 1.28, 0.46]].map(([x, y, z]) => V(s * x, y, z))), N = 26, M = 10, pos = [], idx = [], F = c.computeFrenetFrames(N); for (let i = 0; i <= N; i++) { const p = c.getPointAt(i / N), r = 0.062 * (1 - (i / N) ** 2.2) ** 0.8 + 0.006; for (let j = 0; j < M; j++) { const a = (j / M) * 6.28319; p.clone().addScaledVector(F.normals[i], Math.cos(a) * r).addScaledVector(F.binormals[i], Math.sin(a) * r).toArray(pos, pos.length); } } for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = i * M + j, w = i * M + ((j + 1) % M); idx.push(q, w, q + M, w, w + M, q + M); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); l.push(g); }
    pon(junta(l), "#2b2733", 0.02);
  },
  barba_bigote(pon) { // la media luna blanca: lo primero que se conoce de Barbablanca
    const N = 44, M = 14, pos = [], idx = [], c = V(0, 0, 0); for (let i = 0; i <= N; i++) { const u = (i / N) * 2 - 1, a = Math.abs(u), x = u * 0.86 * (1 - 0.06 * a * a), y = 0.925 + 0.36 * a ** 2.6, z = 0.635 - 0.36 * a ** 2, r = 0.082 * (1 - a ** 2.6) ** 0.75 + 0.002, t = V(0.86, Math.sign(u) * 0.94 * a ** 1.6, -Math.sign(u) * 0.72 * a).normalize(), n = V(-t.y, t.x, 0).normalize(), b = V(0, 0, 0).crossVectors(t, n); for (let j = 0; j < M; j++) { const q = (j / M) * 6.28319; c.set(x, y, z).addScaledVector(n, Math.cos(q) * r).addScaledVector(b, Math.sin(q) * r * 0.62); pos.push(c.x, c.y, c.z); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = i * M + j, w = i * M + ((j + 1) % M); idx.push(q, w, q + M, w, w + M, q + M); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "#fdfbf5", 0.028);
  },
  barba_panuelo(pon) { panoleta(pon, "#2b2a35", "#15141c"); },
  barba_cuello(pon) { // el cuello parado del abrigo y sus charreteras de oro
    const N = 40, pos = [], idx = []; for (let i = 0; i <= N; i++) { const a = 1.05 + (i / N) * (6.2832 - 2.1), h = Math.sin((i / N) * Math.PI) ** 0.5; for (const [r, y] of [[0.36, 0.44], [0.5, 0.47 + 0.3 * h]]) pos.push(Math.sin(a) * r, y, Math.cos(a) * r * 0.94); } for (let i = 0; i < N; i++) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "#ffffff", 0.024);
    const flecos = []; for (const s of [-1, 1]) { flecos.push(new THREE.SphereGeometry(1, 20, 12).scale(0.2, 0.06, 0.2).rotateZ(-s * 0.62).translate(s * 0.55, 0.43, 0.02)); for (let i = 0; i < 7; i++) { const a = -0.9 + (i / 6) * 1.8; flecos.push(new THREE.CapsuleGeometry(0.022, 0.09, 4, 8).translate(s * (0.6 + Math.cos(a) * 0.12), 0.31, 0.02 + Math.sin(a) * 0.19)); } } pon(junta(flecos), "#ffc93c", 0.014);
  },
  flota_panuelo(pon) { // la pañoleta del color de quien juega, con la calavera de bigote de Barbablanca enfrente
    const { gira, k } = panoleta(pon, "jugador", "#00000000"), [x, y, z] = enCabeza(0, 33, k * 1.02), at = (g) => gira(g.rotateX(-0.52).translate(x, y, z)), tubo = (r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.2, 0.075], [-0.12, -0.035], [0, -0.07], [0.12, -0.035], [0.2, 0.075]].map(([a, b]) => V(a, b, 0.045))), 26, r, 8);
    pon(at(junta([new THREE.SphereGeometry(0.135, 20, 14).scale(1, 0.95, 0.32).translate(0, 0.045, 0), new THREE.SphereGeometry(0.08, 14, 10).scale(1, 0.75, 0.4).translate(0, -0.09, 0)])), "#ffffff", 0.016); pon(at(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.037, 12, 10).scale(1, 1.1, 0.5).translate(s * 0.05, 0.06, 0.036)))), "#1a1720", 0); pon(at(tubo(0.034)), "#ffd45a", 0.012);
  },
  // ---------- La subida de Katakuri: el comandante de los dulces y los conejos mink ----------
  pelo_katakuri(pon) { // corto, de picos hacia arriba; sin patillas
    const l = [liso(1.045, 0.07, 0.05)]; for (const [az, el, L, r] of [[0, 62, 0.34, 0.15], [-34, 58, 0.33, 0.15], [34, 58, 0.33, 0.15], [-68, 50, 0.3, 0.15], [68, 50, 0.3, 0.15], [0, 84, 0.38, 0.17], [-100, 60, 0.32, 0.16], [100, 60, 0.32, 0.16], [180, 66, 0.36, 0.17], [-140, 44, 0.3, 0.16], [140, 44, 0.3, 0.16], [180, 30, 0.28, 0.16], [-18, 46, 0.24, 0.12], [18, 46, 0.24, 0.12]]) { const a = enCabeza(az, el, 0.98), b = enCabeza(az * 1.04, el + 4, 1.22), c = enCabeza(az * 1.06, Math.min(88, el + 10), 1.04 + L); l.push(mechon(a, b, c, r, 0.8, 0.8)); } pon(junta(l), "#8c2231", 0.028);
  },
  kata_bufanda(pon) { // enorme, esponjada: le tapa la boca y le cae por la espalda
    pon(junta([...peluche(20, 0.5, 0.46, 0.6, 0.17), ...peluche(18, 0.53, 0.5, 0.75, 0.165), ...peluche(16, 0.5, 0.5, 0.88, 0.12, -1.15, 1.15), ...[0, 1, 2, 3, 4].flatMap((i) => [-1, 1].map((s) => new THREE.SphereGeometry(0.17 - i * 0.012, 10, 8).translate(s * (0.2 + i * 0.045), 0.5 - i * 0.2, -0.5 - i * 0.035)))]), "#f6f1e8", 0.024);
  },
  kata_tatuajes(pon) { // los trazos rojos del pecho
    const on = (x, y) => V(x, y, 0.36 * Math.sqrt(Math.max(0.05, 1 - (x / 0.42) ** 2)) + 0.03), tr = (l, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l.map(([x, y]) => on(x, y))), 20, r, 6); pon(junta([-1, 1].flatMap((s) => [tr([[s * 0.04, 0.42], [s * 0.14, 0.34], [s * 0.12, 0.22], [s * 0.03, 0.2]], 0.02), tr([[s * 0.05, 0.12], [s * 0.15, 0.08], [s * 0.1, -0.03]], 0.018)])), "#b3202a", 0);
  },
  kata_tridente(pon) { // Mogura, cruzado en la espalda
    const g = (x) => x.rotateZ(-0.62).translate(0.05, 0.42, -0.62), palo = (a, b, c, d, r) => new THREE.TubeGeometry(new THREE.LineCurve3(V(a, b, 0), V(c, d, 0)), 1, r, 10); pon(g(palo(0, -1.05, 0, 1.0, 0.045)), "#b3202a", 0.02); pon(g(junta([new THREE.TorusGeometry(0.2, 0.05, 10, 22, Math.PI).rotateZ(Math.PI).translate(0, 1.22, 0), new THREE.CylinderGeometry(0.075, 0.075, 0.14, 14).translate(0, 0.98, 0)])), "#ffc93c", 0.018); pon(g(junta([-0.2, 0, 0.2].map((x) => new THREE.ConeGeometry(0.075, x ? 0.42 : 0.62, 10).translate(x, x ? 1.42 : 1.4, 0)))), "#e8ecf4", 0.02);
  },
  conejo_orejas(pon) { // largas y paraditas, una un poco doblada
    const o = [], d = []; for (const s of [-1, 1]) { const a = [s * 0.24, 1.5, -0.04], b = [s * 0.34, 1.98, -0.1], c = s > 0 ? [0.62, 2.22, -0.02] : [-0.36, 2.42, -0.2], q = new THREE.QuadraticBezierCurve3(V(...a), V(...b), V(...c)), n = 12; for (let i = 0; i <= n; i++) { const p = q.getPoint(i / n), r = 0.15 * Math.sin(Math.PI * Math.min(1, 0.26 + (i / n) * 0.66)) + 0.012; o.push(new THREE.SphereGeometry(r, 12, 9).scale(1, 1.15, 0.62).translate(p.x, p.y, p.z)); if (i > 1 && i < n - 1) d.push(new THREE.SphereGeometry(r * 0.56, 9, 7).scale(1, 1.3, 0.5).translate(p.x, p.y, p.z + r * 0.42)); } } pon(junta(o), "#ffffff", 0.028); pon(junta(d), "#ffc48a", 0);
  },
  conejo_pelo(pon) { // esponjado y claro, con su copete; las mejillas libres
    pon(junta([liso(1.045, 0.07, 0.05), mechon([-0.1, 1.55, 0.3], [-0.26, 1.6, 0.62], [-0.4, 1.36, 0.66], 0.17, 0.6), mechon([0.06, 1.56, 0.3], [0.2, 1.6, 0.64], [0.36, 1.38, 0.66], 0.17, 0.6), mechon([0, 1.58, 0.28], [-0.03, 1.62, 0.66], [-0.05, 1.4, 0.72], 0.14, 0.6), ...[-1, 1].map((s) => new THREE.SphereGeometry(0.2, 12, 9).translate(s * 0.44, 0.78, -0.4)), new THREE.SphereGeometry(0.24, 12, 9).translate(0, 0.74, -0.52)]), "#ffe3a0", 0.026);
  },
  conejo_mono(pon) { // un moño grande atrás, del color de quien juega: así se distingue corriendo
    pon(junta([...[-1, 1].flatMap((s) => [new THREE.SphereGeometry(0.2, 16, 12).scale(1.35, 0.95, 0.5).rotateZ(s * 0.35).translate(s * 0.25, 1.26, -0.64), mechon([s * 0.05, 1.18, -0.64], [s * 0.2, 0.98, -0.78], [s * 0.3, 0.72, -0.72], 0.12, 0.35)]), new THREE.SphereGeometry(0.105, 14, 10).translate(0, 1.23, -0.68)]), "jugador", 0.024);
  },
  conejo_cuello(pon) { pon(junta(peluche(16, 0.38, 0.34, 0.55, 0.125)), "#ffffff", 0.022); },
  conejo_cola(pon) { pon(junta([[0, 0, 0, 0.2], [0.09, 0.08, -0.03, 0.13], [-0.09, 0.07, -0.03, 0.13], [0, -0.09, -0.04, 0.13], [0, 0.06, -0.12, 0.13]].map(([x, y, z, r]) => new THREE.SphereGeometry(r, 12, 9).translate(x, 0.02 + y, -0.48 + z))), "#ffffff", 0.024); },
  // ---------- Akainu en Marineford: el almirante y los piratas de Barbablanca ----------
  pelo_akainu(pon) { // negro, muy corto, con sus patillitas
    const list = [liso(1.04, 0.07, 0.05)]; for (const s of [-1, 1]) list.push(new THREE.SphereGeometry(1, 14, 10).scale(0.07, 0.17, 0.1).translate(s * 0.665, 1.0, 0.1)); pon(junta(list), "#26222b", 0.026);
  },
  akainu_gorra(pon) { // la gorra blanca de almirante: copa redonda, visera, su franja azul y la gaviota de la Marina
    const t = -0.12, copa = new THREE.SphereGeometry(1, 44, 24, 0, 6.2832, 0, 1.66).scale(0.735, 0.5, 0.665).translate(0, 1.36, -0.06); pon(giraX(copa, t), "#ffffff", 0.034);
    const v = new THREE.SphereGeometry(1, 40, 10, 0, 6.2832, 0, 1.0).scale(0.6, 0.1, 0.4).rotateX(0.16).translate(0, 1.36, 0.5); pon(giraX(v, t), "#2f5fb0", 0.026);
    pon(giraX(new THREE.CylinderGeometry(0.728, 0.742, 0.115, 48, 1, true).scale(1, 1, 0.905).translate(0, 1.4, -0.06), t), "#2f5fb0", 0.012);
    const en = (x, y) => { const k = Math.sqrt(Math.max(0, 1 - (x / 0.735) ** 2 - ((y - 1.36) / 0.5) ** 2)); return V(x, y, 0.665 * k - 0.06 + 0.02); }, tubo = (l, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l.map(([x, y]) => en(x, y))), 26, r, 8);
    pon(giraX(junta([-1, 1].map((s) => tubo([[0, 1.6], [s * 0.1, 1.69], [s * 0.2, 1.68], [s * 0.29, 1.61]], 0.032))), t), "#2f5fb0", 0); pon(giraX(junta([new THREE.SphereGeometry(0.05, 12, 8).translate(...en(0, 1.59).toArray())]), t), "#2f5fb0", 0); pon(giraX(new THREE.SphereGeometry(0.06, 14, 10).scale(1, 0.55, 1).translate(0, 1.86, -0.06), t), "#ffffff", 0.018);
  },
  akainu_solapa(pon) { // solapas del saco, el cuello de la camisa y su rosa
    pon(junta([-1, 1].map((s) => new THREE.ConeGeometry(0.17, 0.42, 4).scale(1, 1, 0.3).rotateX(Math.PI).rotateX(-0.2).rotateZ(s * 0.36).translate(s * 0.17, 0.41, 0.375).toNonIndexed())), "#96271f", 0.016);
    pon(junta([-1, 1].map((s) => new THREE.ConeGeometry(0.13, 0.22, 4).scale(1, 1, 0.34).rotateX(Math.PI).rotateZ(s * 0.6).translate(s * 0.12, 0.52, 0.34).toNonIndexed())), "#3a1a20", 0.014);
    const p = []; for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; p.push(new THREE.SphereGeometry(0.052, 10, 8).scale(1, 1, 0.6).translate(0.25 + Math.cos(a) * 0.055, 0.36 + Math.sin(a) * 0.055, 0.42)); } pon(junta(p), "#ff5a3a", 0.012); pon(new THREE.SphereGeometry(0.045, 10, 8).translate(0.25, 0.36, 0.455), "#ffd23a", 0);
  },
  aliado_sombrero(pon) { // el de Ace, del color de quien juega, con las cuentas blancas y la calavera de Barbablanca al frente
    const t = -0.1, copa = new THREE.SphereGeometry(1, 36, 24, 0, 6.29, 0, 1.72), p = copa.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), hoyo = Math.max(0, y - 0.55) * Math.exp(-x * x * 9) * 0.55; p.setXYZ(i, x * 0.6 * (1 - Math.max(0, y) * 0.1), 1.44 + y * 0.52 - hoyo, z * 0.56); } copa.computeVertexNormals();
    pon(giraX(copa, t), "jugador", 0.034); pon(giraX(ala(0.5, 1.0, 1.44, (a) => 0.36 * Math.sin(a) ** 2 - 0.05 * Math.cos(a), 0.92), t), "jugador", 0.03);
    const c = []; for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283; c.push(new THREE.SphereGeometry(0.056, 10, 8).translate(Math.sin(a) * 0.625, 1.545, Math.cos(a) * 0.585)); } pon(giraX(junta(c), t), "#fff6e6", 0.014);
    const at = (g) => giraX(g.rotateX(-0.12).translate(0, 1.72, 0.565), t); pon(at(junta([new THREE.SphereGeometry(0.135, 20, 14).scale(1, 0.95, 0.42).translate(0, 0.03, 0), new THREE.CapsuleGeometry(0.052, 0.06, 5, 10).rotateZ(Math.PI / 2).scale(1, 1, 0.6).translate(0, -0.085, 0.01)])), "#ffffff", 0.014); pon(at(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.036, 10, 8).scale(1, 1.1, 0.5).translate(s * 0.052, 0.045, 0.055)))), "#1a1720", 0);
    pon(at(new THREE.TorusGeometry(0.13, 0.026, 8, 22, Math.PI).rotateZ(Math.PI).scale(1, 0.62, 0.8).translate(0, -0.005, 0.065)), "#ffcf3f", 0.01);
  },
  aliado_collar(pon) { // paliacate del color de quien juega
    pon(new THREE.TorusGeometry(0.3, 0.07, 10, 30).rotateX(Math.PI / 2).translate(0, 0.54, 0.02), "jugador", 0.018); pon(new THREE.ConeGeometry(0.2, 0.24, 4).scale(1, 1, 0.3).rotateX(Math.PI).rotateX(-0.42).translate(0, 0.41, 0.34).toNonIndexed(), "jugador", 0.016);
  },
  // ---------- Barbanegra en Banaro: Teach y los vaqueros que suben por él ----------
  pelo_teach(pon) { // negro, largo y chino: rizos gordos que caen por los lados y la espalda
    const list = [casco(1.045)]; for (let r = 0; r < 5; r++) { const el = [14, -8, -28, -46, -58][r], n = [11, 12, 12, 11, 9][r]; for (let i = 0; i < n; i++) { const az = 74 - r * 1.5 + (i / (n - 1)) * (212 + r * 3) + (r % 2) * 5, [x, y, z] = enCabeza(az, el, [1.05, 1.16, 1.23, 1.24, 1.26][r]); list.push(new THREE.SphereGeometry([0.15, 0.18, 0.19, 0.18, 0.15][r] + (i % 2) * 0.018, 12, 9).translate(x, y - r * 0.02, z)); } } pon(junta(list), "#26232d", 0.028);
  },
  teach_sombrero(pon) { // el de capitán: negro, con la orilla de oro y su calavera
    const t = -0.12, copa = new THREE.SphereGeometry(1, 36, 20, 0, 6.2832, 0, 1.62).scale(0.6, 0.5, 0.53).translate(0, 1.44, 0), alza = (a) => { const c = Math.cos(a), s = Math.abs(Math.sin(a)); return c > 0 ? 0.62 * c ** 1.5 + 0.02 * s : 0.42 * (-c) ** 1.4 - 0.05 * s; }, w = 1.02;
    pon(giraX(copa, t), "#2b2a35", 0.034); pon(giraX(ala(0.5, w, 1.44, alza, 0.86), t), "#2b2a35", 0.032);
    const orilla = Array.from({ length: 64 }, (_, i) => { const a = (i / 64) * 6.28319; return V(Math.sin(a) * w, 1.44 + alza(a), Math.cos(a) * w * 0.86); }); pon(giraX(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(orilla, true), 120, 0.036, 8, true), t), "#ffc93c", 0.014);
    const at = (g) => giraX(g.rotateX(0.1).translate(0, 1.72, 0.83), t); pon(at(junta([new THREE.SphereGeometry(0.15, 20, 14).scale(1, 0.95, 0.45).translate(0, 0.05, 0), new THREE.CapsuleGeometry(0.06, 0.06, 5, 10).rotateZ(Math.PI / 2).scale(1, 1, 0.6).translate(0, -0.08, 0.01), ...[-1, 1].map((s) => new THREE.CapsuleGeometry(0.03, 0.46, 5, 8).rotateZ(s * 1.02).translate(0, -0.02, -0.05)), ...[-1, 1].flatMap((s) => [-1, 1].map((q) => new THREE.SphereGeometry(0.046, 9, 7).translate(s * 0.235, -0.02 + q * 0.16, -0.05)))])), "#fff6e6", 0.014); pon(at(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.042, 12, 9).scale(1, 1.1, 0.5).translate(s * 0.055, 0.055, 0.062)))), "#1a1720", 0);
  },
  teach_barba(pon) { // negra y mal cortada, de oreja a oreja, con su bigotito
    const list = []; for (const [az, el, to, k, r] of [[72, -4, -30, 1.12, 0.12], [66, -22, -46, 1.15, 0.14], [54, -36, -60, 1.18, 0.15], [40, -46, -70, 1.2, 0.15], [24, -52, -78, 1.23, 0.15]]) for (const s of [-1, 1]) list.push(mechon(enCabeza(s * az, el, 0.96), enCabeza(s * az, (el + to) / 2, 1.1), enCabeza(s * (az + 5), to, k), r, 0.55)); list.push(mechon(enCabeza(0, -54, 0.96), enCabeza(0, -66, 1.14), enCabeza(0, -84, 1.3), 0.16, 0.6)); pon(junta(list), "#26232d", 0.024);
    pon(junta([-1, 1].map((s) => mechon(enCabeza(s * 3, -13, 1.0), enCabeza(s * 13, -13, 1.07), enCabeza(s * 27, -7, 1.04), 0.04, 0.7))), "#26232d", 0.012);
  },
  teach_cuello(pon) { // el cuello del abrigo con sus charreteras, y los collares de perlas
    CODIGO.barba_cuello((g, c, l) => pon(g, c === "#ffffff" ? "#34333f" : c, l)); const p = (n, r, y, cae, z, k) => Array.from({ length: n }, (_, i) => { const a = -1.5 + (i / (n - 1)) * 3; return new THREE.SphereGeometry(k, 10, 8).translate(Math.sin(a) * r, y - Math.cos(a) ** 2 * cae, Math.cos(a) * r * 0.86 + z); }); pon(junta([...p(13, 0.33, 0.53, 0.12, 0.05, 0.05), ...p(15, 0.38, 0.5, 0.24, 0.06, 0.05)]), "#fff3dc", 0.012);
  },
  vaquero_sombrero(pon) { // texano, del color de quien juega, con su cinta y una estrella
    const t = -0.1, copa = new THREE.SphereGeometry(1, 36, 24, 0, 6.29, 0, 1.72), p = copa.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), hoyo = Math.max(0, y - 0.55) * Math.exp(-x * x * 9) * 0.6; p.setXYZ(i, x * 0.58 * (1 - Math.max(0, y) * 0.14), 1.44 + y * 0.56 - hoyo, z * 0.55); } copa.computeVertexNormals();
    pon(giraX(copa, t), "jugador", 0.034); pon(giraX(ala(0.5, 1.0, 1.44, (a) => 0.4 * Math.sin(a) ** 2 - 0.06 * Math.cos(a), 0.94), t), "jugador", 0.03); pon(giraX(new THREE.CylinderGeometry(0.575, 0.605, 0.12, 44, 1, true).scale(1, 1, 0.945).translate(0, 1.545, 0), t), "#fff6e6", 0.014);
    const f = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i / 10) * 6.28319, r = i % 2 ? 0.058 : 0.135; i ? f.lineTo(Math.cos(a) * r, Math.sin(a) * r) : f.moveTo(Math.cos(a) * r, Math.sin(a) * r); } pon(giraX(new THREE.ExtrudeGeometry(f, { depth: 0.035, bevelEnabled: false }).rotateX(-0.12).translate(0, 1.6, 0.585), t), "#ffc93c", 0.014);
  },
  vaquero_paliacate(pon) { // el paliacate en triángulo
    pon(new THREE.TorusGeometry(0.3, 0.07, 10, 30).rotateX(Math.PI / 2).translate(0, 0.54, 0.02), "jugador", 0.018); pon(new THREE.ConeGeometry(0.27, 0.36, 4).scale(1, 1, 0.3).rotateX(Math.PI).rotateX(-0.42).translate(0, 0.37, 0.36).toNonIndexed(), "jugador", 0.018); pon(junta([[0, 0.42, 0.425], [-0.09, 0.47, 0.375], [0.09, 0.47, 0.375], [0, 0.31, 0.44]].map(([x, y, z]) => new THREE.SphereGeometry(0.024, 8, 6).translate(x, y, z))), "#ffffff", 0);
  },
  // ---------- Futbol pirata: Koby de portero, Helmeppo de árbitro y los dos equipos ----------
  koby_pelo(pon) { CODIGO.pelo_pintor((g, c, l) => pon(g, "#ff9276", l)); }, // en coral: el rosa se lo lleva OBS
  koby_lentes(pon) { // redondos y delgados, con su puente y las patitas
    const at = (s) => (g) => g.rotateX(-0.04).rotateY(s * 0.4).translate(s * 0.265, 1.12, 0.605); for (const s of [-1, 1]) { pon(at(s)(new THREE.TorusGeometry(0.19, 0.026, 10, 34)), "#2a3350", 0.01); pon(at(s)(new THREE.CapsuleGeometry(0.014, 0.08, 4, 8).rotateZ(-0.7).translate(-0.09, 0.1, 0.02)), "#ffffff", 0); }
    pon(junta([new THREE.CylinderGeometry(0.022, 0.022, 0.13, 8).rotateZ(Math.PI / 2).translate(0, 1.14, 0.665), ...[-1, 1].map((s) => new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8).rotateX(Math.PI / 2).rotateY(s * -0.36).translate(s * 0.59, 1.15, 0.3))]), "#2a3350", 0.01);
  },
  marina_gorra(pon) { // la gorra blanca de la Marina, derecha, con su listón y la gaviota
    const at = (g) => g.rotateX(-0.2).translate(0, 1.47, -0.05), c = new THREE.SphereGeometry(1, 44, 24), p = c.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * 0.8, y * (y > 0 ? 0.3 : 0.16) + 0.2, p.getZ(i) * 0.75); } c.computeVertexNormals(); pon(at(c), "#ffffff", 0.032);
    pon(at(new THREE.CylinderGeometry(0.63, 0.655, 0.19, 44, 1, true).scale(1, 1, 0.92).translate(0, 0.02, 0)), "#2f62b8", 0.024); pon(at(new THREE.SphereGeometry(1, 36, 10, 0, 6.2832, 0, 0.9).scale(0.62, 0.11, 0.5).rotateX(0.32).translate(0, -0.1, 0.42)), "#23407c", 0.022);
    pon(at(junta([-1, 1].map((s) => mechon([0, 0.0, 0.62], [s * 0.1, 0.11, 0.62], [s * 0.26, 0.05, 0.56], 0.036, 0.5)))), "#ffffff", 0.008);
  },
  marinero_cuello(pon) { CODIGO.vaquero_paliacate((g, c, l) => pon(g, c === "jugador" ? "#2f62b8" : c, l)); },
  portero_guanteL(pon, s = 1) { pon(junta([new THREE.SphereGeometry(0.19, 20, 14).scale(1, 0.95, 0.72).translate(s * 0.68, 0.05, 0.02), ...[-1, 0, 1].map((k) => new THREE.SphereGeometry(0.085, 12, 10).scale(1.25, 0.95, 0.9).translate(s * 0.84, 0.05 + k * 0.105, 0.02)), new THREE.SphereGeometry(0.085, 12, 10).translate(s * 0.62, 0.2, 0.06)]), "#ff8a1f", 0.024); pon(new THREE.CylinderGeometry(0.125, 0.14, 0.12, 20).rotateZ(Math.PI / 2).translate(s * 0.5, 0.05, 0.01), "#fff6e6", 0.018); },
  portero_guanteR(pon) { CODIGO.portero_guanteL(pon, -1); },
  helmeppo_pelo(pon) { // rubio, partido en medio y largo por atrás
    CODIGO.pelo_sabo((g, c, l) => pon(g, "#f3cf62", l)); pon(junta([-0.24, -0.08, 0.08, 0.24].map((x, i) => mechon([x * 0.8, 0.86, -0.5], [x * 1.5, 0.42, -0.74], [x * 1.3, -0.02 - (i % 2) * 0.08, -0.56], 0.15, 0.6))), "#f3cf62", 0.026);
  },
  helmeppo_visor(pon) { // el visor subido en la frente, con sus audífonos
    pon(placa(-70, 70, 24, 45, 1.2, 34, 6), "#2f86c9", 0.03); pon(placa(-46, -14, 34, 40, 1.215, 14, 2), "#cdefff", 0); pon(junta([-1, 1].map((s) => new THREE.CylinderGeometry(0.17, 0.17, 0.11, 24).rotateZ(Math.PI / 2).translate(s * 0.735, 1.12, -0.02))), "#33405e", 0.022); pon(junta([-1, 1].map((s) => new THREE.CylinderGeometry(0.095, 0.095, 0.13, 20).rotateZ(Math.PI / 2).translate(s * 0.75, 1.12, -0.02))), "#ffc93c", 0);
  },
  helmeppo_silbato(pon) { pon(new THREE.TorusGeometry(0.27, 0.02, 8, 34).rotateX(Math.PI / 2 + 0.35).translate(0, 0.47, 0.06), "#d9342b", 0.008); pon(junta([new THREE.SphereGeometry(0.075, 16, 12).scale(1, 1, 0.75).translate(0, 0.31, 0.42), new THREE.BoxGeometry(0.13, 0.05, 0.07).translate(0.085, 0.345, 0.42)]), "#ffc93c", 0.016); },
  crack_tacoL(pon) { taco(pon, 1); }, crack_tacoR(pon) { taco(pon, -1); },
  // ---------- Las manos de Buggy: los payasos de su tripulación ----------
  payaso_gorro(pon) { // de tres picos con cascabeles, del color de quien juega: se le ve desde arriba y desde cualquier lado (con dos picos, de lado parecía de duende)
    const t = -0.24, k = 1.075, a = 1.3, gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], 0), y = HEAD[1] + Math.cos(a) * 0.54 * k, r = Math.sin(a) * k, picos = [], bolas = [], olan = [];
    pon(gira(new THREE.SphereGeometry(1, 40, 20, 0, 6.2832, 0, a).scale(0.69 * k, 0.56 * k, 0.6 * k).translate(0, HEAD[1], 0)), "jugador", 0.03);
    for (const w of [1.36, -1.36, Math.PI]) { const s = Math.sin(w), d = Math.cos(w), c = new THREE.CatmullRomCurve3([[0.16, 1.5], [0.48, 1.78], [0.86, 1.74], [1.04, 1.44]].map(([l, h]) => V(s * l, h, d * l))), N = 22, M = 14, pos = [], idx = [], fr = c.computeFrenetFrames(N), o = V(0, 0, 0); for (let i = 0; i <= N; i++) { c.getPointAt(i / N, o); const w = 0.3 * (1 - (i / N) ** 1.25) + 0.035; for (let j = 0; j < M; j++) { const q = (j / M) * 6.28319, n = fr.normals[i], b = fr.binormals[i], x = Math.cos(q) * w, z = Math.sin(q) * w; pos.push(o.x + n.x * x + b.x * z, o.y + n.y * x + b.y * z, o.z + n.z * x + b.z * z); } } for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = i * M + j, w = i * M + ((j + 1) % M); idx.push(q, w, q + M, w, w + M, q + M); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); picos.push(g); bolas.push(new THREE.SphereGeometry(0.115, 18, 12).translate(s * 1.05, 1.36, d * 1.05)); }
    pon(gira(junta(picos)), "jugador", 0.03); pon(gira(junta(bolas)), "#ffc93c", 0.022);
    for (let i = 0; i < 22; i++) { const q = (i / 22) * 6.2832; olan.push(new THREE.SphereGeometry(0.1, 12, 9).scale(1, 0.72, 0.8).rotateY(q).translate(Math.sin(q) * 0.69 * r * 1.02, y, Math.cos(q) * 0.6 * r * 1.02)); } pon(gira(junta(olan)), "#ffc93c", 0.018);
    const [x, h, z] = enCabeza(0, 36, k * 1.03), at = (g) => gira(g.rotateX(-0.58).translate(x, h, z)); pon(at(junta([new THREE.SphereGeometry(0.13, 18, 12).scale(1, 0.95, 0.34).translate(0, 0.045, 0), new THREE.SphereGeometry(0.08, 14, 10).scale(1, 0.75, 0.4).translate(0, -0.08, 0)])), "#ffffff", 0.016); pon(at(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.035, 12, 10).scale(1, 1.15, 0.5).translate(s * 0.052, 0.07, 0.038)))), "#1a1720", 0); pon(at(new THREE.SphereGeometry(0.036, 12, 10).translate(0, 0.015, 0.05)), "#e5342c", 0);
  },
  payaso_pelo(pon) { // dos bolas de rizos blancos a los lados
    const l = []; for (const s of [-1, 1]) for (const [x, y, z, r] of [[0.68, 1.13, -0.08, 0.17], [0.76, 0.96, -0.02, 0.15], [0.66, 0.84, -0.1, 0.14], [0.7, 1.0, -0.24, 0.17], [0.6, 1.24, -0.2, 0.15], [0.58, 0.84, -0.27, 0.14]]) l.push(new THREE.SphereGeometry(r, 16, 12).translate(s * x, y, z)); pon(junta(l), "#fff3dc", 0.026);
  },
  payaso_cuello(pon) { // los olanes del cuello, en dos vueltas
    const N = 120, vuelta = (r0, r1, y, n, f) => { const pos = [], idx = []; for (let i = 0; i <= N; i++) { const a = (i / N) * 6.28319, o = Math.sin(a * n + f) * 0.05; for (const [r, h] of [[r0, 0.03], [(r0 + r1) / 2, o * 0.5], [r1, o - 0.035]]) pos.push(Math.sin(a) * r, y + h, Math.cos(a) * r * 0.94); } for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) { const q = i * 3 + k; idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    pon(vuelta(0.2, 0.52, 0.5, 11, 0), "#fff8ea", 0.02); pon(vuelta(0.18, 0.44, 0.565, 10, 1), "jugador", 0.02);
  },
  // ---------- La jaula de Doflamingo: Doflamingo de color coral (el rosa se lo lleva OBS) y los soldados de juguete ----------
  doffy_plumas: (pon) => CODIGO.doffy_abrigo(pon, "#ff7b57", "#ffae93"),
  doffy_lentes_naranja: (pon) => CODIGO.doffy_lentes(pon, "#ff6a3c"),
  juguete_chaco(pon) { // el gorro alto de soldadito, del color de quien juega: se le ve desde arriba y desde cualquier lado
    const gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(-0.1).translate(0, HEAD[1], 0), at = (g, y, z = 0) => gira(g.translate(0, y, z)), M = 44;
    pon(at(new THREE.CylinderGeometry(0.64, 0.6, 0.56, M).scale(1, 1, 0.9), 1.6), "jugador", 0.032);
    pon(gira(junta([[0.605, 0.045, 1.35], [0.645, 0.05, 1.87]].map(([r, w, y]) => new THREE.TorusGeometry(r, w, 10, M).rotateX(Math.PI / 2).scale(1, 1, 0.9).translate(0, y, 0)))), "#ffc93c", 0.018);
    pon(at(new THREE.CircleGeometry(0.4, 36).rotateX(-Math.PI / 2).scale(1, 1, 0.9), 1.886), "#ffffff", 0); pon(at(new THREE.CircleGeometry(0.3, 5).rotateX(-Math.PI / 2).rotateY(Math.PI / 10), 1.894), "#ffc93c", 0); // la tapa: así se distingue desde arriba
    pon(gira(new THREE.CylinderGeometry(0.6, 0.86, 0.17, 34, 1, false, -1.15, 2.3).scale(1, 1, 1.02).translate(0, 1.29, 0.03)), "#23202b", 0.022); // la visera
    pon(gira(junta([new THREE.CylinderGeometry(0.17, 0.17, 0.06, 8).rotateX(Math.PI / 2).translate(0, 1.62, 0.575), ...[-1, 1].map((s) => new THREE.SphereGeometry(0.06, 12, 8).translate(s * 0.62, 1.36, 0.1))])), "#ffc93c", 0.018);
    pon(gira(junta([0, 1, 2].map((k) => mechon([0, 1.82 + k * 0.02, 0.55], [(k - 1) * 0.12, 2.1, 0.63], [(k - 1) * 0.24, 2.3 - Math.abs(k - 1) * 0.1, 0.52], 0.13, 0.8)))), "#ffffff", 0.02); // el penacho
  },
  juguete_bandas(pon) { // las bandas blancas cruzadas, los botones y las charreteras
    const banda = (s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[s * 0.24, 0.5, 0.12], [s * 0.13, 0.4, 0.29], [-s * 0.06, 0.22, 0.35], [-s * 0.25, 0.06, 0.29]].map((q) => V(...q))), 22, 0.05, 8).scale(1, 1, 1.02); pon(junta([banda(1), banda(-1)]), "#ffffff", 0.016);
    pon(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 20).rotateX(Math.PI / 2).translate(0.01, 0.27, 0.4), "#ffc93c", 0.014);
    pon(junta([-1, 1].flatMap((s) => [new THREE.SphereGeometry(0.15, 18, 12).scale(1.05, 0.42, 0.95).translate(s * 0.33, 0.52, 0), ...[-1, 0, 1].map((k) => new THREE.CapsuleGeometry(0.03, 0.07, 3, 8).translate(s * 0.45, 0.45, k * 0.085))])), "#ffc93c", 0.016);
  },
  juguete_llave(pon) { // la llave de cuerda, en la espalda
    pon(junta([new THREE.CylinderGeometry(0.045, 0.045, 0.3, 12).rotateX(Math.PI / 2).translate(0, 0.3, -0.45), ...[-1, 1].map((s) => new THREE.TorusGeometry(0.14, 0.05, 10, 22).scale(1, 0.86, 1).translate(s * 0.17, 0.3, -0.62))]), "#ffc93c", 0.02);
  },
  revo_capucha(pon) { // la capucha del ejército revolucionario, del color de quien juega: se le ve desde cualquier lado
    const N = 60, M = 16, pos = [], idx = [], k = 1.135, tip = V(0, 0.62, -0.79), at = (f, u) => { const o = 1.02 + 0.1 * Math.sin(f) - 0.05 * Math.cos(2 * f), a = o + (Math.PI - o) * u, d = V(Math.sin(a) * Math.cos(f), Math.sin(a) * Math.sin(f), Math.cos(a)).applyAxisAngle(V(1, 0, 0), 0.1), b = Math.exp(-5 * d.angleTo(tip) ** 2) * 0.46, cae = Math.max(0, -d.y - 0.35) * 0.35; return V(d.x * 0.69 * k * (1 - cae * 0.35), HEAD[1] + d.y * 0.54 * k + b * 0.7 - cae * 0.16, d.z * 0.6 * k - b * 0.85 - 0.01); };
    for (let i = 0; i <= M; i++) for (let j = 0; j < N; j++) pos.push(...at((j / N) * 6.28319, i / M).toArray()); for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * N + j, w = i * N + ((j + 1) % N); idx.push(q, w, q + N, w, w + N, q + N); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "jugador", 0.032);
    pon(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 48 }, (_, j) => at((j / 48) * 6.28319, 0)), true), 120, 0.036, 8, true), "#fff3da", 0.014);
    pon(junta([[-34, -8, -42, 30], [-14, 4, -16, 27], [8, 22, 13, 29], [30, 44, 43, 31]].map(([a, m, to, el]) => mechon(enCabeza(a, 50, 1.02), enCabeza((a + m) / 2, 36, 1.12), enCabeza(to, el, 1.08), 0.12))), "#353f4e", 0.02);
  },
  revo_broche(pon) { // la capa cerrada con su broche: el dragón de la revolución, sencillo
    pon(new THREE.TorusGeometry(1, 0.085, 10, 44).rotateX(Math.PI / 2).scale(0.43, 1, 0.39).translate(0, 0.53, 0.01), "jugador", 0.022); pon(new THREE.CylinderGeometry(0.115, 0.115, 0.06, 24).rotateX(Math.PI / 2).translate(0, 0.47, 0.42), "#ffc93c", 0.018); pon(junta([mechon([-0.05, 0.44, 0.455], [0.0, 0.56, 0.47], [0.06, 0.47, 0.46], 0.03, 0.4), new THREE.SphereGeometry(0.022, 8, 6).translate(-0.02, 0.44, 0.455)]), "#8a3920", 0);
  },
  // ---------- El sumo de Wano: los luchadores, cada quien de su color, y Urashima con su cuerda de yokozuna ----------
  sumo_chongo(pon) { // el pelo recogido con su chongo doblado hacia adelante y la cinta de su color: se le ve desde arriba y desde cualquier lado
    pon(liso(1.05, 0.075, 0.055), "#2b2530", 0.028); chongo(pon, 1, "jugador");
    const t = -0.2, k = 1.2, gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], -0.045), Y = HEAD[1] + 0.17, r = 0.95; pon(gira(new THREE.CylinderGeometry(1, 1.02, 0.2, 60, 1, true).scale(0.69 * k * r, 1, 0.6 * k * r).translate(0, Y, 0)), "jugador", 0.026);
    pon(gira(junta([-0.1, 0.1].map((y) => new THREE.TorusGeometry(1, 0.022, 6, 60).rotateX(Math.PI / 2).scale(0.69 * k * r * 1.008, 1, 0.6 * k * r * 1.008).translate(0, Y + y, 0)))), "#fff6e6", 0);
    const z = -0.6 * k * r - 0.02; pon(gira(junta([new THREE.SphereGeometry(0.115, 14, 10).scale(1, 1, 0.8).translate(0, Y, z), mechon([0.03, Y, z], [0.26, Y + 0.08, z - 0.2], [0.34, Y - 0.32, z - 0.26], 0.13, 0.3), mechon([-0.03, Y, z], [-0.24, Y + 0.14, z - 0.24], [-0.44, Y - 0.12, z - 0.3], 0.13, 0.3)])), "jugador", 0.022);
  },
  sumo_panza(pon) { // la panza redonda, con su ombligo
    pon(new THREE.SphereGeometry(1, 34, 24).scale(0.44, 0.34, 0.36).translate(0, 0.21, 0.09), "#fffdf9", 0.026); pon(new THREE.TorusGeometry(0.036, 0.013, 6, 14, Math.PI).rotateZ(Math.PI).rotateX(0.06).translate(0, 0.21, 0.452), "#8a6a58", 0);
  },
  sumo_mawashi(pon) { faja(pon, "jugador", "#fff6e6"); },
  urashima_mawashi(pon) { faja(pon, "#1f6b57", "#ffc93c"); },
  urashima_pelo(pon) { // relamido hacia atrás, con patillas y el chongo más grande del pueblo
    const l = [liso(1.055, 0.07, 0.05)]; for (const s of [-1, 1]) for (const [az, el, to, b] of [[66, 22, 78, -14], [80, 12, 92, -26], [96, 4, 106, -30]]) l.push(mechon(enCabeza(s * az, el, 1), enCabeza(s * (az + to) / 2, (el + b) / 2, 1.13), enCabeza(s * to, b, 1.1), 0.13)); pon(junta(l), "#33283a", 0.03); chongo(pon, 1.45, "#ffc93c", "#33283a");
  },
  urashima_cuerda(pon) { // la cuerda blanca de yokozuna, trenzada, con su moño atrás y los papelitos
    const c = [], N = 24; for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832; c.push(new THREE.SphereGeometry(0.1, 12, 9).scale(1.35, 0.95, 0.95).rotateZ(0.6).rotateY(a).translate(Math.sin(a) * 0.53, 0.09, Math.cos(a) * 0.46 + 0.03)); } pon(junta(c), "#f6dfa4", 0.024);
    pon(junta([-1, 1].map((s) => new THREE.TorusGeometry(0.17, 0.062, 10, 22).scale(1.15, 0.85, 1).translate(s * 0.19, 0.2, -0.52))), "#f6dfa4", 0.022);
    const w = []; for (const a of [-0.62, -0.31, 0, 0.31, 0.62]) for (let k = 0; k < 3; k++) w.push(new THREE.BoxGeometry(0.085, 0.09, 0.014).rotateZ(k % 2 ? 0.5 : -0.5).translate((k % 2) * 0.03, -0.03 - k * 0.08, 0.6).rotateY(a)); pon(junta(w), "#ffffff", 0.013);
  },
  urashima_panza(pon) { pon(new THREE.SphereGeometry(1, 36, 26).scale(0.5, 0.37, 0.42).translate(0, 0.29, 0.09), "#fffdf9", 0.03); },
  // ---------- La fuga de Impel Down: Magellan y los presos ----------
  pelo_magellan(pon) { const list = [liso(1.055, 0.09, 0.05)]; for (const [az, w] of [[92, 0], [114, 1], [138, 0], [160, 1], [180, 0], [-160, 1], [-138, 0], [-114, 1], [-92, 0]]) list.push(mechon(enCabeza(az, 4, 0.98), enCabeza(az, -20, 1.16), enCabeza(az + (w ? 6 : -6), -44, 1.1), 0.17)); pon(junta(list), "#29242f", 0.028); },
  magellan_gorra(pon) { // de plato, negra, con su escudo de oro y visera
    const t = -0.2, at = (g) => g.translate(0, -1.5, 0).rotateX(t).translate(0, 1.5, 0), copa = new THREE.LatheGeometry([[0, 0.3], [0.3, 0.31], [0.56, 0.26], [0.63, 0.17], [0.55, 0.05], [0.53, -0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 48).scale(1.08, 1, 0.96).translate(0, 1.6, -0.03); pon(at(copa), "#2b2733", 0.03);
    pon(at(new THREE.CylinderGeometry(0.575, 0.6, 0.13, 48, 1, true).scale(1.02, 1, 0.92).translate(0, 1.5, -0.02)), "#8f2430", 0.012); const v = new THREE.SphereGeometry(1, 40, 10, 0, Math.PI, 1.2, 0.5).scale(0.62, 0.42, 0.42).translate(0, 1.32, 0.34); pon(at(v), "#1d1a24", 0.022);
    pon(at(junta([new THREE.CylinderGeometry(0.12, 0.12, 0.06, 24).rotateX(Math.PI / 2 - 0.25).translate(0, 1.66, 0.55), new THREE.BoxGeometry(0.05, 0.34, 0.05).rotateX(-0.25).translate(0, 1.68, 0.56), new THREE.BoxGeometry(0.34, 0.05, 0.05).rotateX(-0.25).translate(0, 1.68, 0.56)])), "#ffc93c", 0.016);
  },
  magellan_cuernos(pon) { // dos cuernos que salen a los lados y suben, con sus anillos blancos, y las orejas picudas
    const c = [], a = [], o = []; for (const s of [-1, 1]) { const q = new THREE.CubicBezierCurve3(V(s * 0.42, 1.42, 0.02), V(s * 0.86, 1.4, 0.06), V(s * 1.18, 1.62, 0.02), V(s * 1.02, 2.12, -0.04)), N = 26, M = 16, pos = [], idx = [], fr = q.computeFrenetFrames(N), p = V(0, 0, 0), r = (k) => 0.17 * (1 - k ** 1.7) + 0.004; for (let i = 0; i <= N; i++) { q.getPointAt(i / N, p); const w = r(i / N), n = fr.normals[i], b = fr.binormals[i]; for (let j = 0; j < M; j++) { const g = (j / M) * 6.28319; pos.push(p.x + (n.x * Math.cos(g) + b.x * Math.sin(g)) * w, p.y + (n.y * Math.cos(g) + b.y * Math.sin(g)) * w, p.z + (n.z * Math.cos(g) + b.z * Math.sin(g)) * w); } } for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const g = i * M + j, w = i * M + ((j + 1) % M); idx.push(g, w, g + M, w, w + M, g + M); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); c.push(g);
      for (const k of [0.17, 0.33]) a.push(new THREE.CylinderGeometry(r(k + 0.03) + 0.016, r(k - 0.03) + 0.016, 0.085, 22).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), q.getTangentAt(k))).translate(...q.getPointAt(k).toArray())); o.push(mechon([s * 0.62, 1.02, 0.02], [s * 0.84, 1.1, 0], [s * 1.06, 1.36, -0.08], 0.15, 0.42, 0.75)); }
    pon(junta(c), "#2b2733", 0.026); pon(junta(a), "#fffaf0", 0.012); pon(junta(o), "#fdf6f0", 0.024);
  },
  magellan_barba(pon) { // cerrada y en picos, por abajo de la cara
    const list = []; for (let f = 0; f < 2; f++) for (let i = 0; i < 11 - f; i++) { const az = -62 + (124 * (i + f * 0.5)) / 10, l = 1 - Math.abs(az) / 100; list.push(mechon(enCabeza(az, -34 - f * 10, 0.96), enCabeza(az, -48 - f * 8, 1.12), [enCabeza(az, -50, 1.02)[0], 0.52 - l * 0.13 - f * 0.05, enCabeza(az, -50, 1.12)[2]], 0.115, 0.55)); } pon(junta(list), "#29242f", 0.022);
  },
  magellan_cuello(pon) { // el cuello parado, enorme y en picos, negro por fuera y guinda por dentro, y sus condecoraciones
    const N = 40, alto = (a) => 0.42 + 0.34 * Math.abs(Math.sin(a / 2)) ** 1.4, tira = (r, y0, extra, k) => { const g = new THREE.BufferGeometry(), pos = [], idx = []; for (let i = 0; i <= N; i++) { const a = 0.66 + (i / N) * (6.2832 - 1.32), h = alto(a) * k + extra; for (let j = 0; j <= 6; j++) { const u = j / 6, q = r + u * u * 0.46 * k; pos.push(Math.sin(a) * q, y0 + h * u, Math.cos(a) * q * 0.92); } } for (let i = 0; i < N; i++) for (let j = 0; j < 6; j++) { const q = i * 7 + j; idx.push(q, q + 1, q + 7, q + 7, q + 1, q + 8); } g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    pon(tira(0.37, 0.43, 0.02, 1), "#38333f", 0.03); pon(tira(0.34, 0.44, 0, 0.94), "#a32a38", 0); const b = []; for (const s of [-1, 1]) for (const [x, y] of [[0.3, 0.44], [0.24, 0.3]]) b.push(new THREE.BoxGeometry(0.1, 0.1, 0.05).rotateZ(s * 0.4).translate(s * x, y, 0.37)); pon(junta(b), "#ffc93c", 0.014);
    const cordon = []; for (const q of [0.2, 0.28]) cordon.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.44, 0.42, 0.28], [0.34, 0.3 - q * 0.3, 0.42], [0.12, 0.26 - q * 0.4, 0.46], [0, 0.34 - q * 0.2, 0.42]].map((p) => V(...p))), 20, 0.022, 6)); pon(junta(cordon), "#ffc93c", 0.01);
  },
  magellan_ala(pon) { // las alas de murciélago de su traje
    const l = [], h = []; for (const s of [-1, 1]) { const P0 = V(s * 0.2, 0.42, -0.34), codo = V(s * 1.0, 1.3, -0.5), punta = V(s * 2.0, 1.72, -0.44), dedos = [V(s * 2.0, 1.72, -0.44), V(s * 1.94, 0.56, -0.5), V(s * 1.36, -0.1, -0.5), V(s * 0.72, -0.24, -0.44)], pos = [], tri = (a, b, c) => pos.push(...a.toArray(), ...b.toArray(), ...c.toArray());
      for (let i = 0; i < 3; i++) { const A = dedos[i], B = dedos[i + 1], n = 7; for (let k = 0; k < n; k++) { const q = (u) => A.clone().lerp(B, u).lerp(codo, Math.sin(u * Math.PI) * 0.24); tri(codo, q(k / n), q((k + 1) / n)); } } { const A = dedos[3], n = 6, q = (u) => A.clone().lerp(P0, u).lerp(codo, Math.sin(u * Math.PI) * 0.16); for (let k = 0; k < n; k++) tri(codo, q(k / n), q((k + 1) / n)); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); l.push(g); const hueso = (a, b, r) => { const d = b.clone().sub(a), L = d.length(); h.push(new THREE.CylinderGeometry(r * 0.35, r, L, 8).translate(0, L / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate(a.x, a.y, a.z)); }; hueso(P0, codo, 0.075); hueso(codo, punta, 0.06); for (const d of dedos.slice(1)) hueso(codo, d, 0.045); h.push(mechon(codo.toArray(), [codo.x, codo.y + 0.16, codo.z], [codo.x + s * 0.1, codo.y + 0.34, codo.z], 0.06, 0.8, 0.8)); }
    pon(junta(l), "#4a3440", 0); pon(junta(h), "#2b2733", 0.022);
  },
  magellan_guante(pon, s = 1) { // los guantes de vendas, azul claro, y la banda guinda con su escudo
    const d = (k) => [s * (0.36 + k * 0.72), 0.38 - k * 0.72], [x, y] = d(0.27); pon(new THREE.CapsuleGeometry(0.15, 0.14, 10, 22).rotateZ(s * 0.785).translate(x, y, 0), "#c9dcec", 0.026); pon(junta([0.17, 0.24, 0.31, 0.38].map((k) => { const [a, b] = d(k); return new THREE.TorusGeometry(0.15, 0.012, 6, 24).rotateX(Math.PI / 2).rotateZ(s * 0.785).translate(a, b, 0); })), "#7f98ad", 0); const [a, b] = d(0.06); pon(new THREE.CylinderGeometry(0.155, 0.155, 0.12, 24).rotateZ(s * 0.785).translate(a, b, 0), "#a32a38", 0.02); pon(new THREE.BoxGeometry(0.11, 0.09, 0.05).rotateZ(s * 0.785).translate(a, b, 0.15), "#ffc93c", 0.012);
  },
  magellan_guante_d(pon) { CODIGO.magellan_guante(pon, -1); },
  preso_gorra(pon) { // redonda y plana, con aros blancos y del color de quien juega: se le ve desde cualquier lado
    const t = -0.16, at = (g) => g.translate(0, -1.4, 0).rotateX(t).rotateZ(0.05).translate(0, 1.4, 0), aro = (y, h) => new THREE.CylinderGeometry(0.626 - (y + h) * 0.05, 0.626 - y * 0.05, h, 44, 1, true).scale(1.07, 1, 0.96).translate(0, 1.33 + y + h / 2, -0.04);
    pon(at(junta([aro(0, 0.1), aro(0.2, 0.09)])), "jugador", 0.028); pon(at(aro(0.1, 0.1)), "#fffaf0", 0.028); pon(at(new THREE.SphereGeometry(0.612, 44, 12, 0, 6.2832, 0, Math.PI / 2).scale(1.065, 0.2, 0.955).translate(0, 1.62, -0.04)), "#fffaf0", 0.03);
  },
  preso_grillete(pon, s = 1) { // el grillete y un pedazo de cadena rota
    const d = (k) => [s * (0.36 + k * 0.72), 0.38 - k * 0.72], [x, y] = d(0.3); pon(new THREE.CylinderGeometry(0.158, 0.158, 0.11, 24).rotateZ(s * 0.785).translate(x, y, 0), "#aab4c2", 0.022); pon(junta([0, 1].map((i) => new THREE.TorusGeometry(0.056, 0.021, 8, 18).rotateY(i ? 1.4 : 0.1).translate(x + s * 0.02, y - 0.17 - i * 0.085, 0.09))), "#8b96a6", 0.014);
  },
  preso_grillete_d(pon) { CODIGO.preso_grillete(pon, -1); },
  // ---------- Boxeo pirata ----------
  luffy_afro(pon) { // enorme, redondo y esponjado; deja libre la cara
    const bolas = [new THREE.SphereGeometry(1, 40, 28).scale(0.84, 0.72, 0.72).translate(0, 1.62, -0.18)], brillo = [], n = 74;
    for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996, px = Math.cos(a) * r * 0.83, py = 1.62 + y * 0.71, pz = -0.18 + Math.sin(a) * r * 0.71; if ((pz > 0.1 && py < 1.52) || py < 1.0) continue; bolas.push(new THREE.SphereGeometry(0.2 + (i % 3) * 0.018, 14, 10).translate(px, py, pz)); }
    for (const [x, y, z, k] of [[-0.42, 2.12, 0.42, 0.2], [-0.05, 2.24, 0.42, 0.24], [0.36, 2.14, 0.42, 0.18], [-0.66, 1.84, 0.36, 0.15]]) brillo.push(new THREE.TorusGeometry(k * 0.62, 0.024, 6, 12, 1.7).rotateZ(0.7).rotateX(-0.45).translate(x, y, z));
    pon(junta(bolas), "#2b2733", 0.032); pon(junta(brillo), "#5b566b", 0);
    pon(junta([new THREE.TorusGeometry(1, 0.075, 10, 48).rotateX(Math.PI / 2).scale(0.71, 1, 0.62).translate(0, 1.33, 0.0)]), "jugador", 0.02); // la cinta de boxeador, de su color
  },
  box_cintura(pon) { // resorte ancho con su estrella y la tela de la cadera
    pon(new THREE.CylinderGeometry(0.37, 0.41, 0.15, 40, 1, true).scale(1, 1, 0.86).translate(0, 0.14, 0), "#fff6e6", 0.022); pon(new THREE.CylinderGeometry(0.41, 0.46, 0.2, 40, 1, true).scale(1, 1, 0.84).translate(0, -0.02, 0), "jugador", 0.022);
  },
  box_piernaL(pon) { pierna(pon, 1); }, box_piernaR(pon) { pierna(pon, -1); }, box_botaL(pon) { bota(pon, 1); }, box_botaR(pon) { bota(pon, -1); },
  box_campeon(pon) { // el del ganador: placa enorme con la cabeza de zorro
    pon(new THREE.CylinderGeometry(0.44, 0.46, 0.17, 44, 1, true).scale(1, 1, 0.88).translate(0, 0.13, 0), "#3a2a20", 0.02); const placa = (r, z) => new THREE.CylinderGeometry(r, r, 0.06, 28).rotateX(Math.PI / 2).translate(0, 0.13, z);
    pon(junta([placa(0.27, 0.42), ...[-1, 1].map((s) => new THREE.CylinderGeometry(0.12, 0.12, 0.05, 20).rotateX(Math.PI / 2).rotateY(s * 0.85).translate(s * 0.36, 0.13, 0.27))]), "#ffc93c", 0.022); pon(placa(0.2, 0.445), "#fff0b0", 0);
    const cara = new THREE.Shape(); [[-0.13, 0.15], [-0.03, 0.07], [0.03, 0.07], [0.13, 0.15], [0.115, 0], [0, -0.12], [-0.115, 0]].forEach(([x, y], i) => cara[i ? "lineTo" : "moveTo"](x, y)); pon(new THREE.ExtrudeGeometry(cara, { depth: 0.02, bevelEnabled: false }).translate(0, 0.13, 0.475), "#f08a3c", 0.01); pon(new THREE.SphereGeometry(0.035, 12, 10).translate(0, 0.04, 0.5), "#e8402f", 0.008);
  },
  // ---------- El hielo de Aokiji ----------
  pelo_aokiji(pon) { // negro, chino y largo hasta el cuello; la frente y las mejillas quedan libres
    const list = [liso(1.05, 0.09, 0.05)], b = (az, el, r, k = 1.055) => { const [x, y, z] = enCabeza(az, el, k); list.push(new THREE.SphereGeometry(r, 10, 8).translate(x, y + 0.02, z)); };
    for (let f = 0; f < 5; f++) { const n = [19, 18, 14, 10, 5][f], el = [2, 24, 45, 66, 83][f]; for (let i = 0; i < n; i++) b(f < 1 ? 74 + (i / (n - 1)) * 212 : f < 3 ? 60 + (i / (n - 1)) * 240 : (i / n) * 360 + f * 13, el, 0.108 + ((i * 7 + f) % 3) * 0.016); }
    for (const az of [-46, -30, -15, 0, 15, 30, 46]) b(az, 58 - Math.abs(az) * 0.2, 0.105); for (const [y, r, n, k] of [[0.93, 1.0, 13, 0.125], [0.77, 0.95, 12, 0.125], [0.62, 0.84, 10, 0.115]]) for (let i = 0; i < n; i++) { const a = ((84 + (i / (n - 1)) * 192) * Math.PI) / 180; list.push(new THREE.SphereGeometry(k + (i % 3) * 0.014, 10, 8).translate(Math.sin(a) * 0.68 * r, y, Math.cos(a) * 0.6 * r - 0.03)); }
    pon(junta(list), "#2b2a36", 0.026);
  },
  aokiji_antifaz(pon) { // el antifaz verde de dormir, subido en la frente: sale por delante del pelo
    const at = (u, v, k = 0) => { const a = u * 0.98, r = 1.04 - v * 0.07 + k; return V(Math.sin(a) * 0.69 * r, 1.455 + v, Math.cos(a) * 0.6 * r + 0.02); }, N = 34, M = 6, pos = [], idx = [];
    for (const k of [0.05, 0]) for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const u = (i / N) * 2 - 1, borde = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 5)), arriba = 0.15 * borde, abajo = -0.17 * borde * (1 - 0.42 * Math.exp(-((u * 5) ** 2))), h = Math.sin((j / M) * Math.PI) * 0.04 * borde; pos.push(...at(u, abajo + ((arriba - abajo) * j) / M, k ? k * borde * 0.6 + h : 0).toArray()); }
    for (const [o, f] of [[0, 1], [(N + 1) * (M + 1), 0]]) for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = o + i * (M + 1) + j, w = q + M + 1; f ? idx.push(q, w, q + 1, q + 1, w, w + 1) : idx.push(q, q + 1, w, q + 1, w + 1, w); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "#4fae74", 0.026);
    pon(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 15 }, (_, i) => { const a = 0.86 + (i / 14) * (6.28319 - 1.72), k = 1.09 + 0.06 * Math.sin((i / 14) * Math.PI); return V(Math.sin(a) * 0.69 * k, 1.455 - 0.05 * Math.sin((i / 14) * Math.PI), Math.cos(a) * 0.6 * k); })), 50, 0.035, 7), "#2f7f52", 0.014);
    pon(junta([-1, 1].map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => at(s * (0.2 + (i / 8) * 0.48), 0.01 - Math.sin((i / 8) * Math.PI) * 0.075, 0.075))), 16, 0.02, 6))), "#164a2d", 0); // dos ojos cerrados
  },
  aokiji_chaleco(pon) { // chaleco blanco cerrado con sus botones, el cuello de la camisa y la corbata amarilla
    const N = 40, M = 10, pos = [], idx = []; for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) { const k = i / M, a = (j / N) * 6.28319, frente = Math.max(0, Math.cos(a)) ** 3, r = 0.33 + 0.115 * Math.sin(k * 1.9), y = 0.5 - frente * 0.12 * (1 - k) - k * 0.47 - (frente > 0.5 ? 0.05 * k : 0); pos.push(Math.sin(a) * r, y, Math.cos(a) * r * 0.9 + 0.01); } for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * (N + 1) + j, w = q + N + 1; idx.push(q, w, q + 1, q + 1, w, w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "#ffffff", 0.022); pon(junta([0.24, 0.13].map((y) => new THREE.SphereGeometry(0.03, 10, 8).scale(1, 1, 0.5).translate(0.09, y, 0.415))), "#8fa3bd", 0.006);
    pon(junta([-1, 1].map((s) => new THREE.ConeGeometry(0.15, 0.23, 4).scale(1, 1, 0.34).rotateX(Math.PI).rotateZ(s * 0.5).translate(s * 0.13, 0.5, 0.325).toNonIndexed())), "#2b4674", 0.014); pon(junta([new THREE.OctahedronGeometry(0.078).scale(1.05, 0.85, 0.6).translate(0, 0.49, 0.385), new THREE.ConeGeometry(0.085, 0.24, 4).scale(1, 1, 0.42).rotateX(Math.PI).translate(0, 0.35, 0.405).toNonIndexed()]), "#ffd23a", 0.016);
  },
  camel_gorro(pon) { // la cabeza de Camel, del color de quien juega: ojos grandes, cejas y pico amarillos; se le ve también desde arriba
    const t = -0.3, k = 1.09, a = 1.4, gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], 0), y = HEAD[1] + Math.cos(a) * 0.6 * k, r = Math.sin(a) * k;
    pon(gira(new THREE.SphereGeometry(1, 44, 24, 0, 6.2832, 0, a).scale(0.69 * k, 0.66 * k, 0.6 * k).translate(0, HEAD[1], 0)), "jugador", 0.034); pon(gira(new THREE.TorusGeometry(1, 0.07, 10, 52).rotateX(Math.PI / 2).scale(0.69 * r, 1, 0.6 * r).translate(0, y, 0)), "#fffaf0", 0.022);
    const cara = (az, el, kk = 1.1) => { const [x, h, z] = enCabeza(az, el, kk); return [x, HEAD[1] + (h - HEAD[1]) * 1.2, z]; }, en = (g, az, el, kk) => { const p = cara(az, el, kk); return gira(g.rotateX(-0.82).rotateY((az * Math.PI) / 180).translate(...p)); };
    pon(junta([-1, 1].map((s) => en(new THREE.SphereGeometry(0.19, 22, 16).scale(1, 1.12, 0.42), s * 21, 47))), "#ffffff", 0.018); pon(junta([-1, 1].map((s) => en(new THREE.SphereGeometry(0.066, 14, 10).scale(1, 1.2, 0.6), s * 17, 47, 1.21))), "#14110f", 0);
    pon(en(new THREE.ConeGeometry(0.17, 0.42, 12).rotateX(Math.PI / 2 + 0.55).scale(1.25, 0.8, 1).translate(0, -0.02, 0.16), 0, 34, 1.08), "#ffb52a", 0.024); pon(junta([-1, 1].map((s) => en(new THREE.CapsuleGeometry(0.036, 0.2, 5, 10).rotateZ(Math.PI / 2 - s * 0.35).translate(0, 0.24, 0.03), s * 22, 48, 1.13))), "#ffd23a", 0.014);
    pon(gira(junta([-1, 0, 1].map((i) => mechon([i * 0.05, 1.7, -0.06], [i * 0.12, 1.92, -0.1], [i * 0.24, 1.98 - Math.abs(i) * 0.05, -0.24], 0.06)))), "jugador", 0.02); // su copetito
  },
  camel_pataL(pon) { pata(pon, 1); }, camel_pataR(pon) { pata(pon, -1); },
  // ---------- Los pájaros del sur: Cricket (como en sus cartas EB01-058 y OP08-108) y los cazadores de pájaros ----------
  pelo_cricket(pon) { // rubio, corto y de punta; en medio, la castaña
    const list = [casco(1.035)]; for (const [el, n, k, r] of [[20, 15, 1.13, 0.1], [40, 13, 1.17, 0.1], [58, 10, 1.2, 0.095]]) for (let i = 0; i < n; i++) { const az = el < 30 ? 66 + (i / (n - 1)) * 228 : (i / n) * 360 + el; list.push(mechon(enCabeza(az, el, 0.97), enCabeza(az, el + 5, 1.08), enCabeza(az, el + 12, k), r, 0.7, 0.8)); }
    for (const az of [-52, -34, -17, 0, 17, 34, 52]) list.push(mechon(enCabeza(az, 38, 0.97), enCabeza(az, 48, 1.12), enCabeza(az * 1.05, 62, 1.24), 0.1, 0.7, 0.8)); for (const s of [-1, 1]) list.push(mechon(enCabeza(s * 74, 8, 0.99), enCabeza(s * 74, -4, 1.06), enCabeza(s * 72, -18, 1.03), 0.075, 0.5)); pon(junta(list), "#ffd23f", 0.024);
  },
  cricket_castana(pon) { // la castaña de los Montblanc, bien plantada
    const p = [[0, 1.55], [0.25, 1.55], [0.31, 1.62], [0.32, 1.72], [0.26, 1.85], [0.14, 1.95], [0.05, 2.03], [0, 2.1]], g = new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 30).scale(1, 1, 0.95); pon(g, "#7a3f1c", 0.028); pon(new THREE.LatheGeometry([[0, 1.545], [0.26, 1.545], [0.325, 1.62], [0.327, 1.66], [0.3, 1.665]].map(([x, y]) => new THREE.Vector2(x, y)), 30).scale(1, 1, 0.95), "#e8bf85", 0.012); pon(new THREE.SphereGeometry(0.06, 10, 8).scale(0.55, 1.5, 0.4).rotateZ(0.4).translate(-0.12, 1.83, 0.235), "#c98a55", 0);
  },
  cricket_soga(pon) { // la faja roja con manchas y su soga gruesa amarrada enfrente
    const Y0 = 0.035; pon(new THREE.CylinderGeometry(0.335, 0.36, 0.17, 30, 1, true).scale(1, 1, 0.9).translate(0, Y0 + 0.06, 0), "#c9342c", 0.022); pon(junta(Array.from({ length: 13 }, (_, i) => { const a = (i / 13) * 6.28319; return new THREE.SphereGeometry(0.04, 9, 7).scale(1, 0.8, 0.35).rotateY(a).translate(Math.sin(a) * 0.352, Y0 + 0.06 + (i % 2 ? 0.035 : -0.03), Math.cos(a) * 0.317); })), "#231a20", 0);
    const l = []; for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.28319; l.push(new THREE.CapsuleGeometry(0.05, 0.075, 5, 9).rotateZ(0.75).rotateY(a).translate(Math.sin(a) * 0.385, Y0 - 0.055, Math.cos(a) * 0.35)); } l.push(new THREE.SphereGeometry(0.09, 14, 10).translate(0.1, Y0 - 0.05, 0.4)); for (const [x, n] of [[0.05, 4], [0.17, 5]]) for (let i = 0; i < n; i++) l.push(new THREE.CapsuleGeometry(0.038, 0.05, 5, 8).rotateZ(i % 2 ? 0.6 : -0.6).translate(x + i * 0.012, Y0 - 0.13 - i * 0.07, 0.41 + i * 0.006)); pon(junta(l), "#e6c98d", 0.018);
  },
  nido_gorro(pon) { // un nido de ramitas en la cabeza (ahí se sienta el pájaro) con su cinta del color de quien juega
    const aro = (r, y, n, g0, c) => { const l = []; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28319 + g0, k = ((i * 7) % 5) * 0.012; l.push(new THREE.CapsuleGeometry(0.038, 0.25, 2, 5).rotateZ(Math.PI / 2 - 0.16 + ((i * 3) % 4) * 0.12).rotateY(a).translate(Math.sin(a) * (r + k) * 1.08, y + ((i * 5) % 4) * 0.012, Math.cos(a) * (r + k) * 0.95)); } pon(junta(l), c, 0.018); };
    pon(new THREE.SphereGeometry(1, 26, 8, 0, 6.2832, 0, 1.2).scale(0.72, 0.565, 0.625).translate(0, HEAD[1], 0), "jugador", 0.028); pon(new THREE.SphereGeometry(1, 16, 6).scale(0.44, 0.1, 0.4).translate(0, 1.66, 0), "#b9803f", 0.02); aro(0.45, 1.6, 15, 0, "#c98f4a"); aro(0.47, 1.68, 16, 0.2, "#e3b264"); aro(0.43, 1.755, 14, 0.1, "#c98f4a");
    for (const [s, c] of [[0.5, "#7ccc48"], [2.7, "#7ccc48"]]) pon(mechon([Math.sin(s) * 0.42, 1.68, Math.cos(s) * 0.4], [Math.sin(s) * 0.62, 1.82, Math.cos(s) * 0.58], [Math.sin(s) * 0.74, 1.74, Math.cos(s) * 0.7], 0.09, 0.25), c, 0.016); pon(new THREE.TorusGeometry(1, 0.055, 6, 32).rotateX(Math.PI / 2).scale(0.69, 1, 0.6).translate(0, 1.27, 0), "#fff3d8", 0.016);
  },
  // ---------- Trajes de una sola persona (TRAJES con `de`): diseños propios de Ohara, siempre los llevan puestos ----------
  verdu_casco(pon) { // Verdusaurio: casco de barro con pico, holán de lechuga y tres zanahorias de cuernos
    const t = -0.24, k = 1.1, a = 1.36, gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], 0), y = HEAD[1] + Math.cos(a) * 0.56 * k, r = Math.sin(a) * k;
    // El holán: un abanico ondulado atrás de la cabeza, en dos capas
    const holan = (R, z, onda, alto) => { const N = 96, M = 8, pos = [], idx = []; for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) { const q = -2.05 + (j / N) * 4.1, u = i / M, rr = 0.42 + (R - 0.42) * u + Math.sin(q * 9) * 0.045 * u * u; pos.push(Math.sin(q) * rr, HEAD[1] + 0.12 + Math.cos(q) * rr * alto, z - u * u * 0.16 + Math.sin(q * 18 + 1) * onda * u * u); } for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * (N + 1) + j, w = q + N + 1; idx.push(q, w, q + 1, q + 1, w, w + 1); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    pon(holan(1.04, -0.3, 0.06, 0.84), "#5fae3a", 0.03); pon(holan(0.89, -0.2, 0.05, 0.82), "#a5d95a", 0.024);
    pon(junta(Array.from({ length: 9 }, (_, i) => { const q = -1.6 + i * 0.4; return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.6, -0.22], [0.72, -0.235], [0.85, -0.28]].map(([d, z]) => V(Math.sin(q) * d, HEAD[1] + 0.12 + Math.cos(q) * d * 0.82, z + 0.03))), 10, 0.016, 6); })), "#e6f7b8", 0);
    pon(gira(new THREE.SphereGeometry(1, 44, 24, 0, 6.2832, 0, a).scale(0.69 * k, 0.56 * k, 0.6 * k).translate(0, HEAD[1], 0)), "#d98a4e", 0.034); pon(gira(new THREE.TorusGeometry(1, 0.066, 10, 52).rotateX(Math.PI / 2).scale(0.69 * r, 1, 0.6 * r).translate(0, y, 0)), "#b5652f", 0.022);
    pon(gira(junta([-28, -10, 10, 28].map((az, i) => new THREE.SphereGeometry(0.045, 10, 8).scale(1, 1, 0.5).rotateY((az * Math.PI) / 180).translate(...enCabeza(az, 62 - Math.abs(i - 1.5) * 4, k * 1.01))))), "#b5652f", 0);
    // Las zanahorias: dos en la frente y una chiquita al centro, cada una con sus hojas en la base
    const z = [], l = [], h = []; for (const [az, el, L, w, sx] of [[-36, 40, 0.46, 0.15, -1], [36, 40, 0.46, 0.15, 1], [0, 30, 0.3, 0.115, 0]]) {
      const p0 = V(...enCabeza(az, el, k * 0.98)), d = V(sx * 0.62, sx ? 0.9 : 0.55, sx ? 0.5 : 0.9).normalize(), qn = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), en = (g) => gira(g.applyQuaternion(qn).translate(p0.x, p0.y, p0.z));
      z.push(en(new THREE.LatheGeometry([[0, -0.04], [0.8, -0.02], [1, 0.1], [0.86, 0.38], [0.6, 0.68], [0.3, 0.92], [0.1, 1], [0, 1.01]].map(([x, u]) => new THREE.Vector2(x * w, u * L)), 22))); for (const u of [0.24, 0.46, 0.66]) l.push(en(new THREE.TorusGeometry(w * (1.03 - u * 0.62), 0.009, 6, 20, 2.2).rotateX(Math.PI / 2).rotateY(u * 7).translate(0, u * L, 0)));
      for (let i = 0; i < 6; i++) { const q = (i / 6) * 6.283; h.push(en(mechon([Math.sin(q) * w * 0.5, 0.0, Math.cos(q) * w * 0.5], [Math.sin(q) * w * 1.5, 0.12, Math.cos(q) * w * 1.5], [Math.sin(q) * w * 2.1, 0.02, Math.cos(q) * w * 2.1], 0.06, 0.4))); }
    } pon(junta(z), "#ff8a1f", 0.024); pon(junta(l), "#d9640c", 0); pon(junta(h), "#3f9a35", 0.014);
  },
  verdu_panza(pon) { // la pancita clara de su traje, con sus renglones
    pon(new THREE.SphereGeometry(1, 28, 20).scale(0.29, 0.31, 0.2).translate(0, 0.2, 0.225), "#f4f0c4", 0.018); pon(junta([0.32, 0.2, 0.08].map((y, i) => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(-0.2 - (i === 1 ? 0.03 : 0), y, 0.375 - (i === 1 ? 0.01 : 0)), V(0, y - 0.05, 0.5), V(0.2 + (i === 1 ? 0.03 : 0), y, 0.375 - (i === 1 ? 0.01 : 0))), 14, 0.011, 6))), "#b9c777", 0);
  },
  verdu_bufanda(pon) { // el paliacate de hortelano, del color de quien juega, con su rabanito
    pon(junta([new THREE.TorusGeometry(1, 0.1, 10, 44).rotateX(Math.PI / 2).scale(0.41, 1, 0.37).translate(0, 0.54, 0.01), mechon([0.02, 0.56, -0.36], [0.24, 0.5, -0.56], [0.4, 0.2, -0.58], 0.13, 0.35), mechon([-0.02, 0.56, -0.36], [-0.18, 0.46, -0.6], [-0.3, 0.08, -0.62], 0.13, 0.35)]), "jugador", 0.024);
    pon(new THREE.SphereGeometry(0.1, 18, 14).scale(1, 1.05, 0.9).translate(0, 0.46, 0.43), "#e8413a", 0.018); pon(new THREE.ConeGeometry(0.03, 0.1, 10).rotateX(Math.PI).translate(0, 0.33, 0.43), "#fff6e6", 0.01); pon(junta([-1, 0, 1].map((i) => mechon([0, 0.54, 0.43], [i * 0.06, 0.62, 0.47], [i * 0.13, 0.65 - Math.abs(i) * 0.03, 0.49], 0.04, 0.5))), "#3f9a35", 0.01);
  },
  verdu_cola(pon) { // la cola gorda, con hojitas paradas a lo largo
    const q = new THREE.CatmullRomCurve3([V(0, 0.06, -0.22), V(0.03, -0.12, -0.52), V(0.12, -0.2, -0.84), V(0.26, -0.08, -1.1), V(0.34, 0.12, -1.2)]), N = 26, M = 18, pos = [], idx = [], fr = q.computeFrenetFrames(N), p = V(0, 0, 0); for (let i = 0; i <= N; i++) { q.getPointAt(i / N, p); const w = 0.25 * (1 - (i / N) ** 1.35) + 0.012, n = fr.normals[i], b = fr.binormals[i]; for (let j = 0; j < M; j++) { const g = (j / M) * 6.28319, c = Math.cos(g) * w, s = Math.sin(g) * w; pos.push(p.x + n.x * c + b.x * s, p.y + n.y * c + b.y * s, p.z + n.z * c + b.z * s); } } for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const g = i * M + j, w = i * M + ((j + 1) % M); idx.push(g, w, g + M, w, w + M, g + M); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, "#6bbf48", 0.028); pon(junta([0.16, 0.36, 0.56, 0.76, 0.94].map((k) => { const o = q.getPointAt(k), r = 0.25 * (1 - k ** 1.35), L = 0.24 - k * 0.07; return mechon([o.x, o.y + r * 0.7, o.z], [o.x, o.y + r + L * 0.7, o.z + 0.02], [o.x + 0.02, o.y + r + L, o.z - 0.14], 0.085, 0.4); })), "jugador", 0.016);
  },
  verdu_mazo(pon) { // el mazo cruzado en la espalda: una zanahoria gigante con todo y hojas
    const en = (g) => g.rotateZ(-0.72).translate(0.02, 0.42, -0.46); pon(en(new THREE.LatheGeometry([[0, -0.78], [0.05, -0.74], [0.1, -0.5], [0.15, -0.2], [0.19, 0.12], [0.215, 0.36], [0.17, 0.48], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 26)), "#ff8a1f", 0.028); pon(en(junta([-0.42, -0.16, 0.08, 0.28].map((y, i) => new THREE.TorusGeometry(0.125 + (y + 0.42) * 0.125, 0.012, 6, 22, 2.4).rotateX(Math.PI / 2).rotateY(i * 2.1).translate(0, y, 0)))), "#d9640c", 0);
    pon(en(junta(Array.from({ length: 7 }, (_, i) => { const q = (i / 7) * 6.283, r = i ? 0.26 : 0.04; return mechon([Math.sin(q) * 0.05, 0.46, Math.cos(q) * 0.05], [Math.sin(q) * r * 0.5, 0.74, Math.cos(q) * r * 0.5], [Math.sin(q) * r * 1.2, 0.92 + (i % 2) * 0.08, Math.cos(q) * r * 1.0], 0.085, 0.5); }))), "#3f9a35", 0.018);
  },
  verdu_pataL(pon) { garra(pon, 1, "#6bbf48", "#fff6e6"); }, verdu_pataR(pon) { garra(pon, -1, "#6bbf48", "#fff6e6"); },
  cabra_pelo(pon) { // la cabra demonio: pelo negro y lanudo, con el fleco partido; las mejillas quedan libres
    const l = [liso(1.055, 0.085, 0.05)]; for (let f = 0; f < 3; f++) for (let i = 0; i < 11; i++) { const az = 92 + (176 * (i + (f % 2) * 0.5)) / 10.5, el = 26 - f * 26; l.push(mechon(enCabeza(az, el + 8, 0.98), enCabeza(az, el - 10, 1.2), enCabeza(az + (i % 2 ? 7 : -7), el - 30, 1.15), 0.14, 0.62, 0.75)); }
    for (const [a0, m, to, el] of [[-8, -18, -34, 30], [8, 18, 34, 30], [-26, -40, -54, 20], [26, 40, 54, 20], [0, 3, 5, 25]]) l.push(mechon(enCabeza(a0, 62, 1), enCabeza(m, 46, 1.14), enCabeza(to, el, 1.09), 0.125)); pon(junta(l), "#2a2830", 0.028);
  },
  cabra_cuernos(pon) { // enormes, de carnero: suben, se van para atrás y se enroscan a los lados; con sus anillos y sus orejas caídas
    const c = [], an = [], o = [], d = []; for (const s of [-1, 1]) {
      const P = [V(s * 0.2, 1.3, 0.12), V(s * 0.34, 1.52, 0.13)]; for (let i = 3; i <= 30; i++) { const u = i / 30, q = 1.95 - u * 6.6, R = 0.38 * (1 - u * 0.6); P.push(V(s * (0.46 + u * 0.56 + Math.sin(u * 3.1) * 0.14), 1.36 + Math.sin(q) * R - 0.02 + (1 - u) * 0.02, -0.1 - Math.cos(q) * R * 0.95)); }
      const q = new THREE.CatmullRomCurve3(P), N = 60, M = 16, pos = [], idx = [], fr = q.computeFrenetFrames(N), p = V(0, 0, 0), r = (k) => 0.165 * (1 - k ** 1.6) + 0.012 + (k < 0.86 ? Math.abs(Math.sin(k * 40)) * 0.012 : 0);
      for (let i = 0; i <= N; i++) { q.getPointAt(i / N, p); const w = r(i / N), n = fr.normals[i], b = fr.binormals[i]; for (let j = 0; j < M; j++) { const g = (j / M) * 6.28319, x = Math.cos(g) * w, y = Math.sin(g) * w; pos.push(p.x + n.x * x + b.x * y, p.y + n.y * x + b.y * y, p.z + n.z * x + b.z * y); } } for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const g = i * M + j, w = i * M + ((j + 1) % M); idx.push(g, w, g + M, w, w + M, g + M); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); c.push(g);
      for (const k of [0.2, 0.32]) an.push(new THREE.CylinderGeometry(r(k + 0.02) + 0.02, r(k - 0.02) + 0.02, 0.075, 24).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), q.getTangentAt(k))).translate(...q.getPointAt(k).toArray()));
      o.push(mechon([s * 0.62, 1.12, 0.04], [s * 0.96, 1.16, 0.08], [s * 1.2, 0.86, 0.1], 0.17, 0.42)); d.push(mechon([s * 0.72, 1.1, 0.1], [s * 0.96, 1.12, 0.145], [s * 1.12, 0.92, 0.15], 0.09, 0.3));
    } pon(junta(c), "#d9c49a", 0.028); pon(junta(an), "#ffc93c", 0.014); pon(junta(o), "#2a2830", 0.024); pon(junta(d), "#d9785a", 0);
  },
  cabra_llama(pon) { // la llama que flota entre los cuernos
    const f = (k, y, z) => new THREE.LatheGeometry([[0, 0], [0.13, 0.03], [0.19, 0.14], [0.155, 0.28], [0.075, 0.42], [0.02, 0.54], [0, 0.56]].map(([x, u]) => new THREE.Vector2(x * k, u * k)), 22).translate(0, y, z); pon(junta([f(0.8, 1.69, 0), f(0.34, 1.82, 0).translate(0.14, 0, 0), f(0.3, 1.79, 0).translate(-0.14, 0, 0)]), "#ff5a1f", 0.022); pon(f(0.54, 1.71, 0.09), "#ffb52a", 0); pon(f(0.3, 1.735, 0.145), "#fff1b0", 0);
  },
  cabra_barba(pon) { // la barbita de chivo
    pon(junta([[-0.1, -0.13, 0.62], [0, 0, 0.5], [0.1, 0.13, 0.62], [-0.05, -0.05, 0.55], [0.05, 0.05, 0.55]].map(([x, to, y]) => mechon([x, 0.67, 0.42], [x * 1.2, 0.58, 0.6], [to * 0.7, y - 0.17, 0.57], 0.075, 0.7))), "#2a2830", 0.02);
  },
  cabra_cuello(pon) { // el cuello de lana negra con su cencerro de oro
    pon(junta([...peluche(18, 0.44, 0.4, 0.52, 0.13), ...peluche(16, 0.36, 0.33, 0.61, 0.1)]), "#3a3742", 0.022); pon(new THREE.LatheGeometry([[0, 0.16], [0.06, 0.155], [0.085, 0.1], [0.1, 0], [0.13, -0.05], [0.12, -0.06], [0, -0.05]].map(([x, y]) => new THREE.Vector2(x, y)), 24).translate(0, 0.36, 0.53), "#ffc93c", 0.02); pon(new THREE.SphereGeometry(0.042, 12, 10).translate(0, 0.3, 0.53), "#8a5a16", 0.01);
  },
  cabra_ala(pon) { // alas rotas de demonio, chicas para no tapar a nadie
    CODIGO.magellan_ala((g, c, l) => pon(g.translate(0, -0.36, 0.3).scale(0.68, 0.68, 0.68).translate(0, 0.36, -0.34), c === "#4a3440" ? "#c4342a" : "#2a2830", l));
  },
  cabra_cola(pon) { // colita de chivo, parada
    pon(junta([-0.09, 0, 0.09].map((x) => mechon([x * 0.5, 0.0, -0.36], [x, 0.04, -0.62], [x * 1.8, 0.3, -0.72], 0.12, 0.7))), "#2a2830", 0.022);
  },
  cabra_lanaL(pon) { lana(pon, 1); }, cabra_lanaR(pon) { lana(pon, -1); },
  cabra_pezunaL(pon) { pezuna(pon, 1); }, cabra_pezunaR(pon) { pezuna(pon, -1); },
  // ---------- Las puertas de Enies Lobby: Blueno, la Familia Franky y los gigantes de la reja ----------
  pelo_blueno(pon) { // negro y liso, peinado en dos cuernos de toro (sin patillas: los lados acaban arriba de la oreja)
    const l = [liso(1.05, 0.085, 0.055)]; for (const [az, x] of [[100, 0], [124, 1], [150, 0], [180, 1], [-150, 0], [-124, 1], [-100, 0]]) l.push(mechon(enCabeza(az, 2, 0.98), enCabeza(az, -24, 1.13), enCabeza(az + (x ? 5 : -5), -42, 1.07), 0.17, 0.6));
    for (const [az, to, el] of [[-42, -58, 24], [-22, -32, 20], [0, 4, 19], [22, 34, 20], [42, 58, 24]]) l.push(mechon(enCabeza(az, 62, 0.99), enCabeza((az + to) / 2, 42, 1.12), enCabeza(to, el, 1.07), 0.14));
    for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V(s * 0.3, 1.46, -0.04), V(s * 0.74, 1.66, -0.02), V(s * 1.0, 1.98, 0.02), V(s * 0.82, 2.4, 0.06)]), N = 22, M = 16, pos = [], idx = [], f = c.computeFrenetFrames(N, false); for (let i = 0; i <= N; i++) { const k = i / N, q = c.getPoint(k), r = 0.27 * (1 - k ** 1.7) + 0.004; for (let j = 0; j < M; j++) { const a = (j / M) * 6.28319, u = f.normals[i], v = f.binormals[i]; pos.push(q.x + (u.x * Math.cos(a) + v.x * Math.sin(a)) * r, q.y + (u.y * Math.cos(a) + v.y * Math.sin(a)) * r, q.z + (u.z * Math.cos(a) + v.z * Math.sin(a)) * r); } } for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = i * M + j, w = i * M + ((j + 1) % M); idx.push(q, w, q + M, w, w + M, q + M); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); l.push(g); }
    pon(junta(l), "#26232e", 0.028);
  },
  blueno_guante(pon, s = 1) { pon(junta([new THREE.SphereGeometry(0.15, 20, 14).scale(1.1, 0.95, 0.9).translate(s * 0.66, 0.05, 0.01), new THREE.SphereGeometry(0.065, 12, 10).translate(s * 0.62, 0.17, 0.07)]), "#2c2933", 0.022); pon(new THREE.CylinderGeometry(0.105, 0.115, 0.07, 20).rotateZ(Math.PI / 2).translate(s * 0.53, 0.05, 0), "#fffdf6", 0.014); },
  blueno_guante_d(pon) { CODIGO.blueno_guante(pon, -1); },
  ariete_casco(pon) { // casco de hierro para romper puertas: la cúpula de su color, la visera alzada, la cresta con remaches y el tope al frente
    const k = 1.1, t = -0.2, gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], 0), y = HEAD[1] + Math.cos(1.42) * 0.54 * k, r = Math.sin(1.42) * k, hierro = "#aeb8c8", oscuro = "#76829a";
    pon(gira(new THREE.SphereGeometry(1, 44, 24, 0, 6.2832, 0, 1.42).scale(0.69 * k, 0.56 * k, 0.6 * k).translate(0, HEAD[1], 0)), "jugador", 0.034); pon(gira(new THREE.TorusGeometry(1, 0.085, 12, 56).rotateX(Math.PI / 2).scale(0.69 * r, 1, 0.6 * r).translate(0, y, 0)), hierro, 0.026);
    pon(gira(new THREE.TorusGeometry(0.6, 0.075, 10, 40, 2.9).scale(1, 0.56 * k / 0.6, 1).rotateY(Math.PI / 2).rotateX(0.12).translate(0, HEAD[1] + 0.02, 0)), hierro, 0.024); // la cresta
    const rem = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; rem.push(new THREE.SphereGeometry(0.042, 10, 8).translate(Math.sin(a) * 0.69 * r * 1.13, y, Math.cos(a) * 0.6 * r * 1.13)); } pon(gira(junta(rem)), "#f2c14a", 0.012);
    { const [, ty, tz] = enCabeza(0, 34, k), at = (g) => gira(g.rotateX(Math.PI / 2 - 0.5).translate(0, ty + 0.03, tz + 0.1)); pon(at(new THREE.CylinderGeometry(0.17, 0.22, 0.22, 26)), hierro, 0.026); pon(at(new THREE.CylinderGeometry(0.215, 0.19, 0.09, 26).translate(0, 0.14, 0)), oscuro, 0.022); pon(at(new THREE.SphereGeometry(0.12, 20, 10, 0, 6.2832, 0, 1.57).scale(1, 0.55, 1).translate(0, 0.18, 0)), "#f2c14a", 0.014); }
  },
  ariete_hombro(pon, s = 1) { const x = s * 0.35, y = 0.43; pon(new THREE.SphereGeometry(0.2, 24, 14, 0, 6.2832, 0, 1.75).scale(1.05, 0.95, 1.05).rotateZ(-s * 0.55).translate(x, y, 0), "#aeb8c8", 0.024); pon(junta([-0.11, 0.11].map((z) => new THREE.SphereGeometry(0.034, 10, 8).translate(x + s * 0.13, y + 0.13, z))), "#f2c14a", 0.01); },
  ariete_hombro_d(pon) { CODIGO.ariete_hombro(pon, -1); },
  oimo_gorra(pon) { // Oimo: gorro de cuero con orejeras, su plumero naranja y la barba trenzada bajo la barbilla (las mejillas, libres)
    const { gira, k } = (() => { const t = -0.26, kk = 1.08; return { k: kk, gira: (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], 0) }; })(); pon(gira(new THREE.SphereGeometry(1, 40, 22, 0, 6.2832, 0, 1.4).scale(0.69 * k, 0.56 * k, 0.6 * k).translate(0, HEAD[1], 0)), "#9a5b2c", 0.03); pon(gira(new THREE.TorusGeometry(1, 0.08, 10, 50).rotateX(Math.PI / 2).scale(0.69 * k * 0.98, 1, 0.6 * k * 0.98).translate(0, HEAD[1] + 0.09, 0)), "#f2c14a", 0.022);
    pon(junta([-1, 0, 1].map((i) => mechon([i * 0.06, 1.62, -0.12], [i * 0.3, 2.06, -0.14], [i * 0.62, 2.3 - Math.abs(i) * 0.24, -0.3], 0.2, 0.7))), "#f0812f", 0.026);
  },
  oimo_barba(pon) { pon(junta([-1, 0, 1].map((i) => mechon([i * 0.12, 0.64, 0.46], [i * 0.24, 0.42, 0.66], [i * 0.24, 0.06, 0.54], 0.16, 0.7)).concat([-1, 1].map((i) => mechon([i * 0.03, 0.9, 0.62], [i * 0.24, 0.86, 0.7], [i * 0.42, 0.72, 0.58], 0.075, 0.7)))), "#f0812f", 0.022); },
  kashii_casco(pon) { // Kashii: casco vikingo de hierro con sus dos cuernos
    const t = -0.24, k = 1.09, gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], 0); pon(gira(new THREE.SphereGeometry(1, 40, 22, 0, 6.2832, 0, 1.4).scale(0.69 * k, 0.58 * k, 0.6 * k).translate(0, HEAD[1], 0)), "#8792a8", 0.032); pon(gira(new THREE.TorusGeometry(1, 0.085, 10, 50).rotateX(Math.PI / 2).scale(0.69 * k * 0.98, 1, 0.6 * k * 0.98).translate(0, HEAD[1] + 0.09, 0)), "#f2c14a", 0.022);
    for (const s of [-1, 1]) { pon(new THREE.TorusGeometry(0.17, 0.05, 8, 24).rotateY(Math.PI / 2).rotateZ(s * 0.3).translate(s * 0.62, 1.42, -0.06), "#f2c14a", 0.018); pon(mechon([s * 0.56, 1.4, -0.06], [s * 1.12, 1.5, -0.06], [s * 1.12, 2.12, 0.02], 0.23, 0.95, 0.75), "#fff3d6", 0.026); }
  },
  kashii_barba(pon) { pon(junta([-2, -1, 0, 1, 2].map((i) => mechon([i * 0.1, 0.66 + Math.abs(i) * 0.02, 0.46 - Math.abs(i) * 0.03], [i * 0.2, 0.4, 0.68 - Math.abs(i) * 0.06], [i * 0.17, 0.12 + Math.abs(i) * 0.07, 0.58], 0.14, 0.7)).concat([-1, 1].map((i) => mechon([i * 0.03, 0.91, 0.62], [i * 0.26, 0.9, 0.7], [i * 0.48, 0.98, 0.56], 0.08, 0.7)))), "#2b2733", 0.022); },
  gigante_piel(pon) { pon(junta([...peluche(20, 0.42, 0.37, 0.54, 0.13), ...peluche(14, 0.37, 0.33, 0.44, 0.1)]), "#efe3c8", 0.022); },
  // ---------- Los muros de Pica: el ejecutivo de Doflamingo y los enanitos Tontatta ----------
  pica_pelo(pon) { // largo y ondulado, a los lados y atrás; en gris azulado (en la serie es lila y OBS lo borraría)
    const l = [casco(1.05)], b = []; for (const s of [-1, 1]) for (const [az, el, x, y, z] of [[64, 6, 0.78, 0.42, 0.2], [82, 4, 0.92, 0.3, 0.02], [102, 0, 0.88, 0.16, -0.22], [124, -4, 0.74, 0.02, -0.44], [150, -6, 0.46, -0.06, -0.62], [172, -6, 0.16, -0.12, -0.68]]) { const a = enCabeza(s * az, el, 0.98); l.push(mechon(a, [s * x * 1.2, (a[1] + y) / 2, z * 1.15], [s * x * 0.86, y, z], 0.17, 0.62)); if (az < 110) b.push(mechon(enCabeza(s * (az + 4), el - 6, 1.08), [s * x * 1.27, (a[1] + y) / 2, z * 1.2 + 0.05], [s * x * 0.95, y + 0.08, z + 0.05], 0.035, 0.5)); }
    pon(junta(l), "#8fa0bd", 0.028); pon(junta(b), "#c9d5e8", 0);
  },
  pica_casco(pon) { // el yelmo dorado: picos alrededor, la estrella de cuatro puntas y la espada de la baraja en lo alto
    const t = -0.24, gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], 0), k = 1.09, cap = new THREE.SphereGeometry(1, 40, 22, 0, 6.2832, 0, 1.36).scale(0.69 * k, 0.54 * k, 0.6 * k).translate(0, HEAD[1], 0), y = HEAD[1] + Math.cos(1.36) * 0.54 * k, r = Math.sin(1.36) * k;
    pon(gira(cap), "#f0b93a", 0.032); pon(gira(new THREE.TorusGeometry(1, 0.06, 10, 52).rotateX(Math.PI / 2).scale(0.69 * r, 1.1, 0.6 * r).translate(0, y, 0)), "#d1922a", 0.024);
    const picos = []; for (let i = 0; i < 11; i++) { const a = ((i + 0.5) / 11) * 6.2832; if (Math.cos(a) > 0.86) continue; picos.push(new THREE.ConeGeometry(0.075, 0.34, 10).translate(0, 0.17, 0).rotateX(Math.PI / 2 - 0.42).rotateY(a).translate(Math.sin(a) * 0.69 * r, y + 0.03, Math.cos(a) * 0.6 * r)); } pon(gira(junta(picos)), "#ffd766", 0.022);
    const e = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = Math.PI / 2 + (i / 8) * 6.2832, q = i % 2 ? 0.085 : i % 4 ? 0.36 : 0.3; e[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q); } e.closePath(); const [ex, ey, ez] = enCabeza(0, 42, k); pon(new THREE.ExtrudeGeometry(e, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 }).rotateX(-0.62).translate(ex, ey, ez), "#ffe07a", 0.02); pon(new THREE.SphereGeometry(0.06, 14, 10).translate(0, ey + 0.045, ez + 0.05), "#23305a", 0);
    pon(new THREE.CylinderGeometry(0.03, 0.04, 0.28, 10).translate(0, 1.78, -0.13), "#d1922a", 0.016); pon(new THREE.ExtrudeGeometry(ESPADA(0.2), { depth: 0.07, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 }).translate(0, 2.06, -0.165), "#ffd766", 0.022);
  },
  pica_cejas(pon) { pon(junta([-1, 1].map((s) => { const [x, y, z] = enCabeza(s * 24, 14.5, 1.04); return new THREE.CapsuleGeometry(0.052, 0.24, 6, 12).rotateZ(Math.PI / 2 + s * 0.42).rotateY(s * 0.4).translate(x, y, z); })), "#5c6b88", 0.016); },
  pica_hombro(pon, s = 1) { // sus hombros: dos bolas enormes con picos y la espada de la baraja tatuada
    const x = s * 0.47, y = 0.5; pon(new THREE.SphereGeometry(0.285, 28, 20).translate(x, y, 0), "#fffdf9", 0.03); pon(junta([[0.55, 0.62], [1.15, 0.2], [0.05, 0.98], [1.5, -0.35]].map(([a, b]) => { const d = V(Math.sin(a) * Math.cos(b) * s, Math.cos(a), Math.sin(-b) * Math.sin(a)).normalize(); return new THREE.ConeGeometry(0.072, 0.3, 10).translate(0, 0.38, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d)).translate(x, y, 0); })), "#e9dccb", 0.024);
    pon(new THREE.ExtrudeGeometry(ESPADA(0.12), { depth: 0.02, bevelEnabled: false }).translate(0, 0, 0.277).rotateY(s * 0.32).translate(x, y - 0.02, 0), "#23305a", 0);
  },
  pica_hombro_d(pon) { CODIGO.pica_hombro(pon, -1); },
  pica_pecho(pon) { // los tirantes de cuero, la argolla y las costillas doradas de su armadura
    const cinta = (s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.3, 0.5, -0.12), V(s * 0.3, 0.55, 0.12), V(s * 0.2, 0.42, 0.33), V(s * 0.08, 0.33, 0.385)]), 20, 0.05, 8); pon(junta([cinta(1), cinta(-1)]), "#6b4327", 0.018); pon(new THREE.TorusGeometry(0.075, 0.028, 8, 22).translate(0, 0.31, 0.4), "#ffd766", 0.018);
    const c = []; for (let i = 0; i < 4; i++) for (const s of [-1, 1]) c.push(new THREE.CapsuleGeometry(0.036, 0.13, 6, 12).rotateZ(Math.PI / 2 + s * 0.42).translate(s * 0.085, 0.235 - i * 0.075, 0.385 + Math.sin(i * 0.9) * 0.012)); pon(junta(c), "#f0b93a", 0.018);
  },
  pica_guante(pon, s = 1) { // el brazalete dorado y el guantote, azul noche
    const d = (k) => [s * (0.36 + k * 0.72), 0.38 - k * 0.72]; { const [x, y] = d(0.02); pon(new THREE.CylinderGeometry(0.165, 0.165, 0.085, 26).rotateZ(s * 0.785).translate(x, y, 0), "#f0b93a", 0.02); } const [x, y] = d(0.27), [a, b] = d(0.4); pon(new THREE.CapsuleGeometry(0.165, 0.12, 10, 24).rotateZ(s * 0.785).translate(x, y, 0), "#2b3a6b", 0.028); pon(new THREE.SphereGeometry(0.205, 24, 18).translate(a, b, 0.01), "#2b3a6b", 0.028); pon(new THREE.TorusGeometry(0.17, 0.028, 8, 26).rotateX(Math.PI / 2).rotateZ(s * 0.785).translate(...d(0.14), 0), "#435594", 0.014);
  },
  pica_bota(pon, s = 1) { pon(new THREE.SphereGeometry(1, 28, 20, 0, 6.2832, 0, 1.9).scale(0.215, 0.2, 0.31).translate(s * 0.2, -0.4, 0.07), "#f0b93a", 0.028); pon(new THREE.CylinderGeometry(0.19, 0.2, 0.14, 26).translate(s * 0.19, -0.2, 0), "#ffd766", 0.024); pon(new THREE.ConeGeometry(0.06, 0.2, 10).rotateX(1.15).translate(s * 0.2, -0.3, 0.36), "#ffe07a", 0.018); },
  pica_bota_d(pon) { CODIGO.pica_bota(pon, -1); },
  pica_guante_d(pon) { CODIGO.pica_guante(pon, -1); },
  tonta_pelo(pon) { pon(junta([88, 112, 138, 164, -170, -144, -118, -90].map((az, i) => mechon(enCabeza(az, 2, 0.98), enCabeza(az, -20, 1.17), enCabeza(az + (i % 2 ? 9 : -9), -44, 1.1), 0.15, 0.6))), "#7a4a2b", 0.026); },
  tonta_gorro(pon) { // el gorro puntiagudo de los Tontatta, de su color, con dos hojas en la punta y un girasol
    const t = -0.26, gira = (g) => g.translate(0, -HEAD[1], 0).rotateX(t).translate(0, HEAD[1], 0), k = 1.085, cap = new THREE.SphereGeometry(1, 30, 12, 0, 6.2832, 0, 1.42).scale(0.69 * k, 0.56 * k, 0.6 * k).translate(0, HEAD[1], 0), y = HEAD[1] + Math.cos(1.42) * 0.56 * k, r = Math.sin(1.42) * k; pon(gira(cap), "jugador", 0.032);
    pon(gira(mechon([0, 1.58, 0.02], [0, 2.06, 0], [0, 2.16, -0.44], 0.27, 1, 0.62)), "jugador", 0.03);
    pon(junta([-1, 1].map((s) => new THREE.SphereGeometry(1, 10, 7).scale(0.13, 0.03, 0.065).rotateZ(s * 0.5).rotateY(s * 0.7).translate(s * 0.11, 1.98, -0.8))), "#6fbf4a", 0.02); pon(gira(new THREE.TorusGeometry(1, 0.055, 8, 34).rotateX(Math.PI / 2).scale(0.69 * r, 1, 0.6 * r).translate(0, y, 0)), "#8a5a34", 0.024);
    const [x, h, z] = enCabeza(38, 36, 1.12), en = (g) => g.rotateX(-0.55).rotateY(0.65).translate(x, h, z); pon(en(junta(Array.from({ length: 10 }, (_, i) => new THREE.SphereGeometry(1, 7, 5).scale(0.075, 0.034, 0.025).translate(0.125, 0, 0).rotateZ(i * 0.6283)))), "#ffd23f", 0.014); pon(en(new THREE.SphereGeometry(0.082, 14, 10).scale(1, 1, 0.55)), "#5d3a20", 0.01);
  },
  tonta_nariz(pon) { pon(new THREE.ConeGeometry(0.085, 0.3, 16).rotateX(Math.PI / 2 - 0.12).translate(0, 1.03, 0.74), "#fdf6f0", 0.024); },
  tonta_cola(pon) { // la cola esponjada, con la punta de su color: se le ve desde arriba y desde atrás
    const c = new THREE.CatmullRomCurve3([V(0, 0.02, -0.3), V(0, 0.06, -0.62), V(0, 0.42, -0.86), V(0, 0.84, -0.8), V(0, 1.0, -0.98)]), hebra = (de, a) => Array.from({ length: 8 }, (_, i) => { const k = de + ((a - de) * i) / 7, r = 0.13 + 0.17 * Math.sin(Math.PI * Math.min(1, k * 0.86 + 0.06)); return new THREE.SphereGeometry(r, 12, 9).translate(...c.getPoint(k).toArray()); }); pon(junta(hebra(0, 0.62)), "#fff1d6", 0.026); pon(junta(hebra(0.7, 1)), "jugador", 0.026);
  },
  // ---------- El Gran Tesoro (póker): Gild Tesoro y el traje blanco de gala ----------
  pelo_tesoro(pon) { // verde claro, todo hacia atrás y levantado al frente; las mejillas quedan libres
    const list = [liso(1.06, 0.11, 0.08)]; for (const s of [-1, 1]) for (const [az, m, to, el] of [[6, 22, 46, 40], [28, 52, 80, 22], [56, 78, 102, 2], [82, 102, 124, -18]]) list.push(mechon(enCabeza(s * az, 62, 1), enCabeza(s * m, 54, 1.24), enCabeza(s * to, el, 1.1), 0.16));
    for (const [az, k] of [[-40, 1.26], [-24, 1.42], [-8, 1.56], [8, 1.6], [24, 1.44], [40, 1.28]]) list.push(mechon(enCabeza(az, 42, 1), enCabeza(az, 62, k), enCabeza(az * 1.5 + 180, 74, 1.2), 0.15, 0.8)); for (const az of [128, 154, 180, -154, -128]) list.push(mechon(enCabeza(az, 6, 1), enCabeza(az, -20, 1.24), enCabeza(az * 1.01, -46, 1.2), 0.18)); pon(junta(list), "#86d3a0", 0.028);
    const peina = (azs, color, r, alto) => pon(junta(azs.map((az) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[az, 34, 1.13], [az * 1.15, 50, alto - 0.05], [az * 1.5, 70, alto - 0.04], [180 - az * 0.9, 66, 1.19]].map(([x, e, k]) => V(...enCabeza(x, e, k)))), 20, r, 6))), color, 0);
    peina([-48, -31, -18, 0, 18, 31, 48], "#4f9e6c", 0.016, 1.34); peina([-25, -9, 9, 25], "#d3f6dc", 0.02, 1.38);
  },
  tesoro_aretes(pon) { for (const s of [-1, 1]) pon(new THREE.ExtrudeGeometry(ESTRELLA(0.15), { depth: 0.04, bevelEnabled: false }).translate(0, 0, -0.02).rotateY(s * 0.5).translate(s * 0.73, 0.83, 0.1), "#ffc93c", 0.018); },
  tesoro_solapa(pon) { // camisa negra, solapas azul noche con filo de oro, la estrella y las cadenas
    pon(junta([-1, 1].map((s) => new THREE.ConeGeometry(0.13, 0.22, 4).scale(1, 1, 0.34).rotateX(Math.PI).rotateZ(s * 0.6).translate(s * 0.12, 0.52, 0.34).toNonIndexed())), "#26222f", 0.014);
    pon(junta([-1, 1].map((s) => new THREE.ConeGeometry(0.18, 0.46, 4).scale(1, 1, 0.3).rotateX(Math.PI).rotateX(-0.2).rotateZ(s * 0.36).translate(s * 0.18, 0.4, 0.372).toNonIndexed())), "#26365c", 0.02);
    pon(junta([[0.2, 0.16, 0.42], [0.25, 0.24, 0.405]].map(([x, h, z]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-x, 0.53, z - 0.12), V(-x * 0.6, 0.53 - h * 0.75, z), V(0, 0.53 - h, z + 0.02), V(x * 0.6, 0.53 - h * 0.75, z), V(x, 0.53, z - 0.12)]), 24, 0.02, 8))), "#ffe08a", 0.01);
    pon(new THREE.ExtrudeGeometry(ESTRELLA(0.115), { depth: 0.035, bevelEnabled: false }).translate(0, 0.26, 0.43), "#ffc93c", 0.016);
  },
  tesoro_botones(pon) { pon(junta([-1, 1].flatMap((s) => [0.19, 0.06].map((y) => new THREE.SphereGeometry(0.036, 12, 8).scale(1, 1, 0.6).translate(s * 0.13, y, 0.425)))), "#26365c", 0.01); },
  gala_sombrero(pon) { // de ala corta, blanco, con la cinta ancha de su color y una estrella de oro
    const t = -0.16, copa = new THREE.SphereGeometry(1, 40, 26, 0, 6.2832, 0, 1.7), p = copa.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), hoyo = Math.max(0, y - 0.5) * Math.exp(-x * x * 10) * 0.5; p.setXYZ(i, x * 0.58 * (1 - Math.max(0, y) * 0.06), 1.44 + y * 0.5 - hoyo, z * 0.55); } copa.computeVertexNormals();
    pon(giraX(copa, t), "#fffdf6", 0.032); pon(giraX(ala(0.5, 0.86, 1.43, (a) => 0.13 * Math.sin(a) ** 2 - 0.03, 0.94), t), "#fffdf6", 0.028); pon(giraX(new THREE.CylinderGeometry(0.575, 0.6, 0.17, 44, 1, true).scale(1, 1, 0.95).translate(0, 1.53, 0), t), "jugador", 0.014);
    pon(giraX(new THREE.ExtrudeGeometry(ESTRELLA(0.1), { depth: 0.03, bevelEnabled: false }).rotateY(0.75).translate(0.41, 1.53, 0.41), t), "#ffc93c", 0.014);
  },
  // ---------- El Nervioso: Basil Hawkins ----------
  hawkins_pelo(pon) { CODIGO.imu_pelo((g, c, l) => pon(g, c === "#243145" ? "#f0d48a" : "#fff3cc", l)); },
  hawkins_melena(pon) { CODIGO.imu_melena((g, c, l) => pon(g, "#f0d48a", l)); },
  hawkins_paja(pon) { // los hombros de paja y la cruz en el pecho
    const l = []; for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const a = -0.9 + i * 0.3, x = Math.cos(a) * 0.1; l.push(mechon([s * (0.3 + x), 0.56 - Math.abs(a) * 0.03, Math.sin(a) * 0.26], [s * (0.56 + x), 0.56, Math.sin(a) * 0.4], [s * (0.68 + (i % 2) * 0.05), 0.28 - (i % 3) * 0.05, Math.sin(a) * 0.5], 0.06, 0.5)); } pon(junta(l), "#e2b85a", 0.016);
    pon(new THREE.TorusGeometry(0.34, 0.05, 8, 40).rotateX(Math.PI / 2).scale(1, 1, 0.9).translate(0, 0.55, 0.02), "#c99a3c", 0.014); pon(junta([new THREE.BoxGeometry(0.07, 0.3, 0.04).translate(0, 0.28, 0.43), new THREE.BoxGeometry(0.2, 0.07, 0.04).translate(0, 0.34, 0.43)]), "#ffd45a", 0.014);
  },
  gala_mono(pon) { // las solapas blancas, el moño de su color y el pañuelito
    pon(junta([-1, 1].map((s) => new THREE.ConeGeometry(0.16, 0.42, 4).scale(1, 1, 0.3).rotateX(Math.PI).rotateX(-0.2).rotateZ(s * 0.4).translate(s * 0.2, 0.4, 0.365).toNonIndexed())), "#fffdf6", 0.018);
    pon(junta([-1, 1].map((s) => new THREE.ConeGeometry(0.115, 0.19, 4).scale(1, 1, 0.5).rotateZ(s * Math.PI / 2).translate(s * 0.105, 0.5, 0.41).toNonIndexed()).concat(new THREE.SphereGeometry(0.052, 12, 10).translate(0, 0.5, 0.43))), "jugador", 0.018);
    pon(new THREE.ConeGeometry(0.06, 0.1, 3).scale(1, 1, 0.4).translate(0.29, 0.4, 0.41).toNonIndexed(), "jugador", 0.01);
  },
  // ---------- El ocho loco: Trafalgar Law y su tripulación ----------
  law_pelo(pon) { // negro y corto: sale por debajo del gorro, atrás y en la frente; las mejillas quedan libres
    const l = [casco(1.03)]; for (const az of [104, 126, 148, 170, -170, -148, -126, -104]) l.push(mechon(enCabeza(az, 2, 1), enCabeza(az, -22, 1.2), enCabeza(az * 1.03, -44, 1.2), 0.15)); for (const [az, to, el] of [[-40, -52, 20], [-22, -30, 24], [-5, -14, 21], [12, 20, 24], [30, 40, 22], [46, 58, 18]]) l.push(mechon(enCabeza(az, 52, 1), enCabeza(az, 38, 1.12), enCabeza(to, el, 1.07), 0.11, 0.6, 0.8)); pon(junta(l), "#2b2f42", 0.026);
  },
  law_gorro(pon) { // el gorro blanco y peludo con manchas, y su visera
    const t = -0.2, copa = new THREE.SphereGeometry(1, 44, 24, 0, 6.2832, 0, 1.72), p = copa.attributes.position, en = (a, h, k = 1) => { const r = Math.sqrt(Math.max(0, 1 - (h * 0.94) ** 2)); return [Math.sin(a) * r * 0.76 * k, 1.36 + h * 0.52 * k, Math.cos(a) * r * 0.69 * k - 0.05]; };
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.76, 1.36 + p.getY(i) * 0.52, p.getZ(i) * 0.69 - 0.05); copa.computeVertexNormals(); pon(giraX(copa, t), "#fffdf6", 0.032);
    pon(giraX(junta(Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * 6.28319; return new THREE.SphereGeometry(0.095, 12, 9).translate(Math.sin(a) * 0.72, 1.31 + (i % 2) * 0.02, Math.cos(a) * 0.65 - 0.05); })), t), "#fffdf6", 0.024); // la orilla de peluche
    const manchas = [[0.3, 0.3, 0.1], [-0.42, 0.26, 0.085], [0.95, 0.24, 0.1], [-1.05, 0.34, 0.1], [1.6, 0.3, 0.09], [-1.75, 0.22, 0.1], [2.3, 0.34, 0.1], [-2.45, 0.3, 0.09], [3.1, 0.24, 0.1], [0.0, 0.66, 0.07], [0.75, 0.62, 0.075], [-0.7, 0.66, 0.08], [1.9, 0.64, 0.075], [-1.9, 0.64, 0.08], [3.0, 0.62, 0.08]]; pon(giraX(junta(manchas.map(([a, h, r]) => { const [x, y, z] = en(a, h, 1.005), n = V(x, (y - 1.36) * 1.3, z + 0.05).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n); return new THREE.SphereGeometry(r, 12, 8).scale(1, 0.84, 0.2).applyQuaternion(q).translate(x, y, z); })), t), "#6a4630", 0);
    const g = new THREE.BufferGeometry(), N = 26, M = 5, pos = [], idx = []; for (const y of [0.02, -0.02]) for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const a = -1.05 + (i / N) * 2.1, k = j / M, r = 0.66 + k * 0.34 * Math.cos(a * 1.25) ** 0.6; pos.push(Math.sin(a) * r * 1.04, 1.29 + y - k * k * 0.1, Math.cos(a) * r - 0.05); } const w = (N + 1) * (M + 1); for (const [o, f] of [[0, 1], [w, 0]]) for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = o + i * (M + 1) + j, e = q + M + 1; f ? idx.push(q, q + 1, e, q + 1, e + 1, e) : idx.push(q, e, q + 1, q + 1, e, e + 1); } for (let i = 0; i < N; i++) { const q = i * (M + 1) + M, e = q + M + 1; idx.push(q, q + w, e, e, q + w, e + w); } g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(giraX(g, t), "#fffdf6", 0.024);
  },
  law_aretes(pon) { pon(junta([-1, 1].flatMap((s) => [0, 1].map((i) => new THREE.TorusGeometry(0.066, 0.02, 8, 20).rotateY(s * 0.9).translate(s * 0.705, 0.9 + i * 0.13, 0.13 - i * 0.02)))), "#ffc93c", 0.012); },
  /** La cara sonriente de los Piratas de Corazón, para el pecho. */
  corazon_cara(pon, color = "#262a3a", y0 = 0.3, k = 1) {
    const at = (g) => g.scale(k, k, 1).rotateX(-0.16).translate(0, y0, 0.425), palo = (a) => new THREE.BoxGeometry(0.035, 0.09, 0.02).translate(0, 0.14, 0).rotateZ(a); pon(at(junta([new THREE.TorusGeometry(0.105, 0.02, 8, 30), ...[0, 1, 2, 3, 4, 5].map((i) => palo((i / 6) * 6.28319 + 0.52)), ...[-1, 1].map((s) => new THREE.SphereGeometry(0.02, 10, 8).scale(1, 1.3, 0.5).translate(s * 0.036, 0.024, 0.004)), new THREE.TorusGeometry(0.052, 0.012, 6, 18, Math.PI).rotateZ(Math.PI).translate(0, -0.012, 0.004)])), color, 0);
  },
  law_pecho(pon) { // la sudadera amarilla con la cara de su bandera y las solapas del abrigo
    CODIGO.corazon_cara(pon, "#262a3a", 0.28, 1.05); pon(junta([-1, 1].map((s) => new THREE.ConeGeometry(0.17, 0.5, 4).scale(1, 1, 0.3).rotateX(Math.PI).rotateX(-0.16).rotateZ(s * 0.3).translate(s * 0.27, 0.37, 0.34).toNonIndexed())), "#2f3550", 0.02); pon(new THREE.TorusGeometry(0.31, 0.07, 10, 36).rotateX(Math.PI / 2 - 0.12).scale(1.04, 1, 0.92).translate(0, 0.56, 0.01), "#2f3550", 0.02);
  },
  law_kikoku(pon) { // Kikoku, su espada larguísima, cruzada en la espalda
    const at = (g) => g.rotateZ(0.72).translate(-0.02, 0.3, -0.5); pon(at(new THREE.CapsuleGeometry(0.065, 1.5, 8, 16).translate(0, -0.3, 0)), "#2b2f42", 0.022); pon(at(junta([-0.95, -0.6, -0.25, 0.1].flatMap((y) => [new THREE.BoxGeometry(0.11, 0.035, 0.15).translate(0, y, 0), new THREE.BoxGeometry(0.035, 0.12, 0.15).translate(0, y, 0)]))), "#fffdf6", 0); pon(at(new THREE.CapsuleGeometry(0.058, 0.34, 8, 14).translate(0, 0.78, 0)), "#c8303c", 0.02); pon(at(junta(Array.from({ length: 9 }, (_, i) => new THREE.SphereGeometry(0.06, 9, 7).translate(Math.sin(i * 0.698) * 0.11, 0.53, Math.cos(i * 0.698) * 0.11)))), "#fffdf6", 0.016);
  },
  corazon_gorra(pon) { // la gorra de su color, con orejeras, pompón y su visera: se le ve desde arriba
    const t = -0.3, k = 1.13, cap = new THREE.SphereGeometry(1, 40, 20, 0, 6.2832, 0, 1.5).scale(0.69 * k, 0.6 * k, 0.68 * k).translate(0, 1.16, -0.07); pon(giraX(cap, t), "jugador", 0.032); pon(giraX(new THREE.TorusGeometry(1, 0.075, 10, 50).rotateX(Math.PI / 2).scale(0.69 * k, 1, 0.68 * k).translate(0, 1.2, -0.07), t), "#fffaf0", 0.024); pon(giraX(new THREE.SphereGeometry(0.15, 18, 14).translate(0, 1.84, 0), t), "#fffaf0", 0.024);
    pon(giraX(ala(0.58, 0.96, 1.2, (a) => -0.1 * Math.max(0, Math.cos(a)), 0.98).applyMatrix4(new THREE.Matrix4().makeScale(0.82, 1, 1)), t), "jugador", 0.02); const c = []; CODIGO.corazon_cara((g) => c.push(g)); pon(giraX(junta(c).rotateX(0.16).translate(0, -0.3, -0.425).scale(1.25, 1.25, 1).rotateX(-0.5).translate(0, 1.5, 0.585), t), "#fffaf0", 0.008);
  },
  corazon_pecho(pon) { CODIGO.corazon_cara(pon, "#262a3a", 0.315, 0.92); pon(new THREE.TorusGeometry(0.33, 0.06, 10, 36).rotateX(Math.PI / 2 - 0.12).scale(1, 1, 0.92).translate(0, 0.55, 0.01), "jugador", 0.02); },
};
/** Una estrella de cinco picos. */
function ESTRELLA(r) { const f = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i / 10) * 6.28319, q = i % 2 ? r * 0.46 : r; f[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q); } f.closePath(); return f; }
/** La espada de la baraja (♠), el signo de Pica. `r` = medio ancho. */
function ESPADA(r) { const f = new THREE.Shape(); f.moveTo(0, r * 1.25); f.bezierCurveTo(r * 0.25, r * 0.6, r, r * 0.35, r, -r * 0.2); f.bezierCurveTo(r, -r * 0.75, r * 0.3, -r * 0.7, r * 0.14, -r * 0.35); f.lineTo(r * 0.36, -r * 1.05); f.lineTo(-r * 0.36, -r * 1.05); f.lineTo(-r * 0.14, -r * 0.35); f.bezierCurveTo(-r * 0.3, -r * 0.7, -r, -r * 0.75, -r, -r * 0.2); f.bezierCurveTo(-r, r * 0.35, -r * 0.25, r * 0.6, 0, r * 1.25); return f; }
/** Garra de dinosaurio: el pie redondo con tres uñas. */
function garra(pon, s, piel, una) { pon(new THREE.SphereGeometry(1, 24, 16).scale(0.215, 0.14, 0.27).rotateY(s * 0.1).translate(s * 0.3, -0.39, 0.07), piel, 0.026); pon(junta([-1, 0, 1].map((i) => new THREE.SphereGeometry(0.055, 12, 10).scale(1, 0.95, 1.4).translate(s * 0.3 + i * 0.115 + s * 0.02, -0.43, 0.3 - Math.abs(i) * 0.045))), una, 0.014); }
/** El tobillo lanudo de la cabra. */
function lana(pon, s) { pon(junta(peluche(12, 0.17, 0.18, -0.2, 0.09).map((g) => g.translate(s * 0.29, 0, 0))), "#3a3742", 0.02); }
/** El chongo de los luchadores: sube, se dobla hacia adelante y trae su lazo. */
function chongo(pon, k, lazo, pelo = "#2b2530") {
  const c = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 1.55, -0.3), V(0, 1.55 + 0.2 * k, -0.34), V(0, 1.55 + 0.27 * k, -0.18), V(0, 1.55 + 0.2 * k, 0.06 * k), V(0, 1.55 + 0.14 * k, 0.2 * k)]), 26, 0.105 * k, 14).scale(1.25, 1, 1);
  pon(junta([c, new THREE.SphereGeometry(0.105 * k, 14, 10).scale(1.45, 0.72, 0.75).translate(0, 1.55 + 0.14 * k, 0.2 * k), new THREE.SphereGeometry(0.105 * k, 14, 10).scale(1.25, 1, 1).translate(0, 1.55, -0.3)]), pelo, 0.026); pon(new THREE.TorusGeometry(0.128 * k, 0.036 * k, 8, 22).rotateX(Math.PI / 2 + 0.12).scale(1.15, 1, 1).translate(0, 1.55 + 0.09 * k, -0.33), lazo, 0.014);
}
/** El mawashi: la faja gruesa en dos vueltas, la tela de enfrente, los hilos que cuelgan y el nudo de atrás. */
function faja(pon, color, hilos) {
  pon(junta([[0.1, 0.45], [-0.015, 0.43]].map(([y, r]) => new THREE.TorusGeometry(r, 0.078, 12, 52).rotateX(Math.PI / 2).scale(1, 1.05, 0.87).translate(0, y, 0.015))), color, 0.024);
  pon(new THREE.CapsuleGeometry(0.115, 0.2, 5, 16).scale(1, 1, 0.55).rotateX(0.16).translate(0, -0.13, 0.36), color, 0.022); pon(new THREE.CapsuleGeometry(0.1, 0.18, 5, 14).scale(1, 1, 0.6).rotateX(-0.2).translate(0, -0.12, -0.34), color, 0.022);
  pon(junta([-3, -2, -1, 1, 2, 3].map((i) => new THREE.CapsuleGeometry(0.022, 0.2, 3, 8).rotateX(-0.12).rotateZ(i * 0.03).translate(i * 0.072, -0.15, 0.455 - Math.abs(i) * 0.012))), hilos, 0.012); pon(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.12, 14, 10).scale(1.05, 0.62, 0.7).rotateZ(s * 0.5).translate(s * 0.11, 0.12, -0.44))), color, 0.022);
}
/** La pezuña partida en dos, con su aro de oro. */
function pezuna(pon, s) { pon(new THREE.SphereGeometry(1, 20, 14).scale(0.2, 0.125, 0.262).rotateY(s * 0.1).translate(s * 0.3, -0.39, 0.07), "#1f1b1c", 0); pon(junta([-1, 1].map((i) => new THREE.SphereGeometry(1, 18, 14).scale(0.135, 0.15, 0.275).rotateY(i * 0.08).translate(s * 0.3 + i * 0.085, -0.385, 0.075))), "#4a4038", 0.024); pon(new THREE.TorusGeometry(0.185, 0.026, 8, 26).rotateX(Math.PI / 2).translate(s * 0.295, -0.275, 0.03), "#ffc93c", 0.012); }
/** Pata de pingüino, con sus tres dedos. */
function pata(pon, s) { pon(junta([new THREE.SphereGeometry(0.19, 18, 12).scale(1, 0.55, 1).translate(s * 0.3, -0.41, 0.03), ...[-1, 0, 1].map((i) => new THREE.SphereGeometry(0.1, 14, 10).scale(0.85, 0.62, 1.5).rotateY(i * 0.42).translate(s * 0.3 + i * 0.12, -0.44, 0.2 - Math.abs(i) * 0.03))]), "#ffa31f", 0.024); }
/** Una capa puesta en los hombros, abierta al frente y con la tela ondulada (`orilla` = el filo de abajo). */
function capaLarga(pon, color, orilla) {
  const N = 44, M = 16, pos = [], idx = [], at = (u, v, k = 0) => { const a = Math.PI + (u - 0.5) * 4.1, r = 0.4 + 0.33 * v ** 0.85 + Math.cos(a * 9) * 0.03 * v + k, y = 0.6 - v * 0.98 - 0.1 * Math.cos((u - 0.5) * Math.PI) * v; return [Math.sin(a) * r * 1.06, y, Math.cos(a) * r * 0.9 - 0.1 * v]; };
  for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) pos.push(...at(j / N, i / M)); for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const q = i * (N + 1) + j, w = q + N + 1; idx.push(q, w, q + 1, q + 1, w, w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); pon(g, color, 0.024); pon(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 41 }, (_, i) => V(...at(i / 40, 0.985, 0.004)))), 60, 0.022, 6), orilla, 0);
}
