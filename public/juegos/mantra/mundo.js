// «El Mantra de Enel»: todo lo que se ve menos la gente, hecho con código. La cubierta del Arca Maxim, de oro, volando sobre un mar de nubes en plena
// tormenta: hélices que giran, remos como alas, el ídolo dorado en la proa y, en medio, el marco del trueno donde sale la carta tapada por la nube.
import * as THREE from "three";
import { calm } from "../motor/escena.js";

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), azar = (a) => (Math.random() - 0.5) * 2 * a, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
let seedR = 47; const rnd = () => ((seedR = (seedR * 16807) % 2147483647) / 2147483647), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
/** Dónde está el marco y de qué tamaño es el dibujo. */
export const MARCO = { y: 3.52, z: -0.9, w: 5.2, h: 3.04 };
const ORO = "#ffc436", ORO2 = "#e39a22", MADERA = "#b0713a", CREMA = "#fff0c8", INK = "#170f24";

function junta(list) {
  const pos = [], nor = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); return g;
}
function lienzo(w, h, draw) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const caja = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), cyl = (a, b, h, x, y, z, n = 18) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z), bola = (r, x, y, z, n = 14) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7)).translate(x, y, z);
/** El tomoe de los tambores: tres comas. */
const tomoe = (r, x, y, z) => many(3, (n) => many(12, (i) => { const k = i / 11, b = (n / 3) * 2 * PI - k * 2.05, d = r * (0.42 + k * 0.36); return new THREE.CircleGeometry(r * 0.27 * (1 - k) ** 0.75 + 0.004, 12).translate(x + Math.cos(b) * d, y + Math.sin(b) * d, z + n * 0.001); })).flat();
const RUIDO = `float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}float fb(vec2 p){return no(p)*.55+no(p*2.1+3.)*.3+no(p*4.3+7.)*.15;}`, FIN = "\n#include <colorspace_fragment>\n}";

