// «La jaula de Doflamingo»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en jaula-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&meta=9][&lag=160][&bucle=1][&ya=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 8 nombres)
// Como slither.io: apuntas y tu personaje da la vuelta hacia allá. Con el dedo, una palanca que nace donde lo pones (motor/palanca.js); con el ratón, hacia donde está; con teclas, flechas o WASD.
// La cámara te sigue de cerca y el mapita enseña la jaula completa. Si ya no estás jugando, si solo miras o en el stream, se ve la jaula completa.
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`REGLAS.cuenta`): por eso tu vuelta se ve al instante. Si alguien toca un hilo se queda quieto
// ahí mismo, pero que quede fuera se enseña hasta que la sala lo dijo o ya es seguro (`seguro`): así nadie cae y luego «se levanta».
import * as THREE from "three";
import * as REGLAS from "./jaula-reglas.js";
import * as audio from "./jaula-audio.js";
import { crearBot, crearBots } from "./jaula-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import { crearSacrificio, sacDePrueba } from "../motor/sacrificio.js";
import { conSacrificio } from "../motor/sacrificio-reglas.js";
import { crearPalanca } from "../motor/palanca.js";
import { avisos, entrar } from "../motor/sala.js";
import { ANCHO, crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
const CONFETI = ["#ffc53a", "#ffffff", "#ff7b57", "#2f8fe6", "#ffe89a"], CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, GRANDE = 1.2, { UNO, hacia, vivo: esta } = REGLAS;
let mundo, crew, jefe, hebrasJefe = [], guys = [], podio = [], mio, flecha, shake = 0, pista = 0, talla = 0.74;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
const R = conSacrificio(REGLAS); // lo mismo que hace la sala
let room = null, sala = null, real = () => Date.now(), now = () => sacri.hora(real()), tags = [], fichas = [], ended = false, seenPhase = "", countdown = 9, vivo = false, quieto = false;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `previo` = el eco anterior (el nuevo aprovecha sus hilos) · `ensayo` = la práctica mientras esperas. */
let base = null, eco = null, previo = null, mios = [], qn = 0, ensayo = null; const dichos = new Set();
const paused = () => Boolean(room?.pausedAt) || sacri.activo(), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
const reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t), color = (i) => COLORES[room.seats[i]?.color] ?? COLORES[0], arroba = (i) => room.seats[i]?.name ?? "";
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
function cuenta(t) {
  if (!base) return null; if (!eco) { eco = REGLAS.hereda(structuredClone(base), previo); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); previo = eco; return eco;
}
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };
/** ¿Ya es seguro? Lo dijo la sala; o es mío, no me falta que confirme nada y no depende de lo que otro acaba de hacer; o ya pasó un ratito y nadie lo desmintió. */
const seguro = (h, t, muestra) => Boolean(muestra || ensayo || !base || base.hechos.some((q) => q.key === h.key) || (h.h === "ole" ? t - h.t > 160 : (h.i === me() && !mios.length && (h.como === "jaula" || h.m > 24)) || t - h.t > 520));
const puntos = (v, i) => (ensayo || !base?.players[i] ? v.players[i].score : base.players[i].score);

