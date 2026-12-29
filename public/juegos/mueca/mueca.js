// «La cara de Mr. 2»: dibujo, control y sonido. Las reglas (las mismas de la sala) están en mueca-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&ya=1][&d=2][&n=3][&lag=120][&a=@uno,@dos][&seed=7][&espera][&bucle=1][&mal=1]   en este aparato, sin guardar nada
// Las caras se jalan con uno o varios dedos (o el mouse). Lo tuyo se ve al instante; lo de los demás, conforme llega. Todo lo demás se pinta según la hora de
// la sala: quien llega tarde o recarga lo ve igual.
import * as THREE from "three";
import * as R from "./mueca-reglas.js";
import * as audio from "./mueca-audio.js";
import { crearBot, crearTravieso } from "./mueca-bot.js";
import { CABEZAS, crearCabeza } from "./hule.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { avisoMalo, estilo, malDePrueba, MANO, renglonMalo } from "../motor/maldad.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo, CURSOR } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const PI = Math.PI, N = R.PUNTOS.length, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, CERO = () => Array(N * 2).fill(0), espera = (ms) => new Promise((f) => setTimeout(f, ms));
const CONFETI = ["#ffb52a", "#ff5d9a", "#ffffff", "#8a4fd8", "#38b6e0"], ROJO = "#e23b32", CELESTE = "#59bdea", CUERPO = TRAJES.mr2.ropa.filter((id) => !CABEZAS.mr2.ropa.includes(id));
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage;
let mundo, crew, bon, copion, muestra, prob, gente = [], puntos = [], shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a1 = V(), a2 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
/** Un espejo con su cara de hule. */
function juego(esMuestra) { const c = crearCabeza(crew, ROJO), e = mundo.espejo(esMuestra), d = { e, c, x: 0, y: -9, s: 0, vis: false, brinca: 0, antes: CERO(), ult: Array(N).fill(-9e9), mano: null }; c.root.visible = false; scene.add(c.root); return d; }
const sprite = (map, orden) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false })); s.renderOrder = orden; s.visible = false; scene.add(s); return s; };
const guante = () => { const s = sprite(mundo.dibujos.mano, 24); s.center.set(0.23, 0.72); return s; };
const muneca = (color, ropa) => { const g = crew.crear({ color, ropa }); g.root.visible = false; scene.add(g.root); return g; };

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), tags = [], notas = [], guia, ended = false, clave = "", quieto = false, mia = CERO(), rondaMia = "", ultimo = 0, toco = false;
const now = () => real(), paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, yo = () => me() >= 0 && !MIRA;
/** Con maldad (la prende el dueño) te metes a la cara de otro: ver «La maldad». Sin ella nada de eso se usa. */
const maldad = () => Boolean(playing() ? room.view.maldad : room?.maldad); let visita = null, metes = [];
/** De quién es la cara que tienes en grande: la tuya, o la del que estás visitando. */
const cen = () => visita?.j ?? me();
const color = (i) => COLORES[room.seats[i].color] ?? COLORES[0], quien = (v) => (v.muestra ? "luffy" : R.quien(v)), dice = (id) => CABEZAS[id]?.es ?? "";

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}·${s.avatar}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const d of gente) { scene.remove(d.e, d.c.root, d.mano, d.guy.root); if (d.garra) scene.remove(d.garra); } $("tags").replaceChildren(); $("notas").replaceChildren(); tags = []; notas = []; for (const m of metes) m.remove(); metes = [];
  gente = room.seats.map((s, i) => {
    const c = color(i), own = i === me() && !MIRA, d = Object.assign(juego(false), { i, guy: muneca(c, TRAJES.bailarina.ropa) }); d.e.color(c); d.mano = guante(); d.lista = d.c.ponte(CABEZAS[puesto].ropa);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name), el("em")); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const n = el("div", { className: "nota", hidden: true }, el("b"), el("small")); $("notas").append(n); notas.push(n); return d;
  });
  guia = el("div", { className: "tag guia", textContent: T("Copia esta", "Copy this") }); $("tags").append(guia); plano.at = 0;
}
/** Todas las caras se vuelven la misma persona, una por una para que no se trabe. */
let puesto = "luffy", vez = 0;
async function visteTodas(id) { if (id === puesto || !CABEZAS[id]) return; puesto = id; const n = ++vez; await muestra.c.ponte(CABEZAS[id].ropa); for (const d of gente) { if (n !== vez) return; await d.c.ponte(CABEZAS[id].ropa); await espera(30); } }
/** Baja y sube a la tarjeta de video, antes de que haga falta, todo lo que trae cada persona que va a copiar. */
let preparando = Promise.resolve(); const hechas = new Set();
function prepara(ids) { preparando = preparando.then(async () => { for (const id of ids) { if (hechas.has(id)) continue; hechas.add(id); prob.root.position.set(0, -60, 0); await prob.ponte(CABEZAS[id].ropa).catch(() => {}); prob.root.visible = true; await espera(90); } prob.root.visible = false; }); return preparando; }

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
const enPuntos = (n) => T(`${n} ${n === 1 ? "punto" : "puntos"}`, `${n} ${n === 1 ? "point" : "points"}`);
const letrero = (n, movio) => (n >= 95 ? T("¡Igualita!", "Spitting image!") : n >= 85 ? T("¡Casi igual!", "So close!") : n >= 70 ? T("Se parece", "Not bad") : n >= 45 ? T("Más o menos…", "Kind of…") : n > 0 ? T("¿Quién es ese?", "Who is that?") : movio ? T("Nada que ver", "Not even close") : T("Ni la movió", "Didn’t even try"));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error, maldad()]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com​/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(yo() && !room.error ? [el("div", { className: "premio", textContent: T("Practica: jala tu cara para que quede como la de Mr. 2.", "Practice: stretch your face to match Mr. 2’s.") })] : []), ...(maldad() && !room.error ? [avisoMalo(T("Se vale meterse a la cara de otro y jalársela.", "You can sneak into someone else’s face and pull it."))] : [])); plano.at = 0;
}
let podio = null;
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [enPuntos(p.score), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...renglonMalo({ T, view: room.view, arroba: (i) => room.seats[i].name, hizo: (n, s) => T(`${s ? "jalaron" : "jaló"} ${n} ${n === 1 ? "cara ajena" : "caras ajenas"}`, `pulled ${n} other ${n === 1 ? "face" : "faces"}`) }), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("pad").hidden = $("say").hidden = $("reloj").hidden = $("big").hidden = true; notas.forEach((n) => (n.hidden = true)); said = ""; entra.destello("#ffd9ea", 0.8); view = null; podio = { orden: rank.map((p) => p.seat), de: performance.now() };
  audio.volumen(0.16); audio.apura(0); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => { brillos(a1.set(0, 3.4, GANA.z + 0.4), 20, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }); mundo.plumas(a1.set(0, 4.2, GANA.z + 0.8), 6); }, k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  $("pad").hidden = !yo() || ended;
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { gente[i]?.c.tiembla(1.6); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return; }
  if (!$("espera").hidden) { $("espera").hidden = true; mia = CERO(); dedos.clear(); prepara(m.view.quienes); } if (paused() !== quieto) { quieto = paused(); $("pausa").hidden = !quieto || ended; $("big").hidden = true; }
  const v = m.view, k = `${v.ronda}.${v.phase}.${v.final}`; if (k !== clave) { clave = k; fase(v); } if (v.maldad) cuadra();
}
/** Alguien jaló: solo llega lo suyo. */
const ligero = ({ m }) => { const p = m && playing() && room.view.players[m.i]; if (!p || room.view.phase !== "jala") return; const e = p.dentro; if (e && m.k >= 0 && e.k !== m.k) Object.assign(e, { k: m.k, x: p.d[m.k * 2], y: p.d[m.k * 2 + 1] }); p.d = m.d; if (m.de >= 0) { room.view.players[m.de].n = m.n; cuadra(); } };
function fase(v) {
  plano.at = 0; dedos.clear(); visita = tiron = null; pend.clear(); puse.fill(0); const r = `${v.ronda}.${v.final}`; if (v.phase === "copia" || v.phase === "jala") { if (rondaMia !== r) { rondaMia = r; toco = false; mia = v.phase === "jala" && yo() ? [...v.players[me()].d] : CERO(); } }
  if (v.phase === "copia" || v.phase === "jala" || v.phase === "nota") visteTodas(R.quien(v));
  audio.volumen({ intro: 0.34, copia: 0.24, jala: 0.34, nota: 0.05, desempate: 0.2 }[v.phase] ?? 0.16); audio.apura(0);
  if (v.phase === "over") { ended = true; setTimeout(podium, 250); }
}

