// «La bandera de Barbablanca»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en bandera-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&meta=20][&lag=160][&bucle=1][&ya=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres)
// Palanca (o WASD / flechas) y un solo botón (Espacio): sin la bandera = Golpear · con ella = Banderazo.
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso lo tuyo se ve al instante. Si dos llegan casi juntos a la bandera, no se
// enseña en las manos de nadie hasta que la sala lo dijo o ya pasó `SEGURO`: así nunca sale en las tuyas y luego en las de otro.
import * as THREE from "three";
import * as REGLAS from "./bandera-reglas.js";
import * as audio from "./bandera-audio.js";
import { crearBot, crearBots } from "./bandera-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { acercar, volar } from "../motor/golpe.js";
import { abre, completa } from "../motor/abre.js";
import { agranda, aTodos } from "../motor/director.js";
import { calm, crearEscena } from "../motor/escena.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { noCargo } from "../motor/carga.js";
import { crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; };
const CONFETI = ["#ffc53a", "#ffffff", "#6ad8ff", "#e23b32", "#ffe89a"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62, { hacia, vivo: esta } = REGLAS;
let mundo, crew, barba, bisento, guys = [], podio = [], mio, objetivo, shake = 0, plaza = 0;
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
  if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); return eco;
}
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };
/** Un rival cerca de donde se agarró la bandera: a lo mejor llegó primero. Se espera a que la sala lo confirme. */
const SEGURO = 240, confirmada = (v) => ensayo || v !== eco || !base || (base.ban.who === v.ban.who && base.ban.m >= v.ban.m), desdeCuando = (v) => v.players[v.ban.who].cuida - REGLAS.cuida(v);
/** Quién la trae para la pantalla: −1 = nadie · −2 = todavía no es seguro (se sigue viendo donde estaba). */
function enManos(v, t) {
  const i = v.ban.who; if (i < 0 || confirmada(v) || t - desdeCuando(v) >= SEGURO) return i; const o = REGLAS.donde(v, v.players[i], t); return v.players.some((q, j) => j !== i && esta(q) && REGLAS.lejos(REGLAS.donde(v, q, t), o) < 2.6) ? -2 : i;
}

// ---------- La gente: comandantes de Barbablanca, cada quien con su pañoleta y su capa ----------
const ROPA = TRAJES.comandante.ropa, discoG = new THREE.CircleGeometry(0.5, 40).rotateX(-PI / 2), aroG = new THREE.RingGeometry(0.44, 0.53, 44).rotateX(-PI / 2);
function muneco(g, i) {
  const plano = (geo, c, o, y) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.renderOrder = 2; m.position.y = y; m.visible = false; scene.add(m); return m; };
  g.root.scale.setScalar(SIZE); scene.add(g.root); g.sombra = mundo.sombra(0.56); scene.add(g.sombra); g.fondo = plano(discoG, "#ffffff", 0.55, 0.02); g.aro = plano(aroG, color(i), 1, 0.026); return Object.assign(g, { i, giro: 0, puff: 0, lejos: true, visto: {}, vuelo: null, fuera: false });
}
const vacia = (g) => { g.sombra.visible = g.fondo.visible = g.aro.visible = false; if (g.apagado) prende(g, true); }, prende = (g, on) => { g.apagado = !on; for (const o of g.root.children) o.visible = on; };
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root, g.sombra, g.fondo, g.aro); for (const id of ["tags", "marca"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null; $("marca").className = `m${room.seats.length}`;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: ROPA, traje: s.traje }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
}
/** La plaza se arma con su tamaño (crece con cuánta gente juega). Si Ohara la cambia mientras esperan, se quita la anterior. */
let armada = "", base0 = null;
function arma(level, n) {
  const r = REGLAS.tamano(REGLAS.NIVEL[level] ? level : 2, n), k = `${r}`; if (k === armada) return; if (armada) { for (const o of [...scene.children]) if (!base0.has(o) && !o.userData.fijo) scene.remove(o); seats.key = ""; ESTRELLAS.length = 0; postesK = ""; } else base0 = new Set(scene.children); armada = k; plaza = r; mundo = crearMundo(stage, r); B.m = -1; B.who = -1; B.pos.set(0, 0, 0);
  barba = crew.crear({ color: COLORES[0], ropa: TRAJES.barbablanca.ropa }); barba.root.scale.setScalar(GRANDE); barba.root.position.copy(mundo.barba); scene.add(barba.root); const s = mundo.sombra(1.25); s.position.copy(mundo.barba).setY(mundo.barba.y + 0.02); scene.add(s); bisento = mundo.crearBisento(); bisento.scale.setScalar(1.12); scene.add(bisento);
  const anillo = (a, b, c, o = 0.95) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 44).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.visible = false; m.renderOrder = 3; scene.add(m); return m; }; mio = anillo(0.58, 0.67, "#ffffff"); objetivo = anillo(0.6, 0.76, "#ff3b2e");
}
const GRANDE = 1.42;

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("medio", eco?.phase === "play" && !/^\d$/.test(text)); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 14) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techoAlto() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techoAlto = () => (innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine") ? 8 : $("marca").getBoundingClientRect().bottom);
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan a los pocos segundos. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["unos segundos", "for a few seconds"], regreso: () => T("Regresas en unos segundos, con tus puntos", "You're back in a few seconds, points and all"), suelta: (i) => vacia(guys[i]), esconde: (i) => { vacia(guys[i]); guys[i].fuera = true; if (i === me()) mio.visible = objetivo.visible = false; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Agarra la bandera y corre: cada segundo con ella es 1 punto. Si la trae otro, pégale para que la suelte. Practica mientras empieza.", "Grab the flag and run: each second holding it is 1 point. If someone else has it, hit them so they drop it. Practice while you wait.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "segundo" : "segundos"}`, `${p.score} ${p.score === 1 ? "second" : "seconds"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = n > 1 && rank[1].score === won.score, pegones = (room.view?.players ?? []).map((p, i) => [p.gol ?? 0, i]).sort((a, c) => c[0] - a[0]), malo = pegones[0]?.[0] >= 3 && pegones[0][0] > (pegones[1]?.[0] ?? 0) ? pegones[0] : null;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(igual ? [el("p", { textContent: T("Con los mismos segundos gana quien la tuvo un poquito más", "Same seconds: whoever held it a bit longer wins") })] : []), list, ...(malo ? [el("div", { className: "malvado" }, el("span", { textContent: T("😈 Quien pegó más:", "😈 Hit the most:") }), el("b", { textContent: T(`${arroba(malo[1])} · ${malo[0]} golpes`, `${arroba(malo[1])} · ${malo[0]} hits`) }))] : []), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big", "flecha", "reloj"]) $(id).hidden = true; $("panel").hidden = false; said = ""; mio.visible = objetivo.visible = false; entra.destello("#fff3c4", 0.7); view = null; mundo.limpia(); mundo.escena(true); mundo.hielo([], 0, 0); for (const e of ESTRELLAS) e.visible = false;
  // Los tres primeros en sus barriles; los demás atrás, en una tarima, donde también se ven.
  const atras = rank.length - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.2), largo = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.2 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.6 : 0; /* nadie queda justo detrás de quien ganó */ if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(largo, 2, 1.3).translate(centro, 1, -2.3), mundo.toon("#8a5a34"), 0.035); mundo.pon(d, new THREE.BoxGeometry(largo + 0.1, 0.12, 1.4).translate(centro, 2, -2.3), mundo.toon("#ffcf3f"), 0.02); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], c = color(p.seat), alto = k < 3 ? [1.25, 0.8, 0.5][k] : 2.06, x = k < 3 ? [0, -1.75, 1.75][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2; if (k < 3) { const d = new THREE.Group(); mundo.pon(d, new THREE.CylinderGeometry(0.66, 0.72, alto, 32).translate(0, alto / 2, 0), mundo.toon(c), 0.03); for (const y of [0.1, alto - 0.04]) mundo.pon(d, new THREE.CylinderGeometry(0.74, 0.74, 0.09, 32).translate(0, y, 0), mundo.toon("#ffcf3f"), 0.02); d.position.set(x, 0, z); scene.add(d); podio.push(d); }
    vacia(g); g.podio = V(x, alto, z); g.sube = n > 6 && (k === 5 || k === 6); g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(SIZE); g.root.rotation.set(0, k < 3 ? [0, 0.25, -0.25][k] : 0, 0); tags[p.seat].classList.remove("trae", "out"); if (k > 2) tags[p.seat].classList.add("mini"); g.anima(k === 0 ? "cheer" : k < 3 ? "wave" : k === n - 1 ? "sit" : "idle"); g.cara(k === 0 ? "happy" : k === n - 1 ? "cry" : "open");
  });
  campeon = won.seat; audio.ponte("calma"); audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, 3.2, 1.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
