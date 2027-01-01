// «La cuerda de Enies Lobby»: dibujo, botones, cámara y sonido. Las reglas (las mismas de la sala) están en jala-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&yo=2][&d=2][&g=2][&dura=30][&silbatos=2][&cambia=1][&lag=160][&ya=1][&espera=1][&lado=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 1 a 8 nombres)
// Cuatro botones: se prende uno y lo tocas (en computadora, también D F J K). En el silbato los cuatro se vuelven uno: se mantiene (cualquier dedo, clic, D F J K o Espacio).
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`R.cuenta`): por eso tu jalón se ve en el momento en que tocas. La cuerda se desliza hacia donde va, nunca brinca.
// La cámara siempre va del lado de +z: el CP9 a la izquierda y Luffy a la derecha, igual que la cuerdita de arriba. En tu teléfono se pone detrás de TU equipo.
import * as THREE from "three";
import * as R from "./jala-reglas.js";
import * as audio from "./jala-audio.js";
import { crearBots } from "./jala-bot.js";
import { acuesta } from "../motor/acostado.js";
import { AVATAR, cargar } from "../motor/avatar.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { corto, cuida, nombre } from "../motor/nombre.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { CORRE, crearMundo, CUERDA, FONDO, HUECO, LONA, PILAR, puesto, SEPARA } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
if (DEMO && !MIRA && HASH.has("lado")) acuesta(true, T);
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), PI = Math.PI, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, sale = (x) => 1 - (1 - clamp(x)) ** 3;
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, COLOR = ["#e23b32", "#2f7fe0"], EQUIPO = [T("La banda de Luffy", "Luffy's crew"), T("El CP9", "CP9")], CORTO = ["Luffy", "CP9"], FIESTA = [["#e23b32", "#ffc53a", "#ffffff"], ["#2f7fe0", "#9fd4ff", "#ffffff"]];
/** Quién es quién: cada uno contra su rival de la serie. Las prendas del color de quien juega van en rojo o azul según el personaje. */
const PAPEL = [[["luffy", "Luffy", "#e23b32"], ["zoro", "Zoro", "#3c9a5b"], ["sanji", "Sanji", "#2f7fe0"], ["nami", "Nami", "#2f7fe0"]], [["lucci", "Rob Lucci", "#2f7fe0"], ["kaku", "Kaku", "#2f7fe0"], ["jabra", "Jabra", "#2f7fe0"], ["kalifa", "Kalifa", "#2f7fe0"]]];
let mundo, crew, guys = [], spandam, enredo, shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), a0 = V(), a1 = V(), a2 = V(), a3 = V();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
/** Apunta un hueso (el que sigue es `child`) hacia un punto del mundo; `f` = qué tanto. */
function apunta(g, bone, child, target, f = 1) { const b = g.bones[bone], c = g.bones[child]; if (!b || !c || f <= 0) return; b.updateWorldMatrix(true, true); a0.setFromMatrixPosition(b.matrixWorld); a1.setFromMatrixPosition(c.matrixWorld).sub(a0).normalize(); a2.copy(target).sub(a0).normalize().lerp(a1, 1 - f).normalize(); spin.setFromUnitVectors(a1, a2); b.parent.getWorldQuaternion(q0); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); b.updateMatrixWorld(true); }

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], ended = false, seenPhase = "", vivo = false, quieto = false;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `ensayo` = la práctica mientras esperas. */
let base = null, eco = null, mios = [], qn = 0, ensayo = null, de = [], k4 = [1, 1]; const dichos = new Set(), hechas = new Set();
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me()), miEquipo = () => (propio() >= 0 ? de[me()] : -1);
function cuenta(t) { if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "jala") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "jala" && t >= eco.wait) R.cuenta(eco, t); return eco; }
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };
/** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const pasa = (key, t, at, tarde = 450) => { if (t < at || hechas.has(key)) return false; hechas.add(key); return t - at < tarde; };

// ---------- La gente ----------
const SOLOS = ["chest", "footL", "footR"];
const persona = (g, o) => { scene.add(g.root); g.root.rotation.order = "YXZ"; return { g, x: 0, y: 0, z: 0, gx: 0, giro: 0, lean: 0, lx: 0, rx: 0, rz: 0, vuelta: 0, squash: 0, sq: 0, anim: "idle", visible: true, patas: 0, pa: 0, manos: 0, ma: 0, arriba: 0, ar: 0, imp: 0, corre: 0, rest: Object.fromEntries(SOLOS.map((n) => [n, g.bones[n].quaternion.clone()])), ...o }; };
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}·${s.traje ?? ""}`).join("|") + me(); if (seats.key === key) return; seats.key = key; for (const d of guys) scene.remove(d.g.root); $("tags").replaceChildren(); guys = []; tags = []; ensayo = null; de = R.reparte(room.seats.length, room.seats.map((s) => s.color)); const va = [0, 0];
  room.seats.forEach((s, i) => {
    const e = de[i], j = va[e]++, l = R.lado(e), [traje, , color] = PAPEL[e][j % 4], own = i === me(); guys.push(persona(crew.crear({ color, ropa: TRAJES[traje].ropa, traje: s.traje }), { i, e, l, j, px: puesto(l, j), pz: (j % 2 ? -1 : 1) * 0.3 }));
    const t = el("div", { className: `tag${own ? " me" : ""}` }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", COLOR[e]); $("tags").append(cuida(t)); tags.push(t);
  }); k4 = va.map((n) => Math.max(1, n));
}
const foto = (s) => (s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: corto(s.name).slice(0, 1).toUpperCase() })), suNombre = (i) => room.seats[i]?.name ?? "";
const finCuerda = () => [0, 1].map((e) => Math.abs(puesto(1, k4[e] - 1)));

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const key = text + small; if (key === said) return; said = key; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, cls = "", small = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.replaceChildren(text, ...(small ? [el("small", { textContent: small })] : [])); b.style.setProperty("--t", `${secs}s`); b.className = `${cls}${text.length > 13 ? " largo" : ""}`; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.94) / b.scrollWidth}px`; void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const show = $("show"); let puesto_ = ""; /** Un letrero de la entrada a la vez: `key` null = lo quita. */
function letrero(key, make) { if (puesto_ === (key ?? "")) return; puesto_ = key ?? ""; for (const e of show.children) { e.classList.add("bye"); setTimeout(() => e.remove(), 220); } if (key) show.append(make()); }
const project = (p) => { a3.copy(p).project(camera); return [((a3.x + 1) / 2) * innerWidth, ((1 - a3.y) / 2) * innerHeight]; };
function pop(text, at, cls = "") { const [x, y] = project(at), p = el("div", { className: `pop ${cls}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${clamp(x, w, innerWidth - w)}px`); p.style.setProperty("--y", `${Math.max(150, y)}px`); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 7) $("pops").firstChild.remove(); }
/** Lo que dice alguien: un globo sobre su cabeza, mientras se pida en cada cuadro. */
let dice = null; const habla = (text, at) => (dice = { text, at });
function pintaGlobo() { const box = $("globos"), g = box.firstChild; if (!dice) { g?.remove(); return; } let e = g; if (!e || e.textContent !== dice.text) { g?.remove(); e = el("div", { className: "globo", textContent: dice.text }); box.append(e); } const [x, y] = project(dice.at), w = e.offsetWidth / 2 + 6; e.style.setProperty("--x", `${clamp(x, w, innerWidth - w)}px`); e.style.setProperty("--y", `${Math.max(e.offsetHeight + 10, y)}px`); dice = null; }
const rayas = (alpha = 0.6, ms = 260) => { if (!calm) $("rayas").animate([{ opacity: alpha, transform: "scale(1.12)" }, { opacity: 0, transform: "scale(1)" }], { duration: ms, easing: "ease-out" }); };
const premios = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`Para quien gane: ${p.name}`, `For the winners: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? (room.seats.length > 1 ? T("¡Listos!", "All set!") : T("¡Listo!", "All set!")) : missing.length > 1 ? T(`Faltan ${missing.length}`, `${missing.length} missing`) : T(`Falta ${corto(missing[0].name)}`, `Waiting for ${corto(missing[0].name)}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error, room.seats.length]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, 2).filter(Boolean), wins = premios(room.stakes?.prizes), line = b.length ? T(`Ganan: +${b[0]}${b[1] ? ` · los otros: +${b[1]}` : ""} Berries cada quien`, `Winners: +${b[0]}${b[1] ? ` · others: +${b[1]}` : ""} Berries each`) : "";
  if (OBS) { wins.splice(1); if (!wins.length && line) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); } else if (line) wins.push(el("div", { className: "premio", textContent: line }));
  wait.replaceChildren(...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: T("Practica: toca el botón que se prende. Cuando suene el silbato, mantén apretado.", "Practice: tap the button that lights up. When the whistle blows, hold it down.") })] : []), ...wins);
}

