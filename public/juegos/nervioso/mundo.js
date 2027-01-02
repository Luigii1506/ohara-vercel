// «El Nervioso de Hawkins»: todo lo que se ve menos Ohara chan, hecho con código: la guarida de noche con sus velas y muñecos de paja, el espantapájaros gigante, la mesa, las cartas y las manotas.
//   acomoda(n, yo, ancho, libre)   dónde va cada quien. Las reglas no traen posiciones: cada pantalla acomoda la mesa a su forma. Tú siempre abajo, al centro; quien solo mira no ve a nadie de espaldas.
//   mundo.nueva() · mundo.naipe(…) · mundo.lista()   las cartas se ponen completas en cada cuadro: nunca se fabrica nada a media partida.
import * as THREE from "three";
import { crearBrazo, crearMano } from "../coliseo/mano.js";
import { calm } from "../motor/escena.js";

const INK = "#130f1c", PI = Math.PI, TAU = PI * 2, ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), azar = (a) => (Math.random() - 0.5) * 2 * a, C = (c) => new THREE.Color(c), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
function lienzo(w, h, draw) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function junta(list) {
  const pos = [], nor = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); return g;
}
const cyl = (a, b, h, x, y, z, n = 20) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z), ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, n = 16) => new THREE.SphereGeometry(r, n, Math.round(n * 0.75)).scale(sx, sy, sz).translate(x, y, z), caja = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const tubo = (pts, r, n = 14) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n, r, 7), cono = (r, h, x, y, z, n = 8) => new THREE.ConeGeometry(r, h, n).translate(x, y, z);

