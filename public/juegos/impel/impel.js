// «La fuga de Impel Down»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en impel-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&r=5][&lag=160][&bucle=1][&ya=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres)
// Correr: ◀ ▶ y BRINCA (o flechas / A D y Espacio); mantener = más alto, y pegado a una pared brinca de ella. Poner: arrastrar, Girar (R) y Poner aquí (Espacio o clic).
// Cada quien corre aparte: `sims[i]` = lo que dijo la sala (`base`) + lo mío que todavía no confirma (`mios`), contado aquí con la MISMA cuenta (`REGLAS.corre`). Lo mío va a la hora de ahorita y lo de los demás
// `DEMORA` atrás, para que nunca brinquen de lugar. Una pieza solo se puede poner si queda una salida: la busca este teléfono en otro hilo (impel-busca.js) y la sala nada más camina esa ruta.
import * as THREE from "three";
import * as REGLAS from "./impel-reglas.js";
import * as audio from "./impel-audio.js";
import { crearBots } from "./impel-bot.js";
import { alisa, buscador } from "./impel-busca.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo, MX } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
const CONFETI = ["#ffc53a", "#ffffff", "#6ad8ff", "#e23b32", "#ffe89a"];
const PALOMA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"><path d="m4.500 12.500 5 5 10-11"/></svg>', TACHE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4.500" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());
const { ANCHO, ALTO, H, MS, PIEZAS, W } = REGLAS;

/** Cómo se llama cada pieza, de qué es (roja = trampa · azul = se pisa · dorada = quita una o da puntos) y cómo se dice que tumbó a alguien. */
const PIEZA = {
  cera: [T("Cera", "Wax"), "pisa"], cerita: [T("Cera chica", "Small wax"), "pisa"], goma: [T("Goma", "Rubber"), "pisa"], hielo: [T("Hielo", "Ice"), "pisa"],
  agujas: [T("Navajas", "Blades"), "mala", T("las navajas", "the blades")], agujas2: [T("Navajas dobles", "Double blades"), "mala", T("las navajas", "the blades")], mazo: [T("Mazo", "Mace"), "mala", T("el mazo", "the mace")],
  canon: [T("Cañón", "Cannon"), "mala", T("el cañón", "the cannon")], lumbre: [T("Lumbre", "Fire"), "mala", T("la lumbre", "the fire")], bomba: [T("Bala de Buggy", "Buggy Ball"), "quita"], bolsa: [T("Bolsa de Berries", "Bag of Berries"), "premio"],
};
const TIPO = { mala: [T("Trampa", "Trap"), "#e0483a", "#b3261a"], pisa: [T("Se pisa y tapa trampas", "Platform, blocks traps"), "#3f8fd8", "#1f5f9e"], quita: [T("Quita una pieza", "Removes a piece"), "#e0a51f", "#8a5d00"], premio: [T("Sal con ella: +2", "Escape with it: +2"), "#e0a51f", "#8a5d00"] };
/** Los pisos de Impel Down, uno por mapa (en el orden de TORRES). */
const PISO = [T("Infierno Carmesí", "Crimson Hell"), T("Infierno Helado", "Freezing Hell"), T("Infierno del Hambre", "Starvation Hell"), T("Infierno Ardiente", "Blazing Hell")];

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, CHICO = 0.45, GRANDE = 0.72, JEFE = 0.62;
let mundo, crew, jefe, guys = [], fant = [], podio = [], fotos = {}, shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const gira = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], fichas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `ensayo` = la práctica mientras esperas. */
let base = null, mios = [], qn = 0, enviado = 0, sims = [], ensayo = null; const dichos = new Set();
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
const copia = (x) => JSON.parse(JSON.stringify(x));

// ---------- La carrera de cada quien ----------
/** Los demás se ven `DEMORA` atrás · `SEGURO` = cuánto se espera para enseñar que alguien cayó si la sala todavía no lo dice. */
const DEMORA = 180, SEGURO = 260;
const mete = (p, n, b, q) => { p.q = q; p.c.push([Math.max(p.n, p.c.at(-1)?.[0] ?? 0, n), b, q]); };
/** Una carrera contada aquí: `p` = cómo va en su último paso; `x`, `y` = un paso antes (se dibuja en medio, para que se mueva parejo). */
function rehaz(i) { const p = structuredClone(base.players[i]); if (i === propio()) for (const m of mios) if (m.q > p.q && !p.fin) mete(p, m.n, m.b, m.q); return { p, x: p.e.x, y: p.e.y }; }
/** La lleva hasta el paso `f` (con fracción). `ve(p, antes)` = se llama en cada paso, para oír y ver lo que hizo. */
function lleva(S, m, f, libre, ve) {
  const p = S.p, N = Math.ceil(f); while (!p.fin && p.n < N) { const { x, y, vx, vy, su } = p.e; S.x = x; S.y = y; REGLAS.corre(m, p, p.n + 1, libre); ve?.(p, { x, y, vx, vy, su }); }
  const k = p.fin || p.n !== N ? 1 : clamp(f - (N - 1)); S.vx = mix(S.x, p.e.x, k); S.vy = mix(S.y, p.e.y, k); return S;
}
/** Cambió la carrera (otra ronda, o siguió después de una pausa): lo de antes ya no vale. */
const deCero = () => { mios = []; enviado = 0; sims = []; };
function deLaSala(v) {
  const a = base, i = me(); base = v; if (!a || a.at !== v.at || a.phase !== v.phase || a.ronda !== v.ronda) deCero(); else sims.forEach((S) => S && (S.sucia = true));
  if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); }
}
/** La carrera de `i` al paso `f`. Si la sala dijo otra cosa, se vuelve a contar y llega ahí poco a poco (`g.dx`, `g.dy`): nunca brinca. */
function carrera(i, m, f, ve) {
  let S = sims[i]; const g = guys[i]; if (!S) { S = sims[i] = rehaz(i); S.vx = S.p.e.x; S.vy = S.p.e.y; g.dx = g.dy = 0; } else if (S.sucia) { lleva(S, m, f, false); const { vx, vy } = S; S = sims[i] = rehaz(i); lleva(S, m, f, false, ve); g.dx += vx - S.vx; g.dy += vy - S.vy; if (Math.hypot(g.dx, g.dy) > 3) g.dx = g.dy = 0; return S; }
  return lleva(S, m, f, Boolean(ensayo), ve);
}

