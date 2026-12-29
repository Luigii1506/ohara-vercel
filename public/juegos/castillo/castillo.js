// «Castillos en Playa Ángel»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en castillo-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&lag=160][&bucle=1][&ya=1][&a=@uno,@dos]   en este aparato, sin guardar nada, contra los que juegan solos
// Palanca (o WASD / flechas) y dos botones: Construir (Espacio), el bueno, y Patada (J o E), el malo.
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso todo se ve al instante y los metros, que salen
// de ahí, siempre terminan siendo los de la sala.
import * as THREE from "three";
import * as REGLAS from "./castillo-reglas.js";
import * as audio from "./castillo-audio.js";
import { crearBot } from "./castillo-bot.js";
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
import { alto, crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
const CONFETI = ["#ffc53a", "#ff8fb0", "#6fc4ff", "#8fe0a8", "#ffffff"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>', DIABLO = '<svg class="diablo" viewBox="0 0 24 24"><path d="M4 2c0 4 1 5.500 3 6.500A8 8 0 1 0 17 8.500C19 7.500 20 6 20 2c-2 2.500-4 3.500-5.500 4a8 8 0 0 0-5 0C8 5.500 6 4.500 4 2z" fill="#e0322f" stroke="#160d1a" stroke-width="1.500" stroke-linejoin="round"/><path d="m7 12 3.500 1.600M17 12l-3.500 1.600" stroke="#160d1a" stroke-width="1.700" stroke-linecap="round"/><path d="M8.500 17c2 1.700 5 1.700 7 0" stroke="#160d1a" stroke-width="1.700" stroke-linecap="round" fill="none"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62, { hacia, metros } = REGLAS, sigueVivo = REGLAS.vivo;
let mundo, crew, conis, guys = [], podio = [], mio, objetivo, blanco, shake = 0, playa = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], botes = [], fichas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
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

const discoG = new THREE.CircleGeometry(0.56, 40).rotateX(-PI / 2), aroG = new THREE.RingGeometry(0.42, 0.56, 48).rotateX(-PI / 2);
function muneco(g, i) {
  g.root.scale.setScalar(SIZE); scene.add(g.root); g.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide)); const c = color(i), plano = (geo, col, o, y, orden) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, depthWrite: false })); m.renderOrder = orden; m.position.y = y; m.visible = false; scene.add(m); return m; };
  // Todo es blanco: el disco oscuro y el aro de su color dicen quién es quién
  g.fondo = plano(discoG, "#27305e", 0.34, 0.032, 3); g.aro = plano(aroG, c, 1, 0.036, 4); g.dial = mundo.crearDial(); g.dial.visible = false; g.dial.scale.setScalar(1.75); scene.add(g.dial);
  return Object.assign(g, { i, giro: 0, puff: 0, cae: -9e9, patea: -9e9, ja: 0, lejos: true, visto: {}, fuera: false, vuelo: null });
}
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root, g.fondo, g.aro, g.dial); for (const id of ["tags", "botes", "marca"]) $(id).replaceChildren(); guys = []; tags = []; botes = []; fichas = []; ensayo = null; mundo.ponCastillos(room.seats.map((_, i) => color(i)));
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: TRAJES.cielo.ropa }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const b = el("div", { className: `bote${own ? " me" : ""}` }, el("em", { textContent: "0 m" }), nombre(own ? T("Tu castillo", "Your castle") : s.name)); b.style.setProperty("--c", c); $("botes").append(b); botes.push(b);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA + DIABLO }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
  if (me() >= 0) mio.material.color.set("#ffffff");
}
/** La playa se arma con su tamaño (cada dificultad tiene el suyo) y con un castillo por persona. Si Ohara la cambia mientras esperan, se quita la anterior. */
let armada = "", base0 = null;
function arma(level, n) {
  const r = REGLAS.NIVEL[level]?.r ?? 6.4, k = `${r}·${n}`; if (k === armada) return; if (armada) { for (const o of [...scene.children]) if (!base0.has(o) && !o.userData.fijo) scene.remove(o); seats.key = ""; ESTRELLAS.length = 0; } else base0 = new Set(scene.children); armada = k; playa = r; mundo = crearMundo(stage, r, n);
  conis = crew.crear({ color: COLORES[0], ropa: TRAJES.conis.ropa }); conis.root.scale.setScalar(0.98); conis.root.position.copy(mundo.conis); conis.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide)); scene.add(conis.root);
  const anillo = (a, b, c, o = 0.95) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 56).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.visible = false; m.renderOrder = 5; scene.add(m); return m; }; mio = anillo(0.6, 0.67, "#ffffff"); objetivo = anillo(0.62, 0.77, "#ff3a2e"); blanco = anillo(1.5, 1.72, "#ff3a2e");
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
const vacia = (g) => { g.fondo.visible = g.aro.visible = g.dial.visible = false; if (g.apagado) prende(g, true); }, prende = (g, on) => { g.apagado = !on; for (const o of g.root.children) o.visible = on; };
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan a los pocos segundos; mientras, una nube cuida su castillo. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["unos segundos", "for a few seconds"], regreso: () => T("Regresas en unos segundos: una nube cuida tu castillo", "You're back in a few seconds: a cloud guards your castle"), suelta: (i) => vacia(guys[i]), esconde: (i) => { vacia(guys[i]); guys[i].fuera = true; if (i === me()) mio.visible = objetivo.visible = blanco.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Haz el castillo más alto: párate junto al tuyo y dale a Construir. O sé malo y tira el de los demás a patadas. Practica mientras empieza.", "Build the tallest castle: stand by yours and tap Build. Or be evil and kick down the others. Practice while you wait.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], pl = room.view?.players ?? [];
  for (const p of rank) { const s = room.seats[p.seat], malo = pl[p.seat]?.malo ?? 0, row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), el("div", {}, nombre(s.name, true), ...(malo ? [el("i", { textContent: T(`Tiró ${malo} m de los demás`, `Knocked down ${malo} m`) })] : [])), el("small", { textContent: [`${p.score} m`, b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const seg = rank[1], igual = seg?.score === won.score, mismo = igual && pl[won.seat]?.malo === pl[seg.seat]?.malo;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: mismo ? T("Con los mismos metros gana quien llegó primero", "Same height: whoever got there first wins") : T("Con los mismos metros gana quien tiró menos", "Same height: whoever knocked down less wins") })] : []), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big", "flecha", "reloj"]) $(id).hidden = true; $("panel").hidden = false; said = ""; mio.visible = objetivo.visible = blanco.visible = false; entra.destello("#ffe9f0", 0.7); view = null; mundo.limpia(); mundo.marea(0, true); for (const e of ESTRELLAS) e.visible = false;
  // Cada quien en su nube, por lugar, con su castillo atrás tal como quedó.
  rank.forEach((p, k) => { const g = guys[p.seat], h = [1.2, 0.76, 0.46, 0.24][k], x = [-0.4, -1.95, 1.15, 2.6][k], d = mundo.nube(h, color(p.seat)); d.position.set(x, 0, 0.6); scene.add(d); podio.push(d); g.podio = V(x, h, 0.6); vacia(g); g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(SIZE); g.root.rotation.set(0, [0, 0.25, -0.25, -0.4][k], 0); g.anima(k ? (k === 3 ? "sit" : "wave") : "dance"); g.cara(k ? (k === 3 ? "cry" : "open") : "happy"); });
  mundo.fila(rank.map((p) => p.seat)); const alla = V(-0.4, 2.6, 0.9);
  audio.ponte("calma"); audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => { brillos(alla, 24, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }); mundo.dibujo("nota", alla.clone().add(V((Math.random() - 0.5) * 2.4, 0.4, 0)), { de: 0.2, a: 0.5, vida: 1.4, v: V(0, 1, 0), giro: 0 }); }, k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const otra = armada; arma(m.view?.level ?? m.level ?? 2, m.seats.length); seats(); if (vivo && otra !== armada) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); if (seenPhase !== v.phase) { const antes = seenPhase; seenPhase = v.phase; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mundo.marea(0, true); mundo.hora(0, true); mios = []; base = eco = null; dichos.clear(); suena.clear(); for (const g of guys) { g.lejos = true; g.visto = {}; g.root.visible = true; g.fuera = false; } mundo.castillos.forEach((_, i) => mundo.altura(i, 0, true)); }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; tags.forEach((t) => t.classList.remove("out")); for (const g of guys) if (v.phase !== "fin") g.lejos = true;
  if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); mundo.hora(0, true); mundo.marea(0, true); } if (v.phase === "play") { suena.clear(); dichos.clear(); v.players.forEach((p, i) => mundo.altura(i, p.h, true)); }
  if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Un piso que se cae con alguien cerca de quien patea: se espera `SEGURO` ms a que la sala lo confirme (a lo mejor le pegaron primero). */
