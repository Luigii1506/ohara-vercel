// «Lluvia de tesoros»: dibujo, botones y sonido. Las reglas (las mismas de la sala) están en lluvia-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&d=2][&bucle=1]   en este aparato, sin guardar nada, contra tres que juegan solos (así se ve en Studio)
// Todo lo que se ve (gruta, barco, oro, cofres, tesoros, bombas) se hace con código en mundo.js: el único modelo es Ohara chan.
// En un teléfono parado, TU carril llena la pantalla y las rivales salen en vivo en una franja de arriba; acostado o mirando, los cuatro.
import * as THREE from "three";
import * as REGLAS from "./lluvia-reglas.js";
import * as audio from "./lluvia-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { ANCHO, COL, crearMundo, tiznar } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && (/(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] ?? (navigator.language?.toLowerCase().startsWith("es") ? "es" : "en")) === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#f7b733", "#2f8df0", "#e8413a", "#22a862", "#ffffff"];
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, renderer, brillos } = stage, X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
/** Cómo se para: tamaño, dónde va el cofre y qué tanto se mueve a los lados. */
const POSE = { size: 0.78, cofre: [0, 0.4, 0.5], paso: 0.4, ladea: 0.15, gira: 0.3, brazo: [1.05, 0.34], ante: [0.5, 0.35] };
let mundo, crew, nami, guys = [], APEX = 5, CAE = 1, shake = 0, solo = false, fondo = 1; // APEX = de dónde caen (arriba de lo que se ve) · CAE = justo encima de la boca del cofre
/** En el teléfono parado, TU carril: los tres lugares más separados (lo que cae al lado no te pasa por encima), todo se ve venir `VE` veces antes. */
const AMPLIO = { col: 0.9, paso: 0.68, ancho: 1.14 }, VE = 1.6, amplio = (i) => solo && i === me();
const TAM = 0.82, LEJOS = 40, strip = new THREE.PerspectiveCamera(20, 1, 1, 200); // las rivales, en el teléfono parado, están aparte y las ve esta cámara
const laneX = (i) => { const n = room?.seats.length ?? 4; if (!solo) return (i - (n - 1) / 2) * ANCHO; if (i === me()) return 0; const k = i > me() ? i - 1 : i; return LEJOS + (k - (n - 2) / 2) * ANCHO; };
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const estrella = (() => { const c = Object.assign(document.createElement("canvas"), { width: 96, height: 96 }), x = c.getContext("2d"); x.translate(48, 50); x.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 - 1.571, r = i % 2 ? 17 : 38; x[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.lineJoin = "round"; x.lineWidth = 12; x.strokeStyle = "#14110f"; x.stroke(); x.fillStyle = "#ffd23a"; x.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], ended = false, seenPhase = "", countdown = 9, lastTick = 0;
let mySlot = 1, myHist = [[0, 1]], myDizzy = 0, lastSend = 0;
/** A las demás se les ve `DEMORA` ms atrás (lo que tarda el internet): así su cofre y lo que les cae van juntos, y nunca atrapan algo que ya
 *  se veía por los pies. `rastro` = por dónde ha andado cada una. */
const DEMORA = HASH.has("prueba") ? 60 : 140, SOLA = HASH.has("solo"), mia = (i) => i === me() && !SOLA, reloj = (i, t) => (mia(i) ? t : t - DEMORA); let rastro = [];
const items = new Map();
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
/** Los puntos que se ven: los de la sala + lo que acaba de pasar aquí y la sala todavía no cuenta (así suben al instante). */
function pts(v, i) { const p = v.players[i]; let n = v.heat && p.in ? p.hs : p.score; for (const it of items.values()) if (it.seat === i && it.r && it.d.at > v.done) n = Math.max(0, n + (it.r === 1 ? 1 : -R.CASTIGO)); return n; }

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) { scene.remove(g.root, g.block.root); for (const s of g.stars) scene.remove(s); } $("tags").replaceChildren(); guys = []; tags = [];
  room.seats.forEach((s, i) => {
    const color = COLORES[s.color] ?? COLORES[0], g = crew.crear({ color }), own = i === me(); g.root.scale.setScalar(POSE.size); scene.add(g.root); g.update(0.001);
    g.tizne = tiznar(g); g.chest = mundo.cofre(color); g.chest.root.position.set(...POSE.cofre); g.root.add(g.chest.root); g.block = mundo.bloque(color);
    g.stars = [0, 1, 2].map(() => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: estrella, transparent: true })); q.scale.setScalar(0.3); q.visible = false; scene.add(q); return q; });
    Object.assign(g, { x: 0, vx: 0, hunde: 0, vh: 0, abraza: 1, sucia: 0, mira: 0, sube: 0, racha: 0 }); guys.push(g);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name), el("em", { textContent: "0" })); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push({ t, em: t.lastChild, score: 0 });
  });
  if (me() >= 0) document.documentElement.style.setProperty("--me", COLORES[room.seats[me()].color] ?? COLORES[0]);
  for (const it of items.values()) mundo.guarda(it.m); items.clear();
}
function paint() {
  const v = playing() ? room.view : null, all = v?.players.map((_, i) => pts(v, i)), top = all ? Math.max(...all.filter((_, i) => !sacri.ido(i))) : 0;
  tags.forEach((g, i) => {
    const s = room.seats[i], p = v?.players[i]; g.em.hidden = !v; g.t.classList.toggle("out", v ? Boolean(v.heat) && !p.in : !s.here); g.t.classList.toggle("top", top > 0 && all[i] === top && !ended && !sacri.ido(i)); if (!v) return;
    const n = all[i]; if (n !== g.score) { g.em.textContent = n; g.em.classList.remove("bump", "mal"); void g.em.offsetWidth; g.em.classList.add(n > g.score ? "bump" : "mal"); g.score = n; } guys[i].chest.meta = Math.min(1, n / v.total);
  });
}

