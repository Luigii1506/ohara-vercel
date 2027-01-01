// «El corte de Sanji»: dibujo, cámaras, el cuchillo y el sonido. Las reglas (las mismas de la sala) están en corte-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&yo=1][&a=@uno,@dos,…][&ya=1][&lag=120]   en este aparato, sin guardar nada, con compañeros que juegan solos
// TODO lo que se ve sale de la hora de la sala. Tu punta se mueve al instante; la de los demás se ve `DEMORA` ms atrás para que corra parejita, y al empezar la sierra
// cada una se acomoda en donde la sala dice que quedó: eso es lo que se corta.
import * as THREE from "three";
import * as R from "./corte-reglas.js";
import * as audio from "./corte-audio.js";
import { crearBots } from "./corte-bot.js";
import { modelo, PLATILLO } from "./carne.js";
import { AVATAR, cargar } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo, EQUIPO, LADO, MADERA, MESA, PARADO } from "./mundo.js";
const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
// En español siempre (dueño 2026-12-27), aunque el teléfono esté en inglés; solo cambia a quien ESCOGIÓ inglés en el menú de Ohara.
const EN = !OBS && /(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CONFETI = ["#ffc93c", "#ff5b4a", "#38b6c4", "#ffffff", "#7fb0ff"], PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, tramo = (t, a, b) => suave((t - a) / (b - a)), mix = (a, b, k) => a + (b - a) * k, sale = (x) => 1 - (1 - clamp(x)) ** 3;
/** Cae y rebota: 1 → 0. */
const rebota = (u) => { const x = clamp(u); return x < 0.55 ? 1 - (x / 0.55) ** 2 : 0.16 * (1 - ((x - 0.775) / 0.225) ** 2); };
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, renderer, brillos } = stage, X = V(1), Y = V(0, 1), otra = new THREE.PerspectiveCamera(40, 1, 0.5, 400);
let mundo, crew, sanji, cocina = [], shake = 0, k = 1; // k: 0 = teléfono parado … 1 = pantalla ancha
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a0 = V(), a1 = V(), a2 = V(), a3 = V();
/** Gira un hueso visto de frente (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
/** Apunta un hueso (el que sigue es `child`) hacia un punto del mundo; `f` = qué tanto. */
function apunta(g, bone, child, target, f = 1) { const b = g.bones[bone], c = g.bones[child]; if (!b || !c || f <= 0) return; b.updateWorldMatrix(true, true); a0.setFromMatrixPosition(b.matrixWorld); a1.setFromMatrixPosition(c.matrixWorld).sub(a0).normalize(); a2.copy(target).sub(a0).normalize().lerp(a1, 1 - f).normalize(); spin.setFromUnitVectors(a1, a2); b.parent.getWorldQuaternion(q0); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); b.updateMatrixWorld(true); }

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], ended = false, seenPhase = "", quieto = false;
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, juego = () => me() >= 0 && !MIRA && !HASH.has("solo");
/** Quién va en cada puesto (0 rojo cerca · 1 rojo lejos · 2 azul cerca · 3 azul lejos); -1 = un ayudante. */
const puestos = () => (playing() ? room.view.p : R.reparte(room.seats.length, room.seats.map((s) => s.color))), mipuesto = () => (juego() ? puestos().indexOf(me()) : -1);
const AYUDA = ["Patty", "Carne"], NOM = [T("Equipo rojo", "Red team"), T("Equipo azul", "Blue team")], soloNombre = (i) => room.seats[i].name.replace(/^@/, "");
/** Los nombres de una pareja (los de verdad y, si falta alguien, quién le ayuda). */
const pareja = (e) => puestos().slice(e * 2, e * 2 + 2).map((i, j) => (i < 0 ? AYUDA[(e + j) % 2] : room.seats[i].name));
/** Tu tabla se voltea si te toca la punta de lejos: en tu pantalla siempre estás de este lado. */
const giro = [0, 0];

function persona(g, extra = {}) { scene.add(g.root); g.root.rotation.order = "YXZ"; return { g, x: 0, y: 0, z: 0, px: 0, pz: 0, gx: 0, giro: 0, rx: 0, rz: 0, vuelta: 0, squash: 0, sq: 0, anim: "idle", visible: true, brazos: 0, pb: 0, pata: 0, agarra: null, manos: null, esc: 1, ...extra }; }
const base = (d) => { d.y = d.rx = d.rz = d.vuelta = d.sq = d.brazos = d.pata = 0; d.visible = true; d.anim = "idle"; d.agarra = d.manos = null; d.esc = 1; };
function seats() {
  const p = puestos(), key = room.seats.map((s) => `${s.name}·${s.avatar}`).join("|") + p.join() + me(); if (seats.key === key) return; seats.key = key;
  const mp = mipuesto(); giro[0] = mp === 1 ? PI : 0; giro[1] = mp === 3 ? PI : 0; $("tags").replaceChildren(); tags = [];
  p.forEach((i, q) => {
    const e = R.equipo(q), own = i >= 0 && i === me() && juego(), d = cocina[q] ??= persona(crew.crear({ color: EQUIPO[e], ropa: TRAJES.cocinero.ropa, traje: room.seats[i]?.traje }), { q, e, lejos: q % 2 === 1 }); d.seat = i;
    const t = el("div", { className: `tag${own ? " me" : ""}${i < 0 ? " ayuda" : ""}` }, nombre(own ? T("TÚ", "YOU") : i < 0 ? AYUDA[(e + (q % 2)) % 2] : room.seats[i].name), ...(i < 0 ? [el("small", { textContent: T("ayuda", "helper") })] : [])); t.style.setProperty("--c", EQUIPO[e]); $("tags").append(cuida(t)); tags.push(t);
  });
  [0, 1].forEach((e) => { for (const id of [`eq${e}`, ...(mp >= 0 && R.equipo(mp) !== e ? ["rival"] : [])]) { const b = $(id); b.style.setProperty("--c", EQUIPO[e]); b.firstElementChild.replaceChildren(el("b", { textContent: NOM[e] }), ...(id === "rival" ? [el("span", { textContent: pareja(e).join(" · ") })] : [])); } });
}

// ---------- Las puntas del cuchillo ----------
/** La mía: `x` = dónde va (null = no la he tocado en este corte) · `meta` = a dónde la lleva mi dedo. */
const mio = { ronda: -1, x: null, meta: 0, n: 0, env: 0, mando: 0, fin: false, v: 0 }, TOPE = 8.5, DEMORA = 140;
/** Las de los demás, como fueron llegando: [{ t, x }] por puesto. `vistas_` = dónde se dibujó cada punta. */
let ven = [[], [], [], []], xs = [0, 0, 0, 0], alCortar = null;
function llega(q, t, x) { const l = ven[q], u = l.at(-1); t = Math.min(t, now() + 60); if (u && t <= u.t) return; if (!u) l.push({ t: t - 90, x: xs[q] }); else if (t - u.t > 170) l.push({ t: t - 85, x: u.x }); l.push({ t, x }); if (l.length > 40) l.splice(0, 20); }
function sigue(q, t) { const l = ven[q]; if (!l.length) return null; let i = l.length - 1; while (i > 0 && l[i].t > t) i--; const a = l[i], b = l[i + 1]; return !b || t <= a.t ? a.x : mix(a.x, b.x, (t - a.t) / (b.t - a.t)); }
/** ¿Dónde va la punta de `q` a la hora `h`? `atras` = cuánto se ve atrás la de los demás. */
function punta(q, h, atras = DEMORA) { const v = room.view, i = v.p[q]; if (i >= 0 && i === me() && juego()) return mio.x ?? R.punta(v, q, h); if (i < 0 || !v.players[i].n || v.players[i].x === null) return R.punta(v, q, h); return sigue(q, h - atras) ?? v.players[i].x; }
/** Llegó solo un pedacito: alguien movió su punta. */
function ligero(d) { const v = room?.view, p = v?.players?.[d.i]; if (!p || d.r !== v.round) return; if (d.n >= p.n) { p.n = d.n; if (d.x !== null) p.x = d.x; } if (d.f) p.f = true; if (d.x !== null && d.n > 0 && !(d.i === me() && juego())) llega(R.puestoDe(v.p, d.i), d.t ?? now(), d.x); }
const manda = (extra = {}) => sala.jugada({ r: room.view.round, n: ++mio.n, ...(mio.x === null ? {} : { x: Math.round(mio.x * 1000) / 1000 }), t: Math.round(now()), ...extra });

