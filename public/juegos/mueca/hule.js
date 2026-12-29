// La cara de hule: la cabeza de una Ohara chan (con el pelo, el sombrero y la nariz de quien toque) que se estira de `PUNTOS`. Todo se deforma en la tarjeta
// de video con la misma cuenta de las reglas (`peso`), así que lo que se ve es lo que se califica.
//   const c = crearCabeza(crew, "#e23b32", grad); c.root (centro de la cara en 0,0,0) · await c.ponte(["pelo_nami"]) · c.meta(d) · c.agarra(k, si) · c.mueve(dt)
import * as THREE from "three";
import { ESTIRA, PUNTOS, peso } from "./mueca-reglas.js";
import { calm } from "../motor/escena.js";

const N = PUNTOS.length, CENTRO = 1.075, RX = 0.685, RY = 0.534, RZ = 0.6, f = (x) => x.toFixed(4);
const HULE = `uniform vec3 uD[${N}];uniform mat4 uM,uMi;
const vec3 HP[${N}]=vec3[${N}](${PUNTOS.map((p) => `vec3(${f(p.x / 1000)},${f(p.y / 1000)},${f(p.r / 1000)})`).join(",")});
void hule(vec3 p,out vec3 o,out vec3 gx,out vec3 gy){o=gx=gy=vec3(0.);vec2 u=p.xy;float l=length(u/vec2(${RX},${RY}));if(l>.97)u*=.97/l;float atras=mix(.5,1.,smoothstep(-.5,.1,p.z));
for(int i=0;i<${N};i++){vec2 e=u-HP[i].xy;float r=HP[i].z*HP[i].z+${f(ESTIRA * ESTIRA)}*dot(uD[i].xy,uD[i].xy),q=dot(e,e)/r;if(q<1.){float k=1.-q;vec2 g=-4.*k*e/r;vec3 d=uD[i]*atras;o+=d*k*k;gx+=d*g.x;gy+=d*g.y;}}}\n`;

/** Parte cada triángulo en cuatro (redondeado con sus normales): la cara se ve lisa en grande y se estira sin picos. */
const finas = new Map();
function fina(geo) {
  if (finas.has(geo)) return finas.get(geo); const A = Object.entries(geo.attributes), src = geo.index.array, out = Object.fromEntries(A.map(([k, a]) => [k, Array.from(a.array)])), idx = [], mid = new Map(), P = geo.attributes.position, M = geo.attributes.normal;
  let n = P.count; const v = (a, i) => new THREE.Vector3().fromBufferAttribute(a, i);
  const medio = (i, j) => { const key = i < j ? i * 1e6 + j : j * 1e6 + i; if (mid.has(key)) return mid.get(key); const a = v(P, i), b = v(P, j), na = v(M, i), nb = v(M, j), m = a.clone().add(b).multiplyScalar(0.5), q = m.clone().addScaledVector(na, -m.clone().sub(a).dot(na)).add(m.clone().addScaledVector(nb, -m.clone().sub(b).dot(nb))).multiplyScalar(0.5); m.lerp(q, 0.75); const nn = na.add(nb).normalize();
    for (const [k, at] of A) { const s = at.itemSize, l = at.array; for (let c = 0; c < s; c++) out[k].push(k === "position" ? m.getComponent(c) : k === "normal" ? nn.getComponent(c) : k === "skinIndex" ? l[i * s + c] : k === "skinWeight" ? l[i * s + c] : (l[i * s + c] + l[j * s + c]) / 2); } mid.set(key, n); return n++; };
  for (let i = 0; i < src.length; i += 3) { const [a, b, c] = [src[i], src[i + 1], src[i + 2]], ab = medio(a, b), bc = medio(b, c), ca = medio(c, a); idx.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); }
  const g = new THREE.BufferGeometry(); for (const [k, at] of A) g.setAttribute(k, new THREE.BufferAttribute(new at.array.constructor(out[k]), at.itemSize, at.normalized)); g.setIndex(idx); finas.set(geo, g); return g;
}

