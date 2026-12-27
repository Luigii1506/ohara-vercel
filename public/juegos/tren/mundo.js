// «El expreso del tesoro»: todo lo que se ve menos Ohara chan y los escenarios, hecho con código: el Rocketman (el tren tiburón), el Puffing
// Tom de la Marina, Yokozuna la rana, el Den Den Mushi, el globo-circo de Buggy, la cola, las monedas, el arco dorado, el cielo, el mar y los
// efectos. Los escenarios (tren-puerto/selva/cueva.glb) salen de Blender con su luz ya pintada.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const INK = "#14110f", PI = Math.PI, many = (n, f) => Array.from({ length: n }, (_, i) => f(i)), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function lienzo(w, h, draw) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

// ---------- El mundo se curva a lo lejos ----------
export const bend = { value: new THREE.Vector2(0, 0.0011) };
const BEND = "float bz=max(0.,-mvPosition.z-13.);mvPosition.x+=uBend.x*bz*bz;mvPosition.y-=uBend.y*bz*bz;";
const PROJECT = `vec4 mvPosition=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nmvPosition=instanceMatrix*mvPosition;\n#endif\nmvPosition=modelViewMatrix*mvPosition;${BEND}gl_Position=projectionMatrix*mvPosition;`;
/** Le pone la curva a un material de three (los escenarios y las calcomanías del piso). */
export const curva = (m, extra, key = "") => { m.onBeforeCompile = (s) => { s.uniforms.uBend = bend; s.vertexShader = "uniform vec2 uBend;\n" + s.vertexShader.replace("#include <project_vertex>", PROJECT); extra?.(s); }; m.customProgramCacheKey = () => "curva" + key; return m; };

// ---------- La pintura: caricatura con brillo, metal y filo de luz ----------
export const luz = { tint: { value: new THREE.Color(1, 1, 1) }, rim: { value: new THREE.Color("#bfe9ff") }, fogC: { value: new THREE.Color("#bfe6f5") }, near: { value: 70 }, far: { value: 170 } };
const NOFOG = { near: { value: 9000 }, far: { value: 9999 } };
const pinta = (fog = true, extra = {}) => new THREE.ShaderMaterial({
  uniforms: { uBend: bend, ...luz, ...(fog ? {} : NOFOG), flash: { value: 0 }, ...extra },
  vertexShader: `uniform vec2 uBend;attribute vec3 color;attribute float gloss;varying vec3 vC,vN,vP;varying float vG;void main(){vC=color;vG=gloss;vec4 mvPosition=vec4(position,1.);vec3 n=normal;
#ifdef USE_INSTANCING
mvPosition=instanceMatrix*mvPosition;n=mat3(instanceMatrix)*n;
#endif
mvPosition=modelViewMatrix*mvPosition;vN=normalMatrix*n;vP=-mvPosition.xyz;${BEND}gl_Position=projectionMatrix*mvPosition;}`,
  fragmentShader: `uniform vec3 tint,rim,fogC;uniform float near,far,flash;varying vec3 vC,vN,vP;varying float vG;void main(){vec3 N=normalize(vN),E=normalize(vP),L=normalize(vec3(-.42,.82,.42));if(!gl_FrontFacing)N=-N;
float d=dot(N,L),k=smoothstep(-.12,.1,d)*.62+smoothstep(.42,.62,d)*.38;vec3 c=vC;
if(vG>2.5){c*=1.25;}else if(vG>1.5){vec3 R=reflect(-E,N);float y=R.y*.5+.5;c=mix(c*vec3(.42,.3,.24),c,smoothstep(.12,.46,y));c=mix(c,c*1.25+.1,smoothstep(.5,.62,y));c=mix(c,vec3(1.,.985,.9),smoothstep(.8,.9,y)*.9);}
else{c*=mix(vec3(.5,.47,.66),vec3(1.07,1.05,1.),k);c+=.045*vec3(.4,.6,1.)*smoothstep(-.2,-1.,N.y);if(vG>0.){vec3 H=normalize(L+E);float s=pow(max(0.,dot(N,H)),mix(18.,70.,vG));c=mix(c,vec3(1.),smoothstep(.45,.6,s)*(.35+.55*vG));}}
float f=pow(1.-max(0.,dot(N,E)),3.);if(vG<2.5)c=c*tint+rim*f*.3*smoothstep(-.3,.6,N.y);c=mix(c,vec3(1.),flash);c=mix(c,fogC,smoothstep(near,far,vP.z));gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`,
});
const TINTA = pinta(), tintas = new Map();
/** Contorno parejo: la malla inflada, vista por dentro; de lejos se engorda para que se siga leyendo. */
const contorno = (w) => { if (!tintas.has(w)) tintas.set(w, new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uBend: bend, ...luz, ink: { value: new THREE.Color(INK) } }, vertexShader: `uniform vec2 uBend;attribute vec3 sn;varying float q;void main(){vec4 p=vec4(position,1.);vec3 n=sn;
#ifdef USE_INSTANCING
p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
#endif
vec4 mvPosition=modelViewMatrix*p;q=-mvPosition.z;mvPosition.xyz+=normalize(normalMatrix*n)*${w.toFixed(3)}*(1.+max(0.,q-10.)*.022);${BEND}gl_Position=projectionMatrix*mvPosition;}`, fragmentShader: "uniform vec3 ink,fogC;uniform float near,far;varying float q;void main(){gl_FragColor=vec4(mix(ink,fogC,smoothstep(near,far,q)),1.);\n#include <colorspace_fragment>\n}" })); return tintas.get(w); };

/** Junta piezas de colores en UNA malla: [geometría, color, brillo] (0 mate · 0–1 barniz · 2 metal · 3 luz propia). */
export function junta(parts) {
  const pos = [], nor = [], col = [], glo = [], sn = [], c = new THREE.Color();
  for (const [g0, color, gloss = 0] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position.array, n = g.attributes.normal.array, seen = new Map(), key = (i) => `${Math.round(p[i] * 500)},${Math.round(p[i + 1] * 500)},${Math.round(p[i + 2] * 500)}`; c.set(color);
    for (let i = 0; i < p.length; i += 3) { const k = key(i), a = seen.get(k) ?? [0, 0, 0]; a[0] += n[i]; a[1] += n[i + 1]; a[2] += n[i + 2]; seen.set(k, a); }
    for (let i = 0; i < p.length; i += 3) { pos.push(p[i], p[i + 1], p[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]); col.push(c.r, c.g, c.b); glo.push(gloss); const a = seen.get(key(i)), l = Math.hypot(...a) || 1; sn.push(a[0] / l, a[1] / l, a[2] / l); }
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [["position", pos, 3], ["normal", nor, 3], ["color", col, 3], ["gloss", glo, 1], ["sn", sn, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return g;
}
/** Malla + contorno. `line` 0 = sin contorno. */
export function malla(geo, line = 0.035, mat = TINTA) { const g = new THREE.Group(), a = new THREE.Mesh(geo, mat); a.frustumCulled = false; g.add(a); if (line) { const b = new THREE.Mesh(geo, contorno(line)); b.frustumCulled = false; g.add(b); } return g; }
export function muchas(geo, n, line = 0.03, mat = TINTA) { const list = [new THREE.InstancedMesh(geo, mat, n)]; if (line) { const b = new THREE.InstancedMesh(geo, contorno(line), n); b.instanceMatrix = list[0].instanceMatrix; list.push(b); } for (const m of list) { m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); } return list; }

// ---------- Figuras ----------
let fino = 1; // lo que sale muchas veces a la vez lleva menos triángulos
export const ligero = (f) => (fino = f);
const box = (w, h, d, x = 0, y = 0, z = 0, r = 0.06) => new RoundedBoxGeometry(w, h, d, fino < 1 ? 1 : 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)).translate(x, y, z);
const cil = (a, b, h, x = 0, y = 0, z = 0, eje = "y", n = 22) => { const g = new THREE.CylinderGeometry(a, b, h, n); if (eje === "z") g.rotateX(PI / 2); if (eje === "x") g.rotateZ(PI / 2); return g.translate(x, y, z); };
const bola = (r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, n = 20) => new THREE.SphereGeometry(r, Math.ceil(n * fino), Math.ceil(n * 0.7 * fino)).scale(sx, sy, sz).translate(x, y, z);
const aro = (r, t, x = 0, y = 0, z = 0, eje = "z", n = 28) => { const g = new THREE.TorusGeometry(r, t, fino < 1 ? 6 : 8, Math.ceil(n * (fino < 1 ? 0.85 : 1))); if (eje === "x") g.rotateY(PI / 2); if (eje === "y") g.rotateX(PI / 2); return g.translate(x, y, z); };
const tubo = (pts, r, n = 20) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), Math.ceil(n * fino), r, fino < 1 ? 6 : 8);
const torno = (pts, n = 24, a = 0, b = PI * 2) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), n, a, b);
const placa = (pts, d = 0.12, bevel = 0.03) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => s[i ? "lineTo" : "moveTo"](x, y)); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: fino < 1 ? 1 : 2 }).translate(0, 0, -d / 2); };
const cono = (r, h, x, y, z, rx = 0, rz = 0, n = 8) => new THREE.ConeGeometry(r, h, n).rotateX(rx).rotateZ(rz).translate(x, y, z);
const ORO = "#ffbe2b", ROJO = "#e23a30", MARINO = "#1c2f66", HIERRO = "#3a4256", CREMA = "#fff4dc", MADERA = "#a8632f";

