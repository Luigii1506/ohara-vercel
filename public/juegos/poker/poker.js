// «Póker en el Gran Tesoro»: dibujo, control y sonido. Las reglas (las mismas de la sala) están en poker-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&yo=2][&lag=160][&bucle=1][&ya=1][&espera=1][&e=50][&dura=15][&vistas=0][&a=@uno,@dos]   en este aparato, sin guardar nada, contra las computadoras
// Aquí no se decide nada: todo sale de lo que manda la sala y de la hora (`paso` y cuánto lleva). Las cartas de los demás NO llegan hasta que se enseñan; solo a OBS le llegan las de todos (`v.todas`).
import * as THREE from "three";
import * as R from "./poker-reglas.js";
import * as audio from "./poker-audio.js";
import { categoria, chances, claves, dice, evalua, tienes } from "./poker-manos.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { noCargo } from "../motor/carga.js";
import { crearBots } from "./poker-bot.js";
import { acomoda, ALTO, BANCO, crearMundo, imagen } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle") || (DEMO && HASH.has("ver")), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es), LANG = EN ? "en" : "es";
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, copia = (x) => JSON.parse(JSON.stringify(x));
const CONFETI = ["#ffc53a", "#fff1b8", "#5fc4ff", "#6cc24a", "#ffffff"];
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos, grad } = stage, TALLA = 0.9;
let mundo, crew, tesoro, guys = [], tags = [], aps = [], manos = [], podio = [], L = null, shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a1 = V(), a2 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false, visto = 0, base = null, pintado = 0;
/** `enviado` = ya mandé mi jugada y la sala no me contesta · `previa` = lo que dejé escogido antes de mi turno · `subo` = a cuánto voy a subir (null = la barra está cerrada). */
let enviado = null, previa = null, subo = null;
const now = () => real(), paused = () => Boolean(room?.pausedAt), me = () => (MIRA ? -1 : (room?.me ?? -1)), playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "", ancha = () => innerWidth >= innerHeight;
const num = (n) => n.toLocaleString("es-MX"), D = (n, v = base) => (v?.entrada ? `฿${num(n)}` : num(n)); // con Berries de verdad lleva su signo
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); if (suena.size > 2500) suena.clear(); return vivo && e - ms < tarde; };
const lleva = (v, t) => Math.max(0, t - v.desde), dura = (v) => v.sig - v.desde;

// ---------- La mesa y la gente ----------
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root); $("tags").replaceChildren(); $("aps").replaceChildren(); guys = []; tags = []; aps = []; manos = [];
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i), g = Object.assign(crew.crear({ color: c, ropa: TRAJES.gala.ropa, traje: s.traje }), { i, sit: null, oro: null, flip: 0, ap: { de: 0, a: 0, t: 0 }, tira: null, mano: 0, echado: 0 }); g.root.visible = false; scene.add(g.root); g.lista.then(() => (g.oro = mundo.dora(g))); guys.push(g);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, el("u"), nombre(own ? T("TÚ", "YOU") : s.name), el("em"), el("i", { hidden: true })); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t); const a = el("div", { className: "ap", hidden: true }); $("aps").append(a); aps.push(a); if (me() < 0) { const m = el("div", { className: "mano", hidden: true }, el("b"), el("span")); $("aps").append(m); manos.push(m); }
  }); $("tags").className = guys.length > 6 ? "muchos" : ""; $("aps").className = $("tags").className; if (me() >= 0) $("saldo").style.setProperty("--c", color(me())); $("saldo").firstChild.textContent = T("TÚ", "YOU"); L = null; sienta();
}
let bajo = 210; /** Lo que queda de pantalla para la mesa: sin el letrero de arriba, los nombres ni tus cartas. */
function libre() { const top = (innerHeight < 480 ? 44 + 34 : 64 + 48) + (parseFloat(getComputedStyle($("top")).marginTop) || 8) - 8, b = $("abajo"); if (!b.hidden && $("subir").hidden && b.offsetHeight > 60) bajo = b.offsetHeight; const bottom = me() >= 0 && !ended ? (ancha() ? Math.round(bajo * (innerHeight < 480 ? 0.8 : 0.86)) : bajo + 4) : 10; return { top: Math.min(top, innerHeight * 0.3), bottom, left: 6, right: 6 }; }
/** Cada quien a su lugar: la mesa toma la forma de la pantalla. */
function sienta() {
  if (!guys.length) return; const f = libre(), w = innerWidth - 12, h = innerHeight - f.top - f.bottom, key = `${guys.length}|${ancha()}|${Math.round(w / 30)}|${Math.round(h / 45)}`; if (L && L.key === key) return; L = acomoda(guys.length, me(), ancha(), { w, h }); L.key = key; mundo.ponMesa(L); view = null;
  guys.forEach((g, i) => { g.sit = L.sitios[i]; g.root.position.set(g.sit.x, BANCO, g.sit.z); g.root.rotation.set(0, g.sit.ry, 0); g.root.scale.setScalar(TALLA * g.sit.s); }); tesoro.root.position.copy(L.tesoro); tesoro.root.scale.setScalar(1.02);
}

// ---------- Textos ----------
let said = ""; function say(text, small = "", clase = "", c = "") { const k = text + small + clase + c; if (k === said) return; said = k; $("say").style.setProperty("--c", c || "transparent"); $("say").hidden = !text; $("say").className = clase; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; }, pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
function pop(text, at, clase = "") { const [x, y] = project(at), p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${clamp(x, w, innerWidth - w)}px`); p.style.setProperty("--y", `${Math.max(90, y)}px`); p.addEventListener("animationend", () => p.remove()); }
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at, clase });
function pintaGlobos() {
  const usados = new Set(), techo = $("say").hidden ? 50 : $("say").getBoundingClientRect().bottom + 2; for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = Array.isArray(at) ? at : project(at), w = g.offsetWidth / 2 + 5, h = g.offsetHeight; g.style.setProperty("--at", `translate(${clamp(x, w, innerWidth - w)}px,${Math.max(techo + h, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const entradaDe = () => room.view?.entrada ?? room.stakes?.entrada ?? 0;

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [], E = entradaDe(), wins = prizes(room.stakes?.prizes), nota = (textContent) => el("div", { className: "premio", textContent });
  if (E) wins.push(nota(T(`Cada quien entra con ฿${num(E)}. Lo que tengas enfrente al final es tuyo.`, `Everyone buys in with ฿${num(E)}. Whatever's in front of you at the end is yours.`))); else if (b.length && !(OBS && wins.length)) wins.push(nota(`${b.map((n, i) => `${i + 1}.º +${n}`).join(" · ")} Berries`)); if (OBS) { wins.splice(1); wins.unshift(nota("Entra a oharatcg.com​/juegos")); }
  const ver = me() >= 0 && !room.error ? [nota(T("Te dan 2 cartas que solo tú ves y en la mesa salen 5. Gana la mejor mano de 5… o quien logre que los demás se retiren.", "You get 2 cards only you can see, and 5 come out on the table. The best 5-card hand wins… or whoever gets everyone else to fold.")), el("button", { className: "b oro", type: "button", textContent: T("Qué le gana a qué", "What beats what"), onclick: () => ayuda() })] : [];
  wait.replaceChildren(...wins, ...(room.error ? [nota(room.error)] : []), ...ver);
}

// ---------- Hojas: qué le gana a qué, y lo que se puede decir ----------
const N = { 2: 0, 3: 1, 4: 2, 5: 3, 6: 4, 7: 5, 8: 6, 9: 7, T: 8, J: 9, Q: 10, K: 11, A: 12 }, P = { s: 0, h: 1, d: 2, c: 3 }, carta = (s) => N[s[0]] * 4 + P[s[1]], cartas = (s) => s.split(" ").map(carta);
const MANOS = [[9, "Escalera real", "Royal flush", "Th Jh Qh Kh Ah", 5], [8, "Escalera de color", "Straight flush", "5d 6d 7d 8d 9d", 5], [7, "Póker", "Four of a kind", "Ks Kh Kd Kc 4s", 4], [6, "Full", "Full house", "Js Jh Jd 7c 7s", 5], [5, "Color", "Flush", "2c 5c 9c Jc Ac", 5], [4, "Escalera", "Straight", "4s 5h 6d 7c 8h", 5], [3, "Tercia", "Three of a kind", "8s 8h 8d Kc 3h", 3], [2, "Dos pares", "Two pair", "As Ah 9d 9c 5s", 4], [1, "Par", "Pair", "Qs Qh 7d 4c 2h", 2], [0, "Carta alta", "High card", "As Jh 8d 5c 3h", 1]];
let hoja = null; const cierra = () => { hoja?.remove(); hoja = null; }; function abre(...kids) { cierra(); hoja = el("div", { className: "hoja" }, el("div", {}, ...kids)); hoja.addEventListener("pointerdown", (e) => e.target === hoja && cierra()); document.body.append(hoja); }
function ayuda() {
  const v = base, i = me(), mias = v?.mias ?? [], mesa = v?.phase === "play" ? v.mesa.slice(0, mesaVista(v, pintado)) : [], tuya = i >= 0 && mias.length && mesa.length >= 3 ? categoria(evalua([...mias, ...mesa])) : -1;
  abre(el("h2", { textContent: T("Qué le gana a qué", "What beats what") }), el("p", { textContent: T("De la mejor a la peor. Siempre cuentan tus mejores 5 cartas, entre las 2 tuyas y las de la mesa.", "Best to worst. Only your best 5 cards count, from your 2 and the ones on the table.") }), el("div", { className: "manos" }, ...MANOS.map(([c, es, en, s, k], q) => el("div", { className: c === tuya ? "tuya" : "" }, el("em", { textContent: q + 1 }), el("b", { textContent: T(es, en) }), el("span", {}, ...cartas(s).map((x, j) => el("img", { src: imagen(x), alt: "", className: j < k ? "" : "no" })))))), el("button", { className: "b oro", type: "button", textContent: T("Listo", "Got it"), onclick: cierra }));
}
const FRASES = [[T("¡Ja, ja, ja!", "Ha ha ha!"), "happy", "dance"], [T("No te creo nada", "I don't buy it"), "cat", "idle"], [T("¡Bien jugado!", "Well played!"), "happy", "wave"], [T("¡Nooo!", "Nooo!"), "cry", "panic"], [T("Mmm… déjame pensar", "Hmm… let me think"), "blink", "idle"], [T("¡Hoy gano yo!", "Today I win!"), "stars", "cheer"]];
function charla() { abre(el("h2", { textContent: T("Di algo", "Say something") }), el("div", { className: "frases" }, ...FRASES.map(([t], k) => el("button", { type: "button", textContent: t, onclick: () => { cierra(); sala.jugada({ e: k }); } })))); }
$("ayuda").onclick = () => ayuda(); $("ayuda").setAttribute("aria-label", T("Qué le gana a qué", "What beats what")); $("charla").onclick = charla; $("charla").textContent = T("Decir algo", "Say something");

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const antesK = seats.key; seats(); if (vivo && antesK !== seats.key) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.") + (entradaDe() ? T(" Tus Berries regresan a tu cuenta.", " Your Berries go back to your account.") : "")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(1), 4, { size: 0.7 }); } }); $("espera").hidden = false; $("abajo").hidden = true; waiting(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); const nueva = !base || base.n !== m.view.n; base = m.view; if (nueva) { previa = null; subo = null; } if (enviado && enviado.k !== base.tn) enviado = null; if (seenPhase !== base.phase) { const antes = seenPhase; seenPhase = base.phase; phase(base, antes); }
}
/** Llegó solo lo que dijo alguien. */
function pedacito({ e }) { if (base?.players[e[0]]) base.players[e[0]].e = { g: e[1], t: e[2] }; }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.05 : 0.26); subo = null; cierra(); }
function phase(v, antes) {
  countdown = 9; tags.forEach((t) => t.classList.remove("out")); if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.28); } if (v.phase === "play") { mundo.limpia(); if (!antes) visto = v.hn; audio.ponte("mesa"); audio.volumen(0.24); }
  if (v.phase === "over") { ended = true; cierra(); setTimeout(podium, antes ? 300 : 0); }
}

