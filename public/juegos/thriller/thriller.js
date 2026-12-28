// «El tesoro de Thriller Bark»: dibujo, control y sonido. Las reglas (las mismas de la sala) están en thriller-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&n=5][&lag=120][&bucle=1][&ya=1]   en este aparato, sin guardar nada, contra tres que juegan solos
// Moria duerme al fondo del salón sobre su oro. Dos botones: «Me voy» (guardas tu costal) o «Sigo». Todo se pinta según la hora de la sala: quien llega
// tarde o recarga lo ve igual que los demás.
import * as THREE from "three";
import * as REGLAS from "./thriller-reglas.js";
import * as audio from "./thriller-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMedidor, miedo, riesgo } from "./medidor.js";
import { crearMundo, PUERTA, zc, ZM } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin), oro = (n) => Math.round(n).toLocaleString("en-US");
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Z = V(0, 0, 1), X = V(1), Y = V(0, 1), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
const CONFETI = ["#ffc53a", "#a77bff", "#ff6f9e", "#5be0a0", "#ffffff"], ORO = ["#fff3b0", "#ffd75a", "#ffb52a"];
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.52, PI = Math.PI;
let mundo, crew, moria, perona, dobles = [], fantasmas = [], guys = [], mio, pilas = [], shake = 0;
const LANES = { 2: [-0.8, 0.8], 3: [-1.25, 0, 1.25], 4: [-1.71, -0.57, 0.57, 1.71] }, laneX = (i, n) => (LANES[n] ?? LANES[4])[i] ?? 0;
/** Dónde se para cada quien: en el desempate, los que juegan van al centro. */
const sitio = (v, i) => { const van = v.extras ? v.players.flatMap((p, k) => (p.juega ? [k] : [])) : null; return van?.includes(i) ? laneX(van.indexOf(i), van.length) : laneX(i, v.players.length); };
const sombraG = new THREE.CircleGeometry(0.36, 28).rotateX(-PI / 2), sombraM = new THREE.MeshBasicMaterial({ color: "#120a22", transparent: true, opacity: 0.45, depthWrite: false });
const sombra = () => { const m = new THREE.Mesh(sombraG, sombraM); m.renderOrder = 2; m.visible = false; scene.add(m); return m; };
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a1 = V(), a2 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], fichas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** Lo que escogí en este cuarto (solo lo sabe mi teléfono hasta que se enseña). Se acuerda aunque recargue. */
let mia = null; const APUNTE = "ohara-thriller-eleccion", clave = (v) => `${v.noche}·${v.cuarto}·${TOKEN ?? "prueba"}`;
const guarda = () => { try { sessionStorage.setItem(APUNTE, JSON.stringify(mia)); } catch { /* sin memoria */ } }, recuerda = () => { try { return JSON.parse(sessionStorage.getItem(APUNTE)); } catch { return null; } };
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO ? -1 : me());
const { adentro } = REGLAS, reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t);
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };

const muneco = (g, i) => { g.root.scale.setScalar(SIZE); scene.add(g.root); const c = mundo.costal(); c.position.set(0.44, 0.92, -0.46); g.root.add(c); return Object.assign(g, { i, costal: c, bulto: 0, gira: 0, sombra: sombra(), brinco: 0, pisa: 0 }); };
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root, g.sombra); for (const p of pilas) scene.remove(p); $("tags").replaceChildren(); $("marca").replaceChildren(); guys = []; tags = []; fichas = []; pilas = [];
  room.seats.forEach((s, i) => {
    const color = COLORES[s.color] ?? COLORES[0], own = i === me(); guys.push(muneco(crew.crear({ color }), i)); const p = mundo.monton(scene, 0.026); p.visible = false; pilas.push(p);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name), el("span", { textContent: "0" }), el("em")); f.style.setProperty("--c", color); $("marca").append(f); fichas.push(f);
  });
  if (me() >= 0) mio.material.color.set(COLORES[room.seats[me()].color] ?? COLORES[0]).lerp(new THREE.Color("#ffffff"), 0.35);
}

// ---------- Textos ----------
const medidor = crearMedidor({ T, calm }), peligro = (v) => riesgo(R.NIVEL[v.level] ?? R.NIVEL[2], v.cuarto, v.senal);
let said = ""; function say(text, small = "", clase = "") { const k = text + small + clase; if (k === said) return; said = k; $("say").hidden = !text; $("say").className = clase; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = [];
const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techo() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techo = () => { if (innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine")) return 8; return $("marca").getBoundingClientRect().bottom; };
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Quien vuela pierde solo esa noche. */
const ultima = () => { const v = playing() ? room.view : null; return v && v.noche >= v.noches; };
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, tramo: ["de esta noche", "for this night"], regreso: () => (ultima() ? T("Tu oro guardado no se toca", "Your saved gold is safe") : T("Vuelves en la siguiente noche", "You're back next night")), suelta: (i) => { guys[i].costal.visible = guys[i].sombra.visible = false; mundo.riega(guys[i].root.position.clone().setY(0.5), 12); }, esconde: (i) => { guys[i].costal.visible = guys[i].sombra.visible = false; if (i === me()) mio.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const quien = (i) => (i === me() ? T("tú", "you") : room.seats[i].name);

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com​/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Más adentro, más oro. «Me voy» = ese oro ya es tuyo. «Sigo» = vas por más, pero si Moria despierta lo pierdes. ¡Fíjate en el medidor de miedo!", "The deeper you go, the more gold. “Leave” = that gold is yours. “Stay” = go for more, but if Moria wakes up you lose it. Watch the fear meter!") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${oro(p.score)} de oro`, `${oro(p.score)} gold`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("pad").hidden = $("miedo").hidden = $("say").hidden = $("marca").hidden = $("big").hidden = true; said = ""; mio.visible = false; entra.destello("#ffe9b0", 0.7); view = null; mundo.lugar("fuera"); mundo.enojo(0, true); mundo.apaga();
  // Afuera, cada quien arriba de lo que juntó: quien ganó baila y Moria llora en la puerta.
  const top = Math.max(1, ...rank.map((p) => p.score)); rank.forEach((p, k) => { const g = guys[p.seat], s = pilas[p.seat], h = alto(p.score, top); g.podio = V([0, -1.4, 1.35, 2.5][k], 0, [0.7, 0, 0, -0.5][k]); s.visible = true; s.position.copy(g.podio); s.scale.setScalar(h); s.scale.y = h * 1.15; g.root.visible = true; g.root.position.copy(g.podio).setY(cima(h)); g.root.scale.setScalar(SIZE); g.root.rotation.set(0, [0, 0.3, -0.3, -0.42][k], 0); g.costal.visible = false; g.sombra.visible = false; g.anima(k ? "sit" : "dance"); g.cara(k ? "open" : "happy"); });
  audio.ponte("afuera"); audio.tension(0); audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => { brillos(V(0, 2.1, 0.9), 22, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }); mundo.riega(V(0, 1.5, 0.9), 7, { up: 4, spread: 2.4 }); }, k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  $("pad").hidden = me() < 0 || MIRA || ended || !playing(); $("miedo").hidden = ended || !playing();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { guys[i]?.gesto("arriba", 0.5); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); const v = m.view, antes = before?.view;
  if (antes?.phase === "play" && v.phase === "play" && antes.cuarto === v.cuarto) v.players.forEach((p, i) => p.ya && !antes.players[i].ya && i !== me() && audio.efecto("ya"));
  if (seenPhase !== `${v.phase}${v.noche}·${v.cuarto}`) { seenPhase = `${v.phase}${v.noche}·${v.cuarto}`; phase(v); }
}
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); }
function phase(v) {
  countdown = 9; tags.forEach((t) => t.classList.remove("out")); if (v.phase === "cuarto" && mia?.k !== clave(v)) mia = null; if (v.phase === "play" && mia?.k !== clave(v)) { const a = recuerda(); mia = a?.k === clave(v) ? a : null; }
  if (v.phase === "noche") { suena.clear(); mundo.apaga(); mundo.enojo(0, true); mia = null; if (v.noche > 1) entra.destello("#c9b8ff", 0.35); }
  if (v.phase === "cuentas") { mundo.apaga(); mundo.enojo(0, true); entra.destello("#c9b8ff", 0.4); audio.ponte("afuera"); audio.tension(0); audio.volumen(0.3); }
  if (v.phase === "play") manda();
  if (v.phase === "over") { ended = true; setTimeout(podium, 300); }
}

