// «La subida de Katakuri»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en katakuri-reglas.js; la torre y sus trampas, en katakuri-mapa.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&rondas=2][&vidas=3][&lag=160][&bucle=1][&ya=1][&espera=1][&mal=0][&lado=1][&sigue=2|arriba][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres)
// Quien juega corre en 3D con la cámara atrás, que sola va siguiendo el camino. OBS, quien solo mira y quien ya terminó su ronda van atrás de quien va adelante (motor/sigue.js) o ven toda la torre, según lo que escoja el dueño.
// En computadora la cámara va más lejos y el ratón la mueve (clic para atraparlo; luego izquierdo = brincar, derecho = agarrar); si lo dejas quieto, regresa sola al camino. Quien no usa ratón juega igual que siempre.
// Palanca (o WASD / flechas) y dos botones: Brincar (Espacio; otra vez en el aire = clavado) y Agarrar (K), que el dueño puede apagar (`&mal=0` en la prueba). En el teléfono, toda la mitad derecha brinca.
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso lo tuyo se ve al instante.
import * as THREE from "three";
import * as REGLAS from "./katakuri-reglas.js";
import * as MAPA from "./katakuri-mapa.js";
import * as audio from "./katakuri-audio.js";
import { crearBot, crearBots } from "./katakuri-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { avisoMalo, botonMalo, renglonMalo } from "../motor/maldad.js";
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
import { crearMuestra, MFIN, PARTES } from "./katakuri-muestra.js";
import { crearMundo, ISLOTE, MERIENDA } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
const { suelo, L, TOTAL, CIMA, enMeta: META } = MAPA, ORD = (n) => (EN ? `${n}${["th", "st", "nd", "rd"][n] ?? "th"}` : `${n}.º`), CONFETI = ["#ffc53a", "#ffffff", "#6ad8ff", "#e23b32", "#ffe89a"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62, { hacia, vivo: esta } = REGLAS, GRANDE = 0.95;
let mundo, crew, katakuri, guys = [], podio = [], shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], tags2 = [], fichas = [], cuentas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `ensayo` = la práctica mientras esperas. */
let base = null, eco = null, mios = [], qn = 0, ensayo = null; const dichos = new Set();
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, maldad = () => Boolean(room?.view?.maldad ?? room?.maldad), propio = () => (SOLO || MIRA ? -1 : me());
/** Atrás de quién va la cámara: tú mientras corres; en OBS, para quien mira y cuando ya terminaste tu ronda, quien va adelante (−1 = toda la torre). */
const lente = crearSigue(), dos = crearDirector(); let ojo = -1, mia2 = false, vistas = null, hueco = null; /** El stream con dos cámaras: `vistas` = lo que ve cada mitad · `hueco` = la mitad que se está viendo (null = toda la pantalla). */ const VW = () => hueco?.w ?? innerWidth, VH = () => hueco?.h ?? innerHeight; const quien = () => (mia2 ? me() : ojo);
function sigue(v, t) {
  const p = v && me() >= 0 && !MIRA ? v.players[me()] : null; mia2 = Boolean(p) && !ended && (Boolean(ensayo) || (v.phase === "play" && !p.ve && p.in && (p.out === null || p.re || t - p.out < 1500))); if (mia2) return void (ojo = -1);
  if (!v || ended || ensayo || u !== null || v.phase !== "play") return void (ojo = -1); if (sacri.activo() || v.corte || dobles(v, t)) return; const a = v.players[ojo]; if (a && !esta(a) && a.in && t - a.out < 1400) return; // un momento más con quien acaba de llegar (o de caer)
  const va = lente.elige(REGLAS.carrera(v).flatMap((i, k) => (REGLAS.juega(v, i) ? [{ i, puntos: -k }] : [])), room.seats, (i) => REGLAS.juega(v, i)); if (va !== ojo) { ojo = va; camara.lista = false; view = null; }
}
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
function cuenta(t) {
  if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); return eco;
}
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };

// ---------- La gente: conejos mink como Carrot, cada quien con su color ----------
const ROPA = TRAJES.conejo.ropa, aroG = new THREE.RingGeometry(0.42, 0.53, 40).rotateX(-PI / 2);
function muneco(g, i) {
  const m = new THREE.Mesh(aroG, new THREE.MeshBasicMaterial({ color: color(i), transparent: true, depthWrite: false })); m.renderOrder = 2; m.visible = false; scene.add(m); g.root.scale.setScalar(SIZE); scene.add(g.root);
  return Object.assign(g, { i, aro: m, giro: 0, puff: 0, lejos: true, incl: 0, fuera: false, base: V() });
}
const vacia = (g) => { g.aro.visible = false; }, prende = (g, on) => { for (const o of g.root.children) o.visible = on; };
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root, g.aro); for (const id of ["tags", "marca", "puntos"]) $(id).replaceChildren(); guys = []; tags = []; tags2 = []; fichas = []; cuentas = []; ensayo = null; $("marca").className = `m${room.seats.length}`;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: ROPA, traje: s.traje }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t); if (me() < 0) { const a = t.cloneNode(true); a.hidden = true; $("tags").append(a); tags2.push(a); }
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("i"), el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
    const q = el("b", { className: own ? "me" : "" }); q.style.setProperty("--c", c); $("puntos").append(q); cuentas.push(q);
  });
}
function arma() { if (mundo) return; mundo = crearMundo(stage); katakuri = crew.crear({ color: COLORES[0], ropa: TRAJES.katakuri.ropa }); katakuri.root.scale.setScalar(GRANDE); katakuri.root.position.set(MERIENDA.x, CIMA, MERIENDA.z); scene.add(katakuri.root); }

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("medio", eco?.phase === "play" && !/^\d$/.test(text)); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 14) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techoAlto() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techoAlto = () => (MIRA || innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine") ? 8 : $("marca").getBoundingClientRect().bottom);
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan en la ronda siguiente. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["esta ronda", "for this round"], regreso: () => T("Regresas en la siguiente ronda, con tus puntos", "You're back next round, points and all"), suelta: (i) => vacia(guys[i]), esconde: (i) => { vacia(guys[i]); guys[i].fuera = true; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error, maldad(), room.vidas]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T(`Corre hasta la mesa de la merienda antes de que te alcance la masa. Solo ganan puntos los primeros en llegar.${room.vidas === 1 ? "" : " Si te traga, regresas a la bandera de la mitad o a la salida."} Brinca otra vez en el aire para aventarte de clavado. Practica mientras empieza.`, `Race to the snack table before the mochi catches you. Only the first ones there score.${room.vidas === 1 ? "" : " If it gets you, you're back at the halfway flag or the start."} Jump again in mid-air to dive. Practice while you wait.`) })] : []), ...(maldad() ? [avisoMalo(T("Se vale agarrar: detén a alguien y jálalo para atrás", "Grabbing is allowed: hold someone back and yank them behind you"))] : []));
}
const pajs = (n) => T(`${n} ${n === 1 ? "punto" : "puntos"}`, `${n} ${n === 1 ? "point" : "points"}`);
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [pajs(p.score), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = n > 1 && rank[1].score === won.score;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: won.score ? T("Ganó el desempate", "Won the tiebreaker") : T("Esta vez nadie corrió", "Nobody ran this time") })] : []), list, ...renglonMalo({ T, view: room.view, arroba, hizo: (n, s) => T(`${s ? "agarraron" : "agarró"} a los demás ${n} ${n === 1 ? "vez" : "veces"}`, `grabbed the others ${n} ${n === 1 ? "time" : "times"}`) }), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big", "subida"]) $(id).hidden = true; sueltaRaton(); malo.muestra(false); $("borde").style.opacity = 0; $("panel").hidden = false; said = ""; entra.destello("#fff3c4", 0.7); view = null; mundo.limpia(); mundo.islote.visible = true; for (const e of ESTRELLAS) e.visible = false;
  const O = ISLOTE, atras = n - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.2), largo = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.2 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.6 : 0; /* nadie queda justo detrás de quien ganó */ if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(largo, 2, 1.3).translate(centro, 1, -2.3), mundo.toon("#e9b266"), 0.035); mundo.pon(d, new THREE.BoxGeometry(largo + 0.12, 0.16, 1.42).translate(centro, 1.98, -2.3), mundo.toon("#fffaf0"), 0.02); mundo.pon(d, new THREE.BoxGeometry(largo + 0.04, 0.2, 1.34).translate(centro, 1, -2.3), mundo.toon("#d8372a")); d.position.copy(O); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], c = color(p.seat), alto = k < 3 ? [1.25, 0.8, 0.5][k] : 2.06, x = k < 3 ? [0, -1.75, 1.75][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2; if (k < 3) { const d = new THREE.Group(); mundo.pon(d, new THREE.CylinderGeometry(0.66, 0.72, alto, 32).translate(0, alto / 2, 0), mundo.toon(c), 0.03); for (const y of [0.1, alto - 0.04]) mundo.pon(d, new THREE.CylinderGeometry(0.74, 0.74, 0.09, 32).translate(0, y, 0), mundo.toon("#fffaf0"), 0.02); d.position.set(O.x + x, 0, O.z + z); scene.add(d); podio.push(d); }
    vacia(g); prende(g, true); g.podio = V(O.x + x, alto, O.z + z); g.sube = n > 6 && (k === 5 || k === 6); g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(SIZE); g.root.rotation.set(0, k < 3 ? [0, 0.25, -0.25][k] : 0, 0); tags[p.seat].classList.remove("out"); if (k > 2) tags[p.seat].classList.add("mini"); g.anima(k === 0 ? "cheer" : k < 3 ? "wave" : k === n - 1 ? "sit" : "idle"); g.cara(k === 0 ? "happy" : k === n - 1 ? "cry" : "open");
  });
  campeon = won.seat; audio.ponte("calma"); audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, 3.2, O.z + 1.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
