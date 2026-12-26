// «Haki de armadura»: dibujo, botón y sonido. Las reglas (las mismas de la sala) están en haki-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&d=2][&bucle=1]   en este aparato, sin guardar nada, contra tres que juegan solos (así se ve en Studio)
// Todo lo que se ve (la explanada, los cerros, las piedras, el polvo, el haki) se hace con código: el único modelo es Ohara chan.
import * as THREE from "three";
import * as R from "./haki-reglas.js";
import * as audio from "./haki-audio.js";
import { cargar, COLORES } from "../motor/avatar.js";
import { calm, crearEscena } from "../motor/escena.js";
import { entrar } from "../motor/sala.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && (/(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] ?? (navigator.language?.toLowerCase().startsWith("es") ? "es" : "en")) === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin guardar */ } } };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#f7b733", "#2f8df0", "#e8413a", "#22a862", "#ffffff"], HAKI = ["#8f6bff", "#1a1330", "#d8ccff"];
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, TOP = 0, SIZE = 0.62;
// Explanada de tierra entre cerros (dueño 2026-12-26: «como el original: no se ven los cañones, solo caen las piedras»). Las lanzan
// desde DETRÁS de los cerros: se ven subir, salen de cuadro y le CAEN encima a cada una, con su sombra creciendo en el suelo.
const FROM_Z = -17, UP = 0.45; let APEX = 7.5; // APEX: siempre un poco arriba de lo que se ve (cambia con la pantalla)
const LANES = { 2: [-0.8, 0.8], 3: [-1.5, 0, 1.5], 4: [-2.1, -0.7, 0.7, 2.1] };
const laneX = (i) => (LANES[room?.seats.length] ?? LANES[4])[i] ?? 0;
const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: stage.grad, ...extra });
const INK = new THREE.MeshBasicMaterial({ color: "#14110f", side: THREE.BackSide });
/** Una pieza con su línea de tinta (la misma cara, por dentro y un poco más grande). */
function inked(geo, mat, line = 1.08) { const g = new THREE.Group(), m = new THREE.Mesh(geo, mat), o = new THREE.Mesh(geo, INK); o.scale.setScalar(line); g.add(o, m); return g; }
/** Azar fijo: el paisaje sale igual cada vez. */
let seedR = 7; const rnd = () => ((seedR = (seedR * 16807) % 2147483647) / 2147483647);
/** Una piedra de caras planas (como las de N64): icosaedro con las esquinas movidas. */
function rockGeo(r, bumps = 0.22, detail = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; if (!seen.has(k)) seen.set(k, 1 + (rnd() - 0.5) * 2 * bumps); const f = seen.get(k); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.9, p.getZ(i) * f); }
  g.computeVertexNormals(); return g;
}
function field() {
  scene.traverse((o) => { if (o.geometry?.parameters?.width === 560) o.visible = false; }); // el mar de los otros juegos: aquí no
  // El suelo: tierra con piedritas y manchas, pintada una vez en un lienzo y repetida.
  const cv = Object.assign(document.createElement("canvas"), { width: 256, height: 256 }), x = cv.getContext("2d");
  x.fillStyle = "#c99a5f"; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) { x.fillStyle = rnd() < 0.5 ? "#b8884f" : "#d6a96d"; x.globalAlpha = 0.5; x.beginPath(); x.ellipse(rnd() * 256, rnd() * 256, 6 + rnd() * 22, 3 + rnd() * 9, rnd() * 3, 0, 7); x.fill(); }
  x.globalAlpha = 1; for (let i = 0; i < 160; i++) { x.fillStyle = rnd() < 0.6 ? "#9c7243" : "#e6c08a"; x.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2.5, 1 + rnd() * 2); }
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(36, 36); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2).translate(0, 0, -80), new THREE.MeshToonMaterial({ map: tex, gradientMap: stage.grad })); scene.add(ground);
  const hill = (color, at, size, rot = 0, detail = 2) => { const m = new THREE.Mesh(rockGeo(1, 0.12, detail), toon(color, { flatShading: true })); m.position.set(...at); m.scale.set(...size); m.rotation.y = rot; scene.add(m); return m; };
  // La loma café de atrás (de aquí salen las piedras), cerros verdes a los lados y montañas azules a lo lejos.
  for (let i = 0; i < 7; i++) hill(i % 2 ? "#b27b45" : "#a96f3c", [-24 + i * 8 + rnd() * 2, -0.6, -14 - rnd() * 2.5], [6 + rnd() * 2.5, 2.6 + rnd() * 0.8, 3], rnd() * 3);
  for (const sx of [-1, 1]) { hill("#6f9e46", [sx * (12 + rnd() * 2), -1, -9], [5.5, 4 + rnd(), 5], rnd() * 3); hill("#a36d3d", [sx * 8.5, -0.6, -11], [3.6, 1.8, 3], rnd() * 3); hill("#5e8d3c", [sx * 17, -1, -12], [6, 5.5, 5], rnd() * 3); }
  for (let i = 0; i < 6; i++) hill("#8fa9bb", [-60 + i * 24 + rnd() * 6, -2, -70], [16 + rnd() * 8, 6 + rnd() * 4, 6], rnd() * 3, 1);
  // Piedras sueltas y matitas en la orilla de la explanada (no estorban: lejos de los carriles).
  const stoneMat = toon("#8d7157", { flatShading: true }), tuft = toon("#5d8f3a");
  for (let i = 0; i < 26; i++) { const sx = rnd() < 0.5 ? -1 : 1, z = -7 + rnd() * 8, xx = sx * (4.2 + rnd() * 6), m = new THREE.Mesh(rockGeo(0.08 + rnd() * 0.2, 0.3, 0), stoneMat); m.position.set(xx, 0.03, z); m.rotation.set(rnd() * 3, rnd() * 3, 0); scene.add(m); }
  for (let i = 0; i < 18; i++) { const sx = rnd() < 0.5 ? -1 : 1, g = new THREE.Group(); for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3 + rnd() * 0.2, 4), tuft); b.position.set((rnd() - 0.5) * 0.2, 0.15, (rnd() - 0.5) * 0.2); b.rotation.z = (rnd() - 0.5) * 0.7; g.add(b); } g.position.set(sx * (3.2 + rnd() * 6), 0, -5 + rnd() * 8); scene.add(g); }
}
// La piedra que cae: grande, café y con su línea de tinta.
const ROCK = toon("#86684c", { flatShading: true }), rocks = [], rockShapes = [0, 1, 2].map(() => rockGeo(0.27, 0.26, 1));
function takeRock() { const b = rocks.pop() ?? inked(rockShapes[Math.floor(rnd() * 3)], ROCK, 1.1); b.visible = true; b.scale.setScalar(1); scene.add(b); return b; }
function dropRock(b) { b.visible = false; scene.remove(b); rocks.push(b); }
// Polvo: bolitas que crecen y se desvanecen.
const puffs = [], puffGeo = new THREE.SphereGeometry(0.2, 10, 8);
function smoke(at, n = 6, size = 1, color = "#e2cfae") {
  if (calm) n = Math.ceil(n / 2);
  for (let i = 0; i < n; i++) { const m = puffs.find((p) => !p.visible) ?? (() => { const x = new THREE.Mesh(puffGeo, new THREE.MeshToonMaterial({ color, gradientMap: stage.grad, transparent: true, depthWrite: false })); puffs.push(x); scene.add(x); return x; })();
    m.material.color.set(color); m.visible = true; m.position.copy(at).add(V((Math.random() - 0.5) * 0.3, Math.random() * 0.2, (Math.random() - 0.5) * 0.3)); m.userData = { v: V((Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 0.7, (Math.random() - 0.5) * 0.6), life: 0.7 + Math.random() * 0.5, all: 0, size: size * (0.6 + Math.random() * 0.6) }; m.userData.all = m.userData.life; }
}
function moveSmoke(dt) { for (const m of puffs) { if (!m.visible) continue; const u = m.userData; u.life -= dt; if (u.life <= 0) { m.visible = false; continue; } const k = 1 - u.life / u.all; m.position.addScaledVector(u.v, dt); m.scale.setScalar(u.size * (0.6 + k * 1.4)); m.material.opacity = 0.85 * (1 - k); } }
// Pedazos: la piedra que choca con el haki se rompe en cachos que saltan y caen al suelo.
const bits = [], bitGeo = [0, 1, 2].map(() => rockGeo(0.09, 0.35, 0));
function shatter(at, n = 9) {
  if (calm) n = Math.ceil(n / 2);
  for (let i = 0; i < n; i++) { const m = bits.find((b) => !b.visible) ?? (() => { const x = new THREE.Mesh(bitGeo[bits.length % 3], ROCK); bits.push(x); scene.add(x); return x; })();
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5; m.visible = true; m.position.copy(at); m.scale.setScalar(0.7 + Math.random() * 0.9); m.userData = { v: V(Math.cos(a) * (1.4 + Math.random() * 1.6), 1.6 + Math.random() * 2.4, Math.sin(a) * 1.2 + 0.6), spin: V(Math.random() * 9, Math.random() * 9, 0), life: 1.1 + Math.random() * 0.5 }; }
}
function moveBits(dt) { for (const m of bits) { if (!m.visible) continue; const u = m.userData; u.life -= dt; if (u.life <= 0) { m.visible = false; continue; } u.v.y -= 9.8 * dt; m.position.addScaledVector(u.v, dt); if (m.position.y < 0.05) { m.position.y = 0.05; u.v.multiplyScalar(0.35); u.v.y = Math.abs(u.v.y) * 0.5; u.spin.multiplyScalar(0.5); } m.rotation.x += u.spin.x * dt; m.rotation.y += u.spin.y * dt; m.scale.setScalar(m.scale.x * (u.life < 0.3 ? 0.9 : 1)); } }

// El haki: TODO el cuerpo se pone negro y brilla morado, la cara también (dueño 2026-12-26); de la cara quedan sus líneas (la X, los
// ojos, la boca) en morado claro para que se le siga viendo la expresión. El sombrero de paja no es cuerpo: se queda.
const HAKI_MAT = new THREE.MeshToonMaterial({ color: "#07060b", emissive: "#120a24", gradientMap: stage.grad });
/** La cara con haki: lo claro (piel, chapitas) se vuelve negro como el cuerpo y lo oscuro (las líneas) morado claro. Una por textura. */
const faces = new Map();
function hakiFace(map) {
  if (faces.has(map)) return faces.get(map);
  const m = new THREE.MeshToonMaterial({ map, color: "#ffffff", emissive: HAKI_MAT.emissive, gradientMap: stage.grad });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n  float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));\n  diffuseColor.rgb = mix(vec3(0.78, 0.68, 1.0), vec3(0.027, 0.024, 0.043), smoothstep(0.3, 0.62, lum));"); };
  faces.set(map, m); return m;
}
function armor(g, on) {
  if (g.duro === on) return; g.duro = on;
  if (!g.skin) { g.skin = []; g.root.traverse((o) => { if (o.isSkinnedMesh && o.material.side !== THREE.BackSide && (!o.material.map || o.name === "face")) g.skin.push([o, o.material, o.material.map ? hakiFace(o.material.map) : HAKI_MAT]); }); }
  for (const [o, m, h] of g.skin) o.material = on ? h : m;
  if (on) { g.pulse = 1; const at = g.root.position; if (!calm) brillos(V(at.x, at.y + g.h * 0.5, 0.2), 14, HAKI, { up: 2.2, spread: 2.2, size: 0.26, life: 0.45, grav: 0 }); }
}

