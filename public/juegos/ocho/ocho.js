// «El ocho loco de Law»: dibujo, control y sonido. Las reglas (las mismas de la sala) están en ocho-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&yo=2][&lag=160][&bucle=1][&ya=1][&espera=1][&rondas=1][&cartas=7][&acumula=0][&siete=1][&vistas=0][&a=@uno,@dos]   en este aparato, sin guardar nada, contra las computadoras
// Aquí no se decide nada: todo sale de lo que manda la sala y de la hora. Cada carta que vuela sale de `hechos` (qué pasó y a qué hora). Las cartas de los demás NO llegan; solo a OBS le llegan las de todos (`v.todas`).
import * as THREE from "three";
import * as R from "./ocho-reglas.js";
import * as audio from "./ocho-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { noCargo } from "../motor/carga.js";
import { ponTeclas } from "../motor/teclas.js";
import { crearBots } from "./ocho-bot.js";
import { acomoda, ALTO, BANCO, COLOR, crearMundo, elegida, imagen } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle") || (DEMO && HASH.has("ver")), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), PI = Math.PI, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, copia = (x) => JSON.parse(JSON.stringify(x));
const CONFETI = ["#ffc53a", "#fff1b8", "#5fc4ff", "#6cc24a", "#ffffff"], TONO = [T("Rojo", "Red"), T("Azul", "Blue"), T("Verde", "Green"), T("Amarillo", "Yellow")];
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, TALLA = 0.9;
let mundo, crew, law, guys = [], tags = [], podio = [], L = null, shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a1 = V(), a2 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false, visto = 0, base = null, pintado = 0;
/** `mia` = la que acabo de echar y la sala todavía no confirma: { c, o, t0, de, tn } · `pide` = estoy escogiendo color o con quién cambio: { tipo, c }. */
/** `pre` = la que dejé lista para cuando me toque · `tomo` = ya pedí una carta y la sala no contesta: mientras, no se echa otra. */
let mia = null, pide = null, tomando = 0, tomo = null, pre = null, turnoK = "", turnoMs = 0;
const now = () => real(), paused = () => Boolean(room?.pausedAt), me = () => (MIRA ? -1 : (room?.me ?? -1)), playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "", ancha = () => innerWidth >= innerHeight;
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); if (suena.size > 2500) suena.clear(); return vivo && e - ms < tarde; };
const lleva = (v, t) => Math.max(0, t - v.desde);

// ---------- La mesa y la gente ----------
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root); $("tags").replaceChildren(); guys = []; tags = [];
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i), g = Object.assign(crew.crear({ color: c, ropa: TRAJES.corazon.ropa, traje: s.traje }), { i, sit: null, flip: 0, anim: null, echado: 0 }); g.root.visible = false; scene.add(g.root); guys.push(g);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name), el("em"), el("i", { hidden: true })); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
  }); $("tags").className = guys.length > 6 ? "muchos" : ""; L = null; sienta();
}
/** Lo que queda de pantalla para la mesa: sin el letrero de arriba, los nombres ni tus cartas. */
function libre() { const top = (innerHeight < 480 ? 44 + 30 : 64 + 46) + (parseFloat(getComputedStyle($("top")).marginTop) || 8) - 8, b = $("abajo"), bottom = me() >= 0 && !ended ? (b.hidden ? 232 : b.offsetHeight) + 2 : 8; return { top: Math.min(top, innerHeight * 0.3), bottom: Math.min(bottom, innerHeight * 0.5), left: 6, right: 6 }; }
/** Cada quien a su lugar: la mesa toma la forma de la pantalla. */
function sienta() {
  if (!guys.length) return; const f = libre(), w = innerWidth - 12, h = innerHeight - f.top - f.bottom, key = `${guys.length}|${ancha()}|${Math.round(w / 30)}|${Math.round(h / 45)}`; if (L && L.key === key) return; L = acomoda(guys.length, me(), ancha(), { w, h }); L.key = key; mundo.ponMesa(L); view = null;
  guys.forEach((g, i) => { g.sit = L.sitios[i]; g.root.position.set(g.sit.x, BANCO, g.sit.z); g.root.rotation.set(0, g.sit.ry, 0); g.root.scale.setScalar(TALLA * g.sit.s); }); law.root.position.copy(L.tesoro); law.root.scale.setScalar(1.02);
}

// ---------- Textos ----------
let said = ""; function say(text, small = "", clase = "", c = "") { const k = text + small + clase + c; if (k === said) return; said = k; $("say").style.setProperty("--c", c || "transparent"); $("say").hidden = !text; $("say").className = `${clase}${innerWidth < 600 && /\S{15}/.test(text) ? " largo" : ""}`; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.1, tono = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.color = tono; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; }, pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
function pop(text, at, clase = "") { const [x, y] = Array.isArray(at) ? at : project(at), p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${clamp(x, w, innerWidth - w)}px`); p.style.setProperty("--y", `${Math.max(90, y)}px`); p.addEventListener("animationend", () => p.remove()); }
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at, clase });
function pintaGlobos() {
  const usados = new Set(), techo = $("say").hidden ? 50 : $("say").getBoundingClientRect().bottom + 2; for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = Array.isArray(at) ? at : project(at), w = g.offsetWidth / 2 + 5, h = g.offsetHeight; g.style.setProperty("--at", `translate(${clamp(x, w, innerWidth - w)}px,${Math.max(techo + h, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [], wins = prizes(room.stakes?.prizes), nota = (textContent) => el("div", { className: "premio", textContent });
  if (b.length && !(OBS && wins.length)) wins.push(nota(`${b.map((n, i) => `${i + 1}.º +${n}`).join(" · ")} Berries`)); if (OBS) { wins.splice(1); wins.unshift(nota("Entra a oharatcg.com​/juegos")); }
  const ver = me() >= 0 && !room.error ? [nota(T("En tu turno, echa una carta del mismo color o del mismo número. Gana quien se quede sin cartas… pero cuando te quede una, ¡grita «¡Última!» antes de que te cachen!", "On your turn, play a card with the same color or number. First to run out of cards wins… but when you're down to one, shout “Last one!” before someone catches you!")), el("button", { className: "b oro", type: "button", textContent: T("Qué hace cada carta", "What each card does"), onclick: () => ayuda() })] : [];
  wait.replaceChildren(...wins, ...(room.error ? [nota(room.error)] : []), ...ver);
}

// ---------- Hojas: qué hace cada carta, y lo que se puede decir ----------
let hoja = null; const cierra = () => { hoja?.remove(); hoja = null; }; function abre(...kids) { cierra(); hoja = el("div", { className: "hoja", role: "dialog", ariaModal: "true" }, el("div", {}, ...kids)); hoja.addEventListener("pointerdown", (e) => e.target === hoja && cierra()); document.body.append(hoja); }
function ayuda() {
  const v = room?.view, acumula = v ? v.acumula : true, siete = v?.siete, f = (cs, t, d) => el("div", {}, el("span", {}, ...cs.map((c) => el("img", { src: imagen(c), alt: "" }))), el("section", {}, el("b", { textContent: t }), el("p", { textContent: d })));
  abre(el("h2", { textContent: T("Qué hace cada carta", "What each card does") }), el("div", { className: "manos" },
    f([5, 16 + 5], T("Color o número", "Color or number"), T("Echa una del mismo color o del mismo número que la de arriba. Si no tienes, tomas una.", "Play one with the same color or number as the top card. If you can't, draw one.")),
    f([32 + 10], T("+2: toma dos", "+2: draw two"), acumula ? T("Quien sigue toma dos y pierde su turno… a menos que conteste con otro +2 o con un +4: entonces se juntan y se las come el que sigue.", "The next player draws two and loses their turn… unless they answer with another +2 or a +4: then it piles up on whoever's next.") : T("Quien sigue toma dos y pierde su turno.", "The next player draws two and loses their turn.")),
    f([48 + 11], T("Reversa", "Reverse"), T("Se juega para el otro lado. Si son dos, vuelves a tirar.", "Play goes the other way. With two players, you go again.")), f([16 + 12], T("¡Te salto!", "Skip!"), T("Quien sigue pierde su turno.", "The next player loses their turn.")),
    f([72], T("El 8 loco", "Crazy 8"), T("Se echa cuando quieras y escoges el color.", "Play it any time and pick the color.")), f([77], T("El 8 loco +4", "Crazy 8 +4"), T("Escoges el color y quien sigue toma cuatro.", "Pick the color and the next player draws four.")),
    ...(siete ? [f([7], T("El 7 cambia manos", "7 swaps hands"), T("Escoges a alguien y cambian todas sus cartas.", "Pick someone and swap all your cards."))] : []), f([null], T("¡Última!", "Last one!"), T("Cuando te quede una carta, grita «¡Última!». Si se te pasa y alguien te cacha, tomas dos.", "When you're down to one card, shout “Last one!”. If you forget and someone catches you, draw two."))), el("button", { className: "b oro", type: "button", textContent: T("Listo", "Got it"), onclick: cierra }));
}
const FRASES = [[T("¡Ja, ja, ja!", "Ha ha ha!"), "happy", "dance"], [T("¡Me las vas a pagar!", "You'll pay for that!"), "cat", "idle"], [T("¡Bien jugado!", "Well played!"), "happy", "wave"], [T("¡Nooo!", "Nooo!"), "cry", "panic"], [T("Ya no traigo ese color…", "I'm out of that color…"), "blink", "idle"], [T("¡Hoy gano yo!", "Today I win!"), "stars", "cheer"]];
function charla() { abre(el("h2", { textContent: T("Di algo", "Say something") }), el("div", { className: "frases" }, ...FRASES.map(([t], k) => el("button", { type: "button", textContent: t, onclick: () => { cierra(); sala.jugada({ e: k }); } })))); }
$("ayuda").onclick = () => ayuda(); $("ayuda").setAttribute("aria-label", T("Qué hace cada carta", "What each card does"));

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const antesK = seats.key; seats(); if (vivo && antesK !== seats.key) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(1), 4, { size: 0.7 }); } }); $("espera").hidden = false; $("abajo").hidden = true; waiting(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); base = m.view; if (pide && (base.turno !== me() || base.tn !== pide.tn)) pide = null; if (tomo && (base.tn !== tomo.tn || base.saco !== null || base.paso !== "turno")) tomo = null; if (seenPhase !== base.phase) { const antes = seenPhase; seenPhase = base.phase; phase(base, antes); }
  if (base.phase !== "intro" && base.hn < visto) { visto = base.hn; inicio.clear(); mia = null; misK = ""; } // la sala se reinició y va unos segundos atrás
  // La sala no aceptó la mía (llegó tarde, o ya había tomado otra): los controles regresan luego luego
  if (mia && !base.hechos.some((h) => h.k > visto && h.h === "echa" && h.i === me() && h.c === mia.c) && (base.tn !== mia.tn || base.paso !== "turno" || (base.saco !== null && base.saco !== mia.c))) { mia = null; misK = ""; }
}
/** Llegó solo lo que dijo alguien. */
function pedacito({ e }) { if (base?.players[e[0]]) base.players[e[0]].e = { g: e[1], t: e[2] }; }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.05 : 0.26); pide = null; cierra(); }
function phase(v, antes) {
  countdown = 9; tags.forEach((t) => t.classList.remove("out")); if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.28); }
  if (v.phase === "lista") { mundo.limpia(); mia = null; inicio.clear(); colores.clear(); visto = v.hn; audio.ponte("mesa"); audio.volumen(0.24); } if (v.phase === "play" && (!antes || antes === "intro")) { visto = v.hn; audio.ponte("mesa"); audio.volumen(0.24); }
  if (v.phase === "over") { ended = true; cierra(); setTimeout(podium, antes ? 300 : 0); }
}