// ---------- La gente: soldaditos de juguete de Dressrosa, cada quien con su color y su hilo ----------
const ROPA = TRAJES.juguete.ropa, discoG = new THREE.CircleGeometry(0.3, 32).rotateX(-PI / 2), aroG = new THREE.RingGeometry(0.26, 0.36, 36).rotateX(-PI / 2);
function muneco(g, i) {
  const plano = (geo, c, o, y) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.renderOrder = 4; m.position.y = y; m.visible = false; scene.add(m); return m; };
  g.root.scale.setScalar(talla); scene.add(g.root); g.sombra = mundo.sombra(0.42); scene.add(g.sombra); g.fondo = plano(discoG, "#ffffff", 0.78, 0.075); g.aro = plano(aroG, color(i), 1, 0.08); g.hilo = mundo.crearHilo(color(i)); g.hebras = [mundo.crearHebra(), mundo.crearHebra()];
  g.sale = plano(new THREE.ConeGeometry(0.3, 0.62, 3).rotateX(PI / 2).scale(1, 0.02, 1), color(i), 0.95, 0.085); return Object.assign(g, { i, giro: 0, ladea: 0, puff: 0, caida: null, estaba: "", son: 0 });
}
const cosas = (g) => [g.root, g.sombra, g.fondo, g.aro, g.sale, g.hilo.m, g.hilo.sombra, ...g.hebras];
const vacia = (g) => { g.sombra.visible = g.fondo.visible = g.aro.visible = g.sale.visible = false; for (const h of g.hebras) h.visible = false; g.root.scale.setScalar(talla); };
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(...cosas(g)); for (const id of ["tags", "marca"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null; $("marca").className = `m${room.seats.length}`;
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i); guys.push(muneco(crew.crear({ color: c, ropa: ROPA, traje: s.traje }), i));
    const t = el("div", { className: `tag${own ? " me" : ""}` }); t.append(nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: CORONA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name)); f.append(el("span", { textContent: "0" })); f.style.setProperty("--c", c); $("marca").append(f); fichas.push(f);
  });
}
/** La plaza se arma con su tamaño (crece con cuánta gente juega). Si cambia cuántos son mientras esperan, se quita la anterior. */
let armada = "", base0 = null;
function arma(n) {
  const r = REGLAS.tamano(n), k = `${r}`; if (k === armada) return; if (armada) { for (const o of [...scene.children]) if (!base0.has(o) && !o.userData.fijo) scene.remove(o); seats.key = ""; } else base0 = new Set(scene.children); armada = k; pista = r; talla = MIRA ? 0.5 + r * 0.045 : 0.7; mundo = crearMundo(stage, r); encuadra();
  jefe = crew.crear({ color: COLORES[0], ropa: TRAJES.doflamingo_coral.ropa }); jefe.root.scale.setScalar(GRANDE * mundo.K); jefe.root.position.copy(mundo.doffy); scene.add(jefe.root); const s = mundo.sombra(mundo.K); s.position.copy(mundo.doffy).setY(mundo.doffy.y + 0.02); scene.add(s); hebrasJefe = [0, 1, 2, 3].map(() => mundo.crearHebra(0.02));
  mio = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.53, 44).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: "#14213d", transparent: true, opacity: 0.85, depthWrite: false })); mio.renderOrder = 4; mio.visible = false; scene.add(mio);
  flecha = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.52).rotateX(-PI / 2).rotateY(PI), new THREE.MeshBasicMaterial({ map: mundo.flecha(), transparent: true, depthWrite: false })); flecha.renderOrder = 6; flecha.visible = false; scene.add(flecha);
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, bad = false) { const b = $("big"); b.classList.toggle("medio", eco?.phase === "play" && !/^\d$/.test(text)); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); b.classList.toggle("mal", bad); b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 14) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techoAlto() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techoAlto = () => (innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine") ? 8 : $("marca").getBoundingClientRect().bottom);
/** El sacrificio: el botón y la animación (motor/sacrificio.js). Los dos que vuelan regresan en la ronda siguiente. */
const sacri = crearSacrificio({ stage, T, room: () => room, me, guys: () => guys, tags: () => tags, real: () => real(), jugada: (d) => sala.jugada(d), big, mira: MIRA, mueve: true, lejos: "ruedo", tramo: ["de esta ronda", "for this round"], regreso: () => T("Regresas en la siguiente ronda, con tus puntos", "You're back next round, points and all"), suelta: (i) => vacia(guys[i]), esconde: (i) => { vacia(guys[i]); guys[i].fuera = true; if (i === me()) sinGuia(); } });
const sinGuia = () => { if (mio) mio.visible = flecha.visible = false; };
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: (tactil ? T("Pon el dedo donde quieras y apunta: tu personaje va hacia allá y nunca se detiene.", "Put your finger anywhere and aim: your character heads that way and never stops.") : T("Tu personaje va hacia donde apuntas con el ratón (o las flechas) y nunca se detiene.", "Your character heads wherever you aim the mouse (or arrow keys) and never stops.")) + T(" Si toca un hilo, de quien sea, también el tuyo, quedas fuera de esa ronda.", " Touch any thread, even your own, and you're out for that round.") })] : []));
}
const pts = (n) => T(`${n} ${n === 1 ? "punto" : "puntos"}`, `${n} ${n === 1 ? "point" : "points"}`);
/** Lo que gana cada lugar, según cuántos juegan. */
const premio = (n) => (n > 3 ? T("Último de pie: 3 · luego 2 · luego 1", "Last one standing: 3 · then 2 · then 1") : n === 3 ? T("Último de pie: 3 · el que sigue: 2", "Last one standing: 3 · next: 2") : T("Cada ronda, 3 al último de pie", "Each round, 3 for the last one standing"));
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const n = rank.length, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [];
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [pts(p.score), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const orden = (room.view?.players ?? []).map((q, i) => [q.atrapo ?? 0, i]).sort((a, c) => c[0] - a[0]), marioneta = orden[0]?.[0] >= 2 && orden[0][0] > (orden[1]?.[0] ?? 0) ? orden[0] : null, extra = n > 1 && rank[0].score === rank[1].score;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`).replace(/[_.](?=\w)/g, "$&\u200b") }), list, ...(extra ? [el("p", { textContent: T("Ganó en el desempate", "Won in the tiebreaker") })] : []), ...(marioneta ? [el("div", { className: "malvado" }, el("span", { textContent: T("🕸️ Más cayeron en su hilo:", "🕸️ Most caught in their thread:") }), el("b", { textContent: `${arroba(marioneta[1])} · ${marioneta[0]}` }))] : []), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["palanca", "mapa", "teclas", "say", "marca", "big"]) $(id).hidden = true; $("panel").hidden = false; said = ""; sinGuia(); for (const g of guys) g.hilo.limpia(); mundo.agujero.empieza(); mundo.agujero.listo(); for (const h of hebrasJefe) h.visible = false; document.body.classList.add("podio"); entra.destello("#fff3c4", 0.7); view = null; mundo.limpia();
  // Los tres primeros en sus tambores; los demás atrás, en una tarima, donde también se ven.
  const atras = rank.length - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.3), largo = atras > 1 ? 2 * lugar(1) + 2 * ((atras - 1) >> 1) * 1.3 + 1.3 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.65 : 0; /* nadie queda justo detrás de quien ganó */ if (atras > 0) { const d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(largo, 2, 1.3).translate(centro, 1, -2.3), mundo.toon("#c94a30"), 0.035); mundo.pon(d, new THREE.BoxGeometry(largo + 0.1, 0.12, 1.4).translate(centro, 2, -2.3), mundo.toon("#ffcf3f"), 0.02); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], c = color(p.seat), alto = k < 3 ? [1.25, 0.8, 0.5][k] : 2.06, x = k < 3 ? [0, -1.85, 1.85][k] : lugar(k - 3), z = k < 3 ? 0.7 : -2.2; if (k < 3) { const d = new THREE.Group(); mundo.pon(d, new THREE.CylinderGeometry(0.66, 0.72, alto, 32).translate(0, alto / 2, 0), mundo.toon(c), 0.03); for (const y of [0.1, alto - 0.04]) mundo.pon(d, new THREE.CylinderGeometry(0.74, 0.74, 0.09, 32).translate(0, y, 0), mundo.toon("#ffcf3f"), 0.02); d.position.set(x, 0, z); scene.add(d); podio.push(d); }
    vacia(g); g.caida = null; g.podio = V(x, alto, z); g.sube = n > 6 && (k === 5 || k === 6); g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(0.74); g.giro = k < 3 ? [0, 0.25, -0.25][k] : 0; g.root.rotation.set(0, g.giro, 0); tags[p.seat].classList.remove("out", "mini"); if (k > 2) tags[p.seat].classList.add("mini"); g.pose = k === 0 ? "gana" : ""; g.anima(k === 0 ? "cheer" : k < 3 ? "wave" : k === n - 1 ? "sit" : "idle"); g.cara(k === 0 ? "happy" : k === n - 1 ? "cry" : "open");
  });
  audio.ponte("calma"); audio.volumen(0.12); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => { brillos(V((k % 3) - 1, 3.2, 1.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }); mundo.papelitos(V(((k * 2) % 3) - 1, 3.4, 1), CONFETI, 10); }, k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const otra = armada; arma(m.seats.length); const antesK = seats.key; seats(); if (vivo && (otra !== armada || antesK !== seats.key)) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = v.phase; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. */
function pedacito({ m }) { const p = playing() && base?.phase === "play" ? base.players[m.i] : null; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
const alReves = (g) => { g.caida = null; g.estaba = ""; g.ladea = 0; g.hilo.limpia(); };
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; base = eco = previo = null; dichos.clear(); suena.clear(); for (const g of guys) { alReves(g); g.root.visible = true; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; mando = null; if (quieto) olvidaRumbo(); }
function phase(v, antes) {
  countdown = 9; mios = []; mando = null; tags.forEach((t) => t.classList.remove("out")); if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); guys.forEach(alReves); }
  if (v.phase === "lista") { olvidaRumbo(); suena.clear(); dichos.clear(); musica = ""; if (antes && antes !== "intro") corte(); view = view && { ...view }; for (const g of guys) alReves(g); } if (v.phase === "play" && antes !== "lista") { suena.clear(); dichos.clear(); mundo.limpia(); } if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Lo que acaba de pasar: se ve y se oye una vez. */
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio();
  for (const h of v.hechos) {
    const key = `${muestra}${v.ronda}.${h.key}`; if (dichos.has(key)) continue; const mia = h.i === yo || h.j === yo, k = mia || yo < 0 ? 1 : 0.45, tarde = !vivo || t - h.t > 1100, x = h.x / UNO, z = h.z / UNO, at = V(x, 0.55, z);
    if (h.h === "cae" && !dichos.has(`${key}·`)) { dichos.add(`${key}·`); if (!tarde) { audio.efecto("roce", k); mundo.dibujo("aro", at, { de: 0.2, a: 1.3, vida: 0.16, giro: 0 }); } } // el toque se ve luego luego; que quede fuera, cuando ya es seguro
    if (!seguro(h, t, muestra)) continue; dichos.add(key);
    if (h.h === "cae") {
      const g = guys[h.i]; g.caida = { ronda: v.ronda, n: v.players[h.i].fin, t0: t, x, z, giro: g.giro, ya: tarde }; if (tarde) continue; audio.efecto("cae", k); g.cara("ouch", 0.6); shake = Math.max(shake, mia ? 0.9 : 0.35);
      mundo.dibujo("corta", at, { de: 0.4, a: 1.5, vida: 0.22 }); mundo.dibujo("marana", at, { de: 1.9, a: 0.95, vida: 0.42, gira: 9, giro: 0 }); mundo.papelitos(at, ["#ffffff", color(h.i)], 12, "hebrita", 0.8); if (h.j >= 0) mundo.onda(V(x, 0, z), { r: 1.1, vida: 0.36, color: color(h.j) });
      if (h.i === yo) { const m = h.como === "jaula" ? T("¡Tocaste la jaula!", "You hit the cage!") : h.como === "propio" ? T("¡Tocaste tu propio hilo!", "You hit your own thread!") : h.como === "frente" ? T(`¡Chocaste con ${arroba(h.j)}!`, `You ran into ${arroba(h.j)}!`) : T(`¡El hilo de ${arroba(h.j)}!`, `${arroba(h.j)}'s thread!`); big(m, 1.4, true); navigator.vibrate?.([90, 40, 140]); }
      else if (h.j === yo && h.como === "hilo") { big(T(`¡${arroba(h.i)} cayó en tu hilo!`, `${arroba(h.i)} hit your thread!`), 1.1); audio.efecto("punto"); navigator.vibrate?.(50); } else pop(T("¡Zas!", "Snap!"), at.clone().setY(1.5), "", color(h.i));
      if (!muestra && !ensayo && Math.random() < 0.4) dice([T("¡Fufufufu!", "Fufufufu!"), T("¡Una marioneta más!", "One more puppet!"), T("¡Bailen!", "Dance!")][Math.floor(Math.random() * 3)], 1300, 350);
    }
    if (h.h === "ole" && !tarde) { audio.efecto("ole", k); mundo.papelitos(at, ["#ffffff"], 9, "petalo", 0.7); pop(T("¡Olé!", "Olé!"), at.clone().setY(1.5), h.i === yo ? "yo" : "ole", "#ffe25a"); if (h.i === yo) navigator.vibrate?.(30); }
  }
}

