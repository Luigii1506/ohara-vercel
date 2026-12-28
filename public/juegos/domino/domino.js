// «Dominó de recompensas»: pantalla, toques y sonido. Las reglas (las mismas de la sala) están en domino-reglas.js; el mundo, en mundo.js.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&d=2][&bucle=1]   en este aparato, sin guardar nada, contra tres que juegan solos (así se ve en Studio)
import * as THREE from "three";
import * as REGLAS from "./domino-reglas.js";
import * as audio from "./domino-audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo, FRENTE, GAP, H as ALTO, LANES, MAXN, zDe } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && (/(?:^|; )ohara-lang=(es|en)/.exec(document.cookie)?.[1] ?? (navigator.language?.toLowerCase().startsWith("es") ? "es" : "en")) === "en", T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin guardar */ } } };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), CONFETI = ["#f7b733", "#2f8df0", "#e8413a", "#22a862", "#ffffff"], RECORD = "ohara-domino-record";
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (k) => k * k * (3 - 2 * k), short = (name) => name.replace(/^@/, "");
addEventListener("contextmenu", (e) => e.preventDefault());

const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62; let mundo, crew, juez, guys = [];
const laneX = (i) => (LANES[room?.seats.length] ?? LANES[4])[i] ?? 0;
const PREMIO = ["30,000,000", "50,000,000", "80,000,000", "100,000,000"]; // de mentiritas, uno por color

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), ended = false, seenPhase = "", countdown = 99, tags = [], cuenta = [];
let taps = [], nTaps = 0, huella = [], lastTap = 0, lastSeen = 0, mine = null, lastSend = 0, sentTo = 0, heard = 0, clacs = -1, topes = new Set(), pateo = false, champion = -1, wasAlto = false;
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view;
const total = (v) => (v.heat ? R.DESEMPATE : R.TIEMPO);
const altoAt = (v, t) => v.altos.find((a) => t >= a.at && t < a.end), falling = (v) => v && (v.phase === "caida" || v.phase === "over");

// ---------- Retratos ----------
const fotos = new Map();
/** La foto del cartel: la misma Ohara chan del juego, con su color, tomada una vez. */
function foto(color) {
  if (fotos.has(color)) return fotos.get(color);
  const s = new THREE.Scene(), g = crew.crear({ color }), r = stage.renderer, S = 512; s.add(new THREE.HemisphereLight(0xffffff, 0xcfc4d8, 2.5)); const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(2, 4, 6); s.add(d, g.root);
  g.anima("stand"); g.cara("happy", 99); for (let i = 0; i < 20; i++) g.update(0.05); g.root.rotation.y = -0.22; g.root.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g.root, true), h = b.max.y - b.min.y, half = h * 0.37, cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 40); cam.position.set(0, b.min.y + h * 0.655, 12);
  const ratio = r.getPixelRatio(), shadow = r.shadowMap.enabled; r.setPixelRatio(1); r.setSize(S, S, false); r.shadowMap.enabled = false; r.setClearColor(0, 0); const target = new THREE.WebGLRenderTarget(S, S, { samples: 4 }); target.texture.colorSpace = THREE.SRGBColorSpace; r.setRenderTarget(target); r.clear(); r.render(s, cam);
  const px = new Uint8Array(S * S * 4); r.readRenderTargetPixels(target, 0, 0, S, S, px); r.setRenderTarget(null); target.dispose(); r.shadowMap.enabled = shadow; r.setPixelRatio(ratio);
  const c = Object.assign(document.createElement("canvas"), { width: S, height: S }), x = c.getContext("2d"), img = x.createImageData(S, S); const gam = (q) => { const f = q / 255; return 255 * (f <= 0.0031308 ? f * 12.92 : 1.055 * f ** (1 / 2.4) - 0.055); };
  for (let y = 0; y < S; y++) for (let i = 0; i < S; i++) { const a = ((S - 1 - y) * S + i) * 4, o = (y * S + i) * 4; for (let k = 0; k < 3; k++) img.data[o + k] = gam(px[a + k]); img.data[o + 3] = px[a + 3]; }
  x.putImageData(img, 0, 0); fotos.set(color, c); return c;
}

function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) { scene.remove(g.root); g.fila.quita(); g.bomba.quita(); } $("tags").replaceChildren(); $("cuenta").replaceChildren(); guys = []; tags = []; cuenta = [];
  room.seats.forEach((s, i) => {
    const color = COLORES[s.color] ?? COLORES[0], own = i === me(), g = crew.crear({ color }), x = laneX(i); g.root.scale.setScalar(SIZE); g.root.position.set(x, 0, 0); g.root.traverse((o) => { if (o.isSkinnedMesh && o.material.side !== THREE.BackSide) o.castShadow = true; }); scene.add(g.root);
    g.color = color; g.bomba = mundo.bomba(x, color); g.fila = mundo.fila(x, mundo.cartel({ color, name: own && s.name === "@tu" ? T("TÚ", "YOU") : short(s.name), face: foto(color), bounty: `฿ ${PREMIO[s.color % 4]}` }), color);
    Object.assign(g, { n: 0, goal: 0, off: 0, births: [], pump: 0, vol: [], dirty: true, wait: 0, x }); guys.push(g);
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", color); $("tags").append(cuida(t)); tags.push(t);
    const c = el("div", {}, nombre(own ? T("TÚ", "YOU") : s.name), el("em", { textContent: "0" })); c.style.setProperty("--c", color); $("cuenta").append(c); cuenta.push(c);
  });
  if (me() >= 0) document.documentElement.style.setProperty("--me", COLORES[room.seats[me()].color] ?? COLORES[0]);
}