// ---------- Lo que va volando ----------
const VUELA = 400, inicio = new Map(), colores = new Map(); let colorV = 0, K = "";
/** Cuándo empezó aquí eso que pasó (lo mío empieza al tocar; lo de los demás, cuando llegó, para que se vea completo). */
const desde = (h) => inicio.get(K + h.k) ?? h.t;
/** Cuántas de esas cartas ya llegaron a la mano de esa persona. */
const llegaron = (h, t) => clamp(Math.floor((t - desde(h) - VUELA) / R.CADA) + 1, 0, h.n);
/** Las que tiene, sin contar las que todavía vienen volando. */
function tieneYa(v, i, t) { if (v.phase === "play" && v.paso === "reparte") return repartidas(v, i, t); let n = v.players[i].n; for (const h of v.hechos) if (h.h === "toma" && h.i === i && t - desde(h) < 3500) n -= h.n - llegaron(h, t); return Math.max(0, n); }
const orden = (v) => { const l = v.players.flatMap((p, i) => (p.in ? [i] : [])), k = l.indexOf(v.turno); return l.map((_, q) => l[(k + q) % l.length]); };
/** Al repartir: cada cuánto sale una, y cuántas lleva cada quien. */
const ritmo0 = (v) => Math.max(20, (v.sig - v.desde - 1300) / Math.max(1, v.players.reduce((a, p) => a + p.n, 0)));
function repartidas(v, i, t) { const l = orden(v), k = l.indexOf(i), r = ritmo0(v), van = Math.floor((lleva(v, t) - 200 - 300) / r); return k < 0 ? 0 : clamp(Math.floor((van - k) / l.length) + 1, 0, v.players[i].n); }

// ---------- La entrada ----------
/** Tomas: el submarino con el nombre · Law · una mano de muestra completa, jugada con las reglas de verdad, y 3, 2, 1. */
const E = { law: R.TOMAS.lugar, muestra: R.TOMAS.lugar + R.TOMAS.law }, entra = crearEntrada(), PRISA = 1.3; let u = null, guionS = null;
/** Quiénes juegan la muestra: tú (o la primera persona) y hasta dos más, repartidos en la mesa. */
function actores(n) { const A = me() >= 0 ? me() : 0; return n === 2 ? [A, 1 - A] : [A, (A + Math.ceil(n / 3)) % n, (A + Math.ceil((2 * n) / 3)) % n]; }
function guion(m) {
  const n = room.seats.length, l = actores(n), key = `${n}${l}`; if (!guionS || guionS.key !== key || m < guionS.m - 300) {
    const s = R.create(n, 1, 1000 - R.INTRO, { level: 2 }); R.advance(s, 1000); s.players.forEach((p, i) => (p.in = l.includes(i))); R.advance(s, s.sig); const [A, B, D] = l, r = (v) => v, a = (v) => 16 + v, g = (v) => 32 + v;
    for (const p of s.players) p.m = []; s.players[A].m = [a(2), r(R.MAS2), R.LOCO, g(4)]; s.players[B].m = [r(2), g(1), g(6), 48 + 3]; if (D !== undefined) s.players[D].m = [r(3), r(1), g(3), 48 + 1]; s.pila = [a(5)]; s.color = 1; s.turno = A; s.desde = s.at; s.sig = s.at + 1900; guionS = { s, key, m, A, B, D };
  }
  const g = guionS, s = g.s; g.m = m; const t = s.at0 ?? (s.at0 = s.desde), h = t + m * PRISA; let w, tope = 0;
  while (tope++ < 90) {
    if (s.phase === "play" && s.paso === "turno" && h >= s.desde + 360) { const i = s.turno, p = s.players[i], at = s.desde + 360; if (i === g.A && p.m.length === 2 && !p.dijo) R.move(s, i, { u: 1 }, at); const c = p.m.find((c) => R.queda(s, c)); R.move(s, i, c === undefined ? { k: s.tn, j: "t" } : { k: s.tn, j: "c", c, o: 2 }, at); continue; }
    w = R.wakeAt(s); if (w === null || w > h || s.phase === "fin") break; R.advance(s, h);
  }
  return [R.para(R.view(s), MIRA ? R.TODAS : g.A), h];
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, R.INTRO); if (u === null) { if (antes !== null && !ended) mundo.mesaVe(true); return; }
  entra.pinta(u, { cine: E.muestra, titulo: { de: 300, a: E.law - 100, chico: T("El ocho loco", "Law's"), grande: T("de Law", "Crazy Eights") }, fichas: [{ de: E.law + 250, a: E.muestra - 80, chico: T("El Cirujano de la Muerte", "The Surgeon of Death"), grande: "Trafalgar Law" }] });
  mundo.mesaVe(u < E.law || u >= E.muestra); if (entra.pasa("sonar", u, 200)) audio.efecto("sonar"); if (entra.pasa("law", u, E.law)) { entra.destello("#bfe8ff", 0.5); audio.efecto("toma"); } if (entra.pasa("room", u, E.law + 800)) { law.gesto("arriba", 1.1); audio.efecto("room"); mundo.abreRoom("#4cc3ff"); big("ROOM", 1.2, "#8fe0ff"); } if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.4); audio.ponte("mesa"); visto = 0; inicio.clear(); colores.clear(); colorV = 1; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, R.INTRO - 2100 + k * 700)) { big(String(3 - k), 0.65); audio.efecto("cuenta"); }
}