// ---------- Lo que se ve a esa hora ----------
/** Cuándo sale y cuándo se voltea la carta `k` de las que van saliendo. Con las cartas ya boca arriba, se hace del rogar. */
function salida(v, k) { const c = v.calle === 1 ? 3 : 1, sale = k * 170; return [sale, v.abierta ? dura(v) - 900 + (c === 3 ? (k - 2) * 450 : 0) : sale + 270]; }
const nuevas = (v) => (v.paso === "calle" ? (v.calle === 1 ? 3 : 1) : 0);
/** Cuántas de la mesa ya se ven boca arriba. */
function mesaVista(v, t) { const c = nuevas(v), e = lleva(v, t); let n = v.mesa.length - c; for (let k = 0; k < c; k++) if (e >= salida(v, k)[1] + 130) n++; return n; }
/** Cada bote se entrega por turno: [empieza, llega]. */
const entrega = (b) => [650 + b * 900, 1250 + b * 900];
/** Lo que tiene enfrente, sin adelantar lo que todavía va volando. */
function tieneYa(v, i, t) { let m = v.players[i].m; if (v.phase === "play" && v.paso === "paga") { const e = lleva(v, t); v.botes.forEach((b, k) => { if (b.da[i] && e < entrega(k)[1]) m -= b.da[i]; }); } return m; }
/** Sus cartas, si aquí se pueden ver: las que ya enseñó, las mías o, en OBS, las de todos. */
const suyas = (v, i) => v.players[i].c ?? (v.todas?.[i]?.length ? v.todas[i] : null) ?? (i === me() && v.mias?.length ? v.mias : null);
let clavesK = "", clavesV = new Set(); /** Las cartas que arman la mano que gana el bote que se está entregando. */
function ganadoras(v, t) { if (v.phase !== "play" || v.paso !== "paga") return null; const b = cualBote(v, t), q = v.botes[b]; if (!q || q.solo) return null; const key = `${v.n}/${b}/${v.mesa}`; /* con la mesa: la mano de muestra también es la 1 */ if (key !== clavesK) { clavesK = key; clavesV = new Set(q.g.flatMap((i) => { const c = suyas(v, i); return c ? claves([...c, ...v.mesa]) : []; })); } return clavesV; }
const cualBote = (v, t) => Math.min(v.botes.length - 1, Math.max(0, Math.floor((lleva(v, t) - 200) / 900)));
let pctK = "", pctV = []; /** Viendo las de todos: qué tan fácil es que gane cada quien. Las de quien se retiró ya no pueden salir. */
function porcentajes(v, n) { const van = v.players.flatMap((p, i) => (R.juega(p) && suyas(v, i) ? [i] : [])); if (van.length < 2) return []; const key = `${v.n}/${n}/${van}`; if (key !== pctK) { pctK = key; const p = chances(van.map((i) => suyas(v, i)), v.mesa.slice(0, n), v.players.flatMap((p, i) => (p.f && suyas(v, i)) || []), v.n * 97 + 5); pctV = []; van.forEach((i, k) => (pctV[i] = p[k])); } return pctV; }

// ---------- La entrada ----------
/** Tomas: el casino con su letrero · Gild Tesoro · una mano de muestra completa, jugada con las reglas de verdad, y 3, 2, 1. */
const E = { tesoro: R.TOMAS.lugar, muestra: R.TOMAS.lugar + R.TOMAS.tesoro }, entra = crearEntrada(), PRISA = 1.5; let u = null, guionS = null;
/** Quién gana en la muestra (tú, o la primera persona) y contra quién. */
function actor(n) { const A = me() >= 0 ? me() : 0; return { A, B: (A + (n > 2 ? Math.ceil(n / 2) : 1)) % n }; }
function guion(m) {
  const n = room.seats.length, { A, B } = actor(n), key = `${n}${A}`; if (!guionS || guionS.key !== key || m < guionS.m - 300) {
    const otras = cartas("2c 7h 3s 8d 4h 9c 2d 6s 3h Ts 5s 6h"), s = R.create(n, 1, 1000 - R.INTRO, { level: 2, mazos: [] }); // el mazo ya acomodado: se reparte de una en una, empezando a la izquierda de quien reparte
    const x = R.create(n, 1, 1000 - R.INTRO, { level: 2, mazos: [] }); R.advance(x, 1000); const dd = x.d, mano = {}; mano[A] = cartas("Kh Kd"); mano[B] = cartas("As Js"); let o = 0; for (let i = 0; i < n; i++) if (!mano[i]) mano[i] = [otras[o++], otras[o++]]; const mazo = []; for (let r = 0; r < 2; r++) for (let q = 1; q <= n; q++) mazo.push(mano[(dd + q) % n][r]);
    const mesa = cartas("Kc Jh 4s Jd 9h"), usadas = new Set([...mazo, ...mesa]), resto = []; for (let c = 0; c < 52; c++) if (!usadas.has(c)) resto.push(c); s.mazos = [[...mazo, resto.pop(), ...mesa.slice(0, 3), resto.pop(), mesa[3], resto.pop(), mesa[4], ...resto]]; guionS = { s, key, m, A, B, d: dd };
  }
  const g = guionS, s = g.s; g.m = m; const t = 1000 + m * PRISA; let w, tope = 0;
  while (tope++ < 90) {
    if (s.phase === "play" && s.paso === "turno" && t >= s.desde + 330) { const i = s.turno, at = s.desde + 330, debo = R.debe(s, i), r = R.subir(s, i); let j = { j: "c" }; if (i !== A && i !== B) j = { j: debo ? "f" : "c" }; else if (i === A && r && !s.players[A].u && s.calle !== 2) j = { j: "r", n: s.calle === 3 ? r[1] : Math.min(r[1], s.calle ? 12 : 8) }; if (!R.move(s, i, { k: s.tn, ...j }, at)) R.move(s, i, { k: s.tn, j: "c" }, at); continue; }
    w = R.wakeAt(s); if (w === null || w > t || s.n > 1) break; R.advance(s, t);
  }
  for (const i of MIRA ? [A, B] : [A]) if (s.players[i].c.length) s.players[i].ve = true; return [R.para(R.view(s), A), t];
}
function entrada(v, t) {
  u = entra.va(v, t, R.INTRO); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 300, a: E.tesoro - 100, chico: T("Póker en el", "Poker at"), grande: T("Gran Tesoro", "Gran Tesoro") }, fichas: [{ de: E.tesoro + 250, a: E.muestra - 80, chico: T("El dueño del casino", "The owner of the casino"), grande: "Gild Tesoro" }] });
  if (entra.pasa("focos", u, 200)) audio.efecto("focos"); if (entra.pasa("tesoro", u, E.tesoro)) { entra.destello("#ffe9b0", 0.5); audio.efecto("toma"); } if (entra.pasa("lluvia", u, E.tesoro + 700)) { audio.efecto("muchas"); mundo.fuente(V(L.tesoro.x, L.tesoro.y + 1.3, L.tesoro.z + 0.8), 26, 1.05); } if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.4); audio.ponte("mesa"); visto = 0; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, R.INTRO - 2100 + k * 700)) { big(String(3 - k), 0.65); audio.efecto("cuenta"); }
}

