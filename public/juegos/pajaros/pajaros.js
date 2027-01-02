// «Los pájaros del sur»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en pajaros-reglas.js; el mapa, en pajaros-mapa.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&lag=160][&bucle=1][&ya=1][&lado=1][&sigue=2|arriba][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres)
// Quien juega ve la isla en 3D desde atrás de su personaje (la cámara se acomoda sola; con el dedo derecho se voltea). OBS y quien solo mira van atrás de quien va ganando (motor/sigue.js) o ven toda la isla desde arriba, según lo que escoja el dueño.
// Palanca (o WASD / flechas) y un solo botón (Espacio): manos vacías = Agarrar · con pájaro = Aventar.
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso lo tuyo se ve al instante.
import * as THREE from "three";
import * as REGLAS from "./pajaros-reglas.js";
import { suelo, CORRAL, CIMA, MONTE, PISOS } from "./pajaros-mapa.js";
import * as audio from "./pajaros-audio.js";
import { crearBot, crearBots } from "./pajaros-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { noCargo } from "../motor/carga.js";
import { crearDirector } from "../motor/director.js";
import { crearSigue } from "../motor/sigue.js";
import { crearMundo, ISLOTE } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
const CONFETI = ["#ffc53a", "#ffffff", "#6ad8ff", "#e23b32", "#ffe89a"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62, ALTO = 1.32, { hacia, vivo: esta } = REGLAS;
let mundo, crew, cricket, guys = [], podio = [], mio, objetivo, shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], tags2 = [], cuentas2 = [], fichas = [], cuentas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `ensayo` = la práctica mientras esperas. */
let base = null, eco = null, mios = [], qn = 0, ensayo = null; const dichos = new Set();
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
/** De quién es la cámara de atrás: la tuya o, en OBS y para quien mira, la de quien sigue (−1 = toda la isla). */
const lente = crearSigue(), dos = crearDirector(); let ojo = -1, vistas = null, hueco = null; /** El stream con dos cámaras: `vistas` = lo que ve cada mitad · `hueco` = la mitad que se está viendo (null = toda la pantalla). */ const VW = () => hueco?.w ?? innerWidth, VH = () => hueco?.h ?? innerHeight;
const quien = () => (me() >= 0 && !MIRA ? me() : ojo);
function sigue(v) {
  if (me() >= 0 && !MIRA) return; if (!v || ended || ensayo || u !== null || (v.phase !== "play" && v.phase !== "fin")) return void (ojo = -1); if (v.phase === "fin" || sacri.activo()) return;
  if (dobles(v)) return; // dos cámaras: a quién ve cada una lo escoge `doble`
  const va = lente.elige(v.players.flatMap((p, i) => (esta(p) && REGLAS.juega(v, i) ? [{ i, puntos: p.score }] : [])), room.seats, (i) => esta(v.players[i])); if (va !== ojo) { ojo = va; camara.lista = false; view = null; }
}
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
function cuenta(t) {
  if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); return eco;
}
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };
const nuestro = (v, i) => REGLAS.casa(v, i);

// ---------- La gente: cazadores de pájaros, cada quien con su gorro de nido ----------
const ROPA = TRAJES.pajarero.ropa, aroG = new THREE.RingGeometry(0.42, 0.53, 40).rotateX(-PI / 2);
function muneco(g, i) {
  const m = new THREE.Mesh(aroG, new THREE.MeshBasicMaterial({ color: color(i), transparent: true, depthWrite: false })); m.renderOrder = 2; m.visible = false; scene.add(m); g.root.scale.setScalar(SIZE); scene.add(g.root);
  return Object.assign(g, { i, aro: m, giro: 0, puff: 0, lejos: true, visto: {}, incl: 0, ladea: 0, tira: -9e9, agarro: -9e9, fuera: false });
}
const vacia = (g) => { g.aro.visible = false; }, prende = (g, on) => { for (const o of g.root.children) o.visible = on; };
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root, g.aro); for (const id of ["tags", "marca", "cuentas"]) $(id).replaceChildren(); guys = []; tags = []; tags2 = []; fichas = []; cuentas = []; cuentas2 = []; ensayo = null; $("marca").className = `m${room.seats.length}`;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: ROPA, traje: s.traje }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
    const q = el("div", { className: `corral${own ? " me" : ""}` }, el("b", { textContent: "0" }), el("small", { textContent: own ? T("Tu corral", "Your pen") : "" })); q.style.setProperty("--c", c); q.hidden = true; $("cuentas").append(q); cuentas.push(q); if (me() < 0) { const a = t.cloneNode(true), b = q.cloneNode(true); a.hidden = true; $("tags").append(a); tags2.push(a); $("cuentas").append(b); cuentas2.push(b); }
  });
}
/** La isla se arma con los corrales de esta mesa (cuántos y de quién). Si Ohara cambia los lugares mientras esperan, se vuelve a armar. */
let armada = "", base0 = null;
function arma(v, n) {
  const giro = v?.giro ?? 0, k = `${n}.${giro}.${room.seats.map((s) => s.color)}`; if (k === armada) return; if (armada) { for (const o of [...scene.children]) if (!base0.has(o) && !o.userData.fijo) scene.remove(o); seats.key = ""; ESTRELLAS.length = 0; } else base0 = new Set(scene.children); armada = k;
  const falso = { players: { length: n }, giro }; mundo = crearMundo(stage, { corrales: room.seats.map((_, i) => REGLAS.casa(falso, i)), colores: room.seats.map((_, i) => color(i)) });
  cricket = crew.crear({ color: COLORES[0], ropa: TRAJES.cricket.ropa }); cricket.root.scale.setScalar(GRANDE); cricket.root.position.copy(mundo.cricket); scene.add(cricket.root);
  const anillo = (a, b, c) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 44).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95, depthWrite: false })); m.visible = false; m.renderOrder = 3; scene.add(m); return m; }; mio = anillo(CORRAL + 0.25, CORRAL + 0.5, "#ffc93c"); objetivo = anillo(0.42, 0.58, "#ffffff");
}
const GRANDE = 0.92;

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("medio", eco?.phase === "play" && !/^\d$/.test(text)); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [(hueco?.x ?? 0) + ((box.x + 1) / 2) * VW(), (hueco?.y ?? 0) + ((1 - box.y) / 2) * VH()]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 14) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techoAlto() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techoAlto = () => (MIRA || innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine") ? 8 : $("marca").getBoundingClientRect().bottom);
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan a los pocos segundos. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["unos segundos", "for a few seconds"], regreso: () => T("Regresas en unos segundos, con tus pájaros", "You're back in a few seconds, birds and all"), suelta: (i) => vacia(guys[i]), esconde: (i) => { vacia(guys[i]); guys[i].fuera = true; if (i === me()) mio.visible = objetivo.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Agarra pájaros y llévalos a tu corral. Si brincas de lo alto con uno en la cabeza, ¡vuelas! Practica mientras empieza.", "Grab birds and bring them to your pen. Jump off a high place carrying one and you glide! Practice while you wait.") })] : []));
}
const pajs = (n) => T(`${n} ${n === 1 ? "punto" : "puntos"}`, `${n} ${n === 1 ? "point" : "points"}`);
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [pajs(p.score), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = n > 1 && rank[1].score === won.score, robos = (room.view?.players ?? []).map((p, i) => [p.robo ?? 0, i]).sort((a, c) => c[0] - a[0]), malo = robos[0]?.[0] >= 2 && robos[0][0] > (robos[1]?.[0] ?? 0) ? robos[0] : null;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: won.score ? T("Con los mismos puntos gana quien los juntó primero", "Same points: whoever got there first wins") : T("Esta vez ningún pájaro llegó a un corral", "No bird made it to a pen this time") })] : []), list, ...(malo ? [el("div", { className: "malvado" }, el("span", { textContent: T("😈 Quien más robó:", "😈 Biggest thief:") }), el("b", { textContent: T(`${arroba(malo[1])} · ${malo[0]} pájaros`, `${arroba(malo[1])} · ${malo[0]} birds`) }))] : []), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big", "flecha", "reloj", "cuentas"]) $(id).hidden = true; $("panel").hidden = false; said = ""; mio.visible = objetivo.visible = false; entra.destello("#fff3c4", 0.7); view = null; mundo.limpia(); mundo.islote.visible = true; mundo.U.hoyo.value = 0; for (const e of ESTRELLAS) e.visible = false;
  const O = ISLOTE, atras = n - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.2), largo = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.2 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.6 : 0; /* nadie queda justo detrás de quien ganó */ if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(largo, 2, 1.3).translate(centro, 1, -2.3), mundo.toon("#a8703c"), 0.035); mundo.pon(d, new THREE.BoxGeometry(largo + 0.1, 0.12, 1.4).translate(centro, 2, -2.3), mundo.toon("#ffcf3f"), 0.02); d.position.copy(O); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], c = color(p.seat), alto = k < 3 ? [1.25, 0.8, 0.5][k] : 2.06, x = k < 3 ? [0, -1.75, 1.75][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2; if (k < 3) { const d = new THREE.Group(); mundo.pon(d, new THREE.CylinderGeometry(0.66, 0.72, alto, 32).translate(0, alto / 2, 0), mundo.toon(c), 0.03); for (const y of [0.1, alto - 0.04]) mundo.pon(d, new THREE.CylinderGeometry(0.74, 0.74, 0.09, 32).translate(0, y, 0), mundo.toon("#ffcf3f"), 0.02); d.position.set(O.x + x, 0, O.z + z); scene.add(d); podio.push(d); }
    vacia(g); prende(g, true); g.podio = V(O.x + x, alto, O.z + z); g.sube = n > 6 && (k === 5 || k === 6); g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(SIZE); g.root.rotation.set(0, k < 3 ? [0, 0.25, -0.25][k] : 0, 0); tags[p.seat].classList.remove("trae", "out"); if (k > 2) tags[p.seat].classList.add("mini"); g.anima(k === 0 ? "cheer" : k < 3 ? "wave" : k === n - 1 ? "sit" : "idle"); g.cara(k === 0 ? "happy" : k === n - 1 ? "cry" : "open");
  });
  campeon = won.seat; audio.ponte("calma"); audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, 3.2, O.z + 1.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
