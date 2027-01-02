// «La batalla de Marineford»: dibujo, controles y sonido. Cómo se pelea va en marineford-pelea.js y la partida (las mismas reglas de la sala) en marineford-reglas.js; cómo se ve cada quien, en marineford-gente.js.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&ver=1][&solo=1][&d=2][&vidas=3][&dura=240][&w=ace][&lag=160][&bucle=1][&ya=1][&espera=1][&lado=1][&a=@uno,@dos,…]   en este aparato, sin guardar nada, contra los que juegan solos (de 2 a 4 nombres)
// El manejo es el de Flash Party y el dueño ya lo aprobó (2027-01-01): no cambiarlo. Palanca + Ataque, Especial, Brinco y Escudo, que se tocan, se mantienen o se deslizan.
// `E` (crearEspejo) = la pelea adelantada hasta ahorita: lo tuyo se ve al instante y lo de los demás, en cuanto llega, se cuenta desde el cuadro en que lo tocaron.
import * as THREE from "three";
import * as R from "./marineford-reglas.js";
import * as audio from "./marineford-audio.js";
import { crearBot, crearBots } from "./marineford-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { botonera } from "../motor/botonera.js";
import { pantalla } from "../motor/pantalla.js";
import { crearEntrada } from "../motor/entrada.js";
import { calm, crearEscena } from "../motor/escena.js";
import { corto, enPodio, nombre } from "../motor/nombre.js";
import { crearPalanca } from "../motor/palanca.js";
import { avisos, entrar } from "../motor/sala.js";
import { conTeclado } from "../motor/teclas.js";
import { noCargo } from "../motor/carga.js";
import { crearTaller, dibujos } from "./marineford-gente.js";
import { crearMundo } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle") || HASH.has("ver"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, TAU = PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, azar = (k) => (Math.random() - 0.5) * 2 * k; addEventListener("contextmenu", (e) => e.preventDefault());
const el = (tag, cls, html = "") => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; }, hazlo = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const CONFETI = ["#ffc53a", "#ffffff", "#6ad8ff", "#e23b32", "#ffe89a"];

