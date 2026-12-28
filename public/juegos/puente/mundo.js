// «El puente Bari Bari»: todo lo que se ve menos la gente, hecho con código. En lo alto de Dressrosa, al atardecer: dos riscos llenos de girasoles, el castillo
// del rey del otro lado, el valle con su pueblo y su río allá abajo y, en medio, el puente que hace Bartolomeo con sus barreras de cristal.
import * as THREE from "three";
import { calm } from "../motor/escena.js";

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), azar = (a) => (Math.random() - 0.5) * 2 * a, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
let seedR = 91; const rnd = () => ((seedR = (seedR * 16807) % 2147483647) / 2147483647), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
/** Medidas del puente: cada cuánto va una fila, a cuánto del centro va cada barrera y de qué tamaño es. */
export const LARGO = 1.9, LADO = 1.02, ANCHO = 1.84, FONDO = 1.52, SALIDA = 2.1;
export const zFila = (f) => -(f + 1) * LARGO, zMeta = (filas) => -(filas + 1) * LARGO - 1.3;
const INK = "#1a1030", CIAN = "#4ff0dc", ORO = "#ffc93c";

function junta(list) {
  const pos = [], nor = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); return g;
}
function lienzo(w, h, draw) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const caja = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), cyl = (a, b, h, x, y, z, n = 18) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z), bola = (r, x, y, z, n = 14) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7)).translate(x, y, z);
const RUIDO = `float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}float fb(vec2 p){return no(p)*.55+no(p*2.1+3.)*.3+no(p*4.3+7.)*.15;}`, FIN = "\n#include <colorspace_fragment>\n}";
const rect = (w, h, r, P = THREE.Shape) => { const q = new P(), x = -w / 2, y = -h / 2; q.moveTo(x + r, y); q.lineTo(x + w - r, y); q.quadraticCurveTo(x + w, y, x + w, y + r); q.lineTo(x + w, y + h - r); q.quadraticCurveTo(x + w, y + h, x + w - r, y + h); q.lineTo(x + r, y + h); q.quadraticCurveTo(x, y + h, x, y + h - r); q.lineTo(x, y + r); q.quadraticCurveTo(x, y, x + r, y); return q; };

