// «Carrera de wavers»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en wavers-reglas.js; cómo se maneja, en manejo.js; las pistas, en pistas.js y mundo.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&pista=0–4][&vueltas=2][&d=2][&objetos=1][&traes=3][&espejo=1][&llena=0][&yo=2][&ver=1][&solo=1][&ya=1][&espera=1][&lag=160][&lado=1][&sigue=2][&fps=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada
// Tu waver se mueve aquí (nadie te la corrige) y se le avisa a la sala por dónde vas; a los demás se les dibuja donde van AHORITA según lo último que mandaron (corredores.js, `siguelo`).
// `S` = el estado de la carrera: lo último completo de la sala + los pedacitos (`R.recibe`, la misma cuenta que hace la sala) + lo mío que todavía no me confirma (`pend`).
import * as THREE from "three";
import * as R from "./wavers-reglas.js";
import * as M from "./manejo.js";
import * as audio from "./audio.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { avisos, entrar } from "../motor/sala.js";
import { noCargo } from "../motor/carga.js";
import { crearDirector } from "../motor/director.js";
import { crearSigue } from "../motor/sigue.js";
import { crearBot } from "./bot.js";
import { ang, CHISPA, crearCorredores, deWaver, siguelo } from "./corredores.js";
import { crearDibujos } from "./cosas.js";
import { crearEfectos } from "./efectos.js";
import { crearDedo } from "./dedo.js";
import { crearModelos, DIBUJO, NOMBRES } from "./modelos.js";
import { crearMuestra } from "./muestra.js";
import { crearMundo } from "./mundo.js";
import { crearCosas, FRENETICO, OBJETOS } from "./objetos.js";
import { crearPodio } from "./podio.js";
import { PISTAS } from "./pistas.js";
import { aplica, crearBots, foto, leDio, retoma } from "./wavers-bot.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo"), LOCAL = /^(localhost|127\.|192\.168\.)/.test(location.hostname), AUTO = HASH.has("auto") && (DEMO || LOCAL); // en una partida de verdad nadie corre solo
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, suave = (k) => { const t = clamp(k); return t * t * (3 - 2 * t); }, copia = (o) => structuredClone(o);
const ORD = (n) => (EN ? ["th", "st", "nd", "rd"][n] ?? "th" : ".º"), seg = (ms) => { const t = Math.max(0, ms) / 1000; return `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`; }, CONFETI = ["#ffc53a", "#ffffff", "#6ad8ff", "#ff7f56", "#7fe08a"], LUGARES = { playa: ["Playa Ángel", "Angel Beach"], bosque: ["Upper Yard", "Upper Yard"], tormenta: ["La tormenta de Enel", "Enel's Storm"] };
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { renderer, scene, camera, brillos } = stage; for (const o of [...scene.children]) if (o.isMesh) scene.remove(o); camera.near = 0.3; camera.far = 700;
const fx = crearEfectos(scene, camera), modelos = crearModelos(stage); let dpr = Math.min(devicePixelRatio || 1, 2), lentos = 0, lejania = matchMedia("(pointer: coarse)").matches ? 0.9 : 1, mundo = null, mundoK = "", cosas = null, crew = null, C3 = null, dib = null, podio = null, muestra = null;
const mide = () => { const w = innerWidth, h = innerHeight, s = renderer.getSize(new THREE.Vector2()); if (s.x !== w || s.y !== h || renderer.getPixelRatio() !== dpr) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); } camera.aspect = w / h; };
/** Pone la pista que toca (se arma una vez; en la copa, mientras ven los resultados). */
function ponMundo(n, espejo) {
  const k = `${n}|${espejo}`; if (mundoK === k) return false; mundo?.fuera(); mundoK = k; mundo = crearMundo(stage, R.pistaDe(n, espejo)); cosas = null; dib?.limpia(); trazo(); muestra = null; return true;
}

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), S = null, ensayo = null, pend = [], qn = 0, ended = false, vivo = false, fase = "", quieto = false, guys = [], tags = [], antesSeats = "", tags2 = []; const lente = crearSigue({ alto: false }), dos = crearDirector();
const now = () => real(), me = () => room?.me ?? -1, yo = () => (ensayo ? 0 : SOLO || MIRA ? -1 : me()), playing = () => room && (room.status === "playing" || room.status === "done") && room.view, paused = () => Boolean(room?.pausedAt);
/** El muñeco del lugar `i`: practicando solo estás tú. */
const gi = (i) => (ensayo ? guys[Math.max(0, me())] : guys[i]), arroba = (i) => nombres[i]?.name ?? "";
/** Los lugares que llenan computadoras traen nombre de gente del cielo. */
const CIELO = ["Conis", "Wyper", "Aisa", "Raki", "Laki", "Braham", "Genbo"]; let nombres = [];
function seats() {
  const total = (room.view?.players?.length ?? (room.previo?.llena === false ? room.seats.length : R.CUPO)), key = `${room.seats.map((s) => `${s.name}·${s.color}·${s.traje ?? ""}`).join("|")}·${total}·${me()}`; if (key === antesSeats) return false; antesSeats = key;
  for (const g of guys) C3.quita(g); guys = []; tags = []; tags2 = []; $("tags").replaceChildren(); const usados = new Set(room.seats.map((s) => s.color)), libres = COLORES.map((_, i) => i).filter((i) => !usados.has(i));
  nombres = Array.from({ length: Math.max(total, room.seats.length) }, (_, i) => room.seats[i] ?? { name: CIELO[(i - room.seats.length) % CIELO.length], color: libres[(i - room.seats.length) % libres.length] ?? i % 8, compu: true });
  nombres.forEach((s, i) => { const c = COLORES[s.color] ?? COLORES[0], g = C3.corredor(i, { color: c, traje: s.traje }); Object.assign(g, { sig: {}, mia: {}, w: null }); guys.push(g); const t = el("div", { className: `tag${s.compu ? " compu" : ""}` }, nombre(s.name)); t.style.setProperty("--c", c); t.hidden = true; $("tags").append(cuida(t)); tags.push(t); if (me() < 0) { const o = t.cloneNode(true); $("tags").append(o); tags2.push(o); } }); mio = null; return true;
}
const pinta = (id, h) => { const e = $(id); if (e.dataset.v !== h) { e.dataset.v = h; e.innerHTML = h; return true; } return false; };
const otraVez = (e, c = "ve") => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }, big = (t, s = 1.1) => { const b = $("big"); b.textContent = t; b.style.setProperty("--t", `${s}s`); otraVez(b); }, nota = (t, c = "#fff") => { const b = $("nota"); b.textContent = t; b.style.color = c; otraVez(b); }, vibra = (n) => { try { navigator.vibrate?.(n); } catch { /* no hay */ } };
let dicho = ""; const say = (a, b = "") => { const k = `${a}|${b}`; if (k === dicho) return; dicho = k; const e = $("say"); e.hidden = !a; e.children[0].textContent = a; e.children[1].textContent = b; };
const hechas = new Set(), una = (k) => !hechas.has(k) && Boolean(hechas.add(k));
/** Qué tan fuerte se oye algo que pasa allá, y de qué lado. */
const oye = (name, at, n = 0, f = 1) => { if (!at || !vivo) return; const dx = at.x - camera.position.x, dz = at.z - camera.position.z, d = Math.hypot(dx, dz), e = camera.matrixWorld.elements; audio.efecto(name, f * clamp(1.25 - d / 62), n, d < 3 ? 0 : clamp((dx * e[0] + dz * e[2]) / Math.max(8, d), -0.8, 0.8)); };

// ---------- El dedo ----------
const dedo = crearDedo({ $, T, usa: (u, d) => usa(u, d), toca: (desliza) => toca(desliza), der: () => mio?.w }), { mando, pref } = dedo;

