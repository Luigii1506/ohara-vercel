// «Duelo de espadas»: dibujo, cámaras, el toque y el sonido. Las reglas (las mismas de la sala) están en espadas-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&d=2][&g=3][&bucle=1]   en este aparato, sin guardar nada, contra una que juega sola (así se ve en Studio)
// TODO lo que se ve sale de la hora de la sala (`t` = cuánto lleva la parte que va). Lo único que mide el teléfono es TU reacción: desde que él pintó
// la señal hasta que tocaste, así no gana quien tiene mejor internet.
import * as THREE from "three";
import * as R from "./espadas-reglas.js";
import * as audio from "./espadas-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo } from "./mundo.js";
import { crearBanda, crearEspada, crearEstela } from "./espada.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
// En español siempre (dueño 2026-12-27), aunque el teléfono esté en inglés; solo cambia a quien ESCOGIÓ inglés en el menú de Ohara.
const EN = !OBS && /(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#ffb52a", "#ff6a9c", "#ff5a3a", "#7fb0ff", "#ffffff"], PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, tramo = (t, a, b) => suave((t - a) / (b - a)), mix = (a, b, k) => a + (b - a) * k, sale = (x) => 1 - (1 - clamp(x)) ** 3;
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
let mundo, crew, shanks, copa, duelo = [], shake = 0, k = 1; // k: 0 = teléfono parado … 1 = pantalla ancha
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), m4 = new THREE.Matrix4(), a0 = V(), a1 = V(), a2 = V(), a3 = V(), eF = V(), eS = V(), eB = V(), eE = V(), eN = V(), mano = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
/** Apunta un hueso (el que sigue es `child`) hacia un punto del mundo. */
function apunta(g, bone, child, target, fuerza = 1) { const b = g.bones[bone], c = g.bones[child]; if (!b || !c) return; b.updateWorldMatrix(true, true); a0.setFromMatrixPosition(b.matrixWorld); a1.setFromMatrixPosition(c.matrixWorld).sub(a0).normalize(); a2.copy(target).sub(a0).normalize(); spin.setFromUnitVectors(a1, a2); if (fuerza < 1) spin.slerp(q1.identity(), 1 - fuerza); b.parent.getWorldQuaternion(q0); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); b.updateMatrixWorld(true); }

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], ended = false, seenPhase = "";
/** Mi toque de esta ronda: { r, at } (r null = me adelanté). `vio` = a qué hora de este teléfono se vio la señal. */
let mia = null, vio = null, pintada = false;
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, juego = () => me() >= 0 && !MIRA && !HASH.has("solo");
/** Qué tan lejos se paran: detrás de tu hombro caben más lejos; de lado, según el ancho. */
const PARADA = () => (juego() ? mix(2.1, 2.6, k) : mix(1.75, 2.75, k)), PASO = () => mix(1.5, 2.5, k);

/** Poses. La mano (f al frente, u arriba, s hacia su lado), la hoja (`a` = ángulo: 0 al frente, π/2 arriba, π atrás; `z` = qué tanto se abre), y el cuerpo. */
const POSES = {
  quieta: { f: 0.12, u: 0.6, s: 0.5, a: -0.5, z: 0.25, lean: 0, twist: 0, legs: 0, down: 0, otra: 0 },
  zoro: { f: -0.12, u: 0.66, s: 0.44, a: 3.36, z: 0.24, lean: 0.34, twist: -0.42, legs: 1.0, down: 0.09, otra: 0.0 },
  mihawk: { f: 0.42, u: 0.84, s: 0.4, a: 0.42, z: 0.12, lean: -0.05, twist: 0.3, legs: 0.34, down: 0.0, otra: 0 },
  zoroFin: { f: 0.5, u: 0.8, s: 0.42, a: 6.5, z: 0.3, lean: 0.42, twist: 0.4, legs: 1.25, down: 0.14, otra: 0 },
  mihawkFin: { f: 0.46, u: 0.74, s: 0.42, a: -0.34, z: 0.34, lean: 0.3, twist: 0.42, legs: 1.05, down: 0.1, otra: 0 },
  mihawkAlto: { f: 0.2, u: 1.15, s: 0.56, a: 2.1, z: 0.3, lean: -0.1, twist: -0.2, legs: 0.7, down: 0.04, otra: 0 },
  choqueZ: { f: 0.42, u: 0.92, s: 0.3, a: 1.18, z: 0.05, lean: 0.36, twist: 0.1, legs: 1.05, down: 0.08, otra: 1 },
  choqueM: { f: 0.42, u: 0.92, s: 0.3, a: 1.18, z: -0.12, lean: 0.36, twist: 0.1, legs: 1.05, down: 0.08, otra: 1 },
  coco: { f: 0.42, u: 1.12, s: 0.4, a: 0.35, z: 0.1, lean: 0.12, twist: 0.2, legs: 0.3, down: 0, otra: 0 },
  arribaZ: { f: 0.1, u: 1.2, s: 0.62, a: 1.45, z: 0.35, lean: -0.05, twist: 0, legs: 0.3, down: 0, otra: 0 },
};
const guardia = (d) => (d.i ? "mihawk" : "zoro"), remate = (d) => (d.i ? "mihawkFin" : "zoroFin");
const posa = (d, name, sig = 9, extra) => { Object.assign(d.q, POSES[name], extra); d.sig = sig; d.pose = name; };

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}·${s.avatar}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const d of duelo) scene.remove(d.g.root, d.arma.root, d.estela.root, d.saya, ...d.banda.todo); $("tags").replaceChildren(); duelo = []; tags = [];
  room.seats.forEach((s, i) => {
    const lado = i ? 1 : -1, color = COLORES[s.color] ?? COLORES[0], g = crew.crear({ color, ropa: TRAJES[i ? "mihawk" : "zoro"].ropa }), own = i === me(); g.root.rotation.order = "YXZ"; scene.add(g.root); viste(g); g.lista.then(() => viste(g));
    const arma = crearEspada({ tipo: i ? "yoru" : "enma", color, ...mundo.negro, tinta: mundo.tinta }), estela = crearEstela({ scene, color: i ? "#b58cff" : "#8fe6ff" }), banda = crearBanda({ scene, color, toon: mundo.negro.toon }); scene.add(arma.root); const saya = new THREE.Group(); scene.add(saya);
    const d = { i, lado, color, g, arma, estela, banda, saya, cerca: i ? "L" : "R", lejos: i ? "R" : "L", x: lado * 9, y: 0, z: 0, gx: 0, giro: -lado * PI / 2, rx: 0, rz: 0, primera: true, anim: "idle", p: { ...POSES.quieta }, q: { ...POSES.quieta }, sig: 9, guarda: true, filo: false, x0: 0, z0: 0, rest: Object.fromEntries(SOLOS.map((n) => [n, g.bones[n].quaternion.clone()])) }; duelo.push(d);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push(t);
    const card = document.querySelectorAll("#top .lado")[i]; card.style.setProperty("--c", color); card.firstChild.replaceChildren(...foto(s)); card.lastChild.replaceChildren();
  });
}
/** Con la señal todo se vuelve silueta: también ellas. */
const viste = (g) => g.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (!m.isShaderMaterial) mundo.entinta(m, true); });
const foto = (s) => [s.avatar ? el("img", { src: s.avatar, alt: "" }) : s.name.replace("@", "").slice(0, 1).toUpperCase()];
function marcador(v, menos = -1) { const need = v.gana; document.querySelectorAll("#top .lado").forEach((card, i) => { const box = card.lastChild, w = v.players[i].w - (menos === i ? 1 : 0); while (box.children.length < need) box.append(el("i")); while (box.children.length > need) box.lastChild.remove(); [...box.children].forEach((p, j) => p.classList.toggle("on", j < w)); }); }

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const key = text + small; if (key === said) return; said = key; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, cls = "", small = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.replaceChildren(text, ...(small ? [el("small", { textContent: small })] : [])); b.style.setProperty("--t", `${secs}s`); b.className = `${cls}${text.length > 17 ? " largo" : ""}`; void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
let dicho = ""; /** «Espera…» abajo, donde se toca. */ function toca(text, small = "") { const key = text + small; if (key === dicho) return; dicho = key; $("toca").hidden = !text; $("toca").lastChild.replaceChildren(text, ...(small ? [el("small", { textContent: small })] : [])); }
const ya = (text, no = false) => { $("ya").hidden = !text; $("ya").textContent = text ?? ""; $("ya").className = no ? "no" : ""; };
const show = $("show"); let puesto = "";
/** Un letrero del show a la vez (título, ficha, VS): `key` null = lo quita. */
function letrero(key, make) { if (puesto === (key ?? "")) return; puesto = key ?? ""; for (const e of show.children) { e.classList.add("bye"); setTimeout(() => e.remove(), 260); } if (key) show.append(make()); }
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const project = (p) => { a3.copy(p).project(camera); return [((a3.x + 1) / 2) * innerWidth, ((1 - a3.y) / 2) * innerHeight]; };
function destello(alpha = 0.8, ms = 260, color = "#fff") { if (calm) alpha *= 0.3; const f = $("flash"); f.style.background = color; f.animate([{ opacity: alpha }, { opacity: 0 }], { duration: ms, easing: "ease-out" }); }
const soloNombre = (i) => room.seats[i].name.replace(/^@/, ""), seg = (r) => `${r}\u00a0ms`;
/** Tu mejor reacción de siempre, en este teléfono. */
const RECORD = "ohara-espadas-record", record = () => { try { return Number(localStorage.getItem(RECORD)) || null; } catch { return null; } };

