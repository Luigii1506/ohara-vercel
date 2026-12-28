// La mano gigante de «Duelo en el Coliseo», hecha con código: palma, cuatro dedos y pulgar que se doblan de verdad (cada dedo es un tubo que se
// vuelve a calcular en cada cuadro), pulsera dorada y el brazo de goma que la une con quien juega.
//   const m = crearMano({ grad, color, lado }) → m.root · m.haz(0 piedra | 1 papel | 2 tijera, golpe?) · m.haki (0–1) · m.tijeretea(0–1) · m.mueve(dt)
// Mide 1 de ancho de palma; el origen es la muñeca, los dedos van hacia +y y la palma ve a +z. `lado` = 1 | −1 (de qué lado queda el pulgar).
import * as THREE from "three";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), suave = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
export const PIEL = "#fdf6f0", INK = "#14110f";
const DEDOS = [{ x: 0.375, y: 0.84, l: 0.8, r: 0.142 }, { x: 0.127, y: 0.89, l: 0.92, r: 0.148 }, { x: -0.125, y: 0.87, l: 0.86, r: 0.143 }, { x: -0.365, y: 0.79, l: 0.7, r: 0.128 }];
const DOBLADO = [1.72, 1.7, 1.15], RECTO = [0.04, 0.09, 0.07];
/** De cada seña: por dedo [cuánto dobla cada nudillo ×3, cuánto se abre] y por dónde va el pulgar. */
const SENAS = [
  { d: [0.02, 0, 0, -0.02].map((s) => [...DOBLADO, s]), p: [[0.3, 0.16, 0.06], [0.6, 0.36, 0.34], [0.36, 0.56, 0.66], [-0.1, 0.55, 0.68]] },
  { d: [0.2, 0.06, -0.08, -0.24].map((s) => [...RECTO, s]), p: [[0.3, 0.16, 0.04], [0.6, 0.34, 0.1], [0.85, 0.56, 0.12], [1.02, 0.82, 0.08]] },
  { d: [[...RECTO, 0.27], [...RECTO, -0.21], [...DOBLADO, 0], [...DOBLADO, -0.02]], p: [[0.3, 0.16, 0.06], [0.52, 0.34, 0.36], [0.16, 0.5, 0.64], [-0.2, 0.52, 0.66]] },
];
const N = 17, M = 14; // anillos y lados de cada dedo

