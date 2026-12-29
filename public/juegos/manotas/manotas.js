// «Las manotas de Robin»: dibujo, cámara, los dos botones y el sonido. Las reglas (las mismas de la sala) están en manotas-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&g=2][&ya=1][&lag=120]   en este aparato, sin guardar nada, contra una que juega sola
// TODO lo que se ve sale de la hora de la sala: `est(h)` hace la MISMA cuenta que ella con lo que ya sabe más lo que tú acabas de tocar. Por eso tu brinco se ve
// al instante, y si a la sala le llegó algo distinto, se corrige solo.
import * as THREE from "three";
import * as R from "./manotas-reglas.js";
import * as audio from "./manotas-audio.js";
import { crearBot } from "./manotas-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { BRINCO, crearMundo, LADO, PILAR, PISO, TRONO } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
// En español siempre (dueño 2026-12-27), aunque el teléfono esté en inglés; solo cambia a quien ESCOGIÓ inglés en el menú de Ohara.
const EN = !OBS && /(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#ff8fc4", "#b684f0", "#ffd23a", "#7fb0ff", "#ffffff"], PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, tramo = (t, a, b) => suave((t - a) / (b - a)), mix = (a, b, k) => a + (b - a) * k, sale = (x) => 1 - (1 - clamp(x)) ** 3;
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, X = V(1), Y = V(0, 1);
let mundo, crew, robin, spandam, duelo = [], shake = 0, k = 1; // k: 0 = teléfono parado … 1 = pantalla ancha
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a0 = V(), a1 = V(), a2 = V(), a3 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
/** Apunta un hueso (el que sigue es `child`) hacia un punto del mundo; `f` = qué tanto. */
function apunta(g, bone, child, target, f = 1) { const b = g.bones[bone], c = g.bones[child]; if (!b || !c || f <= 0) return; b.updateWorldMatrix(true, true); a0.setFromMatrixPosition(b.matrixWorld); a1.setFromMatrixPosition(c.matrixWorld).sub(a0).normalize(); a2.copy(target).sub(a0).normalize().lerp(a1, 1 - f).normalize(); spin.setFromUnitVectors(a1, a2); b.parent.getWorldQuaternion(q0); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); b.updateMatrixWorld(true); }

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], ended = false, seenPhase = "", quieto = false;
/** Lo que toqué y la sala todavía no apunta: [{ n, a, t }]. */
let mios = [], num = 0;
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, juego = () => me() >= 0 && !MIRA && !HASH.has("solo");
/** Cómo va la ronda a la hora `h`: lo cerrado por la sala + lo que ya llegó + lo mío que va en camino. */
function est(h) { const v = room.view; if (!v.base) return null; const q = mios.length ? [...v.q, ...mios.map((m) => ({ ...m, i: me(), t: Math.max(m.t, v.base.t + 1) }))].sort((a, b) => a.t - b.t) : v.q; return R.cuenta(v.base, q, h); }

const SOLOS = ["chest", "footL", "footR"], QUIEN = [["franky", "Franky"], ["lucci", "Rob Lucci"]];
function persona(lado, g) { scene.add(g.root); g.root.rotation.order = "YXZ"; const marca = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ map: mundo.dibujos.marca, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); marca.position.set(lado * 0.31, 1.52, 0.6); marca.rotation.set(-0.05, lado * 0.42, lado * 0.25); marca.visible = false; g.root.add(marca); return { lado, g, marca, x: lado * LADO, y: PISO, z: 0, gx: 0, giro: 0, rx: 0, vuelta: 0, rz: 0, squash: 0, sq: 0, anim: "idle", visible: true, legs: 0, brazos: 0, pl: 0, pb: 0, ye: 0, rest: Object.fromEntries(SOLOS.map((n) => [n, g.bones[n].quaternion.clone()])) }; }
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}·${s.avatar}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const d of duelo) scene.remove(d.g.root); $("tags").replaceChildren(); duelo = []; tags = [];
  room.seats.forEach((s, i) => {
    const color = COLORES[s.color] ?? COLORES[0], own = i === me(), d = { ...persona(i ? 1 : -1, crew.crear({ color, ropa: TRAJES[QUIEN[i][0]].ropa })), i, color }; duelo.push(d); mundo.pinta(i, own ? "#ffffff" : color);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push(t);
    const card = document.querySelectorAll("#top .lado")[i]; card.style.setProperty("--c", color); card.querySelector(".foto").replaceChildren(...foto(s)); card.lastElementChild.replaceWith(nombre(own ? T("TÚ", "YOU") : s.name)); card.querySelector(".pts").replaceChildren();
    card.querySelector(".vida").innerHTML = Array.from({ length: R.GOLPES }, () => `<svg viewBox="0 0 40 40"><g stroke="#10182a" stroke-width="2.4">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="20" cy="10.500" rx="6.800" ry="8.800" fill="${i ? "#b684f0" : "#ff8fc4"}" transform="rotate(${a} 20 20)"/>`).join("")}<circle cx="20" cy="20" r="5.500" fill="#ffd23a"/></g></svg>`).join("");
  });
}
const foto = (s) => [s.avatar ? el("img", { src: s.avatar, alt: "" }) : s.name.replace("@", "").slice(0, 1).toUpperCase()], cartas = () => document.querySelectorAll("#top .lado");
function marcador(v, menos = -1) { cartas().forEach((card, i) => { const box = card.querySelector(".pts"), w = v.players[i].w - (menos === i ? 1 : 0); while (box.children.length < v.gana) box.append(el("i")); while (box.children.length > v.gana) box.lastChild.remove(); [...box.children].forEach((p, j) => p.classList.toggle("on", j < w)); }); }
/** Las flores que le quedan a cada quien (cada manotazo tumba una). */
let puestas = [-1, -1]; function vidas(g) { cartas().forEach((card, i) => { if (puestas[i] === g[i]) return; const box = card.querySelector(".vida"), antes = puestas[i]; puestas[i] = g[i]; box.classList.toggle("ojo", g[i] === R.GOLPES - 1); [...box.children].forEach((f, j) => { const no = j >= R.GOLPES - g[i]; f.classList.toggle("no", no); f.classList.toggle("va", no && antes >= 0 && j < R.GOLPES - antes); }); }); }
let reloj_ = ""; function reloj(text, small = "", cls = "") { const key = text + small + cls; if (key === reloj_) return; reloj_ = key; const r = $("rally"); r.children[0].textContent = text; r.children[1].textContent = small; r.className = cls; }

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const key = text + small; if (key === said) return; said = key; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, cls = "", small = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.replaceChildren(text, ...(small ? [el("small", { textContent: small })] : [])); b.style.setProperty("--t", `${secs}s`); b.className = `${cls}${text.length > 17 ? " largo" : ""}`; void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const show = $("show"); let puesto = "";
/** Un letrero del show a la vez (título, ficha, VS): `key` null = lo quita. */
function letrero(key, make) { if (puesto === (key ?? "")) return; puesto = key ?? ""; for (const e of show.children) { e.classList.add("bye"); setTimeout(() => e.remove(), 260); } if (key) show.append(make()); }
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const project = (p) => { a3.copy(p).project(camera); return [((a3.x + 1) / 2) * innerWidth, ((1 - a3.y) / 2) * innerHeight]; };
function destello(alpha = 0.8, ms = 260, color = "#fff") { if (calm) alpha *= 0.3; const f = $("flash"); f.style.background = color; f.animate([{ opacity: alpha }, { opacity: 0 }], { duration: ms, easing: "ease-out" }); }
const negativo = (ms = 60) => { if (!calm) $("neg").animate([{ opacity: 1 }, { opacity: 1 }], { duration: ms }); };
const rayas = (alpha = 0.6, ms = 260) => { if (!calm) $("rayas").animate([{ opacity: alpha, transform: "scale(1.12)" }, { opacity: 0, transform: "scale(1)" }], { duration: ms, easing: "ease-out" }); };
const soloNombre = (i) => room.seats[i].name.replace(/^@/, "");
function pop(at, cls, text, ms = 700) { const e = el("div", { className: cls }, text); e.at = at; $("pops").append(e); setTimeout(() => { e.style.transition = "opacity .18s"; e.style.opacity = 0; setTimeout(() => e.remove(), 200); }, ms); while ($("pops").children.length > 3) $("pops").firstChild.remove(); return e; }
const fuera = () => $("pops").replaceChildren();

function waiting() {
  const missing = room.seats.filter((s) => !s.here), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : missing.length > 1 ? T("Faltan los dos", "Waiting for both") : T(`Falta ${soloNombre(room.seats.indexOf(missing[0]))}`, `Waiting for ${soloNombre(room.seats.indexOf(missing[0]))}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : "");
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com\u200b/juegos", "Go to oharatcg.com\u200b/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("BRINCA y cae con MANOTAZO: Robin le pega al otro. Pero si el otro la brinca, ¡te pega a ti!", "JUMP and land with SLAP: Robin hits the other player. But if they jump over it, it hits you!") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], v = room.view;
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "ronda" : "rondas"}`, `${p.score} ${p.score === 1 ? "round" : "rounds"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).map((q) => q.replaceAll(" ", "\u00a0")).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  const { a, r } = v.players[own && !MIRA ? me() : won.seat], quien = own && !MIRA ? T("Diste", "You landed") : T(`${room.seats[won.seat].name} dio`, `${room.seats[won.seat].name} landed`), dato = el("p", { textContent: T(`${quien} ${a} ${a === 1 ? "manotazo" : "manotazos"} · ${r} ${r === 1 ? "se regresó" : "se regresaron"}`, `${quien} ${a} ${a === 1 ? "slap" : "slaps"} · ${r} bounced back`) });
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 && !MIRA ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), dato, list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("say").hidden = $("top").hidden = $("mandos").hidden = $("big").hidden = true; said = ""; letrero(null); $("cine").classList.remove("on"); fuera(); mundo.limpia();
  const d = duelo[won.seat]; d.g.cara("happy"); audio.musica("arpa"); audio.volumen(0.26); audio.efecto("gana"); for (let n = 0; n < 9; n++) setTimeout(() => cuete(d.x), n * 560);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