let crew, guys = [], shadows = [], spots = [];
// La sombra de la piedra en el suelo: crece y se oscurece mientras cae (así se calcula cuándo ponerse dura).
const shadowGeo = new THREE.CircleGeometry(0.34, 28).rotateX(-Math.PI / 2), shadowMat = new THREE.MeshBasicMaterial({ color: "#1a0f08", transparent: true, opacity: 0, depthWrite: false });

// ---------- Estado ----------
let room = null, sala = null, now = () => Date.now(), tags = [], ended = false, seenPhase = "", countdown = 9;
let myOn = false, myHist = [[0, false]], myStun = 0, lastSend = 0, myOut = false;
const items = new Map(), fired = new Set();
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
const alive = (p) => p && p.in && p.out === null;
/** La vida que se ve: la de la sala y, desde que la contó, lo que se va gastando con el haki (nunca sube). */
function vidaOf(v, i, t) {
  const p = v.players[i]; if (!alive(p) || v.phase !== "play" || paused()) return p.vida;
  const on = i === me() ? myOn : p.on, dt = Math.max(0, Math.min(t, v.until) - v.done) / 1000;
  return Math.max(0, p.vida - (on ? R.GASTO * dt : 0));
}

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root); for (const m of [...shadows, ...spots]) scene.remove(m); $("tags").replaceChildren(); guys = []; tags = []; shadows = []; spots = [];
  room.seats.forEach((s, i) => {
    const color = COLORES[s.color] ?? COLORES[0], g = crew.crear({ color }), own = i === me(); g.root.position.set(laneX(i), TOP, 0); g.root.scale.setScalar(SIZE); scene.add(g.root);
    g.update(0.001); g.root.updateMatrixWorld(true); g.h = new THREE.Box3().setFromObject(g.root, true).max.y - TOP; g.duro = false; g.pulse = 0; g.knock = 0; guys.push(g);
    const spot = new THREE.Mesh(shadowGeo, shadowMat.clone()); spot.material.opacity = 0.28; spot.scale.setScalar(0.85); spot.position.set(laneX(i), TOP + 0.01, 0); scene.add(spot); spots.push(spot); // su sombrita de siempre
    const sh = new THREE.Mesh(shadowGeo, shadowMat.clone()); sh.position.set(laneX(i), TOP + 0.02, 0.05); sh.visible = false; scene.add(sh); shadows.push(sh);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, el("b", { textContent: own ? T("TÚ", "YOU") : s.name.replace(/^@/, "") }), el("div", { className: "vida" }, el("i"))); t.style.setProperty("--c", color); $("tags").append(t); tags.push({ t, bar: t.lastChild });
  });
  if (me() >= 0) document.documentElement.style.setProperty("--me", COLORES[room.seats[me()].color] ?? COLORES[0]);
  for (const it of items.values()) dropRock(it.m); items.clear();
}
function paint(t) {
  const v = playing() ? room.view : null;
  tags.forEach((g, i) => {
    const s = room.seats[i], p = v?.players[i]; g.t.classList.toggle("no", !v && !s.here); g.bar.hidden = !v;
    if (!v) { g.t.classList.toggle("out", !s.here); return; }
    const vida = vidaOf(v, i, t), on = alive(p) && (i === me() ? myOn : p.on);
    g.bar.style.setProperty("--v", (vida / R.VIDA).toFixed(3)); g.bar.classList.toggle("low", vida < 35); g.t.classList.toggle("duro", on);
    g.t.classList.toggle("out", !alive(p) && v.phase !== "intro");
  });
  const own = v?.players[me()]; if (own) { const vida = vidaOf(v, me(), t); $("pad").querySelector(".mid b").textContent = Math.ceil(vida); const bar = $("pad").querySelector(".vida"); bar.style.setProperty("--v", (vida / R.VIDA).toFixed(3)); bar.classList.toggle("low", vida < 35); }
}

