// «La foto de SE BUSCA»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en foto-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&lag=160][&bucle=1][&ya=1][&a=@uno,@dos]   en este aparato, sin guardar nada, contra los que juegan solos
// Palanca (o WASD / flechas) y un solo botón: Empujar (Espacio).
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso lo tuyo se ve al instante. La foto la decide la sala.
import * as THREE from "three";
import * as REGLAS from "./foto-reglas.js";
import * as audio from "./foto-audio.js";
import { crearBot } from "./foto-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { acercar, volar } from "../motor/golpe.js";
import { calm, crearEscena } from "../motor/escena.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearCamara, crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
const CONFETI = ["#ffc53a", "#e8507c", "#3f9be8", "#5cc46a", "#ffffff"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.76, ALTO = 0.95, { hacia, vivo: enJuego } = REGLAS;
let mundo, crew, foto, guys = [], podio = [], mio, objetivo, shake = 0, plaza = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], fichas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `ensayo` = la práctica mientras esperas. */
let base = null, eco = null, mios = [], qn = 0, ensayo = null; const dichos = new Set();
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
function cuenta(t) { if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); return eco; }
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = v.phase === "play" ? mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800) : []; } };

const aroG = new THREE.RingGeometry(0.47, 0.58, 56, 1, PI / 2, -TAU).rotateX(-PI / 2);
function muneco(g, i) {
  g.root.scale.setScalar(SIZE); scene.add(g.root); g.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide)); const c = color(i), aro = (col, o, y) => { const m = new THREE.Mesh(aroG.clone(), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 3; m.position.y = y; m.visible = false; scene.add(m); return m; };
  const h = REGLAS.ALCANCE - REGLAS.CUERPO, m = Math.acos(REGLAS.FRENTE); g.abanico = new THREE.Mesh(new THREE.RingGeometry(0.5, h, 40, 1, -m, m * 2).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); g.abanico.renderOrder = 4; g.abanico.visible = false; scene.add(g.abanico); // hasta donde llega el golpe: es lo que cuenta
  g.fondo = aro("#1a1020", 0.34, 0.036); g.aro = aro(c, 1, 0.04); return Object.assign(g, { i, giro: 0, puff: 0, lejos: true, visto: {}, fuera: false, vuelo: null });
}
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key; for (const g of guys) scene.remove(g.root, g.aro, g.fondo, g.abanico); for (const id of ["tags", "marca"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: TRAJES.novato.ropa }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
}
/** La plaza se arma con su tamaño (cada dificultad tiene el suyo). Si Ohara la cambia mientras esperan, se quita la anterior. */
let armada = "", base0 = null;
function arma(level) {
  const r = REGLAS.NIVEL[level]?.r ?? 5.3, k = String(r); if (k === armada) return; if (armada) { for (const o of [...scene.children]) if (!base0.has(o) && !o.userData.fijo) scene.remove(o); seats.key = ""; ESTRELLAS.length = 0; } else base0 = new Set(scene.children); armada = k; plaza = r; mundo = crearMundo(stage, r); reveladas.clear(); tomada = null;
  foto = crew.crear({ color: "#b98a4a", ropa: TRAJES.attachan.ropa }); foto.root.scale.setScalar(ALTO); foto.root.traverse((o) => o.isMesh && (o.castShadow = o.material.side !== THREE.BackSide)); foto.camara = crearCamara(mundo.kit); foto.root.add(foto.camara); foto.l = -1; foto.alza = 0; scene.add(foto.root);
  const anillo = (a, b, c, o = 0.95) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 44).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.visible = false; m.renderOrder = 4; scene.add(m); return m; }; mio = anillo(0.6, 0.66, "#ffffff"); objetivo = anillo(0.62, 0.76, "#ff3a2e");
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("medio", eco?.phase === "play" && !/^\d$/.test(text)); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = Array.isArray(at) ? at : project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 12) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techoAlto() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techoAlto = () => (innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine") ? 8 : $("marca").getBoundingClientRect().bottom);
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan se pierden esta foto y regresan en la siguiente, con sus puntos. */
const ultima = () => (base?.n ?? 0) >= REGLAS.FOTOS;
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["de esta foto", "for this photo"], regreso: () => (ultima() ? T("Tus puntos siguen contando", "Your points still count") : T("Regresas en la siguiente foto", "You're back for the next photo")), suelta: (i) => vacia(guys[i]), esconde: (i) => { vacia(guys[i]); guys[i].fuera = true; if (i === me()) mio.visible = objetivo.visible = false; } });
const vacia = (g) => { g.aro.visible = g.fondo.visible = g.abanico.visible = false; if (g.apagado) prende(g, true); }, prende = (g, on) => { g.apagado = !on; for (const o of g.root.children) o.visible = on; };
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Corre al centro dorado antes de la foto y empuja a quien te estorbe. Practica mientras empieza.", "Run to the gold center before the photo and shove whoever's in your way. Practice while you wait.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], pts = (n) => T(`${n} ${n === 1 ? "punto" : "puntos"}`, `${n} ${n === 1 ? "point" : "points"}`);
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [pts(p.score), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = rank[1]?.score === won.score;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: T("Con los mismos puntos gana quien salió más veces en el centro", "Same points: whoever was in the center more often wins") })] : []), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big"]) $(id).hidden = true; quitaCartel(); $("panel").hidden = false; said = ""; mio.visible = objetivo.visible = false; entra.destello("#fff6d8", 0.8); view = null; mundo.limpia(); mundo.apunta(null); for (const e of ESTRELLAS) e.visible = false; mundo.casas.position.z = 0;
  // Cada quien en su cajón, por lugar; atrás, el cartel con la mejor foto de quien ganó.
  rank.forEach((p, k) => { const g = guys[p.seat], h = [1.15, 0.7, 0.42, 0.2][k], x = [-0.55, -2.1, 1, 2.2][k], d = new THREE.Group(), c = color(p.seat); mundo.pon(d, new THREE.CylinderGeometry(0.68, 0.74, h, 8).translate(0, h / 2, 0), mundo.toon("#b9763f"), 0.03); mundo.pon(d, new THREE.CylinderGeometry(0.73, 0.73, 0.09, 8).translate(0, h - 0.04, 0), mundo.toon(c), 0.02); d.position.set(x, 0, 0.8); scene.add(d); podio.push(d); g.podio = V(x, h, 0.8); g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(SIZE * 0.92); g.root.rotation.set(0, [0, 0.25, -0.2, -0.35][k], 0); vacia(g); g.anima(k ? (k === 3 ? "sit" : "wave") : "dance"); g.cara(k ? (k === 3 ? "cry" : "open") : "happy"); });
  const best = [...reveladas.values()].filter((q) => q.mejor === won.seat).at(-1); { const g = new THREE.Group(), t = new THREE.CanvasTexture(carton(best?.img ?? null, arroba(won.seat), pts(won.score))); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; g.position.set(-0.1, 2.02, -1); g.scale.setScalar(0.84); scene.add(g); podio.push(g); mundo.pon(g, new THREE.BoxGeometry(0.2, 3, 0.2).translate(-1.3, -0.9, -0.16), mundo.toon("#7a4a2c"), 0.03); mundo.pon(g, new THREE.BoxGeometry(0.2, 3, 0.2).translate(1.3, -0.9, -0.16), mundo.toon("#7a4a2c"), 0.03); mundo.pon(g, new THREE.BoxGeometry(3.5, 4.5, 0.12).translate(0, 2.7, -0.08), mundo.toon("#7a4a2c"), 0.04); mundo.pon(g, new THREE.PlaneGeometry(3.24, 4.24).translate(0, 2.7, 0), new THREE.MeshBasicMaterial({ map: t })); }
  foto.l = -2; foto.root.position.set(-3.25, 0, 1.5); foto.giro = 1.25; audio.ponte("calma"); audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => { brillos(V(-0.55, 2.7, 1), 24, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }); if (k % 2) { foto.dispara = performance.now(); mundo.dibujo("flash", foto.root.position.clone().add(V(0.7, 1.35, 0.3)), { de: 0.5, a: 2.4, vida: 0.24, detras: false }); } }, k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Las fotos ----------
