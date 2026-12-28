// «¡Devuélvela!»: dibujo, cámaras, los dos botones y el sonido. Las reglas (las mismas de la sala) están en devuelvela-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&d=2][&g=3][&ya=1][&bucle=1]   en este aparato, sin guardar nada, contra una que juega sola
// TODO lo que se ve sale de la hora de la sala. Tu golpe se ve al instante: el teléfono hace la MISMA cuenta que la sala (`R.devuelve`) y luego la sala confirma.
import * as THREE from "three";
import * as R from "./devuelvela-reglas.js";
import * as audio from "./devuelvela-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearBrazo, crearMano } from "../coliseo/mano.js";
import { crearMundo, LADO, MAR } from "./mundo.js";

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
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, X = V(1), Y = V(0, 1);
let mundo, crew, usopp, duelo = [], shake = 0, k = 1; // k: 0 = teléfono parado … 1 = pantalla ancha
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), m4 = new THREE.Matrix4(), a0 = V(), a1 = V(), a2 = V(), a3 = V(), eN = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
/** Apunta un hueso (el que sigue es `child`) hacia un punto del mundo. */
function apunta(g, bone, child, target) { const b = g.bones[bone], c = g.bones[child]; if (!b || !c) return; b.updateWorldMatrix(true, true); a0.setFromMatrixPosition(b.matrixWorld); a1.setFromMatrixPosition(c.matrixWorld).sub(a0).normalize(); a2.copy(target).sub(a0).normalize(); spin.setFromUnitVectors(a1, a2); b.parent.getWorldQuaternion(q0); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); b.updateMatrixWorld(true); }

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], ended = false, seenPhase = "";
/** Mi golpe a la bala que viene: { r, n, t, k, res } (`res` null = le pegué al aire). Vale hasta que la sala conteste. */
let mio = null;
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, juego = () => me() >= 0 && !MIRA && !HASH.has("solo");
/** Lo que se dibuja: lo de la sala, más mi golpe si todavía no me contesta. */
function vista() { const v = room.view; if (!mio || v.phase !== "juego" || v.round !== mio.r || v.pel.n !== mio.n || v.pel.a !== me()) return v; return mio.res ? { ...v, pel: mio.res.pel, golpe: mio.res.golpe } : { ...v, pel: { ...v.pel, fallo: mio.t } }; }

const SOLOS = ["chest", "footL", "footR"], VUELTA = ["lean", "twist", "legs", "down"];
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}·${s.avatar}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const d of duelo) scene.remove(d.g.root, d.mano.root, d.brazo.root); $("tags").replaceChildren(); duelo = []; tags = [];
  room.seats.forEach((s, i) => {
    const lado = i ? 1 : -1, color = COLORES[s.color] ?? COLORES[0], g = crew.crear({ color, ropa: TRAJES[i ? "garp_vice" : "luffy"].ropa }), own = i === me(); g.root.rotation.order = "YXZ"; scene.add(g.root);
    const mano = crearMano({ grad: stage.grad, color: "#23406f", lado: i ? -1 : 1, pulsera: Boolean(i) }), brazo = crearBrazo({ grad: stage.grad, scene }); mano.color.set(i ? "#7d1230" : "#8f3414"); scene.add(mano.root);
    const d = { i, lado, color, g, mano, brazo, cerca: i ? "L" : "R", x: lado * 9, y: 0, z: 0, gx: 0, giro: -lado * PI / 2, rx: 0, primera: true, anim: "idle", visible: true, p: { lean: 0, twist: 0, legs: 0, down: 0 }, q: { lean: 0, twist: 0, legs: 0, down: 0 }, sig: 12, f: { at: V(), dir: V(-lado), palma: V(0, -1), s: 0.55 }, fq: { at: V(), dir: V(-lado), palma: V(0, 0, -1), s: 0.55, sig: 14 }, haki: 0, rest: Object.fromEntries(SOLOS.map((n) => [n, g.bones[n].quaternion.clone()])) }; duelo.push(d);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push(t);
    const card = document.querySelectorAll("#top .lado")[i]; card.style.setProperty("--c", color); card.firstChild.replaceChildren(...foto(s)); card.lastChild.replaceWith(nombre(own ? T("TÚ", "YOU") : s.name)); card.children[1].replaceChildren();
  });
}
const foto = (s) => [s.avatar ? el("img", { src: s.avatar, alt: "" }) : s.name.replace("@", "").slice(0, 1).toUpperCase()];
function marcador(v, menos = -1) { document.querySelectorAll("#top .lado").forEach((card, i) => { const box = card.children[1], w = v.players[i].w - (menos === i ? 1 : 0); while (box.children.length < v.gana) box.append(el("i")); while (box.children.length > v.gana) box.lastChild.remove(); [...box.children].forEach((p, j) => p.classList.toggle("on", j < w)); }); mundo.barcos.forEach((b, i) => { const n = v.players[1 - i].w - (menos === 1 - i ? 1 : 0); b.golpes(n, n >= v.gana); }); }

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const key = text + small; if (key === said) return; said = key; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, cls = "", small = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.replaceChildren(text, ...(small ? [el("small", { textContent: small })] : [])); b.style.setProperty("--t", `${secs}s`); b.className = `${cls}${text.length > 17 ? " largo" : ""}`; void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const show = $("show"); let puesto = "";
/** Un letrero del show a la vez (título, ficha, VS): `key` null = lo quita. */
function letrero(key, make) { if (puesto === (key ?? "")) return; puesto = key ?? ""; for (const e of show.children) { e.classList.add("bye"); setTimeout(() => e.remove(), 260); } if (key) show.append(make()); }
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const project = (p) => { a3.copy(p).project(camera); return [((a3.x + 1) / 2) * innerWidth, ((1 - a3.y) / 2) * innerHeight]; };
function destello(alpha = 0.8, ms = 260, color = "#fff") { if (calm) alpha *= 0.3; const f = $("flash"); f.style.background = color; f.animate([{ opacity: alpha }, { opacity: 0 }], { duration: ms, easing: "ease-out" }); }
/** Un cuadro en negativo, como en el anime, y las rayas de velocidad. */
const negativo = (ms = 60) => { if (!calm) $("neg").animate([{ opacity: 1 }, { opacity: 1 }], { duration: ms }); };
const rayas = (alpha = 0.6, ms = 260) => { if (!calm) $("rayas").animate([{ opacity: alpha, transform: "scale(1.12)" }, { opacity: 0, transform: "scale(1)" }], { duration: ms, easing: "ease-out" }); };
const soloNombre = (i) => room.seats[i].name.replace(/^@/, "");
/** Tu intercambio más largo de siempre, en este teléfono. */
const RECORD = "ohara-devuelvela-record", record = () => { try { return Number(localStorage.getItem(RECORD)) || 0; } catch { return 0; } };
const TINTAS = ["#ffffff", "#ffe07a", "#ffb02e", "#ff7a2b", "#ff4a4a", "#e07bff", "#8fe0ff"]; let conto = -1;
/** El contador del intercambio, arriba en medio: crece y se prende con cada golpe. */
function cuenta(n) { if (n === conto) return; const r = $("rally"); r.children[0].textContent = n > 0 ? n : "VS"; r.children[1].textContent = n > 0 ? (n === 1 ? T("golpe", "hit") : T("golpes", "hits")) : ""; r.style.setProperty("--h", n > 0 ? TINTAS[Math.min(6, Math.floor(n / 4))] : "#ffc53a"); r.style.setProperty("--z", 1 + Math.min(0.42, Math.max(0, n) * 0.022)); r.classList.remove("pum"); if (n > 0) { void r.offsetWidth; r.classList.add("pum"); } conto = n; }

