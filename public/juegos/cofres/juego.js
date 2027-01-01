// Los dos cofres. Ohara chan atiende; un cofre trae la llave. El cuarto y su luz vienen de Blender.
// Fuentes de los modelos: carpeta aparte «ohara-juego-prototipo» (blender/*.py). Reglas y servidor: lib/chests/ (AGENTS.md).
//   index.html#c=CÓDIGO  jugar una partida: el servidor decide dónde está la llave DESPUÉS de elegir
//   index.html#ver=ID    Studio: verla en vivo o repetida (solo ADMIN: lee /api/admin/juegos)
//     …&obs=TOKEN[&s=1][&q=1]  dentro del overlay de OBS: sin botones, con sonido (s), y si la persona se va deja su lugar (q)
//   index.html#prueba=1&m=nueva|primera[&d=0–4]  sin guardar nada (para que el dueño la vea; d = dificultad)
// Dificultad (dueño 2026-12-26, lib/chests/rules.ts `chestShuffle`): 0 = clásico, 2 cofres 50/50 (la llave se sortea DESPUÉS de elegir).
// 1–4 = 3 o 4 cofres: la llave entra en uno, se revuelven y hay que seguirla. El servidor da los cambios de cada ronda (op deal).
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { insiste, archivo } from "../motor/carga.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as audio from "./audio.js";
import { loadChan } from "./chan.js";
import { botonera } from "../motor/botonera.js";
import { acuesta } from "../motor/acostado.js";
import { crearEntrada, paso } from "../motor/entrada.js";

// ---------- Reglas ----------
// Infinito y a la primera: cada cofre con llave cuenta 1; el primero vacío termina la partida. Gana quien abra más cofres.
const dice = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const Q = new URLSearchParams(location.hash.slice(1)), CODE = Q.get("c"), WATCH = Q.get("ver"), DEMO = !CODE && !WATCH, OBS = WATCH && Q.get("obs");
/** Al overlay (components/live-overlay/scenes/Chests.tsx): "ready" = ya se ve; "done" = terminó. */
const tell = (cofres) => { if (OBS) parent.postMessage({ cofres }, location.origin); };
if (DEMO && !Q.has("prueba")) location.replace("/juegos");
const chosen = /(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] ?? (navigator.language?.toLowerCase().startsWith("es") ? "es" : "en"), EN = CODE && chosen === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
if (WATCH || DEMO) document.documentElement.classList.add("ver"); if (OBS) document.documentElement.classList.add("obs");
const ask = async (url, body) => { const r = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true } : { cache: "no-store" }), j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || T("Algo falló", "Something went wrong")), { status: r.status }); return j; };
const server = (op, more) => ask("/api/cofres", { op, code: CODE, ...more }), sleep = (ms) => new Promise((f) => setTimeout(f, ms));
/** Quién decide: el servidor, DESPUÉS de elegir (el teléfono nunca sabe antes dónde está la llave). Sin internet, insiste con la MISMA ronda: si ya se había guardado, contesta lo que salió. */
let forced = null;
/** Lo mismo que `chestShuffle` de lib/chests/rules.ts, solo para la prueba (en una partida de verdad los cambios los da el servidor). */
const SHUFFLE = { 1: [3, 1 / 2, 620, 0.95, 320, () => 0], 2: [4, 1, 520, 0.93, 220, (r) => (r < 4 ? 0 : Math.min(0.35, 0.07 * (r - 3)))], 3: [7, 5 / 4, 380, 0.91, 140, (r) => Math.min(0.6, 0.15 + 0.08 * (r - 1))] };
const countOf = (lv) => (lv ? (lv <= 2 ? 3 : 4) : 2);
/** Extremo: igual que `extremeShuffle` de lib/chests/rules.ts (2 · 3 · 3 · 4 cambios de 240 ms, todos dobles, sin deshacer el anterior). */
function extremo(n) {
  const start = dice(4), swaps = [], junta = (m) => m.map(String).sort().join("|"); let at = start, undo = "";
  for (let left = [2, 3, 3, 4][Math.min(n, 4) - 1]; left > 0; left--) { let s; do { const free = [0, 1, 2, 3]; s = Array.from({ length: Math.random() < 0.7 ? 4 : 3 }, () => free.splice(dice(free.length), 1)[0]); } while (!s.includes(at) || junta(movesOf(s)) === undo); swaps.push(s); undo = junta(movesOf(s).map(([a, b]) => [b, a])); at = movesOf(s).find(([from]) => from === at)[1]; }
  return { start, swaps, dur: Math.round(Math.max(110, 240 * 0.92 ** (n - 1))) };
}
function demoDeal(lv, n) {
  if (lv === 4) return extremo(n);
  const [sw, per, ms, f, min, combo] = SHUFFLE[lv], c = countOf(lv), many = Math.min(30, sw + Math.floor((n - 1) * per)), p = combo(n), swaps = [];
  for (let k = 0; k < many; k++) { const a = dice(c); let b = dice(c - 1); if (b >= a) b++; if (Math.random() >= p) { swaps.push([a, b]); continue; } const rest = [...Array(c).keys()].filter((i) => i !== a && i !== b), x = rest[dice(rest.length)]; swaps.push(c === 4 && Math.random() < 0.7 ? [a, b, x, rest.find((i) => i !== x)] : [a, b, x]); }
  return { start: dice(c), swaps, dur: Math.round(Math.max(min, ms * f ** (n - 1))) };
}
/** Igual que `chestMoves` de lib/chests/rules.ts: [a,b] se cambian · [a,b,c,d] dos parejas a la vez · [a,b,c] rotan. */
const movesOf = (s) => (s.length === 3 ? [[s[0], s[1]], [s[1], s[2]], [s[2], s[0]]] : s.length === 4 ? [[s[0], s[1]], [s[1], s[0]], [s[2], s[3]], [s[3], s[2]]] : [[s[0], s[1]], [s[1], s[0]]]);
const keyAt = (d) => d.swaps.reduce((at, s) => movesOf(s).find(([from]) => from === at)?.[1] ?? at, d.start);
async function judge(i, n, thinking) {
  if (DEMO) return { i, side: deal ? keyAt(deal) : forced ?? dice(2), wait: thinking, ...(deal ?? {}) };
  for (;;) { try { return (await server("pick", { round: n, i, wait: thinking })).pick; } catch (e) { if (e.status && e.status < 500 && e.status !== 429) throw e; say(T("Se fue el internet. Espérame…", "No internet. Hold on…")); await sleep(e.status === 429 ? 6000 : 1500); } }
}

const $ = (id) => document.getElementById(id), calm = matchMedia("(prefers-reduced-motion: reduce)").matches, V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (t) => { t = clamp(t); return t * t * (3 - 2 * t); }, ease = (k, dt) => 1 - Math.exp(-k * dt);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin guardar */ } } };
const TOP = 1.115, CX = 0.74, CZ = 0.02, HINGE = [0.5, -0.39], HOOK = (i) => V((i - 2) * 0.54, 4.04, -0.88), FLOORDARK = 0.34, OPEN = 1.5, BACK = 0.55; // la tapa abre casi derecha y ella da un paso atrás: así nunca se atraviesan (medido con los dos modelos)