// ---------- Lo que acaba de pasar ----------
const cabeza = (g, alto = 1.95, out = V()) => out.set(0, alto, 0).multiplyScalar(g.root.scale.x).add(g.root.position), apuestaAt = (i) => V(L.sitios[i].apuesta.x, ALTO + 0.2, L.sitios[i].apuesta.z);
const dicho = new Map(); /** i → lo último que hizo, para su globo. */
function novedades(v, t, muestra) {
  const yo = me(); for (const h of v.hechos) {
    if (h.k <= visto) continue; visto = h.k; if (!vivo || t - h.t > 1200 * (muestra ? PRISA : 1)) continue; const mia = h.i === yo && !muestra, ms = performance.now();
    if (h.i !== undefined && "pcbrtf".includes(h.h)) {
      const x = D(h.n, v); dicho.set(h.i, { ms, clase: h.h === "t" ? "todo" : h.h === "f" ? "no" : h.h === "r" || h.h === "b" ? "sube" : "", text: { p: T("Paso", "Check"), c: T(`Pago ${D(h.p, v)}`, `Call ${D(h.p, v)}`), b: T(`Apuesto ${x}`, `Bet ${x}`), r: T(`Subo a ${x}`, `Raise to ${x}`), t: T("¡Todo!", "All in!"), f: T("Me retiro", "Fold") }[h.h] });
      if (h.h === "f") { const g = guys[h.i]; if (!mia) g.tira = ms; if (!mia) audio.efecto("retira", 0.8); } else if (h.h === "p") { if (!mia) audio.efecto("pasa", 0.8); } else if (h.h === "t") { audio.efecto("todo"); big(mia ? T("¡Vas con todo!", "You're all in!") : T("¡Todo!", "All in!"), 1.1); shake = 0.6; } else if (!mia) audio.efecto(h.h === "c" ? "pone" : "muchas", 0.9);
    }
    if (h.h === "ciegas" && !muestra) { audio.efecto("ciegas"); big(T(`Ciegas ${h.a}/${h.b}`, `Blinds ${h.a}/${h.b}`), 1.5); } if (h.h === "ultima") { audio.efecto("ciegas"); big(T("¡Última mano!", "Last hand!"), 1.6); } if (h.h === "abren" && !muestra) { audio.ponte("todo"); audio.efecto("suspenso"); big(T("¡Cartas arriba!", "Cards up!"), 1.3); }
  }
}
/** Sonidos que dependen de en qué va la mano. */
function momentos(v, t, k) {
  const e = lleva(v, t), id = `${k}${v.n}${v.paso}${v.calle}`, yo = k ? -9 : me(); if (v.phase !== "play") return;
  if (v.paso === "reparte") { if (al(`${id}b`, e, 0)) { audio.efecto("baraja"); audio.ponte("mesa"); } const van = v.players.filter((p) => p.mano).length * 2; for (let q = 0; q < van; q++) if (al(`${id}${q}`, e, cuando(v, q))) audio.efecto("carta", 0.55); }
  if (v.paso === "calle") for (let q = 0; q < nuevas(v); q++) { const [a, b] = salida(v, q); if (al(`${id}s${q}`, e, a)) audio.efecto("carta"); if (al(`${id}v${q}`, e, b)) { audio.efecto("voltea"); if (v.abierta) shake = Math.max(shake, 0.35); } }
  if (v.paso === "junta" && v.players.some((p) => p.ap) && al(id, e, 120)) audio.efecto("junta"); if (v.paso === "muestra" && al(id, e, 200)) audio.efecto("voltea");
  if (v.paso === "turno" && !k) { if (v.turno === yo) { if (al(`t${v.tn}`, e, 0, 2500)) { audio.efecto("turno"); navigator.vibrate?.(60); } const q = Math.ceil((v.hasta - t) / 1000); if (!enviado && q <= 5 && q > 0 && al(`q${v.tn}${q}${v.extra}`, 1, 0)) audio.efecto("tic", q <= 2 ? 2 : 1); } if (v.extra && al(`x${v.tn}`, 1, 0) && v.turno === yo) { audio.efecto("extra"); big(T("¡Tiempo extra!", "Extra time!"), 1); } }
  if (v.paso === "paga") v.botes.forEach((b, j) => { const [a, z] = entrega(j), mio = b.g.includes(yo); if (al(`${id}a${j}`, e, a)) { audio.efecto("muchas"); if (j === v.botes.length - 1) { audio.ponte("mesa"); audio.efecto(mio ? "ganas" : "gana", mio ? 1 : 0.55); } } if (al(`${id}z${j}`, e, z)) for (const i of b.g) { const own = i === yo, at = own ? V(0, ALTO + 0.9, L.B - 0.3) : cabeza(guys[i], 1.1); pop(`+${D(b.da[i], v)}`, at, own ? "yo" : ""); mundo.chispas(at, own ? 16 : 9); } });
  if (v.paso === "paga" && v.cayeron) { const q = e - (dura(v) - R.FUERA); if (al(`${id}oro`, q, 0)) { audio.efecto("oro"); const p = v.players[yo]; if (p && p.out === v.n) { big(T("Te volviste de oro", "You turned to gold"), 2, true); setTimeout(() => audio.efecto("pierdes"), 500); navigator.vibrate?.([80, 60, 120]); } } }
}
/** A qué hora sale la carta `q` al repartir. */
const cuando = (v, q) => 260 + (q * (dura(v) - 950)) / Math.max(1, v.players.filter((p) => p.mano).length * 2);

// ---------- La gente ----------
function gente(v, t, ms, dt, k) {
  const jugando = v?.phase === "play", yo = me(), gana = jugando && v.paso === "paga" ? new Set(v.botes[cualBote(v, t)]?.g ?? []) : null, e = jugando ? lleva(v, t) : 0, top = v?.phase === "fin" ? R.orden(v)[0].seat : -1;
  guys.forEach((g, i) => {
    const q = g.sit, p = v?.players[i], own = i === me(), fuera = Boolean(p) && p.out !== null, cayendo = fuera && jugando && v.paso === "paga" && p.out === v.n ? e - (dura(v) - R.FUERA) : fuera ? 9e9 : -1, seVe = own ? cayendo >= 0 : !(u !== null && u >= E.tesoro && u < E.muestra); g.root.visible = seVe; if (!seVe) { if (g.oro) g.oro.value = -99; return; }
    if (g.oro) g.oro.value = cayendo < 0 ? -99 : cayendo > 1300 ? 99 : BANCO - 0.2 + (cayendo / 1000) * 2.7; const tieso = cayendo > 420;
    let anim = "idle", cara = "open", atras = 0; const ge = p?.e && t - p.e.t < 2300 && t >= p.e.t ? FRASES[p.e.g] : null, va = jugando && R.juega(p);
    if (ge) { cara = ge[1]; anim = ge[2]; } else if (cayendo >= 0) { anim = "panic"; cara = "ouch"; } else if (gana?.has(i) && e > 300) { anim = "cheer"; cara = "happy"; } else if (gana && p.mano && !p.f && e > 300) cara = "cry"; else if (jugando && p.a) cara = "stars"; else if (jugando && v.paso === "turno" && v.turno === i) cara = e > 4000 ? "cat" : "open"; else if (jugando && p.mano && p.f) { cara = "blink"; atras = 0.13; } if (i === top) { anim = "dance"; cara = "happy"; } else if (top >= 0 && !fuera) { anim = "wave"; cara = "open"; }
    g.echado += (atras - g.echado) * Math.min(1, dt * 7); g.root.position.set(q.x, BANCO, q.z); g.root.rotation.set(0, q.ry, 0); g.root.rotateX(-g.echado); g.root.scale.setScalar(TALLA * q.s); g.anima(anim); g.cara(cara); g.update(tieso ? 0 : dt);
    if (va && anim === "idle" && !tieso) { for (const [b, f, s] of [["upperL", "foreL", 1], ["upperR", "foreR", -1]]) { turn(g, b, X, -0.72); turn(g, b, Y, -0.16 * s); turn(g, f, X, -0.5); } } if (!tieso) turn(g, "head", X, -0.34);
  });
  void k;
}
function jefe(v, t, ms, dt) {
  const e = v?.phase === "play" ? lleva(v, t) : 0, p = v?.phase === "play" ? v.paso : ""; let anim = "idle", cara = "cat"; if (u !== null && u < E.muestra) { anim = u > E.tesoro + 400 ? "cheer" : "idle"; cara = u > E.tesoro + 400 ? "happy" : "cat"; } else if (p === "reparte") { tesoro.gesto(Math.floor(e / 260) % 2 ? "izquierda" : "derecha", 0.3); cara = "wink"; } else if (p === "calle" && e < 500) tesoro.gesto("derecha", 0.25); else if (p === "paga") cara = "happy"; if (v?.phase === "fin") { anim = "cheer"; cara = "happy"; } if (p === "paga" && v.cayeron && e > dura(v) - R.FUERA) anim = "dance"; tesoro.anima(anim); tesoro.cara(cara); tesoro.update(dt);
}