// ---------- Mover tu punta: arrastra en cualquier parte, o ← → ----------
/** Un dedo a la vez; el último que toca manda (uno que se fue sin avisar nunca la traba). */
let dedo = null, tecla = { L: false, R: false, v: 0 }, porPx = 0.02; const DIR = () => (giro[R.equipo(Math.max(0, mipuesto()))] ? -1 : 1);
/** ¿Ya se puede mover? En el corte; y mientras llegan los demás, para practicar. */
const puedo = () => mipuesto() >= 0 && !ended && !paused() && (playing() ? room.view.phase === "juego" && now() < room.view.until : room.status === "waiting");
function toma0(e) { dedo = { id: e.pointerId, x: e.clientX, x0: mio.x ?? xs[mipuesto()] ?? 0, movio: false }; }
$("c").addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button) return; e.preventDefault(); audio.abrir(); if (puedo()) { toma0(e); try { $("c").setPointerCapture(e.pointerId); } catch { /* ya se levantó */ } } });
addEventListener("pointermove", (e) => {
  if (e.pointerType === "mouse" && !e.buttons) { if (dedo?.id === e.pointerId) dedo = null; return; } if (!puedo()) { dedo = null; return; } if (!dedo) { if (e.target === $("c")) toma0(e); return; } if (dedo.id !== e.pointerId) return;
  const dx = e.clientX - dedo.x; if (!dedo.movio && Math.abs(dx) < 3) return; if (!dedo.movio) { dedo.movio = true; dedo.x = e.clientX - Math.sign(dx) * 0.5; return; }
  const quiere = dedo.x0 + (e.clientX - dedo.x) * porPx * DIR(); mio.meta = clamp(quiere, -R.B, R.B); if (quiere !== mio.meta) { dedo.x0 = mio.meta; dedo.x = e.clientX; } if (mio.x === null) mio.x = dedo.x0; // al llegar a la orilla, regresar responde de una vez
});
for (const n of ["pointerup", "pointercancel"]) addEventListener(n, (e) => { if (dedo?.id === e.pointerId) dedo = null; });
const TECLAS = { ArrowLeft: "L", KeyA: "L", ArrowRight: "R", KeyD: "R" };
addEventListener("keydown", (e) => { const a = TECLAS[e.code]; if (!a) return; e.preventDefault(); audio.abrir(); if (!e.repeat) { tecla[a] = true; tecla.v = 0; } });
addEventListener("keyup", (e) => { const a = TECLAS[e.code]; if (a) tecla[a] = false; }); addEventListener("blur", () => { tecla.L = tecla.R = false; });
if (matchMedia("(hover:hover) and (pointer:fine)").matches) document.body.classList.add("teclas");
function muevoMiPunta(dt) {
  const q = mipuesto(); if (q < 0) return; const v = playing() ? room.view : null; if (v && mio.ronda !== v.round) { const p = v.players[me()]; Object.assign(mio, { ronda: v.round, x: p.n ? p.x : null, meta: p.x ?? 0, n: p.n, fin: false, v: 0 }); dedo = null; }
  const antes = mio.x; if (puedo()) {
    const s = (tecla.R ? 1 : 0) - (tecla.L ? 1 : 0); if (s) { tecla.v = Math.min(1, tecla.v + dt * 1.8); if (mio.x === null) mio.x = xs[q]; mio.meta = clamp(mio.x + s * DIR() * (0.7 + tecla.v ** 2 * 4.4) * dt, -R.B, R.B); }
    if (mio.x !== null) mio.x += clamp(mio.meta - mio.x, -TOPE * dt, TOPE * dt);
    if (v && mio.x !== null && mio.x !== mio.mando && now() - mio.env > 80) { mio.env = now(); mio.mando = mio.x; manda(); }
  } else if (v?.phase === "juego" && now() >= v.until && !paused() && !v.players[me()].f && now() - (mio.fin || 0) > 160) { mio.fin = now(); manda({ f: 1 }); } // se acabó: aquí quedó (se repite hasta que la sala la tenga)
  mio.v = mio.x === null || antes === null || !dt ? 0 : (mio.x - antes) / dt;
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const key = text + small; if (key === said) return; said = key; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, cls = "", small = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.replaceChildren(text, ...(small ? [el("small", { textContent: small })] : [])); b.style.setProperty("--t", `${secs}s`); b.className = `${cls}${text.length > 17 ? " largo" : ""}`; void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const callate = () => { clearTimeout(bigT); $("big").hidden = true; }, show = $("show"); let puesto = "";
/** Un letrero del show a la vez (título, ficha): `key` null = lo quita. */
function letrero(key, make) { if (puesto === (key ?? "")) return; puesto = key ?? ""; for (const e of show.children) { e.classList.add("bye"); setTimeout(() => e.remove(), 260); } if (key) show.append(make()); }
const ficha = (chico, grande, color, der = false) => { const f = el("div", { className: `ficha${der ? " d" : ""}` }, el("div", {}, el("small", { textContent: chico }), ...[].concat(grande).map((n) => nombre(n)))); f.style.setProperty("--c", color); if (Array.isArray(grande)) f.classList.add("dos"); audio.efecto("ficha"); return f; };
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`La pareja que gane se lleva: ${p.name}`, `The winning pair takes: ${p.name}`) })));
function destello(alpha = 0.8, ms = 260, color = "#fff") { if (calm) alpha *= 0.3; const f = $("flash"); f.style.background = color; f.animate([{ opacity: alpha }, { opacity: 0 }], { duration: ms, easing: "ease-out" }); }
function pop(at, cls, text, ms = 700) { const e = el("div", { className: cls }, text); e.at = at; $("pops").append(e); setTimeout(() => { e.style.transition = "opacity .18s"; e.style.opacity = 0; setTimeout(() => e.remove(), 200); }, ms); while ($("pops").children.length > 3) $("pops").firstChild.remove(); return e; }
const fuera = () => $("pops").replaceChildren();
let reloj_ = ""; /** El tiempo, qué corte es y cómo van (un cuadrito por equipo). */ function reloj(text, small = "", cls = "", w = room.view.w) { const key = text + small + cls + w; if (key === reloj_) return; reloj_ = key; const r = $("reloj"); r.children[0].textContent = text; r.children[1].textContent = small; [...r.children[2].children].forEach((b, e) => { b.textContent = w[e]; b.style.background = EQUIPO[e]; }); r.className = cls; }
const cual = (v) => (v.extra ? T("Desempate", "Tiebreaker") : v.round === R.CORTES ? T("Último corte", "Last cut") : T(`Corte ${v.round}\u00a0de\u00a0${R.CORTES}`, `Cut ${v.round}\u00a0of\u00a0${R.CORTES}`));
/** La luz: de día, atardeciendo en el último y de atardecer en los desempates. */
const hora_ = (v) => (v.extra ? 1 : v.round === R.CORTES ? 0.6 : 0);
/** Qué se juega en este corte. */
const enJuego = (v) => { const [a, b] = v.w; return v.extra ? T("Quien quede más cerca gana", "Closest wins it all") : v.round < R.CORTES ? "" : Math.abs(a - b) < R.vale(R.CORTES - 1) ? T("Vale doble: aquí se decide", "Worth double: this decides it") : T(`Vale doble: ${a > b ? "azul" : "rojo"} puede empatar`, `Worth double: ${a > b ? "blue" : "red"} can tie`); };

/** Los dos números de cada carne, encima de sus pedazos. `que[e]` = { t: [izq, der], cls, falta } o null. */
const nums = [0, 1].map((e) => { const a = [0, 1].map(() => el("div", { className: "num" }, el("b"))), f = el("small", { className: "falta" }); a.concat(f).forEach((x) => { x.style.setProperty("--c", EQUIPO[e]); x.hidden = true; $("nums").append(x); }); return { a, f, de: null }; });
function numeros(e, dato, puntos, abajo) { const n = nums[e]; n.a.forEach((x, i) => { x.hidden = !dato; if (dato) { if (x.textContent !== dato.t[i]) x.firstChild.textContent = dato.t[i]; const c = `num ${dato.cls ?? ""}`; if (x.className !== c) x.className = c; } }); n.f.hidden = !dato?.falta; if (dato?.falta && n.f.textContent !== dato.falta) n.f.textContent = dato.falta; n.de = dato ? { puntos, abajo } : null; }
const sinNumeros = () => { numeros(0, null); numeros(1, null); }, dec = (n) => (n / 10).toFixed(1);
/** La cuenta: un círculo por corte (el que vale doble dice ×2) y, en medio, los puntos. */
function marca(v, hasta) { const n = Math.max(R.CORTES, v.cortes.length); $("marca").hidden = false; [0, 1].forEach((e) => { const box = $("marca").children[e * 2]; box.style.setProperty("--c", EQUIPO[e]); while (box.children.length < n) box.append(el("i")); while (box.children.length > n) box.lastChild.remove(); [...box.children].forEach((p, j) => { const x = R.vale(j) > 1 ? `×${R.vale(j)}` : ""; if (p.textContent !== x) p.textContent = x; p.classList.toggle("on", j < hasta && Boolean(v.cortes[j]?.g?.[e])); }); }); const t = R.cuenta(v.cortes, hasta).join(" – "); if ($("marca").children[1].textContent !== t) $("marca").children[1].textContent = t; }

