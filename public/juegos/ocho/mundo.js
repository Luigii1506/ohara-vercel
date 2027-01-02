// «El ocho loco de Law»: todo lo que se ve menos Ohara chan, hecho con código: la cubierta del Polar Tang (su submarino amarillo), Bepo, la mesa con su ruleta de colores, las cartas y el ROOM.
//   acomoda(n, yo, ancho, libre) es la misma de la mesa de póker (../poker/mundo.js: cambiarla cambia los dos juegos).
//   mundo.nueva() · mundo.naipe(…) · mundo.lista()   los naipes se ponen completos en cada cuadro (un solo dibujo para todos): nunca se fabrica nada a media partida.
//   mundo.centro(u, v, w) = un punto sobre la ruleta: u a la derecha, v hacia el fondo, w hacia arriba. Va recargada hacia la cámara para que la carta de arriba se lea de lejos.
import * as THREE from "three";
import { calm } from "../motor/escena.js";
import { LOCO, MAS2, REVERSA, SALTO, col, loco, val } from "./ocho-reglas.js";
export { acomoda, ALTO, BANCO } from "../poker/mundo.js";
import { ALTO } from "../poker/mundo.js";

const INK = "#130f1c", PI = Math.PI, TAU = PI * 2, ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), azar = (a) => (Math.random() - 0.5) * 2 * a, C = (c) => new THREE.Color(c);
function lienzo(w, h, draw) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function junta(list) {
  const pos = [], nor = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); return g;
}
const cyl = (a, b, h, x, y, z, n = 20) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z), ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, n = 16) => new THREE.SphereGeometry(r, n, Math.round(n * 0.75)).scale(sx, sy, sz).translate(x, y, z), caja = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

