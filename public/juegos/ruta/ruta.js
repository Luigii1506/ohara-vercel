// «La ruta del Grand Line»: dibujo, controles y sonido del tablero. Las reglas (las mismas de la sala) están en ruta-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&d=2][&r=6][&c=1][&e=0][&ver=1][&solo=1][&yo=2][&lag=160][&bucle=1][&ya=1][&espera=1][&juego=dice][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres; r = rondas,
//                                       c = solo los cortos, e = entradas completas, juego = siempre ese)
// El juego de la ronda es SU página de siempre, abierta encima del tablero (`caja`): habla con ésta por `oharaTablero` (motor/sala.js) y mientras tanto el tablero suelta la tarjeta de video, para que un teléfono
// nunca cargue con dos mundos en 3D a la vez.
import * as THREE from "three";
import { JUEGOS } from "./ruta-juegos.js";
import { ISLAS, NODOS, pasos } from "./ruta-mapa.js";
import * as REGLAS from "./ruta-reglas.js";
import * as audio from "./ruta-audio.js";
import { conBots } from "./ruta-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { prestado } from "../motor/sonido.js";
import { noCargo } from "../motor/carga.js";
import { ponTeclas } from "../motor/teclas.js";
import { crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es), L = (par) => par[EN ? 1 : 0];
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
if (MIRA) document.body.classList.add("ver");
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k !== null && k !== undefined)); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brota = (k) => { const q = clamp(k); return 1 + 2.7 * (q - 1) ** 3 + 1.7 * (q - 1) ** 2; };
const CONFETI = ["#ffc53a", "#ffffff", "#3fb0e4", "#ff7a5c", "#ffe89a"], { PASO, PRECIO } = REGLAS, TALLA = 0.78, FINAL = V(0, 0, 33);
addEventListener("contextmenu", (e) => e.preventDefault());

/** Los objetos: su dibujo, su nombre y lo que hacen. */
const OBJ = {
  doble: ["🎲", T("Dado doble", "Double dice"), T("Tiras dos dados", "Roll two dice")], lento: ["🦊", T("Rayo de Foxy", "Foxy's beam"), T("Alguien solo tira del 1 al 3", "Someone rolls only 1 to 3")], bomba: ["💣", T("Bomba de Buggy", "Buggy bomb"), T(`Déjala en tu casilla: quien caiga pierde ${REGLAS.BOMBA}`, `Leave it on your space: whoever lands loses ${REGLAS.BOMBA}`)],
  justo: ["🧭", "Eternal Pose", T("Tú escoges cuánto avanzas", "You choose how far you go")], room: ["🔵", T("Room de Law", "Law's Room"), T("Cambias de lugar con alguien", "Swap places with someone")], burst: ["🚀", "Coup de Burst", T("Vuelas directo al Poneglyph", "Fly straight to the Poneglyph")],
};
const ORO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.500" fill="#8a5406"/><circle cx="12" cy="12" r="8.600" fill="#ffc93c"/><path d="M9 7.500h4a2.400 2.400 0 0 1 0 4.800H9zm0 4.800h4.600a2.400 2.400 0 0 1 0 4.700H9zM9 6v12.500" fill="none" stroke="#8a5406" stroke-width="2"/></svg>';
const PON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.500 22 6.500v11L12 22.500 2 17.500v-11z" fill="#14233c"/><path d="m12 3.600 7.600 3.800L12 11.200 4.400 7.400z" fill="#8fb4ea"/><path d="M3.700 8.700 11.200 12.400v8L3.700 16.700z" fill="#3f64a0"/><path d="m20.300 8.700-7.500 3.700v8l7.500-3.700z" fill="#5b84c4"/><path d="M6 12l3 1.500M6 15l3 1.500M15 14.500l3-1.500" stroke="#e6f0ff" stroke-width="1.300"/></svg>';
/** Un texto con su Poneglyph dibujado: «+1 ◆». */
const rico = (e, text) => { const l = String(text).split("◆"); e.replaceChildren(l[0]); for (const q of l.slice(1)) e.append(svg(PON), q); return e; };
const svg = (s) => { const d = el("span"); d.innerHTML = s; return d.firstChild; };
const isla = (k) => L(ISLAS[k]), juego = (k) => L(JUEGOS[k].n), portada = (k) => `/juegos/${k}/portada-chica.webp`;

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos, renderer } = stage;
let mundo, crew, guys = [], npc = {}, shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), tmp = V(), tmp2 = V();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }

// ---------- Estado ----------
const copia = (x) => JSON.parse(JSON.stringify(x)); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], ended = false, seenPhase = "", vivo = false, quieto = false, verMapa = false, yaMande = -1;
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
const color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const hechas = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 480) => { if (e < ms || hechas.has(k)) return false; hechas.add(k); return vivo && e - ms < tarde; };
/** `suyo(v, i)` = la partida vista por alguien: mientras todos navegan, cada quien va en lo suyo. `quien` = de quién es lo que trae esa vista. */
const suyo = REGLAS.deQuien, quien = (v) => REGLAS.turno(v), nodo = (n) => NODOS[n], punto = (n) => V(NODOS[n].x, NODOS[n].y + 0.17, NODOS[n].z);

// A quién se sigue: a ti mientras no acabas; luego (y en OBS) a quien le esté pasando lo más interesante.
const INTERES = { compra: 9, roba: 8, llevado: 7, evento: 7, usa: 4, perona: 6, reta: 6, cruce: 4, camina: 4, compro: 3, cae: 3, dado: 3, tienda: 2, tira: 1, listo: 0 };
let mira = { i: -1, k: -1, desde: 0 };
function foco(v, t) {
  if (v.muestra) return v.tur; if (v.phase !== "mar") { mira.i = -1; return -1; } const yo = propio(), m = yo >= 0 && v.players[yo].mov; if (yo >= 0 && (v.t[yo].phase !== "listo" || (m && t < m.at + m.ms + 300))) { mira = { i: yo, desde: t }; return yo; }
  const vale = (i) => { const q = v.t[i]; return (INTERES[q.phase] ?? 0) + (q.ef?.a !== undefined ? 4 : 0) + (["bomba", "reto"].includes(q.ef?.k) ? 4 : 0) + (q.phase === "tira" && t - q.at > 4000 ? 2 : 0); }, mejor = v.players.map((_, i) => i).sort((a, b) => vale(b) - vale(a) || v.t[a].at - v.t[b].at)[0], lleva = t - mira.desde, ya = mira.i >= 0 && mira.i < v.players.length;
  if (!ya || (v.t[mira.i].phase === "listo" && lleva > 900 && vale(mejor) > 0) || (lleva > 1500 && vale(mejor) > vale(mira.i) + 2)) mira = { i: mejor, desde: t }; return mira.i;
}

