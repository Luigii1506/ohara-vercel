// «Las arenas de Crocodile»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en crocodile-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&lag=160][&bucle=1][&ya=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres)
// Palanca (o WASD / flechas) y un solo botón (Espacio): Brincar; otra vez en el aire, sentón.
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso lo tuyo se ve al instante. Que alguien
// se hundió solo se enseña cuando la sala ya lo dijo o ya pasó `SEGURO`: nadie se hunde y luego «regresa».
import * as THREE from "three";
import * as REGLAS from "./crocodile-reglas.js";
import * as audio from "./crocodile-audio.js";
import { crearBot } from "./crocodile-bot.js";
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
import { COLOR, crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
const CONFETI = ["#ffc53a", "#ff7a4a", "#2c80ea", "#2fae4c", "#ffffff"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.74, { hacia, vivo: esta } = REGLAS;
let mundo, crew, croc, guys = [], podio = [], mio, objetivo, shake = 0;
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
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
function cuenta(t) {
  if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); return eco;
}
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };
/** Los que se hundieron según esta cuenta se enseñan hasta que la sala lo confirma (o ya pasó `SEGURO`): por un tirón del internet a lo mejor sí llegaron. */
const SEGURO = 260, seguro = (h, t, muestra) => muestra || ensayo || t - h.t >= SEGURO || Boolean(base?.hechos.some((q) => q.key === h.key)), hundido = (v, i, t, muestra) => v.players[i].out !== null && (muestra || ensayo || t - v.players[i].out >= SEGURO || (base?.players[i] ?? {}).out !== null);

// ---------- La gente ----------
const ROPA = TRAJES.alabasta.ropa, mueveCuerpo = (g, dt) => g.update(dt);
function muneco(g, i, c) { g.root.scale.setScalar(SIZE); scene.add(g.root); g.disco = mundo.disco(c); g.sombra = mundo.sombra(0.5); scene.add(g.disco, g.sombra); return Object.assign(g, { i, giro: 0, puff: 0, lejos: true, visto: {}, tag: V(0, 1.72), alt: 0, base: 0, brinco: 0, golpe: 0, abajo: true }); }
function quita(g) { scene.remove(g.root, g.disco, g.sombra); }
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) quita(g); for (const id of ["tags", "marca"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null; $("marca").className = `m${room.seats.length}`;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i), g = muneco(crew.crear({ color: c, ropa: ROPA }), i, c); guys.push(g);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
  if (me() >= 0) mio.material.color.set(color(me())).lerp(new THREE.Color("#ffffff"), 0.4);
}
let armado = false;
function arma() {
  if (armado) return; armado = true; mundo = crearMundo(stage); croc = crew.crear({ color: COLORES[0], ropa: TRAJES.crocodile.ropa }); croc.root.scale.setScalar(1.45); croc.root.position.copy(mundo.croc); scene.add(croc.root); const s = mundo.sombra(1.1); s.position.copy(mundo.croc).setY(mundo.croc.y + 0.02); scene.add(s);
  const anillo = (a, b, c) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 44).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95, depthWrite: false })); m.visible = false; m.renderOrder = 3; scene.add(m); return m; }; mio = anillo(0.56, 0.66, "#ffffff"); objetivo = anillo(0.6, 0.74, "#ffe04a");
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
const abajoDe = () => { const v = (e) => (e.hidden ? 0 : e.getBoundingClientRect().bottom); return innerWidth >= innerHeight ? Math.max(v($("carta")), v($("say"))) : Math.max(v($("marca")), v($("carta")), v($("say"))); };
const techoAlto = () => (document.documentElement.classList.contains("cine") ? 8 : abajoDe());
const prende = (g, on) => { g.apagado = !on; for (const o of g.root.children) o.visible = on; }, vacia = (g) => { g.disco.visible = g.sombra.visible = false; g.tag.set(0, 1.72, 0); if (g.apagado) prende(g, true); };
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan en la arena que sigue. */
const otraRonda = () => { const v = playing(); return Boolean(v) && v.ronda < REGLAS.ARENAS && !v.duelo; };
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["de esta arena", "for this arena"], regreso: () => (otraRonda() ? T("Regresas en la siguiente arena", "You're back next arena") : ""), suelta: (i) => vacia(guys[i]), esconde: (i) => { vacia(guys[i]); if (i === me()) mio.visible = objetivo.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Sale un color y corres a esa piedra: las demás se hunden. Brinca sobre los demás para aplastarlos; toca otra vez en el aire y los aplastas más fuerte. Practica mientras empieza.", "A color comes up and you run to that stone: the others sink. Jump on the others to squash them; tap again in the air to squash them harder. Practice while you wait.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "punto" : "puntos"}`, `${p.score} ${p.score === 1 ? "point" : "points"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = rank[1]?.score === won.score;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: T("Con los mismos puntos gana quien aguantó más tiempo", "Same points: whoever lasted longest wins") })] : []), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big", "carta"]) $(id).hidden = true; $("panel").hidden = false; said = ""; mio.visible = objetivo.visible = false; entra.destello("#ffe9b0", 0.7); $("borde").className = ""; view = null; mundo.limpia(); mundo.escena(true); mundo.tormenta(0); for (const e of ESTRELLAS) e.visible = false;
  // Los tres primeros en sus piedras; los demás atrás, en una grada, donde también se ven.
  const atras = rank.length - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.2), largo = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.2 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.6 : 0; /* nadie queda justo detrás de quien ganó */ if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(largo, 2, 1.3).translate(centro, 1, -2.3), mundo.toon("#c08a4e"), 0.035); mundo.pon(d, new THREE.BoxGeometry(largo + 0.1, 0.12, 1.4).translate(centro, 2, -2.3), mundo.toon("#ffcf3f"), 0.02); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], c = color(p.seat), alto = k < 3 ? [1.25, 0.8, 0.5][k] : 2.06, x = k < 3 ? [0, -1.75, 1.75][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2; if (k < 3) { const d = new THREE.Group(); mundo.pon(d, new THREE.CylinderGeometry(0.66, 0.72, alto, 32).translate(0, alto / 2, 0), mundo.toon(c), 0.03); mundo.pon(d, new THREE.CylinderGeometry(0.73, 0.73, 0.09, 32).translate(0, alto - 0.04, 0), mundo.toon("#ffcf3f"), 0.02); d.position.set(x, 0, z); scene.add(d); podio.push(d); }
    vacia(g); g.podio = V(x, alto, z); g.root.visible = true; g.disco.visible = false; g.root.position.copy(g.podio); g.root.scale.setScalar(0.66); g.root.rotation.set(0, k < 3 ? [0, 0.25, -0.25][k] : 0, 0); if (k > 2) tags[p.seat].classList.add("mini"); g.anima(k === 0 ? "dance" : k < 3 ? "wave" : k === n - 1 ? "sit" : "idle"); g.cara(k === 0 ? "happy" : k === n - 1 ? "cry" : "open");
  });
  audio.ponte("calma"); audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, 3.2, 1.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; arma(); const antesK = seats.key; seats(); if (vivo && antesK !== seats.key) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = `${v.phase}·${v.ronda}·${v.duelo}`; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; base = eco = null; dichos.clear(); suena.clear(); for (const g of guys) { g.lejos = true; g.visto = {}; g.root.visible = true; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; tags.forEach((t) => t.classList.remove("out")); if (v.phase !== "fin" && v.phase !== "play") for (const g of guys) { g.lejos = true; g.visto = {}; }
  if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); } if (v.phase === "lista" || v.phase === "empate") { suena.clear(); mundo.limpia(); if (antes) corte(); view = null; mundo.tormenta(v.duelo ? 1 : v.ronda >= REGLAS.ARENAS ? 0.85 : v.ronda === 2 ? 0.3 : 0); } if (v.phase === "play") { suena.clear(); dichos.clear(); mundo.tormenta(v.duelo ? 1 : v.ronda >= REGLAS.ARENAS ? 0.85 : v.ronda === 2 ? 0.3 : 0); }
  if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Lo que acaba de pasar: se ve y se oye una vez. */
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio();
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key) || (h.h === "traga" && !seguro(h, t, muestra))) continue; dichos.add(key); if (!vivo || t - h.t > 1100) continue; const mia = h.i === yo || h.j === yo, k = mia || yo < 0 ? 1 : 0.35;
    if (h.h === "aplasta") {
      const g = guys[h.j], suelo = mundo.alto(h.x, h.z), at = V(h.x, Math.max(suelo, 0) + 0.75, h.z), f = h.s ? 1 : 0; mundo.dibujo("pega", at, { de: 0.6 + f * 0.3, a: 2 + f * 1.3, vida: 0.24 + f * 0.1 }); mundo.humo(at.clone().setY(suelo + 0.12), 4 + f * 5, { size: 0.6 + f * 0.35, up: 0.5, spread: 2 + f * 1.6, vida: 0.45 }); mundo.onda(V(h.x, suelo, h.z), { r: 1.2 + f * 1.1, color: "#ffffff", vida: 0.35 + f * 0.15 }); audio.efecto(h.s ? "aplastaduro" : "aplasta", k); g.cara("ouch", 0.5); brillos(at, 7 + f * 9, ["#ffffff", "#ffe04a"], { up: 3.5 + f * 1.5, spread: 3 + f * 1.5, size: 0.3, life: 0.5 });
      if (h.i === yo || yo < 0) pop(h.s ? T("¡PLAF!", "SPLAT!") : T("¡Plaf!", "Splat!"), at.clone().setY(at.y + 0.5), h.s && yo >= 0 ? "yo" : "", yo < 0 ? color(h.i) : null); if (h.i === yo && h.n > 1) { big(`×${h.n}`, 0.7); audio.efecto("punto"); }
      if (h.j === yo) big(T(`¡${arroba(h.i)} te aplastó!`, `${arroba(h.i)} squashed you!`), 1, true); if (mia) { shake = Math.max(shake, (h.j === yo ? 0.8 : 0.4) + f * 0.35); navigator.vibrate?.(h.j === yo ? [80, 40, 120] : h.s ? [30, 20, 70] : 35); }
    }
    if (h.h === "traga") {
      const own = h.i === yo, p = V(h.x, 0.6, h.z); mundo.traga(h.x, h.z, own ? 1.3 : 1); audio.efecto("traga", own ? 1 : h.by === yo || yo < 0 ? 0.9 : 0.5); shake = Math.max(shake, own ? 1 : 0.35); risa = performance.now() + 1500;
      if (h.k) v.players.forEach((q, i) => { if (i !== h.i && (esta(q) || (h.n === 0 && i === v.cerca)) && (yo < 0 || i === yo)) pop(`+${h.k}`, guys[i].root.position.clone().setY(1.8), i === yo ? "yo" : "", i === yo ? null : color(i)); });
      if (own) { audio.efecto("tetraga"); navigator.vibrate?.([120, 40, 260]); big(h.by !== null && h.by !== undefined ? T(`¡${arroba(h.by)} no te dejó llegar!`, `${arroba(h.by)} kept you from making it!`) : T("¡Te tragó la arena!", "The sand got you!"), 1.6, true); } else if (h.by === yo && yo >= 0) { big(T(`¡${arroba(h.i)} no llegó por tu culpa!`, `${arroba(h.i)} didn't make it because of you!`), 1.1); audio.efecto("punto"); navigator.vibrate?.([20, 30, 70]); } else { if (h.by !== null && h.by !== undefined) pop(T("¡Fuera!", "Out!"), p, "", color(h.by)); if (yo >= 0 && esta(v.players[yo])) audio.efecto("punto"); }
      if (!muestra && !ensayo && h.n === 1) { const w = v.players.findIndex(esta); if (w >= 0) { if (w === yo) big(T("¡Nada más quedas tú!", "You're the last one!"), 1.4); else if (!own) big(T(`¡Solo queda ${arroba(w)}!`, `Only ${arroba(w)} is left!`), 1.3); audio.efecto("ultimo"); } }
    }
  }
}

