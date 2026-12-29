// «Haki de armadura»: todo lo que se ve menos Ohara chan, hecho con código: el muelle, el mar, el barco pirata con sus cuatro cañones,
// las balas de hierro, el humo, las explosiones y el metal del haki. Pocas cosas y grandes: un muelle, UN barco y dos islas a lo lejos.
import * as THREE from "three";
import { calm } from "../motor/escena.js";

const INK = "#14110f", ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
let seedR = 11; const rnd = () => ((seedR = (seedR * 16807) % 2147483647) / 2147483647), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), azar = (a) => (Math.random() - 0.5) * 2 * a;
function lienzo(w, h, draw) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
/** Varias piezas de un solo color juntas en una malla (menos llamadas de dibujo). */
function junta(list) {
  const pos = [], nor = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); return g;
}
const box = (w, h, d, x, y, z, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);
const cyl = (a, b, h, x, y, z, n = 12) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z);
const tubo = (pts, r, n = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 7);

// ---------- Metales (matcap: el brillo va pintado en una bola) ----------
const bola = (draw) => lienzo(256, 256, (x) => { draw(x); });
const mancha = (x, a, b, r, stops) => { const g = x.createRadialGradient(a, b, 0, a, b, r); stops.forEach(([k, c]) => g.addColorStop(k, c)); x.fillStyle = g; x.fillRect(0, 0, 256, 256); };
/** El haki: negro pulido, con un reflejo blanco cortante arriba y la orilla morada. */
export const METAL = bola((x) => {
  x.fillStyle = "#08070d"; x.fillRect(0, 0, 256, 256); mancha(x, 96, 78, 120, [[0, "#6f6a96"], [0.45, "#2a2542"], [1, "#0000"]]);
  x.save(); x.filter = "blur(3px)"; x.strokeStyle = "#8a3cff"; x.lineWidth = 15; x.beginPath(); x.arc(128, 128, 116, 0.05, 2.2); x.stroke(); x.strokeStyle = "#ff5fc4"; x.lineWidth = 6; x.beginPath(); x.arc(128, 128, 120, 0.35, 1.5); x.stroke();
  x.fillStyle = "#ffffff"; x.beginPath(); x.ellipse(84, 62, 34, 15, -0.65, 0, 7); x.fill(); x.fillStyle = "#cfc6ff"; x.beginPath(); x.ellipse(150, 44, 13, 6, 0.35, 0, 7); x.fill(); x.restore();
});
const HIERRO = bola((x) => {
  x.fillStyle = "#1b1e27"; x.fillRect(0, 0, 256, 256); mancha(x, 88, 74, 130, [[0, "#8b94a9"], [0.4, "#474e5f"], [1, "#0000"]]);
  x.save(); x.filter = "blur(4px)"; x.fillStyle = "#ffffff"; x.beginPath(); x.ellipse(82, 64, 27, 17, -0.7, 0, 7); x.fill(); x.strokeStyle = "#ffb067"; x.lineWidth = 12; x.beginPath(); x.arc(128, 128, 117, 0.5, 2.5); x.stroke(); x.restore();
});