const SEGURO = 240, dudosa = (v, h, t) => { const p = v.players[h.i]; if (!p) return false; const o = REGLAS.donde(p, t, v); return v.players.some((q, i) => i !== h.i && sigueVivo(q) && REGLAS.lejos(REGLAS.donde(q, t, v), o) < 2.6); }, espera = (v, h, t) => (h.h === "tumba" || h.h === "agarra") && t - h.t < SEGURO && dudosa(v, h, t);
/** Los metros que se enseñan: lo que todavía no se ha visto caer sigue de pie. */
const porCaer = (v, i, muestra = "") => v.hechos.reduce((n, h) => n + (h.h === "tumba" && h.j === i && !dichos.has(muestra + h.key) ? h.v : 0), 0);
let ultimo = null; // lo último que tiró alguien: lo cuenta el letrero de quien mira
/** Lo que acaba de pasar: se ve y se oye una vez. */
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio(), punta = (i, y = 0.9) => { const b = mundo.castillos[i]; return V(b.x, mundo.arriba(i) + y, b.z); };
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key) || espera(v, h, t)) continue; dichos.add(key); if (!vivo || t - h.t > 1100) continue; const mia = h.i === yo || h.j === yo, k = mia || yo < 0 ? 1 : 0.4, at = h.x === undefined ? null : V(h.x, 0.8, h.z);
    if (h.h === "aire") audio.efecto("abanica", k * 0.8);
    if (h.h === "vuelo") { audio.efecto("vuelo", k); if (h.j === yo) { audio.efecto("alarma"); navigator.vibrate?.([60, 40, 60]); } }
    if (h.h === "pega") {
      mundo.dibujo("pega", at, { de: 0.6, a: h.burla ? 2.7 : 2, vida: 0.27, detras: false }); mundo.humo(at.clone().setY(0.3), 4, { size: 0.6, spread: 1.6, vida: 0.45 }); audio.efecto("golpe", k * (h.burla ? 1.25 : 1)); guys[h.j].cara("ouch", 0.9); brillos(at, 10, ["#ffffff", "#ffe04a"], { up: 3.5, spread: 3, size: 0.3, life: 0.5 });
      if (h.j === yo) big(h.burla ? T("¡Por andar riéndote!", "That's for laughing!") : T(`¡${arroba(h.i)} te pateó!`, `${arroba(h.i)} kicked you!`), 1.2, true); if (mia) { shake = Math.max(shake, h.j === yo ? 1 : 0.5); navigator.vibrate?.(h.j === yo ? [90, 40, 140] : 40); if (h.i === yo) pop(h.burla ? T("¡Toma, por reírte!", "Laugh at this!") : T("¡Zas!", "Pow!"), at.clone().setY(1.7), "yo"); }
    }
    if (h.h === "tumba" && h.v > 0) {
      const b = mundo.castillos[h.j], cerca = h.como === "cuerpo" ? guys.reduce((a, g) => (g.root.position.distanceTo(b.g.position) < a.root.position.distanceTo(b.g.position) ? g : a), guys[0]) : guys[h.i], de = cerca.root.position; mundo.derrumbe(h.j, h.v, de); audio.efecto(h.v >= 15 ? "derrumbon" : "derrumbe", k); if (h.como !== "cuerpo") guys[h.i].patea = performance.now(); const golpe = V(mix(b.x, de.x, 0.62), 0.6, mix(b.z, de.z, 0.62)); mundo.dibujo("pega", golpe, { de: 0.7, a: 2.4, vida: 0.26, detras: false });
      pop(`−${h.v} m`, punta(h.j, 0.4), h.j === yo ? "malo" : "robo"); shake = Math.max(shake, h.j === yo ? 1.1 : h.i === yo ? 0.7 : yo < 0 ? 0.55 : 0.2); if (!muestra && h.i !== h.j) ultimo = { ...h, total: v.players[h.i].malo };
      if (h.j === yo) { big(h.como === "cuerpo" ? T("¡Chocaron con tu castillo!", "They crashed into your castle!") : T(`¡${arroba(h.i)} te tiró ${h.v} m!`, `${arroba(h.i)} kicked down ${h.v} m!`), 1.5, true); navigator.vibrate?.(220); } else if (h.i === yo) { big(h.como === "cuerpo" ? T("¡Carambola!", "Combo!") : T(`¡Le tiraste ${h.v} m!`, `You knocked down ${h.v} m!`), 1.1); navigator.vibrate?.([20, 30, 60]); }
    }
    if (h.h === "dial") { const g = guys[h.i]; mundo.toque(h.i, g.root.position, true); audio.efecto("dialsube", k); pop(`+${h.v} m`, punta(h.i, 0.6), h.i === yo ? "oro" : "", h.i === yo ? null : color(h.i)); brillos(punta(h.i, 0.2), 18, ["#ffd23a", "#fff6c4", "#ffffff"], { up: 4, spread: 2.4, size: 0.32, life: 0.8 }); if (h.i === yo) navigator.vibrate?.([20, 30, 40]); }
    if (h.h === "piso") { audio.efecto("piso", k * (h.i === yo || yo < 0 ? 1 : 0.5)); mundo.onda(V(mundo.castillos[h.i].x, 0, mundo.castillos[h.i].z), { y: 0.05, r: 2, color: color(h.i), vida: 0.5 }); brillos(punta(h.i, 0.1), 9, ["#ffffff", "#ffd23a"], { up: 3, spread: 1.8, size: 0.26, life: 0.6 }); if (h.i === yo) { pop(T(`¡Piso ${h.v + 1}!`, `Floor ${h.v + 1}!`), punta(h.i, 0.5), "chica"); navigator.vibrate?.(24); } }
    if (h.h === "agarra") { audio.efecto("agarra", k); brillos(at, 12, ["#ffd23a", "#ffffff"], { up: 3, spread: 1.6, size: 0.28, life: 0.6 }); if (h.i === yo) { big(T("¡Un Dial!", "A Dial!"), 0.9); navigator.vibrate?.(20); } }
    if (h.h === "rayo") { mundo.trueno(h.x, h.z); audio.efecto("rayo", yo < 0 ? 0.8 : clamp(1.3 - Math.hypot(guys[yo].root.position.x - h.x, guys[yo].root.position.z - h.z) / 9, 0.3)); shake = Math.max(shake, 0.45); }
    if (h.h === "tostado") { guys[h.j].cara("ouch", 1); if (h.j === yo) { big(T("¡El rayo de Enel!", "Enel's lightning!"), 1.2, true); shake = 1; navigator.vibrate?.([40, 20, 40, 20, 160]); } }
    if (h.h === "vuelve") { guys[h.i].cae = performance.now(); audio.efecto("regresa"); }
  }
  for (const b of v.rayos) if (al(`${muestra}y${b.id}`, t - b.a)) audio.efecto("apunta", 0.8); for (const q of v.diales) if (q.cae !== null && al(`${muestra}d${q.id}`, t - q.cae)) audio.efecto("caedial", 0.8);
}

