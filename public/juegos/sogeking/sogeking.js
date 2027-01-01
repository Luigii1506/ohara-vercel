// «Sogeking contra Van Augur»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en sogeking-reglas.js; las azoteas, en escondites.js; la conexión, en ../motor/sala.js.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&yo=2][&ver=1][&solo=1][&d=2][&rondas=5][&vidas=1][&aguante=2][&dura=45][&lejos=2][&lag=160][&bucle=1][&ya=1][&espera=1][&lado=1][&seed=7][&a=@uno,@dos]   en este aparato, sin guardar nada
// Lugar 0 = Sogeking, 1 = Van Augur. En primera persona; en el teléfono, acostado o parado según las reglas (`room.lado`): el pulgar izquierdo camina, el derecho apunta. MANTENER el botón = la mira; SOLTAR = el tiro. Si enfrente está tu
// propio escondite, soltar solo baja el arma (así se cancela). Tu cuerpo y tu tiro se ven al instante; al rival se le ve un poquito atrás (`tarda`), y el tiro manda dónde lo estabas viendo.
// La bala se ve ir (`vuelos`) y el golpe se dice hasta que la sala lo confirma: si el otro ya se había tapado en su pantalla, no le da. Primero se ve el golpe tal como pasó (`R.VIVO`) y luego la repetición con la bala.
// Quien solo mira (y OBS) ve a los dos a la vez, cada quien en su mitad.
import * as THREE from "three";
import { calm, crearEscena } from "../motor/escena.js";
import { AVATAR, COLORES, cargar } from "../motor/avatar.js";
import { TRAJES } from "../motor/ropa.js";
import { crearMira } from "../motor/mira.js";
import { avisos, entrar } from "../motor/sala.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { corto, cuida, enPodio, nombre } from "../motor/nombre.js";
import { crearMundo } from "./mundo.js";
import { crearArma } from "./armas.js";
import { crearBots } from "./sogeking-bot.js";
import { OJOS, PLANOS, TIPOS, alla, choca, hacia, mueve, ojo, rumbo, salida, seVe } from "./escondites.js";
import * as R from "./sogeking-reglas.js";
import * as S from "./sogeking-audio.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.has("obs"), DEMO = !TOKEN, SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const PI = Math.PI, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, ms = () => performance.now(), suave = (k) => k * k * (3 - 2 * k);
const ROL = ["Sogeking", "Van Augur"], ROPA = ["sogeking", "augur"], LUZ = ["#ffc53a", "#3fd0c6"], FOV = 50, FOV_MIRA = 17, MANDA = 50, CONFETI = ["#ffc53a", "#fff6e2", "#6fd3cb", "#ff9c6a"], TEMBLOR = 75;

// ---------- Escena y controles ----------
const canvas = $("c"), stage = crearEscena(canvas), { scene, camera, renderer } = stage; camera.near = 0.07; scene.add(camera);
let sens = 1; try { sens = Number(localStorage.getItem("ohara-mira-sens")) || 1; } catch { /* sin guardar */ }
let alzada = 0, solto = 0, fijo = null, dos = false; // `alzada` = desde cuándo trae la mira puesta (0 = no) · `solto` = levantó el dedo: toca disparar · `fijo` = a dónde apuntaba justo en ese momento (lo que se mueva después ya no cuenta) · `dos` = clic derecho: la mira se queda puesta y el izquierdo dispara luego luego
const mira = crearMira({ caja: $("caja"), palanca: $("palanca"), sirve: () => activo(), aprieta: (b) => { if (b === "dos") { dos = true; return sube(); } if (b !== "uno") return; $("uno").classList.add("ap"); if (dos && alzada) jala(); else sube(); }, suelta: (b, real) => { if (b === "dos") { dos = false; if (!solto) alzada = 0; return; } if (b !== "uno") return; $("uno").classList.remove("ap"); if (dos && real) return; if (alzada && real) jala(); else alzada = 0; }, teclas: { Space: "uno", Enter: "uno" }, clics: { 0: "uno", 2: "dos" } });
let dpr = Math.min(devicePixelRatio || 1, mira.tactil ? 1.75 : 2), lento = 0;
function encuadra() { const s = renderer.getSize(new THREE.Vector2()); if (s.x !== mira.W || s.y !== mira.H || renderer.getPixelRatio() !== dpr) { renderer.setPixelRatio(dpr); renderer.setSize(mira.W, mira.H, false); } }

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), base = null, crew = null, mundo = null, ended = false, quieto = false, seenPhase = "", seenRonda = "", qn = 0, vistoN = 0, vivo = false;
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => Boolean(room && (room.status === "playing" || room.status === "done") && room.view), now = () => real(), arroba = (i) => room.seats[i]?.name ?? ROL[i], color = (i) => COLORES[(room.seats[i]?.color ?? i) % COLORES.length];
/** De qué lado juego (quien practica solo, según su lugar). */
const lado = () => Math.max(0, me()), mio = () => base?.players[me()] ?? null;
const modo = () => { if (!room || !crew) return "nada"; if (ended) return "podio"; if (!playing()) return me() >= 0 && !OBS ? "ensayo" : "vuelo"; const p = base?.phase; if (!p || p === "intro") return "intro"; if (p === "cae" || p === "over") return "cae"; return me() >= 0 ? "juega" : "mira"; };
const activo = () => { const m = modo(); return !SOLO && !paused() && (m === "ensayo" || m === "juega"); };
/** De una azotea al mundo, y hacia dónde ve la cámara o una persona con ese giro. */
const enMundo = (i, x, y, z) => mundo.alMundo(i, x, y, z), giroCam = (i, g) => (i ? PI - g : -g), giroCuerpo = (i, g) => (i ? -g : PI - g), rumboM = (i, g, a) => { const [x, y, f] = rumbo(g, a); return i ? V(-x, y, f) : V(x, y, -f); };
/** Por dónde va cada quien: lo que llegó, con su hora, para pintarlo un poquito atrás y parejo. `tarda` se acomoda solo a tu internet. */
const rastros = [null, null]; let tarda = 130;
function llega(i, p, t, corta = false) {
  const u = { t, x: p.x, z: p.z, g: p.g / 1e4, a: p.a / 1e4, m: p.m }; let r = rastros[i]; if (!r || corta) { rastros[i] = { ...u, buf: [u], v: 0, k: 0, tiro: r?.tiro ?? 0, pasos: 0 }; return; }
  const b = r.buf, l = b.at(-1); if (t <= l.t) return; if (t - l.t > 220) b.push({ ...l, t: t - 90 }); b.push(u); if (b.length > 40) b.shift(); if (!OBS || true) { const q = now() - t; tarda += (clamp(q + 45, 80, 260) - tarda) * (q + 45 > tarda ? 0.35 : 0.02); }
}
function anda(r, t, dt) { const b = r.buf; while (b.length > 1 && b[1].t <= t) b.shift(); const p = b[0], q = b[1], x = r.x, z = r.z, k = q ? clamp((t - p.t) / Math.max(1, q.t - p.t)) : 0; for (const c of ["x", "z", "g", "a"]) r[c] = q ? mix(p[c], q[c], k) : p[c]; r.m = p.m; r.v += (Math.min(7, Math.hypot(r.x - x, r.z - z) / Math.max(dt, 1e-3)) - r.v) * Math.min(1, dt * 11); r.k = clamp(r.k + (r.m ? dt : -dt) * 6); }
const yo = { x: 0, z: 3, g: 0, a: 0, c: -1, tiro: 0, k: 0, v: 0, vx: 0, vz: 0, pasos: 0, mando: 0, ult: "", pulso: 0, hist: [], lista: true, lento: 1 };
/** Cómo están los escondites ahorita (en la práctica, los del primer acomodo). */
const ENSAYO = { plano: 0, cub: [[0, 0, 0], [0, 0, 0]], lejos: 25, level: 2, aguante: 2 }, campo = () => base ?? ENSAYO, nivel = () => R.NIVEL[campo().level];

