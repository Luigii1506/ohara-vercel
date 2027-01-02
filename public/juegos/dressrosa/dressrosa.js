// «Escondidos en Dressrosa»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en dressrosa-reglas.js; el pueblo, en mapa.js; la conexión, en ../motor/sala.js.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&yo=2][&ver=1][&solo=1][&d=2][&dura=60][&quietos=1][&mapa=0][&lag=160][&bucle=1][&ya=1][&espera=1][&seed=7][&fps=1][&sigue=2][&a=@uno,@dos,…]   en este aparato, sin guardar nada
// Buscas en primera persona; escondido te ves desde atrás. Dedo izquierdo camina, el derecho mueve la vista en cualquier parte de la pantalla. Siempre acostado (../motor/acostado.js).
// Tu cuerpo se mueve aquí, al instante, y se le avisa a la sala dónde quedó; a los demás se les ve `DEMORA` ms atrás, sin tirones.
// NADIE sabe quién es qué: los disfrazados llegan como objetos con un número (`cosas`), iguales a los de verdad. No enseñar nunca cuál es de alguien, ni en OBS (lo ve el chat y lo puede ver quien busca), salvo que el dueño escoja seguir a esa persona: Studio se lo avisa.
import * as THREE from "three";
import { calm, crearEscena } from "../motor/escena.js";
import { AVATAR, COLORES, cargar } from "../motor/avatar.js";
import { TRAJES } from "../motor/ropa.js";
import { crearMira } from "../motor/mira.js";
import { avisos, entrar } from "../motor/sala.js";
import { noCargo } from "../motor/carga.js";
import { crearSigue } from "../motor/sigue.js";
import { crearDirector } from "../motor/director.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { crearMundo } from "./mundo.js";
import { crearBots } from "./dressrosa-bot.js";
import { LISTA, TIPOS } from "./tipos.js";
import * as R from "./dressrosa-reglas.js";
import * as S from "./sonidos.js";
import { ALTO, CAJAS, CHICO, FUENTE, RADIO, mueve, rayo, rejilla, seVe, zonaDe } from "./mapa.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.has("obs"), DEMO = !TOKEN, SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es), tipo = (k) => (EN ? TIPOS[LISTA[k]].en : TIPOS[LISTA[k]].es), lugarDe = (p) => { const z = zonaDe(p); return z ? (EN ? z.en : z.es) : ""; };
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const PI = Math.PI, TAU = PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; }, dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.4, a.z - b.z), ms = () => performance.now();
const OJOS = 1.62, DEMORA = 150, MANDA = 90, CONFETI = ["#ffc53a", "#fff6e2", "#6fd3cb", "#ff9c6a"];

// ---------- Escena y controles ----------
const canvas = $("c"), stage = crearEscena(canvas), { scene, camera, renderer } = stage; camera.near = 0.07; scene.add(camera);
let sens = 1; try { sens = Number(localStorage.getItem("ohara-mira-sens")) || 1; } catch { /* sin guardar */ } const pide = {};
const mira = crearMira({ caja: $("caja"), palanca: $("palanca"), sirve: () => activo(), aprieta: (b) => { if (!b) return; pide[b] = ms(); $(b)?.classList.add("ap"); }, suelta: (b) => $(b)?.classList.remove("ap"), teclas: { Space: "brinca", KeyE: "uno", KeyR: "gira", Enter: "uno" } });
/** ¿Se acaba de apretar? Un toque de hace poquito todavía cuenta. */
const pidio = (b, hace = 180) => { if (pide[b] && ms() - pide[b] < hace) { pide[b] = 0; return true; } return false; };
let dpr = Math.min(devicePixelRatio || 1, mira.tactil ? 1.75 : 2), lento = 0;
function encuadra() { const s = renderer.getSize(new THREE.Vector2()); if (s.x !== mira.W || s.y !== mira.H || renderer.getPixelRatio() !== dpr) { renderer.setPixelRatio(dpr); renderer.setSize(mira.W, mira.H, false); } camera.aspect = mira.W / mira.H; }

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), base = null, crew = null, mundo = null, ended = false, quieto = false, seenPhase = "", seenRonda = -1, seenMapa = "", qn = 0, vistoN = 0, vivo = false;
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => Boolean(room && (room.status === "playing" || room.status === "done") && room.view), now = () => real(), arroba = (i) => room.seats[i]?.name ?? "", color = (i) => COLORES[(room.seats[i]?.color ?? i) % COLORES.length];
/** Mi jugador · lo que me toca hacer ahorita. */
const mio = () => base?.players[me()] ?? null;
/** A quién sigue la cámara de quien solo mira. `elegido` = la persona ESCONDIDA que escogió el dueño para OBS, si la sala ya manda lo que ella ve (−1 = nadie). */
const lente = crearSigue({ alto: false, llave: (k) => sala?.camara?.(k) }), rastroDe = (i) => { const p = base.players[i]; return rastros.get(R.oculto(p) && p.k !== null ? `o${p.o}` : i); };
const elegido = () => { const i = base && me() < 0 ? lente.lugar(room.seats) : -1, p = base?.players[i]; return p && R.oculto(p) && p.x !== null && rastroDe(i) ? i : -1; };
const modo = () => { if (!room || !crew) return "nada"; if (ended) return "podio"; if (!playing()) return me() >= 0 && !OBS ? "ensayo" : "vuelo"; const v = base; if (!v || v.phase === "intro") return "intro"; if (v.phase === "corte" || v.phase === "fin" || v.phase === "over") return "corte"; const p = mio(); if (!p) return v.phase === "esconde" && elegido() < 0 ? "vuelo" : "mira"; if (R.oculto(p)) return "esconde"; return v.phase === "esconde" ? "ciego" : "busca"; };
const activo = () => { const m = modo(); return !SOLO && !paused() && (m === "ensayo" || m === "esconde" || m === "busca"); };
let objetos = [], grid = () => [], cosas = [], corridas = 0;
/** Por dónde van los demás: lo que llegó, con su hora, para pintarlo un poquito atrás y parejo. */
const rastros = new Map();
function llega(k, p, corta = false) { let r = rastros.get(k); if (!r || corta) rastros.set(k, (r = { buf: [], x: p.x, y: p.y, z: p.z, g: p.g, a: p.a ?? 0, m: 0, salto: 0, paso: 0, v: 0 })); const u = r.buf.at(-1), t = now(); if (u && u.x === p.x && u.y === p.y && u.z === p.z && u.g === p.g && u.m === p.m) return r; if (u && t - u.t > 260) r.buf.push({ ...u, t: t - 100 }); r.buf.push({ t, x: p.x, y: p.y, z: p.z, g: p.g, a: p.a ?? 0, m: p.m ?? 0 }); if (r.buf.length > 30) r.buf.shift(); return r; }
function anda(r, t, dt) {
  const b = r.buf; while (b.length > 1 && b[1].t <= t) b.shift(); const p = b[0], q = b[1], x0 = r.x, z0 = r.z; if (!p) return r; const k = q ? clamp((t - p.t) / Math.max(1, q.t - p.t)) : 0, lejos = q && Math.hypot(q.x - p.x, q.z - p.z) > 4; r.x = q && !lejos ? mix(p.x, q.x, k) : p.x; r.y = q && !lejos ? mix(p.y, q.y, k) : p.y; r.z = q && !lejos ? mix(p.z, q.z, k) : p.z; r.g = q ? corre(p.g / 100, q.g / 100, k) * 100 : p.g; r.a = q ? mix(p.a, q.a, k) : p.a; r.m = (q ?? p).m;
  const v = Math.hypot(r.x - x0, r.z - z0) / Math.max(dt, 1e-3); r.v += (Math.min(v, 9) - r.v) * Math.min(1, dt * 12); return r;
}
const yo = { x: 6.8, y: 0, z: 0, vy: 0, piso: true, giro: PI / 2, alza: 0, k: null, cara: -PI / 2, anda: 0, girado: 0, salto: 0, brinca: 0, ladea: 0, pasos: 0, c: -1, pend: null, mando: 0, ult: "", toco: 0, tocado: null };
const medida = (k) => (k === null ? { r: RADIO, h: ALTO } : TIPOS[LISTA[k]]);

// ---------- La gente: gladiador → juguete; y quien busca, Sugar ----------
let asientos = [], sugars = [], sugarDe = [], tags = [], tags2 = [], filas = [];
const hazGente = (c, ropa, traje) => { const g = crew.crear({ color: c, ropa, traje }); g.root.visible = false; scene.add(g.root); g.gi = 0; return g; };
function seats() {
  const key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me(); if (seats.key === key) return; seats.key = key; for (const a of asientos) scene.remove(a.gente.root, a.juguete.root); $("tags").replaceChildren(); $("gente").replaceChildren(); asientos = []; tags = []; tags2 = []; filas = [];
  room.seats.forEach((s, i) => {
    const c = color(i), own = i === me(); asientos.push({ gente: hazGente(c, TRAJES.gladiador.ropa, s.traje), juguete: hazGente(c, TRAJES.juguete.ropa, s.traje), busca: s.traje ? hazGente(c, TRAJES.sugar.ropa, s.traje) : null }); const t = el("div", { className: `tag${own ? " me" : ""}`, hidden: true }, nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t); if (me() < 0) { const b = t.cloneNode(true); $("tags").append(b); tags2.push(b); }
    const f = el("div", { className: `fila${own ? " me" : ""}` }, el("i"), nombre(s.name), el("small"), el("em", { textContent: "0" })); f.style.setProperty("--c", c); $("gente").append(f); filas.push(f);
  }); $("gente").className = `hud m${room.seats.length}`; for (const g of sugars.splice(2)) scene.remove(g.root); if (!sugars.length) sugars = [0, 1].map(() => hazGente(COLORES[1], TRAJES.sugar.ropa)); sugars.push(...asientos.flatMap((a) => a.busca ?? [])); // las dos Sugar y, después, quien busca con su propio traje
}
/** Con cuál muñeca sale ese lugar ahorita (null = está disfrazado o no se sabe dónde anda). */
function muneca(i) { const p = base.players[i]; if (p.rol === "busca") return asientos[i].busca ?? sugars[Math.max(0, (base.turnos[base.ronda] ?? []).indexOf(i)) % 2]; if (p.rol === "ayuda") return asientos[i].juguete; return p.k === null && p.x !== null ? asientos[i].gente : null; }
// La mano de quien busca, en primera persona
const mano = new THREE.Group(); function hazMano() { const t = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: stage.grad }), ink = new THREE.MeshBasicMaterial({ color: "#1d1418", side: THREE.BackSide }); ink.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed += normalize(normal) * .007;"); };
  const pon = (g, c) => { const m = new THREE.Mesh(g, t(c)); m.add(new THREE.Mesh(g, ink)); mano.add(m); return m; }, cap = (r, l, x, y, z, rx = 0, rz = 0) => new THREE.CapsuleGeometry(r, l, 6, 14).rotateX(rx).rotateZ(rz).translate(x, y, z);
  pon(new THREE.CylinderGeometry(0.052, 0.068, 0.34, 18).rotateX(-PI / 2).translate(0, 0, 0.27), "#fffaf2"); pon(new THREE.TorusGeometry(0.066, 0.02, 8, 20).translate(0, 0, 0.13), "#ffffff"); mano.manga = pon(new THREE.CylinderGeometry(0.07, 0.1, 0.24, 18).rotateX(-PI / 2).translate(0, 0, 0.34), "#2f7fe0"); pon(new THREE.SphereGeometry(0.082, 18, 14).scale(1, 0.72, 1.1).translate(0, 0, 0.02), "#fffaf2");
  for (const [x, l, y] of [[-0.052, 0.075, 0.004], [-0.018, 0.095, 0.012], [0.018, 0.09, 0.012], [0.052, 0.068, 0.004]]) pon(cap(0.021, l, x * 1.1, y, -0.09 - l * 0.28, -PI / 2, 0), "#fffaf2"); pon(cap(0.023, 0.06, -0.092, 0.012, -0.015, -PI / 2 + 0.2, 0.55), "#fffaf2"); mano.traverse((o) => (o.frustumCulled = false)); camera.add(mano); mano.visible = false; }