// ---------- Apuntar ----------
/** A dónde quiero ir (medios grados, 0 = derecha, 180 = hacia la cámara), o null si todavía no apunto a nada. Manda lo último que usaste: dedo, teclas o ratón. Al soltar sigue para allá.
 *  `mando` = lo último que le dije a la sala. */
const teclas = new Set(), DE_TECLA = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }, FINO = 10, CADA = 45;
let quiero = null, mando = null, mandado = 0, raton = null, tactil = matchMedia("(pointer: coarse)").matches;
const fija = (x, z) => { quiero = (Math.round(REGLAS.rumbo(x, z) / FINO) * FINO) % REGLAS.GIROS; };
const puedo = () => { const p = propio() >= 0 ? eco?.players[me()] : null; return Boolean(p) && eco.phase === "play" && !ended && !paused() && u === null && real() >= eco.wait && esta(p); };
const lejos = (a, b) => (a === null || b === null ? 999 : Math.abs(((a - b + REGLAS.GIROS * 1.5) % REGLAS.GIROS) - REGLAS.GIROS / 2));
function manda(t, d) { const m = { q: ++qn, t: Math.round(t), d }; if (lejos(d, mando) > 90) audio.efecto("gira"); mando = d; mandado = performance.now(); if (ensayo) { REGLAS.move(ensayo, me(), m, m.t); return deLaSala(copia(REGLAS.view(ensayo))); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** Sale en el instante en que apuntas, no en el siguiente cuadro; si mueves mucho el dedo, máximo cada `CADA` ms (lo último siempre sale: lo revisa `juega`). */
function apunta() { if (quiero !== null && quiero !== mando && performance.now() - mandado >= CADA && puedo()) manda(now(), quiero); }
/** En cada cuadro: el ratón quieto también cambia de rumbo (tú caminas), al empezar o después de una pausa toma lo que ya apuntabas, y si algo se perdió en el camino lo vuelve a mandar. */
function juega(t, k) { if (raton) delRaton(k); if (!puedo()) { if (eco.players[me()] && !esta(eco.players[me()])) olvidaRumbo(); return; } if (!ensayo && !mios.length && performance.now() - mandado > 700) mando = eco.cola.findLast((m) => m.i === me())?.d ?? eco.players[me()].d; if (quiero !== null && quiero !== mando && performance.now() - mandado >= CADA) manda(t, quiero); }
/** En otra ronda (o al regresar) sales derecho, a menos que ya estés apuntando. */
const olvidaRumbo = () => { if (!palo.puesta && !raton && !teclas.size) quiero = null; };
/** Del personaje al ratón, sobre el piso. */
const rayo = new THREE.Raycaster(), suelo = new THREE.Plane(V(0, 1), 0), dedo = new THREE.Vector2(), cae = V();
function delRaton(k = 0) { const p = eco?.players[me()]; if (!p || !eco || u !== null) return; rayo.setFromCamera(dedo.set((raton.x / innerWidth) * 2 - 1, 1 - (raton.y / innerHeight) * 2), camera); if (!rayo.ray.intersectPlane(suelo, cae)) return; const c = cabeza(eco, me(), k), x = cae.x - c.x, z = cae.z - c.z; if (Math.hypot(x, z) > 0.45) fija(x, z); }
const palo = crearPalanca({ nodo: $("palanca"), R: 54, casa: () => (innerWidth > innerHeight ? [innerWidth - 104, innerHeight - 92] : [innerWidth / 2, innerHeight - 104]), sirve: () => me() >= 0 && !ended, cambia: () => { if (!palo.puesta) return controles(); if (Math.hypot(palo.dx, palo.dy) < 9) return; raton = null; fija(palo.dx, palo.dy); apunta(); } });
const copia = (x) => JSON.parse(JSON.stringify(x));
/** Mientras espera a los demás: contra los que ya están (juegan solos). Los hilos se borran solos y quien cae regresa enseguida. */
let bots = null;
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = room.seats.length; ensayo = REGLAS.create(n, (Math.random() * 2 ** 32) >>> 0, t, { level: Math.min(2, room.level ?? 2) }); ensayo.practica = true; REGLAS.advance(ensayo, t); REGLAS.advance(ensayo, t); ensayo.until = t + 3600000; mando = null; bots = ensayo.players.map((_, j) => (j === me() ? null : crearBot(j, 0.3, Math.random, 0.1))); olvida(); deLaSala(copia(REGLAS.view(ensayo)));
}
function practican(t) { const v = eco; let hubo = false; if (!v || v.phase !== "play") return false; if (ensayo.n > REGLAS.TOPE - 200) { practica(); return false; } bots.forEach((b, i) => { const d = b?.(v, t); if (d) hubo = REGLAS.move(ensayo, i, { q: ensayo.players[i].q + 1, t, ...d }, t) || hubo; }); return hubo; }
function controles() { const va = propio() >= 0 && !ended && u === null; $("palanca").hidden = !va || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = T("Apunta con el <b>ratón</b>, o con <kbd>flechas</kbd> o <kbd>WASD</kbd>", "Aim with the <b>mouse</b>, or <kbd>arrows</kbd> or <kbd>WASD</kbd>"); if (!va) teclas.clear(); if (!palo.puesta) palo.reposo(); }
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sacri,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); }
  window.focus(); if (me() < 0 || ended || u !== null || e.pointerType === "mouse") return; palo.abajo(e);
}, { passive: false });
addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse" || me() < 0) return; if (teclas.size) return; raton = { x: e.clientX, y: e.clientY }; delRaton(); apunta(); }, { passive: true });
const conTeclas = () => { let x = 0, z = 0; for (const c of teclas) { x += DE_TECLA[c][0]; z += DE_TECLA[c][1]; } if (x || z) { fija(x, z); apunta(); } };
addEventListener("keydown", (e) => { if (!DE_TECLA[e.code] || e.metaKey || e.ctrlKey) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); raton = null; teclas.add(e.code); conTeclas(); });
addEventListener("keyup", (e) => { if (teclas.delete(e.code)) setTimeout(conTeclas, 60); }); // si sueltas dos casi juntas, se queda la diagonal
addEventListener("blur", () => teclas.clear()); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); palo.suelta(); } }); // perder el foco solo suelta las teclas: el dedo sigue ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): la plaza con el nombre · Doflamingo baja la jaula · una jugada de muestra. El 3, 2, 1 es el de la ronda. */
const E = { doffy: REGLAS.TOMAS.lugar, muestra: REGLAS.TOMAS.lugar + REGLAS.TOMAS.doffy }, MFIN = 5400, entra = crearEntrada(); let u = null;
/** La muestra son las reglas de verdad con quienes siguen una ruta: alguien pasa por el hueco de un hilo y luego otro toca un hilo y se lo llevan. [x, z] por donde va cada quien. */
const RUTA = [
  { x: -2.7, z: 4, h: 0, v: [[-1.3, 3.3], [0.3, 4.3], [1.9, 3.4], [2.2, 1.6], null, [2.7, -2], [2.5, -3.6], [1.2, -3.9], [0.9, -2.4], [1.4, -1.3], [0, -1.2]] },
  { x: -3.9, z: -0.3, h: 0, v: [[2.7, -0.3], [3.9, 0.5], [4, 1.8], [3.2, 2.8], [1, 3], [-2, 3]] },
  { x: 0.2, z: -5, h: 360, v: [[-1.8, -4.6], [-3.1, -3.4], [-3.6, -1.9], [-2.7, -1.2], [-1.2, -1.2], [-0.3, -2.2], [-0.8, -3.4], [-2.1, -3.2]] },
], muestra = { s: null, m: 0, va: [], q: [] };
function guion(m) {
  const M = muestra; if (!M.s || m < M.m - 60) {
    M.m = 0; M.va = RUTA.map(() => 0); M.q = RUTA.map(() => 0); const s = (M.s = REGLAS.create(guys.length, 5, 0, { level: 2 })); Object.assign(s, { phase: "play", at: 0, latido: 1e9, wait: 0, tocado: true, ronda: 1 });
    s.players.forEach((p, i) => { const r = RUTA[i]; if (!r) { p.in = false; p.tr = ""; return; } const x = r.x * UNO, z = r.z * UNO; Object.assign(p, { x0: x, z0: z, h0: r.h, x, z, h: r.h }); });
  }
  const s = M.s; while (M.m + REGLAS.PASO <= m) {
    s.players.forEach((p, i) => {
      const r = RUTA[i]; if (!r || !esta(p)) return; let a = r.v[M.va[i]]; if (a === undefined) return; const x = p.x / UNO, z = p.z / UNO;
      if (a === null) { if (z < -0.35) return void M.va[i]++; const c = REGLAS.hilos(s).p[1]; let d = -1, e = -1; for (let n = 12; n < s.n; n++) if (!c.V[n]) { if (d < 0) d = n; e = n; } a = d < 0 ? [2.1, 0] : [c.X[(d + e) >> 1] / UNO, c.Z[(d + e) >> 1] / UNO]; } else if (Math.hypot(a[0] - x, a[1] - z) < 0.7) return void M.va[i]++;
      const d = REGLAS.rumbo(a[0] - x, a[1] - z); if (d !== p.d) REGLAS.forma(s, { i, q: ++M.q[i], t: M.m + 1, d });
    });
    s.until = 1e9; M.m += REGLAS.PASO; REGLAS.cuenta(s, M.m);
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, REGLAS.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return;
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.doffy - 80, chico: T("La jaula de", "The birdcage of"), grande: "Doflamingo" }, fichas: [{ de: E.doffy + 180, a: E.muestra - 80, chico: T("El Demonio Celestial de Dressrosa", "The Heavenly Demon of Dressrosa"), grande: "Doflamingo" }] });
  if (entra.pasa("rasgueo", u, 120)) audio.efecto("rasgueo", 0.9); if (entra.pasa("publico", u, 1200)) { audio.efecto("publico", 0.8); for (const x of [-2.6, 2.6]) mundo.papelitos(V(x, 2.4, 0), CONFETI, 14, "petalo", 1.2); }
  if (entra.pasa("doffy", u, E.doffy)) entra.destello("#ffe3b0", 0.45); if (entra.pasa("risa", u, E.doffy + 350)) audio.efecto("risa"); if (entra.pasa("hilos", u, E.doffy + 1750)) audio.efecto("hilos"); if (entra.pasa("golpe", u, E.doffy + 2550)) { shake = 1; for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; mundo.humo(V(Math.cos(a) * pista, 0.15, Math.sin(a) * mundo.B), 1, { size: 1.1, spread: 1 }); } }
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffffff", 0.7); dichos.clear(); guys.forEach(alReves); muestra.s = null; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); guys.forEach(alReves); mundo.limpia(); view = null; }
}