function waiting() {
  const missing = room.seats.filter((s) => !s.here), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : missing.length > 1 ? T("Faltan las dos", "Waiting for both") : T(`Falta ${soloNombre(room.seats.indexOf(missing[0]))}`, `Waiting for ${soloNombre(room.seats.indexOf(missing[0]))}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : "");
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com\u200b/juegos", "Go to oharatcg.com\u200b/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("No te muevas… cuando TODA la pantalla se ponga roja, ¡toca! La primera corta. Si tocas antes, pierdes la ronda.", "Stay still… when the WHOLE screen turns red, tap! The first one cuts. Tap too early and you lose the round.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], P = room.view.players;
  for (const p of rank) { const s = room.seats[p.seat], ms = P[p.seat].mejor, row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "ronda" : "rondas"}`, `${p.score} ${p.score === 1 ? "round" : "rounds"}`), ms ? seg(ms) : "", b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).map((q) => q.replaceAll(" ", "\u00a0")).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  const mejor = own && P[own.seat].mejor, antes = record(), nuevo = mejor && (!antes || mejor < antes); if (nuevo) try { localStorage.setItem(RECORD, mejor); } catch { /* sin guardar */ }
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), ...(mejor && !MIRA ? [el("p", { textContent: nuevo ? T(`¡Tu mejor reacción: ${seg(mejor)}!`, `Your best reaction yet: ${seg(mejor)}!`) : T(`Tu récord sigue en ${seg(antes)}`, `Your record is still ${seg(antes)}`) })] : []), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("say").hidden = $("top").hidden = true; said = ""; letrero(null); toca(""); $("cine").classList.remove("on"); fuera(); mundo.entintado(0); ya(null); mundo.luz(1); mundo.fiesta(1);
  const d = duelo[won.seat]; d.g.cara("happy"); audio.musica("lago"); audio.volumen(0.2); audio.efecto("gana"); for (let n = 0; n < 9; n++) setTimeout(() => cuete(), n * 560);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
const cuete = () => { const at = mundo.paisaje.localToWorld(V((Math.random() - 0.5) * 17, 8 + Math.random() * 4.5, -13 - Math.random() * 4)), c = CONFETI[Math.floor(Math.random() * 4)]; audio.efecto("cuete"); setTimeout(() => { brillos(at, 34, [c, "#ffffff", "#ffe58a"], { up: 3.4, spread: 6, size: 0.95, life: 1.3, grav: 3.4 }); mundo.dibujo("aro", at, { de: 0.4, a: 5, vida: 0.4, color: c, alpha: 0.7 }); }, 360); };

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { duelo[i].g.salto(); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return; }
  $("espera").hidden = true; if (paused() !== quieto) { quieto = paused(); $("pausa").hidden = !quieto || ended; audio.volumen(quieto ? 0.05 : 0.3); }
  const v = m.view, key = `${v.phase}${v.round}·${v.repes}`; if (seenPhase !== key) { seenPhase = key; hechos.clear(); phase(v); }
}
let quieto = false;
function phase(v) {
  if (v.phase !== "corte") { mia = null; vio = null; pintada = false; fuera(); marcador(v); mundo.entintado(0); ya(null); }
  for (const d of duelo) { d.x0 = d.x; d.z0 = d.z; d.cae = false; }
  if (v.phase !== "intro") letrero(null); toca(""); $("top").hidden = v.phase === "intro"; amagoVisto = 0;
  audio.musica(v.phase === "guardia" ? "calma" : v.phase === "corte" ? "nada" : "lago"); audio.volumen({ intro: 0.42, ronda: 0.24, guardia: 0.62, corte: 0.2 }[v.phase] ?? 0.2);
  if (v.phase === "over") { ended = true; setTimeout(podium, 200); }
}

// ---------- El toque ----------
function toco(e) {
  const v = playing() ? room.view : null; if (!v || v.phase !== "guardia" || !juego() || ended || paused() || mia) return;
  const pc = performance.now(), hora = e?.timeStamp > pc - 1500 && e.timeStamp <= pc + 4 ? e.timeStamp : pc, r = pintada ? Math.max(1, Math.round(hora - (vio ?? pc))) : null;
  mia = { r, at: now(), falta: r === null || r < R.MINIMO }; sala.jugada({ r, t: Math.round(mia.at) }); navigator.vibrate?.(mia.falta ? [60, 40, 60] : 25); audio.efecto("arranca"); shake = 0.6; const d = duelo[me()]; d.x0 = d.x; d.filo = true;
  toca(""); if (mia.falta) { mundo.entintado(0); ya(null); big(T("¡Muy pronto!", "Too soon!"), 1.4, "mal"); } else { ya(null); pop(() => a1.set(d.x, 2.35, d.z), "sena gano", seg(r)); }
}
$("c").addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button) return; e.preventDefault(); audio.abrir(); toco(e); });
addEventListener("keydown", (e) => { if ((e.code === "Space" || e.code === "Enter") && !e.repeat && !/^(A|BUTTON)$/.test(document.activeElement?.tagName ?? "")) { e.preventDefault(); audio.abrir(); toco(e); } });
/** Si se fue la señal un momento, la sala igual se entera (solo cuenta la primera). */
setInterval(() => { if (mia && !DEMO && playing() && room.view.phase === "guardia" && !paused()) sala.jugada({ r: mia.r, t: Math.round(mia.at) }); }, 400);

// ---------- El director: qué pasa en cada momento ----------
const hechos = new Set();
/** Una vez, cuando `t` pasa por `at` (si se llegó tarde, ya no). */
const pasa = (key, t, at) => { if (t < at || hechos.has(key)) return false; hechos.add(key); return t - at < 450; };
/** Una toma. `sig` > 20 = corte de cámara. `fondo` = hacia dónde queda el torii (si no, detrás de lo que se ve). */
let corte = null; const toma = (id, o, sig = 5) => { corte = { id, sig, tilt: 0.06, yaw: 0, dist: 11, ...o }; };
const mejor = (ws, hs) => [mix(ws[0], ws[1], k), mix(hs[0], hs[1], k)];
function pop(at, cls, text, small = "") { const e = el("div", { className: cls }, text, ...(small ? [el("small", { textContent: small })] : [])); e.at = at; $("pops").append(e); return e; }
const fuera = () => $("pops").replaceChildren();
/** De frente a la otra, tantito volteada hacia quien mira. */
const mira = (d, abre = 0.3) => { d.gx = -d.lado * (PI / 2 - abre); };
const pisa = (d, id, t, cada = 330) => { const n = Math.floor(t / cada); if (n >= 0 && pasa(`${id}w${n}`, t, n * cada)) { mundo.onda(d.x, d.z + (n % 2 ? 0.12 : -0.12), 0.75); audio.efecto("paso", n % 2); } };

