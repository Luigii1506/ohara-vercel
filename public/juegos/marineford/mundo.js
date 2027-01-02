// Marineford en plena guerra: la plaza rota flotando en el hielo de la bahía, el patíbulo al centro, una ola congelada a la izquierda y la cubierta del Moby Dick a la derecha. Atrás, el cuartel
// de la Marina y Ohara chan de Sengoku, convertida en el Buda dorado, que es quien recibe. Todo en código. Las plataformas salen de PISOS (marineford-pelea.js): lo que se ve es lo que se pisa.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { PISOS } from "./marineford-pelea.js";
import { TRAJES } from "../motor/ropa.js";
import { calm } from "../motor/escena.js";
import { gira } from "./marineford-gente.js";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, TAU = PI * 2, INK = "#14110f", EX = V(1), EZ = V(0, 0, 1);
const caja = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), cono = (r, h, n, x = 0, y = 0, z = 0) => new THREE.ConeGeometry(r, h, n).translate(x, y, z), bola = (r, x = 0, y = 0, z = 0) => new THREE.SphereGeometry(r, 24, 16).translate(x, y, z);
const forma = (p, depth) => { const s = new THREE.Shape(); for (const [x, y, cx, cy] of p) cx === undefined ? (s.curves.length || s.currentPoint.length() ? s.lineTo(x, y) : s.moveTo(x, y)) : s.quadraticCurveTo(cx, cy, x, y); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); };