// ---------- Las cartas ----------
/** Rojo, azul, verde y amarillo. Cada color lleva además su dibujo (sol, olas, hojas, estrellas), para no depender solo del color. */
export const COLOR = ["#e8352f", "#2a78ea", "#1fa351", "#ffc21f"], CLARO = ["#ff7a5e", "#74b4ff", "#62d488", "#ffe27a"];
const CW = 200, CH = 280, CREMA = "#fffaf0", redondo = (x, X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); }, FAT = '"Lilita One","Arial Black",sans-serif';
/** El 8 ya echado, con el color que escogieron. */
export const elegida = (c, o) => (loco(c) ? (c === LOCO ? 80 : 96) + o : c);
const donde = (c) => { const k = col(c), v = val(c); if (c === null) return [2, 4]; if (k === 4) return [c === LOCO ? 0 : 1, 4]; if (k === 5) return [3 + v, 4]; if (k === 6) return [7 + v, 4]; return [v < 8 ? v : v - 1, k]; };
function texto(x, t, X, Y, px, color = CREMA, borde = 0.16) { x.font = `400 ${px}px ${FAT}`; x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round"; x.strokeStyle = INK; x.lineWidth = px * borde * 2; x.strokeText(t, X, Y); x.fillStyle = color; x.fillText(t, X, Y); }
function signo(x, v, X, Y, r, color = CREMA) { // reversa y te salto
  x.save(); x.translate(X, Y); x.scale(r / 50, r / 50); x.lineJoin = x.lineCap = "round";
  const pinta = (f) => { x.strokeStyle = INK; x.lineWidth = 34; f(); x.stroke(); x.strokeStyle = color; x.lineWidth = 17; f(); x.stroke(); };
  if (v === REVERSA) for (const s of [0, 1]) { x.save(); x.rotate(-0.72 + s * PI); pinta(() => { x.beginPath(); x.moveTo(-34, -18); x.lineTo(30, -18); x.moveTo(10, -38); x.lineTo(32, -18); x.lineTo(10, 2); }); x.restore(); }
  else pinta(() => { x.beginPath(); x.arc(0, 0, 38, 0, TAU); x.moveTo(-26, 26); x.lineTo(26, -26); });
  x.restore();
}
/** El 8 loco: un 8 dorado con ojos mareados arriba y la lengua de fuera abajo. */
function ocho(x, X, Y, k) {
  x.save(); x.translate(X, Y); x.scale(k, k); x.lineJoin = x.lineCap = "round"; for (const [c, e] of [[INK, 9], ["#ffc93c", 0]]) { x.fillStyle = c; x.beginPath(); x.arc(0, -36, 42 + e, 0, TAU); x.fill(); x.beginPath(); x.arc(0, 34, 52 + e, 0, TAU); x.fill(); } x.fillStyle = "#ffe797"; x.beginPath(); x.arc(-14, -52, 12, 0, TAU); x.fill();
  x.fillStyle = CREMA; x.strokeStyle = INK; x.lineWidth = 6; x.beginPath(); x.ellipse(0, -36, 27, 24, 0, 0, TAU); x.fill(); x.stroke(); x.beginPath(); x.ellipse(0, 36, 34, 30, 0, 0, TAU); x.fill(); x.stroke();
  x.lineWidth = 3.4; for (const s of [-1, 1]) { x.beginPath(); for (let i = 0; i < 26; i++) { const a = i * 0.52 * s, r = i * 0.36; x.lineTo(s * 12 + Math.cos(a) * r, -36 + Math.sin(a) * r); } x.stroke(); }
  x.lineWidth = 6; x.fillStyle = "#7c1f2a"; x.beginPath(); x.moveTo(-21, 28); x.quadraticCurveTo(0, 36, 21, 28); x.quadraticCurveTo(18, 54, 0, 54); x.quadraticCurveTo(-18, 54, -21, 28); x.closePath(); x.fill(); x.stroke(); x.fillStyle = "#ff7d72"; x.lineWidth = 4.5; x.beginPath(); x.moveTo(-9, 42); x.lineTo(9, 42); x.lineTo(9, 58); x.arc(0, 58, 9, 0, PI); x.closePath(); x.fill(); x.stroke(); x.restore();
}
function patron(x, k) {
  x.fillStyle = CLARO[k]; x.strokeStyle = CLARO[k]; x.globalAlpha = 0.42; x.lineWidth = 9; x.lineCap = "round";
  if (k === 0) for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; x.beginPath(); x.moveTo(100 + Math.cos(a) * 60, 140 + Math.sin(a) * 60); x.lineTo(100 + Math.cos(a - 0.1) * 210, 140 + Math.sin(a - 0.1) * 210); x.lineTo(100 + Math.cos(a + 0.1) * 210, 140 + Math.sin(a + 0.1) * 210); x.fill(); }
  if (k === 1) for (let j = 0; j < 8; j++) { x.beginPath(); for (let i = 0; i <= 20; i++) x.lineTo(i * 11, 20 + j * 36 + Math.sin(i * 0.9 + j) * 8); x.stroke(); }
  if (k === 2) for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) { x.save(); x.translate(20 + i * 56 + (j % 2) * 24, 28 + j * 58); x.rotate(0.7 + ((i + j) % 3)); x.beginPath(); x.moveTo(-20, 0); x.quadraticCurveTo(0, -17, 20, 0); x.quadraticCurveTo(0, 17, -20, 0); x.fill(); x.restore(); }
  if (k === 3) for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) { x.beginPath(); for (let q = 0; q < 10; q++) { const a = -PI / 2 + (q * PI) / 5, r = q % 2 ? 7 : 16; x.lineTo(20 + i * 56 + (j % 2) * 24 + Math.cos(a) * r, 28 + j * 58 + Math.sin(a) * r); } x.fill(); }
  x.globalAlpha = 1;
}
/** Una carta de CW×CH. null = tapada. */
function dibujaCarta(x, c) {
  x.fillStyle = INK; redondo(x, 1, 1, CW - 2, CH - 2, 24); x.fill(); x.fillStyle = CREMA; redondo(x, 6, 6, CW - 12, CH - 12, 19); x.fill(); x.save(); redondo(x, 15, 15, CW - 30, CH - 30, 12); x.clip();
  if (c === null) { // el dorso: la bandera de los Piratas de Corazón
    x.fillStyle = "#16305a"; x.fillRect(0, 0, CW, CH); x.strokeStyle = "#ffc93c"; x.globalAlpha = 0.28; x.lineWidth = 5; for (let i = -9; i < 18; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + CH, CH); x.moveTo(i * 32, 0); x.lineTo(i * 32 - CH, CH); x.stroke(); } x.globalAlpha = 1; x.fillStyle = "#16305a"; x.beginPath(); x.arc(100, 140, 80, 0, TAU); x.fill(); cara(x, 100, 140, 1, "#ffc93c"); x.restore(); return;
  }
  const k = col(c), v = val(c), t = { [MAS2]: "+2" }[v] ?? String(v);
  if (k >= 4) {
    const cuatro = c === 77 || k === 6; if (k === 4) { x.fillStyle = "#1b2240"; x.fillRect(0, 0, CW, CH); for (let i = 0; i < 4; i++) { x.fillStyle = COLOR[i]; x.beginPath(); x.moveTo(100, 140); x.arc(100, 140, 260, -PI + i * (PI / 2), -PI / 2 + i * (PI / 2)); x.closePath(); x.fill(); } x.strokeStyle = INK; x.lineWidth = 7; for (let i = 0; i < 4; i++) { const a = (i * PI) / 2; x.beginPath(); x.moveTo(100, 140); x.lineTo(100 + Math.cos(a) * 260, 140 + Math.sin(a) * 260); x.stroke(); } } else { x.fillStyle = COLOR[v]; x.fillRect(0, 0, CW, CH); patron(x, v); }
    x.restore(); ocho(x, 100, cuatro ? 112 : 146, cuatro ? 0.86 : 1.16); if (cuatro) texto(x, "+4", 100, 226, 84, "#fff"); else for (const [X, Y, a] of [[38, 46, 0], [162, 236, PI]]) { x.save(); x.translate(X, Y); x.rotate(a); texto(x, "8", 0, 0, 52); x.restore(); } if (cuatro) { texto(x, "+4", 42, 42, 46); } return;
  }
  x.fillStyle = COLOR[k]; x.fillRect(0, 0, CW, CH); patron(x, k); x.restore();
  x.fillStyle = INK; x.beginPath(); x.arc(100, 140, 74, 0, TAU); x.fill(); x.fillStyle = CREMA; x.beginPath(); x.arc(100, 140, 67, 0, TAU); x.fill(); const tono = k === 3 ? "#f5a800" : COLOR[k];
  if (v >= REVERSA) signo(x, v, 100, 140, 47, tono); else { texto(x, t, 100, 146, v === MAS2 ? 92 : 124, tono, 0.07); if (v === 9 || v === 6) { x.fillStyle = INK; redondo(x, 74, 190, 52, 8, 4); x.fill(); } }
  for (const [X, Y, a] of [[v === MAS2 ? 47 : 41, 47, 0], [v === MAS2 ? 153 : 159, 233, PI]]) { x.save(); x.translate(X, Y); x.rotate(a); if (v >= REVERSA) signo(x, v, 0, 0, 22); else { texto(x, t, 0, 0, v === MAS2 ? 52 : 62); if (v === 9 || v === 6) { x.fillStyle = CREMA; x.strokeStyle = INK; x.lineWidth = 3; redondo(x, -13, 27, 26, 7, 3); x.fill(); x.stroke(); } } x.restore(); }
}
/** La cara sonriente de la bandera de Law. */
function cara(x, X, Y, k, color) { x.save(); x.translate(X, Y); x.scale(k, k); x.strokeStyle = x.fillStyle = color; x.lineCap = "round"; x.lineWidth = 11; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.52; x.beginPath(); x.moveTo(Math.cos(a) * 46, Math.sin(a) * 46); x.lineTo(Math.cos(a) * 70, Math.sin(a) * 70); x.stroke(); } x.beginPath(); x.arc(0, 0, 44, 0, TAU); x.stroke(); for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 15, -11, 6, 9, 0, 0, TAU); x.fill(); } x.lineWidth = 7; x.beginPath(); x.arc(0, 2, 23, 0.15, PI - 0.15); x.stroke(); x.beginPath(); x.moveTo(-23, 5); x.lineTo(23, 5); x.stroke(); x.restore(); }
const imgs = new Map();
/** La misma carta, para la página (las tuyas). */
export function imagen(c) { const k = c ?? -1; if (!imgs.has(k)) { const e = Object.assign(document.createElement("canvas"), { width: CW, height: CH }); dibujaCarta(e.getContext("2d"), c ?? null); imgs.set(k, e.toDataURL()); } return imgs.get(k); }