function waiting() {
  const missing = room.seats.filter((s) => !s.here), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : missing.length > 1 ? T(`Faltan ${missing.length}`, `Waiting for ${missing.length}`) : T(`Falta ${soloNombre(room.seats.indexOf(missing[0]))}`, `Waiting for ${soloNombre(room.seats.indexOf(missing[0]))}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : "");
  const key = JSON.stringify([room.stakes, room.error, puestos()]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [], q = mipuesto(), con = q >= 0 ? pareja(R.equipo(q))[q % 2 ? 0 : 1] : "";
  const line = b.length ? T(`Cada quien del equipo ganador: +${b[0]} Berries`, `Each winner: +${b[0]} Berries`) : "", wins = prizes(room.stakes?.prizes); if (OBS) wins.splice(1);
  wait.replaceChildren(...(OBS ? [el("div", { className: "premio", textContent: T("Entra a oharatcg.com\u200b/juegos", "Go to oharatcg.com\u200b/juegos") })] : []), ...wins, ...(line && !(OBS && wins.length) ? [el("div", { className: "premio", textContent: line })] : []), ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(q >= 0 && !room.error ? [el("div", { className: "premio", textContent: T(`Tú y ${con} mueven el mismo cuchillo. ¡Parte la carne justo a la mitad!`, `You and ${con} share one knife. Cut the meat right in half!`) })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], v = room.view, w = v.gana, ganan = rank.filter((p) => p.place === 1), lleva = ganan.filter((p) => !room.seats[p.seat].host); // el dueño (`host`) juega, pero no gana Berries ni premio
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "punto" : "puntos"}`, `${p.score} ${p.score === 1 ? "point" : "points"}`), b[p.place - 1] && !s.host ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).map((q) => q.replaceAll(" ", "\u00a0")).join(" · ") })); row.style.setProperty("--c", EQUIPO[R.equipo(R.puestoDe(v.p, p.seat))]); list.append(row); }
  const win = lleva.length ? prizes(room.stakes?.prizes) : []; win.forEach((q, i) => { const n = room.seats[lleva[i % lleva.length].seat].name; q.lastChild.textContent = T(`${n} se lleva: `, `${n} takes home: `) + room.stakes.prizes[i].name; });
  const e = own && !MIRA ? R.equipo(R.puestoDe(v.p, me())) : w, best = [...v.cortes].sort((x, y) => R.falta(x.pct[e]) - R.falta(y.pct[e]))[0].pct[e], dato = el("p", { textContent: T(`${own && !MIRA ? "Su" : "El"} mejor corte: ${dec(best[0])} y ${dec(best[1])}`, `Best cut: ${dec(best[0])} and ${dec(best[1])}`) });
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 && !MIRA ? T("¡Ganaron!", "You both win!") : T(`¡Gana el ${NOM[w].toLowerCase()}!`, `${NOM[w]} wins!`) }), dato, list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("say").hidden = $("marca").hidden = true; callate(); sinNumeros(); letrero(null); said = ""; $("cine").classList.remove("on"); fuera(); mundo.limpia(); audio.musica("cafe"); audio.volumen(0.26); audio.efecto("gana"); for (let n = 0; n < 9; n++) setTimeout(cuete, n * 560);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
/** Un cuete en el cielo, detrás del barco. */
const cuete = () => { const at = V((Math.random() - 0.5) * 15, 5.5 + Math.random() * 4, -8 - Math.random() * 3), c = CONFETI[Math.floor(Math.random() * 5)]; audio.efecto("cuete"); setTimeout(() => { brillos(at, 34, [c, "#ffffff", c], { up: 3.6, spread: 6.5, size: 1, life: 1.3, grav: 3.4 }); mundo.dibujo("aro", at, { de: 0.4, a: 5, vida: 0.4, color: c, alpha: 0.8 }); }, 360); };

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { const d = cocina.find((c) => c.seat === i); d?.g.salto(); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); return; }
  $("espera").hidden = true; if (paused() !== quieto) { quieto = paused(); $("pausa").hidden = !quieto || ended; audio.volumen(quieto ? 0.05 : 0.3); if (quieto) dedo = null; }
  const v = m.view, key = `${v.phase}${v.round}`; if (seenPhase !== key) { seenPhase = key; hechos.clear(); phase(v); }
}
function phase(v) {
  if (v.phase === "intro" || v.phase === "ronda") { ven = [[], [], [], []]; alCortar = null; if (v.carne) xs = xs.map(() => R.orilla(v.carne)); mio.ronda = -1; sinNumeros(); $("marca").hidden = true; mundo.limpia(); fuera(); }
  if (v.phase === "corta" && !alCortar) xs = [...v.cortes.at(-1).x]; if (v.phase !== "intro") letrero(null); $("cine").classList.toggle("on", v.phase === "intro"); say("");
  audio.musica({ juego: "corte", corta: "nada", platos: "platos" }[v.phase] ?? "cafe"); audio.volumen({ intro: 0.42, ronda: 0.28, juego: 0.3, platos: 0.3, final: 0.34 }[v.phase] ?? 0.2); audio.apura(0);
  if (v.phase === "over") { ended = true; setTimeout(podium, 200); }
}

// ---------- El director ----------
const hechos = new Set();
/** Una vez, cuando `t` pasa por `at` (si se llegó tarde, ya no). */
const pasa = (key, t, at, tarde = 450) => { if (t < at || hechos.has(key)) return false; hechos.add(key); return t - at < tarde; };
/** Una toma libre (entrada, platos, final). `sig` > 20 = corte de cámara. null = las tablas (ver `vistas`). */
let corte = null, empuja = 0; const toma = (id, o, sig = 5) => { corte = { id, sig, tilt: 0.1, yaw: 0, dist: 16, ...o }; };
const mejor = (ws, hs) => [mix(ws[0], ws[1], k), mix(hs[0], hs[1], k)];
let calor = 0; const cielo = (meta, dt) => { calor += (meta - calor) * Math.min(1, dt * 1.6); mundo.calor(calor); };
/** Qué hay en la cubierta en esta toma. */
function escenario({ tablas = false, mesa = false, vaca = false, tina = false } = {}) { for (const t of mundo.tablas) { t.root.visible = tablas === true || tablas === t.e; t.root.rotation.y = giro[t.e]; } mundo.mesa.visible = mesa; mundo.vaca.visible = vaca; mundo.tina.visible = tina; }
/** Un cocinero en su punta del cuchillo, bien agarrado del mango. */
function alCuchillo(d, x, dt, { jala = 0, pegado = false } = {}) {
  const t = mundo.tablas[d.e]; base(d); a0.set(x, 0, (d.lejos ? -1 : 1) * (PARADO + jala)); t.root.updateMatrixWorld(true); t.root.localToWorld(a0); const antes = d.x, z = pegado ? 1 : 1 - Math.exp(-dt * 16); d.x += (a0.x - d.x) * z; d.z = a0.z; const v = dt > 0.001 ? (d.x - antes) / dt : 0;
  d.gx = (d.lejos ? 0 : PI) + t.root.rotation.y; if (d.gx > PI + 0.1) d.gx -= PI * 2; d.rz = clamp(v * 0.035, -0.16, 0.16) * (Math.abs(d.gx) < 1 ? -1 : 1); d.y = Math.abs(Math.sin(d.x * 4.2)) * Math.min(0.09, Math.abs(v) * 0.05); d.agarra = t.mangos[d.lejos ? 1 : 0]; d.lado = d.lejos ? -1 : 1;
}
const tablaDe = (e) => mundo.tablas[e];
/** Pone la carne de este corte en las dos tablas. */
function sirve(c, donde = [0, 1]) { const m = modelo(c, renderer); for (const e of donde) { const t = tablaDe(e); t.plato.visible = Boolean(c.g); t.carne.pon(m); t.carne.gira(0); t.carne.root.scale.setScalar(1); t.carne.root.position.set(0, MADERA + 0.005 + (c.g ? 0.05 : 0), 0); } }
const ALTOC = (c) => MADERA + 0.005 + (c.g ? 0.05 : 0);

/** Sanji, mirando desde atrás con las manos en las bolsas. */
function juzga(ms) { base(sanji); const solo = vistaDe() !== "juntas"; sanji.x = 0; sanji.z = -4.6; sanji.visible = !solo; sanji.gx = Math.sin(ms / 2100) * 0.45; sanji.g.cara("open", 0.2); if (!solo) fuma(ms); }
let fumo = 0; function fuma(ms, alto = 1) { if (ms < fumo || calm) return; fumo = ms + 260; const b = sanji.g.bones.head; if (!b) return; b.getWorldPosition(a1); mundo.dibujo("humo", a1.clone().add(V(Math.sin(sanji.giro - 0.62) * 1.02, 0.28, Math.cos(sanji.giro - 0.62) * 1.02)), { de: 0.05, a: 0.34 * alto, vida: 1.3, alpha: 0.6, v: V(0.1, 0.55, 0) }); }

// La sierra: ms desde que se acabó el reloj
const SIERRA = 900;
/** Cómo va el corte de las dos tablas `u` ms después del reloj. `x` = las cuatro puntas. */
function aserrar(u, c, x, ms, dt, { equipos = [0, 1], muda = false } = {}) {
  const va = u < SIERRA ? Math.sin((u / 1000) * PI * 2 * 4.4) * 0.34 * Math.min(1, u / 140) : 0;
  for (const e of equipos) {
    const t = tablaDe(e), [x0, x1] = [x[e * 2], x[e * 2 + 1]], partida = u >= SIERRA, s = u - SIERRA; t.carne.gira(R.vuelta(c, R.JUEGO)); t.plato.rotation.y = R.vuelta(c, R.JUEGO);
    mundo.cuchillo(t, x0, x1, { raya: !partida, va, alto: partida ? sale(s / 260) * 0.5 : -0.16 * (u / SIERRA) }); for (const d of cocina) if (d.e === e) { alCuchillo(d, x[d.q], dt, { jala: va * (d.lejos ? -1 : 1) * 0.7 }); d.g.cara(partida ? (s > 500 ? "open" : "stars") : "cat", 0.3); if (partida && s < 500) d.sq = -0.12 * (1 - s / 500); }
    if (!partida) { t.carne.root.position.x = calm ? 0 : Math.sin(u / 16) * 0.012; if (!calm && Math.random() < dt * 34) { const w = Math.random(), z = mix(1.2, -1.2, w); a1.set(R.filo(x0, x1, z), ALTOC(c) + 0.5, z); t.root.localToWorld(a1); mundo.dibujo("migaja", a1, { de: 0.16, a: 0.1, vida: 0.5, v: V((Math.random() - 0.5) * 2.6, 2.4, (Math.random() - 0.5) * 1.6), cae: 9 }); } }
    else { if (!t.partida) { t.partida = true; t.carne.parte(x0, x1, R.D); t.carne.root.position.x = 0; } const a = sale(s / 320); t.carne.abre(0.2 * a, Math.sin(clamp(s / 300) * PI) * 0.12, 0); }
  }
  if (!muda && u < SIERRA) for (let i = 0; i < 4; i++) if (pasa(`si${i}`, u, i * 227, 200)) audio.efecto("sierra", i % 2);
  if (pasa("zas", u, SIERRA)) { audio.efecto("zas"); shake = Math.max(shake, 0.8); destello(0.35, 200); for (const e of equipos) { const t = tablaDe(e); for (let i = 0; i < 5; i++) { const z = 1.7 - i * 0.85; a1.set(R.filo(x[e * 2], x[e * 2 + 1], z), ALTOC(c) + 0.62, z); t.root.localToWorld(a1); mundo.dibujo("destello", a1, { de: 0.2, a: 1.1 - Math.abs(z) * 0.2, vida: 0.34, espera: i * 0.02, giro: 0.4 }); } } }
}