// ---------- Textos ----------
let said = ""; function say(text, small = "", tu = false) { const k = text + small + tu; if (k === said) return; said = k; $("say").hidden = !text; $("say").classList.toggle("tu", tu); $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const box = new THREE.Vector3(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(at, text, k) { if (calm) return; const [x, y] = project(at), e = el("div", { className: `pop k${k}`, textContent: text }); e.style.setProperty("--x", `${x}px`); e.style.setProperty("--y", `${y}px`); $("pops").append(e); setTimeout(() => e.remove(), 950); }

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com\u200b/juegos", "Go to oharatcg.com\u200b/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Mantén ¡HAKI! justo cuando te caiga la piedra. Tenerlo puesto gasta vida y no se recupera: suéltalo en cuanto pase.", "Hold HAKI! right as the rock lands on you. Keeping it on drains your life and it never comes back: let go as soon as it passes.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), el("b", { textContent: s.name }), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "parada" : "paradas"}`, `${p.score} ${p.score === 1 ? "block" : "blocks"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("pad").hidden = true; $("say").hidden = true; said = "";
  guys.forEach((g, i) => { const first = i === won.seat; armor(g, false); g.knock = 0; g.anima(first ? "dance" : "stand"); g.cara(first ? "happy" : "open"); });
  audio.volumen(0.12); audio.efecto("gana"); const at = guys[won.seat].root.position; for (let k = 0; k < 7; k++) setTimeout(() => brillos(V(at.x, at.y + 1.6, at.z), 22, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu ficha sigue guardada.", "This game was cancelled. Your token is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu ficha sigue guardada.", "Ohara gave your seat to someone else. Your token is safe.")); }
  $("pad").hidden = me() < 0 || MIRA || ended;
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { guys[i]?.gesto("arriba", 0.5); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return paint(now()); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); const v = m.view, own = v.players[me()];
  if (own && own.stun > myStun) myStun = own.stun;
  if (seenPhase !== `${v.phase}${v.round}`) { seenPhase = `${v.phase}${v.round}`; phase(v); }
  // Quedó fuera (la sala lo dice): se cae.
  v.players.forEach((p, i) => { const g = guys[i]; if (!g) return; const outNow = v.phase !== "intro" && v.phase !== "empate" && p.in && p.out !== null; if (outNow && !g.fallen) { g.fallen = true; armor(g, false); g.anima("chin"); g.cara("cry"); if (i === me()) { myOut = true; big(T("¡Fuera!", "You're out!"), 1.6, true); audio.efecto("fuera"); navigator.vibrate?.(300); } } if (!outNow && g.fallen && (v.phase === "empate" || v.phase === "intro")) { g.fallen = false; g.anima(p.in ? "idle" : "chin"); } });
}
let quieto = false;
function pausa() { quieto = paused(); $("pausa").hidden = !paused() || ended; $("big").hidden = true; if (paused()) audio.volumen(0.06); else audio.volumen(0.3); }
function phase(v) {
  const own = v.players[me()];
  if (v.phase === "intro" || v.phase === "empate") { countdown = 9; guys.forEach((g, i) => { g.fallen = false; g.anima(v.players[i].in ? "idle" : "chin"); }); audio.volumen(0.3); }
  if (v.phase === "empate") { big(T("¡Empate!", "It's a tie!"), 2.2); audio.efecto("gana"); v.players.forEach((p, i) => { if (p.in) { const at = guys[i].root.position; brillos(V(at.x, at.y + 1.5, 0.3), 16, CONFETI, { up: 4 }); } }); }
  if (v.phase === "play") { if (own) { myOn = false; myHist = [[v.at, false]]; myStun = 0; myOut = !own.in; } fired.clear(); guys.forEach((g, i) => { g.fallen = false; g.anima(v.players[i].in ? "idle" : "chin"); }); big(T("¡Ya!", "Go!"), 0.9); audio.efecto("turno"); audio.volumen(0.26); }
  if (v.phase === "fin") { big(T("¡Se acabó!", "That's it!"), 2); audio.efecto("fin"); guys.forEach((g, i) => { armor(g, false); if (alive(v.players[i])) g.anima("stand"); }); }
  if (v.phase === "over") { ended = true; setTimeout(podium, 300); }
}

// ---------- El botón: se MANTIENE ----------
/** Con el botón (o la tecla) presionado tiene el haki puesto; al soltar se lo quita. Aturdida, fuera o en pausa no se puede. */
const held = [];
const hakiAt = (t) => { for (let i = myHist.length - 1; i >= 0; i--) if (myHist[i][0] <= t) return myHist[i][1]; return myHist[0][1]; };
const canHaki = (v) => v && v.phase === "play" && !paused() && alive(v.players[me()]) && !myOut && now() < v.until && now() >= myStun && now() >= v.wait;
function steer() {
  if (me() < 0 || !guys[me()] || ended) return; const v = playing() ? room.view : null, live = v?.phase === "play";
  const want = held.length > 0 && (!live || canHaki(v)); // esperando: se vale practicar
  if (want === myOn) return;
  myOn = want; armor(guys[me()], want); audio.efecto(want ? "haki" : "suelta"); if (want) navigator.vibrate?.(12);
  if (!live) return;
  const t = now(); myHist.push([t, want]); if (myHist.length > 60) myHist.shift(); lastSend = Date.now(); sala.jugada({ h: want ? 1 : 0, t });
}
function hold(id) { audio.abrir(); release(id, false); held.push(id); lit(); steer(); }
function release(id, go = true) { const i = held.indexOf(id); if (i >= 0) held.splice(i, 1); if (go) { lit(); steer(); } }
const button = $("pad").querySelector(".haki"), lit = () => button.classList.toggle("on", held.length > 0);
button.addEventListener("pointerdown", (e) => { e.preventDefault(); button.setPointerCapture?.(e.pointerId); hold(`p${e.pointerId}`); });
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) button.addEventListener(type, (e) => release(`p${e.pointerId}`));
const KEYS = new Set(["Space", "ArrowUp", "ArrowDown", "KeyH", "Enter", "KeyW", "KeyS"]);
addEventListener("keydown", (e) => { if (!KEYS.has(e.code)) return; e.preventDefault(); if (!e.repeat) hold(e.code); });
addEventListener("keyup", (e) => { if (KEYS.has(e.code)) release(e.code); });
// Cambió de app o de pestaña: nunca se queda con el haki «pegado».
const letGo = () => { held.length = 0; lit(); steer(); };
addEventListener("blur", letGo); document.addEventListener("visibilitychange", () => document.hidden && letGo());

// ---------- Las piedras ----------
const target = (i) => { const g = guys[i]; return V(g.root.position.x, TOP + g.h * 0.9 + 0.12, 0.05); };
const launch = (i) => V(laneX(i) * 1.5, -0.3, FROM_Z);
/** Dónde va la piedra en `u` (0 = sale de detrás del cerro, 1 = llega a la cabeza): sube allá atrás (se ve por encima de la loma), se
 *  acerca ya fuera de cuadro hasta quedar ENCIMA de su Ohara chan y de ahí cae derecho, cada vez más rápido. */
function flight(a, b, u, out) {
  if (u < UP) { const k = u / UP, e = k < 0.5 ? 0 : ((k - 0.5) / 0.5) ** 2 * (3 - 2 * ((k - 0.5) / 0.5)); out.set(a.x + (b.x - a.x) * e, a.y + (APEX - a.y) * (1 - (1 - k) ** 1.3), a.z + (b.z - a.z) * e); }
  else { const k = (u - UP) / (1 - UP); out.set(b.x, APEX - (APEX - b.y) * (0.3 * k + 0.7 * k * k), b.z); }
  return out;
}
/** Qué le pasó con esa piedra: lo dice la sala; mientras no contesta, se adivina (tú: tu botón; los demás: lo último que se supo). */
function guess(v, d, seat) {
  if (d.r) return d.r[seat]; const p = v.players[seat]; if (!alive(p)) return 0;
  const on = seat === me() ? hakiAt(d.at) : p.on; return on ? 1 : 2;
}
function happen(it, r, v, t) {
  const g = guys[it.seat], own = it.seat === me(), loud = own || me() < 0, at = target(it.seat);
  // Con haki: la piedra se hace pedazos en su cabeza.
  if (r === 1) { it.m.visible = false; shatter(at, 10); brillos(at.clone().add(V(0, 0, 0.12)), 14, ["#fff6c4", "#8f6bff", "#ffffff"], { up: 3, spread: 3.2, size: 0.3, life: 0.5 }); smoke(at, 3, 0.6); audio.efecto("clang", loud); g.cara("cat", 0.5); if (loud) pop(at.clone().add(V(0, 0.45, 0)), T("¡CLANG!", "CLANG!"), 1); if (own) navigator.vibrate?.(20); g.pulse = 1; }
  // Sin haki: la aplasta, sale polvo y la piedra rebota a un lado.
  if (r === 2) { it.bounce = t; smoke(V(at.x, 0.2, 0.2), 7, 1.1); brillos(at, 12, ["#ffd23a", "#ffffff"], { up: 2.6, spread: 2.4, size: 0.3, life: 0.6 }); audio.efecto("golpe", loud); g.knock = 1; g.cara("stars", R.ATURDE / 1000 + 0.6); g.anima("panic"); setTimeout(() => !ended && !g.fallen && g.anima("idle"), 900); tags[it.seat]?.t.classList.remove("golpe"); void tags[it.seat]?.t.offsetWidth; tags[it.seat]?.t.classList.add("golpe"); if (loud) pop(at.clone().add(V(0, 0.45, 0)), `−${R.GOLPE}`, 2); if (own) { myStun = Math.max(myStun, it.d.at + R.ATURDE); navigator.vibrate?.(180); } }
}
function shots(t) {
  const v = playing() ? room.view : null, seen = new Set(), stop = paused();
  if (v && v.phase === "play") for (const d of v.shots) {
    const fire = d.at - d.f, k = `${d.id}`;
    if (t >= fire && !fired.has(k) && !stop && t - fire < 400) { fired.add(k); audio.efecto("lanza", true); } // allá atrás, detrás de la loma
    for (let seat = 0; seat < v.players.length; seat++) {
      const p = v.players[seat]; if (!guys[seat] || !p.in) continue; const key = `${d.id}:${seat}`; let q = (t - fire) / d.f; if (d.o != null) q = Math.max(q, d.o); if (q < 0) continue;
      let it = items.get(key); if (!it) { if (!alive(p) && !d.r?.[seat]) continue; it = { d, seat, m: takeRock(), r: null, bounce: 0 }; items.set(key, it); }
      it.d = d; seen.add(key);
      if (it.r === null && t >= d.at && !stop) { it.r = guess(v, d, seat); happen(it, it.r, v, t); }
      else if (it.r !== null && d.r && d.r[seat] !== it.r && d.r[seat] !== 0 && !it.fixed) { it.fixed = true; it.r = d.r[seat]; if (it.r === 2) it.m.visible = true; happen(it, it.r, v, t); } // la sala dijo otra cosa
      const sh = shadows[seat], fall = Math.max(0, (Math.min(1, q) - UP) / (1 - UP));
      if (sh && it.m.visible && !it.bounce && q < 1.02) { sh.visible = true; sh.scale.setScalar(0.3 + fall * 0.8); sh.material.opacity = 0.08 + fall * 0.5; sh.userData.t = t; }
      if (!it.m.visible) continue;
      const b = target(seat);
      if (it.bounce) { const s = (t - it.bounce) / 1000, side = laneX(seat) < 0 ? -1 : 1; it.m.position.set(b.x + side * s * 1.6, Math.max(0.24, b.y + s * 2.6 - s * s * 9), b.z + s * 1.4); it.m.rotation.z -= side * 0.2; if (s > 0.9) { it.m.visible = false; smoke(it.m.position.clone(), 3, 0.7); } continue; }
      flight(launch(seat), b, Math.min(1, q), it.m.position); it.m.rotation.x = t / 110; it.m.rotation.z = t / 170;
    }
  }
  for (const sh of shadows) if (sh.visible && sh.userData.t !== t) sh.visible = false; // ninguna piedra cayendo ahí
  for (const [key, it] of items) if (!seen.has(key)) { dropRock(it.m); items.delete(key); }
}

// ---------- Cada cuadro ----------
let view = null, last = performance.now(); const sky = new THREE.Vector3();
function frameCamera(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pad = shown($("pad")), pnl = shown($("panel"));
  const free = { top: (ended ? 20 : MIRA ? 50 : 66) + (ended ? 0 : 44), bottom: (pnl && !wide ? H - pnl.top + 6 : pad ? H - pad.top + 4 : 8), left: 8, right: wide && pnl ? W - pnl.left + 14 : 8 };
  const n = room.seats.length, w = ended ? guys[(room.places ?? R.places(room.view))[0].seat]?.root.position : null, goal = w ? { x: w.x, y: 1.0, w: 2.6, h: 2.6 } : { x: 0, y: 2.3, w: n >= 3 ? 7 : 4.6, h: 5.4 }; // cámara baja como el original: ellas abajo, la loma y mucho cielo arriba
  if (!view) view = { ...goal, ...free }; const k = 1 - Math.exp(-(calm ? 60 : 5) * dt); for (const [key, val] of Object.entries({ ...goal, ...free })) view[key] += (val - view[key]) * k;
  stage.encuadre({ at: V(view.x, view.y, 0.2), width: view.w, height: view.h, tilt: 0.05 }, view); camera.updateMatrixWorld();
  sky.set(0, 1, 0.5).unproject(camera).sub(camera.position); APEX = Math.max(7.5, camera.position.y + (sky.y * (0.05 - camera.position.z)) / sky.z + 1.2); // la piedra sale de cuadro arriba
  const gap = n > 1 ? laneX(1) - laneX(0) : 1.5, colW = Math.min(150, project(V(gap, 0, 0))[0] - project(V(0, 0, 0))[0] - 8);
  tags.forEach((g, i) => { const [x, y] = project(V(laneX(i), TOP - 0.02, 0.62)); g.t.style.setProperty("--w", `${colW}px`); g.t.style.setProperty("--at", `translate(${x - colW / 2}px,${y + 2}px)`); /* a sus pies: arriba de la cabeza va la piedra */ g.t.hidden = ended; });
}
function script() {
  const v = playing() ? room.view : null; if (!v || ended) return; const t = now(), own = v.players[me()];
  const heat = v.heat ? T(`Desempate ${v.heat}`, `Tiebreak ${v.heat}`) : "";
  if (paused()) { say(T("Pausa", "Paused"), heat); $("pad").classList.add("no"); return; }
  if (v.phase === "intro" || v.phase === "empate") {
    const left = Math.ceil((v.until - t) / 1000);
    say(v.phase === "empate" ? tied(v) : T("Ponte dura justo cuando te caiga la piedra", "Harden right as the rock lands on you"), heat);
    if (left !== countdown && left <= 3 && left > 0) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left;
  }
  if (v.phase === "play") {
    const waitLeft = Math.ceil((v.wait - t) / 1000), standing = v.players.filter(alive).length, gone = Math.max(0, t - v.at), sec = Math.floor(gone / 1000);
    if (waitLeft > 0 && waitLeft !== countdown) { big(String(waitLeft), 0.9); audio.efecto("cuenta"); } countdown = waitLeft;
    const clock = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`, left = T(`Quedan ${standing}`, `${standing} left`);
    say(!own ? (v.heat ? T("¡Desempate!", "Tiebreak!") : T("¡Ahí vienen!", "Here they come!")) : !own.in ? T("Mirando el desempate…", "Watching the tiebreak…") : !alive(own) ? T("Fuera · mirando", "Out · watching") : t < myStun ? T("¡Auch!", "Ouch!") : T("¡Haki en el último segundo!", "Haki at the last second!"), heat ? `${heat}\n${left}` : `${left}\n${clock}`, alive(own) && t >= myStun);
    // Un cambio que se perdió en el camino: se vuelve a mandar cómo estás.
    if (alive(own) && own.on !== myOn && Date.now() - lastSend > 600 && canHaki(v)) { lastSend = Date.now(); const at = now(); myHist.push([at, myOn]); sala.jugada({ h: myOn ? 1 : 0, t: at }); }
  }
  if (v.phase === "fin") say(T("¡Se acabó!", "That's it!"), heat);
  $("pad").classList.toggle("no", !canHaki(v));
}
function tied(v) {
  const names = v.players.flatMap((p, i) => (p.in ? [i === me() ? T("tú", "you") : room.seats[i].name] : [])), last = names.pop();
  return T(`Otra vez: ${names.join(", ")} y ${last}`, `Again: ${names.join(", ")} and ${last}`);
}
function move(dt, t) {
  const v = playing() ? room.view : null;
  guys.forEach((g, i) => {
    const p = v?.players[i], on = Boolean(v && v.phase === "play" && alive(p) && (i === me() ? myOn : p.on) && !paused());
    if (i !== me() || !v || v.phase === "play") armor(g, on && !ended);
    g.pulse = Math.max(0, g.pulse - dt * 4); g.knock = Math.max(0, g.knock - dt * 2.5);
    const s = SIZE * (1 + (g.duro ? 0.06 : 0) + g.pulse * 0.05); g.root.scale.set(s * (1 - g.pulse * 0.04 + g.knock * 0.12), s * (1 - g.knock * 0.28), s * (1 - g.pulse * 0.04 + g.knock * 0.12)); // la bala le cae encima: se aplasta
    g.root.position.x = laneX(i); g.root.position.z = 0;
    g.root.rotation.x += ((g.fallen ? -0.35 : 0) - g.root.rotation.x) * Math.min(1, dt * 10);
    g.root.rotation.y = g.knock ? Math.sin(t / 60) * 0.2 * g.knock : g.root.rotation.y * 0.8;
    HAKI_MAT.emissive.setRGB(0.05 + Math.sin(t / 140) * 0.02, 0.02, 0.12 + Math.sin(t / 140) * 0.04); for (const f of faces.values()) f.emissive.copy(HAKI_MAT.emissive);
  });
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew) return; const t = now();
  script(); frameCamera(dt); steer(); move(dt, t); for (const g of guys) g.update(dt);
  shots(t); moveSmoke(dt); moveBits(dt); paint(t); stage.pintar(dt);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
function setMute(off) { $("mute").classList.toggle("off", off); $("mute").setAttribute("aria-pressed", String(off)); audio.callar(off); }
setMute(OBS ? !HASH.has("s") : store.get("ohara-juegos-mudo") === "1"); if (OBS && HASH.has("s")) audio.abrir();
$("mute").addEventListener("click", () => { const off = !$("mute").classList.contains("off"); store.set("ohara-juegos-mudo", off ? "1" : ""); setMute(off); audio.abrir(); }); addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);

/** En este aparato, sin internet: las mismas reglas y tres que juegan solos (cada uno con su puntería). */
function demo() {
  const n = 4, own = HASH.has("ver") ? -1 : 0, level = Number(HASH.get("d")) || 2, m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [30, 15, 10, 5], prizes: [] }, seats: ["@tu", "@roy", "@ana", "@beto"].map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  const s = R.create(n, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Date.now() + 300, { level }), send = () => { m.status = s.over ? "done" : "playing"; m.view = JSON.parse(JSON.stringify(R.view(s))); m.places = R.places(s); estado({ ...m }); };
  // Antes de cada piedra: cuándo se pone dura (`lead` ms antes, ± `err`) y cuánto después se la quita.
  const aim = [{ lead: 150, err: 70 }, { lead: 180, err: 90 }, { lead: 240, err: 140 }, { lead: 320, err: 200 }], plan = new Map();
  sala = { jugada: (d) => { if (R.move(s, own, d, Date.now())) send(); }, ahora: () => Date.now(), salir() {} };
  setInterval(() => {
    const t = Date.now(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; }
    if (s.phase === "play") s.players.forEach((p, i) => {
      if ((i === own && !HASH.has("solo")) || !p.in || p.out !== null || t < p.stun) return;
      for (const d of s.shots) { const key = `${d.id}:${i}`; if (!plan.has(key)) { const a = aim[i]; plan.set(key, { on: d.at - a.lead + (Math.random() - 0.5) * 2 * a.err, off: d.at + 60 + Math.random() * 90 }); } }
      const want = s.shots.some((d) => { const x = plan.get(`${d.id}:${i}`); return Boolean(x) && t >= x.on && t < x.off; });
      if (want !== p.on) any = R.move(s, i, { h: want ? 1 : 0, t }, t) || any;
    });
    if (any) send();
  }, 30);
  setInterval(() => !s.over && send(), 500); // la vida se ve bajar aunque nadie se mueva
  estado(m); send();
}
(async () => {
  try {
    progress(20); field(); const c = await cargar(stage.grad); progress(80); c.listo(stage.renderer);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: (what) => { if (what === "no-existe") { OBS ? tell("done") : stop(T("Esta mesa ya no existe. Vuelve a entrar desde Ohara.", "This table is gone. Open it again from Ohara.")); } else if (what === "movido") stop(T("Abriste el juego en otra pestaña o teléfono. Sigue ahí.", "You opened the game in another tab or phone. Keep playing there.")); else if (what === "ocupado") stop(T("Este lugar ya lo tiene otro teléfono. Cada link es para una sola persona: pídele el tuyo a Ohara.", "Another phone already has this spot. Each link is for one person: ask Ohara for yours.")); else if (what === "libre") stop(T("Ohara liberó este lugar. Si es el tuyo, vuelve a abrir tu link.", "Ohara freed this spot. If it’s yours, open your link again.")); else if (what === "viejo") stop(T("Este link ya no sirve. Pídele a Ohara uno nuevo.", "This link no longer works. Ask Ohara for a new one.")); else { $("net").hidden = !what; $("net").textContent = T("Sin internet, reconectando…", "Offline, reconnecting…"); } } }); if (!sala) return; now = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__haki = { get room() { return room; }, get guys() { return guys; }, stage, hold, release };