// ---------- El resultado: qué puso cada quien ----------
/** Cómo se movió la cuerda en cada ronda: arriba gana Luffy, abajo el CP9. */
function grafica(v) {
  const W = 300, H = 78, n = v.linea.length, hueco = 9, w = (W - hueco * (n - 1)) / n, svg = [`<line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="#ffffff55" stroke-dasharray="4 4"/>`];
  v.linea.forEach((l, r) => { const x0 = r * (w + hueco), p = [0, ...l], fin = v.ganadas?.[r]; if (p.length < 2) return; const pts = p.map((y, i) => [x0 + (i / (p.length - 1)) * w, H / 2 - (y / 100) * (H / 2 - 5)]), d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(""), e = p.at(-1) > 0 ? 0 : 1, c = COLOR[fin ?? e]; svg.push(`<rect x="${x0}" y="0" width="${w}" height="${H}" rx="6" fill="#ffffff0d"/><path d="${d}L${(x0 + w).toFixed(1)} ${H / 2}L${x0} ${H / 2}Z" fill="${c}" opacity=".3"/><path d="${d}" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`); });
  const e = el("div", { className: "soga" }, el("p", {}, el("span", { textContent: T("Así se movió la cuerda", "How the rope moved") }), el("span", { textContent: n > 1 ? T(`${n} rondas`, `${n} rounds`) : T("1 ronda", "1 round") }))); e.insertAdjacentHTML("beforeend", `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${svg.join("")}</svg>`); return e;
}
/** Los logros: cada uno a quien más lo merece (y solo si de verdad se notó). */
function logros(v) {
  const P = v.players.map((p, i) => ({ i, dk: R.doriki(v, i), n: p.n, mal: p.mal, ag: p.agn ? p.ag / p.agn : 0, top: p.top })), mejor = (f, sirve = () => true) => P.filter(sirve).sort((a, b) => f(b) - f(a))[0], L = [], pon = (ico, t, q, dato) => q && L.push({ ico, t, i: q.i, dato });
  pon("💪", T("Más fuerza", "Strongest"), mejor((p) => p.dk, (p) => p.dk > 0), (q) => `${q}`); L.at(-1) && (L.at(-1).dato = `${P[L.at(-1).i].dk.toLocaleString("es-MX")} Doriki`);
  const roca = mejor((p) => p.ag, (p) => p.ag > 0.5); if (roca) L.push({ ico: "🧱", t: T("La roca", "The rock"), i: roca.i, dato: T(`aguantó ${Math.round(roca.ag * 100)} %`, `held ${Math.round(roca.ag * 100)}%`) });
  const racha = mejor((p) => p.top, (p) => p.top > 7); if (racha) L.push({ ico: "🎯", t: T("Mejor racha", "Best streak"), i: racha.i, dato: T(`${racha.top} jalones seguidos`, `${racha.top} pulls in a row`) });
  const torpe = mejor((p) => p.mal, (p) => p.mal > 3); if (torpe) L.push({ ico: "😵", t: T("Más resbalones", "Most slips"), i: torpe.i, dato: `${torpe.mal}` });
  return el("div", { className: "logros" }, ...L.slice(0, OBS ? 2 : 4).map((q) => el("div", { className: "logro" }, el("span", { textContent: `${q.ico} ${q.t}` }), el("b", { textContent: suNombre(q.i) }), q.dato)));
}
function podium() {
  const v = room.view, rank = room.places ?? R.places(v); if (!rank || !v) return; const e0 = v.gan[0] >= v.gana ? 0 : 1, own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], parte = R.aporte(v), dk = v.players.map((_, i) => R.doriki(v, i)), max = Math.max(1, ...dk);
  const fila = (i, place) => { const s = room.seats[i], p = v.players[i], solo = k4[de[i]] < 2, w = solo ? (dk[i] / max) * 100 : parte[i], r = el("div", { className: `row${i === me() ? " me" : ""}` }, foto(s), el("div", { className: "n" }, nombre(s.name, true)), el("em", {}, solo ? dk[i].toLocaleString("es-MX") : `${parte[i]} %`, el("small", { textContent: solo ? "Doriki" : `${dk[i].toLocaleString("es-MX")} Doriki` })), el("div", { className: "barra" }, el("i")), el("div", { className: "mas", textContent: [T(`${p.n} ${p.n === 1 ? "jalón" : "jalones"}`, `${p.n} ${p.n === 1 ? "pull" : "pulls"}`), T(`${p.mal} ${p.mal === 1 ? "resbalón" : "resbalones"}`, `${p.mal} ${p.mal === 1 ? "slip" : "slips"}`), p.agn ? T(`aguantó ${Math.round((p.ag / p.agn) * 100)} %`, `held ${Math.round((p.ag / p.agn) * 100)}%`) : ""].filter(Boolean).join(" · ") }, ...(b[place - 1] && !s.host ? [el("b", { textContent: `+${b[place - 1]}\u00a0฿` })] : []))); r.style.setProperty("--w", `${w}%`); return r; };
  const bando = (e, place) => { const l = R.equipo(v, e).sort((x, y) => dk[y] - dk[x]), q = el("div", { className: `bando${l.length > 2 ? " muchos" : ""}` }, el("h3", {}, el("span", { textContent: EQUIPO[e] }), el("small", { textContent: place === 1 ? T("ganó", "won") : T("al vacío", "fell") })), ...l.map((i) => fila(i, place))); q.style.setProperty("--c", COLOR[e]); return q; };
  const uno = v.players.length === 2, titulo = own ? (own.place === 1 ? (k4[e0] < 2 ? T("¡Ganaste!", "You won!") : T("¡Ganaron!", "You won!")) : T(`Gana ${EQUIPO[e0].toLowerCase().replace("cp9", "CP9").replace("luffy", "Luffy")}`, `${EQUIPO[e0]} wins`)) : uno ? T(`¡Gana ${suNombre(rank[0].seat)}!`, `${suNombre(rank[0].seat)} wins!`) : T(`¡Gana ${EQUIPO[e0].toLowerCase().replace("cp9", "CP9").replace("luffy", "Luffy")}!`, `${EQUIPO[e0]} wins!`);
  $("panel").replaceChildren(el("h2", { textContent: titulo }), el("div", { className: "final" }, el("b", { textContent: v.gan[1], style: `--c:${COLOR[1]}` }), el("i", { textContent: "–" }), el("b", { textContent: v.gan[0], style: `--c:${COLOR[0]}` })), bando(e0, 1), bando(1 - e0, 2), ...(OBS && room.seats.length > 6 ? [] : [logros(v)]), grafica(v), ...(room.stakes?.prizes?.length ? premios(room.stakes.prizes) : []), ...(MIRA ? [] : [el("div", { className: "pie" }, DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") }))]));
  for (const id of ["pad", "say", "top", "big", "leccion", "dedo"]) $(id).hidden = true; $("panel").hidden = false; said = ""; letrero(null); mundo.limpia(); audio.ponte("calma"); audio.volumen(0.2); for (let n = 0; n < 8; n++) setTimeout(() => cuete(e0), n * 620);
  if (OBS) setTimeout(() => tell("done"), 12000); if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
/** Un cuete en el cielo. */
const cuete = (e) => { const at = V(R.lado(e) * (3 + Math.random() * 5), 5 + Math.random() * 3, -7 - Math.random() * 4); audio.efecto("cuete"); setTimeout(() => { brillos(at, 30, FIESTA[e], { up: 3.6, spread: 7, size: 0.9, life: 1.3, grav: 3.4 }); mundo.dibujo("aro", at, { de: 0.4, a: 5, vida: 0.4, color: FIESTA[e][0], alpha: 0.7 }); mundo.grita(e, 0.9); }, 360); };

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!MIRA && !DEMO) acuesta(Boolean(m.lado), T); if (!crew) return; seats();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false && guys[i]) { guys[i].g.salto(); audio.efecto("entra"); } }); $("espera").hidden = false; waiting(); m.seats.forEach((s, i) => tags[i]?.classList.toggle("out", !s.here)); if (!ensayo) practica(); return; }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; deLaSala(v); if (paused() !== quieto) { quieto = paused(); $("pausa").hidden = !quieto || ended; $("big").hidden = true; audio.volumen(quieto ? 0.05 : 0.3); mios = []; dedos.clear(); }
  const key = `${v.phase}${v.ronda}`; if (seenPhase !== key) { const antes = seenPhase; seenPhase = key; phase(v, antes); }
}
/** Llegó solo lo que tocó alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "jala" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
function olvida() { mundo.limpia(); mios = []; base = eco = null; dichos.clear(); hechas.clear(); dedos.clear(); cx = vx = 0; for (const d of guys) d.imp = 0; }
function marcador(v, menos = -1) { const mio = miEquipo(); document.querySelectorAll("#top .eq").forEach((q, n) => { const e = 1 - n, box = q.querySelector(".pts"), w = v.gan[e] - (menos === e ? 1 : 0); q.classList.toggle("mio", mio === e); q.querySelector("small").textContent = mio === e ? (k4[e] > 1 ? T("tu equipo", "your team") : T("tú", "you")) : ""; while (box.children.length < v.gana) box.append(el("i")); while (box.children.length > v.gana) box.lastChild.remove(); [...box.children].forEach((p, j) => p.classList.toggle("on", j < w)); }); }
function phase(v, antes) {
  mios = []; dedos.clear(); hechas.clear(); if (v.phase === "ronda" || v.phase === "intro") { dichos.clear(); cx = vx = 0; mundo.limpia(); marcador(v); rel(""); }
  if (v.phase !== "intro") { entra.fuera(); letrero(null); $("leccion").hidden = $("dedo").hidden = true; } tags.forEach((t) => t.classList.remove("out")); $("top").hidden = v.phase === "intro" || v.phase === "over"; $("pad").hidden = !(propio() >= 0 && (v.phase === "ronda" || v.phase === "jala"));
  audio.ponte(v.phase === "cae" ? "nada" : v.phase === "jala" ? "juego" : "calma"); audio.volumen({ intro: 0.4, ronda: 0.3, jala: 0.32, cae: 0.3 }[v.phase] ?? 0.2); if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 200 : 0); }
}
let rel_ = ""; function rel(text, cls = "") { const key = text + cls; if (key === rel_) return; rel_ = key; $("reloj").textContent = text; $("reloj").className = cls; }

// ---------- Los botones ----------
const dedos = new Map(), BT = [0, 1, 2, 3].map((b) => $(`b${b}`)), TECLA = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Space: 9, Enter: 9 }; let notas = [], orden = [0, 1, 2, 3];
const puedo = () => propio() >= 0 && !ended && !paused() && (ensayo || (eco?.phase === "jala" && !eco.fin && real() >= eco.wait));
/** La hora de verdad del toque: el navegador lo entrega un poco tarde. */
const cuando = (e) => { const pc = performance.now(), hace = e?.timeStamp > pc - 200 && e.timeStamp <= pc ? pc - e.timeStamp : 0; return Math.round(now() - hace); };
function manda(t, b) { const m = { q: ++qn, t, b }; if (ensayo) { R.move(ensayo, me(), m, Math.max(now(), ensayo.ya)); return deLaSala(copia(R.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); return m.q; }
function abajo(id, b, e, tipo) {
  if (!puedo()) return; const t = cuando(e), v = cuenta(now()), g = v && R.suena(v, t), p = v?.players[me()]; if (!p) return; if (b >= 0 && b < 4) { BT[b].classList.add("dale"); setTimeout(() => BT[b].classList.remove("dale"), 90); } if (b === 9 && !g) return; const boton = b === 9 || b < 0 ? 0 : b; if (b < 0 && !g) return;
  if (!g && R.resbalado(p, t)) { dedos.set(id, { q: 0 }); return; } if (!g) { const bien = (p.b & (1 << boton)) && !(p.m & (1 << boton)); navigator.vibrate?.(bien ? 9 : [40, 30, 40]); if (bien) { BT[boton].classList.remove("bien"); void BT[boton].offsetWidth; BT[boton].classList.add("bien"); } } else navigator.vibrate?.(18);
  const q = manda(t, boton); dedos.set(id, { q, x: Math.round(e?.clientX ?? 0), y: Math.round(e?.clientY ?? 0), at: performance.now(), k: e && !e.isTrusted ? "x" : tipo });
}
function arriba(id, e) { const d = dedos.get(id); if (!d) return; dedos.delete(id); if (d.q) notas.push([d.k, [d.q, d.x, d.y, Math.round(performance.now() - d.at)]]); if (dedos.size || !puedo()) return; const t = cuando(e), v = eco; if (v?.ag?.some((g) => t > g.a - 650 && t < g.u)) manda(t, -1); }
/** En qué botón cayó: también en el huequito entre dos, el más cercano. */
function cual(e) { const b = e.target.closest?.(".bt"); if (b) return Number(b.id[1]); if (!$("aguanta").hidden) return -1; let mejor = -1, dist = 30; for (const q of BT) { const r = q.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom)); if (d < dist) { dist = d; mejor = Number(q.id[1]); } } return mejor; }
addEventListener("pointerdown", (e) => { if (e.target.closest?.("#mute,a,#panel,#load,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); window.focus(); if (!$("pad").hidden) abajo(e.pointerId, cual(e), e, e.pointerType === "touch" ? "t" : "m"); }, { passive: false });
for (const n of ["pointerup", "pointercancel"]) addEventListener(n, (e) => arriba(e.pointerId, e));
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey || !(e.code in TECLA)) return; if (e.target.closest?.("#sonidos,#panel")) return; e.preventDefault(); if (e.repeat || $("pad").hidden) return; audio.abrir(); const s = TECLA[e.code]; abajo(e.code, s === 9 ? 9 : orden[s], e, "k"); });
addEventListener("keyup", (e) => arriba(e.code, e)); addEventListener("blur", () => { for (const id of [...dedos.keys()]) if (typeof id === "string") arriba(id); });
document.addEventListener("visibilitychange", () => { if (document.hidden) for (const id of [...dedos.keys()]) arriba(id); });
const teclado = matchMedia("(hover:hover) and (pointer:fine)").matches; document.body.classList.toggle("teclas", teclado && !MIRA);
/** Si se fue la señal un momento, lo que toqué se vuelve a mandar en orden (la sala no cuenta dos veces el mismo número). */
setInterval(() => { if (mios.length && !DEMO && playing() && !paused() && now() - mios[0].t > 160) for (const { q, t, b } of mios) sala.jugada({ q, t, b }); }, 150);
/** Cómo toco (para la tabla de trampas): va aparte y de a montones, no estorba. */
setInterval(() => { if (ensayo) { notas = []; return; } if (!notas.length || !sala || propio() < 0) return; const por = {}; for (const [k, h] of notas.splice(0, 50)) (por[k] ??= []).push(h); for (const k in por) sala.jugada({ h: por[k], k, w: innerWidth, a: innerHeight }); }, 1800);

let vioK = -1, vioOrden = "";
/** Los botones como van para el lugar `i`. `quieto` = todavía no se puede. */
function pintaPad(v, i, t, { apagado = false } = {}) {
  const p = v.players[i], g = apagado ? null : R.suena(v, t), mal = !apagado && !g && R.resbalado(p, t), prende = apagado || g || mal ? 0 : p.b & ~p.m, sitios = R.sitios(v, t), key = sitios.join(""); $("pad").classList.toggle("quieto", apagado);
  if (key !== vioOrden) { const antes = vioOrden; vioOrden = key; orden = sitios; sitios.forEach((b, s) => { const q = BT[b].style; q.setProperty("--r", (s >> 1) + 1); q.setProperty("--k", (s & 1) + 1); q.setProperty("--kk", s & 1 ? 3 : 1); q.setProperty("--s", s + 1); BT[b].querySelector("kbd").textContent = "DFJK"[s]; if (antes) { BT[b].classList.remove("mueve"); void BT[b].offsetWidth; BT[b].classList.add("mueve"); } }); if (antes && vivo) audio.efecto("cambia", 0.8); }
  BT.forEach((b, n) => b.classList.toggle("on", Boolean(prende & (1 << n)))); $("resbala").hidden = !mal; if (mal) $("resbala").style.setProperty("--p", clamp((p.sl - t) / R.NIVEL[v.level].resbala));
  $("aguanta").hidden = !g; if (g) { const f = R.aguante(p, g, t); $("aguanta").classList.toggle("ya", Boolean(p.h)); $("aguanta").style.setProperty("--p", f); $("aguanta").children[0].textContent = p.h ? T("¡NO SUELTES!", "DON'T LET GO!") : T("¡AGUANTA!", "HOLD!"); $("aguanta").children[2].textContent = p.h ? "" : T("Mantén apretado", "Press and hold"); }
  const r = $("racha"), oro = R.prisa(v, t), doble = R.bits(p.b).length > 1 && !mal && !g, text = apagado || g ? "" : doble ? T("¡Los dos!", "Both!") : p.rc > 2 ? T(`${p.rc} seguidos${oro ? " · valen doble" : ""}`, `${p.rc} in a row${oro ? " · worth double" : ""}`) : oro ? T("¡Vale doble!", "Worth double!") : ""; if (r.textContent !== text) { r.textContent = text; r.classList.toggle("oro", oro); if (p.k !== vioK) { r.classList.remove("sube"); void r.offsetWidth; r.classList.add("sube"); } } vioK = p.k;
}
const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: una ronda que no se acaba. Nadie cae: la cuerda regresa sola al centro. */
function practica() {
  if (me() < 0 || MIRA || SOLO) return; const t = now(), n = room.seats.length; ensayo = R.create(Math.max(2, n), (Math.random() * 2 ** 32) >>> 0, t, { level: Math.min(2, room.level ?? 2), silbatos: 0, lugares: n > 1 ? room.seats.map((s) => s.color) : [room.seats[0].color, room.seats[0].color + 1] }); R.advance(ensayo, t); R.advance(ensayo, t); olvida(); ensayo.pito = t + 9000; ensaya(t); $("pad").hidden = false;
}
function ensaya(t) { const s = ensayo; s.lim = t + 9e8; s.foto = 1e15; s.x *= 0.985; s.x = clamp(s.x, -s.D * 0.5, s.D * 0.5); s.fin = null; s.players.forEach((p, i) => { if (i === me()) p.au = 1e15; else if (p.au > t + 5000) p.au = t + 600; }); if (t > s.pito) { s.ag = [{ a: s.pito + 700, u: s.pito + 700 + R.AGUANTA }]; s.pito = t + 15000; } R.cuenta(s, t); s.fin = null; if (!base || t - (ensaya.h ?? 0) > 50 || eco === null) { ensaya.h = t; base = copia(R.view(s)); eco = base; } }

// ---------- Lo que acaba de pasar ----------
/** El golpe de un jalón en el cuerpo. */ const empujon = (d, f) => { d.imp = Math.min(1.5, d.imp + f); };
const sudor = (d, n = 2) => { for (let i = 0; i < n; i++) mundo.dibujo("gota", V(d.x - d.l * 0.1, 1.75, d.z + 0.3), { de: 0.16, a: 0.24, vida: 0.55, giro: 0, v: V(d.l * (0.6 + Math.random()), 1.6 + Math.random(), (Math.random() - 0.4) * 1.5), cae: 6, alto: 1.5 }); };
function novedades(v, t, muda = false) {
  const yo = muda ? -1 : propio(), mio = yo >= 0 ? de[yo] : -1;
  for (const h of v.hechos) {
    const key = `${muda ? "m" : ""}${h.h}${h.i}·${h.e ?? ""}·${h.t}`; if (dichos.has(key)) continue; if (["tiron", "nadie"].includes(h.h) && !ensayo && !muda && v === eco && t - h.t < 220 && !base?.hechos.some((q) => q.h === h.h && Math.abs(q.t - h.t) < 5)) continue; dichos.add(key); if (!vivo || t - h.t > 900) continue; const d = guys[h.i], own = h.i === yo;
    if (h.h === "jala" && d) { empujon(d, 0.55 + h.n * 0.25); const p = v.players[h.i]; if (own || (muda && h.i === muda_)) audio.efecto(h.n > 1 ? "doble" : "tira", 1, p.rc); else if (MIRA || yo < 0) audio.efecto("tira", 0.28, p.rc); if (Math.random() < 0.5) mundo.humo(V(d.x - d.l * 0.25, 0.08, d.z + 0.2), 1, { size: 0.4, up: 0.4, hacia: V(-d.l * 1.2, 0, 0) }); if (own && p.rc > 0 && p.rc % 10 === 0) pop(T(`¡${p.rc} seguidos!`, `${p.rc} in a row!`), V(d.x, 2.2, 0), "oro"); }
    if (h.h === "resbala" && d) { d.g.cara("ouch", 0.7); mundo.humo(V(d.x, 0.1, d.z + 0.2), 5, { size: 0.55, hacia: V(-d.l * 1.5, 0, 0) }); mundo.dibujo("estrellita", V(d.x, 1.9, d.z + 0.3), { de: 0.3, a: 0.16, vida: 0.6, gira: 5, v: V(d.l * 1.2, 2, 0), cae: 7 }); audio.efecto("mal", own || muda ? 1 : 0.35); if (own) { shake = Math.max(shake, 0.55); } else if (!muda) pop(T("¡Resbalón!", "Slip!"), V(d.x, 2.1, d.z), d.e === mio ? "malo" : ""); }
    if (h.h === "silbato") { audio.efecto("silbato"); audio.ponte("aguanta"); big(T("¡AGUANTEN!", "HOLD ON!"), 1.05, "azul"); for (let i = 0; i < 3; i++) mundo.dibujo("aro", V(PILAR.x, PILAR.y + 1.3, PILAR.z + 0.5), { de: 0.4, a: 5, vida: 0.5, espera: i * 0.12 }); shake = Math.max(shake, 0.3); }
    if (h.h === "clava" && d) { audio.efecto("clava", own ? 1 : 0.35); mundo.humo(V(d.x, 0.08, d.z + 0.2), 4, { size: 0.55, spread: 1.8, up: 0.5 }); if (own) pop(h.n < 330 ? T("¡Rapidísimo!", "Lightning fast!") : h.n < 560 ? T("¡Bien!", "Nice!") : T("¡Tarde!", "Late!"), V(d.x, 2.2, 0), h.n < 560 ? "oro" : "malo"); }
    if (h.h === "suelta" && d) { audio.efecto("suelta", own ? 1 : 0.4); pop(own ? T("¡Soltaste!", "You let go!") : T("¡Soltó!", "Let go!"), V(d.x, 2.1, d.z), "malo"); d.g.cara("ouch", 0.6); }
    if (h.h === "tiron") { const l = R.lado(h.e), g = v.ag.find((q) => q.r && Math.abs(q.u - h.t) < 5)?.r; audio.efecto("tiron"); audio.ponte(R.prisa(v, t) ? "casi" : "juego"); shake = 1.1; rayas(0.5, 300); mundo.grita(h.e, 1); for (const d of guys) { if (d.e === h.e) empujon(d, 1.4); else { mundo.humo(V(d.x, 0.1, d.z + 0.2), 4, { size: 0.7, hacia: V(l * 2, 0.3, 0) }); d.g.cara("ouch", 0.8); } } if (!muda) big(mio < 0 ? T(`¡Jalón de ${CORTO[h.e]}!`, `${CORTO[h.e]} heaves!`) : mio === h.e ? T("¡Qué fuerza!", "What strength!") : T("¡Se los llevan!", "You're slipping!"), 1.25, mio >= 0 && mio !== h.e ? "mal" : "", g ? T(`Aguantaron ${Math.round(g.h[h.e] * 100)} % contra ${Math.round(g.h[1 - h.e] * 100)} %`, `Held ${Math.round(g.h[h.e] * 100)}% to ${Math.round(g.h[1 - h.e] * 100)}%`) : ""); if (mio >= 0) navigator.vibrate?.([50, 30, 90]); }
    if (h.h === "nadie") { audio.efecto("nadie"); audio.ponte(R.prisa(v, t) ? "casi" : "juego"); if (!muda) big(T("¡Nadie cedió!", "Nobody budged!"), 1); }
    if (h.h === "subita") { audio.efecto("subita"); big(T("¡El siguiente jalón decide!", "Next pull decides it!"), 1.6); shake = 0.8; }
  }
}
let muda_ = -1;

// ---------- La cuerda y cómo jala cada quien ----------
/** Cuánto se ha corrido la cuerda en pantalla (+ = hacia Luffy) y qué tan rápido va. */
let cx = 0, vx = 0;
const suelto = (d) => { d.x = d.px; d.z = d.pz; d.y = d.rx = d.rz = d.vuelta = d.sq = d.lean = d.patas = d.manos = d.arriba = d.corre = 0; d.visible = true; d.anim = "idle"; d.gx = -d.l * (PI / 2 - 0.34); };
/** Cómo se ve la ronda `v` a la hora `t`. */
function dibuja(v, t, dt, ms, { muda = false } = {}) {
  const g = R.suena(v, t), n = R.nudo(v), meta = n * CORRE, h = Math.min(dt, 0.033); vx += ((meta - cx) * 170 - vx * 21) * h; cx += vx * h; const u = g ? clamp((t - g.a) / 500) : 0; let clavados = 0;
  for (const d of guys) {
    suelto(d); const p = v.players[d.i]; if (!p) continue; const mal = -d.l * n, cerca = clamp((mal - 0.45) / 0.5), tiembla = Math.sin(ms / 21 + d.i * 2) * 0.012; d.x = d.px + cx; d.manos = 1; d.patas = 1; d.lean = 0.34 + d.imp * 0.26 + cerca * 0.16; d.x += d.l * d.imp * 0.1; d.sq = d.imp * 0.12;
    if (g) { if (p.h) { clavados++; d.lean = 0.74 + Math.sin(ms / 26 + d.i) * 0.022; d.patas = 1.7; d.sq = 0.14; d.x += tiembla * 2; d.g.cara("cat", 0.2); if (ms > (d.sud ?? 0)) { d.sud = ms + 420 + Math.random() * 300; sudor(d); } } else { d.lean = mix(0.34, -0.12, u); d.corre = u; d.g.cara("ouch", 0.2); } }
    else if (R.resbalado(p, t)) { const q = clamp((p.sl - t) / R.NIVEL[v.level].resbala), b = Math.min(1, (1 - q) * 7) * Math.min(1, q * 5); d.lean = mix(d.lean, 1.12, b); d.y = -0.02 * b; d.arriba = b; d.manos = 1 - b * 0.9; d.patas = mix(1, 2.6, b); d.sq = 0.1 * b; d.g.cara("ouch", 0.2); }
    else if (cerca > 0.2) { d.g.cara("ouch", 0.2); d.corre = cerca * 0.8; if (ms > (d.sud ?? 0)) { d.sud = ms + 520; sudor(d, 1); mundo.humo(V(d.x - d.l * 0.3, 0.06, d.z + 0.2), 1, { size: 0.4, hacia: V(-d.l, 0, 0) }); } } else d.g.cara(d.imp > 0.4 ? "cat" : mal < -0.4 ? "happy" : "open", 0.2);
  }
  mundo.cuerda(cx, { tira: 1, vib: 0.25 + Math.min(1.4, Math.abs(vx) * 0.5) + (g ? 0.9 : 0), fin: finCuerda() });
  // Spandam: avisa, toma aire y pita
  const s = spandam; s.manos = 0; if (g) { s.pita = 1; s.anim = "idle"; s.g.cara("cat", 0.2); if (ms > (s.onda ?? 0) && t < g.a + 700) { s.onda = ms + 170; mundo.dibujo("silba", V(PILAR.x + 0.9, PILAR.y + 1.15, PILAR.z + 0.6), { de: 0.5, a: 1.2, vida: 0.34, giro: 0, v: V(2, 0, 0) }); } } else { const va = v.ag.find((q) => !q.ya && t > q.a - 560); s.pita = va ? 1 : 0; s.anim = va ? "idle" : Math.abs(n) > 0.6 ? "cheer" : "wave"; s.g.cara(va ? "open" : "happy", 0.2); }
  novedades(v, t, muda); return { g, n, clavados };
}
function tablero(v, t, n) { const q = Math.max(0, Math.ceil((v.lim - t) / 1000)), pri = R.prisa(v, t); rel(v.sub ? T("¡YA!", "NOW!") : String(q), v.sub ? "sub" : pri ? "prisa" : ""); soga(n); return q; }
function soga(n) { const w = $("soga").clientWidth; $("soga").style.setProperty("--x", `${w / 2 + (w / 2 - 17) * clamp(cx / CORRE, -1, 1)}px`); $("soga").classList.toggle("peligro", Math.abs(n) > 0.7); }

// ---------- Cámara ----------
let corte = null; const toma = (id, o, sig = 5) => { corte = { id, sig, tilt: 0.1, yaw: 0, dist: 14, ...o }; }, ancha = () => innerWidth >= innerHeight;
/** La caja que hace falta para que se vean todos esos puntos desde ahí (con perspectiva). */
function cabe(pts, { yaw, tilt, dist }) {
  const dir = V(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)), der = V(Math.cos(yaw), 0, -Math.sin(yaw)), up = V().crossVectors(dir, der), at = V(); for (const p of pts) at.addScaledVector(p, 1 / pts.length); let w = 1, h = 1;
  for (let q = 0; q < 4; q++) { const pos = at.clone().addScaledVector(dir, dist); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of pts) { const d = p.clone().sub(pos), z = Math.max(0.5, -d.dot(dir)), x = d.dot(der) / z, y = d.dot(up) / z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } at.addScaledVector(der, ((x0 + x1) / 2) * dist).addScaledVector(up, ((y0 + y1) / 2) * dist); w = (x1 - x0) * dist; h = (y1 - y0) * dist; } return { at: at.toArray(), w, h };
}
/** La toma del juego: los dos equipos completos. En tu teléfono, desde atrás del tuyo; en el stream, de lado y cambiando de orilla cada ronda. `cerca` = se acerca a esa orilla (−1 … 1). */
function arena(sig = 5, { zoom = 0 } = {}) {
  const e = miEquipo(), parada = !ancha(), l = e >= 0 ? R.lado(e) : (room.view?.ronda ?? 1) % 2 ? 1 : -1, n = k4, de_ = e >= 0 && parada ? { yaw: l * 0.98, tilt: 0.34, dist: 10.5 } : parada ? { yaw: l * 0.86, tilt: 0.4, dist: 14 } : { yaw: l * (e >= 0 ? 0.34 : 0.26), tilt: 0.2, dist: 15 }, pts = []; for (const q of [0, 1]) for (const j of [0, n[q] - 1]) { const l2 = R.lado(q), x = puesto(l2, j), atras = j === n[q] - 1 ? 0.95 : 0.1; pts.push(V(x + l2 * 0.1, 0, 0.5), V(x + l2 * atras, 1.95, 0), V(x + l2 * atras * 0.7, 1.3, 0.6), V(x + l2 * atras * 0.7, 1.3, -0.6)); }
  toma("arena", { ...de_, ...cabe(pts, de_) }, sig); corte.w *= (parada ? 1.04 : 1.24) - zoom * 0.18; corte.h *= 1.06 - zoom * 0.18; if (zoom) corte.at[0] += cx * zoom;
}