// ---------- Lo que acaba de pasar ----------
const cabeza = (g, alto = 1.95, out = V()) => out.set(0, alto, 0).multiplyScalar(g.root.scale.x).add(g.root.position);
/** Dónde salen los avisos de esa persona: sobre su cabeza, o sobre mis cartas si soy yo. */
const sobre = (i, alto = 1.5) => (i === me() ? [innerWidth / 2, innerHeight - $("abajo").offsetHeight - 30] : cabeza(guys[i], alto));
const anima = (i, a, cara, ms) => { if (guys[i]) guys[i].anim = { a, cara, hasta: performance.now() + ms }; };
function novedades(v, t, muestra) {
  const yo = muestra ? -9 : me(); for (const h of v.hechos) {
    if (h.k <= visto) continue; visto = h.k; if (!vivo || t - h.t > 1500) { if (h.h === "echa" && h.i === yo) mia = null; inicio.set(K + h.k, h.t); continue; }
    const propia = h.h === "echa" && h.i === yo && mia && mia.c === h.c; inicio.set(K + h.k, propia ? mia.t0 : Math.max(h.t, t - 30)); if (propia) inicio.set(`${K}${h.k}de`, mia.de); if (h.h === "echa" && h.i === yo) mia = null;
    const e = t - desde(h), luego = (ms, f) => setTimeout(f, Math.max(0, ms - e) / (muestra ? PRISA : 1));
    if (h.h === "echa") {
      const v0 = R.val(h.c), loco = R.loco(h.c), mas = h.c === R.LOCO4 || (!loco && v0 === R.MAS2); if (!propia) audio.efecto("carta", 0.8);
      luego(VUELA, () => { const at = mundo.centro(PILA.u, PILA.v, 0.3); mundo.golpea(loco ? 1 : 0.6); audio.efecto(mas || loco ? "fuerte" : "pone"); if (mas || loco || v0 > 9) { shake = Math.max(shake, mas ? 0.55 : 0.35); mundo.dibujo("pega", at, { de: 0.8, a: 2.6, vida: 0.24, detras: false }); } if (loco) { law.gesto("arriba", 0.8); mundo.abreRoom(h.o ? COLOR[h.o] : "#ff8a4c"); audio.efecto("room"); big(`¡${TONO[h.o]}!`.replace(/^¡/, EN ? "" : "¡"), 1, COLOR[h.o]); } brillos(at, loco ? 26 : 8, [COLOR[h.o], "#fff3c4"], { up: 3, spread: loco ? 3.4 : 1.6, size: 0.28 }); });
      if (mas || v0 > 9) anima(h.i, "cheer", "happy", 1300);
    }
    if (h.h === "salta") { luego(VUELA + 60, () => { audio.efecto("salta"); mundo.dibujo("no", cabeza(guys[h.i], h.i === yo ? 1.2 : 1.2).add(V(0, 0, 0.7)), { de: 0.5, a: 1.5, vida: 0.95, giro: 0, detras: false }); pop(T("¡Te salto!", "Skipped!"), sobre(h.i), h.i === yo ? "yo" : ""); if (h.i === yo) navigator.vibrate?.(80); }); anima(h.i, "panic", "ouch", 1700); }
    if (h.h === "gira") luego(VUELA + 40, () => { audio.efecto("gira"); mundo.dibujo("gira", mundo.centro(0, 0, 0.7), { de: 0.8, a: 2.7, vida: 0.8, giro: 0, gira: -6 * h.d, detras: false }); big(T("¡Reversa!", "Reverse!"), 0.9); });
    if (h.h === "toma" && h.n) {
      const cae = h.por === 2 || h.por === 4; for (let q = 0; q < Math.min(12, h.n); q++) luego(q * R.CADA, () => audio.efecto("carta", 0.6)); if (cae) { luego(120, () => { audio.efecto("mas"); shake = Math.max(shake, 0.3 + Math.min(0.7, h.n * 0.06)); pop(`+${h.n}`, sobre(h.i), h.i === yo ? "yo mal" : "mal"); mundo.llora(cabeza(guys[h.i], 1.25), 8); if (h.i === yo) navigator.vibrate?.([60, 40, 90]); if (h.n >= 6) big(`+${h.n}`, 1.2, "#ff8a6a"); }); anima(h.i, "panic", h.n > 3 ? "cry" : "ouch", 1900); }
      if (h.por === 1) { const quien = v.hechos.find((x) => x.k === h.k)?.de; luego(0, () => { audio.efecto("cacha"); shake = 0.6; big(h.i === yo ? T("¡Te cacharon!", "Caught!") : T("¡Cachado!", "Caught!"), 1.3, "#ff8a6a"); pop("+2", sobre(h.i), h.i === yo ? "yo mal" : "mal"); if (h.i === yo) navigator.vibrate?.([80, 50, 120]); }); anima(h.i, "panic", "cry", 2000); if (quien >= 0) anima(quien, "dance", "happy", 2000); }
    }
    if (h.h === "ultima") { audio.efecto("ultima"); big(T("¡Última!", "Last one!"), 1.1, "#ffe27a"); mundo.chispas(h.i === yo ? V(0, ALTO + 1, L.B) : cabeza(guys[h.i], 1.5), 16); anima(h.i, "cheer", "stars", 1600); }
    if (h.h === "cambia") { audio.efecto("room"); mundo.abreRoom("#4cc3ff"); law.gesto("arriba", 1); big("¡Shambles!", 1.3, "#8fe0ff"); misK = ""; }
    if (h.h === "baraja") audio.efecto("baraja"); if (h.h === "vuelta") { audio.efecto("sonar"); big(T("¡Última vuelta!", "Last lap!"), 1.6); }
    if (h.h === "gana") { anima(h.i, "dance", "happy", 9000); if (!muestra) { audio.efecto(h.i === yo ? "ganas" : "gana"); for (let j = 0; j < 3; j++) setTimeout(() => brillos(h.i === yo ? V(0, 2, L.B) : cabeza(guys[h.i]), 22, CONFETI, { up: 5, spread: 3, size: 0.34, life: 1.2 }), j * 300); } }
  }
}
/** Sonidos que dependen de la hora. */
function momentos(v, t, k) {
  if (v.phase !== "play") return; const e = lleva(v, t), yo = k ? -9 : me(), id = `${K}${v.ronda}`;
  if (v.paso === "reparte") { if (al(`${id}b`, e, 0)) audio.efecto("baraja"); const r = ritmo0(v), n = v.players.reduce((a, p) => a + p.n, 0), c = Math.floor((e - 200) / Math.max(r, 70)); if (e > 200 && (e - 200) / r < n && al(`${id}c${c}`, 1, 0)) audio.efecto("carta", 0.4); if (al(`${id}v`, e, v.sig - v.desde - 620)) audio.efecto("pone"); }
  if (k) return; const una = v.players.some((p) => p.in && p.n === 1); audio.ponte(una ? "ultima" : "mesa");
  if (v.paso === "turno" && v.turno === yo) { if (al(`t${id}/${v.tn}`, e, 0, 2500)) { audio.efecto("turno"); navigator.vibrate?.(50); } const q = Math.ceil((v.hasta - t) / 1000); if (!mia && q <= 4 && q > 0 && al(`q${id}/${v.tn}/${q}/${v.saco}`, 1, 0)) audio.efecto("tic", q <= 2 ? 2 : 1); }
}

