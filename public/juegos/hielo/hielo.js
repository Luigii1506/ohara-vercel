// «El hielo de Aokiji»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en hielo-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&n=3][&p=3][&lag=160][&bucle=1][&ya=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres; n = rondas, p = pisos)
// Palanca (o WASD / flechas) y un solo botón (Espacio): Brincar; otra vez en el aire, lanzarse.
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso lo tuyo se ve al instante. Que alguien
// cayó al mar solo se enseña cuando la sala ya lo dijo o ya pasó `SEGURO`: nadie se cae y luego «regresa».
// Dos formas de verlo: la tuya (como en Fall Guys: la cámara va atrás y arriba de ti y la giras con el ratón o con el dedo derecho; los pisos de arriba no se dibujan) y la general (OBS y quien ya cayó: todos los pisos separados y a la vista).
import * as THREE from "three";
import * as REGLAS from "./hielo-reglas.js";
import * as audio from "./hielo-audio.js";
import { crearBot, crearBots } from "./hielo-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { acercar } from "../motor/golpe.js";
import { calm, crearEscena } from "../motor/escena.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
const CONFETI = ["#ffc53a", "#8fdcff", "#2c80ea", "#2fae4c", "#ffffff"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.56, ALTO = 1.32, { hacia, vivo: esta, pisosDe, FILA, ANCHO } = REGLAS;
let mundo, crew, kuzan, guys = [], podio = [], mio, meta, shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], fichas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `ensayo` = la práctica mientras esperas. */
let base = null, eco = null, mios = [], qn = 0, ensayo = null; const dichos = new Set();
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
/** `general` = se ven todos los pisos a la vez · `piso` = el mío. */
let general = MIRA, piso = 0; const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
function cuenta(t) {
  if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); return eco;
}
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };
/** Que alguien cayó al mar se enseña hasta que la sala lo confirma (o ya pasó `SEGURO`): por un tirón del internet a lo mejor sí brincó. Lo tuyo, al instante. */
const SEGURO = 260, seguro = (h, t, muestra) => muestra || ensayo || h.i === propio() || t - h.t >= SEGURO || Boolean(base?.hechos.some((q) => q.key === h.key)), afuera = (v, i, t, muestra) => v.players[i].out !== null && (muestra || ensayo || i === propio() || t - v.players[i].out >= SEGURO || (base?.players[i] ?? {}).out !== null);
/** En qué piso va (o a cuál está cayendo). */
const pisoDe = (v, p) => (p.c ? Math.min(pisosDe(v) - 1, p.c.de + 1) : p.p);

// ---------- La gente ----------
const ROPA = TRAJES.camel.ropa, mueveCuerpo = (g, dt) => g.update(dt);
function muneco(g, i, c) { g.root.scale.setScalar(SIZE); scene.add(g.root); g.disco = mundo.disco(c); g.sombra = mundo.sombra(0.4); g.cubo = mundo.crearCubo(); scene.add(g.disco, g.sombra); return Object.assign(g, { i, giro: 0, puff: 0, lejos: true, visto: {}, tag: V(0, ALTO), abajo: true }); }
function quita(g) { scene.remove(g.root, g.disco, g.sombra, g.cubo); }
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) quita(g); for (const id of ["tags", "marca"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null; $("marca").className = `m${room.seats.length}`;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i), g = muneco(crew.crear({ color: c, ropa: ROPA, traje: s.traje }), i, c); guys.push(g);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("div", { className: "pisos", innerHTML: "<u></u>".repeat(3) }), el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
  if (me() >= 0) mio.material.color.set(color(me())).lerp(new THREE.Color("#ffffff"), 0.4);
}
let armado = false; const casa = { k: V(-0.55, 0, 0.55), bici: V(0.1, 0, -0.95), camel: V(1.25, 0, 0.75) }, KS = 1.12;
function arma() {
  if (armado) return; armado = true; mundo = crearMundo(stage); kuzan = crew.crear({ color: "#ffffff", ropa: TRAJES.aokiji.ropa }); kuzan.root.scale.setScalar(KS); kuzan.sombra = mundo.sombra(0.8); mundo.lugar.add(kuzan.root, kuzan.sombra); enCasa();
  const anillo = (map, n) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })); m.visible = false; m.renderOrder = n; scene.add(m); return m; }, pinta = (f) => { const e = Object.assign(document.createElement("canvas"), { width: 192, height: 192 }), x = e.getContext("2d"); x.lineCap = "round"; for (const [col, w] of [["#0d2238", 26], [null, 14]]) f(x, col, w); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const circ = (col0) => (x, col, w) => { x.strokeStyle = col ?? col0; x.lineWidth = w; x.beginPath(); x.arc(96, 96, 76, 0, 7); x.stroke(); }; mio = anillo(pinta(circ("#ffffff")), 3); mio.scale.setScalar(0.52);
  /** Dónde vas a caer: aro blanco con palomita de punto = hay hielo · rojo con tache = hoyo (no depende solo del color). */
  meta = anillo(pinta((x, col, w) => { circ("#ffffff")(x, col, w); x.fillStyle = col ?? "#ffffff"; x.beginPath(); x.arc(96, 96, col ? 25 : 18, 0, 7); x.fill(); }), 4); meta.si = meta.material.map; meta.no = pinta((x, col, w) => { circ("#ff5a3c")(x, col, w); x.beginPath(); for (const s of [-1, 1]) { x.moveTo(96 - 30, 96 - 30 * s); x.lineTo(96 + 30, 96 + 30 * s); } x.stroke(); }); meta.scale.setScalar(0.5);
}
/** Aokiji, la bicicleta y Camel en su columna de hielo. */
function enCasa() { const m = mundo; m.lugar.add(m.bici.g, m.camel.g, kuzan.root, kuzan.sombra); m.bici.g.position.copy(casa.bici); m.bici.g.rotation.set(0, 0, 0); m.camel.g.position.copy(casa.camel); m.camel.g.rotation.set(0, -0.25, 0); kuzan.root.position.copy(casa.k); kuzan.root.rotation.set(0, 0, 0); kuzan.root.scale.setScalar(KS); kuzan.sombra.visible = true; kuzan.sombra.position.copy(casa.k).setY(0.012); m.camino.visible = false; m.lugar.visible = true; }

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("medio", (eco?.phase === "play" || eco?.phase === "fin") && !/^\d$/.test(text)); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 14) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techoAlto() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const abajoDe = () => { const v = (e) => (e.hidden ? 0 : e.getBoundingClientRect().bottom), m = $("marca").getBoundingClientRect(); return innerWidth >= innerHeight || m.top > innerHeight / 2 ? v($("say")) : Math.max(v($("marca")), v($("say"))); };
const techoAlto = () => (document.documentElement.classList.contains("cine") ? 8 : abajoDe());
const prende = (g, on) => { g.apagado = !on; for (const o of g.root.children) o.visible = on; }, vacia = (g) => { g.disco.visible = g.sombra.visible = g.cubo.visible = false; g.tag.set(0, ALTO, 0); if (g.apagado) prende(g, true); };
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan en la ronda que sigue. */
const otraRonda = () => { const v = playing(); return Boolean(v) && v.ronda < v.rondas && !v.duelo; };
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["de esta ronda", "for this round"], regreso: () => (otraRonda() ? T("Regresas en la siguiente ronda", "You're back next round") : ""), suelta: (i) => vacia(guys[i]), esconde: (i) => { vacia(guys[i]); if (i === me()) mio.visible = meta.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));


function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T(`El hielo que pisas se rompe y ya no regresa: gana la última persona que no se cae. Correr gasta más hielo que brincar. Toca otra vez en el aire para lanzarte.${tactil ? " Desliza del lado derecho para girar la cámara." : ""} Practica mientras empieza.`, `The ice you step on breaks and won't come back: last one standing wins. Running breaks more ice than jumping. Tap again in the air to dive.${tactil ? " Swipe on the right side to turn the camera." : ""} Practice while you wait.`) })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "punto" : "puntos"}`, `${p.score} ${p.score === 1 ? "point" : "points"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = rank[1]?.score === won.score;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: T("Empate: ganó la ronda de desempate", "Tied: won the tiebreaker") })] : []), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big"]) $(id).hidden = true; $("panel").hidden = false; said = ""; mio.visible = meta.visible = false; entra.destello("#e8f8ff", 0.8); view = null; mundo.limpia(); mundo.escena(null); mundo.separa(3.2); mundo.sol(0.75, true); mundo.pisosVisibles(false); mundo.lugar.visible = false; mundo.rey.position.set(1.5, -1.2, -27);
  // Aokiji se lleva a quien ganó en su bicicleta; los demás, en su cubo de hielo: segundo y tercero a los lados, los otros al frente (atrás los tapaba la bicicleta)
  const Yo = mundo.nivel, m = mundo; m.mar.add(m.bici.g, m.camel.g, kuzan.root); m.bici.g.position.set(0.25, 0.04, 0); m.camino.visible = true; m.caminoM.uniforms.a.value = -44; m.caminoM.uniforms.b.value = 3.3; monta(0.25); m.camel.g.position.set(2.5, 0.04, 0.55); m.camel.g.rotation.y = -0.45;
  const atras = rank.length - 3; rank.forEach((p, k) => {
    const g = guys[p.seat]; vacia(g); g.root.visible = true; g.puesto = k; if (!k) { g.root.scale.setScalar(0.8); g.root.rotation.set(0, 0.12, 0); g.anima("stand"); g.cara("happy"); g.podio = V(0.25 - 1.28, Yo + 1.13, 0.06); g.root.position.copy(g.podio); return; }
    const x = k < 3 ? [0, -2.35, 2.35][k] : (k - 3 - (atras - 1) / 2) * (atras > 3 ? 1.42 : 1.7), z = k < 3 ? 1.1 : 3.5 + ((k - 3) % 2 && atras > 3 ? 0.7 : 0), S = k < 3 ? 0.66 : 0.5; g.podio = V(x, Yo - 0.12, z); g.root.position.copy(g.podio); g.root.scale.setScalar(S); g.root.rotation.set(0, k < 3 ? [0, 0.3, -0.3][k] : 0, 0); g.cubo.visible = true; g.cubo.position.copy(g.podio); g.cubo.scale.setScalar(S); g.cubo.rotation.y = g.root.rotation.y; g.anima("stand"); g.cara(k === rank.length - 1 ? "cry" : k < 3 ? "cat" : "ouch"); if (k > 2) tags[p.seat].classList.add("mini");
  });
  audio.ponte("calma"); audio.volumen(0.14); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) * 1.4 - 1.6, Yo + 3.4, 1.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420); setTimeout(() => audio.efecto("timbre"), 1500);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