let campeon = -1;

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const otra = armada; arma(m.view?.level ?? m.level ?? 2, m.seats.length); const antesK = seats.key; seats(); if (vivo && (otra !== armada || antesK !== seats.key)) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = v.phase; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; base = eco = null; dichos.clear(); suena.clear(); B.m = -1; for (const g of guys) { g.lejos = true; g.visto = {}; g.root.visible = true; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; tags.forEach((t) => t.classList.remove("out")); if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); for (const g of guys) { g.lejos = true; g.visto = {}; } }
  if (v.phase === "play") { suena.clear(); dichos.clear(); mundo.limpia(); B.m = -1; } if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
const avisado = { big: 0, pop: 0 };
/** Lo que acaba de pasar: se ve y se oye una vez. */
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio(), pos = (i) => guys[i].root.position;
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key) || (h.h === "agarra" && v.ban.who === h.i && enManos(v, t) === -2)) continue; dichos.add(key); if (!vivo || t - h.t > 1100) continue; const mia = h.i === yo || h.j === yo, k = mia || yo < 0 ? 1 : 0.4, at = h.x === undefined ? null : V(h.x, 0.9, h.z);
    if (h.h === "aire") {
      audio.efecto("aire", k * 0.8); const p = pos(h.i), f = hacia(v.players[h.i].f); mundo.dibujo("viento", p.clone().add(V(f.x * 0.85, 0.65, f.z * 0.85)), { de: 0.26, a: 0.32, ancho: 4, vida: 0.2, giro: -Math.atan2(f.z * 0.8, f.x), alpha: 0.85 });
      const j = v.players[h.i].w?.v < 0 && h.i === yo ? v.players.findIndex((q, n) => n !== h.i && esta(q) && (t < q.inm || t < q.cuida) && !REGLAS.tirado(q, t) && REGLAS.lejos(REGLAS.donde(v, q, t), REGLAS.donde(v, v.players[h.i], t)) < REGLAS.ALCANCE) : -1;
      if (j >= 0) { mundo.onda(pos(j), { r: 1.4, vida: 0.35, color: "#ffe89a" }); audio.efecto("rebota"); } // brilla porque apenas la agarró o apenas se paró: se ve que no fue falla tuya
    }
    if (h.h === "barre") { audio.efecto("barre", k); mundo.onda(at, { r: REGLAS.BANDERAZO, vida: 0.34, color: "#ffd44a" }); }
    if (h.h === "pega") {
      mundo.dibujo("pega", at, { de: 0.6, a: 2.1, vida: 0.26 }); mundo.humo(at.clone().setY(0.3), 4, { size: 0.65, spread: 1.6, vida: 0.45 }); audio.efecto("golpe", k); guys[h.j].cara("ouch", 0.9); brillos(at, h.b ? 18 : 9, h.b ? ["#ffc53a", "#ffffff"] : ["#ffffff", "#ffe04a"], { up: 3.8, spread: 3.2, size: 0.32, life: 0.55 }); if (h.b) audio.efecto("suelta", k);
      if (h.j === yo && (h.b || t - avisado.big > 1900)) { avisado.big = t; big(h.b ? T(`¡${arroba(h.i)} te la tiró!`, `${arroba(h.i)} knocked it loose!`) : T(`¡${arroba(h.i)} te pegó!`, `${arroba(h.i)} hit you!`), h.b ? 1.2 : 0.9, true); } else if (h.i === yo && (h.b || t - avisado.pop > 1900)) { avisado.pop = t; pop(h.b ? T("¡Suéltala!", "Drop it!") : T("¡Quítate!", "Move!"), at.clone().setY(1.9), "yo"); }
      if (mia) { shake = Math.max(shake, h.j === yo ? 1 : 0.55); navigator.vibrate?.(h.j === yo ? [90, 40, 140] : 40); } else if (h.b) shake = Math.max(shake, 0.4);
    }
    if (h.h === "agarra") { const p = pos(h.i).clone().setY(0.9); audio.efecto("agarra", h.i === yo || yo < 0 ? 1 : 0.45); mundo.onda(p, { r: 1.9, color: "#ffc93c", vida: 0.5 }); brillos(p, 16, ["#ffc53a", "#ffffff"], { up: 4, spread: 2, size: 0.34, life: 0.7 }); if (h.i === yo) { big(T("¡La tienes! ¡Corre!", "You've got it! Run!"), 1.1); navigator.vibrate?.([20, 30, 60]); } }
    if (h.h === "punto") { audio.efecto(h.i === yo || yo < 0 ? "punto" : "puntito", v.meta - h.n <= 5 ? 1.2 : 1); pop(String(h.n), pos(h.i).clone().add(V(0.55, 1.2, 0)), h.i === yo ? "seg yo" : "seg"); }
    if (h.h === "centro") { audio.efecto("avienta", 0.8); if (h.i >= 0 && h.i === yo) big(T("¡Se hundió la bandera!", "The flag sank!"), 1.2, true); else pop(T("¡Al centro!", "Back to center!"), V(0, 1.6, 0)); }
    if (h.h === "hunde" && h.i === yo) { big(T("¡Se hundió el hielo!", "The ice sank!"), 1.2, true); shake = 1; navigator.vibrate?.([90, 40, 140]); }
    if (h.h === "vuelve") { mundo.humo(at ?? pos(h.i), 6, { size: 0.9 }); audio.efecto("regresa"); }
  }
}