// ---------- Textos ----------
let diceHasta = 0, notaHasta = 0;
function dice(a, b = "", seg = 2.6) { $("dice").replaceChildren(a, ...(b ? [el("small", { textContent: b })] : [])); $("dice").classList.remove("no"); diceHasta = seg ? ms() + seg * 1000 : Infinity; }
function nota(t, seg = 1.4, c = "#fff6e2", b = "") { const n = $("nota"); n.replaceChildren(t, ...(b ? [el("small", { textContent: b })] : [])); n.style.color = c; n.hidden = false; n.classList.remove("ya"); void n.offsetWidth; n.classList.add("ya"); $("dice").classList.add("no"); diceHasta = 0; notaHasta = ms() + seg * 1000; }
const calla = () => { diceHasta = notaHasta = 0; $("dice").classList.add("no"); $("nota").hidden = true; };
const pon = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const MANO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 12V6.500a1.500 1.500 0 0 1 3 0V11m0-5.500V4.500a1.500 1.500 0 0 1 3 0V11m0-5a1.500 1.500 0 0 1 3 0v6m0-3.500a1.500 1.500 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.500a6 6 0 0 1-4.800-2.400L4.500 14.500a1.500 1.500 0 0 1 2.300-1.900L8 14"/></svg>', CAMBIA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10"/></svg>';
let botonK = ""; function botonUno(caza, o, sin) { const t = caza ? T("Tocar", "Touch") : o ? tipo(o.kn) : sin, k = `${caza}${t}${Boolean(o)}`; if (k === botonK) return; botonK = k; $("uno").innerHTML = (caza ? MANO : CAMBIA) + `<span style="font-size:${t.length > 8 ? 13 : 17}px;max-width:88px">${t}</span>`; $("uno").classList.toggle("quieto", !caza && !o); $("uno").style.background = !caza && o ? "#1f8f5ae6" : ""; }
/** Puntos que saltan en medio. */
function pop(t, oro = false) { const p = el("b", { className: `pop${oro ? " oro" : ""}`, textContent: t }); $("pops").append(p); setTimeout(() => p.remove(), 1300); }

// ---------- Oír ----------
const oreja = () => { const m = modo(); return m === "esconde" || m === "ensayo" || m === "busca" ? yo : { x: camera.position.x, y: camera.position.y - 1.6, z: camera.position.z, giro: Math.atan2(-miraA.x, -miraA.z) }; }, miraA = new THREE.Vector3(0, 0, -1);
function suena(n, p, f = 1, k = 1) { if (!vivo) return; const o = oreja(); S.efecto(n, clamp(1.25 - dist(o, p) / 26, 0, 1) * k, f, p === o ? 0 : ((p.x - o.x) * Math.cos(o.giro) - (p.z - o.z) * Math.sin(o.giro)) / Math.max(1.5, Math.hypot(p.x - o.x, p.z - o.z))); }
/**
 * Los silbidos que se ven: ondas sobre la ZONA de donde salió y qué tan lejos está; si no cabe en la pantalla, una flecha hacia ese lado (dueño 2026-12-30: el arco amarillo de antes «casi no se entiende»). El
 * círculo es una zona de `R.ZONA` metros: la persona está en cualquier parte de adentro, nunca justo en medio (la sala movió el centro).
 */