/** Calavera de frente (+z), en relieve: `nariz` roja = la de Buggy; `paja` = la de los Sombrero de Paja. */
function calavera(s, x, y, z, { nariz, paja } = {}) {
  const at = (g) => g.scale(s, s, s).translate(x, y, z), out = [];
  for (const a of [-1, 1]) { out.push([at(cil(0.09, 0.09, 1.9).rotateZ(a * 0.95)), CREMA]); for (const e of [-1, 1]) for (const k of [-0.09, 0.09]) out.push([at(bola(0.13, -a * e * 0.78 + k * 0.6, e * 0.56 + k * a * e, 0, 1, 1, 0.7, 10)), CREMA]); }
  out.push([at(bola(0.55, 0, 0.12, 0.06, 1, 0.92, 0.35)), "#ffffff"], [at(box(0.56, 0.3, 0.2, 0, -0.4, 0.08, 0.08)), "#ffffff"]);
  for (const a of [-1, 1]) out.push([at(bola(0.16, a * 0.2, 0.06, 0.24, 1, 1.15, 0.35, 12)), INK]);
  for (const a of [-0.13, 0, 0.13]) out.push([at(box(0.025, 0.2, 0.03, a, -0.42, 0.19, 0.01)), INK]);
  out.push([at(bola(nariz ? 0.15 : 0.06, 0, -0.14, 0.27, 1, 1, 0.7, 12)), nariz ? "#ff2f2f" : INK, 0.8]);
  if (paja) out.push([at(bola(0.42, 0, 0.42, 0.05, 1, 0.85, 0.5)), "#ffd24a"], [at(box(0.86, 0.1, 0.42, 0, 0.4, 0.06, 0.04)), ROJO], [at(bola(0.78, 0, 0.34, 0.05, 1, 0.12, 0.5)), "#ffd24a"]);
  return out;
}

// ---------- El Rocketman: el tren tiburón. El frente es −z ----------
const AZUL = "#2f6fd0", AZUL2 = "#214f9e", PANZA = "#eef4fb";
export function rocketman() {
  const g = new THREE.Group(), body = [], y0 = 1.42;
  body.push([box(1.72, 0.34, 4.5, 0, 0.66, 0.05, 0.1), MARINO, 0.3], [box(1.84, 0.1, 4.36, 0, 0.86, 0.05, 0.04), ORO, 2]);
  body.push([cil(0.8, 0.8, 2.9, 0, y0, -0.72, "z", 30), AZUL, 0.55]); for (const z of [-1.75, -0.55, 0.62]) body.push([cil(0.845, 0.845, 0.13, 0, y0, z, "z", 30), ORO, 2]);
  // Trompa, mandíbula y dientes
  const nose = torno([[0.8, -0.1], [0.8, 0], [0.7, 0.55], [0.52, 1.02], [0.3, 1.45], [0.1, 1.68], [0, 1.72]], 30).rotateX(-PI / 2), jaw = torno([[0.68, 0], [0.62, 0.25], [0.46, 0.62], [0.22, 0.94], [0, 1.05]], 24).rotateX(-PI / 2).scale(1, 0.5, 1);
  body.push([nose.clone().scale(1, 0.86, 1).translate(0, y0 + 0.1, -2.1), AZUL, 0.55], [jaw.translate(0, y0 - 0.5, -2.02), PANZA, 0.3]);
  body.push([bola(0.62, 0, y0 - 0.32, -2.1, 1, 0.42, 1.35), "#8c1626"], [bola(0.3, 0, y0 - 0.42, -2.55, 1.1, 0.4, 1.3, 14), "#ff7a8a", 0.4]);
  for (let i = 0; i < 9; i++) { const a = -1.15 + (i * 2.3) / 8, r = 0.6; body.push([cono(0.09, 0.26, Math.sin(a) * r, y0 - 0.32 + Math.cos(a) * 0.04, -2.12 - Math.cos(a) * (r + 0.36), PI, 0, 6), "#ffffff", 0.4]); if (i % 2) body.push([cono(0.08, 0.2, Math.sin(a) * 0.5, y0 - 0.44, -2.1 - Math.cos(a) * 0.72, 0, 0, 6), "#ffffff", 0.4]); }
  for (const s of [-1, 1]) {
    body.push([bola(0.25, s * 0.55, y0 + 0.42, -2.5, 0.8, 1, 1), "#ffffff", 0.5], [bola(0.13, s * 0.7, y0 + 0.4, -2.62, 0.7, 1, 1, 12), INK, 0.8], [box(0.16, 0.13, 0.62, 0, 0, 0, 0.05).rotateX(-0.42).rotateY(s * 0.3).translate(s * 0.62, y0 + 0.66, -2.5), AZUL2, 0.4]);
    for (let i = 0; i < 3; i++) body.push([box(0.05, 0.5 - i * 0.05, 0.08, s * 0.79, y0 - 0.02, -1.45 + i * 0.2, 0.02), MARINO]); // agallas
    body.push([placa([[0, 0], [0.75, -0.28], [0.95, -0.62], [0.55, -0.55], [0, -0.42]], 0.12).rotateY(0.5).scale(s, 1, 1).translate(s * 0.72, 1.12, -1.35), AZUL, 0.4]); // aletas
    body.push([cil(0.13, 0.17, 0.55, s * 0.58, 0.82, 2.42, "z", 14), HIERRO, 2], [aro(0.17, 0.04, s * 0.58, 0.82, 2.68), ORO, 2]); // escapes del turbo
  }
  body.push([placa([[0.75, 0], [0.42, 0.62], [-0.3, 1.06], [-0.12, 0.45], [-0.36, 0]], 0.16).rotateY(PI / 2).translate(0, y0 + 0.7, -0.62), AZUL, 0.5]); // aleta de arriba
  body.push([cil(0.21, 0.24, 0.62, 0, y0 + 1.0, -1.42), HIERRO, 2], [torno([[0.2, 0], [0.24, 0.1], [0.4, 0.36], [0.4, 0.44], [0.27, 0.44], [0.2, 0.2]]).translate(0, y0 + 1.24, -1.42), ORO, 2], [bola(0.17, 0, y0 + 0.8, 0.1, 1, 1.2), ORO, 2]);
  // Cabina abierta: se ve a Ohara chan completa
  body.push([box(1.7, 0.16, 1.6, 0, 0.92, 1.55, 0.05), MADERA], [box(1.76, 0.86, 0.16, 0, 1.3, 0.78, 0.07), AZUL2, 0.4]);
  for (const s of [-1, 1]) body.push([box(0.15, 0.72, 1.5, s * 0.84, 1.24, 1.55, 0.06), ROJO, 0.4], [box(0.21, 0.1, 1.62, s * 0.84, 1.63, 1.55, 0.04), ORO, 2]);
  body.push([box(1.82, 0.72, 0.16, 0, 1.24, 2.3, 0.06), ROJO, 0.4], [box(1.94, 0.1, 0.24, 0, 1.63, 2.3, 0.04), ORO, 2], ...calavera(0.36, 0, 1.2, 2.4, { paja: true }));
  g.add(malla(junta(body), 0.034));
  // Ruedas y bielas
  const rueda = junta([[cil(0.44, 0.44, 0.2, 0, 0, 0, "x", 24), INK], [cil(0.36, 0.36, 0.24, 0, 0, 0, "x", 24), ROJO, 0.4], [cil(0.12, 0.12, 0.32, 0, 0, 0, "x", 14), ORO, 2], ...many(5, (i) => [box(0.27, 0.07, 0.62, 0, 0, 0, 0.02).rotateX((i * PI) / 5), "#ff8a5c"])]);
  const wheels = [-1.55, -0.35, 0.85, 1.95].flatMap((z) => [-0.86, 0.86].map((x) => { const w = malla(rueda, 0.028); w.position.set(x, 0.44, z); g.add(w); return w; }));
  const rod = junta([[box(0.07, 0.13, 2.7, 0, 0, 0, 0.03), "#cfd8e8", 2], ...[-1.2, 0, 1.2].map((z) => [cil(0.1, 0.1, 0.14, 0, 0, z, "x", 12), ORO, 2])]), rods = [-1, 1].map((s) => { const r = malla(rod, 0.02); r.position.set(s * 1.02, 0.44, -0.35); r.userData.s = s; g.add(r); return r; });
  // Las tres vidas: faroles en la baranda de atrás (cada uno con su propia luz)
  const lamps = [-0.66, 0, 0.66].map((x) => { const l = farol(); l.position.set(x, 1.68, 2.3); l.scale.setScalar(0.42); g.add(l); return l; });
  const flames = [-0.58, 0.58].map((x) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 2.6).translate(0, -1.2, 0), llama); f.position.set(x, 0.86, 2.6); f.rotation.x = -PI / 2 + 0.5; f.frustumCulled = false; f.visible = false; g.add(f); return f; });
  g.userData = { lamps, flames, gira(d) { for (const w of wheels) w.rotation.x = -d / 0.44; for (const r of rods) { const a = -d / 0.44 + (r.userData.s > 0 ? PI / 2 : 0); r.position.y = 0.44 + Math.cos(a) * 0.17; r.position.z = -0.35 + Math.sin(a) * 0.17; } } };
  return g;
}
export const reloj = { value: 0 };
const llama = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: reloj }, vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "uniform float t;varying vec2 u;void main(){float y=1.-u.y,x=abs(u.x-.5)*2.,w=(1.-y)*(.75+.18*sin(y*14.-t*40.)+.08*sin(y*31.-t*63.)),e=w-x;if(e<0.)discard;vec3 c=mix(vec3(1.,.28,.05),vec3(1.,.72,.12),smoothstep(.05,.22,e));c=mix(c,vec3(.75,.97,1.),smoothstep(.3,.5,e*(1.3-y)));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}" });