// ---------- La gente ----------
function gente(v, t, ms, dt) {
  const play = v?.phase === "play" || v?.phase === "fin";
  guys.forEach((g, i) => {
    const q = g.sit, p = v?.players[i], own = i === me(), seVe = !own && !(u !== null && u >= E.law && u < E.muestra); g.root.visible = seVe; if (!seVe) return; let anim = "idle", cara = "open", atras = 0; const ge = p?.e && t - p.e.t < 2300 && t >= p.e.t ? FRASES[p.e.g] : null;
    if (ge) { cara = ge[1]; anim = ge[2]; } else if (g.anim && ms < g.anim.hasta) { anim = g.anim.a; cara = g.anim.cara; } else if (play && p.in && p.n === 1) cara = "stars"; else if (play && v.turno === i && v.paso === "turno") cara = lleva(v, t) > 3500 ? "cat" : "open"; else if (play && !p.in) { cara = "blink"; atras = 0.1; } else if (play && p.n > 9) cara = "ouch";
    g.echado += (atras - g.echado) * Math.min(1, dt * 7); g.root.position.set(q.x, BANCO, q.z); g.root.rotation.set(0, q.ry, 0); g.root.rotateX(-g.echado); g.root.scale.setScalar(TALLA * q.s); g.anima(anim); g.cara(cara); g.update(dt);
    if (play && p.in && anim === "idle") for (const [b, f, s] of [["upperL", "foreL", 1], ["upperR", "foreR", -1]]) { turn(g, b, X, -0.72); turn(g, b, Y, -0.16 * s); turn(g, f, X, -0.5); } turn(g, "head", X, -0.3);
  });
}
function jefe(v, t, ms, dt) {
  const p = v?.phase === "play" ? v.paso : ""; let anim = "idle", cara = "cat"; if (u !== null && u < E.muestra) { anim = u > E.law + 1700 ? "wave" : "idle"; cara = u > E.law + 700 ? "happy" : "cat"; } else if (p === "reparte") { law.gesto(Math.floor(lleva(v, t) / 260) % 2 ? "izquierda" : "derecha", 0.3); cara = "wink"; } else if (p === "come") cara = "happy"; if (v?.phase === "fin") { anim = "cheer"; cara = "happy"; } law.anima(anim); law.cara(cara); law.update(dt); if (u === null || u >= E.muestra) turn(law, "head", X, -0.42);
}

// ---------- Cartas ----------
const PILA = { u: 0.57, v: 0.0 }, MAZO = { u: -0.6, v: 0.0 }, revuelto = (k) => [Math.sin(k * 12.9898) * 0.3, Math.sin(k * 78.233) * 0.07, Math.cos(k * 39.42) * 0.06];
/** La mano de alguien en la mesa: de dónde salen y a dónde llegan sus cartas. */
const mano = (i, out = V()) => (i === me() ? out.set(0, ALTO + 0.5, L.B + 1.1) : out.copy(L.sitios[i].manos));
/** Sus cartas, si aquí se pueden ver: al acabar la ronda, o en OBS. */
const suyas = (v, i) => v.players[i].c ?? (v.todas?.[i]?.length ? v.todas[i] : null);
const ordena = (l) => [...l].sort((a, b) => Number(R.loco(a)) - Number(R.loco(b)) || a - b);
function cosas(v, t, ms, dt) {
  const play = v.phase === "play" || v.phase === "fin", e = lleva(v, t); if (!play) { mundo.ponMazo(100, MAZO.u, MAZO.v, 1); mundo.va(colorV, 1, dt); return mundo.toca(null); }
  const reparte = v.paso === "reparte" && v.phase === "play", total = v.players.reduce((a, p) => a + p.n, 0);
  const hM = mundo.ponMazo(v.mazo + (reparte ? total : 0), MAZO.u, MAZO.v, 1) ?? 0.05; const sale = mundo.centro(MAZO.u, MAZO.v, hM + 0.05, a2);
  // La pila: las últimas, cada una como cayó. La de arriba, del color que escogieron.
  const vuelan = v.hechos.filter((h) => h.h === "echa" && t - desde(h) < VUELA), quedan = v.pila.slice(0, Math.max(0, v.pila.length - vuelan.length)), k0 = v.van - v.pila.length; if (!vuelan.length) colorV = v.color; if (R.loco(v.pila.at(-1))) colores.set(v.van - 1, v.color);
  const abre = reparte ? suave((e - (v.sig - v.desde - 620)) / 420) : 1; quedan.forEach((c, j) => { const k = k0 + j, [rz, du, dv] = revuelto(k), top = elegida(c, colores.get(k) ?? 0); if (reparte) { if (abre <= 0) return; const at = mundo.centro(MAZO.u + (PILA.u - MAZO.u) * abre, 0, hM * (1 - abre) + 0.02 + Math.sin(PI * abre) * 0.7); return mundo.naipe(top, at.clone(), { rx: mundo.normal, rz: rz * abre, s: mundo.k, cara: abre }); } mundo.puesta(R.loco(c) && !colores.has(k) ? c : top, PILA.u + du, PILA.v + dv, 0.012 + j * 0.012, rz); });
  // Lo que va hacia la pila
  const cae = (c, o, de, w, k) => { const [rz, du, dv] = revuelto(k), q = suave(w), fin = mundo.centro(PILA.u + du, PILA.v + dv, 0.12, V()), at = V().lerpVectors(de, fin, q); at.y += Math.sin(PI * q) * 0.9; mundo.naipe(w > 0.72 ? elegida(c, o) : c, at, { rx: -0.35 + (mundo.normal + 0.35) * q, rz: rz + (1 - q) * 5, s: 0.55 + (mundo.k - 0.55) * q + Math.sin(PI * q) * 0.2, cara: 1 }); };
  vuelan.forEach((h, j) => cae(h.c, h.o, inicio.get(`${K}${h.k}de`) ?? mano(h.i, V()), (t - desde(h)) / VUELA, v.van - vuelan.length + j)); if (mia) { const w = (t - mia.t0) / VUELA; cae(mia.c, mia.o ?? 0, mia.de, Math.min(1, w), v.van); }
  // Lo que va del mazo a una mano
  const vaMano = (i, w, j = 0) => { const q = suave(w), at = V().lerpVectors(sale, mano(i, V()), q); at.y += Math.sin(PI * q) * 0.8; mundo.naipe(null, at, { rx: mundo.normal * (1 - q) - 0.35 * q, rz: q * 4 + j, s: mundo.k + (0.55 - mundo.k) * q, cara: 0 }); };
  if (reparte) { const l = orden(v), r = ritmo0(v); for (let q = 0; q < total; q++) { const w = (e - 200 - q * r) / 300; if (w > 0 && w < 1) vaMano(l[q % l.length], w, q); } }
  for (const h of v.hechos) if (h.h === "toma" && t - desde(h) < 4000) for (let q = 0; q < h.n; q++) { const w = (t - desde(h) - q * R.CADA) / VUELA; if (w > 0 && w < 1) vaMano(h.i, w, q); }
  // Las manos de los demás: un abanico tapado; en OBS y al acabar la ronda, a la vista
  const cambio = v.hechos.find((h) => h.h === "cambia" && t - desde(h) < 1100), kc = cambio ? suave((t - desde(cambio)) / 1100) : 1;
  v.players.forEach((p, i) => {
    if (!p.in || i === me()) return; const g = guys[i], q = L.sitios[i], n = tieneYa(v, i, t); if (!n) return; let cs = suyas(v, i); if (cs) cs = ordena(cs.slice(0, n)); const ve = Boolean(cs) && !reparte; g.flip += ((ve ? 1 : 0) - g.flip) * Math.min(1, dt * 10); const f = g.flip, tope = ve ? 16 : 12, m = Math.min(tope, n), s = (0.5 + f * (L.ancho ? 0.22 : 0.16)) * (0.6 + 0.4 * q.s) * (guys.length > 6 ? 0.9 : 1), ancho = Math.min((ve ? 1.72 : 1.3) * (guys.length > 6 && !L.ancho ? 0.8 : 1), (m - 1) * s * (ve ? 0.52 : 0.4)), pasoX = m > 1 ? ancho / (m - 1) : 0, abreA = ve ? 0.1 : 0.34;
    const at0 = q.manos.clone().add(V(0, f * 0.06, 0.06 + f * 0.34)); if (cambio && (cambio.i === i || cambio.a === i)) { const o = cambio.i === i ? cambio.a : cambio.i; at0.lerp(mano(o, V()), 1 - kc); at0.y += Math.sin(PI * kc) * 0.9; }
    if (f > 0.01) at0.addScaledVector(a1.copy(camera.position).sub(at0).normalize(), f * 2.2); // a la vista: por delante de la mesa, sin moverse en la pantalla
    const cA = Math.cos(0.35 + f * 0.25), sA = Math.sin(0.35 + f * 0.25); for (let j = 0; j < m; j++) { const d = m > 1 ? j / (m - 1) - 0.5 : 0; mundo.naipe(cs ? cs[j] : null, a1.set(at0.x + d * ancho, at0.y - d * d * 0.34 * s * cA, at0.z + d * d * 0.34 * s * sA + j * 0.014), { rx: -0.35 - f * 0.25, ry: q.ry * 0.25 * (1 - f), rz: -d * abreA * 2, s, cara: f }); } void pasoX;
  });
  mundo.va(colorV, v.dir, dt); const s = v.phase === "play" && v.paso === "turno" && v.turno !== me() ? L.sitios[v.turno] : null; mundo.toca(s ? s.x : null, s?.z, s ? s.s : 1, dt, Math.sin(ms / 160), L.tilt);
}