function intro(v, t, ms) {
  const { lago, entra, cara } = R.TOMAS, X0 = PASO(); $("cine").classList.add("on"); say(""); toca("");
  for (const d of duelo) { d.visible = false; d.guarda = true; d.y = d.z = d.rx = 0; d.x = d.lado * 11; posa(d, "quieta"); }
  if (t < lago) { // El lago de noche, y Shanks con su sake
    const e = suave(t / 2900), [w, h] = mejor([9.5, 24], [13, 11]);
    if (t < 2850) { toma("lago", { at: [0, mix(2.6, 3.6, e), -6], yaw: mix(-0.34, -0.05, e), tilt: mix(0.2, 0.035, e), dist: mix(24, 17, e), w: w * mix(1.25, 0.9, e), h: h * mix(1.25, 0.9, e), fondo: 0, luna: 0.3, lunaR: 0.2 }, 30); letrero(t > 450 ? "titulo" : null, () => el("div", { id: "titulo" }, el("span", { textContent: T("Duelo de", "The") }), el("b", { textContent: T("Espadas", "Sword Duel") }))); }
    else { letrero(null); toma("shanks", { at: [0, 1.75, -6.3], yaw: mix(0.42, 0.28, tramo(t, 2850, 4200)), tilt: 0.0, dist: 8, w: mix(2.7, 5, k), h: 2.8, fondo: 0, luna: 0.16, lunaR: 0.26 }, 30); }
    if (pasa("titulo", t, 420)) audio.efecto("titulo"); if (pasa("shanks", t, 2950)) { salud(1.2); audio.efecto("salud"); big(T("¡Que empiece!", "Let it begin!"), 1.1, "abajo"); }
    return;
  }
  const u = t - lago, n = Math.min(2, Math.floor(u / entra));
  duelo.forEach((d, i) => { // Cada quien llega caminando sobre el agua
    const e = u - i * entra; if (e < 0 || (n < 2 && n !== i)) return; const s = d.lado, id = `e${i}`; d.visible = true; const camina = clamp(e / 2900); d.x = s * mix(8.2, X0 + 0.4, camina); d.anim = camina < 1 ? "walk" : "idle"; if (n > i) return; mira(d, camina < 1 ? 0.05 : 0.75); if (camina < 1) pisa(d, id, e);
    const [w, h] = mejor([2.5, 4.8], [3.6, 2.7]);
    if (e < 1150) { const z = suave(e / 1150); toma(`${id}a`, { at: [d.x - s * 0.15, 0.42, 0], yaw: s * -0.5, tilt: 0.03, dist: 5, w: mix(1.7, 3, k) * mix(1.1, 0.95, z), h: 1.35, fondo: s * -0.5, luna: 0.2, lunaR: 0.2 }, 30); }
    else if (e < 2850) { const z = tramo(e, 1150, 2850); toma(`${id}b`, { at: [d.x - s * 0.15, 1.22, 0], yaw: -s * mix(1.25, 0.85, z), tilt: mix(-0.02, 0.03, z), dist: 6.4, w: w * mix(1.12, 0.95, z), h: h * mix(1.12, 0.95, z), fondo: -s * 1.05, luna: 0.3, lunaR: 0.24, dx: s * 0.1 }, 30); }
    else { const z = tramo(e, 2850, entra); toma(`${id}c`, { at: [d.x, mix(1.42, 1.3, z), 0], yaw: -s * 0.35, tilt: 0.0, dist: 7, w: w * mix(1.12, 1, z), h: h * mix(1.12, 1, z), baja: 0.12, fondo: -s * 0.35, luna: 0.3, lunaR: 0.27 }, 30); }
    if (e > 2850) { d.guarda = false; posa(d, i ? "mihawk" : "arribaZ", 12, i ? { a: 0.95, u: 0.95 } : {}); d.g.cara(i ? "cat" : "happy", 0.3); if (pasa(`${id}s`, e, 2880)) { audio.efecto("saca"); d.arma.brillo.value = 0.01; shake = 0.4; brillos(V(d.x, 2.1, 0.4), 16, ["#ffffff", d.color, "#ffe9a8"], { up: 3, spread: 3, size: 0.4 }); } }
    const card = e > 2960 && e < entra - 110; letrero(card ? id : null, () => { const f = el("div", { className: `ficha${i ? " d" : ""}` }, el("div", { className: "foto" }, ...foto(room.seats[i])), el("div", {}, el("small", { textContent: i ? T("Con la espada negra", "Wielding the black blade") : T("Con la katana Enma", "Wielding the katana Enma") }), nombre(room.seats[i].name))); f.style.setProperty("--c", d.color); return f; }); if (card && pasa(`${id}c`, e, 2970)) { audio.efecto("ficha"); destello(0.4, 200); }
  });
  if (n < 2) return;
  // Frente a frente: el lago en silencio, los ojos de cada quien y las espadas
  const c = u - entra * 2, [w, h] = mejor([5, 9], [5, 4]); for (const d of duelo) { d.visible = true; d.x = d.lado * X0; d.anim = "idle"; d.guarda = false; mira(d, 0.3); posa(d, c < 2500 ? "quieta" : guardia(d), 8); d.g.cara("cat", 0.3); }
  const ojos = c > 1150 && c < 2550 ? (c < 1850 ? 0 : 1) : -1;
  if (ojos >= 0) { const d = duelo[ojos], z = (c - 1150 - ojos * 700) / 700; mira(d, 0.62); toma(`ojos${ojos}`, { at: [d.x - d.lado * 0.1, 1.52, 0], yaw: -d.lado * 0.5, tilt: 0.02, dist: 5.5, w: mix(1.5, 3.1, k) * mix(1.06, 0.94, z), h: mix(1.2, 1.35, k), fondo: d.lado * 0.55, luna: 0.2, lunaR: 0.24 }, 30); if (pasa(`ojos${ojos}`, c, 1160 + ojos * 700)) audio.efecto("mira"); }
  else { const z = c < 1150 ? c / 1150 : (c - 2550) / 2050; toma(c < 1150 ? "cara" : "vs", { at: [0, c < 1150 ? 1.5 : 1.35, 0], yaw: mix(c < 1150 ? -0.24 : 0.12, c < 1150 ? -0.12 : -0.02, z), tilt: 0.03, dist: 10, w: w * mix(1.08, 0.97, z), h: h * mix(1.08, 0.97, z), fondo: 0, luna: 0.26, lunaR: 0.21 }, 30); }
  const vs = c > 2680 && c < 4300; letrero(vs ? "vs" : null, () => { const f = el("div", { id: "vs" }, ...[0, 1].map((i) => { const q = el("div", { className: "n" }, nombre(room.seats[i].name)); q.style.setProperty("--c", duelo[i].color); return q; })); f.insertBefore(el("div", { className: "v", textContent: "VS" }), f.lastChild); return f; });
  if (pasa("vsS", c, 2600)) { audio.efecto("vs"); audio.efecto("saca"); destello(0.6, 260); shake = 0.8; for (const d of duelo) { d.arma.brillo.value = 0.01; mundo.onda(d.x, 0, 1.2); } }
  if (c > 2600 && c < 4200) haki(ms, 0.8);
}
let otroRayo = 0;
/** El haki entre las dos: rayos negros con filo rojo. */
function haki(ms, fuerza, y = 1.25) {
  if (ms < otroRayo) return; otroRayo = ms + (calm ? 260 : 70) / fuerza; const [A, B] = duelo, m = V((A.x + B.x) / 2 + (Math.random() - 0.5) * 0.5, y + (Math.random() - 0.5) * 0.7, 0.3), rojo = Math.random() < 0.6 ? "#ff2f55" : "#b06bff"; for (const d of [A, B]) mundo.rayo(V(d.x - d.lado * 0.6, y, 0.3), m, { color: rojo, grosor: 0.06, vida: 0.2 });
  const a = Math.random() * 6.28, r = 1.2 + Math.random() * 1.6; mundo.rayo(m, V(m.x + Math.cos(a) * r, Math.max(0.05, y + Math.sin(a) * r * 0.9), 0.2), { color: rojo, grosor: 0.045, vida: 0.22, quiebra: 0.34 });
}
let brinda = 0; /** Shanks levanta su copa. */ const salud = (secs = 1) => { brinda = secs; shanks.cara("happy", secs + 0.4); };