// ---------- Farol (una vida) ----------
let farolGeo; const FUEGO = pinta(false);
export function farol() {
  farolGeo ??= [junta([[cil(0.46, 0.52, 0.16, 0, 0.08, 0), ORO, 2], [cil(0.5, 0.4, 0.14, 0, 1.0, 0), ORO, 2], [cono(0.34, 0.3, 0, 1.2, 0, 0, 0, 16), ORO, 2], [aro(0.15, 0.035, 0, 1.42, 0), ORO, 2], ...many(4, (i) => [cil(0.035, 0.035, 0.85, Math.sin((i * PI) / 2 + 0.78) * 0.4, 0.55, Math.cos((i * PI) / 2 + 0.78) * 0.4, "y", 6), ORO, 2])]), junta([[cil(0.35, 0.35, 0.78, 0, 0.54, 0), "#ffb52e", 3], [bola(0.2, 0, 0.5, 0.2, 0.8, 1.35, 0.8, 12), "#fffbe0", 3]])];
  const g = malla(farolGeo[0], 0.03), glow = new THREE.Mesh(farolGeo[1], FUEGO.clone()); Object.assign(glow.material.uniforms, { uBend: bend, ...NOFOG }); glow.material.uniforms.tint = { value: new THREE.Color() }; glow.frustumCulled = false; g.add(glow);
  g.userData.prende = (on) => { glow.material.uniforms.rim = { value: new THREE.Color(0) }; glow.visible = on > 0; }; return g;
}

// ---------- El Puffing Tom de la Marina: viene de frente (+z) ----------
export function marina() {
  const p = [], W = "#f2f5fb", B = "#24509c", y0 = 1.5;
  p.push([box(1.74, 0.4, 7.9, 0, 0.7, -3.4, 0.1), MARINO, 0.3], [cil(0.86, 0.86, 2.7, 0, y0, -1.35, "z", 30), W, 0.5]); for (const z of [-0.35, -1.5, -2.5]) p.push([cil(0.905, 0.905, 0.14, 0, y0, z, "z", 30), B, 0.5]);
  p.push([cil(0.95, 0.95, 0.24, 0, y0, 0.05, "z", 30), B, 0.5], [cil(0.76, 0.76, 0.3, 0, y0, 0.06, "z", 30), W, 0.4], [aro(0.8, 0.06, 0, y0, 0.2), ORO, 2]);
  // La gaviota de la Marina en la nariz del tren
  for (const s of [-1, 1]) p.push([tubo([[0, y0 - 0.12, 0.26], [s * 0.2, y0 + 0.16, 0.26], [s * 0.46, y0 + 0.13, 0.26], [s * 0.62, y0 - 0.06, 0.25]], 0.065), B]); p.push([bola(0.1, 0, y0 - 0.13, 0.26, 1, 1.2, 0.8, 10), B], [box(0.72, 0.1, 0.06, 0, y0 - 0.38, 0.24, 0.03), B]);
  p.push([cil(0.2, 0.26, 1.0, 0, y0 + 1.15, -0.55), HIERRO, 2], [torno([[0.2, 0], [0.42, 0.34], [0.42, 0.44], [0.26, 0.44]]).translate(0, y0 + 1.55, -0.55), ORO, 2], [bola(0.27, 0, y0 + 0.82, -1.6), ORO, 2]);
  p.push([cil(0.3, 0.24, 0.34, 0, y0 + 1.02, 0.12, "z", 18), ORO, 2], [cil(0.23, 0.23, 0.36, 0, y0 + 1.02, 0.15, "z", 18), "#fff6b8", 3]); // faro
  for (let i = 0; i < 7; i++) { const x = -0.78 + i * 0.26; p.push([box(0.13, 0.62, 0.12, x, 0.36, 0.55 - Math.abs(x) * 0.42, 0.03).rotateX(0), i % 2 ? ROJO : W, 0.3]); } p.push([box(1.8, 0.2, 0.3, 0, 0.72, 0.42, 0.06), ROJO, 0.4]);
  p.push([box(1.8, 1.7, 1.25, 0, 1.7, -3.3, 0.1), W, 0.3], [box(2.0, 0.2, 1.55, 0, 2.66, -3.3, 0.1), B, 0.4], [box(0.5, 0.5, 1.3, -0.5, 2.0, -3.3, 0.06), "#a9defa", 0.8], [box(0.5, 0.5, 1.3, 0.5, 2.0, -3.3, 0.06), "#a9defa", 0.8]);
  p.push([box(1.8, 1.65, 2.9, 0, 1.7, -5.7, 0.12), W, 0.3], [box(1.84, 0.36, 2.94, 0, 1.28, -5.7, 0.06), B, 0.4], [box(1.98, 0.2, 3.1, 0, 2.6, -5.7, 0.1), B, 0.4]);
  for (const s of [-1, 1]) for (const z of [-0.6, -1.7, -2.8, -4.8, -6.6]) p.push([cil(0.42, 0.42, 0.2, s * 0.88, 0.42, z, "x", 20), INK], [cil(0.3, 0.3, 0.24, s * 0.88, 0.42, z, "x", 20), B, 0.4]);
  return junta(p);
}