/** Un cuete de pétalos en el cielo, detrás de quien ganó. */
const cuete = (x = 0) => { const at = V(x + (Math.random() - 0.5) * 11, 5 + Math.random() * 3.6, -7 - Math.random() * 4), c = CONFETI[Math.floor(Math.random() * 4)]; audio.efecto("cuete"); setTimeout(() => { brillos(at, 26, [c, "#ffffff", "#ffd6ea"], { up: 3.4, spread: 6, size: 0.9, life: 1.3, grav: 3.4 }); mundo.petalos(at, 14, { fuerza: 5, sube: 3, size: 0.5, vida: 1.6 }); mundo.dibujo("aro", at, { de: 0.4, a: 5, vida: 0.4, color: c, alpha: 0.7 }); mundo.grita(0.8); }, 360); };

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { duelo[i].g.salto(); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return; }
  $("espera").hidden = true; if (paused() !== quieto) { quieto = paused(); $("pausa").hidden = !quieto || ended; audio.volumen(quieto ? 0.05 : 0.3); }
  const v = m.view, key = `${v.phase}${v.round}·${v.phase === "ronda" ? v.at : ""}`; if (seenPhase !== key) { seenPhase = key; hechos.clear(); phase(v); }
  if (me() >= 0 && v.phase === "juego") { const n = v.players[me()].n; mios = mios.filter((x) => x.n > n && now() - x.t < 2600); num = Math.max(num, n); }
}
function phase(v) {
  if (v.phase === "ronda" || v.phase === "intro") { mios = []; num = 0; vistos.clear(); fuera(); marcador(v); vidas(v.sigue?.g ?? [0, 0]); reloj("VS"); mundo.limpia(); }
  if (v.phase !== "juego") mios = []; if (v.phase !== "intro") { letrero(null); spandam.visible = false; } $("top").hidden = v.phase === "intro"; $("mandos").hidden = !juego() || !(v.phase === "ronda" || v.phase === "juego");
  audio.musica(v.phase === "juego" ? "juego" : v.phase === "punto" ? "nada" : "arpa"); audio.volumen({ intro: 0.42, ronda: 0.26, juego: 0.3, punto: 0.2 }[v.phase] ?? 0.2); audio.apura(0);
  if (v.phase === "over") { ended = true; setTimeout(podium, 200); }
}

// ---------- Los dos botones ----------
function toco(a, e) {
  const b = $(a === "m" ? "manota" : "brinca"); b.classList.add("dale"); setTimeout(() => b.classList.remove("dale"), 110);
  if (!playing() || room.view.phase !== "juego" || !juego() || ended || paused()) return; const pc = performance.now(), hace = e?.timeStamp > pc - 200 && e.timeStamp <= pc ? pc - e.timeStamp : 0, t = Math.round(now() - hace); if (est(t)?.fin) return;
  const x = { n: ++num, a, t }; mios.push(x); sala.jugada({ r: room.view.round, n: x.n, a, t }); navigator.vibrate?.(a === "m" ? 14 : 8);
}
for (const [id, a] of [["brinca", "b"], ["manota", "m"]]) $(id).addEventListener("pointerdown", (e) => { e.preventDefault(); audio.abrir(); toco(a, e); });
// Toda la pantalla cuenta: a la izquierda BRINCAR, a la derecha MANOTAZO
$("c").addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button) return; e.preventDefault(); audio.abrir(); if (!$("mandos").hidden) toco(e.clientX > innerWidth * 0.45 ? "m" : "b", e); });
const TECLAS = { Space: "b", ArrowUp: "b", ArrowLeft: "b", KeyW: "b", KeyA: "b", ArrowRight: "m", ArrowDown: "m", KeyD: "m", KeyS: "m", KeyJ: "m", Enter: "m" };
addEventListener("keydown", (e) => { const a = TECLAS[e.code]; if (!a || e.repeat || $("mandos").hidden) return; e.preventDefault(); audio.abrir(); toco(a, e); });
if (matchMedia("(hover:hover) and (pointer:fine)").matches) { document.body.classList.add("teclas"); $("brinca").dataset.k = "←"; $("manota").dataset.k = "→"; }
/** Si se fue la señal un momento, lo que toqué se vuelve a mandar en orden (la sala no cuenta dos veces el mismo número). */
setInterval(() => { if (mios.length && !DEMO && playing() && !paused() && now() - mios[0].t > 140) for (const x of mios) sala.jugada({ r: room.view.round, n: x.n, a: x.a, t: x.t }); }, 150);