// ---------- Mover, construir y patear ----------
let rumboD = -1, pegaYa = 0, obraYa = 0, obrando = false, mandado = 0, lejosYa = 0;
function manda(t, g) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g } : {}) }; if (g === 1 && eco) { const who = REGLAS.apunta(eco, me(), t, rumboD); if (who >= 0) m.v = who; } mandado = performance.now(); if (ensayo) { R.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(R.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: manda lo que cambió. Dejar apretado Construir sigue construyendo. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || t >= v.until || !sigueVivo(p) || ended) { pegaYa = obraYa = 0; return; } const ms = performance.now();
  if (pegaYa) { if (REGLAS.puedePegar(p, t)) { pegaYa = 0; return manda(t, 1); } if (ms - pegaYa > 260) pegaYa = 0; }
  if (obrando || obraYa) { if (REGLAS.puedeObrar(v, me(), t)) { obraYa = 0; return manda(t, 2); } if (obraYa && ms - obraYa > 300) { obraYa = 0; if (REGLAS.libre(p, t) && !REGLAS.enObra(v, me(), t)) lejosYa = ms; } }
  if (rumboD !== p.d && ms - mandado > (rumboD < 0 ? 25 : 70)) manda(t, 0);
}
const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: la playa solo para ti, con los castillos de los demás ya levantados para que practiques lo bueno y lo malo. */
function practica() {
  if (me() < 0 || MIRA) return; const t = now(); ensayo = REGLAS.create(room.seats.length, (Math.random() * 2 ** 32) >>> 0, t - REGLAS.INTRO, { level: Math.min(2, room.level ?? 2) }); ensayo.r = playa; REGLAS.advance(ensayo, t); const v = ensayo; levanta(v); v.until = t + 600000; olvida(); deLaSala(copia(R.view(v)));
}
const levanta = (v) => v.players.forEach((p, i) => { if (i !== me() && p.h < 5) { p.h = p.max = 34 - i * 5; p.score = metros(p); } });
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Map();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() { const va = propio() >= 0 && !ended && u === null; $("pad").hidden = !va; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> caminar · <kbd>Espacio</kbd> construir · <kbd>J</kbd> patada", "<kbd>WASD</kbd> walk · <kbd>Space</kbd> build · <kbd>J</kbd> kick"); if (va && !palo.puesta) palo.reposo(); }
/** Hacia dónde apunta el dedo o las teclas. */
function rumbea() {
  if (palo.puesta) { rumboD = Math.hypot(palo.dx, palo.dy) < 9 ? -1 : REGLAS.rumbo(palo.dx, palo.dy); return; }
  const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0), x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"), y = h("KeyS", "ArrowDown") - h("KeyW", "ArrowUp"); rumboD = x || y ? REGLAS.rumbo(x, y) : -1;
}
const patea = (on) => { $("pega").classList.toggle("on", on); if (on) pegaYa = performance.now(); }, construye = (on) => { $("cava").classList.toggle("on", on); obrando = on; if (on) obraYa = performance.now(); }, HACE = { pega: patea, cava: construye };
/** Ya no hay dedos en la pantalla: ningún botón puede seguir apretado. */
function sinDedos() { for (const id of deDedo.values()) HACE[id](false); deDedo.clear(); }
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); }
  window.focus(); if (e.isPrimary) { sinDedos(); palo.suelta(); } const b = e.target.closest?.("#pega,#cava"); if (!b) return palo.abajo(e); if (me() < 0 || ended) return; deDedo.set(e.pointerId, b.id); HACE[b.id](true);
}, { passive: false });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { const id = deDedo.get(e.pointerId); if (!id) return; deDedo.delete(e.pointerId); if (![...deDedo.values()].includes(id)) HACE[id](false); });
const PATADA = new Set(["KeyJ", "KeyE", "Enter"]), OBRA = new Set(["Space", "KeyK"]);
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey) return; const a = PATADA.has(e.code), o = OBRA.has(e.code), m = /^(Key[WASD]|Arrow)/.test(e.code); if (!a && !o && !m) return; if (e.target.closest?.("#sonidos,#sacri,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (a) patea(true); else if (o) construye(true); else { teclas.add(e.code); rumbea(); } });
addEventListener("keyup", (e) => { if (PATADA.has(e.code)) patea(false); if (OBRA.has(e.code)) construye(false); if (teclas.delete(e.code)) rumbea(); });
addEventListener("blur", () => { teclas.clear(); if (![...deDedo.values()].includes("cava")) construye(false); rumbea(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); sinDedos(); construye(false); palo.suelta(); pegaYa = obraYa = 0; rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): la playa con el nombre · Conis saluda · una jugada de muestra y 3, 2, 1. */
const E = { conis: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.conis }, MFIN = 7000, entra = crearEntrada(); let u = null;
/** La muestra es una partida de verdad con dos que siguen un guion: uno construye; el otro llega, le tira un piso, se ríe… y sale volando al mar de nubes. */
const muestra = { s: null, m: 0, a: 0, b: 1, q: [0, 0], paso: 0 };
function guion(m) {
  const n = guys.length, M = muestra; if (!M.s || m < M.m) {
    M.a = n === 2 ? 0 : 1; M.b = (M.a + 1) % n; M.q = [0, 0]; M.m = 0; M.paso = 0; const s = (M.s = REGLAS.view(REGLAS.create(n, 1, 0, { level: 2 }))); Object.assign(s, { r: playa, phase: "play", at: 0, until: 14000, ya: 0, wait: 0 });
    const c = REGLAS.casaDe(s)[M.a], r = { x: Math.cos(c.a), z: Math.sin(c.a) }, lado = r.x < 0 ? 1 : -1; M.c = c; M.P = (a, b) => ({ x: c.x + r.x * a - r.z * b * lado * -1, z: c.z + r.z * a + r.x * b * lado * -1 }); // a = hacia afuera · b = hacia la cámara
    s.players.forEach((p, i) => { p.inm = 0; p.t = 0; p.h = p.max = [16, 27, 21, 12][(i - M.a + 5) % 4]; p.score = metros(p); }); Object.assign(s.players[M.a], { h: 27, max: 70, score: 27 }); Object.assign(s.players[M.b], M.P(-3.4, 3.3)); s.players.forEach((p, i) => mundo.altura(i, p.h, true));
  }
  const s = M.s, A = s.players[M.a], B = s.players[M.b];
  while (M.m < m) {
    const t = M.m, oa = REGLAS.donde(A, t, s), ob = REGLAS.donde(B, t, s), d = (o, w) => (REGLAS.lejos(o, w) < 0.22 ? -1 : REGLAS.rumbo(w.x - o.x, w.z - o.z)), hizo = [null, null];
    if (t >= 1400 && !B.malo && !B.tiro && !B.k) { const w = M.P(0.15, 2); if (REGLAS.lejos(ob, w) > 0.3) hizo[1] = { d: d(ob, w) }; else if (REGLAS.puedePegar(B, t)) hizo[1] = { d: REGLAS.rumbo(M.c.x - ob.x, M.c.z - ob.z), g: 1 }; }
    if (B.malo && !B.k) { M.paso = t < 4300 ? 2 : 3; if (t > 4000) { if (REGLAS.alcance(s, M.a, t) === M.b && REGLAS.lejos(oa, ob) < 1.75 && REGLAS.puedePegar(A, t)) hizo[0] = { d: REGLAS.rumbo(ob.x - oa.x, ob.z - oa.z), g: 1 }; else hizo[0] = { d: d(oa, ob) }; } }
    else if (B.k && t < B.k.a + 900) { M.paso = 4; hizo[0] = { d: -1 }; } else { M.paso = B.tiro || (B.d >= 0 && t > 1900) ? 1 : B.k ? 5 : 0; const w = M.P(-1.9, 0); if (!REGLAS.enObra(s, M.a, t)) hizo[0] = { d: d(oa, w) }; else if (REGLAS.puedeObrar(s, M.a, t) && !(B.k && t < B.k.a + 1200)) hizo[0] = { d: -1, g: 2 }; else hizo[0] = { d: -1 }; }
    if (B.malo && B.d >= 0 && !hizo[1]) hizo[1] = { d: -1 };
    [[M.a, A], [M.b, B]].forEach(([i, p], k) => { const h = hizo[k]; if (h && (h.d !== p.d || h.g)) REGLAS.forma(s, { i, q: ++M.q[k], t: t + 1, ...h }); }); M.m += REGLAS.PASO; REGLAS.cuenta(s, M.m);
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.conis - 80, chico: T("Castillos en", "Castles on"), grande: T("Playa Ángel", "Angel Beach") }, fichas: [{ de: E.conis + 200, a: E.muestra - 80, chico: T("Skypiea, la isla del cielo", "Skypiea, the island in the sky"), grande: "Conis" }] });
  if (entra.pasa("conis", u, E.conis)) entra.destello("#ffffff", 0.45); if (entra.pasa("heso", u, E.conis + 260)) audio.efecto("heso"); if (entra.pasa("notas", u, E.conis + 500)) for (let k = 0; k < 7; k++) mundo.dibujo("nota", mundo.conis.clone().add(V(0.7 + (k % 3) * 0.3 - 0.3, 1.6 + (k % 2) * 0.35, 0.5)), { de: 0.12, a: 0.34, vida: 1.5, espera: k * 0.24, v: V((k % 3) * 0.3 - 0.3, 0.8, 0), giro: (k % 3) * 0.2 - 0.2, detras: false });
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.4); dichos.clear(); for (const g of guys) g.lejos = true; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); for (const g of guys) g.lejos = true; mundo.limpia(); mundo.castillos.forEach((_, i) => mundo.altura(i, 0, true)); view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2100 + k * 700)) { big(String(3 - k), 0.65); audio.efecto("cuenta"); }
}