/** Aokiji pedaleando, viendo hacia +x (dentro de `mar`). */
function monta(x) { kuzan.root.position.set(x - 0.42, 0.72, 0); kuzan.root.rotation.set(0.1, PI / 2, 0, "YXZ"); kuzan.root.scale.setScalar(KS * 0.86); kuzan.sombra.visible = false; }
function pedalea(ms, dt, vel = 6) { const g = kuzan; g.anima("sit"); g.update(dt); const a = mundo.bici.pie; turn(g, "upperL", X, -0.95); turn(g, "upperR", X, -0.95); turn(g, "head", Y, -0.75); turn(g, "thighL", X, Math.sin(a) * 0.3); turn(g, "thighR", X, -Math.sin(a) * 0.3); rueda += dt * vel; mundo.bici.rueda(rueda); }
let rueda = 0;

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; arma(); const antesK = seats.key; seats(); if (vivo && antesK !== seats.key) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.6 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = `${v.phase}·${v.ronda}·${v.duelo}`; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; base = eco = null; dichos.clear(); suena.clear(); lejos(); for (const g of guys) g.root.visible = true; }
/** Lo que sigue se ve desde donde está cada quien, sin caminar ni caer hasta ahí. */
const lejos = () => { for (const g of guys) { g.lejos = true; g.visto = {}; } };
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; tags.forEach((t) => t.classList.remove("out")); if (v.phase !== "fin" && v.phase !== "play") lejos();
  if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); } if (v.phase === "lista" || v.phase === "empate") { suena.clear(); mundo.limpia(); mundo.sol(0); if (antes) corte(); view = null; } if (v.phase === "play") { suena.clear(); dichos.clear(); }
  if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Lo que acaba de pasar: se ve y se oye una vez. */
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio();
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key) || !seguro(h, t, muestra)) continue; dichos.add(key); if (!vivo || t - h.t > 1100) continue; despierta = performance.now() + 1700;
    if (h.i === yo) { navigator.vibrate?.([90, 40, 200]); big(h.by !== null && h.by !== undefined ? T(`¡${arroba(h.by)} te dejó sin piso!`, `${arroba(h.by)} took your floor!`) : T("¡Te quedaste sin piso!", "You ran out of floor!"), 1.5, true); }
    else if (h.by === yo && yo >= 0) { big(T(`¡${arroba(h.i)} cayó en tu hoyo!`, `${arroba(h.i)} fell in your hole!`), 1.2); audio.efecto("punto"); navigator.vibrate?.([20, 30, 70]); } else if (yo >= 0 && esta(v.players[yo])) audio.efecto("punto");
    if (muestra || ensayo || h.i === yo || h.by === yo) continue; if (h.n === 2 && v.players.filter((p) => p.in).length > 2) { big(T("¡Quedan 2!", "2 left!"), 1.3); audio.efecto("quedan"); } else if (h.n === 1) { const w = v.players.findIndex(esta); if (w === yo && yo >= 0) big(T("¡Nada más quedas tú!", "You're the last one!"), 1.5); }
  }
}
/** Se rompió un hielo: sus pedazos y su sonido (fuerte solo el tuyo: con 8 personas, si suenan todos es puro ruido). */
function seRompe(q, h, quien, porSol) { if (!general && q < piso) return; mundo.truena(q, h, porSol ? 0.5 : 1); if (porSol) return; const yo = u === null ? propio() : -1; audio.efecto("truena", quien === yo && yo >= 0 ? 0.75 : yo < 0 ? 0.2 : q === piso ? 0.16 : 0.05); }
/** El sol y los anillos que se derriten: una vez cada cosa. */
function amanece(v, t) {
  if (v.phase !== "play" || !v.sol || ensayo) return; mundo.sol(t >= v.sol ? 1 : clamp((t - v.sol + 6000) / 6000) * 0.35); if (al("sol", t, v.sol)) { big(T("¡Sale el sol!", "The sun is up!"), 1.4); audio.efecto("sol"); despierta = performance.now() + 2200; } if (t >= v.sol && !suena.has("musicasol")) { suena.add("musicasol"); audio.ponte("sol"); }
  for (let k = v.R; k >= 0; k--) if (al(`a${k}`, t, REGLAS.derrite(v, k))) { audio.efecto("anillo", 0.8); shake = Math.max(shake, 0.5); }
}

// ---------- Correr y el botón ----------
let rumboD = -1, pegaYa = 0, mandado = 0;
function manda(t, g) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g } : {}) }; mandado = performance.now(); if (ensayo) { REGLAS.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(REGLAS.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: el botón y lo que cambió. Un toque un poco antes de caer (o de pararse) se guarda y sale en cuanto se puede. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || t >= v.until || !esta(p) || ended) { pegaYa = 0; return; } const ms = performance.now();
  rumbea(); if (pegaYa) { const b = REGLAS.boton(v, p, t); if (b === 1 || b === 2) { pegaYa = 0; return manda(t, b); } if (b === null || ms - pegaYa > 280) pegaYa = 0; } if (rumboD !== p.d && ms - mandado > (rumboD < 0 ? 25 : 60)) manda(t, 0);
}