let campeon = -1;

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; arma(); const antesK = seats.key; seats(); if (vivo && antesK !== seats.key) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone(), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = v.phase; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; base = eco = null; dichos.clear(); suena.clear(); camara.lista = false; for (const g of guys) { g.lejos = true; g.root.visible = true; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; tags.forEach((t) => t.classList.remove("out")); if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); for (const g of guys) g.lejos = true; }
  if (v.phase === "play") { suena.clear(); dichos.clear(); mundo.limpia(); camara.lista = false; for (const g of guys) g.lejos = true; } if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Lo que acaba de pasar: se ve y se oye una vez. */
const GOLPES = { puno: ["¡Puñetazo!", "Punched!"], bola: ["¡Te arrolló!", "Run over!"], torre: ["¡Donazo!", "Donut hit!"], martillo: ["¡Martillazo!", "Hammered!"], colgante: ["¡Bolazo!", "Wrecked!"], choque: ["¡Te llevó rodando!", "Bowled over!"] };
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : quien(), pos = (i) => guys[i].root.position;
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key)) continue; dichos.add(key); if (!vivo || t - h.t > 1100) continue; const mia = h.i === yo, soy = h.i === me() && !MIRA, cerca = yo < 0 ? 0.55 : h.x === undefined ? 0.4 : clamp(1.1 - Math.hypot(h.x - pos(yo).x, h.z - pos(yo).z) / 14, 0, 0.6), k = mia ? 1 : cerca, at = h.x === undefined ? null : V(h.x, h.y, h.z), g = guys[h.i];
    if (h.h === "salta") { audio.efecto("salta", k * 0.8); mundo.humo(at.clone().setY(h.y + 0.08), 2, { size: 0.36, up: 0.3, spread: 1, vida: 0.3 }); }
    if (h.h === "pisa" && h.n > 0.5) { audio.efecto("pisa", k * clamp(h.n / 3, 0.3, 1)); g.plano = performance.now(); mundo.humo(at.clone().setY(h.y + 0.08), h.n > 2 ? 5 : 2, { size: 0.42, spread: 1.2, vida: 0.34 }); if (h.n > 3) { mundo.onda(at, { r: 1.2, vida: 0.32 }); if (mia) shake = Math.max(shake, 0.45); } }
    if (h.h === "bota") { audio.efecto("bota", k); mundo.bota(h.x, h.z); mundo.onda(at.clone().setY(h.y + 0.3), { r: 1.7, vida: 0.4, color: "#ffc93c" }); if (soy) navigator.vibrate?.(30); if (mia) pop(T("¡Boing!", "Boing!"), at.clone().setY(h.y + 1.6), "yo"); }
    if (h.h === "pega") { audio.efecto(h.k === "puno" ? "puno" : "pega", k); mundo.dibujo("pega", at.clone().setY(h.y + 0.6), { de: 0.6, a: 2, vida: 0.26 }); brillos(at.clone().setY(h.y + 0.7), 8, ["#ffd23a", "#ffffff"], { up: 3, spread: 2.4, size: 0.3, life: 0.5 }); g.cara("ouch", 0.9); if (mia) { shake = Math.max(shake, 1); pop(T(...GOLPES[h.k]), at.clone().setY(h.y + 1.9), "malo chico2"); } if (soy) navigator.vibrate?.([70, 40, 90]); }
    if (h.h === "topa") { audio.efecto("bota", k * 0.6); mundo.bota(h.x, h.z); if (mia) pop(T("¡Boing!", "Boing!"), at.clone().setY(h.y + 1.6), "chico2"); }
    if (h.h === "clava") { audio.efecto("clava", k); if (soy) navigator.vibrate?.(15); }
    if (h.h === "falla" && (mia || cerca > 0.3)) audio.efecto("falla", k * 0.7);
    if (h.h === "agarra" || h.h === "jala") { const j = h.h === "jala"; if (yo < 0 && h.j >= 0) relata(j ? T(`¡${arroba(h.i)} jaló a ${arroba(h.j)} para atrás!`, `${arroba(h.i)} yanked ${arroba(h.j)} back!`) : T(`¡${arroba(h.i)} agarró a ${arroba(h.j)}!`, `${arroba(h.i)} grabbed ${arroba(h.j)}!`)); const el1 = h.j === yo, kk = mia || el1 ? 1 : cerca; audio.efecto(h.h, kk); if (j) { mundo.humo(at.clone().setY(h.y + 0.3), 4, { size: 0.5, spread: 1.6, vida: 0.35 }); mundo.dibujo("enojo", at.clone().setY(h.y + 1.5), { de: 0.2, a: 0.5, vida: 0.7, giro: 0.1 }); } if (el1 && !j) pop(h.j === me() && !MIRA ? T(`¡${arroba(h.i)} te agarró!`, `${arroba(h.i)} grabbed you!`) : T(`¡${arroba(h.i)} agarró a ${arroba(h.j)}!`, `${arroba(h.i)} grabbed ${arroba(h.j)}!`), at.clone().setY(h.y + 1.9), "malo chico2"); if (mia && j) pop(T("¡Para atrás!", "Get back!"), at.clone().setY(h.y + 1.7), "yo chico2"); if (!MIRA && (h.i === me() || h.j === me())) navigator.vibrate?.(j ? [40, 30, 60] : 35); }
    if (h.h === "traga") { const y = Math.max(h.y, mundo.mar), q = V(h.x, y + 0.1, h.z); audio.efecto("traga", mia ? 1 : Math.max(0.35, k)); mundo.humo(q, 12, { tipo: "gota", size: 0.5, up: 4.2, spread: 2.2, vida: 0.8, cae: 9 }); mundo.onda(q, { r: 2.4, vida: 0.7, color: "#fff1d8" }); mundo.onda(q, { r: 1.5, vida: 0.5, color: "#c99558" }); if (soy) { navigator.vibrate?.([120, 50, 160]); shake = 1; big(h.n === undefined ? T("¡Te tragó la masa!", "The mochi got you!") : h.n < 0 ? T("¡Otra vez!", "Again!") : h.n === 1 ? T("¡Te queda 1 vida!", "1 life left!") : T(`¡Te quedan ${h.n} vidas!`, `${h.n} lives left!`), 1.6, true); } else avisa(T(`¡La masa se tragó a ${arroba(h.i)}!`, `The mochi got ${arroba(h.i)}!`), 1.2, false); }
    if (h.h === "vuelve") { g.lejos = true; if (mia) { camara.lista = false; view = null; corte(); } audio.efecto("entra", mia ? 1 : k * 0.6); mundo.onda(at, { r: 1.5, vida: 0.5, color: "#ffe89a" }); mundo.humo(at.clone().setY(h.y + 0.2), 6, { size: 0.6, spread: 1.6, vida: 0.4 }); if (soy) { navigator.vibrate?.(40); if (!ensayo) big(T("¡Corre!", "Run!"), 0.8); } }
    if (h.h === "mitad") { audio.efecto("bandera", mia ? 1 : k * 0.5); brillos(V(h.x, h.y + 2, h.z), mia ? 22 : 10, CONFETI, { up: 4.5, spread: 2.4, size: 0.34, life: 1 }); if (soy) { navigator.vibrate?.([25, 30, 45]); big(T("¡Bandera!", "Checkpoint!"), 1.1); } }
    if (h.h === "llega") { audio.efecto(h.n ? "llega" : "entra", soy ? 1 : 0.7); for (const s of [-1, 1]) brillos(V(META(0.9, s * 2).x, CIMA + 2, META(0.9).z), 20, CONFETI, { up: 5, spread: 2.6, size: 0.36, life: 1.1 }); if (soy) { navigator.vibrate?.([30, 40, 30, 40, 80]); big(v.duelo ? T("¡Llegaste!", "You made it!") : h.n ? T(`¡${ORD(h.k)}! +${h.n}`, `${ORD(h.k)}! +${h.n}`) : T(`Llegaste en ${ORD(h.k)}`, `You came ${ORD(h.k)}`), 1.5); } else avisa(v.duelo ? T(`¡${arroba(h.i)} llegó!`, `${arroba(h.i)} made it!`) : h.k === 1 ? T(`¡${arroba(h.i)} llegó primero!`, `${arroba(h.i)} is first!`) : `${ORD(h.k)} ${arroba(h.i)}`, 1.2, false); }
  }
}
let ultimoAviso = -9e9; const avisa = (text, secs, malo) => { const ms = performance.now(); if (ms - ultimoAviso < 900) return; ultimoAviso = ms; big(text, secs, malo); };

