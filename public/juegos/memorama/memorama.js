// «Los recuerdos de Pudding»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en memorama-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&d=2][&juntos=1][&tab=0][&ver=1][&solo=1][&yo=2][&lag=160][&bucle=1][&ya=1][&espera=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres)
// Un solo control: tocar una carta. Con teclado, flechas y Enter. El teléfono no sabe qué hay en una carta hasta que alguien la voltea: la tuya empieza a girar al instante y enseña su cara en cuanto contesta la sala.
import * as THREE from "three";
import * as REGLAS from "./memorama-reglas.js";
import * as audio from "./memorama-audio.js";
import { crearBots } from "./memorama-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { noCargo } from "../motor/carga.js";
import { ALTO, crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brota = (k) => { const q = clamp(k); return 1 + 2.7 * (q - 1) ** 3 + 1.7 * (q - 1) ** 2; };
const CONFETI = ["#ffc53a", "#ffffff", "#ff8fb0", "#3fb0c4", "#ffe89a"];
const { VOLTEA, PAR, AVISA, MUEVE, REPARTE, CASTIGO, NIVEL } = REGLAS, VUELO = 430;
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage;
let mundo, crew, pud, ojos = [], guys = [], podio = [], shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), tmp = V(), tmp2 = V(), tmp3 = V();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }

// ---------- Estado ----------
const copia = (x) => JSON.parse(JSON.stringify(x)); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], ended = false, seenPhase = "", vivo = false, quieto = false, countdown = 9;
/** `ensayo` = la práctica mientras esperas. */
let ensayo = null;
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
const color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const hechas = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 420) => { if (e < ms || hechas.has(k)) return false; hechas.add(k); return vivo && e - ms < tarde; };
const vista = () => ensayo ?? (playing() ? room.view : null);
const nombreDe = (k) => mundo.lote?.l?.[k]?.[0] ?? T(`la ${k + 1}`, `#${k + 1}`);

// ---------- Dónde va cada cosa ----------
/** El plano: cuántas columnas y de qué tamaño salen MÁS GRANDES las cartas en esta pantalla. Parada: la gente abajo. Ancha: la gente a los lados. */
let PL = null; const ancha = () => innerWidth >= innerHeight * 1.35;
function plano(nC = PL?.nC ?? 24, nP = Math.max(1, guys.length)) {
  const W = innerWidth, H = innerHeight, w = ancha(), cielo = Math.max(0, $("top").getBoundingClientRect().top), esp = !w && ensayo && !$("espera").hidden ? Math.round($("espera").getBoundingClientRect().bottom) : 0, arriba = w ? 0 : Math.max(esp, Math.round(cielo + (H < 700 ? 52 : 60))), key = [W, H, arriba, nC, nP, Boolean(ensayo)].join(); if (PL?.key === key) return PL;
  const h = H - arriba, p = { key, nC, nP, w: 0, arriba, ancha: w }; let aw, ah, pies;
  if (w) { const Hv = 8.3, Wv = (Hv * W) / H, lado = Math.ceil(nP / 2), col = lado > 2 ? 2 : 1, sw = col * 1.45 + 0.35; Object.assign(p, { Wv, Hv, base: 0.5, pud: 1.15, sobre: 1.62, lado, col, talla: lado > 2 ? 0.56 : 0.62 }); pies = 0; aw = Math.min(Wv - sw * 2, ensayo ? Wv * 0.45 : 99); ah = Hv - p.base - p.sobre; }
  else { const Wv = Math.max(7, (10.4 * W) / h), Hv = (Wv * h) / W, caben = Math.max(1, Math.floor(Wv / 1.42)), filas = nP > caben ? 2 : 1; Object.assign(p, { Wv, Hv, base: 0.86, pud: 1.3, sobre: 1.72, filas, talla: filas > 1 ? 0.52 : 0.6 }); pies = filas > 1 ? 2.72 : 1.72; aw = Wv - 0.3; ah = Hv - p.base - pies - p.sobre; }
  let mejor = null; for (let c = 2; c <= nC; c++) { const f = Math.ceil(nC / c), s = Math.min(1.9, (aw - 0.34) / (c * 1.1), (ah - 0.34) / (f * ALTO * 1.085)), q = s * (nC % c ? 0.93 : 1); if (!mejor || q > mejor.q + 1e-6) mejor = { q, s, c, f }; }
  Object.assign(p, { cols: mejor.c, filasC: mejor.f, s: mejor.s, pasoX: mejor.s * 1.1, pasoY: mejor.s * ALTO * 1.085 }); p.w = p.cols * p.pasoX + 0.34; p.h = p.filasC * p.pasoY + 0.34; p.y = pies + p.h / 2 + Math.max(0, ah - p.h) * 0.5; p.techo = p.y + p.h / 2; PL = p;
  mundo.arma({ ...p, filas: p.filasC }, sitio, nC); mundo.escalones(Array.from({ length: nP }, (_, i) => lugar(i, nP)).filter((q) => q.y > 0.2).map((q) => [q.x, q.y, q.z - 0.1, p.talla * 2.2])); view = null; return p;
}
/** El centro de la carta `c`. La última fila, si no está completa, va centrada. */
function sitio(c) { const f = Math.floor(c / PL.cols), en = f === PL.filasC - 1 ? PL.nC - f * PL.cols : PL.cols; return [((c % PL.cols) - (en - 1) / 2) * PL.pasoX, PL.y + ((PL.filasC - 1) / 2 - f) * PL.pasoY]; }
function lugar(i, n = guys.length) {
  const p = PL; if (p.ancha) { const d = i >= p.lado, k = d ? i - p.lado : i, en = d ? n - p.lado : p.lado, f = Math.floor(k / p.col), hueco = (p.Wv - p.w) / 2, x = p.w / 2 + hueco / 2 + (p.col > 1 ? ((k % 2) - ((en - f * 2 > 1 ? 2 : 1) - 1) / 2) * Math.min(1.5, hueco * 0.47) * (d ? 1 : -1) : 0); return V(d ? x : -x, f ? 2.35 : 0, f ? 0.9 : 1.6); }
  if (p.filas < 2) return V((i - (n - 1) / 2) * Math.min(1.8, (p.Wv - 0.3) / n), 0, 1.5); const a = Math.floor(n / 2), q = Math.min(1.72, (p.Wv - 0.2) / Math.ceil(n / 2)); return i < a ? V((i - (a - 1) / 2) * q, 1.36, 1) : V((i - a - (n - a - 1) / 2) * q, 0, 2.1);
}

