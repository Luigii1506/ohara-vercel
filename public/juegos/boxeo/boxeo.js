// «Boxeo pirata»: dibujo, cámara, los dos botones y el sonido. Las reglas (las mismas de la sala) están en boxeo-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&g=2][&yo=2][&ya=1][&lag=120]   en este aparato, sin guardar nada, contra una que juega sola
// TODO lo que se ve sale de la hora de la sala: `est(h)` hace la MISMA cuenta que ella con lo que ya sabe más lo que tú acabas de tocar. Por eso tu golpe y tu
// esquive se ven al instante, y si a la sala le llegó algo distinto, se corrige solo.
import * as THREE from "three";
import * as R from "./boxeo-reglas.js";
import * as audio from "./boxeo-audio.js";
import { crearBot, crearBots } from "./boxeo-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearBrazo } from "../coliseo/mano.js";
import { crearMundo, LADO, RING } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
// En español siempre (dueño 2026-12-27), aunque el teléfono esté en inglés; solo cambia a quien ESCOGIÓ inglés en el menú de Ohara.
const EN = !OBS && /(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#ffd23a", "#ee7f38", "#3fb7bd", "#e8432f", "#ffffff"], PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, tramo = (t, a, b) => suave((t - a) / (b - a)), mix = (a, b, k) => a + (b - a) * k, sale = (x) => 1 - (1 - clamp(x)) ** 3;
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
let mundo, crew, usopp, duelo = [], shake = 0, k = 1; // k: 0 = teléfono parado … 1 = pantalla ancha
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), m4 = new THREE.Matrix4(), a0 = V(), a1 = V(), a2 = V(), a3 = V(), eX = V(), eY = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
/** Apunta un hueso (el que sigue es `child`) hacia un punto del mundo. */
function apunta(g, bone, child, target) { const b = g.bones[bone], c = g.bones[child]; if (!b || !c) return; b.updateWorldMatrix(true, true); a0.setFromMatrixPosition(b.matrixWorld); a1.setFromMatrixPosition(c.matrixWorld).sub(a0).normalize(); a2.copy(target).sub(a0).normalize(); spin.setFromUnitVectors(a1, a2); b.parent.getWorldQuaternion(q0); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); b.updateMatrixWorld(true); }

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], ended = false, seenPhase = "", quieto = false;
/** Lo que toqué y la sala todavía no apunta: [{ n, a, t }]. */
let mios = [], num = 0;
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, juego = () => me() >= 0 && !MIRA && !HASH.has("solo");
/** Cómo va la ronda a la hora `h`: lo cerrado por la sala + lo que ya llegó + lo mío que va en camino. */
function est(h) { const v = room.view; if (!v.base) return null; const q = mios.length ? [...v.q, ...mios.map((m) => ({ ...m, i: me(), t: Math.max(m.t, v.base.t + 1) }))].sort((a, b) => a.t - b.t) : v.q; return R.cuenta(v.base, q, h); }

const SOLOS = ["chest", "footL", "footR", "head"], VUELTA = ["lean", "twist", "legs", "roll", "cab"], QUIEN = [["luffy_box", "Luffy"], ["foxy_box", "Foxy"]], CURA = [["curita", -0.36, 1.3, 0.42, 0.34], ["ojo", 0.3, 1.63, 0.5, 0.5], ["curita", 0.4, 1.95, 0.4, 0.3]];
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}·${s.avatar}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const d of duelo) scene.remove(d.g.root, ...d.gl.map((q) => q.o.g), ...d.gl.map((q) => q.brazo.root)); $("tags").replaceChildren(); duelo = []; tags = [];
  [0, 1].forEach((i) => { // si todavía no hay segunda persona en la mesa, ahí va uno de práctica
    const s = room.seats[i] ?? { name: T("Práctica", "Practice"), avatar: null, color: room.seats[0]?.color === 1 ? 0 : 1 }, color = COLORES[s.color] ?? COLORES[0], own = i === me(), lado = i ? 1 : -1, g = crew.crear({ color, ropa: TRAJES[QUIEN[i][0]].ropa, traje: s.traje }); scene.add(g.root); g.root.rotation.order = "YXZ";
    // Dos guantes con su brazo: [el de adelante (del lado de la cámara), el de atrás]
    const gl = [0, 1].map((j) => { const o = mundo.crearGuante(color); scene.add(o.g); return { o, brazo: crearBrazo({ grad: stage.grad, scene }), hueso: (j === 0) === (i === 1) ? "L" : "R", at: V(), dir: V(-lado), s: 1, q: { at: V(), dir: V(-lado), s: 1, sig: 18 } }; });
    const d = { i, lado, color, g, gl, x: lado * LADO, y: 0, z: 0, gx: 0, giro: -lado * PI / 2, rx: 0, sq: 0, squash: 0, anim: "idle", visible: true, primera: true, sig: 16, oro: 0, or: 0, gris: 0, gr: 0, q: { lean: 0, twist: 0, legs: 0, roll: 0, cab: 0 }, p: { lean: 0, twist: 0, legs: 0, roll: 0, cab: 0 }, rest: Object.fromEntries(SOLOS.map((n) => [n, g.bones[n].quaternion.clone()])), afro: { x: 0, v: 0, y: 0, vy: 0 }, curas: [] }; duelo.push(d);
    g.lista.then(() => { d.cinto = g.root.getObjectByName("box_campeon"); if (d.cinto) d.cinto.visible = false; d.pelo = g.root.getObjectByName("luffy_afro"); if (d.pelo) d.pelo.userData = { ...d.pelo.userData, p0: d.pelo.position.clone(), r0: d.pelo.quaternion.clone(), s0: d.pelo.scale.clone() }; });
    const card = cartas()[i]; card.style.setProperty("--c", color); card.querySelector(".foto").replaceChildren(...foto(s)); card.querySelector(".cab b").replaceWith(nombre(own ? T("TÚ", "YOU") : s.name)); cuida(card.querySelector(".cab")); card.querySelector(".pts").replaceChildren();
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push(t);
  }); vidaDe.length = 0;
}
/** Las curitas y el ojo morado se pegan a la cabeza (con ella parada). */
function curar(d) { if (d.curas.length) return; const { g } = d; g.root.updateMatrixWorld(true); for (const [n, x, y, z, w] of CURA) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w), new THREE.MeshBasicMaterial({ map: mundo.heridas[n], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); m.position.set(x, y, z + 0.1); m.rotation.set(y > 1.8 ? -0.7 : 0, x * 1.25, 0); g.root.add(m); g.root.updateMatrixWorld(true); g.bones.head.attach(m); m.visible = false; d.curas.push(m); } }
const foto = (s) => [s.avatar ? el("img", { src: s.avatar, alt: "" }) : s.name.replace("@", "").slice(0, 1).toUpperCase()], cartas = () => document.querySelectorAll("#top .lado"), soloNombre = (i) => room.seats[i].name.replace(/^@/, "");
function marcador(v, menos = -1) { cartas().forEach((card, i) => { const box = card.querySelector(".pts"), w = v.players[i].w - (menos === i ? 1 : 0); while (box.children.length < v.gana) box.append(el("i")); while (box.children.length > v.gana) box.lastChild.remove(); [...box.children].forEach((p, j) => p.classList.toggle("on", j < w)); }); }
/** Las barras de vida. */
const vidaDe = []; function vidas(v) { cartas().forEach((card, i) => { if (vidaDe[i] === v[i]) return; const box = card.querySelector(".vida"), f = v[i] / R.VIDA, baja = vidaDe[i] !== undefined && v[i] < vidaDe[i]; vidaDe[i] = v[i]; for (const e of box.children) e.style.transform = `scaleX(${f})`; box.classList.toggle("media", f <= 0.55 && f > 0.27); box.classList.toggle("poca", f <= 0.27); if (baja) { box.classList.remove("dale"); void box.offsetWidth; box.classList.add("dale"); } duelo[i].curas.forEach((m, j) => (m.visible = f <= [0.62, 0.4, 0.2][j])); }); }
/** El aire de cada quien (y el mío, grande, encima de los botones). */
function aires(b, t) { const pinta = (box, i) => { const a = b ? R.aire(b.p[i], t) : R.AIRE, no = Boolean(b) && R.estado(b.p[i], t) === "cansado"; box.classList.toggle("no", no); [...box.children].forEach((e, j) => { const f = clamp(a - j).toFixed(2); if (e.f !== f) { e.f = f; e.style.setProperty("--f", f); } }); }; cartas().forEach((c, i) => pinta(c.querySelector(".aire"), i)); if (juego()) pinta(document.querySelector("#mio .aire"), me()); }
let reloj_ = ""; function reloj(text, small = "", cls = "") { const key = text + small + cls; if (key === reloj_) return; reloj_ = key; const r = $("rally"); r.children[0].textContent = text; r.children[1].textContent = small; r.className = cls; }

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const key = text + small; if (key === said) return; said = key; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, cls = "", small = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.replaceChildren(text, ...(small ? [el("small", { textContent: small })] : [])); b.style.setProperty("--t", `${secs}s`); b.className = `${cls}${text.length > 17 ? " largo" : ""}`; void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const show = $("show"); let puesto = "";
/** Un letrero del show a la vez (título, ficha, VS): `key` null = lo quita. */
function letrero(key, make) { if (puesto === (key ?? "")) return; puesto = key ?? ""; for (const e of show.children) { e.classList.add("bye"); setTimeout(() => e.remove(), 260); } if (key) show.append(make()); }
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const project = (p) => { a3.copy(p).project(camera); return [((a3.x + 1) / 2) * innerWidth, ((1 - a3.y) / 2) * innerHeight]; };
function destello(alpha = 0.8, ms = 260, color = "#fff") { if (calm) alpha *= 0.3; const f = $("flash"); f.style.background = color; f.animate([{ opacity: alpha }, { opacity: 0 }], { duration: ms, easing: "ease-out" }); }
const negativo = (ms = 60) => { if (!calm) $("neg").animate([{ opacity: 1 }, { opacity: 1 }], { duration: ms }); };
const rayas = (alpha = 0.6, ms = 260) => { if (!calm) $("rayas").animate([{ opacity: alpha, transform: "scale(1.12)" }, { opacity: 0, transform: "scale(1)" }], { duration: ms, easing: "ease-out" }); };
function pop(at, cls, text, ms = 700) { const e = el("div", { className: cls }, text); e.at = at; $("pops").append(e); setTimeout(() => { e.style.transition = "opacity .18s"; e.style.opacity = 0; setTimeout(() => e.remove(), 200); }, ms); while ($("pops").children.length > 3) $("pops").firstChild.remove(); return e; }
const fuera = () => $("pops").replaceChildren();