// ---------- Los dedos ----------
const dedos = new Map(), practica = () => Boolean(room && !playing() && yo() && !room.error);
const puedo = () => { const v = playing() ? room.view : null; return !ended && yo() && !SOLO && (v ? v.phase === "jala" && !paused() && now() < v.until && v.players[me()].juega : practica()); };
const manda = (ya) => { const v = playing(), t = performance.now(); if (!v || (!ya && t - ultimo < 110)) return; ultimo = t; if (v.maldad) mandaCambios(); else sala.jugada({ d: mia }); };
/** El punto que se ve más cerca de donde tocaste. */
function cerca(x, y) { const d = gente[cen()], u = d.c.root.scale.x * (innerHeight / ALTO); let best = -1, far = 0.56; for (let k = 0; k < N; k++) { d.c.punto(k, a1); d.c.root.localToWorld(a1); const [px, py] = project(a1), q = Math.hypot(px - x, py - y) / u; if (q < far && ![...dedos.values()].some((f) => f.k === k)) { far = q; best = k; } } return best; }
addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" && e.button) return; if (e.target.closest?.("#soltar")) { e.preventDefault(); audio.abrir(); return suelta(); } if (e.target.closest?.("#mute,#sonido,a,button,#panel,#load") || !puedo() || !gente[me()]?.vis) return;
  if (playing() && maldad() && (travieso(e.clientX, e.clientY) || (visita && (visita.fin || dedos.size)))) return e.preventDefault();
  const j = cen(), suyo = j === me() ? mia : room.view.players[j].d, k = cerca(e.clientX, e.clientY); if (k < 0) return; e.preventDefault(); dedos.set(e.pointerId, { k, x: e.clientX, y: e.clientY, dx: suyo[k * 2], dy: suyo[k * 2 + 1], u: gente[j].c.root.scale.x * (innerHeight / ALTO), l: 0 }); if (!visita) toco = true; gente[j].c.agarra(k, true); audio.efecto("agarra"); navigator.vibrate?.(8);
}, { passive: false });
addEventListener("pointermove", (e) => {
  const f = dedos.get(e.pointerId); if (!f || !puedo()) return; let x = f.dx + ((e.clientX - f.x) / f.u) * 1000, y = f.dy - ((e.clientY - f.y) / f.u) * 1000; const l = Math.hypot(x, y); if (l > R.LARGO) { x *= R.LARGO / l; y *= R.LARGO / l; } x = Math.round(x); y = Math.round(y); if (visita) tiron = { ...tiron, k: f.k, x, y, x0: f.dx, y0: f.dy }; else { mia[f.k * 2] = x; mia[f.k * 2 + 1] = y; pend.add(f.k); }
  const m = Math.min(l, R.LARGO); if (Math.abs(m - f.l) > 46) { f.l = m; audio.efecto("jala", m / R.LARGO); } manda();
});
const alza = (e) => { const f = dedos.get(e.pointerId); if (!f) return; dedos.delete(e.pointerId); const d = gente[cen()]; if (!d) return; d.c.agarra(f.k, false); if (visita) return solto(d); const l = Math.hypot(mia[f.k * 2], mia[f.k * 2 + 1]) / R.LARGO; if (l < 0.05) { mia[f.k * 2] = mia[f.k * 2 + 1] = 0; pend.add(f.k); } if (l > 0.1) { d.c.tiembla(0.35 + l * 0.7); audio.efecto("suelta", l); } manda(true); };
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, alza);
/** Todo regresa a su lugar (el botón B del original). */
function suelta() { if (visita && puedo()) return sal(); if (!puedo() || !mia.some(Boolean)) return; if (maldad()) for (let k = 0; k < N; k++) if (mia[k * 2] || mia[k * 2 + 1]) pend.add(k); for (const f of dedos.values()) gente[me()].c.agarra(f.k, false); dedos.clear(); mia = CERO(); audio.efecto("limpia"); navigator.vibrate?.(20); manda(true); }
addEventListener("keydown", (e) => { if (["KeyB", "KeyR", "Backspace", "Escape"].includes(e.code) && !e.repeat) { audio.abrir(); suelta(); } });
/** Lo tuyo se vuelve a mandar cada segundo (por si se fue la señal) y, al acabarse el tiempo, avisa que esa ya es la última. */
setInterval(() => { if (!playing() || !puedo() || !toco) return; if (maldad()) falta(); manda(true); }, 1000);
setInterval(() => { const v = playing(); if (v && v.phase === "jala" && yo() && !SOLO && !paused() && v.players[me()].juega && now() >= v.until) { if (v.maldad) { falta(); mandaCambios(true); } else sala.jugada({ d: mia, f: 1 }); } }, 120);