// ---------- Yokozuna, la rana que lucha contra el tren (de frente = +z) ----------
const RANA = "#86c232", RANA2 = "#5f9a22", BARRIGA = "#fbf0c0";
export function yokozuna() {
  const p = [];
  p.push([bola(1.12, 0, 1.2, 0, 1.04, 0.95, 0.9, 28), RANA, 0.35], [bola(0.95, 0, 1.08, 0.32, 0.95, 0.88, 0.8, 24), BARRIGA, 0.2], [bola(0.98, 0, 2.08, 0.08, 1.08, 0.66, 0.92, 28), RANA, 0.4], [bola(0.82, 0, 1.86, 0.36, 1.05, 0.5, 0.78, 20), BARRIGA, 0.2]);
  for (const s of [-1, 1]) {
    p.push([bola(0.37, s * 0.52, 2.62, 0.18, 1, 1, 0.95), RANA, 0.4], [bola(0.27, s * 0.52, 2.66, 0.34, 1, 1, 0.8), "#fffdf0", 0.6], [box(0.3, 0.17, 0.12, s * 0.5, 2.62, 0.55, 0.06), INK, 0.6], [box(0.62, 0.15, 0.2, 0, 0, 0, 0.06).rotateZ(s * 0.36).translate(s * 0.5, 2.9, 0.42), RANA2]);
    p.push([bola(0.6, s * 0.88, 0.62, 0.15, 0.95, 0.8, 1.1), RANA, 0.35]); for (const k of [-1, 0, 1]) p.push([bola(0.2, s * 1.0 + k * 0.24, 0.14, 0.85 - Math.abs(k) * 0.1, 0.8, 0.65, 1.5, 12), RANA2, 0.3]);
    p.push([bola(0.15, s * 0.72, 2.0, 0.78, 1, 0.7, 0.4, 12), "#ff9d8a"]);
  }
  p.push([tubo([[-0.78, 2.04, 0.68], [-0.4, 1.86, 0.97], [0, 1.94, 1.04], [0.4, 1.86, 0.97], [0.78, 2.04, 0.68]], 0.04), INK]); for (const k of [-1, 1]) p.push([bola(0.045, k * 0.12, 2.24, 0.96, 1, 1, 1, 8), INK]);
  p.push([tubo([[0.2, 2.44, 0.84], [0.3, 2.28, 0.94], [0.26, 2.14, 1.0]], 0.03, 8), "#c2452f"], [box(0.17, 0.035, 0.04, 0.27, 2.29, 0.97, 0.01), "#c2452f"]);
  // La soga blanca de yokozuna con sus papeles en zigzag
  p.push([aro(1.06, 0.17, 0, 0, 0, "y", 30).scale(1, 1, 0.92).translate(0, 0.86, 0.02), "#ffffff", 0.2]); for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; p.push([aro(0.18, 0.03, 0, 0, 0, "z", 10).rotateY(-a + 0.4).translate(Math.cos(a) * 1.06, 0.86, Math.sin(a) * 0.98 + 0.02), "#c9cfdc"]); }
  for (const x of [-0.42, 0, 0.42]) p.push([placa([[-0.09, 0], [0.09, 0], [0.09, -0.16], [0.17, -0.16], [0.03, -0.4], [0.1, -0.4], [-0.02, -0.62], [-0.04, -0.34], [-0.13, -0.34], [-0.04, -0.16], [-0.09, -0.16]], 0.03, 0.008).translate(x, 0.8, 1.2 - Math.abs(x) * 0.16), "#ffffff"]);
  const body = junta(p), a = [[tubo([[0, 0, 0], [0.35, -0.1, 0.35], [0.28, 0.02, 0.85]], 0.2, 12), RANA, 0.35], [bola(0.3, 0.28, 0.06, 0.98, 1, 1.1, 0.45, 16), RANA, 0.35]]; for (const k of [-1, 0, 1]) a.push([bola(0.12, 0.28 + k * 0.23, 0.32 - Math.abs(k) * 0.07, 1.02, 0.85, 1.7, 0.7, 10), RANA2, 0.3]);
  const arm = junta(a), armL = junta(a.map(([g, c, k]) => [voltea(g.clone()), c, k]));
  return () => { const g = new THREE.Group(), b = malla(body, 0.04), r = malla(arm, 0.035), l = malla(armL, 0.035); r.position.set(0.82, 1.55, 0.2); l.position.set(-0.82, 1.55, 0.2); g.add(b, r, l); g.userData = { r, l, b }; return g; };
}
/** Espejo en x sin que las caras queden al revés. */
function voltea(g0) { const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i += 3) { p[i] *= -1; n[i] *= -1; } for (let i = 0; i < p.length; i += 9) for (const a of [p, n]) for (let k = 0; k < 3; k++) { const q = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = q; } return g; }

// ---------- Den Den Mushi (el caracol teléfono) atravesado en la vía: es bajito, en Libre se brinca ----------
export function dendenmushi() {
  const p = [], PIEL = "#f6d98f", LABIO = "#e2574c", CASCO = "#c98a4b", OSC = "#8f5a2c", y = 0.62;
  p.push([bola(0.9, 0, 0.16, 0.05, 1.18, 0.32, 1.05, 26), PIEL, 0.4], [bola(0.52, 0, 0.5, 0.5, 1.15, 0.86, 0.72, 24), PIEL, 0.45]);
  p.push([bola(0.66, 0, y, -0.36, 1.32, 0.98, 1.02, 28), CASCO, 0.55]); for (const [r, t] of [[0.62, 0.05], [0.4, 0.045], [0.2, 0.04]]) for (const s of [-1, 1]) p.push([aro(r * 0.86, t, s * (0.87 - r * r * 0.72), y, -0.36, "x", 26), OSC, 0.3]);
  p.push([bola(0.34, 0, 1.2, -0.34, 1.2, 0.3, 0.9, 16), "#f2f5fb", 0.4], [tubo([[-0.62, 1.2, -0.3], [-0.5, 1.4, -0.3], [0, 1.46, -0.3], [0.5, 1.4, -0.3], [0.62, 1.2, -0.3]], 0.085, 18), "#24509c", 0.7]); for (const s of [-1, 1]) p.push([cil(0.17, 0.2, 0.16, s * 0.63, 1.2, -0.3, "y", 18), "#24509c", 0.7]);
  for (const s of [-1, 1]) {
    p.push([tubo([[s * 0.2, 0.72, 0.6], [s * 0.27, 0.95, 0.66], [s * 0.3, 1.1, 0.66]], 0.075, 8), PIEL, 0.4], [bola(0.235, s * 0.3, 1.2, 0.68, 1, 1.05, 0.9, 20), "#ffffff", 0.8], [bola(0.075, s * 0.27, 1.14, 0.88, 1, 1.15, 0.5, 12), INK, 0.9]);
    p.push([new THREE.SphereGeometry(0.255, 18, 8, 0, PI * 2, 0, PI * 0.46).rotateX(0.12).translate(s * 0.3, 1.21, 0.68), PIEL, 0.4]); // párpado de sueño
  }
  p.push([tubo([[-0.36, 0.47, 0.8], [-0.18, 0.4, 0.9], [0, 0.43, 0.92], [0.18, 0.4, 0.9], [0.36, 0.47, 0.8]], 0.075, 18), LABIO, 0.6]); for (const s of [-1, 1]) p.push([bola(0.09, s * 0.42, 0.56, 0.78, 1, 0.7, 0.5, 10), "#ffab84"]);
  return junta(p);
}

