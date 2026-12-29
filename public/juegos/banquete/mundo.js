// «La mesa de Luffy»: todo lo que se ve menos Ohara chan, hecho con código: el comedor del Sunny (ventanas al mar, cocina con vapor, bandera), la mesa, la comida, el chile, la campana,
// los tenedores, la carne del Rey Marino, la lumbre y los efectos.
//   acomoda(n, yo, ancho)   dónde va cada quien. Las reglas no traen posiciones: cada pantalla acomoda la mesa como mejor se vea (celular parado = mesa larga; acostado y computadora = ancha).
//   mundo.nueva() · mundo.pieza(...) · mundo.lista()   la comida se dibuja completa en cada cuadro (InstancedMesh): nunca se fabrica nada a media partida.
import * as THREE from "three";
import { calm } from "../motor/escena.js";

const INK = "#1b1016", PI = Math.PI, TAU = PI * 2, ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
let seedR = 71; const rnd = () => ((seedR = (seedR * 16807) % 2147483647) / 2147483647), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), azar = (a) => (Math.random() - 0.5) * 2 * a, C = (c) => new THREE.Color(c), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
function lienzo(w, h, draw) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function junta(list) {
  const pos = [], nor = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); return g;
}
/** Varias piezas de distinto color en una sola malla: [[geometría, color], …]. */
function pinta(list) { const g = junta(list.map((q) => q[0])), col = []; for (const [q, c] of list) { const k = C(c), n = q.index ? q.index.count : q.attributes.position.count; for (let i = 0; i < n; i++) col.push(k.r, k.g, k.b); } g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); return g; }
const cyl = (a, b, h, x, y, z, n = 20) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z), ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, n = 16) => new THREE.SphereGeometry(r, n, Math.round(n * 0.75)).scale(sx, sy, sz).translate(x, y, z), caja = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), torno = (pts, n = 32) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), n), dona = (r, w, x, y, z, n = 28) => new THREE.TorusGeometry(r, w, 8, n).rotateX(PI / 2).translate(x, y, z);

// ---------- Dónde va cada quien ----------
/** Lo alto de la mesa. */
export const ALTO = 0.66;
/** Cuántos van de cada lado y cuántos al fondo, según cuántos hay que acomodar (0 = entraste primero y todavía no llega nadie). */
const LARGA = { 0: [0, 0], 1: [0, 1], 2: [0, 2], 3: [1, 1], 4: [1, 2], 5: [2, 1], 6: [2, 2], 7: [3, 1], 8: [3, 2] }, ANCHA = { 0: [0, 0], 1: [0, 1], 2: [0, 2], 3: [0, 3], 4: [1, 2], 5: [1, 3], 6: [1, 4], 7: [1, 5], 8: [2, 4] };
/** `yo` = mi lugar (siempre abajo, al centro) o −1 si solo se mira: entonces nadie da la espalda. `ancho` = la pantalla es más ancha que alta. */
export function acomoda(n, yo, ancho) {
  const van = Array.from({ length: n }, (_, k) => (yo < 0 ? k : (yo + 1 + k) % n)).filter((i) => i !== yo), m = van.length, [lado, fondo] = yo < 0 && n === 2 ? [1, 0] : (ancho ? ANCHA : LARGA)[m], paso = ancho ? 1.92 : 1.86;
  const A = Math.max(fondo * paso * 0.5 + (lado ? 0.55 : 0.2), ancho ? 2.9 : 2.12), B = Math.max(ancho ? (yo < 0 ? 1.95 : 2.2) : yo < 0 ? 2.1 : 2.95, (lado * (yo < 0 ? 1.78 : 1.66) + (yo < 0 ? 0.9 : 2.5)) / 2 + 0.35), sitios = [];
  const pon = (i, x, z, ry, dx, dz, s = 1, c = 1) => (sitios[i] = { i, x, z, ry, s: c, plato: { x: x + dx, z: z + dz, s }, propio: i === yo });
  const barra = ancho ? 1.72 : 2.2; let k = 0; const z0 = yo < 0 ? B - 0.95 : B - (lado > 2 ? 2.35 : 1.95), z1 = -B + (fondo ? 1.5 : 0.9), zl = (j) => (lado > 1 ? z0 + ((z1 - z0) * j) / (lado - 1) : yo < 0 ? z0 * 0.72 + z1 * 0.28 : (z0 + z1) / 2 + (ancho ? 0.1 : 0));
  for (let j = 0; j < lado; j++) pon(van[k++], -A - 0.5, zl(j), 0.95, 1.22, 0.06); for (let j = 0; j < fondo; j++) pon(van[k++], (j - (fondo - 1) / 2) * paso, -B - 0.5, 0, 0, 1.2); for (let j = lado - 1; j >= 0; j--) pon(van[k++], A + 0.5, zl(j), -0.95, -1.22, 0.06);
  if (yo >= 0) pon(yo, 0, B + (ancho ? 1.7 : 1.4), PI, 0, ancho ? -2.62 : -2.68, ancho ? 1.6 : lado > 2 ? 1.75 : 1.95, 1.05);
  const abajo = yo < 0 ? B - 0.5 : B - (ancho ? 2.1 : 2.75), arriba = -B + 1.3, chile = ancho ? { x: Math.min(A - 1.3, 1.75), z: (abajo + arriba) / 2 } : { x: 0, z: abajo - 0.25 }, rey = ancho ? { x: -0.1, z: (abajo + arriba) / 2, giro: 0 } : { x: 0, z: (abajo - 0.55 + arriba) / 2, giro: PI / 2 };
  return { n, yo, ancho, A, B, sitios, chile, rey, barra, sanji: V(0, 0.95, -B - barra - 1) };
}

