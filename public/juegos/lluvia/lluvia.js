// «Lluvia de tesoros»: dibujo, botones y sonido. Las reglas (las mismas de la sala) están en lluvia-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&d=2][&bucle=1]   en este aparato, sin guardar nada, contra tres que juegan solos (así se ve en Studio)
import * as THREE from "three";
import * as R from "./lluvia-reglas.js";
import * as audio from "./lluvia-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { TRAJES } from "../motor/ropa.js";
import { calm, crearEscena } from "../motor/escena.js";
import { entrar } from "../motor/sala.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && (/(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] ?? (navigator.language?.toLowerCase().startsWith("es") ? "es" : "en")) === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin guardar */ } } };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#f7b733", "#2f8df0", "#e8413a", "#22a862", "#ffffff"];
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, TOP = 0.26, SKY = 4.9, SLOT = 0.4, SIZE = 0.5, ROW = 0.35;
const LANES = { 2: [-0.7, 0.7], 3: [-2.1, -0.7, 2.1], 4: [-2.1, -0.7, 0.7, 2.1] }; // sobre los tambores de la cubierta
const laneX = (i) => (LANES[room?.seats.length] ?? LANES[4])[i] ?? 0, slotX = (i, s) => laneX(i) + (s - 1) * SLOT;
const under = new THREE.Mesh(new THREE.PlaneGeometry(16, 13).rotateX(-Math.PI / 2).translate(0, -0.12, 0.2), new THREE.MeshBasicMaterial({ color: "#3a2216" })); scene.add(under);
const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: stage.grad, ...extra });
const INK = new THREE.MeshBasicMaterial({ color: "#14110f", side: THREE.BackSide });
/** Una pieza con su línea de tinta (la misma cara, por dentro y un poco más grande). */
function inked(geo, mat, line = 1.12) { const g = new THREE.Group(), m = new THREE.Mesh(geo, mat), o = new THREE.Mesh(geo, INK); o.scale.setScalar(line); g.add(o, m); return g; }

// Lo que cae. Todo con código: nada que descargar.
const star = (() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.11 : 0.25; s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2 }).center(); })();
const MAKE = [
  () => { const g = inked(new THREE.CylinderGeometry(0.17, 0.17, 0.055, 28).rotateX(Math.PI / 2), toon("#ffc93a")); const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.065, 24).rotateX(Math.PI / 2), toon("#f0a81c")); g.add(inner); return g; },
  () => inked(new THREE.OctahedronGeometry(0.17).scale(1, 1.3, 1), toon("#ff4f9a", { flatShading: true }), 1.14),
  () => inked(star, toon("#ffd23a", { emissive: "#7a5200" }), 1.1),
  () => { const g = inked(new THREE.SphereGeometry(0.19, 20, 14), toon("#2a2f3a"), 1.1), fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 6), toon("#c9a06b")), spark = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffb02e" })); fuse.position.y = 0.22; spark.position.y = 0.3; spark.name = "spark"; const shine = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: "#8d96a8" })); shine.position.set(-0.07, 0.08, 0.15); g.add(fuse, spark, shine); return g; },
];
const KCOL = [["#ffd23a", "#fff"], ["#ff4f9a", "#fff"], ["#ffd23a", "#fff6b0", "#fff"], ["#ff8a2a", "#3a3a3a", "#ffd23a"]];
const pool = [[], [], [], []], shadows = [];
const shadowGeo = new THREE.CircleGeometry(0.2, 24).rotateX(-Math.PI / 2), ringGeo = new THREE.RingGeometry(0.17, 0.22, 24).rotateX(-Math.PI / 2);
function take(k) { const m = pool[k].pop() ?? MAKE[k](); m.visible = true; m.scale.setScalar(1); scene.add(m); return m; }
function takeShadow(bomb) { const s = shadows.pop() ?? new THREE.Group().add(new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ color: "#000", transparent: true, depthWrite: false })), new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: "#ff3b30", transparent: true, depthWrite: false }))); s.children[1].visible = bomb; scene.add(s); return s; }

