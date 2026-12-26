// El expreso del tesoro: dibujo, cámara, controles. Reglas (también las usa el servidor): tren-reglas.js. Los modelos salen de
// Blender en la carpeta aparte «ohara-juego-prototipo» (blender/tren.py). Servidor: lib/chests/ (AGENTS.md).
//   index.html#c=CÓDIGO  jugar una partida: el servidor da la semilla, repite los movimientos y decide si se ganó la carta
//   index.html#ver=ID    Studio: verla en vivo o repetida (solo ADMIN) · …&obs=TOKEN[&s=1][&q=1] dentro del overlay de OBS
//   index.html#prueba=1[&n=1|2|3][&d=1–4]  sin guardar nada (n = qué tan difícil es la ruta de la carta · d = dificultad del juego)
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as audio from "./tren-audio.js";
import * as R from "./tren-reglas.js";
import { loadChan } from "../cofres/chan.js";
import { loadPiece, copyPiece, repaint, wear } from "../motor/pieza.js";

const $ = (id) => document.getElementById(id), calm = matchMedia("(prefers-reduced-motion: reduce)").matches, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (t) => { t = clamp(t); return t * t * (3 - 2 * t); }, ease = (k, dt) => 1 - Math.exp(-k * dt);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin guardar */ } } };
const HASH = new URLSearchParams(location.hash.slice(1)), CODE = HASH.get("c"), WATCH = HASH.get("ver"), DEMO = !CODE && !WATCH, OBS = WATCH && HASH.get("obs");
const tell = (juego) => { if (OBS) parent.postMessage({ juego }, location.origin); }; // al overlay: "ready" = ya se ve; "done" = terminó
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const chosen = /(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] ?? (navigator.language?.toLowerCase().startsWith("es") ? "es" : "en"), EN = CODE && chosen === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
if (OBS) document.documentElement.classList.add("obs");
const ask = async (url, body) => { const res = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true } : { cache: "no-store" }), j = await res.json().catch(() => ({})); if (!res.ok) throw Object.assign(new Error(j.error || T("Algo falló", "Something went wrong")), { status: res.status, have: j.have }); return j; };
const server = (op, more) => ask("/api/juegos/tren", { op, code: CODE, ...more }), sleep = (ms) => new Promise((f) => setTimeout(f, ms));
const { LANE, TRAMO, CRUCE, CHOQUE, ZONA } = R, SEA = -5, FAR = 152;
// Dónde va cada pieza nueva (modelos de Meshy, ver «ohara-juego-prototipo/meshy»). Solo se ven: las reglas no cambian.
const TOM = 4.6, TOM_TURN = -Math.PI / 2, SEAT = [0, 0.75, 2.05], LAMPS = [0, 2.72, 0.55], SMOKE = [0, 3.15, -1.35];
const SHIP = [-12, -0.5, -105], SHIP_TURN = Math.PI / 2, KING_TURN = Math.PI / 2, WIG = [0, 1.2, 0], NOSE = [0, 1.0, 0.6];
/** Los colores de la Marina: lo rojo del tren se vuelve blanco (el azul marino se queda). */
const navy = (t) => repaint(t, (r, g, b) => r > 100 && r > g * 1.5 && r > b * 1.5, (r) => { const v = Math.min(250, 150 + r * 0.42); return [v, v + 2, Math.min(255, v + 10)]; });
// Cada zona: cielo arriba, horizonte (= niebla), mar claro y hondo, luz sobre las piezas, niebla.
const LOOK = [
  { top: 0x2f8fe0, fog: 0xbfe6f5, sea: 0x35c6d8, deep: 0x1283b8, tint: 0xffffff, near: 70, far: 150, name: "Puerto Naipe" },
  { top: 0x3fb3b8, fog: 0xcdeccb, sea: 0x3fc9a8, deep: 0x14807a, tint: 0xf4ffe2, near: 55, far: 145, name: "Selva del Gato" },
  { top: 0x1a1546, fog: 0x241c58, sea: 0x3550c8, deep: 0x141a5c, tint: 0xb9b4f2, near: 40, far: 135, name: "Cueva del Gran Pez" },
  { top: 0x0d0f33, fog: 0x3a2f6b, sea: 0x3a4fa8, deep: 0x10143f, tint: 0xc4b8ff, dim: 0x8f86d6, near: 18, far: 80, name: "" }, // la tormenta: la ruta de la carta
].map((l) => ({ ...l, ...Object.fromEntries(["top", "fog", "sea", "deep", "tint", "dim"].map((k) => [k, new THREE.Color(l[k] ?? 0xffffff)])) }));

const renderer = new THREE.WebGLRenderer({ canvas: $("c"), antialias: true, powerPreference: "high-performance" }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.3, 420);
scene.fog = new THREE.Fog(LOOK[0].fog.clone(), 70, 170); let dpr = clamp(devicePixelRatio || 1, 1, 2), baseFov = 60, sized = false, cut = null, fixed = false;
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; baseFov = clamp((2 * Math.atan(0.40 / camera.aspect) * 180) / Math.PI, 50, 80); camera.updateProjectionMatrix(); }
addEventListener("resize", () => (sized = true)); resize();

// ---------- El mundo se curva a lo lejos ----------
const bend = { value: new THREE.Vector2(0, 0.0011) }, BEND = "float bz=max(0.,-mvPosition.z-13.);mvPosition.x+=uBend.x*bz*bz;mvPosition.y-=uBend.y*bz*bz;";
const curve = (m, extra) => { m.onBeforeCompile = (s) => { s.uniforms.uBend = bend; s.vertexShader = "uniform vec2 uBend;\n" + s.vertexShader.replace("#include <project_vertex>", `vec4 mvPosition=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nmvPosition=instanceMatrix*mvPosition;\n#endif\nmvPosition=modelViewMatrix*mvPosition;${BEND}gl_Position=projectionMatrix*mvPosition;`); extra?.(s); }; m.customProgramCacheKey = () => "curva" + (extra ? extra.name || extra : ""); return m; };
/** Las piezas nuevas (toon + contorno) también se curvan con el mundo; si no, a lo lejos flotan sobre la vía. */
const bendAll = (o3) => o3.traverse((o) => { const m = o.material; if (!m || m.userData.bent) return; const prev = m.onBeforeCompile, key = m.customProgramCacheKey?.() ?? ""; curve(m); const mine = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { prev?.call(m, s, r); mine(s, r); }; m.customProgramCacheKey = () => "curva" + key; m.userData.bent = true; });
const world = new THREE.Group(); scene.add(world); // todo lo que se queda quieto en la vía: su z es −distancia

// ---------- Cielo y mar ----------
const skyU = { top: { value: LOOK[0].top.clone() }, low: { value: scene.fog.color }, glow: { value: 1 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU, vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "uniform vec3 top,low;uniform float glow;varying vec3 d;void main(){float h=clamp((d.y+.16)*2.1,0.,1.);vec3 c=mix(low,top,pow(h,.8));float s=max(0.,dot(normalize(d),normalize(vec3(-.42,.2,-1.))));c+=glow*(vec3(1.,.82,.5)*pow(s,28.)*.45+vec3(1.,.97,.85)*smoothstep(.9988,.9992,s));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}" })); sky.renderOrder = -10; scene.add(sky);
const seaU = { uBend: bend, t: { value: 0 }, off: { value: 0 }, a: { value: LOOK[0].sea.clone() }, b: { value: LOOK[0].deep.clone() }, fogC: { value: scene.fog.color }, near: { value: 70 }, far: { value: 170 } };
const sea = new THREE.Mesh(new THREE.PlaneGeometry(320, 230, 40, 60).rotateX(-Math.PI / 2).translate(0, SEA, -85), new THREE.ShaderMaterial({ uniforms: seaU, vertexShader: `uniform vec2 uBend;uniform float off,t;varying vec2 p;varying float q;void main(){p=vec2(position.x,position.z-off);vec3 w=position;w.y+=sin(p.x*.35+t)*.12+sin(p.y*.28+t*1.3)*.12;vec4 mvPosition=modelViewMatrix*vec4(w,1.);q=-mvPosition.z;${BEND}gl_Position=projectionMatrix*mvPosition;}`, fragmentShader: "uniform vec3 a,b,fogC;uniform float t,near,far;varying vec2 p;varying float q;float net(vec2 u){float c=1.;vec2 i=u;for(int n=0;n<3;n++){float k=t*(.5-.12*float(n));i=u+vec2(cos(k-i.x)+sin(k+i.y),sin(k-i.y)+cos(k+i.x));c+=1./length(vec2(u.x/(sin(i.x+k)/.006),u.y/(cos(i.y+k)/.006)));}return pow(abs(1.17-pow(c/3.,1.4)),7.);}void main(){vec2 u=mod(p*.42,6.28318)-250.;float f=clamp(net(u),0.,1.),w=.5+.5*sin(p.x*.11+sin(p.y*.07+t*.2)*2.);vec3 c=mix(b,a,.35+.5*w);c=mix(c,vec3(1.),smoothstep(.25,.9,f)*.62*(1.-smoothstep(25.,90.,q)));c=mix(c,fogC,smoothstep(near,far,q));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}" })); sea.frustumCulled = false; scene.add(sea);

