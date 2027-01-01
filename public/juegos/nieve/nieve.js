// «Guerra de nieve en Drum»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en nieve-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&yo=2][&d=2][&vidas=2][&lag=160][&bucle=1][&ya=1][&espera][&a=@uno,@dos]   en este aparato, sin guardar nada, contra los que juegan solos
// Palanca (o WASD / flechas) y un botón: mantener = hacer la bola, soltar = aventarla (Espacio). Si hay un compañero congelado sale otro: cargarlo de escudo o bajarlo (K). Tu lado siempre está abajo: cuando eres Wapol se voltea la cámara.
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`R.cuenta`): por eso lo tuyo se ve al instante.
import * as THREE from "three";
import * as R from "./nieve-reglas.js";
import * as audio from "./nieve-audio.js";
import { crearBot, crearBots } from "./nieve-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { acercar } from "../motor/golpe.js";
import { calm, crearEscena } from "../motor/escena.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { noCargo } from "../motor/carga.js";
import { crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
const CONFETI = ["#ffc53a", "#ff8fc8", "#7fd4ff", "#ffffff", "#9b6cff"], MORADO = "#8a5cff";
const CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.5 7.5 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>', COPO = '<svg class="copo" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M3.300 7l17.400 10M20.700 7 3.300 17"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.74, REY = 0.86, SOL = 0.7, { vivo: enJuego } = R;
/** Lo que se espera para enseñar que congelaron a OTRO (ms): por si su paso viene en camino. Lo tuyo sale al instante. */
const SEGURO = 260, GIRO = 1950;
let mundo, crew, kureha, gente = [], sol = [], mio, cerquita, shake = 0, podio = null;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a1 = V(), a2 = V();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };
const muneca = (ropa, color, s, traje) => { const g = crew.crear({ color, ropa: TRAJES[ropa].ropa, traje }); g.root.scale.setScalar(s); g.root.visible = false; g.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide)); scene.add(g.root); return g; };

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], fichas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `ensayo` = la práctica mientras esperas. */
let base = null, eco = null, mios = [], qn = 0, ensayo = null; const dichos = new Set();
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (MIRA ? -1 : me());
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "", yoSoy = (i) => i >= 0 && i === propio();
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
function cuenta(t) { if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); return eco; }
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = v.phase === "play" ? mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800) : []; } };
/** ¿Se ve desde el lado de Wapol? (solo quien lo es en este turno) */
const volteado = (v) => Boolean(v) && u === null && !ended && propio() >= 0 && v.h === propio() && (v.phase !== "turno" || now() - v.at >= GIRO);

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key; for (const d of gente) scene.remove(d.guy.root, d.rey.root, d.aro.root, d.bola); for (const id of ["tags", "marca"]) $(id).replaceChildren(); gente = []; tags = []; fichas = []; ensayo = null;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); gente.push({ i, guy: muneca("nieve", c, SIZE, s.traje), rey: muneca("wapol", c, REY, s.traje), aro: mundo.crearAro(c), bola: mundo.crearBola(), giro: 0, puff: 0, lejos: true, helado: 0, listo: false });
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.insertAdjacentHTML("afterbegin", CORONA); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }), n = el("span", { className: "n", innerHTML: COPO }); n.append(el("b", { textContent: "0" })); n.lastChild.style.font = "inherit"; f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("i", { className: "t" }), n); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
}
/** Lo que solo se arma una vez: la isla, los soldados, la doctora y tu marca. */
function arma() {
  if (mundo) return; mundo = crearMundo(stage); kureha = muneca("kureha", "#ff6fb0", 0.8); sol = Array.from({ length: 4 }, (_, k) => ({ k, g: muneca("drum", MORADO, SOL), aro: mundo.crearAro(MORADO, 0.16), bola: mundo.crearBola(), nevado: mundo.crearNevado(), giro: 0, lejos: true, tiro: -9e9, caido: false, helado: 0 }));
  mio = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.67, 44).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.95, depthWrite: false })); mio.renderOrder = 4; mio.visible = false; mio.position.y = 0.03; scene.add(mio);
  cerquita = new THREE.Mesh(new THREE.RingGeometry(0.84, 0.97, 44).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: "#ffc53a", transparent: true, opacity: 0.95, depthWrite: false })); cerquita.renderOrder = 4; cerquita.visible = false; cerquita.position.y = 0.035; scene.add(cerquita);
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("medio", (eco?.phase === "play" || Boolean(ensayo)) && !/^\d$/.test(text)); b.classList.toggle("bajo", ["cierre", "fin"].includes(eco?.phase)); b.classList.toggle("alto", eco?.phase === "turno" && !/^\d$/.test(text)); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth * 0.58 + 8; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 10) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techoAlto() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techoAlto = () => (innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine") ? 8 : $("marca").getBoundingClientRect().bottom);
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const segs = (ms) => (ms / 1000).toFixed(1), congelo = (n) => T(`${n} ${n === 1 ? "congelado" : "congelados"}`, `${n} frozen`);

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const solo = room.seats.length < 2, key = JSON.stringify([room.stakes, room.error, solo]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com​/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Mantén el botón para hacer la bola y suelta para aventarla.", "Hold the button to make a snowball and release to throw it.") + (solo ? T(" En cuanto llegue alguien más, practicas.", " You can practice as soon as someone else joins.") : room.seats.length > 2 ? T(" Practica: carga al congelado de escudo y ¡dale a Wapol!", " Practice: carry the frozen teammate as a shield and hit Wapol!") : T(" Practica: ¡dale a Wapol!", " Practice: hit Wapol!")) })] : []));
}
function podium() {
  const v = room.view, rank = room.places ?? R.places(v); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], P = (r) => v.players[r.seat];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [congelo(p.score), p.score ? `${segs(P(p).ms)} s` : T(`aguantó ${segs(P(p).aguanta)} s`, `lasted ${segs(P(p).aguanta)} s`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = rank[1]?.score === won.score;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: won.score ? T("Congelaron a los mismos: gana quien fue más rápido", "Same number frozen: the fastest one wins") : P(rank[1]).aguanta === P(won).aguanta ? T("Nadie congeló a nadie y aguantaron igual: gana quien le dio más veces a Wapol", "Nobody froze anyone and both lasted the same: whoever hit Wapol more wins") : T("Nadie congeló a nadie: gana el Wapol que más aguantó", "Nobody froze anyone: the Wapol who lasted longest wins") })] : []), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big", "reloj"]) $(id).hidden = true; $("helado").classList.remove("on"); $("panel").hidden = false; said = ""; mio.visible = false; entra.destello("#ffd9ee", 0.85); view = null; mundo.limpia(); mundo.sopla(0); mundo.alPodio(); mundo.hora(2, 0);
  // Quien ganó, de Wapol, en lo más alto; los demás, en sus bloques de nieve. Atrás florecen los cerezos de Hiriluk.
  podio = { de: performance.now(), rank, bloques: [] }; for (const d of gente) { d.guy.root.visible = d.rey.root.visible = d.bola.visible = d.aro.root.visible = false; d.helado = 0; } for (const o of sol) o.g.root.visible = o.aro.root.visible = o.bola.visible = o.nevado.visible = false; cerquita.visible = false;
  rank.forEach((p, k) => { const d = gente[p.seat], h = [1.3, 0.78, 0.5, 0.28][k], x = [0, -1.62, 1.62, 3][k], z = [0.2, 0.5, 0.5, 0.75][k], q = new THREE.Group(), g = k ? d.guy : d.rey; mundo.kit.pon(q, new THREE.CylinderGeometry(0.7, 0.78, h, 30).translate(0, h / 2, 0), mundo.kit.toon("#ffffff"), 0.032); mundo.kit.pon(q, new THREE.CylinderGeometry(0.735, 0.745, 0.16, 30).translate(0, h * 0.62, 0), mundo.kit.toon(color(p.seat)), 0.02); q.position.set(x, 0, z); scene.add(q); d.enPodio = { g, k, x, h, z }; g.root.visible = true; g.root.position.set(x, h, z); g.root.scale.setScalar(k ? SIZE : REY); g.root.rotation.set(0, [0, 0.16, -0.16, -0.26][k], 0); });
  audio.ponte("calma"); audio.volumen(0.13); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V(0, 3.2, 0.6), 24, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), 200 + k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