/** `crew` = motor/avatar.js · lo demás, lo mismo que usa quien dibuja a la gente. */
export async function crearMundo({ stage, crew, toon, linea, lienzo }) {
  const { scene } = stage, mundo = new THREE.Group(); scene.add(mundo); for (const o of [...scene.children]) if (o.isMesh && o.material.isShaderMaterial) scene.remove(o); // el cielo y el mar de siempre no: aquí hay guerra
  scene.background = new THREE.Color("#1d7fa6"); let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  // Todo lo que no se mueve se junta por color: unas pocas piezas en vez de doscientas.
  const montones = new Map(), pon = (g, c, w = 0.05, { x = 0, y = 0, z = 0, e = 1, ry = 0, rz = 0 } = {}) => { const q = g.index ? g.toNonIndexed() : g; q.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), V(e, e, e))); for (const k of Object.keys(q.attributes)) if (!["position", "normal", "uv"].includes(k)) q.deleteAttribute(k); for (const k of w ? [`c${c}`, `w${w}`] : [`c${c}`]) { if (!montones.has(k)) montones.set(k, []); montones.get(k).push(q); } };
  const suelto = (g, mat, x, y, z, orden) => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); if (orden !== undefined) m.renderOrder = orden; mundo.add(m); return m; };

  // Cielo de atardecer, humo y mar con hielo
  const cielo = lienzo(1024, 1024, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); [[0, "#0f3561"], [0.3, "#1f6a9c"], [0.47, "#5fa9c4"], [0.56, "#f6c978"], [0.64, "#ff9a3d"], [1, "#f2722c"]].forEach(([a, c]) => g.addColorStop(a, c)); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const nube = (cx, cy, s, a, b) => { for (const [c, dy] of [[b, 5], [a, 0]]) { x.fillStyle = c; x.beginPath(); for (let i = 0; i < 9; i++) { const k = (i - 4) / 4; x.moveTo(cx + k * s * 2.1, cy); x.ellipse(cx + k * s * 2.1, cy + dy - (1 - k * k) * s * 0.35, s * (0.75 - Math.abs(k) * 0.35), s * (0.5 - Math.abs(k) * 0.22), 0, 0, 7); } x.fill(); } };
    for (let i = 0; i < 24; i++) nube(rnd() * w, 300 + rnd() * 250, 14 + rnd() * 26, i % 2 ? "#ffe6ae" : "#fff3d2", i % 2 ? "#eea45c" : "#f3bd78"); });
  suelto(new THREE.PlaneGeometry(330, 210), new THREE.MeshBasicMaterial({ map: cielo, depthWrite: false, fog: false }), 0, 20, -64, -5);
  const mar = lienzo(1024, 512, (x, w, h) => { x.fillStyle = "#1d7fa6"; x.fillRect(0, 0, w, h); for (let i = 0; i < 150; i++) { x.fillStyle = i % 3 ? "#56b6d3" : "#ffd79a"; x.globalAlpha = 0.5; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 12 + rnd() * 30, 2, 0, 0, 7); x.fill(); } }); mar.wrapS = THREE.RepeatWrapping;
  suelto(new THREE.PlaneGeometry(330, 100).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: mar }), 0, -6.4, -28);
  for (let i = 0; i < 34; i++) { const s = 0.7 + rnd() * 2.2; pon(new THREE.CylinderGeometry(s, s * 1.15, 0.6, 7), i % 2 ? "#dff4fd" : "#bfe6f7", 0.06, { x: (rnd() - 0.5) * 84, y: -6.2, z: 4 - rnd() * 42, ry: rnd() * 6 }); }

  // El cuartel de la Marina y los barcos que rodean la bahía
  { const E = { x: 0, y: -3, z: -30, e: 1.25 }, C = "#e9dcc4", D = "#cdb995", T = "#3b7fa6", p = (g, c, w) => pon(g, c, w, E);
    p(caja(40, 7, 6, 0, 2, 0), D, 0.12); p(caja(24, 7, 6, 0, 8, -1), C, 0.12); for (const s of [-1, 1]) { p(caja(5, 15, 5, s * 15, 6, 0), C, 0.12); p(new THREE.ConeGeometry(4.2, 4, 4).rotateY(PI / 4).translate(s * 15, 15.4, 0), T, 0.12); p(caja(4, 12, 4, s * 23, 4, 0), C, 0.12); p(new THREE.ConeGeometry(3.4, 3.2, 4).rotateY(PI / 4).translate(s * 23, 11.6, 0), T, 0.12); } for (let i = -5; i <= 5; i++) p(caja(1.1, 2, 0.3, i * 3.4, 2.4, 3.1), "#4b4239", 0);
    const b = lienzo(256, 384, (x) => { x.fillStyle = "#fff8ea"; x.fillRect(0, 0, 256, 384); x.strokeStyle = "#24588a"; x.lineWidth = 16; x.strokeRect(12, 12, 232, 360); x.fillStyle = "#1b3f68"; x.font = "900 142px 'Hiragino Mincho ProN','Noto Serif JP',serif"; x.textAlign = "center"; x.fillText("正", 128, 176); x.fillText("義", 128, 326); }), mat = new THREE.MeshBasicMaterial({ map: b }); for (const s of [-1, 1]) suelto(new THREE.PlaneGeometry(5, 7.5), mat, s * 18.75, 6.3, -26.6);
    const vela = lienzo(128, 96, (x) => { x.fillStyle = "#f7f3e6"; x.fillRect(0, 0, 128, 96); x.fillStyle = "#2b5f93"; x.fillRect(0, 0, 128, 15); x.fillRect(0, 81, 128, 15); x.font = "900 34px 'Arial Black',sans-serif"; x.textAlign = "center"; x.fillText("MARINE", 64, 60, 116); }), velas = new THREE.MeshBasicMaterial({ map: vela, side: THREE.DoubleSide });
    for (const [x, z, e] of [[-42, -38, 1.5], [-31, -25, 1], [40, -36, 1.5], [55, -44, 1.4], [-58, -46, 1.5]]) { pon(forma([[-5, 0], [5.6, 0], [4, -3], [-4, -3], [-5, 0]], 3), "#5b7fa4", 0.1, { x, y: -3.4, z, e }); pon(caja(0.3, 9, 0.3, 0, 4.5, 1.5), "#6d4527", 0.05, { x, y: -3.4, z, e }); const m = suelto(new THREE.PlaneGeometry(6.4, 4.8), velas, x, -3.4 + 5.6 * e, z + 1.9 * e); m.scale.setScalar(e); } }
  // El muro donde está parada la Buda, atrás del patíbulo
  pon(caja(15, 14, 3, 0, -0.6, -12.5), "#d8c39c", 0.1); pon(caja(16, 0.7, 3.6, 0, 6.6, -12.5), "#e9dcc4", 0.1); for (let i = -2; i <= 2; i++) pon(caja(1, 1.9, 0.2, i * 2.8, 3.2, -10.95), "#a58a62", 0);

  // La plaza donde se pelea
  const [PL, IZ, DE, AR] = PISOS, MED = PL.x1, losa = lienzo(1024, 256, (x, w, h) => { x.fillStyle = "#d9cbb0"; x.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let i = -1; i < 12; i++) { x.fillStyle = ["#e6dac2", "#d3c4a6", "#ddcfb4", "#cbbb9c"][Math.floor(rnd() * 4)]; x.fillRect(i * 96 + (r % 2) * 48 + 3, r * 64 + 3, 90, 58); } x.strokeStyle = "#8f7d60"; x.lineWidth = 5; for (let i = 0; i < 9; i++) { let a = rnd() * w, b = rnd() * h; x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 4; k++) x.lineTo((a += (rnd() - 0.5) * 90), (b += (rnd() - 0.5) * 60)); x.stroke(); } });
  { const g = caja(MED * 2, 0.5, 5, 0, -0.25, 0), m = suelto(g, toon("#ffffff", { map: losa }), 0, 0, 0); m.add(new THREE.Mesh(g, linea(0.09))); // abajo es maciza (GRUESO): la roca llega hasta donde te pega en la cabeza
    pon(forma([[-MED, 0], [MED, 0], [MED - 0.25, -1.5], [MED - 1.1, -2.6], [MED - 3.6, -3], [4.6, -4], [1.4, -3.5], [-1.6, -4.7], [-5.2, -3.4], [-8.2, -3], [-MED + 1, -2.5], [-MED + 0.2, -1.4], [-MED, 0]], 4.4).translate(0, -0.5, -2.2), "#a68f6b", 0.09);
    for (let i = 0; i < 19; i++) { const h = 0.7 + rnd() * 1.5, x = -MED + 0.6 + (i / 18) * (MED * 2 - 1.2); pon(cono(0.26, h, 6).rotateX(PI).translate(x, -0.5 - h / 2, 2.35), i % 2 ? "#d8f2fd" : "#aee0f6", 0.035); } }
  // El patíbulo: se pisa hasta arriba
  { const M = "#8a5b36", y = AR.y, w = AR.x1 - AR.x0; for (const x of [-2.5, 2.5]) for (const z of [-2.1, -0.9]) pon(caja(0.42, y, 0.42, x, y / 2, z), M, 0.05); for (const s of [-1, 1]) pon(caja(2.2, 0.26, 0.3).rotateZ(s * 0.8).translate(s * 1.8, y - 0.95, -1.1), "#6d4527", 0.04);
    pon(caja(w, 0.34, 2.8, 0, y - 0.17, -0.95), "#c98d54", 0.07); for (let i = -3; i <= 3; i++) pon(caja(0.06, 0.36, 2.84, i * 0.92, y - 0.18, -0.95), M, 0); for (const s of [-1, 1]) { pon(caja(0.12, 4, 0.12, s * 2.6, y + 2, -1.4), "#3c4654", 0.03); pon(caja(0.5, 0.5, 0.06, s * 2.6, y + 4, -1.4).rotateZ(0), "#aab4c0", 0.03); } }
  // La ola congelada (izquierda) y la cubierta del Moby Dick (derecha)
  { const x = (IZ.x0 + IZ.x1) / 2, w = IZ.x1 - IZ.x0, O = { x, y: IZ.y }; pon(caja(w, 0.34, 2.6, 0, -0.17, -0.9), "#eafaff", 0.07, O); pon(forma([[-2.5, 0], [2.5, 0], [0.4, -0.95, 1.7, -0.85], [-2.5, 0, -1, -1.15]], 1.3).translate(0, -0.34, -2.1), "#9bd8f2", 0.07, O); // la panza de hielo va atrás: no tapa a quien esté abajo
   
    const ola = [[-9, -12], [-2.2, 5.2, -8.4, 2], [3.4, 3, 2.6, 6.8], [2, 1.8, 3.3, 1.4], [0.2, 3.3, 2, 3.4], [-3.4, -12, -3.6, 2.2]]; pon(forma(ola, 2), "#8fd2ef", 0.12, { x: x - 6.4, y: IZ.y - 1, z: -13 }); pon(forma(ola, 0.6), "#d6f3fe", 0, { x: x - 7.6, y: IZ.y - 1.6, z: -11.4, e: 0.86 }); }
  { const x = (DE.x0 + DE.x1) / 2, w = DE.x1 - DE.x0, O = { x, y: DE.y }; pon(caja(w, 0.34, 2.6, 0, -0.17, -0.9), "#c98d54", 0.07, O); pon(caja(w + 0.06, 0.13, 2.66, 0, -0.06, -0.9), "#f3dfae", 0, O); for (let i = -2; i <= 2; i++) pon(caja(0.07, 0.36, 2.64, i * 1.02, -0.18, -0.9), "#8a5b36", 0, O);
    const B = { x: x + 8.4, y: DE.y - 5.2, z: -13, e: 1.15 }; pon(new THREE.SphereGeometry(5, 32, 22).scale(1.35, 0.95, 1), "#f6fafc", 0.12, B); pon(new THREE.SphereGeometry(5.04, 32, 22, 0, TAU, PI * 0.56, PI * 0.44).scale(1.35, 0.95, 1), "#cfe0ea", 0, B); pon(bola(0.42, -4.2, 0.9, 3.4), INK, 0, B); pon(new THREE.TorusGeometry(3.4, 0.13, 8, 40, PI * 0.62).rotateZ(PI * 1.16).translate(-1.6, 0.5, 4.75), INK, 0, B); pon(caja(0.6, 15, 0.6, 7.5, 10, -2), "#8a5b36", 0.07, B); pon(forma([[3.4, 9], [11.6, 9], [11.2, 16.5, 12.4, 12.5], [3.8, 16.5, 7.5, 17], [3.4, 9, 2.6, 12.5]], 0.2).translate(0, 0, -1.6), "#f7f3e6", 0.07, B); }

  // Ohara chan de Sengoku: la Buda dorada
  const jefe = crew.crear({ color: "#f0b429", ropa: TRAJES.garp.ropa.filter((p) => /traje|pantalon/.test(p)) }); await jefe.lista; const ESC = 5.6, oro = toon("#f2b62e", { emissive: "#7a4a00", emissiveIntensity: 0.35 }); jefe.anima("stand"); jefe.cara("cat"); for (let i = 0; i < 6; i++) jefe.update(0.05);
  jefe.root.traverse((o) => { if (o.isMesh && o.material.side !== THREE.BackSide) { if (o.name === "face") o.material.color.set("#ffc94a"); else o.material = oro; } }); jefe.root.scale.setScalar(ESC); jefe.root.position.set(0, 2.6, -17); mundo.add(jefe.root); jefe.root.updateMatrixWorld(true);
  const cabeza = jefe.bones.head, rizos = [], R = 0.78 * ESC, centro = V(0, 2.6 + 1.72 * ESC, -17), inv = cabeza.matrixWorld.clone().invert(); for (let a = 0; a < 5; a++) for (let i = 0, n = [16, 15, 12, 8, 3][a]; i < n; i++) { const t = (i / n) * TAU + a * 0.3, f = 0.34 + a * 0.28; rizos.push(new THREE.SphereGeometry(0.17 * ESC, 14, 10).translate(centro.x + Math.cos(t) * Math.cos(f) * R, centro.y + Math.sin(f) * R, centro.z + Math.sin(t) * Math.cos(f) * R * 0.95)); }
  const rizo = mergeGeometries(rizos).applyMatrix4(inv), pelo = new THREE.Mesh(rizo, oro), esc = V().setFromMatrixScale(inv).x; pelo.add(new THREE.Mesh(rizo, linea(0.1 * esc))); cabeza.add(pelo); // se mueven con su cabeza
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: lienzo(256, 256, (x) => { const r = x.createRadialGradient(128, 128, 30, 128, 128, 128); r.addColorStop(0, "#fff3b0ee"); r.addColorStop(0.55, "#ffd25a88"); r.addColorStop(1, "#ffd25a00"); x.fillStyle = r; x.fillRect(0, 0, 256, 256); }), transparent: true, depthWrite: false })); halo.position.set(0, 11, -24); halo.scale.setScalar(34); halo.renderOrder = -1; mundo.add(halo);
  // Un velo cálido entre lo de atrás y la pelea: así los peleadores siempre se leen
  const velo = suelto(new THREE.PlaneGeometry(260, 160), new THREE.MeshBasicMaterial({ color: "#ffd9a0", transparent: true, opacity: 0.3, depthWrite: false }), 0, 20, -8, 1);

  for (const [k, l] of montones) { const m = new THREE.Mesh(mergeGeometries(l), k[0] === "c" ? toon(k.slice(1)) : linea(+k.slice(1))); m.matrixAutoUpdate = false; mundo.add(m); } montones.clear();

  // Las llamas azules de Marco traen de regreso a quien cayó
  const AZUL = lienzo(128, 128, (x) => { x.scale(0.5, 0.5); for (const [c, k] of [["#0e4f96", 1], ["#2fb5f2", 0.86], ["#b6f3ff", 0.55]]) { x.fillStyle = c; x.beginPath(); x.moveTo(128, 128 - 112 * k); for (const [a, b, e, f] of [[176, 80, 168, 120], [214, 96, 204, 160], [188, 236, 128, 236], [68, 236, 52, 160], [42, 96, 88, 120], [80, 80, 128, 16]]) x.quadraticCurveTo(128 + (a - 128) * k, 150 + (b - 150) * k, 128 + (e - 128) * k, 150 + (f - 150) * k); x.fill(); } });
  const llamas = Array.from({ length: 4 }, () => [-1, 0, 1].map((s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: AZUL, transparent: true, depthWrite: false, rotation: s * -0.5 })); m.visible = false; m.userData.s = s; m.renderOrder = 2; scene.add(m); return m; }));
  let animo = "", hasta = 0, t = 0, sube = 0, cuenta = 0;
  return {
    mundo, jefe, DIBUJOS: { azul: AZUL }, centro,
    /** Qué cara pone la Buda y por cuánto: "happy" (salió alguien volando) · "ouch" · "cat". */
    pone(cara, ms = 1400, brazo = 0) { animo = cara; hasta = performance.now() + ms; jefe.cara(cara); if (brazo) sube = 1; },
    fuego(i, x, y, on, n) { for (const m of llamas[i]) { m.visible = on; if (!on) continue; const s = m.userData.s, k = 1 + Math.sin(n * 0.35 + s * 2) * 0.1; m.position.set(x + s * 0.75, y - 0.35 - Math.abs(s) * 0.15, 0.2); m.scale.set((1.7 - Math.abs(s) * 0.45) * k, (1.9 - Math.abs(s) * 0.5) * (2 - k), 1); } },
    mueve(dt, quien = true) {
      t += dt; mar.offset.x = t * 0.004; if (animo && performance.now() > hasta) { animo = ""; jefe.cara("cat"); } sube = Math.max(0, sube - dt * 0.8); if (!quien || (cuenta++ % 2 && !sube)) return; // de lejos, con la mitad de los cuadros alcanza
      jefe.update(dt * 2); gira(jefe, "upperR", EX, -1.5); gira(jefe, "foreR", EX, -0.5); if (sube) { const k = Math.sin(Math.min(1, sube) * PI); gira(jefe, "upperL", EZ, k * 1.6); } jefe.root.position.y = 2.6 + (calm ? 0 : Math.sin(t * 1.1) * 0.06);
    },
    velo,
  };
}
