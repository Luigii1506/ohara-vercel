// «Futbol pirata»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en futbol-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&yo=2][&d=2][&dura=120][&lag=160][&ya=1][&espera=1][&lado=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 1 a 8 nombres)
// Palanca (o WASD / flechas) y tres botones de un toque (J K L, o Z X C con las flechas; Espacio y Enter = el rojo). Con el balón: Pase · Tiro · Burlar. Sin el balón: Pídela · Quitar · Pique.
// Tu equipo siempre ataca hacia la derecha (pantalla ancha) o hacia arriba (parada): la cámara y la palanca se voltean juntas. OBS lo ve completo, a lo alto.
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`R.cuenta`): por eso lo tuyo se ve al instante. Lo que se corrige se desliza, nunca brinca, y un gol, un robo o una
// atajada no se anuncian hasta que la sala lo dijo o ya pasó `SEGURO`.
import * as THREE from "three";
import * as R from "./futbol-reglas.js";
import * as audio from "./futbol-audio.js";
import { crearBots } from "./futbol-bot.js";
import { AVATAR, cargar } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { noCargo } from "../motor/carga.js";
import { AZUL, crearMundo, ROJO } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62, COLOR = [ROJO, AZUL], EQUIPO = [T("Piratas de Luffy", "Luffy's Pirates"), T("Piratas de Buggy", "Buggy's Pirates")], FIESTA = [["#e23b32", "#ffc93c", "#ffffff"], ["#2f7fe0", "#8fd3ff", "#ffffff"]];
let mundo, crew, arbitro, kobys = [], guys = [], copa, puntos, meta, diana, mio, aroB, sombraB, shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `ensayo` = la práctica mientras esperas. */
let base = null, eco = null, mios = [], qn = 0, ensayo = null, de = []; const dichos = new Set();
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), suNombre = (i) => room.seats[i]?.name ?? T("Computadora", "Computer"), miEquipo = () => (me() >= 0 && de.length ? de[me()] : 0);
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
function cuenta(t) { if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); return eco; }
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };
/** ¿Ya es seguro? La sala lo dijo, o ya pasó tanto que nadie llega antes. */
const SEGURO = 260, seguro = (v, t, h) => ensayo || v !== eco || t - h.t >= (h.key.startsWith("gol") ? SEGURO + 140 : SEGURO) || Boolean(base?.hechos.some((q) => q.key === h.key)), goles = (v, t) => (v.gol && v === eco && !seguro(v, t, { t: v.gol.t, key: `gol${v.gol.m}` }) ? v.goles.map((n, e) => n - (e === v.gol.e ? 1 : 0)) : v.goles);

// ---------- La gente ----------
const discoG = new THREE.CircleGeometry(0.5, 36).rotateX(-PI / 2), aroG = new THREE.RingGeometry(0.45, 0.55, 40).rotateX(-PI / 2), plano = (geo, c, o, y, orden = 2) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.renderOrder = orden; m.position.y = y; m.visible = false; scene.add(m); return m; };
const vacia = (g) => { g.sombra.visible = g.fondo.visible = g.aro.visible = false; };
/** Los de cada equipo, también quien completa: los mismos que arma `R.create`. */
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}·${s.traje ?? ""}`).join("|") + me(); if (seats.key === key) return; seats.key = key; for (const g of guys) scene.remove(g.root, g.sombra, g.fondo, g.aro); $("tags").replaceChildren(); guys = []; tags = []; ensayo = null;
  de = R.reparte(room.seats.length, room.seats.map((s) => s.color)); const k = Math.max(de.filter((e) => !e).length, de.filter((e) => e).length, 1); for (const e of [0, 1]) while (de.filter((x) => x === e).length < k) de.push(e);
  de.forEach((e, i) => {
    const s = room.seats[i], own = i === me(), g = crew.crear({ color: COLOR[e], ropa: TRAJES[e ? "crack_payaso" : "crack"].ropa, traje: s?.traje }); g.root.scale.setScalar(SIZE); scene.add(g.root); g.sombra = mundo.sombra(0.55); scene.add(g.sombra); g.fondo = plano(discoG, "#ffffff", 0.5, 0.02); g.aro = plano(aroG, COLOR[e], 1, 0.026);
    guys.push(Object.assign(g, { i, e, giro: e ? -PI / 2 : PI / 2, puff: 0, lejos: true, visto: {}, rx: 0 })); const t = el("div", { className: `tag${own ? " me" : ""}${s ? "" : " compu"}` }, nombre(own ? T("TÚ", "YOU") : suNombre(i))); t.style.setProperty("--c", COLOR[e]); $("tags").append(cuida(t)); tags.push(t);
  });
}
/** La cancha se arma con su tamaño (crece con cuántos van por equipo). Si Ohara cambia la mesa mientras esperan, se quita la anterior. */
let armada = "", base0 = null;
function arma(level, n, lugares) {
  const s = R.create(n, 1, 0, { level, lugares }), k = `${s.L}·${s.W}·${s.G}`; if (k === armada) return; if (armada) { for (const o of [...scene.children]) if (!base0.has(o)) scene.remove(o); seats.key = ""; ESTRELLAS.length = 0; } else base0 = new Set(scene.children); armada = k; mundo = crearMundo(stage, s.L, s.W, s.G); mundo.L = s.L; mundo.W = s.W; mundo.G = s.G; view = null; Object.assign(B, { m: -9, x: 0, z: 0 });
  arbitro = crew.crear({ color: ROJO, ropa: TRAJES.helmeppo.ropa }); arbitro.root.scale.setScalar(0.74); arbitro.root.position.copy(mundo.torre); scene.add(arbitro.root); kobys = [0, 1].map((e) => { const g = crew.crear({ color: "#2f62b8", ropa: TRAJES.koby.ropa }); g.root.scale.setScalar(0.68); scene.add(g.root); g.sombra = mundo.sombra(0.6); scene.add(g.sombra); return Object.assign(g, { e, giro: e ? -PI / 2 : PI / 2, sale: 0, salta: 0, rz: 0 }); });
  sombraB = mundo.sombra(0.36); sombraB.visible = false; scene.add(sombraB); mio = plano(new THREE.RingGeometry(0.6, 0.7, 44).rotateX(-PI / 2), "#ffffff", 0.95, 0.034, 3); aroB = plano(new THREE.RingGeometry(0.36, 0.45, 36).rotateX(-PI / 2), "#ffffff", 0.9, 0.03, 3);
  puntos = Array.from({ length: 9 }, () => plano(new THREE.CircleGeometry(0.075, 14).rotateX(-PI / 2), "#ffffff", 0.9, 0.034, 3)); meta = plano(new THREE.RingGeometry(0.62, 0.8, 40).rotateX(-PI / 2), "#7fd4ff", 1, 0.036, 3); // a quién se la pasas
  diana = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.31, 32), new THREE.MeshBasicMaterial({ color: "#ffe04a", transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); diana.renderOrder = 9; diana.visible = false; scene.add(diana); // a dónde va el tiro
  copa = new THREE.Group(); mundo.pon(copa, new THREE.LatheGeometry([[0, 0], [0.24, 0], [0.24, 0.07], [0.1, 0.12], [0.06, 0.24], [0.1, 0.32], [0.27, 0.42], [0.33, 0.62], [0.34, 0.78], [0.3, 0.78], [0.28, 0.62], [0, 0.45]].map(([x, y]) => new THREE.Vector2(x, y)), 28), "#ffc93c", 0.022); for (const s of [-1, 1]) mundo.pon(copa, new THREE.TorusGeometry(0.15, 0.035, 8, 20).translate(s * 0.36, 0.6, 0), "#ffc93c", 0.014); mundo.pon(copa, new THREE.SphereGeometry(0.1, 14, 10).scale(1, 1.1, 0.5).translate(0, 0.62, 0.32), "#ffffff", 0.012); copa.visible = false; scene.add(copa);
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, clase = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.className = clase; void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techo() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 10) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { const [x, y] = project(at); if (x < -30 || x > innerWidth + 30 || y < -60) continue; let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techo() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techo = () => ($("marca").hidden || document.documentElement.classList.contains("cine") ? 8 : $("marca").getBoundingClientRect().bottom);
const premios = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`Para quien gane: ${p.name}`, `For the winners: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error, room.seats.length]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, 2).filter(Boolean), wins = premios(room.stakes?.prizes), line = b.length ? T(`Ganan: +${b[0]}${b[1] ? ` · los otros: +${b[1]}` : ""} Berries cada quien`, `Winners: +${b[0]}${b[1] ? ` · others: +${b[1]}` : ""} Berries each`) : "";
  if (OBS) { wins.splice(1); if (!wins.length && line) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); } else if (line) wins.push(el("div", { className: "premio", textContent: line }));
  wait.replaceChildren(...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Todo es de un toque. Con el balón: Pase, Tiro o Burlar. Sin el balón: Pídela, Quitar o Pique. Practica mientras empieza.", "Everything is one tap. With the ball: Pass, Shoot or Trick. Without it: Call, Steal or Dash. Practice while you wait.") })] : []), ...wins);
}
let campeon = -1;
function podium() {
  const v = room.view, rank = room.places ?? R.places(v); if (!rank) return; const gana = v.gana, own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], list = el("div", { id: "lista", className: rank.length > 4 ? "muchos" : "" }), detalle = (p) => [p.gol ? T(`${p.gol} ${p.gol === 1 ? "gol" : "goles"}`, `${p.gol} ${p.gol === 1 ? "goal" : "goals"}`) : "", p.asi ? T(`${p.asi} ${p.asi === 1 ? "pase de gol" : "pases de gol"}`, `${p.asi} ${p.asi === 1 ? "assist" : "assists"}`) : ""];
  for (const e of [gana, 1 - gana]) for (const p of rank.filter((q) => de[q.seat] === e)) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [...detalle(v.players[p.seat]), b[p.place - 1] && !s.host ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", COLOR[e]); list.append(row); }
  const mejores = v.players.map((p, i) => [p.gol, p.asi, i]).filter(([g]) => g > 0).sort((a, c) => c[0] - a[0] || c[1] - a[1] || (v.players[c[2]].e === gana) - (v.players[a[2]].e === gana)), rey = mejores[0], win = room.stakes?.prizes?.length ? premios(room.stakes.prizes) : [], tapa = v.players.map((p, i) => [p.quita, i]).sort((a, c) => c[0] - a[0])[0], baila = v.players.map((p, i) => [p.burla, i]).sort((a, c) => c[0] - a[0])[0];
  $("panel").replaceChildren(el("h2", { textContent: own ? (own.place === 1 ? (guys.length === 2 ? T("¡Ganaste!", "You won!") : T("¡Ganaron!", "You won!")) : T(`Ganan los ${EQUIPO[gana]}`, `${EQUIPO[gana]} win`)) : T(`¡Ganan los ${EQUIPO[gana]}!`, `${EQUIPO[gana]} win!`) }), el("div", { className: "final" }, el("b", { textContent: v.goles[0], style: `--c:${ROJO}` }), el("i", { textContent: "–" }), el("b", { textContent: v.goles[1], style: `--c:${AZUL}` })), ...(v.oro && v.goles[0] !== v.goles[1] ? [el("p", { textContent: T("Con gol de oro", "Golden goal") })] : []), list, ...(rey ? [el("div", { className: "malvado" }, el("span", { textContent: T("⚽ Goleador:", "⚽ Top scorer:") }), el("b", { textContent: `${suNombre(rey[2])} · ${rey[0]}` }))] : []), ...(baila?.[0] > 1 ? [el("div", { className: "malvado" }, el("span", { textContent: T("🕺 Más burlas:", "🕺 Most tricks:") }), el("b", { textContent: `${suNombre(baila[1])} · ${baila[0]}` }))] : tapa?.[0] > 2 ? [el("div", { className: "malvado" }, el("span", { textContent: T("👟 Más balones quitados:", "👟 Most steals:") }), el("b", { textContent: `${suNombre(tapa[1])} · ${tapa[0]}` }))] : []), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big"]) $(id).hidden = true; $("panel").hidden = false; said = ""; mio.visible = aroB.visible = false; sinGuia(); entra.destello("#fff3c4", 0.7); view = null; mundo.limpia(); for (const e of ESTRELLAS) e.visible = false; mundo.animo(gana === 0 ? 1 : 0.05, gana === 1 ? 1 : 0.05); mundo.balon.position.set(-1.9, mundo.RB, 2.2); sombraB.visible = false;
  const G = guys.filter((g) => g.e === gana), P = guys.filter((g) => g.e !== gana), k = G.length, w = k * 1.25 + 0.7; { const d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(w, 1.5, 1.35).translate(0, 0.75, 0), mundo.toon(COLOR[gana]), 0.035); for (const y of [0.08, 1.46]) mundo.pon(d, new THREE.BoxGeometry(w + 0.12, 0.12, 1.47).translate(0, y, 0), mundo.toon("#ffcf3f"), 0.02); scene.add(d); }
  campeon = rey && v.players[rey[2]].e === gana ? rey[2] : G[0].i; G.sort((a, c) => (c.i === campeon) - (a.i === campeon)).forEach((g, j) => { const x = k % 2 ? (j ? (j % 2 ? 1 : -1) * ((j + 1) >> 1) * 1.25 : 0) : ((j % 2 ? 1 : -1) * (0.5 + (j >> 1))) * 1.25; vacia(g); g.podio = V(x, 1.52, 0); g.root.visible = true; g.root.position.copy(g.podio); g.root.rotation.set(0, 0, 0); g.anima("cheer"); g.cara("happy"); });
  P.forEach((g, j) => { vacia(g); g.podio = V((j - (P.length - 1) / 2) * 1.3, 0, 1.75); g.root.visible = true; g.root.position.copy(g.podio); g.root.rotation.set(0, 0, 0); g.anima("sit"); g.cara("cry"); }); for (const [e, g] of kobys.entries()) { g.root.position.set((e ? 1 : -1) * (w / 2 + 0.95), 0, 0.2); g.root.rotation.set(0, e ? -0.35 : 0.35, 0); g.sombra.visible = false; g.anima("cheer"); g.cara("happy"); }
  audio.ponte("calma"); audio.volumen(0.14); audio.efecto("gana"); for (let n = 0; n < 7; n++) setTimeout(() => mundo.papeles(V((n % 3) * 1.4 - 1.4, 3.4, 0.6), 14, FIESTA[gana]), n * 420); if (OBS) setTimeout(() => tell("done"), 11000); if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const otra = armada, antesK = seats.key; arma(m.view?.level ?? m.level ?? 2, m.seats.length, m.seats.map((s) => s.color)); seats(); if (vivo && (otra !== armada || antesK !== seats.key)) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = v.phase; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; base = eco = null; dichos.clear(); suena.clear(); vistas.clear(); B.m = -9; for (const g of guys) { g.lejos = true; g.visto = {}; g.root.visible = true; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; tags.forEach((t) => t.classList.remove("out")); if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); for (const g of guys) { g.lejos = true; g.visto = {}; } }
  if (v.phase === "play") { suena.clear(); dichos.clear(); vistas.clear(); mundo.limpia(); B.m = -9; musica = ""; } if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
