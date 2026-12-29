// «El Mantra de Enel»: dibujo, cámaras, botones y sonido. Las reglas (las mismas de la sala) están en mantra-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&d=2][&n=6][&ya=1][&bucle=1]   en este aparato, sin guardar nada, contra tres que juegan solos (así se ve en Studio)
// Los dibujos llegan cifrados (arte.js): cada etapa se abre cuando la sala suelta su llave. TODO lo que se ve sale de la hora de la sala.
import * as THREE from "three";
import * as REGLAS from "./mantra-reglas.js";
import * as audio from "./mantra-audio.js";
import { crearCartas, crearLienzo } from "./arte.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo, MARCO } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
// En español siempre (dueño 2026-12-27), aunque el teléfono esté en inglés; solo cambia a quien ESCOGIÓ inglés en el menú de Ohara.
const EN = !OBS && /(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin), PI = Math.PI;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#ffc53a", "#8fb8ff", "#ff6a9c", "#b58cff", "#ffffff"], CHISPA = ["#ffe14a", "#ffffff", "#9fd0ff"];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, tramo = (t, a, b) => suave((t - a) / (b - a)), mix = (a, b, k) => a + (b - a) * k, num = (n) => Math.round(n).toLocaleString(EN ? "en-US" : "es-MX");
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62, Z0 = 1.5, X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
let mundo, lienzo, crew, enel, guys = [], shadows = [], tags = [], shake = 0, k = 0; // k: 0 = Enel arriba del marco … 1 = a un lado (pantalla ancha)
const LANES = { 2: [-1.05, 1.05], 3: [-1.75, 0, 1.75], 4: [-2.25, -0.75, 0.75, 2.25] }, laneX = (i) => (LANES[room?.seats.length] ?? LANES[4])[i] ?? 0;
const shadowGeo = new THREE.CircleGeometry(0.44, 32).rotateX(-PI / 2), shadowMat = new THREE.MeshBasicMaterial({ color: "#2a1238", transparent: true, opacity: 0.38, depthWrite: false });
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a0 = V(), a1 = V(), a2 = V(), a3 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), ended = false, seenPhase = "", countdown = 9, cartas = null;
/** Lo que toqué en esta carta: { c, i, t }. */
let mia = null, visto = [], tic = 99;
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, juego = () => me() >= 0 && !MIRA && !HASH.has("solo");

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}·${s.avatar}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root); for (const m of shadows) scene.remove(m); $("tags").replaceChildren(); guys = []; tags = []; shadows = [];
  room.seats.forEach((s, i) => {
    const color = COLORES[s.color] ?? COLORES[0], g = crew.crear({ color, ropa: TRAJES.cielo.ropa }), own = i === me(); g.root.scale.setScalar(SIZE); g.root.position.set(laneX(i), 0, Z0); scene.add(g.root);
    // Su propia pintura, para poder tiznarla
    const viste = () => { g.piel = []; const mine = new Map(); g.root.traverse((o) => { if (!o.isMesh || o.material.side === THREE.BackSide || o.material.isMeshBasicMaterial) return; if (!mine.has(o.material)) { const m = o.name === "face" ? o.material : o.material.clone(); m.userData.base = m.color.clone(); mine.set(o.material, m); g.piel.push(m); } o.material = mine.get(o.material); }); }; viste(); g.lista.then(viste);
    Object.assign(g, { i, color, hollin: 0, quemada: false, cae: null, y: 0, pts: 0, listo: true, humea: 0 }); guys.push(g);
    const sh = new THREE.Mesh(shadowGeo, shadowMat.clone()); sh.position.set(laneX(i), 0.014, Z0); scene.add(sh); shadows.push(sh);
    const n = nombre(own ? T("TÚ", "YOU") : s.name), t = el("div", { className: `tag${own ? " me" : ""}` }, el("div", { className: "n" }, n), el("div", { className: "p" }, el("i"), el("b", { textContent: "0" }))); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push(t);
  });
}
const foto = (s) => [s.avatar ? el("img", { src: s.avatar, alt: "" }) : s.name.replace("@", "").slice(0, 1).toUpperCase()], soloNombre = (i) => room.seats[i].name.replace(/^@/, "");

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const key = text + small; if (key === said) return; said = key; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, cls = "", small = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.replaceChildren(text, ...(small ? [el("small", { textContent: small })] : [])); b.style.setProperty("--t", `${secs}s`); b.className = `${cls === true ? "mal" : cls || ""}${text.length > 15 ? " largo" : ""}${text.split(" ").some((x) => x.length > 14) ? " muy" : ""}`; void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const show = $("show"); let puesto = "";
/** Un letrero del show a la vez (título, lo que dice Enel, ficha): `key` null = lo quita. */
function letrero(key, make) { if (puesto === (key ?? "")) return; puesto = key ?? ""; for (const e of show.children) { e.classList.add("bye"); setTimeout(() => e.remove(), 260); } if (key) show.append(make()); }
/** El sacrificio: el botón y la animación (motor/sacrificio.js). */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, esconde: (i) => { shadows[i].visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const project = (p) => { a3.copy(p).project(camera); return [((a3.x + 1) / 2) * innerWidth, ((1 - a3.y) / 2) * innerHeight]; };
/** Un letrerito que sube: `at` = lugar del mundo. */
function pop(at, text, cls = "", ms = 1500, small = "") { const [x, y] = project(at), e = el("div", { className: `pop ${cls}` }, text, ...(small ? [el("small", { textContent: small })] : [])); e.style.setProperty("--x", `${clamp(x, 52, innerWidth - 52)}px`); e.style.setProperty("--y", `${y}px`); e.style.setProperty("--d", `${ms}ms`); $("pops").append(e); setTimeout(() => e.remove(), ms); }
function destello(alpha = 0.8, ms = 260, color = "#fff") { if (calm) alpha *= 0.3; const f = $("flash"); f.style.background = color; f.animate([{ opacity: alpha }, { opacity: 0 }], { duration: ms, easing: "ease-out" }); }

function waiting() {
  const missing = room.seats.filter((s) => !s.here), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : missing.length > 1 ? T(`Faltan ${missing.length}`, `${missing.length} missing`) : T(`Falta ${missing[0].name}`, `Waiting for ${missing[0].name}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com\u200b/juegos", "Go to oharatcg.com\u200b/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Sale una carta tapada por la tormenta y se va aclarando. Toca quién es: mientras antes, más puntos. Si fallas, te cae un rayo.", "A card hidden by the storm slowly clears up. Tap who it is: the sooner, the more points. Miss and lightning strikes you.") })] : []), ...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], P = room.view.players;
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${num(p.score)} pts`, `${num(p.score)} pts`), T(`${P[p.seat].bien} de ${room.view.total}`, `${P[p.seat].bien} of ${room.view.total}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).map((q) => q.replaceAll(" ", "\u00a0")).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), el("p", { textContent: T("Tu Mantra ve más que el de Enel", "That Mantra sees more than Enel's") }), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  if (own?.place !== 1) $("panel").children[1].remove(); $("panel").hidden = false; $("say").hidden = $("top").hidden = true; said = ""; document.body.classList.add("fin"); letrero(null);
  const g = guys[won.seat]; g.quemada = false; g.hollin = 0; g.anima("dance"); g.cara("happy"); enel.cara("ouch"); enel.anima("panic"); audio.musica("cielo"); audio.volumen(0.14); audio.efecto("gana");
  for (let n = 0; n < 7; n++) setTimeout(() => brillos(V(g.root.position.x, 1.8, Z0), 22, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }), n * 420);
  if (OBS) setTimeout(() => tell("done"), 11000); if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Los nombres ----------
const LETRA = "ABCD", botones = LETRA.split("").map((l, i) => { const b = el("button", { type: "button" }, el("em", { textContent: l }), el("span"), el("div", { className: "quien" })); b.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button) return; e.preventDefault(); audio.abrir(); toco(i); }); b.addEventListener("click", (e) => e.detail === 0 && toco(i)); $("nombres").append(b); return b; }); let opKey = "";
function toco(i) {
  const v = playing() ? room.view : null; if (!v || v.phase !== "play" || !juego() || ended || paused() || !v.op) return; const p = v.players[me()], t = Math.round(now() - v.abre); if (!p?.in || p.r || mia?.c === v.i || t < 0 || t > v.T || now() < v.wait) return;
  mia = { c: v.i, i, t }; sala.jugada(mia); navigator.vibrate?.(18); audio.efecto("toca"); guys[me()].salto(); nombres(v);
}
addEventListener("keydown", (e) => { const i = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(e.code) + 1 || ["KeyA", "KeyB", "KeyC", "KeyD"].indexOf(e.code) + 1; if (i && !e.repeat) { audio.abrir(); toco(i - 1); } });
/** Si se fue la señal un momento, la sala igual se entera (solo cuenta la primera). */
setInterval(() => { const v = !DEMO && mia && playing() ? room.view : null; if (v?.phase === "play" && v.i === mia.c && !v.players[me()]?.r && !paused()) sala.jugada(mia); }, 500);
/** Pinta los cuatro botones: quietos, el que tocaste y, al final, cuál era y quién puso cuál. */
function nombres(v) {
  const caja = $("nombres"), ver = v && (v.phase === "play" || v.phase === "sale") && v.op, key = ver ? `${v.i}` : ""; caja.classList.toggle("no", !ver); if (!ver) return;
  if (key !== opKey) { opKey = key; botones.forEach((b, i) => { b.children[1].textContent = v.op[i]; b.classList.toggle("larga", v.op[i].length > 17); }); caja.classList.remove("entra"); void caja.offsetWidth; caja.classList.add("entra"); }
  const own = v.players[me()], pick = mia?.c === v.i ? mia.i : own?.r?.i ?? null, fin = v.phase === "sale" ? v.fin : null;
  botones.forEach((b, i) => { b.classList.toggle("mia", pick === i); b.classList.toggle("bien", fin ? fin.ok === i : pick === i && own?.r?.bien === true); b.classList.toggle("mal", pick === i && own?.r?.bien === false); b.classList.toggle("fuera", fin ? fin.ok !== i : pick !== null && pick !== i); });
  if (fin && caja.dataset.fin !== key) { caja.dataset.fin = key; botones.forEach((b, i) => b.lastChild.replaceChildren(...v.players.flatMap((p, j) => { if (p.r?.i !== i) return []; const s = room.seats[j], d = el("i", {}, ...foto(s)); d.style.setProperty("--c", COLORES[s.color]); return [d]; }))); } else if (!fin && caja.dataset.fin) { caja.dataset.fin = ""; for (const b of botones) b.lastChild.replaceChildren(); }
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { guys[i]?.gesto("arriba", 0.5); audio.efecto("entra"); } }); $("espera").hidden = false; m.seats.forEach((s, i) => tags[i].classList.toggle("ido", !s.here)); waiting(); return; }
  $("espera").hidden = true; if (paused() !== quieto) { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; audio.volumen(quieto ? 0.06 : 0.3); }
  const v = m.view; cartas.pide(v.lista, v.i); if (v.i >= 0) cartas.llaves(v.lista[v.i], v.k);
  const key = `${v.phase}${v.i}·${v.heat}`; if (seenPhase !== key) { seenPhase = key; hechos.clear(); phase(v); }
  if (v.phase === "play" || v.phase === "sale") v.players.forEach((p, i) => { if (p.r && !visto[i]) { visto[i] = true; contesta(v, p, i); } }); nombres(v); marcador(v);
}
let quieto = false;
function phase(v) {
  countdown = 9; tic = 99;
  if (v.phase !== "intro") { letrero(null); $("cine").classList.remove("on"); document.body.classList.remove("cine"); }
  if (v.phase === "play") { visto = []; mia = null; mundo.cortina(0, true); lienzo.limpia(); mundo.tela.needsUpdate = true; mundo.naipe.visible = false; for (const g of guys) if (v.players[g.i].in) { g.quemada = false; g.anima("idle"); g.cara("open"); } enel.anima("idle"); enel.cara("cat"); mundo.est.brillo = v.doble || v.heat ? 1 : 0; }
  audio.musica(v.phase === "play" ? "mantra" : "cielo"); audio.apura(0); audio.volumen({ intro: 0.42, play: 0.34, sale: 0.16, empate: 0.3 }[v.phase] ?? 0.2);
  if (v.phase === "over") { ended = true; mundo.naipe.visible = false; setTimeout(podium, 200); }
}
/** Alguien ya contestó: le atinó (brinca) o le cae el rayo de Enel. */
function contesta(v, p, i) {
  const g = guys[i], own = i === me(), at = V(laneX(i), 1.85, Z0); if (!g) return;
  if (p.r.bien) { g.gesto("arriba", 0.6); g.anima("cheer"); brillos(V(laneX(i), 1.2, Z0 + 0.2), own ? 22 : 12, [g.color, "#ffe14a", "#ffffff"], { up: 3.6, spread: 2.4, size: 0.32 }); const racha = !v.heat && p.r.x - (p.r.primero ? R.PRIMERO * (v.doble ? 2 : 1) : 0) > 0; pop(at, `+${num(p.r.g + (racha ? p.r.x - (p.r.primero ? R.PRIMERO * (v.doble ? 2 : 1) : 0) : 0))}`, "bien", 1700, racha ? T(`Racha ×${p.racha}`, `Streak ×${p.racha}`) : ""); audio.efecto(own ? "bien" : "otro", Math.max(1, p.racha)); if (own) navigator.vibrate?.([20, 40, 30]); }
  else castiga(i, own);
}
function castiga(i, own = false) {
  const g = guys[i], a = punta(), b = V(laneX(i), 0.5, Z0); pega = 1; for (let n = 0; n < (calm ? 1 : 2); n++) mundo.rayo(a, b, { grosor: n ? 0.05 : 0.13, vida: n ? 0.24 : 0.36, color: n ? "#8fc4ff" : "#ffe14a" }); mundo.truena(own ? 0.9 : 0.45); mundo.dibujo("boom", V(b.x, 0.8, Z0 + 0.4), { de: 0.7, a: 2.3, vida: 0.26 }); mundo.dibujo("aro", V(b.x, 0.7, Z0 + 0.4), { de: 0.5, a: 2.9, vida: 0.34, color: "#ffe98a" }); brillos(b, 18, CHISPA, { up: 4, spread: 3.2, size: 0.3, life: 0.6 }); mundo.humo(V(b.x, 1, Z0 + 0.2), 4, { size: 0.8, color: "hollin", up: 1.2, spread: 0.8, vida: 0.9 });
  g.quemada = true; g.hollin = 1; g.anima("panic"); g.cara("ouch", 1.2); setTimeout(() => g.quemada && g.cara("cry"), 1200); enel.cara("happy", 1.3); audio.efecto(own ? "mal" : "cae"); shake = Math.max(shake, own ? 1 : 0.45); if (own) { destello(0.7, 220, "#fff7c0"); navigator.vibrate?.([70, 40, 160]); } pop(V(b.x, 1.85, Z0), T("¡Zas!", "Zap!"), "mal", 1100);
}
function marcador(v) { const top = Math.max(...v.players.map((p) => p.pts)); v.players.forEach((p, i) => { tags[i].classList.toggle("lider", top > 0 && p.pts === top && v.i >= 0); tags[i].classList.toggle("ido", !p.in); tags[i].classList.toggle("ya", v.phase === "play" && Boolean(p.r)); tags[i].classList.toggle("mal", v.phase === "play" && p.r?.bien === false); }); }

// ---------- El director: qué pasa en cada momento ----------
const hechos = new Set();
/** Una vez, cuando `t` pasa por `at` (si se llegó tarde, ya no). */
const pasa = (key, t, at) => { if (t < at || hechos.has(key)) return false; hechos.add(key); return t - at < 450; };
/** Una toma. `sig` > 20 = corte de cámara. */
let corte = null; const toma = (id, o, sig = 5) => { corte = { id, sig, tilt: 0.06, yaw: 0, dist: 15, ...o }; };
const CASA = () => [mix(0, -4.5, k), mix(5.62, 2.35, k), mix(-1, 0.1, k)];
/** El encuadre de juego: el marco, la gente y Enel siempre completos en lo que dejan libre los botones. */
const mesa = (sig = 4.5) => { const x0 = mix(-3.12, -5.95, k), x1 = mix(3.12, 3.5, k), y0 = mix(-0.5, -0.4, k), y1 = mix(7.62, 5.5, k); toma("mesa", { at: [(x0 + x1) / 2, (y0 + y1) / 2, 0], w: x1 - x0, h: y1 - y0, tilt: 0.075, dist: 16, libre: true }, sig); };
const ancho = () => innerWidth / innerHeight, fit = (alto, bajo) => mix(alto, bajo, suave((ancho() - 0.6) / 0.9));

function intro(v, t) {
  const { arca, enel: E, gente } = R.TOMAS; $("cine").classList.add("on"); document.body.classList.add("cine"); say(""); mundo.cortina(0); for (const g of guys) g.root.visible = shadows[g.i].visible = false;
  if (t < arca) { // El Arca Maxim en la tormenta
    const z = suave(t / (arca - 500)); toma("arca", { at: [0, mix(-0.6, 1.6, z), mix(1, 0, z)], yaw: mix(-0.85, -0.12, z), tilt: mix(-0.13, 0.02, z), dist: mix(40, 27, z), w: fit(17, 30) * mix(1.25, 0.86, z), h: fit(22, 15) * mix(1.2, 0.95, z) }, 30);
    letrero(t > 700 && t < arca - 350 ? "titulo" : null, () => el("div", { id: "titulo" }, el("span", { textContent: T("El Mantra de", "Enel's") }), el("b", { textContent: T("Enel", "Mantra") }))); if (pasa("t", t, 700)) { audio.efecto("titulo"); mundo.truena(1); mundo.rayo(V(-9, 22, -16), V(-5, 1, -9), { grosor: 0.3, vida: 0.5, quiebra: 1.5, color: "#c9c2ff" }); mundo.rayo(V(12, 24, -20), V(8, -4, -14), { grosor: 0.3, vida: 0.45, quiebra: 1.6, color: "#c9c2ff" }); shake = 0.6; }
    return;
  }
  const e = t - arca, [cx, cy, cz] = CASA();
  if (e < E) { // Enel, en su nube
    const z = e / E; toma(e < 2100 ? "e1" : "e2", e < 2100 ? { at: [cx, cy + 0.92, cz], yaw: mix(-0.55, -0.25, z * 2), tilt: mix(-0.16, -0.06, z * 2), dist: 9, w: 3.1, h: mix(3.1, 2.7, z * 2) } : { at: [cx + 0.03, cy + 1.06, cz], yaw: mix(0.18, 0.08, z), tilt: 0.02, dist: 8, w: 2.1, h: mix(1.95, 1.7, z) }, 30); enel.cara("cat", 0.2);
    const uno = e > 380 && e < 2000, dos = e > 2350 && e < E - 180; letrero(uno ? "d1" : dos ? "d2" : null, () => el("div", { className: "dice" }, el("small", { textContent: "Enel" }), el("span", { textContent: uno ? T("Mi Mantra lo ve todo.", "My Mantra sees everything.") : T("¿Y el tuyo?", "What about yours?") })));
    if (pasa("e1", e, 60)) { audio.efecto("enel"); destello(0.8, 300); } if (pasa("e2", e, 2140)) { audio.efecto("trueno"); destello(0.9, 260); shake = 0.7; pega = 1; mundo.truena(1); for (const s of [-1, 1]) mundo.rayo(V(cx + s * 2.6, cy + 5, cz - 1), V(cx + s * 1.1, cy + 1.2, cz - 0.4), { grosor: 0.09, vida: 0.45 }); }
    return;
  }
  const u = e - E, n = guys.length, paso = gente / n;
  if (u < gente) { // Llega cada quien, cayendo del cielo
    const i = Math.min(n - 1, Math.floor(u / paso)), f = u - i * paso, z = clamp(f / paso); guys.forEach((g, j) => { if (j < i) { g.root.visible = shadows[j].visible = true; g.y = 0; } if (j === i) { const c = clamp((f - 40) / 340); g.root.visible = true; shadows[j].visible = true; g.y = 4.5 * (1 - c * c); if (pasa(`c${i}`, f, 380)) { g.gesto("arriba", 0.7); audio.efecto("llega", i); shake = 0.35; mundo.humo(V(laneX(i), 0.1, Z0 + 0.2), 5, { size: 0.7, up: 0.4, spread: 1.6, vida: 0.5 }); brillos(V(laneX(i), 0.5, Z0), 16, [g.color, "#ffffff", "#ffe14a"], { up: 3, spread: 3 }); } } });
    toma(`g${i}`, { at: [laneX(i), 0.86, Z0], yaw: mix(0.34, 0.2, z) * (i % 2 ? -1 : 1), tilt: 0.02, dist: 7, w: 2.3, h: mix(2.5, 2.3, z) }, 30);
    letrero(f > 330 && f < paso - 40 ? `f${i}` : null, () => { const c = el("div", { className: `ficha${i % 2 ? " d" : ""}` }, el("div", { className: "foto" }, ...foto(room.seats[i])), el("div", {}, nombre(room.seats[i].name))); c.style.setProperty("--c", guys[i].color); return c; }); return;
  }
  const w = u - gente; for (const g of guys) { g.root.visible = shadows[g.i].visible = true; g.y = 0; } mesa(w < 60 ? 30 : 5); if (w > 60) { $("cine").classList.remove("on"); document.body.classList.remove("cine"); }
  letrero(null); if (pasa("m", w, 120)) { audio.efecto("marco"); mundo.est.brillo = 1; big(T("¿Quién es?", "Who is it?"), 2.3, "", T("El primero que le atine gana más", "First to get it scores the most")); } if (w > 2300) mundo.est.brillo = 0;
}
function carta(v, t0) {
  const c = cartas.llaves(v.lista[v.i], v.k), u = t0 - v.abre, own = v.players[me()], quita = now() < v.wait || paused(); mesa(); for (const g of guys) { g.root.visible = shadows[g.i].visible = !(v.sac?.fin && !v.players[g.i].in && (g.i === v.sac.a || g.i === v.sac.b)); g.y = 0; }
  const T0 = v.at, t = now() - T0; if (pasa("n", t, 120)) { audio.efecto(v.doble ? "dorada" : "carta"); big(v.heat ? T("¡Desempate!", "Tiebreak!") : v.doble ? T("¡Carta dorada!", "Golden card!") : T(`Carta ${v.i + 1}`, `Card ${v.i + 1}`), 1.6, v.doble || v.heat ? "oro" : "", v.heat ? T("El mejor de esta carta gana", "Best on this card wins") : v.doble ? T("Vale doble", "Worth double") : { nube: T("Se despeja la nube", "The cloud clears"), cerca: T("De cerca a lejos", "From up close"), pedazos: T("Pedazo por pedazo", "Piece by piece"), relampago: T("Mira los relámpagos", "Watch the lightning") }[v.m]); }
  $("nombres").classList.toggle("no", u < -R.NOMBRES); $("nombres").classList.toggle("aun", u < 0 || quita); if (u >= -R.NOMBRES && u < 0) botones.forEach((_, i) => pasa(`b${i}`, u, -R.NOMBRES + 60 + i * 90) && audio.efecto("nombre", i));
  // El dibujo
  let n = 0; while (n < 5 && u >= R.etapa(v, n + 1) - v.abre) n++; const hay = c.img[0]; mundo.cortina(u > -60 && !quita && hay ? 1 : 0); if (pasa("abre", u, -40)) audio.efecto("abre"); if (n && !quita && pasa(`s${n}`, u, R.etapa(v, n) - v.abre)) audio.efecto("etapa", n);
  if (u >= -200 && lienzo.pinta(c, v.m, n, Math.max(0, u - (R.etapa(v, n) - v.abre)))) mundo.tela.needsUpdate = true;
  // El reloj y los puntos que se van acabando
  const q = clamp(u / v.T), fuera = u > v.T; $("vale").textContent = fuera ? "0" : num(R.vale(Math.max(0, u), v.T) * (v.doble ? 2 : 1)); $("tira").firstChild.style.transform = `scaleX(${1 - q})`; $("top").classList.toggle("poco", q > 0.7); audio.apura(clamp(q * 1.15)); const seg = Math.ceil((v.T - u) / 1000); if (u > 0 && seg <= 3 && seg > 0 && seg !== tic && !own?.r) { tic = seg; audio.efecto("tic"); }
  if (quita && !paused()) { const left = Math.ceil((v.wait - now()) / 1000); if (left !== countdown && left > 0) { countdown = left; big(String(left), 0.9); audio.efecto("cuenta"); } }
  say(paused() ? (room.pausedAt ? T("Pausa", "Paused") : sacri.frase()) : own && !own.in ? sacri.mirando() ?? T("Mirando el desempate…", "Watching the tiebreak…") : u < 0 ? "" : !hay ? T("Cargando la carta…", "Loading the card…") : fuera ? T("¡Tiempo!", "Time!") : own?.r ? (own.r.bien ? T("¡Le atinaste!", "You got it!") : T("No era…", "Not that one…")) : "");
}
function sale(v, t) {
  const c = cartas.llaves(v.lista[v.i], v.k), buenos = v.players.filter((p) => p.in && p.r?.bien).length, vivos = v.players.filter((p) => p.in).length, dura = v.until - v.at; mesa(); for (const g of guys) { g.root.visible = shadows[g.i].visible = !(v.sac?.fin && !v.players[g.i].in && (g.i === v.sac.a || g.i === v.sac.b)); g.y = 0; }
  $("nombres").classList.remove("aun"); say(T(`¡Era ${v.fin.n}!`, `It was ${v.fin.n}!`), v.fin.c); mundo.cortina(1); let n = 5; if (lienzo.pinta(c, v.m, n, 9999, true)) mundo.tela.needsUpdate = true; $("tira").firstChild.style.transform = "scaleX(0)";
  const full = c.img[6]; if (full && !hechos.has("naipe") && t < dura - 500) { hechos.add("naipe"); mundo.carta(full); mundo.naipe.visible = true; if (t < 900) { audio.efecto("carta-sale"); brillos(V(0, MARCO.y, 0.4), 30, CONFETI, { up: 3.4, spread: 4, size: 0.36, life: 1 }); destello(0.35, 240); } naipe0 = Math.max(0, t); }
  if (mundo.naipe.visible) { const a = sale3((t - naipe0) / 520), b = suave((t - (dura - 480)) / 420), z = a * (1 - b); mundo.naipe.position.set(0, MARCO.y + 0.06 + Math.sin(t / 420) * 0.03, mix(MARCO.z + 0.3, 1.0, z)); mundo.naipe.scale.setScalar(Math.max(0.001, 1.14 * z)); mundo.naipe.rotation.set(0, (1 - a) * PI * 2 + b * PI + Math.sin(t / 700) * 0.09, 0); if (b >= 1) mundo.naipe.visible = false; }
  if (t > dura - 420) mundo.cortina(0);
  v.players.forEach((p, i) => { if (p.r?.primero && pasa(`p${i}`, t, 1500)) { document.querySelectorAll(".pop.bien,.pop.mal").forEach((e) => e.remove()); pop(V(laneX(i), 1.95, Z0), T("¡Primero!", "First!"), "oro", 1700, `+${R.PRIMERO * (v.doble ? 2 : 1)}`); audio.efecto("lider"); guys[i].anima("dance"); } if (!p.r && p.in && pasa(`x${i}`, t, 250)) { guys[i].cara("cry", 2); pop(V(laneX(i), 1.5, Z0), T("Sin contestar", "No answer"), "gris", 1500); } });
  if (pasa("enel", t, 700)) { if (buenos === vivos && vivos > 1) { enel.cara("ouch"); enel.anima("panic"); audio.efecto("susto"); pop(cabeza(), T("¡¿Todos?!", "Everyone?!"), "enel", 1900); shake = 0.3; } else if (!buenos) { enel.cara("happy"); enel.anima("cheer"); audio.efecto("nadie"); mundo.truena(0.8); pop(cabeza(), T("¡Nadie lo vio!", "Nobody saw it!"), "enel", 1900); } }
}
let naipe0 = 0; const sale3 = (x) => 1 - (1 - clamp(x)) ** 3;
function empate(v, t) {
  mesa(); nombres(null); const names = v.players.flatMap((p, i) => (p.in ? [i === me() ? T("tú", "you") : soloNombre(i)] : [])), end = names.pop(); say(T(`Otra carta: ${names.join(", ")} y ${end}`, `One more: ${names.join(", ")} and ${end}`)); mundo.cortina(0); mundo.est.brillo = 1;
  if (pasa("e", t, 150)) { big(T("¡Empate!", "It's a tie!"), 2.4, "oro"); audio.efecto("dorada"); mundo.truena(1); } for (const g of guys) if (v.players[g.i].in) { g.quemada = false; g.anima("cheer"); }
}

// ---------- Cada cuadro ----------
let view = null, last = performance.now(), pega = 0; const golpe = () => Math.sin(Math.min(1, (1 - pega) * 2.2) * PI);
const cabeza = () => { const [x, y, z] = CASA(); return V(x, y - 0.05 - k * 0.45, z + 0.6); }, punta = () => a2.set(0, 1.5, 0).applyMatrix4(mundo.baston.matrixWorld).clone();
function frameCamera(dt) {
  const alto = Math.max(34, ...tags.map((t) => t.offsetHeight)) + 4, W = innerWidth, H = innerHeight, wide = W >= H * 1.15, col = $("nombres").getBoundingClientRect(), pnl = !$("panel").hidden && $("panel").getBoundingClientRect(), c = corte ?? {}; let free = { top: 0, bottom: 0, left: 0, right: 0 };
  if (ended && pnl) free = { top: 16, bottom: wide ? 6 : H - pnl.top + 8, left: 4, right: wide ? W - pnl.left + 10 : 4 }; else if (c.libre || !c.w) free = { top: wide ? ($("top").getBoundingClientRect().bottom || 50) + 2 : Math.max($("say").hidden ? 0 : 1, 0) + ($("top").getBoundingClientRect().bottom || 70) + 42, bottom: (wide ? 6 : H - col.top + 6) + alto, left: 4, right: wide ? W - col.left + 6 : 4 };
  const asp = (W - free.left - free.right) / Math.max(60, H - free.top - free.bottom); k = suave((asp - 1.12) / 0.3); if (!corte || (!playing() && !ended)) mesa(); let g = corte;
  if (ended) { const s = (room.places ?? R.places(room.view))?.[0].seat ?? 0; g = { sig: 4, at: [laneX(s), 0.8, Z0], w: 3, h: 2.5, yaw: 0.12, tilt: 0.04, dist: 9 }; }
  const goal = { x: g.at[0], y: g.at[1], z: g.at[2], w: g.w, h: g.h, yaw: g.yaw, tilt: g.tilt, dist: g.dist, ...free }; if (!view || (g.sig > 20 && !calm) || g.sig > 20) view = { ...goal }; const e = 1 - Math.exp(-(calm ? 60 : g.sig) * dt); for (const [key, val] of Object.entries(goal)) view[key] += (val - view[key]) * e;
  shake = Math.max(0, shake - dt * 2.8); const q = calm ? 0 : shake * shake * 0.12, ms = performance.now(), at = a1.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld();
  if (guys.length > 1) { const hueco = Math.floor(Math.abs(project(a2.set(laneX(1), 0, Z0 + 0.35))[0] - project(a2.set(laneX(0), 0, Z0 + 0.35))[0]) - 7), mx = clamp(hueco, 40, 170); if (Math.abs(mx - (tags.mx ?? 0)) > 1) { tags.mx = mx; for (const t of tags) t.style.maxWidth = `${mx}px`; } }
  if (corte?.libre && !ended) { const [x, y] = project(a2.set(0, MARCO.y, MARCO.z)); $("big").style.translate = `${Math.round(x - W / 2)}px -50%`; $("big").style.top = `${Math.round(y)}px`; }
  tags.forEach((t, i) => { const w = guys[i]; t.hidden = document.body.classList.contains("cine") || !w.root.visible; if (t.hidden) return; const [x, y] = project(a2.set(laneX(i), -0.04, Z0 + 0.35)); if (ended) { const p = enPodio(t, x, y); if (p) t.style.setProperty("--at", `translate(${p[0]}px,${p[1]}px) translateX(-50%)`); return; } const a = t.offsetWidth; t.style.setProperty("--at", `translate(${clamp(x, a / 2 + 3, W - a / 2 - 3)}px,${y}px) translateX(-50%)`); });
}
const tizne = new THREE.Color("#3a3246");
function gente(dt, ms) {
  const v = playing() ? room.view : null;
  guys.forEach((g, i) => {
    const p = v?.players[i]; g.hollin += ((g.quemada ? 1 : 0) - g.hollin) * Math.min(1, dt * (g.quemada ? 12 : 3)); for (const m of g.piel) m.color.copy(m.userData.base).lerp(tizne, g.hollin * 0.74);
    g.root.position.set(laneX(i), g.y, Z0); g.root.rotation.set(0, laneX(i) * -0.05, 0); if (g.quemada && ms > g.humea && !ended) { g.humea = ms + 420; mundo.humo(V(laneX(i), 1.35, Z0 + 0.1), 1, { size: 0.45, color: "hollin", up: 0.8, spread: 0.2, vida: 1 }); } if (v?.phase === "play" && !p?.r && !g.quemada) g.anima("idle"); g.update(dt);
    const sh = shadows[i]; sh.position.x = laneX(i); sh.scale.setScalar(1 - Math.min(0.6, g.y * 0.16));
    if (p) { const was = Math.round(g.pts); g.pts += (p.pts - g.pts) * Math.min(1, dt * 7); if (Math.abs(p.pts - g.pts) < 1) g.pts = p.pts; if (Math.round(g.pts) !== was || !g.dicho) { g.dicho = true; tags[i].lastChild.lastChild.textContent = num(g.pts); } }
  });
}
/** Enel flota en su nube con el bastón; cuando castiga, lo levanta. */
function dios(dt, ms) {
  const [x, y, z] = CASA(), b = Math.sin(ms / 900) * 0.07, s = mix(0.68, 0.84, k); pega = Math.max(0, pega - dt * 1.6); const q = pega > 0 ? golpe() : 0; enel.root.position.set(x, y + b, z); enel.root.scale.setScalar(s); enel.root.rotation.set(0, mix(0, 0.32, k), 0); mundo.trono.position.set(x, y + b, z + 0.05); mundo.trono.scale.setScalar(s * 1.3); if (!enel.anim) { enel.anim = true; enel.anima("idle"); } enel.update(dt);
  turn(enel, "upperR", Z, -0.5 - q * 0.95); turn(enel, "foreR", Z, -0.2 - q * 0.35); turn(enel, "head", X, Math.sin(ms / 1300) * 0.05 - q * 0.12); turn(enel, "head", Y, Math.sin(ms / 1700) * 0.12);
  enel.root.updateMatrixWorld(true); enel.bones.handR.getWorldPosition(a0); mundo.baston.position.set(a0.x - 0.06 * s, a0.y + (0.12 + q * 0.3) * s, a0.z + 0.1 * s); mundo.baston.rotation.set(0.05, 0, 0.16 + q * 0.5); mundo.baston.scale.setScalar(s * 0.92); mundo.baston.updateMatrixWorld(true);
  if (!calm && Math.random() < dt * 0.8) { const a = Math.random() * 6.28; mundo.rayo(V(x + Math.cos(a) * 0.6 * s, y + (1.3 + Math.sin(a) * 0.7) * s, z - 0.2), V(x + Math.cos(a) * 1.5 * s, y + (1.3 + Math.sin(a) * 1.3) * s, z - 0.1), { grosor: 0.02, vida: 0.16, quiebra: 0.16, color: "#9fd0ff" }); }
}
function script(ms) {
  const v = playing() ? room.view : null; $("top").hidden = !v || ended || v.phase === "intro" || v.phase === "empate"; if (!v || ended) return; const t = now() - v.at;
  if (v.phase !== "intro") $("cual").textContent = v.heat ? T("Desempate", "Tiebreak") : T(`Carta ${Math.max(1, v.i + 1)} de ${v.total}`, `Card ${Math.max(1, v.i + 1)} of ${v.total}`); $("top").classList.toggle("doble", v.doble); $("top").classList.toggle("cerro", v.phase === "sale");
  if (v.phase === "intro") intro(v, t); else if (v.phase === "play") carta(v, now()); else if (v.phase === "sale") sale(v, t); else if (v.phase === "empate") empate(v, t);
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew) return;
  script(ms); frameCamera(dt); if (!paused()) gente(dt, ms); dios(dt, ms); mundo.mueve(dt, ms); sacri.pinta(dt); stage.pintar(dt);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);

/** En este aparato: las mismas reglas y tres que juegan solos. Las cartas de la prueba se piden ya con sus llaves. */
async function demo() {
  const n = 4, own = HASH.has("ver") ? -1 : 0, level = Number(HASH.get("d")) || 2, pide = Number(HASH.get("n")) || 6, r = await fetch(`/api/juegos/mantra?d=${level}&n=${pide}`); if (!r.ok) throw new Error(`cartas ${r.status}`); const { lote } = await r.json();
  const names = (HASH.get("a") ? HASH.get("a").split(",") : ["@tu", "@roy", "@ana", "@beto"]).slice(0, n), m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Date.now() + 300, { level, cartas: pide, lote, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; m.view = JSON.parse(JSON.stringify(R.view(s))); m.places = R.places(s); estado({ ...m }); };
  if (HASH.has("ya")) s.until = Date.now() + 700; const tino = [0.9, 0.82, 0.74, 0.66][level - 1], plan = new Map();
  sala = { jugada: (d) => { const i = own; setTimeout(() => { if (R.move(s, i, d, Date.now())) send(); }, Number(HASH.get("lag")) || 30); }, ahora: () => Date.now(), salir() {} };
  setInterval(() => {
    const t = Date.now(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; }
    if (s.phase === "play" && !(s.sac && !s.sac.fin)) s.players.forEach((p, i) => { if ((i === own && !HASH.has("solo")) || !p.in || p.r) return; const key = `${s.i}·${i}`; if (!plan.has(key)) plan.set(key, { en: s.T * (0.24 + Math.random() ** 0.8 * 0.66), i: Math.random() < tino ? lote[s.i].ok : Math.floor(Math.random() * 4), no: Math.random() < 0.05 }); const q = plan.get(key); if (!q.no && t - s.abre >= q.en && R.move(s, i, { c: s.i, i: q.i, t: Math.round(q.en) }, t)) any = true; });
    if (sacri.prueba(R, s, t) || any) send();
  }, 16);
  estado(m); send();
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); mundo = crearMundo(stage); lienzo = crearLienzo(mundo.lona, () => mundo.truena(0.8)); lienzo.limpia(); cartas = crearCartas((u) => `/api/juegos/mantra/${u}`); c.listo(stage.renderer);
    enel = c.crear({ color: COLORES[0], ropa: TRAJES.enel.ropa }); await enel.lista; enel.cara("cat"); scene.add(enel.root); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) await demo(); else estado(room); await stage.calienta(crew, [enel, ...guys], mundo.dibujos); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__mantra = { get room() { return room; }, get guys() { return guys; }, stage, toco, get mundo() { return mundo; }, get enel() { return enel; }, get cartas() { return cartas; } };