// ---------- Naipes y monedas ----------
function cosas(v, t, ms, dt, k) {
  const yo = k ? guionS.A : me(), B = v.base, e = lleva(v, t), { cw, paso: sep } = mundo.medida(L), lean = Math.min(PI / 2, L.tilt + 0.3), yC = ALTO + 0.03 + Math.cos(lean) * 0.7 * cw, play = v.phase === "play", escondo = me() >= 0 ? me() : -1;
  mundo.mazo.visible = true; mundo.mazo.position.copy(L.mazo); const pd = play && v.d >= 0 ? L.sitios[v.d].boton : null; mundo.boton.visible = Boolean(pd); if (pd) { const b = mundo.boton.position, q = mundo.boton.userData.ya ? 1 - Math.exp(-dt * 8) : 1; mundo.boton.userData.ya = true; b.x += (pd.x - b.x) * q; b.z += (pd.z - b.z) * q; b.y = ALTO + 0.01; }
  // Lo que cada quien tiene enfrente
  v.players.forEach((p, i) => { const m = tieneYa(v, i, t), q = L.sitios[i]; if (m > 0) mundo.pila(q.monton.x, q.monton.z, m, B, i === escondo ? 0.95 : 0.78 * q.s); }); if (!play) return mundo.toca(null);
  // Las cartas de la mesa
  const marca = ganadoras(v, t), c0 = v.mesa.length - nuevas(v); v.mesa.forEach((c, j) => { const at = V((j - 2) * sep, yC, L.zc); let cara = 1, w = 1; if (j >= c0) { const [s, g] = salida(v, j - c0); if (e < s) return; w = suave((e - s) / 260); cara = suave((e - g) / 240); } if (w < 1) at.lerpVectors(L.mazo, at, w); at.y += Math.sin(PI * (w < 1 ? w : cara)) * (cara > 0 && cara < 1 ? 0.35 : 0.3); const si = marca?.has(c); if (si) at.y += 0.12; mundo.naipe(c, at, { rx: -(PI / 2 + (lean - PI / 2) * w), s: cw * (0.6 + 0.4 * w), cara, marco: si, luz: marca && !si ? 0.5 : 1 }); });
  // Las de cada quien: en la mano, tapadas; al enseñarlas, de frente y grandes
  const reparte = v.paso === "reparte", nq = v.players.filter((p) => p.mano).length, orden = (i) => { let n = 0; for (let q = 1; q <= v.players.length; q++) { const j = (v.d + q) % v.players.length; if (j === i) return n; if (v.players[j].mano) n++; } return 0; }; let enseña = 0;
  v.players.forEach((p, i) => {
    const g = guys[i], q = L.sitios[i], cs = suyas(v, i), tele = Boolean(v.todas); if (g.mano !== v.n + (k ? 0.5 : 0)) { g.mano = v.n + (k ? 0.5 : 0); g.flip = 0; g.tira = null; } if (!p.mano) return; const o = orden(i), oculto = i === escondo;
    if (p.f && !(tele && cs)) { const w = g.tira ? (ms - g.tira) / 340 : 1; if (w < 1 && !oculto) for (const s of [0, 1]) mundo.naipe(null, a1.lerpVectors(q.manos, L.mazo, suave(w)).clone().add(V(s * 0.1, Math.sin(PI * w) * 0.5, 0)), { rx: -lean * w, rz: w * 5 + s, s: 0.5 }); return; }
    const abierta = tele ? cs && !reparte : p.c && !(v.paso === "muestra" && e < 200 + enseña * 230) && !(v.paso === "abren" && e < 250 + enseña * 230); if (p.c) enseña++; g.flip += ((abierta ? 1 : 0) - g.flip) * Math.min(1, dt * 11); if (abierta && g.flip > 0.995) g.flip = 1;
    for (const s of [0, 1]) {
      let w = 1; if (reparte) { const at = cuando(v, o + s * nq); if (e < at) continue; w = suave((e - at) / 280); } const own = oculto && !k; if (oculto && w >= 1) continue; // las tuyas ya están abajo, en grande
      const f = g.flip, sz = (0.5 + f * (L.ancho ? 0.28 : 0.32)) * (0.55 + 0.45 * q.s) * (tele ? chica() : 1), d = (s - 0.5) * sz * (0.72 + f * 0.34), at = (oculto ? V(0, ALTO + 0.4, L.B + 0.4) : q.manos.clone()).add(V(d, f * (L.ancho && q.z < L.zc - 1 && Math.abs(q.x) < 2.9 ? 0.52 : 0.14), 0.05 + s * 0.02 + f * 0.48)).add(V(tele ? f * afuera(q) : 0, tele ? f * (guys.length > 6 && !L.ancho ? 0.3 : 0.08) : 0, 0)), c = (p.c ?? (tele ? cs : null))?.[s] ?? null, si = marca && c !== null && marca.has(c); if (w < 1) at.lerpVectors(L.mazo, at, w).add(V(0, Math.sin(PI * w) * 0.5, 0)); void own;
      mundo.naipe(c, at, { rx: w < 1 ? -lean * (1 - w) - 0.35 : -0.35 - f * 0.3, ry: q.ry * 0.35 * (1 - f), rz: (0.5 - s) * 0.16 * (1 - f * 0.6) + (1 - w) * 4, s: sz * (si ? 1.06 : 1), cara: f, marco: Boolean(si), luz: p.f ? 0.42 : marca && f > 0.9 && !si ? 0.5 : 1 });
    }
  });
  // Lo que pusieron en esta ronda, y cómo se junta en el bote
  const junta = v.paso === "junta" ? suave(e / 420) : 0; let enRonda = 0; v.players.forEach((p, i) => { const g = guys[i], a = L.sitios[i].apuesta, m = L.sitios[i].monton; enRonda += p.ap; if (p.ap > g.ap.a) { g.ap = { de: g.ap.a, a: p.ap, t: ms }; } else if (p.ap < g.ap.a) g.ap = { de: p.ap, a: p.ap, t: 0 }; if (!p.ap) return; const w = clamp((ms - g.ap.t) / 260), x = a.x + (L.bote.x - a.x) * junta, z = a.z + (L.bote.z - a.z) * junta; if (w < 1) { mundo.pila(x, z, g.ap.de, B, 0.82); mundo.pila(m.x + (a.x - m.x) * suave(w), m.z + (a.z - m.z) * suave(w), g.ap.a - g.ap.de, B, 0.82, ALTO + Math.sin(PI * w) * 0.5); } else mundo.pila(x, z, p.ap, B, 0.82); });
  const junto = R.bote(v) - enRonda; if (v.paso !== "paga") { if (junto > 0) mundo.pila(L.bote.x - 0.62, L.bote.z, junto, B, 0.92); }
  else v.botes.forEach((b, j) => { const [de, a] = entrega(j); if (e >= a) return; const w = (e - de) / (a - de); b.g.forEach((i) => { const m = L.sitios[i].monton, n = b.da[i], x0 = L.bote.x + (j - (v.botes.length - 1) / 2) * 0.9; if (w <= 0) { if (i === b.g[0]) mundo.pila(x0, L.bote.z, b.v, B, 0.92); return; } const cuantas = Math.min(16, 5 + Math.round(n / (v.E * 0.15))); for (let c = 0; c < cuantas; c++) { const q = clamp(w * 1.5 - (c / cuantas) * 0.5), s = suave(q); mundo.moneda(x0 + (m.x - x0) * s + Math.sin(c * 2.4) * 0.16 * (1 - q * 0.5), ALTO + 0.05 + (c % 5) * 0.05 + Math.sin(PI * q) * (0.8 + (c % 3) * 0.16), L.bote.z + (m.z - L.bote.z) * s + Math.cos(c * 2.4) * 0.12, c % 3 ? 0 : 4, 0.95, q * 9 + c, c); } }); });
  const s = v.paso === "turno" && v.turno !== escondo ? L.sitios[v.turno] : null; mundo.toca(s ? s.x : null, s?.z, s ? s.s : 1, dt, Math.sin(ms / 160), L.tilt, v.todas ? 0.3 : 1); // con las cartas a la vista, la luz no las puede deslavar
}

