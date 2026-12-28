// «Cuerda de fuego»: dibujo, botón y sonido. Las reglas (las mismas de la sala) están en cuerda-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&d=2][&bucle=1]   en este aparato, sin guardar nada, contra tres que juegan solos (así se ve en Studio)
// Ace y Sabo (Ohara chan disfrazada) hacen girar la cuerda. Toda la pantalla es el botón: tocar = brinquito, mantener = más alto.
import * as THREE from "three";
import * as REGLAS from "./cuerda-reglas.js";
import * as audio from "./cuerda-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo, HY, L } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && (/(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] ?? (navigator.language?.toLowerCase().startsWith("es") ? "es" : "en")) === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#ffb52a", "#2f8df0", "#ff5a3a", "#22a862", "#ffffff"], TAU = Math.PI * 2;
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62, GIRA = 0.86, X = V(1), Y = V(0, 1), Z = V(0, 0, 1), AGUA = [[0.55, -7.4], [-0.75, -7.6], [1.8, -7.6], [-0.1, -9.2]];
let mundo, crew, ace, sabo, guys = [], shadows = [], mio, shake = 0, yaw = 0.5;
const LANES = { 2: [-0.85, 0.85], 3: [-1.4, 0, 1.4], 4: [-1.92, -0.64, 0.64, 1.92] }, laneX = (i) => (LANES[room?.seats.length] ?? LANES[4])[i] ?? 0;
const shadowGeo = new THREE.CircleGeometry(0.44, 32).rotateX(-Math.PI / 2), shadowMat = new THREE.MeshBasicMaterial({ color: "#1a1030", transparent: true, opacity: 0.4, depthWrite: false });
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a0 = V(), a1 = V(), a2 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
/** Apunta un hueso (el que sigue es `child`) hacia un punto del mundo. */
function apunta(g, bone, child, target) { const b = g.bones[bone], c = g.bones[child]; if (!b || !c) return; b.updateWorldMatrix(true, true); a0.setFromMatrixPosition(b.matrixWorld); a1.setFromMatrixPosition(c.matrixWorld).sub(a0).normalize(); a2.copy(target).sub(a0).normalize(); spin.setFromUnitVectors(a1, a2); b.parent.getWorldQuaternion(q0); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); b.updateMatrixWorld(true); }

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], ended = false, seenPhase = "", countdown = 9, passed = 0, nivelVoz = 0;
let saltos = [], jid = 0, pressAt = 0, apretado = false, myOut = false;
const vistas = new Map(); // de cada vuelta, lo que ya se enseñó de cada quien
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
const alive = (p) => p && p.in && p.out === null, reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t);

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root); for (const m of shadows) scene.remove(m); $("tags").replaceChildren(); guys = []; tags = []; shadows = [];
  room.seats.forEach((s, i) => {
    const color = COLORES[s.color] ?? COLORES[0], g = crew.crear({ color }), own = i === me(); g.root.scale.setScalar(SIZE); g.root.position.set(laneX(i), 0, 0); scene.add(g.root);
    // Su propia pintura, para poder tiznarla
    g.piel = []; const own2 = new Map(); g.root.traverse((o) => { if (!o.isSkinnedMesh) return; if (o.material.side === THREE.BackSide) return; o.castShadow = true; if (!own2.has(o.material)) { const m = o.name === "face" ? o.material : o.material.clone(); own2.set(o.material, m); g.piel.push(m); } o.material = own2.get(o.material); });
    Object.assign(g, { y: 0, hollin: 0, vuelo: null, agua: false, puff: 0, lado: Math.random() < 0.5 ? 1 : -1, sube: 0 }); guys.push(g);
    const sh = new THREE.Mesh(shadowGeo, shadowMat.clone()); sh.position.set(laneX(i), 0.012, 0); scene.add(sh); shadows.push(sh);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, el("em"), nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push(t);
  });
  if (me() >= 0) mio.material.color.set(COLORES[room.seats[me()].color] ?? COLORES[0]).lerp(new THREE.Color("#ffffff"), 0.35);
}
function paint() {
  const v = playing() ? room.view : null, n = v ? v.players.length : 0;
  tags.forEach((g, i) => { const s = room.seats[i], p = v?.players[i], fuera = v && !alive(p) && v.phase !== "intro"; g.classList.toggle("out", v ? Boolean(fuera) : !s.here); const place = fuera && !v.heat ? 1 + v.players.filter((o) => alive(o) || (o.out ?? 0) > (p.out ?? 0)).length : 0; g.firstChild.textContent = place && place <= n ? `${place}.º` : ""; if (EN && place) g.firstChild.textContent = `#${place}`; });
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
/** El sacrificio: el botón y la animación (motor/sacrificio.js). */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags.map((g) => g.t ?? g), real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, esconde: (i) => { shadows[i].visible = false; if (i === me()) mio.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(at, text, k) { if (calm) return; const [x, y] = project(at), e = el("div", { className: `pop k${k}`, textContent: text }); e.style.setProperty("--x", `${x}px`); e.style.setProperty("--y", `${y}px`); $("pops").append(e); setTimeout(() => e.remove(), 950); }

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com\u200b/juegos", "Go to oharatcg.com\u200b/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Salta justo antes de que la cuerda llegue a tus pies. Toca = brinquito, mantén = más alto. Un toque del fuego y quedas fuera. Practica tu salto mientras empieza.", "Jump right before the rope reaches your feet. Tap = small hop, hold = higher. One touch of fire and you're out. Practice your jump while you wait.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "salto" : "saltos"}`, `${p.score} ${p.score === 1 ? "jump" : "jumps"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("pad").hidden = $("say").hidden = $("cuenta").hidden = true; said = "";
  const g = guys[won.seat]; g.vuelo = null; g.agua = false; g.hollin = 0; g.root.rotation.set(0, 0, 0); g.anima("dance"); g.cara("happy");
  audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V(g.root.position.x, 1.8, 0), 22, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  $("pad").hidden = me() < 0 || MIRA || ended;
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { guys[i]?.gesto("arriba", 0.5); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return paint(); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); const v = m.view, own = v.players[me()];
  if (own?.s) jid = Math.max(jid, own.s.i);
  if (seenPhase !== `${v.phase}${v.round}`) { seenPhase = `${v.phase}${v.round}`; phase(v); }
  paint();
}
let quieto = false;
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); if (paused()) suelta(true); else { const d = room.view.wait - now(); if (d > 0 && saltos.length) saltos = []; } }
const vuelve = (g, p) => { g.lugar = undefined; g.vuelo = null; g.agua = false; g.root.rotation.set(0, 0, 0); g.anima(p.in ? "idle" : "sit"); g.cara("open"); };
function phase(v) {
  const own = v.players[me()]; if (v.phase === "intro" || v.phase === "empate" || (v.phase === "play" && !vistas.size)) { countdown = 9; audio.apura(0); }
  if (v.phase === "intro" || v.phase === "empate") { v.players.forEach((p, i) => { if (p.in) vuelve(guys[i], p); }); nivelVoz = 0; audio.volumen(0.3); if (v.phase === "empate") setTimeout(() => audio.efecto("prende"), 300); }
  if (v.phase === "empate") { big(T("¡Empate!", "It's a tie!"), 2.2); audio.efecto("gana"); v.players.forEach((p, i) => { if (p.in) brillos(V(laneX(i), 1.5, 0.3), 16, CONFETI, { up: 4 }); }); }
  if (v.phase === "play") { vistas.clear(); saltos = []; passed = v.vueltas.filter((q) => q.r).at(-1)?.n ?? 0; for (const q of v.vueltas) if (q.r) vistas.set(q.n, q.r.slice()); myOut = Boolean(own && !alive(own)); v.players.forEach((p, i) => { if (!alive(p) && !guys[i].agua) hunde(i); }); $("cuenta").children[0].textContent = passed; big(T("¡Ya!", "Go!"), 0.9); audio.efecto("turno"); audio.volumen(0.28); }
  if (v.phase === "fin") { big(T("¡Se acabó!", "That's it!"), 2); audio.efecto("fin"); audio.apura(0); v.players.forEach((p, i) => { if (alive(p)) { guys[i].anima("cheer"); guys[i].cara("happy"); } }); }
  if (v.phase === "over") { ended = true; setTimeout(podium, 300); }
}
/** Su lugar en el agua: conforme van cayendo. */
const charco = (g) => { g.lugar ??= [0, 1, 2, 3].find((k) => !guys.some((o) => o !== g && o.lugar === k && (o.vuelo || o.agua))) ?? 3; const [x, z] = AGUA[g.lugar]; return V(x, -0.62, z).applyAxisAngle(Y, yaw); };
/** Ya estaba fuera cuando llegamos: directo al agua. */
function hunde(i) { const g = guys[i]; g.vuelo = null; g.agua = true; g.lugar = undefined; charco(g); g.hollin = 1; g.anima("sit"); g.cara("cry"); }