// ---------- La gente ----------
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key; for (const g of guys) scene.remove(g.root, g.sombra); $("tags").replaceChildren(); guys = []; tags = []; ensayo = null;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i), g = crew.crear({ color: c, ropa: TRAJES.bombon.ropa, traje: s.traje }); scene.add(g.root); g.sombra = mundo.sombra(0.62); guys.push(Object.assign(g, { i, y: 0, brazo: 0, salta: 0, pena: 0 }));
    const t = el("div", { className: `tag${own ? " me" : ""}${room.seats.length > 4 && !own ? " mini" : ""}` }); t.append(nombre(own ? T("TÚ", "YOU") : s.name), el("span", { className: "gana" })); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
  });
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, clase = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.className = clase || "medio"; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techo() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 12) $("pops").firstChild.remove(); }
/** Globos de lo que dice Pudding: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techo() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techo = () => (PL?.ancha || $("say").hidden || document.documentElement.classList.contains("cine") ? 8 : $("say").getBoundingClientRect().bottom + 4);
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));
const parejas = (n) => T(`${n} ${n === 1 ? "pareja" : "parejas"}`, `${n} ${n === 1 ? "pair" : "pairs"}`);

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera"), juntos = room.previo?.juntos === true;
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.error || room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error, juntos]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: juntos ? T("Todos a la vez: encuentra las parejas antes que los demás. ¡Practica!", "Everyone at once: find the pairs before the others. Practice!") : T("Por turnos: voltea dos cartas. Si son par, te las llevas y sigues. ¡Practica!", "Take turns: flip two cards. If they match, keep them and go again. Practice!") })] : []));
}
function podium() {
  const rank = room.places ?? REGLAS.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [parejas(p.score), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name));
  const racha = (room.view?.players ?? []).map((q, i) => [q.mejor ?? 0, i]).sort((a, c) => c[0] - a[0]), memo = racha[0]?.[0] >= 2 && racha[0][0] > (racha[1]?.[0] ?? 0) ? racha[0] : null;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`).replace(/[_.](?=\w)/g, "$&\u200b") }), list, ...(memo ? [el("div", { className: "malvado" }, el("span", { textContent: T("🧠 Más parejas seguidas:", "🧠 Longest streak:") }), el("b", { textContent: `${arroba(memo[1])} · ${memo[0]}` }))] : []), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["teclas", "say", "big"]) $(id).hidden = true; $("panel").hidden = false; said = ""; document.body.classList.add("podio"); entra.destello("#fff3c4", 0.7); view = null; mundo.limpia();
  for (const o of [mundo.barra, mundo.gradas, mundo.bombones, mundo.bombonB, ...mundo.cartas.map((c) => c.g)]) o.visible = false;
  // Quien ganó, arriba de tres pisos de chocolate; los demás alrededor y Pudding atrás.
  const g3 = new THREE.Group(); [[1.15, 0.55, "#6a3820"], [0.85, 0.5, "#ffb0bf"], [0.58, 0.42, color(won.seat)]].reduce((y, [r, h, c]) => { mundo.pon(g3, mundo.cyl(r, r, h, 0, y + h / 2, 0, 44), c, 0.03); mundo.pon(g3, new THREE.TorusGeometry(r, 0.07, 10, 44).rotateX(PI / 2).translate(0, y + h, 0), "#fff3dc", 0.02); return y + h; }, 0); g3.position.set(0, 0, 3.1); scene.add(g3); podio.push(g3);
  const atras = n > 5 ? [[-2.5, 1.5, 1.1], [2.5, 1.5, 1.1]] : []; for (const [x, y, z] of atras) { const s = new THREE.Group(); mundo.pon(s, new THREE.BoxGeometry(2.9, y, 1.2).translate(x, y / 2, z), "#8a4d30", 0.04); mundo.pon(s, new THREE.BoxGeometry(3, 0.16, 1.3).translate(x, y - 0.05, z), "#fff3dc", 0.03); scene.add(s); podio.push(s); }
  const flaco = innerWidth / innerHeight < 0.7; // en un teléfono parado van más juntos, para que nadie salga cortado
  rank.forEach((p, k) => { const g = guys[p.seat]; g.root.visible = true; tags[p.seat].classList.remove("out", "turno", "penado"); if (!k) { g.podio = V(0, 1.47, 3.1); g.anima("cheer"); g.cara("happy"); } else { const m = k - 1, s = m % 2 ? 1 : -1; g.podio = m < 4 ? V(s * (flaco ? 1.8 + (m >> 1) * 0.95 : 1.9 + (m >> 1) * 1.4), 0, 2.6 - (flaco ? (m >> 1) * 0.5 : 0)) : V(s * (m < 6 ? 1.75 : 3.15), 1.5, 1.1); g.anima("idle"); g.cara(k === n - 1 && n > 2 ? "cry" : "open"); } });
  audio.ponte("fiesta"); audio.volumen(0.16); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, 4, 3.6), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000); if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const k = seats.key; seats(); mundo.baraja(m.previo?.lote, NIVEL[m.level]?.dibujos === false ? 1 : 2); if (vivo && k !== seats.key) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const g = guys[i]; if (g) { g.salta = 1; mundo.lanza("corazon", g.root.position.clone().add(V(0, 1.2, 0)), 5, { size: 0.35 }); } } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); const id = `${v.phase}${v.b}.${v.n}`; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); hechas.clear(); mias = []; guardo = null; llegan = []; cursor = -1; for (const c of pose) Object.assign(c, { f: 0, e: 1, z: 0 }); for (const g of guys) Object.assign(g, { brazo: 0, salta: 0, pena: 0 }); for (const t of tags) t.classList.remove("out", "turno", "penado"); }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); }
function phase(v, antes) { countdown = 9; mias = []; if (v.phase === "reparte") { llegan = []; cursor = -1; } if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); } }

// ---------- Tocar las cartas ----------
/** `mias` = [{ c, t }] las que acabo de tocar y la sala todavía no contesta · `guardo` = un toque un poco antes de tiempo · `cursor` = con el teclado o el ratón encima. */
let mias = [], guardo = null, cursor = -1, tactil = matchMedia("(pointer: coarse)").matches;
const abierta = (v, c) => v.abre.find((o) => o.c === c);
/** ¿Puedo voltear ahorita? */
function puedo(v = vista()) {
  const i = propio(); if (!v || i < 0 || ended || paused() || u !== null || v.phase !== "juega" || !REGLAS.juega(v, i) || real() < v.wait - 60) return false; const t = now(), sin = mias.filter((m) => !abierta(v, m.c)).length;
  if (!v.juntos) return v.turno === i && !v.abre.some((o) => o.x) && v.abre.length + sin < 2 && t < v.until + 100; return t >= v.players[i].libre - 40 && v.abre.filter((o) => o.i === i && !o.x).length + sin < 2;
}
const sirve = (v, c) => c >= 0 && v.mesa[c] < 0 && !REGLAS.movida(v, c) && !abierta(v, c) && !mias.some((m) => m.c === c);
function voltea(c) {
  const v = vista(); if (!v || !sirve(v, c)) return; if (!puedo(v)) { if (v.phase === "juega" && (v.juntos || v.turno === propio() || v.abre.some((o) => o.x))) guardo = { c, t: real() }; return; } guardo = null; const t = now();
  audio.efecto("voltea"); navigator.vibrate?.(10); mias.push({ c, t }); if (ensayo) practicaJuega(c, t); else sala.jugada(v.juntos ? { c, b: v.b, t: Math.round(t) } : { c, n: v.n });
}
const rayo = new THREE.Raycaster(), cara0 = new THREE.Plane(V(0, 0, 1), 0), toque = new THREE.Vector2();
/** Qué carta está debajo del dedo. */
function cual(x, y, v) { rayo.setFromCamera(toque.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera); if (!rayo.ray.intersectPlane(cara0, tmp)) return -1; let m = -1, d = 1; for (let c = 0; c < v.mesa.length; c++) { const [a, b] = sitio(c), q = Math.max(Math.abs(tmp.x - a) / (PL.pasoX * 0.52), Math.abs(tmp.y - b) / (PL.pasoY * 0.52)); if (q < d) { d = q; m = c; } } return m; }
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); tactil = e.pointerType !== "mouse"; window.focus(); if (tactil) cursor = -1; const v = vista(); if (!v || !v.mesa || u !== null || ended) return; voltea(cual(e.clientX, e.clientY, v));
}, { passive: false });
addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse") return; const v = vista(), d = v && puedo(v) ? cual(e.clientX, e.clientY, v) : -1; cursor = d >= 0 && sirve(v, d) ? d : -1; document.body.style.cursor = cursor >= 0 ? "pointer" : ""; }, { passive: true });
addEventListener("keydown", (e) => {
  const v = vista(); if (!v || propio() < 0 || u !== null || ended || e.metaKey || e.ctrlKey) return; const mov = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] }[e.code];
  if (mov) { // la siguiente que se pueda voltear en esa dirección
    e.preventDefault(); audio.abrir(); tactil = false; const [x0, y0] = cursor >= 0 ? sitio(cursor) : [0, PL.y]; let m = -1, d = 1e9; for (let c = 0; c < v.mesa.length; c++) { if (c === cursor || !sirve(v, c)) continue; const [x, y] = sitio(c), a = (x - x0) * mov[0] + (y - y0) * mov[1], b = Math.abs((x - x0) * mov[1]) + Math.abs((y - y0) * mov[0]); if (cursor >= 0 && a < 0.05) continue; const q = Math.abs(a) + b * 2.2; if (q < d) { d = q; m = c; } } if (m >= 0) { cursor = m; audio.efecto("elige"); }
  } else if ((e.code === "Enter" || e.code === "Space") && !e.repeat && cursor >= 0) { e.preventDefault(); audio.abrir(); voltea(cursor); }
});
const teclas = () => { const on = !tactil && propio() >= 0 && !ended && u === null && puedo(); if ($("teclas").hidden === on) $("teclas").hidden = !on; if (on && !$("teclas").firstChild) $("teclas").innerHTML = T("<b>Clic</b> en una carta, o <kbd>flechas</kbd> y <kbd>Enter</kbd>", "<b>Click</b> a card, or <kbd>arrows</kbd> and <kbd>Enter</kbd>"); };