let ondas = []; const DURA_ONDA = 3200, v3 = new THREE.Vector3(), FLECHA = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 3v18L4 12z"/></svg>', FLECHA2 = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 3v18l15-9z"/></svg>', NOTA = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 3v11.300A4 4 0 1 0 12 18V8h7V3z"/></svg>';
function onda(p) { if (ondas.some((o) => ms() - o.t < 2600 && dist(o, p) < 5)) return; ondas.push({ ...p, t: ms(), e: [], dice: [], w: [] }); }
const medios = [0, 1].map(() => el("div", { className: "medio" })); $("silbo").append(...medios); // lo que se ve en cada mitad del stream (normalmente, solo la primera: toda la pantalla)
const sinOndas = () => { ondas = []; for (const d of medios) d.replaceChildren(); };
/** `de` = desde dónde se mide (quien busca); null = la entrada, que solo enseña cómo se ven. */
function pintaOndas(de, q = null, n = 0) {
  if (!ondas.length) return; const t = ms(), W = q?.w ?? mira.W, H = q?.h ?? mira.H, puestas = [], alto = OBS ? 44 : 38; Object.assign(medios[n].style, q ? { left: `${q.x}px`, top: `${q.y}px`, width: `${W}px`, height: `${H}px` } : { left: 0, top: 0, width: "100%", height: "100%" }); ondas = ondas.filter((o) => t - o.t < DURA_ONDA || o.e.forEach((e) => e?.remove()));
  const pegada = q && de ? ondas.reduce((a, b) => (dist(de, b) < dist(de, a) ? b : a), ondas[0]) : null; // con dos cámaras, solo la más cercana a cada quien trae letrero: las demás se ven en el mapa
  for (const o of ondas) {
    if (!o.e[n]) { o.e[n] = el("div", { className: "onda" }, el("i"), el("i"), el("i"), el("b")); medios[n].append(o.e[n]); } const E = o.e[n];
    E.classList.toggle("no", t - o.t > DURA_ONDA - 320); v3.set(o.x, o.y + 0.9, o.z).applyMatrix4(camera.matrixWorldInverse); const z = -v3.z, tan = Math.tan((camera.fov * PI) / 360), sx = z > 0.3 ? v3.x / (z * tan * camera.aspect) : 9, sy = z > 0.3 ? v3.y / (z * tan) : 0, d = de ? dist(de, o) : 0, junto = de && d < R.ZONA, dentro = junto || (z > 0.3 && Math.abs(sx) < 0.78), der = v3.x > 0;
    let x = junto ? W / 2 : dentro ? ((sx + 1) / 2) * W : W / 2 + (der ? 1 : -1) * Math.min(W * 0.34, W / 2 - 84); const y = junto ? H * 0.6 : dentro ? clamp(((1 - sy) / 2) * H, q ? 60 : 104, H - (q ? 76 : 120)) : H * 0.46;
    const piso = de ? o.y - de.y : 0, texto = !de ? T("¡Fiu-fiu!", "Tweet!") : junto ? T("Estás en la zona", "You're in the zone") : `${!dentro && z < 0 && -z > Math.abs(v3.x) ? T("atrás · ", "behind · ") : ""}${T("unos ", "about ")}${Math.max(1, Math.round(d / 5)) * 5} m${piso > 2.2 ? T(" · arriba", " · upstairs") : piso < -2.2 ? T(" · abajo", " · below") : ""}`, clave = `${texto}${dentro}${der}`; if (clave !== o.dice[n]) { o.dice[n] = clave; E.lastChild.innerHTML = !dentro && der ? `<span>${texto}</span>${FLECHA2}` : `${dentro ? NOTA : FLECHA}<span>${texto}</span>`; o.w[n] = E.lastChild.offsetWidth; }
    const r = junto ? H * 0.4 : clamp((R.ZONA / Math.max(1, z) / tan) * (H / 2), 52, H * 0.4), w = o.w[n] || 90; if (!dentro) x = clamp(x, w / 2 + 12, W - w / 2 - 12); if (q && o !== pegada) { E.style.setProperty("--at", `translate(${x}px,${y}px)`); E.style.setProperty("--r", `${r}px`); E.hidden = !dentro; E.lastChild.hidden = true; E.classList.toggle("lado", !dentro); continue; } E.hidden = E.lastChild.hidden = false; let ly = dentro && de && !junto ? Math.max(y - r - 4, q ? (q.y ? 34 : 92) : OBS ? 205 : 128) : y; while (puestas.some((q) => Math.abs(q[0] - x) < (q[2] + w) / 2 + 6 && Math.abs(q[1] - ly) < alto)) ly += alto; puestas.push([x, ly, w]);
    E.style.setProperty("--at", `translate(${x}px,${y}px)`); E.style.setProperty("--r", `${r}px`); E.style.setProperty("--sube", `${ly - y}px`); E.classList.toggle("lado", !dentro);
  }
}
/** El corazón de quien busca: qué tan cerca hay alguien (`R.cerca`). Lo usan quien busca y OBS cuando va atrás de alguien que busca. */
const nivel = (de, era) => { if (!de || base?.phase !== "busca" || quieto) return 0; let d = 99; for (const c of cosas) d = Math.min(d, dist(c, de)); base.players.forEach((p, i) => { const r = rastros.get(i); if (R.oculto(p) && p.k === null && r) d = Math.min(d, dist(r, de)); }); return R.cerca(base.level, d, era); };
let cercaN = 0, cercaT = 0; const LATE = [0, 1050, 740, 470];
function corazon(de, t) {
  const n = nivel(de, cercaN);
  if (n !== cercaN) { cercaN = n; const e = $("cerca"); e.hidden = !n; e.dataset.n = n; e.style.setProperty("--v", `${LATE[n]}ms`); if (n) e.lastElementChild.textContent = [T("Hay alguien por aquí", "Someone's around here"), T("¡Cerca!", "Close!"), T("¡Muy cerca!", "Very close!")][n - 1]; } if (n && t - cercaT > LATE[n]) { cercaT = t; S.efecto("late", [0, 0.35, 0.55, 0.8][n]); }
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const antes = room; room = m; if (!crew) return; seats(); if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is still saved.")); }
  if (antes?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your spot to someone else. Your turn is still saved.")); }
  if (!playing()) { base = null; if (seenMapa !== `ensayo${R.topeDe(m.mapa, m.seats.length)}`) { seenMapa = `ensayo${R.topeDe(m.mapa, m.seats.length)}`; ronda(0, R.topeDe(m.mapa, m.seats.length)); Object.assign(yo, { x: 6.8, y: 0, z: 0, vy: 0, k: null, giro: PI / 2, cara: -PI / 2, c: -1 }); S.ponte(OBS ? "nada" : "calma"); } return espera(); }
  $("espera").hidden = true; if (paused() !== quieto) { quieto = paused(); $("pausa").hidden = !quieto || ended; if (quieto) mira.soltar(); } deLaSala(m.view);
}
/** El pueblo de esta ronda. */
function ronda(mapa, tope) { objetos = R.cosasDe(mapa, tope).map((o) => ({ ...o, kn: LISTA.indexOf(o.k) })); grid = rejilla(objetos); mundo.portones(tope <= CHICO); }
function deLaSala(v) {
  const antes = base; base = v; const key = `${v.mapa}|${v.tope}`; if (key !== seenMapa) { seenMapa = key; ronda(v.mapa, v.tope); } const nueva = v.ronda !== seenRonda; if (nueva) { seenRonda = v.ronda; rastros.clear(); }
  v.players.forEach((p, i) => { if (p.x === null) { rastros.delete(i); return; } if (i !== me() || SOLO) { if (p.k === null || v.phase === "corte" || i === me()) llega(i, p, antes?.players[i]?.c !== p.c || antes.players[i].rol !== p.rol); else rastros.delete(i); } });
  const lista = v.cosas ? [...v.cosas] : [], van = new Set(); v.players.forEach((p, i) => { if (R.oculto(p) && p.k !== null && p.x !== null && (!v.cosas || i !== me())) lista.push([p.o, p.k, p.x, p.y, p.z, p.g]); }); for (const [o, k, x, y, z, g] of lista) { van.add(`o${o}`); llega(`o${o}`, { x, y, z, g, m: rastros.get(`o${o}`)?.buf.at(-1)?.m ?? 0 }).k = k; } for (const k of rastros.keys()) if (typeof k === "string" && !van.has(k)) rastros.delete(k);
  const p = mio(); if (p) { qn = Math.max(qn, p.q); if (p.c !== yo.c || nueva) { Object.assign(yo, { x: p.x, y: p.y, z: p.z, vy: 0, piso: true, c: p.c, ult: "" }); if (nueva || p.rol !== yo.rol) { yo.giro = p.g / 100 + PI; yo.cara = p.g / 100; yo.alza = 0; } } if (!yo.pend || p.q >= yo.pend || nueva) { if (yo.k !== p.k && p.k !== null && yo.k === null) yo.girado = yo.cara; yo.k = p.k; yo.pend = null; } if (p.rol !== yo.rol) { yo.rol = p.rol; yo.x = p.x; yo.y = p.y; yo.z = p.z; yo.vista = undefined; } }
  if (v.phase !== seenPhase || nueva) { const era = seenPhase; seenPhase = v.phase; fase(v, era); } for (const h of v.hechos) if (h.n > vistoN) { vistoN = h.n; if (now() - h.t < 1500) pasa(h, v); }
}
function pedacito(d) {
  if (!base || !Array.isArray(d.p) || d.r !== base.ronda) return; const p = { x: d.p[0] / 100, y: d.p[1] / 100, z: d.p[2] / 100, g: d.g, a: d.a, m: d.m }; if (d.i !== undefined) { if (d.i === me() && !SOLO) return; const q = base.players[d.i]; if (!q || (q.k !== null && !SOLO)) return; llega(d.i, p); } else { if (d.o === mio()?.o) return void (SOLO && llega(me(), p)); const r = rastros.get(`o${d.o}`); if (r) llega(`o${d.o}`, p).k = r.k; }
}
function fase(v, era) {
  calla(); hallados = []; letra.clear(); const p = mio(), m = modo(), S2 = (x) => S.ponte(OBS ? "nada" : x); mano.visible = false; sinOndas(); tarde = {}; if (v.phase === "intro") { S2("calma"); return; } corte();
  const quienes = (v.turnos[v.ronda] ?? []).map(arroba).join(T(" y ", " and "));
  if (v.phase === "esconde") { S2("juego"); if (vivo) S.efecto("ya", 0.7); if (m === "esconde") { nota(T(`Ronda ${v.ronda + 1} de ${v.rondas}`, `Round ${v.ronda + 1} of ${v.rondas}`), 1.8, "#ffc53a", T(`${(v.turnos[v.ronda] ?? []).length > 1 ? "Buscan" : "Busca"} ${quienes}. ¡Escóndete!`, `${quienes} will seek. Hide!`)); setTimeout(() => modo() === "esconde" && base.phase === "esconde" && yo.k === null && dice(T("Apunta a un objeto y vuélvete ese", "Aim at an object and become it"), T("Escóndete donde se vea normal", "Hide where it looks natural"), 6), 2000); } else if (m === "vuelo") dice(T(`Ronda ${v.ronda + 1} de ${v.rondas}`, `Round ${v.ronda + 1} of ${v.rondas}`), T(`${v.turnos[v.ronda].length > 1 ? "Buscan" : "Busca"} ${quienes}`, `${quienes} will seek`), 6); }
  if (v.phase === "busca") { S2("juego"); if (vivo) S.efecto("alerta"); if (m === "busca") nota(T("¡A buscar!", "Go find them!"), 1.5, "#ffc53a", T("Si te equivocas, te quedas tieso", "Get it wrong and you freeze")); else if (m === "esconde") nota(T("¡Ahí viene Sugar!", "Here comes Sugar!"), 1.6, "#ff9c8a", v.quietos ? T("Ya nadie se mueve", "Nobody moves now") : T("Si te mueves cuando te ve, te cacha", "Move while she's watching and she'll spot you")); }
  if (v.phase === "corte") { S2("calma"); mira.soltar(); plano.l = v.players.flatMap((q, i) => (R.oculto(q) ? [i] : [])); plano.a = new Map(); }
  if (v.phase === "fin") { const g = R.mejores(v)[0]; nota(g === me() ? T("¡Ganaste!", "You won!") : T(`Gana ${arroba(g)}`, `${arroba(g)} wins`), 4, "#ffc53a"); S.efecto("gana"); }
  if (v.phase === "over" && !ended) { ended = true; setTimeout(podio, era ? 300 : 0); } void p;
}
const corte = () => { const e = $("corte"); e.classList.remove("ya"); void e.offsetWidth; e.classList.add("ya"); };
const puf = (p, c = "#6fd3cb") => stage.brillos({ x: p.x, y: p.y + 0.8, z: p.z }, 30, ["#fff6e2", c, "#ffc53a"], { up: 3.6, spread: 2.8 });
/** Lo que acaba de pasar: se ve y se oye una vez. */
function pasa(h, v) {
  const yoI = me(), m = modo(), g = h.i >= 0 ? muneca(h.i) : null, donde = h.i >= 0 ? (h.i === yoI ? yo : rastros.get(h.i)) : h;
  if (h.h === "aire" && h.i !== yoI && g) { g.gesto(Math.random() < 0.5 ? "izquierda" : "derecha", 0.35); if (donde) suena("aire", donde, 1, 0.7); }
  if (h.h === "mal") { const o = objetos.find((q) => q.id === h.id); if (o) { o.tiembla = ms(); suena("no", o); } if (h.i === yoI) { nota(T("¡No era!", "Nope!"), 1.1, "#ff8a7a"); $("golpe").style.opacity = 0.75; navigator.vibrate?.([40, 40, 40]); } else { g?.gesto("derecha", 0.4); g?.cara("ouch", 1); if (m === "mira") cuenta(h.i, T("¡No era! Se quedó tieso", "Nope! Frozen stiff")); if (m === "mira" && !vistas) nota(T("¡No era!", "Nope!"), 1, "#ff8a7a", T(`${arroba(h.i)} se equivocó`, `${arroba(h.i)} got it wrong`)); } }
  if (h.h === "cambia" && !(mio()?.o === h.o)) { puf(h); suena("puf", h, 1, h.ruido ? 1.2 : 0.8); }
  if (h.h === "encuentra") {
    puf(h, color(h.v)); hallados.push({ x: h.x, z: h.z, c: color(h.v) }); cuenta(h.i, T(`¡Encontró a ${arroba(h.v)}!`, `Found ${arroba(h.v)}!`)); suena("puf", h); const era = h.k === null ? "" : tipo(h.k).toLowerCase(), j = asientos[h.v].juguete; j.salto(); j.cara("ouch", 1.2); g?.gesto("derecha", 0.4); corridas = ms();
    if (h.i === yoI) { S.efecto("atrapa"); nota(T(`¡Encontraste a ${arroba(h.v)}!`, `You found ${arroba(h.v)}!`), 1.7, "#ffc53a", era && T(`Era ${era}`, `They were a ${era}`)); pop(`+${R.POR.encuentra}`, true); navigator.vibrate?.(60); }
    else if (h.v === yoI) { S.efecto("no"); nota(T(`¡${arroba(h.i)} te encontró!`, `${arroba(h.i)} found you!`), 2.4, "#ff9c8a", T("Ahora eres juguete: ayuda a buscar a los demás", "You're a toy now: help find the others")); navigator.vibrate?.([60, 40, 90]); $("golpe").style.opacity = 0.6; }
    else { S.efecto("atrapa", 0.5); dice(T(`${arroba(h.i)} encontró a ${arroba(h.v)}`, `${arroba(h.i)} found ${arroba(h.v)}`), era && T(`Era ${era}`, `They were a ${era}`), 2.6); if (m === "esconde") pop(`+${R.POR.queda}`); }
  }
  if (h.h === "silba") h.l.forEach(([x, y, z], k) => setTimeout(() => { if (base?.phase !== "busca" || ended) return; const p = { x, y, z }; suena("pii", p, 0.85 + (k % 4) * 0.09); if (modo() === "busca" || (modo() === "mira" && R.busca(base.players[sigueA] ?? {}))) onda(p); }, 150 + k * 480)); if (h.h === "silba" && m === "busca" && (tarde.silbos = (tarde.silbos ?? 0) + 1) < 3) dice(T("¡Silbaron!", "They whistled!"), T("Hay alguien en algún lugar de esa zona", "Someone is somewhere in that area"), 2.6); if (h.h === "silba" && m === "esconde") dice(T("Todos silbaron", "Everyone whistled"), T("Sugar sabe más o menos por dónde andas", "Sugar has a rough idea of where you are"), 2); if (h.h === "silba" && m === "mira") vistas ? dice(T("¡Silbaron! Mira la zona en el mapa", "They whistled! See the area on the map"), "", 2.4) : dice(T("¡Silbaron!", "They whistled!"), T("Hay alguien en algún lugar de esa zona", "Someone is somewhere in that area"), 2.4);
  if (h.h === "corte") { nota(h.l.length ? T(h.l.length === 1 ? "¡A una persona no la encontraron!" : `¡A ${h.l.length} no los encontraron!`, h.l.length === 1 ? "One was never found!" : `${h.l.length} were never found!`) : T("¡Los encontraron a todos!", "Everyone was found!"), 1.6, "#ffc53a"); S.efecto(h.l.length ? "gana" : "atrapa"); if (h.l.includes(yoI)) pop(`+${R.POR.aguanta}`, true); }
}

// ---------- Apuntar ----------
const dir = new THREE.Vector3(), ojo = new THREE.Vector3(); let sobre = null;
/** Todo con lo que se choca o se puede tocar: lo fijo y los disfrazados, por igual. */
const vivas = () => { const l = []; for (const c of cosas) l.push(c); return l; }, objs = (x, z) => { const l = grid(x, z); return cosas.length ? [...l, ...cosas.filter((v) => Math.abs(v.x - x) < 2 && Math.abs(v.z - z) < 2)] : l; };
function enMira(max, holgura = 0.16, gente = false) {
  camera.getWorldDirection(dir); ojo.copy(camera.position); let mejor = null, m = 1e9; const l = [...objetos, ...vivas()]; if (gente && base) base.players.forEach((p, i) => { if (i !== me() && R.oculto(p) && p.k === null && rastros.has(i)) { const r = rastros.get(i); l.push({ x: r.x, y: r.y, z: r.z, r: 0.42, h: ALTO, id: -1 - i, persona: true }); } });
  for (const o of l) { const dx = o.x - yo.x, dz = o.z - yo.z, d2 = Math.hypot(dx, dz); if (d2 - o.r > max || Math.abs(o.y - yo.y) > 2.6) continue; const t2 = o.h * 0.5, vx = o.x - ojo.x, vy = o.y + t2 - ojo.y, vz = o.z - ojo.z, t = vx * dir.x + vy * dir.y + vz * dir.z; if (t < 0.1) continue; const px = vx - dir.x * t, py = vy - dir.y * t, pz = vz - dir.z * t, h = Math.hypot(px, pz) / (o.r + holgura), v = Math.abs(py) / (t2 + holgura); if (h > 1 || v > 1) continue; const s = t + Math.max(h, v) * 1.2; if (s < m && seVe({ x: ojo.x, y: ojo.y, z: ojo.z }, { x: o.x, y: o.y + t2, z: o.z })) { m = s; mejor = o; } } return mejor;
}

// ---------- Tú ----------
const cam = { d: 4.4, lado: 0.8 }; let latido = 0, tarde = {};
/** La cámara de atrás, sobre el hombro: se acerca si hay pared. La usan quien se esconde y quien solo mira. */
function atras(p, giro, alza, { alto, quiere, hombro }, dt, C) {
  if (camera.aspect < 1 && !OBS) { hombro *= 0.86; quiere *= 1.42; alto += 0.3; } // parado: más lejos y más alto, para verte completo sin taparte la mira
  const s = Math.sin(giro), c = Math.cos(giro), dx = s * Math.cos(alza), dy = -Math.sin(alza) + 0.1, dz = c * Math.cos(alza), l = Math.hypot(dx, dy, dz), libre = (q) => { let m = quiere; for (const [a, b] of [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.2], [0, -0.2]]) m = Math.min(m, rayo(q.x + c * a, q.y + b, q.z - s * a, dx / l, dy / l, dz / l, quiere + 0.3) - 0.25); return Math.max(0.12, m); };
  const centro = { x: p.x, y: p.y + alto, z: p.z }, lado = Math.max(0, Math.min(hombro, rayo(p.x, p.y + alto, p.z, c, 0, -s, 1.5) - 0.35)) * (libre({ x: p.x + c * C.lado, y: centro.y, z: p.z - s * C.lado }) < 1.1 && libre(centro) > 1.3 ? 0 : 1); C.lado += (lado - C.lado) * (lado < C.lado ? 1 : Math.min(1, dt * 6)); const o = { x: p.x + c * C.lado, y: p.y + alto, z: p.z - s * C.lado }, hay = libre(o); C.d += (Math.min(quiere, hay) - C.d) * (hay < C.d ? 1 : Math.min(1, dt * 5)); C.vista = (C.vista ?? o.y) + (o.y - (C.vista ?? o.y)) * Math.min(1, dt * 14);
  camera.position.set(o.x + (dx / l) * C.d, C.vista + (dy / l) * C.d, o.z + (dz / l) * C.d); camera.lookAt(o.x - dx * 3, C.vista + Math.sin(alza) * 3 + 0.35, o.z - dz * 3); fov(58);
}
const fov = (f) => { camera.fov = camera.aspect < 1 ? Math.min(96, 2 * Math.atan(Math.tan((f * PI) / 360) / Math.max(0.62, camera.aspect)) * (180 / PI) * 0.86) : f; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); };
function jugador(dt, m) {
  const caza = m === "busca", t = now(), p = mio(), ensayo = m === "ensayo", clavado = Boolean(p && R.clavado(base, p)), tieso = Boolean(p && t < p.cast), frena = quieto || (base && t < base.wait) || tieso || clavado, k = medida(yo.k);
  if (SOLO) { const r = rastros.get(me()); if (r) Object.assign(yo, { x: r.x, y: r.y, z: r.z, anda: r.v, cara: r.g / 100, girado: r.g / 100 }); if (caza) yo.giro = corre(yo.giro, yo.cara + PI, Math.min(1, dt * 9)); else yo.giro += dt * 0.12; yo.alza = -0.14; } else { const [gx, gy] = mira.toma(sens * (sobre && caza ? 0.72 : 1)); if (!quieto) { yo.giro -= gx; yo.alza = clamp(yo.alza - gy, caza ? -1.35 : -1.05, caza ? 1.25 : 0.55); } }
  const x0 = yo.x, z0 = yo.z; if (!SOLO) {
    const [ax, ay] = frena ? [0, 0] : mira.anda, s = Math.sin(yo.giro), c = Math.cos(yo.giro), v = caza ? R.velocidad(p) : yo.k !== null ? R.VEL_OBJETO : R.VEL_GENTE; if (!frena && yo.piso && pidio("brinca")) { yo.vy = R.BOTE; yo.piso = false; S.efecto("brinco", 0.7); }
    mueve(yo, (ax * c - ay * s) * v * dt, (-ax * s - ay * c) * v * dt, dt, { r: yo.k !== null ? Math.min(0.4, k.r) : RADIO, alto: k.h, objs, menos: yo, tope: base?.tope ?? R.topeDe(room.mapa, room.seats.length) }); const va = Math.hypot(yo.x - x0, yo.z - z0) / Math.max(dt, 1e-3); yo.anda += (va - yo.anda) * Math.min(1, dt * 14); yo.pasos += yo.piso ? va * dt : 0; if (yo.pasos > (yo.k !== null ? 1.4 : 2)) { yo.pasos = 0; S.efecto(yo.k !== null ? "salta" : "paso", caza ? 0.45 : 0.6); }
  }
  if (caza) {
    const paso2 = (ms() / 1000) * 10.5, b = (yo.anda / R.VEL) * (yo.piso ? 1 : 0) * (calm ? 0 : 1); yo.cae = (yo.cae ?? 0) + (clamp(yo.vy, -8, 8) * 0.004 - (yo.cae ?? 0)) * Math.min(1, dt * 10); yo.vista = (yo.vista ?? yo.y) + (yo.y - (yo.vista ?? yo.y)) * Math.min(1, dt * 16); if (Math.abs(yo.vista - yo.y) > 1) yo.vista = yo.y; camera.position.set(yo.x, yo.vista + OJOS + Math.sin(paso2) * 0.028 * b, yo.z); camera.rotation.set(yo.alza, yo.giro, Math.sin(paso2 / 2) * 0.004 * b, "YXZ"); fov(64);
    const g = clamp((ms() - yo.toco) / 330), e = g < 1 ? Math.sin(g * PI) : 0, tiembla = tieso ? Math.sin(ms() / 40) * 0.012 : 0, W = clamp(camera.aspect / 1.7, 0.5, 1); mano.visible = true; mano.position.set((0.27 - e * 0.2) * W + Math.sin(paso2 / 2) * 0.012 * b + tiembla, -0.3 + e * 0.17 + Math.abs(Math.cos(paso2 / 2)) * 0.016 * b + yo.cae, -0.62 - e * 0.36); mano.rotation.set(0.28 - e * 0.5, 0.3 + e * 0.1, -0.12 + e * 0.55); mano.manga.material.color.set(p.rol === "busca" ? "#2f7fe0" : color(me()));
    sobre = tieso || quieto ? null : enMira(R.ALCANCE, 0.16, true); if (!SOLO && !frena && ms() - yo.toco > R.TOQUE && pidio("uno", 260)) { yo.toco = ms(); S.efecto("aire"); jugada({ x: sobre ? (sobre.o ?? sobre.id) : null }); }
  } else {
    mano.visible = false; if (!SOLO) { if (yo.anda > 0.7) yo.cara = corre(yo.cara, Math.atan2(yo.x - x0, yo.z - z0), Math.min(1, dt * 12)); else if (yo.k === null) yo.cara = corre(yo.cara, yo.giro + PI, Math.min(1, dt * 5)); if (yo.k !== null && yo.anda > 0.7) yo.girado = yo.cara; }
    if (yo.k !== null) { yo.salto = yo.anda > 0.7 && yo.piso ? yo.salto + dt * 11 : 0; yo.brinca = Math.abs(Math.sin(yo.salto)) * 0.16; yo.ladea = yo.salto ? Math.sin(yo.salto) * 0.11 : 0; } atras(yo, yo.giro, yo.alza, yo.k !== null ? { alto: Math.max(0.9, k.h * 0.8), quiere: 3.5, hombro: 0.6 } : { alto: 1.55, quiere: 4.3, hombro: 1.2 }, dt, cam);
    const bus = base?.phase === "busca", puede = !SOLO && !frena && (ensayo || R.cambia(base, p)), gasta = bus && yo.k !== null; sobre = puede ? enMira(R.COPIA - 0.6, 0.42) : null; botonUno(false, sobre, clavado ? T("Quieto", "Frozen") : gasta ? (p.cam ? T(`Cambios: ${p.cam}`, `Changes: ${p.cam}`) : T("Sin cambios", "No changes")) : T("Objeto", "Object")); $("gira").hidden = yo.k === null || clavado;
    if (sobre && sobre.kn !== yo.k && pidio("uno", 260)) { yo.k = sobre.kn; yo.girado = Math.round(yo.cara / (PI / 4)) * (PI / 4); if (!ensayo) { jugada({ k: yo.k }); yo.pend = qn; } puf(yo); S.efecto("puf"); dice(T(`Ahora eres: ${tipo(yo.k)}`, `You're now a ${tipo(yo.k).toLowerCase()}`), ensayo ? T("Así te vas a esconder. Practica mientras empieza", "That's how you'll hide. Practice until it starts") : gasta ? T(p.cam > 1 ? "Hiciste ruido. Te queda 1 cambio" : "Hiciste ruido. Ya no te quedan cambios", p.cam > 1 ? "You made noise. 1 change left" : "You made noise. No changes left") : base.quietos ? T("Cuando empiecen a buscar ya no te puedes mover", "Once they start seeking you can't move") : T("Quédate quieto cuando te vean", "Stay still when they look at you"), 3); }
    if (yo.k !== null && !clavado && !SOLO && pidio("gira")) { yo.girado += PI / 4; S.efecto("tic"); }
  }
  $("mira").classList.toggle("sobre", Boolean(sobre)); $("que").hidden = !(sobre && caza); if (sobre && caza) pon($("que"), sobre.persona ? T("¡Alguien!", "Someone!") : tipo(sobre.kn)); if (caza) botonUno(true, null, "");
  // Avisarle a la sala dónde quedé
  if (p && !SOLO && !frena && ms() - yo.mando >= MANDA) { const g = caza ? yo.giro + PI : yo.k !== null ? yo.girado : yo.cara, d = { p: [yo.x, yo.y, yo.z].map((q) => Math.round(q * 100)), g: ((Math.round(g * 100) % 628) + 628) % 628, a: Math.round(yo.alza * 100), m: !yo.piso ? 2 : yo.anda > 0.7 ? 1 : 0 }, clave = JSON.stringify(d); if (clave !== yo.ult) { yo.ult = clave; yo.mando = ms(); jugada({ ...d, c: yo.c }); } }
}
function jugada(d) { qn++; sala?.jugada({ q: qn, t: Math.round(now()), ...d }); }

