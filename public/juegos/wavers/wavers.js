// «Carrera de wavers»: PRUEBA DE MANEJO (paso 1 de docs/juego-wavers.md, 2026-12-31). Una pista gris, tú contra cuatro que corren solos, en este aparato y sin guardar nada.
// Solo responde una pregunta: ¿se siente bien manejar? El manejo está en manejo.js (medido de mario.mp4) y la pista en pista.js; aquí van la pantalla, el dedo y la cámara.
//   index.html[#solo=1 (tu lugar corre solo)][&ya=1 (sin menú)][&fps=1][&d=2][&modo=manual][&t=40 (empieza ese segundo, para fotos)]
import * as THREE from "three";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import * as audio from "./audio.js";
import { crearEfectos } from "./efectos.js";
import { crearBot } from "./bot.js";
import * as R from "./manejo.js";
import { arma, gira, PRUEBA, TAU } from "./pista.js";
const $ = (id) => document.getElementById(id), H = new URLSearchParams(location.hash.slice(1)), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const P = arma(PRUEBA), VUELTAS = 2, SOLO = H.has("solo"), GENTE = ["Nami", "Conis", "Wyper", "Aisa"];

// ---------- Lo que escoge cada quien ----------
const lee = () => { try { return JSON.parse(localStorage.getItem("ohara-wavers-prueba") ?? "{}"); } catch { return {}; } };
const pref = { sens: "normal", nivel: "2", cuida: "1", ...lee() }; if (H.has("d")) pref.nivel = H.get("d"); if (H.has("modo")) pref.modo = H.get("modo"); if (!["auto", "manual"].includes(pref.modo)) pref.modo = pref.modo === "experto" ? "manual" : "auto";
const pinta = () => { for (const o of document.querySelectorAll(".ops")) for (const b of o.children) b.classList.toggle("on", b.dataset.v === pref[o.dataset.k]); $("como").innerHTML = COMO[pref.modo].map(([a, b]) => `<b>${a}</b><span>${b}</span>`).join(""); };
const COMO = { auto: [["A los lados", "dar vuelta. Acelera sola."], ["Más rato", "derrapa sola."], ["Suelta", "sale el turbo."], ["Un toque", "usar el dial de aire."]], manual: [["Toca", "brinca. Sin soltar, desliza: derrapa a ese lado."], ["Más lejos", "gira más y carga más rápido."], ["Al otro lado", "se abre, hasta ir derecho."], ["Suelta", "sale el turbo. Vuelve a tocar para cambiar de lado."]] };
for (const o of document.querySelectorAll(".ops")) o.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; pref[o.dataset.k] = b.dataset.v; try { localStorage.setItem("ohara-wavers-prueba", JSON.stringify(pref)); } catch { /* sin guardar */ } pinta(); });

// ---------- Escena ----------
const stage = crearEscena($("c")), { renderer, scene, camera, grad, brillos } = stage, cielo = scene.children.find((o) => o.geometry?.type === "SphereGeometry"), mar = scene.children.find((o) => o.geometry?.type === "PlaneGeometry"); mar.visible = false; camera.near = 0.3; camera.far = 620; cielo.renderOrder = -1; cielo.material.depthTest = false;
// Aquí se da la vuelta completa: las nubes se repiten exactas para que no se vea la costura a la espalda.
cielo.material.fragmentShader = cielo.material.fragmentShader.replace("float h(vec2 p){", "float h(vec2 p){p.x=mod(p.x,32.);").replace("atan(d.x,-d.z)*5.", "atan(d.x,-d.z)*5.0929582").replace("n(u*2.1)", "n(u*2.)").replace("n(u*4.3)", "n(u*4.)");
 scene.fog = new THREE.Fog("#c6e6f7", 130, 420);