// ---------- Lo que se lee sobre la mesa ----------
function letreros(v, t) {
  const cine = u !== null && u < E.muestra, play = v?.phase === "play" && !cine, W = innerWidth, yo = me(), e = play ? lleva(v, t) : 0, n = play ? mesaVista(v, t) : 0, pct = play && v.abierta && v.paso !== "paga" && v.paso !== "muestra" && !v.todas && !(v.paso === "abren" && e < 700) ? porcentajes(v, n) : [], mejor = Math.max(...pct.filter((x) => x !== undefined), 0), top = $("say").hidden ? 8 : $("say").getBoundingClientRect().bottom + 3, puestos = [], lista = [], gana = play && v.paso === "paga" ? new Set(v.botes[cualBote(v, t)]?.g ?? []) : null;
  tags.forEach((g, i) => {
    const w = guys[i]; if (ended && w.podio) { const [x, y] = w.atras ? project(cabeza(w, 2.02, a1)) : project(a1.copy(w.podio).add(V(0, 0, 0.5))), q = enPodio(g, x, w.atras ? y - g.offsetHeight : y); if (q) lista.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, orden: w.atras ? 1 : 0 }); return; }
    const own = i === me(); g.hidden = cine || own || ended; if (g.hidden) return; const p = v?.players[i];
    if (v) { const m = tieneYa(v, i, t), em = g.children[2], txt = p.out !== null && !(v.paso === "paga" && p.out === v.n) ? T("De oro", "Gold") : p.a && !m ? T("Todo", "All in") : D(m, v); if (em.textContent !== txt) { const antes = Number(em.dataset.n ?? m); em.textContent = txt; em.dataset.n = m; em.classList.remove("sube"); if (m > antes) { void em.offsetWidth; em.classList.add("sube"); } } g.classList.toggle("fuera", play && p.mano && p.f); g.classList.toggle("ido", p.out !== null); g.classList.toggle("gana", Boolean(gana?.has(i) && e > 300)); const mio = play && v.paso === "turno" && v.turno === i, b = g.children[3]; g.classList.toggle("turno", mio); b.hidden = !mio; if (mio) { ponTiempo(b, v, p, t); g.dataset.t = `${T("Le toca", "Their turn")} · ${segundos(v, t)}`; } g.classList.toggle("pct", pct[i] !== undefined); g.classList.toggle("va", pct[i] === mejor && mejor > 0); if (pct[i] !== undefined) pon(g.children[0], `${pct[i]}%`); } else pon(g.children[2], "");
    const a = g.offsetWidth, h = g.offsetHeight, [x, y] = project(cabeza(w, 2.22, a1)); const t2 = g.classList.contains("turno"), m2 = Math.max(a, t2 && !v?.todas ? 112 : 0) / 2 + 3; lista.push({ g, i, x: clamp(x, m2, W - m2), y: y - h, w: a, h, orden: 1, alto: t2 && !v?.todas ? 38 : 0 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => { for (let k = 0; k < 5; k++) { const o = puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 3 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!o) break; q.y = ended && o.y < q.y ? o.y + o.h + 3 : o.y - q.h - 3; } if (!ended && q.y < top + (q.alto ?? 0)) q.y = top + (q.alto ?? 0); puestos.push(q); q.g.px = [q.x, q.y]; q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`); });
  aps.forEach((a, i) => { const p = v?.players[i], on = play && p.ap > 0 && v.paso !== "junta"; a.hidden = !on; if (!on) return; pon(a, D(p.ap, v)); const q = L.sitios[i].apuesta, [x, y] = project(a1.set(q.x, ALTO, q.z + (!L.ancho && i !== me() && q.z < L.zc ? (q.x > 0 ? -1 : -0.5) : 0.24))); a.style.setProperty("--at", `translate(${clamp(x, a.offsetWidth / 2 + 3, W - a.offsetWidth / 2 - 3)}px,${y}px) translateX(-50%)`); });
  tele(v, play && v.todas && v.paso !== "reparte", n, puestos);
  // El bote, o con qué se ganó
  const b = $("bote"), total = play && v.paso !== "paga" ? R.bote(v) - v.players.reduce((s, p) => s + (v.paso === "junta" && e > 380 ? 0 : p.ap), 0) : 0; let texto = "", chico = "", mano = false; if (play && v.paso === "paga") { const q = v.botes[cualBote(v, t)]; if (q) { mano = true; const quien = q.g.length > 1 ? T("Empate: se lo reparten", "Tie: they split it") : q.g[0] === yo ? T(`Te llevas ${D(q.v, v)}`, `You take ${D(q.v, v)}`) : T(`${arroba(q.g[0])} se lleva ${D(q.v, v)}`, `${arroba(q.g[0])} takes ${D(q.v, v)}`); texto = q.solo ? quien : dice(q.mano, LANG); chico = q.solo ? T("Las demás personas se retiraron", "Everyone else folded") : quien; } } else if (total > 0) { texto = D(total, v); chico = T("Bote", "Pot"); }
  const ya = !texto; if (b.hidden !== ya) b.hidden = ya; if (!ya) { if (b.classList.contains("mano") !== mano) b.classList.toggle("mano", mano); pon(b.children[0], texto); pon(b.children[1], chico); const [x, y] = project(a1.set(mano ? 0 : L.bote.x, ALTO, mano ? L.zc + (L.ancho ? 1.1 : 1.45) : L.bote.z)), bw = b.offsetWidth / 2 + 6, [x0] = mano ? [0] : project(a1.set(L.bote.x - 0.2, ALTO, L.bote.z)); const corta = mano && ancha() && innerHeight < 480 && me() >= 0 && !$("abajo").hidden && !v.botes[cualBote(v, t)].solo ? $("acciones").getBoundingClientRect() : null; b.classList.toggle("abajo", Boolean(corta)); /* acostado no cabe en la mesa sin tapar las cartas: va donde salen tus botones, que ahí no se usan */ b.style.setProperty("--at", corta ? `translate(${corta.left + corta.width / 2}px,${corta.top + corta.height / 2}px) translate(-50%,-50%)` : mano ? `translate(${clamp(x, bw, W - bw)}px,${y}px) translate(-50%,-50%)` : `translate(${x0}px,${y}px) translate(0,-62%)`); }
  // Lo que dicen y lo que acaban de hacer
  if (play || v?.phase === "fin") v.players.forEach((p, i) => { const at = i === me() ? [W * (ancha() ? 0.3 : 0.5), innerHeight - bajo - 8] : tags[i].px ? [tags[i].px[0], tags[i].px[1] - 5] : null; if (!at || tags[i].classList.contains("pct")) return; if (p.e && t - p.e.t < 2300 && t >= p.e.t) { globo(`e${i}${p.e.t}`, FRASES[p.e.g][0], at, "dicho"); if (al(`e${i}${p.e.t}`, t - p.e.t, 0)) audio.efecto("gesto"); return; } const d = dicho.get(i); if (d && performance.now() - d.ms < (d.clase === "todo" ? 2400 : 1500) && i !== me()) globo(`h${i}${d.ms}`, d.text, at, d.clase); });
}
/** OBS enseña las cartas de todos a la vez: con mucha gente van más chicas, para que nadie tape a nadie. */
const chica = () => (guys.length > 6 ? 0.76 : L.ancho ? 0.84 : 0.92);
/** …y las de los lados van hacia la orilla, para que se vean completas las cinco de la mesa. */
const afuera = (q) => (L.ancho || guys.length > 6 || Math.abs(q.x) < 1.6 ? 0 : Math.sign(q.x) * 0.26);
/** OBS: debajo de las cartas de cada quien, qué tiene y qué tan fácil es que gane. */
function tele(v, on, n, nombres) {
  document.body.classList.toggle("tele", Boolean(v?.todas) && !ended);
  const pct = on && v.paso !== "paga" ? porcentajes(v, n) : [], top = Math.max(...pct.filter((x) => x !== undefined), 0);
  manos.forEach((m, i) => {
    const p = v?.players[i], cs = on && p.mano ? suyas(v, i) : null; m.hidden = !cs || (p.f && guys.length > 6); if (m.hidden) return; m.classList.toggle("no", p.f); m.classList.toggle("fila", Math.abs(L.sitios[i].x) >= 2.9); m.classList.toggle("va", pct[i] === top && top > 0);
    pon(m.children[0], p.f ? "" : pct[i] === undefined ? "" : `${pct[i]}%`); pon(m.children[1], p.f ? T("Se retiró", "Folded") : tienes(cs, v.mesa.slice(0, n), LANG));
    const q = L.sitios[i], [x, y] = project(a1.copy(q.manos).add(V(afuera(q), (L.ancho && q.z < L.zc - 1 && Math.abs(q.x) < 2.9 ? 0.52 : 0.14) + (guys.length > 6 && !L.ancho ? 0.3 : 0.08) - 0.62 * chica(), 0.55))), w = m.offsetWidth / 2 + 3, h = m.offsetHeight, X = clamp(x, w, innerWidth - w); let Y = Math.min(y - (L.ancho && Math.abs(q.x) < 2.9 && q.z < L.zc - 1 ? 24 : 0), innerHeight - h - 3); for (const o of nombres) if (o.i !== i && Math.abs(o.x - X) < o.w / 2 + w && o.y < Y + h + 2 && o.y > Y - h) Y = Math.max(o.y - h - 3, Y - 26); /* arriba del nombre de quien va abajo */ m.style.setProperty("--at", `translate(${X}px,${Y}px) translateX(-50%)`);
  });
}
const segundos = (v, t) => Math.max(0, Math.ceil((v.hasta - t) / 1000));
/** Cuántas personas van antes que yo en esta vuelta (0 = sigo yo). null = ya no me toca en esta vuelta, a menos que alguien suba. */
function antesDeMi(v, yo) {
  const p = v.players[yo], n = v.players.length; if (v.paso !== "turno" || v.turno < 0 || v.turno === yo || !p || !R.juega(p) || p.a || !(p.ap < v.tope || p.h === false)) return null;
  let k = 0; for (let q = 1; q < n; q++) { const j = (v.turno + q) % n; if (j === yo) return k; const o = v.players[j]; if (R.juega(o) && !o.a) k++; } return null;
}
const meToca = (v, yo) => { const k = antesDeMi(v, yo); return k === null ? "" : k ? T(k === 1 ? "Va 1 antes que tú" : `Van ${k} antes que tú`, `${k} before you`) : T("Sigues tú", "You're next"); };
const ponTiempo = (b, v, p, t) => { const tot = R.NIVEL[v.level].turno, k = v.extra ? (v.hasta - t) / Math.max(1, p.bk) : (v.hasta - t) / (p.aus ? R.AUSENTE : tot); b.style.setProperty("--k", clamp(k).toFixed(3)); b.classList.toggle("poco", v.extra || v.hasta - t < 5000); };

// ---------- Tus cartas y tus botones ----------
let accK = "", misK = ""; const boton = (clase, texto, chico, haz, props = {}) => el("button", { className: `b ${clase}`, type: "button", onclick: haz, ...props }, texto, ...(chico ? [el("small", { textContent: chico })] : []));
function manda(j, n) { const v = base, i = me(); if (!v || enviado || paused() || v.paso !== "turno" || v.turno !== i) return; const pago = R.debe(v, i); enviado = { k: v.tn, t: performance.now() }; previa = null; subo = null; sala.jugada({ k: v.tn, j, ...(n ? { n } : {}) }); audio.efecto(j === "f" ? "retira" : j === "r" ? "muchas" : pago ? "pone" : "pasa"); navigator.vibrate?.(12); }
function controles(v, t, k) {
  const caja = $("abajo"), yo = k ? guionS?.A : me(), p = v?.players[yo], on = Boolean(p) && me() >= 0 && !ended && (v.phase === "play" || k); caja.hidden = !on && !(me() >= 0 && u !== null && !ended); if (!on) { document.body.classList.remove("metoca"); if (v?.phase === "fin" || !v) caja.hidden = true; return; }
  // Las dos cartas
  const e = lleva(v, t), cs = v.mias ?? [], nq = v.players.filter((q) => q.mano).length; let o = 0; for (let q = 1; q <= v.players.length; q++) { const j = (v.d + q) % v.players.length; if (j === yo) break; if (v.players[j].mano) o++; } const van = (ms) => cs.filter((_, s) => v.paso !== "reparte" || e >= cuando(v, o + s * nq) + ms).length, ya = van(230), mk = `${k ? "m" : ""}${v.n}:${cs.slice(0, ya)}`;
  if (mk !== misK) { const antes = misK.split(":"), sigue = antes[0] === mk.split(":")[0]; misK = mk; const c = $("cartas"); if (!sigue) c.replaceChildren(); cs.slice(0, ya).forEach((x, s) => { if (c.children[s]) return; const d = el("div", { className: vivo ? "llega" : "" }, el("img", { src: imagen(null), alt: "" }), el("img", { src: imagen(x), alt: "" })); d.addEventListener("animationend", () => d.classList.remove("llega"), { once: true }); c.append(d); }); }
  const marca = ganadoras(v, t), mio = marca && p.mano && !p.f && v.botes[cualBote(v, t)]?.g.includes(yo); $("cartas").classList.toggle("fuera", p.f); [...$("cartas").children].forEach((d, s) => { d.classList.toggle("clave", Boolean(mio && marca.has(cs[s]))); d.classList.toggle("nada", Boolean(marca && !p.f && !(mio && marca.has(cs[s])))); });
  const n = mesaVista(v, t); pon($("tengo"), !(marca && ancha() && innerHeight < 480) && van(750) === 2 && p.mano && !p.f ? T(`Tienes: ${tienes(cs, v.mesa.slice(0, n), LANG)}`, `You have: ${tienes(cs, v.mesa.slice(0, n), LANG)}`) : ""); pon($("saldo").lastChild, D(tieneYa(v, yo, t), v)); $("charla").hidden = Boolean(k) || subo !== null; const mm = subo === null ? "" : v.mesa.join(); if ($("mesita").dataset.k !== mm) { $("mesita").dataset.k = mm; $("mesita").replaceChildren(...(mm ? v.mesa.map((c) => el("img", { src: imagen(c), alt: "" })) : [])); }
  // El tiempo
  const turno = v.paso === "turno" && v.turno === yo, mt = $("mitiempo"), toca = turno && !k && !enviado && u === null; mt.hidden = !turno || Boolean(k); if (turno) ponTiempo(mt, v, p, t); document.body.classList.toggle("metoca", toca); if (enviado && performance.now() - enviado.t > 1800) enviado = null;
  if (turno && !k && !enviado && previa && e > 260 && !paused()) { const d = R.debe(v, yo), q = previa; previa = null; if (q.j === "pf") manda(d ? "f" : "c"); else if (q.d === d) manda("c"); }
  const d = R.debe(v, yo), r = R.subir(v, yo), S = $("subir"), espera = v.paso === "turno" && !turno && R.juega(p) && !p.a; if (previa?.j === "c" && previa.d !== d) previa = null; if (!turno || enviado || !r) subo = null;
  const fase = k ? "muestra" : p.out !== null && !(v.paso === "paga" && p.out === v.n) ? "oro" : !p.mano ? "nada" : p.aus && v.paso !== "paga" ? "aus" : p.f ? "fuera" : p.a ? "todo" : turno ? (enviado ? "listo" : "turno") : espera ? "espera" : v.paso === "paga" && v.botes[0]?.solo && p.gano && !p.ve ? "enseña" : "mira", key = [fase, d, r, subo !== null, previa?.j, v.tope, v.n, turno && v.tn].join(); S.hidden = subo === null;
  const aviso = $("aviso"); aviso.className = toca ? "mio" : ""; pon(aviso, toca ? T(`¡Te toca! · ${segundos(v, t)}`, `Your turn! · ${segundos(v, t)}`) : fase === "espera" && !k ? T("Todavía no te toca. Puedes dejarlo escogido:", "Not your turn yet. You can choose ahead:") : "\u00a0");
  if (key !== accK) { accK = key; pintaBotones(v, yo, fase, d, r); } if (subo !== null) pintaSubir(v, yo, d, r);
}
function pintaBotones(v, yo, fase, d, r) {
  const A = $("acciones"), p = v.players[yo], dice1 = (text) => A.replaceChildren(el("p", { textContent: text }));
  if (fase === "turno" && subo !== null) return A.replaceChildren(boton("no", T("Regresar", "Back"), "", () => (subo = null)), boton("oro", "", "", () => manda("r", subo), { id: "confirma" }));
  if (fase === "turno") { const todo = d === p.m; return A.replaceChildren(...(d ? [boton("no", T("Retirarme", "Fold"), "", () => manda("f"))] : []), boton("si", d ? (todo ? T("Todo", "All in") : T("Pagar", "Call")) : T("Pasar", "Check"), d ? D(d, v) : T("gratis", "free"), () => manda("c")), ...(r ? [r[0] === r[1] ? boton("oro", T("Todo", "All in"), D(r[1], v), () => manda("r", r[1])) : boton("oro", v.tope ? T("Subir", "Raise") : T("Apostar", "Bet"), "", () => (subo = r[0]))] : [])); }
  if (fase === "espera") { const q = (j) => () => (previa = previa?.j === j ? null : { j, d }); return A.replaceChildren(boton("antes", d ? T("Retirarme", "Fold") : T("Pasar o retirarme", "Check or fold"), T("en mi turno", "on my turn"), q("pf"), { ariaPressed: String(previa?.j === "pf") }), boton("antes", d ? T(`Pagar ${D(d, v)}`, `Call ${D(d, v)}`) : T("Solo pasar", "Just check"), T("en mi turno", "on my turn"), q("c"), { ariaPressed: String(previa?.j === "c") })); }
  if (fase === "enseña") return A.replaceChildren(boton("antes", T("Enseñar mis cartas", "Show my cards"), "", () => sala.jugada({ m: 1 })));
  if (fase === "aus") return A.replaceChildren(boton("oro", T("Ya regresé", "I'm back"), T("tus turnos están pasando solos", "your turns are being skipped"), () => sala.jugada({ v: 1 })));
  dice1({ muestra: T("Aquí salen tus botones", "Your buttons show up here"), oro: T("Te quedaste sin nada y Tesoro te volvió de oro. Quédate a ver quién gana.", "You lost it all and Tesoro turned you to gold. Stick around to see who wins."), nada: T("Entras en la siguiente mano", "You're in next hand"), fuera: T("Te retiraste. En la siguiente mano vuelves a entrar.", "You folded. You're back in next hand."), todo: T("Vas con todo. ¡Suerte!", "You're all in. Good luck!"), listo: T("¡Listo!", "Done!"), mira: v.paso === "paga" ? T("Ya viene la siguiente mano", "Next hand coming up") : v.paso === "reparte" ? T("Repartiendo…", "Dealing…") : " " }[fase] ?? " ");
}
/** La barra para subir: cuatro atajos, la barra y de uno en uno. */
function pintaSubir(v, yo, d, r) {
  const S = $("subir"), [lo, hi] = r, paso = Math.max(1, v.base), bb = R.ciegasDe(v)[1], mide = (n) => clamp(Math.round(n / paso) * paso, lo, hi), tot = R.bote(v) + d, at = [[T("Mínimo", "Min"), lo], [T("½ bote", "½ pot"), v.tope + tot / 2], [T("Bote", "Pot"), v.tope + tot], [T("Todo", "All in"), hi]], F = 1.9, aX = (n) => Math.round(1000 * ((n - lo) / (hi - lo || 1)) ** (1 / F)), aN = (x) => (x >= 1000 ? hi : mide(lo + (hi - lo) * (x / 1000) ** F)); subo = clamp(subo, lo, hi);
  if (S.dataset.k !== `${v.n}/${v.tn}`) {
    S.dataset.k = `${v.n}/${v.tn}`; const i = el("input", { type: "range", min: 0, max: 1000, step: 1, ariaLabel: T("A cuánto subes", "Raise to") }); i.oninput = () => (subo = aN(Number(i.value)));
    S.replaceChildren(el("div", { className: "atajos" }, ...at.map(([t, n]) => el("button", { type: "button", textContent: t, disabled: n < lo, onclick: () => (subo = n >= hi ? hi : mide(n)) }))), el("div", { className: "barra" }, el("button", { type: "button", textContent: "−", ariaLabel: T("Menos", "Less"), onclick: () => (subo = Math.max(lo, subo - bb)) }), i, el("button", { type: "button", textContent: "+", ariaLabel: T("Más", "More"), onclick: () => (subo = Math.min(hi, subo + bb)) })));
  }
  const i = S.querySelector("input"), x = aX(subo); if (document.activeElement !== i || aN(Number(i.value)) !== subo) i.value = x; i.style.setProperty("--p", `${x / 10}%`); const va = at.findIndex(([, n]) => subo === (n >= hi ? hi : mide(n))); [...S.firstChild.children].forEach((b, k) => b.setAttribute("aria-pressed", String(k === va)));
  const c = $("confirma"); if (c) pon(c, subo === hi ? T(`Todo: ${D(hi, v)}`, `All in: ${D(hi, v)}`) : v.tope ? T(`Subir a ${D(subo, v)}`, `Raise to ${D(subo, v)}`) : T(`Apostar ${D(subo, v)}`, `Bet ${D(subo, v)}`));
}
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return; if (e.key === "Escape") { if (hoja) cierra(); else subo = null; return; } const v = base, i = me(); if (hoja || !v || i < 0 || v.paso !== "turno" || v.turno !== i || enviado || paused() || u !== null) return; const r = R.subir(v, i), c = e.key.toLowerCase();
  if (subo !== null) { if (e.key === "Enter") { e.preventDefault(); manda("r", subo); } const bb = R.ciegasDe(v)[1]; if (e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); subo = Math.min(r[1], subo + bb); } if (e.key === "ArrowDown" || e.key === "ArrowLeft") { e.preventDefault(); subo = Math.max(r[0], subo - bb); } return; }
  if (c === "f" && R.debe(v, i)) manda("f"); else if (c === "c") manda("c"); else if (c === "r" && r) r[0] === r[1] ? manda("r", r[1]) : (subo = r[0]);
});
addEventListener("pointerdown", () => audio.abrir(), { passive: true });

// ---------- Cámara ----------
let view = null; const at = V();
function toma() {
  if (ended && podio.length) { const wide = ancha(), m = guys.length > 3; return { x: 0, y: m ? 1.75 : 1.65, z: 0.4, w: wide ? 7.4 : m ? 5.6 : 5.2, h: m ? 4.5 : 4.1, tilt: 0.14, dist: 15, e: 9 }; }
  if (u !== null && u < E.tesoro) { const k = paso(u, 0, E.tesoro); return { x: 0, y: 3.3 - k * 0.4, z: L.tesoro.z, w: 9.4 - k * 1.8, h: 6.4 - k * 1, tilt: 0.16 + k * 0.05, dist: 17, e: 99 }; }
  if (u !== null && u < E.muestra) { const k = paso(u, E.tesoro, E.muestra); return { x: 0, y: L.tesoro.y + 1.25 + k * 0.05, z: L.tesoro.z, w: 3.3 - k * 0.35, h: 3.2 - k * 0.35, tilt: 0.1, dist: 11, e: 99 }; }
  const c = L.caja; return { x: c.x, y: c.y, z: c.z, w: c.w, h: c.h, tilt: L.tilt, dist: 21, e: 7 };
}
function frameCamera(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, pnl = $("panel").hidden ? null : $("panel").getBoundingClientRect(), free = ended ? { top: 34, bottom: pnl && !wide ? H - pnl.top + 46 : 60, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 } : u !== null && u < E.muestra ? { top: 60, bottom: 60, left: 0, right: 0 } : libre(), goal = { ...free, ...toma() }, e = goal.e; delete goal.e;
  if (!view || e > 90 || (u !== null && u - E.muestra < 60)) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? 60 : e) * dt); for (const [key, val] of Object.entries(goal)) view[key] = view[key] == null ? val : view[key] + (val - view[key]) * q; }
  shake = Math.max(0, shake - dt * 2.4); const q = calm ? 0 : shake * shake * 0.1, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, tilt: view.tilt, dist: view.dist }, view); camera.updateMatrixWorld();
}

// ---------- Lo que se lee arriba ----------
function script(v, t, mv) {
  const r = $("reloj"), yo = me(); if (!v || ended) { r.hidden = true; return; } if (paused()) return say(T("Pausa", "Paused"));
  if (v.phase === "intro") { r.hidden = true; if (!mv) return say(""); const g = mv, m = u - E.muestra; if (m > R.TOMAS.muestra - 2150) return say(T("¿Listos?", "Ready?"), entradaDe() ? T(`Entras con ฿${num(entradaDe())}`, `You're in with ฿${num(entradaDe())}`) : T(`Empiezas con ${R.DE_JUEGO} monedas`, `You start with ${R.DE_JUEGO} coins`)); const q = g.paso === "reparte" ? 0 : g.phase === "play" && !g.calle ? 1 : g.paso === "muestra" || g.paso === "paga" ? 4 : g.calle < 3 ? 2 : 3; return say([T("Te dan 2 cartas secretas", "You get 2 secret cards"), T("Apuesta, paga o retírate", "Bet, call or fold"), T("En la mesa van saliendo 5", "5 come out on the table"), T("Las de la mesa son de todos", "Table cards belong to everyone"), T("Gana la mejor mano de 5", "Best 5-card hand wins")][q], [T("Nadie más las puede ver", "No one else can see them"), T("Cada quien en su turno", "Everyone on their turn"), T("Después de cada una se vuelve a apostar", "There's betting after each one"), T("Úsalas junto con las tuyas", "Combine them with yours"), T("Y se lleva todo el bote", "And takes the whole pot")][q]); }
  const [sb, bb] = R.ciegasDe(v), queda = v.finAt ? Math.max(0, Math.ceil((v.finAt - t) / 1000)) : 0, ciegas = `${sb}/${bb}`; r.hidden = v.phase !== "play"; if (v.finAt) { pon(r.children[0], v.ultima || !queda ? T("Última", "Last") : `${Math.floor(queda / 60)}:${String(queda % 60).padStart(2, "0")}`); pon(r.children[1], T(`Ciegas ${ciegas}`, `Blinds ${ciegas}`)); } else { pon(r.children[0], ciegas); pon(r.children[1], T("Ciegas", "Blinds")); } r.classList.toggle("ya", Boolean(v.finAt) && (v.ultima || queda <= 60));
  if (v.phase === "fin") { const o = R.orden(v)[0]; if (al("fin", t - v.at, 0)) { audio.ponte("nada"); audio.efecto("fin"); big(o.seat === yo ? T("¡Ganaste!", "You won!") : `¡${arroba(o.seat)}!`, 2.4); for (let j = 0; j < 5; j++) setTimeout(() => { brillos(o.seat === me() ? V(0, 2, L.B) : cabeza(guys[o.seat]), 22, CONFETI, { up: 5, spread: 3, size: 0.36, life: 1.3 }); mundo.fuente(V(L.tesoro.x, 1.6, L.tesoro.z + 0.8), 12); }, j * 420); } return say(T(`${o.seat === yo ? "Terminas" : `${arroba(o.seat)} termina`} con ${D(o.score, v)}`, `${o.seat === yo ? "You finish" : `${arroba(o.seat)} finishes`} with ${D(o.score, v)}`), v.players.filter(R.sigue).length > 1 ? T("Se acabó el tiempo", "Time's up") : T("Se quedó con todo", "Took it all")); }
  const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!")); }
  const chico = v.ultima ? T("Última mano", "Last hand") : ""; if (v.paso === "turno") { if (v.turno === yo) { const d = R.debe(v, yo); return say(T("¡Te toca!", "Your turn!"), d ? T(`Para seguir: ${D(d, v)}`, `To stay in: ${D(d, v)}`) : T("Puedes pasar gratis", "You can check for free"), "mio"); } return say(T(`Le toca a ${arroba(v.turno)}`, `${arroba(v.turno)}'s turn`), (yo >= 0 && meToca(v, yo)) || chico || (MIRA && R.debe(v, v.turno) ? T(`Para seguir: ${D(R.debe(v, v.turno), v)}`, `To stay in: ${D(R.debe(v, v.turno), v)}`) : ""), "otro", color(v.turno)); }
  if (v.abierta && v.paso !== "paga") return say(T("¡Todo o nada!", "All or nothing!"), v.paso === "abren" ? T("Ya nadie puede apostar más", "No more betting") : chico); if (v.paso === "muestra") return say(T("A ver esas cartas…", "Let's see those cards…"), chico); if (v.paso === "calle") return say([T("Salen tres cartas", "Three cards come out"), T("La cuarta carta", "The fourth card"), T("La última carta", "The last card")][v.calle - 1], chico);
  if (v.paso === "paga") { const caen = v.players.flatMap((p, i) => (p.out === v.n ? [i] : [])), q = lleva(v, t) - (dura(v) - R.FUERA); if (caen.length && q > 0) return say(caen.length > 1 ? T("¡Tesoro los volvió de oro!", "Tesoro turned them to gold!") : caen[0] === yo ? T("¡Tesoro te volvió de oro!", "Tesoro turned you to gold!") : T(`¡${arroba(caen[0])} ya es de oro!`, `${arroba(caen[0])} turned to gold!`), chico); const b = v.botes[cualBote(v, t)]; return say(b.g.length > 1 ? T("¡Empate!", "It's a tie!") : b.g[0] === yo ? T("¡Ganaste esta mano!", "You won this hand!") : T(`¡La gana ${arroba(b.g[0])}!`, `${arroba(b.g[0])} wins it!`), chico); }
  return say(T(`Mano ${v.n}`, `Hand ${v.n}`), chico || (v.paso === "reparte" ? T("Tesoro reparte", "Tesoro deals") : ""));
}

// ---------- El podio ----------
function podium() {
  const v = room.view, rank = room.places ?? R.places(v); if (!rank) return; const n = rank.length, entrada = v.entrada, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = entrada ? [] : (room.stakes?.berries ?? []);
  for (const p of rank) { const s = room.seats[p.seat], dif = p.score - v.E, row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { className: entrada && dif < 0 ? "menos" : "", textContent: entrada ? `฿${num(p.score)} (${dif >= 0 ? "+" : "−"}${num(Math.abs(dif))})` : [num(p.score), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name));
  const mio = entrada && own ? [el("p", { textContent: own.score ? T(`Tus ฿${num(own.score)} ya están en tu cuenta.`, `Your ฿${num(own.score)} are already in your account.`) : T("Esta vez no te quedó nada. ¡A la otra!", "Nothing left this time. Next one's yours!") })] : [];
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), list, ...mio, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["say", "big", "reloj", "bote", "abajo", "ayuda"]) $(id).hidden = true; for (const a of [...aps, ...manos]) a.hidden = true; document.documentElement.classList.add("fin-juego"); $("panel").hidden = false; said = ""; entra.destello("#ffe9b0", 0.7); view = null; mundo.limpia(); mundo.escena(true); mundo.fondo.position.z = -5.2;
  const atras = n - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.15), ancho = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.15 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.6 : 0; if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, mundo.caja(ancho, 1.9, 1.2, centro, 0.95, -2.3), "#a82430", 0.035); mundo.pon(d, mundo.caja(ancho + 0.14, 0.14, 1.36, centro, 1.92, -2.3), "#ffc53a", 0.02); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], alto = k < 3 ? [1.25, 0.82, 0.55][k] : 1.99, x = k < 3 ? [0, -1.75, 1.75][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2, oro = v.players[p.seat].out !== null;
    if (k < 3) { const d = new THREE.Group(), r = 0.82; mundo.pon(d, mundo.cyl(r, r + 0.1, alto - 0.1, 0, (alto - 0.1) / 2, 0, 34), ["#a82430", "#1f5fa8", "#1f5fa8"][k], 0.03); mundo.pon(d, mundo.junta([mundo.cyl(r + 0.05, r + 0.05, 0.12, 0, alto - 0.06, 0, 34), mundo.cyl(r + 0.15, r + 0.15, 0.12, 0, 0.06, 0, 34)]), "#ffc53a", 0.018); d.position.set(x, 0, z); scene.add(d); podio.push(d); }
    g.podio = V(x, alto, z); g.atras = k > 2; g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(TALLA); g.root.rotation.set(0, k < 3 ? [0, 0.25, -0.25][k] : 0, 0); if (g.oro) g.oro.value = oro ? 99 : -99; g.tieso = oro; if (!oro) { g.anima(k === 0 ? "dance" : k < 3 ? "wave" : "idle"); g.cara(k === 0 ? "happy" : "open"); } else { g.anima("idle"); g.cara("ouch"); g.update(0.3); }
  });
  tesoro.root.position.set(-3.1, 0, -1.2); tesoro.root.visible = ancha(); tesoro.anima("cheer"); tesoro.cara("happy"); audio.ponte("calma"); audio.volumen(0.12); audio.efecto("ganas"); for (let k = 0; k < 7; k++) setTimeout(() => { brillos(V((k % 3) - 1, 3.2, 1.2), 24, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }); mundo.fuente(V((k % 3) - 1, 2.4, 1), 8); }, k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000); if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- El ciclo ----------
