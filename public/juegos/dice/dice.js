// «Ohara chan dice»: dibujo, botones y sonido. Las reglas (las mismas de la sala) están en dice-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&modo=facil][&vidas=1][&bucle=1]   en este aparato, sin guardar nada (así se ve también en Studio)
import * as THREE from "three";
import * as REGLAS from "./dice-reglas.js";
import * as audio from "./dice-audio.js";
import { AVATAR, cargar, COLORES, PASOS } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearBots } from "./dice-bot.js";
import { crearPizarra } from "./pizarra.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"); // MIRA = sin botones: OBS y la muestra de Studio
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && (/(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] ?? (navigator.language?.toLowerCase().startsWith("es") ? "es" : "en")) === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), COL = ["#f7b733", "#2f8df0", "#e8413a", "#22a862"], HEART = '<svg viewBox="0 0 24 22"><path d="M12 20.500C5 15 2 11.500 2 7.500A5.300 5.300 0 0 1 12 5a5.300 5.300 0 0 1 10 2.500c0 4-3 7.500-10 13z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, DRUM = [-2.1, -0.7, 0.7, 2.1], TOP = 0.26;
let crew, captain, guys = [], pizarra;
const glow = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.64, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#fff", transparent: true, opacity: 0.95, side: THREE.DoubleSide })); glow.visible = false; scene.add(glow);
const under = new THREE.Mesh(new THREE.PlaneGeometry(16, 13).rotateX(-Math.PI / 2).translate(0, -0.12, 0.2), new THREE.MeshBasicMaterial({ color: "#3a2216" })); scene.add(under); // que no se vea el mar entre las tablas
const spotOf = (i, n) => (n >= 4 ? DRUM[i] : n === 3 ? DRUM[[0, 1, 3][i]] : DRUM[i + 1]);

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), seenPhase = "", beatAt = -1, lastTick = 0, mine = { r: 0, step: 0, state: "ok", sent: [], at: 0 }, tags = [], ended = false, bar = 0;
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
const mood = (i, m, s) => guys[i]?.cara(m, s);

const vidas = () => room?.view?.vidas ?? 3, ronda = (v) => (v.heat ? T(`Desempate\nRonda ${v.level}`, `Tiebreak\nRound ${v.level}`) : T(`Ronda ${v.level}`, `Round ${v.level}`));
/** Se dibujan los lugares: quién es quién, vidas y cuántos pasos lleva. */
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me() + vidas(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root); $("tags").replaceChildren(); guys = []; tags = [];
  room.seats.forEach((s, i) => {
    const color = COLORES[s.color] ?? COLORES[0], pon = (g) => { g.root.position.set(spotOf(i, room.seats.length), TOP, 0); g.root.scale.setScalar(0.58); scene.add(g.root); guys[i] = g; }, mineTag = i === me(); pon(crew.crear({ color }));
    // Quien tiene su propio traje: el cuerpo que se viste por piezas se baja solo si hace falta y toma el lugar de la de siempre
    if (s.traje) (seats.piezas ??= cargar(stage.grad, AVATAR)).then(async (c) => { const g = c.crear({ color, traje: s.traje }); await g.lista; if (seats.key !== key) return; scene.remove(guys[i].root); pon(g); placed = ""; }).catch(() => (seats.piezas = null));
    const h = el("span", { className: "h", innerHTML: HEART.repeat(vidas()) }), d = el("span", { className: "d" }, el("i")), t = el("div", { className: `tag${mineTag ? " me" : ""}` }, nombre(mineTag ? T("TÚ", "YOU") : s.name), h, d); t.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); $("tags").append(cuida(t)); tags.push({ t, h, d, step: 0, state: "ok", lives: vidas() });
  });
  glow.visible = me() >= 0; if (glow.visible) { glow.position.set(spotOf(me(), room.seats.length), TOP + 0.015, 0); glow.material.color.set("#fff"); } placed = "";
}
function paint() {
  const v = playing() ? room.view : null;
  tags.forEach((g, i) => {
    const s = room.seats[i], p = v?.players[i], own = i === me(), step = own && p && mine.r === v.round ? Math.max(mine.step, p.step) : (p?.step ?? 0), state = own && mine.r === v?.round && p?.state === "ok" ? mine.state : (p?.state ?? "ok");
    g.h.hidden = g.d.hidden = !v; g.t.classList.toggle("no", !v && !s.here); if (!v) { g.t.classList.toggle("out", !s.here); return; }
    [...g.h.children].forEach((x, k) => x.classList.toggle("no", k >= p.lives)); g.d.style.setProperty("--k", v.seq.length && v.phase !== "show" ? step / v.seq.length : 0);
    g.t.classList.toggle("ok", state === "done"); g.t.classList.toggle("mal", state === "fail"); g.t.classList.toggle("out", !p.lives);
  });
}

