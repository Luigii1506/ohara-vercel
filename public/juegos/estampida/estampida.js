// «La estampida de los dugongos»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en estampida-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&g=2][&lado=1][&lag=160][&bucle=1][&ya=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres)
// Palanca (o WASD / flechas) y un solo botón: Empujar (Espacio). La cámara no se mueve y se ve todo el muelle, como en el original: hay que ver venir los huecos. Parado (teléfono, OBS) la
// manada viene de arriba hacia ti; acostado, de derecha a izquierda. Con «Siempre de lado» (Studio → Juegos → Reglas; `room.lado`) es de derecha a izquierda en
// todas las pantallas: en OBS se ve así en su misma ventana y en un teléfono se juega acostado aunque lo traigan parado (../motor/acostado.js).
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso lo tuyo se ve al instante. Una caída solo se anuncia
// cuando la sala ya la dijo o ya pasó `SEGURO`; mientras, quien se cae ya va en el aire.
import * as THREE from "three";
import * as REGLAS from "./estampida-reglas.js";
import * as audio from "./estampida-audio.js";
import { crearBot, crearBots } from "./estampida-bot.js";
import { acuesta } from "../motor/acostado.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { acercar } from "../motor/golpe.js";
import { calm, crearEscena } from "../motor/escena.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { AGUA, crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
const CONFETI = ["#ffc53a", "#ff6a4a", "#3fc6d0", "#7adf7a", "#ffffff"];
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62, { hacia, dePie } = REGLAS, FIN_Z = REGLAS.FIN_Z;
/** La forma de la pantalla. Acostada se ve de lado, como el original: la manada va de derecha a izquierda. */
const ancha = () => innerWidth / innerHeight > 1.15;
/** ¿Se ve de lado? Siempre en una pantalla acostada; parada (OBS), solo si Ohara lo prendió (dueño 2026-12-29). Es pura cámara y palanca: las reglas no se enteran. */
const deLado = () => ancha() || Boolean(room?.lado); /** De lado en una ventana parada (OBS): el río se ve angosto y los que flotan van más cerca. */ const angosta = () => deLado() && !ancha();
let mundo, crew, luffy, guys = [], podio = [], objetivo, shake = 0;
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
function cuenta(t) {
  if (!base) return null;
  if (!eco) { const { bola, ...lo } = base; eco = structuredClone(lo); eco.bola = bola; if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } // la manada no se copia: nadie la cambia y así no se vuelve a contar
  if (eco.phase === "play") R.cuenta(eco, t); return eco;
}
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };
/** Las caídas que se calcularon aquí se anuncian hasta que la sala las confirma (o ya pasó `SEGURO`): por un tirón del internet a lo mejor alcanzó a quitarse. */
const SEGURO = 260, seguro = (h, t, muestra) => muestra || ensayo || t - h.t >= SEGURO || Boolean(base?.hechos.some((q) => q.key === h.key));