/** La toma de la guardia: detrás de tu hombro si juegas; de lado para quien mira. `z` 0–1 = qué tanto se acercó. */
function tomaGuardia(z, sig = 5) {
  if (juego()) { const s = duelo[me()].lado, [w, h] = mejor([2.75, 6], [5, 3.9]), c = 1 - z * 0.12; toma("hombro", { at: [s * mix(0.12, 0.2, k) * PARADA(), mix(1.5, 1.42, k), 0], yaw: s * mix(1.06, 0.8, k), tilt: mix(0.11, 0.08, k), dist: mix(7.6, 8.6, k), w: w * c, h: h * c, fondo: s * mix(1.06, 0.8, k), luna: 0.3, lunaR: 0.22, dx: s * -0.02 }, sig); }
  else lado(z, sig);
}
/** De lado: así se ven los cortes. */
function lado(z, sig = 5, o = {}) { const [w, h] = [2 * PASO() + mix(2.1, 3.4, k), mix(4.6, 4.05, k)], c = 1 - z * mix(0.08, 0.14, k); toma("lado", { at: [0, mix(1.55, 1.4, k), 0], yaw: 0, tilt: mix(0.07, 0.05, k), dist: 11, w: w * c, h: h * c, luna: 0.25, lunaR: 0.2, ...o }, sig); }

function enPuesto(d) { d.x = d.lado * PARADA(); d.y = d.z = d.rx = d.rz = 0; d.visible = true; d.guarda = false; d.anim = "idle"; mira(d, juego() ? 0.12 : 0.3); }
function ronda(v, t) {
  $("cine").classList.remove("on"); say(""); mundo.viento(1); mundo.luz(1); tomaGuardia(0, t < 60 ? 40 : 5);
  if (pasa("limpia", t, 0)) { destello(1, 420, "#0a081c"); for (const d of duelo) { d.primera = true; d.estela.limpia(); d.g.cara("open"); d.p = { ...POSES.quieta }; } }
  for (const d of duelo) { enPuesto(d); d.banda.largo = 1 - 0.6 * (v.players[1 - d.i].w / v.gana); posa(d, t < 1250 ? "quieta" : guardia(d), 7); }
  const punto = v.players.some((p) => p.w === v.gana - 1), todos = v.gana > 1 && v.players.every((p) => p.w === v.gana - 1);
  if (pasa("r", t, 180)) { audio.efecto("ronda"); if (v.repes) big(T("¡Otra vez!", "Again!"), 1.7); else big(todos ? T("¡Ronda final!", "Final round!") : T(`Ronda ${v.round}`, `Round ${v.round}`), 1.8, "", punto && v.gana > 1 && !todos ? T("Punto de partido", "Match point") : v.round === 1 ? (v.gana > 1 ? T(`Gana quien llegue a ${v.gana}`, `First to ${v.gana} wins`) : T("Un solo corte decide", "A single cut decides it")) : ""); }
  if (pasa("g", t, 1250)) { audio.efecto("guardia"); for (const d of duelo) { d.arma.brillo.value = 0.01; mundo.onda(d.x, d.z, 0.7); } }
  if (juego() && t > 1300) toca(T("Espera…", "Wait…"), T("Toca cuando todo se ponga rojo", "Tap when everything turns red"));
}
let amagoVisto = 0;
const AMAGO = {
  cuervo: (a) => { mundo.suelta(a.at % 2 ? 1 : -1); audio.efecto("cuervo"); },
  farol: (a) => { mundo.farol(a.at % 2); audio.efecto("farol"); shake = Math.max(shake, 0.35); },
  rayo: () => { mundo.truena(); audio.efecto("rayo"); shake = Math.max(shake, 0.5); },
  salud: () => { salud(1); audio.efecto("salud"); big(T("¡Salud!", "Cheers!"), 0.8); },
  azul: () => { azul = now(); mundo.entintado(1, true); audio.efecto("azul"); ya("¡NO!".replace("¡", EN ? "" : "¡"), true); },
};
let azul = 0;
function guarda(v, t, ms) {
  const pasada = v.ya !== null && now() >= v.ya, falta = mia?.falta; mundo.luz(0.8); mundo.viento(0.28); audio.tension(clamp(t / 9000)); tomaGuardia(suave(t / 9000), pasada || mia ? 9 : 2);
  for (const d of duelo) { if (mia && d.i === me()) continue; enPuesto(d); posa(d, guardia(d), 7); d.p.u += Math.sin(ms / 700 + d.i * 2) * 0.0012; d.g.cara("cat", 0.2); }
  if (juego() && !mia && !pasada) toca(T("Espera…", "Wait…"), T("Toca cuando todo se ponga rojo", "Tap when everything turns red"));
  if (azul && now() - azul > 420) { azul = 0; if (!pintada) { mundo.entintado(0); ya(null); } }
  if (v.amago && v.amago.at !== amagoVisto && now() >= v.amago.at) { amagoVisto = v.amago.at; if (now() - v.amago.at < 300 && !pasada && !falta) AMAGO[v.amago.k]?.(v.amago); }
  if (pasada && !pintada) { pintada = true; vio = null; if (!falta) { azul = 0; mundo.entintado(1); ya(T("¡YA!", "NOW!")); audio.efecto("ya"); shake = 0.7; toca(""); $("big").hidden = true; } }
  if (pasada && !mia && now() - v.ya > 900) ya(null);
  if (mia) { const d = duelo[me()], e = sale((now() - mia.at) / 150); d.x = mix(d.x0, d.lado * PARADA() * 0.42, e); d.anim = "idle"; posa(d, falta ? remate(d) : d.i ? "mihawkAlto" : "zoro", 22, falta ? {} : { lean: 0.6, legs: 1.3 }); }
}
/** Sale disparada de `a` a `b`. */
const corre = (d, t, a, b, dur = 150) => { const e = clamp(t / dur); d.x = mix(a, b, e < 0.5 ? 2 * e * e : 1 - 2 * (1 - e) ** 2); return e; };
const EXPLICA = { cuervo: ["Eran los cuervos", "It was the crows"], farol: ["Era el farol", "It was the lantern"], rayo: ["Era un rayo", "It was lightning"], salud: ["Era el brindis de Shanks", "It was Shanks' toast"], azul: ["Era azul, no roja", "It was blue, not red"] };