// ---------- La entrada ----------
const E = (() => { const t = R.TOMAS, a = t.lugar, b = a + t.spandam, c = b + t.equipo, d = c + t.equipo, e = d + t.cara; return { spandam: a, uno: b, dos: c, cara: d, muestra: e }; })(), entra = crearEntrada(); let u = null;
const QUIEN = (e) => guys.filter((d) => d.e === e);
/** La muestra son las reglas de verdad, con los demás jugando solos: dos aciertos, un resbalón, y el silbato. */
const muestra = { s: null, m: -1 };
function guion(m) {
  const M = muestra, yo = propio() >= 0 ? me() : 0; if (!M.s || m < M.m) { const s = (M.s = R.create(room.seats.length, 11, 0, { level: 1, silbatos: 1, lugares: room.seats.map((q) => q.color) })); R.advance(s, 0); R.advance(s, 0); s.prox = []; s.lim = 1e9; s.foto = 1e12; s.ag = [{ a: 3250, u: 5350 }]; s.cambia = false; M.m = 0; M.yo = yo; M.q = 0; M.h = [[700], [1230], [1740], [2260, 1]]; s.players.forEach((p, i) => (p.au = i === yo ? 1e12 : 900 + i * 130)); }
  const s = M.s, p = s.players[yo]; while (M.h.length && M.h[0][0] <= m) { const [t, mal] = M.h.shift(); R.cuenta(s, t - 1); const bien = R.bits(p.b & ~p.m)[0]; R.forma(s, { i: yo, q: ++M.q, t, b: mal ? (bien + 1) % 4 : bien }); M.toca = t; } if (m > 3540 && M.q < 5) { M.q = 5; R.forma(s, { i: yo, q: 5, t: 3540, b: 0 }); } M.m = m; R.cuenta(s, m); p.au = 1e12; s.fin = null; return s;
}
function leccion(text, small = "") { const e = $("leccion"), key = text + small; if (e.dataset.k === key) return; e.dataset.k = key; e.hidden = !text; e.replaceChildren(text, ...(small ? [el("small", { textContent: small })] : [])); e.style.animation = "none"; void e.offsetWidth; e.style.animation = ""; }
function dedo(ver, b, toca) { const d = $("dedo"); d.hidden = !ver; if (!ver) return; const r = (b === "a" ? $("aguanta") : BT[b]).getBoundingClientRect(); d.style.setProperty("--x", `${r.left + r.width * (b === "a" ? 0.8 : 0.6)}px`); d.style.setProperty("--y", `${r.top + r.height * 0.58}px`); d.classList.toggle("toca", toca); }
const LEMA = [T("¡Con todo!", "All in!"), T("En nombre de la justicia", "In the name of justice")];
function intro(v, t, ms, dt) {
  u = entra.va(v, t, R.INTRO); if (u === null) return; const cine = u < E.muestra; say(""); entra.pinta(u, { cine: E.muestra, titulo: { de: 380, a: E.spandam - 240, chico: "Enies Lobby", grande: T("La cuerda", "The Rope") }, fichas: [{ de: E.spandam + 220, a: E.spandam + 1750, chico: T("Él pita… cuando se acuerda", "He blows the whistle… when he remembers"), grande: "Spandam" }] });
  for (const d of guys) { suelto(d); d.manos = d.patas = 0; d.visible = false; } mundo.cuerda(0, { tira: 0.86, fin: finCuerda() }); spandam.manos = 0; spandam.pita = 0; enredo.visible = false; calor(0, dt); const s = spandam; s.anim = "idle"; s.visible = true;
  if (u < E.spandam) { // de las cascadas del vacío a las dos orillas
    const e = suave(u / E.spandam); toma("lugar", { at: [0, mix(-7.5, 1.1, e), mix(0, -1, e)], yaw: mix(-0.55, 0.12, e), tilt: mix(0.5, 0.13, e), dist: mix(19, 21, e), w: mix(8, ancha() ? 19 : 9.5, e), h: mix(9, ancha() ? 9.6 : 13, e) }, 30); if (entra.pasa("titulo", u, 380)) audio.efecto("titulo"); mundo.cuerda(0, { tira: 0.5 + Math.sin(ms / 700) * 0.05, fin: finCuerda() }); return;
  }
  if (u < E.uno) { // Spandam presume… y se enreda
    const h = u - E.spandam, at = V(PILAR.x, PILAR.y, PILAR.z), cae_ = clamp((h - 1950) / 260); s.anim = h < 1900 ? (h < 900 ? "cheer" : "wave") : "panic"; s.g.cara(h < 1900 ? "happy" : "ouch", 0.2); enredo.visible = h > 1900; enredo.scale.setScalar(mix(1.5, 1, cae_)); s.vuelta = h > 1900 ? (1 - clamp((h - 1900) / 700)) * 14 : 0; if (h > 2600) { const q = clamp((h - 2600) / 300); s.anim = "sit"; s.gx = 0.1; s.y = PILAR.y + 0.7 * Math.sin(q * PI); s.sq = q >= 1 ? 0.45 * Math.exp(-(h - 2900) / 90) : 0; }
    toma("spandam", { at: [at.x, at.y + (ancha() ? 1.15 : 0.95), at.z], yaw: mix(-0.35, 0.1, suave(h / 3400)), tilt: 0.05, dist: 8, w: ancha() ? 6.4 : 3.3, h: ancha() ? 3.5 : 4, baja: 0.08 }, 30);
    if (h > 260 && h < 1850) habla(T("¡El que pierda se va al vacío!", "Losers go into the abyss!"), at.setY(PILAR.y + 2.35)); else if (h > 2950) habla(T("…¿y mi cuchillo?", "…where's my knife?"), at.setY(PILAR.y + 1.75)); if (entra.pasa("hola", u, E.spandam + 120)) { audio.efecto("ficha"); audio.efecto("risa"); } if (entra.pasa("enreda", u, E.spandam + 1900)) audio.efecto("enreda"); if (entra.pasa("azota", u, E.spandam + 2900)) { audio.efecto("cae"); shake = 0.9; mundo.humo(V(PILAR.x, PILAR.y + 0.1, PILAR.z + 0.8), 9, { size: 0.9, spread: 2.4 }); mundo.grita(0, 0.8); mundo.grita(1, 0.4); } return;
  }
  if (u < E.cara) { // llega cada equipo
    const e = u < E.dos ? 1 : 0, h = u - (e ? E.uno : E.dos), L = QUIEN(e), l = R.lado(e), key = `eq${e}`, T_ = R.TOMAS.equipo, pts = L.flatMap((d) => [V(d.px - 0.66, 0, 0.3), V(d.px + 0.66, 2.2, 0.3)]), o = { yaw: -l * mix(0.5, 0.22, suave(h / T_)), tilt: 0.06, dist: 9 }; for (const q of QUIEN(1)) q.visible = e === 0 || q.visible;
    L.forEach((d) => { const h0 = 130 + d.j * 170, c = clamp((h - h0) / 420); d.visible = h > h0; d.y = (1 - c * c) * 6.5; d.vuelta = (1 - c) * 9 * l; d.anim = c < 1 ? "panic" : h > 1250 ? (e ? "stand" : "cheer") : "idle"; d.gx = -d.l * (c < 1 ? 1.2 : 0.35); d.sq = c < 1 ? 0 : 0.5 * Math.exp(-(h - h0 - 420) / 90); d.g.cara(h > 1000 ? (e ? "cat" : "happy") : "open", 0.3); if (entra.pasa(`${key}${d.j}`, u, (e ? E.uno : E.dos) + h0 + 420)) { audio.efecto("cae"); shake = Math.max(shake, 0.6); mundo.humo(V(d.px, 0.1, 0.4), 7, { size: 0.8, spread: 2.4 }); mundo.grita(e, 0.9); } });
    if (!L.length) { toma(key, { at: [l * (HUECO + 3), 1.4, 0], ...o, w: 7, h: 4 }, 30); } else { const c = cabe(pts, o); toma(key, { ...o, ...c, w: Math.max(c.w * 1.12, 3.3), h: Math.max(c.h, 2.9) * 1.1, baja: 0.14 }, 30); }
    letrero(h > 620 && h < T_ - 130 ? key : null, () => { const f = el("div", { className: `plantel${e ? "" : " d"}` }, el("h2", { textContent: EQUIPO[e] }), el("div", {}, ...L.map((d) => { const s = room.seats[d.i]; return el("p", {}, s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { textContent: corto(s.name).slice(0, 1).toUpperCase() }), el("span", { style: "display:block;width:auto;height:auto;background:none;font:inherit" }, nombre(s.name, true), el("small", { textContent: PAPEL[e][d.j % 4][1] }))); }))); f.style.setProperty("--c", COLOR[e]); audio.efecto("ficha"); return f; }); return;
  }
  for (const d of guys) d.visible = true;
  if (u < E.muestra) { // frente a frente: agarran la cuerda
    const h = u - E.cara, z = suave(h / R.TOMAS.cara); for (const d of guys) { d.manos = tramo(h, 300, 700); d.patas = d.manos; d.lean = 0.1 + d.manos * 0.2 + Math.sin(ms / 90 + d.i) * 0.015; d.g.cara("cat", 0.3); } mundo.cuerda(0, { tira: mix(0.6, 1, tramo(h, 300, 750)), vib: h > 700 ? 0.5 : 0, fin: finCuerda() }); arena(30); corte.yaw = mix(-0.25, 0.2, z); corte.tilt = 0.12; corte.dist = 15; const c = cabe(guys.length > 1 ? guys.flatMap((d) => [V(d.px + d.l * 0.5, 0, 0.3), V(d.px + d.l * 0.5, 2.1, 0)]) : [V(-4, 0, 0), V(4, 2.1, 0)], corte); Object.assign(corte, c, { id: "cara", baja: 0.1 }); corte.w *= mix(1.1, 1.02, z);
    letrero(h > 320 && h < R.TOMAS.cara - 160 ? "vs" : null, () => { const f = el("div", { id: "vs" }, ...[1, 0].map((e) => { const b = el("b", { textContent: k4[e] > 1 || !QUIEN(e)[0] ? CORTO[e] : corto(suNombre(QUIEN(e)[0].i)) }); b.style.setProperty("--c", COLOR[e]); return b; })); f.insertBefore(el("span", { textContent: "VS" }), f.lastChild); return f; }); if (entra.pasa("vs", u, E.cara + 320)) { audio.efecto("vs"); entra.destello("#fff", 0.6); shake = 0.8; mundo.grita(0, 1); mundo.grita(1, 1); } return;
  }
  letrero(null); const m = u - E.muestra; $("pad").hidden = false; const M = muestra, v2 = guion(m), yo = M.yo; muda_ = yo; if (entra.pasa("corte", u, E.muestra)) { entra.destello("#fff", 0.7); cx = vx = 0; dichos.clear(); audio.ponte("juego"); } dibuja(v2, m, dt, ms, { muda: true }); arena(m < 60 ? 40 : 5); if (m > 5600) { cx *= 0.9; }
  pintaPad(v2, yo, m, { apagado: m > 5500 }); const p = v2.players[yo], g = R.suena(v2, m), bien = R.bits(p.b & ~p.m)[0]; if (m > 2700 && m < 3250) BT.forEach((b) => b.classList.remove("bien")); dedo(m < 5350 && !(m > 2760 && m < 3300), g ? "a" : m > 2050 && m < 2760 ? (M.h.length ? (bien + 1) % 4 : BT.findIndex((b) => b.classList.contains("dale")) >= 0 ? 0 : M.mal ?? 0) : bien, g ? Boolean(p.h) : m - (M.toca ?? -999) < 130); if (M.h.length && m > 2050) M.mal = (bien + 1) % 4;
  if (m < 2250) leccion(T("Toca el que se prende", "Tap the one that lights up"), T("Cada acierto es un jalón", "Every hit is a pull")); else if (m < 3200) leccion(T("Si te equivocas, te resbalas", "Miss and you slip")); else if (m < 5400) leccion(T("¡Silbato! Mantén apretado", "Whistle! Press and hold"), T("El equipo que más aguante da el jalón grande", "The team that holds best gets the big pull")); else leccion(T("¡Al vacío con ellos!", "Into the abyss with them!"));
}
const tramo = (t, a, b) => suave((t - a) / (b - a)); let calor_ = 0; const calor = (meta, dt) => { calor_ += (meta - calor_) * Math.min(1, dt * 2.5); mundo.calor(calor_); };

