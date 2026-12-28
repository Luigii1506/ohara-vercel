// «Cacería en Thriller Bark»: dibujo, control y sonido. Las reglas (las mismas de la sala) están en caceria-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&lag=160][&bucle=1][&ya=1][&ola=4][&a=@uno,@dos]   en este aparato, sin guardar nada, contra los que juegan solos
// Tocar un murciélago = dispararle. Tu tiro se ve al instante: `eco` = lo que mandó la sala + los tiros que todavía no cuenta, contados aquí con la MISMA
// cuenta (`resuelve`). El marcador sale de ahí y siempre termina siendo el de la sala.
import * as THREE from "three";
import * as REGLAS from "./caceria-reglas.js";
import * as audio from "./caceria-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo, PISO, TERRAZA } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Z = V(0, 0, 1), X = V(1), Y = V(0, 1), PI = Math.PI, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
const CONFETI = ["#ffc53a", "#a77bff", "#ff6f9e", "#5be0a0", "#ffffff"], CHISPA = '<path d="M13.500 1.500 4 14h6l-2 8.500L19.500 9h-6.500z"/>', CORONA = '<path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/>', svg = (d, c = "") => `<svg class="${c}" viewBox="0 0 24 24" stroke-linejoin="round">${d}</svg>`;
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62, ZC = 1.05, { NORMAL, DORADO, RELAMPAGO, BOMBA, FANTASMA, GIGANTE, W, H } = REGLAS;
let mundo, crew, moria, perona, dobles = [], guys = [], mio, podio = [], shake = 0;
const LANES = { 1: [0], 2: [-1.05, 1.05], 3: [-1.65, 0, 1.65], 4: [-2.02, -0.68, 0.68, 2.02] };
/** Dónde se para cada quien: en el desempate, los que juegan van al centro. */
const sitio = (v, i) => { const n = v?.players.length ?? guys.length, van = v?.extras ? v.players.flatMap((p, k) => (p.juega ? [k] : [])) : null; return van?.includes(i) ? LANES[van.length][van.indexOf(i)] : LANES[n][i]; };
const sombraG = new THREE.CircleGeometry(0.38, 28).rotateX(-PI / 2), sombraM = new THREE.MeshBasicMaterial({ color: "#120a22", transparent: true, opacity: 0.45, depthWrite: false }), sombra = () => { const m = new THREE.Mesh(sombraG, sombraM); m.renderOrder = 2; m.visible = false; scene.add(m); return m; };
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a1 = V(), a2 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], fichas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** `eco` = el estado como queda contando ya todos los tiros que se conocen · `mios` = los que la sala todavía no me confirma · `pintado` = la hora de lo que se ve. */
let eco = null, mios = [], miN = 0, pintado = 0, racha = 0; const dichos = new Map();
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO ? -1 : me());
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };

const muneco = (g, i) => { g.root.scale.setScalar(SIZE); scene.add(g.root); const r = mundo.resortera(); r.position.set(0, 0.98, 0.72); r.scale.setScalar(0.95); g.root.add(r); return Object.assign(g, { i, sling: r, sombra: sombra(), gira: 0, tiro: -9e9, x: 0, brinco: 0, cae: -9e9, fuera: false, mirax: 0 }); };
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root, g.sombra); $("tags").replaceChildren(); $("marca").replaceChildren(); guys = []; tags = []; fichas = [];
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: TRAJES.cazador.ropa }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: svg(CORONA, "corona") + svg(CHISPA, "chispa") }); f.children[0].after(nombre(own ? T("TÚ", "YOU") : s.name)); f.append(el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
  const b = room.seats.map((s, j) => { if (j === me()) return null; const q = el("button", { type: "button", innerHTML: svg(CHISPA) }); q.append(nombre(s.name)); q.style.setProperty("--c", color(j)); q.dataset.j = j; q.setAttribute("aria-label", T(`Rayo a ${s.name}`, `Bolt at ${s.name}`)); q.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); avienta(j); }); q.addEventListener("click", (e) => e.detail === 0 && avienta(j)); return q; }).filter(Boolean);
  $("pad").replaceChildren(el("b", { textContent: T("¡Traes un rayo! ¿A quién?", "You have a bolt! Who gets it?") }), el("div", {}, ...b), el("i")); if (me() >= 0) mio.material.color.set(color(me())).lerp(new THREE.Color("#ffffff"), 0.35);
}