// ---------- La fila ----------
const POP = 170, mat = new THREE.Matrix4(), quat = new THREE.Quaternion(), at = V(), size = V(1, 1, 1), up = (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; // sale y se pasa tantito
function planta(g, i, t) {
  if (g.n >= MAXN) return; g.n += 1; g.births.push(t); if (g.births.length > 12) g.births.shift(); g.off += 1; g.pump = 1; g.dirty = true;
  const own = i === me(), p = V(g.x, 0.05, FRENTE + 0.1); if (own || guys.length < 3 || Math.random() < 0.5) mundo.humo(p, own ? 3 : 2, 0.7); if (own) mundo.astillas(p, 2); audio.toque(g.n, own || (me() < 0 && i === 0));
}
/** La Marina la vio: se caen `k` de los de adelante. */
function tira(g, i, k) {
  k = Math.min(k, g.n); if (!k) return; g.n -= k; g.births = []; g.off -= k; g.dirty = true;
  for (let j = 0; j < Math.min(k, 8); j++) { const m = g.libres?.find((q) => !q.visible) ?? (() => { const q = new THREE.Mesh(g.fila.m.geometry, g.fila.mats); q.castShadow = true; (g.libres ??= []).push(q); scene.add(q); return q; })(); m.visible = true; m.position.set(g.x, 0.1, zDe(j)); m.rotation.set(0, 0, 0); m.userData = { v: V((Math.random() - 0.5) * 6, 5 + Math.random() * 3, 1 + Math.random() * 2), s: V(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 10 - 5), life: 1.1 }; }
  mundo.humo(V(g.x, 0.2, FRENTE), 8, 1.3); g.cara("ouch", 1); g.anima("panic"); setTimeout(() => !ended && g.anima("stand"), 800); const own = i === me(); if (own || me() < 0) { pop(V(g.x, 2.1, 0), `−${k}`); audio.efecto("regaño"); } if (own) navigator.vibrate?.(180);
}
function filas(dt, t, v) {
  const drop = falling(v) ? (v.phase === "over" ? 1e9 : t - v.at - R.EMPUJE) : -1;
  for (const g of guys) {
    for (const q of g.libres ?? []) if (q.visible) { const u = q.userData; if ((u.life -= dt) <= 0) { q.visible = false; continue; } u.v.y -= 15 * dt; q.position.addScaledVector(u.v, dt); q.rotation.x += u.s.x * dt; q.rotation.y += u.s.y * dt; q.rotation.z += u.s.z * dt; }
    if (Math.abs(g.off) > 0.002) { g.off *= Math.exp(-17 * dt); g.dirty = true; } else if (g.off) { g.off = 0; g.dirty = true; }
    const young = g.births.length && t - g.births.at(-1) < POP; if (young) g.dirty = true; if (drop >= 0 && !g.quieta) g.dirty = true; if (!g.dirty) continue; g.dirty = false;
    let still = true; const f = g.fila.m;
    for (let k = 0; k < g.n; k++) {
      const b = g.births[g.births.length - 1 - k], a = b === undefined ? 1 : clamp((t - b) / POP), z = Math.min(FRENTE + 0.02, zDe(k - g.off * (k ? 1 : 0))); let th = 0;
      if (drop >= 0) { const s = drop - R.caida(k), step = R.caida(k + 1) - R.caida(k), D = Math.max(230, step * 3.2), rest = k === g.n - 1 ? 1.53 : 1.44; if (s < D + 160) still = false; if (s > 0) { const q = clamp(s / D); th = rest * q * q; if (s > D) th = rest - Math.sin(((s - D) / 160) * Math.PI) * 0.05 * (s < D + 160 ? 1 : 0); } }
      quat.setFromAxisAngle(X, -th); at.set(0, a < 1 ? -0.02 : 0, z); size.set(1, Math.max(0.02, a < 1 ? up(a) : 1), 1); mat.compose(at, quat, size); f.setMatrixAt(k, mat);
    }
    if (drop >= 0 && still) g.quieta = true; f.count = g.fila.o.count = g.n; f.instanceMatrix.needsUpdate = true;
  }
}
function vacia() { for (const g of guys) { Object.assign(g, { n: 0, goal: 0, off: 0, births: [], quieta: false, dirty: true, wait: 0 }); } topes.clear(); $("topes").replaceChildren(); clacs = -1; pateo = false; champion = -1; }

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): el arco con el nombre · Garp · las cuatro plantan unos carteles, los patean y la fila más larga gana · 3, 2, 1. */
const entra = crearEntrada(), E = { garp: 2200, juego: 4000, planta: 4250, corre: 5900, patea: 6700, fin: 8650 }, MUESTRA = [11, 14, 9, 12]; let u = null, muestra = null, corte = false;
function entrada(v, t) {
  u = entra.va(v, t, R.INTRO); muestra = null; $("pad").style.visibility = u >= E.corre && u < E.fin ? "hidden" : ""; if (u === null) return;
  entra.pinta(u, { cine: E.juego, titulo: { de: 300, a: E.garp - 100, chico: T("Planta la fila más larga", "Plant the longest row"), grande: T("Dominó de recompensas", "Bounty Dominoes") }, fichas: [{ de: E.garp + 120, a: E.juego - 60, chico: T("Vigila el vicealmirante", "On watch, Vice Admiral"), grande: "Garp" }] });
  if (entra.pasa("sube", u, 300)) audio.efecto("tope"); if (entra.pasa("garp", u, E.garp)) audio.efecto("entra"); if (entra.pasa("corta", u, E.juego) || entra.pasa("listo", u, E.fin)) entra.destello("#fff", 0.6);
  if (u >= E.fin) { if (guys.some((g) => g.n)) { vacia(); for (const g of guys) { g.anima("stand"); g.gira = 0; g.root.position.z = 0; } corte = true; } return; }
  if (u < E.juego) return;
  // La jugada de muestra se dibuja con lo mismo de la partida: solo la hora y la cuenta son inventadas.
  const players = v.players.map((p, i) => ({ ...p, in: true, n: MUESTRA[i] })), cae = u >= E.corre; muestra = { phase: cae ? "caida" : "play", level: 1, heat: 0, altos: [], players, at: cae ? t - u + E.patea - R.EMPUJE : t - u + E.juego };
  guys.forEach((g, i) => (g.goal = Math.min(MUESTRA[i], Math.max(0, Math.ceil(((u - E.planta) / (E.corre - E.planta - 150)) * MUESTRA[i]))))); if (!cae && guys[me()] && guys[me()].n !== entra.n) { entra.n = guys[me()].n; const b = $("pad").firstElementChild; b.classList.add("a"); setTimeout(() => b.classList.remove("a"), 60); }
  if (entra.pasa("patada", u, E.patea)) { shake = 1; audio.efecto("patada"); guys.forEach((g) => mundo.humo(V(g.x, 0.5, FRENTE), 5, 1.2)); }
  const ms = u - E.patea, f = R.caidos(Math.max(...players.map((p) => p.n)), ms) - 1; if (f < 0) clacs = -1; else if (f > clacs) { clacs = f; audio.clac(f, players.filter((p) => p.n > f).length); }
  if (entra.pasa("gana", u, E.patea + R.caida(MUESTRA[1] - 1) + 260)) { const g = guys[1]; audio.efecto("tope"); brillos(V(g.x, 0.75, zDe(g.n - 1) - 0.7), 18, [g.color, "#ffffff", "#f7b733"], { up: 4, spread: 2.6, size: 0.36, life: 0.9 }); }
}
/** La cámara de las tomas (null = la de la partida). */
function plano() {
  if (u === null || u >= E.juego || !juez) return null; const alta = innerWidth < innerHeight, k = calm ? 0.5 : paso(u, 0, E.garp), base = { yaw: 0, dist: 14 };
  if (u < E.garp) return { ...base, x: 0, y: (alta ? 2.2 : 2.6) + (1 - k) * 1.2, z: -7, w: 11.5 - k * 2.6, h: 9.4 - k * 1.6, yaw: 0.1 - k * 0.1, tilt: 0.07 + k * 0.03, dist: 15 };
  const q = calm ? 0.5 : (u - E.garp) / (E.juego - E.garp); juez.root.getWorldPosition(h1); return { ...base, x: 0.1, y: h1.y + 1.15, z: h1.z, w: 3.7 - q * 0.6, h: 3.5 - q * 0.6, yaw: 0.16 - q * 0.16, tilt: 0.02 };
}