const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: el mismo hielo, que aquí se vuelve a congelar; quien cae al mar vuelve a caer del cielo. */
let bots = null;
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = room.seats.length; ensayo = REGLAS.create(Math.max(n, REGLAS.MIN), (Math.random() * 2 ** 32) >>> 0, t, { level: 1, practica: true }); ensayo.players.length = n; REGLAS.advance(ensayo, t); REGLAS.advance(ensayo, t); bots = ensayo.players.map((_, j) => (j === me() ? null : crearBot(j, 0.35))); olvida(); deLaSala(copia(REGLAS.view(ensayo)));
}
function practican(t) { const v = eco; let hubo = false; if (!v || v.phase !== "play") return false; bots.forEach((b, i) => { const d = b?.(v, t); if (d) hubo = REGLAS.move(ensayo, i, { q: ensayo.players[i].q + 1, t, ...d }, t) || hubo; }); return hubo; }
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Set();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() { const va = propio() >= 0 && !ended && u === null && (!general || Boolean(ensayo)); $("pad").hidden = !va; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr · <kbd>Espacio</kbd> brincar (dos veces: lanzarte)", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run · <kbd>Space</kbd> jump (twice: dive)") + `<span id="usa">${T("Haz clic para mover la cámara con el ratón", "Click to look around with the mouse")}</span><span id="esc">${T("El <kbd>clic</kbd> también brinca · <kbd>Esc</kbd> suelta el ratón", "<kbd>Click</kbd> also jumps · <kbd>Esc</kbd> frees the mouse")}</span>`; if (va && !palo.puesta) palo.reposo(); }
/** Hacia dónde apunta el dedo o las teclas, visto desde la cámara. */
function rumbea() {
  let x = 0, y = 0; if (palo.puesta) { if (Math.hypot(palo.dx, palo.dy) >= 9) { x = palo.dx; y = palo.dy; } } else { const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0); x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"); y = h("KeyS", "ArrowDown") - h("KeyW", "ArrowUp"); }
  if (!x && !y) return void (rumboD = -1); const c = Math.cos(camara.yaw), s = Math.sin(camara.yaw); rumboD = REGLAS.rumbo(-c * y - s * x, -s * y + c * x);
}
const golpea = (on) => { $("pega").classList.toggle("on", on); if (on) pegaYa = performance.now(); };
/** Ya no hay dedos en la pantalla: el botón no puede seguir apretado. */
function sinDedos() { if (deDedo.size) golpea(false); deDedo.clear(); voltea = null; }
/** La cámara se gira con el ratón (el primer clic lo atrapa; ya atrapado, el clic brinca) o, en el teléfono, con el dedo derecho. */
let voltea = null, sinLock = false; const atrapado = () => Boolean(document.pointerLockElement), sueltaRaton = () => { if (atrapado()) document.exitPointerLock(); }, gira = (dx, dy, k) => { camara.yaw = (camara.yaw + dx * k) % TAU; camara.sube = clamp(camara.sube + dy * k * 0.8, -0.36, 0.7); camara.mano = performance.now(); };
addEventListener("pointerdown", (e) => {
  if (atrapado() || e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); }
  window.focus(); if (e.isPrimary) { sinDedos(); palo.suelta(); } if (e.target.closest?.("#pega")) { if (me() < 0 || ended) return; deDedo.add(e.pointerId); return golpea(true); }
  if (me() >= 0 && !ended && e.pointerType === "mouse") { const q = !sinLock && !$("pad").hidden ? document.body.requestPointerLock?.() : null; q?.catch?.(() => (sinLock = true)); return void (voltea = { id: e.pointerId, x: e.clientX, y: e.clientY }); } // si el navegador no deja atraparlo, se arrastra
  if (me() >= 0 && !ended && e.clientX > innerWidth * 0.56) return void (voltea = { id: e.pointerId, x: e.clientX, y: e.clientY }); palo.abajo(e);
}, { passive: false });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { if (voltea?.id === e.pointerId) voltea = null; if (deDedo.delete(e.pointerId)) golpea(false); });
addEventListener("pointermove", (e) => { if (atrapado()) { if (e.pointerType === "mouse") gira(e.movementX, e.movementY, 0.0026); return; } if (voltea?.id !== e.pointerId) return; gira(e.clientX - voltea.x, e.clientY - voltea.y, 0.0075); voltea.x = e.clientX; voltea.y = e.clientY; }, { passive: true });
addEventListener("mousedown", (e) => { if (atrapado() && !e.button && me() >= 0 && !ended) golpea(true); }); addEventListener("mouseup", (e) => { if (atrapado() && !e.button) golpea(false); });
document.addEventListener("pointerlockchange", () => { voltea = null; document.body.classList.toggle("raton", atrapado()); if (!atrapado()) golpea(false); });
const GOLPE = new Set(["Space", "KeyJ", "Enter", "KeyE"]);
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey) return; const a = GOLPE.has(e.code), m = /^(Key[WASD]|Arrow)/.test(e.code); if (!a && !m) return; if (e.target.closest?.("#sonidos,#sacri,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (a) golpea(true); else { teclas.add(e.code); rumbea(); } });
addEventListener("keyup", (e) => { if (GOLPE.has(e.code)) golpea(false); if (teclas.delete(e.code)) rumbea(); });
addEventListener("blur", () => { teclas.clear(); rumbea(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); sinDedos(); palo.suelta(); pegaYa = 0; rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): Aokiji en bicicleta congelando el mar, con el nombre · toca el agua, se congela el Rey Marino y brotan los pisos · una jugada de muestra y 3, 2, 1. */
const E = { kuzan: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.aokiji }, TOCA = 1500, BROTA = 2050, MFIN = 5700, entra = crearEntrada(); let u = null;
/** La muestra son las reglas de verdad con guion: la primera corre, regresa por donde ya pasó y se cae; la segunda espera a que se agriete y brinca; la tercera brinca y se lanza sobre dos hoyos. */
const muestra = { s: null, m: 0, q: null };
function guion(m, pisos) {
  const M = muestra, dos = guys.length < 3;
  if (!M.s || m < M.m - 100) {
    M.m = 0; M.q = [0, 0, 0]; M.paso = [0, 0, 0]; const s = (M.s = REGLAS.view(REGLAS.create(guys.length, 1, 0, { level: 2, pisos }))); Object.assign(s, { phase: "play", at: -3000, until: 1e9, ya: 0, wait: 0, foto: 1e9, sol: 0, hechos: [], rompe: [], ronda: 1, roto: Array.from({ length: pisos }, () => [0, 0, 0]) });
    for (const h of REGLAS.mapa(s.R)) if (h.r === 0 && (h.q === -1 || h.q === 0)) s.roto[0][h.i >> 5] |= 1 << (h.i & 31); const puesto = [[-2.25, -FILA, 0], ...(dos ? [] : [[-2.25, FILA, 0]]), [-3, 0, 0]]; puesto.forEach(([x, z, f], i) => s.players[i] && Object.assign(s.players[i], { x, z, f, t: 0 })); s.players.slice(3).forEach((p) => (p.in = false));
  }
  const s = M.s, P = s.players, lanza = dos ? 1 : 2, suelta = [350, dos ? 3300 : 1950, 3300]; /** A quien todavía no le toca no se le rompe el hielo. */
  const cuida = (p) => { const n = REGLAS.pisada(s, p.h); if (n) s.rompe.splice(s.rompe.indexOf(n), 1); p.h = -1; };
  while (M.m < m) {
    const t = M.m, o = P.map((p) => REGLAS.donde(s, p, t)), orden = [], va = (i, d, g) => orden.push([i, d, g]);
    if (P[0].in) { if (P[0].p > 0 || P[0].c) va(0, -1); else if (t >= suelta[0] && M.paso[0] === 0) { va(0, 0); if (o[0].x > 1.15) M.paso[0] = 1; } else if (M.paso[0] === 1) va(0, 16); }
    for (const i of dos ? [] : [1]) if (t >= suelta[i]) { const h = P[i].h >= 0 ? REGLAS.muere(s, P[i].h) - t : 9999; if (M.paso[i] === 0 && t > suelta[i] + 200 && h < 150) { M.paso[i] = 1; va(i, 0, 1); } else if (M.paso[i] === 1 && !P[i].j) { M.paso[i] = 2; va(i, -1); } }
    if (P[lanza] && t >= suelta[lanza]) { const p = P[lanza], w = M.paso; if (w[lanza] === 0 && t >= suelta[lanza] + 330) { w[lanza] = 1; va(lanza, 0, 1); } else if (w[lanza] === 1 && p.j && t >= p.j.a + 380) { w[lanza] = 2; va(lanza, 0, 2); } else if (w[lanza] === 2 && !p.j) { w[lanza] = 3; va(lanza, -1); } }
    for (const [i, d, g] of orden) { const p = P[i]; if (p && esta(p) && (d !== p.d || g)) REGLAS.forma(s, { i, q: ++M.q[i], t: t + 1, d, ...(g ? { g } : {}) }); } M.m += 25; REGLAS.cuenta(s, M.m);
    P.forEach((p, i) => { if (!p.in || p.h < 0 || p.j || p.c) return; if (M.m < suelta[i] || (i ? M.paso[i] >= 2 : p.p > 0)) cuida(p); });
  }
  return s;
}
let montado = false;
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) { controles(); mundo.sale(1); mundo.rey.position.y = 0; mundo.U.hiela.value = 40; if (u === null) { montado = false; enCasa(); } } if (u === null) return;
  const m = u - E.kuzan, brota = m >= BROTA; mundo.sale(brota ? clamp((m - BROTA - 80) / 1000) : 0);
  if (!brota && !montado) { montado = true; mundo.mar.add(mundo.bici.g, mundo.camel.g, kuzan.root); mundo.lugar.visible = false; mundo.camino.visible = true; } if (brota && montado) { montado = false; enCasa(); view = null; }
  mundo.rey.position.y = m < 250 ? -26 : mix(-24, 0, Math.sin(clamp((m - 250) / (TOCA - 50)) * PI * 0.5)); mundo.U.hiela.value = m < TOCA ? -18 : mix(-16, 14, clamp((m - TOCA) / 520));
  entra.pinta(u, { cine: E.muestra, titulo: { de: 300, a: E.kuzan - 80, chico: T("El hielo de", "Aokiji's"), grande: T("Aokiji", "Ice") }, fichas: [{ de: E.kuzan + 100, a: E.kuzan + 1080, chico: T("Almirante de la Marina · Kuzan", "Marine Admiral · Kuzan"), grande: "Aokiji" }] });
  if (entra.pasa("timbre", u, 500)) audio.efecto("timbre"); if (entra.pasa("bostezo", u, E.kuzan + 200)) audio.efecto("bostezo"); if (entra.pasa("salta", u, E.kuzan + 350)) audio.efecto("agua", 0.9);
  if (entra.pasa("toca", u, E.kuzan + TOCA)) { audio.efecto("mar"); shake = 1; entra.destello("#c9f0ff", 0.6); const p = V(0.95, mundo.nivel + 0.1, 0.5); for (let k = 0; k < 4; k++) mundo.onda(p, { r: 3 + k * 3, color: "#eafaff", vida: 0.9, k: -k * 0.16 }); mundo.esquirlas(p, 16, 1.2); mundo.humo(p, 6, { size: 0.9, up: 1.4, spread: 2 }); }
  if (entra.pasa("brota", u, E.kuzan + BROTA)) { entra.destello("#eafaff", 0.75); audio.efecto("congela"); }
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#e8f8ff", 0.7); dichos.clear(); mundo.limpia(); lejos(); muestra.s = null; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); lejos(); mundo.limpia(); view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2000 + k * 660)) { big(String(3 - k), 0.62); audio.efecto("cuenta"); }
}

// ---------- Desde dónde se ve ----------
/** Con más pisos se ve menos desde arriba: así caben más juntos sin que uno tape al otro, y la gente no se hace chiquita. */
const LADEA = { 3: 0.52, 4: 0.46, 5: 0.4 }, separados = (v) => { const a = LADEA[pisosDe(v)]; return (2 * v.R * FILA * Math.sin(a) + 0.95) / Math.cos(a); }, corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
/** ¿Lo veo de cerca (voy jugando, o me acabo de caer) o todos los pisos a la vez? */
function mirada(v, t) {
  const p = v?.players[propio()], mia = u !== null || !v || Boolean(ensayo) || (Boolean(p) && p.in && (p.out === null || t - p.out < 1750)); if (general === mia && v?.phase !== "fin") { general = !mia; if (vivo) corte(); view = null; lejos(); mundo.limpia(); controles(); }
  mundo.separa(general && u === null ? separados(v) : u === null ? 4.4 : 3.2, general && u === null ? 3 : u === null ? 3.4 : 2.5); const antes = piso; piso = general || !p || u !== null || v.phase === "lista" || v.phase === "empate" ? 0 : p.c && p.c.de >= 0 ? (t - p.c.a > REGLAS.CAE * 0.3 ? pisoDe(v, p) : p.p) : p.out !== null ? pisosDe(v) : pisoDe(v, p); mundo.desde(piso, piso < antes);
}

// ---------- La gente en cada cuadro ----------
/** Vista de lejos: la gente se dibuja más grande (solo el dibujo; para las reglas mide lo mismo). */
const talla = () => (general && u === null ? SIZE * 1.42 : SIZE);
/** Lo que tarda en llegar al agua · el lugar de cada cubo: a los lados del último piso si la pantalla es ancha; si no, en arco al frente. */
const AGUA = 560, ancha = () => innerWidth / innerHeight > 0.75, sitio = (k, R) => (ancha() ? V((k % 2 ? 1 : -1) * (R * ANCHO + 2.3), 0, 2.4 - (k >> 1) * 2.5) : V((k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2.05, 0, R * FILA + 2.6 - Math.ceil(k / 2) * 0.42));
function alMar(g, i, p, v, t, ms, dt, own) {
  const e = (t - p.out) / AGUA, pos = g.root.position; g.disco.visible = g.sombra.visible = false; g.anterior = null; if (g.apagado) prende(g, true); if (g.lejos) { g.lejos = false; g.visto.agua = e > 1 ? 2 : 0; pos.set(p.x, 0, p.z); }
  if (e < 1) { pos.x = mix(pos.x, p.x, 0.4); pos.z = mix(pos.z, p.z, 0.4); pos.y = mix(mundo.alturaDe(pisosDe(v) - 1), mundo.nivel - 0.3, clamp(e) * (0.35 + 0.65 * clamp(e))); g.root.scale.setScalar(talla()); g.giro += dt * 5; g.root.rotation.set(0, g.giro, Math.sin(ms / 70) * 0.18); g.anima("panic"); g.cara("cry"); mueveCuerpo(g, dt * 1.4); turn(g, "upperL", Z, 2); turn(g, "upperR", Z, -2); g.tag.set(0, ALTO, 0); g.cubo.visible = false; return; }
  if (!g.visto.agua) { g.visto.agua = 1; mundo.chapuzon(p.x, p.z, own ? 1.3 : 1); audio.efecto("agua", own ? 1 : 0.5); if (own) shake = 1; }
  const d = t - p.out - AGUA; if (d > 330 && g.visto.agua === 1) { g.visto.agua = 2; audio.efecto("congela", own ? 0.9 : 0.4); mundo.esquirlas(V(p.x, mundo.nivel + 0.6, p.z), 9); }
  const k = v.players.reduce((n, q, j) => n + (q.out !== null && (q.out < p.out || (q.out === p.out && j < i)) ? 1 : 0), 0), s = sitio(k, v.R), gana = v.phase === "fin" && v.gano[0] === i, m = ensayo || gana ? 0 : suave((d - 750) / 1400), S = talla(), flota = Math.sin(ms / 620 + i * 1.7) * 0.07; pos.set(mix(p.x, s.x, m), mundo.nivel - 0.16 + flota - Math.max(0, 1 - d / 260) * 0.9, mix(p.z, s.z, m)); g.root.scale.setScalar(S);
  g.giro = corre(g.giro, Math.sin(ms / 1900 + i) * 0.22, Math.min(1, dt * 5)); g.root.rotation.set(0, g.giro, Math.sin(ms / 900 + i * 2) * 0.05); const frio = d > 330 && !calm ? Math.sin(ms / 24) * 0.012 : 0; pos.x += frio; g.anima("stand"); g.cara(gana ? "happy" : d < 330 ? "ouch" : v.phase === "fin" ? "cat" : i % 2 ? "cry" : "ouch"); mueveCuerpo(g, dt * 0.5); if (d < 330) { turn(g, "upperL", Z, 2); turn(g, "upperR", Z, -2); }
  g.cubo.visible = d > 330; if (g.cubo.visible) { g.cubo.position.copy(pos); g.cubo.rotation.copy(g.root.rotation); g.cubo.scale.setScalar(S * brinco((d - 330) / 260)); } g.tag.set(0, ALTO * (S / SIZE), 0);
}
function gente(v, t, ms, dt, esMuestra) {
  const yo = esMuestra ? -1 : propio(), jugando = v.phase === "play", n = REGLAS.cuantos(v.R);
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo, pos = g.root.position; if (!p.in && v.sac && (v.sac.a === i || v.sac.b === i)) return vacia(g); // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = p.in && !(u !== null && u < E.muestra); if (!g.root.visible) { g.lejos = true; return vacia(g); } if (p.out !== null && afuera(v, i, t, esMuestra)) return alMar(g, i, p, v, t, ms, dt, own); g.cubo.visible = false; g.visto.agua = 0;
    const mio = pisoDe(v, p); if (mio < piso) { g.root.visible = false; g.lejos = true; return vacia(g); } if (g.apagado) prende(g, true); // de los pisos de arriba no se ve nada
    const at = REGLAS.donde(v, p, t), h = hacia(p.f), aire = jugando && Boolean(p.j) && t < p.j.f, cae = jugando && Boolean(p.c), l = (aire && p.j.l) || (cae && p.c.l) || null, tirado = jugando && REGLAS.tirado(p, t), base = p.h >= 0 ? mundo.altura(p.p, p.h % n) : mundo.alturaDe(p.p);
    let y = base; if (aire) y = mundo.alturaDe(p.p) + REGLAS.alto(p, t); else if (cae) { const e = clamp((t - p.c.a) / REGLAS.CAE), A = p.c.de < 0 ? 7 : mundo.alturaDe(p.c.de), q = p.c.y ? e * e : e * (0.4 + 0.6 * e); y = mix(A, mundo.alturaDe(p.c.de + 1), q); }
    if (g.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 7) { pos.set(at.x, y, at.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); g.y = y; g.echa = tirado ? 1 : 0; g.antes = cae ? "cae" : aire ? "aire" : "piso"; g.salto = p.j?.a; g.tiro = l?.t; } pos.x = g.ax ?? pos.x; pos.z = g.az ?? pos.z; g.ax = g.az = undefined; acercar(pos, at, dt, own ? 30 : 16, l ? REGLAS.LANZA : REGLAS.VEL); g.y += (y - g.y) * (1 - Math.exp(-dt * (own ? 60 : 30)));
    const fuerte = own || yo < 0 ? 1 : 0.28, donde = cae ? "cae" : aire ? "aire" : "piso";
    if (aire && g.salto !== p.j.a) { g.salto = p.j.a; if (t - p.j.a < 350) { audio.efecto("brinca", fuerte * 0.85); mundo.humo(V(pos.x, g.y + 0.06, pos.z), 2, { size: 0.34, up: 0.3, spread: 1, vida: 0.3 }); } }
    if (l && g.tiro !== l.t) { g.tiro = l.t; if (t - l.t < 350) { audio.efecto("lanza", fuerte); g.cara("happy", 0.8); mundo.dibujo("aro", V(pos.x, g.y + 0.5, pos.z), { de: 0.4, a: 1.3, vida: 0.22, alpha: 0.85 }); if (own) navigator.vibrate?.(18); } }
    if (cae && g.antes !== "cae" && t - p.c.a < 400) { audio.efecto("baja", fuerte * 0.9); if (own) navigator.vibrate?.(35); }
    if (donde === "piso" && g.antes !== "piso" && jugando) { g.aplana = ms; g.y = Math.min(g.y, base + 0.2); if (tirado) { audio.efecto("panza", fuerte); mundo.esquirlas(V(pos.x + h.x * 0.4, base + 0.15, pos.z + h.z * 0.4), 6, 0.7); mundo.humo(V(pos.x + h.x * 0.3, base + 0.1, pos.z + h.z * 0.3), 4, { size: 0.55, up: 0.4, spread: 2, vida: 0.4 }); if (own) { shake = Math.max(shake, 0.5); navigator.vibrate?.(30); } } else { audio.efecto("cae", fuerte * 0.6); mundo.humo(V(pos.x, base + 0.08, pos.z), 2, { size: 0.36, up: 0.3, spread: 1.1, vida: 0.3 }); } } g.antes = donde;
    // De panza: acostada en el aire desde que se lanza y hasta que se para
    const para = tirado ? clamp((p.k - t) / 170) : 0, echa = l ? 1 : tirado ? para : 0; g.echa = mix(g.echa ?? 0, echa, Math.min(1, dt * (l ? 20 : 26))); if (g.echa < 0.01) g.echa = 0; const q = g.echa, camina = jugando && !aire && !cae && !tirado && p.d >= 0 && t > p.t - 80 && !paused();
    let anim = "idle", cara = "open", giro = Math.atan2(h.x, h.z), inclina = camina ? 0.13 : 0; const falta = jugando && p.h >= 0 ? REGLAS.muere(v, p.h) - t : 9999;
    if (v.phase === "fin") { const bien = v.gano.includes(i); anim = bien ? "dance" : "stand"; cara = bien ? "happy" : "open"; giro = 0; } else if (v.phase === "lista" || v.phase === "empate") { giro = 0; anim = t - v.at < 1200 ? "wave" : "idle"; }
    else if (l || tirado) { anim = "stand"; cara = tirado ? (para < 1 ? "open" : "ouch") : "happy"; } else if (cae) { anim = "panic"; cara = "ouch"; } else if (aire) { anim = "stand"; } else if (camina) { anim = "run"; if (ms > g.puff) { g.puff = ms + 180; mundo.humo(V(pos.x - h.x * 0.25, g.y + 0.07, pos.z - h.z * 0.25), 1, { size: 0.26, up: 0.35, spread: 0.3, vida: 0.32, cerca: 0.05, alpha: 0.85 }); } } else if (falta < 260) cara = "ouch";
    g.giro = corre(g.giro, giro, Math.min(1, dt * (l ? 40 : 18))); g.incl = mix(g.incl ?? 0, inclina, Math.min(1, dt * 24)); const th = mix(g.incl, 1.47, q), S = talla(), C = S * 0.98, va = aire && !p.j.l ? REGLAS.BRINCO - (REGLAS.GRAVE * (t - p.j.a)) / 1000 : 0, ap = clamp((ms - (g.aplana ?? -999)) / 170), largo = 1 + (aire ? clamp(Math.abs(va) / REGLAS.BRINCO) * 0.09 : 0) - (q < 0.1 ? Math.sin(PI * ap) * 0.15 : 0);
    g.root.rotation.set(th, g.giro, 0, "YXZ"); g.root.scale.set(S / Math.sqrt(largo), S * largo, S / Math.sqrt(largo)); g.ax = pos.x; g.az = pos.z; const cx = q * C * Math.sin(th), hc = mix(C, 0.27 * (S / SIZE), q); pos.x -= cx * Math.sin(g.giro); pos.z -= cx * Math.cos(g.giro); pos.y = q ? g.y + hc - C * Math.cos(th) : g.y; g.tag.set(g.ax - pos.x, g.y + mix(ALTO, 0.82, q) * (S / SIZE) - pos.y, g.az - pos.z);
    g.anima(anim); if (ms > (g.visto.cara ?? 0)) g.cara(cara); mueveCuerpo(g, camina ? dt * 1.2 : dt);
    if (q > 0.02) { const pat = l ? Math.sin(ms / 45) * 0.25 : 0; turn(g, "upperL", Z, 1.95 * q); turn(g, "upperR", Z, -1.95 * q); turn(g, "head", X, -0.85 * q); turn(g, "thighL", X, (0.2 + pat) * q); turn(g, "thighR", X, (0.2 - pat) * q); if (l && !calm && ms > (g.estela ?? 0)) { g.estela = ms + 34; mundo.dibujo("viento", V(g.ax - h.x * 0.75, g.y + 0.35, g.az - h.z * 0.75), { de: 0.42, a: 0.3, ancho: 3, vida: 0.16, giro: Math.atan2(-h.z * 0.82, h.x), alpha: 0.75 }); } }
    else if (aire) { const br = va > 0 ? 1.95 : 1.4 + Math.sin(ms / 45) * 0.16; turn(g, "upperL", Z, br); turn(g, "upperR", Z, -br); turn(g, "thighL", X, -0.35); turn(g, "thighR", X, 0.25); } else if (cae) { const z = Math.sin(ms / 55 + i) * 0.25; turn(g, "upperL", Z, 1.8 + z); turn(g, "upperR", Z, -1.8 + z); }
    // A los pies: su disco en el hielo; en el aire, la sombra si debajo hay hielo
    const enp = !aire && !cae; g.disco.visible = enp; if (enp) { g.disco.position.set(g.ax, base + 0.016 + i * 0.0006, g.az); g.disco.scale.setScalar(0.46 * (S / SIZE)); } const ab = enp ? -1 : REGLAS.apoyo(v.R, (k) => mio < pisosDe(v) && REGLAS.hay(v, mio * n + k, t), g.ax, g.az), alt = g.y - mundo.alturaDe(mio); g.sombra.visible = ab >= 0 && alt < 3.4; if (g.sombra.visible) { g.sombra.position.set(g.ax, mundo.altura(mio, ab) + 0.014, g.az); g.sombra.scale.setScalar(0.42 * (S / SIZE) * (1 - clamp(alt / 4) * 0.5)); }
    if (own && jugando && enp) grieta(v, p, t);
  });
}
/** Tu hielo se oye: la pisada y tres tronidos cada vez más agudos. */
let crack = [-1, 0, 0]; function grieta(v, p, t) { const r = p.h >= 0 ? REGLAS.muere(v, p.h) : 0; if (p.h !== crack[0]) { crack = [p.h, 0, r]; if (p.h >= 0) audio.efecto("pisa", 0.9); } if (!Number.isFinite(r) || p.h < 0) return; const e = 1 - (r - t) / REGLAS.NIVEL[v.level].aguanta, k = e > 0.8 ? 3 : e > 0.5 ? 2 : e > 0.18 ? 1 : 0; if (k > crack[1]) { crack[1] = k; audio.efecto("grieta", 0.4 + k * 0.2, k / 3); if (k === 3) navigator.vibrate?.(12); } }
/** Alguien se sacrifica: todos aparecen juntos y de frente en el primer piso, entero; al acabar, cada quien sigue donde iba. */
let junta = null;
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.escena(null); lejos(); view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (esta(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; mundo.limpia(); } const fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length;
  mundo.escena(true); mundo.desde(0, true); guys.forEach((g, i) => { if (i !== s.a && !rivales.includes(i)) { vacia(g); g.root.visible = false; } }); rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i), f = Math.floor(n / fila), en = f ? rivales.length - fila : fila; vacia(g); g.root.visible = true; g.ax = g.az = undefined; if (nueva) { g.root.position.set(n < 0 ? 0 : ((n % fila) - (en - 1) / 2) * 1.3, 0, n < 0 ? 2.7 : -f * 1.35); g.root.rotation.set(0, 0, 0); g.root.scale.setScalar(SIZE); g.incl = g.echa = 0; } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); mueveCuerpo(g, dt); } });
}