// ---------- Lo que se lee sobre la mesa ----------
function letreros(v, t) {
  const cine = u !== null && u < E.muestra, play = (v?.phase === "play" || v?.phase === "fin") && !cine, W = innerWidth, top = $("say").hidden ? 8 : $("say").getBoundingClientRect().bottom + 3, puestos = [], lista = [];
  tags.forEach((g, i) => {
    const w = guys[i]; if (ended && w.podio) { const [x, y] = w.atras ? project(cabeza(w, 2.02, a1)) : project(a1.copy(w.podio).add(V(0, 0, 0.5))), q = enPodio(g, x, w.atras ? y - g.offsetHeight : y); if (q) lista.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, orden: w.atras ? 1 : 0 }); return; }
    const own = i === me(); g.hidden = cine || own || ended; if (g.hidden) return; const p = v?.players[i];
    if (play) { const n = tieneYa(v, i, t), em = g.children[1], txt = p.in ? String(n) : ""; if (em.textContent !== txt) { const antes = Number(em.textContent); em.textContent = txt; em.classList.remove("sube"); if (n > antes) { void em.offsetWidth; em.classList.add("sube"); } } g.classList.toggle("una", p.in && n === 1 && v.phase === "play"); g.classList.toggle("ya", !p.in); const mio = v.phase === "play" && v.paso === "turno" && v.turno === i, b = g.children[2]; g.classList.toggle("turno", mio); b.hidden = !mio; if (mio) { ponTiempo(b, v, p, t); g.dataset.t = `${T("Le toca", "Their turn")} · ${segundos(v, t)}`; } } else pon(g.children[1], "");
    const a = g.offsetWidth, h = g.offsetHeight, [x, y] = project(cabeza(w, 2.34, a1)), tu = g.classList.contains("turno") && !MIRA, m2 = Math.max(a, tu ? 112 : 0) / 2 + 3; lista.push({ g, i, x: clamp(x, m2, W - m2), y: y - h, w: a, h, orden: 1, alto: tu ? 36 : 0 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => { for (let k = 0; k < 5; k++) { const o = puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 3 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!o) break; q.y = ended && o.y < q.y ? o.y + o.h + 3 : o.y - q.h - 3; } if (!ended && q.y < top + (q.alto ?? 0)) q.y = top + (q.alto ?? 0); puestos.push(q); q.g.px = [q.x, q.y]; q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`); });
  if (play) v.players.forEach((p, i) => { const at = i === me() ? [W * 0.5, innerHeight - $("abajo").offsetHeight - 8] : tags[i].px ? [tags[i].px[0], tags[i].px[1] - 5] : null; if (!at) return; if (p.e && t - p.e.t < 2300 && t >= p.e.t) { globo(`e${i}${p.e.t}`, FRASES[p.e.g][0], at, "dicho"); if (al(`e${i}${p.e.t}`, t - p.e.t, 0)) audio.efecto("gesto"); } else if (i !== me() && p.in && p.n === 1 && p.dijo && v.phase === "play") globo(`u${i}`, T("¡Última!", "Last one!"), at, "sube"); });
}
const segundos = (v, t) => Math.max(0, Math.ceil((v.hasta - t) / 1000));
const ponTiempo = (b, v, p, t) => { const k = (v.hasta - t) / (p.aus ? R.AUSENTE : R.NIVEL[v.level].turno); b.style.setProperty("--k", clamp(k).toFixed(3)); b.classList.toggle("poco", v.hasta - t < 4000); };
/** Cuántas personas van antes que yo, para el lado en que va el juego. */
function antesDeMi(v) { const yo = me(); if (v.phase !== "play" || v.turno < 0 || !v.players[yo]?.in) return -1; let k = 0, j = v.turno; while (j !== yo && k < 9) { j = R.sigue(v, j); k++; } return k; }
/** Qué se puede echar ahorita, en palabras. */
function pideTxt(v) { const c = v.pila.at(-1), x = R.val(c), n = R.loco(c) ? "" : x === R.MAS2 ? "+2" : x === R.REVERSA ? T("reversa", "reverse") : x === R.SALTO ? T("te salto", "skip") : String(x); return n ? T(`${TONO[v.color]} o ${n}`, `${TONO[v.color]} or ${n}`) : TONO[v.color]; }

// ---------- Tus cartas y tus botones ----------
let misK = "", accK = "", cachaK = "", eligeK = ""; const cartas = new Map(); // llave → botón
const boton = (clase, texto, chico, haz, props = {}) => el("button", { className: `b ${clase}`, type: "button", onclick: haz, ...props }, texto, ...(chico ? [el("small", { textContent: chico })] : []));
const miTurno = (v = base) => Boolean(v && u === null && !paused() && v.phase === "play" && v.paso === "turno" && v.turno === me() && !mia && now() >= v.wait);
/** ¿Se puede echar? (`v` trae lo mismo que usa la sala). */
const sirve = (v, c) => R.queda(v, c);
/** El lugar de la mesa que queda debajo de ese punto de la pantalla, para que tu carta salga de donde la tocaste. */
function desdePantalla(x, y) { const p = V((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(camera).sub(camera.position).normalize(), k = camera.position.distanceTo(mundo.centro(0, 0, 0)) * 0.8; return camera.position.clone().addScaledVector(p, k); }
function echa(c, extra = {}) {
  const v = base; if (!miTurno(v) || !sirve(v, c) || (tomo && performance.now() - tomo.ms < 1500)) return; pre = null; if (R.loco(c) && extra.o === undefined) { pide = { tipo: "color", c, tn: v.tn }; return audio.efecto("toma"); } if (v.siete && R.val(c) === 7 && v.mias.length > 1 && extra.q === undefined) { const l = v.players.flatMap((p, i) => (p.in && i !== me() ? [i] : [])); if (l.length > 1) { pide = { tipo: "quien", c, tn: v.tn }; return audio.efecto("toma"); } extra.q = l[0]; }
  const b = [...cartas.values()].find((b) => b.c === c), r = b?.getBoundingClientRect(), de = r ? desdePantalla(r.left + r.width / 2, r.top + r.height / 2) : mano(me(), V()); mia = { c, o: extra.o ?? R.col(c), t0: pintado, de, tn: v.tn, ms: performance.now() }; pide = null; sala.jugada({ k: v.tn, j: "c", c, ...extra }); audio.efecto("carta"); navigator.vibrate?.(12);
}
function otra(j) { const v = base; if (!miTurno(v) || performance.now() - tomando < 700 || performance.now() - turnoMs < 280) return; tomando = performance.now(); if (j === "t") tomo = { tn: v.tn, ms: tomando }; pide = null; pre = null; sala.jugada({ k: v.tn, j }); audio.efecto("carta", 0.5); navigator.vibrate?.(12); }
function toque(b) {
  const v = base; if (!v || u !== null || paused()) return; if (miTurno(v) && sirve(v, b.c)) return echa(b.c);
  if (!mia && v.phase === "play" && v.paso !== "reparte" && v.turno !== me() && v.players[me()]?.in) { pre = pre?.b === b ? null : { c: b.c, b }; audio.efecto(pre ? "toma" : "carta", 0.6); return navigator.vibrate?.(10); } b.classList.remove("nel"); void b.offsetWidth; b.classList.add("nel"); audio.efecto("no", 0.7); const r = b.getBoundingClientRect(); pop(!miTurno(v) ? T("Todavía no te toca", "Not your turn yet") : v.pend ? T(`Solo con ${v.pend4 ? "+4" : "+2 o +4"}`, `Only with ${v.pend4 ? "+4" : "+2 or +4"}`) : v.saco !== null ? T("Solo la que tomaste", "Only the one you drew") : pideTxt(v), [r.left + r.width / 2, r.top - 8], "chico");
}
/** Acomoda tus cartas: un renglón si caben, si no, dos. Las esquinas siempre se ven. */
function acomodaMano(l) {
  const W = $("mano").clientWidth, H = $("mano").clientHeight, n = l.length; if (!n || !W) return; const alto = H - 14, w1 = Math.min(alto / 1.4, W / 3.2), min = Math.min(46, Math.max(34, W / 9)), caben = Math.floor((W - w1) / min) + 1, filas = n > caben ? 2 : 1, w = filas > 1 ? Math.min(w1, alto / 2.02) : w1, por = Math.ceil(n / filas);
  l.forEach((b, i) => { const f = filas > 1 && i >= por ? 1 : 0, k = f ? i - por : i, m = f ? n - por : por, pasoX = m > 1 ? Math.min(w * 1.04, (W - w) / (m - 1)) : 0, x = (W - w - pasoX * (m - 1)) / 2 + k * pasoX, d = m > 1 ? k / (m - 1) - 0.5 : 0, y = filas > 1 ? 14 + f * w * 0.62 : 14 + Math.abs(d) * Math.abs(d) * 14; b.style.setProperty("--w", `${w}px`); b.style.setProperty("--x", `${x}px`); b.style.setProperty("--y", `${y}px`); b.style.setProperty("--r", filas > 1 ? "0deg" : `${d * Math.min(10, m * 1.4)}deg`); b.style.zIndex = String(f * 30 + k); });
}
function controles(v, t, muestra) {
  const caja = $("abajo"), yo = me(), i = muestra ? guionS.A : yo, p = v?.players[i], on = yo >= 0 && !ended && Boolean(p) && (v.phase === "play" || v.phase === "fin" || v.phase === "lista"); caja.hidden = !on && !(yo >= 0 && u !== null && !ended); if (!on) { document.body.classList.remove("metoca"); $("cacha").replaceChildren(); cachaK = ""; $("elige").hidden = true; if (!v || v.phase === "over") caja.hidden = true; return; }
  if (mia && performance.now() - mia.ms > 2200) { mia = null; misK = ""; }
  // Las cartas: las que todavía vienen volando no salen
  const n = Math.min(v.mias.length, tieneYa(v, i, t)), mias = v.mias.slice(0, n); if (mia) { const k = mias.indexOf(mia.c); if (k >= 0) mias.splice(k, 1); } const l = ordena(mias), toca = !muestra && miTurno(v), mk = `${K}${v.ronda}|${l}|${innerWidth}x${$("mano").clientHeight}`;
  if (mk !== misK) { misK = mk; const veces = new Map(), van = []; for (const c of l) { const k = veces.get(c) ?? 0; veces.set(c, k + 1); const key = `${c}/${k}`; let b = cartas.get(key); if (!b) { b = el("button", { type: "button", className: vivo && !calm ? "llega" : "" }, el("img", { src: imagen(c), alt: "", draggable: false })); b.c = c; b.llave = key; b.setAttribute("aria-label", dime(c)); b.onclick = () => toque(b); b.addEventListener("animationend", () => b.classList.remove("llega", "nel")); cartas.set(key, b); $("mano").append(b); } van.push(key); } for (const [k, b] of cartas) if (!van.includes(k)) { b.remove(); cartas.delete(k); } acomodaMano(van.map((k) => cartas.get(k))); }
  for (const b of cartas.values()) { const si = toca && sirve(v, b.c); b.classList.toggle("si", si); b.classList.toggle("no", toca && !si); b.classList.toggle("esa", toca && (v.saco === b.c || pide?.c === b.c)); b.classList.toggle("pre", !toca && pre?.b === b); b.setAttribute("aria-disabled", String(toca && !si)); }
  // La que dejé lista sale sola en cuanto me toca (si todavía queda)
  if (pre && (!cartas.has(pre.b.llave) || v.phase !== "play" || muestra)) pre = null; const tk = toca ? `${v.ronda}/${v.tn}` : ""; if (tk !== turnoK) { turnoK = tk; turnoMs = performance.now(); }
  if (toca && pre && performance.now() - turnoMs > 260) { const { c, b } = pre; pre = null; if (sirve(v, c)) { echa(c); } else { b.classList.add("nel"); audio.efecto("no", 0.7); } }
  // El turno, el tiempo y los botones
  const mt = $("mitiempo"), aviso = $("aviso"), turno = !muestra && v.phase === "play" && v.paso === "turno" && v.turno === yo; mt.hidden = !turno; if (turno) ponTiempo(mt, v, p, t); document.body.classList.toggle("metoca", toca); aviso.className = toca ? "mio" : ""; pon(aviso, toca ? T(`¡Te toca! · ${segundos(v, t)}`, `Your turn! · ${segundos(v, t)}`) : "\u00a0");
  const una = !muestra && v.phase === "play" && !mia && ((p.n === 1 && p.debe !== null) || (toca && p.n === 2 && !p.dijo && v.mias.some((c) => sirve(v, c)))) || (!muestra && mia && p.n === 2 && !p.dijo), fase = muestra ? "muestra" : !p.in ? "mira" : p.aus && !toca ? "aus" : toca ? (v.pend ? "come" : v.saco !== null ? "saco" : "toma") : "espera", key = [fase, v.pend, Boolean(una), p.debe !== null, v.tn * (fase === "come" ? 1 : 0), v.phase, fase === "espera" ? antesDeMi(v) : 0, Boolean(pre)].join();
  if (key !== accK && !(fase === "espera" && !una && v.phase === "play" && v.paso !== "turno" && /^espera,\d+,false/.test(accK))) { accK = key; pintaBotones(v, fase, Boolean(una), p); } pintaCacha(v, t, muestra); pintaElige(v, toca);
}
function grita() { if (u !== null || paused()) return; const v = base, p = v?.players[me()]; if (!p) return; if (mia && p.n === 2) { const tn = mia.tn; setTimeout(() => base?.players[me()].debe !== null && sala.jugada({ u: 1 }), 260); void tn; } sala.jugada({ u: 1 }); navigator.vibrate?.(20); }
function pintaBotones(v, fase, una, p) {
  const A = $("acciones"), dice1 = (text, chico) => el("p", { textContent: text }, ...(chico ? [el("small", { textContent: chico })] : [])), hablar = el("button", { id: "charla", type: "button", ariaLabel: T("Decir algo", "Say something"), onclick: charla, innerHTML: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"><path d="M4 5h16v11h-9l-5 4v-4H4z"/><path d="M8.500 9.500h7M8.500 12.500h4.500"/></svg>' }), l = [hablar];
  if (fase === "come") l.push(boton("no", T(`Comerme ${v.pend}`, `Take ${v.pend}`), T("o contesta con otro", "or answer with another"), () => otra("t"), { id: "tomar" })); if (fase === "saco") l.push(boton("", T("Me la quedo", "Keep it"), T("y paso mi turno", "and end my turn"), () => otra("p"), { id: "tomar" }));
  if (fase === "toma") l.push(boton(v.mias.some((c) => sirve(v, c)) ? "" : "oro late", T("Tomar carta", "Draw a card"), v.mias.some((c) => sirve(v, c)) ? "" : T("no tienes ninguna que quede", "nothing you have fits"), () => otra("t"), { id: "tomar" }));
  if (una) l.push(boton("rojo late", T("¡Última!", "Last one!"), p.debe !== null ? T("¡antes de que te cachen!", "before they catch you!") : T("grítalo antes de echarla", "shout it before you play"), grita, { id: "gritar" }));
  else if (fase === "aus") l.push(boton("oro", T("Ya regresé", "I'm back"), T("tus turnos están pasando solos", "your turns are being skipped"), () => sala.jugada({ v: 1 }))); else if (fase === "espera") { const k = antesDeMi(v); l.push(k > 0 ? dice1(k === 1 ? T("¡Sigues tú!", "You're next!") : T(`Van ${k} antes que tú`, `${k} before you`), pre ? T("sale sola en tu turno, si todavía queda", "plays itself on your turn, if it still fits") : T("toca una carta y déjala lista", "tap a card to have it ready")) : el("span")); } else if (fase === "mira") l.push(dice1(T("Este desempate es de los que empataron", "This tiebreaker is for those who tied"))); else if (fase === "muestra") l.splice(0, 9, dice1(T("Aquí salen tus cartas y tus botones", "Your cards and buttons show up here")));
  A.replaceChildren(...l); ponTeclas(T, [["#tomar", "T"], ["#gritar", "U"]]);
}
/** A quién se le pasó gritar: un botón por persona. */
function pintaCacha(v, t, muestra) {
  const l = muestra || u !== null || v.phase !== "play" || paused() || !v.players[me()]?.in ? [] : v.players.flatMap((p, i) => (i !== me() && p.in && p.n === 1 && R.seLePaso(p, t) ? [i] : [])), key = l.join(); if (key === cachaK) return; if (key && vivo) audio.efecto("ojo"); cachaK = key;
  $("cacha").replaceChildren(...l.map((i) => boton("rojo late", T(`¡Cachar a ${arroba(i)}!`, `Catch ${arroba(i)}!`), T("no gritó «¡Última!»", "didn't shout “Last one!”"), () => { sala.jugada({ z: i }); navigator.vibrate?.(30); }))); ponTeclas(T, [["#cacha .b:first-child", "C"]]);
}
function pintaElige(v, toca) {
  if (!toca) pide = null; const E0 = $("elige"), key = pide ? `${pide.tipo}${pide.c}${v.mias}` : ""; if (key === eligeK) return; eligeK = key; E0.hidden = !pide; if (!pide) return; const c = pide.c, cabecera = (t) => el("b", {}, el("span", { textContent: t }), el("button", { type: "button", textContent: T("Regresar", "Back"), onclick: () => (pide = null) })); let l;
  if (pide.tipo === "color") { const cuantas = [0, 1, 2, 3].map((k) => v.mias.filter((x) => R.col(x) === k).length); l = [cabecera(T("¿Qué color?", "Which color?")), el("div", {}, ...[0, 1, 2, 3].map((k) => { const b = el("button", { type: "button", onclick: () => echa(c, { o: k }) }, TONO[k], el("small", { textContent: cuantas[k] ? T(`tienes ${cuantas[k]}`, `you have ${cuantas[k]}`) : T("no tienes", "you have none") })); b.style.setProperty("--k", COLOR[k]); return b; }))]; }
  else l = [cabecera(T("¿Con quién cambias tu mano?", "Swap hands with who?")), el("div", {}, ...v.players.flatMap((p, i) => { if (!p.in || i === me()) return []; const b = el("button", { type: "button", onclick: () => echa(c, { q: i }) }, arroba(i), el("small", { textContent: T(`${p.n} ${p.n === 1 ? "carta" : "cartas"}`, `${p.n} ${p.n === 1 ? "card" : "cards"}`) })); b.style.setProperty("--k", color(i)); return [b]; }))];
  E0.replaceChildren(...l);
}
/** El nombre de una carta, para quien usa lector de pantalla. */
function dime(c) { const x = R.val(c); return c === R.LOCO ? T("8 loco", "Crazy 8") : c === R.LOCO4 ? T("8 loco +4", "Crazy 8 +4") : `${x === R.MAS2 ? "+2" : x === R.REVERSA ? T("Reversa", "Reverse") : x === R.SALTO ? T("Te salto", "Skip") : x} ${TONO[R.col(c)].toLowerCase()}`; }
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return; if (e.key === "Escape") { if (hoja) cierra(); else pide = null; return; } const v = base; if (hoja || !v || me() < 0 || paused() || u !== null) return; const k = e.key.toLowerCase();
  if (pide && /^[1-7]$/.test(k)) return $("elige").querySelectorAll(":scope > div button")[k - 1]?.click(); if (k === "u") return grita(); if (k === "c") return $("cacha").firstChild?.click(); if (k === "t" || k === "arrowup") { if (!miTurno(v)) return; e.preventDefault(); return otra(v.saco !== null ? "p" : "t"); }
  if (k === "arrowleft" || k === "arrowright") { e.preventDefault(); const l = [...cartas.values()].filter((b) => !miTurno(v) || b.classList.contains("si")).sort((a, b) => parseFloat(a.style.zIndex) - parseFloat(b.style.zIndex)); if (!l.length) return; const i = l.indexOf(document.activeElement); l[i < 0 ? 0 : (i + (k === "arrowright" ? 1 : -1) + l.length) % l.length].focus(); }
});
addEventListener("pointerdown", () => { audio.abrir(); if (base?.players[me()]?.aus && !paused()) sala.jugada({ v: 1 }); }, { passive: true, capture: true }); // tocar lo que sea = ya regresé

// ---------- Cámara ----------
let view = null; const at = V();
function toma() {
  if (ended && podio.length) { const wide = ancha(), m = guys.length > 3; return { x: 0, y: m ? 1.75 : 1.65, z: 0.4, w: wide ? 7.4 : m ? 5.6 : 5.2, h: m ? 4.5 : 4.1, tilt: 0.14, dist: 15, e: 9 }; }
  if (u !== null && u < E.law) { const k = paso(u, 0, E.law); return { x: 0, y: 3.4 - k * 0.5, z: L.tesoro.z - 2, w: 11.5 - k * 2, h: 7.6 - k * 1.2, tilt: 0.12 + k * 0.06, dist: 22, e: 99 }; }
  if (u !== null && u < E.muestra) { const k = paso(u, E.law, E.muestra); return { x: 0, y: L.tesoro.y + 1.3 + k * 0.05, z: L.tesoro.z, w: 3.5 - k * 0.35, h: 3.4 - k * 0.35, tilt: 0.1, dist: 11, e: 99 }; }
  const c = L.caja; return { x: c.x, y: c.y, z: c.z, w: c.w, h: c.h, tilt: L.tilt, dist: 21, e: 7 };
}
function frameCamera(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, pnl = $("panel").hidden ? null : $("panel").getBoundingClientRect(), free = ended ? { top: 34, bottom: pnl && !wide ? H - pnl.top + 46 : 60, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 } : u !== null && u < E.muestra ? { top: 60, bottom: 60, left: 0, right: 0 } : libre(), goal = { ...free, ...toma() }, e = goal.e; delete goal.e;
  if (!view || e > 90 || (u !== null && u - E.muestra < 60)) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? 60 : e) * dt); for (const [key, val] of Object.entries(goal)) view[key] = view[key] == null ? val : view[key] + (val - view[key]) * q; }
  shake = Math.max(0, shake - dt * 2.4); const q = calm ? 0 : shake * shake * 0.1, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, tilt: view.tilt, dist: view.dist }, view); camera.updateMatrixWorld();
}

// ---------- Lo que se lee arriba ----------
function script(v, t, mv) {
  const r = $("reloj"), yo = me(); if (!v || ended) { r.hidden = true; return; } const w = mv ?? v, play = w.phase === "play" && !(w.paso === "reparte"); r.hidden = !play; if (play) { const c = TONO[colorV]; if (r.children[1].textContent !== c) { pon(r.children[0], T("Color", "Color")); pon(r.children[1], c); r.style.setProperty("--k", COLOR[colorV]); r.classList.remove("salta"); void r.offsetWidth; r.classList.add("salta"); } } if (paused()) return say(T("Pausa", "Paused"));
  if (v.phase === "intro") { if (!mv) return say(""); const m = u - E.muestra, echadas = mv.van - 1, come = mv.paso === "come"; if (m > R.TOMAS.muestra - 2150) return say(T("¿Listos?", "Ready?"), T("Gana quien se quede sin cartas", "First to run out of cards wins")); const q = mv.phase === "fin" ? 6 : mv.paso === "reparte" || !echadas ? 0 : come ? 3 : mv.players[guionS.A].n === 1 ? 5 : mv.players[guionS.A].n === 2 && mv.pend ? 3 : echadas === 1 ? 0 : 1; return say([T("Echa una del mismo color…", "Play the same color…"), T("…o del mismo número", "…or the same number"), "", T("+2: quien sigue se las come", "+2: the next player takes them"), "", T("Con una carta, grita «¡Última!»", "Down to one? Shout “Last one!”"), T("¡Sin cartas, ganas!", "No cards left, you win!")][q], [T("que la de arriba", "as the top card"), T("aunque sea de otro color", "even if the color's different"), "", T("y pierde su turno", "and lose their turn"), "", T("El 8 loco se echa siempre y escoge el color", "A crazy 8 always works and picks the color"), ""][q]); }
  if (v.phase === "lista") return say(v.duelo ? T("¡Desempate!", "Tiebreaker!") : v.rondas > 1 ? T(`Ronda ${v.ronda} de ${v.rondas}`, `Round ${v.ronda} of ${v.rondas}`) : T("¡A jugar!", "Let's play!"), v.duelo ? T(`${R.DUELO} cartas cada quien. Quien gane se lo lleva todo`, `${R.DUELO} cards each. Winner takes it all`) : T("Gana quien se quede sin cartas", "First to run out of cards wins"));
  if (v.phase === "fin") { const g = v.mejor; if (al(`fin${v.ronda}`, t - v.at, 0) && v.gana >= 0) { audio.ponte("nada"); audio.efecto("fin"); big(g === yo ? T("¡Ganaste!", "You won!") : `¡${arroba(g)}!`, 2.4); } else if (!v.duelo) v.players.forEach((p, i) => { if (p.pts && al(`p${v.ronda}${i}`, t - v.at, 1100 + p.lugar * 200)) { pop(`+${p.pts}`, sobre(i), i === yo ? "yo" : ""); audio.efecto("punto"); } }); return say(g === yo ? T("¡Ganaste la ronda!", "You won the round!") : T(`¡${arroba(g)} gana la ronda!`, `${arroba(g)} wins the round!`), v.gana < 0 && v.duelo && v.ronda >= v.rondas ? T("Empate en primer lugar: se juega otra", "Tied for first: one more round") : v.players[g].n ? T("Era quien tenía menos cartas", "They had the fewest cards") : T("Se quedó sin cartas", "They ran out of cards")); }
  const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!")); }
  const chico = v.ultima ? T("Última vuelta: gana quien tenga menos", "Last lap: fewest cards wins") : "";
  if (v.paso === "turno") { const castigo = v.pend ? T(`Contesta con ${v.pend4 ? "+4" : "+2 o +4"}, o te comes ${v.pend}`, `Answer with ${v.pend4 ? "+4" : "+2 or +4"}, or take ${v.pend}`) : ""; if (v.turno === yo) return say(T("¡Te toca!", "Your turn!"), castigo || (v.saco !== null ? T("¡Esa sí queda! ¿La echas?", "That one fits! Play it?") : pideTxt(v)), castigo ? "mal" : "mio"); return say(T(`Le toca a ${arroba(v.turno)}`, `${arroba(v.turno)}'s turn`), v.pend ? T(`Le vienen ${v.pend}`, `${v.pend} coming their way`) : chico || pideTxt(v), "otro", color(v.turno)); }
  if (v.paso === "come") { const h = v.hechos.findLast((h) => h.h === "toma"); if (h && h.por) return say(h.i === yo ? T(`Te comes ${h.n}`, `You take ${h.n}`) : T(`${arroba(h.i)} se come ${h.n}`, `${arroba(h.i)} takes ${h.n}`), T("y pierde su turno", "and loses the turn").replace("pierde su", h.i === yo ? "pierdes tu" : "pierde su"), h.i === yo ? "mal" : "otro", color(h.i)); }
  if (v.paso === "reparte") return say(T("Law reparte", "Law is dealing"), chico); const h = v.hechos.findLast((h) => h.h === "echa"); if (h && v.paso === "va") { const que = R.loco(h.c) ? `${dime(h.c)} → ${TONO[h.o].toLowerCase()}` : dime(h.c).replace(/^Te salto/, "te salto").replace(/^Reversa/, "reversa"); return say(h.i === yo ? T(`Echas ${que}`, `You play ${que}`) : T(`${arroba(h.i)} echa ${que}`, `${arroba(h.i)} plays ${que}`), chico, "otro", color(h.i)); }
}

// ---------- El podio ----------
function podium() {
  const v = room.view, rank = room.places ?? R.places(v); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], cuenta = (p) => { const q = v.players[p.seat]; return v.rondas > 1 || v.duelo ? T(`${p.score} ${p.score === 1 ? "punto" : "puntos"}`, `${p.score} ${p.score === 1 ? "point" : "points"}`) : q.carga ? T(`${q.carga} ${q.carga === 1 ? "carta" : "cartas"}`, `${q.carga} ${q.carga === 1 ? "card" : "cards"}`) : T("sin cartas", "no cards"); };
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [cuenta(p), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name));
  const malo = v.players.map((p, i) => [p.dio, i]).sort((x, y) => y[0] - x[0])[0], mal = malo[0] >= 4 ? [el("p", { textContent: T(`😈 ${arroba(malo[1])} hizo comer ${malo[0]} cartas`, `😈 ${arroba(malo[1])} made others take ${malo[0]} cards`) })] : [];
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), list, ...mal, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["say", "big", "reloj", "abajo", "ayuda"]) $(id).hidden = true; document.body.classList.remove("metoca"); document.documentElement.classList.add("fin-juego"); $("panel").hidden = false; said = ""; entra.destello("#ffe9b0", 0.7); view = null; mundo.limpia(); mundo.escena(true);
  const atras = n - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.15), ancho = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.15 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.6 : 0; if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, mundo.caja(ancho, 1.9, 1.2, centro, 0.95, -2.3), "#20365f", 0.035); mundo.pon(d, mundo.caja(ancho + 0.14, 0.14, 1.36, centro, 1.92, -2.3), "#ffc62e", 0.02); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], alto = k < 3 ? [1.25, 0.82, 0.55][k] : 1.99, x = k < 3 ? [0, -1.75, 1.75][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2;
    if (k < 3) { const d = new THREE.Group(), r = 0.82; mundo.pon(d, mundo.cyl(r, r + 0.1, alto - 0.1, 0, (alto - 0.1) / 2, 0, 34), COLOR[[3, 1, 2][k]], 0.03); mundo.pon(d, mundo.junta([mundo.cyl(r + 0.05, r + 0.05, 0.12, 0, alto - 0.06, 0, 34), mundo.cyl(r + 0.15, r + 0.15, 0.12, 0, 0.06, 0, 34)]), "#f4f7fb", 0.018); d.position.set(x, 0, z); scene.add(d); podio.push(d); }
    g.podio = V(x, alto, z); g.atras = k > 2; g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(TALLA); g.root.rotation.set(0, k < 3 ? [0, 0.25, -0.25][k] : 0, 0); g.anima(k === 0 ? "dance" : k < 3 ? "wave" : "idle"); g.cara(k === 0 ? "happy" : "open");
  });
  law.root.position.set(-3.1, 0, -1.2); law.root.visible = ancha(); law.anima("cheer"); law.cara("happy"); audio.ponte("calma"); audio.volumen(0.12); audio.efecto("ganas"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, 3.2, 1.2), 24, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000); if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- El ciclo ----------