let dijo = { text: "", hasta: 0 }; /** Lo que dice el árbitro (cortito). */ const dice = (text, dura = 1500) => (dijo = { text, hasta: performance.now() + dura });
/** Lo que acaba de pasar: se ve y se oye una vez. */
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio(), pos = (i) => guys[i].root.position;
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key)) continue; const mia = h.i === yo || h.j === yo; if (!["patea", "barre", "pared", "pique", "pide"].includes(h.h) && !muestra && !seguro(v, t, h)) continue; if (h.h === "patea" && h.i !== yo && !muestra && !seguro(v, t, h) && t - h.t < 90) continue; dichos.add(key); if (!vivo || t - h.t > 1300) continue; const k = mia || yo < 0 ? 1 : 0.55, at = h.x === undefined ? null : V(h.x, 0.3, h.z);
    if (h.h === "patea") { audio.efecto(h.n ? "tirazo" : "pase", k); if (h.n === 2) pop(T("¡De primera!", "First touch!"), at.clone().setY(1.7), mia ? "oro" : "seg"); if (h.n) { mundo.dibujo("pega", at, { de: 0.5, a: 1.7 + h.n * 0.3, vida: 0.22 }); mundo.onda(at, { r: 1.6 + h.n * 0.3, vida: 0.35, color: "#ffd23a" }); if (mia) { shake = Math.max(shake, 0.5 + h.n * 0.12); navigator.vibrate?.(30); } } mundo.humo(at.clone().setY(0.05), 2, { tipo: "pasto", size: 0.32, up: 2.2, spread: 1.2, vida: 0.45, cae: 7, ancho: 0.6 }); }
    if (h.h === "barre") { audio.efecto("barre", k); mundo.humo(at.clone().setY(0.05), 4, { tipo: "pasto", size: 0.34, up: 2.4, spread: 1.6, vida: 0.5, cae: 8, ancho: 0.6 }); }
    if (h.h === "pique") { audio.efecto(h.n ? "burla" : "pique", k); mundo.humo(at.clone().setY(0.05), 5, { size: 0.5, spread: 1.3, vida: 0.4 }); }
    if (h.h === "pide") { audio.efecto("pide", k * 0.8); guys[h.i].pide = performance.now() + 1100; }
    if (h.h === "burla") { mundo.dibujo("choque", at.clone().setY(0.5), { de: 0.4, a: 1.5, vida: 0.24 }); audio.efecto("burlado", k); guys[h.j].cara("ouch", 0.8); mundo.animo(0.6, 0.6); if (h.i === yo) { pop(T("¡Lo burlaste!", "You beat them!"), guys[h.i].root.position.clone().setY(1.8), "oro"); navigator.vibrate?.(40); } else if (h.j === yo) { pop(T("¡Te burlaron!", "You got beat!"), at.clone().setY(1.7), "malo"); navigator.vibrate?.([50, 30, 50]); } else pop(T("¡Olé!", "Olé!"), at.clone().setY(1.7), "seg"); }
    if (h.h === "quita") { mundo.dibujo("pega", at, { de: 0.5, a: 1.7, vida: 0.24 }); audio.efecto("quita", k); guys[h.j].cara("ouch", 0.8); if (h.i === yo) { pop(T("¡Es tuyo!", "Got it!"), at.clone().setY(1.7), "yo"); navigator.vibrate?.(40); } else if (h.j === yo) { pop(T("¡Te lo quitaron!", "Stolen!"), at.clone().setY(1.7), "malo"); shake = Math.max(shake, 0.6); navigator.vibrate?.([70, 40, 90]); } }
    if (h.h === "tomate") { audio.efecto("tomate", 0.9); mundo.humo(at.clone().setY(0.25), 9, { tipo: "gota", size: 0.3, up: 3.2, spread: 2.6, vida: 0.55, cae: 9 }); mundo.onda(at, { r: 1.3, vida: 0.35, color: "#ff6a45" }); }
    if (h.h === "resbala" || h.h === "tomatazo") { const pisa = h.h === "resbala", arriba = at.clone().setY(1.7); audio.efecto(h.h, k); guys[h.i].cara("ouch", 0.8); mundo.dibujo("choque", at.clone().setY(0.4), { de: 0.4, a: 1.4, vida: 0.22 }); mundo.animo(0.7, 0.7); if (h.i === yo) { pop(pisa ? T("¡Te resbalaste!", "You slipped!") : T("¡Tomatazo!", "Splat!"), arriba, "malo"); shake = Math.max(shake, 0.6); navigator.vibrate?.([60, 30, 80]); } else pop(pisa ? T("¡Zas!", "Whoops!") : T("¡Tomatazo!", "Splat!"), arriba, "seg"); }
    if (h.h === "toma" && h.i === yo) audio.efecto("toma", 0.8); if (h.h === "pared") audio.efecto("pared", 0.6); if (h.h === "palo") { audio.efecto("palo"); mundo.dibujo("choque", at.clone().setY(0.6), { de: 0.5, a: 1.6, vida: 0.25 }); pop(T("¡Al palo!", "Off the post!"), at.clone().setY(1.7), "oro"); shake = Math.max(shake, 0.5); mundo.animo(0.7, 0.7); }
    if (h.h === "tapa") { audio.efecto("tapa", k); mundo.dibujo("choque", at, { de: 0.4, a: 1.2, vida: 0.2 }); if (h.i === yo) pop(T("¡La tapaste!", "Blocked!"), at.clone().setY(1.7), "yo"); }
    if (h.h === "ataja" || h.h === "despeja") { const g = kobys[h.e]; g.sale = t; g.cara("happy", 0.8); audio.efecto(h.h === "ataja" ? "ataja" : "despeja", 0.9); if (h.h === "ataja" && h.n > 6) { mundo.dibujo("choque", at, { de: 0.4, a: 1.4, vida: 0.22 }); globo.koby = { e: h.e, text: h.n > 12 ? T("¡La tengo!", "Got it!") : T("¡Mía!", "Mine!"), hasta: performance.now() + 800 }; } }
    if (h.h === "saca") audio.efecto("pase", 0.6); if (h.h === "saque") audio.efecto("silbato", 0.7); if (h.h === "oro") { big(T("¡GOL DE ORO!", "GOLDEN GOAL!"), 1.8, "oro"); audio.efecto("silbato3"); dice(T("¡El que meta gol, gana!", "Next goal wins!"), 2600); }
    if (h.h === "gol") {
      const c = FIESTA[h.e], g = v.gol; mundo.red(1 - h.e, h.z); mundo.papeles(V(h.x - Math.sign(h.x) * 1.4, 1.2, h.z), 34, c); brillos(V(h.x, 0.6, h.z), 26, c, { up: 5, spread: 4, size: 0.42, life: 1.1 }); audio.efecto("gol"); shake = 1.1; navigator.vibrate?.([60, 40, 60, 40, 160]); if (muestra) { big(T("¡GOOOL!", "GOAL!"), 1.2, `gol e${h.e}`); continue; } dice(T("¡GOOOL!", "GOOOAL!"), 1900);
      big(T("¡GOOOL!", "GOOOAL!"), 1.9, `gol e${h.e}`); void g; mundo.animo(h.e ? 0.06 : 1, h.e ? 1 : 0.06);
    }
  }
}