// ---------- La práctica (mientras esperas; también si llegaste primero) ----------
function practica() {
  const t = now(), k = Array.from({ length: 28 }, (_, i) => i).sort(() => Math.random() - 0.5).slice(0, 6), cartas = k.flatMap((q) => [[q, 0], [q, 0]]).sort(() => Math.random() - 0.5);
  ensayo = { practica: true, juntos: false, level: room.level ?? 2, phase: "reparte", at: t, until: t + REPARTE, wait: 0, b: (ensayo?.b ?? 0) + 1, n: 0, total: 1, extra: null, turno: -1, mesa: cartas.map(() => -1), cara: cartas.map((q) => q[0]), abre: [], cambio: null, fallos: 0, players: room.seats.map(() => ({ pts: 0, mal: 0, racha: 0, aus: 0, libre: 0 })) }; olvida();
}
function practicaJuega(c, t) { const s = ensayo, i = me(), a = s.abre.find((o) => !o.x), o = { c, k: s.cara[c], a: 0, i, t, x: 0, z: 0 }; s.abre.push(o); if (!a) return; const par = a.k === o.k; for (const q of [a, o]) { q.x = par ? 1 : 2; q.z = t + VOLTEA + (par ? PAR : 1500); if (par) { q.g = i; s.mesa[q.c] = i; } } if (par) s.players[i].pts += 1; else s.fallos += 1; }
function practican(t) {
  const s = ensayo; if (s.phase === "reparte") { if (t >= s.until) Object.assign(s, { phase: "juega", at: t, until: t + 1e9, turno: me() }); return; } if (s.phase === "fin") { if (t >= s.until) practica(); return; }
  if (s.cambio && t >= s.cambio.t + MUEVE) { s.cambio = null; s.phase = "juega"; } const z = s.abre[0]?.z; if (!z || t < z) return; s.abre = []; if (s.mesa.every((q) => q >= 0)) return Object.assign(s, { phase: "fin", at: t, until: t + 900 });
  if (s.fallos >= 3 && s.level > 1) { const hay = s.mesa.flatMap((q, c) => (q < 0 ? [c] : [])).sort(() => Math.random() - 0.5); s.fallos = 0; if (hay.length > 4) { const [a, b] = hay; [s.cara[a], s.cara[b]] = [s.cara[b], s.cara[a]]; s.cambio = { t: t + AVISA, l: [[a, b]] }; s.phase = "cambia"; } }
}

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): Isla Cacao con el nombre · Pudding · una jugada de muestra. */
const E = { pudding: REGLAS.TOMAS.isla, muestra: REGLAS.TOMAS.isla + REGLAS.TOMAS.pudding }, entra = crearEntrada(); let u = null;
/** La muestra, con lo mismo de la partida: uno falla, al otro le sale par y (si va a pasar en esta dificultad) Pudding cambia dos de lugar. */
function guion(m, t, real0) {
  const t0 = t - m, cambia = NIVEL[real0.level].ciclos.length > 0, v = { muestra: true, juntos: false, level: real0.level, phase: "juega", at: t0, until: t0 + 9e9, wait: 0, b: 0, n: m < 2700 ? 1 : 2, total: 1, extra: null, turno: m < 2700 ? 0 : 1, mesa: Array(12).fill(-1), abre: [], cambio: null, players: guys.map(() => ({ pts: 0, mal: 0, racha: 0, aus: 0, libre: 0 })) };
  const pon = (c, k, i, de, x, xde, z) => { if (m >= z && x === 1) v.mesa[c] = i; if (m < de || m >= z) return; if (x === 1 && m >= xde) v.mesa[c] = i; v.abre.push({ c, k, a: 0, i, t: t0 + de, x: m >= xde ? x : 0, z: m >= xde ? t0 + z : 0, g: i }); };
  pon(1, 0, 0, 500, 2, 1150, 2500); pon(6, 1, 0, 1150, 2, 1150, 2500); pon(4, 2, 1, 2900, 1, 3500, 3500 + VOLTEA + PAR); pon(10, 2, 1, 3500, 1, 3500, 3500 + VOLTEA + PAR); if (m >= 3500 + VOLTEA + PAR) v.players[1].pts = 1; if (cambia && m > 4650) { v.phase = "cambia"; v.cambio = { t: t0 + 5350, l: [[1, 8]] }; v.turno = -1; } return v;
}
function entrada(v, t) {
  u = entra.va(v, t, REGLAS.INTRO); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.pudding - 80, chico: T("Los recuerdos de", "The memories of"), grande: "Pudding" }, fichas: [{ de: E.pudding + 450, a: E.muestra - 80, chico: T("La chocolatera de Isla Cacao", "Cacao Island's chocolatier"), grande: "Pudding" }] });
  if (entra.pasa("brisa", u, 200)) audio.efecto("brisa"); if (entra.pasa("pudding", u, E.pudding)) { entra.destello("#ffe3ea", 0.5); audio.efecto("pudding"); } if (entra.pasa("ojo", u, E.pudding + 2050)) { audio.efecto("ojo"); shake = 0.7; entra.destello("#fff3c4", 0.4); } if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.7); olvida(); }
}