const fx = crearEfectos(scene, camera);
let dpr = Math.min(devicePixelRatio || 1, 2), lentos = 0;
const mide = () => { const w = innerWidth, h = innerHeight, s = renderer.getSize(new THREE.Vector2()); if (s.x !== w || s.y !== h || renderer.getPixelRatio() !== dpr) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); } camera.aspect = w / h; };
const toon = (o) => new THREE.MeshToonMaterial({ gradientMap: grad, ...o }), lienzo = (w, h, f) => { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); f(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
/** Una cinta a lo largo de la pista, de `a` a `b` metros a los lados. `si(i)` = ¿hay aquí? */
function cinta(a, b, mat, { si = () => true, alto = 0, altoB = alto, cada = 12 } = {}) {
  const pos = [], uv = [], nor = [], idx = []; for (let i = 0; i <= P.N; i++) { const c = P.M(i), y = c.y + c.rampa; for (const [l, h, u] of [[a, alto, 0], [b, altoB, 1]]) { pos.push(c.x - c.tz * l, y + h, c.z + c.tx * l); uv.push(u, (i * P.paso) / cada); nor.push(...(Math.abs(b - a) < 0.05 ? [c.tz * Math.sign(a), 0, -c.tx * Math.sign(a)] : [0, 1, 0])); } if (i < P.N && si(P.M(i), P.M(i + 1))) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; scene.add(m); return m;
}
function pista() {
  const A = P.ancho, ruido = (x, w, h, n, c) => { for (let i = 0; i < n; i++) { x.fillStyle = c[i % c.length]; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 3 + Math.random() * 16); } };
  const asfalto = lienzo(512, 512, (x, w, h) => { x.fillStyle = "#737c88"; x.fillRect(0, 0, w, h); ruido(x, w, h, 2600, ["#7d8692", "#69727e", "#858e9a", "#646d79"]); x.fillStyle = "#e9eef4"; for (let i = 0; i < 4; i++) for (const d of [0, 1]) x.fillRect(w / 2 - 11 + d * 11, h * (i / 4) + d * 32, 11, 32); x.fillStyle = "#e7b15a"; x.fillRect(5, 0, 8, h); x.fillRect(w - 13, 0, 8, h); });
  const pasto = lienzo(256, 256, (x, w, h) => { x.fillStyle = "#a9b7a4"; x.fillRect(0, 0, w, h); ruido(x, w, h, 900, ["#b4c1ae", "#9dac98"]); }), rayas = lienzo(16, 64, (x) => { x.fillStyle = "#fff"; x.fillRect(0, 0, 16, 64); x.fillStyle = "#ea6a4a"; x.fillRect(0, 0, 16, 32); });
  const mate = (map, o = {}) => new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, ...o }), hay = (a, b) => a.piso && b.piso && Math.abs(a.rampa - b.rampa) < 0.8, no = (o) => (a, b) => hay(a, b) && o(a), ramp = lienzo(64, 64, (x) => { x.fillStyle = "#1c8fe6"; x.fillRect(0, 0, 64, 64); x.strokeStyle = "#9fe2ff"; x.lineWidth = 9; for (const y of [8, 40]) { x.beginPath(); x.moveTo(4, y); x.lineTo(32, y + 20); x.lineTo(60, y); x.stroke(); } });
  cinta(-A, A, mate(asfalto), { si: (a, b) => hay(a, b) && !a.rampa }); cinta(-A, A, mate(ramp), { si: (a, b) => hay(a, b) && a.rampa > 0, cada: 3 });
  for (const s of [-1, 1]) { cinta(s * A, s * (A + 0.9), mate(rayas), { si: hay, alto: 0.03, cada: 4 }); cinta(s * (A + 0.9), s * (A + P.pasto + 0.4), mate(pasto), { si: no((a) => a.o === "p"), cada: 8 }); cinta(s * (A + P.pasto), s * (A + P.pasto + 0.02), toon({ color: "#dfe6ee", side: THREE.DoubleSide }), { si: no((a) => a.o === "p"), altoB: 1.1 }); cinta(s * (A + 0.75), s * (A + 0.77), toon({ color: "#5d83b4", side: THREE.DoubleSide }), { si: (a) => a.o === "b", altoB: 0.95 });
    cinta(s * (A + 0.9), s * (A + 0.92), toon({ color: "#8a94a3", side: THREE.DoubleSide }), { si: hay, altoB: -2.4 }); }
  // meta, postes y arcos: lo que pasa a los lados es lo que hace sentir la velocidad
  const meta = P.M(0), cuadro = lienzo(128, 32, (x) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? "#fff" : "#22303f"; x.fillRect(i * 8, j * 8, 8, 8); } }), m = new THREE.Mesh(new THREE.PlaneGeometry(A * 2, 3.3).rotateX(-PI / 2), mate(cuadro)); m.position.set(meta.x, meta.y + 0.04, meta.z); m.rotation.y = -PI / 2 - meta.a; scene.add(m);
  const gris = toon({ color: "#c7d0da" }), azul = toon({ color: "#7f9cc0" }), oro = toon({ color: "#f2c14e" }), arcos = [], cosa = new THREE.Object3D();
  for (let i = 30; i < P.N - 20; i += 78) { const c = P.M(i); if (!c.piso || !P.M(i + 20).piso) continue; cosa.position.set(c.x, c.y - 0.5, c.z); cosa.rotation.y = -PI / 2 - c.a; cosa.updateMatrix(); arcos.push(cosa.matrix.clone()); } const at = new THREE.InstancedMesh(new THREE.TorusGeometry(A + 1.9, 0.5, 8, 28, PI), oro, arcos.length); arcos.forEach((q, i) => at.setMatrixAt(i, q)); at.frustumCulled = false; scene.add(at);
  const postes = []; for (let i = 0; i < P.N; i += 9) for (const s of [-1, 1]) { const c = P.M(i); if (c.o === "n" || !c.piso) continue; const l = s * (c.o === "b" ? A + 1.6 : A + P.pasto + 1.4), t = i % 27 === 0 ? 3 : 1; cosa.position.set(c.x - c.tz * l, c.y + 0.6 * t, c.z + c.tx * l); cosa.rotation.y = i; cosa.scale.set(1, t, 1); cosa.updateMatrix(); postes.push(cosa.matrix.clone()); } cosa.scale.set(1, 1, 1);
  const po = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 1.6, 0.7), azul, postes.length); postes.forEach((q, i) => po.setMatrixAt(i, q)); po.frustumCulled = false; scene.add(po);
  const bl = []; for (let k = 0; k < 90; k++) { const i = Math.floor((k / 90) * P.N), c = P.M(i), s = k % 2 ? 1 : -1, l = s * (A + 20 + ((k * 37) % 26)), x = c.x - c.tz * l, z = c.z + c.tx * l; if (P.m.some((q) => Math.hypot(q.x - x, q.z - z) < A + 15)) continue; const h = 6 + ((k * 53) % 17); cosa.position.set(x, c.y - 8 + h / 2, z); cosa.rotation.y = k; cosa.scale.set(7, h + 8, 7); cosa.updateMatrix(); bl.push(cosa.matrix.clone()); } cosa.scale.set(1, 1, 1); const bq = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), gris, bl.length); bl.forEach((q, i) => bq.setMatrixAt(i, q)); bq.frustumCulled = false; scene.add(bq);
  const nubes = new THREE.Mesh(new THREE.CircleGeometry(900, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: "#dff1fb" })); nubes.position.set(40, -7, 130); scene.add(nubes);
  // chorros de velocidad
  for (const c of P.chorros) { const q = P.M(c.i), o = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: lienzo(64, 96, (x) => { x.fillStyle = "#ff8a1f"; x.fillRect(0, 0, 64, 96); x.strokeStyle = "#ffe98a"; x.lineWidth = 11; for (const y of [26, 56, 86]) { x.beginPath(); x.moveTo(8, y); x.lineTo(32, y - 20); x.lineTo(56, y); x.stroke(); } }) })); o.position.set(q.x - q.tz * c.lat, q.y + 0.05, q.z + q.tx * c.lat); o.rotation.y = -PI / 2 - q.a; scene.add(o); }
}
const LOGO = '<svg viewBox="0 0 48 48"><path d="M24 5c11 0 19 8 19 18 0 11-9 20-20 20C13 43 6 36 6 27c0-8 6-14 13-14 6 0 11 5 11 10 0 5-4 8-8 8-3 0-6-2-6-5" fill="#ffe2a8" stroke="#28405f" stroke-width="4" stroke-linecap="round"/></svg>'; $("tengo").innerHTML = LOGO; $("tengo").firstChild.style.visibility = "hidden";
let cajas = [];
function ponCajas() { const mat = new THREE.MeshToonMaterial({ gradientMap: grad, color: "#8fe3ff", transparent: true, opacity: 0.72 }), nucleo = toon({ color: "#ffffff" }); cajas = P.cajas.map((c) => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.25, 1.25), mat), new THREE.Mesh(new THREE.IcosahedronGeometry(0.36), nucleo)); g.position.set(c.x, c.y + 1.15, c.z); scene.add(g); return { ...c, g, vuelve: 0 }; }); }

