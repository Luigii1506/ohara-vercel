// «La mesa de Luffy»: dibujo, control y sonido. Las reglas (las mismas de la sala) están en banquete-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&yo=2][&lag=160][&bucle=1][&ya=1][&a=@uno,@dos]   en este aparato, sin guardar nada, contra los que juegan solos
// Todo es tocar: tu plato = comer · a otro = robarle · la mano que viene = clavarle el tenedor · el chile y luego alguien = que eche lumbre. Lo tuyo se ve al instante:
// `eco` = lo que mandó la sala + lo que ya hiciste y todavía no confirma, contado aquí con la MISMA cuenta (`cuenta`). Los números salen de ahí y siempre terminan siendo los de la sala.
import * as THREE from "three";
import * as REGLAS from "./banquete-reglas.js";
import * as audio from "./banquete-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { crearBrazo, crearMano, PIEL } from "../coliseo/mano.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { estilo as estiloMalo } from "../motor/maldad.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearBots } from "./banquete-bot.js";
import { acomoda, ALTO, ANTOJOS, cima, crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; }, azar = (a) => (Math.random() - 0.5) * 2 * a, copia = (x) => JSON.parse(JSON.stringify(x));
const CONFETI = ["#ffc53a", "#ff7a4a", "#6cc24a", "#5fc4ff", "#ffffff"], CORONA = '<svg viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos, grad } = stage, { COME, ROBA, PINCHA, TOMA, ENCHILA, JALA } = REGLAS;
/** Lo que miden, qué tan alto es el banco y el tamaño de la mano que se estira. */
const TALLA = 0.92, BANCO = 0.18, PUNO = 0.44;
let mundo, crew, sanji, guys = [], tags = [], podio = [], L = null, shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a1 = V(), a2 = V(), a3 = V(), m4 = new THREE.Matrix4();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false, relojes = 0;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `ensayo` = la práctica mientras esperas · `pintado` = la hora de lo que se ve. */
let base = null, eco = null, mios = [], qn = 0, ensayo = null, pintado = 0, racha = 0; const dichos = new Set();
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => (MIRA ? -1 : (room?.me ?? -1)), playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO ? -1 : me());
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "", ancha = () => innerWidth >= innerHeight;
function cuenta(t) { if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); return eco; }
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
const volo = (v, i) => Boolean(v?.sac) && (v.sac.a === i || v.sac.b === i);