// La canasta: va en la cabeza de cada Ohara chan, en lugar del sombrero.
const basketGeo = new THREE.LatheGeometry([[0.001, 0], [0.16, 0], [0.22, 0.04], [0.27, 0.17], [0.29, 0.21]].map(([x, y]) => new THREE.Vector2(x, y)), 24), basketMat = toon("#c58642", { side: THREE.DoubleSide });
function basket() {
  const g = new THREE.Group(), body = new THREE.Mesh(basketGeo, basketMat), line = new THREE.Mesh(basketGeo, INK), rim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 8, 28).rotateX(Math.PI / 2).translate(0, 0.21, 0), toon("#8a5524"));
  line.scale.set(1.08, 1.06, 1.08); for (let i = 0; i < 2; i++) { const band = new THREE.Mesh(new THREE.TorusGeometry(0.235 + i * 0.03, 0.018, 6, 28).rotateX(Math.PI / 2).translate(0, 0.07 + i * 0.07, 0), toon("#8a5524")); g.add(band); }
  g.add(line, body, rim); return g;
}

let crew, captain, guys = [], rings = [];
const SIN_SOMBRERO = TRAJES.luffy.ropa.filter((id) => id !== "luffy_sombrero");
/** Lo más alto de lo que SÍ se ve (Box3 también cuenta las piezas apagadas, como el sombrero). */
function visibleTop(root) {
  const box = new THREE.Box3(), part = new THREE.Box3(); root.updateMatrixWorld(true);
  root.traverse((o) => { if (!o.isMesh) return; for (let x = o; x; x = x.parent) if (!x.visible) return; part.setFromObject(o, true); box.union(part); });
  return box.max.y;
}
const lane = new THREE.MeshBasicMaterial({ color: "#fff", transparent: true, opacity: 0.16, depthWrite: false });