/** Un tubo con punta redonda que se dibuja siguiendo `centro(k)`. */
function tubo(lado) {
  const g = new THREE.BufferGeometry(), n = (N + 1) * M + 1, idx = []; g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const tri = (a, b, c) => idx.push(a, ...(lado > 0 ? [b, c] : [c, b]));
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + ((j + 1) % M); tri(a, b, a + M); tri(b, b + M, a + M); } for (let j = 0; j < M; j++) tri(N * M + j, N * M + ((j + 1) % M), n - 1);
  g.setIndex(idx); return g;
}
const S = V(), T = V(), U = V(), C = V(), Q = V();
/** `pts` = centros (N + 1), `S0` = hacia dónde queda su lado; la punta se redondea sola. */
function llena(g, pts, side, radio, lado) {
  const p = g.attributes.position.array, q = g.attributes.normal.array; let o = 0;
  for (let i = 0; i <= N; i++) {
    T.copy(pts[Math.min(N, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); S.copy(side).addScaledVector(T, -side.dot(T)).normalize(); U.crossVectors(T, S);
    const e = i / N, tip = Math.max(0, (e - 0.8) / 0.2), r = radio * (1 - 0.1 * e) * (i === N ? 0.34 : Math.sqrt(Math.max(0, 1 - tip * tip * 0.92))), slope = tip * tip * 0.95;
    for (let j = 0; j < M; j++, o += 3) { const a = (j / M) * 6.28319, c = Math.cos(a), s = Math.sin(a), x = S.x * c + U.x * s, y = S.y * c + U.y * s, z = S.z * c + U.z * s; p[o] = (pts[i].x + x * r) * lado; p[o + 1] = pts[i].y + y * r; p[o + 2] = pts[i].z + z * r; q[o] = (x * (1 - slope) + T.x * slope) * lado; q[o + 1] = y * (1 - slope) + T.y * slope; q[o + 2] = z * (1 - slope) + T.z * slope; }
    if (i === N) { p[o] = (pts[i].x + T.x * radio * 0.06) * lado; p[o + 1] = pts[i].y + T.y * radio * 0.06; p[o + 2] = pts[i].z + T.z * radio * 0.06; q[o] = T.x * lado; q[o + 1] = T.y; q[o + 2] = T.z; }
  }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
}

/** `pulsera: false` = la mano sola (en «¡Devuélvela!» Luffy no trae). */
export function crearMano({ grad, color, lado = 1, pulsera = true }) {
  const root = new THREE.Group(), carne = new THREE.Group(); root.add(carne);
  const uH = { value: 0 }, uRim = { value: new THREE.Color("#b03cff") }, piel = new THREE.Color(PIEL), negro = new THREE.Color("#211a2b");
  // El haki: se pone negra como metal, con filo de luz
  const mat = new THREE.MeshToonMaterial({ gradientMap: grad, color: PIEL }); mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uH, uRim }); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uH;uniform vec3 uRim;").replace("#include <color_fragment>", `#include <color_fragment>
    { float q=abs(dot(normalize(vNormal),normalize(vViewPosition)));diffuseColor.rgb=mix(diffuseColor.rgb*mix(vec3(.42,.26,.30),vec3(1.),smoothstep(.10,.42,q)),diffuseColor.rgb,uH); }`).replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
    { float nv=abs(dot(normalize(vNormal),normalize(vViewPosition)));vec3 n=normalize(vNormal);float bri=smoothstep(.80,.86,dot(n,normalize(vec3(-.45,.72,.55))));totalEmissiveRadiance+=uH*(uRim*pow(1.-nv,2.2)*1.5+vec3(.62,.58,.75)*bri*.75); }`); };
  const ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }); ink.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed += normalize(normal) * 0.034;"); };
  const mallas = []; const pon = (geo, m = mat, to = carne, line = true) => { const a = new THREE.Mesh(geo, m); a.castShadow = true; a.frustumCulled = false; to.add(a); mallas.push(a); if (line) { const b = new THREE.Mesh(geo, ink); b.frustumCulled = false; to.add(b); } return a; };
  // Palma: una caja muy redonda, más ancha arriba, con su colchoncito del pulgar
  const palma = new THREE.SphereGeometry(1, 36, 26), pp = palma.attributes.position;
  for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), k = (Math.abs(x) ** 3.2 + Math.abs(y) ** 3.2 + Math.abs(z) ** 3.2) ** (-1 / 3.2), X = x * k, Y = y * k, Z = z * k, gordo = Math.exp(-((X - 0.5) ** 2) * 4 - (Y + 0.4) ** 2 * 5) * Math.max(0, Z) * 0.13; pp.setXYZ(i, X * (0.5 + Y * 0.045) * lado, 0.5 + Y * 0.5, Z * 0.23 + gordo); }
  if (lado < 0) { const a = palma.index.array; for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]]; } palma.computeVertexNormals(); pon(palma);
  pon(new THREE.CylinderGeometry(0.31, 0.27, 0.5, 26).translate(0, -0.1, 0));
  const dedos = DEDOS.map(() => pon(tubo(lado))), pulgar = pon(tubo(lado));
  // Pulsera de gladiador: oro con su franja de color
  const oro = new THREE.MeshToonMaterial({ gradientMap: grad, color: "#f7c13a" }), franja = new THREE.MeshToonMaterial({ gradientMap: grad, color });
  if (pulsera) {
    pon(new THREE.CylinderGeometry(0.35, 0.31, 0.34, 30).translate(0, -0.42, 0), franja); for (const [y, r] of [[-0.24, 0.36], [-0.6, 0.32]]) pon(new THREE.TorusGeometry(r, 0.05, 10, 34).rotateX(Math.PI / 2).translate(0, y, 0), oro);
    pon(new THREE.OctahedronGeometry(0.11).scale(1, 1.25, 0.6).translate(0, -0.41, 0.34), oro);
  }

  const w = [1, 0, 0], v = [0, 0, 0], puntos = Array.from({ length: N + 1 }, () => V()), ctrl = Array.from({ length: 4 }, () => V()), curva = new THREE.CatmullRomCurve3(ctrl); let sena = 0, snip = 0, late = 0, puff = 0, vp = 0;
  const dato = (f) => w.reduce((t, k, i) => t + k * f(SENAS[i]), 0);
  function dibuja() {
    DEDOS.forEach((d, i) => {
      const [a, b, c] = [0, 1, 2].map((k) => dato((s) => s.d[i][k])); let abre = dato((s) => s.d[i][3]); if (i < 2) abre *= 1 - snip * 0.94; const cx = Math.sin(abre), cy = Math.cos(abre); C.set(d.x, d.y, -0.02); puntos[0].copy(C);
      for (let k = 1; k <= N; k++) { const e = (k - 0.5) / N, th = a * suave(0, 0.2, e) + b * suave(0.3, 0.55, e) + c * suave(0.62, 0.84, e), h = d.l / N; C.x += cx * Math.cos(th) * h; C.y += cy * Math.cos(th) * h; C.z += Math.sin(th) * h; puntos[k].copy(C); }
      llena(dedos[i].geometry, puntos, Q.set(cy, -cx, 0), d.r, lado);
    });
    for (let k = 0; k < 4; k++) ctrl[k].set(...[0, 1, 2].map((a) => dato((s) => s.p[k][a]))); for (let k = 0; k <= N; k++) curva.getPoint(k / N, puntos[k]);
    llena(pulgar.geometry, puntos, Q.set(0.3, -0.9, 0.3), 0.155, lado);
  }
  const me = {
    root, haki: 0, color: uRim.value, mallas,
    get sena() { return sena; },
    /** Cambia de seña: los dedos llegan con resorte. `golpe` = un brinquito de tamaño. */
    haz(n, golpe = true) { if (n === sena) return false; sena = n; if (golpe) vp = 3.4; return true; },
    /** De golpe, sin animación (al volver a entrar). */
    pon(n) { sena = n; w.fill(0); w[n] = 1; v.fill(0); dibuja(); },
    tijeretea(k) { snip = k; }, late(k) { late = k; }, crece(k) { vp = Math.max(vp, k); },
    mueve(dt) {
      const steps = Math.ceil(dt / 0.01), h = dt / steps; for (let q = 0; q < steps; q++) { for (let i = 0; i < 3; i++) { v[i] += ((i === sena ? 1 : 0) - w[i]) * 620 * h - v[i] * 34 * h; w[i] += v[i] * h; } vp += -puff * 520 * h - vp * 22 * h; puff += vp * h; }
      dibuja(); carne.scale.setScalar(1 + puff + late); uH.value = me.haki; mat.color.copy(piel).lerp(negro, me.haki); oro.color.set("#f7c13a").lerp(negro, me.haki * 0.35);
    },
  };
  me.pon(0); return me;
}

