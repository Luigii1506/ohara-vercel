// «Kaido dormido»: dibujo, control y sonido. Las reglas (las mismas de la sala) están en kaido-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&ya=1][&d=2][&g=2][&mal=1][&lag=120][&a=@uno,@dos][&bucle=1]   en este aparato, sin guardar nada, contra tres que juegan solos
// Ohara chan de Kaido ronca junto a su tesoro. Mantener (toda la pantalla, Espacio o ↑) = caminas de puntitas; soltar = te detienes. Con maldad (`&mal=1`, si el dueño la prende) también el botón de Piedra (../motor/maldad.js).
// Todo se pinta según la hora de la sala: quien llega tarde o recarga lo ve igual que los demás. Lo tuyo se mueve al instante (`yo` + `pend`).
import * as THREE from "three";
import * as REGLAS from "./kaido-reglas.js";
import * as audio from "./kaido-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { avisoMalo, botonMalo, malDePrueba, PIEDRA, renglonMalo } from "../motor/maldad.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo, DETRAS, TARIMA } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#ffb52a", "#2f8df0", "#ff5a3a", "#22a862", "#ffffff"], ORO = ["#fff3b0", "#ffc93c", "#ffffff"], Z = V(0, 0, 1), X = V(1), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.56, GRANDE = 2.7, PI = Math.PI;
let mundo, crew, kaido, dobles = [], guys = [], mio, shake = 0;
const LANES = { 2: [-1.1, 1.1], 3: [-1.5, 0, 1.5], 4: [-2.13, -0.71, 0.71, 2.13] }, lanes = () => LANES[room?.seats.length] ?? LANES[4], laneX = (i) => lanes()[i] ?? 0;
const sombraG = new THREE.CircleGeometry(0.4, 28).rotateX(-PI / 2), sombraM = new THREE.MeshBasicMaterial({ color: "#120c22", transparent: true, opacity: 0.42, depthWrite: false });
const sombra = () => { const m = new THREE.Mesh(sombraG, sombraM.clone()); m.renderOrder = 2; m.visible = false; scene.add(m); return m; };
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a1 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], puntos = [], ended = false, seenPhase = "", countdown = 9, quieto = false;
/** Yo, con lo que la sala todavía no contesta · mis jugadas sin contestar · la última que mandé · después de que me cazan hay que soltar el dedo. */
let yo = null, pend = [], ultima = 0, suelta = false;
/** ¿Se vale aventarle piedras? (Reglas en Studio; apagado = el juego de siempre). */
const maldad = () => Boolean(room?.view?.maldad ?? room?.maldad);
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), nada = [];
const DEMORA = DEMO && !HASH.has("lag") ? 0 : 120; // a los demás se les ve tantito después, para que su parada nunca se vea cortada

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root, g.sombra, g.suyo, g.rayo); $("tags").replaceChildren(); $("avance").querySelectorAll("i").forEach((e) => e.remove()); guys = []; tags = []; puntos = [];
  room.seats.forEach((s, i) => {
    const color = COLORES[s.color] ?? COLORES[0], own = i === me(), g = ladron(color, i); g.suyo = mundo.bulto(); g.suyo.scale.setScalar(SIZE); g.rayo = mundo.rayo(); guys.push(g);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, el("em"), nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push(t);
    const d = el("i", { className: own ? "me" : "" }); d.style.setProperty("--c", color); $("avance").append(d); puntos.push(d);
  });
  mundo.carriles(lanes(), room.seats.map((s) => COLORES[s.color] ?? COLORES[0]));
}
function ladron(color, i) {
  const g = crew.crear({ color, ropa: TRAJES.ladron.ropa }); g.root.scale.setScalar(SIZE); scene.add(g.root); Object.assign(g, { i, sombra: sombra(), carga: false, gira: PI, w: 0, x: 0, v: 0, cae: null, ronda: 0, pisa: 0, salta: 0 });
  g.lista.then(() => { g.bulto = g.root.getObjectByName("ladron_bulto"); if (!g.bulto) return; g.bulto.visible = g.carga; for (const m of g.bulto.children) { m.scale.setScalar(1.35); m.position.set(0.5, 0.3, 0.32); } }); return g; // al hombro, para que se vea de frente
}
const cargando = (g, on) => { g.carga = on; if (g.bulto) g.bulto.visible = on; };
function paint() { const v = playing() ? room.view : null; tags.forEach((g, i) => { const p = v?.players[i]; if (!v) g.classList.toggle("out", !room.seats[i].here); g.firstChild.textContent = p ? "★".repeat(p.gana) : ""; }); }

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
/** El sacrificio: el botón y la animación (motor/sacrificio.js). `lejos`: por todo el camino no se ve a todos a la vez. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: true, tramo: ["de este robo", "for this heist"], regreso: () => (room.view.players.some((p) => p.in && p.gana === room.view.gana - 1) ? T("Si nadie gana con este, vuelves", "You're back if no one wins this one") : T("Vuelves en el siguiente robo", "You're back next heist")), suelta: (i) => { guys[i].sombra.visible = false; }, esconde: (i) => { const g = guys[i]; g.sombra.visible = g.suyo.visible = g.rayo.visible = false; puntos[i].hidden = true; if (i === me()) mio.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
const quien = (i) => (i === me() ? T("tú", "you") : room.seats[i].name);
function pop(text, at, k = 1) { const [x, y] = project(at), e = el("div", { className: typeof k === "string" ? `pop ${k}` : `pop k${k}`, textContent: text }); e.style.setProperty("--x", `${clamp(x, 90, innerWidth - 90)}px`); e.style.setProperty("--y", `${y}px`); $("pops").append(e); setTimeout(() => e.remove(), k === "malo" || k === "yo malo" ? 1900 : 950); }

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error, maldad()]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com​/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Mantén el botón para caminar de puntitas y suelta para detenerte. Si Kaido abre un ojo y te estabas moviendo, vuelas a la entrada. Agarra tu bulto y sácalo primero.", "Hold the button to tiptoe, let go to stop. If Kaido opens an eye while you’re moving, you fly back to the entrance. Grab your bundle and get it out first.") })] : []), ...(maldad() ? [avisoMalo(T("Hoy hay piedras: despierta a Kaido cuando los demás vayan caminando", "Rocks are allowed: wake Kaido up while the others are moving"))] : []));
}
/** El podio, junto a su tesoro: así se ve a Kaido llorando atrás. */
const PODIO = () => 2 - mundo.L;
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "robo" : "robos"}`, `${p.score} ${p.score === 1 ? "heist" : "heists"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...renglonMalo({ T, view: room.view, arroba: (i) => room.seats[i].name, hizo: (n, s) => T(`${s ? "hicieron" : "hizo"} volar a ${n}`, `sent ${n} flying`) }), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; malo.muestra(false); mundo.piedra.visible = false; $("pad").hidden = $("say").hidden = $("avance").hidden = $("big").hidden = true; said = ""; mio.visible = false; $("rojo").classList.remove("on"); entra.destello("#fff6d8", 0.7); view = null;
  // En la entrada, con el tesoro: quien ganó baila sobre su bulto de oro y Kaido, al fondo, llora porque le robaron.
  rank.forEach((p, k) => { const g = guys[p.seat]; g.podio = V([0, -1.4, 1.4, -2.55][k], 0, [0.3, -0.35, -0.35, -0.8][k] + PODIO()); g.root.position.copy(g.podio); g.root.rotation.set(0, [0, 0.35, -0.35, 0.5][k], 0); cargando(g, false); g.anima(k ? "sit" : "dance"); g.cara(k ? "open" : "happy"); g.suyo.visible = g.rayo.visible = false; });
  const n = Math.max(1, won.score); guys.slice(0, n).forEach((g, k) => { g.suyo.visible = true; g.suyo.position.set([0.85, -0.8, 0.95][k], 0, [0.75, 0.85, 0.05][k] + PODIO()); g.suyo.rotation.y = k; g.suyo.scale.setScalar(SIZE); });
  tags.forEach((t) => { t.firstChild.textContent = ""; t.classList.remove("trae", "out"); }); humor("cry", 1e9); audio.apura(0); audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V(0, 1.9, 0.2 + PODIO()), 22, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  $("pad").hidden = me() < 0 || MIRA || ended; document.body.classList.toggle("mal", maldad() && !$("pad").hidden);
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { guys[i]?.gesto("arriba", 0.5); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return paint(); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); const v = m.view, own = v.players[me()];
  if (own) { // lo mío = lo que dice la sala + lo que todavía no le llega
    ultima = Math.max(ultima, own.n); pend = v.phase === "play" ? pend.filter((d) => d.n > own.n) : []; yo = { ...own }; if (yo.cae === null) for (const d of pend) { R.corre(yo, v.ojos, d.t, v.L); if (R.enPie(yo)) R.pulsa(yo, d.h, Math.max(d.t, yo.vis)); }
  }
  if (seenPhase !== `${v.phase}${v.ronda}`) { seenPhase = `${v.phase}${v.ronda}`; phase(v); }
  paint();
}
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); if (paused()) pend = []; }
function phase(v) {
  countdown = 9; mundo.largo(v.L); pend = []; suelta = held.size > 0; vistos.clear();
  if (v.phase === "mira") { audio.apura(0); audio.volumen(0.3); if (v.ronda > 1) entra.destello("#e6d8ff", 0.5); humor(null, 0); }
  if (v.phase === "play") { big(T("¡Shhh… ya!", "Shhh… go!"), 0.9); audio.efecto("ya"); suelta = false; }
  if (v.phase === "sale") {
    const w = v.gano; audio.apura(0); audio.volumen(0.16); big(w === null ? (v.porque === "vacio" ? T("¡Nadie se lo llevó!", "Nobody got it!") : T("¡Nadie se movió!", "Nobody moved!")) : v.porque === "sale" ? (w === me() ? T("¡Lo sacaste!", "You got it out!") : T(`¡${room.seats[w].name} lo sacó!`, `${room.seats[w].name} got it out!`)) : v.porque === "solo" ? (w === me() ? T("¡Quedaste tú!", "You’re the last one!") : T(`¡Quedó ${room.seats[w].name}!`, `${room.seats[w].name} is the last one!`)) : w === me() ? T("¡Tiempo! ¡Tú lo traías!", "Time! You had it!") : T(`¡Tiempo! ¡${room.seats[w].name} lo traía!`, `Time! ${room.seats[w].name} had it!`), 2.1, w === null);
    if (w === null) audio.efecto("nadie"); else { audio.efecto("sale"); humor("open", SALE_ENOJO); for (let k = 0; k < 4; k++) setTimeout(() => guys[w] && brillos(V(laneX(w), 1.5, guys[w].root.position.z), 20, CONFETI, { up: 4.6, spread: 2.6, size: 0.36, life: 1.3 }), k * 300); }
  }
  if (v.phase === "over") { ended = true; setTimeout(podium, 300); }
}
const SALE_ENOJO = 3600;