// ---------- Los hilos y la jaula ----------
/** Qué tanto va del pasito que sigue (0–1): entre uno y otro se camina parejo. */
const entre = (v, t) => (v.phase === "play" ? clamp((t - REGLAS.hora(v, v.n)) / REGLAS.PASO) : 0);
/** Dónde va dibujada esa persona ahorita: entre su último pasito y el que sigue. */
function cabeza(v, i, k) { const p = v.players[i], c = REGLAS.NIVEL[v.level]; if (!esta(p) || v.phase !== "play") return { x: p.x / UNO, z: p.z / UNO, h: p.h, on: 1 }; const g = REGLAS.giro(p.h, p.d, c.w), h = p.h + g * c.w, d = hacia(h); return { x: (p.x + d.x * c.v * k) / UNO, z: (p.z + d.z * c.v * k) / UNO, h: p.h + g * c.w * k, on: REGLAS.conHilo(v, i, v.n + 1) ? 1 : 0 }; }
function losHilos(v, k) {
  mundo.agujero.empieza(); if (!v || (v.phase !== "play" && v.phase !== "fin")) { for (const g of guys) g.hilo.limpia(); return mundo.agujero.listo(); } const C = REGLAS.hilos(v), desde = v.practica ? v.n - REGLAS.VIEJO : -1, f = REGLAS.abierta(v, v.n);
  guys.forEach((g, i) => {
    const p = v.players[i], c = C.p[i]; if (!p.tr) return g.hilo.limpia(); const hasta = Math.min(v.n, p.fin ?? 1e9), va = esta(p) && v.phase === "play"; g.hilo.pinta(c, hasta, C.sucio, va ? cabeza(v, i, k) : null, p.out === null && p.in ? 1 : 0, desde);
    for (let n = Math.max(c.n0 + REGLAS.ARRANCA + 1, desde + 1); n <= hasta; n++) if (c.V[n] !== c.V[n - 1]) { const e = c.V[n] ? n : n - 1, x = c.X[e] / UNO, z = c.Z[e] / UNO; if ((x / pista) ** 2 + (z / mundo.B) ** 2 < f * f) mundo.agujero.pon(x, z); }
  }); C.sucio = 1e9; mundo.agujero.listo();
}
function laJaula(v, k, t, dt) {
  let f = 1, h = 2.3, aprieta = 0, ve = 1, baja = 0, rota = 0; const e = v ? t - v.at : 0;
  if (ended || sacri.activo()) { ve = 0; h = 0.01; } else if (u !== null && u < E.doffy) ve = 0; else if (u !== null && u < E.muestra) { const m = u - E.doffy; h = mundo.CUPULA + 2; ve = m > 1600 ? 1 : 0; baja = (mundo.CUPULA + 1) * (1 - suave((m - 1750) / 800) ** 1.6); }
  else if (v?.phase === "play" && u === null) { const n = v.n + k, c = n - REGLAS.NIVEL[v.level].cierra; f = REGLAS.abierta(v, n); aprieta = v.practica ? 0 : clamp((c + 60) / 60); }
  else if (v?.phase === "fin") { f = mix(REGLAS.abierta(v, v.n), 1, suave(e / 800)); if (v.gana >= 0) { h = mundo.CUPULA + 2; rota = clamp((e - 1000) / 1500); if (al("rompe", e, 1000)) { audio.efecto("rompe"); shake = 0.8; } } }
  mundo.baja(baja); mundo.rompe(rota); mundo.jaula(f, h, aprieta, dt, ve);
}

