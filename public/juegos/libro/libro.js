// «El libro de Mont-d'Or»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en libro-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&lag=160][&bucle=1][&ya=1][&mal=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres)
// Un solo control: caminar (palanca, WASD o flechas). Con maldad (`&mal=1`, si el dueño la prende) también el botón de Empujar (../motor/maldad.js).
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso lo tuyo se ve al instante. Que alguien
// quedó atrapado solo se enseña cuando la sala ya lo dijo o ya pasó `SEGURO`: mientras, está debajo de la página y no se ve.
import * as THREE from "three";
import * as REGLAS from "./libro-reglas.js";
import * as audio from "./libro-audio.js";
import { crearBot } from "./libro-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { acercar } from "../motor/golpe.js";
import { calm, crearEscena } from "../motor/escena.js";
import { avisoMalo, botonMalo, malDePrueba, renglonMalo } from "../motor/maldad.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo, LARGO, Z0 } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
const CONFETI = ["#ffc53a", "#ff7ab0", "#5ec9b8", "#b79bf0", "#ffffff"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.72, ALTO = 1.55, { hacia, vivo: esta } = REGLAS;
let mundo, crew, mont, guys = [], podio = [], mio, objetivo, shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], fichas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `ensayo` = la práctica mientras esperas. */
let base = null, eco = null, mios = [], qn = 0, ensayo = null; const dichos = new Set();
/** ¿Se vale empujar? (Reglas en Studio; apagado = el juego de siempre). */
const maldad = () => Boolean(room?.view?.maldad ?? room?.maldad);
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
function cuenta(t) {
  if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); return eco;
}
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };
/** Los que atrapó la página según esta cuenta se enseñan hasta que la sala lo confirma (o ya pasó `SEGURO`): por un tirón del internet a lo mejor sí llegaron. */
const SEGURO = 260, seguro = (h, t, muestra) => muestra || ensayo || t - h.t >= SEGURO || Boolean(base?.hechos.some((q) => q.key === h.key)), atrapado = (v, i, t, muestra) => v.players[i].out !== null && (muestra || ensayo || t - v.players[i].out >= SEGURO || (base?.players[i] ?? {}).out !== null);