// ---------- La comida ----------
const hueso = (r, x, y, z) => junta([ball(r, x, y + r * 0.62, z, 1, 1, 1, 10), ball(r, x, y - r * 0.62, z, 1, 1, 1, 10)]);
const triangulo = (() => { const s = new THREE.Shape(), p = many(3, (i) => [Math.sin((i / 3) * TAU) * 0.17, Math.cos((i / 3) * TAU) * 0.17]); s.moveTo((p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2); for (let i = 1; i <= 3; i++) { const a = p[i % 3], b = p[(i + 1) % 3]; s.quadraticCurveTo(a[0] * 1.25, a[1] * 1.25, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.045, bevelThickness: 0.045, bevelSegments: 3, curveSegments: 8 }).translate(0, 0.02, -0.06); })();
/** Cada antojo mide ~0.36 y su origen está abajo al centro. */
const COMIDA = {
  onigiri: pinta([[triangulo.clone().rotateX(-0.5).translate(0, 0.17, 0), "#fffdf4"], [caja(0.17, 0.15, 0.225, 0, 0.055, 0).rotateX(-0.5).translate(0, 0.02, 0.02), "#26352f"]]),
  takoyaki: pinta([[ball(0.18, 0, 0.17, 0), "#d98a3d"], [ball(0.165, 0, 0.215, 0, 1, 0.84, 1), "#7a2f17"], [junta(many(6, (i) => ball(0.026, Math.cos(i * 2.4) * 0.08, 0.345 - (i % 3) * 0.012, Math.sin(i * 2.4) * 0.08, 1, 0.6, 1, 6))), "#8fd457"]]),
  camaron: pinta([[new THREE.CapsuleGeometry(0.1, 0.26, 5, 14).rotateZ(PI / 2 - 0.35).translate(-0.02, 0.15, 0), "#f4b23c"], [junta(many(7, (i) => ball(0.045, -0.16 + i * 0.05, 0.12 + (i % 2) * 0.12 + i * 0.012, (i % 3 - 1) * 0.07, 1, 1, 1, 7))), "#ffd77a"], [junta([new THREE.ConeGeometry(0.075, 0.17, 8).scale(1, 1, 0.5).rotateZ(-1.0).translate(0.23, 0.27, 0.03), new THREE.ConeGeometry(0.075, 0.17, 8).scale(1, 1, 0.5).rotateZ(-1.7).translate(0.25, 0.2, -0.02)]), "#f0503c"]]),
  hamburguesa: pinta([[cyl(0.18, 0.165, 0.08, 0, 0.04, 0), "#e39a42"], [cyl(0.205, 0.205, 0.035, 0, 0.1, 0, 11), "#7cc84a"], [cyl(0.19, 0.19, 0.06, 0, 0.145, 0), "#7b3a20"], [cyl(0.2, 0.2, 0.026, 0, 0.187, 0, 4), "#ffc83a"], [ball(0.185, 0, 0.2, 0, 1, 0.72, 1), "#eda64b"], [junta(many(5, (i) => ball(0.017, Math.cos(i * 1.9) * 0.08, 0.322 - (i % 2) * 0.01, Math.sin(i * 1.9) * 0.08, 1.4, 0.7, 1, 6))), "#fff3cf"]]),
  sushi: pinta([[ball(0.17, 0, 0.1, 0, 1.1, 0.62, 0.75), "#fffdf4"], [ball(0.185, 0, 0.17, 0, 1.15, 0.42, 0.72), "#ff8250"], [junta([-0.1, 0, 0.1].map((x) => caja(0.02, 0.02, 0.2, x, 0.245 - Math.abs(x) * 0.18, 0).rotateY(0.25))), "#ffd0b4"], [caja(0.075, 0.2, 0.27, 0, 0.13, 0), "#26352f"]]),
  mandarina: pinta([[ball(0.18, 0, 0.165, 0, 1.05, 0.94, 1.05), "#ff9a1f"], [cyl(0.014, 0.018, 0.06, 0, 0.345, 0, 6), "#6b4a24"], [ball(0.075, 0.07, 0.355, 0, 1.2, 0.25, 0.6, 10), "#4fb24a"]]),
  carne: pinta([[ball(0.33, 0, 0.3, 0, 1.12, 0.9, 0.95, 20), "#a34a23"], [ball(0.335, 0.02, 0.325, 0.02, 0.98, 0.82, 0.86, 20), "#c76330"], [ball(0.12, -0.1, 0.55, 0.08, 1.3, 0.4, 0.8, 12), "#e58a4c"], [junta([cyl(0.07, 0.07, 0.95, 0, 0, 0, 12).rotateZ(PI / 2).translate(0, 0.3, 0), hueso(0.095, -0.54, 0.3, 0), hueso(0.095, 0.54, 0.3, 0)]), "#fffaf0"]]),
};
export const ANTOJOS = ["onigiri", "takoyaki", "camaron", "hamburguesa", "sushi", "mandarina"];
/** Dónde va cada pieza en el plato, de abajo para arriba. */
const MONTON = many(12, (k) => { const [n, r, y, off] = k < 6 ? [6, 0.36, 0.07, 0] : k < 10 ? [4, 0.21, 0.31, 0.6] : [2, 0.1, 0.53, 0.3], i = k < 6 ? k : k < 10 ? k - 6 : k - 10, a = off + (((i * (n === 6 ? 5 : 3)) % n) / n) * TAU + (k % 3) * 0.12; return [Math.cos(a) * r, y, Math.sin(a) * r, k * 2.1]; });
/** Qué tan alto queda lo de arriba con `n` piezas. */
export const cima = (n) => (n <= 0 ? 0.08 : n <= 6 ? 0.36 : n <= 10 ? 0.58 : 0.78);

// ---------- Dibujos ----------
const bola = (x, color, k, off = 0) => { x.fillStyle = color; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + off, d = 62 * k; x.beginPath(); x.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, (34 + (i % 3) * 7) * k, 0, 7); x.fill(); } x.beginPath(); x.arc(128, 128, 72 * k, 0, 7); x.fill(); };
const pico = (x, n, R, r) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i * PI) / n, k = i % 2 ? r : R * (0.82 + ((i * 7) % 5) * 0.045); x.lineTo(128 + Math.cos(a) * k, 128 + Math.sin(a) * k); } x.closePath(); x.fill(); };
const doble = (a, b) => lienzo(256, 256, (x) => { bola(x, a, 1.02); x.save(); x.translate(-8, -12); bola(x, b, 0.84, 0.35); x.restore(); });
const gota = (x, k, color, dy = 0) => { x.fillStyle = color; x.beginPath(); x.moveTo(128, 18 + dy); x.bezierCurveTo(150, 92, 214 - 20 * (1 - k), 120, 210 - 30 * (1 - k), 178); x.bezierCurveTo(206, 236, 50, 236, 46 + 30 * (1 - k), 178); x.bezierCurveTo(42 + 20 * (1 - k), 120, 106, 92, 128, 18 + dy); x.fill(); };
const DIBUJOS = {
  aro: lienzo(256, 256, (x) => { x.strokeStyle = "#fff"; x.lineWidth = 17; x.beginPath(); x.arc(128, 128, 110, 0, 7); x.stroke(); }),
  nube: doble("#d8c9c0", "#ffffff"), vapor: doble("#ffffff", "#ffffff"), hollin: doble("#3b2c33", "#6f5a62"),
  pega: lienzo(256, 256, (x) => { x.fillStyle = INK; pico(x, 8, 126, 54); x.fillStyle = "#ffffff"; pico(x, 8, 112, 46); x.fillStyle = "#ffe04a"; pico(x, 8, 78, 32); }),
  patada: lienzo(256, 256, (x) => { x.fillStyle = INK; pico(x, 11, 126, 66); x.fillStyle = "#ff5a24"; pico(x, 11, 113, 57); x.fillStyle = "#ffd84a"; pico(x, 11, 80, 40); x.fillStyle = "#fffbe0"; pico(x, 11, 44, 22); }),
  llama: lienzo(256, 256, (x) => { gota(x, 1, "#e2261c"); x.save(); x.translate(128, 196); x.scale(0.72, 0.72); x.translate(-128, -188); gota(x, 1, "#ff8a1c"); x.restore(); x.save(); x.translate(128, 206); x.scale(0.42, 0.42); x.translate(-128, -188); gota(x, 1, "#ffe96a"); x.restore(); }),
  estrellita: lienzo(128, 128, (x) => { x.translate(64, 66); const p = (r) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -PI / 2 + (i * PI) / 5, k = i % 2 ? r * 0.46 : r; x.lineTo(Math.cos(a) * k, Math.sin(a) * k); } x.closePath(); x.fill(); }; x.fillStyle = INK; p(62); x.fillStyle = "#ffd83a"; p(46); }),
  migaja: lienzo(64, 64, (x) => { x.fillStyle = "#fff"; x.beginPath(); x.moveTo(30, 6); x.lineTo(56, 22); x.lineTo(46, 54); x.lineTo(14, 50); x.lineTo(8, 22); x.closePath(); x.fill(); }),
  baba: lienzo(128, 128, (x) => { x.scale(0.5, 0.5); gota(x, 1, "#4a86b8"); x.save(); x.translate(128, 140); x.scale(0.74, 0.74); x.translate(-128, -132); gota(x, 1, "#bfe8ff"); x.restore(); }),
  furia: lienzo(128, 128, (x) => { x.lineCap = x.lineJoin = "round"; const d = (w, c) => { x.lineWidth = w; x.strokeStyle = c; for (let i = 0; i < 4; i++) { x.save(); x.translate(64, 64); x.rotate((i * PI) / 2); x.beginPath(); x.moveTo(12, 44); x.quadraticCurveTo(12, 12, 44, 12); x.stroke(); x.restore(); } }; d(24, INK); d(12, "#ff3b2e"); }),
};
const emblema = lienzo(512, 512, (x) => { // la bandera del comedor: Ohara chan con sombrero de paja, cuchillo y tenedor cruzados
  x.fillStyle = "#1c1a26"; x.fillRect(0, 0, 512, 512); x.translate(256, 270); x.lineCap = x.lineJoin = "round";
  for (const s of [-1, 1]) { x.save(); x.rotate(s * 0.78); x.strokeStyle = "#f4f0e4"; x.lineWidth = 26; x.beginPath(); x.moveTo(0, 210); x.lineTo(0, -120); x.stroke(); x.fillStyle = "#f4f0e4"; if (s < 0) { for (const k of [-30, 0, 30]) x.fillRect(k - 8, -218, 16, 86); x.beginPath(); x.ellipse(0, -128, 40, 34, 0, 0, 7); x.fill(); } else { x.beginPath(); x.moveTo(-16, -110); x.lineTo(-16, -224); x.quadraticCurveTo(44, -190, 26, -110); x.closePath(); x.fill(); } x.restore(); }
  x.fillStyle = "#fff"; x.strokeStyle = "#1c1a26"; x.lineWidth = 12; x.beginPath(); x.ellipse(0, 20, 128, 108, 0, 0, 7); x.fill(); x.stroke(); x.fillStyle = "#1c1a26"; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 48, 18, 17, 30, 0, 0, 7); x.fill(); } x.fillStyle = "#dc333b"; x.beginPath(); x.arc(0, 58, 34, 0, PI); x.closePath(); x.fill(); x.lineWidth = 8; x.stroke();
  x.fillStyle = "#f5c23c"; x.lineWidth = 11; x.beginPath(); x.ellipse(0, -62, 172, 40, 0, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.moveTo(-98, -70); x.bezierCurveTo(-98, -190, 98, -190, 98, -70); x.closePath(); x.fill(); x.stroke(); x.strokeStyle = "#d8342c"; x.lineWidth = 26; x.beginPath(); x.moveTo(-93, -88); x.quadraticCurveTo(0, -62, 93, -88); x.stroke();
});