const renderer = new THREE.WebGLRenderer({ canvas: $("c"), antialias: true, powerPreference: "high-performance" }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 60);
let dpr = OBS ? 2 : clamp(devicePixelRatio || 1, 1, 2.5), tall = true;
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; tall = camera.aspect < 0.8; const bajo = !OBS && h <= 480 && w > h, half = Math.tan(((OBS ? 17.5 : bajo ? 17 : 25) * Math.PI) / 180); /* acostado en el teléfono, más cerca: los cofres se ven grandes */ camera.fov = (2 * Math.atan(Math.max(half, 0.226 / camera.aspect)) * 180) / Math.PI; camera.setViewOffset(w, h, 0, h * (OBS ? 0.03 : bajo ? 0.1 : tall ? 0.052 : 0.09), w, h); camera.updateProjectionMatrix(); }
let sized = false; addEventListener("resize", () => (sized = true)); resize(); // cambiar el tamaño borra el lienzo: se hace justo antes de dibujar (si no, parpadea)

// ---------- Brillos y humo ----------
const PN = 260, bits = Array.from({ length: PN }, () => ({ life: 0 })), pPos = new Float32Array(PN * 3).fill(-99), pCol = new Float32Array(PN * 3), pInfo = new Float32Array(PN * 3), pGeo = new THREE.BufferGeometry(), pU = { uScale: { value: 1 } }; let pNext = 0;
pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute("aCol", new THREE.BufferAttribute(pCol, 3)); pGeo.setAttribute("aInfo", new THREE.BufferAttribute(pInfo, 3));
const cloud = new THREE.Points(pGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: pU, vertexShader: "attribute vec3 aCol,aInfo;uniform float uScale;varying vec3 c,k;void main(){c=aCol;k=aInfo;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=aInfo.x*uScale/max(.5,-p.z);}", fragmentShader: "varying vec3 c,k;void main(){vec2 p=(gl_PointCoord-.5)*2.;float r=length(p),a;if(k.z>.5){a=max(0.,1.-r)*max(0.,1.-r)*.7+max(0.,1.-abs(p.x*p.y)*26.-r*.75);}else a=smoothstep(1.,.15,r)*.5;gl_FragColor=vec4(c,clamp(a,0.,1.)*k.y);\n#include <colorspace_fragment>\n}" })); cloud.frustumCulled = false; cloud.renderOrder = 9; scene.add(cloud);
function burst(at, n, color, { star = 1, up = 3, spread = 2, size = 0.22, life = 0.8, grav = 5 } = {}) { const c = new THREE.Color(color); if (calm) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) { const p = bits[(pNext = (pNext + 1) % PN)], q = life * (0.6 + Math.random() * 0.7); Object.assign(p, { x: at.x + (Math.random() - 0.5) * 0.3, y: at.y, z: at.z + (Math.random() - 0.5) * 0.3, vx: (Math.random() - 0.5) * 2 * spread, vy: up * (0.3 + Math.random()), vz: (Math.random() - 0.3) * spread, life: q, all: q, size: size * (0.5 + Math.random()), star, grav }); c.toArray(pCol, pNext * 3); } pGeo.attributes.aCol.needsUpdate = true; }
function moveBits(dt) { pU.uScale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360)); bits.forEach((p, i) => { if (p.life > 0) { p.life -= dt; p.vy -= p.grav * dt; const f = p.star ? 1 : Math.exp(-3 * dt); p.vx *= f; p.vz *= f; if (!p.star) p.vy *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; } const q = p.life > 0 ? p.life / p.all : 0; pPos.set(q ? [p.x, p.y, p.z] : [0, -99, 0], i * 3); pInfo.set([(p.size || 0) * (p.star ? 1 : 2.2 - q), q > 0.7 ? 1 : q / 0.7, p.star || 0], i * 3); }); pGeo.attributes.position.needsUpdate = pGeo.attributes.aInfo.needsUpdate = true; }

// ---------- Oro (la llave) ----------
const goldMap = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"), r = g.createRadialGradient(100, 82, 6, 128, 128, 132); for (const [s, k] of [[0, "#fff7cf"], [0.16, "#ffe08a"], [0.42, "#f6b32c"], [0.7, "#c4760f"], [0.88, "#7c3f07"], [1, "#d98d2a"]]) r.addColorStop(s, k); g.fillStyle = r; g.fillRect(0, 0, 256, 256); const b = g.createLinearGradient(0, 178, 0, 226); b.addColorStop(0, "#ffb84a00"); b.addColorStop(0.5, "#ffc765b0"); b.addColorStop(1, "#ffb84a00"); g.fillStyle = b; g.beginPath(); g.ellipse(138, 202, 74, 22, -0.12, 0, 7); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const gold = new THREE.MeshMatcapMaterial({ matcap: goldMap }), put = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute("uv"); return q.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z); }, bar = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const keyGeo = mergeGeometries([put(new THREE.TorusGeometry(0.15, 0.034, 12, 32), 0, 0.2), ...[-1, 1].map((s) => put(new THREE.CylinderGeometry(0.02, 0.02, 0.27, 10), 0, 0.2, 0, 0, 0, (s * Math.PI) / 4)), put(new THREE.TorusGeometry(0.045, 0.02, 8, 20), 0, 0.035, 0, Math.PI / 2), put(new THREE.CylinderGeometry(0.03, 0.03, 0.44, 14), 0, -0.2), put(new THREE.SphereGeometry(0.042, 14, 10), 0, -0.42), put(bar(0.15, 0.05, 0.045), 0.085, -0.37), put(bar(0.11, 0.05, 0.045), 0.07, -0.27), put(bar(0.04, 0.09, 0.045), 0.145, -0.38)]);