// ---------- La waver y quien la maneja ----------
const INK = new THREE.MeshBasicMaterial({ color: "#14202f", side: THREE.BackSide }); INK.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed += normalize(normal) * .035;"); };
function waver(color) {
  const g = new THREE.Group(), pon = (geo, c, linea = true) => { const m = new THREE.Mesh(geo, toon({ color: c })); g.add(m); if (linea) g.add(new THREE.Mesh(geo, INK)); return m; }, bola = (r, x, y, z, a, b, c) => new THREE.SphereGeometry(r, 20, 14).scale(a, b, c).translate(x, y, z);
  pon(bola(1, 0, 0.3, 0.1, 0.56, 0.24, 1.22), color); pon(bola(1, 0, 0.4, 0.95, 0.36, 0.24, 0.5), "#ffffff"); pon(new THREE.BoxGeometry(0.66, 0.06, 1.25).translate(0, 0.52, -0.2), "#5b4636"); pon(new THREE.CylinderGeometry(0.055, 0.065, 0.95, 10).rotateX(-0.28).translate(0, 0.95, 0.62), "#dfe6ee"); pon(new THREE.CylinderGeometry(0.06, 0.06, 0.92, 10).rotateZ(PI / 2).translate(0, 1.4, 0.48), "#33404f"); pon(new THREE.TorusGeometry(0.2, 0.11, 10, 18).translate(0, 0.42, -1.12), "#ffe2a8"); for (const s of [-1, 1]) pon(bola(0.5, s * 0.55, 0.22, -0.35, 0.34, 0.26, 1.25), "#ffffff"); return g;
}
const fuego = lienzo(64, 128, (x) => { const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, "#fff"); g.addColorStop(0.35, "#ffffffd0"); g.addColorStop(1, "#ffffff00"); x.fillStyle = g; x.beginPath(); x.moveTo(8, 0); x.quadraticCurveTo(0, 60, 32, 128); x.quadraticCurveTo(64, 60, 56, 0); x.fill(); });
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
let crew, corren = [];
function corredor(k, nombre, color, ropa) {
  const root = new THREE.Group(), cuerpo = new THREE.Group(), nave = waver(color), chan = crew.crear({ color, ropa }); chan.root.scale.setScalar(0.62); chan.root.position.set(0, 0.55, -0.12); chan.anima("stand"); cuerpo.add(nave, chan.root); root.add(cuerpo); scene.add(root);
  const llama = [-1, 1].map((s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.7).translate(0, -0.85, 0).rotateX(PI / 2), new THREE.MeshBasicMaterial({ map: fuego, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: "#ffb02e" })); m.position.set(s * 0.3, 0.4, -1.25); m.visible = false; cuerpo.add(m); return m; }), sombra = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-PI / 2).scale(0.75, 1, 1.35), new THREE.MeshBasicMaterial({ color: "#1c2a3c", transparent: true, opacity: 0.32, depthWrite: false })); scene.add(sombra);
  return { k, nombre, color, root, cuerpo, nave, chan, llama, sombra, w: null, bot: null, yaw: 0, vyaw: 0, lado: 0, pitch: 0, da: 0, fin: 0, vueltas: [], antes: null };
}