// ---------- Correr y el botón ----------
let rumboD = -1, brincaYa = 0, mandado = 0;
function manda(t, g, v = null) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g: 1 } : {}), ...(v === null ? {} : { a: 1, ...(v >= 0 ? { v } : {}) }) }; mandado = performance.now(); if (ensayo) { REGLAS.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(REGLAS.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: manda lo que cambió. El brinco sale luego luego. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || v.corte || !REGLAS.juega(v, me()) || ended) { brincaYa = 0; rumbea(); return; } const ms = performance.now(); rumbea();
  if (brincaYa) { const va = ms - brincaYa < 300; brincaYa = 0; if (va) return manda(t, true); } if (v.maldad && malo.pide() && REGLAS.puede(v, me(), t)) { malo.hecho(); return manda(t, false, REGLAS.apunta(v, me(), t)); } if (rumboD !== p.d && ms - mandado > (rumboD < 0 || p.d < 0 ? 25 : 70)) manda(t, false);
}
const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: la torre sin masa, con los que ya están (corren solos). */
let bots = null;
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = room.seats.length; ensayo = REGLAS.create(n, (Math.random() * 2 ** 32) >>> 0, t, { level: 1, maldad: maldad(), vidas: room.vidas === 1 ? 1 : 0 }); ensayo.libreMasa = true; REGLAS.advance(ensayo, t); bots = ensayo.players.map((_, j) => (j === me() ? null : crearBot(j, 0.35))); olvida(); deLaSala(copia(REGLAS.view(ensayo)));
}
function practican(t) { const v = eco; let hubo = false; if (!v || v.phase !== "play") return false; const p = v.players[me()]; if (p?.out !== null && !p.re && t - p.out > 1500) { practica(); return false; } bots.forEach((b, i) => { const d = b?.(v, t); if (d) hubo = REGLAS.move(ensayo, i, { q: ensayo.players[i].q + 1, t, ...d }, t) || hubo; }); return hubo; }
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Set();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
const malo = botonMalo({ T, texto: ["Agarrar", "Grab"], tecla: "K", teclas: ["KeyK", "KeyQ", "ShiftLeft", "ShiftRight"], toca: (e) => { audio.abrir(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); } }, sirve: () => me() >= 0 && !ended });
/** El ratón (solo en computadora): cuánto movió la cámara (`lado`, `alto`) y cuándo fue la última vez. */
const raton = { lado: 0, alto: 0, t: -9e9, no: false }, atrapado = () => Boolean(document.pointerLockElement), sueltaRaton = () => { if (atrapado()) document.exitPointerLock(); };
function controles() { const va = propio() >= 0 && !ended && u === null; $("pad").hidden = !va; malo.muestra(va && maldad()); $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr · <kbd>Espacio</kbd> brincar (dos veces: clavado)", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run · <kbd>Space</kbd> jump (twice: dive)") + (maldad() ? T(" · <kbd>K</kbd> o <kbd>clic derecho</kbd> agarrar", " · <kbd>K</kbd> or <kbd>right click</kbd> grab") : "") + `<span id="usa">${T("Haz clic para mover la cámara con el ratón", "Click to look around with the mouse")}</span><span id="esc">${T("<kbd>Esc</kbd> suelta el ratón", "<kbd>Esc</kbd> frees the mouse")}</span>`; if (va && !palo.puesta) palo.reposo(); }
/** Hacia dónde apunta el dedo o las teclas, visto desde la cámara. */
function rumbea() {
  let r = 0, f = 0; if (palo.puesta) { if (Math.hypot(palo.dx, palo.dy) >= 9) { r = palo.dx; f = -palo.dy; } } else { const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0); r = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"); f = h("KeyW", "ArrowUp") - h("KeyS", "ArrowDown"); }
  if (!r && !f) return void (rumboD = -1); const c = Math.cos(camara.yaw + raton.lado), s = Math.sin(camara.yaw + raton.lado), d = REGLAS.rumbo(c * f - s * r, s * f + c * r); rumboD = d;
}
const golpea = (on) => { $("pega").classList.toggle("on", on); if (on) brincaYa = performance.now(); };
/** Ya no hay dedos en la pantalla: el botón no puede seguir apretado. */
function sinDedos() { if (deDedo.size) golpea(false); deDedo.clear(); }
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos,#malo")) return; audio.abrir(); if (e.pointerType === "mouse" && atrapado()) return; e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); }
  window.focus(); if (e.isPrimary) { sinDedos(); palo.suelta(); } if (me() < 0 || ended) return;
  if (e.pointerType === "mouse" && !e.target.closest?.("#pega")) { if (!raton.no && propio() >= 0 && u === null) { const q = document.body.requestPointerLock?.(); q?.catch?.(() => (raton.no = true)); return; } } // el primer clic atrapa el ratón; si el navegador no deja, brinca como antes
  if (e.target.closest?.("#pega") || e.pointerType === "mouse" || e.clientX > innerWidth * 0.55) { deDedo.add(e.pointerId); return golpea(true); } palo.abajo(e);
}, { passive: false });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { if (deDedo.delete(e.pointerId)) golpea(false); });
addEventListener("pointermove", (e) => { if (!atrapado() || e.pointerType !== "mouse") return; raton.t = performance.now(); raton.lado += e.movementX * 0.0026; if (Math.abs(raton.lado) > PI) raton.lado -= Math.sign(raton.lado) * TAU; raton.alto = clamp(raton.alto + e.movementY * 0.0022, -0.38, 0.62); }, { passive: true });
addEventListener("mousedown", (e) => { if (!atrapado() || me() < 0 || ended) return; if (e.button === 2) malo.aprieta(); else if (!e.button) golpea(true); }); addEventListener("mouseup", (e) => { if (!atrapado()) return; if (e.button === 2) malo.deja(); else if (!e.button) golpea(false); });
document.addEventListener("pointerlockchange", () => { document.body.classList.toggle("raton", atrapado()); if (!atrapado()) { golpea(false); malo.deja(); } });
const GOLPE = new Set(["Space", "KeyJ", "Enter", "KeyE"]);
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey) return; const a = GOLPE.has(e.code), m = /^(Key[WASD]|Arrow)/.test(e.code); if (!a && !m) return; if (e.target.closest?.("#sonidos,#sacri,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (a) golpea(true); else { teclas.add(e.code); rumbea(); } });
addEventListener("keyup", (e) => { if (GOLPE.has(e.code)) golpea(false); if (teclas.delete(e.code)) rumbea(); });
addEventListener("blur", () => { teclas.clear(); rumbea(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); sinDedos(); palo.suelta(); brincaYa = 0; rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): la torre con el nombre · Katakuri y su merienda · una jugada de muestra y 3, 2, 1. */
const E = { katakuri: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.katakuri }, entra = crearEntrada(), muestra = crearMuestra(); let u = null;
/** Cuando lo descubren y cuando se enoja (ms de su toma). */
const LOVEN = 1650, SEENOJA = 2500;
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.katakuri - 80, chico: T("La subida de", "The climb of"), grande: "Katakuri" }, fichas: [{ de: E.katakuri + 120, a: E.katakuri + LOVEN - 60, chico: T("Comandante de los dulces", "Sweet Commander"), grande: "Charlotte Katakuri" }] });
  if (entra.pasa("torre", u, 150)) audio.efecto("llega", 0.6); if (entra.pasa("kata", u, E.katakuri)) entra.destello("#fff6e2", 0.45); for (let k = 0; k < 3; k++) if (entra.pasa(`come${k}`, u, E.katakuri + 350 + k * 400)) audio.efecto("come");
  if (entra.pasa("loven", u, E.katakuri + LOVEN)) audio.efecto("susto"); if (entra.pasa("enojo", u, E.katakuri + SEENOJA)) { audio.efecto("enojo"); shake = 1.1; entra.destello("#ffb48a", 0.5); const p = katakuri.root.position; mundo.dibujo("enojo", V(p.x - 0.5, p.y + 2.1, p.z + 0.75), { de: 0.3, a: 0.62, vida: 1.8, giro: 0.1 }); for (let k = 0; k < 14; k++) mundo.humo(V(p.x + Math.cos(k) * 1.1, p.y + 0.1, p.z + Math.sin(k) * 1.1), 1, { size: 0.8, up: 0.6, spread: 2.2, vida: 0.7 }); }
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.7); dichos.clear(); for (const g of guys) g.lejos = true; muestra.reinicia(); view = null; mundo.limpia(); }
  PARTES.slice(1).forEach((de, k) => { if (entra.pasa(`parte${k}`, u, E.muestra + de)) { entra.destello("#ffffff", 0.5); for (const g of guys) g.lejos = true; view = null; } });
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); for (const g of guys) g.lejos = true; mundo.limpia(); view = null; camara.lista = false; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2000 + k * 660)) { big(String(3 - k), 0.62); audio.efecto("cuenta"); }
}
/** Con toda la torre a la vista, la gente va más grande para que se distinga. */
const tras = () => quien() >= 0 && !ended, enMeta = (v, t) => Boolean(v) && (v.phase === "fin" || (v.phase === "play" && Boolean(v.corte) && t > v.quieta + 900)), grande = () => (ended || tras() || u !== null || sacri.activo() || junto2 ? 1 : 2);
let junto2 = false;