// ---------- Dibujos que saltan ----------
const pico = (x, n, R, r) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i * PI) / n, k = i % 2 ? r : R * (0.82 + ((i * 7) % 5) * 0.045); x.lineTo(128 + Math.cos(a) * k, 128 + Math.sin(a) * k); } x.closePath(); x.fill(); };
const DIBUJOS = {
  nube: lienzo(256, 256, (x) => { for (const [c, k, d] of [["#b9cbe0", 1, 0], ["#ffffff", 0.82, -10]]) { x.fillStyle = c; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; x.beginPath(); x.arc(128 + Math.cos(a) * 62 * k + d, 128 + Math.sin(a) * 62 * k + d, (34 + (i % 3) * 7) * k, 0, 7); x.fill(); } x.beginPath(); x.arc(128 + d, 128 + d, 72 * k, 0, 7); x.fill(); } }),
  destello: lienzo(256, 256, (x) => { x.fillStyle = "#ffffff"; pico(x, 4, 126, 20); x.fillStyle = "#ffe89a"; pico(x, 4, 84, 15); }),
  pega: lienzo(256, 256, (x) => { x.fillStyle = INK; pico(x, 9, 126, 62); x.fillStyle = "#ffc53a"; pico(x, 9, 113, 53); x.fillStyle = "#fffbe0"; pico(x, 9, 74, 34); }),
  no: lienzo(256, 256, (x) => { x.lineCap = "round"; for (const [c, w] of [[INK, 62], [CREMA, 46], ["#e8352f", 32]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.arc(128, 128, 88, 0, TAU); x.moveTo(68, 188); x.lineTo(188, 68); x.stroke(); } }),
  gira: lienzo(256, 256, (x) => { signo(x, REVERSA, 128, 128, 112, "#ffc93c"); }),
  lagrima: lienzo(96, 96, (x) => { x.beginPath(); x.moveTo(48, 6); x.quadraticCurveTo(84, 56, 48, 88); x.quadraticCurveTo(12, 56, 48, 6); x.fillStyle = "#8fd6ff"; x.fill(); x.lineWidth = 8; x.strokeStyle = INK; x.stroke(); }),
};
/** Qué tanto se recarga la ruleta hacia la cámara, y lo que mide. */
const LADEA = 0.34, RADIO = 1.78;