// ---------- El botón ----------
const puedo = (v) => v && v.phase === "play" && !paused() && alive(v.players[me()]) && !myOut && now() >= v.wait - 100;
function brinca() {
  const v = playing() ? room.view : null, live = v?.phase === "play"; apretado = true; pressAt = now(); if (me() < 0 || ended || !guys[me()] || (live && !puedo(v)) || (v && !live)) return;
  const last = saltos.at(-1); let a = pressAt, p; if (last) { p = last.h ?? R.AGARRA; if (last.h === null) last.h = R.AGARRA; const end = R.cae(last); if (a < end) { if (end - a > R.ANTES) return; a = end; } }
  const j = { i: ++jid, a, h: null }; saltos.push(j); if (saltos.length > 6) saltos.shift(); audio.efecto("salta"); navigator.vibrate?.(10); if (live) sala.jugada({ j: j.i, a: Math.round(a), p });
}
function suelta(quiet) { if (!apretado) return; apretado = false; const j = saltos.at(-1); if (!j || j.h !== null) return; j.h = Math.round(Math.min(R.AGARRA, Math.max(0, now() - Math.max(j.a, pressAt)))); if (!quiet && playing() && room.view.phase === "play") sala.jugada({ j: j.i, h: j.h }); }
const held = new Set(), button = $("pad").querySelector("button"), lit = () => button.classList.toggle("on", held.size > 0);
function hold(id) { audio.abrir(); suelta(); held.add(id); lit(); brinca(); }
function release(id) { if (!held.delete(id)) return; lit(); if (!held.size) suelta(); }
addEventListener("pointerdown", (e) => { if (e.target.closest?.("#mute,a,#panel,#load") || (e.pointerType === "mouse" && e.button)) return; e.preventDefault(); hold(`p${e.pointerId}`); }, { passive: false });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => release(`p${e.pointerId}`));
const KEYS = new Set(["Space", "ArrowUp", "Enter", "KeyW"]);
addEventListener("keydown", (e) => { if (!KEYS.has(e.code)) return; e.preventDefault(); if (!e.repeat) hold(e.code); });
addEventListener("keyup", (e) => { if (KEYS.has(e.code)) release(e.code); });
const letGo = () => { held.clear(); lit(); suelta(); }; addEventListener("blur", letGo); document.addEventListener("visibilitychange", () => document.hidden && letGo());

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): la playa con el nombre · Ace · Sabo · se prende la cuerda y la saltan dos veces · 3, 2, 1. */
const entra = crearEntrada(), E = { ace: 2300, sabo: 3400, prende: 4500, vueltas: [5750, 7050] }; let u = null, muestra = null, corte = false;
function entrada(v, t) {
  u = entra.va(v, t, R.INTRO); muestra = null; if (u === null) return;
  entra.pinta(u, { cine: E.prende, titulo: { de: 350, a: E.ace - 100, chico: T("Salta la", "Jump the"), grande: T("Cuerda de fuego", "Fire Rope") }, fichas: [{ de: E.ace + 120, a: E.sabo - 60, chico: T("De un lado", "On one side"), grande: "Ace" }, { de: E.sabo + 120, a: E.prende - 60, chico: T("Y del otro", "And on the other"), grande: "Sabo", der: true }] });
  if (entra.pasa("ace", u, E.ace)) audio.efecto("rapido"); if (entra.pasa("sabo", u, E.sabo)) audio.efecto("rapido");
  if (entra.pasa("prende", u, E.prende)) { audio.efecto("prende"); entra.destello("#ffb14a", 0.75); shake = 0.9; for (const s of [-0.8, -0.3, 0.3, 0.8]) brillos(V(s * L, 1, 0.4), 9, ["#ffd23a", "#ff7a2e", "#ffffff"], { up: 3.6, spread: 2.2, size: 0.34, life: 0.8 }); }
  if (u < E.prende) return;
  // La jugada de muestra: la misma cuerda y los mismos saltos de la partida, con horas inventadas.
  const t0 = t - u, [a, b] = E.vueltas; muestra = { phase: u < b + 60 ? "play" : "intro", vueltas: [{ n: -2, at: t0 + a, d: a - E.prende - 60, a: 0, b: 1, c: R.QUIETA }, { n: -1, at: t0 + b, d: b - a, a: 1, b: 1, c: 0 }], players: v.players.map((p, i) => ({ in: true, out: null, s: { i: 0, a: t0 + (u < a + 420 ? a : b) - 330 + [0, 40, -30, 20][i], h: R.AGARRA } })) };
  E.vueltas.forEach((at, k) => { if (entra.pasa(`pisa${k}`, u, at - 330)) { button.classList.add("on"); setTimeout(() => !held.size && button.classList.remove("on"), 330); audio.efecto("salta"); } if (entra.pasa(`libra${k}`, u, at)) { shake = Math.max(shake, 0.2); if (k) guys.forEach((g) => g.cara("happy", 1.4)); } });
}
/** La cámara de las tomas (null = la de la partida). */
function plano() {
  if (u === null || u >= E.prende) return null; const k = calm ? 0.5 : paso(u, 0, E.ace);
  if (u < E.ace) return { x: 0.2, y: 3.1 - k * 1.1, z: -1, w: 11 - k * 2.6, h: 9.5 - k * 2.6, yaw: 0.72 - k * 0.42, tilt: 0.1 + k * 0.03, dist: 18 };
  const s = u < E.sabo ? -1 : 1, q = calm ? 0.5 : (u - (s < 0 ? E.ace : E.sabo)) / 1100; return { x: s * (mundo.TX - 0.1), y: 1.42, z: 0, w: 2.7 - q * 0.35, h: 2.6 - q * 0.35, yaw: s * (-0.32 + q * 0.16), tilt: 0.02, dist: 9 };
}

