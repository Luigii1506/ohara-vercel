// «El puente Bari Bari»: dibujo, control y sonido. Las reglas (las mismas de la sala) están en puente-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&g=2][&lag=120][&mal=1][&bucle=1]   en este aparato, sin guardar nada, contra los demás, que juegan solos (`&a=@uno,@dos,…` = de 2 a 8 nombres)
// Ohara chan de Bartolomeo hace el puente con sus barreras. Tocar media pantalla (o ←/→) = brincar a esa barrera de la fila que sigue. Con maldad
// (`&mal=1`, si el dueño la prende) también el botón de Empujar (../motor/maldad.js): a quien está contigo en el cristal lo avientas al de enfrente.
// Todo se pinta según la hora de la sala: quien llega tarde o recarga lo ve igual que los demás.
import * as THREE from "three";
import * as REGLAS from "./puente-reglas.js";
import * as audio from "./puente-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { avisoMalo, botonMalo, malDePrueba, renglonMalo } from "../motor/maldad.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { noCargo } from "../motor/carga.js";
import { crearBots } from "./puente-bot.js";
import { crearMundo, LADO, LARGO, zFila, zMeta } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#ffb52a", "#2f8df0", "#ff5a3a", "#22a862", "#ffffff"], Z = V(0, 0, 1), X = V(1), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.52, PI = Math.PI;
let mundo, crew, barto, doble, guys = [], mio, shake = 0;
const LANES = { 1: [0], 2: [-0.8, 0.8], 3: [-1.25, 0, 1.25], 4: [-1.68, -0.56, 0.56, 1.68] }, cuantos = () => room?.seats.length ?? 4, muchos = () => cuantos() > 4;
/** Con más de 4 esperan en dos filas (dueño 2026-12-31: «hasta 8 personas») y van un poquito más chicos, para que quepan en un cristal. */
const atras = (i) => muchos() && i >= Math.ceil(cuantos() / 2), talla = () => (muchos() ? 0.45 : SIZE);
const laneX = (i) => { const n = cuantos(); if (!muchos()) return LANES[n]?.[i] ?? 0; const cerca = Math.ceil(n / 2), fila = LANES[atras(i) ? n - cerca : cerca]; return fila[atras(i) ? i - cerca : i] + (n % 2 ? 0 : atras(i) ? 0.24 : -0.24); };
const laneZ = (i) => (!muchos() ? 0.55 : atras(i) ? 0.02 : 1.12);
/** Cómo se acomodan los que comparten una barrera. */
const JUNTOS = [[], [[0, 0]], [[-0.42, 0], [0.42, 0]], [[-0.44, 0.26], [0.44, 0.26], [0, -0.34]], [[-0.44, 0.3], [0.44, 0.3], [-0.44, -0.34], [0.44, -0.34]],
  ...[[3, 2], [3, 3], [3, 1, 3], [3, 2, 3]].map((filas) => filas.flatMap((n, f) => Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * 0.58, 0.44 - (f * 0.88) / (filas.length - 1)])))];
const sombraG = new THREE.CircleGeometry(0.36, 28).rotateX(-PI / 2), sombraM = new THREE.MeshBasicMaterial({ color: "#1a1030", transparent: true, opacity: 0.4, depthWrite: false });
const sombra = () => { const m = new THREE.Mesh(sombraG, sombraM.clone()); m.renderOrder = 2; m.visible = false; scene.add(m); return m; };
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a0 = V(), a1 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], puntos = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** Mi brinco mientras la sala contesta · el toque que espera a que aterrice. */
let local = null, espera = null;
/** ¿Se vale empujar? (Reglas en Studio; apagado = el juego de siempre) · mi empujón mientras la sala contesta. */
const maldad = () => Boolean(room?.view?.maldad ?? room?.maldad); let tiro = null;
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
const alive = (p) => Boolean(p && R.enPie(p)), reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t);
const DEMORA = DEMO ? 0 : 110; // a los demás se les ve tantito después, para que su brinco nunca salga cortado

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) { scene.remove(g.root, g.sombra, g.burbuja); } $("tags").replaceChildren(); $("avance").querySelectorAll("i").forEach((e) => e.remove()); guys = []; tags = []; puntos = [];
  room.seats.forEach((s, i) => {
    const color = COLORES[s.color] ?? COLORES[0], g = crew.crear({ color, traje: s.traje }), own = i === me(); g.root.scale.setScalar(talla()); scene.add(g.root);
    Object.assign(g, { i, sombra: sombra(), burbuja: mundo.burbuja(), off: V(), de: null, lad: 1, ronda: 0, f: -1, s: 0, t: 0, toco: true, cae: null, brinco: 0, gira: PI, aire: 0, baja: 0 }); guys.push(g);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, el("em"), nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push(t);
    const d = el("i", { className: own ? "me" : "" }); d.style.setProperty("--c", color); $("avance").append(d); puntos.push(d);
  });
  $("tags").classList.toggle("muchos", muchos()); mio.scale.setScalar(talla() / SIZE);
  if (me() >= 0) mio.material.color.set(COLORES[room.seats[me()].color] ?? COLORES[0]).lerp(new THREE.Color("#ffffff"), 0.35);
}
function paint() { const v = playing() ? room.view : null; tags.forEach((g, i) => { const p = v?.players[i]; if (!v) g.classList.toggle("out", !room.seats[i].here); g.firstChild.textContent = p ? "★".repeat(p.gana) : ""; }); }

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
/** El sacrificio: el botón y la animación (motor/sacrificio.js). `lejos`: en un puente largo no se ve a todos a la vez. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: true, suelta: (i) => { guys[i].sombra.visible = guys[i].burbuja.visible = false; }, esconde: (i) => { guys[i].sombra.visible = guys[i].burbuja.visible = false; puntos[i].hidden = true; if (i === me()) mio.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
/** Un letrero que sube desde donde pasó. */
function pop(text, at, clase = "malo") { if (clase.startsWith("yo")) $("pops").querySelector(".yo")?.remove(); const [x, y] = project(at), e = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(e); const w = e.offsetWidth * 0.56 + 8; e.style.setProperty("--x", `${clamp(x, w, Math.max(w, innerWidth - w))}px`); e.style.setProperty("--y", `${Math.max(innerHeight * 0.3, y)}px`); setTimeout(() => e.remove(), 1900); }
const quien = (i) => (i === me() ? T("tú", "you") : room.seats[i].name);

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error, maldad()]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Nadie sabe el camino. Toca izquierda o derecha: si se rompe, vuelves al principio. ¡Acuérdate de cuál aguantó! Gana quien cruza primero.", "Nobody knows the path. Tap left or right: if it breaks, you go back to the start. Remember which one held! First one across wins.") })] : []), ...(maldad() ? [avisoMalo(T("Hoy se vale empujar: que el otro pruebe el cristal", "Pushing is allowed: let someone else test the glass"))] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista", className: rank.length > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "puente" : "puentes"}`, `${p.score} ${p.score === 1 ? "bridge" : "bridges"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...renglonMalo({ T, view: room.view, arroba: (i) => room.seats[i].name, hizo: (n, s) => T(`${s ? "tiraron" : "tiró"} a ${n}`, `dropped ${n}`) }), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; malo.muestra(false); $("pad").hidden = $("say").hidden = $("avance").hidden = $("big").hidden = true; said = ""; mio.visible = false; entra.destello("#fff6d8", 0.7); view = null;
  // Todos del otro lado: quien ganó baila, los demás a los lados y Bartolomeo llora de la emoción.
  const z = mundo.zMeta, fondo = rank.length > 4 ? rank.length - 3 : 0, alto = 1.05, filaX = (k) => (k - (fondo - 1) / 2) * 0.98;
  // Con más de 4, del cuarto en adelante van atrás, subidos en un cristal: que se vean todos.
  if (fondo) { const d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(fondo * 0.98 + 0.3, alto, 0.95).translate(filaX((fondo - 1) / 2), alto / 2 - 0.06, 0), new THREE.MeshToonMaterial({ color: "#25cdbb", gradientMap: stage.grad }), 0.04); d.position.z = z - 2; scene.add(d); }
  rank.forEach((p, k) => { const g = guys[p.seat], sube = fondo && k > 2; g.podio = sube ? V(filaX(k - 3), alto - 0.06, z - 2) : V([0, -1.35, 1.35, -2.45][k], -0.06, z - [0.4, 1, 1, 1.5][k]); g.arriba = sube; g.root.position.copy(g.podio); g.root.rotation.set(0, sube ? 0 : [0, 0.35, -0.35, 0.5][k], 0); g.burbuja.visible = false; g.anima(k ? "sit" : "dance"); g.cara(k ? "open" : "happy"); });
  humor("cheer", "cry", 1e6); audio.apura(0); audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V(0, 1.8, z - 0.4), 22, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  $("pad").hidden = me() < 0 || MIRA || ended; document.body.classList.toggle("mal", maldad() && !$("pad").hidden);
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { guys[i]?.gesto("arriba", 0.5); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return paint(); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); const v = m.view, own = v.players[me()]; if (local && (v.ronda !== local.r || own.f >= local.f || !alive(own))) local = null;
  if (tiro) { if (!v.maldad || v.phase !== "play" || v.ronda !== tiro.ronda || now() - tiro.t > 900 || v.empujes.some((e) => e.i === me() && e.t >= tiro.t - 5)) tiro = null; else { v.empujes.push(tiro); own.ult = tiro.t; } } // mi empujón va en camino
  if (seenPhase !== `${v.phase}${v.ronda}`) { seenPhase = `${v.phase}${v.ronda}`; phase(v); }
  paint();
}
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); espera = null; if (paused()) local = tiro = null; }
function phase(v) {
  countdown = 9; mundo.largo(v.filas); espera = local = tiro = null;
  if (v.phase === "mira") { audio.apura(0); audio.volumen(0.3); suena.clear(); if (v.ronda > 1) entra.destello("#d8fff8", 0.45); humor("cheer", "stars", 1500); }
  if (v.phase === "play") { big(T("¡Cruza!", "Go!"), 0.8); audio.efecto("ya"); audio.volumen(0.28); suena.clear(); }
  if (v.phase === "sale") {
    const w = v.gano; audio.apura(0); big(w === null ? T("¡Nadie cruzó!", "Nobody made it!") : v.porque === "llega" ? (w === me() ? T("¡Cruzaste!", "You made it!") : T(`¡${room.seats[w].name} cruzó!`, `${room.seats[w].name} made it!`)) : w === me() ? T("¡Tiempo! ¡Ibas adelante!", "Time! You were ahead!") : T(`¡Tiempo! ¡${room.seats[w].name} iba adelante!`, `Time! ${room.seats[w].name} was ahead!`), 2, w === null);
    if (w === null) { audio.efecto("nadie"); humor("panic", "cry", 3500); } else { if (v.porque !== "llega") audio.efecto("llega"); humor("cheer", "stars", 3500); }
  }
  if (v.phase === "over") { ended = true; setTimeout(podium, 300); }
}