// ---------- La gente en cada cuadro ----------
/** Donde cuelgan los que ya cayeron, siempre en su mismo lugar: atrás de la jaula, a los lados de Doflamingo. */
const percha = (i) => { const x = (i % 2 ? 1 : -1) * (1.75 + (i >> 1) * 1.3) * mundo.K; return V(x, 0.95, -Math.sqrt(Math.max(0.1, 1 - (x / (pista + 1.6)) ** 2)) * (mundo.B + 0.75)); }, mano = V(), sube = V();
/** Los hilos de marioneta: de sus manos para arriba. */
function deHilos(g, alto = 9) { g.root.updateMatrixWorld(true); g.hebras.forEach((h, k) => { g.bones[k ? "handR" : "handL"].getWorldPosition(mano); sube.set(mix(mano.x, g.root.position.x, 0.4), mano.y + alto, mano.z - alto * 0.06); h.une(mano, sube); }); }
const brazos = (g, k) => { turn(g, "upperL", Z, 1.5 * k); turn(g, "upperR", Z, -1.5 * k); turn(g, "foreL", Z, 0.5 * k); turn(g, "foreR", Z, -0.5 * k); };
const ATORA = 300, SUBE = 620, CUELGA = 620;
/** Se enreda, los hilos se lo llevan y baja colgando como marioneta. */
function marioneta(g, e, ms, own) {
  const c = g.caida, pos = g.root.position, b = percha(g.i); g.anima("panic"); g.cara("ouch");
  if (e < ATORA) { pos.set(c.x + Math.sin(ms / 15) * 0.03, 0, c.z); g.root.rotation.set(0, c.giro, Math.sin(ms / 40) * 0.1); return false; }
  if (e < ATORA + SUBE) { const k = (e - ATORA) / SUBE, y = k * k * 10; pos.set(c.x, y, c.z); g.root.rotation.set(0, c.giro + k * 5, 0); return true; }
  const k = clamp((e - ATORA - SUBE) / CUELGA), cae = 1 - (1 - k) ** 3; if (g.estaba !== "cuelga") { g.estaba = "cuelga"; if (vivo) audio.efecto("cuelga", own ? 1 : 0.5); } pos.set(b.x + Math.sin(ms / 640 + g.i * 1.7) * 0.07, b.y + (1 - cae) * 8 + Math.sin(k * 14) * (1 - k) * 0.5 + Math.sin(ms / 420 + g.i) * 0.05, b.z);
  g.root.rotation.set(-0.42, -b.x * 0.05 + Math.sin(ms / 900 + g.i) * 0.22, Math.sin(ms / 640 + g.i * 1.7) * 0.09); g.anima(e < 2600 ? "panic" : "stand"); g.cara(e < 2600 ? "ouch" : "cry"); return true;
}
function gente(v, k, t, ms, dt, esMuestra) {
  const yo = esMuestra ? -1 : propio(), jugando = v.phase === "play", e = t - v.at;
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo, pos = g.root.position; vacia(g); if (!p.in && v.sac && (v.sac.a === i || v.sac.b === i)) return; // lo mueve (o ya se lo llevó) el sacrificio
    g.root.visible = !(u !== null && u >= E.doffy && u < E.muestra) && (p.in || !esMuestra); if (g.fuera && p.in) { g.fuera = false; alReves(g); } if (!g.root.visible) return;
    if (!p.in) { const b = percha(i); pos.set(b.x, 0, b.z); g.root.rotation.set(0, -b.x * 0.05, 0); g.giro = 0; g.anima(i % 2 ? "cheer" : "idle"); g.cara("open"); g.estaba = "mira"; g.sombra.visible = true; g.sombra.position.set(pos.x, 0.03, pos.z); return g.update(dt); } // en el desempate mira desde atrás
    if (p.out !== null && !g.caida && (v.phase === "fin" || !v.hechos.some((h) => h.h === "cae" && h.i === i))) g.caida = { ronda: v.ronda, n: p.fin, t0: t - 9e5, x: pos.x, z: pos.z, giro: 0, ya: true };
    if (p.out !== null && g.caida) { const d = marioneta(g, t - g.caida.t0, ms, own); if (v.phase === "fin" && v.gana === i) { g.anima("cheer"); g.cara("happy"); } g.update(dt); if (d) { brazos(g, 1); deHilos(g); } return; }
    if (g.caida || g.estaba === "cuelga") { g.caida = null; if (vivo && (ensayo || jugando)) { mundo.humo(V(p.x / UNO, 0.4, p.z / UNO), 5, { size: 0.8 }); audio.efecto("regresa", own ? 1 : 0.3); } }
    const at = cabeza(v, i, k), d = hacia(at.h), camina = jugando && p.out === null && !paused() && real() >= v.wait; pos.set(at.x, 0, at.z); g.giro = Math.atan2(d.x, d.z); let anim = "idle", cara = "open", giro = g.giro;
    if (v.phase === "fin") { const gana = v.gana < 0 || i === v.gana; anim = gana ? "cheer" : "stand"; cara = gana ? "happy" : "cry"; giro = corre(g.root.rotation.y, 0, Math.min(1, dt * 8)); } else if (p.out !== null) { anim = "panic"; cara = "ouch"; } else if (camina) { anim = "run"; if (ms > g.puff) { g.puff = ms + 260; mundo.humo(V(at.x - d.x * 0.2, 0.05, at.z - d.z * 0.2), 1, { size: 0.24, up: 0.3, spread: 0.2, vida: 0.3, cerca: 0.04, alpha: 0.7 }); } } else if (u !== null) anim = i % 3 ? "cheer" : "wave";
    if (u !== null && !esMuestra) giro = 0; g.ladea = mix(g.ladea, camina ? p.g * 0.24 : 0, Math.min(1, dt * 14)); g.root.rotation.set(camina ? 0.12 : 0, giro, g.ladea, "YXZ"); g.anima(anim); g.cara(cara); g.update(camina ? dt * (0.9 + v.level * 0.12) : dt); if (v.phase === "fin" && v.gana === i) g.root.scale.setScalar(talla * 1.12);
    g.sombra.visible = g.fondo.visible = g.aro.visible = true; for (const o of [g.sombra, g.fondo, g.aro]) { o.position.x = pos.x; o.position.z = pos.z; } g.estaba = "camina";
    const sale = (v.phase === "lista" || (jugando && e < 350)) && u === null; g.sale.visible = sale; if (sale) { const a = 0.86 + Math.sin(ms / 110) * 0.09; g.sale.position.set(pos.x + d.x * a, 0.085, pos.z + d.z * a); g.sale.rotation.y = g.giro; }
  });
}
/** Alguien se sacrifica: todos aparecen juntos y de frente en el centro; al acabar, cada quien sigue donde iba. */
let junta = null; const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
function reune(dt) {
  const v = playing() ? room.view : null, s = sacri.activo() ? v.sac : null; if (!s) { if (junta) { junta = null; corte(); for (const g of guys) alReves(g); view = null; } return; }
  const rivales = v.players.flatMap((p, i) => (esta(p) && i !== s.a ? [i] : [])), nueva = junta !== s.t0; if (nueva) { junta = s.t0; corte(); view = null; for (const g of guys) { vacia(g); g.hilo.limpia(); g.root.visible = false; } sinGuia(); mundo.agujero.empieza(); mundo.agujero.listo(); } const fila = rivales.length > 4 ? Math.ceil(rivales.length / 2) : rivales.length;
  rivales.concat(s.a).forEach((i) => { const g = guys[i], n = rivales.indexOf(i), f = Math.floor(n / fila), en = f ? rivales.length - fila : fila; if (sacri.ido(i)) return; g.root.visible = true; if (nueva) { g.root.position.set(n < 0 ? 0 : ((n % fila) - (en - 1) / 2) * 1.7, 0, n < 0 ? 3.5 : -f * 1.7); g.root.rotation.set(0, 0, 0); g.giro = 0; } if (i !== s.a && i !== s.b) { g.anima(sacri.ido(s.a) ? "panic" : "idle"); g.cara("ouch", 0.2); g.root.rotation.set(0, 0, 0); g.update(dt); } });
}