// ---------- Correr y los botones ----------
let rumboD = -1, fino = null, mandado = 0; /** Cómo está volteada la pantalla: 0 = la cámara del lado de +z. */ const ancha = () => !MIRA && innerWidth > innerHeight * 0.95, giroDe = (e) => (ancha() ? (e ? PI : 0) : e ? PI / 2 : -PI / 2);
let guino = 0; const enMundo = (dx, dy) => { const c = Math.cos(guino), s = Math.sin(guino); return { x: dx * c + dy * s, z: -dx * s + dy * c }; };
function manda(t, g, j) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g } : {}), ...(Number.isInteger(j) && j >= 0 ? { j } : {}) }; mandado = performance.now(); if (ensayo) { R.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(R.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
const puedo = () => propio() >= 0 && !ended && !paused() && eco?.phase === "play" && real() >= eco.wait && !eco.fin && u === null;
/** Un toque: 1 = tiro / quitar · 2 = pase / pídela · 3 = burlar / pique. Sale al apretar; soltar no hace nada, así que nada se puede quedar «cargando». */
function pulsa(g) { const b = $(`b${g}`); b.classList.remove("on"); void b.offsetWidth; b.classList.add("on"); if (!puedo()) return; navigator.vibrate?.(8); const t = now(), v = cuenta(t); manda(t, g, g === 2 && R.lleva(v, me()) ? R.receptor(v, me(), t) : undefined); }
/** En cada cuadro: manda lo que cambió. Si solo mantiene la palanca, avisa a cada rato que sigue ahí. */
function juega(v) { const p = puedo() ? v?.players[me()] : null; if (!p) return; const ms = performance.now() - mandado; if ((rumboD !== p.d && ms > (rumboD < 0 ? 25 : 45)) || (rumboD >= 0 && ms > 2400)) manda(now()); }
const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: un partido de práctica contra los que ya están (juegan solos). */
function practica() {
  if (me() < 0 || MIRA) return; const t = now(); ensayo = R.create(room.seats.length, (Math.random() * 2 ** 32) >>> 0, t, { level: Math.min(2, room.level ?? 2), lugares: room.seats.map((s) => s.color) }); R.advance(ensayo, t); ensayo.reloj = t + 9e8; ensayo.until = t + 9e8; ensayo.players.forEach((p, i) => (p.compu = i !== me())); olvida(); deLaSala(copia(R.view(ensayo)));
}
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(); let flechas = false;
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); } });
function controles() { const va = propio() >= 0 && !ended && u === null; $("pad").hidden = !va; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; document.body.classList.toggle("tactil", tactil); if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> + <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> · o <kbd>flechas</kbd> + <kbd>Z</kbd> <kbd>X</kbd> <kbd>C</kbd>", "<kbd>WASD</kbd> + <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> · or <kbd>arrows</kbd> + <kbd>Z</kbd> <kbd>X</kbd> <kbd>C</kbd>"); if (va && !palo.puesta) palo.reposo(); }
/** Hacia dónde apunta el dedo o las teclas, ya volteado como la cámara. */
function rumbea() {
  let x, y; if (palo.puesta) { x = palo.dx; y = palo.dy; if (Math.hypot(x, y) < 9) x = y = 0; } else { const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0); x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"); y = h("KeyS", "ArrowDown") - h("KeyW", "ArrowUp"); } if (!x && !y) { rumboD = -1; fino = null; return; } fino = enMundo(x, y); rumboD = R.rumbo(fino.x, fino.z);
}
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); }
  window.focus(); if (e.isPrimary) palo.suelta(); const b = e.target.closest?.(".bt"); if (!b) return palo.abajo(e); if (me() >= 0 && !ended) pulsa(Number(b.id[1]));
}, { passive: false });
const TECLA = { KeyK: 1, KeyX: 1, Space: 1, Enter: 1, NumpadEnter: 1, KeyJ: 2, KeyZ: 2, KeyL: 3, KeyC: 3 };
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey) return; const g = TECLA[e.code], m = /^(Key[WASD]|Arrow)/.test(e.code); if (!g && !m) return; if (e.target.closest?.("#sonidos,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (tactil) { tactil = false; controles(); }
  if (g) return pulsa(g); teclas.add(e.code); const f = e.code.startsWith("Arrow"); if (f !== flechas) { flechas = f; for (const [k, l] of [[1, "KX"], [2, "JZ"], [3, "LC"]]) $(`b${k}`).querySelector("kbd").textContent = l[f ? 1 : 0]; } rumbea();
});
addEventListener("keyup", (e) => { if (teclas.delete(e.code)) rumbea(); });
addEventListener("blur", () => { teclas.clear(); rumbea(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); palo.suelta(); rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): el estadio con el nombre · Helmeppo y Koby · los dos equipos · una jugada de muestra y 3, 2, 1. */
const E = { arbitro: R.TOMAS.lugar, equipos: R.TOMAS.lugar + R.TOMAS.arbitro, muestra: R.TOMAS.lugar + R.TOMAS.arbitro + R.TOMAS.equipos }, MFIN = 4400, entra = crearEntrada(); let u = null;
/** La muestra son las reglas de verdad con un guion: uno se barre y lo burlan, el pase se va solo con el compañero (si hay) y tiro de primera. */
const muestra = { s: null, m: 0, q: [], fase: 0, desde: 0 };
function guion(m) {
  const M = muestra; if (!M.s || m < M.m) {
    const s = (M.s = R.create(room.seats.length, 5, 0, { level: 1, lugares: room.seats.map((q) => q.color) })); Object.assign(s, { phase: "play", at: -9000, until: 1e12, foto: 1e12, ya: 0, wait: 0, toque: 0, arranca: 0, reloj: 1e12 }); M.m = M.fase = M.desde = 0; M.q = s.players.map(() => 0); M.A = R.equipo(s, 0)[0]; M.B = R.equipo(s, 1)[0]; M.C = R.equipo(s, 0)[1] ?? -1; s.por[1].no = 1e12; s.players.forEach((p, i) => { p.compu = false; p.toca = 1e12; p.g = p.rg = -1e6; p.cuida = 0; if (i !== M.A && i !== M.B) { p.x = (p.e ? 1 : -1) * (s.L - 0.8); p.z = (i % 4 < 2 ? 1 : -1) * (s.W - 0.7); } });
    const l = Math.min(s.L, 8.2), a = s.L - l; /* en la cancha grande la jugada empieza más cerca de la portería: dura lo mismo */ if (M.C >= 0) Object.assign(s.players[M.C], { x: a + l * 0.12, z: -Math.min(s.W, 5.2) * 0.55, f: 0 }); Object.assign(s.players[M.A], { x: a - l * 0.45, z: 0.5, f: 0 }); Object.assign(s.players[M.B], { x: a + l * 0.42, z: 0.35, f: 16 }); Object.assign(s.bola, { who: M.A, de: M.A, an: 0, x: a - l * 0.45 + R.PIE, z: 0.5 });
  }
  const s = M.s, ir = (p, x, z) => (Math.hypot(x - p.x, z - p.z) < 0.2 ? -1 : R.rumbo(x - p.x, z - p.z)), pide = (i, t, d, g, j) => { const p = s.players[i]; if (d !== p.d || g) R.forma(s, { i, q: ++M.q[i], t: t + 1, d, ...(g ? { g } : {}), ...(j === undefined ? {} : { j }) }); };
  while (M.m < m) {
    const t = M.m, A = s.players[M.A], N = s.players[M.B], b = s.bola, e = t - M.desde, sigue = (f) => { M.fase = f; M.desde = t; };
    s.por[1].z = Math.min(s.por[1].z, -s.G * 0.25);
    if (M.fase === 0) { if (t > 250) pide(M.A, t, 0); if (R.lejos(N, b) < 2.1 && t > 300) { pide(M.B, t, ir(N, b.x, b.z), 1); pide(M.A, t, 1, 3); sigue(1); } else if (t > 350) pide(M.B, t, ir(N, b.x, b.z)); }
    else if (M.fase === 1) { if (M.C >= 0) pide(M.C, t, 0); if (e > 760) { if (M.C >= 0) { pide(M.A, t, A.d, 2, M.C); sigue(2); } else sigue(3); } else pide(M.A, t, 0); }
    else if (M.fase === 2) { const C = s.players[M.C]; if (e < 150) pide(M.C, t, 0); else if (!C.pr && b.who < 0 && e < 260) pide(M.C, t, ir(C, s.L, s.G * 0.6), 1); if (b.pot || e > 1600) sigue(4); }
    else if (M.fase === 3) { if (A.x < s.L - 4.2 && e < 1500) pide(M.A, t, ir(A, s.L, 0.4)); else { pide(M.A, t, ir(A, s.L, s.G * 0.7), 1); sigue(4); } }
    else if (e > 60) for (const i of [M.A, M.C]) if (i >= 0) pide(i, t, -1);
    M.m += R.PASO; R.cuenta(s, M.m);
  }
  return s;
}
const MUESTRA = (f) => (f < 2 ? [T("Burlar", "Trick"), T("Si se barre, se va de largo", "If they slide, they miss")] : f === 2 ? [T("Pase", "Pass"), T("Se va solo con tu compañero", "Goes straight to your teammate")] : [T("Tiro", "Shoot"), T("La palanca escoge el lado", "The stick picks the side")]);
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, R.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return; const eq = E.equipos, mitad = eq + 1500;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.arbitro - 80, chico: T("Copa Grand Line", "Grand Line Cup"), grande: T("Futbol pirata", "Pirate Football") }, fichas: [{ de: E.arbitro + 150, a: E.arbitro + 1750, chico: T("Con el silbato", "On the whistle"), grande: "Helmeppo" }, { de: E.arbitro + 1850, a: eq - 80, chico: T("Cuida las dos porterías", "Guarding both goals"), grande: "Koby", der: true }, { de: eq + 120, a: mitad - 40, chico: T("Los de rojo", "In red"), grande: EQUIPO[0] }, { de: mitad + 60, a: E.muestra - 80, chico: T("Los de azul", "In blue"), grande: EQUIPO[1], der: true }] });
  mundo.animo(u < E.arbitro || (u > eq && u < mitad) ? 0.9 : 0.2, u < E.arbitro || u > mitad ? 0.9 : 0.2);
  if (entra.pasa("grada", u, 150)) audio.efecto("grada", 0.9); if (entra.pasa("arbitro", u, E.arbitro)) entra.destello("#ffe9b0", 0.45); if (entra.pasa("silba", u, E.arbitro + 420)) audio.efecto("silbato"); if (entra.pasa("koby", u, E.arbitro + 1800)) { entra.destello("#ffffff", 0.5); audio.efecto("ataja", 0.8); } if (entra.pasa("rojo", u, eq)) { entra.destello("#ffd0c4", 0.5); audio.efecto("grada", 0.7); } if (entra.pasa("azul", u, mitad)) { entra.destello("#c4e0ff", 0.5); audio.efecto("grada", 0.7); }
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.7); dichos.clear(); view = null; for (const g of guys) { g.lejos = true; g.visto = {}; } muestra.s = null; B.m = -9; } if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); for (const g of guys) { g.lejos = true; g.visto = {}; } mundo.limpia(); B.m = -9; view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, R.INTRO - 2000 + k * 660)) { big(String(3 - k), 0.62); audio.efecto("cuenta"); }
}