function elPodio(ms, dt) {
  const t = ms - podio.de; mundo.hora(2, suave((t - 350) / 1500)); const hielo = [];
  podio.rank.forEach((p, k) => { const d = gente[p.seat], { g, x, h, z } = d.enPodio, helado = k > 0 && k === podio.rank.length - 1; if (helado) { g.anima("panic"); g.cara("cry"); if (t < 700) g.update(dt); hielo.push({ x, z, y: h, k: (t - 450) / 300, giro: 0.2 }); return; } g.anima(k ? "wave" : t % 6000 < 3600 ? "dance" : "cheer"); g.cara(k ? "open" : "happy"); g.update(dt); });
  mundo.congela(hielo); const k = kureha; k.root.visible = true; k.root.position.set(-3.35, 0, -0.9); k.root.rotation.y = 0.35; k.anima("cheer"); k.cara("happy"); k.update(dt); mundo.robson.root.position.set(4.2, 0, -2.9); mundo.robson.root.rotation.y = -0.45; mundo.festeja(400);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; arma(); seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); mundo.festeja(1200); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return; }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = `${v.phase}·${v.turno}`; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; base = eco = null; dichos.clear(); suena.clear(); volando.clear(); for (const d of gente) { d.lejos = true; d.helado = 0; } for (const o of sol) { o.lejos = true; o.caido = false; o.helado = 0; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; suena.clear(); if (v.phase === "play") dichos.clear();
  if (v.phase === "turno" || v.phase === "intro") { mundo.limpia(); volando.clear(); if (v.phase === "turno" && vivo && gente.some((d) => d.helado)) audio.efecto("rompe", 0.7); for (const d of gente) { d.lejos = true; d.helado = 0; } for (const o of sol) { o.lejos = true; o.caido = false; o.helado = 0; } }
  if (v.phase === "cierre") for (const [, b] of volando) if (vivo) mundo.humo(b.pos, 3, { size: 0.6 });
  if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); }
  if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
const deQuien = (h, v) => (h.i < 0 ? v.h : h.i);
/** Un bolazo contra algo: la mancha, los pedacitos y el humito. */
function revienta(at, k = 1, { fuerza = 1 } = {}) { mundo.dibujo("splash", at, { de: 0.5 * fuerza, a: 1.9 * fuerza, vida: 0.3, detras: false }); mundo.salpica(at, Math.round(12 * fuerza), { fuerza: 3.2 }); mundo.humo(at, 3, { size: 0.6 * fuerza, spread: 1.5, vida: 0.4 }); void k; }
/** Lo que acaba de pasar: se ve y se oye una vez. */
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio();
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key)) continue; const tarde = h.h === "hielo" && h.i !== yo && !muestra && v.phase === "play" ? SEGURO : 0; if (t < h.t + tarde) continue; dichos.add(key); const at = V(h.x, 0.85, h.z), k = h.i === yo || h.j === yo || yo < 0 ? 1 : 0.45; if (!vivo || t - h.t > 1200 + tarde) continue;
    if (h.h === "tira") { audio.efecto("tira", h.i < 0 ? 0.35 : k); if (h.i < 0 && sol[-1 - h.i]) sol[-1 - h.i].tiro = t; else if (h.i >= 0) mundo.salpica(at, 4, { fuerza: 1.2, up: 1.6, size: 0.6 }); }
    if (h.h === "choca") { if (muestra) pop(T("¡Chocaron!", "Clash!"), at.clone().setY(1.5)); revienta(at, k, { fuerza: 1.35 }); mundo.onda(at, { r: 1.5, color: "#ffffff", vida: 0.45 }); brillos(at, 12, ["#ffffff", "#ffe04a", "#7fd4ff"], { up: 3.2, spread: 3.2, size: 0.34, life: 0.5 }); audio.efecto("choca", k); shake = Math.max(shake, 0.3); if (h.i === yo || h.j === yo) pop(T("¡Chocaron!", "Clash!"), at.clone().setY(1.5)); }
    if (h.h === "pum") { revienta(at); audio.efecto("pum", h.que === "hielo" ? 1 : k * 0.8); if (h.que === "helado") { audio.efecto("hielo", k * 0.8); mundo.onda(at, { r: 1.7, color: "#9fdcff", vida: 0.5 }); brillos(at.clone().setY(1.3), 14, ["#ffffff", "#9fdcff", "#d9f3ff"], { up: 3.4, spread: 2.4, size: 0.32, life: 0.7 }); shake = Math.max(shake, 0.35); if (h.i === yo || muestra) pop(T("¡Congelado!", "Frozen!"), at.clone().setY(2), "yo"); }
      if (h.que === "escudo" || h.que === "resbala") { audio.efecto("escudo", k); brillos(at, 10, ["#ffffff", "#9fdcff"], { up: 3, spread: 2.6, size: 0.3, life: 0.5 }); if (h.salva === yo) { navigator.vibrate?.(35); shake = Math.max(shake, 0.35); } if (h.salva === yo || muestra) pop(h.que === "resbala" ? T("¡Se te resbaló!", "It slipped!") : T("¡Te cubrió!", "Blocked!"), at.clone().setY(2.3), h.que === "resbala" ? "malo" : "yo"); else if (h.i === yo) pop(T("Escudo", "Shield"), at.clone().setY(1.9), "chico", "#d7ecff"); }
      if (h.que === "sol") { audio.efecto("sol", k); mundo.dibujo("pega", at.clone().setY(1.05), { de: 0.4, a: 1.5, vida: 0.24, detras: false }); if (h.i === yo) pop(T("¡Zas!", "Bonk!"), at.clone().setY(1.7), "yo"); } if (h.que === "tapa" && h.i === yo) pop(T("El hielo la tapó", "The ice blocked it"), at.clone().setY(1.9), "chico", "#d7ecff"); }
    if (h.h === "carga" || h.h === "baja") { audio.efecto(h.h, k); mundo.humo(a1.set(h.x, 0.1, h.z), 3, { size: 0.5, spread: 1 }); if (h.h === "carga" && h.j === yo) { navigator.vibrate?.([30, 30, 30]); pop(T("¡Te llevan de escudo!", "You're a shield!"), at.clone().setY(2.5), "chico", "#ffe9a8"); } }
    if (h.h === "hielo") {
      const rey = h.i === v.h; audio.efecto("hielo"); mundo.onda(at, { r: 2.1, color: "#9fdcff", vida: 0.6 }); brillos(at.clone().setY(1.4), 26, ["#ffffff", "#9fdcff", "#d9f3ff"], { up: 4, spread: 2.8, size: 0.38, life: 0.9 }); shake = Math.max(shake, h.i === yo ? 1 : rey ? 0.8 : 0.4);
      if (muestra) { pop(rey ? T("¡Le dieron!", "Got him!") : T("¡Congelado!", "Frozen!"), at.clone().setY(2.5), rey ? "oro" : ""); continue; }
      if (h.i === yo) { big(rey ? T("¡Te dieron!", "They got you!") : T("¡Te congelaron!", "You're frozen!"), 1.4, true); navigator.vibrate?.([90, 40, 160]); aprieta = false; }
      else if (rey) { if (h.j === yo) { navigator.vibrate?.([40, 40, 120]); pop(T("¡Le diste!", "You got Wapol!"), at.clone().setY(2.5), "oro"); } else pop(T("¡Le dieron!", "Got Wapol!"), at.clone().setY(2.5), "oro"); }
      else { pop(h.j === yo ? "+1" : T("¡Congelado!", "Frozen!"), at.clone().setY(2.4), h.j === yo ? "oro" : ""); if (h.j === yo) navigator.vibrate?.(60); }
      mundo.festeja(1300);
    }
  }
}

