// La carne de «El corte de Sanji»: se hace sola con la MISMA orilla que usan las reglas (corte-reglas.js → molde), así lo que se ve es lo que se mide.
// Un modelo (`modelo(c)`) = su geometría y su dibujo (grasa, vetas, hueso), y se usa en las dos tablas y en los platos. Una carne puesta (`crearCarne`) son dos
// mitades del mismo modelo, cada una recortada por el filo del cuchillo: partirla no hace nada nuevo a media partida, solo mueve el recorte.
import * as THREE from "three";
import { molde, area, filo, girada } from "./corte-reglas.js";

export const ALTO = 0.42;
const INK = "#14110f", W = 1024, H = 512, PX = 150, GORDO = 0.09;
/** Qué es cada una: de qué está hecha, el color de adentro y cómo se llama. */
export const PLATILLO = {
  lomo: ["cruda", "Lomo de rey marino", "Sea King loin"], filete: ["cruda", "Filete de rey marino", "Sea King fillet"], salmon: ["salmon", "Salmón del East Blue", "East Blue salmon"], solomillo: ["cruda", "Solomillo pirata", "Pirate sirloin"],
  tira: ["wagyu", "Tira para asar", "Strip steak"], tbone: ["cruda", "T-bone gigante", "Giant T-bone"], chuleta: ["cruda", "Chuleta del Baratie", "Baratie chop"], manga: ["asada", "La carne de Luffy", "Luffy's meat"], atun: ["atun", "Atún elefante azul", "Elephant bluefin tuna"],
  bota: ["jamon", "Jamón torcido", "Crooked ham"], luna: ["wagyu", "Filete de luna", "Crescent steak"], corazon: ["cruda", "Filete enamorado", "Lovestruck steak"], cacahuate: ["wagyu", "Doble filete", "Double steak"], pierna: ["asada", "Pierna de rey marino", "Sea King drumstick"],
};
const TONOS = {
  cruda: { lado: "#f3cdb4", corte: "#e2505f", grasa: "#fff0da", a: "#f0596a", b: "#c92f49", veta: "#ffd3cb", n: 26 }, wagyu: { lado: "#f6d2bd", corte: "#ee7780", grasa: "#fff3e2", a: "#f77f88", b: "#dd4a60", veta: "#fff0ea", n: 74 },
  jamon: { lado: "#d99a5c", corte: "#f58d95", grasa: "#ffe3c2", a: "#fba0a4", b: "#ee7480", veta: "#ffd9d6", n: 20 }, salmon: { lado: "#a9bccf", corte: "#ff8f5e", grasa: "#e9f0f7", a: "#ff9d68", b: "#f5743f", veta: "#ffdcbf", n: 0 },
  asada: { lado: "#8a4118", corte: "#ef9a86", grasa: "#a04f1f", a: "#cf7431", b: "#97481b", veta: "#f7b968", n: 0 }, atun: { lado: "#b9cce2", corte: "#dd3f52", grasa: "#2a57a8", a: "#3f79d6", b: "#2450a0", veta: "#7fb0f0", n: 0 },
};
/** La orilla recorrida `d` hacia adentro. */
function adentro(pts, d) { const n = pts.length, s = Math.sign(pts.reduce((a, p, i) => { const q = pts[(i + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)); return pts.map((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1; return [p[0] - (s * tz * d) / l, p[1] + (s * tx * d) / l]; }); }

function dibuja(c, m) {
  const cv = Object.assign(document.createElement("canvas"), { width: W, height: H }), g = cv.getContext("2d"), [que] = PLATILLO[c.k], T = TONOS[que], k = m.k, P = ([x, z]) => [W / 2 + x * PX, H / 2 + z * PX], traza = (pts, cierra = true) => { g.beginPath(); pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"](...P(p))); if (cierra) g.closePath(); };
  let q = c.s % 2147483646 || 7; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647), art = (pts, cierra) => traza(pts.map(m.a), cierra), curva = (pts) => { const l = pts.map((p) => P(m.a(p))); g.beginPath(); g.moveTo(...l[0]); for (let i = 1; i < l.length - 1; i++) g.quadraticCurveTo(...l[i], (l[i][0] + l[i + 1][0]) / 2, (l[i][1] + l[i + 1][1]) / 2); g.lineTo(...l.at(-1)); };
  g.lineCap = g.lineJoin = "round"; g.fillStyle = T.grasa; g.fillRect(0, 0, W, H);
  const cuerpo = (d) => { const f = g.createRadialGradient(W * 0.42, H * 0.34, 20, W / 2, H / 2, 430 * k); f.addColorStop(0, T.a); f.addColorStop(1, T.b); g.fillStyle = f; if (d) { traza(adentro(m.pts, d * k)); g.fill(); g.strokeStyle = T.b; g.lineWidth = 7 * k; g.stroke(); } else g.fillRect(0, 0, W, H); };
  const dentro = (d) => { traza(d ? adentro(m.pts, d * k) : m.pts); g.clip(); }, brillo = (n, color, w) => { g.strokeStyle = color; for (let i = 0; i < n; i++) { const x = (rnd() - 0.5) * 5, z = (rnd() - 0.5) * 2; g.lineWidth = w * (0.6 + rnd()) * k; curva([[x, z], [x + 0.3, z - 0.08], [x + 0.55 + rnd() * 0.4, z + 0.02]]); g.stroke(); } };
  /** Un hueso: relleno, su filo y el tuétano. */
  const hueso = (pts, w) => { for (const [col, d] of [["#c99a62", 12], ["#fff7e4", 0]]) { g.strokeStyle = col; g.lineWidth = w * PX * k + d; curva(pts); g.stroke(); } g.strokeStyle = "#ffffff"; g.lineWidth = w * PX * k * 0.3; curva(pts.map(([x, z]) => [x - 0.02, z - w * 0.2])); g.stroke(); };
  if (T.n) { // carne cruda: su grasa en la orilla, vetas blancas y brillo
    g.save(); cuerpo(0.17); dentro(0.19); g.strokeStyle = T.veta; for (let i = 0; i < T.n; i++) { let x = (rnd() - 0.5) * 6.2, z = (rnd() - 0.5) * 2.8, a = rnd() * 6.3; const l = [[x, z]]; for (let j = 0; j < 4; j++) { a += (rnd() - 0.5) * 1.7; l.push([(x += Math.cos(a) * 0.17), (z += Math.sin(a) * 0.12)]); } g.lineWidth = (3 + rnd() * (que === "wagyu" ? 6 : 8)) * k; g.globalAlpha = 0.75; curva(l); g.stroke(); } g.globalAlpha = 0.34; brillo(9, "#ffffff", 13); g.restore();
    g.save(); dentro(0.02); g.globalAlpha = 0.55; g.strokeStyle = "#e8bf96"; g.lineWidth = 3; traza(adentro(m.pts, 0.1 * k)); g.setLineDash([30, 22, 60, 16]); g.stroke(); g.restore();
    if (c.k === "tbone") { g.save(); dentro(0.03); hueso([[-2.3, 1.02], [-1, 1.12], [0.6, 1.14], [2.3, 0.82]], 0.27); hueso([[0.05, 1.05], [-0.1, 0.3], [-0.05, -0.5], [-0.15, -1.15]], 0.24); hueso([[-1.2, 1.1], [0, 1.14], [1.2, 1.06]], 0.2); g.restore(); }
    if (c.k === "chuleta") { g.save(); dentro(0); hueso([[-0.9, 0.55], [0.2, 0.36], [1.1, 0.06], [2.2, 0.06], [3, 0.06]], 0.36); g.fillStyle = "#fff7e4"; g.beginPath(); g.arc(...P(m.a([3, 0.08])), 70 * k, 0, 7); g.fill(); g.restore(); }
    if (c.k === "bota") { g.save(); dentro(0); const [x, y] = P(m.a([-2.35, 0.95])); for (const [r, col] of [[52, "#c99a62"], [46, "#fff7e4"], [20, "#e58a7c"]]) { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, r * k, r * 0.86 * k, 0.3, 0, 7); g.fill(); } g.restore(); }
  } else if (que === "salmon") { g.save(); cuerpo(0.1); dentro(0.11); g.strokeStyle = T.veta; for (let i = -9; i < 11; i++) { g.lineWidth = (i % 2 ? 8 : 13) * k; const x = i * 0.42; curva([[x + 0.75, -1.7], [x + 0.2, -0.9], [x - 0.1, 0], [x + 0.2, 0.9], [x + 0.75, 1.7]]); g.stroke(); } g.lineWidth = 9 * k; curva([[-3.2, 0], [-1, 0.03], [1, -0.03], [3.2, 0]]); g.stroke(); g.globalAlpha = 0.35; brillo(8, "#ffffff", 12); g.restore(); }
  else if (que === "asada") { // doradita, con su glaseado; los huesos salen por la punta
    g.save(); cuerpo(0); dentro(0); g.globalAlpha = 0.5; g.strokeStyle = "#6e3010"; g.lineWidth = 46 * k; traza(m.pts); g.stroke(); g.globalAlpha = 0.9; g.strokeStyle = "#7b3712"; for (let i = 0; i < 6; i++) { g.lineWidth = 9 * k; const x = -1.2 + i * 0.44 + (c.k === "pierna" ? -0.7 : 0); curva([[x - 0.24, -0.85], [x, 0], [x + 0.2, 0.85]]); g.stroke(); } g.globalAlpha = 0.85; g.lineWidth = 17 * k; g.strokeStyle = T.veta; for (const [x, z, l] of [[-0.95, -0.72, 0.8], [0.35, -0.95, 0.5], [-1.2, -0.1, 0.4], [0.55, -0.35, 0.35]]) { curva([[x, z], [x + l * 0.5, z - 0.1], [x + l, z - 0.03]]); g.stroke(); } g.globalAlpha = 1;
    for (const s of c.k === "manga" ? [-1, 1] : [1]) { const x0 = c.k === "manga" ? 1.72 : 1.5; g.save(); art([[s * x0, -2], [s * (x0 + 0.14), -0.4], [s * (x0 + 0.02), 0], [s * (x0 + 0.14), 0.4], [s * x0, 2], [s * 4.5, 2], [s * 4.5, -2]]); g.clip(); g.fillStyle = "#fff7e4"; g.fillRect(0, 0, W, H); g.globalAlpha = 0.6; g.strokeStyle = "#e4c08c"; g.lineWidth = 16 * k; curva([[s * x0, 0.16], [s * 2.5, 0.12], [s * 3.3, 0.32]]); g.stroke(); g.globalAlpha = 1; g.strokeStyle = "#6e3010"; g.lineWidth = 9 * k; curva([[s * x0, -0.7], [s * (x0 + 0.14), -0.35], [s * (x0 + 0.02), 0], [s * (x0 + 0.14), 0.35], [s * x0, 0.7]]); g.stroke(); g.restore(); } g.restore();
  } else { // el atún elefante azul, visto de arriba
    g.save(); cuerpo(0); dentro(0); g.fillStyle = "#dbe8f7"; art([[-3.4, 2], [-3.2, 0.12], [-2, 0.5], [-0.4, 0.78], [1, 0.55], [2, 0.12], [3.4, 0.2], [3.4, 2]]); g.fill(); g.globalAlpha = 0.5; g.strokeStyle = T.veta; g.lineWidth = 5 * k; for (let i = 0; i < 46; i++) { const x = -1.6 + (i % 12) * 0.28 + ((i / 12) | 0) * 0.14, z = -0.75 + ((i / 12) | 0) * 0.3; curva([[x, z - 0.1], [x + 0.1, z], [x, z + 0.1]]); g.stroke(); } g.globalAlpha = 1;
    g.fillStyle = "#1d3f86"; art([[-0.5, -1.6], [-0.1, -0.95], [0.75, -1.05], [0.5, -1.6]]); g.fill(); art([[2.05, -0.3], [2.6, -0.85], [3.4, -1.5], [3.1, 0], [3.4, 1.5], [2.6, 0.85], [2.05, 0.3]]); g.fill(); g.strokeStyle = "#f2c53d"; g.lineWidth = 12 * k; curva([[1.2, -0.95], [1.45, -0.6], [1.6, -0.5]]); g.stroke(); g.strokeStyle = "#17336f"; g.lineWidth = 9 * k; curva([[-1.75, -0.95], [-1.45, -0.3], [-1.55, 0.35], [-1.8, 0.8]]); g.stroke(); g.fillStyle = "#1d3f86"; art([[-1.2, 0.2], [-0.3, 0.36], [-0.05, 0.62], [-0.9, 0.6]]); g.fill();
    const [x, y] = P(m.a([-2.42, -0.1])); for (const [r, col] of [[33, INK], [27, "#ffffff"], [15, INK]]) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fill(); } g.fillStyle = "#fff"; g.beginPath(); g.arc(x - 5, y - 6, 6 * k, 0, 7); g.fill(); g.restore();
  }
  return cv;
}
const hechos = new Map();
/** Geometría y dibujo de una carne. Se hace una vez: en el letrero de «Primer corte», cuando nadie está moviendo nada. */
export function modelo(c, renderer) {
  const key = `${c.k}${c.s}${c.g ? 1 : 0}`; if (hechos.has(key)) return hechos.get(key); const m = molde(c), n = m.pts.length, h = ALTO, cap = adentro(m.pts, GORDO * m.k), T = TONOS[PLATILLO[c.k][0]];
  const pos = [], idx = [], al = Math.sign(m.pts.reduce((a, p, i) => { const q = m.pts[(i + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)); [[0, 0.06], [0.07, 0], [h - 0.13, 0], [h - 0.045, 0.03], [h, GORDO]].forEach(([y, d]) => adentro(m.pts, d * m.k).forEach(([x, z]) => pos.push(x, y, z)));
  for (let r = 0; r < 4; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + ((i + 1) % n); al > 0 ? idx.push(a, a + n, b, b, a + n, b + n) : idx.push(a, b, a + n, b, b + n, a + n); }
  const lado = new THREE.BufferGeometry(); lado.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); lado.setIndex(idx); lado.computeVertexNormals();
  { // el hueso también es blanco por un lado
    const piel = new THREE.Color(T.lado), hueso = new THREE.Color("#f6e3c4"), desde = { manga: [-1.8, 1.8], pierna: [null, 1.6] }[c.k], fuera = (x) => desde?.some((d) => { if (d === null) return false; const e = m.a([d, 0])[0]; return Math.sign(d) * Math.sign(m.a([1, 0])[0] - m.a([0, 0])[0]) > 0 ? x > e : x < e; }), col = []; for (let i = 0; i < pos.length; i += 3) (fuera(pos[i]) ? hueso : piel).toArray(col, i); lado.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); }
  const arriba = new THREE.BufferGeometry(), uv = cap.flatMap(([x, z]) => [0.5 + (x * PX) / W, 0.5 - (z * PX) / H]), tri = THREE.ShapeUtils.triangulateShape(cap.map(([x, z]) => new THREE.Vector2(x, z)), []).flatMap((t) => { const [a, b, d] = t.map((i) => cap[i]), s = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]); return s > 0 ? [t[0], t[2], t[1]] : t; });
  arriba.setAttribute("position", new THREE.Float32BufferAttribute(cap.flatMap(([x, z]) => [x, h, z]), 3)); arriba.setAttribute("normal", new THREE.Float32BufferAttribute(cap.flatMap(() => [0, 1, 0]), 3)); arriba.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); arriba.setIndex(tri);
  const tex = new THREE.CanvasTexture(dibuja(c, m)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; renderer?.initTexture(tex); const out = { c, pts: m.pts, k: m.k, area: area(m.pts), lado, arriba, tex, T }; hechos.set(key, out); return out;
}
/** Dónde entra y sale el filo de la carne (`u` de 0 a 1, de la punta de cerca a la de lejos), en pares. */
export function cruces(pts, x0, x1, D) {
  const f = ([x, z]) => x - filo(x0, x1, z), l = []; for (let i = 0, n = pts.length; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], fa = f(a), fb = f(b); if (fa < 0 !== fb < 0) { const z = a[1] + ((b[1] - a[1]) * fa) / (fa - fb); l.push((D - z) / (2 * D)); } } return l.sort((a, b) => a - b);
}
const N = 5; // cuántos pedazos de filo como mucho
export function crearCarne({ grad, contorno }) {
  const root = new THREE.Group(), planos = [new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e3), new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e3)], v = new THREE.Vector3(), nw = new THREE.Vector3(), inv = new THREE.Quaternion();
  const toon = (o, i) => new THREE.MeshToonMaterial({ gradientMap: grad, clippingPlanes: [planos[i]], clipShadows: true, ...o }), vacio = new THREE.BufferGeometry(); for (const k of ["position", "normal", "color"]) vacio.setAttribute(k, new THREE.Float32BufferAttribute([0, 0, 0], 3));
  const mitades = [0, 1].map((i) => {
    const g = new THREE.Group(), gira = new THREE.Group(), lado = new THREE.Mesh(vacio, toon({ vertexColors: true }, i)), arriba = new THREE.Mesh(vacio, toon({ color: "#fff" }, i)), tinta = contorno(0.036).clone(); tinta.onBeforeCompile = contorno(0.036).onBeforeCompile; tinta.customProgramCacheKey = () => "carne-l"; tinta.clippingPlanes = [planos[i]]; const orilla = new THREE.Mesh(vacio, tinta);
    lado.castShadow = arriba.castShadow = true; arriba.receiveShadow = lado.receiveShadow = true; gira.add(lado, arriba, orilla); g.add(gira); root.add(g);
    const cara = new THREE.BufferGeometry(); cara.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3 * 4 * 3), 3)); cara.setAttribute("color", new THREE.BufferAttribute(new Float32Array(N * 3 * 4 * 3), 3)); cara.setIndex(Array.from({ length: N * 3 }, (_, q) => [0, 1, 2, 2, 1, 3].map((x) => q * 4 + x)).flat()); const tapa = new THREE.Mesh(cara, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); tapa.frustumCulled = false; tapa.visible = false; g.add(tapa);
    return { g, gira, lado, arriba, orilla, cara, tapa };
  });
  let mod = null, ang = 0, linea = null; const C = new THREE.Color();
  const me = {
    root, get mod() { return mod; }, get pts() { return girada(mod.pts, ang); },
    /** Le pone otra carne, entera. */
    pon(m) { if (mod !== m) { mod = m; for (const q of mitades) { q.lado.geometry = q.orilla.geometry = m.lado; q.arriba.geometry = m.arriba; const nuevo = !q.arriba.material.map; q.arriba.material.map = m.tex; if (nuevo) q.arriba.material.needsUpdate = true; } } me.entera(); },
    gira(a) { ang = a; for (const q of mitades) q.gira.rotation.y = a; },
    entera() { linea = null; mitades.forEach((q, i) => { q.g.visible = i === 0; q.g.position.set(0, 0, 0); q.g.rotation.set(0, 0, 0); q.tapa.visible = false; }); planos[0].normal.set(0, 1, 0); planos[0].constant = 1e4; planos[1].normal.set(0, 1, 0); planos[1].constant = 1e4; },
    /** La parte por el filo (x0 cerca, x1 lejos). Las mitades se mueven con `abre`. */
    parte(x0, x1, D) {
      const dx = x1 - x0, l = Math.hypot(dx, 2 * D), n = [(2 * D) / l, dx / l], c = cruces(me.pts, x0, x1, D), P = (u) => [x0 + dx * u, D - 2 * D * u]; linea = { n, p: [(x0 + x1) / 2, 0], u: c };
      mitades.forEach((q, i) => {
        q.g.visible = true; q.tapa.visible = true; const pos = q.cara.attributes.position, col = q.cara.attributes.color, s = i ? 1 : -1; pos.array.fill(0); let at = 0;
        const quad = (a, b, e, d, color) => { C.set(color); for (const [x, y, z] of [a, b, e, d]) { pos.setXYZ(at, x, y, z); col.setXYZ(at++, C.r, C.g, C.b); } }, h = ALTO;
        for (let j = 0; j + 1 < c.length && j < N * 2; j += 2) { const [a, b] = [P(c[j]), P(c[j + 1])], m = (p, d, y) => [p[0] + n[0] * d * s, y, p[1] + n[1] * d * s]; quad(m(a, 0, 0), m(b, 0, 0), m(a, 0, h - 0.02), m(b, 0, h - 0.02), mod.T.corte); quad(m(a, -0.026, h + 0.004), m(b, -0.026, h + 0.004), m(a, 0.012, h + 0.004), m(b, 0.012, h + 0.004), INK); quad(m(a, 0.012, h + 0.003), m(b, 0.012, h + 0.003), m(a, 0.07, h + 0.003), m(b, 0.07, h + 0.003), mod.T.corte); }
        pos.needsUpdate = col.needsUpdate = true; q.cara.computeBoundingSphere();
      }); me.abre(0);
    },
    /** Separa las mitades `d` (y las ladea tantito). */
    abre(d, y = 0, cae = 0) { if (!linea) return; mitades.forEach((q, i) => { const s = i ? 1 : -1; q.g.position.set(linea.n[0] * d * s, y, linea.n[1] * d * s); q.g.rotation.z = -s * cae; }); },
    /** Las orillas del recorte van en medidas del mundo: hay que ponerlas en cada cuadro después de moverla. */
    recorta() { if (!linea) return; root.updateMatrixWorld(true); mitades.forEach((q, i) => { const s = i ? 1 : -1; nw.set(linea.n[0] * s, 0, linea.n[1] * s).transformDirection(q.g.matrixWorld); v.set(linea.p[0], 0, linea.p[1]).applyMatrix4(q.g.matrixWorld); planos[i].setFromNormalAndCoplanarPoint(nw, v); }); },
    /** El centro de cada mitad (para sus números), en medidas de la carne. */
    centros() { const pts = me.pts, s = [[0, 0, 0], [0, 0, 0]]; for (let x = -3.3; x <= 3.3; x += 0.15) for (let z = -1.7; z <= 1.7; z += 0.15) { let d = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if (pts[i][1] > z !== pts[j][1] > z && x < ((pts[j][0] - pts[i][0]) * (z - pts[i][1])) / (pts[j][1] - pts[i][1]) + pts[i][0]) d = !d; if (d) { const q = s[linea && (x - linea.p[0]) * linea.n[0] + (z - linea.p[1]) * linea.n[1] > 0 ? 1 : 0]; q[0] += x; q[1] += z; q[2]++; } } return s.map((q) => (q[2] ? [q[0] / q[2], q[1] / q[2]] : null)); },
  };
  return me;
}
