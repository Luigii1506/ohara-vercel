// «La mirada de Hancock»: dibujo, control y sonido. Las reglas (las mismas de la sala) están en hancock-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&ya=1][&d=2][&lag=120][&a=@uno,@dos][&seed=7][&espera][&bucle=1]   en este aparato, sin guardar nada
// Todos ven a la cámara: izquierda y derecha son las de la pantalla. Todo se pinta según la hora de la sala: quien llega tarde o recarga lo ve igual.
import * as THREE from "three";
import * as R from "./hancock-reglas.js";
import * as audio from "./hancock-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { ALTO, crearMundo, TRONO } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };
const AMOR = ["#ff5d9a", "#ffb3d6", "#ffffff"], CONFETI = ["#ffb52a", "#ff5d9a", "#ffffff", "#8a4fd8", "#22a862"];
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, CHICA = 0.6, BOA = 0.82, FRENTE = 1.35, CABEZA = 0.46;
let mundo, crew, reina, gente = [], mio, shake = 0;
/** Dónde va cada quien en la fila de adelante. */
const HUECOS = { 1: [0], 2: [-1.05, 1.05], 3: [-1.52, 0, 1.52], 4: [-2.16, -0.72, 0.72, 2.16] };
const sombraG = new THREE.CircleGeometry(0.42, 28).rotateX(-PI / 2), sombraM = new THREE.MeshBasicMaterial({ color: "#1f0f24", transparent: true, opacity: 0.36, depthWrite: false });
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a1 = V(), a2 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
/** Una persona (o la verdadera Hancock): su muñeca, lo que voltea y con qué se le tapa. */
const actriz = (g, s) => { g.root.scale.setScalar(s); g.root.visible = false; scene.add(g.root); g.lista.then(() => (g.roca = mundo.petrea(g))); return g; };
const cosas = (color) => { const d = { yaw: 0, pit: 0, vy: 0, vp: 0, dura: null, nace: -9e9, velo: mundo.velo(), flecha: mundo.flecha(), sombra: new THREE.Mesh(sombraG, sombraM), cab: V(), en: null }; d.flecha.color(color); d.sombra.renderOrder = 2; d.sombra.visible = false; scene.add(d.sombra); return d; };
const quita = (d) => { for (const o of [d.guy?.root, d.boa?.root, d.velo, d.flecha, d.sombra, d.base]) o && scene.remove(o); };

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), tags = [], chips = [], ended = false, clave = "", quieto = false, mia = null, cuentaN = 9;
const now = () => real(), paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
const quien = (i) => (i === me() ? T("tú", "you") : room.seats[i].name), color = (i) => COLORES[room.seats[i].color] ?? COLORES[0], foto = (s) => (s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }));

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}·${s.avatar}`).join("|") + me(); if (seats.key === key) return; seats.key = key; gente.forEach(quita); $("tags").replaceChildren(); $("cuenta").replaceChildren(); tags = []; chips = [];
  gente = room.seats.map((s, i) => {
    const c = color(i), own = i === me(), d = Object.assign(cosas(c), { i, guy: actriz(crew.crear({ color: c, ropa: TRAJES.kuja.ropa }), CHICA), boa: actriz(crew.crear({ color: c, ropa: TRAJES.hancock.ropa }), BOA), base: mundo.pedestal() }); d.base.color(c);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const q = el("div", {}, foto(s), el("b", { textContent: "0" })); q.style.setProperty("--c", c); $("cuenta").append(q); chips.push(q); return d;
  });
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, k = 1) { const [x, y] = project(at), e = el("div", { className: `pop k${k}`, textContent: text }); e.style.setProperty("--x", `${clamp(x, 70, innerWidth - 70)}px`); e.style.setProperty("--y", `${y}px`); $("pops").append(e); setTimeout(() => e.remove(), 950); }
const estatuas = (n) => T(`${n} ${n === 1 ? "estatua" : "estatuas"}`, `${n} ${n === 1 ? "statue" : "statues"}`);

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com​/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Por turnos, uno es Hancock. Si volteas al mismo lado que ella, te haces de piedra. Gana quien haga más estatuas.", "Everyone takes a turn as Hancock. Look the same way she does and you turn to stone. Most statues wins.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [estatuas(p.score), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("pad").hidden = $("say").hidden = $("cuenta").hidden = $("big").hidden = true; said = ""; $("noche").classList.remove("on"); entra.destello("#ffd9ea", 0.8); view = null; podio = { orden: rank.map((p) => p.seat), de: performance.now() };
  audio.volumen(0.14); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => { brillos(a1.copy(TRONO).add(V(0, 1.9, 0.3)), 20, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }); mundo.amor(a1.copy(TRONO).add(V(0, 1.2, 0.8)), 7); }, k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
let podio = null;

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  $("pad").hidden = me() < 0 || MIRA || ended;
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { gente[i]?.guy.gesto("arriba", 0.5); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return; }
  $("espera").hidden = true; if (paused() !== quieto) { quieto = paused(); $("pausa").hidden = !quieto || ended; $("big").hidden = true; }
  const v = m.view, k = `${v.turno}.${v.tiro}.${v.phase}.${v.final}`; if (k !== clave) { clave = k; fase(v); }
  chips.forEach((c, i) => { const p = v.players[i], n = p.est - (v.phase === "gira" && v.h === i ? v.vs.cae.length : 0); if (v.phase !== "gira") c.lastChild.textContent = n; c.classList.toggle("boa", v.h === i); });
}
/** Lo que llevas, apuntado en TU teléfono: si recargas ya tapado, la sala no te lo dice (nadie lo ve), pero tú sí te acuerdas. */
const apunte = (v, p) => { const k = `${v.turno}·${v.tiro}·${v.final}·${TOKEN}`; try { if (p !== undefined) sessionStorage.setItem("ohara-hancock", JSON.stringify([k, p])); else { const [a, was] = JSON.parse(sessionStorage.getItem("ohara-hancock") ?? "[]"); return a === k ? was : null; } } catch { /* sin guardar */ } return null; };
function fase(v) {
  cuentaN = 9; if (v.phase === "abre") mia = v.players[me()]?.p ?? null; else if (v.phase === "tapa") mia ??= apunte(v); else if (v.phase !== "gira") mia = null; botones();
  audio.volumen({ intro: 0.34, turno: 0.24, abre: 0.3, tapa: 0.05, gira: 0.07, cierre: 0.2, desempate: 0.2 }[v.phase] ?? 0.16);
  if (v.phase === "over") { ended = true; setTimeout(podium, 250); }
}

// ---------- Las flechas ----------
const puedo = (v) => Boolean(v) && (v.phase === "abre" || v.phase === "tapa") && !paused() && !ended && now() < v.until && R.activo(v, me());
const botones = () => { for (const b of $("pad").children) b.classList.toggle("on", Number(b.dataset.p) === mia); };
function elige(p) { const v = playing() ? room.view : null; if (me() < 0 || MIRA || SOLO || ended || (v && !puedo(v)) || mia === p) return; mia = p; navigator.vibrate?.(12); audio.efecto("voltea", p); botones(); if (v) { apunte(v, p); sala.jugada({ p }); } }
let dedo = null;
addEventListener("pointerdown", (e) => { const b = e.target.closest?.("#pad button"); if (e.pointerType === "mouse" && e.button) return; if (b) { e.preventDefault(); audio.abrir(); return elige(Number(b.dataset.p)); } dedo = e.target.closest?.("#mute,#sonido,a,button,#panel,#load") ? null : { id: e.pointerId, x: e.clientX, y: e.clientY }; }, { passive: false });
addEventListener("pointermove", (e) => { if (dedo?.id !== e.pointerId) return; const x = e.clientX - dedo.x, y = e.clientY - dedo.y; if (Math.max(Math.abs(x), Math.abs(y)) < 34) return; dedo = { id: e.pointerId, x: e.clientX, y: e.clientY }; elige(Math.abs(x) > Math.abs(y) ? (x > 0 ? R.DERECHA : R.IZQUIERDA) : y > 0 ? R.ABAJO : R.ARRIBA); }); // también deslizando
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, () => (dedo = null));
const TECLAS = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
addEventListener("keydown", (e) => { if (!(e.code in TECLAS)) return; e.preventDefault(); if (!e.repeat) { audio.abrir(); elige(TECLAS[e.code]); } });
/** Lo que elegiste se vuelve a mandar cada segundo (por si se fue la señal) y, al acabarse el tiempo, avisa que ya es la última. */
setInterval(() => { const v = playing() ? room.view : null; if (v && me() >= 0 && !MIRA && !SOLO && mia !== null && puedo(v)) sala.jugada({ p: mia }); }, 1000);
setInterval(() => { const v = playing() ? room.view : null; if (v?.phase === "tapa" && me() >= 0 && !MIRA && !SOLO && !paused() && R.activo(v, me()) && now() >= v.until) sala.jugada({ p: mia, f: 1 }); }, 120);

// ---------- La entrada ----------
const entra = crearEntrada(), E = { reina: R.TOMAS.isla, muestra: R.TOMAS.isla + R.TOMAS.reina }; let u = null;
/** La mirada de muestra: la última de la fila voltea igual que Hancock. Es una «vista» inventada: se dibuja con lo mismo de la partida. */
const G = { abre: 300, tapa: 1950, gira: 2950 };
function ensayo(m, t) {
  const n = room.seats.length, phase = m < G.abre ? "posa" : m < G.tapa ? "abre" : m < G.gira ? "tapa" : "gira", de = m < 0 ? -9e9 : { posa: 0, ...G }[phase], tiene = [[3, 0], [2, 3], [0, 2], [3, 1]].slice(-n), va = (i) => { const [a, b] = tiene[i]; return phase === "abre" ? (m < G.abre + 250 + i * 130 ? null : m < G.abre + 1000 + i * 90 ? a : b === 1 ? 3 : a) : phase === "gira" ? b : null; };
  return { phase, at: t - (m - (de === -9e9 ? 0 : de)), until: t + 1, h: -1, turno: 0, tiro: 1, final: false, muestra: true, dama: phase === "abre" ? (m < G.abre + 500 ? null : m < G.abre + 1150 ? 2 : 0) : phase === "gira" ? 1 : null, players: tiene.map((_, i) => ({ juega: true, piedra: phase === "gira" && i === n - 1, p: va(i), est: 0 })), vs: phase === "gira" ? { lado: 1, cae: [n - 1], libra: tiene.map((_, i) => i).slice(0, -1), otra: false } : null };
}
function entrada(v, t) {
  u = entra.va(v, t, R.INTRO); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 350, a: E.reina - 100, chico: T("La mirada de", "The gaze of"), grande: "Hancock" }, fichas: [{ de: E.reina + 250, a: E.muestra - 100, chico: T("La más bella del mundo… y te hace de piedra", "The most beautiful in the world… and she turns you to stone"), grande: "Boa Hancock" }] });
  if (entra.pasa("isla", u, 250)) audio.efecto("isla"); if (entra.pasa("reina", u, E.reina)) entra.destello("#ffd0e4", 0.6); if (entra.pasa("beso", u, E.reina + 1500)) { audio.efecto("rayo"); mundo.amor(a1.copy(reina.d.cab).add(V(0, -0.3, 0.9)), 16, { spread: 3.4, up: 2.4 }); } if (entra.pasa("corte", u, E.muestra)) entra.destello("#ffe3ee", 0.6);
}

// ---------- Lo que pasa en cada parte ----------
let hechos = new Set(), parte = ""; const pasa = (key, t, at, tarde = 450) => { if (t < at || hechos.has(key)) return false; hechos.add(key); return t - at < tarde; };
/** Cuándo pega el rayo y cuándo empieza a subir la piedra (ms desde que se destapan). */
const RAYO = 380, PEGA = 720, SUBE = 900, HECHA = 1500, LADO = [[0, -0.62], [1.12, 0], [0, 0.56], [-1.12, 0]];
const dama = (v) => (v.h >= 0 ? gente[v.h] : reina.d), FLE = [0, -PI / 2, PI, PI / 2], HACIA = [[0, 1], [1, 0], [0, -1], [-1, 0]];
function momentos(v, t) {
  const k = `${v.turno}.${v.tiro}.${v.phase}.${v.final}.${Boolean(v.muestra)}`; if (k !== parte) { parte = k; hechos = new Set(); } const H = dama(v), soyH = v.h >= 0 && v.h === me();
  if (v.phase === "turno") {
    if (pasa("corte", t, 0)) entra.destello("#ffd0e4", 0.75);
    if (pasa("cae", t, 620)) { audio.efecto("turno"); shake = 0.7; mundo.amor(a1.copy(TRONO).add(V(0, 0.5, 0.6)), 14, { spread: 3.6 }); mundo.humo(a1.copy(TRONO).add(V(0, 0.1, 0.6)), 6, { size: 0.9, spread: 1.8 }); big(soyH ? T("¡Eres Hancock!", "You’re Hancock!") : T(`¡${room.seats[v.h].name} es Hancock!`, `${room.seats[v.h].name} is Hancock!`), 1.5); if (soyH) navigator.vibrate?.([40, 40, 90]); }
  }
  if (v.phase === "desempate") { if (pasa("corte", t, 0)) { entra.destello("#ffd0e4", 0.75); audio.efecto("gong"); big(T("¡Desempate!", "Tie-break!"), 1.8); } if (pasa("cae", t, 620)) { audio.efecto("turno"); shake = 0.7; mundo.amor(a1.copy(TRONO).add(V(0, 0.5, 0.6)), 16, { spread: 3.6 }); } }
  if (v.phase === "turno" || v.phase === "desempate") { const c = Math.ceil((v.until - v.at - t) / 480); if (c !== cuentaN && c <= 3 && c > 0) { big(String(c), 0.46); audio.efecto("cuenta"); } cuentaN = c; }
  if (v.phase === "abre" && pasa("ya", t, 0)) { audio.efecto("ya"); if (!v.muestra) big(T("¡Voltea!", "Look!"), 0.7); }
  if (v.phase === "tapa" && pasa("tapa", t, 0)) { audio.efecto("tapa"); audio.efecto("redoble", (v.muestra ? G.gira - G.tapa : v.until - v.at) / 1000); }
  if (v.phase === "gira") {
    const { cae, libra } = v.vs; if (pasa("gong", t, 0)) { audio.efecto("gong"); shake = 0.5; for (const d of [H, ...v.players.map((p, i) => (i !== v.h && p.juega && (cae.includes(i) || libra.includes(i)) ? gente[i] : null)).filter(Boolean)]) mundo.amor(d.cab, 5, { size: 0.34, spread: 3, vida: 0.6 }); }
    if (cae.length) {
      if (pasa("rayo", t, RAYO)) { audio.efecto("rayo"); mundo.dibujo("anillo", a1.copy(H.cab).add(V(0, -0.1, 0.9)), { de: 0.4, a: 5.4, vida: 0.5, giro: 0, orden: 11 }); }
      cae.forEach((i, n) => {
        const d = gente[i], at = a1.copy(d.cab).add(V(0, 0, 0.6)); if (t > RAYO && t < PEGA + n * 70 && !calm) { const k = (t - RAYO) / (PEGA + n * 70 - RAYO); a2.copy(H.cab).lerp(d.cab, k); a2.y += Math.sin(PI * k) * 0.45; a2.z += 0.7; mundo.dibujo("corazon", a2, { de: 0.5, a: 0.12, vida: 0.3, giro: 0, color: AMOR[Math.floor(t / 40) % 2], orden: 10 }); }
        if (pasa(`pega${i}`, t, PEGA + n * 70)) { audio.efecto("flecha"); shake = Math.max(shake, 0.55); mundo.dibujo("pum", at, { de: 0.4, a: 1.7, vida: 0.24, orden: 10 }); mundo.amor(at, 8); if (i === me() && !v.muestra) navigator.vibrate?.([60, 40, 160]); }
        if (pasa(`sube${i}`, t, SUBE + n * 70)) { audio.efecto("piedra"); pop(T("¡Piedra!", "Stone!"), a2.copy(d.cab).add(V(0, 0.55, 0)), 3); mundo.humo(V(d.guy.root.position.x, ALTO + 0.1, FRENTE + 0.3), 4, { size: 0.5, tipo: "polvo", spread: 1.9, up: 0.3, vida: 0.55 }); }
      });
      if (!v.muestra && pasa("suma", t, HECHA)) { if (v.h >= 0) { const c = chips[v.h]; c.lastChild.textContent = v.players[v.h].est; c.animate([{ transform: "scale(1.5)" }, { transform: "none" }], { duration: 420, easing: "ease-out" }); } if (v.vs.todos) { audio.efecto("todos"); big(T("¡Todos de piedra!", "All turned to stone!"), 0.75); brillos(a1.copy(TRONO).add(V(0, 1.7, 0.4)), 24, CONFETI, { up: 4.6, spread: 3, size: 0.38, life: 1.2 }); } }
    } else if (pasa("nada", t, RAYO + 80)) audio.efecto("nada");
    for (const i of v.vs.otra ? [] : libra) if (pasa(`salva${i}`, t, RAYO + 160 + i * 60)) { audio.efecto("salva"); pop(T("¡Libre!", "Safe!"), a2.copy(gente[i].cab).add(V(0, 0.55, 0)), 2); }
  }
  if (v.phase === "cierre" && pasa("fin", t, 80)) { const n = v.players[v.h].est; big(estatuas(n), 2, !n); audio.efecto(n ? "todos" : "nada"); if (n) for (let q = 0; q < 3; q++) setTimeout(() => mundo.amor(a1.copy(TRONO).add(V(0, 1.4, 0.7)), 9), q * 350); }
  if (v.phase === "fin" && pasa("fin", t, 0)) { const i = v.players.findIndex((p) => p.des === 99); if (i >= 0) { big(i === me() ? T("¡Quedaste tú!", "You’re the last one!") : T(`¡Quedó ${room.seats[i].name}!`, `${room.seats[i].name} is the last one!`), 2.1); audio.efecto("todos"); for (let q = 0; q < 4; q++) setTimeout(() => brillos(a1.copy(gente[i].cab).add(V(0, 0.5, 0.3)), 18, CONFETI, { up: 4.6, spread: 2.6, size: 0.36, life: 1.3 }), q * 300); } }
}

// ---------- La gente ----------
/** Voltea con resorte: llega rápido, se pasa tantito y se acomoda. */
function voltea(d, lado, dt, fuerza = 1) { const [y, p] = lado === null || lado === undefined ? [0, 0] : LADO[lado]; const n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n; for (let i = 0; i < n; i++) { d.vy += ((y - d.yaw) * 560 * fuerza - d.vy * 30) * h; d.vp += ((p - d.pit) * 560 * fuerza - d.vp * 30) * h; d.yaw += d.vy * h; d.pit += d.vp * h; } }
function cuello(g, d) { turn(g, "spine", Y, d.yaw * 0.34); turn(g, "spine", X, d.pit * 0.4); turn(g, "head", Y, d.yaw * 0.78); turn(g, "head", X, d.pit); }
/** Las manos de Hancock haciendo el corazón. */
const manos = (g, k) => { if (k <= 0) return; turn(g, "upperL", X, -1.15 * k); turn(g, "upperR", X, -1.15 * k); turn(g, "foreL", Y, -0.95 * k); turn(g, "foreR", Y, 0.95 * k); };
/** Se hace tanto para atrás viéndote «hacia abajo» que termina viendo al cielo. */
const altiva = (g, k) => { if (k <= 0) return; turn(g, "spine", X, -0.34 * k); turn(g, "head", X, -0.6 * k); turn(g, "upperR", X, -1.35 * k); turn(g, "upperL", Z, 0.7 * k); };
/** Pone a una en su lugar y la mueve. `o` = { lado, cara, anima, piedra (0–1, null = no), pose(g), tapa (0–1), flecha, brinco } */
function pinta(d, g, s, at, dt, ms, o) {
  if (ms < d.nace) { d.guy.root.visible = false; return; } const cuanto = clamp((ms - d.nace) / 320), nace = cuanto < 1 ? 1 - (1 - cuanto) ** 3 * (1 - Math.sin(cuanto * PI) * 0.6) : 1; g.root.visible = true; g.root.position.set(at.x, at.y + (o.brinco ?? 0), at.z); g.root.scale.setScalar(s * Math.max(0.05, nace));
  const roca = o.piedra !== null && o.piedra !== undefined; if (roca && d.dura !== g) { if (o.piedra >= 1 || dt === 0) { const [y, p] = o.lado == null ? [0, 0] : LADO[o.lado]; d.yaw = y; d.pit = p; } g.anima("stand"); g.cara("stars"); g.update(o.piedra >= 1 ? 0.4 : dt); cuello(g, d); d.dura = g; }
  if (!roca) { if (d.dura) { const rompe = d.dura === g && g.roca && ms - (d.en ?? 0) < 400; d.dura = null; if (rompe) { audio.efecto("rompe"); mundo.rompe(d.cab.clone().add(V(0, -0.35, 0.4))); } } voltea(d, o.lado, dt); g.anima(o.anima ?? "stand"); g.cara(o.cara ?? "open"); g.update(dt); if (!o.suelta) cuello(g, d); o.pose?.(g); }
  d.en = ms; if (g.roca) { const alto = at.y + 2.7 * s; g.roca.value = !roca ? -99 : o.piedra >= 1 ? 40 : at.y - 0.15 + (alto - at.y + 0.3) * o.piedra; }
  g.root.updateMatrixWorld(true); g.bones.head.getWorldPosition(d.cab); d.cab.y += CABEZA * s; d.cab.x = d.cab.x * 0.5 + at.x * 0.5;
  d.sombra.visible = true; d.sombra.position.set(at.x, at.y + 0.012, at.z); d.sombra.scale.setScalar((s / 0.56) * (1 - clamp((o.brinco ?? 0) * 0.4, 0, 0.6)));
  const k = o.tapa ?? 0; d.velo.visible = k > 0.01; if (d.velo.visible) { const late = 1 + Math.sin(ms / 75) * 0.035; d.velo.position.set(at.x, d.cab.y + 0.02, at.z + 0.5 * s); d.velo.scale.setScalar(s * 0.92 * k * late); d.velo.rotation.set(0, Math.sin(ms / 420 + at.x) * 0.16, Math.sin(ms / 300 + at.x * 2) * 0.05); }
  const f = o.flecha; d.flecha.visible = f !== null && f !== undefined; if (d.flecha.visible) { const [x, y] = HACIA[f], q = 0.04 * Math.sin(ms / 90), r = (y < 0 ? 1.06 : y ? 1.42 : 1.12) * s + q; d.flecha.position.set(at.x + x * r, d.cab.y + y * r, at.z + 0.95 * s); d.flecha.rotation.z = FLE[f]; d.flecha.scale.setScalar(s * 0.92); }
}
const esconde = (d) => { for (const o of [d.guy?.root, d.boa?.root, d.velo, d.flecha, d.sombra, d.base]) if (o) o.visible = false; };
/** Cuánta piedra lleva alguien a esta hora (null = nada). */
function piedra(v, t, i) { const k = v.phase === "gira" ? v.vs.cae.indexOf(i) : -1; if (k >= 0) { const q = (t - SUBE - k * 70) / (HECHA - SUBE); return q <= 0 ? null : Math.min(1, q); } return v.players[i].piedra ? 1 : null; }
const lugar = V();
function escena(dt, v, t, ms) {
  for (const d of gente) if (d.guy.root.visible || d.boa.root.visible || d.base.visible) esconde(d); esconde(reina.d); reina.root.visible = false; mio.visible = false;
  if (podio) return elPodio(dt, ms);
  const n = gente.length, fila = !v ? gente : gente.filter((d) => d.i !== v.h && (v.players[d.i].juega || !v.final)), fuera = v?.final ? gente.filter((d) => !v.players[d.i].juega) : [], xs = HUECOS[fila.length], ph = v?.phase, tapado = ph === "tapa" ? suave(t / 170) : ph === "gira" ? clamp(1 - t / 90) : 0, muestraF = ph === "abre" || ph === "gira";
  const propia = (i, p) => (i === me() && !SOLO && !v?.muestra && (ph === "abre" || !v) ? mia : p);
  if (v && (ph === "turno" || ph === "desempate") && nacen !== `${v.turno}${ph}`) { nacen = `${v.turno}${ph}`; if (t < 400) for (const d of gente) { d.nace = d.i === v.h ? -9e9 : ms + 1950 - t + d.i * 70; mundo.humo(a1.copy(d.cab), 3, { size: 0.8 }); if (d.dura && t < 400) { audio.efecto("rompe"); mundo.rompe(d.cab.clone().add(V(0, -0.3, 0.4)), 9); } d.dura = null; d.yaw = d.pit = d.vy = d.vp = 0; } reina.d.dura = null; }
  if (ph !== "turno" && ph !== "desempate") for (const d of gente) if (d.nace > ms) d.nace = ms - 320;
  // La de arriba
  const H = v && v.h >= 0 ? gente[v.h] : reina.d, hg = H === reina.d ? reina : H.boa, ladoH = !v ? null : v.h >= 0 ? (ph === "tapa" ? null : propia(v.h, v.players[v.h].p)) : v.muestra ? v.dama : ph === "gira" ? v.vs.lado : ph === "abre" ? finge(v, t) : null, baja = ph === "turno" || ph === "desempate" ? clamp((t - 260) / 360) : 1;
  const acierta = ph === "gira" && v.vs.cae.length, posa = ph === "posa" && u !== null ? suave((u - E.reina - 500) / 700) * (1 - suave((u - E.reina - 1500) / 300)) : 0, besa = ph === "posa" && u !== null && u > E.reina + 1450 ? 1 - suave((u - E.reina - 2700) / 400) : acierta ? suave((t - 220) / 160) * (1 - suave((t - 1300) / 300)) : 0, gano = ph === "cierre" && v.players[v.h].est > 0;
  if (baja > 0) pinta(H, hg, BOA, lugar.set(TRONO.x, TRONO.y, TRONO.z), dt, ms, { lado: ph === "gira" && t > 1450 ? null : ladoH, cara: ph === "gira" && t > RAYO ? (acierta ? "happy" : "ouch") : ph === "cierre" ? (gano ? "happy" : "cry") : besa > 0.3 ? "wink" : ph === "turno" ? "happy" : "open", anima: gano && t > 1500 ? "dance" : "stand", suelta: gano && t > 1500, tapa: tapado, flecha: muestraF && (ph !== "gira" || (t > 60 && t < 1450)) ? ladoH : null, brinco: (1 - baja) ** 2 * 4.5, pose: (g) => { altiva(g, Math.max(posa, gano ? suave((t - 250) / 350) * (1 - suave((t - 1350) / 200)) : 0)); manos(g, besa); } });
  // Los demás, en sus pedestales
  fila.forEach((d, k) => {
    const i = d.i, p = v?.players[i], own = i === me() && !v?.muestra && !SOLO, lado = !v ? (own ? mia : null) : ph === "tapa" && !p.piedra ? null : propia(i, p.p), cae = ph === "gira" && v.vs.cae.includes(i), libre = ph === "gira" && v.vs.libra.includes(i) && t > RAYO + 160, st = v ? piedra(v, t, i) : null, gana = ph === "fin" && p.des === 99, x = xs[k];
    d.base.visible = true; d.base.position.set(x, 0, FRENTE); const y = libre ? Math.abs(Math.sin((t - RAYO) / 150)) * 0.2 * clamp(1 - (t - 1150) / 250) : gana ? Math.abs(Math.sin(ms / 170)) * 0.2 : 0;
    pinta(d, d.guy, CHICA, lugar.set(x, ALTO, FRENTE), dt, ms, { lado: libre && t > 1450 ? null : lado, piedra: st, cara: cae && t > PEGA ? "stars" : libre || gana ? "happy" : !v ? (room.seats[i].here ? "happy" : "blink") : ph === "abre" ? "cat" : ph === "cierre" ? "ouch" : "open", anima: gana ? "cheer" : "stand", suelta: gana, tapa: p?.piedra && !cae ? 0 : tapado, flecha: muestraF && (ph === "gira" ? (cae || v.vs.libra.includes(i)) && t > 60 && t < 1450 : st === null) ? lado : null, brinco: y });
    if (own && !ended) { mio.visible = true; mio.position.set(x, 0.03, FRENTE); }
  });
  fuera.forEach((d, k) => pinta(d, d.guy, CHICA * 0.86, lugar.set(k % 2 ? 2.35 : -2.35, 0, -0.35), dt, ms, { lado: null, cara: "happy", anima: "cheer", suelta: true }));
  if (v?.h >= 0 && v.h === me() && !SOLO && !ended) { mio.visible = true; mio.position.set(TRONO.x, TRONO.y + 0.03, TRONO.z); }
}
let nacen = "";
/** En el desempate, la verdadera también engaña: voltea para todos lados (no dice nada: su mirada sale al azar al destaparse). */
const finge = (v, t) => { const k = Math.floor(t / 520); return k < 1 ? null : (k * 7 + v.tiro * 5 + v.turno) % 4; };
/** El podio: quien ganó, vestida de Hancock en su trono; los demás, sus estatuas. */
function elPodio(dt, ms) {
  const [w, ...rest] = podio.orden, d = gente[w], t = ms - podio.de, c = (t % 7000) / 1000, xs = HUECOS[rest.length], orden = rest.length === 3 ? [1, 0, 2] : rest.map((_, i) => i);
  pinta(d, d.boa, BOA, lugar.set(TRONO.x, TRONO.y, TRONO.z), dt, ms, { lado: null, cara: "happy", anima: c < 3 ? "stand" : "dance", suelta: c >= 3, pose: (g) => altiva(g, suave((c - 0.5) / 0.6) * (1 - suave((c - 2.5) / 0.4))) });
  rest.forEach((i, k) => { const q = gente[i], x = xs[orden[k]]; q.base.visible = true; q.base.position.set(x, 0, FRENTE); pinta(q, q.guy, CHICA, lugar.set(x, ALTO, FRENTE), dt, ms, { lado: [3, 1, 0][k], piedra: clamp((t - 500 - k * 200) / 700) || null }); });
}

// ---------- Cámara ----------
let view = null, last = performance.now(), plan = ""; const at = V();
function toma(v, t) {
  const n = v ? (v.final ? 2 : gente.length - (v.h >= 0 ? 1 : 0)) : gente.length, w = n > 3 ? 6.3 : v?.final ? 6 : 5.35, todo = { x: 0, y: 2.42, z: 0, w, h: 5.35, tilt: 0.1, yaw: 0, dist: 15, e: 6 };
  if (podio) return { ...todo, h: 5.2, e: 9 };
  if (v && u !== null) {
    if (u < E.reina) { const q = calm ? 0.6 : paso(u, 0, E.reina); return { x: 0, y: 4.6 - q * 0.9, z: -3.4 + q * 1.6, w: 17 - q * 7, h: 15 - q * 6, tilt: 0.34 - q * 0.22, yaw: 0.75 - q * 0.6, dist: 32 - q * 8, ...entra.libre, plan: "isla" }; }
    if (u < E.muestra) { const q = calm ? 0.5 : (u - E.reina) / R.TOMAS.reina; return { x: 0.12, y: 3.75, z: TRONO.z, w: 3.9 - q * 0.6, h: 3.7 - q * 0.6, tilt: 0.02 - q * 0.06, yaw: 0.34 - q * 0.4, dist: 10, ...entra.libre, plan: "reina" }; }
    return { ...todo, plan: "todo" };
  }
  if (v && (v.phase === "turno" || v.phase === "desempate") && t > 150 && t < 1850) return { ...todo, y: 3.65, z: TRONO.z, w: 3.7, h: 3.5, tilt: 0.04, dist: 11, e: 9 };
  if (v?.phase === "cierre") return { ...todo, y: 2.75, w: w * 0.86, h: 4.6, e: 4 };
  if (v?.phase === "tapa") return { ...todo, w: w * 0.965, h: 5.15, e: 3 };
  return todo;
}
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pad = shown($("pad")), pnl = shown($("panel")), top = shown($("top"));
  const free = wide ? { top: 14, bottom: 34, left: pnl ? 6 : Math.min(W * 0.31, 330) + 18, right: pnl ? W - pnl.left + 10 : pad ? W - pad.left + 8 : Math.min(W * 0.16, 160) } : { top: podio ? 18 : playing() ? 148 + (parseFloat(getComputedStyle($("top")).marginTop) - 10) : 262, bottom: pnl ? H - pnl.top + 26 : pad ? H - pad.top + 26 : 34, left: 2, right: 2 }; void top;
  const { e, plan: p, ...goal } = { ...free, ...toma(v, t) }; if (!view || (p ?? "") !== plan || p === "isla" || p === "reina") view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? 60 : e ?? 6) * dt); for (const [key, val] of Object.entries(goal)) view[key] = view[key] == null ? val : view[key] + (val - view[key]) * q; } plan = p ?? "";
  shake = Math.max(0, shake - dt * 2.8); const q = calm ? 0 : shake * shake * 0.12, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H);
}
/** Los nombres: en la orilla de su pedestal; el de Hancock, en su cojín. */
function etiquetas(v, W, H) {
  const wide = W >= H, piso = !$("pad").hidden && !ended && !wide ? $("pad").getBoundingClientRect().top - 4 : H - 4;
  tags.forEach((g, i) => {
    const d = gente[i], arriba = d.boa.root.visible, r = (arriba ? d.boa : d.guy).root; g.hidden = !r.visible || r.position.y > TRONO.y + 1; if (g.hidden) return; g.classList.toggle("out", Boolean(v && !podio && piedra(v, now() - v.at, i) !== null)); g.classList.toggle("boa", arriba);
    if (!arriba && d.base.visible) { const n = gente.filter((q) => q.base.visible).length, hueco = Math.round(Math.abs(project(a1.set(HUECOS[n].at(-1) - (HUECOS[n].at(-2) ?? -2), 0, r.position.z))[0] - project(a1.set(0, 0, r.position.z))[0])) - 5; if (Math.abs(hueco - (g.hueco ?? 0)) > 5) g.style.maxWidth = `${Math.min(190, Math.max(58, (g.hueco = hueco)))}px`; } else if (g.hueco) { g.hueco = 0; g.style.maxWidth = ""; }
    const [x, y] = project(arriba ? a1.set(0, TRONO.y - 0.16, TRONO.z + 1.05) : a1.set(r.position.x, d.base.visible ? 0.34 : 0.05, r.position.z + 0.74)), w = g.offsetWidth; if (podio) { const q = enPodio(g, x, y); if (q) g.style.setProperty("--at", `translate(${q[0]}px,${q[1]}px) translateX(-50%)`); return; }
    g.style.setProperty("--at", `translate(${clamp(x, w / 2 + 3, W - w / 2 - 3)}px,${Math.min(y, piso - g.offsetHeight)}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
function script(v, t) {
  const on = Boolean(v) && !ended, juego = on && v.phase !== "intro" && u === null; $("cuenta").hidden = !juego; $("noche").classList.toggle("on", on && v.phase === "tapa"); $("estudio").hidden = !(juego && (v.phase === "abre" || v.phase === "tapa")); $("tiros").hidden = !(juego && v.h >= 0 && ["abre", "tapa", "gira"].includes(v.phase)); if (!on) return;
  const own = v.players[me()], soyH = v.h >= 0 && v.h === me(), roca = own && !v.muestra && piedra(v, t, me()) !== null, yo = own && !SOLO && !v.muestra, H = v.h >= 0 ? room.seats[v.h].name : "Hancock"; $("pad").classList.toggle("boa", soyH); $("pad").classList.toggle("no", !puedo(playing())); $("pad").classList.toggle("fue", Boolean(v.final && own && !own.juega)); if (roca && v.phase !== "gira") tags[me()]?.classList.add("out");
  chips.forEach((c, i) => c.classList.toggle("roca", !v.muestra && v.h !== i && piedra(v, t, i) !== null));
  if (!$("estudio").hidden) $("estudio").firstChild.style.transform = `scaleX(${clamp((v.until - now()) / (v.until - v.at))})`;
  if (!$("tiros").hidden) { const usa = v.tiro - (v.phase === "gira" ? 0 : 1), k = `${usa}`; if ($("tiros").dataset.k !== k) { $("tiros").dataset.k = k; $("tiros").replaceChildren(...Array.from({ length: R.TIROS }, (_, i) => el("i", { className: i < R.TIROS - usa ? "" : "gasto" }))); } }
  if (room.pausedAt) return say(T("Pausa", "Paused"));
  if (v.muestra) return say(v.phase === "posa" ? T("Así se juega", "How to play") : v.phase === "abre" ? T("Todos voltean… ¡se vale engañar!", "Everyone looks… bluff all you want!") : v.phase === "tapa" ? T("Tapados, todavía puedes cambiar", "Covered, you can still switch") : t < PEGA ? T("¡Se destapan!", "Reveal!") : T("Si volteas igual que ella… ¡piedra!", "Look the same way she does… stone!"), v.phase === "posa" ? "" : T("Así se juega", "How to play"));
  if (v.phase === "turno") return say(soyH ? T("¡Hazlos de piedra!", "Turn them to stone!") : T(`${H} es Hancock`, `${H} is Hancock`), soyH ? T("Voltea al mismo lado que ellos", "Look the same way they do") : yo ? T("No voltees al mismo lado", "Don’t look the same way") : T(`Turno ${v.turno} de ${v.total}`, `Turn ${v.turno} of ${v.total}`));
  if (v.phase === "desempate") return say(T("Manda la verdadera Hancock", "The real Hancock takes over"), T("El último de pie gana", "Last one standing wins"));
  if (roca && yo && v.phase !== "gira") return say(T("Eres de piedra", "You’re stone"), v.final ? T("A ver quién queda…", "Let’s see who’s left…") : T("Regresas en el siguiente turno", "You’re back next turn"));
  const mudo = yo && R.activo(v, me()) && mia === null && v.until - now() < (v.until - v.at) * 0.55;
  if (v.phase === "abre") return say(mudo ? T("¡Elige una flecha!", "Pick an arrow!") : !yo || (v.final && !own.juega) ? T(`${H} contra todos`, `${H} vs everyone`) : soyH ? T("¿A dónde van a voltear?", "Where will they look?") : T(`Voltea distinto que ${H}`, `Look away from ${H}`), T("¡Se vale engañar!", "Bluffing allowed!"));
  if (v.phase === "tapa") return say(!yo || !own.juega ? T("¿Van a cambiar?", "Will they switch?") : mia === null ? T("¡Elige una flecha!", "Pick an arrow!") : T("¡Todavía puedes cambiar!", "You can still switch!"), T("Nadie ve nada", "Nobody can see"));
  if (v.phase === "gira") { const n = v.vs.cae.length, yoCae = v.vs.cae.includes(me()); return t < PEGA ? say(T("¡Se destapan!", "Reveal!")) : say(v.vs.otra ? T("¡Todos igual! Otra vez", "All the same! Again") : yo && yoCae ? T("¡Volteaste igual!", "You looked the same way!") : !n ? (soyH ? T("Nadie cayó…", "Nobody fell for it…") : T("¡Se salvaron todos!", "Everyone’s safe!")) : soyH ? T(`¡Hiciste ${estatuas(n)}!`, `You made ${estatuas(n)}!`) : T(`${H} hizo ${estatuas(n)}`, `${H} made ${estatuas(n)}`)); }
  if (v.phase === "cierre") return say(T(`${soyH ? "Hiciste" : `${H}:`} ${estatuas(v.players[v.h].est)}`, `${soyH ? "You made" : `${H}:`} ${estatuas(v.players[v.h].est)}`), v.turno < v.total ? T("Sigue otra Hancock", "Next Hancock coming up") : T("¡Fue el último turno!", "That was the last turn!"));
  if (v.phase === "fin") say(T("¡El último de pie!", "Last one standing!"));
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !gente.length) return; const real_ = playing() ? room.view : null, h = now(), dq = paused() && real_ ? 0 : dt;
  if (!podio) entrada(real_, h); const v = u !== null ? ensayo(u - E.muestra, h) : real_, t = v ? h - v.at : 0;
  if (!paused() || !real_) { escena(dq, v, t, ms); if (v && !podio && !(v.phase === "over")) momentos(v, t); } script(v, t); frameCamera(dt, v, t);
  mundo.mueve(dq, ms, { noche: v?.phase === "tapa" ? 1 : 0, gritos: podio ? 0.9 : v?.phase === "gira" && t > PEGA && v.vs.cae.length ? 0.85 : v?.phase === "tapa" ? 0.08 : v?.phase === "cierre" || v?.phase === "turno" ? 0.6 : 0.32, ojo: v ? Math.sin(ms / 1500) * 0.5 : 0 }); stage.pintar(dt);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);

