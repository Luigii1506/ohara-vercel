// «El berrinche de Big Mom»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en bigmom-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&yo=2][&d=2][&f=0][&esconde=0][&lag=160][&bucle=1][&ya=1][&espera=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres)
// Un solo control: tocar un postre. Al apoyar el dedo se levanta (todos lo ven), se puede pasar a otro sin soltar, y al soltar se avienta. Con teclado, flechas y Enter.
// Cuál es el malo no llega a ningún teléfono, menos al de quien lo escondió (`para` de las reglas).
import * as THREE from "three";
import * as REGLAS from "./bigmom-reglas.js";
import * as audio from "./bigmom-audio.js";
import { crearBots } from "./bigmom-bot.js";
import { caras } from "./cara.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { CASTILLO, crearMundo, ESCALON, sitio } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brota = (k) => { const q = clamp(k); return 1 + 2.7 * (q - 1) ** 3 + 1.7 * (q - 1) ** 2; };
const CONFETI = ["#ffc53a", "#ffffff", "#ff8fb0", "#3fb0c4", "#ffe89a"], MIGAS = ["#e6a557", "#ffffff", "#ff8fb0", "#8a4d30"];
const { TIRO, FURIA } = REGLAS;
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, TALLA = 0.62, GRANDE = 2.9, TRONO = V(0, 0.95, -2.35), BOCA = V(0, 4.98, -0.62);
let mundo, crew, mom, gestos, cara1, guys = [], podio = [], shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), tmp = V(), tmp2 = V();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
const R = conSacrificio(REGLAS), copia = (x) => JSON.parse(JSON.stringify(x)); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], ended = false, seenPhase = "", vivo = false, quieto = false, countdown = 9;
/** `ensayo` = la práctica mientras esperas. */
let ensayo = null;
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
const color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const hechas = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 420) => { if (e < ms || hechas.has(k)) return false; hechas.add(k); return vivo && e - ms < tarde; };
const vista = () => ensayo ?? (playing() ? room.view : null);

// ---------- La gente ----------
function muneco(g, i) { g.root.scale.setScalar(TALLA); scene.add(g.root); g.sombra = mundo.sombra(0.62); g.pastel = mundo.pastelito(color(i)); return Object.assign(g, { i, giro: 0, hundido: 0, y: 0, voltea: 0 }); }
const cosas = (g) => [g.root, g.sombra, g.pastel], vacia = (g) => { g.sombra.visible = g.pastel.visible = false; g.hundido = 0; g.root.scale.setScalar(TALLA); g.root.rotation.set(0, g.giro, 0); };
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(...cosas(g)); $("tags").replaceChildren(); guys = []; tags = []; ensayo = null;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: TRAJES.goloso.ropa, traje: s.traje }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}${room.seats.length > 4 && !own ? " mini" : ""}` }); t.append(nombre(own ? T("TÚ", "YOU") : s.name), el("span", { className: "gana" })); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
  });
}
const ancho = () => innerWidth >= innerHeight * 1.05;
/** Dónde va cada quien: una fila si cabe; en pantallas altas, con más de 4, dos filas (la de adelante está un escalón abajo). */
function lugar(i, n = guys.length) { if (ancho() || n <= 4) { const p = ancho() ? 1.5 : Math.min(1.75, 6.5 / n); return V((i - (n - 1) / 2) * p, 0, 2.72); } const a = Math.ceil(n / 2), f = i >= a; return f ? V((i - a - (n - a - 1) / 2) * 1.66, -ESCALON, 4.42) : V((i - (a - 1) / 2) * 1.66, 0, 2.72); }

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, clase = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.className = clase || "medio"; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techo() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 12) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techo() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techo = () => ($("say").hidden || document.documentElement.classList.contains("cine") ? 8 : $("say").getBoundingClientRect().bottom + 4);
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan en la fiesta siguiente. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big: (t, s, mal) => big(t, s, mal ? "mal" : "x"), mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["de esta fiesta", "for this party"], regreso: () => ((room?.view?.meta ?? 1) > 1 ? T("Regresas en la siguiente fiesta", "You're back next party") : T("Ahora te toca esconder el postre malo", "Now you get to hide the bad dessert")), suelta: (i) => vacia(guys[i]), esconde: (i) => vacia(guys[i]) });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Por turnos, avienten un postre a la boca de Big Mom. Uno es el malo. ¡Practica, toca uno!", "Take turns feeding Big Mom. One dessert is the bad one. Practice: tap one!") })] : []));
}
const fiestas = (n) => T(`${n} ${n === 1 ? "fiesta" : "fiestas"}`, `${n} ${n === 1 ? "party" : "parties"}`);
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], varias = (room.view?.meta ?? 1) > 1;
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [varias ? fiestas(p.score) : "", b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name));
  const malo = (room.view?.players ?? []).map((q, i) => [q.tumbo ?? 0, i]).sort((a, c) => c[0] - a[0]), villano = malo[0]?.[0] >= 1 && malo[0][0] > (malo[1]?.[0] ?? 0) ? malo[0] : null;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`).replace(/[_.](?=\w)/g, "$&\u200b") }), list, ...(villano ? [el("div", { className: "malvado" }, el("span", { textContent: T("😈 Tumbó a más gente con lo que escondió:", "😈 Most victims from hidden desserts:") }), el("b", { textContent: `${arroba(villano[1])} · ${villano[0]}` }))] : []), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["teclas", "say", "big"]) $(id).hidden = true; $("panel").hidden = false; said = ""; document.body.classList.add("podio"); entra.destello("#fff3c4", 0.7); view = null; mundo.limpia();
  // Quien ganó, arriba de su pastel de tres pisos; los demás alrededor, cada quien en su pastelito gigante.
  const g3 = new THREE.Group(); [[1.15, 0.55, "#ff9fb2"], [0.85, 0.5, "#fff0cf"], [0.58, 0.42, color(won.seat)]].reduce((y, [r, h, c]) => { mundo.pon(g3, mundo.cyl(r, r, h, 0, y + h / 2, 0, 44), c, 0.03); mundo.pon(g3, new THREE.TorusGeometry(r, 0.07, 10, 44).rotateX(PI / 2).translate(0, y + h, 0), "#fff3dc", 0.02); return y + h; }, 0); g3.position.set(0, 0, 3.1); scene.add(g3); podio.push(g3);
  rank.forEach((p, k) => { const g = guys[p.seat]; vacia(g); g.root.visible = true; g.giro = 0; tags[p.seat].classList.remove("out", "turno"); if (!k) { g.podio = V(0, 1.47, 3.1); g.anima("cheer"); g.cara("happy"); } else { const m = k - 1, f = m >> 2, c = m % 4, s = c % 2 ? 1 : -1; g.podio = f ? V([-2.55, 2.55, -1.28][c], 2.42, 0.1) : V(s * (1.95 + (c >> 1) * 1.45), 0, 2.5); // del 6.º al 8.º, arriba de la mesa; nadie atrás de quien ganó
    g.anima("idle"); g.cara(k === n - 1 ? "cry" : "open"); g.hundido = 1; } g.sale = 0; });
  audio.ponte("fiesta"); audio.volumen(0.16); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, 4, 3.6), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000); if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const k = seats.key; seats(); if (vivo && k !== seats.key) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(p.y + 0.3), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); if (mia && (v.n !== mia.n || v.phase !== "play")) mia = null; const id = `${v.phase}${v.n}.${v.m}.${v.f}`; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); hechas.clear(); mia = null; toco = null; elegidos = []; alza.fill(0); for (const g of guys) vacia(g); for (const t of tags) t.classList.remove("out", "turno"); }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); }
function phase(v, antes) { countdown = 9; if (v.phase !== "play") toco = null; if (v.phase === "esconde" || v.phase === "sirve") elegidos = []; if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); } }