// ---------- La gente ----------
const cabeza = (g, out = V()) => out.copy(g.root.position).setY(g.root.position.y + 1.25), ESTRELLAS = [];
function estrella(k, pos, a) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.scale.setScalar(0.24); s.renderOrder = 10; scene.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.52, pos.y + 1.36 + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.34); }
const PATEA = 330;
/** La pierna: `w` va de −1 (toda para atrás, tomando vuelo) a 1 (estirada al frente). */
const pierna = (g, w) => { turn(g, "thighR", X, w < 0 ? -w * 0.95 : -w * 1.65); turn(g, "shinR", X, w < 0 ? -w * 1.1 : 0); turn(g, "spine", X, w < 0 ? -w * 0.3 : -w * 0.34); turn(g, "upperL", Z, Math.abs(w) * 0.8); turn(g, "upperR", Z, -Math.abs(w) * 0.8); };
function gente(v, t, ms, dt) {
  let mareos = 0; const top = Math.max(...v.players.map((p) => p.score)), yo = propio(), casas = REGLAS.casaDe(v);
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo && u === null, pos = g.root.position; if (!p.in && v.sac && !p.regresa && (v.sac.a === i || v.sac.b === i)) return vacia(g); // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = p.in && !(u !== null && u >= E.conis && u < E.muestra); if (!g.root.visible) return vacia(g); if (g.fuera) { g.fuera = false; g.lejos = true; } if (g.apagado) prende(g, true);
    const at = REGLAS.donde(p, t, v), vuela = p.k && t < p.k.u && v.phase === "play", pies = () => { g.fondo.visible = g.aro.visible = pos.y > -0.1 && pos.y < 3; g.fondo.position.x = g.aro.position.x = pos.x; g.fondo.position.z = g.aro.position.z = pos.z; const nuevo = v.phase === "play" && t < p.inm && u === null; g.aro.material.opacity = nuevo ? 0.35 + Math.abs(Math.sin(ms / 70)) * 0.65 : 1; if (nuevo && p.k && !calm) prende(g, ms % 130 > 45); };
    g.dial.visible = p.dial && v.phase === "play"; if (g.dial.visible) { g.dial.position.set(pos.x, pos.y + 1.42 + Math.sin(ms / 240) * 0.05, pos.z); g.dial.rotation.y = ms / 500; }
    if (vuela && p.k.rayo) { // lo tostó un rayo: tieso y echando humo
      g.vuelo = null; pos.set(at.x, 0, at.z); const e = (t - p.k.a) / 420; g.root.rotation.set(0, g.giro, e < 1 ? Math.sin(ms / 16) * 0.12 : 0); g.anima(e < 1 ? "panic" : "sit"); g.cara(e < 1 ? "ouch" : "stars"); g.update(dt); if (ms > g.puff) { g.puff = ms + 110; mundo.humo(V(pos.x, 1, pos.z), 1, { size: 0.55, color: "hollin", up: 1.1, spread: 0.3, vida: 0.7 }); } if (e >= 1 && mareos < 12) for (let k = 0; k < 3; k++) estrella(mareos++, pos, ms / 260 + (k * TAU) / 3); return pies();
    }
    if (vuela) {
      const w = volar(g, p.k, t, dt, REGLAS.VUELO), e = w.e; g.giro = Math.atan2(p.k.x0 - p.k.x1, p.k.z0 - p.k.z1); g.lejos = false; g.dial.visible = false;
      if (e < 1) { pos.y = Math.sin(PI * clamp(e)) * 1.5 - (p.k.agua ? clamp(e) ** 3 * 0.6 : 0); g.root.rotation.set(0, g.giro, 0); g.root.rotateX(-e * (p.k.agua ? 11 : 6.283)); g.anima("panic"); g.update(dt); if (ms > g.puff && !calm) { g.puff = ms + 45; mundo.humo(pos.clone().setY(pos.y + 0.5), 1, { size: 0.5, up: 0.2, spread: 0.2, vida: 0.5, cerca: 0.1 }); } g.visto.cayo = false; return pies(); }
      if (!g.visto.cayo) { g.visto.cayo = true; if (p.k.agua) { mundo.chapuzon(V(p.k.x1, -0.3, p.k.z1)); audio.efecto("splash", own || yo < 0 ? 1 : 0.4); } else { mundo.humo(V(at.x, 0.1, at.z), 6, { size: 0.75, up: 0.7, spread: 1.4, vida: 0.45 }); audio.efecto("cae", own || yo < 0 ? 1 : 0.4); } }
      const falta = p.k.u - t; g.root.rotation.set(0, corre(g.root.rotation.y, 0.3, Math.min(1, dt * 8)), 0);
      if (p.k.agua && falta < 420) { const k = 1 - falta / 420; pos.set(mix(w.x, p.x, k), Math.sin(PI * k) * 1.1 - 0.5 * (1 - k), mix(w.z, p.z, k)); g.anima("fly"); g.cara("happy"); } else if (p.k.agua) { pos.y = -0.62 + Math.sin(ms / 300 + i) * 0.06; g.anima("sit"); g.cara("cry"); if (ms > g.puff) { g.puff = ms + 600; mundo.onda(V(at.x, 0, at.z), { r: 1, vida: 0.9 }); } } else { pos.y = 0; g.anima("sit"); g.cara("stars"); if (mareos < 12) for (let k = 0; k < 3; k++) estrella(mareos++, pos, ms / 260 + (k * TAU) / 3); }
      g.update(dt); return pies();
    }
    g.vuelo = null; const cae = clamp((ms - g.cae) / 520), jugando = v.phase === "play", ocioso = ensayo && i !== yo, camina = jugando && p.d >= 0 && t > p.t && !paused() && !ocioso, h = hacia(p.f), pega = jugando && p.w && t >= p.w.a && t - p.w.a < PATEA, rie = jugando && REGLAS.riendo(p, t), tiro = jugando ? p.tiro : null, remata = ms - g.patea < 300, obra = jugando && p.o && t >= p.o && t - p.o < REGLAS.PALA + 60;
    if (g.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 6) { pos.set(at.x, 0, at.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); g.visto.o = p.o; }
    acercar(pos, at, dt, own ? 30 : 15, REGLAS.VEL); pos.y = cae < 1 ? (1 - cae * cae) * 7 : pos.y > 0.02 ? pos.y * Math.exp(-dt * 14) : 0; if (cae < 1) g.polvo = false; else if (g.polvo === false) { g.polvo = true; mundo.humo(V(pos.x, 0.1, pos.z), 6, { size: 0.8, spread: 1.6 }); }
    if (p.o !== g.visto.o) { g.visto.o = p.o; if (obra && !paused()) { mundo.toque(i, V(pos.x + h.x * 0.4, 0.6, pos.z + h.z * 0.4)); g.lado = !g.lado; audio.obra(p.h, own || yo < 0 ? 1 : 0.28); if (own) navigator.vibrate?.(9); } }
    let anim = "idle", cara = "open", giro = Math.atan2(h.x, h.z);
    if (cae < 1) { anim = "panic"; cara = "ouch"; } else if (v.phase === "fin") { const va = p.score === top && top > 0, sabe = t - v.at > MIDE; anim = !sabe ? "stand" : va ? "dance" : "stand"; cara = !sabe ? "open" : va ? "happy" : "cry"; giro = 0; } else if (rie) { anim = "stand"; cara = "happy"; giro = 0.25; } else if (tiro) { anim = "stand"; cara = "cat"; } else if (obra) { anim = "stand"; cara = "happy"; }
    else if (camina) { anim = "run"; if (ms > g.puff) { g.puff = ms + 190; mundo.humo(V(pos.x - h.x * 0.25, 0.05, pos.z - h.z * 0.25), 1, { size: 0.3, up: 0.4, spread: 0.3, vida: 0.32, cerca: 0.06, alpha: 0.85 }); } } else if (u !== null) anim = u < E.conis ? "cheer" : "idle";
    g.giro = corre(g.giro, giro, Math.min(1, dt * (pega || tiro ? 40 : rie ? 9 : 16))); g.root.rotation.set(camina ? 0.1 : 0, g.giro, 0, "YXZ"); g.root.scale.setScalar(SIZE); g.anima(anim); g.cara(cara); g.update(dt);
    if (tiro) { const w = clamp((t - tiro.a) / (tiro.u - tiro.a)); pierna(g, -suave(w / 0.75)); g.root.rotation.x = 0.1 * w; if (ms > g.puff) { g.puff = ms + 90; mundo.humo(V(pos.x - h.x * 0.3, 0.05, pos.z - h.z * 0.3), 1, { size: 0.35, up: 0.3, spread: 0.7, vida: 0.35 }); } }
    else if (remata) pierna(g, 1 - suave((ms - g.patea - 90) / 210)); else if (pega) { const w = (t - p.w.a) / PATEA; pierna(g, w < 0.2 ? w * 5 : 1 - suave((w - 0.35) / 0.65)); }
    else if (rie) { const s = Math.sin(ms / 46); turn(g, "spine", X, -0.16 + s * 0.09); turn(g, "head", X, -0.2 + s * 0.07); turn(g, "upperL", X, -0.85); turn(g, "upperR", X, -0.85); turn(g, "foreL", Y, -0.9); turn(g, "foreR", Y, 0.9); pos.y = Math.abs(s) * 0.05; globo(`ja${i}`, T("¡Ja ja ja!", "Ha ha ha!"), cabeza(g).setY(pos.y + 1.75), "ja"); }
    else if (obra) { const w = Math.sin(PI * clamp((t - p.o) / REGLAS.PALA)), a = g.lado ? "L" : "R", b = g.lado ? "R" : "L"; turn(g, "spine", X, 0.32 * w); turn(g, `upper${a}`, X, -0.5 - 1.5 * w); turn(g, `upper${b}`, X, -0.5 - 0.5 * w); }
    else if (p.dial && !camina) { turn(g, "upperL", Z, 1.45); turn(g, "upperR", Z, -1.45); turn(g, "foreL", Z, 0.75); turn(g, "foreR", Z, -0.75); }
    pies(); void casas;
  });
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}
/** Alguien se sacrifica: todos aparecen juntos y de frente en el centro; al acabar, cada quien sigue donde iba. */
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.escena(false); for (const g of guys) g.lejos = true; view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (sigueVivo(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; for (const e of ESTRELLAS) e.visible = false; mundo.limpia(); }
  mundo.escena(true); rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i); vacia(g); if (nueva) { g.root.visible = true; g.root.position.set(n < 0 ? 0 : (n - (rivales.length - 1) / 2) * 1.75, 0, n < 0 ? 3.5 : 0); g.root.rotation.set(0, 0, 0); } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.update(dt); } });
}