// ---------- La mesa y la gente ----------
const panzaG = new THREE.SphereGeometry(1, 30, 22), ombligoG = new THREE.TorusGeometry(0.07, 0.02, 6, 14, PI).rotateZ(PI), tintaM = new THREE.MeshBasicMaterial({ color: "#14110f", side: THREE.BackSide }), rayaM = new THREE.MeshBasicMaterial({ color: "#3a221a" });
function muneco(g, i) {
  g.root.scale.setScalar(TALLA); scene.add(g.root);
  const panza = new THREE.Group(), piel = new THREE.Mesh(panzaG, new THREE.MeshToonMaterial({ gradientMap: grad, color: "#fffdf9" })), raya = new THREE.Mesh(panzaG, tintaM), ombligo = new THREE.Mesh(ombligoG, rayaM); piel.castShadow = true; panza.add(piel, raya, ombligo); g.root.add(panza);
  const mano = crearMano({ grad, color: color(i), lado: -1, pulsera: false }), brazo = crearBrazo({ grad, scene }); mano.root.visible = brazo.root.visible = false; scene.add(mano.root);
  return Object.assign(g, { i, panza, piel, raya, ombligo, mano, brazo, manoAt: V(), panzaR: 0, comio: -9e9, sirvio: -9e9, brinca: -9e9, eructa: -9e9, cae: -9e9, rebote: null, fuera: false, inclina: 0, sit: null });
}
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root, g.mano.root, g.brazo.root); $("tags").replaceChildren(); $("altos").replaceChildren(); guys = []; tags = []; ensayo = null;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: TRAJES.comelon.ropa, traje: s.traje }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}`, innerHTML: CORONA }, el("em"), nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const a = el("div", { className: "alto", hidden: true }, el("i"), el("b")); $("altos").append(a);
  }); L = null; sienta();
}
/** Cada quien a su lugar. En el celular parado la mesa es larga; acostado y en la computadora, ancha. */
function sienta() {
  if (!guys.length || (L && L.ancho === ancha())) return; L = acomoda(guys.length, me(), ancha()); mundo.ponMesa(L); encuadres.clear(); view = null;
  guys.forEach((g, i) => { g.sit = L.sitios[i]; g.root.position.set(g.sit.x, BANCO, g.sit.z); g.root.rotation.set(0, g.sit.ry, 0); g.root.scale.setScalar(TALLA * g.sit.s); tags[i].classList.toggle("mini", i !== me() && guys.length > 4); }); sanji.root.position.copy(L.sanji);
}

// ---------- Textos ----------
let said = ""; function say(text, small = "", clase = "") { const k = text + small + clase; if (k === said) return; said = k; $("say").hidden = !text; $("say").className = clase; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
const techo = () => (ended ? 8 : $("top").getBoundingClientRect().bottom + 2);
/** `at` = un punto del mundo, o el número de alguien: entonces sale arriba de su nombre. Uno nuevo del mismo grupo quita al anterior: nunca se enciman. */
function pop(text, at, clase = "", c = null, grupo = "") { if (grupo) for (const o of [...$("pops").children]) if (o.dataset.g === grupo) o.remove(); const [x, y] = typeof at === "number" ? [tags[at].x ?? innerWidth / 2, (tags[at].y ?? 99) - 6] : project(at), p = el("div", { className: `pop ${clase}`, textContent: text }); p.dataset.g = grupo; $("pops").append(p); const cabe = innerWidth - 20; if (p.offsetWidth > cabe) p.style.fontSize = `${(parseFloat(getComputedStyle(p).fontSize) * cabe) / p.offsetWidth}px`; const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techo() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 12) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = [];
const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max((u === null ? techo() : 40) + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan a los pocos segundos, con lo que ya comieron. */
const sacri = crearSacrificio({ stage, T, room: () => room, me: () => room?.me ?? -1, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["unos segundos", "for a few seconds"], regreso: () => T("Regresas en unos segundos, con todo lo que comiste", "You're back in a few seconds, still just as full"), esconde: (i) => { guys[i].fuera = true; guarda(guys[i]); } });
const guarda = (g) => { g.mano.root.visible = g.brazo.root.visible = false; };
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com​/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Toca tu plato para comer. Toca a otro para robarle. Y si una mano viene a tu plato, ¡tócala! Mientras empieza, practica.", "Tap your plate to eat. Tap someone else to steal their food. And if a hand comes for your plate, tap it! Practice while you wait.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], v = room.view, k0 = REGLAS.ladron(v), malo = k0 >= 0 ? v.players[k0] : null;
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "bocado" : "bocados"}`, `${p.score} ${p.score === 1 ? "bite" : "bites"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = rank[1]?.score === won.score; estiloMalo();
  const robo = malo ? [el("div", { className: "malvado" }, el("span", { textContent: T("😈 El más ladrón:", "😈 Biggest thief:") }), el("b", { textContent: arroba(k0) }), el("span", { textContent: malo.robo ? T(`se robó ${malo.robo} ${malo.robo === 1 ? "bocado" : "bocados"}`, `stole ${malo.robo} ${malo.robo === 1 ? "bite" : "bites"}`) : T(`enchiló a ${malo.chil}`, `burned ${malo.chil}`) }))] : [];
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: T("Con los mismos bocados gana quien robó menos", "Same bites: whoever stole less wins") })] : []), list, ...robo, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["say", "big", "reloj", "estado", "teclas"]) $(id).hidden = true; for (const a of $("altos").children) a.hidden = true; $("arde").classList.remove("si"); $("panel").hidden = false; said = ""; entra.destello("#ffe9b0", 0.7); view = null; mundo.limpia(); mundo.escena(true);
  // Los tres primeros, cada uno sobre su torre de platos vacíos; los demás atrás, en la barra, donde también se ven.
  const atras = n - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.2), largo = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.2 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.6 : 0; if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(largo, 2, 1.3).translate(centro, 1, -2.3), mundo.toon("#8a4b28"), 0.035); mundo.pon(d, new THREE.BoxGeometry(largo + 0.16, 0.15, 1.46).translate(centro, 2, -2.3), mundo.toon("#e8c793"), 0.02); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], c = color(p.seat), cuantos = k < 3 ? [10, 6, 4][k] : 0, alto = k < 3 ? cuantos * 0.13 : 2.07, x = k < 3 ? [0, -1.8, 1.8][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2;
    if (k < 3) { const d = new THREE.Group(), blanco = mundo.toon("#fffdf8"), suyo = mundo.toon(c), plato = (y, r) => new THREE.CylinderGeometry(r, r * 0.6, 0.1, 34).translate(0, y + 0.05, 0), orilla = (y, r) => new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.034, 34).translate(0, y + 0.115, 0); for (let i = 0; i < cuantos; i++) { const r = 0.78 + ((i * 7) % 3) * 0.02, q = new THREE.Group(); q.position.set(((i * 5) % 7 - 3) * 0.011, 0, ((i * 3) % 5 - 2) * 0.011); mundo.pon(q, plato(i * 0.13, r), blanco, 0.018); mundo.pon(q, orilla(i * 0.13, r), i % 2 ? suyo : blanco, 0.012); d.add(q); } d.position.set(x, 0, z); scene.add(d); podio.push(d); }
    guarda(g); g.podio = V(x, alto, z); g.fuera = false; g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(TALLA); g.root.rotation.set(0, k < 3 ? [0, 0.25, -0.25][k] : 0, 0); tags[p.seat].classList.toggle("mini", k > 2); tags[p.seat].classList.toggle("va", k === 0); tags[p.seat].classList.remove("fuego"); pon(tags[p.seat].children[1], ""); g.anima(k === 0 ? "dance" : k < 3 ? "wave" : k === n - 1 ? "sit" : "idle"); g.cara(k === 0 ? "happy" : k === n - 1 ? "cry" : "open");
  });
  audio.ponte("calma"); audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, 3.2, 1.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const antesK = seats.key; seats(); if (vivo && antesK !== seats.key) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(1), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; if (paused() !== quieto) pausa(); deLaSala(m.view); if (seenPhase !== m.view.phase) { const antes = seenPhase; seenPhase = m.view.phase; phase(m.view, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; vuelos = []; base = eco = null; racha = 0; dichos.clear(); suena.clear(); for (const g of guys) { Object.assign(g, { panzaR: 0, comio: -9e9, sirvio: -9e9, brinca: -9e9, eructa: -9e9, cae: -9e9, rebote: null, fuera: false }); g.root.visible = true; guarda(g); } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; quiere = 0; }
function phase(v, antes) {
  countdown = 9; mios = []; quiere = 0; tags.forEach((t) => t.classList.remove("out")); if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); } if (v.phase === "play") { olvida(); deLaSala(room.view); }
  if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}

// ---------- Lo que acaba de pasar ----------
const cabeza = (g, alto = 1.92, out = V()) => out.set(0, alto, 0).applyQuaternion(g.root.quaternion).multiplyScalar(g.root.scale.x).add(g.root.position);
const boca = (g, out = V()) => out.set(0, 1.42, 0.62).applyQuaternion(g.root.quaternion).multiplyScalar(g.root.scale.x).add(g.root.position);
const platoAt = (i, alto = 0.3) => V(L.sitios[i].plato.x, ALTO + alto * L.sitios[i].plato.s, L.sitios[i].plato.z);
let vuelos = []; const vuela = (tipo, de, g, dura = 170, s = 1) => { if (vuelos.length < 40) vuelos.push({ tipo, de: de.clone(), g, t: performance.now(), dura, s }); };
/** Cuántas piezas chicas hay antes de la de arriba: con eso sale cuál es (igual que `servido`). */
const montadas = (plato) => plato.reduce((n, x) => (x > 10 ? Math.min(12, n + 3) : n + 1), 0), tipoDe = (n, i) => ANTOJOS[(n * 5 + i) % 6];
/** Se ve y se oye una sola vez. `muestra` = la jugada de la entrada. */
function novedades(v, t, muestra = "") {
  const yo = muestra ? actor().A : propio(), todos = yo < 0; for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key)) continue; dichos.add(key); if (dichos.size > 3000) dichos.clear(); if (!vivo || t - h.t > 900) continue; const g = guys[h.i], a = guys[h.j], mia = h.i === yo, ami = h.j === yo, k = mia || ami ? 1 : todos ? 0.6 : 0.28, ms = performance.now();
    if (h.h === "come") { g.comio = ms; const n = montadas(v.players[h.i].plato); vuela(h.carne ? "carne" : tipoDe(n, h.i), platoAt(h.i, cima(n)), g, 150, h.carne ? 0.45 : 0.85); if (mia) { racha = Math.min(40, racha + 1); audio.muerde(1, racha); navigator.vibrate?.(9); } else if (todos) audio.muerde(0.22, 0); mundo.migas(boca(g), mia || todos ? 3 : 1); }
    if (h.h === "estira") { if (ami && !muestra) { audio.efecto("alarma"); navigator.vibrate?.(30); } audio.efecto("estira", k); }
    if (h.h === "agarra") { a.brinca = ms; audio.efecto("agarra", k); mundo.dibujo("pega", g.manoAt, { de: 0.3, a: 0.85, vida: 0.2 }); if (h.carne) { if (mia) pop(T("¡La carne!", "The meat!"), g.manoAt, "oro", null, "yo"); shake = Math.max(shake, 0.4); } }
    if (h.h === "nada" && (mia || ami || todos)) { audio.efecto("nada", k); if (mia) pop(T("¡Nada!", "Nothing!"), g.manoAt, "chico"); }
    if (h.h === "traga") { g.comio = ms; audio.efecto(h.carne ? "tragacarne" : "traga", k); const c = boca(g); mundo.migas(c, 6); pop(`+${h.v}`, h.i, mia ? (h.v > 3 ? "oro" : "yo") : "", mia ? null : color(h.i), `t${h.i}`); if (h.k === ROBA && ami) { audio.efecto("roban"); pop(T(`¡${arroba(h.i)} te robó ${h.v}!`, `${arroba(h.i)} stole ${h.v} from you!`), platoAt(h.j, 1), "malo", null, "yo"); navigator.vibrate?.([60, 40, 60]); } }
    if (h.h === "pincha") { const at = a.manoAt.clone(); mundo.tenedor(at); mundo.dibujo("pega", at, { de: 0.4, a: 1.5, vida: 0.26, detras: false }); for (let q = 0; q < 4; q++) mundo.dibujo("estrellita", at, { de: 0.2, a: 0.34, vida: 0.6, v: V(azar(2.2), 2 + Math.random(), azar(1.6)), cae: 7, gira: 5 }); a.rebote = { t: ms, de: at }; audio.efecto("pincha", k); if (mia) pinchadas++; if (mia || ami) { shake = Math.max(shake, 0.7); navigator.vibrate?.(mia ? [25, 20, 45] : [140, 40, 90]); } if (mia || ami || guys.length < 5) pop(mia ? T("¡Lo pinchaste!", "Got it!") : ami ? T(`¡${arroba(h.i)} te pinchó!`, `${arroba(h.i)} forked you!`) : T("¡Auch!", "Ouch!"), at, mia ? "yo" : ami ? "malo" : "chico", null, mia || ami ? "yo" : ""); ultimo = { h: "pincha", i: h.i, j: h.j, t }; }
    if (h.h === "toma") { audio.efecto("toma", mia || todos ? 1 : 0.6); }
    if (h.h === "lumbre") { audio.efecto("lumbre", mia || ami || todos ? 1 : 0.5); mundo.onda(platoAt(h.j), { r: 2, color: "#ff5a24" }); shake = Math.max(shake, ami ? 1.1 : 0.4); pop(T("¡PICA!", "HOT!"), cabeza(a), ami || mia || todos ? "oro" : "malo", null, ami || mia ? "yo" : ""); if (ami) navigator.vibrate?.([200, 60, 200]); ultimo = { h: "lumbre", i: h.i, j: h.j, t }; }
    if (h.h === "sirve") { for (const q of guys) q.sirvio = ms; audio.efecto("sirve", 0.8); }
    if (h.h === "carne") { const at = platoAt(h.i, 0.7); mundo.humo(at, 6, { size: 0.7, vida: 0.5 }); mundo.onda(at, { r: 1.7, color: "#ffd23a" }); audio.efecto("carne", mia || todos ? 1 : 0.6); pop(mia ? T("¡Carne para ti!", "Meat for you!") : T("¡Carne!", "Meat!"), at, mia ? "oro" : "", null, mia ? "yo" : ""); shake = Math.max(shake, mia ? 0.6 : 0.25); ultimo = { h: "carne", i: h.i, t }; }
    if (h.h === "rey") { audio.efecto("rey"); setTimeout(() => { audio.efecto("cae"); shake = 1.4; const at = V(L.rey.x, ALTO + 0.2, L.rey.z); mundo.humo(at, 14, { size: 1.1, spread: 2.4, vida: 0.7 }); mundo.onda(at, { r: 3, color: "#ffd23a", vida: 0.7 }); for (const q of guys) q.brinca = performance.now(); }, 430); big(T("¡La carne del Rey Marino!", "Sea King meat!"), 1.9); }
    if (h.h === "jalon") { audio.efecto("agarra", k); const at = V(L.rey.x, ALTO + 0.7, L.rey.z); mundo.migas(at, 4, "#c65f2c", 1.4); if (h.fin) { audio.efecto("hueso"); pop(T("¡Hasta el hueso!", "Down to the bone!"), at, "oro"); } }
    if (h.h === "patada") { const at = g.manoAt.clone(); mundo.dibujo("patada", at, { de: 0.6, a: 2.3, vida: 0.32, detras: false }); mundo.humo(at, 5, { size: 0.6 }); g.rebote = { t: ms, de: at }; audio.efecto("patada", mia || todos ? 1 : 0.7); shake = Math.max(shake, mia ? 1.3 : 0.6); pop(mia ? T("¡Sanji te vio!", "Sanji saw you!") : T("¡Patada!", "Kick!"), at, mia ? "malo" : ""); if (mia) navigator.vibrate?.([220, 50, 120]); ultimo = { h: "patada", i: h.i, t }; }
    if (h.h === "vuelve") { g.fuera = false; g.cae = ms; audio.efecto("regresa"); }
  }
}
let ultimo = null;

// ---------- Tocar ----------
/** Un toque un poco antes de tiempo se guarda y sale solo: comer rápido no es picarle como loco. */
let quiere = 0, avisado = 0; const GUARDA = 260;
const libre = () => propio() >= 0 && !MIRA && !ended && !paused() && u === null && Boolean(eco) && eco.phase === "play" && real() >= eco.wait;
function manda(g, x = {}) { const m = { q: ++qn, t: Math.round(pintado), g, ...x }; if (ensayo) { const t = Math.max(m.t, Math.ceil(ensayo.ya)); REGLAS.move(ensayo, me(), m, t); REGLAS.cuenta(ensayo, t); return deLaSala(copia(REGLAS.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
const noPuede = () => { if (performance.now() - avisado < 220) return; avisado = performance.now(); audio.efecto("vacio"); };
/** Tu plato en pantalla: centro y lo que mide. */
function miPlato() { const pl = L.sitios[me()].plato, [x, y] = project(a1.set(pl.x, ALTO + 0.12, pl.z)), [x2] = project(a1.set(pl.x + 0.66 * pl.s, ALTO + 0.12, pl.z)), [, y2] = project(a1.set(pl.x, ALTO + 0.12, pl.z - 0.66 * pl.s)); return { x, y, rx: x2 - x, ry: y - y2 }; }
/** ¿A quién le tocaste? A su persona o a su plato. */
function aQuien(cx, cy, sirve) {
  let who = -1, mejor = 1.3; guys.forEach((g, i) => { if (i === me() || !sirve(i)) return; const pl = g.sit.plato, [x, y] = project(a1.set(pl.x, ALTO + 0.15, pl.z)), [x2] = project(a1.set(pl.x + 0.62 * pl.s, ALTO + 0.15, pl.z)), r = Math.max(30, x2 - x), [hx, hy] = project(cabeza(g, 1.15, a2)), d = Math.min(Math.hypot(cx - x, cy - y) / (r * 1.25), Math.hypot(cx - hx, cy - hy) / Math.max(46, r * 1.55)); if (d < mejor) { mejor = d; who = i; } }); return who;
}
function toca(cx, cy) {
  if (!libre()) return; const v = eco, yo = me(), t = pintado, p = v.players[yo], q = miPlato(); if (!REGLAS.vivo(p)) return;
  if (cy > q.y || ((cx - q.x) / (q.rx * 1.06)) ** 2 + ((cy - q.y) / (q.ry * 1.06)) ** 2 < 1) { quiere = performance.now(); return; } // tu plato (y todo lo que queda debajo) = comer
  let mano = -1, cerca = 62; v.players.forEach((_, j) => { if (!REGLAS.pinchable(v, yo, j, t)) return; const [x, y] = project(guys[j].manoAt), d = Math.hypot(cx - x, cy - y); if (d < cerca) { cerca = d; mano = j; } }); if (mano >= 0) return REGLAS.puedePinchar(p, t) ? manda(PINCHA, { j: mano, v: v.players[mano].b.q }) : noPuede();
  if (REGLAS.conChile(v, yo)) { const j = aQuien(cx, cy, () => true); if (j < 0) return; return REGLAS.puedeEnchilar(v, yo, j, t) ? manda(ENCHILA, { j }) : noPuede(); }
  if (v.chile.i < 0 && t >= v.chile.t) { const [x, y] = project(a1.set(L.chile.x, ALTO + 0.4, L.chile.z)); if (Math.hypot(cx - x, (cy - y) * 0.8) < 40) return REGLAS.puedeTomar(v, yo, t) ? manda(TOMA) : noPuede(); }
  if (v.rey?.v > 0) { const [x, y] = project(a1.set(L.rey.x, ALTO + 0.5, L.rey.z)), [x2] = project(a1.set(L.rey.x + (L.ancho ? 1.2 : 0.8), ALTO + 0.5, L.rey.z)), [, y2] = project(a1.set(L.rey.x, ALTO + 0.5, L.rey.z - (L.ancho ? 0.9 : 1.25))); if (((cx - x) / (x2 - x)) ** 2 + ((cy - y) / (y - y2)) ** 2 < 1.1) return REGLAS.puedeJalar(v, yo, t) ? manda(JALA) : noPuede(); }
  const j = aQuien(cx, cy, () => true); if (j >= 0) return REGLAS.puedeRobar(v, yo, j, t) ? manda(ROBA, { j }) : noPuede();
}
/** Lo guardado sale en cuanto cabe otro bocado. */
function juega(v, t) { if (!quiere) return; if (!libre() || performance.now() - quiere > GUARDA) { quiere = 0; return; } const p = v.players[me()]; if (REGLAS.puedeComer(p, t)) { quiere = 0; manda(COME); } else if (!p.plato.length || REGLAS.enchilado(p, t)) { quiere = 0; noPuede(); } }
addEventListener("pointerdown", (e) => { if (e.button > 0 || e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos")) return; e.preventDefault(); audio.abrir(); toca(e.clientX, e.clientY); }, { passive: false });
addEventListener("keydown", (e) => { if (e.code !== "Space" || e.repeat || e.metaKey || e.ctrlKey || e.target.closest?.("#sonidos,#sacri,#panel")) return; e.preventDefault(); audio.abrir(); if (libre() && REGLAS.vivo(eco.players[me()])) quiere = performance.now(); });

/** Mientras llegan los demás: tu plato y el de los otros están servidos; nadie te roba. */
function practica() { if (me() < 0 || SOLO) return; const t = now(); ensayo = REGLAS.create(room.seats.length, (Math.random() * 2 ** 32) >>> 0, t - REGLAS.INTRO, { level: 1 }); REGLAS.advance(ensayo, t); ensayo.until = t + 6e5; qn = 0; olvida(); deLaSala(copia(REGLAS.view(ensayo))); }
function ensaya() { if (!ensayo) return; const t = now(); let w, hubo = false; while (ensayo && (w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; } if (hubo) deLaSala(copia(REGLAS.view(ensayo))); }

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): el comedor con el nombre · Sanji · una jugada de muestra en TU mesa y 3, 2, 1. */
const E = { sanji: R.TOMAS.lugar, muestra: R.TOMAS.lugar + R.TOMAS.sanji }, entra = crearEntrada(); let u = null, guionS = null, dedos = [];
/** Quién come y quién fastidia en la muestra: tú (o el primero) y quien está al fondo. */
function actor() { const A = me() >= 0 ? me() : 0, van = L.sitios.filter((q) => q.i !== A).sort((a, b) => a.z - b.z || Math.abs(a.x) - Math.abs(b.x)); return { A, B: van[0].i }; }
/** La muestra se juega con las reglas de verdad: comes → le robas → viene por lo tuyo y lo pinchas → y el chile, que es pura maldad. */
const M = { roba: 2500, viene: 4500, chile: 6250, fin: 8100 };
function guion(m) {
  const { A, B } = actor(), key = `${room.seats.length}${A}${ancha()}`; if (!guionS || guionS.key !== key || m < guionS.m - 300) {
    const s = REGLAS.create(room.seats.length, 7, 1000 - REGLAS.INTRO, { level: 2 }); REGLAS.advance(s, 1000); delete s.rng; s.sirve = 2700; s.chile.t = 1000; for (const p of s.players) p.inm = 0; s.players[B].plato = [1, 1, 1, 1, 1, 15]; let q = 0; const c = REGLAS.NIVEL[2], pon = (i, at, g, x = {}) => REGLAS.forma(s, { i, q: ++q, t: 1000 + at, g, ...x });
    for (let k = 0; k < 6; k++) pon(A, 450 + k * 320, COME); pon(A, M.roba, ROBA, { j: B }); pon(B, M.viene, ROBA, { j: A }); const vq = q; pon(A, M.viene + c.ida * 0.6, PINCHA, { j: B, v: vq }); pon(A, M.chile, TOMA); pon(A, M.chile + 620, ENCHILA, { j: B });
    s.players.forEach((_, i) => { if (i !== A && i !== B) for (let k = 0; k < 15; k++) pon(i, 300 + ((i * 137) % 300) + k * 520, COME); }); guionS = { s, key, m, A, B, c, toques: [...Array.from({ length: 6 }, (_, k) => [450 + k * 320, "plato"]), [M.roba, "B"], [M.viene + c.ida * 0.6, "mano"], [M.chile, "chile"], [M.chile + 620, "B"]] }; dedos = [];
  }
  guionS.m = m; REGLAS.cuenta(guionS.s, 1000 + m); for (const [k, [at, cual]] of guionS.toques.entries()) if (m >= at && !guionS.toques[k][2]) { guionS.toques[k][2] = true; if (m - at < 250) { const p = cual === "plato" ? platoAt(A, 0.3) : cual === "chile" ? V(L.chile.x, ALTO + 0.4, L.chile.z) : cual === "mano" ? guys[B].manoAt.clone() : platoAt(B, 0.3); const e = el("div", { className: "dedo" }); $("altos").append(e); const [x, y] = project(p); e.style.setProperty("--at", `translate(${x}px,${y}px)`); setTimeout(() => e.remove(), cual === "plato" ? 240 : 480); } }
  return guionS.s;
}
function entrada(v, t) {
  u = entra.va(v, t, R.INTRO); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 300, a: E.sanji - 100, chico: T("La mesa de", "Luffy's"), grande: T("Luffy", "Table") }, fichas: [{ de: E.sanji + 250, a: E.muestra - 80, chico: T("El cocinero del Sunny", "The Sunny's cook"), grande: "Sanji" }] });
  if (entra.pasa("campana", u, 250)) audio.efecto("campana"); if (entra.pasa("sanji", u, E.sanji)) { entra.destello("#ffe9b0", 0.5); audio.efecto("toma"); } if (entra.pasa("comer", u, E.sanji + 900)) { audio.efecto("campana"); audio.efecto("carne", 0.7); } if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.4); dichos.clear(); audio.ponte("mesa"); }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, R.INTRO - 2100 + k * 700)) { big(String(3 - k), 0.65); audio.efecto("cuenta"); }
}

// ---------- La gente ----------
const EJE = { y: V(), z: V(), x: V() };
/** Pone la mano que se estira: los dedos hacia `dir` y la palma para abajo. */
function ponMano(g, at, dir, talla, gira = 0) { const { x, y, z } = EJE; y.copy(dir).normalize(); z.set(0, -1, 0).addScaledVector(y, y.y); if (z.lengthSq() < 0.02) z.set(0, 0, 1); z.normalize(); x.crossVectors(y, z); m4.makeBasis(x, y, z); g.mano.root.quaternion.setFromRotationMatrix(m4); if (gira) g.mano.root.quaternion.multiply(q1.setFromAxisAngle(Y, gira)); g.mano.root.position.copy(at); g.mano.root.scale.setScalar(talla); g.manoAt.copy(at).addScaledVector(y, talla * 0.6); }
const rojo = new THREE.Color("#ff3a22"), blanca = new THREE.Color(PIEL);
/** El brazo de robar: sale del hombro, cruza la mesa y regresa a la boca. También sostiene el chile y se queda hinchado si lo pincharon. */
function brazo(g, i, v, t, ms, dt) {
  const p = v.players[i], b = v.phase === "play" ? p.b : null, S = g.root.scale.x, trae = v.phase === "play" && REGLAS.conChile(v, i), duele = v.phase === "play" && REGLAS.adolorido(p, t), on = Boolean(b) || trae || duele; g.brazo.root.visible = g.mano.root.visible = on; if (!on) { g.bones.upperR?.scale.setScalar(1); g.rebote = null; g.manoAt.copy(boca(g)); return; }
  g.bones.upperR.scale.setScalar(1); g.root.updateMatrixWorld(true); const hombro = g.bones.upperR.getWorldPosition(a1).clone(); g.bones.upperR.scale.setScalar(0.001);
  const frente = V(0, 0, 1).applyQuaternion(g.root.quaternion), lado = V(-1, 0, 0).applyQuaternion(g.root.quaternion), casa = hombro.clone().addScaledVector(lado, 0.5 * S).addScaledVector(frente, 0.22 * S).add(V(0, 0.12 * S, 0)); let at, dir, onda = 0, abre = 1, talla = PUNO * S ** 0.6, cuelga = 0.1;
  if (b && b.k !== TOMA) {
    const l = REGLAS.largo(b, t), meta = b.k === JALA ? V(L.rey.x, ALTO + 0.75, L.rey.z).addScaledVector(a2.copy(hombro).sub(V(L.rey.x, hombro.y, L.rey.z)).normalize(), 0.55) : b.k === ENCHILA ? platoAt(b.j, 1.55) : platoAt(b.j, 0.25 + cima(montadas(v.players[b.j].plato))), vuelta = b.ya ?? t >= b.m, ini = vuelta ? boca(g) : hombro.clone().addScaledVector(frente, 0.2 * S), alto = Math.min(1.5, ini.distanceTo(meta) * 0.24);
    at = ini.clone().lerp(meta, l); at.y += Math.sin(PI * l) * alto; dir = meta.clone().sub(ini).setY(0).normalize().multiplyScalar(1).add(V(0, vuelta ? -0.25 : 0.5 - l * 1.5, 0)); at.addScaledVector(dir.clone().normalize(), -talla * 0.75 * l); onda = vuelta ? 0.03 : 0.05 * (1 - l); abre = b.k === ENCHILA || (vuelta && b.v) ? 0 : 1; if (b.k === ENCHILA) { dir = V(0, 0.2, 0).add(frente.multiplyScalar(0.2)).add(meta.clone().sub(ini).setY(0).normalize()); cuelga = 0; }
  } else {
    at = casa; dir = V(0, 1, 0).addScaledVector(frente, 0.45); abre = trae ? 0 : 1;
    if (b) { const l = REGLAS.largo(b, t), meta = V(L.chile.x, ALTO + 0.35, L.chile.z); at.lerp(meta, l); dir.lerp(meta.clone().sub(hombro).normalize(), l); }
    if (duele) { const falta = p.dol - t; talla *= 1 + 0.38 * Math.min(1, falta / 700); at.addScaledVector(V(1), calm ? 0 : Math.sin(ms / 21) * 0.02); if (g.rebote) { const k = (ms - g.rebote.t) / 300; if (k < 1) { at = g.rebote.de.clone().lerp(casa, brinco(k)); at.y += Math.sin(PI * clamp(k)) * 0.9; } else g.rebote = null; } }
  }
  ponMano(g, at, dir, talla, b?.k === ENCHILA ? 0 : 0); g.mano.haz(abre, false); g.mano.mueve(dt); g.mano.mallas[0].material.color.copy(blanca).lerp(rojo, duele ? 0.72 * Math.min(1, (p.dol - t) / 500) : 0); g.brazo.mat.color.set(color(i)).lerp(blanca, 0.12); g.brazo.mueve(hombro, at, dir.normalize(), { r0: 0.1 * S, r1: 0.27 * talla, cae: cuelga, onda: calm ? 0 : onda, t: ms / 1000 });
  // Lo que trae en la mano
  if (b?.k === ROBA && b.p?.length) b.p.forEach((x, k) => (REGLAS.esCarne(x) ? mundo.pieza("carne", g.manoAt.x, g.manoAt.y - 0.25, g.manoAt.z, 0.95, ms / 300) : mundo.pieza(tipoDe(k + b.q, b.j), g.manoAt.x + [0, 0.17, -0.16][k], g.manoAt.y - 0.12 + (k === 0 ? 0.12 : 0), g.manoAt.z + [0.05, -0.08, -0.06][k], 0.85, k)));
  if (b?.k === JALA && b.ya && b.v) mundo.pieza("carne", g.manoAt.x, g.manoAt.y - 0.2, g.manoAt.z, 0.6, ms / 300);
  if (trae && (!b || b.k !== TOMA || b.ya)) { const c = mundo.chile; c.visible = true; c.scale.setScalar(S ** 0.5); c.position.copy(g.manoAt).add(V(0, -0.35, 0)); c.rotation.set(0, 0, 0); if (b?.k === ENCHILA) { const k = suave((t - b.m + 190) / 170) * suave((b.m + 260 - t) / 160); c.rotation.set(0, 0, 2.5 * k); if (k > 0.5) mundo.migas(a3.copy(c.position).add(V(-0.35, -0.2, 0)), 2, "#ff3a1c", 0.35); } }
}
const come = (g, ms) => { const k = clamp((ms - g.comio) / 260); return k < 1 ? Math.sin(PI * k ** 0.7) : 0; };
function gente(v, t, ms, dt, muestra) {
  const top = Math.max(...v.players.map((p) => p.score)); guys.forEach((g, i) => {
    const p = v.players[i], q = g.sit, own = i === propio(); if (!muestra && volo(v, i) && !p.regresa && !p.in) return; const esta = p.in || !p.vuelve; g.root.visible = esta; if (!esta) { guarda(g); return; } if (g.fuera && p.in) { g.fuera = false; if (ms - g.cae > 900) g.cae = ms; }
    const jugando = v.phase === "play", arde = jugando && REGLAS.enchilado(p, t), duele = jugando && REGLAS.adolorido(p, t), roba = Boolean(p.b) && p.b.k !== TOMA, cae = clamp((ms - g.cae) / 460), eru = clamp((ms - g.eructa) / 700), mastica = ms - g.comio < 520; let anim = "idle", cara = mastica ? (Math.floor(ms / 110) % 2 ? "cat" : "open") : roba ? "cat" : "open", y = BANCO + (1 - cae * cae) * 6, rx = 0;
    if (cae < 1) { anim = "panic"; cara = "ouch"; g.polvo = false; } else if (g.polvo === false) { g.polvo = true; mundo.humo(V(q.x, 0.4, q.z), 6, { size: 0.8 }); shake = Math.max(shake, 0.3); }
    if (arde) { anim = "panic"; cara = "ouch"; } else if (duele && p.dol - t > 700) cara = "cry"; else if (jugando && v.carnes.some((c) => c.j === i)) cara = "stars"; else if (jugando && REGLAS.conChile(v, i)) cara = "cat";
    if (v.phase === "fin") { const f = finDe(v, i, t); cara = f.ya ? (f.k === 0 ? "happy" : eru < 1 ? "ouch" : "cat") : "blink"; anim = f.ya && f.k === 0 ? "cheer" : "idle"; if (eru < 1) { y += Math.sin(PI * eru) * 0.18; } }
    g.inclina += ((roba ? 0.17 : mastica ? 0.09 : 0) - g.inclina) * Math.min(1, dt * 14); const tiembla = arde && !calm ? Math.sin(ms / 14 + i) * 0.03 : 0; const cara0 = v.phase === "fin" && q.propio ? q.ry * (1 - suave((t - v.at - 150) / 450)) : q.ry; g.root.position.set(q.x + tiembla, y, q.z); g.root.rotation.set(0, cara0, 0); g.root.rotateX(g.inclina + rx); g.root.scale.setScalar(TALLA * q.s); g.anima(anim); g.cara(cara); g.update(dt);
    // Con la izquierda come
    const c = come(g, ms); if (!arde && v.phase !== "fin") { turn(g, "upperL", X, -0.62 - c * 0.75); turn(g, "upperL", Y, -0.1 - c * 0.5); turn(g, "foreL", X, -0.5 - c * 1.05); turn(g, "head", X, (own ? 0.05 : -0.3) + c * 0.3); } if (v.phase === "fin") { for (const [b, s] of [["upperL", 1], ["upperR", -1]]) { turn(g, b, X, -0.45); turn(g, b, Z, -0.2 * s); } }
    // La panza crece con lo que lleva comido
    const metaR = p.score ? 0.27 + 0.33 * Math.min(1.3, p.score / 170) ** 0.62 : 0.2; g.panzaR += (metaR - g.panzaR) * Math.min(1, dt * 9); const r = g.panzaR * (1 + (eru < 1 ? Math.sin(eru * PI * 3) * 0.12 * (1 - eru) : 0) + c * 0.03), s = g.panza; g.bones.spine.getWorldPosition(a1); g.root.updateMatrixWorld(true); g.root.worldToLocal(a1); s.position.set(a1.x, Math.max(0.36 + r * 0.55, a1.y + 0.02), a1.z + 0.1 + r * 0.16); g.piel.scale.set(r * 1.08, r * 0.96, r); g.raya.scale.set(r * 1.08 + 0.03, r * 0.96 + 0.03, r + 0.03); g.ombligo.position.set(0, -r * 0.28, r * 0.965); g.ombligo.rotation.x = 0.3; g.ombligo.scale.setScalar(0.6 + r); g.piel.material.color.set("#fffdf9").lerp(rojo, arde ? 0.5 : 0);
    brazo(g, i, v, t, ms, dt); if (arde && ms - g.cae > 500) { const d = V(0, 0.02, 1).applyQuaternion(g.root.quaternion); d.y = 0.1; mundo.lumbre(boca(g), d.normalize(), dt, own ? 0.8 : 1); }
    if (duele && Math.random() < dt * 5) mundo.dibujo("baba", cabeza(g, 1.4).add(V(azar(0.5), 0, 0.2)), { de: 0.16, a: 0.2, vida: 0.6, v: V(azar(1.2), 1.4, 0.3), cae: 6, giro: 0 });
  });
}

// ---------- La comida, el chile y la carne ----------
function cosas(v, t, ms) {
  const c = REGLAS.NIVEL[v.level], jugando = v.phase === "play", de = V(L.sanji.x, L.sanji.y + 1.5, L.sanji.z + 0.8); v.players.forEach((p, i) => {
    const pl = L.sitios[i].plato, g = guys[i], alza = clamp((ms - g.sirvio) / 260), brinca = clamp((ms - g.brinca) / 260), tapa = jugando ? (p.in ? suave((p.tapa - t) / 300) : 1) : 0; mundo.plato(i, pl, color(i), tapa); if (tapa < 0.9) mundo.servido(pl, p.plato, i, brinca < 1 ? Math.sin(PI * brinca) * 0.22 : 0, alza < 1 ? p.plato.map((_, k) => (k >= p.plato.length - c.pone ? alza : 1)) : null);
    const falta = v.sirve - t; if (jugando && falta > 0 && falta < REGLAS.VUELO + 160) { const n = montadas(p.plato); for (let k = 0; k < c.pone && p.plato.length + k < REGLAS.TOPE; k++) { const e = clamp(1 - (falta - (c.pone - 1 - k) * 0 - k * 10) / (REGLAS.VUELO - k * 45)); if (e <= 0 || e >= 1) continue; const a = (k / c.pone) * 6.28 + i; a1.set(pl.x + Math.cos(a) * 0.25 * pl.s, ALTO + cima(n) * pl.s, pl.z + Math.sin(a) * 0.25 * pl.s); a2.copy(de).lerp(a1, e); mundo.pieza(tipoDe(Math.min(11, n + k), i), a2.x, a2.y + Math.sin(PI * e) * (1.5 + k * 0.18), a2.z, 0.9 * pl.s ** e, e * 9 + k, e * 7); } }
  });
  for (const q of jugando ? v.carnes : []) { const pl = L.sitios[q.j].plato, e = clamp((t - q.a) / (q.at - q.a)); a1.set(pl.x, ALTO + cima(montadas(v.players[q.j].plato)) * pl.s, pl.z); a2.copy(de).lerp(a1, e); mundo.pieza("carne", a2.x, a2.y + Math.sin(PI * e) * 2.3, a2.z, (0.75 + 0.4 * e) * pl.s ** e, e * 6, e * 12); if (al(`v${q.id}`, t - q.a, 0)) audio.efecto("viene"); mundo.onda && Math.random() < 0.1 && mundo.onda(platoAt(q.j, 0.1), { r: 0.95 * pl.s, color: "#ffd23a", vida: 0.35 }); }
  vuelos = vuelos.filter((q) => { const k = (ms - q.t) / q.dura; if (k >= 1) return false; boca(q.g, a1); a2.copy(q.de).lerp(a1, k); mundo.pieza(q.tipo, a2.x, a2.y + Math.sin(PI * k) * 0.25, a2.z, q.s * (1 - k * 0.45) * q.g.sit.s ** 0.7, k * 5, k * 4); return true; });
  // El chile en la mesa
  const enMesa = jugando && v.chile.i < 0 && t >= v.chile.t; if (enMesa) { const k = clamp((t - v.chile.t) / 260), b = mundo.chile; b.visible = true; b.rotation.set(0, 0, 0); b.position.set(L.chile.x, ALTO + (1 - k * k) * 1.6, L.chile.z); b.scale.setScalar(L.ancho ? 1 : 1.12); } else if (!jugando || v.chile.i < 0 || !guys[v.chile.i].mano.root.visible) mundo.chile.visible = false;
  const yo = propio(), puede = enMesa && yo >= 0 && u === null && REGLAS.puedeTomar(v, yo, t); mundo.halo.visible = puede; if (puede) { mundo.halo.position.set(L.chile.x, ALTO + 0.02, L.chile.z); mundo.halo.scale.setScalar(0.42 + Math.sin(ms / 140) * 0.05); }
  mundo.ponRey(v.rey && v.phase === "play" ? v.rey.v / v.rey.de : null, v.rey ? (1 - clamp((t - v.rey.a) / 430) ** 2) * 7 : 0);
}

// ---------- Sanji ----------
function cocinero(v, t, ms, dt) {
  const g = sanji, S = 1.12, hay = v && u === null && v.phase === "play", m = hay ? v.mira : null, vigila = hay && REGLAS.NIVEL[v.level].mira > 0, avisa = Boolean(m) && t >= m.a && t < m.de, ve = Boolean(m) && !m.finta && t >= m.de && t < m.u, burla = Boolean(m) && m.finta && t >= m.de && t < m.de + 1100, avienta = hay && v.sirve - t < 520 && v.sirve - t > -120; let anim = "idle", cara = "open", giro = vigila && !ve && !burla ? PI : Math.sin(ms / 1500) * 0.25, y = 0; const arriba = V(L.sanji.x, L.sanji.y + 2.25 * S, L.sanji.z);
  if (u !== null) { const e = u - E.sanji; giro = e < 0 ? PI : e < 500 ? PI * (1 - brinco(e / 500)) : 0; if (e > 850 && u < E.muestra) { anim = "cheer"; cara = "happy"; globo("s", T("¡A comer, que se enfría!", "Dinner's ready! Dig in!"), arriba, "grande"); } if (u >= E.muestra) { giro = 0; anim = "wave"; } }
  else if (ended || v?.phase === "fin") { giro = 0; anim = "cheer"; cara = "happy"; }
  else if (ve) { giro = 0; cara = "cat"; anim = "stand"; globo("ve", T("¡EN MI MESA NO SE ROBA!", "NO STEALING AT MY TABLE!"), arriba, "grande rojo"); if (Math.random() < dt * 5) mundo.dibujo("furia", cabeza(g, 1.7).add(V(0.7, 0.1, 0.5)), { de: 0.4, a: 0.7, vida: 0.4, giro: 0 }); }
  else if (burla) { giro = 0; cara = "happy"; anim = "wave"; globo("bu", T("¿Quién quiere más?", "Who wants seconds?"), arriba, "grande"); }
  else if (avisa) { giro = PI + Math.sin(ms / 45) * 0.16; anim = "stand"; globo("av", "¿…?", arriba, "grande"); }
  else if (avienta) { anim = "cheer"; cara = "happy"; y = Math.sin(clamp((520 - (v.sirve - t)) / 400) * PI) * 0.18; }
  if (m && al(`av${m.id}`, t - m.a, 0)) audio.efecto("sanji"); if (ve && al(`ve${m.id}`, t - m.de, 0)) { audio.efecto("ojo"); shake = Math.max(shake, 0.5); } mundo.apaga(ve ? 1 : avisa ? 0.35 : 0);
  let d = giro - g.gira; g.gira += d * Math.min(1, dt * (ve || burla ? 18 : 8)); g.root.position.set(L.sanji.x, L.sanji.y + y, L.sanji.z); g.root.rotation.set(0, g.gira, 0); g.root.scale.setScalar(S); g.anima(anim); g.cara(cara); g.update(dt);
}

// ---------- El final: uno por uno ----------
const FIN0 = 700, finDe = (v, i, t) => { const o = REGLAS.orden(v), k = o.findIndex((q) => q.seat === i), n = o.length, paso = Math.min(620, 2700 / Math.max(1, n - 1)), at = k === 0 ? FIN0 + paso * (n - 1) + 450 : FIN0 + paso * (n - 1 - k); return { k, at, ya: t - v.at >= at }; };

// ---------- Se sacrifica alguien: todos juntos y de frente; al acabar, cada quien a su lugar ----------
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.escena(false); view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (REGLAS.vivo(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0, fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length; if (nueva) { junta = s.t0; corte(); view = null; quiere = 0; mundo.limpia(); $("pops").replaceChildren(); }
  mundo.escena(true); rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i), f = Math.floor(n / fila), en = f ? rivales.length - fila : fila; guarda(g); g.bones.upperR.scale.setScalar(1); g.root.visible = true; if (nueva) { g.root.scale.setScalar(TALLA); g.root.position.set(n < 0 ? 0 : ((n % fila) - (en - 1) / 2) * 1.75, 0, n < 0 ? 3.5 : -f * 1.7); g.root.rotation.set(0, 0, 0); g.piel.material.color.set("#fffdf9"); } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.update(dt); } });
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V(), encuadres = new Map();
/** La mesa completa con toda su gente, en lo que queda libre de pantalla: se calcula una vez por tamaño. */
function mesa(free) {
  const W = innerWidth, H = innerHeight, key = `${W}x${H}|${free.top}|${free.bottom}|${L.yo}|${L.n}`; if (encuadres.has(key)) return encuadres.get(key);
  const wide = W >= H, tilt = wide ? (H < 480 ? 0.66 : 0.62) : 0.76, dist = 19, puntos = [], c = { x: 0, y: 0.6, z: 0, w: 7, h: 7, tilt, dist, yaw: 0 }; for (const q of L.sitios) { const s = q.s; if (q.propio) { puntos.push(V(q.x, ALTO, q.plato.z + 0.66 * q.plato.s), V(q.x, BANCO + (wide ? 1.35 : 0.75) * TALLA * s, q.z)); continue; } puntos.push(V(q.x - 0.62 * s, BANCO + 1.6 * TALLA * s, q.z), V(q.x + 0.62 * s, BANCO + 1.6 * TALLA * s, q.z), V(q.x, BANCO + (q.z > 0 ? 0.5 : 1.95) * TALLA * s, q.z), V(q.plato.x, ALTO, q.plato.z + 0.7 * s)); } puntos.push(V(0, L.sanji.y + (wide ? (H < 480 ? 1.6 : 2.15) : 1.9), L.sanji.z)); if (L.yo < 0) puntos.push(V(0, ALTO, L.B - 0.2));
  const fw = W - free.left - free.right, fh = H - free.top - free.bottom, p = V(); for (let k = 0; k < 14; k++) {
    stage.encuadre({ at: p.set(c.x, c.y, c.z), width: c.w, height: c.h, tilt, dist }, free); camera.updateMatrixWorld(); camera.updateProjectionMatrix(); const s = puntos.map(project), xs = s.map((q) => q[0]), ys = s.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), porPx = Math.max(c.h, (c.w * fh) / fw) / fh, f = Math.max((x1 - x0) / fw, (y1 - y0) / fh);
    const dx = ((x0 + x1) / 2 - (free.left + fw / 2)) * porPx, dy = -((y0 + y1) / 2 - (free.top + fh / 2)) * porPx; c.x += dx; c.y += dy * Math.cos(tilt); c.z -= dy * Math.sin(tilt); c.w *= f; c.h *= f; if (Math.abs(f - 1) < 0.002 && Math.abs(dx) + Math.abs(dy) < 0.01) break;
  }
  encuadres.set(key, c); return c;
}
function toma(v, free) {
  if (ended) return { x: 0, y: 1.75, z: 0, w: room.seats.length > 5 ? 7.4 : 5.9, h: room.seats.length > 3 ? 4.7 : 4.1, tilt: 0.1, yaw: 0, dist: 13, e: 9 };
  const f = v && sacri.foco(); if (f) { const n = room.seats.length; return { x: 0, y: f.de === "b" ? 2.4 : 1.4, z: 0.6, w: Math.max(5.4, Math.min(4, Math.ceil(n / 2) + 1) * 1.75 + 1), h: f.de === "b" ? 5.6 : 4.4, tilt: 0.16, yaw: 0, dist: 14, e: 6 }; }
  return { ...mesa(free), e: 6 };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra) return null; const libre = entra.libre, alto = innerHeight > innerWidth;
  if (u < E.sanji) { const q = calm ? 0.7 : paso(u, 0, E.sanji); return { x: 1.5 - q * 1.5, y: 1.5, z: -L.B * 0.3, w: (alto ? 9.5 : 13) - q * 2.4, h: (alto ? 13 : 7.6) - q * 1.6, tilt: 0.3 + q * 0.12, yaw: 0.42 - q * 0.42, dist: 20 - q * 2, ...libre }; }
  const q = calm ? 0.6 : paso(u, E.sanji, E.muestra); return { x: 0, y: L.sanji.y + (alto ? 0.75 : 0.95), z: L.sanji.z, w: 5.2 - q * 0.6, h: (alto ? 5.6 : 3.9) - q * 0.4, tilt: 0.44, yaw: calm ? 0 : -0.24 + q * 0.3, dist: 10, ...libre };
}
let topeS = 0; const ponSacri = (y) => { if (Math.abs(y - topeS) > 1) { topeS = y; document.documentElement.style.setProperty("--sacri-top", `calc(${Math.round(y) + 8}px - var(--sat,env(safe-area-inset-top)))`); document.documentElement.style.setProperty("--sacri-top-bajo", `calc(${Math.round(y) + 4}px - var(--sat,env(safe-area-inset-top)))`); } };
let barra = 0;
function frameCamera(dt, v) {
  const Wp = innerWidth, Hp = innerHeight, wide = Wp >= Hp, pnl = $("panel").hidden ? null : $("panel").getBoundingClientRect(), mute = $("mute").getBoundingClientRect(); if (u === null || u > E.muestra) { const s = $("reloj").hidden ? mute.bottom : $("reloj").getBoundingClientRect().bottom; if (s > 0) barra = Math.round(s); } ponSacri(Math.max(mute.bottom, barra));
  const free = { top: ended ? (guys.length > 5 ? 44 : 30) : Math.max(OBS ? 62 : 56, barra) + (wide ? 2 : 58), bottom: pnl && !wide ? Hp - pnl.top + 50 : ended ? 60 : 0, left: 4, right: wide && pnl ? Wp - pnl.left + 14 : 4 };
  const goal = { ...free, ...toma(v, free) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view || (u !== null && u - E.muestra < 60)) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? 60 : e) * dt); for (const [key, val] of Object.entries(goal)) view[key] = view[key] == null ? val : view[key] + (val - view[key]) * q; }
  shake = Math.max(0, shake - dt * 2.6); const q = calm ? 0 : Math.min(1, shake * shake) * 0.12, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, tilt: view.tilt, dist: view.dist }, view);
  if (view.yaw) { camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); } camera.updateMatrixWorld(); etiquetas(v, Wp, Hp); pintaGlobos();
}
/** Los nombres: arriba de cada quien; el tuyo, abajo. Nunca uno encima de otro ni detrás de lo de arriba. */
function etiquetas(v, W, H) {
  const puestos = [], cine = u !== null && u < E.muestra, arriba = ended ? [] : [$("reloj"), $("say"), $("mute")].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect()), top = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i], own = i === me(); g.hidden = cine || !w.root.visible; if (g.hidden) return; const a = g.offsetWidth, h = g.offsetHeight; if (ended && w.podio && g.classList.contains("mini")) { /* los de atrás llevan su nombre ARRIBA de la cabeza: a los pies les caía en la cara a los de adelante */ const [x, y] = project(cabeza(w, 1.98, a1).setY(w.podio.y + 1.98 * TALLA)), q = enPodio(g, x, y - h); if (q) lista.push({ g, x: q[0], y: q[1], w: a, h, atras: true, orden: 2 + Math.abs(x - W / 2) / 1e4 }); return; }
    if (ended && w.podio) { const [x, y] = project(a1.copy(w.podio).add(V(0, 0, 0.5))), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1], w: a, h, orden: 0 }); return; }
    if (sacri.activo()) { const [x, y] = project(cabeza(w, 1.95, a1)); lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: y - h, w: a, h, orden: 1 }); return; }
    if (own) { lista.push({ g, x: project(a1.set(w.sit.x, ALTO, w.sit.z))[0], y: H - h - (W < H ? 18 : 6), w: a, h, orden: 0 }); return; }
    const [x, y] = project(a1.set(w.sit.x, BANCO + 1.86 * TALLA * w.sit.s, w.sit.z)); lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: y - h, w: a, h, orden: 1 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => { const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); for (let n = 0; n < 5; n++) { const o = choca(); if (!o) break; q.y = ended && !q.atras && o.y < q.y ? o.y + o.h + 3 : o.y - q.h - 3; } const t = top(q.x, q.w); if (!ended && q.y < t) q.y = t; puestos.push(q); q.g.x = q.x; q.g.y = q.y; q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`); });
  // La mano que viene a tu plato
  const yo = propio(); let dicho = pinchadas > 2; [...$("altos").children].forEach((e, j) => { if (!e.classList.contains("alto")) return; const on = Boolean(v) && yo >= 0 && u === null && v.phase === "play" && !paused() && !ended && real() >= v.wait && j < guys.length && REGLAS.pinchable(v, yo, j, pintado) && REGLAS.vivo(v.players[yo]); e.hidden = !on; if (!on) return; const [x, y] = project(guys[j].manoAt); e.style.setProperty("--at", `translate(${clamp(x, 34, W - 34)}px,${y}px)`); pon(e.lastChild, dicho ? "" : T("¡Tócala!", "Tap it!")); dicho = true; });
  // Te enchilaron o te duele la mano
  const p = v?.players[yo], va = p && v.phase === "play" && u === null && !paused() && !ended && REGLAS.vivo(p), arde = va && REGLAS.enchilado(p, pintado), duele = va && !arde && REGLAS.adolorido(p, pintado), e = $("estado"); $("arde").classList.toggle("si", Boolean(arde)); e.hidden = !arde && !duele; e.className = arde ? "arde" : ""; if (!e.hidden) { pon(e.firstChild, arde ? T("¡Echas lumbre!", "You're breathing fire!") : T("Te duele la mano", "Your hand hurts")); e.lastChild.style.setProperty("--k", arde ? clamp((p.fue - pintado) / REGLAS.LUMBRE) : clamp((p.dol - pintado) / REGLAS.DUELE)); const q = miPlato(); e.style.setProperty("--at", `translate(${q.x}px,${q.y - q.ry - 12}px) translate(-50%,-100%)`); }
}
let pinchadas = 0;

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** Los bocados de cada quien: al terminar son EXACTAMENTE el resultado. En los últimos segundos solo ves los tuyos: se descubren al final, uno por uno. */
function marcador(v, t) {
  if (!v || ended || (u !== null && u < E.muestra)) return; const tapa = v.phase === "play" && u === null && !ensayo && REGLAS.rey(v, t), top = Math.max(...v.players.map((p) => p.score)), van = v.players.flatMap((p, i) => (p.score === top ? [i] : [])), yo = propio(), chile = yo >= 0 && u === null && v.phase === "play" && REGLAS.conChile(v, yo) && !v.players[yo].b;
  v.players.forEach((p, i) => { const g = tags[i], n = g.children[1], fin = v.phase === "fin" ? finDe(v, i, t) : null, oculto = (tapa && i !== yo) || (fin && !fin.ya && i !== yo), txt = ensayo && i !== yo ? "" : oculto ? "?" : String(p.score), antes = Number(n.dataset.n ?? 0); if (n.textContent !== txt) { pon(n, txt); if (!oculto) { n.dataset.n = p.score; n.className = ""; if (p.score !== antes || fin) { void n.offsetWidth; n.className = "sube"; } } } g.classList.toggle("va", fin ? fin.ya && fin.k === 0 : !tapa && !ensayo && top > 0 && van.length === 1 && van[0] === i && t - v.at > 4000); g.classList.toggle("fuego", chile && i !== yo && REGLAS.puedeEnchilar(v, yo, i, t)); });
}
function script(v, t) {
  marcador(v, t); const r = $("reloj"), corriendo = v?.phase === "play" && !ended && u === null && !ensayo && !sacri.activo(), yo = propio(), own = v?.players[yo], e = v ? t - v.at : 0, left = v ? Math.ceil((v.until - t) / 1000) : 0; r.hidden = !corriendo; if (corriendo) { pon(r, String(Math.max(0, left))); r.classList.toggle("ya", left <= 10); }
  $("teclas").hidden = !(corriendo && yo >= 0 && e < 12000); if (!v || ended || ensayo) return; const de = T("Gana quien coma más", "Whoever eats the most wins"); if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  if (v.phase === "intro") { const m = u - E.muestra; if (m < 0) return say(""); const k = m < M.roba - 100 ? 0 : m < M.viene - 100 ? 1 : m < M.chile - 100 ? 2 : m < M.fin ? 3 : 4; return say([T("Toca tu plato y come", "Tap your plate to eat"), T("Toca a otro y róbale", "Tap someone to steal their food"), T("¿Viene una mano? ¡Tócala!", "A hand's coming? Tap it!"), T("El chile es pura maldad", "The chili is pure evil"), de][k], [T("Cada bocado cuenta", "Every bite counts"), T("Tu brazo es de goma", "Your arm is made of rubber"), T("Le clavas el tenedor y suelta tu comida", "Fork it and they drop your food"), T("No te da nada: solo lo deja echando lumbre", "It gives you nothing: they just breathe fire"), T("60 segundos", "60 seconds")][k]); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), de); }
    if (al("ya", e, 0, 1200)) { big(T("¡A comer!", "Dig in!"), 1); audio.efecto("ya"); } const final = REGLAS.rey(v, t); audio.ponte(final ? "rey" : "mesa"); audio.apura(clamp(e / (REGLAS.DURA - REGLAS.FINAL))); if (!suena.has("vol")) { suena.add("vol"); audio.volumen(0.3); }
    if (left <= 5 && left > 0 && left !== relojes) { relojes = left; audio.efecto("tic", left <= 3 ? 2 : 1); }
    const m = v.mira; if (m && t >= m.a && t < (m.finta ? m.de : m.u)) return say(t < m.de ? T("¡Sanji va a voltear!", "Sanji's turning around!") : T("¡Sanji está viendo!", "Sanji's watching!"), t < m.de ? T("Mete la mano", "Pull your hand back") : T("Si robas, te patea", "Steal now and he'll kick you"), "ojo");
    if (own && !own.in) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), T("Regresas en unos segundos", "You're back in a few seconds"));
    if (final) return say(v.rey?.v > 0 ? T("¡Es de todos! Jálale", "It's for everyone! Grab it") : T("¡Lo que queda, rápido!", "Eat what's left!"), v.rey?.v > 0 ? T("Cada jalón +2 bocados", "Each grab +2 bites") : "");
    if (!own) { const h = ultimo && t - ultimo.t < 2400 ? ultimo : null, van = REGLAS.orden(v)[0]; return h ? say(h.h === "pincha" ? T(`${arroba(h.i)} pinchó a ${arroba(h.j)}`, `${arroba(h.i)} forked ${arroba(h.j)}`) : h.h === "lumbre" ? T(`${arroba(h.i)} enchiló a ${arroba(h.j)}`, `${arroba(h.i)} set ${arroba(h.j)} on fire`) : h.h === "carne" ? T(`¡Carne para ${arroba(h.i)}!`, `Meat for ${arroba(h.i)}!`) : T(`Sanji pateó a ${arroba(h.i)}`, `Sanji kicked ${arroba(h.i)}`), de) : say(e > 5000 && van.score ? T(`Va ganando ${arroba(van.seat)}`, `${arroba(van.seat)} is winning`) : T("La mesa de Luffy", "Luffy's Table"), de); }
    if (REGLAS.conChile(v, yo)) return say(T("¿A quién enchilas?", "Who gets the chili?"), T("Tócalo", "Tap them")); if (REGLAS.enchilado(own, t)) return say(T("¡Agua, agua!", "Water, water!"), T("Ahorita se te pasa", "It'll pass in a moment"));
    if (e < 5500) return say(T("Toca tu plato para comer", "Tap your plate to eat"), de); if (e < 12000 && !own.robo) return say(T("Toca a otro para robarle", "Tap someone to steal"), de); if (!own.pins && own.perdio) return say(T("Toca la mano que viene por tu comida", "Tap the hand that comes for your food"), de); return say(de, T("Roba, defiéndete… o echa chile", "Steal, defend… or use the chili"));
  }
  if (v.phase === "fin") {
    const o = REGLAS.orden(v); if (al("f", e, 0)) { audio.ponte("nada"); audio.efecto("fin"); big(T("¡Tiempo!", "Time!"), 1.1); } o.forEach((q, k) => { const f = finDe(v, q.seat, t); if (!al(`e${q.seat}`, e, f.at)) return; const g = guys[q.seat]; g.eructa = performance.now(); if (k === 0) { audio.efecto("eructo", 1); setTimeout(() => audio.efecto("gana"), 500); big(q.seat === yo ? T("¡Ganaste!", "You won!") : `¡${arroba(q.seat)}!`, 1.9); shake = 0.9; for (let j = 0; j < 4; j++) setTimeout(() => brillos(cabeza(g), 22, CONFETI, { up: 5, spread: 3, size: 0.36, life: 1.3 }), j * 330); } else audio.efecto("eructo", 0.15 + 0.6 * (1 - k / o.length)); const b = boca(g), d = V(0, 0, 1).applyQuaternion(g.root.quaternion); for (let j = 0; j < 5; j++) mundo.dibujo("vapor", b, { de: 0.2, a: 0.75, vida: 0.8, v: d.clone().multiplyScalar(1 + j * 0.4).add(V(azar(0.3), 0.3, 0)), color: "#d8f0b0", alpha: 0.8 }); pop(k ? "¡Buurp!" : "¡BUUUUURP!", boca(g).add(V(0, -0.35, 0.3)), k ? "" : "oro"); });
    const g = finDe(v, o[0].seat, t); return say(g.ya ? T(`${o[0].seat === yo ? "Comiste" : `${arroba(o[0].seat)} comió`} ${o[0].score} bocados`, `${o[0].seat === yo ? "You" : arroba(o[0].seat)} ate ${o[0].score} bites`) : T("¿Quién comió más?", "Who ate the most?"), "");
  }
}
/** Antes de empezar, si solo se mira: la mesa ya servida y todos esperando. */
let puesta = null; const servida = () => { if (puesta?.players.length !== guys.length) { puesta = REGLAS.create(guys.length, 1, 1000 - REGLAS.INTRO, {}); REGLAS.advance(puesta, 1000); } return puesta; };
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !L) return; sienta(); ensaya();
  let t = reloj(base, now()), v = base ? cuenta(t) : null; if (playing() && !v) return; pintado = t; if (v) { juega(v, t); if (!eco) v = cuenta(t); }
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 ? guion(m) : null; script(mv ? { ...v, players: mv.players } : v, t); reune(room.pausedAt ? 0 : dt);
  if (ended) { mundo.nueva(); guys.forEach((g) => { g.bones.upperR?.scale.setScalar(1); g.update(dt); panzaFinal(g); }); mundo.lista(); } else if (v && !paused()) { const w = mv ?? v, h = mv ? 1000 + m : t; mundo.nueva(); novedades(w, h, mv ? "m" : ""); gente(w, h, ms, dt, Boolean(mv)); cosas(w, h, ms); mundo.lista(); } else if (!v) { const q = servida(); mundo.nueva(); gente(q, q.at + 10, ms, dt, true); cosas(q, q.at + 10, ms); mundo.lista(); }
  cocinero(v, t, ms, dt * (room.pausedAt ? 0.3 : 1)); frameCamera(dt, v); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}