// ---------- Textos ----------
let said = ""; function say(text, small = "", tu = false) { const k = text + small + tu; if (k === said) return; said = k; $("say").hidden = !text; $("say").classList.toggle("tu", tu); $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
/** El sacrificio: el botón y la animación (motor/sacrificio.js). */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags.map((g) => g.t ?? g), real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, esconde: (i) => { if (i === me()) glow.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), box = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (box.dataset.k === key) return; box.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com\u200b/juegos", "Go to oharatcg.com\u200b/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  box.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: b[p.place - 1] ? `+${b[p.place - 1]} ฿` : "" })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[win.indexOf(w)].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("cruz").hidden = true; $("say").hidden = true; said = ""; placed = "";
  guys.forEach((g, i) => { const first = i === won.seat; g.anima(first ? "dance" : "stand"); g.cara(first ? "stars" : "happy"); }); captain.anima("cheer"); captain.cara("happy");
  audio.volumen(0.12); audio.efecto("gana"); const at = guys[won.seat].root.position; for (let k = 0; k < 7; k++) setTimeout(() => brillos(V(at.x, at.y + 1.6, at.z), 22, COL, { up: 5, spread: 3, size: 0.4, life: 1.5 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { guys[i]?.gesto("arriba", 0.5); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); $("cruz").hidden = me() < 0; return paint(); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); const v = m.view, own = v.players[me()];
  if (mine.r !== v.round) mine = { r: v.round, step: 0, state: "ok", sent: [], at: 0 };
  if (own && own.step > mine.step) { mine.step = own.step; mine.state = own.state === "out" ? "ok" : own.state; }
  v.players.forEach((p, i) => { // los demás
    const g = tags[i]; if (i !== me() && v.phase !== "show" && p.step > g.step && g.round === v.round) {
      const see = me() < 0 || !own?.lives || mine.state !== "ok"; // mientras tú repites no se ve qué hacen: sería copiar
      if (see) guys[i].gesto(PASOS[p.last], 0.3); else guys[i].salto?.(); if (p.state === "fail" && see) { mood(i, "ouch", 1.2); if (me() < 0) audio.efecto("mal"); } if (me() < 0 && p.state !== "fail") audio.paso(p.last);
      if (p.state === "done") mood(i, "happy", 2);
    }
    g.step = p.step; g.round = v.round;
  });
  if (seenPhase !== `${v.phase}${v.round}`) { seenPhase = `${v.phase}${v.round}`; phase(v); } paint();
}
/** Ohara pausó o siguió: el reloj de todos se queda en la misma hora (`ahora`). */
let quieto = false;
function pausa() {
  quieto = paused();
  $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true;
  if (paused()) { audio.volumen(0.06); captain.anima("idle"); } else { audio.volumen(0.3); audio.efecto("turno"); }
}
function phase(v) {
  const own = v.players[me()]; $("cruz").hidden = !own || !own.lives || v.phase === "over"; bar = 0;
  if (v.phase === "intro" || v.phase === "empate") { mine = { r: v.round, step: 0, state: "ok", sent: [], at: 0 }; countdown = 9; captain.anima(v.phase === "empate" ? "dance" : "wave"); guys.forEach((g, i) => g.anima(v.players[i].lives ? "idle" : "chin")); audio.volumen(0.3); }
  if (v.phase === "empate") { big(T("¡Empate!", "It's a tie!"), 2.2); audio.efecto("gana"); v.players.forEach((p, i) => { if (p.lives) { guys[i].cara("stars", 2.5); const at = guys[i].root.position; brillos(V(at.x, at.y + 1.5, 0.3), 16, COL, { up: 4 }); } }); }
  if (v.phase === "show") { beatAt = -1; captain.anima("stand"); audio.volumen(0.1); audio.efecto("mira"); guys.forEach((g, i) => g.anima(v.players[i].lives ? "stand" : "chin")); }
  if (v.phase === "reveal") {
    audio.volumen(0.3); let hurt = 0;
    v.players.forEach((p, i) => { if (p.lost) { hurt++; guys[i].anima("panic"); mood(i, "ouch", 2); brillos(V(guys[i].root.position.x, TOP + 1.5, 0.3), 12, ["#ff5a62", "#fff"], { up: 3 }); if (!p.lives) setTimeout(() => { guys[i].anima("chin"); guys[i].cara("cry"); }, 1500); } else if (p.lives) { guys[i].anima("cheer"); mood(i, "happy", 2); } });
    captain.anima(hurt ? "chin" : "cheer"); captain.cara(hurt ? "cat" : "happy", 2);
    if (own?.lost) { big(own.lives ? T("¡Uy! Una vida menos", "Ouch! One life lost") : T("¡Quedaste fuera!", "You're out!"), 2, true); audio.efecto(own.lives ? "mal" : "fuera"); navigator.vibrate?.(180); } else if (own?.lives) { big(T("¡Bien!", "Nice!"), 1.5); audio.efecto("bien"); } else { const out = v.players.findIndex((p) => p.lost && !p.lives); if (out >= 0) { big(T(`${room.seats[out].name} queda fuera`, `${room.seats[out].name} is out`), 2, true); audio.efecto("fuera"); } }
  }
  if (v.phase === "over") { ended = true; setTimeout(podium, 300); }
}

// ---------- Botones ----------
const FLECHA = '<svg viewBox="0 0 24 24"><path d="M12 2.500 2.500 12.500H8V21h8v-8.500h5.500z"/></svg>';
const LABEL = [T("Arriba", "Up"), T("Izquierda", "Left"), T("Derecha", "Right"), T("Abajo", "Down")], ORDER = [0, 1, 2, 3], pad = [];
for (const m of ORDER) { const b = el("button", { className: `r${m}`, innerHTML: FLECHA, type: "button" }); b.setAttribute("aria-label", LABEL[m]); b.addEventListener("pointerdown", (e) => { e.preventDefault(); press(m); }); b.addEventListener("click", (e) => e.detail === 0 && press(m)); pad[m] = b; $("cruz").append(b); }
$("cruz").append(el("div", { id: "paso" }));
const KEYS = { ArrowUp: 0, KeyW: 0, ArrowLeft: 1, KeyA: 1, ArrowRight: 2, KeyD: 2, ArrowDown: 3, KeyS: 3 };
addEventListener("keydown", (e) => { const m = KEYS[e.code]; if (m === undefined || e.repeat) return; e.preventDefault(); press(m); });
const open = (v) => v && !paused() && mine.state === "ok" && v.players[me()]?.lives > 0 && ((v.phase === "play" && now() < v.until) || (v.phase === "show" && now() >= v.until));
function press(m) {
  audio.abrir(); if (me() < 0 || !guys[me()]) return; const v = playing() ? room.view : null;
  pad[m].classList.add("on"); setTimeout(() => pad[m].classList.remove("on"), 110);
  if (v && !open(v)) return; // todavía no: Ohara chan sigue enseñando
  guys[me()].gesto(PASOS[m], 0.3); audio.paso(m, true); navigator.vibrate?.(12); if (!v) return; // esperando: se vale practicar
  const i = mine.step, d = { r: v.round, i, m }; mine.sent[i] = d; mine.step += 1; mine.at = Date.now(); sala.jugada(d);
  const at = guys[me()].root.position; if (v.seq[i] !== m) { mine.state = "fail"; mood(me(), "ouch", 1.4); guys[me()].anima("panic"); audio.efecto("mal"); navigator.vibrate?.(120); brillos(V(at.x, at.y + 1.2, 0.3), 10, "#ff5a62"); } else { brillos(V(at.x, at.y + 1.1, 0.3), 7, COL[m], { up: 2.4, size: 0.26, life: 0.6 }); if (mine.step === v.seq.length) { mine.state = "done"; mood(me(), "stars", 1.6); audio.efecto("bien"); brillos(V(at.x, at.y + 1.6, 0.3), 24, COL, { up: 4.2 }); } }
  paint();
}

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): el barco con el nombre · la capitana · ella escribe tres pasos y las cuatro los repiten · 3, 2, 1. */
const entra = crearEntrada(), E = { ella: 2200, juego: 3900, escribe: 4100, repite: 6100, fin: 7600 }, PASO = 560, COPIA = 430, MUESTRA = [0, 1, 2]; let u = null, corte = false;
function entrada(v, t) {
  u = entra.va(v, t, R.INTRO); if (u === null) return;
  entra.pinta(u, { cine: E.juego, titulo: { de: 300, a: E.ella - 100, chico: T("Repite todo lo que", "Copy everything"), grande: T("Ohara\u00a0chan dice", "Ohara\u00a0chan Says") }, fichas: [{ de: E.ella + 120, a: E.juego - 60, chico: T("Te enseña los pasos, la capitana", "Teaching the moves, Captain"), grande: "Ohara chan" }] });
  if (entra.pasa("sube", u, 300)) audio.efecto("entra"); if (entra.pasa("ella", u, E.ella)) { audio.efecto("turno"); captain.cara("happy", 1.6); } if (entra.pasa("corta", u, E.juego)) { entra.destello("#fff", 0.6); captain.anima("stand"); audio.efecto("mira"); }
  MUESTRA.forEach((m, i) => {
    if (entra.pasa(`e${i}`, u, E.escribe + i * PASO, 250)) { captain.gesto(PASOS[m], PASO * 0.00062); audio.gis(); audio.paso(m); }
    if (entra.pasa(`r${i}`, u, E.repite + i * COPIA, 250)) { audio.paso(m, true); guys.forEach((g) => { g.gesto(PASOS[m], 0.3); const p = g.root.position; brillos(V(p.x, p.y + 1.1, 0.3), 4, COL[m], { up: 2.4, size: 0.26, life: 0.6 }); }); pad[m].classList.add("on"); setTimeout(() => pad[m].classList.remove("on"), 180); }
  });
  if (entra.pasa("turno", u, E.repite - 220)) { captain.anima("idle"); guys.forEach((g) => g.anima("stand")); audio.efecto("turno"); }
  if (entra.pasa("bien", u, E.repite + 3 * COPIA)) { audio.efecto("bien"); captain.anima("cheer"); guys.forEach((g) => { g.anima("cheer"); g.cara("happy", 1.4); }); } if (entra.pasa("listo", u, E.fin + 500, 3000)) { captain.anima("wave"); guys.forEach((g) => g.anima("idle")); }
}
/** Lo que se ve en la pizarra en la jugada de muestra. */
function muestra() {
  if (u === null || u >= E.fin) return null; const n = MUESTRA.length;
  if (u < E.escribe) return { modo: "texto", texto: u < E.juego ? T("¿Listos?", "Ready?") : T("¡Apréndetelo!", "Remember this!") };
  const i = Math.min(n - 1, Math.floor((u - E.escribe) / PASO)); if (u < E.repite - 200) return { modo: "escribe", seq: MUESTRA, n: i + 1, k: Math.min(1, (u - E.escribe - i * PASO) / (PASO * 0.75)), tiempo: null };
  return { modo: "repite", seq: MUESTRA, mias: true, n, hechas: Math.min(n, Math.max(0, Math.floor((u - E.repite) / COPIA) + 1)), tiempo: Math.max(0, 1 - (u - E.repite) / (E.fin - E.repite)) };
}
/** La cámara de las tomas (null = la de la partida). */
function plano() {
  if (u === null || u >= E.juego) return null; const alta = innerWidth < innerHeight, k = calm ? 0.5 : paso(u, 0, E.ella);
  if (u < E.ella) return { x: 0, y: (alta ? 1.9 : 2.3) + (1 - k) * 1.3, z: -1, w: 10 - k * 3, h: 9 - k * 2, tilt: 0.3 - k * 0.12, dist: 15 };
  const q = calm ? 0.5 : (u - E.ella) / (E.juego - E.ella), p = captain.root.position; return { x: p.x, y: p.y + 0.95, z: p.z, w: 3 - q * 0.5, h: 2.9 - q * 0.5, tilt: 0.06, dist: 9 };
}