// ---------- Me voy | Sigo ----------
let mandado = 0; const manda = () => { const v = playing() ? room.view : null, p = v?.players[me()]; if (!mia || !v || v.phase !== "play" || mia.k !== clave(v) || !adentro(p)) return; mandado = performance.now(); sala.jugada({ r: v.noche, c: v.cuarto, p: mia.p }); };
/** Se puede cambiar hasta que se acaba el tiempo. Desde que se ve cómo duerme Moria ya se puede tocar. */
function elige(p) {
  audio.abrir(); if (propio() < 0 || ended || MIRA || paused()) return; const v = playing() ? room.view : null, own = v?.players[me()]; if (!v || !adentro(own) || u !== null) return;
  const t = now(); if (!(v.phase === "play" ? t < v.until : v.phase === "cuarto" && t - v.at > MIRADA) || (mia?.k === clave(v) && mia.p === p)) return;
  mia = { k: clave(v), p, veces: 0 }; guarda(); audio.efecto("elige", p); navigator.vibrate?.(12); manda();
}
$("voy").addEventListener("pointerdown", (e) => { e.preventDefault(); elige(0); }); $("sigo").addEventListener("pointerdown", (e) => { e.preventDefault(); elige(1); });
$("voy").addEventListener("click", (e) => e.detail === 0 && elige(0)); $("sigo").addEventListener("click", (e) => e.detail === 0 && elige(1)); // con el teclado
const KEYS = { ArrowLeft: 0, KeyA: 0, Digit1: 0, ArrowRight: 1, KeyD: 1, Digit2: 1 };
addEventListener("keydown", (e) => { if (!(e.code in KEYS) || e.metaKey || e.ctrlKey) return; e.preventDefault(); if (!e.repeat) elige(KEYS[e.code]); });
addEventListener("pointerdown", (e) => { if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#pad,#sonidos")) return; e.preventDefault(); audio.abrir(); const g = guys[me()]; if (g && !playing() && performance.now() - g.brinco > 480) { g.brinco = performance.now(); audio.efecto("salta"); } }, { passive: false }); // mientras llegan los demás, brinca

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): la mansión con el nombre · Moria dormido · Perona · una jugada de muestra. */
const E = { moria: R.TOMAS.lugar, perona: R.TOMAS.lugar + R.TOMAS.moria, muestra: R.TOMAS.lugar + R.TOMAS.moria + R.TOMAS.perona }, entra = crearEntrada(); let u = null;
/** La muestra: se reparten el oro (0) → una se va y la otra sigue (`M1`) → y Moria despierta (`M2`). Es una partida de mentiritas que pinta lo mismo que las de verdad. */
const M1 = 2300, M2 = 4300, MUESTRA = { noche: 0, noches: 5, doble: false, extras: 0, sac: null };
function ensayo(m, t) {
  const p = (o) => ({ in: true, out: null, juega: true, casa: 0, bolsa: 0, fin: null, gano: 0, perdio: 0, ya: false, ...o });
  if (m < M1) return { ...MUESTRA, phase: "cuarto", at: t - m - 350, until: t + 9e3, cuarto: 4, oro: 480, toca: 240, senal: 2, players: [p({ bolsa: 480 }), p({ bolsa: 480 })] };
  if (m < M2) return { ...MUESTRA, phase: "ensena", at: t - (m - M1), until: t + 9e3, cuarto: 4, oro: 480, toca: 240, senal: 2, players: [p({ p: 0, gano: 480, fin: "salvo" }), p({ p: 1, bolsa: 480 })] };
  return { ...MUESTRA, phase: "susto", at: t - (m - M2) - 600, until: t + 9e3, cuarto: 5, oro: 0, toca: 0, senal: 3, players: [p({ in: false, fin: "salvo" }), p({ perdio: 480, fin: "perdio" })] };
}
function entrada(v, t) {
  u = entra.va(v, t, R.INTRO); if (u === null) { for (const g of dobles) g.root.visible = g.sombra.visible = false; return; }
  entra.pinta(u, { cine: E.muestra, titulo: { de: 350, a: E.moria - 100, chico: T("El tesoro de", "The treasure of"), grande: "Thriller Bark" }, fichas: [{ de: E.moria + 250, a: E.perona - 80, chico: T("Duerme encima de todo su oro", "Asleep on all his gold"), grande: "Gecko Moria" }, { de: E.perona + 120, a: E.muestra - 80, chico: T("Te avisa cómo duerme", "She tells you how he sleeps"), grande: "Perona", der: true }] });
  if (entra.pasa("campana", u, 250)) audio.efecto("campana"); if (entra.pasa("dentro", u, E.moria)) { entra.destello("#c9b8ff", 0.5); audio.ponte("adentro"); } if (entra.pasa("ronca", u, E.moria + 300, 900)) audio.efecto("ronca"); if (entra.pasa("horo", u, E.perona + 300)) audio.efecto("horo"); if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffe9b0", 0.4); suena.clear(); }
}

// ---------- La gente ----------
/** En qué momento (ms del cuarto) se ve cómo duerme Moria · cuándo llegan al cuarto · cuándo vuela el oro. */
const MIRADA = 1500, LLEGAN = 950, VUELA = 1000;
/** Qué tan grande es el montón de alguien, y qué tan arriba se para. */
const alto = (n, top) => (n > 0 ? 0.42 + 0.62 * Math.sqrt(n / top) : 0), cima = (h) => (h ? h * 0.66 * 1.15 * 0.9 : 0);
const bulto = (n) => (n > 0 ? 0.62 + 0.78 * Math.min(1, Math.sqrt(n / 2600)) : 0.48);
const LLANTO = [T("Perdón por existir…", "Sorry I exist…"), T("Quisiera ser una piedra…", "I wish I were a rock…"), T("No merezco ni una moneda…", "I don't deserve a coin…"), T("Quiero ser una papa…", "I want to be a potato…"), T("Píseme, por favor…", "Please step on me…"), T("Soy menos que un calcetín…", "I'm less than a sock…")];
/** Dónde va el grupo en el salón. */
function grupo(v, e) { const k = v.cuarto; if (v.phase === "noche") return zc(0) + 1; if (v.phase === "cuarto") return zc(k - 1) + (zc(k) - zc(k - 1)) * suave(e / LLEGAN); if (v.phase === "susto") return zc(k - 1) + (zc(k) - zc(k - 1)) * suave(e / 950); return zc(k); }
const cabeza = (g, out = V()) => out.copy(g.root.position).setY(g.root.position.y + 1.12);
function bolsa(g, n, dt, on = true) { g.costal.visible = on; g.bulto += (bulto(n) - g.bulto) * Math.min(1, dt * 9); g.costal.scale.setScalar(g.bulto); g.costal.rotation.z = Math.sin(performance.now() / 260 + g.i) * 0.03; }
/** Un cuadro de gente en el salón. `gs` = los muñecos · `v` = lo que manda la sala (o la muestra). */
function salon(gs, v, t, ms, dt) {
  const e = t - v.at, z = grupo(v, e), n = gs.length, id = `${v.noche}·${v.cuarto}`, muestra = gs === dobles; if (v.phase === "noche") { for (const g of gs) g.root.visible = g.sombra.visible = false; return; }
  const anda = (v.phase === "cuarto" && e < LLEGAN) || (v.phase === "susto" && e < 950); if (anda && al(`p${id}${v.phase}${Math.floor(e / 230)}`, e, Math.floor(e / 230) * 230, 200)) audio.efecto("paso");
  gs.forEach((g, i) => {
    const p = v.players[i], x = sitio(v, i), own = !muestra && i === propio(), dentro = adentro(p) || (v.phase === "ensena" && p.p === 0); if (!p.in && v.sac && p.fin === "volo") return void (g.costal.visible = g.sombra.visible = false); // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = g.sombra.visible = dentro; if (!dentro) return; g.root.scale.setScalar(SIZE); g.corre = false; let gira = 0, anim = "idle", cara = "open", px = x, py = 0, pz = z, rx = 0, lleva = p.bolsa, on = true;
    if (v.phase === "cuarto") {
      const llega = e >= VUELA; lleva = p.bolsa - (llega ? v.toca * (1 - clamp((e - VUELA - 350) / 700)) : v.toca); gira = e < LLEGAN + 60 ? PI : e < MIRADA - 60 ? PI * 0.72 : e < 2450 ? PI : 0; anim = e < LLEGAN ? "walk" : e < MIRADA ? "cheer" : "idle"; cara = e < MIRADA ? "stars" : "open"; if (e < LLEGAN) py = Math.abs(Math.sin(e / 105 + i)) * 0.045;
      if (al(`o${id}·${i}`, e, VUELA)) { const de = V(0, 0.55, z - 1.35), nM = 6 + Math.min(10, v.cuarto * 2); mundo.vuela(de, () => a2.copy(g.root.position).add(V(0.24, 0.62, -0.2)), nM, { dura: 0.62, cada: 0.045, al: () => own || (propio() < 0 && !i) || muestra && !i ? audio.efecto("moneda", g.pisa++) : 0 }); }
    }
    if (v.phase === "play") { const mira = Math.sin(ms / 900 + i * 2.1); gira = p.ya ? 0 : mira > 0.72 ? 0.5 : mira < -0.72 ? -0.5 : 0; anim = p.ya ? "idle" : "chin"; cara = v.senal > 1 ? "ouch" : p.ya ? "happy" : "open"; if (v.senal > 1 && !calm) px += Math.sin(ms / 24 + i) * 0.011; }
    if (v.phase === "ensena") {
      const va = p.p === 0; if (e < R.VOLTEA) { cara = "blink"; anim = "idle"; py = Math.abs(Math.sin(e / 90 + i)) * 0.03; } else { cara = va ? "happy" : "cat"; anim = va ? (e > 1250 ? "run" : "cheer") : e > 1500 ? "idle" : "cheer"; gira = !va && e > 1650 ? PI : 0; }
      if (va && e > 1250) { g.corre = true; const s = (e - 1250) / 1000; pz += s * 2 + s * s * 4.6; px *= 1 + s * 0.35; py = Math.abs(Math.sin(s * 15)) * 0.09; if (s > 1.12) { g.root.visible = g.sombra.visible = false; } } lleva = va ? p.gano : p.bolsa; if (e >= R.VOLTEA && e < (va ? 1500 : 2100)) globo(`q${id}${i}`, va ? T("ME VOY", "LEAVING") : T("SIGO", "STAYING"), cabeza(g), va ? "voy" : "sigo");
    }
    if (v.phase === "susto") {
      const pasa = 2950 + i * 150, triste = e > pasa; lleva = e < R.GRITO + 1350 ? p.perdio : 0; gira = e < 950 ? PI : e < R.GRITO ? PI : 0; anim = e < 950 ? "walk" : e < R.GRITO ? "stand" : triste ? "sit" : "panic"; cara = e < R.GRITO ? "open" : triste ? "cry" : "ouch"; if (e < 950) py = Math.abs(Math.sin(e / 105 + i)) * 0.045; if (triste) { rx = 0.16; on = false; } else if (e > R.GRITO && !calm) px += Math.sin(ms / 19 + i) * 0.03;
      if (al(`s${id}·${i}`, e, 2550)) { mundo.vuela(a1.copy(g.root.position).add(V(0.24, 0.6, -0.2)).clone(), V(0, 2.2, ZM + 3), 12, { dura: 0.95, cada: 0.03, alto: 2.4, s: 1.15 }); if (own) navigator.vibrate?.([80, 50, 180]); } if (al(`n${id}·${i}`, e, pasa)) { mundo.humo(cabeza(g).setY(0.6), 4, { size: 0.7, vida: 0.6 }); if (i === (propio() >= 0 && adentro(v.players[propio()]) ? propio() : gs.findIndex((_, k) => adentro(v.players[k])))) audio.efecto("llora"); }
      if (triste) { if (e > pasa + 260) globo(`l${id}${i}`, LLANTO[(i * 2 + v.noche + v.cuarto) % LLANTO.length], cabeza(g).setY(0.98 + (i % 2) * 0.62), "llora"); if (vivo && Math.random() < dt * 5) mundo.dibujo("lagrima", cabeza(g).add(V((Math.random() < 0.5 ? -1 : 1) * 0.24, -0.42, 0.3)), { de: 0.14, a: 0.17, vida: 0.6, giro: 0, v: V((Math.random() - 0.5) * 1.2, 1.1, 0.4), cae: 5 }); }
    }
    g.gira += (gira - g.gira) * Math.min(1, dt * 11); g.root.position.set(px, py, pz); g.root.rotation.set(rx, g.gira, 0); g.anima(anim); g.cara(cara); g.update(dt); if (g.costal.visible || on) bolsa(g, lleva, dt, on); g.sombra.position.set(px, 0.02, pz);
  });
  const yo = guys[propio()]; mio.visible = !muestra && Boolean(yo) && yo.root.visible && v.phase !== "susto" && !sacri.activo(); if (mio.visible) mio.position.set(yo.root.position.x, 0.03, yo.root.position.z);
}
/** Afuera de la mansión: esperando, al empezar cada noche y al contar el oro. */
function patio(v, t, ms, dt) {
  const n = guys.length, e = v ? t - v.at : 0, cuenta = v?.phase === "cuentas", top = v ? Math.max(1, ...v.players.map((p) => p.casa)) : 1; mio.visible = false; const orden = cuenta ? v.players.map((_, i) => i).sort((a, b) => v.players[b].casa - v.players[a].casa) : [];
  guys.forEach((g, i) => {
    const p = v?.players[i], x = v && !cuenta ? sitio(v, i) : laneX(i, n); g.corre = false; g.root.visible = true; g.root.scale.setScalar(SIZE); let y = 0, z = 0.35, px = x, gira = 0, anim = "idle", cara = "happy", rx = 0; const pila = pilas[i]; pila.visible = false; let lleva = 0, on = false;
    if (!v) { const h = clamp((ms - g.brinco) / 420); y = h < 1 ? Math.sin(PI * h) * 0.55 : 0; cara = room.seats[i].here ? "happy" : "wink"; }
    else if (cuenta) { // sube el montón de cada quien, y quien perdió se queda sentado
      const k = suave((e - 650) / 900), antes = p.casa - (v.extras ? 0 : p.gano), tiene = antes + (p.casa - antes) * k, h = alto(tiene, top); pila.visible = h > 0; pila.position.set(x, 0, z); const gordo = Math.min(h, n > 3 ? 0.66 : 0.8); pila.scale.set(gordo, h * 1.15, gordo); y = cima(h); const triste = p.fin !== "salvo" && p.juega; anim = !p.juega ? "wave" : triste ? "sit" : orden[0] === i && e > 1500 ? "dance" : "cheer"; cara = triste ? "cry" : "happy"; if (triste) rx = 0.1;
      if (p.gano && al(`c${v.noche}·${i}`, e, 480)) mundo.vuela(V(x + 0.3, y + 1.5, z + 0.3), V(x, 0.35, z), 12, { dura: 0.5, cada: 0.05, alto: 0.7, al: () => (i === propio() || (propio() < 0 && i === orden[0]) ? audio.efecto("moneda", g.pisa++) : 0) });
      if (e > 500 && p.juega) globo(`g${v.noche}${i}`, p.fin === "salvo" ? `+${oro(p.gano)}` : p.fin === "volo" ? T("¡Voló!", "Boom!") : p.perdio ? `−${oro(p.perdio)}` : "+0", a1.set(x, y + (triste ? 1.0 : 1.15), z), p.fin === "salvo" ? "gana" : "pierde");
    } else if (v.phase === "noche") { // de puntitas hacia la boca de la puerta
      const k = suave((e - 650 - i * 60) / 1150); z += (PUERTA - 0.1 - z) * k; px = x * (1 - k * 0.62); y = Math.abs(Math.sin(e / 105 + i)) * 0.05 * (k > 0 ? 1 : 0) + (k > 0.78 ? 0.3 : k * 0.2); gira = e > 520 ? PI : 0; anim = e > 600 ? "walk" : "wave"; on = true; if (!p.in) { g.root.visible = false; } if (e > 600 && al(`w${v.noche}${Math.floor(e / 230)}`, e, Math.floor(e / 230) * 230, 200)) audio.efecto("paso"); }
    g.gira += (gira - g.gira) * Math.min(1, dt * 11); g.root.position.set(px, y, z); g.root.rotation.set(rx, g.gira, 0); g.anima(anim); g.cara(cara); g.update(dt); bolsa(g, lleva, dt, on); g.sombra.visible = g.root.visible && !pila.visible; g.sombra.position.set(px, 0.02, z);
  });
}

// ---------- Moria, su sombra, Perona y sus fantasmas ----------
const CICLO = 3100, YM = 0.95, DICE = [null, T("Mi… oro… zzz…", "My… gold… zzz…")]; let ronca = -1;
/** `s` = cómo duerme (0–3) · `mudo` = sin ronquidos (otra toma). */
function gigante(v, t, ms, dt) {
  const susto = v?.phase === "susto", e = v ? t - v.at : 0, vio = v && (v.phase === "play" || v.phase === "ensena" || (v.phase === "cuarto" && e > MIRADA)), s = vio ? v.senal : 0, grita = susto && e > R.GRITO, id = v ? `${v.noche}·${v.cuarto}` : "";
  const c = (ms % CICLO) / CICLO, aire = Math.sin(c * PI * 2 - PI / 2) * 0.5 + 0.5; moria.root.visible = true; moria.root.position.set(0, YM + (grita ? 0.35 : 0), ZM + 0.3 + (grita ? 1.3 * suave((e - R.GRITO) / 220) : 0)); const inf = 1 + (grita ? 0.1 : aire * 0.022); moria.root.scale.set(3.9 * inf, 3.9 * (grita ? 1.08 : 1 + aire * 0.012), 3.9 * inf); moria.root.rotation.set(grita ? 0.1 : 0, 0, grita && !calm ? Math.sin(ms / 24) * 0.022 : 0);
  moria.anima(grita ? (e > 2700 ? "cheer" : "panic") : "sit"); moria.cara(grita ? "ouch" : susto && e > 1000 ? "open" : s === 3 ? "wink" : "blink"); moria.update(dt); if (!grita && s !== 3 && !(susto && e > 1000)) { turn(moria, "head", Z, Math.sin(ms / 1700) * 0.07 + (s === 1 ? Math.sin(ms / 210) * 0.05 : 0)); turn(moria, "head", X, 0.1 + aire * 0.05); }
  // La burbuja de la nariz y las zetas
  const b = mundo.burbuja, duerme = !susto && s < 3; b.visible = duerme || (susto && e < 900); if (b.visible) { b.position.set(1.0 + aire * 0.2, YM + 4.0, ZM + 3.6); b.scale.setScalar(0.3 + aire * (s === 1 ? 0.6 : 1.1)); }
  const vuelta = Math.floor(ms / CICLO); if (duerme && ronca !== vuelta && !paused()) { ronca = vuelta; if (vivo && mundo.donde === "dentro" && u === null && s !== 1) audio.efecto("ronca"); } if (duerme && s !== 1 && c > 0.5 && Math.random() < dt * 2.6 && !paused()) mundo.dibujo("zeta", V(2.5, YM + 5.3, ZM + 3), { de: 0.35, a: 1.5, vida: 1.9, giro: -0.2, gira: 0.15, v: V(0.75, 1.1, 0.4) });
  if (vio && al(`x${id}`, v.phase === "cuarto" ? e : MIRADA, MIRADA)) { if (s === 1) audio.efecto("murmura"); if (s === 2) audio.efecto("sombra"); if (s === 3) { audio.efecto("pop"); audio.efecto("ojo"); shake = Math.max(shake, 0.35); brillos(V(1, YM + 4, ZM + 3.8), 8, ["#ffffff", "#9fe0ff"], { up: 1.6, spread: 2, size: 0.6, life: 0.5 }); } }
  if (s === 1 && v.phase !== "ensena") globo(`m${id}`, DICE[1], V(0.4, YM + 7.5, ZM + 1), "duerme");
  mundo.sombra(s === 2 || (susto && e > R.GRITO + 1300) ? 1 : 0, dt, ms / 1000, grupo(v ?? { phase: "x", cuarto: 1 }, e) - 3.4, 1);
  if (grita && al(`g${id}`, e, R.GRITO)) { audio.ponte("susto"); audio.efecto("grito"); shake = 1.6; entra.destello("#ff3a4a", 0.65); if (u === null) big(T("¡¡Mi tesoro!!", "MY TREASURE!!"), 1.25, true); }
  if (susto) { mundo.enojo(e > R.GRITO ? 1 : 0); if (e < R.GRITO) audio.ponte("nada"); }
}
/** Perona aconseja según el medidor (no según la señal): una cara y una frase distinta para cada nivel de miedo. */
const PDICE = [T("¡Duerme como piedra!", "Out like a rock!"), T("Mmm… con cuidado", "Hmm… careful"), T("Yo ya me iría…", "I'd leave now…"), T("¡¡VETE YA!!", "GET OUT!!")], PCARA = ["happy", "open", "cry", "ouch"];
function dama(v, t, ms, dt) {
  const g = perona, e = v ? t - v.at : 0; g.root.visible = true; let x, y, z, esc = 0.62, rot = 0, anim = "idle", cara = "happy";
  if (u !== null && u >= E.perona && u < E.muestra) { x = 0; y = 1.5; z = zc(3); esc = 0.95; const m = u - E.perona; y += (1 - brinco(m / 600)) * 3; rot = Math.sin(m / 700) * 0.12; anim = m > 900 ? "wave" : "idle"; }
  else if (mundo.donde === "fuera") { x = ended ? 2.35 : 1.95; y = ended ? 2.0 : 3.1 - chato() * 1.1; z = ended ? -1.6 : -2.6; if (ended) { cara = "cat"; } x += Math.sin(ms / 1900) * 0.35; rot = -0.25; if (v?.phase === "cuentas") { anim = "cheer"; cara = "cat"; } }
  else {
    const susto = v?.phase === "susto", vio = v && (v.phase === "play" || v.phase === "ensena" || (v.phase === "cuarto" && e > MIRADA)); x = -1.55; y = 2.05; z = grupo(v, e) - 2.9; rot = 0.3; const b = vio ? miedo(peligro(v)) : 0; if (vio) { cara = PCARA[b]; anim = b === 3 ? "panic" : "idle"; } if (susto) { cara = e > 2600 ? "happy" : "ouch"; anim = e > 2600 ? "cheer" : "panic"; if (e > 2900 && e < 4700) globo(`h${v.noche}`, "¡Horo horo horo!", cabeza(g).add(V(0, 0.1, 0))); if (al(`h${v.noche}·${v.cuarto}`, e, 2900)) audio.efecto("horo"); }
    if (v?.phase === "play" && e < 4200) globo(`z${v.noche}${v.cuarto}`, PDICE[b], cabeza(g).add(V(0, 0.1, 0)));
  }
  g.root.scale.setScalar(esc); g.root.position.set(x, y + Math.sin(ms / 520) * 0.07, z); g.root.rotation.set(0.04, rot, Math.sin(ms / 830) * 0.05); g.anima(anim); g.cara(cara); g.update(dt); turn(g, "legL", X, 0.35); turn(g, "legR", X, 0.55);
}
function espectros(v, t, ms) {
  const susto = v?.phase === "susto", e = v ? t - v.at : 0, victimas = susto ? v.players.flatMap((p, i) => (adentro(p) ? [i] : [])) : [];
  fantasmas.forEach((f, i) => {
    f.visible = false; const s = ms / 1000;
    if (susto && e > 2350 && i < Math.max(3, victimas.length)) { const quien = victimas[i % victimas.length], pasa = 2950 + quien * 150 + (i >= victimas.length ? 260 : 0), k = (e - pasa + 620) / 1500, zg = zc(v.cuarto); if (k > 0 && k < 1) { f.visible = true; f.position.set(sitio(v, quien) + Math.sin(k * 8 + i) * 0.3 * Math.abs(k - 0.41), 0.75 + Math.abs(k - 0.41) * 2.1, zg - 4.2 + k * 10.2); f.rotation.set(0.1, Math.sin(s * 5 + i) * 0.2, Math.sin(s * 7 + i) * 0.12); f.scale.setScalar(0.95); if (al(`f${v.noche}${v.cuarto}${i}`, k, 0.2, 0.2)) audio.efecto("fantasma", i); } return; }
    if (i > 2) return; const p = u !== null && u >= E.perona && u < E.muestra; if (p) { const a = s * 1.5 + (i * PI * 2) / 3; f.visible = true; f.position.set(Math.cos(a) * 1.75, 2.0 + Math.sin(s * 2 + i * 2) * 0.35, zc(3) + Math.sin(a) * 1.1 - 0.2); f.scale.setScalar(0.72); }
    else if (mundo.donde === "fuera") { const a = s * 0.42 + i * 2.1; f.visible = true; f.position.set(Math.cos(a) * 3.1, 2.7 + Math.sin(s * 1.3 + i) * 0.4, -2.4 + Math.sin(a) * 1.4); f.scale.setScalar(0.62); }
    else if (v && i < 2 && u === null) { const a = s * 0.6 + i * 3.1, z = grupo(v, e) - 5.4; f.visible = true; f.position.set((i ? 1 : -1) * (2.05 + Math.sin(a) * 0.25), 2.9 + Math.sin(s * 1.4 + i * 2) * 0.35, z); f.scale.setScalar(0.6); }
    f.rotation.set(0, Math.sin(s * 0.9 + i) * 0.5, Math.sin(s * 1.7 + i) * 0.1);
  });
}
/** El salón a esta hora: velas, el montón de este cuarto y la linterna. */
function sala3d(v, t, ms, dt) {
  const e = t - v.at, k = v.phase === "noche" || u !== null && u < E.muestra ? (u !== null ? 9 : 0) : v.phase === "cuarto" || v.phase === "susto" ? (e > 500 ? v.cuarto : v.cuarto - 1) : v.cuarto, z = grupo(v, e); if (mundo.velas(k, dt, !vivo) && vivo && v.phase === "cuarto") audio.efecto("vela");
  const hay = v.phase === "cuarto" ? 1 - suave((e - VUELA - 200) / 750) : v.phase === "susto" && e > 0 ? 1 : 0; mundo.botin.visible = hay > 0.02 && !(u !== null && u < E.muestra); mundo.botin.position.set(0, 0, zc(v.cuarto) - 1.45); mundo.pila.scale.setScalar((0.62 + 0.075 * v.cuarto) * Math.max(0.02, hay)); mundo.farol.intensity = 5.2; mundo.farol.position.set(0, 1.5, z + 1.4);
}
function escena(v, t, ms, dt) {
  const fuera = !v || ended || v.phase === "cuentas" || v.phase === "over" || (v.phase === "noche" && t - v.at < ENTRAN) || (u !== null && u < E.moria), cambio = mundo.lugar(fuera ? "fuera" : "dentro"); if (cambio) { view = null; mundo.apaga(); if (!fuera && v.phase === "noche") { entra.destello("#120a22", 0.9); audio.efecto("puerta"); audio.ponte("adentro"); } }
  if (v?.phase !== "susto") mundo.enojo(0); const m = u === null ? 0 : u - E.muestra, mv = m >= 0 && u !== null ? ensayo(m, t) : v; if (!fuera || !v) for (const p of pilas) p.visible = false; for (const g of dobles) if (!(u !== null && m >= 0)) g.root.visible = g.sombra.visible = false;
  if (fuera) {
    mundo.burbuja.visible = false; mundo.farol.intensity = 3; mundo.farol.position.set(0, 1.8, 1.6); mundo.sombra(0, 1); if (ended && guys[0]?.podio) { guys.forEach((g) => g.update(dt)); } else patio(v, t, ms, dt); if (u !== null) for (const g of guys) g.root.visible = g.sombra.visible = false;
    moria.root.visible = ended; if (ended) { moria.root.scale.setScalar(1.25); moria.root.position.set(-2.3, 0, -2.4); moria.root.rotation.set(0.08, 0.35, 0); moria.anima("sit"); moria.cara("cry"); moria.update(dt); if (Math.random() < dt * 7) mundo.dibujo("lagrima", V(-2.3 + (Math.random() < 0.5 ? -0.7 : 0.75), 1.5, -1.6), { de: 0.28, a: 0.36, vida: 0.8, giro: 0, v: V((Math.random() - 0.5) * 2, 1.7, 0.3), cae: 6 }); }
    if (ended || (v && v.phase === "cuentas") || !v) dama(v, t, ms, dt); else perona.root.visible = false; espectros(v, t, ms); return;
  }
  if (u !== null && m < 0) { for (const g of guys) g.root.visible = g.sombra.visible = false; mio.visible = false; } else { if (u !== null) for (const g of guys) g.root.visible = g.sombra.visible = false; salon(u !== null ? dobles : guys, mv, t, ms, dt); }
  gigante(m >= 0 && u !== null ? mv : u !== null ? { phase: "noche", at: t, noche: 0, cuarto: 1 } : mv, t, ms, dt); sala3d(u !== null && m < 0 ? { ...v, phase: "noche", at: t, cuarto: 1 } : mv, t, ms, dt); if (u !== null && u < E.perona || v.phase === "noche") perona.root.visible = false; else dama(mv, t, ms, dt); espectros(mv, t, ms);
}
/** Al empezar la noche: cuándo se pasa de afuera a adentro. */
const ENTRAN = 1850;

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V();
/** 0 = teléfono parado · 1 = caja cuadrada (OBS) o acostada: hay menos alto, y la cara de Moria tiene que verse. */
const chato = () => suave((innerWidth / innerHeight - 0.55) / 0.27);
const ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
/** Moria de cerca, sin mover la cámara de donde está el grupo: solo se acerca el lente. */
const cerca = (z, w, h, y = 4.4) => ({ x: 0, y, z: ZM + 1.5, w, h, tilt: -0.02, dist: z + 12 - ZM - 1.5 });
function toma(v, t) {
  const c = chato(); if (ended) return { x: 0, y: 1.25, z: 0, w: 5.6, h: 3.5, tilt: 0.07, dist: 13, e: 9 };
  if (!v) return { x: 0, y: 1.6, z: 0, w: 5.2, h: 3.9, tilt: 0.05, dist: 13, e: 4 };
  const e = t - v.at, z = grupo(v, e), f = sacri.foco(); if (f) { if (f.de === "todos") return { x: 0, y: 1.0, z, w: 5.4, h: 3.6, tilt: 0.14, dist: 12, e: 7 }; const b = f.de === "b"; return { x: f.at.x * 0.8, y: b ? 1.9 : 0.8, z: f.at.z, w: b ? 4.4 : 3.2, h: b ? 4.8 : 3.2, tilt: 0.12, dist: 12, e: b ? 9 : 7 }; }
  if (v.phase === "cuentas") return { x: 0, y: 1.05, z: 0.3, w: 5.3, h: 3.3 + c * 0.9, tilt: 0.12, dist: 12, e: 6 };
  if (v.phase === "noche") { if (e < ENTRAN) { const q = suave(e / ENTRAN); return { x: 0, y: 2.1 - q * 0.3, z: -q * 3, w: 6.2 - q * 1.6, h: 5.4 - q * 1.4, tilt: 0.05, dist: 14, corta: true }; } const q = (e - ENTRAN) / (R.NOCHE - ENTRAN); return { ...cerca(4, 9.5 - q * 1.6, 9 - q * 1.6, 4.1), corta: true }; }
  if (v.phase === "susto" && e >= R.GRITO && e < R.GRITO + 1250) { const q = brinco((e - R.GRITO) / 260); return { ...cerca(z, 13 - q * 4.6, 12 - q * 4.6, 4.6), corta: true }; }
  if (v.phase === "susto" && e >= R.GRITO) return { x: 0, y: 1.25 + c * 0.6, z: z - 0.2, w: 5.2, h: 3.7 + c * 1.5, tilt: 0.1 - c * 0.04, dist: 12, e: 9, salta: `s${v.noche}` };
  if (v.phase === "cuarto" && e > MIRADA && e < 2500) return { ...cerca(z, 10, 8.8, 4.6), e: 7, lente: true };
  if (v.phase === "ensena" && e < 1500) return { x: 0, y: 1.0 + c * 0.5, z, w: 5.0, h: 2.7 + c * 1.4, tilt: 0.11 - c * 0.05, dist: 12, e: 7 };
  const lejos = v.phase === "play" ? 0.25 * suave(e / 6000) : 0; return { x: 0, y: 2.0 + c * 0.55, z: z - 0.4, w: 5.5 - lejos, h: 4.9 - lejos + c * 1.35, tilt: 0.1 - c * 0.055, dist: 12, e: 6 };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra) return null; const libre = entra.libre, k = ancho();
  if (u < E.moria) { const q = calm ? 0.7 : paso(u, 0, E.moria); return { x: 0.9 - q * 0.9, y: 8.2 - q * 2.6, z: -4, w: 13 - q * 3.6, h: 17 - q * 5.4 - k * 3, tilt: -0.05 + q * 0.03, yaw: 0.26 - q * 0.26, dist: 34 - q * 8, ...libre }; }
  if (u < E.perona) { const q = calm ? 0.6 : paso(u, E.moria, E.perona); return { x: 0, y: 1.6 + q * 2.8, z: ZM + 1.5, w: 8.6 - q * 0.6, h: 9 - q * 0.6 - k * 0.4, tilt: 0.1 - q * 0.12, yaw: calm ? 0 : 0.13 - q * 0.13, dist: 15, ...libre }; }
  const q = (u - E.perona) / R.TOMAS.perona; return { x: 0, y: 2.25, z: zc(3), w: 4.3 - q * 0.4, h: 3.5 - q * 0.3, tilt: 0.03, yaw: calm ? 0 : -0.16 + q * 0.2, dist: 11, ...libre };
}
let salto = "", lente = false;
/** El botón de sacrificio, debajo de lo que lleva cada quien. */
let topeSacri = 0; const sacriTop = (y) => { if (Math.abs(y - topeSacri) > 1) { topeSacri = y; document.documentElement.style.setProperty("--sacri-top", `calc(${Math.round(y) + 8}px - var(--sat,env(safe-area-inset-top)))`); } };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), padR = !wide && (shown($("miedo")) || shown($("pad"))), pnl = shown($("panel")), marca = shown($("marca")); if (marca && !wide) sacriTop(marca.bottom);
  const free = { top: ended ? 24 : wide ? 62 : marca ? marca.bottom + 14 : 120, bottom: pnl && !wide ? H - pnl.top + 62 : padR ? H - padR.top + 40 : wide ? (shown($("miedo")) ? H - shown($("miedo")).top + (H <= 480 ? 24 : 34) : 48) : 74, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 }; if (!playing() && !wide) free.top = 250;
  const m = u !== null && u >= E.muestra ? ensayo(u - E.muestra, t) : v, goal = { yaw: 0, ...free, ...toma(m, t) }, p = plano(), e = goal.e, corta = goal.corta || p; lente = Boolean(goal.lente); for (const q of ["e", "corta", "lente"]) delete goal[q]; if (goal.salta && salto !== goal.salta) { salto = goal.salta; view = null; } delete goal.salta;
  if (corta) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? 60 : e) * dt); for (const [key, val] of Object.entries(goal)) view[key] = view[key] == null ? val : view[key] + (val - view[key]) * q; }
  shake = Math.max(0, shake - dt * 2.2); const q = calm ? 0 : Math.min(1, shake * shake) * 0.16 * (view.dist / 14), ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H); pintaGlobos();
}
/** Los nombres: a sus pies. Nunca uno encima de otro, ni detrás de los botones. */
function etiquetas(v, W, H) {
  const puestos = [], caja = $("miedo"), fondo = !caja.hidden ? caja.getBoundingClientRect().top - 6 : H - 4, lejos = !ended && view.z < ZM + 4; tags.map((g, i) => {
    const w = guys[i], p = w.root.position; g.hidden = !w.root.visible || lejos || lente || u !== null || w.corre; if (g.hidden) return null; const suelo = ended || v?.phase === "cuentas" ? 0 : p.y, [x, y] = project(a1.set(p.x, suelo, p.z + (pilas[i].visible ? pilas[i].scale.x * 0.8 : 0.34))); if (ended && w.podio) { const q = enPodio(g, x, y); return q && { g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight }; }
    if (y > fondo + 40 || x < -30 || x > W + 30) { g.hidden = true; return null; } const a = g.offsetWidth, h = g.offsetHeight; return { g, x: Math.min(W - a / 2 - 4, Math.max(a / 2 + 4, x)), y: Math.min(y + 3, fondo - h), w: a, h };
  }).filter(Boolean).sort((a, b) => a.y - b.y || a.x - b.x).forEach((t) => { for (let n = 0; n < 4; n++) { const o = puestos.find((q) => Math.abs(q.x - t.x) < (q.w + t.w) / 2 + 3 && t.y < q.y + q.h + 3 && q.y < t.y + t.h + 3); if (!o) break; t.y = o.y + o.h + 4; } puestos.push(t); t.g.style.setProperty("--at", `translate(${t.x}px,${t.y}px) translateX(-50%)`); });
}