// ---------- Aokiji, su bicicleta y Camel ----------
let despierta = 0, agacha = 0, zN = 0, cabecea = 1;
function anfitrion(v, t, ms, dt) {
  const g = kuzan, m = u === null ? -1 : u - E.kuzan, cm = mundo.camel; cm.c.rotation.z = Math.sin(ms / 300) * 0.05; cm.c.position.y = Math.abs(Math.sin(ms / 300)) * 0.05; cm.alas.forEach((a, i) => (a.rotation.z = (i ? 1 : -1) * (0.28 + Math.abs(Math.sin(ms / 260)) * 0.25)));
  if (ended) { if (!guys[0]?.podio) return; pedalea(ms, dt, 5); mundo.bici.g.rotation.z = Math.sin(ms / 240) * 0.02; return; }
  if (u !== null && m < 0) { const x = -13.5 + (u / E.kuzan) * 13.2; monta(x); mundo.bici.g.position.set(x, 0.04, 0); mundo.bici.g.rotation.set(0, 0, 0); cm.g.position.set(x - 1.0, 1.12, 0); cm.g.rotation.set(0, 0.5, 0); g.cara("blink"); mundo.caminoM.uniforms.a.value = -44; mundo.caminoM.uniforms.b.value = x + 2.1; pedalea(ms, dt, 6.5); if (!calm && ms > zN) { zN = ms + 70; mundo.dibujo("esquirla", V(x + 1.4, mundo.nivel + 0.15, 0.6 + Math.random() * 0.7), { de: 0.24, a: 0.14, vida: 0.5, gira: 6, v: V(1.2, 1.8 + Math.random(), 0.8), cae: 7, ancho: 0.75 }); mundo.humo(V(x + 1.9, mundo.nivel + 0.1, 0.2), 1, { size: 0.6, up: 0.6, vida: 0.4 }); } return; }
  const cab = () => { const w = V(); g.root.getWorldPosition(w); w.y += 2.35 * g.root.scale.y; return w; }; let anim = "stand", cara = "blink", baja = 0, sueno = 1;
  if (u !== null && m < BROTA) { mundo.bici.g.position.set(-1.15, 0.04, -0.55); mundo.bici.g.rotation.set(0.12, 0.1, 0); cm.g.position.set(-1.9, 0.04, 0.9); cm.g.rotation.set(0, 0.4, 0); g.root.position.set(0.35, 0.03, 0.35); g.root.rotation.set(0, 0.25, 0); g.root.scale.setScalar(KS); g.sombra.visible = false; mundo.caminoM.uniforms.b.value = 2.1 + Math.max(0, m - TOCA) * 0.09; sueno = 0; if (m < TOCA - 350) { cara = "ouch"; anim = "stand"; if (m > 150) globo("k", T("Arara… qué flojera.", "Arara… what a drag."), cab(), "grande"); } else { baja = 1; cara = "open"; if (m > TOCA) globo("k", "ICE AGE", cab(), "grande"); } }
  else if (u !== null && u < E.muestra) { sueno = m > BROTA + 700 ? 1 : 0; cara = sueno ? "blink" : "happy"; }
  else if (v && u === null && (v.phase === "lista" || v.phase === "empate")) { const e = t - v.at; sueno = 0; cara = "open"; anim = e < 1100 ? "wave" : "stand"; if (e > 1250 && e < 3050) globo("k", v.duelo ? T("Bueno… una más.", "Fine… one more.") : v.ronda >= v.rondas && v.rondas > 1 ? T("La última y me duermo.", "Last one, then I nap.") : v.ronda > 1 ? T("Arara… ¿otra vez?", "Arara… again?") : T("No corran… cansa nomás verlos.", "Don't run… I get tired just watching."), cab()); }
  else if (ms < despierta || v?.phase === "fin") { sueno = 0; cara = v?.phase === "fin" ? "happy" : "open"; if (v?.phase === "play" && t >= v.sol && t - v.sol < 2100 && v.sol) globo("k", T("Arara… ya salió el sol.", "Arara… the sun's up."), cab()); }
  agacha = mix(agacha, baja, Math.min(1, dt * 9)); cabecea = mix(cabecea, sueno, Math.min(1, dt * 5)); g.anima(anim); g.cara(cara); g.update(dt); if (cabecea > 0.02) { const r = Math.sin(ms / 900) * 0.07; turn(g, "spine", X, (0.1 + r * 0.5) * cabecea); turn(g, "head", X, (0.3 + r) * cabecea); turn(g, "head", Z, 0.12 * cabecea); } if (agacha > 0.02) { turn(g, "spine", X, 0.75 * agacha); turn(g, "upperR", X, -0.7 * agacha); turn(g, "upperR", Z, 0.5 * agacha); turn(g, "head", X, -0.35 * agacha); g.root.position.y = (u !== null && m < BROTA ? 0.03 : 0) - 0.1 * agacha; }
  if (sueno && !calm && ms > zN && mundo.lugar.visible) { zN = ms + 1050; const w = cab(); mundo.dibujo("zeta", w.add(V(0.45, -0.35, 0.3)), { de: 0.2, a: 0.62, vida: 1.7, giro: 0.2, gira: -0.35, v: V(0.35, 0.75, 0), alpha: 0.95 }); }
}