let campeon = -1;

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const otra = armada; arma(m.view, m.seats.length); const antesK = seats.key; seats(); if (vivo && (otra !== armada || antesK !== seats.key)) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone(), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = v.phase; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; base = eco = null; dichos.clear(); suena.clear(); AV.clear(); camara.lista = false; for (const g of guys) { g.lejos = true; g.visto = {}; g.root.visible = true; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; tags.forEach((t) => t.classList.remove("out")); if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); for (const g of guys) { g.lejos = true; g.visto = {}; } }
  if (v.phase === "play") { suena.clear(); dichos.clear(); mundo.limpia(); AV.clear(); camara.lista = false; for (const g of guys) g.lejos = true; } if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Lo que acaba de pasar: se ve y se oye una vez. */
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio(), pos = (i) => guys[i].root.position;
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key)) continue; dichos.add(key); if (!vivo || t - h.t > 1100) continue; const mia = h.i === yo || h.j === yo, cerca = yo < 0 ? 0.6 : h.x === undefined ? 0.4 : clamp(1.15 - Math.hypot(h.x - pos(yo).x, h.z - pos(yo).z) / 16, 0, 0.75), k = mia ? 1 : cerca, at = h.x === undefined ? null : V(h.x, h.y + 0.5, h.z), g = guys[h.i];
    if (h.h === "nada" && h.i === yo) { g.agarro = t; audio.efecto("aire", 0.7); }
    if (h.h === "agarra") { g.agarro = t; audio.efecto(h.o ? "oro" : "agarra", k); mundo.plumas(at, h.o ? 10 : 5, h.o); if (h.o && h.i !== yo) avisa(T(`¡${arroba(h.i)} trae el dorado!`, `${arroba(h.i)} has the golden one!`), 1.2, yo >= 0); if (mia) { navigator.vibrate?.(25); if (h.o) big(T("¡El dorado! ¡Vuela!", "The golden one! Fly!"), 1.2); } }
    if (h.h === "salta") audio.efecto("salta", k * 0.7);
    if (h.h === "vuela") { audio.efecto("vuela", k); mundo.humo(at.clone().setY(h.y + 0.1), 5, { size: 0.6 }); mundo.plumas(at.clone().setY(h.y + 1.4), 4); if (mia) navigator.vibrate?.(20); }
    if (h.h === "pisa") { audio.efecto("pisa", k); mundo.onda(at, { r: 1.1, vida: 0.3 }); mundo.humo(at.clone().setY(h.y + 0.1), 5, { size: 0.6, spread: 1.3 }); if (mia) shake = Math.max(shake, 0.35); }
    if (h.h === "avienta") { g.tira = t; audio.efecto("tira", k); }
    if (h.h === "cae") { mundo.humo(at.clone().setY(h.y + 0.1), 4, { size: 0.6 }); mundo.plumas(at, 4); audio.efecto("cae", k * 0.8); }
    if (h.h === "quita") {
      g.agarro = t; mundo.dibujo("pega", at, { de: 0.6, a: 1.9, vida: 0.26 }); mundo.plumas(at.clone().setY(h.y + 1.3), 9); audio.efecto("quita", k); guys[h.j].cara("ouch", 0.9); if (mia) { shake = Math.max(shake, h.j === yo ? 0.9 : 0.4); navigator.vibrate?.(h.j === yo ? [80, 40, 120] : 40); }
      if (yo < 0) relata(T(`¡${arroba(h.i)} se lo quitó a ${arroba(h.j)}!`, `${arroba(h.i)} took it from ${arroba(h.j)}!`)); if (h.j === yo) big(T(`¡${arroba(h.i)} te lo quitó!`, `${arroba(h.i)} took it from you!`), 1.1, true); else if (h.i === yo) pop(T("¡Es mío!", "Mine!"), at.clone().setY(h.y + 2), "yo");
    }
    if (h.h === "roba") { if (yo < 0 && h.j >= 0) relata(T(`¡${arroba(h.i)} le robó a ${arroba(h.j)}!`, `${arroba(h.i)} robbed ${arroba(h.j)}!`)); g.agarro = t; mundo.plumas(at, 7); audio.efecto(h.j === yo ? "alarma" : "agarra", k); if (h.j === yo) { big(T(`¡${arroba(h.i)} te está robando!`, `${arroba(h.i)} is robbing you!`), 1.2, true); navigator.vibrate?.([60, 40, 60]); } else if (h.i === yo) pop(T("¡A correr!", "Run!"), at.clone().setY(h.y + 1.8), "yo"); }
    if (h.h === "entra") { const c = V(h.x, 0.4, h.z); audio.efecto(h.n > 1 ? "gol3" : "gol", h.i === yo ? 1 : k * 0.8); mundo.onda(c, { r: CORRAL, vida: 0.5, color: h.n > 1 ? "#ffc93c" : color(h.i) }); mundo.plumas(c, h.n > 1 ? 14 : 6, h.n > 1); brillos(c, h.n > 1 ? 26 : 12, ["#ffc53a", "#ffffff"], { up: 4.6, spread: 2.2, size: 0.36, life: 0.8 }); if (yo < 0 || mia || h.n > 1 || Math.hypot(h.x - pos(yo).x, h.z - pos(yo).z) < 13) pop(`+${h.n}`, V(h.x, 1.7, h.z), h.i === yo ? "oro" : "seg", h.i === yo ? null : "#ffffff"); if (h.i === yo) navigator.vibrate?.([20, 30, 50]); if (h.n > 1 && h.i !== yo) avisa(T(`¡${arroba(h.i)} guardó el dorado!`, `${arroba(h.i)} got the golden one!`), 1.2, yo >= 0); }
    if (h.h === "oro") { audio.efecto("llegaoro"); if (!v.duelo) big(T("¡Un dorado en la cima!", "Golden bird at the top!"), 1.5); dice(T("¡Ese vale 3!", "That one's worth 3!"), 2600); }
    if (h.h === "vuelve") { mundo.humo(at ?? pos(h.i), 6, { size: 0.9 }); audio.efecto("entra"); }
  }
}
let ultimoAviso = -9e9; const avisa = (text, secs, malo) => { const ms = performance.now(); if (ms - ultimoAviso < 1500) return; ultimoAviso = ms; big(text, secs, malo); };

