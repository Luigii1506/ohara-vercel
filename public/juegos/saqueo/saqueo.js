// «Davy Back: ¡al saqueo!»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en saqueo-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&lag=160][&bucle=1][&ya=1][&a=@uno,@dos]   en este aparato, sin guardar nada, contra los que juegan solos
// Palanca (o WASD / flechas) y un solo botón: Golpear (Espacio). Agarrar, dejar y robar es solo.
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso todo se ve al instante y el marcador, que sale
// de ahí, siempre termina siendo el de la sala.
import * as THREE from "three";
import * as REGLAS from "./saqueo-reglas.js";
import * as audio from "./saqueo-audio.js";
import { crearBot } from "./saqueo-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearGuante, crearMundo, crearTesoro } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
const CONFETI = ["#ffc53a", "#e8507c", "#3f9be8", "#5cc46a", "#ffffff"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62, { hacia } = REGLAS, tesoroVivo = REGLAS.vivo;
let mundo, crew, foxy, guys = [], podio = [], mio, objetivo, shake = 0, isla = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a1 = V(), a2 = V();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], botes = [], fichas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `ensayo` = la práctica mientras esperas. */
let base = null, eco = null, mios = [], qn = 0, ensayo = null; const dichos = new Set();
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
function cuenta(t) {
  if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); return eco;
}
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };

const sombraG = new THREE.CircleGeometry(0.4, 28).rotateX(-PI / 2);
const resorteG = (() => { const p = []; for (let i = 0; i <= 90; i++) { const u = i / 90, a = u * TAU * 7; p.push(V(Math.cos(a) * 0.085, Math.sin(a) * 0.085, u)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 180, 0.024, 6); })();
function muneco(g, i) {
  g.root.scale.setScalar(SIZE); scene.add(g.root); g.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide)); const c = color(i);
  g.guante = crearGuante(mundo, c); g.root.add(g.guante); g.resorte = new THREE.Mesh(resorteG, new THREE.MeshBasicMaterial({ color: "#3a3040" })); g.resorte.visible = false; g.root.add(g.resorte);
  g.vale = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.ficha(1), depthTest: false })); g.vale.renderOrder = 7; g.vale.visible = false; g.root.add(g.vale);
  return Object.assign(g, { i, torre: new Map(), sueltos: [[], [], [], []], alto: 0, giro: 0, puff: 0, lenta: 0, cae: -9e9, lejos: true, visto: {}, fuera: false, vuelo: null });
}
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root); for (const id of ["tags", "botes", "marca"]) $(id).replaceChildren(); guys = []; tags = []; botes = []; fichas = []; ensayo = null; montones.length = 0; mundo.ponBarcos(room.seats.map((_, i) => color(i)));
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: TRAJES.saqueador.ropa }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const b = el("div", { className: "bote" }, el("em", { textContent: "0" }), nombre(own ? T("Tu barco", "Your ship") : s.name)); b.style.setProperty("--c", c); $("botes").append(b); botes.push(b);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
  if (me() >= 0) mio.material.color.set(color(me())).lerp(new THREE.Color("#ffffff"), 0.4);
}
/** La isla se arma con su tamaño (cada dificultad tiene el suyo) y con un barco por persona. Si Ohara la cambia mientras esperan, se quita la anterior. */
let armada = "", base0 = null;
function arma(level, n) {
  const r = REGLAS.NIVEL[level]?.r ?? 9.4, k = `${r}·${n}`; if (k === armada) return; if (armada) { for (const o of [...scene.children]) if (!base0.has(o) && !o.userData.fijo) scene.remove(o); seats.key = ""; ESTRELLAS.length = 0; } else base0 = new Set(scene.children); armada = k; isla = r; mundo = crearMundo(stage, r, n); foxy = crew.crear({ color: COLORES[0], ropa: TRAJES.foxy.ropa }); foxy.root.scale.setScalar(1.18); foxy.root.position.copy(mundo.foxy); foxy.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide)); scene.add(foxy.root);
  const anillo = (a, b, c, o = 0.95) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 44).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.visible = false; m.renderOrder = 2; scene.add(m); return m; }; mio = anillo(0.47, 0.55, "#ffffff"); objetivo = anillo(0.58, 0.71, "#ff3a2e");
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("medio", eco?.phase === "play" && !/^\d$/.test(text)); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 12) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techoAlto() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techoAlto = () => (innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine") ? 8 : $("marca").getBoundingClientRect().bottom);
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan a su barco a los pocos segundos, con su tesoro. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["unos segundos", "for a few seconds"], regreso: () => T("Regresas en unos segundos, con tu tesoro", "You're back in a few seconds, treasure and all"), suelta: (i) => vacia(guys[i]), esconde: (i) => { vacia(guys[i]); guys[i].fuera = true; if (i === me()) mio.visible = objetivo.visible = false; } });
const vacia = (g) => { g.guante.visible = g.resorte.visible = false; torre(g, null); };
/** ¿Hay alguien más tan cerca que a lo mejor lo agarró primero? Entonces se espera `SEGURO` ms a que la sala lo confirme: antes salía en tus manos y luego cambiaba. */
const SEGURO = 240, dudosa = (v, h, t) => { const o = h.h === "roba" ? mundo.barcos[h.j] : h; return v.players.some((q, i) => { if (i === h.i || !tesoroVivo(q)) return false; const p = REGLAS.donde(q, t, v.r); return Math.hypot(p.x - o.x, p.z - o.z) < 2.6; }); };
const PASO_TORRE = [0.17, 0.36, 0.76, 1.12], aqui = V();
/** Todo lo que trae, en una torre sobre la cabeza: lo pesado abajo. Lo nuevo llega volando desde donde estaba. */
function torre(g, p, v, t, ms, camina) {
  const lista = p?.trae ?? [], hay = new Set(); for (const q of lista) {
    const key = `${q.id}.${q.m}`; hay.add(key); if (g.torre.has(key)) continue; const h = vivo && v.hechos.find((e) => e.i === g.i && (e.key === `a${g.i}.${key}` || (e.h === "roba" && e.key === `r${g.i}.${q.id}.${q.m - 1}`))), nuevo = h && t - h.t < 600, b = nuevo && h.h === "roba" ? mundo.barcos[h.j].g.position : null;
    const o = g.sueltos[q.k].pop() ?? crearTesoro(mundo, q.k); if (!o.parent) g.root.add(o); o.visible = true; g.torre.set(key, { o, q, y: null, de: nuevo ? (b ? V(b.x, 1, b.z) : V(h.x, 0.07, h.z)) : null, desde: nuevo ? ms + (dudosa(v, h, t) ? Math.max(0, SEGURO - (t - h.t)) : 0) : -1e9 });
  }
  for (const [key, e] of g.torre) if (!hay.has(key)) { e.o.visible = false; g.sueltos[e.q.k].push(e.o); g.torre.delete(key); }
  g.vale.visible = false; g.alto = 0; if (!lista.length) return; const solo = lista.length === 1, talla = solo ? 1.35 : 1.12, alto = lista.reduce((n, q) => n + PASO_TORRE[q.k], 0) * talla, junto = Math.min(1, 4.8 / alto); let y = 2.28; g.root.updateWorldMatrix(false, false);
  lista.forEach((q, i) => {
    const e = g.torre.get(`${q.id}.${q.m}`), o = e.o, k = clamp((ms - e.desde) / 230), baila = camina ? 1 : 0.25, plana = q.k === 0 && !solo; e.y = e.y === null ? y : e.y + (y - e.y) * 0.25; const x = Math.sin(ms / 95 - i * 0.55) * 0.028 * i * baila, z = 0.02 + Math.cos(ms / 130 - i * 0.7) * 0.012 * i * baila, arriba = e.y + (camina ? Math.abs(Math.sin(ms / 95)) * 0.07 : 0);
    o.scale.setScalar(talla); o.rotation.set(plana ? PI / 2 : 0, solo && q.k < 2 ? ms / 500 : plana ? 0 : i * 0.5 * (q.k < 2 ? 1 : 0.25), camina ? Math.sin(ms / 95 - i * 0.3) * 0.06 : 0); o.position.set(x, arriba + (plana ? 0.06 : 0), z - (plana ? 0.38 * talla : 0));
    if (k < 1 && e.de) { const u = suave(k); aqui.copy(e.de); g.root.worldToLocal(aqui); aqui.lerp(o.position, u); aqui.y += Math.sin(PI * u) * 0.9; o.position.copy(aqui); o.scale.setScalar(mix(1.2 / SIZE, talla, u)); } y += PASO_TORRE[q.k] * talla * junto;
  });
  g.alto = (y + 0.2) * SIZE; const n = REGLAS.carga(p) * (REGLAS.doble(v, t) ? 2 : 1); g.vale.material.map = mundo.ficha(n); g.vale.visible = true; g.vale.scale.setScalar(0.62 / SIZE); g.vale.position.set(0, y + (solo ? 0.2 : 0.45), 0);
}
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Lleva tesoro a tu barco. Golpea a los demás para que suelten el suyo y párate en su barco para robarles. Practica mientras empieza.", "Carry treasure to your ship. Hit the others so they drop theirs, and stand on their ship to rob them. Practice while you wait.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} de tesoro`, `${p.score} treasure`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = rank[1]?.score === won.score;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: T("Con el mismo tesoro gana quien lo juntó primero", "Same treasure: whoever got there first wins") })] : []), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big", "mapa", "flecha", "reloj"]) $(id).hidden = true; $("panel").hidden = false; said = ""; mio.visible = objetivo.visible = false; entra.destello("#ffe9b0", 0.7); view = null; mundo.limpia(); for (const e of ESTRELLAS) e.visible = false;
  // Cada quien en su tambor de feria, por lugar: el primero baila sobre el más alto, entre cofres.
  rank.forEach((p, k) => { const g = guys[p.seat], h = [1.2, 0.76, 0.46, 0.24][k], x = [-0.4, -1.9, 1.1, 2.3][k], d = new THREE.Group(), c = color(p.seat); mundo.pon(d, new THREE.CylinderGeometry(0.62, 0.68, h, 32).translate(0, h / 2, 0), mundo.toon(c), 0.03); mundo.pon(d, new THREE.CylinderGeometry(0.69, 0.69, 0.09, 32).translate(0, h - 0.04, 0), mundo.toon("#ffcf3f"), 0.02); d.position.set(x, 0, 0.6); scene.add(d); podio.push(d); g.podio = V(x, h, 0.6); g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(SIZE); g.root.rotation.set(0, [0, 0.25, -0.25, -0.4][k], 0); vacia(g); g.anima(k ? (k === 3 ? "sit" : "wave") : "dance"); g.cara(k ? (k === 3 ? "cry" : "open") : "happy"); });
  [[2, -1.25, -0.5, 1.25, 0.4], [3, 0.35, -0.75, 1, -0.3], [2, 1.9, -0.55, 1.1, -0.5], [1, -2.75, 0.1, 1.2, 0], [0, -1.15, 1.5, 1, 0.4], [0, 0.4, 1.6, 1, -0.3], [1, 1.75, 1.35, 1, 0.4]].forEach(([k, x, z, s, a]) => { const o = crearTesoro(mundo, k); o.position.set(x, 0, z); o.scale.setScalar(s); o.rotation.y = a; scene.add(o); podio.push(o); });
  audio.ponte("calma"); audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => { brillos(V(-0.4, 2.6, 0.9), 24, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }); mundo.monedas(V(-0.4, 2.1, 0.9), 5); }, k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const otra = armada; arma(m.view?.level ?? m.level ?? 2, m.seats.length); seats(); if (vivo && otra !== armada) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = `${v.phase}·${v.extras}`; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; base = eco = null; dichos.clear(); suena.clear(); for (const g of guys) { g.lejos = true; g.visto = {}; g.root.visible = true; g.fuera = false; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; tags.forEach((t) => t.classList.remove("out")); for (const g of guys) if (v.phase !== "fin") g.lejos = true;
  if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); mundo.hora(0, true); } if (v.phase === "play") { suena.clear(); dichos.clear(); } if (v.phase === "empate") { mundo.limpia(); mundo.hora(1); }
  if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
let seguido = { c: "", t: 0, v: 0 };
/** Lo que acaba de pasar: se ve y se oye una vez. */
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio(), n = guys.length, bote = (i, y = 1.5) => { const b = mundo.barcos[i]; return b.g.position.clone().setY(y); };
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key) || ((h.h === "agarra" || h.h === "roba") && t - h.t < SEGURO && dudosa(v, h, t))) continue; dichos.add(key); if (!vivo || t - h.t > 1100) continue; const mia = h.i === yo || h.j === yo, k = mia || yo < 0 ? 1 : 0.35, at = h.x === undefined ? null : V(h.x, 0.8, h.z);
    if (h.h === "aire") audio.efecto("abanica", k * 0.8);
    if (h.h === "pega" || h.h === "bicho") {
      mundo.dibujo("pega", at, { de: 0.6, a: 2, vida: 0.26, detras: false }); mundo.humo(at.clone().setY(0.3), 4, { size: 0.6, spread: 1.6, vida: 0.45 }); audio.efecto("golpe", k); guys[h.j].cara("ouch", 0.9); brillos(at, 10, ["#ffffff", "#ffe04a"], { up: 3.5, spread: 3, size: 0.3, life: 0.5 });
      if (h.n) mundo.monedas(at.clone().setY(1.2), 4 + Math.min(12, h.n * 2)); if (h.j === yo) big(h.h === "bicho" ? T("¡Te atropelló!", "Run over!") : T(`¡${arroba(h.i)} te pegó!`, `${arroba(h.i)} hit you!`), 1.2, true); if (mia) { shake = Math.max(shake, h.j === yo ? 1 : 0.5); navigator.vibrate?.(h.j === yo ? [90, 40, 140] : 40); if (h.i === yo) pop(h.n ? T(`¡Soltó ${h.v}!`, `Dropped ${h.v}!`) : T("¡Zas!", "Pow!"), at.clone().setY(1.7), "yo"); }
    }
    if (h.h === "agarra") { audio.efecto(h.k >= 2 ? "agarracofre" : "agarra", k * (h.i === yo || yo < 0 ? 1 : 0.6)); brillos(at, h.k >= 2 ? 14 : 7, ["#ffd23a", "#ffffff"], { up: 3, spread: 1.6, size: 0.26, life: 0.5 }); if (h.i === yo) navigator.vibrate?.(16); }
    if (h.h === "deja") { const b = bote(h.i); mundo.monedas(b, Math.min(22, 5 + h.v), h.v > 5 ? 1.15 : 0.9); brillos(b, 12, ["#ffd23a", "#fff6c4", "#ffffff"], { up: 4, spread: 2.2, size: 0.3, life: 0.7 }); mundo.onda(V(mundo.barcos[h.i].x, 0, mundo.barcos[h.i].z), { y: 0.05, r: 2, color: color(h.i), vida: 0.5 }); pop(`+${h.v}`, bote(h.i, 2), h.i === yo ? (h.v > 5 ? "oro" : "yo") : "", h.i === yo ? null : color(h.i)); audio.efecto(h.v > 5 ? "dejamucho" : "deja", k * (h.i === yo || yo < 0 ? 1 : 0.6)); if (h.i === yo) navigator.vibrate?.([20, 30, 40]); }
    if (h.h === "alarma") { if (h.j === yo) { big(T("¡Te están robando!", "You're being robbed!"), 1.2, true); audio.efecto("alarma"); navigator.vibrate?.([60, 50, 60, 50, 60]); } else if (yo < 0) audio.efecto("alarma", 0.5); }
    if (h.h === "roba") { const b = bote(h.j, 2), c = `${h.i}·${h.j}`; seguido = { c, t: h.t, v: h.v + (seguido.c === c && h.t - seguido.t < 2600 ? seguido.v : 0) }; // robando varias de corrido, el letrero va sumando
      mundo.monedas(b, 6); pop(`−${h.v}`, b, h.j === yo ? "malo" : "robo"); audio.efecto(h.j === yo ? "roban" : h.i === yo || yo < 0 ? "robas" : "robajeno"); if (h.j === yo) { big(T(`¡${arroba(h.i)} te robó ${seguido.v}!`, `${arroba(h.i)} stole ${seguido.v}!`), 1.5, true); shake = Math.max(shake, 0.7); navigator.vibrate?.(200); } else if (h.i === yo) { big(T(`¡Le robaste ${seguido.v}!`, `You stole ${seguido.v}!`), 1.1); navigator.vibrate?.([20, 30, 60]); } }
    if (h.h === "noro") { audio.efecto("noro", k); if (h.j >= 0) { mundo.noro(V(h.x, 1, h.z), guys[h.j].root.position.clone().setY(0.8)); if (h.j === yo) { big(T("¡Cámara lenta!", "Slow motion!"), 1.3, true); navigator.vibrate?.(160); } else if (h.i === yo) pop(T(`¡${arroba(h.j)}, lento!`, `${arroba(h.j)} slowed!`), V(h.x, 1.8, h.z), "yo"); } }
    if (h.h === "rayo") { mundo.noro(mundo.foxy.clone().setY(3.4), V(h.x, 0.5, h.z)); mundo.onda(V(h.x, 0, h.z), { y: 0.05, r: REGLAS.RAYO, color: "#ff7cc8", vida: 0.5 }); audio.efecto("rayo", yo < 0 ? 0.8 : clamp(1.3 - Math.hypot(guys[yo].root.position.x - h.x, guys[yo].root.position.z - h.z) / 9, 0.3)); }
    if (h.h === "vuelve") { guys[h.i].cae = performance.now(); audio.efecto("regresa"); }
  }
  for (const b of v.rayos) if (al(`${muestra}y${b.id}`, t - b.a)) audio.efecto("apunta", 0.8); for (const b of v.bichos) { if (al(`${muestra}z${b.id}`, t - b.at)) { audio.efecto("galope"); if (b.k === 1) audio.efecto("relincha", 0.7); } } void n;
}

// ---------- Mover y golpear ----------
let rumboD = -1, pegaYa = 0, mandado = 0;
function manda(t, g) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g: 1 } : {}) }; mandado = performance.now(); if (ensayo) { R.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(R.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: manda lo que cambió. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || t >= v.until || !tesoroVivo(p) || ended) { pegaYa = 0; return; } const ms = performance.now();
  if (pegaYa) { if (REGLAS.puedePegar(p, t)) { pegaYa = 0; return manda(t, true); } if (ms - pegaYa > 260) pegaYa = 0; } if (rumboD !== p.d && ms - mandado > (rumboD < 0 ? 25 : 70)) manda(t, false);
}
const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: la isla solo para ti, con una corona en cada barco para que practiques robar. */
function practica() {
  if (me() < 0 || MIRA) return; const t = now(); ensayo = REGLAS.create(room.seats.length, (Math.random() * 2 ** 32) >>> 0, t - REGLAS.INTRO, { level: Math.min(2, room.level ?? 2) }); ensayo.r = isla; REGLAS.advance(ensayo, t); const v = ensayo; v.players.forEach((p, i) => { if (i !== me()) { p.pila = [{ id: 900 + i, k: 1, m: 0, v: 3 }]; p.score = 3; } }); v.until = t + 600000; olvida(); deLaSala(copia(R.view(v)));
}
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Set();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() { const va = propio() >= 0 && !ended && u === null; $("pad").hidden = !va; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr · <kbd>Espacio</kbd> golpear", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run · <kbd>Space</kbd> hit"); if (va && !palo.puesta) palo.reposo(); }
/** Hacia dónde apunta el dedo o las teclas. */
function rumbea() {
  if (palo.puesta) { rumboD = Math.hypot(palo.dx, palo.dy) < 9 ? -1 : REGLAS.rumbo(palo.dx, palo.dy); return; }
  const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0), x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"), y = h("KeyS", "ArrowDown") - h("KeyW", "ArrowUp"); rumboD = x || y ? REGLAS.rumbo(x, y) : -1;
}
const golpea = (on) => { $("pega").classList.toggle("on", on); if (on) pegaYa = performance.now(); };
/** Ya no hay dedos en la pantalla: el botón no puede seguir apretado. */
function sinDedos() { if (deDedo.size) golpea(false); deDedo.clear(); }
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); }
  window.focus(); if (e.isPrimary) { sinDedos(); palo.suelta(); } if (!e.target.closest?.("#pega")) return palo.abajo(e); if (me() < 0 || ended) return; deDedo.add(e.pointerId); golpea(true);
}, { passive: false });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { if (deDedo.delete(e.pointerId)) golpea(false); });
const GOLPE = new Set(["Space", "KeyJ", "Enter", "KeyE"]);
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey) return; const a = GOLPE.has(e.code), m = /^(Key[WASD]|Arrow)/.test(e.code); if (!a && !m) return; if (e.target.closest?.("#sonidos,#sacri,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (a) golpea(true); else { teclas.add(e.code); rumbea(); } });
addEventListener("keyup", (e) => { if (GOLPE.has(e.code)) golpea(false); if (teclas.delete(e.code)) rumbea(); });
addEventListener("blur", () => { teclas.clear(); rumbea(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); sinDedos(); palo.suelta(); pegaYa = 0; rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): la isla con el nombre · Foxy da el disparo de salida · una jugada de muestra y 3, 2, 1. */
const E = { foxy: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.foxy }, MFIN = 7000, entra = crearEntrada(); let u = null;
/** La muestra es una partida de verdad con dos que siguen un guion: uno guarda un cofre, el otro se lo roba, lo alcanza de un golpe y lo recupera. */
const muestra = { s: null, m: 0, a: 0, b: 1, q: [0, 0], paso: 0 };
function guion(m) {
  const n = guys.length, M = muestra; if (!M.s || m < M.m) {
    M.a = n === 2 ? 0 : 1; M.b = (M.a + 1) % n; M.q = [0, 0]; M.m = 0; M.paso = 0; const s = (M.s = REGLAS.view(REGLAS.create(n, 1, 0, { level: 2 }))); Object.assign(s, { r: isla, phase: "play", at: 0, until: 1e9, ya: 0, wait: 0 });
    const c = REGLAS.barco(n, M.a, isla), l = Math.hypot(c.x, c.z), w = { x: -c.x / l, z: -c.z / l }, lado = n === 2 ? -1 : 1; M.P = (a, b) => ({ x: c.x + w.x * a - w.z * b * lado, z: c.z + w.z * a + w.x * b * lado }); s.players.forEach((p, i) => { const b = REGLAS.barco(n, i, isla); Object.assign(p, { x: b.x, z: b.z, inm: 0, t: 0 }); }); Object.assign(s.players[M.a], M.P(4.7, -0.3)); Object.assign(s.players[M.b], M.P(3.2, 3.4)); s.cosas = [{ id: 1, k: 2, m: 0, ...M.P(2.5, 0), at: 0, cae: null }, { id: 2, k: 1, m: 0, ...M.P(4.6, -2.6), at: 4300, cae: 2800 }, { id: 3, k: 0, m: 0, ...M.P(5.6, 1.6), at: 0, cae: null }];
  }
  const s = M.s, A = s.players[M.a], B = s.players[M.b], d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  while (M.m < m) {
    const t = M.m, oa = REGLAS.donde(A, t, isla), ob = REGLAS.donde(B, t, isla), cofre = s.cosas.find((q) => q.id === 1); let ga = M.P(0, 0), gb = null, g = 0;
    if (!A.dejo) ga = A.trae.length ? ga : cofre; else if (!B.robo) { M.paso = B.roba ? 2 : 1; ga = B.roba && t - B.roba.de > 500 ? ob : M.P(4.2, -2.2); gb = ga && d2(oa, M.P(0, 0)) > 1.6 ? M.P(0, 0.1) : null; } else if (B.trae.length) { M.paso = 3; ga = ob; gb = M.P(5.4, 3.4); g = d2(oa, ob) < 1.3 && t > A.g + 1000 ? 1 : 0; } else { M.paso = 4; ga = A.trae.length ? ga : (cofre ?? ga); if (A.dejo > 1) { M.paso = 5; ga = M.P(1, 0); } }
    [[M.a, A, oa, ga, g], [M.b, B, ob, gb, 0]].forEach(([i, p, o, meta, pega], k) => { const d = !meta || d2(o, meta) < 0.25 ? -1 : REGLAS.rumbo(meta.x - o.x, meta.z - o.z); if (d !== p.d || pega) REGLAS.forma(s, { i, q: ++M.q[k], t: t + 1, d, ...(pega ? { g: 1 } : {}) }); }); M.m += REGLAS.PASO; REGLAS.cuenta(s, M.m);
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.foxy - 80, chico: "Davy Back", grande: T("¡Al saqueo!", "Plunder!") }, fichas: [{ de: E.foxy + 200, a: E.muestra - 80, chico: T("El juego más tramposo del mar", "The dirtiest game on the sea"), grande: "Foxy" }] });
  if (entra.pasa("foxy", u, E.foxy)) entra.destello("#ffd9ec", 0.45); if (entra.pasa("risa", u, E.foxy + 150)) audio.efecto("risa");
  if (entra.pasa("pistola", u, E.foxy + 1500)) { audio.efecto("pistola"); const p = mundo.foxy.clone().add(V(-0.75, 3.1, 0.3)); mundo.dibujo("pega", p, { de: 0.4, a: 1.5, vida: 0.25, detras: false }); mundo.humo(p, 8, { size: 0.9, color: "humo", up: 1.4, spread: 0.7, vida: 0.9 }); brillos(p, 30, CONFETI, { up: 5, spread: 3, size: 0.36, life: 1.2 }); shake = 0.7; } if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffe9b0", 0.4); dichos.clear(); for (const g of guys) g.lejos = true; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); for (const g of guys) g.lejos = true; mundo.limpia(); view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2100 + k * 700)) { big(String(3 - k), 0.65); audio.efecto("cuenta"); }
}

// ---------- La gente ----------
const cabeza = (g, out = V()) => out.copy(g.root.position).setY(g.root.position.y + 1.25), ESTRELLAS = [];
function estrella(k, pos, a) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.scale.setScalar(0.24); s.renderOrder = 10; scene.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.52, pos.y + 1.36 + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.34); }
const GOLPEA = 430, MANO = V(-0.62, 0.72, 0.2), LARGO = (REGLAS.ALCANCE - 0.25) / SIZE;
/** El guante con resorte: descansa junto a su mano y sale disparado al frente. `w` = 0–1 del golpe (null = quieto). */
function guante(g, w, trae) {
  const o = g.guante; o.visible = true; if (w === null) { g.resorte.visible = false; o.scale.setScalar(1); if (trae) { o.position.set(-0.42, 1.98, 0.1); o.rotation.set(-1.4, 0, 0); } else { o.position.copy(MANO); o.rotation.set(0.5, 0.1, 0); } return; }
  const k = w < 0.3 ? brinco(w / 0.3) : 1 - suave((w - 0.42) / 0.58), z = mix(MANO.z, LARGO, k); o.rotation.set(0, 0, 0); o.position.set(mix(MANO.x, 0, clamp(k * 1.4)), mix(MANO.y, 0.95, clamp(k * 1.4)), z); o.scale.setScalar(1 + clamp(k) * 1.15); g.resorte.visible = k > 0.06; a1.set(-0.3, 0.9, 0.12); a2.copy(o.position).sub(a1); g.resorte.position.copy(a1); g.resorte.scale.set(1.5, 1.5, Math.max(0.01, a2.length() - 0.15)); g.resorte.quaternion.setFromUnitVectors(Z, a2.normalize());
}
const brazosArriba = (g, k = 1) => { turn(g, "upperL", Z, 1.45 * k); turn(g, "upperR", Z, -1.45 * k); turn(g, "foreL", Z, 0.75 * k); turn(g, "foreR", Z, -0.75 * k); };
/** Lo menos que dura un vuelo en pantalla aunque el golpe se sepa tarde, y qué tan rápido se corrige un lugar. */
const VUELO_MIN = 340, CORRIGE = 2.1;
function gente(v, t, ms, dt) {
  let mareos = 0; const top = Math.max(...v.players.map((p) => p.score)), yo = propio();
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo && u === null, pos = g.root.position; if (!p.in && v.sac && !p.regresa && (v.sac.a === i || v.sac.b === i)) return vacia(g); // lo mueve (o ya se lo llevó) el sacrificio
    const esta = p.in; g.root.visible = esta || Boolean(v.extras && !p.juega); if (esta && g.fuera) { g.fuera = false; g.lejos = true; } if (!g.root.visible) return vacia(g);
    if (!esta) { const b = mundo.barcos[i]; pos.set(b.x, 0, b.z); g.root.rotation.set(0, Math.atan2(-b.x, -b.z), 0); g.anima("cheer"); g.cara("open"); g.update(dt); return vacia(g); } // en el desempate los demás echan porras desde su barco
    const at = REGLAS.donde(p, t, v.r), vuela = p.k && t < p.k.u && v.phase === "play";
    if (vuela) {
      // El golpe se sabe un poco tarde (internet) y a veces se corrige: el vuelo sale de donde SE VE y siempre completo, nunca a media trayectoria.
      if (g.lejos) { pos.x = at.x; pos.z = at.z; } let w = g.vuelo; if (!w || g.lejos || Math.abs(w.a - p.k.a) > 700) w = g.vuelo = { a: p.k.a, x: pos.x, z: pos.z, x1: p.k.x1, z1: p.k.z1, t, dura: g.lejos ? Math.max(1, REGLAS.VUELO - (t - p.k.a)) : clamp(REGLAS.VUELO - (t - p.k.a), VUELO_MIN, REGLAS.VUELO) };
      const e = (t - w.t) / w.dura, q = 1 - Math.exp(-dt * 12), ya = clamp(e); w.x1 += (p.k.x1 - w.x1) * q; w.z1 += (p.k.z1 - w.z1) * q; pos.x = mix(w.x, w.x1, ya); pos.z = mix(w.z, w.z1, ya); g.giro = Math.atan2(p.k.x0 - p.k.x1, p.k.z0 - p.k.z1); g.lejos = false; vacia(g);
      if (e < 1) { pos.y = Math.sin(PI * clamp(e)) * 1.5 - (p.k.agua ? clamp(e) ** 3 * 0.6 : 0); g.root.rotation.set(0, g.giro, 0); g.root.rotateX(-e * (p.k.agua ? 11 : 6.283)); g.anima("panic"); g.update(dt); if (ms > g.puff && !calm) { g.puff = ms + 45; mundo.humo(pos.clone().setY(pos.y + 0.5), 1, { size: 0.5, color: "humo", up: 0.2, spread: 0.2, vida: 0.5, cerca: 0.1 }); } g.visto.cayo = false; return; }
      if (!g.visto.cayo) { g.visto.cayo = true; if (p.k.agua) { mundo.chapuzon(V(p.k.x1, -0.3, p.k.z1)); audio.efecto("splash", own || yo < 0 ? 1 : 0.4); } else { mundo.humo(V(at.x, 0.1, at.z), 5, { size: 0.7, up: 0.7, spread: 1.4, vida: 0.45 }); mundo.pasto(at, 4); audio.efecto("cae", own || yo < 0 ? 1 : 0.4); } }
      const falta = p.k.u - t; g.root.rotation.set(0, corre(g.root.rotation.y, 0.3, Math.min(1, dt * 8)), 0);
      if (p.k.agua && falta < 420) { const k = 1 - falta / 420; pos.set(mix(w.x1, p.x, k), Math.sin(PI * k) * 1.1 - 0.5 * (1 - k), mix(w.z1, p.z, k)); g.anima("fly"); g.cara("happy"); } else if (p.k.agua) { pos.y = -0.62 + Math.sin(ms / 300 + i) * 0.06; g.anima("sit"); g.cara("cry"); if (ms > g.puff) { g.puff = ms + 600; mundo.onda(V(at.x, 0, at.z), { r: 1, vida: 0.9 }); } } else { pos.y = 0; g.anima("sit"); g.cara("stars"); if (mareos < 12) for (let k = 0; k < 3; k++) estrella(mareos++, pos, ms / 260 + (k * TAU) / 3); }
      g.update(dt); return;
    }
    g.vuelo = null; const cae = clamp((ms - g.cae) / 520), camina = v.phase === "play" && p.d >= 0 && t > p.t && !paused() && !(ensayo && i !== yo), lenta = REGLAS.lento(p, t) && v.phase === "play", h = hacia(p.f), pega = p.w && t >= p.w.a && t - p.w.a < GOLPEA, roba = Boolean(p.roba) && v.phase === "play"; if (g.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 7) { pos.set(at.x, 0, at.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); }
    // Una corrección de la sala se camina rápido, no se brinca: nunca más de `CORRIGE` veces la velocidad normal (o un pedazo de lo que falta, si es mucho).
    const falta = Math.hypot(at.x - pos.x, at.z - pos.z), k = Math.min(1 - Math.exp(-dt * (own ? 30 : 15)), Math.max((REGLAS.VEL * CORRIGE * dt) / (falta || 1), 1 - Math.exp(-dt * 8))); pos.x += (at.x - pos.x) * k; pos.z += (at.z - pos.z) * k; pos.y = cae < 1 ? (1 - cae * cae) * 7 : pos.y > 0.02 ? pos.y * Math.exp(-dt * 14) : 0; if (cae < 1) g.polvo = false; else if (g.polvo === false) { g.polvo = true; mundo.humo(V(pos.x, 0.1, pos.z), 6, { size: 0.8, spread: 1.6 }); }
    let anim = "idle", cara = "open", giro = Math.atan2(h.x, h.z);
    if (cae < 1) { anim = "panic"; cara = "ouch"; } else if (v.phase === "fin") { const va = p.score === top && top > 0; anim = va ? "dance" : "stand"; cara = va ? "happy" : "cry"; giro = 0; } else if (roba) { anim = "stand"; cara = "cat"; const j = mundo.barcos[p.roba.j].g.position; giro = Math.atan2(j.x - pos.x, j.z - pos.z); }
    else if (camina) { anim = "run"; cara = lenta || REGLAS.paso(p) < 0.45 ? "ouch" : p.trae.length ? "happy" : "open"; if (ms > g.puff) { g.puff = ms + (lenta ? 420 : 190); mundo.humo(V(pos.x - h.x * 0.25, 0.05, pos.z - h.z * 0.25), 1, { size: 0.28, up: 0.4, spread: 0.3, vida: 0.32, cerca: 0.06, alpha: 0.8 }); } }
    else if (u !== null || v.phase === "empate") { anim = u !== null && u < E.foxy ? "cheer" : "idle"; }
    g.giro = corre(g.giro, giro, Math.min(1, dt * (pega ? 40 : 16))); g.root.rotation.set(camina ? 0.1 : 0, g.giro, 0, "YXZ"); g.root.scale.setScalar(SIZE); g.anima(anim); g.cara(cara); g.update(dt * (lenta ? 0.45 : camina ? 0.4 + 0.6 * REGLAS.paso(p) : 1));
    if (lenta && ms > g.lenta) { g.lenta = ms + 330; mundo.onda(V(pos.x, 0, pos.z), { y: 0.05, r: 0.95, color: "#ff7cc8", vida: 0.7 }); mundo.dibujo("aro", V(pos.x, 0.7, pos.z), { de: 1.5, a: 0.7, vida: 0.6, color: "#ff9ad8", alpha: 0.7 }); }
    if (p.trae.length && v.phase !== "fin") { brazosArriba(g); torre(g, p, v, t, ms, camina); } else torre(g, null);
    if (roba) { const s = Math.sin(ms / 60) * 0.35; turn(g, "spine", X, 0.35); turn(g, "upperL", X, -1.15 + s); turn(g, "upperR", X, -1.15 - s); }
    if (pega) { turn(g, "spine", Y, 0.3); turn(g, "upperR", X, -1.35); } guante(g, pega ? (t - p.w.a) / GOLPEA : null, p.trae.length > 0); if (roba) g.guante.visible = false;
  });
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}
/** Alguien se sacrifica: todos aparecen juntos y de frente en el centro (en una isla tan grande no se entendía); al acabar, cada quien sigue donde iba. */
let junta = null; const RUEDO = 5.4, corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.escena(null); for (const g of guys) g.lejos = true; view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (tesoroVivo(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; for (const e of ESTRELLAS) e.visible = false; }
  mundo.escena(RUEDO); rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i); vacia(g); if (nueva) { g.root.position.set(n < 0 ? 0 : (n - (rivales.length - 1) / 2) * 1.75, 0, n < 0 ? 3.5 : 0); g.root.rotation.set(0, 0, 0); } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.update(dt); } });
}

// ---------- Foxy ----------
function capitan(v, t, ms, dt) {
  const g = foxy; let anim = "idle", cara = "cat", giro = Math.sin(ms / 1900) * 0.2, brazo = 0, apunta = null; if (u !== null && u >= E.foxy && u < E.muestra) { const m = u - E.foxy; anim = m < 1400 ? "idle" : "cheer"; cara = "happy"; giro = 0; brazo = m < 1400 ? suave((m - 700) / 300) : 0; if (m > 250) globo("fox", "¡Fe fe fe feeee!", cabeza(g).setY(g.root.position.y + 2.75), "grande"); }
  else if (v?.rayos?.some((b) => b.a <= t)) { apunta = v.rayos.find((b) => b.a <= t); giro = Math.atan2(apunta.x - g.root.position.x, apunta.z - g.root.position.z); cara = "wink"; } else if (ended) { anim = "sit"; cara = "cry"; } else if (v?.phase === "play" && REGLAS.doble(v, t)) { anim = "dance"; cara = "happy"; } else if (v?.phase === "fin") { anim = "panic"; cara = "ouch"; }
  g.root.rotation.y = corre(g.root.rotation.y, giro, Math.min(1, dt * 8)); g.anima(anim); g.cara(cara); g.update(dt); if (brazo) { turn(g, "upperR", Z, -1.5 * brazo); turn(g, "foreR", Z, -0.7 * brazo); } if (apunta) { turn(g, "upperL", X, -1.4); turn(g, "upperR", X, -1.4); if (Math.random() < dt * 16) mundo.dibujo("aro", g.root.position.clone().setY(3).add(V(0, 0, 0.8)), { de: 0.2, a: 0.7, vida: 0.35, color: "#ff7cc8" }); }
}

// ---------- Lo de la isla ----------
const montones = []; let relojes = 0;
function cosas(v, t, ms) {
  const jugando = v.phase === "play", x2 = jugando && REGLAS.doble(v, t); mundo.tesoros(jugando ? v.cosas : [], t, ms, x2, REGLAS.CAE); mundo.peligros(jugando ? v.rayos.filter((b) => b.a <= t) : [], jugando ? v.bichos.filter((b) => b.a <= t) : [], t, ms, REGLAS.RAYO, REGLAS.AVISA, REGLAS.corriendo);
  v.players.forEach((p, i) => { const k = p.pila.map((q) => `${q.id}.${q.m}`).join(); if (montones[i] !== k) { mundo.monton(i, p.pila, vivo && montones[i] !== undefined); montones[i] = k; } const l = jugando ? v.players.find((q) => q.roba?.j === i && tesoroVivo(q)) : null; mundo.estadoBarco(i, { roba: l ? clamp((t - l.roba.de) / REGLAS.NIVEL[v.level].roba, 0.02) : 0, cuida: jugando && t < p.prot ? (p.prot - t) / 1500 : 0, vale: p.in || !v.extras }); });
}

// ---------- Cámara ----------
let view = null, last = performance.now(), mapaAt = 0; const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
const lider = (v) => { const top = Math.max(...v.players.map((p) => p.score)), van = v.players.flatMap((p, i) => (p.score === top ? [i] : [])); return { top, van }; };
function toma(v, t) {
  if (ended) return { x: 0.1, y: 1.6, z: 0.5, w: 5.9, h: 3.9, tilt: 0.1, dist: 13, e: 9 }; const f = v && sacri.foco(), k = ancho();
  if (f) return f.de === "a" ? { x: 0, y: 1.1, z: 2.8, w: 4.3, h: 4.2, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { x: 0, y: 0.9, z: 1.3, w: 5.2, h: 4.9, tilt: 0.44, dist: 14, e: 9 } : { x: 0, y: 2, z: 0, w: 5.2, h: 5, tilt: 0.16, dist: 14, e: 7 };
  const isla0 = { x: 0, y: 0.4, z: -0.4, w: isla * 2 + 4.6, h: isla * 1.5 + 4, tilt: 0.95, dist: 34, e: 5 }; if (!v || v.phase === "empate") return isla0;
  if (v.phase === "fin") { const { van } = lider(v); if (van.length > 1) return isla0; const b = mundo.barcos[van[0]].g.position; return { x: b.x * 0.9, y: 1, z: b.z * 0.9, w: 6.2, h: 5.2, tilt: 0.62, dist: 17, e: 4 }; }
  if (me() < 0 || !tesoroVivo(v.players[me()])) { // a todos
    let x0 = 99, x1 = -99, z0 = 99, z1 = -99; guys.forEach((g, i) => { if (!tesoroVivo(v.players[i])) return; const q = g.root.position; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }); if (x0 > x1) return isla0; return { x: (x0 + x1) / 2, y: 0.8, z: (z0 + z1) / 2, w: Math.max(9, x1 - x0 + 4), h: Math.max(6.5, (z1 - z0) * 0.8 + 4.2), tilt: 0.93, dist: 30, e: 2.2 };
  }
  const p = guys[me()].root.position, q = v.players[me()], h = q.d >= 0 ? hacia(q.d) : { x: 0, z: 0 }; return { x: p.x * 0.94 + h.x * 0.7, y: 0.6, z: p.z * 0.95 + h.z * 0.7 + 0.2, w: mix(9.6, 16, k), h: mix(7, innerHeight > 560 ? 9.8 : 8.2, k), tilt: mix(0.95, 0.88, k), dist: 25, e: 6 };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.foxy) { const q = calm ? 0.7 : paso(u, 0, E.foxy); return { x: -2 + q * 2, y: 3.2 - q, z: -isla * 0.75 + q * 3, w: mix(15, 22, k) - q * 2, h: 12 - q * 2, tilt: 0.24 + q * 0.18, yaw: calm ? 0 : -0.42 + q * 0.42, dist: 30, ...libre }; }
  if (u < E.muestra) { const q = calm ? 0.6 : paso(u, E.foxy, E.muestra), p = mundo.foxy; return { x: p.x, y: p.y + 1.5, z: p.z, w: 5 - q * 0.7, h: 4.6 - q * 0.6, tilt: 0.06, yaw: calm ? 0 : 0.34 - q * 0.42, dist: 13, ...libre }; }
  const dos = guys.length === 2, c = muestra.P?.(dos ? 1 : 1.9, 0.7) ?? { x: 0, z: 0 }; return { x: c.x, y: 0.8, z: c.z, w: mix(dos ? 9.4 : 7.8, 12.5, k), h: mix(7.4, 7.6, k), tilt: 0.86, yaw: 0, dist: 24 };
}
const raiz = document.documentElement.style; let topes = ""; const pone = (a, b) => { const k = `${a}·${b}`; if (k === topes) return; topes = k; raiz.setProperty("--mapa-top", `${a}px`); raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")); if (marca) { const y = Math.round(marca.bottom) + 8; pone(y, wide ? 70 : y); $("reloj").style.top = wide ? `${Math.round((shown($("say")) || marca).bottom) + 6}px` : ""; }
  const free = { top: ended ? 24 : esp ? (wide ? 8 : esp.bottom + 6) : wide ? 10 : marca ? marca.bottom + 4 : 120, bottom: pnl && !wide ? H - pnl.top + 40 : ended ? 60 : wide ? 10 : !$("pad").hidden ? 118 : 24, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  const goal = { yaw: 0, ...free, ...toma(v, t) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.15, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); mundo.despeja(ended || v?.phase === "fin" || sacri.foco() || (u !== null && u >= E.foxy && u < E.muestra) ? at : null, camera.position); etiquetas(v, W, H); pintaGlobos();
}
/** Los nombres sobre cada quien y sobre cada barco: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mapa", "mute", "sacri", "reloj"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i], p = v?.players[i]; g.hidden = cine || !w.root.visible; if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    const [x, y] = project(cam.set(o.x, Math.max(0, o.y) + (p?.trae.length && v.phase === "play" ? w.alto + 0.62 : 1.52), o.z)), a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 60) { g.hidden = true; return; } lista.push({ g, own: i === me(), x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: y - h, w: a, h, orden: i === me() ? 0 : 1 });
  });
  botes.forEach((g, i) => { const b = mundo.barcos[i], on = Boolean(v) && !cine && !ended && !sacri.activo() && (v.phase !== "empate"); g.hidden = !on; if (!on) return; const d = b.g.position, frente = d.z > 0.2, [x, y] = project(cam.set(d.x, frente ? 0 : 3, d.z + (frente ? 1.5 : 0))), a = g.offsetWidth, h = g.offsetHeight; if (x < -20 || x > W + 20 || y < 20 || y > H + 30) { g.hidden = true; return; } if (!frente && y - h < techo(clamp(x, a / 2 + 4, W - a / 2 - 4), a) - 24) { g.hidden = true; return; } const boton = !$("pad").hidden && y + h > H - 160 ? 146 : 4; lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - boton), y: frente ? Math.min(y, H - h - 4) : y - h, w: a, h, orden: 2, abajo: frente }); });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!q.podio) { for (let n = 0; n < 6; n++) { const o = choca(); if (!o) break; q.y = q.abajo ? o.y + o.h + 4 : o.y - q.h - 4; } const tope = techo(q.x, q.w); if (q.y < tope) { q.y = tope; for (let n = 0; n < 6; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}
/** El mapa: la isla completa, con el tesoro, los barcos y todos. */
function mapa(v, ms) {
  const m0 = $("mapa"), on = v && !ended && u === null && !sacri.activo() && me() >= 0 && v.phase === "play" && !ensayo; m0.hidden = !on; if (!on || ms < mapaAt) return; mapaAt = ms + 70; const x = m0.getContext("2d"), S = m0.width, m = S / 2, k = (m - 26) / v.r, P = (q) => [m + q.x * k, m + q.z * k]; x.clearRect(0, 0, S, S);
  const disco = (q, r, f, s, w = 5) => { x.beginPath(); x.arc(...P(q), r, 0, 7); x.fillStyle = f; x.fill(); if (s) { x.lineWidth = w; x.strokeStyle = s; x.stroke(); } }; disco({ x: 0, z: 0 }, m - 8, "#7cc552", "#f6dca0", 14);
  v.players.forEach((p, i) => { if (!p.in && !p.regresa) return; const roban = v.players.some((q) => q.roba?.j === i), [a, b] = P(REGLAS.barco(v.players.length, i, v.r)); x.fillStyle = roban && Math.floor(ms / 130) % 2 ? "#ffffff" : color(i); x.strokeStyle = i === me() ? "#ffffff" : "#160d1a"; x.lineWidth = 7; x.beginPath(); x.roundRect(a - 23, b - 23, 46, 46, 11); x.fill(); x.stroke(); });
  for (const q of v.cosas) if (q.cae === null || q.cae <= now()) disco(q, [8, 10, 13, 20, 11][q.k], q.k === 4 ? "#ff6fc4" : "#ffd23a", "#160d1a", 4); for (const b of v.rayos) if (b.a <= now()) disco(b, REGLAS.RAYO * k, "#ff5fb880", "#ff3f9e", 4); guys.forEach((g, i) => { if (tesoroVivo(v.players[i]) && i !== me()) disco(g.root.position, 13, color(i), "#ffffff", 5); }); if (tesoroVivo(v.players[me()])) disco(guys[me()].root.position, 16, color(me()), "#160d1a", 8);
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: lo que hay en cada barco. Al terminar es EXACTAMENTE el resultado. */
function marcador(v) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!v || ended || u !== null) return; const { top, van } = lider(v);
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, antes = Number(n.textContent); if (antes !== p.score) { pon(n, String(p.score)); n.className = ""; void n.offsetWidth; n.className = p.score > antes ? "sube" : "baja"; } pon(botes[i].firstChild, String(p.score)); const roban = v.phase === "play" && v.players.some((q) => q.roba?.j === i); f.classList.toggle("va", top > 0 && van.length === 1 && van[0] === i); f.classList.toggle("roban", roban); f.classList.toggle("mira", Boolean(v.extras) && !p.juega); botes[i].classList.toggle("roban", roban); botes[i].classList.toggle("cuida", v.phase === "play" && now() < p.prot && p.pila.length > 0); });
}
function script(v, t) {
  marcador(v); const r = $("reloj"), corriendo = v?.phase === "play" && !ended && u === null && !ensayo && !sacri.activo(), own = v?.players[propio()], e = v ? t - v.at : 0, left = v ? Math.ceil((v.until - t) / 1000) : 0; r.hidden = !corriendo; if (corriendo) { const x2 = REGLAS.doble(v, t); pon(r.firstChild, v.extras ? T("Una corona", "One crown") : String(Math.max(0, left))); pon(r.lastChild, x2 ? T("Vale doble", "Double value") : ""); r.classList.toggle("ya", x2 && left <= 10); }
  if (!v || ended || ensayo) return; const de = T("Gana el barco con más tesoro", "Most treasure wins"); if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  if (v.phase === "intro") { const p = muestra.paso; return say(u < E.muestra ? "" : u > E.muestra + MFIN ? T("¡Gana quien tenga más!", "Most treasure wins!") : [T("Lleva tesoro a tu barco", "Carry treasure to your ship"), T("¡Ya es tuyo!", "It's yours!"), T("…y si te descuidas, te lo roban", "…but look away and they'll rob you"), T("¡Pégale para que lo suelte!", "Hit them so they drop it!"), T("¡Y recupéralo!", "And take it back!"), T("¡Gana quien tenga más!", "Most treasure wins!")][p], u > E.muestra + MFIN || p === 5 ? T("Lo que hay en tu barco es lo que cuenta", "Only what's on your ship counts") : ["", "+6", T("Se para en tu barco y se lleva una cosa tras otra", "They stand on your ship and take one thing after another"), "", "", ""][p]); }
  if (v.phase === "empate") { if (al("empate", e, 60)) { big(T("¡Empate!", "It's a tie!"), 1.5); audio.efecto("fin"); audio.ponte("calma"); } const f = Math.ceil((v.until - t) / 1000); if (f !== countdown && f <= 2 && f > 0) { big(String(f), 0.8); audio.efecto("cuenta"); } countdown = f; return say(T("Cae una corona en el centro", "A crown drops in the middle"), T("Quien la lleve a su barco, gana", "Carry it to your ship and you win")); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), de); }
    if (al(`ya${v.extras}`, e, 0, 1200)) { big(v.extras ? T("¡Por la corona!", "Get the crown!") : T("¡Al saqueo!", "Plunder!"), 1); audio.efecto("ya"); } if (!suena.has("feria")) { suena.add("feria"); audio.ponte(v.extras ? "doble" : "feria"); audio.volumen(0.3); } const x2 = REGLAS.doble(v, t); mundo.hora(x2 || v.extras ? 1 : 0); if (x2 && !suena.has("x2")) { audio.ponte("doble"); if (al("x2", t - (v.until - REGLAS.DOBLE), 0, 1500)) { big(T("¡Todo vale doble!", "Double value!"), 1.7); audio.efecto("gigante"); } }
    if (left <= 5 && left > 0 && left !== relojes && !v.extras) { relojes = left; audio.efecto("tic", left <= 3 ? 2 : 1); } if (own && !own.in) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), own.regresa ? T("Regresas en unos segundos", "You're back in a few seconds") : de); if (v.extras) return say(T("La corona a tu barco", "Crown to your ship"), T("El primero que la lleve gana", "First one to bring it wins"));
    if (own && v.players.some((q) => q.roba?.j === me())) return say(T("¡Te están robando!", "You're being robbed!"), T("¡Corre a tu barco!", "Run to your ship!")); if (own?.roba) return say(T("Robando… ¡no te muevas!", "Robbing… stay put!"), own.trae.length ? T("Quédate y te llevas más", "Stay and you'll take more") : "");
    const lleva = own ? REGLAS.carga(own) * (x2 ? 2 : 1) : 0; if (own && !lleva) { const o = REGLAS.donde(own, t, v.r), j = v.players.findIndex((q, i) => i !== me() && !q.pila.length && Math.hypot(REGLAS.barco(v.players.length, i, v.r).x - o.x, REGLAS.barco(v.players.length, i, v.r).z - o.z) <= REGLAS.ZONA); if (j >= 0) return say(T("Ese barco está vacío", "That ship is empty"), T("Aquí no hay nada que robar", "Nothing to steal here")); }
    if (lleva) return say(T(`Llevas ${lleva}`, `Carrying ${lleva}`), REGLAS.paso(own) < 0.5 ? T("¡Vas lento! A tu barco", "You're slow! To your ship") : T("A tu barco… o agarra más", "To your ship… or grab more"));
    return say(own ? T("Agarra tesoro o róbalo", "Grab treasure, or steal it") : T("¡Al saqueo!", "Plunder!"), de);
  }
  if (v.phase === "fin") { const { top, van } = lider(v); if (al(`f${v.extras}`, e, 0)) { audio.ponte("nada"); audio.efecto("fin"); big(van.length > 1 ? T("¡Tiempo!", "Time!") : van[0] === propio() ? T("¡Ganaste!", "You won!") : T("¡Se acabó!", "It's over!"), 1.6); if (van.length === 1) { const b = mundo.barcos[van[0]].g.position; for (let k = 0; k < 5; k++) setTimeout(() => { mundo.monedas(b.clone().setY(1.4), 9); brillos(b.clone().setY(2), 20, CONFETI, { up: 5, spread: 3, size: 0.36, life: 1.3 }); }, 500 + k * 380); } } return say(van.length > 1 ? T("¡Están empatados!", "It's a tie!") : T(`${van[0] === propio() ? "Tienes" : `${arroba(van[0])} tiene`} más tesoro`, `${van[0] === propio() ? "You have" : `${arroba(van[0])} has`} the most treasure`), String(top)); }
}
/** Tu círculo, a quién alcanzas, el botón y la flecha a tu barco. */
function guia(v, t, ms) {
  const p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !ended && !paused() && tesoroVivo(p) && u === null, libre = va && !REGLAS.tirado(p, t), pos = guys[me()]?.root.position; mio.visible = Boolean(libre); if (libre) mio.position.set(pos.x, 0.034, pos.z); const listo = libre && REGLAS.puedePegar(p, t), who = listo ? REGLAS.alcance(v, me(), t) : -1; objetivo.visible = who >= 0; if (who >= 0) { const q = guys[who].root.position; objetivo.position.set(q.x, 0.036, q.z); objetivo.scale.setScalar(1 + Math.sin(ms / 90) * 0.08); }
  if (v?.phase === "play" && !ensayo && t - v.at > 9000) $("teclas").hidden = true; const b = $("pega"); b.classList.toggle("ya", who >= 0); b.classList.toggle("no", !libre); b.style.setProperty("--k", libre ? clamp((p.g + REGLAS.ENFRIA - t) / REGLAS.ENFRIA) : 0);
  const f = $("flecha"), roban = va && v.players.some((q) => q.roba?.j === me()); if (!va || !(p.trae.length || roban)) return void (f.hidden = true); const c = mundo.barcos[me()], [x, y] = project(cam.set(c.x, 0.5, c.z)), m = 50, W = innerWidth, H = innerHeight, wide = W >= H, arriba = wide ? 60 : techoAlto() + 110, abajo = wide ? 70 : 190; f.hidden = x > 20 && x < W - 20 && y > arriba - 40 && y < H - 40; if (f.hidden) return;
  f.classList.toggle("roban", roban); pon(f.lastChild, roban ? T("¡Te roban!", "Thief!") : T("Tu barco", "Your ship")); const [px, py] = project(pos), dx = x - px, dy = y - py, izq = wide ? (parseFloat(getComputedStyle($("marca")).width) || 0) + 60 : m, k = Math.min(dx > 0 ? (W - m - px) / dx : dx < 0 ? (izq - px) / dx : 9, dy > 0 ? (H - abajo - py) / dy : dy < 0 ? (arriba - py) / dy : 9); f.style.setProperty("--x", `${clamp(px + dx * k, izq, W - m)}px`); f.style.setProperty("--y", `${clamp(py + dy * k, arriba, H - abajo)}px`); f.style.setProperty("--a", `${Math.atan2(dy, dx)}rad`);
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = false; while ((w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") { practica(); break; } } if (hubo && ensayo) deLaSala(copia(R.view(ensayo))); }
  let t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null; script(v, t); reune(room.pausedAt ? 0 : dt);
  if (v && !paused()) { if (!ended) { const [w, h] = mv ? [mv, m] : [v, t]; novedades(w, h, mv ? "m" : ""); gente(w, h, ms, dt); cosas(w, h, ms); } else guys.forEach((g) => g.update(dt)); } else if (!v) guys.forEach((g, i) => { const b = mundo.barcos[i]; g.root.position.set(b.x, 0, b.z); g.root.rotation.y = Math.atan2(-b.x, -b.z); g.anima("idle"); g.update(dt); guante(g, null); });
  frameCamera(dt, v, t); guia(v, t, ms); mapa(v, ms); capitan(v, t, ms, dt * (room.pausedAt ? 0.3 : 1)); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms, view); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
function calienta() {
  mundo.llena(); for (const g of guys) { [0, 1, 2, 3].forEach((k) => { while (g.sueltos[k].length < [5, 4, 3, 1][k]) { const o = crearTesoro(mundo, k); g.root.add(o); g.sueltos[k].push(o); } for (const o of g.sueltos[k]) o.visible = true; }); g.vale.visible = true; g.guante.visible = g.resorte.visible = true; } mio.visible = objetivo.visible = true; const c = V(0, 1, 0), t = 1e6; stage.encuadre({ at: V(0, 1, 0), width: isla * 2 + 6, height: 16, dist: 34 }, { top: 0, bottom: 0, left: 0, right: 0 }); camera.position.set(0, 27, 20); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  mundo.tesoros([0, 1, 2, 3, 4].flatMap((k) => [{ id: 9000 + k, k, m: 0, x: k - 2, z: 1, at: t - 1, cae: null }, { id: 9100 + k, k, m: 0, x: k - 2, z: -1, at: t + 600, cae: t - 900 }]), t, 500, false, 1500); mundo.tesoros([0, 1, 2, 3].map((k) => ({ id: 9200 + k, k, m: 0, x: k - 2, z: 2, at: t - 1, cae: null })), t, 500, true, 1500); mundo.peligros([{ id: 9300, x: 2, z: 0, a: t - 500, u: t + 900 }], [0, 1, 2].map((k) => ({ id: 9400 + k, k, x0: -8, z0: k * 2, x1: 8, z1: k * 2, a: t - 1500, at: t - 700, u: t + 700 })), t, 500, 1.9, 1500, REGLAS.corriendo);
  for (const n of Object.keys(mundo.DIBUJOS)) mundo.dibujo(n, c); mundo.onda(c, { y: 0.05 }); estrella(0, c, 0); mundo.barcos.forEach((b, i) => { mundo.monton(i, [0, 1, 2, 3].map((k) => ({ id: 9500 + k, k, v: 6 })), false); mundo.estadoBarco(i, { roba: 0.5, cuida: 0.8 }); });
  crew.listo(stage.renderer); mundo.mueve(0.05, 0, V()); stage.pintar(0.016); mundo.prepara([foxy.root, ...guys.map((g) => g.root)]); mundo.barcos.forEach((b, i) => { mundo.monton(i, [], false); mundo.estadoBarco(i, {}); b.talla = 0; b.domo.material.uniforms.k.value = 0; }); montones.length = 0; ESTRELLAS[0].visible = false; for (let i = 0; i < 40; i++) mundo.mueve(0.05, 0, V()); mundo.limpia(); mundo.vacia(); for (const g of guys) { for (const o of g.sueltos.flat()) o.visible = false; vacia(g); } mio.visible = objetivo.visible = false; view = null;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(","), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
  const bots = s.players.map((_, i) => (i === own && !SOLO ? null : crearBot(i, [0.6, 0.65, 0.5, 0.4][i]))), qs = s.players.map(() => 0); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => {
    if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (sacri.prueba(R, s, t) || any) send();
    if (s.phase === "play" && !(s.sac && !s.sac.fin) && t >= s.wait) { const v = structuredClone(R.view(s)); R.cuenta(v, t); bots.forEach((b, i) => { const d = b?.(v, t); if (d) entraJ(i, { q: ++qs[i], t, d: d.d, ...(d.g ? { g: 1 } : {}) }); }); }
  }, 16);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(70); await document.fonts?.load('60px "Lilita One"').catch(() => {}); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([foxy, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, get foxy() { return foxy; }, get mios() { return mios; }, set ritmo(k) { hora(); ritmo = k; } };