// ---------- Dibujos planos que siempre miran a la cámara ----------
const estrella = (x, cx, cy, n, R, r, a0 = 0) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = a0 + (i * Math.PI) / n, k = i % 2 ? r : R * (0.82 + ((i * 7) % 5) * 0.045); x.lineTo(cx + Math.cos(a) * k, cy + Math.sin(a) * k); } x.closePath(); };
const nube = (x, color, k, off = 0) => { x.fillStyle = color; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + off, d = 62 * k; x.beginPath(); x.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, (34 + (i % 3) * 7) * k, 0, 7); x.fill(); } x.beginPath(); x.arc(128, 128, 72 * k, 0, 7); x.fill(); };
const DIBUJOS = {
  golpe: lienzo(256, 256, (x) => { x.fillStyle = INK; estrella(x, 128, 128, 10, 126, 62); x.fill(); x.fillStyle = "#b48bff"; estrella(x, 128, 128, 10, 114, 56); x.fill(); x.fillStyle = "#fff"; estrella(x, 128, 128, 10, 88, 40); x.fill(); }),
  oro: lienzo(256, 256, (x) => { x.fillStyle = INK; estrella(x, 128, 128, 12, 126, 60); x.fill(); x.fillStyle = "#ffc933"; estrella(x, 128, 128, 12, 114, 54); x.fill(); x.fillStyle = "#fffbe0"; estrella(x, 128, 128, 12, 86, 38); x.fill(); }),
  boom: lienzo(256, 256, (x) => { nube(x, INK, 1.12); nube(x, "#e8502c", 1.03); nube(x, "#ff9a2e", 0.82, 0.3); nube(x, "#ffe066", 0.56, 0.1); nube(x, "#fffbe6", 0.3); }),
  fogonazo: lienzo(256, 256, (x) => { x.fillStyle = "#ff8a2b"; estrella(x, 128, 128, 9, 124, 58, 0.2); x.fill(); x.fillStyle = "#ffe066"; estrella(x, 128, 128, 9, 92, 44, 0.4); x.fill(); x.fillStyle = "#fff"; x.beginPath(); x.arc(128, 128, 40, 0, 7); x.fill(); }),
  aro: lienzo(256, 256, (x) => { x.strokeStyle = "#fff"; x.lineWidth = 16; x.beginPath(); x.arc(128, 128, 112, 0, 7); x.stroke(); }),
  humo: lienzo(256, 256, (x) => { nube(x, "#c9d3e0", 1.05); x.save(); x.translate(-10, -14); nube(x, "#ffffff", 0.86, 0.35); x.restore(); }),
  hollin: lienzo(256, 256, (x) => { nube(x, "#2b2730", 1.05); x.save(); x.translate(-10, -14); nube(x, "#5a5462", 0.8, 0.35); x.restore(); }),
};
const RAYOS = many(4, () => lienzo(128, 256, (x) => { const pts = []; let a = 64, b = 8; while (b < 246) { pts.push([a, b]); b += 26 + rnd() * 26; a = Math.max(20, Math.min(108, a + (rnd() - 0.5) * 84)); } x.lineCap = x.lineJoin = "round"; for (const [w, c] of [[17, "#0b0712"], [9, "#a24bff"], [3.5, "#ffffff"]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); pts.forEach((p) => x.lineTo(...p)); const m = pts[Math.floor(pts.length / 2)]; x.moveTo(...m); x.lineTo(m[0] + (m[0] > 64 ? -40 : 40), m[1] + 34); x.stroke(); } }));