// ---------- Dónde va cada quien ----------
/** Lo alto de la mesa y del banquito. */
export const ALTO = 0.66, BANCO = 0.18;
/** Del más cercano a mi izquierda, dando la vuelta como las manecillas del reloj (así se juega), al de mi derecha. Al fondo, al centro, queda Hawkins. */
export function acomoda(n, yo, ancho, libre) {
  const van = Array.from({ length: n }, (_, k) => (yo < 0 ? k : (yo + 1 + k) % n)).filter((i) => i !== yo), m = van.length, izq = Math.ceil(m / 2), der = m - izq;
  /** La misma mesa con esas medidas. */
  const arma = (A, B) => {
    const a = A + 0.52, b = B + 0.5, p = ancho ? 2.5 : 3, sitios = [], en = (g) => { const s = Math.sin(g), c = Math.cos(g), r = (Math.abs(s / a) ** p + Math.abs(c / b) ** p) ** (-1 / p); return [s * r, c * r]; };
    // Repartidas parejo por la orilla (no por ángulo): en una mesa alargada, los ángulos las amontonan.
    const orilla = (lado, k) => { const de = (yo < 0 ? (ancho ? 62 : 42) : ancho ? 74 : 62) * (PI / 180), a2 = (m <= 1 ? 158 : ancho ? 158 : 154) * (PI / 180), P = many(61, (i) => en(de + ((a2 - de) * i) / 60)), largo = [0]; for (let i = 1; i < 61; i++) largo.push(largo[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return many(k, (j) => { const f = k === 1 ? (m === 1 ? 0.9 : 0.5) : j / (k - 1), q = f * largo[60]; let i = largo.findIndex((x) => x >= q); i = Math.max(1, i); const w = (q - largo[i - 1]) / (largo[i] - largo[i - 1] || 1); return [lado * (P[i - 1][0] + (P[i][0] - P[i - 1][0]) * w), P[i - 1][1] + (P[i][1] - P[i - 1][1]) * w]; }); };
    const zc = ancho ? 0.14 : 0.62, puestos = [...orilla(-1, izq), ...orilla(1, der).reverse()], s = ancho ? 0.94 : m > 6 ? 0.84 : m > 4 ? 0.9 : 0.98;
    puestos.forEach(([x, z], k) => { const ry = Math.atan2(-x, 5.4 - z); sitios[van[k]] = { i: van[k], x, z, ry, s, mazo: { x: x * (ancho ? 0.77 : 0.72), z: 0.1 + (z - 0.1) * (ancho ? 0.72 : 0.74) + 0.1 }, propio: false }; });
    if (yo >= 0) sitios[yo] = { i: yo, x: 0, z: B + 0.35, ry: 0, s: 1.05, mazo: { x: ancho ? 1.5 : 1.55, z: B - 0.55 }, propio: true };
    return { n, yo, ancho, A, B, sitios, zc, host: V(0, ancho && m > 1 ? 0.9 : 0.34, -B - 1.05) };
  };
  const tilt = ancho ? 0.7 : 0.8, mide = (L) => caja2(L, tilt), W = Math.max(60, libre.w), H = Math.max(60, libre.h); let L = null;
  // Lo más grande que quepa sin que la gente se haga más chica: parada crece hacia el fondo; acostada, a lo ancho.
  const lista = ancho ? many(34, (i) => [2.6 + i * 0.1, 1.75]) : many(30, (i) => [2.5, 2.1 + i * 0.1]); for (const [A, B] of lista) { const q = arma(A, B), c = mide(q); if (L && (ancho ? c.w / c.h > W / H : c.h / c.w > H / W)) break; L = q; }
  return Object.assign(L, { tilt, caja: mide(L) });
}
/** El pedazo de pantalla que ocupa todo: [centro, ancho, alto] vistos con esa inclinación (lo de cerca se ve más grande: `f`). */
function caja2(L, tilt) {
  const sen = Math.sin(tilt), cos = Math.cos(tilt), P = [], mete = (x, y, z) => { const f = 21 / (21 - y * sen - z * cos); P.push([x * f, (y * cos - z * sen) * f]); }; for (const q of L.sitios) { if (q.propio) { mete(0, ALTO, L.B + 0.1); continue; } for (const e of [-1, 1]) mete(q.x + e * 0.86 * q.s, 1.6, q.z); mete(q.x, BANCO + 2.15 * q.s, q.z); mete(q.x, 0.45, q.z + (L.yo < 0 ? 1 : 0.5)); }
  mete(-L.A, ALTO, 0); mete(L.A, ALTO, 0); mete(0, ALTO, L.B); mete(0, L.host.y + 2.35, L.host.z); const xs = P.map((p) => p[0]), vs = P.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), v0 = Math.min(...vs), v1 = Math.max(...vs), v = (v0 + v1) / 2;
  return { x: (x0 + x1) / 2, y: v * cos, z: -v * sen, w: x1 - x0, h: v1 - v0 };
}


// ---------- Las cartas ----------
// Lo importante es leerlas de un vistazo: el número llena la carta y cada palo lleva su color.
export const PALOS = ["#1d2433", "#e0322f", "#2170dc", "#138a46"];
const CW = 200, CH = 280, redondo = (x, X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };
function simbolo(x, p, cx, cy, r) {
  x.save(); x.translate(cx, cy); x.scale(r / 50, r / 50); x.beginPath();
  if (p === 0) { x.moveTo(0, -50); x.bezierCurveTo(12, -26, 46, -10, 46, 16); x.bezierCurveTo(46, 40, 18, 42, 7, 24); x.lineTo(16, 50); x.lineTo(-16, 50); x.lineTo(-7, 24); x.bezierCurveTo(-18, 42, -46, 40, -46, 16); x.bezierCurveTo(-46, -10, -12, -26, 0, -50); }
  if (p === 1) { x.moveTo(0, 48); x.bezierCurveTo(-14, 26, -50, 6, -50, -20); x.bezierCurveTo(-50, -50, -12, -52, 0, -24); x.bezierCurveTo(12, -52, 50, -50, 50, -20); x.bezierCurveTo(50, 6, 14, 26, 0, 48); }
  if (p === 2) { x.moveTo(0, -52); x.quadraticCurveTo(14, -20, 40, 0); x.quadraticCurveTo(14, 20, 0, 52); x.quadraticCurveTo(-14, 20, -40, 0); x.quadraticCurveTo(-14, -20, 0, -52); }
  if (p === 3) { x.arc(0, -25, 23, 0, 7); x.moveTo(-2, 8); x.arc(-25, 8, 23, 0, 7); x.moveTo(48, 8); x.arc(25, 8, 23, 0, 7); x.moveTo(8, 0); x.lineTo(16, 50); x.lineTo(-16, 50); x.lineTo(-8, 0); }
  x.closePath(); x.fill(); x.restore();
}
function dibujaCarta(x, t, p) {
  const col = PALOS[p]; x.fillStyle = INK; redondo(x, 1, 1, CW - 2, CH - 2, 22); x.fill(); x.fillStyle = "#fffdf4"; redondo(x, 7, 7, CW - 14, CH - 14, 17); x.fill(); x.strokeStyle = "#d8b25c"; x.lineWidth = 3; redondo(x, 15, 15, CW - 30, CH - 30, 11); x.stroke();
  x.fillStyle = col; simbolo(x, p, 41, 44, 19); simbolo(x, p, CW - 41, CH - 44, 19); x.font = '400 212px "Lilita One","Arial Black",sans-serif'; x.textAlign = "center"; x.textBaseline = "alphabetic"; x.save(); x.translate(CW / 2, CH / 2 + 74); if (t === "10") x.scale(0.72, 1); x.fillText(t, t === "10" ? -4 : 0, 0); x.restore();
}
/** El dorso: la cruz de Hawkins sobre azul noche. */
function dibujaDorso(x) {
  x.fillStyle = INK; redondo(x, 1, 1, CW - 2, CH - 2, 22); x.fill(); x.fillStyle = "#fffdf4"; redondo(x, 7, 7, CW - 14, CH - 14, 17); x.fill(); x.fillStyle = "#1f3f63"; redondo(x, 16, 16, CW - 32, CH - 32, 12); x.fill(); x.strokeStyle = "#e9b83f"; x.lineWidth = 4; redondo(x, 26, 26, CW - 52, CH - 52, 8); x.stroke();
  x.save(); x.translate(100, 140); x.globalAlpha = 0.5; for (let i = 0; i < 16; i++) { x.rotate(TAU / 16); x.beginPath(); x.moveTo(0, 60); x.lineTo(0, 84); x.stroke(); } x.globalAlpha = 1; x.beginPath(); x.arc(0, 0, 54, 0, 7); x.stroke(); x.fillStyle = "#e9b83f"; x.fillRect(-8, -40, 16, 80); x.fillRect(-28, -18, 56, 15); x.restore();
}

// ---------- Dibujos que saltan ----------
const pico = (x, n, R, r) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i * PI) / n, k = i % 2 ? r : R * (0.82 + ((i * 7) % 5) * 0.045); x.lineTo(128 + Math.cos(a) * k, 128 + Math.sin(a) * k); } x.closePath(); x.fill(); };
const DIBUJOS = {
  nube: lienzo(256, 256, (x) => { for (const [c, k, d] of [["#b3a68f", 1, 0], ["#fff4dc", 0.82, -10]]) { x.fillStyle = c; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; x.beginPath(); x.arc(128 + Math.cos(a) * 62 * k + d, 128 + Math.sin(a) * 62 * k + d, (34 + (i % 3) * 7) * k, 0, 7); x.fill(); } x.beginPath(); x.arc(128 + d, 128 + d, 72 * k, 0, 7); x.fill(); } }),
  destello: lienzo(256, 256, (x) => { x.fillStyle = "#ffffff"; pico(x, 4, 126, 20); x.fillStyle = "#ffe89a"; pico(x, 4, 84, 15); }),
  pega: lienzo(256, 256, (x) => { x.fillStyle = INK; pico(x, 11, 126, 74); x.fillStyle = "#ffc53a"; pico(x, 11, 113, 65); x.fillStyle = "#fffbe0"; pico(x, 11, 80, 44); }),
  falla: lienzo(256, 256, (x) => { x.fillStyle = INK; pico(x, 11, 126, 74); x.fillStyle = "#ff6a3c"; pico(x, 11, 113, 65); x.fillStyle = "#ffd9a8"; pico(x, 11, 80, 44); }),
  paja: lienzo(128, 128, (x) => { x.lineCap = "round"; for (const [w, c] of [[19, INK], [10, "#f0c860"]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(18, 84); x.quadraticCurveTo(64, 34, 110, 52); x.stroke(); } }),
  brillo: lienzo(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 2, 64, 64, 62); g.addColorStop(0, "#ffe7a8"); g.addColorStop(0.35, "#ffb84a90"); g.addColorStop(1, "#ff9a2000"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }),
};