let last = 0;
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !L) return; sienta();
  const v = playing() ? base : null, t = reloj(v, now()); pintado = t; entrada(v, t); const mm = v && u !== null && u >= E.muestra ? guion(u - E.muestra) : null, w = mm ? mm[0] : v, h = mm ? mm[1] : t;
  if (ended) { mundo.nueva(); guys.forEach((g) => g.update(g.tieso ? 0 : dt)); tesoro.update(dt); mundo.lista(); } else {
    mundo.nueva(); if (w && !(u !== null && !mm)) { if (!paused()) { novedades(w, h, Boolean(mm)); momentos(w, h, mm ? "m" : ""); } gente(w, h, ms, paused() ? 0 : dt, Boolean(mm)); cosas(w, h, ms, dt, Boolean(mm)); } else { gente(null, 0, ms, dt, false); mundo.mazo.visible = true; mundo.mazo.position.copy(L.mazo); mundo.boton.visible = false; mundo.toca(null); } mundo.lista(); jefe(mm ? w : v, h, ms, dt);
  }
  script(v, t, mm?.[0]); controles(mm ? w : u === null ? v : null, h, Boolean(mm)); frameCamera(dt); letreros(mm ? w : v, h); pintaGlobos(); mundo.mueve(paused() ? 0 : dt, ms); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; cierra(); $("abajo").hidden = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se sube a la tarjeta de video mientras carga: así nada se traba a media partida. */