function waiting() {
  const missing = room.seats.filter((s) => !s.here), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : missing.length > 1 ? T("Faltan los dos", "Waiting for both") : T(`Falta ${soloNombre(room.seats.indexOf(missing[0]))}`, `Waiting for ${soloNombre(room.seats.indexOf(missing[0]))}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : "");
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com\u200b/juegos", "Go to oharatcg.com\u200b/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Pégale a la bala justo cuando el aro llegue a lo verde. GOLPE la manda rápido; GLOBO la manda lenta, para que el otro falle.", "Hit the ball right when the ring reaches the green. PUNCH sends it fast; LOB sends it slow to fool the other player.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], v = room.view;
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "punto" : "puntos"}`, `${p.score} ${p.score === 1 ? "point" : "points"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).map((q) => q.replaceAll(" ", "\u00a0")).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  const antes = record(), nuevo = own && !MIRA && v.larga > antes; if (nuevo) try { localStorage.setItem(RECORD, v.larga); } catch { /* sin guardar */ }
  const larga = v.larga > 1 ? el("p", { textContent: nuevo && antes ? T(`¡Tu intercambio más largo: ${v.larga} golpes!`, `Your longest rally yet: ${v.larga} hits!`) : T(`Intercambio más largo: ${v.larga} golpes`, `Longest rally: ${v.larga} hits`) + (own && !MIRA && antes > v.larga ? T(` · tu récord: ${antes}`, ` · your record: ${antes}`) : "") }) : null;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), ...(larga ? [larga] : []), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("say").hidden = $("top").hidden = $("mandos").hidden = $("big").hidden = true; said = ""; letrero(null); $("cine").classList.remove("on"); fuera(); mundo.limpia();
  const d = duelo[won.seat]; d.g.cara("happy"); audio.musica("barco"); audio.volumen(0.24); audio.efecto("gana"); for (let n = 0; n < 9; n++) setTimeout(() => cuete(d.x), n * 560);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
/** Un cuete en el cielo, detrás de quien ganó. */
const cuete = (x = 0) => { const at = V(x + (Math.random() - 0.5) * 13, 4.6 + Math.random() * 4.5, -9 - Math.random() * 4), c = CONFETI[Math.floor(Math.random() * 4)]; audio.efecto("cuete"); setTimeout(() => { brillos(at, 34, [c, "#ffffff", "#ffe58a"], { up: 3.4, spread: 6, size: 0.95, life: 1.3, grav: 3.4 }); mundo.dibujo("aro", at, { de: 0.4, a: 5, vida: 0.4, color: c, alpha: 0.7 }); }, 360); };

// ---------- Lo que manda la sala ----------
/** La bala anterior (para acabar de verla llegar al puño) y lo que falta por acomodar cuando la sala corrige. */
let previa = null, ultima = null; const err = V(), punto0 = V();
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { duelo[i].g.salto(); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return; }
  $("espera").hidden = true; if (paused() !== quieto) { quieto = paused(); $("pausa").hidden = !quieto || ended; audio.volumen(quieto ? 0.05 : 0.3); }
  const v = m.view, key = `${v.phase}${v.round}`; if (mio && (v.round !== mio.r || v.phase !== "juego" || v.pel?.n !== mio.n || now() - mio.t > 2600)) mio = null;
  if (seenPhase !== key) { seenPhase = key; hechos.clear(); phase(v); }
}
let quieto = false;
function phase(v) {
  if (v.phase === "ronda" || v.phase === "intro") { mio = null; previa = ultima = null; err.set(0, 0, 0); fuera(); marcador(v); cuenta(0); mundo.limpia(); }
  if (v.phase !== "intro") letrero(null); $("top").hidden = v.phase === "intro"; $("mandos").hidden = !juego() || !(v.phase === "ronda" || v.phase === "juego");
  audio.musica(v.phase === "juego" ? "pelea" : v.phase === "punto" ? "nada" : "barco"); audio.volumen({ intro: 0.4, ronda: 0.24, juego: 0.3, punto: 0.2 }[v.phase] ?? 0.2); if (v.phase !== "juego") audio.apura(0);
  if (v.phase === "over") { ended = true; setTimeout(podium, 200); }
}

// ---------- Los dos botones ----------
/** El dedo y la pantalla siempre van un poquito atrás: se resta lo que suele tardar ESTE teléfono (se afina solo con cada golpe, máximo 40 ms). */
const AFINA = "ohara-devuelvela-afina"; let afina = 10; try { const x = localStorage.getItem(AFINA); if (x !== null && Number.isFinite(Number(x))) afina = clamp(Number(x), -8, 40); } catch { /* sin guardar */ }
/** Lo que tarda en verse un cuadro en esta pantalla: la bala y el aro se dibujan donde van a estar cuando los veas. */
let cuadro = 16.7; const adelanto = () => clamp(cuadro * 1.2, 10, 42);
function toco(k1, e) {
  const b = $(k1 ? "golpe" : "globo"); b.classList.add("dale"); setTimeout(() => b.classList.remove("dale"), 130);
  if (!playing() || room.view.phase !== "juego" || !juego() || ended || paused() || (mio && mio.n === room.view.pel.n)) return; const v = room.view, { pel } = v; if (pel.a !== me() || pel.fallo !== null) return;
  const pc = performance.now(), hace = e?.timeStamp > pc - 200 && e.timeStamp <= pc ? pc - e.timeStamp : 0, t = Math.round(now() - hace - afina); if (t < pel.sale + R.SORDO) return;
  const res = R.devuelve(v, me(), t, k1), falta = pel.llega - t; if (!res && falta <= 0) { if (toco.tarde !== pel) { toco.tarde = pel; audio.efecto("aire"); pop(() => a1.copy(CARA(me())).setY(2.7), "sena mal", T("¡Muy tarde!", "Too late!")); } return; }
  if (res && Math.abs(falta) < 130) { afina = clamp(afina - falta * 0.07, -8, 40); try { localStorage.setItem(AFINA, afina.toFixed(1)); } catch { /* sin guardar */ } }
  mio = { r: v.round, n: pel.n, t, k: k1, res }; sala.jugada({ r: mio.r, n: mio.n, t, k: k1 }); mundo.sella(falta, !res ? "#ff5a4a" : { perfecto: "#2fe07a", bien: "#ffd23a", apenas: "#ffffff" }[res.golpe.q]); if (res) suena(res.golpe, res.pel.tipo); else audio.efecto("aire"); // el sonido sale con el toque, no con el siguiente cuadro
  if (!res) { navigator.vibrate?.([50, 40, 50]); pop(() => a1.copy(CARA(me())).setY(2.7), "sena mal", T("¡Muy pronto!", "Too soon!")); }
}
for (const [id, v] of [["globo", 0], ["golpe", 1]]) $(id).addEventListener("pointerdown", (e) => { e.preventDefault(); audio.abrir(); toco(v, e); });
// Toda la pantalla cuenta: el tercio izquierdo es GLOBO, lo demás GOLPE
$("c").addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button) return; e.preventDefault(); audio.abrir(); if (!$("mandos").hidden) toco(e.clientX > innerWidth * 0.38 ? 1 : 0, e); });
addEventListener("keydown", (e) => { const v = { Space: 1, ArrowRight: 1, KeyD: 1, KeyJ: 1, Enter: 1, ArrowLeft: 0, KeyA: 0, KeyF: 0 }[e.code]; if (v === undefined || e.repeat || $("mandos").hidden) return; e.preventDefault(); audio.abrir(); toco(v, e); });
if (matchMedia("(hover:hover) and (pointer:fine)").matches) { document.body.classList.add("teclas"); $("globo").dataset.k = "←"; $("golpe").dataset.k = "→"; }
/** Si se fue la señal un momento, la sala igual se entera (de cada bala solo cuenta el primero). */
setInterval(() => { if (mio && !DEMO && playing() && !paused()) sala.jugada({ r: mio.r, n: mio.n, t: mio.t, k: mio.k }); }, 150);

// ---------- El director ----------
const hechos = new Set();
/** Una vez, cuando `t` pasa por `at` (si se llegó tarde, ya no). */
const pasa = (key, t, at) => { if (t < at || hechos.has(key)) return false; hechos.add(key); return t - at < 450; };
/** Una toma. `sig` > 20 = corte de cámara. */
let corte = null; const toma = (id, o, sig = 5) => { corte = { id, sig, tilt: 0.06, yaw: 0, dist: 11, ...o }; };
const mejor = (ws, hs) => [mix(ws[0], ws[1], k), mix(hs[0], hs[1], k)];
function pop(at, cls, text, ms = 700) { const e = el("div", { className: cls }, text); e.at = at; $("pops").append(e); setTimeout(() => { e.style.transition = "opacity .18s"; e.style.opacity = 0; setTimeout(() => e.remove(), 200); }, ms); while ($("pops").children.length > 3) $("pops").firstChild.remove(); return e; }
const fuera = () => $("pops").replaceChildren();
/** Dónde se le pega a la bala, y su cara. */
const TOCA = (i) => a0.set((i ? 1 : -1) * (LADO - 1.78), 1.12, 0.22).clone(), CARA = (i) => a0.set((i ? 1 : -1) * (LADO - 0.62), 1.62, 0.12).clone();
const mira = (d, abre = 0.3) => { d.gx = -d.lado * (PI / 2 - abre); };

/** Por dónde va la bala `pel` a la hora `h`. Va parejo de lado a lado: lo que se ve es cuándo llega. */
const ALTO = { recta: 0.34, fuego: 0.16, remate: 0.05, haki: 0.04, floja: 0.95 }, altoDe = (tipo) => ALTO[tipo] ?? (tipo === "globo" ? mix(2.7, 2.1, k) : mix(1.5, 1.2, k));
/** Dónde le pegó de verdad: si tocó un poquito antes, el puño se estira a encontrarla. */
function contacto(g) { const p = TOCA(g.i), u = -(g.u ?? 0); if (!u) return p; if (g.de === "saque") p.lerp(mundo.boca(), u); else p.x -= (g.i ? 1 : -1) * u * 2 * (LADO - 1.78); p.y += altoDe(g.de) * 4 * u * (1 - u); return p; }
function vuela(pel, h, golpe) {
  const A = pel.de < 0 ? (pel.boca ??= mundo.boca()) : golpe?.n === pel.n ? contacto(golpe) : TOCA(pel.de), B = TOCA(pel.a), u = (h - pel.sale) / Math.max(1, pel.llega - pel.sale);
  if (u >= 1) { const e = clamp((h - pel.llega) / (room.view.phase === "intro" ? 260 : 620)); return B.lerp(CARA(pel.a), (1 - (1 - e) ** 2) * 0.78); } // no le pegó: se le va acercando a la cara
  const alto = altoDe(pel.tipo), q = clamp(u), p = A.lerp(B, q); p.y += alto * 4 * q * (1 - q); if (pel.tipo === "floja") { p.y += Math.sin(h / 45) * 0.09; p.z += Math.cos(h / 60) * 0.07; } return p;
}
/** El sonido del golpe, una sola vez (el tuyo sale al tocar). */
let sono = ""; const suena = (g, tipo) => { const id = `${room.view.round}·${g.n}·${g.i}`; if (room.view.phase === "juego" && sono === id) return; sono = id; audio.efecto(tipo === "globo" ? "globo" : tipo === "haki" ? "haki" : g.q, g.n); if (tipo === "globo") audio.efecto("silba", 0.9); };
const calorDe = (n) => clamp((n - 2) / 17), REACCION = { apenas: ["¡Apenas!", "Barely!"], bien: ["¡Bien!", "Good!"], perfecto: ["¡PERFECTO!", "PERFECT!"] }, DIBUJO = { apenas: "golpe", bien: "golpe", perfecto: "oro" };
/** Lo que pasa cuando el puño toca la bala. */
function pega(v, golpe, tipo) {
  const { i, q, n } = golpe, d = duelo[i], at = contacto(golpe), perf = q === "perfecto", hk = tipo === "haki", fuerte = hk || tipo === "remate"; at.x -= d.lado * 0.1; at.z += 0.45;
  mundo.dibujo(hk ? "haki" : DIBUJO[q], at, { de: perf ? 1.1 : 0.7, a: hk ? 4.4 : perf ? 3 : q === "bien" ? 2.1 : 1.3, vida: perf ? 0.21 : 0.17, detras: false }); if (perf) { mundo.dibujo("rayas", at, { de: 3, a: 8, vida: 0.24, detras: false }); mundo.dibujo("aro", at, { de: 0.6, a: 4.8, vida: 0.32, alpha: 0.8, color: hk ? "#ff2f55" : "#ffe58a", detras: false }); }
  brillos(at, perf ? 22 : 8, hk ? ["#ff2f55", "#b06bff", "#ffffff"] : ["#ffd23a", "#ffffff", "#ff8a2b"], { up: 3, spread: perf ? 6 : 3.4, size: 0.42, life: 0.55 }); mundo.humo(V(at.x, at.y, at.z - 0.7), perf ? 6 : 3, { size: 0.5, up: 0.5, spread: 3.2, vida: 0.36, hacia: V(d.lado * 2) });
  if (hk) for (let a = 0; a < 7; a++) { const r = a * 0.9; mundo.rayo(at.clone(), at.clone().add(V(Math.cos(r) * 2.6, Math.sin(r) * 2.2, 0.2)), { color: a % 2 ? "#ff2f55" : "#b06bff", vida: 0.26, grosor: 0.1 }); }
  suena(golpe, tipo); shake = Math.max(shake, hk ? 1.5 : fuerte ? 1.25 : perf ? 0.95 : q === "bien" ? 0.5 : 0.25); if (fuerte) negativo(hk ? 90 : 60); if (perf) { rayas(fuerte ? 0.9 : 0.55, fuerte ? 380 : 240); empuja = fuerte ? 0.1 : 0.06; }
  if (i === me() && juego()) navigator.vibrate?.(hk ? [30, 20, 70] : perf ? 40 : 18); mundo.barcos[i].sacude(perf ? 0.5 : 0.22); usopp.salto(); usopp.cara(n > 14 ? "ouch" : perf ? "stars" : "happy", 0.6);
  const texto = hk ? T("¡HAKI!", "HAKI!") : tipo === "remate" ? T("¡REMATE!", "SMASH!") : tipo === "globo" ? T("¡Globo!", "Lob!") : T(...REACCION[q]); if (room.view.phase === "juego") { pop(() => a1.set(d.x, 2.75, 0), `sena ${hk ? "haki" : fuerte ? "gano" : tipo === "globo" ? "azul" : q}`, texto, perf ? 720 : 520); cuenta(n); if (n % 10 === 0) { big(n === 10 ? T("¡10 golpes!", "10 hits!") : n === 20 ? T("¡20 golpes! ¡Qué duelo!", "20 hits! What a duel!") : T(`¡${n} golpes! ¡Son unas bestias!`, `${n} hits! Total beasts!`), 1.15, "arriba"); audio.efecto("racha"); } }
}
let empuja = 0;
/** Todo lo del intercambio: la bala, los golpes, el cielo y la mira. `h` = hora. */
function peloteo(v, h, dt, { guia = me() } = {}) {
  const { pel, golpe } = v; if (!pel) return; const id = `${v.round}·${pel.n}·${pel.de}`; if (ultima?.id !== id) { if (mundo.bala.visible) punto0.copy(mundo.bala.position); previa = ultima?.pel; previa &&= { ...previa, golpe: ultima.golpe }; ultima = { id, pel, golpe, nueva: true }; } else { if (pel.boca === undefined && ultima.pel.boca) pel.boca = ultima.pel.boca; ultima.pel = pel; ultima.golpe = golpe; }
  const llego = golpe && golpe.n === pel.n && h < golpe.at && previa && previa.n === pel.n - 1, enPuno = golpe && golpe.n === pel.n && h < pel.sale, tipo = llego ? previa.tipo : pel.tipo, meta = llego ? vuela(previa, Math.min(h, previa.llega), previa.golpe) : enPuno ? contacto(golpe) : vuela(pel, Math.max(h, pel.sale), golpe);
  if (ultima.nueva) { ultima.nueva = false; if (mundo.bala.visible && previa) err.copy(punto0).sub(meta).clampLength(0, 3); else err.set(0, 0, 0); } err.multiplyScalar(Math.exp(-dt * 16)); meta.add(err);
  const n = pel.n, cal = clamp((n - 1) / 15 + (tipo === "fuego" || tipo === "remate" ? 0.3 : 0) - (tipo === "globo" || tipo === "floja" ? 0.25 : 0)); if (enPuno && !llego) { const z = clamp((h - golpe.at) / Math.max(1, pel.sale - golpe.at)); meta.x += -duelo[golpe.i].lado * Math.sin(z * PI) * -0.12; if (golpe.q === "perfecto") { meta.x += (Math.random() - 0.5) * 0.06; meta.y += (Math.random() - 0.5) * 0.06; } }
  if (h >= pel.sale || enPuno) mundo.pinta(meta, { t: tipo, cal, aplasta: enPuno && !llego ? 1 : 0, gira: h / (tipo === "globo" ? 210 : 70) * (pel.a ? -1 : 1) });
  if (golpe && !hechos.has(`g${id}`) && h >= golpe.at) { hechos.add(`g${id}`); if (h - golpe.at < 700) pega(v, golpe, pel.tipo); }
  if (pel.tipo === "globo" && !llego && h > pel.sale && pasa(`s${id}`, h, pel.sale + (pel.llega - pel.sale) * 0.5)) audio.efecto("silba", 0.7);
  // La mira: solo para quien le toca pegarle (la suya)
  const falta = !llego && pel.a === guia && pel.fallo === null && h >= pel.sale ? pel.llega - h : null; mundo.apunta(TOCA(guia < 0 ? 0 : guia).setZ(0.75), falta, R.ventanas(v.level, n), dt);
  const c = calorDe(n); calor += (c - calor) * Math.min(1, dt * 1.6); mundo.calor(calor); audio.apura(clamp(n / 18));
  for (const d of duelo) pelea(d, v, h, tipo, llego);
}
let calor = 0;
const base = (d) => { d.x = d.lado * LADO; d.y = d.z = d.rx = 0; d.visible = true; d.anim = "idle"; mira(d, juego() ? 0.16 : 0.34); };
/** Cómo está parada cada quien y dónde trae el puño. */
function guardia(d, h = 0) { const w = -d.lado; Object.assign(d.q, { lean: 0.1, twist: 0.12, legs: 0.62, down: 0.03 + Math.sin(h / 260 + d.i * 2) * 0.012 }); d.sig = 9; d.haki = 0; d.mano.haz(0, false); Object.assign(d.fq, { s: 0.56, sig: 13 }); d.fq.at.set(d.x + w * 0.62, d.y + 0.72 + Math.sin(h / 260 + d.i * 2) * 0.03, d.z + 0.5); d.fq.dir.set(w, 0.5, 0.1).normalize(); d.fq.palma.set(w * 0.3, -0.35, -1); }
function pelea(d, v, h, tipo, llego) {
  const { pel, golpe } = v, w = -d.lado, C = golpe && golpe.i === d.i && golpe.n === pel.n ? contacto(golpe) : TOCA(d.i), garp = d.i === 1; base(d); guardia(d, h); d.g.cara("cat", 0.2);
  const suyo = golpe && golpe.i === d.i && golpe.n === pel.n, falla = pel.a === d.i && pel.fallo !== null;
  if (suyo && h < pel.sale + 460) { // ¡le pegó!
    const globo = pel.tipo === "globo", perf = golpe.q === "perfecto", s = globo ? 0.72 : perf ? 0.96 : 0.84, sale_ = pel.sale, dur = Math.max(58, golpe.at - golpe.t), a = clamp((h - golpe.t) / dur), ya = h >= golpe.at, sig = h > sale_ ? clamp((h - sale_) / 130) : 0; d.haki = pel.tipo === "haki" || (garp && perf) ? 1 : 0;
    if (h > sale_ + 240) { d.q.twist = -0.3; return; }
    if (globo) { d.mano.haz(1, false); d.fq.s = s; d.fq.dir.set(w, 0.12 + sig * 0.9, 0).normalize(); d.fq.palma.set(-w * sig, 1, 0); d.fq.at.set(C.x - w * 0.5 * s, C.y - 0.62 - (1 - a) * 0.5 + sig * 1.0, C.z); }
    else { d.fq.s = s; d.fq.dir.set(w, 0, 0); d.fq.palma.set(0, -0.25, -1); d.fq.at.set(C.x - w * (mundo.RADIO + 1.02 * s) + w * (sig * (perf ? 0.9 : 0.5)) - w * (1 - a ** 2) * 1.5, C.y - 0.02, C.z); }
    d.fq.sig = 240; Object.assign(d.q, { lean: globo ? -0.06 : 0.4, twist: globo ? -0.2 : -0.62, legs: 1.15, down: 0.09 }); d.sig = 40; d.g.cara(perf ? "happy" : golpe.q === "bien" ? "wink" : "ouch", 0.4); return;
  }
  if (falla) { // le pegó al aire
    const t = h - pel.fallo; if (t < 380) { d.fq.s = 0.8; d.fq.sig = 60; d.fq.dir.set(w, 0, 0); d.fq.palma.set(0, -0.25, -1); d.fq.at.set(C.x - w * 0.4 + w * Math.min(1, t / 90) * 0.5, C.y, C.z); Object.assign(d.q, { lean: 0.5, twist: -0.7, legs: 1.2, down: 0.1 }); d.sig = 34; } else { d.fq.at.y -= 0.25; d.fq.dir.set(w * 0.4, -1, 0).normalize(); } d.g.cara("ouch", 0.3); return;
  }
  if (pel.a === d.i && !llego) { // ya viene: echa el puño para atrás
    const f = pel.llega - h, w0 = Math.min(720, (pel.llega - pel.sale) * 0.75), c = f < 0 ? 1 : clamp(1 - f / w0) ** 0.7; if (f > w0) return; const atras = garp ? 1.05 : mix(1.9, 2.5, k), tarde = f < -R.NIVEL[v.level].bien[1];
    d.fq.s = mix(0.56, garp ? 0.86 : 0.78, c); d.fq.sig = 18; d.fq.dir.set(w, 0.12, 0.05).normalize(); d.fq.palma.set(0, -0.25, -1); d.fq.at.set(d.x + w * mix(0.62, -atras + 0.4, suave(c)), 0.95 + Math.sin(h / 28) * 0.02 * c, d.z + 0.62); d.haki = garp ? c * 0.55 : tipo === "haki" ? 0.5 * c : 0; Object.assign(d.q, { lean: -0.08 * c, twist: 0.55 * c, legs: 0.95, down: 0.07 * c }); d.sig = 14; d.g.cara(tarde ? "ouch" : "cat", 0.2);
  }
}

// ---------- Tomas ----------
/** Mientras juegas: detrás de tu hombro; quien mira, de lado siguiendo la bala. */
function tomaPelea(sig = 6, z = 0) {
  if (juego()) { const s = duelo[me()].lado, [w, h] = mejor([6.2, 9.6], [6.4, 5]); toma("hombro", { at: [s * mix(1.12, 0.75, k), mix(1.12, 1.05, k), 0], yaw: s * mix(0.95, 0.72, k), tilt: mix(0.27, 0.16, k), dist: mix(12, 12, k), w: w * (1 - z), h: h * (1 - z) }, sig); }
  else lado(sig, z);
}
/** 0 = teléfono parado (la cámara sigue la bala) · 1 = caben las dos completas (acostado, computadora y la ventana de OBS). */
const anchas = () => tramo(innerWidth / innerHeight, 0.62, 0.8);
function lado(sig = 6, z = 0, o = {}) { const bx = mundo.bala.visible ? clamp(mundo.bala.position.x, -LADO, LADO) : 0, w = mix(8.4, 11.6, anchas()); toma("lado", { at: [bx * mix(0.34, 0.04, anchas()), mix(1.2, 0.7, k), 0], yaw: 0, tilt: mix(0.09, 0.06, k), dist: 13, w: w * (1 - z), h: mix(5.2, 4.6, k) * (1 - z), ...o }, sig); }

const LEMA = [["Con los puños de goma", "With rubber fists"], ["Con el Puño del Amor", "With the Fist of Love"]];
function intro(v, t, ms, dt) {
  const { mar, usopp: us, entra, cara } = R.TOMAS; $("cine").classList.add("on"); say(""); mundo.calor((calor = 0)); mundo.apunta(TOCA(0), null, R.ventanas(1, 0), dt); let h = 0;
  for (const d of duelo) { base(d); d.visible = false; guardia(d, ms); mira(d, 0.4); }
  if (t < mar) { // El mar y los dos barcos, nariz con nariz
    const e = suave(t / 3300); mundo.pinta(null); toma("mar", { at: [0, mix(3.4, 0.6, e), 0], yaw: mix(-0.72, -0.1, e), tilt: mix(0.24, 0.05, e), dist: mix(38, 24, e), w: mix(mix(19, 13.4, e), mix(40, 25, e), k), h: mix(12, 10.5, e) }, 30); letrero(t > 420 ? "titulo" : null, () => el("div", { id: "titulo" }, el("span", { textContent: T("Garp contra Luffy", "Garp vs. Luffy") }), el("b", { textContent: T("¡Devuélvela!", "Send It Back!") }))); if (pasa("titulo", t, 420)) audio.efecto("titulo"); return;
  }
  h = t - mar; if (h < us) { // Usopp los recibe
    const z = suave(h / us), b = mundo.bote.position; letrero(null); toma("usopp", { at: [b.x - 0.1, b.y + 1.8, b.z + 0.2], yaw: mix(0.42, 0.16, z), tilt: mix(0.08, 0.03, z), dist: 8, w: mix(3.1, 6.4, k), h: mix(3.7, 3.3, k), baja: 0.1 }, 30); usopp.anima("cheer"); usopp.cara("happy", 0.3); if (pasa("us", h, 60)) { audio.efecto("hola"); usopp.salto(); big(T("¡Soy el gran Usopp!", "I'm the great Usopp!"), us / 1000 - 0.1, "abajo pie"); } return;
  }
  h -= us; if (h < entra * 2) { // Cada quien cae sobre la cabeza de su barco
    const i = h < entra ? 0 : 1, e = h - i * entra, d = duelo[i], id = `e${i}`, cae = clamp(e / 520), z = tramo(e, 520, entra), [w, a] = mejor([3.3, 6.2], [4.1, 3.6]); for (const q of duelo) q.visible = q.i <= i; usopp.anima("idle"); d.y = (1 - cae ** 2) * 6; d.rx = cae < 1 ? (1 - cae) * PI * 2 : 0; d.anim = cae < 1 ? "panic" : "idle"; d.suelta = cae < 1; mira(d, 0.72);
    if (e < 900) toma(`${id}a`, { at: [d.x, mix(2.2, 0.4, cae), 0], yaw: -d.lado * 0.5, tilt: mix(0.02, 0.07, cae), dist: 11, w: w * 1.5, h: a * 1.32 }, 30); else toma(`${id}b`, { at: [d.x - d.lado * 0.2, 1.32, 0], yaw: -d.lado * mix(0.62, 0.3, z), tilt: mix(-0.03, 0.02, z), dist: 8, w: w * mix(1.05, 0.95, z), h: a * mix(0.92, 0.84, z), baja: 0.13 }, 30);
    if (cae >= 1) { const g = tramo(e, 950, 1250) * (1 - tramo(e, 2250, 2700)); d.fq.at.set(d.x - d.lado * mix(0.62, 1.05, g), 0.72, mix(0.5, 0.75, g)); d.fq.dir.set(-d.lado * mix(1, 0.75, g), mix(0.5, 0.5, g), g * 0.45).normalize(); d.fq.palma.set(-d.lado * 0.4, -0.2, -1); d.fq.s = mix(0.56, 0.92, g); d.haki = i ? g : 0; d.q.twist = -0.35 * g; d.g.cara(e > 950 ? (i ? "happy" : "cat") : "open", 0.3); if (e > 950 && e < 2250 && i && ms > (intro.r ?? 0)) { intro.r = ms + 110; const p = d.mano.root.position.clone(), r = Math.random() * 6.28; mundo.rayo(p, p.clone().add(V(Math.cos(r) * 1.1, Math.sin(r) * 1.1, 0.2)), { color: Math.random() < 0.6 ? "#ff2f55" : "#b06bff", vida: 0.16, grosor: 0.05 }); } }
    if (pasa(`${id}c`, e, 520)) { audio.efecto("cae"); shake = 0.9; mundo.barcos[i].sacude(1); mundo.humo(V(d.x, 0.1, 0.3), 12, { size: 1, up: 0.5, spread: 3, vida: 0.7, cerca: 0.5 }); } if (pasa(`${id}p`, e, 960)) { audio.efecto(i ? "haki" : "bien", 4); shake = 0.6; }
    letrero(e > 900 && e < entra - 160 ? id : null, () => { const f = el("div", { className: `ficha${i ? " d" : ""}` }, el("div", { className: "foto" }, ...foto(room.seats[i])), el("div", {}, el("small", { textContent: `${i ? "Garp" : "Luffy"} · ${T(...LEMA[i])}` }), nombre(room.seats[i].name))); f.style.setProperty("--c", d.color); audio.efecto("ficha"); return f; }); return;
  }
  h -= entra * 2; for (const d of duelo) d.visible = true;
  if (h < cara) { // Frente a frente
    const z = suave(h / cara); toma("cara", { at: [0, 1.1, 0], yaw: mix(-0.3, -0.04, z), tilt: 0.05, dist: 14, w: mix(11.4, 12.6, k) * mix(1.06, 0.94, z), h: mix(5.6, 5, k) }, 30); for (const d of duelo) { mira(d, 0.3); d.g.cara("cat", 0.3); }
    letrero(h > 350 && h < cara - 200 ? "vs" : null, () => { const f = el("div", { id: "vs" }, ...[0, 1].map((i) => { const q = el("div", { className: "n" }, nombre(room.seats[i].name)); q.style.setProperty("--c", duelo[i].color); return q; })); f.insertBefore(el("div", { className: "v", textContent: "VS" }), f.lastChild); return f; }); if (pasa("vs", h, 350)) { audio.efecto("vs"); destello(0.6, 260); shake = 0.8; for (const b of mundo.barcos) b.sacude(0.6); }
    if (h > 300 && ms > (intro.r ?? 0)) { intro.r = ms + (calm ? 260 : 80); const m = V((Math.random() - 0.5) * 0.6, 1.2 + (Math.random() - 0.5) * 0.7, 0.3), c = Math.random() < 0.6 ? "#ff2f55" : "#b06bff"; for (const s of [-1, 1]) mundo.rayo(V(s * (LADO - 0.9), 1.3, 0.3), m, { color: c, grosor: 0.06, vida: 0.2 }); } return;
  }
  h -= cara; letrero(null); muestra(h, dt); // Una jugada de muestra, hecha con el juego de verdad
}
/** La jugada de muestra: saque → Luffy perfecto → Garp bien → Luffy GLOBO → Garp le pega antes de tiempo. */
const M = [{ n: 0, de: -1, a: 0, tipo: "saque", sale: 60, llega: 1560 }, { n: 1, de: 0, a: 1, tipo: "fuego", sale: 1680, llega: 2620, q: "perfecto" }, { n: 2, de: 1, a: 0, tipo: "recta", sale: 2705, llega: 3750, q: "bien" }, { n: 3, de: 0, a: 1, tipo: "globo", sale: 3870, llega: 5650, q: "perfecto" }];
function muestra(h, dt) {
  const j = h < 1560 ? 0 : h < 2620 ? 1 : h < 3750 ? 2 : 3, p = M[j], pel = { ...p, fallo: j === 3 && h > 4720 ? 4720 : null }, golpe = j ? { i: p.de, q: p.q, k: p.tipo === "globo" ? 0 : 1, t: M[j - 1].llega - 40, at: M[j - 1].llega, n: j } : null, v = { round: 0, level: 1, pel, golpe, players: room.view.players };
  if (pasa("sq", h, 60)) { mundo.dispara(); audio.efecto("canon"); usopp.salto(); } if (h > 5720) { const d = duelo[1], u = h - 5720; peloteo({ ...v, pel: { ...pel, llega: 5650 } }, 5720, dt, { guia: -1 }); d.g.cara("ouch", 0.5); d.anim = "sit"; d.y = -0.12; d.q.legs = 0; d.fq.at.set(d.x - 0.5, 0.3, 0.7); mundo.pinta(V(LADO - 0.7 - u * 0.0035, 2.2 + Math.sin(Math.min(1, u / 560) * PI) * 1.1 - u * 0.004, 0.4), { t: "floja" }); if (pasa("bonk", h, 5720)) { audio.efecto("apenas"); shake = 0.5; mundo.dibujo("golpe", V(LADO - 0.6, 2.1, 0.8), { de: 0.6, a: 2, vida: 0.24, detras: false }); for (let i = 0; i < 5; i++) { const a = (i / 5) * PI + 0.3; mundo.dibujo("estrellita", V(LADO, 2.4, 0.5), { de: 0.4, a: 0.2, vida: 0.7, gira: 5, v: V(Math.cos(a) * 2.6, Math.sin(a) * 2.6, 0.4), cae: 6, detras: false }); } } }
  else peloteo(v, h, dt, { guia: 0 });
  if (pasa("m1", h, 80)) big(T("¡Pégale cuando el aro llegue a lo verde!", "Hit it when the ring reaches the green!"), 3.5, "abajo largo"); if (pasa("m2", h, 3800)) big(T("El GLOBO va lento: ¡no caigas!", "The LOB is slow: don't fall for it!"), 2.4, "abajo largo"); const cerca = tramo(h, 200, 1300) * (1 - tramo(h, 1700, 2300)); lado(h < 60 ? 40 : 5, 0, { at: [mix(0, -LADO * 0.45, cerca), 1.35, 0], w: mix(mix(8.6, 12, anchas()), 6, cerca * (1 - k)) });
}

function ronda(v, t, ms, dt) {
  $("cine").classList.remove("on"); say(""); tomaPelea(t < 60 ? 40 : 5); if (pasa("limpia", t, 0)) { destello(1, 380, "#0a2440"); mundo.limpia(); for (const d of duelo) { d.primera = true; d.g.cara("open"); } } mundo.apunta(TOCA(0), null, R.ventanas(v.level, 0), dt);
  calor *= Math.exp(-dt * 2.4); mundo.calor(calor); for (const d of duelo) { base(d); guardia(d, ms); } usopp.anima("idle");
  const punto = v.players.some((p) => p.w === v.gana - 1), todos = v.gana > 1 && v.players.every((p) => p.w === v.gana - 1);
  if (pasa("r", t, 180)) { audio.efecto("ronda"); big(todos ? T("¡Ronda final!", "Final round!") : T(`Ronda ${v.round}`, `Round ${v.round}`), 1.9, "arriba", punto && v.gana > 1 && !todos ? T("Punto de partido", "Match point") : v.round === 1 ? (v.gana > 1 ? T(`Gana quien llegue a ${v.gana}`, `First to ${v.gana} wins`) : T("Un solo punto decide", "A single point decides it")) : ""); }
}
function rally(v, t, ms, dt) {
  $("cine").classList.remove("on"); const h = now() + adelanto(), w = vista(), viene = juego() && w.pel.a === me() && w.pel.fallo === null; tomaPelea(6); if (pasa("sq", t, 0)) { mundo.dispara(); audio.efecto("canon"); usopp.salto(); usopp.cara("happy", 0.8); }
  $("mandos").classList.toggle("va", viene && h > w.pel.sale); peloteo(w, h, dt); if (w.pel.n > 12) usopp.anima("panic");
}

function punto(v, t, ms, dt) {
  const { won, como, tipo, n, fin } = v.vs, W = duelo[won], L = duelo[1 - won], l = L.lado, PUM = 230, u = t - PUM, h = now(); $("cine").classList.remove("on"); $("mandos").classList.remove("va"); mundo.apunta(TOCA(0), null, R.ventanas(v.level, 0), dt); usopp.anima(u > 0 ? "cheer" : "panic");
  for (const d of duelo) { base(d); guardia(d, ms); } if (pasa("ini", t, 0)) { fuera(); $("big").hidden = true; marcador(v, won); audio.efecto("lento"); cuenta(n); punto0.copy(mundo.bala.visible ? mundo.bala.position : CARA(L.i)); }
  if (t < PUM) { const e = t / PUM; mundo.pinta(punto0.clone().lerp(CARA(L.i), sale(e)), { t: tipo, cal: clamp((n - 1) / 15), aplasta: e * 0.8 }); L.g.cara("ouch", 0.4); L.q.lean = -0.25; tomaPelea(12, 0.06 * e); return; }
  if (pasa("pum", u, 0)) { const at = CARA(L.i); mundo.pinta(null); mundo.limpia(); at.z += 0.4; mundo.explota(at, 1.05); audio.efecto("boom"); destello(0.9, 200); negativo(70); rayas(0.9, 420); shake = 2; navigator.vibrate?.(L.i === me() ? [80, 30, 160] : 40); mundo.barcos[L.i].sacude(1.3); marcador(v); gana(won); if (fin) audio.efecto("vuela"); }
  W.g.cara(u < 500 ? "cat" : "happy", 0.3); if (u > 900) { W.anim = "cheer"; W.suelta = true; W.gx = -W.lado * 0.25; } L.suelta = true; L.g.cara(u > 1500 ? "cry" : "ouch", 0.3);
  if (!fin) { // rueda por la cubierta, se queda viendo estrellitas y regresa de un brinco
    const q = clamp(u / 780), lejos = l * (LADO + 3.3), piso = -1.55; if (u < 2750) { L.x = mix(l * LADO, lejos, sale(q * 1.1)); L.y = Math.sin(q * PI) * 1.9 + mix(0, piso, q ** 2); L.rx = q < 1 ? -q * PI * 4 : 0; L.anim = q < 1 ? "panic" : "sit"; L.gx = -l * 0.7; } else { const z = clamp((u - 2750) / 520); L.x = mix(lejos, l * LADO, z); L.y = mix(piso, 0, z) + Math.sin(z * PI) * 1.7; L.anim = "idle"; L.g.cara("cat", 0.3); if (pasa("sube", u, 2750)) audio.efecto("salta"); }
    if (pasa("cae", u, 780)) { audio.efecto("cae"); shake = Math.max(shake, 0.6); mundo.humo(V(lejos, piso + 0.1, 0.4), 8, { size: 0.9, spread: 2, vida: 0.6 }); } if (u > 0 && u < 2600 && ms > (punto.h ?? 0)) { punto.h = ms + 90; mundo.dibujo("hollin", V(L.x, L.y + 1.9, 0.1), { de: 0.35, a: 1.1, vida: 0.9, v: V(0, 1.4, 0), alpha: 0.8 }); if (u > 850) { const a = ms / 260; mundo.dibujo("estrellita", V(L.x + Math.cos(a) * 0.75, L.y + 2.35, Math.sin(a) * 0.5 + 0.2), { de: 0.34, a: 0.3, vida: 0.16, giro: a }); } }
    { const z = tramo(u, 60, 700) * (1 - tramo(u, 2900, 3700)); lado(u < 500 ? 8 : 4, 0, { at: [mix(l * LADO * 0.55 * (1 - k * 0.6), l * mix(5.9, 2.1, k), z), mix(1.1, 0.7, k), 0], w: mix(mix(8.4, 11.6, anchas()), mix(7.6, 15.6, anchas()), z) }); } if (pasa("dice", u, 950)) dice(v);
    return;
  }
  // El último: sale volando hasta perderse en el cielo… y una estrellita
  const q = clamp(u / 1250); L.x = l * mix(LADO, 15, q); L.y = mix(0, 15, sale(q)); L.z = -mix(0, 30, q); L.rx = -q * PI * 7; L.anim = "panic"; if (q >= 1) L.visible = false; if (u < 1250 && ms > (punto.h ?? 0)) { punto.h = ms + 40; mundo.dibujo("humo", V(L.x, L.y + 1, L.z), { de: 0.7, a: 2.2, vida: 0.9 }); }
  if (pasa("brilla", u, 1290)) { audio.efecto("brilla"); mundo.dibujo("brillo", V(l * 15, 15.5, -30), { de: 0.5, a: 9, vida: 0.75, giro: 0, gira: 2, detras: false }); mundo.dibujo("aro", V(l * 15, 15.5, -30), { de: 0.5, a: 8, vida: 0.5, detras: false }); }
  if (u < 1950) toma("adios", { at: [l * mix(LADO, 9, tramo(u, 100, 1100)), mix(1.4, 8.4, tramo(u, 100, 1150)), mix(0, -14, tramo(u, 100, 1150))], yaw: -l * mix(0.1, 0.22, q), tilt: mix(0.05, -0.1, q), dist: mix(13, 27, tramo(u, 100, 1150)), w: mix(8, 14, k) * mix(1, 1.8, q), h: mix(6, 5, k) * mix(1, 2.2, q) }, u < 40 ? 40 : 7);
  else { const z = tramo(u, 1950, 5400), [w, a] = mejor([3.5, 7], [4.4, 3.7]); W.gx = W.lado * mix(0.2, -0.1, z); W.anim = u > 3300 ? "dance" : "cheer"; toma("gana", { at: [W.x, 1.4, 0], yaw: mix(W.lado * 0.32, W.lado * -0.1, z), tilt: 0.02, dist: 9, w, h: a, baja: mix(0.08, 0.14, k) }, 30); }
  calor *= Math.exp(-dt * 0.8); mundo.calor(calor); if (pasa("fin", u, 2000)) { big(me() === won ? T("¡Ganaste!", "You win!") : T(`¡Gana ${soloNombre(won)}!`, `${soloNombre(won)} wins!`), 4, "abajo fin", lema(v)); audio.efecto("punto"); audio.musica("barco"); } for (let i = 0; i < 9; i++) if (pasa(`q${i}`, u, 2100 + i * 560)) cuete(W.x);
}
const gana = (won) => document.querySelectorAll("#top .lado").forEach((c, i) => { c.classList.remove("gana"); void c.offsetWidth; c.classList.toggle("gana", i === won); });
const lema = ({ vs: { como, tipo, n } }) => [como === "pronto" ? (tipo === "globo" ? T("¡Cayó en el globo!", "Fooled by the lob!") : T("Le pegó antes de tiempo", "Swung too early")) : T("No alcanzó a pegarle", "Didn't hit it in time"), n > 5 ? T(`${n} golpes seguidos`, `${n}-hit rally`) : ""].filter(Boolean).join(" · ");
function dice(v) { const { won } = v.vs, mal = me() >= 0 && me() !== won; big(me() === won ? T("¡Punto tuyo!", "Your point!") : T(`¡Punto de ${soloNombre(won)}!`, `${soloNombre(won)} scores!`), 2.7, mal ? "abajo mal" : "abajo", lema(v)); audio.efecto(mal ? "pierde" : "punto"); }
function espera(ms, dt) { // Antes de empezar: los dos barcos, y quien ya llegó
  $("cine").classList.remove("on"); mundo.apunta(TOCA(0), null, R.ventanas(1, 0), dt); mundo.calor((calor = 0)); usopp.anima(ms % 9000 < 2200 ? "cheer" : "idle"); lado(5, 0, { w: mix(11.2, 12.6, k), h: mix(6, 5, k) }); for (const d of duelo) { base(d); guardia(d, ms); mira(d, 0.5); d.visible = room.seats[d.i].here; }
}

// ---------- Cada cuadro ----------
let view = null, last = performance.now(), idToma = "";
function camara(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), top = shown($("top")), mandos = shown($("mandos")), cine = $("cine").classList.contains("on"), c = corte; if (!c) return;
  const free = { top: ended ? 16 : cine ? H * 0.05 : top ? top.bottom + (wide ? 4 : 26) : 60, bottom: pnl && !wide ? H - pnl.top + 6 : cine ? H * 0.06 + (c.baja ?? 0) * H : mandos && !wide ? mandos.height + 26 : (wide ? 34 : 70) + (c.baja ?? 0) * H, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  if (ended) { const w = duelo[(room.places ?? R.places(room.view))[0].seat]; Object.assign(c, { id: "podio", at: [w.x, 1.35, w.z], yaw: 0, tilt: 0.05, dist: 9, w: 3.6, h: 3.7, sig: 4 }); }
  const [x, y, z] = c.at, goal = { x, y, z, w: c.w, h: c.h, yaw: c.yaw, tilt: c.tilt, dist: c.dist, ...free }, nueva = idToma !== c.id, cut = !view || (nueva && (c.sig > 20 || idToma !== "podio")); idToma = c.id;
  if (cut) view = goal; else { const e = 1 - Math.exp(-(calm ? 40 : c.sig > 20 ? 60 : c.sig) * dt); for (const key in goal) view[key] += (goal[key] - view[key]) * e; }
  shake = Math.max(0, shake - dt * 2.8); empuja = Math.max(0, empuja - dt * 0.4); const q = calm ? 0 : Math.min(1.7, shake) ** 2 * 0.085, z1 = calm ? 1 : 1 - empuja, ms = performance.now(), at = V(view.x, view.y, view.z), D = view.dist; stage.encuadre({ at, width: view.w * z1, height: view.h * z1, dist: D }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * D, Math.max(MAR + 0.7, at.y + Math.sin(view.tilt) * D + Math.sin(ms / 17) * q), at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * D); at.x += Math.sin(ms / 13) * q; camera.lookAt(at); camera.updateMatrixWorld(); mundo.despeja();
}
function letras() {
  const cine = $("cine").classList.contains("on"), son = $("mute").getBoundingClientRect(), abajo = $("mandos").hidden ? innerHeight : $("mandos").getBoundingClientRect().top - 2, arriba = $("top").hidden ? 0 : $("top").getBoundingClientRect().bottom + 4;
  tags.forEach((g, i) => { const d = duelo[i]; g.hidden = !d.visible || (idToma === "hombro" && i !== me()) || (cine && Boolean(puesto)) || idToma === "usopp" || /^e\da/.test(idToma) || d.rx !== 0; if (g.hidden) return; const [x, y] = project(a1.set(d.x + Math.sin(view.yaw) * 0.6, d.y - 0.06, d.z + Math.cos(view.yaw) * 0.6)); if (!ended && (x < -30 || x > innerWidth + 30)) { g.hidden = true; return; } if (ended) { const p = enPodio(g, x, y + 4); if (p) g.style.setProperty("--at", `translate(${p[0]}px,${p[1]}px) translateX(-50%)`); return; } const w = g.offsetWidth / 2 + 5, yy = Math.min(y + 4, abajo - g.offsetHeight - 6), min = son.left < innerWidth / 2 && yy + g.offsetHeight > son.top && yy < son.bottom ? son.right + 1 + w : w; g.style.setProperty("--at", `translate(${clamp(x, min, innerWidth - w)}px,${yy}px) translateX(-50%)`); });
  for (const e of $("pops").children) { const [x, y] = project(e.at()), w = e.offsetWidth / 2 + 4; e.style.setProperty("--x", `${clamp(x, w, innerWidth - w)}px`); e.style.setProperty("--y", `${Math.max(arriba, y - e.offsetHeight)}px`); }
}
/** Pone a cada quien y su puño donde dijo el director. */
function mueve(dt, ms) {
  for (const d of duelo) {
    const { g, p, q, f, fq, mano, brazo } = d, snap = d.primera, e = 1 - Math.exp(-dt * d.sig); d.giro += (d.gx - d.giro) * (snap ? 1 : 1 - Math.exp(-dt * 12)); for (const n of VUELTA) p[n] += (q[n] - p[n]) * (snap ? 1 : e);
    const on = d.visible !== false, legs = d.anim === "idle" ? p.legs : 0, baja = d.anim === "idle" ? p.down + (1 - Math.cos(legs / 2)) * 0.42 : 0, lean = d.anim === "idle" ? p.lean : 0; g.root.visible = on; g.anima(d.anim); g.root.position.set(d.x, d.y - baja, d.z); g.root.rotation.set(d.rx + lean * 0.4, d.giro, 0); if (d.rx) { g.root.position.y += (1 - Math.cos(d.rx)) * 0.9; g.root.position.x += Math.sin(d.rx) * Math.sin(d.giro) * -0.9; }
    for (const n of SOLOS) g.bones[n].quaternion.copy(d.rest[n]); g.update(dt); for (const n of SOLOS) d.rest[n].copy(g.bones[n].quaternion);
    if (d.anim === "idle") { const s = d.lado; turn(g, "thighL", X, -s * -legs / 2); turn(g, "thighR", X, s * -legs / 2); turn(g, "footL", X, -s * legs / 2); turn(g, "footR", X, s * legs / 2); turn(g, "spine", X, lean * 0.6); turn(g, "chest", X, lean * 0.4); turn(g, "chest", Y, p.twist * s); turn(g, "head", Y, -p.twist * s); turn(g, "head", X, -lean * 0.85); } g.root.updateMatrixWorld(true);
    // El puño grande y el brazo de goma que lo une con su hombro
    const r = snap ? 1 : 1 - Math.exp(-dt * fq.sig); f.at.lerp(fq.at, r); f.dir.lerp(fq.dir, r).normalize(); f.palma.lerp(fq.palma, r); f.s += (fq.s - f.s) * r; d.hk = (d.hk ?? 0) + (d.haki - (d.hk ?? 0)) * Math.min(1, dt * 22); mano.haki = d.hk; const ver = on && !d.suelta; mano.root.visible = brazo.root.visible = ver; d.suelta = false; d.primera = false; if (!ver) { d.primera = true; continue; }
    mano.root.position.copy(f.at); a1.copy(f.palma).addScaledVector(f.dir, -f.palma.dot(f.dir)).normalize(); eN.crossVectors(f.dir, a1); mano.root.quaternion.setFromRotationMatrix(m4.makeBasis(eN, f.dir, a1)); mano.root.scale.setScalar(f.s); mano.mueve(dt); mano.root.updateMatrixWorld(true);
    const muneca = V(0, d.i ? -0.6 : -0.3, 0).applyMatrix4(mano.root.matrixWorld), c = d.cerca; apunta(g, `upper${c}`, `fore${c}`, muneca); apunta(g, `fore${c}`, `hand${c}`, muneca); g.bones[`hand${c}`].updateWorldMatrix(true, false); const de = V().setFromMatrixPosition(g.bones[`hand${c}`].matrixWorld), lejos = de.distanceTo(muneca); brazo.mueve(de, muneca, f.dir, { r0: 0.1, r1: 0.1 + 0.17 * f.s, cae: 0.12, onda: !d.i && lejos > 1.2 ? 0.03 : 0, t: ms / 1000 });
  }
  usopp.update(dt);
}
function loop(ms) {
  { const d = ms - last; if (d > 4 && d < 60) cuadro += (d - cuadro) * 0.05; }
  const dt = Math.min(0.05, (ms - last) / 1000) * ritmo; last = ms; requestAnimationFrame(loop); if (!room || !crew || !duelo.length) return; k = suave((innerWidth / innerHeight - 0.62) / 0.85); const v = playing() ? room.view : null, dp = paused() ? 0.0001 : dt;
  if (!v) espera(ms, dt); else if (!ended) ({ intro, ronda, juego: rally, punto })[v.phase]?.(v, now() - v.at, ms, dp); else { const w = duelo[(room.places ?? R.places(room.view))[0].seat]; for (const d of duelo) { base(d); guardia(d, ms); d.visible = d === w; } w.gx = 0; w.anim = "dance"; w.suelta = true; mundo.apunta(TOCA(0), null, R.ventanas(1, 0), dt); calor *= Math.exp(-dt); mundo.calor(calor); }
  mueve(dp, ms); camara(dt); letras(); mundo.mueve(dp, ms); stage.pintar(dp);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que truena se dibuja una vez mientras carga: así el primer golpe no se traba. */
function calienta() {
  crew.listo(stage.renderer); /* las caras ya pintadas (barba, cicatriz): si no, la primera vez que alguien hace un gesto se traba */
  stage.encuadre({ at: V(0, 1.3, 0), width: 12, height: 6, dist: 14 }, { top: 0, bottom: 0, left: 0, right: 0 }); for (const d of duelo) { base(d); guardia(d); } mundo.explota(V(0, 1, 0), 0.6); for (const n of ["golpe", "oro", "haki", "llama", "gota", "estrellita", "brillo", "sudor"]) mundo.dibujo(n, V(0, 1, 0), { vida: 0.05 }); mundo.rayo(V(-1, 1, 0), V(1, 1, 0), { vida: 0.05 });
  for (const t of ["recta", "fuego", "haki"]) { mundo.pinta(V(0, 1, 0), { t, cal: 0.5 }); mundo.apunta(V(0, 1, 0), 200, R.ventanas(2, 1), 0.1); mueve(0.016, 0); mundo.mueve(0.016, 0); stage.pintar(0.016); } mundo.prepara([usopp.root, ...duelo.map((d) => d.g.root)]); /* la ropa escondida de cada quien no se sube */ for (let i = 0; i < 60; i++) mundo.mueve(0.05, 0); mundo.limpia(); for (const d of duelo) d.primera = true;
}

/** El reloj de la prueba: `__devuelvela.ritmo = 0.2` la pone en cámara lenta (0 = quieta) para revisar cada momento. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
/** En este aparato, sin internet: las mismas reglas y otra que juega sola (también se adelanta y cae con los globos). `lag` = como con internet. */
function demo() {
  real = hora; const own = HASH.has("ver") || HASH.has("bucle") ? -1 : HASH.get("yo") === "2" ? 1 : 0, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [50, 25], prizes: [] }, seats: [HASH.get("a") ?? "@tu", HASH.get("b") ?? "@roy"].map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  const s = R.create(2, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, hora() + 200, { level, gana: Number(HASH.get("g")) || 3 }), tarda = (f) => (lag ? setTimeout(f, lag) : f()), send = () => { const q = { ...m, status: s.over ? "done" : "playing", view: JSON.parse(JSON.stringify(R.view(s))), places: R.places(s) }; tarda(() => estado(q)); };
  if (HASH.has("ya")) R.advance(s, hora()); sala = { jugada: (d) => tarda(() => { if (R.move(s, own, d, hora())) send(); }), ahora: hora, salir() {} }; let plan = null; const azar = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5, SD = [66, 56, 45, 36][level - 1];
  setInterval(() => {
    const t = hora(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } const { pel } = s;
    if (s.phase === "juego" && pel.fallo === null && (pel.a !== own || HASH.has("solo"))) { const id = `${s.round}·${pel.n}`; if (plan?.id !== id) { const cae = pel.tipo === "globo" && Math.random() < 0.13; plan = { id, at: cae ? pel.sale + (pel.llega - pel.sale) * 0.62 : pel.llega + azar() * SD * (pel.tipo === "remate" || pel.tipo === "haki" ? 1.5 : 1), k: pel.n > 1 && Math.random() < 0.17 ? 0 : 1 }; } if (!plan.done && t >= plan.at) { plan.done = true; any = R.move(s, pel.a, { r: s.round, n: pel.n, t: plan.at, k: plan.k }, t) || any; } }
    if (any) send();
  }, 12);
  demo.s = s; demo.send = send; demo.fase = (f) => { const t = hora(); while (s.phase !== f) R.advance(s, t); send(); };
  /** Pone el intercambio en el golpe `n` con una bala de `tipo` hacia `a`. */
  demo.pon = (n, tipo = "recta", a = 0) => { const t = hora(); if (s.phase !== "juego") { while (s.phase !== "juego") R.advance(s, t); } s.at = t; s.golpe = { i: 1 - a, q: "perfecto", k: 1, t, at: t, n }; s.pel = { n, de: 1 - a, a, tipo, sale: t + 120, llega: t + 120 + R.vuelo(level, n, tipo), fallo: null }; send(); };
  demo.punto = (won, fin = false, como = "tarde", tipo = "recta", n = 9) => { const t = hora(); Object.assign(s, { phase: "punto", at: t, until: t + (fin ? R.FINAL : R.PUNTO) }); s.round ||= 1; s.players[won].w = fin ? s.gana : 1; s.vs = { won, como, tipo, n, fin }; send(); };
  estado(m); if (HASH.has("espera")) return; send();
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); mundo = crearMundo(stage); c.listo(stage.renderer); await document.fonts?.load?.('400 80px "Lilita One"').catch(() => {});
    usopp = c.crear({ color: "#c79a58", ropa: TRAJES.usopp.ropa }); usopp.root.position.set(-0.42, 0.44, 0.1); mundo.bote.add(usopp.root); await usopp.lista; progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all(duelo.map((d) => d.g.lista)), new Promise((f) => setTimeout(f, 6000))]); calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__devuelvela = { get room() { return room; }, get duelo() { return duelo; }, stage, toco, get mundo() { return mundo; }, get toma() { return corte; }, get usopp() { return usopp; }, set ritmo(r) { hora(); ritmo = r; }, get ritmo() { return ritmo; }, demo, get mio() { return mio; }, vista: () => vista(), hora, t: () => room.view && now() - room.view.at };