// ---------- Lo que manda la sala ----------
const pegaPend = () => { const p = S?.players[yo()]; if (!p) return; pend = pend.filter((b) => b.q > p.q && now() - b.t < 2500); const q = p.q; for (const b of pend) R.recibe(S, copia(b)); p.q = Math.max(q, p.q); qn = Math.max(qn, p.q); };
function deLaSala(v) { S = v; pegaPend(); }
const manda = (d) => { if (ensayo) { if (R.move(ensayo, 0, d, Math.round(now()))) pedacito(copia(ensayo.bit)); } else sala?.jugada(d); };
function pedacito(b) {
  if (!S || !S.players[b.i] || (!ensayo && !playing())) return; const mia = b.i === yo(), k = mia && b.q ? pend.findIndex((q) => q.q === b.q) : -1;
  if (k >= 0) { pend.splice(k, 1); if (b.k === "g" || b.k === "h") return; if (b.k === "u") { S.cosas = S.cosas.filter((c) => c.id !== -b.q); R.recibe(S, { ...b, ya: 1 }); return novedad(b, true, true); } }
  R.recibe(S, b); novedad(b, mia, false);
}
/** Lo que se ve y se oye cuando alguien hace algo. `ya` = lo mío, que ya había sonado. */
function novedad(b, mia, ya) {
  const g = gi(b.i), at = g?.v, i = yo(); if (!vivo || !g) return;
  if (b.k === "b" && b.o && mia) { if (b.fk) setTimeout(() => { if (S?.players[i]?.fk) { audio.efecto("frenesi"); nota(T(`¡Frenesí de ${NOMBRES[b.fk][0]}!`, `${NOMBRES[b.fk][1]} frenzy!`), "#ffe98a"); dib.destella(0.5); } }, R.RULETA - 60); return; }
  if (b.k === "u") {
    if (i < 0) usos.set(b.i, { o: b.o, t: b.t });
    if (!ya && !mia) { if (b.o === "silbato" || b.o === "mantra") oye(b.o, at); else if (b.x && b.o !== "thor") oye("avienta", at); else if (b.o === "dial" || b.o === "tres") oye("turbo", at, 4, 0.6); if (b.o === "impacto") { dib.onda(g); oye("impacto", at); } }
    if (b.o === "raigo" && b.l?.length) { dib.destella(1); audio.efecto("raigo"); for (const [j] of b.l) { const q = gi(j)?.v; if (q) dib.rayo(V(q.x, q.y, q.z), 1.6); } if (!mia) { const yoMe = b.l.some(([j]) => j === i); nota(yoMe ? T("¡Raigo! Te hiciste chiquita", "Raigo! You shrank") : T(`¡${arroba(b.i)} soltó un Raigo!`, `${arroba(b.i)} unleashed Raigo!`), yoMe ? "#ffb0a2" : "#cfe0ff"); if (yoMe) audio.efecto("chico"); } else nota(T(`¡Raigo! Encogiste a ${b.l.length}`, `Raigo! You shrank ${b.l.length}`), "#ffe98a"); }
    if (b.o === "thor" && b.x?.j === i) { nota(T("¡El Thor viene por ti!", "El Thor is coming for you!"), "#ffb0a2"); vibra([60, 60, 60]); } return;
  }
  if (b.k === "h" && b.u !== undefined) { oye("tapa", at); return; } if (b.k === "h") { oye("pega", at, 0, 0.8); if (at) brillos(V(at.x, at.y + 0.8, at.z), 12, ["#ffe04a", "#fff"], { up: 5, spread: 6 }); if (i < 0 && b.j !== undefined && b.j !== b.i) relata(T(`${arroba(b.j)} le dio a ${arroba(b.i)}`, `${arroba(b.j)} hit ${arroba(b.i)}`), b.o && NOMBRES[b.o] ? T(...NOMBRES[b.o]) : ""); if (b.j === i && b.i !== i && i >= 0) { audio.efecto("ledi"); nota(T(`¡Le diste a ${arroba(b.i)}!`, `You hit ${arroba(b.i)}!`), "#b9ffb0"); } return; }
  if (b.k === "p" && b.f !== undefined && !ensayo) { const n = S.players.filter((p) => p.fin !== null).length; if (i < 0 || (S.players[i].fin !== null && b.i !== i)) { if (n <= 3) nota(`${n}${ORD(n)} ${arroba(b.i)}`, "#ffe98a"); } else if (n === 1) nota(T(`¡${arroba(b.i)} ya llegó!`, `${arroba(b.i)} finished!`), "#ffe98a"); if (at) oye("sube", at); }
}
function estado(m) {
  const before = room; room = m; if (!crew) return; if (m.previo && !m.view) ponMundo(m.previo.pistas[0], m.previo.espejo); if (m.view) { if (!mundo || m.view.phase !== "corte") ponMundo(m.view.pistas[m.view.carrera], m.view.espejo); } if (seats() && vivo) stage.calienta(crew, guys.map((g) => g.chan));
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  $("fps").hidden = !HASH.has("fps");
  if (!playing()) { document.body.classList.add("esperando"); if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) audio.efecto("entra"); }); $("espera").hidden = false; waiting(); if (!ensayo && me() >= 0) practica(); return; }
  document.body.classList.remove("esperando"); if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; if (paused() !== quieto) pausa(); deLaSala(m.view); const id = `${m.view.phase}${m.view.carrera}`; if (fase !== id) { const antes = fase; fase = id; cambia(m.view, antes); }
}
function olvida() { S = null; mio = null; pend = []; cosas = null; hechas.clear(); dib.limpia(); usos.clear(); for (const g of guys) { g.sig = {}; g.w = null; } }
function pausa() { quieto = paused(); $("pausa").hidden = !quieto || ended; audio.volumen(quieto ? 0.06 : 0.3); }
function cambia(v, antes) {
  $("corte").hidden = v.phase !== "corte"; $("peligro").hidden = true; say(""); document.body.classList.toggle("corriendo", v.phase === "play");
  if (v.phase === "intro") { audio.ponte("calma", PISTAS[v.pistas[0]].id); audio.volumen(0.3); }
  if (v.phase === "play") { olvida(); deLaSala(copia(room.view)); entra.fuera(); musica = ""; camara.lista = false; }
  if (v.phase === "corte") { audio.ponte("calma"); resultados(v); for (const g of guys) g.alFinal = true; }
  if (v.phase === "fin") { const w = ganador(v); big(w === yo() ? T("¡Ganaste!", "You won!") : T(`¡${arroba(w)} ganó!`, `${arroba(w)} wins!`), 2.4); audio.efecto("meta"); }
  if (v.phase === "over") { ended = true; setTimeout(final, antes ? 250 : 0); }
}
/** La persona que va mejor (las computadoras solo llenan lugares). */
const ganador = (v) => R.mejores(v).find((i) => !v.players[i].compu) ?? 0;
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error, room.previo, me()]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean), line = b.slice(0, 4).map((n, i) => `${i + 1}.º\u00a0+${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes), L = room.previo?.pistas ?? [0], donde = L.length > 1 ? T("Copa de 3 pistas", "3-track cup") : T(...LUGARES[PISTAS[L[0]].id]);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com​/juegos" })); } else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(el("div", { className: "premio", textContent: `${donde} · ${T(`${room.previo?.vueltas ?? 2} ${(room.previo?.vueltas ?? 2) === 1 ? "vuelta" : "vueltas"}`, `${room.previo?.vueltas ?? 2} ${(room.previo?.vueltas ?? 2) === 1 ? "lap" : "laps"}`)}` }), ...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("button", { id: "como", type: "button", textContent: T("Practica y escoge cómo manejas", "Practice and pick your controls"), onclick: () => dedo.abre() })] : []));
}
/** Mientras esperas: la misma pista para ti, sin que nada cuente. */
function practica() { const op = room.previo ?? {}; ensayo = R.ensaya({ ...op, pista: (op.pistas?.[0] ?? 0) + 1 }, Date.now() % 1e9, Math.round(now())); olvida(); S = copia(R.view(ensayo)); qn = 0; camara.lista = false; audio.ponte("calma", PISTAS[op.pistas?.[0] ?? 0].id); }

// ---------- Mi waver ----------
let mio = null, orden = [], peligro = null, antesLugar = 0, mandado = 0, mandadaM = -1, choque = 0; const VE = [];
const pista = () => mundo?.P, vista = (i) => VE[i];
function miWaver(v, t, dt) {
  const i = yo(), p = v.players[i]; if (!p || SOLO) { mio = null; return; } const P = pista(), tope = R.tope(v);
  if (!mio || mio.c !== p.c || mio.P !== P) { const w = retoma(P, p, tope); w.ch = 0; mio = { w, c: p.c, P, acum: 0, antes: { ...w }, v: {}, bot: AUTO ? crearBot(77, 0.85) : null, ip: {}, sal: null, caja: 0, vuelta: Math.max(0, p.vu.length) }; camara.lista = false; mandadaM = -1; }
  if (paused() || t < v.wait || t < v.sale || v.phase !== "play") return; const w = mio.w, c = mio.bot ? mio.bot.c : mando;
  if (!mio.va) { mio.va = true; if (mio.sal !== null) arranca(); }
  if (p.ch !== w.ch) { w.ch = p.ch; if (p.ch > t && M.entero(w)) { w.chico = (p.ch - t) / 1000; w.der = 0; } } if (!v.ayuda) mando.cuida = false;
  mio.acum = Math.min(0.08, mio.acum + dt); const otros = VE.filter((_, j) => j !== i);
  while (mio.acum >= M.DT) { mio.acum -= M.DT; Object.assign(mio.antes, { x: w.x, y: w.y, z: w.z, a: w.a }); if (mio.bot) mio.bot.piensa(w, P, M.DT, R.hora(v, t)); else mando.hora = R.hora(v, t) - mio.acum; M.avanza(w, c, P, M.DT); M.rebufo(w, otros, M.DT); }
  for (const o of otros) { const x = o.x, z = o.z, b = o.v; if (M.empuja(w, o)) { o.ex = (o.ex ?? 0) + o.x - x; o.ez = (o.ez ?? 0) + o.z - z; o.v = b; if (t - choque > 500) { choque = t; audio.efecto("choca", 0.8); vibra(12); brillos(V((w.x + o.x) / 2, w.y + 0.8, (w.z + o.z) / 2), 9, ["#ffe04a", "#fff"], { up: 3, spread: 3 }); } } }
  if (p.fin === null) { golpes(v, w, t, i, P); recoge(v, w, t, i, P); vueltas(v, w, i, P); }
  if (AUTO && Math.random() < dt * 1.2) usa(0, 0); const f = R.banderas(w); if (p.fin === null && (t - mandado >= 48 || (f !== mandadaM && t - mandado >= 28))) { mandado = t; mandadaM = f; manda({ q: ++qn, t: Math.round(t), c: mio.c, ...foto(w) }); }
}
/** Un toque en la pantalla (o Espacio). Primero ve si es para la salida o para el truco; si no era, regresa falso y se usa el objeto. */
function toca(desliza = false) {
  const v = S, t = now(), w = mio?.w; if (!w || mio.bot || v.phase !== "play" || paused() || mio.meta) return false;
  if (!ensayo && t < v.sale + M.SALIDA.tras * 1000) { const d = (t - v.sale) / 1000; if (desliza) return false; if (mio.sal === null && d >= -1) { mio.sal = d; $("reloj").style.setProperty("--tu", String(vaReloj(-d * 1000))); $("reloj").classList.add("toco"); audio.efecto("tic"); vibra(12); if (d > 0) arranca(); else if (d < -M.SALIDA.antes) nota(T("Muy pronto", "Too soon"), "#ffb0a2"); } return true; } // solo cuenta el primer toque desde que sale el 1: picarle muchas veces no sirve
  return t >= v.sale && t >= v.wait && M.pica(w, pista(), R.hora(v, t));
}
/** El turbo de la salida, según qué tan cerca del «¡Ya!» tocó. */
function arranca() { const d = Math.abs(mio.sal), q = M.SALIDA; if (mio.sal < -q.antes || mio.sal > q.tras) return; if (d <= q.perfecta) M.turbo(mio.w, q.t, 1.3, 8); else M.turbo(mio.w, q.medio, 1.25, 11); }
const local = (b) => { b.q = qn; pend.push(b); R.recibe(S, copia(b)); };
function golpes(v, w, t, i, P) {
  if (!M.entero(w)) return; const p = v.players[i], o = cosas?.toca({ s: i, x: w.x, y: w.y, z: w.z, rec: w.recorre }, t);
  if (o) { const tapa = (o.k === "tiburon" || o.k === "bola") && p.obj.some((q) => q.k === "nube" && t >= q.r); if (tapa) { w.inm = 0.8; audio.efecto("tapa"); nota(T("¡La nube te cubrió!", "The cloud covered you!"), "#d7e6a4"); } else M.golpea(w, o.k === "thor" ? "vuela" : "gira"); manda({ q: ++qn, h: o.id, ...(tapa ? { tapa: 1 } : {}) }); local({ k: "h", i, j: o.i, t, id: o.id, o: o.k, ...(tapa ? { u: p.obj.findIndex((q) => q.k === "nube") } : {}) }); if (!tapa) auch(o.i === i ? -1 : o.i, o.k); return; }
  let j = VE.findIndex((q, k) => k !== i && q && (q.mantra || q.pierre) && Math.hypot(q.x - w.x, q.z - w.z) < 1.9 && Math.abs(q.y - w.y) < 3), onda = false; if (j < 0) { j = leDio(v, i, w, VE, t); if (j >= 0 && mio.ip[j] === v.players[j].ip) j = -1; else if (j >= 0) { mio.ip[j] = v.players[j].ip; onda = true; } }
  if (j >= 0 && M.golpea(w, "gira")) { manda({ q: ++qn, h: -1 - j }); local({ k: "h", i, j, t }); auch(j, onda ? "impacto" : v.players[j].m & R.B.pierre ? "silbato" : "mantra"); } void P;
}
const AUCH = { nube: ["Pisaste una nube pantano", "You hit a swamp cloud"], bola: ["¡Bola de Satori!", "Satori's ball!"], tiburon: ["¡Te mordió el tiburón!", "Bitten by the sky shark!"], thor: ["¡El Thor!", "El Thor!"], impacto: ["¡Dial de impacto!", "Impact Dial!"], silbato: ["¡Te arrolló Pierre!", "Pierre ran you over!"], mantra: ["¡Te llevó con su Mantra!", "Hit by their Mantra!"] };
function auch(j, k) { nota(j >= 0 && j !== yo() ? `${T(...AUCH[k])} · ${arroba(j)}` : T(...AUCH[k]), "#ffb0a2"); }
function recoge(v, w, t, i, P) {
  if (w.cae > 0 || w.saca > 0) return; const p = v.players[i]; if (v.objetos && t >= mio.caja) for (let b = 0; b < P.cajas.length; b++) { const q = P.cajas[b]; if (t < v.cajas[b] || Math.abs(q.x - w.x) > 1.6 || Math.abs(q.z - w.z) > 1.6 || Math.abs(q.y - w.y) > 3) continue; v.cajas[b] = t + R.CAJA; mio.caja = t + R.OTRA_CAJA; audio.efecto("caja"); vibra(9); brillos(V(q.x, q.y + 1.1, q.z), 16, ["#8fe3ff", "#fff", "#ffe98a"], { up: 4, spread: 5 }); manda({ q: ++qn, b }); break; }
  const l = []; P.oros.forEach((q, b) => { if (t >= v.oros[b] && Math.abs(q.x - w.x) < 1.5 && Math.abs(q.z - w.z) < 1.5 && Math.abs(q.y - w.y) < 2.2) l.push(b); }); if (l.length) { manda({ q: ++qn, g: l }); local({ k: "g", i, l, t }); audio.efecto("oro"); for (const b of l) brillos(V(P.oros[b].x, P.oros[b].y + 0.9, P.oros[b].z), 5, ["#ffd23c", "#fff0a0"], { up: 4, spread: 2, size: 0.28, life: 0.5 }); } w.oro = p.oro;
}
function vueltas(v, w, i, P) {
  const n = Math.floor(w.recorre / P.largo); if (n <= mio.vuelta || n > 900) return; mio.vuelta = n; if (ensayo) return;
  if (n >= v.vueltas) { mio.bot = crearBot(9 + i, 0.6); mio.bot.c.cuida = true; big(T("¡Meta!", "Finish!"), 1.8); audio.efecto("meta"); mio.meta = now(); vibra(60); for (let k = 0; k < 4; k++) setTimeout(() => brillos(guys[i].root.position.clone().add(V(0, 1.8, 0)), 22, CONFETI, { up: 6, spread: 4, size: 0.4, life: 1.2 }), k * 260); }
  else if (n === v.vueltas - 1) ultima(); else { big(T(`Vuelta ${n + 1}`, `Lap ${n + 1}`), 1.2); audio.efecto("listo"); }
}
function ultima() { big(T("¡Última vuelta!", "Final lap!"), 1.7); audio.efecto("ultima"); mundo.escena.campana?.(stage.time.value); }
/** Usar un objeto: `u` = cuál hueco · `d` = 1 adelante, −1 atrás, 0 = como mejor le va. */
function usa(u = 0, d = 0) {
  const v = S, i = yo(), t = now(), p = v?.players[i], w = mio?.w; if (!w || v.phase !== "play" || t < v.sale || t < v.wait || paused() || p.fin !== null || mio.meta || w.cae > 0 || w.saca > 0 || w.golpe > 0 || w.pierre > 0) return; const loco = R.frenetico(p, t), o = p.obj[u] ?? p.obj[u = 0], k = loco ? p.fk : o && t >= o.r ? o.k : null; if (!k || (loco && t < p.fu + FRENETICO.cada)) return;
  const atras = d ? d < 0 : k === "nube", P = pista(), cm = (q) => Math.round(q * 100), f = foto(w); let at = f.p, n = w.i; if (atras && ["nube", "bola", "tiburon"].includes(k)) at = [cm(w.x - Math.cos(w.a) * 1.8), cm(w.y), cm(w.z - Math.sin(w.a) * 1.8)]; else if (k === "nube") { n = (w.i + Math.round(24 / P.paso)) % P.N; const q = P.en(n, clamp(w.lat, -P.M(n).w + 1, P.M(n).w - 1)); at = [cm(q.x), cm(q.y), cm(q.z)]; }
  aplica(w, k); const q = ++qn, x = k === "impacto" ? cosas.cerca({ s: i, x: w.x, y: w.y, z: w.z }) : null, yaL = orden.filter((j) => v.players[j].fin === null), sig = yaL[yaL.indexOf(i) - 1]; manda({ q, t: Math.round(t), u: loco ? 0 : u, d: atras ? -1 : 1, p: at, a: f.a, i: n, ...(x ? { x } : {}) });
  const b = { k: "u", i, u: loco ? -1 : u, o: k, t, ...(x ? { r: x } : {}) }; if (["nube", "bola", "tiburon"].includes(k)) { const solo = k === "tiburon" && (atras || sig === undefined); b.x = { id: -q, k: solo ? "bola" : k, i, t, p: at, a: f.a + (atras && k !== "nube" ? 3142 : 0), n, d: atras ? -1 : 1, ...(k === "tiburon" && !solo ? { j: sig, e: w.recorre } : {}) }; } local(b);
  audio.efecto({ nube: "nube", bola: "avienta", tiburon: "avienta", mantra: "mantra", silbato: "silbato", impacto: "impacto", oro: "oro", thor: "nubarron" }[k] ?? "", 1); if (k === "impacto") dib.onda(gi(i)); if (k === "oro") brillos(V(w.x, w.y + 1.6, w.z), 14, ["#ffd23c", "#fff0a0"], { up: 5, spread: 3 }); vibra(14); dedo.supo();
}

// ---------- Lo que le pasa a mi waver ----------
const TURBOS = { 1: [T("¡Turbo!", "Turbo!"), "#7fe0ff"], 2: [T("¡Súper turbo!", "Super turbo!"), "#ffb35c"], 3: [T("¡Ultra turbo!", "Ultra turbo!"), "#dba0ff"], 5: [T("¡Turbo!", "Turbo!"), "#ffe98a"], 6: [T("¡Chorro!", "Jet!"), "#ffb35c"], 7: [T("¡Rebufo!", "Slipstream!"), "#c9f2ff"], 8: [T("¡Salida perfecta!", "Perfect start!"), "#ffe98a"], 11: [T("¡Buena salida!", "Good start!"), "#c9f2ff"] }; let tiembla = 0, sinTruco = 0;
function pasaron(g, w) {
  for (const [q, n] of w.pasa) {
    if (q === "turbo") { if (n !== 4 || g.tq !== stage.time.value) audio.efecto("turbo", 1, n); g.tq = stage.time.value; fx.aro(g.root, CHISPA[n] ?? "#ffe98a", 4.2, 0.42); if (TURBOS[n] && !mio?.meta) nota(...TURBOS[n]); vibra(n > 1 ? 28 : 16); } else if (q === "chispa") { audio.efecto("chispa", 1, n); vibra(9); fx.aro(g.root, CHISPA[n], 2.3, 0.34); for (let i = 0; i < 16; i++) C3.chispea(g, CHISPA[n], i % 2 ? 1 : -1, 1.7); } else if (q === "brinca") audio.efecto("brinca");
    else if (q === "truco") { audio.efecto("truco"); vibra(22); if (!mio?.meta) nota(T("¡Truco!", "Trick!"), "#ffe98a"); brillos(g.root.position.clone().add(V(0, 0.9, 0)), 18, ["#ffe98a", "#fff", "#6ad8ff"], { up: 5, spread: 6, size: 0.36 }); } else if (q === "cayo") { if (n === 1 && mio && !mio.bot && !mio.meta && sinTruco++ < 3) nota(T("Toca al brincar: ¡sale turbo!", "Tap as you jump for a turbo!"), "#c9f2ff"); }
    else if (q === "choca") { if (n > 0.28) { audio.efecto("choca"); tiembla = 0.28; vibra(30); } } else if (q === "cae") { audio.efecto("cae"); } else if (q === "saca") { audio.efecto("saca"); nota(T("¡Pierre te rescató!", "Pierre to the rescue!"), "#ffd0da"); } else if (q === "planea") audio.efecto("viento"); else if (q === "salta") audio.efecto("brinca"); else if (q === "ola") audio.efecto("ola"); else if (q === "golpe") { audio.efecto("pega"); tiembla = 0.45; vibra(80); brillos(g.root.position.clone().add(V(0, 1, 0)), 20, ["#ffe04a", "#fff", "#ff9a2e"], { up: 6, spread: 6, size: 0.45 }); } else if (q === "truena") brillos(g.root.position.clone().add(V(0, 1.2, 0)), 20, ["#ffd23c", "#ff7f56"], { up: 6, spread: 8, size: 0.5 });
  } w.pasa.length = 0;
}

// ---------- Todos ----------
/** Quien ya llegó sigue dando la vuelta, aquí nada más. */
function paseo(g, i, v, p, dt) { const P = pista(); if (!g.w || g.wP !== P) { g.w = i === yo() && mio ? mio.w : retoma(P, p, R.tope(v) * 0.8); g.w.tope = R.tope(v) * 0.72; g.wP = P; g.ac = 0; g.bot = crearBot(i * 7 + 3, 0.6); g.bot.c.cuida = true; g.an = { ...g.w }; } g.ac = Math.min(0.08, g.ac + dt); while (g.ac >= 1 / 60) { g.ac -= 1 / 60; Object.assign(g.an, { x: g.w.x, y: g.w.y, z: g.w.z, a: g.w.a }); M.avanza(g.w, g.bot.piensa(g.w, P, 1 / 60, 0), P, 1 / 60); } g.w.pasa.length = 0; return deWaver(g.w, g.an, g.ac * 60, g.mia); }
function todos(v, t, dt) {
  const P = pista(), i = yo(), corte = v.phase !== "play", d2 = (q) => (vistas ? Math.min(...vistas.map((w) => Math.hypot(q.x - w.p.x, q.z - w.p.z))) : Math.hypot(q.x - camera.position.x, q.z - camera.position.z));
  v.players.forEach((p, k) => { const g = gi(k); if (k === i && mio && !corte) VE[k] = deWaver(mio.w, mio.antes, mio.acum / M.DT, g.mia); else if (corte || (p.fin !== null && t - v.sale - p.fin > 150)) VE[k] = paseo(g, k, v, p, paused() ? 0 : dt); else { if (g.w) { g.w = null; g.sig = {}; } VE[k] = siguelo(g.sig, p, P, t < v.sale ? p.t : t, dt); } }); VE.length = v.players.length;
  orden = corte ? R.carrera(v) : R.carrera(v, (k) => VE[k].rec);
  v.players.forEach((p, k) => { const g = gi(k), q = VE[k], lejos = d2(q); if ((lejos > 190 || (!vistas && lejos < (corte ? 6.5 : 3.1) && k !== ojo && Math.abs(q.y - camera.position.y) < 5)) && k !== i) return C3.esconde(g); C3.dibuja(g, q, P, paused() ? 0 : dt, stage.time.value, { cerca: lejos < 75, mio: k === i }); g.chan.root.visible = lejos < 120; C3.contorno(g, lejos < 24); if (k === i && mio && !corte) pasaron(g, mio.w); });
}
const fuera = () => guys.forEach((g) => C3.esconde(g));

// ---------- La cámara ----------
// Atrás y arriba, como el original: 90° de alto (muy abierta), 2.8 m arriba y 5.6 m atrás, viendo 10° para abajo. En el turbo se queda un poquito atrás y se abre.
/** Cuánto se recorre la imagen para que el tablero de resultados no tape a quien ganó. */
const corre = { x: 0, y: 0 };
const nueva = () => ({ lista: false, a: 0, y: 0, fov: 80, corre: 0, cayo: 0, lejos: 0, da: 0 }); let camara = nueva(), hueco = null; /* `hueco` = la mitad de la pantalla que se está viendo (null = toda) */
function sigueA(v, dt, gira = 0) {
  const c = camara, e = (r) => 1 - Math.exp(-dt * r), alto = hueco ? hueco.w < hueco.h : innerWidth < innerHeight, t = v.turbo > 0 || v.pierre > 0 || v.mantra > 0; if (!c.lista) { Object.assign(c, { lista: true, a: v.a, y: v.y, corre: 0, cayo: 0, lejos: 0 }); c.fov = alto ? 89 : 68; } c.a = ang(c.a, v.a, e(28)); c.corre += (v.pat * 1.1 - c.corre) * e(9); c.cayo += ((v.cae > 0 ? 1 : 0) - c.cayo) * e(v.cae > 0 ? 7 : 12); if (!(v.cae > 0)) { if (v.planea) c.y += v.vy * dt * 0.9; /* al subir mucho, sin esto la cámara se quedaba abajo de la isla a la que llegas */ c.y += (v.y + (v.saca > 0 ? 1 : 0) - c.y) * e(v.aire ? 5 : 11); }
  c.lejos += ((t ? 0.75 : 0) - c.lejos) * e(t ? 9 : 3); c.fov += ((alto ? 89 : 68) + (t && !calm ? 6 : 0) - c.fov) * e(t ? 7 : 3); c.da += (gira - c.da) * e(1.3); camera.fov = mix(c.fov, alto ? 62 : 46, clamp(Math.abs(c.da) / 2)); tiembla = Math.max(0, tiembla - dt); const q = calm ? 0 : tiembla * 0.5, D = (alto ? 5.7 : 5.9) + c.lejos + Math.abs(c.da) * 0.5, A = (alto ? 2.85 : 2.7) - Math.abs(c.da) * 0.45, b = c.a + c.da, cs = Math.cos(b), sn = Math.sin(b), corre = c.corre * (Math.abs(c.da) > 0.1 ? 0 : 1);
  camera.position.set(v.x - cs * D + (Math.random() - 0.5) * q - sn * corre, c.y + A + (Math.random() - 0.5) * q, v.z - sn * D + (Math.random() - 0.5) * q + cs * corre); if (c.cayo > 0.01) { const m = pista().M(v.i), g = Math.sign(v.lat) || 1; camera.position.x -= m.tz * g * 6 * c.cayo; camera.position.z += m.tx * g * 6 * c.cayo; camera.position.y += 3 * c.cayo; }
  const l = 9 * (1 - c.cayo) * (1 - clamp(Math.abs(c.da) / 1.2)), g = Math.abs(c.da) > 0.1 ? clamp(Math.abs(c.da) / 1.2) : 0; camera.lookAt(v.x + cs * l - sn * corre * (1 - c.cayo), mix((c.y + A - (D + 9) * (alto ? 0.176 : 0.15)) * (1 - c.cayo) + v.y * c.cayo, v.y + 1, g), v.z + sn * l + cs * corre * (1 - c.cayo));
}
/** Volar sobre la pista: `u` de 0 a 1, en tres tomas. */
function vuelo(u) {
  const P = pista(), L = P.def.tomas ?? [[0.965, 9, 8, 75], [0.36, -7, 7, 75], [0.7, 8, 9, 75]], n = Math.min(2, Math.floor(u * 3)), k = u * 3 - n, [f, lat, h, va] = L[n], i = Math.round(f * P.N + k * va), q = P.M(i), m = P.M(i + 34); camera.fov = innerWidth < innerHeight ? 74 : 52; camera.position.set(q.x - q.tz * lat, q.y + h + (1 - k) * 3, q.z + q.tx * lat); camera.lookAt(m.x, m.y + 1.5, m.z); if (una(`v${n}${u < 0.02}`) && n) entra.destello("#fff", 0.35);
}
let ojo = -1;
// ---------- El stream: dos cámaras ----------
// Siempre se ve a quien va en primer lugar y, en la otra mitad, la mejor pelea del momento (motor/director.js); con una sola cámara, va y viene entre los dos. Con una persona escogida a mano, solo esa.
let vistas = null; const suyas = new Map(), cerca = (k, d = 1) => { const n = orden.indexOf(k) - d, o = orden[n]; return o === undefined ? null : { k: o, m: Math.abs(VE[o].rec - VE[k].rec) }; };
/** Usar uno de estos siempre es para verlo. */ const GRANDES = new Set(["thor", "raigo", "silbato", "tiburon", "mantra"]);
const ID = (k) => (k === undefined ? "" : arroba(k));
/** Qué tan interesante está lo que le pasa. */
function interes(v, k) { const q = VE[k], a = cerca(k), b = cerca(k, -1), n = orden.indexOf(k), m = Math.min(a?.m ?? 99, b?.m ?? 99); return (m < 3.5 ? 5 : m < 7 ? 3.5 : m < 14 ? 1.5 : 0) + (q.cae > 0 || q.golpe > 0 ? 3 : 0) + (q.pierre || q.mantra ? 3 : 0) + (q.turbo > 0 ? 0.5 : 0) + (usos.has(k) && GRANDES.has(usos.get(k).o) && real() - usos.get(k).t < 2600 ? 2.5 : 0) + 1.5 * (1 - n / orden.length); }
function queHace(v, k) {
  const p = v.players[k], q = VE[k], a = cerca(k), b = cerca(k, -1), n = orden.indexOf(k) + 1; if (p.fin !== null) return T(`Llegó en ${seg(p.fin)}`, `Finished in ${seg(p.fin)}`); if (q.cae > 0) return T("¡Se cayó!", "Fell off!"); if (q.golpe > 0) return T("¡Le pegaron!", "Got hit!"); if (q.pierre) return T("¡Va en Pierre!", "Riding Pierre!"); if (q.mantra) return T("¡Con Mantra, nada le hace daño!", "Mantra: untouchable!");
  if (a && a.m < 8) return T(`Le pelea el ${n - 1}.º a ${ID(a.k)}`, `Fighting ${ID(a.k)} for ${n - 1}${ORD(n - 1)}`); if (b && b.m < 8) return T(`${ID(b.k)} le viene pegando`, `${ID(b.k)} is right behind`);
  return n === 1 ? (b ? T(`Le saca ${Math.round(b.m)} m a ${ID(b.k)}`, `${Math.round(b.m)} m ahead of ${ID(b.k)}`) : "") : T(`A ${Math.round(a.m)} m de ${ID(a.k)}`, `${Math.round(a.m)} m behind ${ID(a.k)}`);
}
const letra = new Map(); /** Lo que dice cada letrero se queda un momento, para alcanzar a leerlo. */
const fijo = (k, s) => { const o = letra.get(k), ms = performance.now(); if (!o || (o.s !== s && ms - o.t > 1100)) letra.set(k, { s, t: ms }); return letra.get(k).s; };
let cuento = { a: "", b: "", hasta: 0 }; /** Lo que acaba de pasar, arriba. */ const relata = (a, b = "") => { cuento = { a, b, hasta: performance.now() + 2600 }; };
function doble(v, t, dt, l) {
  const una = lente.cuantas(room.camaras) === 1, falta = v.vueltas * pista().largo - VE[l[0]].rec; document.body.classList.toggle("una", una); const W = innerWidth, H = innerHeight, b = $("tabla").hidden ? null : $("tabla").getBoundingClientRect(), cajas = dos.parte({ x: 0, y: 0, w: W, h: (b && b.height ? b.top : H) - (b?.height ? 6 : 0) }, 4, una), va = dos.escoge(l.map((k) => ({ i: k, lider: k === l[0], final: falta < 130, vale: interes(v, k) })), una ? 1 : 2), antes = vistas; vistas = [];
  for (const k of [0, 1]) { const i = va[k]; if (i < 0) continue; if (!suyas.has(i) || !antes?.some((w) => w.i === i)) suyas.set(i, nueva()); camara = suyas.get(i); hueco = cajas[k]; sigueA(VE[i], dt, v.players[i].fin !== null ? 2.2 : 0); vistas.push({ i, box: cajas[k], p: camera.position.clone(), q: camera.quaternion.clone(), f: camera.fov }); } hueco = null; ojo = va[0] >= 0 ? va[0] : va[1];
  dos.rotula(vistas.map((w) => ({ color: gi(w.i).color, lugar: `${orden.indexOf(w.i) + 1}${ORD(orden.indexOf(w.i) + 1)}`, nombre: arroba(w.i), dice: fijo(`${w.i}·${orden.indexOf(w.i)}`, queHace(v, w.i)) })));
}
/** Deja la cámara en una de las dos mitades. Quien queda pegado a esa cámara no se dibuja ahí: taparía todo. */
const pega = (w) => { camera.position.copy(w.p); camera.quaternion.copy(w.q); camera.fov = w.f; camera.aspect = w.box.w / w.box.h; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); };
const sola = () => { if (!vistas) return; vistas = null; document.body.classList.remove("una"); dos.rotula(null); dos.olvida(); camara = nueva(); ojo = -1; };
function camaras(v, t, dt) {
  const i = yo(); if (v.phase !== "play" || i >= 0) sola(); if (v.phase === "play" && camera.view?.enabled) { camera.clearViewOffset(); corre.x = corre.y = 0; }
  if (v.phase === "play") {
    const falta = v.sale - t; if (!ensayo && falta > R.SEMAFORO) return vuelo(1 - (falta - R.SEMAFORO) / R.VUELO);
    if (falta > 0 && !ensayo && i >= 0) { const k = suave(1 - falta / 1900), q = VE[i]; if (k < 1 && falta > 1500) { const c = camara; c.lista = true; c.a = q.a; c.y = q.y; c.fov = innerWidth < innerHeight ? 89 : 68; sigueA(q, dt, 0); const p = camera.position.clone(), r = camera.quaternion.clone(), f = camera.fov, u = (R.SEMAFORO - falta) / (R.SEMAFORO - 1500), a = q.a + PI * 0.86 - u * 1.4; camera.fov = mix(52, f, suave((u - 0.7) / 0.3)); const w = V(q.x + Math.cos(a) * 5.2, q.y + 1.5 + u * 1.2, q.z + Math.sin(a) * 5.2); camera.position.copy(w); camera.lookAt(q.x, q.y + 1, q.z); const z = suave((u - 0.68) / 0.32); camera.position.lerp(p, z); camera.quaternion.slerp(r, z); return; } return sigueA(q, dt); }
    if (i >= 0) { const p = v.players[i], f = mio?.meta ?? (p.fin !== null ? v.sale + p.fin : null); return sigueA(VE[i], dt, f ? Math.min(2.5, Math.max(0, (t - f - 500) / 600)) : 0); }
  }
  // Quien mira: atrás de quien va ganando (o de quien escoja el dueño)
  if (v.phase === "corte" || v.phase === "fin") { const w = v.phase === "fin" ? ganador(v) : orden[0]; if (w !== ojo) { ojo = w; camara.lista = false; camara.da = 2.4; } sigueA(VE[w], dt, 2.4 + Math.sin(stage.time.value * 0.3) * 0.4); const r = $("corte").hidden ? null : $("corte").getBoundingClientRect(), W = innerWidth, H = innerHeight; corre.x += ((r && W >= H ? (W - r.left) / 2 : 0) - corre.x) * Math.min(1, dt * 7); corre.y += ((r && W < H ? (H - r.top) * 0.42 : 0) - corre.y) * Math.min(1, dt * 7); return camera.setViewOffset(W, H, corre.x, corre.y, W, H); }
  // En la salida, desde atrás de quien salió al último: se ve a todos. Ya corriendo, las dos cámaras.
  const mano = lente.lugar(room.seats), l0 = orden.filter((k) => !v.players[k].compu && (v.players[k].fin === null || t - v.sale - v.players[k].fin < 2600)); if (mano < 0 && t < v.sale + 2200) { const k = [...orden].reverse().find((q) => !v.players[q].compu) ?? orden.at(-1); if (k !== ojo) { ojo = k; camara.lista = false; camara.da = 0; } return sigueA(VE[k], dt); }
  if (mano < 0 && l0.length > 1) return doble(v, t, dt, l0); sola();
  const gente = orden.filter((k) => !v.players[k].compu), corren = gente.filter((k) => v.players[k].fin === null), l = (corren.length ? corren : gente).map((k, n) => ({ i: k, puntos: -n })), va = lente.elige(l, room.seats, (k) => k < room.seats.length); if (va !== ojo && va >= 0) { ojo = va; camara.lista = false; camara.da = 0; } const q = VE[ojo] ?? VE[orden[0]]; sigueA(q, dt, v.players[ojo]?.fin !== null ? 2.2 : 0);
}

// ---------- Lo que se lee ----------
const trazado = document.createElement("canvas"); let escala = null;
function trazo() { const P = pista(), x = Object.assign(trazado, { width: 256, height: 256 }).getContext("2d"); let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const q of P.m) { a = Math.min(a, q.x); b = Math.max(b, q.x); c = Math.min(c, q.z); d = Math.max(d, q.z); } const k = 216 / Math.max(b - a, d - c); escala = (X, Z) => [128 + (X - (a + b) / 2) * k, 128 + (Z - (c + d) / 2) * k]; x.lineJoin = x.lineCap = "round"; const camino = (m, cierra) => { x.beginPath(); m.forEach((q, i) => { if (i % 3 === 0) x.lineTo(...escala(q.x, q.z)); }); if (cierra) x.closePath(); }; for (const [w, s] of [[19, "#12203a"], [12, "#ffffff"]]) { x.lineWidth = w; x.strokeStyle = s; camino(P.m, true); x.stroke(); x.lineWidth = w * 0.62; for (const C of P.ramales) { camino(C.m); x.stroke(); } } const q = P.M(0), [X, Z] = escala(q.x, q.z); x.save(); x.translate(X, Z); x.rotate(q.a); x.fillStyle = "#12203a"; x.fillRect(-3, -9, 6, 18); x.restore(); }
function mapa(v) { const x = $("mapa").getContext("2d"), i = yo() >= 0 ? yo() : ojo; x.clearRect(0, 0, 256, 256); x.drawImage(trazado, 0, 0); for (const k of [...orden].reverse().filter((q) => q !== i).concat(i >= 0 ? [i] : [])) { const q = VE[k]; if (!q) continue; const [X, Z] = escala(q.x, q.z), r = i < 0 || yo() < 0 ? 14 : k === i ? 15 : 10; x.beginPath(); x.arc(X, Z, r + 3.5, 0, 7); x.fillStyle = k === i || vistas?.some((w) => w.i === k) ? "#ffffff" : "#12203a"; x.fill(); x.beginPath(); x.arc(X, Z, r, 0, 7); x.fillStyle = gi(k).color; x.fill(); if (yo() < 0) { x.fillStyle = "#fff"; x.font = "400 21px 'Lilita One',sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(orden.indexOf(k) + 1), X, Z + 1); } else if (k === i) { x.save(); x.translate(X, Z); x.rotate(q.a); x.fillStyle = "#fff"; x.beginPath(); x.moveTo(10, 0); x.lineTo(-6, -7); x.lineTo(-3, 0); x.lineTo(-6, 7); x.fill(); x.restore(); } } void v; }
let tHud = 0, giroR = 0, giraban = 0;
/** Lo que trae alguien, hueco por hueco: girando la ruleta, ya listo, o en frenesí. */
function pintaHuecos(H, p, t, loco) {
  [...H.children].forEach((b, u) => { const o = loco ? { k: p.fk, n: 1 } : p.obj[u], gira = !loco && o && t < o.r, k = gira ? OBJETOS[Math.floor(t / 90 + u * 3) % OBJETOS.length] : o?.k ?? "", x = `${k}${o?.n > 1 && !gira ? o.n : ""}`; if (b.dataset.v !== x) { if (x && H.children[u + 1]?.dataset.v === x && !p.obj[u + 1]) otraVez(b, "corre"); b.dataset.v = x; b.innerHTML = k ? DIBUJO[k] + (o?.n > 1 && !gira ? `<i>${o.n}</i>` : "") : ""; } b.classList.toggle("hay", Boolean(o) && !gira); b.classList.toggle("rueda", Boolean(gira)); });
}
const pongo = (H, n) => { while (H.children.length < n) H.append(el("span", { className: "hueco" })); while (H.children.length > n) H.lastChild.remove(); };
/** El stream (dueño 2027-01-01: «no me muestras los items que tiene cada uno ni qué le salió»): arriba del letrero de cada cámara, lo que trae esa persona en grande y, con letras, qué le salió o qué usó. */
const lleva = []; const usos = new Map(); /** lugar → lo último que usó. */
function llevan(v, t, on) {
  const b = $("tabla").hidden ? null : $("tabla").getBoundingClientRect(), l = !on || !v.objetos ? [] : vistas ? vistas.map((w, n) => ({ i: w.i, x: w.box.x, y: w.box.y + w.box.h - (dos.altos[n] ?? 0) - 14 })) : ojo >= 0 ? [{ i: ojo, x: 0, y: (b && b.top > innerHeight / 2 ? b.top : innerHeight) - 8 }] : [];
  for (let n = 0; n < 2; n++) {
    const q = l[n], p = q && v.players[q.i], ve = Boolean(p && p.fin === null); let e = lleva[n]; if (!e) { if (!ve) continue; e = lleva[n] = el("div", { className: "lleva" }, el("div"), el("b")); document.body.append(e); } if (e.hidden === ve) e.hidden = !ve; if (!ve) continue;
    const loco = R.frenetico(p, t); pongo(e.firstChild, v.traes); e.firstChild.classList.toggle("loco", loco); pintaHuecos(e.firstChild, p, t, loco); e.style.transform = `translate(${q.x + 8}px,${q.y}px) translateY(-100%)`;
    const u = usos.get(q.i), sale = p.obj.findLast((o) => t >= o.r && t < o.r + 2400), usa = u && t - u.t < 1800 && (!sale || u.t > sale.r) ? u : null, s = loco ? T(`¡Frenesí de ${NOMBRES[p.fk][0]}!`, `${NOMBRES[p.fk][1]} frenzy!`) : usa ? T(`¡Usó ${NOMBRES[usa.o][0]}!`, `Used ${NOMBRES[usa.o][1]}!`) : sale ? T(`Le salió: ${NOMBRES[sale.k][0]}`, `Got: ${NOMBRES[sale.k][1]}`) : "", m = e.lastChild; if (m.textContent !== s) { m.textContent = s; if (s) otraVez(m); } m.classList.toggle("uso", Boolean(usa) && !loco);
  }
}
function hud(v, t, dt) {
  const i = yo(), p = v.players[i], corre = v.phase === "play", listo = corre && (ensayo || t > v.sale - R.SEMAFORO) && !ended; $("hud").hidden = !listo; $("mapa").hidden = !listo || Boolean(ensayo); $("tabla").hidden = !(listo && i < 0); if (!listo) return; const sigo = i >= 0 ? i : ojo, n = orden.indexOf(sigo) + 1, q = VE[sigo];
  const L = clamp((v.players[sigo]?.vu.length ?? 0) + 1, 1, v.vueltas); pinta("vuelta", T(`Vuelta ${i >= 0 && mio && !ensayo ? clamp(mio.vuelta + 1, 1, v.vueltas) : L}/${v.vueltas}`, `Lap ${L}/${v.vueltas}`)); if ((tHud -= dt) <= 0) { tHud = 0.05; mapa(v); } if (i < 0) { document.body.classList.toggle("dos", Boolean(vistas)); const ya = performance.now() < cuento.hasta; if (!(v.wait > t && v.wait !== v.sale)) say(ya ? cuento.a : "", ya ? cuento.b : ""); return tabla(v); }
  if (n !== antesLugar && t > v.sale + 1500 && !ensayo) { if (antesLugar) { audio.efecto(n < antesLugar ? "sube" : "baja", 0.7); otraVez($("lugar"), "cambia"); } antesLugar = n; } else if (t < v.sale + 1500) antesLugar = n; pinta("lugar", `${n}<small>${ORD(n)}</small>`); pinta("monedas", String(p.oro));
  const H = $("huecos"); while (H.children.length < v.traes) { const u = H.children.length, b = el("button", { className: "hueco", type: "button", tabIndex: -1 }); b.setAttribute("aria-label", T("Objeto", "Item")); dedo.boton(b, u); H.append(b); } H.hidden = !v.objetos || p.fin !== null; $("datos").hidden = p.fin !== null; const loco = R.frenetico(p, t) , rueda = loco ? 0 : p.obj.filter((o) => t < o.r).length; H.classList.toggle("loco", loco); if (rueda && (giroR += dt) > 0.13) { giroR = 0; audio.efecto("tic", 0.7, Math.floor(Math.random() * 3)); } if (giraban > rueda && p.obj.length) audio.efecto("listo"); giraban = rueda;
  pintaHuecos(H, p, t, loco);
  // «¡Toca!»: ahorita el toque hace el truco
  const w = mio?.w, pide = Boolean(w && !mio.bot && !mio.meta && corre && t >= v.sale && !paused() && M.puedeTruco(w, pista(), R.hora(v, t))); if ($("brinca").hidden === pide) $("brinca").hidden = !pide;
  // Lo que viene por atrás
  let pe = null, pd = 99; const aqui = p.fin === null && !mio?.meta && M.entero(mio?.w ?? q); if (cosas && aqui) for (const b of cosas.vivas.values()) { if (b.acabo || b.id < 0) continue; if (b.k === "thor" && b.j === i) { pe = "thor"; pd = 0; } const d = q.rec - b.rec; if (b.k === "tiburon" && b.j === i && d > 0 && d < 46 && d < pd) { pe = "tiburon"; pd = d; } if (b.k === "bola" && b.i !== i) { const dx = b.x - q.x, dz = b.z - q.z, at = -(dx * Math.cos(q.a) + dz * Math.sin(q.a)), la = Math.abs(dz * Math.cos(q.a) - dx * Math.sin(q.a)); if (at > 1 && at < 26 && la < 3.4 && Math.cos(b.a - q.a) > 0.3 && at < pd) { pe = "bola"; pd = at; } } }
  if (!pe && aqui) VE.forEach((o, k) => { const d = q.rec - o.rec; if (k !== i && (o.mantra || o.pierre) && d > 0 && d < 22 && d < pd) { pe = o.pierre ? "silbato" : "mantra"; pd = d; } }); if (pe !== peligro) { peligro = pe; $("peligro").hidden = !pe; if (pe) { $("peligro").firstChild.innerHTML = DIBUJO[pe]; audio.efecto("sirena"); } } if (pe) pinta2(pd > 1 ? `${Math.round(pd)} m` : T("¡Arriba!", "Above!"));
  const c = v.cierra && p.fin === null ? Math.ceil((v.cierra - t) / 1000) : 99; if (!ensayo) say(c <= 10 && c >= 0 ? String(c) : "", c <= 10 && c >= 0 ? T("Se acaba la carrera", "Race is ending") : "");
  if (p.fin !== null) say(T(`Llegaste en ${n}.º`, `You finished ${n}${ORD(n)}`), seg(p.fin));
}
const pinta2 = (s) => { const b = $("peligro").lastChild; if (b.textContent !== s) b.textContent = s; };
/** La tabla de quien solo mira: quién va en qué lugar y todo lo que trae (también mientras gira la ruleta). */
function tabla(v) { const t = now(); armaTabla(v); [...$("tabla").children].forEach((f, n) => { const p = v.players[orden[n]], H = f.lastChild, loco = R.frenetico(p, t); pongo(H, loco ? 1 : p.obj.length); H.classList.toggle("loco", loco); pintaHuecos(H, p, t, loco); [...H.children].forEach((b, u) => b.classList.toggle("nuevo", !loco && t >= p.obj[u]?.r && t < p.obj[u].r + 1600)); }); }
function armaTabla(v) { const key = orden.map((k) => `${k}${v.players[k].fin !== null}`).join() + ojo + (vistas?.map((w) => w.i) ?? ""); if (armaTabla.k === key) return; armaTabla.k = key; $("tabla").replaceChildren(...orden.map((k, n) => { const p = v.players[k], f = el("div", { className: `va${k === ojo || vistas?.some((w) => w.i === k) ? " sigo" : ""}${p.compu ? " compu" : ""}` }, el("em", { textContent: n + 1 }), nombre(nombres[k].name), el("span", { className: "trae" })); f.style.setProperty("--c", gi(k).color); return f; })); }
const p3 = V(); const enPantalla = (x, y, z) => { p3.set(x, y, z).project(camera); return p3.z < 1 ? [((p3.x + 1) / 2) * innerWidth, ((1 - p3.y) / 2) * innerHeight] : null; };
function etiquetas(v, on) {
  if (!vistas) { for (const e of tags2) e.hidden = true; return nombra(tags, on, { x: 0, y: 0, w: innerWidth, h: innerHeight }, -1); } vistas.forEach((w, n) => { pega(w); nombra(n ? tags2 : tags, on, w.box, w.i); }); if (vistas.length < 2) for (const e of tags2) e.hidden = true; void v;
}
/** Los nombres en ese pedazo de la pantalla. `suyo` = a quién sigue esa cámara (−1 = una sola cámara). */
function nombra(tags, on, b, suyo) {
  const ya = [], i = yo(); tags.map((e, k) => [e, k, VE[k] ? Math.hypot(VE[k].x - camera.position.x, VE[k].z - camera.position.z) : 999]).sort((a, b) => (b[1] === suyo) - (a[1] === suyo) || a[2] - b[2]).forEach(([e, k]) => {
    const q = on && !ensayo ? VE[k] : null; let at = null; if (q && k !== i && q.cae <= 0) { const d = Math.hypot(q.x - camera.position.x, q.y - camera.position.y, q.z - camera.position.z); if (d < (i < 0 ? 70 : 48) && !(suyo >= 0 && k !== suyo && d < 3.1)) { p3.set(q.x, q.y + (q.chico > 0 ? 1.4 : q.pierre > 0 ? 3.4 : 2.45), q.z).project(camera); if (p3.z < 1) at = [b.x + ((p3.x + 1) / 2) * b.w, b.y + ((1 - p3.y) / 2) * b.h]; if (at && (at[0] < b.x + (suyo < 0 ? -40 : 30) || at[0] > b.x + b.w - (suyo < 0 ? -40 : 30) || (suyo >= 0 && (at[1] < b.y + 20 || at[1] > b.y + b.h)))) at = null; if (at && ya.some((q) => Math.abs(q[0] - at[0]) < 46 && Math.abs(q[1] - at[1]) < 17)) at = null; if (at) { ya.push(at); e.style.setProperty("--at", `translate(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px) translate(-50%,-100%) scale(${clamp(15 / d, 0.62, 1).toFixed(3)})`); } } } e.hidden = !at;
  });
}
function resultados(v) {
  const copa = v.pistas.length > 1, l = R.carrera(v), F = $("filas"); $("corte").firstElementChild.textContent = copa ? T(`Carrera ${v.carrera + 1} de ${v.pistas.length}`, `Race ${v.carrera + 1} of ${v.pistas.length}`) : T("Así llegaron", "Results");
  F.replaceChildren(...l.map((k, n) => { const p = v.players[k], f = renglon(k, n + 1, [p.fin !== null ? seg(p.fin) : T("No llegó", "DNF"), copa ? `+${p.gano} · ${p.score}` : ""]); f.style.animationDelay = `${(l.length - n) * 90}ms`; return f; })); l.forEach((_, n) => setTimeout(() => audio.efecto("fila", 1, n), 120 + n * 90));
}
function renglon(k, lugar, [a, b], extra = "") { const s = nombres[k], r = el("div", { className: `row${k === yo() ? " me" : ""}${s.compu ? " compu" : ""}` }, el("em", { textContent: lugar }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, !s.compu), el("small", {}, ...(a ? [el("i", { textContent: a })] : []), b + extra)); r.style.setProperty("--c", guys[k]?.color ?? "#45597a"); return r; }
function final() {
  const rank = room.places ?? R.places(room.view); if (!rank?.length) return; const v = room.view, b = room.stakes?.berries ?? [], won = rank[0], own = rank.find((p) => p.seat === me()), copa = v.pistas.length > 1, win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const mejorV = Math.min(...rank.flatMap((p) => v.players[p.seat].mejor.map((m) => m.v ?? Infinity))), de = rank.find((p) => v.players[p.seat].mejor.some((m) => m.v === mejorV));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(de && mejorV < Infinity ? [el("p", { textContent: T(`Vuelta más rápida: ${seg(mejorV)} · ${arroba(de.seat)}`, `Fastest lap: ${seg(mejorV)} · ${arroba(de.seat)}`) })] : []), el("div", { id: "lista" }, ...rank.map((p) => { const q = v.players[p.seat], f = q.mejor.at(-1)?.t; return renglon(p.seat, p.place, [copa ? T(`${p.score} puntos`, `${p.score} points`) : f ? seg(f) : "", b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""]); })), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Correr otra vez", "Race again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["hud", "mapa", "tabla", "corte", "peligro", "recto", "pista", "teclas", "salida", "brinca", "ajusta"]) $(id).hidden = true; say(""); dedo.apaga(); $("panel").hidden = false; dib.limpia(); fuera(); entra.destello("#fff3c4", 0.7); podio.pon(rank.map((p) => ({ g: guys[p.seat], tag: tags[p.seat], mio: p.seat === me() }))); audio.ponte("calma"); audio.volumen(0.14); audio.efecto("gana"); audio.sigue(0, false, false, false);
  if (OBS) setTimeout(() => tell("done"), 11000); if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- La entrada ----------
const entra = crearEntrada(), E = { gan: R.TOMAS.lugar, muestra: R.TOMAS.lugar + R.TOMAS.gan }; let musica = "", guion = ""; const dice = (a, b = "") => { const k = `${a}|${b}`; if (k === guion) return; guion = k; $("guion").replaceChildren(...(a ? [el("span", {}, el("b", { textContent: a }), b)] : [])); };
function entrada(v, t, dt) {
  const u = entra.va(v, t, R.INTRO); if (u === null) { dice(""); podio.gan(false); return false; } const L = v.pistas.length > 1 ? T("La copa de Skypiea", "The Skypiea Cup") : T(...LUGARES[PISTAS[v.pistas[0]].id]);
  entra.pinta(u, { cine: R.INTRO - 300, titulo: { de: 500, a: E.gan - 250, chico: L, grande: T("Carrera de wavers", "Waver Race") }, fichas: [{ de: E.gan + 500, a: E.muestra - 200, chico: T("El caballero del cielo los cuida", "The Sky Knight watches over you"), grande: "Gan Fall" }] });
  if (u < E.gan) { fuera(); podio.gan(false); vuelo(u / E.gan); return true; }
  if (u < E.muestra) { const k = (u - E.gan) / R.TOMAS.gan; if (entra.pasa("gan", u, E.gan)) { entra.destello(); audio.efecto("silbato"); } formados(v, dt); podio.gan(true, k, pista(), dt, stage.time.value); return true; }
  podio.gan(false); if (entra.pasa("muestra", u, E.muestra)) { entra.destello(); } muestra ??= crearMuestra(pista(), R.tope(v), v.objetos > 0); const q = muestra.en((u - E.muestra) / 1000), n = Math.min(guys.length, q.vistas.length); guys.forEach((g, k) => { if (k >= n) return C3.esconde(g); C3.dibuja(g, q.vistas[k], pista(), dt, stage.time.value, { mio: k === 0 }); if (q.nuevo) for (const [k2, j] of q.pasa) if (k === 0 && k2 !== "golpe") pasaron(g, { pasa: [[k2, j]] }); });
  cosas = null; const falso = { vivas: q.cosas.vivas }; const b = dib.mueve(falso, (j) => q.vistas[j], q.t, stage.time.value, dt); $("blanco").style.opacity = b * 0.6; if (q.le) { oye("pega", q.vistas[1]); nota(T("¡Le diste!", "Got 'em!"), "#b9ffb0"); } if (q.lanza) audio.efecto("avienta"); camara.lista ||= false; sigueA(q.vistas[0], dt, q.mira); dice(...(q.texto === "derrapa" ? [T("Desliza y quédate", "Slide and hold"), T("das vuelta derrapando", "to drift around")] : q.texto === "turbo" ? [T("Suelta", "Let go"), T("¡sale el turbo!", "for a turbo!")] : q.texto === "usa" ? [T("Toca la pantalla", "Tap the screen"), T("usas tu objeto", "to use your item")] : [""])); return true;
}
/** Todos en la salida, esperando. */
function formados(v, dt) { const P = pista(); VE.length = 0; v.players.forEach((p, k) => { const g = gi(k); VE[k] = siguelo(g.sig, p, P, p.t, dt); C3.dibuja(g, VE[k], P, dt, stage.time.value, {}); }); }

// ---------- Cada cuadro ----------
let ultimo = 0, cuadros = 0, desde = 0, cuentaA = 9;
function cuadro(ms) {
  requestAnimationFrame(cuadro); const real2 = (ms - ultimo) / 1000, dt = Math.min(0.05, real2); ultimo = ms; if (!crew || !room || !mundo || !C3 || document.hidden) return; lentos = clamp(lentos + (real2 > 0.024 ? 1 : -0.5), 0, 90); if (lentos >= 90 && (dpr > 1 || lejania > 0.6)) { if (dpr > 1.25 || lejania <= 0.6) dpr = Math.max(1, dpr - 0.25); else lejania -= 0.13; lentos = 0; } mide(); { const p = S?.players[yo()]; dedo.controla(dt, Boolean(mio && !mio.meta && S?.phase === "play" && !ended && now() > S.sale + 800), Boolean(p && R.listos(p, now()).length)); }
  cuadros++; if (ms - desde > 1000) { if (HASH.has("fps")) $("fps").textContent = `${Math.round((cuadros * 1000) / (ms - desde))} cuadros · ${renderer.info.render.calls} dibujos · ${Math.round(renderer.info.render.triangles / 1000)} mil triángulos · ×${dpr}`; cuadros = 0; desde = ms; }
  const t = now(), v = S; let blanco = 0, motor = null; stage.time.value += 0;
  if (ended) podio.mueve(dt, stage.time.value, tags, enPodio);
  else if (!v) { fuera(); vuelo((ms / 15000) % 1); } // OBS, mientras llegan
  else if (entrada(v, t, dt)) { /* la entrada pone todo */ }
  else {
    if (v.phase === "play") { cosas ??= crearCosas(pista(), R.tope(v)); cosas.cuadra(v.cosas); if (!paused()) cosas.mueve(t, (j) => VE[j]); for (const b of cosas.vivas.values()) if (b.k === "thor") b.donde = VE[b.j]; if (ensayo) avanzaEnsayo(t); miWaver(v, t, dt); }
    else if (v.phase === "corte" && v.carrera + 1 < v.pistas.length && t > v.at + 3600 && una(`m${v.carrera}`)) { proxima = v.pistas[v.carrera + 1]; ponMundo(proxima, v.espejo); stage.calienta(crew, []); }
    if (v.phase !== "play" && proxima !== null) { fuera(); vuelo(((t - v.at - 3600) / (R.CORTE - 3600)) * 0.66); } else { proxima = null; if (v.phase === "play" && v.sale - t > R.SEMAFORO && !ensayo) { formados(v, dt); } else todos(v, t, dt); camaras(v, t, dt); }
    if (v.phase === "play") { blanco = dib.mueve(cosas, (j) => VE[j], t, stage.time.value, dt); salida(v, t); motor = VE[yo() >= 0 ? yo() : ojo]; }
    const P = pista(), e = mundo.estado; for (let b = 0; b < P.cajas.length; b++) { const on = !v.objetos ? 0 : t >= (v.cajas[b] ?? 0) ? 1 : 0; e.cajas[b] = on ? Math.min(1, e.cajas[b] + dt * 5) : 0; } for (let b = 0; b < P.oros.length; b++) e.oros[b] = t >= (v.oros[b] ?? 0) ? Math.min(1, e.oros[b] + dt * 5) : 0;
    hud(v, t, dt); const tono = v.phase !== "play" || t < v.sale || ensayo ? "calma" : mio?.meta ? "calma" : (yo() >= 0 ? mio?.vuelta ?? 0 : Math.max(0, ...v.players.map((p) => p.vu.length))) >= v.vueltas - 1 && v.vueltas > 1 ? "ultima" : "carrera"; if (tono !== musica) { musica = tono; audio.ponte(tono, PISTAS[v.pistas[v.carrera] ?? 0].id); if (tono === "ultima" && yo() < 0 && vivo) ultima(); }
  }
  if (yo() < 0) llevan(v, t, Boolean(v && v.phase === "play" && !ended && t > v.sale - 400)); etiquetas(v, v && v.phase === "play" && !ended && v.sale - t < R.SEMAFORO); if (ended) podio.nombres(tags, enPodio, enPantalla);
  const q = motor, tr = q && (q.turbo > 0 || q.mantra > 0 || q.pierre > 0); $("corre").style.opacity = tr && !calm ? 0.8 : 0; $("blanco").style.opacity = Math.min(0.85, blanco * 0.8); audio.sigue(q ? q.v / R.tope(v) : 0, q?.der && !q.aire, q?.aire, Boolean(q) && !paused() && !ended && t > v.sale - 300);
  const pone = (i) => { mundo.escena.cielo.position.copy(camera.position); mundo.mueve(stage.time.value, v?.phase === "play" ? R.hora(v, t) : stage.time.value, camera.position, VE[i]?.i ?? 0, lejania); }; if (vistas && !(v?.phase === "play" && !ended)) sola();
  if (vistas) { fx.mueve(dt); dos.pinta(stage, dt, vistas.map((w) => ({ box: w.box, pon() { pega(w); pone(w.i); fx.mueve(0); guys.forEach((g, k) => { const q = VE[k]; if (g.tapo) { g.tapo = false; g.root.visible = g.sombra.visible = true; } if (q && k !== w.i && g.root.visible && Math.hypot(q.x - w.p.x, q.z - w.p.z) < 3.1 && Math.abs(q.y - w.p.y) < 5) { g.tapo = true; g.root.visible = g.sombra.visible = false; } }); } }))); for (const g of guys) g.tapo = false; }
  else { camera.updateProjectionMatrix(); camera.updateMatrixWorld(); pone(yo() >= 0 ? yo() : Math.max(0, ojo)); fx.mueve(dt); stage.pintar(dt); } vivo = true;
}
let proxima = null;
/** La salida: las luces, el 3, 2, 1 y el reloj que se llena. Lo verde = ahí hay que tocar; lo dorado = justo en el «¡Ya!». `f` = milisegundos que faltan. */
const RELOJ = 3000, vaReloj = (f) => clamp((RELOJ - f) / (RELOJ + M.SALIDA.tras * 1000));
{ const q = M.SALIDA, r = $("reloj").style, g = (s) => `${(vaReloj(-s * 1000) * 360).toFixed(1)}deg`; r.setProperty("--v0", g(-q.antes)); r.setProperty("--p0", g(-q.perfecta)); r.setProperty("--p1", g(q.perfecta)); }
function salida(v, t) {
  const f = v.sale - t, on = f < 3100 && f > -750 && !ensayo; if ($("salida").hidden === on) { $("salida").hidden = !on; $("salida").className = ""; $("reloj").className = ""; cuentaA = 9; $("consejo").hidden = !mio || Boolean(mio.bot); }
  if (on) {
    $("reloj").style.setProperty("--va", vaReloj(f).toFixed(4)); const n = f <= 0 ? 0 : Math.min(3, Math.ceil(f / 1000));
    if (n !== cuentaA) { cuentaA = n; $("cuenta").textContent = n || T("¡Ya!", "Go!"); otraVez($("cuenta")); if (n > 0) { audio.efecto("pip"); [...$("luces").children].forEach((e, i) => e.classList.toggle("on", i < 4 - n)); } else { $("salida").className = "ya"; audio.efecto("ya"); } }
  }
  if (v.wait > t && v.wait !== v.sale) say(String(Math.ceil((v.wait - t) / 1000)), T("¡Seguimos!", "Back to it!"));
}
function avanzaEnsayo(t) { let w; while (ensayo && (w = R.wakeAt(ensayo)) !== null && w <= t) { R.advance(ensayo, Math.round(t)); if (ensayo.phase !== "play") return practica(); S.cosas = copia(ensayo.cosas); } }

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media carrera. */
async function calienta() { for (const o of [...C3.calienta, ...dib.calienta()]) o.visible = true; podio.ve(true); mide(); vuelo(0.1); camera.updateProjectionMatrix(); await stage.calienta(crew, [...guys.map((g) => g.chan), ...podio.gente]); for (const o of [...C3.calienta, ...dib.calienta()]) o.visible = false; podio.ve(false); }

/** En este aparato, sin internet: las mismas reglas y los demás corren solos. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const reloj = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, fila = [[], []], /* en orden, como llega por internet */ luego = (f, k = 0) => { if (!lag) return f(); fila[k].push(f); setTimeout(() => fila[k].shift()(), lag / 2 + Math.random() * lag * 0.3); }, names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(",").slice(0, R.MAX), num = (k, d) => (HASH.has(k) ? Number(HASH.get(k)) : d), seed = num("seed", (Math.random() * 2 ** 32) >>> 0);
  const op = { level, pista: num("pista", 0), vueltas: num("vueltas", 2), objetos: num("objetos", 1), traes: num("traes", 3), espejo: HASH.get("espejo") === "1", llena: HASH.get("llena") !== "0", ayuda: HASH.get("ayuda") !== "0", frenesi: HASH.get("frenesi") !== "0" }, m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, previo: R.previo(op, seed), stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  real = () => m.pausedAt ?? reloj(); if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, seed, Math.round(reloj()) + 300 - (HASH.has("ya") ? R.INTRO : 0), op), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(reloj()))) return false; const c = copia(s.bit); luego(() => pedacito(c)); return true; }; globalThis.__s = s;
  const solos = crearBots([...s.players.keys()].filter((i) => i !== own || SOLO)); sala = { jugada: (d) => luego(() => { const si = entraJ(own, d); if (!si && !d.p) (globalThis.__no ??= []).push({ t: Math.round(reloj() - s.sale), ...d, pq: s.players[own].q, obj: copia(s.players[own].obj), c2: s.players[own].c }); if (!si && d.u !== undefined) (globalThis.__no ??= []).push({ usa: 1, t: Math.round(reloj() - s.sale), d, pq: s.players[own].q, obj: copia(s.players[own].obj), x: [s.players[own].x, s.players[own].z] }); }, 1), ahora: reloj, salir() {} }; globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(reloj()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(reloj()); send(); };
  /** Para revisar: brinca a ese segundo de carrera (todos corren solos mientras). */
  globalThis.__brinca = (ms) => { const todosB = crearBots([...s.players.keys()]); let t = Math.round(reloj()); const fin = t + ms; for (; t < fin; t += 16) { let w; while ((w = R.wakeAt(s)) !== null && w <= t) R.advance(s, t); todosB(s, t, (i, d) => R.move(s, i, d, t)); } horaBase = fin; horaVista = Date.now(); for (const p of s.players) p.c++; send(); };
  setInterval(() => { if (m.pausedAt) return; const t = Math.round(reloj()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (any) send(); solos(s, t, entraJ); }, 16);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
requestAnimationFrame(cuadro);
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(50); await Promise.race([Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), new Promise((f) => setTimeout(f, 4000))]).catch(() => {}); progress(62);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    document.body.classList.toggle("ver", MIRA || (!DEMO && room.me < 0) || HASH.has("ver")); C3 = crearCorredores(stage, c, modelos, fx); dib = crearDibujos(stage, modelos, fx, (n, at) => oye(n, at)); podio = crearPodio(stage, c, modelos); await new Promise((f) => setTimeout(f, 30)); crew = c; if (DEMO) demo(); else { const q = room; room = null; estado(q); } if (!mundo) ponMundo(0, false); progress(82);
    await Promise.race([Promise.all([...podio.gente, ...guys.map((g) => g.chan)].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(92); await calienta(); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 200);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || LOCAL) globalThis.ohara = { get S() { return S; }, get room() { return room; }, get mio() { return mio; }, get VE() { return VE; }, get guys() { return guys; }, get mundo() { return mundo; }, get orden() { return orden; }, hora: () => now(), camera, stage, R, usa, mando, nota, set ritmo(k) { reloj(); ritmo = k; } };
void paso;
