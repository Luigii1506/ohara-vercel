// «Las manotas de Robin»: todo lo que se ve menos la gente, hecho con código. Enies Lobby, donde nunca se hace de noche: una plaza de piedra frente a la Torre
// de la Justicia, el mar que se cae alrededor, las banderas del Gobierno Mundial y el público (marines y la Familia Franky). En medio, el pilar de Robin; a los
// lados, los dos botones. La manota es de verdad: `manota(m, t)` la pone donde va a esa hora, y mide lo mismo que dicen las reglas.
import * as THREE from "three";
import { calm } from "../motor/escena.js";
import { crearBrazo, crearMano } from "../coliseo/mano.js";

const INK = "#14110f", PI = Math.PI, ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
/** Dónde está cada botón (x = ±LADO, z = 0), el pilar, y a qué altura pisan y se sienta Robin. */
export const LADO = 1.92, PILAR = -2.1, PISO = 0.3, TRONO = 2.75, ANG = Math.atan2(LADO, -PILAR), RADIO = Math.hypot(LADO, PILAR);
/** Lo más alto del brinco: con esto, la altura que pide la regla (LIBRA) es justo la orilla de arriba de la manota. */
export const BRINCO = 2.7;
const MAR = -1.2, FOSO = 30;
let seedR = 31; const rnd = () => ((seedR = (seedR * 16807) % 2147483647) / 2147483647), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), azar = (a) => (Math.random() - 0.5) * 2 * a, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sale = (x) => 1 - (1 - clamp(x)) ** 3;
function lienzo(w, h, draw) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
/** Junta geometrías; con `colores` cada una lleva el suyo. */
function junta(list, colores) {
  const pos = [], nor = [], col = [], q = new THREE.Color(); list.forEach((g0, i) => { const g = g0.index ? g0.toNonIndexed() : g0; for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); if (colores) { q.set(colores[i]); for (let n = 0; n < g.attributes.position.count; n++) col.push(q.r, q.g, q.b); } });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); if (colores) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); return g;
}
const caja = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), cil = (a, b, h, x, y, z, n = 24) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z), bolita = (x, y, z, a, b = a, c = a, n = 20) => new THREE.SphereGeometry(1, n, Math.round(n * 0.7)).scale(a, b, c).translate(x, y, z);
const FIN = "\n#include <colorspace_fragment>\n}";
const RUIDO = "float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}";

