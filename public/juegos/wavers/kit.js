// Con qué se hacen las 3 pistas: piezas de colores que se juntan por pedazos del mapa (pocos dibujos aunque haya miles de cosas), las cintas del camino y los dibujos del piso. Todo en código.
import * as THREE from "three";
export const PI = Math.PI, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = (c) => new THREE.Color(c), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, suave = (k) => { const t = clamp(k); return t * t * (3 - 2 * t); }, many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const azar = (semilla) => { let s = semilla; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
export function lienzo(w, h, f, { repite = true } = {}) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); f(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repite) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
// ---------- Figuras ----------
export const cyl = (a, b, h, x = 0, y = 0, z = 0, n = 14) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z), bola = (r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, n = 14) => new THREE.SphereGeometry(r, n, Math.max(6, Math.round(n * 0.7))).scale(sx, sy, sz).translate(x, y, z), caja = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), cono = (r, h, x = 0, y = 0, z = 0, n = 12) => new THREE.ConeGeometry(r, h, n).translate(x, y, z), copo = (r, x = 0, y = 0, z = 0, s = 0.8, d = 2) => new THREE.IcosahedronGeometry(r, d).scale(1, s, 1).translate(x, y, z), aro = (R, r, n = 20, m = 8, arco = TAU) => new THREE.TorusGeometry(R, r, m, n, arco);
export const tubo = (pts, r, n = 16, m = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => (Array.isArray(p) ? V(...p) : p))), n, r, m);
/** Un tubo que cambia de grueso: `r(u)`. */
export function tronco(pts, r, n = 20, m = 10) { const c = new THREE.CatmullRomCurve3(pts.map((p) => (Array.isArray(p) ? V(...p) : p))), g = new THREE.TubeGeometry(c, n, 1, m), p = g.attributes.position; for (let i = 0; i <= n; i++) { const o = c.getPointAt(i / n), k = r(i / n); for (let j = 0; j <= m; j++) { const q = i * (m + 1) + j; p.setXYZ(q, o.x + (p.getX(q) - o.x) * k, o.y + (p.getY(q) - o.y) * k, o.z + (p.getZ(q) - o.z) * k); } } g.computeVertexNormals(); return g; }
export function junta(list) { let n = 0; const L = list.map((g) => { const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return q; }), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0; for (const g of L) { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); o += g.attributes.position.count * 3; } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); return g; }
/** Varias piezas de distinto color en una sola: [[figura, color, color de abajo?], …]. Con dos colores, de abajo hacia arriba se va de uno al otro. */
export function pinta(list) {
  const g = junta(list.map((q) => q[0])), col = new Float32Array(g.attributes.position.count * 3); let o = 0; const k = C();
  for (const [q, c, c2] of list) { const n = q.index ? q.index.count : q.attributes.position.count, a = C(c), b = c2 ? C(c2) : null; let y0 = 0, y1 = 1; if (b) { q.computeBoundingBox(); y0 = q.boundingBox.min.y; y1 = q.boundingBox.max.y; } for (let i = 0; i < n; i++) { if (b) k.copy(b).lerp(a, clamp((g.attributes.position.getY(o + i) - y0) / (y1 - y0 || 1))); else k.copy(a); col[(o + i) * 3] = k.r; col[(o + i) * 3 + 1] = k.g; col[(o + i) * 3 + 2] = k.b; } o += n; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); return g;
}
export const RUIDO = `float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}float fb(vec2 p){return no(p)*.55+no(p*2.1+3.)*.3+no(p*4.3+7.)*.15;}`, FIN = "\n#include <colorspace_fragment>\n}";