function waiting() {
  const missing = room.seats.filter((s) => !s.here), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : room.seats.length < 2 ? T("Falta tu rival", "Waiting for your rival") : !missing.length ? T("¡Listos!", "All set!") : missing.length > 1 ? T("Faltan los dos", "Waiting for both") : T(`Falta ${soloNombre(room.seats.indexOf(missing[0]))}`, `Waiting for ${soloNombre(room.seats.indexOf(missing[0]))}`), room.status === "starting" ? "" : !missing.length && room.seats.length > 1 ? T("Ohara ya casi empieza", "Ohara is about to start") : "");
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com​/juegos", "Go to oharatcg.com​/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Practica: cuando veas venir el golpe, ESQUIVA. Luego luego pega tú: ese golpe es más fuerte.", "Practice: when you see the punch coming, DODGE. Then hit back right away: that punch is stronger.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], v = room.view;
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "ronda" : "rondas"}`, `${p.score} ${p.score === 1 ? "round" : "rounds"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).map((q) => q.replaceAll(" ", " ")).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  const mia = own && !MIRA, { g, s } = v.players[mia ? me() : won.seat], quien = mia ? T("Conectaste", "You landed") : T(`${room.seats[won.seat].name} conectó`, `${room.seats[won.seat].name} landed`), dato = el("p", { textContent: T(`${quien} ${g} ${g === 1 ? "golpe" : "golpes"} y ${mia ? "esquivaste" : "esquivó"} ${s}`, `${quien} ${g} ${g === 1 ? "punch" : "punches"} and dodged ${s}`) });
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 && !MIRA ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), dato, list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("say").hidden = $("top").hidden = $("mandos").hidden = $("big").hidden = true; said = ""; letrero(null); $("cine").classList.remove("on"); fuera(); mundo.limpia();
  audio.musica("feria"); audio.volumen(0.26); audio.efecto("gana"); for (let n = 0; n < 9; n++) setTimeout(cuete, n * 560);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
/** Un cuete en el cielo, detrás del ring. */
const cuete = () => { const at = mundo.enBarco((Math.random() - 0.5) * 11, 5.6 + Math.random() * 4, -9 - Math.random() * 4), c = CONFETI[Math.floor(Math.random() * 4)]; audio.efecto("cuete"); setTimeout(() => { brillos(at, 28, [c, "#ffffff", "#ffe58a"], { up: 3.4, spread: 6, size: 1, life: 1.3, grav: 3.4 }); mundo.dibujo("aro", at, { de: 0.4, a: 5, vida: 0.4, color: c, alpha: 0.7 }); mundo.grita(0.8); }, 360); };

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { duelo[i].g.salto(); audio.efecto("entra"); } }); $("espera").hidden = false; $("mandos").hidden = !juego() || Boolean(m.error); waiting(); return; }
  if (saco) { saco = null; fuera(); mundo.limpia(); } $("espera").hidden = true; if (paused() !== quieto) { quieto = paused(); $("pausa").hidden = !quieto || ended; audio.volumen(quieto ? 0.05 : 0.3); }
  const v = m.view, key = `${v.phase}${v.round}·${v.phase === "ronda" ? v.at : ""}`; if (seenPhase !== key) { seenPhase = key; hechos.clear(); phase(v); }
  if (me() >= 0 && v.phase === "juego") { const n = v.players[me()].n; mios = mios.filter((x) => x.n > n && now() - x.t < 2600); num = Math.max(num, n); }
}
function phase(v) {
  if (v.phase === "ronda" || v.phase === "intro") { mios = []; num = 0; vistos.clear(); fuera(); marcador(v); vidas(v.sigue ? v.sigue.p.map((p) => p.v) : [R.VIDA, R.VIDA]); aires(null); reloj("VS"); mundo.limpia(); for (const d of duelo) if (d.cinto) d.cinto.visible = false; }
  if (v.phase !== "juego") mios = []; if (v.phase !== "intro") letrero(null); $("top").hidden = v.phase === "intro"; $("mandos").hidden = !juego() || !(v.phase === "ronda" || v.phase === "juego"); boton(null);
  audio.musica(v.phase === "juego" ? "pelea" : v.phase === "punto" ? "nada" : "feria"); audio.volumen({ intro: 0.42, ronda: 0.26, juego: 0.3, punto: 0.2 }[v.phase] ?? 0.2); audio.apura(0);
  if (v.phase === "over") { ended = true; setTimeout(podium, 200); }
}

// ---------- Los dos botones ----------
/** Cómo se ven según lo que puedes hacer: GOLPE dorado = contragolpe · grises = cansado. */
let botonK = ""; function boton(p, t) { const contra = Boolean(p) && R.conContra(p, t), no = Boolean(p) && R.estado(p, t) === "cansado", key = `${contra}${no}`; if (key === botonK) return; botonK = key; const g = $("golpe"); g.classList.toggle("contra", contra); g.classList.toggle("no", no); $("esquiva").classList.toggle("no", no); g.lastElementChild.textContent = contra ? T("¡CONTRA!", "COUNTER!") : T("GOLPE", "PUNCH"); if (contra) { audio.efecto("lista"); navigator.vibrate?.(18); } }
function toco(a, e) {
  const b = $(a === "g" ? "golpe" : "esquiva"); b.classList.add("dale"); setTimeout(() => b.classList.remove("dale"), 110); const pc = performance.now(), hace = e?.timeStamp > pc - 200 && e.timeStamp <= pc ? pc - e.timeStamp : 0, t = Math.round(now() - hace);
  if (room && !playing() && juego()) { saco?.q.push({ i: me(), a, t: Math.max(t, saco.b.t + 1) }); return; }
  if (!playing() || room.view.phase !== "juego" || !juego() || ended || paused() || est(t)?.fin) return;
  const x = { n: ++num, a, t }; mios.push(x); sala.jugada({ r: room.view.round, n: x.n, a, t }); navigator.vibrate?.(a === "g" ? 12 : 8);
}
for (const [id, a] of [["esquiva", "e"], ["golpe", "g"]]) $(id).addEventListener("pointerdown", (e) => { e.preventDefault(); audio.abrir(); toco(a, e); });
// Toda la pantalla cuenta: a la izquierda ESQUIVAR, a la derecha GOLPE
$("c").addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button) return; e.preventDefault(); audio.abrir(); if (!$("mandos").hidden) toco(e.clientX > innerWidth * 0.47 ? "g" : "e", e); });
const TECLAS = { Space: "e", ArrowLeft: "e", ArrowDown: "e", KeyA: "e", KeyS: "e", ArrowRight: "g", ArrowUp: "g", KeyD: "g", KeyW: "g", KeyJ: "g", Enter: "g" };
addEventListener("keydown", (e) => { const a = TECLAS[e.code]; if (!a || e.repeat || $("mandos").hidden) return; e.preventDefault(); audio.abrir(); toco(a, e); });
if (matchMedia("(hover:hover) and (pointer:fine)").matches) { document.body.classList.add("teclas"); $("esquiva").dataset.k = "←"; $("golpe").dataset.k = "→"; }
/** Si se fue la señal un momento, lo que toqué se vuelve a mandar en orden (la sala no cuenta dos veces el mismo número). */
setInterval(() => { if (mios.length && !DEMO && playing() && !paused() && now() - mios[0].t > 140) for (const x of mios) sala.jugada({ r: room.view.round, n: x.n, a: x.a, t: x.t }); }, 150);

// ---------- El director ----------
const hechos = new Set(), vistos = new Set();
/** Una vez, cuando `t` pasa por `at` (si se llegó tarde, ya no). */
const pasa = (key, t, at, set = hechos) => { if (t < at || set.has(key)) return false; set.add(key); return t - at < 450; };
/** De dónde mira cada quien: en el teléfono, por encima del hombro del suyo (el golpe viene hacia ti); en el stream, de lado. El barco se acomoda atrás. */
let Y0 = 0; const esquina = () => (juego() ? (me() ? 1 : -1) * mix(0.72, 0.36, k) : 0);
/** Una toma. `sig` > 20 = corte de cámara. `yaw` se suma al de quien mira. */
let corte = null; const toma = (id, o, sig = 5) => { corte = { id, sig, tilt: 0.1, dist: 14, ...o, yaw: Y0 + (o.yaw ?? 0) }; };
const mejor = (ws, hs) => [mix(ws[0], ws[1], k), mix(hs[0], hs[1], k)], CARA = (d) => V(d.x - d.lado * 0.45, d.y + 1.5 * (1 - d.sq * 0.4), d.z + 0.35);
/** La toma de la pelea: los dos completos. `z` = qué tanto se acerca y hacia qué lado. */
const pelea = (sig = 6, z = 0, hacia = 0) => { const mio = juego(); toma("pelea", { at: [hacia * z + (mio ? (me() ? 0.12 : -0.12) * (1 - k) : 0), mio ? mix(1.45, 1.5, k) : 1.42, 0], w: (mio ? mix(4.55, 7.4, k) : mix(5.1, 7.8, k)) * (1 - z * 0.42), h: mix(3.7, 3.6, k) * (1 - z * 0.42), tilt: mio ? mix(0.2, 0.13, k) : mix(0.09, 0.08, k) }, sig); };
let empuja = 0, calor = 0, enRing = false; const cielo = (meta, dt) => { calor += (meta - calor) * Math.min(1, dt * 3); mundo.calor(calor); };

