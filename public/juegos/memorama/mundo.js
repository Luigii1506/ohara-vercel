// «Los recuerdos de Pudding»: todo lo que se ve menos la gente, hecho con código. Isla Cacao al atardecer (casas de chocolate y pan, la fuente de chocolate), la barra de chocolate gigante
// donde va una carta en cada cuadrito, las cartas que se voltean y las tiras de película con las que Pudding cambia los recuerdos de lugar.
import * as THREE from "three";
import { calm } from "../motor/escena.js";
import { junta } from "../motor/ropa-codigo.js";

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), azar = (a) => (Math.random() - 0.5) * 2 * a;
let seedR = 41; const rnd = () => ((seedR = (seedR * 16807) % 2147483647) / 2147483647), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const INK = "#1c0f16", ORO = "#ffc93c", CREMA = "#fff3dc", CHOCO = "#6a3820", LECHE = "#a5603a", FIN = "\n#include <colorspace_fragment>\n}";
/** Una carta mide 1 de ancho. */
export const ALTO = 1.24;
const CW = 264, CH = Math.round(CW * ALTO);
const RUIDO = `float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}float fb(vec2 p){return no(p)*.55+no(p*2.1+3.)*.3+no(p*4.3+7.)*.15;}`;
function lienzo(w, h, draw) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d"); x.lineJoin = x.lineCap = "round"; draw(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const caja = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), cyl = (a, b, h, x = 0, y = 0, z = 0, n = 32) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z), bola = (r, x = 0, y = 0, z = 0, n = 16) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7)).translate(x, y, z), aro = (r, g, y = 0, n = 40) => new THREE.TorusGeometry(r, g, 10, n).rotateX(PI / 2).translate(0, y, 0);
const torno = (pts, n = 36) => new THREE.LatheGeometry((pts[0][1] > pts.at(-1)[1] ? [...pts].reverse() : pts).map(([x, y]) => new THREE.Vector2(x, y)), n);
/** Betún que escurre: un anillo con gotas de distinto largo. */
function escurre(r, y, n, largo, gordo = 0.06) { const l = [aro(r, gordo, y)]; for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI, h = largo * (0.35 + ((i * 7) % 5) * 0.16); l.push(new THREE.CapsuleGeometry(gordo * 1.05, h, 4, 8).translate(Math.sin(a) * (r + gordo * 0.25), y - h / 2, Math.cos(a) * (r + gordo * 0.25))); } return junta(l); }
/** Un rectángulo de orillas redondas. */
const redondo = (w, h, r) => { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };
/** La misma figura con sus coordenadas de dibujo de 0 a 1. */
const plana = (w, h, r) => { const g = new THREE.ShapeGeometry(redondo(w, h, r), 8), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); return g; };
const corazon = (x, cx, cy, r) => { x.beginPath(); x.moveTo(cx, cy + r * 1.05); x.bezierCurveTo(cx - r * 1.75, cy - r * 0.15, cx - r * 0.85, cy - r * 1.35, cx, cy - r * 0.45); x.bezierCurveTo(cx + r * 0.85, cy - r * 1.35, cx + r * 1.75, cy - r * 0.15, cx, cy + r * 1.05); x.closePath(); };