// ---------- Mis toques ----------
/** Lo mío = lo que ya contó la sala + mis toques que todavía no le llegan (con la misma regla). */
function cuentame(v) { const p = v.players[me()]; if (!p) return (mine = null); taps = taps.filter((q) => q.i >= p.seq); mine = { ...p }; for (const q of taps) R.toca(mine, Math.max(q.t, mine.last), v.altos, v.level); }
const canTap = (v, t) => v && v.phase === "play" && !paused() && v.players[me()]?.in && t >= v.at && t >= v.wait && t <= v.until;
function tap(como) {
  audio.abrir(); const v = playing() ? room.view : null, t = now(), g = guys[me()], b = $("pad").firstElementChild; if (!g || ended || MIRA) return; b.classList.add("a"); clearTimeout(tap.off); tap.off = setTimeout(() => b.classList.remove("a"), 70);
  if (!v) { g.pump = 1; mundo.humo(V(g.x, 0.05, FRENTE + 0.1), 2, 0.6); audio.toque((heard = (heard + 1) % 24), true); return; } // esperando: se vale practicar
  if (!canTap(v, t) || !mine) return; const q = { i: nTaps++, t: Math.round(t) }; taps.push(q); if (como) { huella.push(Object.assign(como, { i: q.i, r: v.round, ms: lastTap ? como.at - lastTap : 0, w: Date.now() })); lastTap = como.at; } const r = R.toca(mine, Math.max(q.t, mine.last), v.altos, v.level);
  if (r > 0) { planta(g, me(), t); g.goal = g.n; navigator.vibrate?.(8); } else if (r < 0) { tira(g, me(), -r); g.goal = g.n; } else g.pump = Math.max(g.pump, 0.5);
}
function manda() {
  const v = playing() ? room.view : null; if (!v || v.phase !== "play" || !taps.length || paused()) return; const w = Date.now(), last = taps.at(-1).i; if (w - lastSend < (last >= sentTo ? 110 : 650)) return;
  const part = taps.slice(0, 40), t0 = part[0].t; lastSend = w; sentTo = part.at(-1).i + 1; sala.jugada({ i: part[0].i, t: t0, d: part.map((q) => q.t - t0) });
}
/** Cómo toqué (dónde, cuánto apreté…), para saber si fue un dedo: ver domino-reglas.js. Se manda aparte y sin prisa; no cambia el juego. */
function mandaHuella() {
  const v = playing() ? room.view : null, w = Date.now(); if (!v || !huella.length || paused() || room.status !== "playing" || w - lastSeen < 250) return;
  const head = huella[0], part = []; for (const q of huella) { if (part.length >= 16 || q.k !== head.k || q.r !== head.r || q.i !== head.i + part.length || (q.dur === undefined && w - q.w < 900)) break; part.push(q); }
  if (!part.length || (part.length < 16 && v.phase === "play" && w - head.w < 1500)) return; lastSeen = w; huella.splice(0, part.length);
  sala.jugada({ h: head.i, r: head.r, k: head.k, w: innerWidth, a: innerHeight, d: part.flatMap((q) => [Math.min(9999, Math.round(q.ms)), Math.round(q.x), Math.round(q.y), Math.min(999, Math.round(q.dur ?? 0)), Math.min(999, Math.round(q.s))]) });
}
const abajo = new Map(), suelta = (id, e) => { const q = abajo.get(id); if (q) { q.dur = Math.max(1, e.timeStamp - q.at); abajo.delete(id); } };
const toque = (id, e, k, x, y, s) => { const q = { at: e.timeStamp, k: e.isTrusted ? k : "x", x, y, s }; abajo.set(id, q); return q; };
for (const n of ["pointerup", "pointercancel"]) addEventListener(n, (e) => suelta(e.pointerId, e));
addEventListener("keyup", (e) => suelta(e.code, e));
const libre = (e) => e.target.closest?.("button,a,#panel");
addEventListener("pointerdown", (e) => { if (libre(e)) return; e.preventDefault(); if (e.pointerType !== "mouse" || e.button === 0) tap(toque(e.pointerId, e, e.pointerType === "mouse" ? "m" : "t", e.clientX, e.clientY, Math.max(e.width, e.height) * 10)); }, { passive: false });
document.addEventListener("touchstart", (e) => { if (!libre(e)) e.preventDefault(); }, { passive: false });
addEventListener("keydown", (e) => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || libre(e) || !/^(Space|Enter|Arrow\w+|Key[A-Z])$/.test(e.code)) return; e.preventDefault(); tap(toque(e.code, e, "k", e.keyCode, 0, 0)); });