const INK = "#1b1a33";
export function crearKit(stage, P, raiz) {
  const { grad } = stage, toon = (o = {}) => new THREE.MeshToonMaterial({ gradientMap: grad, ...o }), color = toon({ color: "#ffffff", vertexColors: true }), colorDoble = toon({ color: "#ffffff", vertexColors: true, side: THREE.DoubleSide }), tinta = (w) => { const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normalize(normal) * ${w.toFixed(3)};`); }; m.customProgramCacheKey = () => `kw${w}`; return m; };
  const celdas = new Map(), CELDA = 84, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), n3 = new THREE.Matrix3(), v3 = V(), vivos = [], tintas = new Map(), linea = (w) => tintas.get(w) ?? (tintas.set(w, tinta(w)), tintas.get(w)), ve = [], apunta = (m, d) => { m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere(); const b = m.geometry.boundingSphere; ve.push([m, b.center.x, b.center.z, d + b.radius]); };
  const matriz = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => m4.clone().compose(V(x, y, z), q4.setFromEuler(e4.set(rx, ry, rz, "YXZ")).clone(), Array.isArray(s) ? V(...s) : V(s, s, s));
  const K = {
    P, raiz, VE: [170, 75], toon, color, colorDoble, tinta, matriz, vivos, apunta,
    /** Lo que ya queda muy lejos de la cámara no se dibuja (los contornos, antes). */
    cerca(x, z, f = 1) { for (const [m, a, b, d] of ve) m.visible = (a - x) ** 2 + (b - z) ** 2 < d * d * f * f; },
    /** Pone una pieza (de `pinta`) en el mapa. `linea` = grueso del contorno (0 = sin). Se junta con las de alrededor. */
    pon(g, mat, { linea = 0.05, tono = null, lejos = false } = {}) {
      const p = mat.elements, key = `${Math.floor(p[12] / CELDA)},${Math.floor(p[14] / CELDA)},${linea},${lejos}`; let c = celdas.get(key); if (!c) celdas.set(key, (c = { linea, lejos, piezas: [], n: 0 })); c.piezas.push({ g, mat, tono: tono ? C(tono) : null }); c.n += g.attributes.position.count;
    },
    /** Junto a la pista: `i` = metro, `lat` = a los lados, `y` = arriba del camino, `ry` = gira (0 = viendo hacia la pista si `ve`). */
    en(i, lat, y = 0, ry = 0, s = 1, suelo = null) { const q = P.M(Math.round(i)); return matriz(q.x - q.tz * lat, (suelo ?? q.y) + y, q.z + q.tx * lat, PI / 2 - q.a + ry, s); },
    /** ¿Ya no hay camino cerca? (para no poner nada encima de la pista) */
    libre(x, z, r, y = null) { for (let i = 0; i < P.N; i += 5) { const q = P.M(i); if (Math.hypot(q.x - x, q.z - z) < r + q.w + q.g && (y === null || Math.abs(q.y - y) < 14)) return false; } return !P.ramales.some((C) => C.m.some((q, j) => j % 5 === 0 && Math.hypot(q.x - x, q.z - z) < r + q.w)); },
    cierra() {
      for (const c of celdas.values()) {
        const pos = new Float32Array(c.n * 3), nor = new Float32Array(c.n * 3), col = new Float32Array(c.n * 3); let o = 0;
        for (const { g, mat, tono } of c.piezas) { const a = g.attributes.position, b = g.attributes.normal, d = g.attributes.color; n3.getNormalMatrix(mat); for (let i = 0; i < a.count; i++, o += 3) { v3.fromBufferAttribute(a, i).applyMatrix4(mat).toArray(pos, o); v3.fromBufferAttribute(b, i).applyMatrix3(n3).normalize().toArray(nor, o); col[o] = d.getX(i) * (tono?.r ?? 1); col[o + 1] = d.getY(i) * (tono?.g ?? 1); col[o + 2] = d.getZ(i) * (tono?.b ?? 1); } }
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, color); raiz.add(m); if (!c.lejos) apunta(m, K.VE[0]); if (c.linea) { const l = new THREE.Mesh(g, linea(c.linea)); raiz.add(l); if (!c.lejos) apunta(l, K.VE[1]); }
      } celdas.clear();
    },
    /** Algo que se mueve o que va suelto. */
    suelto(g, linea = 0.04, mat = color) { const o = new THREE.Group(), m = new THREE.Mesh(g, mat); o.add(m); if (linea) o.add(new THREE.Mesh(g, tinta(linea))); raiz.add(o); return o; },
    /** Muchas iguales que se mueven: { m: la malla, pon(i, matriz) }. */
    varias(g, n, { mat = color, linea = 0 } = {}) { const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; raiz.add(m); let l = null; if (linea) { l = new THREE.InstancedMesh(g, tinta(linea), n); l.frustumCulled = false; raiz.add(l); } const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < n; i++) { m.setMatrixAt(i, z); l?.setMatrixAt(i, z); } return { m, pon(i, q) { m.setMatrixAt(i, q ?? z); l?.setMatrixAt(i, q ?? z); }, listo() { m.instanceMatrix.needsUpdate = true; if (l) l.instanceMatrix.needsUpdate = true; } }; },
    /**
     * Una cinta a lo largo de un camino, entre `a(q)` y `b(q)` metros a los lados. `si(q, r)` = ¿hay aquí? · `ya`, `yb` = qué tan arriba va cada orilla · `cada` = metros por repetición del dibujo.
     * Va en pedazos para no dibujar lo que no se ve.
     */
    cinta(a, b, mat, { camino = P, si = () => true, ya = () => 0, yb = ya, cada = 12, tono = null, partes = 1, orden = 0 } = {}) {
      const N = camino.vuelta ? camino.N : camino.N - 1, PEDAZO = 70, out = [];
      for (let i0 = 0; i0 < N; i0 += PEDAZO) {
        const i1 = Math.min(N, i0 + PEDAZO), pos = [], uv = [], nor = [], col = [], idx = [], W = partes + 1; let volteada = false;
        for (let i = i0; i <= i1; i++) { const q = camino.M(i), c = tono?.(q) ?? null, l0 = a(q), l1 = b(q), y0 = ya(q), y1 = yb(q), dl = l1 - l0, dy = y1 - y0, L = Math.hypot(dl, dy) || 1, nl = -dy / L, ny = dl / L, s = ny < 0 ? -1 : Math.abs(ny) < 0.05 ? (l0 > 0 ? -1 : 1) * Math.sign(nl || 1) : 1; volteada = s < 0; for (let k = 0; k < W; k++) { const u = k / partes, l = mix(l0, l1, u); pos.push(q.x - q.tz * l, q.y + q.rampa + mix(y0, y1, u), q.z + q.tx * l); uv.push(u, (i * camino.paso) / cada); nor.push(-q.tz * nl * s, ny * s, q.tx * nl * s); if (c) col.push(c.r, c.g, c.b); } }
        for (let i = i0; i < i1; i++) { const q = camino.M(i), r = camino.M(i + 1); if (!q.piso || !r.piso || Math.abs(q.rampa - r.rampa) > 0.8 || !si(q, r)) continue; for (let k = 0; k < partes; k++) { const e = (i - i0) * W + k; if (volteada) idx.push(e, e + W, e + 1, e + 1, e + W, e + W + 1); else idx.push(e, e + 1, e + W, e + 1, e + W + 1, e + W); } }
        if (!idx.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); if (tono) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); const m = new THREE.Mesh(g, mat); m.renderOrder = orden; raiz.add(m); out.push(m); apunta(m, 300);
      } return out;
    },
    /** Un letrero plano pegado al piso. */
    calca(i, lat, w, l, map, { camino = P, y = 0.06, ...o } = {}) { const q = camino.M(i), g = new THREE.PlaneGeometry(w, l, 1, 6).rotateX(-PI / 2).rotateY(-PI / 2 - q.a), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = q.x - q.tz * lat + p.getX(k), z = q.z + q.tx * lat + p.getZ(k); p.setXYZ(k, x, camino.alto(x, z, camino.busca(x, z, i, 8)) + y, z); } const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, ...o })); m.renderOrder = 1; raiz.add(m); return m; },
  };
  return K;
}

// ---------- El cielo: una bóveda con nubes que da la vuelta completa ----------
export function cielo(raiz, time, { alto, medio, bajo, nube, sombra, mucho = 0.5, sol = null, solDe = [0.5, 0.5, 0.4], noche = 0 }) {
  const u = { t: time, a: { value: C(alto) }, m: { value: C(medio) }, b: { value: C(bajo) }, n: { value: C(nube) }, s: { value: C(sombra) }, so: { value: C(sol ?? "#000000") }, sd: { value: V(...solDe).normalize() }, rayo: { value: 0 } };
  const o = new THREE.Mesh(new THREE.SphereGeometry(560, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: u, vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `uniform float t,rayo;uniform vec3 a,m,b,n,s,so,sd;varying vec3 d;${RUIDO}
    float nw(vec2 p,float r){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float x0=mod(i.x,r),x1=mod(i.x+1.,r);return mix(mix(h2(vec2(x0,i.y)),h2(vec2(x1,i.y)),f.x),mix(h2(vec2(x0,i.y+1.)),h2(vec2(x1,i.y+1.)),f.x),f.y);}
    float fw(vec2 p,float r){return nw(p,r)*.55+nw(p*2.+vec2(0.,3.),r*2.)*.3+nw(p*4.+vec2(0.,7.),r*4.)*.15;}
    void main(){vec3 e=normalize(d);float y=e.y;vec3 c=mix(b,m,smoothstep(-.02,.22,y));c=mix(c,a,smoothstep(.18,.75,y));float g=max(0.,dot(e,sd));c+=so*(smoothstep(.9965,.998,g)+pow(g,26.)*.34+pow(g,5.)*.12);
    vec2 k=vec2(atan(e.x,-e.z)*${(26 / TAU).toFixed(5)}+26.,y*15.);k.x+=sin(t*.02)*.3;float q=fw(k,26.),r=fw(k+vec2(.18,.42),26.),l=smoothstep(${(0.62 - mucho * 0.2).toFixed(3)},${(0.69 - mucho * 0.2).toFixed(3)},q)*smoothstep(.62,.3,y)*smoothstep(-.06,.03,y);vec3 w=mix(s,n,smoothstep(-.03,.1,q-r));c=mix(c,w,l*.96);
    ${noche ? "vec2 st=vec2(atan(e.x,-e.z)*60.,y*90.);float z=h2(floor(st));c+=vec3(1.,.96,.84)*step(.985,z)*smoothstep(.35,.1,length(fract(st)-.5))*(1.-l)*smoothstep(.08,.3,y)*(.6+.4*sin(t*2.+z*90.));" : ""}c+=rayo*vec3(.55,.62,.8)*(.35+.65*l);gl_FragColor=vec4(c,1.);${FIN}` })); o.renderOrder = -5; o.frustumCulled = false; raiz.add(o); return { o, u };
}
/** El mar de nubes hasta el horizonte. */
export function marDeNubes(raiz, time, { y, hondo, claro, blanco, niebla, escala = 0.05, lejos = [150, 460], brillo = "#000000" }) {
  const u = { t: time, a: { value: C(hondo) }, b: { value: C(claro) }, c: { value: C(blanco) }, f: { value: C(niebla) }, g: { value: C(brillo) }, rayo: { value: 0 } }, o = new THREE.Mesh(new THREE.CircleGeometry(760, 64).rotateX(-PI / 2), new THREE.ShaderMaterial({ fog: false, uniforms: u, vertexShader: "varying vec2 p;varying float q;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xz;vec4 m=viewMatrix*w;q=length(m.xyz);gl_Position=projectionMatrix*m;}", fragmentShader: `uniform float t,rayo;uniform vec3 a,b,c,f,g;varying vec2 p;varying float q;${RUIDO}
    void main(){vec2 u=p*${escala.toFixed(4)}+vec2(t*.05,t*.03);float n=fb(u),m=fb(u+vec2(.2,-.26)),l=smoothstep(-.05,.12,n-m);vec3 k=mix(a,b,smoothstep(.3,.56,n));k=mix(k,c,smoothstep(.47,.57,n)*(.5+.5*l));k+=g*smoothstep(.34,.2,n);k=mix(k,f,smoothstep(${lejos[0].toFixed(1)},${lejos[1].toFixed(1)},q));k+=rayo*.18;gl_FragColor=vec4(k,1.);${FIN}` })); o.position.y = y; o.frustumCulled = false; o.renderOrder = -4; raiz.add(o); return { o, u };
}

// ---------- Ohara chan en las banderas ----------
export function emblema(x, cx, cy, r, tinta = "#1b1a33", blanco = "#fff8ea") {
  x.save(); x.translate(cx, cy); x.lineCap = x.lineJoin = "round"; x.strokeStyle = tinta;
  for (const s of [-1, 1]) { x.fillStyle = blanco; x.lineWidth = r * 0.12; x.beginPath(); x.moveTo(s * r * 0.8, r * 0.1); x.bezierCurveTo(s * r * 1.1, -r * 0.9, s * r * 2, -r * 0.85, s * r * 2, -r * 0.55); x.quadraticCurveTo(s * r * 1.75, -r * 0.4, s * r * 1.85, -r * 0.2); x.quadraticCurveTo(s * r * 1.55, -r * 0.1, s * r * 1.6, r * 0.12); x.quadraticCurveTo(s * r * 1.2, r * 0.3, s * r * 0.8, r * 0.35); x.closePath(); x.fill(); x.stroke(); }
  x.fillStyle = blanco; x.lineWidth = r * 0.12; x.beginPath(); x.ellipse(0, 0, r, r * 0.82, 0, 0, 7); x.fill(); x.stroke(); x.lineWidth = r * 0.055; x.beginPath(); x.moveTo(-r * 0.5, -r * 0.62); x.lineTo(r * 0.55, r * 0.55); x.moveTo(r * 0.5, -r * 0.62); x.lineTo(-r * 0.55, r * 0.55); x.stroke();
  x.fillStyle = tinta; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * r * 0.36, 0, r * 0.1, r * 0.15, 0, 0, 7); x.fill(); } x.fillStyle = "#e0463c"; x.beginPath(); x.arc(0, r * 0.2, r * 0.2, 0, PI); x.closePath(); x.fill(); x.stroke(); x.restore();
}