// ---------- Cámara ----------
let view = null, libre = 1 /* qué tan alto es lo que queda libre de pantalla */, last = performance.now(); const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
/** Los pisos donde hay gente (y el mar, si alguien acaba de caer o ya van en el último): así se ven grandes y siempre salen todos. */
function todo(v, t) {
  const Rr = v.R, T0 = LADEA[pisosDe(v)], c = Math.cos(T0), s = Math.sin(T0), fondo = Rr * FILA * s, pisosV = v.phase === "play" ? v.players.filter(esta).map((p) => pisoDe(v, p)) : [], alta = pisosV.length ? Math.min(...pisosV) : 0, baja = pisosV.length ? Math.max(...pisosV) : v.phase === "fin" ? pisosDe(v) - 1 : 0, wide = ancha();
  const conMar = wide ? mundo.nivel * c - 4.4 * s - 0.4 : mundo.nivel * c - (Rr * FILA + 3.4) * s - 0.3, sinMar = mundo.alturaDe(baja) * c - fondo - 1.1, w0 = (2 * Rr + 1) * ANCHO + 1.9; let arriba = mundo.alturaDe(alta) * c + fondo + (alta ? 2.6 : 3.4);
  // El mar sale completo o no sale: si a lo alto sobra lugar y cabe, ahí se quedan quienes ya cayeron; si no, lo que sobra se va arriba (antes se les veía media cabeza)
  const alto = w0 * libre, cabe = !wide && arriba - conMar <= alto, mar = v.phase === "play" && (cabe || baja === pisosDe(v) - 1 || v.players.some((p) => p.out !== null && t - p.out < 3600)), abajo = mar ? conMar : sinMar; if (!mar && !wide && v.phase === "play") arriba = Math.max(arriba, abajo + alto);
  return { x: 0, y: (arriba + abajo) / 2 / c, z: 0, w: w0 + (wide && mar ? 4.3 : 0), h: arriba - abajo, tilt: T0, dist: 62, e: 2.2 };
}
function toma(v, t) {
  if (ended) { const n = guys.length; return { x: 0, y: mundo.nivel + (n > 3 ? 1.0 : 1.35), z: 0, w: n > 6 ? 7.9 : 6.7, h: n > 5 ? 5.7 : n > 3 ? 5.4 : 4.1, tilt: n > 3 ? 0.36 : 0.18, dist: 17, e: 9 }; } const f = v && sacri.foco(), k = ancho(), muchos = v && v.players.filter(esta).length > 5;
  if (f) return f.de === "a" ? { x: 0, y: 0.85, z: 2.1, w: 3.7, h: 3.5, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { x: 0, y: 0.7, z: muchos ? 0.6 : 1, w: muchos ? 5.6 : 4.6, h: muchos ? 4.6 : 4, tilt: 0.46, dist: 14, e: 9 } : { x: 0, y: 1.6, z: 0, w: 4.6, h: 4.1, tilt: 0.16, dist: 14, e: 7 };
  const arriba = (R0, h = 11) => ({ x: 0, y: 0.2, z: -1.6, w: (2 * R0 + 1) * ANCHO + 0.6, h, tilt: 0.62, dist: 40, e: 5 }); if (!v) return { x: 0, y: 0.6, z: -2.4, w: mix(9, 15, k), h: 9.5, tilt: 0.52, dist: 34, e: 5 };
  if (v.phase === "fin" && v.gano.length) { const w = v.gano[0], o = guys[w].root.position; if (general || w === propio()) return { x: o.x, y: o.y + 1.05, z: o.z, w: mix(5.4, 9, k), h: 5.2, tilt: 0.55, dist: 19, e: 4 }; }
  if (general) return todo(v, t); const p = v.players[propio()], g = guys[propio()]; if (!p || !g) return arriba(v.R);
  if ((v.phase === "lista" || v.phase === "empate") && t - v.at < 1150) return arriba(v.R);
  const q = v.R > 4 ? 0.72 : 0.66, x = g.ax ?? g.root.position.x, z = g.az ?? g.root.position.z, mar = p.out !== null, y = mar ? mundo.nivel + 0.6 : mundo.alturaDe(p.c && p.c.de >= 0 && t - p.c.a < 90 ? p.p : pisoDe(v, p)) + 0.45; return { x: x * (mar ? 0.9 : q), y, z: z * (mar ? 0.9 : q) - 0.25, w: mix(mar ? 6 : 7.3, 13, k), h: mix(mar ? 6 : 7.4, 7.8, k), tilt: 0.96, dist: 21, e: 6.5 };
}
/** La tuya, como en Fall Guys: atrás y arriba de ti (unos 30°), con el horizonte a la vista. `yaw` = hacia dónde ve (0 = este) · `sube` = cuánto la inclinaste · `mano` = cuándo la moviste. Con el ratón atrapado solo la mueves tú; si no, se va acomodando a donde corres. */
const camara = { yaw: -PI / 2, sube: 0, mano: -9e9, lista: false, pos: V(), ve: V(), alto: 0 };
function detras(dt, v, t) {
  const c = camara, i = propio(), g = guys[i], p = v.players[i], x = g.ax ?? g.root.position.x, z = g.az ?? g.root.position.z, y = p.out !== null ? g.root.position.y : p.j ? mundo.alturaDe(p.p) + (g.y - mundo.alturaDe(p.p)) * 0.35 : g.y, ms = performance.now(), alta = innerHeight > innerWidth, tel = !alta && innerHeight < 480, H = hacia(p.f);
  if (!c.lista) { c.yaw = Math.hypot(x, z) > 0.4 ? Math.atan2(-z, -x) : -PI / 2; c.sube = 0; c.alto = y; }
  if (!atrapado() && !voltea && v.phase === "play" && p.d >= 0 && p.out === null && ms - c.mano > 1100) { const e = Math.sin(Math.atan2(H.z, H.x) - c.yaw); c.yaw += clamp(e * 1.3, -1, 1) * 1.7 * dt; if (ms - c.mano > 2600) c.sube *= Math.exp(-dt * 1.6); }
  c.alto = c.lista ? mix(c.alto, y, 1 - Math.exp(-dt * (p.c || p.out !== null ? 10 : 7))) : y; const L = alta ? 9.6 : tel ? 7 : 8.2, in0 = clamp((alta ? 0.6 : 0.54) + c.sube, 0.16, 1.2), D = L * Math.cos(in0), A = L * Math.sin(in0), fx = Math.cos(c.yaw), fz = Math.sin(c.yaw), de = cam.set(x - fx * D, c.alto + 0.9 + A, z - fz * D), ve = at.set(x + fx * 0.9, c.alto + 0.9, z + fz * 0.9);
  if (!c.lista) { c.pos.copy(de); c.ve.copy(ve); c.lista = true; } else { const k = 1 - Math.exp(-dt * (ms - c.mano < 300 ? 28 : 14)); c.pos.lerp(de, k); c.ve.lerp(ve, k); }
  // Si Aokiji queda entre la cámara y tú, se quita un momento
  const A0 = mundo.lugar.position, dx = x - c.pos.x, dz = z - c.pos.z, s = clamp(((A0.x - c.pos.x) * dx + (A0.z - c.pos.z) * dz) / (dx * dx + dz * dz || 1), -0.15, 0.85); c.tapa = Math.hypot(c.pos.x + dx * s - A0.x, c.pos.z + dz * s - A0.z) < 3.3; mundo.lugar.visible = !c.tapa;
  const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.13; camera.clearViewOffset(); camera.fov = alta ? 64 : 56; camera.aspect = innerWidth / innerHeight; camera.near = 0.2; camera.position.copy(c.pos); camera.position.x += Math.sin(ms / 13) * q; camera.position.y = Math.max(camera.position.y + Math.sin(ms / 17) * q, mundo.nivel + 0.8); camera.lookAt(c.ve); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho(), N = mundo.nivel;
  if (u < E.kuzan) { const q = calm ? 0.7 : paso(u, 0, E.kuzan), x = -13.5 + (u / E.kuzan) * 13.2; return { x: x + 1.1 - q * 0.6, y: N + mix(2.9, 1.7, q) - clamp((innerWidth / innerHeight - 0.5) * 3) * 0.7, z: 0, w: mix(mix(11, 5.8, q), mix(19, 11, q), k), h: mix(9.5, 5.6, q), tilt: 0.1 + q * 0.03, yaw: calm ? 0 : mix(-0.5, 0.12, q), dist: mix(30, 17, q), ...libre }; }
  const m = u - E.kuzan; if (m < BROTA) { const q = calm ? 1 : paso(m, 250, TOCA + 100); return { x: mix(0, 1.4, q), y: N + mix(1.5, 5.4, q), z: mix(0, -6, q), w: mix(mix(5, 13.5, q), mix(9, 27, q), k), h: mix(4.8, 15.5, q), tilt: mix(0.1, 0.07, q), yaw: 0, dist: mix(17, 34, q), ...libre }; }
  if (u < E.muestra) { const q = calm ? 0.6 : paso(m, BROTA, REGLAS.TOMAS.aokiji); const mas = -N - 8.9; /* con más pisos, más abajo y de más lejos */ return { x: 0, y: mix(-4.6 - mas * 0.55, -2.4 - (mas > 1 ? 1 + mas * 0.53 : 0), q), z: -2, w: mix(mix(20, 17, q), mix(34, 27, q), k), h: mix(21, 16.5, q) + mas * 1.15, tilt: mix(0.2, 0.5, q), yaw: calm ? 0 : 0.35 * (1 - q), dist: 46, ...libre }; }
  const mm = u - E.muestra, z = suave((mm - 1700) / 500), l = suave((mm - 3300) / 450); return { x: mix(mix(-0.5, -0.9, z), -0.7, l), y: 0.1, z: mix(mix(-0.7, 0.9, z), 0.35, l), w: mix(mix(6.8, 6, z), mix(11, 9.6, z), k), h: mix(6.2, 5.6, z), tilt: 0.84, yaw: 0, dist: 24 };
}
const raiz = document.documentElement.style; let topes = ""; const pone = (a, b) => { const k = `${a}·${b}`; if (k === topes) return; topes = k; raiz.setProperty("--abajo", `${a}px`); raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")), fila = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--fila")) || 64, baja = MIRA && !wide; /* en OBS la lista va abajo: ahí no hay palanca y arriba tapaba a Aokiji */ if (marca) pone(Math.round(wide || baja ? fila + (baja ? 34 : 12) : marca.bottom + 6), wide ? 70 : Math.round(marca.bottom) + 8);
  const free = { top: ended ? 24 : esp ? esp.bottom + 14 : wide ? fila + 4 : baja ? fila + 22 : marca ? marca.bottom + 2 : 120, bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : wide ? 8 : baja && marca ? H - marca.top + 6 : !$("pad").hidden ? 150 : 20, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  libre = (H - free.top - free.bottom) / (W - free.left - free.right); const goal = { yaw: 0, ...free, ...toma(v, t) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.13 * (view.dist / 24), ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); const mia = Boolean(v) && !p && !ended && !general && u === null && !sacri.activo() && propio() >= 0 && v.phase !== "fin" && (v.phase === "play" || t - v.at >= 1150) && guys[propio()]?.root.visible; if (mia) { detras(dt, v, t); view = null; return void (etiquetas(v, W, H), pintaGlobos()); } camara.lista = false; if (camara.tapa) { camara.tapa = false; if (!ended) mundo.lugar.visible = true; } if (ended || MIRA) sueltaRaton();
  stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view); camera.near = 0.5; camera.updateProjectionMatrix();
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H); pintaGlobos();
}

