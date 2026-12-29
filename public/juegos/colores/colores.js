// «La trampa de colores»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en colores-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&lag=160][&bucle=1][&ya=1][&a=@uno,@dos]   en este aparato, sin guardar nada, contra los que juegan solos
// Palanca (o WASD / flechas) y un solo botón: Rodillazo (Espacio). Pintar es caminar.
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso tu pintura sale al instante y el resultado es
// siempre el de la sala. La cámara no se mueve: la isla completa cabe en el teléfono.
import * as THREE from "three";
import * as REGLAS from "./colores-reglas.js";
import * as audio from "./colores-audio.js";
import { crearBot } from "./colores-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { acercar, volar } from "../motor/golpe.js";
import { calm, crearEscena } from "../motor/escena.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo, crearRodillo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
const CONFETI = ["#e23b32", "#ffd42e", "#2f7fe0", "#1fa35c", "#8a4fd8", "#ffffff"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.72, { hacia } = REGLAS, enJuego = REGLAS.vivo;
let mundo, crew, miss, guys = [], columnas = [], mio, objetivo, shake = 0, A = 5, B = 6.6;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a1 = V(), a2 = V();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], letras = [], fichas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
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

function muneco(g, i) {
  g.root.scale.setScalar(SIZE); scene.add(g.root); g.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide));
  g.rodillo = crearRodillo(mundo, color(i)); g.root.add(g.rodillo);
  g.base = new THREE.Group(); for (const [r0, r1, c, o] of [[0, 0.5, "#ffffff", 0.9], [0.5, 0.6, color(i), 1], [0.6, 0.68, "#160d1a", 1]]) { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o })); m.position.y = 0.001; g.base.add(m); } scene.add(g.base); g.base.visible = false; return Object.assign(g, { i, giro: 0, puff: 0, llanto: 0, cae: -9e9, brinco: { x: 0, z: 0, m: 0 }, lejos: true, visto: {}, fuera: false, vuelo: null });
}
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me() + armada; if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root, g.base); for (const c of columnas) scene.remove(c); for (const id of ["tags", "cuentas", "marca"]) $(id).replaceChildren(); guys = []; tags = []; letras = []; fichas = []; columnas = []; ensayo = null;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: TRAJES.pintor.ropa }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const b = el("div", { className: "cuenta", hidden: true, textContent: "0%" }); b.style.setProperty("--c", c); $("cuentas").append(b); letras.push(b);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("span", { textContent: "0%" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
    const k = new THREE.Group(), tubo = mundo.pon(k, new THREE.CylinderGeometry(0.56, 0.56, 1, 36).translate(0, 0.5, 0), mundo.toon(c), 0.03), tapa = mundo.pon(k, new THREE.CylinderGeometry(0.64, 0.64, 0.14, 36), mundo.toon(new THREE.Color(c).lerp(new THREE.Color("#ffffff"), 0.35)), 0.025); k.userData = { tubo, tapa }; k.visible = false; scene.add(k); columnas.push(k);
  });
  if (me() >= 0) mio.material.color.set(color(me())).lerp(new THREE.Color("#ffffff"), 0.55);
}
/** La isla se arma con su tamaño (cada dificultad tiene el suyo) y los colores de quienes juegan. Si Ohara la cambia mientras esperan, se quita la anterior. */
let armada = "", base0 = null;
function arma(level) {
  const k = `${level}·${room.seats.map((_, i) => color(i)).join()}`; if (k === armada) return; if (armada) { for (const o of [...scene.children]) if (!base0.has(o) && !o.userData.fijo) scene.remove(o); seats.key = ""; ESTRELLAS.length = 0; } else base0 = new Set(scene.children); armada = k; ({ a: A, b: B } = REGLAS.NIVEL[level] ?? REGLAS.NIVEL[2]); mundo = crearMundo(stage, level, room.seats.map((_, i) => color(i)));
  miss = crew.crear({ color: "#ff9a3d", ropa: TRAJES.goldenweek.ropa }); miss.root.scale.setScalar(1); miss.root.position.copy(mundo.miss); miss.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide)); scene.add(miss.root);
  const anillo = (a, b, c, o = 0.95) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 44).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.visible = false; m.renderOrder = 2; scene.add(m); return m; }; mio = anillo(0.7, 0.8, "#ffffff"); objetivo = anillo(0.72, 0.9, "#ff3a2e");
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("medio", eco?.phase === "play" && !/^\d$/.test(text)); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 12) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techoAlto() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techoAlto = () => (innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine") ? 8 : $("marca").getBoundingClientRect().bottom);
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan a los pocos segundos y su pintura se queda. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["unos segundos", "for a few seconds"], regreso: () => T("Regresas en unos segundos y tu pintura se queda", "You're back in a few seconds and your paint stays"), suelta: (i) => vacia(guys[i]), esconde: (i) => { vacia(guys[i]); guys[i].fuera = true; if (i === me()) mio.visible = objetivo.visible = false; } });
const vacia = (g) => (g.rodillo.visible = false);
/** Qué parte de la isla: entero mientras se juega, con un decimal al contar. */
const pct = (v, n, fino = false) => { const k = REGLAS.parte(v.level, n) / 10; return `${fino ? k.toFixed(1) : Math.round(k)}%`; };
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Camina para pintar de tu color y da la vuelta completa a un pedazo para llenarlo. Con el rodillazo mandas a volar a los demás. Practica mientras empieza.", "Walk to paint in your color, and circle a patch to fill it all in. Your knee kick sends the others flying. Practice while you wait.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [`${(p.score / 10).toFixed(1)}%`, b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = rank[1]?.score === won.score;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: T("Con lo mismo, gana quien pintó más junto a Miss Goldenweek", "Same amount: whoever painted more near Miss Goldenweek wins") })] : []), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big", "reloj"]) $(id).hidden = true; $("panel").hidden = false; said = ""; mio.visible = objetivo.visible = false; mundo.limpia(); for (const e of ESTRELLAS) e.visible = false;
  // Se quedan en su columna, tan alta como lo que pintaron.
  const top = Math.max(1, ...room.view.players.map((p) => p.score)); mundo.pinta(room.view.mapa, performance.now()); mundo.resalta(-1); mundo.hora(0); rank.forEach((p, k) => { const g = guys[p.seat]; ponColumna(p.seat, alturaDe(room.view.players[p.seat].score, top)); g.podio = true; g.root.visible = true; g.root.scale.setScalar(SIZE); g.root.rotation.set(0, 0, 0); vacia(g); g.anima(k ? (k === rank.length - 1 && k > 1 ? "sit" : "wave") : "dance"); g.cara(k ? (k === rank.length - 1 && k > 1 ? "cry" : "open") : "happy"); letras[p.seat].hidden = true; });
  audio.ponte("calma"); audio.volumen(0.12); audio.efecto("gana"); const w = guys[won.seat].root.position; for (let k = 0; k < 7; k++) setTimeout(() => { brillos(w.clone().setY(w.y + 1.6), 24, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }); mundo.salpica(w.clone().setY(w.y + 0.9), CONFETI[k % 5], 7, 1.1); }, k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const otra = armada; arma(m.view?.level ?? m.level ?? 2); seats(); if (vivo && otra !== armada) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = v.phase; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mundo.limpiaPiso(); mios = []; base = eco = null; dichos.clear(); suena.clear(); for (const g of guys) { g.lejos = true; g.visto = {}; g.root.visible = true; g.fuera = false; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; tags.forEach((t) => t.classList.remove("out")); for (const g of guys) if (v.phase !== "fin") g.lejos = true;
  if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); mundo.hora(0, true); mundo.limpiaPiso(); } if (v.phase === "play") { suena.clear(); dichos.clear(); } if (v.phase === "fin") { mundo.limpia(); controles(); }
  if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Lo que acaba de pasar: se ve y se oye una vez. */
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio();
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key)) continue; dichos.add(key); if (!vivo || t - h.t > 1100) continue; const mia = h.i === yo || h.j === yo, k = mia || yo < 0 ? 1 : 0.35, at = h.x === undefined ? null : V(h.x, 0.8, h.z), c = h.i >= 0 ? color(h.i) : "#ffffff";
    if (h.h === "aire") audio.efecto("abanica", k * 0.8);
    if (h.h === "pega" || h.h === "tumba") {
      mundo.dibujo("pega", at, { de: 0.6, a: 2.1, vida: 0.26, detras: false }); mundo.humo(at.clone().setY(0.3), 4, { size: 0.6, spread: 1.6, vida: 0.45 }); audio.efecto("golpe", k); guys[h.j].cara("ouch", 0.9); brillos(at, 10, ["#ffffff", "#ffe04a"], { up: 3.5, spread: 3, size: 0.3, life: 0.5 });
      if (h.j === yo) big(h.h === "tumba" ? T("¡Te tumbaron!", "Knocked down!") : T(`¡${arroba(h.i)} te dio un rodillazo!`, `${arroba(h.i)} kneed you!`), 1.2, true); if (mia) { shake = Math.max(shake, h.j === yo ? 1 : 0.5); navigator.vibrate?.(h.j === yo ? [90, 40, 140] : 40); if (h.i === yo) pop(T("¡Zas!", "Pow!"), at.clone().setY(1.7), "yo"); }
    }
    if (h.h === "mancha") { mundo.estalla(h, c, REGLAS.MANCHA); audio.efecto("mancha", k); }
    if (h.h === "cierra") { const mucho = h.n >= 26; mundo.salpica(at, c, mucho ? 16 : 8, mucho ? 1.2 : 0.9); audio.efecto(mucho ? "cierramucho" : "cierra", k); pop(`+${Math.max(1, Math.round(REGLAS.parte(v.level, h.n) / 10))}%`, at, h.i === yo ? (mucho ? "oro" : "yo") : "", h.i === yo ? null : c); if (h.i === yo) navigator.vibrate?.([20, 30, 40]); }
    if (h.h === "bote") {
      if (h.k === REGLAS.ARCOIRIS) { mundo.estalla(h, c, REGLAS.EXPLOTA); for (const q of CONFETI) mundo.salpica(at, q, 4, 1.3); audio.efecto("arcoiris", k); shake = Math.max(shake, mia ? 0.7 : 0.3); pop(T("¡Arcoíris!", "Rainbow!"), at.clone().setY(1.8), h.i === yo ? "yo" : "chico"); }
      else { const risa = h.k === REGLAS.RISA; mundo.onda(h, { r: REGLAS.RADIO, color: risa ? "#ffd42e" : "#3f8df0", vida: 0.55 }); mundo.salpica(at, risa ? "#ffd42e" : "#3f8df0", 14, 1.2); audio.efecto("bote", k); audio.efecto(risa ? "risa" : "tristeza", h.a.includes(yo) || k === 1 ? 1 : 0.4); for (const j of h.a) guys[j].llanto = 0;
        if (h.a.includes(yo)) { big(risa ? T("¡Ataque de risa!", "Laughing fit!") : T("¡Qué tristeza!", "So sad!"), 1.3, true); navigator.vibrate?.(170); } else if (h.i === yo) pop(h.a.length ? (risa ? T("¡Los hiciste reír!", "You made them laugh!") : T("¡Los hiciste llorar!", "You made them cry!")) : T("¡No había nadie!", "Nobody around!"), at.clone().setY(1.8), "yo"); }
    }
    if (h.h === "roca") { mundo.humo(V(h.x, 0.2, h.z), 9, { size: 1.2, color: "ceniza", spread: 2.2, up: 1, vida: 0.7 }); mundo.dibujo("fuego", V(h.x, 0.6, h.z), { de: 0.8, a: 3, vida: 0.32 }); mundo.onda(h, { r: REGLAS.ROCA * 1.2, color: "#ff7a2a", vida: 0.5 }); audio.efecto("roca", yo < 0 ? 0.8 : 0.6); shake = Math.max(shake, 0.4); }
    if (h.h === "vuelve") { guys[h.i].cae = performance.now(); audio.efecto("regresa"); }
  }
  for (const q of v.botes) if (al(`${muestra}q${q.id}`, t - q.cae)) audio.efecto("avienta", 0.9); for (const b of v.rocas) if (al(`${muestra}y${b.id}`, t - b.a)) audio.efecto("silba"); for (const b of v.bichos) { if (al(`${muestra}w${b.id}`, t - b.a)) audio.efecto("ruge", 0.5); if (al(`${muestra}z${b.id}`, t - b.at)) audio.efecto("galope"); }
}

