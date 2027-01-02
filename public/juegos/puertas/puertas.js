// «Las puertas de Enies Lobby»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en puertas-reglas.js; el camino, en puertas-mapa.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&yo=2][&d=2][&rondas=3][&lag=160][&bucle=1][&ya=1][&espera=1][&mal=0][&lado=1][&sigue=2|arriba][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres)
// Quien juega corre en 3D con la cámara atrás. OBS, quien solo mira y quien ya llegó van atrás de quien va adelante (motor/sigue.js) o ven a todo el grupo desde arriba, según lo que escoja el dueño.
// Palanca (o WASD / flechas) y dos botones: Brincar (Espacio; otra vez en el aire = clavado) y Agarrar / Lanzar (K), que el dueño puede apagar (`&mal=0` en la prueba). En el teléfono, toda la mitad derecha brinca.
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso lo tuyo se ve al instante.
// Qué hay atrás de una puerta solo se dibuja ya que alguien le pegó (`rotas`, `marcas`). Lo que la sala suelta un instante antes (`sabe`) NUNCA se usa aquí para enseñar nada.
import * as THREE from "three";
import * as REGLAS from "./puertas-reglas.js";
import * as MAPA from "./puertas-mapa.js";
import * as audio from "./puertas-audio.js";
import { crearBot, crearBots } from "./puertas-bot.js";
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
import { crearSigue } from "../motor/sigue.js";
import { crearMuestra, MFIN, PARTES } from "./puertas-muestra.js";
import { crearMundo, ISLOTE } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
const { TOTAL, META, FILAS } = MAPA, suelo = (x, z) => MAPA.alto(z), ORD = (n) => (EN ? `${n}${["th", "st", "nd", "rd"][n] ?? "th"}` : `${n}.º`), CONFETI = ["#ffc53a", "#ffffff", "#6ab4ff", "#2f66b8", "#ffe89a"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62, { hacia, vivo: esta } = REGLAS, GRANDE = 0.98, GIGANTE = 3.9;
let mundo, crew, blueno, gigas = [], guys = [], podio = [], shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], fichas = [], cuentas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `ensayo` = la práctica mientras esperas. */
let base = null, eco = null, mios = [], qn = 0, ensayo = null; const dichos = new Set();
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, maldad = () => Boolean(room?.view?.maldad ?? room?.maldad), propio = () => (SOLO || MIRA ? -1 : me());
/** Atrás de quién va la cámara: tú mientras corres; en OBS, para quien mira y cuando ya terminaste tu ronda, quien va adelante (−1 = toda la torre). */
const lente = crearSigue(); let ojo = -1, mia2 = false; const quien = () => (mia2 ? me() : ojo);
function sigue(v, t) {
  const p = v && me() >= 0 && !MIRA ? v.players[me()] : null; mia2 = Boolean(p) && !ended && (Boolean(ensayo) || (v.phase === "play" && !p.ve && p.in && (p.out === null || t - p.out < 900))); if (mia2) return void (ojo = -1);
  if (!v || ended || ensayo || u !== null || v.phase !== "play") return void (ojo = -1); if (sacri.activo() || v.corte) return; const a = v.players[ojo]; if (a && !esta(a) && a.in && t - a.out < 1400) return; // un momento más con quien acaba de llegar
  const va = lente.elige(REGLAS.carrera(v).flatMap((i, k) => (REGLAS.juega(v, i) ? [{ i, puntos: -k }] : [])), room.seats, (i) => REGLAS.juega(v, i)); if (va !== ojo) { ojo = va; camara.lista = false; view = null; }
}
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
function cuenta(t) {
  if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); return eco;
}
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };

// ---------- La gente: la Familia Franky, con su casco de ariete y su color ----------
const ROPA = TRAJES.ariete.ropa, aroG = new THREE.RingGeometry(0.42, 0.53, 40).rotateX(-PI / 2);
function muneco(g, i) {
  const m = new THREE.Mesh(aroG, new THREE.MeshBasicMaterial({ color: color(i), transparent: true, depthWrite: false })); m.renderOrder = 2; m.visible = false; scene.add(m); g.root.scale.setScalar(SIZE); scene.add(g.root); sinSombra(g);
  return Object.assign(g, { i, aro: m, giro: 0, puff: 0, lejos: true, incl: 0, fuera: false, base: V(), sento: 0 });
}
const vacia = (g) => { g.aro.visible = false; }, prende = (g, on) => { for (const o of g.root.children) o.visible = on; };
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root, g.aro); for (const id of ["tags", "marca", "puntos"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; cuentas = []; ensayo = null; $("marca").className = `m${room.seats.length}`;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: ROPA, traje: s.traje }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("i"), el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
    const q = el("b", { className: own ? "me" : "" }); q.style.setProperty("--c", c); $("puntos").append(q); cuentas.push(q);
  });
}
/** La sombra del sol solo se vuelve a dibujar cuando cambia una puerta: la gente lleva la suya en el piso. */
function sinSombra(g) { g.root.traverse((o) => (o.castShadow = false)); }
function arma() {
  if (mundo) return; mundo = crearMundo(stage); blueno = crew.crear({ color: COLORES[0], ropa: TRAJES.blueno.ropa }); blueno.root.scale.setScalar(GRANDE); blueno.root.visible = false; scene.add(blueno.root);
  gigas = MAPA.GARROTE.map((o, j) => { const g = crew.crear({ color: COLORES[j], ropa: TRAJES[j ? "kashii" : "oimo"].ropa }); g.root.scale.setScalar(GIGANTE); g.root.position.set(o.s * 10.1, -2.4, o.z); g.s = o.s; scene.add(g.root); return g; });
}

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
  const key = JSON.stringify([room.stakes, room.error, maldad()]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Unas puertas se rompen y otras son pared. Si te adelantas, les enseñas el camino a los demás. Solo ganan puntos los primeros en llegar. Practica mientras empieza.", "Some doors smash open and others are solid walls. Go first and you show everyone the way. Only the first ones there score. Practice while you wait.") })] : []), ...(maldad() ? [avisoMalo(T("Se vale agarrar a los demás y lanzarlos contra las puertas", "You can grab the others and throw them at the doors"))] : []));
}
const pajs = (n) => T(`${n} ${n === 1 ? "punto" : "puntos"}`, `${n} ${n === 1 ? "point" : "points"}`);
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [pajs(p.score), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = n > 1 && rank[1].score === won.score;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: won.score ? T("Ganó el desempate", "Won the tiebreaker") : T("Esta vez nadie corrió", "Nobody ran this time") })] : []), list, ...renglonMalo({ T, view: room.view, arroba, hizo: (n, s) => T(`${s ? "fregaron" : "fregó"} a los demás ${n} ${n === 1 ? "vez" : "veces"}`, `messed with the others ${n} ${n === 1 ? "time" : "times"}`) }), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big", "subida"]) $(id).hidden = true; sueltaRaton(); malo.muestra(false); $("panel").hidden = false; said = ""; entra.destello("#fff3c4", 0.7); view = null; mundo.limpia(); mundo.islote.visible = true; for (const e of ESTRELLAS) e.visible = false;
  const O = ISLOTE, atras = n - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.2), largo = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.2 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.6 : 0; /* nadie queda justo detrás de quien ganó */ if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(largo, 2, 1.3).translate(centro, 1, -2.3), mundo.toon("#e2d3b6"), 0.035); mundo.pon(d, new THREE.BoxGeometry(largo + 0.12, 0.16, 1.42).translate(centro, 1.98, -2.3), mundo.toon("#f2c14a"), 0.02); mundo.pon(d, new THREE.BoxGeometry(largo + 0.04, 0.2, 1.34).translate(centro, 1, -2.3), mundo.toon("#2f66b8")); d.position.copy(O); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], c = color(p.seat), alto = k < 3 ? [1.25, 0.8, 0.5][k] : 2.06, x = k < 3 ? [0, -1.75, 1.75][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2; if (k < 3) { const d = new THREE.Group(); mundo.pon(d, new THREE.CylinderGeometry(0.66, 0.72, alto, 32).translate(0, alto / 2, 0), mundo.toon(c), 0.03); for (const y of [0.1, alto - 0.04]) mundo.pon(d, new THREE.CylinderGeometry(0.74, 0.74, 0.09, 32).translate(0, y, 0), mundo.toon("#f2c14a"), 0.02); d.position.set(O.x + x, 0, O.z + z); scene.add(d); podio.push(d); }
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
const GOLPES = { blueno: ["¡Ahí estaba Blueno!", "Blueno was there!"], garrote: ["¡Garrotazo!", "Clubbed!"], bolo: ["¡Al piso!", "Knocked down!"], taclea: ["¡Al piso!", "Tackled!"] };
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : quien(), pos = (i) => guys[i].root.position;
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key)) continue; dichos.add(key); if (!vivo || t - h.t > 1100) continue; const mia = h.i === yo && yo >= 0, soy = h.i === me() && !MIRA && !muestra, cerca = yo < 0 ? 0.55 : h.x === undefined ? 0.4 : clamp(1.1 - Math.hypot(h.x - pos(yo).x, h.z - pos(yo).z) / 15, 0, 0.6), k = mia ? 1 : cerca, at = h.x === undefined ? null : V(h.x, h.y, h.z), g = guys[h.i], dice = (text, clase, alto = 1.9) => at && pop(text, at.clone().setY(h.y + alto), clase);
    if (h.h === "salta") { audio.efecto("salta", k * 0.8); mundo.humo(at.clone().setY(h.y + 0.08), 2, { tipo: "polvo", size: 0.36, up: 0.3, spread: 1, vida: 0.3 }); }
    if (h.h === "pisa" && h.n > 0.5) { audio.efecto("pisa", k * clamp(h.n / 3, 0.3, 1)); g.plano = performance.now(); mundo.humo(at.clone().setY(h.y + 0.08), h.n > 2 ? 6 : 2, { tipo: "polvo", size: 0.42, spread: 1.2, vida: 0.34 }); if (h.n > 2) mundo.onda(at, { r: 1.2, vida: 0.32 }); }
    if (h.h === "clava") { audio.efecto("clava", k); if (soy) navigator.vibrate?.(15); }
    if (h.h === "rompe" || h.h === "blueno") {
      const f = MAPA.filaDe(h.k), P = mundo.sitio[h.k]; mundo.astillas(h.k, h.j === undefined ? 1 : 1.5); audio.efecto("rompe", mia ? 1 : Math.max(0.25, k)); mundo.dibujo("pega", V(P.x, P.y + 1.2, f.z + 0.5), { de: 0.7, a: 2.3, vida: 0.22 }); mundo.humo(V(P.x, P.y + 0.7, f.z - 0.5), 7, { tipo: "polvo", size: 0.95, spread: 2, vida: 0.55, cerca: 0.9 }); if (mia) shake = Math.max(shake, 0.75); if (soy) navigator.vibrate?.(45);
      if (h.h === "rompe") { if (mia) dice(T("¡Se rompió!", "Smashed!"), "yo chico2", 2.3); if (h.j !== undefined) dice(soy ? T("¡Pasa volando!", "Flying through!") : T("¡Le abrió la puerta!", "Free pass!"), "seg", 2.6); }
      else { audio.efecto("blueno", mia ? 1 : Math.max(0.35, k)); mundo.onda(V(P.x, P.y, f.z + 0.8), { r: 3, vida: 0.45, color: "#8fd0f5" }); }
    }
    if (h.h === "pared") {
      const P = mundo.sitio[h.k]; g.sento = performance.now() + REGLAS.ESTAMPA; g.plano = performance.now(); audio.efecto("pared", k); mundo.dibujo("pega", V(h.x, h.y + 0.75, h.z), { de: 0.5, a: 1.9, vida: 0.24 }); brillos(V(h.x, h.y + 0.8, h.z), 8, ["#ffd23a", "#ffffff", "#b9c8e0"], { up: 3, spread: 2.6, size: 0.28, life: 0.5 }); g.cara("ouch", 1); if (h.n) { mundo.astillas(h.k, -0.55, calm ? 8 : 20); audio.efecto("rompe", k * 0.4); } mundo.humo(V(P.x, P.y + 0.3, h.z), 4, { tipo: "polvo", size: 0.6, spread: 1.6, vida: 0.4, cerca: 0.7 });
      if (mia) { shake = Math.max(shake, 1); dice(T("¡Era pared!", "Solid wall!"), "malo chico2"); } else if (h.j !== undefined && h.j === yo) dice(T("¡Estampado!", "Splat!"), "yo chico2", 2.2); else if (cerca > 0.35) dice(T("¡Pared!", "Wall!"), "", 2); if (soy) navigator.vibrate?.([80, 40, 60]);
    }
    if (h.h === "garrote") { const o = MAPA.GARROTE[h.k], d = yo < 0 ? 0.5 : clamp(1.15 - Math.abs(pos(yo).z - o.z) / 16); audio.efecto("garrote", d); shake = Math.max(shake, d * 0.9); for (let q = 0; q < 7; q++) mundo.humo(V(o.x0 + ((o.x1 - o.x0) * (q + 0.5)) / 7, 0.1, o.z), calm ? 1 : 2, { tipo: "polvo", size: 0.9, spread: 3, up: 0.9, vida: 0.5 }); mundo.onda(V(o.s * 3, 0, o.z), { r: 4.6, vida: 0.5 }); }
    if (h.h === "pega") { audio.efecto(h.k === "blueno" ? "blueno" : "pega", k); mundo.dibujo("pega", at.clone().setY(h.y + 0.6), { de: 0.6, a: 2, vida: 0.26 }); brillos(at.clone().setY(h.y + 0.7), 8, ["#ffd23a", "#ffffff"], { up: 3, spread: 2.4, size: 0.3, life: 0.5 }); g.cara("ouch", 0.9); g.sento = 0; if (mia) { shake = Math.max(shake, 1); dice(h.k === "taclea" && arroba(h.j) ? (soy ? T(`¡${arroba(h.j)} te tacleó!`, `${arroba(h.j)} tackled you!`) : T(`¡${arroba(h.j)} tacleó a ${arroba(h.i)}!`, `${arroba(h.j)} tackled ${arroba(h.i)}!`)) : T(...GOLPES[h.k]), "malo chico2"); } else if (h.j === yo && yo >= 0) dice(h.k === "bolo" ? T("¡Chuza!", "Strike!") : T("¡Tacleada!", "Tackle!"), "yo chico2"); if (soy) navigator.vibrate?.([70, 40, 90]); }
    if (h.h === "falla" && (mia || cerca > 0.3)) audio.efecto("falla", k * 0.7);
    if (h.h === "agarra" || h.h === "lanza" || h.h === "zafa") { const el1 = h.j === yo && yo >= 0, kk = mia || el1 ? 1 : cerca; audio.efecto(h.h, kk); if (h.h === "lanza") { mundo.onda(at.clone().setY(h.y - 0.9), { r: 1.3, vida: 0.3 }); mundo.humo(at, 4, { size: 0.5, spread: 1.6, vida: 0.35 }); } if (h.h === "agarra") mundo.dibujo("enojo", at.clone().setY(h.y + 2.2), { de: 0.2, a: 0.5, vida: 0.7, giro: 0.1 });
      const AB = `${arroba(h.i)}|${arroba(h.j)}`.split("|"); if ((el1 || mia) && h[mia ? "i" : "j"] !== (MIRA ? -9 : me())) dice(h.h === "agarra" ? T(`¡${AB[0]} cargó a ${AB[1]}!`, `${AB[0]} grabbed ${AB[1]}!`) : h.h === "lanza" ? T(`¡${AB[0]} lanzó a ${AB[1]}!`, `${AB[0]} threw ${AB[1]}!`) : T(`¡${AB[1]} se zafó!`, `${AB[1]} broke free!`), "chico2", 2.3); else if (el1) dice(h.h === "agarra" ? T(`¡${arroba(h.i)} te cargó!`, `${arroba(h.i)} picked you up!`) : h.h === "lanza" ? T("¡Te lanzó!", "You got thrown!") : T("¡Te zafaste!", "You broke free!"), h.h === "zafa" ? "yo chico2" : "malo chico2", 2.3); else if (mia) dice(h.h === "agarra" ? T("¡Lo tienes! Lánzalo", "Got 'em! Throw!") : h.h === "lanza" ? T("¡Ahí va!", "Incoming!") : T("¡Se te zafó!", "They got away!"), h.h === "zafa" ? "malo chico2" : "yo chico2", 2.3); if (!MIRA && !muestra && (h.i === me() || h.j === me())) navigator.vibrate?.(h.h === "lanza" ? [40, 30, 60] : 35); }
    if (h.h === "llega") { audio.efecto(h.n ? "llega" : "entra", soy ? 1 : 0.7); for (const s of [-1, 1]) brillos(V(s * 3.4, 3.4, META), 20, CONFETI, { up: 5, spread: 2.6, size: 0.36, life: 1.1 }); if (soy) { navigator.vibrate?.([30, 40, 30, 40, 80]); big(v.duelo ? T("¡Llegaste!", "You made it!") : h.n ? T(`¡${ORD(h.k)}! +${h.n}`, `${ORD(h.k)}! +${h.n}`) : T(`Llegaste en ${ORD(h.k)}`, `You came ${ORD(h.k)}`), 1.5); } else avisa(v.duelo ? T(`¡${arroba(h.i)} llegó!`, `${arroba(h.i)} made it!`) : h.k === 1 ? T(`¡${arroba(h.i)} llegó primero!`, `${arroba(h.i)} is first!`) : `${ORD(h.k)} ${arroba(h.i)}`, 1.2, false); }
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
/** Mientras espera a los demás: las puertas en fácil, con los que ya están (corren solos). */
let bots = null;
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = room.seats.length; ensayo = REGLAS.create(n, (Math.random() * 2 ** 32) >>> 0, t, { level: 1, maldad: maldad() }); REGLAS.advance(ensayo, t); bots = ensayo.players.map((_, j) => (j === me() ? null : crearBot(j, 0.35))); olvida(); deLaSala(copia(REGLAS.view(ensayo)));
}
function practican(t) { const v = eco; let hubo = false; if (!v || v.phase !== "play") return false; const p = v.players[me()]; if (v.ronda > 1 || (p?.out !== null && t - p.out > 1500)) { practica(); return false; } bots.forEach((b, i) => { const d = b?.(v, t); if (d) hubo = REGLAS.move(ensayo, i, { q: ensayo.players[i].q + 1, t, ...d }, t) || hubo; }); return hubo; }
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Set();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
const malo = botonMalo({ T, texto: ["Agarrar", "Grab"], tecla: "K", teclas: ["KeyK", "KeyQ", "ShiftLeft", "ShiftRight"], toca: (e) => { audio.abrir(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); } }, sirve: () => me() >= 0 && !ended });
/** El ratón (solo en computadora): cuánto movió la cámara (`lado`, `alto`) y cuándo fue la última vez. */
const raton = { lado: 0, alto: 0, t: -9e9, no: false }, atrapado = () => Boolean(document.pointerLockElement), sueltaRaton = () => { if (atrapado()) document.exitPointerLock(); };
function controles() { const va = propio() >= 0 && !ended && u === null; $("pad").hidden = !va; malo.muestra(va && maldad()); $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr · <kbd>Espacio</kbd> brincar (dos veces: clavado)", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run · <kbd>Space</kbd> jump (twice: dive)") + (maldad() ? T(" · <kbd>K</kbd> o <kbd>clic derecho</kbd> agarrar y lanzar", " · <kbd>K</kbd> or <kbd>right click</kbd> grab and throw") : "") + `<span id="usa">${T("Haz clic para mover la cámara con el ratón", "Click to look around with the mouse")}</span><span id="esc">${T("<kbd>Esc</kbd> suelta el ratón", "<kbd>Esc</kbd> frees the mouse")}</span>`; if (va && !palo.puesta) palo.reposo(); }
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
/** Tomas (ms desde que empieza): Enies Lobby con el nombre · Blueno sale de una puerta · tres jugadas de muestra y 3, 2, 1. */
const E = { blueno: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.blueno }, entra = crearEntrada(), muestra = crearMuestra(); let u = null;
/** Ms de la toma de Blueno: toca la puerta, la revienta, y el puñetazo a la cámara. */
const ROMPE = 720, PUNO = 3050, SUYA = 3;
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.blueno - 80, chico: T("Las puertas de", "The doors of"), grande: "Enies Lobby" }, fichas: [{ de: E.blueno + ROMPE + 150, a: E.blueno + PUNO - 120, chico: T("CP9 · Fruta Puerta-Puerta", "CP9 · Door-Door Fruit"), grande: "Blueno" }] });
  if (entra.pasa("torre", u, 150)) audio.efecto("llega", 0.6); if (entra.pasa("blueno", u, E.blueno)) { entra.destello("#ffffff", 0.45); view = null; } for (let k = 0; k < 3; k++) if (entra.pasa(`toc${k}`, u, E.blueno + 130 + k * 170)) { audio.efecto("toc"); mundo.toca(SUYA); }
  if (entra.pasa("rompe", u, E.blueno + ROMPE)) { mundo.astillas(SUYA, -1.1); audio.efecto("rompe"); audio.efecto("blueno", 0.7); shake = 1; const p = mundo.sitio[SUYA]; mundo.humo(V(p.x, 0.7, p.z + 0.4), 9, { tipo: "polvo", size: 1, spread: 2, vida: 0.6, cerca: 0.9 }); }
  if (entra.pasa("puno", u, E.blueno + PUNO)) { audio.efecto("blueno"); shake = 1.2; entra.destello("#fff3c4", 0.6); const p = blueno.root.position; mundo.onda(V(p.x, 0, p.z), { r: 3, vida: 0.5, color: "#8fd0f5" }); mundo.humo(V(p.x, 0.1, p.z), 8, { tipo: "polvo", size: 0.8, spread: 2.6, vida: 0.5 }); }
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.7); dichos.clear(); for (const g of guys) g.lejos = true; muestra.reinicia(); view = null; mundo.limpia(); }
  PARTES.slice(1).forEach((de, k) => { if (entra.pasa(`parte${k}`, u, E.muestra + de)) { entra.destello("#ffffff", 0.5); for (const g of guys) g.lejos = true; view = null; mundo.limpia(); } });
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); for (const g of guys) g.lejos = true; mundo.limpia(); view = null; camara.lista = false; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2000 + k * 660)) { big(String(3 - k), 0.62); audio.efecto("cuenta"); }
}
/** Con todo el grupo a la vista, la gente va más grande para que se distinga. */
const tras = () => quien() >= 0 && !ended, enMeta = (v, t) => Boolean(v) && (v.phase === "fin" || (v.phase === "play" && Boolean(v.corte) && t > v.quieta + 900)), grande = () => (ended || tras() || u !== null || sacri.activo() || junto2 ? 1 : 1.35);
let junto2 = false;