/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. De cerca, solo los de tu piso: los de abajo parecían estar contigo. */
const LETREROS = ["marca", "espera", "say", "mute", "sacri"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, tapan = ended || $("marca").hidden ? [] : [$("marca").getBoundingClientRect()], techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i], p = v?.players[i]; g.hidden = cine || !w.root.visible || (!ended && !general && !sacri.activo() && Boolean(v) && v.phase !== "fin" && i !== me() && (v.players[me()]?.out != null ? p.out === null : p.out !== null || pisoDe(v, p) !== piso)); if (g.hidden) return; const o = w.root.position; if (ended && w.podio && g.classList.contains("mini")) { const [x, y] = project(cam.set(o.x, o.y + 1.16, o.z)), q = enPodio(g, x, y - g.offsetHeight); if (q) lista.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: true, atras: true, orden: 2 + Math.abs(x - W / 2) / 1e4 }); return; }
    if (ended && w.podio) { const [x, y] = project(w.puesto && guys.length < 4 ? cam.set(o.x, o.y + 0.05, o.z + 0.5) : cam.set(o.x, o.y + (w.puesto ? 1.5 : 1.86), o.z)), q = enPodio(g, x, w.puesto && guys.length < 4 ? y : y - g.offsetHeight); if (q) lista.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    const [x, y] = project(cam.copy(o).add(w.tag)), a = g.offsetWidth, h = g.offsetHeight; const [bx, by] = project(cam.set(o.x, o.y + 0.35, o.z)); if (x < -14 || x > W + 14 || y < -10 || y > H + 60 || (i !== me() && tapan.some((b) => bx > b.left && bx < b.right && by < b.bottom && by > b.top - 60))) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: y - h, w: a, h, orden: i === me() ? 0 : 1 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (q.atras) for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y - q.h - 4; }
    if (!q.podio) { for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y - q.h - 4; } const tope = techo(q.x, q.w); if (q.y < tope) { q.y = tope; for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: los puntos de cada quien y en qué piso va. Al terminar es EXACTAMENTE el resultado. */
function marcador(v, t) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!on) return; const top = Math.max(...v.players.map((p) => p.score));
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, u = f.querySelector(".pisos"); if (u.childElementCount !== pisosDe(v)) { u.innerHTML = "<u></u>".repeat(pisosDe(v)); u.classList.toggle("mas", pisosDe(v) > 3); }
    const antes = Number(n.textContent), va = p.in && !afuera(v, i, t, false), q = va ? String(p.c && p.c.de >= 0 ? p.c.de + (t - p.c.a > 200 ? 1 : 0) : p.p) : ""; if (f.dataset.p !== q) f.dataset.p = q; if (antes !== p.score) { pon(n, String(p.score)); n.className = ""; void n.offsetWidth; n.className = p.score > antes ? "sube" : ""; } f.classList.toggle("va", top > 0 && p.score === top); f.classList.toggle("mira", v.phase === "play" && !va); });
}
function script(v, t) {
  marcador(v, t); const own = v?.players[propio()], e = v ? t - v.at : 0;
  if (!v || ended || ensayo) return; if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  if (v.phase === "intro") {
    const m = u - E.muestra, dos = guys.length < 3; if (m < 0) return say(""); if (m > MFIN) return say(T("¡Que no se te acabe el piso!", "Don't run out of floor!"), T("Gana la última persona que no se cae", "Last one standing wins")); const cab = (i) => guys[i].root.position.clone().add(guys[i].tag), M = muestra.s;
    if (!dos && m > 2150 && m < 3000) globo("m1", m < 2560 ? T("Espera…", "Wait…") : T("¡Brinca!", "Jump!"), cab(1), "grande"); const l = dos ? 1 : 2; if (m > 3560 && m < 4750 && M) globo("m2", M.players[l].j?.l || muestra.paso[l] > 1 ? T("¡Lánzate!", "Dive!") : T("¡Brinca!", "Jump!"), cab(l), "grande");
    return m < 2000 ? say(T("El hielo que pisas se rompe", "The ice you step on breaks"), T("Y ya no regresa", "And it won't come back")) : m < 3250 ? say(dos ? T("Si te caes, sigues en el de abajo", "Fall and you keep going below") : T("Brincar gasta menos hielo que correr", "Jumping breaks less ice than running"), T("Del último piso caes al mar", "Below the last floor is the sea")) : say(T("Toca otra vez en el aire: ¡lánzate!", "Tap again in the air: dive!"), T("Llegas más lejos, pero caes de panza", "You go farther, but land on your belly"));
  }
  const nr = v.duelo ? T("Desempate", "Tiebreaker") : v.rondas > 1 ? T(`Ronda ${v.ronda} de ${v.rondas}`, `Round ${v.ronda} of ${v.rondas}`) : T("Ronda única", "Single round"), quedan = v.players.filter((p, i) => p.in && !afuera(v, i, t, false)).length;
  if (v.phase === "lista") { if (al("lista", e, 60)) { big(nr, 1.3); audio.ponte("calma"); audio.volumen(0.3); } const f = Math.ceil((v.until - t) / 1000); if (f !== countdown && f <= 1 && f > 0) audio.efecto("cuenta"); countdown = f; return say(T("¡Que no se te acabe el piso!", "Don't run out of floor!"), REGLAS.cupo(v) > 1 ? T(`Las últimas ${REGLAS.cupo(v)} personas en caer suman puntos`, `The last ${REGLAS.cupo(v)} to fall score points`) : T("Gana la última persona que no se cae", "Last one standing wins")); }
  if (v.phase === "empate") { if (al("empate", e, 60)) { big(T("¡Empate!", "It's a tie!"), 1.5); audio.efecto("fin"); } const van = v.players.flatMap((p, i) => (p.in ? [arroba(i)] : [])), f = Math.ceil((v.until - t) / 1000); if (f !== countdown && f <= 2 && f > 0) { big(String(f), 0.8); audio.efecto("cuenta"); } countdown = f; return say(T(`Desempate: ${van.length > 3 ? van.length + " personas" : van.join(" y ")}`, `Tiebreaker: ${van.length > 3 ? van.length + " people" : van.join(" and ")}`), T("El sol sale más temprano", "The sun rises earlier")); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), ""); }
    if (al("ya", e, 0, 1200)) { big(T("¡Ya!", "Go!"), 0.7); audio.efecto("ya"); } if (!suena.has("musica")) { suena.add("musica"); if (t < v.sol) audio.ponte(v.duelo ? "sol" : "hielo"); audio.volumen(0.3); } audio.corre(quedan <= 2 ? 1 : clamp((t - v.sol) / 16000) * 0.6);
    const de = v.players.filter((p) => p.in).length, cuantos = T(`Quedan ${quedan} de ${de}`, `${quedan} of ${de} left`); if (own && !own.in && !v.duelo) { const volo = sacri.mirando(); return say(volo ?? T("Mirando…", "Watching…"), volo || !otraRonda() ? cuantos : T("Regresas en la siguiente ronda", "You're back next round")); } if (own && own.out !== null) return say(otraRonda() ? T("Regresas en la siguiente ronda", "You're back next round") : T("Caíste al mar", "You fell in the sea"), cuantos);
    const der = v.sol + REGLAS.AVISA; return say(t >= v.sol ? (t < der + REGLAS.ANILLO * v.R ? T("¡Se derrite la orilla!", "The edge is melting!") : T("¡Ya casi no hay hielo!", "Almost no ice left!")) : nr, cuantos);
  }
  if (v.phase === "fin") {
    const w = v.gano[0], p = v.players[w]; if (al("fin", e, 0)) { audio.ponte("calma"); audio.volumen(0.2); audio.efecto("fin"); big(w === propio() ? T("¡Ganaste la ronda!", "You won the round!") : T(`¡Gana ${arroba(w)}!`, `${arroba(w)} wins!`), 1.6); brillos(guys[w].root.position.clone().add(V(0, 1.1)), 20, CONFETI, { up: 4.4, spread: 2.2, size: 0.3, life: 1.2 }); } if (al("pts", e, 420)) for (const [i, n] of v.pts) if (guys[i].root.visible) pop(`+${n}`, guys[i].root.position.clone().add(guys[i].tag), i === propio() || i === w ? "yo" : "", i === propio() || i === w ? null : color(i));
    return say(v.juntos ? T(`Cayeron juntos: ${arroba(w)} rompió menos hielo`, `They fell together: ${arroba(w)} broke less ice`) : p.out === null ? T(`¡${arroba(w)} no se cayó!`, `${arroba(w)} stayed up!`) : T(`${arroba(w)} fue la última persona en caer`, `${arroba(w)} was the last to fall`), v.duelo ? T("Gana el desempate", "Wins the tiebreaker") : v.ronda < v.rondas ? T(`Sigue la ronda ${v.ronda + 1}`, `Round ${v.ronda + 1} is next`) : v.rondas > 1 ? T("Fue la última ronda", "That was the last round") : "");
  }
}
/** Tu círculo, dónde vas a caer y el botón (late cuando toca: tu hielo está por irse, o brincando ya no alcanzas y lanzándote sí). */
function guia(v, t, ms) {
  const p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !ended && !paused() && esta(p) && u === null, b = va ? REGLAS.boton(v, p, t) : null, g = guys[propio()], enp = va && !p.j && !p.c; mio.visible = Boolean(enp && !REGLAS.tirado(p, t)); if (mio.visible) { mio.position.set(g.disco.position.x, g.disco.position.y + 0.004, g.disco.position.z); mio.scale.setScalar(0.54 + Math.sin(ms / 240) * 0.025); }
  const c = va ? REGLAS.caera(v, p, t) : null, cabe = c && c.piso < pisosDe(v) && c.f - t > 40; meta.visible = Boolean(cabe); if (cabe) { const si = c.id >= 0; meta.material.map = si ? meta.si : meta.no; meta.position.set(c.x, mundo.alturaDe(c.piso) + 0.05, c.z); meta.scale.setScalar(0.5 + (si ? 0 : Math.sin(ms / 60) * 0.04)); }
  const salva = b === 2 && c && c.id < 0 && REGLAS.lanzado(v, p, t, rumboD >= 0 ? rumboD : p.f).id >= 0, urge = enp && b === 1 && p.h >= 0 && REGLAS.muere(v, p.h) - t < REGLAS.REBOTA + 60;
  if (v?.phase === "play" && !ensayo && t - v.at > 9000) $("teclas").hidden = true; const e = $("pega"); e.classList.toggle("ya", Boolean(salva || urge)); e.classList.toggle("no", va && b === null); e.classList.toggle("aire", va && (b === 2 || Boolean(p.j?.l || p.c?.l)));
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = practican(t); while (ensayo && (w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") { practica(); break; } } if (hubo && ensayo) deLaSala(copia(REGLAS.view(ensayo))); }
  const t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t); if (v) mundo.niveles(pisosDe(v));
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m, pisosDe(v)) : null, [w, h] = mv ? [mv, m] : [v, t]; reune(room.pausedAt ? 0 : dt); if (!ended && !sacri.activo()) mirada(v, t); if (!ended) mundo.hielos(sacri.activo() || (u !== null && !mv) ? null : w, w?.phase === "fin" ? Math.min(h, w.at) : h, ms, seRompe); /* al ganar, el hielo se queda como estaba: nadie celebra en el aire */ script(v, t);
  if (v && !paused()) { if (!ended) { novedades(w, h, mv ? "m" : ""); if (!mv && u === null) amanece(v, t); gente(w, h, ms, dt, Boolean(mv)); } else guys.forEach((g) => { mueveCuerpo(g, dt); if (!g.podio) return; if (!g.puesto) { turn(g, "upperL", Z, 1.5 + Math.sin(ms / 170) * 0.3); turn(g, "upperR", Z, -1.5 + Math.sin(ms / 170) * 0.3); g.root.position.y = g.podio.y + Math.sin(ms / 240) * 0.02; } else { g.root.position.y = g.podio.y + Math.sin(ms / 620 + g.i * 1.7) * 0.05; g.cubo.position.y = g.root.position.y; } }); }
  else if (!v) guys.forEach((g, i) => { const a = (i / guys.length) * TAU + 0.4; g.root.visible = true; g.root.position.set(Math.cos(a) * 1.5, 0, Math.sin(a) * 1.3); g.root.rotation.y = 0; g.anima("idle"); mueveCuerpo(g, dt); g.disco.visible = true; g.disco.position.set(g.root.position.x, 0.016, g.root.position.z); });
  anfitrion(mv ? null : v, t, ms, dt * (room.pausedAt ? 0.3 : 1)); frameCamera(dt, v, t); guia(v, t, ms); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}
// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() { mundo.llena(); mundo.hielos(null, 0, 0); for (const g of guys) { g.root.visible = true; g.disco.visible = true; } await stage.calienta(crew, [kuzan, ...guys], { ...mundo.DIBUJOS, si: meta.si, no: meta.no }); mundo.limpia(); for (const g of guys) vacia(g); mio.visible = meta.visible = false; view = null; }

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, rondas = Number(HASH.get("n")) || 3, pisos = Number(HASH.get("p")) || 3, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto,@caro,@dani").split(",").slice(0, REGLAS.MAX), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, rondas, pisos, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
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
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([kuzan, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, get kuzan() { return kuzan; }, get general() { return general; }, set ritmo(k) { hora(); ritmo = k; } };