// ---------- La gente ----------
function muneco(g, i) {
  g.root.scale.setScalar(SIZE); g.sombra = mundo.sombra(0.5); g.disco = mundo.disco(color(i)); g.flota = mundo.crearFlotador(color(i)); scene.add(g.root, g.sombra, g.disco);
  return Object.assign(g, { i, giro: 0, puff: 0, lejos: true, visto: {} });
}
const quita = (g) => scene.remove(g.root, g.sombra, g.disco, g.flota), vacia = (g) => { g.sombra.visible = g.disco.visible = g.flota.visible = false; };
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) quita(g); for (const id of ["tags", "marca"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null; $("marca").className = `m${room.seats.length}`;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: TRAJES.discipulo.ropa, traje: s.traje }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name), el("span")); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
}
/** El muelle se arma con su tamaño (con más de 4 personas es más ancho). Si Ohara cambia la mesa mientras esperan, se quita el anterior. */
let armada = 0, base0 = null;
function arma(n) {
  const w = REGLAS.ancho(n); if (w === armada) return; if (armada) { for (const o of [...scene.children]) if (!base0.has(o) && !o.userData.fijo) scene.remove(o); seats.key = ""; ESTRELLAS.length = 0; } else base0 = new Set(scene.children); armada = w; mundo = crearMundo(stage, w);
  luffy = crew.crear({ color: COLORES[0], ropa: TRAJES.luffy.ropa }); luffy.root.scale.setScalar(1.25); luffy.root.position.copy(mundo.luffy); scene.add(luffy.root); const s = mundo.sombra(0.95); s.position.copy(mundo.luffy).setY(mundo.luffy.y + 0.02); scene.add(s);
  objetivo = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.76, 44).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: "#ffe04a", transparent: true, opacity: 0.95, depthWrite: false })); objetivo.visible = false; objetivo.renderOrder = 2; scene.add(objetivo);
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").classList.toggle("largo", text.length > 24); $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("medio", eco?.phase === "play" && !/^\d$/.test(text)); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 14) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techoAlto() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techoAlto = () => ($("marca").hidden || document.documentElement.classList.contains("cine") ? 8 : ancha() && innerHeight <= 480 ? 42 : $("marca").getBoundingClientRect().bottom);
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan en la ronda que sigue. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["de esta ronda", "for this round"], regreso: () => T("Regresas en la siguiente ronda", "You're back next round"), suelta: (i) => vacia(guys[i]), esconde: (i) => { vacia(guys[i]); if (i === me()) objetivo.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Que la manada no te tire al río: métete en los huecos. También puedes empujar a los demás. Practica mientras empieza.", "Don't let the herd shove you into the river: slip through the gaps. You can push the others too. Practice while you wait.") })] : []));
}
/** El coro del final: dugongos festejando atrás y a los lados del podio. */
const CORO = Array.from({ length: 26 }, (_, i) => { const f = i < 10 ? 0 : i < 20 ? 1 : 2, k = f === 2 ? i - 20 : i % 10; return f === 2 ? { id: 7000 + i, x: (k % 2 ? 1 : -1) * (3.6 + (k >> 1) * 0.35), z: -2.4 + (k >> 1) * 1.15, g: 0 } : { id: 7000 + i, x: (k - 4.5) * 1.12 + (f ? 0.5 : 0), z: -5.2 - f * 1.15, g: 0 }; }).concat([{ id: 7100, x: -4.6, z: -4.4, g: 1 }, { id: 7101, x: 4.6, z: -4.4, g: 1 }]);
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "ronda" : "rondas"}`, `${p.score} ${p.score === 1 ? "round" : "rounds"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = rank.some((p, i) => i && p.score === rank[i - 1].score);
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: T("Con las mismas rondas va primero quien aguantó más tiempo de pie", "Same rounds: whoever stayed on their feet longest goes first") })] : []), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big", "reloj"]) $(id).hidden = true; $("panel").hidden = false; said = ""; objetivo.visible = false; entra.destello("#ffe9b0", 0.7); view = null; mundo.limpia(); for (const e of ESTRELLAS) e.visible = false;
  // Los tres primeros en sus bloques; los demás atrás, en la grada, donde también se ven.
  const atras = rank.length - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.2), largo = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.2 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.6 : 0; /* nadie queda justo detrás de quien ganó */ if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(largo, 2, 1.3).translate(centro, 1, -2.3), mundo.toon("#d9ad6c"), 0.035); mundo.pon(d, new THREE.BoxGeometry(largo + 0.1, 0.14, 1.4).translate(centro, 2, -2.3), mundo.toon("#1f8f9e"), 0.02); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], c = color(p.seat), alto = k < 3 ? [1.25, 0.8, 0.5][k] : 2.07, x = k < 3 ? [0, -1.75, 1.75][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2; if (k < 3) { const d = new THREE.Group(); mundo.pon(d, new THREE.CylinderGeometry(0.66, 0.74, alto, 32).translate(0, alto / 2, 0), mundo.toon("#ecca8e"), 0.03); mundo.pon(d, new THREE.CylinderGeometry(0.72, 0.725, 0.2, 32).translate(0, alto * 0.5, 0), mundo.toon(c), 0.015); mundo.pon(d, new THREE.CylinderGeometry(0.73, 0.73, 0.09, 32).translate(0, alto - 0.04, 0), mundo.toon("#ffcf3f"), 0.02); d.position.set(x, 0, z); scene.add(d); podio.push(d); }
    vacia(g); g.podio = V(x, alto, z); g.sube = n > 6 && (k === 5 || k === 6); g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(SIZE); g.root.rotation.set(0, k < 3 ? [0, 0.25, -0.25][k] : 0, 0); tags[p.seat].classList.remove("agua", "mini"); if (k > 2) tags[p.seat].classList.add("mini"); g.anima(k === 0 ? "dance" : k < 3 ? "wave" : k === n - 1 ? "sit" : "idle"); g.cara(k === 0 ? "happy" : k === n - 1 ? "cry" : "open");
  });
  audio.ponte("calma"); audio.volumen(0.12); audio.manada(0); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, 3.2, 1.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420); setTimeout(() => audio.efecto("kiu"), 900);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const otra = armada; arma(m.seats.length); const antesK = seats.key; seats(); if (vivo && (otra !== armada || antesK !== seats.key)) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  document.body.classList.toggle("lado", Boolean(m.lado)); if (before && Boolean(before.lado) !== Boolean(m.lado)) { if (vivo) corte(); view = null; rumbea(); } if (!MIRA) acuesta(Boolean(m.lado), T); controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = `${v.phase}·${v.ronda}`; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; base = eco = null; dichos.clear(); suena.clear(); for (const g of guys) { g.lejos = true; g.visto = {}; g.root.visible = true; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; tags.forEach((t) => t.classList.remove("out")); if (v.phase !== "fin" && v.phase !== "play") for (const g of guys) { g.lejos = true; g.visto = {}; }
  if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); } if (v.phase === "lista") { suena.clear(); mundo.limpia(); if (antes) corte(); view = null; } if (v.phase === "play") { suena.clear(); dichos.clear(); } if (v.phase === "fin" && !antes) hm = v.para;
  if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Lo que acaba de pasar: se ve y se oye una vez. */
function novedades(v, t, ms, muestra = "") {
  const yo = muestra ? -1 : propio();
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key) || (h.h === "cae" && !seguro(h, t, muestra))) continue; dichos.add(key); if (!vivo || t - h.t > 1100) continue; const mia = h.i === yo || h.j === yo, k = mia || yo < 0 ? 1 : 0.35, at = h.x === undefined ? null : V(h.x, 0.8, h.z);
    if (h.h === "aire") { audio.efecto("aire", k * 0.8); const p = guys[h.i], f = hacia(v.players[h.i].f); mundo.dibujo("viento", p.root.position.clone().add(V(f.x * 0.8, 0.6, f.z * 0.8)), { de: 0.24, a: 0.3, ancho: 4, vida: 0.2, giro: giroEn(f), alpha: 0.8 }); }
    if (h.h === "empuja") {
      const g = guys[h.j]; g.visto.vuela = ms; g.visto.por = { j: h.i, t: h.t }; mundo.dibujo("pega", at, { de: 0.5, a: 1.6, vida: 0.24 }); mundo.humo(at.clone().setY(0.3), 4, { size: 0.6, spread: 1.6, vida: 0.45 }); audio.efecto("empuja", k); g.cara("ouch", 0.9); brillos(at, 9, ["#ffffff", "#ffe04a"], { up: 3.5, spread: 3, size: 0.3, life: 0.5 });
      if (h.j === yo) big(T(`¡${arroba(h.i)} te empujó!`, `${arroba(h.i)} pushed you!`), 0.9, true); else if (h.i === yo) pop(T("¡Quítate!", "Move!"), at.clone().setY(1.7), "yo"); if (mia) { shake = Math.max(shake, h.j === yo ? 0.8 : 0.4); navigator.vibrate?.(h.j === yo ? [80, 40, 120] : 40); }
    }
    if (h.h === "cae") {
      const own = h.i === yo, por = guys[h.i].visto.por, tiro = por && h.t - por.t < 1700 ? por.j : -1; audio.efecto("resbala", own || yo < 0 ? 0.8 : 0.4); if (own) { shake = Math.max(shake, 1); navigator.vibrate?.([90, 40, 220]); }
      if (own) big(tiro >= 0 ? T(`¡${arroba(tiro)} te tiró al río!`, `${arroba(tiro)} sent you into the river!`) : T("¡Al río!", "Into the river!"), 1.4, true); else if (tiro === yo && yo >= 0) { big(T(`¡Tiraste a ${arroba(h.i)}!`, `You sent ${arroba(h.i)} flying!`), 1.2); audio.efecto("ultimos"); }
      if (!muestra && !ensayo && !own && h.n === 2 && v.players.length > 2 && tiro !== yo) { big(yo >= 0 && dePie(v.players[yo]) ? T("¡Quedan dos: tú y otro!", "Two left: you and one more!") : T("¡Solo quedan dos!", "Only two left!"), 1.3); audio.efecto("ultimos"); }
    }
  }
}
/** Hacia dónde se ve en la pantalla algo que apunta a `f` en el piso (para girar un dibujito). */
const giroEn = (f) => { const y = view?.yaw ?? 0, a = f.x * Math.cos(y) - f.z * Math.sin(y), b = f.x * Math.sin(y) + f.z * Math.cos(y); return -Math.atan2(b * 0.8, a); };