// ---------- La maldad (solo si está prendida; las reglas, en mueca-reglas.js) ----------
// Aquí manda la cara que tiene la sala: solo se avisa lo que CAMBIÓ, numerado. `pend` = lo que falta mandar · `puse` = en qué aviso se mandó cada punto · `qn` = el último número.
// `visita` = en la cara de quién estoy: { j, at, ok: la sala ya lo sabe, fin: ya acabó y nomás estoy viendo cómo quedó } · `tiron` = lo que le estoy jalando, para verlo al instante.
const pend = new Set(), puse = Array(N).fill(0); let qn = 0, tiron = null, salio = -9e9, golpe = null;
const falta = () => { const n = room.view.players[me()].n; for (let k = 0; k < N; k++) if (puse[k] > n) pend.add(k); };
function mandaCambios(fin) {
  if (visita && !fin) { const t = tiron; if (!t || t.k === undefined || t.va) return; t.n = ++qn; if (visita.fin) t.va = true; return sala.jugada({ j: visita.j, c: [t.k, t.x, t.y], n: t.n, ...(visita.fin || t.suelta ? { s: 1 } : {}) }); }
  if (!pend.size) return fin && sala.jugada({ f: 1 }); const n = ++qn, c = []; for (const k of pend) { c.push(k, mia[k * 2], mia[k * 2 + 1]); puse[k] = n; } pend.clear(); sala.jugada({ j: me(), c, n, ...(fin ? { f: 1 } : {}) });
}
/** Mi cara según la sala, menos lo que acabo de mover y todavía no le llega. */
function cuadra() {
  const v = playing(); if (!v?.maldad || !yo() || SOLO || (v.phase !== "copia" && v.phase !== "jala")) return; const p = v.players[me()], e = p.dentro, suyo = e ? e.k : -1, tengo = visita ? [] : [...dedos.values()].map((f) => f.k); qn = Math.max(qn, p.n);
  for (let k = 0; k < N; k++) {
    if (k === suyo) { pend.delete(k); puse[k] = 0; for (const [id, f] of dedos) if (!visita && f.k === k) { dedos.delete(id); gente[me()].c.agarra(k, false); } } else if (pend.has(k) || puse[k] > p.n || tengo.includes(k)) continue;
    const ya = k === suyo && golpe?.de === e.t; mia[k * 2] = ya ? e.x : p.d[k * 2]; mia[k * 2 + 1] = ya ? e.y : p.d[k * 2 + 1];
  }
}
const deja = () => { for (const f of dedos.values()) gente[cen()].c.agarra(f.k, false); dedos.clear(); };
function mete(j) { manda(true); deja(); visita = { j, at: performance.now(), ok: false, fin: 0 }; tiron = null; plano.at = 0; sala.jugada({ e: j }); audio.efecto("mete"); gente[j].c.tiembla(0.8); navigator.vibrate?.(14); }
/** Regreso a mi cara. */
const vuelvo = () => { deja(); visita = tiron = null; plano.at = 0; };
function sal() { salio = performance.now(); if (!visita.fin) sala.jugada({ e: -1 }); audio.efecto("limpia"); vuelvo(); }
/** Solté lo que le jalé a otro: si sí se nota, cuenta y me salgo (tantito después, para ver cómo quedó). */
function solto(d) {
  const t = tiron; if (!t || t.k === undefined) return; if (Math.hypot(t.x - t.x0, t.y - t.y0) < R.MINIMO) { if (t.n) { t.suelta = true; mandaCambios(); } tiron = null; return; }
  visita.fin = salio = performance.now(); mandaCambios(); d.c.tiembla(1); audio.efecto("suelta", 1); audio.efecto("malo"); navigator.vibrate?.(24); avisa(T(`¡Le jalaste la cara a ${room.seats[visita.j].name}!`, `You pulled ${room.seats[visita.j].name}’s face!`), visita.j, true);
}
const enPantalla = (d) => { const u = innerHeight / ALTO; return [d.x * u + innerWidth / 2, innerHeight / 2 - (d.y - OJOS) * u, d.s * u]; };
/** Quién tiene la mano en la cara de `q`; también tantito después de soltarla (todavía se vale el manazo). */
const metiche = (q, tarde = R.TARDE) => q?.dentro ?? (q?.ult?.r === "jala" && now() - q.ult.at < tarde ? q.ult : null);
const yaLeDi = (q) => Boolean(golpe && performance.now() - golpe.at < 900 && (!q.dentro || golpe.de === q.dentro.t));
function zas() {
  const q = room.view.players[me()], e = metiche(q); if (!e || yaLeDi(q)) return; golpe = { at: performance.now(), de: q.dentro?.t }; sala.jugada({ z: 1 }); fuera(gente[me()], e.i); if (e.k >= 0) { pend.delete(e.k); puse[e.k] = 0; mia[e.k * 2] = e.x; mia[e.k * 2 + 1] = e.y; } avisa(T("¡Zas!", "Smack!"), me(), true); navigator.vibrate?.(30);
}
/** Sale volando la mano de quien se metió. */
function fuera(d, i) { const s = d.s, lado = d.garra && d.garra.position.x < d.x ? -1 : 1; if (d.garra) a1.copy(d.garra.position); else a1.set(d.x, d.y, 1); mundo.dibujo("pum", a1, { de: 0.3 * s, a: 0.95 * s, vida: 0.28, giro: 0, orden: 27 }); mundo.dibujo("mano", a1, { de: 0.66 * s, a: 0.5 * s, vida: 0.75, vx: lado * 5.5 * s, vy: 4.6 * s, grav: 11 * s, giro: lado * -11, orden: 28, color: color(i) }); mundo.estrellas(a1, 7, s * 0.6); d.c.tiembla(1.3); audio.efecto("manazo"); }
/** Con maldad, antes de agarrar una cara: ¿tocó la mano del metiche, su propio espejo (regresa) o el de otro (se mete)? */
function travieso(x, y) {
  const v = room.view, m = me(), p = v.players[m], en = (d, q) => { const [a, b, r] = enPantalla(d); return Math.hypot(a - x, b - y) < r * q; }, e = metiche(p, R.TARDE - 40);
  if (!visita && e && !yaLeDi(p)) { const g = gente[m].garra; if (g?.visible) { const k = g.scale.x, [a, b] = project(a1.copy(g.position).add(a2.set(k * 0.22, -k * 0.12, 0))); if (Math.hypot(a - x, b - y) < Math.max(46, (k * 0.62 * innerHeight) / ALTO)) { zas(); return true; } } }
  if (visita) { if (visita.fin || !en(gente[m], 1.15)) return false; zas(); sal(); return true; }
  const d = gente.find((o) => o.i !== m && o.vis && en(o, 1.12)); if (!d) return false; if (R.abierta(v, m, d.i, now())) mete(d.i); else { d.brinca = 1; audio.efecto("nel"); } return true;
}
/** En cada cuadro: si la sala ya me sacó, si no me dejó entrar o si ya vi cómo quedó. */
function visitas(ms) {
  const v = playing(); if (!v || v.phase !== "jala" || !yo() || SOLO || paused()) return; const en = R.metido(v, me());
  if (!visita) { if (en >= 0 && ms - salio > 1500) { deja(); visita = { j: en, at: ms, ok: true, fin: 0 }; tiron = null; plano.at = 0; } return; }
  if (visita.fin) { const u = v.players[visita.j].ult; if (u?.r === "manazo" && u.i === me() && now() - u.at < 900) tiron = null; if (ms - visita.fin > 520) vuelvo(); return; } if (en === visita.j) visita.ok = true; else if (visita.ok) { deja(); tiron = null; visita.fin = salio = ms; } else if (ms - visita.at > 900 || v.players[visita.j].dentro) { avisa(T("¡Ya hay alguien ahí!", "Someone’s already there!"), visita.j, true); vuelvo(); }
}
function avisa(texto, i, fuerte) {
  estilo(); const [x, y, r] = enPantalla(gente[i]), p = el("div", { className: `pop malo${fuerte ? " yo" : ""}`, textContent: texto }); if (!fuerte) Object.assign(p.style, { fontSize: `${clamp(r * 0.25, 13, 21)}px`, maxWidth: `${Math.max(96, r * 2.1)}px`, textWrap: "balance" }); if (fuerte) for (const o of document.querySelectorAll(".pop.yo")) o.remove(); $("pops").append(p); const w = p.offsetWidth / 2 + 14;
  p.style.setProperty("--x", `${clamp(x, w, Math.max(w, innerWidth - w))}px`); p.style.setProperty("--y", `${y - r * (fuerte ? 0.42 : 0.2)}px`); setTimeout(() => p.remove(), 1950);
}
/** Lo que le pasó a cada cara, en cuanto la sala lo dice. */
function maldades(v) {
  const t = now(), yoSoy = yo() && !SOLO ? me() : -1;
  v.players.forEach((q, i) => {
    const e = q.dentro, a = q.ult, d = gente[i]; if (e && pasa(`d${i}.${e.t}`, t, e.t, 1500) && e.i !== yoSoy) { d.c.tiembla(1); d.brinca = 1; if (i === yoSoy || MIRA) audio.efecto("mete"); if (i === yoSoy) navigator.vibrate?.([30, 40, 30]); } if (e?.k >= 0 && i === yoSoy && pasa(`k${e.t}.${e.k}`, 1, 0)) audio.efecto("agarra");
    if (!a || !pasa(`u${i}.${a.at}`, t, a.at, 1500)) return;
    if (a.r === "jala") { d.c.tiembla(1.2); if (i === yoSoy) { avisa(T(`¡${room.seats[a.i].name} te jaló la cara!`, `${room.seats[a.i].name} pulled your face!`), i, true); audio.efecto("malo"); } else if (a.i !== yoSoy) { avisa(T(`¡${room.seats[a.i].name} se la jaló!`, `${room.seats[a.i].name} pulled it!`), i); if (MIRA) audio.efecto("malo"); } }
    if (a.r === "manazo") { if (i === yoSoy) { if (!golpe || performance.now() - golpe.at > 1500) { fuera(d, a.i); avisa(T("¡Zas!", "Smack!"), i, true); } } else { fuera(d, a.i); avisa(a.i === yoSoy ? T("¡Te cacharon!", "Busted!") : T("¡Zas!", "Smack!"), i, a.i === yoSoy); if (a.i === yoSoy) navigator.vibrate?.(60); } }
  });
}
/** La mano de quien se metió, de su color: en lo que trae agarrado o rondando la cara. */
function garra(d, q, ms, si) {
  const e = si && metiche(q), on = Boolean(e) && d.vis && !(e.i === me() && yo() && !SOLO) && !(d.i === me() && yo() && !SOLO && yaLeDi(q)); if (!on) { if (d.garra) d.garra.visible = false; return; } const g = (d.garra ??= Object.assign(guante(), { renderOrder: 25 })), nueva = !g.visible; g.visible = true; g.material.color.set(color(e.i));
  if (e.k >= 0) d.c.punto(e.k, a1); else { const w = ms / 430; a1.set(Math.sin(w) * 0.55, 0.12 + Math.cos(w * 1.3) * 0.34, 0.8); } d.c.root.localToWorld(a1); if (nueva) g.position.copy(a1); else g.position.lerp(a1, e.k >= 0 ? 0.5 : 0.16); g.scale.setScalar(Math.max(0.66 * d.s, 0.46) * (1 + Math.sin(ms / 120) * (e.k >= 0 ? 0 : 0.05))); g.material.opacity = 1;
}
/** Qué caras están abiertas ahorita: un botoncito morado en su espejo. */
function letreros(v, on) {
  const m = me(), si = on && v?.maldad && !v.muestra && v.phase === "jala" && yo() && !SOLO && !visita && !podio && !paused() && now() < v.until;
  gente.forEach((d, i) => { let b = metes[i]; const q = si && i !== m && d.vis && v.players[i], ve = Boolean(q?.juega && !q.dentro); if (!b) { if (!ve) return; b = metes[i] = el("div", { className: "mete", innerHTML: MANO }); document.body.append(b); } if (b.hidden === ve) b.hidden = !ve; if (!ve) return; const [x, y, r] = enPantalla(d), f = Math.max(0, q.libre - now()) / R.CUIDA, no = !R.abierta(v, m, i, now()); b.style.setProperty("--at", `translate(${Math.min(x + r * 0.92, innerWidth - 20)}px,${y - r * 0.12}px) translate(-50%,-50%)`); b.classList.toggle("no", no); const s = Math.round(clamp(r * 0.8, 28, 46)); if (b.s !== s) b.style.setProperty("--s", `${(b.s = s)}px`); b.style.setProperty("--k", f.toFixed(2)); });
  $("pad").classList.toggle("sale", Boolean(visita)); if (v?.maldad) { const s = $("soltar").lastElementChild, x = visita ? T("Salir", "Leave") : T("Borrar", "Erase"); if (s.textContent !== x) s.textContent = x; }
}
/** Lo que se lee arriba cuando hay un metiche. null = lo de siempre. */
function chisme(v, t, va) {
  const q = v.players, yoSoy = yo() && !SOLO ? me() : -1, n = (i) => room.seats[i].name; if (visita) { const e = q[visita.j].dentro, f = Math.max(0, Math.ceil(((e?.i === yoSoy ? e.t : now()) + R.VISITA - now()) / 1000)); return visita.fin ? null : [T(`😈 Estás en la cara de ${n(visita.j)}`, `😈 You’re in ${n(visita.j)}’s face`), T(`Jálale de algún lado · ${f} s`, `Pull something · ${f}s`)]; }
  if (yoSoy >= 0) { const e = q[yoSoy].dentro; if (e && !yaLeDi(q[yoSoy])) return [T(`¡${n(e.i)} está en tu cara!`, `${n(e.i)} is in your face!`), T("¡Tócale la mano!", "Smack the hand!")]; return toco && q[yoSoy].juega && v.ronda === 1 && t > 3500 && t < 13000 ? [T("Que quede igual", "Make it match"), T("😈 O toca a otro y jálale la suya", "😈 Or tap a rival and pull theirs")] : null; }
  const j = q.findIndex((x) => x.dentro); return j < 0 ? null : [T(`😈 ${n(q[j].dentro.i)} está en la cara de ${n(j)}`, `😈 ${n(q[j].dentro.i)} is in ${n(j)}’s face`), va];
}