// ---------- Brillos, humo y pedazos ----------
const PN = 320, bits = Array.from({ length: PN }, () => ({ life: 0 })), pPos = new Float32Array(PN * 3).fill(-99), pCol = new Float32Array(PN * 3), pInfo = new Float32Array(PN * 3), pGeo = new THREE.BufferGeometry(), pU = { uScale: { value: 1 } }; let pNext = 0;
for (const [n, a] of [["position", pPos], ["aCol", pCol], ["aInfo", pInfo]]) pGeo.setAttribute(n, new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
const cloud = new THREE.Points(pGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: pU, vertexShader: "attribute vec3 aCol,aInfo;uniform float uScale;varying vec3 c,k;void main(){c=aCol;k=aInfo;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(300.,aInfo.x*uScale/max(.5,-p.z));}", fragmentShader: "varying vec3 c,k;void main(){vec2 p=(gl_PointCoord-.5)*2.;float r=length(p),a;vec3 q=c;if(k.z>1.5){if(max(abs(p.x),abs(p.y))>.62)discard;a=1.;q*=.75+.4*step(p.x+p.y,0.);}else if(k.z>.5){a=max(0.,1.-r)*max(0.,1.-r)*.7+max(0.,1.-abs(p.x*p.y)*26.-r*.75);}else{a=smoothstep(1.,.72,r)*.8;q*=.86+.2*smoothstep(.6,-.8,p.y+p.x*.3);}gl_FragColor=vec4(q,clamp(a,0.,1.)*k.y);\n#include <colorspace_fragment>\n}" })); cloud.frustumCulled = false; cloud.renderOrder = 5; scene.add(cloud);
/** kind: 0 humo · 1 estrella · 2 astilla */
function burst(at, n, color, { kind = 1, up = 3, spread = 2, size = 0.3, life = 0.8, grav = 5, back = 0 } = {}) { const c = new THREE.Color(color); if (calm) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) { pNext = (pNext + 1) % PN; const q = life * (0.6 + Math.random() * 0.7); Object.assign(bits[pNext], { x: at.x + (Math.random() - 0.5) * 0.4, y: at.y, z: at.z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 2 * spread, vy: up * (0.3 + Math.random()), vz: (Math.random() - 0.5) * spread + back, life: q, all: q, size: size * (0.6 + Math.random() * 0.8), kind, grav }); c.toArray(pCol, pNext * 3); } pGeo.attributes.aCol.needsUpdate = true; }
function moveBits(dt) { pU.uScale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360)); bits.forEach((p, i) => { if (p.life > 0) { p.life -= dt; p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; } const q = p.life > 0 ? p.life / p.all : 0; pPos.set(q ? [p.x, p.y, p.z] : [0, -99, 0], i * 3); pInfo.set([(p.size || 0) * (p.kind ? 1 : 2.1 - 1.3 * q), q > 0.6 ? 1 : q / 0.6, p.kind || 0], i * 3); }); pGeo.attributes.position.needsUpdate = pGeo.attributes.aInfo.needsUpdate = true; }

// ---------- Lluvia de la tormenta ----------
let rain; function storm() { const p = [], n = 260; for (let i = 0; i < n; i++) { const x = (Math.random() - 0.5) * 26, y = Math.random() * 16, z = -Math.random() * 34; p.push(x, y, z, x, y + 0.75, z + 0.1); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("end", new THREE.Float32BufferAttribute(Array.from({ length: n * 2 }, (_, i) => i % 2), 1)); rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: seaU.t }, vertexShader: "attribute float end;uniform float t;varying float a;void main(){vec3 p=position;float y=position.y-end*.75;p.y=mod(y-t*26.,16.)-3.+end*.75;a=1.-end;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}", fragmentShader: "varying float a;void main(){gl_FragColor=vec4(.8,.85,1.,a*.42);}" })); rain.frustumCulled = false; rain.visible = false; scene.add(rain); }

// ---------- Estado ----------
let run = null, mode = "load", acc = 0, time = 0, seed = 1, replay = null, cursor = 0, lastRun = null, chan, loco, tail, fins = [], lamps = [], coralia, buggy, bigtop, throwT = 0, look = { zone: 0 }, shake = 0, turn = 0, turnLeft = 0, mood = "open", act = "sail", actLeft = 0, roll = 0, streak = 0, slow = 0, slowN = 0, muted = OBS ? !HASH.has("s") : store.get("ohara-mar-mute") === "1", intro = 1, built = -1, ended = 0, puff = 0, blink = 3, game = null, live = false, hold = 0, flash = 0, bolt = 3, held = null;
let best = Math.max(0, parseInt(store.get("ohara-tren-berries") ?? 0, 10) || 0); const pools = {}, inst = {}, eye = V(0, 5, 11), aim = V(0, 1.5, -8), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V(), S = V(1, 1, 1), tintU = { value: new THREE.Color(1, 1, 1) }, dimU = { value: new THREE.Color(1, 1, 1) };
const num = (n) => n.toLocaleString(EN ? "en-US" : "es-MX"); let sayTimer;
const say = (text, ms = 2600) => { const e = $("say"); clearTimeout(sayTimer); e.hidden = !text; if (!text) return; e.textContent = text; e.classList.remove("pop"); void e.offsetWidth; e.classList.add("pop"); if (ms) sayTimer = setTimeout(() => (e.hidden = true), ms); };
let bigTimer; const big = (text) => { const e = $("big"); clearTimeout(bigTimer); e.textContent = text; e.hidden = false; e.classList.remove("show"); void e.offsetWidth; e.classList.add("show"); bigTimer = setTimeout(() => (e.hidden = true), 2200); };
const does = (a, m, s = 1.4, face = false) => { act = a; mood = m; actLeft = s; turnLeft = face ? s : turnLeft; };
const LAMP = '<svg viewBox="0 0 26 34"><path d="M13 1v4" stroke="#fff" stroke-width="2"/><path d="M5 11 13 4l8 7z" fill="#a5672b" stroke="#fff" stroke-width="1.500"/><rect x="6" y="11" width="14" height="16" rx="4" fill="#ffc94a"/><path d="M13 14c4 4 3 9 0 10-3-1-4-5 0-10z" fill="#ff7a1a"/><rect x="4" y="27" width="18" height="5" rx="2" fill="#a5672b" stroke="#fff" stroke-width="1.500"/></svg>';
function hud() { $("num").textContent = num(run.berries); const v2 = run.v >= 2; $("sub").hidden = !v2; if (v2) $("sub").textContent = `${run.coins % R.MONEDAS}/${R.MONEDAS} · ${T("Nivel", "Level")} ${run.nivel}`; const rt = run.route; $("ruta").hidden = !rt; if (rt) $("ruta").style.setProperty("--p", clamp((run.k + 1 - rt.from) / (rt.last - rt.from + 1))); const l = $("lives"); if (l.dataset.n !== String(run.lives)) { l.dataset.n = run.lives; l.innerHTML = Array.from({ length: 3 }, (_, i) => (i < run.lives ? LAMP : LAMP.replace("<svg", '<svg class="off"'))).join(""); l.setAttribute("aria-label", T(`${run.lives} de 3 faroles`, `${run.lives} of 3 lanterns`)); } $("left").classList.toggle("on", run.pick < 0); $("right").classList.toggle("on", run.pick > 0); }