// ---------- Textos ----------
let said = ""; function say(text, small = "", tu = false) { const k = text + small + tu; if (k === said) return; said = k; $("say").hidden = !text; $("say").classList.toggle("tu", tu); $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
/** El sacrificio: el botón y la animación (motor/sacrificio.js). */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags.map((g) => g.t ?? g), real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, esconde: (i) => { const g = guys[i]; g.bomba.g.visible = false; if (g.n) { for (let q = 0; q < g.n; q += 4) mundo.humo(V(g.x, 0.4, zDe(q)), 2, 1.1); g.n = 0; g.births = []; g.off = 0; g.dirty = true; } g.goal = 0; } });
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight, box.z]; };
function pop(p, text) { if (calm) return; const [x, y] = project(p), e = el("div", { className: "pop", textContent: text }); e.style.setProperty("--x", `${x}px`); e.style.setProperty("--y", `${y}px`); $("pops").append(e); setTimeout(() => e.remove(), 950); }

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = room.stakes?.berries?.filter(Boolean) ?? [];
  const line = b.map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: T("Entra a oharatcg.com\u200b/juegos", "Go to oharatcg.com\u200b/juegos") })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Toca lo más rápido que puedas: cada toque planta un cartel. Gana la fila más larga. Ya puedes practicar.", "Tap as fast as you can: every tap plants a poster. The longest row wins. Go ahead and practice.") })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const list = el("div", { id: "lista" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [T(`${p.score} ${p.score === 1 ? "cartel" : "carteles"}`, `${p.score} ${p.score === 1 ? "poster" : "posters"}`), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", COLORES[s.color] ?? COLORES[0]); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${room.seats[won.seat].name} se lleva: `, `${room.seats[won.seat].name} takes home: `) + room.stakes.prizes[i].name));
  const best = Number(store.get(RECORD)) || 0, record = own && !MIRA && own.score > 0 ? el("p", { className: "record", textContent: own.score > best ? T(`¡Récord tuyo! ${own.score} carteles`, `New personal best! ${own.score} posters`) : T(`Tu récord: ${best}`, `Your best: ${best}`) }) : null; if (own && !MIRA && own.score > best) store.set(RECORD, String(own.score));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${room.seats[won.seat].name}!`, `${room.seats[won.seat].name} wins!`) }), list, ...(record ? [record] : []), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  $("panel").hidden = false; $("pad").hidden = $("say").hidden = $("cuenta").hidden = true; said = ""; $("topes").replaceChildren(); aparece(won.seat); guys[won.seat].cara("happy");
  audio.volumen(0.12); audio.efecto("gana"); const p = guys[won.seat].root.position; for (let k = 0; k < 7; k++) setTimeout(() => brillos(V(p.x, 1.9, p.z), 22, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
/** La ganadora cae del cielo al final de su fila y baila. */
function aparece(i) { if (champion === i || !guys[i]) return; champion = i; const g = guys[i]; g.cae = 7; g.anima("cheer"); }

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { $("pad").hidden = me() < 0 || MIRA || ended; if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { guys[i]?.salto(); audio.efecto("entra"); } }); $("espera").hidden = false; return waiting(); }
  $("espera").hidden = true; if (paused() !== quieto) pausa(); const v = m.view;
  if (seenPhase !== `${v.phase}${v.round}`) { seenPhase = `${v.phase}${v.round}`; phase(v); }
  $("pad").hidden = me() < 0 || MIRA || ended || falling(v) || !v.players[me()]?.in;
  if (v.phase === "play") cuentame(v);
  v.players.forEach((p, i) => { const g = guys[i]; if (!g || v.phase === "intro" || v.phase === "empate") return; g.goal = i === me() && v.phase === "play" ? mine.n : p.n; });
}
let quieto = false;
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); }
function phase(v) {
  if (v.phase === "intro" || v.phase === "empate") { countdown = 99; vacia(); guys.forEach((g, i) => { g.anima(v.players[i].in ? "stand" : "sit"); g.root.position.set(g.x, 0, 0); g.cae = 0; g.gira = 0; }); audio.volumen(0.3); audio.correr(false); $("cuenta").hidden = true; }
  if (v.phase === "empate") { big(T("¡Empate!", "It's a tie!"), 2.2); audio.efecto("gana"); }
  if (v.phase === "play") { vacia(); taps = []; lastTap = 0; nTaps = sentTo = v.players[me()]?.seq ?? 0; countdown = 99; big(T("¡Ya!", "Go!"), 0.8); audio.efecto("turno"); audio.correr(true); guys.forEach((g, i) => g.anima(v.players[i].in ? "stand" : "sit")); }
  if (v.phase === "caida") { audio.correr(false); audio.volumen(0.14); big(T("¡Tiempo!", "Time's up!"), 1.4); audio.efecto("tiempo"); cuenta.forEach((c, i) => { c.className = ""; c.hidden = !v.players[i].in; c.querySelector(".lugar")?.remove(); c.lastElementChild.textContent = "0"; }); }
  if (v.phase === "over") { ended = true; setTimeout(podium, 250); }
}