function choca(v, t, ms) { // fase «corte»
  say(""); toca(""); $("cine").classList.remove("on"); const { como } = v.vs; if (pasa("ini", t, 0)) { ya(null); fuera(); azul = 0; $("big").hidden = true; marcador(v, v.vs.won); for (const d of duelo) { d.visible = true; d.guarda = false; d.estela.limpia(); } }
  if (como === "falta") return falta(v, t, ms); if (como === "choque") return choque(v, t, ms); if (como === "nadie") return nadie(v, t);
  const { won, r, fin } = v.vs, W = duelo[won], L = duelo[1 - won], w = W.lado, l = L.lado, P = PASO(), tarde = r[1 - won] === null && como === "corte", CLAC = 1950, u = t - CLAC; mundo.entintado(calm ? (t < 1500 ? 1 : 0) : 1 - tramo(t, 1480, 1800));
  // Se cruzan en un parpadeo y quedan espalda con espalda, quietas
  for (const d of [W, L]) {
    d.y = 0; d.anim = "idle"; if (d === L && tarde) { d.x = d.lado * P * 0.3; posa(d, guardia(d), 9); mira(d, 0.35); continue; }
    if (u < 0 || d === W) { const e = corre(d, t, d.lado * P * 0.9, -d.lado * P * 0.72, 150); d.z = (d === W ? 0.32 : -0.32) * Math.sin(e * PI) + (d === W ? 0.12 : -0.12); d.filo = t < 210; posa(d, e < 0.35 ? (d.i ? "mihawkAlto" : "zoro") : remate(d), 38); mira(d, 0.24); }
  }
  if (t < CLAC + 250 || !fin) lado(t < 1500 ? tramo(t, 100, 1500) : 1 - tramo(u, 0, 700) * 0.9, t < 60 ? 40 : t < 1500 ? 14 : 5); mundo.viento(u < -400 ? 0.2 : u < 900 ? 3.4 : 1);
  if (pasa("zas", t, 60)) { audio.efecto("corte"); shake = 1.3; destello(0.85, 170); mundo.dibujo("tajo", V(0, 1.02, 0.9), { de: 5, a: 13 + k * 8, vida: 0.5, giro: 0.05 * w, alto: 0.045, detras: false }); mundo.dibujo("tajo", V(0, 0.9, 0.9), { de: 4, a: 9 + k * 5, vida: 0.34, giro: -0.09 * w, alto: 0.022, detras: false }); mundo.onda(0, 0, 1.4); for (const d of duelo) mundo.onda(-d.lado * P * 0.72, 0, 1); }
  const ms_ = (d, y) => () => a1.set(d.x, y, d.z); if (pasa("t1", t, 560)) { pop(ms_(L, 2.45), "sena", tarde ? T("No tocó", "No tap") : como === "suerte" ? "…" : seg(r[L.i])); audio.efecto("clac"); } if (pasa("t2", t, 1020)) { pop(ms_(W, 2.45), "sena gano", como === "suerte" ? "!" : seg(r[won])); audio.efecto("clac"); }
  if (u < 0) return;
  // Guarda la espada: «clac»… y a la otra le llega el corte
  posa(W, u < 700 ? "quieta" : fin ? "arribaZ" : "quieta", 12, u < 700 ? { a: -0.9 } : {}); W.g.cara(u < 500 ? "cat" : "happy", 0.3); W.filo = false; if (u > 450) W.gx = w * mix(-0.35, 0.25, k);
  const x0 = tarde ? l * P * 0.3 : -l * P * 0.72, D = fin ? 1150 : 760, q = clamp((u - 40) / D), to = x0 + (tarde ? l : -l) * mix(fin ? 0.35 : 0.1, fin ? 1.5 : 0.8, k), dir = tarde ? l : -l; L.x = mix(x0, to, q); L.z = mix(-0.12, fin ? 0.9 : 0.25, q); L.y = Math.sin(q * PI) * (fin ? 2.3 : 0.95) - (q >= 1 ? 0.16 : 0); L.cae = q < 1 && u > 40; L.rx = L.cae ? -q * PI * 2 * (fin ? 2 : 1) : 0; L.anim = q < 1 ? "panic" : "sit"; L.g.cara(fin && q >= 1 ? "cry" : "ouch", 0.3); posa(L, "quieta", 10, { u: 0.55, a: -0.2 }); if (q >= 1) { L.gx = dir * 0.5; if (!L.sentada) L.y -= 0; }
  if (pasa("clac", t, CLAC)) { fuera(); audio.efecto("clac"); W.arma.brillo.value = 0.01; }
  if (pasa("pum", u, 40)) { const at = V(x0, 1.05, 0.3); audio.efecto("petalos"); shake = 1; navigator.vibrate?.(L.i === me() ? [50, 30, 120] : 30); mundo.petalos(at, 46, { fuerza: 4 }); mundo.dibujo("tajo", at, { de: 2.4, a: 5.6, vida: 0.42, giro: 0.7 * w, alto: 0.13, detras: false }); mundo.dibujo("aro", at, { de: 0.5, a: 3, vida: 0.34, color: "#ffd0e2", detras: false }); mundo.petalos(at, 16, { fuerza: 2.4, color: [L.color, "#ffffff"] }); marcador(v); gana(won); L.banda.largo = 1 - 0.6 * (v.players[won].w / v.gana); }
  if (pasa("splash", u, 40 + D)) { audio.efecto("splash"); mundo.chapuzon(V(to, 0.05, L.z), fin ? 1.1 : 0.8); shake = Math.max(shake, 0.4); }
  const lema = como === "suerte" ? T("Nadie tocó: lo decidió el viento", "No one tapped: the wind decided") : tarde ? T(`${soloNombre(won)} tocó en ${seg(r[won])}`, `${soloNombre(won)} tapped in ${seg(r[won])}`) : r[0] === r[1] ? T("¡Empate exacto! Lo decidió el viento", "Exact tie! The wind decided") : T(`Por ${Math.abs(r[0] - r[1]) < 60 ? "solo " : ""}${seg(Math.abs(r[0] - r[1]))}`, `By ${Math.abs(r[0] - r[1]) < 60 ? "just " : ""}${seg(Math.abs(r[0] - r[1]))}`);
  if (!fin) { punto(won, u, 950, lema); return; }
  if (u > 1900) { const z = tramo(u, 1900, 5400), [ww, hh] = mejor([3.2, 6.6], [4.4, 3.5]); toma("gana", { at: [W.x, 1.45, 0], yaw: mix(w * 0.3, w * -0.12, z), tilt: 0.0, dist: 8, w: ww, h: hh, baja: mix(0.08, 0.14, k), fondo: 0, luna: 0.27, lunaR: 0.28 }, 30); } else if (u > 250) lado(0, 6, { at: [mix(0, L.x * 0.35, tramo(u, 250, 900)), mix(1.55, 1.7, k), 0] });
  if (u > 1900) { W.gx = 0; W.anim = u > 3600 ? "dance" : "idle"; } mundo.fiesta(tramo(u, 1800, 3200));
  if (pasa("fin", u, 1960)) { big(me() === won ? T("¡Ganaste!", "You win!") : T(`¡Gana ${soloNombre(won)}!`, `${soloNombre(won)} wins!`), 3.6, "abajo fin", lema); audio.efecto("punto"); W.arma.brillo.value = 0.01; salud(3); } for (let n = 0; n < 8; n++) if (pasa(`q${n}`, u, 2050 + n * 560)) cuete();
}
const gana = (won) => document.querySelectorAll("#top .lado").forEach((c, i) => { c.classList.remove("gana"); void c.offsetWidth; c.classList.toggle("gana", i === won); });
function punto(won, u, at, lema, titulo) { if (!pasa("punto", u, at)) return; const mal = me() >= 0 && me() !== won; big(titulo ?? (me() === won ? T("¡Punto tuyo!", "Your point!") : T(`¡Corte de ${soloNombre(won)}!`, `${soloNombre(won)} cuts!`)), 2.9, mal ? "abajo mal" : "abajo", lema); audio.efecto(mal ? "pierde" : "punto"); }