// ---------- Caminar y pegar ----------
let rumboD = -1, pegaYa = 0, mandado = 0;
function manda(t, g) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g: 1 } : {}) }; mandado = performance.now(); if (ensayo) { R.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(R.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: manda lo que cambió. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || t >= v.until || !enJuego(p) || ended) { pegaYa = 0; return; } const ms = performance.now();
  if (pegaYa) { if (REGLAS.puedePegar(p, t)) { pegaYa = 0; return manda(t, true); } if (ms - pegaYa > 260) pegaYa = 0; } if (rumboD !== p.d && ms - mandado > (rumboD < 0 ? 25 : 70)) manda(t, false);
}
const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: la isla solo para ti, con los demás parados, para que practiques el rodillazo. */
function practica() {
  if (me() < 0 || MIRA) return; const t = now(); ensayo = REGLAS.create(room.seats.length, (Math.random() * 2 ** 32) >>> 0, t - REGLAS.INTRO, { level: room.level ?? 2 }); REGLAS.advance(ensayo, t); ensayo.until = t + 600000; ensayo.proxBicho = ensayo.proxRoca = Infinity; olvida(); deLaSala(copia(R.view(ensayo)));
}
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Set();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 14)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() { const va = propio() >= 0 && !ended && u === null && seenPhase !== "fin"; $("pad").hidden = !va; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> pintar · <kbd>Espacio</kbd> rodillazo", "<kbd>WASD</kbd> or <kbd>arrows</kbd> paint · <kbd>Space</kbd> knee kick"); if (va && !palo.puesta) palo.reposo(); }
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
/** Tomas (ms desde que empieza): la isla en blanco con el nombre · Miss Goldenweek moja su pincel · una jugada de muestra y 3, 2, 1. */
const E = { miss: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.miss }, MFIN = 6700, entra = crearEntrada(); let u = null;
/** La muestra es una partida de verdad con dos que siguen un guion: uno encierra un pedazo, el otro se lo tapa, vuela de un rodillazo y cae un bote de arcoíris. */
const muestra = { s: null, m: 0, a: 0, b: 1, q: [0, 0], paso: 0, i: 0 };
function guion(m) {
  const n = guys.length, M = muestra; if (!M.s || m < M.m) {
    M.a = 0; M.b = n - 1; M.q = [0, 0]; M.m = 0; M.paso = 0; M.i = 0; const s = (M.s = REGLAS.view(REGLAS.create(n, 1, 0, { level: base.level }))); Object.assign(s, { phase: "play", at: 0, until: 1e9, ya: 0, wait: 0, mapa: REGLAS.abre(s.mapa) }); M.ruta = [[-1.7, 3.1], [-1.7, 0.5], [1.2, 0.5], [1.2, 3.1], [-2, 3.1]].map(([x, z]) => ({ x, z }));
    s.players.forEach((p) => Object.assign(p, { inm: 0, t: 0 })); Object.assign(s.players[M.a], { x: -1.7, z: 3.4 }); Object.assign(s.players[M.b], { x: 3.4, z: -0.6, f: 12 }); s.players.forEach((p, i) => { if (i !== M.a && i !== M.b) Object.assign(p, { x: i === 1 ? -3.2 : 0.2, z: -3.6, f: 8 }); }); s.botes = [{ id: 1, k: REGLAS.ARCOIRIS, x: -1.3, z: 0.4, at: 5000, cae: 3800 }];
  }
  const s = M.s, a = s.players[M.a], b = s.players[M.b], d2 = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
  while (M.m < m) {
    const t = M.m, oa = REGLAS.donde(a, t, s.level), ob = REGLAS.donde(b, t, s.level); let ga = null, gb = null, g = 0;
    if (!a.cerro) { while (M.i < M.ruta.length - 1 && d2(oa, M.ruta[M.i]) < 0.3) M.i++; ga = M.ruta[M.i]; if (t > 2300) gb = { x: 1.6, z: 1.9 }; } else if (!a.gol) { if (!M.paso) M.t = t; M.paso = t - M.t > 750 ? 2 : 1; gb = { x: -0.6, z: 1.9 }; if (d2(ob, gb) < 0.3) M.ya = true; if (t - M.t > 1050) { ga = ob; M.paso = t - M.t > 1500 ? 3 : 2; g = d2(oa, ob) < 1.3 ? 1 : 0; } } else { if (M.paso < 4) M.g = t; M.paso = t > 5000 || t - M.g > 1300 ? 5 : 4; ga = s.botes[0] ?? null; }
    [[M.a, a, oa, ga, g], [M.b, b, ob, gb, 0]].forEach(([i, p, o, meta, pega], k) => { const d = !meta || d2(o, meta) < 0.2 ? -1 : REGLAS.rumbo(meta.x - o.x, meta.z - o.z); if (d !== p.d || pega) REGLAS.forma(s, { i, q: ++M.q[k], t: t + 1, d, ...(pega ? { g: 1 } : {}) }); }); M.m += REGLAS.PASO; REGLAS.cuenta(s, M.m);
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.miss - 80, chico: T("La trampa de", "The Trap of"), grande: T("Colores", "Colors") }, fichas: [{ de: E.miss + 200, a: E.muestra - 80, chico: T("Pinta lo que sientes", "She paints what you feel"), grande: "Miss Goldenweek" }] });
  if (entra.pasa("miss", u, E.miss)) { entra.destello("#fff0b8", 0.45); audio.efecto("sorbo"); }
  if (entra.pasa("moja", u, E.miss + 1500)) { const p = mundo.miss.clone().add(V(0, 1.6, 0.9)); for (const c of CONFETI) mundo.salpica(p, c, 6, 1.1); audio.efecto("arcoiris", 0.8); shake = 0.4; } if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.5); dichos.clear(); mundo.limpiaPiso(); for (const g of guys) g.lejos = true; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.6); for (const g of guys) g.lejos = true; mundo.limpia(); mundo.limpiaPiso(); view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2100 + k * 700)) { big(String(3 - k), 0.65); audio.efecto("cuenta"); }
}