/** En el podio la panza sigue el cuerpo. */
function panzaFinal(g) { const p = room.view?.players[g.i]; if (!p) return; const r = p.score ? 0.27 + 0.33 * Math.min(1.3, p.score / 170) ** 0.62 : 0.2; g.root.updateMatrixWorld(true); g.bones.spine.getWorldPosition(a1); g.root.worldToLocal(a1); g.panza.position.set(a1.x, Math.max(0.36 + r * 0.55, a1.y + 0.02), a1.z + 0.1 + r * 0.16); g.piel.scale.set(r * 1.08, r * 0.96, r); g.raya.scale.set(r * 1.08 + 0.03, r * 0.96 + 0.03, r + 0.03); g.ombligo.position.set(0, -r * 0.28, r * 0.965); }

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se sube a la tarjeta de video mientras carga: así nada se traba a media partida. */
const calienta = async () => { await stage.calienta(crew, [sanji, ...guys], mundo.dibujos); view = null; };

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(","), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5].slice(0, names.length), prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return false; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); return true; }; globalThis.__s = s;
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
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); await document.fonts?.load('60px "Lilita One"').catch(() => {}); mundo = crearMundo(stage, COLORES); sanji = c.crear({ color: "#2f7fe0", ropa: TRAJES.sanji.ropa }); sanji.gira = 0; scene.add(sanji.root); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, get guys() { return guys; }, get L() { return L; }, stage, project, toca, R, hora: () => pintado, get mundo() { return mundo; }, get sanji() { return sanji; }, get view() { return view; }, set view(x) { view = x; }, get mios() { return mios; }, dichos, set ritmo(k) { hora(); ritmo = k; } };