// ---------- Pudding ----------
let ojo = 0, sube = 0, mira = 0, brazos = 0;
/** El tercer ojo: 0 cerrado · 1 abierto. */
function abreOjo(k) { for (const m of ojos) { m.visible = k > 0.03; m.scale.y = Math.max(0.02, k); m.position.y = m.userData.y0 + 1.4 * (1 - m.scale.y); } }
function pudding(v, t, ms, dt) {
  const g = pud, p = PL, s = ms / 1000; let car = "open", anim = "idle", oj = 0, al1 = 0, br = 0, gy = Math.sin(s * 0.6) * 0.08, gx = 0.08, x = 0, y = p.techo - 1.02 * p.pud, z = -0.95, esc = p.pud;
  if (u !== null && u < E.muestra) { const m = u - E.pudding; y = 0; z = 0; esc = 1.3; gx = 0; gy = 0; anim = m < 1700 ? "wave" : "stand"; car = m < 1700 ? "happy" : m < 2050 ? "open" : "cat"; oj = m > 2050 ? 1 : 0; if (m > 150 && m < 1700) globo("pu", T("¡Bienvenidos a mi chocolatería!", "Welcome to my chocolate shop!"), tmp.set(0, 3.05, 0.4), "grande"); else if (m > 2000 && u < E.muestra) globo("pu", T("…¿Seguro que se van a acordar?", "…Sure you'll remember?"), tmp.set(0, 3.05, 0.4), "grande"); }
  else if (ended) { x = 0; y = 1.25; z = 0; esc = 1.75; car = "happy"; anim = "cheer"; gx = 0; }
  else if (v) {
    const o = v.abre.at(-1), c = v.cambio; if (c) { oj = 1; br = 1; al1 = 0.34; car = "cat"; gx = 0.2; const a = sitio(c.l[0][0])[0], b = sitio(c.l[0][1])[0]; gy = clamp(mix(a, b, suave((t - c.t) / MUEVE)) / 7, -0.45, 0.45); } else if (o) { gy = clamp(sitio(o.c)[0] / 7, -0.45, 0.45); gx = 0.2; if (o.x === 1) { car = "happy"; al1 = Math.abs(Math.sin(ms / 130)) * 0.12; } else if (o.x === 2 && t > o.t + VOLTEA) car = "cat"; } else if (v.phase === "cuenta" || v.phase === "reparte") { car = "happy"; br = v.phase === "reparte" ? 0.7 : 0; }
  }
  const q = Math.min(1, dt * 8); ojo += (oj - ojo) * Math.min(1, dt * 11); sube += (al1 - sube) * q; mira += (gy - mira) * q; brazos += (br - brazos) * q; g.root.visible = !(u !== null && u < E.pudding); g.root.position.set(x, y + sube, z); g.root.scale.setScalar(esc); g.root.rotation.set(0, 0, 0); g.anima(anim); g.cara(car, 0.4); g.update(dt); turn(g, "head", X, gx); turn(g, "head", Y, mira); abreOjo(ojo);
  mundo.corazon.visible = ended || (u !== null && u < E.pudding); const agarra = !ended && !(u !== null && u < E.muestra) && brazos < 0.35; mundo.manos.forEach((h, k) => { h.visible = agarra; h.position.set((k ? 1 : -1) * p.pud * 0.86, p.techo + 0.1 + sube * 0.4, 0); h.scale.setScalar(p.pud * 0.95); });
  // Las manos en la orilla de la barra; cuando cambia cartas, las mueve como quien teje.
  if (!ended && !(u !== null && u < E.muestra)) for (const k of [1, -1]) { const L = k > 0 ? "L" : "R"; turn(g, `upper${L}`, Z, k * (0.95 + brazos * (0.7 + Math.sin(ms / 130 + (k > 0 ? 0 : 2)) * 0.35))); turn(g, `upper${L}`, X, -0.5 * (1 - brazos) - brazos * 0.25); }
}