// ---------- Lo que se elige en el Clásico: la raya que enseña por dónde va a pasar ----------
export function raya() {
  const n = 40, g = new THREE.BufferGeometry(), uv = [], ix = []; for (let i = 0; i <= n; i++) { uv.push(0, i / n, 1, i / n); if (i < n) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const a = new THREE.BufferAttribute(new Float32Array((n + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute("position", a); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  const u = { uBend: bend, t: { value: 0 }, on: { value: 0 } }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, uniforms: u, vertexShader: `uniform vec2 uBend;varying vec2 u;void main(){u=uv;vec3 transformed=position;${PROJECT}}`, fragmentShader: "uniform float t,on;varying vec2 u;void main(){float x=abs(u.x-.5)*2.,f=fract(u.y*11.+x*.5-t),k=smoothstep(.42,.47,f)*smoothstep(1.,.93,x),e=smoothstep(0.,.08,u.y)*smoothstep(1.,.86,u.y);gl_FragColor=vec4(mix(vec3(1.),vec3(1.,.74,.08),on),(k*mix(.55,.98,on)+mix(.08,.28,on))*e);\n#include <colorspace_fragment>\n}" }));
  m.frustumCulled = false; m.renderOrder = 3; m.visible = false;
  /** De `from` a `to` (metros), siguiendo `x(d)`. */
  m.userData.pon = (d, from, to, x, on) => { for (let i = 0; i <= n; i++) { const q = from + ((to - from) * i) / n, c = x(q); a.setXYZ(i * 2, c - 0.5, 0.05, d - q); a.setXYZ(i * 2 + 1, c + 0.5, 0.05, d - q); } a.needsUpdate = true; u.t.value = reloj.value * 2.4; u.on.value += ((on ? 1 : 0) - u.on.value) * 0.3; };
  return m;
}

// ---------- Bomba de Buggy ----------
export function bomba() {
  return junta([[bola(0.8, 0, 0.82, 0, 1, 1, 1, 28), "#23222e", 1], [cil(0.24, 0.28, 0.22, 0, 1.64, 0), ORO, 2], [tubo([[0, 1.72, 0], [0.05, 1.95, 0], [0.24, 2.08, 0.05], [0.3, 2.24, 0.05]], 0.05, 10), CREMA], [aro(0.81, 0.055, 0, 0.82, 0, "y"), ROJO, 0.6], ...calavera(0.5, 0, 0.86, 0.76, { nariz: true })]);
}

// ---------- El globo-circo de Buggy, con su cañón. Mira a +z ----------
export function globo() {
  const g = new THREE.Group(), p = [], R = 2.5, N = 14, prof = many(15, (i) => { const a = -PI / 2 + 0.24 + (i / 14) * (PI - 0.24); return [Math.max(0.001, Math.cos(a) * R * (Math.sin(a) < 0 ? 0.55 + 0.45 * Math.cos(a) ** 0.6 : 1)), Math.sin(a) * R * (Math.sin(a) < 0 ? 1.18 : 0.94)]; });
  for (let i = 0; i < N; i++) p.push([torno(prof, 3, (i / N) * PI * 2, (PI * 2) / N).translate(0, 6.6, 0), i % 2 ? CREMA : ROJO, 0.35]);
  p.push([aro(R * 1.0, 0.09, 0, 6.6, 0, "y", 40), ORO, 2], [bola(0.2, 0, 9.05, 0), ORO, 2], ...calavera(1.25, 0, 7.0, 2.42, { nariz: true }));
  for (let i = 0; i < N; i++) { const a = ((i + 0.5) / N) * PI * 2; p.push([placa([[-0.42, 0], [0.42, 0], [0, -0.62]], 0.05, 0.01).rotateY(a).translate(Math.sin(a) * 2.5, 6.5, Math.cos(a) * 2.5), i % 2 ? "#3f8ae8" : ORO, 0.2]); }
  for (const [x, z] of [[-1, -0.7], [1, -0.7], [-1, 0.7], [1, 0.7]]) p.push([tubo([[x * 1.05, 1.2, z], [x * 1.0, 2.6, z * 1.1], [x * 0.75, 3.9, z * 0.9]], 0.035, 8), MADERA]);
  p.push([aro(0.98, 0.07, 0, 3.86, 0, "y"), ORO, 2]);
  p.push([box(2.4, 0.95, 1.7, 0, 0.62, 0, 0.16), MADERA], [box(2.56, 0.14, 1.86, 0, 1.12, 0, 0.05), ORO, 2], [box(2.56, 0.12, 1.86, 0, 0.2, 0, 0.05), ORO, 2]); for (const x of [-0.95, -0.48, 0, 0.48, 0.95]) p.push([box(0.24, 0.72, 0.05, x, 0.64, 0.87, 0.02), x % 0.95 ? ROJO : "#3f8ae8", 0.3]);
  g.add(malla(junta(p), 0.055));
  const c = junta([[cil(0.42, 0.34, 1.5, 0, 0, 0.55, "z", 24), HIERRO, 2], [cil(0.5, 0.5, 0.2, 0, 0, 1.28, "z", 24), ORO, 2], [cil(0.34, 0.34, 0.06, 0, 0, 1.37, "z", 24), INK], [bola(0.4, 0, 0, -0.2), HIERRO, 2], [cil(0.44, 0.44, 0.12, 0, 0, 0.3, "z", 24), ORO, 2]]), cannon = malla(c, 0.045); cannon.position.set(0.85, 1.2, 0.8); cannon.rotation.x = 0.42; g.add(cannon); g.userData.cannon = cannon; return g;
}

// ---------- Lo que se agarra ----------
export const moneda = () => junta([[cil(0.5, 0.5, 0.12, 0, 0, 0, "z", 28), "#f5a81c", 2], [aro(0.5, 0.085, 0, 0, 0, "z", 30), ORO, 2], ...[1, -1].flatMap((s) => [[box(0.09, 0.56, 0.06, -0.12, 0, s * 0.08, 0.02), "#fff3b8"], [aro(0.135, 0.045, 0.03, 0.12, s * 0.08, "z", 14), "#fff3b8"], [aro(0.15, 0.045, 0.04, -0.14, s * 0.08, "z", 14), "#fff3b8"], [box(0.06, 0.78, 0.05, 0.02, 0, s * 0.08, 0.02), "#fff3b8"]])]);
export const cofre = () => junta([[box(1.25, 0.6, 0.85, 0, 0.34, 0, 0.07), MADERA, 0.2], [cil(0.43, 0.43, 1.25, 0, 0, 0, "x", 24).scale(1, 0.9, 1).translate(0, 1.02, -0.34).rotateX(0), "#8d4f22", 0.2], ...[-0.45, 0.45].flatMap((x) => [[box(0.15, 0.66, 0.92, x, 0.34, 0, 0.03), ORO, 2], [cil(0.47, 0.47, 0.15, x, 0, 0, "x", 24).scale(1, 0.9, 1).translate(0, 1.02, -0.34), ORO, 2]]), [box(1.32, 0.1, 0.92, 0, 0.64, 0, 0.03), ORO, 2], [box(0.26, 0.3, 0.1, 0, 0.5, 0.45, 0.04), ORO, 2], ...many(15, (i) => [cil(0.17, 0.17, 0.06, 0, 0, 0, "y", 14).rotateX(Math.sin(i * 7) * 0.7).rotateZ(Math.cos(i * 5) * 0.6).translate(-0.46 + ((i * 0.37) % 0.92), 0.78 + ((i * 0.13) % 0.2), 0.02 + ((i * 0.23) % 0.34)), ORO, 2]), [bola(0.12, 0.28, 0.98, 0.3, 1, 1, 1, 6), "#ff3f6e", 1], [bola(0.11, -0.3, 0.96, 0.32, 1, 1, 1, 6), "#2fd08a", 1]]);
export const cola = () => junta([[torno([[0, 0], [0.34, 0], [0.38, 0.06], [0.38, 0.5], [0.33, 0.62], [0.33, 0.95], [0.38, 1.08], [0.36, 1.25], [0.16, 1.62], [0.13, 1.95], [0, 1.95]], 24), "#6b2413", 1], [cil(0.355, 0.355, 0.4, 0, 0.78, 0, "y", 24), ROJO, 0.6], [cil(0.365, 0.365, 0.06, 0, 1.0, 0, "y", 24), "#ffffff"], [cil(0.365, 0.365, 0.06, 0, 0.56, 0, "y", 24), "#ffffff"], [cil(0.17, 0.17, 0.14, 0, 1.98, 0, "y", 16), ORO, 2], ...[0, 1].map((k) => [placa(many(10, (i) => { const a = (i / 10) * PI * 2 + PI / 2, r = i % 2 ? 0.085 : 0.2; return [Math.cos(a) * r, Math.sin(a) * r]; }), 0.04, 0.005).translate(0, 0.78, 0.36).rotateY(k * PI), "#fff6b8"])]);
export function arco() {
  const p = []; for (const s of [-1, 1]) { p.push([cil(0.17, 0.2, 2.7, s * 1.2, 1.35, 0), ORO, 2], [box(0.62, 0.3, 0.62, s * 1.2, 0.15, 0, 0.08), "#e39a1c", 2]); for (const y of [0.75, 1.5, 2.25]) p.push([cil(0.22, 0.22, 0.13, s * 1.2, y, 0), ROJO, 0.6]); p.push([bola(0.27, s * 1.2, 2.86, 0), ORO, 2]); }
  p.push([new THREE.TorusGeometry(1.2, 0.18, 10, 30, PI).translate(0, 2.8, 0), ORO, 2], [box(1.0, 1.3, 0.16, 0, 4.35, 0, 0.1).rotateZ(0), "#ffffff", 0.4], [box(1.14, 1.44, 0.1, 0, 4.35, -0.04, 0.12), ORO, 2], [placa(many(10, (i) => { const a = (i / 10) * PI * 2 + PI / 2, r = i % 2 ? 0.17 : 0.4; return [Math.cos(a) * r, Math.sin(a) * r]; }), 0.08, 0.02).translate(0, 4.35, 0.12), ROJO, 0.5]); return junta(p);
}

// ---------- Cielo y mar ----------
const RUIDO = "float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}";
export function cielo() {
  const u = { t: reloj, top: { value: new THREE.Color() }, low: luz.fogC, day: { value: 1 } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(380, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u, vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform vec3 top,low;uniform float t,day;varying vec3 d;${RUIDO}
float nube(vec2 u,float s){float q=n(u)*.55+n(u*2.03)*.28+n(u*4.1)*.12+n(u*8.3)*.05;return smoothstep(s,s+.045,q);}
void main(){vec3 D=normalize(d);float y=clamp((D.y+.17)*1.75,0.,1.);vec3 c=mix(low,top,pow(y,.72));vec3 S=normalize(vec3(-.36,.3,-1.));float s=max(0.,dot(D,S));c+=day*(vec3(1.,.86,.56)*pow(s,18.)*.32+vec3(1.,.97,.88)*smoothstep(.9968,.9974,s));
float a=atan(D.x,-D.z);vec2 u=vec2(sin(a)*7.+cos(a)*.6+t*.014,(D.y+.1)*17.);float band=smoothstep(-.1,.02,D.y)*smoothstep(.5,.16,D.y);float k=nube(u,.56)*band,l=nube(u+vec2(-.12,.24),.57)*band;vec3 w=mix(mix(low,vec3(.74,.86,.97),.6),vec3(1.),l);c=mix(c,w,k*day*.96);
gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` })); m.renderOrder = -10; m.frustumCulled = false; return { mesh: m, u };
}
export const SEA = -5;
export function mar() {
  const u = { uBend: bend, t: reloj, off: { value: 0 }, a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, fogC: luz.fogC, near: luz.near, far: luz.far, day: { value: 1 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(360, 240, 44, 70).rotateX(-PI / 2).translate(0, SEA, -90), new THREE.ShaderMaterial({ uniforms: u, vertexShader: `uniform vec2 uBend;uniform float off,t;varying vec2 p;varying float q,w;void main(){p=vec2(position.x,position.z-off);vec3 v=position;w=sin(p.x*.22+t*1.1+sin(p.y*.13)*1.4)*.5+sin(p.y*.31+t*1.5)*.5;v.y+=w*.32;vec4 mvPosition=modelViewMatrix*vec4(v,1.);q=-mvPosition.z;${BEND}gl_Position=projectionMatrix*mvPosition;}`, fragmentShader: `uniform vec3 a,b,fogC;uniform float t,near,far,day;varying vec2 p;varying float q,w;${RUIDO}
void main(){float m=n(p*.055+vec2(t*.04,0.));vec3 c=mix(b,a,smoothstep(.2,.8,m)*.75+w*.16+.1);
vec2 u=p*vec2(.5,.8)+vec2(sin(p.y*.4+t*.7),cos(p.x*.35+t*.6))*.45;float e=abs(n(u+t*.12)-.5)+abs(n(u*1.7-t*.16)-.5)*.6,l=smoothstep(.075,.03,e);c=mix(c,mix(a,vec3(1.),.75),l*(1.-smoothstep(28.,95.,q))*.8);
float g=smoothstep(.8,.86,n(p*vec2(1.2,.5)+t*.5))*smoothstep(20.,70.,q)*day;c=mix(c,vec3(1.,.98,.86),g*.55);c=mix(c,fogC,smoothstep(near,far,q));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` })); m.frustumCulled = false; return { mesh: m, u };
}
/** Lo que se ve en el horizonte, al final de la vía: Water 7 con su fuente gigante · el volcán de Little Garden. */
export function horizontes() {
  const W = 1024, H = 640, haze = (x, col) => { x.globalCompositeOperation = "source-atop"; const g = x.createLinearGradient(0, 60, 0, H); g.addColorStop(0, col + "38"); g.addColorStop(0.55, col + "70"); g.addColorStop(1, col + "ff"); x.fillStyle = g; x.fillRect(0, 0, W, H); x.globalCompositeOperation = "source-over"; };
  const water7 = lienzo(W, H, (x) => {
    let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, C = W / 2;
    x.lineCap = "round"; for (let i = -4; i <= 4; i++) { x.strokeStyle = i % 2 ? "#e9fbff" : "#ffffff"; x.lineWidth = 11 - Math.abs(i); x.beginPath(); x.moveTo(C + i * 4, 190); x.quadraticCurveTo(C + i * 20, 40 + Math.abs(i) * 12, C + i * 44, 210 + Math.abs(i) * 10); x.stroke(); }
    const tier = (w, y, h, n, arch) => { x.fillStyle = "#cfe0ee"; x.beginPath(); x.moveTo(C - w / 2, y); x.lineTo(C + w / 2, y); x.lineTo(C + w / 2 + 14, y + h); x.lineTo(C - w / 2 - 14, y + h); x.fill(); x.fillStyle = "#8fb0cd"; for (let i = 0; i < arch; i++) { const q = C - w / 2 + ((i + 0.5) * w) / arch, a = (w / arch) * 0.3; x.beginPath(); x.arc(q, y + h * 0.55, a, Math.PI, 0); x.lineTo(q + a, y + h); x.lineTo(q - a, y + h); x.fill(); } x.fillStyle = "#eef6fb"; x.fillRect(C - w / 2 - 5, y - 5, w + 10, 9);
      for (let i = 0; i < n; i++) { const q = C - w / 2 + 6 + r() * (w - 34), a = 16 + r() * 16, b = 20 + r() * 30; x.fillStyle = ["#f6ead2", "#e9d6c0", "#dfe9ef", "#f3dcc0"][i % 4]; x.fillRect(q, y - b, a, b); x.fillStyle = ["#c8694c", "#4f86b8", "#b5573f"][i % 3]; x.beginPath(); x.moveTo(q - 4, y - b); x.lineTo(q + a / 2, y - b - 15); x.lineTo(q + a + 4, y - b); x.fill(); x.fillStyle = "#6d8fae"; x.fillRect(q + a / 2 - 2, y - b + 8, 5, 8); } };
    tier(120, 230, 60, 4, 3); tier(250, 300, 66, 10, 6); tier(430, 378, 76, 18, 10); tier(640, 466, 90, 26, 14); x.fillStyle = "#dff3fb"; for (const q of [-150, -70, 60, 145]) x.fillRect(C + q, 372, 9, 180); x.fillStyle = "#b9d3e4"; x.fillRect(C - 350, 550, 700, 90); x.fillStyle = "#e8f4fa"; x.fillRect(C - 30, 160, 60, 74); x.beginPath(); x.ellipse(C, 196, 56, 16, 0, 0, 7); x.fill(); haze(x, "#bfe6f5");
  });
  const little = lienzo(W, H, (x) => {
    const C = W / 2, sil = (c, f) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= W; i += 8) x.lineTo(i, f(i)); x.lineTo(W, H); x.fill(); };
    x.fillStyle = "#ffffffc0"; for (const [a, b, c] of [[C + 10, 110, 40], [C + 50, 78, 50], [C + 104, 52, 58], [C + 170, 44, 46]]) { x.beginPath(); x.arc(a, b, c, 0, 7); x.fill(); }
    sil("#8a9c8a", (i) => { const d = Math.abs(i - C); return d < 46 ? 170 : 170 + (d - 46) ** 0.86 * 1.75; }); x.fillStyle = "#ff8b4a"; x.beginPath(); x.ellipse(C, 171, 45, 8, 0, 0, 7); x.fill(); for (const [a, l] of [[-16, 120], [14, 170], [34, 90]]) { x.strokeStyle = "#ff7a3a"; x.lineWidth = 9; x.lineCap = "round"; x.beginPath(); x.moveTo(C + a, 174); x.quadraticCurveTo(C + a * 1.3, 174 + l / 2, C + a * 2.4, 174 + l); x.stroke(); }
    sil("#6fa87c", (i) => 470 + Math.sin(i * 0.021) * 22 + Math.sin(i * 0.07) * 9); // cuellos de dinosaurio asomados
    x.strokeStyle = "#5d9470"; x.lineCap = "round"; for (const [a, h, q] of [[250, 150, 1], [330, 100, 1], [790, 170, -1]]) { x.lineWidth = 22; x.beginPath(); x.moveTo(a, 520); x.bezierCurveTo(a + q * 6, 520 - h * 0.6, a - q * 18, 520 - h, a + q * 26, 516 - h); x.stroke(); x.lineWidth = 18; x.beginPath(); x.moveTo(a + q * 26, 516 - h); x.lineTo(a + q * 48, 522 - h); x.stroke(); }
    sil("#578f66", (i) => 520 + Math.sin(i * 0.034 + 2) * 16 + Math.sin(i * 0.11) * 8); haze(x, "#cdeccb");
  });
  return [water7, little].map((map) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(190, 119), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false })); m.renderOrder = -9; m.frustumCulled = false; return m; });
}

// ---------- Calcomanías del piso ----------
export const piso = (map, o = {}) => curva(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, ...o }));
const redondo = (stops) => lienzo(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 63); for (const [s, k] of stops) r.addColorStop(s, k); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
export const DIBUJOS = {
  sombra: redondo([[0, "#0a1230c0"], [0.55, "#0a123088"], [1, "#0a123000"]]),
  mira: lienzo(256, 256, (x) => { x.translate(128, 128); x.fillStyle = "#ff1f1f55"; x.beginPath(); x.arc(0, 0, 112, 0, 7); x.fill(); for (const [r, w, c] of [[108, 16, "#ffffff"], [108, 9, "#ff1f1f"], [58, 9, "#ff1f1f"]]) { x.lineWidth = w; x.strokeStyle = c; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); } x.fillStyle = "#ff1f1f"; for (let i = 0; i < 4; i++) { x.rotate(Math.PI / 2); x.fillRect(-6, -122, 12, 52); } }),
  brinca: lienzo(128, 384, (x) => { x.lineJoin = x.lineCap = "round"; for (let i = 0; i < 4; i++) { const y = 60 + i * 92; for (const [w, c] of [[30, "#14110f"], [19, "#ffd22e"]]) { x.lineWidth = w; x.strokeStyle = c; x.globalAlpha = 1 - i * 0.17; x.beginPath(); x.moveTo(24, y + 32); x.lineTo(64, y); x.lineTo(104, y + 32); x.stroke(); } } }),
  dorada: lienzo(64, 512, (g) => { const f = g.createLinearGradient(0, 0, 0, 512); f.addColorStop(0, "#ffc62e00"); f.addColorStop(0.15, "#ffc62ec0"); f.addColorStop(0.85, "#ffc62ec0"); f.addColorStop(1, "#ffc62e00"); g.fillStyle = f; g.fillRect(0, 0, 64, 512); g.strokeStyle = "#fff8dc"; g.lineWidth = 9; for (let y = 60; y < 480; y += 52) { g.beginPath(); g.moveTo(10, y + 22); g.lineTo(32, y); g.lineTo(54, y + 22); g.stroke(); } }),
  aro: lienzo(256, 256, (x) => { const g = x.createRadialGradient(128, 128, 78, 128, 128, 126); g.addColorStop(0, "#fff0"); g.addColorStop(0.72, "#ffff"); g.addColorStop(0.86, "#ffff"); g.addColorStop(1, "#fff0"); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }),
  boom: lienzo(256, 256, (x) => { const pico = (r, R, c, n = 13) => { x.fillStyle = c; x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * 6.283, q = i % 2 ? r : R * (0.86 + 0.14 * Math.sin(i * 5)); x.lineTo(128 + Math.cos(a) * q, 128 + Math.sin(a) * q); } x.fill(); }; pico(78, 126, INK); pico(72, 114, "#ff5a2c"); pico(56, 92, "#ffb22e"); pico(34, 64, "#fff6c0"); }),
  halo: redondo([[0, "#fff6c0ff"], [0.3, "#ffd34d99"], [1, "#ffd34d00"]]),
};

// ---------- Efectos ----------
export function efectos(scene, camera, renderer) {
  const PN = 380, bits = many(PN, () => ({ life: 0 })), pos = new Float32Array(PN * 3).fill(-99), col = new Float32Array(PN * 3), info = new Float32Array(PN * 3), geo = new THREE.BufferGeometry(), U = { s: { value: 1 } }; let next = 0;
  for (const [n, a] of [["position", pos], ["aCol", col], ["aInfo", info]]) geo.setAttribute(n, new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
  const cloud = new THREE.Points(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: "attribute vec3 aCol,aInfo;uniform float s;varying vec3 c,k;void main(){c=aCol;k=aInfo;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(160.,aInfo.x*s/max(.5,-p.z));}", fragmentShader: "varying vec3 c,k;void main(){vec2 p=abs(gl_PointCoord-.5)*2.;if(k.z>1.5){float m=max(p.x,p.y);if(m>.8)discard;gl_FragColor=vec4(m>.56?vec3(.006):c,k.y);}else{float d=pow(p.x,.6)+pow(p.y,.6);if(d>1.)discard;gl_FragColor=vec4(mix(vec3(1.),c,smoothstep(.1,.6,d)),k.y);}\n#include <colorspace_fragment>\n}" })); cloud.frustumCulled = false; cloud.renderOrder = 5; scene.add(cloud);
  /** Estrellitas (kind 1) o astillas (kind 2). */
  function brillos(at, n, colors, { kind = 1, up = 3, spread = 2, size = 0.3, life = 0.8, grav = 5, back = 0 } = {}) { const list = [].concat(colors).map((c) => new THREE.Color(c)); if (calm) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) { next = (next + 1) % PN; const q = life * (0.6 + Math.random() * 0.7); Object.assign(bits[next], { x: at.x + (Math.random() - 0.5) * 0.5, y: at.y, z: at.z + (Math.random() - 0.5) * 0.5, vx: (Math.random() - 0.5) * 2 * spread, vy: up * (0.3 + Math.random()), vz: (Math.random() - 0.5) * spread + back, life: q, all: q, size: size * (0.6 + Math.random() * 0.8), kind, grav }); list[i % list.length].toArray(col, next * 3); } geo.attributes.aCol.needsUpdate = true; }
  // Humo de caricatura: bolas con sombra y contorno que se encogen
  const HN = 90, puffs = many(HN, () => ({ life: 0 })), hg = junta([[bola(1, 0, 0, 0, 1, 1, 1, 12), "#ffffff"]]), hm = pinta(true); let hn = 0; const smoke = muchas(hg, HN, 0.03, hm); for (const m of smoke) { m.count = HN; scene.add(m); } const tones = new THREE.InstancedBufferAttribute(new Float32Array(HN * 3).fill(1), 3); hg.setAttribute("aTone", tones); hm.vertexShader = hm.vertexShader.replace("attribute vec3 color;", "attribute vec3 color,aTone;").replace("vC=color;", "vC=color*aTone;");
  function humo(at, { n = 1, r = 0.4, up = 2, spread = 0.4, back = 0, life = 0.8, color = "#ffffff", grow = 1.6 } = {}) { const c = new THREE.Color(color); if (calm) n = Math.ceil(n / 2); for (let i = 0; i < n; i++) { hn = (hn + 1) % HN; const q = life * (0.7 + Math.random() * 0.6); Object.assign(puffs[hn], { x: at.x + (Math.random() - 0.5) * spread * 0.5, y: at.y, z: at.z + (Math.random() - 0.5) * spread * 0.5, vx: (Math.random() - 0.5) * 2 * spread, vy: up * (0.7 + Math.random() * 0.6), vz: (Math.random() - 0.5) * spread + back, r: r * (0.7 + Math.random() * 0.6), life: q, all: q, grow }); c.toArray(tones.array, hn * 3); } tones.needsUpdate = true; }
  // Letreros que miran a la cámara (¡bum!, aros)
  const sprites = many(16, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false })); m.visible = false; m.renderOrder = 6; m.userData = { t: 1, all: 1 }; scene.add(m); return m; }); let sn = 0;
  function golpe(map, at, { size = 3, life = 0.35, from = 0.3, color = "#ffffff", flat = false, back = 0 } = {}) { const m = sprites[(sn = (sn + 1) % sprites.length)]; m.material.map = map; m.material.color.set(color); m.material.depthTest = flat; m.material.needsUpdate = true; m.position.copy(at); m.userData = { t: 0, all: life, size, from, back, flat, turn: Math.random() * 6 }; m.visible = true; }
  // Rayas de velocidad
  const LN = 70, lp = [], ls = []; for (let i = 0; i < LN; i++) { const a = Math.random() * PI * 2, r = 5.5 + Math.random() * 6, x = Math.cos(a) * r, y = Math.sin(a) * r, z = Math.random(), w = 0.03 + Math.random() * 0.05, tx = -Math.sin(a) * w, ty = Math.cos(a) * w; for (const [k, e] of [[-1, 0], [1, 0], [-1, 1], [1, 0], [1, 1], [-1, 1]]) { lp.push(x + tx * k, y + ty * k, e); ls.push(z); } }
  const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute("z0", new THREE.Float32BufferAttribute(ls, 1)); const lines = new THREE.Mesh(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { p: { value: 0 }, a: { value: 0 } }, vertexShader: "attribute float z0;uniform float p,a;varying float o;void main(){float z=-46.+fract(z0+p)*44.;vec3 v=vec3(position.xy,z-position.z*(3.+a*7.));o=(1.-position.z)*smoothstep(-46.,-24.,z)*smoothstep(-3.,-9.,z);gl_Position=projectionMatrix*vec4(v,1.);}", fragmentShader: "uniform float a;varying float o;void main(){gl_FragColor=vec4(1.,1.,1.,o*a);}" })); lines.frustumCulled = false; lines.renderOrder = 7; scene.add(lines);
  const M = new THREE.Matrix4();
  return { brillos, humo, golpe, cloud,
    update(dt, velocidad, rush) {
      U.s.value = renderer.domElement.height / (2 * Math.tan((camera.fov * PI) / 360));
      bits.forEach((p, i) => { if (p.life > 0) { p.life -= dt; p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; } const q = p.life > 0 ? p.life / p.all : 0; pos.set(q ? [p.x, p.y, p.z] : [0, -99, 0], i * 3); info.set([p.size || 0, q > 0.5 ? 1 : q * 2, p.kind || 0], i * 3); }); geo.attributes.position.needsUpdate = geo.attributes.aInfo.needsUpdate = true;
      puffs.forEach((p, i) => { if (p.life > 0) { p.life -= dt; p.vy *= 1 - 1.6 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; } const q = p.life > 0 ? 1 - p.life / p.all : 1, s = q >= 1 ? 0 : p.r * (1 + (p.grow - 1) * q) * Math.min(1, (1 - q) * 2.6) * Math.min(1, Math.max(0, (6.5 - p.z) / 3.5)); // cerca de la cámara desaparece: nunca tapa la vía
         M.makeScale(s, s, s).setPosition(p.x || 0, s ? p.y : -99, p.z || 0); smoke[0].setMatrixAt(i, M); }); smoke[0].instanceMatrix.needsUpdate = true;
      for (const m of sprites) if (m.visible) { const u = m.userData; u.t += dt; const q = u.t / u.all; if (q >= 1) { m.visible = false; continue; } const e = 1 - (1 - q) ** 3; m.position.z += u.back * dt; m.scale.setScalar(u.size * (u.from + (1 - u.from) * e)); m.material.opacity = Math.min(1, (1 - q) * 2.2); if (u.flat) m.rotation.set(-PI / 2, 0, 0); else { m.quaternion.copy(camera.quaternion); m.rotateZ(u.turn); } }
      lines.material.uniforms.p.value = (lines.material.uniforms.p.value + (velocidad * dt) / 44) % 1; lines.material.uniforms.a.value += (rush - lines.material.uniforms.a.value) * Math.min(1, dt * 7); lines.visible = lines.material.uniforms.a.value > 0.02;
    } };
}
