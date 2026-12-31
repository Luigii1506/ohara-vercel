// «El sumo de Wano»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en sumo-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&meta=7][&lag=160][&bucle=1][&ya=1][&espera=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres)
// Se apunta jalando: pones el dedo donde sea y la flecha sale de tu personaje hacia allá; mientras más lejos jalas, más fuerte (motor/palanca.js). Con el ratón, tocas el piso donde quieres llegar.
// Con teclas, flechas o WASD. Tu flecha solo se ve en TU pantalla: la sala no se la dice a nadie hasta que salen todos.
// El choque no viaja: cada pantalla lo saca con las reglas (`jugada`) de dónde estaba cada quien y a dónde apuntó.
import * as THREE from "three";
import * as REGLAS from "./sumo-reglas.js";
import * as audio from "./sumo-audio.js";
import { crearBots, piensa } from "./sumo-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { crearPalanca } from "../motor/palanca.js";
import { avisos, entrar } from "../motor/sala.js";
import { ALTO, crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
const CONFETI = ["#ffc53a", "#ffffff", "#ff7b57", "#2f8fe6", "#ffe89a"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, vivoP = REGLAS.vivo, TALLA = 0.86, GRANDE = 1.25;
let mundo, crew, jefe, guys = [], podio = [], miFlecha, miMeta, shake = 0, pista = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
const R = conSacrificio(REGLAS), copia = (x) => JSON.parse(JSON.stringify(x)); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], fichas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** `ensayo` = la práctica mientras esperas. */
let ensayo = null; const dichos = new Set();
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
const color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
/** El choque de ese turno, una sola vez: por dónde va cada quien, los golpes y quién sale. */
let jugado = { key: "" }; function choque(v) { const key = `${v.practica ? "p" : v.muestra ? "m" : "j"}${v.ronda}.${v.num}.${v.phase}`; if (jugado.key !== key) { const j = REGLAS.jugada(v, { traza: true }); jugado = { ...j, key, orden: REGLAS.enOrden(j.caen, REGLAS.quedan(v)), dura: j.n * REGLAS.PASO * 1000 }; } return jugado; }
/** Los tiempos de `sale`: hasta cuándo se ven las flechas, cuándo se paran y cuándo se cae la orilla. */
const tiempos = (v) => { const a = REGLAS.ENSEÑA, b = a + choque(v).dura, c = b + REGLAS.QUIETO; return { a, b, c, d: c + REGLAS.CAE }; };

// ---------- La gente: luchadores de sumo, cada quien con su color ----------
const ROPA = TRAJES.sumo.ropa, discoG = new THREE.CircleGeometry(REGLAS.CUERPO, 40).rotateX(-PI / 2), aroG = new THREE.RingGeometry(REGLAS.CUERPO - 0.07, REGLAS.CUERPO + 0.02, 44).rotateX(-PI / 2);
function muneco(g, i) {
  const plano = (geo, c, o, y) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.renderOrder = 4; m.position.y = y; m.visible = false; scene.add(m); return m; };
  g.root.scale.setScalar(TALLA); scene.add(g.root); g.sombra = mundo.sombra(0.55); scene.add(g.sombra); g.fondo = plano(discoG, "#fff6e4", 0.6, 0.075); g.aro = plano(aroG, color(i), 1, 0.08); g.flecha = mundo.crearFlecha(color(i));
  return Object.assign(g, { i, giro: 0, puff: 0, estaba: "", aplasta: 0, golpeado: -9e9, vuelta: 0, pisa: 2000 + i * 700, banca: false });
}
const cosas = (g) => [g.root, g.sombra, g.fondo, g.aro, g.flecha.a, g.flecha.b], vacia = (g) => { g.sombra.visible = g.fondo.visible = g.aro.visible = false; g.flecha.quita(); g.root.scale.setScalar(TALLA); }, alReves = (g) => { g.estaba = ""; g.aplasta = 0; g.golpeado = -9e9; g.vuelta = 0; };
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(...cosas(g)); for (const id of ["tags", "marca"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null; $("marca").className = `m${room.seats.length}`;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: ROPA, traje: s.traje }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}` }); t.append(nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name)); f.append(el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
}
/** El ring se arma con su tamaño (cuánta gente) y sus anillos (la dificultad). Si algo cambia mientras esperan, se quita el anterior. */
let armada = "", base0 = null;
function arma(n, level) {
  const r = REGLAS.tamano(n), k = `${r}·${level}`; if (k === armada) return; if (armada) { for (const o of [...scene.children]) if (!base0.has(o) && !o.userData.fijo) scene.remove(o); seats.key = ""; } else base0 = new Set(scene.children); armada = k; pista = r; mundo = crearMundo(stage, r, level); jugado = { key: "" }; encuadra();
  jefe = crew.crear({ color: COLORES[0], ropa: TRAJES.urashima.ropa }); jefe.root.scale.setScalar(GRANDE * mundo.K); jefe.root.position.copy(mundo.jefe); scene.add(jefe.root); const s = mundo.sombra(mundo.K * 0.8); s.position.copy(mundo.jefe).setY(mundo.jefe.y + 0.02); scene.add(s);
  miFlecha = mundo.crearFlecha("#ffc53a"); miMeta = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.24).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: mundo.meta(), transparent: true, depthWrite: false })); miMeta.renderOrder = 6; miMeta.position.y = 0.105; miMeta.visible = false; scene.add(miMeta);
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("medio", (["play", "sale"].includes(room?.view?.phase) || Boolean(ensayo)) && !sacri.activo()); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 14) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techoAlto() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techoAlto = () => (innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine") ? 8 : $("marca").getBoundingClientRect().bottom + ($("reloj").hidden ? 0 : 20));
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan en la ronda siguiente. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["de esta ronda", "for this round"], regreso: () => T("Regresas en la siguiente ronda, con tus puntos", "You're back next round, points and all"), suelta: (i) => vacia(guys[i]), esconde: (i) => vacia(guys[i]) });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const COMO = () => (tactil ? T("Pon el dedo donde quieras y jala hacia donde quieres salir: mientras más lejos, más fuerte.", "Put your finger anywhere and drag toward where you want to go: farther means stronger.") : T("Haz clic en el piso donde quieres llegar (o usa las flechas).", "Click the floor where you want to end up (or use the arrow keys)."));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: `${COMO()} ${T("Nadie ve a dónde apuntas. ¡Practica!", "Nobody sees where you aim. Practice!")}` })] : []));
}
const pts = (n) => T(`${n} ${n === 1 ? "punto" : "puntos"}`, `${n} ${n === 1 ? "point" : "points"}`);
/** Lo que gana cada lugar, según cuántos juegan. */
const premio = (n) => (n > 3 ? T("Último en el ring: 3 · luego 2 · luego 1", "Last in the ring: 3 · then 2 · then 1") : n === 3 ? T("Último en el ring: 3 · el que sigue: 2", "Last in the ring: 3 · next: 2") : T("Cada ronda, 3 al último en el ring", "Each round, 3 for the last one in the ring"));
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [pts(p.score), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const orden = (room.view?.players ?? []).map((q, i) => [q.saco ?? 0, i]).sort((a, c) => c[0] - a[0]), fuerte = orden[0]?.[0] >= 2 && orden[0][0] > (orden[1]?.[0] ?? 0) ? orden[0] : null, extra = n > 1 && rank[0].score === rank[1].score;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`).replace(/[_.](?=\w)/g, "$&\u200b") }), list, ...(extra ? [el("p", { textContent: T("Ganó en el desempate", "Won in the tiebreaker") })] : []), ...(fuerte ? [el("div", { className: "malvado" }, el("span", { textContent: T("💪 Sacó a más gente:", "💪 Most knockouts:") }), el("b", { textContent: `${arroba(fuerte[1])} · ${fuerte[0]}` }))] : []), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["palanca", "reloj", "teclas", "say", "marca", "big"]) $(id).hidden = true; $("panel").hidden = false; said = ""; sinGuia(); document.body.classList.add("podio"); entra.destello("#fff3c4", 0.7); view = null; mundo.limpia(); mundo.ring(0);
  // Los tres primeros en sus tambores; los demás atrás, en una tarima, donde también se ven.
  const atras = rank.length - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.3), largo = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.3 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.65 : 0; /* nadie queda justo detrás de quien ganó */ if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(largo, 2, 1.3).translate(centro, 1, -2.3), mundo.toon("#a8623a"), 0.035); mundo.pon(d, new THREE.BoxGeometry(largo + 0.1, 0.12, 1.4).translate(centro, 2, -2.3), mundo.toon("#ffcf3f"), 0.02); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], c = color(p.seat), alto = k < 3 ? [1.25, 0.8, 0.5][k] : 2.06, x = k < 3 ? [0, -1.85, 1.85][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2; if (k < 3) { const d = new THREE.Group(); mundo.pon(d, new THREE.CylinderGeometry(0.66, 0.72, alto, 32).translate(0, alto / 2, 0), mundo.toon(c), 0.03); for (const y of [0.1, alto - 0.04]) mundo.pon(d, new THREE.CylinderGeometry(0.74, 0.74, 0.09, 32).translate(0, y, 0), mundo.toon("#ffcf3f"), 0.02); d.position.set(x, 0, z); scene.add(d); podio.push(d); }
    vacia(g); g.podio = V(x, alto, z); g.sube = n > 6 && (k === 5 || k === 6); g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(0.74); g.giro = k < 3 ? [0, 0.25, -0.25][k] : 0; g.root.rotation.set(0, g.giro, 0); tags[p.seat].classList.remove("out", "mini"); if (k > 2) tags[p.seat].classList.add("mini"); g.anima(k === 0 ? "cheer" : k < 3 ? "wave" : k === n - 1 ? "sit" : "idle"); g.cara(k === 0 ? "happy" : k === n - 1 ? "cry" : "open");
  });
  audio.ponte("calma"); audio.volumen(0.12); audio.efecto("gana"); mundo.emocion(3); mundo.cojines(10); for (let k = 0; k < 7; k++) setTimeout(() => { brillos(V((k % 3) - 1, 3.2, 1.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }); mundo.papelitos(V(((k * 2) % 3) - 1, 3.4, 1), CONFETI, 10); }, k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const otra = armada; arma(m.seats.length, m.view?.level ?? m.level ?? 2); const antesK = seats.key; seats(); if (vivo && (otra !== armada || antesK !== seats.key)) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); for (const d of mundo.darumas) d.visible = false; } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); const id = `${v.phase}${v.num}`; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); jugado = { key: "" }; mia = null; dichos.clear(); suena.clear(); for (const g of guys) { alReves(g); g.banca = false; g.root.visible = true; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); }