// ---------- Correr y el botón ----------
let rumboD = -1, pegaYa = 0, mandado = 0;
function manda(t, g) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g: 1 } : {}) }; if (g && eco?.phase === "play") { const v = REGLAS.apunta(eco, me(), t, rumboD); if (v >= 0) m.v = v; } mandado = performance.now(); if (ensayo) { REGLAS.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return deLaSala(copia(REGLAS.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: manda lo que cambió. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || t >= v.until || !esta(p) || ended) { pegaYa = 0; return; } const ms = performance.now();
  if (pegaYa) { if (REGLAS.puedePegar(v, me(), t)) { pegaYa = 0; return manda(t, true); } if (ms - pegaYa > 420) pegaYa = 0; } if (rumboD !== p.d && ms - mandado > (rumboD < 0 ? 25 : 70)) manda(t, false);
}
const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: la bandera sin meta, contra los que ya están (juegan solos y se dejan). */
let bots = null;
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = room.seats.length; ensayo = REGLAS.create(n, (Math.random() * 2 ** 32) >>> 0, t, { level: Math.min(2, room.level ?? 2) }); ensayo.meta = 9999; REGLAS.advance(ensayo, t); ensayo.until = t + 3600000; bots = ensayo.players.map((_, j) => (j === me() ? null : crearBot(j, 0.25))); olvida(); deLaSala(copia(REGLAS.view(ensayo)));
}
function practican(t) { const v = eco; let hubo = false; if (!v || v.phase !== "play") return false; ensayo.toque = t; bots.forEach((b, i) => { const d = b?.(v, t); if (d) hubo = REGLAS.move(ensayo, i, { q: ensayo.players[i].q + 1, t, ...d }, t) || hubo; }); return hubo; }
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
/** Tomas (ms desde que empieza): Marineford con el nombre · Barbablanca en la cabeza de su barco, que avienta su bandera · una jugada de muestra y 3, 2, 1. */
const E = { barba: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.barba }, AVIENTA = 2700, MFIN = 5900, entra = crearEntrada(); let u = null;
/** La muestra son las reglas de verdad con quienes siguen un guion: uno la agarra y corre (1, 2, 3), otro lo alcanza de un golpe y un tercero se la lleva. */
const muestra = { s: null, m: 0, q: [], fase: 0 };
function guion(m) {
  const M = muestra, n = guys.length; if (!M.s || m < M.m) {
    M.m = 0; M.fase = 0; M.q = guys.map(() => 0); const s = (M.s = REGLAS.create(n, 5, 0, { level: 2 })); Object.assign(s, { phase: "play", at: -9000, until: 1e9, foto: 1e9, ya: 0, wait: 0, toque: 0, postes: [], sal: 11 }); s.ban = { who: -1, x: 0, z: 0, x0: 0, z0: -4.5, a: 0, at: 650, m: 0, de: -1 };
    [[-3.1, 0.9, 0], [-3.9, 3.1, 28], [3.6, 2.9, 20]].forEach(([x, z, f], i) => s.players[i] && Object.assign(s.players[i], { x, z, f, t: 0, inm: 0 })); s.players.slice(3).forEach((p) => (p.in = false));
  }
  const s = M.s, ir = (o, x, z) => (Math.hypot(x - o.x, z - o.z) < 0.22 ? -1 : REGLAS.rumbo(x - o.x, z - o.z));
  while (M.m < m) {
    const t = M.m, o = s.players.map((p) => REGLAS.donde(s, p, t)), [A] = s.players, d = [-1, -1, -1]; let g = 0; if (M.fase === 0 && s.ban.who === 0) M.fase = 1; if (M.fase === 1 && s.ban.who < 0) M.fase = 2; if (M.fase === 2 && s.ban.who > 0) M.fase = 3;
    d[0] = M.fase === 0 ? (t > 380 ? ir(o[0], 0, 0) : -1) : M.fase === 1 ? (A.score < 2 ? ir(o[0], 2.5, -0.5) : ir(o[0], -1.2, 1.7)) : -1;
    d[1] = M.fase < 2 ? (t > 1500 ? ir(o[1], A.score < 2 ? -1.7 : o[0].x, A.score < 2 ? 1.6 : o[0].z) : -1) : M.fase === 2 && n < 3 ? ir(o[1], s.ban.x, s.ban.z) : M.fase === 3 && n < 3 ? ir(o[1], 3, 1) : -1;
    if (M.fase === 1 && A.score >= 3 && Math.hypot(o[0].x - o[1].x, o[0].z - o[1].z) < 1.5) { d[1] = REGLAS.rumbo(o[0].x - o[1].x, o[0].z - o[1].z); g = 1; } if (n > 2) d[2] = M.fase === 2 ? ir(o[2], s.ban.x, s.ban.z) : M.fase === 3 ? ir(o[2], 3.4, 2.2) : A.score >= 2 ? ir(o[2], 1.6, 2.4) : -1;
    d.forEach((k, i) => { const p = s.players[i], pega = i === 1 && g; if (p && (k !== p.d || pega)) REGLAS.forma(s, { i, q: ++M.q[i], t: t + 1, d: k < 0 && pega ? p.f : k, ...(pega ? { g: 1 } : {}) }); }); M.m += REGLAS.PASO; REGLAS.cuenta(s, M.m);
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.barba - 80, chico: T("La bandera de", "The flag of"), grande: T("Barbablanca", "Whitebeard") }, fichas: [{ de: E.barba + 180, a: E.muestra - 80, chico: T("El hombre más fuerte del mundo", "The strongest man in the world"), grande: T("Barbablanca", "Whitebeard") }] });
  if (entra.pasa("grito", u, 200)) audio.efecto("grito", 0.8); if (entra.pasa("barba", u, E.barba)) entra.destello("#ffe9b0", 0.45); if (entra.pasa("risa", u, E.barba + 260)) audio.efecto("risa"); if (entra.pasa("avienta", u, E.barba + AVIENTA)) { audio.efecto("avienta"); shake = 0.6; brillos(B.pos.clone().setY(B.pos.y + 1), 22, ["#ffc53a", "#ffffff"], { up: 3, spread: 3, size: 0.4 }); }
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.7); dichos.clear(); for (const g of guys) { g.lejos = true; g.visto = {}; } muestra.s = null; B.m = -1; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); for (const g of guys) { g.lejos = true; g.visto = {}; } mundo.limpia(); B.m = -1; view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2000 + k * 660)) { big(String(3 - k), 0.62); audio.efecto("cuenta"); }
}