// ---------- La cuerda ----------
let th = R.QUIETA * TAU, vel = 0, on = 0, heat = 0, tono = 0, zumbo = 0; const manos = [V(), V()];
function gira(t, dt, ms) {
  const v = muestra ?? (playing() ? room.view : null), live = v?.phase === "play" && !ended; let to = th, want = v && !ended && v.phase !== "fin" ? 1 : v ? 0 : 0.8; if (u !== null && u < E.prende) want = 0;
  if (live) {
    const q = v.vueltas.find((c) => t <= c.at) ?? v.vueltas.at(-1); if (q) { to = (R.giro(q, t) % 1) * TAU; const d = to - (th % TAU); if (!paused()) { const w = (d < -Math.PI ? d + TAU : Math.max(0, d)) / Math.max(dt, 0.004); vel += (Math.min(w, 16) - vel) * Math.min(1, dt * 20); } th = to; heat = muestra ? 0 : Math.min(3, Math.max(0, (1780 - q.d) / 290));
      if (q.n !== zumbo && q.at - t < 170 && !paused()) { zumbo = q.n; audio.efecto("zum", heat); }
      const k = tono; if (k > nivelVoz) { nivelVoz = k; if (q.n > 3) { big(k === 3 ? T("¡Fuego azul!", "Blue fire!") : T("¡Más rápido!", "Faster!"), 1); audio.efecto("rapido"); } } audio.apura(heat / 3); }
  } else { // Descansa meciéndose atrás de ellas
    const rest = R.QUIETA * TAU + Math.sin(ms / 700) * 0.09; let d = rest - (th % TAU); if (d < -0.4) d += TAU; vel += ((d > 0.4 ? 3.2 : d * 3) - vel) * Math.min(1, dt * 5); th = (th + vel * dt + TAU) % TAU; vel = Math.max(-4, vel); heat = 0;
  }
  on += (want - on) * Math.min(1, dt * (want > on ? 2.4 : 4));
  // Ace y Sabo: los brazos siguen el círculo
  [ace, sabo].forEach((g, j) => {
    const s = j ? 1 : -1, face = u !== null && u < E.prende && u >= E.ace ? -s * 0.3 + yaw : j ? -0.95 + yaw * 0.85 : 0.95; g.root.rotation.y = face; g.root.position.set(s * mundo.TX, mundo.CAJA + Math.max(0, Math.cos(th)) * -0.02, 0); g.anima(ended || v?.phase === "fin" ? "cheer" : "idle"); g.update(dt); const c = Math.cos(th), sn = Math.sin(th);
    turn(g, "spine", X, 0.06 - c * 0.07 * (live ? 1 : 0.3)); if (!ended) { const grip = a2.set(s * (mundo.TX - 0.42), HY - 0.16 - c * 0.13, 0.16 - sn * 0.13).clone(); for (const k of ["L", "R"]) { apunta(g, `upper${k}`, `fore${k}`, grip); apunta(g, `fore${k}`, `hand${k}`, grip); } }
    g.bones.handL.getWorldPosition(manos[j]); g.bones.handR.getWorldPosition(a1); if (a1.distanceTo(a0.set(s * L, HY, 0)) < manos[j].distanceTo(a0)) manos[j].copy(a1);
  });
  if (Math.abs(heat - tono) > 0.62) tono = Math.round(heat); mundo.cuerda({ th, vel: Math.abs(vel), on, heat: tono, manos, fiesta: ended }, dt, ms);
}
/** ¿Le dio? Lo dice la sala; mientras contesta se adivina: tú al instante (tu botón), los demás tantito después. */
function juicio(v, t) {
  if (!v || v.phase === "intro" || v.phase === "empate") return;
  for (const q of v.vueltas) {
    if (t < q.at) continue; let got = vistas.get(q.n); if (!got) vistas.set(q.n, (got = []));
    if (q.n > passed) { passed = q.n; if (v.players.some(alive) || q.r) { $("cuenta").children[0].textContent = passed; $("cuenta").classList.remove("bump"); void $("cuenta").offsetWidth; $("cuenta").classList.add("bump"); } shake = Math.max(shake, 0.12); }
    v.players.forEach((p, i) => {
      if (!guys[i] || !p.in) return; const known = q.r?.[i], own = i === me() && !HASH.has("solo"); let r = known;
      if (r === undefined && got[i] === undefined) { if (p.out !== null) return; if (own) r = veredicto(saltos, q.at); else if (t > q.at + 210) r = veredicto(p.s ? [p.s] : [], q.at); }
      if (r === undefined || got[i] === r) return; const was = got[i]; got[i] = r;
      if (was !== undefined && (was === 3) === (r === 3)) return; // ya se enseñó lo mismo
      if (r === 3) quema(i, own); else if (was === 3) { vuelve(guys[i], p); guys[i].hollin = 0; if (own) myOut = false; } else if (r === 2) { if (own || me() < 0) pop(V(laneX(i), 1.9, 0), T("¡Por un pelo!", "So close!"), 2); if (own) audio.efecto("pelo"); guys[i].cara("ouch", 0.45); }
    });
  }
  for (const n of vistas.keys()) if (n < passed - 8) vistas.delete(n);
}
function veredicto(list, at) { const j = list.find((q) => R.libra(q, at)); return !j ? 3 : at - j.a <= R.PIE + R.PELO ? 2 : 1; }
function quema(i, own) {
  const g = guys[i]; g.lugar = undefined; const at = V(laneX(i), 0.45, 0.1), to = charco(g); g.vuelo = { k: 0, to, de: V(laneX(i), g.y, 0) }; g.anima("panic"); g.cara("ouch"); g.puff = 0;
  mundo.dibujo("boom", at, { de: 0.6, a: 2.1, vida: 0.26, detras: false }); mundo.dibujo("aro", at, { de: 0.5, a: 2.8, vida: 0.32, color: "#ffb24a", alpha: 0.8, detras: false }); brillos(at, 20, ["#ffd23a", "#ff7a2e", "#ffffff"], { up: 4.4, spread: 3.4, size: 0.32, life: 0.7 }); mundo.humo(at, 3, { size: 0.65, color: "hollin", up: 1.2, spread: 1.4, vida: 0.7 });
  audio.efecto("quema"); if (own || me() < 0) shake = Math.max(shake, own ? 1 : 0.5); if (own) { myOut = true; navigator.vibrate?.([60, 40, 220]); big(T("¡Fuera!", "You're out!"), 1.6, true); }
}