// ---------- Estado ----------
let level = 0, deal = null, mixAt = 0, K = 1, HOME = [-CX, CX];
let chan, room = [], chests = [], hooks = [], key, rays, blobs = [], sky, dust, lamps = [], hemi, sun, pays = null /* [por cofre, máximo] */, mode = "load", time = 0, round = 0, keys = 0, side = 0, thought = 0, log = [], replay = null, live = false, owner = "", rest = 0, pick = -1, t = 0, was = 0, beat = 0, dim = 0, back = 0, over = -1, mood = "open", act = "idle", actLeft = 0, muted = OBS ? !Q.has("s") : false;
let best = Math.max(0, parseInt(store.get("ohara-cofres-mejor") ?? 0, 10) || 0); const noun = (n) => (n === 1 ? T("cofre", "chest") : T("cofres", "chests")), many = (n) => `${n} ${noun(n)}`, won = (list) => list.filter((m) => m.i === m.side).length; const eye = V(0, 2.95, 7.5), look = V(0, 2.35, -0.3), goEye = eye.clone(), goLook = look.clone(), gaze = { x: 0, y: 0, tx: 0, ty: 0 };
const wait = []; const later = (s, f) => wait.push([s, f]);
const say = (text) => { if ($("say").textContent === text) return; $("say").textContent = text; $("say").classList.remove("pop"); void $("say").offsetWidth; $("say").classList.add("pop"); };
const does = (a, m, s = 2) => { act = a; mood = m; actLeft = s; };
/** El botón grande y, si se pasa, el segundo. Sin texto = se esconden (mientras juegas). */
let goDo = null, againDo = null; const button = (text, run, text2, run2) => { goDo = run; againDo = run2; $("panel").classList.toggle("busy", !text); $("go").hidden = !text; $("go").textContent = text ?? ""; $("again").hidden = !text2; $("again").textContent = text2 ?? ""; };
const tally = (pop = true) => { const e = $("purse"); $("num").textContent = keys; $("unit").textContent = noun(keys); $("rec").textContent = owner ? `@${owner}` : `Récord: ${best}`; e.classList.remove("bump"); void e.offsetWidth; if (keys && pop) e.classList.add("bump"); };
function big(text) { const e = $("big"); e.textContent = text; e.hidden = false; e.classList.remove("show"); void e.offsetWidth; e.classList.add("show"); setTimeout(() => (e.hidden = true), 2600); }
const dealt = () => { key.visible = rays.visible = false; $("tap").hidden = true; for (const c of chests) c.light = 0; };
// ---------- La entrada ----------
/** Una vez, antes de la primera partida: la tienda con el nombre · Ohara chan · una ronda de muestra (la llave entra, se revuelven y se abre el bueno). No es
 *  parte de la partida: el servidor no se entera y nadie elige nada. */