// ---------- La gente ----------
const duelo = [], a0 = V(), a1 = V(), a2 = V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
function apunta(g, bone, child, target) { const b = g.bones[bone], c = g.bones[child]; if (!b || !c) return; b.updateWorldMatrix(true, true); a0.setFromMatrixPosition(b.matrixWorld); a1.setFromMatrixPosition(c.matrixWorld).sub(a0).normalize(); a2.copy(target).sub(a0).normalize(); spin.setFromUnitVectors(a1, a2); b.parent.getWorldQuaternion(q0); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); b.updateMatrixWorld(true); }
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}·${s.avatar}`).join("|") + me(); if (seats.key === key) return; seats.key = key; for (const d of duelo.splice(0)) { scene.remove(d.g.root); d.tag.remove(); }
  for (const i of [0, 1]) {
    const s = room.seats[i] ?? { name: T("Práctica", "Practice"), avatar: null }, c = color(i), g = crew.crear({ color: c, ropa: TRAJES[ROPA[i]].ropa, traje: s.traje }); g.root.rotation.order = "YXZ"; g.root.visible = false; scene.add(g.root); const arma = crearArma(i, stage.grad); arma.g.rotation.order = "YXZ"; g.root.add(arma.g);
    const tag = el("div", { className: `tag${i === me() ? " me" : ""}`, hidden: true }, nombre(i === me() ? T("TÚ", "YOU") : s.name)); tag.style.setProperty("--c", c); $("tags").append(cuida(tag)); duelo.push({ i, g, arma, tag, alza: 0, gira: 0, bala: 0 });
    const L = document.querySelector(`.lado${i ? ".d" : ".i"}`); L.style.setProperty("--c", c); L.querySelector(".foto").replaceChildren(s.avatar ? el("img", { src: s.avatar, alt: "", referrerPolicy: "no-referrer" }) : corto(s.name).charAt(0).toUpperCase()); L.querySelector(".quien2").replaceChildren(nombre(s.name), el("small", { textContent: ROL[i] })); L.classList.toggle("me", i === me());
    const P = $(`placa${i}`); P.style.setProperty("--c", c); P.replaceChildren(nombre(s.name), el("small", { textContent: ROL[i] }));
  }
  for (const w of enMano) if (w) w.g.visible = false;
}
/** Se para en su azotea con el arma bien agarrada. `k` = qué tan apuntada la trae (0 abajo, 1 al frente). */
function para(d, { x, z, g, a = 0, y = 0, anima = "idle", k = 1, tira = 1, carga = true }, dt) {
  const { i, g: c, arma } = d, w = enMundo(i, x, y, z); c.root.visible = arma.g.visible = true; c.anima(anima); c.root.position.copy(w); c.root.rotation.set(0, giroCuerpo(i, g), 0); c.root.scale.setScalar(1); c.update(dt); d.alza += ((k ? -a : 0.55) - d.alza) * Math.min(1, dt * 12);
  arma.g.position.set(i ? -0.3 : -0.06, (i ? 0.9 : 0.93) + (d.brinca ?? 0), i ? 0.42 : 0.36); arma.g.rotation.set(d.alza - (d.bala > 0 ? d.bala * 0.35 : 0), 0, 0); d.bala = Math.max(0, d.bala - dt * 5); arma.tira(tira, carga); c.root.updateWorldMatrix(true, true); const D = a2.set(0, 0, 0).clone(), M = arma.g.localToWorld(D.copy(i ? arma.agarra : arma.agarra).setZ(i ? 0 : mix(0.6, 0.12, tira))), N = arma.g.localToWorld(arma.mano.clone()); apunta(c, "upperR", "foreR", M); apunta(c, "foreR", "handR", M); apunta(c, "upperL", "foreL", N); apunta(c, "foreL", "handL", N);
}
const punta = (d) => d.arma.g.localToWorld(d.arma.punta.clone());
/** Sin arma (festeja, se cae…). */
function suelto(d, { x, y = 0, z, g = 0, anima = "idle", vuelta = 0, talla = 1 }, dt) { const { i, g: c } = d; d.arma.g.visible = false; c.root.visible = true; c.anima(anima); c.root.position.copy(enMundo(i, x, y, z)); c.root.rotation.set(vuelta, giroCuerpo(i, g), 0); c.root.scale.setScalar(talla); c.update(dt); }
const esconde = () => { for (const d of duelo) d.g.root.visible = false; };
// El arma en tu mano, en primera persona
const enMano = [null, null], funda = new THREE.Group(); camera.add(funda);
function mano(i, on, r, dt) {
  enMano.forEach((w, k) => w && (w.g.visible = on && k === i)); if (!on) return; const w = enMano[i], W = clamp(camera.aspect / 1.9, 0.45, 1), k = suave(yo.k), rec = r.recarga, golpe = r.golpe, bob = calm ? 0 : Math.sin(yo.pasos * 3.4) * 0.012 * clamp(yo.v / 3), baja = Math.sin(clamp(rec) * PI) * (rec < 1 ? 1 : 0), alto = camera.aspect < 0.9 ? 0.07 : 0; void dt; // `alto` = en un teléfono parado el arma va más abajo, para no tapar la torre de enfrente
  if (i) { w.g.position.set(mix(0.3 * W, 0, k), mix(-0.36 - alto, -0.235, k) - baja * 0.13 + bob, mix(-0.34, -0.2, k) + golpe * 0.13); w.g.rotation.set(-golpe * 0.12 + baja * 0.26, PI - mix(-0.075, 0, k), baja * -0.35, "YXZ"); } else { w.g.scale.setScalar(0.72); w.g.position.set(mix(0.46 * W, 0, k), mix(-0.5 - alto, -0.46, k) - baja * 0.12 + bob, mix(-0.36, 0.06, k)); w.g.rotation.set(baja * 0.16 - golpe * 0.1, PI - mix(-0.06, 0, k), mix(0.12, 0, k), "YXZ"); } w.tira(i ? (rec < 1 ? clamp(Math.abs(rec - 0.5) * 4) : 1) : rec < 1 ? clamp((rec - 0.45) / 0.45) * 0.55 : mix(0.55, 1, k), rec > 0.4);
}

// ---------- Textos ----------
let diceHasta = 0, notaHasta = 0;
function dice(a, b = "", seg = 2.6) { $("dice").replaceChildren(a, ...(b ? [el("small", { textContent: b })] : [])); $("dice").classList.remove("no"); diceHasta = seg ? ms() + seg * 1000 : Infinity; }
function nota(t, seg = 1.4, c = "#fff6e2", b = "", donde = "") { const n = $("nota"); n.replaceChildren(t, ...(b ? [el("small", { textContent: b })] : [])); n.style.color = c; n.hidden = false; n.className = `hud ${donde}`; void n.offsetWidth; n.classList.add("ya"); $("dice").classList.add("no"); diceHasta = 0; notaHasta = ms() + seg * 1000; }
const calla = () => { diceHasta = notaHasta = 0; $("dice").classList.add("no"); $("nota").hidden = true; }, pon = (e, t) => { if (e.textContent !== t) e.textContent = t; };
function pop(t, c = "") { const p = el("b", { className: `pop ${c}`, textContent: t }); $("pops").append(p); setTimeout(() => p.remove(), 1300); }
const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
/** De qué lado y qué tan fuerte se oye algo del mundo. */
const suenaEn = (n, p, v = 1, f = 1) => { if (!vivo) return; if (dobles()) return S.efecto(n, v * 0.8, f); const q = p.clone().applyMatrix4(camera.matrixWorldInverse), d = q.length(); S.efecto(n, v * clamp(1.15 - d / 70, 0.25, 1), f, clamp(q.x / Math.max(2, d))); };

// ---------- Lo que manda la sala ----------
function estado(m) {
  const antes = room; room = m; if (!crew) return; seats(); if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is still saved.")); }
  if (antes?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your spot to someone else. Your turn is still saved.")); }
  if (!playing()) { base = null; if (seenRonda !== "ensayo") { seenRonda = "ensayo"; mundo.acomoda(ENSAYO.plano, ENSAYO.lejos); mundo.escondites(ENSAYO.cub, 2); Object.assign(yo, { x: 0, z: 1.6 }, { g: 0, a: 0, c: -1, tiro: 0 }); S.ponte(OBS ? "nada" : "calma"); } return espera(); }
  $("espera").hidden = true; if (paused() !== quieto) { quieto = paused(); $("pausa").hidden = !quieto || ended; if (quieto) mira.soltar(); } deLaSala(m.view);
}
function deLaSala(v) {
  const antes = base; base = v; const key = `${v.round}|${v.plano}|${v.players[0].c}`, nueva = key !== seenRonda; if (nueva && v.phase !== "cae" && v.phase !== "over") { seenRonda = key; mundo.acomoda(v.plano, v.lejos); rastros[0] = rastros[1] = null; }
  if (seenRonda === "ensayo") { seenRonda = key; mundo.acomoda(v.plano, v.lejos); } const rotos = mundo.escondites(v.cub, v.aguante); if (rotos.length && vivo) S.efecto("rompe", rotos.length > 2 ? 1 : 0.8);
  v.players.forEach((p, i) => { if (i !== me() || SOLO) { if (!rastros[i] || antes?.players[i]?.c !== p.c) llega(i, p, p.t, true); else if (p.t > rastros[i].buf.at(-1).t) llega(i, p, p.t); } });
  const p = mio(); if (p) { qn = Math.max(qn, p.q); if (p.c !== yo.c) { Object.assign(yo, { x: p.x, z: p.z, c: p.c, ult: "", vx: 0, vz: 0 }); if (v.phase !== "duelo") Object.assign(yo, { g: 0, a: 0, tiro: 0, lista: true }); } yo.tiro = Math.max(yo.tiro, p.tiro); }
  if (v.phase !== seenPhase || nueva) { const era = seenPhase; seenPhase = v.phase; fase(v, era); } for (const h of v.hechos) if (h.n > vistoN) { vistoN = h.n; if (now() - h.t < 1500) pasa(h, v); }
}
function pedacito(d) { if (!base || !Array.isArray(d.p) || (d.i === me() && !SOLO) || base.players[d.i]?.c !== d.c) return; llega(d.i, { x: d.p[0] / 100, z: d.p[1] / 100, g: d.g, a: d.a, m: d.m }, d.t); }
let tic = 0, peli = null;
function fase(v, era) {
  const S2 = (x) => S.ponte(OBS ? "nada" : x); calla(); alzada = solto = 0; tic = 0; peli = null; vuelos[0] = vuelos[1] = null; $("rep").hidden = true; if (v.phase === "intro") return S2("entra"); if (v.phase !== "over" && v.phase !== "duelo" && !(v.phase === "cae" && v.vs.como !== "nadie")) corte(); // el golpe se ve sin corte
  if (v.phase === "ronda") { S2("tenso"); esconde(); const [a, b] = v.players.map((p) => p.w), d = v.rondas - Math.max(a, b), t = v.round === 1 ? T("Ronda 1", "Round 1") : a === b && d === 1 ? T("¡La última!", "Last one!") : T(`Ronda ${v.round}`, `Round ${v.round}`); nota(t, 1.5, "#ffc53a", v.round === 1 ? T(`Gana quien llegue a ${v.rondas}`, `First to ${v.rondas} wins`) : d === 1 ? (a === b ? T("Quien le atine, gana", "Next hit wins it all") : T(`A ${arroba(a > b ? 0 : 1)} le falta una`, `${arroba(a > b ? 0 : 1)} needs one more`)) : ""); }
  if (v.phase === "duelo") { S2("juego"); if (vivo) S.efecto("ya"); nota(T("¡Ya!", "Go!"), 0.7, "#ffc53a"); if (v.round === 2 && me() >= 0) setTimeout(() => base?.phase === "duelo" && dice(T("Asómate y métete rápido", "Peek out and duck back"), T("Si ya estás tapado cuando llega la bala, no te da", "If you're behind cover when the bullet lands, it misses"), 4), 900); if (v.round === 1 && me() >= 0) setTimeout(() => base?.phase === "duelo" && dice(T("¡Asómate y dispara!", "Step out and shoot!"), T("Solo cuenta en la cabeza · mantén para apuntar, suelta para disparar", "Only headshots count · hold to aim, release to shoot"), 5), 900); }
  if (v.phase === "cae") { S2(v.vs.fin ? "calma" : "tenso"); mira.soltar(!v.vs.fin); peli = { e: -1, hecho: new Set(), modo: (v.round * 7 + v.players[0].w * 3 + v.players[1].w * 5) % 3 }; }
  if (v.phase === "over" && !ended) { ended = true; setTimeout(podio, era ? 200 : 0); }
}
/** De dónde sale y a dónde llega un tiro, en el mundo. */
function trazo(h) { const o = enMundo(h.i, h.x, OJOS, h.z), d = rumboM(h.i, h.g / 1e4, h.a / 1e4); return { o, d, fin: o.clone().addScaledVector(d, Math.min(h.d, 75)) }; }
/** Las balas que van en el aire. La mía sale en cuanto suelto; la del otro, en cuanto me entero, y llega a su hora. */
const vuelos = [null, null];
function lanza(h, boca, alLlegar = null, luz = null) {
  const { d, fin } = trazo(h), j = 1 - h.i, L = campo().lejos + 2, t0 = now(), llega = h.t + (L / R.VUELO) * 1000 + (j === me() && !SOLO ? 0 : tarda * 0.5); if (h.i !== me() || SOLO) mundo.fogonazo(boca, h.i, 1.25); else mundo.dibujo("flash", luz ?? boca, yo.k > 0.4 ? { de: 0.08, a: 0.2, vida: 0.09, alfa: 0.7 } : { de: 0.2, a: 0.6, vida: 0.12, color: "#fff0b8" }); /* por la mira, sin humo: que se vea a qué le pegaste */ mundo.balas[h.i].scale.setScalar(luz ? 0.5 : 1); vuelos[h.i] = { h, d, boca: boca.clone(), fin, largo: boca.distanceTo(fin), L, t0, v: L / Math.max(70, llega - t0), alLlegar };
}
function vuelan() {
  mundo.balas.forEach((b, i) => { const q = vuelos[i]; b.visible = Boolean(q); if (!q) return; const { h } = q, e = Math.max(0, now() - q.t0) * q.v; b.position.copy(q.boca).lerp(q.fin, clamp(e / q.largo)); b.lookAt(q.fin);
    if (!q.paso && e > q.L - 1.5) { q.paso = true; mundo.estela(q.boca, q.fin, i); q.alLlegar?.(h); const y = me(); if (y >= 0 && y !== h.i && !SOLO) { const l = enMundo(y, yo.x, OJOS, yo.z).sub(q.boca), cerca = l.sub(q.d.clone().multiplyScalar(l.dot(q.d))).length(); if (cerca < 1.8 && h.que === "aire") S.efecto("zumba"); if (h.que === "suyo" && cerca < 2.4) { $("golpe").style.opacity = 0.18; navigator.vibrate?.(25); } } }
    if (e < q.largo) return; vuelos[i] = null; b.visible = false; if (h.que !== "aire" && !h.dio) { mundo.pega(h.que === "suyo" ? 1 - h.i : h.i, h.k, q.fin, q.d); suenaEn("pega", q.fin, 1, 0.85 + Math.random() * 0.3); } });
}
/** Lo que acaba de pasar: se ve y se oye una vez. */
function pasa(h, v) {
  const yoI = me(), m = modo();
  if (h.h === "tiro" && !(h.i === yoI && !SOLO)) {
    const r = rastros[h.i], D = duelo[h.i]; if (r) r.tiro = ms(); D.bala = 1; const boca = D.g.root.visible ? punta(D) : enMundo(h.i, h.x, OJOS - 0.35, h.z); lanza({ ...h }, boca); if (vivo) suenaEn(`tiro${h.i}`, boca, 1);
    if (yoI >= 0 && !SOLO) setTimeout(() => modo() === "juega" && !quieto && jugada({}), Math.max(0, h.fin - now()) + 6); // al llegarme la bala, digo dónde estoy: eso es lo que cuenta
  }
  if (h.h === "llega") {
    const q = vuelos[h.i]; if (h.que === "cabeza") { if (q) q.h.dio = true; if (h.i === yoI) { S.efecto("dio"); for (const k of ["punto", "mirilla0"]) { $(k).classList.add("dio"); setTimeout(() => $(k).classList.remove("dio"), 420); } } }
    if (h.cuerpo && h.i === yoI) dice(T("¡Al cuerpo no cuenta!", "Body shots don't count!"), T("Apúntale a la cabeza", "Aim for the head"), 1.6);
    if (h.esq) { if (1 - h.i === yoI) { S.efecto("zumba"); dice(T("¡Lo hiciste fallar!", "You made them miss!"), T("Ahora está recargando", "They're reloading now"), 1.6); } else if (h.i === yoI) dice(T("¡Se tapó a tiempo!", "They ducked in time!"), "", 1.4); else dice(T(`¡${arroba(1 - h.i)} se tapó a tiempo!`, `${arroba(1 - h.i)} ducked in time!`), T(`${arroba(h.i)} gastó su tiro`, `${arroba(h.i)} wasted the shot`), 1.8); }
  }
  if (h.h === "toque") { const D = duelo[h.i]; D.g.cara("ouch", 0.9); D.g.salto(); const w = enMundo(h.i, h.i === yoI ? yo.x : rastros[h.i]?.x ?? 0, 1.5, h.i === yoI ? yo.z : rastros[h.i]?.z ?? 2); mundo.astillas(w, 10, ["#fff6e2", "#ffc53a"], 0.8); if (h.i === yoI) { $("golpe").style.opacity = 0.9; S.efecto("medio"); navigator.vibrate?.([60, 40, 60]); nota(T("¡Te dieron!", "You're hit!"), 1.2, "#ff8a7a", T(h.v === 1 ? "Te queda 1 vida" : `Te quedan ${h.v} vidas`, h.v === 1 ? "1 life left" : `${h.v} lives left`)); } else { S.efecto("dio"); if (yoI >= 0) nota(T("¡Le diste!", "Hit!"), 1.1, "#ffc53a", T(h.v === 1 ? "Le queda 1 vida" : `Le quedan ${h.v} vidas`, h.v === 1 ? "1 life left" : `${h.v} lives left`)); else dice(T(`¡Le dieron a ${arroba(h.i)}!`, `${arroba(h.i)} is hit!`), T(h.v === 1 ? "Le queda 1 vida" : `Le quedan ${h.v} vidas`, h.v === 1 ? "1 life left" : `${h.v} lives left`)); } }
  if (h.h === "abre") { S.efecto("alerta"); S.ponte(OBS ? "nada" : "tenso"); nota(T("¡Ya no hay dónde esconderse!", "Nowhere left to hide!"), 1.8, "#ff9c6a"); } void v; void m;
}

// ---------- Tú ----------
const RET = { t: 0 }; let sobre = false;
const rec = (t) => { const p = mio(), de = Math.max(yo.tiro, p?.tiro ?? 0); return de ? clamp((t - de) / nivel().recarga) : 1; };
/** Dónde se ve al rival en MI pantalla. */
const rival = () => { const r = rastros[1 - me()]; return base && r ? r : null; };
/** Mueve la mira con lo que giró el dedo o el ratón hasta este momento. El freno sobre el rival (`iman`) es ayuda para el pulgar: con el ratón se sentía que la mira se atoraba. */
function gira() { const [gx, gy] = mira.toma(sens * mix(1, (FOV_MIRA / FOV) * 1.12, suave(yo.k)) * (mira.tactil ? yo.lento : 1)); if (quieto) return; yo.g = clamp(yo.g + gx, -1.3, 1.3); yo.a = clamp(yo.a - gy, -0.85, 0.85); }
function jala() { gira(); fijo = [yo.g, yo.a]; solto = ms(); }
function sube() { if (alzada) return; const t = now(); if (modo() === "juega" && (base.phase !== "duelo" || t < base.wait)) return; if (rec(t) < 0.8) return void S.efecto("nada"); alzada = ms(); solto = 0; S.efecto(`abre${lado()}`); }
function jugada(d) { qn++; sala?.jugada({ q: qn, t: Math.round(now()), c: yo.c, p: [Math.round(yo.x * 100), Math.round(yo.z * 100)], g: Math.round(yo.g * 1e4), a: Math.round(yo.a * 1e4), m: alzada ? 1 : 0, ...d }); yo.mando = ms(); }
function jugador(dt, m) {
  const i = lado(), t = now(), s = campo(), N = nivel(), ensayo = m === "ensayo", duro = ensayo || (base.phase === "duelo" && t >= base.wait), frena = quieto || !duro; if (!duro) alzada = 0; else if (dos && !alzada && !vuelos[i] && !quieto && rec(t) >= 0.8) sube(); // con el derecho apretado, la mira regresa sola después de cada tiro
  if (SOLO) { const r = rastros[i]; if (r) { yo.v = r.v; Object.assign(yo, { x: r.x, z: r.z, g: r.g, a: r.a }); yo.k = r.k; } } else {
    const sigue = !alzada && vuelos[i] && Math.hypot(...mira.anda) < 0.3; // la mira se queda abierta mientras llega tu bala, si no corres
    if (!sigue) yo.k = clamp(yo.k + ((alzada ? dt : -dt) * 1000) / R.ENTRA); gira();
    const [ax, ay] = frena ? [0, 0] : mira.anda, v = alzada ? R.VEL_MIRA : R.VEL, c = Math.cos(yo.g), q = Math.sin(yo.g), h = Math.min(1, dt * 22); yo.vx += (ax * v - yo.vx) * h; yo.vz += (ay * v - yo.vz) * h; const x = yo.x, zz = yo.z; if (Math.abs(yo.vx) + Math.abs(yo.vz) > 0.02) mueve(yo, (yo.vx * c + yo.vz * q) * dt, (yo.vx * q - yo.vz * c) * dt, s.plano, s.cub[i]); const va = Math.hypot(yo.x - x, yo.z - zz) / Math.max(dt, 1e-3); yo.v += (va - yo.v) * Math.min(1, dt * 14); const n = Math.floor(yo.pasos / 1.7); yo.pasos += va * dt; if (Math.floor(yo.pasos / 1.7) !== n) S.efecto("paso", 0.7);
  }
  // La cámara: tus ojos. La mira respira un poquito según la dificultad (nunca es al azar: se ve moverse y el tiro sale justo de ahí)
  yo.pulso += dt; const k = suave(yo.k), P = SOLO ? 0 : N.pulso * k, pg = Math.sin(yo.pulso * 1.7) * P + Math.sin(yo.pulso * 0.93 + 1) * P * 0.6, pa = Math.sin(yo.pulso * 2.3 + 2) * P * 0.8, G = yo.g + pg, A = yo.a + pa, e = clamp((ms() - RET.t) / 260), golpe = RET.t ? 1 - e : 0, bob = calm ? 0 : Math.abs(Math.sin(yo.pasos * 1.85)) * 0.03 * clamp(yo.v / 3) * (1 - k);
  camera.position.copy(enMundo(i, yo.x, OJOS + bob, yo.z)); camera.rotation.set(A, giroCam(i, G), 0, "YXZ"); lente(mix(FOV, FOV_MIRA, k) * (1 + (calm ? 0 : golpe * golpe * 0.07)), camera.aspect); /* el culatazo abre tantito la vista; antes la levantaba y el tiro se veía caer abajo de la mira */ yo.hist.push([ms(), G, A]); while (yo.hist.length > 20) yo.hist.shift();
  const re = rec(t); if (re >= 1 && !yo.lista) { yo.lista = true; S.efecto("lista"); } if (re < 1 && re > 0.45 && yo.clac !== yo.tiro) { yo.clac = yo.tiro; S.efecto(`carga${i}`); } mano(i, yo.k < 0.8, { recarga: re, golpe }, dt);
  // ¿Qué hay justo en la mira?
  const o = ojo(yo), d = rumbo(G, A), r = rival(); sobre = false; if (r && !SOLO) { const h = hacia(o, alla(r, 1.55, s.lejos)), sep = Math.hypot(h.g - G, h.a - A) * s.lejos; sobre = sep < 0.75; yo.lento += ((sep < 1.3 ? 1 - N.iman * (1 - clamp((sep - 0.5) / 0.8)) : 1) - yo.lento) * Math.min(1, dt * 14); } else yo.lento = 1;
  const tapa = choca(o, d, s.plano, s.cub[i], [], s.lejos, s.aguante, 8); $("punto").classList.toggle("tapa", Boolean(tapa)); $("mirilla0").classList.toggle("tapa", Boolean(tapa)); asomate(tapa && alzada, o, d, s, i); $("uno").style.setProperty("--r", re.toFixed(3)); $("uno").classList.toggle("carga", re < 1); $("punto").style.setProperty("--r", re.toFixed(3)); $("punto").classList.toggle("carga", re < 1); pon($("uno").querySelector("span"), re < 1 ? T("Recarga", "Reload") : alzada ? (dos ? T("¡Dispara!", "Shoot!") : tapa ? T("Baja", "Lower") : T("¡Suelta!", "Release!")) : T("Mantén", "Hold"));
  if (solto) { // el dedo tiembla al despegarse: si solo fue eso, vale a donde apuntabas un instante antes
    const [fg, fa] = fijo ? [fijo[0] + pg, fijo[1] + pa] : [G, A], antes = yo.hist.findLast((q) => q[0] < solto - TEMBLOR) ?? yo.hist[0], chico = antes && Math.hypot(antes[1] - fg, antes[2] - fa) < 0.03 * mix(1, 0.34, k); solto = 0; fijo = null; if (chico && mira.tactil) dispara(i, antes[1], antes[2], ensayo); else dispara(i, fg, fa, ensayo); alzada = 0;
  }
  if (m === "juega" && !SOLO && !frena && ms() - yo.mando >= MANDA) { const c = `${Math.round(yo.x * 100)}|${Math.round(yo.z * 100)}|${Math.round(yo.g * 500)}|${Math.round(yo.a * 500)}|${alzada ? 1 : 0}`; if (c !== yo.ult || ms() - yo.mando > 900) { yo.ult = c; jugada({}); } }
}
/** Tu propio escondite tapa el tiro: hacia qué lado asomarte (el que quede más cerca). Solo al apuntar y si dura un momento. */
let tapado = 0;
function asomate(si, o, d, s, i) {
  if (!si) { tapado = 0; $("sal").hidden = true; return; } tapado ||= ms(); if (ms() - tapado < 140) return; const c = Math.cos(yo.g), q = Math.sin(yo.g), libre = (k) => !choca([o[0] + k * c, o[1], o[2] - k * q], d, s.plano, s.cub[i], [], s.lejos, s.aguante, 8); let lado = 0;
  for (let k = 0.1; k < 2.6 && !lado; k += 0.1) lado = libre(k) ? 1 : libre(-k) ? -1 : 0; $("sal").hidden = false; pon($("sal"), lado > 0 ? T("Tu escondite tapa · asómate ▶", "Your cover is in the way · lean ▶") : lado < 0 ? T("◀ Asómate · tu escondite tapa", "◀ Lean out · your cover is in the way") : T("Tu escondite tapa el tiro", "Your cover is in the way"));
}
function dispara(i, g, a, ensayo) {
  const s = campo(), t = now(); if (rec(t) < 1) { if (t - yo.tiro > nivel().recarga * 0.8) setTimeout(() => activo() && rec(now()) >= 1 && dispara(i, yo.g, yo.a, ensayo), nivel().recarga - (t - yo.tiro) + 5); return; }
  const p = { x: Math.round(yo.x * 100) / 100, z: Math.round(yo.z * 100) / 100, g: Math.round(g * 1e4), a: Math.round(a * 1e4) }, r = rival(), q = r ? { x: Math.round(r.x * 100) / 100, z: Math.round(r.z * 100) / 100 } : null, h = { i, ...p, ...R.tiro(s, i, p, null) }; if (h.que === "mio" && h.d < 8) return void S.efecto("nada"); // enfrente está tu escondite: solo bajas el arma
  yo.tiro = t; yo.lista = false; RET.t = ms(); const w = enMano[i]; w.g.updateWorldMatrix(true, false); const luz = yo.k > 0.4 ? camera.localToWorld(V(0, -0.13, -1.1)) : w.g.localToWorld(w.punta.clone()); lanza({ ...h, t }, camera.localToWorld(V(0, -0.03, -3)), ensayo ? blanco : null, luz); // la bala se ve irse por el centro de la mira, que es por donde va S.efecto(`tiro${i}`); navigator.vibrate?.(22);
  if (!ensayo) jugada({ g: p.g, a: p.a, f: 1, e: q ? [Math.round(q.x * 100), Math.round(q.z * 100)] : null });
}
/** Ángulo de la cámara: en pantallas paradas se abre para que quepa lo mismo a lo ancho. */
function lente(f, aspect, cam = camera) { cam.aspect = aspect; cam.fov = aspect < 1.2 ? (2 * Math.atan(Math.tan((f * PI) / 360) / Math.max(0.55, aspect / 1.2)) * 180) / PI : f; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }

// ---------- Practicar mientras llega el otro: dianas en la azotea de enfrente ----------
const dianas = []; let seguidas = 0;
function hazDianas() { const g = new THREE.CylinderGeometry(1, 1, 0.12, 30).rotateX(PI / 2); for (let k = 0; k < 3; k++) { const o = new THREE.Group(); [["#d8332b", 1], ["#f6f1e4", 0.76], ["#d8332b", 0.52], ["#ffc93c", 0.26]].forEach(([c, r], n) => { const m = new THREE.Mesh(g, new THREE.MeshToonMaterial({ color: c, gradientMap: stage.grad })); m.scale.set(r * 0.62, r * 0.62, 1 + n * 0.25); o.add(m); }); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.2, 10).translate(0, -0.6, 0), new THREE.MeshToonMaterial({ color: "#a86a30", gradientMap: stage.grad })); o.add(p); o.visible = false; scene.add(o); dianas.push({ o, x: -4 + k * 4, z: 1.2 + (k % 2) * 1.6, y: 1.3, sale: 0, v: (k - 1) * 0.9, cae: 0 }); } }
function blanco(h) { const { o, d } = trazo({ ...h, d: 1 }), q0 = vuelos[h.i]; let m = null; for (const q of dianas) { if (q.cae) continue; const c = enMundo(1 - h.i, q.x, q.y, q.z).sub(o), t = c.dot(d), l = c.sub(d.clone().multiplyScalar(t)).length(); if (l < 0.66 && (!m || t < m.t) && t < h.d + 1) m = { q, t }; } if (!m) { seguidas = 0; return; } h.que = "aire"; if (q0) q0.largo = 0; m.q.cae = 0.001; seguidas++; S.efecto("dio"); S.efecto("pega"); mundo.astillas(o.addScaledVector(d, m.t), 16, ["#d8332b", "#f6f1e4", "#ffc93c"], 1.2); pop(seguidas > 1 ? T(`¡${seguidas} seguidas!`, `${seguidas} in a row!`) : T("¡Le diste!", "Bullseye!"), "oro"); }
function practica(dt) { const i = 1 - lado(); for (const q of dianas) { q.o.visible = true; if (q.cae) { q.cae += dt; if (q.cae > 1.1) { q.cae = 0; q.sale = 0; q.x = -5 + Math.random() * 10; q.z = 0.9 + Math.random() * 3; q.v = (Math.random() - 0.5) * 3; } } q.sale = Math.min(1, q.sale + dt * 3); q.x += q.v * dt; if (Math.abs(q.x) > 5.6) q.v = -Math.sign(q.x) * Math.abs(q.v); q.o.position.copy(enMundo(i, q.x, mix(-0.4, q.y, suave(q.sale)), q.z)); q.o.rotation.set(q.cae ? -Math.min(1.5, q.cae * 9) * (i ? -1 : 1) : 0, 0, 0); q.o.visible = !(q.cae > 0.5); } }

// ---------- El rival (y los dos, para quien mira) ----------
let brillaT = 0;
function gente(dt, m) {
  if (!base || (m !== "juega" && m !== "mira")) return; const t = now() - tarda, a = base.phase === "ronda" ? 0 : 1;
  for (const i of [0, 1]) { const r = rastros[i], d = duelo[i]; if (!r) continue; if (!quieto) anda(r, t, dt); if (i === me()) { d.g.root.visible = false; continue; } const re = clamp((now() - base.players[i].tiro) / nivel().recarga), cam = r.v > 2.6 ? "run" : r.v > 0.4 ? "walk" : "idle"; para(d, { x: r.x, z: r.z, g: r.g, a: r.a, anima: cam, k: a, tira: i ? 1 : base.players[i].tiro && re < 1 ? clamp((re - 0.45) / 0.45) : 1, carga: re > 0.4 }, dt); }
  // El destello de la mira de quien te está apuntando
  if (m === "juega" && nivel().brillo && base.phase === "duelo" && ms() - brillaT > 260) { const j = 1 - me(), r = rastros[j]; if (r?.m && r.k > 0.6) { const h = hacia(ojo(r), alla(yo, 1.4, base.lejos)); if (Math.hypot(h.g - r.g, h.a - r.a) < 0.055 && seVe(yo, r, base.plano, base.cub[me()], base.cub[j], base.lejos, base.aguante)) { if (ms() - brillaT > 900) S.efecto("brilla"); brillaT = ms(); mundo.dibujo("brillo", punta(duelo[j]).add(V(0, 0.2, 0)), { de: 0.6, a: 1.7, vida: 0.34, color: j ? "#bffcf6" : "#fff0b0", giro: 0, gira: 1 }); } } }
}

// ---------- Quien solo mira: los dos a la vez, cada quien en su mitad ----------
const dobles = () => { const m = modo(); return m === "mira" || (m === "intro" && careo >= 0) || (m === "cae" && !ended && ((base.vs.como === "doble" && now() - base.at < R.DOBLE) || (base.vs.como === "tiro" && me() < 0 && now() - base.at < R.VIVO))); };
const mitades = () => (mira.W < mira.H * 1.1 ? [[0, 0, mira.W, mira.H / 2], [0, mira.H / 2, mira.W, mira.H / 2]] : [[0, 0, mira.W / 2, mira.H], [mira.W / 2, 0, mira.W / 2, mira.H]]);
/** Atrás del hombro de `i`; con la mira puesta, lo mismo que está viendo. */
function detras(i, aspect) {
  const r = rastros[i], d = duelo[i]; if (!r) return; const s = Math.sin(r.g), c = Math.cos(r.g); if (r.k > 0.55) { d.g.root.visible = false; mundo.despeja(i, null); camera.position.copy(enMundo(i, r.x, OJOS, r.z)); camera.rotation.set(r.a, giroCam(i, r.g), 0, "YXZ"); return lente(FOV_MIRA, aspect); }
  d.g.root.visible = true; mundo.despeja(i, r.z); camera.position.copy(enMundo(i, r.x - s * 4.7 + c * 1.7, 3.55, r.z + c * 4.7 + s * 1.7)); camera.lookAt(enMundo(i, r.x + s * 14, OJOS - 0.75 + Math.tan(r.a) * 14, r.z - c * 14)); lente(40, aspect);
}
/** Los dos caen a la vez: cada quien en su mitad, de frente. */
function defrente(i, aspect) { const h = base.vs.tiros.find((k) => k.i !== i), e = h?.e ?? [0, 2]; duelo[i].g.root.visible = true; mundo.despeja(i, null); camera.position.copy(enMundo(i, e[0] + 1.1, 2.1, e[1] - 4.6)); const w = duelo[i].g.root.position; camera.lookAt(w.x, Math.max(1.3, w.y + 1.1), w.z); lente(46, aspect); }

// ---------- La cámara de la bala ----------
const LLEGA = 1250, vistaV = V(); let camI = V();
/** Cómo sale volando: 0 = hasta el cielo (y brilla) · 1 = de cabeza al mar · 2 = da vueltas como trompo y se sienta. */
function vuela(d, h, e, dt, m) {
  const { i } = d, x = h.e[0], z = h.e[1], q = e / 1000; if (e < 0) return para(d, { x, z, g: 0, anima: "idle", k: 1 }, dt); d.g.cara("ouch", 0.3);
  if (m === 0) { const y = 4 * q + 4 * q * q, k = clamp(1 - (q - 1.7) / 0.45); suelto(d, { x: x + q * 1.4, y, z: z + q * 15, vuelta: -q * 11, talla: Math.max(0.02, k), anima: "run" }, dt); if (peli && q > 2.15 && una("estrella")) { S.efecto("estrella"); mundo.dibujo("brillo", d.g.root.position, { de: 1, a: 9, vida: 0.8, giro: 0, gira: 1.5, color: "#fff6c8", encima: true }); } }
  else if (m === 1) { const y = 7 * q - 6.4 * q * q, s = x < 0 ? -1 : 1; suelto(d, { x: mix(x, s * 9.4, clamp(q / 1.05)), y: Math.max(-14, y), z: mix(z, 1.2, clamp(q)), vuelta: -q * 7, anima: "run" }, dt); /* por un lado de la torre, para que se vea caer */ if (peli && y < -12.4 && una("agua")) { S.efecto("splash"); const w = d.g.root.position; for (let n = 0; n < 6; n++) mundo.dibujo("humo", V(w.x + (n - 2.5) * 0.8, -12 + (n % 3), w.z), { de: 1, a: 4.4, vida: 0.9, color: "#e8fbff", sube: 3 }); mundo.astillas(V(w.x, -12, w.z), 16, ["#ffffff", "#9fe4ff"], 2.4); } }
  else { const k = clamp(q / 1.5), y = Math.max(0, 3.4 * Math.sin(Math.min(1, q / 0.75) * PI)); suelto(d, { x, y: q < 0.75 ? y : 0, z: z + Math.min(z + 1.6, 5.4) * 0 + clamp(q / 0.75) * Math.min(1.4, 5.5 - z), g: (1 - k) * 16, vuelta: q < 0.75 ? 0 : -clamp((q - 1.5) / 0.25) * 1.45, anima: "idle" }, dt); if (q > 1.75) { d.g.root.position.y = 0.42; if (una("cae")) { S.efecto("cae"); mundo.dibujo("humo", d.g.root.position, { de: 0.6, a: 2.6, vida: 0.6, color: "#f0e4cc" }); } const t = ms() / 260; for (const n of [0, 1, 2]) if (una(`e${Math.floor(e / 130)}${n}`)) mundo.dibujo("brillo", d.g.root.position.clone().add(V(Math.cos(t + n * 2.1) * 0.8, 1.1, Math.sin(t + n * 2.1) * 0.8)), { de: 0.4, a: 0.3, vida: 0.16, color: "#ffd23a", giro: 0 }); } }
}
/** Pasa una sola vez en esta caída. */
const una = (k) => peli && !peli.hecho.has(k) && Boolean(peli.hecho.add(k));
function impacto(h, b) { mundo.dibujo("flash", b, { de: 1, a: 4.4, vida: 0.2, color: "#fff6c8", encima: true }); mundo.dibujo("onda", b, { de: 0.4, a: 5, vida: 0.4, color: "#ffffff" }); mundo.astillas(b, 18, ["#ffc53a", "#fff6e2", "#ff8a4a"], 1.5); S.efecto("medio"); S.efecto("vuela", 0.7); navigator.vibrate?.(me() === 1 - h.i ? [80, 40, 120] : 40); }
/** El golpe, tal como pasó y desde donde estaba cada quien. La repetición viene después. */
function golpeVivo(e, dt) {
  const v = base, h = v.vs.tiros[0], g = v.vs.won, m = me(), q = e / 1000; if (una("v")) { impacto(h, enMundo(1 - g, h.e[0], 1.55, h.e[1])); S.efecto("punto", 0.8); if (m === 1 - g) $("golpe").style.opacity = 0.95; const L = document.querySelector(`.lado.${g ? "d" : "i"}`); L.classList.add("gana"); setTimeout(() => L.classList.remove("gana"), 1800); nota(m < 0 ? T(`¡Le dio ${arroba(g)}!`, `${arroba(g)} hit it!`) : m === g ? T("¡Le diste!", "You got them!") : T("¡Te dieron!", "You're hit!"), 0.9, m === g || m < 0 ? "#ffc53a" : "#ff9c8a"); }
  if (m !== g) para(duelo[g], { x: h.x, z: h.z, g: h.g / 1e4, a: h.a / 1e4, tira: 0, carga: false }, dt); if (m !== 1 - g) vuela(duelo[1 - g], h, e, dt, peli.modo); if (m < 0) return;
  if (m === g) { const o = enMundo(g, yo.x, OJOS, yo.z), w = duelo[1 - g].g.root.position; camera.position.copy(o); camera.lookAt(vistaV.set(w.x, Math.min(w.y, 5) + 1.2, w.z)); return lente(mix(30, 24, suave(clamp(e / 500))), mira.W / mira.H); }
  camera.position.copy(enMundo(m, h.e[0], OJOS + (calm ? 0 : 2.2 * q), h.e[1] + q * 1.6)); camera.rotation.set(calm ? 0.1 : Math.min(1.1, q * 1.5), giroCam(m, yo.g), calm ? 0 : -q * 0.5, "YXZ"); lente(FOV, mira.W / mira.H);
}
/** ¿Quién cayó y cómo? Va con la bala, ve el golpe y luego quién ganó. */
function caida(dt) {
  const v = base, vs = v.vs; let e = now() - v.at; esconde(); $("mirilla0").hidden = $("mirilla1").hidden = true; mano(0, false); mundo.balas.forEach((b) => { b.visible = false; b.scale.setScalar(1); }); mundo.despeja(0, null); mundo.despeja(1, null); if (!peli) peli = { hecho: new Set(), modo: 0 };
  if (vs.como === "nadie") { if (una("n")) nota(T("Nadie le atinó", "Nobody hit"), 2.4, "#fff6e2", vs.fin ? T("Se acabó la partida", "That's the game") : T("Otra ronda", "One more round")); for (const i of [0, 1]) { const p = v.players[i]; para(duelo[i], { x: p.x, z: p.z, g: 0, k: 0 }, dt); } return vuelo(0.3 + e / 40000); }
  if (vs.como === "doble") { const Tg = 0; for (const h of vs.tiros) { const d = duelo[1 - h.i]; vuela(d, h, e - Tg, dt, 1 + ((peli.modo + h.i) % 2)); if (e >= Tg && una(`d${h.i}`)) impacto(h, enMundo(1 - h.i, h.e[0], 1.5, h.e[1])); } if (e > 380 && una("doble")) nota(T("¡Se dieron los dos!", "Double hit!"), 3, "#ffc53a", T("Nadie suma: se repite", "No points: play it again")); return; }
  if (e < R.VIVO) return golpeVivo(e, dt); e -= R.VIVO; if (una("rep")) { peli.hecho = new Set(["rep"]); corte(); calla(); $("rep").hidden = false; }
  const h = vs.tiros[0], g = vs.won, D = duelo[g], C = duelo[1 - g], { o, d } = trazo(h), fin = enMundo(1 - g, h.e[0], 1.55, h.e[1]), largo = o.distanceTo(fin), dir = fin.clone().sub(o).normalize(), final = vs.fin && e > 4300; void d;
  if (!final) {
    para(D, { x: h.x, z: h.z, g: h.g / 1e4, a: h.a / 1e4, tira: e < 60 ? 1 : 0, carga: e < 60 }, dt); if (una("tiro")) { mundo.fogonazo(punta(D), g, 1.3); D.bala = 1; S.efecto("aire"); } const k = clamp(e / LLEGA), p = k < 0.72 ? suave(k / 0.72) * 0.86 : 0.86 + ((k - 0.72) / 0.28) * 0.14, q = largo * p, b = mundo.balas[g], ya = e >= LLEGA; vuela(C, h, e - LLEGA, dt, peli.modo); if (ya && una("pum")) impacto(h, fin);
    b.visible = !ya; b.position.copy(o).addScaledVector(dir, q); b.lookAt(fin); b.rotateZ(e / 40); if (!ya && una(`h${Math.floor(e / 45)}`)) mundo.dibujo("humo", b.position, { de: 0.16, a: 0.5, vida: 0.35, color: g ? "#d8fffb" : "#ffd08a", alfa: 0.8 });
    const tope = largo - 5.2, s = Math.min(q - 1.5, tope), lat = V(-dir.z, 0, dir.x), w = C.g.root.position, sigue = clamp((e - LLEGA) / 260); const atras = peli.modo === 1 ? suave(clamp((e - LLEGA) / 1100)) * 7 : 0; camera.position.copy(o).addScaledVector(dir, s - atras).addScaledVector(lat, 0.42 + clamp((q - tope) / 5) * 0.75).add(V(0, 0.3 + clamp((q - tope) / 5) * 0.35, 0)); vistaV.copy(b.position).addScaledVector(dir, 3).lerp(fin, clamp((q - tope + 2) / 4)).lerp(camI.copy(w).add(V(0, Math.min(1.1, 1.1 * C.g.root.scale.x), 0)), sigue * (peli.modo === 1 ? 0.8 : 1)); camera.lookAt(vistaV); const tiembla = calm ? 0 : clamp(1 - (e - LLEGA) / 260) * (ya ? 1 : 0) * 0.09; camera.position.add(V(Math.sin(e) * tiembla, Math.cos(e * 1.3) * tiembla, 0)); lente(mix(mix(54, 44, clamp((e - 700) / 500)), 26, peli.modo ? 0 : suave(clamp((e - LLEGA - 300) / 1500))), mira.W / mira.H);
    if (e > LLEGA + 500 && una("dice")) { const m = me(), yoG = m === g, l = Math.round(largo); nota(m < 0 ? T(`¡Le dio ${arroba(g)}!`, `${arroba(g)} hit it!`) : yoG ? T("¡Le diste!", "You got them!") : T(`¡Te dio ${arroba(g)}!`, `${arroba(g)} got you!`), 3, yoG || m < 0 ? "#ffc53a" : "#ff9c8a", `${T("En la cabeza", "Headshot")} · ${l} m`, "abajo"); }
  } else {
    if (una("corte")) { corte(); $("rep").hidden = true; mundo.escondites(base.cub.map((l, i) => (i === g ? l.map(() => 0) : l)), 0); S.efecto("gana"); nota(me() === g ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(g)}!`, `${arroba(g)} wins!`), 3.8, "#ffc53a", T(`El mejor francotirador: ${v.players[g].w} a ${v.players[1 - g].w}`, `Best sniper: ${v.players[g].w} to ${v.players[1 - g].w}`), "abajo"); } const u = e - 4300, q = calm ? 0 : (u / 4000 - 0.5) * 0.8; suelto(D, { x: 0, z: 2.6, g: 0, anima: "dance" }, dt); D.g.cara("happy", 0.4); D.arma.g.visible = false; camera.position.copy(enMundo(g, Math.sin(q) * 4.6, 1.7 - clamp(u / 900) * 0.3, 2.6 - Math.cos(q) * 4.6)); camera.lookAt(enMundo(g, 0, 1.35, 2.6)); lente(46, mira.W / mira.H); if (una(`c${Math.floor(u / 600)}`)) stage.brillos(enMundo(g, 0, 2.6, 2), 24, CONFETI, { up: 5, spread: 3.4, size: 0.3, life: 1.4 });
  }
}
/** La isla desde el aire. */
function vuelo(k = ms() / 30000) { const a = calm ? 0.7 : k * TAU; mundo.despeja(0, null); mundo.despeja(1, null); camera.position.set(Math.cos(a) * 34, 12 + Math.sin(a * 2) * 2, Math.sin(a) * 34); camera.lookAt(0, -0.5, 0); lente(48, mira.W / mira.H); }