function falta(v, t, ms) { // Se adelantó: corta puro aire y se lleva un coco
  const { won, trampa, fin } = v.vs, B = duelo[won], M = duelo[1 - won], m = M.lado, P = PASO(), HIT = 1150, u = t - HIT; mundo.entintado(0); mundo.luz(1); mundo.viento(1); if (!(fin && u > 1700)) lado(tramo(t, 100, HIT) * 0.9 - tramo(u, 300, 1200) * 0.5, t < 60 ? 40 : 6);
  const e = corre(M, t, m * P * 0.95, m * mix(0.78, 0.35, k), 190); M.y = M.z = 0; M.filo = t < 260; posa(M, e < 0.3 ? guardia(M) : remate(M), 30); mira(M, 0.3); M.anim = "idle"; M.g.cara(t < 520 ? "cat" : "ouch", 0.3);
  const sal = tramo(t, 60, 210); B.x = -m * mix(P * 0.9, mix(1.0, 1.35, k), sal); B.z = sal * mix(-0.35, -0.3, k); B.y = Math.sin(clamp((t - 60) / 260) * PI) * 0.35; B.anim = "idle"; mira(B, 0.45); B.g.cara(t < 700 ? "wink" : "cat", 0.3); posa(B, t < 780 ? guardia(B) : u < -90 ? "arribaZ" : u < 500 ? "coco" : "quieta", u < -90 ? 12 : 34);
  if (pasa("aire", t, 70)) { audio.efecto("arranca"); audio.efecto("aire"); shake = 0.4; mundo.onda(M.x, 0, 1); } if (pasa("duda", t, 420)) pop(() => a1.set(M.x, 2.45, 0), "sena", "¿…?".slice(EN ? 1 : 0));
  if (pasa("coco", t, HIT)) { fuera(); const at = V(M.x, 2.2, 0.5); audio.efecto("coco"); shake = 0.9; mundo.dibujo("boom", at, { de: 0.5, a: 1.9, vida: 0.26, detras: false }); for (let i = 0; i < 5; i++) { const a = (i / 5) * PI + 0.3; mundo.dibujo("estrellita", at, { de: 0.34, a: 0.2, vida: 0.9, gira: 5, v: V(Math.cos(a) * 2.6, Math.sin(a) * 2.6, 0.4), cae: 6, detras: false }); } marcador(v); gana(won); navigator.vibrate?.(M.i === me() ? [40, 30, 90] : 20); }
  if (u > 0) { M.anim = "sit"; posa(M, "quieta", 10, { u: 0.55, a: -0.2 }); M.gx = m * -0.35; M.y = -0.14; M.g.cara(fin ? "cry" : "ouch", 0.3); if (pasa("sienta", u, 60)) { mundo.chapuzon(V(M.x, 0.05, 0.2), 0.7); audio.efecto("splash"); } }
  const porque = trampa ? T(...EXPLICA[trampa]) : T("Antes de la señal", "Before the signal"), titulo = me() === 1 - won ? T("¡Te adelantaste!", "Too soon!") : T(`¡Se adelantó ${soloNombre(1 - won)}!`, `${soloNombre(1 - won)} jumped early!`); punto(won, u, 350, porque, titulo);
  if (!fin) return; if (u > 2500) { const z = tramo(u, 2500, 6000), [ww, hh] = mejor([3.2, 6.6], [4.4, 3.5]); toma("gana", { at: [B.x, 1.45, B.z], yaw: B.lado * mix(0.3, -0.12, z), tilt: 0, dist: 8, w: ww, h: hh, baja: mix(0.08, 0.14, k), fondo: 0, luna: 0.27, lunaR: 0.28 }, 30); B.gx = 0; B.anim = u > 4200 ? "dance" : "idle"; posa(B, "arribaZ", 12); B.g.cara("happy", 0.3); mundo.fiesta(tramo(u, 2500, 3800)); }
  if (pasa("fin", u, 2550)) { big(me() === won ? T("¡Ganaste!", "You win!") : T(`¡Gana ${soloNombre(won)}!`, `${soloNombre(won)} wins!`), 3.6, "abajo fin", porque); audio.efecto("punto"); salud(3); } for (let n = 0; n < 7; n++) if (pasa(`q${n}`, u, 2600 + n * 560)) cuete();
}
function choque(v, t, ms) { // Casi al mismo tiempo: chocan a medio lago
  const { r } = v.vs, P = PASO(), C = mix(1.18, 1.2, k); const suelta = 1650; mundo.entintado(t < 130 ? 1 : 0); mundo.viento(t < suelta ? 2.4 : 1); lado(tramo(t, 0, 500) * 2.1 - tramo(t, suelta, suelta + 400) * 2.1, t < 60 ? 40 : 7);
  for (const d of duelo) { const q = tramo(t, suelta, suelta + 520); if (t < suelta) corre(d, t, d.lado * P * 0.85, d.lado * C, 130); else d.x = d.lado * mix(C, P, q); if (t > 200 && t < suelta) d.x += (Math.random() - 0.5) * 0.03; d.y = Math.sin(q * PI) * 0.8; d.z = 0; d.anim = "idle"; d.filo = t < 170; mira(d, 0.3); posa(d, t < suelta ? (d.i ? "choqueM" : "choqueZ") : guardia(d), 30); d.g.cara(t < suelta ? "ouch" : "cat", 0.3); }
  const at = V(0, 1.55, 0.45); if (pasa("pega", t, 125)) { audio.efecto("choque"); destello(0.9, 240); shake = 1.6; navigator.vibrate?.([40, 20, 80]); mundo.dibujo("rayas", at, { de: 4, a: 7, vida: 0.3, giro: 0, detras: false }); mundo.dibujo("boom", at, { de: 0.6, a: 2.6, vida: 0.3, detras: false }); mundo.dibujo("aro", at, { de: 0.5, a: 7, vida: 0.5, detras: false }); for (let i = 0; i < 3; i++) setTimeout(() => mundo.onda(0, 0, 1.4), i * 170); }
  if (t > 130 && t < suelta) { haki(ms, 1.1, 1.5); shake = Math.max(shake, 0.32); if (ms > (choque.c ?? 0)) { choque.c = ms + 90; brillos(at, 7, ["#fff3b0", "#ffb024", "#ffffff"], { up: 4, spread: 4, size: 0.34, life: 0.5 }); audio.efecto("chispa"); } }
  if (pasa("ms", t, 620)) for (const d of duelo) pop(() => a1.set(d.x + d.lado * 0.25, 2.5, 0), "sena", seg(r[d.i])); if (pasa("salta", t, suelta)) { audio.efecto("choque"); shake = 1; fuera(); for (const d of duelo) mundo.onda(d.x, 0, 1); } if (pasa("cae", t, suelta + 500)) for (const d of duelo) { mundo.chapuzon(V(d.x, 0.05, 0), 0.45); audio.efecto("paso"); }
  if (pasa("dice", t, 2150)) big(T("¡Chocaron!", "Blades clash!"), 1.9, "", T("Al mismo tiempo: otra vez", "Same time: go again"));
}
function nadie(v, t) { mundo.entintado(0); mundo.viento(1.6); tomaGuardia(0.4); for (const d of duelo) { enPuesto(d); posa(d, "quieta", 5); d.g.cara("open", 0.3); } if (pasa("n", t, 200)) { audio.efecto("nadie"); big(T("Nadie se movió", "No one moved"), 2.2, "abajo", T("Otra vez", "Go again")); } }
function espera(ms) { // Antes de empezar: el lago, y quien ya llegó
  $("cine").classList.remove("on"); lado(0); mundo.luz(1); mundo.viento(1); mundo.entintado(0); for (const d of duelo) { const here = room.seats[d.i].here; d.visible = here; d.guarda = false; d.x = d.lado * PASO(); d.y = d.z = 0; d.anim = "idle"; mira(d, 0.45); posa(d, ms % 9000 > 5200 + d.i * 900 ? guardia(d) : "quieta", 4); }
}