// ---------- Todos los demás ----------
let sigueA = -1; /** Quien queda pegado a tu cámara no se dibuja: te taparía todo. */ const juegaCon = (m) => m === "esconde" || m === "busca";
function gente(dt, m) {
  for (const a of asientos) a.gente.root.visible = a.juguete.root.visible = false; for (const g of sugars) g.root.visible = false; const t = now() - DEMORA, sombra = []; cosas = []; if (!base) { if (m === "ensayo") propio(dt, m, sombra); return sombra; }
  for (const [k, r] of rastros) { if (!quieto) anda(r, t, dt); if (typeof k !== "string") continue; const T2 = medida(r.k), o = Number(k.slice(1)); if (o === mio()?.o && base.phase !== "corte") continue; const corre2 = r.v > 0.7 && r.m !== 2; r.salto = corre2 ? r.salto + dt * 10 : 0; const n = Math.floor(r.salto / PI); if (n !== r.paso) { r.paso = n; if (n) suena("salta", r, 1, 0.7); } cosas.push({ o, k: LISTA[r.k], kn: r.k, x: r.x, y: r.y, z: r.z, r: T2.r, h: T2.h, giro: r.g / 100, brinca: Math.abs(Math.sin(r.salto)) * 0.2, ladea: r.salto ? Math.sin(r.salto) * 0.13 : 0 }); }
  if (m === "corte" || m === "podio" || m === "intro") return sombra;
  base.players.forEach((p, i) => { if (i === me() && !(SOLO && m !== "busca" && m !== "esconde")) return; const r = rastros.get(i), g = r && muneca(i); if (!g) return; g.root.visible = Boolean(vistas) || (m === "mira" ? i === sigueA : !juegaCon(m)) || Math.hypot(r.x - camera.position.x, r.z - camera.position.z) > (m === "busca" ? 0.75 : 1.25) || Math.abs(r.y + 1.2 - camera.position.y) > 2; const c = r.v > 3 ? "run" : r.v > 0.5 ? "walk" : "idle"; g.anima(r.m === 2 ? "run" : c); g.gi = corre(g.gi, r.g / 100, Math.min(1, dt * 14)); g.root.position.set(r.x, r.y, r.z); g.root.rotation.y = g.gi; g.update(dt); sombra.push(r); r.pasos = (r.pasos ?? 0) + (r.m !== 2 ? r.v * dt : 0); if (r.pasos > 1.8) { r.pasos = 0; suena("paso", r, 1.2, R.busca(p) ? 1.5 : 0.7); } });
  propio(dt, m, sombra); return sombra;
}
/** Tu personaje, cuando te ves desde atrás. */
function propio(dt, m, sombra) { if ((m !== "esconde" && m !== "ensayo") || yo.k !== null || !asientos[me()]) return; const g = asientos[me()].gente; g.anima(yo.anda > 3 ? "run" : yo.anda > 0.5 ? "walk" : "idle"); g.root.position.set(yo.x, yo.y, yo.z); g.root.rotation.y = g.gi = yo.cara; g.root.visible = cam.d > 1.1; g.update(dt); sombra.push(yo); }
const chase = { d: 4.6, lado: 0.5, giro: 0, alza: -0.12 };
/** Quien solo mira (y OBS) va atrás de quien busca (si son dos, de quien lleva más puntos): ve lo mismo que él, nada más. O de quien escogió el dueño. */
function sigue(dt) {
  if (dobles()) return doble(dt); sola(); const l = base.players.flatMap((p, i) => (R.busca(p) && rastros.has(i) ? [i] : [])), s = l.filter((i) => base.players[i].rol === "busca"), e = elegido(), antes = sigueA; sigueA = lente.elige((s.length ? s : l).map((i) => ({ i, puntos: base.players[i].score })), room.seats, (i) => i === e || l.includes(i)); if (sigueA < 0) return vuelo();
  const r = rastroDe(sigueA), k = medida(r.k ?? null), cosa = r.k !== undefined; if (antes !== sigueA) { chase.giro = r.g / 100 + PI; chase.vista = undefined; } chase.giro = corre(chase.giro, r.g / 100 + PI, Math.min(1, dt * 3.4)); chase.alza += (clamp(r.a / 100, -0.7, 0.3) * 0.55 - 0.12 - chase.alza) * Math.min(1, dt * 3); atras(r, chase.giro, chase.alza, cosa ? { alto: Math.max(0.9, k.h * 0.8), quiere: 3.5, hombro: 0.6 } : { alto: 1.75, quiere: 4.4, hombro: 0.9 }, dt, chase); const g = muneca(sigueA); if (g && chase.d < 1.7) g.root.visible = false;
}
/** El pueblo desde el aire, por encima de los techos: se ve completo y nada tapa. */
function vuelo(k = ms() / 52000) { const g = (base?.tope ?? R.topeDe(room?.mapa, room?.seats.length ?? 2)) > CHICO, a = calm ? 0.9 : 0.9 + Math.sin(k * TAU) * 0.7, cx = g ? 16 : 1, r = g ? 33 : 26; camera.position.set(cx + Math.cos(a) * r * (g ? 1.15 : 1), g ? 31 : 29, 1 + Math.sin(a) * r); camera.lookAt(cx, 0, 1); fov(50); }