// ---------- La gente ----------
const cabeza = (g, out = V()) => out.copy(g.root.position).setY(g.root.position.y + 1.45), ESTRELLAS = [];
function estrella(k, pos, a) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.scale.setScalar(0.27); s.renderOrder = 10; scene.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.58, pos.y + 1.55 + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.38); }
const GOLPEA = 400;
/** Las dos manos en el rodillo, que gira con lo que avanza. */
function rueda(g, anda, dt) { g.rodillo.visible = true; g.rodillo.position.set(0, 0, 0.12); turn(g, "upperL", X, -0.85); turn(g, "upperR", X, -0.85); turn(g, "upperL", Y, -0.42); turn(g, "upperR", Y, 0.42); if (anda) g.rodillo.userData.tubo.rotation.x += (dt * REGLAS.VEL * anda) / (0.21 * SIZE); }
// Al final: una columna por persona, tan alta como lo que pintó. Todas suben igual de rápido; la que más pintó es la última en parar.
const SUBE = 1500, DURA = 3000, alturaDe = (n, top) => 0.35 + (n / Math.max(1, top)) * 3.7, columna = (i) => ({ x: (i - (guys.length - 1) / 2) * 1.7, z: 1.1 });
function ponColumna(i, h) { const k = columnas[i], c = columna(i); k.visible = true; k.position.set(c.x, 0, c.z); k.userData.tubo.scale.y = Math.max(0.02, h); k.userData.tapa.position.y = h; guys[i].root.position.set(c.x, h + 0.07, c.z); }
const contando = (v, t) => v?.phase === "fin" && t - v.at > SUBE - 250;
function gente(v, t, ms, dt) {
  let mareos = 0; const top = Math.max(...v.players.map((p) => p.score)), yo = propio(), final = contando(v, t);
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo && u === null, pos = g.root.position; if (!final) columnas[i].visible = false;
    if (final) { // sobre su columna
      const e = t - v.at - SUBE, h = Math.min(alturaDe(p.score, top), 0.35 + clamp(e / DURA) * 3.7), llego = h >= alturaDe(p.score, top) - 0.001 && e > 0, gana = llego && p.score === top; g.root.visible = true; g.fuera = false; vacia(g); g.vuelo = null; g.root.scale.setScalar(SIZE); g.root.rotation.set(0, 0, 0); ponColumna(i, h); g.anima(gana ? "dance" : llego ? "stand" : "cheer"); g.cara(gana ? "happy" : llego ? "ouch" : "open"); g.update(dt); g.lejos = true; return;
    }
    if (!p.in && v.sac && !p.regresa && (v.sac.a === i || v.sac.b === i)) return vacia(g); // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = p.in; if (p.in && g.fuera) { g.fuera = false; g.lejos = true; } if (!p.in) { g.lejos = true; return vacia(g); }
    const at = REGLAS.donde(p, t, v.level), vuela = p.k && t < p.k.u && v.phase === "play";
    if (vuela) {
      const w = volar(g, p.k, t, dt, REGLAS.VUELO), e = w.e; g.brinco.x = g.brinco.z = g.brinco.m = 0; g.giro = Math.atan2(p.k.x0 - p.k.x1, p.k.z0 - p.k.z1); g.lejos = false; vacia(g);
      if (e < 1) { pos.y = Math.sin(PI * clamp(e)) * 1.7; g.root.rotation.set(0, g.giro, 0); g.root.rotateX(-e * TAU); g.anima("panic"); g.update(dt); if (ms > g.puff && !calm) { g.puff = ms + 45; mundo.humo(pos.clone().setY(pos.y + 0.5), 1, { size: 0.5, up: 0.2, spread: 0.2, vida: 0.5, cerca: 0.1 }); } g.visto.cayo = false; return; }
      if (!g.visto.cayo) { g.visto.cayo = true; mundo.humo(V(at.x, 0.1, at.z), 5, { size: 0.7, up: 0.7, spread: 1.4, vida: 0.45 }); audio.efecto("cae", own || yo < 0 ? 1 : 0.4); }
      g.root.rotation.set(0, corre(g.root.rotation.y, 0.3, Math.min(1, dt * 8)), 0); pos.y = 0; g.anima("sit"); g.cara("stars"); if (mareos < 12) for (let k = 0; k < 3; k++) estrella(mareos++, pos, ms / 260 + (k * TAU) / 3); g.update(dt); return;
    }
    g.vuelo = null; const jugando = v.phase === "play", cae = clamp((ms - g.cae) / 520), risa = jugando && REGLAS.riendo(p, t), llora = jugando && REGLAS.triste(p, t), camina = jugando && p.d >= 0 && p.v > 0 && t > p.t && !paused() && !(ensayo && i !== yo), h = hacia(p.f), pega = p.w && t >= p.w.a && t - p.w.a < GOLPEA; if (g.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 6) { Object.assign(g.brinco, { x: 0, z: 0, m: 0 }); pos.set(at.x, 0, at.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); }
    const s = g.brinco; pos.x -= s.x; pos.z -= s.z; acercar(pos, at, dt, own ? 30 : 15, REGLAS.VEL * REGLAS.PRISA); const w = pega ? (t - p.w.a) / GOLPEA : 0, em = s.m = mix(s.m, pega ? Math.sin(PI * clamp(w * 1.15)) * 0.42 : 0, 1 - Math.exp(-dt * 28)); const q = 1 - Math.exp(-dt * 18); s.x = mix(s.x, h.x * em, q); s.z = mix(s.z, h.z * em, q); pos.x += s.x; pos.z += s.z; // el brinquito del rodillazo es solo dibujo
    pos.y = cae < 1 ? (1 - cae * cae) * 7 : pega ? em * 0.75 : pos.y > 0.02 ? pos.y * Math.exp(-dt * 14) : 0; if (cae < 1) g.polvo = false; else if (g.polvo === false) { g.polvo = true; mundo.humo(V(pos.x, 0.1, pos.z), 6, { size: 0.8, spread: 1.6 }); mundo.salpica(V(pos.x, 0.2, pos.z), color(i), 8); }
    let anim = "idle", cara = "open", giro = Math.atan2(h.x, h.z);
    if (cae < 1) { anim = "panic"; cara = "ouch"; } else if (v.phase === "fin") { anim = "stand"; giro = 0; } else if (risa) { anim = "panic"; cara = "happy"; giro = 0.35; } else if (camina) { anim = llora ? "walk" : "run"; cara = llora ? "cry" : p.v < 0.9 ? "ouch" : "happy"; } else if (llora) { anim = "stand"; cara = "cry"; } else if (u !== null && u < E.miss) anim = "cheer";
    g.giro = corre(g.giro, giro, Math.min(1, dt * (pega ? 40 : 16))); g.root.rotation.set(camina ? 0.08 : 0, g.giro, 0, "YXZ"); if (risa) { g.root.rotateX(-1.42); g.root.rotateY(Math.sin(ms / 110) * 0.28); pos.y = 0.24 + Math.abs(Math.sin(ms / 75)) * 0.07; } g.root.scale.setScalar(SIZE); g.anima(anim); g.cara(pega ? "cat" : cara); g.update(dt * (camina ? clamp(p.v, 0.5, 1.4) : 1));
    if (risa) { vacia(g); if (ms > g.llanto) { g.llanto = ms + 260; mundo.dibujo("ja", V(pos.x + (Math.random() - 0.5) * 0.7, 1.1, pos.z), { de: 0.5, a: 0.9, vida: 0.7, giro: (Math.random() - 0.5) * 0.6, v: V((Math.random() - 0.5) * 1.4, 1.5, 0), ancho: 2, detras: false }); } return; }
    if (llora) { turn(g, "head", X, 0.35); if (ms > g.llanto) { g.llanto = ms + 130; for (const q of [-1, 1]) mundo.dibujo("lagrima", V(pos.x + q * 0.2, 1.15, pos.z + 0.2), { de: 0.18, a: 0.22, vida: 0.55, giro: -q * 0.5, v: V(q * 1.3, 1.6, 0.3), cae: 7, detras: false }); } }
    if (pega) { vacia(g); turn(g, "spine", X, -0.3); turn(g, "thighR", X, -1.75); turn(g, "shinR", X, 1.9); turn(g, "thighL", X, 0.4); turn(g, "upperL", X, 0.7); turn(g, "upperR", X, 0.9); return; }
    if (v.phase === "fin" || cae < 1) return vacia(g); rueda(g, camina ? p.v : 0, dt); if (camina && ms > g.puff) { g.puff = ms + 230; if (!calm) mundo.salpica(V(pos.x + h.x * 0.75, 0.12, pos.z + h.z * 0.75), color(i), 1, 0.55); if (own) audio.efecto("brocha"); }
  });
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}
/** Alguien se sacrifica: todos aparecen juntos y de frente en el centro; al acabar, cada quien sigue donde iba. */
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.escena(null); for (const g of guys) g.lejos = true; view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (enJuego(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; for (const e of ESTRELLAS) e.visible = false; }
  mundo.escena(true); rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i); vacia(g); if (nueva) { g.root.position.set(n < 0 ? 0 : (n - (rivales.length - 1) / 2) * 1.85, 0, n < 0 ? 3.5 : 0); g.root.rotation.set(0, 0, 0); } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.update(dt); } });
}