// ---------- El dedo ----------
// Como el original: un solo pulgar, donde sea. A los lados das vuelta; un toque (con ese u otro dedo) usa el objeto; deslizar rápido arriba o abajo también.
// En Manual, tocar ya es brincar; con otro dedo que se quede puesto se cierra más la curva (handcam3.mp4).
const mando = { u: 0, toca: false, derrapa: false, sola: false, manual: false, n: 0, ayuda: 1, cuida: true }, teclas = new Set(); let dedo = null, otro = null, objeto = 0;
/** Cuánto hay que mover el dedo para llegar al tope: en el original, 28 % del ancho de la pantalla. En Automático un poco menos. */
const RANGO = { suave: 0.35, normal: 0.275, rapida: 0.19 }, rango = () => Math.min(innerWidth, innerHeight, 560) * RANGO[pref.sens] * (pref.modo === "manual" ? 1 : 0.8);
/** Si tocaste cerca de la orilla, hacia ese lado alcanza con llegar a la orilla. */
const cabe = (d) => Math.min(rango(), Math.max(38, (d < 0 ? dedo.x0 : innerWidth - dedo.x0) - 10));
addEventListener("contextmenu", (e) => e.preventDefault());
$("c").addEventListener("pointerdown", (e) => {
  e.preventDefault(); if (dedo) { if (pref.modo !== "manual" || otro) objeto = 1; else otro = { id: e.pointerId, x: e.clientX, x1: e.clientX, t: performance.now(), usa: false }; return; } const r = $("recto").getBoundingClientRect(), recto = pref.modo === "manual" && Math.hypot(e.clientX - r.x - r.width / 2, e.clientY - r.y - r.height / 2) < 66; dedo = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), lejos: 0, recto }; try { $("c").setPointerCapture(e.pointerId); } catch { /* ya no está */ } mando.toca = true; mando.n++; salidaToca = carrera ? carrera.t : null;
});
addEventListener("pointermove", (e) => { if (otro && e.pointerId === otro.id) { otro.x = e.clientX; if (Math.abs(otro.x - otro.x1) > 14) otro.usa = true; return; } if (!dedo || e.pointerId !== dedo.id) return; const q = rango() * (pref.modo === "manual" ? 1.3 : 1); dedo.x = e.clientX; dedo.y = e.clientY; dedo.lejos = Math.max(dedo.lejos, Math.hypot(e.clientX - dedo.x0, e.clientY - dedo.y0)); const d = e.clientX - dedo.x0; if (Math.abs(d) > q) dedo.x0 = e.clientX - Math.sign(d) * q; });
const suelta = (e) => { if (otro && e.pointerId === otro.id) { if (!otro.usa && e.type === "pointerup") objeto = 1; otro = null; return; } if (!dedo || e.pointerId !== dedo.id) return; if (otro?.usa) { dedo = { ...dedo, id: otro.id, x: otro.x, lejos: 99 }; otro = null; return; } const ms = performance.now() - dedo.t, dy = e.clientY - dedo.y0; if (e.type === "pointerup" && ms < 260 && (dedo.lejos < 13 || (Math.abs(dy) > 46 && Math.abs(dy) > Math.abs(e.clientX - dedo.x0) * 1.6))) objeto = 1; dedo = null; mando.toca = false; };
for (const n of ["pointerup", "pointercancel"]) addEventListener(n, suelta); addEventListener("blur", () => { teclas.clear(); dedo = otro = null; });
addEventListener("keydown", (e) => { if (e.repeat) return; teclas.add(e.code); if (["KeyJ", "ArrowUp", "KeyW"].includes(e.code)) objeto = 1; if (e.code === "Space" && carrera) { salidaToca = carrera.t; e.preventDefault(); } }); addEventListener("keyup", (e) => teclas.delete(e.code));
let uTec = 0; const controla = (dt) => {
  mando.manual = pref.modo === "manual"; mando.cuida = pref.cuida === "1"; mando.ayuda = (mando.manual ? 0.5 : 1) * (mando.cuida ? 1 : 0.5); mando.sola = false; if (otro && performance.now() - otro.t > 170) otro.usa = true; const k = (teclas.has("ArrowRight") || teclas.has("KeyD") ? 1 : 0) - (teclas.has("ArrowLeft") || teclas.has("KeyA") ? 1 : 0);
  if (dedo) { const d = (otro?.usa ? otro.x : dedo.x) - dedo.x0, q = clamp(d / cabe(d), -1, 1), m = Math.abs(q); mando.u = m < 0.07 ? 0 : Math.sign(q) * ((m - 0.07) / 0.93); mando.derrapa = mando.manual && !dedo.recto; mando.sola = mando.manual && dedo.recto; uTec = 0; }
  else { uTec += (k - uTec) * Math.min(1, dt * 12); mando.u = Math.abs(uTec) < 0.02 ? 0 : uTec; mando.toca = k !== 0; if (teclas.has("Space")) { mando.manual = true; mando.derrapa = true; } else { mando.derrapa = false; mando.sola = mando.manual && k !== 0; } }
  const D = $("dedo"); D.classList.toggle("ve", Boolean(dedo) && Boolean(carrera)); if (dedo) { D.style.setProperty("--r", `${rango()}px`); D.style.setProperty("--x", `${dedo.x0}px`); D.style.setProperty("--y", `${dedo.y}px`); D.style.setProperty("--d", `${clamp(dedo.x - dedo.x0, -rango(), rango())}px`); D.className = `ve ${yo?.w?.der ? `n${yo.w.nivel}` : ""}`; }
};

