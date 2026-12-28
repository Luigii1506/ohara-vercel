// «Lluvia de tesoros»: todo lo que se ve menos Ohara chan, hecho con código: la gruta con su luz, el barco hundido, los montones de oro,
// los bloques de piedra, los cofres, los tesoros, las bombas y lo que salta al atrapar. El fondo es frío (turquesa) a propósito: lo dorado
// (tesoro) y lo rojo (bomba) se leen de un vistazo.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { calm } from "../motor/escena.js";

const INK = "#14110f", ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), azar = (a) => (Math.random() - 0.5) * 2 * a;
function lienzo(w, h, draw, srgb = true) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
/** Varias piezas de un solo color juntas en una malla (menos llamadas de dibujo). */
function junta(list) {
  const pos = [], nor = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); return g;
}
const box = (w, h, d, x = 0, y = 0, z = 0, r = 0.05) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)).translate(x, y, z);
const cyl = (a, b, h, x = 0, y = 0, z = 0, n = 16) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z);

// ---------- Brillos pintados en una bola (matcap) ----------
const mancha = (x, a, b, r, stops) => { const g = x.createRadialGradient(a, b, 0, a, b, r); stops.forEach(([k, c]) => g.addColorStop(k, c)); x.fillStyle = g; x.fillRect(0, 0, 256, 256); };
const bola = (base, ...m) => lienzo(256, 256, (x) => { x.fillStyle = base; x.fillRect(0, 0, 256, 256); for (const [a, b, r, s] of m) mancha(x, a, b, r, s); });
const ORO = bola("#c9780c", [128, 250, 130, [[0, "#ff9a3c"], [0.5, "#d9780e"], [1, "#d9780e00"]]], [104, 86, 150, [[0, "#ffe98a"], [0.38, "#ffc62e"], [0.75, "#eda016aa"], [1, "#eda01600"]]], [88, 66, 46, [[0, "#ffffff"], [0.45, "#fffbe0"], [1, "#fff3b000"]]], [186, 176, 40, [[0, "#ffd873"], [1, "#ffd87300"]]]);
const ORO2 = bola("#8a5210", [112, 70, 170, [[0, "#e9a92c"], [0.5, "#bd7c18"], [1, "#bd7c1800"]]]); // el de atrás, más apagado
const HIERRO = bola("#12141b", [96, 84, 130, [[0, "#6d7588"], [0.4, "#363c4b"], [1, "#363c4b00"]]], [150, 226, 90, [[0, "#ff5a3cbb"], [1, "#ff5a3c00"]]], [84, 66, 34, [[0, "#ffffff"], [0.4, "#dfe6f4"], [1, "#dfe6f400"]]]);
const gema = (a, b, c) => lienzo(256, 256, (x) => { const g = x.createLinearGradient(40, 10, 216, 250); [[0, "#ffffff"], [0.16, a], [0.36, b], [0.5, a], [0.62, c], [0.8, b], [1, a]].forEach(([k, q]) => g.addColorStop(k, q)); x.fillStyle = g; x.fillRect(0, 0, 256, 256); });
const GEMAS = [gema("#ff9dbd", "#f0285f", "#8c0a3a"), gema("#a4ffcf", "#17c274", "#066645"), gema("#d7b6ff", "#8a43ee", "#431390")];

// ---------- Dibujos planos que miran a la cámara ----------
const nube = (x, color, k, off = 0) => { x.fillStyle = color; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + off, d = 62 * k; x.beginPath(); x.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, (34 + (i % 3) * 7) * k, 0, 7); x.fill(); } x.beginPath(); x.arc(128, 128, 72 * k, 0, 7); x.fill(); };
const DIBUJOS = {
  boom: lienzo(256, 256, (x) => { nube(x, INK, 1.12); nube(x, "#e8502c", 1.03); nube(x, "#ff9a2e", 0.82, 0.3); nube(x, "#ffe066", 0.56, 0.1); nube(x, "#fffbe6", 0.3); }),
  aro: lienzo(256, 256, (x) => { const g = x.createRadialGradient(128, 128, 78, 128, 128, 126); g.addColorStop(0, "#fff0"); g.addColorStop(0.72, "#ffff"); g.addColorStop(0.86, "#ffff"); g.addColorStop(1, "#fff0"); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }),
  luz: lienzo(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "#ffff"); g.addColorStop(0.3, "#fff9"); g.addColorStop(1, "#fff0"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }),
  hollin: lienzo(256, 256, (x) => { nube(x, "#2b2730", 1.05); x.save(); x.translate(-10, -14); nube(x, "#5a5462", 0.8, 0.35); x.restore(); }),
  gota: lienzo(256, 128, (x) => { x.strokeStyle = "#e6fffb"; for (const [r, w, a] of [[116, 7, 1], [78, 5, 0.7]]) { x.globalAlpha = a; x.lineWidth = w; x.beginPath(); x.ellipse(128, 64, r, r * 0.42, 0, 0, 7); x.stroke(); } }),
};
const COLA = lienzo(64, 256, (x) => { for (let i = 0; i < 64; i++) { const k = 1 - Math.abs(i - 31.5) / 32, g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, `rgba(255,255,255,${(k * k).toFixed(3)})`); x.fillStyle = g; x.fillRect(i, 0, 1, 256); } });