// ---------- Estado ----------
let room = null, sala = null, now = () => Date.now(), tags = [], ended = false, seenPhase = "", countdown = 9, lastTick = 0;
let mySlot = 1, myHist = [[0, 1]], myDizzy = 0, lastSend = 0;
const items = new Map();
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
const pts = (v, p) => (v.heat && p.in ? p.hs : p.score);

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root); for (const r of rings) scene.remove(r); $("tags").replaceChildren(); guys = []; tags = []; rings = [];
  room.seats.forEach((s, i) => {
    // De Luffy pero SIN el sombrero (es otra pieza): la canasta va sobre la cabeza redonda. Antes se encogía el hueso del sombrero y le
    // aplastaba la cabeza (dueño 2026-12-26: «la cabeza apachurada se ve horrible»).
    const color = COLORES[s.color] ?? COLORES[0], g = crew.crear({ color, ropa: SIN_SOMBRERO }), own = i === me(); g.root.position.set(laneX(i), TOP, 0); g.root.scale.setScalar(SIZE); scene.add(g.root);
    g.anima("stand"); g.update(0.001); g.root.updateMatrixWorld(true);
    const top = visibleTop(g.root), b = basket(); b.position.set(laneX(i), top - 0.035, 0); scene.add(b); b.updateMatrixWorld(true); g.bones.head.attach(b); g.basket = b;
    g.x = laneX(i); g.h = b.getWorldPosition(V()).y - TOP; g.vx = 0; g.tilt = 0; g.hop = 0; g.slot = 1; g.anima("idle"); guys.push(g);
    // Su carril en la cubierta: 3 lugares marcados.
    const r = new THREE.Group(); for (let k = 0; k < R.LUGARES; k++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.2, 28).rotateX(-Math.PI / 2), own ? new THREE.MeshBasicMaterial({ color: "#fff", transparent: true, opacity: 0.9, depthWrite: false }) : lane.clone()); m.material.color.set(own ? "#fff" : color); m.position.set((k - 1) * SLOT, 0, 0); r.add(m); }
    r.position.set(laneX(i), TOP + 0.012, 0.32); scene.add(r); rings.push(r);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, el("b", { textContent: own ? T("TÚ", "YOU") : s.name.replace(/^@/, "") }), el("em", { textContent: "0" })); t.style.setProperty("--c", color); $("tags").append(t); tags.push({ t, em: t.lastChild, score: 0 });
  });
  if (me() >= 0) document.documentElement.style.setProperty("--me", COLORES[room.seats[me()].color] ?? COLORES[0]);
  for (const it of items.values()) drop(it); items.clear();
}
function paint() {
  const v = playing() ? room.view : null;
  tags.forEach((g, i) => {
    const s = room.seats[i], p = v?.players[i]; g.t.classList.toggle("no", !v && !s.here); g.em.hidden = !v;
    if (!v) { g.t.classList.toggle("out", !s.here); return; }
    const n = pts(v, p); if (n !== g.score) { g.em.textContent = n; g.em.classList.remove("bump"); void g.em.offsetWidth; g.em.classList.add("bump"); g.score = n; }
    g.t.classList.toggle("out", Boolean(v.heat) && !p.in);
  });
  const own = v?.players[me()]; if (own) $("pad").querySelector(".mid b").textContent = pts(v, own);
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
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Mantén una flecha para irte a ese lado; al soltar regresas al centro", "Hold an arrow to go to that side; let go to come back to the middle") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), el("b", { textContent: s.name }), el("small", { textContent: [T(`${p.score} pts`, `${p.score} pts`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("pad").hidden = true; $("say").hidden = true; said = "";
  guys.forEach((g, i) => { const first = i === won.seat; g.anima(first ? "dance" : "stand"); g.cara(first ? "happy" : "open"); }); captain.anima("cheer"); captain.cara("happy");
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
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { guys[i]?.gesto("arriba", 0.5); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return paint(); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); const v = m.view, own = v.players[me()];
  if (own && own.dizzy > myDizzy) myDizzy = own.dizzy;
  if (seenPhase !== `${v.phase}${v.round}`) { seenPhase = `${v.phase}${v.round}`; phase(v); }
  paint();
}
let quieto = false;
function pausa() { quieto = paused(); $("pausa").hidden = !paused() || ended; $("big").hidden = true; if (paused()) { audio.volumen(0.06); captain.anima("idle"); } else audio.volumen(0.3); }
function phase(v) {
  const own = v.players[me()];
  if (v.phase === "intro" || v.phase === "empate") { countdown = 9; captain.anima(v.phase === "empate" ? "dance" : "wave"); guys.forEach((g, i) => g.anima(v.players[i].in ? "idle" : "chin")); audio.volumen(0.3); }
  if (v.phase === "empate") { big(T("¡Empate!", "It's a tie!"), 2.2); audio.efecto("gana"); v.players.forEach((p, i) => { if (p.in) { const at = guys[i].root.position; brillos(V(at.x, at.y + 1.5, 0.3), 16, CONFETI, { up: 4 }); } }); }
  if (v.phase === "play") { if (own) { mySlot = own.slot; myHist = [[v.at, own.slot]]; myDizzy = 0; } captain.anima("dance"); guys.forEach((g, i) => g.anima(v.players[i].in ? "idle" : "chin")); big(T("¡Ya!", "Go!"), 0.9); audio.efecto("turno"); audio.volumen(0.26); }
  if (v.phase === "fin") { big(T("¡Se acabó!", "That's it!"), 2); audio.efecto("fin"); captain.anima("cheer"); guys.forEach((g) => g.anima("stand")); }
  if (v.phase === "over") { ended = true; setTimeout(podium, 300); }
}

// ---------- Botones ----------
const slotAt = (t) => { for (let i = myHist.length - 1; i >= 0; i--) if (myHist[i][0] <= t) return myHist[i][1]; return myHist[0][1]; };
const canMove = (v) => v && v.phase === "play" && !paused() && v.players[me()]?.in && now() < v.until && now() >= myDizzy;
/** Se MANTIENE presionado (dueño 2026-12-26): con la izquierda se queda a la izquierda, con la derecha a la derecha y al soltar regresa
 *  al centro. Las dos a la vez = la última que se presionó. `held` = lo que está presionado ahorita (teclas y dedos), en orden. */
