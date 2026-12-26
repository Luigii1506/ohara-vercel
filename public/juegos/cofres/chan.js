// Ohara chan: carga el modelo hecho en Blender (blender/chan.py) y le pone cara, pijama, contorno y animaciones.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const INK = "#14110f";
function canvas(w, h, draw, repeat) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// La cara se dibuja «de frente» (x, y de −1 a 1) y esto la dobla sobre la esfera para que no se estire.
const on = (x, y) => { const t = Math.acos(Math.max(-1, Math.min(1, y))), s = Math.max(1e-3, Math.sin(t)); return [256 + (Math.asin(Math.max(-1, Math.min(1, x / s))) / 6.28319) * 1024, (t / 3.14159) * 512]; };
function drawFace(mood) {
  return canvas(1024, 512, (g) => {
    const line = (fn, n = 28) => { g.beginPath(); for (let i = 0; i <= n; i++) g.lineTo(...on(...fn(i / n))); };
    const oval = (x, y, rx, ry) => line((t) => [x + Math.cos(t * 6.2832) * rx, y + Math.sin(t * 6.2832) * ry]);
    g.fillStyle = "#fff"; g.fillRect(0, 0, 1024, 512);
    // Sombra rosita del ala y de la barbilla, como en la hoja de personaje.
    const shade = (y0, y1) => { const s = g.createLinearGradient(0, y0, 0, y1); s.addColorStop(0, "#f3c9d4"); s.addColorStop(0.8, "#f8dbe3"); s.addColorStop(1, "#fff"); g.fillStyle = s; g.fillRect(0, Math.min(y0, y1), 1024, Math.abs(y1 - y0)); };
    shade(0, 196); shade(512, 452);
    g.fillStyle = "#fff"; g.beginPath(); g.moveTo(80, 196); g.quadraticCurveTo(256, 88, 432, 196); g.fill();
    g.lineCap = g.lineJoin = "round"; g.strokeStyle = INK;
    g.fillStyle = "#ffa9b9"; for (const s of [-1, 1]) { oval(s * 0.66, -0.25, 0.135, 0.09); g.fill(); }
    g.lineWidth = 9; for (const s of [-1, 1]) { line((t) => { const x = -0.78 + 1.45 * t; return [s * x, 0.1 - 0.9 * x - 0.42 * x * x]; }); const [ex, ey] = on(s * 0.67, -0.6915); g.quadraticCurveTo(ex + s * 40, ey + 28, ex + s * 62, 512); g.stroke(); }
    const arc = (x, y, w, h) => { line((t) => [x + (t - 0.5) * 2 * w, y + h * (1 - (2 * t - 1) ** 2)]); g.lineWidth = 11; g.stroke(); };
    const mouth = (w, d, y) => {
      const edge = () => { g.beginPath(); for (let i = 0; i <= 20; i++) { const t = i / 20; g.lineTo(...on((t - 0.5) * 2 * w, y - 0.03 * (1 - (2 * t - 1) ** 2))); } for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; g.lineTo(...on(Math.cos(a) * w * (1 - 0.12 * Math.sin(a)), y - Math.sin(a) ** 0.75 * d)); } g.closePath(); };
      edge(); g.fillStyle = "#7d1a1c"; g.fill(); g.save(); edge(); g.clip(); oval(0, y - d * 1.02, w * 0.68, d * 0.5); g.fillStyle = "#f26b6b"; g.fill(); g.restore(); edge(); g.lineWidth = 8.5; g.stroke();
    };
    const eyes = () => { g.fillStyle = INK; for (const s of [-1, 1]) { oval(s * 0.46, 0.02, 0.098, 0.18); g.fill(); } };
    if (mood === "open") { eyes(); mouth(0.29, 0.34, -0.31); }
    if (mood === "blink") { for (const s of [-1, 1]) arc(s * 0.47, 0.04, 0.14, -0.09); mouth(0.29, 0.34, -0.31); } // parpadeo: SOLO los ojos; la boca sigue igual que en «open»
    if (mood === "cat") { eyes(); g.lineWidth = 9; for (const s of [-1, 1]) { line((t) => [s * (0.02 + t * 0.2), -0.36 - 0.1 * Math.sin(t * 3.1416)]); g.stroke(); } }
    if (mood === "happy") { for (const s of [-1, 1]) arc(s * 0.47, 0.0, 0.14, 0.12); mouth(0.31, 0.33, -0.27); }
    if (mood === "serene") { for (const s of [-1, 1]) arc(s * 0.47, 0.04, 0.14, -0.09); arc(0, -0.36, 0.19, -0.1); }
    const starEye = (x, y, r) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, d = i % 2 ? r * 0.36 : r * (i % 4 ? 0.82 : 1); g.lineTo(...on(x + Math.sin(a) * d, y + Math.cos(a) * d)); } g.closePath(); g.fillStyle = "#ffd200"; g.fill(); g.lineWidth = 7; g.stroke(); };
    if (mood === "stars") { for (const s of [-1, 1]) starEye(s * 0.46, 0.04, 0.27); mouth(0.33, 0.38, -0.28); }
    if (mood === "wink") { g.fillStyle = INK; oval(-0.46, 0.02, 0.098, 0.18); g.fill(); arc(0.47, 0.0, 0.13, 0.1); mouth(0.27, 0.28, -0.31); }
    if (mood === "cry") {
      for (const s of [-1, 1]) { g.fillStyle = "#8fd4f5"; g.beginPath(); for (const [x, y] of [[0.36, -0.06], [0.6, -0.06], [0.66, -0.5], [0.56, -0.62], [0.42, -0.5]]) g.lineTo(...on(s * x, y)); g.closePath(); g.lineWidth = 6; g.fill(); g.stroke(); arc(s * 0.47, 0.02, 0.15, -0.1); }
      g.beginPath(); for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI; g.lineTo(...on(Math.cos(a) * 0.24, -0.62 + Math.sin(a) * 0.24)); } for (let i = 0; i <= 12; i++) g.lineTo(...on(-0.24 + i * 0.04, -0.62 + 0.025 * Math.sin(i * 1.57))); g.closePath(); g.fillStyle = "#7d1a1c"; g.fill(); g.lineWidth = 9; g.stroke();
    }
    if (mood === "ouch") {
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(...on(s * 0.62, 0.17)); g.lineTo(...on(s * 0.36, 0.05)); g.lineTo(...on(s * 0.62, -0.07)); g.lineWidth = 12; g.stroke(); }
      line((t) => [(t - 0.5) * 0.5, -0.42 + 0.055 * Math.sin(t * 18.85)]); g.lineWidth = 10; g.stroke();
    }
  });
}
const cloth = () => canvas(512, 512, (g) => {
  g.fillStyle = "#5fbdea"; g.fillRect(0, 0, 512, 512);
  const N = 5, q = 512 / N; let a = 7; const r = () => (a = (a * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5 + (r() - 0.5) * 0.36 + (j % 2) * 0.4) * q, y = (j + 0.5 + (r() - 0.5) * 0.36) * q, k = (i + j * 2) % 3, rot = r() * 6;
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
      g.save(); g.translate(x + ox, y + oy); g.rotate(k === 1 ? 0 : rot); g.lineWidth = 5; g.lineJoin = "round"; g.strokeStyle = "#3b7fa8"; g.beginPath();
      if (k === 0) for (let n = 0; n < 10; n++) { const s = (n * Math.PI) / 5, d = n % 2 ? 11 : 23; g.lineTo(Math.sin(s) * d, -Math.cos(s) * d); }
      else if (k === 1) { g.moveTo(-26, 11); g.arc(-15, 3, 11, 2.2, 4.8); g.arc(2, -5, 14, 3.7, 6); g.arc(17, 3, 11, 5, 1); g.lineTo(-26, 13); }
      else { g.arc(0, 0, 20, 0.7, 5.5); g.arc(9, -3, 15, 5.2, 1.15, true); }
      g.closePath(); g.stroke(); g.fillStyle = k === 1 ? "#fff" : "#ffd451"; g.fill(); g.restore();
    }
  }
}, true);
const straw = () => canvas(1024, 512, (g) => {
  g.fillStyle = "#ffcb14"; g.fillRect(0, 0, 1024, 256); g.fillStyle = "#fbbd1c"; g.fillRect(0, 256, 1024, 256);
  g.fillStyle = "#eba51f"; g.fillRect(0, 372, 1024, 140); // por abajo, más oscura
  g.strokeStyle = "#b9780f"; g.lineCap = "round"; let a = 11; const r = () => (a = (a * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 8; k++) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
    const x = k * 128 + 22 + i * 10 + j * 3; g.lineWidth = 2.6; if (r() < 0.8) { const y = 26 + j * 22 + r() * 8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1.5, y + 11 + r() * 5); g.stroke(); }
    if (j < 2 && r() < 0.75) { const y = 292 + j * 22 + r() * 6; g.beginPath(); g.moveTo(x + 50, y); g.lineTo(x + 50, y + 13); g.stroke(); }
  }
}, true);