// ---------- La gente ----------
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key; for (const g of guys) scene.remove(g.root, g.sombra); $("tags").replaceChildren(); $("van").replaceChildren(); guys = []; tags = []; const n = room.seats.length;
  $("van").classList.toggle("ocho", n > 4); $("van").style.setProperty("--col", n > 4 ? 4 : n);
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i), g = crew.crear({ color: c, ropa: TRAJES.capitan.ropa, traje: s.traje }); scene.add(g.root); g.sombra = mundo.sombra(0.55); guys.push(Object.assign(g, { i, at: punto(0), giro: 0, esc: 0.5, salta: 0 }));
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const b = nombre(own ? T("TÚ", "YOU") : s.name), f = el("div", { className: `va${own ? " me" : ""}` }, el("div", { className: "n" }, el("em"), b), el("div", { className: "q" }, el("span", {}, svg(PON), el("u")), el("span", {}, svg(ORO), el("u")), el("span", { className: "o" }))); f.style.setProperty("--c", c); for (const u of f.querySelectorAll("u")) u.style.textDecoration = "none"; $("van").append(f);
  });
}
/** La tabla de arriba. `dan` = lo que acaba de ganar o perder cada quien. */
let antesOro = [], anchoVan = 0;
/** El nombre completo en su recuadro: el que no cabe en dos renglones se hace más chico. */
function cabeVan() {
  const w = $("van").offsetWidth * 100 + guys.length; if (w === anchoVan || !$("van").offsetWidth) return; anchoVan = w;
  for (const f of $("van").children) { const b = f.querySelector(".n b"); b.style.fontSize = ""; const s = getComputedStyle(b), base = parseFloat(s.fontSize), libre = f.clientWidth - 48, x = pincel; x.font = `${s.fontWeight} ${base}px ${s.fontFamily}`; const pide = Math.max(...b.dataset.partes.split("|").map((t) => x.measureText(t).width)) * 1.03; if (pide > libre) b.style.fontSize = `${Math.max(7.5, (base * libre) / pide)}px`; }
}
const pincel = document.createElement("canvas").getContext("2d");
function tabla(v) {
  const e = v?.phase === "cuenta" ? now() - v.at : -1, on = Boolean(v && !v.muestra && v.phase !== "intro" && !ended && e < 5400); if (on && e >= 0 && e < 2200) v = { ...v, players: v.players.map((p, i) => (v.extra.includes(i) ? { ...p, pon: p.pon - 1 } : p)) }; $("van").hidden = !on; if (!on) return void (antesOro = []); cabeVan(); const lug = REGLAS.lugares(v), sigue = (i) => v.phase === "mar" && v.t[i].phase !== "listo", empieza = v.ronda === 0;
  v.players.forEach((p, i) => {
    const f = $("van").children[i], k = [lug[i], p.pon, p.oro, p.ob.join(), sigue(i), empieza].join("|"); if (f.dataset.k === k) return; f.dataset.k = k; f.classList.toggle("turno", sigue(i)); f.querySelector("em").textContent = empieza ? "" : `${lug[i]}º`; const u = f.querySelectorAll("u"); u[0].textContent = p.pon; u[1].textContent = p.oro; f.querySelector(".o").textContent = p.ob.map((o) => OBJ[o][0]).join("");
    const d = p.oro - (antesOro[i] ?? p.oro); if (d && vivo) { f.querySelector("i")?.remove(); const e = el("i", { className: d < 0 ? "menos" : "", textContent: `${d > 0 ? "+" : "−"}${Math.abs(d)}` }); f.append(e); setTimeout(() => e.remove(), 2400); } antesOro[i] = p.oro;
  });
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, clase = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.className = clase || "medio"; b.textContent = text; b.style.fontSize = ""; b.style.top = !ancha() && !$("van").hidden && b.className === "medio" ? `${Math.max(innerHeight * 0.22, $("van").getBoundingClientRect().bottom + 10)}px` : ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
const pop = (...x) => letrero(...x);
function letrero(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = rico(el("div", { className: `pop ${clase}` }), text); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techo() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 12) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techo() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const ancha = () => innerWidth >= innerHeight, cine = () => document.documentElement.classList.contains("cine");
const techo = () => { if (cine()) return 8; let y = $("say").hidden ? 0 : $("say").getBoundingClientRect().bottom; if (!ancha() && !$("van").hidden) y = Math.max(y, $("van").getBoundingClientRect().bottom); return y + 4; };
const suelo = () => { let y = innerHeight; if (!ancha()) for (const id of ["haz", "gano"]) if (!$(id).hidden) y = Math.min(y, $(id).getBoundingClientRect().top); return y; };
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.error || room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Junta Poneglyphs por el mar y gana los juegos de cada ronda. ¡Toca para brincar!", "Collect Poneglyphs across the sea and win each round's game. Tap to jump!") })] : []));
}
function podium() {
  const rank = room.places ?? REGLAS.conJuegos({}).places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], ps = room.view?.players ?? [];
  for (const p of rank) { const s = room.seats[p.seat], q = ps[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), rico(el("small"), [`${p.score} ◆`, q ? T(`${q.oro} de oro`, `${q.oro} gold`) : "", b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · "))); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name));
  const mejor = (k, min, es, en, f = (x) => x) => { const l = ps.map((q, i) => [q[k] ?? 0, i]).sort((a, c) => c[0] - a[0]); return l[0]?.[0] >= min && l[0][0] > (l[1]?.[0] ?? 0) ? el("div", { className: "malvado" }, el("span", { textContent: T(es, en) }), el("b", { textContent: `${arroba(l[0][1])} · ${f(l[0][0])}` })) : null; };
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Eres el Rey de los Piratas!", "You're the Pirate King!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`).replace(/[_.](?=\w)/g, "$&\u200b") }), list, ...[mejor("gano", 2, "🏆 Más juegos ganados:", "🏆 Most games won:"), mejor("robo", 6, "😈 Más oro robado:", "😈 Most gold stolen:")].filter(Boolean), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["say", "big", "van", "haz", "gano", "cartas", "faltan", "rumbo"]) $(id).hidden = true; $("panel").hidden = false; said = ""; document.body.classList.add("podio"); entra.destello("#fff3c4", 0.7); view = null; mundo.limpia(); mundo.trono.visible = true; mundo.trono.position.copy(FINAL);
  rank.forEach((p, k) => { const g = guys[p.seat]; tags[p.seat].classList.remove("out", "turno"); g.podio = k < 3 ? FINAL.clone().add(V([0, -2.1, 2.1][k], mundo.GRADAS[k], 0.1)) : FINAL.clone().add(V((k - 3 - (n - 4) / 2) * 1.5, 0, 2.4)); g.giro = 0; g.anima(k ? (k < 3 ? "wave" : "idle") : "cheer"); g.cara(k === n - 1 && n > 2 ? "cry" : k ? "open" : "happy"); });
  audio.ponte("fiesta"); audio.volumen(0.16); audio.efecto("gana"); for (let k = 0; k < 8; k++) setTimeout(() => brillos(FINAL.clone().add(V((k % 3) * 1.6 - 1.6, 4, 1)), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 14_000); if (HASH.has("bucle")) setTimeout(() => location.reload(), 12_000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const k = seats.key; seats(); if (vivo && k !== seats.key) calienta();
  if (m.status === "cancelled") { cierra(); sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { cierra(); sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); if (guys[i]) guys[i].salta = 1; } }); $("espera").hidden = false; waiting(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  $("espera").hidden = true; for (const g of tags) g.classList.remove("out"); const v = m.view; adentro(v); if (paused() !== quieto) pausa(); const id = `${v.phase}.${v.k}`; if (seenPhase !== id) { seenPhase = id; if (v.phase === "over") { ended = true; cierra(); podium(); } }
}
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); }

// ---------- El juego de la ronda, abierto encima ----------
/** { id, key, f: su página, oye: a dónde le mandamos, lista: ya cargó, gana: su volumen, voz: lo último de Ohara } */
let caja = null, suelta = false, habla = null;
const orillaArriba = () => { const d = el("div"); d.style.cssText = "position:fixed;top:0;height:var(--sat,env(safe-area-inset-top));visibility:hidden"; document.body.append(d); const h = d.offsetHeight; d.remove(); return h; };
function mesa(v) { // como si fuera una mesa de ese juego
  const j = v.juego, o = JUEGOS[j.key].o; return { t: "s", now: sala.ahora(), me: SOLO ? -1 : j.quien.indexOf(me()), status: v.phase === "anuncia" ? "starting" : v.phase === "podio" ? "done" : "playing", game: j.key, level: v.level, maldad: false, vidas: o.vidas, lado: false, camaras: room.camaras, previo: j.previo, error: null, seats: j.quien.map((q, i) => ({ ...room.seats[q], host: undefined, color: j.col[i], here: true, taken: true })), view: j.v ?? null, places: j.places ?? null, stakes: null, auto: false, pausedAt: room.pausedAt ?? null, duerme: false };
}
function adentro(v) {
  const j = ["anuncia", "juego", "podio"].includes(v.phase) ? v.juego : null; if (!j) return caja && cierra(true); if (caja?.id !== j.id) { cierra(); abre(v); }
  caja.v = v; if (caja.oye) caja.oye(JSON.stringify(mesa(v))); apuestas(v); if (v.phase !== "anuncia" && caja.tapada) { caja.tapada = false; $("caja").hidden = false; sube(1); setTimeout(() => $("anuncio").classList.add("bye"), 30); setTimeout(() => caja && !caja.tapada && ($("anuncio").hidden = true), 480); audio.ponte("nada"); window.focus(); caja.f.contentWindow?.focus(); }
}
function abre(v) {
  const j = v.juego, f = el("iframe", { title: juego(j.key), allow: "autoplay" }); caja = { id: j.id, key: j.key, f, oye: null, lista: false, tapada: true, v, gana: null, desde: performance.now() };
  // El mismo sonido que ya prendió la persona, con su propia llave: callado hasta que empieza.
  const s = prestado(); if (s) { caja.gana = s.ctx.createGain(); caja.gana.gain.value = 0; caja.gana.connect(s.salida); }
  window.oharaSonido = () => (caja?.gana ? { ctx: s.ctx, salida: caja.gana } : null);
  window.oharaTablero = { entra: (fn) => { if (!caja) return; caja.oye = fn; setTimeout(() => caja?.oye === fn && fn(JSON.stringify(mesa(caja.v))), 0); }, jugada: (texto) => caja && sala.jugada({ g: caja.id, j: JSON.parse(texto) }), ahora: () => sala.ahora() };
  const sat = orillaArriba(), c = caja; f.addEventListener("load", () => { try { const w = f.contentWindow; if (sat) w.document.documentElement.style.setProperty("--sat", `${sat}px`); w.oharaVoz = (on) => window.oharaVoz?.(on); if (habla) w.postMessage(habla, location.origin); } catch { /* ya se cerró */ } });
  c.reloj = setInterval(() => { let ya = false; try { ya = f.contentDocument?.getElementById("load")?.classList.contains("bye"); } catch { /* todavía no */ } if (!ya) return; clearInterval(c.reloj); c.lista = true; if (propio() >= 0 || (SOLO && DEMO)) sala.jugada({ l: 1, g: c.id }); }, 200);
  f.src = `/juegos/${j.key}/index.html#m=tablero${MIRA ? `&obs=1${HASH.has("s") ? "&s=1" : ""}` : ""}`; $("caja").replaceChildren(f); $("caja").hidden = false; $("caja").style.opacity = 1; anuncio(v); setTimeout(() => caja === c && suelta3d(), 700);
}
const sube = (n) => caja?.gana?.gain.setTargetAtTime(n, caja.gana.context.currentTime, 0.12);
/** `tapa` = con el telón, mientras el tablero vuelve a la tarjeta de video. */
function cierra(tapa = false) { if (!caja) return; const c = caja; caja = null; clearInterval(c.reloj); c.gana?.gain.setTargetAtTime(0, c.gana.context.currentTime, 0.05); setTimeout(() => c.gana?.disconnect(), 500); window.oharaTablero = window.oharaSonido = undefined; if (tapa) { $("telon").style.transition = "none"; $("telon").classList.add("ya"); } c.f.remove(); $("caja").hidden = true; $("anuncio").hidden = true; seenSay(); toma3d(); view = null; setTimeout(() => { $("telon").style.transition = ""; $("telon").classList.remove("ya"); }, tapa ? 420 : 0); }
const seenSay = () => { said = ""; };
/** Un solo mundo en 3D a la vez: el tablero suelta la tarjeta de video mientras se juega otro juego y la vuelve a pedir al terminar. */
function suelta3d() { if (suelta || !caja) return; suelta = true; if (globalThis.arranque) globalThis.arranque.descansa = true; try { renderer.forceContextLoss(); } catch { /* ese teléfono no deja: se queda con los dos */ } }
function toma3d() { if (!suelta) return; try { renderer.forceContextRestore(); } catch { /* nunca se soltó */ } setTimeout(() => { suelta = false; if (globalThis.arranque) globalThis.arranque.descansa = false; }, 60); }
addEventListener("message", (e) => { if (e.origin !== location.origin || e.source !== parent || parent === window || !e.data) return; if (e.data.ohara === "habla") habla = { ...habla, ...e.data, chat: undefined }; if (caja && (e.data.ohara === "habla" || "camara" in e.data)) caja.f.contentWindow?.postMessage(e.data.ohara === "habla" ? habla : e.data, location.origin); }); // la voz de Ohara y la cámara que escogió el dueño también llegan al juego de adentro
/** Quien no juega el duelo dice a quién le va (le atinas: ganas; fallas: pierdes). Todos ven a quién le va cada quien. */
const faltaVoto = (v) => v.juego?.duelo && v.players.some((p, i) => !p.aus && !v.juego.quien.includes(i) && v.juego.votos[i] === undefined);
function apuestas(v) {
  const a = $("apuestas"), j = v.juego; if (!a || !j?.duelo || v.phase !== "anuncia") return; const yo = propio(), puedo = yo >= 0 && !j.quien.includes(yo), k = JSON.stringify(j.votos); if (a.dataset.k === k) return; a.dataset.k = k; if (v.players.length < 3) return;
  a.replaceChildren(el("p", { textContent: puedo ? T(`¿A quién le vas?\nLe atinas: +${REGLAS.VA} · Fallas: −${REGLAS.VA}`, `Who's your pick?\nRight: +${REGLAS.VA} · Wrong: −${REGLAS.VA}`) : T("¿Quién le va a quién?", "Who's backing who?") }), ...[0, 1].map((q) => {
    const i = j.quien[q], van = Object.keys(j.votos).map(Number).filter((x) => j.votos[x] === q), b = el(puedo ? "button" : "div", { className: `voto${j.votos[yo] === q ? " si" : ""}` }, nombre(i === me() ? T("TÚ", "YOU") : arroba(i)), el("div", { className: "van" }, ...van.map((x) => { const d = el("i", { textContent: x === yo ? T("TÚ", "YOU") : arroba(x).replace("@", "") }); d.style.setProperty("--c", color(x)); return d; }))); b.style.setProperty("--c", color(i)); if (puedo) b.addEventListener("click", () => { audio.abrir(); audio.efecto("elige"); navigator.vibrate?.(12); sala.jugada({ g: j.id, v: q }); }); return b;
  }));
}
function anuncio(v) {
  const j = v.juego, k = j.key, J = JUEGOS[k], a = $("anuncio"), n = (i) => { const b = nombre(i === me() ? T("TÚ", "YOU") : arroba(i)); b.style.setProperty("--c", color(i)); return b; }; let quienes = [];
  if (j.duelo) quienes = [n(j.quien[0]), el("em", { textContent: "VS" }), n(j.quien[1])]; else if (J.e === "equipos") { const m = j.quien.length, e = (q) => (k === "corte" ? (q < 2 ? 0 : 1) : q % 2), l = [0, 1].map((t) => j.quien.filter((_, i) => e(j.col[i]) === t)); quienes = m <= 8 ? [...l[0].map(n), el("em", { textContent: "VS" }), ...l[1].map(n)] : []; } else if (J.e === "jefe") quienes = [n(j.quien[j.col.indexOf(0)]), el("em", { textContent: T("contra todos", "vs everyone") })];
  a.hidden = false; a.classList.remove("bye"); a.replaceChildren(el("img", { src: portada(k), alt: "" }), el("h2", { textContent: j.duelo ? T("¡Duelo!", "Duel!") : juego(k) }), ...(j.duelo ? [el("p", { textContent: `${juego(k)} · ${T(`por ${j.duelo.v} de oro`, `for ${j.duelo.v} gold`)}` })] : []), el("p", { textContent: L(J.c) }), ...(j.duelo && v.players.length > 2 ? [el("div", { id: "apuestas" })] : quienes.length ? [el("div", { id: "contra" }, ...quienes)] : []), el("div", { id: "listos" })); audio.efecto("juego"); audio.ponte("intriga"); apuestas(v);
}

// ---------- Lo que puedes hacer ----------
const manda = (d) => { const v = suyo(room.view, propio()); yaMande = v.k; sala.jugada({ k: v.k, ...d }); navigator.vibrate?.(12); pintaHaz(room.view); };
let menu = null, hazK = ""; // menu = el objeto que está escogiendo: { u, a } (a quién) o { u, n } (cuánto)
const opcion = ({ e, t, s, p, clase = "", c, toca }) => { const b = el("button", { type: "button", className: `op ${clase}` }, e ? rico(el("span", { className: "e" }), e) : null, el("b", { textContent: t }), s ? rico(el("small"), s) : null); if (p) { const q = el("span", { className: "p" }); q.innerHTML = `${ORO}<span>${p}</span>`; b.append(q); } if (c) b.style.setProperty("--c", c); b.addEventListener("click", () => { audio.abrir(); audio.efecto("elige"); toca(); }); return b; };
/** Los botones de abajo: solo para quien le toca. Se vuelven a hacer nada más si cambió algo. */
function pintaHaz(v) {
  const yo = propio(); if (v && yo >= 0) v = suyo(v, yo); const caso = !v || ended || yo < 0 || paused() || yaMande === v.k ? "" : v.phase === "tira" && quien(v) === yo ? "tira" : v.op?.i === yo && v.phase !== "elige" ? v.phase : ""; if (caso !== "tira") menu = null;
  const k = caso ? `${caso}.${v.k}.${JSON.stringify(menu)}` : ""; if (k === hazK) return; hazK = k; queueMicrotask(teclas); document.body.classList.toggle("sinvan", !ancha() && innerHeight < 800 && v.players.length > 4 && (["tienda", "perona"].includes(caso) || Boolean(menu))); const h = $("haz"); h.hidden = !caso; if (!caso) return h.replaceChildren(); const p = v.players[yo], ops = el("div", { id: "ops" }), tit = (a, b = "") => el("h3", { textContent: a }, b ? el("small", { textContent: b }) : null), otros = v.players.map((q, i) => i).filter((i) => i !== yo);
  if (caso === "tira" && !menu) {
    const b = el("button", { type: "button", className: "tira", textContent: T("¡Tira!", "Roll!") }); b.addEventListener("click", () => { audio.abrir(); manda({ d: 1 }); }); const l = !p.uso ? p.ob.map((o, i) => ({ o, i })) : [];
    for (const { o } of l) ops.append(!REGLAS.sirve(v, yo, o) ? el("div", { className: "op chica nada" }, el("span", { className: "e", textContent: OBJ[o][0] }), el("b", { textContent: OBJ[o][1] }), el("small", { textContent: o !== "burst" ? T("Con el rayo no se puede", "Not while beamed") : p.oro < PRECIO ? T(`Te faltan ${PRECIO - p.oro} de oro`, `You need ${PRECIO - p.oro} more gold`) : T("Ya estás ahí", "You're already there") })) : opcion({ e: OBJ[o][0], t: OBJ[o][1], clase: "chica", toca: () => { const Q = REGLAS.OBJETOS[o]; if (Q.a || Q.n) { menu = Q.a ? { u: o, a: 1 } : { u: o, n: 1 }; pintaHaz(room.view); } else manda({ u: o }); } })); h.replaceChildren(...(l.length ? [tit(T("¿Usas un objeto antes?", "Use an item first?")), ops] : []), b); return;
  }
  const no = (t, toca) => opcion({ t, clase: "no", toca });
  if (caso === "tira") { if (menu.n) for (let n = 1; n <= 10; n++) { const f = n; ops.append(opcion({ t: String(f), clase: "num", toca: () => manda({ u: menu.u, n: f }) })); } else for (const i of otros) ops.append(opcion({ t: arroba(i), s: `${v.players[i].pon} ◆`, clase: "c", c: color(i), toca: () => manda({ u: menu.u, a: i }) })); ops.append(no(T("Regresar", "Back"), () => { menu = null; pintaHaz(room.view); })); const f = REGLAS.faltaPara(v, p.n); return h.replaceChildren(tit(`${OBJ[menu.u][0]} ${OBJ[menu.u][1]}`, menu.n ? (f <= 10 && f > 0 ? T(`El Poneglyph está a ${f}`, `The Poneglyph is ${f} away`) : T("¿Cuántos pasos?", "How many steps?")) : T("¿A quién?", "Who?")), ops); }
  if (caso === "cruce") v.op.ops.forEach((o, i) => ops.append(opcion({ e: i ? "②" : "①", t: isla(nodo(o.n).isla === nodo(p.n).isla ? nodo(nodo(o.n).sig[0]).isla : nodo(o.n).isla), s: o.f < 90 ? T(`Poneglyph a ${o.f} pasos`, `Poneglyph ${o.f} steps away`) : "", clase: `fl${i + 1}`, toca: () => manda({ o: i }) })));
  if (caso === "tienda") { v.op.ops.forEach((o, i) => ops.append(opcion({ e: OBJ[o][0], t: OBJ[o][1], s: OBJ[o][2], p: REGLAS.OBJETOS[o].$, toca: () => manda({ o: i }) }))); ops.append(no(T("Nada, sigo", "Nothing, move on"), () => manda({ o: -1 }))); }
  if (caso === "perona") { // un renglón por persona: robarle oro o un Poneglyph
    ops.className = "robos"; for (const a of otros) { const l = v.op.ops.map((o, i) => ({ ...o, i })).filter((o) => o.a === a); if (!l.length) continue; const f = el("div", { className: "robo" }, nombre(arroba(a))); f.style.setProperty("--c", color(a)); for (const o of l) f.append(opcion({ e: o.q === "pon" ? "◆" : "👻", t: o.q === "pon" ? T("Robar", "Steal") : T(`Trae ${v.players[a].oro}`, `Has ${v.players[a].oro}`), p: o.$, clase: "linea", toca: () => manda({ o: o.i }) })); ops.append(f); } ops.append(no(T("Nada, sigo", "Nothing, move on"), () => manda({ o: -1 })));
  }
  if (caso === "reta") v.op.ops.forEach((a, i) => { const ap = Math.max(5, Math.min(REGLAS.APUESTA, p.oro, v.players[a].oro)); ops.append(opcion({ t: arroba(a), s: T(`Por ${ap} de oro`, `For ${ap} gold`), clase: "c", c: color(a), toca: () => manda({ o: i }) })); });
  h.replaceChildren(ops);
}
/** En computadora, con qué tecla va cada botón. */
const teclas = () => ponTeclas(T, [[".tira", "Espacio", "Space"], ...[...$("haz").querySelectorAll(".op:not(.no,.num,.nada)")].slice(0, 9).map((b, i) => [b, String(i + 1)])]);
/** Las tres cartas: el último lugar escoge a qué se juega (o sale al azar). */
let cartasK = "";
function pintaCartas(v, m) {
  const mu = m !== null && m >= 6900, on = mu || (v && !ended && ["elige", "sortea"].includes(v.phase)), k = on ? `${mu ? "m" : v.k}.${yaMande}` : ""; const c = $("cartas");
  if (k !== cartasK) { cartasK = k; c.hidden = !on; c.className = mu ? "tres lejos" : "tres"; c.style.paddingTop = ancha() || mu ? "" : `${techo() + 12}px`; if (!on) return c.replaceChildren(); const l = mu ? ["saqueo", "wavers", "marineford"] : v.lista, mio = !mu && v.phase === "elige" && v.op.i === propio() && yaMande !== v.k; c.replaceChildren(...l.map((g, i) => { const b = el(mio ? "button" : "div", { className: "carta" }, el("img", { src: portada(g), alt: "" }), el("b", { textContent: juego(g) })); b.style.setProperty("--i", i); if (mio) b.addEventListener("click", () => { audio.abrir(); audio.efecto("elige"); manda({ o: i }); }); return b; })); }
  if (on && !mu && v.phase === "sortea") { const e = now() - v.at, d = e > 1700, i = d ? v.ef.x : Math.floor((e / 130) ** 0.92) % v.lista.length; [...c.children].forEach((b, q) => { b.classList.toggle("si", q === i); b.classList.toggle("no", d && q !== i); }); if (al(`${v.k}g${i}${Math.floor(e / 130)}`, 0) && !d) audio.efecto("gira", i); }
}
/** Lo que dejó el juego de la ronda. */
let ganoK = "";
function pintaGano(v) {
  const on = v?.phase === "reparte" && !ended, k = on ? String(v.k) : ""; if (k === ganoK) return; ganoK = k; const g = $("gano"); g.hidden = !on; if (!on) return; const l = v.ef.l, duelo = v.ef.k === "duelo", filas = v.ef.places.slice().sort((a, b) => a[1] - b[1]);
  g.replaceChildren(el("h3", { textContent: duelo ? T("El duelo", "The duel") : juego(v.ef.key) + (REGLAS.doble(v) ? T(" · doble", " · double") : "") }), ...filas.map(([i, p], q) => { const r = el("div", { className: `gr${i === me() ? " me" : ""}${l[i] < 0 ? " mal" : ""}` }, el("em", { textContent: p }), nombre(arroba(i), true)), s = el("span"); s.innerHTML = `${l[i] >= 0 ? "+" : "−"}${Math.abs(l[i])} ${ORO}`; r.append(s); r.style.setProperty("--c", color(i)); r.style.setProperty("--i", q); return r; }), ...(v.ef.votos ?? []).map((i, q) => { const r = el("div", { className: `gr va2${i === me() ? " me" : ""}${l[i] < 0 ? " mal" : ""}` }, el("em", { textContent: l[i] > 0 ? "✓" : "✗" }), nombre(arroba(i), true)), s = el("span"); s.innerHTML = `${l[i] > 0 ? "+" : l[i] ? "−" : ""}${Math.abs(l[i])} ${ORO}`; r.append(s); r.style.setProperty("--c", color(i)); r.style.setProperty("--i", q + 2); return r; }));
}
addEventListener("pointerdown", (e) => { if (e.target.closest?.("button,a,#panel,#load,#sonidos")) return; audio.abrir(); window.focus(); const yo = propio(), v = playing() ? room.view : null; if (!v && yo >= 0 && guys[yo] && !guys[yo].salta) { guys[yo].salta = 1; audio.efecto("paso", Math.floor(Math.random() * 6)); } }, { passive: true });
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.repeat || caja || ended) return; const yo = propio(), v = playing() ? room.view : null; if (!v) { if (e.code === "Space" && yo >= 0 && guys[yo] && !guys[yo].salta) { e.preventDefault(); guys[yo].salta = 1; audio.efecto("paso"); } return; }
  if (e.code === "KeyM") return $("mapa").click(); const n = /^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1]; if (e.code === "Space" || e.code === "Enter") { const b = $("haz").querySelector(".tira"); if (b && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); b.click(); } } else if (n !== undefined) { const l = $("haz").hidden ? $("cartas").querySelectorAll("button") : $("haz").querySelectorAll(".op:not(.no,.nada)"); l[(n === "0" ? 10 : Number(n)) - 1]?.click(); } else if (e.code === "Escape") $("haz").querySelector(".op.no")?.click();
});
$("mapa").setAttribute("aria-label", T("Ver todo el mapa", "See the whole map")); $("mapa").addEventListener("click", () => { verMapa = !verMapa; $("mapa").classList.toggle("on", verMapa); $("mapa").blur(); audio.abrir(); audio.efecto("elige"); });

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): el mar con el nombre · Roger · tres jugadas de muestra. */
const E = { roger: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.roger }, entra = crearEntrada(); let u = null;
/** La muestra, con lo mismo de la partida: tira y camina · lee un Poneglyph · a jugar. */
function guion(m, t, v0) {
  const n = v0.players.length, ps = v0.players.map((p, i) => ({ ...p, oro: 10, pon: 0, ob: [], n: i ? 0 : 3 })), v = { ...v0, muestra: true, players: ps, leidos: [], tur: 0, op: null, ef: null, dado: null, via: [], bombas: [], t: [], pon: [19], ronda: 1, juego: null }, pon = (phase, de, dura, x = {}) => Object.assign(v, { phase, at: t - (m - de), until: t - (m - de) + dura, k: `m${phase}${de}` }, x);
  if (m < 3500) { // los demás salen al mismo tiempo, cada quien a su paso
    v.t = ps.map((q, i) => { if (!i) return {}; const de = 700 + i * 260, via = [1, 2, 3, 4].slice(0, 5 - i), ya = m - de, x = { k: `mt${i}`, at: t - ya, until: t - ya + via.length * PASO, via, de: 0, dado: { v: [5 - i], n: 5 - i }, faltan: 0, ef: null, op: null }; if (ya < 0) return { ...x, k: `md${i}`, phase: "tira", at: t - m, until: t - m + de, via: [] }; q.n = via.at(-1); return { ...x, phase: ya < via.length * PASO ? "camina" : "listo" }; });
    ps[0].n = m < 1500 ? 2 : 6; if (m < 900) return pon("tira", 0, 900); if (m < 1500) return pon("dado", 900, 600, { dado: { v: [4], n: 4 } }); v.dado = { v: [4], n: 4 }; if (m < 2900) return pon("camina", 1500, 1400, { de: 2, via: [3, 4, 5, 6].slice(0, 4) }); return pon("cae", 2900, 600, { ef: { k: "mas", i: 0, v: 3 } }); }
  ps[0].n = 6; const b = n > 1 ? 1 : 0; ps[b].n = 19; v.tur = b; if (m < 6900) { ps[b].oro = 21; if (m < 4000) return pon("camina", 3500, 500, { de: 18, via: [19] }); ps[b].oro = 21 - PRECIO; ps[b].pon = 1; if (m < 5500) return pon("compra", 4000, 1500, { ef: { k: "pon", i: b, n: 19 } }); v.tur = -1; return pon("muda", 5500, 1400, { ef: { k: "muda", l: [[19, 24]] }, pon: [24] }); }
  return pon("nada", 6900, 9e9);
}
function entrada(v, t) {
  u = entra.va(v, t, REGLAS.INTRO); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.roger - 80, chico: T("La ruta del", "The route to the"), grande: "Grand Line" }, fichas: [{ de: E.roger + 450, a: E.muestra - 80, chico: T("El Rey de los Piratas", "King of the Pirates"), grande: "Gol D. Roger" }] });
  if (entra.pasa("brisa", u, 200)) audio.efecto("brisa"); if (entra.pasa("roger", u, E.roger)) { entra.destello("#fff3d0", 0.5); audio.efecto("roger"); } if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.7); olvida(); }
}
function olvida() { mundo.limpia(); for (const g of guys) g.quieta = false; }

