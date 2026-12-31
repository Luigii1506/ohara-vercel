// Las dos armas de «Sogeking contra Van Augur», hechas con código: el Kabuto (el bastón vendado con su resortera verde) y el Senriku (el rifle larguísimo de Van Augur).
// Cada una apunta hacia +z y su origen es la mano que dispara. `mano` = dónde se agarra adelante · `punta` = de dónde sale el tiro · `tira(k)` = la liga: 1 estirada, 0 suelta.
import * as THREE from "three";
import { junta } from "../motor/ropa-codigo.js";
const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Un tubo entre dos puntos. */
const barra = (a, b, r0, r1 = r0, n = 14) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), n); g.translate(0, d.length() / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())).translate(a.x, a.y, a.z); return g; };

/** Varias piezas de colores en UNA malla (más su contorno): barato para el teléfono. `l` = [[geometría, color], …]. */
export function pinta(l) {
  const pos = [], nor = [], col = [], c = new THREE.Color(); for (const [g0, color] of l) { const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = g.attributes.normal; c.set(color); for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(c.r, c.g, c.b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); return g;
}
const tintas = new Map();
export function tinta(w, color = "#17131a") { const k = w + color; if (!tintas.has(k)) { const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normalize(normal) * ${w.toFixed(4)};`); }; m.customProgramCacheKey = () => `soge${w}`; tintas.set(k, m); } return tintas.get(k); }
let mat = null; export const colores = (grad) => (mat ??= new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad }));

/** El bastón va parado, un poco echado hacia enfrente; la U verde queda viendo al rival. */
function kabuto(grad, w, Z) {
  const g = new THREE.Group(), F = [0.27, 0.34], venda = [], u = new THREE.TorusGeometry(F[0], 0.062, 12, 26, PI).rotateZ(PI).translate(0, 0.12, Z), l = [[barra(V(0, -0.82, Z - 0.08), V(0, -0.16, Z), 0.05, 0.055), "#f4ecdc"]];
  for (let i = 0; i < 9; i++) venda.push(new THREE.TorusGeometry(0.056, 0.012, 6, 16).rotateX(PI / 2 + (i % 2 ? 0.3 : -0.3)).translate(0, -0.78 + i * 0.07, Z - 0.076 + i * 0.0085)); l.push([junta(venda), "#cfc3a8"], [new THREE.SphereGeometry(0.075, 14, 10).translate(0, -0.84, Z - 0.08), "#58a63c"], [junta([u, ...[-1, 1].map((s) => new THREE.CapsuleGeometry(0.066, 0.2, 8, 12).translate(s * F[0], 0.22, Z))]), "#58a63c"], [junta([-1, 1].map((s) => new THREE.SphereGeometry(0.092, 16, 12).scale(1, 0.75, 1).translate(s * F[0], F[1], Z))), "#a8d857"], [new THREE.CylinderGeometry(0.075, 0.062, 0.16, 16).translate(0, -0.15, Z), "#e8a72c"]);
  const m = new THREE.Mesh(pinta(l), colores(grad)); m.add(new THREE.Mesh(m.geometry, tinta(w))); g.add(m);
  const liga = [-1, 1].map(() => { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 7).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: "#5a2c1c" })); g.add(q); return q; }), bolsa = new THREE.Group(), estrella = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 1), new THREE.MeshBasicMaterial({ color: "#ffb02e" })), brasa = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), new THREE.MeshBasicMaterial({ color: "#fff3b0" })); bolsa.add(new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10).scale(1.3, 0.9, 0.5).translate(0, 0, -0.05), new THREE.MeshToonMaterial({ color: "#7a4424", gradientMap: grad })), estrella, brasa); g.add(bolsa);
  const a = V(), d = V(), arriba = V(0, 1, 0), me = { g, mano: V(0, -0.24, Z), punta: V(0, F[1], Z), agarra: V(0, 0.2, 0.02), tipo: "kabuto", tira(k, carga = true) { bolsa.position.set(0, mezcla(F[1], 0.2, k), mezcla(Z + 0.06, 0.1, k)); estrella.visible = brasa.visible = carga; estrella.rotation.y += 0.2; liga.forEach((q, i) => { a.set((i ? 1 : -1) * F[0], F[1], Z); d.copy(bolsa.position).sub(a); q.position.copy(a); q.scale.set(1, d.length(), 1); q.quaternion.setFromUnitVectors(arriba, d.normalize()); }); } }; me.tira(1); return me;
}
const mezcla = (a, b, k) => a + (b - a) * k;
function senriku(grad, w) {
  const g = new THREE.Group(), L = 2.05, l = [[junta([new THREE.BoxGeometry(0.105, 0.19, 0.42).translate(0, -0.09, -0.32), new THREE.CapsuleGeometry(0.066, 0.86, 8, 14).rotateX(PI / 2).scale(0.85, 1, 1).translate(0, -0.03, 0.46), new THREE.CapsuleGeometry(0.05, 0.2, 6, 12).rotateX(0.55).translate(0, -0.12, -0.05)]), "#8a4a24"], [new THREE.BoxGeometry(0.112, 0.21, 0.05).translate(0, -0.095, -0.54), "#d9a035"], [barra(V(0, 0.045, 0.05), V(0, 0.045, L), 0.046, 0.036), "#333a46"], [junta([0.42, 0.95, 1.45].map((z) => new THREE.CylinderGeometry(0.066, 0.066, 0.055, 16).rotateX(PI / 2).translate(0, 0.025, z))), "#d9a035"], [new THREE.CylinderGeometry(0.056, 0.05, 0.12, 16).rotateX(PI / 2).translate(0, 0.045, L), "#d9a035"], [barra(V(0, 0.19, 0.02), V(0, 0.19, 0.52), 0.052, 0.052), "#232833"], [junta([0.02, 0.52].map((z) => new THREE.CylinderGeometry(0.072, 0.072, 0.07, 18).rotateX(PI / 2).translate(0, 0.19, z))), "#d9a035"], [new THREE.CylinderGeometry(0.055, 0.055, 0.02, 18).rotateX(PI / 2).translate(0, 0.19, 0.565), "#1fb7ae"], [junta([0.12, 0.42].map((z) => new THREE.BoxGeometry(0.035, 0.1, 0.05).translate(0, 0.11, z))), "#333a46"], [new THREE.TorusGeometry(0.052, 0.013, 8, 16).rotateY(PI / 2).translate(0, -0.13, 0.08), "#d9a035"]];
  const m = new THREE.Mesh(pinta(l), colores(grad)); m.add(new THREE.Mesh(m.geometry, tinta(w))); g.add(m); const cerrojo = new THREE.Mesh(junta([barra(V(0, 0.06, 0), V(0.13, 0.04, 0), 0.016), new THREE.SphereGeometry(0.034, 10, 8).translate(0.14, 0.04, 0)]), new THREE.MeshToonMaterial({ color: "#d9a035", gradientMap: grad })); g.add(cerrojo);
  return { g, mano: V(0, -0.04, 0.72), punta: V(0, 0.045, L + 0.06), agarra: V(0, -0.1, 0), tipo: "senriku", tira(k) { cerrojo.position.z = 0.1 - 0.16 * (1 - k); } };
}
/** `i` 0 = Sogeking, 1 = Van Augur. `cerca` = la de tu propia mano (contorno más delgado). */
export const crearArma = (i, grad, cerca = false) => (i ? senriku : kabuto)(grad, cerca ? 0.007 : 0.022, cerca ? 0.92 : 0.6);