// ---------- Correr y el botón ----------
let rumboD = -1, pegaYa = 0, mandado = 0;
function manda(t, g) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g: 1 } : {}) }; if (g && eco?.phase === "play" && !REGLAS.traePajaro(eco, me())) { const v = REGLAS.alcanza(eco, me(), t, -1, REGLAS.donde(eco, me(), t)); if (v >= 0) m.v = v; } mandado = performance.now(); if (ensayo) { REGLAS.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(REGLAS.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: manda lo que cambió. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || t >= v.until || !REGLAS.juega(v, me()) || ended) { pegaYa = 0; return; } const ms = performance.now(); rumbea();
  if (pegaYa) { if (REGLAS.puede(v, me(), t)) { pegaYa = 0; return manda(t, true); } if (ms - pegaYa > 420) pegaYa = 0; } if (rumboD !== p.d && ms - mandado > (rumboD < 0 || p.d < 0 ? 25 : 85)) manda(t, false);
}
const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: la isla sin reloj, contra los que ya están (juegan solos y se dejan). */
let bots = null;
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = room.seats.length; ensayo = REGLAS.create(n, (Math.random() * 2 ** 32) >>> 0, t, { level: 1 }); ensayo.giro = 0; REGLAS.advance(ensayo, t); ensayo.until = t + 3600000; bots = ensayo.players.map((_, j) => (j === me() ? null : crearBot(j, 0.2))); olvida(); deLaSala(copia(REGLAS.view(ensayo)));
}
function practican(t) { const v = eco; let hubo = false; if (!v || v.phase !== "play") return false; ensayo.toque = t; bots.forEach((b, i) => { const d = b?.(v, t); if (d) hubo = REGLAS.move(ensayo, i, { q: ensayo.players[i].q + 1, t, ...d }, t) || hubo; }); return hubo; }
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Set();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() { const va = propio() >= 0 && !ended && u === null; $("pad").hidden = !va; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr · <kbd>Espacio</kbd> agarrar y aventar · ratón para voltear", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run · <kbd>Space</kbd> grab and throw · mouse to look"); if (va && !palo.puesta) palo.reposo(); }
/** Hacia dónde apunta el dedo o las teclas, visto desde la cámara. */
function rumbea() {
  let r = 0, f = 0; if (palo.puesta) { if (Math.hypot(palo.dx, palo.dy) >= 9) { r = palo.dx; f = -palo.dy; } } else { const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0); r = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"); f = h("KeyW", "ArrowUp") - h("KeyS", "ArrowDown"); }
  if (!r && !f) return void (rumboD = -1); const c = Math.cos(camara.yaw), s = Math.sin(camara.yaw), d = REGLAS.rumbo(c * f - s * r, s * f + c * r); rumboD = d;
}
const golpea = (on) => { $("pega").classList.toggle("on", on); if (on) pegaYa = performance.now(); };
/** Ya no hay dedos en la pantalla: el botón no puede seguir apretado. */
function sinDedos() { if (deDedo.size) golpea(false); deDedo.clear(); voltea = null; }
/** El dedo derecho (fuera del botón) voltea la cámara. */
let voltea = null; const gira = (dx, dy) => { camara.yaw += dx * 0.0075; camara.sube = clamp(camara.sube + dy * 0.006, -0.35, 0.9); camara.mano = performance.now(); };
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos")) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); }
  window.focus(); if (e.isPrimary) { sinDedos(); palo.suelta(); } if (e.target.closest?.("#pega")) { if (me() < 0 || ended) return; deDedo.add(e.pointerId); return golpea(true); }
  if (me() >= 0 && !ended && (e.pointerType === "mouse" || (e.clientX > innerWidth * 0.56 && e.clientY < innerHeight - 60))) return void (voltea = { id: e.pointerId, x: e.clientX, y: e.clientY }); palo.abajo(e);
}, { passive: false });
addEventListener("pointermove", (e) => { if (voltea?.id !== e.pointerId) return; gira(e.clientX - voltea.x, e.clientY - voltea.y); voltea.x = e.clientX; voltea.y = e.clientY; }, { passive: true });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { if (voltea?.id === e.pointerId) voltea = null; if (deDedo.delete(e.pointerId)) golpea(false); });
const GOLPE = new Set(["Space", "KeyJ", "Enter", "KeyE"]);
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey) return; const a = GOLPE.has(e.code), m = /^(Key[WASD]|Arrow)/.test(e.code); if (!a && !m) return; if (e.target.closest?.("#sonidos,#sacri,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (a) golpea(true); else { teclas.add(e.code); rumbea(); } });
addEventListener("keyup", (e) => { if (GOLPE.has(e.code)) golpea(false); if (teclas.delete(e.code)) rumbea(); });
addEventListener("blur", () => { teclas.clear(); rumbea(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); sinDedos(); palo.suelta(); pegaYa = 0; rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): Jaya con el nombre · Cricket frente a su media casa · una jugada de muestra y 3, 2, 1. */
const E = { cricket: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.cricket }, MFIN = 6500, entra = crearEntrada(); let u = null;
/** La muestra son las reglas de verdad con un guion: uno agarra un pájaro, vuela a su corral, otro se lo roba… y se lo quita de regreso. */
const muestra = { s: null, m: 0, q: [], fase: 0, t: 0 };
function guion(m, giro) {
  const M = muestra, n = guys.length; if (!M.s || m < M.m) {
    M.m = 0; M.fase = 0; M.q = guys.map(() => 0); const s = (M.s = REGLAS.create(n, 5, 0, { level: 1 })); Object.assign(s, { phase: "play", at: -9000, ini: 0, until: 1e9, foto: 1e9, ya: 0, wait: 0, toque: 0, giro, dor: 9, llega: 1e9, hechos: [] }); const c = REGLAS.casa(s, 0), l = Math.hypot(c.x, c.z), ux = c.x / l, uz = c.z / l; let r = 13; while (suelo(ux * r, uz * r) < 1) r -= 0.1; M.u = { x: ux, z: uz, r };
    const en = (p, x, z) => Object.assign(p, { x, z, y: suelo(x, z), f: REGLAS.rumbo(ux, uz), k: 0, b: -1, aire: 0, vy: 0, d: -1 }); en(s.players[0], ux * (r - 4.3), uz * (r - 4.3)); en(s.players[1], ux * 17.2 - uz * 4, uz * 17.2 + ux * 4); s.players.slice(2).forEach((p) => (p.in = false)); s.aves = s.aves.slice(0, 1); Object.assign(s.aves[0], { x: ux * (r - 2), z: uz * (r - 2), y: suelo(ux * (r - 2), uz * (r - 2)), f: REGLAS.rumbo(-uz, ux), m: 0, r: 0, t: 1e9, c: 1e9 });
  }
  const s = M.s, [A, B] = s.players, a = s.aves[0], c = REGLAS.casa(s, 0), U2 = M.u, ir = (p, x, z, cerca = 0.3) => (Math.hypot(x - p.x, z - p.z) < cerca ? -1 : REGLAS.rumbo(x - p.x, z - p.z)), manda1 = (i, d, g) => { const p = s.players[i]; if (d !== p.d || g) REGLAS.forma(s, { i, q: ++M.q[i], t: s.ya + 1, d, ...(g ? { g: 1 } : {}) }); };
  while (M.m < m) {
    if (M.fase === 0 && A.b >= 0) M.fase = 1; if (M.fase === 1 && a.m === 3) { M.fase = 2; M.t = s.ya; } if (M.fase === 2 && B.b >= 0) { M.fase = 3; M.t = s.ya; } if (M.fase === 3 && A.b >= 0) M.fase = 4; if (M.fase === 4 && a.m === 3) M.fase = 5; const e = s.ya - M.t;
    if (M.fase === 0) manda1(0, s.ya > 420 ? ir(A, a.x, a.z, 0.8) : -1, Math.hypot(a.x - A.x, a.z - A.z) < 1); else if (M.fase === 1) manda1(0, ir(A, c.x, c.z)); else if (M.fase === 2) { manda1(0, e < 900 ? ir(A, U2.x * 15.6 + U2.z * 2.4, U2.z * 15.6 - U2.x * 2.4) : -1); manda1(1, e > 250 ? ir(B, a.x, a.z, 0.5) : -1, e > 700 && Math.hypot(a.x - B.x, a.z - B.z) < 1.2); }
    else if (M.fase === 3) { manda1(1, REGLAS.rumbo(-U2.x * 0.8 - U2.z * 0.5, -U2.z * 0.8 + U2.x * 0.5)); manda1(0, e > 250 ? ir(A, B.x, B.z, 0.4) : -1, e > 1150 && Math.hypot(B.x - A.x, B.z - A.z) < 1.8); } else if (M.fase === 4) { manda1(0, ir(A, c.x, c.z)); manda1(1, -1); } else { manda1(0, -1); manda1(1, -1); }
    M.m += REGLAS.PASO; REGLAS.cuenta(s, M.m);
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.cricket - 80, chico: T("Los pájaros", "The birds"), grande: T("del sur", "of the south") }, fichas: [{ de: E.cricket + 180, a: E.muestra - 80, chico: T("El buzo de Jaya", "Jaya's diver"), grande: "Montblanc Cricket" }] });
  if (entra.pasa("jaya", u, 150)) audio.efecto("canto", 0.8); if (entra.pasa("cricket", u, E.cricket)) entra.destello("#fff6d0", 0.45); if (entra.pasa("canto", u, E.cricket + 1500)) audio.efecto("canto");
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.7); dichos.clear(); AV.clear(); for (const g of guys) { g.lejos = true; g.visto = {}; } muestra.s = null; view = null; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); AV.clear(); for (const g of guys) { g.lejos = true; g.visto = {}; } mundo.limpia(); view = null; camara.lista = false; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2000 + k * 660)) { big(String(3 - k), 0.62); audio.efecto("cuenta"); }
}