// ---------- Lo que avienta el público ----------
const vistas = new Set(); /** Se dibuja en cada cuadro; la primera vez Helmeppo se queja. */
function basura(v, t, ms) { const l = v?.cosas ?? []; mundo.cosas(l, t, ms); for (const c of l) if (!vistas.has(c.n)) { vistas.add(c.n); if (vistas.size === 1 && u === null) dice(T("¡No avienten cosas!", "Stop throwing things!"), 2200); if (c.n % 2 === 0 && t - c.a < 700) audio.efecto("avienta", 0.8); } }

// ---------- El balón ----------
/** `B` = dónde se ve. Va a la velocidad de verdad y lo que falte de corrección se desliza en un momentito: nunca brinca. */
const B = { m: -9, x: 0, z: 0, y: 0, vx: 0, vz: 0, estela: 0 }, eje = V(), qb = new THREE.Quaternion();
function balon(v, t, ms, dt) {
  const b = mundo.balon, s = v.bola, o = R.bolaEn(v, t), nueva = B.m < 0 || Math.hypot(o.x - B.x, o.z - B.z) > 5; b.visible = true; if (nueva) { B.x = o.x; B.z = o.z; B.y = 0; }
  else { const dx = B.ox === undefined ? 0 : o.x - B.ox, dz = B.oz === undefined ? 0 : o.z - B.oz, l = Math.hypot(dx, dz), tope = 24 * dt + 0.04, k = l > tope ? tope / l : 1; B.x += dx * k; B.z += dz * k; const q = 1 - Math.exp(-dt * (s.who >= 0 ? 17 : 12)); B.x += (o.x - B.x) * q; B.z += (o.z - B.z) * q; } B.ox = o.x; B.oz = o.z; B.m = s.m;
  const antesX = b.position.x, antesZ = b.position.z, rapido = Math.hypot(s.vx, s.vz), alto = s.por >= 0 ? 0.62 : s.who < 0 && s.pot > 0.45 && !v.gol ? Math.sin(PI * clamp((t - s.a) / 620)) * 0.42 * s.pot : 0; B.y += (alto - B.y) * Math.min(1, dt * 14); const q = s.who >= 0 ? v.players[s.who] : null, corre = q ? clamp(Math.hypot(q.vx, q.vz) / 5) : 0; B.toque = q && !v.gol && !calm ? corre * (0.5 - 0.5 * Math.cos(ms / 72)) * 0.2 : 0; b.position.set(B.x + Math.cos(s.an) * B.toque, mundo.RB + B.y, B.z + Math.sin(s.an) * B.toque); // corriendo, la va tocando
  const mx = B.x - antesX, mz = B.z - antesZ, l = nueva ? 0 : Math.hypot(mx, mz); if (l > 0.0005 && s.por < 0) { eje.set(mz / l, 0, -mx / l); b.quaternion.premultiply(qb.setFromAxisAngle(eje, l / mundo.RB)); }
  sombraB.visible = true; sombraB.position.set(b.position.x, 0.014, b.position.z); sombraB.scale.setScalar(0.36 * (1 - B.y * 0.4)); aroB.visible = s.who < 0 && s.por < 0 && !v.gol && !ended && u === null; aroB.position.set(B.x, 0.03, B.z); aroB.scale.setScalar(1 + Math.sin(ms / 130) * 0.08);
  if (s.who < 0 && rapido > 8 && !v.gol && ms > B.estela && !paused()) { B.estela = ms + 22; const f = s.pot > 0.45; mundo.dibujo(f ? "fuego" : "blanco", b.position.clone(), { de: f ? 0.5 : 0.3, a: 0.08, vida: f ? 0.34 : 0.2, alpha: f ? 0.85 : 0.5, orden: 5 }); }
}