export function crearMundo(stage) {
  const { scene, grad, time, renderer, brillos } = stage, toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...o });
  const ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }), lines = new Map(), mats = new Map();
  const contorno = (w) => { if (!lines.has(w)) { const m = ink.clone(); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normalize(normal) * ${w.toFixed(3)};`); }; m.customProgramCacheKey = () => `mm${w}`; lines.set(w, m); } return lines.get(w); };
  const tinte = (c) => { if (!mats.has(c)) mats.set(c, toon(c, { side: THREE.DoubleSide })); return mats.get(c); };
  const pon = (to, geo, mat, line = 0) => { const m = new THREE.Mesh(geo, typeof mat === "string" ? tinte(mat) : mat); to.add(m); if (line) m.add(new THREE.Mesh(geo, contorno(line))); return m; };

  // ---------- La tarde ----------
  let sun, sea, sky, hemi; scene.traverse((o) => { if (o.isDirectionalLight) sun = o; if (o.isHemisphereLight) hemi = o; if (o.geometry?.parameters?.width === 560) sea = o; if (o.geometry?.parameters?.radius === 300) sky = o; });
  hemi.color.set("#fff6ea"); hemi.groundColor.set("#c9a3a0"); hemi.intensity = 2.25; sun.color.set("#ffe2b4"); sun.intensity = 1.7; sun.position.set(-4, 9, 10);
  sky.material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: time }, vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t;varying vec3 d;${RUIDO}
    void main(){vec3 e=normalize(d);float y=e.y,az=atan(e.x,-e.z);vec3 c=mix(vec3(1.,.83,.62),vec3(.98,.68,.58),smoothstep(-.02,.14,y));c=mix(c,vec3(.42,.66,.80),smoothstep(.1,.42,y));c=mix(c,vec3(.16,.42,.68),smoothstep(.35,.95,y));
    vec2 u=vec2(az*2.4+t*.012,y*8.);float n=fb(u),n2=fb(u+vec2(-.14,.4)),k=smoothstep(.5,.6,n)*smoothstep(.02,.12,y);c=mix(c,mix(vec3(.95,.66,.62),vec3(1.,.95,.86),smoothstep(-.03,.13,n-n2)),k*.9);gl_FragColor=vec4(pow(c,vec3(1.6)),1.);${FIN}` });
  sea.material = new THREE.ShaderMaterial({ uniforms: { t: time }, vertexShader: "varying vec2 p;varying float q;void main(){p=position.xz;vec4 m=modelViewMatrix*vec4(position,1.);q=-m.z;gl_Position=projectionMatrix*m;}", fragmentShader: `uniform float t;varying vec2 p;varying float q;void main(){float w=.5+.5*sin(p.x*.13+sin(p.y*.1+t*.3)*2.),l=smoothstep(.92,.99,sin(p.y*.9+sin(p.x*.3+t*.6)*1.5+t*.8));vec3 c=mix(vec3(.12,.42,.58),vec3(.25,.62,.68),w);c=mix(c,vec3(1.,.93,.8),l*.55*(1.-smoothstep(60.,170.,q)));c=mix(c,vec3(1.,.83,.62),smoothstep(90.,290.,q));gl_FragColor=vec4(pow(c,vec3(1.6)),1.);${FIN}` });

  // ---------- Isla Cacao ----------
  const isla = new THREE.Group(); scene.add(isla); const por = new Map(), suma = (c, line, ...g) => { const k = `${c}|${line}`; por.set(k, [...(por.get(k) ?? []), ...g]); };
  const loseta = lienzo(512, 512, (x) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const osc = (i + j) % 2; x.fillStyle = osc ? "#c98a5a" : "#f2cf9c"; x.fillRect(i * 256, j * 256, 256, 256); x.strokeStyle = osc ? "#a5683e" : "#dcae74"; x.lineWidth = 9; x.strokeRect(i * 256 + 13, j * 256 + 13, 230, 230); x.fillStyle = osc ? "#a5683e" : "#dcae74"; for (const [a, b] of [[74, 74], [182, 74], [128, 128], [74, 182], [182, 182]]) { x.beginPath(); x.arc(i * 256 + a, j * 256 + b, 9, 0, 7); x.fill(); } } }); loseta.wrapS = loseta.wrapT = THREE.RepeatWrapping; loseta.repeat.set(26, 26);
  { const p = new THREE.Mesh(new THREE.CircleGeometry(44, 72).rotateX(-PI / 2), toon("#ffffff", { map: loseta })); p.position.set(0, 0, -26); isla.add(p); pon(isla, torno([[43.6, 0], [46, -1.2], [47, -4]], 72).translate(0, 0, -26), LECHE); pon(isla, escurre(44, 0, 120, 3, 0.5).translate(0, 0, -26), CREMA); }
  /** Una casa: cuerpo de pan o chocolate, techo que escurre, puerta y ventanas con luz. */
  const casa = (x, z, r, h, cuerpo, techo, punta) => {
    suma(cuerpo, 0.07, cyl(r * 0.96, r, h, x, h / 2, z, 26)); suma(techo, 0.06, escurre(r * 1.02, h, Math.round(r * 6), 1.5, 0.24).translate(x, 0, z)); suma(CREMA, 0.05, aro(r * 1.03, 0.2, 0.2).translate(x, 0, z));
    suma(techo, 0.07, punta ? torno([[0, h + r * 1.9], [r * 0.35, h + r * 1.1], [r * 1.16, h + 0.1], [r, h - 0.1]], 28).translate(x, 0, z) : new THREE.SphereGeometry(r * 1.06, 26, 12, 0, 2 * PI, 0, PI / 2).scale(1, 0.72, 1).translate(x, h, z)); suma("#ef4a5c", 0.05, bola(r * 0.2, x, h + (punta ? r * 1.98 : r * 0.86), z, 14));
    const a = Math.atan2(-x, 24 - z), pega = (g, da, y) => g.translate(0, y, r * 0.98).rotateY(a + da).translate(x, 0, z); suma("#5a2b1c", 0.05, pega(new THREE.BoxGeometry(r * 0.55, h * 0.36, 0.3), 0, h * 0.18)); for (const [da, y] of [[-0.75, 0.55], [0.75, 0.55], [0, 0.72]]) suma("#ffe08a", 0.05, pega(new THREE.BoxGeometry(r * 0.34, r * 0.42, 0.24), da, h * y));
  };
  const PAN = ["#e8b271", CHOCO, "#ffc2cf", LECHE, "#fff0cf", "#8a4d30"], TECHO = ["#7a4128", "#ffb0c0", CREMA, "#ff8fa8", "#8a4d30", "#ffe0a0"];
  [[-9.5, -7, 2.3, 5.2, 0], [9.8, -7.5, 2.5, 4.6, 1], [-15, -12, 2.8, 6.5, 2], [15.5, -12.5, 2.7, 7, 3], [-7, -15, 2.5, 6, 1], [7.4, -15.5, 2.4, 6.6, 4], [-20, -21, 3.1, 7.6, 3], [20.5, -21, 3.2, 7, 0], [-12, -24, 3, 8.6, 4], [12.6, -24.5, 3.1, 8, 2], [-25, -33, 3.4, 8, 1], [25.5, -33, 3.4, 9, 5], [-16, -36, 3.3, 10, 0], [16.5, -37, 3.3, 9.6, 1], [-7.5, -41, 3, 10.5, 2], [8.5, -42, 3, 11, 3], [-19.5, -4, 2, 3.8, 5], [20, -4.5, 2, 4, 2], [-27, -15, 2.5, 5, 4], [27.5, -15, 2.5, 5.4, 1]].forEach(([x, z, r, h, c], i) => casa(x, z, r, h, PAN[c], TECHO[(c + 1 + (i % 2)) % 6], i % 3 !== 1));
  // La fuente de chocolate: tres platos, y el chocolate que corre (un sombreador que baja).
  const fuente = new THREE.Group(); fuente.position.set(0, 0, -29); isla.add(fuente); const corre = new THREE.ShaderMaterial({ uniforms: { t: time }, side: THREE.DoubleSide, vertexShader: "varying vec2 u;varying vec3 n;void main(){u=uv;n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t;varying vec2 u;varying vec3 n;${RUIDO}void main(){float l=no(vec2(u.x*46.,u.y*3.+t*1.5));vec3 c=mix(vec3(.33,.15,.07),vec3(.55,.29,.15),step(.52,l));c=mix(c,vec3(.95,.72,.5),step(.8,l));gl_FragColor=vec4(pow(c*(.8+.25*n.y),vec3(1.5)),1.);${FIN}` });
  { let y = 0; for (const [r, h] of [[7.6, 4.2], [5, 4.6], [2.9, 4.4]]) { pon(fuente, cyl(r * 0.3, r * 0.36, h, 0, y + h / 2, 0), "#fff0cf", 0.1); y += h; const q = r * 0.74; pon(fuente, torno([[q * 1.16, y + 0.35], [q * 1.1, y - 0.15], [q * 0.3, y - 0.9]], 44), ORO, 0.1); const c = new THREE.Mesh(new THREE.CylinderGeometry(q * 1.06, q * 1.2, h * 0.86, 44, 1, true).translate(0, y + 0.2 - h * 0.43, 0), corre); fuente.add(c); const s = new THREE.Mesh(new THREE.CircleGeometry(q * 1.1, 40).rotateX(-PI / 2).translate(0, y + 0.22, 0), tinte(CHOCO)); fuente.add(s); } const S = new THREE.Shape(); S.moveTo(0, -1.3); S.bezierCurveTo(-2.3, 0.3, -1.3, 1.9, 0, 0.85); S.bezierCurveTo(1.3, 1.9, 2.3, 0.3, 0, -1.3); pon(fuente, new THREE.ExtrudeGeometry(S, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.2, bevelSegments: 3 }).translate(0, y + 2.1, -0.25), "#ff6f8d", 0.12).name = "corazon"; pon(fuente, torno([[8.6, 0], [8.4, 1.4], [7.9, 1.5], [7.8, 0.9]], 54), CREMA, 0.1); pon(fuente, new THREE.CircleGeometry(7.9, 48).rotateX(-PI / 2).translate(0, 1, 0), CHOCO); }
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const x = s * (4.6 + i * 0.35), z = -5 - i * 4.4; suma("#58a94a", 0.05, torno([[0, 2.1], [0.62, 1.2], [0.72, 0.7], [0, 0.4]], 14).translate(x, 0, z)); suma("#8a4d30", 0.04, cyl(0.13, 0.16, 0.6, x, 0.3, z, 10)); suma("#ffe08a", 0.03, ...many(4, (k) => bola(0.13, x + Math.sin(k * 1.6 + i) * 0.6, 0.9 + (k % 2) * 0.35, z + Math.cos(k * 1.6 + i) * 0.6, 8))); } // arbolitos de cacao
  for (const [k, g] of por) { const [c, l] = k.split("|"); pon(isla, junta(g), c === "#ffe08a" ? toon(c, { emissive: "#ff9a2a", emissiveIntensity: 0.55 }) : c, Number(l)); }

  // ---------- Dibujitos ----------
  const estrella = (x, n, a, b, g = 0) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const q = (i / (n * 2)) * 2 * PI + g, r = i % 2 ? b : a; x.lineTo(128 + Math.cos(q) * r, 128 + Math.sin(q) * r); } x.closePath(); };
  const arte = {
    corazon: lienzo(160, 160, (x) => { corazon(x, 80, 80, 50); x.lineWidth = 16; x.strokeStyle = INK; x.stroke(); x.fillStyle = "#ffffff"; x.fill(); }),
    pum: lienzo(256, 256, (x) => { estrella(x, 12, 120, 72); x.lineWidth = 11; x.strokeStyle = INK; x.stroke(); x.fillStyle = "#ffc43a"; x.fill(); estrella(x, 12, 84, 50, 0.13); x.fillStyle = "#ffffff"; x.fill(); }),
    aro: lienzo(256, 256, (x) => { x.lineWidth = 16; x.strokeStyle = "#ffffff"; x.beginPath(); x.arc(128, 128, 108, 0, 7); x.stroke(); }),
    tache: lienzo(160, 160, (x) => { for (const [w, c] of [[44, INK], [24, "#ffffff"]]) { x.lineWidth = w; x.strokeStyle = c; x.beginPath(); x.moveTo(40, 40); x.lineTo(120, 120); x.moveTo(120, 40); x.lineTo(40, 120); x.stroke(); } }),
    flecha: lienzo(200, 220, (x) => { x.beginPath(); [[66, 18], [134, 18], [134, 98], [180, 98], [100, 202], [20, 98], [66, 98]].forEach((p) => x.lineTo(...p)); x.closePath(); x.lineWidth = 24; x.strokeStyle = INK; x.stroke(); x.lineWidth = 9; x.strokeStyle = "#ffffff"; x.stroke(); x.fillStyle = "#ffffff"; x.fill(); }),
  };
  const sprites = many(70, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false, toneMapped: false })); s.visible = false; scene.add(s); return s; }); let turno = 0;
  function dibujo(name, at, { de = 0.5, a = 1.5, vida = 0.3, giro = 0, gira = 0, color = "#ffffff", v = null, alpha = 1, orden = 30, cae = 0 } = {}) { const s = sprites.find((q) => !q.visible) ?? sprites[turno++ % sprites.length], m = s.material; if (m.map !== arte[name]) { m.map = arte[name]; m.needsUpdate = true; } m.color.set(color); m.rotation = giro; m.opacity = alpha; s.renderOrder = orden; s.position.copy(at); s.scale.set(de, de, 1); s.visible = true; s.userData = { de, a, vida, todo: vida, gira, v: v?.clone() ?? null, alpha, cae }; return s; }
  const lanza = (tipo, at, n, { spread = 2, up = 2, size = 0.4, vida = 0.9, colores = ["#ffffff"], cae = 5 } = {}) => { if (calm) n = Math.ceil(n / 2); for (let i = 0; i < n; i++) dibujo(tipo, at.clone().add(V(azar(0.3), azar(0.2), 0.3)), { de: size * 0.6, a: size * (0.7 + Math.random() * 0.5), vida: vida * (0.6 + Math.random() * 0.6), giro: azar(0.5), gira: azar(1.4), v: V(azar(spread), up * (0.3 + Math.random()), 0), cae, color: colores[i % colores.length] }); };
  const fijo = (name, tam, orden = 32) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: arte[name], transparent: true, depthWrite: false, depthTest: false })); s.scale.setScalar(tam); s.renderOrder = orden; s.visible = false; scene.add(s); return s; };
  const flecha = fijo("flecha", 0.6);
  const sombraT = lienzo(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 8, 64, 64, 62); g.addColorStop(0, "#1c0f16aa"); g.addColorStop(0.6, "#1c0f1666"); g.addColorStop(1, "#1c0f1600"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
  const sombra = (r) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: sombraT, transparent: true, depthWrite: false })); m.renderOrder = 1; scene.add(m); return m; };
  const luz = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.68, 48).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: "#ffd23f", transparent: true, depthWrite: false })); luz.renderOrder = 2; luz.visible = false; scene.add(luz);

  // ---------- Las caras de las cartas ----------
  const FONDO = ["#ef8a62", "#4fa3c7", "#7cb868", "#e2b04a", "#c77fa6", "#58b5a5", "#d86b6b", "#7f8fd0"];
  /** El nombre abajo, del tamaño que quepa en uno o dos renglones. */
  function rotulo(x, name) {
    const y0 = CW * 1.0, alto = CH - y0; x.fillStyle = "#2b1620"; x.fillRect(0, y0, CW, alto); x.fillStyle = ORO; x.fillRect(0, y0, CW, 5); x.fillStyle = "#fff6e6"; x.textAlign = "center"; x.textBaseline = "middle"; const p = name.split(" "), mide = (t, s) => ((x.font = `400 ${s}px "Lilita One",sans-serif`), x.measureText(t).width), W = CW - 20;
    if (mide(name, 32) <= W || p.length < 2) { let s = 40; while (s > 16 && mide(name, s) > W) s -= 1; x.fillText(name, CW / 2, y0 + alto / 2 + 4); return; } let m = 1, d = 1e9; for (let i = 1; i < p.length; i++) { const q = Math.abs(p.slice(0, i).join(" ").length - p.slice(i).join(" ").length); if (q < d) { d = q; m = i; } }
    const a = p.slice(0, m).join(" "), b = p.slice(m).join(" "); let s = 29; while (s > 13 && Math.max(mide(a, s), mide(b, s)) > W) s -= 1; x.fillText(a, CW / 2, y0 + alto * 0.33 + 2); x.fillText(b, CW / 2, y0 + alto * 0.74 + 1);
  }
  const caras = new Map(), cola = []; let lote = null;
  /** Mientras baja la carta (o si no se pudo): su inicial en grande, para que siempre se pueda jugar. */
  function cara(k, a) {
    const key = `${k}.${a}`; if (caras.has(key)) return caras.get(key); const name = lote?.l?.[k]?.[0] ?? `Carta ${k + 1}`;
    const t = lienzo(CW, CH, (x) => { x.fillStyle = FONDO[k % 8]; x.fillRect(0, 0, CW, CH); x.globalAlpha = 0.2; x.fillStyle = "#ffffff"; for (let i = 0; i < 14; i++) { x.beginPath(); x.moveTo(CW / 2, CW / 2); x.arc(CW / 2, CW / 2, CW, (i / 14) * 2 * PI + a * 0.2, ((i + 0.5) / 14) * 2 * PI + a * 0.2); x.fill(); } x.globalAlpha = 1; x.font = `400 ${a ? 118 : 150}px "Lilita One",sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.lineWidth = 18; x.strokeStyle = INK; const q = name.startsWith("Carta ") ? String(k + 1) : name.replace(/\W/g, "").slice(0, 2); x.strokeText(q, CW / 2, CW / 2); x.fillStyle = "#ffffff"; x.fillText(q, CW / 2, CW / 2); rotulo(x, name); });
    caras.set(key, t); return t;
  }
  /** Baja los dibujos desde que se está esperando, 6 a la vez: el recorte que hace Ohara o, si falla, la carta completa. */
  async function baraja(l, dibujos = 2) {
    if (!l?.l?.length || lote) return; lote = l; for (const t of caras.values()) t.dispose(); caras.clear(); for (const m of cartas) m.key = ""; await document.fonts?.load('40px "Lilita One"').catch(() => {});
    const pide = l.l.flatMap(([name, ...s], k) => s.slice(0, dibujos).map((stem, a) => ({ name, k, a, stem, va: 0 }))); await Promise.all(many(6, async () => { let q; while ((q = pide.shift())) { const i = new Image(); i.crossOrigin = "anonymous"; i.src = q.va ? `${l.b}${q.stem}${l.z}` : `/api/juegos/memorama/${encodeURIComponent(q.stem)}`; try { await i.decode(); pinta(q, i); } catch { if (++q.va < 3) { await new Promise((f) => setTimeout(f, 700 * q.va)); pide.push(q); } } } }));
  }
  /** Solo el dibujo de la carta, de la cara para abajo: sin su costo, su código, su texto ni el «SAMPLE» (empieza como a la mitad). */
  function pinta({ name, k, a }, i) { const t = cara(k, a), x = t.image.getContext("2d"), ya = i.naturalWidth === i.naturalHeight, w = i.naturalWidth * (ya ? 1 : 0.5), sx = ya ? 0 : i.naturalWidth * 0.25, sy = ya ? 0 : i.naturalHeight * 0.075; x.imageSmoothingQuality = "high"; x.drawImage(i, sx, sy, w, w, 0, 0, CW, CW); rotulo(x, name); t.needsUpdate = true; cola.push(t); }
  const dorso = lienzo(CW, CH, (x) => {
    x.fillStyle = CREMA; x.fillRect(0, 0, CW, CH); const g = x.createLinearGradient(0, 0, 0, CH); g.addColorStop(0, "#ff8fa5"); g.addColorStop(1, "#e2597a"); x.fillStyle = g; x.beginPath(); x.roundRect(15, 15, CW - 30, CH - 30, 20); x.fill(); x.save(); x.clip(); x.globalAlpha = 0.16; x.fillStyle = "#ffffff"; for (let i = -3; i < 9; i++) for (let j = -1; j < 8; j++) { corazon(x, i * 52 + (j % 2) * 26, j * 48 + 20, 11); x.fill(); } x.restore();
    x.fillStyle = "#4a2415"; for (const y of [15, CH - 41]) x.fillRect(15, y, CW - 30, 26); x.fillStyle = CREMA; for (let i = 0; i < 8; i++) for (const y of [21, CH - 35]) { x.beginPath(); x.roundRect(27 + i * 27.6, y, 15, 14, 3); x.fill(); } // la película
    const cx = CW / 2, cy = CH / 2; corazon(x, cx, cy + 2, 66); x.lineWidth = 15; x.strokeStyle = "#4a2415"; x.stroke(); x.fillStyle = "#6a3820"; x.fill(); x.fillStyle = "#ffffff26"; x.beginPath(); x.ellipse(cx - 34, cy - 30, 20, 12, -0.6, 0, 7); x.fill(); // un chocolate con su ojo
    x.beginPath(); x.moveTo(cx - 43, cy); x.quadraticCurveTo(cx, cy - 46, cx + 43, cy); x.quadraticCurveTo(cx, cy + 46, cx - 43, cy); x.lineWidth = 9; x.strokeStyle = INK; x.stroke(); x.fillStyle = "#fff6e6"; x.fill(); x.fillStyle = "#e08a2c"; x.beginPath(); x.arc(cx, cy, 19, 0, 7); x.fill(); x.fillStyle = INK; x.beginPath(); x.arc(cx, cy, 10, 0, 7); x.fill(); x.fillStyle = "#ffffff"; x.beginPath(); x.arc(cx + 6, cy - 7, 5, 0, 7); x.fill();
  });

  // ---------- Las cartas ----------
  const gFrente = plana(1, ALTO, 0.09), gCanto = new THREE.ExtrudeGeometry(redondo(1, ALTO, 0.09), { depth: 0.05, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.025), gMarco = plana(1.14, ALTO + 0.14, 0.14), gTinta = plana(1.2, ALTO + 0.2, 0.17), dorsoM = new THREE.MeshBasicMaterial({ map: dorso }), cantoM = new THREE.MeshBasicMaterial({ color: CREMA }), negroM = new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide });
  /** `g` se mueve · `gira` se voltea: de frente el dorso; por atrás, el dibujo. */
  const cartas = many(42, () => {
    const g = new THREE.Group(), gira = new THREE.Group(); g.add(gira); scene.add(g); g.visible = false; gira.add(new THREE.Mesh(gCanto, cantoM)); const d = new THREE.Mesh(gFrente, dorsoM); d.position.z = 0.03; gira.add(d); const f = new THREE.Mesh(gFrente, new THREE.MeshBasicMaterial({ map: dorso })); f.rotation.y = PI; f.position.z = -0.03; gira.add(f);
    const marco = new THREE.Mesh(gMarco, new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide })), tinta = new THREE.Mesh(gTinta, negroM); marco.position.z = -0.005; tinta.position.z = -0.02; marco.visible = false; gira.add(marco, tinta); return { g, gira, f, marco, tinta, key: "" };
  });
  const viste = (m, k, a) => { const key = `${k}.${a}`; if (m.key === key) return; m.key = key; m.f.material.map = cara(k, a); };

  // ---------- La barra de chocolate ----------
  const barra = new THREE.Group(); scene.add(barra); let cuadros = null, hecha = ""; const bombones = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 18, 12).scale(1, 1, 0.5), toon("#ffffff"), 42), bombonB = new THREE.InstancedMesh(new THREE.SphereGeometry(0.235, 18, 12).scale(1, 1, 0.4), new THREE.MeshBasicMaterial({ color: INK }), 42); bombones.frustumCulled = bombonB.frustumCulled = false; scene.add(bombonB, bombones); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), cero = new THREE.Matrix4().makeScale(0, 0, 0), tono = new THREE.Color(); for (let i = 0; i < 42; i++) bombones.setColorAt(i, tono.set("#ffffff"));
  /** `p` = el plano de motor: { cols, filas, s (ancho de carta), pasoX, pasoY, x, y, w, h }. Se rehace solo si cambió. */
  function arma(p, sitio, n) {
    const key = [p.cols, p.filas, p.s, p.w, p.h, p.y, n].map((q) => (+q).toFixed(3)).join(); if (key === hecha) return; hecha = key; barra.traverse((o) => o.geometry && !o.isInstancedMesh && o.geometry.dispose()); barra.clear(); barra.position.set(0, p.y, 0);
    const g = new THREE.ExtrudeGeometry(redondo(p.w, p.h, 0.3), { depth: 0.36, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 3, curveSegments: 8 }).translate(0, 0, -0.62); pon(barra, g, "#54291a"); pon(barra, new THREE.ShapeGeometry(redondo(p.w + 0.36, p.h + 0.36, 0.42), 10).translate(0, 0, -0.66), negroM);
    const c = new THREE.ExtrudeGeometry(redondo(p.pasoX * 0.9, p.pasoY * 0.92, 0.1), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.035, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, -0.2); cuadros = junta(many(n, (i) => { const [x, y] = sitio(i); return c.clone().translate(x, y - p.y, 0); })); pon(barra, cuadros, "#7c4428");
    // La envoltura: abajo, rota en picos; papel dorado y papel rosa con corazones.
    const pico = (y0, alto, z, lado) => { const S = new THREE.Shape(), W = p.w / 2 + 0.2, N = Math.max(7, Math.round(p.w / 0.55)); S.moveTo(-W, -p.h / 2 - 0.2); S.lineTo(W, -p.h / 2 - 0.2); S.lineTo(W, -p.h / 2 + y0); for (let i = 1; i <= N; i++) S.lineTo(W - ((i - 0.5) / N) * 2 * W, -p.h / 2 + y0 + (i % 2 ? alto : alto * 0.45)), S.lineTo(W - (i / N) * 2 * W, -p.h / 2 + y0 + (i % 2 ? 0 : alto * 0.15)); S.closePath(); return new THREE.ExtrudeGeometry(S, { depth: lado, bevelEnabled: false }).translate(0, 0, z); };
    pon(barra, pico(0.02, 0.16, -0.74, 0.62), ORO, 0.035); pon(barra, pico(-0.1, 0.08, -0.78, 0.72), "#ff8fa5", 0.035);
  }
  /** Donde ya se llevaron la carta queda un bombón del color de quien se la llevó. */
  function bombon(i, at, s, color) { if (i >= 42) return; if (!color) { bombones.setMatrixAt(i, cero); bombonB.setMatrixAt(i, cero); } else { M.compose(at, Q, tmp.setScalar(s)); bombones.setMatrixAt(i, M); bombones.setColorAt(i, tono.set(color)); M.compose(tmp2.copy(at).setZ(at.z - 0.03), Q, tmp); bombonB.setMatrixAt(i, M); } bombones.instanceMatrix.needsUpdate = bombonB.instanceMatrix.needsUpdate = true; bombones.instanceColor.needsUpdate = true; } const tmp = V(), tmp2 = V();
  const gradas = new THREE.Group(); scene.add(gradas);
  /** Los escalones donde se para la gente de atrás: [x, y, z, ancho]. */
  function escalones(l) { gradas.clear(); for (const [x, y, z, w] of l) { const g = new THREE.Group(); g.position.set(x, 0, z); pon(g, caja(w, y, 1.3, 0, y / 2, 0), "#8a4d30", 0.04); pon(g, caja(w + 0.14, 0.16, 1.44, 0, y - 0.05, 0), CREMA, 0.03); gradas.add(g); } }

  // ---------- Las tiras de película ----------
  const peli = lienzo(64, 64, (x) => { x.fillStyle = "#2b1620"; x.fillRect(0, 0, 64, 64); x.fillStyle = "#ffe6b0"; x.beginPath(); x.roundRect(6, 16, 52, 32, 4); x.fill(); x.fillStyle = "#ffffff"; for (const y of [3, 53]) for (const q of [5, 26, 47]) { x.beginPath(); x.roundRect(q, y, 11, 8, 2); x.fill(); } }); peli.wrapS = THREE.RepeatWrapping;
  const NT = 26, tiras = many(4, () => { const g = new THREE.BufferGeometry(), idx = []; g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((NT + 1) * 6), 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((NT + 1) * 4), 2)); for (let i = 0; i < NT; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: peli, side: THREE.DoubleSide, transparent: true })); m.frustumCulled = false; m.visible = false; m.renderOrder = 3; scene.add(m); return m; });
  /** El camino de `a` a `b`: se sale hacia la cámara y se abre a un lado, para que dos que se cruzan no se encimen. */
  const camino = (a, b, k, out, abre = 0.3) => { const dx = b.x - a.x, dy = b.y - a.y, q = Math.sin(k * PI); return out.set(a.x + dx * k - dy * abre * q, a.y + dy * k + dx * abre * q, a.z + 0.25 + q * 1.1); };
  const p0 = V(), p1 = V(); function tira(i, a, b, hasta, alpha, ancho, ms) {
    const m = tiras[i]; if (!m) return; m.visible = alpha > 0; if (!m.visible) return; m.material.opacity = alpha; const P = m.geometry.attributes.position, U = m.geometry.attributes.uv; let largo = 0; for (let j = 0; j <= NT; j++) { const k = (j / NT) * hasta; camino(a, b, k, p0); camino(a, b, Math.min(1, k + 0.02), p1); if (k + 0.02 > 1) { camino(a, b, k - 0.02, p1); p1.sub(p0).negate().add(p0); } const tx = p1.x - p0.x, ty = p1.y - p0.y, l = Math.hypot(tx, ty) || 1, nx = (-ty / l) * ancho, ny = (tx / l) * ancho; if (j) largo += Math.hypot(p0.x - tira.x, p0.y - tira.y); tira.x = p0.x; tira.y = p0.y; P.setXYZ(j * 2, p0.x + nx, p0.y + ny, p0.z - 0.25); P.setXYZ(j * 2 + 1, p0.x - nx, p0.y - ny, p0.z - 0.25); const u = largo / (ancho * 2) - ms / 260; U.setXY(j * 2, u, 1); U.setXY(j * 2 + 1, u, 0); } P.needsUpdate = U.needsUpdate = true;
  }

  function mueve(dt) {
    if (cola.length) renderer.initTexture(cola.shift()); // de una en una: nada se traba
    for (const q of sprites) if (q.visible) { const u = q.userData; if ((u.vida -= dt) <= 0) { q.visible = false; continue; } const z = 1 - u.vida / u.todo, t = u.de + (u.a - u.de) * (1 - (1 - z) ** 3); q.scale.set(t, t, 1); q.material.rotation += u.gira * dt; q.material.opacity = u.alpha * (z < 0.5 ? 1 : 1 - (z - 0.5) / 0.5); if (u.v) { u.v.y -= u.cae * dt; q.position.addScaledVector(u.v, dt); } }
  }
  const limpia = () => { for (const s of sprites) s.visible = false; flecha.visible = luz.visible = false; for (const t of tiras) t.visible = false; };
  /** Las manos de Pudding, agarradas de la orilla de arriba. */
  const manos = [-1, 1].map((k) => { const g = new THREE.Group(); pon(g, junta([bola(0.2, 0, 0, 0, 18), ...[-0.13, 0, 0.13].map((x) => new THREE.CapsuleGeometry(0.066, 0.13, 4, 10).translate(x, -0.13, 0.1))]), "#ffffff", 0.03); g.rotation.z = k * 0.12; g.visible = false; scene.add(g); return g; });
  return { manos, corazon: fuente.getObjectByName("corazon"), dibujos: arte, mueve, limpia, cartas, viste, cara, baraja, arma, bombon, bombones, bombonB, barra, gradas, escalones, tira, tiras, camino, flecha, luz, sombra, dibujo, lanza, brillos, pon, cyl, isla, get lote() { return lote; } };
}