// ---------- La entrada: el mar · Van Augur y sus tres blancos · Sogeking y la vela de Barbanegra · cara a cara · dos jugadas de muestra ----------
// Dueño 2026-12-31: «es un 1 vs 1, quisiera que el intro fuera muchísimo mejor… que sea premium» y «se ven los dos personajes dentro de una pared gris» (el murito y los escondites): aquí van parados
// ARRIBA del murito y sin escondites (`mundo.limpia`). Chopper ya no presenta («no entiendo qué hace»): los dos se presentan solos con un tiro.
const entra = crearEntrada(), TM = R.TOMAS, E = { augur: TM.mar, soge: TM.mar + TM.augur, cara: TM.mar + TM.augur + TM.soge, muestra: TM.mar + TM.augur + TM.soge + TM.cara }, BORDE = { y: 0.5, z: 0.1 }, TIRAN = 2150, CHOCA = 2900; let decia = "", careo = -1;
const sacude = (m, at, f = 0.16, dura = 420) => { const k = m < at || calm ? 0 : clamp(1 - (m - at) / dura) ** 2 * f; if (k) camera.position.add(V(Math.sin(m * 0.09) * k, Math.cos(m * 0.117) * k, Math.sin(m * 0.071) * k)); };
/** La cámara va pegada a una bala: sale en cámara lenta y luego se dispara. */
function conBala(i, o, f, k, asp, { talla = 2.4, atras = 3, alto = 0.7, lado: l = 0.9 } = {}) {
  const q = k < 0.22 ? k * 0.16 : 0.035 + ((k - 0.22) / 0.78) ** 1.7 * 0.965, dir = f.clone().sub(o), largo = dir.length(); dir.normalize(); const b = mundo.balas[i], lat = V(-dir.z, 0, dir.x); b.visible = true; b.scale.setScalar(talla); b.position.copy(o).addScaledVector(dir, q * largo); b.lookAt(f); b.rotateZ(ms() / 60);
  if (k > 0.22 && Math.random() < 0.8) mundo.dibujo("humo", b.position.clone().addScaledVector(dir, -0.35 * talla), { de: 0.14 * talla, a: 0.5 * talla, vida: 0.24, color: i ? "#d8fffb" : "#ff9a3a", alfa: 0.75 }); camera.position.copy(b.position).addScaledVector(dir, -atras * mix(0.8, 1.35, k)).addScaledVector(lat, l * mix(1, 0.35, k)).add(V(0, alto, 0)); camera.lookAt(vistaV.copy(b.position).addScaledVector(dir, 7)); $("rayas").classList.toggle("ya", k > 0.24 && !calm); lente(mix(42, 66, suave(clamp((k - 0.2) * 1.6))), asp);
}
function truena(p, i, k = 1) { mundo.dibujo("flash", p, { de: 1.4 * k, a: 5.4 * k, vida: 0.3, color: i ? "#fff6c8" : "#ffb347" }); mundo.dibujo("onda", p, { de: 0.8 * k, a: 7 * k, vida: 0.45, color: i ? "#fff6e2" : "#ffd08a" }); mundo.astillas(p, 20, i ? ["#d8332b", "#f6f1e4", "#ffc93c"] : ["#ff8a1e", "#ffc53a", "#20242f"], 2.2 * k); }
function entrada(dt, u) {
  esconde(); mano(0, false); careo = -1; const asp = mira.W / mira.H, L = base.lejos, cine = u < E.muestra, titulo = { de: 1150, a: E.augur - 120, chico: "Sogeking", grande: T("contra Van Augur", "vs Van Augur") }, fichas = [{ de: E.augur + 3700, a: E.soge - 80, chico: T("Van Augur · nunca ha fallado", "Van Augur · has never missed"), grande: corto(arroba(1)), der: true }, { de: E.soge + 3750, a: E.cara - 240, chico: T("Sogeking · el rey de los tiradores", "Sogeking · king of snipers"), grande: corto(arroba(0)) }];
  entra.pinta(u, { cine: E.muestra + TM.muestra, titulo, fichas }); document.body.classList.toggle("epico", cine); document.documentElement.style.setProperty("--n", Math.max(9, ...[0, 1].map((i) => corto(arroba(i)).length))); $("rayas").classList.remove("ya"); $("vs").hidden = true; for (const b of mundo.balas) { b.visible = false; b.scale.setScalar(1); } mundo.despeja(0, null); mundo.despeja(1, null); if (cine) mundo.limpia(); mundo.agujerea(u >= E.soge + 3150); const A = duelo[0], B = duelo[1];
  if (u < E.augur) { // a ras del mar, entre las dos torres, y para arriba
    const q = calm ? 0.9 : u / E.augur, k = 1 - (1 - q) ** 2.2, x = mix(66, 10.5, k); for (const [i, d] of [[0, A], [1, B]]) para(d, { x: 0, ...BORDE, g: 0, k: 0 }, dt); if (entra.pasa("mar", u, 60)) S.efecto("aire", 1.4); if (entra.pasa("tit", u, 1150)) S.efecto("golpazo"); camera.position.set(x, mix(-11.2, 6.4, suave(clamp((q - 0.42) / 0.58))), mix(-12.5, 0.5, suave(clamp((k - 0.62) / 0.36)))); /* por fuera de las islas */ camera.lookAt(mix(10, -14, k), mix(-7, -0.6, suave(clamp((q - 0.35) / 0.65))), mix(-3, 0, k)); camera.rotateZ(calm ? 0 : Math.sin(q * PI) * -0.1); $("rayas").classList.toggle("ya", !calm && q < 0.36); lente(mix(66, 50, k), asp); return sacude(u, 1150, 0.25);
  }
  if (u < E.soge) { // Van Augur: el cañón, la bala, tres blancos en tres islas
    const m = u - E.augur, a = 0.02, D = B, pose = (g = 0, k = 1) => para(D, { x: 0, ...BORDE, g, a, k, tira: m > 1500 && m < 2000 ? 0 : 1 }, dt), blancos = mundo.postes; if (entra.pasa("va", u, E.augur + 30)) { entra.destello("#0b1526", 0.9); S.efecto("abre1"); }
    if (m < 1500) { const q = calm ? 0.7 : paso(m, 0, 1500); pose(); D.g.cara("cat", 0.3); if (entra.pasa("lente", u, E.augur + 760)) { S.efecto("brilla", 1.6); mundo.dibujo("brillo", enMundo(1, 0.37, 2.13, -0.75), { de: 0.3, a: 1.9, vida: 0.5, color: "#bffcf6", giro: 0, gira: 1.6, encima: true }); } camera.position.copy(enMundo(1, mix(-1.5, -0.95, q), mix(1.25, 1.62, q), mix(-3.5, -2.35, q))); camera.lookAt(enMundo(1, -0.02, 1.93, 0)); return lente(mix(46, 34, q), asp); }
    if (m < 2600) { pose(); const o = V(0.3, 1.6, -L / 2 + 2); if (entra.pasa("t1", u, E.augur + 1500)) { S.efecto("tiro1", 1.2); mundo.fogonazo(punta(D), 1, 1.8); D.bala = 1; } return conBala(1, o, blancos[0], (m - 1500) / 1100, asp); }
    if (m < 3700) { const n = m < 2980 ? 0 : m < 3340 ? 1 : 2, t0 = [2600, 2980, 3340][n], p = blancos[n], d = V(-p.x, 0, -p.z).normalize(); pose(); if (entra.pasa(`b${n}`, u, E.augur + t0 + 30)) { truena(p.clone().addScaledVector(d, 0.5), 1); S.efecto("tiro1", n ? 0.8 : 0.3); S.efecto("pega", 1.5, 1 + n * 0.2); } camera.position.copy(p).addScaledVector(d, mix(5.4, 4.6, (m - t0) / 360)).add(V(-d.z * 1.1 * (n - 1), 1.7, d.x * 1.1 * (n - 1))); camera.lookAt(p); lente(44, asp); return sacude(m, t0 + 30, 0.34, 330); }
    const q = calm ? 0.7 : paso(m, 3700, TM.augur); pose(0, m < 4000 ? 1 : 0); D.g.cara("cat", 0.3); if (entra.pasa("ha", u, E.augur + 3710)) { entra.destello(LUZ[1], 0.7); S.efecto("golpazo", 0.8); } camera.position.copy(enMundo(1, mix(2.9, 2.2, q), mix(0.5, 0.75, q), mix(-3.9, -3.5, q))); camera.lookAt(enMundo(1, 0.75, 1.45, 0)); return lente(48, asp);
  }
  if (u < E.cara) { // Sogeking: cae del cielo y le quema la bandera a Barbanegra
    const m = u - E.soge, D = A, g = Math.atan2(mundo.vela().x, L / 2 - mundo.vela().z); if (entra.pasa("so", u, E.soge + 30)) { entra.destello("#0b1526", 0.9); S.efecto("vuela", 0.8); }
    if (m < 1700) { const k = calm ? 1 : clamp(m / 850), y = BORDE.y + 11 * (1 - k * k); if (k < 1) suelto(D, { x: 0, y, z: BORDE.z, g: 0, vuelta: (1 - k) * 12, anima: "run" }, dt); else para(D, { x: 0, ...BORDE, g: 0, k: m > 1250 ? 1 : 0 }, dt); D.g.cara("happy", 0.3); if (entra.pasa("cae", u, E.soge + 850)) { S.efecto("golpazo"); S.efecto("cae"); const p = enMundo(0, 0, 0.55, 0); mundo.dibujo("onda", p, { de: 0.6, a: 6.5, vida: 0.5 }); for (let n = 0; n < 7; n++) mundo.dibujo("humo", p.clone().add(V((n - 3) * 0.55, 0.05, 0)), { de: 0.5, a: 1.9, vida: 0.6, color: "#f6e6c4", sube: 0.4 }); mundo.astillas(p, 16, ["#c98f52", "#f2dfb6"], 1.4); } if (entra.pasa("abre", u, E.soge + 1250)) S.efecto("abre0", 1.3); const q = paso(m, 850, 1700); camera.position.copy(enMundo(0, mix(-2.3, -1.9, q), mix(0.55, 0.8, q), mix(-4.4, -3.5, q))); camera.lookAt(enMundo(0, 0, Math.min(6, y + 0.9), 0)); $("rayas").classList.toggle("ya", !calm && m < 800); lente(48, asp); return sacude(m, 850, 0.3); }
    const f = mundo.vela(), o = enMundo(0, 0, 2, -3.4);
    if (m < 2150) { const q = paso(m, 1700, 2150); para(D, { x: 0, ...BORDE, g, a: 0.12, k: 1 }, dt); D.g.cara("cat", 0.3); mundo.dibujo("flash", punta(D).add(V(0, -0.05, 0.3)), { de: 0.5, a: 1.1 + q, vida: 0.1, color: "#ff9a1e", alfa: 0.7 }); camera.position.copy(enMundo(0, mix(1.55, 1.3, q), 2, mix(-1.7, -1.5, q))); camera.lookAt(enMundo(0, 0, 1.8, 0)); return lente(mix(50, 42, q), asp); }
    if (m < 3150) { para(D, { x: 0, ...BORDE, g, a: 0.12, k: 1, tira: 0, carga: false }, dt); if (entra.pasa("fuego", u, E.soge + 2150)) { S.efecto("tiro0", 1.4); S.efecto("fuego"); mundo.fogonazo(punta(D), 0, 1.8); } return conBala(0, o, f, (m - 2150) / 1000, asp, { talla: 2.6, atras: 4.2, alto: 1.1, lado: 1.3 }); }
    if (m < 3750) { const n = V(Math.sin(0.42), 0, Math.cos(0.42)); if (entra.pasa("arde", u, E.soge + 3150)) { S.efecto("rompe"); S.efecto("golpazo"); truena(f.clone().addScaledVector(n, 1), 0, 2.2); } arde(f, n, 1); camera.position.copy(f).addScaledVector(n, mix(20, 23, (m - 3150) / 600)).add(V(3, -2.5, 0)); camera.lookAt(f); lente(50, asp); return sacude(m, 3150, 0.8, 500); }
    const q = calm ? 0.6 : paso(m, 3750, TM.soge); para(D, { x: 0, ...BORDE, g, a: 0, k: 0 }, dt); if (entra.pasa("hs", u, E.soge + 3760)) entra.destello(LUZ[0], 0.7); arde(f, V(Math.sin(0.42), 0, Math.cos(0.42)), 1.5); camera.position.copy(enMundo(0, mix(-0.5, -0.9, q), mix(1.5, 1.7, q), mix(5.9, 5.5, q))); camera.lookAt(enMundo(0, asp < 1.2 ? -1.5 : mix(-2.4, -2.7, q), 2.35, -3)); return lente(asp < 1.2 ? 46 : 40, asp);
  }
  if (u < E.muestra) { // cara a cara: la pantalla se parte, y los dos tiros se topan en medio
    const m = u - E.cara; for (const d of [A, B]) { para(d, { x: 0, ...BORDE, g: 0, k: m > 1150 ? 1 : 0, tira: m > TIRAN ? 0 : 1, carga: m < TIRAN }, dt); d.g.cara(m > 1150 ? "cat" : "happy", 0.3); } if (entra.pasa("vs", u, E.cara + 200)) { entra.destello("#fff", 0.8); S.efecto("trueno"); } if (entra.pasa("arr", u, E.cara + 1150)) { S.efecto("abre0"); S.efecto("abre1"); } for (const n of [700, 1500, 1850]) if (entra.pasa(`l${n}`, u, E.cara + n)) S.efecto("late", 1.2);
    if (m < TIRAN) { careo = m; $("vs").hidden = m < 200; return; }
    const k = clamp((m - TIRAN) / (CHOCA - TIRAN)), c = V(0, 1.75, 0); if (entra.pasa("dos", u, E.cara + TIRAN)) { S.efecto("tiro0", 1.2); S.efecto("tiro1", 1.2); for (const d of [A, B]) { mundo.fogonazo(punta(d), d.i, 1.8); d.bala = 1; } } if (k < 1) for (const i of [0, 1]) { const b = mundo.balas[i], o = enMundo(i, 0, 1.75, -1.6); b.visible = true; b.scale.setScalar(4); b.position.copy(o).lerp(c, k ** 1.5); b.lookAt(c); b.rotateZ(ms() / 60); mundo.dibujo("humo", b.position, { de: 0.6, a: 1.9, vida: 0.4, color: i ? "#d8fffb" : "#ff9a3a", alfa: 0.75 }); }
    if (entra.pasa("choca", u, E.cara + CHOCA)) { S.efecto("choque"); for (const [de, a, color, v] of [[2, 15, "#fff6c8", 0.4], [1, 9, "#ffb347", 0.55], [1, 8, "#8ff0e6", 0.55]]) mundo.dibujo("flash", c, { de, a, vida: v, color }); mundo.dibujo("onda", c, { de: 1, a: 22, vida: 0.6 }); mundo.dibujo("brillo", c, { de: 2, a: 14, vida: 0.7, color: "#fff6e2", giro: 0.3, gira: 1, encima: true }); stage.brillos(c, calm ? 14 : 40, ["#ffc53a", "#3fd0c6", "#fff6e2"], { up: 5, spread: 9, size: 0.34, life: 1.1 }); }
    const r = mix(L * 0.62, L * 0.46, paso(m, TIRAN, CHOCA)) * (asp < 1.2 ? 1.5 : 1); camera.position.set(r, mix(3.4, 2.4, k), 0); camera.lookAt(0, 1.5, 0); lente(asp < 1.2 ? 60 : 54, asp); return sacude(m, CHOCA, 0.5, 480);
  }
  // Dos jugadas: se asoma, apunta con la mira y le da; y luego asomarse y meterse
  const di = (k, a, b = "") => { if (decia !== k) { decia = k; dice(a, b, 0); } }, m = u - E.muestra, P = PLANOS[base.plano], c = P.l[P.sale], w = TIPOS[c.k].w / 2, z = c.z + TIPOS[c.k].d / 2 + 0.7; if (entra.pasa("m", u, E.muestra + 20)) { entra.destello("#fff", 1); S.ponte(OBS ? "nada" : "calma"); }
  if (m < 2950) {
    const xb = mix(c.x, c.x + w + 0.75, paso(m, 200, 850)), obj = { x: xb, z }, yo0 = { x: -(c.x + w + 0.2), z: 1.2 }, h = hacia(ojo(yo0), alla(obj, 1.58, L)), k = paso(m, 750, 1000), g = mix(h.g + 0.14, h.g, paso(m, 600, 1600)), a = mix(h.a + 0.04, h.a, paso(m, 600, 1600)), tira = m > 1950; if (m < 1950) di("b", T("Mantén para apuntar, suelta para disparar", "Hold to aim, release to shoot"), T("Camina con el pulgar izquierdo, apunta con el derecho", "Walk with your left thumb, aim with your right")); if (entra.pasa("ab", u, E.muestra + 750)) S.efecto("abre0");
    yo.k = k * (tira ? 0 : 1); if (entra.pasa("ti", u, E.muestra + 1950)) { S.efecto("tiro0"); S.efecto("dio"); const o = enMundo(0, yo0.x, OJOS, yo0.z), f = enMundo(1, xb, 1.58, z); mundo.estela(o.clone().add(V(0.1, -0.25, 0)), f, 0); mundo.dibujo("flash", f, { de: 0.6, a: 3, vida: 0.22, color: "#fff6c8" }); mundo.astillas(f, 14, CONFETI, 1.2); S.efecto("vuela", 0.6); }
    if (tira) { di("c", T("¡Solo cuenta en la cabeza!", "Only headshots count!"), base.vidas > 1 ? T(`Dale ${base.vidas} veces y ganas la ronda`, `Hit them ${base.vidas} times to win the round`) : T("Un tiro y ganas la ronda", "One hit wins the round")); vuelaMuestra(B, obj, m - 1950, dt); } else para(B, { x: xb, z, g: 0, anima: m > 200 && m < 850 ? "walk" : "idle" }, dt); mundo.despeja(0, -9); camera.position.copy(enMundo(0, yo0.x, OJOS, yo0.z)); camera.rotation.set(a, giroCam(0, g), 0, "YXZ"); return lente(mix(38, 13, suave(k) * (tira ? clamp(1 - (m - 1950) / 160) : 1)), asp);
  }
  if (entra.pasa("m2", u, E.muestra + 2950)) entra.destello("#102642", 0.7); yo.k = 0; const n = m - 2950, lx = c.x > 0 ? -1 : 1, q = paso(n, 300, 650) - paso(n, 950, 1200), x = c.x + lx * q * (w + 0.7), va = (n > 300 && n < 650) || (n > 950 && n < 1200); di("e", T("Asómate y métete rápido", "Peek out and duck back"), T("Si ya estás tapado cuando llega la bala, no te da", "If you're behind cover when the bullet lands, it misses")); para(A, { x, z, g: 0, k: 0, anima: va ? "run" : "idle" }, dt); A.g.cara(n > 1330 ? "happy" : "open", 0.3);
  const f = enMundo(0, c.x + lx * (w + 0.8), 1.5, z + 6), de = enMundo(1, 2, 1.4, 1); if (entra.pasa("pe", u, E.muestra + 2950 + 1230)) { S.efecto("tiro1", 0.8); S.efecto("zumba"); mundo.estela(de, f, 1); } camera.position.copy(enMundo(0, c.x + lx * 1.2, 2.5, z + 4.1)); camera.lookAt(enMundo(0, c.x + lx * 0.7, 1.35, z - 2)); lente(48, asp);
}
/** La vela sigue ardiendo un rato. */
function arde(f, n, k) { if (Math.random() < (calm ? 0.2 : 0.55)) { const a = Math.random() * TAU, p = f.clone().addScaledVector(n, 1); p.x += Math.cos(a) * 2.6; p.y += Math.sin(a) * 2.4; mundo.dibujo(Math.random() < 0.7 ? "flash" : "humo", p, { de: 1.4 * k, a: 3.4 * k, vida: 0.45, color: ["#ff8a1e", "#ffc53a", "#ff6a2a"][Math.floor(Math.random() * 3)], sube: 5, alfa: 0.9 }); } }
/** Cara a cara: cada quien en su mitad, y la cámara se le va acercando. */
function deCerca(i, aspect) { const k = calm ? 0.6 : suave(clamp(careo / TIRAN)), s = i ? -1 : 1; camera.position.copy(enMundo(i, s * mix(1.5, 0.95, k), mix(1.75, 1.95, k), mix(-4.3, -3.1, k))); camera.lookAt(enMundo(i, s * 0.05, 1.86, 0)); lente(mix(42, 34, k), aspect); }
function vuelaMuestra(d, p, e, dt) { const q = e / 1000; d.g.cara("ouch", 0.3); suelto(d, { x: p.x, y: 4 * q + 9 * q * q, z: p.z + q * 9, vuelta: -q * 9, anima: "run" }, dt); }