// Solo en la prueba por WiFi (nunca en internet): guarda qué hizo el dedo en cada carrera, para afinar el manejo con alguien de verdad. Nada más eso: números, sin datos de nadie.
const PRUEBA_LOCAL = /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname); let cinta30 = [], tCinta = 0, corrida = 0;
function apunta(dt) { if (!PRUEBA_LOCAL || SOLO || !carrera || carrera.t < 0 || yo.fin || (tCinta -= dt) > 0) return; tCinta = 1 / 30; const w = yo.w, n = (v, d = 2) => Number(v.toFixed(d)); cinta30.push([n(carrera.t), n(mando.u), mando.toca ? 1 : 0, n(w.x), n(w.z), n(w.a), n(w.om), w.der, w.nivel, n(w.v), n(w.lat), w.i, w.turbo > 0 ? 1 : 0]); if (cinta30.length >= 240) manda("sigue"); }
function manda(como) { if (!PRUEBA_LOCAL || cinta30.length < 15) return; const q = JSON.stringify({ corrida, como, pref, w: innerWidth, h: innerHeight, rango: rango(), cuenta, cinta: cinta30 }); cinta30 = []; fetch("/grabacion", { method: "POST", body: q, keepalive: q.length < 60000 }).catch(() => {}); }
addEventListener("pagehide", () => manda("salió"));