// ---------- Mantener y soltar ----------
const held = new Set(), boton = $("pad").querySelector("button"), malo = botonMalo({ T, texto: ["Piedra", "Rock"], icono: PIEDRA, clase: "morado", tecla: "E", teclas: ["KeyE", "KeyJ", "Enter"], toca: () => audio.abrir(), sirve: () => me() >= 0 && !ended });
/** La piedra: la sala dice si valió; el brazo se mueve luego luego. */
function tira(v, t) { malo.hecho(); const d = { n: ++ultima, k: 1, t: Math.round(t) }; yo.tiro = t; guys[me()].tira = performance.now(); sala.jugada(d); navigator.vibrate?.(30); }
/** Lo que dice el dedo, en cuanto se puede. */
function intenta() {
  const v = playing() ? room.view : null; if (!v || me() < 0 || MIRA || SOLO || ended || paused() || !yo || v.phase !== "play") return; const t = now(); if (!held.size) suelta = false; if (t < v.wait || t < v.abre) return;
  R.corre(yo, v.ojos, t, v.L); if (!R.enPie(yo)) { if (yo.cae !== null) suelta = held.size > 0; return; }
  if (v.maldad && malo.pide() && R.puede(v, yo, t)) tira(v, t);
  const h = held.size && !suelta ? 1 : 0; if (Boolean(h) === yo.on) return; const d = { n: ++ultima, h, t: Math.round(t) }; R.pulsa(yo, h, d.t); pend.push(d); sala.jugada(d); if (h) navigator.vibrate?.(8);
}
function hold(id) { if (held.has(id)) return; audio.abrir(); held.add(id); boton.classList.add("on"); if (!playing() && me() >= 0) guys[me()].salta = performance.now(); intenta(); }
function release(id) { if (!held.delete(id)) return; if (!held.size) boton.classList.remove("on"); intenta(); }
addEventListener("pointerdown", (e) => { if (e.target.closest?.("#mute,#sonido,a,#panel,#load,#sacri") || (e.pointerType === "mouse" && e.button)) return; e.preventDefault(); if (e.isPrimary) held.clear(); hold(`p${e.pointerId}`); }, { passive: false });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => release(`p${e.pointerId}`));
const KEYS = ["Space", "ArrowUp", "KeyW"];
addEventListener("keydown", (e) => { if (!KEYS.includes(e.code) || e.target.closest?.("#sacri,#panel")) return; e.preventDefault(); if (!e.repeat) hold(e.code); }); addEventListener("keyup", (e) => release(e.code));
const letGo = () => { for (const id of [...held]) release(id); }; addEventListener("blur", letGo); document.addEventListener("visibilitychange", () => document.hidden && letGo());

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): Onigashima con el nombre · Kaido roncando · una jugada de muestra (una se queda quieta y la otra no) · y empieza el primer robo. */
const entra = crearEntrada(), E = { kaido: R.TOMAS.lugar, muestra: R.TOMAS.lugar + R.TOMAS.kaido }; let u = null, corte = false;
/** Los ojos y las jugadas de la muestra (ms desde que empieza): la de la izquierda va por su bulto; la de la derecha ya trae el suyo. */
const GUION = { L: 6, ojos: [{ a: 1750, b: 2450, c: 3650, f: false }, { a: 9e6, b: 9e6, c: 9e6, f: false }], actos: [{ x0: 0, color: "#e23b32", toca: [[250, 1], [2050, 0], [4000, 1]] }, { x0: 6.9, color: "#2f7fe0", toca: [[400, 1]] }] };
GUION.ojos.unshift({ a: -2000, b: -1000, c: -500, f: false });
/** Dónde va cada quien en la muestra a esa hora. */
function ensayo(k, m) { const a = GUION.actos[k], p = { in: true, n: 0, on: false, x0: a.x0, v0: 0, t0: 0, trae: a.x0 > GUION.L ? -900 : null, cae: null, sigue: null, de: 0, meta: null, hasta: 0, llega: 0, vis: 0, veces: 0 }; for (const [t, h] of a.toca) if (t <= m) { R.corre(p, GUION.ojos, t, GUION.L); if (R.enPie(p)) R.pulsa(p, h, t); } return R.corre(p, GUION.ojos, m, GUION.L); }
function entrada(v, t) {
  u = entra.va(v, t, R.INTRO); if (u === null) { for (const d of dobles) d.root.visible = d.sombra.visible = d.suyo.visible = false; return; }
  entra.pinta(u, { cine: E.muestra, titulo: { de: 350, a: E.kaido - 100, chico: T("Shhh…", "Shhh…"), grande: T("Kaido dormido", "Sleeping Kaido") }, fichas: [{ de: E.kaido + 250, a: E.muestra - 100, chico: T("El más fuerte del mundo… roncando", "The strongest in the world… snoring"), grande: "Kaido" }] });
  if (entra.pasa("taiko", u, 250)) audio.efecto("taiko"); if (entra.pasa("corte", u, E.muestra)) entra.destello("#ffe9b8", 0.55);
}