const held = [];
const wanted = () => { const d = held.length ? held[held.length - 1].d : 0; return d < 0 ? 0 : d > 0 ? R.LUGARES - 1 : 1; };
function steer() {
  if (me() < 0 || !guys[me()] || ended) return; const v = playing() ? room.view : null;
  if (v && !canMove(v)) return; // mareada (o en pausa): al pasar, se acomoda donde diga lo presionado
  const to = wanted(); if (to === mySlot) return;
  mySlot = to; navigator.vibrate?.(8); audio.efecto("mueve"); if (!v || v.phase !== "play") return; // esperando: se vale practicar
  const t = now(); myHist.push([t, to]); if (myHist.length > 40) myHist.shift(); lastSend = Date.now(); sala.jugada({ s: to, t });
}
function hold(id, d) { audio.abrir(); release(id, false); held.push({ id, d }); lit(); steer(); }
function release(id, go = true) { const i = held.findIndex((h) => h.id === id); if (i >= 0) held.splice(i, 1); if (go) { lit(); steer(); } }
const lit = () => { for (const [cls, d] of [[".izq", -1], [".der", 1]]) $("pad").querySelector(cls).classList.toggle("on", held.some((h) => h.d === d)); };
for (const [cls, d] of [[".izq", -1], [".der", 1]]) {
  const b = $("pad").querySelector(cls);
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); hold(`p${e.pointerId}`, d); });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(type, (e) => release(`p${e.pointerId}`));
  b.addEventListener("contextmenu", (e) => e.preventDefault()); // dejar el dedo encima no abre el menú del teléfono
}
const KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
addEventListener("keydown", (e) => { const d = KEYS[e.code]; if (d === undefined) return; e.preventDefault(); if (!e.repeat) hold(e.code, d); });
addEventListener("keyup", (e) => { if (KEYS[e.code] !== undefined) release(e.code); });
// Cambió de app o de pestaña con algo presionado: nunca se queda «pegada» de un lado.
const letGo = () => { held.length = 0; lit(); steer(); };
addEventListener("blur", letGo); document.addEventListener("visibilitychange", () => document.hidden && letGo());

// ---------- Lo que cae ----------
const fallY = (p, cy) => SKY - (SKY - cy) * (0.35 * p + 0.65 * p * p);
const catchAt = () => catchY;
let catchY = 1.6;
function drop(it) { it.m.visible = false; scene.remove(it.m); pool[it.k].push(it.m); scene.remove(it.sh); shadows.push(it.sh); }
/** Qué le pasó a esa cosa en ese carril: lo dice la sala; mientras no contesta, se adivina (tú: tu lugar; los demás: el último que se supo). */
function guess(v, d, seat) {
  if (d.r) return d.r[seat]; const p = v.players[seat]; if (!p.in) return 0;
  const own = seat === me(), slot = own ? slotAt(d.at) : p.slot, dizzy = own ? myDizzy : p.dizzy; if (d.at < dizzy || slot !== d.s) return 0; return d.k === R.BOMBA ? 2 : 1;
}
function happen(it, r, v) {
  const g = guys[it.seat], own = it.seat === me(), at = g.basket.getWorldPosition(V()), loud = own || me() < 0;
  if (r === 1) { it.m.visible = false; it.sh.visible = false; brillos(at.add(V(0, 0.2, 0)), it.k === 2 ? 26 : 10, KCOL[it.k], { up: it.k === 2 ? 4 : 2.6, size: 0.28, life: 0.7 }); if (loud) audio.atrapa(it.k, own); g.salto(); g.cara("happy", 0.6); if (own || me() < 0) pop(at, `+${R.VALOR[it.k]}`, it.k); if (own) navigator.vibrate?.(15); }
  if (r === 2) { it.m.visible = false; it.sh.visible = false; brillos(at.add(V(0, 0.15, 0)), 30, KCOL[3], { up: 3.6, spread: 3.2, size: 0.42, life: 0.9 }); if (loud) audio.efecto(own || me() < 0 ? "bomba" : "boom"); g.anima("panic"); g.cara("stars", R.MAREO / 1000 + 0.2); setTimeout(() => !ended && g.anima("idle"), R.MAREO); if (own || me() < 0) pop(at, `−${R.CASTIGO}`, 3); if (own) { myDizzy = Math.max(myDizzy, it.d.at + R.MAREO); navigator.vibrate?.(200); } }
  if (r === 0 && own && it.k !== R.BOMBA && v.players[it.seat].in) audio.efecto("falla");
}
function rain(t) {
  const v = playing() ? room.view : null, seen = new Set();
  if (v && v.phase !== "over") for (const d of v.drops) for (let seat = 0; seat < v.players.length; seat++) {
    if (!v.players[seat].in || !guys[seat]) continue; const key = `${d.id}:${seat}`; let p = (t - (d.at - d.f)) / d.f; if (d.o != null) p = Math.max(p, d.o); if (p < 0) continue;
    let it = items.get(key); if (!it) { it = { k: d.k, d, seat, m: take(d.k), sh: takeShadow(d.k === R.BOMBA), r: null, spin: Math.random() * 6 }; items.set(key, it); }
    it.d = d; seen.add(key);
    if (it.r === null && t >= d.at && !paused()) { it.r = guess(v, d, seat); happen(it, it.r, v); }
    else if (it.r === 0 && d.r?.[seat] > 0) { it.r = d.r[seat]; happen(it, it.r, v); } // la sala dice que sí la atrapó
    const x = slotX(seat, d.s), cy = catchAt(d.s), y = p <= 1 ? fallY(p, cy) : Math.max(TOP + 0.15, cy - (p - 1) * 9), grow = Math.min(1, p * 8);
    it.m.position.set(x, y, ROW * 0.4); it.m.scale.setScalar(1.35 * grow * (it.k === 2 ? 1 + Math.sin(t / 90) * 0.08 : 1)); it.m.rotation.y = it.k === R.BOMBA ? Math.sin(t / 160 + it.spin) * 0.4 : t / (it.k === 0 ? 260 : 420) + it.spin;
    if (it.k === R.BOMBA) { const s = it.m.getObjectByName("spark"); s.scale.setScalar(0.7 + Math.random() * 0.7); }
    // Tocó la cubierta sin que nadie la atrapara: la bomba estalla chiquito y lo demás se apaga.
    if (it.r === 0 && y <= TOP + 0.16 && !it.gone) { it.gone = true; it.m.visible = false; if (it.k === R.BOMBA) brillos(V(x, TOP + 0.2, ROW * 0.4), 10, ["#9aa0aa", "#ffb02e"], { up: 2, size: 0.3, life: 0.5 }); }
    it.sh.position.set(x, TOP + 0.014, ROW * 0.4); const near = Math.min(1, Math.max(0, p)); it.sh.visible = it.r === null; it.sh.scale.setScalar(0.45 + near * 0.75); it.sh.children[0].material.opacity = 0.1 + near * 0.32; it.sh.children[1].material.opacity = near * 0.8;
  }
  for (const [key, it] of items) if (!seen.has(key)) { drop(it); items.delete(key); }
}