// ---------- El stream: dos cámaras y el mapa ----------
// Mientras buscan se ve a dos de los que buscan a la vez (motor/director.js): siempre a una Sugar y, en la otra mitad, a quien anda más cerca de alguien. En medio, el mapa: dónde anda cada quien que busca, la zona de
// donde silbaron y dónde ya encontraron a alguien. NUNCA dónde está alguien escondido: es lo mismo que ya sabe quien busca. Con una persona escogida a mano, solo ella.
const dos = crearDirector({ queda: 4500, rota: 11_000 }), suyas = new Map(), letra = new Map(); let vistas = null, hueco = null, hallados = [];
const buscan = () => base.players.flatMap((p, i) => (R.busca(p) && rastros.has(i) ? [i] : [])), dobles = () => me() < 0 && base.phase === "busca" && !ended && lente.lugar(room.seats) < 0 && buscan().length > 0;
const sola = () => { if (!vistas) return; vistas = null; dos.rotula(null); dos.olvida(); suyas.clear(); for (const g of tags2) g.hidden = true; medios[1].replaceChildren(); for (const o of ondas) o.e.length = Math.min(o.e.length, 1); $("plano").hidden = true; chase.vista = undefined; };
const cuenta = (i, dice) => letra.set(i, { dice, hasta: ms() + 2600 });
/** Qué hace ahorita alguien que busca: [qué tan interesante, cómo se dice]. */
function queHace(i) {
  const o = suyas.get(i), r = rastros.get(i), q = letra.get(i); o.n = nivel(r, o.n); if (q && ms() < q.hasta) return [9, q.dice]; const z = lugarDe(r), t = ms(), dice = o.n > 1 ? T("¡Tiene a alguien muy cerca!", "Someone's very close!") : o.n ? T(`Hay alguien cerca · ${z}`, `Someone's close · ${z}`) : T(`Busca en ${z}`, `Searching ${z}`); if (!o.dice || (o.dice !== dice && t - o.at > 900)) { o.dice = dice; o.at = t; } return [o.n * 2.5 + (base.players[i].rol === "busca" ? 0.5 : 0), o.dice];
}
function doble(dt) {
  const W = mira.W, H = mira.H, l = buscan(), abajo = $("gente").getBoundingClientRect().top - 6, B = { x: 0, y: 0, w: W, h: abajo > H * 0.4 ? abajo : H }; for (const i of l) if (!suyas.has(i)) suyas.set(i, { d: 4.6, lado: 0.5, giro: rastros.get(i).g / 100 + PI, alza: -0.12, n: 0, at: 0 });
  const hace = new Map(l.map((i) => [i, queHace(i)])), sug = l.filter((i) => base.players[i].rol === "busca"), de = sug.length ? sug : l, lid = de.find((i) => dos.en.includes(i)) ?? de.reduce((a, b) => (base.players[b].score > base.players[a].score ? b : a)), va = dos.escoge(l.map((i) => ({ i, lider: i === lid, vale: hace.get(i)[0] })), lente.cuantas(room.camaras)).filter((i) => i >= 0), cajas = dos.parte(B, 4, va.length < 2); vistas = [];
  va.forEach((i, k) => {
    const c = suyas.get(i), r = rastros.get(i); hueco = cajas[k]; camera.aspect = hueco.w / hueco.h; c.giro = corre(c.giro, r.g / 100 + PI, Math.min(1, dt * 3.4)); c.alza += (clamp(r.a / 100, -0.7, 0.3) * 0.55 - 0.16 - c.alza) * Math.min(1, dt * 3); atras(r, c.giro, c.alza, { alto: 1.9, quiere: 4.6, hombro: 0.9 }, dt, c);
    vistas.push({ i, box: hueco, p: camera.position.clone(), q: camera.quaternion.clone(), f: camera.fov, cerca: c.d < 1.7 }); sigueA = i; pintaOndas(r, hueco, k); nombres("mira", k ? tags2 : tags);
  }); if (va.length < 2) { for (const g of tags2) g.hidden = true; medios[1].replaceChildren(); for (const o of ondas) o.e.length = Math.min(o.e.length, 1); } hueco = null; sigueA = vistas[0].i; apunta(vistas[0]); const n = Math.max(...va.map((i) => suyas.get(i).n)), t = ms(); if (n && t - cercaT > LATE[n]) { cercaT = t; S.efecto("late", [0, 0.25, 0.4, 0.6][n]); }
  dos.rotula(vistas.map((w) => ({ color: color(w.i), lugar: base.players[w.i].rol === "busca" ? "Sugar" : T("Juguete", "Toy"), nombre: arroba(w.i), dice: hace.get(w.i)[1] }))); croquis(B, cajas);
}
const apunta = (w) => { camera.position.copy(w.p); camera.quaternion.copy(w.q); camera.fov = w.f; camera.aspect = w.box.w / w.box.h; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); };
/** Lo que va en una mitad: cada cámara esconde a quien le quedó pegado y dibuja los objetos que le caben. */
const prepara = (w, sombra) => { apunta(w); base.players.forEach((p, i) => { const r = rastros.get(i), g = r && muneca(i); if (g) g.root.visible = i === w.i ? !w.cerca : Math.hypot(r.x - w.p.x, r.z - w.p.z) > 1.25 || Math.abs(r.y + 1.2 - w.p.y) > 2; }); mundo.objetos(visibles, sombra); };
/** El pueblo visto desde arriba. Lo fijo se dibuja una vez. */
let fondo = null, planoAt = 0; function croquis(B, cajas) {
  const c = $("plano"), g = base.tope > CHICO, x0 = -24, x1 = g ? 56 : 24.4, z0 = -14.7, z1 = g ? 22.8 : 15, K = 6, w = Math.round((x1 - x0) * K), h = Math.round((z1 - z0) * K), P = (q) => [(q.x - x0) * K, (q.z - z0) * K]; c.hidden = false; const ancho = Math.min(g ? 264 : 196, B.w * 0.5), alto = (ancho * h) / w, dosC = cajas.length > 1, lado = dosC && cajas[1].x > 0; Object.assign(c.style, { width: `${ancho}px`, height: `${alto}px`, left: `${B.w - ancho - 8}px`, top: `${lado ? B.h - alto - 62 : dosC ? cajas[1].y - alto / 2 : B.h - alto - 8}px` });
  if (c.width !== w || c.height !== h || fondo?.g !== g) { c.width = w; c.height = h; fondo = Object.assign(document.createElement("canvas"), { width: w, height: h, g }); const x = fondo.getContext("2d"); x.fillStyle = "#ead9b4"; x.fillRect(0, 0, w, h); for (const b of CAJAS.filter((q) => q.v && q.x1 > x0 && q.x0 < x1).sort((a, q) => a.y1 - q.y1)) { const alta = b.y1 - Math.max(0, b.y0) > 1.2 || b.y0 > 1.8; x.fillStyle = b.m === "teja" ? "#d9683c" : alta ? "#8a5a3c" : b.c === "#ffffff" ? "#dcc79c" : b.c; const [a, q] = P({ x: b.x0, z: b.z0 }); x.fillRect(a, q, (b.x1 - b.x0) * K, (b.z1 - b.z0) * K); } }
  const t = ms(); if (t < planoAt) return; planoAt = t + 50; const x = c.getContext("2d"), disco = (q, r, f, s, n) => { x.beginPath(); x.arc(...P(q), r, 0, 7); if (f) { x.fillStyle = f; x.fill(); } if (s) { x.lineWidth = n; x.strokeStyle = s; x.stroke(); } }; x.drawImage(fondo, 0, 0);
  for (const o of ondas) { const k = (t - o.t) / DURA_ONDA; disco(o, R.ZONA * K, "#ffd02e66", "#ffb400", 5); disco(o, R.ZONA * K * (0.3 + ((k * 2) % 1) * 0.7), null, "#fff", 3); }
  for (const o of hallados) { const [a, b] = P(o); for (const [f, n] of [["#12203a", 11], [o.c, 6]]) { x.beginPath(); x.moveTo(a - 8, b - 8); x.lineTo(a + 8, b + 8); x.moveTo(a + 8, b - 8); x.lineTo(a - 8, b + 8); x.lineWidth = n; x.lineCap = "round"; x.strokeStyle = f; x.stroke(); } }
  for (const i of buscan()) { const r = rastros.get(i), ve = vistas.some((v) => v.i === i); x.save(); x.translate(...P(r)); x.rotate(-r.g / 100 + PI / 2); x.beginPath(); x.moveTo(ve ? 24 : 18, 0); x.lineTo(4, -10); x.lineTo(4, 10); x.fillStyle = ve ? "#fff" : "#12203a"; x.fill(); x.restore(); disco(r, ve ? 13 : 10, color(i), ve ? "#fff" : "#12203a", 4); }
}