let last = 0;
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !L) return; sienta();
  const v = playing() ? base : null, t = reloj(v, now()); pintado = t; entrada(v, t); const mm = v && u !== null && u >= E.muestra ? guion(u - E.muestra) : null, w = mm ? mm[0] : v, h = mm ? mm[1] : t; K = mm ? "m" : "";
  if (ended) { guys.forEach((g) => g.update(dt)); law.update(dt); if (podio.length) { mundo.nueva(); mundo.lista(); } } else {
    mundo.nueva(); if (w && !(u !== null && !mm)) { if (!paused()) { novedades(w, h, Boolean(mm)); momentos(w, h, Boolean(mm)); } gente(w, h, ms, paused() ? 0 : dt); cosas(w, h, ms, dt); } else { gente(null, 0, ms, dt); mundo.ponMazo(100, MAZO.u, MAZO.v, 1); mundo.va(Math.floor(ms / 1600) % 4, 1, dt); mundo.toca(null); } mundo.lista(); jefe(mm ? w : v, h, ms, dt);
  }
  script(v, t, mm?.[0]); controles(mm ? w : u === null ? v : null, h, Boolean(mm)); frameCamera(dt); letreros(mm ? w : v, h); pintaGlobos(); mundo.mueve(paused() ? 0 : dt, ms, w?.phase === "fin" || ended ? 1 : 0); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; cierra(); $("abajo").hidden = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se sube a la tarjeta de video mientras carga: así nada se traba a media partida. */