// ---------- El director ----------
const hechos = new Set(), vistos = new Set();
/** Una vez, cuando `t` pasa por `at` (si se llegó tarde, ya no). */
const pasa = (key, t, at, set = hechos) => { if (t < at || set.has(key)) return false; set.add(key); return t - at < 450; };
/** Una toma. `sig` > 20 = corte de cámara. */
let corte = null; const toma = (id, o, sig = 5) => { corte = { id, sig, tilt: 0.1, yaw: 0, dist: 16, ...o }; };
const mejor = (ws, hs) => [mix(ws[0], ws[1], k), mix(hs[0], hs[1], k)], CARA = (d) => V(d.x, d.y + 1.6, d.z + 0.4);
/** La toma del juego: los dos botones y Robin, siempre completos. `z` = qué tanto se acerca (y hacia qué lado). */
const arena = (sig = 6, z = 0, hacia = 0) => toma("arena", { at: [hacia * z, mix(2.5, 2.35, k), -0.4], w: mix(6.3, 9.4, k) * (1 - z * 0.4), h: mix(6.2, 5.7, k) * (1 - z * 0.4), tilt: mix(0.13, 0.09, k) }, sig);
let empuja = 0, calor = 0; const cielo = (meta, dt) => { calor += (meta - calor) * Math.min(1, dt * 3); mundo.calor(calor); };

const base = (d) => { d.x = d.lado * LADO; d.y = PISO; d.z = d.rx = d.rz = d.vuelta = d.sq = d.legs = d.brazos = 0; d.visible = true; d.anim = "idle"; d.gx = -d.lado * 0.42; };
const rob = { k: 0, meta: 0, mira: 0, enojo: 0 };
/** Cuánto tarda en verse el manotazo del OTRO: si su brinco viene en camino por internet, alcanza a llegar. El tuyo se ve al instante. */
const DUDA = 80, tarda = (i) => (i === me() && juego() ? 0 : DUDA), QUIETO = 70;

/** Cómo está `d` según las reglas a la hora `t`. */
function pose(d, b, t, N) {
  const p = b.p[d.i]; base(d); const boton = mundo.botones[d.i]; boton.meta = 0.12;
  if (p.h !== null && t < p.h + N.aturde) { // ¡le pegaron!
    const q0_ = t - p.h, e = clamp((q0_ - QUIETO) / (N.aturde - QUIETO - 40)), dir = b.mano?.a === d.i ? -1 : 1; d.g.cara("ouch", 0.3); d.anim = "panic"; if (q0_ < QUIETO) { d.sq = 0.55; d.rz = -d.lado * dir * 0.3; boton.meta = 0.5; return; }
    d.vuelta = -d.lado * dir * sale(e) * PI * 4; d.y = PISO + Math.sin(e * PI) * 1.05; d.x += d.lado * Math.sin(e * PI) * 0.34; d.z = dir * -d.lado * d.lado * Math.sin(e * PI) * 0.25; d.rz = -d.lado * Math.sin(e * PI) * 0.35; d.sq = e > 0.93 ? 0.5 : -0.15 * Math.sin(e * PI); return;
  }
  if (p.s !== null) { // va en el aire
    const y = R.altura(p, t, N); d.y = PISO + y * BRINCO; d.g.cara("cat", 0.2); boton.meta = 0;
    if (p.k !== null && t >= p.k) { const e = (t - p.k) / N.caida, v = clamp(e / 0.66); d.rx = v < 1 ? sale(v) * 2 * PI * 0.999 : 0; d.anim = "sit"; d.brazos = 0.9; d.sq = e > 0.72 ? -0.28 : 0; return; }
    const u = (t - p.s) / N.salto; d.legs = Math.sin(clamp(u) * PI) * 1.2; d.brazos = Math.sin(clamp(u) * PI) ** 0.6; d.sq = u < 0.16 ? -0.2 : 0; return;
  }
  if (p.c !== null && t < p.c + N.repone) { const e = (t - p.c) / N.repone; d.anim = "sit"; d.y = PISO - 0.2; d.sq = 0.5 * Math.exp(-e * 9); d.brazos = 0.25; boton.meta = e < 0.8 ? 1 : 0.2; d.g.cara("happy", 0.2); return; }
  if (t < p.l && p.l - t < R.ATERRIZA + 5) d.sq = 0.4; d.g.cara(p.g === R.GOLPES - 1 ? "ouch" : "cat", 0.2);
}
/** Lo que pasa cuando la manota le pega a alguien. */
function plaf(d, b, propio, fuerte) {
  const at = mundo.palma() ?? CARA(d); at.y = Math.max(at.y, d.y + 0.9); at.z = Math.max(at.z, d.z) + 0.5; mundo.dibujo("plaf", at, { de: fuerte ? 1.6 : 1.1, a: fuerte ? 3.6 : 2.7, vida: 0.24, detras: false }); mundo.dibujo("rayas", at, { de: 3, a: 7.5, vida: 0.22, detras: false }); mundo.dibujo("aro", at, { de: 0.6, a: 4.6, vida: 0.3, color: "#ffd6ea", detras: false });
  brillos(at, 16, ["#ff8fc4", "#ffffff", "#ffd23a"], { up: 3.4, spread: 5, size: 0.4, life: 0.55 }); mundo.petalos(at, 12, { fuerza: 4, sube: 2.4 }); for (let i = 0; i < 4; i++) { const a = (i / 4) * PI + 0.4; mundo.dibujo("estrellita", CARA(d).setY(d.y + 2.2), { de: 0.42, a: 0.2, vida: 0.7, gira: 5, v: V(Math.cos(a) * 2.8, Math.sin(a) * 3, 0.4), cae: 7, detras: false }); }
  audio.efecto(fuerte ? "plafote" : propio ? "regresa" : "plaf"); shake = Math.max(shake, d.i === me() ? 1.25 : 0.85); empuja = 0.06; rayas(d.i === me() ? 0.6 : 0.3, 220); if (d.i === me() && juego()) { destello(0.35, 200, "#ff4d7d"); navigator.vibrate?.([60, 25, 40]); } mundo.grita(fuerte ? 1 : 0.75); d.marcaHasta = performance.now() + 2600; d.marcaN = (d.marcaN ?? 0) + 1;
}
/** La ronda completa como va a la hora `t`: gente, manota, efectos (cada uno una sola vez). `N` = tiempos de la dificultad. */
function dibuja(b, t, dt, N, { muda = false } = {}) {
  const m = b.mano, id = (s) => `${room.view.round}·${s}`; for (const d of duelo) pose(d, b, t, N);
  for (const d of duelo) { const p = b.p[d.i]; if (p.s !== null) { if (pasa(id(`b${d.i}·${p.s}`), t, p.s, vistos)) { audio.efecto("salta"); mundo.humo(V(d.x, PISO + 0.05, 0.4), 3, { size: 0.42, up: 0.3, spread: 1.7, vida: 0.36 }); } if (p.k !== null && pasa(id(`k${d.i}·${p.k}`), t, p.k, vistos)) { audio.efecto("voltea"); mundo.dibujo("brillo", CARA(d), { de: 0.3, a: 1.5, vida: 0.24, giro: 0, detras: false }); } }
    if (p.c !== null && p.s === null && pasa(id(`c${d.i}·${p.c}`), t, p.c, vistos)) { const va = m && m.t === p.c; audio.efecto(va ? "boton" : "nada"); mundo.humo(V(d.x, PISO, 0.4), va ? 8 : 4, { size: 0.6, up: 0.35, spread: 3, vida: 0.42 }); mundo.dibujo("aro", V(d.x, PISO + 0.1, 0.2), { de: 0.8, a: 3.6, vida: 0.3, alto: 0.35, giro: 0, color: d.color }); shake = Math.max(shake, 0.35); } }
  const R0 = R.seAburre(b), avisa = !b.fin && t > R0 - R.AVISO && (!m || t > m.fin - 40) ? { k: (t - R0 + R.AVISO) / R.AVISO, a: 1 - b.par, alta: b.sub && b.ya > 11 } : null; rob.meta = 0; rob.enojo = 0;
  if (avisa) { rob.meta = avisa.k * 0.8; rob.enojo = 1; rob.mira = avisa.a ? 0.5 : -0.5; if (!muda && pasa(id(`a${b.n}·${b.par}`), t, R0 - R.AVISO, vistos)) { audio.efecto("aviso"); mundo.petalos(V(avisa.a ? 1.2 : -1.2, 0.6, PILAR), 12); if (!b.sub) big(T("¡Robin se aburrió!", "Robin got bored!"), 0.95, "arriba robin"); } }
  mundo.manota(m, t, dt, { frena: b.fin?.como !== "tiempo" ? b.fin?.t ?? null : null, avisa });
  if (m) {
    if (t < m.t + 520) { rob.meta = 1; rob.mira = m.a ? 0.55 : -0.55; } if (pasa(id(`m${m.n}`), t, m.t, vistos)) { audio.efecto("brota"); mundo.petalos(V(0, 0.7, PILAR + 0.6), 14, { fuerza: 3 }); }
    const da = [[m.r1, m.a, m.uno], [m.r2, 1 - m.a, m.dos]]; da.forEach(([r, i, at], j) => { if (r === null || r === "nada") return; const d = duelo[i], mio = m.de === i, key = id(`${j}${r}${m.n}`); if (!pasa(key, t, at + tarda(i), vistos)) return;
      if (r === "pega") { const ult = b.p[i].g >= R.GOLPES || Boolean(b.fin); plaf(d, b, mio, ult); if (!ult) pop(() => a1.set(d.x, 3.1, 0), `sena ${mio ? "regresa" : "plaf"}`, mio ? (i === me() ? T("¡Se te regresó!", "It came back!") : T("¡Se le regresó!", "It came back!")) : T("¡PLAF!", "SLAP!"), 720); }
      else { audio.efecto("esquiva"); mundo.grita(0.45); if (m.de !== i) pop(() => a1.set(d.x, 4.7, 0), "sena azul", T("¡La brincó!", "Dodged!"), 520); if (i === me() && juego()) navigator.vibrate?.(12); } });
  }
}
/** Los golpes que ya se vieron (el del otro se apunta cuando truena). */
const golpes = (b, t) => b.p.map((p, i) => p.g - (p.h !== null && t < p.h + tarda(i) ? 1 : 0));