// ---------- Dibujos planos que siempre miran a la cámara ----------
const estrella = (x, cx, cy, n, R, r, a0 = 0) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = a0 + (i * PI) / n, k = i % 2 ? r : R * (0.82 + ((i * 7) % 5) * 0.045); x.lineTo(cx + Math.cos(a) * k, cy + Math.sin(a) * k); } x.closePath(); x.fill(); };
const nube = (x, color, k, off = 0) => { x.fillStyle = color; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + off, d = 62 * k; x.beginPath(); x.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, (34 + (i % 3) * 7) * k, 0, 7); x.fill(); } x.beginPath(); x.arc(128, 128, 72 * k, 0, 7); x.fill(); };
const petalo = (c1, c2) => lienzo(128, 128, (x) => { x.translate(64, 64); for (const [c, k] of [[INK, 1], [c1, 0.84]]) { x.fillStyle = c; x.beginPath(); x.moveTo(0, 54 * k); x.bezierCurveTo(-52 * k, 24 * k, -38 * k, -48 * k, -7 * k, -48 * k); x.quadraticCurveTo(0, -34 * k, 7 * k, -48 * k); x.bezierCurveTo(38 * k, -48 * k, 52 * k, 24 * k, 0, 54 * k); x.fill(); } x.fillStyle = c2; x.beginPath(); x.ellipse(0, 22, 9, 22, 0, 0, 7); x.fill(); });
/** Una mano abierta (la marca que deja en el cachete). */
const palmada = (x, c, k = 1) => { x.save(); x.translate(128, 140); x.scale(k, k); x.fillStyle = x.strokeStyle = c; x.lineCap = "round"; x.beginPath(); x.ellipse(0, 34, 47, 50, 0, 0, 7); x.fill(); x.lineWidth = 25; for (const [a, l] of [[-0.42, 104], [-0.13, 122], [0.15, 118], [0.44, 98]]) { x.beginPath(); x.moveTo(Math.sin(a) * 40, 20 - Math.cos(a) * 30); x.lineTo(Math.sin(a) * l, 20 - Math.cos(a) * l); x.stroke(); } x.lineWidth = 27; x.beginPath(); x.moveTo(-30, 44); x.lineTo(-76, 8); x.stroke(); x.restore(); };
const DIBUJOS = {
  plaf: lienzo(256, 256, (x) => { x.fillStyle = INK; estrella(x, 128, 128, 12, 126, 66); x.fillStyle = "#ff4d7d"; estrella(x, 128, 128, 12, 115, 60); x.fillStyle = "#ffd23a"; estrella(x, 128, 128, 12, 90, 48); x.fillStyle = "#fffbe0"; estrella(x, 128, 128, 12, 60, 32); }),
  golpe: lienzo(256, 256, (x) => { x.fillStyle = INK; estrella(x, 128, 128, 10, 126, 60); x.fillStyle = "#ffffff"; estrella(x, 128, 128, 10, 113, 53); x.fillStyle = "#ffe58a"; estrella(x, 128, 128, 10, 80, 38); x.fillStyle = "#fff"; estrella(x, 128, 128, 10, 52, 24); }),
  aro: lienzo(256, 256, (x) => { x.strokeStyle = "#fff"; x.lineWidth = 8; x.beginPath(); x.arc(128, 128, 112, 0, 7); x.stroke(); }),
  humo: lienzo(256, 256, (x) => { nube(x, "#c9d3e0", 1.05); x.save(); x.translate(-10, -14); nube(x, "#ffffff", 0.86, 0.35); x.restore(); }),
  rayas: lienzo(512, 512, (x) => { x.fillStyle = "#fff"; for (let i = 0; i < 46; i++) { const a = (i / 46) * 6.283 + (i % 3) * 0.03, r = 150 + ((i * 37) % 60), w = 0.018 + ((i * 13) % 5) * 0.004; x.beginPath(); x.moveTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r); x.lineTo(256 + Math.cos(a - w) * 256, 256 + Math.sin(a - w) * 256); x.lineTo(256 + Math.cos(a + w) * 256, 256 + Math.sin(a + w) * 256); x.fill(); } }),
  estrellita: lienzo(256, 256, (x) => { x.lineJoin = "round"; for (const [c, k] of [[INK, 1], ["#ffd23a", 0.76]]) { x.fillStyle = c; x.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * PI) / 5 - PI / 2, d = (i % 2 ? 56 : 118) * k; x.lineTo(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); } x.closePath(); x.fill(); } }),
  brillo: lienzo(256, 256, (x) => { x.fillStyle = "#fff"; x.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * PI) / 4, d = i % 2 ? 16 : 126; x.lineTo(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); } x.closePath(); x.fill(); }),
  petalo: petalo("#ff8fc4", "#ffd6ea"), petalo2: petalo("#b77bf0", "#e5cbff"),
  marca: lienzo(256, 256, (x) => { palmada(x, "#e8274a", 0.98); }),
  enojo: lienzo(128, 128, (x) => { x.lineCap = "round"; for (const [c, w] of [[INK, 22], ["#ff3b4e", 12]]) { x.strokeStyle = c; x.lineWidth = w; for (let i = 0; i < 4; i++) { x.save(); x.translate(64, 64); x.rotate((i * PI) / 2); x.beginPath(); x.moveTo(12, -44); x.quadraticCurveTo(12, -12, 44, -12); x.stroke(); x.restore(); } } }),
};
/** El escudo del Gobierno Mundial: la cruz con sus cuatro círculos. */
function escudo(x, cx, cy, r, c) { x.save(); x.translate(cx, cy); x.strokeStyle = x.fillStyle = c; x.lineCap = "round"; x.lineWidth = r * 0.13; for (const q of [0, 1]) { x.beginPath(); x.moveTo(q ? 0 : -r * 0.8, q ? -r * 0.8 : 0); x.lineTo(q ? 0 : r * 0.8, q ? r * 0.8 : 0); x.stroke(); } for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(Math.cos((i * PI) / 2) * r * 0.86, Math.sin((i * PI) / 2) * r * 0.86, r * 0.21, 0, 7); x.fill(); } x.beginPath(); x.arc(0, 0, r * 0.25, 0, 7); x.fill(); x.lineWidth = r * 0.09; x.beginPath(); x.arc(0, 0, r * 0.5, 0, 7); x.stroke(); x.restore(); }
/** Nubes de verano: montones de bolas con su luz arriba y su sombra azul abajo. */
const CUMULOS = many(3, (n) => lienzo(1024, 640, (x, w, h) => {
  const b = []; for (let i = 0; i < 64; i++) { const k = rnd(), a = (rnd() - 0.5) * 2, top = 0.86 * (1 - Math.abs(a) ** (1.5 + n * 0.3)) * (0.55 + 0.45 * Math.abs(Math.sin(a * (4 + n) + n * 2))); b.push([w / 2 + a * w * 0.4, h * 0.86 - k * top * h * 0.7, 34 + (1 - Math.abs(a)) * 58 * (0.6 + rnd() * 0.6)]); } b.sort((p, q) => p[1] - q[1]);
  const pasa = (dx, dy, k, c) => { x.fillStyle = c; for (const [a, d, r] of b) { x.beginPath(); x.arc(a + dx * r, d + dy * r, r * k, 0, 7); x.fill(); } x.fillRect(w * 0.12, h * 0.82, w * 0.76, h * 0.06); };
  pasa(0, 0, 1, "#a9c6ea"); x.globalCompositeOperation = "source-atop"; pasa(-0.07, -0.1, 0.93, "#cfe0f6"); pasa(-0.16, -0.2, 0.8, "#f0f6ff"); pasa(-0.24, -0.3, 0.62, "#ffffff"); const g = x.createLinearGradient(0, h * 0.5, 0, h * 0.9); g.addColorStop(0, "rgba(120,160,215,0)"); g.addColorStop(1, "rgba(120,160,215,.6)"); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = "destination-out"; const f = x.createLinearGradient(0, h * 0.78, 0, h * 0.9); f.addColorStop(0, "rgba(0,0,0,0)"); f.addColorStop(1, "#000"); x.fillStyle = f; x.fillRect(0, h * 0.78, w, h * 0.22);
}));
/** La Torre de la Justicia: el castillo blanco azulado con sus torres y banderas. */
const TORRE = lienzo(1024, 1280, (x, w, h) => {
  const g = (a, b, c, d) => { const q = x.createLinearGradient(a, 0, b, 0); q.addColorStop(0, d ? "#dfeafa" : "#e9f1fc"); q.addColorStop(0.45, c); q.addColorStop(1, "#8fa8cf"); return q; }, torre = (cx, y, an, al, techo = 1) => {
    x.fillStyle = g(cx - an, cx + an, "#c5d5ec"); x.fillRect(cx - an, y, an * 2, al); x.fillStyle = "#7f98c4"; x.fillRect(cx - an - 8, y + 26, an * 2 + 16, 9); x.fillStyle = "#d6e2f4"; x.fillRect(cx - an - 10, y, an * 2 + 20, 27); for (let i = 0; i < an / 9; i++) { x.fillStyle = "#d6e2f4"; x.fillRect(cx - an - 10 + i * 20, y - 14, 12, 16); }
    if (techo) { const t = x.createLinearGradient(cx - an, 0, cx + an, 0); t.addColorStop(0, "#7ea0dd"); t.addColorStop(1, "#4566a6"); x.fillStyle = t; x.beginPath(); x.moveTo(cx - an - 4, y); x.lineTo(cx, y - an * 2.5 * techo); x.lineTo(cx + an + 4, y); x.fill(); const p = y - an * 2.5 * techo; x.strokeStyle = "#5b78b0"; x.lineWidth = 5; x.beginPath(); x.moveTo(cx, p); x.lineTo(cx, p - 46); x.stroke(); x.fillStyle = "#f4f8ff"; x.beginPath(); x.moveTo(cx + 2, p - 46); x.lineTo(cx + 44, p - 34); x.lineTo(cx + 2, p - 20); x.fill(); }
    x.fillStyle = "#5d7bb2"; for (let j = 0; j < al / 78 - 1; j++) for (let i = 0; i < Math.max(1, Math.floor(an / 26)); i++) { const n = Math.max(1, Math.floor(an / 26)), X = cx + (i - (n - 1) / 2) * 44; x.beginPath(); x.arc(X, y + 72 + j * 78, 8, PI, 0); x.fillRect(X - 8, y + 72 + j * 78, 16, 22); x.fill(); } };
  torre(210, 640, 58, 560); torre(814, 640, 58, 560); torre(330, 470, 66, 760); torre(694, 470, 66, 760); torre(420, 330, 46, 900, 1.1); torre(604, 330, 46, 900, 1.1); torre(512, 300, 112, 960, 0.95);
  x.fillStyle = g(120, 904, "#bccde8", 1); x.fillRect(120, 900, 784, 380); x.fillStyle = "#d6e2f4"; for (let i = 0; i < 28; i++) x.fillRect(120 + i * 28.4, 880, 17, 24); x.fillStyle = "#7f98c4"; x.fillRect(112, 922, 800, 10);
  x.fillStyle = "#2f62b0"; x.beginPath(); x.moveTo(432, 420); x.lineTo(592, 420); x.lineTo(592, 690); x.lineTo(512, 740); x.lineTo(432, 690); x.fill(); x.strokeStyle = "#f4f8ff"; x.lineWidth = 6; x.stroke(); escudo(x, 512, 545, 62, "#ffffff"); // el estandarte
  x.fillStyle = "#4b6799"; x.beginPath(); x.arc(512, 1060, 74, PI, 0); x.fillRect(438, 1060, 148, 220); x.fill(); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(512 + s * (160 + i * 78), 1030, 18, PI, 0); x.fillRect(494 + s * (160 + i * 78), 1030, 36, 60); x.fill(); }
  x.globalCompositeOperation = "source-atop"; const n = x.createLinearGradient(0, 520, 0, h); n.addColorStop(0, "rgba(196,224,246,0)"); n.addColorStop(1, "rgba(214,236,250,.92)"); x.fillStyle = n; x.fillRect(0, 0, w, h);
});
/** Las Puertas de la Justicia: gigantes, entreabiertas, a lo lejos. */
const PUERTAS = lienzo(1024, 768, (x, w, h) => {
  for (const s of [-1, 1]) { const a = w / 2 + s * 26, b = w / 2 + s * 440, q = x.createLinearGradient(a, 0, b, 0); q.addColorStop(0, "#8fa9cb"); q.addColorStop(1, "#b9cbe2"); x.fillStyle = q; x.fillRect(Math.min(a, b), 60, Math.abs(b - a), h); x.fillStyle = "#7f98bd"; for (let i = 0; i < 6; i++) x.fillRect(Math.min(a, b), 120 + i * 112, Math.abs(b - a), 9); for (let i = 1; i < 5; i++) x.fillRect(a + s * i * 86, 60, 7, h); x.fillStyle = "#cfdcee"; x.fillRect(Math.min(a, b) - 8, 40, Math.abs(b - a) + 16, 28); }
  x.save(); x.beginPath(); x.rect(0, 0, w / 2 - 26, h); x.rect(w / 2 + 26, 0, w, h); x.clip(); escudo(x, w / 2, 360, 190, "#eaf2fc"); x.restore(); x.globalCompositeOperation = "source-atop"; const n = x.createLinearGradient(0, 0, 0, h); n.addColorStop(0, "rgba(186,219,243,.35)"); n.addColorStop(1, "rgba(206,232,248,.96)"); x.fillStyle = n; x.fillRect(0, 0, w, h);
});