// ---------- La entrada ----------
const entra = crearEntrada(), E = { mr2: R.TOMAS.teatro, muestra: R.TOMAS.teatro + R.TOMAS.mr2 }; let u = null;
/** La jugada de muestra: una mueca de tres partes y todos la copian, unos mejor que otros. Es una «vista» inventada: se dibuja con lo mismo de la partida. */
const G = { jala: 1000, nota: 3750 }, MUECA = (() => { const d = CERO(); d[14] = 330; d[15] = 40; d[6] = -20; d[7] = 235; d[8] = -230; d[9] = -90; return d; })(), VAN = [7, 3, 4], ERROR = [[0.98, 0.02], [0.72, 0.2], [1.25, -0.12], [0.5, -0.3]], PONE = [97, 71, 84, 46];
function ensayo(m, t) {
  const phase = m < G.jala ? "copia" : m < G.nota ? "jala" : "nota", mio = yo() ? me() : 0, orden = gente.map((d) => (d.i - mio + gente.length) % gente.length);
  const hace = (i) => { const d = CERO(), q = orden[i], [largo, chueco] = ERROR[q % 4]; VAN.forEach((k, j) => { const de = 1150 + j * 800 + q * 130, s = paso(m, de, de + 560), a = MUECA[k * 2], b = MUECA[k * 2 + 1]; d[k * 2] = (a * largo - b * chueco) * s; d[k * 2 + 1] = (b * largo + a * chueco) * s; }); return d; };
  return { phase, at: t - (m - { copia: 0, ...G }[phase]), until: t + 1, ronda: 0, caras: 3, final: 0, muestra: true, t: MUECA, vs: phase === "nota" ? { notas: orden.map((q) => PONE[q % 4]), mejor: [mio] } : null, players: gente.map((d) => ({ juega: true, d: hace(d.i), pts: 0, notas: [] })) };
}
const CAMBIA = [900, 1950, 3000];
function entrada(v, t) {
  u = entra.va(v, t, R.INTRO); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 350, a: E.mr2 - 100, chico: T("La cara de", "Rubber face of"), grande: "Mr. 2" }, fichas: [{ de: E.mr2 + 250, a: E.muestra - 100, chico: T("Te toca… y se queda con tu cara", "One touch… and he’s got your face"), grande: "Mr. 2" }] });
  if (entra.pasa("teatro", u, 250)) audio.efecto("teatro"); if (entra.pasa("mr2", u, E.mr2)) { entra.destello("#ffd0e4", 0.6); audio.efecto("mr2"); } if (entra.pasa("corte", u, E.muestra)) entra.destello("#ffe3ee", 0.6);
  CAMBIA.forEach((de, k) => { if (entra.pasa(`cambia${k}`, u, E.mr2 + de)) { puf(); audio.efecto("puf"); } });
}
const puf = () => { mundo.puf(a1.set(BON.x, CARA, BON.z + 0.9), 0.62); mundo.plumas(a1.set(BON.x, CARA + 0.4, BON.z + 0.8), 9); };

// ---------- Lo que pasa en cada parte ----------
let eventos = new Set(), parte = ""; const pasa = (key, t, at, tarde = 450) => { if (t < at || eventos.has(key)) return false; eventos.add(key); return t - at < tarde; };
/** Cuándo se transforma y cuándo salen los espejos; la cuenta de la calificación (ms desde que empieza esa parte). */
const PUF = 1050, SALEN = 1950, JALAN = 2350, NT = { cuenta: 1500, dura: 2300, dice: 4050, suma: 5200 }, NM = { cuenta: 100, dura: 700, dice: 850, suma: 9e9 };
const cuando = (v, j, n) => (v.muestra ? 200 + j * 190 : JALAN + (j * 1350) / Math.max(1, n - 1)), tiempos = (v) => (v.muestra ? NM : NT);
const jalados = (t) => { const l = []; for (let k = 0; k < N; k++) if (t[k * 2] || t[k * 2 + 1]) l.push(k); return l; };
/** Cuánto dice el número a esta hora: suben todos juntos y cada uno se detiene en el suyo. */
const cifra = (v, t, n) => { const q = tiempos(v), k = clamp((t - q.cuenta) / q.dura); return k >= 1 && v.final ? n.toFixed(1) : Math.min(Math.floor(n), Math.round(100 * (1 - (1 - k) ** 1.7))); };
function momentos(v, t) {
  const k = `${v.ronda}.${v.phase}.${v.final}.${Boolean(v.muestra)}`; if (k !== parte) { parte = k; eventos = new Set(); }
  if (v.phase === "copia") {
    if (!v.muestra) { if (pasa("corte", t, 0)) { entra.destello("#ffd0e4", 0.6); audio.efecto("giro"); } if (pasa("puf", t, PUF)) { puf(); audio.efecto("puf"); } if (pasa("espejos", t, SALEN)) { entra.destello("#ffffff", 0.35); audio.efecto("giro"); } }
    const l = jalados(v.t); l.forEach((p, j) => { if (pasa(`j${p}`, t, cuando(v, j, l.length))) { audio.efecto("boing", j); muestra.c.punto(p, a1); muestra.c.root.localToWorld(a1); mundo.dibujo("pum", a1, { de: 0.2 * muestra.s, a: 0.75 * muestra.s, vida: 0.26, giro: 0 }); } });
  }
  if (v.phase === "jala" && !v.muestra) {
    if (pasa("ya", t, 0, 1200)) { big(T("¡Jala!", "Stretch!"), 0.9); audio.efecto("ya"); } const falta = Math.ceil((v.until - now()) / 1000);
    if (falta <= 5 && falta > 0 && pasa(`s${falta}`, 1, 0)) audio.efecto("tic", falta <= 3); if (falta <= 10) audio.apura(1); if (now() >= v.until && pasa("fin", 1, 0)) { audio.efecto("tiempo"); big(T("¡Tiempo!", "Time’s up!"), 1.2); audio.volumen(0.05); avisado = `${v.ronda}`; }
  }
  if (v.phase === "nota") {
    const q = tiempos(v), l = v.players.map((p, i) => i).filter((i) => v.players[i].juega), N100 = (i) => v.vs.notas[i];
    if (!v.muestra && avisado !== `${v.ronda}` && pasa("fin", t, 0)) { audio.efecto("tiempo"); big(T("¡Tiempo!", "Time’s up!"), 1.2); } if (pasa("redoble", t, q.cuenta)) audio.efecto("redoble", q.dura / 1000);
    for (const i of l) { const llega = q.cuenta + q.dura * (1 - (1 - N100(i) / 100) ** (1 / 1.7)); if (N100(i) && pasa(`n${i}`, t, llega)) { audio.efecto("cifra", Math.floor(N100(i) / 14)); gente[i].brinca = 1; notas[i].classList.add("cae"); } }
    if (pasa("mejor", t, q.dice)) { const top = Math.max(...l.map(N100)); audio.efecto(!top ? "nada" : top >= 95 ? "igualita" : "mejor"); for (const i of v.vs.mejor) { const d = gente[i]; for (let r = 0; r < 3; r++) setTimeout(() => { mundo.estrellas(a2.set(d.x, d.y, 1.4 * d.s), 9, d.s * 0.75); brillos(a2, 16, CONFETI, { up: 3.4 * d.s, spread: 2.4 * d.s, size: 0.32 * d.s, life: 1.2 }); }, r * 300); } }
  }
  if (v.phase === "desempate" && pasa("empate", t, 0, 1500)) { big(T("¡Empate!", "Tie!"), 1.7); audio.efecto("mr2"); }
}
let avisado = "";