const calienta = async () => { await stage.calienta(crew, [law, ...guys], mundo.dibujos); view = null; };

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 4` = más rápido para revisar. */
let ritmo = Number(HASH.get("ritmo")) || 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(","), num = (k, d) => (HASH.has(k) ? Number(HASH.get(k)) : d), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5].slice(0, names.length), prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { if (names.length > 1) m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, 1, Math.round(hora()) + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, rondas: num("rondas", 1), cartas: num("cartas", 0), acumula: num("acumula", 1), siete: num("siete", 0), vistas: num("vistas", 1) }), mira = own < 0 ? R.TODAS : own, send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.para(R.view(s), mira)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return false; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); return true; }; globalThis.__s = s;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send; globalThis.__di = (i, d) => entraJ(i, d);
  setInterval(() => { if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (any) send(); solos(s, t, entraJ); }, 16);
  estado({ ...m, status: "playing", view: copia(R.para(R.view(s), mira)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); await document.fonts?.load('60px "Lilita One"').catch(() => {}); mundo = crearMundo(stage); law = c.crear({ color: "#ffcb35", ropa: TRAJES.law.ropa }); scene.add(law.root); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get base() { return base; }, get guys() { return guys; }, get L() { return L; }, stage, project, R, hora: () => pintado, get mundo() { return mundo; }, get law() { return law; }, get u() { return u; }, set ritmo(k) { hora(); ritmo = k; } };