// ---------- Los pájaros ----------
/** `AV` = lo que se ve de cada pájaro (dónde y hacia dónde): se acomoda suave a lo que dice la cuenta. */
const AV = new Map(), nidoV = V(), LUGAR = V(0, 1.98, 0);
function pajaros(v, t, ms, dt) {
  const lista = [], jug = guys.filter((g) => g.root.visible).map((g) => ({ x: g.root.position.x, y: g.root.position.y, z: g.root.position.z, r: 0.52 * g.root.scale.x / SIZE })), talla = grande(); let oro = null;
  for (const a of v.aves) {
    let o = AV.get(a.id); const nuevo = !o; if (nuevo) AV.set(a.id, (o = { x: a.x, y: a.y, z: a.z, giro: 0, f: Math.random() * 6, m: a.m, t: 0 })); if (o.m !== a.m) { o.m = a.m; o.t = ms; } const h = hacia(a.f), e = clamp((t - v.ya) / 1000, 0, 0.05), b = { oro: a.v > 1, esc: talla * (a.v > 1 ? 1.12 : 1) };
    if (a.m === 1 && guys[a.de]?.root.visible) { // en la cabeza de alguien (sentado en su nido) o cargándolo por el aire
      const g = guys[a.de], p = v.players[a.de]; nidoV.copy(LUGAR); const aire = p.aire && v.phase === "play"; g.colg = mix(g.colg ?? 0, aire ? 1 : 0, 1 - Math.exp(-dt * 14)); g.root.updateMatrixWorld(true); g.root.localToWorld(nidoV); nidoV.y += g.colg * 0.2 * talla; const k = nuevo ? 1 : clamp((ms - o.t) / 170 + 0.12); o.x = mix(o.x, nidoV.x, k); o.y = mix(o.y, nidoV.y, k); o.z = mix(o.z, nidoV.z, k); o.giro = corre(o.giro, g.giro, Math.min(1, dt * 14));
      Object.assign(b, { x: o.x, y: o.y - 0.2 * talla * (1 - g.colg), z: o.z, giro: o.giro, alas: g.colg > 0.2 ? Math.sin(ms / 62) * 0.72 + 0.12 : 0.1 + Math.sin(ms / 95 + a.id) * 0.22, patas: null, incl: g.colg * 0.3, ladea: (g.ladea ?? 0) * 0.8, cab: Math.sin(ms / 240 + a.id) * 0.08, sinSombra: true });
    } else {
      const X = a.x + (a.m === 2 ? a.vx * e : a.r ? h.x * e * (a.r === 2 ? 3.5 : 1) : 0), Z = a.z + (a.m === 2 ? a.vz * e : a.r ? h.z * e * (a.r === 2 ? 3.5 : 1) : 0), Y = a.y + (a.aire || a.m === 2 ? a.vy * e : 0), k = Math.hypot(X - o.x, Z - o.z) > 5 ? 1 : 1 - Math.exp(-dt * (a.m === 2 ? 26 : 15)); o.x += (X - o.x) * k; o.y += (Y - o.y) * k; o.z += (Z - o.z) * k; const corriendo = a.r === 2 || a.aire || a.m === 2; o.giro = corre(o.giro, Math.atan2(h.x, h.z), Math.min(1, dt * 9)); o.f += dt * (a.r === 2 ? 22 : a.r ? 10 : 0);
      const pica = !a.r && !a.aire && a.m !== 2 && (ms / 1000 + a.id * 1.7) % 4.4 < 0.7 ? Math.abs(Math.sin((((ms / 1000 + a.id * 1.7) % 4.4) / 0.7) * PI * 2)) * 0.75 : 0;
      Object.assign(b, { x: o.x, y: o.y, z: o.z, giro: o.giro, alas: corriendo ? Math.sin(ms / (a.m === 2 ? 40 : 58) + a.id) * 0.8 : 0, patas: a.aire || a.m === 2 ? null : o.f, incl: a.m === 2 ? -0.2 : corriendo ? 0.16 : pica * 0.45, brinco: a.r === 2 ? Math.abs(Math.sin(o.f)) * 0.09 : a.r ? Math.abs(Math.sin(o.f)) * 0.03 : 0, pica: pica * 1.1, cab: Math.sin(ms / 500 + a.id) * 0.06, color: a.m === 3 ? color(a.de) : null });
      if (a.r === 2 && !a.aire && ms > (o.p ?? 0) && vivo) { o.p = ms + 170; mundo.humo(V(o.x, o.y + 0.05, o.z), 1, { size: 0.26, up: 0.4, spread: 0.3, vida: 0.3, cerca: 0.05, alpha: 0.8 }); }
    }
    if (a.v > 1 && a.m !== 3) { oro = b; if (ms > (o.b ?? 0)) { o.b = ms + 90; brillos(V(b.x, b.y + 0.5, b.z), 1, ["#ffd44a", "#ffffff"], { up: 1.6, spread: 1, size: 0.28, life: 0.7 }); } } b.lejos = tras() && u === null && (vistas ? vistas.every((w) => (b.x - w.p.x) ** 2 + (b.z - w.p.z) ** 2 > 340) : (b.x - camera.position.x) ** 2 + (b.z - camera.position.z) ** 2 > 340); lista.push(b);
  }
  for (const id of AV.keys()) if (!v.aves.some((a) => a.id === id)) AV.delete(id); mundo.rayo.visible = Boolean(oro) && !ended && !sacri.activo() && !(tras() && v.players[quien()]?.b >= 0 && v.aves.some((a) => a.id === v.players[quien()].b && a.v > 1)); if (oro) mundo.rayo.position.set(oro.x, oro.y + 0.2, oro.z); dorado = oro; mundo.pajaros(lista, jug);
}
let dorado = null;
/** Con la isla completa (desde arriba), la gente y los pájaros van más grandes para que se distingan. */
const tras = () => quien() >= 0 && !ended, grande = () => (ended || tras() || (u !== null && u < E.muestra + MFIN) || sacri.activo() ? 1 : 1.75);

// ---------- La gente en cada cuadro ----------
const ESTRELLAS = [];
function estrella(k, pos, a, f = 1) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.renderOrder = 10; scene.add(s); } s.scale.setScalar(0.26 * f); s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.54 * f, pos.y + 1.4 * f + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.36 * f); }
function gente(v, t, ms, dt, esMuestra) {
  let mareos = 0; const yo = esMuestra ? -1 : propio(), jugando = v.phase === "play", talla = grande();
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo, pos = g.root.position; vacia(g); if (!p.in && v.sac && (v.sac.a === i || v.sac.b === i)) return; // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = p.in && !(u !== null && u >= E.cricket && u < E.muestra); if (p.in && g.fuera) { g.fuera = false; g.lejos = true; } if (!g.root.visible) { g.lejos = true; return; } g.root.scale.setScalar(SIZE * talla);
    const at = REGLAS.donde(v, i, t), h = hacia(at.f), d = Math.hypot(at.x - pos.x, at.z - pos.z), corr = 1 - Math.exp(-dt * (own ? 32 : 16)); if (g.lejos || d > 5) { pos.set(at.x, at.y, at.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); g.ladea = 0; } else { pos.x += (at.x - pos.x) * corr; pos.z += (at.z - pos.z) * corr; pos.y += (at.y - pos.y) * (1 - Math.exp(-dt * (at.aire ? 30 : 20))); }
    const con = p.b >= 0, aire = Boolean(at.aire) && jugando, vuela = aire && con, mal = jugando && REGLAS.aturdido(p, t), anda = jugando && at.d >= 0 && !paused() && !mal; let anim = "idle", cara = "open", giro = Math.atan2(h.x, h.z);
    if (v.phase === "fin") { const gana = i === v.gana; anim = gana ? "cheer" : "stand"; cara = gana ? "happy" : "cry"; giro = v.gana < 0 ? giro : Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z); } else if (mal) { anim = "sit"; cara = "stars"; } else if (vuela) { anim = "fly"; cara = "happy"; } else if (aire) { anim = "panic"; cara = at.vy < -7 ? "ouch" : "open"; }
    else if (anda) { anim = "run"; cara = con ? "happy" : "open"; if (ms > g.puff) { g.puff = ms + 190; mundo.humo(V(pos.x - h.x * 0.25, pos.y + 0.05, pos.z - h.z * 0.25), 1, { size: 0.3 * talla, up: 0.4, spread: 0.3, vida: 0.34, cerca: 0.06, alpha: 0.85 }); } } else if (u !== null && u < E.cricket) anim = i % 2 ? "cheer" : "wave"; else if (con) cara = "happy";
    let vuelta = (giro - g.giro) % TAU; if (vuelta > PI) vuelta -= TAU; if (vuelta < -PI) vuelta += TAU; g.ladea = mix(g.ladea, vuela ? clamp(-vuelta * 2.6, -0.62, 0.62) : 0, 1 - Math.exp(-dt * 7)); g.giro += vuelta * Math.min(1, dt * (vuela ? 11 : 15)); g.incl = mix(g.incl, vuela ? 0.42 : aire ? 0.05 : anda ? (con ? 0.04 : 0.12) : 0, 1 - Math.exp(-dt * 10));
    g.root.rotation.set(g.incl, g.giro, g.ladea, "YXZ"); g.anima(anim); g.cara(cara); g.update(anda && !aire ? dt * (con ? 1 : 1.25) : dt);
    if (con && !mal) { const k = vuela ? 1 : 0.86, tm = vuela ? Math.sin(ms / 90) * 0.03 : 0; turn(g, "upperL", Z, 1.2 * k + tm); turn(g, "upperR", Z, -1.2 * k + tm); turn(g, "foreL", Z, 0.42 * k); turn(g, "foreR", Z, -0.42 * k); if (vuela) { turn(g, "thighL", X, 0.5 + Math.sin(ms / 210) * 0.16); turn(g, "thighR", X, 0.62 - Math.sin(ms / 210) * 0.16); } }
    const ti = (t - g.tira) / 300, ag = (t - g.agarro) / 260; if (ti >= 0 && ti < 1) { const q = Math.sin(PI * Math.min(1, ti * 1.15)); turn(g, "upperL", X, -1.7 * q); turn(g, "upperR", X, -1.7 * q); turn(g, "spine", X, 0.3 * q); } if (ag >= 0 && ag < 1 && !vuela) { const q = Math.sin(PI * ag); g.root.rotation.x += 0.42 * q; turn(g, "upperL", X, -1.3 * q); turn(g, "upperR", X, -1.3 * q); }
    if (mal) for (let q = 0; q < 3 && mareos < 24; q++) estrella(mareos++, pos, ms / 260 + (q * TAU) / 3, talla);
    if (vuela && !calm && ms > (g.raya ?? 0)) { g.raya = ms + 55; const l = V(h.z, 0, -h.x), lado = Math.random() < 0.5 ? -1 : 1; mundo.dibujo("viento", pos.clone().addScaledVector(l, lado * (0.7 + Math.random() * 1.1)).add(V(h.x, 0.4 + Math.random() * 1.8, h.z)), { de: 0.05, a: 0.05, ancho: 26, vida: 0.24, giro: 0, v: V(-h.x * 5, 0, -h.z * 5), alpha: 0.55 }); }
    const y = suelo(pos.x, pos.z); g.aro.visible = jugando || v.phase === "intro"; g.aro.position.set(pos.x, y + 0.075, pos.z); g.aro.scale.setScalar(talla * (1 + Math.max(0, pos.y - y) * 0.06)); g.aro.material.opacity = own && aire ? 0.95 : 0.85;
  });
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}
/** Alguien se sacrifica: todos aparecen juntos y de frente en el islote; al acabar, cada quien sigue donde iba. */
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.islote.visible = false; for (const g of guys) g.lejos = true; view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (esta(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; mundo.islote.visible = true; mundo.U.hoyo.value = 0; for (const e of ESTRELLAS) e.visible = false; mundo.pajaros([], []); } const fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length, O = ISLOTE;
  rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i), f = Math.floor(n / fila), en = f ? rivales.length - fila : fila; vacia(g); g.root.visible = true; if (nueva) { g.root.scale.setScalar(SIZE); g.root.position.set(O.x + (n < 0 ? 0 : ((n % fila) - (en - 1) / 2) * 1.6), 0, O.z + (n < 0 ? 3.5 : -f * 1.7)); g.root.rotation.set(0, 0, 0); g.incl = g.ladea = 0; } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.update(dt); } });
}