// ---------- Los espejos ----------
const ALTO = 10, OJOS = 5.2, DIST = 26;
/** Dónde va cada espejo (centro y tamaño, en pixeles). `mesa` = la tuya en grande; `todos` = las de todos parejas alrededor de la muestra. */
function plano(v, ms) {
  const W = innerWidth, H = innerHeight, grande = cen(), llave = `${W}x${H}${v ? v.phase + v.ronda + Boolean(v.muestra) : room.status}${visita ? grande : ""}`; if (plano.llave === llave && ms - plano.at < 400) return plano.va; plano.llave = llave; plano.at = ms;
  const wide = W >= H, van = gente.filter((d) => !v || v.players[d.i].juega).map((d) => d.i), propia = yo() && van.includes(me()), mesa = propia && !(v?.phase === "nota" && !v.muestra), baja = (id) => { const e = $(id); return e.hidden ? 0 : e.getBoundingClientRect().bottom; };
  const safe = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sab")) || 0, piso = H - 12 - safe, techo = Math.max(baja("say"), baja("reloj"), baja("espera"), 62, v?.maldad && !wide && v.phase === "jala" ? $("say").getBoundingClientRect().top + 78 : 0) + 8, c = {}, va = { caras: c, mesa }, n = van.length;
  const chico = $("espera").hidden ? 1 : 0.92, tag = 27, nota = v?.phase === "nota", kd = nota ? 1.23 : 1, pie = nota ? 42 : tag;
  if (mesa) {
    const rivales = van.filter((i) => i !== me()).map((i) => (i === grande ? me() : i)), r = rivales.length; // de metiche, su cara en grande y la tuya en su lugar
    if (wide) {
      const m = Math.min(W * 0.25, piso - techo - tag - 10), D = Math.min(W * 0.4, H * 0.93), top = 64, dr = Math.min(W * 0.125, (piso - top) / Math.max(r, 2) - tag - 4); va.muestra = { x: 14 + m * 0.6, y: techo + 6 + (piso - techo - tag) / 2, d: m }; c[grande] = { x: (14 + m * 1.1 + W - dr - 20) / 2, y: H / 2, d: D }; rivales.forEach((i, j) => (c[i] = { x: W - 14 - dr / 2, y: top + ((piso - top) * (j + 0.5)) / r - tag / 2, d: dr }));
    } else {
      const alto = piso - techo, D = Math.min(W * 0.88, alto * 0.57), dr = Math.min(W * 0.235, 104), m = Math.min(W * 0.6, W - dr - 34, alto - D - tag - 8) * chico, sobra = Math.max(0, alto - D - m - tag - 8), alza = Math.min(sobra * 0.5, 44), fila = m + tag, rr = Math.min(dr, fila / Math.max(r, 2) - 24), x0 = (W - m - 16 - Math.max(rr, W * 0.2)) / 2;
      va.muestra = { x: r ? x0 + m / 2 : W / 2, y: techo + alza + m / 2, d: m }; c[grande] = { x: W / 2, y: piso - D / 2, d: D }; rivales.forEach((i, j) => (c[i] = { x: x0 + m + 16 + Math.max(rr, W * 0.2) / 2, y: techo + alza + (fila * (j + 0.5)) / r - 10, d: rr }));
    }
  } else if (wide && H < 520) {
    const m = Math.min(W * 0.24, piso - techo - tag - 10), x0 = 14 + m * 1.2, hueco = (W - x0 - 14) / n, d = Math.min(hueco * 0.9, (piso - 60 - pie) / kd); va.muestra = { x: 14 + m * 0.6, y: techo + 6 + (piso - techo - tag) / 2, d: m }; van.forEach((i, j) => (c[i] = { x: x0 + hueco * (j + 0.5), y: 60 + (piso - pie - 60 - d * (kd - 1)) / 2, d }));
  } else if (wide) {
    const m = Math.min(H * 0.43, W * 0.3), y = 14, d = Math.min((W / n) * 0.86, (piso - y - m - tag - pie - 16) / kd); va.muestra = { x: W / 2, y: y + m / 2, d: m }; van.forEach((i, j) => (c[i] = { x: (W * (j + 0.5)) / n, y: piso - pie - d * (kd - 0.5), d }));
  } else if ((piso - techo) / W > 1.42 || n < 4) {
    const col = n > 2 && (piso - techo) / W > 1.42 ? 2 : n, fil = Math.ceil(n / col), alto = piso - techo - 14, m = Math.min(W * 0.58, alto * (fil > 1 ? 0.27 : 0.42)), d = Math.min((W / col) * 0.86, ((alto - m - tag - 10) / fil - pie - 6) / kd), celda = d * kd + pie + 6, libre = Math.max(0, alto - m - tag - 10 - fil * celda), g = libre / (fil + 1), cima = techo + 14; va.muestra = { x: W / 2, y: cima + g * 0.5 + m / 2, d: m };
    van.forEach((i, j) => { const f = Math.floor(j / col), k = Math.min(col, n - f * col); c[i] = { x: (W * ((j % col) + 0.5)) / k, y: cima + g * (f + 1) + m + tag + 10 + f * celda + d / 2, d }; if (k < col) c[i].x = W / 2; });
  } else {
    const d = Math.min(W * 0.37, (piso - techo) * 0.35), y1 = techo + d / 2 + 4, y2 = piso - pie - d * (kd - 0.5), x = d / 2 + W * 0.02, m = Math.min(W * 0.5, 2 * (Math.hypot(W / 2 - x, (y2 - y1) / 2) - d / 2 - 5)); va.muestra = { x: W / 2, y: (y1 + y2) / 2, d: m }; van.forEach((i, j) => (c[i] = { x: j % 2 ? W - x : x, y: j < 2 ? y1 : y2, d }));
  }
  if (mesa) { const q = c[grande], b = clamp(q.d * 0.17, 52, 78), r = q.d / 2 + b * 0.36; $("pad").style.setProperty("--d", `${b}px`); $("pad").style.setProperty("--x", `${Math.max(b / 2 + 8, q.x - r * 0.78)}px`); $("pad").style.setProperty("--y", `${Math.min(piso - b / 2 - 4, q.y + r * 0.78)}px`); }
  return (plano.va = va);
}
/** Mueve un espejo a su lugar. `q` = { x, y, d } en pixeles o null (se va). */
function acomoda(d, q, dt, ya) {
  if (!q) { d.vis = d.e.visible = d.c.root.visible = false; if (d.mano) d.mano.visible = false; if (d.garra) d.garra.visible = false; return; } const u = innerHeight / ALTO, x = (q.x - innerWidth / 2) / u, y = OJOS - (q.y - innerHeight / 2) / u, s = q.d / 2 / u;
  if (!d.vis) { d.vis = true; d.x = x; d.y = calm || ya ? y : y - 2.4; d.s = calm || ya ? s : s * 0.35; } const k = calm ? 1 : 1 - Math.exp(-11 * dt); d.x += (x - d.x) * k; d.y += (y - d.y) * k; d.s += (s - d.s) * k; d.brinca = Math.max(0, d.brinca - dt * 3); const b = Math.sin(d.brinca * PI), h = (d.s / 0.95) * (1 + b * 0.07);
  d.e.visible = d.c.root.visible = true; d.e.position.set(d.x, d.y, -0.95 * d.s); d.e.scale.setScalar(d.s / 1.09); d.c.root.position.set(d.x, d.y + b * 0.06 * d.s, 0); d.c.root.scale.setScalar(h); const ry = Math.atan(d.x / DIST), rx = -Math.atan((d.y - OJOS) / DIST); d.c.root.rotation.set(-rx * -1, ry, 0); d.e.rotation.set(rx, ry, 0); d.c.root.updateMatrixWorld(true);
}
/** La mano de quien está jalando esa cara: sale en lo último que movió. */
function manita(d, meta, ms, si, ajeno = -1) {
  let k = -1, t = 0; for (let i = 0; i < N; i++) { if (i !== ajeno && Math.hypot(meta[i * 2] - d.antes[i * 2], meta[i * 2 + 1] - d.antes[i * 2 + 1]) > 4) d.ult[i] = ms; if (d.ult[i] > t) { t = d.ult[i]; k = i; } d.antes[i * 2] = meta[i * 2]; d.antes[i * 2 + 1] = meta[i * 2 + 1]; }
  const on = si && k >= 0 && ms - t < 520; d.mano.visible = on; if (!on) return; d.c.punto(k, a1); d.c.root.localToWorld(a1); d.mano.position.copy(a1); d.mano.scale.setScalar(Math.max(0.52 * d.s, 0.34)); d.mano.material.opacity = 1 - clamp((ms - t - 340) / 180);
}
let mueve2 = null, cambio = 0;
function espejos(dt, v, t, ms, on) {
  if (!on) { acomoda(muestra, null); for (const d of gente) acomoda(d, null); for (const p of puntos) p.visible = false; pista.visible = false; return; }
  const p = plano(v, ms), ya = entrando !== on; entrando = on; const nota = v?.phase === "nota", q = v && tiempos(v), fin = nota && t > q.dice;
  acomoda(muestra, p.muestra, dt); let meta; if (v) { const l = jalados(v.t); meta = CERO(); l.forEach((k, j) => { if (v.phase !== "copia" || t >= cuando(v, j, l.length)) { meta[k * 2] = v.t[k * 2]; meta[k * 2 + 1] = v.t[k * 2 + 1]; } }); } else { if (!mueve2 || ms > cambio) { cambio = ms + 6500; mueve2 = R.mueca({ rng: (Math.random() * 2 ** 32) >>> 0 }, 3); if (muestra.vis) muestra.c.tiembla(1); } meta = mueve2; } void ya;
  muestra.c.meta(meta); muestra.c.mueve(dt); muestra.c.cara("open" === "open" && fin ? "happy" : "open");
  for (const d of gente) {
    const i = d.i, r = p.caras[i], own = i === me() && yo() && !SOLO; acomoda(d, r, dt); if (!r) continue; const mio = own && !v?.muestra && (!v || v.phase === "jala"), lo = mio ? mia : v ? (visita?.j === i && tiron?.k >= 0 && !v.muestra ? jalado(v.players[i].d) : v.players[i].d) : CERO(), aqui = v || room.seats[i].here; d.e.luz(aqui ? 1 : 0.4); d.c.meta(lo); d.c.mueve(dt);
    const mejor = fin && v.vs.mejor.includes(i); d.c.cara(!aqui ? "blink" : fin ? (mejor ? "happy" : v.vs.notas[i] < 45 ? "ouch" : "open") : "open"); if (mejor && t < q.dice + 1700) d.brinca = Math.max(d.brinca, Math.abs(Math.sin((t - q.dice) / 190)) * 0.9); const suyo = v?.maldad ? v.players[i] : null; manita(d, lo, ms, v?.phase === "jala" && (!own || Boolean(v.muestra)), metiche(suyo)?.k); if (suyo || d.garra) garra(d, suyo, ms, v?.phase === "jala");
  }
  // De dónde se jala la tuya (y, en Fácil, de dónde está jalada la muestra)
  const d = gente[cen()], ve = Boolean(d?.vis && puedo() && !visita?.fin), facil = Boolean(v && !v.muestra && v.level === 1 && v.phase === "jala"), late = 1 + Math.sin(ms / 260) * 0.07 * (toco ? 0 : 1.6), van = facil ? jalados(v.t) : [];
  for (let k = 0; k < N; k++) { const o = puntos[k], f = [...dedos.values()].some((x) => x.k === k); o.visible = ve && (f || !dedos.size); if (o.visible) { d.c.punto(k, a1); d.c.root.localToWorld(a1); o.position.copy(a1); o.scale.setScalar(d.s * (f ? 0.2 : 0.115) * late); o.material.opacity = f ? 1 : toco ? 0.62 : 0.9; } const g = puntos[N + k]; g.visible = van.includes(k); if (g.visible) { muestra.c.punto(k, a1); muestra.c.root.localToWorld(a1); g.position.copy(a1); g.scale.setScalar(muestra.s * 0.17); } }
  // Si no ha tocado nada, una mano le enseña cómo
  const flojo = ve && !toco && !visita && !metiche(v?.players[me()]) && (v ? t > 1800 : true); pista.visible = flojo; if (flojo) { const c = (ms % 1900) / 1900, w = paso(c, 0.22, 0.62); d.c.punto(5, a1); a1.x += w * 0.27; a1.y -= w * 0.2; d.c.root.localToWorld(a1); pista.position.copy(a1); pista.scale.setScalar(d.s * 0.62 * (1.12 - 0.12 * paso(c, 0.1, 0.22))); pista.material.opacity = paso(c, 0, 0.12) * (1 - paso(c, 0.78, 0.95)); }
}
/** La cara de otro con lo que yo le estoy jalando (la sala todavía no lo sabe). */
const jalado = (d) => { const x = [...d]; x[tiron.k * 2] = tiron.x; x[tiron.k * 2 + 1] = tiron.y; return x; };
let entrando = false, pista;

