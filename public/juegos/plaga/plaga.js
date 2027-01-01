// «La plaga de Queen»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en plaga-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&lag=160][&bucle=1][&ya=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 4 a 8 nombres)
// Palanca (o WASD / flechas) y un solo botón (Espacio): sano = Empujar · infectado = Lanzarte.
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso lo tuyo se ve al instante. Un contagio
// solo se enseña cuando la sala ya lo dijo o ya pasó `SEGURO`: nadie se congela y luego «se descongela».
import * as THREE from "three";
import * as REGLAS from "./plaga-reglas.js";
import * as audio from "./plaga-audio.js";
import { crearBot, crearBots } from "./plaga-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { acercar, volar } from "../motor/golpe.js";
import { ayudaRaton, crearAtras, enPantalla } from "../motor/atras.js";
import { calm, crearEscena } from "../motor/escena.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { noCargo } from "../motor/carga.js";
import { crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
const CONFETI = ["#ffc53a", "#ff6ab0", "#7a8cff", "#6ad8ff", "#ffffff"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62, { hacia, vivo: esta } = REGLAS;
let mundo, crew, queen, guys = [], podio = [], mio, objetivo, shake = 0, pista = 0;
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
/** Los contagios que se calcularon aquí se enseñan hasta que la sala los confirma (o ya pasó `SEGURO`): por un tirón del internet a lo mejor no fue. */
const SEGURO = 260, seguro = (h, t, muestra) => muestra || ensayo || t - h.t >= SEGURO || Boolean(base?.hechos.some((q) => q.key === h.key));

// ---------- La gente: sanos con su sombrero, infectados azules y con cuernos de hielo ----------
const SANO = [...TRAJES.samurai.ropa, "plaga_cuernos"], MALO = [...SANO, "plaga_cara"], hielos = new Map();
function deHielo(m, cara) {
  if (!hielos.has(m)) {
    const n = m.clone(), antes = m.onBeforeCompile, k0 = m.customProgramCacheKey?.() ?? ""; n.onBeforeCompile = (s, r) => { antes?.call(m, s, r); s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      { vec3 q = diffuseColor.rgb; float l = dot(q, vec3(.3, .59, .11)), r = ${cara ? "smoothstep(.22, .5, q.r - max(q.g, q.b))" : "0."}; diffuseColor.rgb = mix(q, mix(vec3(.10, .30, .66), vec3(.74, .93, 1.), smoothstep(.0, .85, l)), ${cara ? ".9" : ".76"} * (1. - r)); }`); }; n.customProgramCacheKey = () => `hielo${cara ? 1 : 0}${k0}`; hielos.set(m, n); hielos.set(n, n);
  } return hielos.get(m);
}
/** Lo infecta (o lo cura) a la vista: sin el sombrero, cuernos de hielo, ojos rojos y todo azul. */
function congela(g, on) {
  if (g.hielo === on) return; g.hielo = on; for (const o of g.mallas) if (o.userData.sano) o.material = o.userData.sano; g.viste({ ropa: on ? MALO : SANO });
  if (!g.mallas.length) g.root.traverse((o) => { if (o.isMesh && o.material.side !== THREE.BackSide) g.mallas.push(o); if (o.name === "samurai_kasa") g.sombrero.push(o); if (o.name === "plaga_cuernos") g.cuernos.push(o); if (o.name === "face") g.rostro = o; });
  for (const o of g.mallas) { o.userData.sano = o.material; if (on) o.material = deHielo(o.material, o === g.rostro); } for (const o of g.sombrero) o.visible = !on; for (const o of g.cuernos) o.visible = on;
}
const mueveCuerpo = (g, dt) => { g.update(dt); if (g.hielo && g.rostro) g.rostro.material.map = g.rostro.userData.sano.map; };
function muneco(g, i) {
  g.root.scale.setScalar(SIZE); scene.add(g.root); g.sombra = mundo.sombra(0.52); g.escarcha = mundo.crearEscarcha(); scene.add(g.sombra, g.escarcha); g.cubo = mundo.crearCubo(); g.domo = mundo.crearDomo(); g.root.add(g.cubo, g.domo);
  return Object.assign(g, { i, giro: 0, puff: 0, lejos: true, visto: {}, vuelo: null, hielo: null, mallas: [], sombrero: [], cuernos: [], rostro: null });
}
function quita(g) { scene.remove(g.root, g.sombra, g.escarcha); }
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) quita(g); for (const id of ["tags", "marca"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null; $("marca").className = `m${room.seats.length}`;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i), g = muneco(crew.crear({ color: c, ropa: SANO, traje: s.traje }), i); guys.push(g); g.lista.then(() => { g.hielo = null; congela(g, Boolean(g.debe)); });
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
  if (me() >= 0) mio.material.color.set(color(me())).lerp(new THREE.Color("#ffffff"), 0.4);
}
/** La pista se arma con su tamaño (crece con cuánta gente juega). Si Ohara la cambia mientras esperan, se quita la anterior. */
let armada = "", base0 = null;
function arma(level, n) {
  const r = REGLAS.tamano(REGLAS.NIVEL[level] ? level : 2, n), k = `${r}`; if (k === armada) return void mundo.U.pulido && (mundo.U.pulido.value = level === 4 ? 1 : 0); if (armada) { for (const o of [...scene.children]) if (!base0.has(o) && !o.userData.fijo) scene.remove(o); seats.key = ""; ESTRELLAS.length = 0; } else base0 = new Set(scene.children); armada = k; pista = r; mundo = crearMundo(stage, r); mundo.U.pulido.value = level === 4 ? 1 : 0;
  queen = crew.crear({ color: COLORES[0], ropa: TRAJES.queen.ropa }); queen.root.scale.setScalar(1.2); queen.root.position.copy(mundo.queen); scene.add(queen.root); const s = mundo.sombra(1); s.position.copy(mundo.queen).setY(mundo.queen.y + 0.02); scene.add(s);
  const anillo = (a, b, c, o = 0.95) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 44).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.visible = false; m.renderOrder = 2; scene.add(m); return m; }; mio = anillo(0.48, 0.57, "#ffffff"); objetivo = anillo(0.58, 0.72, "#ffe04a");
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("medio", eco?.phase === "play" && !/^\d$/.test(text)); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => enPantalla(camera, box.copy(p));
function pop(text, at, clase = "", c = null) { if (susto) return; const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 14) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techoAlto() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techoAlto = () => (innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine") ? 8 : $("marca").getBoundingClientRect().bottom);
const vacia = (g) => { g.cubo.visible = g.domo.visible = g.escarcha.visible = g.sombra.visible = false; };
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan en la ronda que sigue. */
const otraRonda = () => { const v = playing(); return Boolean(v) && v.ronda < REGLAS.RONDAS && !v.duelo; };
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["de esta ronda", "for this round"], regreso: () => (otraRonda() ? T("Regresas en la siguiente ronda", "You're back next round") : ""), suelta: (i) => vacia(guys[i]), esconde: (i) => { vacia(guys[i]); if (i === me()) mio.visible = objetivo.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Que no te toque quien trae cuernos de hielo. Empuja a otro para salvarte. Practica mientras empieza.", "Don't let anyone with ice horns touch you. Push someone else to save yourself. Practice while you wait.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "punto" : "puntos"}`, `${p.score} ${p.score === 1 ? "point" : "points"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = rank[1]?.score === won.score;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: T("Con los mismos puntos gana quien estuvo sano más tiempo", "Same points: whoever stayed healthy longest wins") })] : []), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big", "mapa", "reloj"]) $(id).hidden = true; $("panel").hidden = false; said = ""; mio.visible = objetivo.visible = false; entra.destello("#ffe9b0", 0.7); view = null; susto = null; frio(0); mundo.limpia(); mundo.escena(true); mundo.orilla(pista, 9); mundo.luces(1); for (const e of ESTRELLAS) e.visible = false;
  // Los tres primeros en sus tambores; los demás atrás, en la grada, donde también se ven.
  const atras = rank.length - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.2), largo = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.2 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.6 : 0; /* nadie queda justo detrás de quien ganó */ if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(largo, 2, 1.3).translate(centro, 1, -2.3), mundo.toon("#8f2b38"), 0.035); mundo.pon(d, new THREE.BoxGeometry(largo + 0.1, 0.12, 1.4).translate(centro, 2, -2.3), mundo.toon("#ffcf3f"), 0.02); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], c = color(p.seat), alto = k < 3 ? [1.25, 0.8, 0.5][k] : 2.06, x = k < 3 ? [0, -1.75, 1.75][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2; if (k < 3) { const d = new THREE.Group(); mundo.pon(d, new THREE.CylinderGeometry(0.66, 0.72, alto, 32).translate(0, alto / 2, 0), mundo.toon(c), 0.03); mundo.pon(d, new THREE.CylinderGeometry(0.73, 0.73, 0.09, 32).translate(0, alto - 0.04, 0), mundo.toon("#ffcf3f"), 0.02); d.position.set(x, 0, z); scene.add(d); podio.push(d); }
    vacia(g); congela(g, false); g.podio = V(x, alto, z); g.sube = n > 6 && (k === 5 || k === 6); g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(SIZE); g.root.rotation.set(0, k < 3 ? [0, 0.25, -0.25][k] : 0, 0); tags[p.seat].classList.remove("malo"); if (k > 2) tags[p.seat].classList.add("mini"); g.anima(k === 0 ? "dance" : k < 3 ? "wave" : k === n - 1 ? "sit" : "idle"); g.cara(k === 0 ? "happy" : k === n - 1 ? "cry" : "open");
  });
  audio.ponte("calma"); audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, 3.2, 1.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420);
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
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = `${v.phase}·${v.ronda}·${v.duelo}`; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; base = eco = null; dichos.clear(); suena.clear(); susto = null; for (const g of guys) { g.lejos = true; g.visto = {}; g.root.visible = true; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; tags.forEach((t) => t.classList.remove("out")); if (v.phase !== "fin" && v.phase !== "play") { susto = null; for (const g of guys) { g.lejos = true; g.visto = {}; } }
  if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); } if (v.phase === "lista" || v.phase === "empate") { suena.clear(); mundo.limpia(); if (antes) corte(); view = null; } if (v.phase === "play") { suena.clear(); dichos.clear(); }
  if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Cuántos se ven sanos ahorita. */
let quedan = 0;
/** Lo que acaba de pasar: se ve y se oye una vez. */
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio();
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key) || (h.h !== "aire" && h.h !== "salta" && h.h !== "empuja" && !seguro(h, t, muestra))) continue; dichos.add(key); if (!vivo || t - h.t > 1100) continue; const mia = h.i === yo || h.j === yo, k = mia || yo < 0 ? 1 : 0.35, at = h.x === undefined ? null : V(h.x, 0.8, h.z);
    if (h.h === "aire") { audio.efecto("aire", k * 0.8); const p = guys[h.i], f = hacia(v.players[h.i].f); mundo.dibujo("viento", p.root.position.clone().add(V(f.x * 0.8, 0.6, f.z * 0.8)), { de: 0.24, a: 0.3, ancho: 4, vida: 0.2, giro: -Math.atan2(f.z * 0.8, f.x), alpha: 0.8 }); }
    if (h.h === "empuja") {
      mundo.dibujo("pega", at, { de: 0.5, a: 1.7, vida: 0.25 }); mundo.humo(at.clone().setY(0.3), 4, { size: 0.6, spread: 1.6, vida: 0.45 }); audio.efecto("empuja", k); guys[h.j].cara("ouch", 0.9); brillos(at, 9, ["#ffffff", "#ffe04a"], { up: 3.5, spread: 3, size: 0.3, life: 0.5 });
      if (h.j === yo) big(T(`¡${arroba(h.i)} te empujó!`, `${arroba(h.i)} pushed you!`), 1.1, true); else if (h.i === yo) pop(T("¡Quítate!", "Move!"), at.clone().setY(1.7), "yo"); if (mia) { shake = Math.max(shake, h.j === yo ? 0.9 : 0.4); navigator.vibrate?.(h.j === yo ? [80, 40, 120] : 40); }
    }
    if (h.h === "salta") audio.efecto("agacha", k);
    if (h.h === "cae" || h.h === "bala") {
      const g = guys[h.i], own = h.i === yo; g.visto.cubo = performance.now(); audio.efecto("congela", own ? 0.8 : h.j === yo || yo < 0 ? 0.9 : 0.55); const p = g.root.position.clone().setY(0.8); mundo.dibujo("hiela", p, { de: 0.6, a: 2.1, vida: 0.28 }); mundo.humo(p.clone().setY(0.3), 7, { tipo: "nieve", size: 0.75, spread: 1.7, vida: 0.6 }); mundo.onda(p, { r: 1.7, color: "#bfeaff", vida: 0.5 }); for (let j = 0; j < 5; j++) mundo.dibujo("copo", p, { de: 0.25, a: 0.34, vida: 0.8, gira: 3, v: V((Math.random() - 0.5) * 2.4, 1.6 + Math.random(), (Math.random() - 0.5) * 2.4), cae: 3 }); shake = Math.max(shake, own ? 1 : 0.3);
      if (h.h === "cae") {
        if (!v.duelo) { pop("+2", guys[h.j].root.position.clone().setY(1.6), h.j === yo ? "oro" : "hielo", h.j === yo ? null : color(h.j)); v.players.forEach((q, i) => { if (i !== h.i && esta(q) && !q.malo && (yo < 0 || i === yo)) pop("+1", guys[i].root.position.clone().setY(1.6), i === yo ? "yo" : "", i === yo ? null : color(i)); }); }
        if (own) { audio.efecto("teagarra"); navigator.vibrate?.([120, 40, 260]); if (!calm && !muestra && u === null) { asustate(h.j); } big(T(`¡${arroba(h.j)} te contagió!`, `${arroba(h.j)} got you!`), 1.5, true); } else if (h.j === yo) { audio.efecto("contagias"); big(T(`¡Contagiaste a ${arroba(h.i)}!`, `You got ${arroba(h.i)}!`), 1.1); navigator.vibrate?.([20, 30, 70]); } else if (yo >= 0 && !v.players[yo].malo && esta(v.players[yo])) audio.efecto("punto");
        if (!muestra && !ensayo && h.n === 1 && !v.duelo) { const w = v.players.findIndex((q) => esta(q) && !q.malo); if (w >= 0 && !own && h.j !== yo) { big(w === yo ? T("¡Nada más quedas tú!", "You're the last one!") : T(`¡Solo queda ${arroba(w)}!`, `Only ${arroba(w)} is left!`), 1.4); audio.efecto("ultimo"); } }
      } else if (own) big(T("¡La bala te tocó a ti!", "The plague hit you!"), 1.5, true);
    }
    if (h.h === "cura" || h.h === "escudo") { const p = V(h.x, 0.8, h.z); audio.efecto("cura", k); for (let j = 0; j < 7; j++) mundo.dibujo("cruz", p, { de: 0.2, a: 0.34, vida: 0.9, giro: 0, v: V((Math.random() - 0.5) * 2.2, 1.4 + Math.random() * 1.2, (Math.random() - 0.5) * 1.6), cae: 1.4 }); mundo.onda(p, { r: 1.6, color: "#ff9ec4", vida: 0.5 }); if (h.h === "cura") mundo.esquirlas(p, 8); if (h.i === yo) { big(h.h === "cura" ? T("¡Te curaste!", "You're cured!") : T("¡Protegido!", "Protected!"), 1.2); navigator.vibrate?.([20, 40, 20]); } else if (!muestra) pop(h.h === "cura" ? T("¡Curado!", "Cured!") : T("¡Protegido!", "Protected!"), p.clone().setY(1.6), "", "#ffb0cf"); }
    if (h.h === "protege") { audio.efecto("protege", k); const p = V(h.x, 0.8, h.z); mundo.dibujo("aro", p, { de: 1.2, a: 3, vida: 0.4, color: "#ff9ec4" }); for (let j = 0; j < 5; j++) mundo.dibujo("cruz", p, { de: 0.24, a: 0.2, vida: 0.6, giro: 0, v: V((Math.random() - 0.5) * 4, 2, (Math.random() - 0.5) * 4), cae: 5 }); if (h.i === yo) { big(T("¡La medicina te salvó!", "The medicine saved you!"), 1.3); shake = Math.max(shake, 0.6); } else if (h.j === yo) big(T("¡Estaba protegido!", "They were protected!"), 1.1, true); }
  }
}

// ---------- Correr y el botón ----------
let rumboD = -1, pegaYa = 0, mandado = 0;
function manda(t, g) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g: 1 } : {}) }; mandado = performance.now(); if (ensayo) { REGLAS.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(REGLAS.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: manda lo que cambió. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || t >= v.until || !esta(p) || ended) { pegaYa = 0; return; } const ms = performance.now();
  if (pegaYa) { if (REGLAS.puede(p, t) && t >= v.at + (p.malo ? REGLAS.VENTAJA : 0)) { pegaYa = 0; return manda(t, true); } if (ms - pegaYa > 260) pegaYa = 0; } rumbea(); /* la cámara pudo girar */ if (rumboD !== p.d && ms - mandado > (rumboD < 0 ? 25 : 70)) manda(t, false);
}
const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: una ronda larga contra los que juegan solos (uno trae la plaga). Se vuelve a armar cuando todos caen. */
let bots = null;
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = room.seats.length, i = (me() + 1) % n; ensayo = REGLAS.create(n, (Math.random() * 2 ** 32) >>> 0, t, { level: 1 }); ensayo.orden = [[i], [i], [i], [i]]; REGLAS.advance(ensayo, t); REGLAS.advance(ensayo, t); ensayo.until = t + 600000; bots = ensayo.players.map((_, j) => (j === me() ? null : crearBot(j, 0.25))); olvida(); deLaSala(copia(REGLAS.view(ensayo)));
}
function practican(t) { const v = eco; let hubo = false; if (!v || v.phase !== "play") return false; bots.forEach((b, i) => { const d = b?.(v, t); if (d) hubo = REGLAS.move(ensayo, i, { q: ensayo.players[i].q + 1, t, d: d.d, ...(d.g ? { g: 1 } : {}) }, t) || hubo; }); return hubo; }
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Set();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() { const va = propio() >= 0 && !ended && u === null; $("pad").hidden = !va; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr · <kbd>Espacio</kbd> empujar", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run · <kbd>Space</kbd> push") + ayudaRaton(T, "empuja", "pushes"); if (va && !palo.puesta) palo.reposo(); }
/** Hacia dónde apunta el dedo o las teclas. */
function rumbea() {
  if (palo.puesta) { rumboD = Math.hypot(palo.dx, palo.dy) < 9 ? -1 : REGLAS.rumbo(...atras.mundo(palo.dx, palo.dy)); return; }
  const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0), x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"), y = h("KeyS", "ArrowDown") - h("KeyW", "ArrowUp"); rumboD = x || y ? REGLAS.rumbo(...atras.mundo(x, y)) : -1;
}
const golpea = (on) => { $("pega").classList.toggle("on", on); if (on) pegaYa = performance.now(); };
/** La tuya va atrás y arriba de ti (motor/atras.js): quien viene a tu espalda no se ve, solo se siente (la escarcha de ese lado y tu corazón). */
const atras = crearAtras({ camera, sirve: () => me() >= 0 && !ended && !$("pad").hidden, golpe: (on) => golpea(on) });
/** Ya no hay dedos en la pantalla: el botón no puede seguir apretado. */
function sinDedos() { if (deDedo.size) golpea(false); deDedo.clear(); atras.sinDedos(); }
addEventListener("pointerdown", (e) => {
  if (atras.atrapado()) return; if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); }
  window.focus(); if (e.isPrimary) { sinDedos(); palo.suelta(); } if (!e.target.closest?.("#pega")) return void (atras.abajo(e) || palo.abajo(e)); if (me() < 0 || ended) return; deDedo.add(e.pointerId); golpea(true);
}, { passive: false });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { if (deDedo.delete(e.pointerId)) golpea(false); });
const GOLPE = new Set(["Space", "KeyJ", "Enter", "KeyE"]);
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey) return; const a = GOLPE.has(e.code), m = /^(Key[WASD]|Arrow)/.test(e.code); if (!a && !m) return; if (e.target.closest?.("#sonidos,#sacri,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (a) golpea(true); else { teclas.add(e.code); rumbea(); } });
addEventListener("keyup", (e) => { if (GOLPE.has(e.code)) golpea(false); if (teclas.delete(e.code)) rumbea(); });
addEventListener("blur", () => { teclas.clear(); rumbea(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); sinDedos(); palo.suelta(); pegaYa = 0; rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): el concierto con el nombre · Queen presenta su éxito y dispara la plaga · una jugada de muestra y 3, 2, 1. */
const E = { queen: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.queen }, MFIN = 5500, entra = crearEntrada(); let u = null;
/** La muestra son las reglas de verdad con tres que siguen un guion: el de la plaga persigue, uno empuja a su amigo para salvarse y el amigo cae. */
const muestra = { s: null, m: 0, q: null };
function guion(m) {
  const M = muestra; if (!M.s || m < M.m) {
    M.m = 0; M.q = [0, 0, 0]; const s = (M.s = REGLAS.view(REGLAS.create(guys.length, 1, 0, { level: 2 }))); Object.assign(s, { phase: "play", at: -3000, until: 1e9, ya: 0, wait: 0, hielos: [], hechos: [] }); [[-4.6, 0.2, 0, true], [-0.9, 0.1, 0, false], [1.7, 0, 16, false]].forEach(([x, z, f, malo], i) => Object.assign(s.players[i], { x, z, f, malo, t: 0, cae: 0 })); s.players.slice(3).forEach((p) => (p.in = false));
  }
  const s = M.s, [A, B, C] = s.players;
  while (M.m < m) {
    const t = M.m, o = [A, B, C].map((p) => REGLAS.donde(s, p, t)), a = (i, x, z) => (Math.hypot(x - o[i].x, z - o[i].z) < 0.25 ? -1 : REGLAS.rumbo(x - o[i].x, z - o[i].z)), d2 = (i, j) => Math.hypot(o[i].x - o[j].x, o[i].z - o[j].z); let ga = -1, gb = -1, gc = -1, g = 0, gs = 0;
    if (!B.malo) { ga = t > 900 ? a(0, o[1].x, o[1].z) : -1; gb = t > 1150 ? a(1, 3.4, 0.05) : -1; g = d2(1, 2) < 1.35 && !C.emp ? 1 : 0; gc = C.emp ? a(2, 4.6, -2.4) : g ? 16 : -1; }
    else { ga = t > B.cae - 500 ? a(0, 1.4, 2.2) : -1; gb = t > B.cae + 150 ? a(1, o[2].x, o[2].z) : -1; gc = t > B.cae ? a(2, -3.6, -2.6) : -1; gs = t > B.cae + 750 && !M.salto ? 1 : 0; if (gs) M.salto = true; }
    [[0, A, ga, 0], [1, B, gb, gs], [2, C, gc, g]].forEach(([i, p, d, pega]) => { if (d !== p.d || pega) REGLAS.forma(s, { i, q: ++M.q[i], t: t + 1, d: d < 0 && pega ? p.f : d, ...(pega ? { g: 1 } : {}) }); }); M.m += REGLAS.PASO; REGLAS.cuenta(s, M.m);
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.queen - 80, chico: T("La plaga de", "The plague of"), grande: "Queen" }, fichas: [{ de: E.queen + 200, a: E.muestra - 80, chico: T("Queen, la Plaga · Piratas de las Bestias", "Queen the Plague · Beasts Pirates"), grande: "Queen" }] });
  if (entra.pasa("grito", u, 200)) audio.efecto("grito"); if (entra.pasa("queen", u, E.queen)) entra.destello("#ff9ad8", 0.45); if (entra.pasa("risa", u, E.queen + 250)) audio.efecto("risa"); if (entra.pasa("grito2", u, E.queen + 1500)) audio.efecto("grito");
  if (entra.pasa("bala", u, E.queen + 2550)) { audio.efecto("dispara"); const p = mundo.queen.clone().add(V(0, 2.1, 0.9)); mundo.dibujo("hiela", p, { de: 0.4, a: 1.6, vida: 0.25 }); mundo.humo(p, 8, { tipo: "nieve", size: 0.9, up: 1.2, spread: 0.9, vida: 0.9 }); shake = 0.7; }
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#bfeaff", 0.75); dichos.clear(); for (const g of guys) { g.lejos = true; g.visto = {}; } muestra.s = null; muestra.salto = false; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); for (const g of guys) { g.lejos = true; g.visto = {}; } mundo.limpia(); view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2000 + k * 660)) { big(String(3 - k), 0.62); audio.efecto("cuenta"); }
}

// ---------- La gente en cada cuadro ----------
const ESTRELLAS = [];
function estrella(k, pos, a) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.scale.setScalar(0.24); s.renderOrder = 10; scene.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.52, pos.y + 1.36 + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.34); }
/** Queen dispara antes de cada ronda: a qué hora sale cada bala, cuándo pega y cuándo se rompe el hielo (ms desde que empezó `lista`). */
const tiro = (v, k) => { const sale = 650 + k * Math.min(170, 900 / v.malos.length), pega = sale + 620; return { sale, pega, rompe: pega + 850 }; };
/** Cómo se ve cada quien: `malo` = azul y con cuernos · `cubo` = 0–1 de su bloque de hielo (0 = no hay). */
function plaga(v, i, t, ms, segura) {
  const p = v.players[i], g = guys[i]; if (v.phase === "lista" || v.phase === "empate") { const k = v.malos.indexOf(i); if (k < 0) return { malo: false, cubo: 0 }; const e = t - v.at, q = tiro(v, k); return { malo: e > q.pega + 260, cubo: e < q.pega || e > q.rompe ? 0 : clamp((e - q.pega) / 160, 0.01), tiembla: e > q.rompe - 380 }; }
  if (!p.malo) return { malo: false, cubo: 0 }; if (!segura(i)) return { malo: false, cubo: 0 }; if (v.phase !== "play" || t >= p.cae) return { malo: true, cubo: 0 }; const a = g.visto.cubo ?? ms, e = ms - a; g.visto.cubo = a; return { malo: e > 320, cubo: clamp(e / 160, 0.01), tiembla: p.cae - t < 420 };
}
function gente(v, t, ms, dt, esMuestra) {
  let mareos = 0; const yo = esMuestra ? -1 : propio(), jugando = v.phase === "play", top = Math.max(...v.players.map((p) => p.score)), segura = (i) => { if (esMuestra || ensayo || !base?.players[i]) return true; if (base.players[i].malo) return true; return t - (v.players[i].cae - REGLAS.CAE) >= SEGURO; }; quedan = 0;
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo, pos = g.root.position; if (!p.in && v.sac && (v.sac.a === i || v.sac.b === i)) return vacia(g); // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = p.in && !(susto && i === propio()) && !(u !== null && u >= E.queen && u < E.muestra); if (!g.root.visible && !susto) { g.lejos = true; return vacia(g); }
    const e = plaga(v, i, t, ms, segura), at = REGLAS.donde(v, p, t); g.debe = e.malo; if (g.mallas.length) congela(g, e.malo); if (!e.malo && !e.cubo) quedan++; tags[i].classList.toggle("malo", e.malo); fichas[i].classList.toggle("malo", e.malo);
    // El bloque de hielo: sale de golpe, tiembla y truena
    g.cubo.visible = e.cubo > 0 && g.root.visible; if (e.cubo) { const q = brinco(e.cubo), z = e.tiembla && !calm ? Math.sin(ms / 14) * 0.05 : 0; g.cubo.scale.set(q, q, q); g.cubo.rotation.set(0, 0, z); g.visto.dentro = true; } else if (g.visto.dentro) { g.visto.dentro = false; if (vivo && e.malo && p.in) { const c = pos.clone().setY(0.8); mundo.esquirlas(c, 13); mundo.humo(c.clone().setY(0.4), 5, { tipo: "nieve", size: 0.7, spread: 1.6, vida: 0.5 }); mundo.onda(c, { r: 1.5, color: "#bfeaff", vida: 0.4 }); audio.efecto("rompe", own || yo < 0 ? 0.9 : 0.4); if (own) { shake = Math.max(shake, 0.6); navigator.vibrate?.(60); } } }
    if (!e.cubo && !p.malo) g.visto.cubo = undefined;
    g.domo.visible = p.esc && jugando && g.root.visible; if (g.domo.visible) g.domo.scale.setScalar(1 + Math.sin(ms / 220 + i) * 0.03); g.escarcha.visible = e.malo && !e.cubo; const piso = () => { g.sombra.visible = true; g.sombra.position.set(pos.x, 0.012, pos.z); g.sombra.scale.setScalar(0.52 * (1 - clamp(pos.y / 3) * 0.5)); if (g.escarcha.visible) { g.escarcha.position.set(pos.x, 0.02, pos.z); g.escarcha.rotation.y = i; g.escarcha.scale.setScalar(0.66 + Math.sin(ms / 260 + i) * 0.05); } };
    if (p.k && t < p.k.u && jugando) { // salió volando
      const w = volar(g, p.k, t, dt, REGLAS.VUELO), k = w.e; g.giro = Math.atan2(p.k.x0 - p.k.x1, p.k.z0 - p.k.z1); g.lejos = false;
      if (k < 1) { pos.y = Math.sin(PI * clamp(k)) * 1.05; g.root.rotation.set(0, g.giro, 0); g.root.rotateX(-k * 6.283); g.anima("panic"); mueveCuerpo(g, dt); piso(); g.visto.cayo = false; return; }
      if (!g.visto.cayo) { g.visto.cayo = true; mundo.humo(V(at.x, 0.1, at.z), 5, { size: 0.7, up: 0.7, spread: 1.4, vida: 0.45, tipo: e.malo ? "nieve" : "humo" }); audio.efecto("cae", own || yo < 0 ? 1 : 0.4); }
      g.root.rotation.set(0, corre(g.root.rotation.y, 0.3, Math.min(1, dt * 8)), 0); pos.y = 0; g.anima("sit"); g.cara("stars"); if (mareos < 18) for (let q = 0; q < 3; q++) estrella(mareos++, pos, ms / 260 + (q * TAU) / 3); mueveCuerpo(g, dt); return piso();
    }
    g.vuelo = null; const h = hacia(p.f), s = p.s && jugando && t < p.s.u ? p.s : null, camina = jugando && p.d >= 0 && t > p.t - 80 && !paused() && !REGLAS.atado(p, t) && !s, empuja = p.w && t >= p.w.a && t - p.w.a < 300 ? (t - p.w.a) / 300 : null, abraza = jugando && p.malo && t < p.quieto && t > v.at + REGLAS.VENTAJA && !e.cubo;
    if (g.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 7) { pos.set(at.x, 0, at.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); } acercar(pos, at, dt, own ? 30 : 15, s ? 11 : REGLAS.VEL); pos.y = 0;
    let anim = "idle", cara = "open", giro = Math.atan2(h.x, h.z), inclina = camina ? 0.1 : 0;
    if (e.cubo) { anim = "panic"; cara = "ouch"; } else if (v.phase === "fin") { const bien = !p.malo; anim = bien ? "dance" : "stand"; cara = bien ? "happy" : "open"; giro = 0; }
    else if (camina) { anim = "run"; const susta = !p.malo && v.players.some((q, j) => q.malo && esta(q) && Math.hypot(guys[j].root.position.x - pos.x, guys[j].root.position.z - pos.z) < 2.6); cara = susta ? "ouch" : "open"; if (ms > g.puff) { g.puff = ms + (e.malo ? 150 : 190); mundo.humo(V(pos.x - h.x * 0.25, 0.05, pos.z - h.z * 0.25), 1, { tipo: e.malo ? "nieve" : "humo", size: 0.28, up: 0.4, spread: 0.3, vida: e.malo ? 0.5 : 0.32, cerca: 0.06, alpha: 0.85 }); } }
    else if (u !== null && u < E.muestra) anim = i % 3 ? "cheer" : "dance"; else if (jugando && p.malo) anim = "stand";
    if (s) { cara = "open"; if (t < s.b) { inclina = -0.32; anim = "stand"; } else if (t < s.c) { inclina = 0.85; anim = "fly"; pos.y = 0.24 * Math.sin(PI * clamp((t - s.b) / (s.c - s.b))); if (!g.visto.salto) { g.visto.salto = true; audio.efecto("salta", own || yo < 0 ? 1 : 0.4); } if (ms > g.puff) { g.puff = ms + 34; mundo.humo(pos.clone().setY(0.25), 1, { tipo: "nieve", size: 0.42, up: 0.3, spread: 0.4, vida: 0.4, cerca: 0.1 }); } } else { inclina = 1.42; anim = "panic"; cara = "ouch"; pos.y = 0.16; if (ms > g.puff) { g.puff = ms + 90; mundo.humo(V(pos.x, 0.05, pos.z), 1, { tipo: "nieve", size: 0.36, vida: 0.4 }); } if (s.u - t < 200) inclina *= (s.u - t) / 200; } } else g.visto.salto = false;
    g.giro = corre(g.giro, giro, Math.min(1, dt * (empuja !== null || s ? 40 : 16))); g.incl = mix(g.incl ?? 0, inclina, Math.min(1, dt * 24)); g.root.rotation.set(g.incl, g.giro, 0, "YXZ"); g.root.scale.setScalar(SIZE); if (s && t < s.b) g.root.scale.set(SIZE * 1.1, SIZE * 0.84, SIZE * 1.1); g.anima(anim); if (ms > (g.visto.cara ?? 0)) g.cara(cara); mueveCuerpo(g, e.cubo ? (e.tiembla ? dt * 2 : 0.0001) : camina ? dt * 1.15 : dt);
    if (!e.cubo && e.malo && v.phase !== "fin") { const z = Math.sin(ms / 150 + i * 2) * 0.12, a = s || abraza ? 1.75 : camina ? 1.3 : 0.75; turn(g, "upperL", X, -a + z); turn(g, "upperR", X, -a - z); if (abraza) { turn(g, "upperL", Y, -0.35); turn(g, "upperR", Y, 0.35); } } // con los brazos por delante, como zombi
    if (empuja !== null) { const k = empuja < 0.35 ? empuja / 0.35 : 1 - (empuja - 0.35) / 0.65; turn(g, "spine", X, 0.28 * k); turn(g, "upperL", X, -1.55 * k); turn(g, "upperR", X, -1.55 * k); }
    piso();
  });
  if (susto && yo >= 0) encima(guys[yo].root.position, dt);
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false; void top;
}
/** Quien te contagió, encima de ti y viéndote de frente (solo en tu pantalla, un segundo). */
const VE = V(); function encima(o, dt) {
  const g = guys[susto.por]; if (!g) return; const e = clamp((performance.now() - susto.a) / SUSTO), p = g.root.position; if (!susto.de) { VE.set(p.x - o.x, 0, p.z - o.z); if (VE.lengthSq() < 0.01) VE.set(0, 0, 1); susto.de = VE.normalize().clone(); }
  const d = mix(1.75, 1.18, brinco(e * 2.2)); g.root.visible = true; g.cubo.visible = false; g.root.position.set(o.x + susto.de.x * d, brinco(e * 3) * 0.1, o.z + susto.de.z * d); g.root.rotation.set(0.16, Math.atan2(-susto.de.x, -susto.de.z), Math.sin(e * 26) * 0.06, "YXZ"); g.anima("cheer"); g.cara("open"); mueveCuerpo(g, dt); for (const [b, s] of [["upperL", 1], ["upperR", -1]]) turn(g, b, X, -0.5 + Math.sin(e * 22 + s) * 0.15); g.giro = g.root.rotation.y;
}
/** Las balas de Queen antes de cada ronda. */
function balas(v, t) {
  const va = v && !ended && (v.phase === "lista" || v.phase === "empate"); mundo.balas.forEach((b, k) => {
    const i = va ? v.malos[k] : undefined; if (i === undefined) return void (b.visible = false); const e = t - v.at, q = tiro(v, k), w = (e - q.sale) / (q.pega - q.sale); b.visible = w > 0 && w < 1; const de = mundo.queen.clone().add(V(0.3, 1.9, 0.9)), a = guys[i].root.position.clone().setY(0.8);
    if (al(`tiro${k}`, e, q.sale)) { audio.efecto("dispara", 0.7); mundo.dibujo("hiela", de, { de: 0.4, a: 1.2, vida: 0.2 }); mundo.humo(de, 3, { tipo: "nieve", size: 0.6 }); }
    if (b.visible) { b.position.lerpVectors(de, a, w); b.position.y += Math.sin(PI * w) * 2.4; const n = de.clone().lerp(a, Math.min(1, w + 0.04)); n.y += Math.sin(PI * Math.min(1, w + 0.04)) * 2.4; b.lookAt(n); if (Math.random() < 0.6) mundo.dibujo("nieve", b.position, { de: 0.24, a: 0.4, vida: 0.35, color: "#d9b8ff" }); }
    if (al(`pega${k}`, e, q.pega)) { audio.efecto("congela", 0.9); mundo.dibujo("hiela", a, { de: 0.6, a: 2.2, vida: 0.28 }); mundo.humo(a.clone().setY(0.3), 7, { tipo: "nieve", size: 0.8, spread: 1.7 }); mundo.onda(a, { r: 1.8, color: "#d9b8ff" }); shake = 0.5; if (i === propio()) navigator.vibrate?.([80, 40, 160]); }
  });
}
/** Alguien se sacrifica: todos aparecen juntos y de frente en el centro; al acabar, cada quien sigue donde iba. */
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.escena(null); for (const g of guys) g.lejos = true; view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (esta(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; susto = null; corte(); view = null; for (const e of ESTRELLAS) e.visible = false; } const fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length;
  mundo.escena(true); rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i), f = Math.floor(n / fila), en = f ? rivales.length - fila : fila; vacia(g); g.root.visible = true; if (nueva) { g.root.position.set(n < 0 ? 0 : ((n % fila) - (en - 1) / 2) * 1.6, 0, n < 0 ? 3.5 : -f * 1.7); g.root.rotation.set(0, 0, 0); g.incl = 0; if (g.mallas.length) congela(g, v.players[i].malo); } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); mueveCuerpo(g, dt); } else if (g.hielo && g.rostro) g.rostro.material.map = g.rostro.userData.sano.map; });
}

// ---------- Queen ----------
function cantante(v, t, ms, dt) {
  const g = queen; let anim = "dance", cara = "happy", giro = Math.sin(ms / 1700) * 0.25, apunta = 0; const cab = () => g.root.position.clone().setY(g.root.position.y + 2.95);
  if (u !== null && u >= E.queen && u < E.muestra) { const m = u - E.queen; giro = 0; if (m < 1350) { anim = "wave"; globo("q", T("¡Este es mi nuevo éxito!", "Here's my brand new hit!"), cab(), "grande"); } else { anim = m < 2350 ? "cheer" : "stand"; apunta = suave((m - 2250) / 250); globo("q", T("¡LA PLAGAAA!", "THE PLAGUE!"), cab(), "grande"); } }
  else if (v && (v.phase === "lista" || v.phase === "empate")) { const e = t - v.at; anim = e < 500 ? "cheer" : e < 1700 ? "stand" : "dance"; giro = 0; apunta = e > 380 && e < 1750 ? 1 : 0; } else if (v?.phase === "fin") anim = "cheer"; else if (ended) anim = "cheer";
  g.root.rotation.y = corre(g.root.rotation.y, giro, Math.min(1, dt * 8)); g.anima(anim); g.cara(cara); g.update(dt); if (apunta) { turn(g, "upperL", X, -1.5 * apunta); turn(g, "foreL", X, -0.15 * apunta); turn(g, "upperR", Z, -0.6 * apunta); }
}

// ---------- El miedo ----------
/** Te agarraron: un segundo desde tus ojos, con quien te contagió encima. */
const asustate = (por) => { susto = { a: performance.now(), por }; mundo.limpia(); $("pops").replaceChildren(); corte(); };
let susto = null, miedo = 0, late = 0, fx = 0, fy = 0; const SUSTO = 1050;
{ const c = document.createElement("canvas"), x = c.getContext("2d"); const pinta = () => { const W = (c.width = innerWidth >= innerHeight ? 960 : 540), H = (c.height = innerWidth >= innerHeight ? 540 : 960); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, g = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.52); g.addColorStop(0, "#8fd8ff00"); g.addColorStop(0.55, "#a8e2ff70"); g.addColorStop(1, "#eafaffee"); x.fillStyle = g; x.fillRect(0, 0, W, H); x.lineCap = "round";
  const rama = (a, b, ang, l, w, n) => { const c1 = a + Math.cos(ang) * l, d1 = b + Math.sin(ang) * l; x.lineWidth = w; x.strokeStyle = `rgba(255,255,255,${0.5 + r() * 0.45})`; x.beginPath(); x.moveTo(a, b); x.lineTo(c1, d1); x.stroke(); if (!n) return; for (let k = 1; k < 6; k++) for (const q of [-1, 1]) rama(mix(a, c1, k / 6), mix(b, d1, k / 6), ang + q * 0.95, l * 0.32 * (1.15 - k / 7), w * 0.6, n - 1); };
  for (let i = 0; i < 74; i++) { const k = i / 74, p = k * 2 * (W + H), [a, b] = p < W ? [p, 0] : p < W + H ? [W, p - W] : p < 2 * W + H ? [2 * W + H - p, H] : [0, 2 * (W + H) - p], ang = Math.atan2(H / 2 - b, W / 2 - a) + (r() - 0.5) * 1; rama(a, b, ang, 60 + r() * 120, 3 + r() * 2.5, 2); } }; pinta(); $("frio").append(c); let ancha = innerWidth >= innerHeight; addEventListener("resize", () => { if (ancha !== innerWidth >= innerHeight) { ancha = !ancha; pinta(); } }); }
const frioE = $("frio").style; let frioK = ""; function frio(k, dx = 0, dy = 0) { const s = `${k.toFixed(2)}|${dx.toFixed(1)}|${dy.toFixed(1)}`; if (s === frioK) return; frioK = s; frioE.opacity = Math.min(1, k * 1.25).toFixed(3); frioE.setProperty("--fx", `${(78 - k * 34).toFixed(1)}%`); frioE.setProperty("--fy", `${(78 - k * 34).toFixed(1)}%`); frioE.setProperty("--mx", `${(-dx * 13 * k).toFixed(1)}%`); frioE.setProperty("--my", `${(-dy * 13 * k).toFixed(1)}%`); }
function asusta(v, t, ms, dt) {
  const i = propio(), p = v?.players[i]; let k = 0, dx = 0, dy = 0, fondo = 0; if (p && v.phase === "play" && u === null && !ended && !paused() && esta(p)) {
    if (!p.malo) { const o = guys[i].root.position; let best = 9; v.players.forEach((q, j) => { if (j === i || !q.malo || !esta(q) || !q.in) return; const a = guys[j].root.position, l = Math.hypot(a.x - o.x, a.z - o.z); if (l < best) { best = l; dx = (a.x - o.x) / (l || 1); dy = (a.z - o.z) / (l || 1); } }); k = clamp((5 - best) / 3.6); } else fondo = 0.3; }
  if (atras.lista) { const c = Math.cos(atras.yaw), q = Math.sin(atras.yaw); [dx, dy] = [c * dy - q * dx, -c * dx - q * dy]; } // de qué lado de TU pantalla: abajo = a tu espalda
  if (susto) k = 1; miedo += (k - miedo) * Math.min(1, dt * (k > miedo ? 6 : 3)); const q = Math.min(1, dt * 5); fx += (dx - fx) * q; fy += (dy - fy) * q; frio(Math.max(miedo * 0.95, fondo), susto ? 0 : fx, susto ? 0 : fy); if (v && !ended) { mundo.luces(paused() ? 0.6 : 1 - miedo * 0.75, miedo * 0.85); if (!paused() && v.phase === "play") audio.volumen(mix(0.3, 0.03, miedo)); }
  if (miedo > 0.12 && !susto && ms > late) { late = ms + mix(1000, 380, miedo); audio.efecto("latido", 0.35 + miedo * 0.65); if (miedo > 0.75) navigator.vibrate?.(18); } if (susto && ms - susto.a > SUSTO) { susto = null; corte(); view = null; } document.body.classList.toggle("susto", Boolean(susto));
}

// ---------- Cámara ----------
let view = null, last = performance.now(), mapaAt = 0; const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
function toma(v, t) {
  if (ended) { const n = guys.length; return { x: n === 8 || n === 6 ? -0.45 : 0, y: n > 3 ? 2.1 : 1.6, z: 0, w: n > 6 ? 7.4 : n > 4 ? 6.6 : 6, h: n > 3 ? 4.7 : 3.9, tilt: 0.13, dist: 14, e: 9 }; } const f = v && sacri.foco(), k = ancho(), muchos = v && v.players.filter(esta).length > 5;
  if (f) return f.de === "a" ? { x: 0, y: 1.1, z: 2.8, w: 4.3, h: 4.2, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { x: 0, y: 0.9, z: muchos ? 0.8 : 1.3, w: muchos ? 6.6 : 5.4, h: muchos ? 5.4 : 4.9, tilt: 0.46, dist: 14, e: 9 } : { x: 0, y: 2, z: 0, w: 5.6, h: 5, tilt: 0.16, dist: 14, e: 7 };
  const toda = { x: 0, y: 0.3, z: -0.3, w: pista * 2 + 1.4, h: pista * 1.62 + 2, tilt: 0.95, dist: 34, e: 5 }; if (!v) return toda; if (v.phase === "lista" || v.phase === "empate") { const s = t - v.at, q = suave((s - 300) / 700), i = me(), z = suave((s - (v.phase === "empate" ? 3400 : 2350)) / 700); void q; const lejos = { x: 0, y: 1, z: -pista * 0.42, w: mix(pista * 1.75, pista * 2.7, k), h: pista * 1.7, tilt: 0.62, dist: 34, e: 5 }; if (i < 0 || !z) return lejos; }
  if (v.phase === "fin") { const w = v.aguanto; if (!w.length || w.length > 2) return toda; const o = guys[w[0]].root.position; return { x: o.x * 0.9, y: 0.9, z: o.z * 0.9, w: mix(6.4, 10, k), h: 6, tilt: 0.7, dist: 19, e: 4 }; }
  if (me() < 0 || !esta(v.players[me()])) { // a todos
    let x0 = 99, x1 = -99, z0 = 99, z1 = -99; guys.forEach((g, i) => { if (!esta(v.players[i])) return; const q = g.root.position; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }); if (x0 > x1) return toda; return { x: (x0 + x1) / 2, y: 0.8, z: (z0 + z1) / 2, w: Math.max(9, x1 - x0 + 3.4), h: Math.max(6.5, (z1 - z0) * 0.8 + 4), tilt: 0.93, dist: 30, e: 2.2 };
  }
  const p = guys[me()].root.position, q = v.players[me()], h = q.d >= 0 && v.phase === "play" ? hacia(q.d) : null, alta = innerHeight > innerWidth, tel = innerHeight < 480;
  return { atras: { x: p.x, y: 0, z: p.z, nace: Math.hypot(p.x, p.z) > 0.5 ? Math.atan2(-p.z, -p.x) : -PI / 2, corre: h ? Math.atan2(h.z, h.x) : null, L: alta ? 7.4 : tel ? 5.8 : 6.8, inclina: alta ? 0.5 : 0.44, mira: 0.16, fov: alta ? 64 : 56 } };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.queen) { const q = calm ? 0.7 : paso(u, 0, E.queen); return { x: 1.5 - q * 1.5, y: 3.4 - q * 0.4, z: -pista * 0.7 - q * 2, w: mix(13, 25, k) - q * 2, h: 13.5 - q * 2, tilt: 0.2 + q * 0.12, yaw: calm ? 0 : 0.4 - q * 0.4, dist: 32, ...libre }; }
  if (u < E.muestra) { const q = calm ? 0.6 : paso(u, E.queen, E.muestra), p = mundo.queen; return { x: p.x, y: p.y + 1.55, z: p.z, w: 5.2 - q * 0.9, h: 5 - q * 0.8, tilt: 0.02, yaw: calm ? 0 : -0.3 + q * 0.34, dist: 13, ...libre }; }
  const m = u - E.muestra, q = calm ? 1 : suave((m - 700) / 1500); return { x: mix(-2, 0.1, q), y: 0.7, z: 0, w: mix(mix(6.6, 8.4, q), 12.5, k), h: mix(6.4, 6.8, k), tilt: 0.74, yaw: 0, dist: 24 };
}
const raiz = document.documentElement.style; let topes = ""; const pone = (a, b) => { const k = `${a}·${b}`; if (k === topes) return; topes = k; raiz.setProperty("--mapa-top", `${a}px`); raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")); if (marca) { const y = Math.round(marca.bottom) + 8; pone(y, wide ? 70 : y); $("reloj").style.top = wide ? `${Math.round((shown($("say")) || marca).bottom) + 6}px` : ""; }
  if (susto?.de && guys[me()]) { // desde sus ojos
    const o = guys[me()].root.position, d = susto.de, ms = performance.now(), e = clamp((ms - susto.a) / SUSTO), s = (1 - e) * 0.04; camera.clearViewOffset(); camera.fov = W < H ? 68 : 50; camera.aspect = W / H; camera.near = 0.06; camera.updateProjectionMatrix();
    camera.position.set(o.x - d.x * 0.25 + Math.sin(ms / 23) * s, 0.98 + Math.sin(ms / 31) * s, o.z - d.z * 0.25); camera.lookAt(o.x + d.x, 1.0, o.z + d.z); camera.rotateZ(Math.sin(ms / 90) * 0.05 * (1 - e)); camera.updateMatrixWorld(); for (const g of tags) g.hidden = true; pintaGlobos(); return;
  } if (camera.near < 0.5) camera.near = 0.5;
  const free = { top: ended ? 24 : esp ? (wide ? 8 : esp.bottom + 6) : wide ? 10 : marca ? marca.bottom + 4 : 120, bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : wide ? 10 : !$("pad").hidden ? 118 : 24, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  const g = toma(v, t); if (g.atras && u === null) { shake = Math.max(0, shake - dt * 3); stage.mide(); atras.pon(dt, { ...g.atras, tiembla: shake * shake * 0.12 }); mundo.despeja(atras, dt); view = null; etiquetas(v, W, H); return pintaGlobos(); } atras.fuera(); mundo.despeja(null, dt); if (ended || MIRA) atras.suelta();
  const goal = { yaw: 0, ...free, ...g }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.15, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H); pintaGlobos();
}
/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mapa", "mute", "sacri", "reloj"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, tapan = ended ? [] : ["marca", "mapa"].map((id) => $(id)).filter((e) => !e.hidden).map((e) => e.getBoundingClientRect()), techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i]; g.hidden = cine || !w.root.visible; if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1] + (w.sube ? -18 : 0), w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    const [x, y] = project(cam.set(o.x, Math.max(0, o.y) + 1.58, o.z)), a = g.offsetWidth, h = g.offsetHeight; const [bx, by] = project(cam.set(o.x, 0.35, o.z)); if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 60 || (i !== me() && tapan.some((b) => bx > b.left && bx < b.right && by < b.bottom && by > b.top - 60))) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: y - h, w: a, h, orden: i === me() ? 0 : 1 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!q.podio) { for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y - q.h - 4; } const tope = techo(q.x, q.w); if (q.y < tope) { q.y = tope; for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}
/** El mapa: la pista completa; los infectados, azules y con cuernos. */
function mapa(v, t, ms) {
  const m0 = $("mapa"), on = v && !ended && u === null && !sacri.activo() && me() >= 0 && v.phase === "play" && !ensayo && !susto; m0.hidden = !on; if (!on || ms < mapaAt) return; mapaAt = ms + 70; m0.style.transform = atras.lista ? `rotate(${-PI / 2 - atras.yaw}rad)` : ""; const sano = !v.players[me()]?.malo, x = m0.getContext("2d"), S = m0.width, m = S / 2, k = (m - 14) / v.r; x.clearRect(0, 0, S, S);
  const disco = (q, r, f, s, w = 5) => { x.beginPath(); x.arc(m + q.x * k, m + q.z * k, r, 0, 7); x.fillStyle = f; x.fill(); if (s) { x.lineWidth = w; x.strokeStyle = s; x.stroke(); } }; disco({ x: 0, z: 0 }, m - 8, "#a9dcff", "#160d1a", 7); disco({ x: 0, z: 0 }, REGLAS.radio(v, t) * k, "#d9a878"); for (const h of v.hielos) disco(h, h.r * k, "#e4f7ff", "#5b9bd8", 4);
  if (v.med && t >= v.med.cae) disco(v.med, Math.floor(ms / 220) % 2 ? 15 : 11, "#ff7fae", "#ffffff", 5);
  guys.forEach((g, i) => { if (!esta(v.players[i]) || i === me() || (sano && g.hielo)) return; /* a los contagiados no los ves ahí: el miedo es no saber quién viene atrás */ const q = g.root.position, a = m + q.x * k, b = m + q.z * k; if (g.hielo) { x.fillStyle = "#1f6fe0"; x.strokeStyle = "#ffffff"; x.lineWidth = 5; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(a + s * 4, b - 10); x.lineTo(a + s * 18, b - 26); x.lineTo(a + s * 15, b - 3); x.closePath(); x.stroke(); x.fill(); } disco(q, 14, "#1f6fe0", "#ffffff", 5); } else disco(q, 12, color(i), "#ffffff", 4); }); if (esta(v.players[me()])) disco(guys[me()].root.position, 16, color(me()), "#160d1a", 8);
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: los puntos de cada quien. Al terminar es EXACTAMENTE el resultado. */
function marcador(v) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!on) return; const top = Math.max(...v.players.map((p) => p.score));
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, antes = Number(n.textContent), sc = eco && base && v === eco ? Math.max(base.players[i].score, 0) : p.score; if (antes !== sc) { pon(n, String(sc)); n.className = ""; void n.offsetWidth; n.className = sc > antes ? "sube" : ""; } f.classList.toggle("va", top > 0 && p.score === top); f.classList.toggle("mira", !p.in && v.phase === "play"); });
}
const RON = () => T("ronda", "round"); let relojes = 0;
function script(v, t) {
  marcador(v); const r = $("reloj"), corriendo = v?.phase === "play" && !ended && u === null && !ensayo && !sacri.activo(), own = v?.players[propio()], e = v ? t - v.at : 0, left = v ? Math.ceil((v.until - t) / 1000) : 0; r.hidden = !corriendo; if (corriendo) { pon(r.firstChild, String(Math.max(0, left))); pon(r.lastChild, quedan === 1 ? T("1 sano", "1 healthy") : T(`${quedan} sanos`, `${quedan} healthy`)); r.classList.toggle("ya", left <= 5); }
  if (!v || ended || ensayo) return; if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  if (v.phase === "intro") { const m = u - E.muestra, [, B, C] = muestra.s?.players ?? []; if (m < 0) return say(""); if (m > MFIN) return say(T("¡Gana quien junte más puntos!", "Most points wins!"), T("4 rondas · a todos les toca una vez la plaga", "4 rounds · everyone gets the plague once")); return B?.malo ? (m > B.cae ? say(T("¡Ahora también persigue!", "Now they chase too!"), T("Contagiar +2", "Infecting +2")) : say(T("¡Si te toca, te contagia!", "One touch and you're infected!"), T("Los que siguen sanos +1", "Everyone still healthy +1"))) : C?.emp ? say(T("Empuja a otro para salvarte", "Push someone else to save yourself"), "") : say(T("¡Corre! Ahí viene la plaga", "Run! Here comes the plague"), ""); }
  const nr = `${RON()[0].toUpperCase()}${RON().slice(1)} ${v.ronda} ${T("de", "of")} ${REGLAS.RONDAS}`, quien = v.malos.map(arroba);
  if (v.phase === "lista") { if (al("lista", e, 60)) { big(nr, 1.2); audio.ponte("show"); audio.volumen(0.3); audio.efecto("grito"); } if (al("quien", e, tiro(v, 0).pega + 120, 900) && v.malos.includes(propio())) big(T("¡Traes la plaga!", "You've got the plague!"), 1.5, true); const f = Math.ceil((v.until - t) / 1000); if (f !== countdown && f <= 1 && f > 0) audio.efecto("cuenta"); countdown = f; if (e < tiro(v, 0).pega) return say(T("¿A quién le toca la plaga?", "Who gets the plague?"), nr); return say(v.malos.includes(propio()) ? T("¡Tú empiezas infectado!", "You start infected!") : quien.length > 1 ? T(`Infectados: ${quien.join(" y ")}`, `Infected: ${quien.join(" and ")}`) : T(`Infectado: ${quien[0]}`, `Infected: ${quien[0]}`), v.malos.includes(propio()) ? T("Toca a los demás: +2 por cada uno", "Touch the others: +2 each") : T("¡Que no te toquen!", "Don't let them touch you!")); }
  if (v.phase === "empate") { if (al("empate", e, 60)) { big(T("¡Empate!", "It's a tie!"), 1.5); audio.efecto("fin"); audio.ponte("duelo"); } const van = v.players.flatMap((_, i) => (v.malos.includes(i) ? [] : [arroba(i)])), f = Math.ceil((v.until - t) / 1000); if (f !== countdown && f <= 2 && f > 0) { big(String(f), 0.8); audio.efecto("cuenta"); } countdown = f; return say(v.malos.includes(propio()) ? T("¡Contágialos!", "Get them!") : T(`Desempate: ${van.join(" y ")}`, `Tiebreaker: ${van.join(" and ")}`), T("El último sano gana", "Last one healthy wins")); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), ""); }
    if (al("ya", e, 0, 1200)) { big(own?.malo ? T("¡Contágialos!", "Get them!") : own ? T("¡Corre!", "Run!") : T("¡Corran!", "Run!"), 1); audio.efecto("ya"); } if (!suena.has("show")) { suena.add("show"); audio.ponte(v.duelo ? "duelo" : "show"); } if (left <= 5 && left > 0 && left !== relojes) { relojes = left; audio.efecto("tic", left <= 3 ? 2 : 1); }
    if (own && !own.in) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), otraRonda() ? T("Regresas en la siguiente ronda", "You're back next round") : ""); if (!own) return say(v.duelo ? T("El último sano gana", "Last one healthy wins") : nr, quedan === 1 ? T("¡Solo queda uno!", "Only one left!") : "");
    if (REGLAS.cayendo(own, t)) return say(T("Te estás congelando…", "You're freezing…"), T("Ahora te toca contagiar", "Now it's your turn to infect")); if (own.malo) return say(T("¡Contágialos!", "Get them!"), v.duelo ? "" : T("+2 por cada uno", "+2 each")); if (own.esc) return say(T("¡Que no te toquen!", "Don't let them touch you!"), T("La medicina te salva una vez", "The medicine saves you once"));
    return say(quedan === 1 ? T("¡Nada más quedas tú!", "You're the last one!") : T("¡Que no te toquen!", "Don't let them touch you!"), v.duelo ? T("El último sano gana", "Last one healthy wins") : v.med && t >= v.med.at ? T("¡Ya cayó la medicina!", "Medicine on the floor!") : nr);
  }
  if (v.phase === "fin") { const w = v.aguanto; if (al("fin", e, 0)) { audio.ponte("calma"); audio.volumen(0.2); audio.efecto(w.length ? "fin" : "risa"); big(v.duelo ? (w[0] === propio() ? T("¡Ganaste!", "You won!") : T("¡Se acabó!", "It's over!")) : w.length ? (w.includes(propio()) ? T("¡Aguantaste!", "You survived!") : T("¡Tiempo!", "Time!")) : T("¡Cayeron todos!", "Everyone fell!"), 1.5); for (const i of w) brillos(guys[i].root.position.clone().setY(1.4), 20, CONFETI, { up: 5, spread: 2.4, size: 0.34, life: 1.2 }); }
    if (v.duelo) return say(w.length ? T(`Gana ${arroba(w[0])}`, `${arroba(w[0])} wins`) : T("¡Cayeron todos!", "Everyone fell!"), v.porTiempo ? T("Estuvo sano más tiempo", "Stayed healthy the longest") : ""); const nom = w.map(arroba); return say(!w.length ? T("Nadie se salvó", "No one made it") : w.length === 1 ? T(`Aguantó ${nom[0]}`, `${nom[0]} survived`) : w.length === 2 ? T(`Aguantaron ${nom.join(" y ")}`, `${nom.join(" and ")} survived`) : T(`Aguantaron ${w.length}`, `${w.length} survived`), v.ronda < REGLAS.RONDAS ? T(`Sigue la ronda ${v.ronda + 1}`, `Round ${v.ronda + 1} is next`) : T("Fue la última ronda", "That was the last round")); }
}
/** Tu círculo, a quién alcanzas y el botón. */
function guia(v, t, ms) {
  const p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !ended && !paused() && esta(p) && u === null && !susto, libre = va && !REGLAS.atado(p, t), pos = guys[me()]?.root.position; mio.visible = Boolean(va && !REGLAS.tirado(p, t)); if (mio.visible) mio.position.set(pos.x, 0.034, pos.z); const listo = libre && REGLAS.puede(p, t); let who = -1;
  if (listo && !p.malo) who = REGLAS.alcance(v, me(), t); else if (listo) { const h = hacia(p.f), L = REGLAS.NIVEL[v.level].salto + 0.5; let best = L; guys.forEach((g, i) => { const q = v.players[i]; if (i === me() || !esta(q) || q.malo) return; const dx = g.root.position.x - pos.x, dz = g.root.position.z - pos.z, al2 = dx * h.x + dz * h.z, lado = Math.abs(dx * h.z - dz * h.x); if (al2 > 0 && al2 < best && lado < 0.85) { best = al2; who = i; } }); }
  objetivo.visible = who >= 0; if (who >= 0) { const q = guys[who].root.position; objetivo.position.set(q.x, 0.036, q.z); objetivo.scale.setScalar(1 + Math.sin(ms / 90) * 0.08); }
  if (v?.phase === "play" && !ensayo && t - v.at > 9000) $("teclas").hidden = true; const b = $("pega"), malo = Boolean(p?.malo && v.phase !== "intro"); if (b.classList.contains("malo") !== malo) { b.classList.toggle("malo", malo); const s = malo ? T("Lanzarte", "Lunge") : T("Empujar", "Push"); pon(b.lastChild, s); b.setAttribute("aria-label", s); } b.classList.toggle("ya", who >= 0); b.classList.toggle("no", !libre); b.style.setProperty("--k", libre && p.g ? clamp((p.g + (p.malo ? REGLAS.OTRA : REGLAS.ENFRIA) - t) / (p.malo ? REGLAS.OTRA : REGLAS.ENFRIA)) : 0);
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = practican(t); while (ensayo && (w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") { practica(); break; } } if (hubo && ensayo) deLaSala(copia(REGLAS.view(ensayo))); }
  const t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null; script(v, t); reune(room.pausedAt ? 0 : dt);
  if (v && !paused()) { if (!ended) { const [w, h] = mv ? [mv, m] : [v, t]; novedades(w, h, mv ? "m" : ""); gente(w, h, ms, dt, Boolean(mv)); balas(mv ? null : v, t); mundo.hielos(w.hielos); mundo.orilla(REGLAS.radio(w, h), dt); if (mundo.medicina(w.med, h, ms)) { audio.efecto("medicina"); mundo.onda(w.med, { r: 1.5, color: "#ff9ec4" }); } } else guys.forEach((g) => mueveCuerpo(g, dt)); } else if (!v) guys.forEach((g, i) => { const a = (i / guys.length) * TAU + 0.4; g.root.position.set(Math.cos(a) * pista * 0.5, 0, Math.sin(a) * pista * 0.5); g.root.rotation.y = 0; if (g.mallas.length) congela(g, false); g.anima("idle"); mueveCuerpo(g, dt); g.sombra.visible = true; g.sombra.position.set(g.root.position.x, 0.012, g.root.position.z); });
  asusta(v, t, ms, dt); frameCamera(dt, v, t); guia(v, t, ms); mapa(v, t, ms); cantante(v, t, ms, dt * (room.pausedAt ? 0.3 : 1)); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. Dos veces: sanos y con la plaga. */
async function calienta() {
  mundo.llena(); estrella(0, V(0, 1, 0), 0); for (const g of guys) { g.root.visible = true; if (!g.mallas.length) g.hielo = null; for (const o of [g.cubo, g.domo, g.escarcha]) o.visible = true; } mundo.hielos([0, 1, 2].map((v) => ({ x: v * 2 - 2, z: 2, r: 0.8, v }))); mundo.orilla(pista * 0.7, 9);
  for (const on of [true, false]) { for (const g of guys) congela(g, on); await stage.calienta(crew, [queen, ...guys], mundo.DIBUJOS); } mundo.hielos([]); mundo.orilla(pista, 9); mundo.orilla(pista, 9); mundo.limpia(); ESTRELLAS[0].visible = false; for (const g of guys) vacia(g); mio.visible = objetivo.visible = false; view = null;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto,@caro,@dani").split(",").slice(0, REGLAS.MAX), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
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
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([queen, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, get guys() { return guys; }, stage, project, R, congela, get mundo() { return mundo; }, get view() { return view; }, get queen() { return queen; }, set ritmo(k) { hora(); ritmo = k; }, set susto(i) { asustate(i); } };
