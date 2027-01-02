// «El Nervioso de Hawkins»: dibujo, control y sonido. Las reglas (las mismas de la sala) están en nervioso-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&rondas=2][&yo=2][&mal=1][&lag=160][&bucle=1][&ya=1][&espera=1][&a=@uno,@dos]   en este aparato, sin guardar nada, contra las computadoras
// Aquí no se decide nada: todo sale de lo que manda la sala y de la hora. Lo único que mide este teléfono es cuánto tardaste desde que ÉL pintó la carta (`vio`).
import * as THREE from "three";
import * as R from "./nervioso-reglas.js";
import * as audio from "./nervioso-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { avisoMalo, botonMalo, malDePrueba, renglonMalo } from "../motor/maldad.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { noCargo } from "../motor/carga.js";
import { crearBots } from "./nervioso-bot.js";
import { acomoda, ALTO, BANCO, crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle") || (DEMO && HASH.has("ver")), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), PI = Math.PI, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, copia = (x) => JSON.parse(JSON.stringify(x)), azarDe = (n) => { const q = Math.sin(n * 127.1 + 31.7) * 43758.5; return q - Math.floor(q); };
const CONFETI = ["#ffc53a", "#fff1b8", "#5fc4ff", "#6cc24a", "#ffffff"];
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, TALLA = 0.9, ROPA = TRAJES.samurai.ropa.filter((id) => id !== "samurai_kasa"); // sin el sombrero de ala: vista desde arriba le tapaba la cara
let mundo, crew, jefe, guys = [], tags = [], podio = [], L = null, shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a1 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false, base = null, pintado = 0, ensayo = null;
/** Cuándo pintó ESTE teléfono cada carta (la de ahorita y la anterior) · a cuál ya le pegué. */
let vio = { k: -1, t: 0 }, antes = { k: -1, t: 0 }, pegue = -1, zya = 0;
const now = () => real(), paused = () => Boolean(room?.pausedAt), me = () => (MIRA ? -1 : (room?.me ?? -1)), playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
const color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "", ancha = () => innerWidth >= innerHeight, seg = (ms) => T(`${(ms / 1000).toFixed(2)} s`, `${(ms / 1000).toFixed(2)}s`);
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); if (suena.size > 2500) suena.clear(); return vivo && e - ms < tarde; };

// ---------- La mesa y la gente ----------
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) { scene.remove(g.root); g.m.quita(); } $("tags").replaceChildren(); guys = []; tags = [];
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i), g = Object.assign(crew.crear({ color: c, ropa: ROPA, traje: s.traje }), { i, sit: null, m: mundo.manota(c), h: null, cerca: false, pega: 0, amago: 0, k: -1, orden: 0 }); g.root.visible = false; scene.add(g.root); guys.push(g);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name), el("em"), el("u")); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
  }); $("tags").className = guys.length > 6 ? "muchos" : ""; if (me() >= 0) $("mio").style.setProperty("--c", color(me())); L = null; sienta();
}
let bajo = 150; /** Lo que queda de pantalla para la mesa: sin el letrero de arriba ni tu botón. */
function libre() { const top = (innerHeight < 480 ? 40 : 66 + 20) + (parseFloat(getComputedStyle($("top")).marginTop) || 8) - 8, b = $("abajo"); if (!b.hidden && b.offsetHeight > 40) bajo = b.offsetHeight + (!ancha() && !$("espera").hidden ? $("espera").offsetHeight + 4 : 0); document.documentElement.style.setProperty("--ab", `${b.hidden ? 0 : b.offsetHeight}px`); return { top: Math.min(top, innerHeight * 0.3), bottom: me() >= 0 && !ended ? (ancha() ? 12 : bajo + 2) : 12, left: 6, right: 6 }; }
/** Cada quien a su lugar: la mesa toma la forma de la pantalla. */
function sienta() {
  if (!guys.length) return; const f = libre(), w = innerWidth - 12, h = innerHeight - f.top - f.bottom, key = `${guys.length}|${ancha()}|${Math.round(w / 30)}|${Math.round(h / 45)}`; if (L && L.key === key) return; L = acomoda(guys.length, me(), ancha(), { w, h }); L.key = key; mundo.ponMesa(L); view = null;
  guys.forEach((g, i) => { g.sit = L.sitios[i]; g.h = null; g.root.position.set(g.sit.x, BANCO, g.sit.z); g.root.rotation.set(0, g.sit.ry, 0); g.root.scale.setScalar(TALLA * g.sit.s); }); jefe.root.position.copy(L.host); jefe.root.scale.setScalar(1.02);
}
const centro = () => V(0, ALTO, L.zc), TAM = () => (L.ancho ? 1.28 : 1.62);