// ---------- Cada cuadro ----------
const box = new THREE.Vector3(); let placed = "", view = null, last = performance.now();
const project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function frameCamera(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), c = shown($("cruz")), p = shown($("panel"));
  const block = p || c, free = { top: ended ? 20 : MIRA ? 50 : 66, bottom: (!wide && block ? H - block.top + 6 : 8) + (ended ? 0 : 62), left: 8, right: wide && block ? W - block.left + 14 : 8 };
  const w = ended ? guys[(room.places ?? R.places(room.view))[0].seat]?.root.position : null, goal = w ? { x: w.x, y: 1.35, w: 2.7, h: 2.7 } : { x: 0, y: 2.86, w: 5.75, h: 5.75 }; Object.assign(goal, { z: 0, tilt: 0.17, dist: 15 });
  const toma = plano(); if (toma) { view = { ...toma, ...entra.libre }; corte = true; } else if (!view || corte) { view = { ...goal, ...free }; corte = false; } const k = toma ? 0 : 1 - Math.exp(-(calm ? 60 : 5) * dt); for (const [n, v] of Object.entries({ ...goal, ...free })) view[n] += (v - view[n]) * k;
  stage.encuadre({ at: V(view.x, view.y, view.z), width: view.w, height: view.h, tilt: view.tilt, dist: view.dist }, view); camera.updateMatrixWorld();
  const key = `${W}×${H}`; const colW = Math.min(ended ? innerWidth / 3 - 10 : 150, 150, (project(V(1.4, 0, 0.6))[0] - project(V(0, 0, 0.6))[0]) - 5); if (key !== placed) placed = key;
  const piso = !wide && block ? block.top : H; // la etiqueta nunca se sale por abajo ni se mete en los botones
  tags.forEach((g, i) => { let [x, y] = project(V(guys[i].root.position.x, -0.02, 0.62)); if (ended) { const q = enPodio(g.t, x, y); if (!q) return; [x, y] = q; } else g.t.hidden = false; g.t.style.setProperty("--w", `${colW}px`); g.t.style.transform = `translate(${x - colW / 2}px,${Math.min(y, piso - g.t.offsetHeight - 4)}px)`; });
}
let countdown = 9;
/** Lo que dice la pizarra en este momento. */
function tabla() {
  const v = playing() ? room.view : null, t = now(); if (!v || ended || v.phase === "over") return { modo: "texto", texto: ended && room.view ? T("¡Bravo!", "Bravo!") : T("Ohara\u00a0chan dice", "Ohara\u00a0chan Says") };
  const n = v.seq.length, own = v.players[me()], study = v.study ?? 0, end = v.at + n * v.beat;
  if (paused()) return { modo: "texto", texto: room.pausedAt ? T("Pausa", "Paused") : T("¡Sacrificio!", "Sacrifice!") }; // en pausa no se puede memorizar
  if (v.phase === "show" && t < v.at) return { modo: "texto", texto: T("¡Apréndetelo!", "Remember this!") };
  if (v.phase === "show" && t < v.until) { const i = Math.min(n - 1, Math.floor((t - v.at) / v.beat)); return { modo: "escribe", seq: v.seq, n: i + 1, k: Math.min(1, (t - v.at - i * v.beat) / (v.beat * 0.75)), tiempo: t >= end && study ? (v.until - t) / study : null }; }
  if (v.phase === "show" || v.phase === "play") { const all = R.plazo(v), until = v.phase === "play" ? v.until : v.until + all, mias = Boolean(own?.lives); return { modo: "repite", seq: v.seq, mias, n, hechas: mias ? mine.step - (mine.state === "fail" ? 1 : 0) : 0, tiempo: Math.max(0, Math.min(1, (until - t) / all)) }; }
  if (v.phase === "reveal") return { modo: "respuesta", seq: v.seq, mal: own?.lost && mine.r === v.round ? Math.min(n - 1, Math.max(0, mine.state === "fail" ? mine.step - 1 : mine.step)) : -1 };
  return { modo: "texto", texto: v.phase === "empate" ? T("¡Desempate!", "Tiebreak!") : v.again ? T("¡Seguimos!", "Here we go!") : T("¡Mira la pizarra!", "Watch the board!") };
}
/** Quiénes van de nuevo. */
function tied(v) {
  const names = v.players.flatMap((p, i) => (p.lives ? [i === me() ? T("tú", "you") : room.seats[i].name] : [])), last = names.pop();
  return T(`Otra vez: ${names.join(", ")} y ${last}`, `Again: ${names.join(", ")} and ${last}`);
}
function script() {
  const v = playing() ? room.view : null; if (!v || ended) return; const t = now(), own = v.players[me()], round = ronda(v), n = v.seq.length;
  if (paused()) { say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), round); $("cruz").classList.add("no"); return; }
  if (v.phase === "empate") say(tied(v));
  if (v.phase === "intro" || v.phase === "empate") { const left = Math.ceil((v.until - t) / 1000); if (v.phase === "intro") say(v.again ? T("¡Seguimos!", "Here we go!") : u !== null && u < E.repite - 200 ? T("Mira la pizarra…", "Watch the board…") : u !== null && u < E.fin ? T("…y repítelo igual", "…and repeat it") : T("Aprende el patrón y repítelo", "Learn the pattern and repeat it"), v.again ? round : ""); if (left !== countdown && left <= 3 && left > 0) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left; }
  const go = v.phase === "play" || (v.phase === "show" && t >= v.until), i = Math.floor((t - v.at) / v.beat);
  if (v.phase === "show" && !go) {
    say(i < n ? T("Mira la pizarra…", "Watch the board…") : T("¡Memorízalo!", "Memorize it!"), round);
    if (i !== beatAt && i >= 0 && i < n) { beatAt = i; const m = v.seq[i]; captain.gesto(PASOS[m], Math.max(0.2, (v.beat / 1000) * 0.62)); audio.gis(); audio.paso(m); }
    if (i >= n && beatAt < n) { beatAt = n; captain.anima("idle"); audio.efecto("mira"); }
  }
  if (go && v.phase !== "reveal" && v.phase !== "over") {
    if (bar === 0) { bar = 1; captain.anima("idle"); audio.efecto("turno"); audio.volumen(0.26); }
    const until = v.phase === "play" ? v.until : v.until + R.plazo(v);
    const sec = Math.ceil((until - t) / 1000); if (sec !== lastTick && sec <= 3 && sec > 0 && open(v)) audio.efecto("tic"); lastTick = sec;
    say(!own ? T("¡A repetir!", "Repeat!") : !own.lives ? sacri.mirando() ?? T("Mirando…", "Watching…") : mine.state === "done" ? T("¡Lo lograste!", "You got it!") : mine.state === "fail" ? T("¡Ese no era!", "Wrong move!") : T("¡Te toca, repite!", "Your turn, repeat!"), round, Boolean(open(v)));
    // Una jugada que se perdió en el camino se vuelve a mandar: la sala ignora las repetidas.
    if (own && mine.r === v.round && own.state === "ok" && own.step < mine.step && Date.now() - mine.at > 700) { mine.at = Date.now(); for (let k = own.step; k < mine.step; k++) if (mine.sent[k]) sala.jugada(mine.sent[k]); }
  }
  if (v.phase === "reveal") say(round, "");
  $("cruz").classList.toggle("no", !open(v) && !(u >= E.repite - 220 && u < E.fin)); $("paso").textContent = own?.lives && go ? `${mine.step}/${n}` : "";
}
function loop(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; requestAnimationFrame(loop); if (!room || !crew) return;
  entrada(playing() ? room.view : null, now()); script(); frameCamera(dt); pizarra.pinta((!paused() && muestra()) || tabla(), dt); for (const g of guys) g.update(dt); captain.update(dt); if (glow.visible) { glow.scale.setScalar(1 + (calm ? 0 : Math.sin(t / 260) * 0.05)); glow.visible = !ended; } sacri.pinta(dt); stage.pintar(dt);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);