// ---------- Correr y el botón ----------
let rumboD = -1, pegaYa = 0, mandado = 0;
function manda(t, g, v) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g: 1, v } : {}) }; mandado = performance.now(); if (ensayo) { REGLAS.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(REGLAS.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: manda lo que cambió. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || t >= v.until || !dePie(p) || ended) { pegaYa = 0; return; } const ms = performance.now();
  if (pegaYa) { if (REGLAS.puede(p, t)) { pegaYa = 0; return manda(t, true, REGLAS.alcance(v, me(), t, -1, rumboD >= 0 ? rumboD : p.f)); } if (ms - pegaYa > 260) pegaYa = 0; } if (rumboD !== p.d && ms - mandado > (rumboD < 0 ? 25 : 70)) manda(t, false);
}
const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: una estampida tranquila con los que juegan solos. Se vuelve a armar cuando te caes. */
let bots = null;
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = room.seats.length; ensayo = REGLAS.create(n, (Math.random() * 2 ** 32) >>> 0, t, { level: 1 }); ensayo.practica = true; REGLAS.advance(ensayo, t); REGLAS.advance(ensayo, t); ensayo.until = t + 600000; bots = ensayo.players.map((_, j) => (j === me() ? null : crearBot(j, 0.3))); olvida(); deLaSala(copia(REGLAS.view(ensayo)));
}
function practican(t) { const v = eco; let hubo = false; if (!v || v.phase !== "play") return false; bots.forEach((b, i) => { const d = b?.(v, t); if (d) hubo = REGLAS.move(ensayo, i, { q: ensayo.players[i].q + 1, t, d: d.d, ...(d.g ? { g: 1, v: d.v } : {}) }, t) || hubo; }); return hubo; }
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Set();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() { const va = propio() >= 0 && !ended && u === null; $("pad").hidden = !va; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr · <kbd>Espacio</kbd> empujar", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run · <kbd>Space</kbd> push"); if (va && !palo.puesta) palo.reposo(); }
/** Hacia dónde apunta el dedo o las teclas. Cuando se ve de lado, «derecha» en la pantalla es hacia la puerta. */
const enElMuelle = (d) => (d >= 0 && deLado() ? (d + 24) % REGLAS.RUMBOS : d);
function rumbea() {
  if (palo.puesta) { rumboD = Math.hypot(palo.dx, palo.dy) < 9 ? -1 : enElMuelle(REGLAS.rumbo(palo.dx, palo.dy)); return; }
  const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0), x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"), y = h("KeyS", "ArrowDown") - h("KeyW", "ArrowUp"); rumboD = x || y ? enElMuelle(REGLAS.rumbo(x, y)) : -1;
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
addEventListener("resize", rumbea); addEventListener("blur", () => { teclas.clear(); rumbea(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); sinDedos(); palo.suelta(); pegaYa = 0; rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): el muelle con la manada y el nombre · Luffy, su maestro, enseña la carne · una estampida de muestra y 3, 2, 1. */
const E = { luffy: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.luffy }, MFIN = 5900, entra = crearEntrada(); let u = null;
/** Los que corren en la primera toma, y los que oyen a su maestro en la segunda. */
let decor = null; const PUBLICO = Array.from({ length: 21 }, (_, i) => ({ id: 8000 + i, x: ((i % 7) - 3) * 1.3 + (i >= 7 && i < 14 ? 0.6 : 0), z: -8.2 + Math.floor(i / 7) * 1.25, g: 0 })).concat([{ id: 8100, x: -5, z: -5.2, g: 1 }]);
function adorno() { if (decor) return decor; const d = REGLAS.create(guys.length, 77, 0, { level: 2 }); d.practica = true; REGLAS.advance(d, 0); REGLAS.advance(d, 0); REGLAS.cuenta(d, 2600); return (decor = { bola: d.bola.map(([id, ...l]) => [id + 6000, ...l]), at: 0, w: d.w, level: 2 }); }
/** La muestra son las reglas de verdad con dos que siguen un guion: se cuelan por los huecos, uno empuja al otro contra la fila y la manada se lo lleva. */
const muestra = { s: null, m: 0, q: null };
const FILA = [[0, 0, -4.4], [40, 0, -1.7], [0, 0, 0.9], [90, 0, 4.2], [420, 0, -3], [470, 0, 2.7], ...Array.from({ length: 12 }, (_, i) => [1500 + (i % 3) * 20, 0, -5.5 + i]).filter(([, , x]) => Math.abs(x - 2.5) > 1.2), [2500, 1, -2.6], [2700, 0, 4.9], [3100, 0, 1.2], [3300, 0, -4.8], [3420, 0, 3.4], [3900, 0, -0.6], [4100, 0, 5.2], [4150, 0, 2]].map(([a, g, x], i) => [9000 + i, a - 900, x, g]);
function guion(m) {
  const M = muestra; if (!M.s || m < M.m) {
    M.m = 0; M.pega = false; M.q = [0, 0]; const s = (M.s = REGLAS.view(REGLAS.create(guys.length, 1, 0, { level: 2 }))); Object.assign(s, { phase: "play", at: 0, until: 1e9, ya: 0, wait: 0, bola: FILA, cola: [], hechos: [], practica: true, orden: [] }); [[-0.4, 0.6, 24], [1.75, 0.6, 24]].forEach(([x, z, f], i) => Object.assign(s.players[i], { x, z, f, in: true })); s.players.slice(2).forEach((p) => (p.in = false));
  }
  const s = M.s, [A, B] = s.players;
  while (M.m < m) {
    const t = M.m, o = [A, B].map((p) => REGLAS.donde(s, p, t)), a = (i, x, z) => (Math.hypot(x - o[i].x, z - o[i].z) < 0.2 ? -1 : REGLAS.rumbo(x - o[i].x, z - o[i].z)); let ga = -1, gb = -1, g = 0;
    if (t > 420) { ga = a(0, -0.4, 0.4); gb = a(1, 1.8, 0.3); } if (t > 1600) ga = a(0, 1, 0.4); if (t > 1680) gb = a(1, 2.4, 0.4); if (t > 2020) { gb = REGLAS.rumbo(o[0].x - o[1].x, o[0].z - o[1].z); g = M.pega ? 0 : 1; if (g) M.pega = true; } if (t > 2200) { ga = 20; gb = a(1, 2.55, -0.3); } if (t > 2700) ga = 24; if (t > 4300) gb = a(1, 1.2, 1.4);
    [[0, A, ga, 0], [1, B, gb, g]].forEach(([i, p, d, pega]) => { if (dePie(p) && (d !== p.d || pega)) REGLAS.forma(s, { i, q: ++M.q[i], t: t + 1, d, ...(pega ? { g: 1 } : {}) }); }); M.m += REGLAS.PASO; REGLAS.cuenta(s, M.m);
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.luffy - 80, chico: T("La estampida de los", "Stampede of the"), grande: T("Dugongos", "Dugongs") }, fichas: [{ de: E.luffy + 200, a: E.muestra - 80, chico: T("El maestro de los dugongos Kung-Fu", "Master of the Kung Fu Dugongs"), grande: "Luffy" }] });
  if (entra.pasa("retumba", u, 100)) audio.efecto("retumba"); if (entra.pasa("luffy", u, E.luffy)) { entra.destello("#ffe9b0", 0.55); mundo.limpia(); } if (entra.pasa("kiu", u, E.luffy + 250)) audio.efecto("kiu"); if (entra.pasa("carne", u, E.luffy + 1500)) audio.efecto("carne"); if (entra.pasa("kiu2", u, E.luffy + 1800)) audio.efecto("kiu"); if (entra.pasa("lanza", u, E.luffy + 2650)) { audio.efecto("lanza"); shake = 0.5; }
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#fff3d0", 0.75); dichos.clear(); mundo.limpia(); for (const g of guys) { g.lejos = true; g.visto = {}; } muestra.s = null; muestra.pega = false; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); for (const g of guys) { g.lejos = true; g.visto = {}; } mundo.limpia(); view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2000 + k * 660)) { big(String(3 - k), 0.62); audio.efecto("cuenta"); }
}