/** Dónde va el guante `j` (0 el de adelante, 1 el de atrás): `f` = hacia el rival. `sig` = qué tan rápido llega. */
function guante(d, j, f, y, z, s = 1, dir = [1, 0.35, 0], sig = 20) { const q = d.gl[j].q, w = -d.lado; q.at.set(d.x + w * f, d.y + y, d.z + z); q.dir.set(w * dir[0], dir[1], dir[2]).normalize(); q.s = s; q.sig = sig; q.pega = null; }
const base = (d) => { d.x = d.lado * LADO; d.y = d.z = d.rx = d.sq = d.vuelta = d.oro = d.gris = 0; d.lona = false; d.visible = true; d.anim = "idle"; d.sig = 16; d.gx = -d.lado * (PI / 2 - 0.5) + Y0 * 0.55; };
/** En guardia: brinquitos, los guantes arriba y la cara a la vista. */
function guardia(d, h, vivo = 1) { const s = Math.sin(h / 155 + d.i * 1.7), c = Math.cos(h / 310 + d.i); d.y = Math.max(0, s) * 0.045 * vivo; d.x += c * 0.035 * vivo; Object.assign(d.q, { lean: 0.12, twist: 0.1 + c * 0.05, legs: 0.5, roll: 0, cab: 0 }); guante(d, 0, 0.62, 0.94 + s * 0.035, 0.46); guante(d, 1, 0.8, 1.02 - s * 0.035, -0.3); }
const LLEGA = LADO * 2 - 0.86, seg = (j, a, b, u) => a.map((x, i) => mix(x, b[i], u));
/** El golpe de `d` en `u` (0 = tocó · 1 = llega). `ms` = cuánto dura. */
function golpea(d, q, u, ms) {
  const j = q === 1 || q === 3 ? 0 : 1, z = j ? -0.1 : 0.3, S = q === 4 ? 0.12 : 1 - Math.min(0.4, 135 / ms), atras = q === 3 ? [-0.15, 0.42, 0.85] : q === 4 ? [0.35, 1.2, 0.3] : j ? [-0.3, 1.72, -0.55] : [-0.3, 1.6, 0.8], fin = q === 3 ? [LLEGA - 0.05, 1.12, 0.12] : [LLEGA, 1.42, z * 0.5], gordo = q === 3 ? 1.75 : q === 4 ? 1.5 : 1.42; d.sig = 30; guante(d, 1 - j, 0.7, 1.08, j ? 0.42 : -0.24);
  if (u < S) { const c = sale(u / S * 1.7), t = Math.sin(u * 90) * 0.016 * c; guante(d, j, mix(0.7, atras[0], c) + t, mix(1.05, atras[1], c) + t, mix(z, atras[2], c), mix(1, gordo, c), q === 3 ? [0.8, 0.7, 0] : [1, 0.12, 0], 42); Object.assign(d.q, { lean: q === 3 ? 0.3 * c : -0.24 * c, twist: (j ? 0.6 : -0.7) * c, legs: 0.6 + (q === 3 ? 0.35 * c : 0), roll: 0 }); d.x += d.lado * 0.2 * c; if (q === 3) d.sq = 0.34 * c; }
  else { const e = ((u - S) / (1 - S)) ** 1.6, p = seg(j, atras, fin, e); if (q === 3) p[1] = mix(atras[1], fin[1], e ** 1.8); guante(d, j, ...p, gordo, q === 3 ? [mix(1, 0.25, e), mix(0.2, 1, e), 0] : [1, 0.04, 0], 90); Object.assign(d.q, { lean: 0.3, twist: (j ? -0.6 : 0.6) * e, legs: 0.85 }); d.x -= d.lado * 0.3 * e; d.sq = q === 3 ? -0.1 * e : 0; }
  d.oro = q === 4 ? 1 : 0;
}
/** Cuánto tarda en verse el golpe que le das al OTRO: si su esquive viene en camino por internet, alcanza a llegar. Lo tuyo se ve al instante. */
const DUDA = 80, tarda = (i) => (i === me() && juego() ? 0 : juego() ? DUDA : 0), QUIETO = 70;