// ---------- Lo que se lee ----------
const SENAL = [T("Ronca profundo", "Snoring deeply"), T("Habla dormido…", "Talking in his sleep…"), T("¡Su sombra se mueve!", "His shadow is moving!"), T("¡Abrió un ojo!", "He opened one eye!")];
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
function marcador(v, t) {
  const on = Boolean(v) && !ended && v.phase !== "intro" && !document.documentElement.classList.contains("cine"); $("marca").hidden = !on; if (!on) return; const e = t - v.at;
  fichas.forEach((f, i) => {
    const p = v.players[i], sube = v.phase === "cuarto" ? v.toca * (1 - clamp((e - VUELA - 350) / 700)) : 0, sigue = adentro(p) && !(v.phase === "ensena" && p.p === 0 && e > R.VOLTEA), junta = v.phase === "ensena" && p.p === 0 && e < 1500 && !v.extras ? p.gano : 0, robo = v.phase === "susto" && adentro(p) && e < 2600;
    pon(f.children[1], oro(p.casa - junta)); const fin = v.phase === "noche" ? null : robo ? null : p.fin, costal = robo ? p.perdio : p.bolsa - sube; f.className = `ficha${i === me() ? " me" : ""}${!sigue && fin ? ` ${fin}` : fin === "perdio" ? " perdio" : ""}${v.phase === "play" && sigue && (p.ya || (i === propio() && mia?.k === clave(v))) ? " ya" : ""}`;
    pon(f.children[2], !p.juega ? T("Mirando el desempate", "Watching the tiebreak") : v.phase === "noche" ? "" : fin === "volo" ? T("Voló", "Blown up") : fin === "perdio" ? (p.perdio ? T(`Perdió ${oro(p.perdio)}`, `Lost ${oro(p.perdio)}`) : T("¡Atrapado!", "Caught!")) : fin === "salvo" && (!sigue || v.phase === "cuentas") ? T(`A salvo +${oro(p.gano)}`, `Safe +${oro(p.gano)}`) : T(`En el costal ${oro(costal)}`, `In the sack ${oro(costal)}`));
  });
}
/** El medidor: la última señal, y qué pasó en el cuarto que sigue. */
function miedometro(v, t) {
  const c = u !== null ? (u >= E.muestra ? ensayo(u - E.muestra, t) : null) : v, e = c ? t - c.at : 0, on = Boolean(c) && !ended && ["cuarto", "play", "ensena", "susto"].includes(c.phase); $("miedo").classList.toggle("abajo", u !== null || MIRA || !adentro(v.players[propio()])); medidor.muestra(on); if (!on) return medidor.marca(null);
  if (c.phase === "susto") return e < R.GRITO ? medidor.marca(0.9, { texto: "…", chico: "", nervios: 2.5 }) : medidor.marca(1, { texto: T("¡¡Despertó!!", "He's awake!!"), chico: T("Los de adentro pierden", "Everyone inside loses"), nervios: 2 });
  if (c.phase === "cuarto" && e < MIRADA) return medidor.marca(null, { texto: c.cuarto > 1 ? T("¡Sigue dormido!", "Still asleep!") : T("¿Cómo duerme?", "How's he sleeping?"), chico: "" });
  medidor.marca(peligro(c));
}
function script(v, t) {
  marcador(v, t); miedometro(v, t); $("estudio").hidden = true; const pad = $("pad"); if (!v || ended) return; const own = v.players[propio()], e = t - v.at, dentro = Boolean(own) && adentro(own), cual = v.extras ? T(`Desempate`, `Tiebreak`) : T(`Noche ${v.noche} de ${v.noches}`, `Night ${v.noche} of ${v.noches}`);
  const listo = dentro && !paused() && (v.phase === "play" ? t < v.until && real() >= v.wait : v.phase === "cuarto" && e > MIRADA); pad.classList.toggle("no", !listo); pad.classList.toggle("fue", !dentro || u !== null || !["cuarto", "play"].includes(v.phase)); const p = mia?.k === clave(v) ? mia.p : null; pad.classList.toggle("ya", p !== null); $("voy").classList.toggle("on", p === 0); $("sigo").classList.toggle("on", p === 1); if (dentro) { pon($("voy").lastElementChild, T(`Guardo ${oro(own.bolsa)} seguro`, `Save ${oro(own.bolsa)} for sure`)); pon($("sigo").lastElementChild, T(`Arriesgo ${oro(own.bolsa)} por más`, `Risk ${oro(own.bolsa)} for more`)); }
  if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), cual);
  if (v.phase === "intro") { const m = u - E.muestra; return say(m < M1 - 900 ? T("Junta oro en cada cuarto", "Grab gold in every room") : m < M1 + R.VOLTEA ? T("¿Sigues o te vas?", "Stay or leave?") : m < M2 - 200 ? T("Se va: ¡ese oro ya es suyo!", "She leaves: that gold is hers!") : m < M2 + 650 ? T("Sigue: va por más…", "She stays: wants more…") : T("¡Despertó! Lo pierde todo", "He woke up! She loses it all"), m < M1 - 900 ? T("Más adentro, más oro", "Deeper in, more gold") : m < M1 + R.VOLTEA ? T("Fíjate en el medidor de miedo", "Watch the fear meter") : T("Vete antes de que despierte", "Leave before he wakes up")); }
  if (v.phase === "noche") { if (al(`n${v.noche}`, e, 60)) { big(v.extras ? T("¡Desempate!", "Tiebreak!") : v.doble ? T("¡Última noche!", "Last night!") : T(`Noche ${v.noche}`, `Night ${v.noche}`), 1.5); audio.efecto("campana"); audio.volumen(0.3); audio.tension(0); } return say(v.extras ? T("Solo entran los empatados", "Only the tied players go in") : v.doble ? T("¡Todo el oro vale doble!", "All gold counts double!") : v.noche === 1 ? T("Gana quien guarde más oro", "Most gold saved wins") : T("Shhh… sin hacer ruido", "Shhh… not a sound"), v.extras ? "" : cual); }
  if (v.phase === "cuarto") { if (e < 120) { audio.ponte("adentro"); audio.volumen(0.3); } audio.tension((v.cuarto - 1) / 7); return e < MIRADA ? say(T(`Cuarto ${v.cuarto}`, `Room ${v.cuarto}`), T(`${oro(v.toca)} de oro para cada quien`, `${oro(v.toca)} gold each`)) : say(SENAL[v.senal], T(`Cuarto ${v.cuarto}`, `Room ${v.cuarto}`), `k${v.senal}`); }
  if (v.phase === "play") {
    const left = Math.ceil((v.wait - real()) / 1000); if (left > 0) { if (left !== countdown) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left; return say(T("¡Seguimos!", "Back to it!"), cual); }
    const falta = (v.until - t) / R.NIVEL[v.level].piensa, segs = Math.ceil((v.until - t) / 1000), n = v.players.filter(adentro).length, yaN = v.players.filter((q) => adentro(q) && q.ya).length; $("estudio").hidden = false; $("estudio").firstChild.style.transform = `scaleX(${clamp(falta)})`; $("estudio").classList.toggle("poco", segs <= 3); if (segs !== countdown && segs <= 3 && segs > 0 && !v.listos) audio.efecto("tic", segs); countdown = segs;
    if (mia?.k === clave(v) && dentro && !own.ya && performance.now() - mandado > 900) manda(); else if (mia?.k === clave(v) && dentro && mia.veces < 2 && performance.now() - mandado > 450) { mia.veces++; manda(); }
    return say(SENAL[v.senal], dentro ? (p === null ? T("¿Sigues o te vas?", "Stay or leave?") : T("Puedes cambiar hasta el final", "You can still change")) : own?.fin === "salvo" ? T("Estás a salvo, mira a los demás", "You're safe, watch the others") : own && !own.in ? (sacri.mirando() ?? T("Mirando…", "Watching…")) : T(`Ya escogieron ${yaN} de ${n}`, `${yaN} of ${n} have chosen`), `k${v.senal}`);
  }
  if (v.phase === "ensena") {
    if (al(`r${v.noche}·${v.cuarto}`, e, 0)) audio.efecto("redoble"); if (al(`d${v.noche}·${v.cuarto}`, e, R.VOLTEA)) audio.efecto("destapa"); const van = v.players.filter((q) => q.fin === "salvo" && q.p === 0).length, quedan = v.players.filter((q) => adentro(q) && q.p === 1).length; if (van && al(`c${v.noche}·${v.cuarto}`, e, 1250)) audio.efecto("corre");
    if (own?.p === 0 && adentro(own) && al(`v${v.noche}·${v.cuarto}`, e, 1000)) { audio.efecto("salvo"); navigator.vibrate?.(30); big(own.tarde ? T("¡Se acabó el tiempo!", "Time's up!") : T(`¡A salvo! +${oro(own.gano)}`, `Safe! +${oro(own.gano)}`), 1.3); }
    return say(e < R.VOLTEA ? T("¿Quién sigue?", "Who's staying?") : !quedan ? T("¡Se van todos!", "Everyone leaves!") : !van ? T("¡Siguen todos!", "Everyone stays!") : quedan === 1 ? T("¡Queda una persona!", "Only one stays!") : T(`Siguen ${quedan}`, `${quedan} stay`), cual);
  }
  if (v.phase === "susto") { if (e < R.GRITO) return say("…", T(`Cuarto ${v.cuarto}`, `Room ${v.cuarto}`)); if (dentro && al(`e${v.noche}`, e, 3100)) audio.efecto("pierde"); return say(T("¡Moria despertó!", "Moria woke up!"), dentro ? T(`Perdiste ${oro(own.perdio)} de oro`, `You lost ${oro(own.perdio)} gold`) : own?.fin === "salvo" ? T("¡Te saliste a tiempo!", "You got out in time!") : T("Pierden lo de esta noche", "They lose tonight's gold"), "k3"); }
  if (v.phase === "cuentas") { const top = Math.max(...v.players.map((q) => q.casa)), van = v.players.flatMap((q, i) => (q.casa === top ? [i] : [])); return say(!top ? T("Nadie ha guardado nada", "No one has saved any gold") : van.length > 1 ? T("¡Van empatados!", "It's a tie!") : van[0] === me() ? T("¡Vas ganando!", "You're winning!") : T(`Va ganando ${quien(van[0])}`, `${quien(van[0])} is winning`), cual); }
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew) return; const v = playing() ? room.view : null, t = reloj(v, now());
  entrada(v, t); script(v, t); if (!paused() || !v) escena(v, t, ms, dt); else { moria.update(dt * 0.4); perona.update(dt); } frameCamera(dt, v, t); medidor.mueve(paused() ? 0 : dt, ms); mundo.mueve(paused() ? 0 : dt, ms, mundo.donde === "dentro" ? camera.position.z : 0); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);