// ---------- Miss Goldenweek ----------
const FRASES = { [REGLAS.ARCOIRIS]: ["Arcoíris de los sueños", "Rainbow of dreams"], [REGLAS.RISA]: ["Amarillo de la risa", "Laughing yellow"], [REGLAS.TRISTEZA]: ["Azul de la tristeza", "Blue of sadness"] }; let dice = null;
/** De pie, lo que dice va arriba de ella; acostado, a un lado, para que se le vea la cara. */
const alLado = (H) => (innerWidth >= innerHeight ? V(H.x + 3.3, H.y + 0.75, H.z) : V(H.x, H.y + 2.25, H.z));
/** Siempre tranquila: sentada en su mantel, avienta los botes y ni el volcán la apura. */
function anfitriona(v, t, ms, dt) {
  const g = miss, H = g.root.position; let anim = "sit", cara = "open", giro = Math.sin(ms / 2300) * 0.18, tira = 0, toma = 0;
  if (u !== null && u >= E.miss && u < E.muestra) { const m = u - E.miss; anim = m < 1250 ? "sit" : "cheer"; cara = m < 1250 ? "blink" : "cat"; giro = 0; if (m > 1350) globo("gw", T("Píntenla bonita.", "Make it pretty."), V(H.x, H.y + 2.65, H.z), "grande"); }
  else if (v?.phase === "play" && u === null) {
    const b = v.botes.find((q) => t > q.cae - 260 && t < q.cae + 260), nuevo = v.botes.find((q) => t >= q.cae && t < q.cae + 1500); if (b) { tira = Math.sin(PI * clamp((t - b.cae + 260) / 520)); giro = clamp(b.x * 0.16, -0.6, 0.6); cara = "cat"; } if (nuevo && !sacri.activo()) globo("gw", T(...FRASES[nuevo.k]), alLado(H));
    if (REGLAS.locura(v, t)) { cara = "blink"; toma = 1; if (t - (v.until - REGLAS.LOCURA) < 3600 && t - (v.until - REGLAS.LOCURA) > 1300) dice = T("Qué ruidosos.", "So noisy."); else dice = null; if (dice && !nuevo) globo("gw", dice, alLado(H)); }
  } else if (v?.phase === "fin" || ended) cara = "happy";
  g.root.rotation.y = corre(g.root.rotation.y, giro, Math.min(1, dt * 7)); g.anima(anim); g.cara(cara); g.update(dt); if (tira) { turn(g, "upperR", X, -2.4 * tira); turn(g, "upperL", X, -2.4 * tira); } if (toma) turn(g, "upperR", X, -1.1 - Math.sin(ms / 900) * 0.25);
}