// ---------- La gente en cada cuadro ----------
const ESTRELLAS = [];
function estrella(k, pos, a, f = 1) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.renderOrder = 10; scene.add(s); } s.scale.setScalar(0.24 * f); s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.54 * f, pos.y + 1.4 * f + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.36 * f); }
/** Dónde festejan al terminar: quien ganó adelante y los demás a los lados. */
const FOTO = [[7.75, 0], [7.1, -1.5], [7.1, 1.5], [6.6, -2.8], [6.6, 2.8], [5.1, -2.1], [5.1, 2.1], [4.4, 3.1]];
function gente(v, t, ms, dt, esMuestra) {
  let mareos = 0; const yo = esMuestra ? -1 : propio(), jugando = v.phase === "play", talla = grande(), meta = !esMuestra && (enMeta(v, t) || festeja(v)), sombras = [], S = SIZE * talla; let otros = 0;
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo, b = g.base; vacia(g); if (!p.in && v.sac && (v.sac.a === i || v.sac.b === i)) return; // lo mueve (o ya se lo llevó) el sacrificio
    const hundido = p.fin === "masa" && p.out !== null ? (t - p.out) / 1100 : -1; g.root.visible = p.in && !(u !== null && u >= E.katakuri && u < E.muestra) && !(hundido > 1 && v.phase !== "fin"); if (p.in && g.fuera) { g.fuera = false; g.lejos = true; } if (!g.root.visible) { g.lejos = true; return; } g.root.scale.setScalar(S);
    let at = REGLAS.donde(v, i, t), h = hacia(at.f), giro = Math.atan2(h.x, h.z); if (v.phase === "fin") { const k = i === v.gana ? 0 : ++otros, q = META(...(FOTO[k] ?? FOTO[7])); at = { ...at, x: q.x, y: CIMA, z: q.z, aire: 0, d: -1 }; }
    const d = Math.hypot(at.x - b.x, at.z - b.z), corr = 1 - Math.exp(-dt * (own ? 34 : 17)); if (g.lejos || d > 4.5) { b.set(at.x, at.y, at.z); g.lejos = false; g.giro = giro; g.rueda = 0; } else { b.x += (at.x - b.x) * corr; b.z += (at.z - b.z) * corr; b.y += (at.y - b.y) * (1 - Math.exp(-dt * (at.aire ? 34 : 24))); }
    const aire = Boolean(at.aire) && jugando, rueda = jugando && p.out === null && REGLAS.rodando(p, t), panza = jugando && p.out === null && !rueda && (p.cl || t < p.pa), jalado = jugando && p.out === null && !rueda && t < p.ja, preso = jugando && p.out === null && p.de >= 0, carga = jugando && p.out === null && p.ag >= 0, vel = Math.hypot(p.vx, p.vz), anda = jugando && at.d >= 0 && p.out === null && !paused() && !rueda && !panza && !jalado, patina = jugando && !aire && p.out === null && !anda && !rueda && !panza && vel > 1.6; let anim = "idle", cara = "open", incl = 0;
    if (v.phase === "fin") { const gana = i === v.gana; anim = gana ? "dance" : "idle"; cara = gana ? "happy" : "cry"; giro = PI; }
    else if (hundido >= 0) { anim = "panic"; cara = "cry"; b.y = mundo.mar - 0.15 - Math.max(0, hundido) ** 1.5 * 1.3; giro = g.giro + dt * 3; }
    else if (p.fin === "meta" || p.ve) { anim = p.ve ? "wave" : p.gano || !jugando ? "cheer" : "wave"; cara = "happy"; giro = meta ? PI : 0; }
    else if (p.fin === "corte") { anim = "sit"; cara = "cry"; }
    else if (rueda) { anim = "sit"; cara = "ouch"; } else if (panza) { anim = "stand"; cara = p.cl ? "happy" : "ouch"; incl = p.cl ? 1.25 : 1.5; } else if (jalado || preso) { anim = "panic"; cara = "ouch"; incl = jalado ? -0.5 : -0.12; } else if (aire) { anim = "stand"; cara = p.vy > 9.5 ? "happy" : at.vy < -10 ? "ouch" : "open"; } else if (patina) { anim = "stand"; incl = -0.16; cara = "ouch"; }
    else if (anda) { anim = "run"; incl = 0.13; if (ms > g.puff) { g.puff = ms + 180; mundo.humo(V(b.x - h.x * 0.25, b.y + 0.05, b.z - h.z * 0.25), 1, { size: 0.28 * talla, up: 0.4, spread: 0.3, vida: 0.32, cerca: 0.06, alpha: 0.85, ...(MAPA.resbala(b.x, b.z) ? { tipo: "gota", size: 0.16 } : {}) }); } } else if (u !== null) anim = i % 2 ? "cheer" : "wave";
    g.giro = corre(g.giro, giro, Math.min(1, dt * (rueda ? 6 : 16))); g.incl = mix(g.incl, incl, 1 - Math.exp(-dt * (panza ? 22 : 12))); g.rueda = rueda ? (g.rueda ?? 0) + dt * 13 : 0; const ang = g.rueda + g.incl, c = rueda ? 0.55 * talla : panza ? 0.3 * talla : 0, ap = clamp((ms - (g.plano ?? -999)) / 190), alto = 1 + (aire && !rueda ? clamp(Math.abs(at.vy) / 14) * 0.1 : 0) - Math.sin(PI * ap) * (ap < 1 ? 0.16 : 0);
    g.root.position.set(b.x - Math.sin(g.giro) * Math.sin(ang) * c, b.y + c - Math.cos(ang) * c, b.z - Math.cos(g.giro) * Math.sin(ang) * c); g.root.rotation.set(ang, g.giro, 0, "YXZ"); g.root.scale.set(S / Math.sqrt(alto), S * alto, S / Math.sqrt(alto)); if (jugando && !esMuestra && p.out === null && t < p.inm && !rueda) g.root.visible = Math.sin(ms / 36) > -0.5;
    g.anima(anim); g.cara(cara); g.update(anda && !aire ? dt * 1.25 : dt);
    if (carga) { for (const q of ["upperL", "upperR"]) turn(g, q, X, -1.45); } if (panza) { turn(g, "upperL", Z, 2.7); turn(g, "upperR", Z, -2.7); } else if (aire && !rueda && !jalado) { const sube = at.vy > 0, br = sube ? 2.1 : 1.45 + Math.sin(ms / 45) * 0.18; turn(g, "upperL", Z, br); turn(g, "upperR", Z, -br); turn(g, "thighL", X, sube ? -0.75 : -0.3); turn(g, "thighR", X, sube ? 0.35 : 0.2); } if (patina) { turn(g, "upperL", Z, 1.3 + Math.sin(ms / 60) * 0.3); turn(g, "upperR", Z, -1.3 + Math.sin(ms / 60) * 0.3); }
    if (rueda) for (let q = 0; q < 3 && mareos < 24; q++) estrella(mareos++, b, ms / 260 + (q * TAU) / 3, talla);
    if (hundido >= 0) return; const y = suelo(b.x, b.z, b.y + 0.3); sombras.push({ x: b.x, y: b.y, z: b.z }); if (y === MAPA.NADA || y < mundo.mar) return; g.aro.visible = jugando || v.phase === "intro"; g.aro.position.set(b.x, y + 0.075, b.z); g.aro.rotation.z = mundo.cuesta(b.x, b.z); g.aro.scale.setScalar(talla * (1 + Math.max(0, b.y - y) * 0.06)); g.aro.material.opacity = own && aire ? 0.95 : 0.85;
  });
  sombras.push({ x: katakuri.root.position.x, y: CIMA, z: katakuri.root.position.z }); mundo.sombras(sombras); for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}
/** Alguien se sacrifica: todos aparecen juntos y de frente en el pastel de enfrente; al acabar, cada quien sigue donde iba. */
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.islote.visible = false; for (const g of guys) g.lejos = true; view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (esta(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; mundo.islote.visible = true; for (const e of ESTRELLAS) e.visible = false; mundo.sombras([]); mundo.ponMasa(-2.6, 0, 1); } const fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length, O = ISLOTE;
  rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i), f = Math.floor(n / fila), en = f ? rivales.length - fila : fila; vacia(g); g.root.visible = true; if (nueva) { g.root.scale.setScalar(SIZE); g.root.position.set(O.x + (n < 0 ? 0 : ((n % fila) - (en - 1) / 2) * 1.6), 0, O.z + (n < 0 ? 3.5 : -f * 1.7)); g.root.rotation.set(0, 0, 0); g.incl = 0; } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.update(dt); } });
}