export function crearMundo(stage) {
  const { scene, renderer, grad } = stage, toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra });
  const lines = new Map(); // contorno parejo: empuja las caras hacia afuera (no escala, así no se despega)
  function contorno(w) { if (!lines.has(w)) { const m = ink.clone(); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normal * ${w.toFixed(3)};`); }; m.customProgramCacheKey = () => `l${w}`; lines.set(w, m); } return lines.get(w); }
  const pon = (to, geo, mat, line = 0, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; to.add(m); if (line) m.add(new THREE.Mesh(geo, contorno(line))); return m; };

  // ---------- Luz con sombra de verdad ----------
  let sun, sea; scene.traverse((o) => { if (o.isDirectionalLight) sun = o; if (o.geometry?.parameters?.width === 560) sea = o; });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; sun.castShadow = true; sun.intensity = 2.3; sun.position.set(5, 15, 7); sun.shadow.mapSize.set(1536, 1536); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
  sea.geometry.dispose(); sea.geometry = new THREE.PlaneGeometry(580, 420).rotateX(-Math.PI / 2).translate(0, -1.7, -150);

  // ---------- El muelle: tablas a lo ancho, orilla de madera, dos postes con cuerda ----------
  const wood = lienzo(512, 64, (x, w, h) => { x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { x.strokeStyle = `rgba(90,50,20,${0.06 + rnd() * 0.14})`; x.lineWidth = 1 + rnd() * 2; const y = rnd() * h; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y + rnd() * 8 - 4, w * 0.6, y + rnd() * 8 - 4, w, y); x.stroke(); } x.fillStyle = "#4c2f1a"; for (const a of [12, w - 12]) for (const b of [18, 46]) { x.beginPath(); x.arc(a, b, 3.4, 0, 7); x.fill(); } });
  const ROWS = 30, PER = 9, LEN = 4.4, deck = new THREE.InstancedMesh(new THREE.BoxGeometry(LEN - 0.03, 0.2, 0.66), toon("#ffffff", { map: wood }), ROWS * PER), m4 = new THREE.Matrix4(), tint = new THREE.Color(); let di = 0;
  for (let r = 0; r < ROWS; r++) for (let k = 0; k < PER; k++) { m4.makeTranslation((k - (PER - 1) / 2) * LEN + ((r * 0.37) % 1) * LEN, -0.1 - rnd() * 0.015, 17.22 - r * 0.69); deck.setMatrixAt(di, m4); deck.setColorAt(di++, tint.set(["#d8a56c", "#cf9a5f", "#deaf78", "#c99257"][Math.floor(rnd() * 4)])); }
  deck.receiveShadow = true; deck.frustumCulled = false; scene.add(deck);
  pon(scene, junta([box(46, 0.42, 0.34, 0, -0.13, -3.28)]), toon("#8a5530"), 0.03); pon(scene, junta([box(46, 1.6, 0.2, 0, -1.1, -3.2)]), toon("#5f3a20"));
  const postes = [-5.6, 5.6], mk = (x) => [cyl(0.24, 0.28, 1.25, x, 0.45, -2.9, 14)];
  pon(scene, junta(postes.flatMap(mk)), toon("#9c6233"), 0.035); pon(scene, junta(postes.flatMap((x) => [cyl(0.3, 0.3, 0.16, x, 1.12, -2.9, 14), cyl(0.3, 0.3, 0.14, x, 0.42, -2.9, 14)])), toon("#e9b04a"), 0.03);
  pon(scene, junta(postes.flatMap((x) => { const s = Math.sign(x); return [tubo([V(x, 0.86, -2.9), V(x + s * 2.4, 0.42, -2.9), V(x + s * 5, 0.9, -2.9)], 0.06), new THREE.TorusGeometry(0.3, 0.06, 7, 18).rotateX(Math.PI / 2).translate(x, 0.8, -2.9)]; })), toon("#e3c48d"), 0.02);
  // Un barril y un montón de balas en cada orilla: dicen «cañones» sin llenar el cuadro
  { const b = (x, z, s = 1) => { const g = new THREE.Group(), pts = [0.34, 0.42, 0.45, 0.42, 0.34].map((r, i) => new THREE.Vector2(r, i * 0.25)); pon(g, new THREE.LatheGeometry([new THREE.Vector2(0, 0), ...pts, new THREE.Vector2(0, 1)], 16), toon("#a9682f", { side: THREE.DoubleSide }), 0.03); pon(g, junta([cyl(0.445, 0.43, 0.09, 0, 0.27, 0, 16), cyl(0.43, 0.445, 0.09, 0, 0.73, 0, 16)]), toon("#4a5060"), 0.018); g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g); }; b(-6.6, -1.7, 1.15); b(6.7, -1.5, 1.2); b(7.7, -2.1, 1.05); }
  const iron = new THREE.MeshMatcapMaterial({ matcap: HIERRO }), esfera = new THREE.SphereGeometry(1, 26, 18);
  for (const [x, y, z] of [[-5.55, 0.24, -1.5], [-5.05, 0.24, -1.62], [-5.32, 0.24, -1.12], [-5.3, 0.62, -1.42], [5.5, 0.24, -1.3]]) { const m = pon(scene, new THREE.SphereGeometry(0.24, 18, 12), iron, 0.022); m.position.set(x, y, z); }

  // ---------- A lo lejos: dos islas suaves ----------
  const lump = (r, k = 0.1, d = 5) => { const g = new THREE.IcosahedronGeometry(r, d), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V().fromBufferAttribute(p, i), f = 1 + (Math.sin(v.x * 3.1 + v.z * 2.3) + Math.sin(v.y * 4 + v.x * 1.7)) * k * 0.5; p.setXYZ(i, v.x * f, v.y * f, v.z * f); } return g; };
  const far = (x, z, w, h, c) => { const m = new THREE.Mesh(lump(1, 0.16), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, -3, z); m.scale.set(w, h, w * 0.4); scene.add(m); };
  far(-64, -170, 30, 17, "#a3cfe4"); far(-38, -175, 17, 9, "#b0d7e9"); far(72, -165, 36, 21, "#9ccbe2"); far(112, -160, 26, 12, "#aed6e8");
  // Una islita con palmera, a un lado
  const isla = new THREE.Group(); isla.position.set(23, -1.75, -50); scene.add(isla);
  { const hill = (c, at, s) => { const m = new THREE.Mesh(lump(1), toon(c)); m.position.set(...at); m.scale.set(...s); isla.add(m); }; hill("#ffffff", [0, -0.1, 0], [6.6, 0.3, 4]); hill("#efd29a", [0, 0, 0], [5.6, 1.1, 3.4]); hill("#7cc060", [0.6, 0.7, -0.4], [3.2, 1.3, 2]);
    const leaf = (() => { const g = new THREE.PlaneGeometry(0.75, 2.6, 2, 8).translate(0, 1.3, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getY(i) / 2.6, x = p.getX(i) * Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.88)); p.setXYZ(i, x, Math.sin(k * 2.2) * 0.8 - k * k * 0.8 - Math.abs(x) * 0.5, -(0.2 + k * 2.2)); } g.computeVertexNormals(); return g; })();
    const palm = (x, y, lean, s) => { const g = new THREE.Group(); pon(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(), V(lean * 0.2, 2.2, 0), V(lean, 4.2, 0)), 10, 0.18, 7), toon("#a9743f"), 0.04, false); for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(leaf, toon("#4bab57", { side: THREE.DoubleSide })); l.position.set(lean, 4.2, 0); l.rotation.y = (i / 9) * 6.283 + 0.2; g.add(l); } g.position.set(x, y, 0); g.scale.setScalar(s); isla.add(g); };
    palm(-1.2, 1, -1, 1.15); palm(1.4, 1.4, 0.9, 1); }

  // ---------- El barco pirata, de costado, con sus cuatro cañones ----------
  const barco = new THREE.Group(), mece = new THREE.Group(); barco.position.set(0, -1.75, -33); barco.add(mece); scene.add(barco);
  const alto = (x) => 3.1 + 0.022 * (x - 0.6) ** 2, CX = [-4.5, -1.5, 1.5, 4.5], CY = 1.72, FZ = 1.95; // borda, y dónde van los cañones (FZ = la cara que vemos)
  { const s = new THREE.Shape(); s.moveTo(-7.6, alto(-7.6)); s.quadraticCurveTo(-7.3, 0.6, -6, -1.4); s.lineTo(5.6, -1.4); s.quadraticCurveTo(7.6, 0.4, 9.2, alto(9.2)); for (let i = 1; i <= 16; i++) { const x = 9.2 - (16.8 * i) / 16; s.lineTo(x, alto(x)); }
    pon(mece, new THREE.ExtrudeGeometry(s, { depth: 3.3, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.3, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -1.65), toon("#8c4f2b"), 0.07, false);
    const along = (dy, r, a = -7.4, b = 8.8) => tubo(many(9, (i) => { const x = a + ((b - a) * i) / 8; return V(x, alto(x) + dy, FZ + 0.02); }), r, 32);
    pon(mece, junta([along(-0.75, 0.035, -7.2, 8.3), along(-1.95, 0.035, -6.9, 7.2), along(-2.4, 0.035, -6.7, 6.8)]), toon("#5f3319"), 0, false); // juntas de las tablas
    pon(mece, junta([along(0.04, 0.17), along(-0.52, 0.09, -7.3, 8.6)]), toon("#eab24a"), 0.035, false);
    // Castillo de popa, con ventanas
    pon(mece, box(3.9, 1.7, 3.3, -6, 5.1, 0), toon("#9c5a31"), 0.07, false); pon(mece, junta([box(4.3, 0.26, 3.8, -6, 6.03, 0), box(4.1, 0.2, 3.6, -6, 4.3, 0)]), toon("#eab24a"), 0.04, false); pon(mece, junta(many(3, (i) => box(0.72, 0.8, 0.1, -7.2 + i * 1.2, 5.15, 1.68))), new THREE.MeshBasicMaterial({ color: "#ffe39a" }), 0.05, false);
    pon(mece, junta([...many(9, (i) => cyl(0.06, 0.06, 0.6, -4 + i * 1.35, alto(-4 + i * 1.35) + 0.42, 1.7, 7)), tubo(many(7, (i) => { const x = -4 + i * 1.8; return V(x, alto(x) + 0.75, 1.7); }), 0.075)]), toon("#f3e6c8"), 0.025, false); // barandal
    // Troneras rojas
    pon(mece, junta(CX.map((x) => box(1.5, 1.3, 0.14, x, CY, FZ))), toon("#c8372f"), 0.045, false); pon(mece, junta(CX.map((x) => box(1.14, 0.96, 0.16, x, CY, FZ + 0.02))), new THREE.MeshBasicMaterial({ color: "#24130b" }), 0, false);
    // Palos y vergas
    pon(mece, junta([cyl(0.16, 0.24, 12, 0.4, 8.4, 0), cyl(0.13, 0.19, 9, -4.4, 8.6, 0), cyl(0.12, 0.18, 8.6, 4.9, 7.2, 0), new THREE.CylinderGeometry(0.09, 0.16, 5, 9).rotateZ(-1.12).translate(10.8, alto(9.2) + 1, 0), cyl(0.09, 0.09, 6.6, 0, 0, 0).rotateZ(Math.PI / 2).translate(0.4, 12, 0.2), cyl(0.09, 0.09, 6.9, 0, 0, 0).rotateZ(Math.PI / 2).translate(0.4, 7.1, 0.2), cyl(0.07, 0.07, 4.4, 0, 0, 0).rotateZ(Math.PI / 2).translate(-4.4, 11.4, 0.2), cyl(0.07, 0.07, 4.2, 0, 0, 0).rotateZ(Math.PI / 2).translate(4.9, 10.2, 0.2)]), toon("#6d4224"), 0.035, false);
    // Velas infladas; la grande lleva la bandera del capitán (calavera de nariz roja)
    const cloth = (w0, w1, h, fuerza) => { const q = new THREE.PlaneGeometry(1, 1, 14, 10), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i), w = w0 + (w1 - w0) * (v + 0.5); p.setXYZ(i, u * w, v * h - Math.cos(u * Math.PI) * 0.28 * (0.5 - v) * -1, Math.cos(u * Math.PI * 0.92) * Math.cos(v * 2.7) * fuerza); } q.computeVertexNormals(); return q; };
    const tela = (mark) => lienzo(512, 400, (c, w, h) => { c.fillStyle = "#fbf3e0"; c.fillRect(0, 0, w, h); c.fillStyle = "#c79f6a26"; for (let i = 1; i < 7; i++) c.fillRect((i * w) / 7 - 2, 0, 4, h); if (mark) { c.translate(w / 2, h / 2 + 8); c.scale(1.45, 1.45); c.strokeStyle = "#1d1d25"; c.lineWidth = 17; c.lineCap = "round"; c.beginPath(); c.moveTo(-70, -52); c.lineTo(70, 62); c.moveTo(70, -52); c.lineTo(-70, 62); c.stroke(); c.fillStyle = "#1d1d25"; c.beginPath(); c.arc(0, -8, 54, 0, 7); c.fill(); c.fillRect(-32, 26, 64, 34); c.fillStyle = "#fff"; c.beginPath(); c.arc(0, -8, 47, 0, 7); c.fill(); c.fillRect(-25, 22, 50, 31); c.fillStyle = "#1d1d25"; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 20, -14, 12, 14, 0, 0, 7); c.fill(); } for (const s of [-1, 0, 1]) c.fillRect(s * 13 - 2, 32, 4, 21); c.fillStyle = "#d8352e"; c.beginPath(); c.arc(0, 8, 13, 0, 7); c.fill(); } });
    const lona = (g, map, at) => { const m = new THREE.Mesh(g, toon("#fff", { map, side: THREE.DoubleSide })); m.position.set(...at); mece.add(m); const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide })); o.position.set(at[0], at[1], at[2] - 0.06); o.scale.set(1.025, 1.03, 1); mece.add(o); };
    lona(cloth(6.7, 6, 4.5, 1.1), tela(true), [0.4, 9.6, 0.25]); lona(cloth(4.2, 3.7, 3.4, 0.7), tela(false), [-4.4, 9.6, 0.25]); lona(cloth(4, 3.5, 3.6, 0.7), tela(false), [4.9, 8.3, 0.25]);
    pon(mece, junta([box(1.6, 0.8, 0.05, 1.25, 14.1, 0)]), toon("#24212b"), 0.03, false);
  }
  const canones = CX.map((x) => { const g = new THREE.Group(), m = new THREE.MeshMatcapMaterial({ matcap: HIERRO }), h = (r0, r1, l, z) => new THREE.CylinderGeometry(r1, r0, l, 18).rotateX(Math.PI / 2).translate(0, 0, z); pon(g, junta([h(0.36, 0.29, 1.5, 0.5), h(0.38, 0.38, 0.22, 1.2), h(0.4, 0.4, 0.14, 0.35)]), m, 0.04, false); const boca = new THREE.Mesh(new THREE.CircleGeometry(0.24, 18).translate(0, 0, 1.32), new THREE.MeshBasicMaterial({ color: "#0b0a0e" })); g.add(boca); g.rotation.x = -0.3; g.position.set(x, CY, FZ - 0.05); mece.add(g); return { g, atras: 0 }; });
  const espuma = new THREE.Mesh(new THREE.PlaneGeometry(21, 1.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: lienzo(512, 64, (x) => { x.filter = "blur(2px)"; x.fillStyle = "#fff"; for (let i = 0; i < 40; i++) { x.globalAlpha = 0.5 + rnd() * 0.5; x.beginPath(); x.ellipse(40 + rnd() * 430, 26 + rnd() * 12, 16 + rnd() * 26, 5 + rnd() * 7, 0, 0, 7); x.fill(); } }) })); espuma.position.set(0.6, 0.1, 2.1); barco.add(espuma);
  let golpeB = 0;
  /** De dónde sale la bala del cañón `i` (0–3). */
  const boca = (i) => canones[i].g.localToWorld(V(0, 0, 1.4));

  // ---------- Dibujos que saltan (golpes, aros, humo, rayos) ----------
  const sprites = [], libre = () => { let s = sprites.find((q) => !q.visible); if (!s) { if (sprites.length > 150) return null; s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); sprites.push(s); scene.add(s); } return s; };
  /** `de`→`a` = tamaño; `vida` en segundos; `v` = hacia dónde se va; `detras` = se tapa con lo de enfrente. */
  function dibujo(name, at, { de = 0.5, a = 1.5, vida = 0.3, giro = Math.random() * 6, gira = 0, color = "#ffffff", v = null, alpha = 1, ancho = 1, detras = true, espera = 0 } = {}) {
    const s = libre(); if (!s) return; const map = typeof name === "string" ? DIBUJOS[name] : name; if (s.material.map !== map) { s.material.map = map; s.material.needsUpdate = true; } s.material.color.set(color); s.material.rotation = giro; s.material.depthTest = detras; s.renderOrder = detras ? 2 : 5; s.position.copy(at); s.scale.setScalar(0.001); s.visible = true; s.userData = { de, a, vida, todo: vida, gira, v, alpha, ancho, espera };
  }
  const humo = (at, n, { size = 0.8, color = "humo", up = 0.7, spread = 0.7, vida = 0.8, cerca = 0.2 } = {}) => { if (calm) n = Math.ceil(n / 2); for (let i = 0; i < n; i++) dibujo(color, at.clone().add(V(azar(cerca), azar(cerca * 0.6), azar(cerca))), { de: size * 0.45, a: size * (0.9 + Math.random() * 0.7), vida: vida * (0.6 + Math.random() * 0.7), gira: azar(1.2), v: V(azar(spread), up * (0.4 + Math.random()), azar(spread) * 0.6), alpha: 0.96 }); };

  // ---------- Pedazos de hierro ----------
  const trozos = [], cascos = many(4, (i) => { const g = new THREE.IcosahedronGeometry(0.2, 0), p = g.attributes.position, seen = new Map(); for (let k = 0; k < p.count; k++) { const key = `${p.getX(k).toFixed(3)},${p.getY(k).toFixed(3)},${p.getZ(k).toFixed(3)}`; if (!seen.has(key)) seen.set(key, 0.65 + rnd() * 0.7); const f = seen.get(key); p.setXYZ(k, p.getX(k) * f * 1.2, p.getY(k) * f, p.getZ(k) * f * 0.8); } g.computeVertexNormals(); return g; });
  const chunkMat = new THREE.MeshMatcapMaterial({ matcap: HIERRO });
  function rompe(at, n = 8) {
    if (calm) n = 4;
    for (let i = 0; i < n; i++) { let m = trozos.find((q) => !q.visible); if (!m) { if (trozos.length > 60) return; const geo = cascos[trozos.length % 4]; m = new THREE.Mesh(geo, chunkMat); m.add(new THREE.Mesh(geo, contorno(0.03))); m.castShadow = true; trozos.push(m); scene.add(m); }
      const a = (i / n) * 6.283 + azar(0.3); m.visible = true; m.position.copy(at).add(V(Math.cos(a) * 0.2, 0.05, Math.sin(a) * 0.15)); m.scale.setScalar(0.4 + Math.random() * 0.6); m.rotation.set(azar(3), azar(3), azar(3)); m.userData = { v: V(Math.cos(a) * (2.2 + Math.random() * 2.2), 3 + Math.random() * 3, Math.sin(a) * 2 + 0.8), s: V(azar(10), azar(10), azar(10)), vida: 1.5 }; }
  }
  // ---------- Balas ----------
  const balas = [], R = 0.44;
  const saca = () => { const m = balas.pop() ?? (() => { const q = new THREE.Mesh(esfera, iron); q.castShadow = true; const o = new THREE.Mesh(esfera, contorno(0.07)); q.add(o); return q; })(); m.scale.setScalar(R); m.visible = true; scene.add(m); return m; }, guarda = (m) => { m.visible = false; scene.remove(m); balas.push(m); };

  function dispara(i) { const c = canones[i]; if (!c) return; c.atras = 1; const at = boca(i); dibujo("fogonazo", at, { de: 1.2, a: 3.4, vida: 0.16 }); humo(at, 5, { size: 2.4, up: 1, spread: 1.6, vida: 1.1, cerca: 0.4 }); }
  /** Le regresaron una bala: explota en el casco y el barco se sacude. */
  function pegaBarco(at) { golpeB = 1; dibujo("boom", at, { de: 1.4, a: 5, vida: 0.38, detras: false }); humo(at, 6, { size: 2.6, color: "hollin", up: 2, spread: 1.4, vida: 1.2, cerca: 0.5 }); }

  function mueve(dt, t) {
    const s = t / 1000; golpeB = Math.max(0, golpeB - dt * 1.3); mece.position.y = Math.sin(s * 0.8) * 0.14; mece.rotation.z = Math.sin(s * 0.6) * 0.014 + Math.sin(golpeB * 26) * golpeB * 0.05; espuma.material.opacity = 0.75 + Math.sin(s * 1.7) * 0.2; espuma.scale.x = 1 + Math.sin(s * 0.8) * 0.015;
    for (const c of canones) { c.atras = Math.max(0, c.atras - dt * 2.4); c.g.position.z = FZ - 0.05 - Math.sin(c.atras * Math.PI * 0.9) * 0.55; }
    for (const q of sprites) if (q.visible) { const u = q.userData; if ((u.espera -= dt) > 0) continue; if ((u.vida -= dt) <= 0) { q.visible = false; continue; } const k = 1 - u.vida / u.todo, e = 1 - (1 - k) ** 3; const z = u.de + (u.a - u.de) * e; q.scale.set(z * u.ancho, z, 1); q.material.rotation += u.gira * dt; q.material.opacity = u.alpha * (k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45); if (u.v) q.position.addScaledVector(u.v, dt); }
    for (const m of trozos) if (m.visible) { const u = m.userData; if ((u.vida -= dt) <= 0) { m.visible = false; continue; } u.v.y -= 14 * dt; m.position.addScaledVector(u.v, dt); if (m.position.y < 0.1 && m.position.z > -3.2 && u.v.y < 0) { m.position.y = 0.1; u.v.set(u.v.x * 0.5, -u.v.y * 0.35, u.v.z * 0.5); u.s.multiplyScalar(0.5); } m.rotation.x += u.s.x * dt; m.rotation.y += u.s.y * dt; if (u.vida < 0.25) m.scale.multiplyScalar(0.86); }
  }
  return { dibujos: DIBUJOS, barco, mece, borda: (x) => alto(x), boca, dispara, pegaBarco, dibujo, humo, rompe, saca, guarda, mueve, RAYOS, R, contorno };
}

// ---------- El haki sobre Ohara chan ----------
/**
 * Un solo material por prenda que se va volviendo metal de los pies a la cabeza: `k` = hasta dónde va (0 = nada, 1 = toda). Lo claro (la
 * piel) queda negro pulido, la ropa conserva un poco de su color y las líneas de la cara se prenden en morado. `hollin` = tiznada.
 */
export function templar(g, alto) {
  const u = { uK: { value: 0 }, uAlto: { value: alto }, uMetal: { value: METAL }, uHollin: { value: 0 }, uLuz: { value: 0 } }, linea = { uK: u.uK, uAlto: u.uAlto };
  g.root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    if (o.material.side === THREE.BackSide) { // la línea de tinta: se prende morada
      const m = (g.tinta ??= (() => { const q = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }); q.onBeforeCompile = (s) => { Object.assign(s.uniforms, linea); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uK; uniform float uAlto; varying float vH;").replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed += normalize(normal) * mix(0.036, 0.055, step(0.02, uK));").replace("#include <project_vertex>", "#include <project_vertex>\n vH = (modelMatrix * vec4(transformed, 1.)).y / uAlto;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uK; varying float vH;").replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, vec3(.20, .03, .62), 1. - smoothstep(uK * 1.2 - .1, uK * 1.2, vH + .001));\n#include <opaque_fragment>"); }; q.customProgramCacheKey = () => "hakilinea"; return q; })()); o.material = m; return;
    }
    const cara = o.name === "face", m = cara ? o.material : o.material.clone(); o.material = m; o.castShadow = true;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uAlto; varying float vH;").replace("#include <project_vertex>", "#include <project_vertex>\n vH = (modelMatrix * vec4(transformed, 1.)).y / uAlto;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uK, uHollin, uLuz; uniform sampler2D uMetal; varying float vH;").replace("#include <opaque_fragment>", `
        { vec3 N = normalize(normal), W = normalize(vViewPosition), ex = normalize(vec3(W.z, 0., -W.x)), ey = cross(W, ex); vec3 metal = texture2D(uMetal, vec2(dot(ex, N), dot(ey, N)) * .485 + .5).rgb, base = diffuseColor.rgb; float lo = min(base.r, min(base.g, base.b));
          vec3 duro = metal * 1.15 + (base - lo) * (.10 + metal.r * .8);
          ${cara ? "float raya = 1. - smoothstep(.18, .5, dot(base, vec3(.299, .587, .114))); duro = mix(metal * 1.15, vec3(.86, .72, 1.), raya);" : ""}
          float K = uK * 1.24, f = 1. - smoothstep(K - .07, K, vH + .001), filo = f * smoothstep(K - .24, K - .05, vH) * step(uK, .995); duro += vec3(.75, .35, 1.) * filo + uLuz * vec3(.8, .7, 1.);
          outgoingLight = mix(outgoingLight, outgoingLight * vec3(.2, .18, .2) + .012, uHollin * ${cara ? "smoothstep(.2, .6, dot(base, vec3(.33)))" : "1."}); outgoingLight = mix(outgoingLight, duro, f * step(.001, uK)); }
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => (cara ? "hakicara" : "hakiropa"); m.needsUpdate = true;
  });
  return u;
}
