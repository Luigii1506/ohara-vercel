// «La luz de Imu»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en imu-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&yo=2][&ver=1][&solo=1][&d=2][&lag=160][&bucle=1][&ya=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada (de 3 a 9 nombres; el primero es Imu y eres tú)
// Quien se esconde: palanca (o WASD / flechas) y un botón (Espacio): Empujar · de fantasma, ¡Bu! — Imu: arrastra su luz, toca los escondites y Lanza.
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`R.cuenta`): por eso lo tuyo se ve al instante.
// A CIEGAS: a Imu, a quien mira y a OBS la sala NO les manda dónde está nadie (`R.para`); aquí solo se ve lo que llega (`oculto`).
import * as THREE from "three";
import * as R from "./imu-reglas.js";
import * as audio from "./imu-audio.js";
import { crearBots, crearEscondido } from "./imu-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { acercar, volar } from "../motor/golpe.js";
import { calm, crearEscena } from "../motor/escena.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; }, uno = (l) => l[Math.floor(Math.random() * l.length)];
const CONFETI = ["#ffc53a", "#ff9c6a", "#83aff6", "#8fdcff", "#ffffff"], ORO = "#d4a72c", CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>', FANTASMA = '<svg class="fanta" viewBox="0 0 24 24"><path d="M12 2.500c-4.600 0-7.500 3.400-7.500 8V21l2.600-2 2.400 2 2.500-2 2.500 2 2.400-2 2.600 2V10.500c0-4.600-2.900-8-7.500-8z" fill="#fff"/><circle cx="9.300" cy="10.500" r="1.700" fill="#152033"/><circle cx="14.700" cy="10.500" r="1.700" fill="#152033"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.62, GRANDE = 0.94, { hacia } = R;
let mundo, crew, guys = [], mio, objetivo, adios, shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], fichas = [], ended = false, seenPhase = "", vivo = false, quieto = false;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `ensayo` = la práctica mientras esperas. */
let base = null, eco = null, mios = [], qn = 0, ensayo = null; const dichos = new Set();
/** Lo de Imu en este aparato: su luz y sus marcas, al instante. */
let luz = null, marcadas = null;
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
const jefe = () => (room?.seats.length ? room.seats.reduce((m, s, i) => (s.color < room.seats[m].color ? i : m), 0) : 0), soyImu = () => propio() >= 0 && propio() === jefe(), reloj = (v, t) => (v?.phase === "oscuro" && t < v.wait ? v.wait : t);
const color = (i) => (i === jefe() ? ORO : COLORES[((room.seats[i]?.color ?? 1) + 7) % 8]), arroba = (i) => room.seats[i]?.name ?? "";
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
function cuenta(t) {
  if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "oscuro") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "oscuro" && !R.ciego(eco, me())) R.cuenta(eco, t); return eco;
}
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); if (marcadas && v.players[i].q >= marcadas.q) marcadas = null; } };
/** A quién sacaron de su lugar se enseña cuando la sala lo confirmó (o ya pasó `SEGURO`): por un tirón del internet a lo mejor no fue. */
const SEGURO = 260, seguro = (h, t, muestra) => muestra || ensayo || t - h.t >= SEGURO || Boolean(base?.hechos.some((q) => q.key === h.key));
const copia = (x) => JSON.parse(JSON.stringify(x));