// ---------- La gente: presos con rayas de su color ----------
const ROPA = TRAJES.preso.ropa;
function muneco(g, i) { g.root.scale.setScalar(CHICO); scene.add(g.root); g.sombra = mundo.sombra(0.5); g.bolsa = mundo.cargada(); scene.add(g.bolsa); return Object.assign(g, { i, giro: 0, dx: 0, dy: 0, aplasta: 0, puff: 0, paso: 0, visto: 0, fin: null, x: null }); }
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root, g.sombra, g.bolsa); for (const f of fant) f.quita(); for (const id of ["tags", "marca"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null; sims = []; $("marca").className = `m${room.seats.length}`;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: ROPA, traje: s.traje }), i)); fant[i] ??= mundo.crearFantasma();
    const t = el("div", { className: `tag${own ? " me" : ""}` }); t.append(nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}` }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("em"), el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
}
function arma() { if (mundo) return; mundo = crearMundo(stage); mundo.base(0); jefe = crew.crear({ color: COLORES[0], ropa: TRAJES.magellan.ropa }); jefe.root.scale.setScalar(JEFE); scene.add(jefe.root); }

// ---------- Textos ----------
let said = ""; function say(text, small = "", mal = false) { const k = `${text}·${small}·${mal}`; if (k === said) return; said = k; const s = $("say"), d = s.firstChild; s.hidden = !text; s.classList.toggle("mal", mal); d.children[0].textContent = text; d.children[1].textContent = small; }
let dicho = ""; /** Abajo, donde iban los botones (teléfono parado); en las demás pantallas, donde siempre. */ function abajo(text, small = "") { if (forma() !== "alto") { if (dicho) { dicho = ""; $("dice").hidden = true; } return say(text, small); } say(""); const k = `${text}·${small}`; if (k === dicho) return; dicho = k; const d = $("dice"); d.hidden = !text; d.firstChild.children[0].textContent = text; d.firstChild.children[1].textContent = small; }
const calla = () => { if (dicho) { dicho = ""; $("dice").hidden = true; } };
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techo() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 12) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techo() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
/** "alto" = teléfono parado (los puntos van arriba) · "medio" = casi cuadrada, como OBS · "ancho" = lo que toca hacer va a la derecha de la torre. */
const forma = () => { const k = innerWidth / innerHeight; return k < 0.75 ? "alto" : k < 1.3 ? "medio" : "ancho"; };
const techo = () => (forma() !== "alto" || document.documentElement.classList.contains("cine") ? 8 : Math.max(8, ...["marca", "say"].map((id) => ($(id).hidden ? 8 : $(id).getBoundingClientRect().bottom))));
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan en la ronda siguiente. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["de esta ronda", "for this round"], regreso: () => (base?.des || base?.ronda >= base?.rondas ? "" : T("Regresas en la siguiente ronda, con tus puntos", "You're back next round, points and all")), suelta: (i) => (guys[i].sombra.visible = false), esconde: (i) => (guys[i].sombra.visible = false) });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Pon una pieza y corre a la puerta. Si llegan todos, nadie suma. ¡Practica!", "Place a piece and race to the door. If everyone makes it, nobody scores. Practice!") })] : []));
}
const puntos = (n) => T(`${n} ${n === 1 ? "punto" : "puntos"}`, `${n} ${n === 1 ? "point" : "points"}`);
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], nadie = room.view && room.view.gana < 0;
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [puntos(p.score), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const orden = (room.view?.players ?? []).map((p, i) => [p.tumbo ?? 0, i]).sort((a, c) => c[0] - a[0]), malo = orden[0]?.[0] >= 1 && orden[0][0] > (orden[1]?.[0] ?? 0) ? orden[0] : null;
  $("panel").replaceChildren(el("h2", { textContent: nadie ? T("Nadie jugó", "Nobody played") : own?.place === 1 ? T("¡Te escapaste!", "You escaped!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), list, ...(malo ? [el("div", { className: "malvado" }, el("span", { textContent: T("Quien tumbó a más:", "Took down the most:") }), el("b", { textContent: `${arroba(malo[1])} · ${malo[0]}` }))] : []), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "teclas", "say", "marca", "big", "dice", "cartas", "tabla"]) $(id).hidden = true; $("panel").hidden = false; for (const g of guys) g.bolsa.visible = false; said = dicho = ""; for (const f of fant) f.quita(); document.body.classList.add("podio"); entra.destello("#fff3c4", 0.7); view = null; mundo.limpia(); mundo.lugar("mar");
  // Los tres primeros en sus barriles; los demás atrás, en una tarima, donde también se ven.
  const atras = rank.length - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.3), largo = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.3 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.65 : 0; /* nadie queda justo detrás de quien ganó */ if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(largo, 2, 1.3).translate(centro, 1, -1.9), mundo.toon("#98a3b4"), 0.035); mundo.pon(d, new THREE.BoxGeometry(largo + 0.1, 0.12, 1.4).translate(centro, 2, -1.9), mundo.toon("#eef3f8"), 0.02); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], c = color(p.seat), alto = k < 3 ? [1.25, 0.8, 0.5][k] : 2.06, x = k < 3 ? [0, -1.85, 1.85][k] : lugar(k - 3), z = k < 3 ? 0.7 : -1.8; if (k < 3) { const d = new THREE.Group(); mundo.pon(d, new THREE.CylinderGeometry(0.66, 0.72, alto, 32).translate(0, alto / 2, 0), mundo.toon(c), 0.03); for (const y of [0.1, alto - 0.04]) mundo.pon(d, new THREE.CylinderGeometry(0.74, 0.74, 0.09, 32).translate(0, y, 0), mundo.toon("#ffcf3f"), 0.02); d.position.set(x, 0, z); scene.add(d); podio.push(d); }
    limpio(g); g.podio = V(x, alto, z); g.atras = k > 2; /* su nombre va arriba: abajo le taparía la cara a quien está enfrente */ g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(GRANDE); g.giro = k < 3 ? [0, 0.25, -0.25][k] : 0; g.root.rotation.set(0, g.giro, 0); tags[p.seat].classList.remove("out"); tags[p.seat].classList.toggle("mini", k > 2); const gano = k === 0 && !nadie; g.anima(gano ? "cheer" : k < 3 ? "wave" : k === n - 1 ? "sit" : "idle"); g.cara(gano ? "happy" : k === n - 1 ? "cry" : "open");
  });
  audio.ponte("calma"); audio.volumen(0.12); if (!nadie) { audio.efecto("gana"); mundo.festeja(1.6); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, 3.2, 1.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420); }
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; arma(); const antesK = seats.key; seats(); if (vivo && antesK !== seats.key) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); if (guys[i]) mundo.humo(guys[i].root.position.clone(), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = `${v.phase}${v.ronda}`; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m, f, i }) {
  if (!playing() || !base || !base.players[i]) return; const p = base.players[i]; if (f) { if (base.phase === "pon" && !p.puso) p.f = f; return; } if (base.phase !== "play") return;
  const mio = i === me() ? mios.find((q) => q.q === m[2]) : null; if (!REGLAS.forma(base, i, m)) return; if (i === me()) { qn = Math.max(qn, m[2]); mios = mios.filter((q) => q.q > m[2]); if (mio && mio.n === m[0] && mio.b === m[1]) return; } /* ya lo tenía contado igual */ if (sims[i]) sims[i].sucia = true;
}
/** Como si apenas llegara: sin nada de la caída anterior. */
function limpio(g) { g.fin = null; g.dx = g.dy = 0; g.aplasta = 0; g.visto = 0; g.sombra.visible = false; g.root.rotation.set(0, g.giro, 0); }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); base = null; deCero(); dichos.clear(); suena.clear(); for (const g of guys) { limpio(g); g.root.visible = true; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); suelta(); }
function phase(v, antes) {
  countdown = 9; tags.forEach((t) => t.classList.remove("out")); suelta(); if (v.phase !== "pon") { mi = null; for (const f of fant) f.quita(); } if (v.phase === "intro") audio.volumen(0.3); if (v.phase === "escoge" || v.phase === "lista") for (const g of guys) limpio(g); if (v.phase === "escoge") { suena.clear(); dichos.clear(); eleg = null; } if (v.phase === "lista") suena.clear();
  if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}

// ---------- Escoger la pieza ----------
let eleg = null, repartida = "", medida = "";
const tarjeta = (k, i, clase = "") => { const [n, tipo] = PIEZA[k], b = el(clase ? "div" : "button", { className: `carta ${clase}` }, el("img", { src: fotos[k] ?? "", alt: "" }), el("b", { textContent: n }), el("small", { textContent: TIPO[tipo][0] })); if (!clase) b.type = "button"; b.style.setProperty("--t", TIPO[tipo][1]); b.style.setProperty("--tx", TIPO[tipo][2]); b.style.setProperty("--i", i); return b; };
/** Las tarjetas. En tu teléfono, tus 3; si nada más miras (OBS), un renglón por persona con las suyas y cuál escogió. */
function tarjetas(v, t) {
  const c = $("cartas"), on = Boolean(v) && v.phase === "escoge" && !ended && !paused() && u === null; if (!on) { if (!c.hidden) { c.hidden = true; repartida = ""; } return; } const yo = propio(), mias = yo >= 0 && v.players[yo]?.in, n = v.players.length;
  if (repartida !== `${v.ronda}${mias}`) {
    repartida = `${v.ronda}${mias}`; c.hidden = false; medida = ""; c.classList.toggle("todas", !mias);
    c.replaceChildren(mias ? el("div", {}, ...v.players[yo].op.map((k, e) => { const b = tarjeta(k, e); b.addEventListener("click", () => escoge(e)); return b; })) : el("div", {}, ...v.players.map((p, i) => { const f = el("div", { className: "mano" }, nombre(arroba(i)), ...p.op.map((k, e) => tarjeta(k, i + e, "chica"))); f.style.setProperty("--c", color(i)); return f; })));
  }
  const r = c.getBoundingClientRect(), k = `${Math.round(r.width)}·${Math.round(r.height)}`; if (k !== medida && r.height > 60) { medida = k; if (mias) { const w = Math.floor(Math.min((r.width - 18) / 3, r.height * 0.74, 190)); c.firstChild.style.setProperty("--cw", `${w}px`); c.firstChild.style.setProperty("--w", `${w * 3 + 19}px`); } else { const h = Math.floor(Math.min((r.height - (n - 1) * 5) / n - 10, (Math.min(r.width, 560) * 0.72 - 32) / 3 / 1.12, 128)); c.firstChild.style.setProperty("--ch", `${h}px`); c.classList.toggle("bajas", h < 74); } }
  if (eleg && (v.players[yo]?.tiene === eleg.e || performance.now() - eleg.ms > 800)) eleg = null;
  v.players.forEach((p, i) => { if (mias && i !== yo) return; const q = mias ? (eleg?.e ?? p.tiene) : p.tiene, l = (mias ? c.firstChild : c.firstChild.children[i]).querySelectorAll(".carta"); l.forEach((b, e) => { b.style.setProperty("--c", color(i)); b.classList.toggle("de", e === q); b.classList.toggle("otro", q >= 0 && e !== q); }); }); void t;
}
function escoge(e) { const v = base, yo = propio(); audio.abrir(); if (yo < 0 || !v || v.phase !== "escoge" || paused() || !v.players[yo].in || (eleg?.e ?? v.players[yo].tiene) === e || now() >= v.until) return; eleg = { e, ms: performance.now() }; audio.efecto("toma"); navigator.vibrate?.(20); sala.jugada({ e }); }

// ---------- Poner la pieza ----------
/** ¿Se puede salir con esa pieza ahí? Si la salida de antes ya no sirve, se busca otra en un Worker (o aquí, de a poquito, si el navegador no lo deja). */
let obrero = null, pedida = 0, aqui = null; const sabidas = new Map(), porId = new Map();
const contesta = (id, ruta) => { const k = porId.get(id); porId.delete(id); if (k) sabidas.set(k, ruta || null); };
try { obrero = new Worker(new URL("./impel-busca.js", import.meta.url), { type: "module" }); obrero.onmessage = ({ data }) => contesta(data.id, data.ruta); obrero.onerror = () => { obrero = null; porId.clear(); if (mi) mi.llave = ""; }; } catch { obrero = null; }
function pregunta(k, v, p) {
  if ([...porId.values()].at(-1) === k) return; const id = ++pedida; porId.clear(); porId.set(id, k); if (sabidas.size > 400) sabidas.clear(); const s = { mapa: v.mapa, level: v.level, ronda: v.ronda, piezas: v.piezas };
  if (obrero) obrero.postMessage({ id, s, p }); else { const m = REGLAS.con(s, p); aqui = { id, m, b: buscador(m) }; }
}
const llave = (v, p) => `${v.mapa}${v.level}|${v.piezas.map((q) => q.id).join()}|${p.k}${p.x},${p.y},${p.g}`;
function revisa(v, p, k = llave(v, p)) { if (!REGLAS.cabe(v, p)) return { estado: "mal", por: "lugar" }; const m = REGLAS.con(v, p); if (REGLAS.sirve(m, v.ruta)) return { estado: "bien", ruta: v.ruta, m }; const r = sabidas.get(k); if (r !== undefined) return r ? { estado: "bien", ruta: r, m } : { estado: "mal", por: "salida", m }; pregunta(k, v, p); return { estado: "piensa", m }; }
/** Mi pieza: { k, x, y, g, estado: bien | piensa | mal, por, ruta, quiere, enviada }. */
let mi = null;
const medio = (k, g) => { const [w, h] = REGLAS.tam({ k, g }); return { w, h }; };
/** Empieza en un lugar que ya sirve, lo más al centro. */
function empieza(v, yo) {
  const k = REGLAS.trae(v.players[yo]); if (!k) return; const { w, h } = medio(k, 0), l = []; if (k === "bomba") for (const q of v.piezas) { if (q.r < v.ronda) l.push([q.x, q.y]); } else for (let x = 0; x <= W - w; x++) for (let y = 1; y <= H - h; y++) l.push([x, y]); const lejos = ([x, y]) => Math.hypot((x + w / 2 - W / 2) * 1.2, y + h / 2 - H / 2 + (yo % 3) * 1.4 - 1.4);
  l.sort((a, b) => lejos(a) - lejos(b)); mi = { ronda: v.ronda, k, x: l[0]?.[0] ?? 0, y: l[0]?.[1] ?? 1, g: 0, estado: "piensa", por: "", ruta: null, llave: "", quiere: false, enviada: 0, hora: 0, mandado: "", dx: 0, dy: 0 }; let n = 0; for (const [x, y] of l) { const p = { k, x, y, g: 0 }; if (!REGLAS.cabe(v, p)) continue; if (n++ > 30) break; if (REGLAS.sirve(REGLAS.con(v, p), v.ruta)) { mi.x = x; mi.y = y; break; } }
}
/** Hasta dónde alcanza cada trampa: para saber si la que pongo le estorba a una. */
const alcanza = (q) => (q.k === "mazo" ? (q.ar ? q.ar[1] : PI) : q.k === "lumbre" ? q.al + q.ba : q.al);
const frena = (m, v) => { const antes = REGLAS.torre(v).malas; return m.malas.some((q) => { const a = q.id && antes.find((o) => o.id === q.id); return a && alcanza(a) - alcanza(q) > 0.3; }); };
/** En cada cuadro mientras la pongo: si cabe, si se puede salir, y dónde la ven los demás. */
function pone(v, t) {
  const yo = propio(), p = v?.players[yo], on = Boolean(p?.in) && v.phase === "pon" && !p.puso && !paused() && u === null && !ended; if (!on) { if (mi && (!v || v.phase !== "pon" || p?.puso)) mi = null; return; } if (!mi || mi.ronda !== v.ronda) empieza(v, yo); if (!mi) return; const ms = performance.now();
  if (aqui) { const r = aqui.b.sigue(6); if (r) { contesta(aqui.id, r.ruta && alisa(aqui.m, r.ruta)); aqui = null; } }
  const k = llave(v, mi); if (k !== mi.llave || mi.estado === "piensa") { const r = revisa(v, mi, k); if (k !== mi.llave) { const m = r.m ?? REGLAS.con(v, mi); mi.m = m; mi.mala = m.malas.find((q) => q.id === 0) ?? null; mi.frena = Boolean(PIEZAS[mi.k].pisa) && frena(m, v); } Object.assign(mi, { llave: k, estado: r.estado, por: r.por ?? "", ruta: r.ruta ?? null }); }
  if (mi.enviada && ms - mi.enviada > 1200) mi.enviada = 0; if (mi.quiere && mi.estado !== "piensa" && !mi.enviada) clava();
  const d = `${mi.x},${mi.y},${mi.g}`; if (mi.estado === "bien" && d !== mi.mandado && ms - mi.hora > 110 && t < v.until && !mi.enviada) { mi.mandado = d; mi.hora = ms; sala.jugada({ f: [mi.x, mi.y, mi.g], ...(mi.ruta === v.ruta ? {} : { r: mi.ruta }) }); }
}
function clava() {
  if (!mi || mi.enviada) return; audio.abrir(); if (mi.estado === "piensa") { mi.quiere = true; return; } mi.quiere = false; if (mi.estado === "mal") { audio.efecto("no"); const b = $("pone"); b.classList.remove("nel"); void b.offsetWidth; b.classList.add("nel"); navigator.vibrate?.([30, 40, 30]); return; }
  mi.enviada = performance.now(); navigator.vibrate?.(35); sala.jugada({ p: [mi.x, mi.y, mi.g], ...(mi.ruta === base.ruta ? {} : { r: mi.ruta }) });
}
function lleva_a(x, y) { if (!mi || mi.enviada) return; const { w, h } = medio(mi.k, mi.g), nx = clamp(Math.round(x), 0, W - w), ny = clamp(Math.round(y), mi.k === "bomba" ? 0 : 1, H - h); if (nx === mi.x && ny === mi.y) return; mi.x = nx; mi.y = ny; mi.quiere = false; audio.efecto("mueve"); }
function voltea() { if (!mi || mi.enviada || !PIEZAS[mi.k].gira) return; audio.abrir(); const a = medio(mi.k, mi.g), g = mi.g ? 0 : 1, b = medio(mi.k, g); mi.x = clamp(Math.floor(mi.x + (a.w - b.w) / 2), 0, W - b.w); mi.y = clamp(Math.floor(mi.y + (a.h - b.h) / 2), 1, H - b.h); mi.g = g; mi.quiere = false; audio.efecto("gira"); }
const rayo = new THREE.Raycaster(), pared = new THREE.Plane(V(0, 0, 1), 0), ndc = new THREE.Vector2(), toco = V();
/** En qué cuadro de la torre cae ese punto de la pantalla. */
function enTorre(px, py) { rayo.setFromCamera(ndc.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), camera); return rayo.ray.intersectPlane(pared, toco) ? [toco.x + W / 2, toco.y] : null; }
let jala = null;
/** El dedo: si empieza sobre la pieza (o casi), la jala desde ahí; si no, la pieza va arribita del dedo para que se vea. El mouse la lleva pegada. */
function agarra(e) {
  const q = enTorre(e.clientX, e.clientY); if (!q || !mi) return; const { w, h } = medio(mi.k, mi.g), dedo = e.pointerType !== "mouse", cerca = q[0] > mi.x - 1.1 && q[0] < mi.x + w + 1.1 && q[1] > mi.y - 1.1 && q[1] < mi.y + h + 1.1; jala = { id: e.pointerId, dx: dedo && cerca ? mi.x - q[0] : -w / 2, dy: dedo && cerca ? mi.y - q[1] : dedo ? 1.1 : -h / 2 }; lleva_a(q[0] + jala.dx, q[1] + jala.dy);
}
function arrastra(e) { const q = enTorre(e.clientX, e.clientY); if (!q || !mi) return; if (e.pointerType === "mouse" && !jala) { if (q[0] < -0.4 || q[0] > W + 0.4 || q[1] < 0 || q[1] > H + 0.4) return; const { w, h } = medio(mi.k, mi.g); return lleva_a(q[0] - w / 2, q[1] - h / 2); } if (jala?.id === e.pointerId) lleva_a(q[0] + jala.dx, q[1] + jala.dy); }

// ---------- Correr ----------
/** Lo apretado: 1 = izquierda · 2 = derecha · 4 = brincar. Con las dos flechas manda la última. */
const dedos = new Map(), teclas = new Set(); let ultima = 0;
function apretado() { let l = 0, r = 0, s = 0; for (const q of [...dedos.values(), ...teclas]) { if (q === 1) l = 1; if (q === 2) r = 2; if (q === 4) s = 4; } return (l && r ? ultima : l + r) + s; }
const pinta = (b) => { $("izq").classList.toggle("on", Boolean(b & 1)); $("der").classList.toggle("on", Boolean(b & 2)); $("salta").classList.toggle("on", Boolean(b & 4)); };
function suelta() { dedos.clear(); teclas.clear(); jala = null; pinta(0); for (const id of ["gira", "pone"]) $(id).classList.remove("on"); }
/** Cambió lo que aprieto: se manda luego luego, con el paso en el que voy. */
function cambia() { const b = apretado(); pinta(b); manda(b); }
function manda(b) {
  const yo = propio(), S = sims[yo], v = base; if (yo < 0 || !v || v.phase !== "play" || paused() || ended || !S || S.p.fin || b === enviado || real() < v.wait) return; if (ensayo) { enviado = b; return mete(S.p, S.p.n, b, S.p.q + 1); }
  const t = now(); if (t >= v.until) return; enviado = b; const m = { q: ++qn, n: S.p.n, b }; if (!S.sucia) mete(S.p, m.n, b, m.q); mios.push({ ...m, t }); sala.jugada(m);
}
/** Mientras espera a los demás: la torre para quien ya llegó, sin veneno; si cae o sale, empieza otra vez. */
function practica() {
  if (me() < 0 || MIRA) return; const n = room.seats.length, s = REGLAS.create(n, (Math.random() * 2 ** 32) >>> 0, now(), { level: 1 }); s.ronda = 1; let id = 0; for (const k of ["goma", "bolsa", "mazo", "lumbre", "agujas", "cerita", "canon", "hielo"]) for (let vez = 0; vez < 60; vez++) { const p = { k, x: Math.floor(Math.random() * W), y: 2 + Math.floor(Math.random() * (H - 4)), g: 0 }; if (!REGLAS.cabe(s, p) || !REGLAS.prueba(s, p, null)) continue; s.piezas = [...s.piezas, { ...p, id: ++id, d: id % n, r: 0 }]; break; }
  olvida(); ensayo = s; otraVez();
}
function otraVez() { ensayo.phase = "play"; ensayo.at = now(); ensayo.until = ensayo.at + 9e9; const p = ensayo.players[me()], x = W / 2 - ANCHO / 2; Object.assign(p, { e: REGLAS.nace(x), x0: x, n: 0, b: 0, c: [], bo: 0, fin: null }); base = ensayo; deCero(); limpio(guys[me()]); }

let tactil = matchMedia("(pointer: coarse)").matches, mandos = "";
/** Qué botones salen: girar y poner, o las flechas y brincar. */
function controles(v) {
  const yo = propio(), p = v?.players[yo], va = Boolean(p?.in) && u === null && !ended, corre = va && (v.phase === "play" || v.phase === "lista") && !guys[yo].fin, pon = va && v.phase === "pon" && !p.puso && Boolean(mi), gir = pon && Boolean(PIEZAS[mi.k].gira), k = `${corre}${pon && mi.k}${gir}${tactil}`; if (pon) { const b = $("pone"); b.classList.toggle("no", mi.estado === "mal"); escribe(b.firstChild, mi.k === "bomba" ? T("Quitar esta", "Remove this") : T("Poner aquí", "Place here")); } if (k === mandos) return; mandos = k;
  document.body.classList.toggle("sinraton", tactil); $("pad").hidden = !tactil || !(corre || pon); $("pad").querySelector(".flechas").hidden = $("salta").hidden = !corre; $("gira").hidden = !gir; $("pone").hidden = !pon; const h = $("teclas"); h.hidden = tactil || !(corre || pon);
  if (!h.hidden) h.innerHTML = corre ? T("<span><kbd>←</kbd> <kbd>→</kbd> correr</span><span><kbd>Espacio</kbd> brincar (mantén = más alto)</span>", "<span><kbd>←</kbd> <kbd>→</kbd> run</span><span><kbd>Space</kbd> jump (hold = higher)</span>") : `<span>${mi.k === "bomba" ? T("<kbd>Clic</kbd> quitarla", "<kbd>Click</kbd> to remove") : T("<kbd>Clic</kbd> ponerla", "<kbd>Click</kbd> to place")}</span>${gir ? `<span>${T("<kbd>R</kbd> girarla", "<kbd>R</kbd> to rotate")}</span>` : ""}`;
}
/** Qué se tocó: el botón, o la mitad de la pantalla (izquierda = caminar, derecha = brincar). */
function queToco(e) { const b = e.target.closest?.(".boton"); if (b) return b.id === "izq" ? 1 : b.id === "der" ? 2 : b.id === "salta" ? 4 : 0; return e.clientX > innerWidth * 0.54 ? 4 : lado(e.clientX); }
function lado(x) { const r = $("pad").querySelector(".flechas").getBoundingClientRect(), c = r.width ? r.left + r.width / 2 : innerWidth * 0.24; return x < c ? 1 : 2; }
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos") || (e.pointerType === "mouse" && e.button > 0 && e.button !== 2)) return; audio.abrir(); if (e.pointerType !== "mouse" && !tactil) { tactil = true; } window.focus(); const v = base, yo = propio(); if (e.target.closest?.("#cartas")) return; e.preventDefault(); if (yo < 0 || ended || !v) return;
  if (v.phase === "pon" && mi) { const b = e.target.closest?.(".boton"); if (b?.id === "gira" || e.button === 2) { b?.classList.add("on"); return voltea(); } if (b) { b.classList.add("on"); return clava(); } if (e.pointerType === "mouse") { arrastra(e); return clava(); } return agarra(e); }
  if (v.phase !== "play" && v.phase !== "lista") return; if (e.pointerType === "mouse" && !e.target.closest?.(".boton")) return; if (e.isPrimary) dedos.clear(); const q = queToco(e); if (!q) return; if (q < 3) ultima = q; dedos.set(e.pointerId, q); cambia();
}, { passive: false });
addEventListener("pointermove", (e) => { if (mi && base?.phase === "pon") return arrastra(e); const q = dedos.get(e.pointerId); if (q !== 1 && q !== 2) return; const n = lado(e.clientX); if (n !== q) { dedos.set(e.pointerId, n); ultima = n; cambia(); } });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { if (jala?.id === e.pointerId) jala = null; for (const id of ["gira", "pone"]) $(id).classList.remove("on"); if (dedos.delete(e.pointerId)) cambia(); });
const TECLA = { ArrowLeft: 1, KeyA: 1, ArrowRight: 2, KeyD: 2, Space: 4, ArrowUp: 4, KeyW: 4 }, puestas = new Map();
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || (e.target.closest?.("#sonidos,#sacri,#panel,#cartas") && (e.code === "Space" || e.code === "Enter"))) return; const v = base; if (propio() < 0 || !v) return;
  if (v.phase === "pon" && mi) { const d = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] }[e.code]; if (d) { e.preventDefault(); audio.abrir(); return lleva_a(mi.x + d[0], mi.y + d[1]); } if (e.repeat) return; if (e.code === "KeyR" || e.code === "ShiftLeft") return voltea(); if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); return clava(); } return; }
  const q = TECLA[e.code]; if (!q) return; e.preventDefault(); if (e.repeat) return; audio.abrir(); if (q < 3) ultima = q; puestas.set(e.code, q); teclas.clear(); for (const x of puestas.values()) teclas.add(x); cambia();
});
addEventListener("keyup", (e) => { if (!puestas.delete(e.code)) return; teclas.clear(); for (const x of puestas.values()) teclas.add(x); cambia(); });
const sinTeclas = () => { puestas.clear(); teclas.clear(); cambia(); }; addEventListener("blur", sinTeclas); document.addEventListener("visibilitychange", () => { if (document.hidden) { puestas.clear(); suelta(); cambia(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): la torre con el nombre · Magellan y su demonio · una jugada de muestra y 3, 2, 1. */
const E = { jefe: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.jefe }, MFIN = 5900, SALE = 2000, entra = crearEntrada(); let u = null;
/** La muestra son las reglas de verdad con dos que siguen una ruta: quien va de azul cae en el mazo de quien va de rojo; una vuelta después, esa misma persona lo pasa y sale con la bolsa. */
const VUELTA = 144, muestra = { s: null, sims: [] }, MAZO = { id: -1, k: "mazo", x: 7, y: 9, g: 0, d: 0, r: 1 }, BOLSA = { id: -2, k: "bolsa", x: 7, y: 8, g: 0, d: 1, r: 1 };
function guion(m) {
  const M = muestra; if (!M.s || m < M.m) { const c = (ruta, n) => [...ruta].flatMap((q, k, l) => (k && l[k - 1] === q ? [] : [[n + k * REGLAS.TRAMO, +q, k + 1]])), uno = (x, n, ruta) => ({ in: true, out: null, score: 0, e: { ...REGLAS.nace(x), y: 6 }, n, b: 0, c: c(ruta, n), q: 0, alto: 6, bo: 0, fin: null }); M.s = { phase: "play", ronda: "m", at: 0, wait: 0, until: 1e9, mapa: 0, level: 2, piezas: [], todas: [MAZO, BOLSA], hechos: [], players: [uno(8.2, VUELTA, "55155555"), uno(7.7, 0, "055155555")] }; M.sims = M.s.players.map((p) => ({ p, x: p.e.x, y: p.e.y, vx: p.e.x, vy: p.e.y })); M.T = REGLAS.torre({ ...M.s, piezas: M.s.todas }); } M.m = m;
  const n = (m > 250 ? 1 : 0) + (m > 1000 ? 1 : 0); if (M.s.piezas.length !== n) M.s.piezas = M.s.todas.slice(0, n); return M.s;
}
function entrada(v, t) {
  u = entra.va(v, t, REGLAS.INTRO); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.jefe - 80, chico: T("La fuga de", "Escape from"), grande: "Impel Down" }, fichas: [{ de: E.jefe + 180, a: E.muestra - 80, chico: T("El alcaide de Impel Down", "Warden of Impel Down"), grande: "Magellan" }] });
  if (entra.pasa("reja", u, 120)) audio.efecto("reja", 0.8); if (entra.pasa("publico", u, 1500)) { audio.efecto("publico"); mundo.festeja(1.4); }
  if (entra.pasa("jefe", u, E.jefe)) { entra.destello("#ffd9c4", 0.45); } if (entra.pasa("sale", u, E.jefe + 1500)) { audio.efecto("alarma", 0.8); mundo.humo(V(0, 0.4, 0), 8, { size: 1.2, spread: 2.4, tipo: "gris" }); } if (entra.pasa("risa", u, E.jefe + 2000)) audio.efecto("risa");
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.7); dichos.clear(); guys.forEach(limpio); muestra.s = null; mundo.limpia(); }
  for (const [k, ms] of [["p1", 250], ["p2", 1000]]) if (entra.pasa(k, u, E.muestra + ms)) audio.efecto("pon");
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); guys.forEach(limpio); mundo.limpia(); view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, REGLAS.INTRO - 2000 + k * 660)) { big(String(3 - k), 0.62); audio.efecto("cuenta"); }
}

// ---------- La gente en cada cuadro ----------
/** Dónde esperan mientras se escoge y se pone: abajo, repartidos. */
const abajoDe = (i, n) => W / 2 - ANCHO / 2 + (n > 1 ? (i / (n - 1) - 0.5) * Math.min(2.9, 0.75 * (n - 1)) : 0);
/** Lo que hizo en ese paso (brincó, cayó, rebotó): se oye y se ve una vez, aunque la carrera se vuelva a contar. */
function suceso(g, own, piezas, muestra) {
  return (p, a) => {
    if (p.n <= g.visto || !vivo) return; g.visto = p.n; const e = p.e, d = e.vy - a.vy, k = own || muestra ? 1 : propio() < 0 ? 0.45 : 0.14, at = V(MX(e.x + ANCHO / 2), e.y, 0.1), chico = { size: 0.34, up: 0.5, spread: 0.9, vida: 0.32, cerca: 0.12 };
    if (e.vy === REGLAS.REBOTE) { audio.efecto("goma", k); g.aplasta = -1; for (const q of piezas) if (q.k === "goma" && Math.abs(q.y + 1 - e.y) < 0.1 && e.x + ANCHO > q.x && e.x < q.x + 1) mundo.puestas.get(q.id)?.rebota?.(); mundo.onda(at, { r: 0.8, vida: 0.3 }); }
    else if (d > 6) { if (e.sl > 0) { audio.efecto("pared", k); mundo.humo(at.clone().add(V(-Math.sign(e.vx) * 0.3, 0.4)), 3, chico); } else { audio.efecto("brinca", k); mundo.humo(at, 2, chico); } g.aplasta = -0.8; }
    else if (e.su && !a.su && a.vy < -3) { audio.efecto("cae", k * clamp(-a.vy / 12, 0.3)); g.aplasta = clamp(-a.vy / 13); mundo.humo(at, a.vy < -9 ? 3 : 2, chico); }
    if (p.bo === p.n && !(p.fin && p.fin.c !== "meta")) { audio.efecto("punto", k); mundo.papelitos(at.clone().setY(at.y + 0.6), 12); mundo.onda(at.clone().setY(at.y + 0.45), { r: 1, color: "#ffd76a" }); if (own && !ensayo) { pop(T("¡Sal con ella! +2", "Get out with it! +2"), at.clone().setY(at.y + 1.1), "yo oro"); navigator.vibrate?.(40); } }
    if (e.su && Math.abs(e.vx) > 3 && p.n % 13 === 0) audio.efecto("paso", k);
  };
}
/** Un preso donde va: corre, brinca, cae o se resbala por la pared. */
function corredor(g, x, y, e, dt, ms, { own = false, anim = "", mira = null, cara = "open" } = {}) {
  const o = g.root, v = Math.abs(e.vx), aire = !e.su, pega = aire && e.pa && e.vy < 1; g.aplasta *= Math.exp(-dt * 11); o.visible = true; o.position.set(MX(x + ANCHO / 2), y, own ? 0.32 : 0.05 + g.i * 0.02); const quiere = mira ?? (pega ? e.pa * 0.75 : aire || v > 0.6 ? e.ve * 1.18 : e.ve * 0.5); g.giro = gira(g.giro, quiere, 1 - Math.exp(-dt * 26)); o.rotation.set(0, g.giro, 0);
  const s = 1 - g.aplasta * 0.24, alto = clamp(s + (aire && !pega ? clamp(Math.abs(e.vy) / 60, 0, 0.12) : 0), 0.7, 1.25); o.scale.set(CHICO * (2 - alto), CHICO * alto, CHICO * (2 - alto)); g.anima(anim || (aire ? "stand" : v > 0.6 ? "run" : "idle")); g.cara(pega ? "ouch" : cara); g.update(!aire && v > 0.6 && !anim ? dt * (0.7 + v / 6) : dt);
  if (pega) { turn(g, "upperL", X, -2.5); turn(g, "upperR", X, -1.9); turn(g, "thighL", X, -0.9); turn(g, "shinL", X, 1.1); if (vivo && ms > g.puff) { g.puff = ms + 90; mundo.humo(V(MX(x + (e.pa > 0 ? ANCHO : 0)), y + 0.75, 0.2), 1, { size: 0.22, up: 0.3, spread: 0.3, vida: 0.3, cerca: 0.04 }); } }
  else if (aire) { const k = clamp(e.vy / 9, -1, 1), a = (1 + k) / 2; turn(g, "upperR", X, mix(-0.9, -2.35, a)); turn(g, "upperL", X, mix(-0.9, 0.7, a)); turn(g, "upperR", Z, mix(-0.75, 0, a)); turn(g, "upperL", Z, mix(0.75, 0, a)); turn(g, "thighL", X, mix(-0.35, -1.25, a)); turn(g, "shinL", X, mix(0.5, 1.5, a)); turn(g, "thighR", X, mix(0.25, 0.5, a)); turn(g, "shinR", X, mix(0.3, 0.7, a)); turn(g, "spine", X, 0.14 * a); }
  else if (v > 3 && vivo && ms > g.puff) { g.puff = ms + 170; mundo.humo(V(MX(x + ANCHO / 2 - e.ve * 0.25), y + 0.03, 0), 1, { size: 0.22, up: 0.35, spread: 0.3, vida: 0.3, cerca: 0.05, alpha: 0.8 }); }
}
/** Ya acabó: lo tumbó algo (sale volando hacia la pantalla), se lo llevó el veneno (se hunde) o salió por la puerta. */
function acabo(g, t, dt) {
  const f = g.fin, e = (t - f.t0) / 1000, o = g.root; if (f.ya || e > (f.c === "meta" ? 0.75 : 1.25)) { o.visible = false; return; } o.visible = true; const x = MX(f.x + ANCHO / 2);
  if (f.c === "meta") { const k = suave(e / 0.75), pz = mundo.puerta; g.anima("run"); g.cara("happy"); g.giro = gira(g.giro, Math.abs(pz.x - x) > 0.2 && k < 0.5 ? Math.sign(pz.x - x) * 1.3 : PI, 1 - Math.exp(-dt * 14)); o.position.set(mix(x, pz.x, suave(e / 0.45)), f.y, mix(0.1, -0.9, k)); o.rotation.set(0, g.giro, 0); o.scale.setScalar(CHICO * mix(1, 0.62, k)); g.update(dt * 1.5); return; }
  if (f.c === "veneno") { const k = clamp(e / 0.9); g.anima("panic"); g.cara("stars"); o.position.set(x + Math.sin(e * 16) * 0.05, f.y - k * k * 1.1, 0.1); g.giro = gira(g.giro, 0, 1 - Math.exp(-dt * 12)); o.rotation.set(0, g.giro, Math.sin(e * 11) * 0.12); o.scale.setScalar(CHICO); g.update(dt); if (k >= 1) o.visible = false; return; }
  const d = f.lado, s = Math.max(0, e - 0.09); g.anima("panic"); g.cara("stars"); o.position.set(x + d * 1.9 * s, f.y + 6.4 * s - 13 * s * s, 2.2); o.rotation.set(-s * 5, g.giro * 0.4, -d * s * 9); o.scale.setScalar(CHICO * (1 + Math.min(0.55, s * 1.3))); g.update(dt);
}
/** Alguien acaba de acabar: lo que se oye, se ve y se lee. */
function avisaFin(g, v, i, own, esMuestra) {
  const f = g.fin, at = V(MX(f.x + ANCHO / 2), f.y + 0.45, 0), yo = propio(), k = own || esMuestra ? 1 : yo < 0 ? 0.8 : 0.4; if (f.ya || !vivo) return;
  if (f.c === "meta") { audio.efecto("sale", k); mundo.papelitos(mundo.puerta.clone().setY(mundo.puerta.y + 0.7), own ? 34 : 20); mundo.onda(mundo.puerta.clone().setY(mundo.puerta.y + 0.8), { r: 1.9, color: color(i) }); mundo.festeja(0.9); if (ensayo) return big(T("¡Saliste!", "You're out!"), 0.9); if (own) { big(T("¡Saliste!", "You made it!"), 1.1); navigator.vibrate?.([30, 30, 60]); } else pop(esMuestra ? "+3" : T("¡Salió!", "Out!"), at.clone().setY(at.y + 0.5), "oro"); return; }
  if (own) { shake = 1; navigator.vibrate?.([90, 40, 140]); } else shake = Math.max(shake, 0.35);
  if (f.c === "veneno") { audio.efecto("hunde", k); mundo.dibujo("craneo", at.clone().setZ(1.3), { de: 0.4, a: 0.85, vida: 0.95, giro: 0, v: V(0, 1.1, 0) }); for (let q = 0; q < 7; q++) mundo.dibujo("gota", at.clone().add(V((Math.random() - 0.5) * 0.5, 0, 1.2)), { de: 0.24, a: 0.14, vida: 0.6, giro: 0, v: V((Math.random() - 0.5) * 3.4, 2 + Math.random() * 2.4, 0), cae: 9 }); if (own) big(T("¡Te alcanzó el veneno!", "The poison got you!"), 1.3, true); return; }
  audio.efecto("golpe", k); mundo.dibujo("pega", at.clone().setZ(1.6), { de: 0.5, a: own ? 2.1 : 1.6, vida: 0.26 }); mundo.pedazos(at, color(i), own ? 9 : 6, 0.3, 0.4); mundo.festeja(0.6); if (ensayo) return; const d = f.d, suya = d === i;
  if (esMuestra) return pop(T("¡Trampa! +1", "Trapped! +1"), at.clone().setY(at.y + 0.6), "oro"); if (own) big(suya ? T("¡Tu propia trampa!", "Your own trap!") : T(`¡Trampa de ${arroba(d)}!`, `${arroba(d)}'s trap!`), 1.3, true); else if (d === yo && yo >= 0) { audio.efecto("punto"); pop(T("¡Cayó en la tuya! +1", "Fell for yours! +1"), at.clone().setY(at.y + 0.6), "yo oro"); navigator.vibrate?.(50); } else pop(suya ? T("¡La suya!", "Their own!") : T(`¡Trampa de ${arroba(d)}!`, `${arroba(d)}'s trap!`), at.clone().setY(at.y + 0.6), "", color(d));
}
let atraso = DEMORA;
/** La bolsa: quien ya la agarró la trae en la espalda, y en su pantalla ya no está en la torre (a cada quien le sirve la suya). */
function bolsas(v, m, esMuestra) {
  const yo = esMuestra ? 0 : propio(), corren = v?.phase === "play"; let mia = false; guys.forEach((g, i) => { const S = corren ? (esMuestra ? muestra.sims[i] : sims[i]) : null, si = Boolean(S?.p.bo) && g.root.visible && !(g.fin && g.fin.c !== "meta") && !sacri.activo(); g.bolsa.visible = si; if (i === yo && S?.p.bo) mia = true; if (!si) return; const o = g.root, e = o.scale.x; g.bolsa.scale.setScalar(e * 1.05); g.bolsa.position.set(o.position.x - Math.sin(o.rotation.y) * 0.62 * e, o.position.y + 0.42 * e, o.position.z - Math.cos(o.rotation.y) * 0.62 * e + 0.05); g.bolsa.rotation.y = o.rotation.y; });
  const b = m?.bolsa && mundo.puestas.get(m.bolsa.id); if (b && !sacri.activo()) b.visible = !mia;
}
function gente(v, t, ms, dt, m, esMuestra) {
  const yo = esMuestra ? -1 : propio(), n = guys.length, juega = v.phase === "play";
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo; g.sombra.visible = false; if (u !== null && u >= E.jefe && u < E.muestra) { g.root.visible = false; return; } g.dx *= Math.exp(-dt * 13); g.dy *= Math.exp(-dt * 13); if (!p || !p.in) { if (p && v.sac && (v.sac.a === i || v.sac.b === i) && !v.sac.fin) return; g.root.visible = false; return; } // al que se sacrifica lo mueve el sacrificio
    if (juega && (!ensayo || own)) {
      const f = esMuestra ? (t - SALE) / MS : (t - (own ? 0 : DEMORA) - v.at) / MS, ve = suceso(g, own, v.piezas, esMuestra), S = esMuestra ? lleva(muestra.sims[i], m, Math.max(0, f), true, ve) : carrera(i, m, Math.max(0, f), ve), fin = S.p.fin;
      if (!fin) { if (g.fin) limpio(g); g.x = S.vx + g.dx; g.y = S.vy + g.dy; return corredor(g, g.x, g.y, S.p.e, dt, ms, { own, cara: own || esMuestra ? "open" : "open" }); }
      if (!g.fin) { const h = esMuestra ? SALE + fin.n * MS : REGLAS.horaDe(v, fin.n); if (!own && !esMuestra && !base.players[i].fin && t - h < SEGURO + DEMORA) return corredor(g, S.vx, S.vy, S.p.e, dt, ms); empiezaFin(g, v, i, fin, S.vx + g.dx, S.vy + g.dy, t, t - h > 1500, own, esMuestra); }
      return acabo(g, t, dt);
    }
    if (v.phase === "puntos") { if (p.fin && !g.fin) empiezaFin(g, v, i, p.fin, p.e.x, p.e.y, t, t - v.at > 1500, own, false); if (g.fin) return acabo(g, t, dt); g.root.visible = false; return; }
    if (g.fin) limpio(g); const quiere = v.phase === "lista" ? p.x0 : abajoDe(i, n); if (g.x === null || !g.root.visible || g.y > 0.3) { g.x = quiere; g.y = 0; } const d = quiere - g.x, va = clamp(d, -dt * 4, dt * 4); g.x += va; g.y = 0; const anda = Math.abs(d) > 0.02, corto = u !== null && u < E.jefe;
    corredor(g, g.x, 0, { vx: anda ? Math.sign(d) * 4 : 0, vy: 0, su: 1, pa: 0, ve: Math.sign(d) || 1 }, dt, ms, { own, anim: anda ? "" : corto ? "panic" : "idle", mira: anda ? null : v.phase === "lista" ? 0.5 : 0, cara: corto ? "ouch" : "open" });
  });
}
function empiezaFin(g, v, i, fin, x, y, t, ya, own, esMuestra) { g.fin = { ...fin, x, y, t0: t, ya, ronda: v.ronda, lado: x + ANCHO / 2 > W / 2 ? -1 : 1 }; g.dx = g.dy = 0; avisaFin(g, v, i, own, esMuestra); }
/** Alguien se sacrifica: todos aparecen juntos y de frente en el patio; al acabar, cada quien sigue donde iba. */
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); mundo.lugar("torre"); for (const g of guys) { limpio(g); g.root.scale.setScalar(CHICO); } deCero(); view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (p.in && p.out === null && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; mundo.limpia(); mundo.lugar("patio"); for (const g of guys) { g.root.visible = g.sombra.visible = false; g.root.scale.setScalar(GRANDE); } } const fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length;
  rivales.concat(s.a).forEach((i) => { const g = guys[i], k = rivales.indexOf(i), f = Math.floor(k / fila), en = f ? rivales.length - fila : fila; if (sacri.ido(i)) return; g.root.visible = true; if (nueva) { g.root.position.set(k < 0 ? 0 : ((k % fila) - (en - 1) / 2) * 1.7, 0, k < 0 ? 3.5 : -f * 1.7); g.root.rotation.set(0, 0, 0); g.giro = 0; } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.sombra.visible = true; g.sombra.position.set(g.root.position.x, 0.014, g.root.position.z); g.update(dt); } });
}

// ---------- Magellan y su veneno ----------
let dijo = { text: "", desde: 0, hasta: 0 }; /** Lo que dice durante la partida (cortito y sin estorbar). */ const dice = (text, dura = 1500, espera = 0) => (dijo = { text, desde: performance.now() + espera, hasta: performance.now() + espera + dura });
let hondo = -1, asoma = 0;
function capitan(v, t, ms, dt, m) {
  const g = jefe, play = v?.phase === "play" && !ensayo, tr = play ? (t - atraso - v.at) / 1000 : 0, en = u !== null && u >= E.jefe && u < E.muestra, de = m ? m.LIM * 0.25 : 9; let anim = "stand", cara = "open", k = 0;
  if (play && u === null) { hondo = REGLAS.veneno(m, tr); k = tr > de - 1 ? 1 : 0; if (k) anim = "cheer"; } else if (v?.phase === "puntos" && u === null) { const e = t - v.at, todos = v.saldo?.todos; if (e > 1100) hondo = Math.max(-1, hondo - dt * 9); k = e < 1100 && hondo > 0 ? 1 : 0; anim = todos ? "panic" : "wave"; cara = todos ? "ouch" : "happy"; } else { hondo = Math.max(-1, hondo - dt * 14); if (en) { k = u > E.jefe + 1500 ? 1 : 0; anim = k ? "cheer" : "wave"; } } if (paused()) k = asoma;
  asoma = k; const y = mundo.veneno(hondo, k, dt, ms), o = g.root; o.visible = !ended && !sacri.activo() && !(u !== null && u >= E.muestra && u < E.muestra + MFIN); o.position.set(0, y + 0.02, -1.2); g.anima(anim); g.cara(cara); g.update(dt); const cab = V(0, y + 1.75, -0.6);
  if (en && u < E.jefe + 1650) globo("m", T("De aquí no sale nadie.", "Nobody gets out of here."), V(0, 1.75, -0.6), "grande"); else if (ms > dijo.desde && ms < dijo.hasta && u === null && !ended && !paused()) globo("m", dijo.text, cab);
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V(), cam = V();
const TORRE = { x: 0, y: H / 2, z: 0, w: 9.6, h: H + 0.5, tilt: 0.075, dist: 42, e: 6 };
function toma(v) {
  if (ended) { const n = guys.length; return { x: n === 8 || n === 6 ? -0.45 : 0, y: n > 3 ? 2.3 : 1.95, z: 0, w: n > 6 ? 7.8 : n > 4 ? 7 : 6.4, h: n > 3 ? 5.2 : 4.7, tilt: 0.1, dist: 14, e: 9 }; } const f = v && sacri.foco(), muchos = v && v.players.filter((p) => p.in && p.out === null).length > 5;
  if (f) return f.de === "a" ? { x: 0, y: 1.1, z: 2.8, w: 4.3, h: 4.2, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { x: 0, y: 0.9, z: muchos ? 0.8 : 1.3, w: muchos ? 7 : 5.8, h: muchos ? 5.4 : 4.9, tilt: 0.46, dist: 14, e: 9 } : { x: 0, y: 2, z: 0, w: 5.6, h: 5, tilt: 0.16, dist: 14, e: 7 };
  return TORRE;
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre;
  if (u < E.jefe) { const q = calm ? 0.6 : paso(u, 150, E.jefe - 200); return { x: 0, y: mix(2.2, H - 3.1, q), z: 0, w: 8.4, h: mix(5.4, 7.2, q), tilt: mix(-0.1, 0.05, q), yaw: calm ? 0 : mix(0.2, 0, q), dist: 18, ...libre }; }
  if (u < E.muestra) { const q = calm ? 0.6 : paso(u, E.jefe, E.muestra); return { x: 0, y: mix(1.7, 2.7, q), z: -1, w: mix(4.6, 6.6, q), h: mix(4.4, 7, q), tilt: 0.02, yaw: calm ? 0 : -0.2 + q * 0.28, dist: 15, ...libre }; }
  const alto = forma() === "alto"; return { x: alto ? 1.3 : 0.6, y: alto ? 8 : 8.7, z: 0, w: alto ? 6.4 : 8, h: 7, tilt: 0.075, yaw: 0, dist: 42 };
}
const raiz = document.documentElement.style, puesto = {}; const va = (k, x) => { if (puesto[k] === x) return; puesto[k] = x; raiz.setProperty(`--${k}`, x); };
const SA = () => { const p = SA.e ??= document.body.appendChild(el("i", { style: "position:fixed;visibility:hidden;top:0;height:var(--sa)" })); return p.offsetHeight; };
/** Qué parte de la pantalla es para la torre: nunca debajo de los puntos, de lo que toca hacer ni de los botones. */
function hueco(v) {
  const Q = innerWidth, A = innerHeight, f = forma(), sa = SA(), ver = (id) => !$(id).hidden && $(id).getBoundingClientRect(), oye = document.getElementById("oye") ? 48 : 0, pnl = ver("panel"), esp = ver("espera"), marca = ver("marca"), juega = propio() >= 0 && tactil;
  if (ended) return { top: 24 + sa, bottom: pnl && Q < A ? A - pnl.top + 34 : 60, left: 4, right: pnl && Q >= A ? Q - pnl.left + 14 : 4 }; if (sacri.activo()) return { top: marca && f === "alto" ? marca.bottom + 4 : 10, bottom: Math.round(A * (A < 480 ? 0.16 : 0.2)), left: 4, right: 4 };
  if (esp) { const d = ver("say"); va("et", `${Math.round(d ? d.bottom : 54 + sa) + 8}px`); } const bajo = juega && f !== "ancho" ? (A < 700 ? 104 : 124) : 8, izq = marca && f !== "alto" ? Math.round(marca.right) + 6 : 0; va("iz", `${f === "alto" ? 0 : izq}px`);
  if (f === "ancho") { const w = ((A - 12) / TORRE.h) * TORRE.w, sobra = Q - izq - w, der = Math.max(8, Math.min(sobra * 0.62, 340)), x = Q - der + 8; const reparten = v?.phase === "escoge", cabe = w > 420; va("say", `${8 + sa + (reparten ? 0 : oye)}px`); va("sl", `${reparten ? izq + 8 : Math.round(x)}px`); va("sr", reparten && cabe ? `${der}px` : "60px"); va("cr", cabe ? `${der}px` : "12px"); va("el", `${Math.round(x)}px`); va("cartas", `${(A < 480 ? 54 : 70) + sa}px`); va("sacri-top", "66px"); return { top: 6 + sa, bottom: 6, left: izq, right: der }; }
  va("mt", `${f === "alto" && marca && oye ? 46 : 0}px`); va("el", "12px"); va("cr", "12px"); va("sr", "60px"); if (f === "medio") { va("say", `${7 + sa + (marca ? 0 : oye)}px`); va("sl", `${Math.max(60, izq + 4)}px`); va("cartas", `${66 + sa}px`); va("sacri-top", "58px"); return { top: esp ? esp.bottom + 6 : 52 + sa, bottom: bajo, left: izq, right: 4 }; }
  const de = marca ? Math.max(Math.round(marca.bottom) + 6, 10 + sa) : (u === null && !oye ? 10 : 62) + sa; va("say", `${de}px`); va("sl", marca ? "12px" : "60px"); if (marca) va("sr", "12px"); va("cartas", `${de + 60}px`); va("sacri-top", "58px"); return { top: esp ? esp.bottom + 6 : v?.phase === "play" ? Math.max(de, 112 + sa) : de + 56, bottom: bajo, left: 2, right: 2 };
}
function frameCamera(dt, v) {
  const goal = { yaw: 0, ...hueco(v), ...toma(v) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? 20 : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1, shake * shake) * 0.14, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, innerWidth, innerHeight); pintaGlobos();
}
/** Los nombres. Al correr, en tu teléfono solo el tuyo (los demás están en la lista de los puntos); en OBS y si ya nada más miras, todos, chiquitos. En el podio, a los pies. */
function etiquetas(v, Q, A) {
  const cine = u !== null && u < E.muestra + MFIN, yo = propio(), fase = v?.phase, corren = fase === "play" && !ensayo, mirando = yo < 0 || !v?.players[yo]?.in || Boolean(guys[yo]?.fin), lista = [], junto = sacri.activo();
  tags.forEach((g, i) => {
    const w = guys[i], o = w.root.position, quien = ended || junto || (corren ? mirando || i === yo : fase === "lista" || Boolean(ensayo)); g.hidden = cine || !quien || !w.root.visible || (!ended && !junto && Boolean(w.fin)); if (g.hidden) return;
    if (ended && w.podio) { const [x, y] = project(w.atras ? cam.set(o.x, o.y + 1.6, o.z) : cam.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push(w.atras ? { g, x: q[0], y: Math.max(4, q[1] - g.offsetHeight), w: g.offsetWidth, h: g.offsetHeight } : { g, x: q[0], y: q[1], fijo: true }); return; } if (junto) { const [x, y] = project(cam.set(o.x, 0, o.z + 0.62)); g.classList.toggle("mini", guys.length > 4); lista.push({ g, x: clamp(x, g.offsetWidth / 2 + 4, Q - g.offsetWidth / 2 - 4), y, fijo: true }); return; }
    g.classList.toggle("mini", i !== yo); const [x, y] = project(cam.set(o.x, o.y + 0.98, o.z)), a = g.offsetWidth, h = g.offsetHeight; lista.push({ g, x: clamp(x, a / 2 + 2, Q - a / 2 - 2), y: y - h, w: a, h, orden: i === yo ? 0 : 1 });
  });
  const puestos = []; lista.sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || (ended ? a.x - b.x : b.y - a.y)).forEach((q) => { if (!q.fijo) for (let n = 0; n < 8; n++) { const o = puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 2 && q.y < o.y + o.h + 2 && o.y < q.y + q.h + 2); if (!o) break; q.y = o.y - q.h - 2; } if (!q.fijo) puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`); });
}