// ---------- Kaido ----------
let animo = { hasta: 0 }; const humor = (c, ms) => (animo = { c, hasta: performance.now() + ms });
const boca = V(), ojoP = V(), nariz = V(), mira = V(); let alza = 0, aire = 0, moco = 0, ronco = 0, zeta = 0, ojoAntes = "", abierto = 0;
/** Qué está haciendo a esa hora: duerme · duda (se inquieta) · abre (te ve) · queja (falsa alarma). `d` = desde hace cuánto. */
function ojoEn(ojos, t) { for (let i = ojos.length - 1; i >= 0; i--) { const o = ojos[i]; if (t < o.a) continue; if (o.b === null || t < o.b) return { que: "duda", d: t - o.a, id: o.a }; if (o.f) return { que: t < o.b + 750 ? "queja" : "duerme", d: t - o.b, id: o.a }; if (o.c === null || t < o.c) return { que: "abre", d: t - o.b, id: o.a, b: o.b }; return { que: "duerme", d: t - o.c, id: o.a }; } return { que: "duerme", d: 9e9, id: 0 }; }
/** La piedra en el aire: sale de quien la aventó (en cuanto se sabe) y llega a la cabeza de Kaido justo a su hora. Rebota y se pierde. */
let pie = { id: 0, de: 0 }; const dePie = V(), aPie = V();
function piedra(v, t) {
  const e = u === null && v?.phase === "play" ? v.ojos.at(-1) : null, m = mundo.piedra; if (!e || e.p === undefined || t > e.a + 620) { m.visible = false; return; }
  const g = guys[e.p], own = e.p === me() && !SOLO; if (pie.id !== e.a) { pie = { id: e.a, de: Math.min(e.a - 150, own && g.tira && performance.now() - g.tira < 900 ? t - (performance.now() - g.tira) : t) }; if (t < e.a + 200) { if (!own) g.tira = performance.now(); audio.efecto("tira"); if (!own) big(T(`¡Piedra de ${room.seats[e.p].name}!`, `${room.seats[e.p].name} threw a rock!`), 0.9, true); } dePie.copy(g.root.position).add(V(0.2, 1.15, -0.2)); }
  aPie.copy(ojoP).add(V(0.35, 0.55, 0.1)); const k = clamp((t - pie.de) / (e.a - pie.de)), r = (t - e.a) / 1000; m.visible = true; m.rotation.set(t / 90, t / 130, 0);
  if (r < 0) { m.position.lerpVectors(dePie, aPie, k); m.position.y += Math.sin(PI * k) * 1.3; m.scale.setScalar(1.25); return; }
  m.position.set(aPie.x + r * 2.4, aPie.y + r * 4.2 - r * r * 12, aPie.z + r * 2.2); m.scale.setScalar(1.25 * clamp(1 - (r - 0.4) / 0.2));
  if (unaVez(`toc${e.a}`) && r < 0.4) { audio.efecto("toc"); shake = Math.max(shake, 0.4); mundo.dibujo("pum", aPie, { de: 0.4, a: 1.7, vida: 0.2 }); }
}
const vistos = new Set(), unaVez = (k) => !vistos.has(k) && vistos.add(k);
function dragon(v, t, dt, ms) {
  const m = u === null ? null : u - E.muestra, o = m !== null ? (m >= 0 ? ojoEn(GUION.ojos, m) : { que: "duerme", d: 9e9, id: 0 }) : v?.phase === "play" ? ojoEn(v.ojos, t) : { que: "duerme", d: 9e9, id: -1 }, enojo = ms < animo.hasta, z = -mundo.L - DETRAS, clave = `${o.que}${o.id}`;
  if (clave !== ojoAntes) { ojoAntes = clave; if (o.d < 450 && !enojo) { if (o.que === "duda") { audio.efecto("pop"); audio.volumen(0.1); if (moco > 0.1) { mundo.dibujo("aro", nariz, { de: 0.5, a: 1.9, vida: 0.22, color: "#bfe6ff" }); brillos(nariz, 12, ["#ffffff", "#bfe6ff"], { up: 1.8, spread: 1.6, size: 0.24, life: 0.45 }); } moco = 0; mundo.dibujo("que", a1.copy(ojoP).add(V(1.55, 1.1, 0.3)), { de: 0.4, a: 1.25, vida: 0.62, giro: -0.15, v: V(0, 0.5) }); navigator.vibrate?.(me() >= 0 && u === null ? 25 : 0); }
    if (o.que === "abre") { audio.efecto("abre"); audio.volumen(0.02); shake = Math.max(shake, 0.8); mundo.dibujo("pum", ojoP, { de: 0.5, a: 2.5, vida: 0.16 }); if (u === null) big(T("¡Quietos!", "Freeze!"), 0.8, true); }
    if (o.que === "queja") { audio.efecto("queja"); audio.volumen(0.3); } if (o.que === "duerme" && o.id > 0) { audio.efecto("cierra"); audio.volumen(0.3); } } }
  // Respira: infla la burbuja, ronca y le salen zetas
  const duerme = o.que === "duerme" && !enojo && !ended; aire += dt * (duerme ? 1 : 0.35); const c = (aire % 2.6) / 2.6, infla = c < 0.42 ? suave(c / 0.42) : 1 - suave((c - 0.42) / 0.58); if (duerme && Math.floor(aire / 1.3) !== ronco) { ronco = Math.floor(aire / 1.3); if (u === null || u > E.kaido - 200) audio.efecto(ronco % 2 ? "sopla" : "ronca"); }
  abierto += ((o.que === "abre" && !enojo ? 1 : 0) - abierto) * Math.min(1, dt * (o.que === "abre" ? 30 : 10)); alza += ((enojo ? 1 : o.que === "abre" ? 0.85 : o.que === "duda" ? 0.42 : o.que === "queja" ? 0.25 : 0) - alza) * Math.min(1, dt * (o.que === "abre" || enojo ? 22 : 7));
  const k = kaido, tiembla = o.que === "duda" ? Math.sin(ms / 22) * 0.025 : 0, resp = duerme ? infla : 0.4; k.root.position.set(tiembla, TARIMA + 0.42 + (enojo ? 0.12 : 0), z); k.root.scale.set(GRANDE * (1 + resp * 0.018), GRANDE * (1 + resp * 0.028), GRANDE * (1 + resp * 0.02)); k.anima("sit"); const llora = enojo && animo.c === "cry";
  k.cara(llora ? "cry" : enojo || fuegoOn ? "open" : o.que === "abre" ? "wink" : o.que === "duda" ? "ouch" : "blink"); k.update(dt); const baja = 1 - alza;
  turn(k, "spine", X, 0.12 * baja + (llora ? 0.1 : 0)); turn(k, "head", X, 0.26 * baja - 0.05 * infla * baja + 0.09 * alza); turn(k, "head", Z, (0.2 + Math.sin(ms / 1300) * 0.03) * baja + (o.que === "queja" ? Math.sin(o.d / 70) * 0.09 : 0) + (llora ? Math.sin(ms / 160) * 0.07 : 0)); if (enojo && !llora) { turn(k, "upperL", Z, 0.9); turn(k, "upperR", Z, -0.9); }
  k.root.updateMatrixWorld(true); if (k.cara3) { k.cara3.localToWorld(boca.set(0, 0.86, 0.66)); k.cara3.localToWorld(ojoP.set(-0.29, 1.12, 0.6)); k.cara3.localToWorld(nariz.set(0.07, 0.99, 0.62)); }
  moco += ((duerme && !llora ? 0.16 + infla * 0.5 : 0) - moco) * Math.min(1, dt * (duerme ? 5 : 30)); mundo.moco.visible = moco > 0.03; if (k.cara3 && mundo.moco.visible) mundo.moco.scale.setScalar((moco * 1.05) / GRANDE);
  if (duerme && ms > zeta && (u === null || u > E.kaido)) { zeta = ms + 1150; mundo.dibujo("z", a1.copy(ojoP).add(V(1.5, 0.95, 0.2)), { de: 0.25, a: 1.05, vida: 2.1, giro: 0.15, gira: -0.12, v: V(0.35, 0.75), meneo: 0.14, orden: 6 }); }
  // La mirada barre toda la terraza
  const barre = Math.sin(o.d / 420) * 2.6; const ve = o.que === "abre" && !enojo && !ended && !sacri.activo(); mundo.mirada(ojoP, mira.set(barre, 0, z + 9.5), ve ? abierto : abierto * 0.4); if (!room?.pausedAt) $("rojo").classList.toggle("on", ve);
  if (o.que === "abre" && !enojo && Math.floor(o.d / 620) !== Math.floor((o.d - dt * 1000) / 620)) audio.efecto("corazon");
  return { o, alarma: ve ? 1 : enojo && !llora ? 0.4 : 0, duda: o.que === "duda" ? 1 : 0 };
}