export function crearMundo(stage) {
  const { scene, camera, grad, time } = stage, toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...o });
  const ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }), lines = new Map();
  const contorno = (w) => { if (!lines.has(w)) { const m = ink.clone(); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normal * ${w.toFixed(3)};`); }; m.customProgramCacheKey = () => `m${w}`; lines.set(w, m); } return lines.get(w); };
  const pon = (to, geo, mat, line = 0) => { const m = new THREE.Mesh(geo, typeof mat === "string" ? toon(mat) : mat); to.add(m); if (line) m.add(new THREE.Mesh(geo, contorno(line))); return m; };

  // ---------- Luz de tormenta ----------
  let sun, sea, sky, hemi; scene.traverse((o) => { if (o.isDirectionalLight) sun = o; if (o.isHemisphereLight) hemi = o; if (o.geometry?.parameters?.width === 560) sea = o; if (o.geometry?.parameters?.radius === 300) sky = o; });
  const HEMI = 1.95, SOL = 1.9; hemi.color.set("#e6dcff"); hemi.groundColor.set("#a07c98"); hemi.intensity = HEMI; sun.color.set("#ffe9c4"); sun.intensity = SOL; sun.position.set(3, 8, 9); scene.remove(sea); sea.geometry.dispose();
  const uRayo = { value: 0 }, uGiro = { value: 0 };
  sky.material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: time, uRayo, uGiro }, vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t,uRayo,uGiro;varying vec3 d;${RUIDO}
    void main(){vec3 e=normalize(d);float y=e.y,az=atan(e.x,-e.z);
    vec3 c=mix(vec3(1.,.70,.34),vec3(.80,.34,.46),smoothstep(-.10,.03,y));c=mix(c,vec3(.30,.16,.52),smoothstep(.0,.13,y));c=mix(c,vec3(.10,.07,.30),smoothstep(.10,.36,y));c=mix(c,vec3(.035,.03,.14),smoothstep(.35,.9,y));
    vec2 u=vec2(az*2.2+t*.012,y*6.5-t*.004);float n=fb(u),n2=fb(u+vec2(.10,.35)),k=smoothstep(.44,.54,n)*smoothstep(-.02,.09,y);
    vec3 nube=mix(vec3(.12,.08,.29),vec3(.36,.24,.58),smoothstep(.0,.16,n-n2+.06));nube=mix(nube,vec3(.95,.52,.42),smoothstep(.16,.0,y)*.6);c=mix(c,nube,k*.92);c*=mix(1.,.72,smoothstep(.02,.4,y));
    float f=uRayo*(.35+.65*smoothstep(.35,.75,fb(u*.6+uGiro)));c+=f*vec3(.62,.66,1.)*(.4+.6*k);gl_FragColor=vec4(c,1.);${FIN}` });

  // ---------- Mar de nubes ----------
  const mar = new THREE.Mesh(new THREE.PlaneGeometry(420, 260).rotateX(-PI / 2).translate(0, -8.4, -70), new THREE.ShaderMaterial({ uniforms: { t: time, uRayo }, vertexShader: "varying vec2 p;varying float q;void main(){p=position.xz;vec4 m=modelViewMatrix*vec4(position,1.);q=-m.z;gl_Position=projectionMatrix*m;}", fragmentShader: `uniform float t,uRayo;varying vec2 p;varying float q;${RUIDO}void main(){vec2 u=p*.085+vec2(0.,t*.05);float n=fb(u),m=fb(u+vec2(.0,.18));vec3 c=mix(vec3(.36,.25,.58),vec3(.82,.66,.82),smoothstep(.3,.7,n));c=mix(c,vec3(1.,.84,.70),smoothstep(.02,.12,n-m));c=mix(c,vec3(1.,.72,.42),smoothstep(35.,190.,q));c+=uRayo*.18;gl_FragColor=vec4(c,1.);${FIN}` })); scene.add(mar);
  const N = 90, copos = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), toon("#ffffff"), N), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = V(), p4 = V(); copos.frustumCulled = false; scene.add(copos);
  const nubes = many(N, (i) => { const lado = i % 2 ? 1 : -1, cerca = i < 54; return { x: lado * (cerca ? 5.5 + rnd() * 10 : 14 + rnd() * 26), y: cerca ? -7.6 - rnd() * 1.4 : -7.2 - rnd() * 2, z: -42 + rnd() * 52, r: cerca ? 1.5 + rnd() * 1.9 : 3 + rnd() * 4.5, a: 0.5 + rnd() * 0.3 }; });
  for (let i = 0; i < N; i++) copos.setColorAt(i, new THREE.Color(["#e9d6f2", "#cdb8e6", "#f6d8cf", "#b7a3dc"][i % 4]));

  // ---------- El Arca ----------
  const arca = new THREE.Group(); scene.add(arca);
  const tablas = lienzo(1024, 1024, (g, w, h) => { g.fillStyle = "#c98645"; g.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { const x = i * 64; g.fillStyle = ["#d3914d", "#c5813f", "#cd8a47", "#bb7838"][i % 4]; g.fillRect(x, 0, 64, h); g.fillStyle = "#7c4522"; g.fillRect(x, 0, 5, h); for (let j = 0; j < 3; j++) { const y = ((i * 397 + j * 341) % 1024) | 0; g.fillRect(x, y, 64, 5); g.fillStyle = "#ffd36a"; for (const d of [-14, 16]) { g.beginPath(); g.arc(x + 20, y + d, 4, 0, 7); g.arc(x + 48, y + d, 4, 0, 7); g.fill(); } g.fillStyle = "#7c4522"; } } });
  tablas.wrapS = tablas.wrapT = THREE.RepeatWrapping; tablas.repeat.set(1.6, 1.2);
  const cubierta = new THREE.Mesh(new THREE.PlaneGeometry(15, 10.4).rotateX(-PI / 2).translate(0, 0, -1.9), toon("#ffffff", { map: tablas })); arca.add(cubierta);
  // El círculo del trueno, bajo los pies de la gente
  pon(arca, new THREE.RingGeometry(2.72, 2.9, 64).rotateX(-PI / 2).scale(1.12, 1, 0.42).translate(0, 0.012, 1.45), new THREE.MeshBasicMaterial({ color: "#ffd45e" }));
  // Casco: de frente es una quilla ancha con franjas de oro
  const casco = new THREE.CylinderGeometry(7.75, 3.4, 5.6, 40, 6, false).translate(0, -2.86, 0), cp = casco.attributes.position; for (let i = 0; i < cp.count; i++) cp.setZ(i, cp.getZ(i) * 0.74 - 1.7); casco.computeVertexNormals(); pon(arca, casco, MADERA, 0.07);
  for (const [y, r, h] of [[-0.12, 7.86, 0.5], [-1.5, 6.98, 0.24], [-3, 5.8, 0.24]]) pon(arca, new THREE.CylinderGeometry(r, r - h * 0.35, h, 48, 1, true).scale(1, 1, 0.74).translate(0, y, -1.7), toon(ORO, { side: THREE.DoubleSide }), 0.05);
  // Barandal
  const palos = many(34, (i) => { const a = PI * 0.29 + (i / 33) * PI * 1.42 + PI / 2; return [Math.cos(a) * 7.5, Math.sin(a) * 7.5 * 0.74 - 1.7]; }); pon(arca, junta(palos.map(([x, z]) => cyl(0.06, 0.09, 0.72, x, 0.36, z, 8))), ORO, 0.026);
  pon(arca, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(palos.map(([x, z]) => V(x, 0.76, z))), 90, 0.085, 8), ORO, 0.03);
  // El ídolo de la proa: la cara dorada que sonríe
  const cara = new THREE.Group(); cara.position.set(0, -2.75, 4.05); cara.rotation.x = 0.06; arca.add(cara);
  pon(cara, new THREE.SphereGeometry(1.72, 40, 28).scale(1, 1.06, 0.55), ORO, 0.07); pon(cara, new THREE.TorusGeometry(1.78, 0.17, 12, 48).scale(1, 1.06, 1), ORO2, 0.05);
  pon(cara, junta(many(16, (i) => { const a = (i / 16) * 2 * PI; return new THREE.ConeGeometry(0.2, 0.62, 4).rotateZ(a - PI / 2).translate(Math.cos(a) * 2.2, Math.sin(a) * 2.32, -0.05); })), ORO, 0.045);
  pon(cara, junta([-1, 1].flatMap((s) => [new THREE.TorusGeometry(0.36, 0.06, 8, 20, PI).rotateZ(PI).translate(s * 0.62, 0.38, 0.86), new THREE.TorusGeometry(0.44, 0.075, 8, 20, PI * 0.8).rotateZ(PI * 0.1).translate(s * 0.62, 0.56, 0.8)])), "#6b3a16"); pon(cara, new THREE.ConeGeometry(0.17, 0.6, 5).translate(0, 0.12, 1), ORO2, 0.03);
  pon(cara, new THREE.TorusGeometry(0.72, 0.085, 8, 26, PI * 0.8).rotateZ(PI * 1.1).translate(0, 0.02, 0.82), "#6b3a16");
  // Los tambores de la proa, a los lados del ídolo
  for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * 3.55, -1.9, 3.35); g.rotation.y = s * 0.42; arca.add(g); pon(g, new THREE.CylinderGeometry(0.98, 0.98, 0.7, 36).rotateX(PI / 2), "#9c4a34", 0.055); pon(g, new THREE.TorusGeometry(1, 0.09, 10, 40).translate(0, 0, 0.36), ORO, 0.035); pon(g, new THREE.CircleGeometry(0.93, 36).translate(0, 0, 0.365), CREMA); pon(g, junta(tomoe(0.72, 0, 0, 0.38)), INK); }
  // Remos como alas
  const remos = []; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const g = new THREE.Group(); g.position.set(s * (6.9 - Math.abs(i - 2) * 0.35), -1.1, 1.6 - i * 1.7); arca.add(g); const hoja = new THREE.Shape(); hoja.moveTo(0, 0.09); hoja.lineTo(1.4, 0.13); hoja.quadraticCurveTo(3.4, 0.75, 4.6, 0.1); hoja.quadraticCurveTo(3.4, -0.5, 1.4, -0.13); hoja.lineTo(0, -0.09); pon(g, new THREE.ExtrudeGeometry(hoja, { depth: 0.12, bevelEnabled: false }).rotateY(s < 0 ? PI : 0).translate(0, 0, s < 0 ? 0.12 : 0), i % 2 ? ORO2 : ORO, 0.045); remos.push({ g, s, i }); }
  // Mástiles con sus hélices
  const helices = []; for (const [x, z, h, r, v] of [[-5.4, -5.2, 7.6, 2.1, 7], [5.4, -5.2, 7.6, 2.1, -7], [-2.3, -7.2, 9.6, 1.8, -8], [2.3, -7.2, 9.6, 1.8, 8], [-6.9, -1.2, 5.6, 1.35, 9], [6.9, -1.2, 5.6, 1.35, -9]]) {
    pon(arca, junta([cyl(0.13, 0.2, h, x, h / 2, z, 12)]), MADERA, 0.04); pon(arca, junta([cyl(0.24, 0.24, 0.18, x, 0.12, z), cyl(0.19, 0.19, 0.16, x, h * 0.55, z), cyl(0.2, 0.2, 0.3, x, h, z), bola(0.2, x, h + 0.42, z)]), ORO, 0.034);
    const g = new THREE.Group(); g.position.set(x, h + 0.14, z); arca.add(g); pon(g, junta(many(4, (i) => new THREE.BoxGeometry(r, 0.05, 0.42).translate(r / 2 + 0.1, 0, 0).rotateX(0.32).rotateY((i / 4) * 2 * PI))), i2(x), 0.035); helices.push({ g, v });
  }
  function i2(x) { return Math.abs(x) > 5 ? "#e9edff" : ORO; }

  // ---------- El marco del trueno ----------
  const marco = new THREE.Group(); marco.position.set(0, MARCO.y, MARCO.z); arca.add(marco); const { w: W, h: H } = MARCO;
  const rect = (w, h, r, P = THREE.Shape) => { const q = new P(), x = -w / 2, y = -h / 2; q.moveTo(x + r, y); q.lineTo(x + w - r, y); q.quadraticCurveTo(x + w, y, x + w, y + r); q.lineTo(x + w, y + h - r); q.quadraticCurveTo(x + w, y + h, x + w - r, y + h); q.lineTo(x + r, y + h); q.quadraticCurveTo(x, y + h, x, y + h - r); q.lineTo(x, y + r); q.quadraticCurveTo(x, y, x + r, y); return q; };
  const aro = rect(W + 0.62, H + 0.62, 0.34); aro.holes.push(rect(W + 0.02, H + 0.02, 0.06, THREE.Path)); const oroVivo = toon(ORO, { emissive: "#ffb400", emissiveIntensity: 0 });
  pon(marco, new THREE.ExtrudeGeometry(aro, { depth: 0.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 10 }), oroVivo, 0.045);
  const filo = rect(W + 0.4, H + 0.4, 0.22); filo.holes.push(rect(W + 0.24, H + 0.24, 0.14, THREE.Path)); pon(marco, new THREE.ShapeGeometry(filo).translate(0, 0, 0.268), new THREE.MeshBasicMaterial({ color: "#a8631a" }));
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const g = new THREE.Group(); g.position.set(sx * (W / 2 + 0.2), sy * (H / 2 + 0.2), 0.2); marco.add(g); pon(g, new THREE.CylinderGeometry(0.34, 0.34, 0.28, 30).rotateX(PI / 2), "#9c4a34", 0.036); pon(g, new THREE.TorusGeometry(0.345, 0.045, 8, 32).translate(0, 0, 0.15), ORO, 0.02); pon(g, new THREE.CircleGeometry(0.32, 30).translate(0, 0, 0.155), CREMA); pon(g, junta(tomoe(0.25, 0, 0, 0.17)), INK); }
  for (const s of [-1, 1]) pon(marco, junta([cyl(0.13, 0.17, 1.75, s * 2.1, -H / 2 - 1.05, 0, 14), cyl(0.36, 0.42, 0.2, s * 2.1, -MARCO.y + 0.1, 0, 20), bola(0.2, s * 2.1, -H / 2 - 0.42, 0)]), ORO2, 0.035);
  // El dibujo
  const lona = Object.assign(document.createElement("canvas"), { width: 960, height: 562 }), tela = new THREE.CanvasTexture(lona); tela.colorSpace = THREE.SRGBColorSpace; tela.anisotropy = 4; tela.generateMipmaps = false; tela.minFilter = THREE.LinearFilter;
  const dibujoCarta = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tela, toneMapped: false })); dibujoCarta.position.z = 0.04; marco.add(dibujoCarta); pon(marco, caja(W + 0.3, H + 0.3, 0.1, 0, 0, -0.08), "#3a1f4c", 0.04);
  // La nube de tormenta que tapa el dibujo: se abre del centro hacia las orillas, deshaciéndose
  const uAbre = { value: 0 }, velo = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.02, H + 0.02), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: time, uRayo, k: uAbre }, vertexShader: "varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t,uRayo,k;varying vec2 p;${RUIDO}
    void main(){vec2 u=vec2(p.x*1.71,p.y)*2.3;u.x+=(.5-p.x)*k*3.;vec2 w=vec2(fb(u+vec2(t*.10,0.)),fb(u+vec2(5.2,-t*.08)));float n=fb(u*1.1+w*.95);
    float d=abs(p.x-.5)*1.7+abs(p.y-.5)*.35,h=n*.75+d*.62-k*1.95+.42,a=smoothstep(.36,.40,h);if(a<.01)discard;
    vec3 c=vec3(.17,.11,.36);for(int i=0;i<6;i++){float r=float(i),yb=.94-r*.2,o=mod(r,2.)*2.-1.,x=p.x*2.7+r*1.37+t*.05*o,id=floor(x);vec2 q=vec2(0.,(p.y-yb)*1.8);float sd=q.y;
      for(int j=-1;j<2;j++){float g=id+float(j),z=h2(vec2(g,r));sd=min(sd,length(vec2(x-g-.5-(z-.5)*.5,q.y+.12-.2*z+.02*sin(t*.9+z*20.)))-(.36+.34*fract(z*7.3)));}
      if(sd<0.){vec3 m=mix(vec3(.40,.30,.68),vec3(.25,.17,.48),smoothstep(-.10,-.13,sd));m=mix(m,vec3(.62,.52,.90),smoothstep(-.055,-.045,sd)*step(0.,q.y+.12));m=mix(m,vec3(.11,.07,.24),smoothstep(-.026,-.016,sd));c=m*(.86+.05*r);}}
    float v=abs(fb(u*1.3+vec2(t*.5,9.))-.5),e=smoothstep(.018,.0,v)*step(.62,fract(t*.63+h2(vec2(floor(t*2.3),3.))));c=mix(c,vec3(1.,.95,.55),e*.9);c+=uRayo*vec3(.30,.32,.5);
    c=mix(vec3(.10,.06,.20),c,smoothstep(.38,.46,h));gl_FragColor=vec4(c,a);${FIN}` })); velo.position.z = 0.09; velo.renderOrder = 2; marco.add(velo);
  // Nubes blancas al pie del marco
  for (const s of [-1, 1]) pon(marco, junta([[2.95, -1.62, 0.42], [2.5, -1.86, 0.34], [3.3, -1.9, 0.36], [2.05, -1.98, 0.24], [3.68, -2.04, 0.24]].map(([x, y, r]) => new THREE.IcosahedronGeometry(r, 4).scale(1, 0.82, 0.8).translate(s * x, y, 0.3))), "#efe6ff", 0.036);
  // La carta completa, que sale del marco al final
  const naipe = new THREE.Group(); naipe.visible = false; scene.add(naipe); const caraCarta = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }), CW = 2.32, CH = CW * (614 / 440);
  pon(naipe, new THREE.ExtrudeGeometry(rect(CW + 0.1, CH + 0.1, 0.16), { depth: 0.05, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.06), ORO, 0.03); const cartaM = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), caraCarta); cartaM.position.z = 0.002; naipe.add(cartaM);
  const rayosSol = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: time, k: { value: 0 }, c: { value: new THREE.Color("#ffd94e") } }, vertexShader: "varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t,k;uniform vec3 c;varying vec2 p;void main(){float r=length(p),a=atan(p.y,p.x)+t*.25,s=smoothstep(.0,.12,sin(a*12.));gl_FragColor=vec4(mix(c,vec3(1.),.25),(.25+.6*s)*smoothstep(1.,.15,r)*k);${FIN}` })); rayosSol.position.z = -0.12; naipe.add(rayosSol);

  // ---------- La nube de Enel, su bastón y su sombra ----------
  const trono = new THREE.Group(); scene.add(trono); pon(trono, junta([[0, -0.16, 0, 0.62], [-0.62, -0.22, 0.05, 0.46], [0.62, -0.22, 0.05, 0.46], [-1.08, -0.34, 0, 0.3], [1.1, -0.34, 0, 0.32], [-0.3, -0.36, 0.3, 0.42], [0.34, -0.36, 0.3, 0.44], [0, -0.3, -0.3, 0.5]].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 4).scale(1, 0.78, 0.9).translate(x, y, z))), "#fff4f2", 0.045);
  const baston = new THREE.Group(); scene.add(baston); pon(baston, junta([cyl(0.045, 0.045, 3, 0, 0, 0, 12), cyl(0.075, 0.075, 0.16, 0, 1.36, 0, 12), cyl(0.075, 0.075, 0.16, 0, -1.36, 0, 12), bola(0.1, 0, 1.52, 0), bola(0.085, 0, -1.5, 0)]), "#ffd052", 0.022);

  // ---------- Dibujitos: humo, estrellitas, golpes ----------
  const nube = (a, b) => lienzo(160, 160, (x) => { const l = [[80, 86, 44], [46, 96, 28], [114, 98, 29], [60, 60, 30], [102, 60, 31]]; x.fillStyle = INK; for (const [q, c, r] of l) { x.beginPath(); x.arc(q, c, r + 7, 0, 7); x.fill(); } x.fillStyle = b; for (const [q, c, r] of l) { x.beginPath(); x.arc(q, c, r, 0, 7); x.fill(); } x.fillStyle = a; for (const [q, c, r] of l) { x.beginPath(); x.arc(q - 4, c - 8, r * 0.82, 0, 7); x.fill(); } });
  const pico = (x, n, r0, r1, g = 0) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * 2 * PI + g, r = i % 2 ? r1 : r0 * (0.86 + ((i * 7) % 5) * 0.05); x[i ? "lineTo" : "moveTo"](256 + Math.cos(a) * r, 256 + Math.sin(a) * r); } x.closePath(); };
  const arte = { humo: nube("#ffffff", "#cfd3ea"), hollin: nube("#6a6272", "#453f4e"), aro: lienzo(256, 256, (x) => { x.lineWidth = 14; x.strokeStyle = "#fff"; x.beginPath(); x.arc(128, 128, 110, 0, 7); x.stroke(); }), boom: lienzo(512, 512, (x) => { x.lineJoin = "round"; pico(x, 12, 236, 130); x.lineWidth = 18; x.strokeStyle = INK; x.stroke(); x.fillStyle = "#6fb7ff"; x.fill(); pico(x, 12, 190, 104, 0.1); x.fillStyle = "#ffe25a"; x.fill(); pico(x, 10, 126, 70, 0.2); x.fillStyle = "#fffdf0"; x.fill(); }), luz: lienzo(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, "#fff"); g.addColorStop(0.4, "#ffffff80"); g.addColorStop(1, "#ffffff00"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }) };
  const sprites = many(60, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false })); s.visible = false; scene.add(s); return s; }); let turno = 0;
  function dibujo(name, at, { de = 0.5, a = 1.5, vida = 0.3, giro = Math.random() * 6, gira = 0, color = "#ffffff", v = null, alpha = 1, orden = 5, espera = 0, suma = false } = {}) { const s = sprites.find((q) => !q.visible) ?? sprites[turno++ % sprites.length], m = s.material; m.map = arte[name]; m.color.set(color); m.rotation = giro; m.opacity = espera ? 0 : alpha; m.blending = suma ? THREE.AdditiveBlending : THREE.NormalBlending; m.needsUpdate = true; s.renderOrder = orden; s.position.copy(at); s.scale.setScalar(de); s.visible = true; s.userData = { de, a, vida, todo: vida, gira, v: v?.clone() ?? null, alpha, espera }; }
  const humo = (at, n, { size = 0.8, color = "humo", up = 0.7, spread = 0.7, vida = 0.8, cerca = 0.2, alpha = 0.92 } = {}) => { if (calm) n = Math.ceil(n / 2); for (let i = 0; i < n; i++) dibujo(color, at.clone().add(V(azar(cerca), azar(cerca * 0.6), azar(cerca))), { de: size * 0.45, a: size * (0.9 + Math.random() * 0.7), vida: vida * (0.6 + Math.random() * 0.7), gira: azar(1.2), v: V(azar(spread), up * (0.4 + Math.random()), azar(spread) * 0.6), alpha }); };

  // ---------- Rayos ----------
  const PT = 18, tira = (color, orden, suma) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(PT * 6), 3)); const idx = []; for (let i = 0; i < PT - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false, blending: suma ? THREE.AdditiveBlending : THREE.NormalBlending })); m.frustumCulled = false; m.visible = false; m.renderOrder = orden; scene.add(m); return m; };
  const rayos = many(14, () => ({ vida: 0, filo: tira("#ffe14a", 6), alma: tira("#ffffff", 7), pts: many(PT, () => V()) })); let otro = 0; const r0 = V(), r1 = V(), r2 = V();
  function trazo(m, pts, w) { const a = m.geometry.attributes.position; for (let i = 0; i < PT; i++) { r0.subVectors(pts[Math.min(PT - 1, i + 1)], pts[Math.max(0, i - 1)]); r1.subVectors(camera.position, pts[i]); r2.crossVectors(r0, r1).normalize().multiplyScalar(w * (i === PT - 1 ? 0.15 : 1 - (i / PT) * 0.35)); a.setXYZ(i * 2, pts[i].x + r2.x, pts[i].y + r2.y, pts[i].z + r2.z); a.setXYZ(i * 2 + 1, pts[i].x - r2.x, pts[i].y - r2.y, pts[i].z - r2.z); } a.needsUpdate = true; }
  function rayo(a, b, { color = "#ffe14a", grosor = 0.09, vida = 0.3, quiebra = 0.42 } = {}) { const r = rayos[otro++ % rayos.length]; r.a = a.clone(); r.b = b.clone(); r.vida = r.todo = vida; r.grosor = grosor; r.quiebra = quiebra; r.otra = 0; r.filo.material.color.set(color); r.filo.visible = r.alma.visible = true; }

  // ---------- Cada cuadro ----------
  const est = { cortina: 0, quiere: 0, truena: 0, prox: 2.5, brillo: 0, gBrillo: 0, golpe: 0 }, cortina = (k, ya = false) => { est.quiere = k; if (ya) est.cortina = k; };
  /** Relámpago en el cielo. */
  const truena = (k = 1) => { if (calm) k *= 0.35; est.truena = Math.max(est.truena, k); uGiro.value = Math.random() * 40; };
  function mueve(dt, ms) {
    const s = ms / 1000; est.cortina += (est.quiere - est.cortina) * Math.min(1, dt * (est.quiere > est.cortina ? 5.2 : 9)); if (Math.abs(est.quiere - est.cortina) < 0.004) est.cortina = est.quiere; const k = est.cortina, e = k * k * (3 - 2 * k);
    uAbre.value = e; velo.visible = e < 0.995;
    est.truena = Math.max(0, est.truena - dt * 2.6); uRayo.value = est.truena * (0.55 + 0.45 * Math.sin(ms / 23)) ; hemi.intensity = HEMI + est.truena * 0.8; if ((est.prox -= dt) < 0) { est.prox = 3.5 + Math.random() * 6; truena(0.45 + Math.random() * 0.3); if (!calm) { const x = azar(30), z = -60 - Math.random() * 30; rayo(V(x, 34, z), V(x + azar(10), -6, z), { grosor: 0.45, vida: 0.4, quiebra: 2.2, color: "#b9b4ff" }); } }
    est.gBrillo += (est.brillo - est.gBrillo) * Math.min(1, dt * 6); est.golpe = Math.max(0, est.golpe - dt * 3); oroVivo.emissiveIntensity = est.gBrillo * (0.32 + 0.12 * Math.sin(ms / 110)); marco.rotation.z = Math.sin(ms / 28) * est.golpe * 0.022; marco.position.y = MARCO.y + Math.sin(s * 0.9) * 0.02;
    for (const h of helices) h.g.rotation.y += h.v * dt; for (const r of remos) { r.g.rotation.z = r.s * (0.34 + Math.sin(s * 1.5 - r.i * 0.55) * 0.13); r.g.rotation.y = r.s * (r.i - 2) * -0.07; }
    nubes.forEach((n, i) => { n.z -= dt * 1.5; if (n.z < -46) n.z += 56; m4.compose(p4.set(n.x, n.y + Math.sin(s * 0.5 + i) * 0.12, n.z), q4, s4.set(n.r, n.r * n.a, n.r * 0.9)); copos.setMatrixAt(i, m4); }); copos.instanceMatrix.needsUpdate = true;
    rayosSol.material.uniforms.k.value += ((naipe.visible ? 0.75 : 0) - rayosSol.material.uniforms.k.value) * Math.min(1, dt * 4);
    for (const r of rayos) { if (r.vida <= 0) continue; if ((r.vida -= dt) <= 0) { r.filo.visible = r.alma.visible = false; continue; } if ((r.otra -= dt) <= 0) { r.otra = 0.05; const L = r.a.distanceTo(r.b); r.pts.forEach((p, i) => { p.lerpVectors(r.a, r.b, i / (PT - 1)); const q = i === 0 || i === PT - 1 ? 0 : r.quiebra * Math.min(1.3, L * 0.4); p.x += azar(q); p.y += azar(q * 0.5); p.z += azar(q * 0.4); }); } const z = Math.min(1, (r.vida / r.todo) * 1.8); trazo(r.filo, r.pts, r.grosor * 2 * z); trazo(r.alma, r.pts, r.grosor * 0.85 * z); }
    for (const q of sprites) if (q.visible) { const u = q.userData; if ((u.espera -= dt) > 0) continue; if ((u.vida -= dt) <= 0) { q.visible = false; continue; } const z = 1 - u.vida / u.todo; q.scale.setScalar(u.de + (u.a - u.de) * (1 - (1 - z) ** 3)); q.material.rotation += u.gira * dt; q.material.opacity = u.alpha * (z < 0.5 ? 1 : 1 - (z - 0.5) / 0.5); if (u.v) q.position.addScaledVector(u.v, dt); }
  }
  return { dibujos: arte, mueve, arca, marco, lona, tela, cortina, truena, rayo, humo, dibujo, naipe, rayosSol, trono, baston, est,
    /** La carta completa (una imagen ya lista) o null para guardarla. */
    carta(img) { caraCarta.map?.dispose(); caraCarta.map = null; if (img) { const q = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }); q.getContext("2d").drawImage(img, 0, 0); const t = new THREE.CanvasTexture(q); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; caraCarta.map = t; } caraCarta.needsUpdate = true; } };
}