// ---------- La gente ----------
const ROPA = TRAJES.invitado.ropa, PIES = V(0, 0.02, 0.4), mueveCuerpo = (g, dt) => g.update(dt);
function muneco(g, i, c) { g.root.scale.setScalar(SIZE); scene.add(g.root); g.disco = mundo.disco(c); g.sombra = mundo.sombra(0.5); g.reja = mundo.reja(); scene.add(g.disco, g.sombra); return Object.assign(g, { i, giro: 0, puff: 0, lejos: true, visto: {}, tag: PIES.clone(), aplana: -999 }); }
function quita(g) { scene.remove(g.root, g.disco, g.sombra, g.reja); }
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) quita(g); for (const id of ["tags", "marca"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null; $("marca").className = `m${room.seats.length}`;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i), g = muneco(crew.crear({ color: c, ropa: ROPA }), i, c); guys.push(g);
    const t = el("div", { className: `tag${own ? " me" : room.seats.length > 5 ? " varios" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
  if (me() >= 0) mio.material.color.set(color(me())).lerp(new THREE.Color("#ffffff"), 0.4);
}
let armado = false;
function arma() {
  if (armado) return; armado = true; mundo = crearMundo(stage); mont = crew.crear({ color: COLORES[0], ropa: TRAJES.montdor.ropa }); mont.root.scale.setScalar(1.12); mont.root.position.set(0, 0.24, 0); mundo.vuela.add(mont.root);
  mio = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 44).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.95, depthWrite: false })); mio.visible = false; mio.renderOrder = 5; scene.add(mio);
  objetivo = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.66, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: "#ff4a36", transparent: true, opacity: 0.95, depthWrite: false })); objetivo.visible = false; objetivo.renderOrder = 6; scene.add(objetivo);
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("medio", eco?.phase === "play" && !/^\d$/.test(text)); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 14) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techoAlto() + g.offsetHeight + 4, y)}px) translate(-50%,${/abajo/.test(clase) ? 0 : -100}%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const abajoDe = () => { const v = (e) => (e.hidden ? 0 : e.getBoundingClientRect().bottom); return innerWidth >= innerHeight ? v($("say")) : Math.max(MIRA ? 0 : v($("marca")), v($("say"))); };
const techoAlto = () => (document.documentElement.classList.contains("cine") ? 8 : abajoDe());
const prende = (g, on) => { g.apagado = !on; for (const o of g.root.children) o.visible = on; }, vacia = (g) => { g.disco.visible = g.sombra.visible = g.reja.visible = false; g.tag.copy(PIES); if (g.apagado) prende(g, true); };
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan en el libro que sigue. */
const otraRonda = () => { const v = playing(); return Boolean(v) && v.ronda < REGLAS.LIBROS && !v.duelo; };
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["de este libro", "for this book"], regreso: () => (otraRonda() ? T("Regresas en el siguiente libro", "You're back next book") : ""), suelta: (i) => vacia(guys[i]), esconde: (i) => { vacia(guys[i]); if (i === me()) mio.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error, maldad()]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Las páginas del libro te caen encima: párate donde traen un hoyo. Lo de arriba de la página cae adelante. Empuja a los demás para que no quepan. Practica mientras empieza.", "The pages of the book fall on you: stand where there is a hole. The top of the page lands in front. Push the others so they don't fit. Practice while you wait.") })] : []), ...(maldad() ? [avisoMalo(T("Hoy se vale empujar: saca a los demás del hoyo", "Pushing is allowed: shove others out of the hole"))] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "punto" : "puntos"}`, `${p.score} ${p.score === 1 ? "point" : "points"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = rank[1]?.score === won.score;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: T("Con los mismos puntos gana quien aguantó más páginas", "Same points: whoever survived more pages wins") })] : []), list, ...renglonMalo({ T, view: room.view, arroba, hizo: (n, s) => T(`${s ? "sacaron" : "sacó"} a ${n} del hoyo`, `shoved ${n} out of the hole`) }), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["palanca", "teclas", "say", "marca", "big"]) $(id).hidden = true; $("panel").hidden = false; said = ""; mio.visible = objetivo.visible = false; malo.muestra(false); entra.destello("#ffe9f0", 0.7); view = null; mundo.limpia(); mundo.abre(1); mundo.escena(true);
  // Los tres primeros sobre sus libros apilados; los demás atrás, en un librote donde también se ven.
  const tomo = (d, w, h, z, y, c, giro = 0) => { mundo.pon(d, new THREE.BoxGeometry(w, h, z).translate(0, y + h / 2, 0).rotateY(giro), mundo.toon(c), 0.03); mundo.pon(d, new THREE.BoxGeometry(w - 0.1, h * 0.68, z).translate(0.02, y + h / 2, 0.035).rotateY(giro), mundo.toon("#fbeccb"), 0.012); };
  const atras = rank.length - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.2), largo = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.2 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.6 : 0; /* nadie queda justo detrás de quien ganó */ if (atras > 0) { const d = new THREE.Group(); for (const [k, c] of ["#6d43c0", "#1f9e8c", "#d8386f"].entries()) tomo(d, largo + 0.2 - k * 0.1, 0.68, 1.4, k * 0.68, c); d.position.set(centro, 0, -2.3); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], c = color(p.seat), alto = k < 3 ? [1.26, 0.84, 0.42][k] : 2.04, x = k < 3 ? [0, -1.75, 1.75][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2; if (k < 3) { const d = new THREE.Group(), n = 3 - k; for (let q = 0; q < n; q++) tomo(d, 1.5 - q * 0.06, 0.42, 1.16, q * 0.42, q === n - 1 ? c : ["#e0a53a", "#fff0dc"][q], (q % 2 ? 1 : -1) * 0.07); d.position.set(x, 0, z); scene.add(d); podio.push(d); }
    vacia(g); g.podio = V(x, alto, z); g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(0.66); g.root.rotation.set(0, k < 3 ? [0, 0.25, -0.25][k] : 0, 0); if (k > 2) tags[p.seat].classList.add("mini"); g.anima(k === 0 ? "dance" : k < 3 ? "wave" : k === n - 1 ? "sit" : "idle"); g.cara(k === 0 ? "happy" : k === n - 1 ? "cry" : "open");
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
  if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); } if (v.phase === "lista" || v.phase === "empate") { suena.clear(); mundo.limpia(); if (antes) corte(); view = null; } if (v.phase === "play") { suena.clear(); dichos.clear(); }
  if (v.phase !== "intro") mundo.tapa(v.duelo ? 3 : Math.max(0, v.ronda - 1)); if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Lo que acaba de pasar: se ve y se oye una vez. */
let roce = 0; // qué tan en la orilla del hoyo iba yo cuando cayó la página
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio(), ms = performance.now();
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key) || (h.h === "aplasta" && !seguro(h, t, muestra))) continue; dichos.add(key); if (!vivo || t - h.t > 1100) continue; const own = h.i === yo;
    if (h.h === "cae") {
      audio.efecto("cae"); mundo.golpe(1); shake = Math.max(shake, 0.72); const p = v.players[yo]; if (p && esta(p) && p.pg === 0) { navigator.vibrate?.(35); if (roce > 0.03) { pop(T("¡Por un pelo!", "So close!"), guys[yo].root.position.clone().setY(1.9), "yo"); audio.efecto("uf"); } else audio.efecto("salvo"); }
      for (const [i, g] of guys.entries()) if (esta(v.players[i])) { g.aplana = performance.now(); if (!calm) mundo.dibujo("estrellita", g.root.position.clone().setY(1.2), { de: 0.1, a: 0.34, vida: 0.4, v: V((Math.random() - 0.5) * 2, 2, 0) }); }
    }
    if (h.h === "aire") { audio.efecto("aire", own || yo < 0 ? 0.8 : 0.3); const p = guys[h.i], f = hacia(v.players[h.i].f); mundo.humo(p.root.position.clone().add(V(f.x * 0.9, 0.7, f.z * 0.9)), 2, { size: 0.3, up: 0.3, spread: 0.6, vida: 0.24, alpha: 0.8 }); }
    if (h.h === "empuja") {
      const g = guys[h.j], at = V(h.x, 0.8, h.z), mia = own || h.j === yo; g.visto.vuela = ms; mundo.dibujo("pega", at, { de: 0.5, a: 1.6, vida: 0.24 }); mundo.humo(at.clone().setY(0.3), 4, { size: 0.6, spread: 1.6, vida: 0.45 }); audio.efecto("empuja", mia || yo < 0 ? 1 : 0.4); g.cara("ouch", 0.9); brillos(at, 9, ["#ffffff", "#ffe04a"], { up: 3.5, spread: 3, size: 0.3, life: 0.5 });
      if (h.j === yo) big(T(`¡${arroba(h.i)} te empujó!`, `${arroba(h.i)} pushed you!`), 0.9, true); else if (own) pop(T("¡Quítate!", "Move!"), at.clone().setY(1.7), "yo"); if (mia) { shake = Math.max(shake, own ? 0.35 : 0.7); navigator.vibrate?.(own ? 40 : [80, 40, 120]); }
    }
    if (h.h === "aplasta") {
      mundo.atrapa(h.x, h.z, own ? 1.25 : 1); audio.efecto("aplasta", own || yo < 0 ? 1 : 0.6); audio.efecto("sello", own || yo < 0 ? 0.9 : 0.5); shake = Math.max(shake, own ? 1.05 : 0.5); risa = performance.now() + 1300; if (al(`${muestra}risa${Math.floor(h.t)}`, 0)) audio.efecto("risa");
      if (h.k && al(`${muestra}mas${Math.floor(h.t)}`, 0)) { const van = v.hechos.filter((q) => q.h === "aplasta" && q.t === h.t).length; const vivos = v.players.flatMap((q, i) => (esta(q) ? [i] : [])).sort((a, b) => guys[a].root.position.x - guys[b].root.position.x); vivos.forEach((i, n) => { if (yo < 0 || i === yo) pop(`+${h.k * van}`, guys[i].root.position.clone().add(V(yo < 0 ? (n - (vivos.length - 1) / 2) * 0.3 : 0, 2 + (yo < 0 ? (n % 2) * 0.5 : 0), 0)), i === yo ? "yo" : "", i === yo ? null : color(i)); }); if (yo >= 0 && esta(v.players[yo])) audio.efecto("punto"); }
      if (own) { audio.efecto("teatrapa"); navigator.vibrate?.([120, 40, 260]); big(h.por >= 0 ? T(`¡${arroba(h.por)} te sacó del hoyo!`, `${arroba(h.por)} shoved you out!`) : T("¡Atrapado en el libro!", "Trapped in the book!"), 1.6, true); } else if (h.por >= 0 && (h.por === yo || yo < 0 || !esta(v.players[yo]))) { pop(h.por === yo ? T("😈 ¡Lo sacaste!", "😈 Got them!") : T(`😈 ${arroba(h.por)} sacó a ${arroba(h.i)}`, `😈 ${arroba(h.por)} got ${arroba(h.i)}`), V(clamp(h.x, -2, 2), 1.5, h.z), h.por === yo ? "yo malo" : "malo"); if (h.por === yo) audio.efecto("malo"); }
      if (!muestra && !ensayo && h.n === 1) { const w = v.players.findIndex(esta); if (w >= 0 && al(`queda${v.ronda}${v.duelo}`, 0)) { if (w === yo) big(T("¡Nada más quedas tú!", "You're the last one!"), 1.4); else if (!own) big(T(`¡Solo queda ${arroba(w)}!`, `Only ${arroba(w)} is left!`), 1.3); audio.efecto("ultimo"); } }
    }
  }
}
/** Lo que hacen las páginas se oye una vez. */
function suenaPaginas(v, t, muestra = "") {
  const g = v?.phase === "play" ? v.pags[0] : null; if (!g) return; const T0 = g.cae - g.de; if (al(`${muestra}cruje${g.n}`, t, g.de)) audio.efecto("cruje"); if (al(`${muestra}viene${g.n}`, t, Math.max(g.de, g.cae - Math.min(430, T0 * 0.4)))) audio.efecto("viene");
  const yo = muestra ? -1 : propio(); if (yo >= 0 && esta(v.players[yo])) { const o = REGLAS.donde(v, v.players[yo], t); if (t < g.cae) roce = REGLAS.hoyoCerca(g, o.x, o.z).l; }
}

// ---------- Caminar ----------
let rumboD = -1, mandado = 0;
function manda(t, g, v) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g: 1, v } : {}) }; mandado = performance.now(); if (ensayo) { REGLAS.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(REGLAS.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: si cambió hacia dónde va, se manda. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || t >= v.until || !esta(p) || ended) return; if (v.maldad && malo.pide() && REGLAS.puede(v, p, t)) { malo.hecho(); return manda(t, true, REGLAS.alcance(v, me(), t, -1, rumboD >= 0 ? rumboD : p.f)); } if (rumboD !== p.d && performance.now() - mandado > (rumboD < 0 ? 25 : 60)) manda(t);
}

const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: el mismo libro, fácil. Se vuelve a abrir en cuanto te atrapa o quedas al último. */
let bots = null, otra = 0;
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = room.seats.length; ensayo = REGLAS.create(n, (Math.random() * 2 ** 32) >>> 0, t, { level: 1, maldad: maldad() }); otra = 0; REGLAS.advance(ensayo, t); REGLAS.advance(ensayo, t); bots = ensayo.players.map((_, j) => (j === me() ? null : crearBot(j, 0.35))); olvida(); deLaSala(copia(REGLAS.view(ensayo)));
}
function practican(t) { const v = eco; let hubo = false; if (!v || v.phase !== "play") return false; bots.forEach((b, i) => { const d = b?.(v, t); if (d) hubo = REGLAS.move(ensayo, i, { q: ensayo.players[i].q + 1, t, ...d }, t) || hubo; }); return hubo; }
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set();
const malo = botonMalo({ T, texto: ["Empujar", "Push"], toca: (e) => { audio.abrir(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); } }, sirve: () => me() >= 0 && !ended });
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 84; return [innerWidth < innerHeight && !maldad() ? innerWidth / 2 : k + 12, innerHeight - k - (innerHeight < 480 ? 4 : 8)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); } });
function controles() { const va = propio() >= 0 && !ended && u === null; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; malo.muestra(va && maldad()); if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run") + (maldad() ? T(" · <kbd>Espacio</kbd> empujar", " · <kbd>Space</kbd> push") : ""); if (va && !palo.puesta) palo.reposo(); }
/** Hacia dónde apunta el dedo o las teclas. */
function rumbea() {
  if (palo.puesta) { rumboD = Math.hypot(palo.dx, palo.dy) < 9 ? -1 : REGLAS.rumbo(palo.dx, palo.dy); return; }
  const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0), x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"), y = h("KeyS", "ArrowDown") - h("KeyW", "ArrowUp"); rumboD = x || y ? REGLAS.rumbo(x, y) : -1;
}
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); }
  window.focus(); if (e.isPrimary) palo.suelta(); palo.abajo(e);
}, { passive: false });
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey || !/^(Key[WASD]|Arrow)/.test(e.code)) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); teclas.add(e.code); rumbea(); });
addEventListener("keyup", (e) => { if (teclas.delete(e.code)) rumbea(); });
addEventListener("blur", () => { teclas.clear(); rumbea(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); palo.suelta(); rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): la biblioteca con el nombre · Mont-d'Or abre su libro · una jugada de muestra y 3, 2, 1. */
const E = { mont: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.montdor }, ABRE = 1650, MFIN = 5500, entra = crearEntrada(); let u = null;
/** La muestra son las reglas de verdad con guion: el hoyo viene ARRIBA de la página. Uno corre adelante y se salva; el otro se va para atrás y queda atrapado. */
const muestra = { s: null, m: 0, q: null }, MT = { de: 450, cae: 3650 };
function guion(m) {
  const M = muestra; if (!M.s || m < M.m - 100) {
    M.m = 0; M.q = [0, 0, 0]; const s = (M.s = REGLAS.view(REGLAS.create(guys.length, 1, 0, { level: 2 }))); Object.assign(s, { phase: "play", at: -3000, until: 1e9, ya: 0, wait: 0, hechos: [], ronda: 1, piso: [[0, 1, 2, 3, 4, 5], [2, 3, 4, 5, 0, 1]], pags: [{ n: 1, ...MT, c: [4, 0, 11, 5, 20, 2] }, { n: 2, de: 9e5, cae: 9.1e5, c: [1, 22, 3, 4, 10, 5] }] }); [[-1.5, -0.9, 0], [1.6, 0.5, 16], [-2.6, 1.2, 0]].forEach(([x, z, f], i) => s.players[i] && Object.assign(s.players[i], { x, z, f, t: 0 })); s.players.slice(3).forEach((p) => (p.in = false));
  }
  const s = M.s, P = s.players, meta = [[-0.42, 1.6], [0.1, -1.7], [0.46, 1.9]], sale = [800, 950, 1500];
  while (M.m < m) {
    const t = M.m; P.slice(0, 3).forEach((p, i) => { if (!esta(p)) return; const o = REGLAS.donde(s, p, t), d = t < sale[i] || Math.hypot(meta[i][0] - o.x, meta[i][1] - o.z) < 0.14 ? -1 : REGLAS.rumbo(meta[i][0] - o.x, meta[i][1] - o.z); if (d !== p.d) REGLAS.forma(s, { i, q: ++M.q[i], t: t + 1, d }); }); M.m += 25; REGLAS.cuenta(s, M.m);
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) { controles(); mundo.abre(1); } if (u === null) return; mundo.abre(u < E.muestra ? brincoLento((u - E.mont - ABRE) / 900) : 1);
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.mont - 80, chico: T("El libro de", "The book of"), grande: "Mont-d’Or" }, fichas: [{ de: E.mont + 150, a: E.muestra - 60, chico: T("El Ministro del Queso de Totto Land", "Totto Land's Minister of Cheese"), grande: "Mont-d’Or" }] });
  if (entra.pasa("magia", u, 60)) audio.efecto("magia"); if (entra.pasa("mont", u, E.mont)) entra.destello("#ffe0f0", 0.5); if (entra.pasa("risa", u, E.mont + 200)) { audio.efecto("risa"); risa = performance.now() + 900; }
  if (entra.pasa("abre", u, E.mont + ABRE)) audio.efecto("abre"); if (entra.pasa("topa", u, E.mont + ABRE + 640)) { audio.efecto("topa"); shake = 0.9; mundo.golpe(1.3); mundo.humo(V(0, 0.5, 0), 14, { tipo: "papel", size: 0.5, up: 6, spread: 4, vida: 1.2, cae: 8, gira: 8, cerca: 2 }); }
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffe9f0", 0.75); dichos.clear(); mundo.limpia(); for (const g of guys) { g.lejos = true; g.visto = {}; } muestra.s = null; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); for (const g of guys) { g.lejos = true; g.visto = {}; } mundo.limpia(); view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2000 + k * 660)) { big(String(3 - k), 0.62); audio.efecto("cuenta"); }
}
/** El libro se abre: despacio, y al final cae y rebota tantito. */
function brincoLento(x) { const k = clamp(x); return k < 0.72 ? 0.96 * (k / 0.72) ** 2 : 1 + Math.sin(((k - 0.72) / 0.28) * PI * 2) * 0.03 * (1 - k); }

// ---------- La gente en cada cuadro ----------
const CAEN = 1300; // en qué momento de «lista» van cayendo sobre el libro
function gente(v, t, ms, dt, esMuestra) {
  const yo = esMuestra ? -1 : propio(), jugando = v.phase === "play", hoja = jugando ? v.pags[0] : null, k = hoja ? REGLAS.cayendo(hoja, t) : 0;
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo, pos = g.root.position; if (!p.in && v.sac && (v.sac.a === i || v.sac.b === i)) return vacia(g); // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = p.in && !(u !== null && u < E.muestra); if (!g.root.visible) { g.lejos = true; return vacia(g); }
    if (p.out !== null) { // lo atrapó la página: queda dibujado en ella, tras las rejas, hasta que cae la que sigue
      vacia(g); g.lejos = true; if (!atrapado(v, i, t, esMuestra) || v.n !== p.pg) { g.root.visible = false; g.visto.sello = undefined; return; } g.visto.sello ??= t - p.out > 1200 ? ms - 9999 : ms; const e = (ms - g.visto.sello) / 1000, w = SIZE * 1.16, x = clamp(p.x, -3.5, 3.5), z = clamp(p.z, -2.6, 2.6), late = 1 + Math.exp(-e * 9) * 0.35 * Math.cos(e * 34);
      g.root.rotation.set(-PI / 2, 0, 0); g.root.scale.set(w * late, w * late, SIZE * 0.05); pos.set(x, 0.07, z + 0.86); g.anima("stand"); g.cara("cry"); mueveCuerpo(g, dt * 0.3); const f = Math.sin(ms / 170 + i) * 0.12; turn(g, "upperL", Z, 2 + f); turn(g, "upperR", Z, -2 + f); // agarrado de las rejas
      g.reja.visible = true; g.reja.position.set(x, 0.17 + i * 0.002, z); g.reja.scale.setScalar(e < 0.05 ? 1.7 : mix(1.7, 1, clamp((e - 0.05) / 0.12)) * (e > 0.17 ? late : 1)); g.tag.set(0, 0, 0.12); return;
    }
    g.visto.sello = undefined; g.reja.visible = false; g.tag.copy(PIES); if (g.apagado) prende(g, true); const at = REGLAS.donde(v, p, t), h = hacia(p.f), entraE = v.phase === "lista" || v.phase === "empate" ? t - v.at - CAEN - i * 90 : 9999; let y = 0;
    if (entraE < 320) { if (entraE < 0) { g.root.visible = false; return vacia(g); } y = 5 * (1 - (entraE / 320) ** 2); g.visto.aire = true; } else if (g.visto.aire) { g.visto.aire = false; g.aplana = ms; audio.efecto("llega", 0.8); mundo.humo(V(at.x, 0.1, at.z), 5, { size: 0.7, up: 0.5, spread: 1.8, vida: 0.45 }); }
    if (g.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 5) { pos.set(at.x, 0, at.z); g.lejos = false; g.giro = v.phase === "play" ? Math.atan2(h.x, h.z) : 0; } const vuela = g.visto.vuela && ms - g.visto.vuela < 320 ? (ms - g.visto.vuela) / 320 : null, empuja = p.w && t >= p.w.a && t - p.w.a < 300 ? (t - p.w.a) / 300 : null; // con maldad: lo van empujando · está empujando
    acercar(pos, at, dt, own ? 30 : 15, vuela !== null ? 9 : REGLAS.VEL); pos.y = y;
    const camina = jugando && p.d >= 0 && t > p.t - 80 && !paused() && vuela === null && !(t < p.quieto), sobre = k > 0 ? mundo.altura(k, pos.z) : 99, mal = Boolean(hoja) && !REGLAS.salvo(hoja, pos.x, pos.z), cerca = Boolean(hoja) && hoja.cae - t < 620 && mal; let anim = "idle", cara = "open", giro = Math.atan2(h.x, h.z);
    if (v.phase === "fin") { const bien = v.gano.includes(i); anim = bien ? "dance" : "stand"; cara = bien ? "happy" : "open"; giro = 0; } else if (y > 0) { anim = "panic"; giro = 0; }
    else if (vuela !== null) { anim = "panic"; cara = "ouch"; y = pos.y = Math.sin(PI * vuela) * 0.3; }
    else if (camina) { anim = "run"; cara = cerca ? "ouch" : "open"; if (ms > g.puff) { g.puff = ms + 190; mundo.humo(V(pos.x - h.x * 0.3, 0.08, pos.z - h.z * 0.3), 1, { size: 0.32, up: 0.4, spread: 0.3, vida: 0.32, cerca: 0.06, alpha: 0.8 }); } } else if (cerca) { anim = "panic"; cara = "ouch"; } else if (!jugando) giro = 0;
    g.giro = corre(g.giro, giro, Math.min(1, dt * (empuja !== null ? 40 : 18))); g.incl = mix(g.incl ?? 0, vuela !== null ? -0.42 : camina ? 0.12 : 0, Math.min(1, dt * 24)); g.root.rotation.set(g.incl, g.giro, 0, "YXZ"); let alto = 1 - Math.sin(PI * clamp((ms - g.aplana) / 190)) * 0.17; if (mal && sobre < ALTO) alto = Math.max(0.05, sobre / ALTO); /* la página ya lo está aplastando */ const gordo = Math.min(1.7, 1 / Math.sqrt(alto)); g.root.scale.set(SIZE * gordo, SIZE * alto, SIZE * gordo);
    g.anima(anim); g.cara(cara); mueveCuerpo(g, camina ? dt * 1.15 : dt); if (empuja !== null) { const q = empuja < 0.35 ? empuja / 0.35 : 1 - (empuja - 0.35) / 0.65; turn(g, "spine", X, 0.28 * q); turn(g, "upperL", X, -1.55 * q); turn(g, "upperR", X, -1.55 * q); } else if (cerca && !camina) { const z = Math.sin(ms / 50 + i) * 0.2; turn(g, "upperL", Z, 2.2 + z); turn(g, "upperR", Z, -2.2 + z); }
    g.disco.visible = y < 0.4; g.disco.position.set(pos.x, 0.02 + i * 0.0006, pos.z); g.sombra.visible = false;
  });
}
/** Alguien se sacrifica: todos aparecen juntos y de frente en el centro; al acabar, cada quien sigue donde iba. */
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.escena(false); for (const g of guys) g.lejos = true; view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (esta(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; } const fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length;
  mundo.escena(true); rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i), f = Math.floor(n / fila), en = f ? rivales.length - fila : fila; vacia(g); g.root.visible = true; if (nueva) { g.root.position.set(n < 0 ? 0 : ((n % fila) - (en - 1) / 2) * 1.6, 0, n < 0 ? 3.5 : -f * 1.7); g.root.rotation.set(0, 0, 0); g.root.scale.setScalar(SIZE); g.incl = 0; } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); mueveCuerpo(g, dt); } });
}

// ---------- Mont-d'Or, en su libro volador ----------
let risa = 0;
function anfitrion(v, t, ms, dt) {
  const g = mont, b = mundo.vuela, wide = innerWidth >= innerHeight, casa = wide ? V(7.2, 3.9, -2.2) : V(0, LARGO + 0.3, Z0 - 0.5), e = v ? t - v.at : 0, cab = () => b.position.clone().add(V(0, 3.5 * b.scale.x, 0)), dice = (text) => (wide ? globo("c", text, cab()) : globo("c", text, b.position.clone().add(V(0, -0.35, 0.6)), "abajo")); // parado el teléfono, arriba no hay lugar: habla sobre la página en blanco
   let anim = "stand", cara = "open", meta = casa, tam = wide ? 1.35 : 1.02, senala = 0, mira = wide ? -0.5 : 0; b.visible = (u === null || u >= E.mont) && !(ended && !wide && guys.length > 4);
  if (ended) { meta = wide ? V(3.5, 2.9, -2.6) : V(guys.length > 3 ? 1.75 : 0, guys.length > 3 ? 2.35 : 2.75, -2.7); tam = 0.74; mira = 0; cara = "ouch"; }
  else if (u !== null && u >= E.mont && u < E.muestra) { const m = u - E.mont; mira = 0; if (m < ABRE + 250) { meta = V(0, 1.75, 2.3); tam = 1.1; cara = "happy"; globo("c", T("Pasen, pasen… La fiesta de té es adentro del libro.", "Come in, come in… The tea party is inside the book."), cab(), "grande"); if (m > ABRE - 350) { anim = "cheer"; } } else { cara = "happy"; if (m > ABRE + 750) dice(T("¡Y de aquí nadie sale!", "And no one gets out!")); } if (m < 60) b.position.copy(meta); }
  else if (v && (v.phase === "lista" || v.phase === "empate")) { cara = "happy"; if (e < 1200) anim = "cheer"; if (e > 700 && e < 2850) dice(v.duelo ? T("Un final para los dos… o para uno.", "One ending… for only one of you.") : v.ronda >= REGLAS.LIBROS ? T("¡El último tomo es el más pesado!", "The last volume is the heaviest!") : v.ronda === 2 ? T("Tomo dos: aquí leo más rápido.", "Volume two: I read faster here.") : T("Había una vez unos invitados…", "Once upon a time, some guests…")); }
  else if (v?.phase === "play" && v.pags[0] && t >= v.pags[0].de) senala = clamp((t - v.pags[0].de) / 200) * clamp((v.pags[0].cae - t) / 200); if (ms < risa) { anim = "cheer"; cara = "happy"; senala = 0; }
  const q = Math.min(1, dt * 5); b.position.lerp(V(meta.x, meta.y + (calm ? 0 : Math.sin(ms / 620) * 0.09), meta.z), q); b.scale.setScalar(mix(b.scale.x, tam, q)); b.rotation.set(0.12, corre(b.rotation.y, mira + (calm ? 0 : Math.sin(ms / 1700) * 0.1), q), calm ? 0 : Math.sin(ms / 900) * 0.03);
  g.anima(anim); g.cara(cara); g.update(dt); if (senala > 0.02) { turn(g, "upperR", X, -1.15 * senala); turn(g, "upperR", Z, -0.25 * senala); } // ahí va la página
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
function toma(v, t) {
  if (ended) { const n = guys.length; return { x: n === 8 || n === 6 ? -0.45 : 0, y: n > 3 ? 2.35 : 1.95, z: 0, w: n > 6 ? 7.4 : n > 4 ? 6.6 : 6, h: n > 3 ? 5.3 : 4.7, tilt: 0.13, dist: 14, e: 9 }; } const f = v && sacri.foco(), k = ancho(), muchos = v && v.players.filter(esta).length > 5;
  if (f) return f.de === "a" ? { x: 0, y: 1.1, z: 2.8, w: 4.6, h: 4.4, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { x: 0, y: 0.9, z: muchos ? 0.8 : 1.3, w: muchos ? 6.8 : 5.6, h: muchos ? 5.6 : 5, tilt: 0.46, dist: 14, e: 9 } : { x: 0, y: 2, z: 0, w: 5.6, h: 5, tilt: 0.16, dist: 14, e: 7 };
  const base0 = { x: mix(0, 0.9, k), y: mix(4.95, 3.95, k), z: 0, w: mix(9.3, 16.4, k), h: mix(12.9, 11.5, k), tilt: 0.68, dist: 36, e: 5 }; if (!v) return base0;
  if (v.phase === "fin" && v.gano.length === 1) { const o = guys[v.gano[0]].root.position; return { x: o.x * 0.7, y: 1.2, z: o.z, w: mix(6.4, 10, k), h: 6, tilt: 0.6, dist: 19, e: 4 }; } return base0;
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.mont) { const q = calm ? 0.7 : paso(u, 0, E.mont); return { x: 1.4 - q * 1.4, y: 2.6 - q * 0.6, z: -2, w: mix(19, 34, k) - q * 3, h: 18 - q * 3, tilt: 0.3 + q * 0.1, yaw: calm ? 0 : 0.42 - q * 0.42, dist: 30, ...libre }; }
  if (u < E.muestra) { const m = u - E.mont, q = calm ? 0.6 : paso(m, 0, ABRE), z = suave((m - ABRE - 50) / 850); return { x: 0, y: mix(3.5, mix(5, 4.1, k), z), z: mix(2.3, 0, z), w: mix(6 - q * 0.9, mix(10.4, 17, k), z), h: mix(6.7 - q * 0.6, 12.6, z), tilt: mix(0.16, 0.6, z), yaw: calm ? 0 : (-0.3 + q * 0.3) * (1 - z), dist: mix(13, 34, z), ...libre }; }
  return null;
}
const raiz = document.documentElement.style; let topes = ""; const pone = (a, b) => { const k = `${a}·${b}`; if (k === topes) return; topes = k; raiz.setProperty("--abajo", `${a}px`); raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")), dice = shown($("say")), baja = MIRA && !wide; /* en OBS la lista va abajo: ahí no hay palanca */ if (marca) pone(Math.round(wide || baja ? 74 : marca.bottom + 6), wide ? 70 : Math.round(marca.bottom) + 8);
  const arriba = Math.max(dice ? dice.bottom : 60, 60), free = { top: ended ? 24 : esp ? esp.bottom + 6 : wide || baja ? arriba + 2 : marca ? marca.bottom + 2 : 120, bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : wide ? 6 : baja && marca ? H - marca.top + 6 : propio() >= 0 ? 84 : 16, left: wide && marca && !ended ? marca.right + 4 : 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  const goal = { yaw: 0, ...free, ...toma(v, t) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.15, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H); pintaGlobos();
}

/** Los nombres A LOS PIES de cada quien: arriba tapaban lo que trae la página. Completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mute", "sacri"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra, techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i]; g.hidden = cine || !w.root.visible; if (g.hidden) return; const o = w.root.position; if (ended && w.podio && g.classList.contains("mini")) { /* los de atrás llevan su nombre ARRIBA de la cabeza y sin meterse con quien ganó */ const [x, y] = project(cam.set(o.x, o.y + 1.2, o.z)), a = g.offsetWidth, h = g.offsetHeight, [cx] = project(cam.set(0, o.y, o.z)), [rx] = project(cam.set(0.62, o.y, o.z)), lado = Math.sign(x - cx) || 1, q = enPodio(g, lado * Math.max(lado * (x - cx), a / 2 + rx - cx) + cx, y - h); if (q) lista.push({ g, x: q[0], y: q[1], w: a, h, podio: true, atras: true, orden: 2 + Math.abs(x - cx) / 1e4 }); return; }
    if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y, o.z + 0.6)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    const [x, y] = project(cam.copy(o).add(w.tag)), a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 60) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y, w: a, h, orden: w.reja.visible ? 2 : i === me() ? 0 : 1 });
  });
  lista.sort((a, b) => a.orden - b.orden || a.y - b.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 3 && q.y < o.y + o.h + 2 && o.y < q.y + q.h + 2); if (q.atras) for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y - q.h - 4; }
    if (!q.podio) { q.y = Math.max(q.y, techo(q.x, q.w)); for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 3; } q.y = Math.min(q.y, H - q.h - 4); }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}
// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: los puntos de cada quien. Al terminar es EXACTAMENTE el resultado. */
function marcador(v, t) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!on) return; const top = Math.max(...v.players.map((p) => p.score)), espera = v.phase === "play" && v.hechos.some((h) => h.h === "aplasta" && !seguro(h, t, false));
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, antes = Number(n.textContent), sc = espera ? base.players[i].score : p.score; if (antes !== sc) { pon(n, String(sc)); n.className = ""; void n.offsetWidth; n.className = sc > antes ? "sube" : ""; } f.classList.toggle("va", top > 0 && p.score === top); f.classList.toggle("mira", v.phase === "play" && (!p.in || atrapado(v, i, t, false))); });
}
function script(v, t) {
  marcador(v, t); const own = v?.players[propio()], e = v ? t - v.at : 0;
  if (!v || ended || ensayo) return; if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  if (v.phase === "intro") { const m = u - E.muestra; if (m < 0) return say(""); if (m > MFIN) return say(T("¡Gana quien junte más puntos!", "Most points wins!"), T("3 libros · el último vale doble", "3 books · the last one counts double")); if (m > 1900 && m < MT.cae - 60) globo("m", T("¡Aquí!", "Here!"), guys[0].root.position.clone().setY(2.1), "grande"); if (m > MT.cae + 250 && m < MFIN - 200) globo("m2", T("Se fue para atrás…", "Wrong way…"), guys[1].root.position.clone().add(V(0, 0.4, -1.8))); return m < MT.cae - 100 ? say(T("Párate donde la página trae un hoyo", "Stand where the page has a hole"), T("Lo de arriba cae adelante", "The top lands in front")) : say(T("Quien no alcanza queda atrapado", "Miss the hole and you're trapped"), T("Los que quedan de pie +1", "Everyone still standing +1")); }
  const nr = v.duelo ? T("Desempate", "Tiebreaker") : T(`Libro ${v.ronda} de ${REGLAS.LIBROS}`, `Book ${v.ronda} of ${REGLAS.LIBROS}`), ultimo = !v.duelo && v.ronda >= REGLAS.LIBROS, quedan = v.players.filter((p, i) => p.in && !atrapado(v, i, t, false)).length;
  if (v.phase === "lista" || v.phase === "empate") { mundo.abre(brincoLento((e - 180) / 900)); if (al("abre", e, 180)) audio.efecto("abre"); if (al("topa", e, 830)) { audio.efecto("topa"); shake = Math.max(shake, 0.6); mundo.golpe(1); } }
  if (v.phase === "lista") { if (al("lista", e, 60)) { big(nr, 1.3); audio.ponte("calma"); audio.volumen(0.3); } const f = Math.ceil((v.until - t) / 1000); if (f !== countdown && f <= 1 && f > 0) audio.efecto("cuenta"); countdown = f; return say(ultimo ? T("¡El último vale doble!", "The last one counts double!") : nr, ultimo ? T("+2 por cada quien que cae antes que tú", "+2 for each person trapped before you") : v.maldad && v.ronda < 3 ? T("😈 Se vale empujar", "😈 Pushing is allowed") : v.ronda === 1 ? T("Párate donde trae un hoyo", "Stand where there's a hole") : T("Este va más rápido", "This one is faster")); }
  if (v.phase === "empate") { if (al("empate", e, 60)) { big(T("¡Empate!", "It's a tie!"), 1.5); audio.efecto("fin"); } const van = v.players.flatMap((p, i) => (p.in ? [arroba(i)] : [])), f = Math.ceil((v.until - t) / 1000); if (f !== countdown && f <= 2 && f > 0) { big(String(f), 0.8); audio.efecto("cuenta"); } countdown = f; return say(T(`Desempate: ${van.length > 3 ? van.length + " personas" : van.join(" y ")}`, `Tiebreaker: ${van.length > 3 ? van.length + " people" : van.join(" and ")}`), T("El último de pie gana", "Last one standing wins")); }
  if (v.phase === "play") {
    mundo.abre(1); const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), ""); }
    if (al("ya", e, 0, 1200)) { big(T("¡A leer!", "Story time!"), 0.8); audio.efecto("ya"); audio.efecto("arranca"); } if (!suena.has("musica")) { suena.add("musica"); audio.ponte(v.duelo || ultimo ? "ultimo" : "libro"); audio.volumen(0.3); } audio.corre(clamp(v.n / 15));
    const de = v.players.filter((p) => p.in).length, cuantos = T(`${nr} · quedan ${quedan} de ${de}`, `${nr} · ${quedan} of ${de} left`); if (own && !own.in) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), otraRonda() ? T("Regresas en el siguiente libro", "You're back next book") : ""); if (own && atrapado(v, propio(), t, false)) return say(T("¡Te atrapó el libro!", "The book got you!"), otraRonda() ? T("Sales en el siguiente libro", "You get out next book") : cuantos);
    return say(quedan === 1 ? T("¡Solo queda uno!", "Only one left!") : T(`Página ${v.n + 1}`, `Page ${v.n + 1}`), cuantos);
  }
  if (v.phase === "fin") { mundo.abre(1); const w = v.gano; if (al("fin", e, 0)) { audio.ponte("calma"); audio.volumen(0.2); audio.efecto("fin"); big(w.includes(propio()) ? T("¡Ganaste el libro!", "You won the book!") : T("¡Se acabó!", "It's over!"), 1.5); for (const i of w) brillos(guys[i].root.position.clone().setY(1.5), 20, CONFETI, { up: 5, spread: 2.4, size: 0.34, life: 1.2 }); } const nom = w.map(arroba);
    return say(v.cerca !== null && w[0] === v.cerca ? T(`${nom[0]} estuvo más cerca del hoyo`, `${nom[0]} was closest to the hole`) : w.length ? T(`${nom[0]} se salvó del libro`, `${nom[0]} escaped the book`) : T("El libro los atrapó a todos", "The book got everyone"), v.duelo ? T("Gana el desempate", "Wins the tiebreaker") : v.ronda < REGLAS.LIBROS ? T(`Sigue el libro ${v.ronda + 1}`, `Book ${v.ronda + 1} is next`) : T("Fue el último libro", "That was the last book")); }
}
/** Tu círculo, para no perderte entre los demás. */
function guia(v, t, ms) {
  const p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !ended && !paused() && esta(p) && u === null; mio.visible = Boolean(va); if (va) { const o = guys[me()].root.position; mio.position.set(o.x, 0.032, o.z); mio.scale.setScalar(1 + Math.sin(ms / 240) * 0.05); }
  if (v?.maldad || objetivo.visible) { const w = va && REGLAS.puede(v, p, t) ? REGLAS.alcance(v, me(), t, -1, rumboD >= 0 ? rumboD : p.f) : -1; objetivo.visible = w >= 0; if (w >= 0) { const o = guys[w].root.position; objetivo.position.set(o.x, 0.036, o.z); objetivo.scale.setScalar(1 + Math.sin(ms / 90) * 0.08); } malo.pinta(w >= 0, !va, va && p.g > 0 ? clamp((p.g + REGLAS.ENFRIA - t) / REGLAS.ENFRIA) : 0); }
  if (v?.phase === "play" && !ensayo && t - v.at > 9000) $("teclas").hidden = true;
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = practican(t); while (ensayo && (w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") { practica(); break; } } const yo = ensayo.players[me()]; if (ensayo.phase === "play" && (yo.out !== null || REGLAS.depie(ensayo) < 2)) { otra ||= t + 1300; if (t > otra) practica(); } if (hubo && ensayo) deLaSala(copia(REGLAS.view(ensayo))); }
  const t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null, [w, h] = mv ? [mv, m] : [v, t]; reune(room.pausedAt ? 0 : dt); script(v, t); mundo.paginas(ended || sacri.activo() || (u !== null && !mv) ? null : w, h, dt);
  if (v && !paused()) { if (!ended) { suenaPaginas(w, h, mv ? "m" : ""); novedades(w, h, mv ? "m" : ""); gente(w, h, ms, dt, Boolean(mv)); } else guys.forEach((g) => mueveCuerpo(g, dt)); } else if (!v) guys.forEach((g, i) => { const a = (i / guys.length) * TAU + 0.4; g.root.position.set(Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5); g.root.rotation.y = 0; g.anima("idle"); mueveCuerpo(g, dt); g.disco.visible = true; g.disco.position.set(g.root.position.x, 0.02, g.root.position.z); });
  anfitrion(mv ? w : v, mv ? h : t, ms, dt * (room.pausedAt ? 0.3 : 1)); frameCamera(dt, v, t); guia(v, t, ms); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() { mundo.llena(); for (const g of guys) { g.root.visible = true; g.disco.visible = g.reja.visible = true; } await stage.calienta(crew, [mont, ...guys], mundo.DIBUJOS); mundo.limpia(); for (const g of guys) vacia(g); mio.visible = false; view = null; }

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto,@caro,@dani").split(",").slice(0, REGLAS.MAX), m = { t: "s", me: own, level, status: "waiting", maldad: malDePrueba(), error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, sac: sacDePrueba(), maldad: malDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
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
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([mont, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, hora, get eco() { return eco; }, get base() { return base; }, get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, get mont() { return mont; }, set ritmo(k) { hora(); ritmo = k; } };