// ---------- Conis ----------
function anfitriona(v, t, ms, dt) {
  const g = conis; let anim = "idle", cara = "open", giro = Math.sin(ms / 1900) * 0.15, toca = 1; const arriba = () => cabeza(g).setY(g.root.position.y + 2.55);
  if (u !== null && u >= E.conis && u < E.muestra) { const m = u - E.conis; cara = "happy"; giro = 0; anim = m > 150 ? "cheer" : "idle"; toca = 0; if (m > 250) globo("con", T("¡Heso! ¡Al castillo más alto!", "Heso! Tallest castle wins!"), arriba(), "grande"); }
  else if (ended) { anim = "cheer"; cara = "happy"; toca = 0; } else if (v?.rayos?.some((b) => b.a <= t)) { anim = "panic"; cara = "ouch"; toca = 0; } else if (v?.phase === "play" && REGLAS.marea(v, t)) { cara = "happy"; anim = "cheer"; toca = 0; if (t - (v.until - REGLAS.MAREA) < 2600) globo("mar", T("¡Ya viene la marea!", "The tide is coming!"), arriba()); } else if (v?.phase === "fin") { cara = "ouch"; toca = 0; }
  g.root.rotation.y = corre(g.root.rotation.y, giro, Math.min(1, dt * 8)); g.anima(anim); g.cara(cara); g.update(dt);
  if (toca) { const s = Math.sin(ms / 330), c = Math.cos(ms / 410); turn(g, "upperL", X, -1.05 + s * 0.14); turn(g, "upperR", X, -0.95 + c * 0.14); turn(g, "upperR", Y, 0.5); turn(g, "upperL", Y, 0.35); if (vivo && Math.random() < dt * 0.55 && !paused()) mundo.dibujo("nota", mundo.conis.clone().add(V(0.8, 1.7, 0.4)), { de: 0.12, a: 0.34, vida: 1.6, v: V((Math.random() - 0.5) * 0.7, 0.8, 0), giro: (Math.random() - 0.5) * 0.5 }); }
}