// ---------- Ohara chan 2 (chan2.glb, vistas de referencias/oharachan2): X que cruza la cara, ojos grandes y sonrisa roja ----------
// Solo se pinta la mitad de enfrente de la cabeza, al doble de detalle.
export function drawFace2(mood) {
  const t = canvas(1024, 1024, (g) => {
    g.scale(2, 2);
    const line = (fn, n = 40) => { g.beginPath(); for (let i = 0; i <= n; i++) g.lineTo(...on(...fn(i / n))); };
    const oval = (x, y, rx, ry) => line((t) => [x + Math.cos(t * 6.2832) * rx, y + Math.sin(t * 6.2832) * ry]);
    g.fillStyle = "#fff"; g.fillRect(0, 0, 512, 512);
    // Sombra gris lavanda: bajo el ala y en las orillas de la barbilla
    g.fillStyle = "#cfcfdb"; g.beginPath(); g.moveTo(0, 0); g.lineTo(512, 0); g.lineTo(512, 262); g.quadraticCurveTo(410, 168, 256, 160); g.quadraticCurveTo(102, 168, 0, 262); g.fill();
    const lo = g.createLinearGradient(0, 512, 0, 400); lo.addColorStop(0, "#cfcfdb"); lo.addColorStop(0.62, "#d6d6e1"); lo.addColorStop(0.66, "#ffffff00"); g.fillStyle = lo; g.fillRect(0, 380, 512, 132);
    g.lineCap = g.lineJoin = "round"; g.strokeStyle = g.fillStyle = "#0a0909";
    g.fillStyle = "#ffabb9"; for (const s of [-1, 1]) { oval(s * 0.715, -0.29, 0.165, 0.145); g.fill(); }
    g.lineWidth = 9.5; for (const s of [-1, 1]) { line((t) => [s * (-0.62 + 1.15 * t), -0.70 + 1.46 * t]); g.stroke(); }
    const INK2 = "#0a0909", eye = (s) => { g.fillStyle = INK2; oval(s * 0.455, 0.055, 0.115, 0.245); g.fill(); };
    const arc = (x, y, w, h, lw = 11) => { line((t) => [x + (t - 0.5) * 2 * w, y + h * (1 - (2 * t - 1) ** 2)]); g.lineWidth = lw; g.stroke(); };
    // Boca en D: orilla de arriba casi recta, lengua abajo
    const mouth = (w, d, y = -0.31) => {
      const edge = () => { g.beginPath(); for (let i = 0; i <= 20; i++) { const t = i / 20; g.lineTo(...on((t - 0.5) * 2 * w, y - 0.035 * (1 - (2 * t - 1) ** 2))); } for (let i = 1; i < 28; i++) { const a = (i / 28) * Math.PI; g.lineTo(...on(Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.8 * w * 0.98, y - Math.sin(a) ** 0.85 * d)); } g.closePath(); };
      edge(); g.fillStyle = "#dc333b"; g.fill(); g.save(); edge(); g.clip(); oval(0, y - d * 0.98, w * 0.86, d * 0.58); g.fillStyle = "#ff6f7b"; g.fill(); g.restore(); edge(); g.lineWidth = 9.5; g.stroke();
    };
    const star = (x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, d = i % 2 ? r * 0.46 : r; g.lineTo(...on(x + Math.sin(a) * d * 0.8, y + Math.cos(a) * d)); } g.closePath(); g.fillStyle = "#ffcf26"; g.fill(); g.lineWidth = 8; g.stroke(); };
    if (mood === "open") { eye(-1); eye(1); mouth(0.255, 0.45); }
    if (mood === "blink") { for (const s of [-1, 1]) arc(s * 0.455, 0.08, 0.14, -0.12, 12); mouth(0.255, 0.45); }
    if (mood === "cat") { eye(-1); eye(1); arc(0, -0.36, 0.17, -0.13); }
    if (mood === "happy") { for (const s of [-1, 1]) arc(s * 0.455, -0.03, 0.14, 0.17, 12); mouth(0.275, 0.47); }
    if (mood === "serene") { for (const s of [-1, 1]) arc(s * 0.455, 0.08, 0.14, -0.12, 12); arc(0, -0.36, 0.17, -0.13); }
    if (mood === "wink") { eye(-1); arc(0.455, -0.03, 0.14, 0.17, 12); mouth(0.255, 0.42); }
    if (mood === "stars") { for (const s of [-1, 1]) star(s * 0.455, 0.05, 0.3); mouth(0.285, 0.5); }
    if (mood === "ouch") { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(...on(s * 0.6, 0.2)); g.lineTo(...on(s * 0.34, 0.05)); g.lineTo(...on(s * 0.6, -0.1)); g.lineWidth = 13; g.stroke(); } line((t) => [(t - 0.5) * 0.46, -0.48 + 0.06 * Math.sin(t * 18.85)]); g.lineWidth = 11; g.stroke(); }
    if (mood === "cry") {
      for (const s of [-1, 1]) { g.beginPath(); for (const [x, y] of [[0.36, -0.02], [0.57, -0.02], [0.6, -0.45], [0.52, -0.6], [0.4, -0.52]]) g.lineTo(...on(s * x, y)); g.closePath(); g.fillStyle = "#8fd4f5"; g.lineWidth = 7; g.fill(); g.stroke(); arc(s * 0.455, 0.05, 0.15, -0.12, 12); }
      g.beginPath(); for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI; g.lineTo(...on(Math.cos(a) * 0.21, -0.7 + Math.sin(a) * 0.26)); } g.closePath(); g.fillStyle = "#dc333b"; g.fill(); g.lineWidth = 10; g.stroke();
    }
  }); t.repeat.x = 2; return t;
}
export const straw2 = () => canvas(2048, 1024, (g) => {
  const Y = "#ffcf33", D = "#f3b03a", L = "#ffe386";
  g.fillStyle = D; g.fillRect(0, 0, 2048, 240); g.fillStyle = L; g.fillRect(0, 240, 2048, 50); g.fillStyle = Y; g.fillRect(0, 284, 2048, 228); // ala: abajo oscura, orilla clara, arriba amarilla
  g.fillStyle = Y; g.fillRect(0, 512, 2048, 512); g.fillStyle = "#f0b62c"; g.fillRect(0, 512, 2048, 60); // copa
  g.lineCap = "round"; let a = 23; const r = () => (a = (a * 16807) % 2147483647) / 2147483647;
  const tick = (x, y, dx, dy, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x - dx, y - dy); g.quadraticCurveTo(x + dy * 0.12, y + dx * 0.05, x + dx, y + dy); g.stroke(); };
  for (let k = 0; k < 14; k++) { const x = (k + 0.5) * (2048 / 14) + (r() - 0.5) * 26; for (let j = 0; j < 3; j++) { tick(x + j * 7 - 7, 96 + j * 24, 30 - j * 4, 0, 6, "#b9741c"); tick(x + 60 + j * 7, 352 + j * 34, 30 - j * 3, 0, 6, "#dc9522"); } }
  for (let k = 0; k < 64; k++) for (let j = 0; j < 3; j++) if (r() < 0.86) tick(k * 32 + 10 + r() * 10, 606 + j * 62 + r() * 12, 1.5, 19 - j * 2, 6, "#dc9522");
}, true);