// ---------- Cricket ----------
let dijo = { text: "", hasta: 0 }; /** Lo que dice durante la partida. */ const dice = (text, dura = 1500) => (dijo = { text, hasta: performance.now() + dura });
function anfitrion(v, t, ms, dt) {
  const g = cricket; let anim = "idle", cara = "open", senala = 0; const cab = () => g.root.position.clone().setY(g.root.position.y + 2.25 * GRANDE / 0.92);
  if (u !== null && u >= E.cricket && u < E.muestra) { const m = u - E.cricket; if (m < 1500) { cara = "happy"; globo("c", T("¿Buscan pájaros del sur?", "Looking for south birds?"), cab(), "grande"); } else { senala = suave((m - 1500) / 260); globo("c", T("¡Agárrenlos… y vuelen!", "Grab them… and fly!"), cab(), "grande"); } } else if (v?.phase === "fin" || ended) { anim = "cheer"; cara = "happy"; }
  if (ms < dijo.hasta && u === null && !ended && !paused()) globo("c", dijo.text, cab()); g.root.visible = !ended || true; g.root.rotation.y = Math.sin(ms / 2400) * 0.12; g.anima(anim); g.cara(cara); g.update(dt); if (senala) { turn(g, "upperL", Z, 1.35 * senala); turn(g, "foreL", Z, 0.3 * senala); }
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
/** La tuya: atrás de ti, en 3D. `yaw` = hacia dónde ve (0 = este); `mano` = cuándo la moviste con el dedo. */
const nueva = () => ({ yaw: 0, sube: 0, mano: -9e9, lista: false, pos: V(), ve: V(), fov: 60, alto: 0 }); let camara = nueva();
function detras(dt, v, t) {
  const c = camara, g = guys[quien()], p = v.players[quien()], o = REGLAS.donde(v, quien(), t), pos = g.root.position, H = hacia(o.f), rumboA = Math.atan2(H.z, H.x), vuela = o.aire && p.b >= 0, alta = VH() > VW(), ms = performance.now();
  if (!c.lista) { const q = v.phase === "play" || v.phase === "fin" ? pos : pos; c.yaw = Math.atan2(-q.z, -q.x); c.sube = 0; c.alto = pos.y; }
  if (v.phase === "play" && o.d >= 0 && ms - c.mano > 1100 && !voltea) { const e = Math.sin(rumboA - c.yaw), k = vuela ? 2.7 : 1.75; c.yaw += clamp(e * 1.3, -1, 1) * k * dt; } if (ms - c.mano > 2600) c.sube *= Math.exp(-dt * 1.6);
  c.alto = c.lista ? mix(c.alto, pos.y, 1 - Math.exp(-dt * (o.aire ? 9 : 6))) : pos.y; const tel = !alta && !hueco && innerHeight < 480, D = (alta ? 7.1 : tel ? 5.5 : hueco ? 7.4 : 6.4) + (vuela ? 1.5 : 0), A = (alta ? 3.9 : tel ? 2.75 : hueco ? 3.9 : 3) + (vuela ? 0.5 : 0) + c.sube * 4, fx = Math.cos(c.yaw), fz = Math.sin(c.yaw), quiere = cam.set(pos.x - fx * D, c.alto + A, pos.z - fz * D);
  let alto = quiere.y; for (let i = 1; i <= 5; i++) { const k = i / 5, y = suelo(pos.x - fx * D * k, pos.z - fz * D * k); if (y > c.alto + 1 && y < 20) alto = Math.max(alto, Math.min(c.alto + 7.5, c.alto + 1.2 + (y + 0.9 - c.alto - 1.2) / k)); } quiere.y = alto; const ve = at.set(pos.x + fx * 1.8, c.alto + 1.15 - (vuela ? 0.5 : 0), pos.z + fz * 1.8);
  if (!c.lista) { c.pos.copy(quiere); c.ve.copy(ve); c.lista = true; } else { const k = 1 - Math.exp(-dt * 11); c.pos.x += (quiere.x - c.pos.x) * k; c.pos.z += (quiere.z - c.pos.z) * k; c.pos.y += (quiere.y - c.pos.y) * (1 - Math.exp(-dt * (quiere.y > c.pos.y ? 8 : 3.4))); c.ve.lerp(ve, k); }
  c.fov = mix(c.fov, (alta ? 66 : 52) + (vuela ? 9 : 0), 1 - Math.exp(-dt * 5)); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.13; camera.clearViewOffset(); camera.fov = c.fov; camera.aspect = VW() / VH(); camera.near = 0.2; camera.position.copy(c.pos).add(V(Math.sin(ms / 13) * q, Math.sin(ms / 17) * q, 0)); camera.lookAt(c.ve); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  mundo.U.jug.value.set(pos.x, pos.y + 0.9, pos.z); mundo.U.hoyo.value = 1;
}
/** La isla completa (el stream, quien mira, la entrada, el podio): x, y, z = a dónde ve · w, h = lo que tiene que caber. */
function toma(v) {
  const O = ISLOTE; if (ended) { const n = guys.length; return { x: O.x + (n === 8 || n === 6 ? -0.45 : 0), y: n > 3 ? 2.3 : 1.95, z: O.z, w: n > 6 ? 7.4 : n > 4 ? 6.6 : 6, h: n > 3 ? 5.2 : 4.7, tilt: 0.13, dist: 14, e: 9 }; } const f = v && sacri.foco(), k = ancho(), muchos = v && v.players.filter(esta).length > 5;
  if (f) return f.de === "a" ? { x: O.x, y: 1.1, z: O.z + 2.8, w: 4.3, h: 4.2, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { x: O.x, y: 0.9, z: O.z + (muchos ? 0.8 : 1.3), w: muchos ? 6.6 : 5.4, h: muchos ? 5.4 : 4.9, tilt: 0.46, dist: 14, e: 9 } : { x: O.x, y: 2, z: O.z, w: 5.6, h: 5, tilt: 0.16, dist: 14, e: 7 };
  if (v?.phase === "fin" && v.gana >= 0) { const o = guys[v.gana].root.position; return { x: o.x, y: o.y + 1.2, z: o.z, w: mix(6, 9, k), h: 6, tilt: 0.42, dist: 17, e: 3.4 }; }
  return { x: 0, y: 1.2, z: 0.6, w: 48.5, h: mix(47, 41, k), tilt: 0.98, dist: 74, e: 3 };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.cricket) { const q = calm ? 0.7 : paso(u, 0, E.cricket); return { x: 0, y: 4.5 - q * 0.8, z: 0, w: mix(30, 54, k) - q * 7, h: 27 - q * 5, tilt: 0.3 + q * 0.1, yaw: calm ? 0.35 : 0.95 - q * 0.75, dist: 60, ...libre }; }
  if (u < E.muestra) { const q = calm ? 0.6 : paso(u, E.cricket, E.muestra), p = mundo.cricket; return { x: p.x + mix(0.35, 1.2, k), y: p.y + 1.35, z: p.z, w: mix(3.4, 7.6, k) - q * 0.3, h: 4.3 - q * 0.4, tilt: 0.06, yaw: calm ? -0.2 : -0.46 + q * 0.3, dist: 5.7, ...libre }; }
  const s = muestra.s, U2 = muestra.u; if (!s) return null; const [A, B] = s.players, fa = muestra.fase, m = u - E.muestra, x = fa < 2 ? A.x : (A.x + B.x) / 2, z = fa < 2 ? A.z : (A.z + B.z) / 2, y = fa < 2 ? A.y : (A.y + B.y) / 2; seg.x = m < 60 ? x : mix(seg.x, x, 0.09); seg.y = m < 60 ? y : mix(seg.y, y, 0.09); seg.z = m < 60 ? z : mix(seg.z, z, 0.09);
  return { x: seg.x + U2.x * 0.8, y: seg.y + 1.1, z: seg.z + U2.z * 0.8, w: mix(8.2, 13, k), h: mix(8, 7.6, k), tilt: 0.52, yaw: Math.atan2(-U2.z, U2.x) + 0.25, dist: 18 };
}
const seg = V();
const raiz = document.documentElement.style; let topes = ""; const pone = (a, b) => { const k = `${a}·${b}`; if (k === topes) return; topes = k; raiz.setProperty("--mapa-top", `${a}px`); raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")); if (marca) { const y = MIRA ? 76 : Math.round(marca.bottom) + 8; pone(y, wide ? 70 : y); } $("reloj").style.top = wide && !MIRA ? `${Math.round((shown($("say")) || { bottom: 6 }).bottom) + 6}px` : "";
  const p = plano(), free = { top: ended ? 24 : wide ? 10 : MIRA ? 62 : marca ? marca.bottom + 4 : 70, bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : MIRA && marca && !wide ? H - marca.top + 4 : sacri.activo() ? Math.round(H * (H < 480 ? 0.16 : 0.2)) : 8, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 }; shake = Math.max(0, shake - dt * 3);
  const mia = v && tras() && !p && !sacri.activo() && v.phase !== "fin" && guys[quien()]?.root.visible, goal = { yaw: 0, ...free, ...toma(v) }, e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  if (!p && !sacri.activo() && dobles(v)) return doble(dt, v, t, W, H); sola(); view ??= { ...goal, ...p };
  const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.15, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  if (mia) detras(dt, v, t); else { mundo.U.hoyo.value = 0; camera.near = 0.5; camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }
  const puntos = []; if (!ended && !sacri.activo()) { if (mia) puntos.push(...loQueVe()); else if ((p && u >= E.muestra) || (v?.phase === "fin" && v.gana >= 0)) for (const g of p ? guys.slice(0, 2) : [guys[v.gana]]) puntos.push(g.root.position.clone().setY(g.root.position.y + 0.7)); } mundo.despeja(camera.position, puntos, dt);
  etiquetas(v, W, H); corrales(v, W, H); pintaGlobos(); flecha(v, t, W, H);
}
/** Lo que no se le puede tapar a la cámara que va atrás de alguien. */
function loQueVe() { const o = guys[quien()].root.position, c = Math.cos(camara.yaw), s = Math.sin(camara.yaw); return [V(o.x, o.y + 0.8, o.z), V(o.x + c * 4.5, o.y + 1, o.z + s * 4.5), V(o.x + c * 1.5 - s * 1.2, o.y + 1.6, o.z + s * 1.5 + c * 1.2), V(o.x + c * 1.5 + s * 1.2, o.y + 1.6, o.z + s * 1.5 - c * 1.2)]; }

// ---------- El stream: dos cámaras ----------
// Siempre se ve a quien va ganando y, en la otra mitad, lo más emocionante que hace alguien más (motor/director.js); en medio, el mapa con todos. Con una persona escogida a mano (o toda la isla), solo eso.
const suyas = new Map(), corren = (v) => v.players.flatMap((p, i) => (esta(p) && REGLAS.juega(v, i) ? [i] : [])), dobles = (v) => me() < 0 && Boolean(v) && !ended && !ensayo && u === null && v.phase === "play" && !sacri.activo() && lente.lugar(room.seats) < 0 && !lente.arriba && corren(v).length > 1;
const sola = () => { if (!vistas) return; vistas = null; dos.rotula(null); dos.olvida(); camara = nueva(); view = null; document.body.classList.remove("dos", "una"); for (const e of tags2.concat(cuentas2)) e.hidden = true; $("isla").hidden = true; };
/** Qué hace alguien ahorita y qué tan interesante es: [qué tan bueno, cómo se dice]. */
function queHace(v, i, t) {
  const p = v.players[i], o = guys[i].root.position, oro = p.b >= 0 && v.aves.find((a) => a.id === p.b)?.v > 1, lejos = (x, z) => Math.hypot(o.x - x, o.z - z), otros = corren(v).filter((j) => j !== i); if (REGLAS.aturdido(p, t)) return [2.5, T("¡Lo tumbaron!", "Knocked down!")];
  if (oro) return [8, p.aire ? T("¡Vuela con el dorado!", "Flying with the golden one!") : T("¡Trae el dorado! Vale 3", "Has the golden one! Worth 3")]; const ladron = p.b < 0 ? otros.find((j) => { const c = nuestro(v, j); return lejos(c.x, c.z) < CORRAL + 1.6 && v.players[j].score > 0; }) : undefined; if (ladron !== undefined) return [5, T(`¡Anda en el corral de ${arroba(ladron)}!`, `Raiding ${arroba(ladron)}'s pen!`)];
  if (p.b >= 0) { const tras2 = otros.find((j) => v.players[j].b < 0 && lejos(guys[j].root.position.x, guys[j].root.position.z) < 3.4); return tras2 !== undefined ? [5.5, T(`¡${arroba(tras2)} se lo quiere quitar!`, `${arroba(tras2)} wants to steal it!`)] : [p.aire ? 4.5 : 3, p.aire ? T("Vuela a su corral", "Gliding to their pen") : T("Lleva un pájaro a su corral", "Taking a bird to their pen")]; }
  const presa = otros.find((j) => v.players[j].b >= 0 && lejos(guys[j].root.position.x, guys[j].root.position.z) < 4.5); return presa !== undefined ? [4.5, T(`Va tras el pájaro de ${arroba(presa)}`, `After ${arroba(presa)}'s bird`)] : [dorado && lejos(dorado.x, dorado.z) < 9 ? 4 : 0.5, dorado && lejos(dorado.x, dorado.z) < 9 ? T("Va por el dorado", "Going for the golden one") : T("Busca un pájaro", "Looking for a bird")];
}
const letra = new Map(); /** Cada letrero se queda un momento, para alcanzar a leerlo. */ const fijo = (k, s) => { const o = letra.get(k), ms = performance.now(); if (!o || (o.s !== s && ms - o.t > 1000)) letra.set(k, { s, t: ms }); return letra.get(k).s; };
let cuento = { a: "", hasta: 0 }; /** Lo que acaba de pasar entre dos personas, arriba. */ const relata = (a) => { cuento = { a, hasta: performance.now() + 2600 }; };
function doble(dt, v, t, W, H) {
  const una = lente.cuantas(room.camaras) === 1; document.body.classList.add("dos"); document.body.classList.toggle("una", una); document.body.classList.toggle("lados", dos.lado); const l = corren(v), m = $("marca").hidden ? H : $("marca").getBoundingClientRect().top - 6, cajas = dos.parte({ x: 0, y: 0, w: W, h: m }, 4, una), hace = new Map(l.map((i) => [i, queHace(v, i, t)])), top = Math.max(...l.map((i) => v.players[i].score)), van = l.filter((i) => v.players[i].score === top), lid = van.find((i) => dos.en.includes(i)) ?? van[0];
  const va = dos.escoge(l.map((i) => ({ i, lider: i === lid, vale: hace.get(i)[0] })), una ? 1 : 2), antes = vistas; vistas = []; const ve = [];
  va.forEach((i, k) => {
    if (i < 0) return; if (!suyas.has(i) || !antes?.some((w) => w.i === i)) suyas.set(i, nueva()); ojo = i; camara = suyas.get(i); hueco = cajas[k]; detras(dt, v, t); ve.push([camera.position.clone(), loQueVe()]); const o = guys[i].root.position; vistas.push({ i, box: hueco, p: camera.position.clone(), q: camera.quaternion.clone(), f: camera.fov, o: V(o.x, o.y + 0.9, o.z) });
    etiquetas(v, hueco.w, hueco.h, k ? tags2 : tags); corrales(v, hueco.w, hueco.h, k ? cuentas2 : cuentas); if (!k) pintaGlobos();
  }); if (vistas.length < 2) for (const e of tags2.concat(cuentas2)) e.hidden = true; hueco = null; ojo = vistas[0].i; camara = suyas.get(ojo); mundo.despeja(ve, null, dt);
  dos.rotula(vistas.map((w) => { const n = 1 + l.filter((i) => v.players[i].score > v.players[w.i].score).length; return { color: color(w.i), lugar: T(`${n}.º`, `#${n}`), nombre: arroba(w.i), dice: fijo(w.i, hace.get(w.i)[1]) }; })); $("flecha").hidden = true; isla(v);
}
const pega = (w) => { camera.position.copy(w.p); camera.quaternion.copy(w.q); camera.fov = w.f; camera.aspect = w.box.w / w.box.h; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); mundo.U.jug.value.copy(w.o); mundo.U.hoyo.value = 1; };
/** El mapa en medio de las dos: la montaña, los corrales con sus puntos, los pájaros sueltos, el dorado y todos. */
let islaAt = 0; function isla(v) {
  const c = $("isla"); c.hidden = false; const ms = performance.now(); if (ms < islaAt) return; islaAt = ms + 60; const x = c.getContext("2d"), S = c.width, m = S / 2, k = (m - 22) / 26, P = (q) => [m + q.x * k, m + q.z * k], disco = (q, r, f, s, w = 5) => { x.beginPath(); x.arc(...P(q), r, 0, 7); x.fillStyle = f; x.fill(); if (s) { x.lineWidth = w; x.strokeStyle = s; x.stroke(); } }; x.clearRect(0, 0, S, S); disco({ x: 0, z: 0 }, 26 * k + 6, "#69c34d", "#fff3cf", 12); disco({ x: 0, z: 0 }, 26 * k + 13, "#0000", "#12203a", 4);
  for (const f of MONTE) disco(f, f.r * k, f.h > 7 ? "#e2bd7c" : f.h > 4 ? "#c99d5e" : "#a97f4a"); x.textAlign = "center"; x.textBaseline = "middle"; x.font = "400 34px 'Lilita One',sans-serif";
  v.players.forEach((p, i) => { const q = nuestro(v, i); disco(q, 23, color(i), "#12203a", 5); x.fillStyle = "#fff"; x.fillText(String(p.score), P(q)[0], P(q)[1] + 2); }); for (const a of v.aves) { const o = AV.get(a.id); if (o && a.m === 0 && a.v === 1) disco(o, 6, "#e2372c", "#fff", 3); }
  v.players.forEach((p, i) => { if (!esta(p)) return; const q = guys[i].root.position, ve = vistas?.some((w) => w.i === i); if (p.b >= 0) { const [a, b] = P(q); x.beginPath(); x.arc(a, b - 19, 8, 0, 7); x.fillStyle = v.aves.find((z) => z.id === p.b)?.v > 1 ? "#ffd02e" : "#e2372c"; x.fill(); x.lineWidth = 3; x.strokeStyle = "#fff"; x.stroke(); } disco(q, ve ? 17 : 13, color(i), ve ? "#fff" : "#12203a", ve ? 7 : 4); });
  if (dorado) { const [a, b] = P(dorado), r = 17 + Math.sin(ms / 120) * 3; x.beginPath(); for (let n = 0; n < 10; n++) { const g = (n * Math.PI) / 5 - Math.PI / 2, d = n % 2 ? r * 0.46 : r; x.lineTo(a + Math.cos(g) * d, b + Math.sin(g) * d); } x.closePath(); x.fillStyle = "#ffd02e"; x.fill(); x.lineWidth = 4; x.strokeStyle = "#5b3a05"; x.stroke(); }
}
const flechaDe = V();
/** Con pájaro: hacia dónde está tu corral. Sin pájaro: hacia el dorado, si hay. En la orilla de la pantalla cuando no se ve; si se ve, rebota encima. */
function flecha(v, t, W, H) {
  const f = $("flecha"), i = me(), p = i >= 0 && v ? v.players[i] : null, con = Boolean(p) && p.b >= 0; let on = Boolean(p) && tras() && v.phase === "play" && u === null && !paused() && esta(p) && (con || (dorado && !(v.aves.some((a) => a.v > 1 && a.m === 3 && a.de === i))));
  if (on) {
    if (con) { const c = nuestro(v, i); flechaDe.set(c.x, 1.9, c.z); } else flechaDe.set(dorado.x, dorado.y + 1.5, dorado.z); cam.copy(flechaDe).project(camera); const atras = cam.z > 1, m = $("marca").getBoundingClientRect(), izq = W >= H ? m.right + 42 : 42, arriba = (W >= H ? 72 : m.bottom) + 46, abajo = H - (W >= H ? 60 : 190); let x = ((cam.x + 1) / 2) * W, y = ((1 - cam.y) / 2) * H; if (atras) { x = W - x; y = H; }
    const cx = clamp(x, izq, W - 44), lado = W >= H && cx > W - 160, cy = clamp(y, lado ? Math.min(150, H * 0.44) : arriba, lado ? H - 160 : abajo), dentro = !atras && Math.abs(cx - x) < 2 && Math.abs(cy - y) < 2; f.classList.toggle("abajo", dentro); f.classList.toggle("oro", !con); f.style.setProperty("--x", `${cx}px`); f.style.setProperty("--y", `${cy - (dentro ? 34 : 0)}px`); f.style.setProperty("--r", dentro ? "1.571rad" : `${Math.atan2(y - cy, x - cx)}rad`); f.style.setProperty("--c", con ? color(i) : "#7a4a06");
  if (con && dentro && !cuentas[i].hidden) on = false; } f.hidden = !on;
}
const todas = () => cuentas;
/** Los puntos arriba de cada corral. */
function corrales(v, W, H, cuentas = todas()) {
  const on = Boolean(v) && !ended && (u === null || u >= E.muestra + MFIN) && !sacri.activo() && v.phase !== "intro", yo = guys[quien()]?.root.position; $("cuentas").hidden = !on; if (!on) return; const lim = Math.max(techoAlto(), tras() ? $("reloj").getBoundingClientRect().bottom : 0, $("espera").hidden ? 0 : $("espera").getBoundingClientRect().bottom) + 24, X0 = hueco?.x ?? 0, Y0 = hueco?.y ?? 0;
  cuentas.forEach((q, i) => { const c = nuestro(v, i), l = tras() && yo ? Math.hypot(c.x - yo.x, c.z - yo.z) : 0; cam.set(c.x, tras() ? 4.15 : 1.6, c.z).project(camera); const x = X0 + ((cam.x + 1) / 2) * W, y = Y0 + ((1 - cam.y) / 2) * H; q.hidden = cam.z > 1 || x < X0 + (tras() ? 44 : 8) || x > X0 + W - (tras() ? 44 : 8) || y < Math.max(lim * (Y0 ? 0 : 1), Y0 + 22) || y > Y0 + H - 10 || l > 24 || (tras() && tapa(c.x, 3.4, c.z)); if (q.hidden) return; pon(q.firstChild, String(v.players[i].score)); q.style.setProperty("--at", `translate(${x}px,${y}px) translate(-50%,-50%) scale(${tras() ? clamp(1.25 - l / 30, 0.55, 1.1) : 1})`); { const g = guys[i], me2 = tras() && i === quien(); let tapado = false; if (me2) { const [a, b] = project(cam.set(g.root.position.x, g.root.position.y + 2.3, g.root.position.z)), [, d] = project(cam.set(g.root.position.x, g.root.position.y - 0.1, g.root.position.z)); tapado = Math.abs(a - x) < 62 && y > b - 26 && y < d + 26; } q.classList.toggle("tapado", tapado); } q.classList.toggle("bota", i === quien() && tras() && v.players[i].b >= 0); });
}
/** ¿La montaña tapa ese punto desde la cámara? */
function tapa(x, y, z) { const o = camera.position; for (let i = 1; i < 12; i++) { const k = i / 12, s = suelo(o.x + (x - o.x) * k, o.z + (z - o.z) * k); if (s < 20 && s > o.y + (y - o.y) * k + 0.2) return true; } return false; }
/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mute", "sacri", "reloj"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H, lista0 = tags) {
  const X0 = hueco?.x ?? 0, Y0 = hueco?.y ?? 0, tags = lista0;
  const puestos = tras() || ended ? [] : cuentas.filter((q) => !q.hidden && !$("cuentas").hidden).map((q) => q.getBoundingClientRect()).map((b) => ({ x: b.left + b.width / 2, y: b.top, w: b.width, h: b.height })), arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [], f = tras() ? 1 : 1.75, yo = guys[quien()]?.root.position;
  tags.forEach((g, i) => {
    const w = guys[i]; g.hidden = cine || !w.root.visible || (i === me() && tras() && v?.phase === "play" && !ensayo && now() - v.at > 6000 && !sacri.activo()); if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1] + (w.sube ? -18 : 0), w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    const junto = sacri.activo(), con = v?.players[i]?.b >= 0 && !junto, y0 = junto ? 0 : o.y + (con ? (v.players[i].aire ? 2.65 : 2.35) : 1.55) * f; cam.set(o.x, junto ? -0.05 : y0, o.z + (junto ? 0.6 : 0)).project(camera); const x = X0 + ((cam.x + 1) / 2) * W, y = Y0 + ((1 - cam.y) / 2) * H, a = g.offsetWidth, h = g.offsetHeight, l = yo && tras() && !junto ? Math.hypot(o.x - yo.x, o.z - yo.z) : 0;
    if (cam.z > 1 || x < X0 - a / 2 || x > X0 + W + a / 2 || y < Y0 - 10 + (hueco ? h + 12 : 0) || y > Y0 + H + (hueco ? -4 : 20) || l > 26 || (tras() && !junto && i !== quien() && tapa(o.x, o.y + 1.2, o.z))) { g.hidden = true; return; } lista.push({ g, x: clamp(x, X0 + a / 2 + 4, X0 + W - a / 2 - 4), y: junto ? y : y - h, w: a, h, orden: i === quien() ? 0 : 1 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!q.podio) { for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y - q.h - 4; } const tope = techo(q.x, q.w); if (q.y < tope) { q.y = tope; for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: los puntos de cada quien. Al terminar es EXACTAMENTE el resultado. */
function marcador(v) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!on) return; const top = Math.max(...v.players.map((p) => p.score));
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, antes = Number(n.textContent); if (antes !== p.score) { pon(n, String(p.score)); n.className = ""; void n.offsetWidth; n.className = p.score > antes ? "sube" : "baja"; } f.style.setProperty("--n", (top ? p.score / top : 0).toFixed(3)); f.classList.toggle("va", top > 0 && p.score === top); f.classList.toggle("mira", (!p.in || Boolean(v.duelo && !v.duelo.includes(i))) && v.phase === "play"); });
}
let relojes = 0, musica = "";
function script(v, t) {
  marcador(v); const r = $("reloj"), corriendo = v?.phase === "play" && !ended && u === null && !ensayo && !sacri.activo(), own = v?.players[propio()], e = v ? t - v.at : 0, left = v ? Math.ceil((v.until - t) / 1000) : 0; r.hidden = !corriendo; if (!r.hidden) { pon(r.firstChild, String(Math.max(0, left))); r.classList.toggle("ya", left <= 10); }
  if (!v || ended || ensayo) return; if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  const META = T("¡Llena tu corral!", "Fill your pen!");
  if (v.phase === "intro") { const m = u - E.muestra, f = muestra.fase; if (m < 0) return say(""); if (m > MFIN) return say(META, T("El dorado vale 3", "The golden one is worth 3")); return f === 0 ? say(T("¡Agarra un pájaro!", "Grab a bird!"), "") : f === 1 ? say(T("¡Brinca y vuela a tu corral!", "Jump and glide to your pen!"), "") : f === 2 ? say(T("En tu corral vale 1 punto", "In your pen it's 1 point"), "") : f === 3 ? say(T("¡También te lo pueden robar!", "They can steal it too!"), "") : say(T("¡Quítaselo!", "Take it back!"), ""); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), ""); }
    if (al("ya", e, 0, 1200)) { big(T("¡A volar!", "Take flight!"), 1); audio.efecto("ya"); } const modo = left <= 20 || v.duelo ? "casi" : "juego"; if (musica !== modo) { audio.ponte((musica = modo)); if (modo === "casi" && !v.duelo && vivo) { big(T("¡20 segundos!", "20 seconds!"), 1.3); audio.efecto("alarma"); } }
    if (left <= 5 && left > 0 && left !== relojes) { relojes = left; audio.efecto("tic", left <= 3 ? 2 : 1); } if (v.duelo && al("duelo", 1, 0, 9e9)) { big(T("¡Empate!", "It's a tie!"), 1.4); audio.efecto("alarma"); }
    if (v.duelo) { const mio2 = v.duelo.includes(propio()); return say(T("¡Quien traiga el dorado gana!", "Bring home the golden bird to win!"), own ? (mio2 ? T("Está en la cima", "It's at the top") : T("Tú miras este desempate", "You're watching this tiebreak")) : v.duelo.map(arroba).join(" · ")); }
    if (own && !own.in) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), T("Regresas en unos segundos", "You're back in a few seconds")); if (!own && vistas) return performance.now() < cuento.hasta ? say(cuento.a, "") : say(META, T("El dorado vale 3", "The golden one is worth 3")); if (!own && ojo >= 0 && e > 3500) return say(arroba(ojo), lente.por === "gana" ? T("Va ganando", "In the lead") : lente.por === "empate" ? T("Van empatados", "It's tied") : ""); if (!own) return say(META, T("El dorado vale 3", "The golden one is worth 3")); if (e > 16000 && !dorado) return say("");
    if (own.b >= 0) return e < 30000 ? say(own.aire ? T("¡Vuela a tu corral!", "Glide to your pen!") : T("Llévalo a tu corral", "Bring it to your pen"), own.aire ? "" : T("Brinca de lo alto para volar", "Jump off a high place to glide")) : say(""); if (dorado) return say(T("¡Hay un dorado! Vale 3", "Golden bird out! Worth 3"), ""); return say(T("¡Agarra un pájaro!", "Grab a bird!"), META);
  }
  if (v.phase === "fin") { const w = v.gana; if (al("fin", e, 0)) { musica = ""; audio.ponte("nada"); audio.efecto("fin"); big(w < 0 ? T("¡Se acabó!", "It's over!") : w === propio() ? T("¡Ganaste!", "You won!") : T(`¡${arroba(w)} ganó!`, `${arroba(w)} wins!`), 2.2); if (w >= 0) for (let k = 0; k < 4; k++) setTimeout(() => brillos(guys[w].root.position.clone().add(V(0, 1.8, 0)), 22, CONFETI, { up: 5, spread: 2.6, size: 0.36, life: 1.3 }), k * 380); } return say(w < 0 ? T("Nadie jugó", "Nobody played") : T(`Juntó ${pajs(v.players[w].score)}`, `Got ${pajs(v.players[w].score)}`), ""); }
}
/** Tu corral cuando traes pájaro, a cuál alcanzas y el botón. */
function guia(v, t, ms) {
  const i = me(), p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !ended && !paused() && REGLAS.juega(v, i) && u === null, libre = va && !REGLAS.aturdido(p, t), con = va && p.b >= 0; mio.visible = Boolean(con); if (con) { const c = nuestro(v, i); mio.position.set(c.x, 0.09, c.z); mio.scale.setScalar(1 + Math.sin(ms / 160) * 0.035); mio.material.opacity = 0.7 + Math.sin(ms / 160) * 0.25; }
  const id = libre && !con ? REGLAS.alcanza(v, i, t, -1, REGLAS.donde(v, i, t)) : -1, a = id >= 0 ? v.aves.find((q) => q.id === id) : null, o = a && AV.get(id); objetivo.visible = Boolean(o); if (o) { objetivo.position.set(o.x, suelo(o.x, o.z) + 0.09, o.z); objetivo.scale.setScalar(1.1 + Math.sin(ms / 80) * 0.1); objetivo.material.color.set(a.m === 0 ? "#ffffff" : "#ff5a3c"); }
  if (v?.phase === "play" && !ensayo && t - v.at > 15000) $("teclas").hidden = true; const b = $("pega"), s = con ? T("Aventar", "Throw") : a?.m === 1 ? T("¡Quítaselo!", "Take it!") : a?.m === 3 ? T("¡Róbalo!", "Steal it!") : T("Agarrar", "Grab"); b.classList.toggle("ban", con); if (b.lastChild.textContent !== s) { pon(b.lastChild, s); b.setAttribute("aria-label", s); } b.classList.toggle("ya", Boolean(a) && REGLAS.puede(v, i, t)); b.classList.toggle("no", !libre);
  audio.viento(con && p.aire ? 1 : 0);
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = practican(t); while (ensayo && (w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") { practica(); break; } } if (hubo && ensayo) deLaSala(copia(REGLAS.view(ensayo))); }
  const t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); sigue(playing() ? v : null); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m, v.giro) : null, [w, h] = mv ? [mv, m] : [v, t]; script(v, t); reune(room.pausedAt ? 0 : dt);
  if (v && !paused()) { if (!ended) { novedades(w, h, mv ? "m" : ""); gente(w, h, ms, dt, Boolean(mv)); pajaros(w, h, ms, dt); } else { guys.forEach((g) => g.update(dt)); fiesta(v, ms); } }
  else if (!v) { guys.forEach((g, i) => { const c = REGLAS.casa({ players: guys, giro: 0 }, i), l = Math.hypot(c.x, c.z), k = (l - 3.4) / l; g.root.scale.setScalar(SIZE * grande()); g.root.position.set(c.x * k, 0, c.z * k); g.root.rotation.y = Math.atan2(-c.x, -c.z); g.anima("idle"); g.update(dt); vacia(g); }); mundo.pajaros([], []); }
  anfitrion(v, t, ms, dt * (room.pausedAt ? 0.3 : 1)); frameCamera(dt, v, t); guia(v, t, ms); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); if (vistas) dos.pinta(stage, dt, vistas.map((w) => ({ box: w.box, pon: () => pega(w) }))); else stage.pintar(dt); vivo = true;
}
/** En el podio: quien ganó con un dorado en su nido y unos pájaros celebrando. */
function fiesta(v, ms) {
  const g = guys[campeon]; if (!g?.podio) return; nidoV.copy(LUGAR); g.root.updateMatrixWorld(true); g.root.localToWorld(nidoV); const O = ISLOTE, l = [{ x: nidoV.x, y: nidoV.y - 0.2, z: nidoV.z, giro: 0, oro: true, alas: Math.sin(ms / 70) * 0.7, patas: null, sinSombra: true }]; for (const [x, z, f] of [[-3.3, 1.6, 0], [3.3, 1.7, 1], [-2.7, 2.9, 2], [2.6, 3, 3]]) l.push({ x: O.x + x, y: 0, z: O.z + z, giro: -x * 0.2, brinco: Math.abs(Math.sin(ms / 190 + f)) * 0.3, alas: Math.sin(ms / 60 + f) * 0.8, patas: null, color: color(campeon) }); void v; mundo.pajaros(l, []);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() {
  mundo.llena(); mundo.islote.visible = true; estrella(0, V(0, 1, 0), 0); for (const g of guys) { g.root.visible = false; g.aro.visible = true; } cricket.root.visible = false; mio.visible = objetivo.visible = true; stage.encuadre({ at: V(), width: 60, height: 60, dist: 74 }, { top: 0, bottom: 0, left: 0, right: 0 }); camera.position.set(0, 60, 44); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); stage.renderer.render(scene, camera); // la sombra de la isla, sin gente
  await stage.calienta(crew, [cricket, ...guys], mundo.DIBUJOS); mundo.limpia(); mundo.pajaros([], []); mundo.islote.visible = false; ESTRELLAS[0].visible = false; cricket.root.visible = true; for (const g of guys) { vacia(g); g.root.visible = true; } mio.visible = objetivo.visible = false; view = null; camara.lista = false;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(",").slice(0, REGLAS.MAX), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => {
    if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (sacri.prueba(R, s, t) || any) send();
    solos(s, t, entraJ);
  }, 16);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); await Promise.race([Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), new Promise((f) => setTimeout(f, 4000))]).catch(() => {}); progress(75);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([cricket, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, hora: () => now(), get guys() { return guys; }, stage, project, R, camara, AV, muestra, get mundo() { return mundo; }, get view() { return view; }, get cricket() { return cricket; }, get u() { return u; }, set ritmo(k) { hora(); ritmo = k; } };