// ---------- Tomas ----------
const LEMA = [["¡Súper fuerte!", "Suuuper strong!"], ["La justicia oscura del CP9", "CP9's Dark Justice"]];
/** Alguien sale volando hasta perderse: `u` = ms desde que salió. */
function vuela(d, u, l, lejos = 13) { const q = clamp(u / 1200); d.x = l * mix(LADO, lejos, q); d.y = PISO + mix(0, 15, sale(q)); d.z = -mix(0, 30, q); d.rx = -q * PI * 7; d.vuelta = q * PI * 3; d.anim = "panic"; d.g.cara("ouch", 0.4); d.visible = u < 1200; if (u < 1200 && performance.now() > (vuela.h ?? 0)) { vuela.h = performance.now() + 45; mundo.dibujo("humo", V(d.x, d.y + 1, d.z), { de: 0.6, a: 1.9, vida: 0.8 }); } }
const estrellota = (l, lejos = 13) => { audio.efecto("brilla"); const at = V(l * lejos, 16, -30); mundo.dibujo("brillo", at, { de: 0.5, a: 9, vida: 0.75, giro: 0, gira: 2, detras: false }); mundo.dibujo("aro", at, { de: 0.5, a: 8, vida: 0.5, detras: false }); };

function intro(v, t, ms, dt) {
  const { torre, robin: ro, entra, cara } = R.TOMAS; $("cine").classList.add("on"); say(""); cielo(0, dt); rob.meta = rob.enojo = rob.mira = 0; spandam.visible = false; let h = t;
  for (const d of duelo) { base(d); d.visible = false; mundo.botones[d.i].meta = 0.1; }
  if (t < torre) { // Enies Lobby, desde el aire
    const e = suave(t / torre); mundo.manota(null, 0, dt); toma("torre", { at: [0, mix(9, 2.6, e), mix(-16, -1.5, e)], yaw: mix(0.5, 0.02, e), tilt: mix(0.2, 0.07, e), dist: mix(34, 19, e), w: mix(mix(17, 7.2, e), mix(36, 13, e), k), h: mix(20, 7.4, e) }, 30); letrero(t > 420 && t < torre - 260 ? "titulo" : null, () => el("div", { id: "titulo" }, el("span", { textContent: T("Enies Lobby presenta", "Enies Lobby presents") }), el("b", { textContent: T("Las manotas de Robin", "Robin's Giant Hands") }))); if (pasa("titulo", t, 420)) audio.efecto("titulo"); return;
  }
  h -= torre; if (h < ro) { // Robin… y Spandam, que se lo ganó
    letrero(h > 260 && h < 1900 ? "robin" : null, () => { const f = el("div", { className: "ficha" }, el("div", {}, el("small", { textContent: T("Los toques los da ella", "She hands out the slaps") }), nombre("Nico Robin"))); f.style.setProperty("--c", "#7a3fc0"); audio.efecto("ficha"); return f; });
    const S = spandam; base(S); S.visible = true; S.x = LADO; S.gx = -0.75; const m = { n: 1, de: 0, t: 2350, a: 1, uno: 2565, dos: 2715, r1: "pega", r2: "nada", fin: 3500, alta: false }; rob.meta = h > 2050 && h < 3100 ? 1 : 0; rob.mira = h > 1500 ? 0.55 : 0; mundo.manota(m, h, dt);
    if (h < m.uno) { S.anim = "cheer"; S.g.cara(h > 2350 ? "ouch" : "happy", 0.3); mundo.botones[1].meta = 0.3; } else vuela(S, h - m.uno, 1, 11);
    if (pasa("risa", h, 1950)) { audio.efecto("risa"); pop(() => a1.set(LADO, 3.1, 0), "sena", T("¡Wa ja ja ja!", "Wa ha ha ha!"), 560); } if (pasa("hola", h, 80)) audio.efecto("hola"); if (pasa("br", h, m.t)) { audio.efecto("brota"); mundo.petalos(V(0, 0.7, PILAR + 0.6), 16, { fuerza: 3 }); } if (pasa("pl", h, m.uno)) { S.y = PISO; plaf({ ...S, i: -9 }, null, false, true); audio.efecto("vuela"); negativo(60); } if (pasa("es", h, m.uno + 1240)) estrellota(1, 11);
    if (h < 1900) { const z = suave(h / 1900), [w, a] = mejor([3.3, 6.4], [3.6, 3.2]); toma("ro1", { at: [0, TRONO + 1.15, PILAR], yaw: mix(-0.4, -0.12, z), tilt: mix(-0.08, 0.02, z), dist: 10, w: w * mix(1.08, 0.94, z), h: a * mix(1.08, 0.94, z), baja: 0.1 }, 30); } else { const z = tramo(h, m.uno, m.uno + 900); toma("ro2", { at: [mix(0.4, 1.8, z), mix(2.5, 5, z), -0.5], w: mix(6.4, 9.4, k) * mix(1, 1.6, z), h: 6.3 * mix(1, 1.7, z), tilt: mix(0.1, -0.02, z) }, h < 1960 ? 40 : 6); } return;
  }
  h -= ro; if (h < entra * 2) { // Cada quien cae en su botón
    const i = h < entra ? 0 : 1, e = h - i * entra, d = duelo[i], id = `e${i}`, cae = clamp(e / 520), z = tramo(e, 520, entra), [w, a] = mejor([3.3, 6.2], [4, 3.5]); mundo.manota(null, 0, dt); for (const q of duelo) q.visible = q.i <= i; d.y = PISO + (1 - cae ** 2) * 6; d.rx = cae < 1 ? (1 - cae) * PI * 2 : 0; d.anim = cae < 1 ? "panic" : e > 950 ? "cheer" : "idle"; if (cae < 1) d.brazos = 1; else d.sq = 0.5 * Math.exp(-(e - 520) / 90); mundo.botones[i].meta = cae < 1 ? 0 : e < 760 ? 1 : 0.12; d.gx = -d.lado * 0.2; d.g.cara(e > 950 ? (i ? "cat" : "happy") : "open", 0.3);
    if (e < 900) toma(`${id}a`, { at: [d.x, mix(3, 1.7, cae), 0], yaw: -d.lado * 0.4, tilt: mix(0.02, 0.09, cae), dist: 12, w: w * 1.5, h: a * 1.4 }, 30); else toma(`${id}b`, { at: [d.x, 1.72, 0], yaw: -d.lado * mix(0.5, 0.2, z), tilt: mix(-0.02, 0.03, z), dist: 9, w: w * mix(1.05, 0.95, z), h: a * mix(0.96, 0.88, z), baja: 0.13 }, 30);
    if (pasa(`${id}c`, e, 520)) { audio.efecto("cae"); shake = 0.9; mundo.grita(0.8); mundo.humo(V(d.x, 0.3, 0.5), 12, { size: 0.9, up: 0.5, spread: 3, vida: 0.7, cerca: 0.5 }); } if (pasa(`${id}p`, e, 960)) mundo.petalos(V(d.x, 1, -0.6), 16, { fuerza: 3.4 });
    letrero(e > 900 && e < entra - 160 ? id : null, () => { const f = el("div", { className: `ficha${i ? " d" : ""}` }, el("div", { className: "foto" }, ...foto(room.seats[i])), el("div", {}, el("small", { textContent: `${QUIEN[i][1]} · ${T(...LEMA[i])}` }), nombre(room.seats[i].name))); f.style.setProperty("--c", d.color); audio.efecto("ficha"); return f; }); return;
  }
  h -= entra * 2; for (const d of duelo) d.visible = true;
  if (h < cara) { // Frente a frente
    const z = suave(h / cara); mundo.manota(null, 0, dt); toma("cara", { at: [0, mix(2.1, 1.9, k), 0], yaw: mix(-0.26, 0.02, z), tilt: 0.07, dist: 15, w: mix(6.6, 9.6, k) * mix(1.04, 0.94, z), h: mix(6, 5, k) }, 30); for (const d of duelo) { d.gx = -d.lado * 1.0; d.g.cara("cat", 0.3); } rob.mira = Math.sin(h / 500) * 0.4;
    letrero(h > 350 && h < cara - 200 ? "vs" : null, () => { const f = el("div", { id: "vs" }, ...[0, 1].map((i) => { const q = el("div", { className: "n" }, nombre(room.seats[i].name)); q.style.setProperty("--c", duelo[i].color); return q; })); f.insertBefore(el("div", { className: "v", textContent: "VS" }), f.lastChild); return f; }); if (pasa("vs", h, 350)) { audio.efecto("vs"); destello(0.6, 260); shake = 0.8; mundo.grita(1); } return;
  }
  h -= cara; letrero(null); // Una jugada de muestra, hecha con las reglas de verdad: la primera pega, la segunda se la brincan y se regresa
  const b = R.cuenta(MUESTRA, MQ, h * 0.86); dibuja(b, h * 0.86, dt, R.NIVEL[1], { muda: true }); arena(h < 60 ? 40 : 5); if (pasa("m1", h, 60)) big(T("Brinca y cae con MANOTAZO", "Jump and land with SLAP"), 2.5, "abajo largo"); if (pasa("m2", h, 2650)) big(T("Si la brincan, ¡te pega a ti!", "If they jump it, it hits YOU!"), 2.3, "abajo largo"); if (pasa("m3", h, 5000)) big(T("A los 5 manotazos, ¡fuera!", "5 slaps and you're out!"), 1.2, "abajo largo");
}
const MUESTRA = R.empieza(0, 1, 0), MQ = [{ t: 420, i: 0, a: "b" }, { t: 640, i: 0, a: "m" }, { t: 2650, i: 0, a: "b" }, { t: 2900, i: 0, a: "m" }, { t: 3130, i: 1, a: "b" }];