function phase(v, antes) {
  countdown = 9; tags.forEach((t) => t.classList.remove("out")); if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); guys.forEach(alReves); }
  if (v.phase === "lista") { suena.clear(); dichos.clear(); if (antes && !antes.startsWith("intro")) corte(); for (const g of guys) { alReves(g); g.banca = false; } } if (v.phase === "play") { suena.clear(); if (!antes) mundo.limpia(); if (mia?.num !== v.num) recuerda(v); } if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}

// ---------- Apuntar ----------
/** `mia` = { num: de qué turno, a: [x, z] de −100 a 100 o null, sent: lo último que mandé, at, fin }. Solo la sabe este teléfono; se acuerda aunque recargue la página. */
let mia = null, tactil = matchMedia("(pointer: coarse)").matches; const GUARDA = "ohara-sumo-mia", teclas = new Set(), DE_TECLA = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
function recuerda(v) { mia = { num: v.num, a: null, sent: undefined, at: 0, fin: false }; palo?.suelta(); if (DEMO || ensayo) return; try { const g = JSON.parse(sessionStorage.getItem(GUARDA)); if (g?.m === TOKEN.slice(0, 40) && g.num === v.num) mia.a = g.a; } catch { /* sin guardar */ } }
const puedo = (v = vista()) => Boolean(v) && propio() >= 0 && v.phase === "play" && !ended && !paused() && u === null && real() >= v.wait - 200 && real() < v.until + 60 && vivoP(v.players[me()]);
const vista = () => ensayo ?? (playing() ? room.view : null);
/** x, z de −1 a 1 (1 = con todo). Muy cerquita del centro = quedarse. */
function apunta(x, z) {
  const v = vista(); if (!puedo(v)) return; if (mia?.num !== v.num) recuerda(v); const l = Math.hypot(x, z), f = l < 0.12 ? 0 : Math.min(1, l) * 100, a = f ? [Math.trunc((x / l) * f), Math.trunc((z / l) * f)] : null; if (String(a) === String(mia.a)) return; const antes = mia.a ? Math.hypot(...mia.a) : 0; if (Math.floor(antes / 20) !== Math.floor(f / 20)) audio.efecto("apunta", 0.5 + f / 200); mia.a = a;
  if (!DEMO && !ensayo) try { sessionStorage.setItem(GUARDA, JSON.stringify({ m: TOKEN.slice(0, 40), num: mia.num, a })); } catch { /* sin guardar */ }
}
/** En cada cuadro: manda lo último que apuntaste (cuando cambia y cada segundo, por si algo se perdió) y, al acabarse el tiempo, «esta es la última». */
function juega(v, t, dt) {
  if (teclas.size && puedo(v)) { let x = 0, z = 0; for (const c of teclas) { x += DE_TECLA[c][0]; z += DE_TECLA[c][1]; } const a = mia?.a ?? [0, 0], k = 95 * dt; if (x || z) { fino[0] = clamp((fino[0] ?? a[0]) + x * k, -100, 100); fino[1] = clamp((fino[1] ?? a[1]) + z * k, -100, 100); const l = Math.hypot(...fino); if (l > 100) { fino[0] *= 100 / l; fino[1] *= 100 / l; } apunta(fino[0] / 100, fino[1] / 100); } }
  if (!v || propio() < 0 || v.phase !== "play" || !vivoP(v.players[me()]) || paused() || !mia || mia.num !== v.num) return; const ms = performance.now(), ya = t >= v.until;
  const manda = (o) => { mia.sent = String(mia.a); mia.at = ms; const d = { n: v.num, a: mia.a, ...o }; if (ensayo) REGLAS.move(ensayo, me(), d, t); else sala.jugada(d); };
  if (ya) { if (!mia.fin || ms - mia.at > 260) { mia.fin = true; manda({ f: 1 }); } } else if ((mia.sent !== String(mia.a) && (mia.sent !== undefined || mia.a) && ms - mia.at > 120) || (mia.a && ms - mia.at > 1000)) manda();
}
let fino = [];
/** Con el ratón: tocas el piso donde te quieres detener. */
const rayo = new THREE.Raycaster(), suelo = new THREE.Plane(V(0, 1), 0), dedo = new THREE.Vector2(), cae = V(); let raton = false;
function delRaton(e) { const v = vista(); if (!puedo(v)) return; rayo.setFromCamera(dedo.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera); if (!rayo.ray.intersectPlane(suelo, cae)) return; const p = v.players[me()], L = REGLAS.alcance(v), x = cae.x - p.x, z = cae.z - p.z; Math.hypot(x, z) < 0.42 ? apunta(0, 0) : apunta(x / L, z / L); }
let movio = false; const PR = 74, palo = crearPalanca({ nodo: $("palanca"), R: PR, sigue: 1.12, casa: () => (innerWidth > innerHeight ? [innerWidth - 112, innerHeight - 100] : [innerWidth / 2, innerHeight - 104]), sirve: () => me() >= 0 && !ended, cambia: () => { if (!palo.puesta) { movio = false; return controles(); } const l = Math.hypot(palo.dx, palo.dy); if (!movio && l < 12) return; movio = true; apunta(palo.dx / PR, palo.dy / PR); } });
/** Mientras espera a los demás: el mismo ring, sin que se caiga la orilla. Los que ya llegaron juegan solos; si faltan, hay darumas para empujar. */
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = room.seats.length; ensayo = REGLAS.create(Math.max(3, n), (Math.random() * 2 ** 32) >>> 0, t, { level: room.level ?? 2 }); ensayo.practica = true; ensayo.r = pista; REGLAS.advance(ensayo, t); REGLAS.advance(ensayo, t); olvida(); recuerda(ensayo);
}
function practican(t) { const s = ensayo; if (s.phase === "play" && s.pensado !== s.num && t > s.at + 900) { s.pensado = s.num; guys.forEach((_, i) => { if (i !== me() && vivoP(s.players[i]) && Math.random() < 0.7) REGLAS.move(s, i, { n: s.num, a: piensa(s, i, 0.2, 0.3) }, t); }); } if (s.phase === "play" && t >= s.until) for (const p of s.players) p.f = true; let w; const num = s.num; while ((w = REGLAS.wakeAt(s)) !== null && w <= t) REGLAS.advance(s, t); if (s.num !== num) { suena.clear(); for (const g of guys) alReves(g); recuerda(s); } }
function controles() { const va = propio() >= 0 && !ended && u === null; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("<b>Clic</b> en el piso donde quieres llegar, o <kbd>flechas</kbd>", "<b>Click</b> the floor where you want to go, or <kbd>arrows</kbd>"); if (!va) teclas.clear(); if (!palo.puesta) palo.reposo(); }
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); }
  window.focus(); if (me() < 0 || ended || u !== null) return; fino = []; if (e.pointerType === "mouse") { raton = true; return delRaton(e); } movio = false; palo.abajo(e);
}, { passive: false });
addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && raton) e.buttons & 1 ? delRaton(e) : (raton = false); }, { passive: true }); addEventListener("pointerup", (e) => { if (e.pointerType === "mouse") raton = false; });
addEventListener("keydown", (e) => { if (!DE_TECLA[e.code] || e.metaKey || e.ctrlKey) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (!teclas.size) fino = []; teclas.add(e.code); }); addEventListener("keyup", (e) => teclas.delete(e.code));
addEventListener("blur", () => teclas.clear()); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); palo.suelta(); } });
const sinGuia = () => { miFlecha?.quita(); if (miMeta) miMeta.visible = false; };
/** Tu flecha y el aro donde te detendrías: rojo si ahí te caes (afuera o en la orilla que sigue). */
const nivelC = [new THREE.Color("#ffd23f"), new THREE.Color("#ff8a2a"), new THREE.Color("#ff4326")], tono = new THREE.Color();
function guia(v, t, ms) {
  const i = propio(), p = v?.players[i], va = Boolean(p) && v.phase === "play" && !ended && !paused() && vivoP(p) && u === null; $("palanca").classList.toggle("no", Boolean(p) && u === null && !va && !ensayo); const a = va && mia?.num === v.num ? mia.a : null, n = $("palanca").style;
  if (!a) { sinGuia(); n.setProperty("--ve", 0); return; } const L = REGLAS.alcance(v), dx = (a[0] / 100) * L, dz = (a[1] / 100) * L, x = p.x + dx, z = p.z + dz, d = Math.hypot(x, z), mal = d > REGLAS.anillo(v, v.turno + 1), f = Math.hypot(...a) / 100; tono.lerpColors(nivelC[f < 0.5 ? 0 : 1], nivelC[f < 0.5 ? 1 : 2], (f * 2) % 1.0001);
  miFlecha.color(tono); miFlecha.pon(p.x, p.z, dx, dz, 1, 1.15); miMeta.visible = true; miMeta.position.x = x; miMeta.position.z = z; miMeta.rotation.y = ms / 1400; miMeta.material.color.set(mal ? "#ff4a30" : "#ffffff"); miMeta.scale.setScalar(mal ? 1 + Math.sin(ms / 90) * 0.07 : 1);
  n.setProperty("--ve", palo.puesta ? 1 : 0); n.setProperty("--l", Math.round(f * PR)); n.setProperty("--g", `${Math.atan2(a[1], a[0])}rad`); n.setProperty("--fc", `#${tono.getHexString()}`);
}

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): Bakura con el nombre · Urashima · una jugada de muestra. El 3, 2, 1 es el de la ronda. */
const E = { jefe: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.urashima }, APUNTAN = 2300, MFIN = 6900, entra = crearEntrada(); let u = null;
/** La muestra son las reglas de verdad: el primero le pega de lleno al segundo y lo saca; el tercero se quedó en la orilla roja y se cae con ella. */
let sm = null; function guion(m) {
  if (!sm) { const s = (sm = REGLAS.create(guys.length, 5, 0, { level: 2 })), r = s.r; Object.assign(s, { muestra: true, ronda: 1, turno: 1, num: 1, level: room.view.level }); const orilla = (r + REGLAS.anillo(s, 2)) / 2, lugares = [[-r * 0.62, r * 0.1], [r * 0.5, -r * 0.06], [-orilla * 0.42, -orilla * 0.9]]; s.players.forEach((p, i) => { const l = lugares[i]; if (!l) { p.in = false; return; } p.x = l[0]; p.z = l[1]; });
    const [a, b] = s.players, d = Math.hypot(b.x - a.x, b.z - a.z), x = (b.x - a.x) / d, z = (b.z - a.z) / d, tiro = (f) => [Math.trunc(x * f), Math.trunc(z * f)]; s.tiros = [tiro(96), tiro(-25), null]; } // revisado de 2 a 8 personas: el azul sale y el rojo se queda
  const s = sm, sale = m >= APUNTAN; s.phase = sale ? "sale" : "play"; s.at = sale ? APUNTAN : 0; s.until = sale ? 1e9 : APUNTAN; s.players.forEach((p, i) => { if (i < 3) p.a = sale ? s.tiros[i] : null; }); return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.jefe - 80, chico: T("El sumo de", "Sumo in"), grande: "Wano" }, fichas: [{ de: E.jefe + 180, a: E.muestra - 80, chico: T("Yokozuna del pueblo de Bakura", "Yokozuna of Bakura Town"), grande: "Urashima" }] });
  if (entra.pasa("redoble", u, 120)) audio.efecto("redoble", 0.9); if (entra.pasa("publico", u, 1250)) { audio.efecto("publico", 0.8); mundo.emocion(1.4); for (const x of [-2.6, 2.6]) mundo.papelitos(V(x, 2.4, 0), CONFETI, 12, "confeti", 1.1); }
  if (entra.pasa("jefe", u, E.jefe)) entra.destello("#ffe3b0", 0.45); if (entra.pasa("risa", u, E.jefe + 300)) audio.efecto("risa"); for (const k of [0, 1]) if (entra.pasa(`pisa${k}`, u, E.jefe + 1900 + k * 850)) { audio.efecto("pisa"); shake = 1; mundo.emocion(1); const o = mundo.jefe; mundo.humo(o.clone().add(V((k ? 1 : -1) * 0.5, 0.1, 0.4)), 6, { size: 0.9, spread: 1.6, tipo: "polvo" }); }
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.7); dichos.clear(); suena.clear(); guys.forEach(alReves); sm = null; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); guys.forEach(alReves); mundo.limpia(); view = null; suena.clear(); dichos.clear(); }
}