// ---------- Izquierda y derecha ----------
const botones = [...$("pad").querySelectorAll("button")], held = new Map();
function toca(s) {
  audio.abrir(); if (me() < 0 || ended || MIRA) return; const v = playing() ? room.view : null, g = guys[me()]; if (!g) return;
  if (!v) { if (performance.now() - g.brinco > 420) { g.brinco = performance.now(); g.brincoS = s; audio.efecto("salta"); } return; } // mientras llegan los demás, practica
  if (paused()) return; espera = { s, at: now() }; intenta();
}
/** Brinca si ya aterrizó; un toque tantito antes de aterrizar (o de «¡Cruza!») se guarda. */
function intenta() {
  const v = playing() ? room.view : null; if (!espera || !v || paused()) return; const t = now(), p = v.players[me()], s = espera.s;
  if (v.phase === "mira") { if (v.until - espera.at > 260) espera = null; return; }
  if (v.phase !== "play" || !alive(p) || p.f + 1 >= v.filas) return void (espera = null); if (local) { if (R.pisa(local) - espera.at > 240) espera = null; return; }
  if (R.ocupado(v, me(), t)) { if (t - espera.at > 240) espera = null; return; } // está empujando, o ya lo aventaron
  const libre = Math.max(v.abre, v.wait, R.listo(p)); if (t < libre) { if (libre - espera.at > 240) espera = null; return; } espera = null; if (t >= R.cede(v, p)) return;
  local = { r: v.ronda, f: p.f + 1, s, t: Math.round(t) }; navigator.vibrate?.(10); sala.jugada({ r: local.r, f: local.f, s, t: local.t });
}
/** Con maldad: empuja a quien está con él en el cristal. Se ve al instante; la sala lo confirma. */
function avienta() {
  const v = playing() ? room.view : null; if (!v?.maldad || !malo.pide() || paused() || local || v.phase !== "play" || me() < 0) return; const t = Math.round(now()), p = v.players[me()], j = R.empujaA(v, me(), t); if (j < 0) return;
  malo.hecho(); espera = null; tiro = { i: me(), j, f: p.f, s: p.s, t, at: t + R.AMAGO, r: null, ronda: v.ronda }; v.empujes.push(tiro); p.ult = t; navigator.vibrate?.(15); sala.jugada({ r: v.ronda, e: 1, t });
}
const malo = botonMalo({ T, texto: ["Empujar", "Push"], tecla: T("Espacio", "Space"), toca: () => audio.abrir(), sirve: () => me() >= 0 && !ended && !MIRA });
const lit = () => botones.forEach((b, s) => b.classList.toggle("on", [...held.values()].includes(s)));
function hold(id, s) { held.set(id, s); lit(); toca(s); }
function release(id) { if (held.delete(id)) lit(); }
addEventListener("pointerdown", (e) => { if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#malo") || (e.pointerType === "mouse" && e.button)) return; e.preventDefault(); hold(`p${e.pointerId}`, e.clientX < innerWidth / 2 ? 0 : 1); }, { passive: false });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => release(`p${e.pointerId}`));
const KEYS = { ArrowLeft: 0, KeyA: 0, ArrowRight: 1, KeyD: 1 };
addEventListener("keydown", (e) => { if (!(e.code in KEYS)) return; e.preventDefault(); if (!e.repeat) hold(e.code, KEYS[e.code]); }); addEventListener("keyup", (e) => release(e.code));
const letGo = () => { held.clear(); lit(); }; addEventListener("blur", letGo); document.addEventListener("visibilitychange", () => document.hidden && letGo());

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): Dressrosa con el nombre · Bartolomeo · se forma el puente · una jugada de muestra · y empieza el primero. */
const entra = crearEntrada(), E = { barto: R.TOMAS.lugar, forma: R.TOMAS.lugar + R.TOMAS.barto, muestra: R.TOMAS.lugar + R.TOMAS.barto + R.TOMAS.forma };
/** La jugada de muestra: una aguanta, la otra se rompe, vuelve a empezar y ya se acuerda. */
const PASOS = [{ at: 500, f: 0, s: 1 }, { at: 1100, f: 1, s: 1, mal: true }, { at: 1100 + R.SALTO + R.VUELVE + 860, f: 0, s: 1 }, { at: 1100 + R.SALTO + R.VUELVE + 1420, f: 1, s: 0 }], TRUENA = PASOS[1].at + R.SALTO, REGRESA = TRUENA + R.VUELVE; let u = null, corte = false;
function entrada(v, t) {
  u = entra.va(v, t, R.INTRO); if (u === null) { doble.root.visible = doble.sombra.visible = doble.burbuja.visible = false; return; }
  entra.pinta(u, { cine: E.forma, titulo: { de: 350, a: E.barto - 100, chico: T("Cruza", "Cross"), grande: T("El puente Bari Bari", "The Bari Bari Bridge") }, fichas: [{ de: E.barto + 150, a: E.forma - 80, chico: T("Tu fan número uno", "Your number one fan"), grande: "Bartolomeo" }] });
  if (entra.pasa("barto", u, E.barto)) audio.efecto("barto"); if (entra.pasa("llora", u, E.barto + 1450)) audio.efecto("llora");
  if (entra.pasa("forma", u, E.forma)) { entra.destello("#bffff4", 0.6); }
  for (let f = 0; f < v.filas; f++) if (entra.pasa(`n${f}`, u, E.forma + 160 + (f + 1) * (1150 / v.filas))) audio.efecto("luz", f);
  const m = u - E.muestra;
  PASOS.forEach((p, i) => { if (entra.pasa(`b${i}`, u, E.muestra + p.at)) audio.efecto("salta"); if (entra.pasa(`p${i}`, u, E.muestra + p.at + R.SALTO)) { if (p.mal) { audio.efecto("quiebra"); audio.efecto("cae"); shake = 0.8; } else { audio.efecto("tin", p.f); brillos(V(p.s ? LADO : -LADO, 0.1, zFila(p.f)), 8, ["#ffffff", "#9dffb0"], { up: 2, spread: 1.6, size: 0.24, life: 0.5 }); } } });
  doble.root.visible = m > -900; doble.sombra.visible = doble.burbuja.visible = false; if (m <= -900) return;
  const k = PASOS.findLastIndex((p) => m >= p.at), sale = V(0, 0, 0.1), donde = (p) => (p ? V(p.s ? LADO : -LADO, -0.05, zFila(p.f)) : sale), to = donde(PASOS[k]);
  if (m >= TRUENA && m < REGRESA) return desplome(doble, to, (m - TRUENA) / 1000, (REGRESA - m) / 1000, 1, sale);
  const w = k < 0 || (k === 1 && m >= REGRESA) ? 1 : clamp((m - PASOS[k].at) / R.SALTO), en = k === 1 && m >= REGRESA ? sale : to; doble.pum = false;
  const atonta = k === 1 && m >= REGRESA; doble.root.position.lerpVectors(k === 2 ? sale : donde(PASOS[k - 1]), en, w).setY(-0.05 + Math.sin(PI * w) * 0.72); doble.root.rotation.set(0, PI, 0); doble.anima(m > PASOS[3].at + R.SALTO ? "cheer" : "idle"); doble.cara("happy"); if (atonta) marea(doble, performance.now(), m - REGRESA, PASOS[2].at - m); doble.aire = w < 1 ? Math.sin(PI * w) : 0;
}
/** Lo que se ve del puente en la entrada. */
const muestra = (v) => { const m = u - E.muestra, k = PASOS.findLastIndex((p) => m >= p.at + R.SALTO), en = PASOS[k]; return { nace: paso(u, E.forma + 100, E.forma + 1350), va: () => 0, rota: (f, s) => f === 1 && s === 1 && m >= TRUENA && m < REGRESA - 200, piso: (f, s) => (en && !en.mal && f === en.f && s === en.s && m < (PASOS[k + 1]?.at ?? 9e9) ? 1 : 0), vivo }; };

// ---------- La gente ----------
const suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };
/** Dónde se para alguien en esa fila. */
const lugar = (g, f, s, out = V()) => (f < 0 ? out.set(laneX(g.i), 0, laneZ(g.i)) : out.set((s ? LADO : -LADO) + g.off.x, -0.05, zFila(f) + g.off.z));
/** Las estrellitas que le dan vueltas a quien está mareado. */
const ESTRELLAS = []; let mareos = 0;
const ESTRELLITA = (() => { const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = c.height = 128; x.translate(64, 66); const p = (r) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -PI / 2 + (i * PI) / 5, k = i % 2 ? r * 0.46 : r; x.lineTo(Math.cos(a) * k, Math.sin(a) * k); } x.closePath(); x.fill(); }; x.fillStyle = "#1a1030"; p(62); x.fillStyle = "#fffdf0"; p(44); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
/** Se tambalea viendo estrellas, de frente a la cámara; `va` = cuánto lleva (ms) · `falta` = para que se le pase (ahí voltea al puente otra vez). */
function marea(g, ms, va, falta) {
  const k = suave(clamp(falta / 420)) * suave(clamp(va / 320)); g.root.rotation.y = PI * (1 - k);
  const a = ms / 330 + g.i; g.root.rotation.z = Math.sin(a) * 0.17 * k; g.root.rotation.x = Math.cos(a * 0.8) * 0.07 * k; g.root.position.x += Math.sin(a) * 0.05 * k; g.anima("idle"); g.cara("stars"); if (calm) g.root.rotation.z = g.root.rotation.x = 0;
  for (let n = 0; n < 3; n++) { let e = ESTRELLAS[mareos]; if (!e) { e = ESTRELLAS[mareos] = new THREE.Sprite(new THREE.SpriteMaterial({ map: ESTRELLITA, transparent: true, depthWrite: false })); e.renderOrder = 10; scene.add(e); } mareos++; const r = ms / 270 + (n * PI * 2) / 3; e.visible = true; e.scale.setScalar(0.32 * k); e.position.set(g.root.position.x + Math.cos(r) * 0.52, g.root.position.y + 1.24 + Math.sin(r * 2) * 0.03, g.root.position.z + Math.sin(r) * 0.3); }
}
/** Se cae al vacío y la burbuja-barrera de Bartolomeo la baja otra vez en la salida. `s` = segundos desde que empezó a caer · `falta` = para reaparecer. */
function desplome(g, de, s, falta, lado, casa) {
  g.sombra.visible = false; g.aire = 0;
  if (falta > 0.75) { g.root.position.set(de.x + lado * s * 0.4, de.y + 0.9 * s - 11 * s * s, de.z); g.root.rotation.set(-s * 5, PI * (1 - s), lado * s * 2.4); g.anima("panic"); g.cara("ouch"); g.burbuja.visible = false; g.pum = false; return; }
  const k = suave(1 - falta / 0.7), ms = performance.now(); g.root.position.set(casa.x, casa.y + 2.7 * (1 - k), casa.z); g.root.rotation.set(0, PI, Math.sin(ms / 160) * 0.08 * (1 - k)); g.gira = PI; g.anima(k < 0.8 ? "sit" : "idle"); g.cara("open"); if (!g.pum) { g.pum = true; if (g.oye !== false) audio.efecto("burbuja"); }
  g.burbuja.visible = falta > 0.03; g.burbuja.position.copy(g.root.position).setY(g.root.position.y + 0.42); g.burbuja.scale.setScalar(0.78 * Math.min(1, (0.75 - falta) / 0.12 + 0.3) * (0.96 + Math.sin(ms / 300) * 0.02));
}
function gente(dt, t, ms) {
  const v = playing() ? room.view : null, enIntro = v?.phase === "intro"; if (ended && guys[0]?.podio) { for (const g of guys) if (g.podio) { g.update(dt); g.sombra.visible = g.root.visible; g.sombra.position.set(g.podio.x, g.arriba ? g.podio.y + 0.02 : 0.012, g.podio.z); } return; }
  guys.forEach((g, i) => {
    const p = v?.players[i], own = i === me() && !SOLO, ti = own ? t : t - DEMORA; if (v && !p.in && v.sac) return; // lo mueve (o ya se lo llevó) el sacrificio
    if (!v || enIntro) { // Esperando, o en la entrada: del risco a la barrera de salida
      const k = enIntro ? clamp((u - E.forma - 500 - i * 70) / 520) : 1, h = clamp((ms - g.brinco) / 400), salto = !v && h < 1 ? Math.sin(PI * h) : 0; g.root.position.set(laneX(i) + (g.brincoS ? 1 : -1) * salto * 0.22, -0.55 * (1 - k) + Math.sin(PI * k) * 0.9 * (enIntro ? 1 : 0) + salto * 0.55, laneZ(i) + (1 - k) * 2.5 + (enIntro ? 0.32 * k : 0)); g.gira += ((enIntro && u > E.forma ? PI : 0) - g.gira) * Math.min(1, dt * 8); g.root.rotation.set(0, g.gira, 0); g.anima("idle"); g.cara(room.seats[i].here || v ? "happy" : "wink"); g.aire = Math.max(salto, enIntro ? Math.sin(PI * k) : 0); g.update(dt); brazos(g, dt); g.sombra.visible = k === 1; g.sombra.position.set(g.root.position.x, 0.02, g.root.position.z); g.ronda = 0; return;
    }
    const vuelo = v.maldad ? v.empujes.find((e) => e.r === null && e.j === i && ti >= e.at && e.f === p.f && e.s === p.s && R.enPie(p)) : null, q = own && local?.r === v.ronda && local.f > p.f ? local : vuelo ? { f: vuelo.f + 1, s: vuelo.s, t: vuelo.at } : p, tarde = g.ronda !== v.ronda && v.phase === "play" && t - v.abre > 700; if (g.ronda !== v.ronda) Object.assign(g, { ronda: v.ronda, f: -1, s: 0, t: 0, toco: true, cae: null, de: null, paso: false, llego: false, gira: PI, off: V() });
    if (q.f !== g.f) { const sigue = q.f === g.f + 1 && !tarde; g.de = sigue ? g.root.position.clone() : null; g.f = q.f; g.s = q.s; g.toco = q.f < 0 || !sigue; g.off.set(0, 0, 0); if (sigue && (own || (me() < 0 || SOLO) && i === primero(v))) audio.efecto("salta"); } g.t = q.t; g.s = q.s;
    const w = g.f < 0 ? 1 : clamp((ti - g.t) / R.SALTO), to = lugar(g, g.f, g.s);
    // Cómo se reparten la barrera
    const con = guys.filter((o) => o.f === g.f && o.s === g.s && o.ronda === g.ronda && o.cae === null && !o.llego && v.players[o.i].in), emp = v.maldad ? v.empujes.find((e) => (e.i === i && ti >= e.t && ti < e.at + 340 && g.f === e.f) || (e.j === i && ti >= e.t && ti < e.at && g.f === e.f && e.r === null)) : null, quiere = g.f < 0 ? null : emp ? (emp.i === i ? [g.lad * 0.5, 0.3] : [guys[emp.i].lad * -0.14, -0.24]) : JUNTOS[con.length]?.[con.indexOf(g)]; g.detras = g.f >= 0 && !emp && con.length > 4 && Boolean(quiere) && quiere[1] < 0.1; if (emp?.i === i && !g.emp) g.lad = g.off.x >= (guys[emp.j].off.x ?? 0) ? 1 : -1; g.emp = emp ? { a: (ti - emp.t) / R.AMAGO, d: (ti - emp.at) / 340, da: emp.i === i, falla: emp.r === 0 } : null; if (quiere) { g.off.x += (quiere[0] - g.off.x) * Math.min(1, dt * 11); g.off.z += (quiere[1] - g.off.z) * Math.min(1, dt * 11); }
    // Aterriza: aguanta o se rompe
    if (w >= 1 && !g.toco && q.ok !== undefined) { g.toco = true; g.baja = 1; if (q.ok && ti - g.t < 900 && !(q === p && p.cae !== null && p.cae <= R.pisa(p))) { if (own || me() < 0 || SOLO || i === primero(v)) audio.efecto("tin", g.f); brillos(V(to.x, 0.08, to.z), 9, ["#ffffff", "#9dffb0", "#7ff5e6"], { up: 2.2, spread: 1.9, size: 0.25, life: 0.5 }); if (g.f >= v.filas - 3) humor("cheer", "stars", 900); } }
    if (p.cae !== null && g.cae === null && ti >= p.cae && q === p) {
      const recien = ti - p.cae < 1000 && !tarde; g.cae = recien ? Math.max(p.cae, ti - 60) : p.cae; g.lado = p.ok ? (i % 2 ? 1 : -1) : g.s ? 1 : -1; g.oye = own || (me() < 0 || SOLO) && i === primero(v);
      if (recien) { audio.efecto(p.ok ? "seva" : "quiebra"); if (own || g.oye) audio.efecto("cae"); shake = Math.max(shake, own ? 1 : 0.4); humor("panic", "cry", 1300); if (own) { navigator.vibrate?.([60, 40, 160]); big(p.ok ? T("¡Te tardaste!", "Too slow!") : p.por >= 0 && p.por !== null && v.maldad ? T(`¡${room.seats[p.por].name} te tiró!`, `${room.seats[p.por].name} dropped you!`) : T("¡Esa no era!", "Wrong one!"), 1.1, true); } }
    }
    if (g.cae !== null && p.cae === null) { g.cae = null; g.pum = false; if (g.f < 0) brillos(V(laneX(i), 0.35, laneZ(i)), 10, ["#ffffff", "#7ff5e6", "#c8fff6"], { up: 1.8, spread: 1.9, size: 0.24, life: 0.45 }); }
    if (g.cae !== null) { desplome(g, to, (ti - g.cae) / 1000, Math.max(0, p.vuelve - ti) / 1000, g.lado, lugar(g, -1, 0)); if (!own && g.root.position.distanceTo(camera.position) < view.dist * 0.62) { g.root.position.y = -60; g.burbuja.visible = false; } g.update(dt); return; } // la burbuja de otro nunca pasa pegada a tu cámara
    // Ya llegó: brinca al otro lado, con Bartolomeo
    const m = p.meta !== null && q === p ? clamp((ti - p.meta - 90) / 620) : 0; if (m > 0 && !g.llego) { g.llego = true; g.de = g.root.position.clone(); g.puesto = guys.filter((o) => o.llego && o !== g).length; if (ti - p.meta < 900) { audio.efecto("llega"); humor("cheer", "cry", 4000); } }
    if (g.llego) { const at = V([0.95, -0.95, 1.9, -1.9, 1.4, -1.4, 2.3, -2.3][g.puesto], -0.06, mundo.zMeta - (g.puesto > 3 ? 1.8 : 0.95)); g.root.position.lerpVectors(g.de ?? at, at, m).setY((g.de?.y ?? 0) * (1 - m) + at.y * m + Math.sin(PI * m) * 1.05); g.aire = Math.sin(PI * m); if (m >= 1 && !g.paso) { g.paso = true; if (ti - p.meta < 2000) for (let k = 0; k < 3; k++) setTimeout(() => brillos(V(at.x, 1.3, at.z), 20, CONFETI, { up: 4.6, spread: 2.6, size: 0.36, life: 1.3 }), k * 240); } g.gira += ((m >= 1 ? 0 : PI) - g.gira) * Math.min(1, dt * 9); g.anima(m >= 1 ? "cheer" : "idle"); g.cara("happy"); }
    else {
      if (g.de && w < 1) g.root.position.set(g.de.x + (to.x - g.de.x) * w, g.de.y + (to.y - g.de.y) * w + Math.sin(PI * w) * 0.74, g.de.z + (to.z - g.de.z) * w); else g.root.position.copy(to); g.aire = g.de && w < 1 ? Math.sin(PI * w) : 0;
      const echado = p.por !== null && p.por !== undefined && q.t === p.t && !local && w < 1 || Boolean(vuelo), gano = v.phase === "sale" && v.gano === i, falta = v.phase === "play" && q === p ? R.cede(v, p) - t : 9e9; if (w >= 1 && falta < 900 && !calm) g.root.position.x += Math.sin(ms / 16) * 0.02; g.gira += ((gano || (v.phase === "mira" && t - v.at < 900) ? 0 : g.emp?.da ? PI + g.lad * 0.75 : PI) - g.gira) * Math.min(1, dt * 10); g.anima(gano ? "cheer" : falta < 900 || echado ? "panic" : "idle"); g.cara(gano ? "happy" : falta < 1400 || echado ? "ouch" : g.emp ? (g.emp.da ? (g.emp.falla ? "open" : "happy") : "ouch") : "open"); g.echado = echado ? Math.sin(PI * w) : 0;
    }
    g.burbuja.visible = false; g.root.rotation.set(g.echado && !g.llego ? -0.85 * g.echado : 0, g.gira, 0); const mal = q === p ? R.mareado(v, p, ti) : 0; if (mal) { marea(g, ms, R.NIVEL[v.level].mareo - mal, mal); g.mal = true; } else if (g.mal) { g.mal = false; if (own && v.phase === "play") { audio.efecto("listo"); navigator.vibrate?.(20); } } g.update(dt); brazos(g, dt); if (g.emp?.da) empujon(g); g.sombra.visible = w >= 1 || g.f >= 0; const y = g.llego && m >= 1 ? -0.02 : 0.02; g.sombra.position.set(g.root.position.x, y, g.root.position.z); g.sombra.scale.setScalar(1 - g.aire * 0.4); g.sombra.material.opacity = 0.4 - g.aire * 0.2;
  });
  const yo = guys[me()], pp = v?.players[me()]; mio.visible = Boolean(yo) && !ended && !SOLO && (!v || (pp.in && yo.cae === null && !yo.llego)) && !sacri.activo(); if (mio.visible) mio.position.set(yo.root.position.x, 0.03, yo.root.position.z);
}
/** Toma vuelo y empuja con las dos manos. */
function empujon(g) { const { a, d } = g.emp, abre = d < 0 ? suave(a / 0.6) : Math.max(0, 1 - d / 0.2), k = d < 0 ? 0 : d < 0.2 ? d / 0.2 : 1 - (d - 0.2) / 0.8; turn(g, "upperL", Z, 1.25 * abre); turn(g, "upperR", Z, -1.25 * abre); turn(g, "spine", X, 0.34 * k - 0.16 * abre); turn(g, "upperL", X, -1.6 * k); turn(g, "upperR", X, -1.6 * k); g.root.position.z -= 0.3 * k; g.root.position.x -= g.lad * 0.22 * k; if (d < 0 && !calm) g.root.position.x += Math.sin(performance.now() / 18) * 0.012 * a; }
/** Con maldad: lo que se oye y se dice de cada empujón, una sola vez. */
function maldades(v, t) {
  if (!v?.maldad || v.phase !== "play" || paused() || u !== null) return; const yo = SOLO ? -1 : me(), ti = t - DEMORA, n = (i) => room.seats[i].name;
  for (const e of v.empujes) {
    const mio = e.i === yo, ami = e.j === yo, h = mio || ami ? t : ti, k = `e${e.i}-${e.f}-${Math.round(e.at / 40)}`, de = guys[e.i], a = guys[e.j]; if (!de || !a) continue;
    if (h >= e.t && h < e.at && unaVez(k + "a")) { audio.efecto("aire", mio || ami ? 0.8 : 0.35); if (ami) { navigator.vibrate?.(30); pop(T("¡Cuidado!", "Look out!"), a.root.position.clone().setY(1.5), "malo ojo"); } }
    if (h >= e.at && h < e.at + 500 && e.r !== 0 && unaVez(k + "b")) {
      const at = V(e.s ? LADO : -LADO, 0.6, zFila(e.f) + 0.1); audio.efecto("empuja", mio || ami || yo < 0 ? 1 : 0.4); brillos(at, 12, ["#ffffff", "#ffe04a", "#ff8a5c"], { up: 3, spread: 3, size: 0.32, life: 0.5 }); if (mio || ami) { shake = Math.max(shake, 0.7); navigator.vibrate?.(ami ? [70, 40, 120] : 40); }
      if (ami) $("pops").querySelector(".ojo")?.remove(); if (ami) big(T(`¡${n(e.i)} te aventó!`, `${n(e.i)} pushed you!`), 0.9, true); else pop(mio ? T("¡Tú primero!", "You first!") : T(`😈 ${n(e.i)} avienta a ${n(e.j)}`, `😈 ${n(e.i)} pushes ${n(e.j)}`), at.clone().setY(mio ? 1.5 : 0), mio ? "yo malo" : "malo");
    }
    if (e.r === 1 && h >= e.at + R.SALTO && h < e.at + R.SALTO + 900 && unaVez(k + "c")) { const q = v.players[e.j], cayo = q.por === e.i && !q.ok; if (mio) { audio.efecto(cayo ? "malo" : "listo"); pop(cayo ? T("😈 ¡Lo tiraste!", "😈 Got them!") : T("¡Aguantó!", "It held!"), V(e.s ? LADO : -LADO, 1.5, zFila(e.f + 1)), "yo malo"); } }
    if (e.r === 0 && h >= e.at && h < e.at + 900 && unaVez(k + "d")) { if (mio) pop(T("¡Se te escapó!", "They got away!"), de.root.position.clone().setY(1.5), "yo malo"); if (ami) pop(T("¡Te escapaste!", "You got away!"), a.root.position.clone().setY(1.5), "yo malo"); }
  }
}
/** Al brincar levanta los brazos; al caer dobla tantito. */
function brazos(g, dt) { if (g.aire > 0.02) { turn(g, "upperL", Z, 0.85 * g.aire); turn(g, "upperR", Z, -0.85 * g.aire); } g.baja = Math.max(0, g.baja - dt * 6); if (g.baja > 0.02) { const b = Math.sin(g.baja * PI); turn(g, "upperL", Z, 0.45 * b); turn(g, "upperR", Z, -0.45 * b); turn(g, "head", X, 0.12 * b); } }
/** Quién va adelante. Se queda con la misma persona mientras nadie la rebase: así la cámara del stream no brinca. */
let lider = 0; const primero = (v) => { const va = (i) => { const p = v.players[i]; return !p?.in ? -9 : p.meta !== null ? 99 : p.cae !== null && now() - p.cae > 500 ? -2 : p.f; }; v.players.forEach((_, i) => { if (va(i) > va(lider)) lider = i; }); return lider; };
// Bartolomeo, del otro lado
let animo = { hasta: 0 }; const humor = (a, c, ms) => (animo = { a, c, hasta: performance.now() + ms });
function anfitrion(dt, ms) {
  const z = mundo.zMeta; if (u !== null && u < E.forma) { const m = u - E.barto; barto.root.position.set(0, -0.06, z - 0.2); barto.root.rotation.set(0, 0, 0); barto.anima(m < 0 ? "idle" : m < 1400 ? "cheer" : "panic"); barto.cara(m < 1400 ? "stars" : "cry"); }
  else { const v = playing() ? room.view : null, on = ms < animo.hasta; barto.root.position.set(ended ? (muchos() ? 0 : 0.75) : 0, ended && muchos() ? 1.6 : -0.06, z - (ended ? (muchos() ? 3.2 : 1.9) : 2.1)); barto.root.rotation.set(0, 0, 0); barto.anima(on ? animo.a : v?.phase === "play" ? "wave" : "idle"); barto.cara(on ? animo.c : "stars"); }
  barto.update(dt); doble.root.visible && (doble.update(dt), brazos(doble, dt));
}