// ---------- Las cartas ----------
const pose = Array.from({ length: 42 }, () => ({ f: 0, e: 1, z: 0 })); /** Las parejas que van volando con quien se las ganó. */ let llegan = [];
function barajas(v, t, ms, dt) {
  for (const m of mundo.cartas) m.g.visible = false; for (const q of mundo.tiras) q.visible = false; const n = v?.mesa?.length ?? 0, on = n && !ended && !(u !== null && u < E.muestra); mundo.barra.visible = mundo.gradas.visible = Boolean(!ended && !(u !== null && u < E.muestra)); mundo.bombones.visible = mundo.bombonB.visible = Boolean(on); if (!on) return; const p = PL, s = p.s, que = puedo(v), borde = p.Wv / 2, cam = v.cambio;
  for (let c = 0; c < 42; c++) {
    const q = pose[c], m = mundo.cartas[c]; if (c >= n) { mundo.bombon(c, tmp, 1, null); continue; } const [x, y] = sitio(c), o = abierta(v, c), mia = mias.find((a) => a.c === c), g = m.g; let px = x, py = y, pz = 0.03, rz = 0, esc = 1, meta = o ? 1 : mia ? 0.46 : 0;
    if (v.mesa[c] >= 0 && !o) { q.f = 0; q.e = 1; q.z = 0; const e = llegan.find((a) => a.cs.includes(c)), k = e ? clamp((t - e.z) / 260) : 1; mundo.bombon(c, tmp3.set(x, y, 0.02), s * brota(k), color(v.mesa[c])); continue; } mundo.bombon(c, tmp, 1, null); g.visible = true;
    if (v.phase === "reparte") { const k = (t - v.at - 250 - c * (1000 / n)) / 420; if (k <= 0) { g.visible = false; continue; } const a = suave(k); px = mix(0, x, a); py = mix(p.techo + 0.5, y, a); pz = 0.03 + Math.sin(a * PI) * 1.4; rz = (1 - a) * (c % 2 ? 3 : -3); esc = mix(0.4, 1, a); if (al(`r${v.b}.${c}`, k, 1, 1)) audio.efecto("pone", c); }
    if (o) mundo.viste(m, o.k, o.a); q.f += clamp(meta - q.f, -dt / 0.22, dt / (mia && !o ? 0.3 : 0.2)); if (Math.abs(meta - q.f) < 0.002) q.f = meta; let ee = 1, ez = 0;
    if (o) { const e = t - o.t, otra = v.abre.some((a) => a.i === o.i && a.t > o.t); ee = v.juntos || v.practica ? (e < 620 ? 1.3 : 1.08) : e < 950 && !otra ? 1.62 : 1.2; ez = (e < 950 && !otra ? 1.1 : 0.4) + v.abre.indexOf(o) * 0.09;
      if (o.x === 1) { const a = t - (o.z - PAR), z = (t - (o.z - VUELO)) / VUELO; if (a > 0) { ee = 1.2 + Math.sin(clamp(a / 420) * PI) * 0.22; ez = 0.9; rz = Math.sin(a / 55) * 0.05 * clamp(1 - a / 700); } if (z > 0) { const k = clamp(z), h = guys[o.g ?? o.i]; if (h) { tmp.copy(h.root.position).add(V(0, p.talla * 2.1, 0.4)); const a1 = k * k; px = mix(x, tmp.x, a1); py = mix(y, tmp.y, a1) + Math.sin(k * PI) * 0.7; pz = mix(0.9, 2.4, k); rz = k * 4; esc = mix(1, 0.24, a1); } } }
      else if (o.x === 2) { const a = t - (o.z - NIVEL[v.level].ve); if (a > 0 && a < 420) rz = Math.sin(a / 24) * 0.09 * (1 - a / 420); } }
    else if (!mia && cam && cam.l.some((l) => l.includes(c))) { ee = 1.06; ez = 0.25; }
    else if (!mia && que && v.phase === "juega") { if (cursor === c) { ee = 1.1; ez = 0.3; } else if (!v.juntos) { const w = Math.sin(ms / 230 - (x + y) * 0.9); ez = Math.max(0, w) * 0.1; ee = 1 + Math.max(0, w) * 0.022; } }
    q.e += (ee - q.e) * Math.min(1, dt * 13); q.z += (ez - q.z) * Math.min(1, dt * 13); esc *= q.e; if (o && q.e > 1.16) { const hw = (s * q.e) / 2 + 0.1; px = clamp(px, -borde + hw, borde - hw); py = Math.min(py, p.techo + 0.35 - (s * q.e * ALTO) / 2 + 0.2); }
    g.position.set(px, py, pz + q.z); g.rotation.set(0, 0, rz); g.scale.setScalar(s * esc); m.gira.rotation.y = -q.f * PI; m.marco.visible = Boolean(o || mia) && q.f > 0.1; if (m.marco.visible) m.marco.material.color.set(color(o ? o.i : propio())); const lado = q.f > 0.5 ? 1 : -1; m.marco.position.z = 0.005 * lado; m.tinta.position.z = 0.02 * lado;
  }
  if (cam) cambiando(v, cam, t, ms);
  for (const e of llegan) if (!e.ya && t >= e.z) { e.ya = true; if (t - e.z < 500 && vivo) { const h = guys[e.g]; h.salta = 1; audio.efecto("llega"); tmp.copy(h.root.position).add(V(0, p.talla * 2.3, 0.5)); pop("+1", tmp, e.g === propio() ? "yo" : "", color(e.g)); mundo.lanza("corazon", tmp, 6, { size: 0.34, colores: [color(e.g), "#ffffff"] }); } } llegan = llegan.filter((e) => t < e.z + 1500);
}
/** Las marca con una tira de película y luego viajan por ella, a la vista de todos. */
function cambiando(v, cam, t, ms) {
  const e = t - (cam.t - AVISA), k = suave((t - cam.t) / (MUEVE - 120)); let j = 0;
  for (const l of cam.l) l.forEach((a, i) => {
    const b = l[(i + 1) % l.length], m = mundo.cartas[a], [ax, ay] = sitio(a), [bx, by] = sitio(b); tmp.set(ax, ay, 0.1); tmp2.set(bx, by, 0.1); mundo.camino(tmp, tmp2, k, m.g.position); m.g.position.z += 0.2; if (k <= 0) { m.g.position.set(ax, ay, 0.4); m.g.rotation.z = Math.sin(ms / 38 + a) * 0.07 * clamp(e / 200); } else m.g.rotation.z = Math.sin(k * PI) * (i % 2 ? 0.3 : -0.3); if (k >= 1) m.g.position.set(bx, by, 0.1); m.g.scale.setScalar(PL.s * (1.06 + Math.sin(clamp(k) * PI) * 0.16)); m.marco.visible = true; m.marco.material.color.set(Math.sin(ms / 70) > 0 || k > 0 ? "#ffc93c" : "#ffffff"); m.gira.rotation.y = 0;
    mundo.tira(j++, tmp, tmp2, suave(e / (AVISA * 0.75)), clamp((1 - k) * 4), PL.s * 0.17, ms);
  });
}