function ronda(v, t, ms, dt) {
  $("cine").classList.remove("on"); say(""); arena(t < 60 ? 40 : 5); if (pasa("limpia", t, 0)) { destello(1, 380, "#35205c"); mundo.limpia(); for (const d of duelo) { d.g.cara("open"); d.marcaHasta = 0; } } mundo.manota(null, 0, dt); cielo(v.sigue?.sub ? 1 : 0, dt); rob.meta = rob.enojo = 0; rob.mira = 0;
  for (const d of duelo) { base(d); mundo.botones[d.i].meta = 0.12; } const punto = v.players.some((p) => p.w === v.gana - 1), todos = v.gana > 1 && v.players.every((p) => p.w === v.gana - 1); $("mandos").classList.add("va");
  if (v.sigue) { const n = Math.ceil((R.RONDA - t) / (R.RONDA / 3)); if (pasa(`n${n}`, t, 0) && n > 0) { audio.efecto("tic", 0); big(String(n), 0.8, "arriba"); } return; } // después de una pausa
  if (pasa("r", t, 180)) { audio.efecto("ronda"); big(todos ? T("¡Ronda final!", "Final round!") : T(`Ronda ${v.round}`, `Round ${v.round}`), 1.8, "arriba", punto && v.gana > 1 && !todos ? T("Quien va ganando puede acabarlo", "Match point") : v.round === 1 ? (v.gana > 1 ? T(`Gana quien se lleve ${v.gana} rondas`, `First to ${v.gana} rounds wins`) : T("Una sola ronda", "A single round")) : ""); }
}
function partida(v, t, ms, dt) {
  $("cine").classList.remove("on"); const h = now(), N = R.NIVEL[v.level], b = est(h), f = b.fin; if (pasa("ya", t, 0)) { audio.efecto("ya"); big(T("¡YA!", "GO!"), 0.7, "arriba"); }
  dibuja(b, h, dt, N); vidas(golpes(b, h)); const quedan = Math.max(0, Math.ceil((b.lim - h) / 1000)), peor = Math.max(...b.p.map((p) => p.g)); reloj(b.sub ? T("¡YA!", "NOW!") : String(quedan), b.sub ? T("el siguiente decide", "next slap wins") : "", b.sub ? "sub" : quedan <= 10 ? "prisa" : ""); if (!b.sub && quedan <= 10 && quedan > 0 && !f && pasa(`tic${quedan}`, t, 0)) audio.efecto("tic", quedan <= 3 ? 1 : 0);
  if (b.sub && pasa(`${v.round}·sub`, t, 0, vistos)) { audio.efecto("subita"); destello(0.7, 300, "#b06bff"); big(T("¡El siguiente golpe decide!", "Next slap decides it!"), 1.8, "arriba"); } cielo(b.sub ? 1 : peor === R.GOLPES - 1 ? 0.3 : 0, dt); audio.apura(b.sub ? 1 : clamp((peor - 1) / 3 + (quedan < 12 ? 0.4 : 0)));
  if (juego()) { const ocupada = (b.mano && h < b.mano.fin - N.caida - 60) || h < b.p[me()].l; $("mandos").classList.toggle("va", true); $("manota").classList.toggle("espera", Boolean(ocupada)); }
  if (f && f.como !== "tiempo" && h > f.t + tarda(f.pierde)) { if (pasa(`${v.round}·fin`, h, f.t, vistos)) { audio.efecto("lento"); negativo(70); } arena(9, 0.5, duelo[f.pierde].lado * 1.6); } else arena(6);
}