const entra = crearEntrada(), TOMA = { ella: 1800, juego: 3500 }; let vista = false, cineU = -1, abreAt = 0;
function abre() {
  mode = "cine"; cineU = 0; abreAt = level ? Infinity : TOMA.juego + 1000; say(""); does("wave", "happy", 3); entra.abre(T("Saltar", "Skip"), WATCH ? null : cierra);
}
function cierra() { if (cineU < 0) return; cineU = -1; entra.fuera(); for (const c of chests) { c.shake = 0; c.want = 0; } deal = null; mode = "deal"; say(live ? `Partida de @${owner}` : T("¡Va! Mucha suerte.", "Here we go! Good luck.")); next(); }
function cine(dt) {
  cineU += dt * 1000; const u = cineU, k = calm ? 0.5 : paso(u, 0, TOMA.ella);
  entra.pinta(u, { cine: TOMA.juego, titulo: { de: 200, a: TOMA.ella - 100, chico: level ? T("Sigue la llave en", "Follow the key in") : T("¿Dónde está la llave?", "Where’s the key?"), grande: level ? T("Los cofres", "The Chests") : T("Los dos cofres", "Two Chests") }, fichas: [{ de: TOMA.ella + 120, a: TOMA.juego - 60, chico: T("Guarda la llave", "Keeper of the key"), grande: "Ohara chan" }] });
  if (u < TOMA.ella) { eye.set(1.5 - k * 1.5, 3.9 - k * 0.7, 10.4 - k * 2.4); look.set(0, 2.2, -0.3); }
  else if (u < TOMA.juego) { const q = calm ? 0.5 : (u - TOMA.ella) / (TOMA.juego - TOMA.ella); eye.set(0.5 - q * 0.4, 3, 3.5 - q * 0.5); look.set(0, 2.62, -1.45); }
  if (entra.pasa("ella", u, TOMA.ella)) { audio.sfx("rare"); does("cheer", "wink", 1.7); }
  if (entra.pasa("juego", u, TOMA.juego)) { entra.destello("#fff", 0.6); eye.set(0, 2.95, 7.5); look.set(0, 2.35, -0.3); if (level) show({ start: 1, swaps: [[1, 0], [0, 2]], dur: 480 }); else { say(T("Uno trae la llave y el otro está vacío", "One has the key, the other is empty")); does("chin", "cat", 1); for (const c of chests) c.shake = 0.5; audio.sfx("tick", 0.5); } }
  if (mode === "cine2" && abreAt === Infinity) abreAt = u + 350;
  if (u > abreAt) {
    const c = level ? chests[keyAt(deal)] : chests[1], q = (u - abreAt) / 1000, up = soft(q / 0.5);
    if (entra.pasa("abre", u, abreAt)) { for (const o of chests) o.shake = 0; c.want = 1; c.light = 1; key.visible = true; audio.sfx("creak"); audio.sfx("rare"); does("cheer", "stars", 1.8); say(level ? T("¡Aquí quedó! Síguela con la mirada.", "Here it is! Keep your eyes on it.") : T("¡La llave! Con un cofre vacío se acaba.", "The key! One empty chest and it’s over.")); burst(V(c.x, TOP + 0.5 * K, CZ), 30, "#ffd36b", { up: 4, spread: 2 }); }
    key.position.set(c.x, TOP + lerp(0.25, 1.3, up) * (0.4 + 0.6 * K), CZ + 0.2); key.rotation.y = q * 4; key.scale.setScalar(Math.max(0.001, 1.6 * up * (0.4 + 0.6 * K))); rays.visible = true; rays.position.copy(key.position); rays.position.z -= 0.12; rays.material.uniforms.k.value = up;
    if (q > 1.9) cierra();
  }
}
const hang = () => hooks.forEach((h, i) => { h.visible = keys > 0 && i <= (keys - 1) % 5; h.userData.t = 9; });
/** Pone la partida como iba después de `n` cofres (seguir una a medias o alcanzar a quien ya va jugando). */
function jump(list, n) { round = n; keys = won(list.slice(0, n)); hang(); tally(false); }
function idle() {
  mode = "idle"; replay = null; round = keys = 0; pick = -1; dealt(); hang(); tally(false); $("res").hidden = $("rep").hidden = true; $("how").hidden = !!WATCH;
  if (log.length && !DEMO) { jump(log, log.length); button(T("Seguir jugando", "Keep playing"), begin); say(T(`Llevas ${many(keys)}. ¿Seguimos?`, `You’re at ${many(keys)}. Shall we go on?`)); return; }
  button(T("Jugar", "Play"), begin); say(level ? T(`La llave entra en un cofre y los ${chests.length} se revuelven. ¿La sigues?`, `The key goes into a chest and all ${chests.length} get shuffled. Can you follow it?`) : T("Uno de los dos cofres trae la llave. ¿Cuántos cofres aguantas?", "One of the two chests has the key. How many can you open?"));
}
/** El servidor dice si se puede: los juegos solo se juegan durante el live. */
async function begin() {
  const label = $("go").textContent; if (CODE) { button(null); try { const r = await server("start"); if (Number.isInteger(r.level) && r.level !== level) return location.reload(); } catch (e) { button(label, begin); return say(e.status ? e.message : T("Sin internet. Intenta otra vez.", "No internet. Try again.")); } }
  play();
}
/** Empieza (o sigue) una partida. Con `list` (lo que se guardó) la repite igual; `now` = la persona la está jugando. */
function play(list = null, now = false) {
  wait.length = 0; const resume = !list && !DEMO ? log.length : 0; idle(); replay = list; live = now; if (!list && DEMO) log = []; jump(log, resume);
  $("rep").hidden = !list; $("rep").textContent = now ? "En vivo" : WATCH ? "Repetición" : T("Repetición · Salir", "Replay · Exit"); $("rep").disabled = !!WATCH; $("rep").classList.toggle("on", now); button(null); $("how").hidden = true;
  say(now ? `Partida de @${owner}` : list ? (WATCH ? `Así jugó @${owner}` : T("Así fue tu partida.", "This was your game.")) : T("¡Va! Mucha suerte.", "Here we go! Good luck.")); does("cheer", "happy", 1.6); audio.sfx("rare"); const primera = !vista && !round && (!list || (now && !list.length)); vista = true; if (primera) return abre(); mode = "deal"; later(0.7, next);
}
function next() {
  if (live && !OBS && replay.length > round + 1) jump(replay, replay.length - 1); // en Studio, si va atrasado alcanza a quien juega; en el stream salen TODAS las rondas
  round++; mode = "deal"; pick = over = -1; t = 0; deal = null; dealt(); const hue = HUES[(round - 1) % HUES.length], used = chests.some((c) => c.want || c.hue !== hue || c.open > 0.05); if (keys && keys % 5 === 0) hooks.forEach((h) => { if (h.visible) { h.visible = false; burst(h.position, 5, "#ffe9a6", { up: 1.4, spread: 1, size: 0.16 }); } });
  chests.forEach((c, i) => { c.want = 0; later(i * 0.1, () => { if (used) { burst(V(c.x, TOP + 0.4, CZ), 12, "#cbb79a", { star: 0, up: 1, spread: 1.5, size: 0.7, grav: -0.4 }); if (!i) audio.sfx("poof"); } c.gone = true; }); later(0.42 + i * 0.16, () => { c.hue = hue; c.u.uHue.value = c.hue; c.gone = false; c.drop = 0; c.open = c.v = 0; c.x = HOME[i]; c.dz = 0; }); });
  later(0.83 + chests.length * 0.16, () => (level ? shuffle() : ask2pick()));
}
/** Cofres revueltos: los cambios de esta ronda. Repetición = los del registro; en vivo espera a que la persona juegue la ronda. */
async function shuffle() {
  const n = round;
  if (replay) { const m = replay[n - 1]; if (!m) { mode = "await"; if (live) say(`@${owner} está viendo dónde queda la llave…`); else finish(); return; } return show(m); }
  if (DEMO) return show(demoDeal(level, n));
  for (;;) { try { const r = await server("deal", { round: n }); if (round === n) show(r.deal); return; } catch (e) { if (e.status && e.status < 500 && e.status !== 429) { mode = "stop"; say(e.message); return button(T("Recargar", "Reload"), () => location.reload()); } say(T("Se fue el internet. Espérame…", "No internet. Hold on…")); await sleep(e.status === 429 ? 6000 : 1500); } }
}
/** Enseña en qué cofre entra la llave y luego los revuelve (mode "show" → "mix" → pick). */
function show(d) {
  deal = { start: d.start, swaps: d.swaps.map((x) => [...x]), dur: d.dur }; mode = "show"; mixAt = 0; t = 0;
  const c = chests[deal.start]; c.want = 1; c.light = 0.6; key.visible = true; key.scale.setScalar(0.001); say(T("¡Mira bien dónde queda la llave!", "Watch where the key goes!")); does("cheer", "happy", 1.4); audio.sfx("creak");
}
function mixing(dt) {
  t += dt; const c0 = chests[deal.start];
  if (mode === "show") {
    const up = soft(t / 0.45), down = soft((t - 1.05) / 0.4); key.position.set(c0.x, TOP + (lerp(0.15, 0.95, up) - down * 0.85) * K, CZ + 0.1); key.rotation.y = t * 2.4; key.scale.setScalar(Math.max(0.001, 1.1 * K * up * (1 - down * 0.7)));
    if (t > 1.45 && c0.want) { c0.want = 0; c0.light = 0; audio.sfx("thud"); }
    if (t > 1.5) { key.visible = false; mode = "mix"; t = 0; mixAt = 0; say(round > 1 ? T(`¡Nivel ${round}! Más rápido`, `Level ${round}! Faster`) : T("¡Ahí van!", "Here they go!")); }
    return;
  }
  const dur = deal.dur / 1000, step = deal.swaps[mixAt];
  if (!step) { mode = cineU >= 0 ? "cine2" : "pickwait"; t = 0; return; }
  // Cada cofre que se mueve va de su lugar al nuevo; el que va a la derecha pasa por delante y el que va a la izquierda por detrás, más
  // lejos mientras más recorre: así dos que se cruzan (dos parejas o tres que rotan) nunca se atraviesan.
  const moves = movesOf(step).map(([from, to]) => [chests[from], from, to]), q = soft(Math.min(1, t / dur)), arc = Math.sin(q * Math.PI);
  for (const [c, from, to] of moves) { c.x = lerp(HOME[from], HOME[to], q); c.dz = Math.sign(to - from) * arc * (0.15 + 0.4 * Math.abs(to - from)) * (to > from ? 1 : 0.85) * K; }
  if (t === dt) audio.sfx("step", moves.length > 2 ? 0.85 : 0.6);
  if (t >= dur) { for (const [c, , to] of moves) { c.x = HOME[to]; c.dz = 0; chests[to] = c; } t = 0; mixAt++; }
}
function ask2pick() {
  { mode = "pick"; thought = rest = 0; if (!replay) say(level ? T("¿Dónde quedó la llave?", "Where did the key end up?") : [T("Toca un cofre. Uno trae la llave.", "Tap a chest. One has the key."), T("Otros dos. ¿Cuál abres?", "Two more. Which one?"), T("¿Izquierda o derecha?", "Left or right?"), T("Piénsale bien. ¿Cuál abres?", "Think it over. Which one?")][round < 2 ? 0 : 1 + (round % 3)]); else if (live && !replay[round - 1]) say(`@${owner} está pensando…`); does("chin", "cat", 1.8); }
}
function open(i) {
  if (mode !== "pick") return; const old = replay?.[round - 1], thinking = Math.round(thought * 10) / 10, n = round;
  mode = "open"; pick = i; side = old ? old.side : null; t = was = 0; beat = 0; over = -1; say(T("A ver, a ver…", "Let’s see…")); does("chin", "open", 9); audio.sfx("step", 1); if (old) return;
  judge(i, n, thinking).then((m) => { if (mode !== "open" || round !== n) return; log.push(m); pick = m.i; side = m.side; }).catch((e) => { mode = "stop"; for (const c of chests) c.shake = 0; does("panic", "ouch", 2); say(e.message); button(T("Recargar", "Reload"), () => location.reload()); });
}
/** En la repetición, la mano la pone el registro: espera lo mismo que pensó la persona (máx. 3 s) y toca el mismo cofre. En vivo, toca en cuanto llega. */
function ghost() { const m = replay[round - 1]; if (!m) { if (!live) finish(); return; } rest ||= live ? Math.max(0.9, thought + 0.75) : clamp(m.wait, 0.9, 3); const w = rest; if (thought > w - 0.7) { over = m.i; const r = $("p" + m.i).getBoundingClientRect(); $("tap").style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px`; $("tap").hidden = false; } if (thought >= w) { $("tap").hidden = true; open(m.i); } }
function finish(quiet = false) {
  mode = "over"; const record = DEMO && !replay && keys > best; if (record) { best = keys; store.set("ohara-cofres-mejor", String(best)); }
  dealt(); tally(false); $("res").hidden = false; $("pts").textContent = keys; $("det").textContent = `${noun(keys)}${DEMO ? ` · ${record ? "¡Nuevo récord!" : `Tu récord: ${best}`}` : WATCH ? ` · @${owner}` : ""}`; $("rep").hidden = true; $("how").hidden = true; const see = [T("Ver repetición", "Watch the replay"), () => play(log)], tuyos = CODE && pays ? Math.min(keys * pays[0], pays[1]) : 0; if (tuyos) $("det").append(document.createElement("br"), T(`+${tuyos} Berries ya en tu saldo`, `+${tuyos} Berries added to your balance`));
  if (DEMO) button("Jugar otra vez", () => play(), ...(log.length ? see : [])); else if (WATCH) button(...see); else button(T("Mis partidas", "My games"), () => (location.href = "/juegos"), ...see);
  if (record || (!DEMO && !replay && !quiet && keys >= 5)) { say(record ? "¡Tu mejor partida!" : T(`¡${many(keys)}! Tu marcador ya quedó guardado.`, `${many(keys)}! Your score is saved.`)); does("dance", "stars", 5); audio.sfx("win"); party(6); }
  else { say(DEMO ? (keys ? "¡Bien jugado! ¿Otra?" : "Hoy no quiso salir. ¿Otra?") : WATCH ? `@${owner} abrió ${many(keys)}.` : keys ? T("¡Bien jugado! Tu marcador ya quedó guardado.", "Well played! Your score is saved.") : T("Hoy no quiso salir la llave.", "The key didn’t show up today.")); does(keys ? "wave" : "idle", keys ? "happy" : "cry", 3); }
  replay = null; live = false; if (OBS) later(6, () => tell("done"));
}
const party = (n) => { for (let i = 0; i < n; i++) later(i * 0.28, () => burst(V((Math.random() - 0.5) * 3, 3 + Math.random() * 1.4, 0.3), 18, ["#ffd36b", "#ff6b6b", "#7fd0ff", "#ffffff"][i % 4], { up: 1.5, spread: 2.6, size: 0.26, grav: 3 })); };
const at1 = (x) => t >= x && was < x, REVEAL = 1.75;
function opening(dt) {
  was = t; t += dt; if (side === null && t > REVEAL - 0.02) t = REVEAL - 0.02; // el servidor todavía no contesta: sigue el suspenso
  const c = chests[pick], ok = side === pick, spot = V(c.x, TOP + 0.5 * K, CZ);
  if (t < REVEAL) { const q = clamp((t - 0.25) / (REVEAL - 0.25)); c.shake = t > 0.25 ? 0.25 + q : 0; if (t > 0.25 && (beat -= dt) < 0) { beat = lerp(0.27, 0.075, q); audio.sfx("tick", q); } } else c.shake = 0;
  if (at1(REVEAL)) { c.want = 1; audio.sfx("creak"); }
  if (ok) {
    if (at1(REVEAL + 0.14)) { c.light = 1; key.visible = true; keys++; const five = keys % 5 === 0; audio.sfx(five ? "win" : "rare"); does(five ? "dance" : "cheer", "stars", five ? 4 : 2.4); say(five ? T(`¡${many(keys)}! ¡Qué suerte!`, `${many(keys)}! So lucky!`) : replay ? `¡La llave! Van ${many(keys)}.` : T(`¡La llave! Llevas ${many(keys)}.`, `The key! That’s ${many(keys)}.`)); big(String(keys)); tally(); burst(spot, 40, "#ffd36b", { up: 4.4, spread: 2.2 }); burst(spot, 14, "#ffffff", { up: 3.4, spread: 1.6, size: 0.3 }); if (five) party(5); }
    const u = t - REVEAL - 0.14, fly = soft((u - 1.25) / 0.55), h = (keys - 1) % 5, to = HOOK(h);
    if (u > 0 && key.visible) { const up = soft(u / 0.55); key.position.set(lerp(c.x, to.x, fly), lerp(TOP + lerp(0.25, 1.35, up), to.y, fly) + Math.sin(fly * Math.PI) * 0.25, lerp(CZ + up * 0.25, to.z, fly)); key.rotation.y = fly > 0 ? lerp(key.userData.r ?? 0, Math.round((key.userData.r ?? 0) / 6.2832) * 6.2832, fly) : (key.userData.r = u * 5); key.scale.setScalar(lerp(1.75 * up, 0.72, fly)); rays.visible = fly < 0.4; rays.position.copy(key.position); rays.position.z -= 0.12; rays.material.uniforms.k.value = up * (1 - fly * 2.5); if (fly >= 1) { key.visible = false; hooks[h].visible = true; hooks[h].userData.t = 0; audio.sfx("coin", 3); burst(to, 14, "#ffe9a6", { up: 1.6, spread: 1.4, size: 0.18 }); mode = "won"; rays.visible = false; c.light = 0; later(h === 4 ? 1.8 : 0.35, next); } }
  } else {
    if (at1(REVEAL + 0.16)) { burst(spot, 26, "#cfc6d6", { star: 0, up: 2.6, spread: 2.4, size: 0.34, life: 1, grav: -0.4 }); audio.sfx("poof"); does("panic", "ouch", 1.6); say(T("¡Está vacío! Hasta aquí llegaste.", "It’s empty! That’s as far as you go.")); }
    if (at1(REVEAL + 1.15)) { const o = chests[side]; o.want = 1; o.light = 0.5; key.visible = true; audio.sfx("creak"); } const u = t - REVEAL - 1.3; if (u > 0) { key.position.set(chests[side].x, TOP + lerp(0.2, 1.05, soft(u / 0.6)), CZ + 0.15); key.rotation.y = u * 2.2; key.scale.setScalar(1.3 * soft(u / 0.4)); } else if (key.visible) key.scale.setScalar(0.001);
    if (at1(REVEAL + 2.5)) { burst(key.position, 12, "#ffe9a6", { up: 1.2, spread: 1.4, size: 0.2 }); key.visible = false; mode = "lost"; audio.sfx("over"); later(0.4, finish); }
  }
}

// ---------- Botones ----------
const tapped = (id, run) => ($(id).onclick = () => { audio.unlock(); audio.setMuted(muted); $(id).blur(); run(); });
tapped("go", () => goDo?.()); tapped("again", () => againDo?.()); tapped("rep", () => { wait.length = 0; keys = won(log); hang(); finish(true); });
[0, 1, 2, 3].forEach((i) => { const b = $("p" + i); b.onclick = () => { b.blur(); if (!replay) open(i); }; b.onpointerenter = b.onfocus = () => (over = i); b.onpointerleave = b.onblur = () => (over = -1); });
$("how").onclick = () => { $("more").hidden = false; $("ok").focus(); }; $("ok").onclick = () => ($("more").hidden = true); addEventListener("keydown", (e) => { if (e.key === "Escape") $("more").hidden = true; if (mode === "pick" && $("more").hidden && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { const n = chests.length, at = Math.max(0, [0, 1, 2, 3].findIndex((i) => document.activeElement === $("p" + i))); $("p" + (e.key === "ArrowLeft" ? (at + n - 1) % n : document.activeElement?.classList.contains("pick") ? (at + 1) % n : n - 1)).focus(); } });
if (!OBS) botonera({ T, abrir: () => { audio.unlock(); audio.setMuted(muted); }, efectos: (on) => audio.setMuted((muted = !on)) });
document.addEventListener("visibilitychange", () => (document.hidden ? audio.suspend() : audio.resume()));
addEventListener("pointermove", (e) => { gaze.tx = (e.clientX / innerWidth) * 2 - 1; gaze.ty = (e.clientY / innerHeight) * 2 - 1; });

// ---------- Cada cuadro ----------
const HUES = [null, 0x18a558, 0x8a3fd6, 0xe0232f, 0x3a3f4d, 0x12a3a8, 0xe0559b, 0xe07a1c].map((h) => (h === null ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(...new THREE.Color(h).toArray()))); // color de los cofres por ronda: azul, verde, morado, rojo, negro, turquesa, rosa y naranja; luego vuelve a empezar
const tmp = V(0, 0, 0), black = new THREE.Color(1, 1, 1);
function frame(dt) {
  time += dt; for (let i = wait.length - 1; i >= 0; i--) if ((wait[i][0] -= dt) <= 0) { const f = wait.splice(i, 1)[0][1]; f(); }
  if (mode === "show" || mode === "mix") mixing(dt); if (cineU >= 0) cine(dt); if (mode === "pickwait") ask2pick(); if (mode === "await" && replay?.[round - 1]) show(replay[round - 1]);
  if (mode === "pick") { thought += dt; if (replay) ghost(); } if (mode === "open") opening(dt);
  const suspense = mode === "open" && t < REVEAL + 0.1; dim = lerp(dim, suspense ? 1 : 0, ease(suspense ? 3.5 : 7, dt)); const flick = 1 + (Math.sin(time * 7.3) + Math.sin(time * 11.9 + 1)) * 0.006, lit = lerp(1, FLOORDARK, dim) * flick;
  for (const m of room) m.color.copy(black).multiplyScalar(lit); hemi.intensity = 1.8 * lerp(1, 0.55, dim); sun.intensity = 1.75 * lerp(1, 0.5, dim); for (const l of lamps) l.material.opacity = 0.5 * lerp(1, 0.35, dim) * flick; dust.material.opacity = 0.55 * lerp(1, 0.4, dim);
  // Cofres
  chests.forEach((c, i) => {
    if (c.drop < 1) { c.drop = Math.min(1, c.drop + dt * 2.6); if (c.drop > 0.5 && !c.hit) { c.hit = true; audio.sfx("thud"); burst(V(c.x, TOP + 0.05, CZ + 0.3), 8, "#d9c3a0", { star: 0, up: 0.5, spread: 2, size: 0.4, life: 0.5, grav: 0 }); } } else c.hit = false;
    const q = c.drop < 0.5 ? c.drop * 2 : 1, fall = (1 - q * q) * 2.6, sq = c.drop > 0.5 && c.drop < 1 ? Math.sin((c.drop - 0.5) * 2 * Math.PI * 2) * (1 - c.drop) * 0.34 : 0; c.show = c.gone ? Math.max(0, c.show - dt * 9) : 1; c.g.visible = c.show > 0.01;
    c.lift = lerp(c.lift, mode === "pick" && over === i ? 1 : 0, ease(12, dt)); const breathe = mode === "pick" && !calm ? Math.max(0, Math.sin(time * 2.6 - i * 1.57)) ** 8 * 0.05 : 0, sh = c.shake || 0;
    c.g.position.set(c.x + Math.sin(time * 71) * 0.011 * sh, TOP + fall + c.lift * 0.07 + breathe + Math.abs(Math.sin(time * 33)) * 0.03 * sh, CZ + c.lift * 0.05 + c.dz); c.g.rotation.set(0, c.yaw - c.lift * c.yaw * 0.7, Math.sin(time * 52) * 0.032 * sh); c.g.scale.set(K * c.show * (1 + sq), K * c.show * (1 - sq), K * c.show * (1 + sq));
    c.v += ((c.want ? OPEN : 0) - c.open) * 190 * dt; c.v *= Math.exp(-15 * dt); c.open = Math.max(0, c.open + c.v * dt); c.lid.rotation.x = -c.open + (sh ? -Math.max(0, Math.sin(time * 40)) * 0.05 * sh : 0);
    c.glow = lerp(c.glow, c.light, ease(8, dt)); c.beam.visible = c.glow > 0.01; c.beam.material.uniforms.k.value = c.glow; c.u.uAdd.value = c.lift * 0.05 + c.glow * 0.05; c.mat.color.setScalar(lerp(1, pick === i || mode !== "open" ? 1.02 : 0.4, dim));
    const b = blobs[i]; b.visible = c.g.visible; b.position.set(c.x, TOP + 0.004, CZ + 0.02 + c.dz); b.scale.setScalar(K * c.show * (1 - fall * 0.2)); b.material.opacity = clamp(1 - fall * 0.5) * 0.8;
  });
  hooks.forEach((h, i) => { if (h.visible) { h.userData.t += dt; h.rotation.z = Math.sin(h.userData.t * 6) * 0.35 * Math.exp(-h.userData.t * 1.3) + Math.sin(time * 1.3 + i) * 0.02; } });
  // Ohara chan
  if ((actLeft -= dt) < 0) { act = mode === "idle" && time % 14 < 2.6 ? "wave" : "idle"; mood = time % 4.3 < 0.13 ? "blink" : mode === "idle" && time % 14 < 2.6 ? "wink" : "open"; actLeft = 0; }
  back = lerp(back, (mode === "open" && t > 0.3) || chests.some((c) => c.want || c.open > 0.08) ? 1 : 0, ease(5, dt)); chan.root.position.z = -1.45 - back * BACK;
  chan.play(act, 0.2); chan.mood(mood); chan.update(dt); const want = mode === "open" ? chests[pick].x * 0.9 : over >= 0 ? chests[over].x * 0.9 : gaze.tx * 0.35, down = mode === "open" && t < REVEAL + 0.5 ? 0.3 : over >= 0 ? 0.2 : gaze.ty * 0.12; gaze.x = lerp(gaze.x, want, ease(6, dt)); gaze.y = lerp(gaze.y, down, ease(6, dt)); chan.bones.head.rotateY(gaze.x * 0.55); chan.bones.head.rotateX(gaze.y * 0.6);
  // Cámara
  const f = mode === "open" ? soft((t - 0.1) / 1.4) : 0, c = chests[Math.max(0, pick)], close = f * (calm ? 0.3 : 1) * (t > REVEAL + 1.1 ? 0.35 : 1); goEye.set(c.x * 0.42 * close + (calm ? 0 : Math.sin(time * 0.35) * 0.05 + gaze.tx * 0.1), 2.95 - close * 0.25, 7.5 - close * 1.35); goLook.set(c.x * 0.5 * close, 2.35 - close * 0.3, -0.3); if (cineU < 0 || cineU >= TOMA.juego) { eye.lerp(goEye, ease(4, dt)); look.lerp(goLook, ease(4, dt)); } camera.position.copy(eye); camera.lookAt(look); if (rays.visible) { rays.quaternion.copy(camera.quaternion); rays.material.uniforms.t.value = time; }
  sky.uniforms.t.value = time; dust.position.y = (time * 0.05) % 1; dust.position.x = Math.sin(time * 0.2) * 0.1; moveBits(dt);
  renderer.render(scene, camera);
  if ((mode === "pick") === $("p0").hidden) for (let i = 0; i < 4; i++) $("p" + i).hidden = mode !== "pick" || i >= chests.length;
}
const placeButtons = () => { if (mode !== "pick") return; chests.forEach((c, i) => { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const [x, y, z] of [[-0.62, 0, 0.45], [0.62, 0, 0.45], [-0.62, 1.05, 0], [0.62, 1.05, 0]]) { tmp.set(c.x + x * K, TOP + y * K, CZ + z * K).project(camera); x0 = Math.min(x0, tmp.x); x1 = Math.max(x1, tmp.x); y0 = Math.min(y0, tmp.y); y1 = Math.max(y1, tmp.y); } $("p" + i).style.cssText = `left:${(x0 + 1) * 50}%;top:${(1 - y1) * 50}%;width:${(x1 - x0) * 50}%;height:${(y1 - y0) * 50}%`; }); };
let last = 0, slow = 0, count = 0; function loop(ms) { requestAnimationFrame(loop); const d = Math.min(100, ms - last); last = ms; if (sized) { sized = false; resize(); } frame(Math.min(0.05, d / 1000)); if (++count % 6 === 0) placeButtons(); slow += d; if (count >= 90) { if (slow / 90 > 22 && dpr > 1 && !document.hidden) { dpr = Math.max(1, dpr - 0.4); sized = true; } slow = count = 0; } }

// ---------- Cargar ----------
const MODELS = { nueva: { url: "chan2.glb", y: 1.18, size: 1.12 }, primera: { url: "chan.glb", y: 1.05, size: 1 } }; // las dos Ohara chan: el dueño elige en Studio → Cofres
const add = "varying vec2 u;uniform float k,t;void main(){", vtx = "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}";
try {
  const source = OBS ? `/api/live-overlay/chests?token=${encodeURIComponent(OBS)}&play=${encodeURIComponent(WATCH)}` : WATCH ? `/api/admin/juegos?play=${encodeURIComponent(WATCH)}` : null, game = DEMO ? { model: Q.get("m"), status: "READY", log: [], name: "" } : (await (source ? ask(source) : server("open"))).play, model = MODELS[game.model] ?? MODELS.nueva; if (!DEMO) acuesta(game.lado === true); owner = game.name; log = game.log; pays = game.paid != null ? [game.paid, game.paid] : game.berries;
  level = DEMO ? clamp(Math.floor(Number(Q.get("d")) || 0), 0, 4) : game.level ?? 0; { const n = countOf(level); K = n === 2 ? 1 : n === 3 ? 0.72 : 0.6; HOME = n === 2 ? [-CX, CX] : n === 3 ? [-1, 0, 1] : [-1.23, -0.41, 0.41, 1.23]; }
  let done = 0; const step = (p) => p.then((r) => { $("bar").firstElementChild.style.width = `${8 + (++done / 6) * 92}%`; return r; }), tex = (f) => step(insiste(() => new THREE.TextureLoader().loadAsync(archivo(f)))).then((x) => { x.colorSpace = THREE.SRGBColorSpace; x.flipY = false; x.anisotropy = 4; return x; });
  const steps = new THREE.DataTexture(new Uint8Array([140, 205, 255]), 3, 1, THREE.RedFormat); steps.minFilter = steps.magFilter = THREE.NearestFilter; steps.needsUpdate = true;
  const [shop, near, far, box, girl] = await Promise.all([step(insiste(() => new GLTFLoader().loadAsync(archivo("tienda.glb")))), tex("cerca.webp"), tex("fondo.webp"), tex("cofre.webp"), step(insiste(() => loadChan(archivo(model.url), steps))), document.fonts.load('30px "Lilita One"').catch(() => null)]);
  const part = Object.fromEntries(shop.scene.children.map((o) => [o.name, o])), mat = (map) => new THREE.MeshBasicMaterial({ map });
  for (const [n, map] of [["cerca", near], ["fondo", far]]) { const m = mat(map); m.side = THREE.DoubleSide; part[n].material = m; room.push(m); scene.add(part[n]); }
  // Lo que se ve por la ventana: luna, estrellas y mar
  sky = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, vertexShader: vtx, fragmentShader: `${add}vec2 p=(u-.5)*3.6;vec3 c=mix(vec3(.10,.22,.52),vec3(.012,.04,.17),smoothstep(-.4,1.3,p.y));vec2 m=p-vec2(-.78,.66);float d=length(m);c+=vec3(.35,.45,.7)*exp(-d*2.6);c=mix(c,vec3(1.,.95,.8),smoothstep(.25,.235,d)-.12*smoothstep(.07,.05,length(m-vec2(.07,.05))));
    vec2 g=floor(p*9.),f=fract(p*9.)-.5;float h=fract(sin(dot(g,vec2(12.99,78.23)))*43758.5);c+=step(.86,h)*smoothstep(.13,.0,length(f+vec2(h-.9,.93-h)*3.))*(.6+.4*sin(t*2.+h*90.))*step(.3,d);
    float cl=smoothstep(.0,.35,sin(p.x*2.2+t*.05)*.18+sin(p.x*5.-t*.04)*.08-abs(p.y-.12)*1.6+.12);c=mix(c,vec3(.24,.36,.66),cl*.55);
    if(p.y<-.32){float y=-.32-p.y;c=mix(vec3(.05,.17,.42),vec3(.015,.06,.2),y*1.3);float w=sin(p.x*9./(y+.35)+t*1.2)*sin(28./(y+.22)+t*1.6);c+=vec3(.12,.22,.4)*smoothstep(.55,.9,w)*.8;c+=vec3(1.,.9,.7)*exp(-abs(p.x+.78)*(7.-y*3.))*smoothstep(.0,.8,w)*.8;}
    gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` }); { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), sky); m.position.set(0, 3.05, -3.75); scene.add(m); }
  // Ohara chan detrás del mostrador
  chan = girl; girl.wear("rojo"); girl.root.position.set(0, model.y, -1.45); girl.root.scale.setScalar(model.size); scene.add(girl.root); for (const f of ["open", "wink", "happy", "stars", "blink", "cat", "cry", "ouch"]) { girl.mood(f); girl.warm(renderer); } act = "wave"; mood = "happy"; actLeft = 1.8;
  hemi = new THREE.HemisphereLight(0xffe6c9, 0x8a6f9c, 1.55); sun = new THREE.DirectionalLight(0xffdca8, 1.75); sun.position.set(-2.5, 5, 6); scene.add(hemi, sun);
  // Cofres: misma malla, cada uno con su color y su tapa
  const ray = (w, h) => new THREE.Mesh(new THREE.CylinderGeometry(w * 1.7, w * 0.62, h, 28, 1, true).translate(0, h / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: vtx, fragmentShader: `${add}float s=.75+.25*sin(u.x*44.);gl_FragColor=vec4(vec3(1.,.72,.25)*pow(1.-u.y,1.7)*k*.62*s,1.);}` }));
  chests = HOME.map((s, i) => { const u = { uHue: { value: HUES[0] }, uAdd: { value: 0 } }, m = mat(box); m.side = THREE.DoubleSide; m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uAdd;uniform vec3 uHue;").replace("#include <map_fragment>", "#include <map_fragment>\nfloat blue=uHue.x<0.?0.:smoothstep(.0,.03,diffuseColor.b-diffuseColor.r);float lo=min(diffuseColor.r,diffuseColor.b);diffuseColor.rgb=mix(diffuseColor.rgb,uHue*(diffuseColor.b-lo)*2.1+lo*mix(vec3(.6),uHue+.35,.6),blue)+uAdd*vec3(1.,.8,.45);"); };
    const g = new THREE.Group(), lid = new THREE.Group(), a = part.cofre.clone(), b = part.tapa.clone(), beam = ray(0.5, 2.5); a.material = b.material = m; lid.position.set(0, ...HINGE); lid.add(b); beam.position.y = 0.42; beam.scale.z = 0.62; beam.renderOrder = 6; g.add(a, lid, beam); scene.add(g); return { g, lid, beam, mat: m, u, x: s, dz: 0, yaw: -(s / CX) * 0.07, open: 0, v: 0, want: 0, shake: 0, light: 0, glow: 0, lift: 0, drop: 1, show: 1, gone: false, hue: HUES[0] }; });
  const dot = (a, b) => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, a); r.addColorStop(0.55, b); r.addColorStop(1, b.slice(0, 7) + "00"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };
  const shade = dot("#120405ff", "#12040590"); blobs = chests.map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false })); m.renderOrder = 1; scene.add(m); return m; });
  key = new THREE.Mesh(keyGeo, gold); key.visible = false; scene.add(key); hooks = [0, 1, 2, 3, 4].map((i) => { const m = new THREE.Mesh(keyGeo.clone().translate(0, -0.34, 0), gold); m.scale.setScalar(0.72); m.position.copy(HOOK(i)); m.position.y += 0.02; m.visible = false; m.userData.t = 9; scene.add(m); return m; });
  rays = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: vtx, fragmentShader: `${add}vec2 p=u*2.-1.;float r=length(p),a=atan(p.y,p.x);float s=smoothstep(.1,.9,sin(a*10.+t*.8)*.5+.5)*.6+.4*smoothstep(.2,.8,sin(a*6.-t*.5)*.5+.5);gl_FragColor=vec4(vec3(1.,.7,.25)*(s*pow(max(0.,1.-r),1.5)+exp(-r*5.)*.7)*max(0.,k),1.);}` })); rays.visible = false; rays.renderOrder = 5; scene.add(rays);
  const glow = dot("#ffd9a0ff", "#ff9d3a4d"); for (const [x, y, z, s] of [[-1.62, 3.62, -0.75, 1.1], [1.62, 3.62, -0.75, 1.1], [-3.5, 4.3, -1.2, 1.2], [3.5, 4.3, -1.2, 1.2], [-1.95, 1.56, 0.3, 0.35]]) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 })); m.position.set(x, y, z + 0.3); m.scale.setScalar(s * 1.9); m.renderOrder = 7; scene.add(m); lamps.push(m); }
  { const p = []; for (let i = 0; i < 90; i++) p.push((Math.random() - 0.5) * 6, Math.random() * 5.5, Math.random() * 4.6 - 2); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); dust = new THREE.Points(g, new THREE.PointsMaterial({ map: dot("#ffe3b0ff", "#ffc97030"), size: 0.05, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 })); dust.renderOrder = 8; scene.add(dust); }
  for (const x of [near, far, box]) renderer.initTexture(x);
  if (DEMO) globalThis.cofres = { frame, open, get mode() { return mode; }, set side(v) { forced = v; }, get round() { return round; }, get keys() { return keys; }, get log() { return log; }, key, renderer, camera, scene, chests, chan };
  const begin = () => { if (game.status === "DONE" && CODE) { keys = won(log); hang(); finish(true); } else if (!WATCH) idle(); else if (game.status === "DONE") play(log); else follow(); };
  /** En vivo: pregunta cada segundo y el registro va creciendo; las manos las pone `ghost`. */
  const follow = async () => {
    idle(); button(null); let started = false; const start = () => { started = true; play(log, true); if (!OBS) jump(log, log.length); };
    if (game.status === "PLAYING") start(); else say(`@${owner} todavía no empieza.`);
    for (;;) { await sleep(1000); const now = await ask(source).catch(() => null); if (!now) continue; for (const m of now.play.log.slice(log.length)) log.push(m); if (!started && now.play.status !== "READY") start(); if (now.play.status === "DONE") { live = false; return; } if (Q.has("q") && now.play.status === "PLAYING" && !now.play.here) return tell("done"); }
  };
  if (CODE) setInterval(() => { if (!document.hidden && !replay && ["cine", "deal", "pick", "open", "won"].includes(mode)) server("here").catch(() => null); }, 15000);
  if (OBS && !muted) { audio.unlock(); audio.setMusic(0); } // en el live solo los efectos: la música taparía la voz
  begin(); frame(0.016); requestAnimationFrame((x) => { last = x; loop(x); $("load").classList.add("bye"); tell("ready"); });
} catch (err) { console.error(err); if (err.status || !globalThis.arranque?.otraVez()) { tell("done"); if (!err.status) globalThis.arranque?.boton(); $("lt").textContent = err.status === 404 ? err.message : T("No se pudo cargar. Recarga la página.", "It didn’t load. Reload the page."); $("bar").hidden = true; $("back").hidden = !CODE; } }