// ---------- Cada cuadro ----------
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), h1 = V(), h2 = V();
/** Gira un hueso visto desde el cuerpo (como los gestos del avatar). Va después de `update`, que lo regresa en cada cuadro. */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const Zax = V(0, 0, 1);
function gente(dt, t, v) {
  const kick = v?.phase === "caida" ? (t - v.at - R.EMPUJE) / 1000 : v?.phase === "over" ? 9 : -9;
  guys.forEach((g, i) => {
    // Los demás: se van poniendo al día con lo que dijo la sala (uno por uno, para que se vea parejo).
    if (g.goal > g.n && t >= g.wait) { const behind = g.goal - g.n; planta(g, i, t); g.wait = t + (behind > 5 ? 16 : v?.phase === "caida" ? 16 : 62); }
    if (g.goal < g.n) tira(g, i, g.n - g.goal);
    g.pump = Math.max(0, g.pump - dt * 9); g.apr = (g.apr ?? 0) + ((v && (v.phase === "play" || v.phase === "intro") && v.players[i].in ? 1 : v ? 0 : 1) - (g.apr ?? 0)) * Math.min(1, dt * 8);
    const inn = !v || v.players[i].in, goal = kick > -2.3 && kick < 50 && inn && champion !== i ? Math.PI : champion === i ? 2.86 : 0; g.gira = (g.gira ?? 0) + (goal - (g.gira ?? 0)) * Math.min(1, dt * 9); g.root.rotation.y = g.gira; g.root.rotation.x = 0; let y = 0;
    if (inn && v?.phase === "caida") { if (kick > -0.7 && kick < 0.5) { const k = clamp((kick + 0.7) / 0.7); y = Math.sin(clamp((kick + 0.55) / 0.75) * Math.PI) * 0.5; g.root.position.z = -0.42 * ease(k); } else if (kick >= 0.5 && !g.mira) { g.mira = true; g.anima("cheer"); } } else if (champion !== i) { g.root.position.z *= 0.8; g.mira = false; }
    if (champion === i) { g.cae = Math.max(0, g.cae - dt * 11); y = g.cae + 0.13; g.root.position.z = zDe(Math.max(0, g.n - 1)) - 0.75; if (!g.cae && !g.llego) { g.llego = true; g.anima("dance"); mundo.humo(V(g.x, 0.2, g.root.position.z), 9, 1.3); audio.efecto("tope"); } } else g.llego = false;
    g.root.position.y = y; g.update(dt);
    // Bombea: los brazos agarran el manubrio y todo el cuerpo se agacha con él.
    const a = g.apr, p = Math.sin(clamp(g.pump) * Math.PI * 0.5);
    if (a > 0.02) { turn(g, "spine", X, a * (0.06 + p * 0.3)); turn(g, "upperL", X, -a * (0.62 - p * 0.18)); turn(g, "upperR", X, -a * (0.62 - p * 0.18)); turn(g, "foreL", X, -a * (0.55 - p * 0.3)); turn(g, "foreR", X, -a * (0.55 - p * 0.3)); turn(g, "head", X, -a * p * 0.12); }
    if (inn && v?.phase === "caida" && kick > -0.55 && kick < 0.35) { const k = Math.sin(clamp((kick + 0.3) / 0.6) * Math.PI); turn(g, "thighR", X, -1.5 * k); turn(g, "spine", X, -0.35 * k); turn(g, "upperL", Zax, 0.7 * k); turn(g, "upperR", Zax, -0.7 * k); }
    let hy = 0.86; if (a > 0.5 && g.bones.handL) { g.root.updateMatrixWorld(true); hy = (g.bones.handL.getWorldPosition(h1).y + g.bones.handR.getWorldPosition(h2).y) / 2; g.bomba.g.position.z = (h1.z + h2.z) / 2 + 0.03; } g.bomba.mango.position.y += (Math.max(0.42, hy) - g.bomba.mango.position.y) * (a > 0.9 ? 1 : Math.min(1, dt * 14));
  });
  if (juez) {
    const alto = v?.phase === "play" && !paused() ? v.altos.find((x) => t < x.end) : null, near = alto && t >= alto.at - 420, want = v && (v.phase === "play") && room.view.level > 1 ? (near ? 0 : Math.PI) : 0;
    juez.gira = (juez.gira ?? 0) + (want - (juez.gira ?? 0)) * Math.min(1, dt * 13); juez.root.rotation.y = juez.gira; juez.root.visible = mundo.arch.visible;
    const name = near ? "stand" : v?.phase === "play" && juez.nivel === 1 ? "cheer" : v ? "stand" : "wave"; juez.anima(name); juez.update(dt); if (near) { turn(juez, "upperR", X, -1.45); turn(juez, "spine", X, 0.12); }
  }
}
let view = null, shake = 0;
function camara(dt, t, v) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pad = shown($("pad")), pnl = shown($("panel")), n = room.seats.length;
  const free = { top: ended ? 20 : MIRA ? 50 : 66, bottom: pnl && !wide ? H - pnl.top + 6 : pad && !wide ? H - pad.top + 4 : wide && !falling(v) ? 62 : 10, left: 8, right: wide && pnl ? W - pnl.left + 14 : 8 }, w = n >= 4 ? 6.9 : n === 3 ? 5.6 : 4.4;
  let goal = { x: 0, y: wide ? 2.75 : 3.5, z: -1.2, w, h: wide ? 7.5 : 5.6, yaw: 0, tilt: wide ? 0.27 : 0.3, dist: 14 }, k = 4.5;
  if (!v) goal = { ...goal, yaw: Math.sin(t / 5200) * 0.22 };
  if (falling(v)) {
    const ms = t - v.at - R.EMPUJE, top = Math.max(1, ...v.players.map((p) => p.n)), f = ms < 0 ? 0 : Math.min(top - 1, R.caidos(top, ms)), live = v.players.flatMap((p, i) => (p.n > f ? [guys[i].x] : [])), cx = live.length ? live.reduce((a, b) => a + b, 0) / live.length : 0;
    goal = { x: cx * 0.6, y: 0.35, z: zDe(f) - (ms < 0 ? 0 : wide ? 0.6 : -1.3), w: wide ? 8.5 : 6.8, h: wide ? 5.6 : 8, yaw: wide ? 2.35 : 2.72, tilt: wide ? 0.5 : 0.56, dist: 15 }; k = ms < 0 ? 2.6 : 5;
    if (ended) { const g = guys[(room.places ?? R.places(v))[0].seat]; goal = { x: g.x, y: 1, z: zDe(Math.max(0, g.n - 1)) - 0.6, w: 3.4, h: 3, yaw: 2.86, tilt: 0.26, dist: 7.5 }; k = 3.4; }
  }
  if (muestra && falling(v)) k = 5.5; const toma = plano(); if (toma) { view = { ...toma, ...entra.libre }; corte = true; } else if (!view || corte) { view = { ...goal, ...free }; corte = false; } const q = toma ? 0 : 1 - Math.exp(-(calm ? 60 : k) * dt); for (const [key, val] of Object.entries({ ...goal, ...free })) view[key] += (val - view[key]) * q;
  shake = Math.max(0, shake - dt * 3); const p = V(view.x, view.y + (calm ? 0 : Math.sin(t / 17) * shake * 0.12), view.z); stage.encuadre({ at: p, width: view.w, height: view.h, tilt: view.tilt, dist: view.dist }, view);
  const c = Math.cos(view.tilt) * view.dist; camera.position.set(p.x + Math.sin(view.yaw) * c, p.y + Math.sin(view.tilt) * view.dist, p.z + Math.cos(view.yaw) * c); camera.lookAt(p); camera.updateMatrixWorld();
  mundo.arch.visible = Math.cos(view.yaw) > 0.55 && !falling(v); return p;
}
function etiquetas(v, t) {
  const cae = falling(v), n = room.seats.length, gap = n > 1 ? project(V(laneX(1), 0, 0.9))[0] - project(V(laneX(0), 0, 0.9))[0] - 8 : 150, w = Math.min(150, gap);
  // A sus pies y nunca fuera de la pantalla (en vertical quedaban abajo de la orilla: en el stream no se veía ninguno); al caer las filas, arriba de cada quien mientras salga en cuadro.
  const pad = !$("pad").hidden && innerWidth < innerHeight ? $("pad").firstElementChild.getBoundingClientRect().top : innerHeight;
  const lista = cae && !$("cuenta").hidden ? $("cuenta").getBoundingClientRect() : null; // la lista ya dice los nombres: uno que quede a medias debajo solo estorba
  tags.forEach((g, i) => {
    const p = guys[i].root.position, [x, y, z] = project(cae ? V(p.x, p.y + 2.35, p.z) : V(laneX(i), 0, 1.05)), fuera = ended || (cae && (topes.has(i) || z > 1 || x < 0 || x > innerWidth || y < 60 || y > innerHeight || (lista && x - 60 < lista.right && y - 30 < lista.bottom))); g.hidden = fuera; if (fuera) return;
    g.style.setProperty("--w", cae ? "max-content" : `${w}px`); g.style.setProperty("--at", cae ? `translate(${Math.min(innerWidth - 4 - g.offsetWidth / 2, Math.max(4 + g.offsetWidth / 2, x))}px,${y}px) translate(-50%,-100%)` : `translate(${x - w / 2}px,${Math.min(y + 4, pad - g.offsetHeight - 6)}px)`); g.classList.toggle("out", v ? !v.players[i].in : !room.seats[i].here);
  });
  if (v?.phase !== "caida" || muestra) return; const ms = t - v.at - R.EMPUJE; $("cuenta").hidden = ms < -400 || ended;
  if (!pateo && ms >= 0) { pateo = true; shake = 1; audio.efecto("patada"); navigator.vibrate?.(60); guys.forEach((g, i) => v.players[i].in && mundo.humo(V(g.x, 0.5, FRENTE), 5, 1.2)); }
  const top = Math.max(0, ...v.players.map((p) => p.n)), f = R.caidos(top, ms) - 1; if (f > clacs) { clacs = f; audio.clac(f, v.players.filter((p) => p.n > f).length); }
  const order = v.players.map((p) => p.n).sort((a, b) => b - a);
  v.players.forEach((p, i) => {
    if (!p.in) return; const k = R.caidos(p.n, ms), c = cuenta[i], done = ms > R.caida(Math.max(0, p.n - 1)) + 260; c.lastElementChild.textContent = k; c.classList.toggle("va", !done && ms > 0); c.classList.toggle("fin", done);
    const at = V(guys[i].x, 0.75, zDe(Math.max(0, p.n - 1)) - 0.7); let b = $(`t${i}`);
    if (done && !topes.has(i)) { topes.add(i); const place = order.indexOf(p.n) + 1; b = el("div", { className: "tope", id: `t${i}` }, el("span", { textContent: p.n }), nombre(i === me() ? T("TÚ", "YOU") : room.seats[i].name)); b.style.setProperty("--c", guys[i].color); $("topes").append(b); c.firstElementChild.after(el("i", { className: "lugar", textContent: T(`${place}.º`, ["1st", "2nd", "3rd", "4th"][place - 1]) })); audio.efecto("tope"); shake = 0.6; brillos(at, 16, [guys[i].color, "#ffffff", "#f7b733"], { up: 4, spread: 2.6, size: 0.36, life: 0.9 }); if (place === 1 && order[1] !== p.n) setTimeout(() => aparece(i), 500); }
    if (b) { const [x, y, z] = project(champion === i ? at.clone().add(V(0, 2.1, 0)) : at); b.style.setProperty("--x", `${x}px`); b.style.setProperty("--y", `${y}px`); b.hidden = z > 1; }
  });
}
function script(v, t) {
  const alto = v?.phase === "play" && !paused() ? altoAt(v, t) : null; $("alto").hidden = !alto; $("pad").classList.toggle("alto", Boolean(alto)); if (Boolean(alto) !== wasAlto) { const [b, small] = $("pad").firstElementChild.children; b.textContent = alto ? T("¡ALTO!", "STOP!") : T("¡DALE!", "TAP!"); small.textContent = alto ? T("Si tocas, se te caen carteles", "Tap now and you lose posters") : T("Toca donde sea, con los dos pulgares", "Tap anywhere, use both thumbs"); }
  if (alto && !wasAlto) { big(T("¡ALTO!", "STOP!"), (alto.end - alto.at) / 1000, true); audio.efecto("alto"); navigator.vibrate?.([40, 40, 40]); } if (!alto && wasAlto && v?.phase === "play") { big(T("¡Sigue!", "Go on!"), 0.6); audio.efecto("sigue"); } wasAlto = Boolean(alto);
  const clock = $("reloj"); clock.hidden = !v || v.phase !== "play" || ended; if (!v || ended) return; const own = v.players[me()], heat = v.heat ? T(`Desempate ${v.heat}`, `Tiebreak ${v.heat}`) : "";
  if (paused()) { say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), heat); $("pad").classList.add("no"); return; }
  if (v.phase === "intro" || v.phase === "empate") {
    const left = Math.ceil((v.until - t) / 1000); say(v.phase === "empate" ? tied(v) : v.level > 1 ? T("Toca rapidísimo… y para si Garp voltea", "Tap like crazy… and stop if Garp turns around") : T("Toca lo más rápido que puedas", "Tap as fast as you can"), heat); if (muestra?.phase === "caida") say(T("¡La fila más larga gana!", "The longest row wins!"), heat);
    if (left !== countdown && left <= 3 && left > 0) { big(String(left), 0.9); audio.efecto("cuenta"); } countdown = left; $("pad").classList.toggle("no", muestra?.phase !== "play");
  }
  if (v.phase === "play") {
    const wait = Math.ceil((v.wait - t) / 1000); if (wait > 0 && wait !== -countdown) { big(String(wait), 0.9); audio.efecto("cuenta"); countdown = -wait; }
    const left = Math.max(0, Math.ceil((total(v) - R.corrido(v, Math.max(t, v.wait))) / 1000 - 0.02)); clock.textContent = left; clock.classList.toggle("poco", left <= 5 && !alto); if (left !== countdown && wait <= 0) { if (left <= 5 && left > 0) audio.efecto("tic"); countdown = left; }
    say(alto && !sacri.mirando() ? T("¡No toques!", "Don't tap!") : !own ? T("¡A plantar carteles!", "Plant those posters!") : own.in ? T("¡Más rápido!", "Faster!") : sacri.mirando() ?? T("Mirando el desempate…", "Watching the tiebreak…"), heat, Boolean(own?.in && !alto)); $("pad").classList.toggle("no", !canTap(v, t));
  }
  if (v.phase === "caida") say(T("¿Quién puso más?", "Who planted the most?"), heat);
}
function tied(v) { const names = v.players.flatMap((p, i) => (p.in ? [i === me() ? T("tú", "you") : room.seats[i].name] : [])), last = names.pop(); return T(`Otra vez: ${names.join(", ")} y ${last}`, `Again: ${names.join(", ")} and ${last}`); }
let last = performance.now();
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew) return; const t = now(), v = playing() ? room.view : null;
  entrada(v, t); const w = muestra ?? v; manda(); mandaHuella(); script(v, t); const p = camara(dt, t, w); gente(dt, t, w); filas(dt, t, w); etiquetas(w, t); mundo.mueve(dt, performance.now(), V(p.x, 0, p.z - (falling(w) ? 1 : 5))); sacri.pinta(dt); stage.pintar(dt);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);