// ---------- Lo que se queda en este teléfono ----------
const LLAVE = "ohara-marineford", OP = { yo: "luffy", modo: "deslizar", grande: 1 }; try { Object.assign(OP, JSON.parse(localStorage.getItem(LLAVE) ?? "{}")); } catch { /* sin permiso */ }
if (!R.QUIENES.includes(OP.yo)) OP.yo = "luffy"; if (R.QUIENES.includes(HASH.get("w"))) OP.yo = HASH.get("w"); const guarda = () => { try { localStorage.setItem(LLAVE, JSON.stringify(OP)); } catch { /* sin permiso */ } };

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, grad, renderer, brillos } = stage, INK = "#14110f";
const toon = (c, o = {}) => new THREE.MeshToonMaterial({ gradientMap: grad, color: c, ...o }), tinta = new Map();
const linea = (w) => { if (!tinta.has(w)) { const k = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }); k.onBeforeCompile = (s) => (s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normalize(normal) * ${w.toFixed(3)};`)); k.customProgramCacheKey = () => `i${w}`; tinta.set(w, k); } return tinta.get(w); };
const pon = (to, g, c, w = 0.05) => { const m = new THREE.Mesh(g, typeof c === "string" ? toon(c) : c); to.add(m); if (w) m.add(new THREE.Mesh(g, linea(w))); return m; };
const lienzo = (w, h, f) => { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); f(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

// Dibujos
const pico = (x, n, a, b, g = 0) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const t = (i / (n * 2)) * TAU + g, r = i % 2 ? b : a * (0.84 + ((i * 7) % 5) * 0.055); x.lineTo(128 + Math.cos(t) * r, 128 + Math.sin(t) * r); } x.closePath(); };
const DIB = { ...dibujos(lienzo),
  golpe: lienzo(256, 256, (x) => { pico(x, 12, 120, 56); x.fillStyle = INK; x.fill(); pico(x, 12, 111, 50); x.fillStyle = "#ff8a1f"; x.fill(); pico(x, 12, 85, 41, 0.13); x.fillStyle = "#ffd84a"; x.fill(); pico(x, 11, 52, 27, 0.3); x.fillStyle = "#fff"; x.fill(); }),
  nube: lienzo(160, 160, (x) => { const l = [[80, 86, 44], [46, 96, 28], [114, 98, 29], [60, 60, 30], [102, 60, 31]]; for (const [c, d] of [[INK, 6], ["#fff6e2", 0]]) { x.fillStyle = c; for (const [q, y, r] of l) { x.beginPath(); x.arc(q, y, r + d, 0, 7); x.fill(); } } }),
  estrella: lienzo(128, 128, (x) => { const e = (r, c) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -PI / 2 + (i / 10) * TAU, q = i % 2 ? r * 0.5 : r; x.lineTo(64 + Math.cos(a) * q, 66 + Math.sin(a) * q); } x.closePath(); x.fillStyle = c; x.fill(); }; e(62, INK); e(50, "#ffdf4f"); }),
  aro: lienzo(256, 256, (x) => { x.lineWidth = 20; x.strokeStyle = "#ffffff"; x.beginPath(); x.arc(128, 128, 106, 0, 7); x.stroke(); }),
  rayo: lienzo(64, 256, (x) => { const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, "#37d8ff00"); g.addColorStop(0.3, "#5fe6ff"); g.addColorStop(0.5, "#ffffff"); g.addColorStop(0.7, "#5fe6ff"); g.addColorStop(1, "#37d8ff00"); x.fillStyle = g; x.fillRect(0, 0, 64, 256); }),
};
const sprites = [];
function dibujo(n, at, { de = 0.5, a = 1.5, vida = 0.3, giro = Math.random() * 6, gira = 0, color = "#fff", v = null, cae = 0, alpha = 1, alto = 1, orden = 6 } = {}) {
  let s = sprites.find((q) => !q.visible); if (!s) { if (sprites.length > 260) return; s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false })); sprites.push(s); scene.add(s); }
  if (!s.material.map) s.material.needsUpdate = true; s.material.map = DIB[n]; s.material.color.set(color); s.material.rotation = giro; s.renderOrder = orden; s.position.copy(at); s.scale.setScalar(0.001); s.visible = true; s.userData = { de, a, vida, todo: vida, gira, v, cae, alpha, alto };
}
const mueveDibujos = (dt) => { for (const q of sprites) if (q.visible) { const u = q.userData; if ((u.vida -= dt) <= 0) { q.visible = false; continue; } const e0 = 1 - u.vida / u.todo, z = u.de + (u.a - u.de) * (1 - (1 - e0) ** 3); q.scale.set(z, z * u.alto, 1); q.material.rotation += u.gira * dt; q.material.opacity = u.alpha * (e0 < 0.5 ? 1 : 1 - (e0 - 0.5) / 0.5); if (u.v) { u.v.y -= u.cae * dt; q.position.addScaledVector(u.v, dt); } } };
const polvo = (x, y, n = 4, k = 1) => { if (calm) n = 1; for (let i = 0; i < n; i++) dibujo("nube", V(x + azar(0.4), y + 0.15, 0.9), { de: 0.2 * k, a: 0.65 * k, vida: 0.4, v: V(azar(2.4) * k, 0.6 + Math.random(), 0), gira: azar(2) }); };

const taller = crearTaller({ scene, grad, toon, linea, pon, dibujo, brillos, lienzo, DIB });
// El golpe que acaba la pelea: todo se detiene, el fondo se vuelve rayos de colores y la cámara se mete (medido de Flash Party: 36 cuadros).
const fondo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ depthWrite: false, fog: false, map: lienzo(512, 512, (x) => { x.fillStyle = "#ffcf2e"; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 18; i++) { x.fillStyle = i % 3 ? "#ff6a1a" : "#d81f1a"; x.beginPath(); x.moveTo(256, 256); const a = (i / 18) * TAU; x.lineTo(256 + Math.cos(a) * 420, 256 + Math.sin(a) * 420); x.lineTo(256 + Math.cos(a + 0.19) * 420, 256 + Math.sin(a + 0.19) * 420); x.fill(); } const g = x.createRadialGradient(256, 256, 8, 256, 256, 150); g.addColorStop(0, "#fffbe0"); g.addColorStop(1, "#fffbe000"); x.fillStyle = g; x.fillRect(0, 0, 512, 512); }) })); fondo.position.z = -9; fondo.scale.setScalar(70); fondo.visible = false; scene.add(fondo);

// ---------- En qué vamos ----------
let room = null, sala = null, crew = null, mundo = null, jefe = null, ended = false, quieto = false, faseVista = "", real = () => Date.now();
const entra = crearEntrada(), E = R.crearEspejo(), me = () => (MIRA ? -1 : (room?.me ?? -1)), playing = () => Boolean(room?.view) && ["playing", "done"].includes(room.status), paused = () => Boolean(room?.pausedAt) || (room?.view?.phase === "play" && real() < room.view.wait);
const color = (i) => COLORES[room?.seats[i]?.color ?? i] ?? COLORES[i], arroba = (i) => room?.seats[i]?.name ?? "", dicen = (i) => (i === me() ? T("TÚ", "YOU") : corto(arroba(i)));

// ---------- La gente ----------
const hechos = new Map(); let elenco = [];
/** Trae a un peleador: se hace una sola vez por lugar, personaje, color y traje. Mientras carga, `g` es null y no se dibuja. */
function trae(i, q, c = COLORES[i], traje = null) { const k = `${i}-${q}-${c}-${traje ?? ""}`; let h = hechos.get(k); if (!h) { h = { g: null, foto: "", lista: null, nuevo: true }; h.lista = taller.crearPeleador(crew, q, c, traje).then((g) => { h.foto = retrato(g); h.g = g; if (!elenco.includes(h)) g.dibuja(NADIE, 0, -50, 0, 0); return h; }); hechos.set(k, h); } return h; }
const NADIE = { e: "fuera", hs: 0, c: {} }, fotos = {};
/** Quiénes salen ahorita; los demás se guardan. */
function salen(L) { if (L.length === elenco.length && L.every((h, i) => h === elenco[i])) return false; for (const h of elenco) if (!L.includes(h)) h.g?.dibuja(NADIE, 0, -50, 0, 0); elenco = L; return true; }
const deSala = (v) => v.players.map((p, i) => trae(i, p.w, color(i), room.seats[i]?.traje ?? null));
let caliente = false; async function calientaNuevos() { if (caliente) return; const L = [...hechos.values()].filter((h) => h.nuevo); if (!L.length) return; caliente = true; await Promise.all(L.map((h) => h.lista)); L.forEach((h) => (h.nuevo = false)); L.forEach((h) => h.g.petrea(true)); renderer.compile(scene, camera); L.forEach((h) => h.g.petrea(false)); await stage.calienta(crew, L.map((h) => h.g.g), { ...DIB, ...mundo.DIBUJOS }); caliente = false; }
/** La cara de cada quien para arriba. */
function retrato(p) {
  const W = 128, v = new THREE.PerspectiveCamera(17, 1, 0.5, 40), rt = new THREE.WebGLRenderTarget(W, W, { colorSpace: THREE.SRGBColorSpace, samples: 4 }), esc = new THREE.Scene(), o = p.g.root; esc.background = new THREE.Color(p.color); esc.add(new THREE.HemisphereLight(0xffffff, 0xb9b0c8, 2.6)); const l = new THREE.DirectionalLight(0xfff0d8, 1.6); l.position.set(3, 6, 7); esc.add(l, o); p.g.anima("stand"); p.g.update(0.4); o.position.set(0, 0, 0); o.rotation.y = 0.35; v.position.set(0, 1.55, 6.8); v.lookAt(0, 1.55, 0);
  renderer.setRenderTarget(rt); renderer.render(esc, v); const b = new Uint8Array(W * W * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, W, b); renderer.setRenderTarget(null); p.eje.add(o); const c = Object.assign(document.createElement("canvas"), { width: W, height: W }), x = c.getContext("2d"), im = x.createImageData(W, W); for (let y = 0; y < W; y++) im.data.set(b.subarray((W - 1 - y) * W * 4, (W - y) * W * 4), y * W * 4); x.putImageData(im, 0, 0); rt.dispose(); return c.toDataURL();
}

// ---------- Lo que pasa en la pelea ----------
let cam = { x: 0, y: 4, w: 24, h: 13 }, shake = 0, ladea = 0, combo = { n: 0, hasta: 0 }, vistos = [], desde = 0, off = [], tuyo = -1, quienes = [], nombres = [];
const limpia = (n = 0) => { vistos = []; desde = n; off = []; combo = { n: 0, hasta: 0 }; $("combo").hidden = true; $("big").hidden = true; };
/** Se cuenta otra vez desde hace unos cuadros, así que un golpe puede salir repetido: cada cosa se enseña una vez. Quedar fuera espera tantito, por si se corrige. */
const TARDA = { fuera: 11, subita: 11, final: 2 };
function novedades(b) {
  for (const r of vistos) r.ya = false; for (const e of b.ev) { if (e.n <= desde || e.n < b.n - 34) continue; const r = vistos.find((r) => !r.ya && r.k === e.k && r.i === e.i && r.v === e.v && r.a === e.a && Math.abs(r.n - e.n) <= 12); if (r) { r.ya = true; continue; } if (b.n - e.n < (enVivo() ? (TARDA[e.k] ?? 0) : 0)) continue; vistos.push({ n: e.n, k: e.k, i: e.i, v: e.v, a: e.a, ya: true }); pasa(e, b); }
  if (vistos.length > 60) vistos = vistos.filter((r) => r.n > b.n - 60);
}
const enVivo = () => playing() && room.view.phase !== "intro"; let bigT = 0;
function big(t, s = "", ms = 1500) { const e = $("big"); e.hidden = true; void e.offsetWidth; e.replaceChildren(t, ...(s ? [hazlo("small", { textContent: s })] : [])); e.hidden = false; clearTimeout(bigT); if (ms) bigT = setTimeout(() => (e.hidden = true), ms); }
function pasa(e, b) {
  const at = V(e.x, (e.y ?? 0) + 0, 0.8);
  if (e.k === "truena") { const roto = e.a === "quebrada" || e.a === "quebradota", chica = e.a === "luz", y = e.y + (e.a === "bomba" ? 0.6 : 0); audio.efecto(roto ? "sismo" : "bomba", e.a === "quebradota" ? 1.2 : 1); if (chica) audio.efecto("fuego", 1); shake = Math.max(shake, chica ? 0.25 : e.a === "quebradota" ? 0.8 : 0.5); dibujo(roto ? "aro" : "golpe", V(e.x, y, 1), { de: 1.4, a: chica ? 3 : e.a === "quebradota" ? 7.5 : 4.6, vida: 0.26, color: roto ? "#e6f8ff" : "#fff" }); for (let i = 0; i < (calm ? 3 : chica ? 5 : 9); i++) { dibujo(roto && i % 2 ? "piedrita" : "nube", V(e.x + azar(0.8), y + azar(0.7), 0.9), { de: roto && i % 2 ? 0.45 : 0.7, a: roto && i % 2 ? 0.25 : 1.7, vida: 0.6, v: V(azar(6), 1 + Math.random() * 4, 0), gira: azar(4) }); if (i < 5 && !roto) dibujo("llama", V(e.x + azar(0.8), y + azar(0.6), 1), { de: 1.2, a: 0.3, vida: 0.36, giro: azar(0.6), v: V(azar(3), 2.6, 0) }); } }
  // Lo que solo hacen algunos
  if (e.k === "rayo") { taller.rayo(e.l, b.n); audio.efecto("luz", e.l.length > 1 ? 1.5 : 1); if (e.l.length > 1) { shake = Math.max(shake, 0.2); dibujo("destello", V(e.l[0][2], e.l[0][3], 1), { de: 1, a: 3.4, vida: 0.3, giro: 0 }); } }
  if (e.k === "espejo") { audio.efecto("rompe", 0.6); letrero(e.i, T("¡Mi espejo!", "My mirror!")); brillos(at, 18, ["#ffe36a", "#fff", "#ffb800"], { up: 4, spread: 4, size: 0.34, life: 0.6 }); }
  if (e.k === "jalon") { audio.efecto("sismo", 0.9); audio.efecto("trueno", 0.7); ladea = e.f * 0.085; shake = Math.max(shake, 0.3); }
  if (e.k === "llama") { audio.efecto("aire", 1.4); dibujo("aro", at, { de: 1.6, a: 0.4, vida: 0.22, color: "#ffd9d9" }); } if (e.k === "vuelve") audio.efecto("agarra");
  if (e.k === "patea") { audio.efecto("pega", 7); dibujo("golpe", at, { de: 0.5, a: 1.6, vida: 0.18 }); letrero(e.i, T("¡De regreso!", "Right back!")); }
  if (e.k === "prende") { audio.efecto("fuego", 0.9); letrero(e.v, T("¡Arde!", "Burning!")); } if (e.k === "resbala") letrero(e.v, T("¡Ya está seco!", "Already dry!")); if (e.k === "nomira") { audio.efecto("beso", 0.5); letrero(e.v, T("¡No la vio!", "Didn't look!")); }
  if (e.k === "enlaza" && e.i === tuyo) { dibujo("aro", V(e.x, e.y + 1, 0.4), { de: 0.5, a: 2, vida: 0.2, color: "#ffe36a" }); audio.efecto("escoge", 0.5); }
  if (e.k === "agarra" && e.seca) { audio.efecto("arena", 1.6); letrero(e.v, T("¡Seco!", "Dried out!")); }
  if (e.k === "pega") { if (e.filo) { letrero(e.i, T("¡Filo!", "Tipper!")); dibujo("destello", at, { de: 0.5, a: 2.4, vida: 0.22, giro: 0.4 }); } if (e.o === "beso") letrero(e.v, T("¡Se volteó!", "Turned around!")); if (e.tumba) letrero(e.v, T("¡Al piso!", "Knocked down!")); if (e.piedra) { audio.efecto("piedra"); for (let i = 0; i < 3; i++) dibujo("piedrita", at, { de: 0.28, a: 0.15, vida: 0.4, v: V(azar(5), 3, 0), cae: 20, gira: azar(8) }); } if (e.rompio) { audio.efecto("rompe", 0.8); letrero(e.i, T("¡La rompió!", "Shattered!")); for (let i = 0; i < (calm ? 4 : 12); i++) dibujo("piedrita", V(e.x + azar(0.5), e.y + azar(0.9), 1), { de: 0.5, a: 0.25, vida: 0.8, v: V(azar(9), 4 + Math.random() * 6, 0), cae: 22, gira: azar(9) }); } }
  if (e.k === "tiembla") { audio.efecto("sismo", 1); shake = Math.max(shake, 0.7); for (let d = 1; d <= 8; d++) for (const l of [-1, 1]) { const px = e.x + l * d, s = R.PISOS.find((s) => s.y <= e.y + 0.1 && s.y > e.y - 0.2 && px >= s.x0 && px <= s.x1); if (s) setTimeout(() => { dibujo("quiebre", V(px, e.y + 0.12, 0.9), { de: 0.7, a: 1.9 - d * 0.08, vida: 0.4, alto: 0.45 }); polvo(px, e.y, 2, 1.1); }, d * 16); } }
  if (e.k === "suelta") { audio.efecto("rompe", 0.5); for (let i = 0; i < 7; i++) dibujo("piedrita", V(e.x + azar(0.5), e.y + 0.4 + Math.random() * 1.4, 1), { de: 0.34, a: 0.22, vida: 0.6, v: V(azar(5), 3 + Math.random() * 4, 0), cae: 20, gira: azar(8) }); }
  if (e.k === "pega" && e.mal) { letrero(e.v, T("¡De piedra!", "Stone!")); audio.efecto("piedra", 1.3); dibujo("aro", at, { de: 0.6, a: 3.6, vida: 0.35, color: "#ff9dbd" }); }
  if (e.k === "pega") { if (e.firme) letrero(e.v, T("¡Aguanta!", "Armor!")); else if (e.est && e.D > 6) letrero(e.i, e.est === "contra" ? T("¡Contragolpe!", "Counter hit!") : T("¡Castigo!", "Punish!")); if (quienes[e.i] === "mihawk" && e.d > 3) { audio.efecto("filo", e.d); dibujo("rayo", V(e.x, e.y, 1.1), { de: 0.35, a: 0.1, vida: 0.2, alto: 14, giro: azar(0.9) + PI / 3 }); } const k = clamp(e.d / 14), fuerte = e.D > 13; dibujo("golpe", V(e.x, e.y, 1), { de: 0.5 + k, a: 1.3 + k * 2.2, vida: 0.14 + k * 0.16 }); brillos(at, 4 + k * 12, ["#ffd84a", "#fff", "#ff9a3d"], { up: 3 + k * 3, spread: 2 + k * 2.5, size: 0.3, life: 0.4 }); audio.efecto("pega", e.d); shake = Math.max(shake, k * 0.34 + (fuerte ? 0.2 : 0)); if (fuerte) { dibujo("aro", at, { de: 0.8, a: 5.5, vida: 0.3, color: "#fff3c4" }); if (!calm) $("flash2").animate([{ opacity: 0.4 }, { opacity: 0 }], 130); } const t = fichas[e.v]?.em; t?.classList.remove("pum"); void t?.offsetWidth; t?.classList.add("pum"); if (e.i === tuyo) { combo.n = b.n < combo.hasta ? combo.n + 1 : 1; combo.hasta = b.n + 70; if (combo.n > 1) { const c = $("combo"); c.hidden = false; c.innerHTML = `${combo.n} <small>${T("golpes", "hits")}</small>`; c.classList.remove("pum"); void c.offsetWidth; c.classList.add("pum"); } } if (e.v === tuyo) navigator.vibrate?.(fuerte ? 40 : 14); }
  if (e.k === "brinca") { polvo(e.x, e.y, 3); audio.efecto("brinca"); } if (e.k === "doble") { dibujo("aro", V(e.x, e.y, 0.3), { de: 0.3, a: 1.6, vida: 0.25, alto: 0.4, giro: 0 }); audio.efecto("brinca"); } if (e.k === "cae") polvo(e.x, e.y, e.duro ? 4 : 2, e.duro ? 1 : 0.7); if (e.k === "lanza") { const G = R.PERSONAJES[quienes[e.i]].golpes[e.a]; if (G?.con === "E") audio.efecto("filo", G.d ?? 3); else if (G?.fuego) audio.efecto("fuego", 0.6 + G.fuego * 0.4); else if (G?.arena) audio.efecto("arena", 0.6 + G.arena * 0.4); else if (G?.brilla) audio.efecto("luz", 0.5 + G.brilla * 0.25); else if (G?.sismo === 2) audio.efecto("trueno", 0.5); else audio.efecto("aire", G?.carga ? 1.6 : 1); }
  if (e.k === "tira") { const a = e.a; if (["bala", "chispa", "luz", "lumbre"].includes(a)) audio.efecto("fuego", a === "chispa" ? 0.5 : 1); else if (a === "corte" || a === "media") audio.efecto("filo", a === "media" ? 16 : 8); else if (a === "gema" || a === "espejo") audio.efecto("luz", 0.6); else if (a === "beso" || a === "flecha") audio.efecto("beso"); else if (a === "quebrada" || a === "quebradota") { audio.efecto("sismo", a === "quebrada" ? 0.7 : 1); shake = Math.max(shake, a === "quebrada" ? 0.22 : 0.5); } else if (["mano", "cuchillo", "bomba", "pies"].includes(a)) audio.efecto("aire", 1.5); else { audio.efecto("arena", a === "pesada" ? 2 : 1.5); polvo(e.x, e.y, 3); } if (a === "media") shake = Math.max(shake, 0.25); }
  const callado = ["chispa", "gema", "estallido", "reviente", "revienta", "revientota", "pico", "lumbre", "columna", "pesada", "quebrada", "quebradota"].includes(e.a); if (e.k === "deshace" && !callado) dibujo("aro", at, { de: 0.3, a: 1.6, vida: 0.2, color: "#fff3c4" }); if (e.k === "apaga" && !callado) dibujo("nube", at, { de: 0.5, a: 0.9, vida: 0.3 });
  if (e.k === "final") { audio.efecto("final"); shake = 1; navigator.vibrate?.(120); dibujo("golpe", V(e.x, e.y, 1.2), { de: 1.2, a: 3.6, vida: 0.34 }); if (!calm) $("flash2").animate([{ opacity: 0.9 }, { opacity: 0 }], 200); }
  if (e.k === "escudo") { dibujo("aro", at, { de: 0.4, a: 1.6, vida: 0.2, color: "#9be8ff" }); audio.efecto("escudo"); } if (e.k === "perfecto") { dibujo("aro", V(e.x, e.y, 1), { de: 0.5, a: 3.4, vida: 0.35, color: "#ffe36a" }); audio.efecto("perfecto"); letrero(e.i, T("¡Perfecto!", "Perfect!")); } if (e.k === "rompe") { audio.efecto("rompe"); shake = 0.4; letrero(e.i, T("¡Se rompió!", "Shield broken!")); brillos(at, 24, ["#6fd8ff", "#fff"], { up: 5, spread: 5, size: 0.4 }); } if (e.k === "orilla") audio.efecto("orilla"); if (e.k === "agarra") audio.efecto("agarra"); if (e.k === "tec") { letrero(e.i, T("¡Bien caído!", "Nice landing!")); audio.efecto("escudo"); }
  if (e.k === "fuera") { const lado = Math.abs(e.x) >= R.FUERA.x - 0.1; audio.efecto("fuera"); shake = 0.9; for (let i = 0; i < 3; i++) dibujo("rayo", V(e.x - (lado ? Math.sign(e.x) * 7 : 0), lado ? e.y : e.y + (e.y > 0 ? -7 : 8), 1), { de: 3 + i, a: 1, vida: 0.5 + i * 0.12, alto: 9, giro: lado ? PI / 2 : 0 }); for (let i = 0; i < 9; i++) dibujo("estrella", V(clamp(e.x, -20, 20), clamp(e.y, -6, 14), 1.2), { de: 1.2, a: 0.5, vida: 0.9, gira: azar(6), v: V(azar(9) - Math.sign(e.x) * (lado ? 8 : 0), azar(8) + (e.y < 0 ? 10 : 0), 0), cae: 6 }); if (e.y < -5) { audio.efecto("agua"); for (let i = 0; i < 14; i++) dibujo("nube", V(e.x + azar(1.6), -6, 1), { de: 0.7, a: 1.3, vida: 0.9, v: V(azar(5), 9 + Math.random() * 8, 0), cae: 22 }); }
    const suya = nombres[e.i]; if (e.por >= 0 && e.por !== e.i) mundo.pone("happy", 1500, 1); big(e.i === tuyo ? T("¡Te sacaron!", "You're out!") : e.por === tuyo && tuyo >= 0 ? T("¡Lo sacaste!", "Knocked out!") : suya ? T(`¡${suya} salió volando!`, `${suya} got launched!`) : T("¡Fuera!", "Out!"), "", 1200); }
  if (e.k === "regresa") audio.efecto("regresa"); if (e.k === "subita") { audio.efecto("subita"); big(T("¡Muerte súbita!", "Sudden death!"), T("El primer golpe bueno decide", "The first good hit decides it"), 2200); }
}
const tags = []; function letrero(i, t) { const e = tags[i]; if (e) { e.dice = t; e.diceT = performance.now() + 800; } }
const ROJO = (d) => (d < 40 ? "#ffffff" : d < 80 ? "#ffe04a" : d < 120 ? "#ff9a2e" : "#ff4a34");
let fichas = [], fichasDe = "";
/** El marcador y los nombres sobre cada quien. `n` = cómo se llaman (sin marcador si `solo`). */
function marcador(n, { solo = false } = {}) {
  const key = JSON.stringify([n, solo, tuyo, quienes, elenco.map((h) => Boolean(h.foto))]); if (key === fichasDe) return; fichasDe = key; nombres = n; fichas = [];
  $("tags").replaceChildren(...n.map((s, i) => { const t = hazlo("div", { className: `tag${i === tuyo ? " me" : ""}` }, hazlo("b"), hazlo("span", { textContent: s }), hazlo("i")); t.style.setProperty("--c", elenco[i]?.g?.color ?? color(i)); tags[i] = Object.assign(tags[i]?.diceT ? { dice: tags[i].dice, diceT: tags[i].diceT } : {}, { e: t, b: t.firstChild }); return t; })); tags.length = n.length;
  $("top").hidden = solo; if (solo) return acomodaTop(); const r = hazlo("div", { id: "reloj" });
  n.forEach((s, i) => { const d = hazlo("div", {}, nombre(s)), em = hazlo("em"), u = hazlo("u"), f = hazlo("div", { className: `p${i === tuyo ? " me" : ""}` }, elenco[i]?.foto ? hazlo("img", { src: elenco[i].foto, alt: "" }) : hazlo("i"), d); d.append(em, u); f.style.setProperty("--c", color(i)); fichas.push({ f, em, u }); }); const L = fichas.map((x) => x.f); L.splice((L.length + 1) >> 1, 0, r); $("top").replaceChildren(...L); acomodaTop();
}
/** Parado, los botones de sonido y golpes van debajo del marcador. */
const acomodaTop = () => { const t = $("top"), r = $("reloj"); document.documentElement.style.setProperty("--hud", parada() && !t.hidden && r ? `${t.offsetTop + r.offsetTop - 4}px` : ""); };

// ---------- Cámara: como la de Flash Party, cerca de todos y se abre cuando se separan ----------
const vp = V(), P2 = V(), parada = () => innerWidth < innerHeight; function enPantalla(x, y, z = 0) { P2.set(x, y, z).project(camera); return [((P2.x + 1) / 2) * innerWidth, ((1 - P2.y) / 2) * innerHeight]; }
/** Lo que queda libre: acostado, toda la pantalla; parado, entre el marcador y los botones. */
function libre() { if (!parada()) return { top: 0, bottom: 0, left: 0, right: 0 }; const t = $("top"), e = $("espera"); return { top: !t.hidden ? t.offsetTop + t.offsetHeight + 4 : !e.hidden ? Math.min(innerHeight * 0.34, e.offsetTop + e.offsetHeight) : 0, bottom: $("botones").hidden ? 0 : altoB, left: 0, right: 0 }; }
function encuadra(dt, { x, y, h, w = 0, z = 0, k = 5.5, kz = 2.2, tilt = 0.1, L = libre() }) { const A = (innerWidth - L.left - L.right) / Math.max(80, innerHeight - L.top - L.bottom), alto = Math.max(h, w / A); if (dt < 0) Object.assign(cam, { x, y, h: alto, z }); else { const a = 1 - Math.exp(-dt * k), c = 1 - Math.exp(-dt * (alto > cam.h ? Math.max(6, kz) : kz)); cam.x += (x - cam.x) * a; cam.y += (y - cam.y) * a; cam.z = (cam.z ?? 0) + (z - (cam.z ?? 0)) * a; cam.h += (alto - cam.h) * c; } shake = Math.max(0, shake - Math.abs(dt) * 2.2); const s = calm ? 0 : shake * 0.5; stage.encuadre({ at: vp.set(cam.x + azar(s), cam.y + azar(s), cam.z ?? 0), width: cam.h * A, height: cam.h, tilt, dist: 34 }, L); ladea *= Math.exp(-Math.abs(dt) * 3.2); if (!calm && Math.abs(ladea) > 0.002) camera.rotateZ(ladea); camera.updateMatrixWorld(); camera.updateProjectionMatrix(); }
function camara(dt, b, pos) {
  const L = libre(), A = (innerWidth - L.left - L.right) / Math.max(80, innerHeight - L.top - L.bottom); let x0 = 99, x1 = -99, y0 = 99, y1 = -99; b.p.forEach((p, i) => { if (p.e === "fuera" || p.v <= 0 || !pos[i]) return; const [x, y] = pos[i], ax = clamp(x, -19, 19), ay = clamp(y, -7.5, 13); x0 = Math.min(x0, ax); x1 = Math.max(x1, ax); y0 = Math.min(y0, ay); y1 = Math.max(y1, ay); }); if (x0 > x1) { x0 = x1 = 0; y0 = y1 = 2; }
  const cerca = Boolean(b.final) && b.n - b.final.n < R.FINAL + 4 && b.n - b.final.n >= (enVivo() ? 2 : 0); fondo.visible = cerca; if (cerca) { const { x, y } = b.final; fondo.position.x = x; fondo.position.y = y; fondo.rotation.z += dt * 0.9; return encuadra(dt, { x, y: y + 0.75, h: 7.2, w: parada() ? 6 : 0, k: 16, kz: 14, L }); }
  const h = Math.max(y1 - y0 + 7, (x1 - x0 + 8) / A, 9.6); encuadra(dt, { x: (x0 + x1) / 2, y: Math.max((y0 + y1) / 2 + 1.75, -7 + Math.min(h, 24) / 2 - 1), h, L });
}

// ---------- Un cuadro de dibujo ----------
function dibuja(b, pos, k, dt, extra = null) { b.p.forEach((p, i) => { const g = elenco[i]?.g; if (!g) return; g.dibuja(extra?.[i] ? { ...p, ...extra[i] } : p, pos[i][0], pos[i][1], dt, b.n, pos); mundo.fuego(i, pos[i][0], pos[i][1], p.e === "espera" && !extra?.[i], b.n); }); for (let i = b.p.length; i < 4; i++) mundo.fuego(i, 0, 0, false, 0); taller.tiros(b, k, b.n); }
function letras(now, b, pos, { simple = false } = {}) {
  const puestos = []; [...b.p.keys()].sort((a, c) => pos[a][1] - pos[c][1]).forEach((i) => { const p = b.p[i], f = fichas[i], s = `${Math.floor(p.pct)}%`; if (f) { if (f.em.textContent !== s) { f.em.textContent = s; f.em.style.color = ROJO(p.pct); } const v = "★".repeat(Math.max(0, p.v)); if (f.u.textContent !== v) { f.u.textContent = v; f.f.classList.toggle("out", p.v <= 0); } }
    const g = tags[i]; if (!g) return; const e = g.e, [x, y] = pos[i]; e.hidden = p.e === "fuera" || p.v <= 0; if (e.hidden) return; const L = libre(), [sx, sy] = enPantalla(x, y + 2.75), fx = clamp(sx, 30, innerWidth - 30), fy = clamp(sy, L.top + (parada() ? 40 : 84), innerHeight - L.bottom - 40), lejos = !simple && (Math.abs(fx - sx) > 26 || fy - sy > 60 || sy - fy > 30); e.classList.toggle("lejos", lejos); const dice = g.diceT > now ? g.dice : s; if (g.b.textContent !== dice) g.b.textContent = dice; g.b.style.color = g.diceT > now ? "#ffe36a" : ROJO(p.pct);
    // Si dos nombres se enciman, el de quien está más arriba sube otro renglón.
    let ty = lejos ? fy : clamp(sy, 40, 9999); const w = (g.w ??= e.offsetWidth || 60) / 2, alto = (g.a ??= e.offsetHeight || 40); if (!lejos) for (let z = 0; z < puestos.length; z++) { const [ox, oy, ow, oa] = puestos[z]; if (Math.abs(ox - fx) < w + ow && Math.abs(oy - ty) < (alto + oa) / 2 - 3) { ty = oy - (alto + oa) / 2 + 3; z = -1; } } puestos.push([fx, ty, w, alto]); g.dy = (g.dy ?? 0) + ((lejos ? 0 : ty - sy) - (g.dy ?? 0)) * 0.3; e.style.transform = `translate(${fx}px,${lejos ? fy : Math.max(30, sy + g.dy)}px) translate(-50%,-50%)`; });
  const r = $("reloj"); if (r) { const s = Math.max(0, Math.ceil((b.lim - b.n) / 60)), x = `${(s / 60) | 0}:${String(s % 60).padStart(2, "0")}`; if (r.textContent !== x) { r.textContent = x; r.classList.toggle("ya", Boolean(b.sub) || s <= 10); if (s <= 5 && s > 0 && enVivo() && !b.fin && b.n > 60) audio.efecto("cuenta"); } } if (combo.hasta < b.n) $("combo").hidden = true;
}
let dicho = ""; const say = (t, s = "", leccion = false) => { const k = `${t}|${s}|${leccion}`; if (k === dicho) return; dicho = k; const e = $("say"); e.hidden = !t; e.classList.toggle("leccion", leccion); e.children[0].textContent = t; e.children[1].textContent = s; };

// ---------- Los dedos ----------
const C = { x: 0, y: 0, h: 0 }; let toca = [], sucio = false, altoB = 0;
/** ¿Puedo tocar? Peleando, o practicando mientras espero. */
const puedo = () => me() >= 0 && !SOLO && !ended && $("menu").hidden && (practica ? true : playing() && room.view.phase === "play" && !paused() && !E.b?.fin), miP = () => (practica ? practica.b.p[0] : E.b?.p[me()]);
/** Lo que pasó con los dedos sale en el siguiente cuadro. Mover la palanca, a lo más cada dos. */
const manda = (k, d, c) => { if (k || c) toca.push({ x: C.x, y: C.y, h: C.h, k, d, c }); else if (toca.length || C.h !== hAntes) toca.push({ x: C.x, y: C.y, h: C.h }); else sucio = true; hAntes = C.h; }; let hAntes = 0;
// Dónde va cada uno, medido de la pantalla de Flash Party (1724 × 1080): [desde la orilla, desde abajo, radio] en centésimas del alto.
const ICO = { a: '<path d="M5 8a2 2 0 0 1 3.600-1.200A2 2 0 0 1 12 6.300a2 2 0 0 1 3.400.3A2 2 0 0 1 19 8v6a7 7 0 0 1-7 7c-4.500 0-8-2.600-9.300-6.600-.5-1.600 1-2.900 2.300-2.200zM8.600 8v3.500M12 7.500v4M15.400 8v3.500" stroke="#10182a" stroke-width="1.100"/>', s: '<path d="M12 1l3.2 7 7.6.8-5.700 5.100 1.600 7.500L12 17.600 5.300 21.400l1.600-7.500L1.200 8.800 8.800 8z"/>', j: '<path d="M12 3l9 9h-5v8H8v-8H3z"/>', e: '<path d="M12 1l9 3v8c0 6-4 9-9 11-5-2-9-5-9-11V4z"/>' };
const BOT = [["a", 17.4, 20.2, 10.4, "udlr", "J"], ["s", 43, 18.6, 7.6, "udlr", "K"], ["j", 11, 44, 7.8, "", T("Espacio", "Space")], ["e", 32.5, 40, 7.8, "lr", "L"]], HB = { a: 1, s: 2, e: 4, j: 8 }; let bot = [], dedos = new Map(), base = null, casa = [90, 200], RP = 46;
function acomoda() {
  const P = parada(), H = (P ? innerWidth / 93 : (Math.min(innerHeight, innerWidth * 0.62) / 100) * (innerHeight > 620 ? 0.8 : 1.12)) * (P ? Math.min(1, OP.grande) : OP.grande), izq = Math.max(12, innerWidth > 900 ? 24 : 12), sal = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sar")) || 0; RP = 12.4 * H; casa = [izq + 20 * H - (P ? 6 : 0), innerHeight - 24 * H]; altoB = P ? 54 * H : 0; $("palanca").style.setProperty("--R", `${RP}px`);
  if (!bot.length) bot = BOT.map(([k, x, y, r, d, t]) => { const e = el("div", "btn", `<svg viewBox="0 0 24 24">${ICO[k]}</svg>${[...d].map((c) => `<b class="${c}">${{ u: "▲", d: "▼", l: "◀", r: "▶" }[c]}</b>`).join("")}`); if (conTeclado) e.dataset.t = t; $("botones").append(e); return { k, e, x, y, r, d }; });
  for (const q of bot) { q.px = innerWidth - sal - 8 - q.x * H; q.py = innerHeight - q.y * H; q.pr = q.r * H; q.e.style.setProperty("--x", `${q.px}px`); q.e.style.setProperty("--y", `${q.py}px`); q.e.style.setProperty("--r", `${q.pr}px`); } base?.reposo();
}
const nums = (v) => clamp(Math.round(v * 10), -10, 10);
/** En «Clásico» la dirección del golpe es la de la palanca. */
const rumbo = () => (Math.abs(C.y) > Math.abs(C.x) && Math.abs(C.y) >= 6 ? (C.y > 0 ? "u" : "d") : Math.abs(C.x) >= 6 ? (C.x > 0 ? "r" : "l") : null), corriendo = () => miP()?.e === "piso" && Math.abs(miP().vx) > 0.17;
function aprieta(k, d = null) { C.h |= HB[k] ?? 0; manda(k, d ?? (k === "a" || k === "s" ? (OP.modo === "clasico" && !(k === "a" && corriendo()) ? rumbo() : null) : null)); }
function sueltaB(k) { C.h &= ~(HB[k] ?? 0); manda(); }
function abajo(e) {
  if (!puedo() || e.target.closest("button,a,#menu")) return; audio.abrir();
  const c = bot.map((q) => [Math.hypot(e.clientX - q.px, e.clientY - q.py) / q.pr, q]).sort((a, z) => a[0] - z[0])[0]; // cada botón responde en un área más grande que su dibujo
  if (c[0] < 1.75) { const q = c[1]; dedos.set(e.pointerId, { q, x: e.clientX, y: e.clientY, d: null, t: performance.now() }); q.e.classList.add("on"); aprieta(q.k); return; } base.abajo(e);
}
addEventListener("pointerdown", abajo);
addEventListener("pointermove", (e) => { const t = dedos.get(e.pointerId); if (!t || t.d || !t.q.d) return; if (t.q.k !== "e" && OP.modo === "clasico") return; const dx = e.clientX - t.x, dy = e.clientY - t.y, D = Math.max(10, t.q.pr * 0.25); if (Math.hypot(dx, dy) < D) return; const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "r" : "l") : dy > 0 ? "d" : "u"; if (!t.q.d.includes(d)) return; t.d = d; t.q.e.querySelector(`.${d}`)?.classList.add("va"); if (t.q.k === "e") manda("g", d); else manda(t.q.k, d, 1); });
for (const n of ["pointerup", "pointercancel"]) addEventListener(n, (e) => { const t = dedos.get(e.pointerId); if (!t) return; dedos.delete(e.pointerId); t.q.e.querySelectorAll(".va").forEach((x) => x.classList.remove("va")); if (![...dedos.values()].some((o) => o.q === t.q)) { t.q.e.classList.remove("on"); sueltaB(t.q.k); } });
function botonesVe() { const p = miP(); if (!p) return; const no = ["ataca", "aturde", "preso", "tirado", "mareo", "cae", "fuera", "sube"].includes(p.e); for (const q of bot) q.e.classList.toggle("no", no || (q.k === "e" && p.e === "aire" && !p.esq) || (q.k === "j" && p.e === "aire" && p.br < 1)); }
function todoSuelto() { dedos.clear(); bot.forEach((q) => q.e.classList.remove("on")); if (!teclas.size) { C.h = 0; C.x = C.y = 0; manda(); } }
// Teclado: WASD o flechas + J K L, Espacio y U (agarrar). La dirección del golpe es la de las teclas que traes apretadas.
const teclas = new Set(), TEC = { KeyJ: "a", KeyZ: "a", KeyK: "s", KeyX: "s", KeyL: "e", KeyC: "e", Space: "j", KeyU: "g", KeyV: "g" }, eje = () => { const on = (...k) => k.some((c) => teclas.has(c)); C.x = (on("KeyD", "ArrowRight") ? 10 : 0) - (on("KeyA", "ArrowLeft") ? 10 : 0); C.y = (on("KeyW", "ArrowUp") ? 10 : 0) - (on("KeyS", "ArrowDown") ? 10 : 0); };
addEventListener("keydown", (e) => { if (e.repeat || MIRA) return; if (e.code === "Escape" && !$("menu").hidden) return menu(false); if (!puedo() || e.target.closest?.("button,a")) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); audio.abrir(); teclas.add(e.code); eje(); const k = TEC[e.code]; if (!k) return manda(); bot.find((q) => q.k === k)?.e.classList.add("on"); if (k === "j" || k === "e") return aprieta(k); const d = k === "a" && corriendo() && !C.y ? null : rumbo(); if (k === "g") return manda("g", C.x > 0 ? "r" : C.x < 0 ? "l" : null); aprieta(k, d); });
addEventListener("keyup", (e) => { if (!teclas.delete(e.code)) return; eje(); const k = TEC[e.code]; if (k && k !== "g") { bot.find((q) => q.k === k)?.e.classList.remove("on"); sueltaB(k); } else manda(); });
addEventListener("blur", () => { teclas.clear(); todoSuelto(); }); addEventListener("resize", () => { acomoda(); acomodaTop(); });
/** Los botones salen al practicar y al pelear. */
function controles() { const on = me() >= 0 && !SOLO && !ended && (Boolean(practica) || (playing() && ["listos", "play", "fin"].includes(room.view.phase))); if ($("botones").hidden === on) { $("palanca").hidden = $("botones").hidden = !on; if (on) { acomoda(); base?.reposo(); } else todoSuelto(); } }

// ---------- Golpes y controles (el botón del control) ----------
const COMO = () => EN ? [["Move", "stick, a little or a lot"], ["Jump and double jump", "Jump, and again in the air"], ["Short hop", "stick down + Jump"], ["Fall fast · drop down", "stick down"], ["Combo", "tap Attack (or hold it)"], ["Hit up / along the floor", "slide Attack ▲ / ▼; hold = charge"], ["Smash (to launch people)", "slide Attack ◀ ▶; hold = charge"], ["Air attacks", "tap or slide in 4 directions"], ["Shield", "hold Shield"], ["Grab and throw", "slide Shield ◀ ▶, then the stick"], ["Break free from a grab", "mash anything"], ["Dodge", "Shield in the air (slide it to pick a side)"], ["Land on your feet", "Shield right as you hit the floor"], ["Climb back from the ledge", "stick, Attack, Shield or Jump"]] : [["Moverte", "palanca poco o mucho"], ["Brinco y doble brinco", "Brinco, otra vez en el aire"], ["Brinquito", "palanca abajo + Brinco"], ["Caer rápido · bajarte", "palanca abajo"], ["Combo", "tocar Ataque (o mantener)"], ["Golpe arriba / al piso", "deslizar Ataque ▲ / ▼; mantener = cargar"], ["Golpe fuerte (sacar gente)", "deslizar Ataque ◀ ▶; mantener = cargar"], ["Golpes en el aire", "tocar o deslizar a los 4 lados"], ["Escudo", "mantener Escudo"], ["Agarrar y aventar", "deslizar Escudo ◀ ▶, luego palanca"], ["Zafarte si te agarran", "picarle a lo que sea"], ["Esquivar", "Escudo en el aire (deslizado = hacia ese lado)"], ["Caer bien", "Escudo justo al tocar el piso"], ["Subir de la orilla", "palanca, Ataque, Escudo o Brinco"]];
const TECL = () => EN ? [["Move", "A D · W S"], ["Jump", "Space"], ["Attack", "J + direction"], ["Special", "K + direction"], ["Shield / dodge", "L"], ["Grab", "U"]] : [["Moverte", "A D · W S"], ["Brinco", "Espacio"], ["Ataque", "J + dirección"], ["Especial", "K + dirección"], ["Escudo / esquivar", "L"], ["Agarrar", "U"]];
const DES = [T("tocar Especial", "tap Special"), T("deslizar ◀ ▶", "slide ◀ ▶"), T("deslizar ▼", "slide ▼"), T("deslizar ▲", "slide ▲")], especiales = (q) => R.PERSONAJES[q][EN ? "especialesEn" : "especiales"], renglones = (l) => l.map(([a, c]) => `<p><b>${a}</b><span>${c}</span></p>`).join("");
function menu(abre) {
  const m = $("menu"); m.hidden = !abre; todoSuelto(); if (!abre) return; const mio = practica?.b.p[0].q ?? room?.view?.players?.[me()]?.w ?? OP.yo;
  const d = el("div", ""), fila = (t, ops, val, pone) => { const x = el("div", "", `<h2>${t}</h2><div class="fila"></div>`); for (const [v, n] of ops) { const q = el("button", v === val() ? "si" : "", n); q.type = "button"; q.onclick = () => { pone(v); guarda(); [...x.lastChild.children].forEach((o) => o.classList.toggle("si", o === q)); }; x.lastChild.append(q); } return x; };
  const cab = el("header", "", `<h1>${T("Golpes y controles", "Moves and controls")}</h1>`), listo = hazlo("button", { className: "main", type: "button", textContent: T("Listo", "Done"), onclick: () => menu(false) }), g = el("div", "dos"); cab.append(listo); g.append(fila(T("Cómo diriges los golpes", "How you aim your hits"), [["deslizar", T("Deslizar el botón", "Slide the button")], ["clasico", T("Con la palanca", "With the stick")]], () => OP.modo, (v) => (OP.modo = v)), fila(T("Tamaño de los botones", "Button size"), [[0.88, T("Chicos", "Small")], [1, "Normal"], [1.16, T("Grandes", "Big")]], () => OP.grande, (v) => { OP.grande = v; acomoda(); }));
  d.append(cab, el("div", "", `<h2>${T(`Especiales de ${R.PERSONAJES[mio].es}`, `${R.PERSONAJES[mio].en}'s specials`)}</h2><div class="como">${renglones(especiales(mio).map((e, i) => [e, DES[i]]))}</div>`), el("div", "", `<h2>${T("Golpes", "Moves")}${conTeclado ? T(" · con teclado", " · with a keyboard") : ""}</h2><div class="como">${renglones(conTeclado ? [...TECL(), ...COMO()] : COMO())}</div>`), ...(conTeclado ? [] : [g])); m.replaceChildren(d); m.scrollTop = 0;
}
$("abre").onclick = () => menu($("menu").hidden);

// ---------- Mientras esperan: se practica contra un muñeco ----------
let practica = null;
function practicando() {
  const L = MIRA || SOLO ? ["luffy", "ace"] : [OP.yo, OP.yo === "ace" ? "luffy" : "ace"]; practica = { b: R.empieza(2, { munecos: [0, 1], quienes: L }), acum: 0, bots: MIRA || SOLO ? [crearBot(0, 2), crearBot(1, 2)] : null }; if (!practica.bots) practica.b.p[1].x = 3; const q = me(); tuyo = practica.bots ? -1 : 0; quienes = L;
  salen([q >= 0 && !practica.bots ? trae(q, L[0], color(q), room.seats[q]?.traje ?? null) : trae(0, L[0]), trae(1, L[1], COLORES[q >= 0 && color(q) === COLORES[1] ? 0 : 1])]); limpia(); marcador([practica.bots ? "" : T("TÚ", "YOU"), practica.bots ? "" : T("Muñeco", "Dummy")], { solo: true }); calientaNuevos(); controles();
}
function practican(dt) { const p = practica; p.acum = Math.min(4, p.acum + dt * 60); while (p.acum >= 1) { p.acum--; const b = p.b, n = b.n + 1, q = []; p.antes = b.p.map((o) => [o.x, o.y]); if (p.bots) p.bots.forEach((f, i) => q.push({ n, i, ...f(b) })); else { for (const t of toca.splice(0)) q.push({ n, i: 0, ...t }); if (sucio) { q.push({ n, i: 0, ...C }); sucio = false; } } R.paso(b, q); } p.antes ??= p.b.p.map((o) => [o.x, o.y]); return p.b.p.map((o, i) => (Math.hypot(o.x - p.antes[i][0], o.y - p.antes[i][1]) > 1.6 ? [o.x, o.y] : [mix(p.antes[i][0], o.x, p.acum), mix(p.antes[i][1], o.y, p.acum)])); }
const prizes = (l) => (l ?? []).map((p) => hazlo("div", { className: "premio" }, ...(p.image ? [hazlo("img", { src: p.image, alt: "" })] : []), hazlo("span", { textContent: T("El 1.º se lleva: ", "1st place takes home: ") + p.name })));
function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error, me()]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes); if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(hazlo("div", { className: "premio", textContent: line })); wins.unshift(hazlo("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); } else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(hazlo("br"), line); else wins.push(hazlo("div", { className: "premio", textContent: line })); }
  const L = []; if (me() >= 0 && !room.error && !SOLO) { const dice = hazlo("div", { className: "premio dice" }), pon = () => dice.replaceChildren(hazlo("span", {}, hazlo("b", { textContent: `${R.PERSONAJES[OP.yo][EN ? "en" : "es"]}. ` }), `${R.PERSONAJES[OP.yo][EN ? "queEn" : "que"]}. `, T("Practica: pégale y luego desliza Ataque.", "Practice: hit it, then slide Attack."))); pon(); const fila = hazlo("div", { id: "prueba" }, ...R.QUIENES.map((q) => cara(q, () => { OP.yo = q; guarda(); [...fila.children].forEach((o) => o.classList.toggle("si", o.dataset.q === q)); pon(); practicando(); }))); fila.querySelector(`[data-q=${OP.yo}]`).classList.add("si"); L.push(fila, dice); }
  wait.replaceChildren(...wins, ...(room.error ? [hazlo("div", { className: "premio", textContent: room.error })] : []), ...L);
}
function cara(q, haz) { const b = hazlo("button", { className: "cara", type: "button", onclick: haz }, hazlo("img", { src: fotos[q], alt: R.PERSONAJES[q][EN ? "en" : "es"] }), hazlo("b", { textContent: R.PERSONAJES[q][EN ? "en" : "es"] })); b.dataset.q = q; return b; }

// ---------- Escoger peleador ----------
function escogen(v) {
  const caja = $("ellos"), mio = v.players[me()]; if (!caja.children.length) { caja.append(...R.QUIENES.map((q) => { const c = cara(q, () => { if (me() < 0 || SOLO) return; OP.yo = q; guarda(); audio.abrir(); audio.efecto("escoge"); navigator.vibrate?.(12); sala.jugada({ w: q }); }); c.append(hazlo("div", { className: "de" })); return c; })); if (mio && !mio.w && !SOLO) sala.jugada({ w: OP.yo, ok: 0 }); }
  for (const c of caja.children) { const q = c.dataset.q; c.classList.toggle("si", mio?.w === q); c.querySelector(".de").replaceChildren(...v.players.flatMap((p, i) => { if (p.w !== q) return []; const s = hazlo("span", { className: p.ok ? "ok" : "", textContent: dicen(i) }); s.style.setProperty("--c", color(i)); return [s]; })); }
  const s = $("suyo"); s.hidden = !mio?.w; if (mio?.w && s.dataset.q !== mio.w) { s.dataset.q = mio.w; s.replaceChildren(hazlo("h3", { textContent: R.PERSONAJES[mio.w][EN ? "en" : "es"] }), hazlo("p", { textContent: R.PERSONAJES[mio.w][EN ? "queEn" : "que"] }), ...especiales(mio.w).map((e, i) => hazlo("span", {}, hazlo("b", { textContent: `${DES[i]}: ` }), e))); } v.players.forEach((p, i) => p.w && p.ok && trae(i, p.w, color(i), room.seats[i]?.traje ?? null));
}

// ---------- La entrada: Marineford, quien recibe y tres jugadas de muestra hechas con las reglas de verdad ----------
const LECCION = [
  { de: 5500, dura: 3300, q: ["luffy", "ace"], pon: (b) => { Object.assign(b.p[0], { x: -1.3, f: 1 }); Object.assign(b.p[1], { x: 0.5, f: -1 }); }, guion: { 24: { k: "a" }, 37: { k: "a" }, 50: { k: "a" }, 92: { x: 10 }, 108: { x: 0 }, 112: { k: "a", d: "r" } }, es: "Cada golpe le sube su %", en: "Every hit raises their %" },
  { de: 8800, dura: 3200, q: ["luffy", "ace"], pon: (b) => { Object.assign(b.p[0], { x: 2, f: 1 }); Object.assign(b.p[1], { x: 4.4, f: -1, pct: 138 }); }, guion: { 20: { k: "a", d: "r", h: 1 }, 60: { h: 0 } }, es: "Mientras más %, más lejos vuela", en: "The higher the %, the farther they fly", es2: "Desliza Ataque para el golpe fuerte", en2: "Slide Attack for a smash" },
  { de: 12000, dura: 3500, q: ["mihawk", "luffy"], pon: (b) => { Object.assign(b.p[0], { x: 16.5, y: 2, pis: -1, e: "aire", f: -1, vx: 0.05, vy: 0.05 }); Object.assign(b.p[1], { x: 3, f: 1 }); }, guion: { 1: { x: -10 }, 30: { k: "j" }, 74: { k: "s", d: "u" } }, es: "¿Te caíste? ¡Regresa!", en: "Falling? Get back!", es2: "Brinco y luego Especial ▲", en2: "Jump, then Special ▲" },
]; let lec = null;
function muestra(u) {
  const i = LECCION.findIndex((l) => u >= l.de && u < l.de + l.dura); if (i < 0) return null; const l = LECCION[i], n = Math.floor((u - l.de) * 0.06);
  if (lec?.i !== i || n < lec.b.n) { const b = R.empieza(2, { munecos: [0, 1], quienes: l.q }); l.pon(b); lec = { i, b, c: { x: 0, y: 0, h: 0 }, antes: b.p.map((p) => [p.x, p.y]) }; tuyo = -1; quienes = l.q; salen(l.q.map((q) => trae(R.QUIENES.indexOf(q), q))); limpia(n - 8); marcador(l.q.map(() => ""), { solo: true }); encuadra(-1, { x: b.p[0].x + 1, y: 3, h: 10 }); }
  while (lec.b.n < n) { const m = lec.b.n + 1, g = l.guion[m], q = []; lec.antes = lec.b.p.map((p) => [p.x, p.y]); if (g) { lec.c = { x: g.x ?? lec.c.x, y: g.y ?? 0, h: g.h ?? lec.c.h }; q.push({ n: m, i: 0, ...lec.c, k: g.k, d: g.d }); } R.paso(lec.b, q); } const k = clamp((u - l.de) * 0.06 - n); return { b: lec.b, k, pos: lec.b.p.map((p, j) => (Math.hypot(p.x - lec.antes[j][0], p.y - lec.antes[j][1]) > 1.6 ? [p.x, p.y] : [mix(lec.antes[j][0], p.x, k), mix(lec.antes[j][1], p.y, k)])), l };
}
function intro(u, dt) {
  entra.pinta(u, { cine: LECCION[0].de, titulo: { de: 250, a: 2700, chico: T("La batalla de", "Battle of"), grande: "Marineford" }, fichas: [{ de: 3000, a: 5300, chico: T("El Buda de la Marina", "The Navy's Buddha"), grande: "Sengoku" }] });
  if (entra.pasa("campana", u, 200)) audio.efecto("campana"); if (entra.pasa("buda", u, 2800)) { entra.destello("#ffe9a0", 0.7); audio.efecto("trueno"); mundo.pone("happy", 2400, 1); } for (const [i, l] of LECCION.entries()) if (entra.pasa(`l${i}`, u, l.de)) entra.destello("#fff", 0.45);
  const m = muestra(u); if (m) return m; salen([]); say(""); const L = entra.libre, p = clamp(u / 2800), s = p * p * (3 - 2 * p); if (u < 2800) encuadra(-1, { x: mix(-9, 0, s), y: mix(9, 6, s), h: mix(30, 19, s), w: 30, L }); else encuadra(-1, { x: 0, y: 12.2, z: -17, h: mix(14, 10.5, clamp((u - 2800) / 2400)), w: 9, tilt: 0.02, L }); return null;
}

// ---------- Podio ----------
/** Quien gana al centro, arriba de su piedra; los demás a los lados. */
const PODIO = [[0, 1], [-2.7, 0], [2.7, 0], [-5.4, 0]];
let podio = null; const sacados = (n) => T(`sacó a ${n}`, `${n} ${n === 1 ? "KO" : "KOs"}`);
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank || podio) return; const b = room.stakes?.berries ?? [], own = rank.find((p) => p.seat === me()), won = rank[0], list = hazlo("div", { id: "lista" });
  for (const p of rank) { const s = room.seats[p.seat], row = hazlo("div", { className: `row${p.seat === me() ? " me" : ""}` }, hazlo("em", { textContent: p.place }), s.avatar ? hazlo("img", { src: s.avatar, alt: "" }) : hazlo("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), hazlo("small", { textContent: [sacados(p.score), b[p.place - 1] ? `+${b[p.place - 1]} ฿` : ""].filter(Boolean).join(" · ") })); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = prizes(room.stakes?.prizes); win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const q = [...(room.view?.b?.p ?? [])].sort((x, y) => y.hizo - x.hizo)[0];
  $("panel").replaceChildren(hazlo("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), list, ...(q?.hizo > 30 ? [hazlo("div", { className: "malvado" }, hazlo("span", { textContent: T("💥 Quien pegó más:", "💥 Dealt the most:") }), hazlo("b", { textContent: `${arroba(q.i)} · ${Math.round(q.hizo)} %` }))] : []), ...win, ...(MIRA ? [] : [DEMO ? hazlo("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : hazlo("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  ended = true; controles(); menu(false); for (const id of ["escoge", "espera", "big", "combo", "say", "pausa"]) $(id).hidden = true; $("panel").hidden = false; document.body.classList.add("podio"); entra.destello("#fff3c4", 0.7); fondo.visible = false;
  const v = room.view, fake = R.empieza(v.players.length, { munecos: [0], quienes: v.players.map((p) => p.w ?? "luffy") }); salen(deSala({ players: fake.p.map((p) => ({ w: p.q })) })); quienes = fake.p.map((p) => p.q); tuyo = me(); limpia(); fichasDe = ""; marcador(room.seats.slice(0, fake.p.length).map((_, i) => dicen(i)), { solo: true }); tags.forEach((t) => t.e.classList.add("solo"));
  podio = { b: fake, pos: [], extra: [], n: rank.length }; rank.forEach((p, k) => { podio.pos[p.seat] = PODIO[k]; fake.p[p.seat].f = k === 2 ? -1 : 1; podio.extra[p.seat] = { e: "piso", anima: k === 0 ? "cheer" : k === rank.length - 1 ? "sit" : "wave", cara: k === 0 ? "happy" : k === rank.length - 1 ? "cry" : "open" }; }); encuadra(-1, { x: 0, y: 2.6, h: 12 });
  const piedra = new THREE.Group(); pon(piedra, new THREE.BoxGeometry(2.1, 1, 1.8), "#8d97ab", 0.06).position.y = 0.5; pon(piedra, new THREE.BoxGeometry(2.14, 0.16, 1.84), "#e9b83f", 0).position.y = 0.9; scene.add(piedra);
  audio.ponte("calma"); audio.volumen(0.12); audio.efecto("gana"); mundo.pone("happy", 9000, 1); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) * 2 - 2, 3.4, 1.2), 26, CONFETI, { up: 5, spread: 3.4, size: 0.4, life: 1.6 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000); if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que llega de la sala ----------
let mios = [], miQ = 0, reloj = 0, finVisto = false, countdown = 0, musica = "";
const donde = () => E.b.p.map((p) => [p.x, p.y, p.e, p.hs]);
/** Se corrigió algo: en vez de brincar, cada quien se recorre en un momentito a donde de verdad iba. */
const suaviza = (a) => { if (!a) return; E.b.p.forEach((p, i) => { const [x, y, e] = a[i], dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy); if (d < 0.001 || d > 4 || (p.e !== e && [p.e, e].some((s) => ["fuera", "espera", "orilla"].includes(s)))) return; const o = (off[i] ??= [0, 0]); o[0] += dx; o[1] += dy; }); };
function deLaSala(v) { const yo = me(); if (yo >= 0) { const q = v.players[yo].q; miQ = Math.max(miQ, q); mios = mios.filter((e) => e.s > q); } if (!v.b) return; const a = E.b && v.phase === "play" ? donde() : null; E.base(v.b, [...v.q, ...mios]); suaviza(a); }
/** Llegó solo lo que tocó alguien. */
function pedacito(e) { if (!playing() || room.view.phase !== "play" || !E.b) return; if (e.i === me()) { const m = mios.find((o) => o.s === e.s); if (m) m.n = e.n; } const a = donde(); if (E.mete(e)) suaviza(a); }
function estado(m) {
  const before = room; room = m; if (!crew) return;
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  if (!playing()) { if (before && before !== m) m.seats.forEach((s, i) => s.here && before.seats[i]?.here === false && audio.efecto("entra")); $("espera").hidden = false; waiting(); const k = JSON.stringify([me(), m.seats[me()]?.color, m.seats[me()]?.traje]); if (!practica || practica.k !== k) { practicando(); practica.k = k; } return; }
  if (practica) { practica = null; toca = []; sucio = false; limpia(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto || Boolean(room.pausedAt) === $("pausa").hidden) { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; audio.volumen(paused() ? 0.06 : 0.3); todoSuelto(); toca = []; sucio = true; }
  if (v.phase !== faseVista) { const a = faseVista; faseVista = v.phase; fase(v, a); } deLaSala(v); if (v.phase === "escoge") escogen(v); controles();
}
function fase(v, antes) {
  $("escoge").hidden = v.phase !== "escoge"; countdown = 9; if (v.phase !== "escoge") $("ellos").replaceChildren(); if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); } else entra.fuera();
  if (v.phase === "escoge") { salen([]); limpia(); say(""); marcador([], { solo: true }); }
  if (["listos", "play", "fin", "over"].includes(v.phase) && !podio && v.b && quienes !== v) { tuyo = me(); const L = deSala(v); if (salen(L) || antes === "" || antes === "listos" || antes === "escoge") { quienes = v.players.map((p) => p.w); if (antes !== "listos") { limpia(v.b.n); cam.h = 15; } const n = v.players.map((_, i) => dicen(i)); marcador(n); Promise.all(L.map((h) => h.lista)).then(() => { fichasDe = ""; if (!ended) marcador(n); calientaNuevos(); }); } say(""); }
  if (v.phase === "play" && antes !== "play") { reloj = 0; if (antes === "listos") { big(T("¡A pelear!", "Fight!"), "", 1000); audio.efecto("ya"); } }
  if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); }
}
/** Lo que toqué se va a la sala y se cuenta aquí de una vez. */
let ultimo = 0; function juego(n) { const yo = me(); if (yo < 0 || SOLO) return void (toca = []); const L = toca.splice(0); if (!L.length && sucio && n - ultimo >= 2) L.push({ ...C }); if (!L.length) return; if (paused()) { toca = []; return; } sucio = sucio && L.length && L.at(-1).x === C.x && L.at(-1).y === C.y && L.at(-1).h === C.h ? false : sucio; ultimo = n; for (const t of L) { const e = { n, i: yo, s: ++miQ, x: t.x, y: t.y, h: t.h, ...(t.k ? { k: t.k } : {}), ...(t.d ? { d: t.d } : {}), ...(t.c ? { c: 1 } : {}) }; mios.push(e); E.mete(e); sala.jugada({ q: e.s, n, x: t.x, y: t.y, h: t.h, k: t.k, d: t.d ?? undefined, c: t.c }); } }
function enLinea(v, dt) {
  if (v.phase === "play") { const t = (real() - v.t0) / R.CUADRO; reloj += paused() ? 0 : dt * 60; const e = t - reloj; if (Math.abs(e) > 12) reloj = t; else reloj += e * Math.min(1, dt * 4); if (!E.b.fin) { const n = Math.floor(reloj); if (n > E.b.n) { juego(E.b.n + 1); E.hasta(n); } } }
  const b = E.b, k = b.fin || Math.floor(reloj) > b.n || v.phase !== "play" ? 1 : Math.floor(reloj) < b.n ? 1 : clamp(reloj - Math.floor(reloj)), baja = Math.exp(-dt * 13); off.forEach((o) => { o[0] *= baja; o[1] *= baja; });
  return { b, k, pos: b.p.map((p, i) => { const a = E.antes[i] ?? [p.x, p.y], o = off[i] ?? [0, 0]; return Math.hypot(p.x - a[0], p.y - a[1]) > 1.6 ? [p.x, p.y] : [mix(a[0], p.x, k) + o[0], mix(a[1], p.y, k) + o[1]]; }) };
}

// ---------- Cada cuadro ----------
let last = 0;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; if (!room || !mundo) return; const congela = Boolean(room.pausedAt) && !podio; let F = null, budaVe = true; const v = playing() ? room.view : null;
  if (podio) { const wide = !parada(), p = $("panel"), L = { top: 0, bottom: wide ? 0 : p.offsetHeight, left: 0, right: wide ? p.offsetWidth : 0 }; encuadra(dt, { x: [0, -1, 0, -1.3][podio.n - 1], y: 3.2, h: 10, w: [5, 8, 9.4, 12.6][podio.n - 1], k: 4, L }); dibuja(podio.b, podio.pos, 1, dt, podio.extra); podio.b.p.forEach((_, i) => { const e = tags[i]?.e; if (!e) return; const [x, y] = enPantalla(podio.pos[i][0], podio.pos[i][1] + 2.75), r = enPodio(e, x, y - 14); if (r) e.style.transform = `translate(${r[0]}px,${r[1]}px) translate(-50%,0)`; }); podio.b.n++; }
  else if (!v) { if (practica) { const pos = practican(dt); F = { b: practica.b, pos, k: practica.acum }; } }
  else if (v.phase === "intro") { const t = real(), u = entra.va(v, t, R.INTRO); if (u !== null) { F = intro(u, congela ? 0 : dt); if (F) say(T(F.l.es, F.l.en), F.l.es2 ? T(F.l.es2, F.l.en2) : "", true); else if (u >= LECCION[0].de) say(T("¡A escoger peleador!", "Pick your fighter!"), "", true); } }
  else if (v.phase === "escoge") { const s = Math.max(0, Math.ceil((v.until - real()) / 1000)), h = $("escoge").firstElementChild, x = me() >= 0 ? T("Escoge tu peleador", "Pick your fighter") : T("Escogen su peleador", "Picking their fighters"); if (h.dataset.s !== `${s}`) { h.dataset.s = s; h.replaceChildren(`${x} `, hazlo("em", { textContent: s })); if (s <= 3 && s > 0) audio.efecto("cuenta"); } encuadra(dt, { x: 0, y: 9.5, z: -10, h: 20, w: 14, k: 2, kz: 2, L: { top: 0, bottom: 0, left: 0, right: 0 } }); }
  else if (E.b) { if (v.phase === "listos") { const s = Math.ceil((v.until - real()) / 1000); if (s !== countdown && s > 0 && s <= 3) { countdown = s; big(String(s), "", 900); audio.efecto("cuenta"); } } else if (v.phase === "play" && !room.pausedAt && real() < v.wait) { const s = Math.ceil((v.wait - real()) / 1000); if (s !== countdown) { countdown = s; big(String(s), T("¡Seguimos!", "Back to it!"), 900); audio.efecto("cuenta"); } } else if (quieto && !room.pausedAt) { quieto = false; countdown = 9; audio.volumen(0.3); sucio = true; }
    F = enLinea(v, congela ? 0 : dt); const b = F.b; if (v.phase === "play") { const m = b.sub || b.p.some((p) => p.v === 1) ? "casi" : "juego"; if (musica !== m && !b.fin) audio.ponte((musica = m)); }
    if (b.fin && (v.phase !== "play" || b.n - b.fin.n > 16) && !finVisto) { finVisto = true; controles(); const g = b.fin.gana; audio.ponte("nada"); musica = ""; audio.efecto("gana"); mundo.pone("happy", 5000, 1); clearTimeout(bigT); setTimeout(() => !ended && big(g === me() ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(g)}!`, `${arroba(g)} wins!`), "", 0), 700); for (let k = 0; k < 4; k++) setTimeout(() => !ended && brillos(V(b.p[g].x, b.p[g].y + 3, 1), 24, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.5 }), 700 + k * 420); }
    if (b.fin && finVisto) F.extra = { [b.fin.gana]: { e: "piso", hs: 0, vx: 0, anima: "cheer", cara: "happy" } }; else if (b.fin) b.n++;
  }
  if (F) { const d = congela ? 0 : dt; novedades(F.b); camara(d || 0.0001, F.b, F.pos); dibuja(F.b, F.pos, F.k, d, F.extra); letras(now, F.b, F.pos, { simple: Boolean(lec) && v?.phase === "intro" }); if (!F.b.fin && !$("botones").hidden) botonesVe(); } else if (!podio) { fondo.visible = false; for (let i = 0; i < 4; i++) mundo.fuego(i, 0, 0, false, 0); if (v?.phase !== "intro") tags.forEach((t) => (t.e.hidden = true)); }
  mundo.mueve(congela ? 0 : dt, budaVe); mueveDibujos(congela ? 0 : dt); stage.pintar(congela ? 0 : dt);
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!MIRA) pantalla({ T, caja: $("pantalla") });
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** En este aparato, sin internet: las mismas reglas de la sala y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = MIRA ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => setTimeout(f, lag ? lag / 2 + Math.random() * lag * 0.2 : 0), names = (HASH.get("a") ?? "@tu,@roy").split(",").slice(0, R.MAX), copia = (x) => JSON.parse(JSON.stringify(x)), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, vidas: Number(HASH.get("vidas")) || undefined, dura: Number(HASH.get("dura")) || undefined }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { const t = Math.round(hora()); if (m.pausedAt || !R.move(s, i, d, t)) return false; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); return true; }; globalThis.__s = s;
  let solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, copia(d))), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => { if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (any) send(); solos(s, t, entraJ); }, 16);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(grad, AVATAR); progress(50); await Promise.race([Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), new Promise((f) => setTimeout(f, 4000))]).catch(() => {}); progress(58);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); mundo = await crearMundo({ stage, crew, toon, linea, lienzo }); jefe = mundo.jefe; progress(68); for (const [i, q] of R.QUIENES.entries()) { fotos[q] = (await trae(i, q).lista).foto; progress(70 + (i * 28) / R.QUIENES.length); }
    acomoda(); base = crearPalanca({ nodo: $("palanca"), R: RP, casa: () => casa, sirve: puedo, cambia: () => { if (teclas.size) return; const l = Math.hypot(base.dx, base.dy), k = l > RP ? 1 / l : 1 / RP, x = nums(base.dx * k), y = nums(-base.dy * k), a = Math.abs(x) < 2 ? 0 : x, z = Math.abs(y) < 2 ? 0 : y; if (a === C.x && z === C.y) return; C.x = a; C.y = z; manda(); }, suelto: todoSuelto }); base.reposo();
    if (DEMO) demo(); else estado(room); await calientaNuevos(); requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get E() { return E; }, get elenco() { return elenco; }, get practica() { return practica; }, get mundo() { return mundo; }, get mios() { return mios; }, stage, R, C, cam, trae, menu, /** Un cuadro a mano, para revisar cómo se ve cada golpe. */ cuadro(b) { novedades(b); dibuja(b, b.p.map((p) => [p.x, p.y]), 1, 1 / 60); mundo.mueve(1 / 60, true); mueveDibujos(1 / 60); stage.pintar(1 / 60); }, limpia, hora: () => real(), set ritmo(k) { hora(); ritmo = k; } };