// ---------- La carta que sale ----------
const simbolo = (c) => `<svg viewBox="0 0 24 24"><path d="${COLOR[c].d}" fill="${COLOR[c].hex}" stroke="${COLOR[c].oscuro}" stroke-width="1.200" stroke-linejoin="round" fill-rule="evenodd"/></svg>`; let puesta = "", barra = null, tics = 0;
function carta(v, t) {
  const c = v && !ended && v.phase === "play" && !paused() ? v.turno : null, va = c && t >= c.de && t < c.sube - 250 ? c : null, k = va ? `${va.de}·${va.c}` : "", e = $("carta"), b = $("borde");
  if (k !== puesta) {
    puesta = k; e.hidden = !va; if (va) {
      const q = COLOR[va.c], lista = CARTAS?.[va.c], n = lista?.length ? lista[va.carta % lista.length] : null, naipe = el("div", { className: "naipe", innerHTML: n?.i.complete && n.i.naturalWidth ? "" : simbolo(va.c) }); if (n?.i.complete && n.i.naturalWidth) naipe.append(n.i.cloneNode()); const dice = el("div", { className: "color", innerHTML: `<b>${T(q.es, q.en)}${va.tapa ? `<small>${T("¿Te acuerdas dónde estaba?", "Remember where it was?")}</small>` : ""}</b>${simbolo(va.c)}<div class="barra"><i></i></div>` });
      const p = el("div", {}, naipe, dice); p.style.setProperty("--c", q.hex); p.style.setProperty("--c1", q.claro); e.replaceChildren(p); barra = p.querySelector(".barra"); b.style.setProperty("--c", q.hex);
    }
  }
  if (va) { const q = clamp((va.cae - t) / (va.cae - va.de)), queda = Math.ceil((va.cae - t) / 500); barra.style.setProperty("--q", q.toFixed(3)); barra.classList.toggle("poco", q < 0.4); if (t < va.cae && queda !== tics) { tics = queda; if (queda <= 4) audio.efecto("tic", queda <= 2 ? 2 : 1); } } b.className = va && t < va.hondo ? (va.cae - t < 700 && t < va.cae ? "on ya" : "on") : "";
}
/** Lo que hacen las piedras se oye una vez. */
function suenaPiedras(v, t, muestra = "") {
  const c = v?.turno, x = v?.prox ?? c; if (x?.tapa && al(`${muestra}tapa${x.de}`, t, x.de - REGLAS.PREVIO)) audio.efecto("tapa"); if (!c) return;
  if (al(`${muestra}carta${c.de}`, t, c.de)) { audio.efecto("carta"); navigator.vibrate?.(25); } if (al(`${muestra}cae${c.de}`, t, c.cae)) { audio.efecto("hunde"); shake = Math.max(shake, 0.55); for (const [i, p] of REGLAS.PIEDRAS.entries()) if (i !== c.i) { mundo.onda(V(p.x, mundo.NIVEL, p.z), { r: 3, color: "#fff0c4", vida: 0.7 }); mundo.humo(V(p.x, mundo.NIVEL + 0.2, p.z), 2, { size: 1.3, cerca: 1.8, spread: 1, up: 1 }); } }
  if (al(`${muestra}sube${c.de}`, t, c.sube - REGLAS.SUBE)) { audio.efecto("sube"); for (const [i, p] of REGLAS.PIEDRAS.entries()) if (i !== c.i) mundo.onda(V(p.x, mundo.NIVEL, p.z), { r: 2.8, color: "#ffe3ae", vida: 0.5 }); }
}