// ---------- Dónde va cada quien ----------
/** La cámara ve desde arriba: la gente se hace tantito para atrás, para que siempre se le vea la cara y no solo el sombrero. */
const recarga = () => (view ? clamp((view.tilt - 0.2) * 0.62, 0, 0.5) : 0.3);
const miraA = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
/** Dónde está alguien ahorita: su casilla, a medio camino, o volando. */
function donde(v, i, t) {
  const p = v.players[i], e = t - v.at, tuyo = quien(v) === i, base = punto(p.n), r = { p: base, anim: "idle", cara: "open", giro: null, alza: 0, fijo: false, esc: 1 }, mov = p.mov && t < p.mov.at + p.mov.ms ? p.mov : null;
  if (v.phase === "camina" && tuyo) {
    const k = Math.max(0, e) / PASO, j = Math.floor(k); /* al quitar la pausa, su hora queda tantito adelante */ if (j >= v.via.length) { r.anim = "idle"; return r; } const a = punto(j ? v.via[j - 1] : v.de), b = punto(v.via[Math.max(0, j)]), q = clamp(k - j); r.p = a.clone().lerp(b, suave(q)); r.alza = Math.sin(q * PI) * 0.42; r.giro = miraA(a, b); r.fijo = true; r.anim = "stand"; r.cara = "happy"; return r;
  }
  if (mov) {
    const a = punto(mov.de), b = punto(mov.a), D = mov.ms, k = clamp((t - mov.at - D * 0.3) / (D * 0.46)), K = mov.c; r.fijo = true; r.anim = k > 0 && k < 1 ? "panic" : "idle"; r.cara = k > 0 && k < 1 ? "ouch" : "open";
    if (K === "room") { r.p = k < 0.5 ? a : b; r.esc = Math.max(0.02, Math.abs(1 - k * 2)); return r; } r.p = a.clone().lerp(b, suave(k)); r.alza = Math.sin(k * PI) * ({ jaya: 5, burst: 6, sabaody: 2.2, water: 0.7 }[K] ?? 1); if (K === "jaya" && k > 0 && k < 1) r.vueltas = k * 12; if (K === "burst") { r.giro = miraA(a, b); r.cara = "happy"; } return r;
  }
  const leHacen = v.phase !== "tira" && v.t?.some?.((q) => q.ef && q.ef.i !== i && t - q.at > 700 && (q.ef.a === i || (q.phase === "evento" && q.ef.l?.[i] > 0)) && !["reto", "marineford"].includes(q.ef.k)); if (v.phase === "listo" || (leHacen && v.phase !== "camina")) { if (leHacen) { r.anim = "panic"; r.cara = "ouch"; } return r; }
  if (!tuyo) { if (v.phase === "reparte" && v.ef.l[i] > 0) { r.anim = v.ef.places.some(([q, l]) => q === i && l === 1) ? "dance" : "cheer"; r.cara = "happy"; } return r; }
  if (v.phase === "tira") r.anim = "stand"; if (v.phase === "dado") { const k = e / 420; r.alza = k < 1 ? Math.sin(k * PI) * 0.9 : 0; r.cara = "happy"; r.anim = "stand"; }
  if (["cruce", "tienda", "perona", "reta"].includes(v.phase)) r.anim = "chin"; if (v.phase === "compra") { r.anim = e > 700 ? "cheer" : "stand"; r.cara = "happy"; } if (v.phase === "cae" || v.phase === "compro") { const mal = ["menos", "bomba"].includes(v.ef?.k); r.anim = mal ? "panic" : "cheer"; r.cara = mal ? "ouch" : "happy"; } if (v.phase === "evento") { r.anim = v.ef.k === "thriller" ? "panic" : "cheer"; r.cara = v.ef.k === "thriller" ? "ouch" : "happy"; } if (v.phase === "roba") { r.anim = "cheer"; r.cara = "cat"; }
  return r;
}
/** Dónde se paran quienes comparten casilla con quien le toca: a sus lados, nunca escondidos atrás. */
const LADO = [[-1, -0.12], [1, -0.12], [-0.56, -0.95], [0.56, -0.95], [-1.62, -0.85], [1.62, -0.85], [0, -1.75]];
function gente(v, act, t, ms, dt) {
  const cuenta = v.phase === "cuenta", n = guys.length;
  // Quienes comparten casilla se acomodan alrededor, atrás de quien le toca.
  const juntos = new Map(); v.players.forEach((p, i) => { const k = p.n; juntos.set(k, [...(juntos.get(k) ?? []), i]); });
  guys.forEach((g, i) => {
    const o = g.root.position; g.root.visible = g.sombra.visible = !(u !== null && u < E.muestra); if (!g.root.visible) return; g.salta = Math.max(0, g.salta - dt * 2.6);
    if (cuenta) { const q = V(FINAL.x + (i - (n - 1) / 2) * Math.min(1.6, 9 / n), 0, FINAL.z + 2.4), m = (t - v.at) / 1000, gane = v.extra.includes(i) && m > 2.2 && m < 5; g.at.copy(q); o.copy(q).setY(gane ? Math.abs(Math.sin(ms / 170)) * 0.3 : 0); g.root.rotation.y = 0; g.root.scale.setScalar(0.66); g.anima(gane ? "cheer" : m > 5.4 ? "chin" : "idle"); g.cara(gane ? "happy" : "open", 0.3); g.update(dt); g.sombra.position.set(q.x, 0.02, q.z); return; }
    const vi = suyo(v, i), d = donde(vi, i, t), l = juntos.get(v.players[i].n), sol = l.length === 1, lid = l.includes(act) ? act : l[0], solo = i === lid || d.fijo; if (!solo) { const [x, z] = LADO[l.filter((q) => q !== lid).indexOf(i)]; d.p.x += x; d.p.z += z; } else if (!sol && !d.fijo) d.p.z += 0.2;
    if (vi.phase === "camina" && d.fijo && !v.muestra) { // sale de donde estaba parado, y quienes van juntos no van uno adentro del otro
      if (g.va !== vi.k) { g.va = vi.k; g.off = vivo ? g.at.clone().sub(punto(vi.de)).clampLength(0, 2) : V(); } const q = 1 - suave((t - vi.at) / (PASO * 0.9)), c = 1 - q; if (n > 1) { d.p.x += ((i % 4) - 1.5) * 0.24 * c; d.p.z += (i > 3 ? 0.3 : -0.08) * c; } d.p.addScaledVector(g.off, q);
    }
    const lejos = g.at.distanceTo(d.p); if (d.fijo || lejos > 4 || !vivo) g.at.copy(d.p); else g.at.lerp(d.p, Math.min(1, dt * 9)); const esc = TALLA * (solo && (i === act || sol) ? 1 : 0.76); g.esc += (esc - g.esc) * Math.min(1, dt * 8); const giro = d.giro ?? 0; let dg = giro - g.giro; while (dg > PI) dg -= PI * 2; while (dg < -PI) dg += PI * 2; g.giro += dg * Math.min(1, dt * 14);
    o.copy(g.at); o.y += d.alza + Math.sin(g.salta * PI) * 0.8 + (vi.phase === "tira" && !v.muestra ? Math.abs(Math.sin(ms / 260)) * 0.08 : 0); g.root.scale.setScalar(Math.max(0.01, g.esc * d.esc)); g.root.rotation.set(-recarga(), g.giro + (d.vueltas ?? 0), 0); if (v.players[i].lento && d.anim === "idle") d.anim = "chin"; g.anima(d.anim); g.cara(d.cara, 0.3); g.update(dt); if (vi.phase === "camina" && quien(vi) === i) { const a = Math.sin(((t - vi.at) / PASO) * PI) * 0.9; turn(g, "thighL", X, -a); turn(g, "thighR", X, a); turn(g, "upperL", X, a * 0.7); turn(g, "upperR", X, -a * 0.7); }
    g.sombra.position.set(g.at.x, g.at.y + 0.02, g.at.z); g.sombra.scale.setScalar(clamp(1 - d.alza * 0.16, 0.3, 1) * (g.esc / TALLA));
  });
}
/** Roger, Robin, Nami y Perona. */
function personajes(v, t, ms, dt) {
  const intro = u !== null && u < E.muestra, e = v ? t - v.at : 0, pinta = (g, at, esc, anim, car, giro = 0) => { g.root.visible = true; g.root.position.copy(at); g.root.scale.setScalar(esc); g.root.rotation.set(-recarga(), giro, 0); g.anima(anim); g.cara(car, 0.3); g.update(dt); };
  for (const g of Object.values(npc).flat()) g.root.visible = false; const final = v?.phase === "cuenta" || ended;
  if (intro && u >= E.roger) { const m = u - E.roger; pinta(npc.roger, V(FINAL.x, mundo.GRADAS[0], FINAL.z), 1, m < 1200 ? "wave" : m < 4200 ? "stand" : "cheer", m < 1200 ? "happy" : "open"); tmp.set(FINAL.x, mundo.GRADAS[0] + 2.7, FINAL.z); if (m > 250 && m < 2500) globo("ro", T("¿Mi tesoro? Está escrito en los Poneglyphs.", "My treasure? It's written on the Poneglyphs."), tmp, "grande"); else if (m >= 2500) globo("ro", T("¡Búsquenlos! ¡Crucen todo el Grand Line!", "Go find them! Sail the whole Grand Line!"), tmp, "grande"); }
  else if (final && !(ended && !mundo.trono.visible)) pinta(npc.roger, V(FINAL.x + (ended ? (ancha() ? -4.6 : 0) : 0), ended ? 0 : mundo.GRADAS[0], FINAL.z + (ended ? (ancha() ? 0.4 : -2.2) : -0.4)), ended ? 0.9 : 0.95, ended ? "cheer" : "stand", "happy"); else if (!v) pinta(npc.roger, mundo.faro.clone().add(V(0.9, 0, 1.5)), 0.7, "wave", "happy");
  if (!v || intro || ended) return; const muda = v.phase === "muda" ? v.ef.l : [], ps = [...v.pon.filter((n) => !muda.some((q) => q[1] === n)).map((n) => [n, 1]), ...muda.map(([de, a], x) => { const m = e - 250 - x * REGLAS.T.otra; return m < 420 ? [de, 1 - suave(m / 420)] : [a, brota((m - 800) / 480)]; })]; mundo.piedras.forEach((q) => (q.g.visible = false)); mundo.podium.forEach((q) => (q.visible = false));
  const leen = v.players.flatMap((p, i) => (suyo(v, i).phase === "compra" && quien(suyo(v, i)) === i ? [p.n] : []));
  ps.forEach(([n, sale], k) => { if (k > 1) return; const q = nodo(n), s = q.x > 0 ? -1 : 1, c = mundo.piedras[k], g = npc.robin[k], b = punto(n), lee = leen.includes(n); c.g.visible = true; c.g.position.set(b.x + s * 1.2, q.y, b.z - 1.15); c.g.scale.setScalar(Math.max(0.01, sale)); mundo.podium[k].visible = q.y < 0.1; mundo.podium[k].position.set(b.x - s * 1.5, 0.004, b.z - 0.75); pinta(g, V(b.x - s * 1.5, q.y + 0.03, b.z - 0.75), 0.55 * Math.max(0.01, sale), lee ? "cheer" : "idle", lee ? "happy" : "open", s * 0.4); });
  mundo.puestos.forEach((q, k) => { const aqui = v.phase === "mar" && v.t.some((x, i) => x.phase === "tienda" && v.players[i].n === q.n); pinta(npc.nami[k], V(q.p.x, 0.02, q.p.z + 0.02), 0.7, aqui ? "wave" : "idle", aqui ? "happy" : "open"); if (aqui && (v.t[mira.i]?.phase === "tienda" && v.players[mira.i].n === q.n)) globo("na", T("¡Pásale! Nada de fiado.", "Come in! No tabs."), tmp.set(q.p.x, 2.9, q.p.z)); });
  const fases = v.phase === "mar" ? v.t.map((q) => q.phase) : [], roba = fases.includes("roba"), pide = fases.includes("perona"), enP = roba || pide; pinta(npc.perona, V(mundo.nicho.x, 0.25 + Math.sin(ms / 500) * 0.1, mundo.nicho.z), 0.6, roba ? "cheer" : enP ? "wave" : "idle", enP ? "cat" : "open", -0.5); if (v.t?.[mira.i]?.phase === "perona") globo("pe", T("Horo horo horo… ¿a quién?", "Horo horo horo… who?"), tmp.set(mundo.nicho.x, 2.1, mundo.nicho.z));
}