// ---------- La gente en cada cuadro ----------
/** Quien ganó la ronda (−1 = nadie solo). Aunque haya salido al último, se sube al ring a festejar. */
const campeon = (v) => { if (v.gana >= 0) return v.gana; const l = v.players.flatMap((p, i) => (p.in && p.lugar === 1 ? [i] : [])); return l.length === 1 && !v.dormidos ? l[0] : -1; };
/** Donde miran los que ya salieron: atrás del ring, a los lados de Urashima. */
const banca = (i) => { const x = (i % 2 ? 1 : -1) * (2.75 * mundo.K + (i >> 1) * 1.05); return V(x, -0.45, -Math.sqrt(Math.max(4, (pista + 1.9) ** 2 - x * x * 0.8))); };
/** Dónde va cada quien ahorita, cómo y desde cuándo está fuera. */
function donde(v, i, h) {
  const p = v.players[i]; if (v.phase !== "sale" || !vivoP(p)) return { x: p.x, z: p.z, vx: 0, vz: 0, fuera: null };
  const j = choque(v), q = j.traza.get(i), k = clamp((h - REGLAS.ENSEÑA) / 1000 / REGLAS.PASO, 0, j.n), n = Math.min(j.n, Math.floor(k)), f = k - n, m = Math.min(j.n, n + 1), c = j.orden.find((o) => o.i === i), T0 = tiempos(v);
  if (c && c.como !== "orilla") { const t0 = REGLAS.ENSEÑA + c.n * REGLAS.PASO * 1000; if (h >= t0) return { x: c.x, z: c.z, vx: c.vx, vz: c.vz, fuera: { e: h - t0, c } }; }
  if (c?.como === "orilla" && h >= T0.c + 160) return { x: c.x, z: c.z, vx: 0, vz: 0, fuera: { e: h - T0.c - 160, c } };
  const x = mix(q[n * 2], q[m * 2], f), z = mix(q[n * 2 + 1], q[m * 2 + 1], f); return { x, z, vx: (q[m * 2] - q[n * 2]) / REGLAS.PASO, vz: (q[m * 2 + 1] - q[n * 2 + 1]) / REGLAS.PASO, fuera: null };
}
const VUELA = 950;
/** Sale volando del ring dando vueltas, o se cae con su pedazo de orilla. Regresa false cuando ya no se ve. */
function seVa(g, at, ms, own) {
  const { e, c } = at.fuera, pos = g.root.position; g.anima("panic"); g.cara("ouch", 0.4); if (c.como === "orilla") { const k = e / 1000, y = 0.25 * Math.sin(Math.min(1, k * 5) * PI) - 6 * k * k; pos.set(at.x + (at.x / (Math.hypot(at.x, at.z) || 1)) * k * 1.1, y, at.z + (at.z / (Math.hypot(at.x, at.z) || 1)) * k * 1.1); g.root.rotation.set(k * 0.9, g.giro, Math.sin(ms / 45) * 0.12); if (al(`c${g.i}`, e, 40)) audio.efecto("cae", own ? 1 : 0.5); if (al(`p${g.i}`, e, 440)) mundo.humo(V(pos.x, -ALTO + 0.2, pos.z), 7, { size: 1, tipo: "polvo" }); return y > -ALTO - 0.6; }
  const k = e / VUELA, v = Math.hypot(at.vx, at.vz), l = v || 1, r = Math.hypot(at.x, at.z) || 1, ux = v > 0.4 ? at.vx / l : at.x / r, uz = v > 0.4 ? at.vz / l : at.z / r, lado = 1 - Math.abs(ux) * 0.42 * (1 - ancho()), lejos = (1.9 + Math.min(9, v) * 0.42) * lado, sube = 1.2 + Math.min(9, v) * 0.3, /* en un teléfono parado sale más para arriba que para el lado: si no, no se vería */ m = Math.min(1, k);
  pos.set(at.x + ux * lejos * m, 4 * sube * m * (1 - m) - (ALTO - 0.2) * m * m, at.z + uz * lejos * m); g.root.rotation.set(0, g.giro + m * 3, 0); g.root.rotateOnWorldAxis(cam.set(uz, 0, -ux), m * (v > 5 ? 11 : 6)); if (al(`v${g.i}`, e, 0)) { audio.efecto("vuela", own ? 1 : 0.6); mundo.emocion(1); } if (al(`q${g.i}`, e, VUELA)) { mundo.humo(pos.clone(), 9, { size: 1.15, spread: 1.6, tipo: "polvo" }); audio.efecto("cae", own ? 0.8 : 0.4); mundo.dibujo("cojin", pos.clone(), { de: 0.7, a: 0.7, vida: 0.8, v: V(0.8, 3.2, 0.4), gira: 8, cae: 8 }); } return k < 1;
}
/** Se agacha, listo para salir (como en el sumo): los puños al piso. */
const agacha = (g, k) => { turn(g, "spine", X, 0.42 * k); turn(g, "head", X, -0.34 * k); turn(g, "upperL", Z, 0.55 * k); turn(g, "upperR", Z, -0.55 * k); turn(g, "upperL", X, -0.35 * k); turn(g, "upperR", X, -0.35 * k); turn(g, "thighL", Z, 0.34 * k); turn(g, "thighR", Z, -0.34 * k); }, empuja = (g, k, ms) => { const w = Math.sin(ms / 45) * 0.28; turn(g, "spine", X, 0.3 * k); turn(g, "upperL", X, (-1.45 + w) * k); turn(g, "upperR", X, (-1.45 - w) * k); };
/** El pisotón de sumo: levanta una pierna de lado y la planta. `m` = ms desde que empezó (dura 900). */
const pisoton = (g, m, s) => { const k = clamp(m / 900), a = Math.sin(clamp(k / 0.72) * PI) ** 0.8; turn(g, s > 0 ? "thighL" : "thighR", Z, s * a * 1.05); g.root.rotation.z = -s * a * 0.24; };
function gente(v, t, ms, dt, esMuestra) {
  const yo = esMuestra ? -1 : propio(), h = t - v.at, sale = v.phase === "sale", T0 = sale ? tiempos(v) : null;
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo, pos = g.root.position; vacia(g); if (!p) { g.root.visible = false; return; } if (!p.in && v.sac && (v.sac.a === i || v.sac.b === i)) return; // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = !(u !== null && u >= E.jefe && u < E.muestra) && (p.in || !esMuestra); if (!g.root.visible) return; const at = donde(v, i, h);
    if (at.fuera && !seVa(g, at, ms, own)) { g.root.visible = at.fuera.e > 1500; if (!g.root.visible) return; g.banca = true; } else if (at.fuera) { g.update(dt); return; }
    const sube = v.phase === "fin" && p.out !== null && h > 260 && campeon(v) === i; if (sube && g.estaba !== "ring") { g.giro = 0; if (vivo) mundo.humo(V(0, 0.3, 0), 8, { size: 0.9, spread: 1.4 }); } if (sube) { at.x = 0; at.z = 0; }
    if (!sube && (!p.in || p.out !== null || at.fuera)) { // ya está fuera: mira la ronda sentado atrás
      const b = banca(i); if (g.estaba !== "banca") { g.estaba = "banca"; if (vivo && !esMuestra) mundo.humo(b.clone().add(V(0, 0.4, 0)), 4, { size: 0.7 }); } const gana = v.phase === "fin" && campeon(v) === i; pos.set(b.x, b.y, b.z); g.root.rotation.set(0, -b.x * 0.06, 0); g.anima(gana ? "cheer" : "sit"); g.cara(gana ? "happy" : v.phase === "sale" && h > T0.a ? "stars" : "open"); g.update(dt); return;
    }
    g.estaba = "ring"; pos.set(at.x, 0, at.z); const vel = Math.hypot(at.vx, at.vz), alCentro = Math.atan2(-at.x, -at.z); let anim = "idle", cara = "open", giro = Math.hypot(at.x, at.z) < 0.4 ? 0 : alCentro, a = 0, em = 0;
    if (v.phase === "play" && !paused()) { const f = clamp((v.until - t) / 1000, 0, 9), m = (t - v.at + i * 640) % 3600; a = f < 1.6 ? suave((1.6 - f) / 0.5) : 0; if (own && mia?.a) giro = Math.atan2(mia.a[0], mia.a[1]); cara = f < 1.6 ? "cat" : "open"; anim = "stand"; if (m < 900 && f > 1.9 && u === null) g.pie = m; else g.pie = -1; }
    else if (sale) {
      g.pie = -1; if (h < T0.a) { a = 1; anim = "stand"; cara = "cat"; if (p.a) giro = Math.atan2(p.a[0], p.a[1]); const k = suave(h / 260) * (h > T0.a - 120 ? suave((T0.a - h) / 120) : 1), L = REGLAS.alcance(v); if (p.a) g.flecha.pon(p.x, p.z, (p.a[0] / 100) * L * k, (p.a[1] / 100) * L * k, 1, 1.05); }
      else if (vel > 0.25) { anim = "run"; const pegado = ms - g.golpeado < 700; cara = pegado ? "ouch" : "cat"; giro = pegado ? g.giro : Math.atan2(at.vx, at.vz); em = pegado ? 0 : 1; if (pegado) { anim = "panic"; g.vuelta += dt * vel * 1.5; } if (ms > g.puff) { g.puff = ms + 70; mundo.humo(V(at.x, 0.08, at.z), 1, { size: 0.3 + vel * 0.03, up: 0.5, spread: 0.4, vida: 0.4, cerca: 0.15, alpha: 0.85, tipo: "polvo" }); } }
      else { anim = "idle"; const peligra = choque(v).caen.some((c) => c.i === i); if (peligra && h > T0.b) { anim = "panic"; cara = "ouch"; } else if (h > T0.b) cara = "happy"; giro = peligra ? 0 : giro; }
    } else if (v.phase === "fin") { const gana = campeon(v) === i; anim = gana ? "cheer" : "idle"; cara = gana ? "happy" : "open"; giro = 0; } else if (v.phase === "lista") { g.pie = -1; const m = h - 500 - (i % 4) * 90; if (m > 0 && m < 420) { turn(g, "upperR", X, 0); anim = "wave"; } if (al(`sal${i}`, m, 160)) { mundo.sal(V(at.x, 0.95, at.z), -at.x / (Math.hypot(at.x, at.z) || 1), -at.z / (Math.hypot(at.x, at.z) || 1)); if (i < 3) audio.efecto("sal"); } } else if (u !== null) { anim = i % 3 ? "cheer" : "wave"; giro = 0; }
    g.giro = corre(g.giro, giro, Math.min(1, dt * (sale ? 18 : 11))); if (ms - g.golpeado > 700) g.vuelta = 0; g.aplasta = Math.max(0, g.aplasta - dt * 4.5); const s = Math.sin(g.aplasta * PI) * 0.16; g.root.rotation.set(0, g.giro + g.vuelta, 0, "YXZ"); g.root.scale.set(TALLA * (1 + s), TALLA * (1 - s) * (a ? 1 - 0.06 * a : 1), TALLA * (1 + s)); g.anima(anim); g.cara(cara); g.update(dt);
    if (g.pie >= 0) { pisoton(g, g.pie, i % 2 ? 1 : -1); if (g.pie > 760 && ms - (g.puso ?? 0) > 1500) { g.puso = ms; if (vivo) { audio.efecto("pisa", own ? 0.25 : 0.1); mundo.humo(V(at.x + (i % 2 ? 0.3 : -0.3), 0.06, at.z + 0.1), 2, { size: 0.35, tipo: "polvo" }); } } } if (a) agacha(g, a); if (em) empuja(g, 1, ms);
    if (v.phase === "fin" && campeon(v) === i) g.root.scale.setScalar(TALLA * 1.14); g.sombra.visible = g.fondo.visible = g.aro.visible = true; for (const o of [g.sombra, g.fondo, g.aro]) { o.position.x = pos.x; o.position.z = pos.z; } g.aro.scale.setScalar(own && v.phase === "play" ? 1.06 + Math.sin(ms / 150) * 0.05 : 1); g.aro.material.color.set(own && v.phase === "play" && Math.sin(ms / 150) > 0 ? "#ffffff" : color(i));
  });
}
/** Lo que pasa mientras salen: la salida, cada golpe y el derrumbe de la orilla. Se ve y se oye una vez. */
function novedades(v, t, esMuestra) {
  if (v.phase !== "sale") return; const h = t - v.at, j = choque(v), T0 = tiempos(v), yo = esMuestra ? -1 : propio(), tag = `${j.key}`;
  if (al(`${tag}l`, h, 20)) audio.efecto("listos"); if (al(`${tag}s`, h, T0.a)) { audio.efecto("salen"); big(T("¡Hakkeyoi!", "Hakkeyoi!"), 0.62); mundo.emocion(0.8); for (const q of guys) { const p = v.players[q.i]; if (p?.a && vivoP(p)) mundo.humo(V(p.x, 0.1, p.z), 4, { size: 0.7, spread: 1.1, tipo: "polvo" }); } }
  j.golpes.forEach((g, k) => {
    if (!al(`${tag}g${k}`, h, T0.a + g.n * REGLAS.PASO * 1000, 400)) return; const f = clamp(g.f / 11), at = V(g.x, 0.75, g.z), mio = g.i === yo || g.j === yo; for (const i of [g.i, g.j]) { const q = guys[i]; if (q) { q.golpeado = performance.now(); q.aplasta = 1; } } const d = mundo.darumas; for (const i of [g.i, g.j]) if (i >= guys.length && d[i - guys.length]) d[i - guys.length].userData.golpe = performance.now();
    audio.efecto(f > 0.55 ? "golpazo" : "golpe", (0.35 + f * 0.65) * (mio || yo < 0 ? 1 : 0.6)); shake = Math.max(shake, 0.35 + f * (mio || yo < 0 ? 0.95 : 0.55)); mundo.emocion(f * 1.2); mundo.dibujo("pega", at, { de: 0.5, a: 1.1 + f * 1.7, vida: 0.2 + f * 0.12, giro: Math.random() * 6 }); mundo.onda(V(g.x, 0, g.z), { r: 1 + f * 2, vida: 0.4, color: "#fff3c4" }); mundo.papelitos(at, ["#ffffff"], Math.round(3 + f * 7), "terron", 0.8); if (f > 0.5) pop(["¡PUM!", "¡PAM!", "¡ZAS!"][k % 3], at.clone().setY(1.7), f > 0.75 ? "golpazo" : "", "#ffe25a"); if (mio) navigator.vibrate?.(Math.round(40 + f * 90));
  });
  j.orden.forEach((c) => {
    const t0 = c.como === "orilla" ? T0.c + 160 : T0.a + c.n * REGLAS.PASO * 1000; if (!al(`${tag}f${c.i}`, h, t0, 700)) return; if (c.i >= guys.length) return;
    if (c.i === yo) { big(c.como === "solo" ? T("¡Te saliste!", "You slid out!") : c.como === "orilla" ? T("¡Se cayó la orilla!", "The edge gave way!") : c.j >= guys.length || c.j < 0 ? T("¡Te sacaron!", "You're out!") : T(`¡Te sacó ${arroba(c.j)}!`, `${arroba(c.j)} knocked you out!`), 1.4, true); navigator.vibrate?.([90, 40, 140]); } else if (c.j === yo && yo >= 0 && !j.caen.some((o) => o.i === yo)) { big(T(`¡Sacaste a ${arroba(c.i)}!`, `You knocked out ${arroba(c.i)}!`), 1.2); audio.efecto("punto"); } else pop(T("¡Fuera!", "Out!"), V(c.x, 1.7, c.z), "", color(c.i));
  });
  if (!v.practica) { if (al(`${tag}k`, h, T0.b + 40)) audio.efecto("cruje"); if (al(`${tag}d`, h, T0.c)) { audio.efecto("derrumbe"); shake = Math.max(shake, 0.8); const r = (REGLAS.anillo(v) + REGLAS.anillo(v, v.turno + 1)) / 2, n = Math.round(6 + r * 2.4); for (let k = 0; k < n; k++) { const a = (k / n) * TAU; mundo.humo(V(Math.cos(a) * r, -0.3, Math.sin(a) * r), 1, { size: 1.05, spread: 0.9, tipo: "polvo", vida: 0.8 }); if (k % 2) mundo.dibujo("terron", V(Math.cos(a) * r, 0, Math.sin(a) * r), { de: 0.26, a: 0.24, vida: 0.8, gira: 7, v: V(Math.cos(a) * 1.4, 2 + Math.random() * 2, Math.sin(a) * 1.4), cae: 11 }); } } }
}
/** El ring: la orilla que sigue en rojo, y cómo se cae. */
function elRing(v, t) {
  if (ended || sacri.activo() || !v || v.practica || (u !== null && u < E.muestra)) return mundo.ring(v?.practica || !v || ended || sacri.activo() || u !== null ? 0 : v.turno); const h = t - v.at; if (v.phase === "intro" && u !== null && u >= E.muestra + MFIN) return mundo.ring(0); if (v.phase === "play") return mundo.ring(v.turno, v.muestra ? suave(h / 400) : suave((h - 150) / 500)); if (v.phase === "sale") { const T0 = tiempos(v); return mundo.ring(v.turno, 1, clamp((h - T0.c) / REGLAS.CAE)); } if (v.phase === "fin") return mundo.ring(v.turno + 1, 0, 0); return mundo.ring(v.phase === "lista" ? 1 : v.turno, 0, 0);
}
/** Los darumas de la práctica: se paran donde faltaría alguien. */
function darumas(v, t, ms, dt) { mundo.darumas.forEach((d, k) => { const i = guys.length + k, p = v?.practica ? v.players[i] : null; d.visible = Boolean(p) && u === null && !ended; if (!d.visible) return; const at = donde(v, i, t - v.at), e = ms - (d.userData.golpe ?? -9e9); if (at.fuera) { const q = at.fuera.e / 900; d.visible = q < 1; d.position.set(at.x + at.vx * q * 0.4 + (at.x / pista) * q, 1.4 * q * (1 - q) * 3 - 2 * q * q, at.z + at.vz * q * 0.4 + (at.z / pista) * q); d.rotation.x += dt * 9; return; } d.position.set(at.x, 0, at.z); d.rotation.set(e < 1200 ? Math.sin(e / 70) * 0.4 * (1 - e / 1200) : 0, Math.atan2(-at.x, -at.z) * 0.3, 0); }); }
/** Alguien se sacrifica: todos aparecen juntos y de frente en el centro; al acabar, cada quien sigue donde iba. */
let juntos = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (juntos) { juntos = null; corte(); for (const g of guys) alReves(g); view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (vivoP(p) && i !== s.a ? [i] : [])), nueva = juntos !== s.t0; if (nueva) { juntos = s.t0; corte(); view = null; for (const g of guys) { vacia(g); g.root.visible = false; } sinGuia(); } const fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length;
  rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i), f = Math.floor(n / fila), en = f ? rivales.length - fila : fila; if (sacri.ido(i)) return; g.root.visible = true; if (nueva) { g.root.position.set(n < 0 ? 0 : ((n % fila) - (en - 1) / 2) * 1.7, 0, n < 0 ? Math.min(3, pista - 0.6) : -f * 1.7); g.root.rotation.set(0, 0, 0); g.giro = 0; } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.update(dt); } });
}

