// «Duelo en el Coliseo»: dibujo, cámaras, botones y sonido. Las reglas (las mismas de la sala) están en coliseo-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&d=2][&g=2][&bucle=1]   en este aparato, sin guardar nada, contra una que juega sola (así se ve en Studio)
// TODO lo que se ve sale de la hora de la sala (`t` = cuánto lleva la parte que va): quien entra a la mitad ve lo mismo que los demás.
import * as THREE from "three";
import * as R from "./coliseo-reglas.js";
import * as audio from "./coliseo-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { AGUA, crearMundo } from "./mundo.js";
import { crearBrazo, crearMano } from "./mano.js";
import { crearCapa } from "./capa.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && (/(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] ?? (navigator.language?.toLowerCase().startsWith("es") ? "es" : "en")) === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#ffb52a", "#2f8df0", "#ff5a3a", "#22a862", "#ffffff"], PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, tramo = (t, a, b) => suave((t - a) / (b - a)), mix = (a, b, k) => a + (b - a) * k, sale = (x) => 1 - (1 - clamp(x)) ** 3;
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.98, X = V(1), Z = V(0, 0, 1);
let mundo, crew, doffy, duelo = [], shake = 0, k = 1; // k: 0 = teléfono parado … 1 = pantalla ancha
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a0 = V(), a1 = V(), a2 = V(), a3 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
/** Apunta un hueso (el que sigue es `child`) hacia un punto del mundo. */
function apunta(g, bone, child, target, fuerza = 1) { const b = g.bones[bone], c = g.bones[child]; if (!b || !c) return; b.updateWorldMatrix(true, true); a0.setFromMatrixPosition(b.matrixWorld); a1.setFromMatrixPosition(c.matrixWorld).sub(a0).normalize(); a2.copy(target).sub(a0).normalize(); spin.setFromUnitVectors(a1, a2); if (fuerza < 1) spin.slerp(q1.identity(), 1 - fuerza); b.parent.getWorldQuaternion(q0); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); b.updateMatrixWorld(true); }

/** El saludo al público: los dos brazos abiertos hacia afuera y arriba, celebrando. Nunca más arriba: la cabeza es más ancha que sus brazos y se le
 *  meten las manos (dueño 2026-12-27). Por eso no usa la animación «cheer», que además se sumaba al gesto. `f` 0–1 = qué tanto. */
function saluda(g, f, ms) {
  const c = V().setFromMatrixPosition(g.bones.chest.matrixWorld), late = Math.sin(ms / 95) * 0.1, frente = V(0, 0, 1).applyQuaternion(g.root.quaternion);
  for (const l of ["L", "R"]) { const h = V().setFromMatrixPosition(g.bones[`upper${l}`].matrixWorld), fuera = h.clone().sub(c).setY(0).addScaledVector(frente, -h.clone().sub(c).dot(frente)).normalize(); apunta(g, `upper${l}`, `fore${l}`, h.clone().addScaledVector(fuera, 2).addScaledVector(frente, 0.5).add(V(0, 0.1 + late, 0)), f); const m = V().setFromMatrixPosition(g.bones[`fore${l}`].matrixWorld); apunta(g, `fore${l}`, `hand${l}`, m.addScaledVector(fuera, 2).addScaledVector(frente, 0.5).add(V(0, 0.9 + late * 3, 0)), f); }
}

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], ended = false, seenPhase = "", mia = null;
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, NOMBRES = () => [T("Piedra", "Rock"), T("Papel", "Paper"), T("Tijera", "Scissors")];
/** Dónde se paran, y la mano: a qué altura, qué tan al centro y de qué tamaño. Siempre va ENTRE las dos, nunca encima de una cabeza: así se ve que el
 *  brazo sale del hombro (dueño 2026-12-27: «la mano sale de la frente»; en el teléfono estaba arriba del sombrero). */
const PARADA = () => mix(1.74, 2.85, k), ALTO = () => mix(1.95, 1.98, k), MANO = () => ({ x: mix(0.56, 1.3, k), y: mix(1.86, 1.66, k), z: mix(0.7, 0.75, k), s: mix(0.72, 0.7, k) }); // nunca más grande que su cabeza (dueño 2026-12-27: «se ve un poco raro la mano súper gigante»)

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}·${s.avatar}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const d of duelo) { scene.remove(d.g.root, d.mano.root, d.brazo.root, d.capa.root); } $("tags").replaceChildren(); duelo = []; tags = [];
  room.seats.forEach((s, i) => {
    const lado = i ? 1 : -1, color = COLORES[s.color] ?? COLORES[0], g = crew.crear({ color, ropa: TRAJES.gladiador.ropa }), own = i === me(); g.root.scale.setScalar(SIZE); g.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide)); scene.add(g.root);
    const mano = crearMano({ grad: stage.grad, color, lado }), brazo = crearBrazo({ grad: stage.grad, scene }), capa = crearCapa({ grad: stage.grad, color, scene }); mano.root.visible = false; scene.add(mano.root);
    const d = { i, lado, color, g, mano, brazo, capa, cerca: lado < 0 ? "R" : "L", giro: lado * -0.7, gx: 0, x: lado * 9, y: 0, z: 0, primera: true, out: 0, h: { x: lado, y: 2, z: 0.6, rz: 0, ry: 0, rx: 0, s: 0 }, m: { x: lado, y: 2, z: 0.6, rz: 0, ry: 0, rx: 0, s: 0 }, rig: 12, anim: "idle", pecho: V() }; duelo.push(d);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push(t);
    const card = document.querySelectorAll("#top .lado")[i]; card.style.setProperty("--c", color); card.firstChild.replaceChildren(...foto(s)); card.lastChild.replaceChildren();
  });
  mundo.nombres(room.seats.map((s) => ({ name: s.name, color: COLORES[s.color] ?? COLORES[0] })));
}
const foto = (s) => [s.avatar ? el("img", { src: s.avatar, alt: "" }) : s.name.replace("@", "").slice(0, 1).toUpperCase()];
function marcador(v, menos = -1) { const need = v.gana; document.querySelectorAll("#top .lado").forEach((card, i) => { const box = card.lastChild, w = v.players[i].w - (menos === i ? 1 : 0); while (box.children.length < need) box.append(el("i")); while (box.children.length > need) box.lastChild.remove(); [...box.children].forEach((p, j) => p.classList.toggle("on", j < w)); }); }

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const key = text + small; if (key === said) return; said = key; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, cls = "", small = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.replaceChildren(text, ...(small ? [el("small", { textContent: small })] : [])); b.style.setProperty("--t", `${secs}s`); b.className = cls; void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const show = $("show"); let puesto = "";
/** Un letrero del show a la vez (título, ficha, VS): `key` null = lo quita. */
function letrero(key, make) { if (puesto === (key ?? "")) return; puesto = key ?? ""; for (const e of show.children) { e.classList.add("bye"); setTimeout(() => e.remove(), 260); } if (key) show.append(make()); }
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
/** Hasta dónde pueden bajar los nombres: nunca detrás de los botones. */
const piso = () => { const r = $("pad").hidden || ended ? null : $("pad").getBoundingClientRect(); return r && r.width > innerWidth * 0.55 ? r.top - 2 : innerHeight; };
const project = (p) => { a3.copy(p).project(camera); return [((a3.x + 1) / 2) * innerWidth, ((1 - a3.y) / 2) * innerHeight]; };
function destello(alpha = 0.8, ms = 260, color = "#fff") { if (calm) alpha *= 0.3; const f = $("flash"); f.style.background = color; f.animate([{ opacity: alpha }, { opacity: 0 }], { duration: ms, easing: "ease-out" }); }
const soloNombre = (i) => room.seats[i].name.replace(/^@/, "");