// ---------- Mover y aventar ----------
let rumboD = -1, aprieta = false, mandado = 0, quiere = 0, quiereU = 0;
function manda(t, d, c = 0) { const m = { q: ++qn, t: Math.round(t), d, h: aprieta ? 1 : 0, ...(c ? { c } : {}) }; mandado = performance.now(); if (ensayo) { R.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(R.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: manda lo que cambió. Si la sala no lo tomó, se nota aquí y se vuelve a mandar. */
function juega(v, t) {
  const p = propio() >= 0 && !SOLO ? v?.players[me()] : null; if (!p || v.phase !== "play" || v.corta !== null || paused() || real() < v.wait || t >= v.until || !enJuego(p) || ended) return;
  const d = rumboD < 0 ? -1 : volteado(v) ? (rumboD + R.RUMBOS / 2) % R.RUMBOS : rumboD, ms = performance.now();
  if (quiere) { const c = quiere; if (ms > quiereU || (c === 1) === (p.lleva >= 0)) quiere = 0; else if (c === 2 || R.alcanza(v, me(), t) >= 0) { quiere = 0; golpea(false); return manda(t, d, c); } }
  if (Boolean(p.h) !== aprieta) return manda(t, d); if (d !== p.d && ms - mandado > (d < 0 ? 25 : 70)) manda(t, d);
}
/** El botón del escudo: cargar al congelado que tienes junto, o bajarlo. Vale un momento, por si lo tocas un paso antes de llegar. */
const escudo = () => { const p = eco?.players[me()]; if (!p || ended) return; quiere = p.lleva >= 0 ? 2 : 1; quiereU = performance.now() + 700; };
const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: el campo solo para ti contra un Wapol de mentiras y sus soldados. */
let maestro = null, qm = 0;
/** En la práctica Wapol tarda más en hacer cada bola: que dé tiempo de probar la palanca y el botón. */
const distraido = (piensa, desde) => { let h = 0, libre = desde; return (v, t) => { const d = piensa(v, t); if (!d) return null; if (h && !d.h) libre = t + 1800; h = d.h; return t < libre && d.h ? { ...d, h: 0 } : d; }; };
function practica() {
  if (me() < 0 || MIRA || SOLO || room.seats.length < 2) return; /* sin nadie enfrente no hay contra quién: empieza en cuanto llega el segundo */ const t = Math.round(now()), n = room.seats.length, otro = (me() + 1) % n; ensayo = R.create(n, (Math.random() * 2 ** 32) >>> 0, t - R.INTRO, { level: Math.min(2, room.level ?? 2) }); ensayo.orden = Array(n * 2).fill(otro); ensayo.players.forEach((p, i) => { if (i !== me() && i !== otro) p.juega = false; }); R.advance(ensayo, t); R.advance(ensayo, t); ensayo.until = t + 1e9; ensayo.sol.splice(1); ensayo.sol[0].u += 3500; if (n > 2) Object.assign(ensayo.players[(me() + 2) % n], { juega: true, hielo: t - 2000, x: 2.2, z: 4.4 }); // tranquila: un soldado y un Wapol distraído
  maestro = distraido(crearBot(otro, 0.15), t + 2500); qm = 0; olvida(); dichos.clear(); deLaSala(copia(R.view(ensayo)));
}
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Set();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() { const va = propio() >= 0 && !SOLO && !ended && u === null; $("pad").hidden = !va; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> caminar · <kbd>Espacio</kbd> mantener y soltar · <kbd>K</kbd> escudo", "<kbd>WASD</kbd> or <kbd>arrows</kbd> move · <kbd>Space</kbd> hold and release · <kbd>K</kbd> shield"); if (va && !palo.puesta) palo.reposo(); }
/** Hacia dónde apunta el dedo o las teclas (en la pantalla: abajo siempre es tu lado). */
function rumbea() {
  if (palo.puesta) { rumboD = Math.hypot(palo.dx, palo.dy) < 9 ? -1 : R.rumbo(palo.dx, palo.dy); return; }
  const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0), x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"), y = h("KeyS", "ArrowDown") - h("KeyW", "ArrowUp"); rumboD = x || y ? R.rumbo(x, y) : -1;
}
const golpea = (on) => { if (on === aprieta) return; aprieta = on; $("pega").classList.toggle("on", on); };
/** Ya no hay dedos en la pantalla: el botón no puede seguir apretado. */
function sinDedos() { if (deDedo.size) golpea(false); deDedo.clear(); }
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); }
  window.focus(); if (e.isPrimary) { sinDedos(); palo.suelta(); } if (e.target.closest?.("#carga")) return escudo(); if (!e.target.closest?.("#pega")) return palo.abajo(e); if (me() < 0 || ended) return; deDedo.add(e.pointerId); golpea(true);
}, { passive: false });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { if (deDedo.delete(e.pointerId)) golpea(false); });
const GOLPE = new Set(["Space", "KeyJ", "Enter", "KeyE"]);
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey) return; const a = GOLPE.has(e.code), c = e.code === "KeyK" || e.code === "KeyQ", m = /^(Key[WASD]|Arrow)/.test(e.code); if (!a && !m && !c) return; if (e.target.closest?.("#sonidos,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (c) escudo(); else if (a) golpea(true); else { teclas.add(e.code); rumbea(); } });
addEventListener("keyup", (e) => { if (GOLPE.has(e.code)) golpea(false); if (teclas.delete(e.code)) rumbea(); });
addEventListener("blur", () => { teclas.clear(); rumbea(); if (!deDedo.size) golpea(false); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); sinDedos(); golpea(false); palo.suelta(); rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): la isla con el nombre · llega Wapol en Robson con sus soldados · la doctora Kureha · una jugada de muestra. */
const E = { wapol: R.TOMAS.isla, kureha: R.TOMAS.isla + R.TOMAS.wapol, muestra: R.TOMAS.isla + R.TOMAS.wapol + R.TOMAS.kureha }, MFIN = 8300, entra = crearEntrada(); let u = null;
/** La muestra es una pelea de verdad con las mismas reglas: dos bolas chocan, Wapol congela a uno, otro lo carga de escudo y al final le dan a Wapol. Con dos personas: congelan al soldado y luego a Wapol. */
const muestra = { s: null, m: 0, q: [], paso: 0 };
function guion(m) {
  const n = gente.length, M = muestra, W = n - 1; if (!M.s || m < M.m) {
    M.q = gente.map(() => 0); M.m = 0; M.paso = 0; const s = (M.s = R.create(n, 1, 0, { level: 2 })); Object.assign(s, { orden: [W], phase: "play", turno: 1, h: W, at: 0, ya: 0, wait: 0, until: 1e9, latido: 1e9, corta: null, viento: 0, bolas: [], hechos: [], cola: [] });
    const de = [[0, 2.4], [1.9, 3.5], [-2.1, 3.3]]; s.players.forEach((p, i) => { const w = i === W; Object.assign(p, { hielo: null, x: w ? 0 : de[i][0], z: w ? -2.9 : de[i][1], t: 0, d: -1, f: w ? 16 : 48, v: R.VEL, m: w ? -1 : 1, h: 0, w: 0 }); }); s.sol.forEach((o, k) => Object.assign(o, { x: k % 2 ? 2.9 : -2.9, z: k < 2 ? -3.4 : -4.7, u: 1e9, t: 0, cae: 0, que: "va", tx: k % 2 ? 3.1 : -3.1, tz: k < 2 ? -3.2 : -4.8, g: n < 3 ? 1 : 0 }));
  }
  const s = M.s, a = (i, j, t) => { const g = R.guiado(s, R.donde(s.players[i], t), j < 0 ? s.sol[-1 - j] : s.players[j], t, 0) / R.CHUECO, k = -s.players[i].m; return R.rumbo(Math.sin(g), k * Math.cos(g)); }; while (M.m < m) {
    const t = M.m, di = (i, cuando, d, h) => { if (t < cuando || t - cuando >= R.PASO || !s.players[i]) return; R.forma(s, { i, q: ++M.q[i], t: t + 1, d: d === "a" ? a(i, h.a, t) : d, h: h?.h ?? h, ...(h?.c ? { c: h.c } : {}) }); };
    di(0, 300, -1, 1); di(W, 350, -1, 1); di(0, 1150, -1, 0); di(W, 1150, -1, 0); // las dos chocan en medio
    if (n > 2) { di(W, 1700, 0, 1); di(W, 2300, 16, 1); di(W, 2500, 16, 0); di(1, 1500, -1, 1); if (n > 3) { di(2, 900, 40, 1); di(2, 1500, -1, 1); } } else { di(W, 1700, 0, 1); di(W, 2300, 16, 1); di(W, 2500, 16, 0); }
    if (n > 2) { const q = R.donde(s.players[0], t), e = s.players[1]; di(0, 3650, R.rumbo(e.x - q.x, e.z - q.z), 0); di(0, 3950, -1, { h: 0, c: 1 }); di(0, 4250, 32, 0); di(0, 5050, -1, 0); di(W, 3000, -1, 1); di(W, 4950, "a", { a: 0, h: 1 }); di(W, 5100, "a", { a: 0, h: 0 }); di(W, 5200, -1, 0); di(0, 6150, -1, 1); di(0, 6950, "a", { a: W, h: 1 }); di(0, 7100, "a", { a: W, h: 0 }); }
    else { di(0, 2700, 32, 1); di(0, 3000, -1, 1); di(0, 3700, "a", { a: -1, h: 1 }); di(0, 3850, "a", { a: -1, h: 0 }); di(0, 3950, -1, 0); di(0, 5200, -1, 1); di(0, 6000, "a", { a: W, h: 1 }); di(0, 6150, "a", { a: W, h: 0 }); }
    M.paso = t < 1200 ? 0 : t < 2500 ? 1 : n > 2 ? (t < 3650 ? 2 : t < 6100 ? 4 : 3) : t < 5100 ? 5 : 3; M.m += R.PASO; R.cuenta(s, M.m);
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, R.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.wapol - 80, chico: T("Guerra de nieve en", "Snowball war in"), grande: "Drum" }, fichas: [{ de: E.wapol + 1250, a: E.kureha - 80, chico: T("A todos les toca ser", "Everyone gets a turn as"), grande: "Wapol" }, { de: E.kureha + 150, a: E.muestra - 80, chico: T("Doctora de Drum", "Doctor of Drum"), grande: "Kureha", der: true }] });
  if (entra.pasa("isla", u, 150)) audio.efecto("isla"); if (entra.pasa("wa", u, E.wapol)) { entra.destello("#ffffff", 0.6); audio.efecto("trota"); } if (entra.pasa("llega", u, E.wapol + 1450)) { audio.efecto("wapol"); shake = 0.5; mundo.humo(V(0.2, 0.2, -3), 8, { size: 1.1, spread: 2.4, cerca: 1 }); }
  if (entra.pasa("ku", u, E.kureha)) { entra.destello("#ffffff", 0.6); audio.efecto("kureha"); } if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.6); dichos.clear(); for (const d of [...gente, ...sol]) d.lejos = true; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.6); for (const d of [...gente, ...sol]) { d.lejos = true; d.helado = 0; d.caido = false; } mundo.limpia(); volando.clear(); view = null; }
}
/** Lo que se ve en las tres primeras tomas (todavía sin jugar). */
function tomas(v, ms, dt) {
  for (const d of gente) { d.guy.root.visible = d.rey.root.visible = d.aro.root.visible = d.bola.visible = false; d.lejos = true; } const rob = mundo.robson, m = u - E.wapol, va = u >= E.wapol && u < E.kureha, k = va ? 1 - (1 - clamp(m / 1500)) ** 2 : 1, anda = va && m < 1400;
  if (va) { rob.v = anda ? 5 : 0; rob.root.position.set(mix(9.5, 0.4, k), 0, -4.4); rob.root.rotation.y = mix(-PI / 2, -0.5, suave((m - 1150) / 400)); const g = gente[v.orden[0]].rey; g.root.visible = true; rob.root.updateMatrixWorld(true); a1.copy(rob.asiento).setY(rob.asiento.y + (anda ? Math.abs(Math.sin(ms / 85)) * 0.13 : 0)); rob.root.localToWorld(a1); g.root.position.copy(a1); g.root.rotation.set(0, rob.root.rotation.y, 0); g.anima(m > 1500 ? "cheer" : "sit"); g.cara(m > 1500 ? "happy" : "cat"); g.update(dt); if (m > 1600 && m < E.kureha - E.wapol - 80) globo("wa", T("¡Esta isla es MÍA!", "This island is MINE!"), a1.clone().setY(a1.y + 2.3), "grande"); }
  else quietoRobson(); sol.forEach((o, i) => { const g = o.g; g.root.visible = va; o.aro.root.visible = o.bola.visible = o.nevado.visible = false; if (!va) return; const x = [-2.7, -1.45, 2.2, 3.2][i], z = [-3.4, -2.5, -2.5, -3.5][i]; g.root.position.set(mix(x + 9.5 + i * 0.4, x, k), 0, z); g.root.rotation.set(0, anda ? -PI / 2 : corre(g.root.rotation.y, 0, Math.min(1, dt * 12)), 0); g.anima(anda ? "run" : "stand"); g.cara("open"); g.update(dt); if (!anda) turn(g, "upperR", X, -2.6); });
  doctora(ms, dt, u >= E.kureha ? { anima: u < E.kureha + 500 ? "wave" : "stand", cara: u > E.kureha + 1500 ? "wink" : "happy", dice: u > E.kureha + 250 ? T("Una bola… ¡y te congelas!", "One snowball… and you freeze!") : "" } : { anima: "idle", cara: "open" }); mundo.congela([]); mundo.vuelan([]); mundo.guia(null); mio.visible = false;
}
const quietoRobson = () => { const r = mundo.robson; r.v = 0; r.root.position.set(R.ANCHO + 3.4, 0, -4.7); r.root.rotation.y = -0.95; };
const KU = V(-R.ANCHO - 1.12, 0, 0.05);
function doctora(ms, dt, { anima, cara, dice = "", giro = 0.75 }) { const g = kureha; g.root.visible = true; g.root.position.copy(KU); g.root.rotation.y = corre(g.root.rotation.y, giro, Math.min(1, dt * 8)); g.anima(anima); g.cara(cara); g.update(dt); if (dice) globo("ku", dice, a1.copy(KU).setY(2.15), "grande"); }