// ---------- La gente en cada cuadro ----------
const ESTRELLAS = []; function estrella(k, pos, a) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.scale.setScalar(0.25); s.renderOrder = 10; scene.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.5, pos.y + 1.35 + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.34); }
const PATEA = 260;
function gente(v, t, ms, dt, esMuestra) {
  let mareos = 0; const yo = esMuestra ? -1 : propio(), jugando = v.phase === "play" && !v.fin, equipos = u !== null && u >= E.equipos && u < E.muestra, gol = v.gol && (esMuestra || seguro(v, t, { t: v.gol.t, key: `gol${v.gol.m}` })) ? v.gol : null, ganan = v.phase === "fin" || v.fin ? v.gana : -1;
  guys.forEach((g, i) => {
    const p = v.players[i], pos = g.root.position, own = i === yo; vacia(g); g.root.visible = !(u !== null && u >= E.arbitro && u < E.equipos); if (!g.root.visible) { g.lejos = true; return; }
    if (equipos) { const l = guys.filter((q) => q.e === g.e), j = l.indexOf(g), wide = innerWidth > innerHeight; pos.set((g.e ? 1 : -1) * 2.9 + (j - (l.length - 1) / 2) * (wide ? 1.35 : 1.12), 0, wide ? 0 : j % 2 ? -0.3 : 0.2); g.giro = 0; g.root.rotation.set(0, 0, 0); g.anima(j % 2 ? "wave" : "cheer"); g.cara("happy"); g.update(dt); g.lejos = true; g.sombra.visible = true; g.sombra.position.set(pos.x, 0.012, pos.z); return; }
    const o = R.donde(v, p, t), trae = R.lleva(v, i), h = R.hacia(p.f), cae = p.k && t < p.k.u && jugando ? p.k : null, jala = p.r && t < p.r.u && jugando ? p.r : null, lanza = p.l && jugando ? p.l : null, parado = R.quieta(v, t) || paused();
    if (g.lejos || Math.hypot(o.x - pos.x, o.z - pos.z) > 4.5) { pos.set(o.x, 0, o.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); } else { const dx = clamp(o.x - g.ox, -0.4, 0.4), dz = clamp(o.z - g.oz, -0.4, 0.4), k = 1 - Math.exp(-dt * (own ? 14 : 10)); pos.x += dx; pos.z += dz; pos.x += (o.x - pos.x) * k; pos.z += (o.z - pos.z) * k; } g.ox = o.x; g.oz = o.z; pos.y = 0;
    let anim = "idle", cara = trae ? "happy" : "open", giro = Math.atan2(h.x, h.z), vel = 1, rx = 0; const camina = jugando && !parado && p.d >= 0 && !cae && !lanza, patea = p.pa && t - p.pa < PATEA ? (t - p.pa) / PATEA : null, rapido = Math.hypot(p.vx, p.vz), vuela = jugando && (jala || t < p.im) && !cae && !lanza;
    if (ganan >= 0) { const w = g.e === ganan; anim = w ? "cheer" : "stand"; cara = w ? "happy" : "cry"; giro = mix(giro, 0, 1); if (w) pos.y = calm ? 0 : Math.abs(Math.sin(ms / 170 + i)) * 0.22; }
    else if (gol && t - gol.t > 350) { const w = g.e === gol.e; if (w && !camina) { anim = "cheer"; pos.y = calm ? 0 : Math.abs(Math.sin(ms / 150 + i * 1.7)) * 0.26; giro = view?.yaw ?? guino; } else if (!w && !camina) anim = i % 2 ? "sit" : "stand"; else anim = "run"; cara = w ? "happy" : "cry"; }
    else if (cae) { const e = clamp((t - cae.a) / (cae.u - cae.a)); anim = e < 0.42 ? "panic" : "sit"; cara = "stars"; rx = e < 0.42 ? suave(e / 0.42) * TAU : 0; pos.y = Math.sin(PI * clamp(e / 0.42)) * 0.5; giro = g.giro; if (e > 0.42 && mareos < 16) for (let q = 0; q < 2; q++) estrella(mareos++, pos, ms / 240 + q * PI); }
    else if (lanza) { const e = t - lanza.a, va = e < R.BARRE; giro = Math.atan2(lanza.dx, lanza.dz); anim = "stand"; cara = va ? "cat" : "ouch"; rx = va ? -1.08 : -1.08 * (1 - suave((e - R.BARRE - 120) / (R.FALLA - 140))); pos.y = va ? 0.1 : 0.1 * clamp(1 - (e - R.BARRE) / R.FALLA); if (va && ms > g.puff) { g.puff = ms + 45; mundo.humo(V(pos.x, 0.05, pos.z), 1, { size: 0.45, spread: 0.6, vida: 0.36, alpha: 0.85 }); } }
    else if (jala && !trae) { const e = clamp((t - jala.a) / R.BURLA); /* el pique: se avienta corriendo, con los brazos atrás y su estela */ anim = "run"; vel = 2.1; cara = "cat"; giro = Math.atan2(jala.dx, jala.dz); rx = 0.72 * Math.sin(PI * Math.min(1, 0.25 + e * 0.75)); pos.y = calm ? 0 : Math.sin(PI * e) * 0.2;
      if (ms > g.puff) { g.puff = ms + 24; for (const s of [-0.24, 0, 0.24]) mundo.dibujo("blanco", V(pos.x - jala.dx * 0.35 - jala.dz * s, 0.32 + (s ? 0 : 0.3), pos.z - jala.dz * 0.35 + jala.dx * s), { de: 0.42, a: 0.1, vida: 0.5, alpha: 0.9, orden: 5 }); mundo.humo(V(pos.x - jala.dx * 0.3, 0.05, pos.z - jala.dz * 0.3), 1, { size: 0.42, spread: 0.5, vida: 0.34, alpha: 0.8 }); } }
    else if (camina) { anim = "run"; vel = clamp(rapido / 4.4, 0.5, 1.7); rx = vuela ? 0.24 : 0.1; if (ms > g.puff) { g.puff = ms + (vuela ? 60 : 210); mundo.humo(V(pos.x - h.x * 0.25, 0.05, pos.z - h.z * 0.25), 1, { size: 0.26, up: 0.4, spread: 0.3, vida: 0.3, cerca: 0.06, alpha: 0.7 }); } } else if (u !== null && u < E.arbitro) anim = i % 3 ? "cheer" : "wave";
    if (jala && trae && !calm) giro += suave((t - jala.a) / R.BURLA) * TAU; /* la ruleta */ g.giro = jala && trae ? giro : corre(g.giro, giro, Math.min(1, dt * (lanza ? 40 : 20))); g.rx = cae || lanza || (jala && !trae) ? rx : mix(g.rx ?? 0, rx, Math.min(1, dt * 20)); g.root.rotation.set(g.rx, g.giro, 0, "YXZ"); g.anima(anim); g.cara(cara); g.update(dt * vel);
    if (jala && !trae) { turn(g, "upperL", X, 1.15); turn(g, "upperR", X, 1.15); turn(g, "spine", X, 0.12); } if (lanza) { turn(g, "thighR", X, -0.5); turn(g, "thighL", X, 0.35); turn(g, "upperL", Z, 0.7); turn(g, "upperR", Z, -0.7); } if (patea !== null) { const q = Math.sin(PI * Math.min(1, patea * 1.25)); turn(g, "thighR", X, -1.35 * q); turn(g, "spine", X, -0.18 * q); turn(g, "upperL", X, -0.6 * q); }
    g.sombra.visible = g.fondo.visible = g.aro.visible = true; g.sombra.position.set(pos.x, 0.012, pos.z); g.sombra.scale.setScalar(0.55 * (1 - clamp(pos.y) * 0.4)); for (const q of [g.fondo, g.aro]) { q.position.x = pos.x; q.position.z = pos.z; } g.aro.scale.setScalar(trae && !gol ? 1.2 + Math.sin(ms / 120) * 0.05 : 1); g.fondo.material.opacity = trae && !gol ? 0.8 : 0.42; if (g.pide > performance.now() && !esMuestra) globo(`p${i}`, T("¡Aquí!", "Here!"), pos.clone().setY(1.75));
  });
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false; porteros(v, t, ms, dt, esMuestra, gol, ganan);
}
/** Los dos Koby: se mueven en su raya, se lanzan y, en un gol de oro muy largo, se van corriendo a la banca. */
function porteros(v, t, ms, dt, esMuestra, gol, ganan) {
  kobys.forEach((g, e) => {
    const k = v.por[e], s = R.lado(e), pos = g.root.position, xk = R.xKoby(v, e), seva = v.phase === "play" && R.sinKoby(v, t), toma = u !== null && u >= E.arbitro + 1800 && u < E.equipos; g.root.visible = g.sombra.visible = !(u !== null && u >= E.equipos && u < E.muestra) && !(u !== null && u >= E.arbitro && u < E.arbitro + 1800); let anim = "idle", cara = "open", giro = s > 0 ? PI / 2 : -PI / 2, x = xk, z = k.z, rz = 0, y = 0;
    if (toma) { x = -s * -1.05 * (e ? 1 : 1); x = e ? 0.95 : -0.95; z = 0; giro = 0; anim = e ? "wave" : "cheer"; cara = "happy"; pos.set(x, 0, z); }
    else if (seva) { x = xk - s * 0.2; z = (e ? 1 : -1) * (v.W + 1); const d = Math.hypot(x - pos.x, z - pos.z); anim = d > 0.3 ? "run" : "cheer"; cara = "happy"; if (d > 0.3) giro = Math.atan2(x - pos.x, z - pos.z); const q = Math.min(1, (dt * 5) / (d || 1)); x = pos.x + (x - pos.x) * q; z = pos.z + (z - pos.z) * q; pos.set(x, 0, z); }
    else { const vuela = Math.abs(k.va) > R.NIVEL[v.level].por[0] * 1.5 + 0.05, tiene = v.bola.por === e, dir = Math.sign(k.va) * (s > 0 ? 1 : -1); g.salta = mix(g.salta, vuela ? 1 : 0, Math.min(1, dt * 16)); rz = -dir * 0.85 * g.salta; y = 0.22 * g.salta; if (tiene) { anim = "stand"; cara = "happy"; } else if (Math.abs(k.va) > 0.3) anim = "run"; if (gol && ganan < 0) { const suyo = gol.e !== e; anim = suyo ? "sit" : "cheer"; cara = suyo ? "cry" : "happy"; } if (ganan >= 0) { anim = "cheer"; cara = "happy"; } const q = 1 - Math.exp(-dt * 18); pos.x += (x - pos.x) * q; pos.z += (z - pos.z) * q; if (Math.hypot(x - pos.x, z - pos.z) > 3) pos.set(x, 0, z); }
    g.giro = corre(g.giro, giro, Math.min(1, dt * 14)); pos.y = y; g.root.rotation.set(0, g.giro, 0, "YXZ"); g.root.rotateZ(rz); g.anima(anim); g.cara(cara); g.update(dt); const atrapa = t - g.sale < 260 || v.bola.por === e; if (!toma && !seva && !gol && ganan < 0) { turn(g, "upperL", X, atrapa ? -1.25 : -0.45); turn(g, "upperR", X, atrapa ? -1.25 : -0.45); if (!atrapa) { turn(g, "upperL", Z, 0.55 + g.salta * 0.6); turn(g, "upperR", Z, -0.55 - g.salta * 0.6); } }
    g.sombra.position.set(pos.x, 0.012, pos.z); if (seva && al(`seva${e}`, 1, 0, 9e9)) globo.koby = { e, text: T("¡Yo ya me voy!", "I'm out of here!"), hasta: performance.now() + 1900 };
  });
  if (globo.koby && performance.now() < globo.koby.hasta && u === null && !ended) globo("k", globo.koby.text, kobys[globo.koby.e].root.position.clone().add(V(-R.lado(globo.koby.e) * 1.5, 1.3))); void esMuestra;
}
function silbante(v, t, ms, dt) {
  const g = arbitro; let anim = "idle", cara = "open", giro = Math.atan2(B.x - mundo.torre.x, B.z - mundo.torre.z), brazo = 0; const boca = g.root.position.clone().setY(g.root.position.y + 1.85);
  if (u !== null && u >= E.arbitro && u < E.equipos) { giro = 0; const m = u - E.arbitro; cara = "happy"; brazo = m > 380 && m < 900 ? 1 : 0; if (m < 1750) globo("a", m < 950 ? "¡Fiiiiu!" : T("¡Sin trampas, piratas!", "No cheating, pirates!"), boca, "grande"); } else if (v?.gol && t - v.gol.t < 2400) { anim = "cheer"; cara = "happy"; brazo = 1; } else if (v?.phase === "play" && R.quieta(v, t)) brazo = 1; else if (v?.phase === "fin" || ended) { anim = "cheer"; cara = "happy"; }
  if (ms < dijo.hasta && u === null && !ended && !paused()) globo("a", dijo.text, boca); g.giroA = corre(g.giroA ?? 0, clamp(giro, -1.1, 1.1), Math.min(1, dt * 6)); g.root.rotation.y = g.giroA; g.anima(anim); g.cara(cara); g.update(dt); if (brazo) { turn(g, "upperR", X, -1.9 * brazo); turn(g, "upperL", X, -1.1); turn(g, "foreL", X, -0.9); }
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V();
/** De la cancha a la pantalla: `a` = a la derecha, `b` = hacia abajo. Y al revés, `enMundo`. */
const enPantalla = (x, z, g) => ({ a: x * Math.cos(g) - z * Math.sin(g), b: x * Math.sin(g) + z * Math.cos(g) });
function toma(v, t, libre) {
  if (ended) { const n = guys.length / 2, w = Math.max(5.6, n * 1.3 + 3.4); return { x: 0, y: 1.45, z: 0.6, w, h: 5, tilt: 0.16, dist: mundo.W + 0.9, e: 9, yaw: 0 }; }
  const g = guino, { L, W } = mundo, ang = ancha(), A = (ang ? L : W) + (ang ? 1.15 : 0.75), Bz = (ang ? W : L) + (ang ? 0.7 : 1.1), tilt = ang ? 0.96 : 0.88, S = Math.sin(tilt), toda = { x: 0, y: 0, z: 0, w: A * 2, h: Bz * 2 * S + 1.2, tilt, dist: 38 * Math.max(1, L / 10.6) /* más lejos mientras más grande: si no, la portería de este lado se sale */, e: 6, yaw: g }; if (!v) return toda;
  if (v.phase === "fin" || v.fin) { const l = guys.filter((q) => q.e === v.gana), x = l.reduce((s, q) => s + q.root.position.x, 0) / l.length, z = l.reduce((s, q) => s + q.root.position.z, 0) / l.length; return { x, y: 0.6, z, w: ang ? 11 : 7, h: 6.4, tilt: 0.72, dist: 26, e: 2.4, yaw: g }; }
  if (v.gol && seguro(v, t, { t: v.gol.t, key: `gol${v.gol.m}` }) && t - v.gol.t < R.GOL - 900) { const o = v.gol.i >= 0 ? guys[v.gol.i].root.position : B, e = t - v.gol.t, yaw = !ang && enPantalla(B.x, B.z, g).b > 0 ? g + PI : g; /* parada y con la portería de este lado: se ve desde la cancha, no a través de la grada */ return e < 620 ? { x: B.x * 0.86, y: 0.5, z: B.z * 0.7, w: ang ? 9 : 6.4, h: 5.6, tilt: 0.78, dist: 26, e: 6, yaw } : { x: o.x, y: 1.15, z: o.z, w: ang ? 7.4 : 5.2, h: 4.6, tilt: 0.55, dist: 22, e: 4, yaw }; }
  // Dueño 2027-01-01: quien mira (y OBS) ve de cerca la pelota y a quien la trae, nunca toda la cancha; quien juega se ve a sí, y si la pelota le queda fuera sale el globo (`globito`).
  const yo = me() >= 0 && v.players[me()] ? guys[me()].root.position : null, px = Math.min(libre.w / toda.w, libre.h / toda.h), z = Math.min(1, px / (yo ? 46 : Math.max(46, Math.min(libre.w, libre.h) / 9.5))); if (z > 0.97) return toda;
  const w = toda.w * z, h = toda.h * z, r = Math.max(w / libre.w, h / libre.h), va = (r * libre.w) / 2, vb = (r * libre.h) / 2 / S, o = enPantalla(B.x, B.z, g); let a = o.a, b = o.b;
  if (yo) { const m = enPantalla(yo.x, yo.z, g); a = m.a + clamp((o.a - m.a) * 0.5, -va * 0.5, va * 0.5); b = m.b + clamp((o.b - m.b) * 0.5, -vb * 0.42, vb * 0.42); } else if (v.bola.who >= 0) { const q = enPantalla(R.lado(v.players[v.bola.who].e) * 1.2, 0, g); a += q.a; b += q.b; } // un poco hacia donde va
  const q = enMundo(clamp(a, -Math.max(0, A - va), Math.max(0, A - va)), clamp(b, -Math.max(0, Bz - vb), Math.max(0, Bz - vb) + (yo && !ang && tactil ? 3.6 : 0))); /* parado, abajo hay lugar de más para que la palanca no te tape */ return { x: q.x, y: 0, z: q.z, w, h, tilt, dist: 34, e: yo ? 5 : 4, yaw: g };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano_() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, wide = innerWidth > innerHeight, { L, W } = mundo;
  if (u < E.arbitro) { const q = calm ? 0.7 : paso(u, 0, E.arbitro); return { x: 0, y: 1.6 - q * 0.6, z: 0, w: (wide ? 2 * L + 9 : 2 * W + 9) - q * 5, h: 14 - q * 3, tilt: 0.3 + q * 0.18, yaw: calm ? 0 : 0.75 - q * 0.75, dist: 46 * Math.max(1, L / 10.6), ...libre }; }
  if (u < E.arbitro + 1800) { const q = calm ? 0.6 : paso(u, E.arbitro, E.arbitro + 1800), p = mundo.torre; return { x: p.x, y: p.y + 0.95, z: p.z, w: 4.2 - q * 0.6, h: 3.9 - q * 0.6, tilt: 0.06, yaw: calm ? 0 : -0.3 + q * 0.3, dist: 12, ...libre }; }
  if (u < E.equipos) { const q = calm ? 0.6 : paso(u, E.arbitro + 1800, E.equipos); return { x: 0, y: 0.8, z: 0, w: 4.8 - q * 0.6, h: 3.4 - q * 0.4, tilt: 0.1, yaw: calm ? 0 : 0.28 - q * 0.28, dist: W + 0.9, ...libre }; }
  if (u < E.muestra) { const e = u >= E.equipos + 1500 ? 1 : 0, q = calm ? 0.6 : paso(u, E.equipos + e * 1500, E.equipos + 1500 + e * 1500), n = guys.length / 2; return { x: (e ? 1 : -1) * 2.9, y: 0.72, z: 0, w: Math.max(3.6, n * (wide ? 1.35 : 1.12) + 1.5) - q * 0.25, h: 3.2, tilt: 0.12, yaw: calm ? 0 : (e ? 0.2 : -0.2) * (1 - q), dist: W + 0.9, ...libre }; }
  const o = B.m < -1 ? { x: 0, z: 0 } : B, g = guino, q = enMundo(...(() => { const s = enPantalla(o.x * 0.9, o.z * 0.6, g); return [s.a, s.b]; })()); return { x: q.x, y: 0.2, z: q.z, w: wide ? 11 : 7, h: wide ? 6.4 : 7.4, tilt: 0.84, yaw: g, dist: 28, suave: 7 };
}
const raiz = document.documentElement.style; let topes = 0; const pone = (y) => { if (y === topes) return; topes = y; raiz.setProperty("--marca-b", `${y}px`); };
function frameCamera(dt, v, t) {
  guino = giroDe(miEquipo()); const Wp = innerWidth, H = innerHeight, wide = Wp >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")), dice = H < 480 && u === null && !esp && shown($("say")); if (marca) pone(Math.round(marca.bottom)); const bajo = !$("pad").hidden && !wide;
  const free = { top: ended ? 20 : esp ? (wide ? 8 : esp.bottom + 6) : marca ? Math.max(marca.bottom, dice ? dice.bottom : 0) + 4 : 60, bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : bajo ? 96 : wide ? 4 : 10, left: 4, right: wide && pnl ? Wp - pnl.left + 14 : wide && tactil && !$("pad").hidden && u === null ? Math.min(190, Wp * 0.17) : 4 }, libre = { w: Wp - free.left - free.right, h: H - free.top - free.bottom };
  const goal = { yaw: 0, ...free, ...toma(v, t, libre) }, p = plano_(), e = p?.suave ?? goal.e; delete goal.e; const quiere = p ? { ...goal, ...p } : goal; delete quiere.suave; if (!view || (p && !p.suave)) view = { ...quiere }; else { const q = 1 - Math.exp(-(calm ? Math.max(14, e) : e) * dt); for (const key in quiere) view[key] = view[key] == null || key === "yaw" ? quiere[key] : view[key] + (quiere[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 2.8); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.13, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, Wp, H); pintaGlobos();
}
/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const letreros = () => ["marca", "espera", "say", "mute"].map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width), pt = V();
function etiquetas(v, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && !(u >= E.equipos && u < E.muestra), tope = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = []; $("tags").style.setProperty("opacity", u !== null && !cine ? "1" : "", "important");
  tags.forEach((g, i) => {
    const w = guys[i]; g.hidden = cine || !w.root.visible; g.classList.toggle("rec", i === paraQuien); if (g.hidden) return; const o = w.root.position, a0 = g.offsetWidth, h = g.offsetHeight; if (ended && w.podio) { const [x, y] = project(pt.set(o.x, o.y - 0.08, o.z + 0.72)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1], w: a0, h, podio: true, orden: 0 }); return; }
    const [x, y] = project(pt.set(o.x, u !== null ? -0.02 : 1.42, o.z + (u !== null ? 0.5 : 0))), yy = u !== null ? y : y - h; if (x < -a0 / 2 || x > W + a0 / 2 || yy < -h - 6 || y > H + 20) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a0 / 2 + 4, W - a0 / 2 - 4), y: yy, w: a0, h, orden: i === me() ? 0 : v?.bola?.who === i ? 1 : 2 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => { const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 3 && q.y < o.y + o.h + 2 && o.y < q.y + q.h + 2); if (!q.podio) { const m = tope(q.x, q.w); if (q.y < m) q.y = m; for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y - q.h - 3 < m ? o.y + o.h + 3 : o.y - q.h - 3; } } puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`); });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; }, mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; let relojes = 0, musica = "";
/** El marcador: los goles de cada equipo y el reloj. Al terminar es EXACTAMENTE el resultado. */
function marcador(v, t) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!on) return; const g = goles(v, t); [0, 1].forEach((e) => { const n = $("marca").querySelector(`.e${e} span`); if (n.textContent !== String(g[e])) { const sube = Number(n.textContent) < g[e]; n.textContent = g[e]; n.className = ""; void n.offsetWidth; n.className = sube ? "sube" : ""; } $("marca").querySelector(`.e${e}`).classList.toggle("mio", me() >= 0 && de[me()] === e); });
  const r = $("reloj"), left = v.gol && !v.oro ? Math.ceil((v.reloj - v.saca - R.SAQUE) / 1000) : Math.max(0, Math.ceil((v.reloj - Math.max(t, v.arranca)) / 1000)); pon(r, v.oro ? T("Gol de oro", "Golden goal") : mmss(clamp(left, 0, v.dura))); r.classList.toggle("oro", Boolean(v.oro)); r.classList.toggle("ya", !v.oro && left <= 10); return left;
}
function script(v, t) {
  const left = marcador(v, t); if (!v || ended || ensayo) return; if (paused()) return say(T("Pausa", "Paused"), ""); const own = v.players[propio()], e = t - v.at;
  if (v.phase === "intro") { const m = u - E.muestra, f = muestra.fase; if (m < 0) return say(""); if (m > MFIN) return say(T("Gana quien meta más goles", "Most goals wins"), T(`${mmss(v.dura)} minutos · empate = gol de oro`, `${mmss(v.dura)} minutes · tie = golden goal`)); return say(...MUESTRA(f)); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), ""); }
    if (al("ya", e, 0, 1200)) { big(T("¡A jugar!", "Kick off!"), 1); audio.efecto("silbato"); } const modo = v.oro || left <= 20 ? "casi" : "juego"; if (musica !== modo) audio.ponte((musica = modo)); if (!v.oro && !v.gol && left <= 10 && left > 0 && left !== relojes) { relojes = left; audio.efecto("tic", left <= 3 ? 2 : 1); } if (left > 10) relojes = 0; if (!v.oro && left === 30 && al("treinta", 1, 0, 9e9)) { dice(T("¡Treinta segundos!", "Thirty seconds!"), 1800); audio.efecto("silbato", 0.5); }
    if (!v.gol) mundo.animo(v.bola.x < -v.L * 0.4 ? 0.5 : 0.18, v.bola.x > v.L * 0.4 ? 0.5 : 0.18);
    if (v.gol) { if (!seguro(v, t, { t: v.gol.t, key: `gol${v.gol.m}` })) return; const g = v.gol; return say(g.i < 0 ? T("¡Gol!", "Goal!") : g.propia ? T(`Autogol de ${suNombre(g.i)}`, `Own goal by ${suNombre(g.i)}`) : g.i === propio() ? T("¡Metiste gol!", "You scored!") : T(`Gol de ${suNombre(g.i)}`, `${suNombre(g.i)} scores`), g.asi >= 0 ? T(`Pase de ${g.asi === propio() ? "tuyo" : suNombre(g.asi)}`.replace("Pase de tuyo", "Con tu pase"), g.asi === propio() ? "Your assist" : `Assist: ${suNombre(g.asi)}`) : ""); }
    if (own && t - v.at < 9000) { const mio = R.lleva(v, propio()); return say(T(`Vas con los ${EQUIPO[own.e]}`, `You're with ${EQUIPO[own.e]}`), mio && t - v.at < 4500 ? T("Pase · Tiro · Burlar: todo de un toque", "Pass · Shoot · Trick: one tap each") : T(ancha() ? "Metes gol a la derecha" : "Metes gol arriba", ancha() ? "Score to the right" : "Score at the top")); } if (v.oro && t - v.oro < 5000) return say(T("¡El que meta gol, gana!", "Next goal wins!"), ""); return say("");
  }
  if (v.phase === "fin") { const w = v.gana; if (al("fin", e, 0)) { musica = ""; audio.ponte("nada"); audio.efecto("silbato3"); audio.efecto("fin"); mundo.animo(w ? 0.05 : 1, w ? 1 : 0.05); big(own ? (own.e === w ? T("¡Ganaron!", "You won!") : T("¡Se acabó!", "Full time!")) : T("¡Se acabó!", "Full time!"), 2.2, `gol e${w}`); for (let k = 0; k < 5; k++) setTimeout(() => { const l = guys.filter((g) => g.e === w), p = l[k % l.length].root.position; mundo.papeles(p.clone().setY(1.8), 16, FIESTA[w]); }, k * 380); } return say(T(`Ganan los ${EQUIPO[w]}`, `${EQUIPO[w]} win`), `${v.goles[0]} – ${v.goles[1]}`); }
}
let paraQuien = -1; const sinGuia = () => { paraQuien = -1; meta.visible = diana.visible = false; for (const p of puntos) p.visible = false; };
const DICE = { 1: [["Tiro", "Shoot"], ["Quitar", "Steal"]], 2: [["Pase", "Pass"], ["Pídela", "Call"]], 3: [["Burlar", "Trick"], ["Pique", "Dash"]] };
/** Tu círculo, a quién se la pasarías, a dónde iría el tiro y los tres botones. */
function guia(v, t, ms) {
  const i = me(), p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !v.fin && !ended && !paused() && u === null, pos = guys[i]?.root.position, mia = va && R.lleva(v, i) && !v.gol, viene = va && !v.gol && R.leViene(v, i), con = Boolean(mia || viene); mio.visible = Boolean(va); if (va) { mio.position.set(pos.x, 0.034, pos.z); mio.scale.setScalar(mia ? 1.12 : 1); }
  paraQuien = mia && v.k > 1 ? R.receptor(v, i, t) : -1; const a = guys[paraQuien]?.root.position; meta.visible = Boolean(a); if (a) { meta.position.set(a.x, 0.036, a.z); meta.scale.setScalar(1 + Math.sin(ms / 110) * 0.07); }
  const l = a ? Math.hypot(a.x - B.x, a.z - B.z) : 0; puntos.forEach((q, k) => { const e = (k + ((ms / 260) % 1)) * 0.62 + 0.45; q.visible = Boolean(a) && e < l - 0.7; if (q.visible) q.position.set(B.x + ((a.x - B.x) / l) * e, 0.034, B.z + ((a.z - B.z) / l) * e); });
  const s = va ? R.lado(p.e) : 1; diana.visible = Boolean(mia) && s * v.bola.x > v.L * 0.05; if (diana.visible) { diana.position.set(s * (v.L + 0.02), 0.42, mix(diana.position.z, R.blanco(v, i), 0.35)); diana.quaternion.copy(camera.quaternion); diana.scale.setScalar(1 + Math.sin(ms / 120) * 0.08); }
  if (v?.phase === "play" && !ensayo && t - v.at > 14000) $("teclas").hidden = true; const w = v?.bola.who ?? -1, listo = va && !v.gol && !R.tirado(p, t) && !(p.l && t < p.l.u + R.FALLA), pica = va ? clamp((p.rg + R.DESCANSA - t) / R.DESCANSA) : 0, barre = va ? clamp((p.g + R.ENFRIA - t) / R.ENFRIA) : 0; $("b2").hidden = v?.k === 1;
  for (const g of [1, 2, 3]) { const b = $(`b${g}`), d = T(...DICE[g][g === 3 ? (mia ? 0 : 1) : con ? 0 : 1]); if (b.dataset.d !== d) { b.dataset.d = d; b.classList.toggle("con", g === 3 ? Boolean(mia) : con); pon(b.querySelector("b"), d); b.setAttribute("aria-label", d); } const k = g === 3 ? pica : g === 1 && !con ? barre : 0; b.style.setProperty("--k", k); b.classList.toggle("no", !va || (!listo && !con) || k > 0); }
  const cerca = (e) => v.players.some((q) => q.e !== p.e && R.barriendo(q, t) && R.lejos(q, p) < e); $("b1").classList.toggle("ya", Boolean(va) && (mia ? s * (s * v.L - v.bola.x) < 3.6 && s * v.bola.x > 0 : viene || (listo && !barre && w >= 0 && v.players[w].e !== p.e && !R.burlando(v.players[w], t) && R.lejos(p, v.bola) < R.LARGO + 0.3 && t >= v.players[w].cuida))); $("b3").classList.toggle("ya", Boolean(mia) && !pica && (cerca(3) || v.players.some((q) => q.e !== p.e && !R.tirado(q, t) && R.lejos(q, p) < 1.7)));
}
/** La pelota quedó fuera de tu pantalla: un globo en la orilla dice de qué lado está, con el color del equipo que la trae. */
function globito(v) {
  const e = $("pelota"), W = innerWidth, H = innerHeight, yo = guys[me()]?.root.position, va = Boolean(v && yo) && v.phase === "play" && !v.fin && !v.gol && u === null && !ended && !paused(); let fuera = false;
  if (va) { const [x, y] = project(pt.set(B.x, 0.25, B.z)), M = $("marca"), alto = M.hidden ? 8 : M.getBoundingClientRect().bottom, bajo = $("say").hidden ? alto : Math.max(alto, $("say").getBoundingClientRect().bottom); fuera = x < 6 || x > W - 6 || y < (M.hidden ? 6 : alto - 12) || y > H - 6; if (fuera) {
    const [cx, cy] = project(pt.set(yo.x, 0.5, yo.z)), m = 50, x0 = m, x1 = W - m, y0 = bajo + m, y1 = H - m, dx = x - cx, dy = y - cy, k = Math.min(1, dx > 0 ? (x1 - cx) / dx : dx < 0 ? (x0 - cx) / dx : 9, dy > 0 ? (y1 - cy) / dy : dy < 0 ? (y0 - cy) / dy : 9); let X = clamp(cx + dx * Math.max(0, k), x0, x1), Y = clamp(cy + dy * Math.max(0, k), y0, y1);
    for (const id of ["pad", "palanca"]) { const c = $(id); if (c.hidden) continue; const o = c.getBoundingClientRect(); if (o.width && X > o.left - m && X < o.right + m && Y > o.top - m) Y = Math.max(y0, o.top - m); } // nunca encima de los controles
    e.style.setProperty("--at", `translate(${X}px,${Y}px) translate(-50%,-50%)`); e.style.setProperty("--g", `${Math.atan2(y - Y, x - X)}rad`); const w = v.bola.who >= 0 ? v.players[v.bola.who].e : v.bola.por; e.style.setProperty("--c", w >= 0 ? COLOR[w] : "#fff"); } }
  e.hidden = !fuera;
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = false; while (ensayo && (w = R.wakeAt(ensayo)) !== null && w <= t) { R.advance(ensayo, t); ensayo.toque = t; hubo = true; if (ensayo.phase !== "play") { practica(); break; } } if (hubo && ensayo) deLaSala(copia(R.view(ensayo))); }
  const t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null, [w, h] = mv ? [mv, m] : [v, t], d = room.pausedAt ? 0 : dt; script(v, t);
  if (v && !ended) { if (!paused()) novedades(w, h, mv ? "m" : ensayo ? "e" : ""); basura(w, h, ms); balon(w, h, ms, d); gente(w, h, ms, d, Boolean(mv)); } else if (ended) { for (const g of [...guys, ...kobys]) g.update(dt); for (const g of guys) if (g.podio && g.e === room.view.gana) { g.root.position.y = 1.52 + (calm ? 0 : Math.abs(Math.sin(ms / 190 + g.i)) * 0.16); if (g.i === campeon) { turn(g, "upperL", Z, 0.5); turn(g, "upperR", Z, -0.5); copa.visible = true; copa.position.set(g.podio.x, g.root.position.y + 1.42, 0.05); copa.rotation.y = Math.sin(ms / 700) * 0.5; } } if (!calm && Math.random() < dt * 5) brillos(copa.position.clone().add(V(0, 0.5, 0.2)), 1, ["#fff3c4", "#ffc53a"], { up: 1.2, spread: 1.4, size: 0.3, life: 0.7 }); }
  else { guys.forEach((g, i) => { const l = guys.filter((q) => q.e === g.e); g.root.position.set((g.e ? 1 : -1) * mundo.L * 0.42, 0, (l.indexOf(g) - (l.length - 1) / 2) * 1.7); g.root.rotation.set(0, giroDe(0), 0); g.root.visible = !room.seats[i] || room.seats[i].here; g.anima("idle"); g.update(dt); vacia(g); if (!g.root.visible) return; g.sombra.visible = g.aro.visible = g.fondo.visible = true; for (const o of [g.sombra, g.aro, g.fondo]) { o.position.x = g.root.position.x; o.position.z = g.root.position.z; } }); kobys.forEach((g, e) => { g.root.position.set(-R.lado(e) * (mundo.L - R.LINEA), 0, 0); g.root.rotation.y = e ? -PI / 2 : PI / 2; g.anima("idle"); g.update(dt); g.sombra.position.set(g.root.position.x, 0.012, 0); }); mundo.balon.position.set(0, mundo.RB, 0); }
  silbante(v, t, ms, dt * (room.pausedAt ? 0.3 : 1)); frameCamera(dt, v, t); guia(v, t, ms); globito(v); mundo.mueve(paused() ? 0 : dt, ms); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() {
  mundo.llena(); estrella(0, V(0, 1, 0), 0); for (const g of guys) { g.root.visible = true; for (const o of [g.sombra, g.fondo, g.aro]) o.visible = true; } for (const o of [...puntos, meta, diana]) o.visible = true; mio.visible = aroB.visible = copa.visible = sombraB.visible = true; await stage.calienta(crew, [arbitro, ...kobys, ...guys], mundo.DIBUJOS); mundo.limpia(); ESTRELLAS[0].visible = false; for (const g of guys) vacia(g); sinGuia(); mio.visible = aroB.visible = copa.visible = sombraB.visible = false; view = null;
}
/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, dura = Number(HASH.get("dura")) || R.DURA, lag = Number(HASH.get("lag")) || 0, publico = HASH.has("publico") ? HASH.get("publico") !== "0" : null, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(",").slice(0, R.MAX), lugares = names.map((_, i) => i), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [40, 10], prizes: [] }, seats: names.map((n, i) => ({ name: n.split("*")[0], traje: n.split("*")[1] ?? null, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.forEach((s, i) => (s.here = i === own || (names.length > 2 && i < names.length - 1))); sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, dura, publico, lugares }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
  const solos = crearBots(names.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} }; globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => { if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (any) send(); solos(s, t, entraJ); }, 16); estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); await Promise.race([Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), new Promise((f) => setTimeout(f, 4000))]).catch(() => {}); progress(75);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([arbitro, ...kobys, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, hora: () => now(), get guys() { return guys; }, get kobys() { return kobys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, get bola() { return B; }, set ritmo(k) { hora(); ritmo = k; } };