// ---------- El marcador ----------
function marcador(m) {
  const v = base, on = Boolean(v) && !ended && m !== "intro"; $("top").hidden = !on; if (!on) return; const t = now(), falta = Math.max(0, Math.ceil((v.until - t) / 1000)), caeYa = m !== "cae" || v.vs?.como !== "tiro" || t - v.at > 60;
  v.players.forEach((p, i) => { const L = document.querySelector(`.lado.${i ? "d" : "i"}`), w = p.w - (!caeYa && v.vs.won === i ? 1 : 0), k = `${w}|${v.rondas}|${p.v}|${v.vidas}`; if (L.dataset.k === k) return; L.dataset.k = k; L.querySelector(".pts").replaceChildren(...Array.from({ length: v.rondas }, (_, n) => el("i", { className: n < w ? "on" : "" }))); L.querySelector(".vidas").replaceChildren(...(v.vidas > 1 ? Array.from({ length: v.vidas }, (_, n) => el("i", { className: n < p.v ? "" : "no" })) : [])); });
  const r = $("reloj"); pon(r, v.phase === "duelo" ? String(falta) : v.phase === "ronda" ? String(v.dura) : "·"); r.classList.toggle("poco", v.phase === "duelo" && (falta <= 10 || v.abierto)); if (!quieto && v.phase === "duelo" && falta <= 5 && falta > 0 && tic !== falta) { tic = falta; S.efecto("tic", 0.8); } if (v.phase === "ronda" && !quieto && t - v.at > R.RONDA - 1500) { const k = Math.ceil((v.until - t) / 500); if (k !== tic && k > 0 && k < 4) { tic = k; nota(String(k), 0.5, "#fff6e2"); S.efecto("tic"); } }
  if (v.wait > t && !quieto) { const k = Math.ceil((v.wait - t) / 860); if (k !== tic) { tic = k; if (k < 4) nota(String(k), 0.7, "#ffc53a"); } }
}
const caja = V(), project = (x, y, z) => { caja.set(x, y, z).project(camera); return caja.z > 1 ? null : [((caja.x + 1) / 2) * mira.W, ((1 - caja.y) / 2) * mira.H]; };