/** Cómo está `d` según las reglas a la hora `t`. */
function pose(d, b, t, N) {
  const p = b.p[d.i], o = b.p[1 - d.i], e = R.estado(p, t), u = t - p.t0, w = -d.lado; base(d); guardia(d, t); d.g.cara(p.v <= R.VIDA * 0.27 ? "ouch" : "cat", 0.2); d.oro = R.conContra(p, t) ? 0.75 + Math.sin(t / 45) * 0.25 : 0;
  const zafo = b.ev.findLast((x) => x.k === "esquiva" && x.i === d.i); if (e === "esquiva" || (zafo && t - zafo.t < 190 && e === "libre")) { // se agacha o se echa para atrás (contra el gancho siempre para atrás)
    if (e === "esquiva") d.esq = { t0: p.t0, atras: o.e === "arma" && o.q === 3 ? true : Math.round(p.t0) % 3 === 0 }; const t0 = d.esq?.t0 ?? zafo.t - 100, a = sale((t - t0) / 90) * (1 - tramo(t, t0 + N.esquiva - 20, t0 + N.esquiva + N.pies)); d.sig = 34; d.oro = zafo && t - zafo.t < 190 ? 1 : 0; d.g.cara("cat", 0.2);
    if (d.esq?.atras) { d.x -= w * 0.3 * a; Object.assign(d.q, { lean: -0.75 * a, legs: 0.5 + 0.5 * a, twist: 0, roll: 0, cab: 0.2 * a }); guante(d, 0, 0.5, 0.86, 0.5); guante(d, 1, 0.62, 0.95, -0.24); } else { d.sq = 0.9 * a; Object.assign(d.q, { lean: 0.2 * a, legs: 0.5 + 0.7 * a, twist: 0.5 * a, roll: 0.35 * a * d.lado, cab: 0 }); guante(d, 0, 0.62, mix(0.98, 0.62, a), 0.46, 1, [1, 0.35, 0], 34); guante(d, 1, 0.76, mix(1.12, 0.74, a), -0.2, 1, [1, 0.35, 0], 34); } return;
  }
  if (e === "arma") { d.g.cara(p.q >= 3 ? "happy" : "cat", 0.2); return golpea(d, p.q, u / (p.tc - p.t0), p.tc - p.t0); }
  if (e === "sigue") { const q = p.q, k1 = u < QUIETO ? 0 : clamp((u - QUIETO) / Math.max(60, p.l - p.t0 - QUIETO)), j = q === 1 || q === 3 ? 0 : 1; golpea(d, q, 1, 200); d.g.cara("happy", 0.4); if (q === 3) { guante(d, j, LLEGA - 0.35, mix(1.12, 2.3, sale(k1 * 2.4)), 0.16, 1.45, [0.2, 1, 0], 40); d.y = Math.sin(clamp(k1 * 1.6) * PI) * 0.42; } if (k1 > 0.55) guardia(d, t); return; }
  if (e === "abierto") { // falló: se va de paso y queda vendido
    const q = p.q, k1 = clamp(u / (p.l - p.t0)), j = q === 1 || q === 3 ? 0 : 1, a = 1 - tramo(k1, 0.78, 1), s = Math.sin(t / 48); d.g.cara("ouch", 0.3); d.x += w * 0.42 * sale(k1 * 3) * a; Object.assign(d.q, { lean: 0.62 * a, legs: 0.9, twist: (j ? -0.7 : 0.7) * a, roll: s * 0.12 * a, cab: -0.2 }); d.gris = 0.35 * a; if (k1 < 0.24) guante(d, j, LLEGA + 0.35, q === 3 ? 2.3 : 1.36, j ? -0.05 : 0.2, 1.2, q === 3 ? [0.2, 1, 0] : [1, 0, 0], 60); else guante(d, j, 0.85, 0.75 + s * 0.22, j ? -0.5 : 0.75, 1, [1, 0, j ? -0.4 : 0.4], 22); guante(d, 1 - j, 0.1, 0.85 - s * 0.22, j ? 0.85 : -0.7, 1, [0.3, -0.3, j ? 1 : -1], 22); return;
  }
  if (e === "herido") {
    const q = p.h?.q ?? 1, dur = p.l - p.t0, k1 = clamp((u - QUIETO) / (dur - QUIETO)), a = u < QUIETO ? 1 : 1 - k1 ** 1.6, m = q === 2 ? -1 : 1; d.sig = 50; d.g.cara("ouch", 0.35); if (u < QUIETO) { d.sq = 0.3; d.x += Math.sin(t / 7) * 0.03; Object.assign(d.q, { lean: -0.35, twist: 0.5 * m, cab: q === 3 ? -0.7 : 0, roll: 0 }); return; }
    d.x -= w * [0, 0.34, 0.44, 0.52, 0.95][q] * mix(0.6, 1, k) * sale(k1 * 3) * (q >= 3 ? 1 - tramo(k1, 0.8, 1) : a); d.y = (q === 3 ? 0.75 : q === 4 ? 0.3 : 0.08) * Math.sin(clamp(k1 * 1.5) * PI); Object.assign(d.q, { lean: (q >= 3 ? -0.85 : -0.5) * a, twist: 0.7 * m * a, legs: 0.6, roll: Math.sin(t / 60) * 0.16 * a * (q >= 3 ? 1 : 0.4), cab: q === 3 ? -0.8 * a : -0.2 * a }); guante(d, 0, 0.2, 0.75 + a * 0.5, 0.95, 1, [0.4, 0.5, 0.8], 24); guante(d, 1, 0.25, 0.7 + a * 0.6, -0.8, 1, [0.4, 0.5, -0.8], 24); if (q === 4 && k1 > 0.12 && k1 < 0.3) mundo.cuerda(d.lado, 1); return;
  }
  if (e === "choque") { const k1 = clamp((u - 40) / (p.l - p.t0)); d.g.cara("ouch", 0.2); if (u < 60) { guante(d, 0, LADO - 0.16, 1.3, 0.2, 1.25, [1, 0, 0], 60); d.x += w * 0.18; } else { d.x -= w * 0.34 * Math.sin(k1 * PI); Object.assign(d.q, { lean: -0.4 * (1 - k1), twist: -0.5 * (1 - k1) }); guante(d, 0, 0.35, 1.5 - k1 * 0.4, 0.75, 1, [0.5, 0.8, 0.3]); } return; }
  if (e === "cansado") { const s = Math.sin(t / 170); d.g.cara("cry", 0.3); d.gris = 1; d.sq = 0.12 + s * 0.05; Object.assign(d.q, { lean: 0.6, legs: 0.75, twist: s * 0.12, roll: s * 0.1, cab: 0.18 }); guante(d, 0, 0.42, 0.3 + s * 0.04, 0.6, 0.94, [0.4, -1, 0], 12); guante(d, 1, 0.5, 0.28 - s * 0.04, -0.4, 0.94, [0.4, -1, 0], 12); }
}
/** Lo que pasa cuando el golpe `q` conecta en `d`. */
function pum(d, q, { mal = false, ko = false } = {}) {
  const at = CARA(d), mio = d.i === me() && juego(), F = q >= 3; mundo.dibujo(F ? "fuerte" : "golpe", at, { de: F ? 1.2 : 0.8, a: F ? 2.9 : 1.8, vida: F ? 0.26 : 0.2, detras: false }); if (F) mundo.dibujo("rayas", at, { de: 2.6, a: 6.5, vida: 0.22, detras: false }); mundo.dibujo("aro", at, { de: 0.5, a: F ? 4 : 2.4, vida: 0.26, detras: false, color: q === 4 ? "#ffd23a" : "#fff" });
  mundo.estrellas(at, F ? 7 : 3, { fuerza: F ? 4 : 2.8 }); brillos(at, F ? 18 : 8, ["#ffd23a", "#ffffff", "#ff8a2a"], { up: 3, spread: 4.6, size: 0.36, life: 0.45 }); for (let i = 0; i < (F ? 5 : 2); i++) mundo.dibujo("sudor", at, { de: 0.24, a: 0.16, vida: 0.5, giro: 0, v: V(d.lado * (1.5 + Math.random() * 2.5), 2 + Math.random() * 2.4, 0.4), cae: 9, detras: false });
  audio.efecto(ko ? "nocaut" : `g${q}`); shake = Math.max(shake, (F ? 1.05 : 0.55) * (mio ? 1.25 : 1)); empuja = Math.max(empuja, F ? 0.07 : 0.03); if (F) rayas(mio ? 0.5 : 0.4, 230); d.afro.v += d.lado * (F ? 9 : 5); d.afro.vy += q === 3 ? 7 : 3; if (mio) { destello(F ? 0.34 : 0.2, 190, "#ff3a2a"); navigator.vibrate?.(F ? [50, 20, 50] : 34); } mundo.grita(F ? 0.95 : 0.5); if (F && !ko) mundo.humo(V(d.x, 0.08, 0.3), 4, { size: 0.6, up: 0.3, spread: 2, vida: 0.4 });
}
const yo = (i) => i === me() && juego();
/** La ronda completa como va a la hora `t`: gente, golpes y efectos (cada uno una sola vez). `N` = tiempos de la dificultad. `clave` = de quién son los efectos. */
function dibuja(b, t, dt, N, { clave = room.view.round, muda = false } = {}) {
  const id = (s) => `${clave}·${s}`; for (const d of duelo) pose(d, b, t, N);
  for (const d of duelo) {
    const p = b.p[d.i], e = R.estado(p, t), o = duelo[1 - d.i]; if (p.e === "arma") { // se echa para atrás: brilla y suena; con eso lo ves venir
      if (pasa(id(`a${d.i}·${p.t0}`), t, p.t0, vistos)) { audio.efecto(p.q === 3 ? "cargote" : p.q === 4 ? "sale" : "carga"); if (p.q !== 4) d.chispa = { t: performance.now(), q: p.q }; } const S = p.q === 4 ? p.t0 : p.tc - Math.min(0.4 * (p.tc - p.t0), 135); if (p.q !== 4 && pasa(id(`s${d.i}·${p.t0}`), t, S, vistos)) audio.efecto("sale"); if (t > S && !calm) { const q = d.gl[p.q === 1 || p.q === 3 ? 0 : 1]; mundo.dibujo("brillo", q.at, { de: p.q >= 3 ? 0.62 : 0.4, a: 0.1, vida: 0.12, color: p.q === 4 ? "#ffd23a" : "#ffffff", alpha: 0.75 }); }
    }
    if (e === "esquiva" && pasa(id(`e${d.i}·${p.t0}`), t, p.t0, vistos)) { audio.efecto("esquivo"); mundo.humo(V(d.x, 0.05, 0.4), 3, { size: 0.45, up: 0.3, spread: 1.6, vida: 0.32 }); }
    if (e === "cansado" && performance.now() > (d.suda ?? 0)) { d.suda = performance.now() + 170; mundo.dibujo("sudor", V(d.x + (Math.random() - 0.5) * 1.3, 1.9, 0.5), { de: 0.3, a: 0.24, vida: 0.6, giro: 0, v: V((Math.random() - 0.5) * 2, 1.6, 0.3), cae: 6, detras: false }); }
    // El público se aburre de quien no tira
    const ab = R.seAburre(b, d.i), avisa = !b.fin && !muda && t > ab - R.AVISO && t < ab && p.e !== "arma"; if (avisa) { if (pasa(id(`b${d.i}·${ab}`), t, ab - R.AVISO, vistos)) { audio.efecto("abuu"); d.abuu = pop(() => a1.set(yo(d.i) ? 0 : d.x, 3.1, 0), "sena tomate aviso", yo(d.i) ? T("¡Pégale! El público se aburre", "Throw a punch! The crowd is bored") : T("¡El público se aburre!", "The crowd is bored!"), R.AVISO); } mundo.tomate(d.i, 1 - (ab - t) / 520, CARA(d)); } else { if (d.abuu) { d.abuu.remove(); d.abuu = null; } if (!b.fin) mundo.tomate(d.i, -1); }
    void o;
  }
  const letra = (...a) => (muda ? null : pop(...a)); // en la jugada de muestra solo se lee la explicación
  for (const x of b.ev) {
    const d = duelo[x.i], o = duelo[1 - x.i]; if (!pasa(id(`${x.n}${x.k}`), t, x.t + (x.k === "pega" || x.k === "choque" ? tarda(x.i) : 0), vistos)) continue; const arriba = (y) => () => a1.set(d.x, y, 0);
    if (x.k === "pega") { pum(d, x.q, x); if (x.q === 3) letra(arriba(2.8), "sena gancho", T("¡GANCHO!", "UPPERCUT!"), 640); else if (x.q === 4) letra(arriba(2.8), "sena contra", T("¡CONTRA!", "COUNTER!"), 640); else letra(arriba(2.75), "sena pega", `−${x.x}`, 380); }
    if (x.k === "esquiva") { audio.efecto("zafa"); mundo.grita(0.55); mundo.dibujo("brillo", CARA(d).setY(2), { de: 0.3, a: 1.7, vida: 0.26, giro: 0, detras: false }); letra(arriba(2.75), "sena azul", yo(x.i) ? T("¡Ahora pégale!", "Now hit back!") : yo(o.i) ? T("¡Te esquivó!", "Dodged!") : T("¡Esquivó!", "Dodged!"), 560); if (yo(x.i)) navigator.vibrate?.(12); }
    if (x.k === "choque") { audio.efecto("choque"); shake = Math.max(shake, 0.5); mundo.dibujo("choque", V(0, 1.4, 0.4), { de: 0.7, a: 2, vida: 0.22, detras: false }); mundo.estrellas(V(0, 1.4, 0.3), 4); }
    if (x.k === "cansado") { audio.efecto("cansado"); letra(arriba(2.8), "sena cansa", yo(x.i) ? T("¡Sin aire!", "Out of breath!") : T("¡Cansado!", "Tired!"), 1050); }
    if (x.k === "tomate") { const at = CARA(d); audio.efecto("tomate"); mundo.dibujo("tomate", at, { de: 0.7, a: 1.7, vida: 0.7, detras: false, gira: 0 }); mundo.humo(at, 4, { size: 0.4, color: "tomate", up: 1.4, spread: 2, vida: 0.4 }); shake = Math.max(shake, 0.4); mundo.grita(0.8); letra(arriba(2.75), "sena tomate", T("¡Tomatazo!", "Splat!"), 700); d.afro.v += 6; if (yo(x.i)) { destello(0.25, 200, "#e8352a"); navigator.vibrate?.(30); } }
  }
}
/** La vida que ya se vio (la que le quitas al otro baja cuando truena). */
const vivas = (b, t) => b.p.map((p, i) => Math.min(R.VIDA, p.v + (p.h && t < p.h.t + tarda(i) ? p.h.x : 0)));

// ---------- Practicar mientras llegan los demás ----------
let saco = null;
function practica(h, dt) {
  if (!saco) { saco = { b: R.empieza(h, 1, 0), q: [], bot: crearBot({ level: 1, ataca: 2300, ve: 900 }), k: 0 }; vistos.clear(); } const s = saco, el = 1 - me(), a = s.bot.piensa(s.b, el, h); if (a === "g") s.q.push({ i: el, a, t: h }); s.b = R.cuenta(s.b, s.q.sort((x, y) => x.t - y.t), h); s.q = [];
  s.b.lim = h + 60_000; for (const p of s.b.p) { p.ult = h; if (p.v < 45) p.v = R.VIDA; } if (s.b.fin) { saco = null; return practica(h, dt); } dibuja(s.b, h, dt, R.NIVEL[1], { clave: "saco" }); boton(s.b.p[me()], h); aires(s.b, h); $("mandos").classList.add("va");
}

// ---------- Tomas ----------
const MUESTRA = R.TOMAS.barco + R.TOMAS.usopp + R.TOMAS.entra * 2 + R.TOMAS.cara, LEMA = [["¡Con afro pega el triple!", "The afro triples his punch!"], ["Campeón de box… y tramposo", "Boxing champ… and a cheater"]];
/** Festeja con los guantes arriba. */
const festeja = (d, ms, anim = "cheer") => { d.anim = anim; d.g.cara("happy", 0.3); d.gx = Y0; const s = Math.sin(ms / 130), P = [[1, 1.05], [-1, 1.05]]; d.gl.forEach((q, j) => { const l = (j === 0) === (d.i === 1) ? 1 : -1; void P; q.q.pega = V(l * (1.02 + s * 0.06), 1.75 + Math.abs(s) * 0.35, 0.25); q.q.sig = 24; }); };
const pegado = (d, x = 0.85, y = 0.62, z = 0.3) => d.gl.forEach((q, j) => { q.q.pega = V(((j === 0) === (d.i === 1) ? 1 : -1) * x, y, z); q.q.sig = 40; });