const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Quien está en el arco: Ohara chan de Garp. En Fácil echa porras; en los demás voltea («¡ALTO!»). */
function sube(level) { juez = crew.crear({ color: COLORES[0], ropa: TRAJES.garp.ropa }); juez.nivel = level; juez.root.scale.setScalar(0.95); juez.root.position.set(0, 4.44, 0.1); juez.root.traverse((o) => { if (o.isSkinnedMesh && o.material.side !== THREE.BackSide) o.castShadow = true; }); mundo.arch.add(juez.root); }

/** En este aparato, sin internet: las mismas reglas y tres que juegan solos (cada una con su velocidad). */
function demo() {
  const own = HASH.has("ver") ? -1 : 0, level = Number(HASH.get("d")) || 1, m = { t: "s", me: own, status: "waiting", error: null, places: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: ["@tu", "@roy", "@ana", "@beto"].map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  const s = R.create(4, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Date.now() + 300, { level, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; m.view = JSON.parse(JSON.stringify(R.view(s))); m.places = R.places(s); estado({ ...m }); };
  const rate = [6.6, 8.1, 7.1, 5.4].map((r) => r * (0.92 + Math.random() * 0.16)), next = [0, 0, 0, 0], torpe = [0.25, 0.15, 0.35, 0.5].map((p) => () => Math.random() < p); let round = 0, plan = {};
  sala = { jugada: (d) => { if (R.move(s, own, d, Date.now())) send(); }, ahora: () => Date.now(), salir() {} };
  setInterval(() => {
    const t = Date.now(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; }
    if (s.phase === "play") { if (round !== s.round) { round = s.round; next.fill(s.at + 250); plan = {}; }
      s.players.forEach((p, i) => { if ((i === own && !HASH.has("solo")) || !p.in || t > s.until || t < next[i]) return; const a = s.altos.find((x) => t >= x.at && t < x.end); if (a) { const key = `${a.at}:${i}`; plan[key] ??= a.at + (torpe[i]() ? 520 : 230); if (t > plan[key]) return; } any = R.move(s, i, { i: p.seq, t, d: [0] }, t) || any; next[i] = t + (1000 / rate[i]) * (0.75 + Math.random() * 0.5); }); }
    if (sacri.prueba(R, s, t) || any) send();
  }, 16);
  estado(m); send();
}
(async () => {
  try {
    progress(20); const [c] = await Promise.all([cargar(stage.grad, AVATAR), document.fonts.load('40px "Lilita One"', "¡ALTO! ฿").catch(() => {})]); progress(80); mundo = crearMundo(stage, { arco: T("DOMINÓ DE RECOMPENSAS", "BOUNTY DOMINOES"), busca: T("SE BUSCA", "WANTED") }); c.listo(stage.renderer);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room);
    const nivel = () => { const l = room.view?.level; if (l && juez?.nivel !== l) { if (juez) mundo.arch.remove(juez.root); sube(l); } }; sube(1); setInterval(nivel, 300); nivel();
    await stage.calienta(crew, [juez, ...guys]); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__domino = { get room() { return room; }, get guys() { return guys; }, get view() { return view; }, stage, tap };