// ---------- Tocar los postres ----------
/** `mia` = { n, d, t } lo que acabo de aventar (se ve al instante, antes de que conteste la sala) · `toco` = { d } el que tengo bajo el dedo · `elegidos` = los que voy escondiendo · `cursor` = con el teclado. */
let mia = null, toco = null, elegidos = [], cursor = -1, mandado = null, tactil = matchMedia("(pointer: coarse)").matches; const alza = Array(9).fill(0), donde = Array.from({ length: 9 }, () => V());
/** Qué puedo hacer ahorita: "tira" | "esconde" | "señala" | null. */
function puedo(v = vista()) {
  const i = propio(); if (!v || i < 0 || ended || paused() || u !== null) return null; const t = now();
  if (v.phase === "play" && v.turno === i) return !mia && real() >= v.wait - 120 && t < v.until + 120 ? "tira" : null; if (v.phase === "esconde" && v.hide === i) return v.malos.length || mandado === v.m ? null : "esconde"; if (v.phase === "play" && v.hide === i) return "señala"; return null;
}
/** El postre más cercano al dedo (en la pantalla), si está a una distancia razonable. */
function cerca(x, y, v) { let mejor = -1, d0 = Math.max(46, separa() * 0.72); v.mesa.forEach((q, d) => { if (q.c !== null) return; const [a, b] = project(tmp.copy(donde[d]).setY(donde[d].y + 0.38)), r = Math.hypot(a - x, (b - y) * 0.9); if (r < d0) { d0 = r; mejor = d; } }); return mejor; }
const separa = () => { const [a] = project(tmp.set(0, 2, 0.5)), [b] = project(tmp2.set(1.34, 2, 0.5)); return Math.abs(b - a); };
const manda = (d) => (ensayo ? practicaJuega(d) : sala.jugada(d));
function sobre(d) { const v = vista(); if (!v || toco?.d === d) return; toco = { d }; if (d >= 0) { audio.efecto("elige", d); navigator.vibrate?.(8); } if (puedo(v) === "tira" && !ensayo) manda({ n: v.n, h: d < 0 ? null : d }); }
function suelta(d) {
  const v = vista(), que = puedo(v); toco = null; if (d < 0 || !v || v.mesa[d]?.c !== null) { if (que === "tira" && !ensayo) manda({ n: v.n, h: null }); return; }
  if (que === "tira") { mia = { n: v.n, d, t: now() }; manda({ n: v.n, d }); }
  else if (que === "señala") { manda({ m: v.m, s: d }); audio.efecto("señala"); }
  else if (que === "esconde") { const k = REGLAS.cuantos(v.level, v.mesa.length); elegidos = elegidos.includes(d) ? elegidos.filter((q) => q !== d) : [...elegidos, d].slice(-k); audio.efecto("esconde"); if (elegidos.length === k) { mandado = v.m; manda({ m: v.m, e: elegidos }); } }
}
let dedo = null;
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); tactil = e.pointerType !== "mouse"; window.focus(); cursor = -1;
  const v = vista(); if (!puedo(v) || dedo !== null) return; dedo = e.pointerId; sobre(cerca(e.clientX, e.clientY - (tactil ? 6 : 0), v));
}, { passive: false });
addEventListener("pointermove", (e) => { const v = vista(); if (e.pointerId === dedo) { if (puedo(v)) sobre(cerca(e.clientX, e.clientY - (tactil ? 6 : 0), v)); else toco = null; } else if (e.pointerType === "mouse" && dedo === null && puedo(v)) { const d = cerca(e.clientX, e.clientY, v); document.body.style.cursor = d >= 0 ? "pointer" : ""; if (d !== (toco?.d ?? -1)) sobre(d); } }, { passive: true });
addEventListener("pointerup", (e) => { if (e.pointerId !== dedo) return; dedo = null; const v = vista(); if (!puedo(v)) return void (toco = null); suelta(toco?.d ?? -1); }); addEventListener("pointercancel", (e) => { if (e.pointerId === dedo) { dedo = null; toco = null; } });
addEventListener("keydown", (e) => {
  const v = vista(); if (!puedo(v) || e.metaKey || e.ctrlKey) return; const l = v.mesa.flatMap((q, d) => (q.c === null ? [d] : [])).sort((a, b) => donde[a].x - donde[b].x || donde[a].z - donde[b].z), mov = { ArrowLeft: -1, KeyA: -1, ArrowUp: -1, ArrowRight: 1, KeyD: 1, ArrowDown: 1 }[e.code];
  if (mov) { e.preventDefault(); audio.abrir(); const k = l.indexOf(cursor); cursor = l[k < 0 ? (mov > 0 ? 0 : l.length - 1) : (k + mov + l.length) % l.length]; sobre(cursor); } else if ((e.code === "Enter" || e.code === "Space") && !e.repeat && cursor >= 0) { e.preventDefault(); suelta(cursor); cursor = -1; }
});
const teclas = () => { const on = !tactil && propio() >= 0 && !ended && u === null && Boolean(puedo()); if ($("teclas").hidden === on) $("teclas").hidden = !on; if (on && !$("teclas").firstChild) $("teclas").innerHTML = T("<b>Clic</b> en un postre, o <kbd>flechas</kbd> y <kbd>Enter</kbd>", "<b>Click</b> a dessert, or <kbd>arrows</kbd> and <kbd>Enter</kbd>"); };

// ---------- La práctica (mientras esperas; también si llegaste primero) ----------
const nuevaMesa = (s, t) => { const l = REGLAS.POSTRES.map((_, k) => k).sort(() => Math.random() - 0.5).slice(0, 5); Object.assign(s, { phase: "sirve", at: t, until: t + REGLAS.SIRVE, m: s.m + 1, mesa: l.map((k) => ({ k, c: null })), malos: [], va: null, cae: -1, malo: Math.floor(Math.random() * 5) }); s.players.forEach((p) => Object.assign(p, { in: true, out: null, fue: 0 })); hechas.clear(); };
function practica() { const t = now(), n = room.seats.length; ensayo = { practica: true, level: room.level ?? 2, meta: 1, wait: 0, f: 1, n: 0, m: 0, turno: -1, hide: -1, duda: null, sen: null, gano: -1, players: Array.from({ length: n }, () => ({ in: true, out: null, fue: 0, gana: 0, modo: 0, por: -1 })) }; olvida(); nuevaMesa(ensayo, t); }
function practicaJuega(d) { const s = ensayo; if (d.d === undefined || s.phase !== "play") return; s.mesa[d.d].c = me(); s.va = { i: me(), d: d.d, solo: false }; Object.assign(s, { phase: "come", at: now(), until: now() + REGLAS.COME }); mia = null; }
function practican(t) {
  const s = ensayo; if (t < s.until || (s.phase === "play" && me() >= 0)) return; const pasa = (p, ms) => Object.assign(s, { phase: p, at: t, until: t + ms }), turno = () => { s.turno = me(); s.n += 1; s.va = null; pasa("play", 1e9); };
  if (s.phase === "sirve") pasa("abre", REGLAS.ABRE); else if (s.phase === "abre") turno(); else if (s.phase === "come") { if (s.va.d === s.malo) { const p = s.players[s.va.i]; p.in = false; p.fue = 1; p.modo = Math.floor(Math.random() * 4); s.cae = s.va.i; s.malos = [s.malo]; pasa("mal", REGLAS.MAL); } else pasa("bien", REGLAS.BIEN); } else if (s.phase === "bien") { turno(); } else if (s.phase === "mal") nuevaMesa(s, t);
}

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): el castillo con el nombre · Big Mom · dos postres de muestra. El 3, 2, 1 es el de la fiesta. */
const E = { reina: REGLAS.TOMAS.castillo, muestra: REGLAS.TOMAS.castillo + REGLAS.TOMAS.reina }, entra = crearEntrada(); let u = null;
/** La muestra con lo mismo de la partida: el primero le atina, el segundo no. Va más rápido que de verdad. Regresa [vista, ms de esa parte]. */
const ACTOS = [["play", 500, 1], ["come", 1350, 1.52], ["bien", 620, 1.5], ["come", 1350, 1.52], ["mal", 3480, 1.42]]; let sm = null;
function guion(m) {
  sm ??= { muestra: true, level: 2, meta: 1, wait: 0, f: 1, n: 1, m: 1, hide: -1, duda: null, sen: null, gano: -1, mesa: [0, 1, 3].map((k) => ({ k, c: null })), players: guys.map(() => ({ in: true, out: null, fue: 0, gana: 0, modo: 0, por: -1 })) };
  let k = 0, e = m; while (k < ACTOS.length - 1 && e >= ACTOS[k][1]) e -= ACTOS[k++][1]; const s = sm, [phase, , v] = ACTOS[k], h = e * v; s.phase = phase; s.at = 0; s.until = phase === "mal" ? REGLAS.MAL : REGLAS.COME; s.n = k < 3 ? 1 : 2; s.turno = k < 3 ? 0 : 1; s.mesa[0].c = k >= 1 ? 0 : null; s.mesa[1].c = k >= 3 ? 1 : null; s.va = k === 1 || k === 2 ? { i: 0, d: 0 } : k >= 3 ? { i: 1, d: 1 } : null; s.cae = phase === "mal" ? 1 : -1; s.malos = phase === "mal" ? [1] : []; s.players[1].in = phase !== "mal"; s.players[1].fue = phase === "mal" ? 1 : 0; return [s, h];
}
function entrada(v, t) {
  u = entra.va(v, t, REGLAS.INTRO); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.reina - 80, chico: T("El berrinche de", "The tantrum of"), grande: "Big Mom" }, fichas: [{ de: E.reina + 500, a: E.muestra - 80, chico: T("Emperatriz de Totto Land", "Empress of Totto Land"), grande: "Big Mom" }] });
  if (entra.pasa("trueno", u, 500)) { mundo.relampago(1); audio.efecto("trueno"); } if (entra.pasa("trueno2", u, 2500)) { mundo.relampago(0.8); audio.efecto("trueno"); } if (entra.pasa("reina", u, E.reina)) { entra.destello("#ffe3b0", 0.5); mundo.relampago(1); audio.efecto("reina"); shake = 0.9; } if (entra.pasa("golpe", u, E.reina + 1900)) { shake = 1.1; audio.efecto("golpe"); } if (entra.pasa("golpe2", u, E.reina + 2350)) { shake = 1.1; audio.efecto("golpe"); }
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.7); hechas.clear(); sm = null; for (const g of guys) vacia(g); }
}