// ---------- La gente ----------
const zDe = (x, L) => (x <= L ? -x : x - 2 * L); let fuegoOn = false;
/** De puntitas: la pose sale de CUÁNTO ha caminado, así que al detenerse se queda congelada a medio paso. */
function andar(g, dt, x, v, ojo) {
  g.w += ((x > 0.03 ? 1 : 0) - g.w) * Math.min(1, dt * 9); const w = g.w, f = (x * PI) / 0.46, s = Math.sin(f), a = Math.max(0, s), b = Math.max(0, -s), r = clamp((v - 0.9) / 1.6), tem = v < 0.02 && ojo === "abre" && !calm ? Math.sin(performance.now() / 24 + g.i) * 0.03 : 0;
  g.root.position.y += (Math.abs(s) * (0.05 + r * 0.05)) * w; g.root.rotation.x = 0; if (w < 0.02) return;
  turn(g, "thighL", X, (-0.95 * a + 0.35 * b * r) * w); turn(g, "thighR", X, (-0.95 * b + 0.35 * a * r) * w); turn(g, "shinL", X, 1.05 * a * w); turn(g, "shinR", X, 1.05 * b * w);
  if (g.carga) { turn(g, "upperL", X, -0.95 * w); turn(g, "upperR", X, -0.95 * w); turn(g, "foreL", X, -1.1 * w); turn(g, "foreR", X, -1.1 * w); turn(g, "spine", X, (0.2 + r * 0.12) * w); }
  else { turn(g, "upperL", X, (-1.05 - 0.3 * s) * w); turn(g, "upperR", X, (-1.05 + 0.3 * s) * w); turn(g, "foreL", X, (0.5 + 0.2 * s) * w); turn(g, "foreR", X, (0.5 - 0.2 * s) * w); turn(g, "spine", X, (0.14 + r * 0.16) * w); }
  turn(g, "head", X, -0.12 * w); turn(g, "head", Z, (s * 0.07 + tem) * w); if (tem) g.root.position.x += tem * 0.25;
}
/** El aliento lo manda por los aires hasta la entrada. `s` = segundos desde que lo cazó. */
function vuela(g, i, de, s, x, L) {
  const z0 = zDe(de, L), sale = 0.2, llega = 1.12, k = clamp((s - sale) / (llega - sale)); g.sombra.visible = true; const y = Math.sin(PI * k) * (1.7 + L * 0.13), z = z0 + (0.05 - z0) * k; g.root.position.set(x, y, z); g.sombra.position.set(x, 0.02, z); g.sombra.scale.setScalar(1 - Math.sin(PI * k) * 0.45);
  const f = s < 0.07 ? 0 : s < 0.5 ? clamp((s - 0.07) / 0.1) : clamp(1 - (s - 0.5) / 0.16); if (f > 0) fuegoOn = true; mundo.fuego(i, boca, a1.set(x, 0.55 + y * 0.6, z), f);
  if (k < 1) { g.root.rotation.set(-k * PI * 4, PI * (1 - k), k * 3); g.anima("panic"); g.cara("ouch"); g.humea = (g.humea ?? 0) + 1; if (s > 0.2 && g.humea % 3 === 0) mundo.humo(g.root.position, 1, { size: 0.6, vida: 0.5, tipo: "hollin", cerca: 0.12 }); }
  else { const q = s - llega; g.root.rotation.set(0, PI * suave((q - 0.45) / 0.3), Math.sin(q * 14) * 0.12 * clamp(1 - q * 1.6)); g.anima(q < 0.42 ? "sit" : "idle"); g.cara("cry"); if (!g.aterriza) { g.aterriza = true; if (s < llega + 0.4) { if (g.oye) audio.efecto("cae"); mundo.humo(g.root.position, 7, { size: 0.9, up: 0.5, spread: 1.6, vida: 0.7 }); } } }
}
function sonidos(g, x, v) { const n = Math.floor(x / 0.46); if (n !== g.pisa) { if (n > g.pisa && v > 0.1 && g.oye) audio.efecto("paso", n); g.pisa = n; } }
function gente(dt, t, ms, ojo) {
  const v = playing() ? room.view : null, enIntro = v?.phase === "intro"; fuegoOn = false; if (ended && guys[0]?.podio) { for (const g of guys) if (g.podio) { g.update(dt); g.sombra.visible = g.root.visible; g.sombra.position.set(g.podio.x, 0.012, g.podio.z); g.sombra.scale.setScalar(1); mundo.fuego(g.i, boca, boca, 0); } return; }
  const va = v && !enIntro ? primero(v) : -1;
  guys.forEach((g, i) => {
    const p = v?.players[i], own = i === me() && !SOLO, ti = own ? t : t - DEMORA; g.oye = own || ((me() < 0 || SOLO) && i === va); if (v && !p.in && v.sac) return; // lo mueve (o ya se lo llevó) el sacrificio
    if (!v || enIntro) { const h = clamp((ms - g.salta) / 380), y = !v && g.salta && h < 1 ? Math.sin(PI * h) * 0.4 : 0; g.root.visible = !enIntro; g.root.position.set(laneX(i), y, 0); g.root.rotation.set(0, v ? PI : 0, 0); g.gira = PI; g.anima("idle"); g.cara(room.seats[i].here ? "happy" : "wink"); cargando(g, false); g.update(dt); g.sombra.visible = !enIntro; g.sombra.position.set(laneX(i), 0.02, 0); g.suyo.visible = g.rayo.visible = false; g.w = 0; g.ronda = 0; return; }
    g.root.visible = true; if (g.ronda !== v.ronda) { Object.assign(g, { ronda: v.ronda, cae: null, gira: PI, w: 0, pisa: 0, soplo: false, aterriza: false }); cargando(g, false); }
    const q = own && yo ? yo : { ...p }; if (v.phase === "play") R.corre(q, own ? v.ojos : nada, ti, v.L); const x = Math.min(2 * v.L, R.pos(q, ti)), vel = v.phase === "play" ? R.vel(q, ti) : 0, xx = laneX(i); g.x = x; g.v = vel;
    // Lo cazó
    if (q.cae !== null && ti < q.cae + R.VUELVE + 600) {
      if (g.cae !== q.cae) { g.cae = q.cae; g.aterriza = false; g.humea = 0; if (ti - q.cae < 900) { audio.efecto("fuego"); if (g.oye) audio.efecto("vuela"); shake = Math.max(shake, own ? 1.1 : 0.55); mundo.dibujo("ay", V(xx, 1.75, zDe(q.de, v.L)), { de: 0.5, a: 1.15, vida: 0.45, giro: 0 }); const por = q.por ?? null, fue = por !== null && por !== i; if (own) { navigator.vibrate?.([70, 40, 190]); big(fue ? T(`¡Te vio por culpa de ${room.seats[por].name}!`, `${room.seats[por].name} got you caught!`) : por === i ? T("¡Volaste por tu propia piedra!", "Your own rock got you!") : T("¡Te vio!", "He saw you!"), fue ? 1.5 : 1.1, true); } else if (fue && ti - q.cae < 900) { const mia = por === me() && !SOLO; pop(mia ? T(`😈 ¡${room.seats[i].name} voló!`, `😈 Got ${room.seats[i].name}!`) : T(`😈 ${room.seats[por].name} hizo volar a ${room.seats[i].name}`, `😈 ${room.seats[por].name} got ${room.seats[i].name}`), V(xx * 0.4, 2.3 + (i % 2) * 0.7, zDe(g.x || 0, v.L)), mia ? "yo malo" : "malo"); if (mia) audio.efecto("malo"); } if (g.carga) mundo.humo(V(xx, 0.6, zDe(q.de, v.L)), 5, { size: 0.8 }); } cargando(g, false); }
      vuela(g, i, q.de, (ti - q.cae) / 1000, xx, v.L); g.update(dt); g.gira = PI; g.w = 0; bulto(g, true, xx, v, ms); g.x = 0; return;
    }
    // Se despertó: a los que se quedaron adentro los saca de un soplido
    if (v.phase === "sale" && v.gano !== null && v.gano !== i && t - v.at > 700 + i * 90 && R.pos(q, v.at) > 0.4) {
      const s = (t - v.at - 700 - i * 90) / 1000; if (!g.soplo) { g.soplo = true; g.aterriza = false; if (s < 0.6) { audio.efecto("fuego"); shake = 1; } if (g.carga) mundo.humo(V(xx, 0.6, zDe(x, v.L)), 4, { size: 0.8 }); cargando(g, false); }
      vuela(g, i, R.pos(q, v.at), s, xx, v.L); g.update(dt); g.gira = PI; g.w = 0; g.x = 0; bulto(g, true, xx, v, ms); return;
    }
    if (g.cae !== null) { g.cae = null; g.pisa = 0; } mundo.fuego(i, boca, boca, 0);
    // Agarra su bulto y se da la vuelta
    const m = q.trae !== null ? (ti - q.trae) / R.AGARRA : -1, listo = m > 0.42; if (listo !== g.carga) { cargando(g, listo); if (listo && m < 2.2) { brillos(V(xx, 0.8, -v.L), 22, ORO, { up: 3.6, spread: 2.4, size: 0.32, life: 0.8 }); if (g.oye) { audio.efecto("agarra"); if (own) navigator.vibrate?.(35); } if (own) pop(T("¡Lo tienes!", "Got it!"), V(xx, 1.9, -v.L), 2); } }
    const sale = q.meta !== null || (v.phase === "sale" && v.gano === i), frente = listo || sale; g.gira += ((frente ? 0 : PI) - g.gira) * Math.min(1, dt * 11); const fuera = v.phase === "sale" && v.gano === i ? suave((t - v.at) / 500) : 0;
    g.root.position.set(xx, 0, zDe(x, v.L) + (q.meta !== null ? fuera * 0.55 : 0)); g.root.rotation.set(0, g.gira, 0); g.anima(sale ? "cheer" : "stand"); const cerca = ojo === "abre"; g.cara(sale ? "happy" : cerca ? "ouch" : v.phase === "sale" ? "open" : vel > 0.1 ? "cat" : listo ? "happy" : "open"); g.update(dt); if (!sale) andar(g, dt, x > v.L ? x : x, vel, ojo);
    if (m >= 0 && m < 1) { const c = Math.sin(PI * clamp(m)); turn(g, "spine", X, 0.75 * c); turn(g, "upperL", X, -0.7 * c); turn(g, "upperR", X, -0.7 * c); g.root.position.y -= 0.04 * c; } if (sale && x > 0) g.root.position.y += Math.abs(Math.sin(ms / 170)) * 0.16;
    if (g.tira && ms - g.tira < 420) { const c = (ms - g.tira) / 420, a = c < 0.4 ? 1.2 * (c / 0.4) : 1.2 - 3.2 * suave((c - 0.4) / 0.35) + 2 * clamp((c - 0.75) / 0.25); turn(g, "upperR", X, a - 1.2 * Math.sin(PI * c)); turn(g, "spine", X, 0.3 * Math.sin(PI * c)); }
    if (cerca && vel < 0.02 && v.phase === "play" && x > 0.05 && ms > (g.suda ?? 0)) { g.suda = ms + 520 + Math.random() * 300; mundo.dibujo("gota", V(xx + (Math.random() < 0.5 ? -0.42 : 0.42), 1.25, g.root.position.z + 0.2), { de: 0.24, a: 0.2, vida: 0.55, giro: 0, v: V((Math.random() - 0.5) * 1.2, 0.5), orden: 8 }); }
    sonidos(g, x, vel); if (vel > 1.7 && Math.random() < dt * 9) mundo.humo(V(xx, 0.06, g.root.position.z + (frente ? -0.3 : 0.3)), 1, { size: 0.36, up: 0.5, vida: 0.4, alpha: 0.7 });
    g.sombra.visible = true; g.sombra.position.set(g.root.position.x, 0.02, g.root.position.z); g.sombra.scale.setScalar(1); bulto(g, !listo, xx, v, ms);
    // Se salvó por un pelo
    if (own && ojo === "abre" && v.phase === "play" && !yo.on && x > 0.05) { const o = v.ojos.find((e) => e.b !== null && !e.f && t >= e.b && (e.c === null || t < e.c)); if (o && unaVez(`pelo${o.b}`)) { const para = yo.t0 + (1000 * yo.v0) / R.FRENO; if (para > o.b - 260 && para <= o.b + R.PERDONA && para > o.b - 9e5) { pop(T("¡Por un pelo!", "So close!"), V(xx, 2.05, g.root.position.z), 2); audio.efecto("pelo"); } } }
  });
  const g = guys[me()], pp = v?.players[me()]; mio.visible = Boolean(g) && !ended && !SOLO && !enIntro && (!v || (pp.in && g.cae === null)) && !sacri.activo(); if (mio.visible) { mio.position.set(g.root.position.x, 0.03, g.root.position.z); mio.material.color.copy(RIESGO(g.v)); }
}
/** Verde despacito, rojo a toda: lo que te vas a resbalar. */
const VE = new THREE.Color("#7dffa8"), AM = new THREE.Color("#ffd23a"), RO = new THREE.Color("#ff3b30"), rc = new THREE.Color(), RIESGO = (v) => { const k = clamp((v - R.V0) / (R.VMAX - R.V0)); return v < 0.05 ? rc.set("#ffffff") : k < 0.5 ? rc.copy(VE).lerp(AM, k * 2) : rc.copy(AM).lerp(RO, k * 2 - 1); };
function bulto(g, on, x, v, ms) { g.suyo.visible = on; g.rayo.visible = on && v.phase !== "sale"; if (on) { const s = SIZE * (1 + Math.sin(ms / 260 + g.i) * 0.025); g.suyo.position.set(x, 0, -v.L - 0.62); g.suyo.scale.set(s, s, s); g.suyo.rotation.y = 0; g.rayo.position.set(x, 0, -v.L - 0.62); } }
/** Quién va adelante. Se queda con la misma persona mientras nadie la rebase: así la cámara del stream no brinca. */
let lider = 0; const primero = (v) => { const va = (i) => { const p = v.players[i]; return !p?.in ? -9 : p.meta !== null ? 99 : p.cae !== null ? (now() - p.cae > 900 ? -2 : p.de) : guys[i].x; }; v.players.forEach((_, i) => { if (va(i) > va(lider) + 0.35) lider = i; }); return lider; };
/** Los dos de la jugada de muestra, sobre los dos carriles de en medio. */
const medio = () => { const l = lanes(), i = Math.floor((l.length - 1) / 2); return [l[i], l[i + 1]]; };
function muestra(dt, ojo) {
  if (u === null) return; const m = u - E.muestra; dobles.forEach((g, k) => {
    const on = m >= 0; g.root.visible = g.sombra.visible = on; g.suyo.visible = on && k === 0; if (!on) return; g.oye = true; const p = ensayo(k, m), xx = medio()[k], x = Math.min(2 * GUION.L, R.pos(p, m)), vel = R.vel(p, m), L = GUION.L; g.suyo.position.set(xx, 0, -L - 0.62);
    if (p.cae !== null) { if (g.cae !== p.cae) { g.cae = p.cae; g.aterriza = false; g.humea = 0; if (m - p.cae < 500) { audio.efecto("fuego"); audio.efecto("vuela"); shake = 1; mundo.dibujo("ay", V(xx, 1.75, zDe(p.de, L)), { de: 0.5, a: 1.15, vida: 0.45, giro: 0 }); } cargando(g, false); } if (k) { g.suyo.visible = true; } vuela(g, k, p.de, (m - p.cae) / 1000, xx, L); g.update(dt); return; }
    g.cae = null; const trae = p.trae !== null && m - p.trae > R.AGARRA * 0.42; if (trae !== g.carga) { cargando(g, trae); if (trae && m > 500 && !k) { audio.efecto("agarra"); brillos(V(xx, 0.8, -L), 22, ORO, { up: 3.6, spread: 2.4, size: 0.32, life: 0.8 }); } } g.suyo.visible = !trae; g.root.position.set(xx, 0, zDe(x, L)); g.gira += ((trae ? 0 : PI) - g.gira) * Math.min(1, m < 100 ? 1 : dt * 11); g.root.rotation.set(0, g.gira, 0);
    g.anima("stand"); g.cara(ojo === "abre" ? "ouch" : trae ? "happy" : "cat"); g.update(dt); andar(g, dt, x, vel, ojo); sonidos(g, x, vel); g.sombra.position.set(xx, 0.02, g.root.position.z); g.sombra.scale.setScalar(1);
  });
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V();
const ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
function toma(v, t) {
  const k = ancho(), L = v?.L ?? 10;
  if (ended) return { x: 0, y: 2.45, z: PODIO(), w: 5.2, h: 5.5, tilt: 0.07, dist: 12, e: 9 };
  const f = sacri.foco(); if (f) { if (f.de !== "todos") { const g = f.at, b = f.de === "b"; return { x: g.x * 0.8, y: b ? 1.9 : 0.8, z: g.z, w: b ? 4 : 3.2, h: b ? 4.8 : 3.2, tilt: b ? 0.16 : 0.26, dist: 11, e: b ? 9 : 7 }; } const zs = f.gente.map((i) => guys[i].root.position.z), a = Math.min(...zs), b = Math.max(...zs); return { x: 0, y: 0.5, z: (a + b) / 2, w: 6.8, h: Math.max(5, (b - a) * 0.8 + 3.6), tilt: 0.8, dist: 26, e: 7 }; }
  if (!v) return { x: 0, y: 1.9, z: -1, w: 6.4, h: 5.4, tilt: 0.16, dist: 12, e: 4 };
  if (v.phase === "mira" && t - v.at < R.LEE) return { x: 0, y: 2.6, z: -L * 0.62, w: 7.4, h: 8.4, tilt: 0.3, dist: 17, e: 5 };
  if (v.phase === "sale" && v.gano !== null) { const g = guys[v.gano].root.position; return { x: g.x * 0.75, y: 1.55, z: g.z, w: 3.9, h: 4.3, tilt: 0.1, dist: 9, e: 5 }; }
  // Jugando: yo abajo y Kaido siempre arriba, para verle el ojo. En el stream, quien va adelante.
  const own = me() >= 0 && !SOLO && v.players[me()].in, i = own ? me() : primero(v), g = guys[i], z = v.phase === "mira" ? 0 : g.cae !== null ? (t - g.cae < 500 ? zDe(v.players[i].de || (yo?.de ?? 0), L) : 0) : zDe(g.x, L), lejos = clamp(-z / L);
  return { x: g.root.position.x * 0.2 * (1 - k * 0.6), y: 2 + lejos * 0.42, z: z - 2.3 + lejos * 0.7, w: 5.1, h: 6.3 + lejos * 1.5 + k * 0.5, tilt: 0.27 - k * 0.05, dist: 11.5, e: g.cae !== null ? 3.4 : own && v.phase === "play" && Math.abs((view?.z ?? 0) - z) < 4.5 ? 12 : 5.5 }; // pegada a mí: si la cámara se tarda, parece que me sigo resbalando
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null) return null; const L = mundo.L, z = -L - DETRAS, libre = u < E.muestra ? entra.libre : {};
  if (u < E.kaido) { const q = calm ? 0.6 : paso(u, 0, E.kaido); return { x: 0, y: 7.4 - q * 2.6, z: z - 3 + q * 1.5, w: 17 - q * 5.5, h: 19 - q * 7, tilt: 0.1 + q * 0.03, yaw: 0.5 - q * 0.42, dist: 30 - q * 6, ...libre }; }
  if (u < E.muestra) { const q = calm ? 0.5 : (u - E.kaido) / R.TOMAS.kaido; return { x: 0.1, y: 4.05 - q * 0.1, z, w: 6.6 - q * 1.4, h: 6 - q * 1.3, tilt: 0.02 + q * 0.04, yaw: 0.34 - q * 0.44, dist: 13, ...libre }; }
  return null;
}
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pad = !wide && shown($("pad")), pnl = shown($("panel"));
  const free = { top: ended ? 20 : wide ? 26 : 118, bottom: pnl && !wide ? H - pnl.top + 6 : pad ? H - pad.top + 30 : wide ? 52 : 66, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 }; if (!playing() && !wide) free.top = 250;
  const goal = { yaw: 0, ...free, ...(u !== null && u >= E.muestra ? { x: 0, y: 2.15, z: -3.6, w: 5.2, h: 6.8, tilt: 0.24, dist: 12, e: 5 } : toma(v, t)) }, p = plano(), e = goal.e; delete goal.e;
  if (p) { view = { ...goal, ...p }; corte = true; } else if (!view || (corte && u === null) || (corte && u >= E.muestra)) { view = { ...goal }; corte = false; } else { const q = 1 - Math.exp(-(calm ? 60 : e) * dt); for (const [key, val] of Object.entries(goal)) view[key] = view[key] == null ? val : view[key] + (val - view[key]) * q; }
  shake = Math.max(0, shake - dt * 2.6); const q = calm ? 0 : shake * shake * 0.13, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H);
}
/** Los nombres, a sus pies. Nunca uno encima de otro ni detrás del botón; quien quedó detrás de la cámara no sale. */
function etiquetas(v, W, H) {
  const puestos = [], piso = !$("pad").hidden && !ended && W < H ? $("pad").getBoundingClientRect().top - 6 : H - 4; tags.map((g, i) => {
    const w = guys[i], p = w.root.position; if (ended && w.podio) { const [x, y] = project(a1.set(p.x, p.y, p.z + 0.4)), q = enPodio(g, x, y); return q && { g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: true }; }
    g.hidden = !ended && camera.position.z - p.z < 3; if (g.hidden) return null; const [x, y] = project(a1.set(p.x, Math.max(0, p.y - 0.25), p.z + 0.34)), a = g.offsetWidth, h = g.offsetHeight; if ((y > H + 40 || x < -34 || x > W + 34) && i !== me()) { g.hidden = true; return null; } return { g, x: Math.min(W - a / 2 - 4, Math.max(a / 2 + (x < W / 2 && !$("avance").hidden ? 34 : 4), x)), y: Math.min(y + 2, piso - h), w: a, h };
  }).filter(Boolean).sort((a, b) => a.y - b.y).forEach((t) => { if (!t.podio) for (let n = 0; n < 4; n++) { const o = puestos.find((q) => Math.abs(q.x - t.x) < (q.w + t.w) / 2 + 4 && t.y < q.y + q.h + 4 && q.y < t.y + t.h + 4); if (!o) break; t.y = o.y + o.h + 5 > piso - t.h ? o.y - t.h - 5 : o.y + o.h + 5; } puestos.push(t); t.g.style.setProperty("--at", `translate(${t.x}px,${t.y}px) translateX(-50%)`); });
}