function intro(v, t, ms, dt) {
  const { barco, usopp: us, entra, cara } = R.TOMAS; $("cine").classList.add("on"); say(""); cielo(0, dt); usopp.root.visible = true; let h = t; enRing = t > barco - 60 && t < barco + us; for (const d of duelo) { base(d); guardia(d, ms); d.visible = false; d.primera = true; }
  if (t < barco) { // El Sexy Foxy, desde el mar hasta el ring
    const e = suave(t / barco); usopp.anima("cheer"); toma("barco", { at: [0, mix(3.6, 2.2, e), mix(-5, -1, e)], yaw: mix(0.62, 0.02, e), tilt: mix(0.24, 0.08, e), dist: mix(42, 19, e), w: mix(mix(17, 6.6, e), mix(34, 13, e), k), h: mix(17, 7.6, e) }, 30); letrero(t > 420 && t < barco - 220 ? "titulo" : null, () => el("div", { id: "titulo" }, el("span", { textContent: T("Davy Back: asalto final", "Davy Back: final bout") }), el("b", { textContent: T("Boxeo pirata", "Pirate Boxing") }))); if (pasa("titulo", t, 420)) audio.efecto("titulo"); if (pasa("gr", t, 300)) mundo.grita(1); return;
  }
  h -= barco; if (h < us) { // Usopp, en la esquina de Luffy
    const z = suave(h / us); letrero(h > 200 && h < us - 160 ? "usopp" : null, () => { const f = el("div", { className: "ficha" }, el("div", {}, el("small", { textContent: T("Presenta la pelea", "Ring announcer") }), nombre("Usopp"))); f.style.setProperty("--c", "#8f7a2e"); audio.efecto("ficha"); return f; }); usopp.anima("cheer"); usopp.cara("happy", 0.3); toma("usopp", { at: [0, 1.4, 0.3], yaw: mix(-0.34, 0.06, z), tilt: mix(-0.06, 0.02, z), dist: 8, w: mix(3.2, 6.4, k), h: mix(3.7, 3.4, k), baja: 0.13 }, 30); if (pasa("us", h, 60)) { audio.efecto("hola"); usopp.salto(); } if (pasa("us2", h, 1250)) { usopp.salto(); big(T("¡Con afro pega el triple!", "The afro triples his punch!"), 1.9, "arriba largo"); audio.efecto("puf"); } return;
  }
  h -= us; if (h < entra * 2) { // Cada quien cae al ring
    const i = h < entra ? 0 : 1, e = h - i * entra, d = duelo[i], id = `e${i}`, cae = clamp(e / 520), z = tramo(e, 520, entra), [w, a] = mejor([3.5, 6.4], [4.4, 3.9]); usopp.anima("idle"); for (const q of duelo) q.visible = q.i <= i; d.gx = Y0 - d.lado * 0.25; d.y = (1 - cae ** 2) * 6; d.rx = cae < 1 ? (1 - cae) * PI * 2 : 0;
    if (cae < 1) { d.anim = "panic"; pegado(d); } else if (e < 1000) { d.sq = 0.55 * Math.exp(-(e - 520) / 90); pegado(d, 0.8, 0.8, 0.4); } else { const g = Math.sin((e - 1000) / 190), l = clamp((e - 1000) / 1100); d.g.cara(i ? "cat" : "happy", 0.3); if (l < 0.5) { d.gl.forEach((q, j) => { const s = (j === 0) === (d.i === 1) ? 1 : -1, pu = Math.max(0, s * g); q.q.pega = V(s * mix(0.62, 0.3, pu), mix(0.95, 1.25, pu), mix(0.55, 1.5, pu)); q.q.sig = 34; }); d.q.twist = g * 0.4; } else { d.gl.forEach((q, j) => { const s = (j === 0) === (d.i === 1) ? 1 : -1; q.q.pega = V(s * 0.34, 0.98, 0.95); q.q.sig = 30; }); d.q.lean = 0.1; } if (pasa(`${id}j`, e, 1040) || pasa(`${id}k`, e, 1360)) audio.efecto("sale"); if (pasa(`${id}ch`, e, 1590)) { audio.efecto("choque"); mundo.dibujo("choque", V(d.x + Math.sin(d.gx) * 1.1, 1.05, 1.2), { de: 0.5, a: 1.7, vida: 0.22, detras: false }); shake = 0.6; } }
    if (e < 900) toma(`${id}a`, { at: [d.x, mix(3.1, 1.65, cae), 0], yaw: -d.lado * 0.32, tilt: mix(0.02, 0.09, cae), dist: 12, w: w * 1.5, h: a * 1.32 }, 30); else toma(`${id}b`, { at: [d.x, 1.45, 0], yaw: -d.lado * mix(0.5, 0.18, z), tilt: mix(-0.03, 0.02, z), dist: 9, w: w * mix(1.05, 0.95, z), h: a * mix(0.98, 0.9, z), baja: 0.13 }, 30);
    if (pasa(`${id}c`, e, 520)) { audio.efecto("cae"); shake = 0.9; mundo.grita(0.9); mundo.cuerda(0, 0.7); d.afro.vy += 14; mundo.humo(V(d.x, 0.1, 0.5), 11, { size: 0.9, up: 0.5, spread: 3, vida: 0.7, cerca: 0.5 }); } if (pasa(`${id}p`, e, 960)) mundo.papeles(V(d.x, 3.2, -0.8), 14, { fuerza: 1.6 });
    letrero(e > 900 && e < entra - 160 ? id : null, () => { const f = el("div", { className: `ficha${i ? " d" : ""}` }, el("div", { className: "foto" }, ...foto(room.seats[i])), el("div", {}, el("small", { textContent: `${QUIEN[i][1]} · ${T(...LEMA[i])}` }), nombre(room.seats[i].name))); f.style.setProperty("--c", d.color); audio.efecto("ficha"); return f; }); return;
  }
  h -= entra * 2; for (const d of duelo) d.visible = true;
  if (h < cara) { // Frente a frente
    const z = suave(h / cara); toma("cara", { at: [0, 1.5, 0], yaw: mix(-0.18, 0, z), tilt: 0.05, dist: 12, w: mix(4.9, 7.4, k) * mix(1.06, 0.94, z), h: mix(3.7, 3.4, k) }, 30); for (const d of duelo) { d.x = d.lado * mix(1.16, 1.02, z); d.gx = -d.lado * (PI / 2 - 0.42); d.g.cara("cat", 0.3); guante(d, 0, 0.2, 0.62, 0.85, 1, [0.6, -0.2, 0.3]); guante(d, 1, 0.2, 0.62, -0.7, 1, [0.6, -0.2, -0.3]); d.q.lean = 0.3; }
    letrero(h > 350 && h < cara - 200 ? "vs" : null, () => { const f = el("div", { id: "vs" }, ...[0, 1].map((i) => { const q = el("div", { className: "n" }, nombre(room.seats[i].name)); q.style.setProperty("--c", duelo[i].color); return q; })); f.insertBefore(el("div", { className: "v", textContent: "VS" }), f.lastChild); return f; }); if (pasa("vs", h, 350)) { audio.efecto("vs"); destello(0.6, 260); shake = 0.8; mundo.grita(1); } if (h > 300 && ms > (intro.r ?? 0)) { intro.r = ms + 110; mundo.dibujo("brillo", V((Math.random() - 0.5) * 0.4, 1.7 + (Math.random() - 0.5) * 0.5, 0.4), { de: 0.2, a: 1 + Math.random(), vida: 0.16, color: Math.random() < 0.5 ? "#ffd23a" : "#ffffff", detras: false }); } return;
  }
  h -= cara; letrero(null); // Una jugada de muestra, hecha con las reglas de verdad: esquiva, contragolpe, y lo que pasa si tocas a lo loco
  if (!saca) { saca = [0, LOCO].map((t0) => R.empieza(t0, 1, 0)); for (const b of saca) for (const p of b.p) p.ult = 1e6; saca[1].p[1].a = 2; } const loco = h >= LOCO, b = R.cuenta(saca[loco ? 1 : 0], loco ? MQ2 : MQ, h); if (h < 60 && !intro.m) { intro.m = 1; vistos.clear(); } dibuja(b, h, dt, R.NIVEL[1], { clave: loco ? "loco" : "muestra", muda: true }); pelea(h < 60 ? 40 : 5); if (pasa("m1", h, 60)) big(T("Cuando venga el golpe… ¡ESQUIVA!", "When the punch comes… DODGE!"), 1.5, "abajo largo"); if (pasa("m2", h, 1650)) big(T("¡y pégale! Ese golpe es más fuerte", "then hit back! That punch is stronger"), 2.1, "abajo largo"); if (pasa("m3", h, 3950)) big(T("Si tocas a lo loco, te cansas", "If you just mash, you get tired"), 3.2, "abajo largo");
}
let saca = null; const LOCO = 3900, MQ = [{ t: 520, i: 1, a: "g" }, { t: 900, i: 0, a: "e" }, { t: 1330, i: 0, a: "g" }], MQ2 = [{ t: 3950, i: 1, a: "e" }, { t: 4545, i: 1, a: "e" }, { t: 5140, i: 1, a: "e" }, { t: 5560, i: 0, a: "g" }, { t: 6200, i: 0, a: "g" }]; // en la segunda parte Foxy ya viene con poco aire