// ---------- Cada cuadro ----------
let view = null, last = performance.now(), idToma = "";
function camara(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), top = shown($("top")), cine = $("cine").classList.contains("on"), c = corte; if (!c) return;
  const free = { top: ended ? 16 : cine ? H * 0.05 : top ? top.bottom + (wide ? 4 : 60) : 60, bottom: pnl && !wide ? H - pnl.top + 6 : cine ? H * 0.06 + (c.baja ?? 0) * H : (wide ? 44 : 78) + (c.baja ?? 0) * H, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  if (ended) { const w = duelo[(room.places ?? R.places(room.view))[0].seat]; Object.assign(c, { id: "podio", at: [w.x, 1.5, w.z], yaw: 0, tilt: 0.03, dist: 8.5, w: 3.2, h: 3.7, sig: 4, fondo: 0, luna: 0.27, lunaR: 0.26 }); }
  const [x, y, z] = c.at, goal = { x, y, z, w: c.w, h: c.h, yaw: c.yaw, tilt: c.tilt, dist: c.dist, ...free }, nueva = idToma !== c.id, cut = !view || (nueva && (c.sig > 20 || (c.id === "lado") !== (idToma === "lado")));
  if (nueva) mundo.gira(c.fondo ?? c.yaw, c.luna, c.lunaR, c.dx); if (cut) for (const d of duelo) d.corte = true; idToma = c.id;
  if (cut) view = goal; else { const e = 1 - Math.exp(-(calm ? 40 : c.sig) * dt); for (const key in goal) view[key] += (goal[key] - view[key]) * e; }
  shake = Math.max(0, shake - dt * 2.6); const q = calm ? 0 : Math.min(1.6, shake) ** 2 * 0.08, ms = performance.now(), at = V(view.x, view.y, view.z), D = view.dist; stage.encuadre({ at, width: view.w, height: view.h, dist: D }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * D, Math.max(0.12, at.y + Math.sin(view.tilt) * D + Math.sin(ms / 17) * q), at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * D); at.x += Math.sin(ms / 13) * q; camera.lookAt(at); camera.updateMatrixWorld(); mundo.despeja(camera.position, at, nueva);
  const noche = playing() && room.view.phase === "guardia" && !pintada ? clamp((now() - room.view.at) / 2500) : 0; $("noche").style.setProperty("--o", (oscuro += (noche - oscuro) * Math.min(1, dt * (noche ? 2 : 9))).toFixed(3));
}
let oscuro = 0;
function letras() {
  const cine = $("cine").classList.contains("on"), son = $("mute").getBoundingClientRect(), abajo = $("toca").hidden ? innerHeight : $("toca").getBoundingClientRect().top - 4;
  tags.forEach((g, i) => { const d = duelo[i]; g.hidden = !d.visible || (cine && Boolean(puesto)) || idToma.startsWith("ojos") || /^e\da/.test(idToma); if (g.hidden) return; const [x, y] = project(a1.set(d.x + Math.sin(view.yaw) * 0.5, d.cae ? d.y : 0, d.z + Math.cos(view.yaw) * 0.5)); if (!ended && (x < -30 || x > innerWidth + 30)) { g.hidden = true; return; } if (ended) { const p = enPodio(g, x, y + 4); if (p) g.style.setProperty("--at", `translate(${p[0]}px,${p[1]}px) translateX(-50%)`); return; } const w = g.offsetWidth / 2 + 5, yy = Math.min(y + 4, abajo - g.offsetHeight - 6), min = son.left < innerWidth / 2 && yy + g.offsetHeight > son.top && yy < son.bottom ? son.right + 1 + w : w; g.style.setProperty("--at", `translate(${clamp(x, min, innerWidth - w)}px,${yy}px) translateX(-50%)`); });
  for (const e of $("pops").children) { const [x, y] = project(e.at()), w = e.offsetWidth / 2 + 4, r = $("top").hidden ? 0 : $("top").getBoundingClientRect().bottom + 4; e.style.setProperty("--x", `${clamp(x, w, innerWidth - w)}px`); e.style.setProperty("--y", `${Math.max(r, y - e.offsetHeight)}px`); }
}
const VUELTA = ["f", "u", "s", "a", "z", "lean", "twist", "legs", "down", "otra"];
/** El mezclador no vuelve a escribir un hueso que no cambió (y avatar.js solo cuida los de los gestos): estos se regresan aquí, si no el giro se suma. */
const SOLOS = ["chest", "footL", "footR"];
/** Pone a cada quien, su espada y su banda donde dijo el director. */
function mueve(dt) {
  for (const d of duelo) {
    const { g, p, q, arma } = d, snap = d.primera || d.corte, e = 1 - Math.exp(-dt * d.sig), eg = 1 - Math.exp(-dt * 12); d.giro += (d.gx - d.giro) * (snap || d.filo ? 1 : eg); for (const n of VUELTA) p[n] += (q[n] - p[n]) * (snap && d.primera ? 1 : e); d.primera = d.corte = false;
    const on = d.visible !== false; g.root.visible = on; g.anima(d.anim); const sienta = d.anim === "sit" || d.anim === "panic" || d.anim === "walk", legs = sienta ? 0 : p.legs, baja = sienta ? 0 : p.down + (1 - Math.cos(legs / 2)) * 0.42; g.root.position.set(d.x, d.y - baja, d.z); g.root.rotation.set(d.rx + (sienta || d.cae ? 0 : p.lean * 0.42), d.giro, 0); for (const n of SOLOS) g.bones[n].quaternion.copy(d.rest[n]); g.update(dt); for (const n of SOLOS) d.rest[n].copy(g.bones[n].quaternion); if (d.cae) { g.root.position.y += (1 - Math.cos(d.rx)) * 0.55; g.root.position.x += Math.sin(d.rx) * Math.sin(d.giro) * -0.6; }
    turn(g, "thighL", X, (d.lado < 0 ? -1 : 1) * legs / 2); turn(g, "thighR", X, (d.lado < 0 ? 1 : -1) * legs / 2); turn(g, "footL", X, (d.lado < 0 ? 1 : -1) * legs / 2); turn(g, "footR", X, (d.lado < 0 ? -1 : 1) * legs / 2);
    turn(g, "spine", X, p.lean * 0.6); turn(g, "chest", X, p.lean * 0.4); turn(g, "chest", Y, p.twist * -d.lado); turn(g, "head", Y, p.twist * d.lado); turn(g, "head", X, -p.lean * 0.85); g.root.updateMatrixWorld(true);
    // La mano va a su lugar y la espada sale de ella
    eF.set(Math.sin(d.giro), 0, Math.cos(d.giro)); eS.set(d.lado * Math.cos(d.giro), 0, -d.lado * Math.sin(d.giro)); if (d.lado < 0) eS.set(-Math.cos(d.giro), 0, Math.sin(d.giro));
    const c = d.cerca, o = d.lejos; mano.set(d.x, d.y - baja, d.z).addScaledVector(eF, p.f).addScaledVector(Y, p.u).addScaledVector(eS, p.s);
    if (!d.cae && on && !d.guarda) { apunta(g, `upper${c}`, `fore${c}`, mano); apunta(g, `fore${c}`, `hand${c}`, mano); }
    arma.root.visible = on && (!d.guarda || d.i === 1); const cm = Math.sqrt(Math.max(0.05, 1 - p.z * p.z));
    if (d.guarda) { g.bones.chest.updateWorldMatrix(true, false); arma.root.position.setFromMatrixPosition(g.bones.chest.matrixWorld).addScaledVector(eF, -0.5).addScaledVector(eS, 0.62).addScaledVector(Y, 0.62); eB.set(0, -0.62, 0).addScaledVector(eS, -0.78).normalize(); eE.set(0, -1, 0); }
    else { g.bones[`hand${c}`].updateWorldMatrix(true, false); arma.root.position.setFromMatrixPosition(g.bones[`hand${c}`].matrixWorld); if (d.cae) { eB.copy(eF).applyAxisAngle(eS, d.rx * 1.3); eE.copy(Y); } else { eB.copy(eF).multiplyScalar(Math.cos(p.a) * cm).addScaledVector(Y, Math.sin(p.a) * cm).addScaledVector(eS, p.z).normalize(); eE.copy(eF).multiplyScalar(Math.sin(p.a)).addScaledVector(Y, -Math.cos(p.a)); if (!d.i && p.a > 3.6) eE.negate(); } }
    if (d.pose === "arribaZ" && !d.i) { eN.copy(camera.position).sub(arma.root.position).normalize().cross(eB).normalize(); if (eN.dot(eE) < 0) eN.negate(); eE.copy(eN); } // al presumirla se ve de plano, no de canto
    eE.addScaledVector(eB, -eE.dot(eB)).normalize(); eN.crossVectors(eE, eB); arma.root.quaternion.setFromRotationMatrix(m4.makeBasis(eE, eB, eN)); arma.root.updateMatrixWorld(true); if (arma.brillo.value > 0) { arma.brillo.value += dt * 1.5; if (arma.brillo.value > 1.1) arma.brillo.value = 0; }
    if (p.otra > 0.3 && !d.cae) { mano.setFromMatrixPosition(arma.root.matrixWorld).addScaledVector(eB, -0.2); apunta(g, `upper${o}`, `fore${o}`, mano, p.otra); apunta(g, `fore${o}`, `hand${o}`, mano, p.otra); }
    d.estela.mueve(dt, arma.punta(a0), arma.raiz(a1), d.filo && on); g.bones.chest.updateWorldMatrix(true, false); a2.setFromMatrixPosition(g.bones.chest.matrixWorld).addScaledVector(Y, 0.16); if (snap) d.banda.pon(); d.banda.ver(on); d.banda.mueve(dt, { cuello: a2, giro: d.giro, viento: d.filo ? 2 : playing() && room.view.phase === "guardia" ? 0.55 : 1 });
  }
  shanks.root.visible = copa.visible = mundo.tinta.k.value < 0.5; shanks.update(dt); brinda = Math.max(0, brinda - dt); alza += ((brinda > 0 ? 1 : 0) - alza) * Math.min(1, dt * 12); shanks.root.updateMatrixWorld(true); a3.copy(V(0.62, mix(0.82, 1.7, alza), mix(0.62, 0.45, alza))).applyMatrix4(shanks.root.matrixWorld); mano.copy(a3); apunta(shanks, "upperL", "foreL", mano); apunta(shanks, "foreL", "handL", mano); copa.position.setFromMatrixPosition(shanks.bones.handL.matrixWorld).addScaledVector(Y, 0.1);
}
let alza = 0;
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000) * ritmo; last = ms; requestAnimationFrame(loop); if (!room || !crew || !duelo.length) return; k = suave((innerWidth / innerHeight - 0.62) / 0.85); const v = playing() ? room.view : null, dp = paused() ? 0.0001 : dt;
  if (pintada && vio === null) vio = ms; // el cuadro de la señal ya se vio: desde aquí cuenta tu reacción
  if (!v) espera(ms); else if (!ended) ({ intro, ronda, guardia: guarda, corte: choca })[v.phase]?.(v, now() - v.at, ms); else { const w = duelo[(room.places ?? R.places(room.view))[0].seat]; w.gx = 0; w.y = 0; w.anim = "dance"; posa(w, "arribaZ", 8); }
  mueve(dp); camara(dt); letras(); mundo.mueve(dp, ms); stage.pintar(dp);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que sale con la señal se dibuja una vez mientras carga: así el cuadro rojo nunca se traba. */