// ---------- Lo que se lee ----------
function script(v, t, ojo) {
  const on = Boolean(v) && !ended && v.phase !== "intro"; $("avance").hidden = !on; $("estudio").hidden = true; const own = v?.players[me()], g = guys[me()], de = v ? T(`Robo ${v.ronda}`, `Heist ${v.ronda}`) : "";
  { const vel = v?.phase === "play" && g && g.cae === null ? g.v : 0, k = clamp(vel / R.VMAX), alto = v?.phase === "play" && ojo === "abre"; boton.style.setProperty("--v", k); boton.style.setProperty("--vc", `#${RIESGO(vel).getHexString()}`); $("pad").classList.toggle("alto", Boolean(alto)); const txt = alto ? T("¡No te muevas!", "Don’t move!") : held.size && v?.phase === "play" ? T("Suelta para parar", "Let go to stop") : T("Mantén para caminar", "Hold to tiptoe"); if (boton.firstChild.textContent !== txt) boton.firstChild.textContent = txt; }
  { const on2 = maldad() && me() >= 0 && !MIRA && !ended && !$("pad").hidden && u === null && Boolean(v); malo.muestra(on2); if (on2 && yo) { const si = v.phase === "play" && !paused() && R.enPie(yo) && g?.cae == null, k = si && yo.tiro !== null && yo.tiro !== undefined ? clamp((yo.tiro + R.CADA - t) / R.CADA) : 0; malo.pinta(false, !(si && (k > 0 || R.puede(v, yo, t))), k); malo.nodo.style.visibility = own && !own.in && !SOLO ? "hidden" : ""; } }
  if (!v || ended) return;
  if (on) { const usados = {}; puntos.forEach((d, i) => { const p = v.players[i]; d.hidden = !p.in; if (!p.in) return; const abajo = guys[i].cae !== null, x = abajo ? 0 : p.meta !== null ? 2 * v.L : guys[i].x, y = x <= v.L ? x : 2 * v.L - x, f = Math.round((y / v.L) * 9), k = (usados[f] = (usados[f] ?? -1) + 1); d.style.bottom = `${(y / v.L) * 100}%`; d.style.left = `${6 + k * 15}px`; d.classList.toggle("out", abajo); d.classList.toggle("trae", guys[i].carga); tags[i].classList.toggle("out", !p.in || abajo); tags[i].classList.toggle("trae", guys[i].carga); }); }
  const cayo = g?.cae != null; $("pad").classList.toggle("no", paused() || cayo || v.phase === "sale"); $("pad").classList.toggle("fue", (v.phase === "mira" && t - v.at < R.LEE) || (v.phase === "play" && Boolean(own) && !own.in && !SOLO));
  if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), de);
  if (v.phase === "intro") { const m = u - E.muestra, [a, b] = GUION.ojos.slice(1, 2).map((o) => [o.a, o.b])[0], vio = b + R.PERDONA; return say(m < 0 ? T("Róbale su tesoro", "Steal his treasure") : m < a ? T("Mantén para caminar de puntitas", "Hold to tiptoe") : m < b ? T("¿Se le tronó la burbuja? ¡Suelta!", "His bubble popped? Let go!") : m < vio + 1500 ? T("Si te mueves, ¡vuelas!", "Move and you fly!") : T("Agarra tu bulto y sácalo primero", "Grab your bundle and get it out first"), T("Así se juega", "How to play")); }
  if (v.phase === "mira") {
    if (t - v.at < R.LEE) return say(de, v.gana > 1 ? T(`Gana quien junte ${v.gana}`, `First to win ${v.gana}`) : T("Gana el primero que lo saque", "First one out wins"));
    say(T("Prepárate…", "Get ready…"), de); const c = Math.ceil((v.until - t) / (R.CUENTA / 3)); if (c !== countdown && c <= 3 && c > 0) { big(String(c), 0.62); audio.efecto("cuenta"); } countdown = c; return;
  }
  if (v.phase === "play") {
    const left = Math.ceil((v.wait - real()) / 1000); if (left > 0) { if (left !== countdown) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left; return say(T("¡Sigue el robo!", "Back to the heist!"), de); }
    const queda = R.fin(v) - t; $("estudio").hidden = false; $("estudio").firstChild.style.transform = `scaleX(${clamp(queda / R.NIVEL[v.level].limite)})`; audio.apura(Math.max(clamp(1 - queda / 20000), guys.some((o) => o.carga) ? 0.55 : 0)); if (queda < 10000 && queda > 9000 && unaVez("d")) { audio.efecto("alerta"); big(T("¡10 segundos!", "10 seconds!"), 1.1, true); }
    const p = primero(v), va = guys[p].carga ? T(`${quien(p)} ya trae el tesoro`, `${quien(p)} has the treasure`) : T(`Va adelante ${quien(p)}`, `${quien(p)} is ahead`); if (own && !own.in && !SOLO) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), va);
    return say(ojo === "abre" ? T("¡Abrió un ojo!", "He opened an eye!") : ojo === "duda" ? (v.ojos.at(-1)?.p !== undefined ? T(`¡Piedra de ${quien(v.ojos.at(-1).p)}!`, `Rock by ${quien(v.ojos.at(-1).p)}!`) : T("¿Mmm…?", "Hmm…?")) : ojo === "queja" ? T("Falsa alarma…", "False alarm…") : cayo && !SOLO ? T("¡Otra vez desde el principio!", "Back to the start!") : own && !SOLO && g.carga ? T("¡Sácalo de aquí!", "Get it out!") : T("Zzz… Zzz…", "Zzz… Zzz…"), va);
  }
  if (v.phase === "sale") say(v.gano === null ? T("Se acabó el tiempo", "Time’s up") : v.porque === "trae" ? T("Iba más cerca de la salida con su tesoro", "Closest to the exit with the treasure") : v.porque === "solo" ? T("Se queda con este robo", "Takes this heist") : T("¡Kaido se despertó!", "Kaido woke up!"), de);
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew) return; const v = playing() ? room.view : null, t = reloj(v, now()), dq = paused() && v ? 0 : dt;
  if (v && u === null && v.phase !== "intro") mundo.largo(v.L); entrada(v, t); if (u !== null) mundo.largo(GUION.L); intenta(); const k = dragon(v, t, dq, ms), ojo = k.o.que; piedra(v, t); if (dq || !v) gente(dt, t, ms, ojo); muestra(dt, ojo); script(v, t, ojo); frameCamera(dt, v, t); mundo.mueve(sacri.activo() ? dt : dq, ms, k); sacri.pinta(dt); stage.pintar(dt);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);