function ronda(v, t, ms, dt) {
  $("cine").classList.remove("on"); say(""); pelea(t < 60 ? 40 : 5); if (pasa("limpia", t, 0)) { destello(1, 380, "#3a1c10"); mundo.limpia(); for (const d of duelo) { d.g.cara("open"); d.primera = true; } } cielo(v.sigue?.sub ? 1 : 0, dt); usopp.anima("idle"); for (const d of duelo) { base(d); guardia(d, ms); }
  const punto = v.players.some((p) => p.w === v.gana - 1), todos = v.gana > 1 && v.players.every((p) => p.w === v.gana - 1); $("mandos").classList.add("va");
  if (v.sigue) { const n = Math.ceil((R.RONDA - t) / (R.RONDA / 3)); if (pasa(`n${n}`, t, 0) && n > 0) { audio.efecto("tic", 0); big(String(n), 0.8, "arriba"); } return; } // después de una pausa
  if (pasa("r", t, 180)) { audio.efecto("ronda"); mundo.grita(0.8); big(todos ? T("¡Asalto final!", "Final round!") : T(`Ronda ${v.round}`, `Round ${v.round}`), 1.8, "arriba", punto && v.gana > 1 && !todos ? T("Quien va ganando puede acabarlo", "Match point") : v.round === 1 ? (v.gana > 1 ? T(`Gana quien se lleve ${v.gana} rondas`, `First to ${v.gana} rounds wins`) : T("Una sola ronda", "A single round")) : ""); }
}
function partida(v, t, ms, dt) {
  $("cine").classList.remove("on"); $("mandos").classList.add("va"); const h = now(), N = R.NIVEL[v.level], b = est(h), f = b.fin; if (pasa("ya", t, 0)) { audio.efecto("campana"); big(T("¡A pelear!", "Fight!"), 0.8, "arriba"); }
  vidas(vivas(b, h)); aires(b, h); const quedan = Math.max(0, Math.ceil((b.lim - h) / 1000)), peor = Math.min(...b.p.map((p) => p.v)) / R.VIDA; reloj(b.sub ? T("¡YA!", "NOW!") : String(quedan), b.sub ? T("el siguiente decide", "next punch wins") : "", b.sub ? "sub" : quedan <= 10 ? "prisa" : ""); if (!b.sub && quedan <= 10 && quedan > 0 && !f && pasa(`tic${quedan}`, t, 0)) audio.efecto("tic", quedan <= 3 ? 1 : 0);
  if (b.sub && pasa(`${v.round}·sub`, t, 0, vistos)) { audio.efecto("subita"); destello(0.7, 300, "#ff8a2a"); big(T("¡El siguiente golpe decide!", "Next punch decides it!"), 1.8, "arriba"); } cielo(b.sub ? 1 : peor < 0.27 ? 0.3 : 0, dt); audio.apura(b.sub ? 1 : clamp((1 - peor) * 0.9 + (quedan < 12 ? 0.4 : 0))); usopp.anima(b.ev.some((x) => h - x.t < 900 && x.i === 1) ? "cheer" : "idle");
  if (juego()) boton(f ? null : b.p[me()], h);
  if (f && f.como !== "tiempo" && h > f.t + tarda(f.pierde)) return remate(b, h - f.t - tarda(f.pierde), ms, dt, N, f.pierde, h); dibuja(b, h, dt, N); pelea(6);
}
/** El golpe que acaba la ronda: todo se detiene un momento con el guante en la cara. */
const PUM = 520;
function remate(b, u, ms, dt, N, pierde, h) {
  const L = duelo[pierde], W = duelo[1 - pierde]; dibuja(b, Math.min(b.fin.t + tarda(pierde) + Math.min(u, 20), h ?? Infinity), dt, N, {}); if (pasa(`${room.view.round}·fin`, u, 0, vistos)) { negativo(70); audio.efecto("nocaut"); destello(0.7, 200); shake = 1.4; rayas(0.8, 420); mundo.grita(1); fuera(); } const e = u / PUM; L.g.cara("ouch", 0.3); L.sq = 0.34 + Math.sin(ms / 13) * 0.05; L.x += Math.sin(ms / 8) * 0.035; W.g.cara("cat", 0.3); if (ms > (remate.r ?? 0)) { remate.r = ms + 70; mundo.dibujo("fuerte", CARA(L), { de: 1.5 + Math.random() * 0.5, a: 2.3, vida: 0.12, detras: false }); } pelea(12, 0.42 + 0.12 * clamp(e), L.lado * 1.4);
}
const lema = ({ vs: { como, q, won } }) => (como === "tiempo" ? T("Se acabó el tiempo: quedó con más vida", "Time's up: more health left") : como === "tomate" ? T("¡Se lo ganó el tomate!", "The tomato won it!") : como === "subita" ? T("¡Por un solo golpe!", "By a single punch!") : q === 4 ? T("¡Nocaut de contragolpe!", "Counterpunch knockout!") : q === 3 ? T("¡Nocaut de gancho!", "Uppercut knockout!") : room.view.vs.v[won] === R.VIDA ? T("¡Nocaut sin que lo tocaran!", "Flawless knockout!") : T("¡Nocaut!", "Knockout!"));
/** Acostado en la lona: `k1` 0 = parado · 1 = tirado. */
function tirado(d, k1, y = 0) { d.anim = "idle"; d.gx = -d.lado * (PI / 2 - 0.35) + Y0 * 0.5; d.rx = -k1 * PI * 0.47; d.lona = true; d.y = y + 0.5 * k1; Object.assign(d.q, { lean: 0, twist: 0, legs: 0.5, roll: 0, cab: 0 }); pegado(d, 1.0, 0.72, 0.1); }
function punto(v, t, ms, dt) {
  const { won, como, fin } = v.vs, W = duelo[won], L = duelo[1 - won], l = L.lado, b = v.base, N = R.NIVEL[v.level], tiempo = como === "tiempo", P = tiempo ? 1650 : PUM, u = t - P; $("cine").classList.remove("on"); $("mandos").classList.remove("va"); usopp.anima(won === 0 ? "cheer" : "panic"); cielo(0, dt); for (const m of [0, 1]) mundo.tomate(m, -1);
  for (const d of duelo) { base(d); guardia(d, ms); } reloj(tiempo ? "0" : $("rally").children[0].textContent, ""); boton(null);
  if (t < P) {
    if (!tiempo) return remate(b, t, ms, dt, N, L.i); // se acabó el tiempo: quien quedó con más vida da el último
    if (pasa("ti", t, 0)) { fuera(); audio.efecto("campana3"); vidas(v.vs.v); big(T("¡Tiempo!", "Time!"), 1.3, "arriba", yo(won) ? T("Quedaste con más vida", "You have more health left") : T(`${soloNombre(won)} quedó con más vida`, `${soloNombre(won)} has more health left`)); } L.g.cara("ouch", 0.3); L.sq = 0.1; pelea(6, 0.2 * tramo(t, 700, 1600), l); if (t > 1000) { golpea(W, 3, clamp((t - 1000) / 650), 650); if (pasa("cg", t, 1000)) audio.efecto("cargote"); } return;
  }
  if (pasa("pum", u, 0)) { fuera(); pum(L, 3, { ko: true }); negativo(60); destello(0.8, 220); rayas(0.9, 420); shake = 1.9; audio.efecto("vuela"); marcador(v); vidas(v.vs.v.map((x, i) => (i === L.i && como !== "tiempo" ? 0 : x))); gana(won); if (yo(L.i)) navigator.vibrate?.([80, 30, 160]); } mundo.grita(u < 2400 ? 1 : 0.4);
  if (u < 420) { golpea(W, 3, 1, 200); W.g.cara("happy", 0.4); guante(W, 0, 1.2, 2.3, 0.16, 1.4, [0.2, 1, 0], 40); W.y = Math.sin(clamp(u / 420) * PI) * 0.4; } else festeja(W, ms); L.g.cara("ouch", 0.4);
  if (!fin) { // rebota en las cuerdas, cae de espaldas, le cuentan y se para
    const a = clamp(u / 380), c = clamp((u - 380) / 560), lev = tramo(u, 4300, 4900); if (u < 380) { L.x = mix(l * (LADO + 0.2), l * (RING.x - 0.55), sale(a)); L.y = Math.sin(a * PI) * 0.7; L.q.lean = -0.9; pegado(L, 1.05, 1, 0.2); } else { L.x = mix(l * (RING.x - 0.55), l * 1.2, sale(c)); if (lev < 1) { tirado(L, u < 940 ? sale(c * 1.5) : 1 - lev, u < 940 ? Math.sin(c * PI) * 0.9 : Math.sin(lev * PI) * 0.6); if (u > 940 && u < 4300) L.g.cara("stars", 0.3); } else { L.x = mix(l * 1.2, l * LADO, tramo(u, 4900, 5400)); L.g.cara("open", 0.3); } }
    if (pasa("cu", u, 380)) { mundo.cuerda(l, 1.6); audio.efecto("g2"); shake = Math.max(shake, 0.6); } if (pasa("cae", u, 940)) { audio.efecto("cae"); shake = Math.max(shake, 1); L.afro.vy += 12; mundo.humo(V(L.x + l, 0.1, 0.4), 12, { size: 1, spread: 3.4, vida: 0.7, cerca: 0.6 }); } if (u > 1100 && u < 4200 && ms > (punto.r ?? 0)) { punto.r = ms + 190; const g = ms / 300; mundo.dibujo("estrellita", V(L.x + l * 1.75 + Math.cos(g) * 0.7, 1.35 + Math.sin(g) * 0.12, Math.sin(g) * 0.45), { de: 0.3, a: 0.34, vida: 0.36, gira: 3, detras: false }); }
    for (const n of [1, 2, 3]) if (pasa(`c${n}`, u, 700 + n * 520)) { audio.efecto("cuenta"); pop(() => a1.set(L.x + l * 1.2, 2.1, 0), "sena", String(n), 380); } if (pasa("dice", u, 2800)) dice(v); if (u < 4100) pelea(5, 0.3, l * 4); else pelea(3); return;
  }
  // Nocaut final: vuela hasta la narizota del mascarón, rebota y se pierde en el cielo como una estrellita
  const n = mundo.nariz(), de = a2.set(l * (LADO + 0.2), 0.7, 0).clone(), H = 950, B = 1330, F = 2650, lejos = mundo.enBarco(l * 9, 22, -62); L.anim = "panic"; pegado(L, 1.1, 0.9, 0.1); L.q.legs = 0;
  if (u < H) { const q = u / H; L.x = mix(de.x, n.x, q); L.z = mix(0, n.z + 1.0, q); L.y = mix(de.y, n.y - 1.3, q) + Math.sin(q * PI) * 1.8; L.rx = -q * PI * 5; if (ms > (punto.h ?? 0)) { punto.h = ms + 45; mundo.dibujo("humo", V(L.x, L.y + 1, L.z), { de: 0.6, a: 1.7, vida: 0.7 }); } }
  else if (u < B) { const e = (u - H) / (B - H); L.x = n.x; L.z = n.z + 0.85; L.y = n.y - 1.35; L.gx = Y0 + PI; L.rx = 0; L.sq = 0.8 * (1 - e * 0.4); L.x += Math.sin(ms / 12) * 0.05; } else if (u < F) { const q = (u - B) / (F - B); L.x = mix(n.x, lejos.x, q); L.z = mix(n.z + 1, lejos.z, q); L.y = mix(n.y - 1.3, lejos.y, 1 - (1 - q) ** 1.6); L.rx = q * PI * 7; if (ms > (punto.h ?? 0)) { punto.h = ms + 50; mundo.dibujo("humo", V(L.x, L.y + 1, L.z), { de: 0.8 + q * 1.2, a: 1.8 + q * 2, vida: 0.7 }); } } else L.visible = false;
  if (pasa("honk", u, H)) { mundo.honk(); audio.efecto("honk"); shake = 1.5; const at = n.clone().add(mundo.enBarco(0, 0.2, 1.6)); mundo.dibujo("fuerte", at, { de: 1.6, a: 5, vida: 0.34, detras: false }); mundo.estrellas(at, 9, { fuerza: 7, size: 0.8 }); pop(() => a1.copy(n).setY(n.y + 2.2), "sena gancho", T("¡HONK!", "HONK!"), 760); mundo.grita(1); } if (pasa("lejos", u, F)) { audio.efecto("estrella"); mundo.dibujo("brillo", lejos, { de: 1, a: 15, vida: 0.75, giro: 0, gira: 1.6, detras: false }); mundo.dibujo("aro", lejos, { de: 1, a: 9, vida: 0.4, detras: false }); }
  if (u < 3500) { const z = tramo(u, 60, H - 150), y = tramo(u, B, F); toma("vuela", { at: [mix(l * LADO * 0.5, n.x + l * 0.8 * y, z), mix(1.6, mix(4.9, 7.6, y), z), mix(0, n.z * 0.7, z)], tilt: mix(0.12, mix(0.02, -0.04, y), z), dist: mix(14, 24, z), w: mix(mix(5, 7.4, k), mix(8.4, 17, k), z) * mix(1, 1.12, y), h: mix(3.8, 9, z) * mix(1, 1.15, y) }, u < 40 ? 40 : 7); }
  else { const z = tramo(u, 3500, 6600), [w, a] = mejor([3.6, 6.8], [4.7, 4]); if (W.cinto) W.cinto.visible = true; festeja(W, ms, u > 4700 ? "dance" : "cheer"); toma("gana", { at: [W.x, 1.62, 0], yaw: -W.lado * mix(0.34, -0.12, z), tilt: mix(-0.04, 0.04, z), dist: 10, w, h: a, baja: 0.12 }, 30); }
  if (pasa("fin", u, 3560)) { destello(0.7, 260); audio.efecto("puf"); mundo.humo(V(W.x, 0.7, 0.6), 7, { size: 0.9, spread: 2, vida: 0.5 }); big(yo(won) ? T("¡Ganaste!", "You win!") : T(`¡Gana ${soloNombre(won)}!`, `${soloNombre(won)} wins!`), 5.4, "abajo fin", lema(v)); audio.efecto("punto"); audio.musica("feria"); mundo.papeles(V(W.x, 3.6, 0), 34, { fuerza: 2 }); } for (let i = 0; i < 9; i++) if (pasa(`q${i}`, u, 3650 + i * 560)) { cuete(); mundo.papeles(V(W.x, 3.8, 0.2), 8, { fuerza: 1.4 }); }
}
const gana = (won) => cartas().forEach((c, i) => { c.classList.remove("gana"); void c.offsetWidth; c.classList.toggle("gana", i === won); });
function dice(v) { const { won } = v.vs, mal = juego() && me() !== won; big(yo(won) ? T("¡Ronda tuya!", "Your round!") : T(`¡Ronda de ${soloNombre(won)}!`, `${soloNombre(won)} takes it!`), 2.6, mal ? "abajo mal" : "abajo", lema(v)); audio.efecto(mal ? "pierde" : "punto"); }
function espera(ms, dt) { enRing = false; // Antes de empezar: el ring; quien ya llegó practica contra el otro
  $("cine").classList.remove("on"); cielo(0, dt); usopp.anima(ms % 7000 < 1800 ? "cheer" : "idle"); pelea(5); if (juego() && !room.error) return practica(now(), dt); for (const d of duelo) { base(d); guardia(d, ms); d.visible = Boolean(room.seats[d.i]?.here); if (!d.visible) d.primera = true; }
}