// ---------- La gente ----------
const ESTRELLAS = [], TIRA = 260; let mareos = 0;
function estrella(k, pos, a) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.dibujos.estrellita, transparent: true, depthWrite: false })); s.scale.setScalar(0.28); s.renderOrder = 10; scene.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.6, pos.y + 1.5 + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.4); }
/** Los brazos: `k` = qué tan hecha va la bola (0–1; −1 = no trae) · `w` = 0–1 qué tanto va del tiro (−1 = no avienta). La bola va en la mano y crece. */
function brazos(g, bola, k, w, s, ms) {
  if (w >= 0) { const q = w < 0.35 ? suave(w / 0.35) : 1, r = 1 - suave((w - 0.45) / 0.55); turn(g, "spine", X, 0.42 * q * r); turn(g, "spine", Y, 0.4 * q * r); turn(g, "upperR", X, mix(-2.7, -0.85, q) * r); turn(g, "upperL", X, 0.5 * q * r); }
  bola.visible = k >= 0; if (k < 0) return; const lista = k >= 1;
  if (lista) { turn(g, "spine", X, -0.1); turn(g, "upperR", X, -2.75); turn(g, "upperL", X, -2.75); const r = g.root.rotation.y; bola.position.set(g.root.position.x + Math.sin(r) * 0.1, g.root.position.y + s * 2.36 + Math.sin(ms / 85) * 0.03, g.root.position.z + Math.cos(r) * 0.1); bola.scale.setScalar(1.08 + Math.sin(ms / 85) * 0.05); }
  else { const q = Math.sin(ms / 62) * 0.16; turn(g, "spine", X, 0.24); turn(g, "upperL", X, -1.15 + q); turn(g, "upperR", X, -1.15 - q); turn(g, "foreL", Y, -0.5); turn(g, "foreR", Y, 0.5); const r = g.root.rotation.y; bola.position.set(g.root.position.x + Math.sin(r) * 0.62 * s / SIZE, 0.5 * s / SIZE, g.root.position.z + Math.cos(r) * 0.62 * s / SIZE); bola.scale.setScalar(0.25 + 0.75 * k); }
}
/** Lo de una persona: `t` = a qué hora. Wapol trae su propia muñeca. */
function persona(d, v, t, ms, dt, hielo, m) {
  const p = v.players[d.i], W = d.i === v.h, g = W ? d.rey : d.guy, otra = W ? d.guy : d.rey, s = W ? REY : SIZE, own = yoSoy(d.i) && !m, pos = g.root.position, hasta = v.corta !== null ? Math.min(t, v.corta) : t; otra.root.visible = false; g.root.visible = p.juega; d.g = g; d.aro.root.visible = d.bola.visible = false; if (!p.juega) return;
  const frio = p.hielo !== null && (own || m || v.phase !== "play" || t >= p.hielo + SEGURO), at = frio ? R.sitio(v, d.i, hasta) : R.donde(p, hasta), porMi = frio && yoSoy(p.por) && !m, arriba = frio && p.por >= 0;
  if (d.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 4) { pos.set(at.x, 0, at.z); d.lejos = false; d.giro = p.m > 0 ? PI : 0; } else acercar(pos, at, dt, (arriba ? porMi : own) ? 32 : 15, R.VEL); d.alza = frio ? (d.alza ?? 0) + ((arriba ? 0.3 : 0) - (d.alza ?? 0)) * Math.min(1, dt * 14) : 0; pos.y = d.alza + (arriba && !calm && !paused() ? Math.abs(Math.sin(ms / 110)) * 0.06 : 0);
  d.aro.root.visible = v.phase !== "over"; d.aro.root.position.x = pos.x; d.aro.root.position.z = pos.z; d.aro.root.scale.setScalar(W ? 1.12 : 1);
  if (frio) { if (!d.helado) { d.helado = vivo ? ms : ms - 2000; } const e = ms - d.helado; if (e < 230) { g.anima("panic"); g.cara("ouch"); g.update(dt * 1.4); } hielo.push({ x: pos.x, y: pos.y, z: pos.z, k: e / 240, giro: d.giro, s: s / SIZE, tiembla: e > 240 && e < 420 && !calm ? 0.035 : 0 }); d.listo = false; return; } d.helado = 0;
  const pelea = v.phase === "play" && v.corta === null, camina = pelea && p.d >= 0 && t > p.t && !paused(), trae = pelea && p.h ? R.bola(v, p, t) : -1, tiro = p.w && t >= p.w && t - p.w < TIRA && v.phase === "play" ? (t - p.w) / TIRA : -1, a = trae >= 0 ? R.apunta(v, d.i, t) : null, f = R.hacia(p.f), lleva = pelea && p.lleva >= 0;
  let giro = lleva ? (p.m > 0 ? PI : 0) : a ? Math.atan2(Math.sin(a.a), Math.cos(a.a) * a.m) : tiro >= 0 ? d.tiraA ?? 0 : camina ? Math.atan2(f.x, f.z) : p.m > 0 ? PI : 0, anim = camina ? "run" : "idle", cara = "open"; if (a) d.tiraA = giro;
  const gano = v.vs && (W ? v.vs.fin !== "wapol" && v.vs.n > 0 : v.vs.fin === "wapol"); if (v.phase === "cierre") { giro = volteado(v) ? PI : 0; anim = gano ? "cheer" : W ? "stand" : "idle"; cara = gano ? "happy" : W ? "cry" : "open"; } else if (v.phase === "fin") { const va = primero(v) === d.i; giro = volteado(v) ? PI : 0; anim = va ? "dance" : "stand"; cara = va ? "happy" : "open"; } else if (trae >= 1) cara = "cat";
  d.giro = corre(d.giro, giro, Math.min(1, dt * (a || tiro >= 0 ? 24 : 15))); g.root.rotation.set(camina ? 0.08 : 0, d.giro, 0, "YXZ"); g.anima(anim); g.cara(cara); g.update(dt); brazos(g, d.bola, trae, tiro, s, ms); if (lleva) { turn(g, "spine", X, -0.12); turn(g, "upperL", X, -1.5); turn(g, "upperR", X, -1.5); }
  if (camina && ms > d.puff) { d.puff = ms + 170; mundo.humo(a1.set(pos.x - f.x * 0.3, 0.05, pos.z - f.z * 0.3), 1, { size: 0.3, up: 0.45, spread: 0.3, vida: 0.32, cerca: 0.06, alpha: 0.85 }); }
  if (trae >= 1 && !d.listo) { d.listo = true; if (own || m) audio.efecto("lista", 0.8); mundo.dibujo("copo", d.bola.position, { de: 0.3, a: 1.1, vida: 0.3, detras: false }); } if (trae < 1) { if (trae >= 0 && !d.hace && own) audio.efecto("hace", 0.7); d.listo = false; } d.hace = trae >= 0;
}
const NEVADO = 0.78;
/** Los soldados de Wapol: caminan, se plantan con la bola en alto (ahí ya sabes a dónde va) y avientan. */
function soldado(o, v, t, ms, dt, hielo) {
  const q = v.sol[o.k], g = o.g, pos = g.root.position; o.aro.root.visible = o.bola.visible = o.nevado.visible = false; g.root.visible = Boolean(q); if (!q) return; const hasta = v.corta !== null ? Math.min(t, v.corta) : t, at = R.donde(q, hasta), cayo = q.cae > t;
  if (o.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 4) { pos.set(at.x, 0, at.z); o.lejos = false; o.giro = 0; } else acercar(pos, at, dt, 15, R.SOL_VEL); pos.y = 0; o.aro.root.visible = true; o.aro.root.position.x = pos.x; o.aro.root.position.z = pos.z;
  if (q.hielo !== null) { if (!o.helado) { o.helado = vivo ? ms : ms - 2000; o.caido = false; } const e = ms - o.helado; if (e < 230) { g.root.rotation.set(0, o.giro, 0); g.anima("panic"); g.cara("ouch"); g.update(dt * 1.4); } hielo.push({ x: pos.x, z: pos.z, k: e / 240, giro: o.giro, s: SOL / SIZE, tiembla: e > 240 && e < 420 && !calm ? 0.035 : 0 }); return; } o.helado = 0;
  const marcado = () => { if (!v.vidas || !q.g || v.vidas - q.g > 1) return; g.root.updateMatrixWorld(true); o.nevado.visible = true; g.bones.head.getWorldPosition(o.nevado.position); o.nevado.position.y += NEVADO; o.nevado.rotation.y = g.root.rotation.y; }; // le queda un golpe
  if (cayo) { if (!o.caido) { o.caido = true; o.desde = ms; } const k = clamp((ms - o.desde) / 200); pos.y = Math.sin(PI * k) * 0.35; g.root.rotation.set(0, o.giro, 0); g.anima("sit"); g.cara("stars"); g.update(dt); for (let i = 0; i < 3 && mareos < 12; i++) estrella(mareos++, pos, ms / 260 + (i * TAU) / 3); marcado(); return; }
  if (o.caido) { o.caido = false; mundo.humo(pos.clone().setY(0.3), 4, { size: 0.5 }); }
  const pelea = v.phase === "play" && v.corta === null, camina = pelea && q.d >= 0 && t > q.t && !paused(), avisa = pelea && q.que === "avisa", w = (t - o.tiro) / TIRA, tiro = w >= 0 && w < 1 && !avisa ? w : -1, W = v.players[v.h]; let giro = avisa || tiro >= 0 ? Math.atan2(Math.sin(q.tiro ?? 0), Math.cos(q.tiro ?? 0)) : camina ? Math.atan2(Math.cos(q.a), Math.sin(q.a)) : 0, anim = camina ? "run" : "idle", cara = "open";
  if (v.phase === "cierre") { giro = volteado(v) ? PI : 0; anim = v.vs.fin === "wapol" ? "panic" : v.vs.n ? "cheer" : "stand"; cara = v.vs.fin === "wapol" ? "ouch" : "happy"; } else if (v.phase === "play" && W?.hielo !== null && W && t > W.hielo + SEGURO) { anim = "panic"; cara = "ouch"; }
  o.giro = corre(o.giro, giro, Math.min(1, dt * 16)); g.root.rotation.set(0, o.giro, 0); g.anima(anim); g.cara(cara); g.update(dt); brazos(g, o.bola, avisa ? Math.max(0.99, 1) : -1, tiro, SOL, ms); if (avisa) { const k = clamp((t - q.w) / 200); o.bola.scale.setScalar(k * (1 + Math.sin(ms / 60) * 0.08)); } marcado();
}
/** Las bolas en el aire: van justo donde dice la cuenta. La que se sale del campo cae y se deshace. */
const volando = new Map();
function bolas(v, t) {
  const lista = [], hay = new Set(), alto = (z, q) => (0.82 + 0.34 * Math.max(0, 1 - q / 0.16)) * (1 - clamp((Math.abs(z) - R.FONDO + 0.2) / 1.7) ** 2 * 0.8);
  if (v.phase === "play") for (const b of v.bolas) { const o = R.vuela(v, b, t); hay.add(b.id); let w = volando.get(b.id); if (!w) volando.set(b.id, (w = { pos: V() })); w.pos.set(o.x, alto(o.z, o.u), o.z); const cola = []; for (let k = 1; k <= mundo.COLA; k++) { const h = t - k * 34; if (h < b.t) break; const c = R.vuela(v, b, h); cola.push([c.x, alto(c.z, c.u), c.z]); } lista.push({ x: o.x, y: w.pos.y, z: o.z, gira: o.u * 13, m: b.m, cola }); }
  for (const [id, w] of volando) if (!hay.has(id)) { volando.delete(id); if (vivo && v.phase === "play" && !v.hechos.some((h) => h.id === id || h.ids?.includes(id))) { mundo.salpica(w.pos, 6, { fuerza: 1.8, up: 2 }); mundo.humo(w.pos, 2, { size: 0.5 }); } }
  mundo.vuelan(lista);
}
/** Quién va ganando (−1 = todavía nadie). */
const primero = (v) => { const l = v.players.map((p, i) => ({ p, i })).filter(({ p }) => p.aguanta > 0 || p.score > 0).sort((a, b) => R.antes(a.p, b.p)); return l[0]?.p.score ? l[0].i : v.phase === "fin" || v.phase === "over" ? l[0]?.i ?? -1 : -1; };
const FORMADOS = [[-2.75, -5.5], [-1.5, -4.9], [1.5, -4.9], [2.75, -5.5]];
function todos(v, t, ms, dt, m) {
  mareos = 0; const hielo = [], e = t - v.at, cerca = v.phase === "turno" && e < GIRO; quietoRobson();
  if (cerca) { // de cerca: quién es Wapol en este turno, con sus soldados a los lados
    const W = gente[v.h]; for (const d of gente) { d.guy.root.visible = d.rey.root.visible = d.aro.root.visible = d.bola.visible = false; d.lejos = true; } const g = W.rey, k = clamp(e / 330); g.root.visible = true; W.g = g; g.root.position.set(0, (1 - k) ** 2 * 4.4, -5.1); g.root.rotation.set(0, 0, 0); g.anima(e < 330 ? "fly" : e < 1500 ? "cheer" : "stand"); g.cara("happy"); g.update(dt); W.aro.root.visible = true; W.aro.root.position.x = 0; W.aro.root.position.z = -5.1;
    if (al("cae", e, 330)) { mundo.humo(V(0, 0.1, -4.8), 8, { size: 1, spread: 2.2, cerca: 0.5 }); mundo.onda(V(0, 0, -5.1), { r: 2.4 }); shake = 0.7; } sol.forEach((o, i) => { const f = v.sol.length < 4 ? [1, 2, 0][i] ?? 3 : i, va = i < v.sol.length; o.g.root.visible = va; o.aro.root.visible = o.bola.visible = o.nevado.visible = false; o.lejos = true; if (!va) return; o.g.root.position.set(FORMADOS[f][0], 0, FORMADOS[f][1]); o.g.root.rotation.set(0, FORMADOS[f][0] * -0.07, 0); o.g.anima("stand"); o.g.cara("open"); o.g.update(dt); turn(o.g, "upperR", X, -2.6 * suave((e - 350) / 200)); });
  } else { for (const d of gente) persona(d, v, t, ms, dt, hielo, m); for (const o of sol) soldado(o, v, t, ms, dt, hielo); }
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false; mundo.congela(hielo); if (!cerca) bolas(v, t); else mundo.vuelan([]);
  const feliz = v.phase === "cierre" || v.phase === "fin"; doctora(ms, dt, { anima: feliz ? "cheer" : "idle", cara: feliz ? "happy" : "open", giro: volteado(v) ? 2.4 : 0.75 });
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
function toma(v, t) {
  const k = ancho(); if (ended) { const chico = innerWidth < innerHeight && $("panel").getBoundingClientRect().top < 345; return { x: gente.length > 3 ? 0.55 : 0, y: chico ? 2.05 : 3.15, z: 0.4, w: gente.length > 3 ? 7.5 : 5.6, h: chico ? 4.9 : 7.6, tilt: -0.03, yaw: 0, dist: 16, e: 9 }; } // en OBS queda poco lugar arriba de la tabla: primero la gente
  const yaw = volteado(v) ? PI : 0, m = yaw ? -1 : 1, todo = { x: 0, y: 0.4, z: 0.15 * m, w: R.ANCHO * 2 + mix(1.15, 3.4, k), h: mix(12.6, 10.6, k), tilt: mix(0.88, 0.72, k), yaw, dist: 30, e: 6 }; if (!v) return todo;
  if (v.phase === "turno" && t - v.at < GIRO) { const q = calm ? 0.5 : (t - v.at) / GIRO; return { x: 0, y: 1.35, z: -5, w: mix(5, 7.4, k) - q * 0.5, h: 4.5 - q * 0.4, tilt: 0.14, yaw: 0.22 - q * 0.3, dist: 13, e: 40 }; }
  if (v.phase === "cierre") { const W = v.players[v.h], f = v.vs.fin; if (f === "tiempo") return { ...todo, w: todo.w * 0.92, h: todo.h * 0.9, e: 3 }; return f === "wapol" ? { ...todo, x: W.x * 0.75, y: 0.9, z: W.z * 0.8, w: mix(6.4, 9, k), h: 6.4, tilt: 0.6, e: 4 } : { ...todo, x: 0, y: 0.8, z: 1.5, w: mix(7.4, 11, k), h: 8.6, tilt: 0.66, e: 4 }; }
  if (v.phase === "fin") { const i = primero(v), g = i >= 0 ? gente[i].g?.root.position : null; return g ? { ...todo, x: g.x * 0.8, y: 0.9, z: g.z, w: 6.6, h: 6.2, tilt: 0.5, dist: 20, e: 4 } : todo; }
  const p = propio() >= 0 && u === null ? gente[propio()].g?.root.position : null; return p && enJuego(v.players[propio()]) ? { ...todo, x: p.x * 0.07 } : todo;
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.wapol) { const q = calm ? 0.7 : paso(u, 0, E.wapol); return { x: 0, y: mix(25.5, 22.5, q), z: -58, w: mix(30, 78, k) - q * 7, h: 50 - q * 7, tilt: -0.06, yaw: calm ? 0 : 0.34 - q * 0.34, dist: 64, ...libre }; }
  if (u < E.kureha) { const q = calm ? 0.6 : paso(u, E.wapol, E.kureha); return { x: 0.35, y: 2.6, z: -4.2, w: mix(7.6, 12, k) - q * 0.9, h: 7.4 - q * 0.8, tilt: 0.1, yaw: calm ? 0 : 0.3 - q * 0.36, dist: 11.5, ...libre }; }
  if (u < E.muestra) { const q = calm ? 0.6 : paso(u, E.kureha, E.muestra); return { x: KU.x, y: 1.4, z: KU.z, w: 3.9 - q * 0.6, h: 4 - q * 0.5, tilt: 0.05, yaw: calm ? 0.6 : 0.3 + q * 0.42, dist: 11, ...libre }; }
  return { x: 0, y: 0.6, z: 0.2, w: mix(7.6, 12, k), h: mix(9.6, 9, k), tilt: 0.78, yaw: 0, dist: 26 };
}
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera"));
  const free = { top: ended ? 24 : esp ? (wide ? 8 : esp.bottom + 6) : wide ? 10 : marca ? marca.bottom + 4 : 120, bottom: pnl && !wide ? H - pnl.top + 30 : ended ? 30 : wide ? 10 : !$("pad").hidden ? 146 : 20, left: wide && marca ? Math.min(W * 0.2, marca.right * 0.6) : 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  const goal = { ...free, ...toma(v, t) }, p = plano(), e = goal.e; delete goal.e; if (view && !p && Math.abs(goal.yaw - view.yaw) > 1.2) { corte(); view = null; } if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.15, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H); pintaGlobos();
}
const corte = () => { if (calm) return; const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mute", "reloj"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null || (v?.phase === "turno" && now() - v.at < GIRO), techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const d = gente[i], w = ended && podio ? d.enPodio.g : d.g; g.hidden = cine || !w?.root.visible || (ensayo && i !== me()); if (g.hidden) return; const rey = w === d.rey, o = w.root.position; g.classList.toggle("out", Boolean(d.helado)); g.classList.toggle("rey", rey && !ended); if (ended && podio) { const q0 = d.enPodio, [x, y] = project(cam.set(q0.x, q0.h * 0.9, q0.z + 0.78)), q = enPodio(g, x, y); g.classList.remove("out"); if (q) lista.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: q0.k }); return; }
    const [x, y] = project(cam.set(o.x, (d.helado ? 2.1 : rey ? 2.62 : 2.2) + (d.bola.visible && d.listo ? 0.5 : 0), o.z)), a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 60) { g.hidden = true; return; } lista.push({ g, own: i === me(), x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: y - h, w: a, h, orden: i === me() ? 0 : 1 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!q.podio) { for (let n = 0; n < 6; n++) { const o = choca(); if (!o) break; q.y = o.y - q.h - 4; } const tope = techo(q.x, q.w); if (q.y < tope) { q.y = tope; for (let n = 0; n < 6; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } } }
    else for (let n = 0; n < 4; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 3; }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: a cuántos congeló cada quien de Wapol y en cuántos segundos. Al terminar es EXACTAMENTE el resultado. */
function marcador(v, t) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; document.body.classList.toggle("lado", on); if (!on) return;
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild.lastChild, es = i === v.h && v.phase !== "fin", nuevos = es && v.phase === "play" ? v.hechos.filter((h) => h.h === "hielo" && h.j === i && h.i !== v.h && t < h.t + (h.i === propio() ? 0 : SEGURO)).length : 0, antes = Number(n.textContent), va = p.score - nuevos, ms = p.ms + (es && (v.phase === "play" || v.phase === "turno") && !nuevos ? v.ult : 0); if (antes !== va) { pon(n, String(va)); n.parentNode.className = "n"; void n.offsetWidth; n.parentNode.className = va > antes ? "n sube" : "n"; } pon(f.children[2], va && ms ? `${segs(ms)} s` : ""); f.classList.toggle("va", es); });
}
const faltan = (v) => v.players.flatMap((p, i) => (i !== v.h && enJuego(p) ? [i] : []));
function script(v, t) {
  marcador(v, t); const pelea = Boolean(v) && v.phase === "play" && !ended && !ensayo, queda = pelea ? Math.max(0, Math.ceil((v.until - (v.corta ?? t)) / 1000)) : 0; $("reloj").hidden = !pelea || paused(); if (pelea) { pon($("reloj"), String(queda)); $("reloj").classList.toggle("poco", queda <= 5); }
  if (!v || ended) return; const own = v.players[propio()], e = t - v.at, soyW = Boolean(own) && v.h === propio(), dos = v.players.length === 2, W = arroba(v.h), cual = T(`Turno ${v.turno} de ${v.total}`, `Turn ${v.turno} of ${v.total}`); $("helado").classList.toggle("on", Boolean(own) && !ensayo && v.phase === "play" && own.hielo !== null); if (ensayo) return; if (paused()) return say(T("Pausa", "Paused"), "");
  if (v.phase === "intro") { const p = muestra.paso; return say(u < E.muestra ? "" : u > E.muestra + MFIN ? T("¡Congela a más que los demás!", "Freeze more than anyone else!") : [T("Mantén el botón y suéltalo para aventar", "Hold the button and release to throw"), T("Dos bolas que chocan se deshacen", "Two snowballs that collide burst"), T("Una bola… ¡y te congelas!", "One snowball… and you freeze!"), T("Si le dan a Wapol, se acaba su turno", "If Wapol gets hit, that turn is over"), T("¡Carga al congelado y úsalo de escudo!", "Carry a frozen teammate as a shield!"), T("Los soldados también se congelan", "The soldiers freeze too")][p], u > E.muestra + MFIN ? T("A todos les toca ser Wapol", "Everyone gets a turn as Wapol") : u >= E.muestra ? T("Así se juega", "How to play") : ""); }
  if (v.phase === "turno") {
    if (al("turno", e, 40)) { audio.efecto("wapol"); audio.ponte("calma"); audio.volumen(0.22); big(soyW ? T("¡Eres Wapol!", "You're Wapol!") : T(`¡${W} es Wapol!`, `${W} is Wapol!`), 1.7); if (soyW) navigator.vibrate?.([40, 40, 90]); } const f = Math.ceil((v.until - t) / 500); if (f !== countdown && f <= 3 && f > 0) { big(String(f), 0.48); audio.efecto("cuenta"); } countdown = f;
    if (e < GIRO) return say(cual, T("30 segundos", "30 seconds"));
    return say(soyW ? (dos ? T(`¡Congela a ${arroba(1 - v.h)}!`, `Freeze ${arroba(1 - v.h)}!`) : T("¡Congélalos a todos!", "Freeze them all!")) : own ? (dos ? T("¡Dale a Wapol!", "Get Wapol!") : T("¡Denle a Wapol!", "Get Wapol!")) : T(`${W} es Wapol`, `${W} is Wapol`), v.viento ? T("¡Hay ventisca! Se lleva las bolas", "Blizzard! It pushes the snowballs") : soyW ? (dos ? T("Tu soldado te ayuda", "Your soldier will help") : T("Tus soldados te ayudan", "Your soldiers will help")) : cual);
  }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), cual); }
    if (!suena.has("m")) { suena.add("m"); audio.ponte("guerra"); audio.volumen(0.3); } if (al("ya", e, 0, 900)) { big(T("¡Guerra!", "Fight!"), 0.8); audio.efecto("ya"); } if (queda <= 8 && !suena.has("prisa")) { suena.add("prisa"); audio.ponte("prisa"); } if (queda <= 5 && queda > 0 && al(`t${queda}`, 0)) audio.efecto("tic");
    const van = faltan(v), n = van.length, sopla = v.viento ? T(`Viento ${v.viento * (volteado(v) ? -1 : 1) > 0 ? "→" : "←"}`, `Wind ${v.viento * (volteado(v) ? -1 : 1) > 0 ? "→" : "←"}`) : "";
    if (own && own.hielo !== null) return say(T("Estás congelado", "You're frozen"), soyW ? cual : own.por >= 0 ? T(`${arroba(own.por)} te lleva de escudo`, `${arroba(own.por)} is using you as a shield`) : T("Regresas en el siguiente turno", "You're back next turn"));
    if (soyW) return say(dos ? T(`¡Dale a ${arroba(van[0])}!`, `Hit ${arroba(van[0])}!`) : n === 1 ? T(`¡Solo queda ${arroba(van[0])}!`, `Only ${arroba(van[0])} left!`) : T(`Te faltan ${n}`, `${n} to go`), sopla || T("Que no te den", "Don't get hit")); if (own) return say(n === 1 && v.players.length > 2 ? T("¡Solo quedas tú!", "You're the last one!") : dos ? T("¡Dale a Wapol!", "Get Wapol!") : T("¡Denle a Wapol!", "Get Wapol!"), own.lleva >= 0 ? R.AGUANTA - own.esc === 1 ? T("Un bolazo más y se te resbala", "One more hit and it slips") : T(`Tu escudo aguanta ${R.AGUANTA - own.esc}`, `Your shield can take ${R.AGUANTA - own.esc}`) : sopla || cual); return say(n === 1 && v.players.length > 2 ? T(`¡Solo queda ${arroba(van[0])}!`, `Only ${arroba(van[0])} left!`) : T(`${W} es Wapol`, `${W} is Wapol`), sopla || cual);
  }
  if (v.phase === "cierre") { const { fin, n, j, t: ms } = v.vs, todosF = fin === "todos"; if (al("cierre", e, 120, 900)) { audio.ponte("calma"); audio.volumen(0.2); audio.efecto(fin === "tiempo" && !n ? "nada" : todosF ? "todos" : "bien"); big(fin === "wapol" ? (j === propio() ? T("¡Le diste a Wapol!", "You got Wapol!") : T(`¡${arroba(j)} le dio!`, `${arroba(j)} got Wapol!`)) : todosF ? (dos ? (soyW ? T("¡Lo congelaste!", "Frozen!") : T(`¡Congeló a ${arroba(1 - v.h)}!`, `${arroba(1 - v.h)} is frozen!`)) : soyW ? T("¡Los congelaste a todos!", "You froze them all!") : T("¡Los congeló a todos!", "Froze them all!")) : T("¡Se acabó el tiempo!", "Time's up!"), 1.9); if (todosF && gente[v.h].g) brillos(gente[v.h].g.root.position.clone().setY(2.2), 26, CONFETI, { up: 5, spread: 3, size: 0.38, life: 1.3 }); } return say(soyW ? T(`Congelaste a ${n}`, `You froze ${n}`) : T(`${W} congeló a ${n}`, `${W} froze ${n}`), n ? T(`en ${segs(v.ult)} segundos`, `in ${segs(v.ult)} seconds`) : T(`aguantó ${segs(ms)} segundos`, `lasted ${segs(ms)} seconds`)); }
  if (v.phase === "fin") { const i = primero(v); if (al("fin", e)) { audio.ponte("nada"); audio.efecto("fin"); big(yoSoy(i) ? T("¡Ganaste!", "You won!") : T("¡Se acabó!", "It's over!"), 1.6); for (let k = 0; k < 5; k++) setTimeout(() => !ended && i >= 0 && brillos(gente[i].g.root.position.clone().setY(2.1), 20, CONFETI, { up: 5, spread: 3, size: 0.36, life: 1.3 }), 500 + k * 380); } const p = v.players[i]; return say(i < 0 ? "" : arroba(i), p ? `${congelo(p.score)}${p.score ? ` · ${segs(p.ms)} s` : ""}` : ""); }
}
/** Tu marca, a dónde va a salir tu bola y el botón. */
function guia(v, t) {
  const p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && v.corta === null && !ended && !paused() && enJuego(p) && u === null, pos = va ? gente[me()].g?.root.position : null; mio.visible = Boolean(pos); if (pos) { mio.position.x = pos.x; mio.position.z = pos.z; mio.scale.setScalar(v.h === propio() ? 1.12 : 1); } const k = va ? R.bola(v, p, t) : 0;
  if (va && p.h) { const { a, m, j } = R.apunta(v, me(), t), o = R.donde(p, t), vel = R.NIVEL[v.level].v, b = { x: o.x + Math.sin(a) * 0.5, z: o.z + Math.cos(a) * m * 0.5, vx: Math.sin(a) * vel, vz: Math.cos(a) * m * vel, t: 0 }, pts = []; for (let i = 0; i < 14; i++) { const q = R.vuela(v, b, ((i * 0.62 + 0.25) / vel) * 1000); pts.push(q); if (Math.abs(q.z) > R.FONDO + 0.4 && i > 3 && q.z * m > 0) break; } mundo.guia(pts, k, k >= 1 ? (j >= 0 ? "#ff3a2e" : "#ff8a00") : "#3f6fd0"); } else mundo.guia(null);
  const lleva = va && p.lleva >= 0, hay = va && p.m > 0 && (lleva || v.players.some((q, i) => i !== me() && q.juega && q.m === p.m && q.hielo !== null && q.por < 0)), j = hay && !lleva ? R.alcanza(v, me(), t) : -1, c = $("carga"); c.hidden = !hay; if (hay) { c.classList.toggle("ya", j >= 0); c.classList.toggle("no", !lleva && j < 0); pon(c.lastElementChild, lleva ? T("Bajar", "Drop") : j >= 0 ? T("Cargar", "Carry") : T("Acércate", "Get close")); }
  cerquita.visible = j >= 0; if (j >= 0) { const o = gente[j].g.root.position, e = 1 + (calm ? 0 : Math.sin(performance.now() / 130) * 0.06); cerquita.position.x = o.x; cerquita.position.z = o.z; cerquita.scale.set(e, 1, e); }
  const b = $("pega"); b.classList.toggle("ya", k >= 1); b.classList.toggle("no", !va && Boolean(v)); b.style.setProperty("--k", k); pon(b.lastElementChild, k >= 1 ? T("¡Suelta!", "Release!") : k > 0 ? T("Haciendo…", "Packing…") : T("Mantén", "Hold")); if (v?.phase === "play" && !ensayo && v.turno > 1) $("teclas").hidden = true;
}
let horaV = 0;
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = Math.round(now()); let w, hubo = false; if (ensayo.phase === "play" && ensayo.corta === null) { const q = structuredClone(R.view(ensayo)); R.cuenta(q, t); const d = maestro?.(q, t); if (d) { R.move(ensayo, ensayo.h, { q: ++qm, t, ...d }, Math.max(t, Math.ceil(ensayo.ya))); hubo = true; } } while (ensayo.phase === "play" && (w = R.wakeAt(ensayo)) !== null && w <= t) { R.advance(ensayo, t); hubo = true; } if (ensayo.phase === "cierre" && t > ensayo.at + 1700) { practica(); hubo = false; } if (hubo && ensayo) deLaSala(copia(R.view(ensayo))); }
  let t = reloj(base, now()), v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null, [w, h] = mv ? [mv, m] : [v, t]; script(v, t);
  if (ended && podio) elPodio(ms, dt); else if (v && !ended) {
    const d = paused() ? 0 : dt; if (u !== null && u < E.muestra) tomas(v, ms, d); else { if (!paused()) novedades(w, h, mv ? "m" : ""); if (u !== null && !mv) { for (const q of gente) { q.guy.root.visible = q.rey.root.visible = false; } todos({ ...v, phase: "espera", h: v.orden[0] }, t, ms, d, true); } else todos(w, h, ms, d, Boolean(mv)); }
    const van = v.phase === "intro" ? 0 : v.phase === "fin" ? 1.7 : ((v.turno - 1) / Math.max(1, v.total - 1)) * 1.45; horaV = !vivo || Math.abs(van - horaV) > 1 ? van : horaV + (van - horaV) * Math.min(1, dt * 0.9); mundo.hora(horaV); mundo.sopla(v.phase === "turno" || v.phase === "play" ? v.viento : 0);
  } else if (!v) { for (const d of gente) { d.guy.root.visible = d.rey.root.visible = d.bola.visible = d.aro.root.visible = false; } sol.forEach((o) => (o.g.root.visible = o.aro.root.visible = o.bola.visible = o.nevado.visible = false)); quietoRobson(); room.seats.forEach((s, i) => { const d = gente[i], g = d.guy; d.g = g; g.root.visible = s.here; g.root.position.set((i - (room.seats.length - 1) / 2) * 1.8, 0, 3); g.root.rotation.y = 0; g.anima("wave"); g.cara("happy"); g.update(dt); }); doctora(ms, dt, { anima: "idle", cara: "open" }); }
  frameCamera(dt, v, t); guia(v, t); mundo.mueve(paused() ? 0 : dt, ms, a2.set(0, 0, ended ? 2 : 0)); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() {
  estrella(0, V(), 0); mundo.dibujo("humo", V(0, 1, 0)); mundo.congela([{ x: 0, z: 0, k: 1 }]); mundo.vuelan([{ x: 0, y: 1, z: 0, gira: 0, m: 1, cola: [[0, 1, 0]] }]); mundo.salpica(V(0, 1, 0), 3); mundo.guia([{ x: 0, z: 0 }, { x: 0, z: 1 }]); stage.encuadre({ at: V(0, 1, 0), width: 16, height: 16, dist: 34 }, { top: 0, bottom: 0, left: 0, right: 0 }); camera.position.set(0, 27, 20); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); await stage.calienta(crew, [kureha, ...sol.map((o) => o.g), ...gente.flatMap((d) => [d.guy, d.rey])], mundo.dibujos); ESTRELLAS[0].visible = false; mundo.limpia(); view = null;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(","), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; real = hora; sala = { jugada() {}, ahora: hora, salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, vidas: HASH.has("vidas") ? Number(HASH.get("vidas")) : undefined }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
  if (HASH.has("primero")) { const k = Number(HASH.get("primero")) - 1; s.orden = s.orden.filter((i) => i !== k); s.orden.unshift(k); if (names.length < 4) s.orden.splice(names.length, 0, k); s.h = k; }
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => {
    if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (any) send();
    solos(s, t, entraJ);
  }, 16);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); await document.fonts?.load('60px "Lilita One"').catch(() => {}); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, get gente() { return gente; }, get sol() { return sol; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, set view(v) { view = v; }, get mios() { return mios; }, set ritmo(k) { hora(); ritmo = k; } };