// ---------- LA bandera ----------
/** `B` = lo que se ve de la bandera: quién la trae, de dónde viene volando y dónde va. Cambia cuando cambia `ban.m`. */
const B = { m: -1, who: -1, t: 0, dura: 1, de: V(), a: V(), pos: V(), alto: 1.6, tela: 0, agarrada: 0, cayo: true, dir: V(0, 1, 0) }, qb = new THREE.Quaternion(), mano = V(), asta = V();
/** `punto` = de dónde se agarra · `dir` = hacia dónde apunta el palo · `tela` = hacia dónde vuela (0 = a la derecha, π = a la izquierda) · `agarre` = a qué altura del palo está la mano. */
function ponBandera(punto, dir, tela, agarre, esc = 1, ola = 1) { const f = mundo.bandera; f.visible = true; asta.copy(dir).normalize(); f.quaternion.copy(qb.setFromUnitVectors(Y, asta)); f.scale.setScalar(esc); f.position.copy(punto).addScaledVector(asta, -agarre * esc); f.vuela.rotation.y = tela; f.u.ola.value = ola; B.pos.copy(f.position); B.dir.copy(asta); }
const enSuMano = (g, lado = "R") => { const h = g.bones[`hand${lado}`]; h.updateWorldMatrix(true, false); return mano.setFromMatrixPosition(h.matrixWorld); };
const dir = V(), punto = V();
/** En la mano de quien la trae: el palo un poco hacia atrás y la tela siempre de lado, para que se vea la calavera. */
function cargada(g, ms, dt, { barre = null, esc = 1.14 } = {}) {
  const h = enSuMano(g), sx = Math.sin(g.giro), sz = Math.cos(g.giro), quiere = Math.abs(sx) > 0.25 ? (sx > 0 ? PI : 0) : B.tela > PI / 2 ? PI : 0; B.tela += (quiere - B.tela) * Math.min(1, dt * 9);
  if (barre !== null) { const a = g.giro + mix(1.9, -2.1, suave(barre)); dir.set(Math.sin(a), 0.2, Math.cos(a)); } else dir.set(-sx * 0.26, 1, -sz * 0.2 + 0.04);
  if (B.agarrada < 1) { B.agarrada = Math.min(1, B.agarrada + dt * 6.5); const k = suave(B.agarrada); punto.lerpVectors(B.de, h, k); dir.lerp(Y, 1 - k); } else punto.copy(h); ponBandera(punto, dir, B.tela, barre !== null ? 0.45 : 0.62, esc, 1);
}
function bandera(v, t, ms, dt, esMuestra) {
  const sol = mundo.sol, domo = mundo.domo, luz = mundo.columnaLuz, aro = mundo.aroB; sol.visible = domo.visible = luz.visible = aro.visible = mundo.banderaS.visible = false;
  if (ended) { const g = guys[campeon]; if (!g) return void (mundo.bandera.visible = false); g.giro = 0; B.agarrada = 1; return cargada(g, ms, dt, { esc: 1.05 }); }
  if (u !== null && u >= E.barba && u < E.muestra) { // en la mano de Barbablanca… y la avienta
    const m = u - E.barba, h = enSuMano(barba, "L").clone(); if (m < AVIENTA) { ponBandera(h, dir.set(0.12 + Math.sin(ms / 500) * 0.03, 1, 0.05), 0, 0.5, 1.15); B.de.copy(h); return; } const k = (m - AVIENTA) / 900; punto.set(B.de.x + k * 0.9, B.de.y + 1.2 * k + Math.sin(PI * clamp(k * 0.7)) * 3.2, B.de.z + k * 1.6); return ponBandera(punto, dir.set(Math.sin(-k * 8), Math.cos(-k * 8), 0.2), 0, 0.5 + Math.min(0.8, k * 3), 1.15);
  }
  if (!v || !v.ban) return void (mundo.bandera.visible = false);
  const b = v.ban, who = esMuestra ? b.who : enManos(v, t); if (who !== -2 && b.m !== B.m) { // cambió de manos
    const nueva = B.m < 0; B.m = b.m; B.who = who; B.t = t; B.de.copy(B.pos); if (who < 0) { B.dura = nueva ? Math.max(1, b.at - b.a) : Math.max(320, b.at - t); if (nueva) { B.t = b.a; B.de.set(b.x0, 0, b.z0); } B.a.set(b.x, 0, b.z); B.alto = b.a >= b.at ? 0 : Math.hypot(b.x - b.x0, b.z - b.z0) > 3 ? 4.2 : 2.3; B.gira = b.x >= b.x0 ? -1 : 1; B.cayo = b.a >= b.at; B.agarrada = 0; } else { B.de.copy(mundo.bandera.position).addScaledVector(B.dir, 0.62); B.agarrada = nueva ? 1 : 0; }
  }
  if (B.who >= 0 && guys[B.who]) {
    const g = guys[B.who], p = v.players[B.who], o = g.root.position; if (!g.root.visible) return void (mundo.bandera.visible = false); const w = p.w?.ban && t >= p.w.a && t - p.w.a < BARRE ? (t - p.w.a) / BARRE : null; cargada(g, ms, dt, { barre: w }); sol.visible = true; sol.position.set(o.x, 0.03, o.z); sol.rotation.y = ms / 1300; sol.scale.setScalar(1.12 + Math.sin(ms / 170) * 0.05); domo.visible = t < p.cuida && v.phase === "play"; if (domo.visible) { const f = p.cuida - t; domo.position.set(o.x, 0.74, o.z); domo.scale.setScalar(0.98 + Math.sin(ms / 90) * 0.03); if (f < 260) domo.visible = Math.floor(ms / 60) % 2 === 0; } return;
  }
  const e = clamp((t - B.t) / B.dura), s = mundo.banderaS; if (e < 1) { punto.lerpVectors(B.de, B.a, e); punto.y = mix(B.de.y, 0, e) + Math.sin(PI * e) * B.alto; const a = B.gira * e * TAU * (B.alto > 3 ? 2 : 1); punto.y += (1 - Math.cos(a)) * 0.7; ponBandera(punto.add(V(0, 1.2, 0)), dir.set(Math.sin(a), Math.cos(a), 0.1), 0, 1.2, 1); s.visible = true; s.position.set(punto.x, 0.014, punto.z); s.scale.setScalar(0.5); }
  else { if (!B.cayo) { B.cayo = true; if (vivo) { mundo.onda(B.a, { r: 1.5, color: "#ffc93c", vida: 0.45 }); mundo.humo(B.a.clone().setY(0.1), 5, { size: 0.6, spread: 1.2, vida: 0.4 }); audio.efecto("planta", propio() < 0 ? 1 : 0.7); } } const q = Math.min(1, (t - B.t - B.dura) / 420), z = calm ? 0 : Math.sin(q * 16) * (1 - q) * 0.22; ponBandera(B.a, dir.set(0.07 + z + Math.sin(ms / 640) * 0.025, 1, 0.03), 0, 0, 1); s.visible = true; s.position.set(B.a.x, 0.014, B.a.z); s.scale.setScalar(0.5); }
  const libre = t >= b.at, k = 1 + Math.sin(ms / 190) * 0.07; aro.visible = true; aro.position.set(B.a.x, 0.032, B.a.z); aro.scale.setScalar(REGLAS.AGARRA * (libre ? k : 0.8)); aro.material.opacity = libre ? 0.95 : 0.4; luz.visible = libre; luz.position.set(B.a.x, 0.02, B.a.z);
}