// ---------- La gente en cada cuadro ----------
function gente(v, t, ms, dt) {
  const p = PL, yo = v.muestra ? -1 : propio(), cam = v.cambio; mundo.flecha.visible = mundo.luz.visible = false;
  guys.forEach((g, i) => {
    g.root.visible = g.sombra.visible = !(u !== null && u < E.muestra); if (!g.root.visible) return; const p0 = lugar(i), o = g.root.position, q = v.players[i], turno = !v.juntos && v.turno === i && (v.phase === "juega" || v.phase === "cambia"), mio = v.abre.findLast((a) => a.i === i), fuera = !REGLAS.juega(v, i), pen = v.juntos && v.phase === "juega" && q.libre - t > 60 && mio?.x === 2 || (v.juntos && q.libre - t > VOLTEA); let anim = "idle", car = "open", br = 0;
    if (mio && t - mio.t < 700) { br = 1; anim = "stand"; car = "cat"; } if (mio?.x === 1 && t > mio.t + VOLTEA) { anim = "cheer"; car = "happy"; } else if (mio?.x === 2 && t > mio.t + VOLTEA) { anim = "stand"; car = "ouch"; } else if (turno && !mio) anim = i === yo ? "stand" : "chin"; else if (cam) { anim = "panic"; car = "ouch"; } else if (v.phase === "cuenta") { const m = Math.max(...v.players.map((a) => a.pts)); anim = q.pts === m && m ? "dance" : "idle"; car = q.pts === m && m ? "happy" : "open"; } else if (v.phase === "reparte") anim = i % 2 ? "wave" : "idle"; if (pen) { car = "stars"; anim = "stand"; } if (fuera) { anim = "idle"; car = "open"; br = 0; }
    g.y += ((turno ? 1 : 0) - g.y) * Math.min(1, dt * 9); g.salta = Math.max(0, g.salta - dt * 2.4); g.brazo += (br - g.brazo) * Math.min(1, dt * 14); const bri = Math.sin(g.salta * PI) * 0.35 + (turno && !mio && !paused() ? Math.max(0, Math.sin(ms / 200)) * 0.06 : 0); o.set(p0.x, p0.y + bri, p0.z + g.y * 0.25); g.root.scale.setScalar(p.talla * (1 + g.y * 0.08)); g.root.rotation.set(0, 0, 0); g.anima(anim); g.cara(car, 0.3); g.update(dt); if (g.brazo > 0.02) turn(g, mio && sitio(mio.c)[0] < p0.x ? "upperR" : "upperL", Z, (mio && sitio(mio.c)[0] < p0.x ? -1 : 1) * 1.9 * g.brazo);
    g.sombra.position.set(o.x, p0.y + 0.02, o.z); tags[i].classList.toggle("turno", Boolean(turno && !v.muestra)); tags[i].classList.toggle("out", fuera && !v.practica); tags[i].classList.toggle("penado", Boolean(pen));
    if (turno && !paused() && !v.practica) { mundo.luz.visible = true; mundo.luz.position.set(o.x, p0.y + 0.03, o.z); mundo.luz.scale.setScalar(1 + Math.sin(ms / 150) * 0.08); mundo.luz.material.color.set(i === yo && Math.sin(ms / 150) > 0 ? "#ffffff" : "#ffd23f"); mundo.flecha.visible = !mio; mundo.flecha.position.set(o.x, p0.y + p.talla * 2.95 + Math.abs(Math.sin(ms / 210)) * 0.16, o.z + 0.2); mundo.flecha.material.color.set("#ffd23f"); }
  });
}
/** Lo que pasa una sola vez: se ve y se oye. */
function novedades(v, t) {
  const pre = `${v.muestra ? "m" : v.practica ? "p" : "j"}${v.b}.`, yo = v.muestra ? -1 : propio(), h = t - v.at;
  for (const o of v.abre) {
    const k = `${pre}o${o.c}.${Math.round(o.t / (v.muestra ? 1e9 : 1))}`, eco = mias.findIndex((m) => m.c === o.c); if (eco >= 0) { mias.splice(eco, 1); if (o.i === yo) hechas.add(k); }
    if (al(k, t - o.t, 0)) audio.efecto("voltea"); if (al(`${k}n`, t - o.t, 190) && !v.muestra) { const [x, y] = sitio(o.c); if (v.juntos && o.i !== yo) pop(arroba(o.i), tmp.set(x, y + PL.s * 0.7, 1.4), "chico", color(o.i)); }
    const ult = o.x && !v.abre.some((a) => a !== o && a.x === o.x && a.z === o.z && (a.t > o.t || (a.t === o.t && a.c > o.c))); if (!ult) continue;
    if (o.x === 1) { if (al(`${k}p`, t - (o.z - PAR), 0)) { const cs = v.abre.filter((a) => a.x === 1 && a.z === o.z).map((a) => a.c), g = o.g ?? o.i; llegan.push({ cs, g, z: o.z }); audio.efecto(g === yo ? "par" : "parOtro", Math.min(5, v.players[g].racha ?? 0)); if (g === yo) navigator.vibrate?.([20, 40, 30]); for (const c of cs) { const [x, y] = sitio(c); brillos(tmp.set(x, y, 1.2), 12, ["#ffffff", "#ffe89a", color(g)], { up: 2.4, spread: 2, size: 0.34, life: 0.7 }); mundo.dibujo("aro", tmp.set(x, y, 1.3), { de: PL.s, a: PL.s * 2.4, vida: 0.4, color: color(g) }); } const [x, y] = sitio(o.c); pop((v.players[g].racha ?? 0) > 1 ? T(`¡${v.players[g].racha} seguidas!`, `${v.players[g].racha} in a row!`) : T("¡Par!", "Match!"), tmp.set(x, y + PL.s * 0.6, 1.5), v.juntos && g !== yo ? "seg" : "seg yo"); } if (al(`${k}v`, t - (o.z - VUELO), 0)) audio.efecto("vuela"); }
    if (o.x === 2 && al(`${k}x`, t - (o.z - NIVEL[v.level].ve), 0)) { audio.efecto(o.i === yo ? "mal" : "malOtro"); if (o.i === yo) navigator.vibrate?.(60); for (const a of v.abre) if (a.x === 2 && a.z === o.z) { tmp.copy(mundo.cartas[a.c].g.position).setZ(2.4); mundo.dibujo("tache", tmp, { de: PL.s * 0.4, a: PL.s * 0.85, vida: 0.75, color: "#ff5a4d" }); } }
  }
  mias = mias.filter((m) => t - m.t < 1500 && v.mesa[m.c] < 0);
  if (v.cambio) { const k = `${pre}c${v.muestra ? "" : v.cambio.t}`; if (al(k, t - (v.cambio.t - AVISA), 0, 900)) { audio.efecto("ojo"); shake = 0.5; if (!v.muestra) big(T("¡Cambio!", "Switch!"), 1, "medio"); } if (al(`${k}m`, t - v.cambio.t, 0)) audio.efecto("pelicula"); }
  if (v.muestra || v.practica) return; if (v.phase === "reparte" && al(`${pre}rep`, h, 0, 900)) { audio.efecto("reparte"); if (v.extra) big(T("¡Desempate!", "Tiebreaker!"), 1.7); else if (v.total > 1) big(T(`Tablero ${v.b}`, `Board ${v.b}`), 1.4); }
  if (v.phase === "juega" && !v.juntos && !v.abre.length && al(`${pre}t${v.n}`, t - v.wait, 0, 900)) { const mio = v.turno === yo && yo >= 0; audio.efecto(mio ? "turno" : "pasa"); if (mio) navigator.vibrate?.(30); } if (v.phase === "juega" && v.juntos && al(`${pre}ya`, t - v.wait, 0, 900)) { audio.efecto("turno"); big(T("¡Ya!", "Go!"), 0.8); }
  if (v.phase === "cuenta" && al(`${pre}fin`, h, 0, 900)) audio.efecto("fin");
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V();
function toma() {
  const p = PL, W = innerWidth, H = innerHeight, r = $("panel"), pnl = !r.hidden && r.getBoundingClientRect(), w = W >= H; if (ended) return { x: 0, y: w ? 2.9 : H < 700 ? 2.6 : 3, z: 1, w: guys.length > 3 ? 7.4 : 6, h: w ? 7.8 : H < 700 ? 6 : 7.4, tilt: 0.14, dist: 20, yaw: 0, e: 9, top: 20, bottom: pnl && !w ? H - pnl.top + 26 : 20, left: 0, right: w && pnl ? W - pnl.left : 0 };
  if (u !== null && u < E.muestra) { const libre = entra.libre; if (u < E.pudding) { const q = calm ? 0.6 : paso(u, 0, E.pudding); return { x: 0, y: mix(7.5, 9, q), z: -26, w: mix(w ? 64 : 34, w ? 52 : 28, q), h: mix(36, 30, q), tilt: mix(0.3, 0.13, q), yaw: calm ? 0.1 : mix(-0.62, 0.16, q), dist: 76, corte: true, ...libre }; } const m = u - E.pudding, q = calm ? 1 : suave((m - 1700) / 500); return { x: 0, y: mix(1.75, 2.15, q), z: 0, w: mix(4.4, 3, q), h: mix(5.2, 3.3, q), tilt: 0.04, yaw: calm ? 0 : mix(-0.22, 0.05, paso(m, 0, 1700)), dist: 18, corte: true, ...libre }; }
  return { x: 0, y: p.Hv / 2 - p.base, z: 0, w: p.Wv, h: p.Hv, tilt: 0.06, dist: 34, yaw: 0, e: 9, top: p.arriba, bottom: 0, left: 0, right: 0 };
}
function frameCamera(dt) {
  const goal = toma(), { e = 9, corte } = goal; delete goal.e; delete goal.corte; if (corte || !view || view.corte) view = { ...goal }; else { const q = 1 - Math.exp(-e * dt); for (const k in goal) view[k] = view[k] == null ? goal[k] : view[k] + (goal[k] - view[k]) * q; } view.corte = corte;
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(2.2, shake * shake) * 0.1 * (view.w / 7), ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(innerWidth, innerHeight); pintaGlobos();
}
const raiz = document.documentElement.style;
/** Los nombres a los pies de cada quien, sin encimarse. */
function etiquetas(W, H) {
  const cine = u !== null && u < E.muestra, puestos = []; if (!cine && !ended && guys.length) { const l = guys.map((_, i) => lugar(i)), f = l.flatMap((a, i) => l.filter((b, j) => j > i && Math.abs(a.y - b.y) < 0.1).map((b) => Math.abs(a.x - b.x))), d = Math.min(3, ...f), [a0] = project(tmp.set(0, 0, 1.5)), [a1] = project(tmp2.set(d, 0, 1.5)), cabe = `${Math.round(Math.abs(a1 - a0) - 5)}px`; if (raiz.getPropertyValue("--an") !== cabe) raiz.setProperty("--an", cabe); }
  tags.forEach((g, i) => {
    const w = guys[i]; g.hidden = cine || !w.root.visible; if (g.hidden) return; if (ended) { if (!w.podio) return void (g.hidden = true); const [x, y] = project(tmp.copy(w.podio).add(V(0, 0, 0.5))), q = enPodio(g, x, y); if (q) puestos.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight }); return; }
    const p0 = lugar(i), [x, y] = project(tmp.copy(p0).add(V(0, -0.02, 0.5))), a = g.offsetWidth; puestos.push({ g, x: clamp(x, a / 2 + 3, W - a / 2 - 3), y: Math.min(y, H - g.offsetHeight - 3), w: a, h: g.offsetHeight });
  });
  puestos.forEach((q, k) => { for (let n = 0; n < 6; n++) { const o = puestos.slice(0, k).find((r) => Math.abs(r.x - q.x) < (r.w + q.w) / 2 + 2 && q.y < r.y + r.h + 2 && r.y < q.y + q.h + 2); if (!o) break; q.y = o.y + o.h + 3; } q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`); });
}

// ---------- Lo que se lee ----------
let musica = ""; const pista = (m) => { if (musica !== m) audio.ponte((musica = m)); };
function script(v, t) {
  const yo = propio(), r = $("reloj"), corre = v && !ended && !paused() && u === null && !ensayo && v.phase === "juega" && (v.juntos || !v.abre.some((o) => o.x)); r.hidden = !corre;
  if (corre) { const todo = v.juntos ? REGLAS.TOPE : NIVEL[v.level].elige, falta = v.until - Math.max(t, v.wait || 0); r.firstChild.style.transform = `scaleX(${clamp(falta / todo).toFixed(4)})`; r.classList.toggle("ya", falta < (v.juntos ? 15000 : 2500)); if (falta < 2600 && falta > 0 && (v.juntos || v.turno === yo) && yo >= 0) { const q = Math.ceil(falta / 500); if (al(`q${v.b}.${v.n}.${v.abre.length}.${q}`, 0)) audio.efecto("tic"); } }
  tags.forEach((g, i) => { const e = g.querySelector(".gana"), n = v && !v.practica && !ended ? String(v.players[i]?.pts ?? 0) : ""; if (e.textContent !== n) e.textContent = n; });
  if (!v || ended || ensayo) { if (ensayo) pista("calma"); return; } if (paused()) return say(T("Pausa", "Paused"), "");
  if (v.phase === "intro") {
    const m = u - E.muestra; if (m < 0) { pista(u < E.pudding ? "calma" : "nada"); return say(""); } pista("calma"); if (v.juntos) return m < 2700 ? say(T("¡Todos a la vez!", "Everyone at once!"), T("Voltea dos. Si no son par, esperas un momento", "Flip two. No match? You wait a moment")) : m < 4650 ? say(T("Si son par, es tuyo", "A match is yours"), T("Aunque la primera la haya volteado otra persona", "Even if someone else flipped the first one")) : NIVEL[v.level].ciclos.length ? say(T("¡Ojo! Pudding cambia cartas", "Watch out! Pudding moves cards"), T("Síguelas con la mirada", "Keep your eyes on them")) : say(T("Gana quien junte más parejas", "Most pairs wins"), "");
    return m < 1150 ? say(T("En tu turno volteas dos cartas", "On your turn, flip two cards"), "") : m < 2700 ? say(T("¿No son par? Se tapan", "No match? They flip back"), T("y le toca a quien sigue", "and it's the next player's turn")) : m < 4650 ? say(T("¡Par! Te las llevas", "Match! You keep them"), T("y vuelves a jugar", "and go again")) : NIVEL[v.level].ciclos.length ? say(T("¡Ojo! Pudding cambia cartas", "Watch out! Pudding moves cards"), T("Síguelas con la mirada", "Keep your eyes on them")) : say(T("Gana quien junte más parejas", "Most pairs wins"), "");
  }
  const faltan = T(`Quedan ${REGLAS.quedan(v) / 2} parejas`, `${REGLAS.quedan(v) / 2} pairs left`).replace("Quedan 1 parejas", "Queda 1 pareja").replace("1 pairs", "1 pair"), tab = v.total > 1 && !v.extra ? `${v.b}/${v.total} · ` : "", otro = NIVEL[v.level].dibujos ? T("Mismo personaje, otro dibujo", "Same character, different art") : "";
  if (v.phase === "reparte") { pista("fiesta"); return v.extra ? say(T("¡Desempate!", "Tiebreaker!"), T("La primera pareja gana", "First match wins")) : say(v.total > 1 ? T(`Tablero ${v.b} de ${v.total}`, `Board ${v.b} of ${v.total}`) : T("¡A juntar parejas!", "Find the pairs!"), otro || parejas(v.mesa.length / 2)); }
  if (v.phase === "cambia") { pista("intriga"); return say(T("¡Pudding cambia cartas!", "Pudding is moving cards!"), T("Síguelas con la mirada", "Keep your eyes on them")); }
  if (v.phase === "cuenta") { pista("fiesta"); const m = Math.max(...v.players.map((p) => p.pts)), l = v.players.flatMap((p, i) => (p.pts === m ? [i] : [])); return l.length === 1 ? say(l[0] === yo ? T("¡Vas ganando!", "You're ahead!") : T(`${arroba(l[0])} va ganando`, `${arroba(l[0])} is ahead`), T(`Lleva ${parejas(m)}`, `${parejas(m)}`).replace("Lleva", l[0] === yo ? "Llevas" : "Lleva")) : say(T("¡Van empatados!", "It's a tie!"), parejas(m)); }
  if (v.phase !== "juega") return; pista(REGLAS.quedan(v) <= 8 || v.extra ? "intriga" : "calma"); const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("tic"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), ""); }
  if (v.juntos) { const p = v.players[yo], e = p ? (p.libre - t) / 1000 : 0, mia = v.abre.find((o) => o.i === yo && !o.x); if (v.cambio) return say(T("¡Pudding cambia cartas!", "Pudding is moving cards!"), T("Síguelas con la mirada", "Keep your eyes on them")); if (yo >= 0 && !REGLAS.juega(v, yo)) return say(T("¡Desempate!", "Tiebreaker!"), T("La primera pareja gana", "First match wins")); if (e > 0.4) return say(T(`No eran par. Espera ${Math.ceil(e)}…`, `No match. Wait ${Math.ceil(e)}…`), tab + faltan); return say(mia ? T(`Busca a ${nombreDe(mia.k)}`, `Find ${nombreDe(mia.k)}`) : yo >= 0 ? T("¡Encuentra las parejas!", "Find the pairs!") : T("¡Todos a la vez!", "Everyone at once!"), tab + faltan); }
  const o = v.abre[0], mio = v.turno === yo && yo >= 0, par = v.abre.find((a) => a.x === 1); if (par) return say(T(`¡Par de ${nombreDe(par.k)}!`, `${nombreDe(par.k)} match!`), v.extra || !REGLAS.quedan(v) ? "" : mio ? T("¡Te toca otra vez!", "Go again!") : T(`${arroba(v.turno)} sigue`, `${arroba(v.turno)} goes again`)); if (v.abre.some((a) => a.x === 2)) return say(T("No son par", "No match"), otro || T("¡Acuérdate dónde están!", "Remember where they are!"));
  if (o) return say(mio ? T(`Busca a ${nombreDe(o.k)}`, `Find ${nombreDe(o.k)}`) : T(`${arroba(v.turno)} busca a ${nombreDe(o.k)}`, `${arroba(v.turno)} needs ${nombreDe(o.k)}`), otro || tab + faltan); return say(mio ? T("¡Te toca! Voltea una carta", "Your turn! Flip a card") : T(`Le toca a ${arroba(v.turno)}`, `${arroba(v.turno)}'s turn`), tab + faltan);
}
function loop(ms) { const dt = Math.min(0.05, Math.max(0, (ms - last) / 1000)); last = ms; requestAnimationFrame(loop); if (!room || !crew || !pud) return; cuadro(ms, dt); }
function cuadro(ms, dt) {
  const t = now(); if (ensayo) practican(t); const v = playing() ? room.view : null; entrada(v, t); const m = u === null ? -1 : u - E.muestra, x = m >= 0 ? guion(m, t, v) : u !== null ? null : (v ?? ensayo); plano(x?.mesa?.length || PL?.nC || 24);
  script(v, t); if (guardo && real() - guardo.t > 380) guardo = null; else if (guardo && puedo(x)) voltea(guardo.c); teclas(); const q = paused() ? 0 : dt; if (x && !ended && !paused()) novedades(x, t); barajas(x, t, ms, q); pudding(x, t, ms, q);
  if (ended) guys.forEach((g, i) => { if (!g.podio) return; g.root.visible = true; g.sombra.visible = false; g.root.position.copy(g.podio).setY(g.podio.y + (i === (room.places ?? [])[0]?.seat ? Math.abs(Math.sin(ms / 240)) * 0.16 : 0)); g.root.scale.setScalar(0.62); g.root.rotation.set(0, 0, 0); g.update(dt); }); else if (x) gente(x, t, ms, q); else guys.forEach((g) => (g.root.visible = g.sombra.visible = false));
  frameCamera(dt); mundo.mueve(q); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() { plano(); await stage.calienta(crew, [pud, ...guys], mundo.dibujos); mundo.limpia(); view = null; }

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo(lote) {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, juntos = HASH.get("juntos") === "1", lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto").split(",").slice(0, REGLAS.MAX), options = { level, juntos, tableros: Number(HASH.get("tab")) || 0, lote }, m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, previo: REGLAS.previo(options), stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = names.length === 1; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = REGLAS.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), options), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(REGLAS.view(s)), places: REGLAS.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (!m.pausedAt && REGLAS.move(s, i, d, Math.round(hora()))) send(); }; globalThis.__s = s;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { REGLAS.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => { if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = REGLAS.wakeAt(s)) !== null && w <= t) { REGLAS.advance(s, t); any = true; } if (any) send(); solos(s, t, entraJ); }, 16);
  estado({ ...m, status: "playing", view: copia(REGLAS.view(s)) });
}
(async () => {
  try {
    progress(20); const pide = DEMO ? fetch(`/api/juegos/memorama?d=${Number(HASH.get("d")) || 2}`).then((r) => (r.ok ? r.json() : null)).then((j) => j?.lote ?? null).catch(() => null) : null, c = await cargar(stage.grad, AVATAR); progress(55); await Promise.race([Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), new Promise((f) => setTimeout(f, 4000))]).catch(() => {}); mundo = crearMundo(stage); progress(70);
    const g = c.crear({ color: COLORES[0], ropa: TRAJES.pudding.ropa }); scene.add(g.root); await g.lista; g.root.getObjectByName("pudding_ojo")?.traverse((o) => { if (o.isMesh && o.parent.name === "pudding_ojo") { o.userData.y0 = o.position.y; ojos.push(o); } }); pud = g; progress(80);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    const lote = await pide; crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(lote); else estado(room); await Promise.race([Promise.all(guys.map((q) => q.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(90); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, hora: () => now(), get guys() { return guys; }, stage, project, REGLAS, sitio: (c) => project(tmp.set(...sitio(c), 0.05)), get mundo() { return mundo; }, get PL() { return PL; }, get view() { return view; }, get pud() { return pud; }, get u() { return u; }, get ensayo() { return ensayo; }, get listo() { return vivo; }, set ritmo(k) { hora(); ritmo = k; } };