// ---------- La espera y el podio ----------
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: p.name })));
function espera() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), w = $("espera"), b = room.stakes?.berries ?? [], t = room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : room.seats.length < 2 ? T("Falta tu rival", "Waiting for your rival") : missing.length ? T(`Falta ${names.join(", ")}`, `Waiting for ${names.join(", ")}`) : T("Ya están los dos", "Both are here"), key = JSON.stringify([room.stakes, room.error, t]); w.hidden = false; if (w.dataset.k === key) return; w.dataset.k = key;
  const wins = prizes(room.stakes?.prizes); if (b.length) wins.push(el("div", { className: "premio", textContent: b.slice(0, 2).map((n, i) => (EN ? `${["1st", "2nd"][i]} +${n}` : `${i + 1}.º +${n}`)).join(" · ") + " Berries" }));
  w.replaceChildren(el("div", { className: "falta", textContent: t }), ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), el("div", { className: "premio", textContent: me() >= 0 && !OBS ? T("Practica con las dianas: mantén para apuntar y suelta para disparar", "Practice on the targets: hold to aim, release to shoot") : T("Un duelo de francotiradores: un tiro gana la ronda", "A sniper duel: one hit wins the round") }), ...wins);
}
let gana = 0;
function podio() {
  const v = room.view, rank = room.places ?? R.places(v); if (!rank) return; mira.soltar(); calla(); $("top").hidden = true; mano(0, false); esconde(); gana = rank[0].seat; const own = rank.find((p) => p.seat === me()), nadie = v.vs?.como === "nadie";
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`Gana ${arroba(gana)}`, `${arroba(gana)} wins`) }), ...prizes(room.stakes?.prizes), el("div", { id: "lista" }, ...rank.map((p) => { const s = room.seats[p.seat], q = v.players[p.seat], r = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: String(p.place) }), s.avatar ? el("img", { src: s.avatar, alt: "", referrerPolicy: "no-referrer" }) : el("span", { className: "a", textContent: corto(s.name).charAt(0).toUpperCase() }), nombre(s.name, true), el("small", { textContent: `${p.score} ${p.score === 1 ? T("ronda", "round") : T("rondas", "rounds")}${room.stakes?.berries?.[p.place - 1] ? ` · +${room.stakes.berries[p.place - 1]} ฿` : ""}` }), el("p", { textContent: `${T(`Atinó ${q.dio} de ${q.tiros}`, `Hit ${q.dio} of ${q.tiros}`)}${q.esq ? T(` · esquivó ${q.esq}`, ` · dodged ${q.esq}`) : ""}` })); r.style.setProperty("--c", color(p.seat)); return r; })), ...(nadie ? [el("p", { textContent: T("Tres rondas sin que nadie le diera: gana quien llevaba más", "Three rounds with no hits: whoever was ahead wins") })] : []), ...(OBS ? [] : [el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })])); $("panel").hidden = false;
  if (parent !== window && !OBS) $("panel").querySelector(".main").onclick = (e) => { e.preventDefault(); parent.postMessage({ ohara: "salir" }, location.origin); }; corte(); mundo.escondites([0, 1].map((i) => base.cub[i].map(() => (i === gana ? 0 : 9))), 0); S.ponte(OBS ? "nada" : "calma"); S.efecto("gana"); for (let k = 0; k < 5; k++) setTimeout(() => stage.brillos(enMundo(gana, -1, 3, 1.8), 26, CONFETI, { up: 6, spread: 3.6, size: 0.3, life: 1.5 }), k * 420); if (OBS) setTimeout(() => tell("done"), 11000); if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
