// «Haki de armadura»: dibujo, botón y sonido. Las reglas (las mismas de la sala) están en haki-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&d=2][&bucle=1]   en este aparato, sin guardar nada, contra tres que juegan solos (así se ve en Studio)
// Todo lo que se ve (muelle, barco, cañones, balas, humo, el metal del haki) se hace con código en mundo.js: el único modelo es Ohara chan.
import * as THREE from "three";
import * as REGLAS from "./haki-reglas.js";
import * as audio from "./haki-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo, templar } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && (/(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] ?? (navigator.language?.toLowerCase().startsWith("es") ? "es" : "en")) === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#f7b733", "#2f8df0", "#e8413a", "#22a862", "#ffffff"], HAKI = ["#8f6bff", "#1a1330", "#d8ccff"];
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
// Un muelle, el mar y el barco de la capitana Buggy (Ohara chan disfrazada) con un cañón para cada una. Las balas salen del barco, suben
// fuera de cuadro y le CAEN encima a cada quien, con su sombra creciendo en las tablas.
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, TOP = 0, SIZE = 0.62, X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
let APEX = 7.5, mundo, buggy, crew, guys = [], shadows = [], blanco, shake = 0; // APEX: siempre un poco arriba de lo que se ve
const LANES = { 2: [-0.8, 0.8], 3: [-1.5, 0, 1.5], 4: [-2.1, -0.7, 0.7, 2.1] };
const laneX = (i) => (LANES[room?.seats.length] ?? LANES[4])[i] ?? 0, canonDe = (i) => ({ 2: [1, 2], 3: [0, 1, 3] })[room?.seats.length]?.[i] ?? i;
const shadowGeo = new THREE.CircleGeometry(0.42, 32).rotateX(-Math.PI / 2), shadowMat = new THREE.MeshBasicMaterial({ color: "#1a0f08", transparent: true, opacity: 0, depthWrite: false });
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
/** Se pone (o se quita) el haki: el metal le sube de los pies a la cabeza (`move` lo anima). */
function armor(g, on) {
  if (g.duro === on) return; g.duro = on; if (!on) return;
  const c = V(g.root.position.x, g.h * 0.5, 0); mundo.dibujo("aro", c, { de: g.h * 0.5, a: g.h * 1.35, vida: 0.24, color: "#a24bff", alpha: 0.75 }); if (!calm) brillos(c, 12, HAKI, { up: 2.6, spread: 2.4, size: 0.26, life: 0.4, grav: 0 });
}

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], ended = false, seenPhase = "", countdown = 9;
let myOn = false, myHist = [[0, false]], myStun = 0, lastSend = 0, myOut = false;
const SOLA = HASH.has("solo"), items = new Map(), fired = new Set();
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
const alive = (p) => p && p.in && p.out === null;
/** El historial de haki de esa persona: el tuyo, o lo que la sala dijo de las demás. */
const historia = (p, i) => (i === me() && !SOLA && !muestra ? myHist : [[0, false], ...(p.ya ? [[p.ya, true]] : []), ...(p.fin ? [[p.fin, false]] : [])]), puesto = (p, i, t) => R.desde(historia(p, i), t) !== null;
/** La vida que se ve: la de la sala y, desde que la contó, lo que se va gastando con el haki (nunca sube). */
function vidaOf(v, i, t) {
  const p = v.players[i]; if (!alive(p) || v.phase !== "play" || paused()) return p.vida;
  const on = puesto(p, i, t), dt = Math.max(0, Math.min(t, v.until) - v.done) / 1000;
  return Math.max(0, p.vida - (on ? R.GASTO * dt : 0));
}

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root); for (const m of shadows) scene.remove(m); $("tags").replaceChildren(); guys = []; tags = []; shadows = [];
  room.seats.forEach((s, i) => {
    const color = COLORES[s.color] ?? COLORES[0], g = crew.crear({ color }), own = i === me(); g.root.position.set(laneX(i), TOP, 0); g.root.scale.setScalar(SIZE); scene.add(g.root);
    g.update(0.001); g.root.updateMatrixWorld(true); g.h = new THREE.Box3().setFromObject(g.root, true).max.y - TOP; g.metal = templar(g, g.h); Object.assign(g, { duro: false, k: 0, fuerza: 0, hunde: 0, cae: 9, luz: 0, rayo: 0, mira: 0 }); guys.push(g);
    const sh = new THREE.Mesh(shadowGeo, shadowMat.clone()); sh.position.set(laneX(i), TOP + 0.02, 0.05); sh.visible = false; scene.add(sh); shadows.push(sh);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name), el("div", { className: "vida" }, el("i"))); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push({ t, bar: t.lastChild });
  });
  if (me() >= 0) document.documentElement.style.setProperty("--me", COLORES[room.seats[me()].color] ?? COLORES[0]);
  for (const it of items.values()) mundo.guarda(it.m); items.clear();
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
/** El sacrificio: el botón y la animación (motor/sacrificio.js). */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags.map((g) => g.t ?? g), real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, esconde: (i) => { if (shadows[i]) shadows[i].visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const box = new THREE.Vector3(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(at, text, k) { if (calm) return; const [x, y] = project(at), e = el("div", { className: `pop k${k}`, textContent: text }); e.style.setProperty("--y", `${y}px`); $("pops").append(e); const m = e.offsetWidth * 0.6 + 6; e.style.setProperty("--x", `${Math.max(m, Math.min(innerWidth - m, x))}px`); setTimeout(() => e.remove(), 950); }

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com\u200b/juegos", "Go to oharatcg.com\u200b/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Un aro se cierra sobre ti: toca cuando llegue a lo VERDE y es ¡PERFECTO!, no pierdes nada. En lo AMARILLO, ¡bien!, pierdes poquito. Muy pronto pierdes más, y sin haki te pega.", "A ring closes in on you: tap when it reaches GREEN for a PERFECT, no life lost. YELLOW is good and costs a little. Too early costs more, and without haki you get hit.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "parada" : "paradas"}`, `${p.score} ${p.score === 1 ? "block" : "blocks"}`), (room.view?.players[p.seat]?.perf ?? 0) ? T(`${room.view.players[p.seat].perf} perf.`, `${room.view.players[p.seat].perf} perf.`) : "", b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("pad").hidden = true; $("say").hidden = true; said = "";
  guys.forEach((g, i) => { const first = i === won.seat; armor(g, false); g.cae = 9; g.fallen = false; g.anima(first ? "dance" : "stand"); g.cara(first ? "happy" : "open"); });
  audio.volumen(0.12); audio.efecto("gana"); const at = guys[won.seat].root.position; for (let k = 0; k < 7; k++) setTimeout(() => brillos(V(at.x, at.y + 1.6, at.z), 22, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  $("pad").hidden = me() < 0 || MIRA || ended;
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { guys[i]?.gesto("arriba", 0.5); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return paint(now()); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); const v = m.view, own = v.players[me()];
  if (own && own.stun > myStun) myStun = own.stun;
  if (seenPhase !== `${v.phase}${v.round}`) { seenPhase = `${v.phase}${v.round}`; phase(v); }
  // Quedó fuera (la sala lo dice): se cae.
  v.players.forEach((p, i) => { const g = guys[i]; if (!g) return; const outNow = v.phase !== "intro" && v.phase !== "empate" && p.in && p.out !== null; if (outNow && !g.fallen) { g.fallen = true; armor(g, false); g.anima("sit"); g.cara("cry"); if (i === me()) { myOut = true; big(T("¡Fuera!", "You're out!"), 1.6, true); audio.efecto("fuera"); navigator.vibrate?.(300); } } if (!outNow && g.fallen && (v.phase === "empate" || v.phase === "intro")) { g.fallen = false; g.anima(p.in ? "idle" : "chin"); } });
}
let quieto = false;
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; if (paused()) audio.volumen(0.06); else audio.volumen(0.3); }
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
const canHaki = (v) => v && v.phase === "play" && !paused() && alive(v.players[me()]) && !myOut && now() < v.until && now() >= myStun && now() >= v.wait;
function steer(t = now()) {
  if (me() < 0 || !guys[me()] || ended) return; const v = playing() ? room.view : null, live = v?.phase === "play";
  const want = held.length > 0 && (!live || canHaki(v)); // esperando: se vale practicar
  if (want === myOn) return;
  myOn = want; if (want || !live) armor(guys[me()], want); audio.efecto(want ? "haki" : "suelta"); if (want) navigator.vibrate?.(12);
  if (!live) return;
  if (want) blanco.sella(v, t); R.pulsa(myHist, want, t, v.shots); if (myHist.length > 60) myHist.shift(); lastSend = Date.now(); sala.jugada({ h: want ? 1 : 0, t });
}
/** La hora en que de verdad tocaste (el navegador avisa un poco después si estaba dibujando). */
const cuando = (e) => now() - (e?.timeStamp ? Math.min(80, Math.max(0, performance.now() - e.timeStamp)) : 0);
function hold(id, e) { audio.abrir(); release(id, null, false); held.push(id); lit(); steer(cuando(e)); }
function release(id, e, go = true) { const i = held.indexOf(id); if (i >= 0) held.splice(i, 1); if (go) { lit(); steer(cuando(e)); } }
const button = $("pad").querySelector(".haki"), lit = () => button.classList.toggle("on", held.length > 0);
// Toda la pantalla es el botón (menos el sonido, los links y el resultado).
addEventListener("pointerdown", (e) => { if (e.target.closest?.("#mute,a,#panel,#load") || (e.pointerType === "mouse" && e.button)) return; e.preventDefault(); hold(`p${e.pointerId}`, e); }, { passive: false });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => release(`p${e.pointerId}`, e));
const KEYS = new Set(["Space", "ArrowUp", "ArrowDown", "KeyH", "Enter", "KeyW", "KeyS"]);
addEventListener("keydown", (e) => { if (!KEYS.has(e.code)) return; e.preventDefault(); if (!e.repeat) hold(e.code, e); });
addEventListener("keyup", (e) => { if (KEYS.has(e.code)) release(e.code, e); });
// Cambió de app o de pestaña: nunca se queda con el haki «pegado».
const letGo = () => { held.length = 0; lit(); steer(); };
addEventListener("blur", letGo); document.addEventListener("visibilitychange", () => document.hidden && letGo());

// ---------- El blanco ----------
/** En el piso, a los pies de TU Ohara chan, delgado y tenue (dueño 2026-12-26: «abajo de la persona y no tan llamativo, sutil»). Está hecho con
 *  los MISMOS números de las reglas: `radio(ms)` = dónde va el aro cuando a la bala le faltan `ms`. Cierra siempre a la misma velocidad, venga
 *  rápido o lento la bala. Verde = perfecto · amarillo = bien · afuera = muy pronto. Al tocar se queda un momento donde te pusiste dura. */
function crearBlanco() {
  const CIERRA = 0.44, PASO = 0.00115, LEJOS = 620, ADELANTO = 18, HONDO = 1.9; // ADELANTO = lo que tarda la pantalla en enseñar el cuadro · HONDO = estirado hacia la cámara: tan de lado, un círculo de verdad se ve como una raya
  const radio = (ms) => Math.max(0.15, CIERRA + ms * PASO), c = (x) => ({ value: new THREE.Color(x) });
  const u = { uF: { value: [9, 9, 9] }, uSello: { value: new THREE.Vector2(9, 0) }, uTono: c("#fff"), uVer: { value: 0 }, uZona: { value: 0 }, uPx: { value: 1 }, uV: c("#35e08a"), uA: c("#ffd34a"), uT: c("#2a1608") };
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.7), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: "varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `varying vec2 p;uniform float uF[3],uVer,uZona,uPx;uniform vec2 uSello;uniform vec3 uTono,uV,uA,uT;
    const float R0=${radio(R.MARGEN - R.TARDE).toFixed(4)},R1=${radio(R.PERFECTO).toFixed(4)},R2=${radio(R.BIEN).toFixed(4)};
    float b;float aro(float d,float r,float px){float w=b*px*uPx;return 1.-smoothstep(w,w+b*1.2,abs(d-r));}
    void pon(inout vec4 o,vec3 c,float a){o.rgb=mix(o.rgb*o.a,c,a)/max(.0001,a+o.a*(1.-a));o.a=a+o.a*(1.-a);}
    void main(){float d=length(p);b=fwidth(d);vec4 o=vec4(0.);
      float g=smoothstep(R1-b,R1+b,d)*(1.-smoothstep(R2-b,R2+b,d)),v=smoothstep(R0-b,R0+b,d)*(1.-smoothstep(R1-b,R1+b,d));
      pon(o,uA,g*(.16+.14*step(.5,uZona)*step(uZona,1.5)));pon(o,uV,v*(.3+.25*step(1.5,uZona)));pon(o,uT,max(aro(d,R2,.9),aro(d,R1,.9))*.14);pon(o,mix(uA,vec3(1.),.35),aro(d,R2,.35)*.75);pon(o,uV,aro(d,R1,.35)*.75);o.a*=uVer;
      for(int i=0;i<3;i++){float r=uF[i];if(r>8.)continue;float e=1.-smoothstep(.95,1.14,r);vec3 c=r<R1?uV:r<R2?uA:vec3(1.);pon(o,uT,aro(d,r,1.7)*e*.4);pon(o,mix(c,vec3(1.),.3),aro(d,r,.8)*e*.95);}
      pon(o,uTono,aro(d,uSello.x,1.)*uSello.y*.9);
      if(o.a<.004)discard;gl_FragColor=o;
      #include <colorspace_fragment>
    }` })); piso.rotation.x = -Math.PI / 2; piso.scale.y = HONDO; piso.renderOrder = 1; piso.frustumCulled = false; piso.visible = false; scene.add(piso); let sello = 0, antes = performance.now();
  return {
    radio, get faltan() { return u.uF.value; },
    /** `faltan` = cuántos ms le faltan a cada bala que te viene. */
    pinta(faltan, x) {
      const ms = performance.now(), dt = Math.min(0.05, (ms - antes) / 1000); antes = ms; const l = faltan.map((f) => f - ADELANTO).filter((f) => f < LEJOS).sort((a, b) => a - b).slice(0, 3);
      for (let i = 0; i < 3; i++) u.uF.value[i] = i < l.length ? radio(l[i]) : 9; const f = l[0] ?? 999; u.uZona.value = f <= R.PERFECTO ? 2 : f <= R.BIEN ? 1 : 0; u.uPx.value = stage.renderer.getPixelRatio();
      u.uVer.value += ((l.length ? 1 : 0) - u.uVer.value) * Math.min(1, dt * (l.length ? 14 : 7)); sello = Math.max(0, sello - dt / 0.4); u.uSello.value.y = Math.min(1, sello * 2);
      piso.visible = (u.uVer.value > 0.01 || sello > 0) && !ended; piso.position.set(x, TOP + 0.02, 0.05);
    },
    /** Tocaste: se queda marcado dónde iba el aro y de qué zona fue. */
    sella(v, t) { const d = v.shots.filter((q) => !q.r && q.at + R.TARDE >= t).sort((a, b) => a.at - b.at)[0]; if (!d || d.at - t > LEJOS) return; const f = d.at - t; sello = 1; u.uSello.value.x = radio(f); u.uTono.value.copy(f <= R.PERFECTO ? u.uV.value : f <= R.BIEN ? u.uA.value : new THREE.Color("#ff6a5a")); },
  };
}

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): el barco con el nombre · la capitana Buggy da la orden · una bala de muestra que las cuatro regresan · 3, 2, 1. */
const entra = crearEntrada(), E = { buggy: 2400, juego: 4200, fuego: 4500, pega: 6000 }; let u = null, muestra = null, corte = false;
function entrada(v, t) {
  u = entra.va(v, t, R.INTRO); muestra = null; if (u === null) return;
  entra.pinta(u, { cine: E.juego, titulo: { de: 350, a: E.buggy - 100, chico: T("Ponte dura con el", "Harden up with"), grande: T("Haki de armadura", "Armament Haki") }, fichas: [{ de: E.buggy + 120, a: E.juego - 60, chico: T("Al cañón, la capitana", "Manning the cannons, Captain"), grande: "Buggy" }] });
  if (entra.pasa("sube", u, 500)) audio.efecto("lanza"); if (entra.pasa("buggy", u, E.buggy)) audio.efecto("entra"); if (entra.pasa("orden", u, E.juego - 620)) { buggy.orden = 1; audio.efecto("mecha", true); } if (entra.pasa("corta", u, E.juego)) entra.destello("#fff", 0.6);
  if (u < E.juego || u > E.pega + 900) return;
  // La jugada de muestra: una bala de verdad, con la hora inventada, y todas en verde.
  const at = t - u + E.pega, ya = at - 60; muestra = { phase: "play", shots: [{ id: -1, at, f: E.pega - E.fuego, r: t >= at ? v.players.map(() => 3) : null }], players: v.players.map((p) => ({ ...p, in: true, out: null, ya, fin: at + 260 })) };
  if (entra.pasa("dura", u, E.pega - 60)) { button.classList.add("on"); setTimeout(lit, 340); audio.efecto("haki"); if (me() >= 0) blanco.sella({ shots: [{ at }] }, ya); }
}
/** La cámara de las tomas (null = la de la partida). */
function plano() {
  if (u === null || u >= E.juego) return null; const k = calm ? 0.5 : paso(u, 0, E.buggy);
  if (u < E.buggy) return { x: 3.5 - k * 3.5, y: (innerWidth < innerHeight ? 4.6 : 8.4) + (1 - k) * 1.1, z: -33, w: 27 - k * 7, h: 25 - k * 5, dist: 44, tilt: 0.02 };
  const q = calm ? 0.5 : (u - E.buggy) / (E.juego - E.buggy); buggy.root.getWorldPosition(regreso); return { x: regreso.x + 0.1, y: regreso.y + 1.5, z: regreso.z, w: 5.2 - q * 1.1, h: 5 - q * 1.1, dist: 14, tilt: 0.02 };
}

// ---------- Las balas ----------
const target = (i) => V(laneX(i), TOP + guys[i].h + mundo.R * 0.7, 0.05), regreso = V();
/** Dónde va la bala en `u` (0 = sale del cañón, 1 = llega a la cabeza): sube de frente hasta salir de cuadro y cae casi derecho. */
function flight(a, b, u, out) {
  const e = 1 - (1 - u) ** 2.6; out.x = a.x + (b.x - a.x) * e; out.z = a.z + (b.z - a.z) * e;
  if (u < 0.5) { const k = 1 - 2 * u; out.y = APEX - (APEX - a.y) * k * k; } else { const k = 2 * u - 1; out.y = APEX - (APEX - b.y) * k ** 1.7; }
  return out;
}
/** Qué le pasó con esa bala (null = todavía puede salvarse): lo dice la sala; mientras no contesta, se adivina con la MISMA cuenta. */
function guess(v, d, seat, t) {
  if (d.r) return d.r[seat]; const p = v.players[seat]; if (!alive(p)) return 0;
  const r = R.veredicto(historia(p, seat), d.at); return r === 2 && t < d.at + R.TARDE ? null : r;
}
function happen(it, r, v, t) {
  const g = guys[it.seat], own = it.seat === me(), loud = own || me() < 0, at = target(it.seat), head = V(at.x, g.h * 0.98, 0.25);
  // Con haki: choca contra el metal. Se hace pedazos, o si fue en el último instante, regresa entera al barco.
  if (r === 1 || r === 3 || r === 4) {
    const oro = r === 3, tarde = r === 4; g.luz = 1; g.hunde = 1; g.cara("cat", 0.5); g.k = Math.max(g.k, 0.9);
    mundo.dibujo(oro ? "oro" : "golpe", head, { de: 0.7, a: oro ? 2.2 : 1.6, vida: 0.16, detras: false }); mundo.dibujo("aro", head, { de: 0.5, a: oro ? 3 : 1.9, vida: 0.26, color: oro ? "#ffd23a" : "#c7a6ff", alpha: 0.8, detras: !oro });
    brillos(at, oro ? 22 : 14, oro ? ["#fff6c4", "#ffc933", "#ffffff"] : ["#fff6c4", "#a98bff", "#ffffff"], { up: 4.4, spread: 4.2, size: 0.3, life: 0.5 }); for (const s of [-1, 1]) mundo.humo(V(at.x + s * 0.4, 0.08, 0.25), 2, { size: 0.5, up: 0.4, spread: 1.6, vida: 0.45 });
    if (oro) { it.back = t; audio.efecto("perfecto", loud); } else { it.m.visible = false; mundo.rompe(at, 9); audio.efecto("clang", loud); }
    if (own || (loud && oro)) pop(at.clone().add(V(0, 0.5, 0)), oro ? T("¡PERFECTO!", "PERFECT!") : `${tarde ? T("¡Muy pronto!", "Too early!") : T("¡Bien!", "Good!")} −${R.CUESTA[r]}`, oro ? 3 : tarde ? 4 : 1); if (own) { shake = oro ? 0.8 : 0.5; navigator.vibrate?.(oro ? [18, 30, 30] : 20); }
  }
  // Sin haki: explota en su cabeza, la tumba y la deja tiznada.
  if (r === 2) {
    it.m.visible = false; g.cae = 0; g.metal.uHollin.value = 1; g.cara("ouch", 1.1); mundo.dibujo("boom", head, { de: 1, a: 3, vida: 0.34, detras: false }); mundo.humo(at, 6, { size: 1.1, color: "hollin", up: 1.8, spread: 1.3, vida: 0.9 }); brillos(at, 12, ["#ffd23a", "#ff7a2e", "#ffffff"], { up: 3.4, spread: 3.4, size: 0.32, life: 0.6 }); audio.efecto("golpe", loud);
    const tag = tags[it.seat]?.t; tag?.classList.remove("golpe"); void tag?.offsetWidth; tag?.classList.add("golpe"); if (loud) pop(at.clone().add(V(0, 0.5, 0)), `−${R.GOLPE}`, 2); if (own) { shake = 1; myStun = Math.max(myStun, it.d.at + R.ATURDE); navigator.vibrate?.(180); }
  }
}
const place = V();
function shots(t) {
  const v = muestra ?? (playing() ? room.view : null), seen = new Set(), stop = paused(), faltan = [];
  if (v && v.phase === "play") for (const d of v.shots) {
    const fire = d.at - d.f, k = `${d.id}`;
    if (t >= fire && !fired.has(k) && !stop && t - fire < 400) { fired.add(k); v.players.forEach((p, i) => p.in && mundo.dispara(canonDe(i))); buggy.orden = 1; audio.efecto("cañon", me() < 0); shake = Math.max(shake, 0.18); }
    for (let seat = 0; seat < v.players.length; seat++) {
      const p = v.players[seat]; if (!guys[seat] || !p.in) continue; const key = `${d.id}:${seat}`; let q = (t - fire) / d.f; if (d.o != null) q = Math.max(q, d.o); if (q < 0) continue;
      let it = items.get(key); if (!it) { if (!alive(p) && !d.r?.[seat]) continue; it = { d, seat, m: mundo.saca(), r: null, back: 0, from: mundo.boca(canonDe(seat)), puff: 0 }; items.set(key, it); }
      it.d = d; seen.add(key);
      if (it.r === null && t >= d.at && !stop) { it.r = guess(v, d, seat, t); if (it.r === 0) it.m.visible = false; if (it.r) happen(it, it.r, v, t); }
      else if (it.r !== null && d.r && !it.fixed && d.r[seat]) { it.fixed = true; if ((d.r[seat] === 2) !== (it.r === 2)) { it.r = d.r[seat]; if (it.r === 3) it.m.visible = true; happen(it, it.r, v, t); } } // la sala dijo otra cosa
      const sh = shadows[seat], fall = Math.max(0, Math.min(1, q) * 2 - 1);
      if (sh && it.r === null) { sh.visible = true; sh.scale.setScalar(1.5 - fall * 0.5); sh.material.opacity = 0.06 + fall * 0.5; sh.userData.t = t; if (seat === me() && alive(p)) faltan.push(d.o != null && t < v.wait ? (1 - q) * d.f : d.at - t); }
      if (!it.m.visible) continue;
      const b = target(seat);
      if (it.back) { const u = (t - it.back) / 620, to = mundo.boca(canonDe(seat)); if (u >= 1) { it.m.visible = false; mundo.pegaBarco(to); buggy.uy = 1; audio.efecto("lejos", it.seat === me() || me() < 0); continue; } it.m.position.lerpVectors(b, to, u); it.m.position.y += Math.sin(u * Math.PI) * 3.2; if (t - it.puff > 45) { it.puff = t; mundo.dibujo("aro", it.m.position, { de: 0.5, a: 1.1, vida: 0.25, color: "#ffd23a" }); } continue; }
      place.copy(it.m.position); flight(it.from, b, Math.min(1, q), it.m.position); it.m.rotation.x = t / 160;
      if (!stop && q < 0.5 && t - it.puff > 55) { it.puff = t; mundo.humo(it.m.position, 1, { size: 0.9, up: 0.1, spread: 0.1, vida: 0.5, cerca: 0.05 }); }
      const stretch = q > 0.5 && !stop ? Math.min(0.16, fall * 0.2) : 0; it.m.scale.set(mundo.R * (1 - stretch * 0.4), mundo.R * (1 + stretch), mundo.R * (1 - stretch * 0.4));
    }
  }
  blanco.pinta(ended || me() < 0 ? [] : faltan, me() < 0 ? 0 : laneX(me()));
  for (const sh of shadows) if (sh.visible && sh.userData.t !== t) sh.visible = false; // ninguna bala cayendo ahí
  for (const [key, it] of items) if (!seen.has(key)) { mundo.guarda(it.m); items.delete(key); }
}

// ---------- Cada cuadro ----------
let view = null, last = performance.now(); const sky = new THREE.Vector3();
function frameCamera(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pad = shown($("pad")), pnl = shown($("panel"));
  const free = { top: ended ? 20 : MIRA ? 50 : 66, bottom: (pnl && !wide ? H - pnl.top + 6 : pad ? H - pad.top + 4 : 8) + (ended ? 0 : 38), left: 8, right: wide && pnl ? W - pnl.left + 14 : 8 };
  const n = room.seats.length, w = ended ? guys[(room.places ?? R.places(room.view))[0].seat]?.root.position : null, goal = w ? { x: w.x, y: 1.0, w: 2.6, h: 2.6 } : { x: 0, y: 2.2, w: n >= 3 ? 6.4 : 4.6, h: 5 }; Object.assign(goal, { z: 0.2, dist: 15, tilt: 0.012 }); // cámara baja como el original: ellas abajo, el barco atrás y mucho cielo arriba
  const p = plano(); if (p) { view = { ...p, ...entra.libre }; corte = true; } else if (!view || corte) { view = { ...goal, ...free }; corte = false; } const k = p ? 0 : 1 - Math.exp(-(calm ? 60 : 5) * dt); for (const [key, val] of Object.entries({ ...goal, ...free })) view[key] += (val - view[key]) * k;
  shake = Math.max(0, shake - dt * 3.2); const q = calm ? 0 : shake * shake * 0.16, ms = performance.now(); stage.encuadre({ at: V(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z), width: view.w, height: view.h, tilt: view.tilt, dist: view.dist }, view); camera.updateMatrixWorld();
  sky.set(0, 1, 0.5).unproject(camera).sub(camera.position); APEX = Math.max(7.5, camera.position.y + (sky.y * (0.05 - camera.position.z)) / sky.z + 1.4); // la bala sale de cuadro arriba
  const tope = $("pad").hidden ? innerHeight : $("pad").offsetTop; // las etiquetas nunca se meten debajo del botón
  const gap = n > 1 ? laneX(1) - laneX(0) : 1.5, colW = Math.min(ended ? innerWidth / 3 - 10 : 150, 150, project(V(gap, 0, 0))[0] - project(V(0, 0, 0))[0] - 8);
  tags.forEach((g, i) => { let [x] = project(V(laneX(i), TOP - 0.02, 0.62)), y = project(V(laneX(i), TOP - 0.02, 1.55))[1]; if (ended) { const q = enPodio(g.t, x, y); if (!q) return; [x, y] = q; } else { g.t.hidden = false; y = Math.min(y, tope - g.t.offsetHeight - 6); } g.t.style.setProperty("--w", `${colW}px`); g.t.style.setProperty("--at", `translate(${x - colW / 2}px,${y + 2}px)`); /* a sus pies: arriba de la cabeza va la bala */ });
}
function script() {
  const v = playing() ? room.view : null; if (!v || ended) return; const t = now(), own = v.players[me()];
  const heat = v.heat ? T(`Desempate ${v.heat}`, `Tiebreak ${v.heat}`) : "";
  if (paused()) { say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), heat); $("pad").classList.add("no"); return; }
  if (v.phase === "intro" || v.phase === "empate") {
    const left = Math.ceil((v.until - t) / 1000);
    say(v.phase === "empate" ? tied(v) : T("Toca cuando el aro llegue a lo verde", "Tap when the ring reaches green"), heat);
    if (left !== countdown && left <= 3 && left > 0) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left;
  }
  if (v.phase === "play") {
    const waitLeft = Math.ceil((v.wait - t) / 1000), standing = v.players.filter(alive).length, gone = Math.max(0, t - v.at), sec = Math.floor(gone / 1000);
    if (waitLeft > 0 && waitLeft !== countdown) { big(String(waitLeft), 0.9); audio.efecto("cuenta"); } countdown = waitLeft;
    const clock = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`, left = T(`Quedan ${standing}`, `${standing} left`);
    say(!own ? (v.heat ? T("¡Desempate!", "Tiebreak!") : T("¡Fuego!", "Fire!")) : !own.in ? sacri.mirando() ?? T("Mirando el desempate…", "Watching the tiebreak…") : !alive(own) ? T("Fuera · mirando", "Out · watching") : t < myStun ? T("¡Auch!", "Ouch!") : T("¡Toca en lo verde!", "Tap on green!"), heat ? `${heat}\n${left}` : `${left}\n${clock}`, alive(own) && t >= myStun);
    // Un cambio que se perdió en el camino: se vuelve a mandar cómo estás.
    if (alive(own) && !SOLA && own.on !== myOn && Date.now() - lastSend > 600 && canHaki(v)) { lastSend = Date.now(); const at = now(); R.pulsa(myHist, myOn, at, v.shots); sala.jugada({ h: myOn ? 1 : 0, t: at }); }
  }
  if (v.phase === "fin") say(T("¡Se acabó!", "That's it!"), heat);
  $("pad").classList.toggle("no", !canHaki(v) && !muestra);
}
function tied(v) {
  const names = v.players.flatMap((p, i) => (p.in ? [i === me() ? T("tú", "you") : room.seats[i].name] : [])), last = names.pop();
  return T(`Otra vez: ${names.join(", ")} y ${last}`, `Again: ${names.join(", ")} and ${last}`);
}
const suave = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
function move(dt, t) {
  const v = muestra ?? (playing() ? room.view : null);
  guys.forEach((g, i) => {
    const p = v?.players[i], on = Boolean(v && v.phase === "play" && alive(p) && puesto(p, i, t) && !paused());
    if (i !== me() || (v && v.phase !== "play") || v?.phase === "play") armor(g, (on || (i === me() && !v && myOn)) && !ended);
    g.k = Math.min(1, Math.max(0, g.k + (g.duro ? dt / 0.1 : -dt / 0.17))); g.fuerza += ((g.duro ? 1 : 0) - g.fuerza) * Math.min(1, dt * 22);
    g.hunde = Math.max(0, g.hunde - dt * 5); g.luz = Math.max(0, g.luz - dt * 6); g.cae += dt; if (g.duro && g.cae < 0.45) g.cae = 0.45;
    g.metal.uK.value = g.k; g.metal.uLuz.value = g.luz * 0.8; const soot = g.fallen && !ended ? 0.85 : 0; g.metal.uHollin.value += (soot - g.metal.uHollin.value) * Math.min(1, dt * (soot ? 8 : 1.6));
    // Tumbada: cae de espaldas de un golpe y se levanta rápido. Fuera: se queda sentada, tiznada.
    const down = suave(g.cae / 0.1) * (1 - suave((g.cae - 0.38) / 0.3)); g.root.position.set(laneX(i), TOP - Math.sin(g.hunde * Math.PI) * 0.05 + Math.sin(Math.min(1, g.cae / 0.3) * Math.PI) * 0.12, g.fallen ? 0 : -down * 0.25); g.root.rotation.x = -1.1 * down; g.root.scale.setScalar(SIZE);
    g.update(dt);
    const f = g.fuerza; if (f > 0.02) { turn(g, "thighL", Z, 0.34 * f); turn(g, "thighR", Z, -0.34 * f); turn(g, "upperL", Z, 0.72 * f); turn(g, "upperR", Z, -0.72 * f); turn(g, "foreL", Z, -1.15 * f); turn(g, "foreR", Z, 1.15 * f); turn(g, "head", X, (0.1 + Math.sin(g.hunde * Math.PI) * 0.22) * f); }
    if (g.cae < 0.7) { turn(g, "upperL", Z, 0.9 * down); turn(g, "upperR", Z, -0.9 * down); turn(g, "thighL", X, -0.7 * down); turn(g, "thighR", X, -0.5 * down); }
    const see = shadows[i]?.visible && !g.fallen && !g.duro ? 1 : 0; g.mira += (see - g.mira) * Math.min(1, dt * 9); if (g.mira > 0.02) turn(g, "head", X, -0.24 * g.mira); // voltea a ver la bala
    // Rayos negros y morados mientras lo tiene puesto.
    if (g.duro && !calm && t > g.rayo) { g.rayo = t + 70 + Math.random() * 70; const a = Math.random() * 6.283, h = g.h; mundo.dibujo(mundo.RAYOS[Math.floor(Math.random() * 4)], V(g.root.position.x + Math.cos(a) * h * 0.42, h * (0.25 + Math.random() * 0.75), 0.35), { de: h * 0.42, a: h * 0.5, vida: 0.09, giro: a + (Math.random() - 0.5), ancho: 0.5 }); }
    if (g.fallen && !ended && t > g.rayo) { g.rayo = t + 260; mundo.humo(V(g.root.position.x, g.h * 0.75, 0.1), 1, { size: 0.45, color: "hollin", up: 0.9, spread: 0.2, vida: 0.9, cerca: 0.15 }); }
  });
  // La capitana Buggy, en la popa: da la orden y se enoja cuando le regresan una.
  buggy.orden = Math.max(0, buggy.orden - dt * 1.6); buggy.uy = Math.max(0, buggy.uy - dt * 1.1); buggy.anima(ended ? "panic" : buggy.uy > 0 ? "panic" : v ? "idle" : "wave"); buggy.cara(buggy.uy > 0 || ended ? "ouch" : "cat"); buggy.update(dt); const o = Math.sin(Math.min(1, buggy.orden * 1.3) * Math.PI * 0.5); if (o > 0.02) { turn(buggy, "upperR", Z, -1.2 * o); turn(buggy, "foreR", Z, -0.4 * o); turn(buggy, "spine", Z, -0.12 * o); }
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew) return; const t = now();
  entrada(playing() ? room.view : null, t); script(); frameCamera(dt); steer(); shots(t); move(dt, t); mundo.mueve(dt, ms); paint(t); sacri.pinta(dt); stage.pintar(dt);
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
  // Antes de cada bala: cuándo se pone dura (`lead` ms antes, ± `err`) y cuánto después se la quita.
  const aim = [{ lead: 90, err: 90 }, { lead: 120, err: 130 }, { lead: 160, err: 190 }, { lead: 200, err: 260 }], plan = new Map();
  sala = { jugada: (d) => { if (R.move(s, own, d, Date.now())) send(); }, ahora: () => Date.now(), salir() {} };
  setInterval(() => {
    const t = Date.now(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; }
    if (s.phase === "play") s.players.forEach((p, i) => {
      if ((i === own && !HASH.has("solo")) || !p.in || p.out !== null || t < p.stun) return;
      for (const d of s.shots) { const key = `${d.id}:${i}:${Boolean(s.sac?.fin)}`; if (!plan.has(key)) { const a = aim[i]; plan.set(key, { on: d.at - a.lead + (Math.random() - 0.5) * 2 * a.err, off: d.at + 60 + Math.random() * 90 }); } }
      const want = s.shots.some((d) => { const x = plan.get(`${d.id}:${i}:${Boolean(s.sac?.fin)}`); return Boolean(x) && t >= x.on && t < x.off; });
      if (want !== p.on) any = R.move(s, i, { h: want ? 1 : 0, t }, t) || any;
    });
    if (sacri.prueba(R, s, t) || any) send();
  }, 30);
  setInterval(() => !s.over && send(), 500); // la vida se ve bajar aunque nadie se mueva
  estado(m); send();
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); mundo = crearMundo(stage); c.listo(stage.renderer);
    buggy = c.crear({ color: COLORES[0], ropa: TRAJES.buggy.ropa }); Object.assign(buggy, { orden: 0, uy: 0 }); buggy.root.position.set(-6, 6.16, 0.6); buggy.root.scale.setScalar(1.5); buggy.root.rotation.y = 0.12; mundo.mece.add(buggy.root);
    blanco = crearBlanco(); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await stage.calienta(crew, [buggy, ...guys], mundo.dibujos); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__haki = { get room() { return room; }, get blanco() { return blanco; }, get guys() { return guys; }, stage, hold, release, get mundo() { return mundo; }, get buggy() { return buggy; } };