export async function loadChan(url, gradientMap) {
  const gltf = await new GLTFLoader().loadAsync(url), root = gltf.scene, bones = {}, faces = {}, skins = [], suits = {}, two = url.includes("chan2");
  for (const m of ["open", "blink", "cat", "happy", "serene", "ouch", "stars", "wink", "cry"]) faces[m] = (two ? drawFace2 : drawFace)(m);
  const toon = (o) => new THREE.MeshToonMaterial({ gradientMap, ...o }), mats = { face: toon({ map: faces.open }), straw: toon({ map: two ? straw2() : straw(), side: THREE.DoubleSide }), cloth: two ? null : toon({ map: cloth() }), color: toon({ vertexColors: true }) };
  // Contorno: la misma malla inflada por sus normales y vista por dentro.
  const ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  ink.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normalize(normal) * ${two ? "0.038" : "0.032"};`); };
  root.traverse((o) => { if (o.isBone) bones[o.name.replace(".", "")] = o; if (o.isSkinnedMesh) skins.push(o); });
  for (const o of skins) {
    const n = o.name; o.frustumCulled = false; o.material = n === "face" ? mats.face : n === "straw" ? mats.straw : n === "pj_cloth" || n === "pj_trim" ? mats.cloth : mats.color;
    const suit = n.startsWith("red") ? "rojo" : n.startsWith("pj") ? "pijama" : null; if (suit) (suits[suit] ??= []).push(o);
    if (n.endsWith("_line") || n === "pj_trim") continue;
    const line = new THREE.SkinnedMesh(o.geometry, ink); line.frustumCulled = false; line.bind(o.skeleton, o.bindMatrix); o.parent.add(line); if (suit) suits[suit].push(line);
    line.position.copy(o.position); line.quaternion.copy(o.quaternion); line.scale.copy(o.scale);
  }
  // Todas las animaciones corren siempre y solo cambia su peso, poco a poco y sumando 1: cambiar de una a otra a media mezcla no da brincos.
  const mixer = new THREE.AnimationMixer(root), acts = Object.fromEntries(gltf.animations.map((a) => { const x = mixer.clipAction(a); x.play().setEffectiveWeight(0); x.w = 0; return [a.name, x]; })), rest = bones.head?.quaternion.clone(); let now = null, speed = 5;
  return {
    root, bones, clips: Object.keys(acts),
    wear(name) { for (const [k, list] of Object.entries(suits)) for (const o of list) o.visible = k === name; },
    warm(renderer) { renderer.initTexture(mats.face.map); }, // sube la cara a la tarjeta de video antes de jugar
    mood(m) { mats.face.map = faces[m] ?? faces.open; },
    play(name, fade = 0.22) { if (now === name || !acts[name]) return; const x = acts[name]; if (x.w < 0.01) x.time = 0; if (now === null) x.w = 1; now = name; speed = 1 / Math.max(0.01, fade); },
    update(dt) {
      let all = 0; for (const [k, x] of Object.entries(acts)) all += x.w = Math.min(1, Math.max(0, x.w + (k === now ? 1 : -1) * speed * dt)); if (all) for (const x of Object.values(acts)) x.setEffectiveWeight(x.w / all);
      // El mezclador NO vuelve a escribir un hueso que no cambió: sin regresar la cabeza a como la dejó, el giro que le pone el juego se iría sumando (temblor).
      if (rest) bones.head.quaternion.copy(rest); mixer.update(dt); if (rest) rest.copy(bones.head.quaternion);
    },
  };
}