function pintaPodio(dt) {
  esconde(); const ancho = mira.W >= mira.H, A = duelo[gana], B = duelo[1 - gana], r = $("panel").getBoundingClientRect(), W = mira.W, H = mira.H; para2(A, 0.35, 2.3, "dance", dt); A.g.cara("happy", 0.4); B.g.root.visible = true; B.arma.g.visible = false; B.g.anima("idle"); B.g.cara("cry", 0.4); B.g.root.position.copy(enMundo(gana, -1.75, 0, 3.3)); B.g.root.rotation.set(0, giroCuerpo(gana, 0.12), 0); B.g.root.scale.setScalar(1); B.g.update(dt); camera.position.copy(enMundo(gana, -0.5, 1.9, 2.3 - (ancho ? 6.1 : 7.6))); camera.lookAt(enMundo(gana, -0.5, 1.3, 2.3)); lente(42, W / H); if (!$("panel").hidden) { camera.setViewOffset(W, H, ancho ? r.width / 2 : 0, ancho ? 0 : r.height / 2, W, H); camera.updateProjectionMatrix(); }
  for (const [d, x, z] of [[A, 0.35, 2.3], [B, -1.75, 3.3]]) { const w = enMundo(gana, x, -0.05, z), p = project(w.x, w.y, w.z), q = p && enPodio(d.tag, p[0], p[1]); if (!q) d.tag.hidden = true; else d.tag.style.setProperty("--at", `translate(${q[0]}px,${q[1]}px) translateX(-50%)`); }
}
const para2 = (d, x, z, anima, dt) => { suelto(d, { x: 0, z: 0, anima }, dt); d.g.root.position.copy(enMundo(gana, x, 0, z)); d.g.root.rotation.set(0, giroCuerpo(gana, 0), 0); };