// ---------- Correr y el botón ----------
let rumboD = -1, pegaYa = 0, mandado = 0, dicho = 0;
function manda(t, g, v = -1) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g: 1 } : {}), ...(v >= 0 ? { v } : {}) }; mandado = performance.now(); if (ensayo) { REGLAS.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(REGLAS.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: a quién le caíste encima (se ve al instante) y lo que cambió. Un toque un poco antes de tiempo se guarda y sale en cuanto se puede. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || t >= v.until || !esta(p) || ended) { pegaYa = 0; return; } const ms = performance.now();
  const who = REGLAS.bajo(v, me(), t); if (who >= 0 && dicho !== p.j.a) { dicho = p.j.a; return manda(t, false, who); }
  if (pegaYa) { if (REGLAS.puede(p, t)) { pegaYa = 0; return manda(t, true); } if (ms - pegaYa > 260) pegaYa = 0; } if (rumboD !== p.d && ms - mandado > (rumboD < 0 ? 25 : 60)) manda(t, false);
}

const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: las mismas arenas, fáciles. Se vuelve a armar en cuanto te hundes o quedas al último. */
let bots = null, otra = 0;
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = room.seats.length; ensayo = REGLAS.create(n, (Math.random() * 2 ** 32) >>> 0, t, { level: 1 }); otra = 0; REGLAS.advance(ensayo, t); REGLAS.advance(ensayo, t); bots = ensayo.players.map((_, j) => (j === me() ? null : crearBot(j, 0.35))); olvida(); deLaSala(copia(REGLAS.view(ensayo)));
}
function practican(t) { const v = eco; let hubo = false; if (!v || v.phase !== "play") return false; bots.forEach((b, i) => { const d = b?.(v, t); if (d) hubo = REGLAS.move(ensayo, i, { q: ensayo.players[i].q + 1, t, ...d }, t) || hubo; }); return hubo; }
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Set();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() { const va = propio() >= 0 && !ended && u === null; $("pad").hidden = !va; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr · <kbd>Espacio</kbd> brincar (dos veces: sentón)", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run · <kbd>Space</kbd> jump (twice: slam)"); if (va && !palo.puesta) palo.reposo(); }
/** Hacia dónde apunta el dedo o las teclas. */
function rumbea() {
  if (palo.puesta) { rumboD = Math.hypot(palo.dx, palo.dy) < 9 ? -1 : REGLAS.rumbo(palo.dx, palo.dy); return; }
  const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0), x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"), y = h("KeyS", "ArrowDown") - h("KeyW", "ArrowUp"); rumboD = x || y ? REGLAS.rumbo(x, y) : -1;
}
const golpea = (on) => { $("pega").classList.toggle("on", on); if (on) pegaYa = performance.now(); };
/** Ya no hay dedos en la pantalla: el botón no puede seguir apretado. */
function sinDedos() { if (deDedo.size) golpea(false); deDedo.clear(); }
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); }
  window.focus(); if (e.isPrimary) { sinDedos(); palo.suelta(); } if (!e.target.closest?.("#pega")) return palo.abajo(e); if (me() < 0 || ended) return; deDedo.add(e.pointerId); golpea(true);
}, { passive: false });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { if (deDedo.delete(e.pointerId)) golpea(false); });
const GOLPE = new Set(["Space", "KeyJ", "Enter", "KeyE"]);
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey) return; const a = GOLPE.has(e.code), m = /^(Key[WASD]|Arrow)/.test(e.code); if (!a && !m) return; if (e.target.closest?.("#sonidos,#sacri,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (a) golpea(true); else { teclas.add(e.code); rumbea(); } });
addEventListener("keyup", (e) => { if (GOLPE.has(e.code)) golpea(false); if (teclas.delete(e.code)) rumbea(); });
addEventListener("blur", () => { teclas.clear(); rumbea(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); sinDedos(); palo.suelta(); pegaYa = 0; rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): el desierto con el nombre · Crocodile toca el suelo y todo se vuelve arena movediza · una jugada de muestra y 3, 2, 1. */
const E = { croc: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.crocodile }, TOCA = 1750, MFIN = 5500, entra = crearEntrada(); let u = null;
/** La muestra son las reglas de verdad con guion: sale el rojo; uno le brinca en la cabeza a otro, lo deja plano y no llega. Luego, en la piedra buena, el sentón. */
const muestra = { s: null, m: 0, q: null }, MT = { de: 450, cae: 2150, hondo: 2800, sube: 5000 };
function guion(m) {
  const M = muestra, dos = guys.length < 3; if (!M.s || m < M.m - 100) {
    M.m = 0; M.paso = 0; M.dicho = 0; M.q = [0, 0, 0]; const s = (M.s = REGLAS.view(REGLAS.create(guys.length, 1, 0, { level: 2 }))); Object.assign(s, { phase: "play", at: -3000, until: 1e9, ya: 0, wait: 0, hechos: [], ronda: 1, col: [0, 1, 2, 3, 4, 5], turno: { n: 0, i: 1, c: 0, carta: 0, k: 0.62, ...MT } }); [[-1.5, 0.9, 30], [0.1, -0.9, 0], [-0.1, 0.25, 0]].forEach(([x, z, f], i) => s.players[i] && Object.assign(s.players[i], { x, z, f, t: 0 })); if (dos) Object.assign(s.players[1], { x: -0.1, z: 0.25 }); s.players.slice(3).forEach((p) => (p.in = false));
  }
  const s = M.s, P = s.players, R1 = REGLAS.PIEDRAS[1], plano = dos ? 1 : 2; // a quién aplasta primero
  while (M.m < m) {
    const t = M.m, o = P.map((p) => REGLAS.donde(s, p, t)), a = (i, x, z) => (Math.hypot(x - o[i].x, z - o[i].z) < 0.16 ? -1 : REGLAS.rumbo(x - o[i].x, z - o[i].z)), orden = [], va = (d, g, v) => orden.push([0, d, g, v]);
    if (t >= 900 && M.paso === 0) { M.paso = 1; va(a(0, o[plano].x, o[plano].z), 1); } else if (t >= 1080 && M.paso === 1) { const d = Math.hypot(o[plano].x - o[0].x, o[plano].z - o[0].z); if (d < 0.5 || t > 1400) { M.paso = 2; va(-1, 1); } else va(a(0, o[plano].x, o[plano].z)); } else if (M.paso === 2) { if (P[plano].k) M.paso = 3; } else if (M.paso === 3) va(a(0, R1.x - 0.75, R1.z + 0.1)); // brinco, sentón, y a la piedra roja
    if (!dos) { orden.push([1, t > 850 ? a(1, R1.x + 0.55, R1.z - 0.1) : -1]); if (t > 3600 && M.paso === 3) { M.paso = 4; orden.pop(); va(a(0, o[1].x, o[1].z), 1); } else if (M.paso === 4) va(a(0, o[1].x, o[1].z)); }
    const v = REGLAS.bajo(s, 0, t); if (v >= 0 && M.dicho !== P[0].j.a) { M.dicho = P[0].j.a; orden.splice(0, orden.length, ...orden.filter((q) => q[0])); va(P[0].d, 0, v); if (M.paso === 4) M.paso = 5; }
    for (const [i, d, g, v2] of orden) { const p = P[i]; if (p && esta(p) && (d !== p.d || g || v2 >= 0)) REGLAS.forma(s, { i, q: ++M.q[i], t: t + 1, d, ...(g ? { g: 1 } : {}), ...(v2 >= 0 ? { v: v2 } : {}) }); } M.m += 25; REGLAS.cuenta(s, M.m);
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) { controles(); mundo.sale(1); } if (u === null) return; mundo.sale(u < E.croc + TOCA ? 0 : clamp((u - E.croc - TOCA) / 900));
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.croc - 80, chico: T("Las arenas de", "Quicksand of"), grande: "Crocodile" }, fichas: [{ de: E.croc + 150, a: E.muestra - 60, chico: T("Sir Crocodile · Baroque Works", "Sir Crocodile · Baroque Works"), grande: "Crocodile" }] });
  if (entra.pasa("viento", u, 60)) audio.efecto("tapa"); if (entra.pasa("croc", u, E.croc)) entra.destello("#ffe0a0", 0.5); if (entra.pasa("risa", u, E.croc + 250)) { audio.efecto("risa"); risa = performance.now() + 1100; }
  if (entra.pasa("toca", u, E.croc + TOCA)) { audio.efecto("tierra"); shake = 1.2; mundo.tormenta(0.5); for (let k = 0; k < 4; k++) mundo.onda(V(0, mundo.NIVEL, mundo.croc.z + 2), { r: 5 + k * 3, color: "#fff0c4", vida: 1.1, k: -k * 0.18 }); mundo.humo(mundo.croc.clone(), 12, { size: 1.6, up: 1.6, spread: 2.6, cerca: 1.5, vida: 0.9 }); }
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffe9b0", 0.75); dichos.clear(); mundo.tormenta(0); mundo.limpia(); for (const g of guys) { g.lejos = true; g.visto = {}; } muestra.s = null; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); for (const g of guys) { g.lejos = true; g.visto = {}; } mundo.limpia(); view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2000 + k * 660)) { big(String(3 - k), 0.62); audio.efecto("cuenta"); }
}