// ---------- Cada fase ----------
function ronda(v, t, ms, dt) {
  const h = R.RONDA - t; u = null; say(""); calor(0, dt); if (pasa("limpia", t, 0, 9e9)) { mundo.limpia(); entra.destello("#12305e", 1); cx = vx = 0; for (const d of guys) { d.imp = 0; d.g.cara("open"); } } spandam.manos = spandam.pita = 0; spandam.anim = "idle"; enredo.visible = false;
  for (const d of guys) { suelto(d); const q = tramo(t, 300 + d.j * 60, 800 + d.j * 60); d.manos = d.patas = q; d.lean = 0.06 + q * 0.16 + Math.sin(ms / 240 + d.i) * 0.02; d.g.cara(h < 1900 ? "cat" : "open", 0.3); } mundo.cuerda(0, { tira: mix(0.72, 1, tramo(t, 500, 1100)), vib: h < 900 ? 0.5 : 0.1, fin: finCuerda() }); arena(t < 60 ? 40 : 4, { zoom: 0.25 * tramo(t, 400, 2600) }); soga(0); rel(String(v.dura));
  if (propio() >= 0) pintaPad(v, me(), t, { apagado: true }); const final = v.gan[0] === v.gana - 1 && v.gan[1] === v.gana - 1 && v.gana > 1; if (pasa("r", t, 160)) { audio.efecto("ronda"); big(final ? T("¡Ronda final!", "Final round!") : T(`Ronda ${v.ronda}`, `Round ${v.ronda}`), 1.25, "", v.ronda === 1 ? (v.gana > 1 ? T(`Gana quien junte ${v.gana}`, `First to ${v.gana} wins`) : T("Una sola ronda", "A single round")) : ""); }
  for (const n of [2, 1]) if (pasa(`n${n}`, t, R.RONDA - n * 700)) { audio.efecto("cuenta"); big(n === 2 ? T("¿Listos?", "Ready?") : T("¡Agarren!", "Grab on!"), 0.66); }
}
function partida(v0, t0, ms, dt) {
  u = null; const t = now(), v = cuenta(t); if (!v) return; if (v.wait > t) { const n = Math.ceil((v.wait - t) / (R.SIGUE / 3)); if (pasa(`w${v.wait}${n}`, 0, 0) && n > 0) { audio.efecto("cuenta"); big(String(n), 0.8); } }
  if (pasa("ya", t0, 0)) { audio.efecto("ya"); big(T("¡JALA!", "PULL!"), 0.75); mundo.grita(0, 1); mundo.grita(1, 1); rayas(0.5, 300); } const { g, n } = dibuja(v, t, dt, ms), q = tablero(v, t, n), pri = R.prisa(v, t), mio = miEquipo(), mal = mio >= 0 ? -R.lado(mio) * n : Math.abs(n); calor(pri || v.sub ? 1 : 0, dt);
  if (pri && pasa("prisa", t, v.lim - R.PRISA)) { audio.efecto("prisa"); big(T("¡VALE DOBLE!", "DOUBLE POWER!"), 1.1); if (!g) audio.ponte("casi"); } if (q <= 5 && q > 0 && !v.sub && !v.fin && pasa(`q${q}`, 0, 0)) audio.efecto("tic", 1, q <= 3 ? 2 : 1);
  $("orilla").style.opacity = calm ? 0 : clamp((mal - 0.55) / 0.4) * (0.45 + 0.4 * Math.abs(Math.sin(ms / 190))); if ((mal > 0.68 || g) && ms > (partida.lat ?? 0)) { partida.lat = ms + (g ? 620 : 520); audio.efecto("latido", g ? 0.8 : 1); } if (propio() >= 0) pintaPad(v, me(), t, { apagado: v.wait > t || Boolean(v.fin) });
  arena(5, { zoom: g ? 0.35 : Math.abs(n) > 0.6 ? 0.25 : 0 });
}
/** Los que pierden se van uno por uno: la hora en que cada uno llega a la orilla, y cuánto llevaba corrido la cuerda. */
const SALE = 260, CADA = 220, BAJA = 1200, SUBE = 2030, GRAV = 13;
function caen(v, t, ms, dt) {
  const { e: gana, como } = v.fin, l = R.lado(1 - gana), P = QUIEN(1 - gana), G = QUIEN(gana), tiempo = como === "tiempo", T0 = tiempo ? 1150 : 620, ini = clamp(Math.abs(R.nudo(v))) * CORRE * (R.nudo(v) * l < 0 ? 1 : -1), pide = (j) => CORRE + 0.58 + j * SEPARA, k = Math.max(1, P.length), sale_ = (j) => T0 + SALE + j * CADA, uf = sale_(k - 1), abajo_ = uf + BAJA; calor(0, dt); $("orilla").style.opacity = 0; $("pad").hidden = true; spandam.manos = spandam.pita = 0; spandam.anim = "cheer"; spandam.g.cara("happy", 0.2);
  let s = ini; if (t > T0) { let a = T0, b = ini; for (let j = 0; j < k; j++) { const x = sale_(j), y = pide(j); if (t < x) { s = mix(b, y, ((t - a) / (x - a)) ** (j ? 1 : 1.7)); break; } a = x; b = y; s = y; } if (t > uf) s = pide(k - 1) + Math.min(1.2, (t - uf) / 400); } const X_ = -l * s; cx += (X_ - cx) * (t < 80 ? 0.4 : 1); vx = 0;
  if (pasa("fin", t, 0)) { if (tiempo) { audio.efecto("campana"); audio.efecto("silbato3"); big(T("¡TIEMPO!", "TIME!"), 1.05, "", T(`La cuerda quedó del lado de ${gana ? "CP9" : "Luffy"}`, `The rope ended on ${gana ? "CP9" : "Luffy"}'s side`)); } else { audio.efecto("orilla"); entra.destello("#fff", 0.7); rayas(0.8, 400); } shake = 1; } if (pasa("tira", t, T0)) { audio.efecto("tiron"); shake = 1.3; rayas(0.7, 350); mundo.grita(gana, 1); big(T("¡AL VACÍO!", "INTO THE ABYSS!"), 1.1); marcador(v); } soga(gana ? -1 : 1); rel(tiempo && t < T0 ? "0" : "");
  for (const d of G) { suelto(d); const j = -d.l * 0, atras = Math.min(Math.abs(cx), CORRE + 0.7), q = clamp((t - uf) / 260); void j; d.x = d.px + d.l * atras; d.manos = t < uf ? 1 : 0; d.patas = 1; d.lean = t < T0 ? 0.5 : mix(0.8, 0, tramo(t, uf + 500, uf + 900)); d.g.cara(t < T0 ? "cat" : "happy", 0.3); if (t > uf && t < uf + 700) { d.lean = mix(0.8, 1.05, q); d.sq = 0.35 * Math.exp(-(t - uf - 240) / 110) * (t > uf + 240 ? 1 : 0); } else if (t >= uf + 700) { d.lean = 0; d.patas = 0; d.anim = "cheer"; d.gx = -d.l * 0.5; } }
  if (pasa("sentón", t, uf + 240)) for (const d of G) mundo.humo(V(d.x, 0.08, d.z + 0.3), 4, { size: 0.7, spread: 2 });
  for (const d of P) {
    suelto(d); const en = sale_(d.j), h = t - en, final = v.acaba; d.manos = 1;
    if (h < 0) { d.x = d.px + cx; d.corre = t > T0 ? 1 : 0.7; d.lean = t > T0 ? -0.2 : 0.45; d.patas = 0.4; d.g.cara("ouch", 0.3); if (t > T0 && ms > (d.sud ?? 0)) { d.sud = ms + 90; mundo.humo(V(d.x, 0.08, d.z + 0.2), 1, { size: 0.5, hacia: V(-l * 1.6, 0.2, 0) }); } continue; }
    if (pasa(`g${d.i}`, t, en)) { audio.efecto("grito", 0.8, d.j); if (d.i === me()) navigator.vibrate?.([60, 40, 160]); } const lx = (d.j - (k - 1) / 2) * 0.72 * -l, lz = -0.4 + (d.j % 2 ? -0.7 : 0.6) * (k > 1 ? 1 : 0), q = clamp(h / BAJA), suelo = LONA - 0.1; d.g.cara("ouch", 0.3); d.anim = "panic"; d.manos = 0; d.arriba = 1;
    if (h < BAJA) { const s_ = h / 1000, w = Math.min(1, s_ / 0.5); d.x = mix(l * (HUECO - 0.05), lx, sale(q * 1.15)); d.z = mix(d.pz, lz, q); d.y = Math.max(suelo, 0.35 * Math.sin(w * PI) * (s_ < 0.5 ? 1 : 0) - 0.5 * GRAV * s_ * s_); d.rx = s_ * 7 * (d.j % 2 ? 1 : -1); d.visible = true; continue; }
    if (pasa(`b${d.i}`, t, en + BAJA)) { audio.efecto(final ? "lona" : "boing"); mundo.rebota(final ? 0.8 : 1); mundo.dibujo("aro", V(lx, LONA + 0.1, lz), { de: 0.5, a: 3.2, vida: 0.3, alto: 0.5, giro: 0 }); brillos(V(lx, LONA + 0.2, lz), 8, ["#ffffff", "#ffc53a"], { up: 3, spread: 3, size: 0.3, life: 0.5 }); } const r = h - BAJA;
    if (final) { const b = Math.abs(Math.cos(clamp(r / 620) * PI * 1.5)) * (1 - clamp(r / 620)) * (r < 620 ? 1 : 0); d.x = lx * 1.5; d.z = lz; d.y = LONA - 0.16 + mundo.lona.k * 0.8 + b * 0.9; d.arriba = 0; d.anim = r > 300 ? "sit" : "panic"; d.gx = lx * 0.3; d.g.cara(r > 500 ? "cry" : "ouch", 0.3); if (r > 700 && ms > (d.sud ?? 0)) { d.sud = ms + 380; for (const z of [-1, 1]) mundo.dibujo("gota", V(d.x + z * 0.25, d.y + 1.15, d.z + 0.6), { de: 0.14, a: 0.2, vida: 0.5, giro: 0, v: V(z * 1.3, 1.5, 0.4), cae: 6, alto: 1.5 }); } continue; }
    const s_ = r / 1000, v0 = 17.5, y = LONA + v0 * s_ - 0.5 * GRAV * s_ * s_, llega = r >= SUBE - 120 || (s_ > 1.35 && y <= 0), w = clamp(r / SUBE); if (!llega) { d.x = mix(lx, d.px, suave(w)); d.z = mix(lz, d.pz, w); d.y = y; d.rx = s_ * 8; d.vuelta = s_ * 3; d.g.cara(s_ > 1 ? "open" : "ouch", 0.3); } else { if (pasa(`l${d.i}`, t, t)) { d.ll = t; audio.efecto("cae", 0.8); shake = Math.max(shake, 0.4); mundo.humo(V(d.px, 0.1, d.pz + 0.2), 6, { size: 0.7, spread: 2.2 }); } d.arriba = 0; d.anim = "idle"; d.sq = 0.5 * Math.exp(-(t - (d.ll ?? t)) / 90); d.lean = 0; d.g.cara("ouch", 0.3); mundo.dibujo("estrellita", V(d.x + Math.sin(ms / 160) * 0.5, 2.1, d.z + Math.cos(ms / 160) * 0.4), { de: 0.18, a: 0.16, vida: 0.08, giro: ms / 200 }); }
  }
  mundo.cuerda(cx, { tira: t < uf ? 1 : 1 - clamp((t - uf) / 350), vib: t < uf ? 1.2 : 0, fin: finCuerda() }); const cerca = sale_(0) + 330;
  if (t < T0) { const o = { yaw: l * 0.55, tilt: 0.12, dist: 8 }; toma("filo", { ...o, at: [l * (HUECO + 0.5), 1, 0], w: ancha() ? 6.6 : 3.9, h: 3.4 }, tiempo ? 7 : 40); }
  else if (t < cerca) toma("filo2", { yaw: l * 0.42, tilt: 0.2, dist: 10, at: [l * (HUECO + 0.7), 0.5, 0], w: ancha() ? 9 : 4.9, h: 5 }, 9);
  else if (t < abajo_ + (v.acaba ? 1500 : 260)) { const z = tramo(t, cerca, abajo_); toma("vacio", { yaw: l * mix(0.22, 0.08, z), tilt: mix(0.5, v.acaba && t > abajo_ + 200 ? 0.3 : 0.46, z), dist: 13, at: [0, mix(-4.5, v.acaba && t > abajo_ ? LONA + 0.9 : -6.6, z), 0], w: ancha() ? 11 : 5.6, h: mix(9, v.acaba && t > abajo_ ? 4.6 : 8.6, z) }, 6); }
  else if (!v.acaba) { arena(t < abajo_ + 330 ? 7 : 5); if (pasa("dice", t, abajo_ + 300)) { const mio = miEquipo(); big(mio < 0 ? T(`¡Ronda de ${gana ? "CP9" : "Luffy"}!`, `${CORTO[gana]} takes the round!`) : mio === gana ? T("¡Ronda suya!", "Your round!").replace("suya", k4[gana] > 1 ? "de ustedes" : "tuya") : T(`¡Ronda de ${gana ? "CP9" : "Luffy"}!`, `${CORTO[gana]} takes the round!`), 1.9, mio >= 0 && mio !== gana ? "mal" : "", T(`${CORTO[1]} ${v.gan[1]} – ${v.gan[0]} ${CORTO[0]}`, `${CORTO[1]} ${v.gan[1]} – ${v.gan[0]} ${CORTO[0]}`)); audio.efecto(mio >= 0 && mio !== gana ? "pierde" : "punto"); audio.ponte("calma"); } }
  else { const w0 = abajo_ + 1500, z = tramo(t, w0, R.FINAL); for (const d of G) { d.x = d.px; d.z = d.pz + (d.j % 2 ? 0.2 : 0.5); d.lean = 0; d.patas = 0; d.manos = 0; d.anim = (d.j + Math.floor((t - w0) / 1500)) % 2 ? "cheer" : "dance"; d.gx = -d.l * 0.35; } const o = { yaw: -l * mix(-0.5, -0.2, z) * -1, tilt: 0.1, dist: 10 }, c = cabe(G.flatMap((d) => [V(d.px - 0.66, 0, 0.5), V(d.px + 0.66, 2.3, 0.5)]), o); toma("gana", { ...o, ...c, w: Math.max(3.4, c.w * 1.15), h: Math.max(3.1, c.h * 1.12), baja: 0.24 }, t < w0 + 60 ? 40 : 5); if (pasa("gana", t, w0 + 60)) { const own = miEquipo() === gana, uno = k4[gana] < 2; $("top").hidden = true; big(own ? (uno ? T("¡Ganaste!", "You win!") : T("¡Ganaron!", "You win!")) : uno ? T(`¡Gana ${corto(suNombre(G[0].i))}!`, `${corto(suNombre(G[0].i))} wins!`) : T(`¡Gana ${gana ? "el CP9" : "Luffy"}!`, `${CORTO[gana]} wins!`), 3.4, "abajo", T(`${CORTO[1]} ${v.gan[1]} – ${v.gan[0]} ${CORTO[0]}`, `${CORTO[1]} ${v.gan[1]} – ${v.gan[0]} ${CORTO[0]}`)); audio.efecto("gana"); entra.destello("#ffe9a8", 0.8); } for (let i = 0; i < 6; i++) if (pasa(`c${i}`, t, w0 + 200 + i * 620)) cuete(gana); }
}
function espera(ms, dt) { u = null; calor(0, dt); for (const d of guys) { suelto(d); d.manos = d.patas = 0; } spandam.manos = spandam.pita = 0; spandam.anim = "wave"; if (ensayo) { const t = now(); ensaya(t); dibuja(eco, t, dt, ms); pintaPad(eco, me(), t); } else mundo.cuerda(0, { tira: 0.8, fin: finCuerda() }); room.seats.forEach((s, i) => { if (guys[i]) guys[i].visible = s.here || Boolean(ensayo && i !== me() && s.here); }); arena(4); }