function waiting() {
  const missing = room.seats.filter((s) => !s.here), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : missing.length > 1 ? T("Faltan las dos", "Waiting for both") : T(`Falta ${soloNombre(room.seats.indexOf(missing[0]))}`, `Waiting for ${soloNombre(room.seats.indexOf(missing[0]))}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : "");
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com\u200b/juegos", "Go to oharatcg.com\u200b/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Elige piedra, papel o tijera. Primero todos ven tu mano: ¡engaña! Luego se tapa y todavía puedes cambiar en secreto.", "Pick rock, paper or scissors. First everyone sees your hand: bluff! Then it's covered and you can still switch in secret.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "ronda" : "rondas"}`, `${p.score} ${p.score === 1 ? "round" : "rounds"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("pad").hidden = $("say").hidden = $("top").hidden = true; said = ""; letrero(null); $("cine").classList.remove("on"); fuera();
  const d = duelo[won.seat]; d.g.anima("dance"); d.g.cara("happy"); audio.musica("marcha"); audio.volumen(0.16); audio.efecto("gana"); mundo.publico(1, d.lado); for (let n = 0; n < 9; n++) setTimeout(() => cuete(), n * 520);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
const cuete = () => { const at = V((Math.random() - 0.5) * 15, 7.5 + Math.random() * 4, -9 - Math.random() * 4), c = CONFETI[Math.floor(Math.random() * 4)]; audio.efecto("cuete"); setTimeout(() => { brillos(at, 34, [c, "#ffffff", "#ffe58a"], { up: 3.4, spread: 6, size: 0.95, life: 1.3, grav: 3.4 }); mundo.dibujo("aro", at, { de: 0.4, a: 5, vida: 0.4, color: c, alpha: 0.7 }); }, 360); };

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { duelo[i].g.gesto("arriba", 0.6); audio.efecto("entra"); } }); $("espera").hidden = false; $("pad").hidden = me() < 0 || MIRA; waiting(); return; }
  $("espera").hidden = true; if (paused() !== quieto) { quieto = paused(); $("pausa").hidden = !quieto || ended; audio.volumen(quieto ? 0.05 : 0.3); }
  const v = m.view, key = `${v.phase}${v.round}·${v.empates}`; if (seenPhase !== key) { seenPhase = key; hechos.clear(); phase(v); }
}
let quieto = false;
/** Lo que llevas, apuntado en TU teléfono: si recargas con las manos tapadas, la sala no te lo dice (nadie lo ve), pero tú sí te acuerdas. */
const apunte = (v, p) => { try { if (p !== undefined) sessionStorage.setItem("ohara-coliseo-mano", JSON.stringify([`${v.round}·${v.empates}·${TOKEN}`, p])); else { const [k, was] = JSON.parse(sessionStorage.getItem("ohara-coliseo-mano") ?? "[]"); return k === `${v.round}·${v.empates}·${TOKEN}` ? was : null; } } catch { /* sin guardar */ } return null; };
function phase(v) {
  if (v.phase === "ronda" || v.phase === "intro") mia = null; if (v.phase === "abre") mia = v.players[me()]?.p ?? null; if (v.phase === "tapa" && mia === null) mia = apunte(v); boton();
  if (v.phase !== "choca") { fuera(); marcador(v); }
  if (v.phase !== "intro") { letrero(null); for (const d of duelo) if (d.capa.puesta) (v.phase === "ronda" && v.round === 1 && !v.empates ? d.capa.suelta(V(d.lado * 4, 4, -3)) : d.capa.quita()); }
  $("top").hidden = v.phase === "intro"; $("pad").hidden = me() < 0 || MIRA || ended || v.phase === "intro";
  audio.musica(v.phase === "abre" ? "elige" : v.phase === "tapa" ? "tapa" : "marcha"); audio.volumen({ intro: 0.4, ronda: 0.26, abre: 0.3, tapa: 0.5, choca: 0.14 }[v.phase] ?? 0.2);
  if (v.phase === "over") { ended = true; setTimeout(podium, 200); }
}

// ---------- Los botones ----------
const puedo = (v) => v && (v.phase === "abre" || v.phase === "tapa") && !paused() && now() < v.until;
function boton() { const v = playing() ? room.view : null, libre = !v || puedo(v); $("pad").classList.toggle("no", !libre); $("pad").classList.toggle("con", mia !== null); for (const b of $("pad").children) { const on = Number(b.dataset.p) === mia; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); } }
function elige(p) {
  const v = playing() ? room.view : null; if (me() < 0 || MIRA || ended || (v && !puedo(v)) || mia === p) return; mia = p; navigator.vibrate?.(14); audio.efecto("mano", p); boton(); if (v) { apunte(v, p); sala.jugada({ p }); }
}
for (const b of $("pad").children) b.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button) return; e.preventDefault(); audio.abrir(); elige(Number(b.dataset.p)); });
for (const b of $("pad").children) b.addEventListener("click", (e) => e.detail === 0 && elige(Number(b.dataset.p)));
const TECLAS = { Digit1: 0, Digit2: 1, Digit3: 2, KeyA: 0, KeyS: 1, KeyD: 2, ArrowLeft: 0, ArrowUp: 1, ArrowRight: 2 };
addEventListener("keydown", (e) => { if (e.code in TECLAS && !e.repeat) { audio.abrir(); elige(TECLAS[e.code]); } });
/** Los dibujos de los botones: la misma mano del juego, retratada una vez. */
function retratos() {
  const { renderer } = stage, s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1.15, 0.1, 50); s.add(new THREE.HemisphereLight(0xffffff, 0xd8b8c8, 2.3)); const l = new THREE.DirectionalLight(0xfff0d8, 1.8); l.position.set(3, 6, 7); s.add(l); const m = crearMano({ grad: stage.grad, color: "#ffc53a", lado: 1 }); s.add(m.root); renderer.setPixelRatio(1); renderer.setSize(322, 280, false);
  for (const b of $("pad").children) { const p = Number(b.dataset.p); s.background = new THREE.Color(b.style.getPropertyValue("--k").trim()); m.pon(p); m.mueve(0.001); m.root.rotation.set(0, -0.25, p === 1 ? 0.12 : 0.06); const h = [1.0, 1.9, 1.85][p]; cam.position.set(p === 1 ? 0.2 : 0.12, h / 2 - 0.1, [4.6, 6.3, 6.1][p]); cam.lookAt(p === 1 ? 0.2 : 0.12, h / 2 - 0.02, 0); renderer.render(s, cam); b.prepend(el("img", { src: renderer.domElement.toDataURL("image/png"), alt: "" })); }
}

// ---------- El director: qué pasa en cada momento ----------
const hechos = new Set();
/** Una vez, cuando `t` pasa por `at` (si se llegó tarde, ya no). */
const pasa = (key, t, at) => { if (t < at || hechos.has(key)) return false; hechos.add(key); return t - at < 450; };
let corte = null; const toma = (id, o, sig = 5) => { corte = { id, sig, tilt: 0.1, yaw: 0, dist: 11, ...o }; };
const mejor = (ws, hs) => [mix(ws[0], ws[1], k), mix(hs[0], hs[1], k)];
function pop(at, cls, text, small = "") { const e = el("div", { className: cls }, text, ...(small ? [el("small", { textContent: small })] : [])); e.at = at; $("pops").append(e); return e; }
const fuera = () => $("pops").replaceChildren();
const camina = (d, x0, x1, k0) => { d.x = mix(x0, x1, k0); d.anim = k0 > 0 && k0 < 1 ? "walk" : "idle"; };
const mirando = (d, a) => { d.gx = a; };
const centro = (d) => -d.lado * PI * 0.5;

function intro(v, t, ms) {
  const { coliseo, entra } = R.TOMAS, X0 = PARADA(); $("cine").classList.add("on"); say(""); for (const d of duelo) { d.m.s = 0; d.x = d.lado * 11; d.g.root.visible = false; d.capa.root.visible = false; }
  mundo.puertas.forEach((p) => (p.quiere = 0)); mundo.luz(1); mundo.publico(0.7); mundo.flashes(0.9); mundo.reflectores(0, [a0.set(-X0, 0, 0), a1.set(X0, 0, 0)]);
  if (t < coliseo) { // Desde el aire, y el palco
    const [w, h] = mejor([25, 42], [30, 25]), e = suave(t / 2500);
    if (t < 2450) { toma("aire", { at: [0, mix(1, 1.8, e), 0], yaw: mix(-1.05, -0.12, e), tilt: mix(0.62, 0.5, e), dist: mix(54, 40, e), w: w * mix(1.12, 0.8, e), h: h * mix(1.12, 0.8, e) }, 30); letrero(t > 350 ? "titulo" : null, () => { const n = el("div", { id: "titulo" }, el("span", { textContent: T("Duelo en el", "Duel at the") }), el("b", { textContent: T("Coliseo", "Colosseum") })); return n; }); }
    else { letrero(null); toma("palco", { at: [0, 5, -9.6], yaw: mix(0.34, 0.2, tramo(t, 2450, 3600)), tilt: -0.04, dist: 8.5, w: mix(3.2, 5, k), h: 3 }, 30); }
    if (pasa("corno", t, 200)) audio.efecto("corno"); if (pasa("ruge0", t, 60)) audio.efecto("ruge", 1); if (pasa("doffy", t, 2500)) { doffy.gesto("arriba", 0.95); doffy.cara("happy", 1.4); big(T("¡Fuffuffuffu!", "Fuffuffuffu!"), 1.05, "abajo"); audio.efecto("ruge", 0.6); }
    return;
  }
  const u = t - coliseo, n = Math.min(2, Math.floor(u / entra));
  duelo.forEach((d, i) => { // Cada quien entra en su turno
    const e = u - i * entra; if (e < 0) return; d.g.root.visible = true; d.capa.root.visible = d.capa.puesta; const s = d.lado, id = `e${i}`; d.y = 0; d.z = 0;
    if (e < 3150) { camina(d, s * 10.7, s * 4.6, clamp((e - 650) / 2500)); d.anim = e > 650 ? "walk" : "idle"; mirando(d, centro(d)); } else { camina(d, s * 4.6, s * X0, clamp((e - 3150) / 520)); if (e > 3600) { d.anim = "idle"; d.saluda = e < entra + 200 ? 1 : 0; mirando(d, s * -0.18); } }
    if (n > i) { mirando(d, -s * 0.9); return; }
    mundo.puertas[i].quiere = e > 80 ? 1 : 0; mundo.publico(e > 3300 ? 1 : 0.8, s); const pie = a2.set(d.x, 0, 0); mundo.reflectores(e < 3300 ? 0.85 : 0.5, [pie, pie], 1.9); mundo.luz(e < 3250 ? 0.32 : 1);
    if (pasa(`${id}r`, e, 80)) { audio.efecto("reja"); shake = 0.35; mundo.humo(V(s * 8.2, 0.1, 0), 6, { size: 0.8, color: "polvo", up: 0.4, spread: 2.4, cerca: 1.2, vida: 0.7 }); }
    if (pasa(`${id}h`, e, 650)) mundo.humo(V(s * 8.6, 0.1, 0), 6, { size: 0.9, up: 0.35, spread: 2.6, cerca: 1.1, vida: 1 });
    for (let q = 0; q < 7; q++) if (pasa(`${id}p${q}`, e, 800 + q * 350)) { audio.efecto("paso", 1); shake = Math.max(shake, 0.16); mundo.humo(V(d.x, 0.06, 0.15), 2, { size: 0.5, color: "polvo", up: 0.4, spread: 0.9, vida: 0.4 }); }
    if (pasa(`${id}f1`, e, 1560)) { mundo.llamarada(i ? [4] : [0], 1.1, 0.9); audio.efecto("fuego"); } if (pasa(`${id}f2`, e, 2250)) { mundo.llamarada(i ? [6] : [2], 1.1, 0.9); audio.efecto("fuego"); }
    if (pasa(`${id}pose`, e, 3600)) { d.g.gesto("arriba", 0.9); d.g.cara("happy", 1.4); audio.efecto("ruge", 1.4); mundo.llamarada([8, 9, 10, 11], 1.05, 1); audio.efecto("fuego"); shake = 0.5; brillos(V(d.x, 2.4, 0.2), 26, CONFETI, { up: 5, spread: 3.4, size: 0.4, life: 1.4 }); mundo.onda(V(d.x, 0.03, 0), { a: 3.4 }); doffy.gesto(i ? "derecha" : "izquierda", 0.7); }
    if (e < 1450) { const z = suave(e / 1450), [w, h] = mejor([3.3, 6.2], [5.6, 3.7]); toma(`${id}a`, { at: [s * 8.1, mix(2.15, 1.6, z), 0], yaw: -s * PI * 0.5 + s * 0.12, tilt: 0.02, dist: mix(7.6, 6, z), w: w * mix(1, 0.86, z), h: h * mix(1, 0.86, z) }, 30); }
    else if (e < 3250) { const z = tramo(e, 1450, 3250), [w, h] = mejor([2.5, 4.6], [3.6, 2.7]); toma(`${id}b`, { at: [d.x - s * 0.1, 1.22, 0], yaw: -s * mix(1.12, 0.55, z), tilt: mix(-0.03, 0.1, z), dist: 6, w, h }, 30); }
    else { const z = tramo(e, 3250, entra), [w, h] = mejor([3, 5.6], [4.7, 3.5]); toma(`${id}c`, { at: [s * (X0 + 0.02), mix(1.6, 1.42, z), 0], yaw: s * mix(-0.34, 0.1, z), tilt: mix(0.0, 0.07, z), dist: 8, w: w * mix(1.08, 0.95, z), h: h * mix(1.08, 0.95, z), baja: 0.1 }, 30); }
    const card = e > 3320 && e < entra - 120; letrero(card ? id : null, () => { const f = el("div", { className: `ficha${i ? " d" : ""}` }, el("div", { className: "foto" }, ...foto(room.seats[i])), el("div", {}, el("small", { textContent: i ? T("Y en la otra esquina…", "And in the other corner…") : T("En esta esquina…", "In this corner…") }), nombre(room.seats[i].name))); f.style.setProperty("--c", d.color); return f; }); if (card && pasa(`${id}c`, e, 3330)) { audio.efecto("ficha"); destello(0.5, 220); }
  });
  if (n < 2) return;
  // Frente a frente: se quitan las capas y chocan su haki del rey
  const c = u - entra * 2; mundo.puertas.forEach((p) => (p.quiere = 0)); const cerca = tramo(c, 0, 900) * (1 - tramo(c, 3150, 3900)), XC = mix(1.12, 1.5, k); for (const d of duelo) { d.x = d.lado * mix(X0, XC, cerca); d.anim = (c > 60 && c < 850) || (c > 3200 && c < 3850) ? "walk" : "idle"; mirando(d, -d.lado * mix(0.75, 1.25, cerca)); if (c > 700 && c < 3200) d.g.cara("cat", 0.2); d.gz = -d.lado * 0.16 * tramo(c, 1300, 1600) * (1 - tramo(c, 2900, 3200)); }
  const [w, h] = mejor([3.6, 6.6], [4.6, 3.3]), z = tramo(c, 0, 1300); mundo.publico(c > 1500 ? 1 : 0.45, 0);
  if (c < 3150) toma(c < 1250 ? "cara" : "choque", c < 1250 ? { at: [0, 1.35, 0], yaw: mix(0.42, 0.14, z), tilt: 0.05, dist: 9.5, w: w * mix(1.25, 0.96, z), h: h * mix(1.25, 0.96, z) } : { at: [0, 1.5, 0], yaw: mix(-0.16, 0.05, tramo(c, 1250, 3150)), tilt: -0.02, dist: 9.5, w: w * 1.02, h: h * 1.04 }, 30); else juego(0);
  if (pasa("capas", c, 1050)) { for (const d of duelo) d.capa.suelta(V(d.lado * 1.5, 3.6, -0.5)); audio.efecto("capa"); }
  const vs = c > 1560 && c < 3100; letrero(vs ? "vs" : null, () => { const f = el("div", { id: "vs" }, ...[0, 1].map((i) => { const q = el("div", { className: "n" }, nombre(room.seats[i].name)); q.style.setProperty("--c", duelo[i].color); return q; })); f.insertBefore(el("div", { className: "v", textContent: "VS" }), f.lastChild); return f; });
  if (c > 1300 && c < 3100) { mundo.luz(0.16); haki(ms, 1); shake = Math.max(shake, 0.3); }
  if (pasa("haki", c, 1300)) { audio.efecto("haki"); destello(0.7, 300, "#ff9fb4"); shake = 1.1; for (let i = 0; i < 3; i++) mundo.onda(V(0, 0.03, 0), { a: 8, vida: 0.9, color: i % 2 ? "#ff5b7c" : "#fff3cf", espera: i * 0.16 }); mundo.parte(V(0, 0, 0), 4.6); mundo.humo(V(0, 0.2, 0), 12, { size: 1.1, color: "haki", up: 1, spread: 2.6, cerca: 0.8 }); } if (pasa("vsS", c, 1580)) audio.efecto("vs");
  for (let q = 0; q < 7; q++) if (pasa(`ch${q}`, c, 1500 + q * 210)) audio.efecto("chispa");
}
let otroRayo = 0;
/** El haki del rey: rayos negros con filo rojo entre las dos. */
function haki(ms, fuerza) {
  if (ms < otroRayo) return; otroRayo = ms + (calm ? 260 : 62) / fuerza; const [A, B] = duelo, p = V(A.x + 0.55, 1.5, 0.35), q = V(B.x - 0.55, 1.5, 0.35), m = V((Math.random() - 0.5) * 0.35, 1.5 + (Math.random() - 0.5) * 0.7, 0.4), rojo = Math.random() < 0.7 ? "#ff2f55" : "#c04bff";
  mundo.rayo(p, m, { color: rojo, grosor: 0.075, vida: 0.2 }); mundo.rayo(q, m, { color: rojo, grosor: 0.075, vida: 0.2 }); const a = Math.random() * 6.28, r = 1.4 + Math.random() * 2; mundo.rayo(m, V(Math.cos(a) * r, 1.5 + Math.sin(a) * r * 0.9, 0.2), { color: rojo, grosor: 0.05, vida: 0.24, quiebra: 0.34 }); if (Math.random() < 0.5) brillos(m, 5, ["#ff2f55", "#ffffff", "#2a0a1e"], { up: 2.6, spread: 3, size: 0.3, life: 0.5 });
}

/** La toma del duelo; `z` 0–1 = qué tanto se acercó. */
function juego(z, o = {}) {
  const cine = innerWidth >= innerHeight, [w, h] = [mix(5.3, 8.6, k), mix(4.9, 4.35, k)], c = 1 - z * mix(0.06, 0.13, k); toma("juego", { at: [0, ALTO(), 0], yaw: 0, tilt: mix(0.13, 0.1, k), dist: 11.5, w: w * c, h: h * c, ...o }, cine ? 5 : 5);
}
const pose = (d, o) => Object.assign(d.m, o);
/** La mano parada, tantito hacia el centro, respirando. */
function arriba(d, ms, extra = {}) { const M = MANO(), s = d.lado; pose(d, { x: s * M.x, y: M.y + Math.sin(ms / 420 + d.i * 1.7) * 0.05, z: M.z, rz: s * 0.2 + Math.sin(ms / 610 + d.i) * 0.03, ry: s * -0.16, rx: 0, s: M.s, ...extra }); }

function ronda(v, t, ms) {
  $("cine").classList.remove("on"); juego(0); mundo.luz(1); mundo.publico(0.5); mundo.flashes(0.3); mundo.reflectores(0, [a0.set(-2, 0, 0), a1.set(2, 0, 0)]);
  const X0 = PARADA(), punto = v.players.some((p) => p.w === v.gana - 1), todos = v.gana > 1 && v.players.every((p) => p.w === v.gana - 1);
  for (const d of duelo) { d.g.root.visible = true; const falta = Math.abs(d.x - d.lado * X0) + Math.abs(d.z) + Math.abs(d.y); if (falta > 0.05 && !d.primera) { const e = 1 - Math.exp(-0.016 * 5); d.x += (d.lado * X0 - d.x) * e; d.z -= d.z * e; d.y -= d.y * e; d.anim = falta > 0.35 ? "run" : "idle"; } else { d.x = d.lado * X0; d.z = d.y = 0; d.anim = "idle"; } mirando(d, -d.lado * 0.72); d.mano.haz(0); d.haki = 0; arriba(d, ms, t < 500 ? { s: v.round === 1 && !v.empates ? 0 : MANO().s } : {}); }
  if (pasa("r", t, 120)) { audio.efecto("ronda"); if (v.empates) big(T("¡Otra vez!", "Again!"), 1.7); else big(todos ? T("¡Ronda final!", "Final round!") : T(`Ronda ${v.round}`, `Round ${v.round}`), 1.8, "", punto && v.gana > 1 && !todos ? T("Punto de partido", "Match point") : v.round === 1 ? (v.gana > 1 ? T(`Gana quien llegue a ${v.gana}`, `First to ${v.gana} wins`) : T("A una sola ronda", "One round, winner takes all")) : ""); if (punto && v.gana > 1) { audio.efecto("ruge", 1); mundo.llamarada([8, 9, 10, 11], 0.9, 0.9); } }
  if (pasa("crece", t, 500) && v.round === 1 && !v.empates) for (const d of duelo) { audio.efecto("vuela"); d.mano.crece(4); }
  say("");
}
function abre(v, t, ms) {
  const D = v.until - v.at; juego(suave(t / D) * 0.6); mundo.luz(1); mundo.publico(0.42); for (const d of duelo) {
    d.x = d.lado * PARADA(); d.z = d.y = 0; d.anim = "idle"; mirando(d, -d.lado * 0.72); d.haki = 0; arriba(d, ms); const p = d.i === me() && !HASH.has("solo") ? mia : v.players[d.i].p, was = d.mano.sena;
    if (p === null) d.mano.haz(Math.floor(ms / 240 + d.i) % 3, false); else if (d.mano.haz(p) && was !== p) { d.g.salto(); mundo.dibujo("aro", V(d.h.x, d.h.y + 0.7, d.h.z - 0.3), { de: 0.7, a: 2.3, vida: 0.28, color: d.color, alpha: 0.85 }); if (d.i !== me()) audio.efecto("mano", p); }
  }
  if (pasa("elige", t, 30)) { big(T("¡Elige!", "Choose!"), 0.95); audio.efecto("elige"); }
  const left = Math.ceil((v.until - now()) / 1000); if (left <= 3 && left > 0 && pasa(`c${left}`, t, D - left * 1000)) audio.efecto("cuenta");
  say(me() < 0 ? T("Están eligiendo", "They're choosing") : mia === null ? T("Elige tu mano", "Pick your hand") : T("Puedes cambiar", "You can switch"), me() < 0 ? "" : T("¡Todos la ven!", "Everyone sees it!"));
}
function tapa(v, t, ms) {
  const D = v.until - v.at, paso = D / 3, b = clamp(Math.floor(t / paso), 0, 2), e = (t - b * paso) / paso, M = MANO(); juego(0.6 + (t / D) * 0.55, { yaw: Math.sin(t / 900) * 0.03 }); mundo.luz(0.02); mundo.publico(0.1); mundo.flashes(0); mundo.reflectores(1, [a0.set(-PARADA(), 0, 0), a1.set(PARADA(), 0, 0)], 1.8);
  const sube = Math.sin(clamp(e / 0.55) * PI) * 0.42, baja = e < 0.12 ? (1 - e / 0.12) * 0.3 : 0;
  for (const d of duelo) { d.x = d.lado * PARADA(); d.z = d.y = 0; d.anim = "idle"; mirando(d, -d.lado * 0.8); d.mano.haz(0, false); d.haki = 1; d.g.cara("cat", 0.2); const j = 0.012 + (t / D) * 0.03; arriba(d, 0, { x: d.lado * (M.x + (Math.random() - 0.5) * j), y: M.y + 0.35 + sube - baja + (Math.random() - 0.5) * j, rz: d.lado * (0.12 - sube * 0.35), s: M.s * (1 + (t / D) * 0.05) }); d.sig = 26; }
  if (pasa("tapa", t, 0)) { audio.efecto("tapa"); destello(0.35, 260, "#7a2bd0"); shake = 0.6; for (const d of duelo) { const at = V(d.lado * M.x, M.y + 0.6, M.z); mundo.humo(at, 8, { size: 1.1, color: "haki", up: 0.8, spread: 2.2, cerca: 0.4 }); mundo.dibujo("aro", at, { de: 0.4, a: 3.4, vida: 0.4, color: "#c06bff" }); pop(() => a1.set(d.h.x, d.h.y + 0.62, d.h.z + 0.3), "duda", "?"); } }
  const D3 = [T("¡Piedra!", "Rock!"), T("¡Papel!", "Paper!"), T("¡Tijera!", "Scissors!")]; for (let i = 0; i < 3; i++) if (pasa(`b${i}`, t, i * paso + 40)) { big(D3[i], (paso / 1000) * 0.86, "haki"); audio.efecto("golpe", i); shake = Math.max(shake, 0.35 + i * 0.12); mundo.onda(V(0, 0.03, 0.3), { a: 3.5 + i, vida: 0.6, color: "#b45cff" }); for (const d of duelo) d.mano.crece(2.4); }
  if (ms > otroRayo) { otroRayo = ms + (calm ? 400 : 120 - (t / D) * 70); const d = duelo[Math.random() < 0.5 ? 0 : 1], at = V(d.h.x, d.h.y + 0.55, d.h.z + 0.35), a = Math.random() * 6.28, r = 0.9 + Math.random() * 0.6; mundo.rayo(at.clone().add(V(Math.cos(a) * 0.35, Math.sin(a) * 0.4, 0)), at.clone().add(V(Math.cos(a) * r, Math.sin(a) * r, 0)), { color: "#c04bff", grosor: 0.05, vida: 0.18 }); if (t / D > 0.55) mundo.rayo(V(duelo[0].h.x + 0.5, duelo[0].h.y + 0.6, 0.9), V(duelo[1].h.x - 0.5, duelo[1].h.y + 0.6, 0.9), { color: "#ff2f55", grosor: 0.05, vida: 0.16 }); }
  say(me() < 0 ? T("¿Qué van a sacar?", "What will they throw?") : mia === null ? T("¡Elige ya!", "Pick now!") : T(`Llevas ${NOMBRES()[mia].toLowerCase()}`, `You have ${NOMBRES()[mia].toLowerCase()}`), me() < 0 ? "" : T("En secreto: aún puedes cambiar", "In secret: you can still switch"));
}
/** A qué hora pega cada mano: la piedra de golpe, el papel envuelve y la tijera corta. */
const PEGA = [1650, 1980, 1980];
/** Cuánto se queda la mano que ganó después de pegar: lo justo para ver el golpe (el papel, además, se vuelve a abrir). */
const SUELTA = [280, 420, 320];
function choca(v, t, ms) {
  const { p, won, suerte, fin } = v.vs, M = MANO(), X0 = PARADA(), [A, B] = duelo, YR = mix(0.8, 0.92, k), xr = mix(0.44, 0.72, k); say(""); mundo.luz(1); mundo.reflectores(0, [a0.set(-2, 0, 0), a1.set(2, 0, 0)]);
  for (const d of duelo) { d.haki = t < 40 ? 1 : 0; d.mano.haz(p[d.i], t > 60); d.sig = 24; if (!d.vuela) { d.x = d.lado * X0; d.z = d.y = 0; d.anim = "idle"; } mirando(d, -d.lado * 0.9); }
  /** Apuntándole a la otra, a la altura del pecho: así el brazo sale del hombro y nunca cruza la cara. */
  const frente = (d, o = {}) => pose(d, { x: d.lado * (xr + 0.92 * M.s), y: YR + Math.sin(ms / 130 + d.i * 2) * 0.012, z: M.z + 0.1, rz: d.lado * 1.18, ry: 0, rx: 0, s: M.s, ...o }); frente(A); frente(B);
  if (pasa("ya", t, 0)) {
    fuera(); marcador(v, won); audio.efecto("ya"); destello(0.9, 380); big(T("¡Ya!", "Go!"), 0.6); shake = 0.9; navigator.vibrate?.(30);
    for (const d of duelo) { const at = V(d.lado * M.x, M.y + 0.8, M.z); for (let i = 0; i < (calm ? 5 : 13); i++) { const a = Math.random() * 6.28, f = 2.4 + Math.random() * 3.4; mundo.dibujo("esquirla", at, { de: 0.42, a: 0.16, vida: 0.75, gira: (Math.random() - 0.5) * 14, v: V(Math.cos(a) * f, Math.sin(a) * f + 1.5, 0.6), cae: 9, detras: false }); } }
  }
  if (pasa("dice", t, 190)) for (const d of duelo) pop(() => a1.set(d.lado * (X0 - mix(0.25, 0, k)), 2.95, 0), "sena", NOMBRES()[p[d.i]], suerte[d.i] ? T("al azar", "random") : "");
  if (won < 0) { // Empate: se estrellan y rebotan
    juego(0.7); mundo.publico(t > 950 ? 0.7 : 0.25); const c = t < 650 ? 0 : t < 900 ? -tramo(t, 650, 850) * 0.35 : t < 980 ? mix(-0.35, 1, (t - 900) / 80) : 1 - tramo(t, 1000, 1500); for (const d of duelo) d.m.x = d.lado * (xr + 0.92 * M.s - c * 0.62), t > 1500 && arriba(d, ms);
    if (pasa("z", t, 700)) audio.efecto("carga"); if (pasa("choque", t, 975)) { audio.efecto("empate"); shake = 1; const at = V(0, YR, M.z + 0.5); mundo.dibujo("boom", at, { de: 0.8, a: 3, vida: 0.32, detras: false }); mundo.dibujo("aro", at, { de: 0.6, a: 5, vida: 0.45, detras: false }); brillos(at, 26, ["#fff3b0", "#ffb024", "#ffffff"], { up: 4, spread: 5, size: 0.4 }); mundo.humo(at, 6, { size: 0.9, color: "polvo", up: 0.8, spread: 2.4 }); } if (pasa("emp", t, 1300)) { fuera(); big(T("¡Empate!", "Tie!"), 1.9); for (const d of duelo) d.g.cara("ouch", 1); } return;
  }
  const W = duelo[won], L = duelo[1 - won], w = W.lado, l = L.lado, tipo = p[won], H = PEGA[tipo], cx = L.m.x, u = t - H; mundo.publico(u > 0 ? 1 : 0.18, u > 0 ? w : 0); if (u < 0) mundo.flashes(0); else mundo.flashes(1);
  if (pasa("carga", t, 900)) { audio.efecto("carga"); W.g.cara("happy", 3); L.g.cara("ouch", 9); }
  const zoom = tramo(t, 850, H) * (1 - tramo(u, 250, 900)); juego(0.35 + zoom * 1.2, { at: [l * zoom * mix(0.12, 0.35, k), ALTO() - zoom * 0.35, 0], tilt: 0.1 });
  if (tipo === 0) { // Piedra: toma vuelo y la rompe
    const back = tramo(t, 900, 1420), go = clamp((t - 1500) / 150) ** 2; W.m.x = mix(mix(W.m.x, w * (xr + mix(0.98, 1.5, k)), back), l * 0.35, go); W.m.y -= back * 0.08 * (1 - go); W.m.rz = w * mix(1.18, 1.5, back); W.m.s *= 1 + back * 0.14; W.sig = go ? 60 : 14;
  } else if (tipo === 1) { // Papel: se abre, le cae encima y la aprieta
    const up = tramo(t, 900, 1300), over = tramo(t, 1330, 1540); W.m.x = mix(mix(W.m.x, 0.1 * w, up), l * (xr - 0.08), over); W.m.y = YR + up * 0.8 * (1 - over * 0.9); W.m.z += up * 0.34; W.m.rz = w * mix(1.18, 1.5, over); W.m.rx = up * 0.55 * (1 - over); W.m.s *= 1 + up * 0.12; W.sig = 20; if (t > 1500) W.mano.haz(0); if (t > 1500 && t < H) { L.m.s *= 0.72; const j = 0.05; L.m.x += (Math.random() - 0.5) * j; W.m.x += (Math.random() - 0.5) * j; W.m.y += (Math.random() - 0.5) * j; } if (pasa("env", t, 1500)) { audio.efecto("envuelve"); W.mano.crece(3); shake = 0.5; } if (u > 60) W.mano.haz(1);
  } else { // Tijera: tris, tras… y el tajo
    const go = tramo(t, 950, 1200); W.m.x = mix(W.m.x, w * (xr - 0.35), go); W.m.z += go * 0.3; W.m.s *= 1 + go * 0.1; W.sig = 22; let s = 0; for (const c of [1330, 1560, 1790]) { s = Math.max(s, 1 - Math.abs(t - c) / 80); if (pasa(`s${c}`, t, c)) { audio.efecto("snip"); shake = Math.max(shake, 0.4); mundo.dibujo("tajo", V(l * (xr + 0.3), YR + (c - 1560) / 620, M.z + 0.6), { de: 2.2, a: 3.4, vida: 0.22, giro: (c - 1560) / 500, ancho: 1, detras: false }); L.mano.crece(-1.5); } } W.mano.tijeretea(clamp(u > 0 && u < 260 ? 1 : s));
  }
  if (pasa("pega", t, H)) {
    const at = V(tipo === 2 ? l * (xr + 0.35) : l * (xr + 0.5), YR, M.z + 0.5); audio.efecto("pum"); if (tipo === 2) audio.efecto("snip"); shake = 1.7; destello(0.75, 240); navigator.vibrate?.([50, 30, 120]); fuera(); pop(() => a1.set(W.h.x, W.h.y - 0.78 * M.s, W.h.z + 0.5), "sena", NOMBRES()[tipo]);
    mundo.dibujo("rayas", at, { de: 5, a: 7.5, vida: 0.3, giro: 0, detras: false }); mundo.dibujo("boom", at, { de: 1, a: 4, vida: 0.36, detras: false }); mundo.dibujo("aro", at, { de: 0.6, a: 7, vida: 0.5, detras: false }); if (tipo === 2) for (const a of [-0.5, 0.5]) mundo.dibujo("tajo", at, { de: 4, a: 6.5, vida: 0.34, giro: a, detras: false }); brillos(at, 40, ["#fff3b0", "#ffb024", "#ffffff", W.color], { up: 5, spread: 6, size: 0.45, life: 0.9 }); mundo.humo(at, 6, { size: 0.75, color: "polvo", up: 0.6, spread: 5.5, vida: 0.6 }); mundo.onda(V(0, 0.03, 0), { a: 8, vida: 0.8 }); marcador(v); document.querySelectorAll("#top .lado").forEach((c, i) => { c.classList.remove("gana"); void c.offsetWidth; c.classList.toggle("gana", i === won); });
  }
  if (u >= 0) { // La mano que perdió sale volando y su dueña también
    const f = clamp(u / 700); Object.assign(L.m, { x: l * mix(xr + 0.9, 4.6, sale(f)), y: YR + Math.sin(f * PI) * 1.1 - f * 0.7, rz: l * (1.18 - f * 6.5), z: M.z - f, s: M.s * (1 - f) }); L.sig = 30; if (tipo === 1) L.mano.haz(1, false); if (tipo === 2) L.mano.haz(0, false);
    // Ya pegó: la mano regresa al hombro y desaparece, y ahí mismo empieza su baile de victoria, el mismo del podio (dueño 2026-12-27: «la manota debería desaparecer»).
    if (u > SUELTA[tipo]) { Object.assign(W.m, { x: W.x - w * 0.3, y: 1.35, z: 0.35, s: 0 }); W.sig = 15; W.anim = "dance"; W.g.cara("happy", 0.3); mirando(W, w * -0.25); if (pasa("suelta", u, SUELTA[tipo])) fuera(); }
    L.vuela = true; const T1 = fin ? 1250 : 640, q = clamp(u / T1), to = fin ? [l * mix(3.1, 4.6, k), AGUA - 0.3, mix(5.7, 4.5, k)] : [l * mix(2.05, 4, k), 0, -0.25]; L.anim = q < 1 ? "panic" : "sit"; if (q < 1) L.giro2 = -l * q * (fin ? 15 : 6.283); else L.giro2 = 0;
    L.x = mix(l * X0, to[0], fin ? q : sale(q)); L.z = mix(0, to[2], q); L.y = to[1] * q + Math.sin(q * PI) * (fin ? 3.6 : 1.2); if (q >= 1) { mirando(L, -l * 0.5); L.g.cara(fin ? "cry" : "ouch", 0.3); if (fin) L.y += Math.sin(ms / 500) * 0.06; }
    if (q < 1 && ms > (L.estela ?? 0)) { L.estela = ms + 45; mundo.humo(V(L.x, L.y + 0.8, L.z), 1, { size: 0.7, up: 0.2, spread: 0.2, vida: 0.5 }); }
    if (pasa("vuela", u, 30)) audio.efecto("vuela"); if (pasa("cae", u, T1)) { if (fin) { mundo.chapuzon(V(to[0], AGUA, to[2]), 1.5); audio.efecto("splash"); shake = 0.7; } else { audio.efecto("cae"); shake = Math.max(shake, 0.5); mundo.humo(V(to[0], 0.1, 0), 6, { size: 0.9, color: "polvo", up: 0.6, spread: 1.8 }); mundo.parte(V(to[0], 0, to[2]), 2.2); } }
    if (pasa("doffy2", u, 500)) doffy.gesto("arriba", 0.8); if (pasa("jets", u, 350)) { mundo.llamarada(w < 0 ? [2, 3, 8, 10] : [6, 7, 9, 11], 1, 0.9); audio.efecto("fuego"); }
    const lema = [T("Piedra rompe tijera", "Rock breaks scissors"), T("Papel envuelve piedra", "Paper wraps rock"), T("Tijera corta papel", "Scissors cut paper")][tipo];
    if (!fin && pasa("punto", u, 1050)) { fuera(); big(me() === won ? T("¡Punto tuyo!", "Your point!") : T(`¡Punto para ${soloNombre(won)}!`, `Point for ${soloNombre(won)}!`), 2.4, me() >= 0 && me() !== won ? "mal" : "", lema); audio.efecto(me() >= 0 && me() !== won ? "pierde" : "punto"); brillos(V(W.x, 2.4, 0.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.4 }); }
    if (fin) {
      if (pasa("sinPad", u, 300)) { fuera(); $("pad").hidden = true; }
      if (u > 300 && u < 1900) toma("nocaut", { at: [l * mix(mix(1.8, 3.2, tramo(u, 300, 1250)), 2.8, k), mix(1.7, 0.7, tramo(u, 300, 1300)), mix(3, 2.6, k)], yaw: l * mix(-0.3, -0.08, k), tilt: 0.24, dist: 11, w: mix(4.4, 8.6, k), h: mix(5.6, 4.7, k) }, 7);
      if (u >= 1900) { const z = tramo(u, 1900, 5200); toma("gana", { at: [W.x, mix(0.95, 0.75, k), 0], yaw: -w * mix(0.3, -0.12, z), tilt: 0.03, dist: 8.5, w: mix(3.3, 6.4, k), h: mix(5, 4.1, k) }, 30); }
      if (pasa("fin", u, 1950)) { fuera(); big(me() === won ? T("¡Ganaste!", "You win!") : T(`¡Gana ${soloNombre(won)}!`, `${soloNombre(won)} wins!`), 3.4, "abajo", lema); audio.efecto("punto"); audio.efecto("ruge", 1.6); mundo.llamarada([8, 9, 10, 11], 1.1, 1.6); } for (let n = 0; n < 7; n++) if (pasa(`q${n}`, u, 2000 + n * 480)) { cuete(); brillos(V(W.x, 2.6, 0.2), 16, CONFETI, { up: 5, spread: 3.4, size: 0.4, life: 1.5 }); }
    }
  }
}
function espera(ms) { // Antes de empezar: cada quien prueba su mano
  $("cine").classList.remove("on"); juego(0); mundo.luz(1); mundo.publico(0.35); mundo.flashes(0.2); mundo.reflectores(0, [a0.set(-2, 0, 0), a1.set(2, 0, 0)]);
  for (const d of duelo) { const here = room.seats[d.i].here; d.x = d.lado * PARADA(); d.z = d.y = 0; d.g.root.visible = here; d.anim = "idle"; mirando(d, -d.lado * 0.6); arriba(d, ms, here ? {} : { s: 0 }); if (d.i === me() && mia !== null) d.mano.haz(mia); else d.mano.haz(Math.floor(ms / 700 + d.i) % 3); d.capa.root.visible = here && d.capa.puesta; }
}

// ---------- Cada cuadro ----------
let view = null, last = performance.now(), idToma = "";
/** Lo que elegiste se vuelve a mandar cada segundo: si se fue la señal un momento, la sala igual se entera. */
setInterval(() => { const v = playing() ? room.view : null; if (v && !DEMO && me() >= 0 && !MIRA && mia !== null && puedo(v)) sala.jugada({ p: mia }); }, 1000);
/** Se acabó el tiempo: «esta es la última», hasta que la sala destape. */
setInterval(() => { const v = playing() ? room.view : null; if (v?.phase === "tapa" && me() >= 0 && !MIRA && !paused() && now() >= v.until) sala.jugada({ p: mia, f: 1 }); }, 120);
function camara(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pad = shown($("pad")), pnl = shown($("panel")), top = shown($("top")), cine = $("cine").classList.contains("on"), c = corte, lado = pad && wide && pad.left > W * 0.6 && pad.height > H * 0.6; if (!c) return;
  const free = { top: ended ? 16 : cine ? H * 0.05 : top ? top.bottom + (wide ? 4 : 66) : 60, bottom: pnl && !wide ? H - pnl.top + 6 : pad && !lado ? H - pad.top + 40 : cine ? H * 0.06 + (c.baja ?? 0) * H : wide ? 34 : 46, left: 4, right: wide && pnl ? W - pnl.left + 14 : lado ? W - pad.left : 4 };
  if (ended) { const w = duelo[(room.places ?? R.places(room.view))[0].seat]; Object.assign(c, { id: "podio", at: [w.x, 1.4, 0], yaw: -w.lado * 0.2, tilt: 0.06, dist: 9, w: 3.2, h: 3.5, sig: 4 }); }
  const [x, y, z] = c.at, goal = { x, y, z, w: c.w, h: c.h, yaw: c.yaw, tilt: c.tilt, dist: c.dist, ...free }, cut = !view || (idToma !== c.id && c.sig > 20); if (idToma !== c.id && c.sig > 20) for (const d of duelo) d.corte = true; idToma = c.id;
  if (cut) view = goal; else { const e = 1 - Math.exp(-(calm ? 40 : c.sig) * dt); for (const key in goal) view[key] += (goal[key] - view[key]) * e; }
  shake = Math.max(0, shake - dt * 2.6); const q = calm ? 0 : Math.min(1.6, shake) ** 2 * 0.09, ms = performance.now(), at = V(view.x, view.y, view.z), D = view.dist; stage.encuadre({ at, width: view.w, height: view.h, dist: D }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * D, at.y + Math.sin(view.tilt) * D + Math.sin(ms / 17) * q, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * D); at.x += Math.sin(ms / 13) * q; camera.lookAt(at); camera.updateMatrixWorld();
  const r = Math.hypot(camera.position.x, camera.position.z); mundo.frente.visible = r < 8 || camera.position.y > 13; // las gradas de este lado, solo si no tapan
  const v = playing() ? room.view : null, noche = v?.phase === "tapa" ? 1 : 0; $("noche").style.setProperty("--o", (oscuro += (noche - oscuro) * Math.min(1, dt * 6)).toFixed(3));
}
let oscuro = 0;
function letras() {
  const cine = $("cine").classList.contains("on"), pie = piso(), son = $("mute").getBoundingClientRect(); tags.forEach((g, i) => { const d = duelo[i]; g.hidden = !d.g.root.visible || (cine && Boolean(puesto)) || (cine && idToma === "aire") || idToma === "palco"; if (g.hidden) return; const [x, y] = project(a1.set(d.x + Math.sin(view.yaw) * 0.55, d.vuela ? d.y : 0, d.z + Math.cos(view.yaw) * 0.55)); if (!ended && (x < -30 || x > innerWidth + 30)) { g.hidden = true; return; } if (ended) { const p = enPodio(g, x, y + 4); if (p) g.style.setProperty("--at", `translate(${p[0]}px,${p[1]}px) translateX(-50%)`); return; } const w = g.offsetWidth / 2 + 5, yy = Math.min(y + 4, pie - g.offsetHeight - 6), min = son.left < innerWidth / 2 && yy + g.offsetHeight > son.top && yy < son.bottom ? son.right + 1 + w : w; g.style.setProperty("--at", `translate(${clamp(x, min, innerWidth - w)}px,${yy}px) translateX(-50%)`); });
  for (const e of $("pops").children) { const [x, y] = project(e.at()), w = e.offsetWidth / 2 + 4; e.style.setProperty("--x", `${clamp(x, w, innerWidth - w)}px`); e.style.setProperty("--y", `${y}px`); }
}
function reloj(v, t) {
  const r = $("reloj"), D = v.until - v.at, live = v.phase === "abre" || v.phase === "tapa"; r.classList.toggle("vs", !live); r.classList.toggle("tapa", v.phase === "tapa"); r.style.setProperty("--p", live ? clamp(1 - t / D).toFixed(3) : 1); const text = live ? String(Math.max(1, Math.ceil((D - t) / 1000))) : "VS"; if (r.firstChild.textContent !== text) { r.firstChild.textContent = text; if (live) { r.classList.remove("tic"); void r.offsetWidth; r.classList.add("tic"); } }
}
/** Pone a cada quien y su mano donde dijo el director. */
function mueve(dt, ms) {
  for (const d of duelo) {
    const { g, mano, brazo, capa, h, m } = d, e = 1 - Math.exp(-dt * 9), snap = d.primera || d.corte; let q = d.gx - d.giro; d.giro += snap ? q : q * e; d.primera = d.corte = false; g.anima(d.anim); g.root.position.set(d.x, d.y, d.z); g.root.rotation.set(0, d.giro, 0); if (d.giro2) { g.root.rotation.z = d.giro2; g.root.position.y += Math.sin(Math.abs(d.giro2) / 2) ** 2 * 0.9; } else if (d.gz) g.root.rotation.z = d.gz; d.gz = 0; if (!playing() || room.view.phase !== "choca") { d.vuela = false; d.giro2 = 0; } g.update(dt);
    d.sal = (d.sal ?? 0) + ((d.saluda ?? 0) - (d.sal ?? 0)) * (1 - Math.exp(-dt * 16)); d.saluda = 0; if (d.sal > 0.01) { g.root.updateMatrixWorld(true); saluda(g, d.sal, ms); }
    const r = 1 - Math.exp(-dt * (d.sig ?? 13)); d.sig = undefined; for (const key in h) h[key] += (m[key] - h[key]) * (snap && key !== "s" ? 1 : r); mano.haki = (d.hk = (d.hk ?? 0) + ((d.haki ?? 0) - (d.hk ?? 0)) * Math.min(1, dt * 26)); if (mano.haki > 0.5) mano.late(Math.sin(ms / 90) * 0.02); else mano.late(0);
    const on = h.s > 0.04 && g.root.visible; mano.root.visible = on; brazo.root.visible = on; mano.root.position.set(h.x, h.y, h.z); mano.root.rotation.set(h.rx, h.ry, h.rz); mano.root.scale.setScalar(Math.max(0.001, h.s)); mano.mueve(dt);
    if (on) { mano.root.updateMatrixWorld(true); const muneca = V(0, -0.62, 0).applyMatrix4(mano.root.matrixWorld), eje = V(0, 1, 0).applyQuaternion(mano.root.quaternion), c = d.cerca; const hombro = V().setFromMatrixPosition(g.bones[`upper${c}`].matrixWorld), parada = clamp(eje.y * 1.3 - 0.15), codo = V(muneca.x, Math.min(hombro.y - 0.1, muneca.y - 0.4 * h.s), mix(hombro.z, muneca.z, 0.8)), va = muneca.clone().lerp(codo, parada); if (!d.giro2) { apunta(g, `upper${c}`, `fore${c}`, va); apunta(g, `fore${c}`, `hand${c}`, va); } g.bones[`hand${c}`].updateWorldMatrix(true, false); const de = V().setFromMatrixPosition(g.bones[`hand${c}`].matrixWorld); brazo.mueve(de, muneca, eje, { r0: 0.1, r1: 0.1 + 0.1 * h.s, cae: 0.4, codo: d.giro2 ? null : codo, dobla: parada, onda: d.haki ? 0.02 : 0, t: ms / 1000 }); brazo.mat.color.set("#fdf6f0"); }
    if (capa.root.visible) { g.bones.chest.updateWorldMatrix(true, false); d.pecho.setFromMatrixPosition(g.bones.chest.matrixWorld); if (snap && capa.puesta) capa.pon(); capa.mueve(dt, { chest: d.pecho, giro: d.giro, escala: SIZE, viento: d.anim === "walk" ? 1.35 : 1 }); }
  }
  doffy.update(dt);
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000) * ritmo; last = ms; requestAnimationFrame(loop); if (!room || !crew || !duelo.length) return; k = suave((innerWidth / innerHeight - 0.62) / 0.85); const v = playing() ? room.view : null;
  if (!v) { espera(ms); mueve(dt, ms); }
  else if (!ended) { const t = now() - v.at; ({ intro, ronda, abre, tapa, choca })[v.phase]?.(v, t, ms); if (v.phase !== "intro") reloj(v, t); boton(); mueve(paused() ? 0.0001 : dt, ms); }
  else { const w = duelo[(room.places ?? R.places(room.view))[0].seat]; for (const d of duelo) { d.m.s = 0; if (d === w) { d.x = d.lado * PARADA(); d.y = d.z = 0; d.gx = 0; d.anim = "dance"; } } mueve(dt, ms); }
  camara(dt); letras(); mundo.mueve(paused() ? 0 : dt, ms); stage.pintar(dt);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);

/** El reloj de la prueba: `__coliseo.ritmo = 0.2` la pone en cámara lenta (0 = quieta) para revisar cada momento. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
/** En este aparato, sin internet: las mismas reglas y otra que juega sola (también engaña y a veces cambia tapada). */
function demo() {
  real = hora;
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : 0, m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [50, 25], prizes: [] }, seats: [HASH.get("a") ?? "@tu", HASH.get("b") ?? "@roy"].map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  const s = R.create(2, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, hora() + 200, { level: Number(HASH.get("d")) || 2, gana: Number(HASH.get("g")) || 2 }), send = () => { m.status = s.over ? "done" : "playing"; m.view = JSON.parse(JSON.stringify(R.view(s))); m.places = R.places(s); estado({ ...m }); };
  if (HASH.has("ya")) R.advance(s, hora()); sala = { jugada: (d) => { if (R.move(s, own, d, hora())) send(); }, ahora: hora, salir() {} }; let plan = [], key = "";
  setInterval(() => {
    const t = hora(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; }
    const id = `${s.phase}${s.round}${s.empates}`; if (id !== key) { key = id; plan = []; const D = s.until - s.at; s.players.forEach((p, i) => { if (i === own) return; const n = s.phase === "abre" ? 2 + Math.floor(Math.random() * 4) : s.phase === "tapa" && Math.random() < 0.5 ? 1 : 0; for (let q = 0; q < n; q++) plan.push({ i, at: s.at + D * (0.12 + ((q + Math.random() * 0.8) / n) * 0.8), p: Math.floor(Math.random() * 3) }); }); }
    for (const x of plan) if (!x.done && t >= x.at) { x.done = true; any = R.move(s, x.i, { p: x.p }, t) || any; } if (s.phase === "tapa" && t >= s.until) s.players.forEach((p, i) => { if (i !== own) any = R.move(s, i, { f: 1 }, t) || any; }); if (any) send();
  }, 16);
  demo.pon = (seat, p) => { plan = []; if (R.move(s, seat, { p }, hora())) send(); };
  estado(m); if (HASH.has("espera")) return; send();
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); mundo = crearMundo(stage); c.listo(stage.renderer); await document.fonts?.load?.('400 80px "Lilita One"').catch(() => {});
    doffy = c.crear({ color: COLORES[0], ropa: TRAJES.doflamingo.ropa }); doffy.cara("happy"); doffy.root.scale.setScalar(1.05); doffy.root.position.set(0, 0.14, 0.3); mundo.palco.add(doffy.root); retratos(); progress(85);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await stage.calienta(crew, [doffy, ...duelo.map((d) => d.g)], mundo.dibujos); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__coliseo = { get room() { return room; }, get duelo() { return duelo; }, stage, elige, get mundo() { return mundo; }, get toma() { return corte; }, set ritmo(r) { hora(); ritmo = r; }, get ritmo() { return ritmo; }, pon: (seat, p) => demo.pon(seat, p), t: () => room.view && now() - room.view.at };