// ---------- La gente en cada cuadro ----------
const ESTRELLAS = [];
function estrella(k, pos, a, f = 1) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.renderOrder = 10; scene.add(s); } s.scale.setScalar(0.24 * f); s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.54 * f, pos.y + 1.4 * f + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.36 * f); }
/** Dónde festejan al terminar: quien ganó adelante y los demás a los lados. */
const FOTO = [[0, -2.5], [-1.5, -3.3], [1.5, -3.3], [-2.8, -3.9], [2.8, -3.9], [-1.9, -5.1], [1.9, -5.1], [0, -5.4]];
function gente(v, t, ms, dt, esMuestra) {
  let mareos = 0; const yo = esMuestra ? -1 : propio(), jugando = v.phase === "play", talla = grande(), sombras = [], S = SIZE * talla; let otros = 0;
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo, b = g.base; vacia(g); if (!p.in && v.sac && (v.sac.a === i || v.sac.b === i)) return; // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = p.in && !(u !== null && u >= E.blueno && u < E.muestra); if (p.in && g.fuera) { g.fuera = false; g.lejos = true; } if (!g.root.visible) { g.lejos = true; return; }
    let at = REGLAS.donde(v, i, t), h = hacia(at.f), giro = Math.atan2(h.x, h.z); if (v.phase === "fin") { const k = i === v.gana ? 0 : ++otros, q = FOTO[k] ?? FOTO[7]; at = { ...at, x: q[0], y: 0, z: META + q[1], aire: 0, d: -1 }; }
    const dx = at.x - b.x, dz = at.z - b.z, d = Math.hypot(dx, dz), corr = 1 - Math.exp(-dt * (own ? 34 : 17)), festeja1 = p.fin === "meta" && v.phase !== "fin", caminando = festeja1 && !g.lejos && d > 0.2 && d < 12, va = p.de >= 0 ? guys[p.de] : null;
    if (va && !va.lejos) { b.set(va.base.x, va.base.y, va.base.z); g.lejos = false; } else if (g.lejos || (d > 4.5 && !caminando)) { b.set(at.x, at.y, at.z); g.lejos = false; g.giro = giro; g.rueda = 0; } else if (caminando) { const q = Math.min(1, (dt * 6) / d); b.x += dx * q; b.z += dz * q; b.y += (suelo(b.x, b.z) - b.y) * (1 - Math.exp(-dt * 10)); giro = Math.atan2(dx, dz); } else { b.x += dx * corr; b.z += dz * corr; b.y += (at.y - b.y) * (1 - Math.exp(-dt * (at.aire ? 34 : 24))); }
    const corre1 = jugando && p.out === null, volando = corre1 && p.vu >= 0, pegado = corre1 && !volando && t < p.pg, cargado = corre1 && Boolean(va), carga = corre1 && p.ag >= 0, tirado = corre1 && !pegado && REGLAS.rodando(p, t), sento = tirado && ms < g.sento, rueda = tirado && !sento, aire = Boolean(at.aire) && corre1 && !volando && !pegado && !cargado, panza = corre1 && !tirado && !pegado && !volando && (p.cl || t < p.pa), vel = Math.hypot(p.vx, p.vz), anda = caminando || (corre1 && at.d >= 0 && !paused() && !tirado && !panza && !volando && !pegado && !cargado); let anim = "idle", cara = "open", incl = 0;
    if (v.phase === "fin") { const gana = i === v.gana; anim = gana ? "dance" : "idle"; cara = gana ? "happy" : "cry"; giro = 0; }
    else if (caminando) { anim = "run"; cara = "happy"; }
    else if (p.fin === "meta" || p.ve) { anim = p.ve ? "wave" : p.gano || !jugando ? "cheer" : "wave"; cara = "happy"; giro = 0; }
    else if (p.fin === "corte") { anim = "sit"; cara = "cry"; }
    else if (cargado) { anim = "panic"; cara = "ouch"; giro = va.giro + PI / 2; } else if (volando) { anim = "panic"; cara = "ouch"; giro = Math.atan2(p.vx, p.vz); incl = 1.45 + Math.sin(ms / 55) * 0.08; } else if (pegado) { anim = "stand"; cara = "ouch"; giro = PI; }
    else if (sento) { anim = "sit"; cara = "ouch"; incl = -0.22; giro = PI; } else if (rueda) { anim = "sit"; cara = "ouch"; } else if (panza) { anim = "stand"; cara = p.cl ? "happy" : "ouch"; incl = p.cl ? 1.25 : 1.5; } else if (aire) { anim = "stand"; cara = at.vy < -12 ? "ouch" : "open"; }
    else if (anda) { anim = "run"; cara = carga ? "happy" : "open"; incl = carga ? 0.04 : 0.15; if (ms > g.puff) { g.puff = ms + 170; mundo.humo(V(b.x - h.x * 0.25, b.y + 0.05, b.z - h.z * 0.25), 1, { tipo: "polvo", size: 0.28 * talla, up: 0.4, spread: 0.3, vida: 0.32, cerca: 0.06, alpha: 0.85 }); } } else if (u !== null) anim = i % 2 ? "cheer" : "wave";
    if (anda && !caminando && jugando) { const f = FILAS[p.fi], k = f ? MAPA.enfrente(f, p.x) : -1; if (f && p.z - f.z < MAPA.GRUESO + MAPA.CUERPO + 0.03 && !REGLAS.como(v, k)) mundo.toca(k); } // empuja una puerta que nadie ha abierto: tiembla
    g.giro = corre(g.giro, giro, Math.min(1, dt * (rueda ? 6 : pegado || volando ? 30 : 16))); g.incl = mix(g.incl, incl, 1 - Math.exp(-dt * (panza || volando ? 24 : 12))); g.rueda = rueda ? (g.rueda ?? 0) + dt * 13 : 0; const ap = clamp((ms - (g.plano ?? -999)) / 190), alto = 1 + (aire && !rueda ? clamp(Math.abs(at.vy) / 14) * 0.1 : 0) - Math.sin(PI * ap) * (ap < 1 ? 0.16 : 0);
    let ang = g.rueda + g.incl, c = rueda ? 0.55 * talla : panza ? 0.3 * talla : 0, sube = c, hondo = 1; if (volando) { c = 0.55; sube = 0.34; } if (cargado) { ang = -PI / 2; c = 0.52; sube = 1.5; g.incl = 0; } if (pegado) { const k = 1 - (p.pg - t) / REGLAS.PEGADO; hondo = 0.42; sube = -Math.min(b.y - suelo(b.x, b.z), k * k * 0.35); ang = 0; }
    g.root.position.set(b.x - Math.sin(g.giro) * Math.sin(ang) * c, b.y + sube - Math.cos(ang) * c, b.z - Math.cos(g.giro) * Math.sin(ang) * c); if (pegado) g.root.position.z -= 0.2; if (cargado) g.root.position.y += Math.abs(Math.sin(ms / 85)) * 0.06; g.root.rotation.set(ang, g.giro, 0, "YXZ"); g.root.scale.set(S / Math.sqrt(alto), S * alto, (S / Math.sqrt(alto)) * hondo); if (corre1 && !esMuestra && t < p.inm && !tirado && !pegado && !cargado && !volando) g.root.visible = Math.sin(ms / 36) > -0.5;
    g.anima(anim); g.cara(cara); g.update(anda && !aire ? dt * (carga ? 1.05 : 1.3) : cargado || volando ? dt * 1.6 : dt);
    if (carga) { turn(g, "upperL", Z, 2.75 + Math.sin(ms / 90) * 0.06); turn(g, "upperR", Z, -2.75 - Math.sin(ms / 90) * 0.06); } else if (pegado) { turn(g, "upperL", Z, 1.45); turn(g, "upperR", Z, -1.45); turn(g, "thighL", Z, 0.5); turn(g, "thighR", Z, -0.5); } else if (panza || volando) { turn(g, "upperL", Z, 2.7); turn(g, "upperR", Z, -2.7); } else if (aire && !rueda) { const s = at.vy > 0, br = s ? 2.1 : 1.45 + Math.sin(ms / 45) * 0.18; turn(g, "upperL", Z, br); turn(g, "upperR", Z, -br); turn(g, "thighL", X, s ? -0.75 : -0.3); turn(g, "thighR", X, s ? 0.35 : 0.2); }
    if (tirado) for (let q = 0; q < 3 && mareos < 24; q++) estrella(mareos++, b, ms / 260 + (q * TAU) / 3, talla);
    if (!cargado) sombras.push({ x: b.x, y: b.y, z: b.z }); g.aro.visible = (jugando || v.phase === "intro") && !cargado && p.fin !== "meta"; const y = suelo(b.x, b.z); g.aro.position.set(b.x, y + 0.075, b.z); g.aro.rotation.x = mundo.inclina(b.z); g.aro.scale.setScalar(talla * (1 + Math.max(0, b.y - y) * 0.06)); g.aro.material.opacity = own && aire ? 0.95 : 0.85;
  });
  if (blueno.root.visible) sombras.push({ x: blueno.root.position.x, y: blueno.root.position.y, z: blueno.root.position.z, r: 1.4 }); mundo.sombras(sombras); for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}