export const COL = 0.62, ANCHO = 2.3; // qué tan a los lados caen las cosas · de una Ohara chan a la otra

export function crearMundo(stage) {
  const { scene, renderer, grad, time } = stage, toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra });
  const lines = new Map(); // contorno parejo: empuja las caras hacia afuera
  function contorno(w) { if (!lines.has(w)) { const m = ink.clone(); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normal * ${w.toFixed(3)};`); }; m.customProgramCacheKey = () => `l${w}`; lines.set(w, m); } return lines.get(w); }
  const pon = (to, geo, mat, line = 0, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; to.add(m); if (line) m.add(new THREE.Mesh(geo, contorno(line))); return m; };

  // ---------- Luz: un sol que entra por el techo, relleno turquesa y un filo frío por atrás ----------
  const old = []; let sun; scene.traverse((o) => { if (o.isDirectionalLight) sun = o; if (o.isHemisphereLight) { o.color.set("#eafcff"); o.groundColor.set("#6f8fc0"); o.intensity = 2.05; } if (o.isMesh) old.push(o); }); old.forEach((o) => scene.remove(o)); // sin cielo ni mar
  scene.background = new THREE.Color("#04202f");
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; sun.castShadow = true; sun.color.set("#fff0c9"); sun.intensity = 2.2; sun.position.set(-3, 13, 7); sun.shadow.mapSize.set(2048, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 5, bottom: -5, near: 1, far: 30 });
  scene.add(sun.target);
  const rim = new THREE.DirectionalLight("#4fe6ff", 1.5); rim.position.set(3, 4, -8); scene.add(rim);

  // ---------- El fondo, por capas (todo sigue a la cámara un poco distinto: se siente la profundidad) ----------
  const capas = [], capa = (z, k) => { const g = new THREE.Group(); g.position.z = z; scene.add(g); capas.push([g, k]); return g; };
  const fondo = capa(-60, 1);
  fondo.add(new THREE.Mesh(new THREE.PlaneGeometry(120, 70), new THREE.ShaderMaterial({ depthWrite: false, uniforms: { t: time }, vertexShader: "varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t;varying vec2 p;
    float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5);}float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    void main(){vec2 q=(p-vec2(1.,1.5))/vec2(13.5,9.5);float d=length(q),m=n(p*.16+vec2(t*.05,0.))*.6+n(p*.36-vec2(t*.04,t*.02))*.4;
      vec3 c=mix(vec3(.60,.95,.88),vec3(.20,.74,.77),smoothstep(.0,.62,d+m*.18));c=mix(c,vec3(.05,.42,.53),smoothstep(.45,1.25,d+m*.25));c=mix(c,vec3(.012,.13,.22),smoothstep(1.05,2.3,d+m*.2));
      float a=atan(p.x-1.,-(p.y-15.)),r=smoothstep(.45,.9,n(vec2(a*13.,t*.10))*.65+n(vec2(a*31.,t*.16+4.))*.35)*smoothstep(-13.,8.,p.y)*exp(-abs(a)*1.7);c+=vec3(1.,.93,.66)*r*.34;
      gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` })));
  /** Una silueta: de color parejo que se aclara hacia abajo (la neblina de la gruta). */
  const neblina = (a, b, y0, y1) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) }, y: { value: new THREE.Vector2(y0, y1) } }, vertexShader: "varying float v;void main(){v=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "uniform vec3 a,b;uniform vec2 y;varying float v;void main(){gl_FragColor=vec4(mix(a,b,smoothstep(y.x,y.y,v)),1.);\n#include <colorspace_fragment>\n}" });
  const silueta = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => s[i ? "lineTo" : "moveTo"](x, y)); return new THREE.ShapeGeometry(s); };
  /** Techo con estalactitas: baja en los lados y se abre en medio, por donde entra la luz. */
  function techo(w, y, alto, abre, n) { const pts = [[-w, 40]], M = 9, teeth = many(n, () => (0.35 + rnd() * 0.9) * alto); for (let i = 0; i < n; i++) for (let k = 0; k < M; k++) { const x = -w + (2 * w * (i + k / M)) / n, u = Math.abs(((k / M) * 2) - 1), side = Math.min(1.25, Math.abs(x) / abre) ** 2; pts.push([x, y - side * alto * 1.5 - teeth[i] * (0.3 + side * 0.7) * (1 - u) ** 2.4]); } pts.push([w, 40]); return silueta(pts); }
  /** Piso con peñas que suben a los lados. */
  function suelo(w, y, alto, abre, n) { const pts = [[-w, -40]], M = 5, up = many(n + 1, () => rnd() * alto * 0.4); for (let i = 0; i < n; i++) for (let k = 0; k < M; k++) { const x = -w + (2 * w * (i + k / M)) / n, u = k / M, side = Math.min(1.4, Math.abs(x) / abre) ** 2.4; pts.push([x, y + side * alto + (up[i] * (1 - u * u * (3 - 2 * u)) + up[i + 1] * u * u * (3 - 2 * u)) * (0.3 + side)]); } pts.push([w, -40]); return silueta(pts); }
  const lejos = capa(-44, 0.96), medio = capa(-30, 0.9), cerca = capa(-15, 0.72);
  { const m = neblina("#6fd6cf", "#2b97a4", -3, 6); lejos.add(new THREE.Mesh(techo(30, 6.6, 2.6, 15, 26), m), new THREE.Mesh(suelo(30, -2.6, 4.4, 15, 22), m)); }
  { const m = neblina("#34a3a9", "#11586b", -3, 5.5); medio.add(new THREE.Mesh(techo(24, 6, 2.2, 11.5, 21), m), new THREE.Mesh(suelo(24, -2.6, 3.6, 12, 18), m)); }
  { const m = neblina("#12606f", "#07304a", -2, 5); cerca.add(new THREE.Mesh(techo(18, 5.4, 1.7, 8.4, 19), m), new THREE.Mesh(suelo(18, -2.4, 2.6, 8.6, 16), m)); }
  // El barco pirata hundido, recargado en las peñas: silueta con ventanas prendidas
  const barco = new THREE.Group(); barco.position.set(2.2, -1.75, 2); barco.rotation.z = -0.13; barco.scale.setScalar(0.52); medio.add(barco);
  { const m = neblina("#1f8390", "#0c4b60", -1, 11), put = (pts, z = 0, mat = m) => { const q = new THREE.Mesh(silueta(pts), mat); q.position.z = z; barco.add(q); };
    put([[-7.4, 4.6], [-7, 1.4], [-5, -1.4], [4.6, -1.6], [7.4, 1.2], [9.4, 3.6], [6.6, 2.9], [3, 2.3], [-3.6, 2.3], [-3.8, 4.1]]); put([[9, 3.3], [13, 5.7], [12.9, 5.9], [8.6, 3.8]]);
    for (const [x, h, r] of [[-3.1, 10.4, 0.16], [1.2, 12.6, 0.18], [5.2, 9.2, 0.14]]) put([[x - r, 2], [x + r, 2], [x + r * 0.6, h], [x - r * 0.6, h]], -0.02);
    const vela = (x, y, w, h, k) => put([[x - w, y], [x + w, y], [x + w * 0.96, y - h * 0.5], [x + w * 1.05, y - h * (0.9 - k * 0.3)], [x + w * 0.5, y - h * 0.72], [x + w * 0.22, y - h], [x - w * 0.12, y - h * 0.62], [x - w * 0.5, y - h * 0.96], [x - w * 0.74, y - h * 0.6], [x - w * 1.04, y - h * 0.8]], -0.04, velas);
    const velas = neblina("#58bdbd", "#2a93a0", 2, 12); vela(-3.1, 9.4, 1.8, 3.6, 0); vela(1.2, 11.4, 2.3, 3.4, 1); vela(1.2, 7.4, 2.7, 3.6, 0); vela(5.2, 8.2, 1.7, 3.6, 1);
    put([[1.2, 12.5], [2.9, 12.2], [2.5, 11.8], [3, 11.3], [1.2, 11.6]], 0.02);
    const luz = new THREE.MeshBasicMaterial({ color: "#ffd98a" }); for (const [x, y, w, h] of [[-6.3, 3, 0.42, 0.5], [-5.4, 2.9, 0.42, 0.5], [-4.5, 2.8, 0.42, 0.5], [-2.2, 0.5, 0.36, 0.36], [0.2, 0.4, 0.36, 0.36], [2.6, 0.5, 0.36, 0.36]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), luz); q.position.set(x, y, 0.05); barco.add(q); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: DIBUJOS.luz, color: "#ffb545", transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); s.position.set(x, y, 0.1); s.scale.setScalar(2); barco.add(s); } }

  // ---------- El agua ----------
  const agua = new THREE.Mesh(new THREE.PlaneGeometry(160, 60).rotateX(-Math.PI / 2).translate(0, -1.9, -22), new THREE.ShaderMaterial({ uniforms: { t: time }, vertexShader: "varying vec2 p;varying float q;void main(){p=position.xz;vec4 m=modelViewMatrix*vec4(position,1.);q=-position.z;gl_Position=projectionMatrix*m;}", fragmentShader: `uniform float t;varying vec2 p;varying float q;
    void main(){float w=sin(p.x*1.3+sin(p.y*.9+t*.7)*1.3+t*.5)+sin(p.y*2.1-p.x*.6+t*.8),l=smoothstep(1.55,1.9,w);vec3 c=mix(vec3(.02,.27,.36),vec3(.10,.62,.66),smoothstep(-4.,26.,q));c+=vec3(.55,.95,.86)*l*.32;gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` })); scene.add(agua);

  // ---------- Montones de oro detrás de los bloques ----------
  const monton = new THREE.Group(); scene.add(monton); capas.push([monton, 0.35]);
  { const oro = new THREE.MeshMatcapMaterial({ matcap: ORO2 }), hills = [[-7.4, -4.6, 3.3, 1.5], [-3.2, -5.4, 3, 0.55], [2.2, -5.6, 3.4, 0.35], [7.2, -4.8, 3.4, 1.65], [12, -5, 3.6, 1.6], [-12, -5, 3.6, 1.5]], top = (x, z) => { let y = -1.9; for (const [a, b, w, h] of hills) { const d = Math.hypot((x - a) / w, (z - b) / 1.9); if (d < 1) y = Math.max(y, -1.9 + (h + 1.35) * Math.sqrt(1 - d * d)); } return y; };
    for (const [x, z, w, h] of hills) { const g = new THREE.SphereGeometry(1, 40, 20, 0, 6.3, 0, 1.6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 1 + (rnd() - 0.5) * 0.07; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } g.computeVertexNormals(); const m = new THREE.Mesh(g, oro); m.position.set(x, -1.9, z); m.scale.set(w, h + 1.35, 1.9); monton.add(m); }
    const N = 2600, coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 12), new THREE.MeshMatcapMaterial({ matcap: ORO }), N), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(); let k = 0; for (let i = 0; i < N * 3 && k < N; i++) { const [a, b, w] = hills[Math.floor(rnd() * hills.length)], r = Math.sqrt(rnd()), t = rnd() * 6.283, x = a + Math.cos(t) * r * w, z = b + Math.abs(Math.sin(t)) * r * 1.9, y = top(x, z); if (y < -1.7) continue; q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 1.3 + 0.75, rnd() * 6, (rnd() - 0.5) * 1.1)); m4.compose(V(x, y + 0.02, z), q, V(1, 1, 1).multiplyScalar(0.8 + rnd() * 0.6)); coins.setMatrixAt(k, m4); coins.setColorAt(k++, c.setScalar(0.62 + rnd() * 0.38)); } coins.count = k; coins.frustumCulled = false; monton.add(coins);
    for (let i = 0; i < 16; i++) { const [a, b, w] = hills[i % hills.length], x = a + (rnd() - 0.5) * w * 1.1, z = b + 0.5 + rnd() * 0.9, g = new THREE.Mesh(new THREE.OctahedronGeometry(0.17 + rnd() * 0.1), new THREE.MeshMatcapMaterial({ matcap: GEMAS[i % 3], flatShading: true })); g.position.set(x, top(x, z) + 0.08, z); g.rotation.set(rnd() * 3, rnd() * 3, 0); monton.add(g); } }

  // ---------- Polvo dorado que flota ----------
  const P = 90, polvo = many(P, () => [rnd() * 26 - 13, rnd() * 9 - 1.5, -rnd() * 9 - 1, rnd() * 6, 0.4 + rnd()]), pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(P * 3), 3)); const pm = new THREE.PointsMaterial({ map: DIBUJOS.luz, color: "#fff0b0", size: 0.13, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }), motas = new THREE.Points(pg, pm); motas.frustumCulled = false; scene.add(motas);

  // ---------- Los bloques de piedra (uno para cada quien) con su rayo de luz ----------
  const piedra = lienzo(512, 512, (x, w, h) => { x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(20,60,90,${rnd() * 0.07})`; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 6 + rnd() * 40, 4 + rnd() * 18, rnd() * 3, 0, 7); x.fill(); } x.lineCap = "round"; for (let i = 0; i < 9; i++) { let a = rnd() * w, b = rnd() * h; x.strokeStyle = "rgba(10,40,66,.34)"; x.lineWidth = 2 + rnd() * 2.5; x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 4; k++) x.lineTo((a += (rnd() - 0.5) * 80), (b += rnd() * 46)); x.stroke(); } });
  const rayo = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: time }, vertexShader: "varying vec2 u;varying float w;void main(){u=uv;w=(modelMatrix*vec4(0.,0.,0.,1.)).x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t;varying vec2 u;varying float w;void main(){float x=(u.x-.5)*2.,e=1.-smoothstep(.35,1.,abs(x)/(1.15-u.y*.5));float b=.75+.25*sin(x*9.+w*3.+t*.5)*sin(x*5.-t*.37);float a=e*b*smoothstep(0.,.10,u.y)*(.10+.20*u.y);gl_FragColor=vec4(vec3(1.,.95,.74)*a,a);\n#include <colorspace_fragment>\n}` });
  const bloques = [], GB = { cuerpo: box(2.06, 2.5, 1.7, 0, -1.42, 0, 0.09), tapa: box(2.2, 0.26, 1.86, 0, -0.13, 0, 0.08), oro: junta([box(2.23, 0.07, 1.89, 0, -0.3, 0, 0.03), box(0.1, 0.1, 0.06, -0.93, -0.13, 0.94, 0.03), box(0.1, 0.1, 0.06, 0.93, -0.13, 0.94, 0.03)]), marca: new THREE.RingGeometry(0.19, 0.235, 40).rotateX(-Math.PI / 2) };
  function bloque(color) {
    const g = new THREE.Group(); pon(g, GB.cuerpo, toon("#5f8ea6", { map: piedra }), 0.03, false); pon(g, GB.tapa, toon("#a9cbd2", { map: piedra }), 0.03, false); pon(g, GB.oro, new THREE.MeshMatcapMaterial({ matcap: ORO }), 0.012, false);
    const luz = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 13), rayo); luz.geometry.translate(0, 6.5, 0); luz.position.set(0, -0.2, -1.1); g.add(luz);
    const marcas = many(3, (i) => { const m = new THREE.Mesh(GB.marca, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false })); m.position.set((i - 1) * COL, 0.012, 0.62); m.renderOrder = 1; g.add(m); return m; });
    scene.add(g); const b = { root: g, marcas, luz, ancho(w, col) { g.scale.x = w; marcas.forEach((m, i) => (m.position.x = ((i - 1) * col) / w)); } }; bloques.push(b); return b;
  }

  // ---------- El cofre que abraza ----------
  const calavera = lienzo(128, 128, (x) => { x.fillStyle = "#4a1f0c"; x.beginPath(); x.arc(64, 54, 34, 0, 7); x.fill(); x.fillRect(44, 74, 40, 28); x.fillStyle = "#ffd75e"; x.beginPath(); x.arc(51, 56, 10, 0, 7); x.arc(77, 56, 10, 0, 7); x.fill(); for (const a of [54, 64, 74]) x.fillRect(a - 1.5, 86, 3, 16); });
  const tablas = lienzo(256, 128, (x, w, h) => { x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { x.fillStyle = `rgba(60,20,0,${0.05 + (i % 2) * 0.12})`; x.fillRect(0, i * 32, w, 32); x.fillStyle = "rgba(40,14,0,.75)"; x.fillRect(0, i * 32, w, 3); } });
  const CW = 0.98, CH = 0.5, CD = 0.62;
  const GC = {
    caja: junta([box(CW, CH, 0.07, 0, CH / 2, CD / 2, 0.02), box(CW, CH, 0.07, 0, CH / 2, -CD / 2, 0.02), box(0.07, CH, CD, -CW / 2, CH / 2, 0, 0.02), box(0.07, CH, CD, CW / 2, CH / 2, 0, 0.02), box(CW, 0.07, CD, 0, 0.03, 0, 0.02)]),
    frente: new THREE.PlaneGeometry(CW * 0.94, CH * 0.9).translate(0, CH / 2, CD / 2 + 0.042),
    oro: junta([box(CW + 0.13, 0.1, 0.13, 0, CH, CD / 2, 0.04), box(CW + 0.13, 0.1, 0.13, 0, CH, -CD / 2, 0.04), box(0.13, 0.1, CD + 0.1, -CW / 2, CH, 0, 0.04), box(0.13, 0.1, CD + 0.1, CW / 2, CH, 0, 0.04), box(0.12, CH, 0.05, -CW * 0.36, CH / 2, CD / 2 + 0.05, 0.02), box(0.12, CH, 0.05, CW * 0.36, CH / 2, CD / 2 + 0.05, 0.02), box(CW + 0.05, 0.08, CD + 0.05, 0, 0.03, 0, 0.03)]),
    placa: cyl(0.17, 0.17, 0.07, 0, 0, 0, 28).rotateX(Math.PI / 2).translate(0, CH * 0.52, CD / 2 + 0.07), cara: new THREE.CircleGeometry(0.135, 28).translate(0, CH * 0.52, CD / 2 + 0.112),
  };
  const monedaChica = new THREE.CylinderGeometry(0.12, 0.12, 0.04, 16), oroVivo = new THREE.MeshMatcapMaterial({ matcap: ORO });
  function cofre(color) {
    const root = new THREE.Group(), g = new THREE.Group(); root.add(g); pon(g, GC.caja, toon("#8f3f1c"), 0.028); g.add(new THREE.Mesh(GC.frente, toon("#c2622c", { map: tablas }))); pon(g, GC.oro, oroVivo, 0.016); pon(g, GC.placa, toon(color), 0.02); g.add(new THREE.Mesh(GC.cara, new THREE.MeshMatcapMaterial({ matcap: ORO, map: calavera, transparent: true })));
    const lomo = new THREE.Group(), cama = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, 6.3, 0, 1.57), oroVivo); cama.scale.set(CW * 0.47, 0.16, CD * 0.46); lomo.add(cama);
    const sueltas = []; let k = 3; const r2 = () => ((k = (k * 48271) % 2147483647) / 2147483647); for (let i = 0; i < 18; i++) { const a = r2() * 6.283, d = Math.sqrt(r2()) * 0.8, m = new THREE.Mesh(monedaChica, oroVivo); m.position.set(Math.cos(a) * d * CW * 0.44, 0.16 * Math.sqrt(1 - d * d) + 0.02, Math.sin(a) * d * CD * 0.42); m.rotation.set((r2() - 0.5) * 1.7 + 0.4, r2() * 6, (r2() - 0.5) * 1.4); m.add(new THREE.Mesh(monedaChica, contorno(0.012))); m.userData.y = m.position.y; sueltas.push(m); lomo.add(m); }
    g.add(lomo); const luz = new THREE.Sprite(new THREE.SpriteMaterial({ map: DIBUJOS.luz, color: "#ffc53a", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); luz.position.set(0, CH + 0.12, 0.1); luz.scale.set(1.7, 1.1, 1); g.add(luz);
    const c = { root, boca: CH, lleno: 0, meta: 0, bote: 0, vel: 0, brillo: 0,
      /** Cayó algo adentro: rebota y brilla. */
      cae() { c.vel = -5.2; c.brillo = 1; },
      mueve(dt) {
        const steps = Math.ceil(dt / 0.01), h = dt / steps; for (let i = 0; i < steps; i++) { c.vel += (-c.bote * 620 - c.vel * 20) * h; c.bote += c.vel * h; } c.lleno += (c.meta - c.lleno) * Math.min(1, dt * 8); c.brillo = Math.max(0, c.brillo - dt * 4.5);
        g.position.y = c.bote * 0.9; g.scale.set(1 - c.bote * 0.55, 1 + c.bote * 0.9, 1 - c.bote * 0.55); lomo.position.y = CH * (0.5 + 0.45 * Math.min(1, c.lleno * 2.2)); const f = 0.7 + c.lleno * 1.7; cama.scale.y = 0.16 * f; for (const q of sueltas) q.position.y = q.userData.y * f; luz.material.opacity = c.brillo * 0.85; luz.scale.set(1.5 + c.brillo * 0.5, 0.9 + c.brillo * 0.6, 1);
      } };
    return c;
  }

  // ---------- Lo que cae ----------
  const sello = lienzo(256, 256, (x) => { x.fillStyle = "#808080"; x.fillRect(0, 0, 256, 256); x.lineCap = x.lineJoin = "round"; x.strokeStyle = "#e8e8e8"; x.lineWidth = 15; x.beginPath(); x.arc(128, 128, 104, 0, 7); x.stroke(); x.font = "900 150px 'Arial Black',Arial,sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#fafafa"; x.fillText("B", 126, 136); x.fillRect(116, 52, 17, 26); x.fillRect(116, 186, 17, 26); }, false);
  const caraMoneda = new THREE.MeshMatcapMaterial({ matcap: ORO, bumpMap: sello, bumpScale: 5 });
  const perfil = [[0.001, 0.05], [0.25, 0.05], [0.262, 0.075], [0.3, 0.075], [0.325, 0.045], [0.325, -0.045], [0.3, -0.075], [0.262, -0.075], [0.25, -0.05], [0.001, -0.05]].map(([a, b]) => new THREE.Vector2(a, b)).reverse(), canto = new THREE.LatheGeometry(perfil, 36).rotateX(Math.PI / 2);
  const corona = (() => { const s = new THREE.Shape(), n = 5; const g = new THREE.CylinderGeometry(0.3, 0.25, 0.2, 40, 1, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = Math.abs(((a / 6.283) * n + 10) % 1 - 0.5) * 2; p.setY(i, 0.08 + k * 0.2); p.setX(i, p.getX(i) * (1 + k * 0.12)); p.setZ(i, p.getZ(i) * (1 + k * 0.12)); } g.computeVertexNormals(); void s; return { aro: g, base: new THREE.TorusGeometry(0.258, 0.045, 10, 36).rotateX(Math.PI / 2).translate(0, -0.1, 0), bolas: junta(many(n, (i) => { const a = ((i + 0) / n) * 6.283; return new THREE.SphereGeometry(0.05, 10, 8).translate(Math.cos(a) * 0.345, 0.3, Math.sin(a) * 0.345); })), gemas: junta(many(n, (i) => { const a = ((i + 0.5) / n) * 6.283; return new THREE.OctahedronGeometry(0.058).translate(Math.cos(a) * 0.29, -0.01, Math.sin(a) * 0.29); })) }; })();
  const brillante = (() => { const n = 8, pts = [[0.001, -0.31], [0.29, 0.08], [0.17, 0.2], [0.001, 0.2]].map(([a, b]) => new THREE.Vector2(a, b)); return new THREE.LatheGeometry(pts, n).toNonIndexed(); })(); brillante.computeVertexNormals();
  const brillanteLinea = new THREE.LatheGeometry([[0.001, -0.36], [0.33, 0.085], [0.19, 0.235], [0.001, 0.235]].map(([a, b]) => new THREE.Vector2(a, b)), 8);
  const cara = lienzo(256, 256, (x) => { x.fillStyle = "#fff"; x.beginPath(); x.arc(128, 112, 62, 0, 7); x.fill(); x.fillRect(96, 150, 64, 40); x.fillStyle = "#e3242b"; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(128 + s * 10, 116); x.lineTo(128 + s * 48, 92); x.lineTo(128 + s * 46, 128); x.quadraticCurveTo(128 + s * 26, 140, 128 + s * 10, 116); x.fill(); } x.fillStyle = "#16181f"; for (const a of [-16, 0, 16]) x.fillRect(125 + a, 160, 6, 30); });
  const bomba = { bola: new THREE.SphereGeometry(0.33, 28, 20), cara: new THREE.SphereGeometry(0.338, 20, 14, Math.PI / 2 - 0.75, 1.5, Math.PI / 2 - 0.72, 1.5), tapa: cyl(0.1, 0.11, 0.1, 0, 0.34, 0, 16), mecha: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.37, 0), V(0.03, 0.47, 0), V(0.13, 0.52, 0.02)]), 10, 0.026, 6) };
  const linea = (geo) => new THREE.Mesh(geo, contorno(0.03));
  const HACER = [
    () => { const g = new THREE.Group(); g.add(new THREE.Mesh(canto, oroVivo), linea(canto)); for (const s of [1, -1]) { const f = new THREE.Mesh(new THREE.CircleGeometry(0.262, 36), caraMoneda); f.position.z = s * 0.052; if (s < 0) f.rotation.y = Math.PI; g.add(f); } return g; },
    () => { const g = new THREE.Group(), m = new THREE.Mesh(brillante, new THREE.MeshMatcapMaterial({ matcap: GEMAS[0], flatShading: true })); g.add(m, new THREE.Mesh(brillanteLinea, ink)); g.tono = (i) => { m.material.matcap = GEMAS[i % 3]; g.color = ["#ff4f86", "#2fe08e", "#a66bff"][i % 3]; }; return g; },
    () => { const g = new THREE.Group(), o = new THREE.MeshMatcapMaterial({ matcap: ORO, side: THREE.DoubleSide }); g.add(new THREE.Mesh(corona.aro, o), linea(corona.base), new THREE.Mesh(corona.base, oroVivo), new THREE.Mesh(corona.bolas, new THREE.MeshMatcapMaterial({ matcap: GEMAS[0] })), new THREE.Mesh(corona.gemas, new THREE.MeshMatcapMaterial({ matcap: GEMAS[0], flatShading: true }))); const l = new THREE.Mesh(corona.aro, ink); l.scale.set(1.1, 1.12, 1.1); g.add(l); return g; },
    () => { const g = new THREE.Group(), b = new THREE.Group(); b.add(new THREE.Mesh(bomba.bola, new THREE.MeshMatcapMaterial({ matcap: HIERRO })), linea(bomba.bola), new THREE.Mesh(bomba.cara, new THREE.MeshBasicMaterial({ map: cara, transparent: true })), new THREE.Mesh(bomba.tapa, new THREE.MeshMatcapMaterial({ matcap: HIERRO })), new THREE.Mesh(bomba.mecha, toon("#e2c28c"))); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: DIBUJOS.luz, color: "#ffd257", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.position.set(0.14, 0.53, 0.05); b.add(s); g.chispa = s; g.add(b); return g; },
  ];
  const COLOR = ["#ffe37a", "#ff4f86", "#ffe37a", "#ff2f22"], pool = [[], [], [], []], colaGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  function saca(kind, id) {
    const m = pool[kind].pop() ?? (() => { const root = new THREE.Group(), cuerpo = HACER[kind](), mat = (map, op) => new THREE.MeshBasicMaterial({ map, transparent: true, opacity: op, depthWrite: false }), cola = new THREE.Mesh(colaGeo, mat(COLA, 0.8)), halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: DIBUJOS.luz, transparent: true, opacity: kind === 3 ? 0.5 : 0.85, depthWrite: false })); cola.position.z = -0.12; halo.position.z = -0.14; halo.scale.setScalar(kind === 3 ? 1.5 : 1.25); root.add(cola, halo, cuerpo); return { root, cuerpo, cola, halo, kind }; })();
    m.cuerpo.tono?.(id); const c = m.cuerpo.color ?? COLOR[kind]; m.color = c; m.cola.material.color.set(c); m.halo.material.color.set(c); m.root.visible = true; m.root.scale.setScalar(1); scene.add(m.root); return m;
  }
  const guarda = (m) => { m.root.visible = false; scene.remove(m.root); pool[m.kind].push(m); };

  // ---------- Donde se para Nami: una peña con oro y su Clima-Tact ----------
  const pena = new THREE.Group(); { const alto = 9, g = new THREE.CylinderGeometry(0.62, 1.15, alto, 11, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), f = Math.abs(y) > alto / 2 - 0.01 ? 1 : 1 + (((i * 7919) % 13) / 13 - 0.5) * 0.16; p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); } g.computeVertexNormals(); pon(pena, g.translate(0, -alto / 2, 0), toon("#3f7f8c", { map: piedra }), 0.035, false);
    pon(pena, new THREE.SphereGeometry(0.72, 30, 12, 0, 6.3, 0, 1.57).scale(1, 0.24, 1).translate(0, -0.1, 0), new THREE.MeshMatcapMaterial({ matcap: ORO2 }), 0.02, false); const m = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.28 + ((i * 37) % 11) / 11 * 0.42; m.push(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 12).rotateX((i % 5) * 0.25 - 0.4).rotateZ((i % 3) * 0.3 - 0.3).translate(Math.cos(a) * r, 0.08 - r * r * 0.22, Math.sin(a) * r)); } pon(pena, junta(m), oroVivo, 0.012, false); scene.add(pena); }
  /** El Clima-Tact: tres tramos azules con sus esferas. */
  const vara = new THREE.Group(); pon(vara, junta([-0.42, 0, 0.42].map((y) => cyl(0.045, 0.045, 0.36, 0, y, 0, 14))), toon("#3f7fe6"), 0.022, false); pon(vara, junta([-0.63, -0.21, 0.21, 0.63].map((y) => new THREE.SphereGeometry(Math.abs(y) > 0.5 ? 0.085 : 0.06, 16, 12).translate(0, y, 0))), toon("#fff2c4"), 0.018, false); scene.add(vara);

  // ---------- Dibujos que saltan (golpes, aros, humo) y monedas que vuelan ----------
  const sprites = [], libre = () => { let s = sprites.find((q) => !q.visible); if (!s) { if (sprites.length > 110) return null; s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); sprites.push(s); scene.add(s); } return s; };
  function dibujo(name, at, { de = 0.5, a = 1.5, vida = 0.3, giro = Math.random() * 6, gira = 0, color = "#ffffff", v = null, alpha = 1, ancho = 1, detras = true, suma = false } = {}) {
    const s = libre(); if (!s) return; const b = suma ? THREE.AdditiveBlending : THREE.NormalBlending; if (s.material.map !== DIBUJOS[name] || s.material.blending !== b) { s.material.map = DIBUJOS[name]; s.material.blending = b; s.material.needsUpdate = true; } s.material.color.set(color); s.material.rotation = giro; s.material.depthTest = detras; s.renderOrder = detras ? 2 : 5; s.position.copy(at); s.scale.setScalar(0.001); s.visible = true; s.userData = { de, a, vida, todo: vida, gira, v, alpha, ancho };
  }
  const humo = (at, n, { size = 0.8, up = 0.7, spread = 0.7, vida = 0.8, cerca = 0.2 } = {}) => { if (calm) n = Math.ceil(n / 2); for (let i = 0; i < n; i++) dibujo("hollin", at.clone().add(V(azar(cerca), azar(cerca * 0.6), azar(cerca))), { de: size * 0.45, a: size * (0.9 + Math.random() * 0.7), vida: vida * (0.6 + Math.random() * 0.7), gira: azar(1.2), v: V(azar(spread), up * (0.4 + Math.random()), azar(spread) * 0.6), alpha: 0.96 }); };
  const vuelan = [];
  /** Monedas que saltan del cofre (al atrapar, poquitas; con la bomba o al ganar, muchas). */
  function monedas(at, n, { up = 4, spread = 2, size = 0.8 } = {}) { if (calm) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) { let m = vuelan.find((q) => !q.visible); if (!m) { if (vuelan.length > 90) return; m = new THREE.Mesh(monedaChica, oroVivo); m.add(new THREE.Mesh(monedaChica, contorno(0.014))); vuelan.push(m); scene.add(m); } m.visible = true; m.position.copy(at).add(V(azar(0.25), 0, azar(0.12))); m.scale.setScalar(size * (0.7 + Math.random() * 0.5)); m.rotation.set(azar(3), azar(3), azar(3)); m.userData = { v: V(azar(spread), up * (0.6 + Math.random() * 0.6), 0.4 + Math.random() * 1.2), s: V(azar(14), azar(14), azar(14)), vida: 1.3 }; } }

  /** `x` = dónde está la cámara (las capas de atrás la siguen); `base` = desde dónde se cuenta (las rivales están en otra parte);
   *  `alto` = cuánto crece el fondo cuando se mira en una pantalla muy alta. */
  const mira = (x, base = 0, alto = 1) => { for (const [g, k] of capas) { g.position.x = base + (x - base) * k; if (g !== monton) { g.scale.set(alto, alto, 1); g.position.y = (alto - 1) * (1.5 - g.position.z * 0.07); } } for (const b of bloques) b.luz.scale.y = alto; motas.position.x = x; agua.position.x = x; };
  function mueve(dt) {
    const s = time.value, pp = pg.attributes.position; polvo.forEach(([x, y, z, o, v], i) => pp.setXYZ(i, x + Math.sin(s * 0.3 * v + o) * 0.6, -1.5 + ((y + 1.5 + s * 0.16 * v) % 9), z)); pp.needsUpdate = true; barco.position.y = -1.75 + Math.sin(s * 0.5) * 0.05;
    for (const q of sprites) if (q.visible) { const u = q.userData; if ((u.vida -= dt) <= 0) { q.visible = false; continue; } const k = 1 - u.vida / u.todo, e = 1 - (1 - k) ** 3, z = u.de + (u.a - u.de) * e; q.scale.set(z * u.ancho, z, 1); q.material.rotation += u.gira * dt; q.material.opacity = u.alpha * (k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55); if (u.v) q.position.addScaledVector(u.v, dt); }
    for (const m of vuelan) if (m.visible) { const u = m.userData; if ((u.vida -= dt) <= 0 || m.position.y < -2) { m.visible = false; continue; } u.v.y -= 13 * dt; m.position.addScaledVector(u.v, dt); m.rotation.x += u.s.x * dt; m.rotation.y += u.s.y * dt; }
  }
  return { dibujos: DIBUJOS, pena, vara, bloque, bloques, cofre, saca, guarda, dibujo, humo, monedas, mira, mueve, contorno, sun };
}

/** Tizne de la bomba: oscurece a Ohara chan (0 = limpia, 1 = negra de hollín). La cara conserva los ojos. */
export function tiznar(g) {
  const uT = { value: 0 }, done = new Map();
  g.root.traverse((o) => {
    if (!o.isSkinnedMesh) return; if (o.material.side === THREE.BackSide) return; o.castShadow = true;
    const cara = o.name === "face", m = cara ? o.material : done.get(o.material) ?? o.material.clone(); if (!cara) done.set(o.material, m); o.material = m;
    m.onBeforeCompile = (s) => { s.uniforms.uT = uT; s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <opaque_fragment>", `outgoingLight = mix(outgoingLight, outgoingLight * vec3(.24, .21, .25) + .01, uT * ${cara ? "smoothstep(.2, .6, dot(diffuseColor.rgb, vec3(.33)))" : "1."});\n#include <opaque_fragment>`); };
    m.customProgramCacheKey = () => (cara ? "tiznecara" : "tizne"); m.needsUpdate = true;
  });
  return uT;
}