// ---------- Katakuri ----------
let dona = null;
function anfitrion(v, t, ms, dt) {
  const g = katakuri, p = g.root.position; let anim = "idle", cara = "open", come = 0, amenaza = 0, giro = PI; const cab = () => p.clone().setY(p.y + 2.2); if (!dona) { dona = mundo.donaDeMano(); scene.add(dona); }
  if (u !== null && u >= E.katakuri && u < E.muestra) {
    const m = u - E.katakuri; if (m < LOVEN) { cara = "happy"; come = 1; giro = PI + 0.35; globo("k", T("Mmm… donas…", "Mmm… donuts…"), cab(), "grande"); } else if (m < SEENOJA) { cara = "ouch"; come = 0.55; giro = PI; p.y = CIMA + Math.max(0, Math.sin(((m - LOVEN) / 260) * PI)) * (m - LOVEN < 260 ? 0.3 : 0); globo("k", T("¡¿Me vieron comer?!", "You saw me eat?!"), cab(), "grande"); } else { p.y = CIMA; amenaza = suave((m - SEENOJA) / 180); anim = "stand"; globo("k", T("¡Nadie sale de aquí!", "Nobody leaves!"), cab(), "grande"); }
  } else if (enMeta(v, t) || festeja(v)) { anim = "idle"; cara = v.players.some((q) => q.fin === "meta") ? "ouch" : "happy"; if (v.phase !== "fin" && cara === "happy") anim = "dance"; } else { giro = 0; come = (ms / 1000) % 6 < 3.4 ? 1 : 0; cara = come ? "happy" : "open"; }
  g.root.visible = !ended; g.giro = corre(g.giro ?? giro, giro, Math.min(1, dt * 14)); g.root.rotation.y = g.giro; g.anima(anim); g.cara(cara); g.update(dt); if (come) { const q = come * (0.92 + Math.sin(ms / 105) * 0.08); turn(g, "upperR", X, -0.95 * q); turn(g, "upperR", Y, 0.5 * q); turn(g, "foreR", X, -1.5 * q); } if (amenaza) { turn(g, "upperR", Z, -1.15 * amenaza); turn(g, "upperR", X, -0.7 * amenaza); turn(g, "foreR", X, -0.35 * amenaza); }
  dona.visible = g.root.visible && come > 0; if (dona.visible) { g.root.updateMatrixWorld(true); const b = g.bones.handR ?? g.bones.foreR; b.getWorldPosition(dona.position); dona.position.y += g.bones.handR ? 0.05 : -0.02; dona.rotation.set(0.5, g.giro, 0.3); }
}

// ---------- Cámara ----------
let view = null, last = performance.now(), toma0 = ""; const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
/** En computadora, rejas y postes a menos de esto de la cámara se deshacen (mundo.js). */
const CERCA = 7.4;
/** La de atrás: va contigo y sola se acomoda al camino. `yaw` = hacia dónde ve (0 = este). */
const nueva = () => ({ yaw: 0, lista: false, pos: V(), ve: V(), fov: 60, alto: 0 }); let camara = nueva();
function detras(dt, v) {
  const c = camara, g = guys[quien()], pos = g.base, p = v.players[quien()], aire = Boolean(p.aire), alta = VH() > VW(), ms = performance.now(), s = clamp(MAPA.avance(pos.x, pos.z), 0, TOTAL + 2), a = MAPA.punto(s + 1), b = MAPA.punto(s + 3.4), H = Math.atan2(a.dz + b.dz, a.dx + b.dx);
  c.yaw = c.lista ? corre(c.yaw, H, 1 - Math.exp(-dt * 3.6)) : H; c.alto = c.lista ? mix(c.alto, pos.y, 1 - Math.exp(-dt * (aire ? (pos.y < c.alto - 1.5 ? 9 : 2.6) : 7))) : pos.y; const tel = !alta && !hueco && innerHeight < 480, pc = !alta && !tel; mundo.U.cerca.value = pc ? CERCA : 0;
  if (!mia2 || !c.lista) raton.lado = raton.alto = 0; else if (ms - raton.t > 1400 && rumboD >= 0) { const k = Math.exp(-dt * 1.5); raton.lado *= k; raton.alto *= k; } // corriendo y sin mover el ratón, regresa al camino
  const L0 = pc ? Math.hypot(9.3, 5.3) * (hueco ? 0.86 : 1) : 0, in0 = clamp(Math.atan2(5.3, 9.3) + raton.alto, 0.12, 1.15), D = alta ? 8 : tel ? 6.7 : L0 * Math.cos(in0), A = alta ? 4.4 : tel ? 3.5 : L0 * Math.sin(in0), fx = Math.cos(c.yaw + raton.lado), fz = Math.sin(c.yaw + raton.lado), quiere = cam.set(pos.x - fx * D, c.alto + A, pos.z - fz * D);
  let alto = quiere.y; for (let i = 1; i <= 5; i++) { const k = i / 5, y = suelo(pos.x - fx * D * k, pos.z - fz * D * k); if (y > c.alto + 1) alto = Math.max(alto, Math.min(c.alto + 7, c.alto + 1.2 + (y + 0.9 - c.alto - 1.2) / k)); } quiere.y = Math.max(alto, mundo.mar + 1.4); const ve = at.set(pos.x + fx * 2.6, c.alto + 0.95, pos.z + fz * 2.6);
  if (!c.lista) { c.pos.copy(quiere); c.ve.copy(ve); c.lista = true; } else { const k = 1 - Math.exp(-dt * (ms - raton.t < 300 ? 26 : 12)); c.pos.x += (quiere.x - c.pos.x) * k; c.pos.z += (quiere.z - c.pos.z) * k; c.pos.y += (quiere.y - c.pos.y) * (1 - Math.exp(-dt * 9)); c.ve.lerp(ve, k); }
  c.fov = alta ? 66 : 55; const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.13; camera.clearViewOffset(); camera.fov = c.fov; camera.aspect = VW() / VH(); camera.near = 0.2; camera.position.copy(c.pos).add(V(Math.sin(ms / 13) * q, Math.sin(ms / 17) * q, 0)); camera.lookAt(c.ve); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); if (!hueco) guys.forEach((g, i) => { if (i !== propio() && g.root.visible && g.root.position.distanceToSquared(camera.position) < 9) g.root.visible = false; }); // quien corre pegado a la cámara no te tapa
}
/** A quien sigue la cámara acaba de llegar: se ve de frente (por atrás lo taparía la dona gigante). */
const festeja = (v) => Boolean(v) && v.phase === "play" && quien() >= 0 && v.players[quien()].fin === "meta";
/** Las demás tomas (toda la torre, la mesa, el sacrificio, el podio): x, y, z = a dónde ve · w, h = lo que tiene que caber. */
function toma(v, t) {
  const O = ISLOTE; if (ended) { const n = guys.length; return { id: "podio", x: O.x + (n === 8 || n === 6 ? -0.45 : 0), y: n > 3 ? 2.3 : 1.95, z: O.z, w: n > 6 ? 7.4 : n > 4 ? 6.6 : 6, h: n > 3 ? 5.2 : 4.7, tilt: 0.13, dist: 14, e: 9 }; } const f = v && sacri.foco(), k = ancho(), muchos = v && v.players.filter(esta).length > 5;
  if (f) return f.de === "a" ? { id: "sac", x: O.x, y: 1.1, z: O.z + 2.8, w: 4.3, h: 4.2, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { id: "sac", x: O.x, y: 0.9, z: O.z + (muchos ? 0.8 : 1.3), w: muchos ? 6.6 : 5.4, h: muchos ? 5.4 : 4.9, tilt: 0.46, dist: 14, e: 9 } : { id: "sac", x: O.x, y: 2, z: O.z, w: 5.6, h: 5, tilt: 0.16, dist: 14, e: 7 };
  if (enMeta(v, t) || festeja(v)) { const c = calm ? 0 : Math.sin(performance.now() / 2600) * 0.1; return { id: "meta", x: META(6.2).x, y: CIMA + 1.55, z: META(6.2).z, w: mix(6.4, 9.6, k), h: 4.6, tilt: 0.17, yaw: PI + c, dist: 11, e: 5 }; }
  if (v?.phase === "intro") return { id: "salida", x: FILA.x, y: 0.95, z: FILA.z, w: Math.min(9, 2.6 + guys.length * 1.1), h: 3.8, tilt: 0.3, yaw: PI, dist: 8, e: 5 };
  return { id: "torre", x: 0, y: 8, z: -29, w: 52, h: mix(66, 58, k), tilt: 0.72, yaw: 0.34, dist: 120, e: 3 };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.katakuri) { const q = calm ? 0.7 : paso(u, 0, E.katakuri); return { x: 0, y: mix(5, 10, q), z: -28, w: mix(44, 74, k) - q * 8, h: 46 - q * 5, tilt: 0.24 + q * 0.24, yaw: calm ? 0.35 : 0.95 - q * 0.6, dist: 105, ...libre }; }
  if (u < E.muestra) { const m = u - E.katakuri, a = m < LOVEN, q = calm ? 0.5 : paso(m, 0, LOVEN), z = calm ? 0 : paso(m, SEENOJA - 60, SEENOJA + 160), p = MERIENDA; return { x: p.x - (a ? mix(0.3, 1, k) : 0), y: CIMA + 1.2 + z * 0.1, z: p.z + (a ? 0.5 : 0), w: mix(3.4, 7.4, k) - (a ? q * 0.4 : 0.9 + z * 0.5), h: a ? 3.9 : 3.2 - z * 0.25, tilt: a ? 0.1 : 0.02, yaw: PI + (a ? 0.42 - q * 0.2 : 0), dist: 6.4, ...libre }; }
  const s = muestra.s; if (!s) return null; const A = s.players[0], B = s.players[1], x = (A.x + B.x) / 2, z = (A.z + B.z) / 2, ya = view ? 0.12 : 1; // 0 los puños · 1 agarrar · 2 el final
  const Q = s.k === 0 ? { x, y: 4.6, z: MAPA.zDe(1) } : s.k === 1 ? { x: x + 0.6, y: A.y > 12 ? 13.9 : 13, z: MAPA.zDe(4) + 1.4 } : { x: MAPA.XB, y: CIMA + 0.9, z: Math.max(A.z, META(1.5).z) - 1 }; seg.x = mix(seg.x, Q.x, ya); seg.y = mix(seg.y, Q.y, ya); seg.z = mix(seg.z, Q.z, ya);
  return { x: seg.x, y: seg.y, z: seg.z, w: mix(6.6, 11.5, k), h: mix(7, 6.4, k), tilt: [0.46, 0.5, 0.42][s.k], yaw: [-PI / 2 + 0.36, 0.5, 0.1][s.k], dist: 14 };
}
/** En la prueba, agarrar viene prendido (`&mal=0` lo quita). */
const MALO = HASH.get("mal") !== "0";
const seg = V(), FILA = { x: MAPA.SALIDA.x, z: MAPA.SALIDA.z + MAPA.SALIDA.fila };
const raiz = document.documentElement.style; let topes = ""; const pone = (a, b) => { const k = `${a}·${b}`; if (k === topes) return; topes = k; raiz.setProperty("--mapa-top", `${a}px`); raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")); if (marca) { const y = MIRA ? 76 : Math.round(marca.bottom) + 8; pone(y, wide ? 70 : y); } $("subida").style.top = wide || MIRA ? `${Math.round((shown($("say")) || { bottom: 4 }).bottom) + 6}px` : "";
  const p = plano(), free = { top: ended ? 24 : wide ? 10 : MIRA ? 62 : marca ? marca.bottom + 4 : 70, bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : MIRA && marca && !wide ? H - marca.top + 4 : sacri.activo() ? Math.round(H * (H < 480 ? 0.16 : 0.2)) : 8, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 }; shake = Math.max(0, shake - dt * 3); junto2 = !ended && (enMeta(v, t) || festeja(v));
  if (!p && dobles(v, t)) return doble(dt, v, t, W, H); sola();
  const mia = v && tras() && !p && !sacri.activo() && v.phase === "play" && !junto2, goal = { yaw: 0, ...free, ...toma(v, t) }, e = goal.e, id = mia ? "mia" : p ? "plano" : goal.id; delete goal.e; delete goal.id; if (id !== toma0) { toma0 = id; view = null; if (!mia) camara.lista = false; } if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  if (mia) detras(dt, v); else { mundo.U.cerca.value = 0; const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.1, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view); camera.near = view.dist > 40 ? 5 : 0.4; camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }
  etiquetas(v, W, H); pintaGlobos();
}