// ---------- Cada cuadro ----------
let view = null, last = performance.now();
function frameCamera(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pad = shown($("pad")), pnl = shown($("panel"));
  const free = { top: ended ? 20 : MIRA ? 50 : 66, bottom: (pnl && !wide ? H - pnl.top + 6 : pad ? H - pad.top + 4 : 8) + (ended ? 0 : 58), left: 8, right: wide && pnl ? W - pnl.left + 14 : 8 };
  const n = room.seats.length, w = ended ? guys[(room.places ?? R.places(room.view))[0].seat]?.root.position : null, goal = w ? { x: w.x, y: 1.35, w: 2.7, h: 2.7 } : { x: 0, y: (SKY + 0.1) / 2 + 0.15, w: n >= 3 ? 5.9 : 3.2, h: SKY + 0.4 };
  if (!view) view = { ...goal, ...free }; const k = 1 - Math.exp(-(calm ? 60 : 5) * dt); for (const [key, val] of Object.entries({ ...goal, ...free })) view[key] += (val - view[key]) * k;
  stage.encuadre({ at: V(view.x, view.y, 0), width: view.w, height: view.h, tilt: 0.12 }, view); camera.updateMatrixWorld();
  const gap = n > 1 ? laneX(1) - laneX(0) : 1.5, colW = Math.min(150, project(V(gap, 0, ROW))[0] - project(V(0, 0, ROW))[0] - 6);
  tags.forEach((g, i) => { const [x, y] = project(V(laneX(i), TOP - 0.05, ROW + 0.35)); g.t.style.setProperty("--w", `${colW}px`); g.t.style.setProperty("--at", `translate(${x - colW / 2}px,${y}px)`); g.t.hidden = ended; });
}
function script() {
  const v = playing() ? room.view : null; if (!v || ended) return; const t = now(), own = v.players[me()];
  const heat = v.heat ? T(`Desempate ${v.heat}`, `Tiebreak ${v.heat}`) : "";
  if (paused()) { say(T("Pausa", "Paused"), heat); $("pad").classList.add("no"); return; }
  if (v.phase === "intro" || v.phase === "empate") {
    const left = Math.ceil((v.until - t) / 1000);
    say(v.phase === "empate" ? tied(v) : T("Atrapa lo que cae · esquiva las bombas", "Catch what falls · dodge the bombs"), heat);
    if (left !== countdown && left <= 3 && left > 0) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left;
  }
  if (v.phase === "play") {
    // Cuántos tesoros faltan por caer (como el contador del original): los que aún no se arman + los que vienen en camino.
    const left = Math.max(0, v.total - v.made + v.drops.filter((d) => d.k !== R.BOMBA && d.at > t).length), waitLeft = Math.ceil((v.wait - t) / 1000);
    if (waitLeft > 0 && waitLeft !== countdown) { big(String(waitLeft), 0.9); audio.efecto("cuenta"); } countdown = waitLeft;
    $("say").style.setProperty("--p", (left / v.total).toFixed(3));
    if (left !== lastTick && left <= 5 && left > 0) audio.efecto("tic"); lastTick = left;
    const count = T(`Quedan ${left}`, `${left} left`);
    say(!own ? (v.heat ? T("¡Desempate!", "Tiebreak!") : T("¡A atrapar!", "Catch them!")) : !own.in ? T("Mirando el desempate…", "Watching the tiebreak…") : t < myDizzy ? T("¡Mareada!", "Dizzy!") : left <= 10 ? T("¡Los últimos!", "The last ones!") : T("¡Atrápalos!", "Catch them!"), heat ? `${heat}\n${count}` : count, Boolean(own?.in) && t >= myDizzy);
    // Una jugada que se perdió en el camino: se vuelve a mandar dónde estás.
    if (own?.in && own.slot !== mySlot && Date.now() - lastSend > 600 && canMove(v)) { lastSend = Date.now(); const at = now(); myHist.push([at, mySlot]); sala.jugada({ s: mySlot, t: at }); }
  } else $("say").style.setProperty("--p", 0);
  if (v.phase === "fin") say(T("¡Se acabó!", "That's it!"), heat);
  $("pad").classList.toggle("no", !canMove(v));
}
function tied(v) {
  const names = v.players.flatMap((p, i) => (p.in ? [i === me() ? T("tú", "you") : room.seats[i].name] : [])), last = names.pop();
  return T(`Otra vez: ${names.join(", ")} y ${last}`, `Again: ${names.join(", ")} and ${last}`);
}
function move(dt, t) {
  const v = playing() ? room.view : null;
  guys.forEach((g, i) => {
    const p = v?.players[i], slot = i === me() ? mySlot : (p?.slot ?? 1), goal = slotX(i, slot);
    // Camina de lado a su lugar (dueño 2026-12-26: «se ve mejor que se mueva»; inclinarse con los pies fijos se veía raro): un pasito con
    // brinquito y el cuerpo se ladea tantito hacia donde va, sin aplastarse.
    if (slot !== g.slot) { g.slot = slot; g.hop = 1; }
    const before = g.x; g.x += (goal - g.x) * (1 - Math.exp(-(calm ? 60 : 24) * dt)); g.vx = dt ? (g.x - before) / dt : 0;
    g.tilt += (Math.max(-0.32, Math.min(0.32, -g.vx * 0.09)) - g.tilt) * (1 - Math.exp(-18 * dt)); g.hop = Math.max(0, g.hop - dt * 6);
    g.root.position.set(g.x, TOP + Math.sin(g.hop * Math.PI) * 0.07, 0); g.root.rotation.z = g.tilt;
    const dizzy = v && (i === me() ? t < myDizzy : p && t < p.dizzy); tags[i]?.t.classList.toggle("mareo", Boolean(dizzy));
    if (dizzy) g.root.rotation.y = Math.sin(t / 90) * 0.25; else g.root.rotation.y *= 0.8;
  });
  rings.forEach((r, i) => (r.position.x = laneX(i)));
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew) return; const t = now();
  script(); frameCamera(dt); steer(); move(dt, t); for (const g of guys) g.update(dt); captain.update(dt);
  if (guys[0]) catchY = TOP + guys[0].h + 0.12; /* la altura de la canasta parada (no brinca con cada pasito) */ rain(t); stage.pintar(dt);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