// ---------- Lo que se lee ----------
const escribe = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** Los puntos se enseñan ya sumados hasta que la tabla los contó. */
const SUMA = 2300, puntosDe = (v, i, t) => v.players[i].score - (v.phase === "puntos" && v.saldo && t - v.at < SUMA ? v.saldo.de[i].total : 0);
/** Quiénes ya salieron, en orden. */
const salieron = () => guys.flatMap((g, i) => (g.fin?.c === "meta" ? [i] : [])).sort((a, b) => guys[a].fin.n - guys[b].fin.n);
/** El marcador: los puntos de cada quien y en qué va (ya escogió, ya la puso, llegó en tal lugar o cayó). Se quita con la tabla de la ronda (dice lo mismo) y en el sacrificio, donde tapaba a la gente. */
function marcador(v, t) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!on) return; $("marca").classList.toggle("quieta", Boolean(hecha) || (sacri.activo() && forma() !== "alto")); const l = v.players.map((_, i) => puntosDe(v, i, t)), top = Math.max(...l), ya = salieron(), corren = v.phase === "play" || v.phase === "puntos";
  v.players.forEach((p, i) => { const f = fichas[i], q = guys[i].fin, em = f.children[1]; escribe(f.lastChild, String(l[i])); f.classList.toggle("va", top > 0 && l[i] === top); const k = corren ? (q ? (q.c === "meta" ? String(ya.indexOf(i) + 1) : "x") : "") : (v.phase === "escoge" && p.tiene >= 0) || (v.phase === "pon" && p.puso) ? "ok" : ""; if (em.k !== k) { em.k = k; em.className = k === "x" ? "cayo" : k ? "si" : ""; em.innerHTML = k === "ok" ? PALOMA : k === "x" ? TACHE : k; f.classList.toggle("con", Boolean(k)); } f.classList.toggle("mira", !p.in || k === "x"); });
}
let hecha = "";
/** Los puntos de la ronda, uno por uno: por qué sumó cada quien y cómo va. */
function tabla(v, t) {
  const T_ = $("tabla"), e = v ? t - v.at : 0, on = Boolean(v?.saldo) && v.phase === "puntos" && e > 1000 && !ended && !paused(); if (!on) { if (hecha) { hecha = ""; T_.hidden = true; } return; } const s = v.saldo;
  if (hecha !== String(v.ronda)) {
    hecha = String(v.ronda); const n = v.players.length, ultima = v.ronda >= v.rondas, l = REGLAS.primeros(v), empate = ultima && l.length > 1, faltan = v.rondas - v.ronda, yo = propio(), vale = !s.todos && s.llegan.length > 0; T_.className = `${vale ? "" : "nadie"} ${n > 4 ? "muchas" : ""}`;
    const h = el("h2", { textContent: v.dormidos ? T("Nadie se movió", "Nobody moved") : s.todos ? T("¡Llegaron todos! Nadie suma", "Everyone made it! No points") : s.llegan.length ? T(`Ronda ${v.ronda}`, `Round ${v.ronda}`) : T("¡Nadie salió! Nadie suma", "Nobody got out! No points") }, el("small", { textContent: v.dormidos ? "" : empate ? T(`Empate: corren solo ${l.map(arroba).join(" y ")}. Gana quien llegue antes`, `Tie: only ${l.map(arroba).join(" and ")} run. First one there wins`) : ultima ? T("Última ronda", "Last round") : s.todos ? T("Van a salir más trampas", "More traps are coming") : !s.llegan.length ? T("Van a salir bombas para quitar piezas", "Bombs to clear pieces are coming") : faltan === 1 ? T("Falta 1 ronda", "1 round left") : T(`Faltan ${faltan} rondas`, `${faltan} rounds left`) }));
    const chip = (text, clase, k) => { const c = el("i", { className: `gano ${clase}`, textContent: text }); c.style.fontStyle = "normal"; c.style.setProperty("--e", 250 + k * 330); return c; };
    T_.replaceChildren(h, ...v.players.map((_, i) => i).sort((a, b) => v.players[b].score - v.players[a].score || a - b).map((i) => {
      const p = v.players[i], q = s.de[i], f = p.fin, r = el("div", { className: `fila${i === yo ? " me" : ""}` }), c = el("div"), nada = (x) => c.append(chip(x, "x", 0)); let k = 0; r.style.setProperty("--c", color(i));
      if (q.meta) c.append(chip(s.todos ? T("Llegó", "Made it") : T(`Llegó +${q.meta}`, `Made it +${q.meta}`), s.todos ? "x" : "", k++)); else if (!p.in) nada(T("Se sacrificó", "Sacrificed")); else if (f) nada(f.c === "veneno" ? T("Cayó en el veneno", "Fell to the poison") : f.d === i ? T("Cayó en su trampa", "Fell for their own trap") : n > 4 ? T(`Trampa de ${arroba(f.d)}`, `${arroba(f.d)}'s trap`) : T(`Cayó en ${PIEZA[f.k][2]} de ${arroba(f.d)}`, `Hit by ${arroba(f.d)}'s ${PIEZA[f.k][0].toLowerCase()}`)); if (vale) for (const [n1, texto] of [[q.primero, T("1.º", "1st")], [q.solo, T("Nadie más llegó", "Only one out")], [q.vuelta, T("¡Por fin!", "Finally!")], [q.bolsa, T("Con la bolsa", "With the bag")]]) if (n1) c.append(chip(`${texto} +${n1}`, "p", k++)); if (vale && q.tumbo) c.append(chip(T(`${q.tumbo === 1 ? "Su trampa" : "Sus trampas"} +${q.tumbo}`, `${q.tumbo === 1 ? "Trap" : "Traps"} +${q.tumbo}`), "t", k++));
      r.append(nombre(i === yo ? T("TÚ", "YOU") : arroba(i)), c, el("span", { textContent: String(p.score - q.total) })); r.suma = p.score; r.gano = q.total; return r;
    })); T_.hidden = false; audio.efecto(s.todos || !s.llegan.length ? "nadie" : "punto");
  }
  if (e > SUMA) for (const r of T_.querySelectorAll(".fila")) { const n = r.lastChild; if (n.textContent !== String(r.suma)) { n.textContent = String(r.suma); if (r.gano) n.className = "sube"; } } if (al("suma", e, SUMA, 700) && !s.todos && s.de.some((q) => q.total)) audio.efecto("punto");
}
/** Lo que hizo cada quien al escoger y al poner. */
function novedades(v, t) {
  const yo = propio(); for (const h of v.hechos) {
    const key = `${v.ronda}.${h.key}`; if (dichos.has(key)) continue; dichos.add(key); if (!vivo || t - h.t > 1300) continue; const mia = h.i === yo;
    if (h.h === "toma" && !mia) audio.efecto("otro"); if (h.h === "puso") { audio.efecto("pon", mia || yo < 0 ? 1 : 0.6); const q = v.piezas.find((p) => p.id === h.id); if (q) { const [w, a] = REGLAS.tam(q), c = V(MX(q.x + w / 2), q.y + a / 2, 0); mundo.onda(c, { r: 1.5 + w * 0.2, color: color(h.i) }); mundo.humo(c, 4, { size: 0.6, spread: 1.6 }); } if (mia) big(T("¡Puesta!", "Placed!"), 0.7); }
    if (h.h === "pum") { audio.efecto("pum"); mundo.pum(h); shake = 0.8; pop(h.i === propio() ? T("¡Quitada!", "Gone!") : T(`¡${arroba(h.i)} quitó una!`, `${arroba(h.i)} removed one!`), V(MX(h.x + 0.5), h.y + 1, 0), "", color(h.i)); }
    if (h.h === "no" && mia) { if (mi) { mi.enviada = 0; mi.llave = ""; } audio.efecto("no"); }
  }
}
/** La carga y el fuego de las trampas se oyen a su ritmo, una vez por vuelta. */
let vuelta = 0; function trampas(m, tr, alto) { const r = tr / m.T, antes = vuelta; vuelta = r; if (!vivo || r - antes > 0.2 || r <= antes) return; if (Math.floor(r * 2) > Math.floor(antes * 2) && m.malas.some((q) => q.k === "canon")) audio.efecto("canon", alto); if (Math.floor(r + 0.5) > Math.floor(antes + 0.5) && m.malas.some((q) => q.k === "lumbre" && !REGLAS.tapada(q))) audio.efecto("fuego", alto); }
let musica = ""; const ponMusica = (m) => { if (musica !== m) audio.ponte((musica = m)); };
function script(v, t, m) {
  const yo = propio(), own = v?.players[yo], e = v ? t - v.at : 0, barra = (k) => $("say").style.setProperty("--k", clamp(k).toFixed(3)); if (!v || ended) return calla(); if (ensayo) return;
  if (paused()) { calla(); barra(0); return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), ""); }
  const RONDA = v.des ? T("Desempate", "Tiebreaker") : T(`Ronda ${v.ronda} de ${v.rondas}`, `Round ${v.ronda} of ${v.rondas}`); $("say").classList.toggle("prisa", (v.phase === "escoge" || v.phase === "pon") && v.until - t < 5000);
  if (v.phase === "intro") { ponMusica("calma"); const q = u - E.muestra; barra(0); if (q < 0) return say(""); return q < SALE - 100 ? say(T("Cada quien pone una pieza", "Everyone places a piece"), T("En la misma torre", "In the same tower")) : q < 4300 ? say(T("Y todos corren a la puerta", "Then everyone runs for the door"), T("Tu trampa tumba a alguien: +1", "Your trap takes someone down: +1")) : q < MFIN ? say(T("Llegar a la puerta: +3", "Reach the door: +3"), T("Con la bolsa, 2 más", "With the bag, 2 more")) : say(T("Si llegan TODOS, o nadie, no hay puntos", "If EVERYONE makes it, or nobody, no points"), T("Gana quien junte más puntos", "Most points wins")); }
  const tic = () => { const s = Math.ceil((v.until - t) / 1000); if (s <= 5 && s > 0 && al(`tic${v.phase}${s}`, 1, 0)) audio.efecto("tic"); };
  if (v.phase === "escoge") { ponMusica("pon"); calla(); barra((v.until - t) / REGLAS.ESCOGE); tic(); if (al("ronda", e, 0, 900)) audio.efecto("ronda"); const pasa = v.caso === "todos" ? T("Llegaron todos: salen más trampas", "Everyone made it: more traps") : v.caso === "nadie" ? T("Nadie llegó: salen bombas", "Nobody made it: here come bombs") : v.ronda === 1 ? PISO[v.mapa >> 1] : RONDA; if (!own) return say(T("Escogen su pieza", "Picking their pieces"), pasa); return own.tiene < 0 && !eleg ? say(T("Escoge una", "Pick one"), pasa) : say(T("¡Esa!", "That one!"), T("Todavía puedes cambiarla", "You can still switch")); }
  if (v.phase === "pon") {
    ponMusica("pon"); calla(); barra((v.until - t) / REGLAS.PON); tic(); const faltan = v.players.filter((p) => p.in && !p.puso).length; if (!own || own.puso) return say(own ? T("¡Lista!", "Done!") : T("Ponen su pieza", "Placing their pieces"), faltan ? (faltan === 1 ? T("Falta 1", "1 to go") : T(`Faltan ${faltan}`, `${faltan} to go`)) : T("¡A correr!", "Get ready to run!"));
    if (mi?.estado === "mal") return say(mi.k === "bomba" ? T("Ponla sobre una pieza", "Put it on a piece") : mi.por === "lugar" ? T("Ahí no cabe", "It doesn't fit there") : T("Así nadie puede salir", "Nobody could get out"), mi.k === "bomba" ? T("Solo de rondas anteriores", "Only from earlier rounds") : T("Muévela", "Move it"), true); if (mi?.quiere) return say(T("Revisando…", "Checking…"), T("Tiene que quedar una salida", "There must be a way out"));
    if (mi?.mala && REGLAS.tapada(mi.mala)) return say(T("Ahí queda tapada", "It's blocked there"), T("No va a tumbar a nadie", "It won't hit anyone")); if (mi?.frena) return say(T("¡Frena una trampa!", "Blocks a trap!"), PIEZA[mi.k][0]); if (mi?.k === "bolsa") return say(T("Esconde la bolsa", "Hide the bag"), T("Quien salga con ella gana +2", "Escape with it for +2"));
    return mi?.k === "bomba" ? say(T("Escoge cuál quitar", "Pick one to remove"), RONDA) : say(T(`Pon tu pieza`, "Place your piece"), PIEZA[mi?.k]?.[0] ?? "");
  }
  if (v.phase === "lista") { calla(); barra(0); ponMusica("nada"); if (al("lista", e, 60, 900)) { audio.efecto("alarma", 0.5); if (v.des) big(T("¡Desempate!", "Tiebreaker!"), 0.9); } for (let k = 0; k < 2; k++) if (al(`l${k}`, e, REGLAS.LISTA - 1300 + k * 650, 400)) { big(String(2 - k), 0.6); audio.efecto("cuenta"); } return say(v.des ? T("Gana quien llegue antes", "First one there wins") : T("¡A la puerta!", "To the door!"), v.des ? "" : RONDA); }
  if (v.phase === "play") {
    barra(0); const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; calla(); return say(T("¡Seguimos!", "Back to it!"), ""); } if (al("ya", e, 0, 1200)) { big(T("¡Corran!", "Run!"), 0.7); audio.efecto("ya"); }
    const de = m.LIM * 250, sube = e - atraso > de; ponMusica(sube ? "veneno" : "corre"); if (al("alarma", e - atraso, de - 700, 900)) { audio.efecto("alarma"); dice(T("¡Se acabó el recreo!", "Recess is over!"), 1500); } if (al("sube", e - atraso, de, 900) && !(own && guys[yo].fin)) big(T("¡Sube el veneno!", "The poison's rising!"), 1, true);
    const f = guys[yo]?.fin, corren = v.players.filter((p, i) => p.in && !guys[i].fin).length, quedan = corren === 1 ? T("Queda 1 corriendo", "1 still running") : corren ? T(`Quedan ${corren} corriendo`, `${corren} still running`) : ""; if (own && !own.in) return abajo(sacri.mirando() ?? T("Mirando…", "Watching…"), v.des ? "" : v.ronda < v.rondas ? T("Regresas en la siguiente ronda", "You're back next round") : "");
    if (own && f) return f.c === "meta" ? abajo(T(`Llegaste en ${salieron().indexOf(yo) + 1}.º`, `You came in #${salieron().indexOf(yo) + 1}`), quedan) : abajo(f.c === "veneno" ? T("Te alcanzó el veneno", "The poison got you") : f.d === yo ? T("Caíste en tu trampa", "You hit your own trap") : T(`Te tumbó ${PIEZA[f.k][2]} de ${arroba(f.d)}`, `Taken down by ${arroba(f.d)}'s ${PIEZA[f.k][0].toLowerCase()}`), quedan);
    calla(); return own ? say(forma() === "alto" ? "" : T("¡A la puerta!", "To the door!"), RONDA) : say(forma() === "alto" ? "" : T("¡Corran a la puerta!", "Run for the door!"), RONDA);
  }
  if (v.phase === "puntos") {
    calla(); barra(0); ponMusica("calma"); if (v.des) { const w = v.gana, llego = v.players[w]?.fin?.c === "meta"; if (al("des", e, 500, 1500)) { audio.efecto("sale"); mundo.festeja(1.6); big(w === yo ? T("¡Ganaste!", "You won!") : T(`¡${arroba(w)} ganó!`, `${arroba(w)} wins!`), 2.6); for (let k = 0; k < 4; k++) setTimeout(() => mundo.papelitos(mundo.puerta.clone().setY(mundo.puerta.y + 0.6), 26), k * 380); } return e < 500 ? say("") : say(llego ? T("Llegó antes a la puerta", "Reached the door first") : T("Nadie llegó: subió más", "Nobody made it: climbed higher"), ""); }
    if (al("fin", e, 150, 900) && v.saldo) { if (v.saldo.todos) dice(T("¡¿Se me fueron todos?!", "They ALL got away?!"), 1700); else if (!v.saldo.llegan.length) { audio.efecto("risa"); dice(T("De aquí no sale nadie.", "Nobody gets out of here."), 1700); } } return say(e > 1000 ? "" : v.saldo?.todos ? T("¡Llegaron todos!", "Everyone made it!") : v.saldo?.llegan.length ? T("¡Se acabó!", "Time's up!") : T("¡Nadie salió!", "Nobody got out!"), "");
  }
}
/** Las piezas que se andan moviendo: la mía (verde = se puede, roja = no) y las de los demás, de su color. */
function fantasmas(v, ms, dt) {
  const yo = propio(), on = v?.phase === "pon" && u === null && !paused(); fant.forEach((f, i) => { const p = v?.players[i]; if (!on || !p?.in || p.puso) return f.quita(); if (i === yo && mi) return f.pinta({ k: mi.k, x: mi.x, y: mi.y, g: mi.g, color: color(i), estado: mi.estado, m: mi.m, mala: mi.mala, t: ms / 1000, dt, mio: true }); const k = REGLAS.trae(p); if (!p.f || !k) return f.quita(); f.pinta({ k, x: p.f[0], y: p.f[1], g: p.f[2] & 1, color: color(i), t: ms / 1000, dt, mio: false }); });
}
let torreYa = "";
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return; const v = base, t = reloj(base, now());
  if (ensayo) { const g = guys[me()]; if (g?.fin && t - g.fin.t0 > (g.fin.c === "meta" ? 1300 : 1000)) otraVez(); } if (playing() && !v) return;
  entrada(playing() ? v : null, t); const q = u === null ? -1 : u - E.muestra, mv = q >= 0 && q < MFIN ? guion(q) : null, w = mv ?? v, h = mv ? q : t, m = w ? (mv ? muestra.T : REGLAS.torre(w)) : null; pone(v, t); tarjetas(v, t); controles(v); reune(room.pausedAt ? 0 : dt); marcador(v, t); script(v, t, m); tabla(v, t);
  if (w && !ended) { const k = `${w.mapa}${w.piezas.map((p) => p.id).join()}`; if (k !== torreYa) { torreYa = k; mundo.base(w.mapa); mundo.piezas(w.piezas, color, vivo); } }
  const yo = propio(), corro = ensayo || (v?.phase === "play" && yo >= 0 && v.players[yo].in && !guys[yo].fin); atraso = mix(atraso, corro ? 0 : DEMORA, 1 - Math.exp(-dt * 5)); const tr = mv ? (q - SALE) / 1000 : v?.phase === "play" ? (t - atraso - v.at) / 1000 : v?.phase === "lista" ? (t - v.until) / 1000 : ms / 1000;
  if (m && !ended) { mundo.anima(m, tr, paused() ? 0 : dt); if (!paused() && (mv || v?.phase === "play")) trampas(m, tr, mv ? 0.7 : 0.4); } mundo.cuadros(v?.phase === "pon" && u === null && !paused(), dt); fantasmas(v, ms, dt);
  if (w && !paused()) { if (!ended) { if (!mv && !ensayo) novedades(v, t); gente(w, h, ms, dt, m, Boolean(mv)); bolsas(w, m, Boolean(mv)); } else guys.forEach((g) => g.podio && g.update(dt)); } else if (!w) guys.forEach((g, i) => corredor(g, abajoDe(i, guys.length), 0, { vx: 0, vy: 0, su: 1, pa: 0, ve: 1 }, dt, ms, { mira: 0 }));
  capitan(v, t, ms, dt * (room.pausedAt ? 0.3 : 1), m); frameCamera(dt, v); if (v && v.phase === "play" && corro && apretado() !== enviado) manda(apretado()); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() {
  if (!fotos.cera) fotos = mundo.fotos(); mundo.llena(); const vis = guys.map((g) => g.root.visible); for (const g of guys) g.root.visible = true; for (const c of ["mar", "patio", "torre"]) mundo.lugar(c); await stage.calienta(crew, [jefe, ...guys], mundo.DIBUJOS); mundo.limpia(); guys.forEach((g, i) => (g.root.visible = vis[i])); view = null;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, rondas = Number(HASH.get("r")) || undefined, lag = Number(HASH.get("lag")) || 0, fila = () => { let ult = 0; return (f) => { if (!lag) return f(); const t = performance.now(); ult = Math.max(ult, t + lag / 2 + Math.random() * lag * 0.2); setTimeout(f, ult - t); }; }, /* como en internet: tarda, pero en orden */ luego = fila(), sube = fila(), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(",").slice(0, REGLAS.MAX), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, rondas, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => sube(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => {
    if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (sacri.prueba(R, s, t) || any) send();
    if (!globalThis.__sinBots) solos(s, t, entraJ);
  }, 16);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); await Promise.race([Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), new Promise((f) => setTimeout(f, 4000))]).catch(() => {}); progress(75);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([jefe, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get base() { return base; }, hora: () => now(), get guys() { return guys; }, get sims() { return sims; }, get mi() { return mi; }, get mios() { return mios; }, stage, project, R, REGLAS, get mundo() { return mundo; }, get view() { return view; }, get jefe() { return jefe; }, get u() { return u; }, set ritmo(k) { hora(); ritmo = k; }, lleva_a, clava, voltea, cambia, dedos };