/** En este aparato, sin internet: las mismas reglas y tres que juegan solos, cada uno a su manera (miedoso, normal, valiente y loco). */
function demo() {
  const own = HASH.has("ver") ? -1 : 0, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(","), m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Date.now() + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, noches: Number(HASH.get("n")) || 5, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: JSON.parse(JSON.stringify(R.view(s))), places: R.places(s) }; luego(() => estado(x)); }; globalThis.__s = s;
  const ESTILO = [[0.93, 0.75, 0.35, 0.08], [0.99, 0.93, 0.7, 0.3], [0.75, 0.35, 0.1, 0.02], [1, 1, 0.95, 0.75]], bots = s.players.map(() => ({ k: "", at: 0 }));
  sala = { jugada: (d) => luego(() => R.move(s, own, d, Date.now()) && send()), ahora: () => Date.now(), salir() {} };
  setInterval(() => {
    const t = Date.now(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; }
    if (s.phase === "play") s.players.forEach((p, i) => {
      const b = bots[i], k = `${s.noche}·${s.cuarto}`; if (!adentro(p) || (i === own && !SOLO)) return; if (b.k !== k) Object.assign(b, { k, at: t + 700 + Math.random() * R.NIVEL[level].piensa * 0.55 }); if (p.p !== null || t < b.at || t < s.wait) return;
      if (R.move(s, i, { r: s.noche, c: s.cuarto, p: Math.random() < ESTILO[i][s.senal] - s.cuarto * 0.035 ? 1 : 0 }, t)) any = true;
    });
    if (sacri.prueba(R, s, t) || any) send();
  }, 16);
  estado({ ...m, status: "playing", view: JSON.parse(JSON.stringify(R.view(s))) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); await document.fonts?.load('60px "Lilita One"').catch(() => {}); mundo = crearMundo(stage); c.listo(stage.renderer);
    moria = c.crear({ color: COLORES[0], ropa: TRAJES.moria.ropa }); perona = c.crear({ color: COLORES[0], ropa: TRAJES.perona.ropa }); for (const g of [moria, perona]) { g.root.visible = false; scene.add(g.root); } fantasmas = Array.from({ length: 5 }, () => mundo.fantasma());
    dobles = ["#e23b32", "#2f8df0"].map((color, i) => muneco(c.crear({ color }), i)); for (const g of dobles) g.root.visible = false;
    mio = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.48, 48).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false })); mio.renderOrder = 3; mio.visible = false; scene.add(mio); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__thriller = { get room() { return room; }, get guys() { return guys; }, stage, elige, get mundo() { return mundo; }, get view() { return view; } };