// ---------- Lo de la playa ----------
/** Al terminar: sube la marea y se mide desde abajo; a los `MIDE` ms ya se sabe quién ganó. */
const MIDE = 2100; let relojes = 0;
function cosas(v, t, ms, muestra = "") {
  const jugando = v.phase === "play", e = t - v.at; mundo.ponDiales(jugando ? v.diales : [], t, ms, REGLAS.CAE); mundo.peligros(jugando ? v.rayos.filter((b) => b.a <= t) : [], t, ms, REGLAS.RAYO, REGLAS.AVISA); if (!muestra) mundo.marea(jugando ? (REGLAS.marea(v, t) ? 1 : 0) : v.phase === "fin" ? (e < 300 ? 1 : e < 3200 ? 2 : 1) : 0);
  v.players.forEach((p, i) => { mundo.altura(i, p.h + porCaer(v, i, muestra)); mundo.cuida(i, jugando && u === null && t < p.prot); });
  mundo.tapan(jugando || v.phase === "fin" ? guys.filter((g) => g.root.visible).map((g) => g.root.position) : [], view?.tilt ?? 0.9);
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
function toma(v, t) {
  if (ended) return { x: 0.3, y: 2.1, z: 0.3, w: 6.1, h: 5.2, tilt: 0.12, dist: 13, e: 9 }; const f = v && sacri.foco(), k = ancho();
  if (f) return f.de === "a" ? { x: 0, y: 1.1, z: 2.8, w: 4.3, h: 4.2, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { x: 0, y: 0.9, z: 1.3, w: 5.2, h: 4.9, tilt: 0.44, dist: 14, e: 9 } : { x: 0, y: 2, z: 0, w: 5.2, h: 5, tilt: 0.16, dist: 14, e: 7 };
  const todo = { x: 0, y: 0.9, z: -0.5, w: playa * 2 + 1.6, h: playa * 1.5 + 4.4, tilt: 0.88, dist: 30, e: 5 }; if (!v) return todo;
  if (v.phase === "fin") { if (t - v.at < MIDE) return { ...todo, tilt: 0.7, e: 3 }; const i = REGLAS.orden(v)[0].seat, b = mundo.castillos[i], y = alto(v.players[i].h); return { x: b.x, y: y * 0.5 + 0.5, z: b.z, w: 5.8, h: y + 3.2, tilt: b.z > 0 ? 0.3 : 0.52, dist: 16, e: 3.5 }; }
  if (me() < 0 || !sigueVivo(v.players[me()])) { const lado = Math.max(...mundo.castillos.map((b) => Math.abs(b.x) + 1.5), ...guys.map((g, i) => (sigueVivo(v.players[i]) ? Math.min(playa, Math.abs(g.root.position.x)) + 0.9 : 0))); return { ...todo, w: lado * 2, h: playa * 1.5 + 3.4, e: 2 }; } // a todos, lo más cerca que se pueda
  const p = guys[me()].root.position, q = v.players[me()], h = q.d >= 0 ? hacia(q.d) : { x: 0, z: 0 }; const dos = guys.length === 2; return { x: p.x * (dos ? 0.42 : 0.72) + h.x * (dos ? 0.2 : 0.4), y: 0.9, z: p.z * 0.72 + h.z * 0.4 - 0.2, w: mix(dos ? 11 : 9.8, 15.6, k), h: mix(9, innerHeight > 560 ? 11.4 : 9.8, k), tilt: mix(0.9, 0.84, k), dist: 25, e: 5 };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.conis) { const q = calm ? 0.7 : paso(u, 0, E.conis); return { x: 2.4 - q * 2.4, y: 3.4 - q * 1.2, z: -playa * 0.7 + q * 2.2, w: mix(13, 20, k) - q * 1.5, h: 11 - q * 1.6, tilt: 0.16 + q * 0.2, yaw: calm ? 0 : 0.4 - q * 0.4, dist: 28, ...libre }; }
  if (u < E.muestra) { const q = calm ? 0.6 : paso(u, E.conis, E.muestra), p = mundo.conis; return { x: p.x + 0.15, y: p.y + 1.3, z: p.z, w: 4.6 - q * 0.6, h: 4.3 - q * 0.6, tilt: 0.05, yaw: calm ? 0 : -0.32 + q * 0.4, dist: 12, ...libre }; }
  const c = muestra.P?.(-0.5, 0.55) ?? { x: 0, z: 0 }; return { x: c.x, y: 1.1, z: c.z, w: mix(6.3, 11.5, k), h: mix(7.4, 7.6, k), tilt: 0.66, yaw: 0, dist: 22 };
}
const raiz = document.documentElement.style; let topes = ""; const pone = (a, b) => { const k = `${a}·${b}`; if (k === topes) return; topes = k; raiz.setProperty("--reloj-top", `${a}px`); raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")); if (marca) { const y = Math.round(marca.bottom) + 8; pone(y, wide ? 70 : y); $("reloj").style.top = wide ? `${Math.round((shown($("say")) || marca).bottom) + 6}px` : ""; }
  const free = { top: ended ? 24 : esp ? (wide ? 8 : esp.bottom + 6) : wide ? 10 : marca ? marca.bottom + 4 : 120, bottom: pnl && !wide ? H - pnl.top + 40 : ended ? 60 : wide ? 10 : !$("pad").hidden ? 128 : 24, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  const goal = { yaw: 0, ...free, ...toma(v, t) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.13, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); mundo.despeja(ended || (v?.phase === "fin" && t - v.at > MIDE) || sacri.foco() || (u !== null && u >= E.conis && u < E.muestra) ? at : null, camera.position); etiquetas(v, W, H, t); pintaGlobos();
}
/** Los nombres sobre cada quien y sobre cada castillo: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mute", "sacri", "reloj"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H) {
  const dedos = $("pad").hidden ? [] : [$("pega"), $("cava")].map((e) => e.getBoundingClientRect()), puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i], p = v?.players[i]; g.hidden = cine || !w.root.visible; if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    const [x, y] = project(cam.set(o.x, Math.max(0, o.y) + (p?.dial && v.phase === "play" ? 2.35 : 1.42), o.z)), a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 60) { g.hidden = true; return; } lista.push({ g, own: i === me(), x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: y - h, w: a, h, orden: i === me() ? 0 : 1 });
  });
  // El del castillo: los de atrás, sobre la bandera; los de adelante, al pie (si no, tapa a la gente)
  botes.forEach((g, i) => { const b = mundo.castillos[i], on = Boolean(v) && !cine && !ended && !sacri.activo(); g.hidden = !on; if (!on) return; const a = g.offsetWidth, h = g.offsetHeight, pie = () => project(cam.set(b.x, 0, b.z + 1.45)), punta = () => project(cam.set(b.x, mundo.arriba(i) + 1.75, b.z)); let frente = b.z > 0.2, [x, y] = frente ? pie() : punta(); if (frente) for (const q of dedos) if (y + h > q.top - 4 && y < q.bottom + 4 && x + a / 2 > q.left - 4 && x - a / 2 < q.right + 4) { const nx = q.left - 5 - a / 2; if (x - nx < 115 && nx > a / 2) x = nx; else { frente = false; [x, y] = punta(); break; } } /* debajo de los botones no se lee: a un lado o arriba */ if (!frente && y - h < techo(clamp(x, a / 2 + 4, W - a / 2 - 4), a) - 8 && H < 560) { frente = true; [x, y] = pie(); } /* acostado no cabe arriba: también al pie */ if (x < -20 || x > W + 20 || y < 20 || y > H + 30) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: frente ? Math.min(y, H - h - 4) : y - h, w: a, h, orden: 2, abajo: frente }); });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (q.podio) { const o = choca(); if (o) q.y = o.y < q.y ? o.y + o.h + 3 : o.y - q.h - 3; } else { for (let n = 0; n < 6; n++) { const o = choca(); if (!o) break; q.y = q.abajo ? o.y + o.h + 4 : o.y - q.h - 4; } const tope = techo(q.x, q.w); if (q.y < tope) { q.y = tope; for (let n = 0; n < 6; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: los metros de cada castillo. Al terminar es EXACTAMENTE el resultado. Quien más ha tirado lleva su diablito. */
function marcador(v, t) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!v || ended || u !== null) return; const top = Math.max(...v.players.map((p) => p.score)), van = v.players.flatMap((p, i) => (p.score === top ? [i] : [])), malo = REGLAS.villano(v), mide = v.phase === "fin" ? clamp((t - v.at - 350) / (MIDE - 550)) : 1;
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, m = p.score + porCaer(v, i), antes = Number(n.dataset.m ?? -1); if (antes !== m) { n.dataset.m = m; n.replaceChildren(String(m), el("small", { textContent: "m" })); n.className = ""; void n.offsetWidth; n.className = antes < 0 ? "" : m < antes ? "baja" : Math.floor(m / 10) > Math.floor(antes / 10) ? "sube" : ""; } pon(botes[i].firstChild, `${mide < 1 ? Math.min(m, Math.floor(top * mide)) : m} m`); const lo = v.phase === "play" && v.players.some((q) => q.tiro?.j === i); f.classList.toggle("va", top > 0 && van.length === 1 && van[0] === i); f.classList.toggle("malo", malo === i && p.malo >= 20); f.classList.toggle("roban", lo); botes[i].classList.toggle("roban", lo); botes[i].classList.toggle("cuida", v.phase === "play" && t < p.prot); });
}
function script(v, t) {
  marcador(v, t); const r = $("reloj"), corriendo = v?.phase === "play" && !ended && u === null && !ensayo && !sacri.activo(), yo = propio(), own = v?.players[yo], e = v ? t - v.at : 0, left = v ? Math.ceil((v.until - t) / 1000) : 0; r.hidden = !corriendo; if (corriendo) { const x2 = REGLAS.marea(v, t); pon(r.firstChild, String(Math.max(0, left))); pon(r.lastChild, x2 ? T("¡Al doble!", "Double!") : ""); r.classList.toggle("ya", x2 && left <= 10); }
  if (!v || ended || ensayo) return; const de = T("Gana el castillo más alto", "Tallest castle wins"); if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  if (v.phase === "intro") { const p = muestra.paso; return say(u < E.muestra ? "" : u > E.muestra + MFIN ? de : [T("Haz tu castillo, toque por toque", "Build your castle, tap by tap"), T("…o sé malo", "…or be evil"), T("¡Tíraselo a patadas!", "Kick theirs down!"), T("Pero te da risa y te quedas ahí…", "But you can't stop laughing…"), T("¡…y te sacan volando!", "…and you go flying!"), de][p], u > E.muestra + MFIN ? T("Tirar no te da metros. Tú decides", "Knocking down gives you nothing. Your call") : ["", "", T("Tirar no te da ni un metro", "It doesn't give you a single metre"), "", "", T("Lo que mide es lo que cuenta", "Its height is all that counts")][p]); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), de); }
    if (al("ya", e, 0, 1200)) { big(T("¡A construir!", "Build!"), 1); audio.efecto("ya"); } if (!suena.has("playa")) { suena.add("playa"); audio.ponte("playa"); audio.volumen(0.3); } const x2 = REGLAS.marea(v, t); mundo.hora(x2 ? 1 : 0); if (x2 && !suena.has("x2")) { audio.ponte("marea"); if (al("x2", t - (v.until - REGLAS.MAREA), 0, 1500)) { big(T("¡Viene la marea!", "High tide!"), 1.7); audio.efecto("marea"); } else suena.add("x2"); }
    if (left <= 5 && left > 0 && left !== relojes) { relojes = left; audio.efecto("tic", left <= 3 ? 2 : 1); }
    if (!own) { const h = ultimo && t - ultimo.t < 2600 ? ultimo : null; return h ? say(T(`${arroba(h.i)} le tiró ${h.v} m a ${arroba(h.j)}`, `${arroba(h.i)} knocked ${h.v} m off ${arroba(h.j)}`), h.total > h.v ? T(`Ya lleva ${h.total} m tirados`, `${h.total} m knocked down so far`) : "") : say(x2 ? T("Se construye al doble", "Building is doubled") : T("Playa Ángel", "Angel Beach"), de); }
    if (!own.in) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), own.regresa ? T("Regresas en unos segundos", "You're back in a few seconds") : de);
    if (v.players.some((q) => q.tiro?.j === yo)) return say(T("¡Van a patear tu castillo!", "They're about to kick your castle!"), T("Un golpe los detiene", "One hit stops them")); if (REGLAS.riendo(own, t)) return say(T("¡Te ganó la risa!", "You can't stop laughing!"), T("Ojalá nadie te alcance…", "Hope nobody gets you…")); if (own.tiro) return say(T("¡Toma vuelo!", "Winding up!"), "");
    if (own.dial) return say(T("¡Traes un Dial!", "You have a Dial!"), T("En tu castillo +10 m · a patadas a otro −20 m", "Yours +10 m · kick another −20 m")); if (performance.now() - lejosYa < 1400) return say(T("Acércate a tu castillo", "Get next to your castle"), T("Solo ahí puedes construir", "You can only build there"));
    if (REGLAS.enObra(v, yo, t)) return say(x2 ? T("¡Construye, vale doble!", "Build, it's doubled!") : T("Dale a Construir", "Tap Build"), de); return say(x2 ? T("¡Se construye al doble!", "Building is doubled!") : T("Construye… o sé malo", "Build… or be evil"), de);
  }
  if (v.phase === "fin") {
    const i = REGLAS.orden(v)[0].seat, p = v.players[i], malo = REGLAS.villano(v), sabe = e >= MIDE; if (al("f", e, 0)) { audio.ponte("nada"); audio.efecto("fin"); big(T("¡Tiempo!", "Time!"), 1.3); } if (al("ola", e, 260)) audio.efecto("ola");
    if (al("fg", e, MIDE, 900)) { big(i === yo ? T("¡Ganaste!", "You won!") : `¡${arroba(i)}!`, 1.6); audio.efecto("campeon"); const b = mundo.castillos[i]; for (let k = 0; k < 5; k++) setTimeout(() => { brillos(V(b.x, mundo.arriba(i) + 1, b.z), 20, CONFETI, { up: 5, spread: 3, size: 0.36, life: 1.3 }); }, k * 380); }
    return !sabe ? say(T("Subió la marea…", "The tide came in…"), T("¡A medir!", "Let's measure!")) : say(T(`${i === yo ? "Hiciste" : `${arroba(i)} hizo`} el más alto: ${p.score} m`, `${i === yo ? "You built" : `${arroba(i)} built`} the tallest: ${p.score} m`), malo >= 0 ? T(`${malo === yo ? "Tú tiraste" : `${arroba(malo)} tiró`} ${v.players[malo].malo} m de los demás`, `${malo === yo ? "You" : arroba(malo)} knocked down ${v.players[malo].malo} m`) : "");
  }
}
/** Tu círculo, a quién (o qué castillo) alcanzas, los dos botones y la flecha a tu castillo. */
function guia(v, t, ms) {
  const p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !ended && !paused() && sigueVivo(p) && u === null, libre = va && REGLAS.libre(p, t), pos = guys[me()]?.root.position; mio.visible = Boolean(va && !REGLAS.tirado(p, t)); if (mio.visible) mio.position.set(pos.x, 0.034, pos.z);
  const listo = libre && REGLAS.puedePegar(p, t), who = listo ? REGLAS.alcance(v, me(), t) : -1, cas = listo && who < 0 ? REGLAS.muro(v, me(), t) : p?.tiro ? p.tiro.j : -1, sirve = cas >= 0 && metros(v.players[cas]) > 0; objetivo.visible = who >= 0; if (who >= 0) { const q = guys[who].root.position; objetivo.position.set(q.x, 0.04, q.z); objetivo.scale.setScalar(1 + Math.sin(ms / 90) * 0.08); } blanco.visible = va && sirve; if (blanco.visible) { const c = mundo.castillos[cas]; blanco.position.set(c.x, 0.045, c.z); blanco.scale.setScalar(1 + Math.sin(ms / 100) * 0.04); }
  if (v?.phase === "play" && !ensayo && t - v.at > 9000) $("teclas").hidden = true; const b = $("pega"), c = $("cava"), junto = libre && REGLAS.enObra(v, me(), t); b.classList.toggle("ya", who >= 0 || sirve); b.classList.toggle("no", !libre); b.style.setProperty("--k", libre ? clamp((p.g + REGLAS.ENFRIA - t) / REGLAS.ENFRIA) : 0); c.classList.toggle("no", !junto); c.classList.toggle("ya", junto && t - p.o > 900); c.classList.toggle("dial", Boolean(va && p.dial));
  const f = $("flecha"), roban = va && v.players.some((q) => q.tiro?.j === me()); if (!va) return void (f.hidden = true); const k0 = mundo.castillos[me()], [x, y] = project(cam.set(k0.x, 0.8, k0.z)), m = 50, W = innerWidth, H = innerHeight, wide = W >= H, arriba = wide ? 60 : techoAlto() + 110, abajo = wide ? 70 : 210; f.hidden = x > 14 && x < W - 14 && y > arriba - 60 && y < H - 30; if (f.hidden) return;
  f.classList.toggle("roban", roban); pon(f.lastChild, roban ? T("¡Lo tiran!", "Attack!") : T("Tu castillo", "Your castle")); const [px, py] = project(pos), dx = x - px, dy = y - py, izq = wide ? (parseFloat(getComputedStyle($("marca")).width) || 0) + 60 : m, k = Math.min(dx > 0 ? (W - m - px) / dx : dx < 0 ? (izq - px) / dx : 9, dy > 0 ? (H - abajo - py) / dy : dy < 0 ? (arriba - py) / dy : 9); f.style.setProperty("--x", `${clamp(px + dx * k, izq, W - m)}px`); f.style.setProperty("--y", `${clamp(py + dy * k, arriba, H - abajo)}px`); f.style.setProperty("--a", `${Math.atan2(dy, dx)}rad`);
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = false; while ((w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") { practica(); break; } } if (hubo && ensayo) { levanta(ensayo); deLaSala(copia(R.view(ensayo))); } }
  let t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null; script(v, t); reune(room.pausedAt ? 0 : dt);
  if (v && !paused()) { if (!ended) { const [w, h] = mv ? [mv, m] : [v, t], k = mv ? "m" : ""; novedades(w, h, k); gente(w, h, ms, dt); cosas(w, h, ms, k); } else guys.forEach((g) => g.update(dt)); } else if (!v) guys.forEach((g, i) => { const b = mundo.castillos[i], l = Math.hypot(b.x, b.z); g.root.position.set(b.x - (b.x / l) * 1.9, 0, b.z - (b.z / l) * 1.9); g.root.rotation.y = 0; g.anima("idle"); g.update(dt); });
  frameCamera(dt, v, t); guia(v, t, ms); anfitriona(v, t, ms, dt * (room.pausedAt ? 0.3 : 1)); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se sube a la tarjeta de video mientras carga: así nada se traba a media partida. */
const calienta = async () => { for (let k = 0; k < 12; k++) estrella(k, V(0, -9, 0), 0); for (const e of ESTRELLAS) e.visible = false; await stage.calienta(crew, [conis, ...guys], mundo.dibujos); view = null; };

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(","), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
  const bots = s.players.map((_, i) => (i === own && !SOLO ? null : crearBot(i, [0.6, 0.65, 0.5, 0.4][i], Math.random, [0.1, 0.55, 0.3, 0.75][i]))), qs = s.players.map(() => 0); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => {
    if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (sacri.prueba(R, s, t) || any) send();
    if (s.phase === "play" && !(s.sac && !s.sac.fin) && t >= s.wait) { const v = structuredClone(R.view(s)); R.cuenta(v, t); bots.forEach((b, i) => { const d = b?.(v, t); if (d) entraJ(i, { q: ++qs[i], t, d: d.d, ...(d.g ? { g: d.g } : {}) }); }); }
  }, 16);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); await document.fonts?.load('60px "Lilita One"').catch(() => {}); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, get conis() { return conis; }, get mios() { return mios; }, set ritmo(k) { hora(); ritmo = k; } };