export function crearMundo(stage) {
  const { scene, grad, time, brillos } = stage, toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...o });
  const ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }), lines = new Map();
  const contorno = (w) => { if (!lines.has(w)) { const m = ink.clone(); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normal * ${w.toFixed(3)};`); }; m.customProgramCacheKey = () => `p${w}`; lines.set(w, m); } return lines.get(w); };
  const pon = (to, geo, mat, line = 0) => { const m = new THREE.Mesh(geo, typeof mat === "string" ? toon(mat) : mat); to.add(m); if (line) m.add(new THREE.Mesh(geo, contorno(line))); return m; };

  // ---------- Atardecer ----------
  let sun, sea, sky, hemi; scene.traverse((o) => { if (o.isDirectionalLight) sun = o; if (o.isHemisphereLight) hemi = o; if (o.geometry?.parameters?.width === 560) sea = o; if (o.geometry?.parameters?.radius === 300) sky = o; });
  hemi.color.set("#fff2ea"); hemi.groundColor.set("#b48fc4"); hemi.intensity = 2.15; sun.color.set("#ffe2b0"); sun.intensity = 2; sun.position.set(6, 9, 7); scene.remove(sea); sea.geometry.dispose();
  sky.material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: time }, vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t;varying vec3 d;${RUIDO}
    void main(){vec3 e=normalize(d);float y=e.y,az=atan(e.x,-e.z);vec3 c=mix(vec3(1.,.86,.55),vec3(1.,.64,.52),smoothstep(-.02,.09,y));c=mix(c,vec3(.86,.50,.70),smoothstep(.06,.2,y));c=mix(c,vec3(.40,.38,.80),smoothstep(.17,.42,y));c=mix(c,vec3(.16,.22,.58),smoothstep(.4,.95,y));
    vec2 s=vec2(az+.30,y-.075);float r=length(s);c=mix(c,vec3(1.,.97,.78),smoothstep(.052,.047,r));c+=vec3(1.,.62,.25)*exp(-r*7.)*.55;
    vec2 u=vec2(az*3.2+t*.008,y*13.);float n=fb(u),n2=fb(u+vec2(-.12,.4)),k=smoothstep(.5,.58,n)*smoothstep(-.01,.07,y)*smoothstep(.75,.3,y);vec3 q=mix(vec3(.80,.50,.72),vec3(1.,.90,.80),smoothstep(-.02,.13,n-n2));c=mix(c,q,k*.9);gl_FragColor=vec4(c,1.);${FIN}` });

  // ---------- El valle, muy abajo ----------
  const ABAJO = -21;
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(420, 330, 1, 1).rotateX(-PI / 2).translate(0, ABAJO, -115), new THREE.ShaderMaterial({ uniforms: { t: time }, vertexShader: "varying vec2 p;varying float q;void main(){p=position.xz;vec4 m=modelViewMatrix*vec4(position,1.);q=-m.z;gl_Position=projectionMatrix*m;}", fragmentShader: `uniform float t;varying vec2 p;varying float q;${RUIDO}
    void main(){float n=fb(p*.055),m=fb(p*.021+7.);vec3 c=mix(vec3(.26,.50,.42),vec3(.42,.66,.40),smoothstep(.42,.46,n));c=mix(c,vec3(.55,.74,.42),smoothstep(.60,.64,n)*.8);
    float g=smoothstep(.55,.57,m);vec2 w=p*1.15;vec2 i=floor(w),f=fract(w)-.5;f+=(vec2(h2(i),h2(i+9.))-.5)*.5;float fl=smoothstep(.36,.30,length(f));c=mix(c,mix(vec3(.50,.62,.26),vec3(1.,.80,.22),fl),g*.92);
    float x=p.x-sin(p.y*.055)*9.-sin(p.y*.021+2.)*15.+3.,a=abs(x);c=mix(c,vec3(.93,.86,.66),smoothstep(5.4,5.0,a));vec3 ag=mix(vec3(.20,.42,.74),vec3(.36,.66,.88),fb(vec2(p.x*.35,p.y*.12-t*.5)));ag=mix(ag,vec3(1.,.95,.86),smoothstep(.90,.97,sin(p.y*1.3+sin(p.x*1.1)*1.3+t*1.6))*.55);c=mix(c,ag,smoothstep(4.4,4.1,a));
    c=mix(c,c*vec3(.66,.60,.86),smoothstep(.45,.6,fb(p*.03+vec2(t*.012,0.)))*.55);c=mix(c,vec3(.62,.52,.80),.20);c=mix(c,vec3(1.,.74,.60),smoothstep(55.,230.,q));gl_FragColor=vec4(c,1.);${FIN}` })));
  const rio = (z) => Math.sin(z * 0.055) * 9 + Math.sin(z * 0.021 + 2) * 15 - 3, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = V(), p4 = V(), YY = V(0, 1);
  const brota = (geo, mats, list, line) => { const l = [toon(mats)], out = l.map((m) => new THREE.InstancedMesh(geo, m, list.length)); if (line) out.push(new THREE.InstancedMesh(geo, contorno(line), list.length)); for (const o of out) { list.forEach((e, i) => { m4.compose(p4.set(e.x, e.y, e.z), q4.setFromAxisAngle(YY, e.r ?? 0), s4.set(e.s, e.s * (e.h ?? 1), e.s)); o.setMatrixAt(i, m4); if (e.c && o === out[0]) o.setColorAt(i, new THREE.Color(e.c)); }); o.frustumCulled = false; scene.add(o); } return out; };
  const casas = many(120, () => { let x, z; do { z = 16 - rnd() * 130; x = (rnd() - 0.5) * 80; } while (Math.abs(x - rio(z)) < 7.5); return { x, z, y: ABAJO, r: rnd() * 0.5 + (rnd() < 0.5 ? 0 : PI / 2), s: 1 + rnd() * 0.8, h: 0.8 + rnd() * 0.9 }; });
  brota(new THREE.BoxGeometry(1.7, 1.5, 1.3).translate(0, 0.75, 0), "#ffffff", casas.map((c, i) => ({ ...c, c: ["#fff3e2", "#ffe2cf", "#f6d8ea", "#ffefc4"][i % 4] })), 0.07); brota(new THREE.ConeGeometry(1.35, 0.95, 4).rotateY(PI / 4).scale(1, 1, 0.8).translate(0, 1.95, 0), "#ffffff", casas.map((c, i) => ({ ...c, c: ["#e8664a", "#d9543f", "#ef8a4c", "#c94a56"][i % 4] })), 0.07);
  const arboles = many(150, () => { let x, z; do { z = 18 - rnd() * 130; x = (rnd() - 0.5) * 90; } while (Math.abs(x - rio(z)) < 6); return { x, z, y: ABAJO + 0.7, s: 0.7 + rnd() * 0.9, c: ["#3f9a5b", "#5bb35a", "#2f8a60"][Math.floor(rnd() * 3)] }; }); brota(new THREE.IcosahedronGeometry(1, 2), "#ffffff", arboles, 0.08);
  // Molinos
  const aspas = []; for (const [x, z, s] of [[-13, -9, 1.5], [15, -22, 1.8], [-17, -40, 1.9], [20, -52, 2.1]]) { const g = new THREE.Group(); g.position.set(x, ABAJO, z); g.scale.setScalar(s); g.rotation.y = x < 0 ? 0.5 : -0.5; scene.add(g); pon(g, cyl(0.75, 1.15, 4, 0, 2, 0, 12), "#fff3e2", 0.05); pon(g, new THREE.ConeGeometry(1.05, 1.1, 12).translate(0, 4.5, 0), "#e8664a", 0.05); const r = new THREE.Group(); r.position.set(0, 3.8, 1); g.add(r); pon(r, junta(many(4, (i) => new THREE.BoxGeometry(0.55, 2.6, 0.06).translate(0.16, 1.55, 0).rotateZ((i / 4) * 2 * PI))), "#ffffff", 0.045); pon(r, bola(0.2, 0, 0, 0.05), "#8a5a34", 0.03); aspas.push(r); }
  // Nubecitas entre el puente y el valle: dan la altura
  const N = 34, copos = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshToonMaterial({ color: "#fffaf6", gradientMap: grad, transparent: true, opacity: 0.8 }), N); copos.frustumCulled = false; scene.add(copos);
  const nubes = many(N, (i) => { const k = i % 2 ? 1 : -1, g = Math.floor(i / 4); return { x: k * (6.5 + ((g * 7.3) % 11)) + (i % 4 > 1 ? 1.7 : 0) * k, y: -11 - ((g * 3.1) % 5) - (i % 4 > 1 ? 0.35 : 0), z: 6 - g * 8.4 + (i % 3), r: 1.2 + rnd() * 0.9 - (i % 4 > 1 ? 0.5 : 0) }; });

  // ---------- Los riscos ----------
  const roca = (w, d, h, col, n = 11) => { const g = new THREE.CylinderGeometry(1, 0.62, h, n, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), top = y > h / 2 - 0.01, k = top ? 1 : 1 + Math.sin(a * 5 + y * 1.7) * 0.05 + Math.sin(a * 9 - y * 2.6) * 0.035; p.setXYZ(i, p.getX(i) * w * k, y, p.getZ(i) * d * k); } const f = g.toNonIndexed(); f.computeVertexNormals(); return new THREE.Mesh(f, toon(col)); };
  /** Una isla de roca con su pasto. `y` = la altura del pasto. */
  function risco(to, x, y, z, w, d, h = 24) {
    const g = new THREE.Group(); g.position.set(x, y, z); to.add(g); const r = roca(w, d, h, "#c98d74"); r.position.y = -h / 2 - 0.3; g.add(r); const b = roca(w * 0.9, d * 0.9, h * 0.8, "#a56d73", 9); b.position.y = -h * 0.55 - 1.5; b.rotation.y = 0.4; b.scale.set(1.08, 1, 1.08); g.add(b);
    pon(g, new THREE.CylinderGeometry(1, 1.02, 0.5, 40).scale(w * 1.04, 1, d * 1.04).translate(0, -0.25, 0), "#74c455", 0.05); pon(g, junta(many(26, (i) => { const a = (i / 26) * 2 * PI; return new THREE.SphereGeometry(0.3 + (i % 3) * 0.08, 10, 8).scale(1, 1.25, 1).translate(Math.cos(a) * w * 1.02, -0.5, Math.sin(a) * d * 1.02); })), "#5fb14c", 0.03); return g;
  }
  // Girasoles
  const petalos = junta([...many(11, (i) => new THREE.SphereGeometry(0.1, 7, 5).scale(1.35, 0.5, 0.3).translate(0.19, 0, 0).rotateZ((i / 11) * 2 * PI))]).rotateX(-0.75).translate(0, 0.62, 0.06), centro = new THREE.SphereGeometry(0.125, 12, 8).scale(1, 1, 0.45).rotateX(-0.75).translate(0, 0.645, 0.095), tallo = junta([cyl(0.025, 0.03, 0.6, 0, 0.3, 0, 6), new THREE.SphereGeometry(0.09, 7, 5).scale(1.5, 0.35, 0.7).translate(0.12, 0.28, 0), new THREE.SphereGeometry(0.09, 7, 5).scale(1.5, 0.35, 0.7).translate(-0.12, 0.2, 0)]);
  const flores = []; const siembra = (n, f) => { for (let i = 0; i < n; i++) { const e = f(); if (e) flores.push({ r: azar(0.35), s: 0.8 + rnd() * 0.45, ...e }); } };

  // El de este lado
  const aqui = risco(scene, 0, -0.62, SALIDA + 4.7, 5.6, 4.1); siembra(74, () => { const a = rnd() * 2 * PI, k = 0.5 + rnd() * 0.46, x = Math.cos(a) * 5.4 * k, z = Math.sin(a) * 3.9 * k; return Math.abs(x) < 2.5 && z < 1.6 ? null : { x, y: -0.62, z: SALIDA + 4.7 + z }; });
  pon(aqui, junta(many(5, (i) => new THREE.CylinderGeometry(0.42, 0.46, 0.12, 9).translate((i % 2 ? 0.35 : -0.35), 0.03, -3.3 + i * 0.95))), "#e8d9c4", 0.025);
  // El de allá: se mueve según lo largo del puente
  const alla = new THREE.Group(); scene.add(alla); risco(alla, 0, -0.06, -3.4, 6.4, 5); const lejos = risco(alla, 0, 2.2, -15, 9, 6.5, 26); siembra(0, () => null);
  const metaFlores = many(80, () => { const a = rnd() * 2 * PI, k = 0.45 + rnd() * 0.5, x = Math.cos(a) * 6.2 * k, z = Math.sin(a) * 4.8 * k; return Math.abs(x) < 2.7 && z > -1.5 ? null : { x, y: -0.06, z: z - 3.4, r: azar(0.35), s: 0.8 + rnd() * 0.45 }; }).filter(Boolean);
  const flor = (list, to) => { for (const [geo, c, l] of [[tallo, "#4f9a3c", 0], [petalos, "#ffcf2e", 0.014], [centro, "#7a4322", 0]]) for (const o of brota(geo, c, list, l)) to.add(o); }; flor(flores, scene); flor(metaFlores, alla);
  // El arco de la meta
  const arco = new THREE.Group(); arco.position.set(0, -0.06, -0.6); alla.add(arco); for (const s of [-1, 1]) { pon(arco, junta([cyl(0.3, 0.36, 3.1, s * 2.55, 1.55, 0, 18), cyl(0.46, 0.5, 0.3, s * 2.55, 0.15, 0, 18)]), "#fff3e2", 0.04); pon(arco, junta([cyl(0.42, 0.34, 0.26, s * 2.55, 3.18, 0, 18), new THREE.TorusGeometry(0.33, 0.05, 8, 24).rotateX(PI / 2).translate(s * 2.55, 0.7, 0), bola(0.3, s * 2.55, 3.55, 0, 18)]), ORO, 0.034); }
  const letrero = lienzo(1024, 256, (x) => { x.fillStyle = "#12b39a"; x.fillRect(0, 0, 1024, 256); x.fillStyle = "#0d9180"; for (let i = 0; i < 22; i++) { x.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * 2 * PI; x.lineTo(50 + (i % 11) * 95 + Math.cos(a) * 40, 60 + Math.floor(i / 11) * 140 + (i % 2) * 40 + Math.sin(a) * 40); } x.closePath(); x.fill(); } x.font = '400 190px "Lilita One", sans-serif'; x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round"; x.lineWidth = 34; x.strokeStyle = INK; x.strokeText("META", 512, 138); x.fillStyle = "#ffe25a"; x.fillText("META", 512, 138); });
  pon(arco, caja(5.3, 1.24, 0.22, 0, 3.55, 0), ORO, 0.045); const cartel = new THREE.Mesh(new THREE.PlaneGeometry(5.02, 1), new THREE.MeshBasicMaterial({ map: letrero })); cartel.position.set(0, 3.55, 0.118); arco.add(cartel);
  const banderas = []; for (const s of [-1, 1]) { const m = pon(arco, new THREE.PlaneGeometry(0.95, 0.62, 8, 1).translate(0.475, 0, 0), toon(s < 0 ? "#ff5a5a" : "#3fc864", { side: THREE.DoubleSide })); m.position.set(s * 2.55, 4.45, 0); if (s < 0) m.scale.x = -1; pon(arco, cyl(0.035, 0.035, 1.1, s * 2.55, 4.3, 0, 8), "#8a5a34", 0.018); banderas.push(m); }
  // El castillo del rey, atrás
  const rey = new THREE.Group(); rey.position.set(0, 2.2, -15.5); alla.add(rey); const muro = "#fff0dc", techo = "#e8664a";
  pon(rey, junta([caja(9, 3.2, 3, 0, 1.6, 0), caja(5.4, 3, 2.6, 0, 4.4, -0.2), cyl(1.3, 1.4, 6.4, 0, 6.6, -0.4, 20)]), muro, 0.07); pon(rey, junta([[-4.6, 5.4], [4.6, 5.4], [-2.7, 7.4], [2.7, 7.4]].map(([x, h]) => cyl(0.85, 0.95, h, x, h / 2, 0.5, 18))), "#ffe4cc", 0.06);
  pon(rey, junta([[-4.6, 5.4, 1.2, 2], [4.6, 5.4, 1.2, 2], [-2.7, 7.4, 1.2, 2.2], [2.7, 7.4, 1.2, 2.2], [0, 9.8, 1.75, 3]].map(([x, y, r, h]) => new THREE.ConeGeometry(r, h, 20).translate(x, y + h / 2, x ? 0.5 : -0.4))), techo, 0.06); pon(rey, junta([[-4.6, 7.5], [4.6, 7.5], [-2.7, 9.7], [2.7, 9.7], [0, 12.9]].map(([x, y]) => bola(0.17, x, y, x ? 0.5 : -0.4))), ORO, 0.035);
  pon(rey, junta([...[-3.2, -1.6, 1.6, 3.2].map((x) => new THREE.CapsuleGeometry(0.27, 0.6, 4, 12).translate(x, 1.9, 1.38)), ...[-1.6, 0, 1.6].map((x) => new THREE.CapsuleGeometry(0.24, 0.5, 4, 12).translate(x, 4.6, 1)), ...[-4.6, 4.6].map((x) => new THREE.CapsuleGeometry(0.2, 0.5, 4, 12).translate(x, 4.2, 1.3)), new THREE.CapsuleGeometry(0.3, 0.7, 4, 12).translate(0, 8, 0.75)]), "#5a4a8c"); pon(rey, new THREE.CapsuleGeometry(0.7, 1, 6, 18).translate(0, 0.9, 1.1), "#8a4a34", 0.05);

  // ---------- Las barreras ----------
  const placa = new THREE.ExtrudeGeometry(rect(ANCHO, FONDO, 0.26), { depth: 0.1, bevelEnabled: false, curveSegments: 6 }).rotateX(-PI / 2).translate(0, -0.1, 0), marcoS = rect(ANCHO + 0.1, FONDO + 0.1, 0.3); marcoS.holes.push(rect(ANCHO - 0.16, FONDO - 0.16, 0.2, THREE.Path)); const marcoG = new THREE.ExtrudeGeometry(marcoS, { depth: 0.13, bevelEnabled: false, curveSegments: 6 }).rotateX(-PI / 2).translate(0, -0.115, 0);
  const salidaG = new THREE.ExtrudeGeometry(rect(5.3, 2.3, 0.4), { depth: 0.12, bevelEnabled: false, curveSegments: 8 }).rotateX(-PI / 2).translate(0, -0.12, 0), marcoL = rect(5.42, 2.42, 0.45); marcoL.holes.push(rect(5.16, 2.16, 0.34, THREE.Path)); const salidaM = new THREE.ExtrudeGeometry(marcoL, { depth: 0.15, bevelEnabled: false, curveSegments: 8 }).rotateX(-PI / 2).translate(0, -0.135, 0);
  const vidrio = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: time, prende: { value: 0 }, mal: { value: 0 }, va: { value: 0 }, pisa: { value: 0 }, a: { value: 1 }, s: { value: rnd() * 9 } }, vertexShader: "varying vec3 p;varying vec3 n;void main(){p=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t,prende,mal,va,pisa,a,s;varying vec3 p;varying vec3 n;
    float hex(vec2 q){q.x*=1.1547;q.y+=mod(floor(q.x),2.)*.5;q=abs(fract(q)-.5);return abs(max(q.x*1.5+q.y,q.y*2.)-1.);}
    void main(){vec2 q=p.xz;float h=smoothstep(.10,.03,hex(q*2.5)),b=max(smoothstep(.62,.92,abs(q.x)),smoothstep(.46,.76,abs(q.y)));float w=fract((q.x+q.y*.7)*.24-t*.16+s),br=smoothstep(.0,.03,w)*smoothstep(.13,.10,w)+.6*smoothstep(.16,.18,w)*smoothstep(.22,.20,w);
    vec3 c=mix(vec3(.10,.62,.68),vec3(.36,.95,.90),h*.75+b*.35);float o=.52+h*.28+b*.12+br*.28;c=mix(c,vec3(1.),br*.7);if(n.y<.5){c*=.72;o=.85;}
    vec3 g=mix(vec3(1.,.74,.10),vec3(1.,.97,.60),h*.8+br*.5);c=mix(c,g,prende);o=mix(o,.98,prende);c=mix(c,vec3(.55,1.,.62)+br*.3,pisa*.75);o=mix(o,.95,pisa*.7);
    c=mix(c,vec3(1.,.26,.24)+h*.25,mal);o=mix(o,.9,mal);float f=.5+.5*sin(t*26.);c=mix(c,mix(vec3(1.,.36,.30),vec3(1.),f),va);gl_FragColor=vec4(c,o*a);${FIN}` });
  const barreras = new Map(), MAX = 14;
  function barrera(geo, marco, x, z) { const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); const mat = vidrio(), m = new THREE.Mesh(geo, mat); m.renderOrder = 1; g.add(m); const filo = toon("#25cdbb"); pon(g, marco, filo, 0.032); return { g, mat, u: mat.uniforms, filo, x, z, nace: 1, rota: false, hunde: 0, prende: 0 }; }
  const filoN = new THREE.Color("#25cdbb"), filoP = new THREE.Color("#ffc21f"), filoM = new THREE.Color("#ff4a44"), filoB = new THREE.Color("#5be080");
  for (let f = 0; f < MAX; f++) for (const s of [0, 1]) { const b = barrera(placa, marcoG, s ? LADO : -LADO, zFila(f)); barreras.set(`${f}${s}`, b); }
  const salida = barrera(salidaG, salidaM, 0, 0.55);
  let filas = 10; function largo(n) { filas = n; alla.position.z = zMeta(n); for (const [k, b] of barreras) b.g.visible = Number(k.slice(0, -1)) < n; } largo(10);

  // ---------- Vidrios rotos ----------
  const M = 170, cacho = new THREE.TetrahedronGeometry(1).scale(1, 0.28, 1), vidrios = new THREE.InstancedMesh(cacho, new THREE.MeshToonMaterial({ color: "#ffffff", gradientMap: grad, emissive: "#0a8f86", emissiveIntensity: 0.35, transparent: true, opacity: 0.92 }), M); vidrios.frustumCulled = false; scene.add(vidrios); const roto = many(M, () => ({ v: 0 })); let sig = 0; for (let i = 0; i < M; i++) vidrios.setColorAt(i, new THREE.Color(["#7ff5e6", "#c8fff6", "#3fd8cc", "#ffffff"][i % 4]));
  function quiebra(x, z, n = 26) { for (let i = 0; i < n; i++) { const p = roto[sig++ % M], a = azar(ANCHO / 2), b = azar(FONDO / 2); Object.assign(p, { v: 1.5, x: x + a, y: 0, z: z + b, vx: a * 1.6 + azar(0.8), vy: 1.4 + Math.random() * 2.6, vz: b * 1.6 + azar(0.8), s: 0.1 + Math.random() * 0.2, r: Math.random() * 6, w: azar(9) }); } }

  // ---------- Dibujitos ----------
  const nube = (a, b) => lienzo(160, 160, (x) => { const l = [[80, 86, 44], [46, 96, 28], [114, 98, 29], [60, 60, 30], [102, 60, 31]]; x.fillStyle = INK; for (const [q, c, r] of l) { x.beginPath(); x.arc(q, c, r + 7, 0, 7); x.fill(); } x.fillStyle = b; for (const [q, c, r] of l) { x.beginPath(); x.arc(q, c, r, 0, 7); x.fill(); } x.fillStyle = a; for (const [q, c, r] of l) { x.beginPath(); x.arc(q - 4, c - 8, r * 0.82, 0, 7); x.fill(); } });
  const pico = (x, n, r0, r1, g = 0) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * 2 * PI + g, r = i % 2 ? r1 : r0 * (0.86 + ((i * 7) % 5) * 0.05); x[i ? "lineTo" : "moveTo"](256 + Math.cos(a) * r, 256 + Math.sin(a) * r); } x.closePath(); };
  const arte = { humo: nube("#ffffff", "#e3cfe4"), aro: lienzo(256, 256, (x) => { x.lineWidth = 14; x.strokeStyle = "#fff"; x.beginPath(); x.arc(128, 128, 110, 0, 7); x.stroke(); }), crac: lienzo(512, 512, (x) => { x.lineJoin = "round"; pico(x, 11, 236, 104); x.lineWidth = 18; x.strokeStyle = INK; x.stroke(); x.fillStyle = "#4ff0dc"; x.fill(); pico(x, 11, 180, 78, 0.15); x.fillStyle = "#ffffff"; x.fill(); }) };
  const sprites = many(44, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false })); s.visible = false; scene.add(s); return s; }); let turno = 0;
  function dibujo(name, at, { de = 0.5, a = 1.5, vida = 0.3, giro = Math.random() * 6, gira = 0, color = "#ffffff", v = null, alpha = 1, orden = 5 } = {}) { const s = sprites.find((q) => !q.visible) ?? sprites[turno++ % sprites.length], m = s.material; m.map = arte[name]; m.color.set(color); m.rotation = giro; m.opacity = alpha; m.needsUpdate = true; s.renderOrder = orden; s.position.copy(at); s.scale.setScalar(de); s.visible = true; s.userData = { de, a, vida, todo: vida, gira, v: v?.clone() ?? null, alpha }; }
  const humo = (at, n, { size = 0.8, up = 0.7, spread = 0.7, vida = 0.8, cerca = 0.2, alpha = 0.92 } = {}) => { if (calm) n = Math.ceil(n / 2); for (let i = 0; i < n; i++) dibujo("humo", at.clone().add(V(azar(cerca), azar(cerca * 0.6), azar(cerca))), { de: size * 0.45, a: size * (0.9 + Math.random() * 0.7), vida: vida * (0.6 + Math.random() * 0.7), gira: azar(1.2), v: V(azar(spread), up * (0.4 + Math.random()), azar(spread) * 0.6), alpha }); };
  // La burbuja-barrera que atrapa a quien se cae
  const burbujaG = new THREE.IcosahedronGeometry(1, 5), burbujaM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: time }, vertexShader: "varying vec3 n;varying vec3 v;varying vec3 p;void main(){p=position;vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-m.xyz);gl_Position=projectionMatrix*m;}", fragmentShader: `uniform float t;varying vec3 n;varying vec3 v;varying vec3 p;void main(){float f=pow(1.-abs(dot(n,v)),2.2),l=smoothstep(.90,.93,dot(n,normalize(vec3(-.55,.65,.6))));vec3 c=mix(vec3(.25,.85,.85),vec3(.75,1.,.97),f);gl_FragColor=vec4(mix(c,vec3(1.),l),.14+f*.72+l*.75);${FIN}` });
  const burbuja = () => { const m = new THREE.Mesh(burbujaG, burbujaM); m.renderOrder = 4; m.visible = false; scene.add(m); return m; };

  /**
   * El puente a esta hora. `e` = { nace: 0–1 (se va formando de aquí para allá), prende(f, s) 0–1, mal(f, s), va(f) 0–1 (tiembla, ya se va) | 2 (ya no está),
   * rota(f, s), piso(f, s) = cuántos hay encima }. Lo que se rompe truena una vez, aquí mismo.
   */
  function puente(e, dt) {
    const uno = (b, f, s) => {
      const quiere = clamp(e.nace * (filas + 2.5) - (f + 1)), va = e.va(f), rota = f >= 0 && e.rota(f, s), fuera = rota || va >= 2, u = b.u;
      if (rota && !b.rota && e.vivo) { quiebra(b.x, b.z); dibujo("crac", V(b.x, 0.12, b.z), { de: 0.8, a: 2.9, vida: 0.26 }); brillos(V(b.x, 0.1, b.z), 14, ["#ffffff", "#7ff5e6", "#c8fff6"], { up: 3.2, spread: 3, size: 0.3, life: 0.7 }); }
      if (!rota && va >= 2 && !b.ido && e.vivo && b.nace > 0.5) brillos(V(b.x, 0, b.z), 10, ["#ffffff", "#7ff5e6"], { up: 1.6, spread: 2, size: 0.26, life: 0.6 });
      b.rota = rota; b.ido = va >= 2; b.nace += ((fuera ? 0 : quiere) - b.nace) * (fuera ? 1 : Math.min(1, dt * 12)); if (!e.vivo) b.nace = fuera ? 0 : quiere;
      const k = b.nace; b.g.visible = f < filas && k > 0.02; if (!b.g.visible) return; const p = f < 0 ? 0 : e.prende(f, s), m = f < 0 ? 0 : e.mal(f, s), n = e.piso(f, s); b.hunde += ((n ? 0.07 : 0) - b.hunde) * Math.min(1, dt * 16); b.pisa = (b.pisa ?? 0) + ((n && f >= 0 ? 1 : 0) - (b.pisa ?? 0)) * Math.min(1, dt * 12); b.prende += (p - b.prende) * Math.min(1, dt * 26);
      const w = va > 0 ? va : 0; b.g.position.set(b.x + azar(0.035) * w * (calm ? 0 : 1), -b.hunde + b.prende * 0.1 + (1 - k) * -0.9, b.z); b.g.scale.setScalar(0.35 + 0.65 * k * (2 - k)); u.a.value = k; u.prende.value = b.prende; u.mal.value = m; u.va.value = w; u.pisa.value = b.pisa * (1 - w);
      b.filo.color.copy(filoN).lerp(filoP, b.prende).lerp(filoB, b.pisa * 0.8 * (1 - b.prende)).lerp(filoM, Math.max(m, w));
    };
    uno(salida, -1, 0); for (const [k, b] of barreras) { const f = Number(k.slice(0, -1)); if (f < filas) uno(b, f, Number(k.slice(-1))); }
  }
  function mueve(dt, ms) {
    const s = ms / 1000; for (const a of aspas) a.rotation.z += dt * 0.7;
    nubes.forEach((n, i) => { const x = n.x + Math.sin(s * 0.12 + i * 0.25) * 0.8; m4.compose(p4.set(x, n.y + Math.sin(s * 0.4 + i) * 0.1, n.z), q4.identity(), s4.set(n.r * 1.35, n.r * 0.62, n.r)); copos.setMatrixAt(i, m4); }); copos.instanceMatrix.needsUpdate = true;
    for (const b of banderas) { const p = b.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 5 - s * 6) * 0.1 * p.getX(i)); p.needsUpdate = true; }
    roto.forEach((p, i) => { if (p.v > 0) { p.v -= dt; p.vy -= 13 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.w * dt; } const k = p.v > 0 ? p.s * Math.min(1, p.v * 2) : 0; m4.compose(p4.set(p.x || 0, p.y || -50, p.z || 0), q4.setFromAxisAngle(s4.set(0.5, 0.6, 0.62), p.r || 0), s4.set(k, k, k)); vidrios.setMatrixAt(i, m4); }); vidrios.instanceMatrix.needsUpdate = true;
    for (const q of sprites) if (q.visible) { const u = q.userData; if ((u.vida -= dt) <= 0) { q.visible = false; continue; } const z = 1 - u.vida / u.todo; q.scale.setScalar(u.de + (u.a - u.de) * (1 - (1 - z) ** 3)); q.material.rotation += u.gira * dt; q.material.opacity = u.alpha * (z < 0.5 ? 1 : 1 - (z - 0.5) / 0.5); if (u.v) q.position.addScaledVector(u.v, dt); }
  }
  return { mueve, puente, largo, quiebra, dibujo, humo, burbuja, alla, arco, aqui, get zMeta() { return zMeta(filas); } };
}