// ---------- La carrera ----------
let carrera = null, yo = null, salidaToca = null, acum = 0, ultimo = 0, camA = 0, camY = 0, fov = 70, tiembla = 0, cerca = 0; const cuenta = {};
const grande = (t) => { const b = $("big"); b.textContent = t; b.classList.remove("ve"); void b.offsetWidth; b.classList.add("ve"); }, nota = (t, c = "#fff") => { const b = $("nota"); b.textContent = t; b.style.color = c; b.classList.remove("ve"); void b.offsetWidth; b.classList.add("ve"); }, seg = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`, vibra = (n) => { try { navigator.vibrate?.(n); } catch { /* no hay */ } };
function empieza() {
  const v = R.NIVEL[pref.nivel] ?? 24; for (const k in cuenta) delete cuenta[k]; corren.forEach((g, i) => { const l = i === 0 ? 4 : i - 1; g.w = R.nueva(P, { atras: 5 + l * 3.4, lat: l % 2 ? 2.6 : -2.6, v: v * (g === yo ? 1 : 0.965 + i * 0.006) }); g.bot = g !== yo || SOLO ? crearBot(i * 11 + Math.floor(Math.random() * 90) + 3, 0.35 + i * 0.13) : null; g.fin = 0; g.vueltas = []; g.antes = null; g.da = 0; });
  carrera = { t: -3.6, dice: 4, orden: [...corren] }; camA = yo.w.a; camY = yo.w.y; acum = 0; salidaToca = null; objeto = 0; cinta30 = []; corrida = Date.now(); $("menu").hidden = true; $("hud").hidden = false; $("tech").hidden = false; $("recto").hidden = pref.modo !== "manual" || !matchMedia("(pointer: coarse)").matches; for (const c of cajas) c.vuelve = 0;
}
function paso(dt) {
  const c = carrera; c.t += dt; if (c.t < 0) return;
  if (!c.va) { c.va = true; const a = salidaToca === null ? 9 : -salidaToca; if (a < 9 && a >= 0) { if (a <= R.SALIDA.antes && a > 0.02) { R.turbo(yo.w, R.SALIDA.t, 1.3, 8); } else if (a <= 1.6 && mando.toca) { yo.w.ahoga = R.SALIDA.ahoga; nota("Muy pronto", "#ff9a8a"); } } for (const g of corren) if (g.bot && Math.random() < 0.5) R.turbo(g.w, 0.7, 1.25, 8); }
  for (const g of corren) { const m = g.bot ? g.bot.piensa(g.w, P, dt) : mando; if (g.fin && !g.bot) { g.bot = crearBot(9, 0.5); } R.avanza(g.w, m, P, dt); R.rebufo(g.w, corren.map((o) => o.w), dt); if (g.w.ruleta > 0 && (g.w.ruleta -= dt) <= 0) { g.w.dial = 1; if (g === yo) audio.listo(); } }
  for (let i = 0; i < corren.length; i++) for (let j = i + 1; j < corren.length; j++) if (R.empuja(corren[i].w, corren[j].w) && (corren[i] === yo || corren[j] === yo) && c.t - cerca > 0.5) { cerca = c.t; audio.choca(); vibra(12); brillos(V((corren[i].w.x + corren[j].w.x) / 2, corren[i].w.y + 0.8, (corren[i].w.z + corren[j].w.z) / 2), 9, ["#ffe04a", "#fff"], { up: 3, spread: 3 }); }
  for (const q of cajas) { if (c.t < q.vuelve) continue; for (const g of corren) { const w = g.w; if (w.cae || w.saca || Math.hypot(w.x - q.x, w.z - q.z) > 1.35 || Math.abs(w.y - q.y) > 2.4) continue; q.vuelve = c.t + 1.6; if (!w.dial && !(w.ruleta > 0)) w.ruleta = 2; if (g === yo) { audio.caja(); brillos(q.g.position, 16, ["#8fe3ff", "#fff", "#ffe98a"], { up: 4, spread: 5 }); } break; } }
  if (objeto) { objeto = 0; if (!yo.fin) R.usa(yo.w); }
  for (const g of corren) { const n = Math.floor(g.w.recorre / P.largo); if (n > g.vueltas.length && !g.fin) { g.vueltas.push(c.t); if (n >= VUELTAS) { g.fin = c.t; if (g === yo) termina(); } else if (g === yo) { grande("¡Última!"); audio.listo(); } } }
  c.orden = [...corren].sort((a, b) => (a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.w.recorre + P.M(0).x * 0 - a.w.recorre));
}
function termina() { manda("terminó"); grande("¡Meta!"); audio.meta(); $("recto").hidden = true; setTimeout(() => resultado(), 2300); }
function resultado() {
  const t = yo.vueltas.map((x, i) => x - (yo.vueltas[i - 1] ?? 0)), mejor = Math.min(...t), n = cuenta; let rec = Infinity; const llave = `ohara-wavers-mejor-${pref.nivel}`; try { rec = Number(localStorage.getItem(llave)) || Infinity; if (mejor < rec && !SOLO) localStorage.setItem(llave, String(mejor)); } catch { /* sin guardar */ }
  $("titulo").textContent = `Llegaste en ${carrera.orden.indexOf(yo) + 1}.º`; $("sub").textContent = mejor < rec ? "¡Es tu mejor vuelta con esta velocidad!" : `Tu mejor vuelta con esta velocidad: ${seg(rec)}`; $("res").hidden = true; $("como").hidden = true; $("cifras").hidden = false;
  $("cifras").innerHTML = [["Mejor vuelta", seg(mejor)], ["Total", seg(yo.fin)], ["Turbos", (n.t1 ?? 0) + (n.t2 ?? 0) + (n.t3 ?? 0)], ["Derrapes", n.der ?? 0], ["Golpes", n.choca ?? 0], ["Caídas", n.cae ?? 0]].map(([a, b]) => `<div><b>${b}</b>${a}</div>`).join(""); $("va").textContent = "Otra vez"; $("menu").hidden = false; $("hud").hidden = true; $("tech").hidden = true;
}
const CHISPA = ["#dfe9f3", "#4fd2ff", "#ff9a2e", "#c66bff"], NOMBRE = { 1: ["¡Turbo!", "#7fe0ff"], 2: ["¡Súper turbo!", "#ffb35c"], 3: ["¡Ultra turbo!", "#dba0ff"], 4: ["¡Dial de aire!", "#ffe98a"], 5: ["¡Buen brinco!", "#fff"], 6: ["¡Chorro!", "#ffb35c"], 7: ["¡Rebufo!", "#c9f2ff"], 8: ["¡Salida perfecta!", "#ffe98a"] };
function avisos(g) { const w = g.w, mio = g === yo; for (const [q, n] of w.pasa) { if (!mio) continue; if (q === "turbo") { audio.turbo(n); fx.aro(g.root, CHISPA[n] ?? "#ffe98a", 4.2, 0.42); nota(...NOMBRE[n]); cuenta[`t${n}`] = (cuenta[`t${n}`] ?? 0) + 1; vibra(n > 1 ? 28 : 16); } else if (q === "chispa") { audio.chispa(n); vibra(9); fx.aro(g.root, CHISPA[n], 2.3, 0.34); for (let i = 0; i < 16; i++) chispea(g, CHISPA[n], i % 2 ? 1 : -1, 1.7); } else if (q === "brinca") audio.brinca(); else if (q === "derrapa") { cuenta.der = (cuenta.der ?? 0) + 1; } else if (q === "choca") { if (n > 0.28) { audio.choca(); cuenta.choca = (cuenta.choca ?? 0) + 1; tiembla = 0.28; vibra(30); } } else if (q === "cae") { audio.cae(); cuenta.cae = (cuenta.cae ?? 0) + 1; } else if (q === "planea" || q === "salta") audio.brinca(); } w.pasa = []; }

// ---------- Dibujar ----------
const ang = (a, b, k) => a + gira(b - a) * k;
function dibuja(g, k, dt, t) {
  const w = g.w, b = g.antes ?? w, x = mix(b.x, w.x, k), z = mix(b.z, w.z, k), y = mix(b.y, w.y, k), a = ang(b.a, w.a, k), e = (r) => 1 - Math.exp(-dt * r), salto = w.hop > 0 ? Math.sin((w.hop / R.BRINCO) * PI) * 0.26 : 0, flota = Math.sin(t * 5 + g.k * 2) * 0.035;
  if (Math.hypot(b.x - w.x, b.z - w.z) > 5) { g.root.position.set(w.x, w.y, w.z); } else g.root.position.set(x, y + salto + flota, z); if (w.saca > 0) g.root.position.y += 1.5 + Math.max(0, w.saca - 0.5) * 3.2; g.root.rotation.y = PI / 2 - a;
  // El cuerpo se ladea ≈27° más que la cámara (medido del video) y llega con un rebotito.
  const abre = w.der && w.hop <= 0 ? w.der * (0.1 + 0.9 * clamp(Math.abs(w.pat) / R.PATINA.de)) * (0.4 + 0.13 * clamp((Math.abs(w.om) - 0.5) / 0.8)) : w.om * 0.22; for (let q = Math.min(dt, 0.05); q > 0; q -= 0.008) { const h = Math.min(q, 0.008); g.vyaw += ((abre - g.yaw) * (w.der ? 150 : 95) - g.vyaw * (w.der ? 17 : 15)) * h; g.yaw += g.vyaw * h; } g.lado += (w.om * 0.16 + w.der * 0.07 - g.lado) * e(9); const c = P.M(w.i), d = P.M(w.i + 4), cuesta = w.aire ? clamp(w.vy / w.v, -0.4, 0.5) * 0.8 : Math.atan2(d.y + d.rampa - c.y - c.rampa, 4 * P.paso); g.pitch += (-cuesta - (w.turbo > 0 ? 0.09 : 0) - g.pitch) * e(8);
  g.cuerpo.rotation.set(g.pitch, -g.yaw, g.lado, "YXZ"); if (w.cae > 0) g.cuerpo.rotation.x += (R.CAIDA - w.cae) * 2.2; g.chan.update(dt); for (const s of [[1, "L"], [-1, "R"]]) { turn(g.chan, `upper${s[1]}`, X, -1.05); turn(g.chan, `upper${s[1]}`, Y, s[0] * -0.25); } turn(g.chan, "spine", Z, -g.lado * 0.6); turn(g.chan, "head", Y, -w.giro * 0.35); turn(g.chan, "spine", X, 0.13 + (w.turbo > 0 ? 0.12 : 0));
  const f = w.turbo > 0; g.llama.forEach((m, i) => { m.visible = f || w.v > 4; m.scale.set(f ? 1.25 : 0.55, 1, (f ? 1.25 : 0.42) * (0.85 + 0.3 * Math.sin(t * 43 + i * 2))); m.material.color.set(f ? "#ff9326" : "#ffffff"); m.material.opacity = f ? 0.95 : 0.4; });
  if (w.der && w.hop <= 0 && !w.aire && w.v > 6 && !calm) { g.da += dt; while (g.da > 0.016) { g.da -= 0.016; g.ds = -(g.ds ?? 1); if (g !== yo && Math.random() > 0.4) continue; if (w.nivel) { chispea(g, CHISPA[w.nivel], g.ds, 1); if (g === yo) chispea(g, CHISPA[w.nivel], -g.ds, 1); } if (Math.random() < (w.nivel ? 0.15 : 0.55)) fx.humo(llanta(g, g.ds), V(Math.cos(w.a - w.pat) * w.v * 0.91, 0.9, Math.sin(w.a - w.pat) * w.v * 0.91), 0.85); } }
  const sy = P.alto(x, z, w.i); g.sombra.visible = c.piso && !w.cae && !w.saca; g.sombra.position.set(x, sy + 0.06, z); g.sombra.rotation.y = g.root.rotation.y - g.yaw; g.sombra.scale.setScalar(clamp(1 - (y - sy) * 0.07, 0.4, 1)); g.sombra.material.opacity = 0.32;
}
/** De dónde sale el humo: la esquina de atrás, del lado `s`. */
const llanta = (g, s) => V(s * 0.62, 0.16, -0.95).applyAxisAngle(Y, g.root.rotation.y - g.yaw).add(g.root.position);
function chispea(g, color, s, f) {
  const w = g.w, r = Math.random, fuera = s * (2.5 + r() * 5.5) * f, v = V(fuera, (1.6 + r() * 3.4) * f, -1 - r() * 3).applyAxisAngle(Y, g.root.rotation.y - g.yaw), lleva = V(Math.cos(w.a - w.pat) * w.v * 0.94, 0, Math.sin(w.a - w.pat) * w.v * 0.94);
  fx.raya(llanta(g, s), v.add(lleva), r() < 0.3 ? "#ffffff" : color, 0.1 + r() * 0.07, 0.24, 0.1, lleva);
}
/** Atrás y arriba, como el original: la waver queda a ~62 % de alto y el horizonte a ~39 %. En el turbo se abre la vista. */
let cayo = 0, corre = 0, lejosT = 0;
function camara(k, dt) {
  const w = yo.w, p = yo.root.position, e = (r) => 1 - Math.exp(-dt * r), alto = innerWidth < innerHeight, mira = w.a; camA = ang(camA, mira, e(28)); corre += (w.pat * 1.1 - corre) * e(9); cayo += ((w.cae > 0 ? 1 : 0) - cayo) * e(w.cae > 0 ? 7 : 12); if (!w.cae) camY += (w.y + (w.saca > 0 ? 1 : 0) - camY) * e(w.aire ? 5 : 11);
  // Del video: 90° de alto (muy abierta), 2.8 m arriba y 5.6 m atrás, viendo 10° para abajo. En el turbo se queda un poquito atrás y se abre.
  const D = (alto ? 5.7 : 5.9) + lejosT, A = alto ? 2.85 : 2.7; lejosT += ((w.turbo > 0 ? 0.75 : 0) - lejosT) * e(w.turbo > 0 ? 9 : 3); fov += ((alto ? 89 : 68) + (w.turbo > 0 && !calm ? 6 : 0) - fov) * e(w.turbo > 0 ? 7 : 3); camera.fov = fov; tiembla = Math.max(0, tiembla - dt); const q = tiembla * 0.5, c = Math.cos(camA), s = Math.sin(camA);
  camera.position.set(p.x - c * D + (Math.random() - 0.5) * q, camY + A + (Math.random() - 0.5) * q, p.z - s * D + (Math.random() - 0.5) * q);
  camera.position.x -= s * corre; camera.position.z += c * corre; // la cámara se va poquito para adentro de la curva: tú quedas del lado de afuera, como en el original
  // Al caerte, la cámara se asoma por la orilla para que se vea la caída.
  if (cayo > 0.01) { const m = P.M(w.i), g = Math.sign(w.lat) || 1; camera.position.x -= m.tz * g * 6 * cayo; camera.position.z += m.tx * g * 6 * cayo; camera.position.y += 3 * cayo; }
  const l = 9 * (1 - cayo); camera.lookAt(p.x + c * l - s * corre * (1 - cayo), (camY + A - (D + 9) * (alto ? 0.176 : 0.15)) * (1 - cayo) + p.y * cayo, p.z + s * l + c * corre * (1 - cayo)); camera.updateProjectionMatrix(); cielo.position.copy(camera.position);
}
function hud() {
  const w = yo.w, n = carrera.orden.indexOf(yo) + 1, set = (id, h) => { const e = $(id); if (e.dataset.v !== h) { e.dataset.v = h; e.innerHTML = h; } }; set("lugar", `${n}<small>.º</small>`); set("vuelta", `Vuelta ${clamp(yo.vueltas.length + 1, 1, VUELTAS)}/${VUELTAS}`); $("tiempo").textContent = seg(Math.max(0, yo.fin || carrera.t)); const T = $("tengo"); T.classList.toggle("hay", w.dial > 0); T.classList.toggle("rueda", w.ruleta > 0); T.firstChild.style.visibility = w.dial || w.ruleta > 0 ? "visible" : "hidden";
}
let cuadros = 0, desde = 0;
function cuadro(ms) {
  requestAnimationFrame(cuadro); const real = (ms - ultimo) / 1000, dt = Math.min(0.05, real); ultimo = ms; if (!crew || document.hidden) return; lentos = clamp(lentos + (real > 0.024 ? 1 : -0.5), 0, 90); if (lentos >= 90 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); lentos = 0; } mide(); controla(dt); apunta(dt);
  cuadros++; if (ms - desde > 1000) { if (H.has("fps")) { $("fps").hidden = false; $("fps").textContent = `${Math.round((cuadros * 1000) / (ms - desde))} cuadros · ${renderer.info.render.calls} dibujos · ${Math.round(renderer.info.render.triangles / 1000)} mil triángulos · ×${dpr}`; } cuadros = 0; desde = ms; }
  if (carrera) { acum += dt; while (acum >= R.DT) { acum -= R.DT; for (const g of corren) g.antes = { x: g.w.x, y: g.w.y, z: g.w.z, a: g.w.a }; paso(R.DT); } const d = Math.ceil(-carrera.t); if (d !== carrera.dice && d <= 3 && carrera.dice > 0) { carrera.dice = d; if (d > 0) { grande(String(d)); audio.pip(); } else { grande("¡Ya!"); audio.pip(1); } } for (const g of corren) avisos(g); hud(); const w = yo.w; audio.sigue(w.v / w.tope, w.der && !w.aire, w.aire, $("menu").hidden); }
  const t = ms / 1000, k = acum / R.DT; for (const g of corren) if (g.w) dibuja(g, k, dt, t); for (const c of cajas) { c.g.visible = !carrera || carrera.t >= c.vuelve; c.g.rotation.set(t * 0.9, t * 1.3, 0); } if (yo?.w) camara(k, dt); fx.mueve(dt); stage.pintar(dt);
}
$("va").addEventListener("click", empieza); $("mudo").addEventListener("click", () => { const m = $("mudo").classList.toggle("off"); audio.callar(m); });
(async () => {
  crew = null; pinta(); pista(); ponCajas(); const c = await cargar(grad, AVATAR); crew = c; corren = ["Tú", ...GENTE].map((n, i) => corredor(i, n, COLORES[i], TRAJES.cielo.ropa)); yo = corren[0]; await Promise.race([Promise.all(corren.map((g) => g.chan.lista)), new Promise((f) => setTimeout(f, 6000))]); empieza(); carrera = null; $("hud").hidden = true; $("tech").hidden = true; $("recto").hidden = true; mide(); camara(1, 1); await stage.calienta(crew, corren.map((g) => g.chan)); $("load").classList.add("bye"); $("menu").hidden = false; if (H.has("ya")) { empieza(); if (H.has("t")) { const n = Number(H.get("t")) / R.DT; for (let i = 0; i < n; i++) { paso(R.DT); for (const g of corren) g.w.pasa = []; } camA = yo.w.a; camY = yo.w.y; } } window.__w = { get yo() { return yo; }, get carrera() { return carrera; }, mando, P, cuenta };
})().catch((e) => { console.error(e); $("load").textContent = "No se pudo cargar. Recarga la página."; });
requestAnimationFrame(cuadro);