// ---------- Lo que pasa en cada momento ----------
/** Lo de cada quien se ve a la vez; de lo que solo hay uno (la ola, la corriente, la mano de Moria), se ve el de quien se está siguiendo. */
function acto(v, f, t, ms) {
  for (const o of [mundo.chorro, mundo.ola, mundo.burbuja, ...mundo.domos, mundo.remolino, mundo.mano, ...mundo.dados, mundo.marca, ...mundo.flechas]) o.visible = false; for (const o of mundo.fantasmas) o.userData.lleva = false; mundo.bombas.forEach((b, k) => { const q = v.bombas?.[k]; b.visible = Boolean(q); if (q) { const c = punto(q.n); b.position.set(c.x + 0.45, c.y, c.z + 0.3); b.rotation.y = Math.sin(ms / 500 + k) * 0.3; } });
  const ya = new Set(), faltan = $("faltan"); let n = ""; if (["mar"].includes(v.phase) || v.muestra) for (const i of [f, ...v.players.map((_, j) => j).filter((j) => j !== f)]) { if (i < 0) continue; const q = actoDe(suyo(v, i), i, i === f, ya, t, ms); if (i === f) n = q; }
  const g = guys[f]; if (faltan.textContent !== String(n)) faltan.textContent = n; faltan.hidden = !n || !g; if (n && g) { const [x, y] = project(tmp.copy(g.root.position).add(V(0, TALLA * 3.1, 0))); faltan.style.setProperty("--at", `translate(${clamp(x, 30, innerWidth - 30)}px,${Math.max(techo() + 40, y)}px) translate(-50%,-100%)`); } rumbo(v, f);
}
function actoDe(v, i, es, ya, t, ms) {
  const e = t - v.at, g = guys[i], D = v.until - v.at, K = v.ef?.k, solo = (k) => !ya.has(k) && Boolean(ya.add(k)); let quedan = ""; if (v.phase === "listo" || quien(v) !== i) return quedan;
  if (g && g.root.visible) {
    const c = g.root.position, alto = TALLA * 2.55 + 0.75; if (es) { mundo.marca.visible = true; mundo.marca.position.set(g.at.x, g.at.y + 0.035, g.at.z); mundo.marca.scale.setScalar(0.72 + Math.sin(ms / 190) * 0.05); mundo.marca.material.color.set(color(i)); }
    if (v.phase === "tira") { const dos = v.mas === 2, lento = v.players[i].lento, k = Math.floor(ms / 75); const comparte = !es && mira.i >= 0 && !v.muestra && v.players[i].n === v.players[mira.i].n; if (!comparte) for (let d = 0; d < (dos ? 2 : 1); d++) mundo.ponDado(i * 2 + d, tmp.set(c.x + (dos ? (d ? 0.55 : -0.55) : 0), g.at.y + alto + Math.sin(ms / 300) * 0.06, c.z), 1 + ((k * (d ? 7 : 3)) % (lento ? 3 : 10)), { giro: ms / 420 + d, esc: es ? 0.8 : 0.46 }); }
    if (v.phase === "dado" && v.dado) { const k = clamp((e - 230) / 260), fin = clamp((e - 940) / 240); v.dado.v.forEach((n, d) => { if (d < 2 && fin < 1) mundo.ponDado(i * 2 + d, tmp.set(c.x + (v.dado.v.length > 1 ? (d ? 0.62 : -0.62) : 0), g.at.y + alto + Math.sin(clamp(e / 900) * PI) * 0.5, c.z), e < 230 ? 1 + Math.floor(ms / 50) % 10 : n, { giro: e < 230 ? ms / 200 : 0, esc: (0.8 + Math.sin(k * PI) * 0.5 + 0.25 * k) * (es ? 1 : 0.5) * (1 - fin) + 0.01 }); }); if (fin > 0.4) quedan = v.dado.n; }
    if (v.phase === "camina") { const j = Math.floor(e / PASO), antes = v.faltan + v.via.filter((n) => !["T", "P"].includes(nodo(n).t)).length; quedan = antes - v.via.slice(0, Math.min(v.via.length, j + 1)).filter((n) => !["T", "P"].includes(nodo(n).t)).length || ""; } else if (v.phase === "cruce" && v.faltan > 0 && !v.muestra) quedan = v.faltan;
    if (v.phase === "cruce" && es) v.op.ops.forEach((o, k) => { const f = mundo.flechas[k], b = punto(o.n); f.visible = true; f.position.set(b.x, b.y + 1.15 + Math.abs(Math.sin(ms / 240 + k)) * 0.25, b.z); });
    if (K === "sabaody" && v.phase === "evento" && solo("b")) { mundo.burbuja.visible = e < D * 0.8; mundo.burbuja.position.copy(c).setY(c.y + 0.75); mundo.burbuja.scale.setScalar(Math.max(0.01, brota(e / 500))); }
    if (K === "jaya" && v.phase === "evento" && solo("j")) { const a = v.players[i].mov ? punto(v.players[i].mov.de) : c, k = clamp((e - D * 0.24) / 500) * (1 - clamp((e - D * 0.74) / 500)); mundo.chorro.visible = k > 0.01; mundo.chorro.position.set(a.x, -0.4, a.z); mundo.chorro.scale.set(1 + Math.sin(ms / 60) * 0.06, Math.max(0.01, k * 8.5), 1); }
    if (K === "water" && v.phase === "evento" && solo("w")) { const k = (e - D * 0.2) / (D * 0.6); mundo.ola.visible = k > 0 && k < 1; mundo.ola.position.set(mix(17, -3, k), -0.6, -12.6); mundo.ola.scale.setScalar(Math.max(0.01, Math.sin(clamp(k) * PI) ** 0.5)); }
    if (K === "alabasta" && v.phase === "evento" && solo("a")) { const k = Math.sin(clamp(e / D) * PI) ** 0.4; mundo.remolino.visible = true; mundo.remolino.position.set(c.x + Math.sin(ms / 400) * 1.2 - 1.4, 0, c.z - 1.6); mundo.remolino.scale.setScalar(Math.max(0.01, k * 0.85)); }
    if (K === "thriller" && v.phase === "evento" && solo("t")) { const k = suave(e / 900) * (1 - suave((e - D + 500) / 500)); mundo.mano.visible = k > 0.01; mundo.mano.position.set(c.x, g.at.y + 0.04, c.z); mundo.mano.scale.setScalar(Math.max(0.01, k * 0.62)); }
    if (K === "u_room" && v.phase === "usa" && solo("r")) for (const [d, q] of [[0, i], [1, v.ef.a]].entries()) { const m = mundo.domos[d], w = guys[q[1]]; m.visible = true; m.position.copy(w.at).setY(w.at.y + 0.3); m.scale.setScalar(Math.max(0.01, brota(e / 500) * (1 - suave((e - D + 400) / 400)))); }
  }
  // Los fantasmas de Perona van por lo robado y se lo traen.
  if (v.phase === "roba" && v.ef && solo("f")) mundo.fantasmas.forEach((f, k) => { f.userData.lleva = true; const a = mundo.nicho.clone().setY(1.6), b = guys[v.ef.a].at.clone().setY(guys[v.ef.a].at.y + 1.4), q = guys[i].at.clone().setY(guys[i].at.y + 1.4), z = (e - k * 110) / D; z < 0.45 ? f.position.lerpVectors(a, b, suave(z / 0.45)) : f.position.lerpVectors(b, q, suave((z - 0.45) / 0.45)); f.position.y += Math.sin(ms / 160 + k * 2) * 0.25 + Math.sin(clamp(z) * PI) * 1.2; f.position.x += (k - 1) * 0.5; f.rotation.y = Math.sin(ms / 200 + k); });
  return quedan;
}
/** Hacia dónde queda el Poneglyph más cercano, si no se ve: una flecha en la orilla con cuántos pasos faltan. Solo mientras alguien tira, camina o escoge camino. */
function rumbo(v, f) {
  const a = $("rumbo"), q = f >= 0 ? suyo(v, f) : null, on = q && !v.muestra && !ended && !verMapa && ["tira", "dado", "camina", "cruce", "tienda", "perona", "listo"].includes(q.phase) && view && view.w < 20; let n = null; if (on) n = v.pon.slice().sort((x, y) => pasos(v.players[f].n, x) - pasos(v.players[f].n, y))[0];
  if (n === null) return void (a.hidden = true); const [x, y] = project(punto(n).add(V(0, 1, 0))), ar = techo() + 34, ab = suelo() - 34, iz = ancha() && !$("van").hidden ? $("van").getBoundingClientRect().right + 34 : 34, de = innerWidth - 34; if (x > iz - 20 && x < de + 20 && y > ar - 10 && y < ab + 20) return void (a.hidden = true);
  const cx = (iz + de) / 2, cy = (ar + ab) / 2, dx = x - cx, dy = y - cy, k = Math.min((de - cx) / Math.max(1, Math.abs(dx)), (ab - cy) / Math.max(1, Math.abs(dy))), m = String(pasos(v.players[f].n, n)); a.hidden = false; a.style.setProperty("--at", `translate(${cx + dx * k}px,${cy + dy * k}px) translate(-50%,-50%)`); a.style.setProperty("--g", `${Math.atan2(dy, dx)}rad`); if (a.lastChild.textContent !== m) a.lastChild.textContent = m;
}
/** Lo que pasa una sola vez: se ve y se oye. */
function novedades(v, f, t) {
  const e = t - v.at, k = v.k, cab = (q) => guys[q].root.position.clone().add(V(0, 1.7, 0));
  if (v.phase === "ronda" && al(`${k}r`, e)) { audio.efecto("ronda"); big(T(`Ronda ${v.ronda}`, `Round ${v.ronda}`), 1.7); } if (v.phase === "nuevo" && al(`${k}n`, e)) { audio.efecto("nuevo"); shake = 1; entra.destello("#ffb04a", 0.5); big(T("¡El Nuevo Mundo!", "The New World!"), 3.6); }
  if (v.phase === "muda") v.ef.l.forEach(([, a], x) => { if (al(`${k}a${x}`, e, 1100 + x * REGLAS.T.otra, 900)) { audio.efecto("aparece"); const b = punto(a); brillos(b.clone().setY(b.y + 1.4), 30, ["#ffffff", "#ffe89a"], { up: 4, spread: 2.6, size: 0.4, life: 1 }); } });
  if (v.phase === "mar" && !v.muestra && al(`z${v.ronda}`, e, 0, 900)) { audio.efecto("turno"); if (propio() >= 0) { navigator.vibrate?.([30, 50, 30]); big(T("¡A navegar!", "Set sail!"), 1.1); } }
  if (v.phase === "mar" || v.muestra) v.players.forEach((_, i) => { const q = suyo(v, i); if (q.phase !== "listo" && quien(q) === i) novedad(q, i, i === f, t); });
  if (v.phase === "reparte" && al(`${k}r`, e, 350, 1500)) { let m = 0; v.ef.l.forEach((q, j) => { if (q > 0) { m = Math.max(m, q); mundo.monedas(guys[j].at.clone().add(V(0, 4, 0)), () => guys[j].at.clone().setY(guys[j].at.y + 1), q, { alto: 0.2, gap: 0.1 }); } }); audio.efecto("oro", m); }
  if ((v.phase === "elige" || v.phase === "sortea") && al(`${k}z`, e)) audio.efecto("llama"); if (v.phase === "sortea" && al(`${k}y`, e, 1700)) audio.efecto("objeto");
  if (v.phase === "cuenta") { if (al(`${k}1`, e)) { audio.efecto("nuevo"); big(T("¡Fin de la ruta!", "End of the route!"), 1.8); } if (v.extra.length && al(`${k}2`, e, 2200)) { audio.efecto("poneglyph"); for (const q of v.extra) { pop("+1 ◆", cab(q).add(V(0, 0.5, 0)), "oro"); brillos(cab(q), 24, ["#ffffff", "#8fc4ff", "#ffe89a"], { up: 5, spread: 3, size: 0.4, life: 1.2 }); } } if (al(`${k}3`, e, 5600)) audio.efecto("redoble"); if (al(`${k}4`, e, 8400)) audio.efecto("redoble"); }
}
/** Lo de una persona. De quien no se está siguiendo se ve, pero no suena ni sacude la pantalla (salvo que te lo haga a ti). */
function novedad(v, i, es, t) {
  const e = t - v.at, k = v.k, g = guys[i], yo = v.muestra ? -1 : propio(), p0 = () => g.root.position.clone().add(V(0, 1.2, 0)), cab = (q) => guys[q].root.position.clone().add(V(0, 1.7, 0)), D = v.until - v.at, K = v.ef?.k;
  const aMi = yo >= 0 && i !== yo && (v.ef?.a === yo || v.ef?.l?.[yo] > 0 || v.ef?.de === yo), son = (...x) => (es || aMi) && audio.efecto(...x), pop = (a, b, c = "", d) => letrero(a, b, es || aMi ? c : `${c === "malo" ? "rojo" : ""} chico`, d), golpe = (n) => (es || aMi) && (shake = Math.max(shake, n));
  if (v.phase === "tira" && es && al(`${k}.${Math.floor(e / 150)}`, 0, 0)) audio.efecto("gira", Math.floor(e / 150));
  if (v.phase === "dado" && al(`${k}d`, e, 230)) { son("dado"); mundo.dibujo("pum", cab(i).add(V(0, 0.8, 0)), { de: 0.6, a: 2.4, vida: 0.3 }); if (v.dado?.par && es) { big(T("¡Dobles! +10", "Doubles! +10"), 1.1); son("oro", 8); } if (i === yo) navigator.vibrate?.(25); }
  if (v.phase === "camina") v.via.forEach((n, j) => { if (al(`${k}p${j}`, e, (j + 1) * PASO - 40)) { son("paso", j); const a = punto(n); mundo.dibujo("humo", a.clone().add(V(0, 0.1, 0.3)), { de: 0.25, a: 0.7, vida: 0.3, alpha: 0.7 }); } });
  if (v.phase === "compra") {
    if (al(`${k}c`, e, 150)) { const n = nodo(v.ef.n), s = punto(v.ef.n).add(V(n.x > 0 ? -1.2 : 1.2, 1.1, -1.15)); mundo.monedas(p0(), s, 12, { gap: 0.05, vida: 0.5 }); son("oro", 8); }
    if (al(`${k}l`, e, 850)) { if (es || i === yo) { audio.efecto("poneglyph"); big(T("¡Poneglyph!", "Poneglyph!"), 1.5); entra.destello("#bfe0ff", 0.4); } brillos(cab(i), es ? 40 : 18, ["#ffffff", "#8fc4ff", "#ffe89a"], { up: 5, spread: 3.4, size: 0.4, life: 1.2 }); if (i === yo) navigator.vibrate?.([40, 50, 40, 50, 90]); pop("+1 ◆", cab(i).add(V(0, 0.6, 0)), i === yo ? "yo" : "", color(i)); }
  }
  if (v.phase === "cae" && al(`${k}v`, e)) {
    if (K === "mas") { mundo.monedas(g.at.clone().add(V(0, 3.4, 0)), p0, v.ef.v, { alto: 0.2 }); son("oro", v.ef.v); pop(`+${v.ef.v}`, cab(i), i === yo ? "yo" : "", color(i)); } if (K === "menos") { mundo.monedas(p0(), g.at.clone().add(V(1.6, 0.3, 1.2)), v.ef.v, { alto: 1.2 }); son("menos"); pop(v.ef.v ? `−${v.ef.v}` : T("¡Uf! No traías nada", "Phew! You had nothing"), cab(i), v.ef.v ? "malo" : "", color(i)); }
    if (K === "cofre") { son("cofre"); mundo.lanza("estrella", p0(), 9, { size: 0.3, colores: ["#ffc93c", "#ffffff"] }); pop(`${OBJ[v.ef.o][0]} ${OBJ[v.ef.o][1]}`, cab(i), "ole"); }
    if (K === "bomba") { son("pum"); golpe(1.4); mundo.dibujo("pum", p0(), { de: 0.8, a: 4.6, vida: 0.45 }); mundo.lanza("humo", p0(), 8, { size: 0.9, spread: 3, colores: ["#3a3446", "#8a8496"], cae: 1 }); g.salta = 1; pop(`−${v.ef.v}`, cab(i), "malo"); if (v.ef.v) mundo.monedas(p0(), () => guys[v.ef.de].at.clone().setY(1), v.ef.v, { vida: 1.1, alto: 3 }); }
  }
  if (v.phase === "compro" && al(`${k}w`, e)) { son("objeto"); pop(`${OBJ[v.ef.o][0]} ${OBJ[v.ef.o][1]}`, cab(i), "ole"); mundo.monedas(p0(), mundo.puestos.find((q) => q.n === v.players[i].n)?.p.clone().setY(0.9) ?? p0(), 5, { vida: 0.5, alto: 0.6 }); }
  if (v.phase === "roba") { if (al(`${k}f`, e)) son("fantasma"); if (al(`${k}g`, e, D * 0.42)) { pop(v.ef.q === "pon" ? "−1 ◆" : `−${v.ef.v}`, cab(v.ef.a), "malo"); if (v.ef.a === yo) navigator.vibrate?.([80, 40, 80]); } if (al(`${k}h`, e, D * 0.8)) { son(v.ef.q === "pon" ? "poneglyph" : "oro", v.ef.v); pop(v.ef.q === "pon" ? "+1 ◆" : `+${v.ef.v}`, cab(i), "yo", color(i)); } }
  if (v.phase === "usa") { if (al(`${k}u`, e)) { const o = K.slice(2); pop(`${OBJ[o][0]} ${OBJ[o][1]}`, cab(i), "ole"); son({ doble: "objeto", lento: "rayo", bomba: "objeto", room: "room", burst: "vuela" }[o] ?? "objeto"); if (o === "burst") { golpe(0.8); mundo.lanza("humo", g.at.clone(), 10, { size: 1, spread: 3, cae: 0.5 }); } if (v.ef.a === yo) navigator.vibrate?.([60, 40, 60]); } if (K === "u_lento" && al(`${k}b`, e, 500)) for (let q = 0; q < 4; q++) mundo.dibujo("aro", guys[v.ef.a].at.clone().add(V(0, 0.8 + q * 0.2, 0)), { de: 2.6, a: 0.6, vida: 0.5 + q * 0.16, color: "#ffb0d0" }); if (K === "u_bomba" && al(`${k}c`, e, 300)) mundo.dibujo("humo", g.at.clone().add(V(0.4, 0.4, 0.4)), { de: 0.4, a: 1.3, vida: 0.4 }); }
  if (v.phase === "evento") {
    if (al(`${k}e`, e)) { son({ drum: "nieve", alabasta: "arena", jaya: "agua", water: "agua", thriller: "sombra", sabaody: "burbuja", cielo: "campana", garden: "pum", marineford: "pum", cabo: "agua" }[K]); if (["jaya", "water", "alabasta", "garden", "marineford"].includes(K)) golpe(1); if (["garden", "marineford"].includes(K)) for (let q = 0; q < 3; q++) setTimeout(() => mundo.dibujo("pum", cab(i).add(V(q - 1, 1.2 + (q % 2) * 0.6, -1)), { de: 0.5, a: 2.6, vida: 0.35 }), q * 190); if (K === "cabo") mundo.lanza("gota", p0(), 12, { size: 0.35, spread: 3, colores: ["#bfe9ff", "#ffffff"] }); if (v.ef.otra && es) big(T("¡Otra vez!", "Roll again!"), 1.4); if (K === "cielo") mundo.campana.rotation.z = 0.5; } if (K === "cielo" && e < 2200) mundo.campana.rotation.z = Math.sin(e / 190) * 0.42 * (1 - e / 2400);
    if (K === "drum" && e < 2600 && al(`${k}c${Math.floor(e / 110)}`, 0)) mundo.dibujo("copo", g.at.clone().add(V((Math.random() - 0.5) * 5, 3.6, (Math.random() - 0.5) * 2)), { de: 0.24, a: 0.3, vida: 1.5, gira: 1, v: V(0.3, -2.2, 0) });
    if (al(`${k}o`, e, D * 0.5)) { if (K === "alabasta") v.ef.l.forEach((q, j) => { if (q) { mundo.monedas(guys[j].at.clone().setY(guys[j].at.y + 1), p0, q, { vida: 1, alto: 3 }); pop(`−${q}`, cab(j), "malo"); } }); if (["garden", "marineford"].includes(K) && v.ef.a !== undefined && v.ef.v) { const roba = v.ef.v > 0, q = v.ef.a; mundo.monedas(roba ? guys[q].at.clone().setY(guys[q].at.y + 1) : p0(), roba ? p0 : () => guys[q].at.clone().setY(guys[q].at.y + 1), Math.abs(v.ef.v), { vida: 1, alto: 3 }); pop(`${roba ? "−" : "+"}${Math.abs(v.ef.v)}`, cab(q), roba ? "malo" : "", color(q)); if (!roba) { pop(`−${-v.ef.v}`, cab(i), "malo"); son("menos"); } } if (v.ef.v > 0 && K !== "thriller") { if (!["alabasta", "garden", "marineford"].includes(K) || (K === "garden" && v.ef.a === undefined)) mundo.monedas(g.at.clone().add(V(0, 3.4, 0)), p0, v.ef.v, { alto: 0.3 }); son("oro", v.ef.v); pop(`+${v.ef.v}${v.ef.o ? ` ${OBJ[v.ef.o][0]}` : ""}`, cab(i).add(V(0, 0.5, 0)), i === yo ? "yo" : "", color(i)); } if (K === "thriller" && v.ef.v) pop(`−${v.ef.v}`, cab(i), "malo"); }
  }
  if (v.phase === "reta" && al(`${k}q`, e)) son("reto"); if (v.phase === "cae" && K === "reto" && al(`${k}q`, e)) { son("reto"); pop(T("¡Duelo!", "Duel!"), cab(v.ef.a), "ole"); if (v.ef.a === yo) { navigator.vibrate?.([80, 40, 80]); big(T("¡Te retaron!", "You've been challenged!"), 1.5); } }
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V();
function toma(v, t) {
  const W = innerWidth, H = innerHeight, w = ancha(), r = $("panel"), pnl = !r.hidden && r.getBoundingClientRect();
  if (ended) return { x: FINAL.x, y: 1.95, z: FINAL.z, w: w ? 11 : 8.4, h: w ? 6.4 : 6.9, tilt: 0.2, dist: 24, yaw: 0, e: 9, top: w ? 20 : 30, bottom: pnl && !w ? H - pnl.top + 20 : 20, left: 0, right: w && pnl ? W - pnl.left : 0 };
  const todo = { x: 0, y: 0, z: -2.6, w: w ? 56 : 44, h: 44, tilt: 1, dist: 80, yaw: 0, e: 4 }, libre = { top: techo() + 6, bottom: Math.max(8, H - suelo() + 6), left: w && !$("van").hidden ? $("van").getBoundingClientRect().right + 6 : 0, right: w && (!$("haz").hidden || !$("gano").hidden) ? Math.min(W * (H < 480 ? 0.5 : 0.36), 420) : 0 };
  if (u !== null && u < E.muestra) { const l = entra.libre; if (u < E.roger) { const q = calm ? 0.5 : paso(u, 0, E.roger); return { ...todo, z: mix(4, -2.6, q), w: mix(w ? 30 : 20, w ? 54 : 40, q), h: mix(24, 42, q), tilt: mix(0.42, 0.95, q), yaw: calm ? 0 : mix(-0.9, 0.12, q), corte: true, ...l }; } const m = u - E.roger, q = calm ? 1 : suave(m / 2600); return { x: FINAL.x, y: 3.7, z: FINAL.z, w: mix(7, 5, q), h: mix(6.4, 5, q), tilt: 0.1, yaw: calm ? 0 : mix(-0.35, 0.08, q), dist: 20, corte: true, ...l }; }
  if (!v) { const a = calm ? 0 : Math.sin(performance.now() / 9000) * 0.12; return { x: 0, y: 0.8, z: 14.9, w: w ? 13 : 8.4, h: w ? 7.6 : 8.6, tilt: 0.62, dist: 40, yaw: a, e: 3, ...libre }; }
  if (v.phase === "cuenta") { const m = (t - v.at) / 1000; return { x: FINAL.x, y: 1.9, z: FINAL.z, w: Math.max(guys.length * 1.3, mix(w ? 13 : 9.6, w ? 11 : 8.6, clamp(m / 9))), h: 6.4, tilt: 0.24, dist: 26, yaw: 0, e: 3, corte: m < 0.2, ...libre, left: 0 }; }
  const i = quien(v), ve = (p, an = 1, al2 = 1, ti = 0.7) => ({ x: p.x, y: p.y + 0.8, z: p.z - 0.3, w: (w ? 11.5 : 7.5) * an, h: (w ? 7.4 : 8) * al2, tilt: ti, dist: 42, yaw: 0, e: 5, ...libre });
  if (verMapa && !v.muestra) return { ...todo, e: 7, ...libre }; if (["ronda", "nuevo", "reparte", "elige", "sortea", "anuncia", "nada", "podio", "juego"].includes(v.phase)) return { ...todo, ...libre, yaw: calm ? 0 : Math.sin(performance.now() / 8000) * 0.05 }; if (v.phase === "muda") { const l = v.ef.l, x = Math.min(l.length - 1, Math.floor(Math.max(0, t - v.at - 200) / REGLAS.T.otra)), p = punto(t - v.at < 420 ? l[0][0] : l[x][1]); return { ...ve(p, 1.3, 1.1), e: 5 }; } if (i < 0 || !guys[i]) return { ...todo, ...libre };
  const e = t - v.at, g = guys[i]; if (v.phase === "evento" && v.ef.k === "water") return ve(V(7.6, 0, -12.8), 1.9, 1.5); if (v.phase === "evento" && v.ef.k === "cielo") return ve(V(2, 3.6, -22.6), 1.15, 1.1, 0.55); if (v.phase === "roba") return ve((e < (v.until - v.at) * 0.5 ? guys[v.ef.a] : g).at, 1.2, 1.1); if (v.phase === "usa" && v.ef.k === "u_lento" && e > 450) return ve(guys[v.ef.a].at);
  if (v.phase === "cruce") { const a = punto(v.op.ops[0].n), b = punto(v.op.ops[1].n); return ve(V((g.at.x + a.x + b.x) / 3, (g.at.y + a.y + b.y) / 3, (g.at.z + a.z + b.z) / 3), 1.25, 1.05); } return { ...ve(g.at, v.phase === "tira" ? 1.04 : 1.16), e: v.phase === "camina" ? 7 : 5 };
}
function frameCamera(v, t, dt) {
  const goal = toma(v, t), { e = 9, corte } = goal; delete goal.e; delete goal.corte; if (corte || !view || view.corte || (view.x - goal.x) ** 2 + (view.z - goal.z) ** 2 > 1600) view = { ...goal }; else { const q = 1 - Math.exp(-e * dt); for (const k in goal) view[k] = view[k] == null ? goal[k] : view[k] + (goal[k] - view[k]) * q; } view.corte = corte;
  shake = Math.max(0, shake - dt * 2.4); const q = calm ? 0 : Math.min(2.2, shake * shake) * 0.09 * (view.w / 7), ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(innerWidth, innerHeight, v); pintaGlobos();
}
/** Los nombres a los pies de cada quien, sin encimarse. De lejos (todo el mapa) se quedan, chiquitos. */
function etiquetas(W, H, v) {
  const oculta = u !== null && u < E.muestra, puestos = [], lejos = view.w > 20, piso = suelo(); document.body.classList.toggle("lejos", lejos); const act = v ? quien(v) : -1;
  const orden = tags.map((_, i) => i).sort((a, b) => (b === act) - (a === act) || (guys[a]?.at.z ?? 0) - (guys[b]?.at.z ?? 0));
  for (const i of orden) { const g = tags[i], w = guys[i]; g.hidden = oculta || !w.root.visible || (!$("cartas").hidden && !ended); if (g.hidden) continue; g.classList.toggle("mini", (lejos || guys.length > 4) && i !== act && !ended); g.classList.toggle("turno", i === act && !v?.muestra && !ended && v?.phase !== "cuenta"); if (ended) { if (!w.podio) { g.hidden = true; continue; } const [x, y] = project(tmp.copy(w.podio).add(V(0, 0, 0.5))), q = enPodio(g, x, y); if (q) puestos.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight }); continue; }
    const alto = !v && w.arriba, [x, y0] = project(tmp.copy(w.at).add(alto ? V(0, 1.85, 0) : V(0, -0.02, 0.42))), y = alto ? y0 - g.offsetHeight : y0; /* la fila de atrás, arriba de su sombrero: abajo le taparía la cara a la de adelante */ if (x < -20 || x > W + 20 || y < techo() - 30 || y > H + 20) { g.hidden = true; continue; } const a = g.offsetWidth; puestos.push({ g, x: clamp(x, a / 2 + 3, W - a / 2 - 3), y: Math.min(y, piso - g.offsetHeight - 3), w: a, h: g.offsetHeight }); }
  puestos.forEach((q, k) => { for (let n = 0; n < 8; n++) { const o = puestos.slice(0, k).find((r) => Math.abs(r.x - q.x) < (r.w + q.w) / 2 + 2 && q.y < r.y + r.h + 2 && r.y < q.y + q.h + 2); if (!o) break; q.y = o.y + o.h + 3; } q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`); });
}

// ---------- Lo que se lee ----------
let musica = ""; const pista = (m) => { if (musica !== m) audio.ponte((musica = m)); };
/** Lo que hace cada isla. `m` = me pasó a mí; `A` = a quién. */
const EVENTO = {
  drum: (m, A) => [m ? T("¡Chopper te atiende!", "Chopper patches you up!") : T(`¡Chopper atiende a ${A}!`, `Chopper patches ${A} up!`), T("Un objeto y oro", "An item and gold")],
  alabasta: (m, A) => [T("¡Tormenta de arena!", "Sandstorm!"), m ? T("Todos pierden oro… y te cae a ti", "Everyone loses gold… to you") : T(`Todos pierden oro… y le cae a ${A}`, `Everyone loses gold… to ${A}`)],
  jaya: () => [T("¡La corriente que sube!", "The Knock-Up Stream!"), T("¡Directo a Skypiea!", "Straight to Skypiea!")],
  water: () => [T("¡Aqua Laguna!", "Aqua Laguna!"), T("Se lleva a quien esté parado en Water 7", "It sweeps everyone in Water 7 away")],
  thriller: (m, A) => [m ? T("¡Moria te quitó la sombra!", "Moria took your shadow!") : T(`¡Moria le quitó la sombra a ${A}!`, `Moria took ${A}'s shadow!`), m ? T("Tu siguiente dado: solo del 1 al 3", "Your next roll: only 1 to 3") : T("Su siguiente dado: solo del 1 al 3", "Their next roll: only 1 to 3")],
  sabaody: (m) => [T("¡Una burbuja!", "A bubble!"), m ? T("Avanzas cinco casillas", "You float five spaces ahead") : T("Avanza cinco casillas", "Floats five spaces ahead")],
  garden: (m, A, ef, yo) => [T("¡Dorry y Brogy cobran!", "Dorry and Brogy collect!"), ef.a === undefined ? T("Nadie más trae: los gigantes ponen", "Nobody else has any: the giants pay") : ef.a === yo ? T(`Vas ganando: le pagas ${ef.v} a ${A}`, `You're in the lead: you pay ${A} ${ef.v}`) : T(`${arroba(ef.a)} va ganando y le paga ${ef.v} a ${m ? "ti" : A}`, `${arroba(ef.a)} is in the lead and pays ${m ? "you" : A} ${ef.v}`).replace("le paga", m ? "te paga" : "le paga").replace(" a ti", "")],
  marineford: (m, A, ef, yo) => [T("¡La guerra de Marineford!", "The war of Marineford!"), ef.a === yo ? T(`${A} y tú se parten el oro a la mitad`, `You and ${A} split your gold in half`) : m ? T(`${arroba(ef.a)} y tú se parten el oro a la mitad`, `You and ${arroba(ef.a)} split your gold in half`) : T(`${A} y ${arroba(ef.a)} se parten el oro a la mitad`, `${A} and ${arroba(ef.a)} split their gold in half`)],
  cabo: (m, A, ef) => [T("¡Laboon te empuja!", "Laboon gives a push!").replace("te empuja", m ? "te empuja" : `empuja a ${A}`), ef.otra ? (m ? T("Tiras otra vez", "You roll again") : T("Tira otra vez", "Rolls again")) : T("Y deja oro en la playa", "And leaves gold on the beach")],
  cielo: () => [T("¡La campana de oro!", "The golden bell!"), T("Se oye hasta Jaya", "They hear it down in Jaya")],
};
function script(v, t) {
  const r = $("reloj"), corre = v && !ended && !paused() && u === null && ["tira", "cruce", "tienda", "perona", "reta", "elige"].includes(v.phase); r.hidden = !corre; if (corre) { const f = clamp((v.until - t) / (v.until - v.at)); r.firstChild.style.transform = `scaleX(${f.toFixed(4)})`; r.classList.toggle("ya", f < 0.3); }
  $("mapa").hidden = !v || MIRA || ended || Boolean(v.muestra) || u !== null; if (!v || ended) { if (!v && u === null && !ended) pista("mar"); else if (u !== null) { pista("mar"); say(""); } return; } if (paused()) return say(T("Pausa", "Paused"), "");
  if (v.phase === "intro") { const m = u - E.muestra; pista("mar"); return m < 0 ? say("") : m < 3500 ? say(T("Todos tiran y navegan a la vez", "Everyone rolls and sails at once"), m > 1500 ? T("Cada casilla hace algo", "Every space does something") : "") : m < 6900 ? say(T(`Con ${PRECIO} de oro lees un Poneglyph`, `${PRECIO} gold reads a Poneglyph`), m > 6000 ? T("Luego aparece en otra isla", "Then it shows up on another island") : "") : say(T("Y cada ronda, ¡un juego!", "And every round, a game!"), T("Ganarlo da oro. Gana quien junte más Poneglyphs", "Winning it earns gold. Most Poneglyphs wins")); }
  const yo = propio(), i = quien(v), mio = i === yo && yo >= 0, p = v.players[i], A = i >= 0 ? arroba(i) : "", ef = v.ef, x2 = REGLAS.doble(v), ronda = T(`Ronda ${v.ronda} de ${v.rondas}`, `Round ${v.ronda} of ${v.rondas}`) + (x2 ? T(" · oro doble", " · double gold") : ""); pista(["elige", "sortea", "cruce", "perona", "reta"].includes(v.phase) ? "intriga" : x2 || v.phase === "nuevo" ? "nuevo" : v.phase === "reparte" ? "fiesta" : v.phase === "cuenta" ? "intriga" : "mar");
  const V1 = (a, b, c, d, s = "") => say(mio ? T(a, c) : T(b, d), mio ? s : "");
  switch (v.phase) {
    case "ronda": return say(ronda, v.ronda === v.rondas ? T("¡La última!", "The last one!") : ""); case "nuevo": return say(T("Desde aquí, todo el oro vale doble", "From here on, all gold counts double"));
    case "muda": return say(T(`El Poneglyph ahora está en ${ef.l.map((q) => isla(nodo(q[1]).isla)).join(T(" y en ", " and in "))}`, `The Poneglyph is now in ${ef.l.map((q) => isla(nodo(q[1]).isla)).join(" and in ")}`)); case "llevado": return say(v.players[i].mov?.c === "room" ? T("¡Room! Te cambiaron de lugar", "Room! You got swapped").replace("Te cambiaron", mio ? "Te cambiaron" : "Cambio") : T("¡Aqua Laguna!", "Aqua Laguna!"), ronda); case "listo": return say(yo >= 0 ? T("¡Listo! Esperando a los demás", "Done! Waiting for the rest") : ronda);
    case "tira": {
      if (!mio) return say(MIRA ? T("¡Todos tiran a la vez!", "Everyone rolls at once!") : T(`${A} va a tirar`, `${A} is about to roll`), ronda); const f = REGLAS.faltaPara(v, p.n), d = PRECIO - p.oro, falta = d === 1 ? T("te falta 1 de oro", "you need 1 more gold") : T(`te faltan ${d} de oro`, `you need ${d} more gold`);
      return say(T("¡Tira el dado!", "Roll the dice!"), p.lento ? T("Solo puede salirte del 1 al 3", "You can only roll 1 to 3") : d > 0 ? (f ? T(`Poneglyph a ${f} · ${falta}`, `Poneglyph ${f} away · ${falta}`) : T(`Aquí hay un Poneglyph: ${falta}`, `There's a Poneglyph here: ${falta}`)) : T(`Poneglyph a ${f} pasos`, `Poneglyph ${f} steps away`));
    }
    case "dado": return say(mio ? T(`¡Te salió ${v.dado.n}!`, `You rolled ${v.dado.n}!`) : T(`A ${A} le salió ${v.dado.n}`, `${A} rolled ${v.dado.n}`), v.dado.par ? T("¡Dobles! +10 de oro", "Doubles! +10 gold") : ""); case "camina": return say(isla(nodo(v.via[clamp(Math.floor((t - v.at) / PASO), 0, v.via.length - 1)] ?? p.n).isla), ronda);
    case "cruce": return V1("¿Por dónde te vas?", `${A} escoge el camino`, "Which way?", `${A} is choosing a path`); case "tienda": return V1("La tienda de Nami", `${A} está comprando`, "Nami's shop", `${A} is shopping`, T(`Traes ${p.oro} de oro`, `You have ${p.oro} gold`)); case "perona": return V1("¿A quién le robas?", `${A} escoge a quién robarle…`, "Steal from whom?", `${A} is choosing a victim…`, T(`Perona lo trae · Traes ${p.oro} de oro`, `Perona fetches it · You have ${p.oro} gold`)); case "reta": return V1("¡Duelo! ¿A quién retas?", `${A} va a retar a alguien…`, "Duel! Who do you challenge?", `${A} is picking a rival…`);
    case "compra": return say(mio ? T("¡Leíste un Poneglyph!", "You read a Poneglyph!") : T(`¡${A} leyó un Poneglyph!`, `${A} read a Poneglyph!`), mio ? T(`Ya llevas ${p.pon}`, `That makes ${p.pon}`) : T(`Ya lleva ${p.pon}`, `That makes ${p.pon}`));
    case "compro": return say(OBJ[ef.o][1], OBJ[ef.o][2]); case "roba": return say(mio ? T(`Le robaste a ${arroba(ef.a)}`, `You stole from ${arroba(ef.a)}`) : ef.a === yo ? T(`¡${A} te robó!`, `${A} stole from you!`) : T(`${A} le robó a ${arroba(ef.a)}`, `${A} stole from ${arroba(ef.a)}`), ef.q === "pon" ? T("¡Un Poneglyph!", "A Poneglyph!") : T(`${ef.v} de oro`, `${ef.v} gold`));
    case "usa": { const o = ef.k.slice(2); return say(`${OBJ[o][0]} ${OBJ[o][1]}`, ef.a !== undefined ? T(`${A} contra ${arroba(ef.a)}`, `${A} on ${arroba(ef.a)}`) : OBJ[o][2]); }
    case "cae": if (ef.k === "bomba") return say(T("¡La bomba de Buggy!", "Buggy's bomb!"), T(`Era de ${arroba(ef.de)}: se queda con ${ef.v}`, `It was ${arroba(ef.de)}'s: they take ${ef.v}`)); if (ef.k === "reto") return say(ef.a === yo ? T(`¡${A} te retó!`, `${A} challenged you!`) : mio ? T(`Retaste a ${arroba(ef.a)}`, `You challenged ${arroba(ef.a)}`) : T(`${A} retó a ${arroba(ef.a)}`, `${A} challenged ${arroba(ef.a)}`), T("El duelo es cuando todos acaben", "The duel starts when everyone's done")); if (ef.k === "cofre") return say(T("¡Un cofre!", "A chest!"), OBJ[ef.o][1]); return ef.k === "menos" ? say(T("¡La Marina!", "Marines!"), ef.v ? T(`Pierde ${ef.v} de oro`, `Loses ${ef.v} gold`).replace("Pierde", mio ? "Pierdes" : "Pierde") : T("No traía oro", "No gold to lose").replace("traía", mio ? "traías" : "traía")) : say(T(`+${ef.v} de oro`, `+${ef.v} gold`), ""); case "evento": return say(...EVENTO[ef.k](mio, A, ef, yo));
    case "elige": return say(v.op.i === yo && yo >= 0 ? T("¡Escoge a qué jugamos!", "Pick the game!") : T(`${arroba(v.op.i)} escoge el juego`, `${arroba(v.op.i)} picks the game`), T("Escoge quien va en último lugar", "Last place gets to choose")); case "sortea": return say(T("¿A qué jugamos?", "What will we play?"), ronda);
    case "reparte": return say(v.ef.k === "duelo" ? T("¡Se acabó el duelo!", "The duel is over!") : T("¡A repartir el oro!", "Time for the gold!"), ronda);
    case "cuenta": { const m = (t - v.at) / 1000, l = REGLAS.orden(v); return m < 2.1 ? say("") : m < 5.4 && v.extra.length ? say(T("Quien ganó más juegos", "Most games won"), `${v.extra.map((q) => arroba(q)).join(" · ")} · +1 Poneglyph`) : m < 8.4 ? say(T("Roger ya contó los Poneglyphs…", "Roger has counted the Poneglyphs…"), l.length > 2 ? T(`En tercer lugar: ${arroba(l[2])}`, `In third place: ${arroba(l[2])}`) : "") : say(T("Y el Rey de los Piratas es…", "And the Pirate King is…"), ""); }
  }
}
function loop(ms) { const dt = Math.min(0.05, Math.max(0, (ms - last) / 1000)); last = ms; requestAnimationFrame(loop); if (!room || !crew || !npc.roger) return; if (suelta) { if (caja && playing()) { const l = $("listos"), v = room.view, n = v.listos?.length ?? 0; if (l && v.phase === "anuncia") { const s = caja.lista || MIRA ? (n < v.players.length ? T(`Cargando… ${n}/${v.players.length}`, `Loading… ${n}/${v.players.length}`) : faltaVoto(v) ? T("Faltan apuestas…", "Waiting for picks…") : T("¡Listos!", "Ready!")) : T("Cargando…", "Loading…"); if (l.textContent !== s) l.textContent = s; } } return; } cuadro(ms, dt); }
function cuadro(ms, dt) {
  const t = now(), v0 = playing() ? room.view : null; if (v0?.juego && ["juego", "podio"].includes(v0.phase)) return; entrada(v0, t); const m = u === null ? null : u - E.muestra, v = u !== null ? (m >= 0 ? guion(m, t, v0) : null) : v0; tabla(u === null ? v0 : null); pintaHaz(u === null ? v0 : null); pintaCartas(u === null ? v0 : null, m); pintaGano(u === null ? v0 : null);
  const f = v && !ended ? foco(v, t) : -1, vf = f >= 0 ? suyo(v, f) : v; script(v0 && v ? { ...vf, phase: u !== null ? "intro" : vf.phase } : null, t);
  const q = paused() ? 0 : dt, nw = v0 && u === null && (REGLAS.doble(v0) || v0.phase === "cuenta") ? 1 : 0; mundo.nuevo.value += (nw - mundo.nuevo.value) * Math.min(1, dt * 0.9); mundo.sun.color.setRGB(1, mix(0.94, 0.78, mundo.nuevo.value), mix(0.85, 0.5, mundo.nuevo.value)); mundo.trono.visible = ended || v?.phase === "cuenta" || (u !== null && u >= E.roger && u < E.muestra); mundo.trono.position.copy(FINAL);
  if (v && !ended) { gente(v, f, t, ms, q); acto(v, f, t, ms); if (!paused()) novedades(v, f, t); } else if (ended) { $("rumbo").hidden = true; mundo.bombas.forEach((b) => (b.visible = false)); for (const c of [...mundo.piedras.map((p) => p.g), ...mundo.podium]) c.visible = false; guys.forEach((g, i) => { if (!g.podio) return; g.root.visible = true; g.sombra.visible = false; g.root.position.copy(g.podio).setY(g.podio.y + (i === (room.places ?? [])[0]?.seat ? Math.abs(Math.sin(ms / 240)) * 0.16 : 0)); g.at.copy(g.podio); g.root.scale.setScalar(0.72); g.root.rotation.set(0, 0, 0); g.update(dt); }); }
  else if (u !== null) guys.forEach((g) => (g.root.visible = g.sombra.visible = false)); else esperan(ms, dt);
  personajes(ended ? { phase: "cuenta", at: 0 } : v, t, ms, q); frameCamera(vf, t, dt); mundo.mueve(q, ms); stage.pintar(dt); vivo = true;
}
/** Mientras llegan los demás: todos en la salida, brincando si quieren. */
function esperan(ms, dt) { const n = guys.length, cab = Math.min(n, 4), f = Math.ceil(n / cab); guys.forEach((g, i) => { const fi = Math.floor(i / cab), en = fi === f - 1 ? n - fi * cab : cab; g.salta = Math.max(0, g.salta - dt * 2); g.arriba = fi > 0; g.at.set(((i % cab) - (en - 1) / 2) * 1.75 + (f > 1 ? (fi ? 0.44 : -0.44) : 0), 0.03, 15.9 - fi * 1.5 + 0.5); g.root.visible = g.sombra.visible = true; g.root.position.copy(g.at).setY(0.03 + Math.sin(g.salta * PI) * 1.1); g.root.rotation.set(0, g.salta > 0 && !calm ? suave(1 - g.salta) * PI * 2 : 0, 0); g.root.scale.setScalar(0.66); g.anima(room.seats[i].here ? (g.salta ? "stand" : "idle") : "chin"); g.cara(g.salta ? "happy" : "open"); g.update(dt); g.sombra.position.copy(g.at); }); }

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() { await stage.calienta(crew, [npc.roger, ...npc.robin, ...npc.nami, npc.perona, ...guys], mundo.dibujos); mundo.limpia(); view = null; }

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. Las reglas de cada juego se bajan cuando les toca. `ohara.ritmo` = para revisar más rápido. */
let ritmo = Number(HASH.get("ritmo")) || 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(",").slice(0, REGLAS.MAX), num = (k, d) => (HASH.has(k) ? Number(HASH.get(k)) : d);
  const options = { level, rondas: num("r", 6), cortos: num("c", 0), entradas: num("e", 1), ultimo: num("ultimo", 1), premio: num("premio", 1), duelos: num("duelos", 1) }, m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = names.length === 1; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const GAMES = Object.fromEntries(Object.keys(JUEGOS).map((k) => [k, {}])), BOTS = {}, pide = new Map(), baja = (k) => { if (!pide.has(k)) pide.set(k, Promise.all([`/juegos/${k}/${k}-reglas.js`, `/juegos/${k}/${k}-bot.js`, "/juegos/motor/sacrificio-reglas.js"].map((url) => import(url))).then(([G, B, S]) => { GAMES[k] = JUEGOS[k].sac ? S.conSacrificio(G) : G; BOTS[k] = B.crearBots; })); return pide.get(k); };
  const R = REGLAS.conJuegos(GAMES), s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), options), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.para(R.view(s), own)), places: R.places(s) }; luego(() => estado(x)); }; globalThis.__s = s;
  const entraJ = (i, d) => { if (m.pausedAt) return false; const bit = s.phase === "juego" ? null : 0, ok = R.move(s, i, d, Math.round(hora())); if (!ok) return false; const b = bit === null ? R.ligero(s, i, d) : null; if (b) { if (R.toca(s, b, own)) { const c = copia(b); luego(() => pedacito(c)); } } else send(); return true; };
  const solos = conBots(BOTS, GAMES)(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => (SOLO && d.l ? s.players.forEach((_, i) => entraJ(i, d)) : entraJ(own, d))), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send; globalThis.__ritmo = (n) => { hora(); ritmo = n; };
  let espera = 0; setInterval(() => {
    if (m.pausedAt) return; const t = Math.round(hora()); if (HASH.has("juego") && s.lista.length && s.lista[0] !== HASH.get("juego")) s.lista = [HASH.get("juego")]; if (s.juego) { const k = s.juego.key; if (!GAMES[k].create) { espera ||= t; baja(k); s.until = Math.max(s.until, t + 400); } }
    if (MIRA && s.phase === "anuncia" && caja?.lista) for (let i = 0; i < s.players.length; i++) if (!s.listos.includes(i)) entraJ(i, { l: 1, g: s.juego.id });
    let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; if (s.phase === "juego" || (s.juego && !GAMES[s.juego.key].create)) break; } if (any) send(); if (s.phase !== "anuncia" || GAMES[s.juego.key].create) solos(s, t, entraJ);
  }, 16);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
/** Alguien caminó en el juego de la ronda. */
function pedacito(d) { if (caja?.id === d?.g && caja.oye) caja.oye(JSON.stringify({ t: "v", d: d.d })); }
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(55); await Promise.race([Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), new Promise((f) => setTimeout(f, 4000))]).catch(() => {}); mundo = crearMundo(stage); progress(70);
    const haz = (traje, color = COLORES[0]) => { const g = c.crear({ color, ropa: TRAJES[traje].ropa }); scene.add(g.root); return g; }; npc = { roger: haz("roger"), robin: [haz("robin"), haz("robin")], nami: [haz("nami", "#2f7fe0"), haz("nami", "#2f7fe0")], perona: haz("perona") }; await Promise.all(Object.values(npc).flat().map((g) => g.lista)); progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 60)); }
    crew = c; if (DEMO) demo(); else estado(room); progress(90); await calienta(); progress(100); $("load").classList.add("bye"); tell("ready"); requestAnimationFrame(loop);
  } catch (e) { if (noCargo(e, { T, stop })) ended = true; }
})();
