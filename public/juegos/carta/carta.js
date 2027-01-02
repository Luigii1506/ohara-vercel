// «La carta enterrada»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en carta-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&d=2][&c=3][&bucle=1][&a=@uno,@dos…]   en este aparato, sin guardar nada, contra tres que juegan solos
// Palanca a la izquierda (o WASD / flechas), Escarbar (Espacio), Golpear (J o Enter) y, si traes una, Bomba (K). Tu Ohara chan se mueve al instante: se repite aquí la misma
// cuenta que hace la sala con lo que todavía no contesta (`yo`). Mientras esperas puedes practicar en la isla (`ensayo`).
import * as THREE from "three";
import * as REGLAS from "./carta-reglas.js";
import * as audio from "./carta-audio.js";
import { crearBots } from "./carta-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { agranda, aTodos } from "../motor/director.js";
import { calm, crearEscena } from "../motor/escena.js";
import { acercar, volar } from "../motor/golpe.js";
import { ayudaRaton, crearAtras, enPantalla } from "../motor/atras.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { noCargo } from "../motor/carga.js";
import { crearBomba, crearCarne, crearMundo, crearPala, icono, PISTA } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && (/(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] ?? (location.hash.startsWith("#m=tablero") || navigator.language?.toLowerCase().startsWith("es") ? "es" : "en")) === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#ffb52a", "#2f8df0", "#ff5a3a", "#22a862", "#ffffff"], TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
const DICE = [T("Frío", "Cold"), T("Tibio", "Warm"), T("Caliente", "Hot"), T("¡Ardiendo!", "On fire!"), "", T("¡Carne!", "Meat!")], SUENA = ["frio", "tibio", "caliente", "arde", "cofre", "carne"];
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62, X = V(1), Y = V(0, 1), Z = V(0, 0, 1), YO = "#ffffff";
let mundo, crew, robin, guys = [], mio, punteria, objetivo, caera, alcanza, shake = 0, isla = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a0 = V(), a1 = V(), a2 = V(), a3 = V(), eul = new THREE.Euler();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
/** Apunta un hueso (el que sigue es `child`) hacia un punto del mundo. */
function apunta(g, bone, child, target) { const b = g.bones[bone], c = g.bones[child]; if (!b || !c) return; b.updateWorldMatrix(true, true); a0.setFromMatrixPosition(b.matrixWorld); a1.setFromMatrixPosition(c.matrixWorld).sub(a0).normalize(); a2.copy(target).sub(a0).normalize(); spin.setFromUnitVectors(a1, a2); b.parent.getWorldQuaternion(q0); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); b.updateMatrixWorld(true); }

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], fichas = [], ended = false, seenPhase = "", countdown = 9;
let yo = null, pend = [], qn = 0, ensayo = null; // lo mío, adelantado · lo que mandé y la sala no contesta · la práctica
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
const vista = () => (playing() ? room.view : ensayo), vivo = REGLAS.vivo, reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), hex = (i) => COLORES[room.seats[i].color] ?? COLORES[0];

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}·${s.avatar}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root); $("tags").replaceChildren(); $("marca").replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null;
  room.seats.forEach((s, i) => {
    const color = hex(i), g = crew.crear({ color, ropa: TRAJES.explorador.ropa, traje: s.traje }), own = i === me(); g.root.scale.setScalar(SIZE); scene.add(g.root); g.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide));
    g.pala = crearPala(mundo, color); g.pala.scale.setScalar(0.86); g.root.add(g.pala); g.carne = crearCarne(mundo); g.carne.visible = false; g.root.add(g.carne); g.bomba = crearBomba(mundo); g.bomba.scale.setScalar(1.15); g.bomba.position.set(0, 2.42, 0); g.bomba.visible = false; g.root.add(g.bomba);
    Object.assign(g, { giro: 0, visto: {}, puff: 0, mide: V(), manos: 0, lejos: true }); guys.push(g);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, el("em"), nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}` }, s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), el("b", { textContent: "0" }), el("i")); f.style.setProperty("--c", color); $("marca").append(f); fichas.push(f);
  });
  if (me() >= 0) { mio.material.color.set(hex(me())).lerp(new THREE.Color("#ffffff"), 0.45); punteria.material.color.set(YO); }
}
/** La isla se arma con su tamaño: cada dificultad tiene el suyo. Si Ohara la cambia mientras esperan, se quita la anterior y se arma de nuevo. */
let base0 = null;
function arma(level) {
  const r = REGLAS.NIVEL[level]?.r ?? 8.2; if (mundo && r === isla) return; if (mundo) { for (const o of [...scene.children]) if (!base0.has(o) && !o.userData.fijo) scene.remove(o); seats.key = ""; ESTRELLAS.length = 0; } else base0 = new Set(scene.children); isla = r; mundo = crearMundo(stage, r);
  robin = crew.crear({ color: COLORES[3], ropa: TRAJES.robin.ropa }); robin.root.scale.setScalar(SIZE * 1.12); robin.root.position.copy(mundo.trono); robin.root.rotation.y = Math.atan2(-mundo.trono.x, -mundo.trono.z) * 0.62; robin.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide)); robin.cara("cat"); scene.add(robin.root);
  const anillo = (a, b, c, o = 0.95) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 44).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.visible = false; m.renderOrder = 2; scene.add(m); return m; };
  caera = anillo(REGLAS.BOOM - 0.06, REGLAS.BOOM, "#ff5a3a", 0.55); mio = anillo(0.47, 0.55, "#ffffff"); objetivo = anillo(0.56, 0.68, "#ff3a2e"); punteria = anillo(0.3, 0.37, "#ffffff", 0.85); const cruz = new THREE.PlaneGeometry(0.2, 0.05).rotateX(-Math.PI / 2), m2 = punteria.material; for (const a of [0.785, -0.785]) { const c = new THREE.Mesh(cruz, m2); c.rotation.y = a; c.renderOrder = 2; punteria.add(c); }
  alcanza = anillo(REGLAS.ALCANCE_COFRE - 0.05, REGLAS.ALCANCE_COFRE, "#ffe27a", 0.5);
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("alto", vista()?.phase === "gana"); b.classList.toggle("medio", vista()?.phase === "play" && Boolean(vista().f || vista().zona)); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.96) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", regreso: () => (falta(vista()) > 1 ? T("Vuelves en la siguiente carta", "You're back next card") : T("Si nadie gana con esta, vuelves", "You're back if no one wins this one")), suelta: (i) => { guys[i].pala.visible = guys[i].carne.visible = guys[i].bomba.visible = false; }, esconde: (i) => { guys[i].pala.visible = guys[i].bomba.visible = false; if (i === me()) mio.visible = caera.visible = punteria.visible = objetivo.visible = alcanza.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const box = V(), project = (p) => enPantalla(camera, box.copy(p));
function pop(at, text, k, otro) { if (calm && otro) return; const [x, y] = project(at); if (x < -9000) return; const e = el("div", { className: `pop k${k}${otro ? " otro" : ""}`, textContent: text }); e.style.setProperty("--x", `${clamp(x, 60, innerWidth - 60)}px`); e.style.setProperty("--y", `${y}px`); $("pops").append(e); setTimeout(() => e.remove(), 950); }
const pistas = () => el("div", { className: "premio pistas" }, ...[0, 1, 2, 3].map((k) => { const c = Object.assign(document.createElement("canvas"), { width: 96, height: 96 }), x = c.getContext("2d"); x.fillStyle = "#fff"; x.beginPath(); x.arc(48, 48, 47, 0, 7); x.fill(); x.fillStyle = PISTA[k]; x.beginPath(); x.arc(48, 48, 41, 0, 7); x.fill(); icono(x, k, 48, 48, 28); return el("span", {}, c, DICE[k]); }));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com\u200b/juegos", "Go to oharatcg.com\u200b/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Hay una carta enterrada. Escarba: la bandera dice qué tan cerca estás. Cuando salga el cofre, llena tu barra antes que nadie: solo las bombas te la bajan. Recógelas y aviéntalas. Practica mientras empieza.", "There's a buried card. Dig: the flag tells you how close you are. When the chest shows up, fill your bar before anyone else: only bombs take it down. Pick them up and throw them. Practice while you wait.") }), pistas()] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "carta" : "cartas"}`, `${p.score} ${p.score === 1 ? "card" : "cards"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", hex(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; for (const id of ["pad", "palanca", "teclas", "say", "mapa", "marca", "flecha"]) $(id).hidden = true; said = "";
  sinBombas(); mundo.limpia(); mundo.zona(null); mundo.haz.visible = false; const g = guys[won.seat]; g.anima("dance"); g.cara("happy");
  audio.volumen(0.14); audio.musica("suave"); audio.efecto("gana"); mundo.repica(); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V(g.root.position.x, 1.8, g.root.position.z), 22, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const v0 = m.view; arma(v0?.level ?? m.level ?? 2); seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return; }
  if (ensayo) { ensayo = null; olvida(); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); if (seenPhase !== `${v0.phase}${v0.carta}`) { seenPhase = `${v0.phase}${v0.carta}`; phase(v0); }
  adelanta(); novedades(v0);
}
/** Llegó solo lo de alguien que caminó. */
function pedacito(d) { const v = playing() ? room.view : null; if (!v?.players[d.i]) return; v.players[d.i] = d.p; if (d.i === me()) adelanta(); }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { sinBombas(); mundo.limpia(); mundo.zona(null); mundo.cofre.visible = mundo.haz.visible = mundo.carta.visible = false; pend = []; yo = null; for (const g of guys) { g.visto = {}; g.lejos = true; g.root.visible = true; } olvida.hoyos = new Set(); }
olvida.hoyos = new Set();
let quieto = false;
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); pend = []; }
/** Cuántas le faltaban a quien va ganando cuando empezó esta carta. 1 = con esta puede ganar. */
const falta = (v) => v.cartas - Math.max(...v.players.map((p, i) => p.n - (v.g?.by === i ? 1 : 0)));
/** Empieza de día y se va haciendo tarde; de noche = con esta carta ya alguien puede ganar. */
const HORA = (v) => (v.cartas === 1 ? 0 : ((v.cartas - falta(v)) * 2) / (v.cartas - 1));
const meta = (v) => (v.cartas === 1 ? T("Gana quien la saque", "Whoever digs it up wins") : T(`Carta ${v.carta} · se gana con ${v.cartas}`, `Card ${v.carta} · ${v.cartas} to win`));
function phase(v) {
  countdown = 9; pend = []; mundo.hora(HORA(v), seenPhase.startsWith("intro") || !phase.ya); phase.ya = true;
  if (v.phase === "intro" || v.phase === "listos") { olvida(); audio.musica(v.phase === "intro" ? "suave" : "busca"); audio.volumen(0.3); guys.forEach((g, i) => { g.anima("idle"); g.cara("open"); g.root.rotation.set(0, g.root.rotation.y, 0); }); }
  if (v.phase === "listos") big(T(`Carta ${v.carta}`, `Card ${v.carta}`), 1.4);
  if (v.phase === "play") { audio.musica("busca"); if (!v.hoyos.length) { big(T("¡A escarbar!", "Dig!"), 1); audio.efecto("turno"); } }
  if (v.phase === "gana") sacaron(v);
  if (v.phase === "over") { ended = true; setTimeout(podium, 300); }
}
let festejo = null;
function sacaron(v) {
  const i = v.g.by, name = i >= 0 ? room.seats[i].name : ""; festejo = { i, at: v.g.at, ya: 0 }; audio.musica("suave"); audio.volumen(0.12); mundo.zona(null); mundo.haz.visible = false; sinBombas();
  if (v.g.solo && !mundo.cofre.visible) { mundo.cofre.visible = true; mundo.cofre.position.set(v.g.x, -0.4, v.g.z); }
  if (i < 0) { audio.efecto("nadie"); big(T("¡Nadie la encontró!", "Nobody found it!"), 2.4, true); mundo.cofre.visible = true; mundo.cofre.position.set(v.g.x, 0, v.g.z); mundo.cofre.scale.setScalar(1); return; }
  setTimeout(() => big(v.g.solo ? (i === me() ? T("¡Quedaste tú! La carta es tuya", "Last one standing! The card is yours") : T(`¡Quedó ${name} y se la lleva!`, `${name} is the last one standing!`)) : i === me() ? T("¡La carta es tuya!", "The card is yours!") : T(`¡${name} la sacó!`, `${name} got it!`), 2.6), 650);
}
/** Lo nuevo de cada estado: hoyos, cofre, palazos, bombas. Lo que ya estaba cuando llegamos no suena. */
function novedades(v) {
  const t = now(), tarde = (at) => t - at > 1600;
  mundo.bombas(v.phase === "play" ? v.cosas : [], v.phase === "play" && !v.cosas.every((q) => tarde(q.at)));
  for (const b of v.tiros) { const id = `${b.by}.${b.a}`; if (tiros.has(id) || t > b.u + 200) continue; tiros.set(id, nuevoTiro(b)); audio.efecto("mecha", b.by === me() || me() < 0 ? 1 : 0.6); }
  for (const h of v.hoyos) { const id = `${h.x},${h.z}`; if (olvida.hoyos.has(id)) continue; olvida.hoyos.add(id); const old = tarde(h.at), o = mundo.hoyo(h, !old); if (old) continue; const own = h.by === me(), at = V(h.x, 0.9, h.z), otro = !own && me() >= 0 && !playing.ver, k = own || me() < 0 ? 1 : 0.35;
    if (h.k >= 0) { if (h.k !== 4) pop(at, DICE[h.k], h.k, otro); audio.efecto(SUENA[h.k], h.k === 4 ? 1 : k); }
    if (h.k === 6) { mundo.dibujo("boom", V(h.x, 0.5, h.z), { de: 0.7, a: 2.9, vida: 0.32, detras: false }); mundo.humo(V(h.x, 0.4, h.z), 7, { size: 1, color: "hollin", up: 1.6, spread: 1.8, vida: 0.9 }); mundo.onda(V(h.x, 0, h.z), { y: 0.05, r: 2.8, color: "#ffb24a", vida: 0.45 }); audio.efecto("bomba", k); if (own || me() < 0) shake = Math.max(shake, 1); }
    if (h.k === 5) { guys[h.by].carne.visible = true; guys[h.by].come = performance.now() + 900; guys[h.by].cara("happy", 1.4); brillos(at, 10, ["#ffd23a", "#ffffff"], { up: 3 }); }
    if (own && navigator.vibrate) navigator.vibrate(h.k === 4 ? [60, 40, 160] : h.k === 3 ? [30, 30, 30] : 15); void o; }
  if (v.f && !mundo.cofre.visible && v.phase === "play") { mundo.cofre.visible = mundo.haz.visible = true; mundo.cofre.position.set(v.f.x, -0.5, v.f.z); mundo.cofre.rotation.y = 0.25; mundo.haz.position.set(v.f.x, 0, v.f.z); mundo.zona(null); audio.musica("cofre"); if (!tarde(v.f.at)) { big(v.f.by === me() ? T("¡La encontraste!", "You found it!") : T(`¡${room.seats[v.f.by].name} la encontró!`, `${room.seats[v.f.by].name} found it!`), 1.5); brillos(V(v.f.x, 0.5, v.f.z), 34, ["#ffd23a", "#fff6c4", "#ffffff"], { up: 6, spread: 3, size: 0.4, life: 1.2 }); mundo.onda(V(v.f.x, 0, v.f.z), { y: 0.05, r: 4, color: "#ffe27a", vida: 0.7 }); shake = Math.max(shake, 0.6); } }
  if (v.zona && !v.f && v.phase === "play") { if (olvida.zona !== v.zona.n && !tarde(v.zona.at)) { audio.efecto("flores"); robin.gesto("derecha", 1.4); big(T("¡Robin da una pista!", "Robin has a hint!"), 1.7); } olvida.zona = v.zona.n; mundo.zona(v.zona); } else if (!v.zona) olvida.zona = 0;
  v.players.forEach((p, i) => {
    const g = guys[i], s = g.visto, own = i === me(), k = own || me() < 0 ? 1 : 0.45;
    if (p.pal > (s.pal ?? 0) && v.f && s.lista) { audio.efecto("clava", k, p.co / 100); if (own) navigator.vibrate?.(18); mundo.cofre.userData.brinca = 1; mundo.tierra(V(v.f.x + Math.random() * 0.4 - 0.2, 0.2, v.f.z), hacia(p.f)); } s.pal = p.pal;
    if (p.b && !s.b && s.lista && v.phase === "play") { audio.efecto("mia", k); g.cara("happy", 1); if (own) { navigator.vibrate?.([20, 30, 20]); pop(V(g.root.position.x, 1.4, g.root.position.z), T("¡Tu bomba!", "Your bomb!"), 5); } } s.b = p.b;
    if (p.k && p.k.a !== s.k) { if (s.lista && !tarde(p.k.a)) { const at = V(p.k.x0, 0.75, p.k.z0); if (p.k.bomba) { if (own) { shake = Math.max(shake, 1.2); navigator.vibrate?.(220); } if (s.co > p.co && (own || me() < 0)) pop(at, `−${Math.round(s.co - p.co)}`, 3, !own); } else { mundo.dibujo("pega", at, { de: 0.5, a: 1.7, vida: 0.24, detras: false }); audio.efecto("golpe", own || p.k.by === me() || me() < 0 ? 1 : 0.4); if (own || p.k.by === me()) { shake = Math.max(shake, own ? 0.9 : 0.45); navigator.vibrate?.(own ? [80, 40, 120] : 40); } brillos(at, 10, ["#ffffff", "#ffe04a"], { up: 3.5, spread: 3, size: 0.3, life: 0.5 }); } audio.efecto("vuela", k); g.cara("ouch", 0.9); g.lado = Math.random() < 0.5 ? -1 : 1; } s.k = p.k.a; s.cayo = false; } s.co = p.co;
    if (p.n > (s.n ?? 0)) { if (s.lista) { fichas[i].classList.remove("mas"); void fichas[i].offsetWidth; fichas[i].classList.add("mas"); } } s.n = p.n; const num = String(p.n); if (fichas[i].children[1].textContent !== num) fichas[i].children[1].textContent = num; fichas[i].classList.toggle("out", !vivo(p)); s.lista = true;
  });
}

// ---------- Bombas que van volando ----------
const tiros = new Map();
function nuevoTiro(b) {
  const g = crearBomba(mundo), mat = (o) => new THREE.MeshBasicMaterial({ color: "#ff3b2a", transparent: true, opacity: o, depthWrite: false }), aro = new THREE.Mesh(new THREE.RingGeometry(REGLAS.BOOM - 0.09, REGLAS.BOOM, 64).rotateX(-Math.PI / 2), mat(0.95)), piso = new THREE.Mesh(new THREE.CircleGeometry(REGLAS.BOOM, 48).rotateX(-Math.PI / 2), mat(0.2));
  g.scale.setScalar(1.2); aro.position.set(b.x, 0.034, b.z); piso.position.set(b.x, 0.026, b.z); aro.renderOrder = piso.renderOrder = 2; scene.add(g, aro, piso); return { b, g, aro, piso };
}
function quitaTiro(id) { const o = tiros.get(id); scene.remove(o.g, o.aro, o.piso); for (const m of [o.aro, o.piso]) { m.geometry.dispose(); m.material.dispose(); } tiros.delete(id); }
function sinBombas() { for (const id of [...tiros.keys()]) quitaTiro(id); mundo?.bombas([]); for (const g of guys) { g.bomba.visible = false; g.visto.b = 0; } }
/** Vuela, cae en su círculo rojo (el mismo de las reglas) y estalla a su hora. */
function bombea(t, ms) {
  for (const [id, { b, g, aro, piso }] of [...tiros]) {
    const u = clamp((t - b.a) / (REGLAS.MECHA * 0.62)), queda = clamp((b.u - t) / REGLAS.MECHA); g.position.set(mix(b.x0, b.x, u), mix(1.5, 0.36, u) + Math.sin(Math.PI * u) * 2.4 + (u >= 1 ? Math.abs(Math.sin(ms / 70)) * 0.05 : 0), mix(b.z0, b.z, u)); g.rotation.set(u < 1 ? u * 9 : 0.1, 0.3, u < 1 ? 0 : Math.sin(ms / 40) * 0.12); g.userData.arde(ms / 1000); g.scale.setScalar(1.2 + (1 - queda) * 0.35);
    aro.material.opacity = 0.7 + Math.sin(ms / 45) * 0.3; piso.scale.setScalar(Math.max(0.05, 1 - queda)); if (t < b.u) continue; quitaTiro(id); if (t - b.u > 900) continue;
    const at = V(b.x, 0.6, b.z), cerca = me() < 0 ? 1 : clamp(1.4 - Math.hypot(guys[me()].root.position.x - b.x, guys[me()].root.position.z - b.z) / 10, 0.25); mundo.dibujo("boom", at, { de: 1, a: 4.4, vida: 0.36, detras: false }); mundo.dibujo("aro", at, { de: 0.8, a: 5.6, vida: 0.4, color: "#ffd98a", detras: false }); mundo.humo(V(b.x, 0.4, b.z), 10, { size: 1.15, color: "hollin", up: 1.7, spread: 2.6, vida: 0.8 }); mundo.humo(V(b.x, 0.2, b.z), 6, { size: 0.9, up: 1.4, spread: 3, vida: 0.6 }); mundo.onda(V(b.x, 0, b.z), { y: 0.05, r: REGLAS.BOOM, color: "#ffb24a", vida: 0.45 }); brillos(at, 14, ["#ffd23a", "#ff7a2a", "#ffffff"], { up: 5, spread: 5, size: 0.34, life: 0.6 }); audio.efecto("bomba", cerca); shake = Math.max(shake, cerca * 1.1); if (mundo.cofre.visible && Math.hypot(mundo.cofre.position.x - b.x, mundo.cofre.position.z - b.z) < 2) mundo.cofre.userData.brinca = 1;
  }
}
/** Las barras: qué tanto lleva cada quien. Doradas; se ponen rojas un momento cuando una bomba les quita. Quien va ganando lleva corona. */
function barras(v, t) {
  const va = Boolean(v?.f) && v.phase === "play" && !ended && !sacri.activo(), n = va ? v.players.map((p, i) => (vivo(p) ? (i === me() && yo ? yo : p).co : -1)) : [], max = Math.max(0, ...n);
  tags.forEach((g, i) => { const em = g.firstChild, on = va && n[i] >= 0; em.hidden = !on; if (!on) return; const s = em.style, w = n[i].toFixed(1); if (em.dataset.k !== w) { if (Number(w) < Number(em.dataset.k)) em.roja = t + 700; em.dataset.k = w; s.setProperty("--w", `${w}%`); } em.classList.toggle("baja", t < (em.roja ?? 0)); em.classList.toggle("gana", n[i] > 0 && n[i] === max); });
}

const hacia = REGLAS.hacia;

// ---------- Yo, adelantado: lo que mandé y la sala todavía no contesta ----------
function aplica(v, p, m) {
  REGLAS.camina(v, p, m.d, m.t); if (m.e) REGLAS.escarba(v, p, m.t);
  if (m.g && REGLAS.puedePegar(p, m.t)) { const o = REGLAS.donde(p, m.t, v.r, v.f), who = REGLAS.alcance(v, me(), m.t); p.x = o.x; p.z = o.z; p.e = null; p.g = m.t; p.t = m.t + REGLAS.AMAGO; p.w = { a: m.t, v: who }; if (who >= 0) { const q = REGLAS.donde(v.players[who], m.t, v.r, v.f); p.f = REGLAS.rumbo(q.x - o.x, q.z - o.z); } }
  if (m.b) REGLAS.avienta(v, me(), m.t);
}
function adelanta() {
  const v = vista(), i = me(); if (!v || i < 0 || !v.players[i]) return void (yo = null); const t = now(), p = structuredClone(v.players[i]); qn = Math.max(qn, p.q); pend = pend.filter((m) => m.q > p.q && t - m.t < 1600); yo = p;
  if (v.phase === "play" && vivo(p) && pend.length) { const w = { ...v, tiros: [], players: v.players.map((o, k) => (k === i ? p : o)) }; for (const m of pend) aplica(w, p, m); }
}
let palanca = -1, cavando = false, cavaYa = 0, pegaYa = 0, tiraYa = 0, mandado = 0;
function manda(extra) {
  const m = { q: ++qn, t: Math.round(reloj(vista(), now())), d: palanca, ...extra }; mandado = performance.now(); if (ensayo && !playing()) { REGLAS.move(ensayo, me(), m, m.t); adelanta(); novedades(ensayo); return; }
  pend.push(m); sala.jugada(m); adelanta();
}
/** En cada cuadro: manda lo que cambió. Mantener «Escarbar» sigue escarbando. */
function juega(v, t) {
  if (!yo || me() < 0 || HASH.has("ver") || HASH.has("solo") || v.phase !== "play" || paused() || t < v.wait || !vivo(yo) || ended) { cavaYa = pegaYa = tiraYa = 0; return; }
  const ms = performance.now();
  if (tiraYa) { if (REGLAS.puedeTirar(yo, t)) { tiraYa = 0; audio.efecto("abanica"); return manda({ b: 1 }); } if (ms - tiraYa > 260) tiraYa = 0; }
  if (pegaYa) { if (REGLAS.puedePegar(yo, t)) { pegaYa = 0; audio.efecto("abanica"); return manda({ g: 1 }); } if (ms - pegaYa > 260) pegaYa = 0; }
  if (cavando || (cavaYa && ms - cavaYa < 320)) {
    const seguido = yo.e && !yo.otra && yo.e.c && yo.e.u - t < 240 && t < yo.e.u; // en el cofre, de corrido
    if (seguido) { cavaYa = 0; return manda({ e: 1 }); }
    if (t >= yo.t && !yo.e) { if (REGLAS.blanco(v, yo, REGLAS.donde(yo, t, v.r, v.f))) { cavaYa = 0; return manda({ e: 1 }); } if (cavaYa) { cavaYa = 0; audio.efecto("no"); } }
  }
  rumbea(); if (palanca !== yo.d && ms - mandado > (palanca < 0 ? 25 : 70)) manda({});
}
/** Mientras espera a los demás: una isla de práctica solo en este teléfono. */
function practica() {
  if (me() < 0 || HASH.has("bucle")) return; ensayo = REGLAS.create(room.seats.length, (Math.random() * 2 ** 32) >>> 0, now(), { level: room.level ?? 2, cartas: 1 }); REGLAS.advance(ensayo, now()); ensayo.practica = true; ensayo.oc = ensayo.oc.filter((o) => o.k === 5); olvida(); adelanta(); novedades(ensayo);
}

// ---------- Controles ----------
const deDedo = new Map(), teclas = new Set(); let tactil = matchMedia("(pointer: coarse)").matches;
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 18)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() { const va = me() >= 0 && !MIRA && !ended && !HASH.has("ver"); $("pad").hidden = !va; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr · <kbd>Espacio</kbd> escarbar · <kbd>J</kbd> golpear · <kbd>K</kbd> bomba", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run · <kbd>Space</kbd> dig · <kbd>J</kbd> hit · <kbd>K</kbd> bomb") + ayudaRaton(T, "escarba, el derecho golpea", "digs, right-click hits"); if (va && !palo.puesta) palo.reposo(); }
/** Hacia dónde apunta el dedo o las teclas, visto desde la cámara. */
function rumbea() {
  if (palo.puesta) { palanca = Math.hypot(palo.dx, palo.dy) < 9 ? -1 : REGLAS.rumbo(...atras.mundo(palo.dx, palo.dy)); return; }
  const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0), x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"), y = h("KeyS", "ArrowDown") - h("KeyW", "ArrowUp"); palanca = x || y ? REGLAS.rumbo(...atras.mundo(x, y)) : -1;
}
const aprieta = (id, on) => { $(id).classList.toggle("on", on); if (id === "cava") { cavando = on; if (on) cavaYa = performance.now(); } else if (on) { if (id === "tira") tiraYa = performance.now(); else pegaYa = performance.now(); } };
/** La tuya va atrás y arriba de ti: se explora la isla y el mapita gira contigo (motor/atras.js). */
const atras = crearAtras({ camera, sirve: () => me() >= 0 && !ended && !$("pad").hidden, golpe: (on) => aprieta("cava", on), otro: (on) => aprieta("pega", on) });
addEventListener("pointerdown", (e) => {
  if (atras.atrapado()) return; if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); }
  window.focus(); if (e.isPrimary) { sinDedos(); palo.suelta(); } const b = e.target.closest?.("#cava,#pega,#tira"); if (!b) return void (atras.abajo(e) || palo.abajo(e)); if (me() < 0 || ended) return; deDedo.set(e.pointerId, b.id); aprieta(b.id, true);
}, { passive: false });
/** Ya no hay dedos en la pantalla: ningún botón puede seguir apretado. */
function sinDedos() { for (const id of deDedo.values()) aprieta(id, false); deDedo.clear(); atras.sinDedos(); }
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { const id = deDedo.get(e.pointerId); if (id) { deDedo.delete(e.pointerId); aprieta(id, false); } });
const ACCION = { Space: "cava", KeyE: "cava", KeyJ: "pega", Enter: "pega", ShiftLeft: "pega", KeyK: "tira", KeyB: "tira" };
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey) return; const a = ACCION[e.code], m = /^(Key[WASD]|Arrow)/.test(e.code); if (!a && !m) return; if (e.target.closest?.("#sonidos,#sacri,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (a) aprieta(a, true); else { teclas.add(e.code); rumbea(); } });
addEventListener("keyup", (e) => { const a = ACCION[e.code]; if (a) aprieta(a, false); if (teclas.delete(e.code)) rumbea(); });
const suelta = () => { teclas.clear(); sinDedos(); palo.suelta(); aprieta("cava", false); pegaYa = cavaYa = tiraYa = 0; rumbea(); };
addEventListener("blur", () => { teclas.clear(); if (!deDedo.size) aprieta("cava", false); rumbea(); }); document.addEventListener("visibilitychange", () => document.hidden && suelta()); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La gente ----------
const pose = new THREE.Object3D(), corre = (a, b, k) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * k; };
/** La pala en la espalda, clavando, o de abanico. Regresa si las manos la agarran. */
function pala(g, modo, u, dt) {
  const p = pose; p.position.set(0, 0, 0); p.rotation.set(0, 0, 0); let agarra = 0, rapido = 26;
  if (modo === "cava") { // sube, clava, hace palanca y avienta la arena para atrás
    const alza = suave(u / 0.24) * (1 - suave((u - 0.24) / 0.1)), hondo = suave((u - 0.24) / 0.1) * (1 - suave((u - 0.6) / 0.16)), tira = suave((u - 0.5) / 0.22) * (1 - suave((u - 0.86) / 0.14)); p.position.set(0.08, 1.02 + alza * 0.42 - hondo * 0.2 + tira * 0.22, 0.62 + hondo * 0.12 - tira * 0.1); p.rotation.x = -0.42 - alza * 0.16 + hondo * 0.2 - tira * 1.15; agarra = 1; rapido = 60;
    turn(g, "spine", X, 0.1 + hondo * 0.42 - alza * 0.16 - tira * 0.12); turn(g, "head", X, hondo * 0.16);
  } else if (modo === "pega") { const k = suave(u / 0.72), a = 1.9 - k * 3.7; p.position.set(Math.sin(a) * 0.62, 0.95, Math.cos(a) * 0.62); p.rotation.set(-Math.PI / 2, 0, 0); p.rotation.order = "YXZ"; p.rotation.y = a; agarra = 1; rapido = 70; turn(g, "spine", Y, a * 0.34); }
  else { p.rotation.order = "XYZ"; p.position.set(0.04, 0.98, -0.5); p.rotation.set(0.08, 0, 0.72); }
  const k = Math.min(1, dt * rapido); g.pala.position.lerp(p.position, k); g.pala.quaternion.slerp(p.quaternion, k); p.rotation.order = "XYZ"; g.manos += (agarra - g.manos) * Math.min(1, dt * 24);
  if (g.manos > 0.5) { g.root.updateWorldMatrix(true, true); for (const [lado, y] of [["R", 0.34], ["L", -0.3]]) { a3.set(0, y, 0); g.pala.localToWorld(a3); apunta(g, `upper${lado}`, `fore${lado}`, a3); apunta(g, `fore${lado}`, `hand${lado}`, a3); } }
}
const ESTRELLAS = [];
/** Alguien se sacrifica (dueño 2026-12-27: «no se entiende qué pasó»): en vez de perseguirlos por la isla, todos aparecen juntos y de frente en el centro: quien
 *  se enciende adelante, los demás en fila atrás. El juego está quieto; al acabar, cada quien sigue donde iba. */
let junta = null;
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.escena(null); for (const g of guys) g.lejos = true; view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (vivo(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; for (const o of tiros.values()) o.g.visible = o.aro.visible = o.piso.visible = false; for (const e of ESTRELLAS) e.visible = false; }
  mundo.escena(RUEDO); rivales.concat(s.a).forEach((i) => {
    const g = guys[i], n = rivales.indexOf(i); g.pala.visible = g.carne.visible = g.bomba.visible = false; if (nueva) { g.root.position.set(n < 0 ? 0 : (n - (rivales.length - 1) / 2) * 1.75, 0, n < 0 ? 3.5 : 0); g.root.rotation.set(0, 0, 0); }
    if (i !== s.a && i !== s.b) { const pum = sacri.ido(s.a); g.anima(pum ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.update(dt); }
  });
}
const RUEDO = 5.4, corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function mueve(dt, t, ms) {
  const v = vista(); if (!v) return guys.forEach((g, i) => { const a = Math.PI / 2 + ((i + 0.5) / guys.length) * TAU; g.root.position.set(Math.cos(a) * isla * 0.6, 0, Math.sin(a) * isla * 0.6); g.root.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)); g.anima("idle"); g.update(dt); pala(g, "", 0, dt); });
  let mareos = 0;
  guys.forEach((g, i) => {
    const own = i === me() && yo && !HASH.has("ver"), p = own ? yo : v.players[i], at = REGLAS.donde(p, t, v.r, v.f), pos = g.root.position, festeja = v.phase === "gana" || ended;
    g.bomba.visible = p.b > 0 && v.phase === "play" && vivo(p); if (g.bomba.visible) { g.bomba.position.y = 2.42 + Math.abs(Math.sin(ms / 160)) * 0.04; g.bomba.userData.arde(ms / 1000 + i); }
    if (!vivo(p) && v.sac && (i === v.sac.a || i === v.sac.b)) { g.root.visible = false; g.pala.visible = false; return; }
    if (ended) { acomoda(pos, foto(i, v), lugar(v), dt); if (i !== (room.places ?? R.places(v))[0].seat) { g.anima("stand"); g.cara("cry"); } g.root.rotation.set(0, corre(g.root.rotation.y, view?.yaw ?? 0, Math.min(1, dt * 6)), 0); pos.y = 0; g.update(dt); g.pala.visible = false; return; }
    g.pala.visible = true; if (g.carne.visible) { if (ms > g.come) g.carne.visible = false; else { g.carne.position.set(0, 2.55 + Math.sin(ms / 120) * 0.05, 0); g.carne.rotation.y = ms / 300; } }
    // Volando, mareado o en el agua
    if (p.k && t < p.k.u) {
      const w = volar(g, p.k, t, dt, REGLAS.VUELO), u = w.e; g.giro = Math.atan2(p.k.x0 - p.k.x1, p.k.z0 - p.k.z1); g.lejos = false;
      if (u < 1) { pos.y = Math.sin(Math.PI * clamp(u)) * 1.7 - (p.k.agua ? clamp(u) ** 3 * 0.6 : 0); g.root.rotation.set(0, g.giro, 0); g.root.rotateX(-u * (p.k.agua ? 11 : 6.283)); g.anima("panic"); g.update(dt); pala(g, "", 0, dt); if (ms > g.puff && !calm) { g.puff = ms + 45; mundo.humo(pos.clone().setY(pos.y + 0.5), 1, { size: 0.5, color: p.k.bomba ? "hollin" : "humo", up: 0.2, spread: 0.2, vida: 0.5, cerca: 0.1 }); } return; }
      if (!g.visto.cayo) { g.visto.cayo = true; if (p.k.agua) { mundo.chapuzon(V(p.k.x1, -0.32, p.k.z1)); audio.efecto("splash", own || me() < 0 ? 1 : 0.4); } else { mundo.humo(V(at.x, 0.1, at.z), 5, { size: 0.7, up: 0.7, spread: 1.4, vida: 0.45 }); if (own) shake = Math.max(shake, 0.4); } }
      const falta = p.k.u - t; g.root.rotation.set(0, corre(g.root.rotation.y, 0.3, Math.min(1, dt * 8)), 0);
      if (p.k.agua && falta < 420) { const k = 1 - falta / 420; pos.set(mix(w.x, p.x, k), Math.sin(Math.PI * k) * 1.1 - 0.5 * (1 - k), mix(w.z, p.z, k)); g.anima("fly"); g.cara("happy"); }
      else if (p.k.agua) { pos.y = -0.66 + Math.sin(ms / 300 + i) * 0.06; g.anima("sit"); g.cara("cry"); if (ms > g.puff) { g.puff = ms + 600; mundo.onda(V(at.x, 0, at.z), { r: 1, vida: 0.9 }); } }
      else { pos.y = 0; g.anima("sit"); g.cara("stars"); if (mareos < 12) for (let k = 0; k < 3; k++) estrella(mareos++, pos, ms / 260 + (k * TAU) / 3); }
      g.update(dt); pala(g, "", 0, dt); return;
    }
    // Camina
    g.vuelo = null; const camina = v.phase === "play" && p.d >= 0 && t > p.t && !paused(); if (g.lejos || (!festeja && Math.hypot(at.x - pos.x, at.z - pos.z) > 7)) { pos.set(at.x, 0, at.z); g.lejos = false; g.giro = Math.atan2(hacia(p.f).x, hacia(p.f).z); g.root.rotation.set(0, g.giro, 0); }
    if (!festeja || v.g.by < 0) acercar(pos, at, dt, own ? 30 : 15, REGLAS.VEL * (1 + REGLAS.RAPIDO)); pos.y = pos.y > 0.02 ? pos.y * Math.exp(-dt * 14) : 0; const h = hacia(p.f); let cara = Math.atan2(h.x, h.z);
    const dig = p.e && t < p.e.u, pega = p.w && t >= p.w.a && t - p.w.a < 430 && !dig; if (dig) cara = Math.atan2(p.e.x - pos.x, p.e.z - pos.z);
    if (festeja && v.g.by >= 0) { acomoda(pos, foto(i, v), v.g, dt); }
    if (festeja) { if (festejo?.i === i) return gano(g, i, v, t, dt, ms); g.anima(festejo?.i >= 0 ? "stand" : "chin"); g.cara(festejo?.i >= 0 ? "cry" : "ouch"); cara = v.g.by >= 0 ? (view?.yaw ?? 0) + (a3.copy(guys[v.g.by].root.position).sub(pos).x > 0 ? 0.5 : -0.5) : Math.atan2(v.g.x - pos.x, v.g.z - pos.z); }
    else if (camina) { g.anima("run"); g.cara(p.c > t ? "happy" : "open"); if (ms > g.puff) { g.puff = ms + (p.c > t ? 90 : 190); mundo.humo(V(pos.x - h.x * 0.25, 0.05, pos.z - h.z * 0.25), 1, { size: p.c > t ? 0.42 : 0.26, up: 0.4, spread: 0.3, vida: 0.32, cerca: 0.06, alpha: 0.8 }); if (p.c > t) brillos(V(pos.x, 0.5, pos.z), 1, ["#ffd23a", "#ff8a4a"], { up: 1.2, spread: 0.6, size: 0.2, life: 0.4 }); } }
    else { g.anima("idle"); if (dig) g.cara("cat", 0.2); }
    g.giro = corre(g.giro, cara, Math.min(1, dt * (dig || pega ? 26 : 16))); g.root.rotation.set(camina ? 0.1 : 0, g.giro, 0, "YXZ"); g.update(dt);
    if (dig) { const u = clamp((t - p.e.a) / (p.e.u - p.e.a)); pala(g, "cava", u, dt); if (g.visto.e !== p.e.a && u > 0.3) { g.visto.e = p.e.a; const lados = { x: p.e.x - pos.x, z: p.e.z - pos.z }, l = Math.hypot(lados.x, lados.z) || 1; mundo.tierra(V(p.e.x, 0, p.e.z), { x: lados.x / l, z: lados.z / l }); audio.efecto("pala", own || me() < 0 ? 1 : 0.3); } }
    else if (pega) { const u = (t - p.w.a) / 430; pala(g, "pega", u, dt); if (g.visto.w !== p.w.a) { g.visto.w = p.w.a; if (!own) audio.efecto("abanica", 0.4); mundo.dibujo("aro", V(pos.x + h.x * 0.5, 0.6, pos.z + h.z * 0.5), { de: 0.9, a: 1.9, vida: 0.22, alpha: 0.7, detras: false }); } }
    else pala(g, "", 0, dt);
  });
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}
function estrella(k, pos, a) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.scale.setScalar(0.24); s.renderOrder = 10; scene.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.52, pos.y + 1.36 + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.34); }
/** Dónde fue lo último: donde se ganó la carta o, si un sacrificio acabó la partida, donde iban (el cofre o el centro). */
const lugar = (v) => v.g ?? v.f ?? { x: 0, z: 0 };
const yawDe = (g) => Math.atan2(g.x, g.z + isla + 9.4);
/** La foto: el cofre en medio, quien la sacó a un lado y los demás en fila; nadie encima ni atrás del cofre (la tapa se abre para allá). */
function foto(i, v) {
  const g = lugar(v), yaw = yawDe(g), solos = ended && !mundo.cofre.visible, fx = Math.sin(yaw), fz = Math.cos(yaw), won = ended ? (room.places ?? R.places(room.view))[0].seat : v.g.by, n = i === won ? 0 : 1 + v.players.slice(0, i).filter((p, k) => k !== won && (p.in || ended)).length, [side, back] = (solos ? [[0, -0.12], [-1.2, 0.2], [1.2, 0.2], [-2.3, 0.46]] : [[1.08, -0.12], [-1.12, 0.1], [2.14, 0.4], [-2.16, 0.46]])[n];
  return a3.set(g.x + fz * side - fx * back, 0, g.z - fx * side - fz * back);
}
/** Camina a su lugar de la foto dándole la vuelta al cofre, nunca a través de él. */
function acomoda(pos, q, g, dt) {
  const e = 1 - Math.exp(-dt * 6.5), x = pos.x - g.x, z = pos.z - g.z, l = Math.hypot(x, z), a = l < 0.05 ? Math.atan2(q.z - g.z, q.x - g.x) : Math.atan2(z, x), a1 = corre(a, Math.atan2(q.z - g.z, q.x - g.x), e), l1 = Math.max(Math.min(REGLAS.SOLIDO, l + dt * 5), l + (Math.hypot(q.x - g.x, q.z - g.z) - l) * e);
  pos.x = g.x + Math.cos(a1) * l1; pos.z = g.z + Math.sin(a1) * l1;
}
/** Quien la sacó: el cofre se abre, la carta sube y la levanta con las dos manos. */
function gano(g, i, v, t, dt, ms) {
  const e = (t - v.g.at) / 1000, pos = g.root.position, yaw = view?.yaw ?? 0; g.giro = corre(g.giro, yaw, Math.min(1, dt * 7)); g.root.rotation.set(0, g.giro, 0); const alto = suave((e - 0.55) / 0.35); pos.y = Math.abs(Math.sin(e * 5.2)) * 0.13 * alto; g.anima("stand"); g.cara("happy"); g.pala.visible = false; g.update(dt); turn(g, "upperL", Z, 1.45 * alto); turn(g, "upperR", Z, -1.45 * alto); turn(g, "foreL", Z, 0.75 * alto); turn(g, "foreR", Z, -0.75 * alto); turn(g, "head", X, -0.2 * alto);
  const c = mundo.carta, u = suave((e - 0.35) / 0.55); c.visible = e > 0.3; a1.set(v.g.x, 0.5, v.g.z); a2.set(pos.x, pos.y + 1.86, pos.z); c.position.lerpVectors(a1, a2, u); c.position.y += Math.sin(Math.PI * u) * 1.1; c.rotation.set(0, yaw + (1 - u) * 9 + Math.sin(ms / 420) * 0.22, 0); c.scale.setScalar(0.35 + u * 0.75);
  if (!festejo.ya && e > 0.9) { festejo.ya = 1; mundo.repica(); audio.efecto("campana"); audio.efecto("gana"); for (let k = 0; k < 4; k++) setTimeout(() => brillos(V(pos.x, 1.9, pos.z), 26, CONFETI, { up: 5, spread: 3, size: 0.36, life: 1.4 }), k * 380); }
}

// ---------- Cada cuadro ----------
let view = null, last = performance.now(), mapaAt = 0; const cam = V(), mira = V();
const ancho = () => innerWidth >= innerHeight;
/** El cofre en medio y todos adentro del cuadro: con tres hay uno más del lado de quien ganó. */
const retrato = (g, y, h, tilt, e) => { const yaw = yawDe(g), n = guys.length, d = n === 3 ? 0.45 : 0; return { x: g.x + Math.cos(yaw) * d, y, z: g.z - Math.sin(yaw) * d, w: n > 3 ? 5.3 : n > 2 ? 4.3 : 3.6, h, yaw, tilt, dist: 11, e }; };
/** De dónde se ve: la llegada por las ruinas, atrás de ti (o de todos, en OBS) y de cerca a quien la sacó. */
function toma(v, t) {
  const wide = ancho(), k = suave((innerWidth / innerHeight - 0.62) / 0.95);
  if (ended) return retrato(lugar(v), 1.1, 3.1, 0.13, 4);
  const f0 = sacri.foco(); if (f0) { // alguien se sacrifica: se ve completo, pase donde pase en la isla
    return f0.de === "a" ? { x: 0, y: 1.1, z: 2.8, w: 4.3, h: 4.2, yaw: 0, tilt: 0.36, dist: 12, e: 7 } : f0.de === "todos" ? { x: 0, y: 0.9, z: 1.3, w: 5.2, h: 4.9, yaw: 0, tilt: 0.44, dist: 14, e: 9 } : { x: 0, y: 2, z: 0, w: 5.2, h: 5, yaw: 0, tilt: 0.16, dist: 14, e: 7 };
  }
  if (v?.phase === "gana") return retrato(v.g, v.g.by >= 0 ? 1.3 : 0.6, 3.7, 0.12, 3.6);
  if (v?.phase === "intro") { // de la campana de Shandora a Robin en su Poneglyph, y luego a la arena
    const e = (t - v.at) / 1000; if (e < 1.7) return { x: 0, y: 4.2 - e * 0.5, z: -isla - 9.4, w: 11 - e * 0.8, h: 8.4 - e * 0.5, yaw: 0.34 - e * 0.13, tilt: 0.1 + e * 0.02, dist: 24, e: 9 };
    if (e < 3.7) { const p = mundo.trono; return { x: p.x + 0.1, y: 1.75, z: p.z, w: 3.5 - (e - 1.7) * 0.2, h: 3.6 - (e - 1.7) * 0.2, yaw: -0.5 + (e - 1.7) * 0.09, tilt: 0.14, dist: 13, e: e < 1.76 ? 99 : 9 }; }
  }
  const listos = v?.phase === "listos" || (v?.phase === "intro" && t - v.at < REGLAS.INTRO - 1100);
  if (me() < 0 && v && !listos) { const a = isla * 1.72 + 3; return aTodos({ x: 0, y: 0.5, z: 0, w: a, h: isla * 1.72 * 0.78 + 3.2, yaw: 0, tilt: 0.92, dist: 34, e: 2.4 }, guys.flatMap((g, i) => (vivo(v.players[i]) ? [g.root.position] : [])).concat(v.f ? { x: v.f.x, z: v.f.z } : []), { min: v.f ? 0.55 : 0.72 }); } // en el stream: todos adentro, buscando o en la batalla
  if (me() < 0 || listos || !v || !vivo(v.players[me()])) { // a todos (o la isla entera)
    let x0 = 99, x1 = -99, z0 = 99, z1 = -99; if (v && !listos) guys.forEach((g, i) => { const p = v.players[i]; if (!vivo(p)) return; const q = g.root.position; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }); else { x0 = z0 = -isla * 0.86; x1 = z1 = isla * 0.86; }
    if (v?.f && !listos) { // la batalla: el cofre y quienes andan cerca
      x0 = x1 = v.f.x; z0 = z1 = v.f.z; guys.forEach((g, i) => { const q = g.root.position; if (vivo(v.players[i]) && Math.hypot(q.x - v.f.x, q.z - v.f.z) < 8.5) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); } });
      x0 = Math.min(x0, v.f.x); x1 = Math.max(x1, v.f.x); z0 = Math.min(z0, v.f.z); z1 = Math.max(z1, v.f.z); } return { x: (x0 + x1) / 2, y: 0.5, z: (z0 + z1) / 2, w: Math.max(8, x1 - x0 + 3), h: Math.max(5.4, (z1 - z0) * 0.78 + 3.2), yaw: 0, tilt: 0.92, dist: 26, e: 2.4 };
  }
  const p = guys[me()].root.position, h = yo && yo.d >= 0 ? hacia(yo.d) : null, alta = !wide, tel = wide && innerHeight < 480;
  return { atras: { x: p.x, y: 0, z: p.z, nace: Math.hypot(p.x, p.z) > 0.5 ? Math.atan2(-p.z, -p.x) : -Math.PI / 2, corre: h ? Math.atan2(h.z, h.x) : null, L: alta ? 9.4 : tel ? 7.2 : 8.6, inclina: alta ? 0.66 : 0.58, mira: 0.12, fov: alta ? 64 : 56 } };
}
function frameCamera(dt, v, t) {
  if (MIRA && !ended) agranda(guys, SIZE, 1.5, v?.phase === "play" && !sacri.activo(), dt);
  const W = innerWidth, H = innerHeight, wide = ancho(), shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), cerca = ended || v?.phase === "gana" || v?.phase === "intro", pad = !wide && !cerca && shown($("pad"));
  const esp = shown($("espera")), free = { top: esp ? (wide ? 8 : esp.bottom + 6) : ended ? 20 : wide ? 8 : 104, bottom: pnl && !wide ? H - pnl.top + 30 : pad ? 110 : wide ? 8 : 30, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 }, g = toma(v, t); if (g.atras) { shake = Math.max(0, shake - dt * 3); stage.mide(); atras.pon(dt, { ...g.atras, tiembla: shake * shake * 0.14 }); mundo.despeja(atras.centro, camera.position); view = null; return void etiquetas(v, W, H); } atras.fuera(); if (ended || MIRA) atras.suelta(); const goal = { ...g, ...free }; delete goal.e; if (!view) view = { ...goal }; const e = 1 - Math.exp(-(calm ? Math.max(20, g.e) : g.e) * dt);
  for (const key in goal) view[key] = key === "yaw" ? corre(view.yaw, goal.yaw, e) : view[key] + (goal[key] - view[key]) * e;
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : shake * shake * 0.16, ms = performance.now(); mira.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at: mira, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(view.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, view.y + Math.sin(view.tilt) * view.dist, view.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(mira); camera.updateMatrixWorld(); mundo.despeja(cerca && (v?.phase !== "intro" || (t - v.at > 1650 && t - v.at < 3700)) || /* con Robin, acostado, se atravesaba una palmera */ (sacri.foco()?.de ?? "todos") !== "todos" ? mira : null, camera.position); etiquetas(v, W, H);
}
/** Hasta dónde bajan los letreros de arriba en ese pedazo de la pantalla: ningún nombre se mete detrás de ellos. */
const LETREROS = ["marca", "say", "mapa", "mute", "sacri"].map((id) => () => document.getElementById(id));
const letreros = () => LETREROS.map((f) => f()).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width && b.top < innerHeight * 0.4);
const techo = (rects, x, w) => rects.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4);
/** Los nombres, siempre completos y sin encimarse. En las tomas de cine solo sale el de quien está en cuadro. */
function etiquetas(v, W, H) {
  const cine = v?.phase === "intro" && now() - v.at < 3900, puestos = [], arriba = cine || ended ? [] : letreros();
  tags.map((g, i) => {
    const w = guys[i], p = v?.players[i]; g.hidden = cine || !w.root.visible || Boolean(p && !vivo(p) && !p.in && v.sac && (i === v.sac.a || i === v.sac.b)); if (g.hidden) return null; const at = w.root.position, alto = v?.phase === "gana" && festejo?.i === i ? -0.02 : (p?.b && v.phase === "play" ? 2.02 : 1.52) * (w.tam ?? 1), [x, y] = project(cam.set(at.x, Math.max(0, at.y) + alto, at.z));
    if (ended) { const pies = Math.hypot(at.x - lugar(v).x, at.z - lugar(v).z) < 1.6, q = enPodio(g, x, pies ? project(cam.set(at.x, -0.04, at.z))[1] + 3 : y - g.offsetHeight); // junto al cofre, a los pies; los de las orillas, arriba: así no se enciman
      return q && { g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: true }; }
    const a = g.offsetWidth, pal = g.firstChild.hidden ? 0 : g.firstChild.offsetHeight + 6, h = g.offsetHeight + pal; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 60) { g.hidden = true; return null; } return { g, own: i === me(), x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: alto < 0 ? y + 4 : y - g.offsetHeight, w: pal ? Math.max(a, g.firstChild.offsetWidth) : a, h, pal };
  }).filter(Boolean).sort((a, b) => (a.own ? -1 : b.own ? 1 : b.y - a.y)).forEach((t) => {
    const choca = () => puestos.find((q) => Math.abs(q.x - t.x) < (q.w + t.w) / 2 + 4 && t.y < q.y + q.h + 3 && q.y < t.y + t.h + 3), tope = t.podio ? 0 : techo(arriba, t.x, t.w) + t.pal;
    if (!t.podio) { for (let n = 0; n < 5; n++) { const o = choca(); if (!o) break; t.y = o.y - t.h - 5; } if (t.y < tope) { t.y = tope; for (let n = 0; n < 5; n++) { const o = choca(); if (!o) break; t.y = o.y + o.h + 5; } } }
    puestos.push(t); t.g.style.setProperty("--at", `translate(${t.x}px,${t.y}px) translateX(-50%)`);
  });
}
/** El mapa: la isla completa, con las banderas y todos. */
function mapa(v, ms) {
  $("mapa").hidden = !v || ended || sacri.activo() || me() < 0 || v.phase !== "play" || Boolean(ensayo && !playing()); if ($("mapa").hidden || ms < mapaAt) return; mapaAt = ms + 70; $("mapa").style.transform = atras.lista ? `rotate(${-Math.PI / 2 - atras.yaw}rad)` : ""; const c = $("mapa"), x = c.getContext("2d"), S = c.width, m = S / 2, k = (m - 16) / v.r, P = (q) => [m + q.x * k, m + q.z * k]; x.clearRect(0, 0, S, S);
  const disco = (q, r, f, s, w = 5) => { x.beginPath(); x.arc(...P(q), r, 0, 7); x.fillStyle = f; x.fill(); if (s) { x.lineWidth = w; x.strokeStyle = s; x.stroke(); } };
  disco({ x: 0, z: 0 }, m - 5, "#f3d79c", "#7a4a26", 8); x.strokeStyle = "#7a4a2640"; x.lineWidth = 4; x.setLineDash([12, 12]); x.beginPath(); x.arc(m, m, m * 0.5, 0, 7); x.stroke(); x.setLineDash([]);
  if (v.zona && !v.f) disco(v.zona, v.zona.r * k, "#ff6fae40", "#ff4f9c", 6); for (const h of v.hoyos) if (h.k !== 4) disco(h, h.k === 3 ? 13 : 10, h.k < 0 || borrada(v, h) ? "#a87a48" : PISTA[h.k], h.k < 0 ? null : "#ffffff", 3);
  for (const q of v.cosas) { const [a, b] = P(q); x.fillStyle = "#ffb13a"; x.beginPath(); x.arc(a + 6, b - 8, 5, 0, 7); x.fill(); disco(q, 9, "#241f36", "#ffffff", 3); }
  if (v.f) { const [a, b] = P(v.f), r = 20 + Math.sin(ms / 130) * 5; x.fillStyle = "#ffb400"; x.strokeStyle = "#3a1c03"; x.lineWidth = 6; x.beginPath(); for (let i = 0; i < 10; i++) { const q = -Math.PI / 2 + (i * Math.PI) / 5, z = i % 2 ? r * 0.46 : r; x.lineTo(a + Math.cos(q) * z, b + Math.sin(q) * z); } x.closePath(); x.stroke(); x.fill(); }
  guys.forEach((g, i) => { if (vivo(v.players[i]) && i !== me()) disco(g.root.position, 14, hex(i), "#ffffff", 4); }); if (guys[me()] && vivo(v.players[me()])) disco(guys[me()].root.position, 17, hex(me()), "#1a1020", 8);
}
const borrada = (v, h) => { const se = REGLAS.NIVEL[v.level].se; return se && h.k < 4 && now() - h.at > se; };
function script(v, t) {
  if (!v || ended) return; const own = v.players[me()], extra = meta(v); $("marca").hidden = false;
  if (ensayo && !playing()) return; if (paused()) { say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), extra); return; }
  if (v.phase === "intro" || v.phase === "listos") {
    const e = t - v.at, left = Math.ceil((v.until - t) / 1000); say(v.phase === "listos" ? T("Otra carta enterrada", "Another buried card") : e < 1700 ? T("La isla dorada", "The golden island") : e < 3700 ? T("Robin: «Hay una carta enterrada aquí»", "Robin: “There's a card buried here”") : T("Encuéntrala antes que los demás", "Find it before anyone else"), v.phase === "intro" && e < 3700 ? "" : extra);
    if (left !== countdown && left <= (v.phase === "intro" ? 2 : 3) && left > 0 && (v.phase !== "listos" || left < 3)) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left; return;
  }
  if (v.phase === "play") {
    const left = Math.ceil((v.wait - t) / 1000); if (left > 0 && left !== countdown) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left; 
    if (own && !vivo(own)) say(sacri.mirando() ?? T("Mirando…", "Watching…"), extra); else if (v.f) say(own ? T("¡Llena tu barra!", "Fill your bar!") : T("¡Batalla por el cofre!", "Battle for the chest!"), T("Solo las bombas te quitan barra", "Only bombs take your bar down")); else say(v.zona ? T("Está dentro del círculo", "It's inside the circle") : T("Busca la carta", "Find the card"), extra); return;
  }
  if (v.phase === "gana") say("");
}
/** Tu círculo, dónde caería la palada, a quién alcanzas y los botones. */
function guia(v, t, ms) {
  const va = v && me() >= 0 && yo && v.phase === "play" && !ended && !paused() && vivo(yo) && !HASH.has("ver"), libre = va && !(yo.k && t < yo.k.u), pos = guys[me()]?.root.position; mio.visible = Boolean(libre); if (libre) mio.position.set(pos.x, 0.028, pos.z);
  const at = libre && REGLAS.donde(yo, t, v.r, v.f), b = libre && !yo.e && REGLAS.blanco(v, yo, at); punteria.visible = Boolean(b && !b.cofre); punteria.material.color.set(b?.bomba ? "#ffb13a" : YO); alcanza.visible = Boolean(va && v.f); if (alcanza.visible) { alcanza.position.set(v.f.x, 0.027, v.f.z); alcanza.material.opacity = b?.cofre || yo.e?.c ? 0.95 : 0.4; } if (punteria.visible) { punteria.position.set(b.x + (pos.x - at.x), 0.03, b.z + (pos.z - at.z)); punteria.scale.setScalar(1 + Math.sin(ms / 160) * 0.06); }
  const listo = libre && REGLAS.puedePegar(yo, t), who = listo ? REGLAS.alcance(v, me(), t) : -1; objetivo.visible = who >= 0; if (who >= 0) { const q = guys[who].root.position; objetivo.position.set(q.x, 0.032, q.z); objetivo.scale.setScalar(1 + Math.sin(ms / 90) * 0.08); }
  const trae = Boolean(libre && yo.b), donde = trae && REGLAS.mira(v, me(), t); $("tira").hidden = !(va && yo.b); caera.visible = trae; if (trae) { caera.position.set(donde.x, 0.033, donde.z); $("tira").classList.toggle("ya", Boolean(v.f && donde.x === v.f.x && donde.z === v.f.z && v.players.some((p, i) => i !== me() && vivo(p) && Math.hypot(guys[i].root.position.x - donde.x, guys[i].root.position.z - donde.z) < REGLAS.BOOM))); }
  $("pega").classList.toggle("ya", who >= 0); $("pega").classList.toggle("no", !libre); $("pega").style.setProperty("--k", libre ? clamp((yo.g + REGLAS.ENFRIA - t) / REGLAS.ENFRIA) : 0); $("cava").classList.toggle("ya", Boolean(b && (b.cofre || b.bomba))); $("cava").classList.toggle("no", !libre || (!b && !yo.e));
  // El cofre está fuera de la pantalla: una flecha en la orilla
  const f = $("flecha"); if (!va || !v.f || v.phase !== "play") return void (f.hidden = true); const W = innerWidth, H = innerHeight, q = cam.set(v.f.x, 0.5, v.f.z).applyMatrix4(camera.matrixWorldInverse), [x, y] = q.z > -0.5 ? [q.x < 0 ? -50 : W + 50, H * 0.62] : project(cam.set(v.f.x, 0.5, v.f.z)), m = 46, abajo = ancho() ? m : 200; f.hidden = x > 10 && x < W - 10 && y > 60 && y < H - 30; if (!f.hidden) { f.style.setProperty("--x", `${clamp(x, m, W - m)}px`); f.style.setProperty("--y", `${clamp(y, 205, Math.max(210, H - abajo))}px`); const [px, py] = project(pos); f.style.setProperty("--a", `${Math.atan2(y - py, x - px)}rad`); }
}
function cosas(v, t, dt) {
  const c = mundo.cofre, u = c.userData; if (!v) return; if (v.f) mundo.haz.userData.fuerza.value = 1 - 0.68 * clamp((t - v.f.at - 1200) / 900); // en la batalla casi no se ve: tapaba a quien pasa detrás
  for (const o of mundo.hoyos) if (o.flag) o.flag.visible = v.phase !== "gana" && !(v.f && Math.hypot(o.h.x - v.f.x, o.h.z - v.f.z) < 2.2); $("pad").style.opacity = $("teclas").style.opacity = v.phase === "gana" ? 0 : 1; const se = REGLAS.NIVEL[v.level].se; if (se) for (const o of mundo.hoyos) if (o.flag && !o.borra && o.h.k < 4 && t - o.h.at > se) o.borra = 0.5;
  if (c.visible) { const abierto = v.phase === "gana" || ended, mas = Math.max(0, ...v.players.map((p) => p.co)), sube = abierto ? 0.08 : -0.42 + mas * 0.004; u.brinca = Math.max(0, (u.brinca ?? 0) - dt * 5); c.position.y += (sube - c.position.y) * Math.min(1, dt * 9); c.scale.set(1 + Math.sin(u.brinca * 9) * 0.05, 1 + Math.sin(u.brinca * 7) * 0.1 * u.brinca, 1); c.rotation.z = Math.sin(u.brinca * 14) * 0.08 * u.brinca; const abre = abierto ? -1.9 : -0.05 * u.brinca; mundo.tapa.rotation.x += (abre - mundo.tapa.rotation.x) * Math.min(1, dt * 12); if (abierto) c.rotation.y = corre(c.rotation.y, yawDe(lugar(v)), Math.min(1, dt * 8)); } // de frente a la cámara
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return; let v = vista(); const t = reloj(v, now());
  if (ensayo && !playing()) { const fase = v.phase; for (let i = 0; i < 9 && REGLAS.wakeAt(v) <= t; i++) REGLAS.advance(v, t); if (v.phase !== fase) { if (v.phase === "gana") { festejo = { i: v.g.by, at: v.g.at, ya: 0 }; mundo.haz.visible = false; audio.musica("busca"); } else { practica(); v = ensayo; } } else if (v.hoyos.length !== olvida.hoyos.size || v.players[me()].pal !== (guys[me()].visto.pal ?? 0) || v.players[me()].b !== (guys[me()].visto.b ?? 0) || v.players.some((p, i) => p.k && p.k.a !== guys[i].visto.k)) novedades(v); if (v.phase === "play") adelanta(); }
  if (v) juega(v, t); script(v, t); reune(room.pausedAt ? 0 : dt); if (!paused() || !v) mueve(dt, t, ms); frameCamera(dt, v, t); if (v) { cosas(v, t, dt); if (!paused()) bombea(t, ms); } barras(v, t); guia(v, t, ms); mapa(v, ms);
  robin.anima(ended || v?.phase === "gana" ? "cheer" : "sit"); robin.update(dt); mundo.mueve(paused() ? 0 : dt, ms, view ?? atras.centro); sacri.pinta(dt); stage.pintar(dt);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);

/** En este aparato, sin internet: las mismas reglas y tres que juegan solos. `espera=1` = la sala de espera; `lag=120` = como con internet. */
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : 0, level = Number(HASH.get("d")) || 2, names = ["@tu", "@roy", "@ana", "@beto"].map((x, i) => HASH.get("a")?.split(",")[i] || x), n = Number(HASH.get("n")) || 4, lag = Number(HASH.get("lag")) || 0, luego = (fn) => (lag ? setTimeout(fn, lag / 2) : fn());
  const m = { t: "s", me: own, level, status: "waiting", error: null, places: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: names.slice(0, n).map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats[n - 1].here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(n, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Date.now() + 300, { level, cartas: Number(HASH.get("c")) || 2, sac: sacDePrueba() }); if (location.hostname !== "www.oharatcg.com") globalThis.__s = s; const send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: JSON.parse(JSON.stringify(R.view(s))), places: R.places(s) }; luego(() => estado(x)); };
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || HASH.has("solo"))), entra = (i, d) => { if (!R.move(s, i, d, Date.now())) return; const bit = R.ligero(s, i, d); if (bit) { const c = JSON.parse(JSON.stringify(bit)); luego(() => pedacito(c)); } else send(); };
  sala = { jugada: (d) => luego(() => entra(own, d)), ahora: () => Date.now(), salir() {} };
  setInterval(() => {
    const t = Date.now(); if (room?.pausedAt) return; let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (sacri.prueba(R, s, t) || any) send();
    solos(s, t, entra);
  }, 16);
  send();
}
(async () => {
  try {
    progress(20); crew = null; const c = await cargar(stage.grad, AVATAR); progress(70); await document.fonts.load("400 40px 'Lilita One'").catch(() => null); c.listo(stage.renderer); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await stage.calienta(crew, [robin, ...guys], mundo.dibujos); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) globalThis.__carta = { get room() { return room; }, get yo() { return yo; }, get guys() { return guys; }, get vista() { return vista(); }, stage, get mundo() { return mundo; }, get view() { return view; } };
