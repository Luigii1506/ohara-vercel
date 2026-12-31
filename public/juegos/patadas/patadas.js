// «Duelo de patadas»: dibujo, cámara, los tres botones y el sonido. Las reglas (las mismas de la sala) están en patadas-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&meta=5][&yo=2][&ya=1][&lado=1][&lag=120]   en este aparato, sin guardar nada, contra una que juega sola
// TODO lo que se ve sale de la hora de la sala: `est(h)` hace la MISMA cuenta que ella con lo que ya sabe más lo que tú acabas de tocar. Por eso tu brinco y tu
// patada se ven al instante, y si a la sala le llegó algo distinto, se corrige solo.
import * as THREE from "three";
import * as R from "./patadas-reglas.js";
import * as audio from "./patadas-audio.js";
import { crearBot, crearBots } from "./patadas-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { acuesta } from "../motor/acostado.js";
import { BALCON, crearMundo, ESCALA, PARED } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
// En español siempre (dueño 2026-12-27), aunque el teléfono esté en inglés; solo cambia a quien ESCOGIÓ inglés en el menú de Ohara.
const EN = !OBS && /(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
if (DEMO && !MIRA && HASH.has("lado")) acuesta(true, T); // «Acostado en el teléfono» (Studio → Juegos → Reglas); en las partidas lo dice la sala (`room.lado`)
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#ffd23a", "#ee7f38", "#3f8fcb", "#e8432f", "#ffffff"], PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, tramo = (t, a, b) => suave((t - a) / (b - a)), mix = (a, b, k) => a + (b - a) * k, sale = (x) => 1 - (1 - clamp(x)) ** 3;
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
let mundo, crew, vivi, duelo = [], shake = 0, k = 1; // k: 0 = teléfono parado … 1 = pantalla ancha
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a1 = V(), a3 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], ended = false, seenPhase = "", quieto = false;
/** Lo que toqué y la sala todavía no apunta: [{ n, a, t }]. */
let mios = [], num = 0;
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, juego = () => me() >= 0 && !MIRA && !HASH.has("solo");
/** Cómo va la ronda a la hora `h`: lo cerrado por la sala + lo que ya llegó + lo mío que va en camino. */
function est(h) { const v = room.view; if (!v.base) return null; const q = mios.length ? [...v.q, ...mios.map((m) => ({ ...m, i: me(), t: Math.max(m.t, v.base.t + 1) }))].sort((a, b) => a.t - b.t) : v.q; return R.cuenta(v.base, q, h); }

const SOLOS = ["chest", "footL", "footR", "head"], VUELTA = ["lean", "twist", "legs", "muslo", "roll", "cab", "brL", "brR"], QUIEN = [["sanji", "Sanji", "#2f2a36", "zapato"], ["mr2_coral", "Mr. 2", "#fff6ee", "cisne"]];
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}·${s.avatar}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const d of duelo) { scene.remove(d.g.root); d.pata.quita(); } $("tags").replaceChildren(); duelo = []; tags = [];
  [0, 1].forEach((i) => { // si todavía no hay segunda persona en la mesa, ahí va uno de práctica
    const s = room.seats[i] ?? { name: T("Práctica", "Practice"), avatar: null, color: room.seats[0]?.color === 1 ? 0 : 1 }, color = COLORES[s.color] ?? COLORES[0], own = i === me(), lado = i ? 1 : -1, g = crew.crear({ color, ropa: TRAJES[QUIEN[i][0]].ropa, traje: s.traje }); scene.add(g.root); g.root.rotation.order = "YXZ";
    const d = { i, lado, f: -lado, color, g, pata: mundo.crearPata({ color: s.traje ? color : QUIEN[i][2], pie: QUIEN[i][3] }), x: lado * R.LADO, y: 0, z: 0, gx: 0, giro: -lado, rx: 0, sq: 0, squash: 0, anim: "idle", visible: true, primera: true, sig: 16, pk: 0, pie: V(), pieV: V(), ex: 0, ey: 0, px: null, py: 0, q: Object.fromEntries(VUELTA.map((n) => [n, 0])), p: Object.fromEntries(VUELTA.map((n) => [n, 0])), rest: Object.fromEntries(SOLOS.map((n) => [n, g.bones[n].quaternion.clone()])) }; duelo.push(d);
    const card = cartas()[i]; card.style.setProperty("--c", color); card.querySelector(".foto").replaceChildren(...foto(s)); card.querySelector(".cab b").replaceWith(nombre(own ? T("TÚ", "YOU") : s.name)); cuida(card.querySelector(".cab")); card.querySelector(".pts").replaceChildren();
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push(t);
  });
}
const foto = (s) => [s.avatar ? el("img", { src: s.avatar, alt: "" }) : s.name.replace("@", "").slice(0, 1).toUpperCase()], cartas = () => document.querySelectorAll("#top .lado"), soloNombre = (i) => (room.seats[i]?.name ?? T("Práctica", "Practice")).replace(/^@/, "");
/** Los puntos de cada quien. */
function marcador(v, menos = -1) { cartas().forEach((card, i) => { const box = card.querySelector(".pts"), w = v.players[i].w - (menos === i ? 1 : 0); while (box.children.length < v.meta) box.append(el("i")); while (box.children.length > v.meta) box.lastChild.remove(); [...box.children].forEach((p, j) => p.classList.toggle("on", j < w)); }); }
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
function pop(at, cls, text, ms = 700) { const e = el("div", { className: cls }, text); e.at = at; $("pops").append(e); setTimeout(() => { e.style.transition = "opacity .18s"; e.style.opacity = 0; setTimeout(() => e.remove(), 200); }, ms); while ($("pops").children.length > 3) $("pops").firstChild.remove(); return e; }
const fuera = () => $("pops").replaceChildren();

function waiting() {
  const missing = room.seats.filter((s) => !s.here), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : room.seats.length < 2 ? T("Falta tu rival", "Waiting for your rival") : !missing.length ? T("¡Listos!", "All set!") : missing.length > 1 ? T("Faltan los dos", "Waiting for both") : T(`Falta ${soloNombre(room.seats.indexOf(missing[0]))}`, `Waiting for ${soloNombre(room.seats.indexOf(missing[0]))}`), room.status === "starting" ? "" : !missing.length && room.seats.length > 1 ? T("Ohara ya casi empieza", "Ohara is about to start") : "");
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com​/juegos", "Go to oharatcg.com​/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: "" , id: "paso" })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], v = room.view;
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "punto" : "puntos"}`, `${p.score} ${p.score === 1 ? "point" : "points"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).map((q) => q.replaceAll(" ", " ")).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  const mia = own && !MIRA, { k: g, c } = v.players[mia ? me() : won.seat], quien = mia ? T("Diste", "You landed") : T(`${room.seats[won.seat].name} dio`, `${room.seats[won.seat].name} landed`), dato = el("p", { textContent: T(`${quien} ${g} ${g === 1 ? "patada" : "patadas"}${c ? `, ${c} en la cara` : ""}`, `${quien} ${g} ${g === 1 ? "kick" : "kicks"}${c ? `, ${c} to the face` : ""}`) });
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 && !MIRA ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), ...(g ? [dato] : []), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("say").hidden = $("top").hidden = $("mandos").hidden = $("big").hidden = true; said = ""; letrero(null); $("cine").classList.remove("on"); fuera(); mundo.limpia(); mundo.clima(0, 1);
  audio.musica("plaza"); audio.volumen(0.26); audio.efecto("gana"); for (let n = 0; n < 9; n++) setTimeout(cuete, n * 560);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
/** Un cuete en el cielo, detrás de la plaza. */
const cuete = () => { const at = V((Math.random() - 0.5) * 11, 5.4 + Math.random() * 3.4, -5), c = CONFETI[Math.floor(Math.random() * 4)]; audio.efecto("cuete"); setTimeout(() => { brillos(at, 28, [c, "#ffffff", "#ffe58a"], { up: 3.4, spread: 6, size: 1, life: 1.3, grav: 3.4 }); mundo.dibujo("aro", at, { de: 0.4, a: 5, vida: 0.4, color: c, alpha: 0.7 }); mundo.grita(0.8); }, 360); };

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!MIRA && !DEMO) acuesta(Boolean(m.lado), T); if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { duelo[i].g.salto(); audio.efecto("entra"); } }); document.body.classList.add("esp"); $("espera").hidden = false; $("mandos").hidden = !juego() || Boolean(m.error); waiting(); return; }
  if (saco) { saco = null; fuera(); mundo.limpia(); } document.body.classList.remove("esp"); $("espera").hidden = true; if (paused() !== quieto) { quieto = paused(); $("pausa").hidden = !quieto || ended; audio.volumen(quieto ? 0.05 : 0.3); }
  const v = m.view, key = `${v.phase}${v.round}·${v.phase === "ronda" ? v.at : ""}`; if (seenPhase !== key) { seenPhase = key; hechos.clear(); phase(v); }
  if (me() >= 0 && v.phase === "juego") { const n = v.players[me()].n; mios = mios.filter((x) => x.n > n && now() - x.t < 2600); num = Math.max(num, n); }
}
function phase(v) {
  if (v.phase === "ronda" || v.phase === "intro") { mios = []; num = 0; vistos.clear(); fuera(); reloj("VS"); mundo.limpia(); } marcador(v, v.phase === "punto" ? v.vs.won : -1);
  if (v.phase !== "juego") { mios = []; quitaLider(); } if (v.phase !== "intro") letrero(null); $("top").hidden = v.phase === "intro"; $("mandos").hidden = !juego() || !(v.phase === "ronda" || v.phase === "juego"); $("mandos").classList.remove("lec"); document.body.classList.remove("lec"); if (v.phase !== "ronda" && v.phase !== "juego") todos(); boton(null);
  audio.musica(v.phase === "juego" ? "duelo" : v.phase === "punto" ? "nada" : "plaza"); audio.volumen({ intro: 0.42, ronda: 0.26, juego: 0.3, punto: 0.2 }[v.phase] ?? 0.2); audio.apura(0);
  if (v.phase === "over") { ended = true; setTimeout(podium, 200); }
}