// ---------- Big Mom ----------
let gesto = "calma", abre = 0, boca = 0, mira = 0, puno = 0;
const pone = (n) => { if (gesto !== n) { gesto = n; } };
/** Su cuerpo en cada momento. Nunca da una pista: mastica igual el bueno y el malo. */
function reina(v, h, ms, dt) {
  const g = mom; let anim = "stand", car = "calma", lean = 0, sube = 0, tiembla = 0, gx = 0, gy = 0, brazo = 0.3, enojo = 0, llora = 0, squash = 0, cub = true; const s = ms / 1000; const ve = (x) => clamp(x / 11, -0.32, 0.32);
  if (ms % 4200 < 130) car = "parpadea";
  if (u !== null && u >= E.reina && u < E.muestra) { const m = u - E.reina; car = m < 900 ? "calma" : m < 1800 ? "espera" : m < 2900 ? "furia" : "espera"; lean = m < 900 ? -0.06 : 0.08; if (m > 1750 && m < 2700) puno = 1; globo("bm", m < 1750 ? T("¡Se me antojó un postre!", "I'm craving dessert!") : T("¡Y NO SÉ CUÁL!", "AND I DON'T KNOW WHICH!"), tmp.set(0, 3.15, 0.6), "grande"); }
  else if (ended) { car = "feliz"; anim = "stand"; sube = Math.abs(Math.sin(s * 3)) * 0.12; }
  else if (!v) car = "espera";
  else if (v.phase === "sirve" || v.phase === "abre" || v.phase === "esconde" || v.phase === "fiesta") { car = v.phase === "esconde" ? (s % 2 < 1 ? "duda" : "calma") : "espera"; lean = v.phase === "abre" ? 0.1 : 0; }
  else if (v.phase === "play") { car = car === "parpadea" ? car : "espera"; lean = 0.05; const x = v.turno >= 0 ? guys[v.turno]?.root.position.x ?? 0 : 0; gy = ve(x); if (toco?.d >= 0 || v.duda !== null) { const d = toco?.d >= 0 ? toco.d : v.duda; if (donde[d]) { gy = ve(donde[d].x); gx = 0.07; } } }
  else if (v.phase === "come") {
    const x = guys[v.va.i]?.root.position.x ?? 0; if (h < TIRO.entra) { car = "espera"; gy = ve(x) * (1 - suave((h - TIRO.avienta) / 300)); lean = 0.12 * suave(h / 400); boca = suave((h - TIRO.agarra) / 260); } else { const e = h - TIRO.entra; car = e < 90 ? "masca0" : Math.floor(e / 150) % 2 ? "masca1" : "masca0"; squash = Math.sin(e / 75) * 0.018 * clamp(1 - e / 1500) + (e < 130 ? 0.05 : 0); lean = 0.02; if (e > 820) { car = "duda"; gy = Math.sin(e / 110) * 0.05; } boca = 0; }
  } else if (v.phase === "bien") { car = "feliz"; sube = Math.abs(Math.sin(h / 130)) * 0.16; gy = Math.sin(h / 160) * 0.08; }
  else if (v.phase === "libra") { car = "feliz"; sube = Math.abs(Math.sin(h / 170)) * 0.14; }
  else if (v.phase === "gana") { car = h < 700 ? "duda" : "feliz"; sube = h > 700 ? Math.abs(Math.sin(h / 170)) * 0.12 : 0; }
  else if (v.phase === "mal") {
    if (h < FURIA.cuenta) { car = "helada"; } else if (h < FURIA.grita) { const k = (h - FURIA.cuenta) / (FURIA.grita - FURIA.cuenta); car = "furia"; enojo = k; tiembla = 0.02 + k * 0.05; lean = -0.1 * k; } else if (h < FURIA.grita + 1250) { car = "grito"; enojo = 1; tiembla = 0.09; lean = 0.26 * suave((h - FURIA.grita) / 90); } else { car = "llora"; llora = 1; enojo = 0.35 * clamp(1 - (h - FURIA.grita - 1250) / 900); puno = 1; cub = false; }
  }
  pone(car); cara1.material.map = gestos[gesto]; puno = Math.max(0, puno - dt * 3); abre += (boca - abre) * Math.min(1, dt * 14);
  const t = (x) => Math.sin(ms / 19 + x) * tiembla; g.root.position.set(TRONO.x + t(0), TRONO.y + sube + t(2), TRONO.z); g.root.scale.set(GRANDE * (1 + squash), GRANDE * (1 - squash + Math.sin(s * 1.9) * 0.006), GRANDE * (1 + squash)); g.root.rotation.set(0, 0, 0); g.anima(anim); g.update(dt); cara1.material.map = gestos[gesto];
  mira += (gy - mira) * Math.min(1, dt * 7); turn(g, "spine", X, lean * 0.6); turn(g, "head", X, lean * 0.5 + gx - abre * 0.1); turn(g, "head", Y, mira); if (llora) turn(g, "head", Z, Math.sin(ms / 130) * 0.13);
  // Los brazos al frente, con los puños en la mesa; en el berrinche, golpean uno y luego el otro.
  for (const k of [1, -1]) { const L = k > 0 ? "L" : "R", golpe = puno > 0 ? Math.max(0, Math.sin(ms / 120 + (k > 0 ? 0 : PI))) * puno : 0; g.bones[`upper${L}`].scale.setScalar(1.42); turn(g, `upper${L}`, Z, k * (0.62 + (car === "feliz" ? 0.25 : 0))); turn(g, `upper${L}`, Y, -k * 0.82); turn(g, `upper${L}`, X, -0.1 - golpe * 0.9 - (car === "feliz" ? 0.35 : 0)); }
  g.root.updateMatrixWorld(true); for (const [o, L, k] of [[mundo.tenedor, "L", 1], [mundo.cuchillo, "R", -1]]) { o.visible = cub && !ended && !(u !== null && u < E.reina); if (!o.visible) continue; g.bones[`hand${L}`].getWorldPosition(o.position); o.position.x += k * 0.12; o.position.y += 0.1; o.position.z += 0.95; o.rotation.set(0.08, 0, -k * 0.16 + Math.sin(s * 2 + k) * 0.02); }
  if (llora && vivo && !calm && ms > (reina.gota ?? 0)) { reina.gota = ms + 60; for (const k of [-1, 1]) mundo.dibujo("gota", tmp.set(k * 1.05, 5.35, -0.55), { de: 0.3, a: 0.42, vida: 0.9, giro: 0, v: V(k * (1.6 + Math.random() * 1.6), 3 + Math.random() * 2, 1.2), cae: 9 }); }
  return { furia: enojo, llueve: llora, susto: Math.max(enojo, llora * 0.7), mira };
}