// ---------- La gente en cada cuadro ----------
const ESTRELLAS = [];
function estrella(k, pos, a) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.scale.setScalar(0.26); s.renderOrder = 10; scene.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.5, pos.y + 1.42 + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.34); }
/** Del borde al agua (ms) y a los cuántos ms sale a flote, ya en su dona. */
const CAIDA = 600, FLOTE = 1450; const camara = () => view?.yaw ?? (deLado() ? PI / 2 : 0);
/** Se cayó: vuela al río, se hunde y sale a flote con su dona, donde se queda viendo a los demás. */
function enElRio(g, i, p, e, n, ms, dt, own) {
  const pos = g.root.position, lado = p.z > FIN_Z ? 0 : Math.sign(p.x), k = e / 1000; g.sombra.visible = g.disco.visible = false; tags[i].classList.toggle("agua", e > CAIDA);
  if (e < CAIDA) { if (g.lejos) pos.set(p.x, 0, p.z); g.lejos = false; g.flota.visible = false; g.visto.moja = false; pos.x += lado * 2.1 * dt; pos.z += (lado ? 0.4 : 2.3) * dt; pos.y = 2.4 * k - 7.4 * k * k; g.root.visible = true; g.giro = corre(g.giro, lado ? lado * PI / 2 : 0, Math.min(1, dt * 12)); g.root.rotation.set(k * 2.1, g.giro, 0, "YXZ"); g.root.scale.setScalar(SIZE); g.anima("panic"); g.cara("ouch"); g.update(dt * 1.6); return; }
  if (!g.visto.moja) { g.visto.moja = true; if (vivo && e < FLOTE && !g.lejos) { mundo.salpica(pos.x, pos.z, 1.9); audio.efecto("splash", own || propio() < 0 ? 1 : 0.55); } }
  if (e < FLOTE) { g.root.visible = false; g.flota.visible = false; return; }
  const s = (n >> 1) + 1, x = (n % 2 ? 1 : -1) * (s * 1.62 - (guys.length > 6 ? 0.1 : 0)), z = FIN_Z + (angosta() ? 2.2 : 3.3) + (s % 2) * 0.75, q = brinco((e - FLOTE) / 420), y = AGUA + Math.sin(ms / 420 + i * 1.7) * 0.07 - (1 - q) * 1.1; if (g.visto.moja !== 2) { g.visto.moja = 2; if (vivo && e < FLOTE + 500) { mundo.salpica(x, z, 1.1); audio.efecto("flota", own || propio() < 0 ? 1 : 0.4); } }
  g.lejos = false; pos.set(x, y - 0.2, z); g.flota.visible = true; g.flota.position.set(x, y + 0.08, z); g.flota.rotation.set(Math.sin(ms / 520 + i) * 0.07, i, Math.cos(ms / 470 + i) * 0.07); g.root.visible = true; const h = camara(); g.giro = h + Math.sin(ms / 1500 + i * 2) * 0.35; g.root.rotation.set(0, g.giro, 0); g.root.scale.setScalar(SIZE); g.anima(e < FLOTE + 1500 ? "sit" : i % 2 ? "wave" : "idle"); g.cara(e < FLOTE + 1500 ? "stars" : "open"); g.update(dt);
}
function gente(v, t, ms, dt, esMuestra) {
  let mareos = 0; const yo = esMuestra ? -1 : propio(), jugando = v.phase === "play", yaw = camara();
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo, pos = g.root.position; if (!p.in && v.sac && (v.sac.a === i || v.sac.b === i)) return vacia(g); // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = p.in && !(u !== null && u < E.muestra); if (!g.root.visible) { g.lejos = true; return vacia(g); }
    if (p.cae) return enElRio(g, i, p, t - p.cae, Math.max(0, v.orden.indexOf(i)), ms, dt, own); g.flota.visible = false; tags[i].classList.remove("agua");
    const at = REGLAS.donde(v, p, t), h = hacia(p.f), vuela = g.visto.vuela && ms - g.visto.vuela < 330 ? (ms - g.visto.vuela) / 330 : null, lleva = jugando && p.c && t - p.c < 120 && !paused(), camina = jugando && p.d >= 0 && vuela === null && !paused() && t >= p.quieto, empuja = p.w && t >= p.w.a && t - p.w.a < 300 ? (t - p.w.a) / 300 : null;
    if (g.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 6) { pos.set(at.x, 0, at.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); } acercar(pos, at, dt, own ? 30 : 16, vuela !== null ? 11 : lleva ? 9 : REGLAS.VEL); pos.y = 0;
    let anim = "idle", cara = "open", giro = Math.atan2(h.x, h.z), inclina = camina ? 0.12 : 0; const piso = () => { for (const o of [g.sombra, g.disco]) { o.visible = true; o.position.x = pos.x; o.position.z = pos.z; } g.sombra.scale.setScalar(0.5 * (1 - clamp(pos.y / 3) * 0.5)); };
    if (vuela !== null) { pos.y = Math.sin(PI * vuela) * 0.95; g.root.rotation.set(0, g.giro, 0); g.root.rotateX(-vuela * TAU); g.anima("panic"); g.update(dt); return piso(); }
    // Un dugongo lo trae: va de espaldas, manoteando, hasta que se haga a un lado
    if (lleva && g.visto.ci !== p.ci) { g.visto.ci = p.ci; if (vivo && t - p.ci < 300) { const c = V(pos.x, 0.75, pos.z - 0.35); mundo.dibujo("pega", c, { de: 0.3, a: 0.8, vida: 0.16 }); audio.efecto("agarra", own ? 1 : yo < 0 ? 0.5 : 0.18); if (own) { shake = Math.max(shake, 0.42); navigator.vibrate?.(35); } } }
    if (v.phase === "lista") { const e = t - v.at; anim = e < 950 ? "wave" : e < 1900 ? "cheer" : "stand"; giro = e < 950 ? yaw : PI; cara = e < 950 ? "happy" : "open"; }
    else if (v.phase === "intro") { anim = "idle"; giro = esMuestra ? giro : yaw; }
    else if (v.phase === "fin") { const bien = v.gano === i; anim = bien ? "dance" : "idle"; cara = bien ? "happy" : "open"; giro = yaw; }
    if (jugando) { if (lleva) { anim = "panic"; cara = "ouch"; inclina = camina ? 0 : -0.3; if (ms > g.puff && !calm) { g.puff = ms + 70; mundo.dibujo("polvo", V(pos.x + (Math.random() - 0.5) * 0.4, 0.06, pos.z), { de: 0.18, a: 0.42, vida: 0.32, alpha: 0.85 }); } } else if (camina) { anim = "run"; if (ms > g.puff && !calm) { g.puff = ms + 190; mundo.humo(V(pos.x - h.x * 0.25, 0.05, pos.z - h.z * 0.25), 1, { tipo: "polvo", size: 0.28, up: 0.4, spread: 0.3, vida: 0.32, cerca: 0.06, alpha: 0.8 }); } } else { anim = "stand"; if (FIN_Z - pos.z < 1.3 || armada / 2 - Math.abs(pos.x) < 0.7) { anim = "panic"; cara = "ouch"; } } }
    g.giro = corre(g.giro, giro, Math.min(1, dt * (empuja !== null ? 40 : 16))); g.incl = mix(g.incl ?? 0, inclina, Math.min(1, dt * 20)); g.root.rotation.set(g.incl, g.giro, 0, "YXZ"); g.root.scale.setScalar(SIZE); g.anima(anim); if (g.visto.vuela === undefined || ms - g.visto.vuela > 900) g.cara(cara); g.update(camina ? dt * 1.2 : lleva ? dt * 1.5 : dt);
    if (empuja !== null) { const k = empuja < 0.35 ? empuja / 0.35 : 1 - (empuja - 0.35) / 0.65; turn(g, "spine", X, 0.28 * k); turn(g, "upperL", X, -1.55 * k); turn(g, "upperR", X, -1.55 * k); }
    if (g.visto.vuela && ms - g.visto.vuela < 1000 && mareos < 12) for (let q = 0; q < 3; q++) estrella(mareos++, pos, ms / 260 + (q * TAU) / 3); piso();
  });
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}