// ---------- Los tres botones ----------
// ATRÁS (mantén) · BRINCA (toca) · PATADA (en el aire). Uno para cada cosa: con patada y atrás juntos, huir rápido acababa en patadas hacia el rival (dueño 2026-12-31).
const BOTON = { r: "atras", b: "brinca", p: "patada" };
/** Hacia dónde queda "atrás" ahorita: 1 = a la derecha, −1 = a la izquierda (se voltea si se cruzan). */
let huye = -1; const voltea = (p, o) => { const h = o && o.x !== p.x ? (o.x > p.x ? -1 : 1) : -p.f; if (h === huye && voltea.ya) return; huye = h; voltea.ya = true; $("atras").style.setProperty("--ve", -h); if (document.body.classList.contains("teclas")) { $("atras").dataset.k = h < 0 ? "←" : "→"; $("patada").dataset.k = h < 0 ? "→" : "←"; $("brinca").dataset.k = "↑"; } };
/** Se prende lo que sirve en este momento: en el piso ATRÁS y BRINCA; en el aire, PATADA. `p` null = todos normales. */
let botonK = ""; function boton(p, t, o) {
  if (p) voltea(p, o); const piso = p && (p.e === "piso" || p.e === "cae"), ya = Boolean(p) && !piso && R.puede(p, t), key = !p ? "" : `${piso ? "piso" : "aire"}${ya}`; if (key === botonK) return; botonK = key; if (!piso) $("brinca").classList.remove("primero");
  $("patada").classList.toggle("ya", ya); $("patada").classList.toggle("no", Boolean(p) && !ya); $("patada").children[1].textContent = ya ? T("¡PATEA!", "KICK!") : T("PATADA", "KICK"); for (const id of ["atras", "brinca"]) $(id).classList.toggle("no", Boolean(p) && !piso);
}
/** Tocó PATADA en el piso: en vez de explicarle, BRINCA brilla. (Espera tantito, por si tocó los dos casi a la vez.) */
function primero() { clearTimeout(primero.t); primero.t = setTimeout(() => { if (!/^piso/.test(botonK) || $("mandos").hidden) return; const b = $("brinca"); b.classList.remove("primero"); void b.offsetWidth; b.classList.add("primero"); setTimeout(() => b.classList.remove("primero"), 980); }, 190); }
/** Lo que está apretado: dedo o tecla → botón. Mientras ATRÁS siga apretado, cada que caes sale otro brinquito para atrás. */
const dedos = new Map(), aprieta = (a) => [...dedos.values()].includes(a), pinta = () => $("atras").classList.toggle("dale", aprieta("r"));
function toco(a, e, solo = false) {
  if (!solo && a !== "r") { const b = $(BOTON[a]); b.classList.add("dale"); setTimeout(() => b.classList.remove("dale"), 110); } if (a === "p") primero(); const pc = performance.now(), hace = e?.timeStamp > pc - 200 && e.timeStamp <= pc ? pc - e.timeStamp : 0, t = Math.round(now() - hace);
  if (room && !playing() && juego()) { saco?.q.push({ i: me(), a, t: Math.max(t, saco.b.t + 1) }); return; }
  if (!playing() || room.view.phase !== "juego" || !juego() || ended || paused() || est(t)?.fin) return;
  const x = { n: ++num, a, t }; mios.push(x); sala.jugada({ r: room.view.round, n: x.n, a, t }); if (!solo) navigator.vibrate?.(a === "p" ? 12 : 8);
}
/** En cada cuadro, con ATRÁS apretado: si ya estás en el piso, otro brinquito. */
const sigue = (p) => { if (p?.e === "piso" && !p.d && aprieta("r")) toco("r", null, true); };
const pon = (id, a, e) => { if (dedos.get(id) === a) return; dedos.set(id, a); pinta(); toco(a, e); }, suelta = (id) => { if (dedos.delete(id)) pinta(); }, todos = () => { dedos.clear(); pinta(); };
/** El botón más cercano a donde tocó: toda la pantalla cuenta. */
const cual = (x, y) => { let a = "b", d = Infinity; for (const k of ["r", "b", "p"]) { const c = $(BOTON[k]).getBoundingClientRect(), q = Math.hypot(Math.max(c.left - x, 0, x - c.right), Math.max(c.top - y, 0, y - c.bottom)); if (q < d) { d = q; a = k; } } return a; };
const abajo = (e) => { if ((e.pointerType === "mouse" && e.button) || $("mandos").hidden || $("mandos").classList.contains("lec")) return; e.preventDefault(); audio.abrir(); try { $("c").setPointerCapture(e.pointerId); } catch {} pon(e.pointerId, cual(e.clientX, e.clientY), e); };
$("c").addEventListener("pointerdown", abajo); $("mandos").addEventListener("pointerdown", abajo);
// Sin levantar el pulgar se puede pasar de ATRÁS a BRINCA y al revés
addEventListener("pointermove", (e) => { const a = dedos.get(e.pointerId); if (!a || a === "p" || $("mandos").hidden) return; const c = document.elementFromPoint(e.clientX, e.clientY)?.closest?.("#atras,#brinca"), b = c && (c.id === "atras" ? "r" : "b"); if (b && b !== a) pon(e.pointerId, b, e); });
for (const n of ["pointerup", "pointercancel"]) addEventListener(n, (e) => suelta(e.pointerId)); addEventListener("blur", todos); document.addEventListener("visibilitychange", () => document.hidden && todos());
// Con teclado: la flecha hacia tu rival patea y la contraria te aleja; arriba o Espacio brinca
const TECLAS = { Space: "b", ArrowUp: "b", KeyW: "b", ArrowDown: "p", KeyS: "p", KeyJ: "p", KeyK: "p", Enter: "p", ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
addEventListener("keydown", (e) => { let a = TECLAS[e.code]; if (!a || $("mandos").hidden || $("mandos").classList.contains("lec")) return; e.preventDefault(); if (e.repeat) return; if (typeof a === "number") a = a === huye ? "r" : "p"; audio.abrir(); pon(e.code, a, e); });
addEventListener("keyup", (e) => suelta(e.code));
if (matchMedia("(hover:hover) and (pointer:fine)").matches) document.body.classList.add("teclas");
/** Si se fue la señal un momento, lo que toqué se vuelve a mandar en orden (la sala no cuenta dos veces el mismo número). */
setInterval(() => { if (mios.length && !DEMO && playing() && !paused() && now() - mios[0].t > 140) for (const x of mios) sala.jugada({ r: room.view.round, n: x.n, a: x.a, t: x.t }); }, 150);

// ---------- El director ----------
const hechos = new Set(), vistos = new Set();
/** Una vez, cuando `t` pasa por `at` (si se llegó tarde, ya no). */
const pasa = (key, t, at, set = hechos) => { if (t < at || set.has(key)) return false; set.add(key); return t - at < 450; };
/** Una toma. `sig` > 20 = corte de cámara. `piso` = qué tan abajo queda el piso en lo que se ve (0 = hasta abajo). */
let corte = null; const toma = (id, o, sig = 5) => { corte = { id, sig, tilt: 0.1, dist: 14, yaw: 0, piso: null, ...o }; };
const mejor = (ws, hs) => [mix(ws[0], ws[1], k), mix(hs[0], hs[1], k)];
/** La toma de la pelea: siempre los dos completos, con aire arriba para el brinco. `z` = qué tanto se acerca y hacia dónde. */
const pelea = (sig = 6, z = 0, hacia = 0) => { const [a, b] = duelo, d = Math.abs(a.x - b.x), alto = Math.max(...duelo.map((q) => (q.sube ? 2.6 : q.y))), piso = mix(0.19, 0.17, k); toma("pelea", { at: [mix((a.x + b.x) / 2, hacia, z), 0, 0], w: Math.max(mix(4.9, 5.6, k), d + mix(2.1, 2.3, k) + (duelo.some((q) => q.rx < -4 && q.y < 0) ? 1.5 : 0)) * (1 - z * 0.45), h: Math.max(4.5, (alto + 1.95) / (1 - piso)) * (1 - z * 0.4), tilt: mix(0.13, 0.1, k), piso }, sig); };
let empuja = 0;
const base = (d, f = -d.lado) => { d.rx = d.sq = d.vuelta = d.q.pata = 0; d.z = -d.lado * 0.13; d.f = f; d.visible = true; d.anim = "idle"; d.sig = 18; d.gx = f * (PI / 2 - 0.5); d.pieLocal = null; d.plano = 1; d.sube = false; for (const n of VUELTA) d.q[n] = 0; };
/** En guardia, cada quien a su modo: Sanji con las manos quietas, brincando en las puntas; Mr. 2 como bailarín. */
function guardia(d, h, vivo = 1) { const s = Math.sin(h / 150 + d.i * 1.7), c = Math.cos(h / 300 + d.i); d.y = Math.max(0, s) * 0.05 * vivo; if (d.i) Object.assign(d.q, { lean: 0, legs: 0.35, muslo: 0, twist: c * 0.12, roll: c * 0.05, cab: 0, brL: 0.95 + s * 0.12, brR: 0.95 - s * 0.12 }); else Object.assign(d.q, { lean: 0.1, legs: 0.62, muslo: 0, twist: 0.1 + c * 0.05, roll: 0, cab: 0, brL: 0.1, brR: 0.1 }); }
/** La pierna estirada hacia un punto del mundo. `kk` 0–1. */
const estira = (d, x, y, kk = 1) => { d.q.pata = kk; d.pieV.set(x, y, d.z + 0.2); };
/** La patada en picada: todo el cuerpo hecho para atrás y el pie por delante. */
function enPicada(d, t) { d.rx = -0.62; d.sig = 40; Object.assign(d.q, { lean: -0.2, legs: 0, muslo: -0.7, twist: 0, roll: 0, cab: 0.35, brL: d.i ? 1.3 : 0.55, brR: d.i ? 1.3 : 0.55 }); estira(d, d.x + d.f * (R.PIE[0] - 0.02), d.y + R.PIE[1] + Math.sin(t / 22) * 0.012); }

/** Cuánto tarda en verse la patada que le das al OTRO: si se quitó y viene en camino por internet, alcanza a llegar. Lo tuyo se ve al instante. */
const DUDA = 120, tarda = (i) => (i === me() && juego() ? 0 : juego() ? DUDA : 0), yo = (i) => i === me() && juego();
let pasito = 0.016;
/** Dónde se ve `d`: lo de las reglas; si el internet lo corrige, se acomoda rápido en vez de brincar. */
function sitio(d, b, t) {
  const p = b.p[d.i], vuela = !b.fin && p.e !== "piso" && p.e !== "cae", e = vuela ? clamp((t - b.t) / 1000, 0, 0.012) : 0, x = p.x + p.vx * e, y = Math.max(0, p.y + p.vy * e);
  if (d.px !== null) { const lim = pasito * 15 + 0.22; if (Math.abs(x - d.px) > lim) d.ex += d.px - x; if (Math.abs(y - d.py) > lim + pasito * 4) d.ey += d.py - y; } d.px = x; d.py = y; const c = Math.exp(-pasito * 13); d.ex *= c; d.ey *= c; d.x = x + d.ex; d.y = Math.max(0, y + d.ey);
}
/** Cómo está `d` según las reglas a la hora `t`. */
function pose(d, b, t, N) {
  const p = b.p[d.i], u = t - p.t0; base(d, p.f); guardia(d, t, p.e === "piso" ? 1 : 0); const alza = d.y; sitio(d, b, t); d.g.cara("cat", 0.2);
  if (p.e === "piso") { d.y += alza; const cayo = b.ev.findLast((x) => x.k === "cae" && x.i === d.i && !x.patada); if (cayo && t - cayo.t < 130) d.sq = 0.3 * (1 - (t - cayo.t) / 130); return; }
  if (p.e === "aire") { d.sube = p.vy > 0; const sube = clamp(p.vy / 9, -1, 1); d.sig = 30; d.sq = u < 70 ? 0.3 * (1 - u / 70) : -0.16 * Math.abs(sube); Object.assign(d.q, { lean: 0.08 * sube, legs: 0.15, muslo: -0.75 + 0.35 * sube, twist: 0, roll: 0, cab: 0.15, brL: d.i ? 1.45 : 0.75, brR: d.i ? 1.45 : 0.75 }); if (d.i) d.vuelta = -d.f * PI * 2 * suave(u / (430 / N.k)); return; }
  if (p.e === "patea") { d.g.cara("happy", 0.2); return enPicada(d, t); }
  if (p.e === "atras") { d.sig = 30; d.sq = u < 60 ? 0.25 * (1 - u / 60) : -0.05; Object.assign(d.q, { lean: 0.42, legs: 0.5, muslo: -0.35, twist: 0, roll: 0, cab: -0.2, brL: 0.7, brR: 0.7 }); return; }
  if (p.e === "cae") { const a = 1 - clamp(u / N.cae); d.sig = 34; d.sq = 0.62 * a; Object.assign(d.q, { lean: 0.45 * a, legs: 0.5 + 0.7 * a, muslo: 0, twist: 0, roll: 0, cab: -0.2 * a, brL: 0.9 * a, brR: 0.9 * a }); d.g.cara("ouch", 0.15); return; }
  if (p.e === "rebote") { const a = clamp(u / (520 / N.k)); d.sig = 40; d.rx = -PI * 2 * sale(a * 0.9 + 0.1 * a); Object.assign(d.q, { lean: 0.2, legs: 0.2, muslo: -0.9, twist: 0, roll: 0, cab: 0.2, brL: 0.6, brR: 0.6 }); d.g.cara(a < 0.5 ? "ouch" : "cat", 0.15); }
}
/** Lo que se ve cuando la patada conecta en (x, y). */
function pum(at, { cara = false, ko = false, mio = false, cisne = false } = {}) {
  mundo.dibujo("fuerte", V(at.x, at.y, -0.8), { de: 1.2, a: ko ? 3.4 : 2.7, vida: 0.28 }); mundo.dibujo("rayas", at, { de: 2.6, a: 6.6, vida: 0.24, detras: false }); mundo.dibujo("aro", at, { de: 0.5, a: 4, vida: 0.28, detras: false, color: cara ? "#ffd23a" : "#fff" }); mundo.saltan("estrellita", at, cara ? 9 : 6, { fuerza: 4.2 }); if (cisne) mundo.saltan("pluma", at, 8, { fuerza: 3, size: 0.42, cae: 2.4, vida: 0.9 });
  brillos(at, 18, ["#ffd23a", "#ffffff", "#ff8a2a"], { up: 3, spread: 4.6, size: 0.36, life: 0.45 }); audio.efecto(ko ? "nocaut" : cara ? "cara" : "pega"); shake = Math.max(shake, mio ? 1.4 : 1.15); empuja = Math.max(empuja, 0.08); rayas(0.5, 240); if (mio) { destello(0.34, 190, "#ff3a2a"); navigator.vibrate?.([50, 20, 60]); } mundo.grita(1);
}
/** La ronda completa como va a la hora `t`: gente y efectos (cada uno una sola vez). `clave` = de quién son los efectos. */
function dibuja(b, t, dt, N, { clave = room.view.round, muda = false } = {}) {
  const id = (s) => `${clave}·${s}`; for (const d of duelo) pose(d, b, t, N); const letra = (...a) => (muda ? null : pop(...a)); // en la jugada de muestra solo se lee la explicación
  for (const d of duelo) { const p = b.p[d.i]; if (p.e === "patea" && !b.fin && performance.now() > (d.estela ?? 0)) { d.estela = performance.now() + 34; const pie = V(d.x + d.f * R.PIE[0], d.y + R.PIE[1], 0.15); mundo.dibujo("tajo", pie, { de: 0.95, a: 0.5, vida: 0.2, giro: d.f > 0 ? -0.72 : PI + 0.72, color: d.i ? "#2fa4e6" : "#ff7a1f", alpha: 0.9 }); if (d.i && Math.random() < 0.4) mundo.dibujo("pluma", pie, { de: 0.3, a: 0.24, vida: 0.7, gira: 5, v: V(-d.f * 1.4, 1.2 + Math.random(), 0), cae: 2 }); } }
  for (const x of b.ev) {
    const d = duelo[x.i]; if (!pasa(id(`${x.n}${x.k}`), t, x.t + (x.k === "choque" ? tarda(1 - me()) : 0), vistos)) continue; const piso = V(x.x, 0.06, 0.25);
    if (x.k === "brinca") { audio.efecto("brinca", d.i ? 1.25 : 1); mundo.humo(piso, 4, { size: 0.5, up: 0.3, spread: 2, vida: 0.36 }); }
    if (x.k === "patea") { audio.efecto(d.i ? "cisne" : "patea"); mundo.dibujo("aro", V(x.x - d.f * 0.2, x.y + 0.7, 0), { de: 0.3, a: 1.6, vida: 0.2, alpha: 0.7 }); }
    if (x.k === "atras") { audio.efecto("atras"); mundo.humo(piso, 3, { size: 0.45, up: 0.3, spread: 1.4, vida: 0.32, hacia: V(d.f * 1.6) }); }
    if (x.k === "cae") { audio.efecto(x.patada ? "pisada" : "piso"); mundo.humo(piso, x.patada ? 6 : 2, { size: x.patada ? 0.62 : 0.4, up: 0.35, spread: 1.8, vida: 0.4, hacia: x.patada ? V(d.f * 1.5) : null }); if (x.patada) shake = Math.max(shake, 0.28); }
    if (x.k === "choque") { const at = V(x.x, x.y + R.PIE[1], 0.3); audio.efecto("choque"); shake = Math.max(shake, 0.8); mundo.dibujo("choque", at, { de: 0.9, a: 2.7, vida: 0.26, detras: false }); mundo.dibujo("aro", at, { de: 0.4, a: 3.4, vida: 0.28, detras: false }); mundo.saltan("estrellita", at, 5); mundo.grita(0.9); letra(() => a1.set(x.x, x.y + 1.5, 0), "sena choca", T("¡Pie contra pie!", "Foot to foot!"), 620); }
  }
}

// ---------- Quién va ganando la raya ----------
let lider = null; const quitaLider = () => { lider?.e.remove(); lider = null; };
/** En los últimos segundos: la raya se prende del color de quien está más cerca, y se le dice. */
function raya(b, quedan) {
  const on = !b.fin && quedan <= 5, c = on ? R.cerca(b) : -1; mundo.raya(on ? 1 : 0, c >= 0 ? duelo[c].color : "#ffd23a"); mundo.dorado(on ? 1 : 0); if (!on || c < 0) return quitaLider();
  if (lider?.c === c) return; quitaLider(); const e = el("div", { className: "sena mide si" }, yo(c) ? T("Vas ganando", "You're ahead") : T("Va ganando", "Ahead")); e.at = () => a1.set(duelo[c].x, duelo[c].y + 2.35, 0); $("pops").append(e); lider = { c, e };
}

// ---------- Practicar mientras llegan los demás ----------
let saco = null;
function practica(h, dt) {
  if (!saco) { saco = { b: R.empieza(h, 1), q: [], bot: leccion < PASOS.length ? { piensa: () => null } : crearBot({ level: 1, brinca: 1900, ve: 600, tino: 0.3 }), id: `saco${Math.round(h)}` }; vistos.clear(); for (const d of duelo) d.px = null; } const s = saco, otro = 1 - me(), a = s.bot.piensa(s.b, otro, h); if (a && s.fin === undefined) s.q.push({ i: otro, a, t: h });
  if (s.fin === undefined) { s.b = R.cuenta(s.b, s.q.sort((x, y) => x.t - y.t), h); s.q = []; s.b.lim = h + 60_000; dibuja(s.b, h, dt, R.NIVEL[1], { clave: s.id }); if (s.b.fin) { s.fin = h; const f = s.b.fin; pum(V(f.x, f.y, 0.3), { cara: f.cara, mio: yo(f.pierde), cisne: f.pierde === 0 }); pop(() => a1.set(f.x, f.y + 1.7, 0), "sena punto", yo(f.pierde) ? T("¡Te dio!", "Got you!") : T("¡Le diste!", "You got it!"), 900); } }
  else { const u = h - s.fin; dibuja(s.b, s.b.fin.t, dt, R.NIVEL[1], { clave: s.id }); if (u > 240) sacaVolando(duelo[s.b.fin.pierde], s.b, u - 240, dt); if (u > 1700) { saco = null; destello(0.5, 240, "#fff3cf"); return; } }
  pelea(5); if (s.fin === undefined) sigue(s.b.p[me()]); boton(s.b.p[me()], h, s.b.p[otro]); $("mandos").classList.add("va"); clase(s.b);
}

/** La práctica, un botón a la vez: brilla el que sigue y, al hacerlo, pasa al otro. */
let leccion = 0, brillo = 0; const PASOS = [["b", "brinca", "Toca BRINCA", "Tap JUMP"], ["p", "patea", "Brinca y, en el aire, toca PATADA", "Jump and, in the air, tap KICK"], ["r", "atras", "Mantén ATRÁS para alejarte", "Hold BACK to get away"]];
function clase(b) {
  const p = PASOS[leccion]; if (p && b.ev.some((x) => x.i === me() && x.k === p[1] && x.n > (clase.n?.b === saco?.id ? clase.n.n : 0))) { leccion++; audio.efecto("ficha"); clase.n = { b: saco?.id, n: b.n }; brillo = 0; }
  const q = PASOS[leccion], e = $("paso"), text = q ? `${leccion + 1} ${T("de", "of")} ${PASOS.length} · ${T(q[2], q[3])}` : T("¡Eso es todo! Mientras más alto patees, más lejos llegas.", "That's it! The higher you kick from, the farther you go."); if (e && e.textContent !== text) e.textContent = text;
  if (!q || performance.now() < brillo) return; brillo = performance.now() + 1500; const c = $(leccion === 1 && /^piso/.test(botonK) ? "brinca" : BOTON[q[0]]); c.classList.remove("primero"); void c.offsetWidth; c.classList.add("primero"); setTimeout(() => c.classList.remove("primero"), 980);
}

// ---------- Tomas ----------
const LEMA = [["Un cocinero nunca pelea con las manos", "A cook never fights with his hands"], ["¡Un, dos, tres… giro!", "One, two, three… spin!"]];
/** Festeja a su modo. */
const festeja = (d, ms, anim = "cheer") => { d.anim = anim; d.g.cara("happy", 0.3); d.gx = d.f * 0.3; d.y = 0; };
/** Quien recibió la patada sale volando para atrás, cae de espaldas y se para. `u` = ms desde que salió. */
function sacaVolando(d, b, u, dt, ms = performance.now()) {
  const p = b.p[d.i], w = b.p[1 - d.i].f, x0 = p.x, x1 = clamp(x0 + w * 3.3, -7, 7), a = clamp(u / 640), c = clamp((u - 640) / 300), lev = tramo(u, 2250, 2650); base(d, -w); d.px = null; d.gx = -w * (PI / 2 - 0.5); d.x = mix(x0, x1, sale(a) * 0.86 + 0.14 * clamp(u / 940)); d.g.cara(u < 700 ? "ouch" : lev < 1 ? "stars" : "open", 0.3); d.sig = 40;
  Object.assign(d.q, { lean: 0, legs: 0.4, muslo: a < 1 ? -0.7 : -0.35, twist: 0, roll: 0, cab: 0, brL: 1.2, brR: 1.2 }); d.rx = lev < 1 ? mix(-PI * 0.5 - (1 - sale(a)) * -PI * 0.5 - PI * 2 * sale(a), -PI * 2, lev) : 0; const lona = -0.34; d.y = a < 1 ? mix(p.y, lona, a) + Math.sin(a * PI) * 1.25 : lev < 1 ? mix(lona + Math.sin(c * PI) * 0.4, 0, lev) : 0; if (lev >= 1) guardia(d, ms);
  if (pasa(`${room?.view?.round ?? "s"}·cayo${b.fin.t}`, u, 640, vistos)) { audio.efecto("cae"); shake = Math.max(shake, 0.8); mundo.humo(V(x1, 0.1, 0.4), 11, { size: 0.95, spread: 3.2, vida: 0.7, cerca: 0.6 }); }
  if (u > 800 && lev <= 0 && ms > (sacaVolando.r ?? 0)) { sacaVolando.r = ms + 190; const g = ms / 300; mundo.dibujo("estrellita", V(d.x + w * 0.85 + Math.cos(g) * 0.5, 1.0 + Math.sin(g) * 0.1, Math.sin(g) * 0.4 + 0.3), { de: 0.28, a: 0.32, vida: 0.36, gira: 3, detras: false }); }
}

function intro(v, t, ms, dt) {
  const { ciudad, vivi: vi, entra, cara } = R.TOMAS; $("cine").classList.add("on"); say(""); let h = t; for (const d of duelo) { base(d); d.x = d.lado * R.LADO; guardia(d, ms); d.visible = false; d.px = null; }
  if (t < ciudad) { // Alubarna: desde el reloj de la torre hasta la plaza
    const e = suave(t / ciudad); vivi.anima("wave"); toma("ciudad", { at: [0, mix(9.6, 1.9, e), mix(-9, -1.5, e)], yaw: mix(0.42, 0.02, e), tilt: mix(-0.06, 0.12, e), dist: mix(24, 19, e), w: mix(mix(8, 7.4, e), mix(16, 13, e), k), h: mix(8.4, 7, e) }, 30); letrero(t > 420 && t < ciudad - 220 ? "titulo" : null, () => el("div", { id: "titulo" }, el("span", { textContent: T("Alubarna, reino de Alabasta", "Alubarna, Kingdom of Alabasta") }), el("b", { textContent: T("Duelo de patadas", "Kick Duel") }))); if (pasa("titulo", t, 420)) { audio.efecto("titulo"); mundo.campana(); } if (pasa("gr", t, 1500)) mundo.grita(1); return;
  }
  h -= ciudad; if (h < vi) { // Vivi y Karoo, en su balcón
    const z = suave(h / vi); letrero(h > 200 && h < vi - 160 ? "vivi" : null, () => { const f = el("div", { className: "ficha" }, el("div", {}, el("small", { textContent: T("Presenta el duelo", "Hosting the duel") }), nombre("Vivi"))); f.style.setProperty("--c", "#2f86bd"); audio.efecto("ficha"); return f; }); vivi.anima(h < 1500 ? "wave" : "cheer"); vivi.cara("happy", 0.3); toma("vivi", { at: [mix(0.75, 0.4, z), BALCON.y + 0.95, BALCON.z], yaw: mix(-0.3, 0.05, z), tilt: mix(-0.03, 0.04, z), dist: 8, w: mix(3.3, 6, k), h: mix(3.2, 2.9, k), baja: 0.13 }, 30); if (pasa("vi", h, 60)) audio.efecto("hola"); if (pasa("ka", h, 700)) { audio.efecto("cuac"); mundo.brincaKaroo(); } if (pasa("vi2", h, 1350)) { vivi.salto(); big(T("¡Una patada es un punto!", "One kick is one point!"), 1.9, "cielo largo"); audio.efecto("puf"); } return;
  }
  h -= vi; if (h < entra * 2) { // Cada quien llega de una patada
    const i = h < entra ? 0 : 1, e = h - i * entra, d = duelo[i], id = `e${i}`, cae = clamp(e / 520), z = tramo(e, 520, entra), [w, a] = mejor([3.3, 6.2], [3.8, 3.4]); vivi.anima("idle"); for (const q of duelo) q.visible = q.i <= i;
    if (cae < 1) { d.x = mix(d.lado * 8.4, d.lado * R.LADO, cae); d.y = (1 - cae) * 5; enPicada(d, ms); d.g.cara("happy", 0.3); } else if (e < 900) { d.sq = 0.7 * Math.exp(-(e - 520) / 100); d.g.cara("cat", 0.3); }
    else { const u = e - 900; d.gx = d.f * mix(1.0, 0.5, tramo(u, 1050, 1300)); d.g.cara(i ? "happy" : "cat", 0.3); if (i) { const g = suave(u / 1150); d.vuelta = d.f * PI * 6 * g; d.q.brL = d.q.brR = 1.5; if (g < 1) { d.q.pata = 1; d.pieLocal = V(-0.1, 0.95, 1.15); d.y = Math.sin(clamp(u / 1150) * PI) * 0.25; } } else { const n = Math.floor(u / 330), q = (u % 330) / 330; if (n < 3) { const s = Math.sin(clamp(q * 1.25) * PI); d.q.pata = s > 0.15 ? 1 : 0; estira(d, d.x + d.f * mix(0.5, 1.12, s), d.y + [0.7, 1.25, 1.75][n] * mix(0.7, 1, s), s > 0.15 ? 1 : 0); d.rx = -0.3 * s; d.q.cab = 0.2 * s; } }
      if (!i) for (const n of [0, 1, 2]) if (pasa(`${id}k${n}`, e, 960 + n * 330)) { audio.efecto("patea", 1 + n * 0.12); mundo.dibujo("tajo", V(d.x + d.f * 1.0, [0.7, 1.25, 1.75][n], 0.4), { de: 0.8, a: 1.7, vida: 0.24, giro: d.f > 0 ? 0.3 : PI - 0.3, color: "#ffe9a0", detras: false }); } if (i && pasa(`${id}g`, e, 930)) audio.efecto("cisne"); if (i && e < 2000 && ms > (intro.p ?? 0)) { intro.p = ms + 90; mundo.dibujo("pluma", V(d.x + (Math.random() - 0.5) * 1.6, 1.1 + Math.random() * 0.6, 0.4), { de: 0.34, a: 0.26, vida: 0.9, gira: 5, v: V((Math.random() - 0.5) * 3, 1.2, 0), cae: 2 }); } }
    if (e < 900) toma(`${id}a`, { at: [mix(d.lado * 4.2, d.x, cae), mix(2.4, 1.15, cae), 0], yaw: d.lado * 0.22, tilt: 0.05, dist: 12, w: w * 1.6, h: a * 1.4 }, 30); else toma(`${id}b`, { at: [d.x + d.f * 0.25, 1.12, 0], yaw: d.lado * mix(0.34, 0.12, z), tilt: mix(-0.02, 0.03, z), dist: 9, w: w * mix(1.05, 0.95, z), h: a * mix(0.98, 0.9, z), baja: mix(0.13, 0.3, k) }, 30);
    if (pasa(`${id}s`, e, 40)) audio.efecto(i ? "cisne" : "patea"); if (pasa(`${id}c`, e, 520)) { audio.efecto("cae"); shake = 0.9; mundo.grita(0.9); mundo.humo(V(d.x, 0.1, 0.5), 12, { size: 0.9, up: 0.5, spread: 3, vida: 0.7, cerca: 0.5 }); }
    letrero(e > 860 && e < entra - 160 ? id : null, () => { const f = el("div", { className: `ficha${i ? " d" : ""}` }, el("div", { className: "foto" }, ...foto(room.seats[i])), el("div", {}, el("small", { textContent: `${QUIEN[i][1]} · ${T(...LEMA[i])}` }), nombre(room.seats[i].name))); f.style.setProperty("--c", d.color); audio.efecto("ficha"); return f; }); return;
  }
  h -= entra * 2; for (const d of duelo) d.visible = true;
  if (h < cara) { // Frente a frente, pie contra pie
    const z = suave(h / cara), va = tramo(h, 180, 380); toma("cara", { at: [0, 1.1, 0], yaw: mix(-0.16, 0, z), tilt: 0.04, dist: 12, w: mix(4.4, 7, k) * mix(1.06, 0.94, z), h: mix(3.3, 3, k) }, 30); for (const d of duelo) { d.x = d.lado * mix(1.5, 1.22, va); d.gx = d.f * (PI / 2 - 0.5); d.g.cara("cat", 0.3); d.rx = -0.3 * va; d.q.cab = 0.2; d.y = 0; estira(d, d.lado * 0.17 + Math.sin(ms / 11 + d.i) * 0.012 * va, 1.0, va > 0.1 ? 1 : 0); }
    letrero(h > 350 && h < cara - 200 ? "vs" : null, () => { const f = el("div", { id: "vs" }, ...[0, 1].map((i) => { const q = el("div", { className: "n" }, nombre(room.seats[i].name)); q.style.setProperty("--c", duelo[i].color); return q; })); f.insertBefore(el("div", { className: "v", textContent: "VS" }), f.lastChild); return f; }); if (pasa("vs", h, 350)) { audio.efecto("vs"); audio.efecto("choque"); destello(0.6, 260); shake = 0.9; mundo.grita(1); mundo.dibujo("choque", V(0, 1, 0.4), { de: 0.8, a: 2.8, vida: 0.3, detras: false }); } if (h > 380 && ms > (intro.r ?? 0)) { intro.r = ms + 100; mundo.dibujo("brillo", V((Math.random() - 0.5) * 0.3, 1 + (Math.random() - 0.5) * 0.4, 0.4), { de: 0.2, a: 0.9 + Math.random() * 0.8, vida: 0.16, color: Math.random() < 0.5 ? "#ffd23a" : "#ffffff", detras: false }); } return;
  }
  h -= cara; letrero(null); // Una jugada de muestra, hecha con las reglas de verdad y con TUS botones apretándose solos: brinca y patea; ATRÁS apretado, y el que falló queda vendido
  const dos = h >= DOS, u = h - (dos ? DOS : 0), n = dos ? 1 : 0; const jug = juego(), tu = jug && me() === 1 ? 1 : 0; if (!saca) saca = [R.LADO, 1.9].map((l) => R.empieza(0, 1, l)); const b = R.cuenta(saca[n], tu ? MUESTRA[n].map((x) => ({ ...x, i: 1 - x.i })) : MUESTRA[n], u); if (pasa(`mm${n}`, u, 0)) { vistos.clear(); if (dos) destello(0.8, 300, "#fff3cf"); }
  const f = b.fin; dibuja(b, f ? f.t : u, dt, R.NIVEL[1], { clave: `m${n}`, muda: true }); if (f && u > f.t) { if (pasa(`mp${n}`, u, f.t)) pum(V(f.x, f.y, 0.3), { cara: f.cara }); if (u > f.t + 200) { sacaVolando(duelo[f.pierde], b, u - f.t - 200, dt, ms); const w = duelo[1 - f.pierde]; base(w, b.p[w.i].f); w.x = b.p[w.i].x; festeja(w, ms); } } if (jug) { $("cine").classList.remove("on"); document.body.classList.add("lec"); $("mandos").hidden = false; $("mandos").classList.add("lec"); boton(f ? null : b.p[tu], u, b.p[1 - tu]); for (const [a, de, hasta] of [["r"], ["b"], ["p"]].map(([a]) => [a, ...(DEDO[n].find((x) => x[0] === a && u >= x[1] && u < x[2]) ?? []).slice(1)])) $(BOTON[a]).classList.toggle("dale", de !== undefined && u < hasta); } pelea(u < 60 ? 40 : 5);
  if (pasa("m1", h, 60)) big(T("Toca BRINCA…", "Tap JUMP…"), 0.95, "abajo"); if (pasa("m2", h, 1000)) big(T("…y en el aire, PATADA", "…and in the air, KICK"), 1.7, "abajo largo"); if (pasa("m3", h, DOS + 120)) big(T("Mantén ATRÁS y te alejas", "Hold BACK to get away"), 2.2, "abajo largo"); if (pasa("m4", h, DOS + 2420)) big(T("¡Falló! Ahora tú", "They missed! Your turn"), 1.9, "abajo largo");
}
/** Qué botón se ve apretado en cada jugada: [botón, desde, hasta]. */
const DEDO = [[["b", 400, 640], ["p", 960, 1240], ["b", 1750, 1990], ["p", 2250, 2530]], [["r", 720, 2050], ["b", 2650, 2890], ["p", 2990, 3300]]];
let saca = null; const DOS = 4000, MUESTRA = [[[0, "b", 450], [0, "p", 1010], [0, "b", 1800], [0, "p", 2300]], [[1, "b", 600], [1, "p", 950], [1, "b", 1650], [1, "p", 2050], [0, "r", 780], [0, "r", 1370], [0, "b", 2700], [0, "p", 3040]]].map((q) => q.map(([i, a, t]) => ({ i, a, t })).sort((x, y) => x.t - y.t));

function ronda(v, t, ms, dt) {
  $("cine").classList.remove("on"); say(""); if (pasa("limpia", t, 0)) { destello(v.round === 1 ? 1 : 0.6, 360, "#fff3cf"); mundo.limpia(); for (const d of duelo) { d.g.cara("open"); d.primera = true; } } vivi.anima("idle"); for (const d of duelo) { base(d); d.x = d.lado * (v.juntos ? R.JUNTOS : R.LADO); d.px = null; d.ex = d.ey = 0; guardia(d, ms); } pelea(t < 60 ? 40 : 6);
  const punto = v.players.some((p) => p.w === v.meta - 1), todos = v.players.every((p) => p.w === v.meta - 1); $("mandos").classList.add("va"); reloj(String(R.LIMITE / 1000)); if (juego()) boton({ e: "piso", x: duelo[me()].x, f: duelo[me()].f }, 0, duelo[1 - me()]);
  if (pasa("r", t, 140)) { audio.efecto("ronda"); mundo.grita(0.7); big(todos ? T("¡Punto final!", "Final point!") : v.juntos ? T("¡Más cerca!", "Closer!") : punto ? T("¡Punto para ganar!", "Match point!") : T(`Ronda ${v.round}`, `Round ${v.round}`), v.round === 1 ? 2.2 : 1.45, "arriba", v.round === 1 ? T(`A ${v.meta} puntos. Si se acaba el tiempo, gana quien esté más cerca de la raya`, `First to ${v.meta}. If time runs out, whoever is closer to the line wins`) : ""); }
}
function partida(v, t, ms, dt) {
  $("cine").classList.remove("on"); $("mandos").classList.add("va"); const h = now(), N = R.NIVEL[v.level], b = est(h), f = b.fin; if (pasa("ya", t, 0)) { audio.efecto("ya"); big(T("¡YA!", "GO!"), 0.6, "arriba"); }
  const quedan = Math.max(0, Math.ceil((b.lim - h) / 1000)); reloj(String(quedan), "", quedan <= 5 ? "prisa" : ""); if (quedan <= 5 && quedan > 0 && !f && pasa(`tic${quedan}`, t, 0)) audio.efecto("tic", quedan <= 3 ? 1 : 0); if (quedan === 5 && !f && pasa("cerca", t, 0)) { audio.efecto("raya"); big(T("¡Acércate a la raya!", "Get close to the line!"), 1.2, "arriba largo"); } audio.apura(clamp((9 - quedan) / 7)); vivi.anima(quedan <= 5 ? "cheer" : "idle");
  if (juego()) { if (!f) sigue(b.p[me()]); boton(f ? null : b.p[me()], h, b.p[1 - me()]); } raya(b, quedan);
  if (f && f.como === "patada" && h > f.t + tarda(f.pierde)) return remate(b, h - f.t - tarda(f.pierde), ms, dt, N); dibuja(b, h, dt, N); pelea(6);
}
/** La patada que da el punto: todo se detiene un momento con el pie en la cara. */
const PUM = 460;
function remate(b, u, ms, dt, N) {
  const { fin } = b, L = duelo[fin.pierde], W = duelo[1 - fin.pierde], at = V(fin.x, fin.y, 0.3); dibuja(b, fin.t + tarda(fin.pierde), dt, N); if (pasa(`${room.view.round}·fin`, u, 0, vistos)) { fuera(); quitaLider(); negativo(60); destello(0.6, 190); pum(at, { cara: fin.cara, mio: yo(fin.pierde), cisne: W.i === 1 }); }
  L.g.cara("ouch", 0.3); L.sq = 0.26 + Math.sin(ms / 13) * 0.05; L.x += Math.sin(ms / 8) * 0.035; L.q.lean = -0.35; L.q.cab = fin.cara ? -0.6 : 0.3; W.g.cara("happy", 0.3); if (Math.floor(u / 75) !== remate.r) { remate.r = Math.floor(u / 75); mundo.dibujo("fuerte", V(at.x, at.y, -0.8), { de: 1.7 + Math.random() * 0.5, a: 2.3, vida: 0.12 }); } mundo.raya(0); mundo.dorado(0); pelea(12, 0.5 + 0.14 * clamp(u / PUM), fin.x);
}
const lema = ({ vs: { como, cara } }) => (como === "raya" ? T("Quedó más cerca de la raya", "Closer to the line") : como === "volado" ? T("Se lo dio la moneda de Vivi", "Vivi's coin decided") : cara ? T("¡En plena cara!", "Right in the face!") : T("¡Qué patadón!", "What a kick!"));
function punto(v, t, ms, dt) {
  const { won, como, fin } = v.vs, b = v.base, N = R.NIVEL[v.level], pat = como === "patada"; $("cine").classList.remove("on"); $("mandos").classList.remove("va"); boton(null); mundo.dorado(0); if (pat && t < PUM) { reloj($("rally").children[0].textContent); return remate(b, t, ms, dt, N); }
  if (!pat) return medir(v, t, ms, dt); const u = t - PUM, W = duelo[won], L = duelo[1 - won], w = b.p[won].f; mundo.raya(0); vivi.anima("cheer");
  // Quien pateó cae parado y festeja
  { const p = b.p[won], c = clamp(u / 260); base(W, w); W.px = null; W.x = p.x + w * 0.25 * sale(c); W.y = p.y * (1 - c * c); if (c < 1) { Object.assign(W.q, { muslo: -0.5, brL: 1, brR: 1 }); W.g.cara("happy", 0.4); } else { festeja(W, ms, u > 900 ? "cheer" : "idle"); W.sq = 0.4 * Math.max(0, 1 - (u - 260) / 160); } }
  if (pasa("pum", u, 0)) { shake = 1.5; audio.efecto("vuela"); marcador(v); gana(won); rayas(0.7, 360); if (yo(L.i)) navigator.vibrate?.([80, 30, 160]); if (won === 1 && fin) mundo.brincaKaroo(); } mundo.grita(u < 1500 ? 1 : 0.4);
  if (!fin) { sacaVolando(L, b, u, dt, ms); if (pasa("dice", u, 380)) dice(v); pelea(5); return; }
  // La última: vuela hasta la casa de enfrente y deja su hoyo en la pared; y por fin llueve en Alabasta
  const p0 = b.p[L.i], H = 900, side = w, wx = side * PARED.x; base(L, -w); L.px = null; L.g.cara("ouch", 0.4);
  if (u < H) { const q = u / H; L.x = mix(p0.x, wx, q); L.z = mix(0, PARED.z + 0.4, q); L.y = mix(p0.y, PARED.y - 0.8, q) + Math.sin(q * PI) * 1.7; L.rx = -q * PI * 6; Object.assign(L.q, { legs: 0.6, brL: 1.4, brR: 1.4 }); if (ms > (punto.h ?? 0)) { punto.h = ms + 42; mundo.dibujo("arena", V(L.x, L.y + 0.7, L.z), { de: 0.5, a: 1.5, vida: 0.6 }); } }
  else { const e = u - H, s = Math.exp(-e / 160); L.x = wx + Math.sin(ms / 13) * 0.05 * s; L.z = PARED.z + 0.14; L.y = PARED.y - 0.78; L.gx = 0; L.giro = 0; L.plano = 0.42; L.sq = 0.35 * s; L.anim = "panic"; L.g.cara(e > 500 ? "stars" : "ouch", 0.3); mundo.hoyo(side); if (e > 500 && ms > (punto.s ?? 0)) { punto.s = ms + 200; const g = ms / 280; mundo.dibujo("estrellita", V(wx + Math.cos(g) * 0.7, PARED.y + 1.25 + Math.sin(g) * 0.1, PARED.z + 0.9), { de: 0.3, a: 0.34, vida: 0.38, gira: 3, detras: false }); } }
  if (pasa("pared", u, H)) { const at = V(wx, PARED.y + 0.2, PARED.z + 0.5); audio.efecto("pared"); shake = 1.9; destello(0.6, 200); mundo.dibujo("fuerte", at, { de: 1.8, a: 5, vida: 0.32, detras: false }); mundo.humo(at, 16, { size: 1.7, spread: 5, up: 1.6, vida: 1.1, cerca: 1 }); mundo.saltan("piedra", at, 12, { fuerza: 5, size: 0.46, cae: 11, vida: 0.9 }); pop(() => a1.set(wx, PARED.y + 2, PARED.z), "sena punto", T("¡CATAPUM!", "KABOOM!"), 900); mundo.grita(1); }
  const S = 3100; if (u < S) { const z = tramo(u, 40, H - 60); toma("vuela", { at: [mix((p0.x + W.x) / 2, wx - side * 0.7, z), mix(1.3, PARED.y - 0.1, z), mix(0, PARED.z, z)], tilt: mix(0.1, 0.03, z), dist: mix(14, 15, z), w: mix(mix(5, 7.4, k), mix(4.8, 8, k), z), h: mix(4, 4.4, z) }, u < 40 ? 20 : 9); return; }
  const e = u - S, [w1, h1] = mejor([3.6, 6.8], [4.1, 3.6]), aleja = tramo(e, 4300, 6300); base(W, w); W.px = null; W.x = 0; W.z = 0.4; festeja(W, ms, e > 1500 ? "dance" : "cheer"); W.gx = 0.1; vivi.anima("dance"); mundo.clima(e > 900 && e < 4700 ? 1 : 0, e > 4900 ? 1 : 0); if (e > 900 && e < 1500) W.g.cara("open", 0.3);
  toma("gana", { at: [0, mix(1.3, 3.9, aleja), mix(0, -2, aleja)], yaw: mix(0.26, 0, tramo(e, 0, 3000)), tilt: mix(-0.02, 0.03, aleja), dist: mix(10, 17, aleja), w: mix(w1, mix(6.6, 13, k), aleja), h: mix(h1, 10.4, aleja), baja: 0.13 * (1 - aleja) }, 30);
  if (pasa("fin", e, 60)) { mundo.hoyo(null); destello(0.7, 260); audio.efecto("puf"); mundo.humo(V(0, 0.4, 0.8), 7, { size: 0.9, spread: 2, vida: 0.5 }); big(yo(won) ? T("¡Ganaste!", "You win!") : T(`¡Gana ${soloNombre(won)}!`, `${soloNombre(won)} wins!`), 4, "abajo fin", lema(v)); audio.efecto("punto"); audio.musica("plaza"); mundo.papeles(V(0, 3.4, 0), 30, { fuerza: 2 }); } if (pasa("tr", e, 850)) audio.efecto("truena"); if (pasa("ll", e, 1100)) audio.efecto("llueve"); if (pasa("ll2", e, 4150)) big(T("¡Por fin llueve en Alabasta!", "Rain at last in Alabasta!"), 3.2, "abajo largo"); if (pasa("ar", e, 5000)) { audio.efecto("arco"); mundo.brincaKaroo(); } for (let i = 0; i < 6; i++) if (pasa(`q${i}`, e, 5100 + i * 420)) cuete();
}
/** Se acabó el tiempo: se mide con el piso quién quedó más cerca de la raya (o lo decide la moneda de Vivi). */
function medir(v, t, ms, dt) {
  const { won, como } = v.vs, b = v.base, N = R.NIVEL[v.level], ya = won >= 0 && t > (como === "volado" ? 1700 : 1100); dibuja(b, b.fin.t, dt, N); pelea(4); vivi.anima(ya ? "cheer" : "idle"); mundo.raya(t < 2600 ? 1 : 0, ya ? duelo[won].color : "#ffd23a"); if (pasa("ti", t, 0)) { fuera(); quitaLider(); mundo.campana(); audio.efecto("campana3"); reloj("0"); big(T("¡Tiempo!", "Time!"), 0.95, "arriba"); }
  for (const d of duelo) { const p = b.p[d.i]; if (p.e !== "piso") { base(d, p.f); d.x = p.x; d.y = p.y * (1 - clamp(t / 200)); } if (ya) { if (d.i === won) festeja(d, ms); else { d.g.cara("cry", 0.3); d.q.lean = 0.35; d.q.cab = 0.3; d.sq = 0.1; } } }
  if (como === "raya") { const m = b.p.map((p) => Math.abs(p.x)), dec = m[0].toFixed(1) === m[1].toFixed(1) ? 2 : 1; for (const d of duelo) if (pasa(`mide${d.i}`, t, 560 + d.i * 240)) { audio.efecto("mide", d.i); const q = pop(() => a1.set(d.x, d.y + 2.3, 0), "sena mide", `${m[d.i].toFixed(dec)} m`, 2400); setTimeout(() => d.i === won && q.classList.add("si"), 520); for (let i = 1; i <= 5; i++) mundo.dibujo("brillo", V((d.x * i) / 5, 0.12, 0.3), { de: 0.2, a: 0.6, vida: 0.5, espera: i * 0.04, color: d.color, detras: false }); } if (pasa("dice", t, 1150)) { marcador(v); gana(won); dice(v); } }
  else if (como === "empate") { if (pasa("em", t, 900)) { audio.efecto("empate"); big(T("¡Iguales!", "Tied!"), 1.7, "abajo", T("Otra vez, pero más cerca", "Again, but closer")); } }
  else { if (pasa("mo", t, 700)) { audio.efecto("moneda"); big(T("¡Iguales! Decide la moneda de Vivi", "Tied! Vivi's coin decides"), 1.2, "arriba largo"); } if (t > 700 && t < 1700) { const q = (t - 700) / 1000; const s = mundo.dibujo("moneda", V(0, 1.2 + Math.sin(q * PI) * 2, 0.5), { de: 0.8, a: 0.8, vida: 0.03, giro: 0, detras: false }); if (s) s.userData.alto = Math.abs(Math.cos(q * PI * 9)) * 0.94 + 0.06; } if (pasa("dice", t, 1700)) { marcador(v); gana(won); dice(v); } }
}
const gana = (won) => cartas().forEach((c, i) => { c.classList.remove("gana"); void c.offsetWidth; c.classList.toggle("gana", i === won); });
function dice(v) { const { won, fin } = v.vs; if (fin) return; const mal = juego() && me() !== won; big(yo(won) ? T("¡Punto tuyo!", "Your point!") : T(`¡Punto de ${soloNombre(won)}!`, `Point for ${soloNombre(won)}!`), 2, mal ? "abajo mal" : "abajo", lema(v)); audio.efecto(mal ? "pierde" : "punto"); }
function espera(ms, dt) { // Antes de empezar: la plaza; quien ya llegó practica contra el otro
  $("cine").classList.remove("on"); vivi.anima(ms % 7000 < 1800 ? "wave" : "idle"); if (juego() && !room.error) return practica(now(), dt); for (const d of duelo) { base(d); d.x = d.lado * 2; guardia(d, ms); d.visible = Boolean(room.seats[d.i]?.here); if (!d.visible) d.primera = true; } pelea(5);
}

// ---------- Cada cuadro ----------
let view = null, last = performance.now(), idToma = "";
function camara(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), top = shown($("top")), mandos = shown($("mandos")), cine = $("cine").classList.contains("on"), c = corte; if (!c) return;
  const free = { top: ended ? 16 : cine ? H * 0.05 : top ? (wide ? H * 0.1 : top.bottom + 8) : wide ? 20 : 150, bottom: pnl && !wide ? H - pnl.top + 6 : cine ? H * 0.06 + (c.baja ?? 0) * H : mandos && !wide ? mandos.height + 18 : (wide ? 12 : 40) + (c.baja ?? 0) * H, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 }; if (wide && mandos) free.left = free.right = $("patada").offsetWidth * 0.86 + 12;
  if (ended) Object.assign(c, { id: "podio", at: [0, 1.3, 0], yaw: 0.06, tilt: 0.05, dist: 10, w: 3.5, h: 3.7, sig: 4, piso: null });
  const goal = { x: c.at[0], y: c.at[1], z: c.at[2], w: c.w, h: c.h, yaw: c.yaw, tilt: c.tilt, dist: c.dist, ...free }; if (c.piso !== null) { const fh = H - free.top - free.bottom, fw = W - free.left - free.right; goal.y = Math.max(c.h, (c.w * fh) / fw) * (0.5 - c.piso); }
  const nueva = idToma !== c.id, cut = !view || (nueva && (c.sig > 20 || idToma !== "podio")); idToma = c.id;
  if (cut) view = goal; else { const e = 1 - Math.exp(-(calm ? 40 : c.sig > 20 ? 60 : c.sig) * dt); for (const key in goal) view[key] += (goal[key] - view[key]) * e; }
  shake = Math.max(0, shake - dt * 2.8); empuja = Math.max(0, empuja - dt * 0.35); const q = calm ? 0 : Math.min(1.7, shake) ** 2 * 0.07, z1 = calm ? 1 : 1 - empuja, ms = performance.now(), at = V(view.x, view.y, view.z), D = view.dist; stage.encuadre({ at, width: view.w * z1, height: view.h * z1, dist: D }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * D, Math.max(0.4, at.y + Math.sin(view.tilt) * D + Math.sin(ms / 17) * q), at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * D); at.x += Math.sin(ms / 13) * q; camera.lookAt(at); camera.updateMatrixWorld();
}
function letras() {
  const cine = $("cine").classList.contains("on"), abajo = $("mandos").hidden || getComputedStyle($("mandos")).visibility === "hidden" || innerWidth >= innerHeight ? innerHeight : $("mandos").getBoundingClientRect().top - 2, arriba = $("top").hidden ? 0 : $("top").getBoundingClientRect().bottom + 4;
  const libre = innerWidth >= innerHeight && abajo === innerHeight && !$("mandos").hidden ? $("patada").offsetWidth + 22 : 0; tags.forEach((g, i) => { const d = duelo[i]; g.hidden = !d.visible || (cine && Boolean(puesto)) || /^(vivi|e\d|ciudad|gana)/.test(idToma); if (g.hidden) return; const pared = d.plano < 1, [x, y] = project(a1.set(d.x, pared ? d.y - 0.1 : 0, d.z + 0.45)); if (ended) { const p = enPodio(g, x, y + 2); if (p) g.style.setProperty("--at", `translate(${p[0]}px,${p[1]}px) translateX(-50%)`); return; } if (x < -30 || x > innerWidth + 30) { g.hidden = true; return; } const w = g.offsetWidth / 2 + 5; d.tx = clamp(x, w + libre, innerWidth - w - libre); d.ty = Math.min(y + 4, abajo - g.offsetHeight - 6); });
  if (!ended && tags.length === 2 && !tags[0].hidden && !tags[1].hidden) { const [a, b] = duelo, falta = (tags[0].offsetWidth + tags[1].offsetWidth) / 2 + 6 - Math.abs(a.tx - b.tx); if (falta > 0 && Math.abs(a.ty - b.ty) < 24) { const s = a.tx <= b.tx ? 1 : -1; for (const [d, q, g] of [[a, -s, tags[0]], [b, s, tags[1]]]) d.tx = clamp(d.tx + (q * falta) / 2, g.offsetWidth / 2 + 5 + libre, innerWidth - g.offsetWidth / 2 - 5 - libre); } } // los nombres no se enciman
  if (!ended) tags.forEach((g, i) => { if (!g.hidden) g.style.setProperty("--at", `translate(${duelo[i].tx}px,${duelo[i].ty}px) translateX(-50%)`); });
  for (const e of $("pops").children) { const [x, y] = project(e.at()), w = e.offsetWidth / 2 + 6; e.style.setProperty("--x", `${clamp(x, w, innerWidth - w)}px`); e.style.setProperty("--y", `${Math.max(arriba, y - e.offsetHeight)}px`); }
}
/** Pone a una persona donde dijo el director, con su pierna estirada si patea. */
function muevePersona(d, dt, ms) {
  const { g, p, q, pata } = d, snap = d.primera, e = snap ? 1 : 1 - Math.exp(-dt * d.sig); g.root.visible = d.visible; if (!d.visible) { pata.ve(false); d.primera = true; return; }
  d.giro += (d.gx - d.giro) * (snap ? 1 : 1 - Math.exp(-dt * 16)); for (const n of VUELTA) p[n] += (q[n] - p[n]) * e; d.squash += (d.sq - d.squash) * (snap ? 1 : 1 - Math.exp(-dt * 34)); d.pk = q.pata > 0.5 ? (snap ? 1 : Math.min(1, d.pk + dt * 16)) : snap ? 0 : Math.max(0, d.pk - dt * 9);
  const s = d.squash, idle = d.anim === "idle", E = ESCALA, legs = idle ? p.legs : 0, baja = idle ? (1 - Math.cos(legs / 2)) * 0.42 * E : 0, lean = idle ? p.lean : 0, C = 0.9 * E; g.anima(d.anim); g.root.scale.set(E * (1 + s * 0.2), E * (1 - s * 0.36), E * (1 + s * 0.2) * d.plano); g.root.rotation.set(d.rx + lean * 0.3, d.giro + d.vuelta, idle ? p.roll * 0.5 : 0); g.root.position.set(d.x, d.y - baja * (1 - s * 0.36), d.z); if (d.rx) { g.root.position.y += (1 - Math.cos(d.rx)) * C; const f = -Math.sin(d.rx) * C; g.root.position.x += f * Math.sin(d.giro); g.root.position.z += f * Math.cos(d.giro); }
  for (const n of SOLOS) g.bones[n].quaternion.copy(d.rest[n]); g.update(dt); for (const n of SOLOS) d.rest[n].copy(g.bones[n].quaternion); const cerca = d.f > 0 ? "R" : "L", lejos = d.f > 0 ? "L" : "R"; // la pierna del lado de la cámara es la que patea
  if (idle) { const l = d.f; turn(g, "thighL", X, (-l * legs) / 2 + p.muslo * (cerca === "L" && d.pk > 0.1 ? 0 : 1)); turn(g, "thighR", X, (l * legs) / 2 + p.muslo * (cerca === "R" && d.pk > 0.1 ? 0 : 1)); turn(g, "footL", X, (l * legs) / 2 - p.muslo * 0.4); turn(g, "footR", X, (-l * legs) / 2 - p.muslo * 0.4); turn(g, "spine", X, lean * 0.6); turn(g, "chest", X, lean * 0.35); turn(g, "chest", Y, p.twist * l); turn(g, "upperL", Z, p.brL); turn(g, "upperR", Z, -p.brR); turn(g, "head", Y, -p.twist * l * 0.75); turn(g, "head", X, -lean * 0.8 + p.cab); turn(g, "head", Z, p.roll * 0.6); }
  g.bones[`thigh${cerca}`].scale.setScalar(d.pk > 0.05 ? 0.02 : 1); g.bones[`thigh${lejos}`].scale.setScalar(1); g.root.updateMatrixWorld(true); d.primera = false; pata.ve(d.pk > 0.05); if (d.pk <= 0.05) return;
  const de = g.root.localToWorld(V(cerca === "R" ? -0.12 : 0.12, 0.52, 0.04)), a = q.pata > 0.5 ? (d.pieLocal ? g.root.localToWorld(d.pieLocal.clone()) : d.pieV.clone()) : d.pie.clone().lerp(de, 0.3); d.pie.copy(a); const at = de.clone().lerp(a, sale(d.pk)), dir = at.clone().sub(de); if (dir.lengthSq() < 0.01) dir.set(d.f, -0.4, 0); pata.mueve(de, at, dir.normalize(), 1);
}
function mueve(dt, ms) { for (const d of duelo) muevePersona(d, dt, ms); vivi.update(dt); vivi.root.position.set(BALCON.x, BALCON.y, BALCON.z); vivi.root.rotation.y = 0; vivi.root.scale.setScalar(ESCALA); }
function loop(ms) {
  const real_ = Math.max(0, ms - last) / 1000, dt = Math.min(0.05, real_) * ritmo; last = ms; requestAnimationFrame(loop); if (!room || !crew || !duelo.length) return; pasito = Math.min(0.25, real_) * ritmo; k = suave((innerWidth / innerHeight - 0.62) / 0.85); const v = playing() ? room.view : null, dp = paused() ? 0.0001 : dt;
  if (!v) espera(ms, dt); else if (!ended) ({ intro, ronda, juego: partida, punto })[v.phase]?.(v, now() - v.at, ms, dp); else { const w = duelo[(room.places ?? R.places(room.view))[0].seat]; for (const d of duelo) { base(d); d.visible = d === w; } w.x = 0; w.y = 0; w.z = 0.4; festeja(w, ms, "dance"); w.gx = 0.1; vivi.anima("cheer"); if (!corte) toma("podio", { at: [0, 1.3, 0], w: 3.5, h: 3.7 }); }
  mueve(dp, ms); camara(Math.min(0.25, real_) * ritmo); letras(); mundo.mueve(dp, ms); stage.pintar(dp);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que truena se dibuja una vez mientras carga: así la primera patada no se traba. */
async function calienta() {
  await Promise.all([vivi, ...duelo.map((d) => d.g)].map((g) => g.lista)); for (const d of duelo) { base(d); d.x = d.lado * R.LADO; guardia(d, 0); d.primera = true; } pelea(40); camara(0.1);
  for (const u of [0, 1]) { for (const d of duelo) { base(d); d.x = d.lado * 2; if (u) enPicada(d, 0); d.primera = true; } mundo.clima(u); mundo.raya(u); mundo.hoyo(u ? 1 : -1); mundo.saltan("estrellita", V(0, 1, 0), 3); mueve(0.016, 0); mundo.mueve(0.2, 0); stage.pintar(0.016); }
  await stage.calienta(crew, [vivi, ...duelo.map((d) => d.g)], mundo.dibujos); mundo.limpia(); for (let i = 0; i < 40; i++) mundo.mueve(0.2, 0); for (const d of duelo) d.primera = true; view = null;
}

/** El reloj de la prueba: `__patadas.ritmo = 0.2` la pone en cámara lenta (0 = quieta) para revisar cada momento. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
/** En este aparato, sin internet: las mismas reglas y otra que juega sola. `lag` = como con internet. */
function demo() {
  real = hora; const own = HASH.has("ver") || HASH.has("bucle") ? -1 : HASH.get("yo") === "2" ? 1 : 0, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [50, 25], prizes: [] }, seats: [HASH.get("a") ?? "@tu", HASH.get("b") ?? "@roy"].map((name, i) => ({ name, avatar: null, color: i, here: !HASH.has("espera") || i === own })), view: null };
  const s = R.create(2, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, hora() + 200, { level, meta: Number(HASH.get("meta")) || 5 }), tarde = (f) => (lag ? setTimeout(f, lag) : f()), send = () => { const q = { ...m, status: s.over ? "done" : "playing", view: JSON.parse(JSON.stringify(R.view(s))), places: R.places(s) }; tarde(() => estado(q)); };
  if (HASH.has("ya")) R.advance(s, hora()); sala = { jugada: (d) => tarde(() => { if (R.move(s, own, d, hora())) send(); }), ahora: hora, salir() {} }; estado(m); if (HASH.has("espera")) return;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || HASH.has("solo")));
  setInterval(() => {
    const t = hora(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (!demo.quietos) solos(s, t, (i, d) => { const va = R.move(s, i, d, t); any ||= va; return va; }); if (any) send();
  }, 12);
  demo.s = s; demo.send = send; demo.fase = (f) => { const t = hora(); while (s.phase !== f) R.advance(s, t); send(); };
  /** Mete un toque a mano: demo.toca(lugar, "b" | "p"). */ demo.toca = (i, a, at) => { const t = at ?? hora(); R.move(s, i, { r: s.round, n: s.players[i].n + 1, a, t: Math.round(t) }, t); send(); }; send();
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); await document.fonts?.load?.('400 80px "Lilita One"').catch(() => {}); mundo = crearMundo(stage);
    vivi = c.crear({ color: "#3a92d8", ropa: TRAJES.vivi.ropa }); scene.add(vivi.root); await vivi.lista; progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await calienta(); last = performance.now(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__patadas = { get room() { return room; }, get duelo() { return duelo; }, stage, toco, get mundo() { return mundo; }, get toma() { return corte; }, get view() { return view; }, get vivi() { return vivi; }, set ritmo(r) { hora(); ritmo = r; }, get ritmo() { return ritmo; }, demo, get mios() { return mios; }, est, now: () => now(), t: () => room.view && now() - room.view.at };