// ---------- Los postres ----------
const arcoT = (a, b, k, alto) => tmp.lerpVectors(a, b, k).setY(mix(a.y, b.y, k) + Math.sin(k * PI) * alto).clone();
function postres(v, t, h, ms, dt) {
  for (const p of mundo.postres) p.visible = false; for (const c of mundo.campanas) c.visible = false; for (const c of mundo.calaveras) c.visible = false; mundo.dedo.visible = false; if (!v || ended || sacri.activo()) return;
  const n = v.mesa.length, yo = propio(), que = puedo(v), sobreD = toco?.d >= 0 && que ? toco.d : v.phase === "play" && !mia ? v.duda ?? -1 : -1, paso1 = ancho() ? 1.5 : 1.34, sePor = v.phase === "esconde" && v.hide === yo; let cal = 0;
  v.mesa.forEach((q, d) => {
    const p = mundo.postres[q.k], base = sitio(d, n, paso1); donde[d].copy(base); const s0 = n > 5 ? 0.98 : 1.1; p.rotation.set(0, 0, 0); p.scale.setScalar(s0); const vaA = v.va?.d === d && (v.phase === "come" || v.phase === "bien" || v.phase === "mal");
    if (q.c !== null && !(vaA && v.phase === "come" && h < TIRO.entra)) return; p.visible = true; p.position.copy(base); alza[d] += ((sobreD === d || (sePor && elegidos.includes(d)) ? 1 : 0) - alza[d]) * Math.min(1, dt * 16); const a = alza[d];
    if (v.phase === "sirve") { const k = clamp((h - 60 - d * 65) / 330); p.visible = k > 0; p.position.y += (1 - brota(k)) * 3.4; const c = mundo.campanas[d]; c.visible = k > 0; c.position.copy(p.position); c.rotation.set(0, 0, 0); c.scale.setScalar(s0); if (al(`s${v.m}.${d}`, h, 60 + d * 65 + 210)) { if (d % 2 === 0) audio.efecto("plato", d); mundo.humo(base.clone().setY(base.y + 0.1), 2, { size: 0.4, cerca: 0.4 }); } if (sePor) c.visible = false; return; }
    if (v.phase === "esconde") { const c = mundo.campanas[d]; if (v.hide !== yo || u !== null) { c.visible = true; c.position.copy(base); c.scale.setScalar(s0); c.rotation.set(0, 0, Math.sin(ms / 60 + d * 2) * 0.035 * (Math.sin(ms / 420 + d * 1.9) > 0.6 ? 1 : 0)); } }
    if (v.phase === "abre") { const k = (h - d * 40) / 480, c = mundo.campanas[d]; if (k < 1 && v.hide !== yo) { const z = clamp(k); c.visible = true; c.position.copy(base).add(tmp.set(z * 0.5 * Math.sign(base.x || 1), z * z * 6.5, z * 0.8)); c.rotation.set(0, 0, -Math.sign(base.x || 1) * z * 2.2); c.scale.setScalar(s0); } if (al(`a${v.m}.${d}`, h, d * 40)) { if (!d) audio.efecto("abre"); brillos(base.clone().setY(base.y + 0.5), 5, ["#ffffff", "#ffe89a"], { up: 2, spread: 1, size: 0.24, life: 0.5 }); } p.position.y += Math.sin(clamp(k) * PI) * 0.25; }
    if (vaA) { // de la mesa a sus manos, y de ahí a la boca
      const g = guys[v.va.i], mano = lugar(v.va.i).add(V(0, TALLA * 2.55 + 0.3, 0.25)); if (h < TIRO.agarra) { const k = suave(h / TIRO.agarra); p.position.copy(arcoT(base.clone().setY(base.y + a * 0.34), mano, k, 0.9)); p.scale.setScalar(s0 * (1 + 0.1 * k)); } else if (h < TIRO.avienta) { const k = (h - TIRO.agarra) / (TIRO.avienta - TIRO.agarra); p.position.copy(mano).setY(mano.y - Math.sin(k * PI) * 0.16); p.scale.setScalar(s0 * 1.1); p.rotation.x = -k * 0.3; } else { const k = clamp((h - TIRO.avienta) / (TIRO.entra - TIRO.avienta)), z = k * k * 0.35 + k * 0.65; p.position.copy(arcoT(mano, BOCA.clone().setY(BOCA.y - 0.45), z, 2.1)); p.scale.setScalar(s0 * mix(1.1, 1.45, z) * (k > 0.93 ? 1 - (k - 0.93) * 9 : 1)); p.rotation.set(-0.3 + Math.sin(z * 9) * 0.25, z * 5, Math.sin(z * 11) * 0.3); } if (g) g.carga = h < TIRO.avienta; return;
    }
    p.position.y += a * 0.36 + (a > 0.5 ? Math.sin(ms / 120) * 0.03 : 0); p.scale.setScalar(s0 * (1 + a * 0.2)); p.rotation.y = a * Math.sin(ms / 260) * 0.35;
    if (que === "tira" && !tactilYa(v)) p.position.y += Math.max(0, Math.sin(ms / 170 - d * 0.7)) * 0.07;
    const malo = v.malos.includes(d) || (sePor && elegidos.includes(d)); if (malo && cal < 3 && (v.hide === yo || v.phase === "mal" || v.phase === "libra") && v.phase !== "sirve" && !(v.phase === "libra" && h > 900)) { const c = mundo.calaveras[cal++]; c.visible = true; c.position.copy(p.position).add(tmp.set(0, 1.12 + Math.sin(ms / 240) * 0.05, 0.2)); }
    if (v.phase === "libra") { const k = clamp((h - 900) / 500); if (k > 0) { p.position.y += k * k * 6; p.rotation.z = k * 5; } }
  });
  if (v.sen && v.phase === "play") { const q = v.mesa[v.sen.d]; if (q?.c === null) { const o = mundo.dedo, e = t - v.sen.t; o.visible = true; o.position.copy(donde[v.sen.d]).add(tmp.set(0, 1.35 + Math.abs(Math.sin(ms / 190)) * 0.16, 0.3)); o.scale.setScalar(0.85 * brota(e / 260)); o.material.color.set(color(v.hide)); } }
}
const tactilYa = () => toco?.d >= 0;