// ---------- Cargar ----------
const gltf = new GLTFLoader(), texl = new THREE.TextureLoader(); let done = 0; const parts = 18, tick = (x) => { $("bar").firstChild.style.width = `${6 + (94 * ++done) / parts}%`; return x; };
async function zone(name) {
  const [g, t] = await Promise.all([gltf.loadAsync(`tren-${name}.glb`).then(tick), texl.loadAsync(`tren-${name}.webp`).then(tick)]); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const low = { puerto: ".045,.05,.032", selva: ".045,.055,.032", cueva: ".008,.009,.02" }[name]; // lo que quedó sin luz al hornear no sale negro
  const mat = curve(new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }), low && Object.assign((s) => { s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>\ndiffuseColor.rgb=max(diffuseColor.rgb,vec3(${low})*diffuse);`); }, { toString: () => name })), out = {}; mat.color = dimU.value; g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position, a = new Float32Array(p.count * 3), v = V(); for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(a, i * 3); o.geometry.setAttribute("position", new THREE.BufferAttribute(a, 3)); o.geometry.computeBoundingSphere(); out[o.name] = { geo: o.geometry, mat }; }); return out;
}
function many_(key, part, n, mat = part.mat) { const m = new THREE.InstancedMesh(part.geo, mat, n); m.frustumCulled = false; m.count = 0; world.add(m); inst[key] = m; return m; }
const setAt = (m, x, y, d, { ry = 0, rz = 0, rx = 0, s = 1, mirror = false } = {}) => { M.compose(P.set(x, y, -d), Q.setFromEuler(E.set(rx, ry, rz)), S.set(mirror ? -s : s, s, s)); m.setMatrixAt(m.count++, M); };
async function start() {
  const grad = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]), 3, 1); grad.needsUpdate = true;
  const toon = { gradientMap: grad, color: tintU.value };
  const [z0, z1, z2, pz, gold, model, , clown, tom, marine, king, ship, wig] = await Promise.all([...R.NOMBRES.map(zone), zone("piezas"), zone("premio"), loadChan("../cofres/chan2.glb", grad).then(tick), opening().then(tick),
    loadChan("../cofres/chan2.glb", grad).then(tick), loadPiece("op-tren.glb", { ...toon, size: TOM, turn: TOM_TURN, line: 0.035 }).then(tick), loadPiece("op-tren.glb", { ...toon, size: TOM * 1.1, turn: TOM_TURN + Math.PI, line: 0.035, recolor: navy }).then(tick),
    loadPiece("op-rey.glb", { ...toon, size: 4.1, line: 0.04 }).then(tick), loadPiece("op-barco.glb", { gradientMap: grad, size: 22, turn: SHIP_TURN, line: 0.09 }).then(tick), loadPiece("../piezas/pelo_buggy.glb", { gradientMap: grad, size: 2.05, line: 0.03 })]); chan = model; for (const o of [marine, king, ship]) bendAll(o);
  [z0, z1, z2].forEach((z, i) => { many_("via" + i, z.via, 14); for (const k of ["a", "b", "c"]) many_(k + i, z[k], 8); many_("puerta" + i, z.puerta, 2); if (z.techo) many_("techo" + i, z.techo, 13); });
  const mat = pz.ballena.mat; mat.color = tintU.value; const near = (k) => new THREE.Mesh(pz[k].geo, mat);
  many_("cambio", pz.cambio, 6); many_("tope", pz.tope, 8); many_("roca", pz.roca, 8); many_("tesoro", pz.tesoro, 4); many_("farol", pz.farol, 4);
  // Nubes: lejos, sin niebla
  const cm = curve(new THREE.MeshBasicMaterial({ map: mat.map, side: THREE.DoubleSide, fog: false, transparent: true })); inst.nubes = Array.from({ length: 9 }, (_, i) => { const m = new THREE.Mesh(pz.nube.geo, cm); m.userData = { x: (i - 4) * 38 + ((i * 53) % 17), y: 34 + ((i * 29) % 26), v: 0.5 + ((i * 7) % 5) * 0.12 }; m.scale.setScalar(3.4 + ((i * 11) % 4)); m.position.set(m.userData.x, m.userData.y, -190); m.frustumCulled = false; scene.add(m); return m; });
  // Berries, el arco dorado y la carta de verdad (la imagen de la carta que está en juego)
  gold.moneda.mat.color = new THREE.Color(1.06, 1.06, 1.06); many_("berry", gold.moneda, 60); many_("arco", gold.arco, 2);
  held = new THREE.Group(); { const shape = new THREE.Shape(), w = 0.76, h = 1.03, q = 0.1; shape.moveTo(-w + q, -h); shape.lineTo(w - q, -h); shape.quadraticCurveTo(w, -h, w, -h + q); shape.lineTo(w, h - q); shape.quadraticCurveTo(w, h, w - q, h); shape.lineTo(-w + q, h); shape.quadraticCurveTo(-w, h, -w, h - q); shape.lineTo(-w, -h + q); shape.quadraticCurveTo(-w, -h, -w + q, -h);
    const plain = (o) => curve(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false, ...o })), frame_ = new THREE.Mesh(new THREE.ShapeGeometry(shape), plain({ color: 0xffc62e })), face = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.9), plain({ color: 0xffffff })); face.position.z = 0.02; const back = face.clone(); back.position.z = -0.02; back.rotation.y = Math.PI; held.userData.face = face;
    const rays = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: seaU.t }, vertexShader: "varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "uniform float t;varying vec2 u;void main(){float r=length(u),a=atan(u.y,u.x),s=smoothstep(.1,.9,sin(a*9.+t*.9)*.5+.5)*.6+.4*smoothstep(.2,.8,sin(a*5.-t*.6)*.5+.5);gl_FragColor=vec4(vec3(1.,.72,.25)*(s*pow(max(0.,1.-r),1.6)+exp(-r*4.5)*.55),1.);}" })); rays.position.z = -0.1; held.userData.rays = rays; held.add(rays, frame_, face, back); held.traverse((o) => (o.frustumCulled = false)); held.visible = false; scene.add(held); if (game.prize) card(game.prize.image); }
  // Sombras y marcas en la vía
  const round = (stops) => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 4, 64, 64, 63); for (const [s, k] of stops) r.addColorStop(s, k); g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const floor = (map, w, h, o = {}) => curve(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, ...o })), shadeMat = floor(round([[0, "#0a1230b0"], [0.55, "#0a123080"], [1, "#0a123000"]])), plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  pools.shadow = () => new THREE.Mesh(plane, shadeMat); many_("sombra", { geo: plane }, 60, shadeMat).renderOrder = 1;
  many_("marca", { geo: plane }, 8, floor(round([[0, "#ff2a1a00"], [0.35, "#ff2a1a55"], [0.7, "#ff3a20ff"], [0.82, "#ffe07aff"], [0.86, "#ff2a1aff"], [1, "#ff2a1a00"]]), 1, 1, { fog: false })).renderOrder = 2;
  { const c = document.createElement("canvas"); c.width = 64; c.height = 512; const g = c.getContext("2d"), f = g.createLinearGradient(0, 0, 0, 512); f.addColorStop(0, "#ffc62e00"); f.addColorStop(0.15, "#ffc62ea0"); f.addColorStop(0.85, "#ffc62ea0"); f.addColorStop(1, "#ffc62e00"); g.fillStyle = f; g.fillRect(0, 0, 64, 512); g.strokeStyle = "#fff3c8"; g.lineWidth = 9; for (let y = 60; y < 480; y += 52) { g.beginPath(); g.moveTo(10, y + 22); g.lineTo(32, y); g.lineTo(54, y + 22); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; many_("dorada", { geo: new THREE.PlaneGeometry(2.3, 26).rotateX(-Math.PI / 2) }, 2, floor(t, 1, 1, { fog: false })).renderOrder = 2; }
  // Trenes de la Marina que vienen de frente (el mismo Puffing Tom con los colores de la Marina) y bombas
  pools.cangrejo = Array.from({ length: 5 }, () => { const g = new THREE.Group(), b = copyPiece(marine), l = new THREE.Object3D(), r = new THREE.Object3D(); b.position.z = -1.7; g.add(b, l, r); g.visible = false; g.traverse((o) => (o.frustumCulled = false)); world.add(g); g.userData = { l, r }; const s = pools.shadow(); s.scale.set(3.4, 1, 8.5); s.position.set(0, 0.02, -1.9); g.add(s); return g; });
  pools.rey = Array.from({ length: 8 }, () => { const m = copyPiece(king); m.visible = false; world.add(m); return m; }); // reyes marinos: salen del agua en una vía
  pools.bomba = Array.from({ length: 8 }, () => { const m = near("bomba"); m.visible = false; m.frustumCulled = false; world.add(m); return m; });
  // El Puffing Tom (el tren marino de Water 7), con Ohara chan atrás y los 3 faroles (las vidas) en el techo
  loco = new THREE.Group(); const rig = new THREE.Group(); loco.add(rig); loco.userData.rig = rig; rig.add(tom); tail = new THREE.Object3D(); fins = [];
  lamps = [-0.62, 0, 0.62].map((x) => { const l = new THREE.Mesh(pz.farol.geo, curve(new THREE.MeshBasicMaterial({ map: mat.map, side: THREE.DoubleSide }))); l.position.set(x, LAMPS[1], LAMPS[2]); l.scale.setScalar(0.62); rig.add(l); return l; });
  chan.root.position.set(...SEAT); chan.root.scale.setScalar(0.85); /* en la plataforma de atrás, más chica: no tapa la vía */ rig.add(chan.root); const sh = pools.shadow(); sh.scale.set(3.3, 1, 7); sh.position.y = 0.02; loco.add(sh); scene.add(loco); chan.play("sail", 0.01); chan.warm(renderer);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b0c8, 2.2)); const sun = new THREE.DirectionalLight(0xfff0d8, 1.9); sun.position.set(-4, 8, 7); scene.add(sun);
  // El malo: Ohara chan disfrazada de Buggy. Vuela (fruta Bara Bara) y lanza las bombas; su barco, el Big Top, la sigue a lo lejos.
  // (La variable se sigue llamando coralia: así se llamaba la bruja de antes y la usa todo lo de las bombas y la carta.)
  buggy = clown; coralia = new THREE.Group(); coralia.add(buggy.root); buggy.root.position.y = -0.6; wear(buggy, wig, { at: WIG });
  const nose = new THREE.Group(), ball = new THREE.SphereGeometry(0.15, 20, 14), rim = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: 0x0a0909, side: THREE.BackSide })); rim.scale.setScalar(1.2); // la nariz roja, con su contorno
  nose.add(new THREE.Mesh(ball, new THREE.MeshToonMaterial({ gradientMap: grad, color: 0xe8202a })), rim); nose.userData.size = V(0.3, 0.3, 0.3); wear(buggy, nose, { at: NOSE });
  coralia.visible = false; coralia.traverse((o) => (o.frustumCulled = false)); coralia.scale.setScalar(1.35); coralia.position.set(0, 24, -25); scene.add(coralia); buggy.play("fly", 0.01); buggy.mood("happy"); buggy.warm(renderer);
  bigtop = ship; bigtop.visible = false; scene.add(bigtop);
  // El camino que vas a tomar, pintado en oro
  const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(41 * 2 * 3), 3)); rg.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(41 * 2 * 2).map((_, i) => (i % 2 ? Math.floor(i / 4) / 40 : (i / 2) % 2)), 2)); rg.setIndex(Array.from({ length: 40 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
  pools.route = new THREE.Mesh(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, uniforms: { uBend: bend, t: { value: 0 }, on: { value: 0 } }, vertexShader: `uniform vec2 uBend;varying vec2 u;void main(){u=uv;vec4 mvPosition=modelViewMatrix*vec4(position,1.);${BEND}gl_Position=projectionMatrix*mvPosition;}`, fragmentShader: "uniform float t,on;varying vec2 u;void main(){float x=abs(u.x-.5)*2.,f=fract(u.y*13.+x*.45-t),k=smoothstep(.45,.5,f)*smoothstep(1.,.93,x),e=smoothstep(0.,.1,u.y)*smoothstep(1.,.8,u.y);gl_FragColor=vec4(mix(vec3(1.),vec3(1.,.78,.12),on),(k*mix(.34,.95,on)+mix(.05,.2,on))*e);\n#include <colorspace_fragment>\n}" })); pools.route.frustumCulled = false; pools.route.renderOrder = 3; scene.add(pools.route);
  run = R.createRun(7); for (let i = 0; i < 5; i++) R.step(run); hud(); mode = "menu"; setZone(0, true); storm(); renderer.compile(scene, camera); if (OBS && !muted) { audio.unlock(); audio.setMusic(0); } begin(); requestAnimationFrame(frame); tell("ready"); $("load").classList.add("bye"); setTimeout(() => $("load").remove(), 700);
}

// ---------- Poner lo que se ve ----------
function build() { // solo cuando avanzas media vía: qué paisaje toca
  const from = run.dist - 34, to = run.dist + FAR, reset = (k) => { inst[k].count = 0; }; for (const k in inst) if (/^(via|a|b|c|puerta|techo)\d$/.test(k)) reset(k); reset("cambio");
  const zd = ZONA * TRAMO, at = (d) => Math.floor(Math.max(0, d) / zd) % 3;
  for (let i = Math.floor(from / 16); i * 16 < to; i++) { const z = at(i * 16 + 1); setAt(inst["via" + z], 0, 0, i * 16); if (z === 2 && inst.techo2.count < 13) setAt(inst.techo2, 0, 0, i * 16); }
  for (let i = Math.floor(from / 48); i * 48 < to; i++) { const d = i * 48, z = at(d + 1), k = ((i % 3) + 3) % 3; setAt(inst["abc"[k] + z], 0, 0, d); setAt(inst["bca"[k] + z], 0, 0, d, { mirror: true }); }
  for (let i = Math.max(1, Math.floor(from / zd)); i * zd < to; i++) if (i * zd > from) setAt(inst["puerta" + (i % 3)], 0, 0, i * zd);
  for (let k = Math.max(1, Math.floor(from / TRAMO)); k * TRAMO < to && inst.cambio.count < 6; k++) setAt(inst.cambio, 0, 0.015, k * TRAMO);
  for (const k in inst) if (inst[k].isInstancedMesh) inst[k].instanceMatrix.needsUpdate = true;
}
const seen = new Map(); // cosas que ya hicieron su entrada (bombas lanzadas, choques)
function things(d, dt) {
  for (const k of ["berry", "arco", "dorada", "tesoro", "farol", "tope", "roca", "sombra", "marca"]) inst[k].count = 0; for (const k of ["cangrejo", "bomba", "rey"]) pools[k].forEach((g) => (g.visible = false)); let ci = 0, bi = 0, ri = 0;
  for (let k = Math.max(0, run.k - 1); mode === "play" && k < run.tramos.length; k++) {
    const t = run.tramos[k]; if (t.gate >= 0) { const at = k * TRAMO + CHOQUE, x = (t.gate - 1) * LANE; if (at - d > -10) { setAt(inst.arco, x, 0, at); setAt(inst.dorada, x, 0.035, k * TRAMO + 23); if (Math.random() < 0.2 && at - d < 90) burst(V(x + (Math.random() - 0.5) * 2, 0.3, d - at), 1, "#ffd34d", { up: 3, spread: 0.6, size: 0.34, grav: -1, life: 1 }); } }
    for (const it of t.items) {
      const x = (it.lane - 1) * LANE, far = it.at - d; if (it.got || far < -8 || far > 118) continue; const bob = Math.sin(time * 3 + it.at) * 0.1, spin = calm ? 0 : Math.sin(time * 2.2 + it.at * 0.6) * 0.45;
      if (it.type === "premio") continue; // la lleva Buggy (ver «La carta»)
      if (it.type === "berry") { if (inst.berry.count >= 60) continue; setAt(inst.berry, x, 1.15 + bob, it.at, { ry: calm ? 0.3 : Math.sin(time * 2.8 + it.at * 0.35) * 0.95, s: 1.15 }); }
      else setAt(inst[it.type], x, it.type === "farol" ? 1.5 + bob : 0.35 + Math.abs(bob), it.at, { ry: it.type === "farol" ? time * 2 : spin * 0.5, s: it.type === "farol" ? 2.6 : 1.45 });
      if (inst.sombra.count < 60) { M.compose(P.set(x, 0.02, -it.at), Q.identity(), S.set(1.5, 1, 1)); inst.sombra.setMatrixAt(inst.sombra.count++, M); }
    }
    t.block.forEach((b, l) => {
      if (!b) return; const at = k * TRAMO + CHOQUE, x = (l - 1) * LANE, far = at - d; if (far < -14 || far > 150) return;
      if (b.type === "cangrejo" && pools.cangrejo[ci]) { const g = pools.cangrejo[ci++], u = g.userData; const z = at + far * 0.85 + (b.hit ? 3 : 0); g.visible = true; g.scale.setScalar(0.85); g.position.set(x, 0.05 * Math.abs(Math.sin(time * 14 + l)), -z - 1.7); g.rotation.z = Math.sin(time * 9 + l) * 0.025 + (b.hit ? 0.25 : 0); const w = Math.sin(time * 8 + k); u.l.rotation.set(0.15 * w, 0, 0.3 * w); u.r.rotation.set(-0.15 * w, 0, 0.3 * w); if (far < 62 && !seen.get(b)) { seen.set(b, 1); } }
      else if (b.type === "bomba" && pools.bomba[bi]) {
        if (far < 50 && !seen.has(b)) { seen.set(b, { t: 0, x: coralia.position.x, y: coralia.position.y + 1.6 }); audio.sfx("caida"); throwT = 0.55; } const s = seen.get(b); if (!s) return; if (s.t < 1) { s.t = Math.min(1, s.t + dt * 1.5); if (s.t === 1) { shake = Math.max(shake, 0.12); burst(V(x, 0.3, -far), 6, "#cfc3b0", { kind: 0, up: 1, size: 0.9, grav: 0 }); } }
        if (b.hit) return; const g = pools.bomba[bi++]; g.visible = true; const q = s.t; g.position.set(lerp(s.x, x, q), lerp(s.y, 0, q) + Math.sin(q * Math.PI) * 2.4, -lerp(d + 25, at, q)); g.rotation.set(q < 1 ? time * 7 : 0, 0, q < 1 ? 0 : Math.sin(time * 18) * 0.05); g.scale.setScalar(1.35 + (q < 1 ? 0 : Math.sin(time * 14) * 0.05)); const r = 2.5 + Math.sin(time * 9) * 0.25; M.compose(P.set(x, 0.03, -at), Q.identity(), S.set(r, 1, r)); inst.marca.setMatrixAt(inst.marca.count++, M);
      } else if (!b.hit && b.type === "roca" && pools.rey[ri]) { const m = pools.rey[ri++], up = soft((72 - far) / 26); m.visible = true; m.position.set(x, lerp(-3.6, 0, up) + Math.sin(time * 2.4 + l) * 0.12, -at); m.rotation.set(0, l < 1 ? KING_TURN : l > 1 ? -KING_TURN : KING_TURN * (k % 2 ? 1 : -1), Math.sin(time * 1.8 + k) * 0.06); if (inst.sombra.count < 60) { M.compose(P.set(x, 0.02, -at), Q.identity(), S.set(3, 1, 2.6)); inst.sombra.setMatrixAt(inst.sombra.count++, M); } }
      else if (!b.hit && b.type === "tope") { setAt(inst[b.type], x, 0, at, { s: 1.18 }); if (inst.sombra.count < 60) { M.compose(P.set(x, 0.02, -at), Q.identity(), S.set(3.2, 1, 2.8)); inst.sombra.setMatrixAt(inst.sombra.count++, M); } }
    });
  }
  for (const k of ["berry", "arco", "dorada", "tesoro", "farol", "tope", "roca", "sombra", "marca"]) inst[k].instanceMatrix.needsUpdate = true;
}
const mood_ = () => (run?.route && mode === "play" ? 3 : look.zone);
function setZone(z, now = false) { look.zone = z; look.now = now; audio.setZone(z); }
const WHITE = new THREE.Color(1, 1, 1);
function paint(dt) { const storm = mood_() === 3, l = LOOK[mood_()], k = look.now ? 1 : ease(storm ? 3.2 : 1.6, dt), dark = mood_() > 1; if (storm) { l.far = R.RUTA[run.level].see + 10; l.near = l.far * 0.35; if ((bolt -= dt) < 0) { bolt = 1.4 + Math.random() * 2.6; flash = calm ? 0.25 : 1; audio.sfx("trueno"); } } flash = Math.max(0, flash - dt * 3.2); look.now = false; scene.fog.color.lerp(l.fog, k); scene.fog.near = lerp(scene.fog.near, l.near, k); scene.fog.far = lerp(scene.fog.far, l.far, k); skyU.top.value.lerp(l.top, k); skyU.glow.value = lerp(skyU.glow.value, dark ? 0 : 1, k); seaU.a.value.lerp(l.sea, k); seaU.b.value.lerp(l.deep, k); seaU.near.value = scene.fog.near; seaU.far.value = scene.fog.far; tintU.value.lerp(l.tint, k); dimU.value.lerp(l.dim, k); if (flash > 0) { const q = flash * flash * 0.5; scene.fog.color.lerp(WHITE, q * 0.5); skyU.top.value.lerp(WHITE, q * 0.4); dimU.value.lerp(WHITE, q); } const cave = inst.nubes[0].material; cave.opacity = lerp(cave.opacity, dark ? 0 : 1, k); inst.nubes.forEach((n) => { n.visible = cave.opacity > 0.03; n.position.x = ((n.userData.x + time * n.userData.v + 190 + 380) % 380) - 190; }); }

// ---------- La carta que está en juego ----------
/** La imagen de la carta (del catálogo). Sin ella, un letrero con su nombre: el premio nunca se ve vacío. */
function card(url) {
  const put = (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; for (const m of [held.userData.face, held.children[3]]) { m.material.map = t; m.material.needsUpdate = true; } renderer.initTexture(t); };
  const c = document.createElement("canvas"); c.width = 256; c.height = 358; const g = c.getContext("2d"); g.fillStyle = "#102642"; g.fillRect(0, 0, 256, 358); g.fillStyle = "#f7b733"; g.textAlign = "center"; g.font = "700 30px sans-serif"; g.fillText(game.prize?.code ?? "", 128, 170, 236); g.font = "700 22px sans-serif"; g.fillStyle = "#fff"; g.fillText(game.prize?.name ?? "", 128, 210, 236); put(new THREE.CanvasTexture(c));
  if (url) new THREE.TextureLoader().setCrossOrigin("anonymous").load(url, put, undefined, () => {});
}
const owner = () => (game.name ? `@${game.name}` : "");
/** Se ganó la carta: la partida se detiene un momento para enseñarla. */
function celebrate() {
  hold = 6.8; say(""); const p = game.prize ?? {}; $("pi").src = p.image || ""; $("pi").hidden = !p.image; $("pn").textContent = p.name ?? ""; $("pc").textContent = p.code ?? ""; $("pt").textContent = WATCH ? `¡${owner()} se ganó esta carta!` : T("¡Te ganaste esta carta!", "You won this card!"); $("pd").textContent = DEMO ? "En una partida de verdad, esta carta quedaría a nombre de quien juega." : WATCH ? "" : T("Es de verdad: queda a tu nombre y te la mandamos.", "It’s a real card: it’s yours and we’ll ship it to you.");
  $("premio").hidden = false; audio.sfx("ganada"); does("dance", "stars", 5, true); for (let i = 0; i < 5; i++) setTimeout(() => burst(V((Math.random() - 0.5) * 5, 3 + Math.random() * 3, -4), 22, ["#ffd36b", "#ff6b6b", "#7fd0ff", "#ffffff"][i % 4], { up: 3, spread: 5, size: 0.5, grav: 4, life: 1.4 }), i * 380); navigator.vibrate?.([60, 40, 60, 40, 160]);
}

// ---------- Partida ----------
const curtain = () => $("curtain").animate([{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], 520);
/** Los dos botones del menú: [texto, qué hace] o nada. */
function buttons(a, b) { for (const [id, x] of [["go", a], ["again", b]]) { $(id).hidden = !x; $(id).disabled = false; if (x) { $(id).textContent = x[0]; $(id).onclick = () => { audio.unlock(); x[1](); }; } } }
const HOW = () => T(`Elige la vía antes de cada cambio. Cada ${R.MONEDAS} monedas son 1 berry y cada nivel va más rápido.`, `Pick your track before each switch. Every ${R.MONEDAS} coins make 1 berry, and every level gets faster.`);
function screen(over) { if (over) curtain(); intro = 1; mode = over ? "over" : "menu"; hold = 0; $("menu").hidden = false; $("hud").hidden = $("cards").hidden = $("lives").hidden = $("rep").hidden = $("ruta").hidden = $("premio").hidden = true; $("title").hidden = over; $("res").hidden = !over; $("tip").hidden = over; }
function menu() {
  screen(false); $("tip").textContent = HOW(); does("wave", "happy", 99, true);
  if (DEMO) buttons([T("Jugar", "Play"), () => play()]);
  else if (WATCH) { buttons(); $("tip").textContent = game.status === "READY" ? `${owner()} todavía no empieza.` : ""; }
  else if (game.status === "PLAYING") { $("tip").textContent = T("Dejaste tu partida a medias. Al seguir se apaga un farol.", "You left your game halfway. Resuming puts out one lantern."); buttons([T("Seguir jugando", "Keep playing"), () => join("resume")]); }
  else buttons([T("Jugar", "Play"), () => join("start")]);
}
/** Empezar o seguir una partida de verdad: el servidor da la semilla y desde ahí el código ya está usado. */
async function join(op) {
  $("go").disabled = true; $("go").textContent = T("Preparando…", "Getting ready…");
  try { const got = await server(op); Object.assign(game, got.play); if (game.prize) card(game.prize.image); play(null, op === "resume"); }
  catch (e) { menu(); $("tip").textContent = e.status ? e.message : T("Sin internet. Intenta otra vez.", "No internet. Try again."); }
}
let tape = null, known = 0, sent = 0, seat = "", sending = false, saved = true, wet = true;
/** source: { setup, log, ticks } = repetición (o en vivo si `live`). */
function play(source = null, resumed = false) {
  curtain(); intro = 0; turn = 0; tape = source?.log ?? null; known = source?.ticks ?? 0; cursor = 0; sent = 0; saved = true; hold = 0;
  const setup = source?.setup ?? (DEMO ? { seed: crypto.getRandomValues(new Uint32Array(1))[0], level: Number(HASH.get("n")) || 2, chances: 2, v: R.VERSION, dif: Number(HASH.get("d")) || 3 } : game.setup); seed = setup;
  run = R.createRun(setup.seed, setup.level, setup.chances, setup.v, setup.dif); if (!tape && CODE) { seat = game.seat; saved = false; if (resumed) { run = R.replay(setup, game.log, game.ticks); sent = game.log.length; } }
  if (tape && live && known > 240) { run = R.replay(setup, tape, known - 150); cursor = tape.filter((m) => m[0] <= run.tick).length; }
  if (!run.tick) R.step(run); wet = true; seen.clear(); built = -1; acc = 0; streak = 0; ended = 0; coralia.visible = held.visible = false; coralia.position.y = 24; mode = "play"; setZone(R.zoneOf(run.k), true); $("menu").hidden = $("premio").hidden = true; $("hud").hidden = !!tape; $("rep").hidden = !tape; $("rep").textContent = live ? "En vivo" : WATCH ? "Repetición" : T("Repetición · Salir", "Replay · Exit"); $("rep").disabled = !!WATCH; $("rep").classList.toggle("on", live); $("cards").hidden = $("lives").hidden = false; $("lives").dataset.n = ""; run.events.length = 0; hud();
  if (run.over) return finish(); does("cheer", "happy", 1.3, true); audio.sfx("silbato"); if (resumed) { hold = 3; } say(tape ? (WATCH ? `${live ? "Partida de" : "Así jugó"} ${owner()}` : T("Así fue tu partida.", "This was your game.")) : resumed ? T("¡Seguimos! Prepárate…", "Here we go again! Get ready…") : T("Toca izquierda o derecha ANTES del cambio de vía.", "Tap left or right BEFORE the switch."), 4200);
}
/** Le cuenta al servidor lo que va pasando (cada segundo). Sin internet sigue el juego y se manda todo junto al regresar. */
async function drive() {
  if (sending || saved || !CODE || tape) return; sending = true; const r = run, moves = r.log.slice(sent), ticks = r.tick, last = r.over;
  try { const got = await server("drive", { seat, from: sent, moves, ticks }); sent += moves.length; if (last) { saved = true; game.status = "DONE"; } if (got.won) game.won = true; }
  catch (e) { if (e.status === 409 && Number.isInteger(e.have)) sent = e.have; else if (e.status === 410 || e.status === 404) { saved = true; if (mode === "play") { mode = "lost"; $("hud").hidden = true; } say(e.message, 0); } }
  sending = false; if (r.over && !saved) setTimeout(drive, 1200);
}
setInterval(() => { if (mode === "play" || mode === "over") drive(); }, 1000);
function push(dir) { if (mode !== "play" || tape || hold > 0) return; R.steer(run, dir); react(); run.events.length = 0; hud(); }
function react() {
  const at = V(R.xAt(run, run.dist), 1.4, 0);
  for (const e of run.events) {
    if (e.type === "berry") { audio.sfx("carta", streak++); burst(at.clone().setZ(-1.5), 5, "#ffe08a", { up: 2.4, spread: 2.2, size: 0.42, back: 5 }); const c = $("cards"); c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump"); hud(); }
    if (e.type === "tesoro") { audio.sfx("tesoro"); burst(at, 34, "#ffcf3a", { up: 6, spread: 4, size: 0.55, back: 4 }); big(run.v >= 2 ? T("+10 monedas", "+10 coins") : "+10"); does("cheer", "stars", 1.6, true); hud(); }
    if (e.type === "farol") { audio.sfx("farol"); burst(at, 24, "#ffb03a", { up: 5, spread: 3, size: 0.5, back: 4 }); say(T("¡Un farol más!", "One more lantern!")); does("cheer", "happy", 1.4, true); hud(); }
    if (e.type === "palanca") { audio.sfx("palanca"); } if (e.type === "tope-lado") { audio.sfx("no"); const b = $(e.dir < 0 ? "left" : "right"); b.classList.remove("no"); void b.offsetWidth; b.classList.add("no"); }
    if (e.type === "cambio") { audio.sfx("cambio"); roll = -e.dir * 0.12; for (const s of [-0.75, 0.75]) burst(V(at.x + s, 0.15, -1), 6, "#ffd98a", { up: 2.5, spread: 1.6, size: 0.24, life: 0.4, back: 9 }); }
    // v2: cuando sube de nivel en el mismo tramo, el aviso del nivel se queda con la pantalla (dice también la zona).
    if (e.type === "zona" && run.k) { setZone(e.zone); if (!run.route && !(run.v >= 2 && run.k % R.nivelEvery(run.curve) === 0)) { big(LOOK[e.zone].name); audio.sfx("zona"); } }
    if (e.type === "nivel") { if (!run.route) { big(T(`¡Nivel ${e.n}!`, `Level ${e.n}!`)); audio.sfx("zona"); say(`${LOOK[R.zoneOf(run.k)].name} · ${T("más rápido", "faster")}`, 2200); } hud(); }
    if (e.type === "bruja") { audio.sfx("risa"); say(T("¡Buggy! Fíjate dónde caen sus bombas.", "Buggy! Watch where the bombs land.")); does("panic", "ouch", 1.2); }
    if (e.type === "aviso") { audio.sfx("aviso"); say(T("¡Buggy trae una carta DE VERDAD! Toma la vía dorada… si te atreves.", "Buggy has a REAL card! Take the golden track… if you dare."), 4200); does("cheer", "stars", 1.6, true); }
    if (e.type === "ruta") { flash = 1; bolt = 1.2; shake = calm ? 0.1 : 0.5; audio.setZone(3); audio.sfx("trueno"); audio.sfx("risa"); big(T("La ruta de la carta", "The card route")); say(T("¡No choques y la carta es tuya!", "Don’t crash and the card is yours!"), 3000); burst(at, 40, "#ffd34d", { up: 7, spread: 5, size: 0.5, back: 6 }); hud(); }
    if (e.type === "premio") { hud(); celebrate(); drive(); }
    if (e.type === "ruta-fin") { audio.setZone(look.zone); if (!e.won && run.lives > 0) say(run.v >= 2 ? T("Se te fue la carta… ¡Buggy volverá más adelante!", "The card got away… Buggy will be back later!") : T("Se te fue la carta… ¡pero sigues en la vía!", "The card got away… but you’re still on track!"), 2800); hud(); }
    if (e.type === "salida") { does("panic", "ouch", 1.4); hud(); }
    if (e.type === "choque") {
      streak = 0; shake = calm ? 0.2 : 1; audio.sfx("choque"); if (e.block.type === "bomba") audio.sfx("bum"); const c = { cangrejo: "#dfe6f5", tope: "#b5672f", roca: "#3fa37a", bomba: "#ff7a2a" }[e.block.type]; burst(V(at.x, 1.2, -3), 26, c, { kind: 2, up: 8, spread: 6, size: 0.5, life: 1.1, grav: 14, back: 4 }); burst(V(at.x, 1, -3), 12, "#fff1dc", { kind: 0, up: 3, spread: 4, size: 1.5, grav: -1 }); $("hurt").animate([{ opacity: 1 }, { opacity: 0 }], 600); navigator.vibrate?.(120); does("panic", run.lives ? "ouch" : "cry", 1.7, true); if (run.lives) say(run.lives === 1 ? T("¡Último farol!", "Last lantern!") : T("¡Se apagó un farol!", "A lantern went out!"), 1500); hud();
    }
    if (e.type === "fin") { ended = 1.9; audio.sfx("fin"); drive(); }
  }
}
function finish() {
  const again = !!tape, n = run.berries, record = DEMO && !again && n > best; if (DEMO && !again) lastRun = { setup: seed, log: run.log, ticks: run.tick }; if (record) { best = n; store.set("ohara-tren-berries", String(best)); }
  if (CODE && !again) lastRun = { setup: game.setup, log: run.log, ticks: run.tick }; const won = run.won && game.prize; if (!again && run.won) game.won = true; live = false; screen(true); $("pts").textContent = num(n); $("det").textContent = `${n === 1 ? "berry" : "berries"}${DEMO ? ` · ${record ? "¡Nuevo récord!" : `Tu récord: ${num(best)}`}` : WATCH ? ` · ${owner()}` : T(" · Marcador guardado", " · Score saved")}`;
  $("got").hidden = !won; if (won) { $("gi").src = game.prize.image || ""; $("gi").hidden = !game.prize.image; $("gn").textContent = `${WATCH ? "Se ganó" : T("Te ganaste", "You won")} ${game.prize.name} · ${game.prize.code}`; }
  if (won || record) { audio.sfx("record"); does("dance", "stars", 99, true); } else does("wave", "happy", 99, true); say("");
  const see = [T("Ver repetición", "Watch the replay"), () => { live = false; play(lastRun); }]; if (WATCH) lastRun = { setup: game.setup, log: tape, ticks: known };
  tape = null; if (DEMO) buttons(["Jugar otra vez", () => play()], see); else if (WATCH) buttons(OBS ? null : see); else buttons([T("Mis partidas", "My games"), () => (location.href = "/juegos")], see); if (OBS) setTimeout(() => tell("done"), 6000);
}
/** Lo que hace falta para arrancar: la partida del código, la que se va a ver, o una de prueba. */
const source = OBS ? `/api/live-overlay/chests?token=${encodeURIComponent(OBS)}&play=${encodeURIComponent(WATCH)}` : WATCH ? `/api/admin/juegos?play=${encodeURIComponent(WATCH)}` : null;
async function opening() { game = DEMO ? { status: "READY", name: "", prize: { name: "Carta de muestra", code: "OP00-000", image: "carta.webp" } } : (await (source ? ask(source) : server("open"))).play; return game; }
/** En vivo: pregunta cada segundo y la partida va creciendo. */
async function follow() {
  live = true; let started = false; const start = () => { started = true; if (game.prize) card(game.prize.image); play(game); }; menu(); if (game.status === "PLAYING") start();
  for (;;) { await sleep(1000); const now = (await ask(source).catch(() => null))?.play; if (!now) continue; if (!started) { Object.assign(game, now); if (now.status !== "READY") start(); continue; } if (tape !== game.log) return; for (const m of now.log.slice(game.log.length)) game.log.push(m); known = game.ticks = now.ticks; game.status = now.status; if (now.status === "DONE") { live = false; return; } if (HASH.has("q") && !now.here) return tell("done"); }
}
function begin() { if (WATCH) { if (game.status === "DONE") play(game); else follow(); } else if (CODE && game.status === "DONE") { run = R.replay(game.setup, game.log, game.ticks); hud(); finish(); lastRun = { setup: game.setup, log: game.log, ticks: game.ticks }; } else menu(); }

// ---------- Cuadro por cuadro ----------
let last = 0; function frame(now) {
  requestAnimationFrame(frame); if (sized) { sized = false; resize(); } const raw = (now - last) / 1000; last = now; const dt = Math.min(0.05, raw || 0.016); time += dt;
  if (raw < 0.2) { slow += raw; if (++slowN >= 90) { const ms = (slow / slowN) * 1000; if (cut && ms > cut.ms * 0.9) { dpr = cut.dpr; cut = null; fixed = sized = true; } /* no ayudó: el tope es del teléfono (ahorro de batería), regresa la nitidez */ else if (!fixed && ms > 24 && dpr > 1) { cut = { ms, dpr }; dpr = Math.max(1, dpr - 0.35); sized = true; } else cut = null; slow = slowN = 0; } } // teléfono lento: menos puntos, mismo juego
  if (mode === "play" && hold > 0) { const was = Math.ceil(hold); hold -= dt; if (hold <= 3 && Math.ceil(hold) < was + (hold + dt > 3 ? 1 : 0) && Math.ceil(hold) > 0) { $("premio").hidden = true; big(String(Math.ceil(hold))); audio.sfx("palanca"); } if (hold <= 0) $("premio").hidden = true; }
  else if (mode === "play") {
    let rate = 1; if (tape && live) { const ahead = known - run.tick; if (ahead < 1) wet = false; else if (ahead > 75) wet = true; rate = !wet ? 0 : ahead > 420 ? 1.3 : 1; }
    acc += dt * rate;
    while (acc >= R.DT && !run.over && hold <= 0) {
      if (tape && run.tick >= known) { acc = 0; if (!live) finish(); break; }
      acc -= R.DT; if (tape) while (cursor < tape.length && tape[cursor][0] === run.tick) { run.events.length = 0; R.steer(run, tape[cursor++][1]); react(); hud(); }
      const pick = run.pick; R.step(run); if (run.events.length) react(); run.events.length = 0; if (pick !== run.pick) hud();
    }
    if (mode === "play" && run.over) { ended -= dt; run.speed *= Math.exp(-2.5 * dt); if (ended <= 0) finish(); }
  }
  const d = run.dist + (mode === "play" && !run.over && hold <= 0 ? run.speed * acc : 0), x = R.xAt(run, d), slope = (R.xAt(run, d + 0.6) - R.xAt(run, d - 0.6)) / 1.2; const menuing = mode !== "play"; world.rotation.y = menuing ? Math.PI : 0; world.position.z = menuing ? -d : d; seaU.t.value = time * 0.9; seaU.off.value = d % (6.28318 / 0.42 * 40); if (Math.floor(d / 8) !== built) { built = Math.floor(d / 8); build(); } things(d, mode === "play" ? dt : 0);
  // Tren
  loco.position.set(x, 0, 0); loco.rotation.y = -Math.atan(slope) * 0.85; const rig = loco.userData.rig, sp = menuing ? 5 : run.speed; roll = lerp(roll, 0, ease(3, dt)); rig.position.y = Math.abs(Math.sin(time * 9)) * 0.035 * clamp(sp / 14); rig.rotation.z = roll + Math.sin(time * 5) * 0.01; rig.rotation.x = Math.sin(time * 9) * 0.006; lamps.forEach((l, i) => l.material.color.setScalar(i < run.lives ? 1.05 + Math.sin(time * 9 + i) * 0.06 : 0.22)); rig.visible = !(run.hurt > 0 && run.lives > 0 && Math.sin(time * 34) > 0.55);
  puff -= dt * (0.6 + sp * 0.12); if (puff < 0) { puff = 0.32; const c = V(x + SMOKE[0], SMOKE[1], SMOKE[2]); burst(c, 1, look.zone === 2 ? "#8f88c8" : "#ffffff", { kind: 0, up: 4.6, spread: 0.3, size: 0.44, life: 0.6, grav: 0, back: sp * 0.5 }); } if (mode === "play" && !run.over) audio.wheels(d);
  // Ohara chan
  actLeft -= dt; turnLeft -= dt; blink -= dt; if (blink < -0.13) blink = 2 + Math.random() * 3; if (actLeft <= 0) { act = "sail"; mood = run.pick ? "cat" : "open"; } const want = turnLeft > 0 && !menuing ? 0 : Math.PI + run.pick * -0.55; turn += (want - turn) * ease(7, dt); chan.root.rotation.y = turn; chan.play(act, 0.2); chan.mood(blink < 0 && mood === "open" ? "blink" : mood); chan.update(dt);
  // Buggy va y viene
  const playing = mode === "play" && !run.over, soon = playing ? run.tramos.slice(run.k, run.k + 3).find((t) => t.gate >= 0 && t.k * TRAMO + CHOQUE > d) : null, chase = playing && run.route, here = playing && (!!soon || !!chase || run.tramos.slice(run.k, run.k + 2).some((t) => t?.witch && t.gate < 0)), low = look.zone === 2; if (here) coralia.visible = true;
  if (coralia.visible) {
    const n = run.tramos.slice(run.k).find((t) => t.witch && t.block.some((b) => b?.type === "bomba" && !seen.get(b)?.t)), l = soon ? soon.gate - 1 : chase ? Math.sin(time * 1.3) * 1.1 : n ? n.block.findIndex((b) => b?.type === "bomba" && !(seen.get(b)?.t > 0)) - 1 : 0;
    coralia.position.x = lerp(coralia.position.x, l * LANE * 0.8, ease(2.6, dt)); coralia.position.y = lerp(coralia.position.y, here ? (low ? 2.7 : 5.6) + Math.sin(time * 2) * (low ? 0.2 : 0.35) : 24, ease(here ? 2.2 : 1.1, dt)); coralia.rotation.z = Math.sin(time * 1.6) * 0.06; coralia.scale.setScalar(lerp(coralia.scale.x, low ? 0.95 : 1.35, ease(1.5, dt))); /* en la cueva cabe bajo el techo */ throwT -= dt; buggy.play(throwT > 0 ? "cheer" : "fly", 0.18); buggy.mood(throwT > 0 ? "wink" : blink < 0 ? "blink" : "happy"); buggy.update(dt); buggy.bones.hat?.scale.setScalar(0.001); /* sin el sombrero de paja: trae el de Buggy */ if (!here && coralia.position.y > 20) coralia.visible = false;
  }
  bigtop.visible = coralia.visible && look.zone !== 2; if (bigtop.visible) { bigtop.position.set(SHIP[0] + Math.sin(time * 0.15) * 1.5, SEA + SHIP[1] + Math.sin(time * 0.9) * 0.15, SHIP[2]); bigtop.rotation.z = Math.sin(time * 0.8) * 0.03; bigtop.rotation.x = Math.sin(time * 0.6) * 0.02; }
  // La carta: cuelga de su barril; en el último tramo la suelta en la única vía libre
  held.visible = !!(soon || chase); if (held.visible) {
    const it = chase ? run.tramos[run.route.last]?.items.find((x) => x.type === "premio") : null, far = it ? it.at - d : 999, q = soft((95 - far) / 30), from = P.set(coralia.position.x - 2.1, coralia.position.y - 0.3, coralia.position.z + 1.5); held.position.set(lerp(from.x, it ? (it.lane - 1) * LANE : 0, q), lerp(from.y, 1.75 + Math.sin(time * 3) * 0.12, q), lerp(from.z, -far, q)); held.rotation.y = Math.sin(time * 1.7) * 0.35 * (1 - q); held.rotation.z = Math.sin(time * 2.3) * 0.08; held.scale.setScalar(lerp(low ? 1.2 : 1.65, 1.2, q)); held.userData.rays.rotation.z = time * 0.2;
  }
  rain.visible = mood_() === 3; if (rain.visible) rain.position.set(camera.position.x, 0, camera.position.z);
  // El camino elegido
  const rt = pools.route; rt.visible = mode === "play" && !run.over && !!run.tramos[run.k + 1]; if (rt.visible) { const to = (run.k + 1) * TRAMO + CRUCE + 5, a = rt.geometry.attributes.position, from = d + 3.4; for (let i = 0; i <= 40; i++) { const q = lerp(from, Math.max(from + 6, to), i / 40), rx = R.routeAt(run, q); a.setXYZ(i * 2, rx - 0.42, 0.05, d - q); a.setXYZ(i * 2 + 1, rx + 0.42, 0.05, d - q); } a.needsUpdate = true; rt.material.uniforms.t.value = time * 2.4; rt.material.uniforms.on.value = run.pick || run.route ? 1 : 0; }
  // Cámara: de frente en el menú, atrás del tren al jugar
  intro = lerp(intro, menuing ? 1 : 0, ease(menuing ? 2 : 2.6, dt)); const tall = camera.aspect < 0.8, w = Math.sin(time * 0.25) * 0.35, k = soft(intro), swing = k * 2.3 + w; shake = Math.max(0, shake - dt * 1.8); const sh = shake * shake * 0.7, ex = lerp(x * 0.62, x + Math.sin(swing) * (tall ? 9.2 : 7.4), k), ez = lerp(tall ? 10.4 : 9.6, Math.cos(swing) * (tall ? 9.2 : 7.4), k); eye.set(ex + (Math.random() - 0.5) * sh, lerp(tall ? 7.2 : 5.9, tall ? 3.6 : 3.0, k) + (Math.random() - 0.5) * sh, ez); aim.set(lerp(x * 0.72, x, k), lerp(tall ? 0.2 : 1.0, tall ? 1.1 : 1.9, k), lerp(-9, 0.2, k)); camera.position.copy(eye); camera.lookAt(aim); const fov = lerp(baseFov + clamp((sp - 13) / 18) * 7, tall ? 62 : 46, k); if (Math.abs(fov - camera.fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
  if (camera.aspect > 1.1 && k > 0.002) camera.setViewOffset(innerWidth, innerHeight, -k * 0.2 * innerWidth, 0, innerWidth, innerHeight); else if (camera.view?.enabled) camera.clearViewOffset(); // pantalla ancha: el tren a la derecha y el menú a la izquierda
  sky.position.copy(camera.position); bend.value.set(menuing ? 0 : Math.sin(d * 0.0045) * 0.0011 * (1 - k), lerp(0.0011, 0.0006, k)); audio.setDrive(clamp((sp - 13) / 18)); paint(dt); moveBits(dt); renderer.render(scene, camera);
}

// ---------- Controles ----------
for (const [id, dir] of [["left", -1], ["right", 1]]) { $(id).addEventListener("pointerdown", (e) => { e.preventDefault(); push(dir); }); $(id).addEventListener("click", (e) => { if (e.detail === 0) push(dir); }); }
addEventListener("keydown", (e) => { if (e.repeat) return; const k = e.key.toLowerCase(); if (k === "arrowleft" || k === "a") push(-1); else if (k === "arrowright" || k === "d") push(1); else if ((k === "arrowdown" || k === "s") && run?.pick) push(run.pick); });
$("rep").onclick = () => { if (WATCH) return; tape = null; if (DEMO) menu(); else begin(); $("say").hidden = true; };
const sound = () => { $("mute").classList.toggle("off", muted); audio.setMuted(muted); store.set("ohara-mar-mute", muted ? "1" : "0"); }; $("mute").onclick = () => { muted = !muted; sound(); }; sound();
document.addEventListener("visibilitychange", () => { last = performance.now(); document.hidden ? audio.suspend() : audio.resume(); }); addEventListener("contextmenu", (e) => e.preventDefault());
start().catch((e) => { console.error(e); tell("done"); $("lt").textContent = e.status === 404 ? e.message : T("No cargó. Revisa tu internet y vuelve a abrir la página.", "It didn’t load. Check your internet and open the page again."); $("bar").hidden = true; $("back").hidden = !CODE; });
if (DEMO || location.hostname === "localhost") globalThis.__tren = { get run() { return run; }, set run(v) { run = v; }, get mode() { return mode; }, set hold(v) { hold = v; }, R, play, renderer, scene, camera, get loco() { return loco; }, get chan() { return chan; }, get coralia() { return coralia; }, get buggy() { return buggy; }, get bigtop() { return bigtop; }, pools };