function punto(v, t, ms, dt) {
  const { won, como, fin } = v.vs, W = duelo[won], L = duelo[1 - won], l = L.lado, b = v.base, N = R.NIVEL[v.level], T0 = b.fin.t, tiempo = como === "tiempo", PUM = tiempo ? 1500 : 380, u = t - PUM; $("cine").classList.remove("on"); $("mandos").classList.remove("va"); rob.meta = rob.enojo = 0; rob.mira = l * 0.4; reloj(tiempo ? "0" : reloj_ && $("rally").children[0].textContent, "");
  for (const d of duelo) { base(d); mundo.botones[d.i].meta = 0.12; }
  if (t < PUM) {
    if (tiempo) { // se acabó el tiempo: Robin le da el último a quien llevaba más
      const m = { n: 0, de: -1, t: 1285, a: L.i, uno: 1500, dos: 1650, r1: null, r2: null, fin: 2400, alta: false }; mundo.manota(m, t, dt, { avisa: t > 500 && t < m.t ? { k: (t - 500) / 700, a: L.i } : null }); rob.meta = t > 500 ? 1 : 0; vidas(v.vs.g); L.g.cara("ouch", 0.3); if (pasa("ti", t, 0)) { audio.efecto("tiempo"); big(T("¡Tiempo!", "Time!"), 1.2, "arriba", T(`${soloNombre(L.i)} recibió más`, `${soloNombre(L.i)} took more slaps`)); } if (pasa("av", t, 500)) audio.efecto("aviso"); if (pasa("bro", t, m.t)) audio.efecto("brota"); arena(6, 0.25 * tramo(t, 600, 1400), l * 1.4);
    } else { dibuja(b, T0 + Math.min(t, QUIETO - 5), dt, N); vidas(golpes(b, T0 + t)); L.g.cara("ouch", 0.3); L.sq = 0.6 + Math.sin(ms / 14) * 0.05; L.x += Math.sin(ms / 9) * 0.03; arena(9, 0.5, l * 1.6); }
    return;
  }
  if (pasa("pum", u, 0)) { plaf(L, b, false, true); negativo(70); rayas(0.9, 420); destello(0.8, 220); shake = 1.9; audio.efecto("vuela"); marcador(v); vidas(v.vs.g.map((g, i) => (i === L.i ? R.GOLPES : g))); gana(won); if (L.i === me()) navigator.vibrate?.([80, 30, 160]); }
  mundo.manota({ ...(tiempo || !b.mano ? { n: 0, t: T0 - 300, a: L.i, uno: T0, dos: T0 + 150, fin: T0 + 900, alta: false } : b.mano), de: 0, r1: tiempo || b.mano?.r1 === "pega" ? "pega" : "pasa", r2: tiempo || b.mano?.r1 === "pega" ? "nada" : "pega" }, T0 + u, dt); mundo.grita(u < 2400 ? 1 : 0.4);
  W.g.cara(u < 500 ? "cat" : "happy", 0.3); if (u > 700) { W.anim = "cheer"; W.gx = -W.lado * 0.2; } vuela(L, u, l); if (pasa("es", u, 1230)) estrellota(l);
  if (!fin) { // regresa cayendo del cielo a su botón
    if (u >= 2700) { const z = clamp((u - 2700) / 520); L.visible = true; L.x = l * LADO; L.z = 0; L.y = PISO + (1 - z ** 2) * 8; L.rx = z < 1 ? (1 - z) * PI * 2 : 0; L.vuelta = 0; L.anim = z < 1 ? "panic" : "sit"; L.sq = z < 1 ? 0 : 0.5 * Math.exp(-(u - 3220) / 90); L.y -= z < 1 ? 0 : 0.2; L.g.cara(z < 1 ? "ouch" : "cry", 0.3); mundo.botones[L.i].meta = z < 1 ? 0 : 1; if (pasa("cae", u, 3220)) { audio.efecto("cae"); shake = Math.max(shake, 0.7); mundo.humo(V(L.x, PISO, 0.5), 10, { size: 0.9, spread: 3, vida: 0.6 }); } }
    if (u < 1500) toma("arena", { at: [l * mix(0.8, 1.6, tramo(u, 0, 900)), mix(2.6, 5.2, tramo(u, 60, 900)), -0.4], w: mix(6.3, 9.4, k) * mix(1, 1.5, tramo(u, 0, 900)), h: 6.2 * mix(1, 1.7, tramo(u, 0, 900)), tilt: mix(0.12, 0, tramo(u, 0, 900)) }, 8); else arena(4); if (pasa("dice", u, 1250)) dice(v); cielo(0, dt); return;
  }
  if (u < 1900) toma("adios", { at: [l * mix(LADO * 0.6, 7, tramo(u, 100, 1100)), mix(2.4, 9.5, tramo(u, 100, 1150)), mix(0, -14, tramo(u, 100, 1150))], yaw: -l * mix(0, 0.16, tramo(u, 0, 1200)), tilt: mix(0.08, -0.1, tramo(u, 0, 1200)), dist: mix(15, 29, tramo(u, 100, 1150)), w: mix(6.3, 12, k) * mix(1, 2.1, tramo(u, 0, 1200)), h: mix(6, 5.6, k) * mix(1, 2.2, tramo(u, 0, 1200)) }, u < 40 ? 40 : 7);
  else { const z = tramo(u, 1900, 5400), [w, a] = mejor([3.5, 7], [4.5, 3.9]); W.gx = -W.lado * mix(0.2, 0.45, z); W.anim = u > 3300 ? "dance" : "cheer"; toma("gana", ancha() ? { at: [W.x - W.lado * 0.75, 2.6, -0.6], yaw: -W.lado * mix(0.3, 0.1, z), tilt: 0.03, dist: 11, w: 5, h: 5.5, baja: innerWidth < innerHeight ? 0.25 : 0.12 } : { at: [W.x, 1.75, 0], yaw: -W.lado * mix(0.4, 0.62, z), tilt: 0.03, dist: 10, w, h: a, baja: 0.08 }, 30); }
  cielo(0, dt); if (pasa("fin", u, 1950)) { big(me() === won && !MIRA ? T("¡Ganaste!", "You win!") : T(`¡Gana ${soloNombre(won)}!`, `${soloNombre(won)} wins!`), 4, "abajo fin", lema(v)); audio.efecto("punto"); audio.musica("arpa"); } for (let i = 0; i < 9; i++) if (pasa(`q${i}`, u, 2050 + i * 560)) cuete(W.x);
}
/** Caben los dos: quien ganó y Robin. En el teléfono parado, solo quien ganó. */
const ancha = () => innerWidth / innerHeight > 0.72;
const gana = (won) => cartas().forEach((c, i) => { c.classList.remove("gana"); void c.offsetWidth; c.classList.toggle("gana", i === won); });
const lema = ({ vs: { como, de, won, g } }) => (como === "tiempo" ? T(`Recibió menos: ${g[won]} contra ${g[1 - won]}`, `Took fewer slaps: ${g[won]} to ${g[1 - won]}`) : de === 1 - won ? T("¡Se le regresó la manota!", "The hand came right back!") : como === "subita" ? T("¡Por un solo golpe!", "By a single slap!") : g[won] === 0 ? won === me() && !MIRA ? T("¡Sin que te pegaran!", "Without taking a hit!") : T("¡Sin que le pegaran!", "Without taking a hit!") : T(`${R.GOLPES} manotazos`, `${R.GOLPES} slaps`));
function dice(v) { const { won } = v.vs, mal = juego() && me() !== won; big(me() === won && !MIRA ? T("¡Ronda tuya!", "Your round!") : T(`¡Ronda de ${soloNombre(won)}!`, `${soloNombre(won)} takes it!`), 2.5, mal ? "abajo mal" : "abajo", lema(v)); audio.efecto(mal ? "pierde" : "punto"); }
function espera(ms, dt) { // Antes de empezar: la plaza, y quien ya llegó
  $("cine").classList.remove("on"); cielo(0, dt); rob.meta = ms % 7000 < 1500 ? 1 : 0; rob.enojo = 0; rob.mira = Math.sin(ms / 1900) * 0.4; mundo.manota(null, 0, dt); arena(5); for (const d of duelo) { base(d); d.visible = room.seats[d.i].here; mundo.botones[d.i].meta = d.visible ? 0.12 : 0; }
}