// ---------- La entrada ----------
/** Un corte de muestra: a dónde llegan las dos puntas y cuánto queda de cada lado. */
const MUESTRA = [0, 1].map((i) => { const c = { k: i ? "filete" : "lomo", s: i ? 1212 : 77, g: 0 }, pts = R.forma(c), m = R.mitad(pts); if (!i) { const x = [m + 1.15, m + 0.55]; return { c, x, de: [-2.6, 2.9], pct: R.pedazos(pts, ...x) }; } const x0 = m + 0.62; let a = -R.B, b = R.B; for (let n = 0; n < 30; n++) { const q = (a + b) / 2; if (R.izquierda(pts, x0, q) < 0.5) a = q; else b = q; } return { c, x: [x0, (a + b) / 2], de: [2.7, -2.8], pct: R.pedazos(pts, x0, (a + b) / 2) }; });
function intro(v, t, ms, dt) {
  const { barco, sanji: sa, patada, parejas } = R.TOMAS; cielo(0, dt); say(""); let h = t; for (const d of cocina) { base(d); d.visible = false; } base(sanji); sanji.x = 0; sanji.z = -2.7; sanji.gx = 0;
  if (t < barco) { // El Baratie, desde el aire
    const e = suave(t / barco), [w, a] = mejor([mix(17, 9.5, e), mix(38, 20, e)], [mix(27, 17, e), mix(24, 13, e)]); escenario({ tablas: true }); for (const q of [0, 1]) { if (!tablaDe(q).carne.mod) sirve(MUESTRA[0].c); mundo.cuchillo(tablaDe(q), 0, 0, { ve: false }); } toma("barco", { at: [0, mix(8.4, 5, e), mix(-13, -7, e)], yaw: mix(-0.42, 0, e), tilt: mix(0.16, 0.25, e), dist: mix(52, 34, e), w, h: a }, 30); fuma(ms);
    letrero(t > 420 && t < barco - 260 ? "titulo" : null, () => el("div", { id: "titulo" }, el("span", { textContent: T("El Baratie presenta", "The Baratie presents") }), el("b", { textContent: T("El corte de Sanji", "Sanji's Perfect Cut") }))); if (pasa("titulo", t, 420)) audio.efecto("titulo"); return;
  }
  h -= barco; if (h < sa) { // Quien recibe
    const z = suave(h / sa), [w, a] = mejor([3.3, 6.6], [3.7, 3.3]); escenario({ tablas: true }); toma("sanji", { at: [0, 1.5, -2.7], yaw: mix(0.46, 0.16, z), tilt: mix(0, 0.05, z), dist: 10, w: w * mix(1.1, 0.94, z), h: a * mix(1.1, 0.94, z), baja: 0.12 }, 30); fuma(ms, 1.6); sanji.g.cara(h > 1500 && h < 2300 ? "wink" : "open", 0.2); if (h > 1500) sanji.gx = 0.25;
    if (pasa("hola", h, 80)) audio.efecto("hola"); letrero(h > 240 && h < sa - 220 ? "sanji" : null, () => ficha(T("Aquí no se desperdicia nada", "Nothing goes to waste here"), "Sanji", "#1d3f7a")); return;
  }
  h -= sa; if (h < patada) { // Momoo se quiere llevar la carne… y Sanji no lo deja
    const PEGA = 1980, FRENA = 130, vaca = mundo.vaca, sube = sale(h / 700), f = h - PEGA - FRENA, u = clamp(f / 950); escenario({ tablas: true, vaca: h < PEGA + FRENA + 950 }); letrero(null);
    vaca.position.set(0, mix(-6, 1.7, sube) + Math.sin(h / 260) * 0.1, -8.6); vaca.rotation.set(0.12, 0, Math.sin(h / 330) * 0.05); vaca.scale.setScalar(1); mundo.quijada.rotation.x = h < PEGA ? 0.16 + Math.max(0, Math.sin(h / 170)) * 0.24 : 0.7; mundo.ojosV.forEach((o) => o.scale.setScalar(h < PEGA ? 1 : 1.35));
    if (h > PEGA && f < 0) { vaca.position.x += Math.sin(ms / 9) * 0.1; vaca.scale.set(1.16, 0.84, 1.1); vaca.rotation.z = 0.3; } if (f > 0) { vaca.position.set(mix(0.4, 7, u), mix(1.7, 24, sale(u)), mix(-8.6, -60, u)); vaca.rotation.set(-u * 9, u * 5, u * 11); }
    if (pasa("sube", h, 30)) { audio.efecto("splash"); mundo.splash(V(0, -0.8, -7.6), 26, { fuerza: 5, sube: 8, size: 0.7 }); } if (h > 700 && h < PEGA && !calm && ms > (intro.b ?? 0)) { intro.b = ms + 210; mundo.dibujo("baba", V((Math.random() - 0.5) * 1.3, 1.1, -6.5), { de: 0.34, a: 0.24, giro: 0, vida: 0.7, v: V(0, -0.5, 0), cae: 5 }); }
    if (pasa("mmm", h, 760)) { audio.efecto("muu"); pop(() => a1.set(0, 5.1, -8), "sena", T("¡Mmm… carne!", "Mmm… meat!"), 900); }
    const j = clamp((h - 1480) / (PEGA - 1480)); sanji.gx = h < 1300 ? PI : PI + 0.35; sanji.anim = h > 1300 && h < 1480 ? "run" : "idle"; if (h > 1480) { sanji.z = mix(-2.7, -5.7, j); sanji.y = Math.sin(j * PI * 0.5) * 2.1; sanji.pata = suave(j * 1.4); sanji.vuelta = -(1 - j) * PI * 2; sanji.rz = -0.35 * j; } if (f > 0) { const q = clamp(f / 520); sanji.z = mix(-5.7, -4.2, q); sanji.y = 2.1 * (1 - q * q); sanji.pata = 1 - q; sanji.rz = -0.35 * (1 - q); sanji.gx = mix(PI + 0.35, 0, suave((f - 300) / 500)); if (q >= 1) fuma(ms); } sanji.g.cara(h > 1300 && f < 500 ? "cat" : "wink", 0.2);
    if (sanji.pata > 0.2 && f < 300) { const b = sanji.g.bones.footR; if (b) { b.getWorldPosition(a1); for (let i = 0; i < 2; i++) mundo.dibujo("fuego", a1.clone().add(V((Math.random() - 0.5) * 0.35, (Math.random() - 0.2) * 0.35, 0.1)), { de: 0.75, a: 0.18, vida: 0.34, v: V(0, 1.3, 0.4), detras: false }); } } if (pasa("salta", h, 1480)) audio.efecto("salta");
    if (pasa("pega", h, PEGA)) { audio.efecto("patada"); shake = 1.9; destello(0.9, 240, "#ffd9a0"); const at = V(0.35, 2.4, -6.3); mundo.dibujo("golpe", at, { de: 2, a: 6, vida: 0.36, detras: false }); for (let i = 0; i < 16; i++) { const q = (i / 16) * PI * 2; mundo.dibujo("fuego", at, { de: 0.9, a: 0.3, vida: 0.6, v: V(Math.cos(q) * 7, Math.sin(q) * 6, 1), detras: false }); } big(T("¡Diable Jambe!", "Diable Jambe!"), 1.5, "abajo fuego"); } if (pasa("vuela", h, PEGA + FRENA)) audio.efecto("vuela");
    if (pasa("estrella", f, 940)) { audio.efecto("brilla"); const at = V(7, 24, -60); mundo.dibujo("brillo", at, { de: 1, a: 13, vida: 0.7, giro: 0, gira: 2, detras: false }); mundo.dibujo("aro", at, { de: 1, a: 10, vida: 0.5, detras: false }); }
    const [w, a] = mejor([6.8, 13], [8.6, 7.4]), z = tramo(f, 0, 800); toma("vaca", { at: [mix(0, 1.6, z), mix(2.5, 4.4, z), -5.4], yaw: h < 1300 ? mix(0.2, 0.1, suave(h / 1300)) : mix(0.1, 0.62, tramo(h, 1300, 1850)) - 0.56 * z, tilt: mix(0.12, 0.02, z), dist: 20, w: w * mix(1, 1.18, z), h: a * mix(1, 1.18, z) }, h < 60 ? 40 : 7); return;
  }
  h -= patada; if (h < parejas) { // Las dos parejas
    const e = h < parejas / 2 ? 0 : 1, u = h - (e * parejas) / 2, z = suave(u / (parejas / 2)), s = e ? 1 : -1, [w, a] = mejor([3.9, 7.2], [4.1, 3.7]); escenario({ tablas: true }); sanji.visible = false;
    for (const d of cocina) { d.visible = d.e === e; d.x = s * LADO + (d.lejos ? 0.82 : -0.82); d.z = 3.3; d.gx = d.lejos ? -0.22 : 0.22; const c = clamp((u - (d.lejos ? 110 : 0)) / 420); d.y = (1 - c * c) * 3.4; d.anim = c < 1 ? "panic" : u > 620 ? "cheer" : "idle"; if (c >= 1) d.sq = 0.45 * Math.exp(-(u - 420) / 90); d.g.cara(u > 620 ? (d.lejos ? "wink" : "happy") : "open", 0.2); }
    toma(`p${e}`, { at: [s * LADO, 1.5, 3.3], yaw: -s * mix(0.42, 0.18, z), tilt: 0.05, dist: 11, w: w * mix(1.05, 0.96, z), h: a * mix(1.05, 0.96, z), baja: 0.16 }, 30); if (pasa(`cae${e}`, u, 430)) { audio.efecto("cae"); shake = 0.7; mundo.humo(V(s * LADO, 0.1, 3.8), 8, { size: 0.8, spread: 2.4, vida: 0.5, cerca: 1 }); }
    letrero(u > 330 && u < parejas / 2 - 130 ? `p${e}` : null, () => ficha(NOM[e], pareja(e), EQUIPO[e], e === 1)); return;
  }
  h -= parejas; letrero(null); // Un corte chueco y uno perfecto, hechos con las reglas de verdad
  const i = h < 3000 ? 0 : 1, M = MUESTRA[i], u = h - i * 3000, FIN = 1250; escenario({ tablas: 0 }); tablaDe(0).root.rotation.y = 0; sanji.visible = false; if (u < 60 || !tablaDe(0).muestra) { if (tablaDe(0).muestra !== i + 1) { tablaDe(0).muestra = i + 1; tablaDe(0).partida = false; sirve(M.c, [0]); destello(0.9, 300); } } else if (tablaDe(0).muestra !== i + 1) { tablaDe(0).muestra = i + 1; tablaDe(0).partida = false; sirve(M.c, [0]); }
  const x = [0, 1].map((q) => mix(M.de[q], M.x[q], tramo(u, 150 + q * 160, 900 + q * 200))), t0 = tablaDe(0); if (u < FIN) { t0.carne.entera(); t0.partida = false; mundo.cuchillo(t0, ...x); for (const d of cocina) { alCuchillo(d, x[d.q % 2], dt, { pegado: u < 40 }); d.visible = d.e === 0; } } else { hechosDe(i); aserrar((u - FIN) * 1.5, M.c, [...M.x, ...M.x], ms, dt, { equipos: [0], muda: true }); for (const d of cocina) d.visible = d.e === 0; }
  const s = u - FIN - SIERRA / 1.5; numeros(0, s > 60 ? { t: M.pct.map(dec), cls: `${i ? "bien" : "mal"} listo` } : null, () => centros(t0)); if (pasa(`r${i}`, s, 60)) audio.efecto(i ? "perfecto" : "chueco");
  toma("muestra", { at: [-LADO, 0.5, 0], tilt: 1.0, dist: 22, w: mix(8.4, 13, k), h: 7 }, i === 0 && u < 60 ? 40 : 6); if (pasa("m0", h, 60)) big(T("Uno cerca y otro lejos: el mismo cuchillo", "One near, one far: the same knife"), 2.0, "muestra largo"); if (pasa("m1", h, 2150)) big(T("Chueco no sirve", "Crooked won't do"), 0.95, "muestra mal"); if (pasa("m2", h, 3060)) big(T("Que quede 50 y 50", "Make it 50 and 50"), 1.9, "muestra largo"); if (pasa("m3", h, 5150)) big(T("¡Justo a la mitad!", "Right in half!"), 1.05, "muestra bien");
}
/** En la muestra se corta dos veces: lo de «una sola vez» se olvida para la segunda. */
let cualVa = -1; function hechosDe(i) { if (cualVa === i) return; cualVa = i; hechos.delete("zas"); }
/** Los centros de los dos pedazos en el mundo, encima de la carne (izquierda y derecha de la pantalla). */
function centros(t) { const r = t.carne.centros().map((c, i) => { if (!c) return null; const m = t.carne.root; return m.localToWorld(V(c[0] + (i ? 0.2 : -0.2), 0.45, c[1])); }); return r; }