// ---------- Lo de la isla ----------
let relojes = 0;
function cosas(v, t, ms) { const jugando = v.phase === "play"; mundo.pinta(v.mapa, ms); mundo.botes(jugando ? v.botes : [], t, ms, REGLAS.CAE); mundo.peligros(jugando ? v.bichos.filter((b) => b.a <= t) : [], jugando ? v.rocas.filter((b) => b.a <= t) : [], t, ms, REGLAS.ROCA, REGLAS.AVISA, REGLAS.corriendo); while (mundo.chispa.pop()) if (jugando) audio.efecto("choque", 0.7); }

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
const lider = (v) => { const top = Math.max(...v.players.map((p) => p.score)), van = v.players.flatMap((p, i) => (p.score === top ? [i] : [])); return { top, van }; };
/** La isla completa con el mantel de Miss Goldenweek atrás: siempre la misma toma, para todos. */
const todo = () => ({ x: 0, y: 0.35, z: innerWidth >= innerHeight ? -1.05 : -1.35, w: A * 2 + 0.9, h: (B * 2 + 4.2) * (innerWidth >= innerHeight ? 0.905 : 0.86), tilt: 1.02, dist: 36, e: 5 });
const deCuenta = () => ({ x: 0, y: innerWidth >= innerHeight ? 2.7 : 2.35, z: 0.9, w: guys.length * 1.7 + 0.9, h: innerWidth >= innerHeight ? 8 : 6.4, tilt: 0.34, dist: 17, e: 5 });
function toma(v, t) {
  if (ended) return { ...deCuenta(), y: innerWidth >= innerHeight ? 3.05 : 2.95, h: innerWidth >= innerHeight ? 7.3 : 6.7, tilt: 0.2, dist: 15, e: 6 }; const f = v && sacri.foco();
  if (f) return f.de === "a" ? { x: 0, y: 1.1, z: 2.8, w: 4.6, h: 4.4, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { x: 0, y: 0.9, z: 1.3, w: 5.6, h: 5.1, tilt: 0.44, dist: 14, e: 9 } : { x: 0, y: 2, z: 0, w: 5.6, h: 5.2, tilt: 0.16, dist: 14, e: 7 };
  return contando(v, t) ? deCuenta() : todo();
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.miss) { const q = calm ? 0.7 : paso(u, 0, E.miss); return { x: 0, y: 3.4 - q * 1.6, z: -B - 1 + q * 5, w: mix(13, 24, k), h: 13 - q, tilt: 0.2 + q * 0.42, yaw: calm ? 0 : -0.4 + q * 0.4, dist: 30, ...libre }; }
  if (u < E.muestra) { const q = calm ? 0.6 : paso(u, E.miss, E.muestra), p = mundo.miss; return { x: p.x, y: p.y + 1.15, z: p.z, w: 4.6 - q * 0.6, h: 4 - q * 0.5, tilt: 0.14, yaw: calm ? 0 : 0.32 - q * 0.4, dist: 13, ...libre }; }
  return { x: 0.1, y: 0.5, z: 1.4, w: mix(6.6, 11, k), h: 7.2, tilt: 0.92, yaw: 0, dist: 26 };
}
const raiz = document.documentElement.style; let topes = ""; const pone = (a, b) => { const k = `${a}·${b}`; if (k === topes) return; topes = k; raiz.setProperty("--mapa-top", `${a}px`); raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")); if (marca) { const y = Math.round(marca.bottom) + 8; pone(y, wide ? 70 : y); $("reloj").style.top = wide ? `${Math.round((shown($("say")) || marca).bottom) + 8}px` : ""; } document.body.classList.toggle("lado", Boolean(marca) && wide); document.body.classList.toggle("cuentan", contando(v, t) && !ended);
  const free = { top: ended ? 24 : esp ? (wide ? 8 : esp.bottom + 6) : wide ? 10 : marca ? marca.bottom + 4 : 120, bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : wide ? 10 : !$("pad").hidden ? 112 : 20, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  const goal = { yaw: 0, ...free, ...toma(v, t) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.15, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); mundo.despeja(ended || contando(v, t) || sacri.foco() || (u !== null && u >= E.miss && u < E.muestra) ? at : null, camera.position); etiquetas(v, t, W, H); pintaGlobos();
}
/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mute", "sacri", "reloj"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, t, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [], final = contando(v, t);
  tags.forEach((g, i) => {
    const w = guys[i]; g.hidden = cine || !w.root.visible; if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y - 0.12, o.z + 0.65)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    const [x, y] = project(cam.set(o.x, Math.max(0, o.y) + (final ? 1.65 : 1.6), o.z)), a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 60) { g.hidden = true; return; } lista.push({ g, own: i === me(), x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: y - h, w: a, h, orden: i === me() ? 0 : 1 });
  });
  letras.forEach((g, i) => { g.hidden = !final || ended; if (g.hidden) return; const c = columna(i), n = v.players[i].score, { top } = lider(v), e = t - v.at - SUBE, ya = Math.min(n, (clamp(e / DURA) * 3.7 * top) / 3.7), listo = ya >= n && e > 0; pon(g, pct(v, listo ? n : Math.floor(ya), true)); g.classList.toggle("gana", listo && n === top); const [x, y] = project(cam.set(c.x, 0.32, c.z + 0.6)); g.style.setProperty("--at", `translate(${x}px,${y}px) translate(-50%,-50%)`); });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); for (let n = 0; n < 6; n++) { const o = choca(); if (!o) break; q.y = q.podio ? o.y + o.h + 4 : o.y - q.h - 4; } if (!q.podio) { const tope = techo(q.x, q.w); if (q.y < tope) { q.y = tope; for (let n = 0; n < 6; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: qué parte de la isla es de cada quien. En los últimos segundos se tapa. */
function marcador(v, t) {
  const on = Boolean(v) && !ended && u === null && !ensayo && !contando(v, t); $("marca").hidden = !on; if (!on) return; const { top, van } = lider(v), tapa = v.phase === "fin" || REGLAS.locura(v, t);
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, k = Math.round(REGLAS.parte(v.level, p.score) / 10), antes = f.k ?? 0; pon(n, tapa ? "?" : `${k}%`); if (!tapa && Math.abs(k - antes) >= 3) { n.className = ""; void n.offsetWidth; n.className = k > antes ? "sube" : "baja"; } f.k = k; f.classList.toggle("va", !tapa && top > 0 && van.length === 1 && van[0] === i); f.classList.toggle("tapada", tapa); f.classList.toggle("fuera", !p.in); });
}
function script(v, t) {
  marcador(v, t); const r = $("reloj"), corriendo = v?.phase === "play" && !ended && u === null && !ensayo && !sacri.activo(), own = v?.players[propio()], e = v ? t - v.at : 0, left = v ? Math.ceil((v.until - t) / 1000) : 0; r.hidden = !corriendo; if (corriendo) { pon(r.firstChild, String(Math.max(0, left))); r.classList.toggle("ya", left <= 10); }
  if (!v || ended || ensayo) return; const de = T("Gana quien pinte más isla", "Most island painted wins"); if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  if (v.phase === "intro") { const p = muestra.paso, fin = u > E.muestra + MFIN || p === 5; return say(u < E.muestra ? "" : fin ? de : [T("Camina y pinta de tu color", "Walk to paint in your color"), T("¡Cierra la vuelta y se llena!", "Close the loop and it fills in!"), T("…pero te lo pueden tapar", "…but others can paint over it"), T("¡Rodillazo!", "Knee kick!"), T("¡Rodillazo!", "Knee kick!")][p], u >= E.muestra && !fin && p === 4 ? T("Sale volando y deja tu mancha", "They fly off and leave your splat") : ""); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), de); }
    if (al("ya", e, 0, 1200)) { big(T("¡A pintar!", "Paint!"), 1); audio.efecto("ya"); } if (!suena.has("musica")) { suena.add("musica"); audio.ponte("pinta"); audio.volumen(0.3); } const loca = REGLAS.locura(v, t); mundo.hora(loca ? 1 : 0); if (loca && !suena.has("volcan")) { audio.ponte("volcan"); if (al("volcan", t - (v.until - REGLAS.LOCURA), 0, 1500)) { big(T("¡Truena el volcán!", "The volcano erupts!"), 1.7); audio.efecto("volcan"); shake = 1.1; navigator.vibrate?.([200, 60, 200]); } }
    if (left <= 5 && left > 0 && left !== relojes) { relojes = left; audio.efecto("tic", left <= 3 ? 2 : 1); } if (own && !own.in) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), own.regresa ? T("Regresas en unos segundos", "You're back in a few seconds") : de);
    if (own && REGLAS.riendo(own, t)) return say(T("¡No puedes parar de reír!", "You can't stop laughing!"), ""); if (own && REGLAS.triste(own, t)) return say(T("Estás triste: vas lento", "You're sad: you're slow"), ""); if (loca) return say(T("¡Todos corren más!", "Everyone runs faster!"), T("Ya no se ve quién va ganando", "Scores are hidden now")); return say(own ? T("Pinta y encierra pedazos", "Paint and circle patches") : T("¡A pintar!", "Paint!"), de);
  }
  if (v.phase === "fin") {
    const { top, van } = lider(v); if (al("fin", e, 0)) { audio.ponte("nada"); audio.efecto("fin"); big(T("¡Tiempo!", "Time!"), 1.2); } if (al("corte", e, SUBE - 250)) { entra.destello("#ffffff", 0.6); view = null; mundo.hora(0, true); }
    const sube = e - SUBE; if (sube > 0 && sube < DURA) { const k = Math.floor(sube / 110); if (k !== relojes) { relojes = k; audio.efecto("sube", sube / DURA); } } v.players.forEach((p, i) => { if (p.score < top && al(`p${i}`, sube, (p.score / Math.max(1, top)) * DURA, 300)) { audio.efecto("topa"); mundo.humo(guys[i].root.position.clone(), 4, { size: 0.6 }); } });
    if (al("gana", sube, DURA, 900)) { big(van.includes(propio()) ? T("¡Ganaste!", "You won!") : T(`¡${arroba(van[0])}!`, `${arroba(van[0])}!`), 1.7); audio.efecto("cierramucho"); shake = 0.6; if (van.length === 1) mundo.resalta(van[0]); for (const i of van) for (let k = 0; k < 4; k++) setTimeout(() => { const w = guys[i]?.root.position; if (w) { brillos(w.clone().setY(w.y + 1.4), 20, CONFETI, { up: 5, spread: 3, size: 0.36, life: 1.3 }); mundo.salpica(w.clone().setY(w.y + 0.8), color(i), 10, 1.2); } }, 60 + k * 380); }
    return say(sube < DURA ? T("¿Quién pintó más?", "Who painted the most?") : van.length > 1 ? T("¡Están empatados!", "It's a tie!") : T(`${van[0] === propio() ? "Pintaste" : `${arroba(van[0])} pintó`} más isla`, `${van[0] === propio() ? "You" : arroba(van[0])} painted the most`), "");
  }
}
/** Un piso blanco bajo cada quien (con el borde de su color): así nadie se pierde sobre su misma pintura. */
function bases(v, t) { const on = !ended && !sacri.activo() && !contando(v, t) && (u === null || u >= E.muestra); for (const g of guys) { const p = g.root.position; g.base.visible = on && g.root.visible && p.y < 1.2; if (g.base.visible) { g.base.position.set(p.x, 0.028, p.z); g.base.scale.setScalar(1 - clamp(p.y / 1.3) * 0.5); } } }
/** Tu círculo, a quién alcanzas y el botón. */
function guia(v, t, ms) {
  const p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !ended && !paused() && enJuego(p) && u === null, libre = va && !REGLAS.tirado(p, t) && !REGLAS.riendo(p, t), pos = guys[me()]?.root.position; mio.visible = Boolean(libre); if (libre) mio.position.set(pos.x, 0.034, pos.z); const listo = libre && REGLAS.puedePegar(p, t), who = listo ? REGLAS.alcance(v, me(), t) : -1; objetivo.visible = who >= 0; if (who >= 0) { const q = guys[who].root.position; objetivo.position.set(q.x, 0.036, q.z); objetivo.scale.setScalar(1 + Math.sin(ms / 90) * 0.08); }
  if (v?.phase === "play" && !ensayo && t - v.at > 9000) $("teclas").hidden = true; const b = $("pega"); b.classList.toggle("ya", who >= 0); b.classList.toggle("no", !libre); let tapa = false; if (libre && innerWidth < innerHeight) { const [x, y] = project(cam.set(pos.x, 0.5, pos.z)); tapa = x > innerWidth - 140 && y > innerHeight - 150; } b.classList.toggle("deja", tapa); // si vas por debajo del botón, se transparenta b.style.setProperty("--k", libre ? clamp((p.g + REGLAS.ENFRIA - t) / REGLAS.ENFRIA) : 0);
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = false; while ((w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") { practica(); break; } } if (hubo && ensayo) deLaSala(copia(R.view(ensayo))); }
  let t = reloj(base, now()), v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null; script(v, t); reune(room.pausedAt ? 0 : dt);
  if (v && !paused()) { if (!ended) { const [w, h] = mv ? [mv, m] : [v, t]; novedades(w, h, mv ? "m" : ""); gente(w, h, ms, dt); cosas(w, h, ms); } else guys.forEach((g) => g.update(dt)); } else if (!v) guys.forEach((g, i) => { const b = REGLAS.salida(guys.length, i, room.level ?? 2); g.root.position.set(b.x, 0, b.z); g.root.rotation.y = Math.atan2(-b.x, -b.z); g.anima("idle"); g.update(dt); rueda(g, 0, dt); });
  frameCamera(dt, v, t); guia(v, t, ms); bases(v, t); anfitriona(mv ?? v, mv ? m : t, ms, dt * (room.pausedAt ? 0.3 : 1)); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() {
  mundo.llena(); for (const g of guys) g.rodillo.visible = g.base.visible = true; for (const c of columnas) c.visible = true; mio.visible = objetivo.visible = true; estrella(0, V(0, 1, 0), 0); mundo.hora(1, true); mundo.mueve(0.05, 0);
  camera.position.set(0, 27, 20); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); await stage.calienta(crew, [miss, ...guys], mundo.DIBUJOS);
  mundo.hora(0, true); mundo.limpia(); for (const c of columnas) c.visible = false; for (const g of guys) vacia(g); ESTRELLAS[0].visible = mio.visible = objetivo.visible = false; mundo.mueve(0.05, 0); mundo.limpia(); view = null;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(","), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
  const bots = s.players.map((_, i) => (i === own && !SOLO ? null : crearBot(i, [0.6, 0.65, 0.5, 0.45][i]))), qs = s.players.map(() => 0); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => {
    if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (sacri.prueba(R, s, t) || any) send();
    if (s.phase === "play" && !(s.sac && !s.sac.fin) && t >= s.wait) { const v = structuredClone(R.view(s)); R.cuenta(v, t); bots.forEach((b, i) => { const d = b?.(v, t); if (d) entraJ(i, { q: ++qs[i], t, d: d.d, ...(d.g ? { g: 1 } : {}) }); }); }
  }, 16);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); await document.fonts?.load('60px "Lilita One"').catch(() => {}); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([miss, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, get miss() { return miss; }, get mios() { return mios; }, set ritmo(k) { hora(); ritmo = k; } };