export function crearCabeza(crew, color) {
  const g = crew.crear({ color, ropa: [] }), root = new THREE.Group(), dentro = g.root.children[0], D = Array.from({ length: N }, () => new THREE.Vector3()), uD = { value: D }, uno = new THREE.Matrix4(), hechos = new Map(); root.add(g.root);
  const skins = []; g.root.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); }); const cara = skins.find((o) => o.name === "face"), cuerpo = skins.filter((o) => o.name.startsWith("cuerpo")).map((o) => o.geometry), gorda = cara.geometry, narices = new Set(skins.filter((o) => o.name.endsWith("_nariz")).map((o) => o.geometry.attributes.position));
  for (const o of skins) { if (cuerpo.includes(o.geometry)) o.visible = false; if (o.geometry === gorda) o.geometry = fina(gorda); }
  /** El mismo material, pero de hule. El de la cara se cambia ahí mismo (avatar.js le va poniendo cada expresión). */
  function dehule(m, M, aqui, nariz) {
    const llaveM = (nariz ? "nariz" : "") + (M.equals(uno) ? "" : M.elements.map((x) => x.toFixed(4)).join()), id = `${m.uuid}|${llaveM}`; if (hechos.has(id)) return hechos.get(id);
    const n = aqui ? m : m.clone(), antes = m.onBeforeCompile, llave = m.customProgramCacheKey.call(m), uM = { value: M.clone() }, uMi = { value: M.clone().invert() }, tinta = llave.startsWith("tinta") ? "-.14" : nariz ? "+.06*length(modelViewMatrix[0].xyz)" : "";
    n.onBeforeCompile = (s, r) => {
      antes?.call(m, s, r); s.uniforms.uD = uD; s.uniforms.uM = uM; s.uniforms.uMi = uMi;
      s.vertexShader = HULE + s.vertexShader.replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
      {vec3 o,a,b,n=normalize(mat3(uM)*objectNormal);hule((uM*vec4(position,1.)).xyz-vec3(0.,${CENTRO},0.),o,a,b);vec3 t=normalize(abs(n.y)<.9?cross(n,vec3(0.,1.,0.)):cross(n,vec3(1.,0.,0.))),c=cross(n,t);vec3 q=cross(t+a*t.x+b*t.y,c+a*c.x+b*c.y);objectNormal=normalize(transpose(mat3(uM))*(dot(q,q)>1e-6?normalize(q):n));}`)
        .replace("#include <skinning_vertex>", `{vec3 o,a,b,p=(uM*vec4(transformed,1.)).xyz;hule(p-vec3(0.,${CENTRO},0.),o,a,b);transformed=(uMi*vec4(p+o,1.)).xyz;}\n#include <skinning_vertex>`);
      if (tinta) s.vertexShader = s.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>\n{vec4 q=projectionMatrix*vec4(mvPosition.xy,mvPosition.z${tinta},1.);gl_Position.z=q.z/q.w*gl_Position.w;}`); // el contorno de los modelos bajados va tantito atrás (en grande se le salían picos por enfrente) y el de la nariz tantito adelante (lo tapaba la cara)
    };
    n.customProgramCacheKey = () => `${llave}|hule${tinta}`; n.needsUpdate = true; hechos.set(id, n); hechos.set(`${n.uuid}|${llaveM}`, n); return n;
  }
  const posa = () => { cara.skeleton.pose(); dentro.scale.set(1, 1, 1); dentro.position.x = dentro.position.z = 0; g.root.position.set(0, -(dentro.position.y + CENTRO), 0); };
  /** Todo lo que trae puesto pasa a ser de hule. */
  function viste() {
    posa(); root.updateMatrixWorld(true); const inv = dentro.matrixWorld.clone().invert(), M = new THREE.Matrix4();
    g.root.traverse((o) => { if (!o.isMesh || cuerpo.includes(o.geometry)) return; if (o.isSkinnedMesh) M.identity(); else { M.multiplyMatrices(inv, o.matrixWorld); if (M.elements.every((x, i) => Math.abs(x - uno.elements[i]) < 1e-3)) M.identity(); } o.material = dehule(o.material, M, o === cara, o.material.side === THREE.BackSide && narices.has(o.geometry.attributes.position)); if (o.material.map && !o.isSkinnedMesh) o.material.side = THREE.DoubleSide; });
  }
  const meta = Array(N * 2).fill(0), vel = Array.from({ length: N }, () => [0, 0]), duro = Array(N).fill(false); let puesto = "", mood = "", parpadeo = 1 + Math.random() * 4, fuerza = 1;
  const me = {
    root, g, D,
    /** Le pone el pelo, sombrero, nariz… de alguien. */
    async ponte(ropa, c) { const k = ropa.join(); if (k === puesto && !c) return; puesto = k; await g.lista; await g.viste({ ropa, ...(c ? { color: c } : {}) }); if (puesto !== k) return; mood = ""; me.cara("open"); viste(); },
    cara(m) { if (m === mood) return; mood = m; g.cara(m); g.update(1e-4); posa(); },
    /** Hacia dónde va cada punto (milésimas). `ya` = sin resorte. */
    meta(d, ya) { for (let i = 0; i < N * 2; i++) meta[i] = d[i] / 1000; if (ya) for (let k = 0; k < N; k++) { D[k].set(meta[k * 2], meta[k * 2 + 1], 0); vel[k][0] = vel[k][1] = 0; } },
    agarra(k, si) { duro[k] = si; }, suelto(x) { fuerza = x; },
    /** Un temblor de gelatina (al soltar, al caer un golpe). */
    tiembla(q = 1) { if (!calm) for (const v of vel) { v[0] += (Math.random() - 0.5) * 3.4 * q; v[1] += (Math.random() - 0.5) * 3.4 * q; } },
    mueve(dt) {
      const n = Math.max(1, Math.ceil(dt / 0.005)), h = dt / n;
      for (let k = 0; k < N; k++) { const d = D[k], v = vel[k], K = duro[k] ? 5200 : 430 * fuerza, C = duro[k] ? 135 : calm ? 42 : 15 * Math.sqrt(fuerza); for (let i = 0; i < n; i++) { v[0] += ((meta[k * 2] - d.x) * K - v[0] * C) * h; v[1] += ((meta[k * 2 + 1] - d.y) * K - v[1] * C) * h; d.x += v[0] * h; d.y += v[1] * h; } d.z = Math.hypot(d.x, d.y) * 0.42; }
      if (mood === "open" || mood === "blink") { parpadeo -= dt; if (parpadeo < 0) { me.cara("blink"); if (parpadeo < -0.12) { parpadeo = 2 + Math.random() * 4; me.cara("open"); } } }
    },
    /** Dónde se ve un punto, en las medidas de la cabeza. */
    punto(k, out) { const p = PUNTOS[k], x0 = p.x / 1000, y0 = p.y / 1000; out.set(x0, y0, RZ * Math.sqrt(Math.max(0, 1 - (x0 / RX) ** 2 - (y0 / RY) ** 2))); for (let i = 0; i < N; i++) out.addScaledVector(D[i], peso(i, p.x, p.y, Math.hypot(D[i].x, D[i].y) * 1000)); return out; },
  };
  return me;
}
/** Qué se pone cada cabeza para ser esa persona. */
export const CABEZAS = {
  luffy: { es: "Luffy", ropa: ["luffy_sombrero"] }, usopp: { es: "Usopp", ropa: ["pelo_usopp", "usopp_panuelo", "usopp_nariz"] }, nami: { es: "Nami", ropa: ["pelo_nami"] }, zoro: { es: "Zoro", ropa: ["zoro_bandana", "zoro_cicatriz_ojo", "zoro_aretes"] },
  buggy: { es: "Buggy", ropa: ["pelo_buggy", "buggy_maquillaje", "buggy_nariz"] }, franky: { es: "Franky", ropa: ["pelo_franky", "franky_lentes", "franky_nariz", "franky_cara"] }, foxy: { es: "Foxy", ropa: ["pelo_foxy", "foxy_nariz", "foxy_cara"] }, enel: { es: "Enel", ropa: ["enel_gorro", "enel_cara", "enel_orejas"] }, mr2: { es: "Mr. 2", ropa: ["pelo_mr2", "mr2_cara"] },
};