// ---------- Textos ----------
let said = ""; function say(text, small = "", clase = "") { const k = text + small + clase; if (k === said) return; said = k; $("say").hidden = !text; $("say").className = clase; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at), p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techo() + 40, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 14) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = [];
const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techo() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techo = () => { if (innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine")) return 8; return $("marca").getBoundingClientRect().bottom; };
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan a los pocos segundos, con sus puntos. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, tramo: ["unos segundos", "for a few seconds"], regreso: () => T("Regresas en unos segundos, con tus puntos", "You're back in a few seconds, points and all"), suelta: (i) => { guys[i].sling.visible = guys[i].sombra.visible = false; }, esconde: (i) => { guys[i].sling.visible = guys[i].sombra.visible = false; guys[i].fuera = true; if (i === me()) mio.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com​/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Toca los murciélagos para dispararles. Los dorados valen 5. Los de rayo te dan uno para tus rivales. ¡No toques las bombas! Mientras empieza, practica.", "Tap the bats to shoot them. Golden ones are worth 5. Lightning ones give you a bolt for your rivals. Don't touch the bombs! Practice while you wait.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "punto" : "puntos"}`, `${p.score} ${p.score === 1 ? "point" : "points"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = rank[1]?.score === won.score;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: T("Con los mismos puntos gana quien los juntó primero", "Same points: whoever got there first wins") })] : []), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "tizne", "vida", "say", "marca", "big"]) $(id).hidden = true; $("panel").hidden = false; said = ""; mio.visible = false; entra.destello("#ffe9b0", 0.7); view = null; mundo.limpia();
  // Cada quien en su piedra, por lugar: quien ganó baila con el dorado encima, y Moria llora en su terraza.
  rank.forEach((p, k) => { const g = guys[p.seat], h = [1.15, 0.72, 0.42, 0.22][k], x = [-0.35, -1.78, 1.02, 2.14][k]; podio.push(mundo.piedra(h)); podio.at(-1).position.set(x, 0, 0.4); g.podio = V(x, h, 0.4); g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(SIZE); g.root.rotation.set(0, [0, 0.25, -0.25, -0.4][k], 0); g.sling.visible = g.sombra.visible = false; g.anima(k ? (k === 3 ? "sit" : "wave") : "dance"); g.cara(k ? (k === 3 ? "cry" : "open") : "happy"); });
  audio.ponte("calma"); audio.tension(0); audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => { brillos(V(0, 2.6, 0.9), 24, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }); for (let i = 0; i < 4; i++) mundo.dibujo("moneda", V(0, 1.9, 0.9), { de: 0.34, a: 0.3, vida: 1.4, gira: 6, v: V((Math.random() - 0.5) * 5, 3 + Math.random() * 2.5, 0), cae: 8 }); }, k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { guys[i]?.gesto("arriba", 0.5); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); const v = m.view, id = `${v.phase}${v.ola}·${v.extras}`; if (seenPhase !== id) { const nueva = seenPhase; seenPhase = id; phase(v, nueva); } rehaz();
}
/** Llegó solo un tiro: basta para verlo salir. */
function pedacito({ tiro }) { const v = playing() ? room.view : null, p = v?.players[tiro.i]; if (!p || v.phase !== "play" || tiro.n <= p.n) return; p.n = tiro.n; R.mete(v, tiro); rehaz(); }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); }
function phase(v, antes) {
  countdown = 9; tags.forEach((t) => t.classList.remove("out")); mios = []; if (v.phase === "play") { dichos.clear(); racha = 0; }
  if (v.phase === "cuenta" || v.phase === "fin") mundo.bandada([], 0); if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Cuenta aquí, ya, todos los tiros que se conocen (los de todos y los míos que la sala aún no confirma). El último golpe del gigante espera a la sala. */
const FALSA = 1000;
function rehaz() {
  const v = room.view; eco = structuredClone(v); if (v.phase !== "play" && v.phase !== "fin") return; const i = me(); if (i >= 0) { miN = Math.max(miN, v.players[i].n); mios = mios.filter((q) => q.n > v.players[i].n); for (const q of mios) R.mete(eco, { ...q }); }
  const g = eco.bats.find((b) => b.k === GIGANTE && b.m === null); if (g) g.v += FALSA; R.resuelve(eco, Infinity); if (g) g.v = Math.max(1, g.v - FALSA); novedades(eco, guys, color);
}
/** Lo que acaba de pasar con cada tiro: se ve y se oye una vez. Si la sala dice otra cosa (alguien fue antes), se corrige. */
function novedades(v, gs, tinte) {
  const t = pintado || now(); for (const h of v.hechos) {
    const key = `${gs === dobles ? "m" : v.ola}·${h.i}·${h.n}`, antes = dichos.get(key), yo = gs === guys && h.i === propio(); if (antes && antes.k === h.k && antes.robo === h.robo && Boolean(antes.fin) === Boolean(h.fin)) continue; dichos.set(key, h); if (!vivo || t - h.t > 1300) continue; const at = a1.set(h.x, h.y + PISO, 0.2).clone();
    if (antes) { if (yo && antes.k !== null && h.k === null && h.robo !== undefined) robaron(h, at); if (h.fin) ultimo(h, at, yo, tinte(h.i)); continue; }
    if (h.nada) continue; tiro(gs[h.i], at, tinte(h.i), yo);
    if (h.k === null) { if (h.robo !== undefined) { if (yo) robaron(h, at); } else { mundo.falla(at, tinte(h.i)); if (yo) { racha = 0; audio.efecto("falla"); } } continue; }
    if (h.fin) { ultimo(h, at, yo, tinte(h.i)); continue; } const c = tinte(h.i), clase = yo ? "yo" : MIRA || propio() < 0 || gs === dobles ? "" : "chico"; mundo.revienta(h.k, at, c, yo || clase === "");
    if (h.k === BOMBA) { pop(h.d ? String(h.d).replace("-", "−") : T("¡Pum!", "Boom!"), at, yo || !clase ? "malo" : "chico", c); audio.efecto(yo || !clase ? "bomba" : "bombajena"); if (yo) { racha = 0; shake = 1.2; navigator.vibrate?.([120, 40, 120]); } }
    else if (h.k === FANTASMA) { if (yo) { racha = 0; navigator.vibrate?.(80); } audio.efecto("fantasma"); }
    else { pop(`+${h.d}`, at, h.k === DORADO && (yo || !clase) ? "oro" : clase, h.k === DORADO ? null : c); if (yo) { racha++; navigator.vibrate?.(h.k === DORADO ? [20, 30, 40] : 14); } audio.efecto(h.k === DORADO ? (yo || !clase ? "oro" : "oroajeno") : yo || !clase ? "pega" : "pegan", racha); if (h.k === RELAMPAGO && (yo || !clase)) audio.efecto("carga"); if (h.k === DORADO) shake = Math.max(shake, yo ? 0.45 : 0.15); }
  }
}
const robaron = (h, at) => { racha = 0; pop(T(`¡${arroba(h.robo)} fue antes!`, `${arroba(h.robo)} was faster!`), at, "robo"); audio.efecto("robo"); };
function ultimo(h, at, yo, c) { const b = room.view.bats?.find((q) => q.k === GIGANTE), p = b ? R.pos(b, h.t) : { x: 0, y: H / 2 }; const q = V(p.x, p.y + PISO, 0.3); mundo.lluvia(q, c); pop(`+${h.d}`, at, "ultimo"); audio.efecto("cae"); audio.ponte("nada"); shake = 1.6; entra.destello("#ffe9b0", 0.7); navigator.vibrate?.(yo ? [60, 40, 60, 40, 200] : 80); }
function tiro(g, at, c, yo) { if (!g) return; const de = g.sling.visible ? g.sling.getWorldPosition(a2).clone() : a2.copy(g.root.position).setY(0.9).clone(); de.y += 0.12; g.tiro = performance.now(); g.mirax = at.x; mundo.rayo(de, at, { color: c, grosor: yo ? 0.085 : 0.055, vida: 0.15, quiebra: 0, punta: true }); mundo.dibujo("mira", at.clone().setZ(0.4), { de: yo ? 0.95 : 0.8, a: yo ? 0.6 : 0.52, vida: MIRA ? 0.5 : 0.28, giro: 0, color: c, orden: 13 }); audio.efecto(yo || MIRA ? "tiro" : "ajeno"); }

// ---------- Tocar = disparar ----------
const rayoM = new THREE.Raycaster(), plano0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), dedo = new THREE.Vector2(); let avisado = 0;
/** De la pantalla al cielo donde vuelan. */
function donde(cx, cy) { dedo.set((cx / innerWidth) * 2 - 1, 1 - (cy / innerHeight) * 2); rayoM.setFromCamera(dedo, camera); const p = rayoM.ray.intersectPlane(plano0, V()); return p ? { x: p.x, y: p.y - PISO } : null; }
function toca(cx, cy) {
  const p = donde(cx, cy); if (!p) return; if (!playing()) return practica(p); if (propio() < 0 || MIRA || ended || paused()) return; const v = eco, own = v?.players[me()]; if (!v || v.phase !== "play" || !own.in || real() < v.wait || p.y < -0.45) return;
  const t = pintado; if (R.tirado(own, t)) return; if (t < own.listo - 40) { if (performance.now() - avisado > 160) { avisado = performance.now(); audio.efecto("vacio"); mundo.dibujo("aro", V(p.x, p.y + PISO, 0.35), { de: 0.34, a: 0.24, vida: 0.14, color: "#cfc4f5", alpha: 0.6 }); } return; }
  const q = { n: ++miN, p: [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100], t }; mios.push({ i: me(), n: q.n, x: q.p[0], y: q.p[1], t, o: t }); sala.jugada(q); rehaz();
}
let aventado = 0; function avienta(j) { audio.abrir(); if (propio() < 0 || MIRA || ended || paused() || performance.now() - aventado < 350) return; const v = eco, own = v?.players[me()]; if (!own?.rayos || v.phase !== "play" || !R.blanco(v, me(), j, now()) || R.tirado(own, now())) return audio.efecto("vacio"); aventado = performance.now(); sala.jugada({ r: j, t: now() }); audio.efecto("apunta"); navigator.vibrate?.(20); }
addEventListener("pointerdown", (e) => { if (e.button > 0 || e.target.closest?.("#mute,a,#panel,#load,#sacri,#pad button,#sonidos")) return; e.preventDefault(); audio.abrir(); toca(e.clientX, e.clientY); }, { passive: false });
const TECLAS = { Digit1: 0, Digit2: 1, Digit3: 2 }; addEventListener("keydown", (e) => { if (!(e.code in TECLAS) || e.repeat || e.metaKey || e.ctrlKey || $("pad").hidden) return; const b = $("pad").querySelectorAll("button")[TECLAS[e.code]]; if (b) avienta(Number(b.dataset.j)); }); // con teclado: 1, 2, 3 = a quién