// ---------- La gente: con capucha de su color · fantasma (se ve a través) · carbón ----------
const tintes = new Map();
/** El mismo material, de fantasma o quemado. La cara quemada: negra con los ojos blancos. */
function tinte(m, tipo, parte) {
  const key = `${tipo}${parte}`; if (!tintes.has(m)) tintes.set(m, new Map()); const de = tintes.get(m); if (de.has(key)) return de.get(key); const n = m.clone(), antes = m.onBeforeCompile, k0 = m.customProgramCacheKey?.() ?? "", F = tipo === "fantasma";
  if (F) { n.transparent = true; n.depthWrite = parte !== "filo"; } n.onBeforeCompile = (s, r) => {
    antes?.call(m, s, r); s.vertexShader = `varying float vAlto;\n${s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vAlto = position.y;")}`;
    s.fragmentShader = `varying float vAlto;\n${s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      { vec3 q = diffuseColor.rgb; float l = dot(q, vec3(.3, .59, .11)); ${F ? (parte === "filo" ? "diffuseColor.rgb = vec3(.30, .42, .95); diffuseColor.a = .55 * smoothstep(-.5, .25, vAlto);" : `diffuseColor.rgb = ${parte === "cara" ? "mix(vec3(.10,.08,.32), vec3(.93,.97,1.), smoothstep(.1,.7,l))" : "mix(q, vec3(.80, .90, 1.), .52)"}; diffuseColor.a = .84 * smoothstep(-.52, .3, vAlto);`) : parte === "filo" ? "" : parte === "cara" ? "diffuseColor.rgb = mix(vec3(1.), vec3(.09, .07, .11), smoothstep(.12, .5, l));" : "diffuseColor.rgb = mix(vec3(.07, .055, .09), vec3(.27, .23, .30), l);"} }`)}`;
  }; n.customProgramCacheKey = () => `imu${key}${k0}`; de.set(key, n); return n;
}
function pinta(g, tipo = null) {
  if (g.tipo === tipo || !g.mallas.length) return; g.tipo = tipo; for (const o of g.mallas) o.material = tipo ? tinte(o.userData.real, tipo, o === g.rostro ? "cara" : o.userData.filo ? "filo" : "") : o.userData.real; g.aureola.visible = tipo === "fantasma";
}
const mueveCuerpo = (g, dt) => { g.update(dt); if (g.tipo && g.rostro) g.rostro.material.map = g.rostro.userData.real.map; };
function muneco(g, i, imu) {
  g.root.scale.setScalar(imu ? GRANDE : SIZE); scene.add(g.root); g.sombra = mundo.sombra(imu ? 0.8 : 0.5); scene.add(g.sombra); g.aureola = mundo.aureola(); g.root.add(g.aureola);
  return Object.assign(g, { i, imu, giro: 0, incl: 0, puff: 0, lejos: true, visto: {}, vuelo: null, tipo: null, mallas: [], rostro: null, asoma: 0 });
}
const listo = (g) => { g.root.traverse((o) => { if (!o.isMesh || g.aureola === o || g.aureola === o.parent) return; o.userData.real = o.material; o.userData.filo = o.material.side === THREE.BackSide; g.mallas.push(o); if (o.name === "face" && !g.rostro) g.rostro = o; }); };
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key; const J = jefe();
  for (const g of guys) scene.remove(g.root, g.sombra); for (const id of ["tags", "marca"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null; $("marca").className = `m${room.seats.length - 1}`; $("tags").className = room.seats.length > 6 ? "muchos" : "";
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i), imu = i === J, g = muneco(crew.crear({ color: imu ? COLORES[3] : c, ropa: imu ? TRAJES.imu.ropa : TRAJES.infiltrado.ropa, traje: s.traje }), i, imu); guys.push(g); g.lista.then(() => listo(g));
    const t = el("div", { className: `tag${own ? " me" : ""}${imu ? " imu" : ""}`, innerHTML: imu ? CORONA : "" }); t.append(nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}${imu ? " imu" : ""}`, innerHTML: imu ? CORONA : FANTASMA }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("span")); f.style.setProperty("--c", c); fichas.push(f);
  }); if (fichas.length) $("marca").append(fichas[J], ...fichas.filter((_, i) => i !== J));
  if (me() >= 0) mio.material.color.set(color(me())).lerp(new THREE.Color("#ffffff"), 0.4);
}
/** El salón se arma con su tamaño (crece con cuánta gente juega). Si Ohara la cambia mientras esperan, se quita el anterior. */
let armada = "", base0 = null;
function arma(n) {
  const { a, b } = R.salon(Math.max(3, n)), k = `${a}|${b}`; if (k === armada) return; if (armada) { for (const o of [...scene.children]) if (!base0.has(o)) scene.remove(o); seats.key = ""; ESTRELLAS.length = 0; } else base0 = new Set(scene.children); armada = k; mundo = crearMundo(stage, a, b); adios = mundo.letrero(T("¡Adiós!", "Bye!"));
  const anillo = (r0, r1, c) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 44).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95, depthWrite: false })); m.visible = false; m.renderOrder = 2; scene.add(m); return m; }; mio = anillo(0.48, 0.58, "#ffffff"); objetivo = anillo(0.58, 0.72, "#ffe04a");
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, clase = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.className = clase; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.copy(p).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 14) $("pops").firstChild.remove(); }
/** Globos de lo que dicen: se piden en cada cuadro con `globo(...)` y el que ya nadie pide se quita. */
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x, y] = project(at), w = g.offsetWidth / 2 + 5; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(techoAlto() + g.offsetHeight + 4, y)}px) translate(-50%,-100%)`); }
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const techoAlto = () => (innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine") ? 8 : $("marca").getBoundingClientRect().bottom);
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error, jefe() === me(), room.seats[jefe()]?.name]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: jefe() === me() ? T("Eres Imu. Se esconden a oscuras y tú no ves nada: marca dónde va a caer tu luz. Practica mientras empieza.", "You're Imu. They hide in the dark and you see nothing: mark where your light falls. Practice while you wait.") : T("Escóndete antes de que se prenda la luz. Si está lleno, saca a alguien de un empujón. Practica mientras empieza.", "Hide before the lights come on. If it's full, shove someone out. Practice while you wait.") })] : []));
}
function podium() {
  const v = room.view, rank = room.places ?? R.places(v); if (!rank) return; const n = rank.length, J = v.jefe, won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], ganaImu = won.seat === J, list = el("div", { id: "lista", className: n > 4 ? "muchos" : "" });
  for (const p of rank) { const s = room.seats[p.seat], q = v.players[p.seat], texto = p.seat === J ? T(`borró a ${q.borro}`, `erased ${q.borro}`) : q.out === null ? T("se salvó", "survived") : T(`cayó en la ${q.out}.ª`, `out in round ${q.out}`), row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: [p.seat === J ? `Imu, ${texto}` : texto, b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? (ganaImu ? T("¡Los borraste a todos!", "You erased them all!") : T("¡Sobreviviste a Imu!", "You survived Imu!")) : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), el("p", { textContent: ganaImu ? T("Nadie escapó de la luz de Imu", "No one escaped Imu's light") : T("El Trono Vacío ya no está vacío", "The Empty Throne isn't empty anymore") }), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "lanza", "palanca", "teclas", "say", "marca", "big", "reloj", "ciego", "mapa"]) $(id).hidden = true; $("panel").hidden = false; said = ""; mio.visible = objetivo.visible = false; entra.destello("#ffe9b0", 0.7); view = null; mundo.limpia(); adios.visible = false; mundo.abre(false, 0); mundo.sitios([], 0); mundo.quemados([]); mundo.ambiente(0); for (const e of ESTRELLAS) e.visible = false;
  // En el Trono Vacío se sienta quien ganó; los demás, en la escalera.
  const otros = rank.slice(1).filter((p) => p.seat !== J).map((p) => p.seat), pone = (g, x, y, z, giro, s) => { g.podio = V(x, y, z); g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(s); g.root.rotation.set(0, giro, 0); g.incl = 0; g.sombra.visible = false; };
  const rey = guys[won.seat]; pinta(rey, null); pone(rey, 0, mundo.asiento.y + 0.12, mundo.asiento.z + 0.06, 0, GRANDE); rey.anima("sit"); rey.cara("happy"); rey.rey = true; if (!ganaImu) { const c = mundo.coronita(); c.position.set(0, 1.93, -0.06); c.rotation.x = -0.1; c.scale.setScalar(1.12); rey.root.add(c); const m = guys[J]; m.viste({ ropa: TRAJES.imu.ropa.filter((id) => id !== "imu_corona") }); pone(m, -2.25, mundo.DECK, mundo.pie.z - 0.35, 0.4, GRANDE * 0.9); m.anima("panic"); m.cara("cry"); }
  otros.forEach((i, k) => { const g = guys[i], fila = k < 4 ? 0 : 1, en = fila ? otros.length - 4 : Math.min(4, otros.length), c = fila ? k - 4 : k, lado = (c % 2 ? 1 : -1) * (Math.floor(c / 2) + (en === 1 ? 0 : 0.5)), x = lado * (fila ? 1.05 : 1.12) + (Math.abs(lado) < 1 ? Math.sign(lado || 1) * 0.55 : Math.sign(lado) * 0.35), z = mundo.pie.z + (fila ? 3.7 : 2.55), y = fila ? 0 : 0.3; pinta(g, "fantasma"); pone(g, x, y, z, -x * 0.12, SIZE); g.flota = true; g.anima(ganaImu ? "idle" : "cheer"); g.cara(ganaImu ? "cry" : "happy"); });
  if (ganaImu) rey.cara("happy"); audio.ponte("calma"); audio.volumen(0.14); audio.efecto(ganaImu ? "ganaImu" : "gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, mundo.DECK + 3.4, mundo.asiento.z + 1), 26, ganaImu ? ["#ff935d", "#ffc53a", "#83aff6"] : CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000); if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const otra = armada; arma(m.seats.length); const antesK = seats.key; seats(); if (vivo && (otra !== armada || antesK !== seats.key)) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.2), 4, { size: 0.7 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); const id = `${v.phase}·${v.ronda}`; if (seenPhase !== id) { const antes = seenPhase; seenPhase = id; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien (o por dónde va la luz de Imu): se cuenta aquí igual que en la sala. */
function pedacito({ m, l }) { const v = playing() && base; if (!v) return; if (l) { if (v.phase === "apunta") { base.luz = { x: l[0], z: l[1] }; if (eco) eco.luz = { ...base.luz }; } return; } if (v.phase !== "oscuro") return; const p = v.players[m.i]; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); } }
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mundo.abre(false, 0); mundo.quemados([]); mundo.sitios([], 0); adios.visible = false; mios = []; base = eco = luz = marcadas = null; dichos.clear(); suena.clear(); for (const g of guys) { g.lejos = true; g.visto = {}; g.root.visible = true; pinta(g, null); g.root.scale.setScalar(g.imu ? GRANDE : SIZE); } }
function pausa() { quieto = paused(); $("pausa").hidden = !quieto || ended; $("big").hidden = true; audio.volumen(quieto ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  mios = []; marcadas = luz = null; tags.forEach((t) => t.classList.remove("out")); suena.clear(); for (const g of guys) g.visto = {};
  if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.32); }
  if (v.phase === "oscuro") { dichos.clear(); mundo.limpia(); if (antes) corte("#070c15"); view = null; audio.ponte("oscuro"); audio.volumen(0.3); if (vivo) { audio.efecto("apaga"); big(v.final ? T("¡La final!", "The final!") : v.ronda === 1 ? T("¡A esconderse!", "Hide!") : T(`Ronda ${v.ronda}`, `Round ${v.ronda}`), 1.5); } }
  if (v.phase === "vio") { corte("#fff6e0"); view = null; audio.ponte("nada"); if (vivo) { audio.efecto("tevi"); big(T("¡TE VI!", "I SEE YOU!"), 1.5, "mal"); } }
  if (v.phase === "apunta") { mundo.limpia(); if (antes) corte("#070c15"); view = null; audio.ponte("apunta"); audio.volumen(0.34); }
  if (v.phase === "cae") { audio.ponte("nada"); } if (v.phase === "luz") { for (const o of [mundo.mano, mundo.resorte, adios, ...mundo.hoyos]) o.visible = false; mundo.marcas([]); mundo.abre(false, 0); audio.ponte("calma"); audio.volumen(0.26); } if (v.phase === "fin") { audio.ponte("nada"); }
  if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Lo que se oye a oscuras. A Imu (y al stream) solo le llega el ruido, en cualquier parte de la pantalla: no dice dónde fue. */
const GRITOS = () => [T("¡Quítate!", "Move!"), T("¡Ay!", "Ow!"), T("¡Es mío!", "Mine!"), T("¡Oye!", "Hey!"), T("¡Ya está lleno!", "It's full!"), T("¡No empujes!", "Stop pushing!"), T("¡PUM!", "BAM!"), T("¡Aquí no!", "Not here!")];
function ruido(h) { const bu = h === "bu", e = el("b", { className: `ruido${bu ? " bu" : ""}`, textContent: bu ? T("¡BUUU!", "BOO!") : uno(GRITOS()) }), arriba = Math.random() < 0.5; e.style.left = `${8 + Math.random() * 62}%`; e.style.top = `${arriba ? 17 + Math.random() * 12 : 66 + Math.random() * 20}%`; e.style.setProperty("--g", `${(Math.random() - 0.5) * 26}deg`); $("ciego").append(e); e.addEventListener("animationend", () => e.remove()); }
/** Lo que acaba de pasar: se ve y se oye una vez. */
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : me();
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key) || (h.h !== "aire" && h.h !== "sale" && !seguro(h, t, muestra))) continue; dichos.add(key); if (!vivo || t - h.t > 1100) continue;
    if (h.i === undefined) { ruido(h.h); audio.efecto(h.h === "bu" ? "bu" : "empuja", 0.8); continue; } const mia = h.i === yo || h.j === yo, k = mia || yo < 0 ? 1 : 0.4, at = h.x === undefined ? null : V(h.x, 0.9, h.z);
    if (h.h === "entra") { mundo.salta(h.id); audio.efecto("escondido", k); const p = guys[h.i].root.position; mundo.humo(V(p.x, 0.5, p.z), 3, { size: 0.45, vida: 0.4 }); if (h.i === yo) { navigator.vibrate?.(25); pop(T("¡Escondido!", "Hidden!"), p.clone().setY(1.7), "yo"); } }
    if (h.h === "sale") { mundo.salta(h.id, 0.7); audio.efecto("sale", k); }
    if (h.h === "aire") { audio.efecto("aire", k * 0.8); const g = guys[h.i], f = hacia(v.players[h.i].f); mundo.dibujo("viento", g.root.position.clone().add(V(f.x * 0.8, 0.6, f.z * 0.8)), { de: 0.24, a: 0.3, ancho: 4, vida: 0.2, giro: -Math.atan2(f.z * 0.8, f.x), alpha: 0.8 }); }
    if (h.h === "empuja") {
      mundo.dibujo("pega", at, { de: 0.5, a: 1.8, vida: 0.26 }); mundo.humo(at.clone().setY(0.3), 4, { size: 0.6, spread: 1.6, vida: 0.45 }); if (h.id >= 0) mundo.salta(h.id, 1); audio.efecto("empuja", k); guys[h.j].cara("ouch", 0.9);
      if (h.j === yo) big(T(`¡${arroba(h.i)} te sacó!`, `${arroba(h.i)} shoved you out!`), 1.2, "mal"); else if (h.i === yo) pop(h.roba ? T("¡Es mío!", "Mine!") : T("¡Quítate!", "Move!"), at.clone().setY(1.8), "yo"); else pop(uno(GRITOS()), at.clone().setY(1.7), "chico"); if (mia) { shake = Math.max(shake, h.j === yo ? 0.9 : 0.4); navigator.vibrate?.(h.j === yo ? [80, 40, 120] : 40); }
    }
    if (h.h === "bu") {
      audio.efecto("bu", k); if (h.id >= 0) mundo.salta(h.id, 1); mundo.dibujo("rosa", at, { de: 0.4, a: 1.7, vida: 0.26 }); mundo.onda(at, { r: 1.9, color: "#c1d7fa" }); for (let j = 0; j < 4; j++) mundo.dibujo("sudor", at.clone().setY(1.3), { de: 0.2, a: 0.16, vida: 0.7, v: V((Math.random() - 0.5) * 3, 2.4, (Math.random() - 0.5) * 2), cae: 8 }); guys[h.j].cara("ouch", 1.4); pop(T("¡BU!", "BOO!"), guys[h.i].root.position.clone().setY(2), "bu");
      if (h.j === yo) { big(T(`¡${arroba(h.i)} te asustó!`, `${arroba(h.i)} scared you!`), 1.3, "mal"); shake = Math.max(shake, 0.9); navigator.vibrate?.([60, 30, 60, 30, 140]); } else if (h.i === yo) big(T("¡Qué susto le diste!", "You scared them out!"), 1.2);
    }
  }
}

// ---------- Correr y los botones ----------
let rumboD = -1, pegaYa = 0, mandado = 0;
function manda(t, g) { const m = { q: ++qn, t: Math.round(t), d: rumboD, ...(g ? { g: 1 } : {}) }; mandado = performance.now(); if (ensayo) { R.move(ensayo, me(), m, Math.max(m.t, Math.ceil(ensayo.ya))); return ve(); } mios.push({ i: me(), ...m }); eco = null; sala.jugada(m); }
/** En cada cuadro: manda lo que cambió. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || p.jefe || v.phase !== "oscuro" || paused() || real() < v.wait || t >= v.until || ended) { pegaYa = 0; return; } const ms = performance.now(), puedo = R.fantasma(p) ? R.puedeBu(v, p, t) : R.puede(v, p, t);
  if (pegaYa) { if (puedo) { pegaYa = 0; return manda(t, true); } if (ms - pegaYa > 260) pegaYa = 0; } if (rumboD !== p.d && ms - mandado > (rumboD < 0 ? 25 : 70)) manda(t, false);
}
/** Mientras espera a los demás: quien se esconde, un rato largo a oscuras con los que juegan solos; Imu, a marcar y lanzar (sin contarle a nadie). */
let bots = null; const ve = () => deLaSala(copia(R.para(R.view(ensayo), me())));
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = room.seats.length, imu = jefe() === me(); ensayo = R.create(n, (Math.random() * 2 ** 32) >>> 0, t, { level: 1, lugares: room.seats.map((s) => s.color) }); if (n > 1 || imu) R.advance(ensayo, t); ensayo.final = false; bots = imu ? null : ensayo.players.map((p, i) => (i === me() || p.jefe ? null : crearEscondido(i, 0.35)));
  if (imu) { ensayo.players.forEach((p) => { if (p.jefe) return; const h = uno(ensayo.sitios.filter((q) => R.cabe(ensayo, q))); if (!h) return; p.en = h.id; const a = R.asiento(h, R.adentro(ensayo, h.id).length - 1); p.x = a.x; p.z = a.z; }); ensayo.phase = "apunta"; ensayo.at = t; ensayo.tope = Math.min(2, ensayo.sitios.length - 1); ensayo.luz = { x: 0, z: -1 }; } ensayo.until = t + 600000; ensayo.foto = ensayo.until; olvida(); ve(); audio.ponte(imu ? "apunta" : "oscuro"); audio.volumen(0.2); view = null;
}
function practican(t) {
  let hubo = false; if (ensayo.phase === "oscuro") { const v = eco; if (v) bots.forEach((b, i) => { const d = b?.(v, t); if (d) hubo = R.move(ensayo, i, { q: ensayo.players[i].q + 1, t, ...d }, t) || hubo; }); return hubo; }
  let w; while (ensayo && (w = R.wakeAt(ensayo)) !== null && w <= t) { if (ensayo.phase === "luz" || ensayo.phase === "vio") return practica(), false; const antes = ensayo.phase; R.advance(ensayo, t); hubo = true; if (ensayo.phase !== antes) { suena.clear(); if (ensayo.phase === "fin") return practica(), false; } } return hubo;
}
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Set();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => propio() >= 0 && !soyImu() && !ended, cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() {
  const va = propio() >= 0 && !ended && u === null, imu = soyImu(); $("pad").hidden = !va || imu; $("palanca").hidden = !va || imu || (!tactil && !palo.puesta); $("teclas").hidden = !va || tactil; if (imu) $("palanca").hidden = true;
  if (!tactil && !$("teclas").firstChild) $("teclas").innerHTML = imu ? T("Mueve tu luz y <kbd>clic</kbd> en un escondite · <kbd>Espacio</kbd> lanzar", "Move your light and <kbd>click</kbd> a hideout · <kbd>Space</kbd> fire") : T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr · <kbd>Espacio</kbd> empujar", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run · <kbd>Space</kbd> shove"); if (va && !imu && !palo.puesta) palo.reposo();
}
/** Hacia dónde apunta el dedo o las teclas. */
function rumbea() {
  if (palo.puesta) { rumboD = Math.hypot(palo.dx, palo.dy) < 9 ? -1 : R.rumbo(palo.dx, palo.dy); return; }
  const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0), x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"), y = h("KeyS", "ArrowDown") - h("KeyW", "ArrowUp"); rumboD = x || y ? R.rumbo(x, y) : -1;
}
const golpea = (on) => { $("pega").classList.toggle("on", on); if (on) pegaYa = performance.now(); };
/** Ya no hay dedos en la pantalla: el botón no puede seguir apretado. */
function sinDedos() { if (deDedo.size) golpea(false); deDedo.clear(); }

// ---------- Imu: su luz, sus marcas y lanzar ----------
const rayoP = V(), rayoD = V(); /** Dónde del piso está ese punto de la pantalla. */
function piso(x, y, alto = 0.4) { rayoP.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(camera); rayoD.copy(rayoP).sub(camera.position); if (rayoD.y > -0.001) return null; const k = (alto - camera.position.y) / rayoD.y; return { x: camera.position.x + rayoD.x * k, z: camera.position.z + rayoD.z * k }; }
const apunto = () => { const v = base; return v && v.phase === "apunta" && soyImu() && !paused() && !ended && u === null ? v : null; }, tiros = (v) => (marcadas && v.phase === "apunta" ? marcadas.ids : v.tiros);
let luzAt = 0, luzDedo = -1;
function manda2(d) { const m = { q: ++qn, ...d }; if (ensayo) { R.move(ensayo, me(), m, Math.round(now())); return ve(); } sala.jugada(m); }
function pasea(x, y, ya) { const v = apunto(); if (!v) return; const p = piso(x, y); if (!p) return; luz = { x: clamp(p.x, -v.a - 0.4, v.a + 0.4), z: clamp(p.z, -v.b - 0.4, v.b + 0.4) }; const ms = performance.now(); if (!ya && ms - luzAt < 110) return; luzAt = ms; manda2({ a: [Math.round(luz.x * 100) / 100, Math.round(luz.z * 100) / 100] }); }
/** Toca un escondite: lo marca o le quita la marca. */
function marca(x, y) {
  const v = apunto(); if (!v) return; const a = piso(x, y, 0.45), b = piso(x, y, 0.95); let best = null, l = Infinity; for (const h of v.sitios) for (const q of [a, b]) { if (!q) continue; const d = Math.hypot(q.x - h.x, q.z - h.z) - h.r; if (d < 0.6 && d < l) { l = d; best = h; } } if (!best) return;
  const ids = tiros(v).slice(), k = ids.indexOf(best.id); if (k >= 0) ids.splice(k, 1); else { if (ids.length >= v.tope) ids.shift(); ids.push(best.id); } marcadas = { ids, q: qn + 1 }; audio.efecto(k >= 0 ? "borra" : "marca"); navigator.vibrate?.(30); if (k < 0) for (let j = 0; j < 7; j++) mundo.dibujo("tinta", V(best.x, 0.9, best.z), { de: 0.16, a: 0.1, vida: 0.6, v: V((Math.random() - 0.5) * 4, 2.6, (Math.random() - 0.5) * 3), cae: 9 }); manda2({ m: best.id });
}
function lanza() { const v = apunto(); if (!v || tiros(v).length !== v.tope || now() < v.at + 620) return; audio.efecto("lanza"); navigator.vibrate?.([30, 30, 90]); manda2({ f: 1 }); }
$("lanza").addEventListener("click", lanza);
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sonidos,#lanza") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); } window.focus();
  if (soyImu()) { luzDedo = e.pointerId; pasea(e.clientX, e.clientY, true); return marca(e.clientX, e.clientY); }
  if (e.isPrimary) { sinDedos(); palo.suelta(); } if (!e.target.closest?.("#pega")) return palo.abajo(e); if (propio() < 0 || ended) return; deDedo.add(e.pointerId); golpea(true);
}, { passive: false });
addEventListener("pointermove", (e) => { if (soyImu() && (e.pointerType === "mouse" || e.pointerId === luzDedo)) pasea(e.clientX, e.clientY, false); }, { passive: true });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { if (e.pointerId === luzDedo) luzDedo = -1; if (deDedo.delete(e.pointerId)) golpea(false); });
const GOLPE = new Set(["Space", "KeyJ", "Enter", "KeyE"]);
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey) return; const a = GOLPE.has(e.code), m = /^(Key[WASD]|Arrow)/.test(e.code); if (!a && !m) return; if (e.target.closest?.("#sonidos,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || propio() < 0) return; audio.abrir(); if (soyImu()) return a ? lanza() : undefined; if (a) golpea(true); else { teclas.add(e.code); rumbea(); } });
addEventListener("keyup", (e) => { if (GOLPE.has(e.code)) golpea(false); if (teclas.delete(e.code)) rumbea(); });
addEventListener("blur", () => { teclas.clear(); rumbea(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); sinDedos(); palo.suelta(); pegaYa = 0; rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): el salón con el nombre · Imu en el trono y quién es hoy · una jugada de muestra (se esconde, lo sacan, y a quien lo sacó le cae la luz) y 3, 2, 1. */
const E = { imu: R.TOMAS.lugar, muestra: R.TOMAS.lugar + R.TOMAS.imu }, MFIN = 7300, entra = crearEntrada(); let u = null;
const OSC = 3300, muestra = { s: null, m: 0, q: null };
function guion(m) {
  const M = muestra; if (!M.s || m < M.m) {
    const n = guys.length, s = (M.s = R.create(n, 5, 0, { level: 2, lugares: room.seats.map((q) => q.color) })); M.m = 0; M.q = {}; M.marco = M.tiro = false; s.ronda = 1; R.advance(s, 0); Object.assign(s, { at: -3000, until: OSC + 1700, final: false, tope: 1, bolsa: ["papel", "cohete"], quemados: [] }); s.sitios = [{ id: 901, x: -1.45, z: 0.1, r: R.CHICO.r, cabe: 1, v: 0, n: 0 }, { id: 902, x: 1.75, z: -0.9, r: R.CHICO.r, cabe: 1, v: 2, n: 0 }, { id: 903, x: 0, z: -3, r: R.GRANDE.r, cabe: 3, v: 1, n: 0 }];
    M.quien = s.players.flatMap((p, i) => (p.jefe ? [] : [i])).slice(0, 2); s.players.forEach((p, i) => { if (p.jefe) return; const k = M.quien.indexOf(i); if (k < 0) Object.assign(p, { out: 0, in: false }); else Object.assign(p, { out: null, en: -1, x: [0.3, 2.2][k], z: [2, 3][k], f: 20, t: 0, d: -1, solto: true }); }); [M.a, M.b] = M.quien;
  }
  const s = M.s, A = s.players[M.a], B = s.players[M.b];
  while (M.m < m) {
    M.m += R.PASO; const t = M.m; if (s.phase === "oscuro") {
      const va = (i, x, z) => { const o = R.donde(s, s.players[i], t); return Math.hypot(x - o.x, z - o.z) < 0.2 ? -1 : R.rumbo(x - o.x, z - o.z); }, manda3 = (i, d, g) => { const p = s.players[i]; if (i === undefined || (d === p.d && !g)) return; M.q[i] = (M.q[i] ?? 0) + 1; R.forma(s, { i, q: M.q[i], t, d, ...(g ? { g: 1 } : {}) }); };
      if (A) { const fuera = A.emp || B?.emp; manda3(M.a, !fuera ? (A.en >= 0 ? -1 : va(M.a, -1.45, 0.1)) : A.en >= 0 || R.atado(A, t) ? -1 : va(M.a, 1.75, -0.9)); } if (B) { const o = R.donde(s, B, t), l = Math.hypot(o.x + 1.45, o.z - 0.1); if (B.en >= 0) manda3(M.b, -1); else if (l < 1.5 && A.en === 901 && !B.emp) manda3(M.b, R.rumbo(-1.45 - o.x, 0.1 - o.z), true); else if (t > 560 && !B.emp) manda3(M.b, va(M.b, -1.45, 0.1)); }
      R.cuenta(s, t); if (t >= OSC) { for (const i of M.quien) { const p = s.players[i]; if (p.en < 0) { const h = s.sitios.find((q) => R.cabe(s, q)); p.en = h.id; Object.assign(p, R.asiento(h, 0)); } p.k = null; } s.until = OSC; R.advance(s, OSC + R.GRACIA); s.tope = 1; }
    } else if (s.phase === "apunta") {
      const e = t - s.at, k = suave(e / 700); s.luz = { x: mix(1.6, -1.45, k), z: mix(-1.4, 0.1, k) }; if (e > 760 && !M.marco) { M.marco = true; s.tiros = [901]; } if (e > 1050 && !M.tiro) { M.tiro = true; R.move(s, s.jefe, { q: 9, f: 1 }, t); s.golpes[0].a = 1150; s.until = s.at + 1150 + 2700; }
    }
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, R.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return; const J = jefe();
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.imu - 80, chico: T("La luz de", "The light of"), grande: "Imu" }, fichas: [{ de: E.imu + 200, a: E.imu + 1850, chico: T("Quien se sienta en el Trono Vacío", "The one on the Empty Throne"), grande: "Imu" }, { de: E.imu + 1950, a: E.muestra - 80, chico: T("Hoy Imu es", "Today Imu is"), grande: arroba(J) || "Imu", der: true }] });
  if (entra.pasa("campana", u, 150)) audio.efecto("campana"); if (entra.pasa("imu", u, E.imu)) { entra.destello("#ffc79a", 0.4); audio.efecto("coro"); } if (entra.pasa("ojos", u, E.imu + 1900)) { audio.efecto("ojos"); shake = 0.6; }
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#bdd4fa", 0.7); dichos.clear(); suena.clear(); for (const g of guys) { g.lejos = true; g.visto = {}; } muestra.s = null; audio.ponte("oscuro"); }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.5); for (const g of guys) { g.lejos = true; g.visto = {}; pinta(g, null); } mundo.limpia(); mundo.abre(false, 0); mundo.quemados([]); suena.clear(); view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, R.INTRO - 2000 + k * 660)) { big(String(3 - k), 0.62); audio.efecto("cuenta"); }
}

// ---------- Cómo se van (chistoso a propósito) ----------
const ESTRELLAS = [];
function estrella(k, pos, a) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.scale.setScalar(0.24); s.renderOrder = 10; scene.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.52, pos.y + 1.36 + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.34); }
let mareos = 0; const caras = (g, m) => g.cara(m, 0.2), S = (g, x, y = x, z = x) => g.root.scale.set(SIZE * x, SIZE * y, SIZE * z);
const clin = (k, e, ms, p, own) => { if (al(`clin${k}`, e, ms)) { audio.efecto("clin"); mundo.dibujo("destello", p, { de: 0.2, a: 1.9, vida: 0.75, giro: 0, gira: 2, orden: 20 }); if (own) navigator.vibrate?.(60); } };
/** Si alguien se salvó, los fantasmas le hacen rueda por atrás: nadie tapa a quien ganó. */
function festeja(v, i) {
  if (v.phase !== "fin" || v.gana === null || v.gana === v.jefe) return null; const w = guys[v.gana].root.position, l = v.players.map((_, k) => k).filter((k) => k !== v.gana && k !== v.jefe), a = Math.PI * ((l.indexOf(i) + 0.5) / l.length), r = l.length > 4 && l.indexOf(i) % 2 ? 2.3 : 1.7; return { x: w.x + Math.cos(a) * r, z: w.z - 0.25 - Math.sin(a) * r * 0.75 };
}
/** Dónde queda el fantasma al salir y cuándo, según cómo se fue. */
const SALE = { ceniza: 1750, cohete: 1750, papel: 2050, quemado: 2000, globo: 2050, hoyo: 1750, boliche: 1900, mano: 2000, pinball: 2150, resorte: 2350 };
/** `w` = ms desde que se le ve · `at` = dónde estaba · `k` = su número entre los que caen (para los objetos que se comparten). Regresa false si ya salió su fantasma. */
function muere(g, i, modo, w, dt, ms, at, k, own) {
  const pos = g.root.position, key = `${modo}${i}`, fin = SALE[modo]; g.sombra.visible = false; g.root.visible = true;
  if (w >= fin) { // sale su fantasma
    const q = clamp((w - fin) / 700); if (al(`alma${i}`, w, fin)) { audio.efecto("alma", own ? 1 : 0.6); mundo.humo(V(at.x, 0.5, at.z), 5, { tipo: "blanco", size: 0.7, up: 1.2 }); } pinta(g, "fantasma"); const m = brinco(q); S(g, 0.94 * m + 0.01); pos.set(at.x, 0.1 + suave(q) * 0.55 + Math.sin(ms / 300 + i) * 0.06, at.z); g.giro = corre(g.giro, 0, 0.2); g.root.rotation.set(0, g.giro, Math.sin(ms / 420 + i) * 0.08); g.anima("wave"); caras(g, "cat"); mueveCuerpo(g, dt); return false;
  }
  const carbon = modo === "ceniza" || modo === "quemado"; pinta(g, carbon ? "carbon" : null); let anim = "panic", cara = "ouch", vel = 1; g.root.rotation.set(0, 0, 0); S(g, 1); pos.set(at.x, 0, at.z); g.pega = null;
  if (modo === "ceniza") { // se queda de estatua, estornuda y se deshace
    const c = mundo.cenizas[k % 3]; if (w < 1120) { anim = "stand"; vel = 0.02; const parpa = w % 620 < 130; cara = parpa ? "blink" : "open"; if (w > 640) { const z = clamp((w - 640) / 300); g.root.rotation.x = -0.22 * z; cara = "ouch"; if (w > 940) { g.root.rotation.x = 0.4; cara = "cry"; } } if (ms > g.puff) { g.puff = ms + 170; mundo.humo(V(pos.x, 1.5, pos.z), 1, { tipo: "hollin", size: 0.34, up: 0.8, spread: 0.2 }); } if (al(`achu${i}`, w, 900)) { audio.efecto("achu"); pop(T("¡Achú!", "Achoo!"), V(pos.x, 1.9, pos.z), "chico"); } }
    else { g.root.visible = false; if (al(`deshace${i}`, w, 1120)) { audio.efecto("deshace"); mundo.pedazos(V(pos.x, 0.7, pos.z), 16, 0.8, "#858f9e"); mundo.humo(V(pos.x, 0.4, pos.z), 7, { tipo: "hollin", size: 0.8, spread: 1.3 }); } c.visible = true; c.position.set(at.x, 0, at.z); const q = brinco((w - 1120) / 260); c.scale.set(q, q, q); c.userData.ojos.visible = w % 540 > 130; }
  } else if (modo === "cohete") { // sale como cohete hasta la ventana y ¡clin!
    const p = mundo.ventana; if (w < 480) { const z = calm ? 0 : Math.sin(ms / 14) * 0.05; pos.x += z; S(g, 1.1, 0.82, 1.1); g.giro = 0; if (ms > g.puff) { g.puff = ms + 45; mundo.humo(V(pos.x, 0.05, pos.z), 1, { size: 0.55, up: 0.2, spread: 1.6 }); mundo.dibujo("flama", V(pos.x, 0.12, pos.z), { de: 0.5, a: 0.4, vida: 0.14, giro: PI }); } if (al(key, w)) audio.efecto("mecha"); }
    else { const q = clamp((w - 480) / 950), e = q * q; if (al(`sube${i}`, w, 480)) { audio.efecto("cohete"); mundo.humo(V(at.x, 0.1, at.z), 9, { size: 1, up: 0.3, spread: 2.2 }); mundo.onda(at, { r: 2, color: "#ffd0a0" }); } pos.set(mix(at.x, p.x + (k - 1) * 0.5, e), Math.sin(e * PI * 0.62) * 7.2, mix(at.z, p.z + 0.7, e)); S(g, mix(0.95, 0.3, q), mix(1.25, 0.34, q), mix(0.95, 0.3, q)); g.root.rotation.set(-0.35 * q, q * 26, 0); anim = "fly"; if (q < 1 && ms > g.puff) { g.puff = ms + 26; mundo.humo(pos.clone().add(V(0, -0.15, 0)), 1, { size: 0.55, up: -0.4, spread: 0.25, vida: 0.75, cerca: 0.08 }); mundo.dibujo("flama", pos.clone().add(V(0, -0.2, 0)), { de: 0.42, a: 0.2, vida: 0.12, giro: PI }); } if (q >= 1) g.root.visible = false; clin(i, w, 1430, V(p.x + (k - 1) * 0.5, 6.7, p.z + 1), own); }
  } else if (modo === "papel") { // plano como papel: baja meciéndose
    if (al(key, w)) audio.efecto("papel"); const q = clamp(w / 1750), s = Math.sin(q * PI * 3.6), alto = w < 260 ? suave(w / 260) * 2.7 : 2.7 * (1 - suave((w - 260) / 1490)); pos.set(at.x + s * 0.95 * (1 - q * 0.35), 0.05 + alto, at.z + Math.cos(q * 9) * 0.22); S(g, 1.22, 1.16, 0.045); g.root.rotation.set(mix(-0.35, -1.42, suave((w - 1150) / 600)), Math.sin(q * 7) * 0.35, s * 0.5 * (1 - q)); anim = "cheer"; vel = 0.02; cara = w % 700 < 120 ? "blink" : "open"; if (al(`plaf${i}`, w, 1750)) { audio.efecto("plaf"); mundo.humo(V(pos.x, 0.05, pos.z), 4, { size: 0.5, spread: 1.4 }); }
  } else if (modo === "quemado") { // corre en círculos con la cola prendida
    if (al(key, w)) audio.efecto("quemado"); if (w < 1500) { const a = w / 185 + i, r = 0.35 + clamp(w / 400) * 0.75; pos.set(at.x + Math.cos(a) * r, Math.abs(Math.sin(w / 70)) * 0.14, at.z + Math.sin(a) * r * 0.85); g.giro = Math.atan2(-Math.sin(a), Math.cos(a) * 0.85); g.root.rotation.set(0.16, g.giro, 0, "YXZ"); anim = "run"; vel = 2.1; if (ms > g.puff) { g.puff = ms + 42; const h = V(-Math.sin(g.giro) * 0.32, 0.42, -Math.cos(g.giro) * 0.32).add(pos); mundo.dibujo("flama", h, { de: 0.5, a: 0.3, vida: 0.2, giro: (Math.random() - 0.5) * 0.7, v: V(0, 0.8, 0) }); mundo.humo(h, 1, { tipo: "hollin", size: 0.42, up: 1, spread: 0.3 }); } if (w < 1200) globo(`q${i}`, T("¡Quema, quema!", "Hot, hot, hot!"), pos.clone().setY(pos.y + 1.6)); }
    else { const q = clamp((w - 1500) / 170); pos.set(at.x + 0.7, 0.16, at.z + 0.3); g.root.rotation.set(1.5 * q, 0.4, 0, "YXZ"); anim = "stand"; if (al(`cae${i}`, w, 1640)) { audio.efecto("plaf"); mundo.humo(V(pos.x, 0.1, pos.z + 0.4), 6, { tipo: "hollin", size: 0.7, spread: 1.6 }); } if (ms > g.puff) { g.puff = ms + 130; mundo.humo(V(pos.x, 0.5, pos.z), 1, { tipo: "hollin", size: 0.4, up: 1.2, spread: 0.15 }); } }
  } else if (modo === "globo") { // se infla… y sale volando como globo sin amarrar
    if (w < 720) { if (al(key, w)) audio.efecto("infla"); const q = suave(w / 640), t2 = calm ? 0 : Math.sin(ms / 28) * 0.03 * q; S(g, 1 + q * 1.15 + t2, 1 + q * 0.55 - t2, 1 + q * 1.15 + t2); pos.y = q * 0.5; anim = "fly"; vel = 0.1; cara = "ouch"; }
    else { const q = clamp((w - 720) / 1250), a = q * 15 + i, r = 0.4 + q * 2.1, l = 1 - q; if (al(`suelta${i}`, w, 720)) { audio.efecto("globo"); } pos.set(at.x + Math.sin(a) * r, 0.6 + Math.sin(q * PI) * 2.5 + Math.sin(a * 1.7) * 0.4, at.z + Math.cos(a * 1.3) * r * 0.7); S(g, 0.55 + l * 1.4, 0.6 + l * 0.9, 0.55 + l * 1.4); g.root.rotation.set(a * 1.3, a, a * 0.8); anim = "fly"; if (ms > g.puff) { g.puff = ms + 55; mundo.humo(pos.clone(), 1, { tipo: "blanco", size: 0.32, spread: 0.5, vida: 0.35 }); } if (q > 0.97) g.root.visible = false; }
  } else if (modo === "hoyo") { // se queda en el aire, saca su letrero y se cae
    const h = mundo.hoyos[k % 3]; h.visible = true; h.position.set(at.x, 0, at.z); h.scale.setScalar(Math.max(0.01, brinco(w / 220))); if (w < 1130) { pos.y = 0.1 + Math.sin(ms / 90) * 0.02; anim = "stand"; cara = w < 420 ? "open" : w < 560 ? "blink" : "ouch"; if (w > 260 && k === 0) { adios.visible = true; adios.position.set(pos.x + 0.82, 0.62 + 0.4 * brinco((w - 260) / 240), pos.z + 0.2); adios.rotation.z = Math.sin(ms / 100) * 0.08; } if (al(key, w, 200)) audio.efecto("hoyo"); }
    else { const q = (w - 1130) / 480; pos.y = 0.1 - q * q * 3.4; S(g, 1 - q * 0.08, 1 + q * 0.3, 1 - q * 0.08); anim = "panic"; if (k === 0) { adios.position.y = 1.02 - q * q * 3; adios.visible = q < 0.9; } if (al(`cayo${i}`, w, 1130)) audio.efecto("resbala"); if (q > 1) g.root.visible = false; }
  } else if (modo === "boliche") { // eran tres: ¡chuza!
    const lado = [-1, 1, 0][k % 3], q = clamp(w / 1300), a = lado * 0.95; if (al("chuza", w)) { audio.efecto("chuza"); big(T("¡CHUZA!", "STRIKE!"), 1.5); } const d = 2.7 * (1 - (1 - q) ** 2), y = q < 0.55 ? Math.sin((q / 0.55) * PI) * 1.9 : Math.sin(((q - 0.55) / 0.45) * PI) * 0.55; pos.set(clamp(at.x + Math.sin(a) * d, -mundo.A, mundo.A), y, clamp(at.z - Math.cos(a) * d * 0.8, -mundo.B, mundo.B)); g.root.rotation.set(-q * 12.4, lado * 2, lado * q * 5); anim = "fly"; if (q >= 1) { g.root.rotation.set(-1.4, lado * 0.8, 0, "YXZ"); pos.y = 0.18; anim = "stand"; cara = "stars"; } if (al(`bote${i}`, w, 715)) { audio.efecto("cae"); mundo.humo(V(pos.x, 0.1, pos.z), 4, { size: 0.6, spread: 1.4 }); }
  } else if (modo === "mano") { // la mano de Imu baja y le da un capirotazo
    const m = mundo.mano, baja = suave(w / 460), sube = suave((w - 1150) / 420); m.visible = w < 1600; m.position.set(at.x - 0.62, 3.1 + (1 - baja) * 7 + sube * 7, at.z + 0.75); m.rotation.set(0.1, 0.5, 0.2); m.userData.dedo.rotation.x = w < 470 ? 0 : w < 830 ? 1.15 * suave((w - 470) / 330) : mix(1.15, -1.25, clamp((w - 830) / 60)); if (al(key, w)) audio.efecto("mano");
    if (w < 880) { cara = "ouch"; anim = "idle"; g.root.rotation.y = -0.5; if (w > 300) for (let j = 0; j < 1; j++) if (ms > g.puff) { g.puff = ms + 160; mundo.dibujo("sudor", V(pos.x + 0.4, 1.4, pos.z), { de: 0.2, a: 0.14, vida: 0.5, v: V(1, 1.6, 0), cae: 7 }); } }
    else { const q = clamp((w - 880) / 700), p = mundo.ventana; if (al(`toing${i}`, w, 880)) { audio.efecto("capirotazo"); shake = Math.max(shake, 1.1); mundo.dibujo("pega", V(at.x, 0.9, at.z), { de: 0.7, a: 2.6, vida: 0.3 }); mundo.onda(at, { r: 2.2, color: "#ffd45a" }); } pos.set(mix(at.x, p.x + 1.5, q), 0.6 + Math.sin(q * PI * 0.62) * 6.8, mix(at.z, p.z + 1, q)); S(g, mix(1, 0.24, q)); g.root.rotation.set(q * 24, q * 15, q * 9); anim = "fly"; if (q >= 1) g.root.visible = false; clin(i, w, 1580, V(p.x + 1.5, 6.9, p.z + 1.1), own); }
  } else if (modo === "pinball") { // rebota por todo el salón
    const A = mundo.A, B = mundo.B, pts = [[at.x, at.z], [at.x > 0 ? -A : A, at.z * 0.2 - 1], [at.x > 0 ? A : -A, -B * 0.5], [at.x * 0.3, B * 0.75], [at.x > 0 ? -A : A, B * 0.1], [at.x * 0.4, -B * 0.95]], n = pts.length - 1, f = clamp(w / 1650) * n, j = Math.min(n - 1, Math.floor(f)), q = f - j; for (let b = 1; b <= n; b++) if (al(`bump${i}${b}`, f, b, 1)) { const [x, z] = pts[b]; audio.efecto("bump", 0.7 + b * 0.06); mundo.dibujo("pega", V(x, 0.8, z), { de: 0.5, a: 1.6, vida: 0.24 }); mundo.onda({ x, z }, { r: 1.3, color: "#ffd45a", vida: 0.35 }); pop(b === n ? "TILT" : `+${b * 100}`, V(x, 1.5, z), "oro"); shake = Math.max(shake, 0.5); } if (al(key, w)) audio.efecto("lanzado");
    pos.set(mix(pts[j][0], pts[j + 1][0], q), 0.2 + Math.sin(q * PI) * 0.7, mix(pts[j][1], pts[j + 1][1], q)); const z = f >= n; g.root.rotation.set(z ? -1.45 : w / 60, z ? 0.4 : w / 90, 0, "YXZ"); anim = "fly"; if (z) { pos.y = 0.16; cara = "stars"; anim = "stand"; if (mareos < 18) for (let b = 0; b < 3; b++) estrella(mareos++, V(pos.x, -0.6, pos.z), ms / 260 + (b * TAU) / 3); }
  } else if (modo === "resorte") { // el piso lo avienta contra la pantalla y se resbala
    const h = mundo.resorte; h.visible = true; h.position.set(at.x, 0, at.z); const larga = w < 380 ? 0.04 : brinco((w - 380) / 130) * (1.7 + Math.sin(ms / 45) * 0.1 * clamp(1 - (w - 380) / 900)); h.userData.espiral.scale.set(1, larga, 1); h.userData.tapa.position.y = larga; if (al(key, w)) audio.efecto("tic");
    if (w < 380) { anim = "idle"; cara = w < 200 ? "open" : "ouch"; } else { const q = clamp((w - 380) / 430), dir = camera.getWorldDirection(rayoD), lejos = 6.4, C = V(0, 0, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(lejos).add(camera.position), alto = 2 * lejos * Math.tan((camera.fov * PI) / 360), arriba = V(0, 1, 0).applyQuaternion(camera.quaternion), t3 = alto * (innerWidth < innerHeight ? 0.3 : 0.4), cae = Math.max(0, w - 1250) / 1100, meta = C.clone().addScaledVector(arriba, -t3 * 0.55 - cae * cae * alto * 0.9 - Math.max(0, w - 1000) / 9000 * alto); void dir; if (al(`boing${i}`, w, 380)) { audio.efecto("resorte"); }
      pos.lerpVectors(V(at.x, larga, at.z), meta, q * q); const tam = mix(SIZE, t3 / 1.75, q * q); if (q < 1) { g.root.scale.setScalar(tam); g.root.rotation.set(w / 70, w / 120, 0); } else { g.root.quaternion.copy(camera.quaternion); g.pega = arriba; g.root.scale.set(tam * 1.18, tam * 1.05, tam * 0.12); if (al(`splat${i}`, w, 810)) { audio.efecto("splat"); shake = 1.2; if (own) navigator.vibrate?.([120, 40, 60]); } if (al(`rech${i}`, w, 1150)) audio.efecto("rechina"); } anim = q < 1 ? "fly" : "cheer"; vel = q < 1 ? 1 : 0.05; cara = q < 1 ? "ouch" : "stars"; }
  }
  g.anima(anim); caras(g, cara); mueveCuerpo(g, dt * vel); return true;
}

// ---------- La gente en cada cuadro ----------
/** Los de la ronda a quienes Imu vio afuera: cuándo le toca a cada quien y cómo se va (la mano y el resorte son uno: el segundo rebota). */
const TEVI = 520; function comoVio(v, i) { const k = v.vistos.indexOf(i), m = v.players[i].modo; return { k, sale: TEVI + k * Math.min(200, 900 / v.vistos.length), modo: m !== "pinball" && v.vistos.slice(0, k).some((j) => v.players[j].modo === m) ? "pinball" : m }; }
function gente(v, t, ms, dt, esMuestra) {
  mareos = 0; const yo = esMuestra ? -1 : me(), ciega = !esMuestra && R.ciego(v, yo), jugando = v.phase === "oscuro", e = t - v.at, asoman = new Map(), foco = v.phase === "apunta" ? (luz && soyImu() ? luz : v.luz) : null, vuelve = v.phase === "luz" ? v.vuelve : null;
  guys.forEach((g, i) => {
    const p = v.players[i], own = i === yo, pos = g.root.position; if (p.jefe) return; const cine = u !== null && u < E.muestra; if (!p.in || p.oculto || (cine && !esMuestra)) { g.root.visible = g.sombra.visible = false; g.lejos = true; return; }
    const sombra = (k = 1) => { g.sombra.visible = g.root.visible; g.sombra.position.set(pos.x, 0.012, pos.z); g.sombra.scale.setScalar(0.5 * k * (1 - clamp(pos.y / 3) * 0.5)); };
    // Se va con la luz o porque lo vieron afuera
    if (p.out === v.ronda && v.phase === "vio") { const c = comoVio(v, i); if (e < c.sale) { pinta(g, null); S(g, 1); pos.set(p.x, 0, p.z); g.root.visible = true; g.root.rotation.set(0, 0, 0); g.anima("idle"); caras(g, "ouch"); mueveCuerpo(g, dt); sombra(); if (al(`ay${i}`, e, 120)) mundo.dibujo("sudor", V(pos.x + 0.35, 1.5, pos.z), { de: 0.24, a: 0.2, vida: 0.6, v: V(0.6, 1.2, 0), cae: 5 }); return; } muere(g, i, c.modo, e - c.sale, dt, ms, p, c.k, own); return; }
    if (v.phase === "cae") { const h = v.golpes.find((q) => q.m.includes(i)); if (h) { const w = e - h.a; if (w >= 420) return void muere(g, i, p.modo, w - 420, dt, ms, h.m.length > 1 ? { x: p.x, z: p.z } : h, h.m.indexOf(i), own); if (ciega || w >= 0) { g.root.visible = g.sombra.visible = false; g.lejos = true; return; } } }
    const revive = vuelve?.i === i, alma = R.fantasma(p) && !(v.phase === "cae" && v.golpes.some((q) => q.m.includes(i))) || (revive && e < 1500);
    if (alma) { // fantasma: flota, y de noche persigue
      pinta(g, "fantasma"); g.root.visible = true; const at = festeja(v, i) ?? R.donde(v, p, t), h = hacia(p.f), camina = jugando && p.d >= 0 && !paused(); if (g.lejos) { pos.set(at.x, 0.6, at.z); g.lejos = false; } acercar(pos, at, dt, own ? 30 : 13, R.VEL_FANTASMA); const asusto = p.w && t - p.w.a < 420 && t >= p.w.a, bu = p.bu && t - p.bu < 520 && t >= p.bu ? (t - p.bu) / 520 : null; pos.y = 0.52 + Math.sin(ms / 340 + i * 1.7) * 0.09;
      let s = 0.94, giro = camina || asusto ? Math.atan2(h.x, h.z) : corre(g.giro, Math.sin(ms / 1300 + i) * 0.5, 1); if (bu !== null) { s = 0.94 + Math.sin(bu * PI) * 1.05; pos.y += Math.sin(bu * PI) * 0.35; } if (revive) { const q = clamp((e - 500) / 1000); giro = q * q * 28; pos.y += q * 0.7; if (al("luzalma", e, 500)) audio.efecto("sube"); if (ms > g.puff) { g.puff = ms + 60; mundo.dibujo("destello", pos.clone().add(V((Math.random() - 0.5) * 1.2, Math.random() * 1.6, 0.3)), { de: 0.1, a: 0.36, vida: 0.5 }); } }
      g.giro = corre(g.giro, giro, Math.min(1, dt * 11)); S(g, s); g.incl = mix(g.incl, camina ? 0.42 : 0, Math.min(1, dt * 9)); g.root.rotation.set(g.incl, revive ? giro : g.giro, Math.sin(ms / 400 + i) * 0.07, "YXZ"); g.anima(bu !== null ? "cheer" : camina ? "fly" : v.phase === "luz" && !revive ? "wave" : "idle"); g.cara(bu !== null ? "ouch" : jugando ? "cat" : "open"); mueveCuerpo(g, dt); if (camina || bu !== null) for (const [b, sg] of [["upperL", 1], ["upperR", -1]]) turn(g, b, X, -1.35 + Math.sin(ms / 130 + sg) * 0.16); return sombra(0.7);
    }
    if (revive && al("revivio", e, 1500)) { audio.efecto("revive"); mundo.dibujo("destello", pos.clone().setY(1), { de: 0.6, a: 4, vida: 0.5 }); mundo.onda(pos, { r: 2.6, color: "#ffe27a" }); brillos(pos.clone().setY(1), 34, CONFETI, { up: 5, spread: 3, size: 0.36 }); big(own ? T("¡Reviviste!", "You're back!") : T(`¡${arroba(i)} revive!`, `${arroba(i)} is back!`), 1.6); shake = 0.6; g.lejos = true; }
    pinta(g, null); g.root.visible = true; const at = R.donde(v, p, t);
    if (p.k && t < p.k.u && jugando) { // salió volando
      const w = volar(g, p.k, t, dt, R.VUELO), k = w.e; g.giro = Math.atan2(p.k.x0 - p.k.x1, p.k.z0 - p.k.z1); g.lejos = false; g.asoma = 0; S(g, 1);
      if (k < 1) { pos.y = Math.sin(PI * clamp(k)) * 1.15; g.root.rotation.set(0, g.giro, 0); g.root.rotateX(-k * 6.283); g.anima("panic"); mueveCuerpo(g, dt); g.visto.cayo = false; return sombra(); }
      if (!g.visto.cayo) { g.visto.cayo = true; mundo.humo(V(at.x, 0.1, at.z), 5, { size: 0.7, up: 0.7, spread: 1.4, vida: 0.45 }); audio.efecto("cae", own || yo < 0 ? 1 : 0.4); }
      g.root.rotation.set(0, corre(g.root.rotation.y, 0.3, Math.min(1, dt * 8)), 0); pos.y = 0; g.anima("sit"); g.cara("stars"); if (mareos < 18) for (let q = 0; q < 3; q++) estrella(mareos++, pos, ms / 260 + (q * TAU) / 3); mueveCuerpo(g, dt); return sombra();
    }
    g.vuelo = null; const dentro = p.en >= 0 ? mundo.puesto(p.en) : null, h = hacia(p.f), empuja = p.w && t >= p.w.a && t - p.w.a < 300 ? (t - p.w.a) / 300 : null; if (g.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 7) { pos.set(at.x, 0, at.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); } if (v.phase === "fin" && dentro) { at.z += 1.5 * suave(e / 420); at.x *= 1 - 0.1 * suave(e / 420); } acercar(pos, at, dt, own ? 30 : 15, dentro ? 9 : R.VEL);
    let anim = "idle", cara = "open", giro = Math.atan2(h.x, h.z), inclina = 0, y = 0;
    if (dentro && v.phase === "fin") { const q = clamp(e / 420); y = (dentro.orilla - 0.4) * (1 - q) + Math.sin(q * PI) * 1.1; anim = q < 1 ? "cheer" : "dance"; cara = "happy"; giro = 0; if (al("sale", e, 20)) { audio.efecto("sale"); mundo.salta(p.en, 1); } if (al("piso", e, 420)) { audio.efecto("cae"); mundo.humo(V(pos.x, 0.05, pos.z), 5, { size: 0.6, spread: 1.5 }); } }
    else if (dentro) { // asoma los ojos y se agacha
      const cerca = foco ? Math.hypot(foco.x - pos.x, foco.z - pos.z) : 9, ritmo = (ms / 1000 + i * 1.37) % 3.4; let quiere = v.phase === "luz" ? 1.35 : v.phase === "fin" ? 1.5 : foco ? (cerca < 1.75 ? 0 : 0.92) : v.phase === "cae" ? (e % 900 < 700 ? 0.8 : 0.1) : ritmo < 2.5 ? 1 : 0.12; if (empuja !== null) quiere = 1.25; g.asoma += (quiere - g.asoma) * Math.min(1, dt * (quiere < g.asoma ? 15 : 9)); y = dentro.orilla - 0.8 - (1 - g.asoma) * 0.66; const lejosE = clamp(Math.hypot(at.x - pos.x, at.z - pos.z) / 0.8); y += Math.sin(lejosE * PI) * 0.7 * (jugando ? 1 : 0); giro = own && jugando ? 0 : Math.sin(ms / 640 + i * 2) * 0.55; anim = v.phase === "luz" ? "cheer" : "stand"; cara = v.phase === "luz" ? "happy" : foco && cerca < 2.6 ? "ouch" : v.phase === "cae" ? "ouch" : "open"; asoman.set(p.en, Math.max(asoman.get(p.en) ?? 0, clamp(g.asoma)));
      if (v.phase === "luz" && al(`uf${i}`, e, 250 + (i * 137) % 500)) { audio.efecto("uf", own ? 1 : 0.5); pop(own ? T("¡Te salvaste!", "You made it!") : T("¡Uf!", "Phew!"), pos.clone().setY(2), own ? "yo" : "chico"); }
    } else { const camina = jugando && p.d >= 0 && t > p.t - 80 && !paused() && !R.atado(p, t); g.asoma = 0; if (v.phase === "fin") { anim = "dance"; cara = "happy"; giro = 0; } else if (camina) { anim = "run"; inclina = 0.12; const tarde = v.until - t < 2600; cara = tarde ? "ouch" : "open"; if (ms > g.puff) { g.puff = ms + 190; mundo.humo(V(pos.x - h.x * 0.25, 0.05, pos.z - h.z * 0.25), 1, { size: 0.28, up: 0.4, spread: 0.3, vida: 0.32, cerca: 0.06, alpha: 0.8 }); } if (tarde && !calm && ms > (g.visto.sudor ?? 0)) { g.visto.sudor = ms + 260; mundo.dibujo("sudor", V(pos.x, 1.45, pos.z), { de: 0.16, a: 0.13, vida: 0.5, v: V(-h.x * 1.5, 1.8, -h.z * 1.5), cae: 7 }); } } else if (jugando && t > v.at + 600) { anim = "stand"; cara = "open"; } }
    if (revive) { anim = "cheer"; cara = "happy"; giro = 0; } pos.y = dentro ? y : pos.y > 0.01 ? Math.max(0, pos.y - dt * 6) : 0; g.giro = corre(g.giro, giro, Math.min(1, dt * (empuja !== null ? 40 : 16))); g.incl = mix(g.incl, inclina, Math.min(1, dt * 24)); g.root.rotation.set(g.incl, g.giro, 0, "YXZ"); S(g, 1); g.anima(anim); if (ms > (g.visto.cara ?? 0)) g.cara(cara); mueveCuerpo(g, anim === "run" ? dt * 1.15 : dt);
    if (view) turn(g, "head", X, -clamp(view.tilt * 0.62, 0, 0.62) * clamp(0.35 + Math.cos(g.giro) * 0.65)); // voltea a la cámara: que siempre se le vea la cara
    if (empuja !== null) { const k = empuja < 0.35 ? empuja / 0.35 : 1 - (empuja - 0.35) / 0.65; turn(g, "spine", X, 0.28 * k); turn(g, "upperL", X, -1.55 * k); turn(g, "upperR", X, -1.55 * k); } if (dentro && v.phase !== "fin") g.sombra.visible = false; else sombra();
  });
  for (const h of v.sitios) { const q = mundo.puesto(h.id); if (q) q.asoma += (clamp(asoman.get(h.id) ?? 0) - q.asoma) * Math.min(1, dt * 12); } for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}

// ---------- Imu ----------
/** Cuenta sentado y con los ojos cerrados; luego se para, apunta y levanta los brazos. */
function soberano(v, t, ms, dt, esMuestra) {
  const g = guys[jefe()]; if (!g) return; const e = v ? t - v.at : 0, f = v?.phase, cab = () => g.root.position.clone().setY(g.root.position.y + 3.05), pie = mundo.pie, silla = mundo.asiento; let anim = "sit", cara = "blink", sienta = true, giro = 0, brazos = 0, dedo = 0; g.root.visible = true; g.sombra.visible = false;
  if (u !== null && u < E.muestra) { const m = u - E.imu; if (m < 0) cara = "blink"; else { cara = m < 1900 ? "blink" : m < 2100 ? "wink" : "open"; if (m > 700 && m < 1850) globo("i", T("¿Quién osa entrar aquí?", "Who dares enter here?"), cab(), "grande"); if (m > 2150) globo("i", T("Los voy a borrar a todos.", "I'll erase every one of you."), cab(), "grande"); } }
  else if (f === "oscuro") { cara = "blink"; if (R.ciego(v, esMuestra ? -9 : me()) && !esMuestra) { const s = Math.ceil((v.until - t) / 1000); if (e < 1500) globo("i", T("Sin ver…", "No peeking…"), cab(), "grande"); else if (s <= 3 && s > 0) globo("i", T("Ahí les voy…", "Ready or not…"), cab(), "grande"); } }
  else if (f === "vio") { sienta = false; cara = "open"; anim = e < 1500 ? "stand" : "cheer"; dedo = 1; } else if (f === "apunta") { sienta = false; anim = "stand"; cara = "open"; const l = luz && soyImu() ? luz : v.luz; giro = Math.atan2(l.x - pie.x, l.z - pie.z) * 0.75; dedo = 1; }
  else if (f === "cae") { sienta = false; const a = v.golpes[0].a, ya = v.golpes.filter((h) => e >= h.a), ultimo = ya.at(-1); anim = "stand"; brazos = e < a ? suave((e - 200) / 500) : 1 - suave((e - a - 500) / 500); cara = ultimo && e - ultimo.a > 350 ? (ultimo.m.length ? "happy" : "ouch") : "open"; if (ultimo && e - ultimo.a > 700) anim = ultimo.m.length ? "cheer" : "stand"; }
  else if (f === "luz") { sienta = false; const n = v.golpes.reduce((q, h) => q + h.m.length, 0) + v.vistos.length; anim = n ? "dance" : "panic"; cara = n ? "happy" : "ouch"; } else if (f === "fin") { sienta = false; anim = v.gana === v.jefe ? "dance" : "panic"; cara = v.gana === v.jefe ? "happy" : "cry"; }
  const at = sienta ? silla : pie, p = g.root.position; if (g.lejos) { p.copy(at); g.lejos = false; } p.lerp(at, Math.min(1, dt * 9)); g.giro = corre(g.giro, giro, Math.min(1, dt * 7)); g.root.rotation.set(0, g.giro, 0); g.root.scale.setScalar(GRANDE); g.anima(anim); g.cara(cara); g.update(dt); if (brazos) for (const [b, s] of [["upperL", 1], ["upperR", -1]]) { turn(g, b, Z, s * 0.95 * brazos); turn(g, b, X, -1.25 * brazos); }
  if (brazos > 0.6 && !calm && ms > g.puff) { g.puff = ms + 90; const c = g.root.position; mundo.dibujo("negro", V(c.x + (Math.random() - 0.5) * 2.6, c.y + 1.2 + Math.random() * 1.9, c.z + 0.7), { de: 0.7, a: 1.1, ancho: 0.31, vida: 0.14, giro: (Math.random() - 0.5) * 2, orden: 16 }); for (let k = 0; k < 2; k++) mundo.dibujo("brasa", V(c.x + (Math.random() - 0.5) * 2.4, c.y + 0.2, c.z + 0.6), { de: 0.12, a: 0.28, vida: 0.9, v: V(0, 3.2, 0), orden: 16 }); } if (dedo) { turn(g, "upperR", X, -1.35); }
}

// ---------- El ataque ----------
const tiempos = (v) => { const a = v.golpes[0].a; return { mapa: a > 3000 ? 1250 : a > 2000 ? 850 : 0, cielo: a - 470, a }; };
let impacto = 0; function fogonazo() { const f = $("fogonazo"); f.classList.remove("ya"); void f.offsetWidth; f.classList.add("ya"); if (!calm) { impacto = performance.now() + 95; $("c").classList.add("impacto"); } }
/** Las marcas, el mapa con tinta, el cielo que se abre y cada luz que cae. */
function ataque(v, t, ms, esMuestra) {
  if (impacto && ms > impacto) { impacto = 0; $("c").classList.remove("impacto"); } const e = t - v.at, f = v.phase; mundo.sitios(v.sitios, v.ronda); const l = f === "apunta" ? (luz && soyImu() && !esMuestra ? luz : v.luz) : null; if (l) { foco.x += (l.x - foco.x) * 0.3; foco.z += (l.z - foco.z) * 0.3; foco.k += (1 - foco.k) * 0.15; } else foco.k *= 0.8; mundo.foco(foco.x, foco.z, foco.k < 0.02 ? 0 : foco.k * (paused() ? 0.4 : 1));
  if (f === "apunta" && !esMuestra && !soyImu()) { const n = v.tiros.join(); if (n !== marcasVistas) { if (n.length > marcasVistas.length && vivo) audio.efecto("marca"); marcasVistas = n; } } else if (f !== "apunta") marcasVistas = "";
  if (f !== "cae") { mundo.marcas(f === "apunta" ? (esMuestra ? v.tiros : tiros(v)) : []); mundo.quemados(v.quemados); mundo.abre(false, 0); mapaTinta(null); if (f !== "vio") for (let k = 0; k < 3; k++) mundo.rayo(k, 0, 0, 1, 9999); return; }
  const c = tiempos(v); mapaTinta(e < c.mapa + 160 && !ended ? v : null, clamp(e / Math.max(1, c.mapa))); if (c.mapa && al("mapa", e)) audio.efecto("mapa"); const enCielo = e >= c.mapa && e < c.cielo; mundo.abre(enCielo, suave((e - c.mapa) / (c.a - c.mapa))); if (al("cielo", e, c.mapa)) { audio.efecto("cielo", Math.min(1.6, (c.a - c.mapa) / 1500)); corte("#e8f0fd"); } if (al("baja", e, c.cielo)) corte("#fff1e0"); mundo.marcas(v.golpes.filter((h) => e < h.a).map((h) => h.id));
  v.golpes.forEach((h, k) => {
    const w = e - h.a; mundo.rayo(k, h.x, h.z, h.r, enCielo ? 9999 : w); if (al(`aviso${k}`, w, -480)) audio.efecto("aviso"); if (!al(`rayo${k}`, w)) return; mundo.borra(h.id); mundo.alumbra(h.x, h.z); fogonazo(); shake = calm ? 0 : 1.75; audio.efecto("rayo"); navigator.vibrate?.(h.m.includes(me()) ? [200, 50, 300] : 140);
    const o = V(h.x, 0.7, h.z); mundo.pedazos(o, h.r > 0.8 ? 26 : 18, 1.3, "#ffe6b8"); mundo.pedazos(o, 9, 1.6, "#ffffff", "brasa"); mundo.onda(o, { r: 6.4, color: "#ffe6c0", vida: 0.75 }); mundo.onda(o, { r: 4.2, color: "#ffb48f", vida: 0.6, k: -0.12 }); mundo.humo(o.clone().setY(0.2), 9, { tipo: "blanco", size: 1.3, up: 0.6, spread: 3.4, vida: 0.8, orden: 11 }); for (let j = 0; j < 7; j++) mundo.dibujo("negro", V(h.x + (Math.random() - 0.5) * 4.4, 0.6 + Math.random() * 2.6, h.z + 0.4 + Math.random() * 0.5), { de: 1.8, a: 2.5, ancho: 0.31, vida: 0.2 + Math.random() * 0.12, giro: (Math.random() - 0.5) * 1.9, espera: j * 0.085, orden: 16, piso: false }); brillos(o, 60, ["#ffffff", "#ffd45a", "#ffa67a"], { up: 7, spread: 5, size: 0.42, life: 1.4 });
  });
  v.golpes.forEach((h, k) => { const w = e - h.a; if (!h.m.length) { if (al(`nadie${k}`, w, 520)) { pop(T("¡No había nadie!", "No one there!"), V(h.x, 1.7, h.z), "nadie"); audio.efecto("nadie"); } if (al(`cara${k}`, w, 640)) mundo.dibujo("caracol", V(h.x, 0.42, h.z), { de: 0.7, a: 0.82, ancho: 1.33, vida: 1.7, giro: 0, v: V(0.22, 0, 0) }); } else if (al(`borro${k}`, w, 380)) { const mia = h.m.includes(me()) && !esMuestra; if (mia) big(T("¡Imu te borró!", "Imu erased you!"), 1.7, "mal"); else if (h.m.length < 3) pop(T("¡Borrado!", "Erased!"), V(h.x, 2.1, h.z), "oro"); } });
  mundo.quemados(v.quemados.concat(v.golpes.filter((h) => e >= h.a + 120)));
}
const foco = { x: 0, z: 0, k: 0 }; let marcasVistas = "", mapaK = "";
/** El pergamino: Imu tacha con tinta el lugar que va a borrar (como en la serie, cuando borró Lulusia del mapa). */
const TINTA = {}; function mapaTinta(v, k = 0) {
  const c = $("mapa"); if (!v) { if (!c.hidden) c.hidden = true; mapaK = ""; return; } if (c.hidden) { c.hidden = false; c.classList.remove("ya"); void c.offsetWidth; c.classList.add("ya"); } const W = c.width, H = c.height, x = c.getContext("2d"), id = `${v.ronda}`;
  if (mapaK !== id) { mapaK = id; const f = (TINTA.f ??= document.createElement("canvas")); f.width = W; f.height = H; const y = f.getContext("2d"); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; y.lineJoin = y.lineCap = "round"; const P = [[26, 30], [W * 0.3, 18], [W * 0.62, 34], [W - 24, 20], [W - 34, H * 0.4], [W - 18, H - 26], [W * 0.6, H - 14], [W * 0.28, H - 32], [20, H - 18], [32, H * 0.52]]; y.beginPath(); P.forEach(([a, b], i) => (i ? y.lineTo(a, b) : y.moveTo(a, b))); y.closePath(); const g = y.createRadialGradient(W / 2, H / 2, W * 0.1, W / 2, H / 2, W * 0.75); g.addColorStop(0, "#f8e9c4"); g.addColorStop(1, "#d2aa6c"); y.fillStyle = g; y.fill(); y.lineWidth = 9; y.strokeStyle = "#5c3a22"; y.stroke(); y.save(); y.clip(); y.strokeStyle = "#a87a4633"; y.lineWidth = 3; for (let i = 0; i < 26; i++) { y.beginPath(); y.moveTo(r() * W, r() * H); y.lineTo(r() * W, r() * H); y.stroke(); } y.restore();
    y.strokeStyle = "#7a5230"; y.lineWidth = 6; y.strokeRect(62, 82, W - 124, H - 144); y.lineWidth = 2; y.strokeRect(74, 94, W - 148, H - 168); y.fillStyle = "#7a5230"; y.font = '400 34px "Lilita One", sans-serif'; y.textAlign = "center"; y.fillText("Mary Geoise", W / 2, 66); }
  const px = (h) => [W / 2 + (h.x / (v.a + 0.5)) * (W / 2 - 92), H / 2 + 6 + (h.z / (v.b + 0.5)) * (H / 2 - 100)]; x.clearRect(0, 0, W, H); x.drawImage(TINTA.f, 0, 0); x.lineJoin = x.lineCap = "round";
  for (const h of v.sitios) { const [a, b] = px(h), r = h.cabe > 1 ? 34 : 22; x.beginPath(); if (h.cabe > 1) x.ellipse(a, b, r * 1.35, r * 0.85, 0, 0, 7); else x.arc(a, b, r, 0, 7); x.fillStyle = h.cabe > 1 ? "#c99b5a" : "#e2bd80"; x.fill(); x.lineWidth = 5; x.strokeStyle = "#6b4526"; x.stroke(); }
  v.golpes.forEach((h, i) => { const n = v.golpes.length, q = clamp((k - 0.18 - (i / n) * 0.62) / (0.62 / n)), [a, b] = px(h), r = h.cabe > 1 || h.r > 0.8 ? 66 : 52; if (!q) return; if (al(`tacha${i}`, q, 0.01, 1)) audio.efecto("tacha"); x.strokeStyle = "#0b121d"; for (const [d, de] of [[1, 0], [-1, 0.5]]) { const w = clamp((q - de) * 2); if (!w) continue; for (let j = 0; j < 14; j++) { const m = (j / 13) * w; x.lineWidth = 25 - Math.abs(m - 0.4) * 17; x.beginPath(); const z = Math.max(0, ((j - 1) / 13) * w); x.moveTo(a + d * (z * 2 - 1) * r, b + (z * 2 - 1) * r + Math.sin(z * 5) * 4); x.lineTo(a + d * (m * 2 - 1) * r, b + (m * 2 - 1) * r + Math.sin(m * 5) * 4); x.stroke(); } if (w < 1) { x.save(); x.translate(a + d * (w * 2 - 1) * r, b + (w * 2 - 1) * r); x.rotate(0.6); x.fillStyle = "#0b121d"; x.beginPath(); x.moveTo(0, 10); x.quadraticCurveTo(24, -14, 12, -54); x.lineTo(-12, -54); x.quadraticCurveTo(-24, -14, 0, 10); x.fill(); x.fillStyle = "#8a442f"; x.fillRect(-11, -190, 22, 138); x.fillStyle = "#e8b83c"; x.fillRect(-13, -66, 26, 16); x.restore(); } } if (q > 0.9) for (let j = 0; j < 6; j++) { x.beginPath(); x.arc(a + Math.cos(j * 2.3 + i) * r * (1 + (j % 3) * 0.16), b + Math.sin(j * 1.9 + i) * r * (1 + (j % 2) * 0.2), 4 + (j % 3) * 2, 0, 7); x.fillStyle = "#0b121d"; x.fill(); } });
}
/** La luz del salón según lo que pasa. */
function ambienta(v, t, esMuestra) {
  const a = mundo.asiento; if (!v || ended) return mundo.ambiente(0); const ciega = !esMuestra && R.ciego(v, me()); if (u !== null && u < E.muestra) return u < E.imu ? mundo.ambiente(0.25) : mundo.ambiente(0.62, [0, a.y + 2.4, a.z + 2.4, 9, "#ffc79a", 9]);
  if (v.phase === "oscuro") return ciega ? mundo.ambiente(1, [0, a.y + 2.2, a.z + 2.2, 7, "#83aff6", 7]) : mundo.ambiente(0.86); if (v.phase === "apunta") { mundo.ambiente(0.9, [foco.x, 2.6, foco.z, 13, "#ffdf9a", 5]); return; }
  if (v.phase === "cae") { const e = t - v.at, c = tiempos(v), h = v.golpes.findLast((q) => e >= q.a - 200); return h ? mundo.ambiente(e < h.a ? 0.95 : 0.9 * (1 - suave((e - h.a - 480) / 600)), [h.x, 2.4, h.z + 0.6, e < h.a ? 7 : 34 * clamp(1 - (e - h.a) / 1000), "#ffd67a", 11]) : mundo.ambiente(0.8, [0, a.y + 5, mundo.pie.z + 2, e > c.mapa ? 16 : 4, "#ffc79a", 14]); } mundo.ambiente(0);
}

// ---------- Cámara ----------
const corte = (c = "#ffffff") => { const e = $("corte"); e.style.background = c; e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
let view = null, last = performance.now(); const at = V(), cam = V(), ancho = () => suave((innerWidth / innerHeight - 0.62) / 0.95);
const toda = () => { const { A, B } = mundo, bajo = innerHeight < 480 && innerWidth > innerHeight; return { x: 0, y: 0.6, z: bajo ? -1.4 : -2.9, w: 2 * A + 0.8, h: bajo ? 1.55 * B + 4.2 : 1.6 * B + 5.6, tilt: 0.92, dist: 30, e: 5 }; };
function toma(v, t) {
  const { A, B } = mundo, k = ancho(), T0 = toda(); if (ended) { const a = mundo.asiento, n = guys.length; return { x: 0, y: a.y + (n > 5 ? 0.35 : 0.65), z: a.z + 1.2, w: n > 5 ? 6.4 : 5.6, h: n > 5 ? 5.8 : 5.1, tilt: 0.14, dist: 15, e: 9 }; }
  if (!v) return T0; const yo = me(), e = t - v.at, p = v.players[yo];
  if (v.phase === "oscuro") { if (R.ciego(v, yo)) { const a = mundo.asiento, q = calm ? 0 : e / 9000; return { x: 0, y: a.y + 1.35, z: a.z, w: 4.9 - q * 0.7, h: 5.3 - q * 0.8, tilt: 0.05, dist: 13, e: 6 }; } if (p && innerHeight < 480 && innerWidth > innerHeight) { const o = guys[yo].root.position; return { ...T0, z: clamp(o.z * 0.7, -2.6, 1.4), h: 9.4 }; } return T0; }
  if (v.phase === "vio") { let x = 0, z = 0; for (const i of v.vistos) { x += v.players[i].x / v.vistos.length; z += v.players[i].z / v.vistos.length; } return { x: x * 0.35, y: 1.2, z: z * 0.35 - 1.6, w: mix(2 * A - 0.8, 12, k), h: 1.3 * B + 4.2, tilt: 0.72, dist: 27, e: 3.5 }; }
  if (v.phase === "cae") { const c = tiempos(v), h = v.golpes.findLast((q) => e >= q.a - 480) ?? v.golpes[0], w = e - h.a; if (e < c.mapa) return { ...T0, h: T0.h * 0.94 }; if (h === v.golpes.at(-1) && w > 2350) return { ...T0, tilt: 0.8, h: T0.h * 0.9, e: 2.6 }; return { x: h.x * 0.86, y: 1.75, z: h.z - 0.4, w: mix(5.9, 9.5, k), h: 7.4, tilt: 0.46, dist: 19, e: 11 }; }
  if (v.phase === "luz") return { ...T0, h: T0.h * 0.97, e: 3 }; if (v.phase === "fin") { const g = guys[v.gana]?.root.position; if (!g) return T0; const imu = v.gana === v.jefe; return { x: g.x * 0.9, y: g.y + (imu ? 1.5 : 0.95), z: g.z, w: imu ? 5 : 4.6, h: imu ? 5.4 : 4.4, tilt: imu ? 0.12 : 0.42, dist: 15, e: 3.4 }; } return T0;
}
/** El cielo que se abre, visto desde abajo con Imu enfrente. */
const alCielo = (q) => ({ x: 0, y: 9.3 + q * 0.7, z: -(mundo.B + 6.4), w: 9, h: 17 - q * 1.4, tilt: -0.7, yaw: 0, dist: 13.5 });
/** Las tomas de la entrada y del ataque (null = la de la partida). */
function plano(v, t) {
  const k = ancho(); if (!ended && v?.phase === "cae" && u === null) { const e = t - v.at, c = tiempos(v); if (e >= c.mapa && e < c.cielo) return { ...alCielo(calm ? 0.5 : (e - c.mapa) / (c.cielo - c.mapa)), top: 0, bottom: 0, left: 0, right: 0 }; }
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, a = mundo.asiento;
  if (u < E.imu) { const q = calm ? 0.7 : paso(u, 0, E.imu); return { x: 0.9 - q * 0.9, y: 4.6 - q * 0.6, z: -mundo.B + 1 - q * 2.2, w: mix(9.5, 17, k) - q * 1.6, h: 13 - q * 2.6, tilt: 0.13 + q * 0.03, yaw: calm ? 0 : 0.28 - q * 0.28, dist: 24, ...libre }; }
  if (u < E.muestra) { const m = u - E.imu, q = calm ? 0.6 : paso(m, 0, 1900), cerca = calm ? 0 : paso(m, 1900, 2300); return { x: 0, y: a.y + 1.35 + cerca * 0.35, z: a.z, w: mix(5.6 - q * 0.6, 3.5, cerca), h: mix(6.2 - q * 0.7, 3.9, cerca), tilt: -0.05, yaw: calm ? 0 : -0.26 + q * 0.26, dist: 12, ...libre }; }
  const s = muestra.s, m = u - E.muestra; if (s?.phase === "cae") { const e = m - s.at, c = s.golpes[0].a; if (e < c - 380) return { ...alCielo(e / (c - 380)), ...libre }; return { x: -0.9, y: 1.9, z: -0.4, w: mix(6.6, 10, k), h: 8, tilt: 0.42, yaw: 0, dist: 19 }; } const q = calm ? 1 : suave((m - 300) / 1700); return { x: mix(0.9, 0, q), y: 0.8, z: mix(1.2, 0, q), w: mix(mix(6.4, 7.4, q), 12, k), h: mix(7, 7.8, k), tilt: 0.72, yaw: 0, dist: 24 };
}
const sat = () => $("top").getBoundingClientRect().top - 10, raiz = document.documentElement.style; let topes = -1; const pone = (a) => { if (a === topes) return; topes = a; raiz.setProperty("--bajo", `${a}px`); };
function frameCamera(dt, v, t) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (e) => !e.hidden && e.getBoundingClientRect(), pnl = shown($("panel")), marcaR = shown($("marca")), esp = shown($("espera")), dice = shown($("say")); if (esp && dice) { const y = `${Math.round(dice.bottom + 8)}px`; if ($("espera").style.top !== y) $("espera").style.top = y; } if (marcaR && !wide && dice) { const y = dice.bottom > 72 + sat() ? `${Math.round(dice.bottom + 4)}px` : ""; if ($("marca").style.top !== y) $("marca").style.top = y; } else if (wide) $("marca").style.top = ""; if (marcaR) pone(Math.round(wide ? (dice || marcaR).bottom : marcaR.bottom) + 8); else pone(Math.round((esp || dice || { bottom: 70 }).bottom) + 8);
  const botones = !$("lanza").hidden ? 92 : !$("pad").hidden && !wide ? Math.min(132, H * 0.15) : 18, free = { top: ended ? 20 : esp ? (wide ? 8 : esp.bottom + 6) : wide ? (dice && H > 480 ? dice.bottom + 2 : 8) : marcaR ? marcaR.bottom + 2 : 90, bottom: pnl && !wide ? H - pnl.top + 26 : ended ? 40 : wide ? ($("lanza").hidden ? 10 : H < 480 ? 58 : 84) : botones, left: 4, right: wide && pnl ? W - pnl.left + 14 : 4 };
  const goal = { yaw: 0, ...free, ...toma(v, t) }, p = plano(v, t), e = goal.e; delete goal.e; if (p) view = { ...goal, ...p }; else if (!view) view = { ...goal }; else { const q = 1 - Math.exp(-(calm ? Math.max(20, e) : e) * dt); for (const key in goal) view[key] = view[key] == null ? goal[key] : view[key] + (goal[key] - view[key]) * q; }
  shake = Math.max(0, shake - dt * 2.6); const q = calm ? 0 : Math.min(2.2, shake * shake) * 0.15, ms = performance.now(); at.set(view.x + Math.sin(ms / 13) * q, view.y + Math.sin(ms / 17) * q, view.z); stage.encuadre({ at, width: view.w, height: view.h, dist: view.dist }, view);
  camera.position.set(at.x + Math.sin(view.yaw) * Math.cos(view.tilt) * view.dist, at.y + Math.sin(view.tilt) * view.dist, at.z + Math.cos(view.yaw) * Math.cos(view.tilt) * view.dist); if (view.tilt < -0.3) camera.position.y = Math.max(0.6, camera.position.y); camera.lookAt(at); camera.updateMatrixWorld(); etiquetas(v, t, W, H); pintaGlobos();
}
/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "mute", "reloj"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width);
function etiquetas(v, t, W, H) {
  const puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = (u !== null && u < E.muestra) || (v?.phase === "cae" && (() => { const e = t - v.at, c = tiempos(v); return e < c.cielo; })()), techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i]; g.classList.toggle("alma", w.tipo === "fantasma"); g.hidden = cine || !w.root.visible || (u !== null && u < E.muestra + MFIN && !muestra.quien?.includes(i)); if (g.hidden) return; const o = w.root.position, alto = w.imu ? 3.05 : 1.62 * clamp(w.root.scale.y / SIZE, 0.45, 2.4); if (ended && w.podio) { const [x, y] = project(cam.set(o.x, o.y + (w.rey ? 0.1 : 0), o.z + 0.5)), q = enPodio(g, x, y), top = W < H && !w.rey ? $("panel").getBoundingClientRect().top - g.offsetHeight - 2 : H; if (q && q[1] > top) g.hidden = true; else if (q) lista.push({ g, x: q[0], y: q[1], w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: w.rey ? 0 : 1 }); return; }
    const [x, y] = project(w.pega && w.root.scale.y > 0.8 ? cam.copy(o).addScaledVector(w.pega, 1.9 * w.root.scale.y) : cam.set(o.x, Math.max(0, o.y) + alto, o.z)), a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 60) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: y - h, w: a, h, orden: i === me() ? 0 : 1 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = q.podio ? o.y + o.h + 4 : o.y - q.h - 4; } if (!q.podio) { const tope = techo(q.x, q.w); if (q.y < tope) { q.y = tope; for (let n = 0; n < 8; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
/** Quién sigue y quién ya es fantasma. A nadie le dice dónde están. */
function marcador(v, t) {
  const on = Boolean(v) && !ended && u === null && !ensayo && v.phase !== "cae"; $("marca").hidden = !on; if (!on) return; const e = t - v.at, aun = (i) => v.phase === "cae" && v.golpes.some((h) => h.m.includes(i) && e < h.a + 350);
  let borro = v.players[v.jefe].borro; v.players.forEach((p, i) => { if (p.jefe) return; const fuera = p.out !== null && !aun(i); if (aun(i)) borro--; fichas[i].classList.toggle("fuera", fuera); fichas[i].classList.toggle("volvio", p.rev > 0); }); pon(fichas[v.jefe].lastChild, borro ? T(`Borró a ${borro}`, `Erased ${borro}`) : "Imu");
}
/** A ciegas: la pantalla negra con la cuenta y unos ojitos que no dicen nada (salen donde sea). */
let ojos = 0; function aCiegas(v, t, ms) {
  const c = $("ciego"), on = Boolean(v) && !ended && u === null && v.phase === "oscuro" && R.ciego(v, me()) && !paused(); if (c.hidden === on) { c.hidden = !on; if (!on) c.replaceChildren(); } if (!on) return; if (ms > ojos && c.children.length < 7) { ojos = ms + 380 + Math.random() * 520; const o = el("i", { className: "ojitos" }); const arriba = Math.random() < 0.45, lado = Math.random() * 30; o.style.left = `${arriba ? 8 + Math.random() * 78 : Math.random() < 0.5 ? 4 + lado : 60 + lado}%`; o.style.top = `${arriba ? 25 + Math.random() * 9 : 70 + Math.random() * 22}%`; c.append(o); setTimeout(() => o.remove(), 1500); }
}
function script(v, t, ms) {
  marcador(v, t); aCiegas(v, t, ms); const r = $("reloj"), corre2 = v && !ended && u === null && !ensayo && !paused() && (v.phase === "oscuro" || v.phase === "apunta"), falta = corre2 ? Math.max(0, Math.ceil((v.until - t) / 1000)) : 0; r.hidden = !corre2; r.classList.toggle("ciega", Boolean(corre2 && v.phase === "oscuro" && R.ciego(v, me())));
  if (corre2) { pon(r, String(falta)); r.classList.toggle("ya", falta <= 3); if (falta <= 3 && falta > 0 && al(`tic${falta}`, 1)) audio.efecto("tic", falta === 1 ? 1.3 : 1); }
  const b = $("lanza"), va = apunto(), n = va ? tiros(va).length : 0; b.hidden = !va; if (va) { const listo2 = n === va.tope; b.classList.toggle("no", !listo2); pon(b.firstElementChild, listo2 ? T("¡Lanzar la luz!", "Fire the light!") : T(`Marca ${va.tope - n} más`, `Mark ${va.tope - n} more`)); pon(b.lastElementChild, `${n}/${va.tope}`); }
  if (!v) return; if (ensayo) return; if (u !== null) return say(""); if (ended) return; const yo = me(), p = v.players[yo], imu = p?.jefe, quedan = R.vivos(v).length, L = (k) => T(k === 1 ? "Cae 1 luz" : `Caen ${k} luces`, k === 1 ? "1 light falls" : `${k} lights fall`);
  if (paused()) return; if (v.phase === "oscuro") {
    if (t < v.wait) { const k = Math.ceil((v.wait - t) / 860); if (k > 0 && k < 4 && al(`w${k}`, 1)) big(String(k), 0.6); }
    if (R.ciego(v, yo)) return say(imu ? T("Se están escondiendo…", "They're hiding…") : T("Todos se esconden", "Everyone's hiding"), imu ? T("Tú no ves nada", "You can't see a thing") : T(`Imu es ${arroba(v.jefe)}`, `Imu is ${arroba(v.jefe)}`));
    if (R.fantasma(p)) { const puede = !p.rev && v.players.filter((q) => q.rev).length < R.reviven(v.players.length) && !v.final; return say(v.final ? T("La final", "The final") : p.bu ? T("¡Ya asustaste a alguien!", "You scared someone!") : T("Asusta a alguien: ¡Bu!", "Scare someone: Boo!"), v.final ? T(`¿Se salva ${arroba(R.vivos(v)[0])}?`, `Will ${arroba(R.vivos(v)[0])} make it?`) : puede ? T("Si luego lo borran, revives", "If they get erased, you revive") : T("Déjalo sin escondite", "Leave them with no hideout")); }
    if (p.en >= 0) return say(T("¡Escondido!", "Hidden!"), v.final ? T("Aguanta esta y ganas", "Survive this one and you win") : T("Quédate, cámbiate o empuja", "Stay, switch or shove")); return say(v.final ? T("¡Escóndete! Es la final", "Hide! It's the final") : T("¡Escóndete!", "Hide!"), v.ronda === 1 ? T("Chicos: cabe 1 · Grandes: caben 3", "Small: fits 1 · Big: fits 3") : L(v.tope));
  }
  if (v.phase === "vio") { const w = v.vistos.map(arroba); return say(w.length === 1 ? T(`${w[0]} no se escondió`, `${w[0]} didn't hide`) : T(`${w.length} no se escondieron`, `${w.length} didn't hide`), ""); }
  if (v.phase === "apunta") return imu ? say(v.tope > 1 ? T(`Marca ${v.tope} escondites`, `Mark ${v.tope} hideouts`) : T("Marca un escondite", "Mark a hideout"), T("¿Dónde estarán?", "Where could they be?")) : say(T("Imu está escogiendo…", "Imu is choosing…"), p && R.vivo(p) ? T("Ni respires", "Don't even breathe") : L(v.tope));
  if (v.phase === "cae") return say(""); if (v.phase === "luz") { const n2 = v.golpes.reduce((k, h) => k + h.m.length, 0); return say(quedan === 1 ? T(`Solo queda ${arroba(R.vivos(v)[0])}`, `Only ${arroba(R.vivos(v)[0])} is left`) : T(`Quedan ${quedan}`, `${quedan} left`), n2 || v.vistos.length ? (quedan === 1 ? T("Sigue la final", "The final is next") : "") : T("¡Nadie cayó!", "No one fell!")); }
  if (v.phase === "fin") { const w = v.gana, imuG = w === v.jefe; if (al("fin", t - v.at, 0)) { audio.efecto(imuG ? "ganaImu" : "salvado"); big(w === yo ? T("¡Ganaste!", "You won!") : imuG ? T("¡Todos borrados!", "All erased!") : T("¡Se salvó!", "Survived!"), 1.8); if (!imuG) for (let k = 0; k < 4; k++) setTimeout(() => brillos(guys[w].root.position.clone().setY(1.6), 24, CONFETI, { up: 6, spread: 3, size: 0.36, life: 1.4 }), k * 350); } return say(imuG ? T("Imu gana", "Imu wins") : T(`Gana ${arroba(w)}`, `${arroba(w)} wins`), imuG ? "" : T("Imu no pudo borrar a todos", "Imu couldn't erase everyone")); }
}
/** Tu círculo, a quién alcanzas y el botón. */
function guia(v, t, ms) {
  const p = v?.players[propio()], va = Boolean(p) && !p.jefe && v.phase === "oscuro" && !ended && !paused() && u === null, g = guys[me()], pos = g?.root.position; mio.visible = Boolean(va && p.en < 0 && !R.tirado(p, t)); if (mio.visible) mio.position.set(pos.x, 0.034, pos.z); const alma = Boolean(p && R.fantasma(p)), libre = va && (alma ? R.puedeBu(v, p, t) : R.puede(v, p, t)), who = libre ? (alma ? R.presa(v, me(), t) : R.alcance(v, me(), t)) : -1;
  objetivo.visible = who >= 0; if (who >= 0) { const q = guys[who].root.position; objetivo.position.set(q.x, 0.036, q.z); objetivo.scale.setScalar((v.players[who].en >= 0 ? 1.35 : 1) * (1 + Math.sin(ms / 90) * 0.08)); }
  if (v?.phase === "apunta" && !ensayo && t - v.at > 9000) $("teclas").hidden = true; const b = $("pega"); if (!p || p.jefe) return; if (b.classList.contains("alma") !== alma) { b.classList.toggle("alma", alma); const s = alma ? T("¡Bu!", "Boo!") : T("Empujar", "Shove"); pon(b.lastElementChild, s); b.setAttribute("aria-label", s); } b.classList.toggle("ya", who >= 0); b.classList.toggle("no", !libre); b.style.setProperty("--k", va && p.g && !alma ? clamp((p.g + R.ENFRIA - t) / R.ENFRIA) : 0); const quieto2 = Boolean(v) && v.phase !== "oscuro"; $("pad").classList.toggle("quieto", quieto2); $("palanca").classList.toggle("quieto", quieto2);
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return;
  if (ensayo) { const hubo = practican(now()); if (hubo && ensayo) ve(); }
  const t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null, quietos = paused();
  if (ended) guys.forEach((g, i) => { if (g.flota) { g.root.position.y = g.podio.y + 0.2 + Math.sin(ms / 340 + i * 1.7) * 0.08; } mueveCuerpo(g, dt); }); else if (v) { const [w, h] = mv ? [mv, m] : [v, t]; script(v, t, ms); if (!quietos) { ambienta(w, h, Boolean(mv)); novedades(w, h, mv ? "m" : ""); ataque(w, h, ms, Boolean(mv)); gente(w, h, ms, dt, Boolean(mv)); soberano(w, h, ms, dt, Boolean(mv)); } } else guys.forEach((g, i) => { const n = guys.length - 1, k = i > jefe() ? i - 1 : i; if (!g.imu) { g.root.position.set((k - (n - 1) / 2) * 1.05, 0, 1.2); g.root.rotation.y = 0; g.anima("idle"); mueveCuerpo(g, dt); } else soberano(null, 0, ms, dt, false); });
  frameCamera(dt, mv ?? v, mv ? m : t); guia(v, t, ms); mundo.mueve(quietos ? 0 : dt, ms); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. De los tres modos: vivo, quemado y fantasma. */
async function calienta() {
  await Promise.race([Promise.all(guys.map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); mundo.llena(); estrella(0, V(0, 1, 0), 0); for (const m of ["carbon", "fantasma", null]) { for (const g of guys) { g.root.visible = true; if (!g.imu) pinta(g, m); } await stage.calienta(crew, guys, mundo.DIBUJOS); } mundo.sitios([], 0); mundo.limpia(); mundo.abre(false, 0); adios.visible = false; ESTRELLAS[0].visible = false; mio.visible = objetivo.visible = false; view = null;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto,@caro,@dani").split(",").slice(0, R.MAX), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { if (names.length > 1) m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, lugares: m.seats.map((q) => q.color) }), vista = () => copia(R.para(R.view(s), own)), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: vista(), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { if (R.toca(s, bit, own)) { const c = copia(bit); luego(() => pedacito(c)); } } else send(); }; globalThis.__s = s;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => { if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (any) send(); solos(s, t, entraJ); }, 16);
  estado({ ...m, status: "playing", view: vista() });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); await Promise.race([Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), new Promise((f) => setTimeout(f, 4000))]).catch(() => {}); progress(75);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all(guys.map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, get guys() { return guys; }, stage, project, R, pinta, get mundo() { return mundo; }, get view() { return view; }, set view(x) { view = x; }, get u() { return u; }, get t() { return reloj(base, now()); }, get muestra() { return muestra; }, set ritmo(k) { hora(); ritmo = k; } };