// ---------- Al final de cada ronda: quién era qué ----------
const plano = { l: [], a: new Map() };
/** Un lado desde donde se ve sin paredes en medio, también mientras la cámara gira un poquito: [ángulo, qué tan alto, qué tan lejos]. */
function angulo(p, alto) { let mejor = [0, 0.36, 0]; for (const y of [0.3, 0.55, 0.9]) for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, l = Math.hypot(1, y), d = Math.min(...[-0.3, 0, 0.3].map((s) => rayo(p.x, p.y + alto, p.z, Math.sin(a + s) / l, y / l, Math.cos(a + s) / l, 5) - 0.4)); if (d > mejor[2] + 0.12) mejor = [a, y, d]; } return mejor; }
const encara = (p, alto, [, y, d], q, max) => { const l = Math.hypot(1, y), k = Math.max(0.7, Math.min(max, d)) / l; camera.position.set(p.x + Math.sin(q) * k, p.y + alto + y * k, p.z + Math.cos(q) * k); };
function revela(dt) {
  const v = base, e = now() - v.at, l = plano.l, van = v.phase === "corte" ? 700 : -1e9, cada = l.length ? Math.min(2700, (R.CORTE - 900) / l.length) : 0, n = v.phase === "corte" && l.length ? clamp(Math.floor((e - van) / cada), 0, l.length - 1) : -1; for (const a of asientos) a.gente.root.visible = a.juguete.root.visible = false; for (const g of sugars) g.root.visible = false;
  if (n < 0) { const i = v.phase === "corte" ? (v.turnos[v.ronda] ?? [0])[0] : R.mejores(v)[0], p = v.players[i], g = v.phase === "corte" ? (asientos[i].busca ?? sugars[0]) : asientos[i].gente; if (!plano.a.has("s")) plano.a.set("s", angulo(p, 1.3)); const A = plano.a.get("s"), q = A[0] + (calm ? 0 : Math.sin(e / 2400) * 0.28); g.root.visible = true; g.anima("dance"); g.root.position.set(p.x, p.y, p.z); g.root.rotation.y = q; g.update(dt); encara(p, 1.3, A, q, 4.4); camera.lookAt(p.x, p.y + 1.25, p.z); fov(52); plano.i = i; return [p]; }
  const i = l[n], p = v.players[i], m = e - van - n * cada, ya = m > cada * 0.42, alto = p.k === null ? 1.2 : medida(p.k).h * 0.6; if (!plano.a.has(i)) plano.a.set(i, angulo(p, Math.max(0.6, alto))); const A = plano.a.get(i), q = A[0] + (calm ? 0 : (m / cada - 0.5) * 0.5), g = asientos[i].gente; plano.i = i; plano.ya = ya; if (plano.n !== n + v.ronda * 10) { plano.n = n + v.ronda * 10; plano.hizo = false; corte(); diceHasta = 0; $("dice").classList.add("no"); }
  if (ya || p.k === null) { if (!plano.hizo) { plano.hizo = true; if (p.k !== null) { puf(p, color(i)); S.efecto("puf", 0.8); } $("nota").hidden = true; dice(arroba(i), p.k === null ? T("Ni se disfrazó… ¡y nadie se dio cuenta!", "Never even disguised… and nobody noticed!") : T(`Era ${tipo(p.k).toLowerCase()} en ${lugarDe(p)}`, `Was a ${tipo(p.k).toLowerCase()} in ${lugarDe(p)}`), 0); } cosas = cosas.filter((c) => c.o !== p.o); g.root.visible = true; g.anima("dance"); g.root.position.set(p.x, p.y, p.z); g.root.rotation.y = q; g.update(dt); }
  encara(p, Math.max(0.6, alto), A, q, 4.2); camera.lookAt(p.x, p.y + (ya ? 1.05 : alto), p.z); fov(54); return ya ? [p] : [];
}

// ---------- La entrada: Dressrosa · Sugar · una jugada de muestra ----------
const entra = crearEntrada(), E = { sugar: R.TOMAS.lugar, muestra: R.TOMAS.lugar + R.TOMAS.sugar }, TITULO = { de: 500, a: E.sugar - 150, chico: T("Escondidos en", "Hide & Seek in"), grande: "Dressrosa" }, FICHAS = [{ de: E.sugar + 500, a: E.muestra - 200, chico: T("Te toca y te vuelve su juguete", "One touch and you're her toy"), grande: "Sugar" }]; let decia = "";
const UTILERIA = [[4.3, 1.5, 0.3], [3.8, -1.5, 1.1], [6.5, -1.5, 2]].map(([x, z, giro], i) => ({ id: 9000 + i, k: "barril", kn: 0, x, y: 0, z, r: 0.42, h: 1.05, giro })); let escenario = false;
function entrada(dt, u) {
  const sombra = [], G = asientos[0].gente, J = asientos[0].juguete, Su = sugars[0]; for (const g of [G, J, Su]) g.root.visible = false; mano.visible = false; escenario = u >= E.sugar; entra.pinta(u, { cine: E.muestra + R.TOMAS.muestra, titulo: TITULO, fichas: FICHAS }); const pone = (g, x, z, a, anima) => { g.root.visible = true; g.anima(anima); g.root.position.set(x, 0, z); g.root.rotation.y = g.gi = a; g.update(dt); sombra.push({ x, y: 0, z }); };
  if (u < E.sugar) { const q = calm ? 0.7 : paso(u, 0, E.sugar), g = (base?.tope ?? 0) > CHICO; camera.position.set(mix(g ? 46 : 19, 13, q), mix(15, 7.5, q), mix(14, 7, q)); camera.lookAt(mix(g ? 24 : 2, -6, q), 2, mix(0, -1, q)); fov(58); return sombra; }
  if (u < E.muestra) { const m = u - E.sugar, q = calm ? 0.6 : paso(m, 0, 2600); if (entra.pasa("s", u, E.sugar + 60)) entra.destello(); pone(Su, 5.4, 0, PI / 2 + 0.05, "idle"); if (entra.pasa("sg", u, E.sugar + 1700)) { Su.gesto("arriba", 0.7); Su.cara("happy", 1.4); S.efecto("ya"); } camera.position.set(mix(10.4, 8.9, q), mix(2.4, 1.75, q), mix(1.8, -0.55, q)); camera.lookAt(5.4, 1.45, mix(0.1, camera.aspect > 1 ? 0.55 : 0, q)); fov(50); return sombra; }
  const m = u - E.muestra, di = (k, a, b = "") => { if (decia !== k) { decia = k; dice(a, b, 0); } }; if (entra.pasa("m", u, E.muestra + 20)) entra.destello("#102642", 0.9); camera.position.set(9.6, 2.7, 2.5); camera.lookAt(5, 0.7, -0.1); fov(54);
  const obj = { id: 9010, k: "barril", kn: 0, x: 5.5, y: 0, z: 1.1, r: 0.42, h: 1.05, giro: 0.7 }; if (m < 1100) { di("a", T("Vuélvete un objeto", "Become an object"), T("y escóndete donde se vea normal", "and hide where it looks natural")); const q = clamp(m / 950); pone(G, mix(9, 5.5, q), mix(-0.9, 1.1, q), Math.atan2(-3.5, 2), q < 1 ? "run" : "idle"); } else if (m < 5300) UTILERIA.extra = { ...obj, tiembla: UTILERIA.extra?.tiembla }; if (entra.pasa("p1", u, E.muestra + 1100)) { puf(obj); S.efecto("puf"); }
  if (m >= 1500 && m < 5300) { if (m < 3700) di("b", T("Sugar busca al que no cuadra", "Sugar looks for the odd one out"), T("Si se equivoca, se queda tiesa", "If she's wrong, she freezes")); const q = clamp((m - 1500) / 1000), q2 = clamp((m - 4100) / 600), x = q2 ? mix(7.2, 6.5, q2) : mix(10.5, 7.2, q), z = q2 ? mix(-0.7, 0.7, q2) : mix(0.4, -0.7, q); pone(Su, x, z, m < 2500 ? Math.atan2(-3.3, -1.1) : m < 3900 ? Math.atan2(-0.7, -0.8) : Math.atan2(-1.2, 1), (q < 1 && !q2) || (q2 > 0 && q2 < 1) ? "run" : "idle"); }
  if (entra.pasa("t1", u, E.muestra + 2700)) { Su.gesto("derecha", 0.4); S.efecto("aire"); } if (entra.pasa("t2", u, E.muestra + 2860)) { UTILERIA[2].tiembla = ms(); S.efecto("no"); Su.cara("ouch", 0.9); } if (entra.pasa("fiu", u, E.muestra + 3700)) { S.efecto("pii"); UTILERIA.extra.tiembla = ms(); onda({ x: obj.x + 1.3, y: 0, z: obj.z - 1.1 }); } if (m >= 3700 && m < 5300) di("c", T("¡Fiu-fiu!", "Tweet-tweet!"), T("Cada rato silban: el círculo es la zona, no el lugar exacto", "They whistle now and then: the circle is the area, not the exact spot")); if (entra.pasa("t3", u, E.muestra + 5000)) { Su.gesto("derecha", 0.45); S.efecto("aire"); }
  if (m >= 5300) { UTILERIA.extra = null; if (ondas.length) sinOndas(); di("d", T("¡Te encontró!", "Found you!"), T("Ahora eres su juguete y le ayudas a buscar", "Now you're her toy and help her seek")); if (entra.pasa("p2", u, E.muestra + 5300)) { puf(obj, "#ffc53a"); S.efecto("atrapa"); J.salto(); J.cara("ouch", 1); } pone(J, 5.5, 1.1, PI / 2 - 0.3, "idle"); pone(Su, 6.5, 0.7, Math.atan2(1, 0.8), m > 5900 ? "dance" : "idle"); } return sombra;
}