// ---------- Textos ----------
let said = ""; function say(text, small = "", clase = "", c = "") { const k = text + small + clase + c; if (k === said) return; said = k; $("say").style.setProperty("--c", c || "transparent"); $("say").hidden = !text; $("say").className = clase; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, clase = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; b.className = clase; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; }, pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
function pop(text, at, clase = "") { const [x, y] = project(at), p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${clamp(x, w, innerWidth - w)}px`); p.style.setProperty("--y", `${Math.max(90, y)}px`); p.addEventListener("animationend", () => p.remove()); }
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const cabeza = (g, y = 1.5, to = V()) => to.copy(g.root.position).add(V(0, y * g.root.scale.x, 0));

const reglas = (n) => (n > 2 ? T("Pega si la carta es el número de la cuenta, o si salen dos iguales. El último y quien se equivoca se llevan la pila. Gana quien se quede sin cartas.", "Slap when the card matches the count, or when two in a row are the same. The last one, or anyone who's wrong, takes the pile. Run out of cards to win.")
  : T("Pega cuando la carta sea el número de la cuenta, del As al Rey. El último y quien se equivoca se llevan la pila. Gana quien se quede sin cartas.", "Slap when the card matches the count, from Ace to King. The last one, or anyone who's wrong, takes the pile. Run out of cards to win."));
function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : me() >= 0 && !room.error ? T("Practica mientras: toca la pantalla para pegar", "Practice meanwhile: tap the screen to slap") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error, room.maldad]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [], wins = prizes(room.stakes?.prizes), nota = (textContent) => el("div", { className: "premio", textContent });
  if (b.length && !(OBS && wins.length)) wins.push(nota(`${b.map((n, i) => `${i + 1}.º +${n}`).join(" · ")} Berries`)); if (OBS) { wins.splice(1); wins.unshift(nota("Entra a oharatcg.com​/juegos")); }
  wait.replaceChildren(...wins, ...(room.error ? [nota(room.error)] : []), ...(me() >= 0 && !room.error ? [nota(reglas(room.seats.length)), ...(room.maldad ? [avisoMalo(T("Se vale amagar: tu mano se avienta y se detiene. Quien se la cree, se lleva la pila.", "Faking is allowed: your hand lunges and stops. Whoever falls for it takes the pile."))] : [])] : []));
}
/** Mientras llegan los demás se practica solo, con las mismas reglas: Hawkins tira y nadie se lleva nada. */
function practica() { if (MIRA || me() < 0 || playing()) { ensayo = null; return; } if (ensayo && ensayo.players.length === room.seats.length) return; ensayo = R.create(room.seats.length, (Math.random() * 2 ** 32) >>> 0, now() - R.INTRO, { level: 1, practica: true }); ensayo.players.forEach((p, i) => (p.in = i === me())); }

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const antesK = seats.key; seats(); if (vivo && antesK !== seats.key) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(1), 4, { size: 0.7 }); } }); $("espera").hidden = false; practica(); waiting(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); mundo.limpia(); } $("espera").hidden = true; if (paused() !== quieto) pausa(); base = m.view; if (seenPhase !== base.phase) { const de = seenPhase; seenPhase = base.phase; phase(base, de); }
}
const olvida = () => { vio = { k: -1, t: 0 }; antes = { k: -1, t: 0 }; pegue = -1; for (const g of guys) Object.assign(g, { pega: 0, amago: 0, k: -1 }); };
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.05 : 0.26); }
function phase(v, de) {
  countdown = 9; tags.forEach((t) => t.classList.remove("out")); if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.28); } if (v.phase === "lista") { olvida(); mundo.limpia(); audio.ponte("juego"); audio.volumen(0.24); }
  if (v.phase === "over") { ended = true; setTimeout(podium, de ? 300 : 0); }
}

// ---------- Pegar ----------
/** Lo que se está viendo y a quién se le manda: la partida o la práctica. */
const enJuego = () => (ensayo && !playing() ? { v: R.view(ensayo), manda: (d) => R.move(ensayo, me(), d, Math.round(now())) } : playing() && base ? { v: base, manda: (d) => sala.jugada(d) } : null);
function pega() {
  const q = enJuego(), yo = me(); if (!q || yo < 0 || ended || paused()) return; const { v } = q, t = now(), c = v.carta, g = guys[yo]; if (v.phase !== "play" || v.paso !== "tira" || !c || !R.juega(v.players[yo]) || t < v.wait) return;
  const esta = vio.k === c.k, k = esta ? c.k : c.k - 1, desde = esta ? vio.t : antes.k === k || vio.k === k ? (vio.k === k ? vio.t : antes.t) : null; if (desde === null || (!esta && !c.a) || pegue >= k) return; // todavía no hay nada a qué pegarle
  pegue = c.k; const r = Math.max(1, Math.round(t - desde)), si = esta && R.coincide(v) > 0; q.manda({ k, r, t: Math.round(t) }); g.pega = performance.now(); g.k = v.carta.k; g.orden = v.g.length; navigator.vibrate?.(si ? 18 : [60, 40, 60]); const at = centro().add(V(0, 0.9, 0.5));
  if (si) pop(seg(r), at, "yo"); else { big(T("¡No era!", "Not that one!"), 1.1, "mal"); shake = 0.8; audio.efecto("mal"); }
}
function amaga() { const q = enJuego(), yo = me(), t = now(); if (!q || yo < 0 || !q.v.maldad || q.v.paso !== "tira" || !q.v.carta || t < Math.max(zya, q.v.players[yo].za)) return; zya = t + R.AMAGO; q.manda({ z: 1 }); guys[yo].amago = performance.now(); audio.efecto("amago"); }
const malo = botonMalo({ T, texto: ["Amagar", "Fake"], clase: "morado", tecla: "E", teclas: ["KeyE", "KeyJ"], toca: () => audio.abrir(), sirve: () => me() >= 0 && !ended });
addEventListener("pointerdown", (e) => { if (e.target.closest?.("#mute,a,#panel,#load,#sonidos,#malo") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); pega(); $("pegar").classList.add("on"); });
for (const type of ["pointerup", "pointercancel", "blur"]) addEventListener(type, () => $("pegar").classList.remove("on"));
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey || !["Space", "Enter", "ArrowDown", "ArrowUp"].includes(e.code) || e.target.closest?.("#sonidos,#panel,a")) return; e.preventDefault(); if (e.repeat) return; audio.abrir(); pega(); $("pegar").classList.add("on"); });
addEventListener("keyup", () => $("pegar").classList.remove("on"));

// ---------- La entrada ----------
/** Tomas: la guarida con el nombre · Hawkins · una jugada de muestra, con las reglas de verdad. */
const E = { jefe: R.TOMAS.lugar, muestra: R.TOMAS.lugar + R.TOMAS.hawkins }, entra = crearEntrada(); let u = null, guionS = null;
function guion(m) {
  const n = room.seats.length, A = me() >= 0 ? me() : 0, B = (A + 1) % n, key = `${n}${A}`; if (!guionS || guionS.key !== key || m < guionS.m - 300) {
    const s = R.create(n, 5, -R.INTRO, { level: 2 }); R.advance(s, 0); R.advance(s, R.LISTA); s.players.forEach((p, i) => (p.m = Array.from({ length: R.reparto(n) }, (_, k) => R.carta([6, 9, 4, 8, 7][(i + k) % 5], (i * 3 + k) % 4)))); const pone = (i, ...v) => v.forEach((x, k) => (s.players[i].m[k] = R.carta(x, (i + k * 2) % 4)));
    // 5, 9 y 3: en la cuenta 3 cae un 3. Después, con 3 o más, dos iguales; con 2, alguien se equivoca.
    s.turno = A; if (n > 2) { pone(A, 5, 9); pone(B, 9, 4); pone((A + 2) % n, 3, 4); } else { pone(A, 5, 3, 9); pone(B, 9, 6); } guionS = { s, key, m, A, B, hizo: new Set() };
  }
  const g = guionS, s = g.s, t = R.LISTA + m; g.m = m; let w, tope = 0; while (tope++ < 60) {
    w = R.wakeAt(s); const c = s.carta, viva = s.paso === "tira" && c ? R.coincide(s) : 0; let j = null; if (s.paso === "tira" && c && c.at < t) for (let i = 0; i < n; i++) { const id = `${c.k}/${i}`, r = i === A ? 520 : i === B ? 1050 : 620 + ((i * 97) % 260); if (g.hizo.has(id)) continue; if ((viva || (n < 3 && c.k === 5 && i === B)) && c.at + r <= t && (w === null || c.at + r <= w)) { g.hizo.add(id); j = [i, { k: c.k, r, t: c.at + r }, c.at + r + 70]; break; } }
    if (j) { R.move(s, ...j); continue; } if (w === null || w > t) break; R.advance(s, w);
  } return [R.view(s), t];
}
function entrada(v, t) {
  u = entra.va(v, t, R.INTRO); if (u === null) return; entra.pinta(u, { cine: E.muestra, titulo: { de: 300, a: E.jefe - 100, chico: T("El Nervioso de", "Hawkins’s"), grande: T("Hawkins", "Nervous Slap") }, fichas: [{ de: E.jefe + 250, a: E.muestra - 150, chico: T("Las cartas ya saben quién va a ser el último", "The cards already know who'll be last"), grande: "Basil Hawkins" }] });
  if (entra.pasa("a", u, 200)) audio.efecto("magia"); if (entra.pasa("b", u, E.jefe)) { entra.destello("#ffe7b0"); audio.efecto("ronda"); } if (entra.pasa("c", u, E.jefe + 1500)) { audio.efecto("magia"); mundo.paja(cabeza(jefe, 1.2), 10); } if (entra.pasa("d", u, E.muestra)) { entra.destello("#ffe7b0", 0.5); olvida(); }
}

// ---------- Cada cuadro: las cartas ----------
/** Cómo queda en la pila la carta número `j` (contando desde abajo): chueca, pero siempre igual. `x`, `y` = sobre la pila, a lo ancho y a lo alto de la carta. */
const deja = (j) => ({ x: (azarDe(j) - 0.5) * 0.5, y: (0.5 - azarDe(j + 50)) * 0.34, rz: (azarDe(j + 90) - 0.5) * 0.9 });
/** Cuánto se separa cada carta de la de abajo (hacia la cámara, derecho desde la carta). */
const GRUESO = 0.03;
/** La pila va recargada hacia la cámara: todo se acomoda sobre ESE plano, nunca sobre la mesa. Antes lo chueco se movía en el piso y una carta vieja quedaba delante de la nueva.
 *  `en(x, y, h)` = un punto: a lo ancho, a lo alto y cuánto sale hacia la cámara. `libra(at, rx, s, h)` = si esa carta pasa por la pila, la saca lo justo para que vaya por delante de las demás. */
function plano() {
  const lean = Math.min(PI / 2, L.tilt + 0.28), s = TAM(), sn = Math.sin(lean), cs = Math.cos(lean), sube = cs * (0.15 * s + 0.17), C = centro(), y0 = C.y + 0.03 + cs * 0.7 * s + sube, z0 = C.z + sube / Math.tan(L.tilt);
  const en = (x, y, h) => V(C.x + x, y0 + cs * y + sn * h, z0 - sn * y + cs * h);
  const libra = (at, rx, s2, h) => { const dy = at.y - y0, dz = at.z - z0, lejos = Math.hypot(at.x - C.x, cs * dy - sn * dz), cerca = 1 - suave((lejos - 0.8 * s) / (0.7 * s)), falta = h + 0.86 * s2 * Math.abs(Math.sin(rx + lean)) - (sn * dy + cs * dz); return falta > 0 && cerca > 0 ? at.add(V(0, sn, cs).multiplyScalar(falta * cerca)) : at; };
  return { lean, s, en, libra };
}
function cartas(v, t, dt) {
  const { lean, s, en, libra } = plano(), corta = v.corta, pone = (c, j, alto, o = {}) => { const d = deja(j); mundo.naipe(c, corta, en(d.x, d.y, alto * GRUESO), { rx: -lean, rz: d.rz, s, cara: 1, ...o }); };
  guys.forEach((g, i) => { const p = v.players[i], m = g.sit.mazo; let n = v.practica || !p ? 0 : p.m; if (v.paso === "golpe" && v.res?.i === i) n -= Math.round(v.res.n * (1 - suave((t - v.at - 1250) / 800))); if (v.paso === "tira" && v.carta?.de === i && t < v.carta.at - R.VISTA) n++; mundo.monton(i, m.x, m.z, v.phase === "play" || v.phase === "fin" ? n : v.phase === "lista" ? Math.round(n * suave((t - v.at - 300) / 1200)) : 0, (i === me() ? 0.62 : 0.56) * (i === me() ? 1 : g.sit.s), i === me() ? 0 : g.sit.ry * 0.5, dt); });
  if (v.phase !== "play") return; const e = t - v.at;
  if (v.paso === "golpe") { // la pila: se queda, o sale volando con quien la perdió
    const l = v.res.tapa ?? [], n0 = (v.res.n || v.pila) - l.length; l.forEach((c, j) => { const k = v.res.i < 0 ? 0 : clamp((e - 1150 - (l.length - 1 - j) * 55) / 420); if (k >= 1) return; if (!k) return pone(c, n0 + j, j, { marco: j === l.length - 1 && v.res.por > 0 && v.res.tipo !== "falla" }); const d = deja(n0 + j), m = guys[v.res.i].sit.mazo, w = suave(k), rx = -lean * (1 - w) - (PI / 2) * w, s2 = s * (1 - w * 0.55), at = en(d.x, d.y, j * GRUESO).lerp(V(m.x, ALTO + 0.3, m.z), w).add(V(0, Math.sin(PI * w) * 1.5, 0)); mundo.naipe(c, corta, libra(at, rx, s2, j * GRUESO), { rx, rz: d.rz + w * 7, s: s2, cara: 1 - w }); }); return;
  }
  const l = v.tapa ?? [], n0 = v.pila - l.length, c = v.carta; l.forEach((x, j) => pone(x, n0 + j, j)); if (!c) return;
  const h = t - c.at, d = deja(v.pila), de = c.de >= 0 ? V(guys[c.de].sit.mazo.x, ALTO + mundo.altoMonton(c.de) + 0.1, guys[c.de].sit.mazo.z) : L.host.clone().add(V(0.5, 1.1, 0.5)), w = suave((h + R.VISTA) / (R.VISTA + 40)); if (h < -R.VISTA) return;
  // Sale tapada y se voltea justo a su hora: nadie la ve antes. Llega siempre por delante de la pila.
  const alto = l.length * GRUESO, rx = -(PI / 2) * (1 - w) - lean * w, s2 = s * (0.42 + 0.58 * w) * (h > 0 && h < 140 ? 1 + 0.1 * Math.sin((h / 140) * PI) : 1), cara = clamp((h + 45) / 90), at = de.lerp(en(d.x, d.y, alto), w).add(V(0, Math.sin(PI * w) * 0.7, 0));
  mundo.naipe(h > -45 ? c.c : null, corta, libra(at, rx, s2, alto + 0.5 * s2 * Math.sin(PI * cara)), { rx, rz: d.rz * w + (1 - w) * 1.4, s: s2, cara });
}

// ---------- Cada cuadro: las manos ----------
const meta = { p: V(), rx: 0, s: 1, q: 0 }, hombro = V(), muneca = V(), hacia = V(), dedos = V(), palma = V(), cruz = V(), BASE = new THREE.Matrix4(), ENCIMA = new THREE.Quaternion();
/** A dónde va la mano de alguien: junto a sus cartas, lista; o encima de la pila. En el resultado se apilan en orden: la de hasta arriba es la del último. */
function manos(v, t, ms, dt) {
  const C = centro(), { lean, en } = plano(), cuantas = v ? Math.min(9, v.paso === "golpe" ? (v.res?.tapa?.length ?? 0) : (v.pila ?? 0) + 1) : 0, play = v && v.phase === "play" && !ended; guys.forEach((g, i) => {
    const own = i === me(), q = g.sit, p = v?.players[i], ve = Boolean(v) && (v.phase === "play" || v.phase === "fin" || v.phase === "lista") && !ended && p && R.juega(p) && !(u !== null && u < E.muestra), M = g.m; M.root.visible = M.brazo.root.visible = ve; if (!ve) { g.h = null; return; }
    const ox = own ? 0 : q.x, oz = own ? L.B + 0.5 : q.z, dx = C.x - ox, dz = C.z - oz, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, yaw = Math.atan2(ux, uz), grande = own ? 1.0 : 0.82 * q.s, golpe = play && v.paso === "golpe" ? t - v.at : -1, res = v.res;
    const le = play && v.carta ? v.g.findIndex(([j]) => j === i) : -1, fa = play && v.f.some(([j]) => j === i), pegada = (v.paso === "tira" && (le >= 0 || fa || (g.k === v.carta?.k && ms - g.pega < 2600))) || (golpe >= 0 && golpe < 760 && (res.orden.some(([j]) => j === i) || res.i === i)), am = ms - g.amago;
    let orden = le >= 0 ? le : v.g.length; if (golpe >= 0) { const k = res.orden.findIndex(([j]) => j === i); orden = res.i === i ? res.orden.length : k; }
    let rate = 9; if (pegada || (am >= 0 && am < 330)) { // la palma cae sobre la carta
      // Sobre la pila, no sobre la mesa: los dedos van por el plano de las cartas y la palma cae en la de hasta arriba.
      const lejos = 0.98 * grande + 0.12 * (orden % 3), lado = (((i * 37) % 7) / 7 - 0.5) * 0.3, fx = ux, fy = -uz * Math.sin(lean), n = Math.hypot(fx, fy) || 1, x = fx / n, y = fy / n, alto = cuantas * GRUESO + (pegada ? 0.17 + orden * 0.15 : 0.85 + clamp((am - 120) / 200) * 0.5); meta.p.copy(en(-x * lejos - y * lado, -y * lejos + x * lado, alto)); meta.rx = PI / 2; meta.q = 1; meta.s = grande; rate = am < 330 && !pegada ? 20 : own ? 46 : 32;
      g.dx = x; g.dy = y;
    } else { const k = own ? (L.ancho ? 0.2 : 0.3) : clamp(0.95 / d, 0.24, 0.42), nervio = play && v.paso === "tira" && v.carta ? Math.sin(ms / 46 + i * 2) * 0.012 : 0; meta.p.set(ox + dx * k + nervio + (own ? (L.ancho ? -1.5 : -0.35) : 0), ALTO + (own ? 0.34 : 0.42) + Math.sin(ms / 420 + i) * 0.03, oz + dz * k); meta.rx = PI / 2 - 0.62; meta.q = 0; meta.s = grande * (own ? 0.86 : 0.72); }
    if (!g.h) g.h = { p: meta.p.clone(), rx: meta.rx, s: meta.s, q: 0, sobre: false }; const h = g.h, k = 1 - Math.exp(-rate * dt); h.p.lerp(meta.p, k); h.rx += (meta.rx - h.rx) * k; h.s += (meta.s - h.s) * k; h.q += (meta.q - h.q) * k; if (pegada && !h.sobre && h.p.distanceTo(meta.p) < 0.3) { h.sobre = true; cae(g, v, own, golpe >= 0); } if (!pegada) h.sobre = false;
    M.root.position.copy(h.p); M.root.rotation.set(h.rx, yaw, 0); M.root.scale.setScalar(h.s);
    if (h.q > 0.01) { dedos.set(g.dx, g.dy * Math.cos(lean), -g.dy * Math.sin(lean)); palma.set(0, -Math.sin(lean), -Math.cos(lean)); cruz.crossVectors(dedos, palma); M.root.quaternion.slerp(ENCIMA.setFromRotationMatrix(BASE.makeBasis(cruz, dedos, palma)), h.q); } hacia.set(0, 1, 0).applyQuaternion(M.root.quaternion); muneca.copy(h.p).addScaledVector(hacia, -0.5 * h.s); if (own) hombro.set(L.ancho ? -0.9 : -0.7, ALTO - 0.1, L.B + 1.5); else hombro.set(q.x, BANCO + 0.56 * TALLA * q.s, q.z).add(V(ux * 0.3, 0, uz * 0.3)); M.brazo.mueve(hombro, muneca, hacia, { r0: own ? 0.26 : 0.1, r1: 0.25 * h.s, cae: -0.25 });
  });
}
/** La mano llegó a la pila: golpe, polvo y sonido. */
function cae(g, v, own, tarde) { const C = centro().add(V(0, 0.35, 0.1)), mal = v.f.some(([j]) => j === g.i); if (tarde) return; audio.efecto("plaf", own ? 1 : 0.6); mundo.dibujo(mal || (own && R.coincide(v) === 0) ? "falla" : "pega", C, { de: 0.5, a: own ? 3.4 : 2.5, vida: 0.24, alpha: 0.95, detras: false }); mundo.humo(C, own ? 5 : 3, { size: 0.7 }); shake = Math.max(shake, own ? 0.75 : 0.4); }

// ---------- Cada cuadro: la gente ----------
function gente(v, t, ms, dt) {
  const res = v?.phase === "play" && v.paso === "golpe" ? v.res : null, e = res ? t - v.at : 0, top = v?.phase === "fin" ? v.players.findIndex((p) => p.lugar === 1) : -1;
  guys.forEach((g, i) => {
    const q = g.sit, p = v?.players[i], own = i === me(); g.root.visible = !own && !(u !== null && u >= E.jefe && u < E.muestra) && !(ensayo && !playing() && !room.seats[i].here); if (!g.root.visible) return; let anim = "idle", cara = "open", baja = 0;
    if (!v || v.practica) cara = room.seats[i].here ? "open" : "blink"; else if (top >= 0 && p.in) { anim = i === top ? "dance" : "idle"; cara = i === top ? "happy" : "cry"; } else if (!p.in) cara = "blink"; else if (res) { if (res.i === i) { anim = e > 900 ? "panic" : "idle"; cara = e < 900 ? "ouch" : "cry"; baja = 0.1; } else if (res.gana === i) { anim = "cheer"; cara = "stars"; } else if (res.i >= 0) cara = "happy"; } else if (v.phase === "play") { cara = v.g.some(([j]) => j === i) ? "happy" : p.m === 0 ? "stars" : "cat"; baja = 0.14; }
    g.root.position.set(q.x, BANCO, q.z); g.root.rotation.set(0, q.ry, 0); g.root.rotateX(baja); g.root.scale.setScalar(TALLA * q.s); g.anima(anim); g.cara(cara); g.update(dt); turn(g, "head", X, -0.3 - baja); if (anim === "idle" && p?.in) for (const [b, s] of [["upperL", 1], ["upperR", -1]]) { turn(g, b, X, -0.6); turn(g, b, Y, -0.2 * s); }
  });
  let anim = "idle", cara = "cat"; if (u !== null && u < E.muestra) { anim = u > E.jefe + 1300 ? "cheer" : "idle"; cara = u > E.jefe + 1300 ? "happy" : "cat"; } else if (res) { cara = res.i >= 0 ? "happy" : "blink"; if (res.i >= 0 && e > 900) anim = "cheer"; } else if (v?.carta?.de === -1 && t - v.carta.at < 200) jefe.gesto("derecha", 0.2); if (top >= 0) { anim = "cheer"; cara = "happy"; } jefe.anima(anim); jefe.cara(cara); jefe.update(dt);
}

// ---------- Sonidos y avisos que pasan una vez ----------
function momentos(v, t, m) {
  if (v.phase !== "play") return; const c = v.carta, yo = m ? guionS.A : me(); audio.apura(clamp((t - (v.carta?.at ?? t)) / 1e9 + (v.k ?? 0) / 90));
  if (v.paso === "tira" && c) { const e = t - c.at; if (al(`${m}c${c.k}`, e, 0)) audio.efecto(c.o ? "oculta" : "carta", c.n); for (const g of guys) { const q = v.g.find(([j]) => j === g.i) ?? v.f.find(([j]) => j === g.i); if (q && g.k !== c.k && g.i !== me()) { g.k = c.k; g.pega = performance.now(); } } if (v.z && v.z.i !== me() && al(`${m}z${v.z.at}`, t, v.z.at, 700)) { guys[v.z.i].amago = performance.now(); audio.efecto("amago", 0.7); } if (v.sub && al(`${m}sub${v.ronda}`, e, 0, 900)) { audio.ponte("subita"); audio.efecto("subita"); big(T("¡Muerte súbita!", "Sudden death!"), 1.5, "arriba"); } }
  if (v.paso === "golpe") {
    const r = v.res, e = t - v.at, id = `${m}g${v.k}`, mio = r.i === yo && yo >= 0; if (v.practica) { if (al(id, e, 0)) audio.efecto(r.tipo === "bien" ? "bien" : r.tipo === "falla" ? "mal" : "nadie"); return; }
    if (al(id, e, 0)) { if (r.tipo === "nadie") audio.efecto("nadie"); else { audio.efecto(mio ? "ultimo" : r.tipo === "falla" ? "mal" : "bien"); if (!m && mio) { navigator.vibrate?.([80, 50, 140]); big(r.tipo === "falla" ? T("¡Te equivocaste!", "Wrong slap!") : T("¡Llegaste al último!", "You were last!"), 1.5, "mal"); } } }
    if (r.i >= 0 && al(`${id}p`, e, 1150)) audio.efecto("pila"); if (r.i >= 0 && al(`${id}q`, e, 1650)) { const s = guys[r.i].sit.mazo, at = V(s.x, ALTO + 0.8, s.z); pop(`+${r.n}`, at, mio ? "yo malas" : "malas"); mundo.paja(at, 8); mundo.humo(at, 4); } if (r.gana >= 0 && al(`${id}w`, e, 1000)) { audio.efecto(r.gana === yo ? "ganas" : "gana"); big(r.gana === yo ? T("¡Ganaste la ronda!", "You won the round!") : T(`¡${arroba(r.gana)} gana la ronda!`, `${arroba(r.gana)} wins the round!`), 1.6); }
  }
}

// ---------- La cámara ----------
let view = null; const at = V();
function toma() {
  if (ended && podio.length) { const wide = ancha(), m = guys.length > 3; return { x: 0, y: m ? 1.75 : 1.65, z: 0.4, w: wide ? 7.4 : m ? 5.6 : 5.2, h: m ? 4.5 : 4.1, tilt: 0.14, dist: 15, e: 9 }; }
  if (u !== null && u < E.jefe) { const k = paso(u, 0, E.jefe); return { x: 0, y: L.host.y + 2.9 - k * 0.5, z: L.host.z, w: 9.4 - k * 2, h: 6.6 - k * 1, tilt: 0.12 + k * 0.08, dist: 17, e: 99 }; }
  if (u !== null && u < E.muestra) { const k = paso(u, E.jefe, E.muestra); return { x: 0, y: L.host.y + 1.3 + k * 0.1, z: L.host.z, w: 3.5 - k * 0.35, h: 3.4 - k * 0.35, tilt: 0.1, dist: 11, e: 99 }; }
  const c = L.caja; return { x: c.x, y: c.y, z: c.z, w: c.w, h: c.h, tilt: L.tilt, dist: 21, e: 7 };
}
function frameCamera(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, pnl = $("panel").hidden ? null : $("panel").getBoundingClientRect(), free = ended ? { top: 34, bottom: pnl && !wide ? H - pnl.top + 46 : 60, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 } : u !== null && u < E.muestra ? { top: 60, bottom: 60, left: 0, right: 0 } : libre(), goal = { ...free, ...toma() }, e = goal.e; delete goal.e;
  if (!view || e > 90 || (u !== null && u - E.muestra < 60)) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? 60 : e) * dt); for (const [key, val] of Object.entries(goal)) view[key] = view[key] == null ? val : view[key] + (val - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3.2); const q = calm ? 0 : shake * shake * 0.12, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, tilt: view.tilt, dist: view.dist }, view); camera.updateMatrixWorld();
}

// ---------- Lo que se lee ----------
const porque = (v, r, c) => (r.por === 2 ? T("Salieron dos iguales", "Two in a row") : c ? T(`Era el ${R.letra(c.n, v.corta)}`, `It was ${R.letra(c.n, v.corta)}`) : "");
function script(v, t, mv) {
  const yo = me(); if (ended) return; if (!v) return ensayo ? undefined : say(""); if (paused()) return say(T("Pausa", "Paused"));
  if (v.phase === "intro") { if (!mv) return say(""); const r = mv.res; if (u > R.INTRO - 1500) return say(T("¿Listos?", "Ready?"), v.rondas === 1 ? T("Una sola ronda", "Just one round") : T(`Son ${v.rondas} rondas`, `${v.rondas} rounds`)); if (mv.paso === "golpe") return say(r.tipo === "falla" ? T("No era: se lleva la pila", "Wrong slap: takes the pile") : T("El último se lleva la pila", "Last one takes the pile"), porque(mv, r, mv.carta), "malo"); const si = mv.carta && t && R.coincide(mv) && guionS.m + R.LISTA > mv.carta.at ? R.coincide(mv) : 0; return say(si === 2 ? T("¡Dos iguales! También se pega", "Two in a row! Slap too") : si ? T("¡Es el número! ¡Pega!", "That's the number! Slap!") : mv.k > 3 && mv.corta ? T("También con dos iguales seguidas", "Two in a row counts too") : T("Pega si la carta es el número", "Slap when the card matches the count"), si ? "" : T("Mira la cuenta y la carta", "Watch the count and the card"), si ? "mio" : ""); }
  if (v.phase === "lista") { if (al(`r${v.ronda}`, t - v.at, 250)) { audio.efecto("ronda"); big(v.duelo ? T("¡Desempate!", "Tiebreaker!") : v.rondas > 1 ? T(`Ronda ${v.ronda}`, `Round ${v.ronda}`) : T("¡A pegar!", "Get ready!"), 1.6); } return say(v.duelo ? T("¡Desempate!", "Tiebreaker!") : T(`Ronda ${v.ronda} de ${v.rondas}`, `Round ${v.ronda} of ${v.rondas}`), v.duelo ? v.duelo.map(arroba).join(" · ") : T("Gana quien se quede sin cartas", "First to run out of cards wins")); }
  if (v.phase === "fin") { const g = v.players.findIndex((p) => p.lugar === 1 && p.in); if (v.gana >= 0) { if (al("fin", t - v.at, 0)) { audio.ponte("nada"); audio.efecto("fin"); for (let j = 0; j < 5; j++) setTimeout(() => brillos(v.gana === yo ? V(0, 2, L.B) : cabeza(guys[v.gana]), 22, CONFETI, { up: 5, spread: 3, size: 0.36, life: 1.3 }), j * 420); } return say(v.gana === yo ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(v.gana)}!`, `${arroba(v.gana)} wins!`), v.duelo ? T("Ganó el desempate", "Won the tiebreaker") : ""); } return say(g === yo ? T("¡Ganaste esta ronda!", "You won this round!") : T(`La ronda es de ${arroba(g)}`, `${arroba(g)} takes the round`), v.duelo ? T("Van empatados: otra solo entre ellos", "It's a tie: one more between them") : T("3, 2 y 1 puntos a quienes menos cartas tienen", "3, 2 and 1 points to the fewest cards")); }
  const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), T("Se cuenta otra vez desde 1", "The count starts over at 1")); }
  if (v.paso === "golpe") { const r = v.res, c = v.carta; if (r.tipo === "nadie") return say(T("¡Nadie le pegó!", "Nobody slapped!"), porque(v, r, c)); const n = T(r.n === 1 ? "Se lleva 1 carta" : `Se lleva ${r.n} cartas`, r.n === 1 ? "Takes 1 card" : `Takes ${r.n} cards`), tu = T(r.n === 1 ? "Te llevas 1 carta" : `Te llevas ${r.n} cartas`, r.n === 1 ? "You take 1 card" : `You take ${r.n} cards`); if (r.tipo === "falla") return say(r.i === yo ? T("¡No era!", "Wrong one!") : T(`${arroba(r.i)} le pegó y no era`, `${arroba(r.i)} slapped the wrong one`), r.mal >= 0 ? T(`Cayó en el amago de ${r.mal === yo ? "ti" : arroba(r.mal)} · +${r.n}`, `Fell for ${r.mal === yo ? "your" : `${arroba(r.mal)}'s`} fake · +${r.n}`) : r.i === yo ? tu : n, "malo", color(r.i)); return say(r.i === yo ? T("Llegaste al último", "You were last") : T(`${arroba(r.i)} llegó al último`, `${arroba(r.i)} was last`), r.i === yo ? tu : n, "malo", color(r.i)); }
  const chico = v.sub ? T("Nadie tiene cartas: gana el primero que pegue", "No cards left: first to slap wins") : v.ultima ? T("Último manotazo: gana quien tenga menos cartas", "Last slap: fewest cards wins") : yo >= 0 && v.players[yo].in && v.players[yo].m === 0 ? T("¡Sin cartas! Sálvate del siguiente y ganas", "No cards! Survive the next slap to win") : v.corta ? T("El número de la cuenta, o dos iguales", "The count, or two in a row") : T("Pega si la carta es el número", "Slap when the card is the count");
  if (yo >= 0 && !v.players[yo].in) return say(T("¡Desempate!", "Tiebreaker!"), v.duelo.map(arroba).join(" · ")); return say(v.sub ? T("¡Muerte súbita!", "Sudden death!") : v.ultima ? T("¡El último!", "Last one!") : v.duelo ? T("Desempate", "Tiebreaker") : T(`Ronda ${v.ronda} de ${v.rondas}`, `Round ${v.ronda} of ${v.rondas}`), chico);
}
let cuentaK = "";
function letreros(v, t) {
  const cine = u !== null && u < E.muestra, play = v?.phase === "play" && !cine && !ended, c = play ? v.carta : null, sale = c && t >= c.at - 20 && !(v.paso === "golpe" && t - v.at > 1100), C = $("cuenta"), W = innerWidth, puestos = [], lista = [], top = $("say").hidden ? 8 : $("say").getBoundingClientRect().bottom + 3;
  // La cuenta, pegada a la carta: se comparan de un vistazo
  C.hidden = !play || !(sale || v.paso === "tira"); if (!C.hidden) { const txt = sale ? (c.o && v.paso === "tira" ? "?" : R.letra(c.n, v.corta)) : c?.a ? (c.o ? "?" : R.letra(c.n - 1, v.corta)) : "", si = sale && v.paso === "golpe" && v.res.por > 0 && v.res.tipo !== "falla", k = `${sale ? c.k : ""}${txt}${si}`; if (k !== cuentaK) { cuentaK = k; pon(C.firstChild, txt); C.className = `${si ? "si" : ""}${txt === "?" ? " oculta" : ""}`; C.classList.toggle("vacia", !txt); void C.offsetWidth; if (sale && !si) C.classList.add("late"); } const s = TAM(), h = C.offsetHeight / 2, lean = Math.min(PI / 2, L.tilt + 0.28), [x, y] = L.ancho ? project(V(-s * 0.5 - 0.85, ALTO + 0.5, L.zc)) : project(V(0, ALTO + 0.05 + Math.cos(lean) * 1.45 * s, L.zc - Math.sin(lean) * 0.78 * s)).map((q, k) => q - (k ? h + 9 : 0)); C.style.setProperty("--at", `translate(${x}px,${y}px) translate(-50%,-50%)`); }
  const P = $("pila"), n = play && !v.practica ? (v.paso === "golpe" ? (v.res.i >= 0 ? (t - v.at < 1100 ? v.res.n : 0) : v.pila) : v.pila + (sale ? 1 : 0)) : 0; P.hidden = n < 2; if (!P.hidden) { pon(P, T(`Pila: ${n}`, `Pile: ${n}`)); const s = TAM(), [x, y] = project(L.ancho ? V(s * 0.5 + 0.75, ALTO + 0.3, L.zc) : V(s * 0.5 + 0.5, ALTO + 0.2, L.zc + s * 0.62)); P.style.setProperty("--at", `translate(${Math.min(x, W - P.offsetWidth / 2 - 6)}px,${y}px) translate(-50%,-50%)`); }
  const golpe = play && v.paso === "golpe" ? v.res : null;
  tags.forEach((g, i) => {
    const w = guys[i]; if (ended && w.podio) { const [x, y] = w.atras ? project(cabeza(w, 2.02, a1)) : project(a1.copy(w.podio).add(V(0, 0, 0.5))), q = enPodio(g, x, w.atras ? y - g.offsetHeight : y); if (q) lista.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, orden: w.atras ? 1 : 0 }); return; }
    g.hidden = cine || i === me() || ended; if (g.hidden) return; const p = v?.players[i]; pon(g.children[1], p && !v.practica && p.in && v.phase !== "lista" ? String(p.m) : ""); const r = golpe?.orden.find(([j]) => j === i); pon(g.children[2], golpe ? (golpe.tipo === "falla" && golpe.i === i ? T("No era", "Wrong") : golpe.i === i ? T("Último", "Last") : r ? seg(r[1]) : "") : v?.phase === "fin" && p?.in && !v.duelo && p.pts ? `+${p.pts}` : ""); g.classList.toggle("malo", golpe?.i === i); g.classList.toggle("gana", golpe?.gana === i || (v?.phase === "fin" && p.lugar === 1 && p.in)); g.classList.toggle("ya", Boolean(play && v.paso === "tira" && v.g.some(([j]) => j === i))); g.classList.toggle("ido", Boolean(v && p && !p.in && !v.practica));
    const a = g.offsetWidth, h = g.offsetHeight, m = g.children[1].textContent ? g.children[1].offsetWidth + 3 : 0, [x, y] = project(cabeza(w, 2.16, a1)); lista.push({ g, i, x: clamp(x - m / 2, a / 2 + 3, W - a / 2 - m - 3), y: y - h, w: a + m * 2, h, orden: 1 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => { for (let k = 0; k < 5; k++) { const o = puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 3 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!o) break; q.y = ended && o.y < q.y ? o.y + o.h + 3 : o.y - q.h - 3; } if (!ended && q.y < top) q.y = top; puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`); });
}
/** Abajo: cuántas te quedan y el botón (que es toda la pantalla). */
function controles(v, t, m) {
  const yo = me(), p = v?.players[m ? guionS?.A : yo], on = yo >= 0 && !ended && Boolean(p) && (v.phase !== "intro" || m); $("abajo").hidden = !on; malo.muestra(on && !m && Boolean(v.maldad) && v.phase === "play"); if (!on) return; const golpe = v.phase === "play" && v.paso === "golpe" ? v.res : null, r = golpe?.orden.find(([j]) => j === (m ? guionS.A : yo));
  pon($("mio").children[1], v.practica ? T("Práctica", "Practice") : v.phase === "lista" || m ? "" : p.in ? T(p.m === 1 ? "1 carta" : `${p.m} cartas`, p.m === 1 ? "1 card" : `${p.m} cards`) : T("Mirando", "Watching")); $("mio").classList.toggle("cero", v.phase === "play" && !v.practica && p.in && p.m === 0); pon($("mio").children[2], r ? seg(r[1]) : v.phase === "fin" && p.in && !v.duelo ? T(`+${p.pts} puntos`, `+${p.pts} points`) : p.mejor && !v.practica ? T(`Tu mejor: ${seg(p.mejor)}`, `Your best: ${seg(p.mejor)}`) : "");
  const toca = v.phase === "play" && v.paso === "tira" && Boolean(v.carta) && p.in && !m && t >= v.wait; $("pegar").classList.toggle("no", !toca && !m); pon($("pegar").firstChild, m ? T("Aquí pegas", "Slap here") : T("¡Pega!", "Slap!")); $("pegar").classList.toggle("muestra", Boolean(m && v.paso === "tira" && v.g.some(([j]) => j === guionS.A)));
  if (v.maldad && !m) { const za = Math.max(zya, p.za); if (malo.pide()) { malo.hecho(); if (t >= za) amaga(); } malo.pinta(false, !toca || t < za, clamp((za - t) / R.AMAGO)); }
}

// ---------- El podio ----------
function podium() {
  const v = room.view, rank = room.places ?? R.places(v); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(p.score === 1 ? "1 punto" : `${p.score} puntos`, p.score === 1 ? "1 point" : `${p.score} points`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name));
  const rap = v.players.map((p, i) => [p.mejor ?? 1e9, i]).sort((a, c) => a[0] - c[0])[0], rapido = rap[0] < 1e9 ? [el("p", { textContent: T(`⚡ El manotazo más rápido: ${arroba(rap[1])}, ${seg(rap[0])}`, `⚡ Fastest slap: ${arroba(rap[1])}, ${seg(rap[0])}`) })] : [];
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), list, ...rapido, ...renglonMalo({ T, view: v, arroba, hizo: (k, s) => T(`${s ? "engañaron" : "engañó"} a ${k} con ${s ? "sus amagos" : "su amago"}`, `fooled ${k} with a fake`) }), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["say", "big", "cuenta", "pila", "abajo"]) $(id).hidden = true; malo.muestra(false); document.documentElement.classList.add("fin-juego"); $("panel").hidden = false; said = ""; entra.destello("#ffe9b0", 0.7); view = null; mundo.escena(true); for (const g of guys) g.m.root.visible = g.m.brazo.root.visible = false;
  const atras = n - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.15), ancho = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.15 + 1.3 : 1.7, centroX = atras === 1 ? -1 : atras % 2 ? -0.6 : 0; if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, mundo.caja(ancho, 1.9, 1.2, centroX, 0.95, -2.3), "#6b4428", 0.035); mundo.pon(d, mundo.caja(ancho + 0.14, 0.14, 1.36, centroX, 1.92, -2.3), "#c99a3c", 0.02); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], alto = k < 3 ? [1.25, 0.82, 0.55][k] : 1.99, x = k < 3 ? [0, -1.75, 1.75][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2;
    if (k < 3) { const d = new THREE.Group(), r = 0.82; mundo.pon(d, mundo.cyl(r, r + 0.1, alto - 0.1, 0, (alto - 0.1) / 2, 0, 34), ["#b4362c", "#1f6a60", "#1f6a60"][k], 0.03); mundo.pon(d, mundo.junta([mundo.cyl(r + 0.05, r + 0.05, 0.12, 0, alto - 0.06, 0, 34), mundo.cyl(r + 0.15, r + 0.15, 0.12, 0, 0.06, 0, 34)]), "#ffc53a", 0.018); d.position.set(x, 0, z); scene.add(d); podio.push(d); }
    g.podio = V(x, alto, z); g.atras = k > 2; g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(TALLA); g.root.rotation.set(0, k < 3 ? [0, 0.25, -0.25][k] : 0, 0); g.anima(k === 0 ? "dance" : k < 3 ? "wave" : "idle"); g.cara(k === 0 ? "happy" : k === n - 1 ? "cry" : "open");
  });
  jefe.root.position.set(-3.1, 0, -1.2); jefe.root.visible = ancha() && n < 4; jefe.anima("cheer"); jefe.cara("happy"); audio.ponte("calma"); audio.volumen(0.12); audio.efecto("ganas"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, 3.2, 1.2), 24, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000); if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- El ciclo ----------
let last = 0;
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !L) return; sienta(); const ya = now(); if (ensayo && !playing()) { let w; while ((w = R.wakeAt(ensayo)) !== null && w <= ya) R.advance(ensayo, ya); }
  const v = playing() ? base : ensayo ? R.view(ensayo) : null, t = ya; pintado = t; entrada(v, t); const mm = v && u !== null && u >= E.muestra ? guion(u - E.muestra) : null, w = mm ? mm[0] : v, h = mm ? mm[1] : t;
  // La hora en que ESTE teléfono enseña la carta: de aquí se mide tu reacción
  if (!mm && v?.phase === "play" && v.carta && v.paso === "tira" && t >= v.carta.at && vio.k !== v.carta.k) { antes = vio; vio = { k: v.carta.k, t }; }
  mundo.nueva(); let furia = 0; if (ended) { guys.forEach((g) => g.update(dt)); jefe.update(dt); } else {
    const juego = w && !(u !== null && !mm); if (juego && !paused()) momentos(w, h, mm ? "m" : ""); gente(juego ? w : null, h, ms, paused() ? 0 : dt); if (juego) cartas(w, h, dt); manos(juego ? w : null, h, ms, paused() ? 0 : dt); if (juego && w.phase === "play" && w.paso === "golpe" && w.res.i >= 0) furia = h - w.at > 700 ? 1 : 0.3; if (u !== null && u > E.jefe + 1300 && u < E.muestra) furia = 1;
  } mundo.lista(); frameCamera(dt); script(v, t, mm?.[0]); if (ensayo && !playing() && v) waiting(); controles(mm ? w : u === null ? v : null, h, Boolean(mm)); letreros(mm ? w : v, h); mundo.mueve(paused() ? 0 : dt, ms, furia); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("abajo").hidden = true; malo.muestra(false); $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se sube a la tarjeta de video mientras carga: así nada se traba a media partida. */
const calienta = async () => { await stage.calienta(crew, [jefe, ...guys], mundo.dibujos); view = null; };

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 4` = más rápido para revisar. */
let ritmo = Number(HASH.get("ritmo")) || 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(","), maldad = malDePrueba(), m = { t: "s", me: own, maldad, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5].slice(0, names.length), prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.forEach((s, i) => (s.here = i === Math.max(0, own))); sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, rondas: Number(HASH.get("rondas")) || 2, maldad }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return false; send(); return true; }; globalThis.__s = s;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => { if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (any) send(); solos(s, t, entraJ); }, 8);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); await document.fonts?.load('60px "Lilita One"').catch(() => {}); mundo = crearMundo(stage); jefe = c.crear({ color: "#f0d48a", ropa: TRAJES.hawkins.ropa }); scene.add(jefe.root); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get base() { return base; }, get ensayo() { return ensayo; }, get guys() { return guys; }, get L() { return L; }, get vio() { return vio; }, stage, project, R, pega, hora: () => pintado, get mundo() { return mundo; }, get u() { return u; }, set ritmo(k) { hora(); ritmo = k; } };