export function crearMundo(stage) {
  const { scene, renderer, grad } = stage, toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra });
  const lines = new Map(); function contorno(w) { if (!lines.has(w)) { const m = ink.clone(); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normal * ${w.toFixed(3)};`); }; m.customProgramCacheKey = () => `l${w}`; lines.set(w, m); } return lines.get(w); }
  const pon = (to, geo, mat, line = 0, shadow = true) => { const m = new THREE.Mesh(geo, typeof mat === "string" ? toon(mat) : mat); m.castShadow = shadow; m.receiveShadow = true; to.add(m); if (line) m.add(new THREE.Mesh(geo, contorno(line))); return m; };
  let sun, hemi; scene.traverse((o) => { if (o.isDirectionalLight) sun = o; if (o.isHemisphereLight) hemi = o; });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 10, bottom: -9, near: 1, far: 40 }); scene.add(sun.target);
  sun.color.set("#fff0cf"); sun.intensity = 2.1; sun.position.set(-3.5, 14, 6); hemi.color.set("#ffffff"); hemi.groundColor.set("#9fb3d6"); hemi.intensity = 2.0;

  // ---------- El Polar Tang ----------
  const AMA = "#ffc62e", AMA2 = "#e29a1c", nave = new THREE.Group(); scene.add(nave);
  { // la cubierta: placas de acero con remaches y una franja amarilla; el casco se asoma en el agua
    const t = lienzo(512, 512, (x) => { x.fillStyle = "#86a3c2"; x.fillRect(0, 0, 512, 512); for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { x.fillStyle = (i + j) % 2 ? "#8eabc9" : "#7f9cbc"; x.fillRect(i * 256, j * 256, 256, 256); } x.strokeStyle = "#5d7a9c"; x.lineWidth = 7; for (const k of [0, 256, 512]) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 512); x.moveTo(0, k); x.lineTo(512, k); x.stroke(); } x.fillStyle = "#c6d7e8"; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) for (const [a, b] of [[26, 26], [230, 26], [26, 230], [230, 230]]) { x.beginPath(); x.arc(i * 256 + a, j * 256 + b, 8, 0, TAU); x.fill(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.28, 0.28);
    const s = new THREE.Shape(), W = 8.6, H = 9; s.moveTo(-W, 14); s.lineTo(-W, -H + 3); s.quadraticCurveTo(-W, -H - 1, -W + 4, -H - 1); s.lineTo(W - 4, -H - 1); s.quadraticCurveTo(W, -H - 1, W, -H + 3); s.lineTo(W, 14); s.closePath(); // en planta: y = −z
    const piso = new THREE.Mesh(new THREE.ShapeGeometry(s, 20).rotateX(PI / 2).scale(1, 1, 1), toon("#ffffff", { map: t, side: THREE.DoubleSide })); piso.receiveShadow = true; nave.add(piso); const casco = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 3.4, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.3, bevelSegments: 4 }).rotateX(PI / 2).translate(0, -0.32, 0), toon(AMA)); casco.castShadow = false; nave.add(casco);
  }
  const baranda = new THREE.Group(); nave.add(baranda); { const P = [[-8.4, 14], [-8.4, -6.4], [-7.4, -9], [-4.6, -9.8], [4.6, -9.8], [7.4, -9], [8.4, -6.4], [8.4, 14]], tubo = (y, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(([x, z]) => V(x, y, z)), false, "catmullrom", 0.08), 90, r, 8); pon(baranda, junta([tubo(1.05, 0.06), tubo(0.6, 0.04)]), "#f4f7fb", 0.02, false); pon(baranda, junta(many(26, (i) => { const a = i / 25, c = new THREE.CatmullRomCurve3(P.map(([x, z]) => V(x, 0, z)), false, "catmullrom", 0.08).getPointAt(a); return cyl(0.045, 0.05, 1.08, c.x, 0.54, c.z, 8); })), "#f4f7fb", 0.018, false); }
  const torre = new THREE.Group(); nave.add(torre); { // la torre con su ventana, la bandera pintada y el periscopio
    pon(torre, new THREE.CylinderGeometry(2.5, 2.8, 4.6, 48).scale(1.18, 1, 0.72).translate(0, 2.3, 0), AMA, 0.05); pon(torre, junta([new THREE.CylinderGeometry(2.6, 2.6, 0.34, 48).scale(1.18, 1, 0.72).translate(0, 4.65, 0), new THREE.CylinderGeometry(2.86, 2.92, 0.4, 48).scale(1.18, 1, 0.72).translate(0, 0.2, 0)]), AMA2, 0.03); pon(torre, new THREE.SphereGeometry(2.3, 40, 16, 0, TAU, 0, PI / 2).scale(1.18, 0.34, 0.72).translate(0, 4.8, 0), AMA, 0.04);
    const e = lienzo(512, 512, (x) => { x.fillStyle = "#141a2c"; x.beginPath(); x.arc(256, 256, 250, 0, TAU); x.fill(); cara(x, 256, 256, 3, "#ffffff"); }); const q = new THREE.Mesh(new THREE.CircleGeometry(1.12, 44), new THREE.MeshBasicMaterial({ map: e, transparent: true })); q.position.set(0, 3.0, 2.0); q.rotation.x = -0.05; torre.add(q); pon(torre, new THREE.TorusGeometry(1.16, 0.1, 12, 50).rotateX(-0.05).translate(0, 3.0, 2.0), "#f4f7fb", 0.025);
    pon(torre, junta([cyl(0.13, 0.13, 2.2, 0.9, 6.1, 0, 14), caja(0.5, 0.36, 0.5, 0.9, 7.2, 0.1)]), "#9fb2c8", 0.03); pon(torre, cyl(0.15, 0.15, 0.1, 0, 0, 0, 20).rotateX(PI / 2).translate(0.9, 7.2, 0.38), "#55d6ff", 0.02); pon(torre, junta([-1, 1].flatMap((s) => many(3, (i) => ball(0.16, s * (2.72 - i * 0.05), 1.1 + i * 1.1, 0.85, 1, 1, 0.6, 12)))), "#f4f7fb", 0.02);
    for (const s of [-1, 1]) { pon(torre, junta([cyl(0.5, 0.5, 2.0, s * 4.5, 1.0, -0.2, 30), ball(0.5, s * 4.5, 2.0, -0.2, 1, 0.5, 1, 24)]), "#e8eef6", 0.035); pon(torre, new THREE.TorusGeometry(0.53, 0.06, 8, 34).rotateX(PI / 2).translate(s * 4.5, 1.2, -0.2), "#e8352f", 0.016); }
  }
  // Bepo, sentado y siguiendo la partida
  const bepo = new THREE.Group(); nave.add(bepo); const bepoC = new THREE.Group(); { const B = "#fffdf8", N = "#ff8a2a"; pon(bepo, ball(0.95, 0, 0.9, 0, 1, 0.98, 0.9, 26), N, 0.035); pon(bepo, junta([-1, 1].flatMap((s) => [ball(0.42, s * 0.62, 0.3, 0.72, 1, 0.9, 1.5, 18), ball(0.3, s * 0.92, 1.1, 0.34, 1, 1.5, 1, 16)])), N, 0.03); pon(bepo, junta([-1, 1].flatMap((s) => [ball(0.38, s * 0.64, 0.34, 1.26, 1, 1, 0.55, 18), ball(0.27, s * 0.9, 0.78, 0.6, 1, 1, 1, 16)])), B, 0.028); pon(bepo, junta([caja(0.1, 1.0, 0.04, 0, 0.95, 0.86)]), "#5a2e12", 0);
    bepoC.position.set(0, 1.72, 0.06); bepo.add(bepoC); pon(bepoC, ball(0.82, 0, 0.5, 0, 1.08, 0.9, 0.92, 28), B, 0.035); pon(bepoC, junta([-1, 1].map((s) => ball(0.25, s * 0.62, 1.1, -0.04, 1, 1, 0.6, 16))), B, 0.03); pon(bepoC, junta([-1, 1].map((s) => ball(0.14, s * 0.62, 1.1, 0.09, 1, 1, 0.5, 12))), "#e6a58c", 0); pon(bepoC, ball(0.34, 0, 0.3, 0.66, 1.2, 0.8, 0.6, 20), "#ffffff", 0.016); pon(bepoC, junta([ball(0.12, 0, 0.45, 0.88, 1.25, 0.8, 0.7, 14), ...[-1, 1].map((s) => ball(0.075, s * 0.34, 0.66, 0.69, 1, 1.25, 0.5, 12))]), INK, 0); pon(bepoC, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.16, 0.24, 0.84), V(-0.07, 0.18, 0.87), V(0, 0.26, 0.88), V(0.07, 0.18, 0.87), V(0.16, 0.24, 0.84)]), 20, 0.02, 6), INK, 0); pon(bepoC, junta([-1, 1].map((s) => caja(0.2, 0.045, 0.05, s * 0.34, 0.86, 0.7).applyMatrix4(new THREE.Matrix4().makeRotationZ(0)))), INK, 0); }
  // La tarima de Law: una caja de provisiones del submarino
  const tarima = new THREE.Group(); scene.add(tarima); pon(tarima, cyl(1.12, 1.2, 0.3, 0, 0.15, 0, 44), "#20365f", 0.03); pon(tarima, junta([new THREE.TorusGeometry(1.14, 0.06, 8, 50).rotateX(PI / 2).translate(0, 0.31, 0), new THREE.TorusGeometry(1.21, 0.05, 8, 50).rotateX(PI / 2).translate(0, 0.04, 0)]), AMA, 0.012);

  // ---------- La mesa ----------
  const mesa = new THREE.Group(); scene.add(mesa); let L = null; const bancos = [];
  const rr = (w, h, r) => { const s = new THREE.Shape(); s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -PI / 2, 0); s.lineTo(w, h - r); s.absarc(w - r, h - r, r, 0, PI / 2); s.lineTo(-w + r, h); s.absarc(-w + r, h - r, r, PI / 2, PI); s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, PI, PI * 1.5); return s; };
  const losa = (w, h, r, alto, y, bisel = 0) => new THREE.ExtrudeGeometry(rr(w, h, r), { depth: alto, bevelEnabled: bisel > 0, bevelSize: bisel, bevelThickness: bisel, bevelSegments: 4, curveSegments: 24 }).rotateX(-PI / 2).translate(0, y, 0);
  const pano = (A, B) => lienzo(1024, Math.round((1024 * B) / A), (x, W, H) => { const k = W / (A * 2), g = x.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, Math.max(W, H) * 0.62); g.addColorStop(0, "#24447c"); g.addColorStop(1, "#14264a"); x.fillStyle = g; x.fillRect(0, 0, W, H); x.strokeStyle = "#ffc93c"; x.lineWidth = 0.05 * k; redondo(x, 0.26 * k, 0.26 * k, W - 0.52 * k, H - 0.52 * k, (Math.min(A, B) - 0.26) * k); x.stroke(); x.globalAlpha = 0.55; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU, p = 3.2, r = (Math.abs(Math.cos(a) / (A - 0.5)) ** p + Math.abs(Math.sin(a) / (B - 0.5)) ** p) ** (-1 / p); x.fillStyle = COLOR[i % 4]; x.beginPath(); x.arc(W / 2 + Math.cos(a) * r * k, H / 2 + Math.sin(a) * r * k, 0.055 * k, 0, TAU); x.fill(); } });
  // La ruleta del centro: el aro dice el color que va y sus flechas, para qué lado se juega
  const rul = new THREE.Group(); scene.add(rul); pon(rul, cyl(RADIO, RADIO + 0.08, 0.16, 0, 0, 0, 64), "#f4f7fb", 0.03); pon(rul, cyl(RADIO - 0.07, RADIO - 0.07, 0.17, 0, 0.006, 0, 64), "#101b36", 0);
  const aroM = new THREE.MeshBasicMaterial({ color: COLOR[0] }), aro = new THREE.Mesh(new THREE.RingGeometry(RADIO - 0.36, RADIO - 0.1, 72).rotateX(-PI / 2).translate(0, 0.096, 0), aroM); rul.add(aro); const brilloM = new THREE.MeshBasicMaterial({ color: COLOR[0], transparent: true, opacity: 0.3, depthWrite: false }); rul.add(new THREE.Mesh(new THREE.CircleGeometry(RADIO - 0.36, 60).rotateX(-PI / 2).translate(0, 0.094, 0), brilloM));
  const flechas = new THREE.Group(); flechas.position.y = 0.104; rul.add(flechas); { const f = new THREE.Shape(); [[-0.1, 0.1], [0.02, 0.1], [0.13, 0], [0.02, -0.1], [-0.1, -0.1], [0.0, 0]].forEach(([a, b], i) => f[i ? "lineTo" : "moveTo"](a, b)); const r = RADIO - 0.23; flechas.add(new THREE.Mesh(junta(many(16, (i) => { const a = (i / 16) * TAU; return new THREE.ShapeGeometry(f).rotateX(-PI / 2).rotateY(0).translate(0, 0, -r).rotateY(-a); })), new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide }))); }
  const pie = new THREE.Group(); scene.add(pie); pon(pie, cyl(0.7, 1.05, 0.5, 0, 0.16, 0, 40), AMA2, 0.025);
  const un = V(0, Math.cos(LADEA), Math.sin(LADEA)), at0 = V(); /** Un punto sobre la ruleta. */
  const centro = (u, v, w = 0, out = V()) => out.copy(at0).add(a1.set(u * kR, 0, 0)).addScaledVector(a1.set(0, Math.sin(LADEA), -Math.cos(LADEA)), v * kR).addScaledVector(un, 0.11 * kR + w), a1 = V(); let kR = 1; // kR = qué tan grande cabe la ruleta en esta mesa
  function ponMesa(l) {
    L = l; for (const o of [...mesa.children]) { mesa.remove(o); o.traverse((q) => { q.geometry?.dispose(); q.material?.map?.dispose?.(); }); } const { A, B } = l, r = Math.min(A, B);
    pon(mesa, losa(A + 0.02, B + 0.02, r * 0.97, 0.14, ALTO - 0.29, 0.11), "#f4f7fb", 0.035); pon(mesa, losa(A - 0.07, B - 0.07, r * 0.97 - 0.07, 0.05, ALTO - 0.085, 0.02), AMA, 0); const geo = losa(A - 0.14, B - 0.14, r * 0.97 - 0.14, 0.02, ALTO - 0.02), uv = geo.attributes.uv, p = geo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / (A * 2) + 0.5, 0.5 - p.getZ(i) / (B * 2)); const f = pon(mesa, geo, toon("#ffffff", { map: pano(A, B) })); f.castShadow = false;
    pon(mesa, junta([cyl(0.5, 0.72, ALTO - 0.2, 0, (ALTO - 0.2) / 2, 0, 30)]).scale(A * 0.5, 1, B * 0.5), AMA2, 0.02); tarima.position.set(l.tesoro.x, l.tesoro.y - 0.34, l.tesoro.z);
    kR = Math.min(1.3, (A - 0.3) / RADIO, (B + 0.12) / RADIO); at0.set(0, ALTO + Math.sin(LADEA) * RADIO * kR + 0.05, l.ancho ? l.zc : Math.min(B - RADIO * kR * 0.9, B * 0.2)); rul.scale.setScalar(kR); rul.position.copy(at0); rul.rotation.x = LADEA; pie.position.set(0, ALTO, at0.z - 0.1);
    nave.position.z = Math.min(0, l.tesoro.z + 4.4); torre.position.z = -7.6; bepo.position.set(Math.min(6.6, A + 2.3), 0, l.tesoro.z - nave.position.z - 0.5); bepo.rotation.y = -0.5; bepo.scale.setScalar(l.ancho ? 0.95 : 0.8);
    for (const b of bancos) b.visible = false; l.sitios.forEach((q, i) => { let b = bancos[i]; if (!b) { b = new THREE.Group(); pon(b, cyl(0.4, 0.38, 0.1, 0, 0.13, 0, 24), "#20365f", 0.02); pon(b, cyl(0.12, 0.3, 0.1, 0, 0.05, 0, 16), AMA, 0.014); scene.add(b); bancos.push(b); } b.visible = !q.propio; b.position.set(q.x, 0, q.z); }); sun.position.set(-3.5, 14, 6 + l.zc);
  }

  // ---------- Naipes: uno solo para todos ----------
  const atlas = lienzo(CW * 12, CH * 5, (x) => { const todas = [null, 72, 77, ...many(4, (o) => 80 + o), ...many(4, (o) => 96 + o)]; for (let k = 0; k < 4; k++) for (const v of [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12]) todas.push(k * 16 + v); for (const c of todas) { const [i, j] = donde(c); x.save(); x.translate(i * CW, j * CH); dibujaCarta(x, c); x.restore(); } }); atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const forma = (() => { const s = new THREE.Shape(), w = 0.5, h = 0.7, r = 0.1; s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); const g = new THREE.ShapeGeometry(s, 4), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + 0.5, p.getY(i) / 1.4 + 0.5); return g; })();
  const CUPO = 190, aCarta = new THREE.InstancedBufferAttribute(new Float32Array(CUPO * 3), 3), cartaM = (tapada) => { const m = new THREE.MeshBasicMaterial({ map: atlas }); m.onBeforeCompile = (s) => { s.vertexShader = `attribute vec3 aCarta;varying float vLuz;\n${s.vertexShader.replace("#include <uv_vertex>", `#include <uv_vertex>\n vec2 q = ${tapada ? "vec2(2., 4.)" : "aCarta.xy"}; vMapUv = vec2((q.x + clamp(uv.x, .006, .994)) / 12., 1. - (q.y + clamp(1. - uv.y, .005, .995)) / 5.); vLuz = aCarta.z;`)}`; s.fragmentShader = `varying float vLuz;\n${s.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n diffuseColor.rgb *= vLuz;")}`; }; m.customProgramCacheKey = () => `carta${tapada}`; return m; };
  const frente = new THREE.InstancedMesh(forma.clone(), cartaM(false), CUPO), dorso = new THREE.InstancedMesh(forma.clone().rotateY(PI), cartaM(true), CUPO); { const u = dorso.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, 1 - u.getX(i)); } for (const m of [frente, dorso]) { m.geometry.setAttribute("aCarta", aCarta); m.frustumCulled = false; m.castShadow = true; scene.add(m); } dorso.instanceMatrix = frente.instanceMatrix;
  let nn = 0; const mat = new THREE.Matrix4(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, "YXZ"), esc = V();
  /** `c` = cuál (null = no se sabe) · `cara` = 0 tapada … 1 boca arriba · `luz` = qué tan iluminada. */
  function naipe(c, at, { rx = 0, ry = 0, rz = 0, s = 1, cara = 0, luz = 1 } = {}) { if (nn >= CUPO || s < 0.02) return; qa.setFromEuler(eu.set(rx, ry, rz)).multiply(qb.setFromAxisAngle(eje, PI * (1 - cara))); mat.compose(at, qa, esc.setScalar(s)); frente.setMatrixAt(nn, mat); const [i, j] = donde(c ?? null); aCarta.setXYZ(nn++, i, j, luz); } const eje = V(0, 1, 0);
  /** Una carta acostada sobre la ruleta. */
  const puesta = (c, u, v, w, rz, s = 1, cara = 1) => naipe(c, centro(u, v, w), { rx: -PI / 2 + LADEA, rz, s: s * kR, cara });
  const mazo = new THREE.Group(); rul.add(mazo); pon(mazo, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), "#fffaf0", 0);

  // La luz de a quién le toca: se mueve sola de una persona a otra
  const plano = (geo, color, o, orden) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false })); m.renderOrder = orden; m.visible = false; scene.add(m); return m; }, luz = plano(new THREE.RingGeometry(0.6, 0.8, 46).rotateX(-PI / 2), "#ffe27a", 0.95, 2), piso = plano(new THREE.CircleGeometry(0.62, 40).rotateX(-PI / 2), "#ffe27a", 0.35, 2);
  const haz = plano(new THREE.PlaneGeometry(2.5, 5).translate(0, 2.5, 0), "#ffffff", 0.62, 1); haz.material.map = lienzo(128, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#fff6c800"); g.addColorStop(0.35, "#fff2b0a0"); g.addColorStop(0.75, "#ffe27ad0"); g.addColorStop(1, "#ffe27a00"); x.filter = "blur(5px)"; x.fillStyle = g; x.beginPath(); x.moveTo(w * 0.34, 0); x.lineTo(w * 0.66, 0); x.lineTo(w * 0.94, h); x.lineTo(w * 0.06, h); x.fill(); });
  function toca(x, z, s, dt, pulso, tilt = 0.7) { haz.visible = luz.visible = piso.visible = x !== null; if (x !== null) { haz.position.set(x, 0.1, z - 0.55); haz.rotation.x = -tilt * 0.5; haz.scale.setScalar(s); haz.material.opacity = 0.62 + pulso * 0.1; } if (x === null) { luz.userData.ya = false; return; } const k = luz.userData.ya ? 1 - Math.exp(-dt * 14) : 1; luz.userData.ya = true; for (const m of [luz, piso]) { m.position.x += (x - m.position.x) * k; m.position.z += (z - m.position.z) * k; m.position.y = 0.022; m.scale.setScalar(s * (m === luz ? 1 + pulso * 0.07 : 1)); } }

  // ---------- El ROOM ----------
  const roomU = { c: { value: C("#55c8ff") }, a: { value: 0 } }, room = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: roomU, vertexShader: "varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}", fragmentShader: "uniform vec3 c;uniform float a;varying vec3 n,v;void main(){float f=pow(1.-abs(dot(n,v)),1.7);gl_FragColor=vec4(mix(c,vec3(1.),f*.45),a*(.1+f*.75));\n#include <colorspace_fragment>\n}" })); room.visible = false; room.renderOrder = 8; scene.add(room); let roomT = 9;
  /** Se abre el ROOM de ese color desde la ruleta. */
  function abreRoom(c) { roomU.c.value.set(c); roomT = 0; room.visible = true; room.position.copy(at0); }

  // ---------- Lo que salta ----------
  const sprites = many(120, () => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, map: DIBUJOS.nube })); q.visible = false; scene.add(q); return q; });
  function dibujo(name, at, { de = 0.5, a = 1.5, vida = 0.3, giro = Math.random() * 6, gira = 0, v = null, alpha = 1, detras = true, espera = 0, cae = 0 } = {}) { const s = sprites.find((q) => !q.visible); if (!s) return; s.material.map = DIBUJOS[name]; s.material.rotation = giro; s.material.depthTest = detras; s.renderOrder = detras ? 9 : 12; s.position.copy(at); s.scale.setScalar(0.001); s.visible = true; s.userData = { de, a, vida, todo: vida, gira, v, alpha, espera, cae }; }
  const humo = (at, k, { size = 0.8 } = {}) => { for (let i = 0; i < (calm ? Math.ceil(k / 2) : k); i++) dibujo("nube", at.clone().add(V(azar(0.25), Math.random() * 0.15, azar(0.25))), { de: size * 0.45, a: size * (0.8 + Math.random() * 0.6), vida: 0.35 + Math.random() * 0.35, gira: azar(1.2), v: V(azar(0.8), 0.4 + Math.random() * 0.7, azar(0.8)) }); };
  const chispas = (at, k, spread = 1) => { for (let i = 0; i < (calm ? Math.ceil(k / 3) : k); i++) dibujo("destello", at.clone().add(V(azar(0.5) * spread, azar(0.6) * spread, azar(0.3))), { de: 0.1, a: 0.3 + Math.random() * 0.45, vida: 0.35 + Math.random() * 0.5, giro: 0, gira: azar(1), espera: Math.random() * 0.35, detras: false }); };
  const llora = (at, k) => { for (let i = 0; i < (calm ? Math.ceil(k / 3) : k); i++) dibujo("lagrima", at.clone().add(V((i % 2 ? 1 : -1) * 0.3, 0, 0.5)), { de: 0.16, a: 0.2, vida: 0.7, giro: 0, v: V((i % 2 ? 1 : -1) * (0.8 + Math.random()), 2 + Math.random(), 0.3), cae: 8, espera: i * 0.05, detras: false }); };

  let tono = C(COLOR[0]), lado = 1, vuelta = 0, prende = 0;
  /** El color que va y para qué lado se juega. */
  function va(k, dir, dt) { const q = 1 - Math.exp(-dt * 12); tono.lerp(CC[k] ?? CC[0], q); aroM.color.copy(tono); brilloM.color.copy(tono); lado += (dir - lado) * (1 - Math.exp(-dt * 9)); flechas.scale.x = Math.abs(lado) < 0.05 ? 0.05 : lado; if (!calm) vuelta -= dt * 0.55 * lado; flechas.rotation.y = vuelta; prende = Math.max(0, prende - dt * 1.6); brilloM.opacity = 0.3 + prende * 0.5; } const CC = COLOR.map(C);
  const golpea = (k = 1) => (prende = k);
  function mueve(dt, ms, animo = 0) {
    bepoC.rotation.z = Math.sin(ms / 900) * 0.07 + Math.sin(ms / 110) * 0.06 * animo; bepoC.position.y = 1.72 + Math.abs(Math.sin(ms / 160)) * 0.12 * animo; nave.rotation.z = calm ? 0 : Math.sin(ms / 2600) * 0.006;
    if (room.visible) { roomT += dt; const k = Math.min(1, roomT / 0.9), e = 1 - (1 - k) ** 3; room.scale.setScalar(0.4 + e * 8.5); roomU.a.value = (1 - k) * 0.9; if (k >= 1) room.visible = false; }
    for (const q of sprites) if (q.visible) { const u = q.userData; if ((u.espera -= dt) > 0) continue; if ((u.vida -= dt) <= 0) { q.visible = false; continue; } const k = 1 - u.vida / u.todo, e = 1 - (1 - k) ** 3, z = u.de + (u.a - u.de) * e; q.scale.set(z, z, 1); q.material.rotation += u.gira * dt; q.material.opacity = u.alpha * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4); if (u.v) { u.v.y -= u.cae * dt; q.position.addScaledVector(u.v, dt); } }
  }
  const nueva = () => { nn = 0; }, lista = () => { frente.count = dorso.count = nn; frente.visible = dorso.visible = nn > 0; frente.instanceMatrix.needsUpdate = aCarta.needsUpdate = true; };
  /** El mazo: más bajito mientras menos quedan. */
  function ponMazo(n, u, v, s) { mazo.visible = n > 0; if (!n) return; const h = 0.05 + Math.min(1, n / 80) * 0.42; mazo.position.set(u, 0.1, -v); mazo.scale.set(s * 0.97, h, s * 1.36); puesta(null, u, v, h * kR + 0.012, 0, s, 0); return h * kR; }
  const limpia = () => { nueva(); lista(); toca(null); room.visible = false; for (const q of sprites) q.visible = false; };
  /** En la toma de Law no estorba la mesa. */
  const mesaVe = (on) => { mesa.visible = rul.visible = pie.visible = on; };
  /** En el podio: sin la mesa. */
  const escena = (on) => { mesa.visible = rul.visible = pie.visible = tarima.visible = !on; for (const b of bancos) b.visible = false; if (on) { nueva(); lista(); toca(null); nave.position.z = 1.6; } };
  return { ponMesa, nueva, lista, naipe, puesta, centro, ponMazo, mazo, toca, va, golpea, abreRoom, dibujo, humo, chispas, llora, mueve, limpia, escena, mesaVe, pon, toon, get k() { return kR; }, contorno, nave, torre, bepo, tarima, junta, cyl, ball, caja, lado: () => lado, normal: -PI / 2 + LADEA, dibujos: { ...DIBUJOS, atlas } };
}
