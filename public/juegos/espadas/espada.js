// Las espadas de «Duelo de espadas», hechas con código: la katana de Zoro (Enma) y la Yoru de Mihawk, más la estela que dejan y la banda de tela
// del color de cada quien. En su propio espacio la hoja va hacia +y, el filo hacia +x y el puño está en el origen.
import * as THREE from "three";
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));

/** Una hoja: `borde(k)` = [lomo, filo] de la puntas a la base (k 0 → 1), con `grueso` en medio. */
function hoja(largo, y0, borde, curva, grueso, n = 26) {
  const pos = [], idx = []; for (let i = 0; i <= n; i++) { const k = i / n, y = y0 + k * largo, c = curva(k), [a, b] = borde(k), m = a + (b - a) * 0.42, g = grueso * (1 - k * 0.45) * (k > 0.985 ? 0.2 : 1); pos.push(a + c, y, 0, m + c, y, g, b + c, y, 0, m + c, y, -g); }
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const q = i * 4 + j, w = i * 4 + ((j + 1) % 4); idx.push(q, w, q + 4, w, w + 4, q + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
/** La misma hoja con sus caras planas de verdad: a lo largo es lisa y el lomo y el filo quedan marcados. Es lo que hace que el acero refleje como espejo. */
function caras(g, n) {
  const p = g.attributes.position.array, pos = [], idx = []; for (let j = 0; j < 4; j++) { const b = pos.length / 3; for (let i = 0; i <= n; i++) for (const w of [j, (j + 1) % 4]) { const q = (i * 4 + w) * 3; pos.push(p[q], p[q + 1], p[q + 2]); } for (let i = 0; i < n; i++) { const q = b + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
  const f = new THREE.BufferGeometry(); f.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); f.setIndex(idx); f.computeVertexNormals(); return f;
}
/** Solo la orilla que corta: una tira que brilla. */
function filo(largo, y0, borde, curva, ancho, z, n = 26) {
  const pos = [], idx = []; for (const s of [1, -1]) { const base = pos.length / 3; for (let i = 0; i <= n; i++) { const k = i / n, y = y0 + k * largo, c = curva(k), [a, b] = borde(k), w = Math.min(ancho, (b - a) * 0.6), onda = Math.sin(k * 34) * w * 0.16; pos.push(b + c + 0.003, y, s * 0.004, b + c - w + onda, y, s * z * (1 - k * 0.4)); } for (let i = 0; i < n; i++) { const q = base + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const LARGO = { enma: 1.5, yoru: 1.95 };
export function crearEspada({ tipo, color, toon, contorno, tinta, real, ligero }) {
  const root = new THREE.Group(), T = LARGO[tipo], brillo = { value: 0 }, pon = (geo, mat, line = 0) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; root.add(m); if (line) { const o = new THREE.Mesh(geo, contorno(line)); o.frustumCulled = false; root.add(o); } return m; };
  // En la versión ligera la hoja no refleja el lugar: un brillo de mentiras la recorre cuando se mueve.
  const aceroL = (c1, c2, c3) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { a: { value: new THREE.Color(c1) }, b: { value: new THREE.Color(c2) }, c: { value: new THREE.Color(c3) }, L: { value: T }, brillo, uTinta: tinta.k }, vertexShader: "varying vec3 n,p,v;void main(){p=position;vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*q;}", fragmentShader: "uniform vec3 a,b,c;uniform float L,brillo,uTinta;varying vec3 n,p,v;void main(){vec3 N=normalize(n),W=normalize(v);if(dot(N,W)<0.)N=-N;float d=dot(N,normalize(vec3(.3,.8,.55))),r=pow(max(0.,dot(reflect(-W,N),normalize(vec3(.2,.6,.75)))),6.);vec3 o=mix(b,a,smoothstep(-.1,.35,d));o=mix(o,c,smoothstep(.25,.7,r));float g=abs(p.y/L-brillo*1.4+.2)*9.;o=mix(o,vec3(1.),max(0.,1.-g)*step(.001,brillo));o=mix(o,vec3(1.,.98,.94),uTinta);gl_FragColor=vec4(o,1.);\n#include <colorspace_fragment>\n}" });
  /** Acero de verdad: refleja la luna, los faroles y los torii. `luz` = lo que brilla solo, para que nunca se pierda en lo oscuro. */
  const acero = (c, rough, luz, k, de) => real({ color: c, metalness: 1, roughness: rough, side: THREE.DoubleSide }, { negra: "hoja", brillo: k, uniforms: { brillo }, extra: { clipping_planes_pars_fragment: "uniform float brillo;", roughnessmap_fragment: "roughnessFactor += (nP(vec2(vSitio.x * 160., vSitio.y * 3.)) - .5) * .08;", emissivemap_fragment: `totalEmissiveRadiance += vec3(${new THREE.Color(luz).toArray().map((q) => q.toFixed(3)).join(",")}) + vec3(1.6) * max(0., 1. - abs(vSitio.y / ${T.toFixed(2)} - brillo * 1.4 + .2) * 9.) * step(.001, brillo);` } }, () => aceroL(...de));
  const oro = (c, simple = c) => real({ color: c, metalness: 1, roughness: 0.26, emissive: "#6b3d04", emissiveIntensity: 0.5 }, { brillo: 1.5 }, () => toon(simple));
  if (tipo === "enma") { // katana: ancha y limpia, lomo morado casi negro, filo de plata con su onda, guarda de flor y puño trenzado
    const borde = (k) => [-0.078, k > 0.91 ? 0.082 - ((k - 0.91) / 0.09) ** 1.7 * 0.158 : 0.082], curva = (k) => -0.13 * k * k + 0.025 * k, g = hoja(T - 0.2, 0.2, borde, curva, 0.028, 34); g.computeVertexNormals();
    pon(ligero ? g : caras(g, 34), acero("#a791f0", 0.2, "#33256a", 1.25, ["#6a4fb0", "#3a2a6b", "#c3a9ff"])); pon(g, contorno(0.02)); pon(filo(T - 0.21, 0.2, borde, curva, 0.088, 0.031, 46), acero("#ffffff", 0.16, "#9aa3c4", 1.3, ["#ffffff", "#d3dcf5", "#ffffff"]));
    const flor = new THREE.Shape(); for (let i = 0; i <= 72; i++) { const h = (i / 72) * Math.PI * 2, r = 0.148 + 0.022 * Math.cos(h * 4); flor[i ? "lineTo" : "moveTo"](Math.cos(h) * r, Math.sin(h) * r); }
    pon(new THREE.ExtrudeGeometry(flor, { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, 0.148, 0), oro("#f7c65a", "#f2bd3c"), 0.018); pon(new THREE.CylinderGeometry(0.084, 0.074, 0.075, 18).scale(1, 1, 0.52).translate(0.002, 0.225, 0), oro("#ffdb7a", "#ffd65e"), 0.012);
    pon(new THREE.CapsuleGeometry(0.058, 0.4, 6, 16).scale(1, 1, 0.84).translate(0, -0.08, 0), toon("#f6f1e6"), 0.02); // piel blanca y, encima, la trenza: dos listones que se cruzan
    for (const s of [1, -1]) { const linea = new THREE.CatmullRomCurve3(many(61, (i) => { const h = (i / 60) * Math.PI * 5 * s; return V(Math.sin(h) * 0.06, 0.125 - (i / 60) * 0.41, Math.cos(h) * 0.051); })); pon(new THREE.TubeGeometry(linea, 90, 0.0165, 6), toon(color)); }
    pon(new THREE.CylinderGeometry(0.066, 0.06, 0.07, 16).scale(1, 1, 0.86).translate(0, -0.33, 0), oro("#f7c65a", "#f2bd3c"), 0.014); pon(new THREE.CylinderGeometry(0.066, 0.066, 0.03, 16).scale(1, 1, 0.86).translate(0, 0.128, 0), oro("#f7c65a", "#f2bd3c"));
  } else { // Yoru: la gran hoja negra, en forma de cruz
    const borde = (k) => [-0.085 - 0.03 * Math.sin(k * 3.1), k > 0.86 ? 0.11 - ((k - 0.86) / 0.14) ** 1.5 * 0.23 : 0.085 + k * 0.03], curva = (k) => -0.07 * k * k, g = hoja(T - 0.24, 0.24, borde, curva, 0.036); g.computeVertexNormals();
    pon(ligero ? g : caras(g, 26), acero("#6a6280", 0.15, "#120d1e", 1.1, ["#4a4060", "#1c1729", "#b9a4e8"])); pon(g, contorno(0.019)); pon(filo(T - 0.25, 0.24, borde, curva, 0.06, 0.022), acero("#f0eaff", 0.16, "#8a7cb8", 1.3, ["#d9c7ff", "#8e7ac0", "#ffffff"]));
    const guarda = new THREE.Shape(); guarda.moveTo(-0.46, 0.3); guarda.quadraticCurveTo(-0.3, 0.12, 0, 0.13); guarda.quadraticCurveTo(0.3, 0.12, 0.46, 0.3); guarda.quadraticCurveTo(0.36, 0.14, 0.13, 0.27); guarda.lineTo(-0.13, 0.27); guarda.quadraticCurveTo(-0.36, 0.14, -0.46, 0.3); pon(new THREE.ExtrudeGeometry(guarda, { depth: 0.07, bevelEnabled: true, bevelSize: 0.016, bevelThickness: 0.016, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -0.035), oro("#f7c65a", "#f4c04a"), 0.02);
    pon(new THREE.SphereGeometry(0.05, 12, 10).scale(1, 1.2, 0.8).translate(0, 0.2, 0.05), toon(color), 0.01); pon(new THREE.CapsuleGeometry(0.052, 0.4, 6, 14).translate(0, -0.1, 0), toon("#3b2f52"), 0.018); for (let i = 0; i < 4; i++) pon(new THREE.TorusGeometry(0.054, 0.013, 6, 18).rotateX(Math.PI / 2).translate(0, 0.05 - i * 0.1, 0), oro("#f7c65a", "#f4c04a")); pon(new THREE.SphereGeometry(0.075, 14, 10).translate(0, -0.36, 0), oro("#f7c65a", "#f4c04a"), 0.016);
  }
  return { root, tipo, largo: T, punta: (o = V()) => o.set(tipo === "enma" ? -0.18 : -0.07, T, 0).applyMatrix4(root.matrixWorld), raiz: (o = V()) => o.set(0, T * 0.3, 0).applyMatrix4(root.matrixWorld), brillo };
}

/** La estela del filo: una cinta de luz entre la punta y media hoja, que se deshace sola. */
export function crearEstela({ scene, color }) {
  const N = 56, pos = new Float32Array(N * 6), al = new Float32Array(N * 2), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("al", new THREE.BufferAttribute(al, 1)); g.setIndex(many(N - 1, (i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
  const mat = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { c: { value: new THREE.Color(color) } }, vertexShader: "attribute float al;varying float a;varying float b;void main(){a=al;b=mod(float(gl_VertexID),2.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "uniform vec3 c;varying float a,b;void main(){float k=a*smoothstep(1.,.1,b);gl_FragColor=vec4(mix(c,vec3(1.),smoothstep(.45,.95,k)),min(1.,k*1.25));\n#include <colorspace_fragment>\n}" }), m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 7; m.visible = false; scene.add(m); const pts = [];
  return { root: m, limpia() { pts.length = 0; }, mueve(dt, punta, raiz, on) {
    for (const p of pts) p.k -= dt * 3.4; while (pts.length && pts.at(-1).k <= 0) pts.pop(); if (on) { // entre un cuadro y otro la hoja da un arco, no una recta
      const u = pts[0], S = u ? 6 : 1; for (let i = 1; i <= S; i++) { const h = i / S, b = u ? u.b.clone().lerp(raiz, h) : raiz.clone(), a = u ? u.a.clone().lerp(punta, h) : punta.clone(); if (u) { const L = u.a.distanceTo(u.b) * (1 - h) + punta.distanceTo(raiz) * h; a.sub(b).setLength(L).add(b); } pts.unshift({ a, b, k: u ? u.k + (1 - u.k) * h : 1 }); } while (pts.length > N) pts.pop();
    } m.visible = pts.length > 1; if (!m.visible) return;
    for (let i = 0; i < N; i++) { const p = pts[Math.min(i, pts.length - 1)]; p.a.toArray(pos, i * 6); p.b.toArray(pos, i * 6 + 3); al[i * 2] = al[i * 2 + 1] = i < pts.length ? p.k : 0; } g.attributes.position.needsUpdate = g.attributes.al.needsUpdate = true;
  } };
}

/** Dos bandas largas de tela que ondean desde el cuello, del color de quien juega. */
export function crearBanda({ scene, color, toon }) {
  const N = 11, tiras = [-1, 1].map((s) => { const p = many(N, () => V()), q = many(N, () => V()), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setIndex(many(N - 1, (i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat()); const m = new THREE.Mesh(g, toon(color, { side: THREE.DoubleSide })), o = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: "#14110f", side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 6 })); o.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 6), 3)); o.geometry.setIndex(g.index); m.frustumCulled = o.frustumCulled = false; scene.add(m, o); return { s, p, q, m, o }; });
  let nueva = true, t = Math.random() * 9; const d = V(), der = V(), atr = V(), up = V(0, 1, 0), lado = V(), dir = V();
  const me = { largo: 1, pon() { nueva = true; }, ver(on) { for (const z of tiras) z.m.visible = z.o.visible = on; }, todo: tiras.flatMap((z) => [z.m, z.o]),
    mueve(dt, { cuello, giro, viento = 1 }) {
      der.set(Math.cos(giro), 0, -Math.sin(giro)); atr.set(-Math.sin(giro), 0, -Math.cos(giro)); const L = (1.35 * me.largo) / (N - 1), steps = Math.max(1, Math.min(4, Math.round(dt / 0.012))), h = Math.min(0.0125, dt / steps);
      for (const z of tiras) {
        const base = d.copy(cuello).addScaledVector(atr, 0.24).addScaledVector(der, z.s * 0.07).clone(); if (nueva) for (let i = 0; i < N; i++) { z.p[i].copy(base).addScaledVector(atr, i * L * 0.7); z.p[i].y -= i * L * 0.7; z.q[i].copy(z.p[i]); }
        if (dt > 0.0005) for (let n = 0; n < steps; n++) { t += h * 0.5; for (let i = 1; i < N; i++) { const a = z.p[i], b = z.q[i]; d.copy(a).sub(b).multiplyScalar(0.965); b.copy(a); a.add(d); a.y -= 5.2 * h * h; const r = Math.sin(t * 6.4 - i * 0.75 + z.s); a.addScaledVector(atr, (4.6 + r * 1.6) * viento * h * h); a.y += Math.sin(t * 5 - i * 0.9 + z.s * 2) * 4.2 * viento * h * h; a.addScaledVector(der, Math.cos(t * 4.3 - i * 0.6 + z.s) * 2.4 * viento * h * h); if (a.y < 0.06) a.y = 0.06; } z.p[0].copy(base); for (let it = 0; it < 6; it++) for (let i = 1; i < N; i++) { const a = z.p[i - 1], b = z.p[i]; d.copy(b).sub(a); const e = d.length() || 1; if (i === 1) b.addScaledVector(d, (L - e) / e); else { a.addScaledVector(d, -((L - e) / e) / 2); b.addScaledVector(d, (L - e) / e / 2); } } }
        const P = z.m.geometry.attributes.position.array, Q = z.o.geometry.attributes.position.array, M = z.m.geometry.attributes.normal.array; for (let i = 0; i < N; i++) { dir.copy(z.p[Math.min(N - 1, i + 1)]).sub(z.p[Math.max(0, i - 1)]).normalize(); lado.crossVectors(dir, der).normalize().lerp(der, 0.4).addScaledVector(up, 0.25).normalize(); const w = 0.062 + (i / (N - 1)) * 0.075; for (const [k, sg] of [[0, 1], [1, -1]]) { const j = i * 6 + k * 3; P[j] = z.p[i].x + lado.x * w * sg; P[j + 1] = z.p[i].y + lado.y * w * sg; P[j + 2] = z.p[i].z + lado.z * w * sg; const W = w + 0.026, fin = i === N - 1 ? 0.026 : i ? 0 : -0.01; Q[j] = z.p[i].x + lado.x * W * sg + dir.x * fin; Q[j + 1] = z.p[i].y + lado.y * W * sg + dir.y * fin; Q[j + 2] = z.p[i].z + lado.z * W * sg + dir.z * fin; M[j] = 0.2; M[j + 1] = 0.75; M[j + 2] = 0.6; } } z.m.geometry.attributes.position.needsUpdate = z.o.geometry.attributes.position.needsUpdate = z.m.geometry.attributes.normal.needsUpdate = true;
      } nueva = false;
    } };
  return me;
}