// ---------- La gente en cada cuadro ----------
/** Por dónde va quien mandó a volar el grito: cohete · embarrado en la pantalla · pinball entre las orillas · el rayo de Zeus. Todos terminan cayendo en su pastelito. */
const SALE = FURIA.grita + 130, CAE = FURIA.cae - 620, cam = V(), frente = V();
function vuela(g, v, h, ms, p0, dt) {
  const modo = v.players[g.i].modo ?? 0, e = h - SALE, dura = CAE - SALE, k = clamp(e / dura), o = g.root.position; g.anima("panic"); g.cara("ouch", 0.3); g.sombra.visible = false; g.root.visible = true; g.root.rotation.set(0, g.giro, 0); const key = `v${v.n}.`;
  if (al(`${key}s`, e, 0)) { audio.efecto("vuela"); mundo.dibujo("pum", p0.clone().setY(p0.y + 0.9), { de: 1, a: 3.2, vida: 0.34 }); mundo.humo(p0.clone().setY(p0.y + 0.4), 9, { size: 1.1, spread: 2.2 }); if (g.i === propio()) navigator.vibrate?.([120, 50, 200]); }
  camera.getWorldDirection(frente); const mitad = Math.tan((camera.fov * PI) / 360), ratio = innerWidth / innerHeight;
  if (h >= CAE) { const z = clamp((h - CAE) / (FURIA.cae - CAE)); o.set(p0.x, p0.y + 0.2 + (1 - z * z) * 11, p0.z); g.root.rotation.set(PI * (1 - z), g.giro, 0); g.root.scale.setScalar(TALLA); return; }
  if (modo === 1) { // se embarra en la pantalla y se resbala
    const lejos = 1.25 / (0.62 * 2 * mitad * Math.min(ratio, 1)), fin = cam.copy(camera.position).addScaledVector(frente, lejos).clone(); fin.y -= 0.95 * TALLA * 1.6; const z = suave(e / 330); if (al(`${key}e`, e, 330)) { audio.efecto("embarra"); shake = 1.2; } o.lerpVectors(p0, fin, z); const q = clamp((e - 330) / 90), r = clamp((e - 800) / (dura - 800)); o.y -= r * r * 2 * lejos * mitad * 1.15; g.root.scale.set(TALLA * (1 + q * 0.5), TALLA * (1 + q * 0.28) * (1 + r * 0.35), TALLA * mix(1, 0.22, q)); g.root.rotation.set(-0.15, 0, mix(z * 6.28, 6.28 + 0.2, q)); return;
  }
  if (modo === 2) { // rebota en las orillas como pinball
    const w = Math.min(7.5, mitad * ratio * 22 - 0.75), ps = [[p0.x, p0.y + 0.4], [p0.x > 0 ? -w : w, 3.4], [p0.x > 0 ? w : -w, 6], [p0.x > 0 ? -w : w, 8.4], [0, 13]], q = k * 4, n = Math.min(3, Math.floor(q)), f = q - n; for (const j of [1, 2, 3]) if (al(`${key}r${j}`, q, j, 1)) { audio.efecto("rebota", j); shake = 0.7; mundo.dibujo("pum", V(ps[j][0], ps[j][1] + 0.5, 2.6), { de: 0.6, a: 2, vida: 0.26 }); } o.set(mix(ps[n][0], ps[n + 1][0], f), mix(ps[n][1], ps[n + 1][1], f), mix(p0.z, 2.2, clamp(k * 4))); g.root.rotation.set(0, 0, -e / 70); return;
  }
  if (modo === 3) { // Zeus: un rayo lo deja chamuscado y luego sale disparado
    if (al(`${key}z`, e, 60)) { audio.efecto("rayo"); mundo.relampago(1.4); shake = 1.3; mundo.dibujo("rayo", p0.clone().add(V(0, 3.9, 0.5)), { de: 3.6, a: 3.8, alto: 2, vida: 0.42, giro: 0, orden: 14 }); mundo.humo(p0.clone().setY(p0.y + 1), 9, { size: 1.3, spread: 1.5, color: "#4a4452" }); } const z = clamp((e - 620) / (dura - 620)); o.set(p0.x + (e < 620 ? Math.sin(ms / 11) * 0.09 : 0), p0.y + z * z * 15, p0.z); if (e < 620) { g.root.scale.set(TALLA * (1 + Math.sin(ms / 17) * 0.12), TALLA * (1 + Math.cos(ms / 15) * 0.1), TALLA); if (ms > (g.hum ?? 0)) { g.hum = ms + 70; mundo.humo(o.clone().setY(o.y + 1.5), 1, { size: 0.7, color: "#4a4452", up: 1.6 }); } } else g.root.rotation.y = e / 40; return;
  }
  const z = k * k * 0.3 + k * 0.7; o.set(p0.x + Math.sin(k * 12) * 1.5 * k, p0.y + 0.3 + z * 13, p0.z - k * 1.5); g.root.rotation.set(0.25 * Math.sin(k * 12), e / 45, 0); if (ms > (g.hum ?? 0)) { g.hum = ms + 34; mundo.humo(o.clone(), 1, { size: 0.9, up: -0.5, vida: 0.6, tipo: k < 0.35 ? "polvo" : "humo" }); } // cohete: en tirabuzón hasta el cielo
}
function gente(v, h, ms, dt) {
  const yo = v.muestra ? -1 : propio(), come = v.phase === "come", mal = v.phase === "mal", grita = mal && h > FURIA.grita && h < FURIA.grita + 1250; mundo.flecha.visible = mundo.luz.visible = false;
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo; if (!p) { g.root.visible = false; return; } if (!p.in && v.sac && !p.fue && (v.sac.a === i || v.sac.b === i)) return; vacia(g); const p0 = lugar(i), o = g.root.position, turno = v.turno === i && (v.phase === "play" || ((come || v.phase === "bien") && v.va?.i === i)); g.root.visible = !(u !== null && u < E.muestra); if (!g.root.visible) return;
    if (mal && v.cae === i && h < FURIA.cae) { if (h >= SALE) { if (h > CAE - 380) { g.pastel.visible = true; g.pastel.position.copy(p0); g.pastel.scale.setScalar(Math.max(0.01, brota((h - CAE + 380) / 260)) * 1.02); } vuela(g, v, h, ms, p0, dt); g.update(dt); return; } } else if (!p.in) { // en su pastelito
      const e = mal && v.cae === i ? h - FURIA.cae : 9e9; if (al(`h${v.n}.${i}`, e, 0)) { audio.efecto("plaf"); shake = 0.6; mundo.lanza("migaja", p0.clone().setY(p0.y + 0.9), 12, { spread: 3, up: 5, size: 0.3, colores: ["#fff3dc"] }); mundo.humo(p0.clone().setY(p0.y + 0.7), 6, { size: 0.9, spread: 1.4 }); }
      const q = e < 500 ? Math.sin(e / 42) * 0.16 * (1 - e / 500) : 0; g.hundido = 1; g.pastel.visible = true; g.pastel.position.copy(p0); g.pastel.scale.set(1.02 * (1 + q), 1.02 * (1 - q), 1.02 * (1 + q)); o.set(p0.x, p0.y + 0.16 + Math.sin(ms / 600 + i) * 0.02, p0.z); g.giro = corre(g.giro, 0, Math.min(1, dt * 9)); g.root.rotation.set(0, g.giro, Math.sin(ms / 800 + i * 2) * 0.05); const esconde = v.hide === i && ["esconde", "play"].includes(v.phase); g.anima(esconde ? "chin" : e < 1600 ? "panic" : "idle"); g.cara(esconde ? "cat" : e < 2600 ? "stars" : grita ? "ouch" : "open"); g.sombra.visible = false; g.update(dt);
      if (esconde && v.phase === "play" && v.sen && performance.now() % 1e9 && now() - v.sen.t < 1500) globo(`se${i}`, T("¡Ese mero!", "That one!"), o.clone().setY(o.y + TALLA * 2.5)); return;
    }
    const frenteA = turno ? 0.42 : 0; g.y += (frenteA - g.y) * Math.min(1, dt * 9); o.set(p0.x, p0.y, p0.z + g.y); let anim = "idle", car = "open", giro = 0, brinca = 0, atras = 0;
    if (v.phase === "play" && turno) { anim = own ? "stand" : "chin"; brinca = Math.max(0, Math.sin(ms / 200)) * 0.05; if (!paused()) { mundo.luz.visible = true; mundo.luz.position.set(o.x, p0.y + 0.03, o.z); mundo.luz.scale.setScalar(1 + Math.sin(ms / 150) * 0.08); mundo.luz.material.color.set(own && Math.sin(ms / 150) > 0 ? "#ffffff" : "#ffd23f"); mundo.flecha.visible = true; mundo.flecha.position.set(o.x, p0.y + TALLA * 3.15 + Math.abs(Math.sin(ms / 210)) * 0.2, o.z + 0.2); mundo.flecha.material.color.set("#ffd23f"); } }
    else if (come && v.va.i === i) { if (h < TIRO.agarra) { anim = "stand"; car = "cat"; } else if (h < TIRO.entra) { giro = PI * suave((h - TIRO.agarra) / 180); anim = "stand"; brinca = h > TIRO.avienta ? Math.sin(clamp((h - TIRO.avienta) / 300) * PI) * 0.35 : 0; } else { giro = PI * (1 - suave((h - TIRO.entra) / 300)); anim = "panic"; car = "ouch"; } }
    else if (v.phase === "bien" && v.va?.i === i) { anim = "cheer"; car = "happy"; brinca = Math.abs(Math.sin(h / 130)) * 0.25; } else if (v.phase === "libra" || (v.phase === "fiesta" && h > 500)) { anim = "cheer"; car = "happy"; brinca = Math.abs(Math.sin(h / 150 + i)) * 0.2; } else if (v.phase === "gana") { anim = "dance"; car = "happy"; }
    else if (mal) { if (h > FURIA.cuenta && h < FURIA.grita) { anim = "panic"; car = "ouch"; } if (grita) { anim = "panic"; car = "ouch"; atras = suave((h - FURIA.grita) / 120) * clamp((FURIA.grita + 1250 - h) / 250); } if (h > FURIA.grita + 1250) { anim = "idle"; car = v.cae === i ? "open" : "ouch"; brinca = Math.abs(Math.sin(ms / 120)) * 0.08; } } else if (come && h > TIRO.entra) { car = "open"; anim = i % 2 ? "chin" : "idle"; } else if (u !== null) { anim = i % 3 ? "idle" : "wave"; }
    g.giro = corre(g.giro, giro, Math.min(1, dt * 16)); o.y += brinca; o.z += atras * 0.5; g.root.rotation.set(atras * 0.34, g.giro, atras * Math.sin(ms / 31 + i) * 0.08); g.anima(anim); g.cara(car); g.update(dt); if (come && v.va.i === i && h < TIRO.entra) { const k = h < TIRO.avienta ? suave(h / 160) : 1 - suave((h - TIRO.avienta) / 160); for (const s of [1, -1]) turn(g, s > 0 ? "upperL" : "upperR", Z, s * 1.75 * k); }
    g.sombra.visible = true; g.sombra.position.set(o.x, p0.y + 0.02, o.z - atras * 0.5);
  });
}
/** Lo que pasa una sola vez en cada parte: se ve y se oye. */
function novedades(v, h, ms, t) {
  const key = `${v.muestra ? "m" : v.practica ? "p" : "j"}${v.n}.${v.m}.${v.phase}`, yo = v.muestra ? -1 : propio(), callado = Boolean(v.muestra);
  if (v.phase === "play" && !callado && al(key, h, 0, 900)) { const mio = yo >= 0 && v.turno === yo; audio.efecto(mio ? "turno" : "pasa"); if (mio) navigator.vibrate?.(30); }
  if (v.phase === "come") { if (al(`${key}a`, h, 0)) audio.efecto("agarra"); if (al(`${key}t`, h, TIRO.avienta)) audio.efecto("avienta"); if (al(`${key}e`, h, TIRO.entra)) { audio.efecto("traga"); shake = Math.max(shake, 0.45); mundo.lanza("migaja", BOCA.clone().add(V(0, -0.2, 0.7)), 9, { spread: 2.6, up: 3, size: 0.24, colores: MIGAS }); } for (let k = 1; k < 6; k++) if (al(`${key}m${k}`, h, TIRO.entra + k * 150)) audio.efecto("masca"); if (al(`${key}d`, h, TIRO.entra + 820)) audio.efecto("duda"); }
  if (v.phase === "bien" && al(key, h)) { audio.efecto("bien"); mundo.lanza("corazon", BOCA.clone().add(V(0, 0.4, 1)), 12, { spread: 3, up: 3.4, size: 0.5, cae: 2, vida: 1.1, colores: ["#ff6a8f", "#ffb0c4", "#ffffff"] }); pop(T("¡Delicioso!", "Delicious!"), BOCA.clone().add(V(0, -1.2, 1)), "seg yo"); }
  if (v.phase === "mal") {
    if (al(`${key}h`, h)) audio.efecto("helada"); for (const k of [0, 1, 2]) if (al(`${key}c${k}`, h, FURIA.cuenta + k * FURIA.paso)) { big(String(3 - k), 0.56, "cuenta"); audio.efecto("cuenta", k); shake = 0.35 + k * 0.25; }
    if (al(`${key}g`, h, FURIA.grita)) { audio.efecto("grito"); shake = 1.9; $("big").hidden = true; entra.destello("#ffd9b0", 0.55); navigator.vibrate?.(200); }
    const e = h - FURIA.grita; if (vivo && e > 0 && e < 1150 && ms > (novedades.onda ?? 0)) { novedades.onda = ms + (calm ? 260 : 95); shake = Math.max(shake, 1.25); const c = e < 400 ? "#ffffff" : "#ffd23f"; mundo.dibujo("onda", BOCA.clone().add(V(0, -0.15, 0.9)), { de: 0.7, a: 15, vida: 0.6, gira: 0.5, color: c, orden: 13, v: V(0, -2.2, 6), alpha: 1 }); for (let q = 0; q < 2; q++) mundo.dibujo("gota", BOCA.clone().add(V(0, 0, 0.9)), { de: 0.2, a: 0.34, vida: 0.6, v: V((Math.random() - 0.5) * 9, 1 + Math.random() * 3, 6), cae: 8 }); }
    if (al(`${key}l`, h, FURIA.grita + 1250)) audio.efecto("llora"); for (let k = 0; k < 6; k++) if (al(`${key}p${k}`, h, FURIA.grita + 1400 + k * 380)) { audio.efecto("golpe", 0.6); shake = Math.max(shake, 0.55); for (const p of mundo.postres) if (p.visible) p.position.y += 0.1; }
    if (al(`${key}q`, h, FURIA.grita + 260, 900)) big(v.cae === yo && yo >= 0 ? T("¡Ese era!", "That was the one!") : T("¡ESE NO!", "NOT THAT ONE!"), 1.3, "mal medio");
  }
  if (v.phase === "libra" && al(key, h, 0, 900)) { audio.efecto("libra"); big(T("¡Se salvaron!", "Everyone's safe!"), 1.6); }
  if (v.phase === "fiesta" && al(key, h, 0, 900)) { audio.efecto("fiesta"); big(v.meta > 1 ? T(`Fiesta ${v.f}`, `Party ${v.f}`) : T("¡A comer!", "Let's eat!"), 1.5); }
  if (v.phase === "gana") { if (al(key, h, 0, 900)) { audio.efecto("fin"); big(v.gano === yo ? T("¡Ganaste!", "You won!") : T(`¡${arroba(v.gano)} ganó!`, `${arroba(v.gano)} wins!`), 2.6); } for (let k = 0; k < 5; k++) if (al(`${key}b${k}`, h, 200 + k * 380)) { const o = guys[v.gano].root.position; brillos(o.clone().setY(o.y + 1.8), 22, CONFETI, { up: 5, spread: 2.6, size: 0.36, life: 1.3 }); } }
  if (v.phase === "esconde" && al(key, h, 0, 900)) audio.efecto("susurro");
}
/** Alguien se sacrifica: todos aparecen juntos y de frente; al acabar, cada quien sigue donde iba. */
let juntos = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (juntos) { juntos = null; corte(); for (const g of guys) vacia(g); view = null; } return; }
  const rivales = REGLAS.vivos(v).filter((i) => i !== s.a), nueva = juntos !== s.t0; if (nueva) { juntos = s.t0; corte(); view = null; mundo.limpia(); for (const g of guys) { vacia(g); g.root.visible = false; } } const fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length;
  rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i), f = Math.floor(n / fila), en = f ? rivales.length - fila : fila; if (sacri.ido(i)) return; g.root.visible = true; if (nueva) { g.root.position.set(n < 0 ? 0 : ((n % fila) - (en - 1) / 2) * 1.35, n < 0 ? -ESCALON : 0, n < 0 ? 4.9 : 3.1 - f * 1.05); g.giro = 0; g.root.rotation.set(0, 0, 0); } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.update(dt); } });
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V();
function toma(v, h) {
  const W = innerWidth, H = innerHeight, w = ancho(), n = guys.length, dosFilas = !w && n > 4, bajito = w && H < 480, base = w ? { x: 0, y: bajito ? 2.95 : 3.75, z: 0, w: bajito ? 11 : 13.5, h: bajito ? 7.7 : 10.1, tilt: 0.17, dist: 24, e: 4 } : dosFilas ? { x: 0, y: 3.05, z: 0, w: 6.95, h: 11.9, tilt: 0.2, dist: 24, e: 4 } : { x: 0, y: 4.1, z: 0, w: 6.9, h: 9.6, tilt: 0.19, dist: 24, e: 4 };
  if (ended) return { x: 0, y: w ? 2.75 : H < 700 ? 2.1 : 3, z: 1, w: n > 3 ? 7.4 : 6, h: w ? 7.6 : H < 700 ? 5.4 : 7.8, tilt: 0.14, dist: 20, e: 9 }; const f = v && sacri.foco(); if (f) return f.de === "a" ? { x: 0, y: 0.1, z: 4.9, w: 3.6, h: 3.4, tilt: 0.2, dist: 14, e: 7 } : f.de === "todos" ? { x: 0, y: 0.7, z: 3.4, w: REGLAS.vivos(v).length > 5 ? 6.4 : 5.2, h: 4.6, tilt: 0.3, dist: 16, e: 9 } : { x: 0, y: 2.4, z: 3, w: 5, h: 5.6, tilt: 0.16, dist: 16, e: 7 };
  if (!v || u !== null && u < E.muestra) return base; const s = W / H;
  if (v.phase === "come" && h > TIRO.avienta) { const k = suave((h - TIRO.avienta) / 1500) * (bajito ? 0.5 : 1); return { ...base, y: mix(base.y, base.y + 0.45, k), w: base.w * mix(1, 0.86, k), h: base.h * mix(1, 0.86, k), e: 3.5 }; }
  if (v.phase === "mal" && h < FURIA.grita) { const k = (h - 200) / (FURIA.grita - 200); return { x: 0, y: 5.25, z: -0.8, w: mix(5.4, 4.1, clamp(k)), h: mix(5.4, 4.4, clamp(k)), tilt: 0.03, dist: 20, e: 5 }; } if (v.phase === "mal" && h < FURIA.cae + 300) return { ...base, w: base.w * 1.06, h: base.h * 1.06, e: 11 }; if (v.phase === "mal") return { ...base, e: 3 };
  if (v.phase === "gana" && h > 250) { const p = lugar(v.gano); return { x: p.x * 0.8, y: p.y + 1.7, z: p.z, w: w ? 8 : 4.6, h: 5.4, tilt: 0.14, dist: 20, e: 2.8 }; } return base;
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra) return null; const libre = entra.libre, w = ancho(); if (u < E.reina) { const q = calm ? 0.6 : paso(u, 0, E.reina); return { x: CASTILLO.x, y: CASTILLO.y + mix(17, 24, q), z: CASTILLO.z, w: mix(w ? 92 : 47, w ? 78 : 40, q), h: mix(60, 50, q), tilt: mix(0.03, 0.1, q), yaw: calm ? 0 : mix(-0.3, 0.22, q), dist: 82, ...libre }; }
  const m = u - E.reina, q = calm ? 1 : suave(m / 1500); return { x: 0, y: mix(5.4, 5.15, q), z: -1, w: mix(5.2, w ? 15 : 8.2, q), h: mix(5.2, w ? 8.6 : 10.2, q), tilt: mix(-0.1, 0.02, q), yaw: calm ? 0 : mix(-0.3, 0.04, paso(u, E.reina, E.muestra)), dist: 20, ...libre };
}
function frameCamera(dt, v, h) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), esp = shown($("espera")), dicho = shown($("say")); raiz.setProperty("--sacri-top", `${wide ? 70 : Math.round((dicho?.bottom || 100) + 9)}px`);
  const free = { top: ended ? 20 : esp && !wide ? Math.min(H * 0.3, esp.bottom - 10) : wide ? 4 : H < 700 ? 14 : 52, bottom: pnl && !wide ? H - pnl.top + 26 : sacri.activo() ? Math.round(H * 0.16) : wide ? 20 : 30, left: 0, right: wide && pnl ? W - pnl.left : 0 };
  const goal = { yaw: 0, ...free, ...toma(v, h) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(2.2, shake * shake) * 0.12 * (view.w / 7), ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H); pintaGlobos();
}
const atrasFila = (i) => !ancho() && guys.length > 4 && i < Math.ceil(guys.length / 2);
const raiz = document.documentElement.style;
/** Los nombres a los pies de cada quien (o de su pastelito), sin encimarse. */
function etiquetas(v, W, H) {
  const cine = u !== null && u < E.muestra, puestos = [], [a0] = project(tmp.set(0, 0, 2.72)), [a1] = project(tmp2.set(guys.length > 4 && !ancho() ? 1.66 : ancho() ? 1.5 : Math.min(1.75, 6.5 / guys.length), 0, 2.72)), cabe = `${Math.round(Math.abs(a1 - a0) - 6)}px`; if (raiz.getPropertyValue("--an") !== cabe && !ended && !sacri.activo() && v?.phase !== "gana" && v?.phase !== "mal") raiz.setProperty("--an", cabe);
  tags.forEach((g, i) => {
    const w = guys[i], volando1 = v?.phase === "mal" && v.cae === i && u === null; g.hidden = cine || !w.root.visible; if (g.hidden) return; if (ended) { if (!w.podio) return void (g.hidden = true); const [x, y] = project(tmp.copy(w.podio).add(V(0, w.hundido ? -0.02 : 0.25, 0.72))), q = enPodio(g, x, y); if (q) puestos.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight }); return; }
    const p = sacri.activo() ? w.root.position : volando1 ? lugar(i) : tmp2.copy(w.root.position).setY(lugar(i).y), [x, y] = project(tmp.copy(p).add(V(0, 0, w.hundido ? 0.7 : 0.4))), a = g.offsetWidth; g.classList.toggle("out", Boolean(v && !v.players[i]?.in && !v.muestra)); g.classList.toggle("turno", Boolean(v && u === null && v.phase === "play" && v.turno === i)); if (x < -a || x > W + a || y > H + 30) { g.hidden = true; return; } puestos.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: Math.min(y + (atrasFila(i) ? 4 - g.offsetHeight : 2), H - g.offsetHeight - 4), w: a, h: g.offsetHeight });
  });
  puestos.forEach((q, k) => { for (let n = 0; n < 6; n++) { const o = puestos.slice(0, k).find((r) => Math.abs(r.x - q.x) < (r.w + q.w) / 2 + 3 && q.y < r.y + r.h + 2 && r.y < q.y + q.h + 2); if (!o) break; q.y = o.y + o.h + 3; } q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`); });
}

// ---------- Lo que se lee ----------
let musica = ""; const pista = (m) => { if (musica !== m) audio.ponte((musica = m)); };
const malosText = (v) => { const k = REGLAS.cuantos(v.level, v.mesa.length); return k === 1 ? T("Hay 1 postre malo", "1 dessert is bad") : T(`Hay ${k} postres malos`, `${k} desserts are bad`); };
function script(v, h, t) {
  const w = v ?? ensayo, r = $("reloj"), corre1 = w && !ended && !paused() && u === null && !w.practica && (w.phase === "play" || w.phase === "esconde") && !mia; r.hidden = !corre1; if (corre1) { const todo = w.until - Math.max(w.at, w.wait || 0), falta = w.until - Math.max(t, w.wait || 0); r.firstChild.style.transform = `scaleX(${clamp(falta / todo).toFixed(4)})`; r.classList.toggle("ya", falta < 2000); if (falta < 2100 && falta > 0 && puedo(v)) { const q = Math.ceil(falta / 500); if (al(`q${v.n}.${v.m}.${q}`, 0)) audio.efecto("tic"); } }
  tags.forEach((g, i) => { const e = g.querySelector(".gana"), n = v && v.meta > 1 ? v.players[i].gana : 0, s = n ? "★".repeat(n) : ""; if (e.textContent !== s) e.textContent = s; });
  const yo = propio(); if (!v || ended || ensayo) { if (ensayo) { pista("calma"); } return; } if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  if (v.phase === "intro") { const m = u - E.muestra; if (m < 0) { pista("calma"); return say(""); } pista("fiesta"); const [s, e] = guion(m); return s.phase === "mal" ? (e < FURIA.grita ? say(T("Ese era el malo…", "That was the bad one…"), "") : say(T("…y quedas fuera", "…and you're out"), T("Gana quien quede al último", "Last one left wins"))) : s.n === 1 ? say(T("Por turnos, aviéntale un postre", "Take turns tossing her a dessert"), T("Si le gusta, te salvaste", "If she likes it, you're safe")) : say(T("Pero uno es el malo", "But one of them is bad"), T("Y nadie sabe cuál", "And nobody knows which")); }
  if (v.phase === "fiesta") { pista("fiesta"); return say(v.meta > 1 ? T(`Gana quien junte ${fiestas(v.meta)}`, `First to ${fiestas(v.meta)} wins`) : T("Gana quien quede al último", "Last one left wins"), ""); }
  if (v.phase === "sirve" || v.phase === "abre") { pista("calma"); return say(T("¡La mesa está servida!", "Dessert is served!"), malosText(v)); }
  if (v.phase === "esconde") { pista("intriga"); const k = REGLAS.cuantos(v.level, v.mesa.length); return v.hide === yo && yo >= 0 ? say(k === 1 ? T("Escoge cuál será el malo", "Choose the bad one") : T(`Escoge los ${k} malos`, `Choose the ${k} bad ones`), k === 1 ? T("Solo tú lo vas a saber", "Only you will know") : T(`Solo tú lo vas a saber · ${elegidos.length}/${k}`, `Only you will know · ${elegidos.length}/${k}`)) : say(T(`${arroba(v.hide)} esconde el malo…`, `${arroba(v.hide)} is hiding the bad one…`), T("¡No le creas nada!", "Don't trust a word!")); }
  if (v.phase === "play") {
    pista("intriga"); const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("tic"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), ""); }
    if (v.turno === yo && yo >= 0) return say(T("¡Te toca! Escoge un postre", "Your turn! Pick a dessert"), toco?.d >= 0 ? T("Suelta para aventárselo", "Let go to throw it") : v.sen ? T(`${arroba(v.hide)} dice que ese… ¿le crees?`, `${arroba(v.hide)} says that one… trust them?`) : malosText(v)); if (v.hide === yo && yo >= 0) return say(T(`Le toca a ${arroba(v.turno)}`, `${arroba(v.turno)}'s turn`), T("Toca un postre para señalarlo. ¡Se vale mentir!", "Tap a dessert to point at it. Lying is allowed!")); return say(T(`Le toca a ${arroba(v.turno)}`, `${arroba(v.turno)}'s turn`), v.sen ? T(`${arroba(v.hide)} señala uno…`, `${arroba(v.hide)} points at one…`) : malosText(v));
  }
  if (v.phase === "come") { pista(h > TIRO.entra ? "nada" : "intriga"); return say(h < TIRO.entra ? (v.va.solo ? T("¡Se acabó el tiempo!", "Time's up!") : T(`¡Ahí va el de ${v.va.i === yo ? "ti" : arroba(v.va.i)}!`, "Here it goes!")).replace("el de ti", "el tuyo") : T("¿Le gustará?", "Will she like it?"), ""); }
  if (v.phase === "bien") { pista("calma"); return say(T("¡Le encantó!", "She loved it!"), ""); } if (v.phase === "libra") { pista("fiesta"); return say(T("¡Ya solo quedaba el malo!", "Only the bad one was left!"), T("Otra mesa", "New table")); }
  if (v.phase === "mal") { pista("nada"); if (h < FURIA.grita) return say(""); const q = v.players[v.cae].por; return say(v.cae === yo ? T("Quedaste fuera", "You're out") : T(`${arroba(v.cae)} quedó fuera`, `${arroba(v.cae)} is out`), h > FURIA.grita + 900 ? (q >= 0 ? T(`Lo escondió ${q === yo ? "tú, ¡qué maldad!" : arroba(q)}`, `Hidden by ${q === yo ? "you. Evil!" : arroba(q)}`).replace("Lo escondió tú", "Lo escondiste tú") : v.esconde && REGLAS.vivos(v).length > 1 ? (v.cae === yo ? T("Ahora tú escondes el malo", "Now you hide the bad one") : T("Ahora le toca esconder el malo", "Now they hide the bad one")) : "") : ""); }
  if (v.phase === "gana") { pista("fiesta"); return say(v.meta > 1 ? T(`Lleva ${fiestas(v.players[v.gano].gana)}`, `${fiestas(v.players[v.gano].gana)} won`) : T("¡Fue el último en pie!", "Last one standing!"), ""); }
}
/** Lo que se ve: lo de la sala, más lo que acabo de aventar si todavía no contesta. */
function conMio(v) { if (!mia || v.phase !== "play" || v.n !== mia.n) return v; if (now() - mia.t > 2500) { mia = null; return v; } return { ...v, phase: "come", at: mia.t, until: mia.t + REGLAS.COME, duda: null, mesa: v.mesa.map((q, d) => (d === mia.d ? { ...q, c: propio() } : q)), va: { i: propio(), d: mia.d, solo: false } }; }
function loop(ms) {
  const dt = Math.min(0.05, Math.max(0, (ms - last) / 1000)); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mom) return; cuadro(ms, dt);
}
function cuadro(ms, dt) {
  const t = now(); if (ensayo) practican(t); const v = playing() ? room.view : null; entrada(v, t); const m = u === null ? -1 : u - E.muestra; let x = v ? conMio(v) : ensayo, h = x ? t - x.at : 0; if (m >= 0) [x, h] = guion(m); else if (u !== null) x = { ...v, mesa: [], phase: "fiesta" };
  script(v && u === null ? conMio(v) : v, h, t); teclas(); const q = paused() ? 0 : dt; reune(room.pausedAt ? 0 : dt); const amb = reina(ended ? null : x, h, ms, room.pausedAt ? dt * 0.3 : dt);
  if (x && !ended && !sacri.activo()) { if (!paused()) novedades(x, h, ms, t); gente(x, h, ms, q); } else if (ended) guys.forEach((g, i) => { if (!g.podio) return; g.root.visible = true; g.pastel.visible = Boolean(g.hundido); g.pastel.position.copy(g.podio); g.root.position.copy(g.podio).setY(g.podio.y + (g.hundido ? 0.16 : Math.abs(Math.sin(ms / 240)) * 0.16)); g.root.scale.setScalar(g.hundido ? TALLA : TALLA * 1.15); g.root.rotation.set(0, 0, g.hundido ? Math.sin(ms / 700 + i) * 0.05 : 0); g.sombra.visible = false; g.update(dt); });
  postres(x, t, h, ms, dt); if (sacri.activo()) mundo.flecha.visible = mundo.luz.visible = false; frameCamera(dt, x, h); mundo.mueve(paused() && !sacri.activo() ? 0 : dt, ms, { ...amb, lejos: u !== null && u < E.reina }); mom.root.visible = !(u !== null && u < E.reina); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() { for (const g of guys) for (const o of cosas(g)) o.visible = true; for (const t of Object.values(gestos)) stage.renderer.initTexture(t); await stage.calienta(crew, [mom, ...guys], mundo.dibujos); mundo.limpia(); for (const g of guys) vacia(g); view = null; }

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, gana = Number(HASH.get("f")) || 0, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(",").slice(0, REGLAS.MAX), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = names.length === 1; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, fiestas: gana, esconde: HASH.get("esconde") !== "0", sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.para(R.view(s), own)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (!m.pausedAt && R.move(s, i, d, Math.round(hora()))) { while ((w0 = R.wakeAt(s)) !== null && s.until <= hora() && s.phase === "esconde") R.advance(s, Math.round(hora())); send(); } }; let w0; globalThis.__s = s;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => { if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (sacri.prueba(R, s, t) || any) send(); solos(s, t, entraJ); }, 16);
  estado({ ...m, status: "playing", view: copia(R.para(R.view(s), own)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(55); await Promise.race([Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), new Promise((f) => setTimeout(f, 4000))]).catch(() => {}); mundo = crearMundo(stage); progress(70);
    const g = c.crear({ color: COLORES[0], ropa: TRAJES.bigmom.ropa }); g.root.scale.setScalar(GRANDE); g.root.position.copy(TRONO); scene.add(g.root); await g.lista; g.root.traverse((o) => { if (o.name === "face" && o.material.map) cara1 ??= o; }); gestos = caras(cara1.material.map); mom = g; progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all(guys.map((q) => q.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(90); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, hora: () => now(), get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, get mom() { return mom; }, get u() { return u; }, get ensayo() { return ensayo; }, get donde() { return donde; }, get listo() { return vivo; }, set ritmo(k) { hora(); ritmo = k; } };