// ---------- La gente en cada cuadro ----------
const ESTRELLAS = [];
function estrella(k, pos, a, alto = 1.55) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.scale.setScalar(0.26); s.renderOrder = 10; scene.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.55, pos.y + alto + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.36); }
const TRAGA = 620;
function gente(v, t, ms, dt, esMuestra) {
  let mareos = 0; const yo = esMuestra ? -1 : propio(), jugando = v.phase === "play", f = REGLAS.fase(v, t);
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo, pos = g.root.position; if (!p.in && v.sac && (v.sac.a === i || v.sac.b === i)) return vacia(g); // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = p.in && !(u !== null && u < E.muestra); if (!g.root.visible) { g.lejos = true; return vacia(g); }
    const at = REGLAS.donde(v, p, t), piso = () => { const y = mundo.alto(pos.x, pos.z), arena = y < -0.4; g.disco.visible = !arena && pos.y - y < 0.5; g.disco.position.set(pos.x, y + 0.014 + i * 0.0006, pos.z); g.sombra.visible = !arena && !g.disco.visible; if (g.sombra.visible) { g.sombra.position.set(pos.x, y + 0.012, pos.z); g.sombra.scale.setScalar(0.5 * (1 - clamp((pos.y - y) / 3) * 0.5)); } };
    if (p.out !== null && p.k === null && hundido(v, i, t, esMuestra)) { // se lo traga la arena
      g.visto.fuera ??= t - p.out > 1600 ? ms - 9999 : ms; const e = (ms - g.visto.fuera) / TRAGA; vacia(g); if (e >= 1) { g.root.visible = false; return; } if (!g.visto.cayendo) { g.visto.cayendo = true; g.visto.y = pos.y; } const at2 = Math.min(1, dt * 14); pos.x += (p.x - pos.x) * at2; pos.z += (p.z - pos.z) * at2; pos.y = mix(Math.min(g.visto.y, 0), mundo.NIVEL - 1.75, e * e * 0.7 + e * 0.3); g.giro += dt * 9; g.root.rotation.set(0, g.giro, Math.sin(e * 14) * 0.14); g.root.scale.setScalar(SIZE); g.anima("panic"); g.cara("cry"); mueveCuerpo(g, dt * 1.4); for (const [b, s] of [["upperL", 1], ["upperR", -1]]) turn(g, b, Z, s * 2.1); return;
    } if (p.out === null) g.visto.fuera = g.visto.cayendo = undefined;
    const h = hacia(p.f), j = jugando ? p.j : null, aire = Boolean(j) && t < j.f, suelo = mundo.alto(at.x, at.z); g.tag.set(0, 1.72, 0); if (g.apagado) prende(g, true);
    if (jugando && REGLAS.tirado(p, t)) { // plano como calcomanía, viendo al cielo; al final se infla y se para
      const e = t - p.k.a, falta = p.k.u - t, fuerte = Boolean(p.k.s), llega = clamp(e / 80), para = falta < 170 ? 1 - falta / 170 : 0; if (g.golpe !== p.k.a) { g.golpe = p.k.a; g.planoY = pos.y; g.giro = corre(g.giro, 0, 1); }
      g.lejos = false; g.alt = 0; g.abajo = true; const y = mix(Math.max(g.planoY, suelo), suelo, clamp(e / 90)), tiembla = Math.sin(e / 26) * Math.exp(-e / 110); g.root.position.set(at.x, y, at.z);
      if (e < 80) { g.root.rotation.set(0, 0, 0); g.root.scale.set(SIZE * mix(1, 1.5, llega), SIZE * mix(1, 0.16, llega), SIZE * mix(1, 1.4, llega)); } // el pisotón
      else if (!para) { const w = SIZE * (fuerte ? 1.62 : 1.38) * (1 + tiembla * 0.22); g.root.rotation.set(-PI / 2, 0, 0); g.root.scale.set(w, SIZE * (fuerte ? 1.02 : 0.94) * (1 - tiembla * 0.16), SIZE * (fuerte ? 0.05 : 0.09)); pos.y += 0.05; pos.z += 0.6; }
      else { g.root.rotation.set(0, 0, 0); g.root.scale.set(SIZE * mix(1.45, 1, brinco(para)), SIZE * mix(0.2, 1, brinco(para)), SIZE * mix(1.45, 1, brinco(para))); }
      g.anima("stand"); g.cara(fuerte || e > 80 ? "stars" : "ouch"); mueveCuerpo(g, dt * 0.2); if (!para && e >= 80) { turn(g, "upperL", Z, 1.5); turn(g, "upperR", Z, -1.5); } if (mareos < 18 && e > 120) for (let q = 0; q < (fuerte ? 4 : 2); q++) estrella(mareos++, V(at.x, y, at.z), ms / 260 + (q * TAU) / (fuerte ? 4 : 2), 0.55); if (!para && e >= 80) g.tag.set(0, 0, -1.62); /* arriba de su cabeza, sin taparle la cara */ else g.tag.set(0, 0.6 + para, 0); const z = pos.z; pos.z = at.z; piso(); pos.z = z; return;
    }
    if (g.golpe) { g.golpe = 0; pos.set(at.x, suelo, at.z); }
    if (g.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 7) { pos.set(at.x, 0, at.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); g.alt = 0; } acercar(pos, at, dt, own ? 30 : 15, REGLAS.VEL);
    if (j && g.brinco !== j.a) { g.brinco = j.a; g.giroS = false; g.base = j.r ? 0 : Math.min(0, suelo); if (t - j.a < 350 && !j.r) { audio.efecto("brinca", own || yo < 0 ? 0.9 : 0.28); mundo.humo(V(pos.x, suelo + 0.08, pos.z), 2, { size: 0.42, up: 0.3, spread: 1.1, vida: 0.32 }); } }
    if (aire) {
      const sube = REGLAS.alto(p, t); g.alt = own || sube < g.alt ? sube : g.alt + (sube - g.alt) * (1 - Math.exp(-dt * 26)); g.abajo = false; const y = g.alt + g.base * (1 - clamp((t - j.a) / 240)), e = j.s ? t - j.s : -1, gira = e >= 0 && e < REGLAS.CUELGA ? suave(e / (REGLAS.CUELGA * 0.8)) * TAU : 0, C = 0.72;
      if (e >= 0 && !g.giroS) { g.giroS = true; if (e < 300) { audio.efecto("gira", own || yo < 0 ? 0.9 : 0.3); mundo.dibujo("aro", V(pos.x, y + C, pos.z), { de: 0.5, a: 1.5, vida: 0.22, alpha: 0.8 }); } }
      g.giro = corre(g.giro, Math.atan2(h.x, h.z), Math.min(1, dt * 16)); const va = j.v - (REGLAS.GRAVE * (t - j.a)) / 1000, largo = e >= 0 ? (e < REGLAS.CUELGA ? 0.94 : 1.14) : 1 + clamp(Math.abs(va) / REGLAS.BRINCO) * 0.09; g.root.scale.set(SIZE / Math.sqrt(largo), SIZE * largo, SIZE / Math.sqrt(largo));
      g.root.rotation.set(-gira, g.giro, 0, "YXZ"); pos.y = y + C - C * Math.cos(gira); if (gira) { pos.x = at.x + C * Math.sin(gira) * Math.sin(g.giro); pos.z = at.z + C * Math.sin(gira) * Math.cos(g.giro); g.tag.set(at.x - pos.x, y + 1.72 - pos.y, at.z - pos.z); } // gira por la cintura
      g.anima(e >= 0 ? "sit" : "stand"); if (ms > (g.visto.cara ?? 0)) g.cara(j.r || e >= 0 ? "happy" : "open"); mueveCuerpo(g, dt); const brazo = e >= 0 ? 2.3 : va > 0 ? 2.1 : 1.45 + Math.sin(ms / 45) * 0.18; turn(g, "upperL", Z, brazo); turn(g, "upperR", Z, -brazo); if (e >= REGLAS.CUELGA && !calm) mundo.dibujo("viento", V(pos.x, y + 1.5, pos.z), { de: 0.3, a: 0.2, ancho: 3, vida: 0.12, giro: PI / 2, alpha: 0.8 });
      if (t < p.inm && !calm) prende(g, ms % 130 > 45); return piso();
    }
    const cayo = !g.abajo; g.abajo = true; g.alt = 0; if (cayo && jugando && j) { const s = Boolean(j.s), fuerte = own || yo < 0 ? 1 : 0.35; g.aplana = ms; audio.efecto(s ? "sentonazo" : "cae", fuerte * (s ? 1 : 0.6)); mundo.humo(V(pos.x, suelo + 0.1, pos.z), s ? 8 : 2, { size: s ? 0.8 : 0.42, up: s ? 0.7 : 0.3, spread: s ? 3 : 1.2, vida: s ? 0.5 : 0.32 }); if (s) { mundo.onda(V(pos.x, suelo, pos.z), { r: REGLAS.PISOTON + 0.35, color: "#fff0c4", vida: 0.35 }); if (own) { shake = Math.max(shake, 0.55); navigator.vibrate?.(30); } } }
    if (cayo && jugando) pos.y = suelo; const sentado = jugando && REGLAS.sentado(p, t), camina = jugando && p.out === null && p.d >= 0 && t > p.t - 80 && !paused() && !REGLAS.atado(p, t), y = mundo.alto(pos.x, pos.z); pos.y = y < pos.y ? (jugando ? y : Math.max(y, pos.y - dt * 9)) : mix(pos.y, y, Math.min(1, dt * 20)); // si se acabó mientras iba en el aire, baja completo
    const hunde = f >= 1 && jugando && !REGLAS.salvo(v, pos.x, pos.z, t, REGLAS.PERDONA); let anim = "idle", cara = "open", giro = Math.atan2(h.x, h.z), inclina = camina ? 0.12 : 0;
    if (v.phase === "fin") { const bien = v.gano.includes(i); anim = bien ? "dance" : "stand"; cara = bien ? "happy" : "open"; giro = 0; }
    else if (sentado) { anim = "sit"; cara = "ouch"; }
    else if (camina) { anim = "run"; cara = hunde ? "ouch" : "open"; if (ms > g.puff) { g.puff = ms + 170; mundo.humo(V(pos.x - h.x * 0.3, pos.y + 0.08, pos.z - h.z * 0.3), 1, { size: 0.36, up: 0.4, spread: 0.3, vida: 0.34, cerca: 0.06, alpha: 0.85 }); } } else if (hunde) { anim = "panic"; cara = "ouch"; }
    else if (v.phase === "lista" || v.phase === "empate") giro = 0;
    g.giro = corre(g.giro, giro, Math.min(1, dt * 18)); g.incl = mix(g.incl ?? 0, inclina, Math.min(1, dt * 24)); g.root.rotation.set(g.incl, g.giro, 0, "YXZ"); { const q = clamp((ms - (g.aplana ?? -999)) / 170), k = 1 - Math.sin(PI * q) * 0.16; g.root.scale.set(SIZE / Math.sqrt(k), SIZE * k, SIZE / Math.sqrt(k)); } g.anima(anim); if (ms > (g.visto.cara ?? 0)) g.cara(cara); mueveCuerpo(g, camina ? dt * (hunde ? 0.8 : 1.15) : dt);
    if (hunde) { const z = Math.sin(ms / 60 + i) * 0.25; turn(g, "upperL", Z, 1.5 + z); turn(g, "upperR", Z, -1.5 + z); if (ms > g.puff - 90) { g.puff = ms + 180; mundo.dibujo("grano", V(pos.x, mundo.NIVEL + 0.1, pos.z), { de: 0.2, a: 0.1, vida: 0.5, v: V((Math.random() - 0.5) * 2, 2.2, (Math.random() - 0.5) * 2), cae: 9 }); } }
    if (jugando && t < p.inm && !calm) prende(g, ms % 130 > 45); // parpadea: nadie lo puede aplastar todavía
    piso();
  });
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}
/** Alguien se sacrifica: todos aparecen juntos y de frente en el centro; al acabar, cada quien sigue donde iba. */
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.escena(null); for (const g of guys) g.lejos = true; view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (esta(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; for (const e of ESTRELLAS) e.visible = false; } const fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length;
  mundo.escena(true); rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i), f = Math.floor(n / fila), en = f ? rivales.length - fila : fila; vacia(g); g.root.visible = true; if (nueva) { g.root.position.set(n < 0 ? 0 : ((n % fila) - (en - 1) / 2) * 1.6, 0, n < 0 ? 3.5 : -f * 1.7); g.root.rotation.set(0, 0, 0); g.root.scale.setScalar(SIZE); g.incl = 0; } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); mueveCuerpo(g, dt); } });
}