// ---------- Doflamingo ----------
let dijo = { text: "", desde: 0, hasta: 0 }; /** Lo que dice durante la partida (cortito y sin estorbar). */ const dice = (text, dura = 1500, espera = 0) => (dijo = { text, desde: performance.now() + espera, hasta: performance.now() + espera + dura });
function capitan(v, t, ms, dt) {
  const g = jefe, o = g.root.position; let anim = "idle", cara = "wink", alza = 0.55, tira = false; const cab = () => o.clone().setY(o.y + 2.75 * mundo.K), habla = ms > dijo.desde && ms < dijo.hasta;
  if (u !== null && u >= E.doffy && u < E.muestra) { const m = u - E.doffy; cara = "happy"; alza = mix(0.2, 1.75, suave((m - 1450) / 350)); tira = m > 1700; globo("d", m < 1500 ? T("¡Fufufufu!", "Fufufufu!") : T("¡Bailen, marionetas!", "Dance, my puppets!"), cab(), "grande"); }
  else if (u !== null && u < E.doffy) cara = "happy"; else if (ended) { cara = "cry"; alza = 0; } else if (v?.phase === "fin" && v.gana >= 0 && t - v.at > 1000) { cara = "ouch"; anim = "panic"; alza = 0; globo("d", T("¡¿Mi jaula?!", "My cage?!"), cab()); } else if (v?.phase === "fin") { cara = "happy"; alza = 1.2; } else if (v?.phase === "play" && !v.practica && v.n > REGLAS.NIVEL[v.level].cierra) { alza = 1.75; cara = "happy"; tira = true; }
  if (habla && u === null && !ended && !paused() && !(v?.phase === "fin" && v.gana >= 0)) globo("d", dijo.text, cab()); g.root.rotation.y = corre(g.root.rotation.y, Math.sin(ms / 2600) * 0.12, Math.min(1, dt * 8)); g.root.rotation.x = ended || (u !== null && u < E.muestra) ? 0 : -0.4; g.anima(anim); g.cara(cara); g.update(dt); g.alza = mix(g.alza ?? 0, alza, Math.min(1, dt * 9));
  if (g.alza > 0.02) { const w = Math.sin(ms / 230) * 0.13, y = Math.cos(ms / 270) * 0.13; turn(g, "upperL", Z, g.alza + w); turn(g, "upperR", Z, -g.alza - y); turn(g, "foreL", X, -0.7 + y * 2); turn(g, "foreR", X, -0.7 + w * 2); }
  g.root.updateMatrixWorld(true); hebrasJefe.forEach((h, k) => { if (!tira || ended) { h.visible = false; return; } g.bones[k % 2 ? "handR" : "handL"].getWorldPosition(mano); sube.set(mano.x + (k % 2 ? 1 : -1) * (k > 1 ? 1.5 : 0.35), mano.y + 9, mano.z + (k > 1 ? 1.6 : -0.2)); h.une(mano, sube); });
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95), CAE = 1.24;
function toma(v, t) {
  if (ended) { const n = guys.length; return { x: n === 8 || n === 6 ? -0.45 : 0, y: n > 3 ? 2.3 : 1.95, z: 0, w: n > 6 ? 7.8 : n > 4 ? 7 : 6.4, h: n > 3 ? 5.2 : 4.7, tilt: 0.13, dist: 14, e: 9 }; } const f = v && sacri.foco(), k = ancho(), muchos = v && v.players.filter(esta).length > 5;
  if (f) return f.de === "a" ? { x: 0, y: 1.1, z: 2.8, w: muchos ? 5.2 : 4.3, h: 4.2, tilt: 0.36, dist: 12, e: 7 } : f.de === "todos" ? { x: 0, y: 0.9, z: muchos ? 0.8 : 1.3, w: v.players.length > 6 ? 8.2 : v.players.length > 4 ? 7.2 : 5.8, h: muchos ? 5.4 : 4.9, tilt: 0.46, dist: 14, e: 9 } : { x: 0, y: 2, z: 0, w: 5.6, h: 5, tilt: 0.16, dist: 14, e: 7 };
  if (v?.phase === "fin" && v.gana >= 0 && t - v.at > 250) { const o = v.players[v.gana], x = o.x / UNO, z = o.z / UNO; return { x: x * 0.7, y: 1.5, z: z * 0.7, w: mix(6.6, 11, k), h: 7, tilt: 0.62, dist: 22, e: 2.6 }; }
  // Jugando, la cámara va contigo (un poquito adelante, hacia donde caminas). Al empezar cada ronda primero se ve la jaula completa, y otra vez cuando quedas fuera.
  const i = propio(), p = v?.players[i]; if (cerca && p && u === null && !paused() && (v.phase === "play" ? esta(p) || t - p.out < 1100 : v.phase === "lista" && esta(p) && t - v.at > 850)) {
    const c = cabeza(v, i, entre(v, t)), d = hacia(c.h), va = v.phase === "play" && esta(p) ? 1.15 : 0.5, w = 8.6 * Math.max(1, innerWidth / innerHeight) ** 0.75, h = innerWidth > innerHeight && innerHeight > 600 ? 13.5 : 9.4, ve = Math.max(w, (h * innerWidth) / innerHeight), mx = Math.max(ve > w ? 3.2 : 0, pista + 0.9 - ve / 2) /* 3.2: que la lista de la izquierda no te tape */, mz = Math.max(0, mundo.B + 1.1 - h / 2);
    return { x: clamp(c.x + d.x * va, -mx, mx), y: 0, z: clamp(c.z + d.z * va, -mz, mz), w, h, tilt: 1.14, dist: 26, e: v.phase === "lista" ? 5 : 7 };
  }
  // En el stream: todos los que siguen de pie. Con muchos es la jaula completa; con pocos se acerca, despacito.
  if (MIRA && v?.phase === "play" && u === null && !paused() && v.n > 160) {
    let a = 99, b = -99, c = 99, d = -99; for (const o of v.players) if (esta(o)) { a = Math.min(a, o.x / UNO); b = Math.max(b, o.x / UNO); c = Math.min(c, o.z / UNO); d = Math.max(d, o.z / UNO); } const w = Math.max(11.5, b - a + 5.5), h = Math.max(11, d - c + 6), mx = Math.max(0, pista + 0.8 - w / 2), mz = Math.max(0, mundo.B + 0.8 - h / 2);
    if (b >= a && w < todo.w * 0.92 && h < mundo.B * 1.9) return { x: clamp((a + b) / 2, -mx, mx), y: 0, z: clamp((c + d) / 2, -mz, mz), w, h, tilt: CAE, dist: todo.dist, e: 1.1 };
  }
  // La jaula completa, con Doflamingo atrás y los que cuelgan: desde la orilla de enfrente hasta arriba de su cabeza.
  return { ...todo, e: 5 };
}
/** ¿No cabe la jaula completa con buen tamaño en esta pantalla? Entonces, si juegas, la cámara va contigo. */
let cerca = false; const mide = () => { cerca = !MIRA && Math.min(innerWidth / (pista * 2 + 0.7), innerHeight / (mundo.B * 2 + 4.5)) < 46; }; addEventListener("resize", () => mundo && mide());
/** Desde dónde y qué tan lejos se ve la jaula completa (con Doflamingo atrás), ya con lo que crece lo que está más cerca de la cámara. */
let todo = null; function encuadra() {
  const c = Math.cos(CAE), n = Math.sin(CAE), D = 52, d = mundo.doffy, ve = (y, z, z0) => ((y * c - (z - z0) * n) * D) / (D - (y * n + (z - z0) * c)); let z = -1.5; for (let i = 0; i < 12; i++) z -= (ve(d.y + 3.05 * mundo.K, d.z, z) + ve(0, mundo.B + 0.45, z)) / 2 / n;
  todo = { x: 0, y: 0, z, w: pista * 2 + 0.7, h: ve(d.y + 3.05 * mundo.K, d.z, z) * 2, tilt: CAE, dist: D }; mide();
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancho();
  if (u < E.doffy) { const q = calm ? 0.7 : paso(u, 0, E.doffy); return { x: 0, y: 2.6 - q * 0.9, z: -1.5, w: (mix(12.5, 23, k) - q * 1.5) * mundo.K, h: (14 - q * 2) * mundo.K, tilt: 0.3 + q * 0.16, yaw: calm ? 0 : 0.4 - q * 0.4, dist: 26 * mundo.K, ...libre }; }
  if (u < E.muestra) { const m = u - E.doffy, q = calm ? 1 : suave((m - 1500) / 900), p = mundo.doffy; return { x: p.x, y: p.y + mix(1.35, 2.2, q) * mundo.K, z: p.z, w: mix(4.8, 9.5, q) * mundo.K, h: mix(4.6, 9, q) * mundo.K, tilt: mix(0.03, 0.16, q), yaw: calm ? 0 : -0.24 + paso(u, E.doffy, E.muestra) * 0.3, dist: mix(11, 19, q) * mundo.K, ...libre }; }
  const m = u - E.muestra, q = calm ? 0 : suave((m - 2600) / 900) - suave((m - 4100) / 700); return { x: mix(0, 1.2, q), y: 0, z: mix(-0.4, 0.9, q), w: mix(mix(10.4, 15, k), mix(7.8, 12, k), q), h: mix(mix(11.6, 11, k), 8.4, q), tilt: 1, yaw: 0, dist: 30 };
}
const raiz = document.documentElement.style; let topes = ""; const pone = (a, b) => { const k = `${a}·${b}`; if (k === topes) return; topes = k; raiz.setProperty("--mapa-top", `${a}px`); raiz.setProperty("--sacri-top", `calc(${b}px - var(--sat,env(safe-area-inset-top)))`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marca = shown($("marca")), esp = shown($("espera")), mira = propio() >= 0 && u === null && tactil; if (marca) { const y = Math.round(marca.bottom) + 8; pone(y, wide ? 70 : y); } else if (esp) { const y = Math.round(esp.bottom) + 8; pone(y, y); }
  const izq = wide && marca && W < H * 0.72 + marca.right * 2 ? marca.right + 4 : 4, free = { top: ended ? 24 : esp ? (wide ? 8 : esp.bottom + 6) : wide ? 8 : marca ? marca.bottom + 4 : 120, bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : sacri.activo() ? Math.round(H * (H < 480 ? 0.16 : 0.2)) : wide ? 8 : mira && cerca && v?.phase === "play" ? Math.round(H * 0.1) : 14, left: ended || sacri.activo() ? 4 : izq, right: wide && pnl ? W - pnl.left + 14 : 4 };
  const goal = { yaw: 0, ...free, ...toma(v, t) }, p = plano(), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 3); const q = calm ? 0 : Math.min(1.2, shake * shake) * 0.12, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, W, H, t); pintaGlobos();
}
/** Los nombres a los pies de cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mute", "sacri"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, W, H, t) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra + MFIN, tapan = ended ? [] : ["marca"].map((id) => $(id)).filter((e) => !e.hidden).map((e) => e.getBoundingClientRect()), techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  // Jugando, en los teléfonos los nombres se quitan a los 2.5 s para no tapar los hilos (quién es quién lo dice la lista, con su color); en el stream se quedan.
  const pocos = v?.phase === "play" && !ensayo && u === null && !MIRA && t - v.at > 2500 && !paused(); tags.forEach((g, i) => {
    const w = guys[i], cuelga = w.estaba === "cuelga" || w.estaba === "mira"; g.hidden = cine || !w.root.visible || pocos || (w.caida && !cuelga); if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1] + (w.sube ? -18 : 0), w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    g.classList.toggle("mini", cuelga || (MIRA && tags.length > 4)); g.classList.toggle("out", cuelga && !ended); const [x, y] = project(cam.set(o.x, cuelga ? o.y - 0.1 : 0, o.z + (cuelga ? 0.1 : 0.5))), a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 20 || (i !== me() && tapan.some((b) => x > b.left && x < b.right && y < b.bottom + 6 && y > b.top - 60))) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y, w: a, h, orden: i === me() ? 0 : cuelga ? 3 : 2 });
  });
  lista.sort((a, b) => a.orden - b.orden || a.y - b.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!q.podio) { const tope = techo(q.x, q.w); if (q.y < tope) q.y = tope; for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** El marcador: los puntos de cada quien, con su barrita hacia la meta. Quien ya cayó en esta ronda se ve apagado. Al terminar es EXACTAMENTE el resultado. */