// ---------- Cada cuadro ----------
let view = null, last = performance.now(), idToma = "";
function camara(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), top = shown($("top")), mandos = shown($("mandos")), cine = $("cine").classList.contains("on"), c = corte; if (!c) return;
  const free = { top: ended ? 16 : cine ? H * 0.05 : top ? (wide ? H * 0.07 : top.bottom + 8) : wide ? 20 : 130, bottom: pnl && !wide ? H - pnl.top + 6 : cine ? H * 0.06 + (c.baja ?? 0) * H : mandos && !wide ? mandos.height + 30 : (wide ? 30 : 46) + (c.baja ?? 0) * H, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  if (ended) { const w = duelo[(room.places ?? R.places(room.view))[0].seat]; Object.assign(c, { id: "podio", at: [w.x, 1.7, w.z], yaw: -w.lado * 0.55, tilt: 0.06, dist: 10, w: 3.7, h: 4, sig: 4 }, ancha() && { at: [w.x - w.lado * 0.75, 2.6, -0.6], yaw: -w.lado * 0.1, w: 5, h: 5.4 }); }
  const [x, y, z] = c.at, goal = { x, y, z, w: c.w, h: c.h, yaw: c.yaw, tilt: c.tilt, dist: c.dist, ...free }, nueva = idToma !== c.id, cut = !view || (nueva && (c.sig > 20 || idToma !== "podio")); idToma = c.id;
  if (cut) view = goal; else { const e = 1 - Math.exp(-(calm ? 40 : c.sig > 20 ? 60 : c.sig) * dt); for (const key in goal) view[key] += (goal[key] - view[key]) * e; }
  shake = Math.max(0, shake - dt * 2.8); empuja = Math.max(0, empuja - dt * 0.35); const q = calm ? 0 : Math.min(1.7, shake) ** 2 * 0.075, z1 = calm ? 1 : 1 - empuja, ms = performance.now(), at = V(view.x, view.y, view.z), D = view.dist; stage.encuadre({ at, width: view.w * z1, height: view.h * z1, dist: D }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * D, Math.max(0.5, at.y + Math.sin(view.tilt) * D + Math.sin(ms / 17) * q), at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * D); at.x += Math.sin(ms / 13) * q; camera.lookAt(at); camera.updateMatrixWorld();
}
function letras() {
  const cine = $("cine").classList.contains("on"), son = $("mute").getBoundingClientRect(), abajo = $("mandos").hidden || innerWidth >= innerHeight ? innerHeight : $("mandos").getBoundingClientRect().top - 2, arriba = $("top").hidden ? 0 : $("top").getBoundingClientRect().bottom + 4;
  tags.forEach((g, i) => { const d = duelo[i]; g.hidden = !d.visible || (cine && Boolean(puesto)) || /^(ro|e\d|adios|torre|gana)/.test(idToma) || d.y > 7; if (g.hidden) return; const [x, y] = project(a1.set(ended ? d.x : d.lado * LADO, 0, 1.2)); if (ended) { const p = enPodio(g, x, y + 2); if (p) g.style.setProperty("--at", `translate(${p[0]}px,${p[1]}px) translateX(-50%)`); return; } if (x < -30 || x > innerWidth + 30) { g.hidden = true; return; } const w = g.offsetWidth / 2 + 5, yy = Math.min(y + 2, abajo - g.offsetHeight - 6), min = son.left < innerWidth / 2 && yy + g.offsetHeight > son.top && yy < son.bottom ? son.right + 1 + w : w; g.style.setProperty("--at", `translate(${clamp(x, min, innerWidth - w)}px,${yy}px) translateX(-50%)`); });
  for (const e of $("pops").children) { const [x, y] = project(e.at()), w = e.offsetWidth * 0.62 + 6; e.style.setProperty("--x", `${clamp(x, w, innerWidth - w)}px`); e.style.setProperty("--y", `${Math.max(arriba, y - e.offsetHeight)}px`); }
}
/** Pone a una persona donde dijo el director. */
function muevePersona(d, dt, ms) {
  const { g } = d; g.root.visible = d.visible; if (!d.visible) return; d.giro += (d.gx - d.giro) * (1 - Math.exp(-dt * 12)); d.pl += (d.legs - d.pl) * (1 - Math.exp(-dt * 26)); d.pb += (d.brazos - d.pb) * (1 - Math.exp(-dt * 24)); d.squash += (d.sq - d.squash) * (1 - Math.exp(-dt * 34));
  const s = d.squash, sinta = d.anim === "sit" && !d.rx; g.anima(d.anim); g.root.scale.set(1 + s * 0.3, 1 - s * 0.36, 1 + s * 0.3); g.root.position.set(d.x, d.y, d.z); g.root.rotation.set(d.rx, d.giro + d.vuelta, d.rz); if (d.rx) { g.root.position.y += (1 - Math.cos(d.rx)) * 0.95; const f = -Math.sin(d.rx) * 0.95; g.root.position.x += f * Math.sin(d.giro + d.vuelta); g.root.position.z += f * Math.cos(d.giro + d.vuelta); }
  for (const n of SOLOS) g.bones[n].quaternion.copy(d.rest[n]); g.update(dt); for (const n of SOLOS) d.rest[n].copy(g.bones[n].quaternion);
  if (d.pl > 0.02 && !sinta) for (const q of ["L", "R"]) { turn(g, `thigh${q}`, X, -d.pl * 0.9); turn(g, `foot${q}`, X, d.pl * 0.5); } g.root.updateMatrixWorld(true);
  if (d.pb > 0.02) for (const [q, z] of [["L", 1], ["R", -1]]) { const at = g.root.localToWorld(V(z * 1.5, 1.05 + d.pb * 0.9, 0.35)); apunta(g, `upper${q}`, `fore${q}`, at, d.pb); apunta(g, `fore${q}`, `hand${q}`, at, d.pb); }
  const n = d.marcaHasta ? (d.marcaHasta - ms) / 2600 : 0; d.marca.visible = n > 0; if (n > 0) d.marca.material.opacity = Math.min(1, n * 3) * 0.92;
}
/** Robin, en su pilar: cruza los brazos y brotan las manos. */
function mueveRobin(dt, ms) {
  const g = robin; rob.k += (rob.meta - rob.k) * (1 - Math.exp(-dt * 26)); rob.gx = (rob.gx ?? 0) + (rob.mira - (rob.gx ?? 0)) * (1 - Math.exp(-dt * 7)); g.root.position.set(0, TRONO + Math.sin(ms / 700) * 0.012, PILAR); g.root.rotation.y = rob.gx * 0.55; g.cara(rob.enojo ? "cat" : rob.k > 0.6 ? "wink" : "open", 0.2); g.update(dt); turn(g, "head", Y, rob.gx * 0.35); g.root.updateMatrixWorld(true);
  if (rob.k > 0.02) for (const [q, z] of [["L", 1], ["R", -1]]) { apunta(g, `upper${q}`, `fore${q}`, g.root.localToWorld(V(z * 0.42, 0.62, 0.75)), rob.k); apunta(g, `fore${q}`, `hand${q}`, g.root.localToWorld(V(-z * 0.5, 1.12, 0.72)), rob.k); }
  if (rob.enojo && ms > (rob.h ?? 0)) { rob.h = ms + 300; mundo.dibujo("enojo", V(0.62, TRONO + 2.2, PILAR + 0.7), { de: 0.32, a: 0.5, vida: 0.32, giro: 0, detras: false }); }
}
function mueve(dt, ms) { for (const d of duelo) muevePersona(d, dt, ms); muevePersona(spandam, dt, ms); mueveRobin(dt, ms); }
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000) * ritmo; last = ms; requestAnimationFrame(loop); if (!room || !crew || !duelo.length) return; k = suave((innerWidth / innerHeight - 0.62) / 0.85); const v = playing() ? room.view : null, dp = paused() ? 0.0001 : dt;
  if (!v) espera(ms, dt); else if (!ended) ({ intro, ronda, juego: partida, punto })[v.phase]?.(v, now() - v.at, ms, dp); else { const w = duelo[(room.places ?? R.places(room.view))[0].seat]; for (const d of duelo) { base(d); d.visible = d === w; mundo.botones[d.i].meta = 0.12; } w.gx = -w.lado * 0.4; w.anim = "dance"; rob.meta = rob.enojo = 0; rob.mira = w.lado * 0.4; mundo.manota(null, 0, dt); cielo(0, dt); }
  mueve(dp, ms); camara(dt); letras(); mundo.mueve(dp, ms); stage.pintar(dp);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que truena se dibuja una vez mientras carga: así el primer manotazo no se traba. */