// ---------- Crocodile ----------
let risa = 0, agacha = 0;
function anfitrion(v, t, ms, dt) {
  const g = croc; g.root.visible = u === null || u >= E.croc; let anim = "stand", cara = "open", baja = 0; const cab = () => g.root.position.clone().setY(g.root.position.y + 3.05);
  if (u !== null && u >= E.croc && u < E.muestra) { const m = u - E.croc; if (m < TOCA - 250) { cara = "happy"; globo("c", T("Kuahahaha… ¿Agua? Aquí nada más hay arena.", "Kuahahaha… Water? There's only sand here."), cab(), "grande"); } else { baja = 1; if (m > TOCA + 100) globo("c", T("¡QUE SE LOS TRAGUE!", "SWALLOW THEM ALL!"), cab(), "grande"); } }
  else if (v && (v.phase === "lista" || v.phase === "empate")) { const e = t - v.at; cara = "happy"; anim = e < 1500 ? "cheer" : "stand"; if (e > 1400 && e < 2850) globo("c", v.duelo ? T("Uno de ustedes sobra.", "One of you has to go.") : v.ronda >= REGLAS.ARENAS ? T("¡Ahora sí: Desert Spada!", "Now for real: Desert Spada!") : v.ronda === 2 ? T("La arena tiene más hambre.", "The sand is hungrier now.") : T("Bienvenidos a mi desierto.", "Welcome to my desert."), cab()); }
  else if (v?.phase === "play" && v.turno && t >= v.turno.cae - 150 && t < v.turno.sube - REGLAS.SUBE) baja = 1; else if (ended) cara = "ouch"; if (ms < risa && !baja) { anim = "cheer"; cara = "happy"; }
  agacha = mix(agacha, baja, Math.min(1, dt * 9)); g.root.rotation.y = corre(g.root.rotation.y, baja ? 0.25 : Math.sin(ms / 2100) * 0.2, Math.min(1, dt * 6)); g.anima(anim); g.cara(cara); g.update(dt); if (agacha > 0.02) { turn(g, "spine", X, 0.62 * agacha); turn(g, "upperR", X, -0.55 * agacha); turn(g, "upperL", Z, 0.7 * agacha); } // la mano al suelo
  if (!calm && ms > (g.humea ?? 0) && u === null) { g.humea = ms + 420; mundo.dibujo("humo", g.root.position.clone().add(V(0.45, 1.95, 0.75)), { de: 0.12, a: 0.42, vida: 1.1, v: V(0.15, 0.7, 0), alpha: 0.7, color: "#f4eee6" }); }
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
function toma(v, t) {
  if (ended) { const n = guys.length; return { x: n === 8 || n === 6 ? -0.45 : 0, y: n > 3 ? 2.1 : 1.6, z: 0, w: n > 6 ? 7.4 : n > 4 ? 6.6 : 6, h: n > 3 ? 4.7 : 3.9, tilt: 0.13, dist: 14, e: 9 }; } const f = v && sacri.foco(), k = ancho(), muchos = v && v.players.filter(esta).length > 5;
  if (f) return f.de === "a" ? { x: 0, y: 1.1, z: 2.8, w: 4.6, h: 4.4, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { x: 0, y: 0.9, z: muchos ? 0.8 : 1.3, w: muchos ? 6.8 : 5.6, h: muchos ? 5.6 : 5, tilt: 0.46, dist: 14, e: 9 } : { x: 0, y: 2, z: 0, w: 5.6, h: 5, tilt: 0.16, dist: 14, e: 7 };
  const p = v && propio() >= 0 && guys[me()] && esta(v.players[me()]) ? guys[me()].root.position : { x: 0, z: 0 }, base0 = { x: p.x * 0.24, y: 0.25, z: p.z * 0.1 - 0.1, w: mix(10.9, 15, k), h: mix(10.4, 11, k), tilt: 0.98, dist: 34, e: 5 }; if (!v) return base0;
  if (v.phase === "lista" || v.phase === "empate") return t - v.at < (v.phase === "empate" ? 2600 : 1900) ? { x: 0, y: 1, z: -4.4, w: mix(8.8, 17, k), h: 9.6, tilt: 0.52, dist: 30, e: 5 } : base0;
  if (v.phase === "fin") { if (v.gano.length !== 1) return base0; const o = guys[v.gano[0]].root.position; return { x: o.x, y: 0.9, z: o.z, w: mix(6.2, 10, k), h: 6, tilt: 0.7, dist: 19, e: 4 }; }
  const c = v.turno; if (c && t >= c.cae + 120 && t < c.sube - REGLAS.SUBE) { const q = REGLAS.PIEDRAS[c.i]; return { x: q.x, y: 0.5, z: q.z, w: mix(7.6, 11.4, k), h: 7.2, tilt: 0.88, dist: 28, e: 3.6 }; } return base0; // las demás ya no están: de cerca a la que se salvó
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.croc) { const q = calm ? 0.7 : paso(u, 0, E.croc); return { x: 2.4 - q * 2.6, y: 4.4 - q * 0.3, z: -19 - q * 1.5, w: mix(15, 28, k) - q * 2, h: 14.5 - q * 2, tilt: 0.13 + q * 0.03, yaw: calm ? 0 : 0.34 - q * 0.34, dist: 32, ...libre }; }
  if (u < E.muestra) { const m = u - E.croc, q = calm ? 0.6 : paso(m, 0, TOCA), z = suave((m - TOCA + 150) / 700), c = mundo.croc; return { x: 0, y: mix(c.y + 1.75, 0.4, z), z: mix(c.z, -1.6, z), w: mix(5.6 - q * 0.9, mix(12.6, 17, k), z), h: mix(5.6 - q * 0.8, 11.4, z), tilt: mix(0.05, 0.62, z), yaw: calm ? 0 : (-0.3 + q * 0.3) * (1 - z), dist: mix(13, 32, z), ...libre }; }
  const m = u - E.muestra, z = suave((m - MT.cae) / 700); return { x: mix(0.3, 2.4, z), y: 0.4, z: mix(0.4, 1.7, z), w: mix(mix(11, 7.8, z), mix(14, 11.5, z), k), h: mix(8.8, 6.8, z), tilt: 0.92, yaw: 0, dist: 28 };
}
const raiz = document.documentElement.style; let topes = ""; const pone = (a, b) => { const k = `${a}·${b}`; if (k === topes) return; topes = k; raiz.setProperty("--abajo", `${a}px`); raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")), fila = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--fila")) || 88, baja = MIRA && !wide; /* en OBS la lista va abajo: ahí no hay palanca y arriba tapaba a Crocodile */ if (marca) pone(Math.round(wide || baja ? fila + (baja ? 34 : 12) : marca.bottom + 6), wide ? 70 : Math.round(marca.bottom) + 8);
  if (esp) $("carta").style.top = `${Math.round(esp.bottom + 8)}px`; else if ($("carta").style.top) $("carta").style.top = "";
  const free = { top: ended ? 24 : esp ? esp.bottom + fila * (wide ? 0.4 : 1) + 12 : wide ? fila + 4 : baja ? fila + 26 : marca ? marca.bottom + 2 : 120, bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : wide ? 6 : baja && marca ? H - marca.top + 6 : !$("pad").hidden ? 126 : 20, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  const goal = { yaw: 0, ...free, ...toma(v, t) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.15, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H); pintaGlobos();
}