// ---------- El puente a esta hora ----------
const suena = new Set(), unaVez = (k) => !suena.has(k) && suena.add(k);
function cristales(v, t, dt) {
  if (!v) return mundo.puente({ nace: 1, va: () => 0, rota: () => false, piso: () => 0, vivo }, dt); if (u !== null) return mundo.puente(muestra(v), dt);
  const queda = R.fin(v) - t; if (v.phase === "play" && !paused()) { audio.apura(clamp(1 - queda / 15000)); if (queda < 10000 && queda > 9000 && unaVez("d")) { audio.efecto("alerta"); big(T("¡10 segundos!", "10 seconds!"), 1.1, true); } }
  // Lo de los demás se ve tantito después (`DEMORA`); lo mío, al instante.
  const mia = v.players[me()], hora = (f, s) => (mia && !SOLO && mia.f === f && mia.s === s ? t : t - DEMORA), en = (f, s) => guys.filter((g) => g.ronda === v.ronda && g.f === f && (f < 0 || g.s === s) && g.toco && g.cae === null && !g.llego && g.aire === 0);
  mundo.puente({ nace: 1, vivo, rota: (f, s) => v.rotos.some((r) => r.f === f && r.s === s && hora(f, s) >= r.at && t < r.fin), piso: (f, s) => en(f, s).length,
    va: (f, s) => { if (v.phase !== "play" || f < 0) return 0; if (!en(f, s).length && v.players.some((p) => p.cae !== null && p.ok && p.f === f && p.s === s && t >= p.cae && t < p.vuelve - 1100)) return 2; const g = en(f, s)[0]; return g ? clamp(1 - (R.cede(v, v.players[g.i]) - t) / 900) : 0; } }, dt);
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V();
const ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
function toma(v, t) {
  const k = ancho(), z = mundo.zMeta;
  if (ended) return muchos() ? { x: 0, y: 1.12, z: z - 1.2, w: 5.9, h: 3.6, tilt: 0.14, dist: 13, e: 9 } : { x: cuantos() > 3 ? -0.45 : 0, y: 0.72, z: z - 0.8, w: cuantos() > 3 ? 5.2 : 4.2, h: 2.7, tilt: 0.12, dist: 11, e: 9 };
  const f = sacri.foco(); if (f) { if (f.de !== "todos") { const g = f.at, b = f.de === "b"; return { x: g.x * 0.8, y: b ? 1.9 : 0.8, z: g.z, w: b ? 4 : 3.2, h: b ? 4.8 : 3.2, tilt: b ? 0.16 : 0.26, dist: 11, e: b ? 9 : 7 }; } const zs = f.gente.map((i) => guys[i].root.position.z), a = Math.min(...zs), b = Math.max(...zs); return { x: 0, y: 0.5, z: (a + b) / 2, w: 5.8, h: Math.max(5, (b - a) * 0.8 + 3.6), tilt: 0.8, dist: 26, e: 7 }; }
  if (!v) return { x: 0, y: 0.75, z: 0.4, w: muchos() ? 5.5 : 4.7, h: muchos() ? 3.9 : 2.9, tilt: 0.2, dist: 11, e: 4 };
  if (v.phase === "mira" && t - v.at < R.LEE) { const L = (v.filas + 1) * LARGO + 2.4, tilt = 1.02 - k * 0.4; return { x: 0, y: 0, z: -L / 2 + 1.9, w: 5.4, h: L * Math.sin(tilt) + 2.2, tilt, dist: 46, e: 5 }; }
  if (v.phase === "sale" && v.gano !== null) { const g = guys[v.gano].root.position; return { x: g.x * 0.7, y: g.y + 0.7, z: g.z, w: 4, h: 3.2, tilt: 0.24, dist: 11, e: 5 }; }
  // Cruzando: la mía (al caer, regresa con ella a la salida); en el stream, quien va adelante.
  if (me() < 0 && v.phase === "play") return atodoElPuente(v, k);
  const own = me() >= 0 && !SOLO && v.players[me()].in ? me() : primero(v), g = guys[own], cayo = g.cae !== null, zg = cayo && v.players[own].vuelve - t > 750 ? lugar(g, g.f, g.s, a0).z : g.root.position.z, zf = v.phase === "mira" ? 0.55 : zg;
  return { x: (v.phase === "mira" ? 0 : g.root.position.x) * 0.16, y: 0.2, z: zf - 2.5 + k * 0.3, w: own === me() && !MIRA ? 4.9 : muchos() ? 6.2 : 5.7, h: own === me() && !MIRA ? 4.9 - k * 0.5 : 5.7 - k * 0.7, tilt: own === me() && !MIRA ? 0.36 : 0.5 - k * 0.08, dist: own === me() && !MIRA ? 10.5 : 13, e: v.phase === "mira" ? 3.6 : cayo || v.players[own].f < 0 ? 5 : 7 };
}
/** En el stream: desde quien va hasta atrás hasta dos filas adelante de quien va ganando. Mientras más separados van, más desde arriba se ve. */
function atodoElPuente(v, k) {
  let a = 99, b = -99; for (const g of guys) { const p = v.players[g.i]; if (!p?.in) continue; const z = p.cae !== null ? lugar(g, -1, 0, a0).z : g.root.position.z; a = Math.min(a, z); b = Math.max(b, z); } if (a > b) a = b = 0;
  const z0 = Math.max(mundo.zMeta - 0.6, a - LARGO * 2.1), z1 = b + 1.3, L = Math.max(7.5, z1 - z0), q = clamp((L - 7.5) / 15), tilt = 0.62 + 0.36 * q - k * 0.1; return { x: 0, y: 0.3, z: z1 - L / 2, w: 5.6, h: L * Math.sin(tilt) + 1.5, tilt, dist: 20 + q * 22, e: 2.2 };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano(v) {
  if (u === null) return null; const z = mundo.zMeta, k = ancho(), libre = u < E.forma ? entra.libre : {};
  if (u < E.barto) { const q = calm ? 0.6 : paso(u, 0, E.barto); return { x: 1.5 - q * 1.5, y: 2.6 - q * 0.9, z: z - 6 + q * 3, w: 13 - q * 4, h: 13 - q * 3.4, tilt: 0.16 - q * 0.03, yaw: 0.6 - q * 0.42, dist: 30 - q * 5, ...libre }; }
  if (u < E.forma) { const q = calm ? 0.5 : (u - E.barto) / R.TOMAS.barto; return { x: 0, y: 0.98, z: z - 0.2, w: 2.7 - q * 0.5, h: 2.5 - q * 0.5, tilt: 0.05, yaw: 0.36 - q * 0.5, dist: 9, ...libre }; }
  if (u < E.muestra) { const L = (v.filas + 1) * LARGO; return { x: 0, y: 0.4, z: -L * 0.36, w: 6, h: L * 0.66 + 2, tilt: 0.62 - k * 0.2, yaw: calm ? 0 : 0.42 * (1 - paso(u, E.forma, E.muestra)), dist: 24 }; }
  return null;
}
const DEMOTOMA = () => ({ x: 0, y: 0.1, z: -1.75, w: 5.6, h: 5.6, tilt: 0.42, dist: 12, e: 5 });
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pad = !wide && shown($("pad")), pnl = shown($("panel"));
  const free = { top: ended ? 20 : wide ? (MIRA ? 60 : 56) : 122, bottom: pnl && !wide ? H - pnl.top + 6 : pad ? H - pad.top + 34 : wide ? 34 : 30, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 }; if (!playing() && !wide) free.top = 286; else if (!playing() && muchos() && !ended) free.top = H < 480 ? 104 : 120;
  const goal = { yaw: 0, ...free, ...(u !== null && u >= E.muestra ? DEMOTOMA() : toma(v, t)) }, p = plano(v), e = goal.e; delete goal.e;
  if (p) { view = { ...goal, ...p }; corte = true; } else if (!view || (corte && u === null)) { view = { ...goal }; corte = false; } else { corte = false; const q = 1 - Math.exp(-(calm ? 60 : e) * dt); for (const [key, val] of Object.entries(goal)) view[key] = view[key] == null ? val : view[key] + (val - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : shake * shake * 0.12, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld();
  { const yo = !ended && !MIRA && v?.phase === "play" && me() >= 0 ? guys[me()] : null; for (const g of guys) g.root.visible = !yo || g === yo || g.root.position.z < yo.root.position.z + 0.9 || g.root.position.distanceTo(camera.position) > view.dist * 0.66; } // quien viene atrás no te tapa con su sombrero
  etiquetas(v, W);
}
/** Los nombres: al frente de sus pies (o debajo de su burbuja). Nunca uno encima de otro. Los de la fila de atrás, arriba de su sombrero (`sube`). */
function etiquetas(v, W) {
  const puestos = []; tags.map((g, i) => {
    const w = guys[i], p = w.root.position; g.hidden = !ended && (p.y < -3 || !w.root.visible); if (g.hidden) return null; if (ended && w.podio) { const [x, y] = project(w.arriba ? a1.set(p.x, p.y + 1.24, p.z) : a1.set(p.x, p.y, p.z + 0.4)), q = enPodio(g, x, y); return q && { g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: !w.arriba, sube: w.arriba }; }
    const [x, y] = project(w.burbuja.visible ? a1.set(p.x, p.y - 0.3, p.z) : a1.set(p.x, w.aire ? 0 : p.y, p.z + 0.36)), a = g.offsetWidth, h = g.offsetHeight, encima = !v?.players[i] || v.phase === "intro" || w.f < 0 ? atras(i) && !w.burbuja.visible : w.detras && !w.aire && !w.burbuja.visible; if (encima) { const [x2, y2] = project(a1.set(p.x, p.y + 1.16, p.z)); return { g, x: Math.min(W - a / 2 - 4, Math.max(a / 2 + ($("avance").hidden ? 4 : 66), x2)), y: y2 - h, w: a, h, sube: true }; }
    return { g, x: Math.min(W - a / 2 - 4, Math.max(a / 2 + (x < W / 2 && !$("avance").hidden ? 34 : 4), x)), y: y + 2, w: a, h };
  }).filter(Boolean).sort((a, b) => Number(Boolean(b.sube)) - Number(Boolean(a.sube)) || (a.sube ? b.y - a.y : a.y - b.y)).forEach((t) => { if (!t.podio) for (let n = 0; n < tags.length; n++) { const o = puestos.find((q) => Math.abs(q.x - t.x) < (q.w + t.w) / 2 + 4 && t.y < q.y + q.h + 4 && q.y < t.y + t.h + 4); if (!o) break; t.y = t.sube ? o.y - t.h - 5 : o.y + o.h + 5; } puestos.push(t); t.g.style.setProperty("--at", `translate(${t.x}px,${t.y}px) translateX(-50%)`); });
}

// ---------- Lo que se lee ----------
function script(v, t) {
  const on = Boolean(v) && !ended && v.phase !== "intro"; $("avance").hidden = !on; $("estudio").hidden = true; if (!v || ended) return; const own = v.players[me()], de = T(`Puente ${v.ronda}`, `Bridge ${v.ronda}`);
  if (on) { const usados = {}; puntos.forEach((d, i) => { const p = v.players[i], abajo = guys[i].cae !== null, f = abajo ? 0 : p.meta !== null ? v.filas : Math.max(0, guys[i].f + 1), k = (usados[f] = (usados[f] ?? -1) + 1); d.style.bottom = `${(f / v.filas) * 100}%`; d.style.left = `${6 + k * (muchos() ? 5 : 15)}px`; d.classList.toggle("out", abajo); tags[i].classList.toggle("out", !p.in || abajo); }); }
  const cayo = guys[me()]?.cae != null, listo = v.phase === "play" && !paused() && Boolean(own) && own.in && !cayo && own.meta === null && !R.mareado(v, own, t); $("pad").classList.toggle("no", !listo && v.phase !== "mira"); $("pad").classList.toggle("fue", (v.phase === "mira" && t - v.at < R.LEE) || (v.phase === "play" && Boolean(own) && !own.in && !SOLO));
  const aQuien = v.maldad && listo && !local && !SOLO ? R.empujaA(v, me(), t) : -1; malo.muestra(Boolean(v.maldad) && on && !$("pad").hidden && !$("pad").classList.contains("fue")); if (v.maldad) malo.pinta(aQuien >= 0, aQuien < 0, listo && own.ult !== null ? clamp((own.ult + R.ENFRIA - t) / R.ENFRIA) : 0);
  if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), de);
  if (v.phase === "intro") { const m = u - E.muestra; return say(m < 0 ? T("Un puente de puro cristal", "A bridge made of glass") : m < PASOS[1].at ? T("Una aguanta…", "One holds…") : m < REGRESA - 500 ? T("¡y la otra se rompe!", "…the other breaks!") : m < PASOS[3].at + R.SALTO ? T("Te mareas y vuelves a empezar…", "Dizzy, back to the start…") : T("¡y te acuerdas!", "…and you remember!"), T("Así se juega", "How to play")); }
  if (v.phase === "mira") {
    if (t - v.at < R.LEE) return say(de, v.gana > 1 ? T(`Gana quien junte ${v.gana}`, `First to win ${v.gana}`) : T("El primero que cruce gana", "First one across wins"));
    say(T("Nadie sabe el camino", "Nobody knows the path"), v.maldad ? T("😈 Hoy se vale empujar", "😈 Pushing is allowed") : de); const c = Math.ceil((v.until - t) / (R.CUENTA / 3)); if (c !== countdown && c <= 3 && c > 0) { big(String(c), 0.62); audio.efecto("cuenta"); } countdown = c; return;
  }
  if (v.phase === "play") {
    const left = Math.ceil((v.wait - real()) / 1000); if (left > 0) { if (left !== countdown) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left; return say(T("¡Sigue el puente!", "Back to the bridge!"), de); }
    $("estudio").hidden = false; $("estudio").firstChild.style.transform = `scaleX(${clamp((R.fin(v) - t) / R.NIVEL[v.level].limite)})`; const fila = (f) => T(`Fila ${Math.min(v.filas, f + 2)} de ${v.filas}`, `Row ${Math.min(v.filas, f + 2)} of ${v.filas}`);
    if (own && !own.in && !SOLO) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), de);
    const mal = own && !SOLO && !cayo && !local ? R.mareado(v, own, t) : 0; if (mal) return say(T("¡Qué mareo!", "So dizzy!"), T(`Brincas en ${Math.ceil(mal / 1000)}`, `Jump in ${Math.ceil(mal / 1000)}`));
    if (own && !SOLO) return say(own.meta !== null ? T("¡Llegaste!", "You made it!") : cayo ? T("¡Acuérdate cuál era!", "Remember which one!") : R.cede(v, own) - t < 1200 ? T("¡Brinca, ya no aguanta!", "Jump, it won't hold!") : aQuien >= 0 ? T(`😈 ¿Y si va ${quien(aQuien)} primero?`, `😈 What if ${quien(aQuien)} goes first?`) : T("¿Izquierda o derecha?", "Left or right?"), fila(cayo ? -1 : own.f));
    const p = primero(v); return say(T(`Va adelante ${quien(p)}`, `${quien(p)} is ahead`), fila(v.players[p].f));
  }
  if (v.phase === "sale") say(v.porque === "tiempo" ? T("Era quien estaba más cerca de cruzar", "Closest to getting across") : v.gano === null ? T("Se acabó el tiempo", "Time’s up") : de, v.porque === "llega" ? "" : de);
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew) return; const v = playing() ? room.view : null, t = reloj(v, now());
  if (local && t - local.t > 1500) local = null; mareos = 0; avienta(); intenta(); entrada(v, t); script(v, t); if (!paused() || !v) gente(dt, t, ms); maldades(v, t); for (let k = paused() ? 0 : mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false; cristales(v, t, dt); anfitrion(dt, ms); frameCamera(dt, v, t); mundo.mueve(paused() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos (se acuerdan de lo que ven, más o menos). */
function demo() {
  const own = HASH.has("ver") ? -1 : 0, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto,@luz,@memo").split(","), m = { t: "s", me: own, status: "waiting", maldad: malDePrueba(), error: null, places: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Date.now() + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, gana: Number(HASH.get("g")) || 2, sac: sacDePrueba(), maldad: malDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: JSON.parse(JSON.stringify(R.view(s))), places: R.places(s) }; luego(() => estado(x)); }; globalThis.__s = s;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO));
  sala = { jugada: (d) => luego(() => { if (R.move(s, own, d, Date.now())) send(); }), ahora: () => Date.now(), salir() {} };
  setInterval(() => {
    const t = Date.now(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; }
    solos(s, t, (i, d) => { const va = R.move(s, i, d, t); any ||= va; return va; }); if (sacri.prueba(R, s, t) || any) send();
  }, 16);
  estado({ ...m, status: "playing", view: JSON.parse(JSON.stringify(R.view(s))) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); await document.fonts?.load('60px "Lilita One"').catch(() => {}); mundo = crearMundo(stage); c.listo(stage.renderer);
    barto = c.crear({ color: COLORES[0], ropa: TRAJES.bartolomeo.ropa }); barto.root.scale.setScalar(0.74); scene.add(barto.root);
    doble = Object.assign(c.crear({ color: "#8f7bd8" }), { i: 0, sombra: sombra(), burbuja: mundo.burbuja(), aire: 0, baja: 0 }); doble.root.scale.setScalar(SIZE); doble.root.visible = false; scene.add(doble.root);
    mio = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.48, 48).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false })); mio.renderOrder = 3; mio.visible = false; scene.add(mio); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await stage.calienta(crew, [barto, doble, ...guys], mundo.dibujos); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__puente = { get room() { return room; }, get guys() { return guys; }, stage, toca, get mundo() { return mundo; }, get view() { return view; }, get local() { return local; } };