// ---------- La manada, la carne y su maestro ----------
let hm = 0; const alCaer = (x, z, g) => { mundo.salpica(x, z, g ? 2.6 : 1); audio.efecto(g ? "clavadote" : "clavado", 0.8); if (g) shake = Math.max(shake, 0.25); };
function estampida(v, t, mv, m, ms, dt) {
  let l = [], alegres = false; const cine = u !== null && !mv;
  if (ended) { if (!$("panel").hidden) { l = CORO; alegres = true; } } else if (sacri.activo()) l = []; else if (mv) l = REGLAS.manada(mv, m); else if (cine) { if (u < E.luffy) l = REGLAS.manada(adorno(), 1500 + u); else if (u < E.muestra) { l = PUBLICO; alegres = true; } }
  else if (v?.phase === "play") { const q = Math.min(t, v.until); hm = q - v.at; l = REGLAS.manada(v, q); } else if (v?.phase === "fin") { hm += (v.para - hm) * Math.min(1, dt * 10); l = REGLAS.parada(v, hm); alegres = true; } // se paran donde iban y festejan
  mundo.dugongos(l, ms, { alegres, cae: vivo && !ended ? alCaer : null, dt }); const e = v ? t - v.at : 0, final = v?.phase === "play" && e > REGLAS.DURA; audio.manada(v?.phase === "play" && !ensayo ? clamp(l.length / 55) * (final ? 1 : 0.8) : ensayo ? 0.3 : 0);
  mundo.polvo(cine && u < E.luffy ? 0.5 : mv ? 0.35 : v?.phase === "lista" ? clamp((e - 1000) / 1400) : v?.phase === "play" ? (final ? 0.8 : e < 1500 ? 0.8 : 0.3) : 0);
}
/** Luffy, su maestro, en lo alto de la puerta: avienta la carne al río y la manada se va tras ella. */
const LANZA = 900, VUELA = 1150;
function maestro(v, t, ms, dt) {
  const g = luffy, c = mundo.carne, yaw = camara(); let anim = "idle", cara = "happy", giro = yaw * 0.8, arriba = 0; const cab = () => g.root.position.clone().setY(g.root.position.y + 3.05), mano = () => c.position.copy(g.root.position).add(V(0, 3.15 + Math.sin(ms / 130) * 0.05, 0.25)), rio = V(0, AGUA + 0.14, FIN_Z + (angosta() ? 1.9 : 3)); g.root.visible = !ended; c.visible = !ended && !sacri.activo(); c.rotation.set(0, ms / 700, 0.25); c.scale.setScalar(2.1);
  const flota = () => { c.position.copy(rio); c.position.y += Math.sin(ms / 480) * 0.08; c.rotation.set(Math.sin(ms / 640) * 0.12, 0.5 + Math.sin(ms / 2300) * 0.4, Math.sin(ms / 520) * 0.14); };
  if (u !== null && u >= E.luffy && u < E.muestra) { const m = u - E.luffy; giro = 0; anim = "cheer"; c.scale.setScalar(1.5); if (m < 1450) { arriba = suave(m / 300); mano(); anim = "stand"; globo("q", T("¡Muchachos! ¿Quién tiene hambre?", "Hey, guys! Who's hungry?"), cab().setY(g.root.position.y + 3.9), "grande"); } else { arriba = 1; mano(); if (m > 2650) { const k = (m - 2650) / 750; c.position.add(V(0, 2.2 * k - 1.5 * k * k, 7 * k)); c.rotation.x = k * 9; arriba = 1 - k; } globo("q", T("¡¡CARNEEE!!", "MEEEAT!!"), cab().setY(g.root.position.y + 3.9), "grande"); } }
  else if (v?.phase === "lista") {
    const e = t - v.at; if (e < LANZA) { arriba = suave(e / 250); anim = "stand"; mano(); } else if (e < LANZA + VUELA) { const k = (e - LANZA) / VUELA, a = g.root.position; c.position.set(mix(a.x, rio.x, k), mix(a.y + 3, rio.y, k) + Math.sin(PI * k) * 5, mix(a.z + 0.3, rio.z, k)); c.rotation.set(k * 12, 0.5, 0); c.scale.setScalar(2.1 + Math.sin(PI * k) * 0.7); arriba = Math.max(0, 1 - k * 4); anim = "cheer"; } else { flota(); anim = "cheer"; }
    if (al("lanza", e, LANZA)) audio.efecto("lanza"); if (al("splash", e, LANZA + VUELA)) { mundo.salpica(rio.x, rio.z, 1.7); audio.efecto("splash", 0.6); } if (e > 150 && e < 2000) globo("q", T("¡CARNEEE!", "MEEEAT!"), deLado() ? cab() : V(0, 0.6, -FIN_Z + 1.4), "grande"); /* parado, debajo de la puerta: arriba está la lista y le taparía la cara */ giro = yaw * (e < LANZA ? 0.8 : 0.35);
  } else { flota(); if (u !== null && u < E.luffy) { anim = "cheer"; } else if (v?.phase === "fin") anim = "cheer"; else if (v?.phase === "play") anim = Math.floor(ms / 4000) % 2 ? "cheer" : "wave"; }
  g.root.rotation.y = corre(g.root.rotation.y, giro, Math.min(1, dt * 8)); g.anima(anim); g.cara(cara); g.update(dt); if (arriba) { turn(g, "upperL", Z, 1.5 * arriba); turn(g, "upperR", Z, -1.5 * arriba); turn(g, "foreL", Z, 0.5 * arriba); turn(g, "foreR", Z, -0.5 * arriba); }
}
/** Alguien se sacrifica: todos aparecen juntos y de frente en el centro; al acabar, cada quien sigue donde iba. */
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); for (const g of guys) g.lejos = true; view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (dePie(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; mundo.limpia(); for (const e of ESTRELLAS) e.visible = false; for (const g of guys) { vacia(g); g.root.visible = false; } } const fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length;
  rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i), f = Math.floor(n / fila), en = f ? rivales.length - fila : fila; vacia(g); g.root.visible = true; if (nueva) { g.root.position.set(n < 0 ? 0 : ((n % fila) - (en - 1) / 2) * 1.6, 0, n < 0 ? 3.5 : -f * 1.7); g.root.rotation.set(0, 0, 0); g.incl = 0; } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.update(dt); } });
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
/** Todo el muelle, de la puerta al río. */
const toda = () => (ancha() ? { x: 0, y: 0.4, z: 0.4, w: 28.4, h: armada * 0.8 + 1.5, tilt: 0.93, yaw: PI / 2, dist: 44, e: 5 } : deLado() ? { x: 0, y: 0.4, z: 0.1, w: 26.6, h: armada * 0.86 + 1.5, tilt: 1, yaw: PI / 2, dist: 44, e: 5 } : { x: 0, y: 0.6, z: -0.55, w: armada + 1.6, h: 20, tilt: 0.78, yaw: 0, dist: 44, e: 5 });
function toma(v, t) {
  if (ended) { const n = guys.length; return { x: n === 8 || n === 6 ? -0.45 : 0, y: n > 3 ? 2.1 : 1.6, z: 0, w: n > 6 ? 7.4 : n > 4 ? 6.6 : 6, h: n > 3 ? 4.7 : 3.9, tilt: 0.15, yaw: 0, dist: 14, e: 9 }; } const f = v && sacri.foco(), k = ancho(), muchos = v && v.players.filter(dePie).length > 5;
  if (f) return f.de === "a" ? { x: 0, y: 1.1, z: 2.8, w: 4.3, h: 4.2, tilt: 0.36, yaw: 0, dist: 12, e: 7 } : f.de === "todos" ? { x: 0, y: 0.9, z: muchos ? 0.8 : 1.3, w: muchos ? 6.6 : 5.4, h: muchos ? 5.4 : 4.9, tilt: 0.46, yaw: 0, dist: 14, e: 9 } : { x: 0, y: 2, z: 0, w: 5.6, h: 5, tilt: 0.16, yaw: 0, dist: 14, e: 7 };
  if (v?.phase === "fin" && v.gano >= 0 && t - v.at > 350) { const o = guys[v.gano].root.position; return { ...toda(), x: o.x * 0.9, y: 0.8, z: o.z * 0.94, w: mix(7.4, 13, k), h: mix(7, 6.6, k), tilt: 0.78, dist: 24, e: 3.4 }; }
  return toda();
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.luffy) { const q = calm ? 0.7 : paso(u, 0, E.luffy); return { x: 2.5 - q * 2.5, y: 2.2 - q * 0.4, z: -4 - q * 2, w: mix(15, 27, k) - q * 2, h: 15 - q * 2, tilt: 0.36 + q * 0.06, yaw: calm ? 0 : 0.5 - q * 0.42, dist: 34, ...libre }; }
  if (u < E.muestra) { const q = calm ? 0.6 : paso(u, E.luffy, E.muestra), p = mundo.luffy; return { x: p.x, y: p.y + 0.75 + q * 0.2, z: p.z, w: mix(7.4, 9, k) - q * 0.8, h: 7.6 - q * 0.9, tilt: 0.1, yaw: calm ? 0 : -0.26 + q * 0.3, dist: 20, ...libre }; }
  const m = u - E.muestra, q = calm ? 1 : suave((m - 2400) / 1600); return { x: mix(0.6, 0, q), y: 0.5, z: mix(0.2, 4.4, q), w: mix(mix(8.6, 10.4, q), 17, k), h: mix(9, 9.4, k), tilt: 0.8, yaw: 0, dist: 30 };
}
const raiz = document.documentElement.style; let topes = ""; const pone = (b) => { const k = `${b}`; if (k === topes) return; topes = k; raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = ancha(), shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")), tele = !$("pad").hidden || (propio() >= 0 && !ended); if (marca) pone(Math.round(marca.bottom) + 8);
  const free = { top: ended ? 24 : esp ? (wide ? 90 : esp.bottom + 6) : wide ? (H < 480 ? 58 : 96) : marca ? marca.bottom + 4 : 120, bottom: pnl && H > W ? H - pnl.top + 34 : ended ? 60 : wide ? (H < 480 ? 4 : 16) : tele ? 104 : 34, left: 4, right: H <= W && pnl ? W - pnl.left + 14 : 4 };
  const goal = { yaw: 0, ...free, ...toma(v, t) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.17, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H); pintaGlobos();
}
/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mute", "sacri", "reloj"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, muchos = guys.length > 4 && v?.phase !== "fin" && !ended && !sacri.activo(), techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i]; g.hidden = cine || !w.root.visible; if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1] + (w.sube ? -18 : 0), w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    if (!ended) g.classList.toggle("mini", muchos && i !== me()); const [x, y] = project(cam.set(o.x, Math.max(AGUA, o.y) + 1.76, o.z)), a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 60) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: Math.min(H - h - 4, y - h), w: a, h, orden: i === me() ? 0 : 1 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!q.podio) { for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y - q.h - 4; } const tope = techo(q.x, q.w); if (q.y < tope) { q.y = tope; for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: una estrella por ronda ganada. El primero que junta las que pide la mesa, gana. */
function marcador(v, t) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!on) return;
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, k = `${v.gana}·${p.score}`; if (n.dataset.k !== k) { const sube = n.dataset.k && Number(n.dataset.k.split("·")[1]) < p.score; n.dataset.k = k; n.replaceChildren(...Array.from({ length: v.gana }, (_, j) => el("i", { className: `${j < p.score ? "on" : ""}${sube && j === p.score - 1 ? " nueva" : ""}` }))); } f.classList.toggle("agua", Boolean(p.cae) && (v.phase === "fin" || t - p.cae > CAIDA)); f.classList.toggle("mira", !p.in && (v.phase === "play" || v.phase === "fin")); f.classList.toggle("gano", v.phase === "fin" && v.gano === i); });
}
let relojes = 0;
function script(v, t) {
  marcador(v, t); const r = $("reloj"), own = v?.players[propio()], e = v ? t - v.at : 0, corriendo = (v?.phase === "play" || v?.phase === "lista") && !ended && u === null && !ensayo && !sacri.activo(), left = v?.phase === "play" ? Math.max(0, Math.ceil((REGLAS.DURA - e) / 1000)) : 30, final = left === 0; r.hidden = !corriendo; if (corriendo) { pon(r, final ? "¡FINAL!" : String(left)); r.classList.toggle("ya", left <= 5 && !final); r.classList.toggle("final", final); }
  if (!v || ended || ensayo) return; if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  if (v.phase === "intro") { const m = u - E.muestra, [A] = muestra.s?.players ?? []; if (m < 0) return say(""); if (m > MFIN) return say(T("¡El último de pie gana la ronda!", "Last one standing wins the round!"), v.gana > 1 ? T(`Gana el primero que junte ${v.gana} rondas`, `First to ${v.gana} rounds wins`) : T("Una sola ronda", "One round only")); return A?.cae ? say(T("¡Si te llevan, al río!", "If they carry you, it's the river!"), T("Hazte a un lado para soltarte", "Step aside to break free")) : muestra.pega ? say(T("¡Empuja a otro contra la manada!", "Push someone into the herd!"), "") : say(T("Métete en los huecos", "Slip through the gaps"), T("Corren más rápido que tú", "They're faster than you")); }
  const nr = T(`Ronda ${v.ronda}`, `Round ${v.ronda}`), cerca = v.players.flatMap((p, i) => (p.score === v.gana - 1 && v.gana > 1 ? [i] : [])), quedan = REGLAS.quedan(v);
  if (v.phase === "lista") {
    if (al("lista", e, 60)) { big(nr, 1.1); audio.ponte("corre"); audio.volumen(0.3); audio.efecto("carne"); } if (al("retumba", e, 950)) audio.efecto("retumba"); if (e > 1100) shake = Math.max(shake, clamp((e - 1100) / 1500) * 0.42);
    return say(e < 1500 ? nr : T("¡Ahí vienen!", "Here they come!"), cerca.length === 1 ? (cerca[0] === propio() ? T("Con esta ganas tú", "Win this one and it's yours") : T(`A ${arroba(cerca[0])} le falta una`, `${arroba(cerca[0])} needs one more`)) : v.gana > 1 ? T(`Gana quien junte ${v.gana}`, `First to ${v.gana} wins`) : "");
  }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), ""); }
    if (al("ya", e, 0, 1200)) { big(T("¡Aguanta!", "Hold on!"), 0.9); audio.efecto("ya"); } if (!suena.has("musica")) { suena.add("musica"); audio.ponte(final ? "final" : "corre"); } if (left <= 5 && left > 0 && left !== relojes) { relojes = left; audio.efecto("tic", left <= 3 ? 2 : 1); }
    if (al("final", e, REGLAS.DURA)) { big(T("¡Estampida final!", "Final stampede!"), 1.5, true); audio.efecto("final"); audio.ponte("final"); shake = 0.9; } const van = T(`Quedan ${quedan}`, `${quedan} left`);
    if (own && !own.in) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), T("Regresas en la siguiente ronda", "You're back next round")); if (own && !dePie(own)) return say(T("Te caíste al río", "You fell in the river"), T("Regresas en la siguiente ronda", "You're back next round"));
    if (final) return say(T("¡El último de pie gana!", "Last one standing wins!"), van); if (!own) return say(T("¡El último de pie gana!", "Last one standing wins!"), van);
    return say(own.c && t - own.c < 160 ? T("¡Hazte a un lado!", "Step aside!") : T("¡Que no te tiren al río!", "Don't get shoved into the river!"), van);
  }
  if (v.phase === "fin") {
    const w = v.gano; if (al("fin", e, 0)) { audio.ponte("calma"); audio.volumen(0.2); audio.efecto("ronda"); big(w === propio() ? T("¡Aguantaste!", "You made it!") : w >= 0 ? T(`¡${arroba(w)}!`, `${arroba(w)}!`) : T("¡Todos al río!", "Everyone's in the river!"), 1.5); if (w >= 0) brillos(guys[w].root.position.clone().setY(1.4), 24, CONFETI, { up: 5, spread: 2.4, size: 0.34, life: 1.2 }); } if (al("kiu", e, 350)) audio.efecto("kiu");
    if (w < 0) return say(T("Nadie se salvó", "No one made it"), ""); const gana = v.players[w].score >= v.gana; return say(w === propio() ? T("¡La ronda es tuya!", "The round is yours!") : T(`Ronda para ${arroba(w)}`, `Round to ${arroba(w)}`), gana ? T("¡Y con esa gana la partida!", "And that wins the game!") : T("Sigue la próxima", "Next one coming up"));
  }
}
/** A quién alcanzas y el botón. */
function guia(v, t, ms) {
  const p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !ended && !paused() && dePie(p) && u === null, listo = va && REGLAS.puede(p, t), who = listo ? REGLAS.alcance(v, me(), t, -1, rumboD >= 0 ? rumboD : p.f) : -1;
  objetivo.visible = who >= 0; if (who >= 0) { const q = guys[who].root.position; objetivo.position.set(q.x, 0.036, q.z); objetivo.scale.setScalar(1 + Math.sin(ms / 90) * 0.08); }
  if (v?.phase === "play" && !ensayo && t - v.at > 9000) $("teclas").hidden = true; const b = $("pega"); document.body.classList.toggle("fuera", Boolean(p) && !dePie(p) && !ended); b.classList.toggle("ya", who >= 0); b.classList.toggle("no", !va); b.style.setProperty("--k", va && p.g ? clamp((p.g + REGLAS.ENFRIA - t) / REGLAS.ENFRIA) : 0);
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = practican(t); while (ensayo && (w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; } const yo = ensayo.players[me()]; if (ensayo.phase !== "play" || (yo?.cae && t - yo.cae > 2300)) { corte(); practica(); } else if (hubo) deLaSala(copia(REGLAS.view(ensayo))); }
  const t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null; script(v, t); reune(room.pausedAt ? 0 : dt);
  if (v && !paused()) { if (!ended) { const [w, h] = mv ? [mv, m] : [v, t]; novedades(w, h, ms, mv ? "m" : ""); gente(w, h, ms, dt, Boolean(mv)); } else guys.forEach((g) => g.update(dt)); }
  else if (!v) guys.forEach((g, i) => { g.root.position.set((i - (guys.length - 1) / 2) * Math.min(2.2, (armada - 2.4) / Math.max(1, guys.length - 1)), 0, 0.5); g.root.rotation.y = camara(); g.anima("idle"); g.update(dt); for (const o of [g.sombra, g.disco]) { o.visible = true; o.position.x = g.root.position.x; o.position.z = g.root.position.z; } });
  if (!paused() || sacri.activo()) estampida(v, t, mv, m, ms, dt); frameCamera(dt, v, t); guia(v, t, ms); maestro(v, t, ms, dt * (room.pausedAt ? 0.3 : 1)); mundo.mueve(paused() && !sacri.activo() ? 0 : dt); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
if (DEMO && !MIRA && HASH.has("lado")) acuesta(true, T); // en la prueba se sabe desde antes de cargar
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() {
  mundo.llena(); estrella(0, V(0, 1, 0), 0); for (const g of guys) g.root.visible = g.flota.visible = true; await stage.calienta(crew, [luffy, ...guys], mundo.DIBUJOS); mundo.limpia(); ESTRELLAS[0].visible = false; for (const g of guys) vacia(g); objetivo.visible = false; view = null;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, gana = Number(HASH.get("g")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto,@caro,@dani").split(",").slice(0, REGLAS.MAX), m = { t: "s", me: own, level, lado: HASH.has("lado"), status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, gana, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => {
    if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (sacri.prueba(R, s, t) || any) send();
    solos(s, t, entraJ);
  }, 30);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); await Promise.race([Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), new Promise((f) => setTimeout(f, 4000))]).catch(() => {}); progress(75);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([luffy, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, get luffy() { return luffy; }, set ritmo(k) { hora(); ritmo = k; } };