/** En este aparato, sin internet: las mismas reglas y tres que juegan solos (solo para ver el juego). */
function demo() {
  const n = 4, own = HASH.has("ver") ? -1 : 0, m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: ["@tu", "@roy", "@ana", "@beto"].map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  const s = R.create(n, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Date.now() + 300, { mode: HASH.get("modo"), lives: Number(HASH.get("vidas")), sac: sacDePrueba() }), r0 = Number(HASH.get("ronda")) || 0, send = () => { m.status = s.over ? "done" : "playing"; m.view = JSON.parse(JSON.stringify(R.view(s))); m.places = R.places(s); estado({ ...m }); }, solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || HASH.has("solo")));
  if (r0 > 1) s.level = r0 - 1; // para revisar una ronda larga
  sala = { jugada: (d) => { if (R.move(s, own, d, Date.now())) send(); }, ahora: () => Date.now(), salir() {} };
  setInterval(() => { const t = Date.now(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } solos(s, t, (i, d) => { const va = R.move(s, i, d, t); any ||= va; return va; }); if (sacri.prueba(R, s, t) || any) send(); }, 40);
  estado(m); send();
}
(async () => {
  try {
    progress(20); const base = new URL("./", import.meta.url).href, [c] = await Promise.all([cargar(stage.grad).then((x) => (progress(60), x)), stage.escenario("cubierta", base).then(() => progress(80)), document.fonts.load('40px "Lilita One"', "¡Pizarra!").catch(() => {})]); pizarra = crearPizarra(scene); captain = c.crear({ color: COLORES[0] }); captain.root.position.set(0, 1.95, -3.1); captain.root.scale.setScalar(0.8); scene.add(captain.root); c.listo(stage.renderer);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await stage.calienta(crew, [captain, ...guys]); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__dice = { get room() { return room; }, get guys() { return guys; }, get captain() { return captain; }, stage, press };