// ---------- Cada cuadro ----------
let view = null, last = performance.now(), idToma = "";
function camara(dt) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), top = shown($("top")), pad = shown($("pad")), esp = shown($("espera")), lec = shown($("leccion")), cine = document.documentElement.classList.contains("cine"), c = corte, lados = pad && wide && !document.body.classList.contains("teclas") && !document.body.classList.contains("ver") ? BT[0].offsetWidth + 20 : 0; if (!c) return;
  const free = { top: ended ? 14 : cine ? H * 0.05 : lec ? lec.bottom + 10 : esp ? esp.bottom + 8 : top ? top.bottom + (wide ? 4 : 14) : 20, bottom: pnl && !wide ? H - pnl.top + 8 : cine ? H * 0.06 + (c.baja ?? 0) * H : pad && !wide ? pad.height + 4 : pad && wide && !lados ? pad.height + 12 : lados && !$("aguanta").hidden ? $("aguanta").offsetHeight + 20 : 24 + (c.baja ?? 0) * H, left: lados ? lados : 4, right: wide && pnl ? W - pnl.left + 10 : lados ? lados : 4 };
  const [x, y, z] = c.at, goal = { x, y, z, w: c.w, h: c.h, yaw: c.yaw, tilt: c.tilt, dist: c.dist, ...free }, nueva = idToma !== c.id, cut = !view || (nueva && c.sig > 20); idToma = c.id;
  if (cut) view = goal; else { const e = 1 - Math.exp(-(calm ? 40 : c.sig > 20 ? 60 : c.sig) * dt); for (const key in goal) view[key] += (goal[key] - view[key]) * e; }
  shake = Math.max(0, shake - dt * 2.8); const q = calm ? 0 : Math.min(1.7, shake) ** 2 * 0.07, ms = performance.now(), at = V(view.x, view.y, view.z), D = view.dist; stage.encuadre({ at, width: view.w, height: view.h, dist: D }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * D, at.y + Math.sin(view.tilt) * D + Math.sin(ms / 17) * q, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * D); at.x += Math.sin(ms / 13) * q; camera.lookAt(at); camera.updateMatrixWorld();
}
/** Los nombres sobre cada quien. Si dos se enciman, el de atrás sube. */
function letras() {
  const list = [], son = $("mute").getBoundingClientRect(), abajo = $("pad").hidden || ancha() ? innerHeight : $("pad").getBoundingClientRect().top, lado = $("panel").hidden || !ancha() ? innerWidth : $("panel").getBoundingClientRect().left, top = $("top").hidden ? 4 : $("top").getBoundingClientRect().bottom + 4, piso = $("panel").hidden || ancha() ? abajo : $("panel").getBoundingClientRect().top;
  tags.forEach((g, i) => { const d = guys[i]; g.hidden = !d?.visible || /^(vacio|lugar|spandam|filo)/.test(idToma) || d.y < -0.5 || d.y > 2.6 || Boolean(puesto_); if (g.hidden) return; const h = d.g.bones.head; a1.setFromMatrixPosition(h.matrixWorld); a1.y += 0.92; const [x, y] = project(a1); if (x < -20 || x > lado + 20 || y > piso + 30) { g.hidden = true; return; } list.push({ g, x, y, w: g.offsetWidth, h: g.offsetHeight, z: a1.distanceTo(camera.position) }); });
  list.sort((a, b) => a.z - b.z); const puestos = []; for (const q of list) { let x = clamp(q.x, q.w / 2 + 3, lado - q.w / 2 - 3), y = Math.min(q.y, piso - 4); for (let n = 0; n < 8; n++) { const c = puestos.find((p) => Math.abs(p.x - x) < (p.w + q.w) / 2 + 2 && y > p.y - p.h - 2 && y - q.h < p.y + 2); if (!c) break; y = c.y - c.h - 3; } y = Math.max(top + q.h, y); if (son.width && x + q.w / 2 > son.left - 3 && y > son.top - 3 && y - q.h < son.bottom + 3) x = son.left - q.w / 2 - 4; puestos.push({ x, y, w: q.w, h: q.h }); q.g.style.setProperty("--at", `translate(${x}px,${y}px) translate(-50%,-100%)`); }
}
/** Pone a una persona donde dijo el director. */
function muevePersona(d, dt, ms) {
  const { g } = d; g.root.visible = d.visible; if (!d.visible) return; const sigue = (a, b, k) => a + (b - a) * (1 - Math.exp(-dt * k)); d.giro = Math.abs(d.gx - d.giro) > 2 ? d.gx : sigue(d.giro, d.gx, 12); d.lx = sigue(d.lx, d.lean, 20); d.pa = sigue(d.pa, d.patas, 20); d.ma = sigue(d.ma, d.manos, 22); d.ar = sigue(d.ar, d.arriba, 22); d.squash = sigue(d.squash, d.sq, 34); d.imp *= Math.exp(-dt * 8);
  const s = d.squash; g.anima(d.anim); g.root.scale.set(1 + s * 0.3, 1 - s * 0.34, 1 + s * 0.3); g.root.position.set(d.x, d.y, d.z); g.root.rotation.set(d.rx - d.lx, d.giro + d.vuelta, d.rz); if (d.rx && !d.pilar) { g.root.position.y += (1 - Math.cos(d.rx)) * 0.9; const f = -Math.sin(d.rx) * 0.9; g.root.position.x += f * Math.sin(d.giro + d.vuelta); g.root.position.z += f * Math.cos(d.giro + d.vuelta); }
  for (const n of SOLOS) g.bones[n].quaternion.copy(d.rest[n]); g.update(dt); for (const n of SOLOS) d.rest[n].copy(g.bones[n].quaternion);
  if (d.pa > 0.02 || d.corre > 0.02) { const c = d.corre * Math.sin(ms / 42 + (d.i ?? 0)) * 0.75; turn(g, "thighL", X, -0.42 * d.pa - c); turn(g, "thighR", X, -0.08 * d.pa + c); for (const q of ["L", "R"]) turn(g, `foot${q}`, X, clamp(d.lx, -0.3, 0.8) * 0.9 + (q === "L" ? 0.3 : 0) * d.pa); } g.root.updateMatrixWorld(true);
  if (d.ma > 0.02 && d.l) for (const [q, a] of [["L", 0.6], ["R", 0.36]]) { const at = V(d.x - d.l * (d.l > 0 === (q === "L") ? a : 0.96 - a), CUERDA, 0.02); apunta(g, `upper${q}`, `fore${q}`, at, d.ma); apunta(g, `fore${q}`, `hand${q}`, at, d.ma); }
  if (d.ar > 0.02) for (const [q, z] of [["L", 1], ["R", -1]]) { const at = g.root.localToWorld(V(z * (1.3 + Math.sin(ms / 60) * 0.3), 2.1 + Math.cos(ms / 50) * 0.3, 0.3)); apunta(g, `upper${q}`, `fore${q}`, at, d.ar); apunta(g, `fore${q}`, `hand${q}`, at, d.ar); }
  if (d.pilar && d.pita) { const at = g.root.localToWorld(V(0.1, 0.96, 0.72)); apunta(g, "upperL", "foreL", at, 1); apunta(g, "foreL", "handL", at, 1); }
}
function loop(ms) {
  const real_ = Math.min(0.05, (ms - last) / 1000), dt = real_ * ritmo; last = ms; requestAnimationFrame(loop); if (!room || !crew || !guys.length) return; const v = playing() ? room.view : null, dp = paused() ? 0.0001 : dt; spandam.rx = spandam.vuelta = spandam.sq = spandam.lean = 0; spandam.x = PILAR.x; spandam.y = PILAR.y; spandam.z = PILAR.z; spandam.gx = Math.sin(ms / 1700) * 0.3; spandam.visible = true;
  if (!v) espera(ms, dt); else if (!ended) { const t = now(); if (v.phase === "intro") intro(v, t, ms, dp); else if (v.phase === "ronda") ronda(v, t - v.at, ms, dp); else if (v.phase === "jala") partida(v, t - v.at, ms, dp); else if (v.phase === "cae") caen(v, t - v.at, ms, dp); }
  else { const e = v.gan[0] >= v.gana ? 0 : 1, G = QUIEN(e); calor(0, dt); mundo.cuerda(0, { tira: 0.2, fin: finCuerda(), ver: false }); for (const d of guys) { suelto(d); d.visible = d.e === e; d.manos = d.patas = 0; d.gx = -d.l * 0.25; d.anim = (d.j + Math.floor(ms / 2600)) % 2 ? "cheer" : "dance"; d.g.cara("happy", 0.3); } spandam.anim = "sit"; if (G.length) { const o = { yaw: R.lado(e) * 0.22, tilt: 0.05, dist: 10 }, c = cabe(G.flatMap((d) => [V(d.px - 0.66, 0.1, 0.4), V(d.px + 0.66, 2.5, 0.4)]), o); toma("podio", { ...o, ...c, w: Math.max(3, c.w * 1.1) }, idToma === "podio" ? 5 : 40); } }
  for (const d of guys) muevePersona(d, dp, ms); muevePersona(spandam, dp, ms); camara(dt); letras(); pintaGlobo(); mundo.mueve(dp, ms); stage.pintar(dp);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
async function calienta() { arena(40); camara(0.1); for (const d of guys) { suelto(d); muevePersona(d, 0.016, 0); } enredo.visible = true; mundo.mueve(0.016, 0); stage.pintar(0.016); await stage.calienta(crew, [spandam.g, ...guys.map((d) => d.g)], mundo.dibujos); mundo.limpia(); enredo.visible = false; view = null; }
/** El reloj de la prueba: `__jala.ritmo = 0.2` la pone en cámara lenta (0 = quieta) para revisar cada momento. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  real = hora; const nombres = (HASH.get("a") ?? "@tu,@roy,@neto97,@belze_deuz").split(",").slice(0, 8), own = HASH.has("ver") || HASH.has("bucle") ? -1 : Math.max(0, (Number(HASH.get("yo")) || 1) - 1), num = (k) => (HASH.has(k) ? Number(HASH.get(k)) : undefined), lag = num("lag") || 0, o = { level: num("d") || 2, gana: num("g"), dura: num("dura"), silbatos: num("silbatos"), ...(HASH.has("cambia") ? { cambia: HASH.get("cambia") === "1" } : {}), lugares: nombres.map((_, i) => i) };
  const m = { t: "s", me: own, level: o.level, status: "waiting", error: null, places: null, stakes: { berries: [40, 10], prizes: [] }, seats: nombres.map((name, i) => ({ name, avatar: null, color: i, here: !(HASH.has("espera") && i > 0) })), view: null }; if (HASH.has("espera") || nombres.length < 2) { sala = { jugada() {}, ahora: hora, salir() {} }; return estado(m); }
  const s = R.create(nombres.length, num("seed") || (Math.random() * 2 ** 32) >>> 0, hora() + 200, o), tarde = (f) => (lag ? setTimeout(f, lag) : f()), send = () => { const q = { ...m, status: s.over ? "done" : "playing", view: copia(R.view(s)), places: R.places(s) }; tarde(() => estado(q)); };
  if (HASH.has("ya")) R.advance(s, hora()); const mueve = (i, d) => { const t = hora(), va = R.move(s, i, d, t); if (va) { const q = R.ligero(s, i, d); if (q) tarde(() => pedacito(copia(q))); } return va; }; sala = { jugada: (d) => tarde(() => mueve(own, d)), ahora: hora, salir() {} }; const solos = crearBots(nombres.map((_, i) => i).filter((i) => i !== own || SOLO));
  setInterval(() => { const t = hora(); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (!demo.quietos) solos(s, t, (i, d) => mueve(i, d)); if (any) send(); }, 12); demo.s = s; demo.send = send; demo.fase = (f) => { const t = hora(); while (s.phase !== f && !s.over) R.advance(s, t); send(); }; estado(m); send();
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); mundo = crearMundo(stage); await document.fonts?.load?.('400 80px "Lilita One"').catch(() => {});
    spandam = persona(c.crear({ color: "#8d74bd", ropa: TRAJES.spandam.ropa }), { pilar: true, i: 9 }); enredo = mundo.enredo(); spandam.g.root.add(enredo); enredo.visible = false; await spandam.g.lista; progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA || (DEMO && HASH.has("ver"))); if (DEMO) demo(); else estado(room); await calienta(); vivo = true; last = performance.now(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.__jala = { get room() { return room; }, get guys() { return guys; }, get eco() { return eco; }, get mundo() { return mundo; }, get toma() { return corte; }, get mios() { return mios; }, get view() { return view; }, stage, camera, set ritmo(r) { hora(); ritmo = r; }, get ritmo() { return ritmo; }, demo, t: () => room.view && now() - room.view.at };