// ---------- Urashima ----------
let dijo = { text: "", desde: 0, hasta: 0 }; /** Lo que dice durante la partida (cortito y sin estorbar). */ const dice = (text, dura = 1500, espera = 0) => (dijo = { text, desde: performance.now() + espera, hasta: performance.now() + espera + dura });
function capitan(v, t, ms, dt) {
  const g = jefe, o = g.root.position; let anim = "idle", cara = "open", pie = -1, lado = 1; const cab = () => o.clone().setY(o.y + 2.75 * mundo.K), habla = ms > dijo.desde && ms < dijo.hasta;
  if (u !== null && u >= E.jefe && u < E.muestra) { const m = u - E.jefe; cara = m < 1500 ? "happy" : "cat"; if (m > 1200 && m < 2100) pie = m - 1200; else if (m >= 2100 && m < 3000) { pie = m - 2100; lado = -1; } globo("u", m < 1650 ? T("¡Nadie me ha sacado del ring!", "Nobody has ever pushed me out!") : T("¡A ver quién aguanta más!", "Let's see who lasts longest!"), cab(), "grande"); }
  else if (u !== null && u < E.jefe) cara = "happy"; else if (ended) { cara = "cry"; } else if (v?.phase === "fin" && v.gana >= 0 && t - v.at > 900) { cara = "ouch"; anim = "panic"; globo("u", T("¡¿Y ese quién es?!", "Who is that?!"), cab()); } else if (v?.phase === "fin") { cara = "happy"; anim = "cheer"; } else if (v?.phase === "sale" && t - v.at > REGLAS.ENSEÑA) { anim = "cheer"; cara = "happy"; }
  if (habla && u === null && !ended && !paused() && !(v?.phase === "fin" && v.gana >= 0)) globo("u", dijo.text, cab()); g.root.rotation.y = corre(g.root.rotation.y, Math.sin(ms / 2600) * 0.12, Math.min(1, dt * 8)); g.root.rotation.x = ended || (u !== null && u < E.muestra) ? 0 : -0.3; g.root.rotation.z = 0; g.anima(anim); g.cara(cara); g.update(dt); if (pie >= 0) pisoton(g, pie, lado);
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95), CAE = 0.92;
/** El ring completo, con Urashima atrás; conforme se hace chico, la cámara se acerca despacito. */
function todo(r, conJefe) { const c = Math.cos(CAE), n = Math.sin(CAE), D = 46, ve = (y, z, z0) => ((y * c - (z - z0) * n) * D) / (D - (y * n + (z - z0) * c)), top = conJefe ? [mundo.jefe.y + 2.7 * mundo.K, mundo.jefe.z] : [1.9, -r], z1 = r + 0.75; let z = 0; for (let i = 0; i < 10; i++) z -= (ve(top[0], top[1], z) + ve(0, z1, z)) / 2 / n; return { x: 0, y: 0, z, w: r * 2 + 0.9, h: ve(top[0], top[1], z) * 2 + 0.1, tilt: CAE, dist: D }; }
let completo = null; function encuadra() { completo = todo(pista, true); }
function toma(v, t) {
  if (ended) { const n = guys.length; return { x: n === 8 || n === 6 ? -0.45 : 0, y: n > 3 ? 2.3 : 1.95, z: 0, w: n > 6 ? 7.8 : n > 4 ? 7 : 6.4, h: n > 3 ? 5.2 : 4.7, tilt: 0.13, dist: 14, e: 9 }; } const f = v && sacri.foco(), k = ancho(), muchos = v && v.players.filter(vivoP).length > 5;
  if (f) return f.de === "a" ? { x: 0, y: 1.1, z: 2.3, w: muchos ? 5.2 : 4.3, h: 4.2, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { x: 0, y: 0.9, z: muchos ? 0.6 : 1.1, w: v.players.length > 6 ? 8.2 : v.players.length > 4 ? 7.2 : 5.8, h: muchos ? 5.4 : 4.9, tilt: 0.46, dist: 14, e: 9 } : { x: 0, y: 2, z: 0, w: 5.6, h: 5, tilt: 0.16, dist: 14, e: 7 };
  if (v?.phase === "fin") { const l = campeon(v), p = v.players[l]; if (p && t - v.at > 300) { const S = Math.max(1, pista / 4.4), o = guys[l].root.position; return { x: o.x * 0.75, y: 1 + Math.max(0, o.y), z: o.z * 0.75, w: mix(6.4, 10, k) * S, h: 6.4 * S, tilt: 0.55, dist: 20 * S, e: 2.8 }; } }
  // De todos los que siguen de pie a su orilla: así las flechas se leen aunque el ring ya sea chico. En una pantalla ancha manda el alto: sin Urashima caben más grandes.
  if (v && !v.practica && (v.phase === "play" || v.phase === "sale") && u === null && v.turno > 1) { const r = Math.max(2.3, REGLAS.anillo(v) + 0.35), q = todo(r, k < 0.45); return { ...q, e: 2.2 }; } if (v && k > 0.45 && u === null && v.phase !== "lista") return { ...todo(pista + 0.1, false), e: 2.4 };
  return { ...completo, e: 4 };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho(), S = pista / 4.4;
  if (u < E.jefe) { const q = calm ? 0.7 : paso(u, 0, E.jefe); return { x: 0, y: 2.4 - q * 1, z: -1.5, w: (mix(12, 23, k) - q * 1.8) * S, h: (13.5 - q * 2) * S, tilt: 0.24 + q * 0.2, yaw: calm ? 0 : 0.42 - q * 0.42, dist: 25 * S, ...libre }; }
  if (u < E.muestra) { const m = u - E.jefe, q = calm ? 1 : suave((m - 1200) / 500), p = mundo.jefe; return { x: p.x, y: p.y + mix(1.5, 1.45, q) * mundo.K, z: p.z, w: mix(3.7, 5.6, q) * mundo.K, h: mix(3.7, 5.2, q) * mundo.K, tilt: mix(0.04, 0.12, q), yaw: calm ? 0 : -0.24 + paso(u, E.jefe, E.muestra) * 0.34, dist: mix(10, 14, q) * mundo.K, ...libre }; }
  const q = todo(pista + 0.1, false); return { ...q, w: q.w * mix(1, 1.05, k), yaw: 0 };
}
const raiz = document.documentElement.style; let topes = ""; const pone = (a, b) => { const k = `${a}·${b}`; if (k === topes) return; topes = k; raiz.setProperty("--reloj-top", `${a}px`); raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")), dicho = shown($("say")), mira = propio() >= 0 && u === null && tactil, bajo = (wide ? dicho?.bottom : marca?.bottom ?? esp?.bottom ?? dicho?.bottom) || 120, y = Math.round(bajo) + 9; pone(wide && (H < 480 || marca) ? 10 : y, wide ? 70 : y + (marca ? 20 : 0));
  const izq = wide && marca && W < H * 0.9 + marca.right * 2 ? marca.right + 4 : 4, free = { top: ended ? 24 : esp ? (wide ? (H < 480 ? 26 : Math.min(H * 0.22, esp.bottom - 20)) : esp.bottom + 6) : wide ? (H < 480 ? 26 : 34) : marca ? marca.bottom + 24 : 120, bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : sacri.activo() ? Math.round(H * (H < 480 ? 0.16 : 0.2)) : wide ? 10 : mira ? Math.min(200, Math.round(H * 0.2)) : 18, left: ended || sacri.activo() ? 4 : esp && H < 480 && wide ? esp.right + 4 : izq, right: wide && pnl ? W - pnl.left + 14 : 4 };
  const goal = { yaw: 0, ...free, ...toma(v, t) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1.3, shake * shake) * 0.13, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H, t); pintaGlobos();
}
/** Los nombres a los pies de cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mute", "sacri", "reloj"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i], sentado = w.estaba === "banca"; g.hidden = cine || !w.root.visible || (!sentado && !w.sombra.visible && !ended && !sacri.activo()); if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1] + (w.sube ? -18 : 0), w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    g.classList.toggle("mini", sentado || (i !== me() && tags.length > 4)); g.classList.toggle("out", sentado && !ended); const [x, y] = project(cam.set(o.x, o.y, o.z + (sentado ? 0.35 : 0.56))), a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 20 || (sentado && arriba.some((b) => x > b.left && x < b.right && y < b.bottom))) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y, w: a, h, orden: i === me() ? 0 : sentado ? 3 : 2 });
  });
  lista.sort((a, b) => a.orden - b.orden || a.y - b.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!q.podio) { const tope = techo(q.x, q.w); if (q.y < tope) q.y = tope; for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: los puntos de cada quien, con su barrita hacia la meta. Quien ya salió en esta ronda se ve apagado. Al terminar es EXACTAMENTE el resultado. */