// ---------- Practicar mientras llegan los demás ----------
let suelto = []; const NIV = 2;
function practica(p) {
  const g = guys[me()]; if (!g || MIRA) return; const t = performance.now(); if (t - g.tiro < R.RECARGA) return; const at = V(p.x, p.y + PISO, 0.2); tiro(g, at, color(me()), true); const b = suelto.find((q) => R.vuela(q, t) && Math.hypot(R.pos(q, t).x - p.x, R.pos(q, t).y - p.y) < R.radio(q, NIV)); if (b) { b.m = t; mundo.revienta(b.k, at, color(me())); racha++; audio.efecto(b.k === DORADO ? "oro" : "pega", racha % 11); pop(b.k === DORADO ? "+5" : "+1", at, b.k === DORADO ? "oro" : "yo"); } else { racha = 0; mundo.falla(at, color(me())); audio.efecto("falla"); }
}
function ensayando(t) { suelto = suelto.filter((b) => b.m === null && t < b.at + b.dur); if (suelto.length < 3 && Math.random() < 0.02) { const s = Math.random() < 0.5 ? 1 : -1; suelto.push({ id: 1e6 + Math.random(), k: Math.random() < 0.2 ? DORADO : NORMAL, at: t, dur: 4200, x0: -s * 3.5, x1: s * 3.5, y0: 1.2 + Math.random() * 2.6, y1: 1.2 + Math.random() * 2.6, ax: 0, fx: 0, ay: 0.3, fy: 1, d: 0, m: null, por: null }); } return suelto; }

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): la mansión con el nombre · Moria y su sombra · Perona · una jugada de muestra y 3, 2, 1. */
const E = { moria: R.TOMAS.lugar, perona: R.TOMAS.lugar + R.TOMAS.moria, muestra: R.TOMAS.lugar + R.TOMAS.moria + R.TOMAS.perona }, entra = crearEntrada(); let u = null;
/** La muestra: el azul se gana el dorado (`M1`) → el rojo le da al de rayo (`M2`), se lo avienta (`M3`) → y una bomba que no se toca (`M4`). Pinta lo mismo que una partida. */
const M1 = 1500, M2 = 3150, M3 = 3550, M4 = 4750, MFIN = 5950;
function ensayo(m, t) {
  const t0 = t - m, b = (o) => ({ ax: 0, fx: 0, ay: 0.2, fy: 1, d: 0, m: null, por: null, ...o }), bats = [b({ id: -1, k: DORADO, at: t0 - 100, dur: 3000, x0: -3.2, x1: 3.2, y0: 2.6, y1: 3.4, m: m >= M1 ? t0 + M1 : null }), b({ id: -2, k: RELAMPAGO, at: t0 + 1750, dur: 2900, x0: 3.2, x1: -3.2, y0: 3.4, y1: 2.6, m: m >= M2 ? t0 + M2 : null }), b({ id: -3, k: BOMBA, at: t0 + M4 - 600, dur: 2900, x0: -3.4, x1: 3.4, y0: 2.2, y1: 2.9 }), b({ id: -4, k: NORMAL, at: t0 + 200, dur: 4000, x0: 3.3, x1: -3.3, y0: 1, y1: 1.5 }), b({ id: -5, k: NORMAL, at: t0 + 2300, dur: 3900, x0: -3.3, x1: 3.3, y0: 4.3, y1: 4 })], p = () => ({ in: true, juega: true, score: 0, rayos: 0, listo: 0, stuns: [], inm: 0 });
  const hechos = [[M1, 1, 0, DORADO, 5], [M2, 0, 1, RELAMPAGO, 1]].filter(([at]) => m >= at).map(([at, i, k, tipo, d]) => { const q = R.pos(bats[k], t0 + at); return { i, n: at, x: q.x, y: q.y, t: t0 + at, k: tipo, d }; }), players = [p(), p()]; players[1].stuns.push({ de: t0 + M3 + R.CAE, a: t0 + M3 + R.CAE + R.RAYO, k: RELAMPAGO, por: 0 });
  return { phase: "play", at: t0, wait: 0, until: t + 9e3, level: 2, ola: 0, extras: 0, sac: null, bats, tiros: [], hechos, truenos: m >= M3 ? [{ i: 0, j: 1, at: t0 + M3 }] : [], players };
}
function entrada(v, t) {
  u = entra.va(v, t, R.INTRO); if (u === null) { for (const g of dobles) g.root.visible = g.sombra.visible = false; return; }
  entra.pinta(u, { cine: E.muestra, titulo: { de: 300, a: E.moria - 100, chico: T("Cacería en", "The hunt at"), grande: "Thriller Bark" }, fichas: [{ de: E.moria + 250, a: E.perona - 80, chico: T("Su sombra se vuelve murciélagos", "His shadow turns into bats"), grande: "Gecko Moria" }, { de: E.perona + 120, a: E.muestra - 80, chico: T("¿Quién tiene mejor puntería?", "Who's the best shot?"), grande: "Perona", der: true }] });
  if (entra.pasa("campana", u, 250)) audio.efecto("campana"); if (entra.pasa("moria", u, E.moria)) { entra.destello("#c9b8ff", 0.5); } if (entra.pasa("risa", u, E.moria + 250)) audio.efecto("risa"); if (entra.pasa("suelta", u, E.moria + 1100)) { audio.efecto("bandada"); mundo.late(); shake = 0.7; } if (entra.pasa("perona", u, E.perona)) entra.destello("#ffc9e4", 0.4); if (entra.pasa("horo", u, E.perona + 300)) audio.efecto("horo"); if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffe9b0", 0.4); dichos.clear(); suena.clear(); }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, R.INTRO - 2100 + k * 700)) { big(String(3 - k), 0.65); audio.efecto("cuenta"); }
}