// ---------- El corte ----------
function ronda(v, t, ms, dt) {
  corte = null; escenario({ tablas: true }); juzga(ms); cielo(hora_(v), dt); const c = v.carne; if (pasa("sirve", t, 0, 1e9)) { destello(1, 380, "#fff6e0"); sirve(c); mundo.limpia(); sinNumeros(); } reloj("10", cual(v)); const x = R.orilla(c);
  for (const e of [0, 1]) { const T0 = tablaDe(e), u = (t - 260) / 620; T0.partida = false; T0.muestra = 0; T0.plato.rotation.y = 0; const y = rebota(u); T0.carne.root.position.y = ALTOC(c) + y * 5; T0.carne.root.visible = u > 0; mundo.cuchillo(T0, x, x, { raya: t > 900 }); } xs = [x, x, x, x]; for (const d of cocina) { alCuchillo(d, x, dt, { pegado: t < 80 }); d.g.cara(t < 1200 ? "stars" : "cat", 0.2); if (t > 620 && t < 760) d.y += 0.1; }
  if (pasa("pum", t, 600)) { audio.efecto("carne"); shake = Math.max(shake, 0.55); for (const e of [0, 1]) mundo.humo(V((e ? 1 : -1) * LADO, 0.55, 0.4), 6, { size: 0.7, spread: 3, vida: 0.4, cerca: 1.4 }); }
  if (pasa("dice", t, 180)) { const [, es, en] = PLATILLO[c.k]; audio.efecto(v.extra ? "empate" : "ronda"); big(v.extra ? T("¡Empate! Una carne más", "Tie! One more steak") : v.round === 1 ? T("Primer corte", "First cut") : v.round === R.CORTES ? T("Último corte", "Last cut") : T("Segundo corte", "Second cut"), 1.9, "arriba", enJuego(v) || T(es, en)); }
}
function partida(v, t, ms, dt) {
  corte = null; escenario({ tablas: true }); juzga(ms); cielo(hora_(v), dt); const h = now(), c = v.carne, u = h - v.until; if (pasa("ya", t, 0)) { audio.efecto("ya"); big(T("¡YA!", "GO!"), 0.7, "arriba"); } if (tablaDe(0).carne.mod !== modelo(c, renderer)) sirve(c); for (const e of [0, 1]) tablaDe(e).carne.root.position.y = ALTOC(c), (tablaDe(e).carne.root.visible = true);
  const quedan = Math.max(0, Math.ceil(-u / 1000)); reloj(String(quedan), cual(v), quedan <= 5 ? "prisa" : ""); if (quedan <= 5 && quedan > 0 && pasa(`tic${quedan}`, t, 0, 1e9)) audio.efecto("tic", quedan <= 3 ? 1 : 0); audio.apura(clamp((t - 3000) / 7000));
  if (u < 0) { const a = R.vuelta(c, t); for (const e of [0, 1]) { const T0 = tablaDe(e); T0.partida = false; T0.carne.gira(a); T0.plato.rotation.y = a; } xs = [0, 1, 2, 3].map((q) => punta(q, h)); for (const e of [0, 1]) mundo.cuchillo(tablaDe(e), xs[e * 2], xs[e * 2 + 1]); for (const d of cocina) { alCuchillo(d, xs[d.q], dt); d.g.cara(quedan <= 3 ? "open" : "cat", 0.2); } return; }
  if (!alCortar) { alCortar = [...xs]; dedo = null; } const z = suave(u / 400); xs = [0, 1, 2, 3].map((q) => mix(alCortar[q], punta(q, v.until, 0), z)); aserrar(Math.min(u, SIERRA - 1), c, xs, ms, dt);
}
function corta(v, t, ms, dt) {
  corte = null; escenario({ tablas: true }); juzga(ms); cielo(hora_(v), dt); const C = v.cortes.at(-1), c = C.c, z = alCortar ? suave(t / 400) : 1; reloj("0", cual(v)); if (tablaDe(0).carne.mod !== modelo(c, renderer)) sirve(c); for (const e of [0, 1]) { tablaDe(e).carne.root.visible = true; tablaDe(e).carne.root.position.y = ALTOC(c); }
  xs = C.x.map((x, q) => mix(alCortar?.[q] ?? x, x, z)); aserrar(t, c, xs, ms, dt); const s = t - SIERRA;
  if (pasa("que", s, 260)) big(T("¿Quedó a la mitad?", "Was that half?"), 1.35, "que"); const va = clamp((t - 2350) / 520); if (va) for (const e of [0, 1]) { const r = tablaDe(e).carne.root; r.position.y += Math.sin(va * PI) * 0.9 + va * 0.4; r.position.z = (giro[e] ? 1 : -1) * va * va * 9; r.scale.setScalar(1 - va * 0.45); if (va >= 1) r.visible = false; } if (pasa("seva", t, 2350)) audio.efecto("desliza");
}