const calienta = async () => { await stage.calienta(crew, [tesoro, ...guys], mundo.dibujos); mundo.listo(camera); view = null; };

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 4` = más rápido para revisar. */
let ritmo = Number(HASH.get("ritmo")) || 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto,@luz,@omar").split(","), E0 = Number(HASH.get("e")) || 0, m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: E0 ? [] : [50, 25, 15, 10, 5, 5, 5, 5].slice(0, names.length), prizes: [], entrada: E0 }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { if (names.length > 1) m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, 1, Math.round(hora()) + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, entrada: E0, vistas: HASH.get("vistas") === "0" ? 0 : 1, dura: HASH.has("dura") ? Number(HASH.get("dura")) : 15 }), mira = own < 0 ? R.TODAS : own, send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.para(R.view(s), mira)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return false; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); return true; }; globalThis.__s = s;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send; globalThis.__di = (i, e) => entraJ(i, { e });
  setInterval(() => { if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (any) send(); solos(s, t, entraJ); }, 16);
  estado({ ...m, status: "playing", view: copia(R.para(R.view(s), mira)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); await document.fonts?.load('60px "Lilita One"').catch(() => {}); mundo = crearMundo(stage); tesoro = c.crear({ color: "#ffcf4a", ropa: TRAJES.tesoro.ropa }); scene.add(tesoro.root); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { mundo.mide(stage.camera); $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get base() { return base; }, get guys() { return guys; }, get L() { return L; }, stage, project, R, hora: () => pintado, get mundo() { return mundo; }, get tesoro() { return tesoro; }, get u() { return u; }, get subo() { return subo; }, set ritmo(k) { hora(); ritmo = k; } };