/** El brazo de goma: sale del hombro delgadito y llega gordo a la muñeca. `mueve(de, a, hacia)` = puntos del mundo y hacia dónde apunta la mano; `codo` + `dobla` (0–1) = por dónde
 *  da la vuelta: sale derecho del hombro y ahí sube. */
export function crearBrazo({ grad, scene }) {
  const R = 26, K = 12, g = new THREE.BufferGeometry(), pos = new Float32Array((R + 1) * K * 3), nor = new Float32Array(pos.length), idx = []; for (let i = 0; i < R; i++) for (let j = 0; j < K; j++) { const a = i * K + j, b = i * K + ((j + 1) % K); idx.push(a, b, a + K, b, b + K, a + K); }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
  const mat = new THREE.MeshToonMaterial({ gradientMap: grad, color: PIEL }), ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }); ink.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed += normalize(normal) * 0.03;"); };
  const root = new THREE.Group(), m = new THREE.Mesh(g, mat), o = new THREE.Mesh(g, ink); m.castShadow = true; m.frustumCulled = o.frustumCulled = false; root.add(m, o); scene.add(root);
  const c = new THREE.CubicBezierCurve3(V(), V(), V(), V()), A = V(), B = V(), F = V(0, 0, 1), P = V(), Z = V();
  return { root, mat, mueve(de, a, hacia, { r0 = 0.085, r1 = 0.26, cae = 0.35, onda = 0, t = 0, codo = null, dobla = 0 } = {}) {
    const L = de.distanceTo(a); c.v0.copy(de); c.v3.copy(a); c.v1.copy(de).lerp(a, 0.35); c.v1.y -= cae * Math.min(1, L * 0.4); c.v2.copy(a).addScaledVector(hacia, -Math.min(1, L * 0.4)); if (codo && dobla > 0) { P.copy(de).lerp(codo, 0.95); c.v1.lerp(P, dobla); P.copy(codo).lerp(a, 0.12); c.v2.lerp(P, dobla); } let q = 0;
    for (let i = 0; i <= R; i++) { const e = i / R; c.getPoint(e, P); c.getTangent(e, Z); if (onda) P.y += Math.sin(e * 15 - t * 26) * onda * Math.sin(e * Math.PI); A.copy(F).cross(Z).normalize(); B.crossVectors(Z, A); const r = r0 + (r1 - r0) * e ** 1.6; for (let j = 0; j < K; j++, q += 3) { const k = (j / K) * 6.28319, x = Math.cos(k), y = Math.sin(k); nor[q] = A.x * x + B.x * y; nor[q + 1] = A.y * x + B.y * y; nor[q + 2] = A.z * x + B.z * y; pos[q] = P.x + nor[q] * r; pos[q + 1] = P.y + nor[q + 1] * r; pos[q + 2] = P.z + nor[q + 2] * r; } }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  } };
}