// ---------- Textos ----------
let said = ""; function say(text, small = "", tu = false) { const k = text + small + tu; if (k === said) return; said = k; $("say").hidden = !text; $("say").classList.toggle("tu", tu); $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
/** El sacrificio: el botón y la animación (motor/sacrificio.js). */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags.map((g) => g.t ?? g), real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, suelta: (i) => { const g = guys[i]; g.chest.root.visible = false; mundo.monedas(boca(g), 16, { up: 4.4, spread: 1.6 }); }, esconde: (i) => { const g = guys[i]; for (const q of g.stars) q.visible = false; for (const m of g.block.marcas) m.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const box = new THREE.Vector3(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(at, text, k) { if (calm) return; const [x, y] = project(at), e = el("div", { className: `pop k${k}`, textContent: text }); e.style.setProperty("--x", `${x}px`); e.style.setProperty("--y", `${y}px`); $("pops").append(e); setTimeout(() => e.remove(), 950); }

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com\u200b/juegos", "Go to oharatcg.com\u200b/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Mantén presionado el lado izquierdo o derecho de la pantalla para irte ahí; al soltar regresas al centro. Atrapa todo y no toques las bombas.", "Hold the left or right side of the screen to lean that way; let go to come back to the middle. Catch everything and stay away from the bombs.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} pts`, `${p.score} pts`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("pad").hidden = true; $("say").hidden = true; said = "";
  guys.forEach((g, i) => { const first = i === won.seat; g.abraza = 0; g.anima(first ? "dance" : "stand"); g.cara(first ? "happy" : "open"); });
  audio.volumen(0.12); audio.efecto("gana"); const x = laneX(won.seat); for (let k = 0; k < 7; k++) setTimeout(() => { brillos(V(x, 1.9, 0.6), 20, CONFETI, { up: 4.6, spread: 2.6, size: 0.3, life: 1.5 }); mundo.monedas(V(x + 0.95, 0.5, 0.7), 5, { up: 4.4, spread: 0.9 }); }, k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  $("pad").hidden = me() < 0 || MIRA || ended;
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { guys[i]?.gesto("arriba", 0.5); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return paint(); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); const v = m.view, own = v.players[me()];
  if (own && own.dizzy > myDizzy) myDizzy = own.dizzy;
  v.players.forEach((p, i) => { const h = (rastro[i] ??= [[0, p.slot]]); if (h.at(-1)[1] !== p.slot) h.push([p.last, p.slot]); if (h.length > 60) h.shift(); });
  if (seenPhase !== `${v.phase}${v.round}`) { seenPhase = `${v.phase}${v.round}`; phase(v); }
  paint();
}
let quieto = false;
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); }
function phase(v) {
  const own = v.players[me()];
  if (v.phase === "intro" || v.phase === "empate") { countdown = 9; guys.forEach((g, i) => { g.anima(v.players[i].in ? "idle" : "chin"); g.racha = 0; }); audio.volumen(0.3); audio.apura(0); }
  if (v.phase === "empate") { big(T("¡Empate!", "It's a tie!"), 2.2); audio.efecto("gana"); }
  if (v.phase === "play") { rastro = v.players.map((p) => [[v.at, p.slot]]); if (own) { mySlot = own.slot; myHist = [[v.at, own.slot]]; myDizzy = 0; } guys.forEach((g, i) => { g.anima(v.players[i].in ? "idle" : "chin"); g.abraza = v.players[i].in ? 1 : 0; g.racha = 0; }); big(T("¡Ya!", "Go!"), 0.9); audio.efecto("turno"); audio.volumen(0.26); }
  if (v.phase === "fin") {
    const full = v.players.flatMap((p, i) => (!v.heat && p.caught >= v.total && !p.bombs ? [i] : [])); audio.efecto("fin"); guys.forEach((g) => g.anima("stand"));
    big(full.includes(me()) || (me() < 0 && full.length) ? T("¡PERFECTO!", "PERFECT!") : T("¡Se acabó!", "That's it!"), 2); for (const i of full) { guys[i].cara("happy", 3); mundo.monedas(V(laneX(i), CAE, 0.6), 24, { up: 6, spread: 1.6 }); }
  }
  if (v.phase === "over") { ended = true; $("cuenta").hidden = $("pad").hidden = true; setTimeout(podium, 300); }
}

// ---------- Botones ----------
const canMove = (v) => v && v.phase === "play" && !paused() && v.players[me()]?.in && now() < v.until && now() >= myDizzy;
/** Se MANTIENE presionado (dueño 2026-12-26): media pantalla es la izquierda y media la derecha; al soltar regresa al centro. Las dos a la
 *  vez = la última que se presionó. `held` = lo que está presionado ahorita (teclas y dedos), en orden. */
const held = [];
const wanted = () => { const d = held.length ? held[held.length - 1].d : 0; return d < 0 ? 0 : d > 0 ? R.LUGARES - 1 : 1; };
function steer() {
  if (me() < 0 || !guys[me()] || ended) return; const v = playing() ? room.view : null;
  if (v?.phase === "play" && !canMove(v)) return; // mareada (o en pausa): al pasar, se acomoda donde diga lo presionado
  const to = wanted(); if (to === mySlot) return;
  mySlot = to; navigator.vibrate?.(8); audio.efecto("mueve"); if (v?.phase !== "play") return; // esperando: se vale practicar
  const t = now(); myHist.push([t, to]); if (myHist.length > 60) myHist.shift(); lastSend = Date.now(); sala.jugada({ s: to, t });
}
function hold(id, d) { audio.abrir(); release(id, false); held.push({ id, d }); lit(); steer(); }
function release(id, go = true) { const i = held.findIndex((h) => h.id === id); if (i >= 0) held.splice(i, 1); if (go) { lit(); steer(); } }
const lit = () => { for (const [cls, d] of [[".izq", -1], [".der", 1]]) $("pad").querySelector(cls).classList.toggle("on", held.some((h) => h.d === d)); };
const side = (e) => (e.clientX < innerWidth / 2 ? -1 : 1);
addEventListener("pointerdown", (e) => { if (e.target.closest?.("#mute,a,#panel,#load") || (e.pointerType === "mouse" && e.button) || me() < 0 || MIRA) return; e.preventDefault(); hold(`p${e.pointerId}`, side(e)); }, { passive: false });
addEventListener("pointermove", (e) => { const h = held.find((q) => q.id === `p${e.pointerId}`); if (h && h.d !== side(e)) hold(h.id, side(e)); }); // sin levantar el dedo
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => release(`p${e.pointerId}`));
const KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
addEventListener("keydown", (e) => { const d = KEYS[e.code]; if (d === undefined) return; e.preventDefault(); if (!e.repeat) hold(e.code, d); });
addEventListener("keyup", (e) => { if (KEYS[e.code] !== undefined) release(e.code); });
// Cambió de app o de pestaña con algo presionado: nunca se queda «pegada» de un lado.
const letGo = () => { held.length = 0; lit(); steer(); };
addEventListener("blur", letGo); document.addEventListener("visibilitychange", () => document.hidden && letGo());

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): la gruta con el nombre · Nami levanta su Clima-Tact · cuatro cosas de muestra (izquierda, derecha, una bomba
 *  que se esquiva y al centro) · 3, 2, 1. */
const entra = crearEntrada(), E = { nami: 2400, juego: 4200 }, CAEN = [[5300, 0, R.MONEDA], [5950, 2, R.GEMA], [6600, 1, R.BOMBA], [6620, 0, R.MONEDA], [7300, 1, R.CORONA]]; let u = null, muestra = null, corte = false;
function entrada(v, t) {
  u = entra.va(v, t, R.INTRO); muestra = null; if (u === null) return;
  entra.pinta(u, { cine: E.juego, titulo: { de: 350, a: E.nami - 100, chico: T("Atrapa la", "Catch the"), grande: T("Lluvia de tesoros", "Treasure Rain") }, fichas: [{ de: E.nami + 120, a: E.juego - 60, chico: T("La que hace llover oro", "She makes it rain gold"), grande: "Nami" }] });
  if (entra.pasa("nami", u, E.nami)) audio.efecto("entra"); if (entra.pasa("vara", u, E.juego - 800)) { nami.orden = 1.6; audio.efecto("racha"); } if (entra.pasa("corta", u, E.juego)) entra.destello("#ffe9a0", 0.7);
  if (u < E.juego || u > 7600) return;
  // La jugada de muestra: las mismas cosas que caen en la partida, con horas inventadas, y las cuatro haciéndolo perfecto.
  const t0 = t - u, sig = CAEN.find(([at, , k]) => k !== R.BOMBA && u < at + 130), slot = sig && u > sig[0] - 330 ? sig[1] : 1;
  muestra = { ...v, slot, drops: CAEN.map(([at, s, k], i) => ({ id: 9001 + i, at: t0 + at, f: 1150, s, k, r: u >= at ? v.players.map(() => (k === R.BOMBA ? 0 : 1)) : null })) };
  for (const [cls, s] of [[".izq", 0], [".der", 2]]) $("pad").querySelector(cls).classList.toggle("on", slot === s || held.some((h) => h.d === s - 1));
}
/** La cámara de las tomas (null = la de la partida). */
function plano() {
  if (u === null || u >= E.juego) return null; const alta = innerWidth < innerHeight, k = calm ? 0.5 : paso(u, 0, E.nami);
  if (u < E.nami) return { x: 2.2 - k * 2.2, y: (alta ? 1.1 : 2.1) + (1 - k) * 0.7, z: -2, w: 12.5 - k * 3, h: 9.4 - k * 1.7, tilt: 0.03 + k * 0.03, dist: 26 };
  const q = calm ? 0.5 : (u - E.nami) / (E.juego - E.nami), p = nami.root.position; return { x: p.x + 0.12, y: p.y + 0.95, z: p.z, w: 3 - q * 0.5, h: 2.9 - q * 0.5, tilt: 0.02, dist: 15 };
}
/** Nami, atrás en su peña: entre dos bloques, o a un lado en el teléfono parado. Levanta la vara de vez en cuando y al final. */
const punta = V();
function anfitriona(dt, t) {
  const v = playing() ? room.view : null, n = room.seats.length, size = solo ? 0.68 : 0.92; nami.root.position.set(solo ? 1.92 : ended ? laneX((room.places ?? R.places(room.view))[0].seat) - 1.35 : n % 2 ? ANCHO / 2 : 0, solo ? 1.3 : 1.15, -4.2); nami.root.scale.setScalar(size); nami.root.rotation.y = solo ? -0.32 : 0; mundo.pena.position.copy(nami.root.position); mundo.pena.scale.setScalar(size);
  if (v?.phase === "play" && !paused() && t > (nami.luego ?? 0)) { nami.luego = t + 5200; nami.orden = 1; }
  nami.orden = Math.max(0, (nami.orden ?? 0) - dt); nami.alza = (nami.alza ?? 0) + ((nami.orden > 0 ? 1 : 0) - (nami.alza ?? 0)) * Math.min(1, dt * 9); nami.anima(ended || v?.phase === "fin" ? "dance" : "idle"); if (nami.orden > 0 || ended) nami.cara("happy", 0.3); nami.update(dt);
  const a = nami.alza; if (!ended) { turn(nami, "upperR", Z, -0.35 - a * 1.1); turn(nami, "foreR", Z, -a * 0.35); turn(nami, "spine", Z, a * 0.08); } // el brazo va hacia afuera: nunca por encima de la cara
  nami.root.updateMatrixWorld(true); const h = nami.bones.handR.getWorldPosition(dest); mundo.vara.scale.setScalar(size); mundo.vara.position.copy(h); mundo.vara.position.z += 0.16 * size; mundo.vara.rotation.set(0.1, 0, 0.5 - a * 0.35 + Math.sin(t / 90) * 0.12 * a);
  if (nami.orden > 0.2 && !calm && t > (nami.brilla ?? 0)) { nami.brilla = t + 90; mundo.vara.updateMatrixWorld(true); punta.set(0, 0.63, 0).applyMatrix4(mundo.vara.matrixWorld); mundo.dibujo("aro", punta, { de: 0.15, a: 0.9 * size, vida: 0.4, color: "#ffe27a", alpha: 0.7, suma: true }); brillos(punta, 2, FIESTA, { up: 2.2, spread: 1.4, size: 0.2, life: 0.6 }); }
}

// ---------- Lo que cae ----------
const caida = (p) => APEX - (APEX - CAE) * (0.5 * p + 0.5 * p * p), boca = (g, out = V()) => g.chest.root.localToWorld(out.set(0, g.chest.boca + 0.06, 0));
/** Qué le pasó a esa cosa en ese carril (null = todavía no se sabe): lo dice la sala; mientras no contesta se adivina con la MISMA cuenta
 *  (tú: tu historial; las demás: su rastro). */
function guess(v, d, seat, t) {
  if (d.r) return d.r[seat]; const p = v.players[seat], own = mia(seat); if (!p.in || d.at < (own ? myDizzy : p.dizzy)) return 0;
  return R.toco(own ? myHist : rastro[seat], d) || (t >= d.at + (d.k === R.BOMBA ? R.ROCE[1] : R.TARDE) ? 0 : null);
}
const FIESTA = ["#ffe27a", "#ffb81f", "#ffffff"];
function happen(it, r) {
  const g = guys[it.seat], own = it.seat === me(), here = !solo || own, loud = own || me() < 0, at = boca(g);
  if (r === 1) {
    it.cae = performance.now(); it.from = it.m.root.position.clone(); g.racha += 1; g.cara("happy", 0.45); g.vh = -2.6; g.chest.cae();
    mundo.dibujo("aro", at, { de: 0.3, a: it.k === R.CORONA ? 1.5 : 0.95, vida: 0.15, color: it.m.color, alpha: 0.8, suma: true, detras: false }); if (here) brillos(at, it.k === R.CORONA ? 14 : 5, [it.m.color, "#fff6c4", "#ffffff"], { up: 2.4, spread: 1.3, size: 0.2, life: 0.45 });
    if (loud) audio.atrapa(it.k, own, own ? g.racha : 0); if (own) { navigator.vibrate?.(12); if (g.racha % 10 === 0) { pop(V(laneX(it.seat), CAE + 1.45, 0.5), T(`¡${g.racha} seguidos!`, `${g.racha} in a row!`), 2); audio.efecto("racha"); brillos(V(at.x, at.y + 0.3, at.z), 18, FIESTA, { up: 4, spread: 2.2, size: 0.26, life: 0.7 }); } }
  }
  if (r === 2) {
    it.m.root.visible = false; g.racha = 0; g.sucia = 1; g.vh = -4; g.cara("stars", R.MAREO / 1000 + 0.1); mundo.dibujo("boom", at, { de: 0.6, a: 1.55, vida: 0.24, detras: false }); mundo.humo(at, 5, { size: 0.5, up: 1.7, spread: 1.1, vida: 0.6 }); mundo.monedas(at, 12, { up: 4.6, spread: 2.2 });
    const tag = tags[it.seat]?.t; tag?.classList.remove("golpe"); void tag?.offsetWidth; tag?.classList.add("golpe"); if (loud || here) audio.efecto(loud ? "bomba" : "boom"); if (here && loud) pop(V(at.x, at.y + 0.9, 0.5), `−${R.CASTIGO}`, 3); if (own) { shake = 1; myDizzy = Math.max(myDizzy, it.d.at + R.MAREO); navigator.vibrate?.(180); } else if (me() < 0) shake = Math.max(shake, 0.4);
  }
  if (r === 0 && it.k !== R.BOMBA) { if (g.racha >= 5 || own) g.cara("ouch", 0.35); g.racha = 0; if (own) audio.efecto("falla"); }
}
const AVISO = [new THREE.Color("#ffd23a"), new THREE.Color("#ff3b2e")], quieta = new THREE.Color("#ffffff"), dest = V();
function rain(hora) {
  const v = muestra ?? (playing() ? room.view : null), seen = new Set(), stop = paused(), ms = performance.now();
  for (const g of guys) { g.sigue = null; g.avisa = [null, null, null]; }
  if (v && v.phase !== "over") for (const d of v.drops) for (let seat = 0; seat < v.players.length; seat++) {
    const g = guys[seat], t = reloj(seat, hora); if (!v.players[seat].in || !g) continue; const key = `${v.round}:${d.id}:${seat}`; const f = d.f * (amplio(seat) ? VE : 1); let p = (t - d.at) / f + 1; if (d.o != null) p = Math.max(p, 1 - ((1 - d.o) * d.f) / f); if (p < 0) continue;
    let it = items.get(key); if (!it) { if (p > 1.2) continue; it = { k: d.k, d, seat, m: mundo.saca(d.k, d.id), r: null, spin: d.id * 1.7 }; items.set(key, it); }
    it.d = d; seen.add(key);
    if (it.r === null && t >= d.at && !stop) { it.r = guess(v, d, seat, t); if (it.r !== null) happen(it, it.r); }
    else if (it.r !== null && d.r && !it.fixed) { it.fixed = true; if (d.r[seat] !== it.r) { it.r = d.r[seat]; if (it.r === 2) happen(it, 2); if (seat === me()) myDizzy = v.players[seat].dizzy; } } // la sala dijo otra cosa
    if (it.r === null && p <= 1) { if (!g.sigue && d.k !== R.BOMBA) g.sigue = d; if (!g.avisa[d.s]) g.avisa[d.s] = [d.k === R.BOMBA ? 1 : 0, p]; }
    const o = it.m.root; if (!o.visible) continue; const x = laneX(seat) + (d.s - 1) * (amplio(seat) ? AMPLIO.col : COL);
    if (it.cae) { const k = (ms - it.cae) / 105; if (k >= 1) { o.visible = false; continue; } boca(g, dest); o.position.set(it.from.x + (dest.x - it.from.x) * Math.min(1, k * 2.2), it.from.y + (dest.y - 0.36 - it.from.y) * k, dest.z); o.scale.setScalar(TAM * (1 - k * 0.12)); it.m.cola.visible = it.m.halo.visible = false; continue; } // entra derechito por la boca y se pierde atrás del frente del cofre
    const y = caida(p); if (y < -3.4) { o.visible = false; continue; } const v0 = Math.min(1, p * 1.2);
    // Llegaste tarde: le pega al cofre por fuera y sale botando (se nota que no entró)
    if (it.r === 0 && !it.bota && d.k !== R.BOMBA && y < CAE - 0.18 && y > 0.1 && Math.abs(x - boca(g, dest).x) < 0.5) it.bota = { ms, y, lado: d.s - 1 || (dest.x > x ? -1 : 1) };
    const b = it.bota, bt = b ? (ms - b.ms) / 1000 : 0; if (bt > 0.7) { o.visible = false; continue; } o.position.set(b ? x + b.lado * 1.5 * bt : x, b ? b.y + 1.9 * bt - 13 * bt * bt : y, 1.15); o.scale.setScalar(TAM); it.m.cola.visible = it.m.halo.visible = true; it.m.cola.scale.set(d.k === R.BOMBA ? 0.5 : 0.42, stop ? 0.01 : 0.7 + v0 * 1.5, 1);
    const c = it.m.cuerpo, s = ms / 1000 + it.spin; if (d.k === R.MONEDA) c.rotation.set(0.12, Math.sin(s * 5) * 0.75, 0.1); else if (d.k === R.BOMBA) { c.rotation.set(0.06, Math.sin(s * 3) * 0.22, Math.sin(s * 4.2) * 0.12); c.chispa.scale.setScalar(0.24 + Math.random() * 0.26); it.m.halo.material.opacity = 0.42 + Math.sin(ms / 60) * 0.16; } else c.rotation.set(0.18, s * 2.6, 0.12);
  }
  for (const [key, it] of items) if (!seen.has(key)) { mundo.guarda(it.m); items.delete(key); }
  for (const g of guys) g.block.marcas.forEach((m, k) => { const a = g.avisa[k]; m.visible = !ended; m.material.color.copy(a ? AVISO[a[0]] : quieta); m.material.opacity = a ? 0.35 + a[1] * 0.65 : 0.28; m.scale.setScalar(a ? 1.5 - a[1] * 0.5 : 1); });
}

// ---------- Cada cuadro ----------
let view = null, last = performance.now(); const sky = V();
function frameCamera(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), wasSolo = solo, n = room.seats.length, vuelan = sacri.activo() || sacri.ido(me()); // con un sacrificio se ven las cuatro en fila
  solo = me() >= 0 && !MIRA && W < H * 0.8 && !ended && !vuelan && !(u !== null && u < E.juego);
  document.body.classList.toggle("solo", solo); document.body.classList.toggle("fin", ended); const franja = solo ? $("rivales").getBoundingClientRect() : null, pad = !$("pad").hidden && !solo && !vuelan ? $("pad").querySelector(".izq").getBoundingClientRect() : null;
  const free = { top: ended ? 20 : franja ? franja.bottom : 0, bottom: pnl && !wide ? H - pnl.top + 6 : 0, left: pad ? pad.right + 6 : 4, right: wide && pnl ? W - pnl.left + 14 : pad ? pad.right + 6 : 4 };
  const w = ended ? guys[(room.places ?? R.places(room.view))[0].seat] : null, need = w ? { w: 3.4, h: 2.9 } : solo ? { w: 3.9, h: 7 } : { w: n * ANCHO + 0.1, h: 4.7 };
  const fw = Math.max(80, W - free.left - free.right), fh = Math.max(80, H - free.top - free.bottom), tall = Math.max(need.h, (need.w * fh) / fw), bottom = solo ? -0.326 * tall : Math.min(-1.12, -0.36 - (54 * tall) / fh), goal = w ? { x: laneX(guys.indexOf(w)) + 0.3, y: 1.12, w: need.w, h: need.h } : { x: 0, y: bottom + tall / 2, w: need.w, h: need.h }, p = plano(); fondo = Math.max(1, (p ? Math.max(p.h, (p.w * H) / W) : (tall * H) / fh) / 6.4); Object.assign(goal, { z: 0.4, tilt: 0.075, dist: 21 });
  if (p) { view = { ...p, ...entra.libre }; corte = true; } else if (!view || corte || wasSolo !== solo) { view = { ...goal, ...free }; corte = false; } const k = p ? 0 : 1 - Math.exp(-(calm ? 60 : 5) * dt); for (const [key, val] of Object.entries({ ...goal, ...free })) view[key] += (val - view[key]) * k;
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : shake * shake * 0.13, ms = performance.now(); stage.encuadre({ at: V(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z), width: view.w, height: view.h, tilt: view.tilt, dist: view.dist }, view); camera.updateMatrixWorld();
  sky.set(0, 1 - (franja ? (2 * franja.bottom) / H : 0), 0.5).unproject(camera).sub(camera.position); APEX = Math.max(CAE + 2, camera.position.y + (sky.y * (1.15 - camera.position.z)) / sky.z + 0.45); // cae desde arriba de lo que se ve
  if (franja) { // las rivales
    const m = n - 1, aw = m * ANCHO + 0.1, ah = Math.max(2.3, (aw * franja.height) / franja.width), y = -0.42 + ah / 2; strip.aspect = franja.width / franja.height; strip.fov = (2 * Math.atan(ah / 2 / 21) * 180) / Math.PI; strip.position.set(LEJOS, y + 1.2, 21.4); strip.lookAt(LEJOS, y, 0.4); strip.updateProjectionMatrix(); strip.updateMatrixWorld();
  }
  const colW = franja ? franja.width / (n - 1) - 8 : Math.min(ended ? innerWidth / 3 - 10 : 190, 190, project(V(ANCHO, 0, 0.95))[0] - project(V(0, 0, 0.95))[0] - 12);
  tags.forEach((g, i) => {
    let x, y, wide = colW; if (franja && i !== me()) { box.set(laneX(i), 0, 0.95).project(strip); x = franja.left + ((box.x + 1) / 2) * franja.width; y = franja.bottom - 27; } else { [x, y] = project(V(laneX(i), -0.36, 0.95)); if (franja) wide = 150; }
    if (ended && !franja) { const q = enPodio(g.t, x, y); if (!q) return; [x, y] = q; } else g.t.hidden = ended;
    g.t.style.setProperty("--w", `${wide}px`); g.t.style.setProperty("--at", `translate(${x - wide / 2}px,${Math.min(y, innerHeight - g.t.offsetHeight - 4)}px)`);
  });
}
function script() {
  const v = playing() ? room.view : null; $("cuenta").hidden = !v || ended || v.phase !== "play"; if (!v || ended) return; const t = now(), own = v.players[me()];
  const heat = v.heat ? T(`Desempate ${v.heat}`, `Tiebreak ${v.heat}`) : "";
  if (paused()) { say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), heat); return; }
  if (v.phase === "intro" || v.phase === "empate") {
    const left = Math.ceil((v.until - t) / 1000);
    say(v.phase === "empate" ? tied(v) : T("Atrapa los tesoros · esquiva las bombas", "Catch the treasure · dodge the bombs"), heat);
    if (left !== countdown && left <= 3 && left > 0) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left;
  }
  if (v.phase === "play") {
    // Cuántos tesoros faltan por caer (como el contador del original): los que aún no se arman + los que vienen en camino.
    const left = Math.max(0, v.total - v.made + v.drops.filter((d) => d.k !== R.BOMBA && d.at > t).length), waitLeft = Math.ceil((v.wait - t) / 1000), c = $("cuenta");
    if (waitLeft > 0 && waitLeft !== countdown) { big(String(waitLeft), 0.9); audio.efecto("cuenta"); } countdown = waitLeft;
    if (left !== lastTick) { c.style.setProperty("--p", (left / v.total).toFixed(3)); c.querySelector("b").textContent = left; c.classList.toggle("poco", left <= 10); audio.apura(1 - left / v.total); if (left === 10) big(T("¡Los últimos 10!", "Last 10!"), 0.9); } lastTick = left;
    say(heat || (own && !own.in) ? (own && !own.in ? sacri.mirando() ?? T("Mirando el desempate…", "Watching the tiebreak…") : heat) : "");
    // Una jugada que se perdió en el camino: se vuelve a mandar dónde estás.
    if (own?.in && !SOLA && own.slot !== mySlot && Date.now() - lastSend > 600 && canMove(v)) { lastSend = Date.now(); const at = now(); myHist.push([at, mySlot]); sala.jugada({ s: mySlot, t: at }); }
  }
  if (v.phase === "fin") say("");
}
function tied(v) {
  const names = v.players.flatMap((p, i) => (p.in ? [i === me() ? T("tú", "you") : room.seats[i].name] : [])), last = names.pop();
  return T(`Otra vez: ${names.join(", ")} y ${last}`, `Again: ${names.join(", ")} and ${last}`);
}
const suave = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
function move(dt, t) {
  const v = playing() ? room.view : null;
  guys.forEach((g, i) => {
    const p = v?.players[i], own = mia(i), dizzy = Boolean(v?.phase === "play" && p.in && (own ? t < myDizzy : t < p.dizzy)), dir = ended || v?.phase === "fin" ? 0 : (muestra ? muestra.slot : own ? mySlot : v?.phase === "play" && rastro[i] ? R.lugarA(rastro[i], reloj(i, t)) : (p?.slot ?? 1)) - 1;
    // Resorte: se avienta con todo el cuerpo (~60 ms), se pasa un pelito y se acomoda.
    const steps = Math.ceil(dt / 0.008), h = dt / steps; for (let s = 0; s < steps; s++) { g.vx += ((dir - g.x) * 1500 - g.vx * 58) * h; g.x += g.vx * h; g.vh += (-g.hunde * 520 - g.vh * 24) * h; g.hunde += g.vh * h; }
    const a = g.x, hug = (g.hug = (g.hug ?? 1) + (g.abraza - (g.hug ?? 1)) * Math.min(1, dt * 7)), mareo = dizzy ? Math.sin(t / 85) : 0;
    g.root.position.set(laneX(i) + a * (amplio(i) ? AMPLIO.paso : POSE.paso), Math.abs(a) * (1 - Math.abs(a)) * 0.22 + Math.max(-0.1, Math.min(0.06, g.hunde * 0.55)), 0); g.root.rotation.set(0, a * POSE.gira + mareo * 0.12, -a * POSE.ladea + mareo * 0.07); g.block.root.position.x = laneX(i); g.block.ancho(amplio(i) ? AMPLIO.ancho : 1, amplio(i) ? AMPLIO.col : COL);
    g.update(dt);
    // Abraza el cofre; se estira con la pierna del otro lado y dobla las rodillas al recibir.
    const f = hug, kn = Math.max(0, -g.hunde) * 3.2; if (f > 0.02) { turn(g, "upperL", X, -POSE.brazo[0] * f); turn(g, "upperR", X, -POSE.brazo[0] * f); turn(g, "upperL", Z, POSE.brazo[1] * f); turn(g, "upperR", Z, -POSE.brazo[1] * f); turn(g, "foreL", Y, -POSE.ante[0] * f); turn(g, "foreR", Y, POSE.ante[0] * f); }
    if (Math.abs(a) > 0.02) { const out = a > 0 ? "thighL" : "thighR"; turn(g, "thighL", Z, (a > 0 ? -0.5 : -0.16) * Math.abs(a) * Math.sign(a)); turn(g, "thighR", Z, (a < 0 ? -0.5 : -0.16) * Math.abs(a) * Math.sign(a)); turn(g, out, X, 0.12 * Math.abs(a)); }
    if (kn > 0.02) { turn(g, "thighL", X, -kn * 0.5); turn(g, "thighR", X, -kn * 0.5); }
    // Voltea a ver el tesoro que sigue.
    const s = dizzy ? null : g.sigue; g.sube += ((s ? 1 : 0) - g.sube) * Math.min(1, dt * 10); g.mira += ((s ? s.s - 1 - a : 0) - g.mira) * Math.min(1, dt * 14); if (g.sube > 0.02) { turn(g, "head", Y, g.mira * 0.3); turn(g, "head", Z, a * POSE.ladea * 0.6); turn(g, "head", X, -0.16 * g.sube); }
    // El cofre: en brazos o (al final) en el piso, a un lado.
    const c = g.chest.root, z = suave(1 - hug); c.position.set(POSE.cofre[0] + z * 1.15, POSE.cofre[1] * (1 - z), POSE.cofre[2] + z * 0.25); c.rotation.y = -z * 0.35; g.chest.mueve(dt);
    g.sucia = dizzy ? 1 : Math.max(0, g.sucia - dt * 1.8); g.tizne.value = g.sucia * 0.85; tags[i]?.t.classList.toggle("mareo", dizzy);
    g.stars.forEach((q, k) => { q.visible = dizzy; if (dizzy) { const w = t / 190 + k * 2.094; q.position.set(g.root.position.x + a * 0.15 + Math.cos(w) * 0.62, POSE.alto + 0.1 + Math.sin(w * 2) * 0.05, Math.sin(w) * 0.45); } });
  });
  if (guys[0] && !ended) { const g = guys[0]; CAE = (POSE.cofre[1] + g.chest.boca) * POSE.size + 0.3; POSE.alto ??= new THREE.Box3().setFromObject(g.root, true).max.y; }
}
const size = new THREE.Vector2();
function rivales() { // la segunda vista: solo la franja de arriba
  const f = $("rivales").getBoundingClientRect(), g = 3; renderer.getSize(size); mundo.mira(LEJOS, LEJOS); renderer.shadowMap.autoUpdate = false; renderer.setScissorTest(true); renderer.setViewport(f.left + g, size.y - f.bottom + g, f.width - g * 2, f.height - g * 2); renderer.setScissor(f.left + g, size.y - f.bottom + g, f.width - g * 2, f.height - g * 2);
  renderer.render(scene, strip); renderer.setScissorTest(false); renderer.setViewport(0, 0, size.x, size.y); renderer.shadowMap.autoUpdate = true;
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew) return; const t = now();
  entrada(playing() ? room.view : null, t); script(); frameCamera(dt); steer(); move(dt, t); anfitriona(dt, t); scene.updateMatrixWorld(); rain(t); mundo.mueve(dt); mundo.mira(view.x, 0, fondo); paint(); sacri.pinta(dt); stage.pintar(dt); if (solo) rivales();
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);

/** En este aparato, sin internet: las mismas reglas y tres que juegan solos. */
function demo() {
  const n = 4, own = HASH.has("ver") ? -1 : 0, level = Number(HASH.get("d")) || 2, m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: ["@tu", "@roy", "@ana", "@beto"].map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  const s = R.create(n, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Date.now() + 300, { level, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; m.view = JSON.parse(JSON.stringify(R.view(s))); m.places = R.places(s); estado({ ...m }); };
  const skill = [0.97, 0.9, 0.84, 0.74], plan = new Map(), next = [0, 0, 0, 0];
  sala = { jugada: (d) => { if (R.move(s, own, d, Date.now())) send(); }, ahora: () => Date.now(), salir() {} };
  setInterval(() => {
    const t = Date.now(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; }
    if (s.phase === "play") s.players.forEach((p, i) => {
      if ((i === own && !HASH.has("solo")) || !p.in || t < next[i] || t < p.dizzy) return;
      // Igual que una persona: va por el tesoro que sigue (a veces se equivoca) y, sin nada que perseguir, suelta y regresa al centro.
      const near = s.drops.filter((q) => q.k !== R.BOMBA && q.at + 170 > t && q.at - t < 400), d = near.find((q) => q.at + 15 > t) ?? near.at(-1), key = d && `${d.id}:${i}`; if (d && !plan.has(key)) plan.set(key, Math.random() < skill[i] ? d.s : Math.floor(Math.random() * 3));
      const to = d ? plan.get(key) : s.drops.some((q) => q.k === R.BOMBA && q.s === 1 && q.at > t - 40 && q.at - t < 380) ? (p.slot === 1 && Math.random() < skill[i] ? 0 : p.slot) : 1;
      if (to !== p.slot) { next[i] = t + 40 + Math.random() * 50; any = R.move(s, i, { s: to, t }, t) || any; }
    });
    if (sacri.prueba(R, s, t) || any) send();
  }, 25);
  estado(m); send();
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); mundo = crearMundo(stage); nami = c.crear({ color: COLORES[1], ropa: TRAJES.nami.ropa }); scene.add(nami.root); c.listo(stage.renderer); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await stage.calienta(crew, [nami, ...guys], mundo.dibujos); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__lluvia = { get room() { return room; }, get guys() { return guys; }, get items() { return items; }, stage, hold, release, get mundo() { return mundo; }, POSE };