// ---------- Cada cuadro ----------
let view = null, last = performance.now(), idToma = "";
function camara(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), top = shown($("top")), mandos = shown($("mandos")), cine = $("cine").classList.contains("on"), c = corte; if (!c) return;
  const free = { top: ended ? 16 : cine ? H * 0.05 : top ? (wide ? H * 0.12 : top.bottom + 8) : wide ? 20 : 150, bottom: pnl && !wide ? H - pnl.top + 6 : cine ? H * 0.06 + (c.baja ?? 0) * H : mandos && !wide ? mandos.height + 40 : (wide ? (mandos ? 84 : 40) : 46) + (c.baja ?? 0) * H, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  if (ended) { const w = duelo[(room.places ?? R.places(room.view))[0].seat]; Object.assign(c, { id: "podio", at: [w.x, 1.55, 0], yaw: Y0 + w.lado * 0.1, tilt: 0.05, dist: 10, w: 3.7, h: 4.2, sig: 4 }); }
  const [x, y, z] = c.at, goal = { x, y, z, w: c.w, h: c.h, yaw: c.yaw, tilt: c.tilt, dist: c.dist, ...free }, nueva = idToma !== c.id, cut = !view || (nueva && (c.sig > 20 || idToma !== "podio")); idToma = c.id;
  if (cut) view = goal; else { const e = 1 - Math.exp(-(calm ? 40 : c.sig > 20 ? 60 : c.sig) * dt); for (const key in goal) view[key] += (goal[key] - view[key]) * e; }
  shake = Math.max(0, shake - dt * 2.8); empuja = Math.max(0, empuja - dt * 0.35); const q = calm ? 0 : Math.min(1.7, shake) ** 2 * 0.07, z1 = calm ? 1 : 1 - empuja, ms = performance.now(), at = V(view.x, view.y, view.z), D = view.dist; stage.encuadre({ at, width: view.w * z1, height: view.h * z1, dist: D }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * D, Math.max(0.4, at.y + Math.sin(view.tilt) * D + Math.sin(ms / 17) * q), at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * D); at.x += Math.sin(ms / 13) * q; camera.lookAt(at); camera.updateMatrixWorld(); mundo.despeja(view.yaw);
}
function letras() {
  const cine = $("cine").classList.contains("on"), son = $("mute").getBoundingClientRect(), abajo = $("mandos").hidden || getComputedStyle($("mandos")).visibility === "hidden" ? innerHeight : (innerWidth >= innerHeight ? $("mio") : $("mandos")).getBoundingClientRect().top - 2, arriba = $("top").hidden ? 0 : $("top").getBoundingClientRect().bottom + 4;
  tags.forEach((g, i) => { const d = duelo[i]; g.hidden = !d.visible || (cine && Boolean(puesto)) || /^(us|e\d|vuela|barco|gana)/.test(idToma) || (ended && !d.visible); if (g.hidden) return; const [x, y] = project(a1.set((ended ? d.x : d.lado * LADO) + Math.sin(view.yaw) * 0.6, 0, Math.cos(view.yaw) * 0.6)); if (ended) { const p = enPodio(g, x, y + 2); if (p) g.style.setProperty("--at", `translate(${p[0]}px,${p[1]}px) translateX(-50%)`); return; } if (x < -30 || x > innerWidth + 30) { g.hidden = true; return; } const w = g.offsetWidth / 2 + 5, yy = Math.min(y + 4, abajo - g.offsetHeight - 6), min = son.left < innerWidth / 2 && yy + g.offsetHeight > son.top && yy < son.bottom ? son.right + 1 + w : w; g.style.setProperty("--at", `translate(${clamp(x, min, innerWidth - w)}px,${yy}px) translateX(-50%)`); });
  for (const e of $("pops").children) { const [x, y] = project(e.at()), w = e.offsetWidth / 2 + 6; e.style.setProperty("--x", `${clamp(x, w, innerWidth - w)}px`); e.style.setProperty("--y", `${Math.max(arriba, y - e.offsetHeight)}px`); }
}
/** Pone a una persona y sus dos guantes donde dijo el director. */
function muevePersona(d, dt, ms) {
  const { g, p, q } = d, snap = d.primera, e = snap ? 1 : 1 - Math.exp(-dt * d.sig); g.root.visible = d.visible; for (const x of d.gl) x.o.g.visible = x.brazo.root.visible = d.visible; if (!d.visible) { d.primera = true; return; }
  d.giro += (d.gx - d.giro) * (snap ? 1 : 1 - Math.exp(-dt * 14)); for (const n of VUELTA) p[n] += (q[n] - p[n]) * e; d.squash += (d.sq - d.squash) * (snap ? 1 : 1 - Math.exp(-dt * 34)); d.or += (d.oro - d.or) * (snap ? 1 : 1 - Math.exp(-dt * 22)); d.gr += (d.gris - d.gr) * (snap ? 1 : 1 - Math.exp(-dt * 10));
  const s = d.squash, idle = d.anim === "idle", legs = idle ? p.legs : 0, baja = idle ? (1 - Math.cos(legs / 2)) * 0.42 : 0, lean = idle ? p.lean : 0; g.anima(d.anim); g.root.scale.set(1 + s * 0.2, 1 - s * 0.36, 1 + s * 0.2); g.root.position.set(d.x, d.y - baja * (1 - s * 0.36), d.z); g.root.rotation.set(d.rx + lean * 0.4, d.giro + d.vuelta, idle ? p.roll * 0.5 : 0); if (d.rx && !d.lona) { g.root.position.y += (1 - Math.cos(d.rx)) * 0.9; const f = -Math.sin(d.rx) * 0.9; g.root.position.x += f * Math.sin(d.giro); g.root.position.z += f * Math.cos(d.giro); }
  for (const n of SOLOS) g.bones[n].quaternion.copy(d.rest[n]); g.update(dt); for (const n of SOLOS) d.rest[n].copy(g.bones[n].quaternion);
  if (idle) { const l = d.lado; turn(g, "thighL", X, l * legs / 2); turn(g, "thighR", X, -l * legs / 2); turn(g, "footL", X, -l * legs / 2); turn(g, "footR", X, l * legs / 2); turn(g, "spine", X, lean * 0.6); turn(g, "chest", X, lean * 0.35); turn(g, "chest", Y, p.twist * l); turn(g, "head", Y, -p.twist * l * 0.75); turn(g, "head", X, -lean * 0.8 + p.cab); turn(g, "head", Z, p.roll * 0.6); } g.root.updateMatrixWorld(true);
  // El afro rebota
  if (d.pelo?.userData.p0) { const a = d.afro, h = Math.min(dt, 0.03), { p0, r0, s0 } = d.pelo.userData; a.v += (-a.x * 210 - a.v * 9) * h; a.x += a.v * h; a.vy += (-a.y * 260 - a.vy * 9) * h; a.y += a.vy * h; const kx = clamp(a.x, -0.5, 0.5), ky = clamp(a.y * 0.6, -0.3, 0.34); d.pelo.quaternion.copy(r0).multiply(q1.setFromAxisAngle(X, -Math.abs(kx) * 0.3)).multiply(q0.setFromAxisAngle(Z, kx * 0.55)); d.pelo.scale.set(s0.x * (1 - ky * 0.5), s0.y * (1 + ky), s0.z * (1 - ky * 0.5)); a0.set(0, 1.3, -0.1).multiply(s0).applyQuaternion(r0); a1.set(0, 1.3, -0.1).multiply(d.pelo.scale).applyQuaternion(d.pelo.quaternion); d.pelo.position.copy(p0).add(a0).sub(a1); }
  for (const x of d.gl) {
    const o = x.q, r = snap ? 1 : 1 - Math.exp(-dt * o.sig), eg = x.o.g; if (o.pega) { g.root.localToWorld(o.at.copy(o.pega)); g.root.localToWorld(a1.set(0, 0.75, 0)); o.dir.copy(o.at).sub(a1).normalize(); o.s = 1; } x.at.lerp(o.at, r); x.dir.lerp(o.dir, r); if (x.dir.lengthSq() < 0.01) x.dir.copy(o.dir); x.dir.normalize(); x.s += (o.s - x.s) * r;
    eY.set(0, 1, 0); if (Math.abs(x.dir.y) > 0.75) eY.set(Math.sign(d.lado) * Math.sign(x.dir.y), 0.2, 0); eX.crossVectors(eY, x.dir).normalize(); eY.crossVectors(x.dir, eX); eg.position.copy(x.at); eg.quaternion.setFromRotationMatrix(m4.makeBasis(eX, eY, x.dir)); eg.scale.setScalar(x.s); eg.updateMatrixWorld(true); x.o.pinta(d.or, d.gr);
    const m = V(0, 0, -0.4).applyMatrix4(eg.matrixWorld), c = x.hueso; apunta(g, `upper${c}`, `fore${c}`, m); apunta(g, `fore${c}`, `hand${c}`, m); g.bones[`hand${c}`].updateWorldMatrix(true, false); a3.setFromMatrixPosition(g.bones[`hand${c}`].matrixWorld); const lejos = a3.distanceTo(m); x.brazo.mueve(a3, m, x.dir, { r0: 0.095, r1: 0.12 + 0.05 * x.s, cae: 0.1, onda: !d.i && lejos > 0.9 ? 0.022 : 0, t: ms / 1000 });
  }
  // «¡Ahí va!»: el guante que se echa para atrás brilla
  if (d.chispa && performance.now() - d.chispa.t < 400) { const { q } = d.chispa, x = d.gl[q === 1 || q === 3 ? 0 : 1]; if (!d.chispa.ya && performance.now() - d.chispa.t > 55) { d.chispa.ya = true; mundo.dibujo("brillo", x.at.clone().add(V(0, 0.1, 0.35)), { de: 0.3, a: q === 3 ? 2.3 : 1.5, vida: 0.26, giro: 0, gira: 3, color: q === 3 ? "#ff8a2a" : "#fff3b0", detras: false }); } } d.primera = false;
}
function mueve(dt, ms) { for (const d of duelo) muevePersona(d, dt, ms); const c = enRing ? V(0, 0, 0.3) : mundo.enBarco(-2.15, -0.97, -3.35); usopp.update(dt); usopp.root.position.copy(c); usopp.root.rotation.y = enRing ? 0 : Y0 + 0.35; }
function loop(ms) {
  const real_ = Math.max(0, ms - last) / 1000, dt = Math.min(0.05, real_) * ritmo; last = ms; requestAnimationFrame(loop); if (!room || !crew || !duelo.length) return; k = suave((innerWidth / innerHeight - 0.62) / 0.85); const v = playing() ? room.view : null; Y0 = v?.phase === "intro" && now() - v.at < MUESTRA ? 0 : esquina(); mundo.gira(Y0); const dp = paused() ? 0.0001 : dt;
  if (!v) espera(ms, dt); else if (!ended) ({ intro, ronda, juego: partida, punto })[v.phase]?.(v, now() - v.at, ms, dp); else { const w = duelo[(room.places ?? R.places(room.view))[0].seat]; for (const d of duelo) { base(d); d.visible = d === w; } festeja(w, ms, "dance"); if (w.cinto) w.cinto.visible = true; usopp.anima(w.i ? "idle" : "cheer"); cielo(0, dt); }
  mueve(dp, ms); camara(Math.min(0.25, real_) * ritmo); letras(); mundo.mueve(dp, ms); stage.pintar(dp);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que truena se dibuja una vez mientras carga: así el primer golpe no se traba. */
async function calienta() {
  await Promise.all(duelo.map((d) => d.g.lista)); for (const d of duelo) { base(d); d.anim = "stand"; muevePersona(d, 0.3, 0); d.g.root.scale.setScalar(1); d.g.root.updateMatrixWorld(true); curar(d); d.primera = true; }
  pelea(40); camara(0.1); for (const u of [0.2, 1]) { for (const d of duelo) { base(d); guardia(d, 0); golpea(d, 4, u, 300); for (const m of d.curas) m.visible = true; } mundo.tomate(0, 0.5, V(0, 1, 0)); mundo.tomate(1, 0.5, V(0, 1, 0)); mundo.estrellas(V(0, 1, 0), 3); mueve(0.016, 0); mundo.mueve(0.016, 0); stage.pintar(0.016); }
  await stage.calienta(crew, [usopp, ...duelo.map((d) => d.g)], mundo.dibujos); mundo.limpia(); for (const d of duelo) { for (const m of d.curas) m.visible = false; if (d.cinto) d.cinto.visible = false; d.primera = true; } view = null;
}

/** El reloj de la prueba: `__boxeo.ritmo = 0.2` la pone en cámara lenta (0 = quieta) para revisar cada momento. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
/** En este aparato, sin internet: las mismas reglas y otra que juega sola. `lag` = como con internet. */
function demo() {
  real = hora; const own = HASH.has("ver") || HASH.has("bucle") ? -1 : HASH.get("yo") === "2" ? 1 : 0, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [50, 25], prizes: [] }, seats: [HASH.get("a") ?? "@tu", HASH.get("b") ?? "@roy"].map((name, i) => ({ name, avatar: null, color: i, here: !HASH.has("espera") || i === own })), view: null };
  const s = R.create(2, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, hora() + 200, { level, gana: Number(HASH.get("g")) || 2 }), tarde = (f) => (lag ? setTimeout(f, lag) : f()), send = () => { const q = { ...m, status: s.over ? "done" : "playing", view: JSON.parse(JSON.stringify(R.view(s))), places: R.places(s) }; tarde(() => estado(q)); };
  if (HASH.has("ya")) R.advance(s, hora()); sala = { jugada: (d) => tarde(() => { if (R.move(s, own, d, hora())) send(); }), ahora: hora, salir() {} }; estado(m); if (HASH.has("espera")) return;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || HASH.has("solo")));
  setInterval(() => {
    const t = hora(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (!demo.quietos) solos(s, t, (i, d) => { const va = R.move(s, i, d, t); any ||= va; return va; }); if (any) send();
  }, 12);
  demo.s = s; demo.send = send; demo.fase = (f) => { const t = hora(); while (s.phase !== f) R.advance(s, t); send(); };
  /** Mete un toque a mano: demo.toca(lugar, "g" | "e"). */ demo.toca = (i, a) => { const t = hora(); R.move(s, i, { r: s.round, n: s.players[i].n + 1, a, t: Math.round(t) }, t); send(); }; send();
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); mundo = crearMundo(stage); await document.fonts?.load?.('400 80px "Lilita One"').catch(() => {});
    usopp = c.crear({ color: "#8f7a2e", ropa: TRAJES.usopp.ropa }); scene.add(usopp.root); await usopp.lista; progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await calienta(); last = performance.now(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__boxeo = { get room() { return room; }, get duelo() { return duelo; }, stage, toco, get mundo() { return mundo; }, get toma() { return corte; }, get view() { return view; }, get usopp() { return usopp; }, set ritmo(r) { hora(); ritmo = r; }, get ritmo() { return ritmo; }, demo, get mios() { return mios; }, est, now: () => now(), t: () => room.view && now() - room.view.at };