function marcador(v, t) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!on) return; const l = v.players.map((p) => p.score), top = Math.max(...l);
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, antes = Number(n.textContent); if (antes !== l[i]) { pon(n, String(l[i])); n.className = ""; void n.offsetWidth; n.className = l[i] > antes ? "sube" : ""; f.style.setProperty("--n", clamp(l[i] / v.meta).toFixed(3)); } f.classList.toggle("va", top > 0 && l[i] === top); f.classList.toggle("casi", l[i] >= v.meta - 3 && l[i] < v.meta && l[i] > 0); f.classList.toggle("mira", (v.phase === "play" || v.phase === "sale") && (!vivoP(p) || Boolean(v.phase === "sale" && donde(v, i, t - v.at).fuera))); });
}
const entrambos = (l) => (l.length === 2 ? T(`${arroba(l[0])} y ${arroba(l[1])}`, `${arroba(l[0])} and ${arroba(l[1])}`) : T(`${l.length} personas`, `${l.length} players`));
let musica = ""; const pista1 = (m) => { if (musica !== m) audio.ponte((musica = m)); };
function script(v, t) {
  marcador(v, t); const on = Boolean(v ?? ensayo) && !ended && !paused() && u === null && (v ?? ensayo).phase === "play" && (v ?? ensayo).wait <= real(), w = v ?? ensayo, r = $("reloj"); r.hidden = !on || Boolean(ensayo && $("espera").hidden === false && innerHeight < 480); if (on) { const falta = w.until - t, todo = w.until - Math.max(w.at, w.wait); r.firstChild.parentNode.style.setProperty("--k", clamp(falta / todo).toFixed(4)); r.classList.toggle("ya", falta < 2000); audio.apura(clamp(1 - falta / 3200)); }
  const own = v?.players[propio()], e = v ? t - v.at : 0; if (!v || ended || ensayo) { if (ensayo) pista1("calma"); return; } if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  const META = T(`Gana quien junte ${pts(v.meta)}`, `First to ${pts(v.meta)} wins`), n = v.players.length;
  if (v.phase === "intro") { const m = u - E.muestra; if (m < 0) return say(""); if (m > MFIN) return say(META, premio(n)); if (m < APUNTAN) return say(T("Cada quien apunta en secreto", "Everyone aims in secret"), T("A dónde y qué tan fuerte", "Which way and how hard")); const g = tiempos(guion(m)), s = m - APUNTAN; return s < g.a ? say(T("Se acaba el tiempo y se ven las flechas", "Time's up and the arrows show"), T("¡Salen todos a la vez!", "Everyone launches at once!")) : s < g.c ? say(T("Si sales del ring, quedas fuera", "Leave the ring and you're out"), "") : say(T("Luego se cae la orilla roja", "Then the red edge collapses"), T("El ring se hace más chico cada vez", "The ring keeps shrinking")); }
  if (v.phase === "lista") {
    pista1("calma"); if (al("ronda", e, 40, 700)) { audio.efecto("ronda"); big(v.duelo ? T("¡Desempate!", "Tiebreaker!") : T(`Ronda ${v.ronda}`, `Round ${v.ronda}`), 1.1); } return v.duelo ? say(T("¡Desempate!", "Tiebreaker!"), entrambos(v.duelo)) : say(META, v.ronda < 3 ? premio(n) : "");
  }
  if (v.phase === "play") {
    pista1("apunta"); const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), T("Lo que apuntaste sigue ahí", "Your aim is still set")); }
    const q = Math.ceil((v.until - t) / 1000); if (q <= 3 && q > 0 && al(`q${q}`, 0)) { big(String(q), 0.7); audio.efecto("cuenta"); } if (al("ya", e, 0, 900)) dice([T("¡Hakkeyoi!", "Hakkeyoi!"), T("¡En posición!", "Get set!"), T("¡Pónganse firmes!", "Stand firm!")][v.num % 3], 1300);
    if (own && !own.in) return v.sac && !v.duelo ? say(sacri.mirando() ?? T("Mirando…", "Watching…"), T("Regresas en la siguiente ronda", "You're back next round")) : say(T("¡Desempate!", "Tiebreaker!"), v.duelo ? entrambos(v.duelo) : ""); if (own && own.out !== null) return say(T("Quedaste fuera", "You're out"), T("Regresas en la siguiente ronda", "You're back next round"));
    if (own) return mia?.a ? say(T("Nadie ve tu flecha", "Nobody sees your arrow"), T("La puedes cambiar hasta el final", "You can change it until the end")) : say(T("¡Apunta!", "Take aim!"), v.ronda === 1 ? (tactil ? T("Jala el dedo hacia donde quieres salir", "Drag toward where you want to go") : T("Haz clic donde quieres llegar", "Click where you want to end up")) : T("Si no apuntas, te quedas parado", "No aim means you stay put")); return say(T("Todos apuntan en secreto…", "Everyone is aiming in secret…"), v.turno > 1 ? T(`Quedan ${REGLAS.quedan(v)} en el ring`, `${REGLAS.quedan(v)} still in the ring`) : META);
  }
  if (v.phase === "sale") { pista1("nada"); const T0 = tiempos(v); return e < T0.a ? say(T("¡Salen todos a la vez!", "Everyone launches!"), "") : say(e < T0.c ? T("¡Al choque!", "Clash!") : T("¡Se cae la orilla!", "The edge collapses!"), ""); }
  if (v.phase === "fin") {
    const g = v.gana, l = v.players.flatMap((p, i) => (p.in && p.lugar === 1 ? [i] : [])); pista1(g >= 0 ? "nada" : "calma"); v.players.forEach((p, i) => { if (p.pts > 0 && al(`p${i}`, e, 420 + (3 - p.pts) * 160, 900)) { const o = guys[i].root.position; pop(`+${p.pts}`, o.clone().setY(o.y + 1.8), i === propio() ? "yo" : "", "#ffc53a"); if (i === propio() || propio() < 0) audio.efecto("punto"); } });
    if (al("coj", e, 200, 900)) { mundo.emocion(g >= 0 ? 3 : 1.6); audio.efecto("publico"); mundo.cojines(g >= 0 ? 22 : 7); }
    if (g >= 0) { if (al("fin", e, 0)) { audio.efecto("fin"); big(g === propio() ? T("¡Ganaste!", "You won!") : T(`¡${arroba(g)} ganó!`, `${arroba(g)} wins!`), 2.4); for (let k = 0; k < 5; k++) setTimeout(() => { const o = guys[g].root.position; brillos(o.clone().setY(o.y + 1.8), 22, CONFETI, { up: 5, spread: 2.6, size: 0.36, life: 1.3 }); }, k * 380); } return say(v.duelo ? T("¡Ganó el desempate!", "Won the tiebreaker!") : T(`Juntó ${pts(v.players[g].score)}`, `Got ${pts(v.players[g].score)}`), ""); }
    if (v.dormidos) return say(T("Nadie jugó", "Nobody played"), ""); return l.length === 1 ? say(l[0] === propio() ? T("¡Ganaste la ronda!", "You won the round!") : T(`${arroba(l[0])} ganó la ronda`, `${arroba(l[0])} won the round`), v.players[l[0]].out !== null ? T("Salió al último", "Last one out") : "") : say(T("¡Salieron al mismo tiempo!", "They went out together!"), v.duelo ? T("Otra vez, solo ellos", "Again, just them") : "");
  }
}
function loop(ms) {
  const dt = Math.min(0.05, Math.max(0, (ms - last) / 1000)); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  const t = now(); if (ensayo) practican(t); const v = playing() ? room.view : null, x = v ?? ensayo; entrada(v, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null, [w, h] = mv ? [mv, m] : [x, v?.phase === "play" ? Math.max(v.at, t) : t];
  juega(x, t, dt); script(v, t); reune(room.pausedAt ? 0 : dt);
  if (w && !paused()) { if (!ended) { novedades(w, h, Boolean(mv)); gente(w, h, ms, dt, Boolean(mv)); } else guys.forEach((g) => g.update(dt)); } else if (!w) guys.forEach((g, i) => { const a = (i / guys.length) * TAU + 0.6; vacia(g); g.root.position.set(Math.cos(a) * pista * 0.55, 0, Math.sin(a) * pista * 0.55); g.root.rotation.y = 0; g.anima("idle"); g.update(dt); for (const o of [g.sombra, g.aro, g.fondo]) { o.visible = true; o.position.x = g.root.position.x; o.position.z = g.root.position.z; } });
  elRing(w, h); darumas(w, h, ms, dt); capitan(v, t, ms, dt * (room.pausedAt ? 0.3 : 1)); frameCamera(dt, x, t); guia(x, t, ms); mundo.mueve(paused() && !sacri.activo() ? 0 : dt); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() {
  mundo.llena(); for (const g of guys) { g.flecha.pon(0, 0, 1, 0); for (const o of cosas(g)) o.visible = true; } miFlecha.pon(0, 0, 1, 0); miMeta.visible = true; await stage.calienta(crew, [jefe, ...guys], mundo.DIBUJOS); mundo.limpia(); for (const g of guys) { vacia(g); alReves(g); } sinGuia(); view = null;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, meta = Number(HASH.get("meta")) || REGLAS.META, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(",").slice(0, REGLAS.MAX), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = names.length === 1; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, meta, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; if (!R.ligero(s, i, d)) send(); }; globalThis.__s = s;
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
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([jefe, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, hora: () => now(), get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, get jefe() { return jefe; }, get u() { return u; }, get mia() { return mia; }, get ensayo() { return ensayo; }, apunta, set ritmo(k) { hora(); ritmo = k; } };