// ---------- Cada cuadro ----------
let last = ms(), antesM = "", antesI = false, latido = 0; const pantalla = (r) => { if (!r) { renderer.setScissorTest(false); renderer.setViewport(0, 0, mira.W, mira.H); return; } renderer.setScissorTest(true); const y = mira.H - r[1] - r[3]; renderer.setViewport(r[0], y, r[2], r[3]); renderer.setScissor(r[0], y, r[2], r[3]); };
function mirilla(n, r, on, i) { const e = $(`mirilla${n}`); e.hidden = !on; if (!on) return; Object.assign(e.style, { left: `${r[0]}px`, top: `${r[1]}px`, width: `${r[2]}px`, height: `${r[3]}px` }); e.style.setProperty("--r", `${Math.min(r[2], r[3]) * 0.46}px`); e.style.setProperty("--l", LUZ[i]); e.dataset.i = i; }
function loop() {
  requestAnimationFrame(loop); const t = ms(), pasó = (t - last) / 1000, dt = Math.min(0.05, pasó); last = t; if (!room || !crew || !mundo || document.hidden) return; encuadra(); lento += pasó > 0.024 ? 1 : -0.6; if (lento < 0) lento = 0; if (lento > 50 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); lento = 0; }
  const m = modo(), juega = m === "juega" || m === "ensayo"; camera.clearViewOffset(); camera.aspect = mira.W / mira.H; if (m !== antesM) { antesM = m; document.body.dataset.modo = m; $("punto").hidden = !juega; for (const b of ["uno", "palanca"]) $(b).hidden = !juega || SOLO || (b === "palanca" && !mira.tactil); if (!juega) { mira.soltar(m === "intro" || (m === "cae" && !base?.vs?.fin)); alzada = 0; yo.k = 0; mano(0, false); } for (const q of dianas) q.o.visible = m === "ensayo"; for (const d of duelo) d.tag.hidden = true; if (m !== "cae") mundo.balas.forEach((b) => (b.visible = false)); if (juega) { mundo.despeja(0, null); mundo.despeja(1, null); } if (m === "ensayo" || m === "vuelo") esconde(); }
  let u = null; if (base && playing() && !ended) u = entra.va(base, now(), R.INTRO); if (u === null) decia = ""; const pasaT = quieto ? 0 : dt; gente(pasaT, m); if (m === "ensayo") practica(dt);
  if (m === "intro") entrada(pasaT, u ?? 0); else if (antesI) { careo = -1; $("vs").hidden = true; $("rayas").classList.remove("ya"); document.body.classList.remove("epico"); mundo.agujerea(true); mundo.balas.forEach((b) => b.scale.setScalar(1)); } antesI = m === "intro";
  const D = dobles(), L = D ? mitades() : null; document.body.classList.toggle("doble", D); if (juega) jugador(dt, m); else if (m === "cae") caida(pasaT); else if (m === "podio") pintaPodio(dt); else if (m === "vuelo") vuelo();
  if (base) marcador(m); else $("top").hidden = true; if (t > diceHasta) $("dice").classList.add("no"); if (t > notaHasta) $("nota").hidden = true; $("golpe").style.opacity = Math.max(0, Number($("golpe").style.opacity) - dt * 1.7); $("clic").hidden = !(juega && !mira.tactil && !SOLO && !document.pointerLockElement && !paused());
  if (m === "juega" && base.phase === "duelo" && (base.abierto || base.until - now() < 12000) && !quieto) { if (!OBS) S.ponte("tenso"); if (t - latido > 760) { latido = t; S.efecto("late", 0.6); } }
  if (juega || m === "mira") { if (!quieto) vuelan(); } mundo.mueve(pasaT, t); for (const i of [0, 1]) $(`placa${i}`).hidden = !D;
  if (L) { L.forEach((r, i) => { const P = $(`placa${i}`); P.style.left = `${r[0] + 10}px`; P.style.top = `${r[1] + r[3] - P.offsetHeight - (m === "intro" && r[1] + r[3] >= mira.H - 2 ? Math.min(58, Math.max(20, mira.H * 0.06)) + 14 : 10)}px`; pantalla(r); const a = r[2] / r[3]; if (m === "intro") deCerca(i, a); else if (m === "mira" || (base.vs?.como === "tiro" && base.vs.won === i)) detras(i, a); else defrente(i, a); mirilla(i, r, m === "mira" && (rastros[i]?.k ?? 0) > 0.55, i); if (i) renderer.render(scene, camera); else stage.pintar(dt); if (m === "mira") mundo.despeja(i, null); }); pantalla(null); }
  else { const muestra = m === "intro" && yo.k > 0.75; mirilla(0, [0, 0, mira.W, mira.H], (juega && yo.k > 0.75) || muestra, juega ? lado() : 0); $("mirilla1").hidden = true; $("punto").classList.toggle("no", yo.k > 0.75); $("dice").classList.toggle("lejos", juega && yo.k > 0.4); $("espera").classList.toggle("lejos", juega && yo.k > 0.4); pantalla(null); stage.pintar(dt); } vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; mira.soltar(); $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: S.abrir, efectos: (on) => S.callar(!on) }); else if (HASH.has("s")) S.abrir(); else S.callar(true);
{ const p = $("ajuste"), pinta = () => { $("sens").value = sens; pon($("sensn"), sens.toFixed(1)); }; $("engrane").onclick = () => { p.hidden = !p.hidden; if (!p.hidden) mira.soltar(); }; $("listo").onclick = () => (p.hidden = true); $("sens").oninput = (e) => { sens = Number(e.target.value); try { localStorage.setItem("ohara-mira-sens", sens); } catch { /* sin guardar */ } pinta(); }; pinta(); }
if (OBS) for (const id of ["mute", "engrane"]) $(id).hidden = true;
const progress = (p) => ($("bar").firstElementChild.style.width = `${p}%`), espera2 = (f, s) => Promise.race([f, new Promise((q) => setTimeout(q, s))]);