// ---------- Los platos ----------
/** En el teléfono parado y en OBS, una pareja arriba y la otra abajo: el plato sale en grande. */
const apilados = () => innerWidth < innerHeight, APARTE = 2.45;
function platos(v, t, ms, dt) {
  const { entra, queda } = R.PLATOS, corren = R.corren(v), plato = corren + queda, ult = R.decide(v), i = v.cortes.length - 1, u = t - entra, C = v.cortes[i], fin = u > corren; escenario({ mesa: true }); cielo(hora_(v), dt); if (pasa("llega", t, 0)) destello(1, 420, "#fff6e0");
  base(sanji); sanji.x = 0; sanji.z = -2.4; sanji.visible = k > 0.35; sanji.g.cara("open", 0.2); if (sanji.visible) fuma(ms); const g = [0, 1].map((e) => fin && u > corren + 260 && C.g[e]);
  for (const d of cocina) { base(d); d.x = (d.e ? 1 : -1) * (apilados() ? APARTE : MESA.x + 0.08) + (d.lejos ? 0.92 : -0.92); d.z = -0.55; d.gx = -Math.sign(d.x) * 0.16; if (u < corren || t < entra) { d.g.cara(t < entra ? "open" : u > 1500 ? "blink" : "cat", 0.2); d.sq = u > 1500 ? 0.12 + Math.sin(ms / 40) * 0.02 : 0; } else if (g[d.e]) { d.anim = "cheer"; d.y = Math.abs(Math.sin((u - corren) / 190)) * 0.3 * Math.exp(-(u - corren) / 1400); d.g.cara("happy", 0.2); } else if (u > corren + 260) { d.g.cara("cry", 0.2); d.sq = 0.16; } }
  mundo.platos.forEach((p, e) => { const m = modelo(C.c, renderer), llega = clamp((t - 350) / 650); if (p.cual !== i || p.carne.mod !== m) { p.cual = i; p.carne.pon(m); p.carne.gira(R.vuelta(C.c, R.JUEGO)); p.carne.root.rotation.y = giro[e]; p.carne.parte(C.x[e * 2], C.x[e * 2 + 1], R.D); p.carne.abre(0.17); } const s = e ? 1 : -1, fuera = clamp((u - plato) / 300); p.g.position.x = s * (apilados() ? APARTE : MESA.x) + s * ((1 - sale(llega)) * 6 + fuera * fuera * 6); p.g.position.y = MESA.y + (g[e] ? Math.abs(Math.sin((u - corren - 260) / 150)) * 0.16 * Math.exp(-(u - corren - 260) / 500) : 0); p.aro.visible = g[e] && fuera === 0; });
  toma("platos", { at: [0, 1.5, 0.6], tilt: 0.5, dist: 18, w: 9.6, h: 5.2 }, t < 60 ? 40 : 4);
  marca(v, i + (fin && u > corren + 420 ? 1 : 0)); if (pasa("alos", t, 160)) { audio.efecto("campana"); say(""); big(v.extra ? T("¿Y ahora?", "And now?") : ult ? T("¡La hora de la verdad!", "Moment of truth!") : T("¡A los platos!", "Time to plate up!"), 1.1, "arriba"); }
  if (t < entra) { sinNumeros(); return; } const vale = [0, 1].map((e) => R.falta(C.pct[e])), giraN = Math.floor(ms / 55), dado = (a) => { const r = Math.sin(giraN * 12.9898 + a * 78.233) * 43758.5; return r - Math.floor(r); };
  // Los números corren y se paran de uno en uno: decenas, unidades y, al último, la decimal (en el que decide, cada uno se hace esperar más)
  const p1 = corren * 0.587, p2 = corren * 0.804;
  for (const e of [0, 1]) { const [L] = C.pct[e], dec10 = Math.floor(L / 100), uni = Math.floor(L / 10) % 10; let a = L; if (u < p1) a = 250 + Math.floor(dado(e) * 500); else if (u < p2) a = dec10 * 100 + Math.floor(dado(e) * 100); else if (u < corren) a = dec10 * 100 + uni * 10 + Math.floor(dado(e) * 10); numeros(e, u > 120 && u < plato - 40 ? { t: [dec(a), dec(1000 - a)], cls: fin ? `listo${u > corren + 260 ? (C.g[e] ? " gano" : " no") : ""}` : "", falta: fin ? (vale[e] ? T(`a ${dec(vale[e])} de la mitad`, `${dec(vale[e])} off`) : T("¡PERFECTO!", "PERFECT!")) : "" } : null, () => centros(mundo.platos[e]), () => mundo.platos[e].g.localToWorld(V(0, 0, 1.52))); }
  if (pasa(`c${i}`, u, 0)) { const [, es, en] = PLATILLO[C.c.k]; say(v.extra && i >= R.CORTES ? T("Desempate", "Tiebreaker") : T(`Corte ${i + 1}`, `Cut ${i + 1}`), T(es, en)); audio.efecto("plato"); } if (u > 120 && u < corren && pasa(`g${i}·${Math.floor(u / 90)}`, u, 0, 1e9)) audio.efecto("gira", u / corren); if (pasa(`d${i}`, u, p1)) audio.efecto("para", 0); if (pasa(`e${i}`, u, p2)) audio.efecto("para", 1);
  if (pasa(`f${i}`, u, corren)) { audio.efecto("para", 2); shake = Math.max(shake, 0.5); } if (pasa(`w${i}`, u, corren + 260)) { const dos = C.g[0] && C.g[1], per = vale.some((q) => !q); audio.efecto(per ? "perfecto" : "gano"); if (per) destello(0.6, 300, "#fff2b0"); if (apilados()) say(""); big(dos ? T("¡Iguales!", "Same!") : per ? T("¡PERFECTO!", "PERFECT!") : T(`¡${NOM[C.g[0] ? 0 : 1]}!`, `${NOM[C.g[0] ? 0 : 1]}!`), 1.9, `arriba ${dos ? "" : C.g[0] ? "rojo" : "azul"}`); for (const e of [0, 1]) if (C.g[e]) { const at = mundo.platos[e].g.localToWorld(V(0, 0.5, 0)); brillos(at, 20, [EQUIPO[e], "#ffc93c", "#ffffff"], { up: 5, spread: 3.6, size: 0.32, life: 0.8 }); mundo.dibujo("aro", at, { de: 1, a: 4.6, vida: 0.4, color: "#ffd23a", alto: 0.5, giro: 0 }); } }
}

// ---------- El final ----------
function final(v, t, ms, dt) {
  const w = v.gana, L = 1 - w, LAVA = 3500; cielo(hora_(v), dt); sinNumeros(); marca(v, v.cortes.length); base(sanji);
  if (t < LAVA) { // La pareja que ganó, y Sanji les sirve
    const z = suave(t / LAVA), [a, b] = mejor([5, 8.4], [4.6, 4.5]); escenario({}); ganan(w, t, ms); sanji.x = 0; sanji.z = -0.2; sanji.g.cara("happy", 0.2); sanji.gx = Math.sin(ms / 300) * 0.2; sanji.anim = "wave";
    toma("ganan", { at: [0, 1.75, 0.2], yaw: mix(-0.14, 0.08, z), tilt: 0.07, dist: 13, w: a, h: b, baja: 0.17 }, 30); if (pasa("fin", t, 60)) { destello(1, 380, "#fff6e0"); audio.efecto("gana"); const own = mipuesto(); big(own >= 0 && R.equipo(own) === w ? T("¡Ganaron!", "You both win!") : T(`¡Gana el ${NOM[w].toLowerCase()}!`, `${NOM[w]} wins!`), 3.2, "abajo fin", `${v.w[w]} – ${v.w[L]}`); } for (let i = 0; i < 6; i++) if (pasa(`q${i}`, t, 200 + i * 520)) cuete(); return;
  }
  const u = t - LAVA, z = suave(u / (R.FINAL - LAVA)), [a, b] = mejor([5, 8.4], [4.6, 4]); escenario({ tina: true }); sanji.visible = false; mundo.tina.position.set(-0.5, 0, 1.6); // Y los que no… a lavar los platos
  for (const d of cocina) { base(d); d.visible = d.e === L; d.x = -0.5 + (d.lejos ? 0.78 : -0.78); d.z = 0.55; d.gx = d.lejos ? -0.2 : 0.2; d.g.cara("cry", 0.2); d.sq = 0.08 + Math.sin(ms / 130 + d.q) * 0.05; const q = ms / 150 + (d.lejos ? 2 : 0); d.manos = [V(d.x + 0.3 + Math.cos(q) * 0.16, 0.75, 1.5 + Math.sin(q) * 0.1), V(d.x - 0.3 + Math.cos(q + 1.4) * 0.16, 0.75, 1.5 + Math.sin(q + 1.4) * 0.1)]; }
  if (ms > (final.b ?? 0) && !calm) { final.b = ms + 150; mundo.dibujo("burbuja", V(-0.5 + (Math.random() - 0.5) * 1.8, 0.9, 1.6 + Math.random() * 0.5), { de: 0.12, a: 0.3 + Math.random() * 0.24, vida: 1.5, giro: 0, v: V((Math.random() - 0.5) * 0.5, 0.8 + Math.random() * 0.5, 0) }); }
  toma("lavan", { at: [0.1, 1.35, 1], yaw: mix(0.3, 0.05, z), tilt: 0.14, dist: 13, w: a, h: b, baja: 0.1 }, 30); if (pasa("lava", u, 0)) { mundo.limpia(); destello(0.8, 300); audio.efecto("lava"); big(T("¡A lavar los platos!", "Dish duty!"), 2.4, "abajo"); }
}
/** La pareja que ganó, brincando de gusto. */
function ganan(w, t, ms, baila = false) { for (const d of cocina) { base(d); d.visible = d.e === w; d.x = d.lejos ? 1.42 : -1.42; d.z = 0.9; d.gx = d.lejos ? -0.12 : 0.12; d.anim = baila || t > 1500 ? "dance" : "cheer"; d.y = t < 1500 ? Math.abs(Math.sin(t / 210 + d.q)) * 0.34 : 0; d.g.cara("happy", 0.3); } if (ms > (ganan.b ?? 0) && !calm) { ganan.b = ms + 200; mundo.dibujo("corazon", V((Math.random() - 0.5) * 3, 2.6 + Math.random() * 0.4, 0.8), { de: 0.16, a: 0.42, vida: 1.2, giro: 0, v: V((Math.random() - 0.5) * 0.5, 0.9, 0) }); } }

