// «Dominó de recompensas»: todo lo que se ve menos Ohara chan, hecho con código (muelle, mar, islas, barcos, arco del juez, carteles).
import * as THREE from "three";
import { calm } from "../motor/escena.js";

export const W = 1.12, H = 1.42, D = 0.07, GAP = 0.46, MAXN = 200, FRENTE = -0.95, LARGO = 100;
/** z del cartel `k` contando desde el de adelante (0 = junto a ella). */
export const zDe = (k) => FRENTE - k * GAP;
export const LANES = { 1: [0], 2: [-0.95, 0.95], 3: [-1.55, 0, 1.55], 4: [-2.28, -0.76, 0.76, 2.28] };
const INK = "#14110f", ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
let seedR = 11; const rnd = () => ((seedR = (seedR * 16807) % 2147483647) / 2147483647), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function lienzo(w, h, draw) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
/** Varias piezas de un solo color juntas en una malla (menos llamadas de dibujo). */
function junta(list) {
  const pos = [], nor = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); return g;
}
const box = (w, h, d, x, y, z, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);
const cyl = (a, b, h, x, y, z, n = 10) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z);

export function crearMundo(stage, TEXTO) {
  const { scene, renderer, grad } = stage, toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra });
  const put = (geo, mat, line = 0, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; scene.add(m); if (line) { const o = new THREE.Mesh(geo, contorno(line)); m.add(o); } return m; };
  const lines = new Map(); // contorno parejo: empuja las caras hacia afuera (no escala, así no se despega)
  function contorno(w) { if (!lines.has(w)) { const m = ink.clone(); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normal * ${w.toFixed(3)};`); }; m.customProgramCacheKey = () => `l${w}`; lines.set(w, m); } return lines.get(w); }

  // ---------- Luz con sombra de verdad ----------
  let sun, sea, sky; scene.traverse((o) => { if (o.isDirectionalLight) sun = o; if (o.geometry?.parameters?.width === 560) sea = o; if (o.geometry?.parameters?.radius === 300) sky = o; });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; sun.castShadow = true; sun.intensity = 2.3; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 }); scene.add(sun.target);
  sea.geometry.dispose(); sea.geometry = new THREE.PlaneGeometry(580, 580).rotateX(-Math.PI / 2).translate(0, -1.75, -40);

  // ---------- Muelle ----------
  const wood = lienzo(256, 64, (x, w, h) => { x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(90,50,20,${0.08 + rnd() * 0.16})`; x.lineWidth = 1 + rnd() * 2; const y = rnd() * h; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y + rnd() * 8 - 4, w * 0.6, y + rnd() * 8 - 4, w, y); x.stroke(); } for (const a of [10, w - 10]) for (const b of [18, 46]) { x.fillStyle = "#5b3a20"; x.beginPath(); x.arc(a, b, 3, 0, 7); x.fill(); } });
  const PW = 7.3, planks = Math.ceil((LARGO + 6) / 0.5), deck = new THREE.InstancedMesh(new THREE.BoxGeometry(PW, 0.16, 0.47), toon("#ffffff", { map: wood }), planks), m4 = new THREE.Matrix4(), tint = new THREE.Color();
  for (let i = 0; i < planks; i++) { m4.makeRotationY((rnd() - 0.5) * 0.012); m4.setPosition((rnd() - 0.5) * 0.14, -0.08 - rnd() * 0.02, 5 - i * 0.5); deck.setMatrixAt(i, m4); deck.setColorAt(i, tint.set(["#d9a066", "#cf9458", "#e0aa72", "#c98d52"][Math.floor(rnd() * 4)])); }
  deck.receiveShadow = true; deck.frustumCulled = false; scene.add(deck);
  put(junta([-1, 1].map((s) => box(0.26, 0.34, LARGO + 6, s * (PW / 2 - 0.05), -0.32, 5 - (LARGO + 6) / 2))), toon("#7a4a28"));
  put(junta(many(18, (i) => [-1, 1].map((s) => cyl(0.17, 0.2, 3, s * (PW / 2 - 0.1), -1.4, 3 - i * 6))).flat()), toon("#6b4024"));
  // Barandal: postes, cuerda que cuelga y faroles
  const posts = [], caps = [], ropes = [], lamps = [], glass = [];
  for (const s of [-1, 1]) for (let i = 0; i < 34; i++) { const z = 4 - i * 3, x = s * (PW / 2 + 0.02); posts.push(cyl(0.1, 0.12, 0.95, x, 0.38, z)); caps.push(new THREE.SphereGeometry(0.15, 10, 8).translate(x, 0.9, z)); if (i < 33) ropes.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(x, 0.74, z), V(x, 0.28, z - 1.5), V(x, 0.74, z - 3)), 8, 0.035, 5)); if (i % 4 === 2) { posts.push(cyl(0.06, 0.07, 1.6, x, 1.5, z)); posts.push(box(0.5, 0.07, 0.07, x - s * 0.2, 2.3, z)); lamps.push(cyl(0.05, 0.17, 0.12, x - s * 0.4, 2.2, z, 6), cyl(0.14, 0.12, 0.05, x - s * 0.4, 1.88, z, 6)); glass.push(cyl(0.12, 0.12, 0.28, x - s * 0.4, 2.02, z, 6)); } }
  put(junta(posts), toon("#8a5530"), 0.025); put(junta(caps), toon("#f3e3c2"), 0.022); put(junta(ropes), toon("#d9b77c")); put(junta(lamps), toon("#3a3f4b")); put(junta(glass), new THREE.MeshBasicMaterial({ color: "#ffe28a" }), 0, false);

  // ---------- La isla de donde sale el muelle (se ve cuando la cámara da la vuelta) ----------
  const lump = (r, k = 0.1, d = 6) => { const g = new THREE.IcosahedronGeometry(r, d), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V().fromBufferAttribute(p, i), f = 1 + (Math.sin(v.x * 3.1 + v.z * 2.3) + Math.sin(v.y * 4 + v.x * 1.7)) * k * 0.5; p.setXYZ(i, v.x * f, v.y * f, v.z * f); } return g; };
  const hill = (color, at, size, ry = 0) => { const m = new THREE.Mesh(lump(1), toon(color)); m.position.set(...at); m.scale.set(...size); m.rotation.y = ry; m.receiveShadow = true; scene.add(m); return m; };
  hill("#ecc987", [0, -2.2, 27], [34, 2.15, 21]); hill("#ffffff", [0, -2.3, 27], [35.5, 0.75, 22.4]);
  hill("#6fbf52", [-13, -1.2, 34], [15, 7, 9], 1); hill("#5fae49", [14, -1.4, 36], [17, 10, 10], 2); hill("#7ccb5c", [1, -1, 41], [16, 6, 8]); hill("#8d7560", [22, 0, 42], [7, 17, 7], 1); hill("#9a826c", [15, 0, 47], [6, 13, 6]);
  // Casitas de colores
  const house = (x, z, ry, wall, roof, s = 1) => { const g = new THREE.Group(), y = 0.1; const add = (geo, mat, l) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); if (l) m.add(new THREE.Mesh(geo, contorno(l))); }; add(box(2.2, 1.9, 1.9, 0, y + 0.95, 0), toon(wall), 0.04); add(new THREE.ConeGeometry(2, 1.5, 4).rotateY(Math.PI / 4).translate(0, y + 2.6, 0), toon(roof), 0.04); add(junta([box(0.6, 1.05, 0.08, -0.35, y + 0.55, -0.97)]), toon("#7a4a28")); add(junta([box(0.5, 0.5, 0.08, 0.6, y + 1.05, -0.97), box(0.08, 0.5, 0.5, -1.12, y + 1.05, 0), box(0.08, 0.5, 0.5, 1.12, y + 1.05, 0)]), toon("#bfe8ff")); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(s); scene.add(g); };
  house(-6.5, 15, 0.35, "#fff3dc", "#e2574c", 1.15); house(-10.5, 18, 0.5, "#ffe08a", "#3f8fd8"); house(6.8, 15.5, -0.3, "#dff1ff", "#f0a63a", 1.1); house(11, 19, -0.5, "#ffd3c4", "#4aa86a", 1.2); house(2.6, 21, 0, "#fff3dc", "#8a5cd0", 1.3);
  // Un molino que da vueltas
  const mill = new THREE.Group(), blades = new THREE.Group(); { const t = new THREE.Mesh(cyl(1.1, 1.75, 5.4, 0, 2.7, 0, 12), toon("#fff3dc")), r = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.7, 12).translate(0, 6.2, 0), toon("#d8503f")); for (const m of [t, r]) { m.castShadow = true; m.add(new THREE.Mesh(m.geometry, contorno(0.05))); mill.add(m); } const w = toon("#ffffff"), b = toon("#7a4a28"); for (let i = 0; i < 4; i++) { const a = new THREE.Group(); a.add(new THREE.Mesh(box(0.12, 3.4, 0.1, 0, 1.7, 0), b), new THREE.Mesh(box(0.8, 2.4, 0.04, 0.42, 2.1, 0), w)); a.rotation.z = (i * Math.PI) / 2; blades.add(a); } blades.position.set(0, 5, -1.75); mill.add(blades); mill.position.set(-2.8, 2.6, 28); mill.scale.setScalar(1.25); scene.add(mill); }
  // Palmeras: tronco curvo y hojas dobladas
  const leaf = (() => { const g = new THREE.PlaneGeometry(0.62, 2.3, 2, 8).translate(0, 1.15, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y / 2.3, x = p.getX(i) * Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.88)); p.setXYZ(i, x, Math.sin(k * 1.9) * 1.25, -(0.2 + k * 2) + Math.abs(x) * 0); p.setY(i, Math.sin(k * 2.2) * 0.75 - k * k * 0.7 - Math.abs(x) * 0.5); } g.computeVertexNormals(); return g; })();
  const leafMat = toon("#3fa34d", { side: THREE.DoubleSide }), trunkMat = toon("#a9743f"), nutMat = toon("#5b3a20");
  function palm(x, z, y = 0, s = 1, lean = 0.5) { const g = new THREE.Group(), c = new THREE.QuadraticBezierCurve3(V(), V(lean * 0.2, 1.7, 0), V(lean, 3.3, 0)), t = new THREE.Mesh(new THREE.TubeGeometry(c, 10, 0.15, 7), trunkMat); t.castShadow = true; g.add(t, new THREE.Mesh(t.geometry, contorno(0.03))); for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(leaf, leafMat); l.position.set(lean, 3.3, 0); l.rotation.y = (i / 9) * Math.PI * 2 + rnd() * 0.3; l.rotation.x = (rnd() - 0.5) * 0.2; l.castShadow = true; g.add(l); } for (let i = 0; i < 3; i++) { const n = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), nutMat); n.position.set(lean + Math.cos(i * 2) * 0.2, 3.12, Math.sin(i * 2) * 0.2); g.add(n); } g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.y = rnd() * 6; scene.add(g); return g; }
  for (const [x, z, s] of [[-4.8, 9.5, 1.2], [4.9, 9, 1.3], [-9, 11, 1.4], [9.5, 11.5, 1.2], [-14, 14, 1.5], [15, 14, 1.4], [6, 24, 1.3], [-17, 19, 1.2]]) palm(x, z, -0.2, s, 0.4 + rnd() * 0.6);
  // Islotes con palmeras y peñascos a los lados
  for (const [x, z, s] of [[-13, -16, 1], [14.5, -27, 1.25], [-16, -48, 1.4], [15, -64, 1.1], [-14, -86, 1.2], [19, -7, 0.9], [-24, -30, 1.3]]) { hill("#ffffff", [x, -1.95, z], [4.5 * s, 0.32, 3.6 * s]); hill("#ecc987", [x, -1.9, z], [3.8 * s, 0.95, 3 * s]); hill("#6fbf52", [x + 0.4, -1.4, z - 0.4], [2.2 * s, 1.1, 1.7 * s]); palm(x, z + 0.3, -0.75, s, 0.7); palm(x + 1.2 * s, z - 0.5, -0.6, s * 0.8, -0.6); hill("#93806d", [x - 2.4 * s, -1.2, z - 0.6], [0.9 * s, 1.5 * s, 0.8 * s], rnd() * 3); }
  // A lo lejos: montes azulados y nubes gordas
  const far = (x, z, w, h, c) => { const m = new THREE.Mesh(lump(1, 0.16, 5), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, -3, z); m.scale.set(w, h, w * 0.4); scene.add(m); };
  far(-62, -170, 34, 24, "#8fc3df"); far(-22, -190, 26, 14, "#a4d0e6"); far(48, -180, 40, 30, "#8abedb"); far(92, -150, 26, 16, "#9acae2"); far(-110, -110, 30, 20, "#9acae2");

  // ---------- Barcos ----------
  function ship(x, z, ry, s, hullC, sailC, mark) {
    const g = new THREE.Group(), sh = new THREE.Shape(); sh.moveTo(-2.5, 1.35); sh.quadraticCurveTo(-2.4, -0.2, -1.5, -0.6); sh.lineTo(1.7, -0.6); sh.quadraticCurveTo(2.7, 0.1, 3.3, 1.7); sh.quadraticCurveTo(2.2, 0.95, 1, 0.95); sh.lineTo(-1.1, 0.95); sh.lineTo(-1.2, 1.4); sh.closePath();
    const hull = new THREE.ExtrudeGeometry(sh, { depth: 1.3, bevelEnabled: true, bevelSize: 0.16, bevelThickness: 0.22, bevelSegments: 3, curveSegments: 8 }).translate(0, 0, -0.65), add = (geo, mat, l) => { const m = new THREE.Mesh(geo, mat); g.add(m); if (l) m.add(new THREE.Mesh(geo, contorno(l))); return m; };
    add(hull, toon(hullC), 0.05); add(junta([box(5, 0.13, 1.85, 0.1, 0.42, 0)]), toon("#f7d774")); add(junta([cyl(0.09, 0.12, 4.4, 0.6, 3, 0), cyl(0.07, 0.1, 3.3, -1.3, 2.7, 0), new THREE.CylinderGeometry(0.05, 0.08, 1.8, 8).rotateZ(-1.1).translate(3.6, 1.9, 0)]), toon("#7a4a28"));
    const cloth = (w, h) => { const q = new THREE.PlaneGeometry(w, h, 10, 8), p = q.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.cos((p.getX(i) / w) * Math.PI) * Math.cos((p.getY(i) / h) * 2.6) * 0.5); q.computeVertexNormals(); return q.rotateY(Math.PI / 2); };
    const tex = lienzo(256, 256, (c) => { c.fillStyle = sailC; c.fillRect(0, 0, 256, 256); c.fillStyle = "#00000014"; for (let i = 0; i < 8; i++) c.fillRect(i * 32, 0, 3, 256); mark?.(c); });
    add(cloth(2.7, 2.1).translate(0.75, 3.5, 0), toon("#fff", { map: tex, side: THREE.DoubleSide })); add(cloth(2, 1.5).translate(-1.15, 3.2, 0), toon(sailC, { side: THREE.DoubleSide })); add(new THREE.BoxGeometry(0.75, 0.4, 0.03).translate(0.2, 5.3, 0), toon(hullC));
    g.position.set(x, -1.45, z); g.rotation.y = ry; g.scale.setScalar(s); g.userData.y = -1.45; scene.add(g); return g;
  }
  const skull = (c) => { c.strokeStyle = "#1d1d25"; c.lineWidth = 16; c.lineCap = "round"; c.beginPath(); c.moveTo(62, 78); c.lineTo(194, 196); c.moveTo(194, 78); c.lineTo(62, 196); c.stroke(); c.fillStyle = "#fff"; c.strokeStyle = "#1d1d25"; c.lineWidth = 7; c.beginPath(); c.arc(128, 128, 46, 0, 7); c.fill(); c.stroke(); c.fillStyle = "#f7b733"; c.beginPath(); c.ellipse(128, 96, 66, 13, 0, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.arc(128, 92, 36, Math.PI, 0); c.fill(); c.stroke(); c.fillStyle = "#1d1d25"; for (const s of [-1, 1]) { c.beginPath(); c.arc(128 + s * 17, 130, 9, 0, 7); c.fill(); } };
  const ships = [ship(-10.5, -34, 0.35, 1.5, "#b5562f", "#fff7e6", skull), ship(13, -46, 2.7, 1.7, "#3f6fb0", "#ffffff"), ship(-12, -72, 0.2, 1.6, "#8a4fd8", "#ffeec2"), ship(24, 2, 2.2, 1.6, "#2f8a62", "#fff7e6", skull)];
  const gulls = many(7, (i) => { const g = new THREE.Group(), w = toon("#ffffff", { side: THREE.DoubleSide }), wing = (s) => { const q = new THREE.BufferGeometry().setFromPoints([V(), V(s * 0.6, 0.18, -0.08), V(s * 0.55, 0.1, 0.16), V(0, 0, 0.2)]); q.setIndex([0, 1, 2, 0, 2, 3]); q.computeVertexNormals(); return new THREE.Mesh(q, w); }; g.add(wing(-1), wing(1)); g.userData = { a: i * 0.9, r: 7 + rnd() * 8, z: -12 - i * 11, y: 5.5 + rnd() * 3 }; scene.add(g); return g; });

  // ---------- El arco del juez ----------
  const arch = new THREE.Group(); scene.add(arch); { const z = 0, add = (geo, mat, l = 0.035) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; arch.add(m); if (l) m.add(new THREE.Mesh(geo, contorno(l))); return m; };
    add(junta([-1, 1].map((s) => cyl(0.24, 0.3, 4.2, s * 3.95, 2, z))), toon("#d8503f")); add(junta([-1, 1].flatMap((s) => many(3, (i) => cyl(0.29, 0.3, 0.3, s * 3.95, 0.8 + i * 1.15, z)))), toon("#fff3dc"), 0.02);
    add(junta([box(8.8, 0.3, 1.7, 0, 4.15, z)]), toon("#b9743c")); add(junta([box(9.2, 0.16, 2, 0, 4.36, z)]), toon("#f7b733"));
    add(junta([-1, 1].flatMap((s) => [cyl(0.08, 0.1, 1.5, s * 4.3, 5.1, z + 0.8), new THREE.SphereGeometry(0.17, 12, 8).translate(s * 4.3, 5.95, z + 0.8)])), toon("#f7b733"), 0.025);
    const sign = lienzo(1024, 150, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#e0473a"); g.addColorStop(1, "#b92f2a"); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = "#f7b733"; c.fillRect(0, 0, w, 9); c.fillRect(0, h - 9, w, 9); c.font = '400 84px "Lilita One"'; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 16; c.lineJoin = "round"; c.strokeStyle = INK; c.fillStyle = "#fff"; c.strokeText(TEXTO.arco, w / 2, h / 2 + 5, w - 60); c.fillText(TEXTO.arco, w / 2, h / 2 + 5, w - 60); });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.05), toon("#fff", { map: sign, side: THREE.DoubleSide })); face.position.set(0, 3.72, z + 0.92); face.castShadow = true; arch.add(face); const back = new THREE.Mesh(new THREE.PlaneGeometry(7.32, 1.17), new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide })); back.position.set(0, 3.72, z + 0.9); arch.add(back);
    // Banderitas
    const flags = many(4, () => []); for (let i = 0; i < 16; i++) { const k = i / 15, x = -4.2 + k * 8.4, y = 5.75 - Math.sin(k * Math.PI) * 0.6; const f = new THREE.BufferGeometry().setFromPoints([V(x - 0.2, y, z + 0.8), V(x + 0.2, y, z + 0.8), V(x, y - 0.42, z + 0.8)]); f.setIndex([0, 1, 2]); f.computeVertexNormals(); flags[i % 4].push(f); } flags.forEach((f, i) => add(junta(f), toon(["#e23b32", "#2f7fe0", "#f7b733", "#1fa35c"][i], { side: THREE.DoubleSide }), 0));
    arch.position.z = -8.5; }

  // ---------- Los carteles ----------
  const board = (() => { // adelante (papel), atrás (madera pintada) y cantos, en tres materiales
    const g = new THREE.BoxGeometry(W, H, D).translate(0, H / 2, 0); g.clearGroups(); g.addGroup(0, 24, 0); g.addGroup(24, 6, 1); g.addGroup(30, 6, 2); return g;
  })(), boardInk = new THREE.BoxGeometry(W + 0.07, H + 0.05, D + 0.05).translate(0, H / 2, 0);
  function cartel({ color, name, face, bounty }) {
    const front = lienzo(384, 488, (c, w, h) => {
      c.fillStyle = "#9c6233"; c.fillRect(0, 0, w, h); c.fillStyle = "#7f4c26"; for (let i = 0; i < 5; i++) c.fillRect(i * 80, 0, 4, h);
      const a = 15, b = 15, pw = w - 30, ph = h - 30, g = c.createLinearGradient(0, b, w, h); g.addColorStop(0, "#f8e6b8"); g.addColorStop(1, "#e9cd8f"); c.fillStyle = g; c.fillRect(a, b, pw, ph); c.fillStyle = "#c79a5522"; for (let i = 0; i < 40; i++) c.fillRect(a + rnd() * pw, b + rnd() * ph, 4 + rnd() * 22, 2 + rnd() * 5);
      c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = "#4a2a14"; c.font = '400 74px "Lilita One"'; c.fillText(TEXTO.busca, w / 2, 88, pw - 24);
      const x = 38, y = 104, s = w - 76, t = 246; c.fillStyle = color; c.fillRect(x, y, s, t); c.fillStyle = "#ffffff2e"; for (let i = 0; i < 14; i++) { c.beginPath(); c.moveTo(w / 2, y + t * 0.62); const q = (i / 14) * 6.283; c.lineTo(w / 2 + Math.cos(q) * 400, y + t * 0.62 + Math.sin(q) * 400); c.lineTo(w / 2 + Math.cos(q + 0.22) * 400, y + t * 0.62 + Math.sin(q + 0.22) * 400); c.save(); c.clip(); c.beginPath(); c.rect(x, y, s, t); c.clip(); c.fillRect(x, y, s, t); c.restore(); }
      c.save(); c.beginPath(); c.rect(x, y, s, t); c.clip(); if (face) c.drawImage(face, w / 2 - 158, y - 24, 316, 316); c.restore(); c.strokeStyle = "#4a2a14"; c.lineWidth = 7; c.strokeRect(x, y, s, t);
      c.fillStyle = "#4a2a14"; let size = 58; do c.font = `400 ${size}px "Lilita One"`; while (c.measureText(name).width > pw - 36 && --size > 24); c.fillText(name, w / 2, 404); c.font = '400 42px "Lilita One"'; c.fillText(bounty, w / 2, 452, pw - 30);
      c.fillStyle = "#5b3a20"; for (const [p, q] of [[27, 27], [w - 27, 27], [27, h - 27], [w - 27, h - 27]]) { c.beginPath(); c.arc(p, q, 6, 0, 7); c.fill(); }
    });
    const back = lienzo(256, 324, (c, w, h) => { c.fillStyle = color; c.fillRect(0, 0, w, h); c.fillStyle = "#00000022"; for (let i = 1; i < 4; i++) c.fillRect(i * 64 - 2, 0, 5, h); c.strokeStyle = "#ffffffd8"; c.lineWidth = 12; c.strokeRect(16, 16, w - 32, h - 32); c.lineWidth = 34; c.lineCap = "round"; c.strokeStyle = "#fff"; c.beginPath(); c.moveTo(82, 112); c.lineTo(174, 212); c.moveTo(174, 112); c.lineTo(82, 212); c.stroke(); });
    return [toon(color), toon("#ffffff", { map: front }), toon("#ffffff", { map: back })];
  }
  /** Una fila: `n` carteles a la vez en una sola malla. */
  function fila(x, mats, color) {
    const m = new THREE.InstancedMesh(board, mats, MAXN), o = new THREE.InstancedMesh(boardInk, ink, MAXN); m.castShadow = m.receiveShadow = true; m.frustumCulled = o.frustumCulled = false; o.instanceMatrix = m.instanceMatrix; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = o.count = 0; m.position.x = o.position.x = x;
    // La ranura de donde salen, del color de quien juega
    const slot = new THREE.Mesh(junta([box(W + 0.3, 0.06, 0.09, x, 0.02, FRENTE + 0.16), box(W + 0.3, 0.06, 0.09, x, 0.02, FRENTE - 0.16), box(0.09, 0.06, 0.4, x - W / 2 - 0.12, 0.02, FRENTE), box(0.09, 0.06, 0.4, x + W / 2 + 0.12, 0.02, FRENTE)]), toon(color)), hole = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.18, 0.3).rotateX(-Math.PI / 2).translate(x, 0.012, FRENTE), new THREE.MeshBasicMaterial({ color: "#2a170c" }));
    // El carril, apenas pintado
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.12, LARGO - 2).rotateX(-Math.PI / 2).translate(x, 0.006, FRENTE - (LARGO - 2) / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false }));
    scene.add(m, o, slot, hole, lane); const all = [m, o, slot, hole, lane];
    return { m, o, mats, quita() { for (const q of all) scene.remove(q); m.dispose(); mats[1].map.dispose(); mats[2].map.dispose(); } };
  }
  /** La bomba: caja, varilla y manubrio. `mango.position.y` la mueve. */
  function bomba(x, color, z = 0.62) {
    const g = new THREE.Group(), add = (geo, mat, to = g, l = 0.022) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; to.add(m); if (l) m.add(new THREE.Mesh(geo, contorno(l))); return m; }, mango = new THREE.Group(); g.add(mango);
    add(new THREE.BoxGeometry(0.62, 0.3, 0.42).translate(0, 0.15, 0), toon(color)); add(junta([box(0.68, 0.07, 0.48, 0, 0.3, 0), box(0.68, 0.06, 0.48, 0, 0.03, 0)]), toon("#f7b733")); add(cyl(0.12, 0.14, 0.1, 0, 0.37, 0), toon("#3a3f4b"));
    add(cyl(0.035, 0.035, 0.8, 0, -0.4, 0), toon("#d6dbe4"), mango, 0.014); add(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 10).rotateZ(Math.PI / 2), toon("#f7b733"), mango, 0.018); add(junta([-1, 1].map((s) => new THREE.SphereGeometry(0.085, 10, 8).translate(s * 0.36, 0, 0))), toon("#d8503f"), mango, 0.016);
    g.position.set(x, 0, z); scene.add(g); return { g, mango, quita: () => scene.remove(g) };
  }

  // ---------- Polvo y astillas ----------
  const puffs = [], puffGeo = new THREE.SphereGeometry(0.2, 10, 8), chips = [], chipGeo = new THREE.BoxGeometry(0.16, 0.035, 0.05), chipMat = toon("#c98d52");
  function humo(at, n = 5, size = 1, color = "#f2e2c4") { if (calm) n = Math.ceil(n / 2); for (let i = 0; i < n; i++) { let m = puffs.find((p) => !p.visible); if (!m) { if (puffs.length > 90) return; m = new THREE.Mesh(puffGeo, toon(color, { transparent: true, depthWrite: false })); puffs.push(m); scene.add(m); } m.material.color.set(color); m.visible = true; m.position.copy(at).add(V((Math.random() - 0.5) * W, Math.random() * 0.12, (Math.random() - 0.5) * 0.25)); const life = 0.35 + Math.random() * 0.35; m.userData = { v: V((Math.random() - 0.5) * 1.6, 0.5 + Math.random() * 0.9, 0.3 + Math.random() * 0.6), life, all: life, size: size * (0.45 + Math.random() * 0.6) }; } }
  function astillas(at, n = 3) { if (calm) return; for (let i = 0; i < n; i++) { let m = chips.find((p) => !p.visible); if (!m) { if (chips.length > 60) return; m = new THREE.Mesh(chipGeo, chipMat); chips.push(m); scene.add(m); } m.visible = true; m.position.copy(at).add(V((Math.random() - 0.5) * W, 0.05, 0)); m.userData = { v: V((Math.random() - 0.5) * 3, 2 + Math.random() * 2.4, 0.6 + Math.random()), life: 0.75 }; } }
  function mueve(dt, t, at) {
    for (const m of puffs) if (m.visible) { const u = m.userData; if ((u.life -= dt) <= 0) { m.visible = false; continue; } const k = 1 - u.life / u.all; m.position.addScaledVector(u.v, dt); m.scale.setScalar(u.size * (0.5 + k * 1.3)); m.material.opacity = 0.9 * (1 - k * k); }
    for (const m of chips) if (m.visible) { const u = m.userData; if ((u.life -= dt) <= 0 || m.position.y < -0.05) { m.visible = false; continue; } u.v.y -= 11 * dt; m.position.addScaledVector(u.v, dt); m.rotation.x += dt * 14; m.rotation.y += dt * 9; }
    const s = t / 1000; blades.rotation.z = s * 0.7; ships.forEach((b, i) => { b.position.y = b.userData.y + Math.sin(s * 0.9 + i * 2) * 0.12; b.rotation.z = Math.sin(s * 0.7 + i) * 0.035; });
    for (const g of gulls) { const u = g.userData, a = s * 0.35 + u.a; g.position.set(Math.cos(a) * u.r, u.y + Math.sin(a * 2) * 0.5, u.z + Math.sin(a) * u.r * 0.7); g.rotation.y = -a; const f = Math.sin(s * 7 + u.a) * 0.45; g.children[0].rotation.z = -f; g.children[1].rotation.z = f; }
    sky.position.set(0, 0, at.z); sun.target.position.set(at.x, 0, at.z); sun.position.set(at.x + 9, 17, at.z + 9);
  }
  return { arch, cartel, fila, bomba, humo, astillas, mueve, contorno };
}