// ---------- La gente en cada cuadro ----------
const ESTRELLAS = [], GOLPEA = 260, BARRE = 320, BAJO = -1.5, SALE = 420;
function estrella(k, pos, a) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.scale.setScalar(0.26); s.renderOrder = 10; scene.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.54, pos.y + 1.4 + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.36); }
let postesK = "";
function gente(v, t, ms, dt, esMuestra) {
  let mareos = 0; const yo = esMuestra ? -1 : propio(), jugando = v.phase === "play", trae = ended ? -1 : v.phase === "intro" ? -1 : B.who; const pk = JSON.stringify(v.postes); if (pk !== postesK) { postesK = pk; mundo.postes(v.postes); }
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo, pos = g.root.position; vacia(g); if (!p.in && v.sac && (v.sac.a === i || v.sac.b === i)) return; // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = p.in && !(u !== null && u >= E.barba && u < E.muestra); if (p.in && g.fuera) { g.fuera = false; g.lejos = true; } tags[i].classList.toggle("trae", i === trae); fichas[i].classList.toggle("trae", i === trae); if (!g.root.visible) { g.lejos = true; return; }
    const at = REGLAS.donde(v, p, t), k = jugando && p.k && t < p.k.u ? p.k : null, piso = (alto = true) => { g.sombra.visible = g.fondo.visible = g.aro.visible = alto && pos.y > -0.1; g.sombra.position.set(pos.x, 0.012, pos.z); g.sombra.scale.setScalar(0.56 * (1 - clamp(pos.y / 3) * 0.5)); for (const o of [g.fondo, g.aro]) { o.position.x = pos.x; o.position.z = pos.z; } };
    if (k?.agua) { // al agua helada
      const e = t - k.a, cae = k.hoyo ? 520 : REGLAS.VUELO, falta = k.u - t; g.giro = 0; g.vuelo = k.hoyo ? null : g.vuelo; if (g.lejos) { pos.set(k.x1, BAJO, k.z1); if (e > cae) g.visto.mojado = k.a; }
      if (e < cae && !g.lejos) { if (k.hoyo) { acercar(pos, { x: k.x1, z: k.z1 }, dt, 14, 6); pos.y = BAJO * (e / cae) ** 2; g.root.rotation.set(0, 0.2, 0); } else { const w = volar(g, k, t, dt, REGLAS.VUELO); pos.y = Math.sin(PI * clamp(w.e)) * 1.2 + BAJO * clamp(w.e) ** 2; g.root.rotation.set(0, Math.atan2(k.x0 - k.x1, k.z0 - k.z1), 0); g.root.rotateX(-w.e * 6.283); } g.anima("panic"); g.cara("ouch"); g.update(dt); return piso(pos.y > 0); }
      if (g.visto.mojado !== k.a) { g.visto.mojado = k.a; const f = V(k.x1, 0, k.z1); mundo.chapuzon(f); audio.efecto("agua", own || yo < 0 ? 0.9 : 0.4); if (own) { navigator.vibrate?.([60, 40, 160]); shake = Math.max(shake, 0.7); } } g.lejos = false; g.vuelo = null;
      if (falta < SALE) { const q = 1 - falta / SALE; if (g.visto.salio !== k.a) { g.visto.salio = k.a; g.visto.x = pos.x; g.visto.z = pos.z; audio.efecto("sale", own || yo < 0 ? 0.8 : 0.35); mundo.humo(pos.clone().setY(-0.5), 3, { tipo: "nieve", size: 0.7 }); for (let j = 0; j < 5; j++) mundo.dibujo("gota", pos.clone().setY(-0.4), { de: 0.24, a: 0.16, vida: 0.5, giro: 0, v: V((Math.random() - 0.5) * 2, 3, (Math.random() - 0.5) * 2), cae: 11, ancho: 0.75, hondo: -0.9 }); } pos.x = mix(g.visto.x, p.x, suave(q)); pos.z = mix(g.visto.z, p.z, suave(q)); pos.y = mix(BAJO + 0.3, 0, q) + Math.sin(PI * q) * 1.05; g.root.rotation.set(0, Math.atan2(p.x - g.visto.x, p.z - g.visto.z), 0); g.giro = g.root.rotation.y; g.anima("fly"); g.cara("open"); g.update(dt); return piso(pos.y > 0); }
      pos.x += (k.x1 - pos.x) * Math.min(1, dt * 8); pos.z += (k.z1 - pos.z) * Math.min(1, dt * 8); pos.y = BAJO + 0.42 + Math.sin(ms / 210 + i) * 0.07; g.root.rotation.set(0, corre(g.root.rotation.y, 0, Math.min(1, dt * 6)), Math.sin(ms / 160 + i) * 0.08); g.anima("panic"); g.cara("ouch"); if (ms > g.puff) { g.puff = ms + 260; mundo.onda(pos, { r: 0.9, vida: 0.7, color: "#dff4ff", y: -0.86 }); } g.update(dt); return piso(false);
    }
    if (k) { // salió volando
      const w = volar(g, k, t, dt, REGLAS.VUELO), e = w.e; g.giro = Math.atan2(k.x0 - k.x1, k.z0 - k.z1); g.lejos = false;
      if (e < 1) { pos.y = Math.sin(PI * clamp(e)) * 1.15; g.root.rotation.set(0, g.giro, 0); g.root.rotateX(-e * 6.283); g.anima("panic"); g.cara("ouch", 0.3); g.update(dt); g.visto.cayo = false; return piso(); }
      if (!g.visto.cayo) { g.visto.cayo = true; mundo.humo(V(at.x, 0.1, at.z), 5, { size: 0.7, up: 0.7, spread: 1.4, vida: 0.45 }); audio.efecto("cae", own || yo < 0 ? 1 : 0.4); }
      pos.y = 0; g.root.rotation.set(0, corre(g.root.rotation.y, 0.3, Math.min(1, dt * 8)), 0); g.anima("sit"); g.cara("stars"); if (mareos < 18) for (let q = 0; q < 3; q++) estrella(mareos++, pos, ms / 260 + (q * TAU) / 3); g.update(dt); return piso();
    }
    g.vuelo = null; const h = hacia(p.f), carga = i === trae && !ended, camina = jugando && p.d >= 0 && t > p.t - 80 && !paused() && t >= p.quieto, w = p.w && jugando && t >= p.w.a ? t - p.w.a : null, golpe = w !== null && !p.w.ban && w < GOLPEA ? w / GOLPEA : null, barre = w !== null && p.w.ban && w < BARRE ? w / BARRE : null;
    if (g.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 7) { pos.set(at.x, 0, at.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); } acercar(pos, at, dt, own ? 30 : 15, REGLAS.VEL); pos.y = 0;
    let anim = "idle", cara = "open", mira = barre !== null ? hacia(p.w.f) : h, giro = Math.atan2(mira.x, mira.z); if (v.phase === "fin") { const gana = i === v.gana; anim = gana ? "cheer" : "stand"; cara = gana ? "happy" : "cry"; giro = 0; }
    else if (camina) { anim = "run"; const vienen = carga && v.players.some((q, j) => j !== i && esta(q) && Math.hypot(guys[j].root.position.x - pos.x, guys[j].root.position.z - pos.z) < 2.6); cara = vienen ? "ouch" : carga ? "happy" : "open"; if (ms > g.puff) { g.puff = ms + (carga ? 130 : 190); mundo.humo(V(pos.x - h.x * 0.25, 0.05, pos.z - h.z * 0.25), 1, { size: 0.3, up: 0.4, spread: 0.3, vida: 0.34, cerca: 0.06, alpha: 0.85 }); if (carga) brillos(V(pos.x, 0.5, pos.z), 1, ["#ffd44a"], { up: 1.4, spread: 0.8, size: 0.24, life: 0.6 }); } }
    else if (u !== null && u < E.barba) anim = i % 3 ? "cheer" : "wave"; else if (carga) cara = "happy";
    g.giro = corre(g.giro, giro, Math.min(1, dt * (golpe !== null || barre !== null ? 40 : 16))); const gira = barre !== null ? mix(0.7, -0.8, suave(barre)) : 0; g.incl = mix(g.incl ?? 0, camina ? 0.1 : 0, Math.min(1, dt * 24)); g.root.rotation.set(g.incl, g.giro + gira, 0, "YXZ"); g.anima(anim); g.cara(cara); g.update(camina ? dt * (carga ? 1.05 : 1.15) : dt);
    if (golpe !== null) { const q = golpe < 0.24 ? suave(golpe / 0.24) : 1 - suave((golpe - 0.45) / 0.55); g.root.rotation.x = 0.36 * q; pos.y = 0.1 * q; turn(g, "spine", X, 0.22 * q); turn(g, "spine", Y, 0.5 * q); turn(g, "upperR", X, -1.65 * q); turn(g, "upperL", X, 0.7 * q); }
    if (carga || (v.phase === "fin" && i === v.gana)) { turn(g, "upperR", Z, barre !== null ? -1.1 : -0.8); turn(g, "upperR", X, -0.5); turn(g, "foreR", X, -0.6); }
    if (jugando && t < p.inm && p.k && !calm && !carga) prende(g, ms % 130 > 45); // parpadea mientras nadie le puede dar
    piso(); g.aro.material.opacity = jugando && t < p.inm ? 0.35 + Math.abs(Math.sin(ms / 70)) * 0.65 : 1;
  });
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}
/** Alguien se sacrifica: todos aparecen juntos y de frente en el centro; al acabar, cada quien sigue donde iba. */
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.escena(null); postesK = ""; B.m = -1; for (const g of guys) g.lejos = true; view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (esta(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; for (const e of ESTRELLAS) e.visible = false; } const fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length;
  mundo.escena(true); mundo.hielo([], 0, 0); rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i), f = Math.floor(n / fila), en = f ? rivales.length - fila : fila; vacia(g); g.root.visible = true; if (nueva) { g.root.position.set(n < 0 ? 0 : ((n % fila) - (en - 1) / 2) * 1.6, 0, n < 0 ? 3.5 : -f * 1.7); g.root.rotation.set(0, 0, 0); g.incl = 0; } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.update(dt); } });
}