function espera(ms, dt) { // Antes de empezar: cada quien en su lugar, y puedes practicar con tu punta
  $("cine").classList.remove("on"); corte = null; cielo(0, dt); escenario({ tablas: true }); juzga(ms); if (!tablaDe(0).carne.mod || tablaDe(0).muestra !== 9) { tablaDe(0).muestra = 9; sirve({ k: "solomillo", s: 4242, g: 0 }); xs = [0.9, -0.4, -0.7, 0.8]; } const q = mipuesto(); if (q >= 0 && mio.x !== null) xs[q] = mio.x;
  for (const e of [0, 1]) mundo.cuchillo(tablaDe(e), xs[e * 2], xs[e * 2 + 1]); const fila = vistaDe() === "doble"; for (const d of cocina) { alCuchillo(d, xs[d.q], dt); d.visible = d.seat < 0 || room.seats[d.seat].here; if (fila) { base(d); d.visible = d.seat < 0 || room.seats[d.seat].here; d.x = (d.q - 1.5) * 1.75; d.z = 3.4; d.gx = -d.x * 0.05; d.g.cara("open", 0.2); } }
  if (fila) { sanji.visible = false; toma("espera", { at: [0, 1.35, 3.4], tilt: 0.12, dist: 14, w: 7.6, h: 3.6 }, 30); } // en OBS nadie practica: los cuatro de frente
}

// ---------- Cada cuadro ----------
let view = null, last = performance.now(), idToma = "", vistas = [];
/** Cómo se ven las tablas: «sola» = la tuya en grande y la de los otros en una franja (teléfono parado) · «doble» = una arriba y otra abajo (OBS) · «juntas» = acostado y computadora. */
const vistaDe = () => (innerWidth >= innerHeight ? "juntas" : mipuesto() >= 0 ? "sola" : "doble");
/** Pone una cámara para que la caja `c.w`×`c.h` quepa en lo libre de `box` (pedazo de pantalla en pixeles). */
function lente(cam, box, free, c) {
  const w = Math.max(60, box.w - free.left - free.right), h = Math.max(60, box.h - free.top - free.bottom), tall = Math.max(c.h, (c.w * h) / w), D = c.dist; cam.aspect = box.w / box.h; cam.fov = (2 * Math.atan(((tall / 2 / D) * box.h) / h) * 180) / PI; const ms = performance.now(), q = calm ? 0 : Math.min(1.7, shake) ** 2 * 0.07 * (c.h / 6);
  cam.position.set(c.at[0] + Math.sin(c.yaw ?? 0) * Math.cos(c.tilt) * D, c.at[1] + Math.sin(c.tilt) * D + Math.sin(ms / 17) * q, c.at[2] + Math.cos(c.yaw ?? 0) * Math.cos(c.tilt) * D); cam.lookAt(c.at[0] + Math.sin(ms / 13) * q, c.at[1], c.at[2]); cam.setViewOffset(box.w, box.h, -((free.left - free.right) / 2), -((free.top - free.bottom) / 2), box.w, box.h); cam.updateMatrixWorld(); return tall / h;
}
const CERO = { top: 0, bottom: 0, left: 0, right: 0 };
function camara(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), todo = { x: 0, y: 0, w: W, h: H }; shake = Math.max(0, shake - dt * 2.8); stage.encuadre({ at: a3.set(0, 0, 0), width: 5, height: 5 }, CERO);
  const dos = corte?.id === "platos" && apilados(), como = dos ? "platos" : corte ? "libre" : vistaDe(); if (document.body.dataset.vista !== como) document.body.dataset.vista = como; const cam = stage.camera;
  if (dos) { // los platos, uno arriba y otro abajo
    const hud = $("marca").getBoundingClientRect().bottom + clamp(H * 0.075, 46, 62), h1 = Math.round((H - hud) / 2), h0 = H - h1; idToma = "platos"; view = null; $("corta").style.top = `${h0}px`; vistas = [0, 1].map((e) => ({ cam: e ? otra : cam, box: { x: 0, y: e * h0, w: W, h: e ? h1 : h0 }, e: [e], recorta: true })); let pu = 0; vistas.forEach((v, e) => (pu = lente(v.cam, v.box, { top: (e ? 10 : hud) + 26, bottom: clamp(H * 0.042, 26, 38), left: 4, right: 4 }, { at: [(e ? 1 : -1) * APARTE, 1.42, 0.72], w: 4.7, h: 3.6, tilt: 0.52, dist: 14 }))); $("nums").style.setProperty("--num", `${Math.round(Math.min(0.76 / pu, W * 0.125))}px`); return;
  }
  if (!corte) { // las tablas
    idToma = "tablas"; view = null; const z = 1 - empuja; if (como === "juntas") { const t = $("top").getBoundingClientRect(); porPx = lente(cam, todo, { top: Math.min(74, H * 0.13), bottom: playing() ? H * 0.02 + 8 : H - $("espera").getBoundingClientRect().top + 16, left: 6, right: 6 }, { at: [0, 0.75, -0.25], w: 20.4 * z, h: 7.9 * z, tilt: 0.98, dist: 26 }); vistas = [{ cam, box: todo, e: [0, 1] }]; return void t; }
    if (como === "doble") { const h = Math.round(H / 2); vistas = [0, 1].map((e) => ({ cam: e ? otra : cam, box: { x: 0, y: e * h, w: W, h }, e: [e], recorta: true })); vistas.forEach((v, e) => lente(v.cam, v.box, { top: 6, bottom: 8, left: Math.min(118, W * 0.22), right: 6 }, { at: [(e ? 1 : -1) * LADO, 0.7, -0.15], w: 9.4 * z, h: 7.7 * z, tilt: 0.98, dist: 24 })); return; }
    const e = R.equipo(mipuesto()), r = shown($("rival")), pista = 74; porPx = lente(cam, todo, { top: (r?.height ? r.bottom : $("espera").getBoundingClientRect().bottom) + 4, bottom: pista, left: 4, right: 4 }, { at: [(e ? 1 : -1) * LADO, 0.6, 0], w: 9.6 * z, h: 7.9 * z, tilt: 1.12, dist: 24 }); vistas = [{ cam, box: todo, e: [e] }]; if (!r || r.width < 60) return;
    const box = { x: r.left + 4, y: r.top + 4, w: r.width - 8, h: r.height - 8 }; lente(otra, box, CERO, { at: [(e ? -1 : 1) * LADO, 0.6, 0.1], w: 8.5, h: 3.8, tilt: 1.12, dist: 24 }); vistas.push({ cam: otra, box, e: [1 - e], recorta: true, franja: true }); return;
  }
  const c = corte, pnl = shown($("panel")), cine = $("cine").classList.contains("on"), marcaR = shown($("marca")), free = { top: !playing() ? $("espera").getBoundingClientRect().bottom + 12 : ended ? 16 : cine ? H * 0.05 : marcaR ? (wide ? H * 0.1 : marcaR.bottom + 60) : 20, bottom: pnl && !wide ? H - pnl.top + 6 : (cine ? H * 0.06 : 18) + (c.baja ?? 0) * H, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 }, [x, y, z] = c.at;
  const goal = { x, y, z, w: c.w, h: c.h, yaw: c.yaw, tilt: c.tilt, dist: c.dist, ...free }, cut = !view || (idToma !== c.id && c.sig > 0); idToma = c.id; if (cut) view = goal; else { const e = 1 - Math.exp(-(calm ? 40 : c.sig > 20 ? 60 : c.sig) * dt); for (const key in goal) view[key] += (goal[key] - view[key]) * e; }
  lente(cam, todo, view, { at: [view.x, view.y, view.z], w: view.w, h: view.h, yaw: view.yaw, tilt: view.tilt, dist: view.dist }); vistas = [{ cam, box: todo, e: [0, 1] }];
}
/** Dónde cae un punto del mundo en la pantalla, visto por `v`. */
const project = (p, v = vistas[0]) => { a3.copy(p).project(v.cam); return [v.box.x + ((a3.x + 1) / 2) * v.box.w, v.box.y + ((1 - a3.y) / 2) * v.box.h]; }, vistaDeEquipo = (e) => vistas.find((v) => v.e.includes(e)) ?? vistas[0];
function letras() {
  const cine = $("cine").classList.contains("on"), W = innerWidth, H = innerHeight, tablas = !corte;
  tags.forEach((g, q) => {
    const d = cocina[q], v = vistaDeEquipo(d.e); g.hidden = !d.visible || v.franja || !v.e.includes(d.e) || (cine && idToma !== "muestra") || (cine && Boolean(puesto)); if (g.hidden) return; const cerca = tablas || idToma === "muestra" ? Math.cos(d.gx) < 0 : true;
    if (ended) { const [x, y] = project(a1.set(d.x, 0, d.z + 0.5)), p = enPodio(g, x, y + 2); if (p) g.style.setProperty("--at", `translate(${p[0]}px,${p[1]}px) translateX(-50%)`); return; }
    const w = g.offsetWidth / 2 + 4, alto = g.offsetHeight, plato = idToma === "platos"; let [x, y] = plato ? project(a1.set(d.x, 2.62, d.z), v) : cerca ? project(a1.set(d.x, 0, d.z + 0.55), v) : project(a1.set(d.x, 2.55, d.z), v); y += cerca && !plato ? 0 : -alto; 
    const top = v.box.y + (tablas && !v.recorta ? 4 : 6), bot = v.box.y + v.box.h - alto - (tablas && vistas[1]?.franja ? 58 : 6); g.style.setProperty("--at", `translate(${clamp(x, w, W - w)}px,${clamp(y, top, bot)}px) translateX(-50%)`);
  });
  for (const e of $("pops").children) { const [x, y] = project(e.at()), w = e.offsetWidth * 0.62 + 6; e.style.setProperty("--x", `${clamp(x, w, W - w)}px`); e.style.setProperty("--y", `${Math.max(20, y - e.offsetHeight)}px`); }
  nums.forEach((n, e) => { if (!n.de) return; const p = n.de.puntos(), v = vistaDeEquipo(e), en = p.map((c) => (c ? project(c, v) : null)); if (en[0] && en[1]) { const falta = (n.a[0].offsetWidth + n.a[1].offsetWidth) / 2 + Math.max(8, n.a[0].offsetHeight * 0.32) - Math.abs(en[1][0] - en[0][0]); if (falta > 0) { const s = Math.sign(en[1][0] - en[0][0]) || 1; en[0][0] -= (s * falta) / 2; en[1][0] += (s * falta) / 2; } en[0][1] = en[1][1] = (en[0][1] + en[1][1]) / 2; } n.a.forEach((x, i) => { if (!en[i]) { x.hidden = true; return; } x.style.setProperty("--at", `translate(${en[i][0]}px,${en[i][1]}px) translate(-50%,-50%)`); }); if (!n.f.hidden && n.de.abajo) { const [x, y] = project(n.de.abajo(), v); n.f.style.setProperty("--at", `translate(${clamp(x, n.f.offsetWidth / 2 + 4, W - n.f.offsetWidth / 2 - 4)}px,${y}px) translateX(-50%)`); } });
  // Las flechas de tu mango y la pista, hasta que la muevas
  const q = mipuesto(), v = playing() ? room.view : null, puede = q >= 0 && tablas && !ended && (!v || v.phase === "ronda" || (v.phase === "juego" && now() < v.until)), quieta = mio.x === null; $("flechas").hidden = !puede || !quieta; if (!$("flechas").hidden) { const t = tablaDe(R.equipo(q)); a1.set(xs[q], MADERA + 0.5, (q % 2 ? -1 : 1) * (R.D + 0.45)); t.root.localToWorld(a1); const [x, y] = project(a1, vistaDeEquipo(R.equipo(q))), w = $("flechas").offsetWidth / 2 + 2; $("flechas").style.setProperty("--at", `translate(${clamp(x, w, W - w)}px,${y}px) translate(-50%,-50%)`); [xs[q] * DIR() <= -R.B + 0.05, xs[q] * DIR() >= R.B - 0.05].forEach((tope, i) => ($("flechas").children[i].style.visibility = tope ? "hidden" : "")); }
  $("pista").hidden = !puede || !(quieta || !v); $("top").hidden = !tablas || (!v && q < 0);
}
/** Pone a una persona donde dijo el director. */
function muevePersona(d, dt) {
  const { g } = d; g.root.visible = d.visible; if (!d.visible) return; d.giro += (d.gx - d.giro) * (1 - Math.exp(-dt * 14)); d.pb += (d.brazos - d.pb) * (1 - Math.exp(-dt * 24)); d.squash += (d.sq - d.squash) * (1 - Math.exp(-dt * 34)); const s = d.squash;
  g.anima(d.anim); g.root.scale.set((1 + s * 0.3) * d.esc, (1 - s * 0.36) * d.esc, (1 + s * 0.3) * d.esc); g.root.position.set(d.x, d.y, d.z); g.root.rotation.set(d.rx, d.giro + d.vuelta, d.rz); g.update(dt); g.root.updateMatrixWorld(true);
  if (d.pata > 0.02) { turn(g, "thighR", X, -d.pata * 1.75); turn(g, "shinR", X, d.pata * 0.2); turn(g, "chest", X, -d.pata * 0.25); g.root.updateMatrixWorld(true); }
  if (d.agarra) for (const [lado, z] of [["L", 0.2], ["R", 0.62]]) { const at = d.agarra.localToWorld(V(0, 0.03, d.lado * z)); apunta(g, `upper${lado}`, `fore${lado}`, at, 1); apunta(g, `fore${lado}`, `hand${lado}`, at, 1); }
  if (d.manos) for (const [i, lado] of [[0, "L"], [1, "R"]]) { apunta(g, `upper${lado}`, `fore${lado}`, d.manos[i], 1); apunta(g, `fore${lado}`, `hand${lado}`, d.manos[i], 1); }
}
/** Dibuja lo que toque: una pantalla, o dos pedazos (las sombras se calculan una vez). */
function pinta(dt) {
  const dos = vistas[1] && !vistas[1].franja, solo = (e) => { if (!dos) return; for (const d of cocina) d.g.root.visible = d.visible && (e === null || d.e === e); mundo.platos.forEach((p, q) => (p.g.visible = e === null || q === e)); if (!corte) mundo.tablas.forEach((t, q) => (t.root.visible = e === null || q === e)); }; // una arriba y otra abajo: cada pedazo enseña solo a su pareja
  const H = innerHeight, r = renderer, usa = (b) => { r.setScissorTest(true); r.setViewport(b.x, H - b.y - b.h, b.w, b.h); r.setScissor(b.x, H - b.y - b.h, b.w, b.h); }; if (vistas[0].recorta) usa(vistas[0].box); solo(0); stage.pintar(dt);
  if (vistas[1]) { r.shadowMap.autoUpdate = dos; solo(1); usa(vistas[1].box); r.render(scene, vistas[1].cam); r.shadowMap.autoUpdate = true; solo(null); } if (vistas.length > 1) { r.setScissorTest(false); r.setViewport(0, 0, innerWidth, H); }
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000) * ritmo; last = ms; requestAnimationFrame(loop); if (!room || !crew || !cocina.length) return; k = suave((innerWidth / innerHeight - 0.62) / 0.85); const v = playing() ? room.view : null, dp = paused() ? 0.0001 : dt; muevoMiPunta(dt);
  const sierra = v && ((v.phase === "corta" && now() - v.at < SIERRA) || (v.phase === "juego" && now() > v.until)); empuja += ((sierra ? 0.05 : 0) - empuja) * Math.min(1, dt * 6);
  document.body.classList.toggle("esperando", !v); if (!v) espera(ms, dt); else if (!ended) ({ intro, ronda, juego: partida, corta, platos, final })[v.phase]?.(v, now() - v.at, ms, dp); else { escenario({}); ganan(v.gana, 9999, ms, true); base(sanji); sanji.x = 0; sanji.z = -0.2; sanji.anim = "wave"; sanji.g.cara("happy", 0.2); toma("podio", { at: [0, 1.6, 0.2], tilt: 0.07, dist: 13, ...(innerWidth >= innerHeight ? { w: 5.8, h: 4.4 } : { w: 5, h: 3.7 }) }, 4); }
  for (const d of cocina) muevePersona(d, dp); muevePersona(sanji, dp); camara(dt); mundo.mueve(dp, ms); letras(); pinta(dp);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