// ---------- La lista, el reloj y los nombres ----------
function marcador(m) {
  const v = base, on = Boolean(v) && !ended && m !== "intro"; $("gente").hidden = !on; $("top").hidden = !on || m === "corte"; if (!on) return; const t = now(), falta = Math.max(0, Math.ceil((v.until - t) / 1000));
  v.players.forEach((p, i) => { const f = filas[i], n = v.phase === "corte" ? `+${p.gano}` : p.rol === "busca" ? T("busca", "seeks") : p.rol === "ayuda" ? T("juguete", "toy") : ""; f.classList.toggle("caza", p.rol === "busca"); f.classList.toggle("fuera", p.rol === "ayuda"); f.classList.toggle("gana", v.phase === "corte" && p.gano > 0); pon(f.children[2], n); pon(f.lastChild, String(p.score)); });
  pon($("reloj"), `${Math.floor(falta / 60)}:${String(falta % 60).padStart(2, "0")}`); $("reloj").classList.toggle("poco", falta <= 10 && v.phase === "busca"); const n = R.ocultos(v).length; pon($("faltan"), v.phase === "esconde" ? T("para esconderse", "to hide") : T(n === 1 ? "queda 1" : `quedan ${n}`, `${n} left`)); { const e = $("silban"), en = Math.ceil((v.silbo - t) / 1000), ya = v.silbo - t > 0 && v.hechos.some((h) => h.h === "silba" && t - h.t < 1400); e.hidden = v.phase !== "busca" || v.silbo >= v.until; if (!e.hidden) { e.classList.toggle("ya", ya); pon(e, ya ? T("¡silbaron!", "whistled!") : T(`silban en ${Math.max(0, en)}`, `whistle in ${Math.max(0, en)}`)); } } if (falta <= 5 && falta > 0 && tarde.tic !== falta && !quieto) { tarde.tic = falta; S.efecto("tic", 0.8); }
  if (v.wait > t && !quieto) { const k = Math.ceil((v.wait - t) / 860); if (k !== tarde.w) { tarde.w = k; if (k < 4) nota(String(k), 0.7, "#ffc53a"); } }
}
const caja = new THREE.Vector3(), project = (x, y, z) => { caja.set(x, y, z).project(camera); return caja.z > 1 ? null : [(hueco?.x ?? 0) + ((caja.x + 1) / 2) * (hueco?.w ?? mira.W), (hueco?.y ?? 0) + ((1 - caja.y) / 2) * (hueco?.h ?? mira.H)]; };
/** Los nombres sobre cada quien. Nunca a través de una pared: diría dónde anda. */
function nombres(m, lista = tags) {
  const t = ms(), puestos = [], X = hueco?.x ?? 0, Y = hueco?.y ?? 0, W = hueco?.w ?? mira.W, H = hueco?.h ?? mira.H; lista.forEach((g, i) => {
    let p = null, alto = 2.25; if (m === "corte") { if (OBS || !sugars.some((g) => g.root.visible)) return void (g.hidden = true); const q = base.players[i]; if (plano.i === i && asientos[i].gente.root.visible) p = q; else if (plano.i === i && sugars.some((g) => g.root.visible)) p = q; } else if ((m === "busca" || m === "esconde" || m === "mira") && !quieto && i !== me()) { const suya = m === "mira" && i === sigueA, r = suya ? rastroDe(i) : rastros.get(i); if (suya && r?.k !== undefined) alto = medida(r.k).h + 0.45; if (r && (suya || muneca(i))) { g.vista ??= {}; if (t - (g.vista.t ?? 0) > 160) { g.vista.t = t + Math.random() * 40; g.vista.ok = suya || seVe({ x: camera.position.x, y: camera.position.y, z: camera.position.z }, { x: r.x, y: r.y + 1.5, z: r.z }); } if (g.vista.ok && dist(r, { x: camera.position.x, y: camera.position.y, z: camera.position.z }) < 30) p = r; } }
    if (!p) { g.hidden = true; return; } const s = project(p.x, p.y + alto, p.z); if (!s || s[0] < X - 40 || s[0] > X + W + 40 || s[1] < Y - 20 || s[1] > Y + H) { g.hidden = true; return; } g.hidden = false; const w = g.offsetWidth, h = g.offsetHeight; let [x, y] = [clamp(s[0], X + w / 2 + 4, X + W - w / 2 - 4), Math.max(Y ? Y + 4 : 52, s[1] - h)]; for (let n = 0; n < 7; n++) { const o = puestos.find((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 3 && Math.abs(q.y - y) < h + 2); if (!o) break; y = o.y - h - 3; } puestos.push({ x, y, w }); g.style.setProperty("--at", `translate(${x}px,${y}px) translateX(-50%)`);
  });
}

// ---------- La espera y el podio ----------
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: p.name })));
function espera() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), w = $("espera"), b = room.stakes?.berries ?? []; const t = room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : missing.length ? T(`Falta ${names.slice(0, 3).join(", ")}${names.length > 3 ? "…" : ""}`, `Waiting for ${names.slice(0, 3).join(", ")}${names.length > 3 ? "…" : ""}`) : T("Ya estamos todos", "Everyone's here"), key = JSON.stringify([room.stakes, room.error, t]); w.hidden = false; if (w.dataset.k === key) return; w.dataset.k = key;
  const line = b.slice(0, 4).map((n, i) => (EN ? `${["1st", "2nd", "3rd", "4th"][i]} +${n}` : `${i + 1}.º +${n}`)).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes); if (b.length) wins.push(el("div", { className: "premio", textContent: line }));
  w.replaceChildren(el("div", { className: "falta", textContent: t }), ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !OBS ? [el("div", { className: "premio", textContent: T("Practica mientras: camina, apunta a un objeto y vuélvete ese", "Practice meanwhile: walk, aim at an object and become it") })] : [el("div", { className: "premio", textContent: T("Uno busca y los demás se vuelven objetos del pueblo", "One seeks, everyone else becomes an object in town") })]), ...wins);
}
const podioA = [];
function podio() {
  const v = room.view, rank = room.places ?? R.places(v); if (!rank) return; mira.soltar(); calla(); for (const id of ["gente", "top", "tags", "golpe", "miedo"]) if (id !== "tags") $(id).hidden = true; mano.visible = false; const own = rank.find((p) => p.seat === me()), n = rank.length, empate = rank[1] && rank[1].score === rank[0].score;
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : [], lista = el("div", { id: "lista", className: n > 4 ? "muchos" : "" }, ...rank.map((p) => { const s = room.seats[p.seat], q = v.players[p.seat], r = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: String(p.place) }), s.avatar ? el("img", { src: s.avatar, alt: "", referrerPolicy: "no-referrer" }) : el("span", { className: "a", textContent: s.name.replace(/^@/, "").charAt(0).toUpperCase() }), nombre(s.name, true), el("small", { textContent: `${p.score} ${p.score === 1 ? T("punto", "point") : T("puntos", "points")}${room.stakes?.berries?.[p.place - 1] ? ` · +${room.stakes.berries[p.place - 1]} ฿` : ""}` })); r.style.setProperty("--c", color(p.seat)); void q; return r; }));
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`Gana ${arroba(rank[0].seat)}`, `${arroba(rank[0].seat)} wins`) }), ...win, lista, ...(empate ? [el("p", { textContent: T("Con los mismos puntos, va primero quien aguantó más tiempo escondido", "Same points: whoever stayed hidden longer goes first") })] : []), ...(OBS ? [] : [el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })])); $("panel").hidden = false;
  if (parent !== window && !OBS) $("panel").querySelector(".main").onclick = (e) => { e.preventDefault(); parent.postMessage({ ohara: "salir" }, location.origin); };
  podioA.length = 0; const Z = [0, 1.5, -1.5, 3, -3, 4.4, -4.4, 5.8]; rank.forEach((p, k) => { const g = k > 3 ? asientos[p.seat].juguete : asientos[p.seat].gente, y = k === 0 ? 0.8 : k < 3 ? 0.62 : 0, at = { i: p.seat, g, k, x: FUENTE.x - 4.6 + (k > 2 ? 0.9 : 0), y, z: 0.5 + Z[k] * (k > 2 ? 0.82 : 1) }; podioA.push(at); g.anima(k < 1 ? "dance" : k < 3 ? "cheer" : "idle"); g.cara(k < 3 ? "happy" : "idle"); }); corte(); S.ponte(OBS ? "nada" : "calma"); S.efecto("gana"); for (let k = 0; k < 5; k++) setTimeout(() => stage.brillos({ x: FUENTE.x - 5, y: 2.4, z: 0.5 }, 26, CONFETI, { up: 6, spread: 3.6, size: 0.3, life: 1.5 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000); if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
function pintaPodio(dt) {
  for (const a of asientos) a.gente.root.visible = a.juguete.root.visible = false; for (const g of sugars) g.root.visible = false; const ancho = camera.aspect >= 1, s = []; for (const a of podioA) { a.g.root.visible = true; a.g.root.position.set(a.x, a.y, a.z); a.g.root.rotation.y = -PI / 2; a.g.update(dt); s.push({ x: a.x, y: a.y, z: a.z }); } camera.position.set(FUENTE.x - 4.6 - (ancho ? 6.6 : clamp(5.9 / camera.aspect, 8.6, 13.5)), 2.5, 0.5); camera.lookAt(FUENTE.x - 4.6, 1.35, 0.5); camera.fov = ancho ? 46 : 52; const r = $("panel").getBoundingClientRect(), W = mira.W, H = mira.H; if (!$("panel").hidden) camera.setViewOffset(W, H, ancho ? r.width / 2 : 0, ancho ? 0 : r.height / 2, W, H); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); tags.forEach((g, i) => { const a = podioA.find((q) => q.i === i), p = a && project(a.x, a.y - (a.k === 1 || a.k === 2 ? 0.72 : 0.05), a.z); if (!p) return (g.hidden = true); const q = enPodio(g, p[0], p[1]); if (q) g.style.setProperty("--at", `translate(${q[0]}px,${q[1]}px) translateX(-50%)`); }); return s;
}

// ---------- Cada cuadro ----------
let last = ms(), cuadros = 0, medido = ms(), antesM = ""; const visibles = [];
function loop() {
  requestAnimationFrame(loop); const t = ms(), pasó = (t - last) / 1000, dt = Math.min(0.05, pasó); last = t; if (!room || !crew || !mundo || document.hidden) return; encuadra(); cuadros++; if (t - medido > 500) { globalThis.fps = (cuadros * 1000) / (t - medido); if (HASH.has("fps")) { $("fps").hidden = false; pon($("fps"), `${Math.round(globalThis.fps)} fps · ${renderer.info.render.calls} · ${Math.round(renderer.info.render.triangles / 1000)}k · ${dpr}`); } cuadros = 0; medido = t; }
  lento += pasó > 0.024 ? 1 : -0.6; if (lento < 0) lento = 0; if (lento > 50 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); lento = 0; }
  const m = modo(), juega = m === "busca" || m === "esconde" || m === "ensayo"; if (m !== "mira") sola(); document.body.classList.toggle("tele", me() < 0 && Boolean(base) && !ended && (m === "mira" || m === "vuelo")); if (m !== antesM) { antesM = m; cam.vista = undefined; sobre = null; botonK = ""; yo.anda = 0; document.body.dataset.modo = m; $("mira").hidden = !juega; $("que").hidden = true; for (const b of ["uno", "brinca", "palanca"]) $(b).hidden = !juega || SOLO || (b === "palanca" && !mira.tactil); $("gira").hidden = true; if (m !== "busca") mano.visible = false; if (!juega) mira.soltar(); }
  let u = null; if (base && playing() && !ended) u = entra.va(base, now(), R.INTRO); let sombra; if (u === null) { escenario = false; decia = ""; }
  sombra = gente(dt, m); if (juega) jugador(dt, m); else if (m === "intro") sombra = entrada(dt, u ?? 0); else if (m === "mira") sigue(dt); else if (m === "corte") sombra = revela(dt); else if (m === "podio") sombra = pintaPodio(dt); else vuelo();
  ciega(m); if (base) { marcador(m); if (juega) susto(m, t); } else { $("gente").hidden = $("top").hidden = true; $("miedo").style.opacity = 0; } { const r = m === "busca" ? yo : m === "mira" && base && R.busca(base.players[sigueA] ?? {}) ? rastroDe(sigueA) : null; corazon(vistas ? null : r, t); if (vistas) void 0; else if (r || m === "intro") pintaOndas(r); else if (ondas.length) sinOndas(); } if (m !== "podio" && !vistas) nombres(m); if (t > diceHasta) { if (m === "vuelo" && base?.phase === "esconde") dice(T("Se están escondiendo…", "They're hiding…"), T("Aquí tampoco se ve dónde", "You can't see where either"), 0); else $("dice").classList.add("no"); } if (t > notaHasta) $("nota").hidden = true; $("golpe").style.opacity = Math.max(0, Number($("golpe").style.opacity) - dt * 1.6); $("clic").hidden = !(juega && !mira.tactil && !SOLO && !document.pointerLockElement && !paused());
  visibles.length = 0; const tiembla = (o) => { const k = o.tiembla ? (t - o.tiembla) / 420 : 1; return k < 1 ? { ...o, ladea: Math.sin(k * 26) * 0.2 * (1 - k) } : o; }; for (const o of objetos) { if ((escenario || m === "podio") && Math.abs(o.y) < 0.1 && (m === "podio" ? o.x > 2 && o.x < 17 && Math.abs(o.z - 0.5) < 7 : o.x > 1.5 && o.x < 12 && Math.abs(o.z) < 4)) continue; visibles.push(tiembla(o)); }
  if (escenario) { for (const o of UTILERIA) visibles.push(tiembla(o)); if (UTILERIA.extra) visibles.push(tiembla(UTILERIA.extra)); } else if (m === "podio") podioA.slice(0, 3).forEach((a, k) => visibles.push({ k: k ? "tambor" : "caja", x: a.x, y: 0, z: a.z, r: 0.45, giro: 0 })); else for (const v of cosas) visibles.push(v); if ((m === "esconde" || m === "ensayo") && yo.k !== null && cam.d > 0.9) visibles.push({ k: LISTA[yo.k], x: yo.x, y: yo.y, z: yo.z, r: medida(yo.k).r, giro: yo.girado, brinca: yo.brinca, ladea: yo.ladea });
  camera.getWorldDirection(miraA); mundo.late(quieto ? 0 : dt); if (vistas) dos.pinta(stage, dt, vistas.map((w) => ({ box: w.box, pon: () => prepara(w, sombra) }))); else { mundo.objetos(visibles, sombra); stage.pintar(dt); } vivo = true;
}
/** Quien busca no ve nada mientras se esconden. */
function ciega(m) { const c = $("ciego"), on = m === "ciego" && !quieto; if (c.hidden === on) { c.hidden = !on; if (on) { const l = R.ocultos(base).map(arroba); c.querySelector("span").textContent = T(`Se esconden ${l.slice(0, 4).join(", ")}${l.length > 4 ? "…" : ""}`, `Hiding: ${l.slice(0, 4).join(", ")}${l.length > 4 ? "…" : ""}`); } } if (on) pon(c.querySelector("b"), String(Math.max(0, Math.ceil((base.until - now()) / 1000)))); }
/** Escondido y con alguien cerca: se oscurece la orilla y late el corazón. */
function susto(m, t) { let d = 99; if (m === "esconde" && base.phase === "busca") base.players.forEach((p, i) => { const r = rastros.get(i); if (R.busca(p) && r) d = Math.min(d, dist(r, yo)); }); const k = clamp(1.25 - d / 11); $("miedo").style.opacity = k * 0.8; if (!OBS && base.phase === "busca") S.ponte(k > 0.2 || base.until - now() < 15000 ? "tenso" : "juego"); if (k > 0.15 && t - latido > 900 - k * 420) { latido = t; S.efecto("late", k); } }

