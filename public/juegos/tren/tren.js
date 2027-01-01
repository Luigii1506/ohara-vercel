// El expreso del tesoro: cámara, controles, partida y servidor. Reglas (también las usa el servidor): tren-reglas.js. Lo que se ve: mundo.js.
//   index.html#c=CÓDIGO  jugar una partida: el servidor da la semilla, repite los movimientos y decide si se ganó la carta
//   index.html#ver=ID    Studio: verla en vivo o repetida (solo ADMIN) · …&obs=TOKEN[&s=1][&q=1] dentro del overlay de OBS
//   index.html#prueba=1[&modo=clasico|libre][&n=1|2|3][&d=1–4]  sin guardar nada (n = qué tan difícil es la ruta de la carta · d = dificultad)
// Dos formas: Clásico = la vía se elige antes de cada cruce · Libre = cambia al instante y salta. La elige el dueño en Studio.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { insiste, archivo } from "../motor/carga.js";
import * as audio from "./tren-audio.js";
import * as R from "./tren-reglas.js";
import * as W from "./mundo.js";
import { cargar, AVATAR } from "../motor/avatar.js";
import { nombre } from "../motor/nombre.js";
import { acuesta } from "../motor/acostado.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { TRAJES } from "../motor/ropa.js";

const $ = (id) => document.getElementById(id), { calm } = W, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (t) => { t = clamp(t); return t * t * (3 - 2 * t); }, ease = (k, dt) => 1 - Math.exp(-k * dt), azar = (a) => (Math.random() - 0.5) * 2 * a;
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin guardar */ } } };
const HASH = new URLSearchParams(location.hash.slice(1)), CODE = HASH.get("c"), WATCH = HASH.get("ver"), DEMO = !CODE && !WATCH, OBS = WATCH && HASH.get("obs");
const tell = (juego) => { if (OBS) parent.postMessage({ juego }, location.origin); }; // al overlay: "ready" = ya se ve; "done" = terminó
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const chosen = /(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] ?? (navigator.language?.toLowerCase().startsWith("es") ? "es" : "en"), EN = !WATCH && chosen === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
if (OBS) document.documentElement.classList.add("obs");
const ask = async (url, body) => { const res = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true } : { cache: "no-store" }), j = await res.json().catch(() => ({})); if (!res.ok) throw Object.assign(new Error(j.error || T("Algo falló", "Something went wrong")), { status: res.status, have: j.have }); return j; };
const server = (op, more) => ask("/api/juegos/tren", { op, code: CODE, ...more }), sleep = (ms) => new Promise((f) => setTimeout(f, ms));
const { LANE } = R, FAR = 160;
// Cada zona: cielo arriba, horizonte (= niebla), mar claro y hondo, luz sobre las piezas, niebla.
const LOOK = [
  { top: 0x1f86e6, fog: 0xc6ebfa, sea: 0x2fd0dc, deep: 0x0b84c4, tint: 0xffffff, rim: 0xc8efff, near: 78, far: 168, name: "Water 7" },
  { top: 0x2ba6b4, fog: 0xd6f0c4, sea: 0x3fd2a8, deep: 0x0f8a86, tint: 0xfaffe8, rim: 0xe8ffc0, near: 66, far: 162, name: "Little Garden" },
  { top: 0x1a1546, fog: 0x2a2068, sea: 0x3f62dc, deep: 0x161c68, tint: 0xc9c3ff, rim: 0x8fb8ff, near: 46, far: 150, name: T("La boca de Laboon", "Laboon’s mouth") },
  { top: 0x0d0f33, fog: 0x3d3172, sea: 0x3a4fa8, deep: 0x10143f, tint: 0xd2c8ff, rim: 0xb9a8ff, dim: 0x9c93e0, near: 18, far: 80, name: "" }, // la tormenta: la ruta de la carta
].map((l) => ({ ...l, ...Object.fromEntries(["top", "fog", "sea", "deep", "tint", "rim", "dim"].map((k) => [k, new THREE.Color(l[k] ?? 0xffffff)])) }));

const renderer = new THREE.WebGLRenderer({ canvas: $("c"), antialias: true, powerPreference: "high-performance" }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.3, 420);
scene.fog = new THREE.Fog(0xffffff, 70, 170); scene.fog.color = W.luz.fogC.value; let dpr = clamp(devicePixelRatio || 1, 1, 2), baseFov = 60, sized = false, cut = null, fixed = false;
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; baseFov = clamp((2 * Math.atan(0.41 / camera.aspect) * 180) / Math.PI, 50, 78); camera.updateProjectionMatrix(); }
addEventListener("resize", () => (sized = true)); resize();
const world = new THREE.Group(); scene.add(world); // todo lo que se queda quieto en la vía: su z es −distancia
const sky = W.cielo(), sea = W.mar(), views = W.horizontes(), fx = W.efectos(scene, camera, renderer); scene.add(sky.mesh, sea.mesh, ...views);
scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b0c8, 2.2)); const sun = new THREE.DirectionalLight(0xfff0d8, 1.9); sun.position.set(-4, 8, 7); scene.add(sun); // para Ohara chan

// ---------- Lluvia de la tormenta ----------
const rain = (() => { const p = [], n = 260; for (let i = 0; i < n; i++) { const x = azar(13), y = Math.random() * 16, z = -Math.random() * 34; p.push(x, y, z, x, y + 0.75, z + 0.1); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("end", new THREE.Float32BufferAttribute(Array.from({ length: n * 2 }, (_, i) => i % 2), 1)); const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: W.reloj }, vertexShader: "attribute float end;uniform float t;varying float a;void main(){vec3 p=position;float y=position.y-end*.75;p.y=mod(y-t*26.,16.)-3.+end*.75;a=1.-end;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}", fragmentShader: "varying float a;void main(){gl_FragColor=vec4(.8,.85,1.,a*.42);}" })); m.frustumCulled = false; m.visible = false; scene.add(m); return m; })();

// ---------- Estado ----------
let run = null, mode = "load", acc = 0, time = 0, seed = 1, cursor = 0, lastRun = null, chan, buggy, loco, rig, look = { zone: 0 }, shake = 0, turn = 0, turnLeft = 0, streak = 0, streakAt = 0, slow = 0, slowN = 0, muted = OBS ? !HASH.has("s") : false, intro = 1, built = -1, ended = 0, puff = 0, game = null, live = false, hold = 0, flash = 0, bolt = 3, held = null;
let lean = 0, squash = 0, squashV = 0, prevX = 0, prevY = 0, wasX = 0, zoomed = 0, taught = 0, stop = 0; // cómo se siente el tren
let best = Math.max(0, parseInt(store.get("ohara-tren-record") ?? 0, 10) || 0); const pools = {}, inst = {}, decal = {}, eye = V(0, 5, 11), aim = V(0, 1.5, -8), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V(), S = V(1, 1, 1), dimU = new THREE.Color(1, 1, 1);
/** ¿La partida (o la que sigue, en el menú) es Libre? */
const libre = () => (mode === "play" || mode === "over" ? run.v >= 5 : DEMO ? HASH.get("modo") === "libre" : (game?.setup?.v ?? (game?.mode === "libre" ? 5 : 4)) >= 5);
const num = (n) => n.toLocaleString(EN ? "en-US" : "es-MX"); let sayTimer;
const say = (text, ms = 2600) => { const e = $("say"); clearTimeout(sayTimer); e.hidden = !text; if (!text) return; e.textContent = text; e.classList.remove("pop"); void e.offsetWidth; e.classList.add("pop"); if (ms) sayTimer = setTimeout(() => (e.hidden = true), ms); };
let bigTimer; const big = (text, small = "") => { const e = $("big"); clearTimeout(bigTimer); e.replaceChildren(text); if (small) { const s = document.createElement("small"); s.textContent = small; e.append(s); } e.hidden = false; e.classList.remove("show"); void e.offsetWidth; e.classList.add("show"); bigTimer = setTimeout(() => (e.hidden = true), 1700); };
/** Letrerito que sale del tren y sube («+2 ¡Por un pelo!»). */
function pop(text, at, kind = "") { if ($("pops").childElementCount > 5) return; const p = at.clone().project(camera), e = document.createElement("b"); e.className = kind; e.textContent = text; e.style.left = `${clamp((p.x + 1) / 2, 0.16, 0.84) * 100}%`; e.style.top = `${clamp((1 - p.y) / 2, 0.2, 0.8) * 100}%`; $("pops").append(e); e.onanimationend = () => e.remove(); }
/** Ohara chan hace algo un ratito. face = se voltea a la cámara. */
let act = "sail", actLeft = 0; const does = (a, m, s = 1.4, face = false) => { act = a; actLeft = s; chan.cara(m, s); if (face) turnLeft = s; };
const LAMP = '<svg viewBox="0 0 26 34"><path d="M13 1v4" stroke="#fff" stroke-width="2"/><path d="M5 11 13 4l8 7z" fill="#d98a1a" stroke="#fff" stroke-width="1.500"/><rect x="6" y="11" width="14" height="16" rx="4" fill="#ffc94a"/><path d="M13 14c4 4 3 9 0 10-3-1-4-5 0-10z" fill="#ff7a1a"/><rect x="4" y="27" width="18" height="5" rx="2" fill="#d98a1a" stroke="#fff" stroke-width="1.500"/></svg>';
function hud() {
  $("num").textContent = num(run.berries); const v2 = run.v >= 2; $("sub").hidden = !v2; if (v2) { $("sub").style.setProperty("--p", (run.coins % R.MONEDAS) / R.MONEDAS); $("lvl").textContent = `${T("Nivel", "Level")} ${run.nivel}`; } $("lvl").hidden = !v2 || mode !== "play";
  $("ruta").hidden = !run.route; const l = $("lives"); if (l.dataset.n !== String(run.lives)) { const lost = Number(l.dataset.n) > run.lives; l.dataset.n = run.lives; l.innerHTML = Array.from({ length: 3 }, (_, i) => (i < run.lives ? LAMP : LAMP.replace("<svg", '<svg class="off"'))).join(""); if (lost) { l.classList.remove("hit"); void l.offsetWidth; l.classList.add("hit"); } l.setAttribute("aria-label", T(`${run.lives} de 3 faroles`, `${run.lives} of 3 lanterns`)); }
}