/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "carta", "mute", "sacri"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, tapan = ended ? [] : ["marca", "carta"].map((id) => $(id)).filter((e) => !e.hidden).map((e) => e.getBoundingClientRect()), techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i]; g.hidden = cine || !w.root.visible; if (g.hidden) return; const o = w.root.position; if (ended && w.podio && g.classList.contains("mini")) { /* los de atrás llevan su nombre ARRIBA de la cabeza y sin meterse con Crocodile ni con quien ganó */ const [x, y] = project(cam.set(o.x, o.y + 1.2, o.z)), a = g.offsetWidth, h = g.offsetHeight, [cx] = project(cam.set(0, o.y, o.z)), [rx] = project(cam.set(0.62, o.y, o.z)), lado = Math.sign(x - cx) || 1, q = enPodio(g, lado * Math.max(lado * (x - cx), a / 2 + rx - cx) + cx, y - h); if (q) lista.push({ g, x: q[0], y: q[1], w: a, h, podio: true, atras: true, orden: 2 + Math.abs(x - cx) / 1e4 }); return; }
    if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    const [x, y] = project(cam.copy(o).add(w.tag)), a = g.offsetWidth, h = g.offsetHeight; const [bx, by] = project(cam.set(o.x, o.y + 0.35, o.z)); if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 60 || (i !== me() && tapan.some((b) => bx > b.left && bx < b.right && by < b.bottom && by > b.top - 60))) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: y - h, w: a, h, orden: i === me() ? 0 : 1 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (q.atras) for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y - q.h - 4; }
    if (!q.podio) { for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y - q.h - 4; } const tope = techo(q.x, q.w); if (q.y < tope) { q.y = tope; for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: los puntos de cada quien. Al terminar es EXACTAMENTE el resultado. */
function marcador(v, t) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!on) return; const top = Math.max(...v.players.map((p) => p.score)), espera = v.phase === "play" && v.hechos.some((h) => h.h === "traga" && !seguro(h, t, false));
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, antes = Number(n.textContent), sc = espera ? base.players[i].score : p.score; if (antes !== sc) { pon(n, String(sc)); n.className = ""; void n.offsetWidth; n.className = sc > antes ? "sube" : ""; } f.classList.toggle("va", top > 0 && p.score === top); f.classList.toggle("mira", v.phase === "play" && (!p.in || hundido(v, i, t, false))); });
}
function script(v, t) {
  marcador(v, t); const own = v?.players[propio()], e = v ? t - v.at : 0;
  if (!v || ended || ensayo) return; if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  if (v.phase === "intro") { const m = u - E.muestra; if (m < 0) return say(""); if (m > MFIN) return say(T("¡Gana quien junte más puntos!", "Most points wins!"), T("3 arenas · la última vale doble", "3 arenas · the last one counts double")); const cab = () => { const g = guys[0]; return g.root.position.clone().add(g.tag); }; if (m > 880 && m < 1950) globo("m", m < 1300 ? T("¡Brinca!", "Jump!") : T("¡Otra vez!", "Again!"), cab(), "grande"); if (m > 3600 && m < 4350 && guys.length > 2) globo("m2", T("¡Brinca!", "Jump!"), cab(), "grande"); if (m >= MT.de && m < MT.hondo) return say(""); return m < MT.de ? say(T("Sale una carta…", "A card comes up…"), "") : m > 3500 ? say(T("Toca otra vez en el aire: ¡más fuerte!", "Tap again in the air: harder!"), T("Aplastado no se puede mover", "Squashed players can't move")) : say(T("Quien no llega, se hunde", "Miss the stone and you sink"), T("Los que quedan de pie +1", "Everyone still standing +1")); }
  const nr = v.duelo ? T("Desempate", "Tiebreaker") : T(`Arena ${v.ronda} de ${REGLAS.ARENAS}`, `Arena ${v.ronda} of ${REGLAS.ARENAS}`), ultima = !v.duelo && v.ronda >= REGLAS.ARENAS, quedan = v.players.filter((p, i) => p.in && !hundido(v, i, t, false)).length;
  if (v.phase === "lista") { if (al("lista", e, 60)) { big(nr, 1.3); audio.ponte("calma"); audio.volumen(0.3); audio.efecto("risa"); } const f = Math.ceil((v.until - t) / 1000); if (f !== countdown && f <= 1 && f > 0) audio.efecto("cuenta"); countdown = f; return say(ultima ? T("¡La última vale doble!", "The last one counts double!") : nr, ultima ? T("+2 por cada quien que cae antes que tú", "+2 for each person who falls before you") : T("Corre al color que salga", "Run to the color that comes up")); }
  if (v.phase === "empate") { if (al("empate", e, 60)) { big(T("¡Empate!", "It's a tie!"), 1.5); audio.efecto("fin"); } const van = v.players.flatMap((p, i) => (p.in ? [arroba(i)] : [])), f = Math.ceil((v.until - t) / 1000); if (f !== countdown && f <= 2 && f > 0) { big(String(f), 0.8); audio.efecto("cuenta"); } countdown = f; return say(T(`Desempate: ${van.length > 3 ? van.length + " personas" : van.join(" y ")}`, `Tiebreaker: ${van.length > 3 ? van.length + " people" : van.join(" and ")}`), T("El último de pie gana", "Last one standing wins")); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), ""); }
    if (al("ya", e, 0, 1200)) { big(T("¡Atentos!", "Get ready!"), 0.8); audio.efecto("ya"); } if (!suena.has("musica")) { suena.add("musica"); audio.ponte(v.duelo || ultima ? "ultima" : "arena"); audio.volumen(0.3); } audio.corre(clamp(v.n / 10)); if (!$("carta").hidden) return say("");
    const de = v.players.filter((p) => p.in).length, cuantos = T(`${nr} · quedan ${quedan} de ${de}`, `${nr} · ${quedan} of ${de} left`); if (own && !own.in) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), otraRonda() ? T("Regresas en la siguiente arena", "You're back next arena") : ""); if (own && hundido(v, propio(), t, false)) return say(T("Te tragó la arena", "The sand got you"), otraRonda() ? T("Regresas en la siguiente arena", "You're back next arena") : cuantos);
    if (v.prox?.tapa) return say(T("¡La arena tapa los colores!", "Sand is covering the colors!"), T("Acuérdate de dónde está cada uno", "Remember where each one is")); return say(!v.turno ? T("Ahí viene la carta…", "Here comes the card…") : quedan === 1 ? T("¡Solo queda uno!", "Only one left!") : v.col2 ? T("¡Cambiaron de lugar!", "They switched places!") : T("¡Otra vez!", "Again!"), cuantos);
  }
  if (v.phase === "fin") { const w = v.gano; if (al("fin", e, 0)) { audio.ponte("calma"); audio.volumen(0.2); audio.efecto("fin"); big(w.includes(propio()) ? T("¡Ganaste la arena!", "You won the arena!") : T("¡Se acabó!", "It's over!"), 1.5); for (const i of w) brillos(guys[i].root.position.clone().setY(1.5), 20, CONFETI, { up: 5, spread: 2.4, size: 0.34, life: 1.2 }); } const nom = w.map(arroba);
    return say(v.cerca !== null && w[0] === v.cerca ? (v.juntos > 1 ? T(`${nom[0]} fue el que estuvo más cerca`, `${nom[0]} was the closest`) : T(`${nom[0]} fue el último en caer`, `${nom[0]} was the last to fall`)) : w.length ? T(`${nom[0]} aguantó de pie`, `${nom[0]} was the last one standing`) : T("Nadie quedó de pie", "No one was left standing"), v.duelo ? T("Gana el desempate", "Wins the tiebreaker") : v.ronda < REGLAS.ARENAS ? T(`Sigue la arena ${v.ronda + 1}`, `Arena ${v.ronda + 1} is next`) : T("Fue la última arena", "That was the last arena")); }
}
/** Tu círculo (en el aire, dónde vas a caer), a quién le caerías encima y el botón. */
function guia(v, t, ms) {
  const p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !ended && !paused() && esta(p) && u === null, a = va ? REGLAS.puede(p, t) : null, aire = va && REGLAS.vuela(p, t), pos = va ? REGLAS.donde(v, p, t) : null; mio.visible = Boolean(va && !REGLAS.tirado(p, t)) && mundo.alto(pos.x, pos.z) > -0.4; if (mio.visible) { mio.position.set(pos.x, mundo.alto(pos.x, pos.z) + 0.03, pos.z); mio.scale.setScalar(1 + Math.sin(ms / 240) * 0.05); }
  const who = aire ? REGLAS.debajo(v, me(), t, p.j.s || a === "senton" ? REGLAS.PISOTON : REGLAS.PISA) : -1; objetivo.visible = who >= 0; if (who >= 0) { const q = REGLAS.donde(v, v.players[who], t); objetivo.position.set(q.x, mundo.alto(q.x, q.z) + 0.034, q.z); objetivo.scale.setScalar(1 + Math.sin(ms / 60) * 0.1); }
  if (v?.phase === "play" && !ensayo && t - v.at > 9000) $("teclas").hidden = true; const b = $("pega"); b.classList.toggle("ya", who >= 0 && a === "senton"); b.classList.toggle("no", va && !a && !aire); b.classList.toggle("aire", a === "senton" || Boolean(aire && p.j.s));
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = practican(t); while (ensayo && (w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") { practica(); break; } } const yo = ensayo.players[me()]; if (ensayo.phase === "play" && yo.out !== null) { otra ||= t + 1300; if (t > otra) practica(); } if (hubo && ensayo) deLaSala(copia(REGLAS.view(ensayo))); }
  const t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null, [w, h] = mv ? [mv, m] : [v, t]; reune(room.pausedAt ? 0 : dt); if (!sacri.activo()) mundo.piedras(ended || (u !== null && !mv) ? null : w, h, ms, dt); else mundo.piedras(null, 0, ms, dt); carta(w, h); script(v, t);
  if (v && !paused()) { if (!ended) { suenaPiedras(w, h, mv ? "m" : ""); novedades(w, h, mv ? "m" : ""); gente(w, h, ms, dt, Boolean(mv)); } else guys.forEach((g) => mueveCuerpo(g, dt)); } else if (!v) guys.forEach((g, i) => { const a = (i / guys.length) * TAU + 0.4; g.root.position.set(Math.cos(a) * 1.3, 0, Math.sin(a) * 1.3); g.root.rotation.y = 0; g.anima("idle"); mueveCuerpo(g, dt); g.disco.visible = true; g.disco.position.set(g.root.position.x, 0.014, g.root.position.z); });
  anfitrion(mv ? null : v, t, ms, dt * (room.pausedAt ? 0.3 : 1)); frameCamera(dt, v, t); guia(v, t, ms); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() { mundo.llena(); estrella(0, V(0, 1, 0), 0); for (const g of guys) { g.root.visible = true; g.disco.visible = true; } await stage.calienta(crew, [croc, ...guys], mundo.DIBUJOS); mundo.limpia(); ESTRELLAS[0].visible = false; for (const g of guys) vacia(g); mio.visible = objetivo.visible = false; view = null; }
/** Las cartas de verdad (region US) que enseñan el color. Si no llegan, sale el dibujo del color: el juego es el mismo. */
let CARTAS = null; const traeCartas = () => fetch("/api/juegos/crocodile").then((r) => (r.ok ? r.json() : null)).then((d) => { if (!Array.isArray(d?.cartas) || d.cartas.length !== 6) return; CARTAS = d.cartas.map((l) => l.map((c) => { const i = new Image(); i.decoding = "async"; i.alt = ""; i.src = c.src; i.decode?.().catch(() => {}); return { ...c, i }; })); }).catch(() => {});

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto,@caro,@dani").split(",").slice(0, REGLAS.MAX), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
  const solos = s.players.map((_, i) => (i === own && !SOLO ? null : crearBot(i, [0.6, 0.65, 0.5, 0.4, 0.55, 0.45, 0.6, 0.5][i]))), qs = s.players.map(() => 0); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => {
    if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (sacri.prueba(R, s, t) || any) send();
    if (s.phase === "play" && !(s.sac && !s.sac.fin) && t >= s.wait) { const v = structuredClone(R.view(s)); R.cuenta(v, t); solos.forEach((b, i) => { const d = b?.(v, t); if (d) entraJ(i, { q: ++qs[i], t, ...d }); }); }
  }, 16);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); await Promise.race([Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), new Promise((f) => setTimeout(f, 4000))]).catch(() => {}); progress(75);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    traeCartas(); crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([croc, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, get croc() { return croc; }, set ritmo(k) { hora(); ritmo = k; } };