addEventListener("pointerdown", () => !OBS && audio.abrir(), { passive: true });
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo se dibuja una vez mientras carga, también lo escondido: así nada se traba a media partida. */
async function calienta() {
  espera(0, 0.016); camara(0.016); for (const d of cocina) { d.visible = true; muevePersona(d, 0.016); } base(sanji); muevePersona(sanji, 0.016); for (const t of mundo.tablas) { t.carne.parte(0.5, -0.5, R.D); t.carne.abre(0.2); } mundo.platos.forEach((p) => { p.carne.pon(modelo(MUESTRA[0].c, renderer)); p.carne.parte(0.5, -0.5, R.D); }); modelo(MUESTRA[1].c, renderer); escenario({ tablas: true, mesa: true, vaca: true, tina: true }); mundo.mueve(0.016, 0); pinta(0.016);
  await stage.calienta(crew, [sanji.g, ...cocina.map((d) => d.g)], mundo.dibujos); mundo.limpia(); for (const t of mundo.tablas) t.carne.entera(); for (const p of mundo.platos) p.cual = -1; view = null;
}

/** El reloj de la prueba: `__corte.ritmo = 0.2` la pone en cámara lenta (0 = quieta) para revisar cada momento. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `lag` = como con internet. */
function demo() {
  real = hora; const names = (HASH.get("a") ?? "@tu,@ana,@roy,@beto").split(",").slice(0, 4), own = HASH.has("ver") || HASH.has("bucle") ? -1 : clamp((Number(HASH.get("yo")) || 1) - 1, 0, names.length - 1), level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, lugares = HASH.get("p")?.split("").map(Number) ?? names.map((_, i) => i);
  const m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [40, 10], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: lugares[i], here: true })), view: null }, s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, hora() + 200, { level, lugares }), tarde = (f) => (lag ? setTimeout(f, lag) : f());
  const send = () => { const q = { ...m, status: s.over ? "done" : "playing", view: JSON.parse(JSON.stringify(R.view(s))), places: R.places(s) }; tarde(() => estado(q)); }, mueve1 = (i, d) => { if (R.move(s, i, d, hora())) { const l = R.ligero(s, i, d); tarde(() => ligero(l)); } };
  if (HASH.has("ya")) R.advance(s, hora()); sala = { jugada: (d) => tarde(() => mueve1(own, d)), ahora: hora, salir() {} }; const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || HASH.has("solo")));
  if (!HASH.has("espera")) setInterval(() => {
    const t = hora(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (any) send(); if (!demo.quietos) solos(s, t, mueve1);
  }, 16);
  demo.s = s; demo.send = send; demo.avanza = () => R.advance(s, hora()); demo.fase = (f) => { const t = hora(); while (s.phase !== f && !s.over) R.advance(s, t); send(); };
  estado(m); if (HASH.has("espera")) return; send();
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(55); await document.fonts?.load?.('400 80px "Lilita One"').catch(() => {}); mundo = crearMundo(stage); progress(75); sanji = persona(c.crear({ color: "#2f7fe0", ropa: TRAJES.sanji.ropa })); await sanji.g.lista; progress(85);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await calienta(); last = performance.now(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__corte = { get room() { return room; }, get cocina() { return cocina; }, stage, mio, get xs() { return xs; }, get mundo() { return mundo; }, get toma() { return corte; }, get sanji() { return sanji; }, set ritmo(r) { hora(); ritmo = r; }, get ritmo() { return ritmo; }, demo, now: () => now(), t: () => room.view && now() - room.view.at };