export function crearMundo(stage) {
  const { scene, renderer, grad } = stage, toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra });
  const lines = new Map(); function contorno(w) { if (!lines.has(w)) { const m = ink.clone(); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normal * ${w.toFixed(3)};`); }; m.customProgramCacheKey = () => `l${w}`; lines.set(w, m); } return lines.get(w); }
  const pon = (to, geo, mat, line = 0, shadow = true) => { const m = new THREE.Mesh(geo, typeof mat === "string" ? toon(mat) : mat); m.castShadow = shadow; m.receiveShadow = true; to.add(m); if (line) m.add(new THREE.Mesh(geo, contorno(line))); return m; };
  let sun, hemi; scene.traverse((o) => { if (o.isDirectionalLight) sun = o; if (o.isHemisphereLight) hemi = o; if (o.geometry?.parameters?.width === 560 || o.geometry?.parameters?.radius === 300) o.visible = false; }); scene.background = C("#0f1f2e");
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 10, bottom: -9, near: 1, far: 40 }); scene.add(sun.target);
  sun.color.set("#ffe2b0"); sun.intensity = 2.1; sun.position.set(-3.5, 14, 6); hemi.color.set("#fff2dc"); hemi.groundColor.set("#6f8fa8"); hemi.intensity = 1.85;

  // ---------- La guarida ----------
  const sala = new THREE.Group(), fondo = new THREE.Group(); scene.add(sala); sala.add(fondo); const luces = [];
  { const t = lienzo(512, 512, (x) => { x.fillStyle = "#35505a"; x.fillRect(0, 0, 512, 512); for (const [X, Y, w, h] of [[0, 0, 256, 512], [256, 0, 256, 256], [256, 256, 256, 256]]) { x.fillStyle = "#3f6069"; x.fillRect(X + 9, Y + 9, w - 18, h - 18); x.strokeStyle = "#48707a"; x.lineWidth = 2; for (let i = 14; i < (w > h ? h : w) - 10; i += 9) { x.beginPath(); x.moveTo(X + i, Y + 12); x.lineTo(X + i, Y + h - 12); x.stroke(); } x.strokeStyle = "#1e3038"; x.lineWidth = 10; x.strokeRect(X + 4, Y + 4, w - 8, h - 8); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9); const f = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-PI / 2), toon("#ffffff", { map: t })); f.receiveShadow = true; sala.add(f); }
  { const t = lienzo(1024, 512, (x) => { x.fillStyle = "#1a2f42"; x.fillRect(0, 0, 1024, 512); for (let i = 0; i < 4; i++) { const X = 20 + i * 251; x.fillStyle = "#f4dca4"; x.fillRect(X, 60, 231, 400); const g = x.createLinearGradient(0, 60, 0, 460); g.addColorStop(0, "#ffe9b8"); g.addColorStop(1, "#e2a95c"); x.fillStyle = g; x.fillRect(X + 9, 69, 213, 382); x.fillStyle = "#5a3a24"; for (let k = 1; k < 4; k++) x.fillRect(X + k * 57.7, 60, 6, 400); for (let k = 1; k < 5; k++) x.fillRect(X, 60 + k * 80, 231, 6); x.strokeStyle = "#5a3a24"; x.lineWidth = 14; x.strokeRect(X, 60, 231, 400); } }); t.wrapS = THREE.RepeatWrapping; t.repeat.set(4, 1); const m = new THREE.Mesh(new THREE.PlaneGeometry(44, 6).translate(0, 3, 0), toon("#ffffff", { map: t })); m.receiveShadow = true; fondo.add(m); const alto = new THREE.Mesh(new THREE.PlaneGeometry(44, 9).translate(0, 10.4, 0), toon("#15293a")); fondo.add(alto);
    pon(fondo, junta([caja(44, 0.42, 0.4, 0, 6.05, 0.1), ...many(6, (i) => caja(0.42, 6.2, 0.42, -12.5 + i * 5, 3.1, 0.1))]), "#6b4428", 0.03, false); }
  // El espantapájaros gigante: atrás de Hawkins. Levanta los brazos cuando alguien se lleva la pila.
  const espanta = new THREE.Group(), brazos = []; scene.add(espanta); let ojos;
  { const PAJA = "#e6bd5e", HEBRA = "#c08f38", TELA = "#5d4a86"; pon(espanta, junta([ball(1.0, 0, 3.6, 0, 1, 0.92, 0.9, 26)]), PAJA, 0.05); pon(espanta, junta(many(13, (i) => { const a = (i / 13) * TAU; return tubo([[Math.sin(a) * 0.5, 4.45, Math.cos(a) * 0.45], [Math.sin(a) * 1.02, 3.6, Math.cos(a) * 0.92], [Math.sin(a) * 0.5, 2.78, Math.cos(a) * 0.45]], 0.028); })), HEBRA, 0, false);
    pon(espanta, junta(many(15, (i) => cono(0.17, 0.95, 0, 0.3, 0, 6).rotateZ(-1.25 + i * 0.18).translate(Math.sin(-1.25 + i * 0.18) * -0.2, 4.3, -0.1 + (i % 3) * 0.1))), PAJA, 0.03); ojos = new THREE.MeshBasicMaterial({ color: "#ff5a30" }); const neg = new THREE.MeshBasicMaterial({ color: INK }); pon(espanta, junta([-1, 1].map((s) => new THREE.CircleGeometry(0.25, 22).scale(1, 0.8, 1).rotateZ(s * 0.35).translate(s * 0.36, 3.72, 0.9))), neg, 0, false); pon(espanta, junta([-1, 1].map((s) => new THREE.CircleGeometry(0.11, 18).translate(s * 0.36, 3.7, 0.93))), ojos, 0, false); pon(espanta, junta([tubo([[-0.5, 3.3, 0.83], [-0.2, 3.12, 0.93], [0.2, 3.12, 0.93], [0.5, 3.3, 0.83]], 0.04), ...many(5, (i) => caja(0.045, 0.24, 0.03, -0.4 + i * 0.2, 3.19 + Math.abs(i - 2) * 0.05, 0.93))]), neg, 0, false);
    pon(espanta, new THREE.TorusGeometry(0.62, 0.16, 10, 30).rotateX(PI / 2).translate(0, 2.7, 0), "#b4362c", 0.03); pon(espanta, cyl(0.62, 1.5, 2.6, 0, 1.4, 0, 26), TELA, 0.05); pon(espanta, junta(many(18, (i) => { const a = (i / 18) * TAU; return cono(0.14, 0.6, 0, 0, 0, 5).rotateX(PI).translate(Math.sin(a) * 1.42, 0.12, Math.cos(a) * 1.42); })), PAJA, 0.02);
    for (const s of [-1, 1]) { const b = new THREE.Group(); b.position.set(s * 0.5, 2.45, 0); pon(b, junta([tubo([[0, 0, 0], [s * 0.9, 0.05, 0.1], [s * 1.9, -0.1, 0.3]], 0.3, 18)]), TELA, 0.045); pon(b, junta(many(9, (i) => cono(0.13, 0.95, 0, 0.42, 0, 6).rotateZ(-s * (PI / 2) + (i - 4) * 0.17).translate(s * 1.85, -0.1, 0.25 + ((i * 5) % 3) * 0.08))), PAJA, 0.03); espanta.add(b); brazos.push([b, s]); } }
  // Muñecos de paja colgando y velas
  const colgados = many(8, (i) => { const g = new THREE.Group(), u = new THREE.Group(); g.add(u); pon(u, cyl(0.018, 0.018, 2.4, 0, 1.55, 0, 6), "#8a6a3a", 0, false); pon(u, junta([ball(0.2, 0, 0.2, 0), cyl(0.1, 0.16, 0.46, 0, -0.16, 0, 10), cyl(0.06, 0.06, 0.72, 0, -0.02, 0, 8).rotateZ(PI / 2).translate(-0.02, 0, 0), cyl(0.07, 0.05, 0.34, -0.08, -0.5, 0, 8), cyl(0.07, 0.05, 0.34, 0.08, -0.5, 0, 8)]), "#e6bd5e", 0.02); pon(u, junta([new THREE.TorusGeometry(0.13, 0.03, 6, 18).rotateX(PI / 2).translate(0, 0.02, 0), new THREE.TorusGeometry(0.16, 0.028, 6, 18).rotateX(PI / 2).translate(0, -0.34, 0)]), ["#b4362c", "#2f6f9c"][i % 2], 0, false); sala.add(g); g.userData = { u, f: i * 1.7 }; return g; });
  const flama = lienzo(64, 96, (x) => { const f = (c, k, y) => { x.fillStyle = c; x.beginPath(); x.moveTo(32, 6 + (1 - k) * 46); x.bezierCurveTo(32 + 34 * k, 48, 32 + 26 * k, y, 32, y); x.bezierCurveTo(32 - 26 * k, y, 32 - 34 * k, 48, 32, 6 + (1 - k) * 46); x.fill(); }; f("#ff8a26", 1, 92); f("#ffd24a", 0.68, 88); f("#fffbe0", 0.38, 84); });
  function vela(to, x, y, z, h, s = 1) { const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); pon(g, junta([cyl(0.1, 0.12, h, 0, h / 2, 0, 14), ball(0.05, 0.09, h * 0.6, 0.05), ball(0.045, -0.07, h * 0.75, 0.08)]), "#fff3dc", 0.016); pon(g, cyl(0.19, 0.22, 0.06, 0, 0.03, 0, 16), "#c99a3c", 0.014); const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flama, transparent: true, depthWrite: false })), b = new THREE.Sprite(new THREE.SpriteMaterial({ map: DIBUJOS.brillo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 })); f.center.set(0.5, 0.06); f.scale.set(0.2, 0.3, 1); f.position.y = h; b.position.y = h + 0.14; b.scale.setScalar(0.95); g.add(b, f); luces.push([f, b, Math.random() * 9]); to.add(g); return g; }
  const atras = new THREE.Group(); sala.add(atras); for (const s of [-1, 1]) for (const [x, z, h] of [[2.0, 0.1, 0.9], [2.45, 0.35, 0.55], [2.85, -0.05, 0.75], [1.6, -0.35, 0.5], [3.3, 0.3, 0.45]]) vela(atras, s * x, 0, z, h, 1.25);
  const tarima = new THREE.Group(); scene.add(tarima); pon(tarima, cyl(1.18, 1.26, 0.3, 0, 0.15, 0, 44), "#6b4428", 0.03); pon(tarima, new THREE.TorusGeometry(1.2, 0.06, 8, 50).rotateX(PI / 2).translate(0, 0.31, 0), "#c99a3c", 0.012);

  // ---------- La mesa ----------
  const mesa = new THREE.Group(); scene.add(mesa); let L = null; const bancos = [];
  const rr = (w, h, r) => { const s = new THREE.Shape(); s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -PI / 2, 0); s.lineTo(w, h - r); s.absarc(w - r, h - r, r, 0, PI / 2); s.lineTo(-w + r, h); s.absarc(-w + r, h - r, r, PI / 2, PI); s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, PI, PI * 1.5); return s; };
  const losa = (w, h, r, alto, y, bisel = 0) => new THREE.ExtrudeGeometry(rr(w, h, r), { depth: alto, bevelEnabled: bisel > 0, bevelSize: bisel, bevelThickness: bisel, bevelSegments: 4, curveSegments: 24 }).rotateX(-PI / 2).translate(0, y, 0);
  /** El paño verde botella con el círculo de Hawkins justo donde caen las cartas. */
  const pano = (A, B, zc) => lienzo(1024, Math.round((1024 * B) / A), (x, W, H) => { const k = W / (A * 2), cy = H / 2 + zc * k, g = x.createRadialGradient(W / 2, cy, 40, W / 2, cy, Math.max(W, H) * 0.6); g.addColorStop(0, "#2f8a78"); g.addColorStop(1, "#155048"); x.fillStyle = g; x.fillRect(0, 0, W, H); for (let i = 0; i < 2600; i++) { x.fillStyle = i % 2 ? "rgba(255,255,255,.035)" : "rgba(0,20,20,.07)"; x.fillRect(Math.random() * W, Math.random() * H, 3, 2); }
    x.strokeStyle = "#f0c860"; x.lineWidth = 0.04 * k; redondo(x, 0.26 * k, 0.26 * k, W - 0.52 * k, H - 0.52 * k, (Math.min(A, B) - 0.26) * k); x.stroke(); x.translate(W / 2, cy); x.globalAlpha = 0.75; for (const [r, w] of [[1.42, 0.05], [1.3, 0.02]]) { x.lineWidth = w * k; x.beginPath(); x.arc(0, 0, r * k, 0, 7); x.stroke(); } x.lineWidth = 0.03 * k; x.globalAlpha = 0.5; for (let i = 0; i < 24; i++) { x.rotate(TAU / 24); x.beginPath(); x.moveTo(0, 1.46 * k); x.lineTo(0, (i % 6 ? 1.56 : 1.7) * k); x.stroke(); } });
  function ponMesa(l) {
    L = l; for (const o of [...mesa.children]) { mesa.remove(o); o.traverse((q) => { q.geometry?.dispose(); q.material?.map?.dispose?.(); }); } const { A, B } = l, r = Math.min(A, B);
    pon(mesa, losa(A + 0.02, B + 0.02, r * 0.97, 0.14, ALTO - 0.29, 0.11), "#5b3520", 0.035); pon(mesa, losa(A - 0.07, B - 0.07, r * 0.97 - 0.07, 0.05, ALTO - 0.085, 0.02), "#c99a3c", 0); const geo = losa(A - 0.14, B - 0.14, r * 0.97 - 0.14, 0.02, ALTO - 0.02), uv = geo.attributes.uv, p = geo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / (A * 2) + 0.5, 0.5 - p.getZ(i) / (B * 2)); const f = pon(mesa, geo, toon("#ffffff", { map: pano(A, B, l.zc) })); f.castShadow = false;
    pon(mesa, junta([cyl(0.5, 0.72, ALTO - 0.2, 0, (ALTO - 0.2) / 2, 0, 30)]).scale(A * 0.5, 1, B * 0.5), "#6b4428", 0.02); tarima.position.set(l.host.x, l.host.y - 0.34, l.host.z); atras.position.set(0, l.host.y - 0.3, l.host.z - 0.5); espanta.position.set(0, l.host.y - 0.5, l.host.z - 2.1); fondo.position.z = l.host.z - 4;
    colgados.forEach((g, i) => { const s = i % 2 ? 1 : -1, k = i >> 1; g.position.set(s * (2.3 + k * 1.35), 3.5 + ((i * 7) % 4) * 0.22 + l.host.y * 0.5, l.host.z - 1.2 - (k % 2) * 0.5); });
    for (const b of bancos) b.visible = false; l.sitios.forEach((q, i) => { let b = bancos[i]; if (!b) { b = new THREE.Group(); pon(b, cyl(0.46, 0.5, 0.16, 0, 0.09, 0, 26), "#b4362c", 0.022); scene.add(b); bancos.push(b); } b.visible = !q.propio; b.position.set(q.x, 0, q.z); }); sun.position.set(-3.5, 14, 6 + l.zc);
  }

  // ---------- Naipes ----------
  // 13 columnas × 4 palos; abajo, el dorso y los cuatro «1» (con 3 o más personas no hay As: es el 1).
  const atlas = lienzo(CW * 13, CH * 5, (x) => { const pinta = (c, f, haz) => { x.save(); x.translate(c * CW, f * CH); haz(); x.restore(); }; for (let v = 0; v < 13; v++) for (let p = 0; p < 4; p++) pinta(v, p, () => dibujaCarta(x, v === 0 ? "A" : v > 9 ? "JQK"[v - 10] : String(v + 1), p)); pinta(0, 4, () => dibujaDorso(x)); for (let p = 0; p < 4; p++) pinta(1 + p, 4, () => dibujaCarta(x, "1", p)); }); atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const forma = (() => { const s = new THREE.Shape(), w = 0.5, h = 0.7, r = 0.055; s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); return new THREE.ShapeGeometry(s, 5); })();
  const recorta = (g, col, fila) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (col + clamp(p.getX(i) + 0.5, 0.008, 0.992)) / 13, 1 - (fila + clamp(0.5 - p.getY(i) / 1.4, 0.006, 0.994)) / 5); uv.needsUpdate = true; };
  const dorsoG = forma.clone(); recorta(dorsoG, 0, 4); dorsoG.rotateY(PI); const caraM = new THREE.MeshBasicMaterial({ map: atlas, alphaTest: 0.5 }), dorsoM = new THREE.MeshBasicMaterial({ map: atlas, alphaTest: 0.5 }), marcoG = forma.clone().scale(1.13, 1.1, 1), marcoM = new THREE.MeshBasicMaterial({ color: "#ffd23a", side: THREE.DoubleSide });
  const naipes = many(30, () => { const g = new THREE.Group(), h = new THREE.Group(), fg = forma.clone(), f = new THREE.Mesh(fg, caraM), d = new THREE.Mesh(dorsoG, dorsoM), m = new THREE.Mesh(marcoG, marcoM); m.position.z = -0.012; f.position.z = 0.004; d.position.z = -0.004; f.castShadow = true; h.add(f, d, m); g.add(h); g.rotation.order = "YXZ"; g.visible = false; scene.add(g); return { g, h, fg, m, c: "" }; }); let nn = 0;
  /** `c` = la carta (null = no se sabe) · `corta` = sin As · `cara` = 0 tapada … 1 boca arriba · `marco` = a esa hay que pegarle. */
  function naipe(c, corta, at, { rx = 0, ry = 0, rz = 0, s = 1, cara = 0, marco = false } = {}) { const q = naipes[nn++]; if (!q) return; q.g.visible = true; q.g.position.copy(at); q.g.rotation.set(rx, ry, rz); q.g.scale.setScalar(s); q.h.rotation.y = PI * (1 - cara); const k = `${c}${corta}`; if (c !== null && q.c !== k) { q.c = k; const v = c >> 2, p = c & 3; if (corta && !v) recorta(q.fg, 1 + p, 4); else recorta(q.fg, v, p); } q.m.visible = marco && cara > 0.9; }
  // El montoncito de cada quien: mientras más cartas, más alto
  const montones = many(8, () => { const g = new THREE.Group(), canto = new THREE.Group(); g.add(canto); pon(canto, caja(0.98, 1, 1.38, 0, 0.5, 0), toon("#ffffff", { map: lienzo(16, 128, (x) => { x.fillStyle = "#fffaf0"; x.fillRect(0, 0, 16, 128); x.fillStyle = "#c9b994"; for (let i = 0; i < 128; i += 10) x.fillRect(0, i, 16, 3); }) }), 0); const d = new THREE.Mesh(dorsoG, dorsoM); d.rotation.x = PI / 2; g.add(d); g.visible = false; scene.add(g); return { g, canto, d, n: 0 }; });
  function monton(i, x, z, n, s, ry, dt) { const m = montones[i]; m.n += (n - m.n) * Math.min(1, dt * 9); if (Math.abs(n - m.n) < 0.05) m.n = n; m.g.visible = m.n > 0.3; if (!m.g.visible) return; const h = 0.02 + Math.min(40, m.n) * 0.034; m.g.position.set(x, ALTO + 0.005, z); m.g.rotation.y = ry; m.g.scale.setScalar(s); m.canto.scale.y = h; m.d.position.y = h + 0.006; }
  const altoMonton = (i) => 0.02 + Math.min(40, montones[i].n) * 0.034;

  // ---------- Las manotas ----------
  /** La mano abierta de alguien, de una sola pieza, con su brazo. La muñeca es el origen; los dedos van hacia +y y la palma ve a +z. */
  function manota(color) {
    const m = crearMano({ grad, color }); m.pon(1); const root = new THREE.Group(), grupos = new Map(); m.root.updateMatrixWorld(true); m.root.traverse((o) => { if (!o.isMesh) return; const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld); if (!grupos.has(o.material)) grupos.set(o.material, []); grupos.get(o.material).push(g); });
    for (const [mat, l] of grupos) { const q = new THREE.Mesh(junta(l), mat); q.castShadow = mat.side !== THREE.BackSide; root.add(q); } const brazo = crearBrazo({ grad, scene }); root.rotation.order = "YXZ"; scene.add(root); root.visible = brazo.root.visible = false; return { root, brazo, quita() { scene.remove(root, brazo.root); } };
  }

  // ---------- Lo que salta ----------
  const sprites = many(110, () => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, map: DIBUJOS.nube })); q.visible = false; scene.add(q); return q; });
  function dibujo(name, at, { de = 0.5, a = 1.5, vida = 0.3, giro = Math.random() * 6, gira = 0, v = null, alpha = 1, detras = true, espera = 0, cae = 0 } = {}) { const s = sprites.find((q) => !q.visible); if (!s) return; s.material.map = DIBUJOS[name]; s.material.rotation = giro; s.material.depthTest = detras; s.renderOrder = detras ? 9 : 12; s.position.copy(at); s.scale.setScalar(0.001); s.visible = true; s.userData = { de, a, vida, todo: vida, gira, v, alpha, espera, cae }; }
  const humo = (at, k, { size = 0.8 } = {}) => { for (let i = 0; i < (calm ? Math.ceil(k / 2) : k); i++) dibujo("nube", at.clone().add(V(azar(0.25), Math.random() * 0.15, azar(0.25))), { de: size * 0.45, a: size * (0.8 + Math.random() * 0.6), vida: 0.35 + Math.random() * 0.35, gira: azar(1.2), v: V(azar(1.3), 0.4 + Math.random() * 0.7, azar(1.3)) }); };
  const chispas = (at, k, spread = 1) => { for (let i = 0; i < (calm ? Math.ceil(k / 3) : k); i++) dibujo("destello", at.clone().add(V(azar(0.5) * spread, azar(0.6) * spread, azar(0.3))), { de: 0.1, a: 0.3 + Math.random() * 0.45, vida: 0.35 + Math.random() * 0.5, giro: 0, gira: azar(1), espera: Math.random() * 0.35, detras: false }); };
  const paja = (at, k, fuerza = 1) => { for (let i = 0; i < (calm ? Math.ceil(k / 3) : k); i++) dibujo("paja", at.clone().add(V(azar(0.3), 0, azar(0.2))), { de: 0.3, a: 0.34, vida: 0.7 + Math.random() * 0.5, gira: azar(7), v: V(azar(2.2) * fuerza, (1.8 + Math.random() * 2.4) * fuerza, azar(1.4)), cae: 7, detras: false }); };
  let furia = 0;
  /** `enojo` (0–1) = el espantapájaros levanta los brazos y se le prenden los ojos. */
  function mueve(dt, ms, enojo = 0) {
    furia += (enojo - furia) * Math.min(1, dt * 7); for (const [b, s] of brazos) b.rotation.z = s * (-0.12 + furia * 0.95 + Math.sin(ms / 900 + s) * 0.04 + (furia > 0.3 ? Math.sin(ms / 60) * 0.03 : 0)); espanta.rotation.z = Math.sin(ms / 1500) * 0.02; espanta.scale.setScalar(1 + furia * 0.06); ojos.color.setRGB(1, 0.36 + furia * 0.5, 0.18 + furia * 0.1);
    for (const g of colgados) g.userData.u.rotation.z = Math.sin(ms / 1100 + g.userData.f) * 0.07; for (const [f, b, o] of luces) { const k = calm ? 1 : 1 + Math.sin(ms / 70 + o) * 0.06 + Math.sin(ms / 187 + o * 3) * 0.08; f.scale.set(0.2 * (2 - k), 0.3 * k, 1); b.material.opacity = 0.5 * k; }
    for (const q of sprites) if (q.visible) { const u = q.userData; if ((u.espera -= dt) > 0) continue; if ((u.vida -= dt) <= 0) { q.visible = false; continue; } const k = 1 - u.vida / u.todo, e = 1 - (1 - k) ** 3, z = u.de + (u.a - u.de) * e; q.scale.set(z, z, 1); q.material.rotation += u.gira * dt; q.material.opacity = u.alpha * (k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5); if (u.v) { u.v.y -= u.cae * dt; q.position.addScaledVector(u.v, dt); } }
  }
  const nueva = () => { nn = 0; }, lista = () => { for (let i = nn; i < naipes.length; i++) naipes[i].g.visible = false; };
  const limpia = () => { nueva(); lista(); for (const m of montones) { m.g.visible = false; m.n = 0; } for (const q of sprites) q.visible = false; };
  /** En el podio: sin la mesa. */
  const escena = (on) => { mesa.visible = tarima.visible = !on; for (const b of bancos) b.visible = false; if (on) { limpia(); espanta.position.set(0, -0.3, -4.6); fondo.position.z = -6; atras.position.set(0, 0, -3); colgados.forEach((g) => (g.position.z = -3.6)); } };
  return { ponMesa, nueva, lista, naipe, monton, altoMonton, manota, dibujo, humo, chispas, paja, mueve, limpia, escena, pon, junta, cyl, caja, dibujos: { ...DIBUJOS, atlas, flama } };
}