/** En este aparato, sin internet: las mismas reglas y tres que juegan solos (reaccionan a lo que se ve; nunca saben lo que viene). */
function demo() {
  const own = HASH.has("ver") ? -1 : 0, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(","), m = { t: "s", me: own, status: "waiting", maldad: malDePrueba(), error: null, places: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Date.now() + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, gana: Number(HASH.get("g")) || 2, sac: sacDePrueba(), maldad: malDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: JSON.parse(JSON.stringify(R.view(s))), places: R.places(s) }; luego(() => estado(x)); }; globalThis.__s = s;
  /** Hasta cuándo se avienta cada quien antes de soltar, según la dificultad. */
  const TOPE = { 1: [1800, 3000], 2: [1100, 2600], 3: [600, 1700], 4: [300, 1000] }[level], bots = s.players.map(() => ({ rap: 250 + Math.random() * 170, tope: TOPE[0] + Math.random() * (TOPE[1] - TOPE[0]), at: 0, tira: Date.now() + 9000 + Math.random() * 9000 })), juega = (i, h, t) => R.move(s, i, { n: s.players[i].n + 1, h, t }, t);
  sala = { jugada: (d) => luego(() => { if (R.move(s, own, d, Date.now())) send(); }), ahora: () => Date.now(), salir() {} };
  setInterval(() => {
    const t = Date.now(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; }
    if (s.phase === "play" && t >= s.wait && s.cierra === null) { const o = R.view(s).ojos.at(-1); s.players.forEach((p, i) => {
      const e = bots[i]; if ((i === own && !SOLO) || !p.in) return; if (!R.enPie(p)) return void (e.at = t + 350 + Math.random() * 500); const ve = t - e.rap - Math.random() * 90, malo = o && ve >= o.a && !(o.c !== null && ve >= o.c);
      if (s.maldad && !p.on && t > e.tira && R.puede(s, p, t) && s.players.some((q, j) => j !== i && q.on && R.enPie(q))) { e.tira = t + 7000 + Math.random() * 12000; e.at = t + 1700; any = R.move(s, i, { n: p.n + 1, k: 1, t }, t) || any; return; }
      if (p.on && (malo || t - p.t0 > e.tope * (0.7 + Math.random() * 0.6))) { any = juega(i, 0, t) || any; e.at = t + (malo ? 80 : 170 + Math.random() * 260); } else if (!p.on && !malo && t > e.at && t > s.abre + 200 + i * 70) any = juega(i, 1, t) || any;
    }); }
    if (sacri.prueba(R, s, t) || any) send();
  }, 16);
  estado({ ...m, status: "playing", view: JSON.parse(JSON.stringify(R.view(s))) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); await document.fonts?.load('60px "Lilita One"').catch(() => {}); mundo = crearMundo(stage); c.listo(stage.renderer);
    kaido = c.crear({ color: COLORES[0], ropa: TRAJES.kaido.ropa }); scene.add(kaido.root); await kaido.lista; kaido.cara3 = kaido.root.getObjectByName("kaido_bigote"); mundo.moco.position.set(0.07, 0.98, 0.6); kaido.cara3?.add(mundo.moco); progress(75);
    crew = c; dobles = GUION.actos.map((a, k) => { const g = ladron(a.color, k); g.suyo = mundo.bulto(); g.suyo.scale.setScalar(SIZE); g.root.visible = false; if (k) { g.carga = true; g.gira = 0; } return g; }); await Promise.all(dobles.map((g) => g.lista));
    mio = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.54, 48).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false })); mio.renderOrder = 3; mio.visible = false; scene.add(mio); progress(85); crew = null;
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await stage.calienta(crew, [kaido, ...dobles, ...guys], mundo.dibujos); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__kaido = { get room() { return room; }, get guys() { return guys; }, stage, hold, release, get mundo() { return mundo; }, get view() { return view; }, get yo() { return yo; }, get pend() { return pend; } };