// ---------- El teatro ----------
const BON = { x: 0, z: -2.5 }, GANA = { y: 1.15, z: -2.7 }; let CARA = 1.6;
/** Se toca la cara con la mano derecha: así copia (y así cambia). */
const toca = (g, k) => { if (k <= 0) return; turn(g, "upperR", X, -1.05 * k); turn(g, "upperR", Z, 0.25 * k); turn(g, "foreR", X, -1.5 * k); turn(g, "head", Z, 0.16 * k); turn(g, "spine", Z, 0.06 * k); };
let disfraz = "";
function teatro(dt, v, t, ms) {
  for (const g of [bon, copion]) g.root.visible = false; for (const d of gente) d.guy.root.visible = false; mundo.podio.visible = false;
  if (podio) return elPodio(dt, ms); const intro = u !== null && u < E.muestra, copia = v?.phase === "copia" && !v.muestra && t < SALEN, des = v?.phase === "desempate"; if (!intro && !copia && !des) return;
  let g = bon, k = 0, cara = "open", anima = "dance"; const m = intro ? u - E.mr2 : t;
  if (intro && m > -200) { const j = CAMBIA.findLastIndex((x) => m >= x), l = [...room.view.quienes.slice(0, 2), "luffy"], q = j < 0 ? 0 : m - CAMBIA[j], sig = CAMBIA[j + 1] ?? 9e9; if (j >= 0) { g = copion; pinta(l[j]); } k = Math.max(suave((m - sig + 420) / 260), j >= 0 ? 1 - suave((q - 60) / 260) : 0); cara = k > 0.4 ? "blink" : j < 0 ? "wink" : "happy"; anima = "stand"; }
  if (copia) { const hecho = t >= PUF; if (hecho) { g = copion; pinta(R.quien(v)); } k = hecho ? 1 - suave((t - PUF - 60) / 260) : suave((t - 350) / 420); cara = hecho ? "happy" : k > 0.5 ? "blink" : "wink"; anima = "stand"; }
  g.root.visible = true; g.root.position.set(BON.x, 0, BON.z); g.anima(anima); g.cara(cara); g.update(dt); toca(g, k); const giro = calm ? 0 : intro && m > 0 && m < 520 ? (1 - suave(m / 520)) * PI * 2 : copia && t < 420 ? (1 - suave(t / 420)) * PI * 2 : 0; g.root.rotation.y = giro;
}
function pinta(id) { if (disfraz === id || !CABEZAS[id]) return; disfraz = id; copion.viste({ ropa: [...CUERPO, ...CABEZAS[id].ropa] }); }
/** El podio: quien ganó en el pedestal; los demás, de bailarines con Mr. 2. */
const FILA = { 1: [0], 2: [-1.05, 1.05], 3: [-1.62, 0, 1.62] };
function elPodio(dt, ms) {
  const [w, ...rest] = podio.orden, t = ms - podio.de; mundo.podio.visible = true; const pon = (g, x, y, z, s, anima, cara) => { g.root.visible = true; g.root.position.set(x, y, z); g.root.scale.setScalar(s); g.root.rotation.y = 0; g.anima(anima); g.cara(cara); g.update(dt); };
  const c = (t % 5200) / 1000; pon(gente[w].guy, 0, GANA.y, GANA.z, 0.95, "dance", "happy"); gente[w].guy.root.rotation.y = calm || c > 0.9 ? 0 : suave(c / 0.9) * PI * 2;
  rest.forEach((i, k) => pon(gente[i].guy, FILA[rest.length][k], 0, -0.6, 0.6, "dance", k % 2 ? "cat" : "open")); pon(bon, innerWidth >= innerHeight ? -2.7 : -1.72, 0, -4.2, 1, "dance", "happy");
}