// ---------- Cada cuadro ----------
let DIST = 12; let view = null, last = performance.now(); const PTS = [V(-5, 0, 0.2), V(4.7, 0, 0.2), V(-4.6, 2.55, 0), V(4.6, 2.6, 0), V(0, 2.95, 0), V(-1.6, 0, 1.6), V(1.8, 0, 1.6)], right = V(), fwd = V(), upv = V(), cam = V();
/** La cámara va en diagonal. Busca sola el centro y el tamaño para que quepan Ace, Sabo y la cuerda completa. */
function encaja(y, tilt, pts) {
  const at = V(0, 1.3, 0); let w = 1, h = 1; fwd.set(-Math.sin(y) * Math.cos(tilt), -Math.sin(tilt), -Math.cos(y) * Math.cos(tilt)); right.set(Math.cos(y), 0, -Math.sin(y)); upv.crossVectors(right, fwd);
  for (let k = 0; k < 4; k++) { cam.copy(at).addScaledVector(fwd, -DIST); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of pts) { a0.copy(p).sub(cam); const d = a0.dot(fwd), a = a0.dot(right) / d, b = a0.dot(upv) / d; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); } at.addScaledVector(right, ((x0 + x1) / 2) * DIST).addScaledVector(upv, ((y0 + y1) / 2) * DIST); w = (x1 - x0) * DIST; h = (y1 - y0) * DIST; }
  return { at, w, h };
}
const suave = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
function frameCamera(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pad = !wide && shown($("pad")), pnl = shown($("panel"));
  const free = { top: ended ? 20 : MIRA || wide ? 8 : 70, bottom: pnl && !wide ? H - pnl.top + 6 : pad ? H - pad.top + 6 : 10, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  const asp = (W - free.left - free.right) / (H - free.top - free.bottom), k = suave((asp - 0.62) / 0.95), y = 0.98 - k * 0.52, tilt = 0.33 - k * 0.18; DIST = 15 - k * 3; let goal;
  if (ended) { const g = guys[(room.places ?? R.places(room.view))[0].seat]; goal = { x: g.root.position.x, y: 1, z: 0, w: 3, h: 2.9, yaw: y, tilt: tilt * 0.7 }; }
  else { const f = encaja(y, tilt, PTS), extra = Math.max(0, f.w / asp - f.h); goal = { x: f.at.x, y: f.at.y + Math.min(1.5, extra * 0.3), z: f.at.z, w: f.w, h: f.h + 0.3 + Math.min(1, extra * 0.2), yaw: y, tilt }; }
  const p = plano(); if (p) { DIST = p.dist; view = { ...goal, ...p, ...entra.libre }; corte = true; } else if (!view || corte) { view = { ...goal, ...free }; corte = false; } const e = p ? 0 : 1 - Math.exp(-(calm ? 60 : 4) * dt); for (const [key, val] of Object.entries({ ...goal, ...free })) view[key] += (val - view[key]) * e; yaw = view.yaw; mundo.fondo.rotation.y = yaw;
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : shake * shake * 0.12, ms = performance.now(), at = V(view.x, view.y, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: DIST }, view);
  camera.position.set(at.x + Math.sin(yaw) * Math.cos(view.tilt) * DIST, at.y + Math.sin(view.tilt) * DIST + Math.sin(ms / 17) * q, at.z + Math.cos(yaw) * Math.cos(view.tilt) * DIST); at.x += Math.sin(ms / 13) * q; camera.lookAt(at); camera.updateMatrixWorld();
  // Los nombres: el de quien juega, al frente de sus pies; el de quien cayó al mar, arriba de su cabeza. Nunca uno encima de otro (se recorren lo justo).
  const puestos = [], frente = 0.62;
  tags.map((g, i) => {
    const w = guys[i]; g.hidden = !ended && Boolean(w.vuelo); if (g.hidden) return null; if (ended && w.agua) { g.hidden = true; return null; } // en el podio las del mar quedan atrás de quien ganó
    const p = w.agua || w.vuelo ? w.root.position : a2.set(laneX(i), 0, 0), [x, y2] = w.agua ? project(a1.set(p.x, 1.62, p.z)) : project(a1.set(p.x + Math.sin(yaw) * frente, 0, p.z + Math.cos(yaw) * frente));
    if (ended) { const q = enPodio(g, x, y2); return q && { g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: true }; }
    const a = g.offsetWidth, h = g.offsetHeight; return { g, x: Math.min(W - a / 2 - 4, Math.max(a / 2 + 4, x)), y: w.agua ? y2 - h : y2 + 3, w: a, h, mar: w.agua };
  }).filter(Boolean).sort((a, b) => (a.mar ? b.mar ? b.y - a.y : 1 : b.mar ? -1 : a.y - b.y)).forEach((t) => {
    if (!t.podio) for (let n = 0; n < 4; n++) { const o = puestos.find((q) => Math.abs(q.x - t.x) < (q.w + t.w) / 2 + 5 && t.y < q.y + q.h + 5 && q.y < t.y + t.h + 5); if (!o) break; t.y = t.mar ? o.y - t.h - 6 : o.y + o.h + 6; }
    puestos.push(t); t.g.style.setProperty("--at", `translate(${t.x}px,${t.y}px) translateX(-50%)`);
  });
}
function script(t0) {
  const v = playing() ? room.view : null; $("cuenta").hidden = !v || ended || v.phase === "intro"; if (!v || ended) return; const t = now(), own = v.players[me()], standing = v.players.filter(alive).length;
  const extra = v.heat ? T(`Desempate ${v.heat}`, `Tiebreak ${v.heat}`) : "";
  if (paused()) { say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), extra); $("pad").classList.add("no"); return; }
  if (v.phase === "intro" || v.phase === "empate") {
    const left = Math.ceil((v.until - t) / 1000); say(v.phase === "empate" ? tied(v) : T("Salta la cuerda sin quemarte", "Jump the rope, don't get burned"), extra || (v.phase === "intro" ? T("Así se juega", "How to play") : ""));
    if (left !== countdown && left <= 3 && left > 0) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left;
  }
  if (v.phase === "play") {
    const left = Math.ceil((v.wait - t) / 1000); if (left > 0 && left !== countdown) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left;
    say(own && !own.in ? sacri.mirando() ?? T("Mirando el desempate…", "Watching the tiebreak…") : own && (myOut || !alive(own)) ? T("Fuera · mirando", "Out · watching") : v.heat ? T("¡Desempate!", "Tiebreak!") : T(`Quedan ${standing}`, `${standing} left`), own && (myOut || !alive(own)) ? T(`Quedan ${standing}`, `${standing} left`) : "");
  }
  if (v.phase === "fin") say(T("¡Se acabó!", "That's it!"), extra);
  $("pad").classList.toggle("no", !puedo(v) && muestra?.phase !== "play"); $("pad").classList.toggle("fue", me() >= 0 && !HASH.has("solo") && v.phase !== "intro" && !alive(v.players[me()]));
}
function tied(v) { const names = v.players.flatMap((p, i) => (p.in ? [i === me() ? T("tú", "you") : room.seats[i].name] : [])), end = names.pop(); return T(`Otra vez: ${names.join(", ")} y ${end}`, `Again: ${names.join(", ")} and ${end}`); }
/** Qué tan alto va en ese salto: mientras lo mantiene, crece. */
function altura(j, t) { if (!j) return 0; const e = t - j.a, D = R.dura(j.h ?? Math.min(R.AGARRA, Math.max(0, e))), u = e / D; return u <= 0 || u >= 1 ? 0 : (0.6 + ((D - R.CORTO) / (R.LARGO - R.CORTO)) * 0.6) * 4 * u * (1 - u); }
const tizne = new THREE.Color("#3a3246"), blanco = new THREE.Color("#ffffff");
function move(dt, t, ms) {
  const v = muestra ?? (playing() ? room.view : null);
  guys.forEach((g, i) => {
    const p = v?.players[i], own = i === me() && !HASH.has("solo") && !muestra, sh = shadows[i]; g.hollin += ((g.vuelo || g.agua ? 1 : 0) - g.hollin) * Math.min(1, dt * (g.vuelo ? 9 : 2)); for (const m of g.piel) m.color.copy(blanco).lerp(tizne, g.hollin * 0.8);
    if (g.vuelo) { // ¡Quemada! Sale disparada dando vueltas y cae al mar
      const f = g.vuelo; f.k = Math.min(1, f.k + dt / 1.55); const k = f.k; g.root.position.lerpVectors(f.de, f.to, k); g.root.position.y = f.de.y + (f.to.y - f.de.y) * k + Math.sin(Math.PI * Math.min(1, k * 1.02)) * 4.1; g.root.rotation.set(-k * 11, yaw, g.lado * k * 5); g.update(dt); sh.visible = false;
      if (ms > g.puff && k < 0.98) { g.puff = ms + 38; const c = a0.set(0, 0.5 * SIZE, 0).applyEuler(g.root.rotation).add(g.root.position).clone(); mundo.humo(c, 1, { size: 0.7, color: k < 0.35 ? "hollin" : "humo", up: 0.3, spread: 0.3, vida: 0.95, cerca: 0.12 }); mundo.dibujo("llama", c, { de: 0.55, a: 0.12, vida: 0.24, giro: 0, detras: false }); }
      if (k >= 1) { g.vuelo = null; g.agua = true; g.anima("sit"); g.cara("cry"); mundo.chapuzon(V(f.to.x, -0.3, f.to.z)); audio.efecto("splash"); } return;
    }
    if (g.agua) { const to = charco(g); g.root.position.set(to.x, to.y + Math.sin(ms / 620 + i) * 0.06, to.z); g.root.rotation.set(0, yaw, Math.sin(ms / 800 + i) * 0.06); g.update(dt); sh.visible = false; if (ms > g.puff && !ended) { g.puff = ms + 520; mundo.humo(V(to.x, 0.8, to.z), 1, { size: 0.42, color: "vapor", up: 0.8, spread: 0.15, vida: 1.2, cerca: 0.12 }); } return; }
    const j = own ? saltos.at(-1) : alive(p) ? p.s : null, prev = own ? saltos.at(-2) : null, want = Math.max(altura(j, t), altura(prev, t)), was = g.y; g.y = own ? want : g.y + (want - g.y) * Math.min(1, dt * 34); if (g.y < 0.004) g.y = 0;
    if (was > 0 && g.y === 0) { mundo.humo(V(laneX(i), 0.05, 0.1), 2, { size: 0.42, color: "arena", up: 0.4, spread: 1, vida: 0.35, alpha: 0.75 }); g.baja = 1; if (own) audio.efecto("cae"); }
    g.root.position.set(laneX(i), g.y, 0); g.root.rotation.set(0, yaw * 0.72, 0); if (!ended && v?.phase === "play") g.anima("idle"); if (j && g.y > 0 && v?.phase === "play") g.cara("happy", 0.12); g.update(dt);
    const air = Math.min(1, g.y / 0.4); g.sube += (air - g.sube) * Math.min(1, dt * 22); g.baja = Math.max(0, (g.baja ?? 0) - dt * 6); const k = g.sube;
    if (k > 0.02) { turn(g, "upperL", Z, 0.7 * k); turn(g, "upperR", Z, -0.7 * k); } // salto sencillo: los pies derechitos, solo levanta los brazos
    if (g.baja > 0.02) { const b = Math.sin(g.baja * Math.PI); turn(g, "upperL", Z, 0.5 * b); turn(g, "upperR", Z, -0.5 * b); turn(g, "head", X, 0.14 * b); }
    sh.visible = true; sh.position.x = laneX(i); sh.scale.setScalar(1 - Math.min(0.5, g.y * 0.4)); sh.material.opacity = 0.42 - Math.min(0.22, g.y * 0.2);
    if (i === me()) { mio.visible = !ended && (!v || alive(p)); mio.position.set(laneX(i), 0.016, 0); }
  });
  if (me() < 0 || guys[me()]?.agua || guys[me()]?.vuelo) mio.visible = false;
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew) return; const v = playing() ? room.view : null, t = reloj(v, now());
  entrada(v, t); script(); juicio(v, t); frameCamera(dt); if (!paused() || !v) move(dt, t, ms); gira(t, dt, ms); mundo.mueve(paused() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);