// ---------- Arranque ----------
function stop(text) { ended = true; mira.soltar(); $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: S.abrir, efectos: (on) => S.callar(!on) }); else if (HASH.has("s")) S.abrir(); else S.callar(true);
{ const p = $("ajuste"), pinta = () => { $("sens").value = sens; pon($("sensn"), sens.toFixed(1)); }; $("engrane").onclick = () => { p.hidden = !p.hidden; if (!p.hidden) mira.soltar(); }; $("listo").onclick = () => (p.hidden = true); $("sens").oninput = (e) => { sens = Number(e.target.value); try { localStorage.setItem("ohara-mira-sens", sens); } catch { /* sin guardar */ } pinta(); }; pinta(); }
if (OBS) for (const id of ["mute", "engrane"]) $(id).hidden = true;
const progress = (p) => ($("bar").firstElementChild.style.width = `${p}%`), espera2 = (f, s) => Promise.race([f, new Promise((q) => setTimeout(q, s))]);

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. */
let ritmo = 1, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; }, copia = (x) => JSON.parse(JSON.stringify(x));
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@tu,@roy,@ana,@beto,@caro").split(",").slice(0, R.MAX), m = { t: "s", me: own, level, mapa: Number(HASH.get("mapa")) || 0, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { if (names.length > 1) m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, dura: Number(HASH.get("dura")) || 60, quietos: HASH.get("quietos") === "1", mapa: Number(HASH.get("mapa")) || 0, lugares: m.seats.map((q) => q.color) }), ve = own < 0 ? Number(HASH.get("sigue") || 0) - 1 : own, vista = () => copia(R.para(R.view(s), ve)); if (HASH.has("busco") && own >= 0) { const r = s.turnos.findIndex((l) => l.includes(own)); if (r > 0) { [s.turnos[0], s.turnos[r]] = [s.turnos[r], s.turnos[0]]; const van = s.turnos[0]; s.players.forEach((p, i) => { const de = van.includes(i); p.rol = de ? "busca" : "esconde"; if (de) { p.x = 11.5; p.z = 0.5; } else if (p.x === 11.5) { p.x = 5.2; p.z = -1.1; } }); } }
  const send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: vista(), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return false; const bit = R.ligero(s, i, d); if (bit) { if (R.toca(s, bit, ve)) { const c = copia(bit); luego(() => pedacito(c)); } } else send(); return true; }; globalThis.__s = s;
  const solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => { if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (any) send(); if (!HASH.has("quieto")) solos(s, t, entraJ); }, 16); estado({ ...m, status: "playing", view: vista() });
}
(async () => {
  try {
    progress(15); const c = await cargar(stage.grad, AVATAR); progress(45); await espera2(Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), 4000).catch(() => {}); await new Promise((f) => setTimeout(f, 30)); mundo = crearMundo(stage); hazMano(); progress(65);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; mira.mide(); encuadra(); document.body.classList.toggle("obs", OBS); if (DEMO) demo(); else estado(room); if (ended && !room.view) return; const todas = [...asientos.flatMap((a) => [a.gente, a.juguete]), ...sugars]; await espera2(Promise.all(todas.map((g) => g.lista)), 8000); progress(88); mundo.objetos(LISTA.map((k, i) => ({ k, x: camera.position.x, y: camera.position.y, z: camera.position.z - 4, r: 0.4, giro: i }))); await stage.calienta(crew, todas); $("hud").hidden = false; requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { const ya = noCargo(e, { T, stop }); if (ya && OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost" || location.hostname === "127.0.0.1") globalThis.ohara = { get room() { return room; }, get base() { return base; }, get modo() { return modo(); }, get cosas() { return cosas; }, get objetos() { return objetos; }, get rastros() { return rastros; }, get sobre() { return sobre; }, yo, mira, pide, stage, R, get asientos() { return asientos; }, get sugars() { return sugars; }, get mundo() { return mundo; }, set ritmo(k) { hora(); ritmo = k; } };