export function crearMundo(stage) {
  const { scene, renderer, camera, grad, time } = stage, uK = { value: 0 }, toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...o }), liso = (o) => new THREE.MeshBasicMaterial(o);
  const lines = new Map(); function contorno(w) { if (!lines.has(w)) { const m = ink.clone(); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normal * ${w.toFixed(3)};`); }; m.customProgramCacheKey = () => `l${w}`; lines.set(w, m); } return lines.get(w); }
  const pon = (to, geo, mat, line = 0, shadow = true) => { const m = new THREE.Mesh(geo, typeof mat === "string" ? toon(mat) : mat); m.castShadow = shadow; m.receiveShadow = true; to.add(m); if (line) m.add(new THREE.Mesh(geo, contorno(line))); return m; };

  // ---------- Luz, cielo y mar. `uK` 0 = el día eterno de Enies Lobby · 1 = muerte súbita: el cielo se pone morado ----------
  let sun, sea, sky, hemi; scene.traverse((o) => { if (o.isDirectionalLight) sun = o; if (o.isHemisphereLight) hemi = o; if (o.geometry?.parameters?.width === 560) sea = o; if (o.geometry?.parameters?.radius === 300) sky = o; });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; sun.castShadow = true; sun.position.set(-3, 13, 7); sun.shadow.mapSize.set(1536, 1536); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  const C = (a, b) => [new THREE.Color(a), new THREE.Color(b)], LUZ = { sun: C("#fff3da", "#ffb6c8"), up: C("#ffffff", "#e6d0ff"), down: C("#b4bfd8", "#6a4a8e") }, SOL = "normalize(vec3(-.42,.52,-1.))";
  sky.material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: time, k: uK }, vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t,k;varying vec3 d;${RUIDO}
    void main(){vec3 e=normalize(d);float y=clamp(e.y,0.,1.),s=max(0.,dot(e,${SOL}));
      vec3 dia=mix(vec3(.80,.94,.99),vec3(.16,.55,.93),pow(smoothstep(0.,.6,y),.7)),noche=mix(vec3(.98,.50,.62),vec3(.26,.10,.46),smoothstep(0.,.42,y));vec3 c=mix(dia,noche,k);c+=vec3(1.,.95,.78)*(pow(s,8.)*.25+pow(s,80.)*.5);
      float az=atan(e.x,-e.z),ray=no(vec2(atan(e.x+.42,e.y-.62)*9.,t*.05));c+=vec3(1.,.97,.86)*smoothstep(.5,.9,ray)*.09*(1.-k)*smoothstep(-.05,.4,y);
      float q=no(vec2(az*5.+t*.02,e.y*26.))*.6+no(vec2(az*13.-t*.03,e.y*60.))*.4;c=mix(c,mix(vec3(1.),vec3(1.,.66,.78),k),smoothstep(.60,.74,q)*smoothstep(.14,.34,y)*smoothstep(.85,.45,y)*.55);gl_FragColor=vec4(c,1.);${FIN}` });
  sea.geometry.dispose(); sea.geometry = new THREE.RingGeometry(FOSO, 460, 72, 1).rotateX(-PI / 2); sea.position.set(0, MAR, 0);
  sea.material = new THREE.ShaderMaterial({ uniforms: { t: time, k: uK }, vertexShader: "varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}", fragmentShader: `uniform float t,k;varying vec3 w;${RUIDO}
    void main(){vec2 p=w.xz;float r=length(p),lejos=smoothstep(40.,190.,length(p-cameraPosition.xz)),a=no(p*.2+vec2(t*.1,-t*.06)),b=no(p*.5-vec2(t*.13,t*.1));vec3 c=mix(mix(vec3(.05,.44,.74),vec3(.22,.10,.42),k),mix(vec3(.22,.76,.88),vec3(.62,.26,.52),k),smoothstep(.28,.72,a*.6+b*.4));
      float an=atan(p.x,p.y);float f=no(vec2(an*46.,r*.22-t*1.5));c=mix(c,vec3(1.),smoothstep(14.,0.,r-${FOSO}.)*smoothstep(.35,.72,f));c=mix(c,vec3(1.),smoothstep(1.6,0.,r-${FOSO}.)*.85);c=mix(c,mix(vec3(.80,.94,.99),vec3(.98,.50,.62),k),lejos);gl_FragColor=vec4(c,1.);${FIN}` });
  // El mar se cae alrededor de la isla
  const foso = new THREE.Mesh(new THREE.CylinderGeometry(FOSO, FOSO - 3, 34, 72, 1, true).translate(0, MAR - 17, 0), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { t: time, k: uK }, vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t,k;varying vec2 u;${RUIDO}
    void main(){float y=1.-u.y,q=no(vec2(u.x*220.,y*9.-t*2.6))*.6+no(vec2(u.x*520.,y*16.-t*4.))*.4;vec3 c=mix(vec3(.45,.80,.93),vec3(1.),smoothstep(.34,.66,q));c=mix(c,vec3(.86,.95,1.),smoothstep(.05,.5,y));c=mix(c,vec3(1.,.72,.86),k*.4);gl_FragColor=vec4(c,1.);${FIN}` })); scene.add(foso);
  const tinte = [], letrero = (map, x, y, z, w, h, orden = -2, caliente = "#ffa8c0") => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), liso({ map, transparent: true, depthWrite: false })); m.position.set(x, y, z); m.lookAt(0, y, 0); m.renderOrder = orden; scene.add(m); tinte.push([m.material, C("#ffffff", caliente)]); return m; };
  letrero(CUMULOS[0], -78, 30, -205, 170, 104); letrero(CUMULOS[1], 88, 34, -215, 190, 118); for (const s of [-1, 1]) { letrero(CUMULOS[s > 0 ? 1 : 0], s * 205, 32, -70, 200, 126); letrero(CUMULOS[2], s * 215, 20, 34, 150, 90); }
  letrero(PUERTAS, 92, 22, -150, 92, 69, -1); letrero(TORRE, 0, 24.5, -108, 46, 57.5, -1);

  // ---------- La plaza ----------
  const plaza = new THREE.Group(), R0 = 6.1; scene.add(plaza);
  const LOSA = lienzo(1536, 1536, (x, w) => {
    const c = w / 2; x.fillStyle = "#d9dfeb"; x.fillRect(0, 0, w, w); const anillos = [0, 190, 372, 540, 650, w / 2]; for (let i = 1; i < 6; i++) { const n = [1, 12, 20, 28, 36][i - 1]; for (let j = 0; j < n; j++) { const a = (j / n) * 2 * PI + i * 0.2, b = ((j + 1) / n) * 2 * PI + i * 0.2; x.fillStyle = `hsl(${218 + rnd() * 10} ${22 + rnd() * 10}% ${84 + rnd() * 7}%)`; x.beginPath(); x.arc(c, c, anillos[i], a, b); x.arc(c, c, anillos[i - 1], b, a, true); x.closePath(); x.fill(); x.strokeStyle = "#9dabc6"; x.lineWidth = 6; x.stroke(); } }
    x.strokeStyle = "#3f6fc0"; x.lineWidth = 26; x.beginPath(); x.arc(c, c, 706, 0, 7); x.stroke(); x.strokeStyle = "#f0c04a"; x.lineWidth = 9; x.beginPath(); x.arc(c, c, 684, 0, 7); x.stroke(); x.beginPath(); x.arc(c, c, 728, 0, 7); x.stroke(); escudo(x, c, c + 330, 150, "#7f9bd0");
  });
  pon(plaza, cil(R0, R0 - 0.35, 0.7, 0, -0.35, 0, 64), "#aab7d0", 0.05, false); pon(plaza, new THREE.TorusGeometry(R0, 0.1, 10, 90).rotateX(PI / 2), "#eef3fb", 0.03, false); const losa = new THREE.Mesh(new THREE.CircleGeometry(R0 - 0.04, 72).rotateX(-PI / 2).translate(0, 0.012, 0), toon("#ffffff", { map: LOSA })); losa.receiveShadow = true; plaza.add(losa);
  pon(plaza, new THREE.CylinderGeometry(R0 - 0.5, 3, 9, 40).translate(0, -5.2, 0), "#8d9cbb", 0.05, false);
  { const posts = [], n = 34; for (let i = 0; i < n; i++) { const a = PI * 0.5 + 0.42 + (i / (n - 1)) * (PI - 0.84), x = Math.cos(a) * 0 + Math.sin(a) * 5.75, z = Math.cos(a) * 5.75; posts.push(cil(0.075, 0.12, 0.5, x, 0.27, z, 10)); } pon(plaza, junta(posts), "#eef3fb", 0.024, false); pon(plaza, new THREE.TorusGeometry(5.75, 0.09, 8, 60, PI - 0.84).rotateX(PI / 2).rotateY(PI - 0.42).translate(0, 0.56, 0), "#ffffff", 0.024, false); pon(plaza, junta([-1, 1].map((l) => new THREE.SphereGeometry(0.17, 16, 12).translate(l * Math.cos(0.42) * 5.75, 0.58, -Math.sin(0.42) * 5.75))), "#f0c04a", 0.024, false); }

  // ---------- El público, en su grada ----------
  const uAnimo = { value: 0.25 }, GENTE = [
    junta([new THREE.CapsuleGeometry(0.24, 0.3, 6, 14).translate(0, 0.38, 0), bolita(0, 0.92, 0, 0.27, 0.26, 0.25, 16), cil(0.3, 0.24, 0.13, 0, 1.17, -0.02, 16), cil(0.255, 0.265, 0.08, 0, 1.07, 0, 16), caja(0.4, 0.03, 0.16, 0, 1.06, 0.23), bolita(-0.09, 0.95, 0.235, 0.03, 0.05, 0.03, 8), bolita(0.09, 0.95, 0.235, 0.03, 0.05, 0.03, 8), cil(0.25, 0.25, 0.09, 0, 0.6, 0, 14)], ["#f2f6fd", "#f7dcc6", "#ffffff", "#3f6fc0", "#3f6fc0", INK, INK, "#3f6fc0"]),
    junta([caja(0.62, 0.62, 0.42, 0, 0.36, 0), bolita(0, 0.9, 0, 0.26, 0.26, 0.25, 16), bolita(0, 1.05, -0.03, 0.28, 0.2, 0.27, 14), caja(0.42, 0.09, 0.08, 0, 0.94, 0.22), caja(0.3, 0.4, 0.02, 0, 0.42, 0.215)], ["#7f93c9", "#eebd98", "#6c5a86", "#33304a", "#f0dca0"]),
  ];
  GENTE.forEach((geo, q) => {
    const lista = []; for (let f = 0; f < 3; f++) for (let i = 0; i < 17; i++) if ((i * 5 + f * 3) % 7 < 4 === (q === 0)) { const a = PI + (i - 8 + (f % 2) * 0.5) * 0.112, r = 8 + f * 1.05; lista.push([Math.sin(a) * r, 0.02 + f * 0.62, Math.cos(a) * r, a + PI, 0.9 + rnd() * 0.22, rnd()]); }
    const fase = new THREE.InstancedBufferAttribute(new Float32Array(lista.map((l) => l[5])), 1), g = geo; g.setAttribute("fase", fase); const brinca = (w) => (s) => { Object.assign(s.uniforms, { t: time, uAnimo }); s.vertexShader = `attribute float fase;uniform float t,uAnimo;\n${s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n${w ? ` transformed += normal * ${w};` : ""} { float z=abs(sin(t*(4.6+fase*3.)+fase*20.)); transformed.y += z*uAnimo*.55; transformed.x += sin(t*2.+fase*30.)*uAnimo*.1; }`)}`; };
    const m = toon("#ffffff", { vertexColors: true }), o = ink.clone(); m.onBeforeCompile = brinca(0); o.onBeforeCompile = brinca(0.026); m.customProgramCacheKey = () => "gente"; o.customProgramCacheKey = () => "gente-l"; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V();
    for (const mat of [m, o]) { const im = new THREE.InstancedMesh(g, mat, lista.length); lista.forEach(([x, y, z, a, k], i) => im.setMatrixAt(i, M.compose(V(x, y, z), Q.setFromAxisAngle(V(0, 1), a), S.setScalar(k)))); im.frustumCulled = false; scene.add(im); }
  });
  const huella = [], frente = []; for (let f = 0; f < 3; f++) { const r = 7.45 + f * 1.05, y = f * 0.62; huella.push(new THREE.RingGeometry(r, r + 1.08, 50, 1, PI / 2 - 1.06, 2.12).rotateX(-PI / 2).translate(0, y, 0)); frente.push(new THREE.CylinderGeometry(r, r, 0.62, 50, 1, true, PI - 1.06, 2.12).translate(0, y - 0.31, 0)); }
  pon(scene, junta(huella), toon("#c6d1e6", { side: THREE.DoubleSide }), 0, false); pon(scene, junta(frente), toon("#93a6c9", { side: THREE.DoubleSide }), 0, false); pon(scene, junta(frente.map((g, f) => new THREE.TorusGeometry(7.45 + f * 1.05, 0.045, 6, 60, 2.12).rotateX(-PI / 2).rotateY(PI / 2 - 1.06).translate(0, f * 0.62, 0))), "#f0c04a", 0.016, false);
  // Banderas del Gobierno Mundial
  const TELA = lienzo(384, 512, (x, w, h) => { x.fillStyle = "#2f66b8"; x.fillRect(0, 0, w, h); x.fillStyle = "#24539c"; x.fillRect(0, 0, w, 26); x.fillRect(0, h - 40, w, 40); x.fillStyle = "#f0c04a"; x.fillRect(0, 26, w, 7); x.fillRect(0, h - 47, w, 7); escudo(x, w / 2, h / 2 - 8, 130, "#ffffff"); });
  const telas = []; for (const [x, z, k] of [[-5.3, -5.2, 1], [5.3, -5.2, 1], [-8.6, -3, 1.1], [8.6, -3, 1.1]]) { pon(scene, junta([cil(0.07, 0.09, 6.4 * k, x, 3 * k - 0.2, z, 10), bolita(x, 6.25 * k - 0.2, z, 0.17)]), "#f0c04a", 0.03, false); pon(scene, cil(0.045, 0.045, 1.9 * k, 0, 0, 0, 8).rotateZ(PI / 2).translate(x, 5.75 * k, z + 0.24), "#f0c04a", 0.024, false); const g = new THREE.PlaneGeometry(1.7 * k, 2.5 * k, 10, 12).translate(0, -1.25 * k, 0), m = new THREE.Mesh(g, toon("#ffffff", { map: TELA, side: THREE.DoubleSide })), o = new THREE.Mesh(g, liso({ color: INK, side: THREE.DoubleSide })); o.scale.set(1.05, 1.03, 1); o.position.set(0, 0.03, -0.05); m.add(o); m.position.set(x, 5.72 * k, z + 0.34); scene.add(m); telas.push({ g, k, x }); }

  // ---------- El pilar de Robin, con sus flores ----------
  const pilar = new THREE.Group(); pilar.position.set(0, 0, PILAR); scene.add(pilar);
  { const estria = new THREE.CylinderGeometry(0.62, 0.7, TRONO - 0.66, 48, 1).translate(0, TRONO / 2 - 0.05, 0), p = estria.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), r = Math.hypot(p.getX(i), p.getZ(i)); if (r > 0.1) { const f = 1 + Math.cos(a * 12) * 0.045; p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); } } estria.computeVertexNormals(); pon(pilar, estria, "#eef2fa", 0.034);
    pon(pilar, junta([cil(1.0, 1.1, 0.2, 0, 0.1, 0, 40), cil(0.84, 0.95, 0.16, 0, 0.27, 0, 40)]), "#d3dcec", 0.034); pon(pilar, junta([cil(0.86, 0.68, 0.24, 0, TRONO - 0.38, 0, 40), cil(1.04, 1.04, 0.16, 0, TRONO - 0.2, 0, 40)]), "#f6f8fd", 0.034); pon(pilar, new THREE.SphereGeometry(1, 34, 16).scale(0.96, 0.16, 0.9).translate(0, TRONO - 0.1, 0), "#9a5fd6", 0.03); pon(pilar, new THREE.TorusGeometry(0.93, 0.05, 8, 50).rotateX(PI / 2).translate(0, TRONO - 0.11, 0), "#f0c04a", 0.014);
    const tallo = [], hojas = [], flores = [[], []], centros = []; for (const [a0, vuelta] of [[0.3, 1], [3.4, 1]]) tallo.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(many(16, (i) => { const u = i / 15, a = a0 + u * vuelta * 4.4; return V(Math.sin(a) * 0.72, 0.3 + u * (TRONO - 0.85), Math.cos(a) * 0.72); })), 70, 0.035, 7));
    const flor = (a, y, r, k, c) => { const n = V(Math.sin(a), 0.12, Math.cos(a)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n), M = new THREE.Matrix4().compose(V(Math.sin(a) * r, y, Math.cos(a) * r), q, V(k, k, k)); for (let i = 0; i < 5; i++) flores[c].push(bolita(0, 0.15, 0, 0.1, 0.14, 0.045, 10).rotateZ((i / 5) * 2 * PI).applyMatrix4(M)); centros.push(bolita(0, 0, 0.04, 0.075, 0.075, 0.05, 10).applyMatrix4(M)); };
    [[0.2, 0.62, 1], [-0.35, 1.12, 0], [0.5, 1.62, 0], [-0.1, 2.04, 1], [1.2, 0.95, 0], [-1.2, 1.75, 1], [-0.95, 0.55, 0], [1.05, 2.1, 0]].forEach(([a, y, c]) => flor(a, y, 0.76, 1.15, c)); for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * PI; flor(a, 0.32, 1.02, 0.85 + (i % 3) * 0.12, i % 2); } for (let i = 0; i < 14; i++) { const u = i / 13, a = 0.3 + (i % 2) * 3.1 + u * 4.4 + 0.2; hojas.push(bolita(0, 0.12, 0, 0.07, 0.14, 0.03, 10).rotateZ((i % 2 ? 1 : -1) * 0.9).translate(0, 0, 0.75).rotateY(a).translate(0, 0.3 + u * (TRONO - 0.9), 0)); }
    pon(pilar, junta(tallo), "#4fae62", 0.014, false); pon(pilar, junta(hojas), "#6fcf7c", 0.014, false); pon(pilar, junta(flores[0]), "#ff9ccb", 0.018, false); pon(pilar, junta(flores[1]), "#b684f0", 0.018, false); pon(pilar, junta(centros), "#ffd23a", 0.008, false); }

  // ---------- Los dos botones ----------
  const botones = [0, 1].map((i) => {
    const s = i ? 1 : -1, g = new THREE.Group(), tapa = new THREE.Group(); g.position.set(s * LADO, 0, 0); scene.add(g); g.add(tapa); pon(g, junta([cil(1.06, 1.16, 0.2, 0, 0.1, 0, 44)]), "#7f8fb4", 0.036); const aro = pon(g, new THREE.TorusGeometry(1.0, 0.075, 10, 56).rotateX(PI / 2).translate(0, 0.2, 0), "#ffffff", 0.02); pon(tapa, cil(0.88, 0.9, 0.26, 0, 0.17, 0, 44), "#ff7fb8", 0.03);
    const flor = new THREE.Mesh(new THREE.CircleGeometry(0.85, 44).rotateX(-PI / 2).translate(0, PISO + 0.004, 0), toon("#ffffff", { map: lienzo(512, 512, (x) => { x.fillStyle = "#ff8dc2"; x.fillRect(0, 0, 512, 512); x.translate(256, 256); for (let a = 0; a < 5; a++) { x.save(); x.rotate((a * 2 * PI) / 5); x.fillStyle = "#ffd3e8"; x.beginPath(); x.ellipse(0, -118, 74, 104, 0, 0, 7); x.fill(); x.restore(); } x.fillStyle = "#ffd23a"; x.beginPath(); x.arc(0, 0, 56, 0, 7); x.fill(); x.strokeStyle = "#ffffff"; x.lineWidth = 13; x.beginPath(); x.arc(0, 0, 240, 0, 7); x.stroke(); }) })); flor.receiveShadow = true; tapa.add(flor);
    return { tapa, aro, k: 0, v: 0, meta: 0 };
  });

  // ---------- La manota ----------
  const manos = [-1, 1].map((l) => { const m = crearMano({ grad, color: "#8d4fd0", lado: l }); m.pon(1); m.root.visible = false; scene.add(m.root); return m; }), brazo = crearBrazo({ grad, scene }); brazo.root.visible = false;
  const uA = { value: 0 }, uS = { value: 1 }, uL = { value: 0 }, barrido = new THREE.Mesh(new THREE.CylinderGeometry(RADIO + 0.12, RADIO + 0.12, 0.96, 90, 1, true).translate(0, 0.62, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA, uS, uL }, vertexShader: "varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float uA,uS,uL;varying vec3 p;void main(){float a=atan(p.x,p.z),d=mod((a-uA)*uS+12.56637,6.28319);float k=1.-d/max(.001,uL);if(k<=0.)discard;float y=(p.y-.62)/.48,raya=.55+.45*sin(p.y*46.);gl_FragColor=vec4(mix(vec3(1.,.55,.80),vec3(1.),k*k*.8),k*k*.72*raya*smoothstep(1.,.7,abs(y)));${FIN}` })); barrido.position.z = PILAR; barrido.renderOrder = 2; barrido.visible = false; scene.add(barrido);
  const Q0 = V(), Q1 = V(), eN = V(), m4 = new THREE.Matrix4(), palma = V(); let ultA = null;
  /** Pone la manota en el ángulo `a` (0 = al frente, + = a la derecha), barriendo hacia el lado `s` (1 = de derecha a izquierda). `k` = tamaño · `abre` = cuánto se estira. */
  function ponMano(a, s, k, { alto = 0.62, abre = 1, tam = 1.12, gira = 0 } = {}) {
    const on = k > 0.02; manos.forEach((m, i) => (m.root.visible = on && (i ? 1 : -1) === -s)); brazo.root.visible = on; if (!on) return; const m = manos[s > 0 ? 0 : 1], T = tam * k, r = (RADIO - 0.52 * tam) * abre; Q0.set(Math.sin(a), 0, Math.cos(a)); palma.set(-Math.cos(a) * s, 0, Math.sin(a) * s);
    m.root.position.set(Q0.x * r, alto, PILAR + Q0.z * r); eN.crossVectors(Q0, palma); m.root.quaternion.setFromRotationMatrix(m4.makeBasis(eN, Q0, palma)); if (gira) m.root.rotateY(gira); m.root.scale.setScalar(T); m.root.updateMatrixWorld(true);
    Q1.set(0, -0.56, 0).applyMatrix4(m.root.matrixWorld); brazo.mueve(eN.set(Q0.x * 0.5, alto + 0.04, PILAR + Q0.z * 0.5), Q1, Q0, { r0: 0.2 * k, r1: 0.31 * T, cae: 0 });
  }
  /** Por dónde va la mano `m` (de las reglas) a la hora `t`. Regresa el ángulo. */
  const angulo = (m, t) => { const s = m.a ? 1 : -1, de = m.de < 0 ? 2.0 : 2.75; if (t < m.uno) return s * (de + (ANG - de) * clamp((t - m.t) / (m.uno - m.t)) ** 1.12); if (m.r1 === "pega" && m.de >= 0) return s * ANG * (1 - 0.42 * sale((t - m.uno) / 150)); const u = (t - m.uno) / (m.dos - m.uno); if (u <= 1) return s * ANG * (1 - 2 * u); if (m.r2 === "pega") return -s * ANG * (1 + 0.42 * sale((t - m.dos) / 150)); return -s * (ANG + 2 * sale((t - m.dos) / 420)); };
  /** Dibuja la manota de las reglas en `t`. `frena` = la hora del último golpe: ahí se queda pegada en el cachete. */
  function manota(m, t, dt, { frena = null, avisa = null } = {}) {
    for (const x of manos) if (x.root.visible) x.mueve(Math.max(dt, 0.001)); if (avisa) { const { k, a, alta } = avisa, s = a ? 1 : -1; ponMano(s * (2 + Math.sin(t / 26) * 0.02), s, sale(k * 2.2), { abre: 0.86, tam: alta ? 1.5 : 1.12, alto: 0.72 + Math.sin(t / 60) * 0.03, gira: Math.sin(t / 90) * 0.25 * s }); barrido.visible = false; ultA = null; return; }
    if (!m || t < m.t) { ponMano(0, 1, 0); barrido.visible = false; ultA = null; return; }
    const pegada = frena !== null && t > frena, fin = pegada ? frena : m.r1 === "pega" && m.de >= 0 ? m.uno : m.dos, crece = m.de < 0 ? 1 : sale((t - m.t) / 85), seva = pegada ? 0 : clamp((t - fin - (m.r2 === "pasa" ? 200 : 240)) / 170), s = m.a ? 1 : -1, a = angulo(m, pegada ? frena : t); ponMano(a, s, crece * (1 - seva), { tam: m.alta ? 1.7 : 1.12, alto: m.alta ? 1 : 0.62 });
    uA.value = a; uS.value = s; uL.value = t < fin ? Math.min(1.5, (t - m.t) / 130) : Math.max(0, 1.5 - (t - fin) / 130); barrido.visible = uL.value > 0.02; if (ultA !== null && t < fin + 60 && !calm) for (let i = 0; i < 2; i++) { const r = RADIO + azar(0.6); dibujo(Math.random() < 0.6 ? "petalo" : "petalo2", V(Math.sin(a) * r, 0.3 + Math.random() * 0.9, PILAR + Math.cos(a) * r), { de: 0.24, a: 0.2, vida: 0.7, gira: azar(8), v: V(azar(1), 0.6 + Math.random(), azar(1)), cae: 1.6 }); } ultA = a;
  }

  // ---------- Dibujos que saltan ----------
  const sprites = [], libre = () => { let s = sprites.find((q) => !q.visible); if (!s) { if (sprites.length > 190) return null; s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); sprites.push(s); scene.add(s); } return s; };
  function dibujo(name, at, { de = 0.5, a = 1.5, vida = 0.3, giro = Math.random() * 6, gira = 0, color = "#ffffff", v = null, cae = 0, alpha = 1, alto = 1, detras = true, espera = 0, suma = false } = {}) {
    const s = libre(); if (!s) return; const map = DIBUJOS[name] ?? name, mode = suma ? THREE.AdditiveBlending : THREE.NormalBlending; if (!s.material.map) s.material.needsUpdate = true; s.material.map = map; s.material.blending = mode; s.material.color.set(color); s.material.rotation = giro; s.material.depthTest = detras; s.renderOrder = detras ? 3 : 6; s.position.copy(at); s.scale.setScalar(0.001); s.visible = true; s.userData = { de, a, vida, todo: vida, gira, v: v?.clone(), cae, alpha, alto, espera };
  }
  const humo = (at, n, { size = 0.8, color = "humo", up = 0.7, spread = 0.7, vida = 0.8, cerca = 0.2, hacia = null } = {}) => { if (calm) n = Math.ceil(n / 2); for (let i = 0; i < n; i++) { const v = V(azar(spread), up * (0.4 + Math.random()), azar(spread) * 0.6); if (hacia) v.add(hacia); dibujo(color, at.clone().add(V(azar(cerca), azar(cerca * 0.6), azar(cerca))), { de: size * 0.45, a: size * (0.9 + Math.random() * 0.7), vida: vida * (0.6 + Math.random() * 0.7), gira: azar(1.2), v, alpha: 0.96 }); } };
  /** Los pétalos de la Hana Hana. */
  const petalos = (at, n, { fuerza = 2.6, sube = 2, size = 0.3, vida = 1 } = {}) => { if (calm) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, f = fuerza * (0.4 + Math.random() * 0.8); dibujo(i % 3 ? "petalo" : "petalo2", at.clone().add(V(azar(0.3), azar(0.2), azar(0.3))), { de: size * (0.8 + Math.random() * 0.5), a: size * 0.7, vida: vida * (0.6 + Math.random() * 0.7), gira: azar(7), v: V(Math.cos(a) * f, sube * (0.4 + Math.random()), Math.sin(a) * f), cae: 3.2 }); } };

  let animo = 0.25; function mueve(dt, ms) {
    const s = ms / 1000, k = uK.value; sun.color.lerpColors(...LUZ.sun, k); hemi.color.lerpColors(...LUZ.up, k); hemi.groundColor.lerpColors(...LUZ.down, k); sun.intensity = 2.2; hemi.intensity = 2.15 - k * 0.3; for (const [m, [a, b]] of tinte) m.color.lerpColors(a, b, k); uAnimo.value += (animo - uAnimo.value) * Math.min(1, dt * 5); animo += (0.22 - animo) * Math.min(1, dt * 0.7);
    for (const { g, k: q, x } of telas) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = -p.getY(i) / (2.5 * q); p.setZ(i, Math.sin(p.getX(i) * 2.4 + y * 3.4 - s * 3.1 + x) * 0.13 * y); } p.needsUpdate = true; }
    for (const b of botones) { const h = Math.min(dt, 0.03); b.v += ((b.meta - b.k) * 900 - b.v * 34) * h; b.k += b.v * h; b.tapa.position.y = -b.k * 0.17; }
    for (const q of sprites) if (q.visible) { const u = q.userData; if ((u.espera -= dt) > 0) continue; if ((u.vida -= dt) <= 0) { q.visible = false; continue; } const e0 = 1 - u.vida / u.todo, e = 1 - (1 - e0) ** 3, z = u.de + (u.a - u.de) * e; q.scale.set(z, z * u.alto, 1); q.material.rotation += u.gira * dt; q.material.opacity = u.alpha * (e0 < 0.55 ? 1 : 1 - (e0 - 0.55) / 0.45); if (u.v) { u.v.y -= u.cae * dt; q.position.addScaledVector(u.v, dt); } }
  }
  return { dibujos: DIBUJOS, dibujo, humo, petalos, mueve, manota, ponMano, angulo, botones, manos, pinta(i, color) { botones[i].aro.material.color.set(color); },
    /** Dónde va la palma: para el «¡PLAF!». */
    palma: () => { const m = manos.find((q) => q.root.visible); return m ? V(0, 0.55, 0.2).applyMatrix4(m.root.matrixWorld) : null; },
    /** El público se emociona (0–1). */
    grita(k) { animo = Math.max(animo, k); }, calor(k) { uK.value = k; }, limpia() { for (const s of sprites) s.visible = false; ponMano(0, 1, 0); barrido.visible = false; } };
}
// El mismo Enies Lobby de «La cuerda de Enies Lobby» (../jala/mundo.js)
export { bolita, caja, cil, CUMULOS, DIBUJOS, escudo, FIN, junta, lienzo, many, PUERTAS, RUIDO, TORRE };