// ---------- Barbablanca ----------
let dijo = { t: -9e9, text: "", hasta: 0 }; /** Lo que dice durante la partida (cortito y sin estorbar). */ const dice = (text, dura = 1500) => (dijo = { text, hasta: performance.now() + dura });
function capitan(v, t, ms, dt) {
  const g = barba; let anim = "idle", cara = "open", giro = Math.sin(ms / 2600) * 0.12, puno = 0, alza = 0; const cab = () => g.root.position.clone().setY(g.root.position.y + 3.25);
  if (u !== null && u >= E.barba && u < E.muestra) { const m = u - E.barba; giro = 0; if (m < 1250) { cara = "happy"; globo("b", "¡Gurararara!", cab(), "grande"); } else globo("b", T("¿Quién la aguanta, hijos?", "Who can hold it, my sons?"), cab(), "grande"); alza = m > AVIENTA - 250 && m < AVIENTA + 260 ? suave((m - AVIENTA + 250) / 200) * 1.5 : 0.8; }
  else if (v?.phase === "fin" || ended) { anim = "cheer"; cara = "happy"; } else if (v?.phase === "play") {
    const b = v.placas.find((q) => t > q.a - 420 && t < q.a + 620); if (b) { const e = t - b.a; giro = 0.5; puno = e < 0 ? -suave((e + 420) / 300) * 0.6 : 1 - suave((e - 300) / 320); if (al(`quiebra${b.a}`, t, b.a, 800)) { audio.efecto("quiebra"); shake = Math.max(shake, 1.1); navigator.vibrate?.([30, 30, 90]); const p = g.root.position.clone().add(V(1.9, 1.6, 1.5)); mundo.dibujo("quiebra", p, { de: 0.8, a: 5.4, vida: 0.95, giro: 0, orden: 9 }); mundo.dibujo("aro", p, { de: 0.6, a: 6, vida: 0.5, color: "#dff4ff" }); dice(T("¡A temblar!", "Let it shake!"), 1200); } }
  }
  if (ms < dijo.hasta && u === null && !ended && !paused()) globo("b", dijo.text, cab());
  g.root.rotation.y = corre(g.root.rotation.y, giro, Math.min(1, dt * 8)); g.anima(anim); g.cara(cara); g.update(dt); turn(g, "upperR", Z, -0.55); turn(g, "upperR", X, -0.35); turn(g, "foreR", X, -0.35); if (alza) { turn(g, "upperL", Z, 0.35); turn(g, "upperL", X, -alza); } if (puno) { turn(g, "upperL", X, -1.7 * Math.max(0, puno) + 0.8 * Math.max(0, -puno)); turn(g, "spine", Y, 0.6 * puno); }
  enSuMano(g); bisento.position.set(mano.x, g.root.position.y + 0.86, mano.z); bisento.rotation.set(0.04, -0.5 + g.root.rotation.y, -0.06);
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
function toma(v, t) {
  if (ended) { const n = guys.length; return { x: n === 8 || n === 6 ? -0.45 : 0, y: n > 3 ? 2.3 : 1.95, z: 0, w: n > 6 ? 7.4 : n > 4 ? 6.6 : 6, h: n > 3 ? 5.2 : 4.7, tilt: 0.13, dist: 14, e: 9 }; } const f = v && sacri.foco(), k = ancho(), muchos = v && v.players.filter(esta).length > 5;
  if (f) return f.de === "a" ? { x: 0, y: 1.1, z: 2.8, w: 4.3, h: 4.2, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { x: 0, y: 0.9, z: muchos ? 0.8 : 1.3, w: muchos ? 6.6 : 5.4, h: muchos ? 5.4 : 4.9, tilt: 0.46, dist: 14, e: 9 } : { x: 0, y: 2, z: 0, w: 5.6, h: 5, tilt: 0.16, dist: 14, e: 7 };
  const toda = { x: 0, y: 0.3, z: -0.4, w: plaza * 2 + 1.2, h: plaza * 1.68 + 2, tilt: 0.92, dist: 34, e: 5 }; if (!v) return toda;
  if (v.phase === "fin" && v.gana >= 0) { const o = guys[v.gana].root.position; return { x: o.x, y: 1.25, z: o.z, w: mix(5.4, 9, k), h: 5, tilt: 0.5, dist: 17, e: 3.4 }; }
  const b = REGLAS.ondea(v, t), bx = B.who >= 0 && guys[B.who]?.root.visible ? guys[B.who].root.position.x : b.x, bz = B.who >= 0 && guys[B.who]?.root.visible ? guys[B.who].root.position.z : b.z;
  if (me() < 0) return v.phase === "play" ? aTodos(toda, guys.flatMap((g, i) => (esta(v.players[i]) ? [g.root.position] : [])).concat({ x: bx, z: bz })) : toda; // en el stream, nadie se queda fuera del cuadro
  if (!esta(v.players[me()])) { // donde está la bandera, sin dejar fuera a la gente de cerca
    if (v.phase !== "play") return toda; let x0 = bx - 2, x1 = bx + 2, z0 = bz - 2, z1 = bz + 2; guys.forEach((g, i) => { if (!esta(v.players[i])) return; const q = g.root.position; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }); const w = clamp(x1 - x0 + 2.6, 9.5, plaza * 2 + 1.2), h = clamp((z1 - z0) * 0.8 + 3.6, 7, plaza * 1.68 + 2); return { x: mix((x0 + x1) / 2, bx, 0.18), y: 0.8, z: mix((z0 + z1) / 2, bz, 0.18) - 0.2, w, h, tilt: 0.9, dist: 30, e: 2 };
  }
  // la tuya: tú al centro, jalada hacia la bandera; si está lejos se abre un poco
  const p = guys[me()].root.position, q = v.players[me()], mia = B.who === me(), h = q.d >= 0 && v.phase === "play" ? hacia(q.d) : { x: 0, z: 0 }, dx = mia ? 0 : bx - p.x, dz = mia ? 0 : bz - p.z, l = Math.hypot(dx, dz) || 1, j = Math.min(2.5, l * 0.36) / l, lejos = clamp((l - 3.5) / 7); return abre({ x: p.x + dx * j + h.x * (mia ? 0.9 : 0.4), y: 0.7, z: p.z + dz * j + h.z * (mia ? 0.9 : 0.4), w: mix(9 + lejos * 2.4, 15 + lejos * 2, k), h: mix(7.4 + lejos * 1.6, (innerHeight > 560 ? 9 : 7.6) + lejos * 1.4, k), tilt: mix(0.92, 0.85, k), dist: 26, e: 5 }, completa({ r: plaza + 0.5 }), tactil);
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.barba) { const q = calm ? 0.7 : paso(u, 0, E.barba); return { x: 2 - q * 2, y: 4.4 - q * 0.5, z: -plaza * 0.55 - q * 2, w: mix(14, 27, k) - q * 2, h: 15.5 - q * 2, tilt: 0.24 + q * 0.1, yaw: calm ? 0 : 0.42 - q * 0.42, dist: 34, ...libre }; }
  if (u < E.muestra) { const q = calm ? 0.6 : paso(u, E.barba, E.muestra), p = mundo.barba; return { x: p.x + 0.1, y: p.y + 1.95, z: p.z, w: 6 - q * 0.9, h: 5.9 - q * 0.8, tilt: 0.03, yaw: calm ? 0 : -0.3 + q * 0.34, dist: 13, ...libre }; }
  const m = u - E.muestra, q = calm ? 1 : suave((m - 900) / 1500); return { x: mix(-1, 0.2, q), y: 0.9, z: 0.8, w: mix(mix(7.4, 8.6, q), 13, k), h: mix(6.8, 7.4, k), tilt: 0.72, yaw: 0, dist: 24 };
}
const raiz = document.documentElement.style; let topes = ""; const pone = (a, b) => { const k = `${a}·${b}`; if (k === topes) return; topes = k; raiz.setProperty("--mapa-top", `${a}px`); raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  if (MIRA && !ended) agranda(guys, SIZE, 1.25, v?.phase === "play" && u === null && !sacri.activo(), dt);
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")); if (marca) { const y = Math.round(marca.bottom) + 8; pone(y, wide ? 70 : y); $("reloj").style.top = wide ? `${Math.round((shown($("say")) || marca).bottom) + 6}px` : ""; }
  const free = { top: ended ? 24 : esp ? (wide ? 8 : esp.bottom + 6) : wide ? 10 : marca ? marca.bottom + 4 : 120, bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : sacri.activo() ? Math.round(H * (H < 480 ? 0.16 : 0.2)) : wide ? 10 : !$("pad").hidden ? 118 : 24, left: me() < 0 && wide && marca && !ended && !sacri.activo() && v?.phase === "play" ? marca.right + 4 : 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  const goal = { yaw: 0, ...free, ...toma(v, t) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.15, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H); pintaGlobos(); flecha(v, t, W, H);
}
/** La bandera no se ve en tu pantalla: una flecha en la orilla dice por dónde anda y quién la trae (su color). */
function flecha(v, t, W, H) {
  const f = $("flecha"); let on = v?.phase === "play" && u === null && !ended && !paused() && me() >= 0 && B.who !== me() && mundo.bandera.visible; if (on) { cam.copy(B.who >= 0 && guys[B.who] ? guys[B.who].root.position : B.a).setY(0.7); const [x, y] = project(cam), wide = W >= H, arriba = (wide || $("marca").hidden ? 8 : $("marca").getBoundingClientRect().bottom) + 42, izq = wide && !$("marca").hidden ? $("marca").getBoundingClientRect().right + 42 : 40, abajo = H - 46;
    on = x < izq - 44 || x > W + 4 || y < arriba - 44 || y > H + 4; if (on) { const cx = clamp(x, izq, W - 40), cy = clamp(y, arriba, abajo - (cx < 176 || cx > W - 160 ? 150 : 0)); f.style.setProperty("--x", `${cx}px`); f.style.setProperty("--y", `${cy}px`); f.style.setProperty("--r", `${Math.atan2(y - cy, x - cx)}rad`); f.style.setProperty("--c", B.who >= 0 ? color(B.who) : "#15263f"); } } f.hidden = !on;
}
/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mute", "sacri", "reloj"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, tapan = ended ? [] : ["marca"].map((id) => $(id)).filter((e) => !e.hidden).map((e) => e.getBoundingClientRect()), techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i]; g.hidden = cine || !w.root.visible; if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1] + (w.sube ? -18 : 0), w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    // a los pies: arriba va la bandera de quien la trae
    const [x, y] = project(cam.set(o.x, Math.min(0, o.y + 0.6), o.z + 0.62)), a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 20 || (i !== me() && tapan.some((b) => x > b.left && x < b.right && y < b.bottom + 6 && y > b.top - 60))) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y, w: a, h, orden: i === me() ? 0 : i === B.who ? 1 : 2 });
  });
  lista.sort((a, b) => a.orden - b.orden || a.y - b.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!q.podio) { const tope = techo(q.x, q.w); if (q.y < tope) q.y = tope; for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: los segundos de cada quien, con su barrita hacia la meta. Al terminar es EXACTAMENTE el resultado. */
function marcador(v) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!on) return; const top = Math.max(...v.players.map((p) => p.score));
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, antes = Number(n.textContent); if (antes !== p.score) { pon(n, String(p.score)); n.className = ""; void n.offsetWidth; n.className = p.score > antes ? "sube" : ""; f.style.setProperty("--n", clamp(p.score / v.meta).toFixed(3)); } f.classList.toggle("va", top > 0 && p.score === top); f.classList.toggle("casi", v.meta - p.score <= 5); f.classList.toggle("mira", !p.in && v.phase === "play"); });
}
const segs = (n) => T(`${n} ${n === 1 ? "segundo" : "segundos"}`, `${n} ${n === 1 ? "second" : "seconds"}`); let relojes = 0;
function script(v, t) {
  marcador(v); const r = $("reloj"), corriendo = v?.phase === "play" && !ended && u === null && !ensayo && !sacri.activo(), own = v?.players[propio()], e = v ? t - v.at : 0, left = v ? Math.ceil((v.until - t) / 1000) : 0; r.hidden = !(corriendo && left <= 30); if (!r.hidden) { pon(r.firstChild, String(Math.max(0, left))); pon(r.lastChild, ""); r.classList.toggle("ya", left <= 5); }
  if (!v || ended || ensayo) return; if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  const META = T(`Gana quien junte ${v.meta} segundos`, `First to ${v.meta} seconds wins`);
  if (v.phase === "intro") { const m = u - E.muestra, f = muestra.fase; if (m < 0) return say(""); if (m > MFIN) return say(META, T("No tienen que ser seguidos", "They don't have to be in a row")); return f === 0 ? say(T("¡Agarra la bandera!", "Grab the flag!"), "") : f === 1 ? say(T("Cada segundo con ella: 1 punto", "Each second with it: 1 point"), "") : f === 2 ? say(T("¡Un golpe y la suelta!", "One hit and they drop it!"), "") : say(T("¡Es de quien la agarre!", "Whoever grabs it, has it!"), ""); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), ""); }
    if (al("ya", e, 0, 1200)) { big(T("¡Por la bandera!", "Get the flag!"), 1); audio.efecto("ya"); } const casi = v.players.findIndex((p) => p.score >= v.meta - 5 && p.score < v.meta), modo = casi >= 0 || v.extra ? "casi" : "juego"; if (musica !== modo) audio.ponte((musica = modo));
    v.players.forEach((p, i) => { if (p.score >= v.meta - 5 && p.score < v.meta && !suena.has(`casi${i}`)) { suena.add(`casi${i}`); if (!vivo) return; audio.efecto("alarma"); big(i === propio() ? T("¡Te faltan 5!", "5 to go!") : T(`¡A ${arroba(i)} le faltan 5!`, `${arroba(i)} needs 5 more!`), 1.4, i !== propio() && propio() >= 0); dice(i === propio() ? T("¡Aguanta, hijo!", "Hold on, my son!") : T("¡Que alguien lo detenga!", "Somebody stop them!"), 1900); } });
    if (left <= 5 && left > 0 && left !== relojes) { relojes = left; audio.efecto("tic", left <= 3 ? 2 : 1); } if (v.extra && al("extra", 1, 0, 9e9)) { big(T("¡Van iguales!", "All tied up!"), 1.4); audio.efecto("alarma"); }
    const quien = B.who, chico = v.extra ? T("Gana quien se adelante", "Next to pull ahead wins") : META, tiembla = v.placas.some((b) => t >= b.a && t < b.u);
    if (own && !own.in) return say(sacri.mirando() ?? T("Mirando…", "Watching…"), T("Regresas en unos segundos", "You're back in a few seconds")); if (own?.k?.agua && t < own.k.u) return say(T("¡Al agua!", "Splash!"), T("Ya casi sales", "Climbing out…"));
    if (tiembla) return say(T("¡Sal del hielo rojo!", "Get off the red ice!"), T("Se va a hundir", "It's about to sink")); if (own && quien === propio()) return say(T("¡Tú la traes! ¡Corre!", "You have it! Run!"), T(`Te faltan ${segs(Math.max(0, v.meta - own.score))}`, `${segs(Math.max(0, v.meta - own.score))} to go`));
    if (quien >= 0) return say(T(`La trae ${arroba(quien)}`, `${arroba(quien)} has it`), own ? T("¡Pégale para que la suelte!", "Hit them so they drop it!") : chico); if (own && t < own.no) return say(T("Espera tantito…", "Hang on…"), T("Te la acaban de tirar", "You just lost it")); return say(T("¡Agarra la bandera!", "Grab the flag!"), chico);
  }
  if (v.phase === "fin") { const w = v.gana; if (al("fin", e, 0)) { musica = ""; audio.ponte("nada"); audio.efecto(w < 0 ? "risa" : "fin"); big(w < 0 ? T("¡Se acabó!", "It's over!") : w === propio() ? T("¡Ganaste!", "You won!") : T(`¡${arroba(w)} ganó!`, `${arroba(w)} wins!`), 2.2); if (w >= 0) for (let k = 0; k < 4; k++) setTimeout(() => brillos(guys[w].root.position.clone().setY(1.8), 22, CONFETI, { up: 5, spread: 2.6, size: 0.36, life: 1.3 }), k * 380); } return say(w < 0 ? T("Nadie jugó", "Nobody played") : T(`Aguantó ${segs(v.players[w].score)}`, `Held it for ${segs(v.players[w].score)}`), ""); }
}
let musica = "";
/** Tu círculo, a quién alcanzas y el botón. */
function guia(v, t, ms) {
  const i = me(), p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !ended && !paused() && esta(p) && u === null, libre = va && !REGLAS.tirado(p, t), pos = guys[i]?.root.position, mia = va && REGLAS.lleva(v, i); mio.visible = Boolean(libre); if (libre) { mio.position.set(pos.x, 0.034, pos.z); mio.material.color.set(!mia && v.ban.who < 0 && t < p.no ? "#ff5a4a" : "#ffffff"); }
  const listo = libre && REGLAS.puedePegar(v, i, t), who = libre && t > p.g + 60 ? REGLAS.apunta(v, i, t, p.f) : -1; objetivo.visible = who >= 0; if (who >= 0) { const q = guys[who].root.position; objetivo.position.set(q.x, 0.036, q.z); objetivo.scale.setScalar(1 + Math.sin(ms / 90) * 0.08); }
  if (v?.phase === "play" && !ensayo && t - v.at > 12000) $("teclas").hidden = true; const b = $("pega"); if (b.classList.contains("ban") !== mia) { b.classList.toggle("ban", mia); const s = mia ? T("Banderazo", "Flag swing") : T("Golpear", "Hit"); pon(b.lastChild, s); b.setAttribute("aria-label", s); } b.classList.toggle("ya", who >= 0 && listo); b.classList.toggle("no", !libre); b.style.setProperty("--k", mia ? clamp((p.g + REGLAS.OTRA - t) / REGLAS.OTRA) : 0);
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = practican(t); while (ensayo && (w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") { practica(); break; } } if (hubo && ensayo) deLaSala(copia(REGLAS.view(ensayo))); }
  const t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null, [w, h] = mv ? [mv, m] : [v, t]; script(v, t); reune(room.pausedAt ? 0 : dt);
  if (v && !paused()) { if (!ended) { novedades(w, h, mv ? "m" : ""); gente(w, h, ms, dt, Boolean(mv)); for (const q of mundo.hielo(w.placas, h, ms)) if (vivo) { const o = V(q.x, 0, q.z); if (q.h === "hunde") { audio.efecto("hunde", 0.8); mundo.chapuzon(o, 1.4); mundo.esquirlas(o.clone().setY(0.2), 14); } else mundo.humo(o.setY(0.1), 5, { tipo: "nieve", size: 0.8, spread: 1.6 }); } if (w.placas.some((b) => h >= b.a && h < b.u && al(`raja${b.id}`, h, b.a, 700))) audio.efecto("truena", 0.8); } else guys.forEach((g) => g.update(dt)); }
  else if (!v) guys.forEach((g, i) => { const a = (i / guys.length) * TAU + 0.4; g.root.position.set(Math.cos(a) * plaza * 0.5, 0, Math.sin(a) * plaza * 0.5); g.root.rotation.y = 0; g.anima("idle"); g.update(dt); vacia(g); g.sombra.visible = g.aro.visible = g.fondo.visible = true; for (const o of [g.sombra, g.aro, g.fondo]) { o.position.x = g.root.position.x; o.position.z = g.root.position.z; } });
  capitan(v, t, ms, dt * (room.pausedAt ? 0.3 : 1)); if (!sacri.activo()) bandera(v ? w : null, h, ms, dt, Boolean(mv)); frameCamera(dt, v, t); guia(v, t, ms); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() {
  mundo.llena(); estrella(0, V(0, 1, 0), 0); for (const g of guys) { g.root.visible = true; for (const o of [g.sombra, g.fondo, g.aro]) o.visible = true; } mio.visible = objetivo.visible = true; mundo.postes([0, 1, 2].map((v) => ({ x: v * 2 - 2, z: 2, r: 0.5, v }))); mundo.columnaLuz.visible = mundo.aroB.visible = mundo.sol.visible = mundo.domo.visible = true;
  await stage.calienta(crew, [barba, ...guys], mundo.DIBUJOS); mundo.hielo([], 0, 0); mundo.postes([]); postesK = ""; mundo.limpia(); ESTRELLAS[0].visible = false; for (const g of guys) vacia(g); mio.visible = objetivo.visible = false; view = null;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, meta = Number(HASH.get("meta")) || REGLAS.META, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto,@caro,@dani").split(",").slice(0, REGLAS.MAX), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, meta, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => {
    if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (sacri.prueba(R, s, t) || any) send();
    solos(s, t, entraJ);
  }, 16);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); await Promise.race([Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), new Promise((f) => setTimeout(f, 4000))]).catch(() => {}); progress(75);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([barba, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, hora: () => now(), get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, get barba() { return barba; }, get flag() { return B; }, set ritmo(k) { hora(); ritmo = k; } };