async function calienta() {
  arena(40); camara(0.1); for (const d of [...duelo, spandam]) { base(d); d.marca.visible = true; } for (const a of [0, 1]) { mundo.manota({ n: 0, de: 0, t: 0, a, uno: 200, dos: 350, r1: null, r2: null, fin: 900 }, 200, 0.02); mundo.petalos(V(0, 1, 0), 6); mueve(0.016, 0); mundo.mueve(0.016, 0); stage.pintar(0.016); }
  await stage.calienta(crew, [robin, spandam.g, ...duelo.map((d) => d.g)], mundo.dibujos); mundo.limpia(); for (const d of [...duelo, spandam]) d.marca.visible = false; spandam.visible = false; view = null;
}

/** El reloj de la prueba: `__manotas.ritmo = 0.2` la pone en cámara lenta (0 = quieta) para revisar cada momento. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
/** En este aparato, sin internet: las mismas reglas y otra que juega sola. `lag` = como con internet. */
function demo() {
  real = hora; const own = HASH.has("ver") || HASH.has("bucle") ? -1 : HASH.get("yo") === "2" ? 1 : 0, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [50, 25], prizes: [] }, seats: [HASH.get("a") ?? "@tu", HASH.get("b") ?? "@roy"].map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  const s = R.create(2, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, hora() + 200, { level, gana: Number(HASH.get("g")) || 2 }), tarde = (f) => (lag ? setTimeout(f, lag) : f()), send = () => { const q = { ...m, status: s.over ? "done" : "playing", view: JSON.parse(JSON.stringify(R.view(s))), places: R.places(s) }; tarde(() => estado(q)); };
  if (HASH.has("ya")) R.advance(s, hora()); sala = { jugada: (d) => tarde(() => { if (R.move(s, own, d, hora())) send(); }), ahora: hora, salir() {} }; const bots = [0, 1].map((i) => (i === own && !HASH.has("solo") ? null : crearBot({ level }))); let n = [0, 0], r = -1;
  setInterval(() => {
    const t = hora(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (s.phase === "juego" && !demo.quietos) { if (r !== s.base.ini) { r = s.base.ini; n = [0, 0]; } const b = R.cuenta(s.base, s.q, t); bots.forEach((bot, i) => { const a = bot?.piensa(b, i, t); if (a) any = R.move(s, i, { r: s.round, n: ++n[i], a, t: Math.round(t) }, t) || any; }); } if (any) send();
  }, 12);
  demo.s = s; demo.send = send; demo.fase = (f) => { const t = hora(); while (s.phase !== f) R.advance(s, t); send(); };
  /** Mete un toque a mano: demo.toca(lugar, "b" | "m"). */ demo.toca = (i, a) => { const t = hora(); R.move(s, i, { r: s.round, n: ++n[i], a, t: Math.round(t) }, t); send(); };
  estado(m); if (HASH.has("espera")) return; send();
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); mundo = crearMundo(stage); await document.fonts?.load?.('400 80px "Lilita One"').catch(() => {});
    robin = c.crear({ color: "#8d4fd0", ropa: TRAJES.robin.ropa }); scene.add(robin.root); spandam = { ...persona(1, c.crear({ color: "#8d74bd", ropa: TRAJES.spandam.ropa })), i: 1, visible: false }; await robin.lista; progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await calienta(); last = performance.now(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__manotas = { get room() { return room; }, get duelo() { return duelo; }, stage, toco, get mundo() { return mundo; }, get toma() { return corte; }, get robin() { return robin; }, rob, set ritmo(r) { hora(); ritmo = r; }, get ritmo() { return ritmo; }, demo, get mios() { return mios; }, est, now: () => now(), t: () => room.view && now() - room.view.at };