function calienta() {
  mundo.gira(0); camera.position.set(0, 1.6, 11); camera.lookAt(0, 1.4, 0); stage.encuadre({ at: V(0, 1.4, 0), width: 8, height: 4, dist: 11 }, { top: 0, bottom: 0, left: 0, right: 0 });
  for (const n of ["aro", "humo", "boom", "gota", "tajo", "rayas", "petalo", "estrellita"]) mundo.dibujo(n, V(0, 1, 0), { vida: 0.05 }); mundo.rayo(V(-1, 1, 0), V(1, 1, 0), { vida: 0.05 }); mundo.suelta(1); mundo.truena(); for (const d of duelo) { d.x = d.lado * 2; d.filo = true; } mueve(0.016); for (const d of duelo) d.x += 0.3; mueve(0.016);
  mundo.mueve(0.016, 0); mundo.entintado(1); stage.pintar(0.016); mundo.entintado(0); stage.pintar(0.016); for (let i = 0; i < 40; i++) mundo.mueve(0.05, 0); for (const d of duelo) { d.filo = false; d.estela.limpia(); d.primera = true; }
}

/** El reloj de la prueba: `__espadas.ritmo = 0.2` la pone en cámara lenta (0 = quieta) para revisar cada momento. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
/** En este aparato, sin internet: las mismas reglas y otra que juega sola (a veces también cae con los engaños). */
function demo() {
  real = hora; const own = HASH.has("ver") || HASH.has("bucle") ? -1 : 0, nivel = Number(HASH.get("d")) || 2, m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [50, 25], prizes: [] }, seats: [HASH.get("a") ?? "@tu", HASH.get("b") ?? "@roy"].map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  const s = R.create(2, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, hora() + 200, { level: nivel, gana: Number(HASH.get("g")) || 3 }), send = () => { m.status = s.over ? "done" : "playing"; m.view = JSON.parse(JSON.stringify(R.view(s))); m.places = R.places(s); estado({ ...m }); };
  if (HASH.has("ya")) R.advance(s, hora()); sala = { jugada: (d) => { if (R.move(s, own, d, hora())) send(); }, ahora: hora, salir() {} }; let plan = [], visto = null, ya = null;
  setInterval(() => {
    const t = hora(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (s.phase !== "guardia") { plan = []; visto = ya = null; }
    s.players.forEach((p, i) => { if (i === own && !HASH.has("solo")) return; if (s.amago && s.amago !== visto && Math.random() < 0.09) plan.push({ i, at: s.amago.at + 260, r: null }); if (s.ya !== null && ya !== s.ya) { const r = Math.round(200 + Math.random() * 150); plan.push({ i, at: s.ya + r + 16, r }); } }); visto = s.amago; ya = s.ya;
    for (const x of plan) if (!x.done && t >= x.at) { x.done = true; any = R.move(s, x.i, { r: x.r, t: x.at }, t) || any; } if (any) send();
  }, 16);
  demo.s = s; demo.send = send; demo.pon = (como, won = 0, fin = false, r = [214, 251]) => { const t = hora(); Object.assign(s, { phase: "corte", at: t, until: t + 9200, plan: [], cierra: null }); s.round += 1; if (won >= 0) s.players[won].w = fin ? s.gana : 1; s.vs = { won, como, trampa: como === "falta" ? "cuervo" : null, r, antes: [false, false], fin }; send(); }; demo.fase = (f) => { const t = hora(); while (s.phase !== f) R.advance(s, t); send(); };
  estado(m); if (HASH.has("espera")) return; send();
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); mundo = crearMundo(stage); c.listo(stage.renderer); await document.fonts?.load?.('400 80px "Lilita One"').catch(() => {});
    shanks = c.crear({ color: "#c8433c", ropa: TRAJES.shanks.ropa }); shanks.anima("sit"); shanks.cara("happy"); mundo.testigo.add(shanks.root); await shanks.lista; viste(shanks); copa = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.09, 0.03], [0.2, 0.1], [0.215, 0.1], [0.12, 0.02]].map((q) => new THREE.Vector2(...q)), 24), mundo.toon("#e0372e", { side: THREE.DoubleSide })); scene.add(copa); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all(duelo.map((d) => d.g.lista)), new Promise((f) => setTimeout(f, 6000))]); calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__espadas = { get room() { return room; }, get duelo() { return duelo; }, stage, toco, get mundo() { return mundo; }, get toma() { return corte; }, set ritmo(r) { hora(); ritmo = r; }, get ritmo() { return ritmo; }, demo, POSES, get mia() { return mia; }, t: () => room.view && now() - room.view.at };