// ---------- Cámara ----------
let view = null, last = performance.now(), plan = ""; const at = V();
function toma(v, t) {
  const todo = { x: 0, y: 1.75, z: BON.z, w: 3.1, h: 3.2, tilt: 0.05, yaw: 0, dist: 12, e: 6 };
  if (podio) return { ...todo, y: 1.72, z: -2, w: 4.5, h: 4, tilt: 0.1, dist: 14, e: 9, plan: "podio" };
  if (u !== null && u < E.muestra) {
    if (u < E.mr2) { const q = calm ? 0.6 : paso(u, 0, E.mr2), ancha = innerWidth >= innerHeight; return { x: 0, y: ancha ? 7.8 : 7.2 - q * 2, z: -5, w: 21 - q * 7, h: ancha ? 23 - q * 3.6 : 21 - q * 8, tilt: 0.3 - q * 0.2, yaw: 0.85 - q * 0.75, dist: 40 - q * 12, ...entra.libre, ...(ancha ? { bottom: innerHeight * 0.24 } : {}), plan: "teatro" }; }
    const q = calm ? 0.5 : (u - E.mr2) / R.TOMAS.mr2; return { ...todo, w: 3.3 - q * 0.7, h: 3.5 - q * 0.8, y: 1.62 + q * 0.12, tilt: 0.06 - q * 0.08, yaw: 0.3 - q * 0.45, ...entra.libre, plan: "mr2" };
  }
  if (v?.phase === "copia") { const q = calm ? 0.5 : clamp(t / SALEN); return { ...todo, w: 3 - q * 0.5, h: 3 - q * 0.6, y: 1.7 + q * 0.1, yaw: 0.16 - q * 0.2, plan: "copia" }; }
  return { ...todo, w: 3.6, h: 3.8, plan: "mr2solo" };
}
const espejosYa = (v, t) => !podio && (!v || (u === null || v.muestra ? (v.phase === "copia" ? v.muestra || t >= SALEN : v.phase === "jala" || v.phase === "nota") : false));
function frameCamera(dt, v, t, on) {
  const W = innerWidth, H = innerHeight, wide = W >= H;
  if (on) { stage.encuadre({ at: at.set(0, OJOS, 0), width: 0.1, height: ALTO, tilt: 0, dist: DIST }, { top: 0, bottom: 0, left: 0, right: 0 }); view = null; plan = "espejos"; camera.updateMatrixWorld(); return; }
  const pnl = !$("panel").hidden && $("panel").getBoundingClientRect(), free = wide ? { top: 14, bottom: 30, left: pnl ? 6 : 20, right: pnl ? W - pnl.left + 10 : 20 } : { top: podio ? 22 : 84, bottom: pnl ? H - pnl.top + 30 : 40, left: 2, right: 2 };
  const { e, plan: p, ...goal } = { ...free, ...toma(v, t) }; if (!view || p !== plan) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? 60 : e ?? 6) * dt); for (const [key, val] of Object.entries(goal)) view[key] = p === "podio" || typeof view[key] !== "number" ? val : view[key] + (val - view[key]) * (p === "teatro" || p === "mr2" ? 1 : q); } plan = p;
  shake = Math.max(0, shake - dt * 2.8); at.set(view.x, view.y, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld();
}
/** Los nombres con sus puntos, debajo de cada espejo, y la calificación. */
function etiquetas(v, t, on) {
  const W = innerWidth, H = innerHeight, u10 = H / ALTO, donde = (d) => [d.x * u10 + W / 2, H / 2 - (d.y - OJOS) * u10, d.s * u10], pon = (g, x, y) => { const w = g.offsetWidth; g.style.setProperty("--at", `translate(${clamp(x, w / 2 + 4, W - w / 2 - 4)}px,${y}px) translateX(-50%)`); };
  guia.hidden = !on || !muestra.vis; if (!guia.hidden) { const [x, y, r] = donde(muestra); pon(guia, x, y + r * 0.98); const di = v?.phase === "nota" ? T("La de Mr. 2", "Mr. 2's face") : T("Copia esta", "Copy this"); if (guia.textContent !== di) guia.textContent = di; } const q = v?.phase === "nota" ? tiempos(v) : null, mesa = plano.va?.mesa;
  tags.forEach((g, i) => {
    const d = gente[i], n = notas[i]; if (podio) { const r = d.guy.root, gano = podio.orden[0] === i, p = project(gano ? a1.set(0, GANA.y + 2.3, GANA.z) : a1.set(r.position.x, 0.02, r.position.z + 0.4)), k = enPodio(g, p[0], p[1] - (gano ? g.offsetHeight + 4 : 0)); if (k) g.style.setProperty("--at", `translate(${k[0]}px,${k[1]}px) translateX(-50%)`); g.style.maxWidth = ""; g.classList.remove("chica"); n.hidden = true; g.lastChild.textContent = ""; return; }
    g.hidden = !on || !d.vis; if (g.hidden) { n.hidden = true; return; } const [x, y, r] = donde(d), propia = mesa && i === cen(), ancho = Math.round(clamp(r * 2.35, 74, 190)); if (g.ancho !== ancho && !propia) g.style.maxWidth = `${(g.ancho = ancho)}px`; else if (propia && v?.maldad && g.ancho) { g.ancho = 0; g.style.maxWidth = ""; } if (v?.maldad) g.classList.toggle("visita", visita?.j === i);
    const p = v && !v.muestra ? v.players[i] : null, suma = p && (q && !v.final && t < q.suma ? p.pts - v.vs.notas[i] : p.pts), txt = p && (v.ronda > 1 || (q && t > q.suma)) ? `${suma}` : "", s = Math.round(clamp(r * (propia ? 0.5 : 0.56), 24, 88)), baja = q && !propia ? s * 0.42 + Math.max(11, s * 0.36) + 3 : 0; if (g.lastChild.textContent !== txt) g.lastChild.textContent = txt; const chica = !propia && !q && ancho < 112; if (g.chica !== chica) g.classList.toggle("chica", (g.chica = chica)); // los puntos, sobre su espejo: junto a un nombre largo no caben
    if (propia) { const h = g.offsetHeight; g.style.setProperty("--at", `translate(${Math.min(W - g.offsetWidth / 2 - 10, x + r * 0.86)}px,${Math.min(H - h - 14, y + r * 0.86)}px) translateX(-50%)`); } else pon(g, x, y + r + 1 + baja);
    n.hidden = !q || t < q.cuenta || v.vs.notas[i] === null; if (n.hidden) return; if (n.s !== s) n.style.setProperty("--s", `${(n.s = s)}px`); const num = `${cifra(v, t, v.vs.notas[i])}`; if (n.firstChild.textContent !== num) n.firstChild.textContent = num;
    const fin = t > q.dice; if (n.classList.contains("fin") !== fin) { n.classList.toggle("fin", fin); n.lastChild.textContent = fin && (!propia || s > 60) && !v.muestra ? letrero(v.vs.notas[i], v.players[i].d.some(Boolean)) : ""; n.classList.toggle("alto", fin && v.vs.mejor.includes(i)); n.classList.remove("cae"); } n.style.setProperty("--at", `translate(${clamp(x, n.offsetWidth / 2 + 2, W - n.offsetWidth / 2 - 2)}px,${propia ? y + r * 0.98 - n.offsetHeight : y + r - s * 0.5}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const RATON = matchMedia("(hover: hover) and (pointer: fine)").matches;
function script(v, t) {
  const p = puedo(); $("pad").classList.toggle("no", !p); document.body.style.cursor = p && RATON ? CURSOR : ""; const on = Boolean(v) && !ended, reloj = on && v.phase === "jala" && !v.muestra; $("reloj").hidden = !reloj; if (!on) return;
  if (reloj) { const f = Math.max(0, v.until - now()), s = Math.ceil(f / 1000), k = (f / (v.until - v.at)).toFixed(3); if ($("reloj").dataset.k !== k) { $("reloj").dataset.k = k; $("reloj").style.setProperty("--k", k); $("reloj").firstChild.textContent = s; $("reloj").classList.toggle("ya", s <= 5); } }
  if (room.pausedAt) return say(T("Pausa", "Paused"));
  const own = yo() && !SOLO && !v.muestra && v.players[me()]?.juega, va = v.final ? T("Desempate", "Tiebreaker") : T(`Cara ${v.ronda} de ${v.caras}`, `Face ${v.ronda} of ${v.caras}`);
  if (v.muestra) return say(v.phase === "copia" ? T("Mr. 2 hace una mueca…", "Mr. 2 makes a face…") : v.phase === "jala" ? T("Jala tu cara para que quede igual", "Stretch your face to match") : T("¡Gana la más parecida!", "Closest match wins!"), T("Así se juega", "How to play"));
  if (v.phase === "copia") return say(t < PUF ? T("¿A quién va a copiar?", "Who will he copy?") : t < JALAN ? T(`¡Es ${dice(R.quien(v))}!`, `It’s ${dice(R.quien(v))}!`) : T("Fíjate bien en la mueca", "Take a good look"), va);
  if (v.phase === "jala") { const c = v.maldad && now() < v.until && chisme(v, t, va); if (c) return say(...c); }
  if (v.phase === "jala") return say(!own ? T("¿Quién la deja igual?", "Who’ll match it?") : !toco && t > 1800 ? (RATON ? T("¡Jala tu cara con el mouse!", "Drag your face!") : T("¡Jala tu cara con el dedo!", "Drag your face!")) : T("Que quede igual", "Make it match"), va);
  if (v.phase === "nota") { const l = v.vs.mejor, top = l.length ? v.vs.notas[l[0]] : 0; return say(t < NT.cuenta ? T("¡Tiempo!", "Time’s up!") : t < NT.dice ? T("¿Cuál se parece más?", "Which one is closest?") : !l.length ? T("Nadie le atinó…", "Nobody got it…") : l.length > 1 ? T(`¡Empate en ${top}!`, `Tied at ${top}!`) : l[0] === me() && yo() ? T("¡La tuya es la mejor!", "Yours is the best!") : T(`¡La mejor: ${room.seats[l[0]].name}!`, `Best one: ${room.seats[l[0]].name}!`), va); }
  if (v.phase === "desempate") { const l = v.players.map((x, i) => (x.juega ? room.seats[i].name : "")).filter(Boolean); say(own ? T("¡Empataste en primer lugar!", "You’re tied for first!") : T(`${l.join(" y ")} van empatados`, `${l.join(" and ")} are tied`), T("Una cara más: gana la más parecida", "One more face: closest wins")); }
}
let errores = 0;
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !gente.length) return; const real_ = playing() ? room.view : null, h = now(), dq = paused() && real_ ? 0 : dt;
  try {
    if (!podio) entrada(real_, h); const v = u !== null ? (u >= E.muestra ? ensayo(u - E.muestra, h) : real_) : real_, t = v ? h - v.at : 0, on = v?.phase === "over" ? false : espejosYa(v, t);
    const mal = real_?.maldad; if (mal) visitas(ms); teatro(dq, v, t, ms); frameCamera(dt, v, t, on); espejos(dq, v, t, ms, on); if (v && !podio && v.phase !== "over" && !paused()) momentos(v, t); if (mal && v === real_ && v.phase === "jala" && !paused()) maldades(v); script(v, t); etiquetas(v, t, on); if (mal) letreros(v, on);
    mundo.mueve(dq, ms, { velo: on ? 1 : 0, fiesta: podio ? 1 : v?.phase === "nota" && t > NT.cuenta ? 1 : 0.15 });
  } catch (e) { if (errores++ < 3) console.error(e); }
  stage.pintar(dt);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true }); addEventListener("resize", () => (plano.at = 0));
let arranca = () => {}; const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);

/** En este aparato, sin internet: las mismas reglas y tres que juegan solos. */
function demo() {
  const own = HASH.has("ver") ? -1 : 0, level = Number(HASH.get("d")) || 2, caras = Number(HASH.get("n")) || 3, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(","), m = { t: "s", me: own, status: "waiting", error: null, places: null, maldad: malDePrueba(), stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Date.now() + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, caras, maldad: m.maldad }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: JSON.parse(JSON.stringify(R.view(s))), places: R.places(s) }; luego(() => estado(x)); }; globalThis.__s = s;
  const mano = [0.86, 0.72, 0.5, 0.3], traviesos = m.maldad ? names.map((_, i) => crearTravieso(i, mano[i % 4], [0.5, 0.7, 0.35, 1][i % 4])) : [], va = names.map(() => 0), bots = names.map((_, i) => crearBot(mano[i % 4])), hizo = names.map(() => 0); sala = { jugada: (d) => { const x = JSON.parse(JSON.stringify(d)); luego(() => { if (R.move(s, own, x, Date.now())) { const l = R.ligero(s, own, x); if (l) luego(() => ligero(l)); else send(); } }); }, ahora: () => Date.now(), salir() {} };
  const nace = Date.now(); let anda = false; arranca = () => { if (anda) return; anda = true; R.resume(s, Date.now(), nace); send(); }; // empieza cuando ya cargó todo
  setInterval(() => {
    if (globalThis.__alto || !anda) return; const t = Date.now(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; }
    if (s.phase === "jala") s.players.forEach((p, i) => { if ((i === own && !SOLO) || !p.juega || p.f) return; if (t >= s.until) return void (any = R.move(s, i, { d: p.d, f: 1 }, t) || any); if (t - hizo[i] < 130) return; hizo[i] = t; if (s.maldad) { const x = traviesos[i](s, t); if (x?.c) x.n = ++va[i]; if (x && R.move(s, i, x, t)) { const l = R.ligero(s, i, x); if (l) { const y = JSON.parse(JSON.stringify(l)); luego(() => ligero(y)); } else any = true; } return; } const d = bots[i](t, s.t, s.at, s.until); if (d.join() !== p.d.join() && R.move(s, i, { d }, t)) { const l = JSON.parse(JSON.stringify(R.ligero(s, i, { d }))); luego(() => ligero(l)); } });
    if (any) send();
  }, 16);
  estado({ ...m, status: "playing", view: JSON.parse(JSON.stringify(R.view(s))) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(55); await document.fonts?.load('60px "Lilita One"').catch(() => {}); mundo = crearMundo(stage); crew = c; c.listo(stage.renderer);
    bon = muneca(CELESTE, TRAJES.mr2.ropa); copion = muneca(CELESTE, [...CUERPO, ...CABEZAS.luffy.ropa]); muestra = juego(true); prob = crearCabeza(crew, ROJO); prob.root.visible = false; scene.add(prob.root); pista = guante(); pista.renderOrder = 26;
    const punto = (c1, c2) => { const k = Object.assign(document.createElement("canvas"), { width: 96, height: 96 }), x = k.getContext("2d"); for (const [r, c] of [[44, "#1a0d24"], [36, c1], [17, c2]]) { x.fillStyle = c; x.beginPath(); x.arc(48, 48, r, 0, 7); x.fill(); } const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; return t; }, blanco = punto("#ffffff", "#ff5d9a"), oro = punto("#ffc93c", "#ffffff"); puntos = Array.from({ length: N * 2 }, (_, k) => sprite(k < N ? blanco : oro, 22)); mundo.dibujos.blanco = blanco; mundo.dibujos.oro = oro;
    crew = null; await Promise.all([bon.lista, copion.lista]); progress(70);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); await muestra.c.ponte(CABEZAS.luffy.ropa); if (DEMO) demo(); else estado(room); await Promise.all(gente.flatMap((d) => [d.guy.lista, d.lista])); progress(85);
    await stage.calienta(crew, [bon, copion, ...gente.map((d) => d.guy)], mundo.dibujos); if (!playing()) { mostro(); } requestAnimationFrame(loop); const ya = playing() ? prepara(room.view.quienes) : null; if (ya) await Promise.race([ya, espera(5000)]); progress(100); setTimeout(() => { arranca(); $("load").classList.add("bye"); tell("ready"); if (!playing()) prepara(R.QUIENES); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
/** En la sala, la muestra es Mr. 2 haciendo caras. */
function mostro() { muestra.c.ponte(CABEZAS.mr2.ropa); puesto = "luffy"; }
if (DEMO || location.hostname === "localhost") globalThis.__mueca = { get room() { return room; }, get gente() { return gente; }, get muestra() { return muestra; }, stage, get mundo() { return mundo; }, get mia() { return mia; }, get bon() { return bon; }, get visita() { return visita; }, enPantalla, plano, puedo, project };