// ---------- El stream: dos cámaras ----------
// Siempre se ve a quien va adelante y, en la otra mitad, lo más emocionante que le pasa a alguien más (motor/director.js); en medio, el camino completo con todos. Con una persona escogida a mano (o toda la torre), solo eso.
const suyas = new Map(), corren = (v, t) => REGLAS.carrera(v).filter((i) => REGLAS.juega(v, i) || (v.players[i].fin === "meta" && v.players[i].out !== null && t - v.players[i].out < 900)), dobles = (v, t) => me() < 0 && Boolean(v) && !ended && !ensayo && u === null && v.phase === "play" && !v.corte && !sacri.activo() && lente.lugar(room.seats) < 0 && !lente.arriba && corren(v, t).length > 1;
const sola = () => { if (!vistas) return; vistas = null; dos.rotula(null); dos.olvida(); camara = nueva(); view = null; toma0 = ""; document.body.classList.remove("dos"); for (const e of tags2) e.hidden = true; };
/** Qué le pasa a alguien ahorita y qué tan interesante es: [qué tan bueno, cómo se dice]. */
function queHace(v, i, t, l) {
  const p = v.players[i], a = MAPA.avance(p.x, p.z), n = l.indexOf(i), A = l[n - 1], B = l[n + 1], m = (j) => Math.abs(MAPA.avance(v.players[j].x, v.players[j].z) - a), bono = 1.2 * (1 - n / l.length); if (p.fin === "meta") return [7, T("¡Llegó a la merienda!", "Made it to the snacks!")];
  if (p.ag >= 0) return [6.5, T(`¡Agarró a ${arroba(p.ag)}!`, `Grabbed ${arroba(p.ag)}!`)]; if (p.de >= 0) return [6.5, T(`¡${arroba(p.de)} no lo suelta!`, `${arroba(p.de)} won't let go!`)]; if (guys[i].base.y - mundo.mar < 2.4 && t > v.sale + 4000) return [6, T("¡La masa ya lo alcanza!", "The mochi is on them!")]; if (REGLAS.rodando(p, t)) return [4, T("¡Lo tiraron!", "Knocked down!")];
  if (A !== undefined && m(A) < 2.6) return [3.5 + bono, T(`Le pelea el ${n}.º a ${arroba(A)}`, `Fighting ${arroba(A)} for ${ORD(n)}`)]; if (B !== undefined && m(B) < 2.6) return [3 + bono, T(`${arroba(B)} le viene pegando`, `${arroba(B)} is right behind`)];
  return [bono, TOTAL - a < 22 ? T("¡Ya casi llega!", "Almost there!") : n ? T(`A ${Math.max(1, Math.round(m(A)))} m de ${arroba(A)}`, `${Math.max(1, Math.round(m(A)))} m behind ${arroba(A)}`) : T(`Le faltan ${Math.round(TOTAL - a)} m`, `${Math.round(TOTAL - a)} m to go`)];
}
const letra = new Map(); /** Cada letrero se queda un momento, para alcanzar a leerlo. */ const fijo = (k, s) => { const o = letra.get(k), ms = performance.now(); if (!o || (o.s !== s && ms - o.t > 1000)) letra.set(k, { s, t: ms }); return letra.get(k).s; };
let cuento = { a: "", hasta: 0 }; /** Lo que acaba de pasar entre dos personas, arriba. */ const relata = (a) => { cuento = { a, hasta: performance.now() + 2600 }; };
function doble(dt, v, t, W, H) {
  const una = lente.cuantas(room.camaras) === 1; document.body.classList.add("dos"); const l = corren(v, t), m = $("marca").hidden ? H : $("marca").getBoundingClientRect().top - 6, cajas = dos.parte({ x: 0, y: 0, w: W, h: m }, 4, una), hace = new Map(l.map((i) => [i, queHace(v, i, t, l)])), lid = l.find((i) => v.players[i].fin !== "meta") ?? l[0], va = dos.escoge(l.map((i) => ({ i, lider: i === lid, final: TOTAL - MAPA.avance(v.players[i].x, v.players[i].z) < 20, vale: hace.get(i)[0] })), una ? 1 : 2), antes = vistas; vistas = [];
  va.forEach((i, k) => { if (i < 0) return; if (!suyas.has(i) || !antes?.some((w) => w.i === i)) suyas.set(i, nueva()); ojo = i; camara = suyas.get(i); hueco = cajas[k]; detras(dt, v); vistas.push({ i, box: hueco, p: camera.position.clone(), q: camera.quaternion.clone(), f: camera.fov }); etiquetas(v, hueco.w, hueco.h, k ? tags2 : tags); if (!k) pintaGlobos(); }); hueco = null; ojo = vistas.find((w) => w.i === lid)?.i ?? vistas[0].i; camara = suyas.get(ojo); if (vistas.length < 2) for (const e of tags2) e.hidden = true;
  dos.rotula(vistas.map((w, k) => { const n = l.indexOf(w.i) + 1; return { sube: k || cajas[1]?.y === cajas[0].y || una ? 0 : 12, color: color(w.i), lugar: ORD(n), nombre: arroba(w.i), dice: fijo(`${w.i}·${n}`, hace.get(w.i)[1]) }; })); const junta = !una && cajas[1].y > cajas[0].y; $("subida").style.top = `${junta ? cajas[1].y - 2 - 10 : 74}px`; cuentas.forEach((q, i) => q.classList.toggle("sigo", vistas.some((w) => w.i === i)));
}
/** Deja la cámara en una de las dos mitades. Quien queda pegado a ella no se dibuja ahí: taparía todo. */
const pega2 = (w) => { camera.position.copy(w.p); camera.quaternion.copy(w.q); camera.fov = w.f; camera.aspect = w.box.w / w.box.h; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); guys.forEach((g, i) => { if (g.tapo) { g.tapo = false; g.root.visible = true; } if (i !== w.i && g.root.visible && g.root.position.distanceToSquared(w.p) < 9) { g.tapo = true; g.root.visible = false; } }); };
/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mute", "sacri", "subida"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H, lista0 = tags) {
  const X0 = hueco?.x ?? 0, Y0 = hueco?.y ?? 0, tags = lista0;
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [], f = grande(), yo = guys[quien()]?.root.position;
  tags.forEach((g, i) => {
    const w = guys[i]; g.hidden = cine || !w.root.visible || Boolean(v?.players[i]?.ve && !ended) || (i === me() && mia2 && v?.phase === "play" && !ensayo && now() - v.sale > 5000 && !sacri.activo()); if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1] + (w.sube ? -18 : 0), w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    const junto = sacri.activo(), l = yo && tras() && !junto ? Math.hypot(o.x - yo.x, o.z - yo.z) : 0; cam.set(o.x, junto ? -0.05 : o.y + 1.62 * f, o.z + (junto ? 0.6 : 0)).project(camera); const x = X0 + ((cam.x + 1) / 2) * W, y = Y0 + ((1 - cam.y) / 2) * H, a = g.offsetWidth, h = g.offsetHeight;
    if (cam.z > 1 || x < X0 - a / 2 || x > X0 + W + a / 2 || y < Y0 - 10 + (hueco ? h + 12 : 0) || y > Y0 + H + (hueco ? -4 : 20) || l > 16) { g.hidden = true; return; } lista.push({ g, x: clamp(x, X0 + a / 2 + 4, X0 + W - a / 2 - 4), y: junto ? y : y - h, w: a, h, orden: i === quien() ? 0 : 1 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!q.podio) { for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y - q.h - 4; } const tope = techo(q.x, q.w); if (q.y < tope) { q.y = tope; for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: los puntos de cada quien (al terminar es EXACTAMENTE el resultado) y cómo va en esta ronda. */
function marcador(v, t) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!on) return; const top = Math.max(...v.players.map((p) => p.score)), orden = v.phase === "play" ? REGLAS.carrera(v) : [];
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, l = f.children[2], k = orden.indexOf(i), antes = Number(n.textContent); if (antes !== p.score) { pon(n, String(p.score)); n.className = ""; void n.offsetWidth; n.className = p.score > antes ? "sube" : "baja"; } pon(l, k < 0 || t < v.sale + 1500 ? "" : v.corte && !v.duelo ? (p.gano ? `+${p.gano}` : "") : p.fin === "masa" ? (p.re ? T("vuelve", "back") : T("fuera", "out")) : ORD(k + 1)); l.className = p.fin === "meta" ? "meta" : p.fin === "masa" ? "masa" : ""; f.classList.toggle("va", top > 0 && p.score === top); f.classList.toggle("mira", (!p.in || p.ve || (p.fin === "masa" && !p.re)) && v.phase === "play" && !v.corte); });
}
/** El camino de la salida a la mesa: por dónde va cada quien y hasta dónde llegó la masa. */
const ALTURAS = (() => { const l = []; let y = -9; for (let s = 0; s <= TOTAL; s += 1.5) { const p = MAPA.punto(s), h = suelo(p.x, p.z); if (h !== MAPA.NADA) y = Math.max(y, h); l.push(y); } return l; })(), alcanzado = (y) => { let k = 0; while (k < ALTURAS.length && ALTURAS[k] < y) k++; return k / ALTURAS.length; };
function subida(v, t) {
  const on = Boolean(v) && !ended && !sacri.activo() && !enMeta(v, t) && (ensayo || (u === null && v.phase === "play")); $("subida").hidden = !on || ensayo; const yo = guys[quien()], cerca = on && tras() && yo ? clamp(1 - (yo.base.y - mundo.mar - 0.5) / 2.1) : 0; $("borde").style.opacity = ended || !mia2 || v.players[me()]?.out !== null ? 0 : (cerca * (0.8 + 0.2 * Math.sin(t / 130))).toFixed(3); if (!on) return cerca;
  $("mitad").hidden = !REGLAS.regresan(v); $("mitad").style.left = `${((REGLAS.MITAD / TOTAL) * 100).toFixed(1)}%`; $("mar").style.width = `${(alcanzado(mundo.mar) * 100).toFixed(1)}%`; $("subida").classList.toggle("ya", cerca > 0.55); v.players.forEach((p, i) => { const q = cuentas[i]; q.hidden = !p.in || p.ve || p.fin === "masa"; if (!q.hidden) q.style.left = `${(clamp(MAPA.avance(p.x, p.z) / TOTAL) * 100).toFixed(1)}%`; q.classList.toggle("sigo", vistas ? vistas.some((w) => w.i === i) : i === quien()); });
  const own = v.players[propio()], k = own && REGLAS.juega(v, me()) ? REGLAS.carrera(v).indexOf(me()) + 1 : 0; pon($("vas"), ensayo ? T("Práctica", "Practice") : v.duelo ? T("Desempate", "Tiebreaker") : T(`Ronda ${v.ronda}/${v.rondas}`, `Round ${v.ronda}/${v.rondas}`)); vidas(v, t); pon($("lugar"), k && !ensayo && t > v.sale + 1500 && !v.corte ? T(`Vas ${ORD(k)}`, `You're ${ORD(k)}`) : ""); return cerca;
}
/** Las vidas de quien va en la pantalla (la tuya; en el stream, las de quien sigue la cámara). Ya en la última subida, nadie regresa. */
let vidasK = ""; function vidas(v, t) { const p = v.players[quien()] ?? v.players[propio()], on = p && !ensayo && v.vidas > 1 && !v.duelo && !p.ve, n = on ? (REGLAS.ultima(v, t) ? Math.min(1, p.vid) : p.vid) : -1, k = `${n}/${v.vidas}`; if (k === vidasK) return; vidasK = k; $("vidas").hidden = !on; if (on) $("vidas").replaceChildren(...Array.from({ length: v.vidas }, (_, i) => el("i", { className: i < n ? "" : "no", textContent: "♥" }))); }
/** Qué trae cada carril: sale un momento la primera vez que entras. */
const PISTAS = { 0: ["Los triángulos rebotan: ¡úsalos!", "The triangles bounce: use them!"], 1: ["¡Cuidado con los puños!", "Watch the fists!"], 2: ["¡El cañón dispara!", "Cannon ahead!"], 3: ["Brinca los escalones", "Jump the steps"], 4: ["¡El piso te lleva a la orilla!", "The floor drags you off!"], 5: ["Por encima de los troncos", "Across the logs"], 6: ["¡Martillos, y el piso resbala!", "Hammers, and it's slippery!"], 7: ["¡Puños de lado a lado!", "Wall-to-wall fists!"], 8: ["¡Ya se ve la merienda!", "The snacks are in sight!"] };
let musica = "", pisoYo = -1, pisoT = 0;
function script(v, t, cerca) {
  marcador(v, t); const own = v?.players[propio()]; if (!v || ended || ensayo) return; if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  const META = T("¡Corre a la merienda!", "Race to the snacks!");
  if (v.phase === "intro") { const m = u - E.muestra; if (m < 0) return say(""); if (m > MFIN) return say(META, v.rondas > 1 ? T(`${v.rondas} rondas · ganan los primeros en llegar`, `${v.rondas} rounds · first ones there score`) : T("Ganan los primeros en llegar", "First ones there score")); return m < PARTES[1] ? say(T("Espera el momento… ¡y pasa!", "Wait for it… and go!"), T("Los puños te tiran al piso de abajo", "Fists knock you down a floor")) : m < PARTES[2] && v.maldad ? say(T("Agarra a los demás", "Grab the others"), T("Y jálalos para atrás", "And yank them back")) : m < PARTES[2] ? say(T("El piso se mueve", "The floor moves"), T("Te va llevando a la orilla", "It drags you to the edge")) : say(T("¡La masa no espera a nadie!", "The mochi waits for no one!"), v.vidas === 1 ? T("Si te traga, quedas fuera de esa ronda", "If it gets you, you're out for the round") : v.vidas ? T(`Tienes ${v.vidas} vidas en cada ronda`, `You get ${v.vidas} lives each round`) : T("Si te traga, vuelves a empezar", "If it gets you, you start over")); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000), quedan = REGLAS.cupo(v) - REGLAS.llegaron(v), ultima = v.ronda >= v.rondas && !v.duelo;
    if (falta > 0) { if (falta !== countdown && falta < 4) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return t < v.sale ? (v.duelo ? say(T("¡Desempate! Quien llegue primero gana", "Tiebreaker! First one there wins"), v.duelo.map(arroba).join(T(" contra ", " vs "))) : say(ultima && v.rondas > 1 ? T("¡Última ronda!", "Last round!") : T(`Ronda ${v.ronda}`, `Round ${v.ronda}`), v.vidas === 1 ? T("Todo va un poco más rápido", "Everything's a bit faster") : v.vidas ? T(`Otra vez con ${v.vidas} vidas`, `Back to ${v.vidas} lives`) : T("Todo va un poco más rápido", "Everything's a bit faster"))) : say(T("¡Seguimos!", "Back to it!"), ""); }
    if (al(`ya${v.ronda}`, t, v.sale, 1200)) { big(T("¡Corran!", "Run!"), 1); audio.efecto("ya"); pisoYo = -1; } const modo = v.corte ? "calma" : cerca > 0.45 || quedan === 1 && !v.duelo && REGLAS.cupo(v) > 1 ? "casi" : "juego"; if (musica !== modo) audio.ponte((musica = modo));
    if (v.corte) {
      if (t < v.quieta + 900) return say(""); if (al(`co${v.ronda}`, t, v.quieta + 900, 1200)) audio.efecto("fin"); const l = v.players.map((_, i) => i).filter((i) => v.players[i].gano).sort((a, b) => v.players[a].lug - v.players[b].lug); if (!l.length) return say(T("Nadie subió", "Nobody climbed"), ""); if (v.duelo) return say(T(`¡${arroba(l[0])} ganó el desempate!`, `${arroba(l[0])} wins the tiebreaker!`), "");
      return say(v.players[l[0]].fin === "meta" ? T(`Primer lugar: ${arroba(l[0])}`, `First place: ${arroba(l[0])}`) : T(`Quien más subió: ${arroba(l[0])}`, `Highest climber: ${arroba(l[0])}`), t > v.corte - 2300 && v.ronda >= v.rondas && REGLAS.sigue(v) ? T("¡Hay empate! Sigue el desempate", "It's a tie! Tiebreaker next") : l.map((i) => `+${v.players[i].gano} ${arroba(i)}`).join(" · "));
    }
    if (!v.duelo && quedan === 1 && REGLAS.cupo(v) > 1 && al(`uno${v.ronda}`, t, Math.max(...v.players.map((p) => (p.fin === "meta" ? p.out : 0))) + 1300, 1200)) avisa(T("¡Queda 1 lugar!", "1 spot left!"), 1.2, false);
    if (own && !own.in) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), T("Regresas en la siguiente ronda", "You're back next round")); if (own && own.ve) return say(v.duelo.map(arroba).join(T(" contra ", " vs ")), T("Tú miras este desempate", "You're watching this tiebreaker"));
    if (REGLAS.regresan(v) && al(`ult${v.ronda}`, t, v.sale + REGLAS.lleno(v) * 1000, 1500)) avisa(T("¡Última subida!", "Last climb!"), 1.5, true);
    if (own?.re) return say(T(`Regresas en ${Math.max(1, Math.ceil((own.re - t) / 1000))}`, `Back in ${Math.max(1, Math.ceil((own.re - t) / 1000))}`), own.cp ? T("A la bandera de la mitad", "At the halfway flag") : T("A la salida", "At the start"));
    if (own && own.out !== null) return say(ojo >= 0 ? arroba(ojo) : "", ojo >= 0 ? T("Va adelante", "In the lead") : ""); if (!own && vistas) return performance.now() < cuento.hasta ? say(cuento.a, "") : say(META, v.rondas > 1 && !v.duelo ? T(`Ronda ${v.ronda} de ${v.rondas}`, `Round ${v.ronda} of ${v.rondas}`) : ""); if (!own) return ojo >= 0 && t > v.sale + 2500 ? say(arroba(ojo), lente.por === "mano" ? "" : T("Va adelante", "In the lead")) : say(META, T("Ganan los primeros en llegar", "First ones there score"));
    if (cerca > 0.55) return say(T("¡La masa te alcanza!", "The mochi is on you!"), ""); const k = MAPA.avance(own.x, own.z) < 12 ? -1 : MAPA.tramoDe(MAPA.avance(own.x, own.z) + 3); if (k > pisoYo) { pisoYo = k; pisoT = t; } return t - pisoT < 2600 && v.ronda === 1 ? say(T(...PISTAS[pisoYo]), "") : say("");
  }
  if (v.phase === "fin") { const w = v.gana; if (al("fin", t - v.at, 0)) { musica = ""; audio.ponte("nada"); audio.efecto("fin"); big(w === propio() ? T("¡Ganaste!", "You won!") : T(`¡${arroba(w)} ganó!`, `${arroba(w)} wins!`), 2.2); for (let k = 0; k < 4; k++) setTimeout(() => brillos(guys[w].base.clone().add(V(0, 1.8, 0)), 22, CONFETI, { up: 5, spread: 2.6, size: 0.36, life: 1.3 }), k * 380); } return say(T(`Juntó ${pajs(v.players[w].score)}`, `Got ${pajs(v.players[w].score)}`), ""); }
}
/** A quién agarrarías ahorita: un aro dorado a sus pies, y el botón late. */
const objetivo = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.66, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: "#ffd23a", transparent: true, depthWrite: false })); objetivo.renderOrder = 4; objetivo.visible = false; scene.add(objetivo);
function guia(v, t) {
  const yo = propio() >= 0 && v?.maldad && v.phase === "play" && !ended && !paused() && !v.corte && u === null ? v.players[me()] : null, on = yo && REGLAS.juega(v, me()), w = on && REGLAS.puede(v, me(), t) ? (yo.ag >= 0 ? yo.ag : REGLAS.apunta(v, me(), t)) : -1; objetivo.visible = w >= 0; if (w >= 0) { const o = guys[w].base; objetivo.position.set(o.x, suelo(o.x, o.z, o.y + 0.3) + 0.1, o.z); objetivo.scale.setScalar(1 + Math.sin(performance.now() / 90) * 0.08); } malo.pinta(w >= 0, !on || REGLAS.caido(yo, t) || yo.de >= 0, on && yo.ag < 0 ? clamp((yo.agR - t) / REGLAS.OTRA) : 0); const pegaB = $("pega"), prop = v?.players[propio()], vuela = Boolean(prop?.aire && !prop.cl && prop.out === null && v.phase === "play" && t > prop.co), preso = Boolean(prop?.de >= 0), texto = preso ? T("¡Zafarte!", "Break free!") : vuela ? T("¡Clavado!", "Dive!") : T("Brincar", "Jump"); pon(pegaB.lastElementChild, texto); pegaB.classList.toggle("ya", preso); pegaB.classList.toggle("ban", vuela && !preso); const p = v?.players[propio()], libre = Boolean(p) && v.phase === "play" && !v.corte && !ended && !paused() && REGLAS.juega(v, me()) && !REGLAS.rodando(p, t); if (v?.phase === "play" && !ensayo && t - v.at > 15000) $("teclas").hidden = true; $("pega").classList.toggle("no", !libre); }
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = practican(t); while (ensayo && (w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") { practica(); break; } } if (hubo && ensayo) deLaSala(copia(REGLAS.view(ensayo))); }
  const t = base && base.phase === "play" && now() < base.wait && base.wait !== base.sale ? base.wait : now(); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  mundo.bandera.visible = Boolean(v) && REGLAS.regresan(v); entrada(playing() ? v : null, t); sigue(v, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? muestra.en(m, guys.length, Boolean(v.maldad)) : null, [w, h] = mv ? [mv, m - PARTES[mv.k]] : [v, t]; reune(room.pausedAt ? 0 : dt);
  if (!ended && !sacri.activo()) { const enoja = u !== null && u >= E.katakuri && u < E.muestra, mar = !w ? -2.6 : w.libreMasa ? -2.6 : w.phase === "play" ? REGLAS.masa(w, h) : v?.phase === "fin" ? mundo.mar : enoja ? 17.3 + suave((u - E.katakuri - SEENOJA) / 900) * 3.4 : -2.6; mundo.ponMasa(mar, cercania, dt); if (!paused() || !mundo.quieto) mundo.trampas(w && w.phase === "play" ? REGLAS.trampas(w) : v ? REGLAS.trampas(v) : [], w && w.phase === "play" ? REGLAS.seg(w, h) : ms / 1000, dt, (o, x, y, z) => { const g = guys[quien()]; if (!vivo || !g) return; const d = Math.hypot(g.base.x - x, g.base.z - z, g.base.y - y); if (d < 11) audio.efecto("golpazo", clamp(1.1 - d / 11, 0, 0.7)); }); }
  if (v && !paused()) { if (!ended) { novedades(w, h, mv ? `m${mv.k}` : ""); gente(w, h, ms, dt, Boolean(mv)); } else guys.forEach((g) => g.update(dt)); }
  else if (!v) { junto2 = false; guys.forEach((g, i) => { const n = guys.length, q = n < 2 ? 0 : (i / (n - 1) - 0.5) * Math.min(7.6, 1.15 * (n - 1)); g.base.set(FILA.x + q, 0, FILA.z); g.root.scale.setScalar(SIZE * grande()); g.root.position.copy(g.base); g.root.rotation.set(0, PI, 0); g.anima("idle"); g.update(dt); vacia(g); }); mundo.sombras(guys.map((g) => g.base)); }
  anfitrion(v, t, ms, dt * (room.pausedAt ? 0.3 : 1)); cercania = subida(v, t); script(v, t, cercania); frameCamera(dt, v, t); guia(v, t); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); if (vistas) { dos.pinta(stage, dt, vistas.map((w) => ({ box: w.box, pon: () => pega2(w) }))); for (const g of guys) g.tapo = false; } else stage.pintar(dt); vivo = true;
}
let cercania = 0;

// ---------- Arranque ----------
function stop(text) { ended = true; sueltaRaton(); $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() {
  mundo.llena(MAPA.trampas(7, REGLAS.NIVEL[4])); mundo.islote.visible = mundo.bandera.visible = true; estrella(0, V(0, 1, 0), 0); for (const g of guys) { g.root.visible = false; g.aro.visible = true; } katakuri.root.visible = false; stage.encuadre({ at: V(), width: 80, height: 80, dist: 110 }, { top: 0, bottom: 0, left: 0, right: 0 }); camera.position.set(24, 52, 60); camera.lookAt(0, 6, -30); camera.updateMatrixWorld(); stage.renderer.render(scene, camera); // la sombra de la torre, sin gente
  await stage.calienta(crew, [katakuri, ...guys], mundo.DIBUJOS); mundo.limpia(); mundo.islote.visible = false; ESTRELLAS[0].visible = false; katakuri.root.visible = true; for (const g of guys) { vacia(g); g.root.visible = true; } view = null; camara.lista = false;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, rondas = Number(HASH.get("rondas")) || REGLAS.RONDAS_YA, vidas = HASH.has("vidas") ? Number(HASH.get("vidas")) : REGLAS.VIDAS_YA, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto,@caro,@leo").split(",").slice(0, REGLAS.MAX), m = { t: "s", me: own, level, status: "waiting", maldad: MALO, vidas, error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, rondas, vidas, maldad: MALO, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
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
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([katakuri, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, hora: () => now(), get guys() { return guys; }, stage, project, R, camara, muestra, get mundo() { return mundo; }, get view() { return view; }, get katakuri() { return katakuri; }, get u() { return u; }, set ritmo(k) { hora(); ritmo = k; } };