// ---------- La gente ----------
const LLANTO = [T("Quiero ser una papa…", "I want to be a potato…"), T("Soy menos que un calcetín…", "I'm less than a sock…"), T("Perdón por apuntar…", "Sorry for aiming…"), T("Que gane el murciélago…", "Let the bat win…")];
const cabeza = (g, out = V()) => out.copy(g.root.position).setY(g.root.position.y + 1.2);
/** La pose de apuntar: los dos brazos al frente y la resortera arriba. `k` = qué tan estirada. */
function apunta(g, k, dx) { turn(g, "upperL", X, -1.32); turn(g, "upperR", X, -1.02 - k * 0.12); turn(g, "upperL", Y, -0.42); turn(g, "upperR", Y, 0.5 + k * 0.2); turn(g, "foreR", X, -0.55 - k * 0.5); turn(g, "head", X, -0.2); g.sling.rotation.set(-0.36, 0, -dx * 0.05); }
function gente(gs, v, t, ms, dt) {
  const muestra = gs === dobles, e = v ? t - v.at : 0, top = v ? Math.max(...v.players.map((p) => p.score)) : 0;
  gs.forEach((g, i) => {
    const p = v?.players[i], own = !muestra && i === propio(); if (p && !p.in && v.sac && !p.regresa && volo(v, i)) return; // lo mueve (o ya se lo llevó) el sacrificio
    const esta = !p || p.in || !p.vuelve; if (p?.vuelve && p.in && g.fuera) { g.fuera = false; g.cae = ms; audio.efecto("regresa"); } if (p && !p.vuelve) g.fuera = false; g.root.visible = g.sombra.visible = g.sling.visible = esta; if (!esta) return;
    const fuera = v?.extras && !p.juega, x = v ? sitio(v, i) : LANES[gs.length][i], st = p && v.phase === "play" ? R.tirado(p, t) : null, desde = ms - g.tiro; g.x += (x - g.x) * Math.min(1, dt * 7); if (!g.puesto) { g.puesto = true; g.x = x; } let y = 0, anim = "idle", cara = "open", rx = 0, arma = true, px = g.x, z = fuera ? 0.2 : ZC;
    const cae = clamp((ms - g.cae) / 480); if (cae < 1) { y = (1 - cae * cae) * 7; anim = "panic"; cara = "ouch"; arma = false; } else if (g.cae > 0 && !g.polvo) { g.polvo = true; mundo.humo(V(px, 0.15, z + 0.2), 6, { size: 0.8, vida: 0.6, spread: 1.6, up: 0.3, de: "polvo" }); shake = Math.max(shake, 0.4); } if (cae < 1) g.polvo = false;
    if (!v) { const h = clamp((ms - g.brinco) / 420); y = h < 1 ? Math.sin(PI * h) * 0.5 : 0; cara = room.seats[i].here ? "happy" : "wink"; }
    else if (fuera) { anim = "wave"; cara = "happy"; arma = false; }
    else if (v.phase === "cuenta" || v.phase === "fin") { const va = p.score === top && top > 0; anim = va ? "dance" : "cheer"; cara = va ? "happy" : "open"; arma = false; }
    else if (v.phase === "empate") { cara = "cat"; }
    else if (st) {
      const q = t - st.de; arma = false; if (st.k === FANTASMA) { anim = "sit"; cara = "cry"; rx = 0.16; if (q > 150) globo(`f${i}${st.de}`, LLANTO[(i + Math.floor(st.de / 97)) % LLANTO.length], cabeza(g), "llora"); }
      else { anim = q < 420 ? "panic" : "sit"; cara = q < 420 ? "ouch" : "cry"; if (!calm) px += Math.sin(ms / 17 + i) * 0.035 * Math.max(0, 1 - q / 700); if (Math.random() < dt * 9) mundo.dibujo("hollin", cabeza(g).add(V((Math.random() - 0.5) * 0.5, -0.1, 0.2)), { de: 0.18, a: 0.46, vida: 0.8, v: V((Math.random() - 0.5) * 0.4, 1.1, 0), alpha: 0.85 }); }
    } else { cara = desde < 260 ? "cat" : p.rayos ? "stars" : "open"; }
    const meta = arma ? clamp((g.mirax - px) * 0.2, -0.55, 0.55) : 0; g.gira += (meta - g.gira) * Math.min(1, dt * 16); if (arma) y += Math.max(0, Math.sin(clamp(desde / 170) * PI)) * 0.05; g.root.position.set(px, y, z); g.root.rotation.set(rx, g.gira, 0); g.root.scale.setScalar(SIZE); g.anima(anim); g.cara(cara); g.update(dt);
    g.sling.visible = arma; if (arma) { const listo = !p || own || muestra || !v ? clamp((desde - 90) / (R.RECARGA - 110)) : clamp((desde - 90) / 280); apunta(g, listo, g.mirax - px); g.sling.userData.jala(desde < 90 ? 0 : listo, desde > 120); }
    g.sombra.position.set(px, 0.02, z); g.sombra.material.opacity = 0.45; if (p?.rayos && v.phase === "play" && Math.random() < dt * 12) { const a = cabeza(g).add(V((Math.random() - 0.5) * 0.9, -0.4 + Math.random() * 0.6, 0.3)); mundo.rayo(a, a.clone().add(V((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, 0)), { color: "#fff04a", grosor: 0.03, vida: 0.1, quiebra: 0.12 }); }
  });
  const yo = muestra ? null : guys[propio()]; mio.visible = Boolean(yo?.root.visible) && !sacri.activo() && !ended; if (mio.visible) mio.position.set(yo.root.position.x, 0.03, yo.root.position.z);
}
const volo = (v, i) => v.sac && (v.sac.a === i || v.sac.b === i);
/** Los rayos que se avientan: primero avisan (zumba y se junta la nube) y luego caen. */
function truenos(v, gs, t) {
  for (const q of v.truenos ?? []) {
    const k = `${gs === dobles ? "m" : ""}r${q.i}${q.j}${Math.round(q.at / 50)}`, e = t - q.at, de = gs[q.i], a = gs[q.j]; if (!de || !a) continue; const yo = gs === guys && q.j === propio();
    if (al(`${k}a`, e, 0)) { mundo.rayo(cabeza(de), V(de.root.position.x + (a.root.position.x - de.root.position.x) * 0.4, 7.5, 0.6), { color: "#5fe4ff", grosor: 0.1, vida: 0.3, quiebra: 0.3 }); audio.efecto("silba"); if (gs === guys) globo(k, "", cabeza(a)); }
    if (e >= 0 && e < R.CAE && Math.random() < 0.5) mundo.dibujo("hollin", V(a.root.position.x + (Math.random() - 0.5) * 0.9, 2.1, ZC), { de: 0.5, a: 0.8, vida: 0.4, alpha: 0.8 });
    if (al(`${k}b`, e, R.CAE)) { mundo.trueno(cabeza(a, a1).setZ(ZC + 0.2).clone().setY(0.85)); audio.efecto("trueno"); shake = Math.max(shake, yo ? 1.5 : 0.7); if (yo || gs === dobles || propio() < 0) entra.destello("#dff6ff", yo ? 0.85 : 0.35); if (yo) navigator.vibrate?.([200, 50, 120]); }
    if (gs === guys && !yo && e > R.CAE && e < R.CAE + 1500) globo(k, q.i === me() ? T("¡Tu rayo!", "Your bolt!") : T(`¡Rayo de ${arroba(q.i)}!`, `Bolt from ${arroba(q.i)}!`), cabeza(a), "rayo");
  }
}

// ---------- Moria y Perona ----------
function gigante(v, t, ms, dt) {
  const e = v ? t - v.at : 0, g = moria; g.root.visible = true; const S = 1.62, intro = u !== null, sale = v?.phase === "play" && e < 1100 || (intro && u > E.moria + 900 && u < E.perona); let y = 0, anim = "idle", cara = "cat"; if (sale) { anim = "cheer"; cara = "happy"; y = Math.abs(Math.sin(ms / 110)) * 0.12; } else if (v?.phase === "fin" || ended) { anim = "sit"; cara = "cry"; if (vivo && Math.random() < dt * 6) mundo.dibujo("lagrima", V(TERRAZA.x + (Math.random() < 0.5 ? -0.75 : 0.75), TERRAZA.y + 2.0, TERRAZA.z + 1.4), { de: 0.4, a: 0.5, vida: 0.8, giro: 0, v: V((Math.random() - 0.5) * 2, 1.7, 0), cae: 6 }); } else if (v?.phase === "play" && ms - moria.enojo < 900) { anim = "panic"; cara = "ouch"; }
  g.root.scale.setScalar(S); g.root.position.set(TERRAZA.x, TERRAZA.y + y, TERRAZA.z); g.root.rotation.set(0.12, Math.sin(ms / 2100) * 0.12, 0); g.anima(anim); g.cara(cara); g.update(dt); if (v?.phase === "play" && v.bats.some((b) => b.k === DORADO && b.m !== null && t - b.m < 80 && t >= b.m)) moria.enojo = ms;
}
function dama(v, t, ms, dt) {
  const g = perona, e = v ? t - v.at : 0; let ve = false, x = 0, y = 3.6, z = 0.3, esc = 0.92, anim = "idle", cara = "happy", rot = 0; if (u !== null) { if (u >= E.perona && u < E.muestra) { ve = true; const m = u - E.perona; y = 2.6 + (1 - brinco(m / 600)) * 4; esc = 1.02; rot = Math.sin(m / 700) * 0.14; anim = m > 800 ? "wave" : "idle"; if (m > 500 && m < 2300) globo("h0", "¡Horo horo horo!", cabeza(g).setY(g.root.position.y + 2.25)); } }
  else if (v && ["cuenta", "empate"].includes(v.phase) && !ended) { ve = true; const dura = v.until - v.at, sale = clamp((e - dura + 700) / 600); y = 3.5 + (1 - brinco(e / 500)) * 5 + sale * sale * 6; anim = "cheer"; if (e > 350 && sale === 0) globo(`p${v.ola}${v.phase}`, dice(v), cabeza(g).setY(g.root.position.y + 2.05), "grande"); if (al(`p${v.ola}${v.phase}`, e, 250)) audio.efecto("horo"); }
  g.root.visible = ve; if (!ve) return; g.root.scale.setScalar(esc); g.root.position.set(x, y + Math.sin(ms / 520) * 0.07, z); g.root.rotation.set(0.04, rot, Math.sin(ms / 830) * 0.05); g.anima(anim); g.cara(cara); g.update(dt); turn(g, "legL", X, 0.35); turn(g, "legR", X, 0.55);
}
/** Perona dice quién va ganando: sale del marcador, tal cual. */
function dice(v) { const top = Math.max(...v.players.map((p) => p.score)), van = v.players.flatMap((p, i) => (p.score === top ? [i] : [])); if (v.phase === "empate") return T(`¡Empate! Un dorado: quien le dé, gana`, `It's a tie! One golden bat: hit it and you win`); return !top ? T("¿Nadie le atina a nada?", "Nobody can aim?") : van.length > 1 ? T(`¡Van empatados con ${top}!`, `Tied at ${top}!`) : van[0] === propio() ? T(`¡Vas ganando con ${top}!`, `You're winning with ${top}!`) : T(`¡Va ganando ${arroba(van[0])} con ${top}!`, `${arroba(van[0])} is winning with ${top}!`); }

/** Los que están en el aire a esta hora, en medidas del mundo. */
function enElAire(v, t) {
  const out = []; for (const b of v.bats) { if (b.m !== null && t >= b.m) continue; if (t < b.at || t > b.at + b.dur) continue; const p = R.pos(b, t), q = R.pos(b, t + 60); out.push({ id: b.id, k: b.k, x: p.x, y: p.y + PISO, vx: (q.x - p.x) / 0.06, edad: t - b.at, dentro: b.k === GIGANTE || (Math.abs(p.x) <= W + 0.15 && p.y >= -0.1), golpe: b.g ? clamp(1 - (t - b.g) / 180) : 0, talla: R.radio({ k: NORMAL }, v.level) / 0.62 }); } return out;
}
function escena(v, t, ms, dt) {
  const m = u === null ? -1 : u - E.muestra, mv = m >= 0 ? ensayo(Math.min(m, MFIN), t) : null; if (u !== null) for (const g of guys) g.root.visible = g.sombra.visible = false;
  if (ended && guys[0]?.podio) guys.forEach((g) => g.update(dt)); else if (mv) { novedades(mv, dobles, (i) => ["#e23b32", "#2f8df0"][i]); gente(dobles, mv, t, ms, dt); truenos(mv, dobles, t); } else if (u === null) gente(guys, v, t, ms, dt);
  mundo.apaga(ended ? 0.2 : mv || !v || (u === null && v.phase !== "cuenta") ? 0.5 : 0, dt); if (u !== null) mio.visible = false; if (!ended) mundo.bandada(mv ? (m < MFIN ? enElAire(mv, t) : []) : !v ? enElAire({ bats: ensayando(ms), level: NIV }, ms) : u === null && v.phase === "play" ? enElAire(v, t) : u !== null && u > E.moria + 1000 && u < E.perona ? soltados(u - E.moria - 1000) : [], ms); else mundo.bandada([{ id: -99, k: GIGANTE, x: guys[ganador()]?.podio?.x ?? 0, y: 3.55 + Math.sin(ms / 500) * 0.12, vx: 0, edad: 9e3, dentro: true, talla: 0.42 }], ms);
  if (v && u === null && v.phase === "play") truenos(v, guys, t); gigante(v, t, ms, dt); dama(v, t, ms, dt);
}
const ganador = () => (room.places ?? R.places(room.view))?.[0]?.seat ?? 0;
/** En la toma de Moria: la parvada que sale de su sombra hacia la cámara. */
const soltados = (m) => Array.from({ length: 9 }, (_, i) => { const k = clamp((m - i * 70) / 1500), a = i * 2.4; return { id: -200 - i, k: i === 4 ? DORADO : i === 7 ? RELAMPAGO : NORMAL, x: Math.cos(a) * k * k * 5, y: TERRAZA.y + 1.4 + Math.sin(a) * k * 3 - k * k * 1.6, vx: Math.cos(a) * 3, edad: k * 1500, dentro: k > 0 && k < 1, talla: 0.7 + k * 0.7 }; });

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V();
const ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
function toma(v, t) {
  if (ended) return { x: 0, y: 1.75, z: 0.3, w: 5.7, h: 4.1, tilt: 0.05, dist: 13, e: 9 }; const f = v && sacri.foco(); if (f) return { x: 0, y: f.de === "b" ? 2.4 : 1.6, z: 0.8, w: 5.7, h: f.de === "b" ? 5.6 : 4, tilt: 0.05, dist: 13, e: 6 };
  return { x: 0, y: 3.45, z: 0, w: W * 2 + 0.25, h: 6.85, tilt: 0.02, dist: 14, e: 6 };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra) return null; const libre = entra.libre, k = ancho();
  if (u < E.moria) { const q = calm ? 0.7 : paso(u, 0, E.moria); return { x: 1.2 - q * 1.2, y: 8.4 - q * 1.6, z: -4, w: 14 - q * 3.4, h: 17 - q * 4.4 - k * 3, tilt: -0.05 + q * 0.03, yaw: 0.28 - q * 0.28, dist: 34 - q * 8, ...libre }; }
  if (u < E.perona) { const q = calm ? 0.6 : paso(u, E.moria, E.perona); return { x: 0, y: TERRAZA.y + 2.2 - q * 0.3, z: TERRAZA.z, w: 6.4 + q * 1.4, h: 6.4 + q * 1.2, tilt: -0.05 + q * 0.03, yaw: calm ? 0 : -0.2 + q * 0.22, dist: 13, ...libre }; }
  const q = (u - E.perona) / R.TOMAS.perona; return { x: 0, y: 3.45, z: 0.3, w: 4.2 - q * 0.4, h: 4 - q * 0.3, tilt: 0.02, yaw: calm ? 0 : 0.14 - q * 0.2, dist: 11, ...libre };
}
/** El botón de sacrificio, debajo de los puntos. */
let topeSacri = 0; const sacriTop = (y, baja) => { if (Math.abs(y + baja - topeSacri) > 1) { topeSacri = y + baja; document.documentElement.style.setProperty("--sacri-top", `calc(${Math.round(y + baja) + 8}px - var(--sat,env(safe-area-inset-top)))`); document.documentElement.style.setProperty("--vida-top", `${Math.round(y) + 12}px`); } };
function frameCamera(dt, v, t) {
  const Wp = innerWidth, Hp = innerHeight, wide = Wp >= Hp, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")); if (marca && !wide) sacriTop(marca.bottom, $("vida").hidden ? 0 : 28); const abajo = Hp <= 480 ? 30 : 108 + (parseFloat(getComputedStyle($("pad")).bottom) || 10) - 10;
  const free = { top: ended ? 24 : wide ? (Hp <= 480 ? 46 : 66) : marca ? marca.bottom + 4 : 172, bottom: pnl && !wide ? Hp - pnl.top + 46 : ended ? 60 : wide ? (Hp > 480 ? 72 : 46) : OBS ? 80 : abajo, left: 2, right: wide && pnl ? Wp - pnl.left + 14 : 2 }; if (!playing() && !wide) free.top = 250;
  const goal = { yaw: 0, ...free, ...toma(v, t) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view || (u !== null && u - E.muestra < 60)) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? 60 : e) * dt); for (const [key, val] of Object.entries(goal)) view[key] = view[key] == null ? val : view[key] + (val - view[key]) * q; }
  shake = Math.max(0, shake - dt * 2.4); const q = calm ? 0 : Math.min(1, shake * shake) * 0.13 * (view.dist / 14), ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, Wp, Hp); pintaGlobos();
}
/** Los nombres: a sus pies. Nunca uno encima de otro, ni detrás de los botones. */
function etiquetas(v, Wp, Hp) {
  const puestos = [], pad = $("pad").hidden || Wp >= Hp ? 0 : $("pad").getBoundingClientRect().top, fondo = Math.min(Hp - 4, pad ? pad - 4 : 1e9); tags.map((g, i) => {
    const w = guys[i], p = w.root.position; g.hidden = !w.root.visible || u !== null; if (g.hidden) return null; const [x, y] = project(a1.set(p.x, ended ? p.y : Math.min(p.y, 0), p.z + 0.34)); if (ended && w.podio) { const q = enPodio(g, x, y); return q && { g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight }; }
    const a = g.offsetWidth, h = g.offsetHeight; return { g, x: Math.min(Wp - a / 2 - 4, Math.max(a / 2 + 4, x)), y: Math.min(y + 3, fondo - h), w: a, h };
  }).filter(Boolean).sort((a, b) => a.y - b.y || a.x - b.x).forEach((t) => { for (let n = 0; n < 4; n++) { const o = puestos.find((q) => Math.abs(q.x - t.x) < (q.w + t.w) / 2 + 3 && t.y < q.y + q.h + 3 && q.y < t.y + t.h + 3); if (!o) break; t.y = pad ? o.y - t.h - 4 : o.y + o.h + 4; } puestos.push(t); t.g.style.setProperty("--at", `translate(${t.x}px,${t.y}px) translateX(-50%)`); });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: los puntos de `eco`, que al contar el último tiro son EXACTAMENTE los de la sala. */
function marcador(v, t) {
  const on = Boolean(v) && !ended && v.phase !== "intro" && !document.documentElement.classList.contains("cine"); $("marca").hidden = !on; if (!on) return; const top = Math.max(...v.players.map((p) => p.score)), solo = v.players.filter((p) => p.score === top).length === 1;
  fichas.forEach((f, i) => { const p = v.players[i], n = f.lastChild, antes = Number(n.textContent); if (antes !== p.score) { pon(n, String(p.score)); n.className = ""; void n.offsetWidth; n.className = p.score > antes ? "sube" : "baja"; } f.classList.toggle("va", top > 0 && p.score === top && (solo || v.phase !== "play")); f.classList.toggle("trae", p.rayos > 0 && v.phase === "play"); f.classList.toggle("no", v.phase === "play" && (!p.in || Boolean(R.tirado(p, t))) && p.juega); f.classList.toggle("mira", !p.juega); });
}
function script(v, t) {
  marcador(v, t); const own = v?.players[propio()], jugando = v?.phase === "play" && !ended && u === null, st = jugando && own ? R.tirado(own, t) : null, e = v ? t - v.at : 0;
  const pad = $("pad"), trae = jugando && own?.in && !st && own.rayos > 0 && !MIRA && !paused() && real() >= v.wait && performance.now() - aventado > 700; if (pad.hidden === trae) { pad.hidden = !trae; if (trae) audio.efecto("carga"); } if (trae) { pad.lastChild.style.setProperty("--k", clamp((own.suelta - t) / R.SUELTA)); for (const b of pad.querySelectorAll("button")) b.classList.toggle("no", !R.blanco(v, me(), Number(b.dataset.j), t)); }
  const tz = $("tizne"), ve = Boolean(st) && !MIRA && !paused(); if (tz.hidden === ve) tz.hidden = !ve; if (ve) { tz.className = `k${st.k}`; pon(tz.firstChild, st.k === RELAMPAGO ? T(`¡Rayo de ${arroba(st.por)}!`, `Bolt from ${arroba(st.por)}!`) : st.k === BOMBA ? T("¡Era una bomba!", "That was a bomb!") : T("Sin ganas de nada…", "Feeling hopeless…")); tz.lastChild.style.setProperty("--k", clamp((st.a - t) / (st.a - st.de))); }
  const g = jugando ? v.bats.find((b) => b.k === GIGANTE) : null, vida = $("vida"), hay = Boolean(g) && g.m === null && t > g.at; if (vida.hidden === hay) vida.hidden = !hay; if (hay) { vida.firstChild.style.transform = `scaleX(${clamp(g.v / g.de)})`; pon(vida.lastChild, T(`Le faltan ${g.v}`, `${g.v} to go`)); }
  if (!v || ended) return; const cual = v.extras ? T("Desempate", "Tiebreak") : v.ola >= R.OLEADAS ? T("Final", "Final") : T(`Oleada ${v.ola} de ${R.OLEADAS - 1}`, `Wave ${v.ola} of ${R.OLEADAS - 1}`); if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), cual);
  if (v.phase === "intro") { const m = u - E.muestra; return say(m < M1 ? T("Toca un murciélago = le disparas", "Tap a bat = you shoot it") : m < M2 ? T("¡Es de quien le dé primero!", "First to hit it gets it!") : m < M4 ? T("¡El de rayo es para fregar a un rival!", "Lightning bats let you zap a rival!") : m < MFIN + 100 ? T("¡Las bombas no se tocan!", "Don't touch the bombs!") : T("¡Gana quien junte más puntos!", "Most points wins!"), m < M1 ? "" : m < M2 ? T("Dorado +5 · normal +1", "Golden +5 · normal +1") : m < M4 ? T("Se queda sin disparar un rato", "They can't shoot for a bit") : m < MFIN + 100 ? T("−3 y te quedas sin disparar", "−3 and you can't shoot") : ""); }
  if (v.phase === "cuenta") { if (al(`c${v.ola}`, e, 0)) { audio.ponte("calma"); audio.volumen(0.24); audio.efecto("campana"); } const falta = v.until - t; if (al(`n${v.ola}`, e, R.CUENTA - 1500)) { big(v.ola + 1 >= R.OLEADAS ? T("¡El dorado gigante!", "The giant golden bat!") : v.ola === 1 ? T("¡Más rápidos!", "Faster!") : T("¡Última oleada!", "Last wave!"), 1.4); audio.efecto(v.ola + 1 >= R.OLEADAS ? "gigante" : "bandada"); mundo.late(); } return say(falta < 1500 ? (v.ola + 1 >= R.OLEADAS ? T("¡Dale sin parar!", "Keep hitting it!") : T(`Oleada ${v.ola + 1}`, `Wave ${v.ola + 1}`)) : T(`Terminó la oleada ${v.ola}`, `Wave ${v.ola} is over`), falta < 1500 ? (v.ola + 1 >= R.OLEADAS ? T("Cada golpe +1 · el último +10", "Each hit +1 · the last one +10") : "") : T("Así van", "Standings")); }
  if (v.phase === "empate") { if (al("empate", e, 60)) { big(T("¡Empate!", "It's a tie!"), 1.5); audio.efecto("campana"); audio.ponte("calma"); } return say(T("Empate en primer lugar", "Tied for first place"), cual); }
  if (v.phase === "play") {
    const left = Math.ceil((v.wait - real()) / 1000); if (left > 0) { if (left !== countdown) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left; return say(T("¡Seguimos!", "Back to it!"), cual); }
    if (al(`o${v.ola}${v.extras}`, e, 0, 1200)) { audio.ponte(v.ola >= R.OLEADAS && !v.extras ? "gigante" : "caza"); audio.tension((v.ola - 1) / 2); audio.volumen(0.3); if (v.extras) audio.ponte("nada"); if (v.ola === 1 && !v.extras) { big(T("¡A cazar!", "Hunt!"), 0.9); audio.efecto("ya"); } audio.efecto("bandada"); mundo.late(); }
    if (own && !own.in) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), own.vuelve ? T("Regresas en unos segundos", "You're back in a few seconds") : cual); if (v.extras) return say(own?.juega ? T("¡Dale al dorado!", "Hit the golden bat!") : T("Un dorado y se acaba", "One golden bat decides it"), cual);
    if (v.ola >= R.OLEADAS) return say(T("¡Todos contra el gigante!", "Everyone on the giant!"), T("El último golpe vale +10", "The last hit is worth +10")); return say(cual, v.ola === 1 && e < 7000 && own ? T("Toca los murciélagos", "Tap the bats") : T("Dorado +5 · bomba −3", "Golden +5 · bomb −3"));
  }
  if (v.phase === "fin") { const top = Math.max(...v.players.map((p) => p.score)), van = v.players.flatMap((p, i) => (p.score === top ? [i] : [])); if (al(`f${v.extras}`, e, 0)) { audio.ponte("nada"); if (van.length === 1) big(van[0] === propio() ? T("¡Ganaste!", "You won!") : T("¡Se acabó!", "It's over!"), 1.6); } return say(van.length > 1 ? T("¡Están empatados!", "It's a tie!") : T(`${van[0] === propio() ? "Tienes" : `${arroba(van[0])} tiene`} más puntos`, `${van[0] === propio() ? "You have" : `${arroba(van[0])} has`} the most points`), `${top}`); }
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew) return; const v = playing() ? eco : null, t = reloj(v, now()); if (playing() && !v) return; pintado = t;
  entrada(v, t); script(v, t); if (!paused() || !v) escena(v, t, ms, dt); else { moria.update(dt * 0.4); if (v.phase === "play") mundo.bandada(enElAire(v, t), ms); } frameCamera(dt, v, t); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que truena se dibuja una vez mientras carga: así el primer tiro no se traba. */