// ---------- Cargar ----------
const gltf = new GLTFLoader(), texl = new THREE.TextureLoader(); let done = 0; const parts = 9, tick = (x) => { $("bar").firstChild.style.width = `${6 + (94 * ++done) / parts}%`; return x; };
async function zone(name) {
  const [g, t] = await Promise.all([insiste(() => gltf.loadAsync(archivo(`tren-${name}.glb`))).then(tick), insiste(() => texl.loadAsync(archivo(`tren-${name}.webp`))).then(tick)]); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const low = { puerto: ".045,.05,.032", selva: ".045,.055,.032", cueva: ".008,.009,.02" }[name]; // lo que quedó sin luz al hornear no sale negro
  const mat = W.curva(new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }), (s) => { s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>\ndiffuseColor.rgb=max(diffuseColor.rgb,vec3(${low})*diffuse);`); }, name), out = {}; mat.color = dimU; g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position, a = new Float32Array(p.count * 3), v = V(); for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(a, i * 3); o.geometry.setAttribute("position", new THREE.BufferAttribute(a, 3)); o.geometry.computeBoundingSphere(); out[o.name] = { geo: o.geometry, mat }; }); return out;
}
/** Muchas copias de algo: [mallas que comparten matrices]. */
const many = (key, list, order) => { inst[key] = list; for (const m of list) { m.frustumCulled = false; m.count = 0; if (order) m.renderOrder = order; world.add(m); } };
const flat = (geo, mat, n) => [new THREE.InstancedMesh(geo, mat, n)];
const MAX = {}; function setAt(key, x, y, d, { ry = 0, rz = 0, rx = 0, s = 1, sx = 1, sz = 1, mirror = false } = {}) { const m = inst[key][0]; if (m.count >= m.instanceMatrix.count) return; M.compose(P.set(x, y, -d), Q.setFromEuler(E.set(rx, ry, rz)), S.set((mirror ? -s : s) * sx, s, s * sz)); m.setMatrixAt(m.count, M); for (const q of inst[key]) q.count = m.count + (q === m ? 1 : 0); for (const q of inst[key]) q.count = m.count; }
const pool = (n, make) => Array.from({ length: n }, () => { const g = make(); g.visible = false; g.traverse((o) => (o.frustumCulled = false)); world.add(g); return g; });
async function start() {
  const grad = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]), 3, 1); grad.needsUpdate = true;
  const [z0, z1, z2, crew] = await Promise.all([zone("puerto"), zone("selva"), zone("cueva"), cargar(grad, AVATAR).then(tick), opening().then(tick)]);
  [z0, z1, z2].forEach((z, i) => { const put = (k, p, n) => many(k + i, flat(p.geo, p.mat, n)); put("via", z.via, 14); for (const k of ["a", "b", "c"]) put(k, z[k], 8); put("puerta", z.puerta, 2); if (z.techo) put("techo", z.techo, 13); });
  // Lo que hay en la vía
  W.ligero(0.72); const den = W.dendenmushi(); many("tope", W.muchas(den, 30, 0.035)); many("berry", W.muchas(W.moneda(), 110, 0.03)); many("tesoro", W.muchas(W.cofre(), 6, 0.032)); many("cola", W.muchas(W.cola(), 4, 0.035)); many("arco", W.muchas(W.arco(), 2, 0.04));
  const tom = W.marina(); W.ligero(0.62); const rana = W.yokozuna(); W.ligero(0.72); const bomb = W.bomba(); pools.cangrejo = pool(9, () => W.malla(tom, 0.04)); pools.roca = pool(16, rana); pools.bomba = pool(18, () => W.malla(bomb, 0.04)); pools.farol = pool(3, W.farol);
  pools.vuela = [...["roca", "roca", "roca"].map((t) => [t, rana()]), ...["cangrejo", "cangrejo"].map((t) => [t, W.malla(tom, 0.04)]), ...["tope", "tope", "tope"].map((t) => [t, W.malla(den, 0.035)]), ...["bomba", "bomba"].map((t) => [t, W.malla(bomb, 0.04)])].map(([type, g]) => { g.visible = false; g.traverse((o) => (o.frustumCulled = false)); scene.add(g); return { type, g, t: 9 }; }); W.ligero(1);
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); many("sombra", flat(plane, W.piso(W.DIBUJOS.sombra), 150), 1); many("mira", flat(plane, W.piso(W.DIBUJOS.mira, { fog: false }), 18), 2); many("brinca", flat(plane, W.piso(W.DIBUJOS.brinca), 30), 2); many("dorada", flat(plane, W.piso(W.DIBUJOS.dorada, { fog: false }), 2), 2);
  { const h = new THREE.PlaneGeometry(1, 1); many("halo", flat(h, W.curva(new THREE.MeshBasicMaterial({ map: W.DIBUJOS.halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })), 12), 4); }
  // La carta de verdad (la imagen de la carta que está en juego)
  held = new THREE.Group(); { const shape = new THREE.Shape(), w = 0.76, h = 1.03, q = 0.1; shape.moveTo(-w + q, -h); shape.lineTo(w - q, -h); shape.quadraticCurveTo(w, -h, w, -h + q); shape.lineTo(w, h - q); shape.quadraticCurveTo(w, h, w - q, h); shape.lineTo(-w + q, h); shape.quadraticCurveTo(-w, h, -w, h - q); shape.lineTo(-w, -h + q); shape.quadraticCurveTo(-w, -h, -w + q, -h);
    const plain = (o) => W.curva(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false, ...o })), frame_ = new THREE.Mesh(new THREE.ShapeGeometry(shape), plain({ color: 0xffc62e })), face = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.9), plain({ color: 0xffffff })); face.position.z = 0.02; const back = face.clone(); back.material = plain({ color: 0xffffff }); back.position.z = -0.02; back.rotation.y = Math.PI; Object.assign(held.userData, { face, back });
    const rays = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: W.reloj }, vertexShader: "varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "uniform float t;varying vec2 u;void main(){float r=length(u),a=atan(u.y,u.x),s=smoothstep(.1,.9,sin(a*9.+t*.9)*.5+.5)*.6+.4*smoothstep(.2,.8,sin(a*5.-t*.6)*.5+.5);gl_FragColor=vec4(vec3(1.,.72,.25)*(s*pow(max(0.,1.-r),1.6)+exp(-r*4.5)*.55),1.);}" })); rays.position.z = -0.1; held.userData.rays = rays; held.add(rays, frame_, face, back); held.traverse((o) => (o.frustumCulled = false)); held.visible = false; scene.add(held); if (game.prize) card(game.prize.image); }
  // El Rocketman con Ohara chan en la cabina
  loco = new THREE.Group(); rig = W.rocketman(); loco.add(rig); chan = crew.crear({ ropa: TRAJES.luffy.ropa, traje: game?.traje }); chan.root.position.set(0, 0.98, 1.5); chan.root.scale.setScalar(0.92); rig.add(chan.root); chan.anima("sail"); decal.train = new THREE.Mesh(plane, W.piso(W.DIBUJOS.sombra)); decal.train.frustumCulled = false; decal.train.renderOrder = 1; scene.add(decal.train, loco);
  // Buggy en su globo-circo, con el cañón
  pools.globo = W.globo(); buggy = crew.crear({ ropa: TRAJES.buggy.ropa }); buggy.root.position.set(-0.35, 0.72, 0.1); buggy.root.scale.setScalar(1.05); pools.globo.add(buggy.root); buggy.anima("idle"); pools.globo.visible = false; pools.globo.position.set(0, 26, -28); scene.add(pools.globo);
  pools.raya = W.raya(); scene.add(pools.raya); crew.listo(renderer); for (const m of [W.DIBUJOS.boom, W.DIBUJOS.aro, W.DIBUJOS.halo]) renderer.initTexture(m);
  run = R.createRun(7); for (let i = 0; i < 5; i++) R.step(run); mode = "menu"; hud(); setZone(0, true); renderer.compile(scene, camera); if (OBS && !muted) { audio.unlock(); audio.setMusic(0); } begin(); requestAnimationFrame(frame); tell("ready"); $("load").classList.add("bye"); setTimeout(() => $("load").remove(), 700);
}

// ---------- Poner lo que se ve ----------
const SCENERY = /^(via|a|b|c|puerta|techo)\d$/;
function build(d0) { // solo cuando avanzas media vía: qué paisaje toca
  const from = d0 - 34, to = d0 + FAR, z_ = (d) => R.zona(run, d); for (const k in inst) if (SCENERY.test(k)) inst[k][0].count = 0;
  for (let i = Math.floor(from / 16); i * 16 < to; i++) { const z = z_(i * 16 + 1); setAt("via" + z, 0, 0, i * 16); if (z === 2) setAt("techo2", 0, 0, i * 16); }
  for (let i = Math.floor(from / 48); i * 48 < to; i++) { const d = i * 48, z = z_(d + 1), k = ((i % 3) + 3) % 3; setAt("abc"[k] + z, 0, 0, d); setAt("bca"[k] + z, 0, 0, d, { mirror: true }); }
  for (const [d, z] of R.puertas(run, from, to)) setAt("puerta" + z, 0, 0, d);
  for (const k in inst) if (SCENERY.test(k)) inst[k][0].instanceMatrix.needsUpdate = true;
}
const THINGS = ["berry", "arco", "dorada", "tesoro", "cola", "tope", "sombra", "mira", "brinca", "halo"];
let seen = new WeakMap(); // cosas que ya hicieron su entrada (bombas lanzadas, ranas que saltaron)
/** Lo de lejos baja con la curva del mundo: para lo que no pasa por `mundo.js` (Buggy). */
const baja = (z) => { const q = Math.max(0, camera.position.z - z - 13); return W.bend.value.y * q * q; };
function shadow(x, d, w, l) { M.compose(P.set(x, 0.03, -d), Q.identity(), S.set(w, 1, l)); const m = inst.sombra[0]; if (m.count < 150) m.setMatrixAt(m.count++, M); }
function things(d, dt) {
  for (const k of THINGS) for (const m of inst[k]) m.count = 0; for (const k of ["cangrejo", "bomba", "roca", "farol"]) for (const g of pools[k]) g.visible = false; const use = { cangrejo: 0, bomba: 0, roca: 0, farol: 0 }, take = (k) => { const g = pools[k][use[k]++]; if (g) g.visible = true; return g; };
  if (mode === "play" || (mode === "cine" && cineU >= TOMA.buggy)) for (const row of R.filas(run)) {
    const sp = Math.max(14, run.speed);
    if (row.gate >= 0 && row.at - d > -10) { const x = (row.gate - 1) * LANE; setAt("arco", x, 0, row.at); M.compose(P.set(x, 0.035, -(row.at - 8)), Q.identity(), S.set(2.2, 1, 30)); inst.dorada[0].setMatrixAt(inst.dorada[0].count++, M); if (Math.random() < 0.3 && row.at - d < 90) fx.brillos(V(x + azar(1.2), 0.4 + Math.random() * 3, d - row.at), 1, "#ffd34d", { up: 1.5, spread: 0.6, size: 0.5, grav: -1, life: 0.9, back: sp }); }
    for (const it of row.items) {
      const x = (it.lane - 1) * LANE, far = it.at - d; if (it.got || far < -8 || far > 130 || it.type === "premio") continue; const y = it.y ?? 0, bob = Math.sin(time * 3 + it.at) * 0.08;
      // Con la cola, las monedas se vienen solas.
      const pull = run.turbo > 0 && far < 14 ? soft(1 - far / 14) : 0, X = lerp(x, loco.position.x, pull);
      if (it.type === "berry") setAt("berry", X, 1.0 + y + bob, it.at, { ry: calm ? 0.3 : time * 3.4 + it.at * 0.16, s: 1.08 });
      else if (it.type === "farol") { const g = take("farol"); if (g) { g.position.set(X, 0.75 + bob, -it.at); g.rotation.y = time * 1.6; g.scale.setScalar(1.15); g.userData.prende(1); } }
      else setAt(it.type, X, it.type === "cola" ? 0.55 + bob * 1.6 : 0.12 + Math.abs(bob), it.at, { ry: it.type === "cola" ? time * 2.4 : Math.sin(time * 2.2) * 0.4, rz: it.type === "cola" ? 0.22 : 0, s: it.type === "cola" ? 1.15 : 1.2 });
      if (it.type !== "berry") setAt("halo", X, 1.3, it.at - 0.1, { s: 4.2 + Math.sin(time * 5) * 0.3 }); if (!y || it.type !== "berry") shadow(X, it.at, it.type === "berry" ? 1.0 : 2, it.type === "berry" ? 0.7 : 1.5);
    }
    row.block.forEach((b, l) => {
      if (!b || b.hit) return; const at = row.at, x = (l - 1) * LANE, far = at - d, secs = far / sp; if (far < (b.type === "cangrejo" ? -22 : -7) || far > 150) return;
      if (b.type === "tope") { setAt("tope", x, 0, at, { s: 1, ry: 0 }); shadow(x, at, 2.8, 2.6); if (run.v >= 5 && far > -1) setAt("brinca", x, 0.05, at - 4.4 + ((time * 1.4) % 1) * 0.0, { sx: 1.5, sz: 5.4 }); }
      else if (b.type === "cangrejo") { if (far > 105) return; const g = take("cangrejo"); if (!g) return; const z = at + far * (run.v < 5 ? 0.85 : 0.55); g.position.set(x, Math.abs(Math.sin(time * 15 + l)) * 0.05, -z); g.rotation.z = Math.sin(time * 11 + l) * 0.018; shadow(x, z + 3.4, 3, 9.5); if (!seen.has(b) && secs < 1.5) { seen.set(b, 1); audio.sfx("pito"); } if (Math.random() < dt * 9) fx.humo(V(x, 3.6, d - z), { r: 0.3, up: 2.4, back: 4, life: 0.5, color: "#eef2fa" }); }
      else if (b.type === "roca") { // Yokozuna: brinca del agua a la vía y se planta a dar manotazos
        const q = clamp((2.35 - secs) / 0.5), side = l < 1 ? -1 : l > 1 ? 1 : Math.floor(at) % 2 ? 1 : -1; if (q <= 0) { if (secs < 2.9) shadow(x, at, 1.4, 1.2); return; } const g = take("roca"); if (!g) return; let s = seen.get(b); if (!s) seen.set(b, (s = { t: 0 })); if (q >= 1) { if (!s.t) { shake = Math.max(shake, secs < 2 ? 0.1 : 0); fx.humo(V(x, 0.3, -far), { n: 5, r: 0.5, up: 0.7, spread: 2.6, color: "#f3e6cf", life: 0.5 }); } s.t += dt; }
        const land = q < 1 ? 0 : Math.exp(-s.t * 7) * Math.cos(s.t * 22), stomp = Math.sin(time * 9 + at), k = 1 - land * 0.28 + (q < 1 ? 0.14 : stomp * 0.025); g.position.set(lerp(x + side * 9, x, soft(q)), lerp(-5, 0, q) + Math.sin(q * Math.PI) * 5.2, -at); g.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k)); g.rotation.set(0, q < 1 ? side * (1 - q) * -1.2 : 0, q < 1 ? side * (1 - q) * 0.5 : Math.sin(time * 4.5 + at) * 0.05);
        const { r, l: a } = g.userData, hit = Math.sin(time * 10 + at); r.rotation.x = q < 1 ? -1.4 : -0.25 - Math.max(0, hit) * 0.5; a.rotation.x = q < 1 ? -1.4 : -0.25 - Math.max(0, -hit) * 0.5; r.position.z = 0.2 + Math.max(0, hit) * 0.4; a.position.z = 0.2 + Math.max(0, -hit) * 0.4; shadow(x, at, 3 * (0.5 + q * 0.5), 2.4 * (0.5 + q * 0.5)); }
      else if (b.type === "bomba") {
        const lead = run.route ? Math.min(1.3, R.veRuta(run) / sp) : 1.45; let s = seen.get(b); if (!s) { if (secs > lead || secs < -0.2) return; const c = pools.globo.position; seen.set(b, (s = { t: 0, x: c.x + 0.85, y: c.y + 1.2, z: d - c.z - 1.5 })); audio.sfx("canon"); recoil = 1; fx.humo(V(s.x, s.y, d - s.z + 0.8), { n: 3, r: 0.38, up: 0.4, spread: 1, back: 6, life: 0.32 }); }
        if (s.t < 1) { s.t = Math.min(1, s.t + dt / 0.5); if (s.t === 1) { shake = Math.max(shake, 0.12); fx.humo(V(x, 0.3, -far), { n: 4, r: 0.4, up: 0.8, spread: 2, color: "#f3e6cf", life: 0.45 }); } }
        const g = take("bomba"); if (!g) return; const q = s.t; g.position.set(lerp(s.x, x, q), lerp(s.y, 0, q * q) + Math.sin(q * Math.PI) * 1.6, -lerp(s.z, at, q)); const p = q < 1 ? 1 : 1 + Math.sin(time * 18) * 0.05; g.scale.set(1.12 * p, 1.12 * p, 1.12 * p); g.rotation.set(q < 1 ? time * 8 : 0, 0, q < 1 ? 0 : Math.sin(time * 14 + at) * 0.06); const r = 2.6 + Math.sin(time * 11) * 0.2; M.compose(P.set(x, 0.04, -at), Q.identity(), S.set(r, 1, r)); if (inst.mira[0].count < 18) inst.mira[0].setMatrixAt(inst.mira[0].count++, M); if (q >= 1 && Math.random() < dt * 22) fx.brillos(V(x + 0.34, 2.5, -far), 2, ["#ffd23a", "#ff7a2a"], { up: 2.4, spread: 1.6, size: 0.5, life: 0.35 });
      }
    });
  }
  for (const k of THINGS) { const [a, ...rest] = inst[k]; for (const m of rest) m.count = a.count; a.instanceMatrix.needsUpdate = true; }
}
let recoil = 0;
/** Lo que se rompe sale volando. */
function vuela(type, x, power) { const v = pools.vuela.filter((q) => q.type === type).sort((a, b) => b.t - a.t)[0]; if (!v) return; const side = Math.sign(x - loco.position.x + azar(0.8)) || 1; Object.assign(v, { t: 0, vx: side * (5 + Math.random() * 6) * power, vy: 9 + 7 * power, vz: -(6 + 12 * power), sx: azar(9), sy: azar(6), sz: side * -(5 + Math.random() * 6) }); v.g.position.set(x, 0.4, -3); v.g.rotation.set(0, 0, 0); v.g.visible = true; }
const mood_ = () => (run?.route && mode === "play" ? 3 : look.zone);
function setZone(z, now = false) { look.zone = z; look.now = now; audio.setZone(z); }
const WHITE = new THREE.Color(1, 1, 1);
function paint(dt) {
  const storm = mood_() === 3, l = LOOK[mood_()], k = look.now ? 1 : ease(mood_() > 1 ? 4 : 1.8, dt), dark = mood_() > 1, { luz } = W, f = scene.fog;
  if (storm) { l.far = R.veRuta(run) + 16; l.near = l.far * 0.45; if ((bolt -= dt) < 0) { bolt = 1.4 + Math.random() * 2.6; flash = calm ? 0.25 : 1; audio.sfx("trueno"); } } flash = Math.max(0, flash - dt * 3.2); look.now = false;
  luz.fogC.value.lerp(l.fog, k); f.near = luz.near.value = lerp(f.near, l.near, k); f.far = luz.far.value = lerp(f.far, l.far, k); sky.u.top.value.lerp(l.top, k); sky.u.day.value = sea.u.day.value = lerp(sky.u.day.value, dark ? 0 : 1, k); sea.u.a.value.lerp(l.sea, k); sea.u.b.value.lerp(l.deep, k); luz.tint.value.lerp(l.tint, k); luz.rim.value.lerp(l.rim, k); dimU.lerp(l.dim, k);
  if (flash > 0) { const q = flash * flash * 0.24; luz.fogC.value.lerp(WHITE, q * 0.5); sky.u.top.value.lerp(WHITE, q * 0.4); dimU.lerp(WHITE, q); }
  views.forEach((v, i) => { v.material.opacity = lerp(v.material.opacity, !dark && look.zone === i && mode !== "menu" && mode !== "over" ? 1 : 0, k); v.visible = v.material.opacity > 0.02; v.position.set(camera.position.x * 0.9 + W.bend.value.x * -9000, 12, -300); });
}

// ---------- La carta que está en juego ----------
/** La imagen de la carta (del catálogo). Sin ella, un letrero con su nombre: el premio nunca se ve vacío. */
function card(url) {
  const put = (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; for (const m of [held.userData.face, held.userData.back]) { m.material.map = t; m.material.needsUpdate = true; } renderer.initTexture(t); };
  const c = document.createElement("canvas"); c.width = 256; c.height = 358; const g = c.getContext("2d"); g.fillStyle = "#102642"; g.fillRect(0, 0, 256, 358); g.fillStyle = "#f7b733"; g.textAlign = "center"; g.font = "700 30px sans-serif"; g.fillText(game.prize?.code ?? "", 128, 170, 236); g.font = "700 22px sans-serif"; g.fillStyle = "#fff"; g.fillText(game.prize?.name ?? "", 128, 210, 236); put(new THREE.CanvasTexture(c));
  if (url) new THREE.TextureLoader().setCrossOrigin("anonymous").load(url, put, undefined, () => {});
}
const owner = () => (game.name ? `@${game.name}` : "");
/** Se ganó la carta: la partida se detiene un momento para enseñarla. */
function celebrate() {
  hold = 6.8; say(""); const p = game.prize ?? {}; $("pi").src = p.image || ""; $("pi").hidden = !p.image; $("pn").textContent = p.name ?? ""; $("pc").textContent = p.code ?? ""; $("pt").textContent = WATCH ? `¡${owner()} se ganó esta carta!` : T("¡Te ganaste esta carta!", "You won this card!"); $("pd").textContent = DEMO ? "En una partida de verdad, esta carta quedaría a nombre de quien juega." : WATCH ? "" : T("Es de verdad: queda a tu nombre y te la mandamos.", "It’s a real card: it’s yours and we’ll ship it to you.");
  $("premio").hidden = false; audio.sfx("ganada"); does("dance", "stars", 5, true); for (let i = 0; i < 5; i++) setTimeout(() => fx.brillos(V((Math.random() - 0.5) * 5, 3 + Math.random() * 3, -4), 22, ["#ffd36b", "#ff6b6b", "#7fd0ff", "#ffffff"][i % 4], { up: 3, spread: 5, size: 0.5, grav: 4, life: 1.4 }), i * 380); navigator.vibrate?.([60, 40, 60, 40, 160]);
}

// ---------- La entrada ----------
/** Una vez, antes de la primera partida: el Rocketman con el nombre · Buggy en su globo · un pedacito de viaje ya grabado · 3, 2, 1. No es parte de la
 *  partida (el servidor no se entera): son las mismas reglas con otra semilla. `de`–`a` = qué cuadros se ven; `log` = sus movimientos. */
const entra = crearEntrada(), TOMA = { buggy: 2100, juego: 3900 }, VIAJE = {
  4: { seed: 2206, de: 1980, a: 2250, log: [[96, -1], [412, 1], [704, -1], [978, 1], [1109, 1], [1361, -1], [1600, 1], [1716, -1], [1830, -1], [1942, 1], [2051, -1], [2158, 1]] },
  5: { seed: 461, de: 640, a: 890, log: [[449, 2], [541, -1], [661, 1], [686, 2], [718, -1], [773, 1], [798, 2], [834, -1], [886, 1]] },
}; let vista = 0, cineU = 0, viaje = null, sigue = null, sale = false;
function abre(luego) {
  vista = 1; sigue = luego; cineU = 0; acc = 0; hold = stop = 0; tape = null; const v = libre() ? 5 : 4; viaje = VIAJE[v]; run = R.replay({ seed: viaje.seed, level: 0, chances: 1, v, dif: 1 }, viaje.log, viaje.de - 108); cursor = viaje.log.filter((m) => m[0] <= run.tick).length;
  curtain(); mode = "cine"; intro = 1; seen = new WeakMap(); built = -1; setZone(R.zona(run, run.dist), true); prevX = wasX = R.xAt(run, run.dist); prevY = run.y ?? 0; for (const q of ["menu", "hud", "rep", "lvl", "ruta", "turbo", "premio"]) $(q).hidden = true; $("cards").hidden = $("lives").hidden = false; say(""); does("cheer", "happy", 1.6, true); audio.sfx("silbato"); document.body.classList.toggle("clasico", v < 5); entra.abre(T("Saltar", "Skip"), WATCH ? null : cierra);
}
function cierra() { if (mode !== "cine") return; entra.fuera(); say(""); pools.globo.visible = false; sigue(); }
function cine(dt) {
  cineU += dt * 1000; const u = cineU; entra.pinta(u, { cine: TOMA.juego, titulo: { de: 200, a: TOMA.buggy - 100, chico: T("Todos a bordo de", "All aboard"), grande: T("El expreso del tesoro", "The Treasure Express") }, fichas: [{ de: TOMA.buggy + 120, a: TOMA.juego - 60, chico: T("Te bombardea desde su globo", "Bombing you from his balloon"), grande: "Buggy" }] });
  if (u < TOMA.buggy) return; if (entra.pasa("buggy", u, TOMA.buggy)) { audio.sfx("risa"); intro = 0; turnLeft = 0; } if (entra.pasa("juego", u, TOMA.juego)) { entra.destello("#fff", 0.6); $("hud").hidden = Boolean(WATCH); say(run.v < 5 ? T("Elige la vía ANTES del cruce y junta monedas", "Pick your track BEFORE the switch and grab coins") : T("Cambia de vía, salta y junta monedas", "Switch tracks, jump and grab coins"), 0); }
  acc += dt; while (acc >= R.DT) {
    acc -= R.DT; while (cursor < viaje.log.length && viaje.log[cursor][0] === run.tick) { const dir = viaje.log[cursor++][1]; run.events.length = 0; R.steer(run, dir); if (u >= TOMA.juego) { react(); const b = $(dir === R.SALTO ? "jump" : dir < 0 ? "left" : "right"); if (run.v >= 5) { b.classList.add("on"); setTimeout(() => b.classList.remove("on"), 200); } } }
    prevX = R.xAt(run, run.dist); prevY = run.y ?? 0; run.events.length = 0; R.step(run); const pasan = run.events.filter((e) => e.type !== "bruja"); run.events.length = 0; if (u >= TOMA.juego && pasan.length) { run.events.push(...pasan); react(); } run.events.length = 0;
  }
  if (run.tick >= viaje.a) cierra();
}
/** La cámara de las tomas. */
function toma() {
  const u = cineU, alta = camera.aspect < 0.8; if (u < TOMA.buggy) { const k = calm ? 0.5 : paso(u, 0, TOMA.buggy); eye.set(-6.4 + k * 3.4, 1.3 + k * 0.5, -(alta ? 13 : 9.5) + k * 2.2); aim.set(0, alta ? 1.3 : 1.5, -0.4); }
  else { const k = calm ? 0.5 : (u - TOMA.buggy) / (TOMA.juego - TOMA.buggy), p = pools.globo.position; eye.set(p.x + 1.7 - k * 1.2, p.y + 0.9, p.z + (alta ? 8.2 : 9.6) - k * 1.5); aim.set(p.x, p.y + 1.2, p.z); }
  if (camera.view?.enabled) camera.clearViewOffset(); camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(aim); const fov = alta ? 58 : 44; if (fov !== camera.fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
}

// ---------- Partida ----------
const curtain = () => $("curtain").animate([{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], 520);
/** Los dos botones del menú: [texto, qué hace] o nada. */
function buttons(a, b) { for (const [id, x] of [["go", a], ["again", b]]) { $(id).hidden = !x; $(id).disabled = false; if (x) { $(id).textContent = x[0]; $(id).onclick = () => { audio.unlock(); x[1](); }; } } }
const HOW = () => (libre() ? T(`Cambia de vía cuando quieras y salta los Den Den Mushi. Cada ${R.MONEDAS} monedas son 1 berry. La cola de Franky te da turbo.`, `Switch tracks anytime and jump the Den Den Mushi. Every ${R.MONEDAS} coins make 1 berry. Franky’s cola gives you turbo.`) : T(`Elige la vía ANTES de cada cruce. Cada ${R.MONEDAS} monedas son 1 berry y cada nivel va más rápido.`, `Pick your track BEFORE each switch. Every ${R.MONEDAS} coins make 1 berry, and every level gets faster.`));
function screen(over) { if (over) curtain(); intro = 1; mode = over ? "over" : "menu"; hold = 0; $("menu").hidden = false; $("hud").hidden = $("cards").hidden = $("lives").hidden = $("lvl").hidden = $("rep").hidden = $("ruta").hidden = $("premio").hidden = $("turbo").hidden = true; $("title").hidden = over; $("res").hidden = !over; $("tip").hidden = over; $("keys").hidden = over || !!WATCH; $("kj").hidden = !libre(); }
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
  if (!vista && !resumed && (!source || (live && source.ticks < 240))) return abre(() => play(source, resumed)); const abrio = vista === 1; vista = 2; sale = false;
  curtain(); intro = 0; turn = 0; tape = source?.log ?? null; known = source?.ticks ?? 0; cursor = 0; sent = 0; saved = true; hold = 0; stop = 0;
  const setup = source?.setup ?? (DEMO ? { seed: Number(HASH.get("seed")) || crypto.getRandomValues(new Uint32Array(1))[0], level: Number(HASH.get("n")) || 2, chances: 2, v: libre() ? R.LIBRE : R.CLASICO, dif: Number(HASH.get("d")) || 3 } : game.setup); seed = setup;
  run = R.createRun(setup.seed, setup.level, setup.chances, setup.v, setup.dif); if (!tape && CODE) { seat = game.seat; saved = false; if (resumed) { run = R.replay(setup, game.log, game.ticks); sent = game.log.length; } }
  if (tape && live && known > 240) { run = R.replay(setup, tape, known - 150); cursor = tape.filter((m) => m[0] <= run.tick).length; }
  if (!run.tick) R.step(run); wet = true; seen = new WeakMap(); built = -1; acc = 0; streak = 0; ended = 0; taught = tape ? 9 : 0; pools.globo.visible = held.visible = false; pools.globo.position.y = 26; for (const v of pools.vuela) v.t = 9; prevX = wasX = R.xAt(run, run.dist); prevY = run.y ?? 0; mode = "play"; setZone(R.zona(run, run.dist), true); $("menu").hidden = $("premio").hidden = true; $("hud").hidden = !!tape; $("rep").hidden = !tape; $("rep").textContent = live ? "En vivo" : WATCH ? "Repetición" : T("Repetición · Salir", "Replay · Exit"); $("rep").disabled = !!WATCH; $("rep").classList.toggle("on", live); $("cards").hidden = $("lives").hidden = false; $("lives").dataset.n = ""; run.events.length = 0; hud();
  if (run.over) return finish(); does("cheer", "happy", 1.1); audio.sfx("silbato"); if (resumed) { hold = 3; } if (abrio && run.tick < 5) { hold = 3; sale = true; if (tape || run.v < 5) say(tape ? `Partida de ${owner()}` : T("Toca izquierda o derecha ANTES del cruce.", "Tap left or right BEFORE the switch."), 5200); } else if (tape || resumed) say(tape ? (WATCH ? `${live ? "Partida de" : "Así jugó"} ${owner()}` : T("Así fue tu partida.", "This was your game.")) : T("¡Seguimos! Prepárate…", "Here we go again! Get ready…"), 3200); else { big(T("¡A toda máquina!", "Full steam!"), LOOK[0].name); if (run.v < 5) say(T("Toca izquierda o derecha ANTES del cruce.", "Tap left or right BEFORE the switch."), 4200); } document.body.classList.toggle("clasico", run.v < 5);
}
/** Le cuenta al servidor lo que va pasando (cada segundo). Sin internet sigue el juego y se manda todo junto al regresar. */
async function drive() {
  if (sending || saved || !CODE || tape) return; sending = true; const r = run, moves = r.log.slice(sent), ticks = r.tick, last = r.over;
  try { const got = await server("drive", { seat, from: sent, moves, ticks }); sent += moves.length; if (last) { saved = true; game.status = "DONE"; } if (got.won) game.won = true; }
  catch (e) { if (e.status === 409 && Number.isInteger(e.have)) sent = e.have; else if (e.status === 410 || e.status === 404) { saved = true; if (mode === "play") { mode = "lost"; $("hud").hidden = true; } say(e.message, 0); } }
  sending = false; if (r.over && !saved) setTimeout(drive, 1200);
}
setInterval(() => { if (mode === "play" || mode === "over") drive(); }, 1000);
function push(dir) { if (mode !== "play" || tape || hold > 0 || (dir === R.SALTO && run.v < 5)) return; R.steer(run, dir); react(); run.events.length = 0; }
const FALTA = { cangrejo: "#dfe6f5", tope: "#c98a4b", roca: "#86c232", bomba: "#ff7a2a" };
function react() {
  const x = loco.position.x, at = V(x, 1.4 + (run.y ?? 0), 0);
  for (const e of run.events) {
    if (e.type === "berry") { if (time - streakAt > 1.1) streak = 0; streakAt = time; audio.sfx("carta", streak++); fx.brillos(at.clone().setZ(-2.2), 4, ["#ffe08a", "#ffffff"], { up: 3, spread: 2.4, size: 0.6, life: 0.45, back: 6 }); const c = $("cards"); c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump"); hud(); }
    if (e.type === "tesoro") { audio.sfx("tesoro"); fx.brillos(at, 34, ["#ffcf3a", "#ffffff", "#ff8a5c"], { up: 7, spread: 4, size: 0.9, back: 4 }); fx.golpe(W.DIBUJOS.aro, at, { size: 6, color: "#ffd34d", life: 0.45 }); pop(T("+10 monedas", "+10 coins"), at.clone().setY(4)); does("cheer", "stars", 1.2); hud(); }
    if (e.type === "farol") { audio.sfx("farol"); fx.brillos(at, 26, ["#ffb03a", "#fff6c0"], { up: 6, spread: 3, size: 0.8, back: 4 }); fx.golpe(W.DIBUJOS.aro, at, { size: 6, color: "#ffb03a", life: 0.45 }); pop(T("¡Un farol más!", "One more lantern!"), at.clone().setY(4)); does("cheer", "happy", 1.2); hud(); }
    if (e.type === "cola") { audio.sfx("cola"); audio.setTurbo(true); shake = Math.max(shake, 0.5); squashV = -7; fx.golpe(W.DIBUJOS.aro, at, { size: 9, color: "#ffffff", life: 0.5 }); fx.brillos(at, 30, ["#ff5a3c", "#ffd23a", "#ffffff"], { up: 6, spread: 5, size: 0.9, back: 8 }); big(T("¡Turbo de cola!", "Cola turbo!"), T("Rompe todo", "Smash everything")); does("cheer", "stars", R.TURBO); hud(); }
    if (e.type === "turbo-fin") { audio.setTurbo(false); }
    if (e.type === "tope-lado") { audio.sfx("no"); lean += e.dir * 0.12; const b = $(e.dir < 0 ? "left" : "right"); b.classList.remove("no"); void b.offsetWidth; b.classList.add("no"); }
    if (e.type === "palanca") audio.sfx("palanca");
    if (e.type === "cambio") { audio.sfx("cambio"); squashV = 2.6; for (const s of [-0.85, 0.85]) fx.brillos(V(x + s, 0.15, 0.6), 7, ["#ffd98a", "#ff9a3c"], { up: 3, spread: 2.2, size: 0.42, life: 0.4, back: 12 }); }
    if (e.type === "salto") { audio.sfx("salto"); squashV = 5; fx.humo(V(x, 0.3, 1.2), { n: 5, r: 0.42, up: 0.8, spread: 2, back: 9, life: 0.45, color: "#f3e6cf" }); chan.cara("happy", 0.7); }
    if (e.type === "cae") { audio.sfx("cae"); squashV = -6.5; shake = Math.max(shake, 0.2); fx.golpe(W.DIBUJOS.aro, V(x, 0.12, 0), { size: 5.4, flat: true, life: 0.28 }); fx.humo(V(x, 0.25, 0.5), { n: 7, r: 0.42, up: 0.7, spread: 3.2, back: 8, life: 0.45, color: "#f3e6cf" }); }
    if (e.type === "pelo") { audio.sfx("pelo"); pop(T("¡Por un pelo! +2", "So close! +2"), at.clone().setY(3.6), "blue"); chan.cara("wink", 0.8); hud(); }
    if (e.type === "rompe") { audio.sfx(e.block.type === "bomba" ? "bum" : "rompe"); shake = Math.max(shake, 0.55); stop = calm ? 0 : 0.035; vuela(e.block.type, (e.lane - 1) * LANE, 1); fx.golpe(W.DIBUJOS.boom, V((e.lane - 1) * LANE, 1.6, -3), { size: 6.5, life: 0.3 }); fx.brillos(V(x, 1.4, -3), 16, [FALTA[e.block.type], "#ffffff", "#ffd23a"], { kind: 2, up: 8, spread: 7, size: 0.5, life: 0.9, grav: 14, back: 5 }); pop("+2", V((e.lane - 1) * LANE, 3.4, -3)); hud(); }
    if (e.type === "zona") setZone(e.zone);
    if (e.type === "nivel") { if (!run.route && !held.visible) { big(T(`¡Nivel ${e.n}!`, `Level ${e.n}!`), LOOK[look.zone].name); audio.sfx("zona"); } hud(); }
    if (e.type === "bruja") { audio.sfx("risa"); say(T("¡Buggy! Fíjate dónde caen sus bombas.", "Buggy! Watch where the bombs land."), 2200); }
    if (e.type === "aviso") { audio.sfx("aviso"); say(T("¡Buggy trae una carta DE VERDAD! Toma la vía dorada… si te atreves.", "Buggy has a REAL card! Take the golden track… if you dare."), 3400); does("cheer", "stars", 1.2); }
    if (e.type === "ruta") { flash = 1; bolt = 1.2; shake = calm ? 0.1 : 0.6; audio.setTurbo(false); audio.setZone(3); audio.sfx("trueno"); audio.sfx("risa"); big(T("La ruta de la carta", "The card route"), T("Un solo golpe y se te va", "One hit and it’s gone")); fx.brillos(at, 40, ["#ffd34d", "#ffffff"], { up: 7, spread: 5, size: 0.8, back: 6 }); hud(); }
    if (e.type === "premio") { hud(); celebrate(); drive(); }
    if (e.type === "ruta-fin") { audio.setZone(look.zone); if (!e.won && run.lives > 0) say(run.v >= 2 ? T("Se te fue la carta… ¡Buggy volverá más adelante!", "The card got away… Buggy will be back later!") : T("Se te fue la carta… ¡pero sigues en la vía!", "The card got away… but you’re still on track!"), 2800); hud(); }
    if (e.type === "salida") { does("panic", "ouch", 1.4); hud(); }
    if (e.type === "choque") {
      streak = 0; shake = calm ? 0.2 : 1.1; stop = calm ? 0 : 0.09; squashV = -11; lean += azar(0.5); audio.setTurbo(false); audio.sfx("choque"); if (e.block.type === "bomba") audio.sfx("bum"); vuela(e.block.type, (e.lane - 1) * LANE, 0.55); fx.golpe(W.DIBUJOS.boom, V(x, 1.7, -3), { size: 8, life: 0.4 }); fx.brillos(V(x, 1.4, -3), 26, [FALTA[e.block.type], "#ffffff", "#e23a30"], { kind: 2, up: 9, spread: 7, size: 0.55, life: 1.1, grav: 15, back: 4 }); fx.humo(V(x, 0.9, -3), { n: 7, r: 0.5, up: 1.6, spread: 4.2, life: 0.55, color: e.block.type === "bomba" ? "#5a5462" : "#fff1dc" });
      $("hurt").animate([{ opacity: 1 }, { opacity: 0 }], 600); navigator.vibrate?.(120); does("panic", run.lives ? "ouch" : "cry", 1.5, true); if (run.lives) say(run.lives === 1 ? T("¡Último farol!", "Last lantern!") : T("¡Se apagó un farol!", "A lantern went out!"), 1500); hud();
    }
    if (e.type === "fin") { ended = 1.9; audio.setTurbo(false); audio.sfx("fin"); drive(); }
  }
}
function finish() {
  const again = !!tape, n = run.berries, record = DEMO && !again && n > best; if (DEMO && !again) lastRun = { setup: seed, log: run.log, ticks: run.tick }; if (record) { best = n; store.set("ohara-tren-record", String(best)); }
  if (CODE && !again) lastRun = { setup: game.setup, log: run.log, ticks: run.tick }; const won = run.won && game.prize; if (!again && run.won) game.won = true; live = false; audio.setTurbo(false); screen(true); $("pts").textContent = num(n); $("det").textContent = `${n === 1 ? "berry" : "berries"}${run.v >= 2 ? ` · ${T("Nivel", "Level")} ${run.nivel}` : ""}${DEMO ? ` · ${record ? T("¡Nuevo récord!", "New record!") : `${T("Tu récord", "Your best")}: ${num(best)}`}` : WATCH ? ` · ${owner()}` : T(" · Marcador guardado", " · Score saved")}`; const tuyos = CODE ? (game.paid ?? Math.min(n, game.tope ?? 0)) : 0; if (tuyos) $("det").append(document.createElement("br"), T(`+${num(tuyos)} Berries ya en tu saldo${n > tuyos ? " (el máximo por partida)" : ""}`, `+${num(tuyos)} Berries added to your balance${n > tuyos ? " (the most per game)" : ""}`));
  $("got").hidden = !won; if (won) { $("gi").src = game.prize.image || ""; $("gi").hidden = !game.prize.image; $("gn").textContent = `${WATCH ? "Se ganó" : T("Te ganaste", "You won")} ${game.prize.name} · ${game.prize.code}`; }
  if (won || record) { audio.sfx("record"); does("dance", "stars", 99, true); } else does("wave", "happy", 99, true); say("");
  const see = [T("Ver repetición", "Watch the replay"), () => { live = false; play(lastRun); }]; if (WATCH) lastRun = { setup: game.setup, log: tape, ticks: known };
  tape = null; if (DEMO) buttons([T("Jugar otra vez", "Play again"), () => play()], see); else if (WATCH) buttons(OBS ? null : see); else buttons([T("Mis partidas", "My games"), () => (location.href = "/juegos")], see); if (OBS) setTimeout(() => tell("done"), 6000);
}
/** Lo que hace falta para arrancar: la partida del código, la que se va a ver, o una de prueba. */
const source = OBS ? `/api/live-overlay/chests?token=${encodeURIComponent(OBS)}&play=${encodeURIComponent(WATCH)}` : WATCH ? `/api/admin/juegos?play=${encodeURIComponent(WATCH)}` : null;
async function opening() { game = DEMO ? { status: "READY", name: "", prize: { name: "Carta de muestra", code: "OP00-000", image: "carta.webp" } } : (await (source ? ask(source) : server("open"))).play; if (!DEMO) acuesta(game.lado === true); return game; }
/** En vivo: pregunta cada segundo y la partida va creciendo. */
async function follow() {
  live = true; let started = false; const start = () => { started = true; if (game.prize) card(game.prize.image); play(game); }; menu(); if (game.status === "PLAYING") start();
  for (;;) { await sleep(1000); const now = (await ask(source).catch(() => null))?.play; if (!now) continue; if (!started) { Object.assign(game, now); if (now.status !== "READY") start(); continue; } if (mode !== "cine" && tape !== game.log) return; for (const m of now.log.slice(game.log.length)) game.log.push(m); known = game.ticks = now.ticks; game.status = now.status; if (now.status === "DONE") { live = false; return; } if (HASH.has("q") && !now.here) return tell("done"); }
}
function begin() { if (WATCH) { if (game.status === "DONE") play(game); else follow(); } else if (CODE && game.status === "DONE") { run = R.replay(game.setup, game.log, game.ticks); hud(); finish(); lastRun = { setup: game.setup, log: game.log, ticks: game.ticks }; } else menu(); }

// ---------- Cuadro por cuadro ----------
let last = 0; function frame(now) {
  requestAnimationFrame(frame); if (sized) { sized = false; resize(); } const raw = (now - last) / 1000; last = now; let dt = Math.min(0.05, raw || 0.016); time += dt; W.reloj.value = time;
  if (raw < 0.2) { slow += raw; if (++slowN >= 90) { const ms = (slow / slowN) * 1000; if (cut && ms > cut.ms * 0.9) { dpr = cut.dpr; cut = null; fixed = sized = true; } /* no ayudó: el tope es del teléfono (ahorro de batería), regresa la nitidez */ else if (!fixed && ms > 24 && dpr > 1) { cut = { ms, dpr }; dpr = Math.max(1, dpr - 0.35); sized = true; } else cut = null; slow = slowN = 0; } } // teléfono lento: menos puntos, mismo juego
  if (mode === "play" && hold > 0) { const was = Math.ceil(hold); hold -= dt; if (hold <= 3 && Math.ceil(hold) < was + (hold + dt > 3 ? 1 : 0) && Math.ceil(hold) > 0) { $("premio").hidden = true; big(String(Math.ceil(hold))); audio.sfx("palanca"); } if (hold <= 0) { $("premio").hidden = true; if (sale) { sale = false; big(T("¡A toda máquina!", "Full steam!"), LOOK[0].name); audio.sfx("silbato"); } } }
  else if (mode === "cine") cine(dt);
  else if (mode === "play" && stop > 0) stop -= dt; // un instante congelado al golpear: se siente el golpe
  else if (mode === "play") {
    let rate = 1; if (tape && live) { const ahead = known - run.tick; if (ahead < 1) wet = false; else if (ahead > 75) wet = true; rate = !wet ? 0 : ahead > 420 ? 1.3 : 1; }
    acc += dt * rate;
    while (acc >= R.DT && !run.over && hold <= 0) {
      if (tape && run.tick >= known) { acc = 0; if (!live) finish(); break; }
      acc -= R.DT; if (tape) while (cursor < tape.length && tape[cursor][0] === run.tick) { run.events.length = 0; R.steer(run, tape[cursor++][1]); react(); }
      prevX = R.xAt(run, run.dist); prevY = run.y ?? 0; R.step(run); if (run.events.length) react(); run.events.length = 0;
    }
    if (mode === "play" && run.over) { ended -= dt; run.speed *= Math.exp(-2.5 * dt); if (ended <= 0) finish(); }
    if (taught < 2 && run.v >= 5) for (const row of run.rows) { const s = (row.at - run.dist) / run.speed, b = row.block[run.lane + 1]; if (s > 0.4 && s < 0.95 && b && !b.hit && b !== taughtBy) { taughtBy = b; if (b.type === "tope") { taught++; say(T("¡Salta!", "Jump!"), 700); } } } // las primeras dos veces, le dice
  }
  const abriendo = mode === "cine", corre = abriendo && cineU >= TOMA.buggy, retrato = corre && cineU < TOMA.juego, playing = (mode === "play" || corre) && !run.over, menuing = mode !== "play" && !corre, k5 = run.v >= 5 ? clamp(acc / R.DT) : 0, d = run.dist + (playing && hold <= 0 && stop <= 0 ? run.speed * acc : 0), x = menuing ? 0 : run.v >= 5 ? lerp(prevX, R.xAt(run, run.dist), k5) : R.xAt(run, d), y = menuing ? 0 : lerp(prevY, run.y ?? 0, k5), sp = menuing ? 5 : run.speed, turbo = playing && run.turbo > 0;
  world.rotation.y = menuing ? Math.PI : 0; world.position.z = menuing ? -d : d; sea.u.off.value = d % 2000; if (Math.floor(d / 8) !== built) { built = Math.floor(d / 8); build(d); }
  // El tren: se inclina hacia donde va, se aplasta al caer y cabecea al brincar
  const vx = dt ? (x - wasX) / dt : 0; wasX = x; lean = lerp(lean, clamp(-vx * 0.016, -0.32, 0.32), ease(16, dt)); { const n = 4, h = dt / n; for (let i = 0; i < n; i++) { squashV += (-squash * 520 - squashV * 20) * h; squash += squashV * h; } }
  loco.position.set(x, y, 0); const hop = Math.min(1, Math.abs(vx) / 22) * 0.22, u = rig.userData; rig.rotation.set(run.air >= 0 && !menuing ? lerp(0.2, -0.17, run.air / R.AIRE) : -zoomed * 0.03, clamp(-vx * 0.011, -0.3, 0.3), lean + Math.sin(time * 6) * 0.006); rig.position.y = hop + Math.abs(Math.sin(time * 9.5)) * 0.03 * clamp(sp / 14); const sq = clamp(1 + squash, 0.72, 1.24); rig.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)); u.gira(d); u.lamps.forEach((l, i) => l.userData.prende(i < run.lives || menuing ? 1 : 0)); for (const f of u.flames) { f.visible = turbo || (playing && !!run.route); f.scale.set(1, 1 + Math.sin(time * 40) * 0.12, 1); } rig.visible = !(run.hurt > 0 && run.lives > 0 && !turbo && !menuing && Math.sin(time * 30) > 0.6);
  decal.train.position.set(x, 0.035, 0); { const q = 1 - (y / R.ALTO) * 0.4; decal.train.scale.set(3.3 * q, 1, 7.4 * q); }
  things(d, playing && hold <= 0 && stop <= 0 ? dt : 0);
  puff -= dt; if (puff < 0) { puff = menuing ? 0.38 : 0.15; const c = V(-1.42 * Math.sin(rig.rotation.y), y + 3.35, -1.42); fx.humo(c.setX(x), { r: menuing ? 0.2 : 0.17, up: menuing ? 1.5 : 1.7, spread: 0.25, back: menuing ? 0.9 : sp * 0.28, life: menuing ? 0.9 : 0.3, grow: 1.9, color: mood_() > 1 ? "#b7aef0" : "#ffffff" }); } if (playing) audio.wheels(d); if (turbo && Math.random() < dt * 40) fx.brillos(V(x + azar(0.9), y + 0.9, 2.6), 1, ["#ff7a2a", "#ffd23a"], { up: 1.2, spread: 1.4, size: 0.6, life: 0.35, back: 16 });
  for (const v of pools.vuela) if (v.t < 1.6) { v.t += dt; v.vy -= 26 * dt; const g = v.g; g.position.x += v.vx * dt; g.position.y += v.vy * dt; g.position.z += (v.vz + sp * 0.35) * dt; g.rotation.x += v.sx * dt; g.rotation.y += v.sy * dt; g.rotation.z += v.sz * dt; } else v.g.visible = false;
  // Ohara chan
  actLeft -= dt; turnLeft -= dt; if (actLeft <= 0) act = "sail"; const want = (turnLeft > 0 || (menuing && turnLeft > 0)) && !menuing ? 0 : menuing ? Math.PI : Math.PI - clamp(vx * 0.05, -0.7, 0.7); turn += (want - turn) * ease(9, dt); chan.root.rotation.y = turn; chan.root.rotation.z = -lean * 0.8; chan.anima(act); chan.update(dt);
  // Buggy en su globo
  const rows = playing ? R.filas(run) : [], ahead = (secs, f) => rows.find((q) => q.at > d && q.at < d + Math.max(26, sp * secs) && f(q)), soon = ahead(3.2, (q) => q.gate >= 0), chase = playing && run.route, here = playing && (!!soon || !!chase || !!ahead(2.6, (q) => q.witch && q.gate < 0)), low = look.zone === 2, b = pools.globo; if (here || retrato) b.visible = true;
  if (b.visible) {
    const n = ahead(2, (q) => q.block.some((c) => c?.type === "bomba" && !seen.has(c))), l = soon ? soon.gate - 1 : n ? n.block.findIndex((c) => c?.type === "bomba" && !seen.has(c)) - 1 : Math.sin(time * 1.1) * 0.9, Y = low ? 3.3 : 4.7;
    b.position.x = lerp(b.position.x, l * LANE * 0.75, ease(3, dt)); b.position.y = lerp(b.position.y, here ? Y + Math.sin(time * 1.8) * 0.3 : 30, ease(here ? 2.6 : 0.9, dt)); b.rotation.z = Math.sin(time * 1.4) * 0.05 + (l * LANE * 0.75 - b.position.x) * -0.05; b.rotation.y = Math.sin(time * 0.9) * 0.12; b.scale.setScalar(lerp(b.scale.x, low ? 0.6 : 0.86, ease(2, dt))); recoil = Math.max(0, recoil - dt * 5); b.userData.cannon.position.z = 0.8 - recoil * 0.45; b.userData.cannon.scale.setScalar(1 + recoil * 0.12);
    buggy.root.position.y = 0.72 - baja(b.position.z) / b.scale.x; if (retrato) { b.position.set(0, low ? 3.6 : 5.4, -15); b.rotation.set(0, 0.1, Math.sin(time * 1.6) * 0.04); b.scale.setScalar(1); } buggy.anima(recoil > 0.2 || soon || (retrato && cineU > TOMA.buggy + 700) ? "cheer" : "idle"); buggy.cara(recoil > 0.2 ? "wink" : "happy", 1); buggy.update(dt); if (!here && !retrato && b.position.y > 25) b.visible = false;
  }
  // La carta: cuelga a un lado del globo; en la última fila la suelta en la única vía libre
  held.visible = !!(soon || chase); if (held.visible) {
    let it = null; if (chase) for (const q of rows) for (const i of q.items) if (i.type === "premio") it = i; const far = it ? it.at - d : 999, q = it ? soft((Math.max(40, sp * 1.7) - far) / 24) : 0, from = P.set(b.position.x - 2.7, b.position.y + 0.9, b.position.z + 1.2); held.position.set(lerp(from.x, it ? (it.lane - 1) * LANE : 0, q), lerp(from.y, 1.75 + Math.sin(time * 3) * 0.12, q), lerp(from.z, -far, q)); held.rotation.y = Math.sin(time * 1.7) * 0.35 * (1 - q); held.rotation.z = Math.sin(time * 2.3) * 0.08; held.scale.setScalar(lerp(low ? 1.2 : 1.7, 1.25, q)); held.userData.rays.rotation.z = time * 0.2;
  }
  rain.visible = mood_() === 3; if (rain.visible) rain.position.set(camera.position.x, 0, camera.position.z);
  // Clásico: la raya del piso enseña por dónde va a pasar en el siguiente cruce y el botón elegido se queda prendido
  pools.raya.visible = playing && run.v < 5; if (pools.raya.visible) { const [, fin] = R.cruce(run), from = d + 4.2; pools.raya.userData.pon(d, from, Math.max(from + 8, fin + 6), (q) => R.routeAt(run, q), run.pick || run.route); $("left").classList.toggle("on", run.pick < 0); $("right").classList.toggle("on", run.pick > 0); }
  $("turbo").hidden = !turbo; if (turbo) $("turbo").style.setProperty("--p", run.turbo / R.TURBO); if (chase) $("ruta").style.setProperty("--p", clamp(R.avanceRuta(run)));
  // Cámara: de frente en el menú, atrás del tren al jugar
  intro = lerp(intro, menuing ? 1 : 0, ease(menuing ? 2 : 3, dt)); zoomed = lerp(zoomed, turbo ? 1 : 0, ease(turbo ? 5 : 2.5, dt)); const tall = camera.aspect < 0.8, k = soft(intro), swing = k * (tall ? 2.55 : 2.35) + Math.sin(time * 0.25) * 0.3 * k; shake = Math.max(0, shake - dt * 2.1); const sh = shake * shake * 0.6, R0 = tall ? 10.4 : 8.2;
  eye.set(lerp(x * 0.7, Math.sin(swing) * R0, k) + azar(sh), lerp((tall ? 8.1 : 6.5) + y * 0.35 - zoomed * 0.5, tall ? 3.1 : 2.7, k) + azar(sh), lerp((tall ? 11.6 : 10.4) - zoomed * 0.7, Math.cos(swing) * R0, k)); aim.set(lerp(x * 0.8, 0, k), lerp((tall ? 0.6 : 1.2) + y * 0.2, tall ? 1.5 : 1.9, k), lerp(-9.5, -0.3, k)); camera.position.copy(eye); camera.up.set(lerp(lean * 0.22, 0, k), 1, 0); camera.lookAt(aim);
  const fov = lerp(baseFov + clamp((sp - 15) / 30) * 7 + zoomed * 11, tall ? 58 : 44, k); if (Math.abs(fov - camera.fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
  if (camera.aspect > 1.1 && k > 0.002) camera.setViewOffset(innerWidth, innerHeight, -k * 0.2 * innerWidth, 0, innerWidth, innerHeight); else if (camera.view?.enabled) camera.clearViewOffset(); // pantalla ancha: el tren a la derecha y el menú a la izquierda
  if (abriendo && cineU < TOMA.juego) toma();
  // Quién maneja: a quien la ve (stream, Studio) se lo dice una etiqueta detrás del tren, siempre
  if (WATCH) { const q = $("quien"), on = (mode === "play" || (corre && !retrato)) && Boolean(game?.name); if (on && !q.firstChild) q.append(nombre(game.name)); q.hidden = !on; if (on) { camera.updateMatrixWorld(); P.set(x, y, 3.1).project(camera); q.style.setProperty("--at", `translate(${((P.x + 1) / 2) * innerWidth}px,${Math.min(((1 - P.y) / 2) * innerHeight, innerHeight - q.offsetHeight - 10)}px) translateX(-50%)`); } }
  sky.mesh.position.copy(camera.position); W.bend.value.set(menuing ? 0 : Math.sin(d * 0.0045) * 0.0011 * (1 - k), lerp(0.0011, 0.0006, k)); audio.setDrive(clamp((sp - 15) / 30)); paint(dt); fx.update(dt, sp, playing ? (turbo ? 0.75 : clamp((sp - 30) / 40) * 0.35) : 0); renderer.render(scene, camera);
}
let taughtBy = null;

// ---------- Controles ----------
// Botones (al tocar, no al soltar) · deslizar el dedo en cualquier lado · un toque a la izquierda o a la derecha · teclado.
const KEYS = [["left", -1], ["jump", R.SALTO], ["right", 1]];
for (const [id, dir] of KEYS) { const b = $(id); b.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add("on"); push(dir); }); for (const n of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(n, () => b.classList.remove("on")); b.addEventListener("click", (e) => { if (e.detail === 0) push(dir); }); }
const fingers = new Map();
addEventListener("pointerdown", (e) => { if (mode === "play" && !tape && !e.target.closest?.("button")) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, did: false }); });
addEventListener("pointermove", (e) => { const f = fingers.get(e.pointerId); if (!f || (f.did && run.v < 5)) return; // en el Clásico, un deslizón = una elección
  const dx = e.clientX - f.x, dy = e.clientY - f.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return; if (Math.abs(dx) > Math.abs(dy)) push(dx < 0 ? -1 : 1); else if (dy < 0) push(R.SALTO); Object.assign(f, { x: e.clientX, y: e.clientY, did: true }); });
addEventListener("pointerup", (e) => { const f = fingers.get(e.pointerId); fingers.delete(e.pointerId); if (f && !f.did && e.timeStamp - f.t < 260) push(e.clientX < innerWidth / 2 ? -1 : 1); }); addEventListener("pointercancel", (e) => fingers.delete(e.pointerId));
addEventListener("keydown", (e) => { if (e.repeat) return; const k = e.key.toLowerCase(), cancela = run?.v < 5 && run.pick && (k === "arrowdown" || k === "s"), i = cancela ? (run.pick < 0 ? 0 : 2) : k === "arrowleft" || k === "a" ? 0 : k === "arrowup" || k === "w" || k === " " ? 1 : k === "arrowright" || k === "d" ? 2 : -1; if (i < 0 || mode !== "play") return; e.preventDefault(); push(KEYS[i][1]); if (run.v < 5) return; const b = $(KEYS[i][0]); b.classList.add("on"); setTimeout(() => b.classList.remove("on"), 120); });
$("rep").onclick = () => { if (WATCH) return; tape = null; if (DEMO) menu(); else begin(); $("say").hidden = true; };
if (OBS) audio.setMuted(muted); else botonera({ T, abrir: audio.unlock, efectos: (on) => audio.setMuted((muted = !on)) });
document.addEventListener("visibilitychange", () => { last = performance.now(); document.hidden ? audio.suspend() : audio.resume(); }); addEventListener("contextmenu", (e) => e.preventDefault());
start().catch((e) => { console.error(e); if (!e.status && globalThis.arranque?.otraVez()) return; tell("done"); if (!e.status) globalThis.arranque?.boton(); $("lt").textContent = e.status === 404 ? e.message : T("No cargó. Revisa tu internet y vuelve a abrir la página.", "It didn’t load. Check your internet and open the page again."); $("bar").hidden = true; $("back").hidden = !CODE; });
if (DEMO || location.hostname === "localhost") globalThis.__tren = { setZone, get run() { return run; }, set run(v) { run = v; }, get mode() { return mode; }, set hold(v) { hold = v; }, R, W, play, push, renderer, scene, camera, get loco() { return loco; }, get chan() { return chan; }, get buggy() { return buggy; }, pools, inst };