function marcador(v) {
  const on = Boolean(v) && !ended && u === null && !ensayo; $("marca").hidden = !on; if (!on) return; const l = v.players.map((_, i) => puntos(v, i)), top = Math.max(...l);
  v.players.forEach((p, i) => { const f = fichas[i], n = f.lastChild, antes = Number(n.textContent); if (antes !== l[i]) { pon(n, String(l[i])); n.className = ""; void n.offsetWidth; n.className = l[i] > antes ? "sube" : ""; f.style.setProperty("--n", clamp(l[i] / v.meta).toFixed(3)); } f.classList.toggle("va", top > 0 && l[i] === top); f.classList.toggle("casi", l[i] >= v.meta - 3 && l[i] < v.meta && l[i] > 0); f.classList.toggle("mira", v.phase === "play" && (!p.in || Boolean(guys[i].caida))); });
}
const entrambos = (l) => (l.length === 2 ? T(`${arroba(l[0])} y ${arroba(l[1])}`, `${arroba(l[0])} and ${arroba(l[1])}`) : T(`${l.length} personas`, `${l.length} players`));
function script(v, t) {
  marcador(v); const own = v?.players[propio()], e = v ? t - v.at : 0;
  if (!v || ended || ensayo) return; if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : sacri.frase(), "");
  const META = T(`Gana quien junte ${pts(v.meta)}`, `First to ${pts(v.meta)} wins`), n = v.players.length;
  if (v.phase === "intro") { const m = u - E.muestra; if (m < 0) return say(""); if (m > MFIN) return say(META, premio(n)); return m < 1800 ? say(T("Apunta y tu personaje va hacia allá", "Aim, and your character heads that way"), T("Nunca se detiene", "You can never stop")) : m < 3350 ? say(T("Por el hueco sí se pasa", "You can slip through the gaps"), T("Va entre dos agujas doradas", "Look for the two golden pins")) : say(T("Si tocas un hilo, quedas fuera", "Touch a thread and you're out"), T("El de quien sea, también el tuyo", "Anyone's, even your own")); }
  if (v.phase === "lista") {
    musica !== "juego" && audio.ponte((musica = "juego")); if (al("ronda", e, 40, 700)) { audio.efecto("ronda"); big(v.duelo ? T("¡Desempate!", "Tiebreaker!") : T(`Ronda ${v.ronda}`, `Round ${v.ronda}`), 0.72); } for (let k = 0; k < 3; k++) if (al(`l${k}`, e, REGLAS.LISTA - 1830 + k * 610, 400)) { big(String(3 - k), 0.58); audio.efecto("cuenta"); }
    return v.duelo ? say(T("¡Desempate!", "Tiebreaker!"), entrambos(v.duelo)) : say(META, v.ronda < 3 ? premio(n) : "");
  }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), T("Todos salen derecho", "Everyone starts off straight")); }
    if (al("ya", e, 0, 1200)) { big(T("¡Corran!", "Run!"), 0.7); audio.efecto("ya"); } const cierra = v.n >= REGLAS.NIVEL[v.level].cierra - 40, modo = cierra ? "cierra" : "juego"; if (musica !== modo) audio.ponte((musica = modo));
    if (cierra && al("cierra", v.n - REGLAS.NIVEL[v.level].cierra + 40, 0, 40)) { audio.efecto("cierra"); big(T("¡La jaula se cierra!", "The cage is closing!"), 1.2, true); dice(T("¡Fufufufu!", "Fufufufu!"), 1500, 700); }
    if (own && !own.in) return v.sac && !v.duelo ? say(sacri.mirando() ?? T("Mirando…", "Watching…"), T("Regresas en la siguiente ronda", "You're back next round")) : say(T("¡Desempate!", "Tiebreaker!"), v.duelo ? entrambos(v.duelo) : ""); if (own && own.out !== null && guys[propio()].caida) return say(T("Quedaste fuera", "You're out"), T("Regresas en la siguiente ronda", "You're back next round"));
    const q = REGLAS.quedan(v); return say(v.duelo ? T("Gana el último de pie", "Last one standing wins") : META, q < n && q > 1 ? T(`Quedan ${q} de pie`, `${q} still standing`) : "");
  }
  if (v.phase === "fin") {
    const w = v.gana, l = v.players.flatMap((p, i) => (p.in && p.out === null ? [i] : [])); v.players.forEach((p, i) => { if (p.pts > 0 && al(`p${i}`, e, 420 + (3 - p.pts) * 160, 900)) { const o = guys[i].root.position; pop(`+${p.pts}`, o.clone().setY(o.y + 1.5), i === propio() ? "yo" : "", "#ffc53a"); if (i === propio() || propio() < 0) audio.efecto("punto"); } });
    if (w >= 0) { if (al("fin", e, 0)) { musica = ""; audio.ponte("nada"); audio.efecto("fin"); big(w === propio() ? T("¡Ganaste!", "You won!") : T(`¡${arroba(w)} ganó!`, `${arroba(w)} wins!`), 2.4); for (let k = 0; k < 5; k++) setTimeout(() => { const o = guys[w].root.position; brillos(o.clone().setY(o.y + 1.8), 22, CONFETI, { up: 5, spread: 2.6, size: 0.36, life: 1.3 }); }, k * 380); } return say(v.duelo ? T("¡Ganó el desempate!", "Won the tiebreaker!") : T(`Juntó ${pts(v.players[w].score)}`, `Got ${pts(v.players[w].score)}`), ""); }
    if (v.dormidos) return say(T("Nadie jugó", "Nobody played"), ""); if (al("finr", e, 250, 900)) audio.efecto("publico", 0.8); return l.length === 1 ? say(l[0] === propio() ? T("¡Quedaste en pie!", "Last one standing!") : T(`Quedó en pie ${arroba(l[0])}`, `${arroba(l[0])} is the last one standing`), "") : say(T("¡Cayeron al mismo tiempo!", "They fell at the same time!"), v.duelo ? T("Otra vez, solo ellos", "Again, just them") : "");
  }
}
let musica = "";
/** Tu círculo y la flecha de a dónde apuntas: tu personaje da la vuelta hacia ella. */
let vira = 0; function guia(v, k, t, ms, dt) {
  const i = propio(), p = v?.players[i], va = Boolean(p) && (v.phase === "play" || v.phase === "lista") && !ended && !paused() && esta(p) && u === null; $("palanca").classList.toggle("no", Boolean(p) && u === null && (v.phase === "fin" || (v.phase === "play" && !esta(p)))); if (!va) return sinGuia(); const c = cabeza(v, i, k), hacia1 = Math.PI / 2 - ((quiero ?? c.h) / REGLAS.GIROS) * TAU; vira = mio.visible ? corre(vira, hacia1, Math.min(1, dt * 26)) : hacia1;
  mio.visible = flecha.visible = true; mio.position.set(c.x, 0.09, c.z); mio.scale.setScalar(v.phase === "lista" ? 1.15 + Math.sin(ms / 120) * 0.16 : 1); flecha.position.set(c.x + Math.sin(vira) * 0.98, 0.1, c.z + Math.cos(vira) * 0.98); flecha.rotation.y = vira; flecha.scale.setScalar(palo.puesta || raton || teclas.size ? 1.12 : 0.9); flecha.material.opacity = quiero === null ? 0.55 : 1;
}
/** El mapita: la jaula completa, los hilos y dónde va cada quien. Solo si juegas y tu pantalla no la enseña toda. */
let pintado = 0; const lapiz = $("mapa").getContext("2d");
function mapa(v, k, ms) {
  const on = Boolean(v) && cerca && u === null && !ended && !sacri.activo() && (v.phase === "play" || v.phase === "lista") && propio() >= 0 && esta(v.players[propio()]), m = $("mapa"); m.hidden = !on; if (!on || ms - pintado < 66) return; pintado = ms;
  const W = m.clientWidth, H = Math.round(W * REGLAS.ALTA), d = Math.min(2, devicePixelRatio || 1); if (m.width !== Math.round(W * d)) { m.width = Math.round(W * d); m.height = Math.round(H * d); } const x = lapiz, q = (W / 2 - 3) / pista, X1 = (a) => W / 2 + a * q, Z1 = (a) => H / 2 + a * q; x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H); x.lineJoin = x.lineCap = "round";
  const ovalo = (f, c) => { x.beginPath(); x.ellipse(W / 2, H / 2, pista * f * q, pista * REGLAS.ALTA * f * q, 0, 0, 7); x.fillStyle = c; x.fill(); }, f = REGLAS.abierta(v, v.n); ovalo(1, "#5a1f16e6"); ovalo(f, "#f4eee3f2"); x.lineWidth = 2; x.strokeStyle = f < 1 ? "#ff4a2e" : "#ffffff"; x.stroke();
  if (v.phase === "play") { const C = REGLAS.hilos(v), desde = v.practica ? v.n - REGLAS.VIEJO : 0; guys.forEach((g, i) => { const p = v.players[i], c = C.p[i]; if (!p.tr) return; x.beginPath(); let abajo = false; for (let n = Math.max(c.n0, desde); n <= Math.min(v.n, p.fin ?? 1e9); n += 3) { if (!c.V[n]) { abajo = false; continue; } const a = X1(c.X[n] / UNO), b = Z1(c.Z[n] / UNO); abajo ? x.lineTo(a, b) : x.moveTo(a, b); abajo = true; } x.lineWidth = 2; x.strokeStyle = color(i); x.globalAlpha = p.out === null ? 1 : 0.45; x.stroke(); x.globalAlpha = 1; }); }
  const punto = (i, r) => { const p = v.players[i]; if (!esta(p)) return; const c = cabeza(v, i, k); x.beginPath(); x.arc(X1(c.x), Z1(c.z), r, 0, 7); x.fillStyle = color(i); x.fill(); x.lineWidth = 1.6; x.strokeStyle = "#101622"; x.stroke(); }; guys.forEach((_, i) => i !== propio() && punto(i, 3.4)); const p = v.players[propio()]; if (esta(p)) { const c = cabeza(v, propio(), k); x.beginPath(); x.arc(X1(c.x), Z1(c.z), 7, 0, 7); x.fillStyle = "#fff"; x.fill(); x.strokeStyle = "#101622"; x.lineWidth = 2; x.stroke(); punto(propio(), 4.4); }
}
function loop(ms) {
  const dt = Math.min(0.05, Math.max(0, (ms - last) / 1000)); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const t = now(); let w, hubo = practican(t); while (ensayo && (w = REGLAS.wakeAt(ensayo)) !== null && w <= t) { REGLAS.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") { practica(); break; } } if (hubo && ensayo) deLaSala(copia(REGLAS.view(ensayo))); }
  const t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(t, entre(v, t)); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null, [w, h] = mv ? [mv, m] : [v, t], k = w ? entre(w, h) : 0; script(v, t); reune(room.pausedAt ? 0 : dt);
  if (v && !paused()) { if (!ended) { novedades(w, h, mv ? "m" : ""); gente(w, k, h, ms, dt, Boolean(mv)); losHilos(u !== null && !mv ? null : w, k); } else guys.forEach((g) => g.update(dt)); }
  else if (!v) guys.forEach((g, i) => { const a = (i / guys.length) * TAU + 0.4; vacia(g); g.root.position.set(Math.cos(a) * pista * 0.5, 0, Math.sin(a) * mundo.B * 0.5); g.root.rotation.y = 0; g.anima("idle"); g.update(dt); for (const o of [g.sombra, g.aro, g.fondo]) { o.visible = true; o.position.x = g.root.position.x; o.position.z = g.root.position.z; } });
  laJaula(w, k, h, room.pausedAt ? 0 : dt); capitan(v, t, ms, dt * (room.pausedAt ? 0.3 : 1)); frameCamera(dt, v, t); guia(v, k, t, ms, dt); mapa(v, k, ms); mundo.mueve(paused() && !sacri.activo() ? 0 : dt); sacri.pinta(dt); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() {
  mundo.llena(); const v = REGLAS.create(guys.length, 7, 0, {}); Object.assign(v, { phase: "play", at: 0 }); REGLAS.cuenta(v, 1500); losHilos(v, 0); for (const g of guys) for (const o of cosas(g)) o.visible = true; for (const o of [mio, flecha, ...hebrasJefe]) o.visible = true;
  await stage.calienta(crew, [jefe, ...guys], mundo.DIBUJOS); mundo.limpia(); for (const g of guys) { vacia(g); alReves(g); } sinGuia(); for (const h of hebrasJefe) h.visible = false; mundo.agujero.empieza(); mundo.agujero.listo(); view = null;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, meta = Number(HASH.get("meta")) || REGLAS.META, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto,@caro,@dani").split(",").slice(0, REGLAS.MAX), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? REGLAS.INTRO : 0), { level, meta, sac: sacDePrueba() }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => {
    if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (sacri.prueba(R, s, t) || any) send();
    solos(s, t, entraJ);
  }, 16);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); await Promise.race([Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), new Promise((f) => setTimeout(f, 4000))]).catch(() => {}); progress(75);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all([jefe, ...guys].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, hora: () => now(), get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, get jefe() { return jefe; }, get u() { return u; }, get quiero() { return quiero; }, get cerca() { return cerca; }, cabeza, set ritmo(k) { hora(); ritmo = k; } };