function calienta() {
  const ocultos = [moria, perona, ...dobles].filter((g) => !g.root.visible); for (const g of ocultos) { g.root.visible = true; g.root.position.set(0, 2, 0); }
  crew.listo(stage.renderer); stage.encuadre({ at: V(0, 3.4, 0), width: 6, height: 7, dist: 14 }, { top: 0, bottom: 0, left: 0, right: 0 }); camera.updateMatrixWorld(); const c = V(0, 3, 0); for (const k of [NORMAL, DORADO, RELAMPAGO, BOMBA, FANTASMA]) mundo.revienta(k, c, "#e23b32"); mundo.lluvia(c, "#2f7fe0"); mundo.trueno(c); mundo.falla(c, "#ffffff"); mundo.bandada([NORMAL, DORADO, RELAMPAGO, BOMBA, FANTASMA, GIGANTE].map((k, i) => ({ id: -500 - i, k, x: i - 2.5, y: 3, vx: 1, edad: 900, dentro: true })), performance.now());
  mundo.mueve(0.016, 0); stage.pintar(0.016); mundo.prepara([moria.root, perona.root, ...guys.map((g) => g.root), ...dobles.map((g) => g.root)]); for (let i = 0; i < 60; i++) mundo.mueve(0.05, 0); mundo.limpia(); for (const g of ocultos) g.root.visible = false;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos, cada uno con su puntería. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") ? -1 : 0, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(","), m = { t: "s", me: own, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, hora() + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, sac: sacDePrueba() }); if (HASH.has("ola")) s.ola = Number(HASH.get("ola")) - 1; if (HASH.has("pts")) HASH.get("pts").split(",").forEach((n, i) => s.players[i] && (s.players[i].score = Number(n)));
  const copia = (x) => JSON.parse(JSON.stringify(x)), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, hora())) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
  const TINO = [0.8, 0.72, 0.58, 0.44], bots = s.players.map(() => ({ at: 0, n: 0, visto: new Map() })); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, hora(), m.pausedAt); m.pausedAt = null; } else m.pausedAt = hora(); send(); };
  setInterval(() => {
    if (m.pausedAt) return; const t = hora(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (any) send();
    if (s.phase === "play" && !(s.sac && !s.sac.fin) && t >= s.wait) s.players.forEach((p, i) => {
      const b = bots[i]; if (!p.in || (i === own && !SOLO) || t < b.at || R.tirado(p, t)) return; if (p.rayos && Math.random() < 0.02) { const js = s.players.flatMap((_, j) => (R.blanco(s, i, j, t) ? [j] : [])); if (js.length) { entraJ(i, { r: js[Math.floor(Math.random() * js.length)] }); b.at = t + 300; return; } }
      const ve = s.bats.filter((q) => R.vuela(q, t) && t - q.at > 550 && (q.k < 3 || q.k === GIGANTE || Math.random() < 0.012)); if (!ve.length) return; ve.sort((a, c) => (c.k === DORADO) - (a.k === DORADO) || Math.random() - 0.5); const q = R.pos(ve[0], t), e = Math.random() < TINO[i] ? 0.35 : 2; b.at = t + R.RECARGA + 180 + Math.random() * (i === 0 ? 300 : 700); b.n = Math.max(b.n, p.n) + 1; entraJ(i, { n: b.n, p: [q.x + (Math.random() - 0.5) * e, q.y + (Math.random() - 0.5) * e], t });
    }); if (sacri.prueba(R, s, t)) send();
  }, 16);
  const x = { ...m, status: "playing", view: copia(R.view(s)) }; estado(x);
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); await document.fonts?.load('60px "Lilita One"').catch(() => {}); mundo = crearMundo(stage);
    moria = c.crear({ color: COLORES[0], ropa: TRAJES.moria.ropa }); perona = c.crear({ color: COLORES[0], ropa: TRAJES.perona.ropa }); moria.enojo = -9e9; for (const g of [moria, perona]) { g.root.visible = false; scene.add(g.root); }
    dobles = ["#e23b32", "#2f8df0"].map((q, i) => muneco(c.crear({ color: q, ropa: TRAJES.cazador.ropa }), i)); for (const g of dobles) g.root.visible = false;
    mio = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 48).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false })); mio.renderOrder = 3; mio.visible = false; scene.add(mio); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); await Promise.race([Promise.all([moria, perona, ...dobles].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all(guys.map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get guys() { return guys; }, stage, toca, avienta, project, PISO, R, hora: () => pintado, get mundo() { return mundo; }, get view() { return view; }, set ritmo(k) { hora(); ritmo = k; } };