export function crearMundo(stage, colores) {
  const { scene, renderer, grad, time } = stage, toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra }), tinta = toon("#ffffff", { vertexColors: true });
  const lines = new Map(); function contorno(w) { if (!lines.has(w)) { const m = ink.clone(); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normal * ${w.toFixed(3)};`); }; m.customProgramCacheKey = () => `l${w}`; lines.set(w, m); } return lines.get(w); }
  const pon = (to, geo, mat, line = 0, shadow = true) => { const m = new THREE.Mesh(geo, typeof mat === "string" ? toon(mat) : mat); m.castShadow = shadow; m.receiveShadow = true; to.add(m); if (line) m.add(new THREE.Mesh(geo, contorno(line))); return m; };
  let sun, sea, sky, hemi; scene.traverse((o) => { if (o.isDirectionalLight) sun = o; if (o.isHemisphereLight) hemi = o; if (o.geometry?.parameters?.width === 560) sea = o; if (o.geometry?.parameters?.radius === 300) sky = o; }); sea.visible = sky.visible = false; scene.background = C("#3a2118");
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 }); scene.add(sun.target);
  sun.color.set("#fff0d2"); sun.intensity = 2.0; sun.position.set(-4.5, 13, 5.5); hemi.color.set("#fff6e6"); hemi.groundColor.set("#c79a86"); hemi.intensity = 2.05;

  // ---------- El comedor ----------
  const madera = (w, h, base, raya, tabla, vetas = 26) => lienzo(w, h, (x) => { x.fillStyle = base; x.fillRect(0, 0, w, h); for (let y = 0; y < h; y += tabla) { x.fillStyle = `rgba(${rnd() < 0.5 ? "255,220,170" : "60,20,5"},${0.05 + rnd() * 0.08})`; x.fillRect(0, y, w, tabla); x.strokeStyle = raya; for (let i = 0; i < vetas / 5; i++) { x.globalAlpha = 0.16 + rnd() * 0.18; x.lineWidth = 1.5 + rnd() * 2; const q = y + 6 + rnd() * (tabla - 12), a = rnd() * w; x.beginPath(); x.moveTo(a, q); x.quadraticCurveTo(a + 90, q + azar(5), a + 120 + rnd() * 160, q); x.stroke(); } x.globalAlpha = 1; x.fillStyle = "rgba(45,16,8,.62)"; x.fillRect(0, y, w, 4); const k = rnd() * w; x.fillRect(k, y, 4, tabla); x.fillStyle = "rgba(45,16,8,.5)"; for (const s of [-12, 12]) { x.beginPath(); x.arc(k + s, y + tabla / 2, 4, 0, 7); x.fill(); } } });
  const cuarto = new THREE.Group(); scene.add(cuarto);
  { const t = madera(1024, 1024, "#a5663a", "#6d3a1d", 128); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3.4, 3.4); const f = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-PI / 2), toon("#ffffff", { map: t })); f.receiveShadow = true; cuarto.add(f); }
  const pared = new THREE.Group(); cuarto.add(pared); // la pared del fondo: su z la pone `mesa`
  { const w = 30, t = lienzo(1024, 512, (x) => { x.fillStyle = "#f3dfb4"; x.fillRect(0, 0, 1024, 512); for (let i = 0; i < 1024; i += 64) { x.fillStyle = "rgba(214,176,112,.4)"; x.fillRect(i, 0, 30, 512); } }); t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 14).translate(0, 7, 0), toon("#ffffff", { map: t })); m.receiveShadow = true; pared.add(m);
    pon(pared, junta([caja(w, 1.5, 0.12, 0, 0.75, 0.04)]), "#4f8f7a", 0, false); pon(pared, junta([caja(w, 0.14, 0.24, 0, 1.55, 0.06), caja(w, 0.2, 0.2, 0, 5.2, 0.06)]), "#7a4322", 0.02, false); pon(pared, junta(many(24, (i) => caja(0.07, 1.3, 0.06, (i - 11.5) * 1.25, 0.8, 0.12))), "#3f7765", 0, false); }
  // Ventanas redondas: el mar pasa por afuera
  const uV = { t: time }; const vidrio = new THREE.ShaderMaterial({ uniforms: uV, vertexShader: "varying vec2 u;varying vec3 w;void main(){u=uv*2.-1.;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t;varying vec2 u;varying vec3 w;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    void main(){float m=sin(t*.8)*.09,y=u.y+m;vec3 c=mix(vec3(.74,.92,1.),vec3(.22,.6,.95),smoothstep(-.1,1.,y));vec2 k=vec2(w.x*1.1-t*.16,y*3.);c=mix(c,vec3(1.),smoothstep(.55,.62,n(k)*.7+n(k*2.3)*.3)*step(.05,y));float o=.02*sin(w.x*5.+t*2.);if(y<-.18+o){c=mix(vec3(.05,.42,.72),vec3(.14,.62,.84),smoothstep(-1.,-.2,y));c=mix(c,vec3(1.),smoothstep(.05,.0,abs(y+.2-o))*.9+smoothstep(.9,.97,sin(y*26.+sin(w.x*6.+t)*1.5))*.45);}gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` });
  for (const x of [-10.6, -7.4, -4.2, 4.2, 7.4, 10.6]) { const g = new THREE.Group(); g.position.set(x, 3.15, 0.05); pared.add(g); g.add(new THREE.Mesh(new THREE.CircleGeometry(0.86, 40), vidrio)); pon(g, new THREE.TorusGeometry(0.9, 0.13, 12, 44), "#d9a441", 0.025, false); pon(g, junta([caja(1.7, 0.06, 0.05, 0, 0, 0.03), caja(0.06, 1.7, 0.05, 0, 0, 0.03)]), "#b9832d", 0, false); pon(g, junta(many(8, (i) => ball(0.05, Math.cos((i / 8) * TAU) * 0.9, Math.sin((i / 8) * TAU) * 0.9, 0.13, 1, 1, 0.6, 8))), "#8f6120", 0, false); }
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3, 14, 6).translate(0, 3.55, 0.16), toon("#ffffff", { map: emblema, side: THREE.DoubleSide })); m.receiveShadow = true; pared.add(m); m.userData.p = m.geometry.attributes.position.array.slice(); pared.userData.bandera = m; pon(pared, cyl(0.05, 0.05, 2.7, 0, 0, 0, 10).rotateZ(PI / 2).translate(0, 4.72, 0.18), "#d9a441", 0.02, false); }
  // La cocina de Sanji: barra, ollas que humean y sartenes colgadas
  const cocina = new THREE.Group(); cuarto.add(cocina); const ollas = [];
  { pon(cocina, caja(8.2, 1.42, 0.9, 0, 0.71, 0), "#8a4b28", 0.03); pon(cocina, junta(many(7, (i) => caja(1.0, 1.0, 0.06, (i - 3) * 1.15, 0.66, 0.46))), "#a75f35", 0.015, false); pon(cocina, junta(many(7, (i) => ball(0.05, (i - 3) * 1.15 + 0.36, 0.72, 0.51, 1, 1, 0.7, 8))), "#f0c14e", 0, false); pon(cocina, caja(8.5, 0.15, 1.12, 0, 1.48, 0.02), "#e8c793", 0.03);
    for (const [x, r, h, c] of [[-2.85, 0.42, 0.5, "#c9d2dc"], [-3.7, 0.3, 0.36, "#e0573f"], [2.75, 0.46, 0.42, "#e0573f"], [3.65, 0.3, 0.5, "#c9d2dc"]]) { const g = new THREE.Group(); g.position.set(x, 1.56, 0.05); cocina.add(g); pon(g, junta([cyl(r, r * 0.94, h, 0, h / 2, 0, 24), caja(r * 2.5, 0.07, 0.13, 0, h * 0.72, 0)]), c, 0.024); pon(g, cyl(r * 0.9, r * 0.9, 0.04, 0, h - 0.03, 0, 24), x < -3 || x > 3 ? "#f2a33a" : "#b5532c"); ollas.push(V(x, 1.56 + h, 0.05)); }
    const riel = new THREE.Group(); riel.position.set(0, 3.0, -0.35); cocina.add(riel); pon(riel, junta([-1, 1].map((s) => cyl(0.045, 0.045, 2.5, 0, 0, 0, 10).rotateZ(PI / 2).translate(s * 3.05, 0, 0))), "#b9832d", 0.015, false);
    for (const [x, tipo] of [[-4.0, 0], [-3.3, 1], [-2.6, 0], [-1.95, 2], [2.0, 1], [2.65, 2], [3.35, 0], [4.05, 1]]) { const g = new THREE.Group(); g.position.set(x, 0, 0); riel.add(g); if (tipo === 0) { pon(g, junta([caja(0.07, 0.55, 0.05, 0, -0.3, 0), cyl(0.3, 0.26, 0.09, 0, 0, 0, 24).rotateX(PI / 2).translate(0, -0.82, 0)]), "#4b4f5e", 0.018); } else if (tipo === 1) { pon(g, junta([cyl(0.015, 0.015, 0.3, 0, -0.15, 0, 6), ball(0.17, 0, -0.55, 0, 1, 1.5, 1)]), "#b0502c", 0.018); pon(g, cyl(0.05, 0.05, 0.16, 0, -0.86, 0, 8), "#fff6e2", 0.012); } else pon(g, junta(many(6, (i) => ball(0.085, i % 2 ? 0.07 : -0.07, -0.16 - i * 0.12, 0.02 * (i % 3), 1, 0.95, 1, 9))), "#fdf3df", 0.014); } }
  const barriles = new THREE.Group(); cuarto.add(barriles); const barril = (x, z, s = 1, tapa = true) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); barriles.add(g); pon(g, torno([[0.001, 0], [0.42, 0], [0.55, 0.35], [0.57, 0.6], [0.55, 0.85], [0.42, 1.2], [0.001, 1.2]], 24), "#a8622f", 0.026); pon(g, junta([dona(0.52, 0.035, 0, 0.26, 0), dona(0.52, 0.035, 0, 0.94, 0)]), "#4b4f5e"); if (!tapa) { const l = many(9, (i) => ball(0.17, Math.cos(i * 2.4) * 0.05 * i, 1.2 + (9 - i) * 0.02, Math.sin(i * 2.4) * 0.05 * i, 1, 1, 1, 10)); pon(g, junta(l), "#ff9a1f", 0.016); } };

  // ---------- La mesa ----------
  const mesa = new THREE.Group(); scene.add(mesa); let L = null; const bancos = [];
  const tablon = madera(1024, 1024, "#c98a4e", "#8a4d22", 146, 40), rr = (w, h, r) => { const s = new THREE.Shape(); s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); return s; };
  const manta = (w, d) => lienzo(512, Math.max(64, Math.round((512 * d) / w)), (x, W, H) => { const q = W / 14; x.fillStyle = "#fff7e8"; x.fillRect(0, 0, W, H); for (let i = 0; i < W / q; i++) for (let j = 0; j < H / q; j++) { const a = i % 2, b = j % 2; if (a || b) { x.fillStyle = a && b ? "#d6403a" : "rgba(214,64,58,.45)"; x.fillRect(i * q, j * q, q + 1, q + 1); } } x.strokeStyle = "#fff7e8"; x.lineWidth = 22; x.strokeRect(0, 0, W, H); x.strokeStyle = "#d6403a"; x.lineWidth = 8; x.strokeRect(14, 14, W - 28, H - 28); });
  function ponMesa(l) {
    L = l; for (const o of [...mesa.children]) { mesa.remove(o); o.traverse((q) => { q.geometry?.dispose(); if (q.material?.map && q.material.map !== tablon) q.material.map.dispose(); }); }
    const { A, B } = l, tapa = new THREE.ExtrudeGeometry(rr(A, B, 0.75), { depth: 0.16, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 14 }).rotateX(-PI / 2).translate(0, ALTO - 0.21, 0), uv = tapa.attributes.uv, p = tapa.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 5.2 + 0.5, p.getZ(i) / 5.2 + 0.5); tablon.wrapS = tablon.wrapT = THREE.RepeatWrapping;
    pon(mesa, tapa, toon("#ffffff", { map: tablon }), 0.035); pon(mesa, new THREE.ExtrudeGeometry(rr(A - 0.12, B - 0.12, 0.7), { depth: 0.12, bevelEnabled: false, curveSegments: 14 }).rotateX(-PI / 2).translate(0, ALTO - 0.36, 0), "#7a4322", 0.02); pon(mesa, junta([-1, 1].flatMap((a) => [-1, 1].map((b) => cyl(0.16, 0.12, ALTO - 0.3, a * (A - 0.7), (ALTO - 0.3) / 2, b * (B - 0.7), 14)))), "#7a4322", 0.02);
    const cw = l.ancho ? A - 0.75 : 0.62, cd = l.ancho ? 0.5 : B - 0.55, tela = new THREE.Mesh(new THREE.PlaneGeometry(cw * 2, cd * 2).rotateX(-PI / 2).translate(0, ALTO + 0.006, l.ancho ? l.rey.z : 0), toon("#ffffff", { map: manta(cw, cd) })); tela.receiveShadow = true; mesa.add(tela);
    pared.position.z = -B - l.barra - 2.55; cocina.position.z = -B - l.barra; barriles.clear(); for (const s of [-1, 1]) { barril(s * (A + 2.6), -B - 2.0, 1.1, s > 0); barril(s * (A + 3.9), -B - 1.7, 0.95, s < 0); barril(s * (A + 3.3), -B - 3.0, 1.2); }
    for (const b of bancos) b.visible = false; l.sitios.forEach((q, i) => { let b = bancos[i]; if (!b) { b = new THREE.Group(); pon(b, junta([cyl(0.36, 0.34, 0.1, 0, 0.13, 0, 20), cyl(0.1, 0.16, 0.12, 0, 0.05, 0, 10)]), "#8a4b28", 0.02); scene.add(b); bancos.push(b); } b.visible = true; b.position.set(q.x, 0, q.z); });
  }

  // ---------- La comida (InstancedMesh: se dibuja completa en cada cuadro) ----------
  const CUPO = 220, tipos = {}, o3 = new THREE.Object3D(); for (const [k, g] of Object.entries(COMIDA)) { const m = new THREE.InstancedMesh(g, tinta, CUPO), l = new THREE.InstancedMesh(g, contorno(k === "carne" ? 0.022 : 0.017), CUPO); m.castShadow = true; m.receiveShadow = false; m.frustumCulled = l.frustumCulled = false; l.instanceMatrix = m.instanceMatrix; m.count = l.count = 0; scene.add(m, l); tipos[k] = { m, l, n: 0 }; }
  const nueva = () => { for (const t of Object.values(tipos)) t.n = 0; };
  function pieza(tipo, x, y, z, s = 1, ry = 0, rx = 0, rz = 0) { const t = tipos[tipo]; if (!t || t.n >= CUPO || s <= 0.01) return; o3.position.set(x, y, z); o3.rotation.set(rx, ry, rz, "YXZ"); o3.scale.setScalar(s); o3.updateMatrix(); t.m.setMatrixAt(t.n++, o3.matrix); }
  const lista = () => { for (const t of Object.values(tipos)) { t.m.count = t.l.count = t.n; t.m.instanceMatrix.needsUpdate = true; t.m.visible = t.l.visible = t.n > 0; } };
  /** Un plato servido. `plato` = lo que trae (reglas) · `alzas` = por pieza, cuánto lleva desde que cayó (0–1). */
  function servido(pl, plato, menu, brinca = 0, alzas = null) {
    let y = ALTO + 0.07 * pl.s, n = 0; plato.forEach((x, k) => {
      if (x > 10) { const q = (x - 10) / 5, a = alzas?.[k] ?? 1; pieza("carne", pl.x, y + (cima(n) - 0.12) * pl.s + brinca * 0.5, pl.z, pl.s * (0.62 + q * 0.42) * (a < 1 ? 1 + Math.sin(a * PI) * 0.25 : 1), 0.4 + k); n = Math.min(12, n + 3); return; }
      const [dx, dy, dz, r] = MONTON[Math.min(11, n)], a = alzas?.[k] ?? 1; pieza(ANTOJOS[(n * 5 + menu) % 6], pl.x + dx * pl.s, y + dy * pl.s + brinca * (0.3 + (n % 3) * 0.2), pl.z + dz * pl.s, pl.s * 0.98 * (a < 1 ? 1 + Math.sin(a * PI) * 0.3 : 1), r + menu); n++;
    });
  }
  // Platos, con la orilla del color de cada quien; la campana que cuida el de quien voló
  const platoG = torno([[0.001, -0.005], [0.4, -0.005], [0.6, 0.05], [0.62, 0.085], [0.6, 0.09], [0.4, 0.035], [0.34, 0.02], [0.001, 0.02]], 40), aroG = torno([[0.5, 0.05], [0.62, 0.06], [0.632, 0.092], [0.6, 0.1], [0.5, 0.068]], 40), campanaG = torno([[0.6, -0.01], [0.66, -0.01], [0.66, 0.02], [0.6, 0.04], [0.56, 0.26], [0.42, 0.48], [0.2, 0.6], [0.001, 0.62]], 36);
  const platos = colores.map((c) => { const g = new THREE.Group(); pon(g, platoG, "#fffdf8", 0.018); const aro = pon(g, aroG, c); const tapa = new THREE.Group(); g.add(tapa); pon(tapa, campanaG, "#d5dde8", 0.022); pon(tapa, ball(0.075, 0, 0.69, 0, 1, 1, 1, 12), "#ffcf3f", 0.016); tapa.visible = false; g.visible = false; scene.add(g); return { g, aro, tapa }; });
  function plato(i, pl, color, tapado) { const q = platos[i]; q.g.visible = true; q.g.position.set(pl.x, ALTO + 0.01, pl.z); q.g.scale.setScalar(pl.s); if (color) q.aro.material.color.set(color); q.tapa.visible = tapado > 0; if (tapado) q.tapa.position.y = (1 - tapado) * 2.4; }

  // ---------- El chile ----------
  const chile = new THREE.Group(); scene.add(chile); { const et = lienzo(256, 128, (x) => { x.fillStyle = "#ffe27a"; x.fillRect(0, 0, 256, 128); for (const k of [0, 1]) { x.save(); x.translate(64 + k * 128 - 40, 14); x.scale(0.32, 0.38); gota(x, 1, "#d92a1c"); x.translate(38, 78); x.scale(0.7, 0.7); gota(x, 1, "#ff9a2a"); x.restore(); } x.fillStyle = "#d92a1c"; x.fillRect(0, 0, 256, 10); x.fillRect(0, 118, 256, 10); });
    pon(chile, torno([[0.001, 0], [0.19, 0], [0.21, 0.04], [0.21, 0.42], [0.17, 0.53], [0.08, 0.62], [0.075, 0.76], [0.001, 0.76]], 26), "#e8301f", 0.024); pon(chile, cyl(0.095, 0.1, 0.17, 0, 0.83, 0, 16), "#3f9e4a", 0.018); const e = new THREE.Mesh(cyl(0.216, 0.216, 0.25, 0, 0.24, 0, 28), toon("#ffffff", { map: et })); chile.add(e); }
  const plano = (geo, color, o = 1, orden = 1, map = null) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity: o, depthWrite: false })); m.renderOrder = orden; scene.add(m); return m; };
  const anilloG = new THREE.RingGeometry(0.8, 1, 44).rotateX(-PI / 2), halo = plano(anilloG, "#ff5a2a", 0.9, 2); halo.visible = false;

  // ---------- La carne del Rey Marino ----------
  const rey = new THREE.Group(); scene.add(rey); rey.visible = false; const reyCarne = new THREE.Group(); { pon(rey, torno([[0.001, 0.02], [0.8, 0.02], [1.0, 0.1], [1.05, 0.09], [0.85, -0.01], [0.001, -0.01]], 40).scale(1.12, 1, 0.68), "#e4ebf3", 0.022); pon(rey, junta(many(14, (i) => ball(0.13, Math.cos((i / 14) * TAU) * 0.92, 0.09, Math.sin((i / 14) * TAU) * 0.52, 1.2, 0.5, 1, 8))), "#6cc24a", 0.014); rey.add(reyCarne);
    pon(rey, junta([cyl(0.13, 0.13, 2.1, 0, 0, 0, 14).rotateZ(PI / 2).translate(0, 0.55, 0), hueso(0.18, -1.1, 0.55, 0), hueso(0.18, 1.1, 0.55, 0)]), "#fffaf0", 0.026); pon(reyCarne, pinta([[ball(0.62, 0, 0.55, 0, 1.22, 0.92, 0.9, 26), "#9c4420"], [ball(0.625, 0.03, 0.6, 0.02, 1.08, 0.84, 0.82, 26), "#c65f2c"], [junta([ball(0.2, -0.24, 1.02, 0.12, 1.5, 0.3, 0.7, 14), ball(0.12, 0.28, 1.0, 0.2, 1.4, 0.3, 0.8, 12)]), "#ee9a58"], [junta(many(4, (i) => new THREE.TorusGeometry(0.585 - Math.abs(i - 1.5) * 0.075, 0.022, 6, 30).rotateY(PI / 2).scale(1, 0.92, 0.9).translate((i - 1.5) * 0.3, 0.56, 0))), "#7c3216"]]), tinta, 0.03); }
  let reyV = 1, reyLate = 0; /** `k` = cuánto queda (0–1) · `cae` = cuánto le falta para llegar (0 = ya está en la mesa). */
  function ponRey(k, cae = 0) { rey.visible = k !== null; if (k === null) { reyV = 1; return; } if (k < reyV) reyLate = 1; reyV = k; rey.position.set(L.rey.x, ALTO + 0.01 + cae, L.rey.z); rey.rotation.y = L.rey.giro; rey.scale.setScalar(L.ancho ? 0.95 : 0.9); }

  // ---------- Tenedores ----------
  const tenedores = many(8, () => { const g = new THREE.Group(); pon(g, junta([cyl(0.05, 0.065, 0.95, 0, 1.12, 0, 12), ball(0.075, 0, 1.6, 0, 1, 1.2, 1, 10), cyl(0.15, 0.06, 0.16, 0, 0.6, 0, 4).rotateY(PI / 4).scale(1, 1, 0.45), ...[-0.1, 0, 0.1].map((x) => new THREE.ConeGeometry(0.032, 0.5, 8).rotateX(PI).translate(x, 0.27, 0))]), "#dfe6ef", 0.02); g.visible = false; scene.add(g); return { g, k: 1, at: V() }; }); let nT = 0;
  /** El tenedor cae sobre la mano: un golpe seco y se queda temblando un momento. */
  function tenedor(at) { const t = tenedores[nT++ % tenedores.length]; t.k = 0; t.at.copy(at); t.g.rotation.set(0.12, Math.random() * 0.8 - 0.4, azar(0.25)); t.g.visible = true; }

  // ---------- Dibujos que saltan ----------
  const sprites = [], libre = () => sprites.find((q) => !q.visible) ?? null;
  function dibujo(name, at, { de = 0.5, a = 1.5, vida = 0.3, giro = Math.random() * 6, gira = 0, color = "#ffffff", v = null, alpha = 1, ancho = 1, detras = true, espera = 0, cae = 0 } = {}) { const s = libre(); if (!s) return; s.material.map = DIBUJOS[name]; s.material.color.set(color); s.material.rotation = giro; s.material.depthTest = detras; s.renderOrder = detras ? 9 : 12; s.position.copy(at); s.scale.setScalar(0.001); s.visible = true; s.userData = { de, a, vida, todo: vida, gira, v, alpha, ancho, espera, cae }; }
  const humo = (at, k, { size = 0.8, color = "nube", up = 0.7, spread = 0.7, vida = 0.6, cerca = 0.2, alpha = 0.95, cae = 0 } = {}) => { if (calm) k = Math.ceil(k / 2); for (let i = 0; i < k; i++) dibujo(color, at.clone().add(V(azar(cerca), Math.random() * cerca * 0.5, azar(cerca))), { de: size * 0.45, a: size * (0.8 + Math.random() * 0.6), vida: vida * (0.6 + Math.random() * 0.7), gira: azar(1.2), v: V(azar(spread), up * (0.4 + Math.random()), azar(spread)), alpha, cae }); };
  const migas = (at, k = 5, color = "#f0b45a", v = 1) => { for (let i = 0; i < k; i++) dibujo("migaja", at, { de: 0.11, a: 0.08, vida: 0.5, color, v: V(azar(1.3) * v, 1.3 + Math.random() * 1.5, azar(1.1) * v), cae: 8, gira: azar(9) }); };
  const ondas = many(14, () => { const m = plano(anilloG, "#fff", 1, 3); m.visible = false; return { m, k: 1, r: 1, vida: 1 }; }); let nOnda = 0; const onda = (at, { r = 1.2, color = "#ffffff", vida = 0.5, y = ALTO + 0.05 } = {}) => { const o = ondas[nOnda++ % ondas.length]; o.m.position.set(at.x, y, at.z); o.m.material.color.set(color); Object.assign(o, { k: 0, r, vida }); };
  const fuego = many(2, () => { const l = new THREE.PointLight("#ff7a2a", 0, 7, 1.5); scene.add(l); return l; }); let nF = 0, brasa = 0;
  /** Una bocanada de lumbre hacia `d` (se llama en cada cuadro mientras dura). */
  function lumbre(at, d, dt, fuerza = 1) { brasa += dt * (calm ? 22 : 46) * fuerza; while (brasa > 1) { brasa -= 1; const k = 2.6 + Math.random() * 1.7; dibujo("llama", at.clone().addScaledVector(d, 0.1), { de: 0.2, a: 0.85 + Math.random() * 0.5, vida: 0.34 + Math.random() * 0.16, giro: Math.atan2(-d.x, 1) * 0.4 + azar(0.5), v: V(d.x * k + azar(0.5), 0.5 + Math.random() * 0.7, d.z * k + azar(0.5)), detras: false, alpha: 0.96 }); } const l = fuego[nF++ % 2]; l.position.copy(at).addScaledVector(d, 0.8); l.intensity = 5.5 + Math.random() * 3.5; }

  // El ojo de Sanji: luz roja sobre la mesa mientras anda viendo
  const foco = plano(new THREE.CircleGeometry(1, 48).rotateX(-PI / 2), "#ff2a1a", 0, 2); foco.visible = false; let ojo = 0;
  const apaga = (k) => { ojo = k; };

  function mueve(dt, ms) {
    const s = ms / 1000, b = pared.userData.bandera, p = b.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, b.userData.p[i * 3 + 2] + Math.sin(p.getX(i) * 2.6 + s * 1.7) * 0.05 * (5 - p.getY(i)) * 0.5); p.needsUpdate = true;
    if (Math.random() < dt * 5) { const o = ollas[Math.floor(Math.random() * ollas.length)]; dibujo("vapor", V(o.x, o.y, o.z + cocina.position.z), { de: 0.25, a: 0.85, vida: 1.7, v: V(azar(0.12), 0.75, 0), alpha: 0.42 }); }
    reyLate = Math.max(0, reyLate - dt * 6); reyCarne.scale.setScalar(rey.visible ? Math.max(0.001, (0.3 + 0.7 * reyV ** 0.7) * (reyV > 0 ? 1 : 0)) * (1 + Math.sin(reyLate * PI) * 0.1) : 1); reyCarne.position.y = 0.55 * (1 - reyCarne.scale.y);
    for (const t of tenedores) if (t.k < 1) { t.k += dt / 0.62; const c = clamp(t.k / 0.13); t.g.position.copy(t.at).add(V(0, (1 - c * c) * 1.5, 0)); t.g.rotation.z = t.k > 0.13 ? Math.sin(t.k * 70) * 0.13 * (1 - t.k) : 0.2; if (t.k >= 1) t.g.visible = false; else if (t.k > 0.7) t.g.scale.setScalar(1 - (t.k - 0.7) / 0.3 * 0.9); else t.g.scale.setScalar(1); }
    for (const l of fuego) l.intensity *= Math.exp(-dt * 9);
    if (L) { foco.visible = ojo > 0.01; foco.material.opacity = 0.26 * ojo * (0.8 + 0.2 * Math.sin(ms / 60)); foco.position.set(0, ALTO + 0.02, 0); foco.scale.set(L.A * 0.98, 1, L.B * 0.98); }
    for (const q of sprites) if (q.visible) { const u = q.userData; if ((u.espera -= dt) > 0) continue; if ((u.vida -= dt) <= 0) { q.visible = false; continue; } const k = 1 - u.vida / u.todo, e = 1 - (1 - k) ** 3, z = u.de + (u.a - u.de) * e; q.scale.set(z * u.ancho, z, 1); q.material.rotation += u.gira * dt; q.material.opacity = u.alpha * (k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5); if (u.v) { u.v.y -= u.cae * dt; q.position.addScaledVector(u.v, dt); if (u.cae && q.position.y < 0) q.visible = false; } }
    for (const o of ondas) if (o.k < 1) { o.k += dt / o.vida; o.m.visible = o.k < 1; if (o.m.visible) { o.m.scale.setScalar(0.2 + (1 - (1 - o.k) ** 2) * o.r); o.m.material.opacity = 0.9 * (1 - o.k); } }
  }
  const limpia = () => { nueva(); lista(); ponRey(null); chile.visible = halo.visible = false; for (const q of platos) q.g.visible = false; for (const q of sprites) q.visible = false; for (const o of ondas) { o.k = 1; o.m.visible = false; } for (const t of tenedores) { t.k = 1; t.g.visible = false; } ojo = 0; };
  while (sprites.length < 190) { const q = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, map: DIBUJOS.nube })); q.visible = false; sprites.push(q); scene.add(q); }
  /** Mientras alguien se sacrifica, o en el podio: sin la mesa. */
  const escena = (on) => { mesa.visible = !on; for (const b of bancos) b.visible = !on && bancos.indexOf(b) < (L?.n ?? 0); if (on) { nueva(); lista(); for (const q of platos) q.g.visible = false; chile.visible = halo.visible = rey.visible = false; } };
  return { ponMesa, nueva, pieza, lista, servido, plato, chile, halo, ponRey, rey, tenedor, dibujo, humo, migas, onda, lumbre, apaga, mueve, limpia, escena, pon, toon, contorno, cocina, ollas, dibujos: { ...DIBUJOS, emblema } };
}