/** Alguien se sacrifica: todos aparecen juntos y de frente en la terraza de la torre; al acabar, cada quien sigue donde iba. */
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.islote.visible = false; for (const g of guys) g.lejos = true; view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (esta(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; mundo.islote.visible = true; for (const e of ESTRELLAS) e.visible = false; mundo.sombras([]); } const fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length, O = ISLOTE;
  rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i), f = Math.floor(n / fila), en = f ? rivales.length - fila : fila; vacia(g); g.root.visible = true; if (nueva) { g.root.scale.setScalar(SIZE); g.root.position.set(O.x + (n < 0 ? 0 : ((n % fila) - (en - 1) / 2) * 1.6), 0, O.z + (n < 0 ? 3.5 : -f * 1.7)); g.root.rotation.set(0, 0, 0); g.incl = 0; } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.update(dt); } });
}

// ---------- Blueno y los gigantes ----------
/** Blueno: en la entrada revienta una puerta; en la partida sale de su puerta en el aire cuando alguien abre la suya. */
function anfitrion(w, h, ms, dt) {
  const g = blueno, p = g.root.position; let on = false, anim = "stand", cara = "open", pega = 0, listo = 0, giro = 0, abre = 0, mide = 0, aire = null;
  if (u !== null && u >= E.blueno && u < E.muestra) {
    const m = u - E.blueno, s = mundo.sitio[SUYA], cab = () => V(p.x, p.y + 2.72, p.z); on = m > ROMPE - 60; const q = suave((m - ROMPE - 250) / 500); p.set(s.x, 0, s.z + 0.15 + q * 1.1); pega = m < ROMPE + 420 ? brinco((m - ROMPE + 60) / 120) * (1 - suave((m - ROMPE - 200) / 220)) : m > PUNO ? brinco((m - PUNO) / 110) : 0; listo = suave((m - PUNO + 420) / 300) * (m < PUNO ? 1 : 0); cara = m > PUNO ? "happy" : "open"; anim = m > ROMPE + 500 && m < PUNO - 420 ? "idle" : "stand"; aire = V(s.x, 0, s.z - 1.35); mide = on ? 1 : 0; abre = 1;
    if (m > ROMPE + 560 && m < PUNO - 60) globo("b", T("Unas puertas se abren…", "Some doors open…"), cab(), "grande"); if (m >= PUNO) globo("b", T("…¡y otras te abren la cabeza!", "…and others open your head!"), cab(), "grande");
  } else {
    const q = w?.phase === "play" && !ended && !sacri.activo() ? w.hechos.findLast((x) => x.h === "blueno" && h >= x.t && h - x.t < 1650) : null;
    if (q) { const e = h - q.t, f = MAPA.filaDe(q.k), s = mundo.sitio[q.k], atras = suave((e - 820) / 320); on = e < 1260; pega = brinco(e / 100) * (1 - suave((e - 620) / 200)); cara = "happy"; p.set(s.x, s.y, f.z - 0.75 - atras * 1); aire = V(s.x, s.y, f.z - 1.9); mide = clamp(e / 70) * (1 - suave((e - 1420) / 200)); abre = 1 - suave((e - 1120) / 230); }
  }
  g.root.visible = on && !ended; mundo.puertaAire(aire ?? p, abre, aire && !ended ? mide : 0); if (!g.root.visible) return; g.giro = giro; g.root.rotation.set(pega * 0.16 - listo * 0.1, giro - pega * 0.34 + listo * 0.4, 0, "YXZ"); g.anima(anim); g.cara(cara); g.update(dt); if (g.bones.foreR) g.bones.foreR.scale.setScalar(1 + Math.max(0, pega) * 0.55); if (pega || listo) { turn(g, "upperR", X, -1.5 * pega + 0.7 * listo); turn(g, "upperR", Y, 0.3 * pega); turn(g, "foreR", X, -1.5 * listo); turn(g, "upperL", X, 0.5 * pega - 0.6 * listo); }
}
/** Oimo y Kashii, a los lados: levantan el garrote, avisan con la sombra y pegan. */
function gigantes(w, h, ms, dt) {
  const libre = u !== null && u < E.blueno, c = libre ? 2.9 : w?.phase === "play" && !w.duelo && !ensayo ? REGLAS.cada(w) : 0, alto = mundo.pegan(libre ? u / 1000 : c ? REGLAS.seg(w, h) : 0, c);
  gigas.forEach((g, j) => { const k = clamp(alto[j] / 1.5), da = 1 - k; g.root.visible = mundo.garrotes[j].g.visible = !ended && !sacri.activo(); g.root.rotation.set(da * 0.2, -g.s * (PI / 2 - 0.12), 0, "YXZ"); g.anima("idle"); g.cara(c && da > 0.6 ? "ouch" : "happy"); g.update(dt); for (const b of ["upperL", "upperR"]) { turn(g, b, X, -0.95 - k * 1.25); turn(g, b, Z, b === "upperL" ? -0.32 : 0.32); } });
}