/** En este aparato, sin internet: las mismas reglas y tres que juegan solos (engañan y a veces cambian ya tapados). */
function demo() {
  const own = HASH.has("ver") ? -1 : 0, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(","), m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Date.now() + 300 - (HASH.has("ya") ? R.INTRO : 0), { level }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: JSON.parse(JSON.stringify(R.view(s))), places: R.places(s) }; luego(() => estado(x)); }; globalThis.__s = s;
  const azar = (n) => Math.floor(Math.random() * n); let plan = [], de = "";
  sala = { jugada: (d) => luego(() => { if (R.move(s, own, d, Date.now())) send(); }), ahora: () => Date.now(), salir() {} };
  setInterval(() => {
    if (globalThis.__alto) return; const t = Date.now(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; }
    if (s.phase === "abre" || s.phase === "tapa") {
      const k = `${s.turno}.${s.tiro}.${s.phase}`, D = s.until - s.at; if (k !== de) { de = k; plan = s.players.map(() => (s.phase === "abre" ? Array.from({ length: 2 + azar(3) }, (_, q) => s.at + 200 + azar(300) + (q * D) / 4) : Math.random() < 0.5 ? [s.at + 100 + azar(Math.max(50, D - 250))] : [])); }
      s.players.forEach((_, i) => { if ((i === own && !SOLO) || !R.activo(s, i)) return; while (plan[i].length && plan[i][0] <= t) { plan[i].shift(); any = R.move(s, i, { p: azar(4) }, t) || any; } if (s.phase === "tapa" && t >= s.until) any = R.move(s, i, { p: s.players[i].p, f: 1 }, t) || any; });
    }
    if (any) send();
  }, 16);
  estado({ ...m, status: "playing", view: JSON.parse(JSON.stringify(R.view(s))) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); await document.fonts?.load('60px "Lilita One"').catch(() => {}); mundo = crearMundo(stage); c.listo(stage.renderer);
    reina = actriz(c.crear({ color: "#e0245e", ropa: TRAJES.hancock.ropa }), BOA); reina.d = cosas("#ff4f8f"); await reina.lista; progress(80);
    mio = new THREE.Mesh(new THREE.RingGeometry(0.84, 0.95, 56).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.95, depthWrite: false })); mio.renderOrder = 3; mio.visible = false; scene.add(mio);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.all(gente.flatMap((d) => [d.guy.lista, d.boa.lista])); await stage.calienta(crew, [reina, ...gente.flatMap((d) => [d.guy, d.boa])], mundo.dibujos); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__hancock = { get room() { return room; }, get gente() { return gente; }, get reina() { return reina; }, stage, elige, get mundo() { return mundo; }, get view() { return view; }, get mia() { return mia; } };