/** Cada foto que ya se tomó: { img, mejor, n }. `tomada` = la que se está revelando. */
const reveladas = new Map(); let tomada = null;
/** El cartel de SE BUSCA completo en un canvas (el del podio). */
function carton(img, quien, abajo) {
  const c = Object.assign(document.createElement("canvas"), { width: 648, height: 848 }), x = c.getContext("2d"); x.fillStyle = "#f6e3b4"; x.fillRect(0, 0, 648, 848); for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(150,100,50,${0.03 + Math.random() * 0.05})`; x.beginPath(); x.ellipse(Math.random() * 648, Math.random() * 848, 20 + Math.random() * 70, 8 + Math.random() * 30, Math.random() * 3, 0, 7); x.fill(); } x.strokeStyle = "#4a2a1c"; x.lineWidth = 9; x.strokeRect(20, 20, 608, 808);
  const letra = (s, y, f, col = "#4a2a1c") => { x.fillStyle = col; do x.font = `400 ${f}px 'Lilita One','Arial Black',sans-serif`; while (x.measureText(s).width > 570 && (f -= 3) > 20); x.textAlign = "center"; x.fillText(s, 324, y); }; letra(T("SE BUSCA", "WANTED"), 128, 118); x.fillStyle = "#4a2a1c"; x.fillRect(44, 156, 560, 424); if (img) x.drawImage(img, 0, 0, img.width, img.height, 52, 164, 544, 408); letra(quien, 672, 86); letra(abajo, 778, 88, "#c0322a"); return c;
}
/** El clic: todos se quedan como salieron, se toma la foto de verdad, se ve cuánto le tocó a cada quien y sale el cartel. */
const APARECE = 1250, SEVA = 3150;
function revela(v, t, ms, muestra) {
  const q = v.phase === "foto" ? v.toma : null; if (!q) { if (tomada) { tomada = null; quitaCartel(); } return; } const key = `${muestra}${v.n}.${v.extras}`, e = t - q.t;
  if (tomada?.key !== key) { const b = REGLAS.blanco(q.lugar, v.r), f = mundo.lugares[q.lugar]; tomada = { key, posa: { x: Math.cos(f.a) * (Math.hypot(b.x, b.z) + 6), z: Math.sin(f.a) * (Math.hypot(b.x, b.z) + 6) }, cuadros: 0, visto: new Set(), mejor: q.mejor }; quitaCartel(); return; }
  if (++tomada.cuadros === 2) { const oculta = [foto.root, mio, objetivo, ...guys.flatMap((g) => [g.aro, g.fondo, g.abanico]), ...ESTRELLAS]; tomada.img = mundo.foto(q.lugar, oculta); if (q.mejor >= 0) tomada.img.marca(guys[q.mejor].root.position.clone().add(V(0, 0.82, 0)), color(q.mejor)); if (!muestra) reveladas.set(key, { img: tomada.img, mejor: q.mejor }); if (!muestra && !v.extras) mundo.cuelga(v.n, tomada.img, q.mejor < 0 ? T("¿Y la gente?", "Nobody?") : arroba(q.mejor), q.mejor < 0 ? "" : `+${q.quien[q.mejor].pts}`, T("SE BUSCA", "WANTED")); armaCartel(v, q, tomada.img); }
  const encima = (i, at) => { const b = tags[i].hidden ? null : tags[i].getBoundingClientRect(); return b?.width ? [b.left + b.width / 2, b.top - 14] : at; }, una = (k, at, tarde = 600) => { if (e < at || tomada.visto.has(k)) return false; tomada.visto.add(k); return vivo && e - at < tarde; }, orden = q.quien.map((z, i) => ({ z, i })).filter((o) => o.z).sort((a, b) => a.z.pts - b.z.pts || b.z.d - a.z.d), yo = muestra ? -1 : propio();
  orden.forEach(({ z, i }, k) => { if (!una(`p${i}`, 330 + k * 150)) return; const g = guys[i], at = g.root.position.clone().add(V(0, 1.75, 0)), sobre = encima(i, at), oro = z.v === REGLAS.PUNTOS[0]; if (v.extras) { if (i === q.mejor) { pop(T("¡Esta es!", "That's the one!"), sobre, "oro"); audio.efecto("p5"); } return; } pop(z.pts ? `+${z.pts}` : z.k ? T("¡Tirado!", "Knocked down!") : T("Fuera", "Out"), sobre, z.pts ? (oro ? "oro" : i === yo ? "yo" : "") : "chico", z.pts ? null : "#d8cfe0"); audio.efecto(z.pts ? (oro ? "p5" : z.v === REGLAS.PUNTOS[1] ? "p2" : "p1") : "p0", i === yo || yo < 0 ? 1 : 0.55); if (oro) brillos(at, 26, ["#ffd23a", "#ffffff", "#fff0a0"], { up: 4.4, spread: 2.6, size: 0.36, life: 0.9 }); if (i === yo) navigator.vibrate?.(z.pts ? (oro ? [40, 40, 90] : 40) : 120); });
  if (una("cartel", APARECE, 1500) || (!tomada.puesto && e > APARECE && e < SEVA && tomada.img)) { tomada.puesto = true; $("cartel").hidden = false; $("cartel").className = "llega"; audio.efecto("cartel"); } if (e > SEVA && !$("cartel").hidden && !$("cartel").classList.contains("vete")) { $("cartel").classList.add("vete"); setTimeout(() => $("cartel").classList.contains("vete") && ($("cartel").hidden = true), 240); }
}
function armaCartel(v, q, img) {
  const k = q.mejor, nadie = k < 0, c = $("cartel"); c.style.setProperty("--c", nadie ? "#8a6a42" : color(k)); const foto0 = el("canvas", { width: img.width, height: img.height }); foto0.getContext("2d").drawImage(img, 0, 0);
  c.replaceChildren(el("h3", { textContent: T("SE BUSCA", "WANTED") }), foto0, nadie ? el("b", { className: "quien0", textContent: T("¡Nadie salió!", "Nobody made it!") }) : nombre(k === propio() ? T("¡TÚ!", "YOU!") : arroba(k), true), el("em", { textContent: v.extras ? (nadie ? T("Otra vez", "Again") : T("¡Gana!", "Winner!")) : nadie ? "0" : `+${q.quien[k].pts}` }));
}
const quitaCartel = () => { $("cartel").hidden = true; $("cartel").className = ""; };

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const otra = armada; arma(m.view?.level ?? m.level ?? 2); seats(); if (vivo && otra !== armada) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = `${v.phase}·${v.n}·${v.extras}`; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; base = eco = null; dichos.clear(); suena.clear(); tomada = null; quitaCartel(); for (const g of guys) { g.lejos = true; g.visto = {}; g.root.visible = true; g.fuera = false; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; tags.forEach((t) => t.classList.remove("out")); suena.clear(); if (v.phase === "play") dichos.clear(); if (v.phase === "empate" || v.phase === "intro") for (const g of guys) g.lejos = true;
  if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); } if (v.phase === "empate") mundo.limpia();
  if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Lo que acaba de pasar: se ve y se oye una vez. Con tantos golpes, los letreros solo salen de vez en cuando. */
const avisado = { big: 0, pop: 0 };
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio();
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key)) continue; dichos.add(key); if (!vivo || t - h.t > 1100) continue; const mia = h.i === yo || h.j === yo, k = mia || yo < 0 ? 1 : 0.4, at = h.x === undefined ? null : V(h.x, 0.9, h.z);
    if (h.h === "aire") {
      audio.efecto("abanica", k * 0.9); const p = v.players[h.i], o = REGLAS.donde(p, t, v.r), j = p.w?.v < 0 && h.i === yo ? v.players.findIndex((q, j) => j !== h.i && enJuego(q) && t < q.inm && !REGLAS.tirado(q, t) && REGLAS.lejos(REGLAS.donde(q, t, v.r), o) < REGLAS.ALCANCE) : -1;
      if (j >= 0) { mundo.onda(guys[j].root.position, { r: 1.5, vida: 0.35 }); audio.efecto("rebota"); } // apenas se paró: se ve que no fue falla tuya
    }
    if (h.h === "pega") { mundo.dibujo("pega", at, { de: 0.7, a: 2.3, vida: 0.27, detras: false }); mundo.humo(at.clone().setY(0.3), 4, { size: 0.7, spread: 1.6, vida: 0.45 }); audio.efecto("golpe", k); guys[h.j].cara("ouch", 0.9); brillos(at, 10, ["#ffffff", "#ffe04a"], { up: 3.5, spread: 3, size: 0.32, life: 0.5 }); if (h.j === yo && t - avisado.big > 1900) { avisado.big = t; big(T(`¡${arroba(h.i)} te empujó!`, `${arroba(h.i)} shoved you!`), 0.9, true); } if (mia) { shake = Math.max(shake, h.j === yo ? 1 : 0.55); navigator.vibrate?.(h.j === yo ? [90, 40, 140] : 40); if (h.i === yo && t - avisado.pop > 1900 && (avisado.pop = t)) pop(T("¡Fuera de aquí!", "Outta here!"), at.clone().setY(1.9), "yo"); } }
    if (h.h === "vuelve") { mundo.humo(at ?? guys[h.i].root.position, 6, { size: 0.9 }); audio.efecto("regresa"); }
  }
}

// ---------- Mover y empujar ----------
let rumboD = -1, pegaYa = 0, mandado = 0;
function manda(t, g) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g: 1 } : {}) }; if (g && eco?.phase === "play") { const v = REGLAS.apunta(eco, me(), t, rumboD); if (v >= 0) m.v = v; } mandado = performance.now(); if (ensayo) { R.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(R.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: manda lo que cambió. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || t >= (v.clic ?? v.until) || !enJuego(p) || ended) { pegaYa = 0; return; } const ms = performance.now();
  if (pegaYa) { if (REGLAS.puedePegar(p, t)) { pegaYa = 0; return manda(t, true); } if (ms - pegaYa > 420) pegaYa = 0; } if (rumboD !== p.d && ms - mandado > (rumboD < 0 ? 25 : 70)) manda(t, false);
}
const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: la plaza solo para ti, con fotos de verdad. */
function practica() {
  if (me() < 0 || MIRA) return; const t = now(); ensayo = REGLAS.create(room.seats.length, (Math.random() * 2 ** 32) >>> 0, t - REGLAS.INTRO, { level: Math.min(2, room.level ?? 2) }); ensayo.r = plaza; ensayo.players.forEach((p, i) => { if (i !== me()) p.in = p.juega = false; }); REGLAS.advance(ensayo, t); olvida(); deLaSala(copia(R.view(ensayo)));
}
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Set();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() { const va = propio() >= 0 && !ended && u === null; $("pad").hidden = !va; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr · <kbd>Espacio</kbd> empujar", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run · <kbd>Space</kbd> shove"); if (va && !palo.puesta) palo.reposo(); }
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
/** Tomas (ms desde que empieza): la plaza con el nombre · Attachan (y la tapa de su lente) · una foto de muestra y 3, 2, 1. */
const E = { attachan: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.attachan }, MFIN = 6700, entra = crearEntrada(); let u = null;
/** La muestra es una foto de verdad con las mismas reglas: uno llega al centro, el otro lo empuja y se queda con su lugar. */
const muestra = { s: null, m: 0, a: 0, b: 1, q: [], paso: 0 };
function guion(m) {
  const n = guys.length, M = muestra; if (!M.s || m < M.m) {
    M.a = 0; M.b = 1; M.q = guys.map(() => 0); M.m = 0; M.paso = 0; const s = (M.s = REGLAS.create(n, 1, 0, { level: 2 })); Object.assign(s, { r: plaza, phase: "play", at: 0, n: 1, ya: 0, wait: 0, until: 1e9, latido: 1e9, lugar: 0, salta: 0, plan: { clic: 4500, grito: 3500, brinca: null } }); const c = REGLAS.blanco(0, plaza); M.P = (a, b) => ({ x: c.x + a, z: c.z + b }); [[-2.6, 3.1], [3.2, 2.2], [-3.6, 0.6], [1.2, 4.4]].forEach((p, i) => s.players[i] && Object.assign(s.players[i], M.P(...p), { t: 0, inm: 0, f: 24 }));
  }
  const s = M.s; while (M.m < m) {
    const t = M.m; if (s.phase === "play") {
      const A = s.players[M.a], B = s.players[M.b], oa = REGLAS.donde(A, t, plaza), ob = REGLAS.donde(B, t, plaza), listo = A.k !== null, metas = [t < 500 ? null : !listo ? M.P(0, 0) : M.P(-1.05, 0.35), t < 900 ? null : listo ? M.P(0, 0) : t < 2300 ? M.P(1.55, 0.7) : oa, t < 1300 ? null : M.P(-1.3, -0.95), t < 1500 ? null : M.P(0.7, 1.75)]; M.paso = t < 2300 ? 0 : t < 3500 ? 1 : 2;
      s.players.forEach((p, i) => { const o = REGLAS.donde(p, t, plaza), q = metas[i], g = i === M.b && t >= 2350 && !listo && Math.hypot(oa.x - ob.x, oa.z - ob.z) < 1.5, d = !q || Math.hypot(q.x - o.x, q.z - o.z) < 0.16 ? -1 : REGLAS.rumbo(q.x - o.x, q.z - o.z); if (d !== p.d || g) REGLAS.forma(s, { i, q: ++M.q[i], t: t + 1, d, ...(g ? { g: 1 } : {}) }); });
    } else M.paso = 3;
    M.m += REGLAS.PASO; while (s.phase === "play" && REGLAS.wakeAt(s) <= M.m) REGLAS.advance(s, M.m); if (s.phase === "play") REGLAS.cuenta(s, M.m); else s.until = 1e9;
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.attachan - 80, chico: T("La foto de", "The"), grande: T("SE BUSCA", "WANTED photo") }, fichas: [{ de: E.attachan + 180, a: E.muestra - 80, chico: T("Fotógrafo de la Marina", "Marine photographer"), grande: "Attachan" }] });
  if (entra.pasa("at", u, E.attachan)) entra.destello("#ffffff", 0.5); if (entra.pasa("mudo", u, E.attachan + 1250)) { audio.efecto("clicmudo"); foto.dispara = performance.now(); }
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#fff6d8", 0.5); dichos.clear(); for (const g of guys) g.lejos = true; foto.l = -1; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); for (const g of guys) g.lejos = true; mundo.limpia(); tomada = null; quitaCartel(); view = null; foto.l = -1; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2100 + k * 700)) { big(String(3 - k), 0.65); audio.efecto("cuenta"); }
}

// ---------- La gente ----------
const cabeza = (g, alto = 1.6, out = V()) => out.copy(g.root.position).setY(g.root.position.y + alto), ESTRELLAS = [];
function estrella(k, pos, a) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.scale.setScalar(0.28); s.renderOrder = 10; scene.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.62, pos.y + 1.66 + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.4); }
const GOLPEA = 260, POSES = [["cheer", "happy"], ["wave", "wink"], ["stand", "cat"], ["dance", "happy"]];
/** Donde se paran los que nomás ven (la práctica y el desempate): entre dos cajones. */
const orilla = (i) => { const a = REGLAS.angulo(i + 0.5), r = plaza + 0.75; return V(Math.cos(a) * r, 0, Math.sin(a) * r); };
function gente(v, t0, ms, dt) {
  let mareos = 0; const top = Math.max(...v.players.map((p) => p.score)), yo = propio(), toma = v.phase === "foto" ? v.toma : null, clic = toma?.t ?? v.clic, hielo = clic !== null && t0 >= clic, t = hielo ? clic + Math.max(0, t0 - clic - APARECE) : t0; // con el clic todo se congela, también quien va volando
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo && u === null, pos = g.root.position; vacia(g); if (!p.in && v.sac && (v.sac.a === i || v.sac.b === i)) return; // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = (p.in || !p.juega) && !(u !== null && u >= E.attachan && u < E.muestra); if (p.in && g.fuera) { g.fuera = false; g.lejos = true; } if (!g.root.visible) return;
    if (u !== null && u < E.attachan) { pos.set([-1.5, 1.5, -3.05, 3.05][i], 0, -plaza + 0.9); g.root.rotation.set(0, -pos.x * 0.07, 0); g.anima(["cheer", "wave", "dance", "cheer"][i]); g.cara("happy"); g.lejos = true; return g.update(dt); } // la primera toma: todos saludando junto al fotógrafo
    if (!p.in) { pos.copy(orilla(i)); g.root.rotation.set(0, Math.atan2(-pos.x, -pos.z), 0); g.anima(ensayo ? "idle" : "cheer"); g.cara("open"); g.lejos = true; return g.update(dt); }
    const at = toma?.quien[i] && t0 < clic + APARECE ? toma.quien[i] : REGLAS.donde(p, t, v.r), vuela = p.k && t < p.k.u && (v.phase === "play" || toma);
    if (vuela) {
      const w = volar(g, p.k, t, hielo && t0 < clic + APARECE ? 0 : dt, REGLAS.VUELO), e = w.e, quieto0 = hielo && t0 < clic + APARECE; g.giro = Math.atan2(p.k.x0 - p.k.x1, p.k.z0 - p.k.z1); g.lejos = false;
      if (e < 1) { pos.y = Math.sin(PI * clamp(e)) * 1.5; g.root.rotation.set(0, g.giro, 0); g.root.rotateX(-e * 6.283); g.anima("panic"); g.cara("ouch", 0.3); g.update(quieto0 ? 0 : dt); if (ms > g.puff && !calm && !quieto0) { g.puff = ms + 45; mundo.humo(pos.clone().setY(pos.y + 0.5), 1, { size: 0.55, up: 0.2, spread: 0.2, vida: 0.5, cerca: 0.1 }); } g.visto.cayo = false; return; }
      if (!g.visto.cayo) { g.visto.cayo = true; mundo.humo(V(at.x, 0.1, at.z), 5, { size: 0.8, up: 0.7, spread: 1.4, vida: 0.45 }); audio.efecto("cae", own || yo < 0 ? 1 : 0.4); }
      pos.y = 0; g.root.rotation.set(0, corre(g.root.rotation.y, tomada ? mira(tomada.posa, pos) : 0.3, Math.min(1, dt * 8)), 0); g.anima("sit"); g.cara("stars"); if (mareos < 12) for (let k = 0; k < 3; k++) estrella(mareos++, pos, ms / 260 + (k * TAU) / 3); g.update(dt); return;
    }
    g.vuelo = null; const camina = v.phase === "play" && !hielo && p.d >= 0 && t > p.t && !paused(), h = hacia(p.f), pega = p.w && t >= p.w.a && t - p.w.a < GOLPEA && v.phase === "play"; if (g.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 5) { pos.set(at.x, 0, at.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); }
    acercar(pos, at, dt, own ? 30 : 15, REGLAS.VEL); pos.y = pos.y > 0.02 ? pos.y * Math.exp(-dt * 14) : 0; let anim = "idle", cara = "open", giro = Math.atan2(h.x, h.z), rapido = 16;
    const z = toma?.quien[i]; if (hielo) { giro = tomada ? mira(tomada.posa, pos) : giro; rapido = 60; [anim, cara] = !z ? ["stand", "open"] : z.v === REGLAS.PUNTOS[0] || (v.extras && i === toma.mejor) ? POSES[0] : z.v ? POSES[1 + (i % 2)] : t0 < clic + 500 ? ["stand", "ouch"] : ["stand", "cry"]; }
    else if (v.phase === "fin") { const va = p.score === top && top > 0; anim = va ? "dance" : "stand"; cara = va ? "happy" : "cry"; giro = 0; } else if (camina) { anim = "run"; cara = "open"; if (ms > g.puff) { g.puff = ms + 190; mundo.humo(V(pos.x - h.x * 0.3, 0.05, pos.z - h.z * 0.3), 1, { size: 0.32, up: 0.4, spread: 0.3, vida: 0.32, cerca: 0.06, alpha: 0.8 }); } }
    else if (u !== null && u < E.muestra) anim = "cheer"; else if (v.phase === "play" && REGLAS.vale(REGLAS.lejos(at, REGLAS.blanco(REGLAS.lugarEn(v, t), v.r)))) { const f = mundo.lugares[REGLAS.lugarEn(v, t)]; giro = Math.atan2(f.x - pos.x, f.z - pos.z); rapido = 7; anim = "stand"; cara = v.grito !== null && t > v.grito ? "happy" : "cat"; } // ya en el blanco: posa
    if (pega) giro = Math.atan2(h.x, h.z); g.giro = corre(g.giro, giro, Math.min(1, dt * (pega ? 40 : rapido))); g.root.rotation.set(camina ? 0.1 : 0, g.giro, 0, "YXZ"); g.anima(anim); g.cara(cara); g.update(hielo && t0 < clic + 260 && anim !== "cheer" ? dt * 0.3 : dt);
    if (pega) { const w = (t - p.w.a) / GOLPEA, k = w < 0.2 ? suave(w / 0.2) : 1 - suave((w - 0.45) / 0.55); g.root.rotation.x = 0.42 * k; pos.y = 0.12 * k; turn(g, "spine", X, 0.3 * k); turn(g, "upperL", X, -1.5 * k); turn(g, "upperR", X, -1.5 * k); turn(g, "upperL", Y, -0.35 * k); turn(g, "upperR", Y, 0.35 * k); }
    if (v.phase === "play" && !hielo && p.w && t >= p.w.a && t - p.w.a < 210) { const w = (t - p.w.a) / 210, a = g.abanico; a.visible = true; a.position.set(pos.x, 0.05, pos.z); a.rotation.y = Math.atan2(-h.z, h.x); a.scale.setScalar(0.55 + 0.45 * suave(w / 0.3)); a.material.opacity = 0.62 * (1 - w * w); }
    if (v.phase === "play" && u === null) { const nuevo = t < p.inm; g.fondo.visible = g.aro.visible = true; g.aro.position.x = g.fondo.position.x = pos.x; g.aro.position.z = g.fondo.position.z = pos.z; g.aro.material.opacity = nuevo ? 0.35 + Math.abs(Math.sin(ms / 70)) * 0.65 : 1; if (nuevo && p.k && !calm && !hielo) prende(g, ms % 130 > 45); } // parpadea mientras nadie le puede dar
  });
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}
const mira = (a, pos) => Math.atan2(a.x - pos.x, a.z - pos.z);
/** Alguien se sacrifica: todos aparecen juntos y de frente en el centro; al acabar, cada quien sigue donde iba. */
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); for (const g of guys) g.lejos = true; view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (enJuego(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; for (const e of ESTRELLAS) e.visible = false; }
  mundo.apunta(null); rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i); vacia(g); if (nueva) { g.root.position.set(n < 0 ? 0 : (n - (rivales.length - 1) / 2) * 1.75, 0, n < 0 ? 3.5 : 0); g.root.rotation.set(0, 0, 0); } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.update(dt); } });
}

// ---------- Attachan ----------
function fotografo(v, t, ms, dt) {
  const g = foto, c = g.camara, pos = g.root.position; let anim = "idle", cara = "open", giro = g.giro ?? 0, alza = 0; const tapa = c.userData.tapa;
  if (g.l === -2) { anim = "stand"; cara = "happy"; alza = 1; } else {
    const l = u !== null && u < E.muestra ? 0 : v ? (v.phase === "foto" && v.toma ? v.toma.lugar : REGLAS.lugarEn(v, t)) : 0, s = mundo.lugares[l]; if (g.l !== l) { const nuevo = g.l < 0; g.j = nuevo ? null : { x: pos.x, z: pos.z, a: ms }; g.l = l; if (nuevo) pos.set(s.x, s.y, s.z); else if (vivo) { audio.efecto("brinca"); mundo.humo(pos.clone(), 5, { size: 0.8 }); } }
    giro = Math.atan2(-s.x, -s.z); if (g.j) { const k = (ms - g.j.a) / 430; if (k >= 1) { g.j = null; pos.set(s.x, s.y, s.z); mundo.humo(pos.clone(), 6, { size: 0.8 }); mundo.onda(s, { r: 1.6, color: "#fff2b8" }); audio.efecto("planta"); } else { pos.set(mix(g.j.x, s.x, k), s.y + Math.sin(PI * k) * 2.6, mix(g.j.z, s.z, k)); anim = "fly"; cara = "happy"; } }
    const gritoM = v?.phase === "play" && v.grito !== null && t >= v.grito;
    if (u !== null && u >= E.attachan && u < E.muestra) { const m = u - E.attachan; alza = suave((m - 550) / 250) * (1 - suave((m - 1500) / 200)); tapa.visible = m < 1750; if (m >= 1500) { const q = clamp((m - 1500) / 420); tapa.position.set(0, -q * q * 1.4, 0.47 + q * 0.35); tapa.rotation.x = q * 7; anim = "panic"; cara = "ouch"; } else { cara = "happy"; anim = m < 550 ? "wave" : "stand"; } if (m > 180 && m < 1250) globo("at", T("¡Fuegoooo!", "Fireeee!"), cabeza(g, 2.5), "grande"); if (m >= 1550) globo("at", T("¡La tapa del lente!", "The lens cap!"), cabeza(g, 2.5), "grande"); } else { tapa.visible = false; tapa.position.set(0, 0, 0.47); tapa.rotation.x = 0; }
    if (gritoM) { alza = 1; anim = "stand"; cara = "happy"; if (v.clic === null || t < v.clic) globo("fu", T("¡Fuego!", "Fire!"), cabeza(g, 2.35), "grande fuego"); } else if (v?.phase === "foto") { const q = t - v.toma.t; alza = q < 700 ? 1 : 0; anim = q < 700 ? "stand" : v.toma.mejor < 0 ? "panic" : "cheer"; cara = v.toma.mejor < 0 ? "ouch" : "happy"; } else if (v?.phase === "fin" || v?.phase === "over") { anim = "cheer"; cara = "happy"; } else if (v?.phase === "play" && v.brinca && t >= v.brinca.t && t < v.brinca.t + 1300) globo("aca", T("¡Mejor de acá!", "Better from here!"), cabeza(g, 2.35));
  }
  g.alza += (alza - g.alza) * Math.min(1, dt * 16); g.giro = giro; g.root.rotation.y = corre(g.root.rotation.y, giro, Math.min(1, dt * 14)); const tiro = clamp((ms - (g.dispara ?? -9e9)) / 170); g.anima(anim); g.cara(cara); g.update(dt); const a = g.alza; c.position.set(0, mix(0.42, 1.06, a), mix(0.62, 0.86, a) - (1 - tiro) * 0.14); c.rotation.x = mix(0.18, -0.02, a); c.scale.setScalar(1 + (1 - tiro) * 0.12); if (anim !== "panic" && anim !== "fly" && anim !== "wave") { for (const [b, s] of [["upperL", 1], ["upperR", -1]]) { turn(g, b, X, mix(-1.05, -1.75, a)); turn(g, b, Y, s * -0.35); } turn(g, "foreL", Z, 0.55); turn(g, "foreR", Z, -0.55); }
}
/** El clic: el flash y el sonido, una vez. */
function flashazo(v, t, ms) {
  const c = v.phase === "foto" ? v.toma.t : v.phase === "play" ? v.clic : null; if (c === null || t < c) return; const key = `f${u !== null ? "m" : ""}${v.n}.${v.extras}`; if (dichos.has(key)) return; dichos.add(key); if (!vivo || t - c > 900) return;
  foto.dispara = ms; audio.efecto("clic"); entra.destello("#ffffff", 0.92); const f = mundo.lugares[REGLAS.lugarEn(v, c)], p = V(f.x * 0.9, f.y + 1.5, f.z * 0.9); mundo.dibujo("flash", p, { de: 1.2, a: 4.6, vida: 0.3, detras: false }); shake = Math.max(shake, 0.55); navigator.vibrate?.(30);
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
const lider = (v) => { const top = Math.max(...v.players.map((p) => p.score)), van = v.players.flatMap((p, i) => (p.score === top ? [i] : [])); return { top, van }; };
function toma(v, t) {
  if (ended) return { x: -0.42, y: 3.05, z: 0.5, w: 7.3, h: 6.9, tilt: 0.1, dist: 15, e: 9 }; const f = v && sacri.foco(), k = ancho();
  if (f) return f.de === "a" ? { x: 0, y: 1.1, z: 2.8, w: 4.3, h: 4.2, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { x: 0, y: 0.9, z: 1.3, w: 5.4, h: 5, tilt: 0.44, dist: 14, e: 9 } : { x: 0, y: 2, z: 0, w: 5.4, h: 5.2, tilt: 0.16, dist: 14, e: 7 };
  const todo = { x: 0, y: 0.5, z: -1.05, w: plaza * 2 + mix(3, 5, k), h: plaza * 1.66 + 4.3, tilt: mix(0.92, 0.88, k), dist: 30, e: 5 }; if (!v) return todo;
  if (v.phase === "fin") { const { van } = lider(v); if (van.length > 1) return todo; const p = guys[van[0]].root.position; return { x: p.x, y: 0.9, z: p.z, w: 6.6, h: 6.2, tilt: 0.5, dist: 18, e: 4 }; }
  if (v.phase === "foto" || (v.clic !== null && t >= v.clic)) { const q = v.phase === "foto" ? v.toma.lugar : REGLAS.lugarEn(v, t), b = REGLAS.blanco(q, v.r); return { ...todo, x: b.x * 0.75, z: b.z * 0.75 - 0.9, w: mix(8.6, 13, k), h: 8.6, e: 6 }; }
  const p = me() >= 0 && enJuego(v.players[me()]) && u === null ? guys[me()].root.position : null; return p ? { ...todo, x: p.x * 0.07, z: todo.z + p.z * 0.07 } : todo;
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.attachan) { const q = calm ? 0.7 : paso(u, 0, E.attachan); return { x: 1.4 - q * 1.4, y: 3.9 - q * 1.6, z: -plaza - 3 + q * 3, w: mix(12, 19, k) - q, h: 11.5 - q * 1.5, tilt: 0.14 + q * 0.2, yaw: calm ? 0 : 0.42 - q * 0.42, dist: 27, ...libre }; }
  if (u < E.muestra) { const q = calm ? 0.6 : paso(u, E.attachan, E.muestra), p = mundo.lugares[0]; return { x: p.x, y: p.y + 1.35, z: p.z, w: 4.9 - q * 0.7, h: 4.7 - q * 0.6, tilt: 0.08, yaw: calm ? 0 : -0.34 + q * 0.42, dist: 12, ...libre }; }
  const c = REGLAS.blanco(0, plaza); return { x: c.x, y: 0.8, z: c.z + 0.5, w: mix(8.4, 14, k), h: mix(7.4, 7.6, k), tilt: 0.78, yaw: 0, dist: 24 };
}
const raiz = document.documentElement.style; let topes = ""; const pone = (b) => { const k = String(b); if (k === topes) return; topes = k; raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")); if (marca) pone(wide ? 70 : Math.round(marca.bottom) + 8);
  const free = { top: ended ? 24 : esp ? (wide ? 8 : esp.bottom + 6) : wide ? 10 : marca ? marca.bottom + 4 : 120, bottom: pnl && !wide ? H - pnl.top + 74 : ended ? 60 : wide ? 10 : !$("pad").hidden ? 158 : 24, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  const goal = { yaw: 0, ...free, ...toma(v, t) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.15, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H); pintaGlobos();
}
/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mute", "sacri"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i]; g.hidden = cine || !w.root.visible; if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: -w.podio.y }); return; }
    const [x, y] = project(cam.set(o.x, Math.max(0, o.y) + 1.95, o.z)), a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 60) { g.hidden = true; return; } lista.push({ g, own: i === me(), x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: y - h, w: a, h, orden: i === me() ? 0 : 1 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!q.podio) { for (let n = 0; n < 6; n++) { const o = choca(); if (!o) break; q.y = o.y - q.h - 4; } const tope = techo(q.x, q.w); if (q.y < tope) { q.y = tope; for (let n = 0; n < 6; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } } }
    else for (let n = 0; n < 4; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 3; }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: la suma de sus fotos. Al terminar es EXACTAMENTE el resultado. */
function marcador(v, t) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; document.body.classList.toggle("lado", on); if (!on) return; const { top, van } = lider(v), guarda = v.phase === "foto" && t - v.toma.t < 700;
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, antes = Number(n.textContent), va = p.score - (guarda ? (v.toma.quien[i]?.pts ?? 0) : 0); if (antes !== va) { pon(n, String(va)); n.className = ""; void n.offsetWidth; n.className = va > antes ? "sube" : ""; } f.classList.toggle("va", !guarda && top > 0 && van.length === 1 && van[0] === i); f.classList.toggle("mira", !p.juega || (!p.in && v.phase === "play")); });
}
function script(v, t) {
  marcador(v, t); if (!v || ended) return; const own = v.players[propio()], e = t - v.at, cual = v.extras ? T("Foto de desempate", "Tiebreaker photo") : T(`Foto ${v.n} de ${REGLAS.FOTOS}`, `Photo ${v.n} of ${REGLAS.FOTOS}`) + (REGLAS.doble(v) ? T(" · vale doble", " · double points") : ""); if (ensayo) return; if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  if (v.phase === "intro") { const p = muestra.paso; return say(u < E.muestra ? "" : u > E.muestra + MFIN ? T("¡Más puntos gana!", "Most points wins!") : [T("Corre al centro del blanco", "Run to the center of the target"), T("¡Empuja a quien te estorbe!", "Shove whoever's in your way!"), T("«¡Fuego!» y dispara… quién sabe cuándo", "“Fire!” and then he shoots… who knows when"), T("¡Saliste en el cartel!", "You made the poster!")][p], u > E.muestra + MFIN ? T("Son 7 fotos y la última vale doble", "7 photos, and the last one counts double") : ["", T("Empuja las veces que quieras", "Shove as much as you want"), "", T("Centro 5 · en medio 2 · afuera 1", "Center 5 · middle 2 · outside 1")][p]); }
  if (v.phase === "empate") { if (al("empate", e, 60)) { big(T("¡Empate!", "It's a tie!"), 1.5); audio.efecto("doble"); audio.ponte("doble"); } const f = Math.ceil((v.until - t) / 1000); if (f !== countdown && f <= 2 && f > 0) { big(String(f), 0.8); audio.efecto("cuenta"); } countdown = f; return say(T("Una foto más", "One more photo"), T("Gana quien quede más cerca", "Closest to the center wins")); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), cual); }
    const x2 = REGLAS.doble(v) || v.extras > 0; if (!suena.has("m")) { suena.add("m"); audio.ponte(x2 ? "doble" : "plaza"); audio.volumen(0.3); } if (al("ya", e, 0, 1200)) { if (v.extras) big(T("¡Al centro!", "To the center!"), 1); else if (REGLAS.doble(v)) { big(T("¡La última vale doble!", "Last one's double!"), 1.7); audio.efecto("doble"); } else if (v.n === 1) { big(T("¡A posar!", "Strike a pose!"), 1); audio.efecto("ya"); } }
    if (v.grito !== null && al("grito", t - v.grito)) audio.efecto("fuego"); if (v.clic !== null && t >= v.clic) return say(T("¡Clic!", "Click!"), cual); if (own && !own.in) return say(own.juega ? (sacri.mirando() ?? T("Mirando…", "Watching…")) : T("Mirando el desempate", "Watching the tiebreaker"), cual);
    if (own && REGLAS.tirado(own, t)) return say(T("¡Levántate!", "Get up!"), cual); const d = own ? REGLAS.vale(REGLAS.lejos(REGLAS.donde(own, t, v.r), REGLAS.blanco(REGLAS.lugarEn(v, t), v.r))) * (REGLAS.doble(v) ? 2 : 1) : -1, ya = v.grito !== null && t >= v.grito;
    return say(!own ? (ya ? T("¡Va la foto!", "Here comes the photo!") : T("Todos quieren el centro", "Everyone wants the center")) : v.extras ? (d === REGLAS.PUNTOS[0] ? T("¡Quédate ahí!", "Stay there!") : T("¡Más cerca del centro!", "Closer to the center!")) : d ? T(`Aquí ganas ${d}`, `You'd get ${d} here`) : T("¡Entra al blanco!", "Get on the target!"), cual);
  }
  if (v.phase === "foto") { const m = v.toma.mejor; return say(m < 0 ? T("¡Nadie salió!", "Nobody made it!") : m === propio() ? T("¡Saliste en el cartel!", "You made the poster!") : arroba(m), T("La mejor de esta foto", "Best in this photo")); }
  if (v.phase === "fin") { const { top, van } = lider(v); if (al("fin", e)) { audio.ponte("nada"); audio.efecto("fin"); big(van.length === 1 && van[0] === propio() ? T("¡Ganaste!", "You won!") : T("¡Se acabó!", "It's over!"), 1.6); if (van.length === 1) { const p = guys[van[0]].root.position; for (let k = 0; k < 5; k++) setTimeout(() => brillos(p.clone().setY(2.1), 20, CONFETI, { up: 5, spread: 3, size: 0.36, life: 1.3 }), 500 + k * 380); } } return say(van.length > 1 ? T("¡Quedaron iguales!", "Dead even!") : arroba(van[0]), T(`Más puntos: ${top}`, `Most points: ${top}`)); }
}
/** Tu círculo, a quién alcanzas y el botón. */
function guia(v, t, ms) {
  const p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !ended && !paused() && enJuego(p) && u === null && (v.clic === null || t < v.clic), libre = va && !REGLAS.tirado(p, t), pos = guys[me()]?.root.position; mio.visible = Boolean(libre); if (libre) mio.position.set(pos.x, 0.044, pos.z); let who = libre ? REGLAS.alcance(v, me(), t) : -1; if (who >= 0 && REGLAS.tirado(v.players[who], t)) who = -1; objetivo.visible = who >= 0; if (who >= 0) { const q = guys[who].root.position; objetivo.position.set(q.x, 0.046, q.z); objetivo.scale.setScalar(1 + Math.sin(ms / 90) * 0.08); }
  if (v?.phase === "play" && !ensayo && v.n > 1) $("teclas").hidden = true; const b = $("pega"); b.classList.toggle("ya", who >= 0); b.classList.toggle("no", !libre);
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = false; while ((w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; if (ensayo.phase === "fin" || ensayo.phase === "empate") { practica(); break; } } if (hubo && ensayo) deLaSala(copia(R.view(ensayo))); }
  let t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null, [w, h] = mv ? [mv, m] : [v, t]; script(v, t); reune(room.pausedAt ? 0 : dt);
  if (v && !paused()) {
    if (!ended) { const blanco = w.phase === "play" || w.phase === "foto"; mundo.apunta(blanco ? (w.phase === "foto" ? w.toma.lugar : REGLAS.lugarEn(w, h)) : w.phase === "empate" ? w.lugar : null, ms, { que: w.extras ? 2 : REGLAS.doble(w) ? 1 : 0, alerta: w.phase === "play" && w.grito !== null && h >= w.grito }); novedades(w, h, mv ? "m" : ""); flashazo(w, h, ms); gente(w, h, ms, dt); revela(w, h, ms, mv ? "m" : ""); } else guys.forEach((g) => g.update(dt));
  } else if (!v) { mundo.apunta(null); guys.forEach((g, i) => { g.root.position.copy(orilla(i)); g.root.rotation.y = Math.atan2(-g.root.position.x, -g.root.position.z); g.anima("idle"); g.update(dt); }); }
  frameCamera(dt, v, t); guia(v, t, ms); fotografo(w, h, ms, dt * (room.pausedAt ? 0.3 : 1)); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() {
  estrella(0, V(), 0); mundo.dibujo("humo", V(0, 1, 0)); stage.encuadre({ at: V(0, 1, 0), width: plaza * 2 + 6, height: 16, dist: 34 }, { top: 0, bottom: 0, left: 0, right: 0 }); camera.position.set(0, 27, 20); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); await stage.calienta(crew, [foto, ...guys], mundo.dibujos); mundo.foto(0); mundo.foto(2); ESTRELLAS[0].visible = false; mundo.limpia(); view = null;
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
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, get foto() { return foto; }, get mios() { return mios; }, get tomada() { return tomada; }, set ritmo(k) { hora(); ritmo = k; } };
