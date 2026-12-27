// «Bombazo en Alabasta»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en bombas-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&d=2][&g=2][&n=4][&bucle=1][&a=@uno,@dos…]   en este aparato, sin guardar nada, contra tres que juegan solos
// Palanca a la izquierda (o WASD / flechas) y Bomba (Espacio); con el puño de goma, también Lanzar (J). Lo tuyo se ve al instante: aquí se repite la misma cuenta de la
// sala con lo que todavía no contesta (`loc`), y las mechas, el fuego y las piedras corren solos a su hora (`eco`). Mientras esperas puedes practicar (`ensayo`).
import * as THREE from "three";
import * as REGLAS from "./bombas-reglas.js";
import * as audio from "./bombas-audio.js";
import { crearBot } from "./bombas-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { ALTO, crearMundo, icono, TONO } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && (/(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] ?? (navigator.language?.toLowerCase().startsWith("es") ? "es" : "en")) === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#ffb52a", "#2f8df0", "#ff5a3a", "#22a862", "#ffffff"], TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
const { W, H, DX, DZ, vivo } = REGLAS, CX = (W - 1) / 2, CZ = (H - 1) / 2;
const PODERES = [T("+1 bomba", "+1 bomb"), T("Más fuego", "More fire"), T("Más rápido", "Faster"), T("Pateas bombas", "Kick bombs"), T("Avientas bombas", "Throw bombs")], MALES = ["", T("¡Bombas solas!", "Bombs drop by themselves!"), T("¡Corres de más!", "Way too fast!"), T("¡Todo al revés!", "Everything's backwards!"), T("¡Mecha corta!", "Short fuses!"), T("¡Qué lento!", "So slow!")];
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.6, X = V(1), Z = V(0, 0, 1);
let mundo, crew, mr5, guys = [], mio, shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a1 = V(), a3 = V();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], fichas = [], ended = false, seenPhase = "", countdown = 9;
let loc = null, pend = [], qn = 0, ensayo = null; // la copia que corre aquí · lo que mandé y la sala no contesta · la práctica
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
const vista = () => (playing() ? room.view : ensayo), reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), hex = (i) => (i >= 0 ? (COLORES[room.seats[i].color] ?? COLORES[0]) : "#ff5a3a"), quien = (i) => (i === me() ? T("tú", "you") : (room.seats[i]?.name ?? ""));

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}·${s.avatar}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root, g.pato); $("tags").replaceChildren(); $("marca").replaceChildren(); guys = []; tags = []; fichas = []; ensayo = loc = null;
  room.seats.forEach((s, i) => {
    const color = hex(i), g = crew.crear({ color, ropa: TRAJES.alabasta.ropa }), own = i === me(); g.root.scale.setScalar(SIZE); scene.add(g.root); g.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide));
    g.pato = mundo.crearPato(color); g.pato.scale.setScalar(0.92); g.pato.visible = false; scene.add(g.pato); Object.assign(g, { giro: 0, visto: {}, puff: 0, lejos: true }); guys.push(g);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}` }, s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name), el("b", { className: "n", textContent: "0" }), el("i")); f.style.setProperty("--c", color); $("marca").append(f); fichas.push(f);
  });
  if (me() >= 0) mio.material.color.set(hex(me())).lerp(new THREE.Color("#ffffff"), 0.4);
}
function arma() {
  if (mundo) return; mundo = crearMundo(stage); mr5 = crew.crear({ color: COLORES[1], ropa: TRAJES.mr5.ropa }); mr5.root.scale.setScalar(SIZE * 1.2); mr5.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide)); scene.add(mr5.root);
  mio = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.48, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false })); mio.visible = false; mio.renderOrder = 1; scene.add(mio);
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("alto", vista()?.phase === "gana"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.96) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, esconde: (i) => { guys[i].pato.visible = false; if (i === me()) mio.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(at, text, k, otro) { if (calm && otro) return; const [x, y] = project(at), e = el("div", { className: `pop k${k}${otro ? " otro" : ""}`, textContent: text }); e.style.setProperty("--x", `${clamp(x, 80, innerWidth - 80)}px`); e.style.setProperty("--y", `${y}px`); $("pops").append(e); setTimeout(() => e.remove(), 1150); }
const dibujito = (k, s = 48) => { const c = Object.assign(document.createElement("canvas"), { width: s * 2, height: s * 2 }); icono(c.getContext("2d"), k, (s * 2) / 128); return c; };
const pistas = () => el("div", { className: "premio pistas" }, ...[T("Más bombas", "More bombs"), T("Más fuego", "More fire"), T("Más rápido", "Faster"), T("Patear", "Kick"), T("Aventar", "Throw"), T("Malo", "Bad")].map((t, k) => el("span", {}, dibujito(k), t)));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com\u200b/juegos", "Go to oharatcg.com\u200b/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio como", textContent: T("Deja una bomba y quítate: truena en cruz. Rompe barriles, junta poderes y vuela a los demás. ¡Practica aquí!", "Drop a bomb and get away: it blasts in a cross. Break barrels, grab powers and blow up the others. Practice here!") }), pistas()] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [`${p.score} ★`, b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", hex(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; for (const id of ["pad", "palanca", "teclas", "say", "poderes", "marca"]) $(id).hidden = true; said = ""; $("big").hidden = true;
  sinBombas(); mundo.limpia(); mundo.despeja(true); podio = rank.map((p) => p.seat); guys.forEach((g, i) => { const [x, z] = LUGAR[podio.indexOf(i)] ?? [0, 0]; g.root.position.set(x, mundo.ESCALON[podio.indexOf(i)] ?? 0, z); g.root.rotation.set(0, 0, 0); g.root.visible = true; g.pato.visible = false; g.anima(podio[0] === i ? "dance" : "stand"); g.cara(podio[0] === i ? "happy" : podio.indexOf(i) === 1 ? "open" : "cry"); });
  audio.volumen(0.14); audio.musica("suave"); audio.efecto("gana"); mundo.repica(); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V(0, 1.8, 0.4), 22, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
let podio = null; const LUGAR = [[0, 0.5], [-1.35, 0.05], [1.35, 0.05], [-2.45, -0.3]];

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const v0 = m.view; arma(); seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return; }
  if (ensayo) { ensayo = null; olvida(); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); if (seenPhase !== `${v0.phase}${v0.ronda}.${v0.heat}`) { seenPhase = `${v0.phase}${v0.ronda}.${v0.heat}`; phase(v0); }
  adelanta(); gente(v0);
}
/** Llegó solo lo de alguien que caminó. */
function pedacito(d) { const v = playing() ? room.view : null; if (!v?.players[d.i]) return; v.players[d.i] = d.p; adelanta(); }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { sinBombas(); mundo.limpia(); mundo.despeja(false); pend = []; loc = null; tronaron.clear(); cayeron.clear(); for (const g of guys) { g.visto = {}; g.lejos = true; g.root.visible = true; } }
const tronaron = new Set(), cayeron = new Set();
let quieto = false;
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); pend = []; }
function phase(v) {
  countdown = 9; pend = []; lluvia = 0;
  if (v.phase === "intro" || v.phase === "listos") { olvida(); audio.musica(v.phase === "intro" ? "suave" : "patio"); audio.volumen(0.3); guys.forEach((g, i) => { g.anima("idle"); g.cara("open"); g.root.rotation.set(0, 0, 0); }); if (v.phase === "listos") { big(v.heat ? T("¡Desempate!", "Tiebreak!") : T(`Ronda ${v.ronda}`, `Round ${v.ronda}`), 1.4); audio.efecto("ya"); } }
  if (v.phase === "play") { audio.musica("patio"); if (real() - v.at < 1500) { big(T("¡A tronar!", "Blast off!"), 1); audio.efecto("ya"); } }
  if (v.phase === "gana") gano(v);
  if (v.phase === "over") { ended = true; setTimeout(podium, 300); }
}
let lluvia = 0; // 0 · 1 cayendo por la orilla · 2 cerrando el centro
function gano(v) {
  const i = v.g.by; audio.musica("suave"); audio.volumen(0.12);
  if (i < 0) { audio.efecto("nadie"); setTimeout(() => big(T("¡Cayeron juntos!", "Down together!"), 2.4, true), 350); return; }
  setTimeout(() => { if (ended) return; $("aviso").hidden = true; big(i === me() ? T("¡Ganaste la ronda!", "You won the round!") : T(`¡Ronda de ${room.seats[i].name}!`, `${room.seats[i].name} wins the round!`), 2.6); audio.efecto("gana"); mundo.repica(); fichas[i].classList.remove("mas"); void fichas[i].offsetWidth; fichas[i].classList.add("mas"); for (let k = 0; k < 4; k++) setTimeout(() => !ended && brillos(guys[i].root.position.clone().setY(1.6), 22, CONFETI, { up: 5, spread: 3, size: 0.36, life: 1.3 }), k * 380); }, 900);
}
/** Lo nuevo de la gente: quién cayó, quién agarró un poder, a quién se le pegó el fantasma. Lo que ya estaba al llegar no suena. */
function gente(v) {
  const t = now(), tarde = (at) => t - at > 1500;
  v.players.forEach((p, i) => {
    const g = guys[i], s = g.visto, own = i === me(), k = own || me() < 0 ? 1 : 0.4, at = g.root.position;
    if (p.out && p.out !== s.out && s.lista && !tarde(p.out)) {
      const c = mundo.P(p.mx, p.mz); mundo.dibujo("boom", V(c.x, 0.7, c.z), { de: 0.7, a: 2.1, vida: 0.3, detras: false }); mundo.humo(V(c.x, 0.5, c.z), 7, { size: 0.9, color: "hollin", up: 1.5, spread: 1.5, vida: 0.8 }); audio.efecto("cae", own || p.por === me() || me() < 0 ? 1 : 0.6); g.cara("ouch", 1.6); if (own) { shake = Math.max(shake, 1.2); navigator.vibrate?.(260); }
      const txt = p.piedra ? T("¡Aplastado!", "Squashed!") : p.por === i ? T("¡Con su propia bomba!", "Own bomb!") : own ? T(`¡Te voló ${quien(p.por)}!`, `${quien(p.por)} got you!`) : p.por === me() ? T(`¡Volaste a ${quien(i)}!`, `You got ${quien(i)}!`) : T(`${quien(p.por)} voló a ${quien(i)}`, `${quien(p.por)} got ${quien(i)}`); aviso(own && p.por === i ? T("¡Tu propia bomba!", "Your own bomb!") : own && p.piedra ? T("¡Te cayó una piedra!", "A stone got you!") : p.por === i || p.piedra ? `${own ? "" : `${quien(i)}: `}${txt}` : txt, own ? "mal" : p.por === me() ? "bien" : "");
    } s.out = p.out;
    if (p.ult && p.ult.a !== s.ult && s.lista && !tarde(p.ult.a) && vivo(p)) { const malo = p.ult.k === 5; audio.efecto(malo ? "malo" : "poder", k); if (own) { pop(a3.copy(at).setY(1.5), malo ? MALES[p.c?.k ?? 0] || T("¡Uy!", "Oops!") : PODERES[p.ult.k], malo ? "mal" : "bien"); navigator.vibrate?.(malo ? [60, 40, 60] : 20); } if (!malo) { brillos(a1.copy(at).setY(0.7), 9, [TONO[p.ult.k], "#ffffff"], { up: 3, spread: 1.6, size: 0.3, life: 0.6 }); g.cara("happy", 0.8); } } s.ult = p.ult?.a;
    if (p.c && p.c.a !== s.c && s.lista && !tarde(p.c.a) && p.ult?.a !== p.c.a) { audio.efecto("malo", k); if (own) pop(a3.copy(at).setY(1.5), MALES[p.c.k], "mal"); } s.c = p.c?.a;
    if (p.pego && p.pego !== s.pego && s.lista && !tarde(p.pego)) { audio.efecto("aguanta", k); mundo.dibujo("chispa", a1.copy(at).setY(0.8), { de: 0.4, a: 1.5, vida: 0.25, detras: false }); g.cara("ouch", 0.8); if (own) { shake = Math.max(shake, 0.8); navigator.vibrate?.(120); pop(a3.copy(at).setY(1.5), T("¡Cuidado!", "Careful!"), "mal"); } } s.pego = p.pego;
    if (p.k && p.k.a !== s.k && s.lista && !tarde(p.k.a)) { audio.efecto("marea", k); mundo.dibujo("chispa", a1.copy(at).setY(1.2), { de: 0.3, a: 1.2, vida: 0.22, detras: false }); g.cara("stars", 1); if (own) navigator.vibrate?.(90); } s.k = p.k?.a;
    if (p.pat && p.pat !== s.pat && s.lista && !tarde(p.pat)) audio.efecto("patea", k); s.pat = p.pat;
    const num = String(p.n); const cuenta = fichas[i].querySelector(".n"); if (cuenta.textContent !== num) cuenta.textContent = num; fichas[i].classList.toggle("out", !vivo(p) && v.phase === "play"); s.lista = true;
  });
}
let avisoT; function aviso(text, tipo = "") { const a = $("aviso"); clearTimeout(avisoT); a.hidden = false; a.textContent = text; a.className = tipo; void a.offsetWidth; a.classList.add("show"); avisoT = setTimeout(() => (a.hidden = true), 2300); }

// ---------- Bombas, fuego, barriles y piedras: salen de la copia que corre aquí ----------
const bombas = new Map();
function sinBombas() { for (const o of bombas.values()) scene.remove(o.g); bombas.clear(); }
function cosas(v, t, ms) {
  const s = ms / 1000, nuevas = v.phase === "play", ids = new Set(v.bo.map((b) => b.id)); for (const [id, o] of bombas) if (!ids.has(id)) { scene.remove(o.g); bombas.delete(id); }
  for (const b of v.bo) {
    let o = bombas.get(b.id); if (!o) { const g = mundo.crearBomba(hex(b.by)); scene.add(g); o = { g, m: 0, x: b.x, z: b.z }; bombas.set(b.id, o); if (nuevas && t - b.a < 700 && !b.v) audio.efecto("pon", b.by === me() || me() < 0 ? 1 : 0.35); }
    if (b.m && b.m.a !== o.m) { o.m = b.m.a; if (b.v && t - b.m.a < 500) audio.efecto(b.m.n === 1 ? "bota" : "avienta", b.by === me() || me() < 0 ? 0.9 : 0.35); }
    const g = o.g, queda = b.u - t, k = clamp(1 - queda / 2600), nace = clamp((t - b.a) / 130); let y = 0;
    if (b.m && t < b.m.u) { const u = clamp((t - b.m.a) / (b.m.u - b.m.a)), n = b.v ? b.m.n : 1; let x = b.m.x0 + DX[b.m.d] * n * u, z = b.m.z0 + DZ[b.m.d] * n * u; if (b.v) { x = ((x + 0.5 + W) % W) - 0.5; z = ((z + 0.5 + H) % H) - 0.5; y = Math.sin(Math.PI * u) * (n > 1 ? 1.7 : 0.75) + (n > 1 ? 0.6 * (1 - u) : 0.5); } mundo.P(x, z, 0, g.position); const h = mundo.haciaMundo(b.m.d); g.rotation.set(h.z * u * 6.28, 0, -h.x * u * 6.28); if (!b.v) g.rotation.set(0, 0, 0); } else { mundo.P(b.x, b.z, 0, g.position); g.rotation.set(0, 0, 0); }
    g.position.y = y; const late = 0.5 + 0.5 * Math.sin(s * (7 + k * k * 22)), z = (0.5 + 0.5 * nace) * (1 + late * (0.05 + k * 0.11)); g.scale.set(z * (1 + (1 - nace) * 0.3), z * (1 - late * 0.03), z * (1 + (1 - nace) * 0.3)); g.userData.arde(k, s);
  }
  let truenan = 0; for (const e of v.ll) { if (t < e.a || tronaron.has(e.id)) continue; tronaron.add(e.id); if (t - e.a > 450) continue; const c = mundo.P(e.x, e.z), cerca = me() < 0 || !v.players[me()] ? 0.8 : clamp(1.25 - Math.hypot(guys[me()].root.position.x - c.x, guys[me()].root.position.z - c.z) / 12, 0.45); mundo.dibujo("boom", V(c.x, 0.6, c.z), { de: 0.5, a: 1.7, vida: 0.16, detras: false }); mundo.onda(c, { r: 1.3 + e.r * 0.35, color: "#ffe0a0", vida: 0.35 }); REGLAS.fuego(e).forEach(([x, z], i) => { if (i % 2 === 0) mundo.dibujo("hollin", mundo.P(x, z, 0.4), { de: 0.25, a: 0.75, vida: 0.75, espera: 0.3, v: V(0, 1.1, 0), alpha: 0.75 }); }); shake = Math.min(1.5, Math.max(shake, cerca * 0.62)); if (truenan++ < 4) audio.efecto("boom", cerca, e.x + e.z + truenan); }
  mundo.arde(v.ll, t); const rotos = mundo.patio(v.m, v.md, v.phase === "play" ? v.mda : 1e15, t, REGLAS.NIVEL[v.level].cae); rotos.forEach((i, n) => { mundo.astillas(mundo.P(i % W, Math.floor(i / W))); if (n < 3) audio.efecto("barril", 0.6); });
  for (const c of v.ca) { const id = `${c.x},${c.z}`; if (cayeron.has(id) || t < c.a) continue; cayeron.add(id); if (t - c.a > 600) continue; mundo.golpe(mundo.P(c.x, c.z)); audio.efecto("piedra", 0.75); shake = Math.max(shake, 0.34); }
  mundo.poderes(v.it, t, s); const ola = v.md >= REGLAS.PARA ? 2 : 1; if (v.phase === "play" && lluvia < ola && t > v.mda - 1700 && v.mda < 1e14) { lluvia = ola; if (t < v.mda + 1500) { big(ola > 1 ? T("¡Se cierra todo!", "Closing in!") : T("¡Caen piedras!", "Falling stones!"), 1.7, true); audio.efecto("campana"); mundo.repica(); } audio.musica("piedras"); }
}

// ---------- Lo que mandé y la sala todavía no contesta ----------
function adelanta() {
  const v = vista(), i = me(); if (!v) return void (loc = null); if (v === ensayo) return void (loc = v); const c = structuredClone(v); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); const t = now(); pend = pend.filter((m) => m.q > v.players[i].q && t - m.t < 1600); if (v.phase === "play") for (const m of pend) { REGLAS.eco(c, m.t); REGLAS.juega(c, i, m, m.t); } } loc = c;
}
let palanca = -1, crudo = -1, poneYa = 0, tiraYa = 0, mandado = 0;
const girada = (d) => (d < 0 || !mundo?.acostada ? d : (d + 1) % 4); // en la pantalla acostada el patio está girado
function manda(extra) {
  const t = Math.round(reloj(vista(), now())), m = { q: ++qn, t, d: palanca, ...extra }; mandado = performance.now(); if (ensayo && !playing()) { if (extra?.b) setTimeout(() => $("espera").classList.add("juega"), 1200); REGLAS.move(ensayo, me(), m, t); return adelanta(); }
  pend.push(m); sala.jugada(m); if (loc) { REGLAS.eco(loc, t); REGLAS.juega(loc, me(), m, t); }
}
/** Hacia dónde mandé caminar (con el fantasma «al revés» lo que se ve es lo contrario). */
const pedido = (p) => (vivo(p) && p.c?.k === 3 && p.d >= 0 ? (p.d + 2) % 4 : p.d);
/** En cada cuadro: manda lo que cambió. La bomba espera un momentito si todavía no cabe. */
function juega(v, t) {
  const i = me(), p = loc?.players[i]; palanca = girada(crudo); if (!p || HASH.has("ver") || HASH.has("solo") || v.phase !== "play" || paused() || t < v.wait || !p.in || ended) { poneYa = tiraYa = 0; return; }
  const ms = performance.now(), pato = !vivo(p), marea = p.k && t < p.k.u; if (pato && t < p.t) { poneYa = tiraYa = 0; return; }
  if (poneYa && pato) { tiraYa = poneYa; poneYa = 0; }
  if (poneYa) { if (REGLAS.puedeDejar(loc, i, t)) { poneYa = 0; return manda({ b: 1 }); } if (ms - poneYa > 240) { poneYa = 0; audio.efecto("no"); } }
  if (tiraYa) { if (REGLAS.agarra(loc, i, t)) { tiraYa = 0; return manda({ g: 1 }); } if (ms - tiraYa > 240) { tiraYa = 0; audio.efecto("no"); } }
  if (palanca !== pedido(p) && !marea && ms - mandado > (palanca < 0 ? 20 : 45)) manda({});
}
/** Mientras espera a los demás: un patio de práctica solo en este teléfono. Nadie cae. */
function practica() {
  if (me() < 0 || HASH.has("bucle")) return; ensayo = REGLAS.create(room.seats.length, (Math.random() * 2 ** 32) >>> 0, now(), { level: room.level ?? 2, gana: 1 }); ensayo.until = now(); REGLAS.advance(ensayo, now()); ensayo.practica = true; ensayo.mda = 1e15; ensayo.mr = 0; olvida(); adelanta(); gente(ensayo);
}

// ---------- Controles ----------
const deDedo = new Map(); let base = null; const teclas = [], R0 = 54, TACTIL = matchMedia("(pointer: coarse)").matches;
function controles() { const va = me() >= 0 && !MIRA && !ended && !HASH.has("ver"); $("pad").hidden = !va; $("palanca").hidden = !va || (!TACTIL && !base); $("teclas").hidden = !va || TACTIL; if (!TACTIL && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> caminar · <kbd>Espacio</kbd> bomba · <kbd>J</kbd> lanzar", "<kbd>WASD</kbd> or <kbd>arrows</kbd> walk · <kbd>Space</kbd> bomb · <kbd>J</kbd> throw"); if (va && !base) reposo(); }
function reposo() { const k = innerHeight < 480 ? 80 : 92; $("palanca").style.setProperty("--x", `${k}px`); $("palanca").style.setProperty("--y", `${innerHeight - k - (innerHeight < 480 ? 4 : 18)}px`); $("palanca").style.setProperty("--dx", "0px"); $("palanca").style.setProperty("--dy", "0px"); $("palanca").classList.remove("on"); }
addEventListener("resize", () => !base && reposo());
/** Cuatro direcciones. Para cambiar de eje hay que pasarse tantito: el dedo chueco no hace zigzag. */
function rumbea() {
  if (base) { const x = base.dx, y = base.dy, l = Math.hypot(x, y); if (l < 10) crudo = -1; else { const h = Math.abs(x), z = Math.abs(y), era = crudo < 0 ? 0 : crudo % 2 === 0 ? 1.28 : 0.78; const horiz = era ? h * era > z : h > z; crudo = horiz ? (x > 0 ? 0 : 2) : y > 0 ? 1 : 3; } const k = l > R0 ? R0 / l : 1; $("palanca").style.setProperty("--dx", `${x * k}px`); $("palanca").style.setProperty("--dy", `${y * k}px`); return; }
  crudo = teclas.length ? RUMBO[teclas.at(-1)] : -1; // la última que apretó manda
}
const RUMBO = { KeyD: 0, ArrowRight: 0, KeyS: 1, ArrowDown: 1, KeyA: 2, ArrowLeft: 2, KeyW: 3, ArrowUp: 3 };
const aprieta = (id, on) => { $(id).classList.toggle("on", on); if (on) { if (id === "tira") tiraYa = performance.now(); else poneYa = performance.now(); } };
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); const b = e.target.closest?.("#pon,#tira"); if (me() < 0 || ended) return;
  if (b) { deDedo.set(e.pointerId, b.id); return aprieta(b.id, true); }
  if (e.pointerType === "mouse" && !TACTIL) return;
  if (!base && e.clientX < innerWidth * 0.6) { base = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; $("palanca").hidden = false; $("palanca").classList.add("on"); $("palanca").style.setProperty("--x", `${base.x}px`); $("palanca").style.setProperty("--y", `${base.y}px`); rumbea(); }
}, { passive: false });
addEventListener("pointermove", (e) => {
  if (base?.id !== e.pointerId) return; base.dx = e.clientX - base.x; base.dy = e.clientY - base.y; const l = Math.hypot(base.dx, base.dy); // si se pasa, la palanca lo sigue: cambiar de rumbo siempre es rápido
  if (l > R0) { const k = (l - R0) / l; base.x += base.dx * k; base.y += base.dy * k; base.dx = e.clientX - base.x; base.dy = e.clientY - base.y; $("palanca").style.setProperty("--x", `${base.x}px`); $("palanca").style.setProperty("--y", `${base.y}px`); } rumbea();
}, { passive: true });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { if (base?.id === e.pointerId) { base = null; reposo(); rumbea(); controles(); } const id = deDedo.get(e.pointerId); if (id) { deDedo.delete(e.pointerId); aprieta(id, false); } });
const ACCION = { Space: "pon", KeyE: "pon", KeyJ: "tira", Enter: "tira", KeyK: "tira" };
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey) return; const a = ACCION[e.code], m = RUMBO[e.code] !== undefined; if (!a && !m) return; if (e.target.closest?.("#sonidos,#sacri,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (a) aprieta(a, true); else { teclas.push(e.code); rumbea(); } });
addEventListener("keyup", (e) => { const a = ACCION[e.code]; if (a) $(a).classList.remove("on"); const i = teclas.indexOf(e.code); if (i >= 0) { teclas.splice(i, 1); rumbea(); } });
const suelta = () => { teclas.length = 0; deDedo.clear(); base = null; for (const id of ["pon", "tira"]) $(id).classList.remove("on"); poneYa = tiraYa = 0; reposo(); rumbea(); }; addEventListener("blur", suelta); document.addEventListener("visibilitychange", () => document.hidden && suelta());

// ---------- La gente ----------
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * k; }, mira = (d) => { const h = mundo.haciaMundo(d); return Math.atan2(h.x, h.z); };
const ESTRELLAS = [], FANTASMAS = [], FANT = (() => { const c = Object.assign(document.createElement("canvas"), { width: 128, height: 128 }); icono(c.getContext("2d"), 5); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
function flota(list, k, map, size) { let s = list[k]; if (!s) { s = list[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })); s.renderOrder = 10; s.scale.setScalar(size); scene.add(s); } s.visible = true; return s; }
function mueve(dt, t, ms) {
  if (ended && podio) return guys.forEach((g, i) => { g.pato.visible = false; g.update(dt); if (podio[0] === i) return; });
  const v = loc ?? vista(); let mareos = 0, fant = 0;
  if (!v) return guys.forEach((g, i) => { const [x, z] = [[1, 1], [W - 2, H - 2], [W - 2, 1], [1, H - 2]][i]; mundo.P(x, z, 0, g.root.position); g.root.rotation.set(0, 0, 0); g.anima("idle"); g.update(dt); });
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === me(), pos = g.root.position, s = ms / 1000; if (v.sac && (i === v.sac.a || i === v.sac.b) && !p.in) { g.root.visible = g.pato.visible = false; return; }
    if (!p.in && !v.sac) { g.root.visible = g.pato.visible = false; return; } g.root.visible = true; const at = REGLAS.donde(v, p, t);
    if (!vivo(p)) { // sale volando y se sube a su pato, arriba de la barda
      const sube = p.out > 0 ? (t - p.out) / 1600 : 1, w = mundo.P(at.x, at.z, ALTO, a1), dir = p.d >= 0 && v.phase === "play" ? p.d : REGLAS.adentro(p.x), va = p.d >= 0 && v.phase === "play" && t > p.t && Math.hypot(pos.x - w.x, pos.z - w.z) > 0.004;
      if (sube < 1) { const o = mundo.P(p.mx, p.mz, 0, a3), u = clamp((sube - 0.12) / 0.88), e = suave(u); pos.set(mix(o.x, w.x, e), mix(0.1, ALTO + 0.42, e) + Math.sin(Math.PI * u) * 3.4, mix(o.z, w.z, e)); g.giro = 0; g.root.rotation.set(-u * TAU * 2, 0, Math.sin(u * 9) * 0.3); g.anima("panic"); g.cara(u > 0.8 ? "cry" : "ouch"); g.update(dt); g.pato.visible = sube > 0.42; if (g.pato.visible) { const k = clamp((sube - 0.42) / 0.3); g.pato.position.set(w.x, ALTO, w.z); g.pato.scale.setScalar(0.92 * Math.max(0.01, 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2)); g.pato.rotation.y = mira(REGLAS.adentro(p.x)); g.pato.userData.corre(s, false); } if (ms > g.puff && !calm) { g.puff = ms + 50; mundo.humo(pos.clone().setY(pos.y + 0.4), 1, { size: 0.45, color: "hollin", up: 0.2, spread: 0.2, vida: 0.5, cerca: 0.1 }); } if (!g.visto.pato && sube > 0.45) { g.visto.pato = true; audio.efecto("pato", own || me() < 0 ? 1 : 0.5); mundo.humo(V(w.x, ALTO + 0.1, w.z), 4, { size: 0.5, up: 0.6, spread: 1, vida: 0.35 }); } return; }
      const k = g.lejos ? 1 : 1 - Math.exp(-dt * (own ? 30 : 15)); g.lejos = false; pos.x += (w.x - pos.x) * k; pos.z += (w.z - pos.z) * k; const salto = va ? Math.abs(Math.sin(s * 22)) * 0.07 : 0; pos.y = ALTO + 0.36 + salto; g.giro = corre(g.giro, mira(dir), Math.min(1, dt * 14)); g.pato.visible = true; g.pato.scale.setScalar(0.92); g.pato.position.set(pos.x, ALTO + salto, pos.z); g.pato.rotation.y = g.giro; g.pato.userData.corre(s, va); g.root.rotation.set(0, g.giro, 0); g.anima("sit"); g.update(dt); if (REGLAS.CADA - (p.g - t) < 300) { const u = clamp((REGLAS.CADA - (p.g - t)) / 300); turn(g, "upperL", X, -2.2 * Math.sin(Math.PI * u)); turn(g, "upperR", X, -2.2 * Math.sin(Math.PI * u)); } return;
    }
    g.pato.visible = false; g.visto.pato = false; const w = mundo.P(at.x, at.z, 0, a1); if (g.lejos || Math.hypot(w.x - pos.x, w.z - pos.z) > 2.2) { pos.copy(w); g.lejos = false; g.giro = mira(p.f); }
    if (v.phase === "gana") return festeja(g, i, v, t, dt); const antes = a3.copy(pos), k = 1 - Math.exp(-dt * (own ? 38 : 17)); pos.x += (w.x - pos.x) * k; pos.z += (w.z - pos.z) * k; pos.y = 0; const anda = v.phase === "play" && !paused() && Math.hypot(pos.x - antes.x, pos.z - antes.z) > dt * 0.5, marea = p.k && t < p.k.u;
    if (marea) { g.anima("sit"); g.cara("stars"); for (let n = 0; n < 3; n++) { const q = flota(ESTRELLAS, mareos++, mundo.DIBUJOS.estrellita, 0.24), a = ms / 260 + (n * TAU) / 3; q.position.set(pos.x + Math.cos(a) * 0.46, 1.36 + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.32); } }
    else if (v.phase === "play" && p.d >= 0 && t > p.t) { g.anima(anda ? "run" : "idle"); if (anda && ms > g.puff) { g.puff = ms + (p.v > 4.4 ? 130 : 230); const h = mundo.haciaMundo(p.f); mundo.humo(V(pos.x - h.x * 0.25, 0.05, pos.z - h.z * 0.25), 1, { size: 0.24, up: 0.35, spread: 0.3, vida: 0.3, cerca: 0.05, alpha: 0.75 }); } } else g.anima("idle");
    g.giro = corre(g.giro, v.phase === "play" ? mira(p.f) : 0, Math.min(1, dt * 20)); g.root.rotation.set(anda ? 0.1 : 0, g.giro, 0, "YXZ"); g.update(dt); if (p.pat && t - p.pat < 260) { const u = (t - p.pat) / 260; turn(g, "thighR", X, -1.5 * Math.sin(Math.PI * u)); }
    if (p.inm > t && p.pego) g.root.visible = Math.floor(ms / 70) % 2 === 0; if (p.c) { const q = flota(FANTASMAS, fant++, FANT, 0.5); q.position.set(pos.x + Math.sin(s * 3 + i) * 0.42, 0.95 + Math.sin(s * 5) * 0.07, pos.z + Math.cos(s * 3 + i) * 0.2 + 0.1); q.material.opacity = p.c.u - t < 1500 ? 0.4 + Math.abs(Math.sin(s * 9)) * 0.6 : 0.95; }
  });
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false; for (let k = fant; k < FANTASMAS.length; k++) FANTASMAS[k].visible = false;
}
/** Quien ganó la ronda brinca con los brazos arriba, viendo a la cámara. */
function festeja(g, i, v, t, dt) { const e = (t - v.g.at) / 1000, pos = g.root.position; g.giro = corre(g.giro, 0, Math.min(1, dt * 8)); g.root.rotation.set(0, g.giro, 0); if (i !== v.g.by) { g.anima("stand"); g.update(dt); return; } const alto = suave((e - 0.4) / 0.3); pos.y = Math.abs(Math.sin(e * 5.4)) * 0.26 * alto; g.anima("stand"); g.cara("happy"); g.update(dt); turn(g, "upperL", Z, 1.45 * alto); turn(g, "upperR", Z, -1.45 * alto); turn(g, "foreL", Z, 0.5 * alto); turn(g, "foreR", Z, -0.5 * alto); }
/** Mr. 5 en su balcón: mira y se burla (no juega). */
function anfitrion(v, dt, ms) { const h = mundo.host; mr5.root.position.set(h.x, h.y, h.z); mr5.root.rotation.y = Math.sin(ms / 1700) * 0.22; mr5.anima(v?.phase === "gana" || ended ? "chin" : "stand"); mr5.cara("cat"); mr5.update(dt); turn(mr5, "upperL", Z, -0.15); turn(mr5, "upperR", X, -0.75); turn(mr5, "foreR", X, -1.35); }

// ---------- Cada cuadro ----------
let view = null, last = performance.now(); const cam = V(), foco = V(), ancho = () => innerWidth > innerHeight * 1.02;
/** De dónde se ve: el patio completo siempre; de cerca solo la entrada, quien gana la ronda y el podio. */
function toma(v, t) {
  const ac = mundo.acostada, w = ac ? H : W, h = ac ? W : H, todo = { x: 0, y: 0, z: -0.35, w: w + 0.9, h: h * 0.885 + 1.5, tilt: 1.03, dist: 34, e: 5 };
  if (ended && podio) return { x: guys.length > 3 ? -0.45 : 0, y: 1.25, z: 0, w: guys.length > 3 ? 5.4 : guys.length > 2 ? 4.3 : 3.9, h: 3.5, tilt: 0.16, dist: 13, e: 99 };
  if (v?.phase === "gana" && v.g.by >= 0 && t - v.g.at > 350) { const p = guys[v.g.by].root.position; return { x: p.x, y: 0.75, z: p.z, w: 6, h: 5, tilt: 0.86, dist: 24, e: 3.4 }; }
  if (v?.phase === "intro") { const e = (t - v.at) / 1000, z = mundo.fondoZ; if (e < 1.7) return { x: 0, y: 6.6 - e * 0.6, z: z - 1, w: 8.6 - e * 0.5, h: 11 - e, tilt: 0.05 + e * 0.03, dist: 30, e: e < 0.1 ? 99 : 9 }; if (e < 3.5) { const q = mundo.host; return { x: q.x, y: q.y + 0.85, z: q.z, w: 3.4 - (e - 1.7) * 0.2, h: 3.2 - (e - 1.7) * 0.2, tilt: 0.2, dist: 13, e: e < 1.78 ? 99 : 9 }; } }
  return todo;
}
function frameCamera(dt, v, t) {
  const WW = innerWidth, HH = innerHeight, wide = ancho(), shown = (e) => !e.hidden && e.getBoundingClientRect(); if (mundo.gira(wide)) { for (const g of guys) g.lejos = true; view = null; } const pnl = shown($("panel")), cerca = ended || (v?.phase === "gana" && v.g.by >= 0) || (v?.phase === "intro" && t - v.at < 3500), pad = shown($("pad")), marca = shown($("marca")), esp = shown($("espera"));
  const free = { top: cerca ? 12 : esp ? (wide ? 8 : esp.bottom + 6) : wide ? 6 : (marca ? marca.bottom + 4 : 8), bottom: pnl && !wide ? HH - pnl.top + 6 : cerca ? 12 : pad && !wide ? HH - pad.top + 34 : wide ? 4 : 10, left: wide && !cerca && pad ? Math.min(84, WW * 0.09) : 4, right: wide && pnl ? WW - pnl.left + 14 : wide && !cerca && pad ? Math.min(150, WW * 0.18) : 4 };
  if (!wide && !cerca && !esp && marca) free.top = clamp(HH - free.bottom - WW * 1.2, marca.bottom + 4, marca.bottom + 58); // si sobra lugar, Mr. 5 no queda detrás del letrero
  const g = toma(v, t), goal = { ...g, ...free }; delete goal.e; if (!view) view = { ...goal }; const e = 1 - Math.exp(-(calm ? Math.max(20, g.e) : g.e) * dt); for (const key in goal) view[key] += (goal[key] - view[key]) * e;
  shake = Math.max(0, shake - dt * 3.4); const q = calm ? 0 : shake * shake * 0.13, ms = performance.now(); foco.set(view.x + Math.sin(ms / 13) * q, view.y, view.z + Math.sin(ms / 17) * q); stage.encuadre({ at: foco, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(foco.x, foco.y + Math.sin(view.tilt) * view.dist, foco.z + Math.cos(view.tilt) * view.dist); camera.lookAt(foco); camera.updateMatrixWorld(); etiquetas(v, WW, HH);
}
const LETREROS = ["marca", "say", "mute", "sacri", "aviso"].map((id) => () => document.getElementById(id));
const letreros = () => LETREROS.map((f) => f()).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width && b.top < innerHeight * 0.4);
const techo = (rects, x, w) => rects.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4);
/** Sobre el patio solo va tu «TÚ»: los nombres completos están en la lista de colores (dueño: «quitan mucho espacio»). Al empezar, al ganar y en el podio sí van
 *  arriba de cada quien. */
function etiquetas(v, WW, HH) {
  const cine = v?.phase === "intro" && now() - v.at < 3700, puestos = [], arriba = cine || ended ? [] : letreros();
  tags.map((g, i) => {
    const w = guys[i], p = v?.players[i]; g.hidden = cine || (v?.phase === "play" && now() - v.at > 2200 && i !== me()) || Boolean(p && !p.in) || Boolean(ended && !podio); if (g.hidden) return null; const at = w.root.position, alto = (p && !vivo(p) ? 1.24 : 1.42), [x, y] = project(cam.set(at.x, Math.max(0, at.y) + alto, at.z));
    if (ended) { const q = enPodio(g, x, y - g.offsetHeight); return q && { g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: true }; }
    g.classList.toggle("pato", Boolean(p && !vivo(p))); const a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > WW + a / 2 || y < -30 || y > HH + 60) { g.hidden = true; return null; } return { g, own: i === me(), x: clamp(x, a / 2 + 4, WW - a / 2 - 4), y: y - h, w: a, h };
  }).filter(Boolean).sort((a, b) => (a.own ? -1 : b.own ? 1 : b.y - a.y)).forEach((t) => {
    const choca = () => puestos.find((q) => Math.abs(q.x - t.x) < (q.w + t.w) / 2 + 3 && t.y < q.y + q.h + 2 && q.y < t.y + t.h + 2), tope = t.podio ? 0 : techo(arriba, t.x, t.w);
    { for (let n = 0; n < 5; n++) { const o = choca(); if (!o) break; t.y = o.y - t.h - 3; } if (!t.podio && t.y < tope) { t.y = tope; for (let n = 0; n < 5; n++) { const o = choca(); if (!o) break; t.y = o.y + o.h + 3; } } }
    puestos.push(t); t.g.style.setProperty("--at", `translate(${t.x}px,${t.y}px) translateX(-50%)`);
  });
}
function script(v, t) {
  if (!v || ended) return; const own = v.players[me()], extra = v.heat ? T("Desempate", "Tiebreak") : v.gana > 1 ? T(`Ronda ${v.ronda} · gana quien junte ${v.gana}`, `Round ${v.ronda} · first to ${v.gana}`) : T("Una sola ronda", "One single round");
  if (ensayo && !playing()) return; if (paused()) { say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), extra); return; }
  if (v.phase === "intro" || v.phase === "listos") {
    const e = t - v.at, left = Math.ceil((v.until - t) / 1000), cine = v.phase === "intro" && e < 3500; say(v.phase === "listos" ? (v.heat ? empatados(v) : T("Otra vez al patio", "Back to the courtyard")) : e < 1700 ? "Alabasta" : cine ? T("Mr. 5: «Todo va a volar»", "Mr. 5: “It's all going boom”") : T("Que solo quede uno", "Only one stays standing"), cine ? "" : extra);
    if (left !== countdown && left <= (v.phase === "intro" ? 2 : 3) && left > 0 && (v.phase !== "listos" || left < 3)) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left; return;
  }
  if (v.phase === "play") {
    const left = Math.ceil((v.wait - t) / 1000); if (left > 0 && left !== countdown) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left; const falta = v.mda < 1e14 ? Math.ceil((v.mda - t) / 1000) : 0;
    if (own && !vivo(own)) say(sacri.mirando() ?? (own.in ? T("En tu pato: avienta bombas", "On your duck: throw bombs") : T("Mirando", "Watching")), extra); else say(v.md === REGLAS.PARA && lluvia < 2 ? (falta > 5 ? T("¡A pelear al centro!", "Fight in the middle!") : T(`Se cierra en ${falta}`, `Closing in ${falta}`)) : lluvia ? T("¡Corre al centro!", "Run to the middle!") : falta <= 10 && falta > 0 ? T(`Piedras en ${falta}`, `Stones in ${falta}`) : T("Que solo quede uno", "Only one stays standing"), extra); return;
  }
  if (v.phase === "gana") say(v.g.mas ? T("Gana quien tumbó a más", "Most knockouts wins") : "");
}
function empatados(v) { const names = v.players.flatMap((p, i) => (p.in && p.out === null ? [quien(i)] : [])), end = names.pop(); return names.length ? T(`Desempate: ${names.join(", ")} y ${end}`, `Tiebreak: ${names.join(", ")} and ${end}`) : T("Desempate", "Tiebreak"); }
/** Tu círculo, los botones y lo que llevas. */
let llevas = "";
function guia(v, t) {
  const p = loc?.players[me()], va = Boolean(p && v?.phase === "play" && !ended && !paused() && p.in && !HASH.has("ver")), vive = va && vivo(p); mio.visible = Boolean(p && vivo(p) && !ended && guys[me()]?.root.visible && (v.phase === "play" || v.phase === "listos" || (v.phase === "intro" && t - v.at > 3500))); if (mio.visible) { const q = guys[me()].root.position; mio.position.set(q.x, 0.03, q.z); }
  const pato = va && !vivo(p), libres = vive ? p.b - loc.bo.filter((b) => b.by === me() && !b.pato).length : 0, puede = vive ? REGLAS.puedeDejar(loc, me(), t) : pato && t >= p.t && t >= p.g; $("pon").classList.toggle("no", !puede); $("pon").classList.toggle("pato", Boolean(pato)); $("pon").style.setProperty("--k", pato ? clamp((p.g - t) / REGLAS.CADA) : 0);
  const num = vive && p.b > 1 ? String(Math.max(0, libres)) : ""; if ($("cuantas").textContent !== num) $("cuantas").textContent = num; const letra = pato ? T("Lanzar", "Throw") : T("Bomba", "Bomb"); if ($("pon").children[1].textContent !== letra) $("pon").children[1].textContent = letra; $("tira").hidden = !(vive && p.puno); $("tira").classList.toggle("no", !(vive && REGLAS.agarra(loc, me(), t))); $("pad").style.opacity = $("teclas").style.opacity = $("palanca").style.opacity = v?.phase === "gana" || (v?.phase === "intro" && t - v.at < 3400) ? 0 : ""; if (v?.phase === "play" && t - v.at > 7000 && !ensayo) $("teclas").style.opacity = 0;
  const c = REGLAS.NIVEL[v?.level ?? 2], key = vive ? [p.b, p.r, Math.round((p.v - c.vel) / 0.45), +p.bota, +p.puno, p.c?.k ?? 0].join() : ""; $("poderes").hidden = !vive || Boolean(ensayo && !playing() && !ancho() && !$("espera").hidden); if (key === llevas) return; llevas = key; if (!vive) return;
  const uno = (k, n, malo) => el("span", { className: malo ? "malo" : "" }, dibujito(k, 28), ...(n === "" ? [] : [el("b", { textContent: n })])); $("poderes").replaceChildren(uno(0, p.b), uno(1, p.r), ...(p.v > c.vel ? [uno(2, `+${Math.round((p.v - c.vel) / 0.45)}`)] : []), ...(p.bota ? [uno(3, "")] : []), ...(p.puno ? [uno(4, "")] : []), ...(p.c ? [uno(5, MALES[p.c.k].replace(/[¡!]/g, ""), true)] : []));
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return; let v = vista(); const t = reloj(v, now());
  if (ensayo && !playing()) { const era = JSON.stringify(v.players.map((p) => [p.ult, p.pego, p.k?.a, p.pat, p.c?.a])); for (let i = 0; i < 12 && REGLAS.wakeAt(v) <= t; i++) REGLAS.advance(v, t); if (![...v.m].includes("+") && !v.bo.length && !v.ll.length) { practica(); v = ensayo; } else if (era !== JSON.stringify(v.players.map((p) => [p.ult, p.pego, p.k?.a, p.pat, p.c?.a]))) gente(v); loc = v; }
  else if (loc && loc.phase === "play" && !paused()) REGLAS.eco(loc, t);
  if (v) juega(v, t); script(v, t); if (!paused() || !v) mueve(dt, t, ms); if (loc && !podio && !paused()) cosas(loc, t, ms); frameCamera(dt, v, t); guia(v, t);
  anfitrion(v, dt, ms); mundo.mueve(paused() ? 0 : dt, ms, v?.phase === "play" && v.mda < 1e14 ? clamp((v.mda - t) / (v.md >= REGLAS.PARA ? REGLAS.espera(v) : REGLAS.sube(v) * 1000)) : 1); sacri.pinta(dt); stage.pintar(dt);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);

/** En este aparato, sin internet: las mismas reglas y tres que juegan solos. `espera=1` = la sala de espera; `lag=120` = como con internet. */
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : 0, level = Number(HASH.get("d")) || 2, names = ["@tu", "@roy", "@ana", "@beto"].map((x, i) => HASH.get("a")?.split(",")[i] || x), n = Number(HASH.get("n")) || 4, lag = Number(HASH.get("lag")) || 0, luego = (fn) => (lag ? setTimeout(fn, lag / 2) : fn());
  const m = { t: "s", me: own, level, status: "waiting", error: null, places: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: names.slice(0, n).map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats[n - 1].here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(n, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Date.now() + 300, { level, gana: Number(HASH.get("g")) || 2, sac: sacDePrueba() }); if (location.hostname !== "www.oharatcg.com") globalThis.__s = s; const send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: JSON.parse(JSON.stringify(R.view(s))), places: R.places(s) }; luego(() => estado(x)); };
  const juegan = s.players.map((_, i) => (i === own && !HASH.has("solo") ? null : crearBot(i, [0.8, 0.6, 0.5, 0.4][i]))), qs = Array(n).fill(0), entra = (i, d) => { if (!R.move(s, i, d, Date.now())) return; const bit = R.ligero(s, i, d); if (bit) { const c = JSON.parse(JSON.stringify(bit)); luego(() => pedacito(c)); } else send(); };
  sala = { jugada: (d) => luego(() => entra(own, d)), ahora: () => Date.now(), salir() {} };
  setInterval(() => {
    const t = Date.now(); if (room?.pausedAt) return; let any = false, w, k = 0; while ((w = R.wakeAt(s)) !== null && w <= t && k++ < 200) { const r = s.bo.length + s.ll.length * 9 + s.it.length * 81 + s.phase + JSON.stringify(s.players); R.advance(s, t); any ||= r !== s.bo.length + s.ll.length * 9 + s.it.length * 81 + s.phase + JSON.stringify(s.players); } if (sacri.prueba(R, s, t) || any) send();
    if (s.phase === "play" && !(s.sac && !s.sac.fin)) juegan.forEach((b, i) => { const d = b?.(R.view(s), t); if (d) entra(i, { q: ++qs[i], t, ...d }); });
  }, 16);
  send();
}
(async () => {
  try {
    progress(20); crew = null; const c = await cargar(stage.grad, AVATAR); progress(70); await document.fonts.load("400 40px 'Lilita One'").catch(() => null); c.listo(stage.renderer); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) globalThis.__bombas = { get room() { return room; }, get loc() { return loc; }, get guys() { return guys; }, get vista() { return vista(); }, stage, get mundo() { return mundo; }, get view() { return view; } };