/** En este aparato, sin internet: las mismas reglas y tres que juegan solos (cada uno con su puntería). */
function demo() {
  const n = 4, own = HASH.has("ver") ? -1 : 0, level = Number(HASH.get("d")) || 2, m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: ["@tu", "@roy", "@ana", "@beto"].map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  const s = R.create(n, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Date.now() + 300, { level, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; m.view = JSON.parse(JSON.stringify(R.view(s))); m.places = R.places(s); estado({ ...m }); };
  const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += Math.random(); return (u - 3) / 0.707; }, error = [55, 62, 78, 95], ids = [0, 0, 0, 0], plan = s.players.map(() => new Map()), soltar = [];
  sala = { jugada: (d) => { if (R.move(s, own, d, Date.now())) send(); }, ahora: () => Date.now(), salir() {} };
  setInterval(() => {
    const t = Date.now(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; }
    if (s.phase === "play") s.players.forEach((p, i) => {
      if ((i === own && !HASH.has("solo")) || !p.in || p.out !== null) return;
      for (const q of s.vueltas) { const key = `${q.n}:${s.round}:${Boolean(s.sac?.fin)}`; /* tras un sacrificio cambian las horas */ if (q.r || plan[i].has(key)) continue; const prev = s.vueltas.find((x) => x.n === q.n - 1), err = Math.hypot(error[i], prev ? Math.abs(q.d - prev.d) * 0.16 : 0, q.b !== 1 ? 70 : 0) * gauss(), corto = q.d < 950; plan[i].set(key, { at: q.at - (corto ? 200 : 300) + err, h: corto ? 60 + Math.random() * 60 : R.AGARRA }); }
      for (const x of plan[i].values()) if (!x.done && t >= x.at) { x.done = true; if (R.move(s, i, { j: ++ids[i], a: x.at }, t)) { any = true; soltar.push({ i, j: ids[i], t: x.at + x.h, h: x.h }); } }
    });
    for (let k = soltar.length - 1; k >= 0; k--) if (t >= soltar[k].t) { const x = soltar.splice(k, 1)[0]; any = R.move(s, x.i, { j: x.j, h: x.h }, t) || any; }
    if (sacri.prueba(R, s, t) || any) send();
  }, 16);
  estado(m); send();
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); mundo = crearMundo(stage); c.listo(stage.renderer);
    [ace, sabo] = ["ace", "sabo"].map((k) => { const g = c.crear({ color: COLORES[0], ropa: TRAJES[k].ropa }); g.root.scale.setScalar(GIRA); g.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide)); g.cara("cat"); scene.add(g.root); return g; });
    mio = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.58, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false })); mio.visible = false; scene.add(mio); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await stage.calienta(crew, [ace, sabo, ...guys], mundo.dibujos); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__cuerda = { get room() { return room; }, get guys() { return guys; }, stage, hold, release, get mundo() { return mundo; }, get th() { return th; }, get heat() { return heat; } };