// ---------- Cámara ----------
let view = null, last = performance.now(), toma0 = ""; const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
/** La de atrás. `yaw` = hacia dónde ve: siempre a la meta (0 = +x). */
const camara = { yaw: -PI / 2, lista: false, pos: V(), ve: V(), fov: 60, alto: 0 };
function detras(dt, v) {
  const c = camara, g = guys[quien()], pos = g.base, p = v.players[quien()], aire = Boolean(p.aire) || p.de >= 0, alta = innerHeight > innerWidth, ms = performance.now(), tel = !alta && innerHeight < 480, lejos = MIRA ? 1.1 : 1;
  c.alto = c.lista ? mix(c.alto, pos.y, 1 - Math.exp(-dt * (aire ? (pos.y < c.alto - 1.2 ? 8 : 2.4) : 7))) : pos.y; if (!mia2 || !c.lista) raton.lado = raton.alto = 0; else if (ms - raton.t > 1400 && rumboD >= 0) { const k = Math.exp(-dt * 1.5); raton.lado *= k; raton.alto *= k; }
  const D0 = (alta ? 9.8 : tel ? 7.6 : 9.2) * lejos, A0 = (alta ? 6.1 : tel ? 4.3 : 5) * lejos, L0 = Math.hypot(D0, A0), in0 = clamp(Math.atan2(A0, D0) + raton.alto, 0.14, 1.2), D = L0 * Math.cos(in0), A = L0 * Math.sin(in0), fx = Math.cos(c.yaw + raton.lado), fz = Math.sin(c.yaw + raton.lado), quiere = cam.set(pos.x * 0.86 - fx * D, c.alto + A, pos.z - fz * D), ve = at.set(pos.x * 0.92 + fx * 3.4, c.alto + 0.95, pos.z + fz * 3.4);
  if (!c.lista) { c.pos.copy(quiere); c.ve.copy(ve); c.lista = true; } else { const k = 1 - Math.exp(-dt * (ms - raton.t < 300 ? 26 : 12)); c.pos.x += (quiere.x - c.pos.x) * k; c.pos.z += (quiere.z - c.pos.z) * k; c.pos.y += (quiere.y - c.pos.y) * (1 - Math.exp(-dt * 9)); c.ve.lerp(ve, k); }
  c.fov = alta ? 68 : 56; const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.13; camera.clearViewOffset(); camera.fov = c.fov; camera.aspect = innerWidth / innerHeight; camera.near = 0.2; camera.position.copy(c.pos).add(V(Math.sin(ms / 13) * q, Math.sin(ms / 17) * q, 0)); camera.lookAt(c.ve); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); gigas.forEach((g, j) => { if (g.root.position.z > pos.z + 1.4) g.root.visible = mundo.garrotes[j].g.visible = false; }); mundo.U.corte.value = pos.z + 0.75; /* el gigante que ya pasaste no tapa la cámara */ mundo.U.ojo.value = camera.position.z; guys.forEach((g, i) => { if (i !== propio() && g.root.visible && g.root.position.distanceToSquared(camera.position) < 9) g.root.visible = false; }); // quien corre pegado a la cámara no te tapa
}
/** A quien sigue la cámara acaba de llegar: se ve de frente, con la torre atrás. */
const festeja = (v) => Boolean(v) && v.phase === "play" && quien() >= 0 && v.players[quien()].fin === "meta";
/** Las demás tomas (todo el grupo, la meta, el sacrificio, el podio): x, y, z = a dónde ve · w, h = lo que tiene que caber. */
function toma(v, t) {
  const O = ISLOTE; if (ended) { const n = guys.length; return { id: "podio", x: O.x + (n === 8 || n === 6 ? -0.45 : 0), y: n > 3 ? 2.3 : 1.95, z: O.z, w: n > 6 ? 7.4 : n > 4 ? 6.6 : 6, h: n > 3 ? 5.2 : 4.7, tilt: 0.13, dist: 14, e: 9 }; } const f = v && sacri.foco(), k = ancho(), muchos = v && v.players.filter(esta).length > 5;
  if (f) return f.de === "a" ? { id: "sac", x: O.x, y: 1.1, z: O.z + 2.8, w: 4.3, h: 4.2, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { id: "sac", x: O.x, y: 0.9, z: O.z + (muchos ? 0.8 : 1.3), w: muchos ? 6.6 : 5.4, h: muchos ? 5.4 : 4.9, tilt: 0.46, dist: 14, e: 9 } : { id: "sac", x: O.x, y: 2, z: O.z, w: 5.6, h: 5, tilt: 0.16, dist: 14, e: 7 };
  if (enMeta(v, t) || festeja(v)) { const c = calm ? 0 : Math.sin(performance.now() / 2600) * 0.1; return { id: "meta", x: 0, y: 1.75, z: META - 2.9, w: mix(6.6, 9.8, k), h: 4.9, tilt: 0.15, yaw: c, dist: 9.6, e: 5 }; }
  if (v?.phase === "intro" || !v) return { id: "salida", x: 0, y: 0.95, z: MAPA.SALE.z, w: Math.min(11, 2.6 + guys.length * 1.2), h: 3.8, tilt: 0.26, yaw: PI, dist: 8, e: 5 };
  const zs = v.players.filter((p, i) => REGLAS.juega(v, i)).map((p) => p.z), a = Math.max(META, Math.min(...zs, 2)), b = Math.max(...zs.slice(0, 8), a), cz = clamp((a + b) / 2 - 3, META + 2, -2); return { id: "grupo", x: 0, y: suelo(0, cz) + 0.5, z: cz, w: 14, h: clamp((b - a) * 0.8 + 11, 13, 60), tilt: 0.86, yaw: 0, dist: 60, e: 3 };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.blueno) { const q = calm ? 0.7 : paso(u, 0, E.blueno); return { x: mix(3, 0, q), y: mix(3, 9, q), z: mix(-22, -48, q), w: mix(24, 46, k) + q * 6, h: 30 + q * 8, tilt: 0.3 + q * 0.1, yaw: mix(0.62, 0.12, q), dist: 62, ...libre }; }
  if (u < E.muestra) { const m = u - E.blueno, q = calm ? 0.5 : paso(m, ROMPE, PUNO - 300), z = calm ? 0 : paso(m, PUNO - 80, PUNO + 140), s = mundo.sitio[SUYA]; return { x: s.x + mix(0.1, 0.9, k) * (1 - z), y: 1.5 + z * 0.15, z: s.z + 1, w: mix(4, 8, k) - q * 0.3 - z * 0.7, h: 4 - q * 0.2 - z * 0.5, tilt: 0.06, yaw: 0.3 - q * 0.2 - z * 0.1, dist: 6.6, ...libre }; }
  const s = muestra.s; if (!s) return null; const A = s.players[0], B = s.players[1], f = FILAS[s.k], x = (A.x + B.x) / 2, ya = view ? 0.1 : 1, Q = { x: x * 0.5, y: 1.2, z: Math.min(f.z + 2.2, Math.max(f.z - 1, (A.z + B.z) / 2)) }; seg.x = mix(seg.x, Q.x, ya); seg.y = mix(seg.y, Q.y, ya); seg.z = mix(seg.z, Q.z, ya);
  return { x: seg.x, y: seg.y, z: seg.z, w: mix(6.8, 11.5, k), h: mix(7.4, 6.4, k), tilt: [0.5, 0.42, 0.4][s.k], yaw: [0.34, -0.4, 0.3][s.k], dist: 12 };
}
/** En la prueba, agarrar viene prendido (`&mal=0` lo quita). */
const MALO = HASH.get("mal") !== "0", seg = V();
const raiz = document.documentElement.style; let topes = ""; const pone = (a, b) => { const k = `${a}·${b}`; if (k === topes) return; topes = k; raiz.setProperty("--mapa-top", `${a}px`); raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")); if (marca) { const y = MIRA ? 76 : Math.round(marca.bottom) + 8; pone(y, wide ? 70 : y); } $("subida").style.top = wide || MIRA ? `${Math.round((shown($("say")) || { bottom: 4 }).bottom) + 6}px` : "";
  const p = plano(), free = { top: ended ? 24 : wide ? 10 : MIRA ? 62 : marca ? marca.bottom + 4 : 70, bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : MIRA && marca && !wide ? H - marca.top + 4 : sacri.activo() ? Math.round(H * (H < 480 ? 0.16 : 0.2)) : 8, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 }; shake = Math.max(0, shake - dt * 3); junto2 = !ended && (enMeta(v, t) || festeja(v));
  const mia = v && tras() && !p && !sacri.activo() && v.phase === "play" && !junto2, goal = { yaw: 0, ...free, ...toma(v, t) }, e = goal.e, id = mia ? "mia" : p ? "plano" : goal.id; delete goal.e; delete goal.id; if (id !== toma0) { toma0 = id; view = null; if (!mia) camara.lista = false; } if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  if (mia) detras(dt, v); else { mundo.U.corte.value = p && u >= E.muestra ? view.z + 6 : 9999; mundo.U.ojo.value = 9999; const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.1, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view); camera.near = view.dist > 40 ? 5 : 0.4; camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); if (id === "meta") guys.forEach((g) => { if (g.root.visible && g.root.position.z > META - 0.6 && g.root.position.distanceToSquared(camera.position) < 52) g.root.visible = false; }); } // quien no llegó no tapa a quienes festejan
  etiquetas(v, W, H); pintaGlobos();
}
/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mute", "sacri", "subida"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [], f = grande(), yo = guys[quien()]?.root.position;
  tags.forEach((g, i) => {
    const w = guys[i]; g.hidden = cine || !w.root.visible || Boolean(v?.players[i]?.ve && !ended) || (i === me() && mia2 && v?.phase === "play" && !ensayo && now() - v.sale > 5000 && !sacri.activo()); if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1] + (w.sube ? -18 : 0), w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    const junto = sacri.activo(), l = yo && tras() && !junto ? Math.hypot(o.x - yo.x, o.z - yo.z) : 0; cam.set(o.x, junto ? -0.05 : o.y + 1.62 * f, o.z + (junto ? 0.6 : 0)).project(camera); const x = ((cam.x + 1) / 2) * W, y = ((1 - cam.y) / 2) * H, a = g.offsetWidth, h = g.offsetHeight;
    if (cam.z > 1 || x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 20 || l > 16) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: junto ? y : y - h, w: a, h, orden: i === quien() ? 0 : 1 });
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
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, l = f.children[2], k = orden.indexOf(i), antes = Number(n.textContent); if (antes !== p.score) { pon(n, String(p.score)); n.className = ""; void n.offsetWidth; n.className = p.score > antes ? "sube" : "baja"; } pon(l, k < 0 || t < v.sale + 1500 ? "" : v.corte && !v.duelo ? (p.gano ? `+${p.gano}` : "") : ORD(k + 1)); l.className = p.fin === "meta" ? "meta" : ""; f.classList.toggle("va", top > 0 && p.score === top); f.classList.toggle("mira", (!p.in || p.ve) && v.phase === "play" && !v.corte); });
}
/** El camino de la salida a la meta: por dónde va cada quien y cuántas filas faltan. */
function subida(v, t) {
  const on = Boolean(v) && !ended && !sacri.activo() && !enMeta(v, t) && !ensayo && u === null && v.phase === "play"; $("subida").hidden = !on; if (!on) return; if (!$("filas").firstChild) $("filas").append(...FILAS.map((f) => { const e = el("i"); e.style.left = `${((-f.z / TOTAL) * 100).toFixed(1)}%`; return e; })); FILAS.forEach((f, i) => $("filas").children[i].classList.toggle("ya", Array.from({ length: f.n }, (_, j) => f.base + j).some((k) => v.rotas[k] !== undefined)));
  v.players.forEach((p, i) => { const q = cuentas[i]; q.hidden = !p.in || p.ve; if (!q.hidden) q.style.left = `${(p.fin === "meta" ? 100 : clamp(-p.z / TOTAL) * 100).toFixed(1)}%`; q.classList.toggle("sigo", i === quien()); });
  const own = v.players[propio()], k = own && REGLAS.juega(v, me()) ? REGLAS.carrera(v).indexOf(me()) + 1 : 0; pon($("vas"), v.duelo ? T("Desempate", "Tiebreaker") : T(`Ronda ${v.ronda}/${v.rondas}`, `Round ${v.ronda}/${v.rondas}`)); pon($("lugar"), k && t > v.sale + 1500 && !v.corte ? T(`Vas ${ORD(k)}`, `You're ${ORD(k)}`) : "");
}
/** Qué sigue: sale un momento, solo en la primera ronda. */
const PISTAS = { 0: ["¡Escoge una puerta!", "Pick a door!"], 1: ["Si te adelantas, enseñas el camino", "Go first and you show the way"], 3: ["¡Cuidado con los garrotes!", "Watch out for the clubs!"], 4: ["¡Cada vez hay menos puertas!", "Fewer doors each time!"], 6: ["¡La última fila!", "Last row!"], 7: ["¡A la meta!", "To the finish!"] };
let musica = "", filaYo = -1, filaT = 0;
function script(v, t) {
  marcador(v, t); const own = v?.players[propio()]; if (!v || ended || ensayo) return; if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  const TITULO = T("¡Encuentra la puerta buena!", "Find the right door!"), SUB = T("Ganan los primeros en llegar", "First ones there score");
  if (v.phase === "intro") { const m = u - E.muestra; if (m < 0) return say(""); if (m > MFIN) return say(TITULO, v.rondas > 1 ? T(`${v.rondas} rondas · ganan los primeros en llegar`, `${v.rondas} rounds · first ones there score`) : SUB); return m < PARTES[1] ? say(T("Unas se rompen… ¡y otras no!", "Some break… some don't!"), T("Quien va atrás ya sabe por dónde", "Whoever's behind now knows the way")) : m < PARTES[2] && v.maldad ? say(T("Agarra a alguien… ¡y lánzalo!", "Grab someone… and throw them!"), T("Que esa persona pruebe la puerta por ti", "Let them test the door for you")) : m < PARTES[2] ? say(T("Brinca dos veces: ¡clavado!", "Jump twice: dive!"), T("Llegas antes, pero caes de panza", "You get there sooner, but land on your belly")) : v.level > 1 ? say(T("Y atrás de alguna está Blueno", "And Blueno hides behind one"), T("A quien la abre le suelta un puñetazo", "Whoever opens it gets punched")) : say(T("¡Y a correr a la meta!", "Then race to the finish!"), SUB); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000), quedan = REGLAS.cupo(v) - REGLAS.llegaron(v), ultima = v.ronda >= v.rondas && !v.duelo;
    if (falta > 0) { if (falta !== countdown && falta < 4) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return t < v.sale ? (v.duelo ? say(T("¡Desempate! Quien llegue primero gana", "Tiebreaker! First one there wins"), v.duelo.map(arroba).join(T(" contra ", " vs "))) : say(ultima && v.rondas > 1 ? T("¡Última ronda!", "Last round!") : T(`Ronda ${v.ronda}`, `Round ${v.ronda}`), T("Las puertas buenas ya son otras", "The right doors have changed"))) : say(T("¡Seguimos!", "Back to it!"), ""); }
    if (al(`ya${v.ronda}`, t, v.sale, 1200)) { big(T("¡Corran!", "Run!"), 1); audio.efecto("ya"); filaYo = -1; } const modo = v.corte ? "calma" : (quedan === 1 && REGLAS.cupo(v) > 1) || v.duelo || (own && own.out === null && own.fi >= 5) ? "casi" : "juego"; if (musica !== modo) audio.ponte((musica = modo));
    if (v.corte) {
      if (t < v.quieta + 900) return say(""); if (al(`co${v.ronda}`, t, v.quieta + 900, 1200)) audio.efecto("fin"); const l = v.players.map((_, i) => i).filter((i) => v.players[i].gano).sort((a, b) => v.players[a].lug - v.players[b].lug); if (!l.length) return say(T("Nadie corrió", "Nobody ran"), ""); if (v.duelo) return say(T(`¡${arroba(l[0])} ganó el desempate!`, `${arroba(l[0])} wins the tiebreaker!`), "");
      return say(v.players[l[0]].fin === "meta" ? T(`Primer lugar: ${arroba(l[0])}`, `First place: ${arroba(l[0])}`) : T(`Quien más avanzó: ${arroba(l[0])}`, `Got the farthest: ${arroba(l[0])}`), t > v.corte - 2300 && v.ronda >= v.rondas && REGLAS.sigue(v) ? T("¡Hay empate! Sigue el desempate", "It's a tie! Tiebreaker next") : l.map((i) => `+${v.players[i].gano} ${arroba(i)}`).join(" · "));
    }
    if (!v.duelo && quedan === 1 && REGLAS.cupo(v) > 1 && al(`uno${v.ronda}`, t, Math.max(...v.players.map((p) => (p.fin === "meta" ? p.out : 0))) + 1300, 1200)) avisa(T("¡Queda 1 lugar!", "1 spot left!"), 1.2, false);
    if (own && !own.in) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), T("Regresas en la siguiente ronda", "You're back next round")); if (own && own.ve) return say(v.duelo.map(arroba).join(T(" contra ", " vs ")), T("Tú miras este desempate", "You're watching this tiebreaker"));
    if (own?.de >= 0) return say(T(`¡${arroba(own.de)} te trae cargando!`, `${arroba(own.de)} is carrying you!`), T("Pícale a Brincar para zafarte", "Mash Jump to break free"));
    if (own && own.out !== null) return say(ojo >= 0 ? arroba(ojo) : "", ojo >= 0 ? T("Va adelante", "In the lead") : ""); if (!own) return ojo >= 0 && t > v.sale + 2500 ? say(arroba(ojo), lente.por === "mano" ? "" : T("Va adelante", "In the lead")) : say(TITULO, SUB);
    if (own.fi > filaYo) { filaYo = own.fi; filaT = t; } const q = PISTAS[filaYo]; return q && t - filaT < 2600 && v.ronda === 1 && !(filaYo === 3 && !REGLAS.cada(v)) ? say(T(...q), "") : say("");
  }
  if (v.phase === "fin") { const w = v.gana; if (al("fin", t - v.at, 0)) { musica = ""; audio.ponte("nada"); audio.efecto("fin"); big(w === propio() ? T("¡Ganaste!", "You won!") : T(`¡${arroba(w)} ganó!`, `${arroba(w)} wins!`), 2.2); for (let k = 0; k < 4; k++) setTimeout(() => brillos(guys[w].base.clone().add(V(0, 1.8, 0)), 22, CONFETI, { up: 5, spread: 2.6, size: 0.36, life: 1.3 }), k * 380); } return say(T(`Juntó ${pajs(v.players[w].score)}`, `Got ${pajs(v.players[w].score)}`), ""); }
}
/** A quién agarrarías ahorita: un aro dorado a sus pies, y el botón late. Ya que lo cargas, el botón lanza. */
const objetivo = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.66, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: "#ffd23a", transparent: true, depthWrite: false })); objetivo.renderOrder = 4; objetivo.visible = false; scene.add(objetivo);
function guia(v, t) {
  const p = v?.players[propio()], on = Boolean(p) && v.phase === "play" && !ended && !paused() && !v.corte && u === null && REGLAS.juega(v, me()), yo = on && v.maldad ? p : null, sirve = yo && REGLAS.puede(v, me(), t), w = sirve && yo.ag < 0 ? REGLAS.apunta(v, me(), t) : -1; objetivo.visible = w >= 0; if (w >= 0) { const o = guys[w].base; objetivo.position.set(o.x, suelo(o.x, o.z) + 0.1, o.z); objetivo.rotation.x = mundo.inclina(o.z); objetivo.scale.setScalar(1 + Math.sin(performance.now() / 90) * 0.08); }
  const trae = Boolean(yo && yo.ag >= 0); pon(malo.nodo.querySelector("b"), trae ? T("¡Lanzar!", "Throw!") : T("Agarrar", "Grab")); malo.pinta(w >= 0 || trae, !yo || REGLAS.caido(yo, t), trae ? 1 - clamp((yo.agT - t) / REGLAS.CARGA) : yo ? clamp((yo.agR - t) / REGLAS.OTRA) : 0);
  const pegaB = $("pega"), vuela = Boolean(on && p.aire && !p.cl && t > p.co && !REGLAS.caido(p, t)), preso = Boolean(on && p.de >= 0); pon(pegaB.lastElementChild, preso ? T("¡Zafarte!", "Break free!") : vuela ? T("¡Clavado!", "Dive!") : T("Brincar", "Jump")); pegaB.classList.toggle("ya", preso); pegaB.classList.toggle("ban", vuela && !preso); if (v?.phase === "play" && !ensayo && t - v.at > 15000) $("teclas").hidden = true; pegaB.classList.toggle("no", !on || (REGLAS.caido(p, t) && !preso));
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = practican(t); while (ensayo && (w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") { practica(); break; } } if (hubo && ensayo) deLaSala(copia(REGLAS.view(ensayo))); }
  const t = base && base.phase === "play" && now() < base.wait && base.wait !== base.sale ? base.wait : now(); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); sigue(v, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? muestra.en(m, guys.length, Boolean(v.maldad)) : null, [w, h] = mv ? [mv, m - PARTES[mv.k]] : [v, t]; reune(room.pausedAt ? 0 : dt);
  if (w) mundo.puertas(u !== null && u >= E.blueno + ROMPE && u < E.muestra ? ROTA : w, color); if (!paused()) { gigantes(w, h, ms, dt); anfitrion(w, h, ms, dt); } else if (sacri.activo()) { blueno.root.visible = false; mundo.puertaAire(ISLOTE, 0, 0); for (const g of gigas) g.root.visible = false; }
  if (v && !paused()) { if (!ended) { novedades(w, h, mv ? `m${mv.k}` : ""); gente(w, h, ms, dt, Boolean(mv)); } else guys.forEach((g) => g.update(dt)); }
  else if (!v) { junto2 = false; guys.forEach((g, i) => { const n = guys.length, q = n < 2 ? 0 : (i / (n - 1) - 0.5) * Math.min(9.6, 1.5 * (n - 1)); g.base.set(q, 0, MAPA.SALE.z); g.root.scale.setScalar(SIZE); g.root.position.copy(g.base); g.root.rotation.set(0, PI, 0); g.anima("idle"); g.update(dt); vacia(g); }); mundo.sombras(guys.map((g) => ({ x: g.base.x, y: 0, z: g.base.z }))); }
  subida(v, t); script(v, t); frameCamera(dt, v, t); guia(v, t); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}
const ROTA = { rotas: { [SUYA]: 1 }, marcas: {} };

// ---------- Arranque ----------
function stop(text) { ended = true; sueltaRaton(); $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() {
  const suyos = [blueno, ...gigas, ...guys]; mundo.llena(); mundo.islote.visible = true; estrella(0, V(0, 1, 0), 0); for (const g of suyos) { sinSombra(g); g.root.visible = false; } for (const g of guys) g.aro.visible = true; stage.encuadre({ at: V(), width: 80, height: 80, dist: 110 }, { top: 0, bottom: 0, left: 0, right: 0 }); camera.position.set(24, 52, 60); camera.lookAt(0, 0, -45); camera.updateMatrixWorld(); stage.renderer.render(scene, camera);
  await stage.calienta(crew, suyos, mundo.DIBUJOS); for (const g of suyos) sinSombra(g); mundo.limpia(); mundo.islote.visible = false; mundo.puertaAire(ISLOTE, 0, 0); ESTRELLAS[0].visible = false; blueno.root.visible = false; for (const g of gigas) g.root.visible = true; for (const g of guys) { vacia(g); g.root.visible = true; } mundo.puertas(base ?? { rotas: {}, marcas: {} }, color); view = null; camara.lista = false;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, rondas = Number(HASH.get("rondas")) || REGLAS.RONDAS_YA, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto,@caro,@leo").split(",").slice(0, REGLAS.MAX), m = { t: "s", me: own, level, status: "waiting", maldad: MALO, error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, rondas, maldad: MALO, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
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
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([blueno, ...gigas, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, hora: () => now(), get guys() { return guys; }, stage, project, R, camara, muestra, get mundo() { return mundo; }, get view() { return view; }, get blueno() { return blueno; }, get gigas() { return gigas; }, get u() { return u; }, set ritmo(k) { hora(); ritmo = k; } };
