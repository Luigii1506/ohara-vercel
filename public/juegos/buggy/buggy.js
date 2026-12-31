// «Las manos de Buggy»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en buggy-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&meta=7][&lag=160][&bucle=1][&ya=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres)
// Palanca (o WASD / flechas) y dos botones: Aventar (Espacio) y Cuchillazo (K).
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso lo tuyo se ve al instante. Cuando una mano toca a alguien se ve un
// destello de una vez, pero que se desarme (o que la desvió) se enseña hasta que la sala lo dijo o ya pasó `SEGURO`: así nadie se desarma y luego «se arma» solo.
import * as THREE from "three";
import * as REGLAS from "./buggy-reglas.js";
import * as audio from "./buggy-audio.js";
import { crearBot, crearBots } from "./buggy-bot.js";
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
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
const CONFETI = ["#ffc53a", "#ffffff", "#6ad8ff", "#e23b32", "#ffe89a"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>', MANITA = $("flecha").querySelector("svg").outerHTML;
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.72, GRANDE = 1.18, { hacia, vivo: esta } = REGLAS;
let mundo, crew, jefe, guantes = [], guys = [], podio = [], mio, punta, objetivo, tirada, mira, shake = 0, pista = 0;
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
/** ¿Ya es seguro? Lo dijo la sala, lo hice yo, o ya pasó un ratito y nadie lo desmintió. */
const SEGURO = 260, seguro = (h, t, muestra) => Boolean(muestra || ensayo || !base || (h.h === "desvia" && h.i === me()) || base.hechos.some((q) => q.key === h.key) || t - h.t > SEGURO);
/** Los puntos que se enseñan: los que ya dijo la sala (nunca uno que luego se quite). */
const puntos = (v, i) => (ensayo || !base?.players[i] ? v.players[i].score : base.players[i].score);

// ---------- La gente: los payasos de Buggy, cada quien con su color, su manota y su nariz roja ----------
const ROPA = TRAJES.payaso.ropa, discoG = new THREE.CircleGeometry(0.5, 40).rotateX(-PI / 2), aroG = new THREE.RingGeometry(0.44, 0.53, 44).rotateX(-PI / 2), mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), PARTES = { head: [0, 1.56, 0], root: [0, 0.72, 0], footL: [0.2, 0.08, 0.04], footR: [-0.2, 0.08, 0.04] };
function muneco(g, i) {
  const plano = (geo, c, o, y) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.renderOrder = 2; m.position.y = y; m.visible = false; scene.add(m); return m; };
  // Cómo queda parada cada parte: con eso se separan la cabeza, el cuerpo y los zapatos sin que se vean chuecos.
  g.anima("stand"); g.update(1); g.root.updateMatrixWorld(true); mA.copy(g.root.matrixWorld).invert(); g.reposo = Object.fromEntries(Object.keys(PARTES).map((k) => [k, mA.clone().multiply(g.bones[k].matrixWorld)])); g.anima("idle");
  g.root.scale.setScalar(SIZE); scene.add(g.root); g.sombra = mundo.sombra(0.62); scene.add(g.sombra); g.fondo = plano(discoG, "#ffffff", 0.5, 0.02); g.aro = plano(aroG, color(i), 1, 0.026); g.mano = mundo.crearMano(color(i)); g.manoS = mundo.sombra(0.36); scene.add(g.manoS); g.estela = mundo.crearEstela(color(i)); g.raya = mundo.crearRaya(color(i)); g.tajo = mundo.crearTajo(color(i));
  return Object.assign(g, { i, giro: 0, puff: 0, lejos: true, visto: {}, fuera: false, caida: null, guardado: null, M: { pos: V(), off: V(), antes: V(), modo: "", gira: 0, esc: 0.7, ya: false } });
}
const cosas = (g) => [g.root, g.sombra, g.fondo, g.aro, g.mano, g.manoS, g.estela.m, g.raya, g.tajo], sinMano = (g) => { g.mano.visible = g.manoS.visible = g.estela.m.visible = g.raya.visible = g.tajo.visible = false; g.M.ya = false; g.estela.limpia(); };
/** Los huesos que se movieron a mano regresan a como los dejó la animación. */
function entero(g) { if (!g.guardado) return; for (const [k, p, q, s] of g.guardado) { const b = g.bones[k]; b.position.copy(p); b.quaternion.copy(q); b.scale.copy(s); } g.guardado = null; }
const vacia = (g) => { entero(g); g.sombra.visible = g.fondo.visible = g.aro.visible = false; g.sombra.scale.setScalar(0.62); }, guarda = (g) => { g.guardado ??= Object.keys(PARTES).map((k) => { const b = g.bones[k]; return [k, b.position.clone(), b.quaternion.clone(), b.scale.clone()]; }); };
/** Avanza la animación. La mano derecha del cuerpo no se ve: ahí va la manota. */
const anda = (g, dt, conMano = false) => { entero(g); g.update(dt); g.bones.handR.scale.setScalar(conMano ? 1 : 0.001); };
const qw = new THREE.Quaternion(), ew = new THREE.Euler(), sw = V(), pw = V();
/** Pone una parte suelta (cabeza, cuerpo o zapato) en un lugar de la pista: x, y, z = su centro. */
function parte(g, k, x, y, z, rx, ry, rz, s = 1) { const b = g.bones[k], [a, c, d] = PARTES[k]; b.parent.updateWorldMatrix(true, false); mA.compose(pw.set(x, y, z), qw.setFromEuler(ew.set(rx, ry, rz, "YXZ")), sw.setScalar(SIZE * s)).multiply(mB.makeTranslation(-a, -c, -d)).multiply(g.reposo[k]); mB.copy(b.parent.matrixWorld).invert().multiply(mA).decompose(b.position, b.quaternion, b.scale); b.updateMatrixWorld(true); }
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(...cosas(g)); for (const id of ["tags", "marca"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null; $("marca").className = `m${room.seats.length}`;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: ROPA, traje: s.traje }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}`, innerHTML: MANITA }); t.append(nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name)); f.insertAdjacentHTML("beforeend", MANITA); f.append(el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
}
/** La carpa se arma con su tamaño (crece con cuánta gente juega). Si Ohara la cambia mientras esperan, se quita la anterior. */
let armada = "", base0 = null;
function arma(level, n) {
  const r = REGLAS.tamano(REGLAS.NIVEL[level] ? level : 2, n), k = `${r}`; if (k === armada) return; if (armada) { for (const o of [...scene.children]) if (!base0.has(o) && !o.userData.fijo) scene.remove(o); seats.key = ""; ESTRELLAS.length = 0; } else base0 = new Set(scene.children); armada = k; pista = r; mundo = crearMundo(stage, r);
  jefe = crew.crear({ color: COLORES[0], ropa: TRAJES.buggy.ropa }); jefe.root.scale.setScalar(GRANDE); jefe.root.position.copy(mundo.buggy); scene.add(jefe.root); const s = mundo.sombra(1); s.position.copy(mundo.buggy).setY(mundo.buggy.y + 0.02); scene.add(s); guantes = [1, -1].map((lado) => Object.assign(mundo.crearMano("#ffc53a"), { lado, at: V() }));
  const anillo = (a, b, c, o = 0.95) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 44).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.visible = false; m.renderOrder = 3; scene.add(m); return m; }; mio = anillo(0.58, 0.67, "#ffffff"); objetivo = anillo(0.6, 0.76, "#ff3b2e"); tirada = anillo(0.62, 0.78, "#ffffff");
  punta = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.26, 3).rotateX(PI / 2).scale(1, 0.05, 1).translate(0, 0, 0.86), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false })); punta.renderOrder = 3; punta.visible = false; scene.add(punta); mira = mundo.crearRaya("#ffffff");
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
const techoAlto = () => (innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine") ? 8 : $("marca").getBoundingClientRect().bottom);
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan en la ronda siguiente. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["de esta ronda", "for this round"], regreso: () => T("Regresas en la siguiente ronda, con tus cortes", "You're back next round, cuts and all"), suelta: (i) => { vacia(guys[i]); sinMano(guys[i]); guys[i].bones.handR.scale.setScalar(1); }, esconde: (i) => { vacia(guys[i]); sinMano(guys[i]); guys[i].fuera = true; if (i === me()) mio.visible = punta.visible = objetivo.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Avienta tu mano: corta de ida y de regreso. Mientras anda fuera estás indefenso. De cerca usa el cuchillazo, que también desvía las manos. Practica mientras empieza.", "Throw your hand: it cuts on the way out and back. While it's away you're defenseless. Up close use the slash, which also knocks hands away. Practice while you wait.") })] : []));
}
const cortes = (n) => T(`${n} ${n === 1 ? "corte" : "cortes"}`, `${n} ${n === 1 ? "cut" : "cuts"}`);
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [cortes(p.score), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const orden = (room.view?.players ?? []).map((p, i) => [p.desvios ?? 0, i]).sort((a, c) => c[0] - a[0]), escudo = orden[0]?.[0] >= 2 && orden[0][0] > (orden[1]?.[0] ?? 0) ? orden[0] : null;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), list, ...(escudo ? [el("div", { className: "malvado" }, el("span", { textContent: T("🛡️ Quien desvió más manos:", "🛡️ Knocked away the most hands:") }), el("b", { textContent: `${arroba(escudo[1])} · ${escudo[0]}` }))] : []), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big", "flecha", "reloj"]) $(id).hidden = true; $("panel").hidden = false; said = ""; for (const o of [mio, punta, objetivo, tirada, mira]) o.visible = false; document.body.classList.add("podio"); entra.destello("#fff3c4", 0.7); view = null; mundo.limpia(); mundo.escena(true); for (const e of ESTRELLAS) e.visible = false;
  // Los tres primeros en sus tambores; los demás atrás, en una tarima, donde también se ven.
  const atras = rank.length - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.3), largo = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.3 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.65 : 0; /* nadie queda justo detrás de quien ganó */ if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(largo, 2, 1.3).translate(centro, 1, -2.3), mundo.toon("#2c4a78"), 0.035); mundo.pon(d, new THREE.BoxGeometry(largo + 0.1, 0.12, 1.4).translate(centro, 2, -2.3), mundo.toon("#ffcf3f"), 0.02); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], c = color(p.seat), alto = k < 3 ? [1.25, 0.8, 0.5][k] : 2.06, x = k < 3 ? [0, -1.85, 1.85][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2; if (k < 3) { const d = new THREE.Group(); mundo.pon(d, new THREE.CylinderGeometry(0.66, 0.72, alto, 32).translate(0, alto / 2, 0), mundo.toon(c), 0.03); for (const y of [0.1, alto - 0.04]) mundo.pon(d, new THREE.CylinderGeometry(0.74, 0.74, 0.09, 32).translate(0, y, 0), mundo.toon("#ffcf3f"), 0.02); d.position.set(x, 0, z); scene.add(d); podio.push(d); }
    vacia(g); sinMano(g); g.caida = null; g.podio = V(x, alto, z); g.sube = n > 6 && (k === 5 || k === 6); g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(SIZE); g.giro = k < 3 ? [0, 0.25, -0.25][k] : 0; g.root.rotation.set(0, g.giro, 0); tags[p.seat].classList.remove("sin", "out"); if (k > 2) tags[p.seat].classList.add("mini"); g.pose = k === 0 ? "gana" : ""; g.anima(k === 0 ? "cheer" : k < 3 ? "wave" : k === n - 1 ? "sit" : "idle"); g.cara(k === 0 ? "happy" : k === n - 1 ? "cry" : "open");
  });
  audio.ponte("calma"); audio.volumen(0.12); audio.efecto("gana"); mundo.festeja(1.6); for (let k = 0; k < 7; k++) setTimeout(() => { brillos(V((k % 3) - 1, 3.2, 1.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }); mundo.festeja(1.2); }, k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const otra = armada; arma(m.view?.level ?? m.level ?? 2, m.seats.length); const antesK = seats.key; seats(); if (vivo && (otra !== armada || antesK !== seats.key)) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = v.phase; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
const alReves = (g) => { g.lejos = true; g.visto = {}; g.caida = null; sinMano(g); };
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; base = eco = null; dichos.clear(); suena.clear(); for (const g of guys) { alReves(g); g.root.visible = true; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; apreta = null; tags.forEach((t) => t.classList.remove("out")); if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); guys.forEach(alReves); }
  if (v.phase === "lista") { suena.clear(); dichos.clear(); musica = ""; } if (v.phase === "play" && antes !== "lista") { suena.clear(); dichos.clear(); mundo.limpia(); } if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Lo que acaba de pasar: se ve y se oye una vez. */
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio(), en = (i) => guys[i].root.position;
  for (const h of v.hechos) {
    const key = `${muestra}${v.ronda}.${h.key}`; if (dichos.has(key)) continue; const mia = h.i === yo || h.j === yo, k = mia || yo < 0 ? 1 : 0.4, tarde = !vivo || t - h.t > 1100, at = h.x === undefined ? null : V(h.x, 0.75, h.z);
    if ((h.h === "corte" && h.como !== "luz") || h.h === "desvia") { // el destello sale luego luego; lo demás, cuando ya es seguro
      if (!dichos.has(`${key}·`)) { dichos.add(`${key}·`); if (!tarde) { audio.efecto("roce", k); const o = h.h === "corte" ? guys[h.j].root.position : guys[h.j].mano.position; mundo.dibujo("aro", V(o.x, 0.75, o.z), { de: 0.3, a: 1.5, vida: 0.16, giro: 0 }); } } if (!seguro(h, t, muestra)) continue;
    }
    dichos.add(key); if (h.h === "corte") { const g = guys[h.j], o = en(h.j), de = h.i < 0 ? null : h.como === "mano" ? { x: 2 * o.x - en(h.i).x, z: 2 * o.z - en(h.i).z } : en(h.i), va = h.como === "mano" && v.players[h.i].m?.e === "ida" ? REGLAS.apunte(v.players[h.i].m.f) : null, /* la mano va para allá: la cabeza sale igual */ dx = va ? va.x : de ? o.x - de.x : 0, dz = va ? va.z : de ? o.z - de.z : 0, l = Math.hypot(dx, dz) || 1; g.caida = { ronda: v.ronda, t0: t, dx: h.como === "luz" ? 0 : dx / l, dz: h.como === "luz" ? 0.3 : dz / l, x: o.x, z: o.z, giro: g.giro, ya: tarde }; } if (tarde) continue;
    if (h.h === "avisa" && h.i !== yo) audio.efecto("avisa", k);
    if (h.h === "sale") audio.efecto("sale", k);
    if (h.h === "tajo") { audio.efecto("aire", k); guys[h.i].visto.tajo = t; }
    if (h.h === "atrapa") { audio.efecto("atrapa", k); const p = en(h.i); mundo.onda(p, { r: 0.95, vida: 0.26, color: color(h.i) }); }
    if (h.h === "recoge") { audio.efecto("recoge", k); mundo.onda(en(h.i), { r: 1.2, vida: 0.36, color: color(h.i) }); if (h.i === yo) pop(T("¡Tu mano!", "Your hand!"), en(h.i).clone().setY(1.5), "yo"); }
    if (h.h === "piso") { audio.efecto("piso", k); mundo.humo(V(h.x, 0.08, h.z), 3, { size: 0.5, spread: 1, vida: 0.36 }); }
    if (h.h === "desvia") {
      audio.efecto("clang", k); const p = V(h.x, 0.75, h.z); mundo.dibujo("clang", p, { de: 0.5, a: 1.7, vida: 0.24 }); brillos(p, 14, ["#ffffff", "#ffe04a", "#9fdcff"], { up: 3.4, spread: 3.4, size: 0.32, life: 0.5 }); mundo.festeja(0.5); pop(T("¡Desviada!", "Blocked!"), p.clone().setY(1.6), h.i === yo ? "yo" : "hielo"); if (mia) { shake = Math.max(shake, 0.5); navigator.vibrate?.(h.j === yo ? [30, 30, 60] : 40); }
      if (h.j === yo) big(T(`¡${arroba(h.i)} te la desvió!`, `${arroba(h.i)} knocked it away!`), 1.1, true);
    }
    if (h.h === "corte") {
      const g = guys[h.j], o = en(h.j).clone().setY(0.7); mundo.papelitos(o, color(h.j)); audio.efecto("corte", k); mundo.festeja(1); shake = Math.max(shake, mia ? 0.95 : 0.4);
      if (h.como === "luz") { if (h.j === yo) big(T("¡Te quedaste en lo oscuro!", "Lost in the dark!"), 1.4, true); else pop(T("¡A oscuras!", "In the dark!"), o.clone().setY(1.7), "malo"); if (h.j === yo) navigator.vibrate?.([90, 40, 140]); continue; }
      mundo.dibujo("corte", o, { de: 0.55, a: 0.36, ancho: 4.4, vida: 0.24, giro: 0.5 + (h.j % 3) * 0.5, orden: 9 }); mundo.dibujo("pega", o, { de: 0.5, a: 1.7, vida: 0.2 }); g.cara("ouch", 0.6);
      pop(h.k > 1 ? T(`¡${h.k} de un tiro!`, `${h.k} in one throw!`) : "+1", en(h.i).clone().setY(1.7), h.i === yo ? "yo" : "", "#ffc53a"); if (h.i === yo) audio.efecto("punto"); if (h.k > 1) dice(T("¡Qué manotazo!", "What a hand!"), 1500, 500);
      if (h.j === yo) { big(T(`¡${arroba(h.i)} te cortó!`, `${arroba(h.i)} cut you!`), 1.2, true); navigator.vibrate?.([90, 40, 140]); } else if (h.i === yo) { big(h.k > 1 ? T(`¡${h.k} de un tiro!`, `${h.k} in one throw!`) : T("¡Corte!", "Cut!"), 0.8); navigator.vibrate?.(50); }
    }
  }
}

// ---------- Correr y los botones ----------
let rumboD = -1, apreta = null, mandado = 0;
function manda(t, g) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g } : {}) }; if (g && eco?.phase === "play") { if (g === 1) { const v = REGLAS.apunta(eco, me(), t, rumboD); if (v >= 0) m.v = v; } else m.a = REGLAS.punteria(eco, me(), t, rumboD); } mandado = performance.now(); if (ensayo) { REGLAS.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(REGLAS.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: manda lo que cambió. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || t >= v.until || !esta(p) || ended) { apreta = null; return; } const ms = performance.now();
  if (apreta) { const { g, desde } = apreta; if (REGLAS.puede(p, t)) { apreta = null; return manda(t, g); } if (ms - desde > (p.m ? 260 : 420)) { apreta = null; if (p.m) { audio.efecto("no"); const b = $(g === 2 ? "tira" : "taja"); b.classList.remove("nel"); void b.offsetWidth; b.classList.add("nel"); } } } if (rumboD !== p.d && ms - mandado > (rumboD < 0 ? 25 : 70)) manda(t, 0);
}
const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: contra los que ya están (juegan solos y se dejan); quien se desarma regresa enseguida. */
let bots = null;
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = room.seats.length; ensayo = REGLAS.create(n, (Math.random() * 2 ** 32) >>> 0, t, { level: Math.min(2, room.level ?? 2) }); ensayo.practica = true; REGLAS.advance(ensayo, t); REGLAS.advance(ensayo, t); ensayo.until = t + 3600000; bots = ensayo.players.map((_, j) => (j === me() ? null : crearBot(j, 0.15, Math.random, 0.2))); olvida(); deLaSala(copia(REGLAS.view(ensayo)));
}
function practican(t) { const v = eco; let hubo = false; if (!v || v.phase !== "play") return false; ensayo.at = Math.max(ensayo.at, t - 5000); bots.forEach((b, i) => { const d = b?.(v, t); if (d) hubo = REGLAS.move(ensayo, i, { q: ensayo.players[i].q + 1, t, ...d }, t) || hubo; }); return hubo; }
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Map();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() { const va = propio() >= 0 && !ended && u === null; $("pad").hidden = !va; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr · <kbd>Espacio</kbd> aventar · <kbd>K</kbd> cuchillazo", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run · <kbd>Space</kbd> throw · <kbd>K</kbd> slash"); if (va && !palo.puesta) palo.reposo(); }
/** Hacia dónde apunta el dedo o las teclas. */
function rumbea() {
  if (palo.puesta) { rumboD = Math.hypot(palo.dx, palo.dy) < 9 ? -1 : REGLAS.rumbo(palo.dx, palo.dy); return; }
  const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0), x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"), y = h("KeyS", "ArrowDown") - h("KeyW", "ArrowUp"); rumboD = x || y ? REGLAS.rumbo(x, y) : -1;
}
const BOTON = { 1: "taja", 2: "tira" }, boton = (g, on) => { $(BOTON[g]).classList.toggle("on", on); if (on) apreta = { g, desde: performance.now() }; };
/** Ya no hay dedos en la pantalla: los botones no pueden seguir apretados. */
function sinDedos() { for (const g of deDedo.values()) boton(g, false); deDedo.clear(); }
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); }
  window.focus(); if (e.isPrimary) { sinDedos(); palo.suelta(); } const b = e.target.closest?.(".boton"); if (!b) return palo.abajo(e); if (me() < 0 || ended) return; const g = b.id === "tira" ? 2 : 1; deDedo.set(e.pointerId, g); boton(g, true);
}, { passive: false });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { const g = deDedo.get(e.pointerId); if (g) { deDedo.delete(e.pointerId); boton(g, false); } });
const TECLA = { Space: 2, KeyJ: 2, Enter: 2, KeyK: 1, KeyL: 1, KeyE: 1, ShiftLeft: 1, ShiftRight: 1 };
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey) return; const a = TECLA[e.code], m = /^(Key[WASD]|Arrow)/.test(e.code); if (!a && !m) return; if (e.target.closest?.("#sonidos,#sacri,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (a) boton(a, true); else { teclas.add(e.code); rumbea(); } });
addEventListener("keyup", (e) => { if (TECLA[e.code]) boton(TECLA[e.code], false); if (teclas.delete(e.code)) rumbea(); });
addEventListener("blur", () => { teclas.clear(); rumbea(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); sinDedos(); palo.suelta(); apreta = null; rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): la carpa con el nombre · Buggy, que se desarma solo · una jugada de muestra y 3, 2, 1. */
const E = { jefe: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.buggy }, MFIN = 6100, entra = crearEntrada(); let u = null;
/** La muestra son las reglas de verdad con quienes siguen un guion: uno avienta su mano y corta; le avientan otra, la desvía de un cuchillazo y va por quien se quedó sin mano. */
const muestra = { s: null, m: 0, q: [], fase: 0, desde: 0 };
function guion(m) {
  const M = muestra, n = guys.length, dos = n < 3, C = dos ? 1 : 2; if (!M.s || m < M.m - 60) {
    M.m = 0; M.fase = 0; M.tiro = false; M.desde = 0; M.q = guys.map(() => 0); const s = (M.s = REGLAS.create(n, 5, 0, { level: 2 })); Object.assign(s, { phase: "play", at: 0, until: 1e9, latido: 1e9, ya: 0, wait: 0, tocado: true, barriles: [], sal: 11 });
    (dos ? [[1.9, 0.9, 16], [-2.2, 0.9, 0]] : [[-2.7, 0.7, 0], [1.5, 0.7, 16], [0.9, 3.5, 20]]).forEach(([x, z, f], i) => Object.assign(s.players[i], { x, z, f })); s.players.slice(3).forEach((p) => (p.in = false));
  }
  const s = M.s, A = s.players[0], P = s.players[C], ve = (a, b) => REGLAS.rumbo(b.x - a.x, b.z - a.z), dale = (i, d, g, a) => REGLAS.forma(s, { i, q: ++M.q[i], t: M.m + 1, d, ...(g ? { g } : {}), ...(a === undefined ? {} : { a }) }), pasa = () => { M.fase += 1; M.desde = M.m; };
  while (M.m + REGLAS.PASO <= m) {
    const t = M.m, e = t - M.desde, y = P.m && REGLAS.filosa(P.m) ? REGLAS.mano(s, P, t) : null;
    if (M.fase === 0 && t >= 700) { if (!dos) dale(0, -1, 2, 0); pasa(); if (dos) M.fase = 2; } else if (M.fase === 1 && !A.m && e > 900) pasa();
    else if (M.fase === 2 && !P.m && !M.tiro && e > 450) { M.tiro = true; const q = A.x - P.x, w = A.z - P.z; dale(C, -1, 2, REGLAS.giro(q, w)); } else if (M.fase === 2 && y && REGLAS.lejos(y, A) < 2.3) { dale(0, ve(A, y), 1); dale(0, -1); M.tiro = false; pasa(); }
    else if (M.fase === 3 && e > 550) { const l = REGLAS.lejos(A, P), d = ve(A, P); if (l < 1.35) { dale(0, d, 1); dale(0, -1); pasa(); } else if (A.d !== d) dale(0, d); }
    M.m += REGLAS.PASO; REGLAS.cuenta(s, M.m);
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.jefe - 80, chico: T("Las manos de", "The hands of"), grande: "Buggy" }, fichas: [{ de: E.jefe + 180, a: E.muestra - 80, chico: T("El payaso estrella de los mares", "The star clown of the seas"), grande: "Buggy" }] });
  if (entra.pasa("redoble", u, 120)) audio.efecto("redoble", 0.9); if (entra.pasa("publico", u, 1300)) { audio.efecto("publico"); mundo.festeja(1.4); for (const x of [-2.4, 2.4]) brillos(V(x, 2.6, -1), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }); }
  if (entra.pasa("jefe", u, E.jefe)) entra.destello("#ffe9b0", 0.45); if (entra.pasa("risa", u, E.jefe + 1500)) audio.efecto("risa"); if (entra.pasa("suelta", u, E.jefe + 1350)) audio.efecto("sale", 0.9);
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.7); dichos.clear(); guys.forEach(alReves); muestra.s = null; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); guys.forEach(alReves); mundo.limpia(); view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2000 + k * 660)) { big(String(3 - k), 0.62); audio.efecto("cuenta"); }
}

// ---------- LAS MANOS ----------
const tgt = V(), qm = new THREE.Quaternion(), em = new THREE.Euler();
/** La manota de `g` en este cuadro: en su lugar (con el brazo atrás si toma vuelo, barriendo si da un cuchillazo), volando, cayendo o caminando con los dedos. Nunca brinca: si la cuenta se
 *  corrige, llega de donde se veía. */
function laMano(g, v, p, t, ms, dt, { vista = true, quien = false } = {}) {
  const h = g.mano, M = g.M, m = p.m, vuela = m && m.e !== "avisa"; if (!vista) return sinMano(g); const o = g.root.position, en = v.phase === "play" || (v.phase === "fin" && t - v.at < 60); /* al terminar, las que iban volando regresan con su dueño */ let modo, esc = 0.66, y = 0;
  g.raya.visible = false; if (m && en && m.s - t > -260 && m.e !== "cae" && m.e !== "piso") { const d = REGLAS.apunte(m.f), k = t < m.s ? 0.35 + 0.65 * suave((t - m.a) / 120) : 1 - clamp((t - m.s) / 240); g.raya.pinta(m.x0, m.z0, d, m.l + 0.35, k, ms); }
  if (vuela && en) {
    const at = REGLAS.mano(v, p, t); modo = m.e === "cae" || m.e === "piso" ? m.e : "vuela"; esc = modo === "vuela" ? 1.2 : 1.05; if (modo === "vuela") y = 0.72; else if (modo === "cae") { const k = clamp((t - m.t) / REGLAS.VUELA); y = mix(0.72, 0.16, k) + Math.sin(PI * k) * 1.7; } else y = 0.17; tgt.set(at.x, y, at.z);
  } else { // con su dueño
    modo = "puesta"; let a = g.giro, r = 0.5, sube = 0.5 + Math.sin(ms / 260 + g.i) * 0.025, abre = -0.95; const w = g.visto.tajo === undefined ? 1 : (t - g.visto.tajo) / 210; g.pitch = -0.16; if (m?.e === "avisa") { const k = suave((t - m.a) / 110); abre = mix(-0.95, -2.5, k); r = mix(0.5, 0.66, k); sube = mix(0.5, 0.86, k); esc = mix(0.66, 0.9, k); if (!calm) sube += Math.sin(ms / 16) * 0.018; g.pitch = -0.5 * k; } else if (w >= 0 && w < 1) { const k = suave(w); abre = mix(-1.9, 1.5, k); r = 0.94; sube = 0.62; esc = 0.92; g.pitch = 0; } if (g.pose === "gana") { abre = -1.3; r = 0.74; sube = 1.12 + Math.sin(ms / 170) * 0.09; g.pitch = -1.15; esc = 0.95; }
    tgt.set(o.x + Math.sin(a + abre) * r, o.y + sube, o.z + Math.cos(a + abre) * r); g.mira = a + abre * (m?.e === "avisa" ? 0 : w < 1 && w >= 0 ? 0.75 : 0.12);
  }
  // De donde se veía hacia donde va: así no hay brincos ni al soltarla, ni al atraparla, ni si la sala corrige.
  if (!M.ya) { M.ya = true; M.off.set(0, 0, 0); M.esc = esc; M.gira = g.giro; } else if (modo !== M.modo || (modo !== "puesta" && Math.hypot(tgt.x - M.antes.x, tgt.z - M.antes.z) > 0.35 + 21 * dt)) { M.off.copy(h.position).sub(tgt); if (M.off.length() > 6) M.off.set(0, 0, 0); }
  M.antes.copy(tgt); M.modo = modo; M.off.multiplyScalar(Math.exp(-dt * (modo === "cae" ? 7 : quien ? 26 : 17))); h.position.copy(tgt).add(M.off); M.esc = mix(M.esc, esc, 1 - Math.exp(-dt * 16)); h.scale.setScalar(M.esc); h.visible = true; const cuchillos = modo === "puesta" || modo === "vuela"; h.arma(cuchillos); h.quieta();
  if (modo === "vuela") { M.gira += dt * (m.e === "punta" ? 26 : 21); em.set(0.12, M.gira, 0.1, "YXZ"); if (vivo && ms > (M.son ?? 0)) { M.son = ms + 120; audio.efecto("gira", quien || propio() < 0 ? 1 : 0.35); } }
  else if (modo === "cae") { M.gira += dt * 9; em.set(ms / 70, M.gira, 0, "YXZ"); }
  else if (modo === "piso") { const quiere = Math.atan2(p.x - h.position.x, p.z - h.position.z), camina = t - m.t > REGLAS.DUERME && p.out === null; M.gira = corre(M.gira, quiere, Math.min(1, dt * 8)); const k = ms / 62; em.set(0.42, M.gira, camina ? Math.sin(k) * 0.12 : Math.sin(ms / 90) * 0.05, "YXZ"); h.camina(camina ? k : ms / 240); if (camina && vivo && ms > (M.son ?? 0)) { M.son = ms + 150; audio.efecto("pasito", quien || propio() < 0 ? 1 : 0.3); } }
  else { M.gira = corre(M.gira, g.mira, Math.min(1, dt * 34)); em.set(g.pitch, M.gira, g.visto.tajo !== undefined && t - g.visto.tajo < 210 ? -0.5 : 0, "YXZ"); }
  h.quaternion.copy(qm.setFromEuler(em)); g.manoS.visible = modo !== "puesta"; g.manoS.position.set(h.position.x, 0.014, h.position.z); g.manoS.scale.setScalar(0.42 * (1 - clamp(h.position.y / 4) * 0.5)); g.estela.pinta(modo === "vuela" ? h.position : null, dt);
  // el tajo del cuchillazo
  const w = g.visto.tajo === undefined ? 1 : (t - g.visto.tajo) / 230; g.tajo.visible = modo === "puesta" && w >= 0 && w < 1; if (g.tajo.visible) { g.tajo.position.set(o.x, 0.6, o.z); g.tajo.rotation.y = g.giro; g.tajo.material.uniforms.k.value = w; }
}

// ---------- La gente en cada cuadro ----------
const ESTRELLAS = [], CAE = 560, JUNTA = 1650;
function estrella(k, pos, a) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false, fog: false })); s.scale.setScalar(0.24); s.renderOrder = 10; scene.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.5, pos.y + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.34); }
/** La banca: quien ya se desarmó mira desde la orilla, siempre en su mismo lugar. */
const banca = (i, n) => { const a = PI * (1.1 + 0.8 * ((i + 0.5) / n)), q = pista + 0.3; return V(Math.cos(a) * q, 0.28, Math.sin(a) * q); };
/** Se desarma como Buggy: la cabeza sale botando, el cuerpo se va para atrás y los zapatos se quedan parados. */
function desarma(g, e, ms, mareos) {
  const c = g.caida, s = e / 1000, cae = clamp(e / CAE), bota = (h, v, G) => { let y = h, w = v, q = s; for (let k = 0; k < 4; k++) { const T1 = (w + Math.sqrt(w * w + 2 * G * y)) / G; if (q < T1) return Math.max(0, y + w * q - (G * q * q) / 2); q -= T1; y = 0; w = Math.abs(w - G * T1) * 0.42; if (w < 0.5) return 0; } return 0; };
  g.root.position.set(c.x, 0, c.z); g.root.rotation.set(0, c.giro, 0); g.anima("stand"); g.cara(e < 260 ? "ouch" : "stars"); anda(g, 0.0001); guarda(g); g.root.updateMatrixWorld(true);
  const lejos = 1.15 * (1 - (1 - clamp(e / 900)) ** 2), chico = 1 - suave((e - JUNTA + 170) / 170), radio = 0.4, y = radio + bota(0.72, 4.3, 15), hx = c.x + c.dx * lejos, hz = c.z + c.dz * lejos, vuelta = (1 - (1 - clamp(e / 1000)) ** 2) * TAU;
  // el cuerpo primero (la cabeza y los zapatos cuelgan de él)
  const cuerpo = 1 - suave((e - 760) / 180), atras = suave(e / 330); parte(g, "root", c.x + c.dx * 0.34 * atras, mix(0.52, 0.24, atras * atras), c.z + c.dz * 0.34 * atras, 0, c.giro, 0, Math.max(0.001, cuerpo)); { const ax = V(c.dz, 0, -c.dx); if (ax.lengthSq() > 0.01) { const b = g.bones.root; b.parent.updateWorldMatrix(true, false); q0.setFromRotationMatrix(b.parent.matrixWorld); spin.setFromAxisAngle(ax.normalize(), atras * 1.45); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); b.updateMatrixWorld(true); } }
  parte(g, "head", hx, y, hz, -vuelta * 1, c.giro * (1 - cae), Math.sin(e / 130) * 0.12 * (1 - clamp((e - 900) / 500)), chico); const cs = Math.cos(c.giro) * 0.2 * SIZE, sn = Math.sin(c.giro) * 0.2 * SIZE; for (const [k, d] of [["footL", 1], ["footR", -1]]) parte(g, k, c.x + cs * d * 1.25, 0.075 + Math.max(0, Math.sin(PI * clamp(e / 260))) * 0.12, c.z - sn * d * 1.25, 0, c.giro + d * 0.25 * cae, 0, chico);
  g.sombra.visible = true; g.sombra.position.set(hx, 0.012, hz); g.sombra.scale.setScalar(0.48 * chico); if (e > 420 && mareos < 22 && chico > 0.5) for (let q = 0; q < 3; q++) estrella(mareos++, V(hx, y + 0.5, hz), ms / 260 + (q * TAU) / 3); return mareos;
}
function gente(v, t, ms, dt, esMuestra) {
  let mareos = 0; const yo = esMuestra ? -1 : propio(), jugando = v.phase === "play", n = v.players.length, luz = v.phase === "play" ? REGLAS.luz(v, t) : 99;
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo, pos = g.root.position; vacia(g); if (!p.in && v.sac && (v.sac.a === i || v.sac.b === i)) { sinMano(g); return; } // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = p.in && !(u !== null && u >= E.jefe && u < E.muestra); if (p.in && g.fuera) { g.fuera = false; alReves(g); } if (!g.root.visible) { g.lejos = true; return sinMano(g); }
    const piso = () => { g.sombra.visible = g.fondo.visible = g.aro.visible = true; g.sombra.position.set(pos.x, 0.012, pos.z); for (const o of [g.fondo, g.aro]) { o.position.x = pos.x; o.position.z = pos.z; } }, cayo = p.out !== null && (g.caida?.ronda === v.ronda || !v.hechos.some((h) => h.h === "corte" && h.j === i)), conMano = Boolean(p.m) && p.m.e !== "avisa" && v.phase !== "fin"; g.pose = v.phase === "fin" && i === v.gana ? "gana" : "";
    if (cayo) { // ya se desarmó
      const e = g.caida ? t - g.caida.t0 : 9e9; if (g.caida && !g.caida.ya && e < JUNTA) { mareos = desarma(g, Math.max(0, e), ms, mareos); if (al(`puf${i}.${v.ronda}`, e, 800, 400)) mundo.humo(V(g.caida.x + g.caida.dx * 0.4, 0.3, g.caida.z + g.caida.dz * 0.4), 4, { size: 0.7 }); g.enBanca = false; return laMano(g, v, p, t, ms, dt, { vista: conMano && !(p.m.e === "piso"), quien: own }); }
      const b = banca(i, n); if (!g.enBanca) { g.enBanca = true; if (g.caida && vivo && !g.caida.ya) mundo.humo(V(b.x, 0.5, b.z), 4, { size: 0.8 }); } pos.copy(b); g.lejos = true; g.giro = Math.atan2(-b.x, -b.z); g.root.rotation.set(0, g.giro, 0); const gana = v.phase === "fin" && i === v.gana; g.anima(gana ? "cheer" : "sit"); g.cara(gana ? "happy" : e < 3200 ? "cry" : "open"); anda(g, dt); return laMano(g, v, p, t, ms, dt, { vista: conMano && p.m.e !== "piso", quien: own });
    }
    if (g.caida || g.enBanca) { if (g.enBanca && vivo && (ensayo || jugando)) { const o = REGLAS.donde(v, p, t); mundo.humo(V(o.x, 0.4, o.z), 5, { size: 0.8 }); audio.efecto("regresa", own ? 1 : 0.3); } g.caida = null; g.enBanca = false; g.lejos = true; sinMano(g); }
    const at = REGLAS.donde(v, p, t), h = hacia(p.f), camina = jugando && p.out === null && p.d >= 0 && t > p.quieto && !paused(), toma = p.m?.e === "avisa" ? clamp((t - p.m.a) / 110) : 0, suelto = p.m && p.m.e === "ida" ? 1 - clamp((t - p.m.s) / 260) : 0, w = g.visto.tajo === undefined ? 1 : (t - g.visto.tajo) / 230, taja = jugando && w >= 0 && w < 1;
    if (g.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 6) { pos.set(at.x, 0, at.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); g.M.ya = false; } acercar(pos, at, dt, own ? 30 : 15, REGLAS.VEL); pos.y = 0; const d = p.m && (toma || suelto) ? REGLAS.apunte(p.m.f) : h; let anim = "idle", cara = "open", giro = Math.atan2(d.x, d.z);
    if (v.phase === "fin") { const gana = v.gana < 0 || i === v.gana; anim = gana ? "cheer" : "stand"; cara = gana ? "happy" : "cry"; if (i === v.gana) giro = 0; }
    else if (p.out !== null) cara = "ouch"; else if (camina) { anim = "run"; if (conMano) cara = "ouch"; if (ms > g.puff) { g.puff = ms + 190; mundo.humo(V(pos.x - h.x * 0.25, 0.05, pos.z - h.z * 0.25), 1, { size: 0.3, up: 0.4, spread: 0.3, vida: 0.34, cerca: 0.06, alpha: 0.85 }); } } else if (u !== null && u < E.jefe) anim = i % 3 ? "cheer" : "wave"; else if (conMano && jugando) cara = "ouch"; if (toma) cara = "wink";
    g.giro = corre(g.giro, giro, Math.min(1, dt * (toma || taja || suelto ? 40 : 16))); g.incl = mix(g.incl ?? 0, camina ? 0.1 : 0, Math.min(1, dt * 24)); g.root.rotation.set(g.incl, g.giro, 0, "YXZ"); g.anima(anim); g.cara(cara); anda(g, camina ? dt * 1.15 : dt);
    if (toma) { const k = suave(toma); turn(g, "spine", Y, -0.75 * k); turn(g, "spine", X, -0.16 * k); turn(g, "upperR", X, 1.1 * k); turn(g, "upperL", X, -1.1 * k); pos.y = 0; } else if (suelto) { const k = suelto; turn(g, "spine", Y, 0.8 * k); turn(g, "spine", X, 0.3 * k); turn(g, "upperR", X, -1.75 * k); turn(g, "upperL", X, 0.9 * k); }
    else if (taja) { const k = suave(w); turn(g, "spine", Y, mix(-0.8, 0.9, k)); turn(g, "upperR", X, -1.35); g.root.rotation.x = 0.16; } else if (!conMano && v.phase !== "fin" && u === null) { turn(g, "upperR", X, -0.55); turn(g, "foreR", X, -0.5); }
    const fuera = jugando && p.fue > 0 && Math.hypot(pos.x, pos.z) > luz; if (fuera && !esMuestra) { const s = Math.ceil((REGLAS.OSCURO - p.fue) / 1000); globo(`o${i}`, String(Math.max(1, s)), pos.clone().setY(2.3), "cuenta"); if (own && g.visto.osc !== s) { g.visto.osc = s; audio.efecto("oscuro"); navigator.vibrate?.(60); } } else g.visto.osc = 0;
    laMano(g, v, p, t, ms, dt, { quien: own }); piso();
  });
  guys.forEach((g, i) => { const p = v.players[i], sin = jugando && (Boolean(p.m) || p.out !== null); for (const e of [tags[i], fichas[i]]) e.classList.toggle("sin", sin); }); for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}
/** Alguien se sacrifica: todos aparecen juntos y de frente en el centro; al acabar, cada quien sigue donde iba. */
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.escena(null); for (const g of guys) alReves(g); view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (esta(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; for (const e of ESTRELLAS) e.visible = false; for (const g of guys) { vacia(g); sinMano(g); g.root.visible = false; } } const fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length;
  mundo.escena(true); rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i), f = Math.floor(n / fila), en = f ? rivales.length - fila : fila; entero(g); if (sacri.ido(i)) return; g.root.visible = true; if (nueva) { g.root.position.set(n < 0 ? 0 : ((n % fila) - (en - 1) / 2) * 1.7, 0, n < 0 ? 3.5 : -f * 1.7); g.root.rotation.set(0, 0, 0); g.incl = 0; g.giro = 0; } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); anda(g, dt, true); } });
}

// ---------- Buggy ----------
let dijo = { text: "", desde: 0, hasta: 0 }; /** Lo que dice durante la partida (cortito y sin estorbar). */ const dice = (text, dura = 1500, espera = 0) => (dijo = { text, desde: performance.now() + espera, hasta: performance.now() + espera + dura });
function capitan(v, t, ms, dt) {
  const g = jefe, o = g.root.position; let anim = "idle", cara = "open", giro = Math.sin(ms / 2600) * 0.14, rueda = 0, alza = 0; const cab = () => o.clone().setY(o.y + 2.9);
  if (u !== null && u >= E.jefe && u < E.muestra) { const m = u - E.jefe; giro = 0; anim = m < 1350 ? "wave" : "cheer"; cara = m > 1350 ? "happy" : "open"; if (m < 1350) globo("b", T("¿¡Quién dijo narizota!?", "Who said big nose?!"), cab(), "grande"); else globo("b", T("¡Que vuelen las manos!", "Let the hands fly!"), cab(), "grande"); rueda = suave((m - 1350) / 420); }
  else if (u !== null && u < E.jefe) { anim = "cheer"; cara = "happy"; } else if (v?.phase === "fin" || ended) { anim = "cheer"; cara = "happy"; rueda = 0.6; } else if (ms > dijo.desde && ms < dijo.hasta) { anim = "wave"; alza = 1; }
  if (ms > dijo.desde && ms < dijo.hasta && u === null && !ended && !paused()) globo("b", dijo.text, cab());
  g.root.rotation.y = corre(g.root.rotation.y, giro, Math.min(1, dt * 8)); g.anima(anim); g.cara(cara); g.update(dt); for (const k of ["handL", "handR"]) g.bones[k].scale.setScalar(0.001);
  for (const q of guantes) { const a = ms / 420 + (q.lado > 0 ? 0 : PI), k = rueda, r = 1.55; tgt.set(mix(o.x + q.lado * 0.86, o.x + Math.sin(a) * r, k), mix(o.y + 0.78 + Math.sin(ms / 330 + q.lado) * 0.07 + alza * 0.5, o.y + 1.5 + Math.sin(a * 2) * 0.35, k), mix(o.z + 0.42, o.z + 0.35 + Math.cos(a) * 0.9, k)); q.at.lerp(tgt, 1 - Math.exp(-dt * 12)); if (!q.visible) q.at.copy(tgt); q.visible = true; q.position.copy(q.at); q.scale.setScalar(1.25); em.set(mix(-0.9, 0.2, k), mix(g.root.rotation.y + q.lado * 0.35, a * 3, k), 0, "YXZ"); q.quaternion.setFromEuler(em); }
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
/** Lo que se ve de la carpa en un teléfono: siempre más de lo que alcanza una mano (`largo` ≤ 6.4), así nadie te corta desde donde no lo ves. */
const VENTANA = 12.4;
function toma(v, t) {
  if (ended) { const n = guys.length; return { x: n === 8 || n === 6 ? -0.45 : 0, y: n > 3 ? 2.3 : 1.95, z: 0, w: n > 6 ? 7.8 : n > 4 ? 7 : 6.4, h: n > 3 ? 5.2 : 4.7, tilt: 0.13, dist: 14, e: 9 }; } const f = v && sacri.foco(), k = ancho(), muchos = v && v.players.filter(esta).length > 5;
  if (f) return f.de === "a" ? { x: 0, y: 1.1, z: 2.8, w: 4.3, h: 4.2, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { x: 0, y: 0.9, z: muchos ? 0.8 : 1.3, w: muchos ? 7 : 5.8, h: muchos ? 5.4 : 4.9, tilt: 0.46, dist: 14, e: 9 } : { x: 0, y: 2, z: 0, w: 5.6, h: 5, tilt: 0.16, dist: 14, e: 7 };
  const todo = { x: 0, y: 0.3, z: -0.25 - 0.35 * k, w: pista * 2 + 1.5, h: pista * 1.62 + mix(2.1, 3.1, k), tilt: 0.94, dist: 34, e: 5 }; if (!v) return todo;
  if (v.phase === "fin" && v.gana >= 0) { const o = guys[v.gana].root.position; return { x: o.x, y: 1.1, z: o.z, w: mix(5.4, 9, k), h: 5, tilt: 0.5, dist: 17, e: 3.4 }; }
  const own = v.players[me()], sigue = own && esta(own) && (v.phase === "play" || v.phase === "lista"); if (!sigue || (k > 0.5 && innerHeight > 560)) return todo;
  const w = Math.min(VENTANA, todo.w), h = Math.min(todo.h, 11.4), p = guys[me()].root.position, mx = Math.max(0, (todo.w - w) / 2), mz = Math.max(0, (todo.h - h) / 1.62); return { ...todo, w, h, x: clamp(p.x, -mx, mx), z: todo.z + clamp(p.z, -mz, mz), e: 6 };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.jefe) { const q = calm ? 0.7 : paso(u, 0, E.jefe); return { x: 0, y: 4.6 - q * 1.6, z: -pista * 0.4, w: mix(11, 21, k) - q * 1.6, h: 13 - q * 2.4, tilt: 0.2 + q * 0.12, yaw: calm ? 0 : 0.34 - q * 0.34, dist: 24, ...libre }; }
  if (u < E.muestra) { const q = calm ? 0.6 : paso(u, E.jefe, E.muestra), p = mundo.buggy; return { x: p.x, y: p.y + 1.45, z: p.z, w: 5.6 - q * 0.6, h: 5.3 - q * 0.6, tilt: 0.05, yaw: calm ? 0 : -0.28 + q * 0.32, dist: 12, ...libre }; }
  const m = u - E.muestra, q = calm ? 1 : suave((m - 900) / 1500); return { x: mix(-0.6, -0.4, q), y: 0.6, z: guys.length < 3 ? 0.9 : 1.6, w: mix(mix(7.6, 8.4, q), 13, k), h: mix(6.8, 7.4, k), tilt: 0.78, yaw: 0, dist: 24 };
}
const raiz = document.documentElement.style; let topes = ""; const pone = (a, b) => { const k = `${a}·${b}`; if (k === topes) return; topes = k; raiz.setProperty("--mapa-top", `${a}px`); raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")); if (marca) { const y = Math.round(marca.bottom) + 8; pone(y, wide ? 70 : y); }
  const izq = wide && marca && W < pista * 2.3 * (H / (pista * 1.7)) + marca.right * 2 ? marca.right + 4 : 4, free = { top: ended ? 24 : esp ? (wide ? 8 : esp.bottom + 6) : wide ? 10 : marca ? marca.bottom + 4 : 120, bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : sacri.activo() ? Math.round(H * (H < 480 ? 0.16 : 0.2)) : wide ? 10 : !$("pad").hidden ? 126 : 16, left: ended || sacri.activo() ? 4 : izq, right: wide && pnl ? W - pnl.left + 14 : wide && H < 560 && !$("pad").hidden ? 128 : 4 };
  const goal = { yaw: 0, ...free, ...toma(v, t) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.15, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H); pintaGlobos(); flecha(v, t, W, H);
}
/** Tu mano está tirada y no se ve en tu pantalla: una flecha en la orilla dice por dónde. */
function flecha(v, t, W, H) {
  const f = $("flecha"), g = guys[propio()], p = v?.players[propio()]; let on = Boolean(g && p?.m && (p.m.e === "piso" || p.m.e === "cae") && esta(p) && v.phase === "play" && u === null && !ended && !paused()); if (on) { cam.copy(g.mano.position); const [x, y] = project(cam), wide = W >= H, marca = $("marca").hidden ? null : $("marca").getBoundingClientRect(), arriba = (wide || !marca ? 8 : marca.bottom) + 42, izq = wide && marca ? marca.right + 42 : 40, abajo = H - 46;
    on = x < izq - 44 || x > W + 4 || y < arriba - 44 || y > H + 4; if (on) { const cx = clamp(x, izq, W - 40), cy = clamp(y, arriba, abajo - (cx < 176 || cx > W - 230 ? 200 : 0)); f.style.setProperty("--x", `${cx}px`); f.style.setProperty("--y", `${cy}px`); f.style.setProperty("--r", `${Math.atan2(y - cy, x - cx)}rad`); f.style.setProperty("--c", color(propio())); } } f.hidden = !on;
}
/** Los nombres a los pies de cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mute", "sacri"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, tapan = ended ? [] : ["marca"].map((id) => $(id)).filter((e) => !e.hidden).map((e) => e.getBoundingClientRect()), techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i], enPartes = w.caida && !w.enBanca; g.hidden = cine || !w.root.visible || enPartes; if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1] + (w.sube ? -18 : 0), w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; } g.classList.toggle("mini", Boolean(w.enBanca)); if (v?.phase === "play" || v?.phase === "fin") g.classList.toggle("out", Boolean(w.enBanca));
    const [x, y] = project(cam.set(o.x, w.enBanca ? 0.2 : 0, o.z + (w.enBanca ? 0.3 : 0.62))), a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 20 || (i !== me() && tapan.some((b) => x > b.left && x < b.right && y < b.bottom + 6 && y > b.top - 60))) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y, w: a, h, orden: i === me() ? 0 : w.enBanca ? 3 : 2 });
  });
  lista.sort((a, b) => a.orden - b.orden || a.y - b.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!q.podio) { const tope = techo(q.x, q.w); if (q.y < tope) q.y = tope; for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: los cortes de cada quien, con su barrita hacia la meta, y si trae su mano. Al terminar es EXACTAMENTE el resultado. */
function marcador(v) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!on) return; const l = v.players.map((_, i) => puntos(v, i)), top = Math.max(...l);
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, antes = Number(n.textContent); if (antes !== l[i]) { pon(n, String(l[i])); n.className = ""; void n.offsetWidth; n.className = l[i] > antes ? "sube" : ""; f.style.setProperty("--n", clamp(l[i] / v.meta).toFixed(3)); } f.classList.toggle("va", top > 0 && l[i] === top); f.classList.toggle("casi", l[i] === v.meta - 1); f.classList.toggle("mira", (v.phase === "play" || v.phase === "fin") && v.gana < 0 && (!p.in || Boolean(guys[i].caida))); });
}
function script(v, t) {
  marcador(v); const own = v?.players[propio()], e = v ? t - v.at : 0;
  if (!v || ended || ensayo) return; if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  const META = T(`Gana quien junte ${cortes(v.meta)}`, `First to ${cortes(v.meta)} wins`);
  if (v.phase === "intro") { const m = u - E.muestra, f = muestra.fase; if (m < 0) return say(""); if (m > MFIN || f > 3) return say(META, T("Cada corte es 1 punto", "Each cut is 1 point")); return f < 2 ? (f === 0 || m < 1500 ? say(T("¡Avienta tu mano!", "Throw your hand!"), T("Corta de ida y de regreso", "It cuts going out and coming back")) : say(T("Mientras regresa, estás indefenso", "Until it's back, you're defenseless"), "")) : f === 2 ? say(T("¿Viene una mano?", "Hand coming your way?"), T("¡Un cuchillazo la desvía!", "A slash knocks it away!")) : say(T("¡Se quedó sin mano!", "They've lost their hand!"), T("No se puede defender", "They can't defend themselves")); }
  if (v.phase === "lista") { musica !== "juego" && audio.ponte((musica = "juego")); if (al("ronda", e, 60, 900)) { audio.efecto("ronda"); big(T(`Ronda ${v.ronda}`, `Round ${v.ronda}`), 1); } for (let k = 0; k < 2; k++) if (al(`l${k}`, e, REGLAS.LISTA - 1300 + k * 650, 400)) { big(String(2 - k), 0.6); audio.efecto("cuenta"); } return say(META, ""); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), ""); }
    if (al("ya", e, 0, 1200)) { big(T("¡A cortar!", "Slice away!"), 0.9); audio.efecto("ya"); } const casi = v.players.findIndex((_, i) => puntos(v, i) === v.meta - 1), osc = REGLAS.apagado(v, t), modo = casi >= 0 ? "casi" : osc ? "oscuro" : "juego"; if (musica !== modo) audio.ponte((musica = modo));
    if (al("casi", e, 900, 1500) && casi >= 0) { const l = v.players.flatMap((_, i) => (puntos(v, i) === v.meta - 1 ? [i] : [])); audio.efecto("alarma"); big(l.includes(propio()) ? T("¡Te falta 1!", "1 to go!") : l.length > 1 ? T(`¡A ${l.length} les falta 1!`, `${l.length} players need 1 more!`) : T(`¡A ${arroba(casi)} le falta 1!`, `${arroba(casi)} needs 1 more!`), 1.4, !l.includes(propio()) && propio() >= 0); }
    if (osc && al("luces", t - v.at, REGLAS.NIVEL[v.level].apaga, 900)) { audio.efecto("luces"); big(T("¡Luces fuera!", "Lights out!"), 1.2, true); dice(T("¡Todos al centro!", "Everyone to the middle!"), 1700, 1150); }
    if (own && !own.in) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), T("Regresas en la siguiente ronda", "You're back next round")); if (own && own.out !== null && guys[propio()].caida) return own.m && REGLAS.filosa(own.m) ? say(T("¡Tu mano todavía corta!", "Your hand still cuts!"), "") : say(T("Te desarmaron", "You fell to pieces"), T("Regresas en la siguiente ronda", "You're back next round"));
    if (own && osc && own.fue > 0) return say(T("¡Métete a la luz!", "Get into the light!"), T("En lo oscuro quedas fuera", "Stay in the dark and you're out")); if (own?.m && (own.m.e === "cae" || own.m.e === "piso")) return say(T("¡Ve por tu mano!", "Go get your hand!"), T("O espera: regresa caminando", "Or wait: it's walking back")); if (own?.m && own.m.e !== "avisa") return say(T("¡Sin mano! ¡Esquiva!", "No hand! Dodge!"), T("Ya viene de regreso", "It's on its way back"));
    return osc ? say(T("Quédate en la luz", "Stay in the light"), META) : say(META, "");
  }
  if (v.phase === "fin") { const w = v.gana, l = v.players.flatMap((p, i) => (esta(p) ? [i] : [])); if (w >= 0) { if (al("fin", e, 0)) { musica = ""; audio.ponte("nada"); audio.efecto("fin"); mundo.festeja(1.6); big(w === propio() ? T("¡Ganaste!", "You won!") : T(`¡${arroba(w)} ganó!`, `${arroba(w)} wins!`), 2.4); for (let k = 0; k < 4; k++) setTimeout(() => brillos(guys[w].root.position.clone().setY(1.8), 22, CONFETI, { up: 5, spread: 2.6, size: 0.36, life: 1.3 }), k * 380); } return say(T(`Juntó ${cortes(v.players[w].score)}`, `Got ${cortes(v.players[w].score)}`), ""); }
    if (v.dormidos) return say(T("Nadie jugó", "Nobody played"), ""); if (al("finr", e, 350, 900)) { audio.efecto("publico", 0.8); mundo.festeja(1); } return l.length === 1 ? say(T(`${l[0] === propio() ? "Quedaste" : `Quedó ${arroba(l[0])}`} en pie`, `${l[0] === propio() ? "You were" : `${arroba(l[0])} was`} the last one standing`), T("Los puntos son por cortes", "Points come from cuts")) : say(T("¡Nadie quedó en pie!", "Nobody left standing!"), T("Los puntos son por cortes", "Points come from cuts")); }
}
let musica = "";
/** Tu círculo, hacia dónde va a salir tu mano, a quién alcanzas y los botones. */
function guia(v, t, ms) {
  const i = me(), p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !ended && !paused() && esta(p) && u === null, pos = guys[i]?.root.position, con = va && REGLAS.armado(p), g = guys[i]; mio.visible = va; punta.visible = con; if (va) { mio.position.set(pos.x, 0.034, pos.z); mio.material.color.set(con ? "#ffffff" : "#ff5a4a"); punta.position.set(pos.x, 0.036, pos.z); punta.rotation.y = g.giro; }
  const listo = va && REGLAS.puede(p, t), who = listo ? REGLAS.apunta(v, i, t, rumboD) : -1; objetivo.visible = who >= 0; if (who >= 0) { const q = guys[who].root.position; objetivo.position.set(q.x, 0.036, q.z); objetivo.scale.setScalar(1 + Math.sin(ms / 90) * 0.08); }
  mira.visible = false; if (con) { const a = REGLAS.apunte(REGLAS.punteria(v, i, t, rumboD)); mira.pinta(pos.x + a.x * 1.05, pos.z + a.z * 1.05, a, 1.7, 0.34, ms); }
  const m = p?.m, tira = va && m && (m.e === "piso" || m.e === "cae"); tirada.visible = Boolean(tira); if (tira) { tirada.position.set(g.mano.position.x, 0.03, g.mano.position.z); tirada.material.color.set(color(i)); tirada.scale.setScalar(1.05 + Math.sin(ms / 150) * 0.14); }
  if (v?.phase === "play" && !ensayo && v.ronda > 1) $("teclas").hidden = true; for (const id of ["tira", "taja"]) $(id).classList.toggle("no", !con); $("taja").classList.toggle("ya", who >= 0); $("taja").style.setProperty("--k", con && p.w ? clamp((p.g + REGLAS.ENFRIA - t) / REGLAS.ENFRIA) : 0); $("tira").style.setProperty("--k", con && p.w ? clamp((p.g + REGLAS.ENFRIA - t) / REGLAS.ENFRIA) : 0);
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = practican(t); while (ensayo && (w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") { practica(); break; } } if (hubo && ensayo) deLaSala(copia(REGLAS.view(ensayo))); }
  const t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null, [w, h] = mv ? [mv, m] : [v, t]; script(v, t); reune(room.pausedAt ? 0 : dt);
  if (v && !paused()) { if (!ended) { novedades(w, h, mv ? "m" : ""); gente(w, h, ms, dt, Boolean(mv)); for (const b of mundo.barriles(u !== null && !mv ? [] : w.barriles)) if (vivo) { mundo.tablas(b); audio.efecto("barril", 0.9); } } else guys.forEach((g) => { anda(g, dt); laMano(g, { phase: "over" }, {}, t, ms, dt); g.manoS.visible = false; }); }
  else if (!v) guys.forEach((g, i) => { const a = (i / guys.length) * TAU + 0.4; vacia(g); g.root.position.set(Math.cos(a) * pista * 0.5, 0, Math.sin(a) * pista * 0.5); g.giro = 0; g.root.rotation.y = 0; g.anima("idle"); anda(g, dt); laMano(g, { phase: "" }, {}, t, ms, dt); g.sombra.visible = g.aro.visible = g.fondo.visible = true; for (const o of [g.sombra, g.aro, g.fondo]) { o.position.x = g.root.position.x; o.position.z = g.root.position.z; } });
  const osc = v && u === null && !ended && !sacri.activo() && (v.phase === "play" || v.phase === "fin") && v.at !== undefined ? (v.phase === "play" ? (REGLAS.apagado(v, t) ? REGLAS.luz(v, t) : null) : null) : null; mundo.luces(osc, dt, ms); capitan(v, t, ms, dt * (room.pausedAt ? 0.3 : 1)); frameCamera(dt, v, t); guia(v, t, ms); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() {
  mundo.llena(); estrella(0, V(0, 1, 0), 0); for (const g of guys) for (const o of cosas(g)) o.visible = true; for (const o of [mio, punta, objetivo, tirada, mira]) o.visible = true; mundo.barriles([0, 1, 2, 3].map((i) => ({ id: -1 - i, x: i * 2 - 3, z: 2, roto: 0 })));
  await stage.calienta(crew, [jefe, ...guys], mundo.DIBUJOS); mundo.barriles([]); mundo.limpia(); mundo.luces(null, 1, 0); ESTRELLAS[0].visible = false; for (const g of guys) { vacia(g); sinMano(g); } for (const o of [mio, punta, objetivo, tirada, mira]) o.visible = false; view = null;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, meta = Number(HASH.get("meta")) || REGLAS.META, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto,@caro,@dani").split(",").slice(0, REGLAS.MAX), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, meta, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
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
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([jefe, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, hora: () => now(), get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, get jefe() { return jefe; }, get u() { return u; }, set ritmo(k) { hora(); ritmo = k; } };