/** En este aparato, sin internet: las mismas reglas y el otro juega solo. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; }, copia = (x) => JSON.parse(JSON.stringify(x));
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, num = (k, d) => (HASH.has(k) ? Number(HASH.get(k)) : d), level = num("d", 2), lag = num("lag", 0), luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy").split(",").slice(0, 2), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { if (names.length > 1) m.seats[own === 1 ? 0 : 1].here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  if (names.length < 2) m.seats.push({ name: "@roy", avatar: null, color: 1, here: true }); const s = R.create(2, num("seed", (Math.random() * 2 ** 32) >>> 0), Math.round(hora()) + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, rondas: num("rondas", 5), vidas: num("vidas", 1), aguante: num("aguante", 2), dura: num("dura", 45), lejos: num("lejos", 2) }), vista = () => copia(R.view(s));
  const send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: vista(), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return false; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); return true; }; globalThis.__s = s;
  const solos = crearBots([0, 1].filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => { if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (any) send(); if (!HASH.has("quieto")) solos(s, t, entraJ); }, 16); estado({ ...m, status: "playing", view: vista() });
}
(async () => {
  try {
    progress(15); const c = await cargar(stage.grad, AVATAR); progress(45); await espera2(Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), 4000).catch(() => {}); await new Promise((f) => setTimeout(f, 30)); mundo = crearMundo(stage); for (const i of [0, 1]) { enMano[i] = crearArma(i, stage.grad, true); enMano[i].g.traverse((o) => (o.frustumCulled = false)); enMano[i].g.visible = false; funda.add(enMano[i].g); } hazDianas(); progress(65);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; mira.mide(); encuadra(); document.body.classList.toggle("obs", OBS); if (DEMO) demo(); else estado(room); if (ended && !room.view) return; const todas = duelo.map((d) => d.g); await espera2(Promise.all(todas.map((g) => g.lista)), 8000); progress(88); await stage.calienta(crew, todas, mundo.dibujos); if (base) mundo.escondites(base.cub, base.aguante); $("hud").hidden = false; requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost" || location.hostname === "127.0.0.1") globalThis.ohara = { get room() { return room; }, get base() { return base; }, get modo() { return modo(); }, get rastros() { return rastros; }, get tarda() { return tarda; }, get duelo() { return duelo; }, get u() { return base ? R.INTRO - (base.until - now()) : null; }, yo, mira, stage, R, get mundo() { return mundo; }, sube: () => sube(), suelta: () => { solto = ms(); }, set ritmo(k) { hora(); ritmo = k; } };