function setMute(off) { $("mute").classList.toggle("off", off); $("mute").setAttribute("aria-pressed", String(off)); audio.callar(off); }
setMute(OBS ? !HASH.has("s") : store.get("ohara-juegos-mudo") === "1"); if (OBS && HASH.has("s")) audio.abrir();
$("mute").addEventListener("click", () => { const off = !$("mute").classList.contains("off"); store.set("ohara-juegos-mudo", off ? "1" : ""); setMute(off); audio.abrir(); }); addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);

/** En este aparato, sin internet: las mismas reglas y tres que juegan solos. */
function demo() {
  const n = 4, own = HASH.has("ver") ? -1 : 0, level = Number(HASH.get("d")) || 2, m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [30, 15, 10, 5], prizes: [] }, seats: ["@tu", "@roy", "@ana", "@beto"].map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  const s = R.create(n, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Date.now() + 300, { level }), send = () => { m.status = s.over ? "done" : "playing"; m.view = JSON.parse(JSON.stringify(R.view(s))); m.places = R.places(s); estado({ ...m }); };
  const skill = [0.9, 0.82, 0.7, 0.55], next = [0, 0, 0, 0];
  sala = { jugada: (d) => { if (R.move(s, own, d, Date.now())) send(); }, ahora: () => Date.now(), salir() {} };
  setInterval(() => {
    const t = Date.now(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; }
    if (s.phase === "play") s.players.forEach((p, i) => {
      if ((i === own && !HASH.has("solo")) || !p.in || t < next[i] || t < p.dizzy) return;
      // Va por lo que le cae más pronto y vale más; si ahí cae una bomba, se quita.
      const soon = s.drops.filter((d) => !d.r && d.at > t && d.at - t < 1100);
      const want = soon.filter((d) => d.k !== R.BOMBA).sort((a, b) => a.at - b.at || R.VALOR[b.k] - R.VALOR[a.k])[0], bomb = soon.find((d) => d.k === R.BOMBA && d.s === p.slot && d.at - t < 500);
      // Igual que una persona: mantiene un lado o, sin nada que perseguir, suelta y regresa al centro.
      let to = want && Math.random() < skill[i] ? want.s : bomb ? (p.slot === 1 ? (Math.random() < 0.5 ? 0 : 2) : 1) : bomb === undefined && !want ? 1 : p.slot;
      if (Math.random() > skill[i] * 1.05) to = p.slot + (Math.random() < 0.5 ? -1 : 1);
      to = Math.min(2, Math.max(0, to)); next[i] = t + 120 + Math.random() * 180 / skill[i];
      if (to !== p.slot) any = R.move(s, i, { s: to, t }, t) || any;
    });
    if (any) send();
  }, 40);
  estado(m); send();
}
(async () => {
  try {
    progress(20); const [c] = await Promise.all([cargar(stage.grad, AVATAR).then((x) => (progress(60), x)), stage.escenario("cubierta", new URL("../dice/", import.meta.url).href).then(() => progress(80))]); captain = c.crear({ color: COLORES[0] }); captain.root.position.set(0, 1.95, -3.1); captain.root.scale.setScalar(0.8); scene.add(captain.root); c.listo(stage.renderer);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: (what) => { if (what === "no-existe") { OBS ? tell("done") : stop(T("Esta mesa ya no existe. Vuelve a entrar desde Ohara.", "This table is gone. Open it again from Ohara.")); } else if (what === "movido") stop(T("Abriste el juego en otra pestaña o teléfono. Sigue ahí.", "You opened the game in another tab or phone. Keep playing there.")); else if (what === "ocupado") stop(T("Este lugar ya lo tiene otro teléfono. Cada link es para una sola persona: pídele el tuyo a Ohara.", "Another phone already has this spot. Each link is for one person: ask Ohara for yours.")); else if (what === "libre") stop(T("Ohara liberó este lugar. Si es el tuyo, vuelve a abrir tu link.", "Ohara freed this spot. If it’s yours, open your link again.")); else if (what === "viejo") stop(T("Este link ya no sirve. Pídele a Ohara uno nuevo.", "This link no longer works. Ask Ohara for a new one.")); else { $("net").hidden = !what; $("net").textContent = T("Sin internet, reconectando…", "Offline, reconnecting…"); } } }); if (!sala) return; now = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__lluvia = { get room() { return room; }, get guys() { return guys; }, get items() { return items; }, stage, hold, release };
