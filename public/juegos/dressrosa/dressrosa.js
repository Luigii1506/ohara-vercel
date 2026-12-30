// Escondidos en Dressrosa · PRUEBA para sentir los controles y el tamaño del mapa (dueño 2026-12-30: «un juego premium que ya parezca un juego de verdad»). Todo pasa en este aparato, contra computadoras.
//   Buscar: eres Sugar, en primera persona. Esconderme: te ves desde atrás, te vuelves un objeto y aguantas.
//   index.html#modo=busca|esconde  = entra directo · &seed=7 = los mismos lugares · &fps=1 = cuadros por segundo · &quieto=1 = sin computadoras que se muevan
import * as THREE from "three";
import { crearEscena, calm } from "../motor/escena.js";
import { cargar, AVATAR, COLORES } from "../motor/avatar.js";
import { TRAJES } from "../motor/ropa.js";
import { crearMira } from "../motor/mira.js";
import { despierta } from "../motor/sonido.js";
import { crearMundo } from "./mundo.js";
import { TIPOS } from "./objetos.js";
import * as S from "./sonidos.js";
import { SALIDA, PLAZA, ZONAS, RADIO, acomoda, rejilla, caminos, mueve, lugar, rayo, seVe, azarDe } from "./mapa.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), PI = Math.PI, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), corre = (a, b, k) => { let d = (b - a) % (PI * 2); if (d > PI) d -= PI * 2; if (d < -PI) d += PI * 2; return a + d * k; }, dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.4, a.z - b.z);
// Sugar solo camina y toca, por eso es la más rápida: 5.8 m/s contra 5 de una persona y 4.2 de un objeto
const VEL = 5.8, VEL_GENTE = 5, VEL_OBJETO = 4.2, CAMBIOS = 2, BOTE = 6.1, OJOS = 1.62, ALCANCE = 3.3, TOQUE = 480, TIEMPO = 180, MULTA = 10, ESCONDE = 25, AGUANTA = 120, NOMBRES = ["Roy", "Ana", "Beto", "Caro", "Dani"], QUIETO = HASH.has("quieto");
const canvas = $("c"), stage = crearEscena(canvas), { scene, camera, renderer } = stage; $("bar").style.width = "25%"; camera.near = 0.07; scene.add(camera);

// ---------- Controles ----------
let sens = Number(localStorage.getItem("ohara-mira-sens")) || 1; const pide = {};
const mira = crearMira({ caja: $("caja"), palanca: $("palanca"), sirve: () => fase === "cuenta" || fase === "juego", aprieta: (b) => { if (!b) return; pide[b] = performance.now(); $(b)?.classList.add("ap"); }, suelta: (b) => $(b)?.classList.remove("ap"), teclas: { Space: "brinca", KeyE: "uno", KeyR: "gira", Enter: "uno" } });
/** ¿Se acaba de apretar? Un toque de hace poquito todavía cuenta. */
const pidio = (b, ms = 180) => { if (pide[b] && performance.now() - pide[b] < ms) { pide[b] = 0; return true; } return false; };
let dpr = Math.min(devicePixelRatio || 1, mira.tactil ? 1.75 : 2), lento = 0;
function encuadra() { const s = renderer.getSize(new THREE.Vector2()); if (s.x !== mira.W || s.y !== mira.H || renderer.getPixelRatio() !== dpr) { renderer.setPixelRatio(dpr); renderer.setSize(mira.W, mira.H, false); camera.aspect = mira.W / mira.H; } }

// ---------- Se carga ----------
const mundo = crearMundo(stage); $("bar").style.width = "55%"; const crew = await cargar(stage.grad, AVATAR); $("bar").style.width = "80%";
const hazGente = (color, ropa) => { const g = crew.crear({ color, ropa }); g.root.visible = false; scene.add(g.root); return g; };
const JUGUETES = NOMBRES.map((_, i) => hazGente(COLORES[i], TRAJES.luffy.ropa)), YO = hazGente(COLORES[1], TRAJES.luffy.ropa), SUGAR = hazGente(COLORES[1], TRAJES.sugar.ropa);
// La mano de Sugar en primera persona
const mano = new THREE.Group(); { const t = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: stage.grad }), ink = new THREE.MeshBasicMaterial({ color: "#1d1418", side: THREE.BackSide }); ink.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed += normalize(normal) * .007;"); };
  const pon = (g, c) => { const m = new THREE.Mesh(g, t(c)); m.add(new THREE.Mesh(g, ink)); mano.add(m); }, cap = (r, l, x, y, z, rx = 0, rz = 0) => new THREE.CapsuleGeometry(r, l, 6, 14).rotateX(rx).rotateZ(rz).translate(x, y, z);
  pon(new THREE.CylinderGeometry(0.052, 0.068, 0.34, 18).rotateX(-PI / 2).translate(0, 0, 0.27), "#fffaf2"); pon(new THREE.TorusGeometry(0.066, 0.02, 8, 20).translate(0, 0, 0.13), "#ffffff"); pon(new THREE.CylinderGeometry(0.07, 0.1, 0.24, 18).rotateX(-PI / 2).translate(0, 0, 0.34), "#2f7fe0"); pon(new THREE.SphereGeometry(0.082, 18, 14).scale(1, 0.72, 1.1).translate(0, 0, 0.02), "#fffaf2");
  for (const [x, l, y] of [[-0.052, 0.075, 0.004], [-0.018, 0.095, 0.012], [0.018, 0.09, 0.012], [0.052, 0.068, 0.004]]) pon(cap(0.021, l, x * 1.1, y, -0.09 - l * 0.28, -PI / 2, 0), "#fffaf2"); pon(cap(0.023, 0.06, -0.092, 0.012, -0.015, -PI / 2 + 0.2, 0.55), "#fffaf2");
  mano.traverse((o) => (o.frustumCulled = false)); camera.add(mano); mano.visible = false; }
const luzMano = new THREE.PointLight("#fff2dc", 0); void luzMano;

// ---------- La partida ----------
let quietos = HASH.has("quietos") ? HASH.get("quietos") === "1" : localStorage.getItem("ohara-dressrosa-quietos") === "1";
let fase = "carga", rol = "busca", objetos = [], vivos = [], grid = null, red = null, rnd = Math.random, fin = 0, desde = 0, ultimoPii = 0, sugar = null, castigo = 0, golpe = 0, golpeA = null, sobre = null, temblor = null, cae = 0, latido = 0;
const yo = { x: 0, y: 0, z: 0, vy: 0, piso: true, giro: 0, alza: 0, k: null, r: RADIO, h: 1.95, cara: 0, anda: 0, vivo: false }, ahora = () => performance.now();
/** Todo con lo que se choca: lo fijo de su cuadrito y los disfrazados. */
const objs = (x, z) => { const l = grid(x, z); return vivos.length ? [...l, ...vivos.filter((v) => !v.fuera && Math.abs(v.x - x) < 2 && Math.abs(v.z - z) < 2)] : l; };
const todos = () => (rol === "esconde" && yo.k ? [...objetos, ...vivos, yo] : [...objetos, ...vivos]);

/** Un lugar libre para esconderse, con un objeto que ahí sí se ve normal. */
function escondite(lejosDe, min, max, k0) {
  for (let t = 0; t < 400; t++) {
    const z = ZONAS[Math.floor(rnd() * ZONAS.length)]; if (!z.n || z.y % 1 > 0.7 || z.id.startsWith("puesto") || z.id.startsWith("repisa") || z.id.includes("mesa") || z.id === "mostrador") continue; const k = k0 && z.k.includes(k0) ? k0 : k0 ? null : z.k[Math.floor(rnd() * z.k.length)]; if (!k) continue;
    const T = TIPOS[k], x = z.x0 + rnd() * (z.x1 - z.x0), q = z.z0 + rnd() * (z.z1 - z.z0), d = lugar(x, q, z.y, T.r, T.h, [...objetos, ...vivos.filter((v) => !v.fuera)]); if (d === null || (z.orilla > 0.6 && d > 0.35)) continue; const L = Math.hypot(x - lejosDe.x, q - lejosDe.z); if (L < min || L > max) continue; return { k, x, y: z.y, z: q, r: T.r, h: T.h, giro: Math.floor(rnd() * 8) * (PI / 4) + (rnd() - 0.5) * 0.3, zona: z.id };
  } return null;
}
function empieza(r) {
  rol = r; const seed = Number(HASH.get("seed")) || Math.floor(Math.random() * 1e9); rnd = azarDe(seed); vivos = [];
  // Que siempre se pueda llegar a todos lados: si algo tapó un paso, se acomoda otra vez
  for (let t = 0; t < 8; t++) { objetos = acomoda(seed + t * 977, TIPOS); grid = rejilla(objetos); red = caminos(grid); if ([[-9, 0, -7], [-8, 3.6, -7], [4, 3.6, -9], [-15, 0, 7], [-18, 0, 11.7], [-8, 0, 14], [-20, 0, -13], [-8.6, 3.6, -2.8]].every(([x, y, z]) => { const n = red.cercano(x, y, z); return Math.hypot(n.x - x, n.z - z) < 1.6 && Math.abs(n.y - y) < 0.5; })) break; }
  const n = rol === "busca" ? 5 : 4; for (let i = 0; i < n; i++) { const e = escondite(SALIDA, 9, 60) ?? escondite(SALIDA, 5, 60); if (e) vivos.push({ ...e, i, nombre: NOMBRES[i], color: COLORES[i], vivo: true, fuera: false, ruta: null, piensa: 6 + rnd() * 9, salto: rnd() * 6, pasos: 0 }); }
  for (const g of [...JUGUETES, YO, SUGAR]) g.root.visible = false; Object.assign(yo, { ...SALIDA, vy: 0, piso: true, alza: 0, k: null, r: RADIO, h: 1.95, cara: SALIDA.giro, vivo: rol === "esconde", fuera: false, cambios: CAMBIOS, anda: 0 }); yo.giro = PI / 2; yo.cara = -PI / 2; if (rol === "esconde") for (let x = 8.2; x > 3; x -= 0.6) if (lugar(x, 0, 0, 0.6, 1.9, objetos) !== null) { yo.x = x; yo.z = 0; break; } // viendo a la calle (−x), lejos del agua de la fuente
  sugar = rol === "esconde" ? { x: SALIDA.x + 2, y: 0, z: SALIDA.z + 2.6, giro: -PI / 2, ruta: null, espera: 0, ve: 0, plan: null, ultimo: null, golpe: 0, anda: 0, visto: 0 } : null;
  castigo = golpe = cae = 0; golpeA = sobre = temblor = null; fase = "cuenta"; desde = ahora(); fin = 0; ultimoPii = 0; mano.visible = rol === "busca"; $("menu").hidden = true; $("hud").hidden = false; $("gira").hidden = true; $("cuenta").hidden = rol !== "busca"; $("mira").hidden = false; mira.mide(); pide.uno = 0; botonUno(null, true);
  $("faltan").innerHTML = vivos.map((v) => `<i style="--c:${v.color}"></i>`).join("") + (rol === "esconde" ? `<i style="--c:${COLORES[1]};outline:2px solid var(--gold);outline-offset:1px"></i>` : ""); S.ponte("juego"); if (rol === "esconde") { fase = "juego"; YO.root.visible = true; YO.anima("idle"); dice("¡Escóndete! Apunta a un objeto y vuélvete ese", "Sugar cuenta hasta 25", 6); } else dice("Encuentra a los 5 escondidos", "Tocar un objeto normal te quita 10 segundos", 5);
}
let diceHasta = 0; function dice(a, b = "", seg = 2.6) { $("dice").innerHTML = ""; $("dice").append(a); if (b) $("dice").append(Object.assign(document.createElement("small"), { textContent: b })); $("dice").classList.remove("no"); diceHasta = ahora() + seg * 1000; }
let notaHasta = 0; function nota(t, seg = 1.4, c = "#fff6e2") { const n = $("nota"); n.textContent = t; n.style.color = c; n.hidden = false; $("dice").classList.add("no"); diceHasta = 0; notaHasta = ahora() + seg * 1000; }
const MANO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 12V6.500a1.500 1.500 0 0 1 3 0V11m0-5.500V4.500a1.500 1.500 0 0 1 3 0V11m0-5a1.500 1.500 0 0 1 3 0v6m0-3.500a1.500 1.500 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.500a6 6 0 0 1-4.800-2.400L4.500 14.500a1.500 1.500 0 0 1 2.300-1.900L8 14"/></svg>', CAMBIA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10"/></svg>';
let botonera = ""; function botonUno(o, ya = false, sin = "Objeto") { const t = rol === "busca" ? "Tocar" : o ? TIPOS[o.k].es : sin, k = rol + t + Boolean(o); if (k === botonera && !ya) return; botonera = k; $("uno").innerHTML = (rol === "busca" ? MANO : CAMBIA) + `<span style="font-size:${t.length > 8 ? 13 : 17}px;max-width:88px">${t}</span>`; $("uno").classList.toggle("quieto", rol === "esconde" && !o); $("uno").style.background = rol === "esconde" && o ? "#1f8f5ae6" : ""; }

/** Qué tan fuerte y de qué lado se oye algo. */
const oido = () => (rol === "busca" ? { ...yo, y: yo.y + OJOS } : yo), suena = (n, p, f = 1, k = 1) => S.efecto(n, clamp(1.25 - dist(oido(), p) / 26, 0, 1) * k, f, p === yo ? 0 : ((p.x - yo.x) * Math.cos(yo.giro) - (p.z - yo.z) * Math.sin(yo.giro)) / Math.max(1.5, Math.hypot(p.x - yo.x, p.z - yo.z)));
/** De qué lado se oyó, a grandes rasgos: ancho, borroso y un poco chueco a propósito. Más fuerte = más cerca. Nunca marca el objeto (dueño 2026-12-30). */
function arco(p) { const a = Math.atan2(p.x - yo.x, p.z - yo.z) + (Math.random() - 0.5) * 0.6, i = document.createElement("i"); i.style.setProperty("--a", `${((yo.giro - a) * 180) / PI + 180}deg`); i.style.setProperty("--f", clamp(1.15 - dist(yo, p) / 26, 0.2, 1)); $("oye").append(i); setTimeout(() => i.remove(), 1500); }

// ---------- Apuntar ----------
const dir = new THREE.Vector3(), ojo = new THREE.Vector3();
/** El objeto que está en la mira, a la mano. A todos por igual, sean de verdad o no. */
function enMira(max, holgura = 0.16) {
  camera.getWorldDirection(dir); ojo.copy(camera.position); let mejor = null, m = 1e9; for (const o of [...objetos, ...vivos]) {
    if (o.fuera) continue; const dx = o.x - yo.x, dz = o.z - yo.z, d2 = Math.hypot(dx, dz); if (d2 - o.r > max || Math.abs(o.y - yo.y) > 2.6) continue; const T = o.h * 0.5, vx = o.x - ojo.x, vy = o.y + T - ojo.y, vz = o.z - ojo.z, t = vx * dir.x + vy * dir.y + vz * dir.z; if (t < 0.1) continue; const px = vx - dir.x * t, py = vy - dir.y * t, pz = vz - dir.z * t, h = Math.hypot(px, pz) / (o.r + holgura), v = Math.abs(py) / (T + holgura); if (h > 1 || v > 1) continue; const s = t + Math.max(h, v) * 1.2; if (s < m && seVe({ x: ojo.x, y: ojo.y, z: ojo.z }, { x: o.x, y: o.y + T, z: o.z })) { m = s; mejor = o; }
  } return mejor;
}
/** ¿Quien busca lo está viendo? */
function mirado(p, alto = 0.5) { const q = rol === "busca" ? yo : sugar; if (!q) return false; const d = dist(p, q); if (d > 26) return false; const a = Math.atan2(p.x - q.x, p.z - q.z), g = rol === "busca" ? yo.giro + PI : q.giro; let e = Math.abs(((a - g + PI * 3) % (PI * 2)) - PI); if (d > 1.6 && e > (rol === "busca" ? 0.95 : 1)) return false; return seVe({ x: q.x, y: q.y + OJOS, z: q.z }, { x: p.x, y: p.y + alto, z: p.z }); }

// ---------- Las computadoras que se esconden ----------
/** Sigue sus puntos a `v` metros por segundo; regresa true al llegar. */
function sigue(p, v, dt) { let q = v * dt; while (q > 0 && p.ruta?.length) { const n = p.ruta[0], dx = n.x - p.x, dz = n.z - p.z, d = Math.hypot(dx, dz); if (d > 0.01) p.rumbo = Math.atan2(dx, dz); if (d <= q) { p.x = n.x; p.z = n.z; p.y = n.y; q -= d; p.ruta.shift(); } else { p.y += (n.y - p.y) * Math.min(1, q / d); p.x += (dx / d) * q; p.z += (dz / d) * q; q = 0; } } return !p.ruta?.length; }
function escondidos(dt) {
  const t = ahora(), busca = rol === "busca" ? yo : sugar; for (const v of vivos) {
    if (v.fuera) { // ya lo encontraron: corre a la plaza a festejar que ya es él otra vez
      const g = JUGUETES[v.i]; if (!g.root.visible) continue; if (v.susto > 0) { v.susto -= dt; if (v.susto <= 0) { v.ruta = red.ruta(v, { x: PLAZA.x + (v.i % 3) * 1.5, y: 0, z: PLAZA.z + Math.floor(v.i / 3) * 1.6 }) ?? []; g.anima("run"); } } else if (v.ruta) { if (sigue(v, 6, dt)) { v.ruta = null; g.anima("dance"); v.rumbo = -PI / 2; } } g.root.position.set(v.x, v.y, v.z); g.root.rotation.y = v.cara = corre(v.cara ?? 0, v.rumbo ?? 0, Math.min(1, dt * 10)); g.update(dt); continue;
    }
    v.piensa -= dt; if (v.ruta) {
      v.mira = (v.mira ?? 0) - dt; if (v.mira <= 0) { v.mira = 0.12; v.congelado = mirado(v) && dist(v, busca) > 3.4; } // lo ven: se queda quieto como si nada
      if (v.congelado) { v.salto = 0; v.quieto = (v.quieto ?? 0) + dt; if (v.quieto > 5) { v.ruta = null; v.piensa = 5; } } else { v.quieto = 0; v.salto += dt * 10; const p = Math.floor(v.salto / PI); if (p !== v.pasos) { v.pasos = p; suena("salta", v, 1, 0.7); } if (sigue(v, VEL_OBJETO, dt)) { Object.assign(v, v.meta); v.ruta = v.meta = null; v.salto = 0; v.piensa = 9 + rnd() * 12; } else v.giro = corre(v.giro, v.rumbo, Math.min(1, dt * 9)); }
    } else if (v.piensa <= 0 && !QUIETO && !(quietos && (rol === "busca" || tarde()))) { v.piensa = 3 + rnd() * 4; const d = dist(v, busca); if (!mirado(v) && (d < 9 || rnd() < 0.35)) { const e = escondite(v, 4, 17, v.k); if (e && dist(e, busca) > d - 1) { const r = red.ruta(v, e); if (r && r.length < 60) { v.ruta = [...r.slice(1), { x: e.x, y: e.y, z: e.z }]; v.meta = e; v.congelado = false; v.mira = 0; } } } }
    v.brinca = v.salto ? Math.abs(Math.sin(v.salto)) * 0.2 : 0; v.ladea = v.salto ? Math.sin(v.salto) * 0.13 : 0;
  }
  // El ruidito de todos los escondidos, cada 20 segundos
  const e = (t - desde) / 1000; if (fase === "juego" && Math.floor(e / 20) > ultimoPii && (rol === "busca" || e > ESCONDE)) { ultimoPii = Math.floor(e / 20); [...vivos.filter((v) => !v.fuera), ...(rol === "esconde" && yo.vivo ? [yo] : [])].forEach((v, i) => setTimeout(() => { if (fase !== "juego" || v.fuera) return; suena("pii", v, 0.85 + i * 0.09, 1); if (rol === "busca") arco(v); else if (v === yo) dice("Silbaste", "Sugar sabe más o menos por dónde andas", 1.8); if (sugar && dist(v, sugar) < 24) sugar.oyo = { x: v.x, y: v.y, z: v.z, d: dist(v, sugar) }; }, 250 + i * 650)); }
}
function encuentra(v) {
  v.fuera = true; v.ruta = null; v.susto = 1.1; const g = JUGUETES[v.i]; g.root.visible = true; g.anima("idle"); g.cara("ouch", 1.1); g.salto(); v.rumbo = Math.atan2((rol === "busca" ? yo : sugar).x - v.x, (rol === "busca" ? yo : sugar).z - v.z); v.cara = v.rumbo; stage.brillos({ x: v.x, y: v.y + 0.9, z: v.z }, 34, ["#ffc53a", "#fff6e2", v.color], { up: 4.4, spread: 3.2 }); $("faltan").children[vivos.indexOf(v)]?.classList.add("ya"); suena("puf", v);
  if (rol === "busca") { S.efecto("atrapa"); nota(`¡Encontraste a ${v.nombre}!`, 1.6, "#ffc53a"); navigator.vibrate?.(60); } else dice(`Encontró a ${v.nombre}`, "", 2.2); if (rol === "busca" && vivos.every((x) => x.fuera)) setTimeout(() => acaba(true), 1700);
}

// ---------- Sugar, cuando tú te escondes ----------
function buscaSola(dt, e) {
  const q = sugar, g = SUGAR; g.root.visible = true; if (e < ESCONDE) { g.anima("idle"); g.root.position.set(q.x, q.y, q.z); g.root.rotation.y = q.giro = Math.PI / 2; g.update(dt); return; }
  // ¿Te ve moverte?
  q.ve -= dt; if (q.ve <= 0) { q.ve = 0.14; const mueves = yo.anda > 0.8 || !yo.piso, raro = !yo.k; q.tePilla = yo.vivo && (raro || mueves) && dist(yo, q) < (raro ? 24 : 17) && mirado(yo, yo.k ? yo.h * 0.6 : 1.2); if (q.tePilla) { q.visto += 0.14; q.ultimo = { x: yo.x, y: yo.y, z: yo.z }; if (q.visto > 0.4) { if (q.plan?.t !== "caza") { S.efecto("alerta"); dice("¡Sugar te vio!", "Corre o piérdela de vista", 2.4); } q.plan = { t: "caza", hasta: ahora() + 5000 }; } } else q.visto = Math.max(0, q.visto - 0.05); }
  let v = 0; if (q.golpe > 0) { q.golpe -= dt; if (q.golpe <= 0.3 && q.toca) { const o = q.toca; q.toca = null; if (o === yo ? yo.vivo && dist(yo, q) < 2.9 : !o.fuera) { if (o === yo) { yo.vivo = false; YO.root.visible = true; yo.k = null; YO.cara("cry"); S.efecto("no"); stage.brillos({ x: yo.x, y: yo.y + 1, z: yo.z }, 40, ["#ffc53a", "#e4483a", "#fff6e2"], { up: 4.6, spread: 3.4 }); $("faltan").lastChild.classList.add("ya"); nota("¡Sugar te encontró!", 1.8, "#ffc53a"); setTimeout(() => acaba(false), 1800); } else if (o.vivo) encuentra(o); else { o.tiembla = ahora(); suena("no", o); } } } }
  else if (q.plan?.t === "caza") {
    if (ahora() > q.plan.hasta) { q.plan = null; q.ruta = null; } else { const m = q.tePilla || dist(q, yo) < 2 ? yo : q.ultimo, cerca = dist(q, yo) < 2.5 && yo.vivo && (yo.anda > 0.8 || !yo.k || rnd() < dt * 0.9); if (q.tePilla) q.plan.hasta = ahora() + 3500; if (cerca) toca(yo); else { q.recalcula = (q.recalcula ?? 0) - dt; if (q.recalcula <= 0) { q.recalcula = 0.4; q.ruta = red.ruta(q, m)?.slice(1) ?? []; } if (dist(q, m) > 1.2) { sigue(q, 5.6, dt); v = 5.6; } else q.plan.hasta -= dt * 2500; } }
  } else if (q.oyo && (!q.plan || q.plan.t === "zona")) { q.plan = { t: "ve", a: { x: q.oyo.x + (rnd() - 0.5) * 6, y: q.oyo.y, z: q.oyo.z + (rnd() - 0.5) * 6 }, n: 4, ya: new Set() }; q.oyo = null; q.ruta = null; }
  else if (!q.plan) { const Z = ZONAS.filter((z) => z.n && z.id !== q.zona && !z.id.includes("puesto") && !z.id.includes("repisa")), z = Z[Math.floor(rnd() * Z.length)]; q.zona = z.id; q.plan = { t: "zona", a: { x: z.x0 + rnd() * (z.x1 - z.x0), y: z.y, z: z.z0 + rnd() * (z.z1 - z.z0) }, n: 2 + Math.floor(rnd() * 3) }; q.ruta = null; }
  else { if (!q.ruta) q.ruta = red.ruta(q, q.plan.a)?.slice(1) ?? []; if (q.ruta.length) { sigue(q, 4.7, dt); v = 4.7; } else if (q.espera > 0) { q.espera -= dt; if (q.mirando) q.rumbo = Math.atan2(q.mirando.x - q.x, q.mirando.z - q.z); } else if (q.mirando) { const o = q.mirando; q.mirando = null; const Z = ZONAS.find((z) => o.x >= z.x0 - 0.4 && o.x <= z.x1 + 0.4 && o.z >= z.z0 - 0.4 && o.z <= z.z1 + 0.4 && Math.abs(z.y - o.y) < 0.5), raro = o === yo && Z && !Z.k.includes(yo.k); if (rnd() < (o === yo ? (raro ? 0.65 : q.plan.t === "ve" ? 0.16 : 0.12) : o.vivo ? (q.plan.t === "ve" ? 0.36 : 0.2) : 0.12)) toca(o); else q.espera = 0.2; } else if (q.plan.n-- > 0) { const c = todos().filter((o) => !o.fuera && (o !== yo || yo.vivo) && dist(o, q) < 7 && o !== q.antes && !q.plan.ya?.has(o)).map((o) => [o, q.plan.t === "ve" ? dist(o, q.plan.a) + rnd() * 2.5 : rnd()]).sort((a, b) => a[1] - b[1])[0]?.[0]; /* si oyó algo, revisa primero lo que está más cerca del ruido */ if (c) { q.plan.ya?.add(c); q.antes = q.mirando = c; const r = red.ruta(q, c)?.slice(1) ?? []; while (r.length && Math.hypot(r.at(-1).x - c.x, r.at(-1).z - c.z) < 1.5) r.pop(); q.ruta = r; q.espera = 0.7 + rnd() * 0.8; } } else q.plan = null; }
  function toca(o) { q.toca = o; q.golpe = 0.62; q.rumbo = Math.atan2(o.x - q.x, o.z - q.z); g.gesto(rnd() < 0.5 ? "izquierda" : "derecha", 0.4); suena("aire", q); }
  g.anima(v > 5 ? "run" : v ? "walk" : "idle"); q.giro = corre(q.giro, q.rumbo ?? q.giro, Math.min(1, dt * 9)); g.root.position.set(q.x, q.y, q.z); g.root.rotation.y = q.giro; g.update(dt); if (v) { q.anda += dt * v; if (q.anda > 1.7) { q.anda = 0; suena("paso", q, 1.2, 1.6); } }
}

// ---------- Tú ----------
const cam = { d: 4.4, lado: 0.8 };
/** «Quietos»: ya convertido en objeto y con Sugar buscando, nadie se mueve ni cambia. */
const tarde = () => rol === "esconde" && ahora() - desde > ESCONDE * 1000, fijo = () => quietos && tarde() && Boolean(yo.k);
function jugador(dt) {
  const [gx, gy] = mira.toma(sens * (sobre && rol === "busca" ? 0.72 : 1)); yo.giro -= gx; yo.alza = clamp(yo.alza - gy, rol === "busca" ? -1.35 : -1.05, rol === "busca" ? 1.25 : 0.55);
  const quieto = fase !== "juego" || ahora() < castigo || (rol === "esconde" && (!yo.vivo || fijo())), [ax, ay] = quieto ? [0, 0] : mira.anda, s = Math.sin(yo.giro), c = Math.cos(yo.giro), v = rol === "busca" ? VEL : yo.k ? VEL_OBJETO : VEL_GENTE, dx = (ax * c - ay * s) * v * dt, dz = (-ax * s - ay * c) * v * dt, ax0 = yo.x, az0 = yo.z;
  if (!quieto && yo.piso && pidio("brinca")) { yo.vy = BOTE; yo.piso = false; S.efecto("brinco", 0.7); } mueve(yo, dx, dz, dt, { r: yo.k ? Math.min(0.4, yo.r) : RADIO, alto: yo.k ? yo.h : 1.95, objs, menos: yo }); const real = Math.hypot(yo.x - ax0, yo.z - az0) / Math.max(dt, 1e-3); yo.anda = yo.anda + (real - yo.anda) * Math.min(1, dt * 14);
  yo.pasos = (yo.pasos ?? 0) + (yo.piso ? real * dt : 0); if (yo.pasos > (yo.k ? 1.4 : 2)) { yo.pasos = 0; S.efecto(yo.k ? "salta" : "paso", rol === "busca" ? 0.45 : 0.6); }
  if (rol === "busca") {
    cae += (clamp(yo.vy, -8, 8) * 0.004 - cae) * Math.min(1, dt * 10); const paso = (ahora() / 1000) * 10.5, b = yo.anda / VEL * (yo.piso ? 1 : 0) * (calm ? 0 : 1); yo.vista = (yo.vista ?? yo.y) + (yo.y - (yo.vista ?? yo.y)) * Math.min(1, dt * 16); if (Math.abs(yo.vista - yo.y) > 1) yo.vista = yo.y;
    camera.position.set(yo.x, yo.vista + OJOS + Math.sin(paso) * 0.028 * b, yo.z); camera.rotation.set(yo.alza, yo.giro, Math.sin(paso / 2) * 0.004 * b, "YXZ"); camera.fov = 64; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const g = clamp((ahora() - golpe) / 330), e = g < 1 ? Math.sin(g * PI) : 0, m = ahora() < castigo ? Math.sin(ahora() / 40) * 0.012 : 0; mano.position.set(0.27 - e * 0.2 + Math.sin(paso / 2) * 0.012 * b + m, -0.3 + e * 0.17 + Math.abs(Math.cos(paso / 2)) * 0.016 * b + cae, -0.62 - e * 0.36); mano.rotation.set(0.28 - e * 0.5, 0.3 + e * 0.1, -0.12 + e * 0.55);
    sobre = fase === "juego" ? enMira(ALCANCE) : null; if (fase === "juego" && ahora() > castigo && ahora() - golpe > TOQUE && pidio("uno", 260)) { golpe = ahora(); golpeA = sobre; S.efecto("aire"); }
    if (golpeA !== null && ahora() - golpe > 130) { const o = golpeA; golpeA = null; if (o.vivo && !o.fuera) encuentra(o); else if (!o.fuera) { fin -= MULTA * 1000; castigo = ahora() + 650; o.tiembla = ahora(); S.efecto("no"); nota(`−${MULTA} segundos`, 1.1, "#ff8a7a"); $("golpe").style.opacity = 0.75; navigator.vibrate?.([40, 40, 40]); } }
  } else {
    if (yo.anda > 0.7) yo.cara = corre(yo.cara, Math.atan2(yo.x - ax0, yo.z - az0), Math.min(1, dt * 12)); else if (!yo.k) yo.cara = corre(yo.cara, yo.giro + PI, Math.min(1, dt * 5)); if (yo.k) { yo.salto = yo.anda > 0.7 && yo.piso ? (yo.salto ?? 0) + dt * 11 : 0; yo.brinca = Math.abs(Math.sin(yo.salto)) * 0.16; yo.ladea = yo.salto ? Math.sin(yo.salto) * 0.11 : 0; if (yo.anda > 0.7) yo.girado = yo.cara; }
    // La cámara va atrás y se acerca si hay pared
    const alto = yo.k ? Math.max(0.9, yo.h * 0.8) : 1.55, quiere = yo.k ? 3.5 : 4.3, dxC = Math.sin(yo.giro) * Math.cos(yo.alza), dyC = -Math.sin(yo.alza) + 0.1, dzC = Math.cos(yo.giro) * Math.cos(yo.alza), l = Math.hypot(dxC, dyC, dzC), libre = (p) => { let m = quiere; for (const [a, b] of [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.2], [0, -0.2]]) m = Math.min(m, rayo(p.x + c * a, p.y + b, p.z - s * a, dxC / l, dyC / l, dzC / l, quiere + 0.3) - 0.25); return Math.max(0.12, m); }, centro = { x: yo.x, y: yo.y + alto, z: yo.z }, lado = Math.max(0, Math.min(yo.k ? 0.6 : 1.2, rayo(yo.x, yo.y + alto, yo.z, c, 0, -s, 1.5) - 0.35)) * (libre({ x: yo.x + c * cam.lado, y: centro.y, z: yo.z - s * cam.lado }) < 1.1 && libre(centro) > 1.3 ? 0 : 1); cam.lado += (lado - cam.lado) * (lado < cam.lado ? 1 : Math.min(1, dt * 6)); const o = { x: yo.x + c * cam.lado, y: yo.y + alto, z: yo.z - s * cam.lado }, hay = /* sobre el hombro derecho, para que tú nunca tapes a dónde apuntas */ libre(o); cam.d += (Math.min(quiere, hay) - cam.d) * (hay < cam.d ? 1 : Math.min(1, dt * 5)); yo.vista = (yo.vista ?? o.y) + (o.y - (yo.vista ?? o.y)) * Math.min(1, dt * 14);
    camera.position.set(o.x + (dxC / l) * cam.d, yo.vista + (dyC / l) * cam.d, o.z + (dzC / l) * cam.d); camera.lookAt(o.x - dxC * 3, yo.vista + Math.sin(yo.alza) * 3 + 0.35, o.z - dzC * 3); camera.fov = 58; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    if (!yo.k) { YO.anima(yo.vivo ? (yo.anda > 3 ? "run" : yo.anda > 0.5 ? "walk" : "idle") : "idle"); YO.root.position.set(yo.x, yo.y, yo.z); YO.root.rotation.y = yo.cara; YO.root.visible = cam.d > 1.1; YO.update(dt); } else YO.root.visible = false; yo.piso_ = yo.y;
    const gasta = tarde() && Boolean(yo.k), puede = yo.vivo && !fijo() && !(gasta && yo.cambios < 1); sobre = puede ? enMira(4.6, 0.42) : null; botonUno(sobre, false, fijo() ? "Quieto" : gasta ? (yo.cambios ? `Cambios: ${yo.cambios}` : "Sin cambios") : "Objeto"); $("gira").hidden = !yo.k || fijo(); if (sobre && pidio("uno", 260)) { if (gasta) { yo.cambios--; if (sugar && dist(yo, sugar) < 24) sugar.oyo = { x: yo.x, y: yo.y, z: yo.z }; } yo.k = sobre.k; yo.r = TIPOS[yo.k].r; yo.h = TIPOS[yo.k].h; yo.girado = Math.round(yo.cara / (PI / 4)) * (PI / 4); stage.brillos({ x: yo.x, y: yo.y + 0.7, z: yo.z }, 26, ["#fff6e2", "#6fd3cb", "#ffc53a"], { up: 3, spread: 2.4 }); S.efecto("puf"); dice(`Ahora eres: ${TIPOS[yo.k].es}`, gasta ? `Hiciste ruido. Te ${yo.cambios === 1 ? "queda 1 cambio" : "quedan 0 cambios"}` : "Quédate quieto cuando Sugar te vea", 2.6); } if (yo.k && !fijo() && pidio("gira")) { yo.girado += PI / 4; S.efecto("tic"); }
  }
  $("mira").classList.toggle("sobre", Boolean(sobre)); $("que").hidden = !(sobre && rol === "busca"); if (sobre && rol === "busca") $("que").textContent = TIPOS[sobre.k].es;
}

function acaba(gano) {
  if (fase === "fin") return; const seg = Math.max(0, Math.round((ahora() - desde) / 1000)); fase = "fin"; mira.soltar(); $("hud").hidden = true; mano.visible = false; S.ponte("calma"); S.efecto(gano ? "gana" : "pierde"); $("golpe").style.opacity = $("miedo").style.opacity = 0;
  const n = vivos.filter((v) => v.fuera).length; $("titulo").textContent = rol === "busca" ? (gano ? "¡Los encontraste a todos!" : `Encontraste ${n} de ${vivos.length}`) : gano ? "¡No te encontró!" : "Sugar te encontró"; $("texto").textContent = rol === "busca" ? (gano ? `Tardaste ${seg} segundos.` : `Se acabó el tiempo. Faltaron: ${vivos.filter((v) => !v.fuera).map((v) => `${v.nombre} (${TIPOS[v.k].es.toLowerCase()} en ${ZONAS.find((z) => z.id === v.zona)?.es ?? "el pueblo"})`).join(", ")}.`) : gano ? "Aguantaste los 2 minutos." : `Aguantaste ${Math.max(0, seg - ESCONDE)} segundos.`; $("menu").hidden = false;
}

// ---------- Cada cuadro ----------
let antes = ahora(), cuadros = 0, medido = ahora(), segundo = -1; const visibles = [];
function cuadro() {
  requestAnimationFrame(cuadro); const t = ahora(), real = (t - antes) / 1000, dt = Math.min(0.05, real); antes = t; if (document.hidden) return; encuadra(); cuadros++; if (t - medido > 500) { if (HASH.has("fps")) { $("fps").hidden = false; $("fps").textContent = `${Math.round((cuadros * 1000) / (t - medido))} fps · ${renderer.info.render.calls} · ${dpr}`; } globalThis.ohara.fps = (cuadros * 1000) / (t - medido); cuadros = 0; medido = t; }
  lento += real > 0.024 ? 1 : -0.6; if (lento < 0) lento = 0; if (lento > 50 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); lento = 0; }
  if (fase === "menu" || fase === "fin") { const a = Math.sin(t / 9000) * 0.45; camera.position.set(16 + Math.sin(a) * 9, 6.4, 0.5 + Math.cos(a) * 9); camera.lookAt(fase === "menu" ? 2 : 8, 2.2, 0); camera.fov = 56; camera.updateProjectionMatrix(); if (fase === "fin") escondidos(dt); }
  else {
    const e = (t - desde) / 1000; if (fase === "cuenta") { const n = 3 - Math.floor(e); if (n !== segundo) { segundo = n; $("cuenta").textContent = n > 0 ? n : ""; S.efecto(n > 0 ? "tic" : "ya"); } if (e >= 3) { fase = "juego"; $("cuenta").hidden = true; desde = t; fin = t + TIEMPO * 1000; ultimoPii = 0; } } else if (!fin) fin = desde + (ESCONDE + AGUANTA) * 1000;
    jugador(dt); escondidos(dt); if (sugar) { buscaSola(dt, e); const d = dist(yo, sugar), m = e > ESCONDE ? clamp(1.25 - d / 11) : 0; $("miedo").style.opacity = m * 0.8; S.ponte(m > 0.2 || sugar.plan?.t === "caza" ? "tenso" : "juego"); if (m > 0.15 && t - latido > 900 - m * 420) { latido = t; S.efecto("late", m); } if (Math.floor(e) === ESCONDE && segundo !== 99) { segundo = 99; dice("¡Ahí viene Sugar!", quietos ? "Ya nadie se mueve. Suerte" : "Si te mueves cuando te ve, te cacha", 3); S.efecto("alerta"); } }
    if (fase === "juego") { const falta = Math.max(0, Math.ceil(((rol === "esconde" && e < ESCONDE ? desde + ESCONDE * 1000 : fin) - t) / 1000)); $("reloj").textContent = `${Math.floor(falta / 60)}:${String(falta % 60).padStart(2, "0")}`; $("reloj").classList.toggle("poco", falta <= 15); if (rol === "busca" && falta <= 30) S.ponte("tenso"); if (fin && t >= fin && (rol === "busca" || yo.vivo)) acaba(rol === "esconde"); }
    if (t > diceHasta) $("dice").classList.add("no"); if (t > notaHasta) $("nota").hidden = true; $("golpe").style.opacity = Math.max(0, Number($("golpe").style.opacity) - dt * 1.6);
  }
  visibles.length = 0; for (const o of objetos) { const k = o.tiembla ? (t - o.tiembla) / 420 : 1; visibles.push(k < 1 ? { ...o, ladea: Math.sin(k * 26) * 0.2 * (1 - k) } : o); } for (const v of vivos) visibles.push(v); if (rol === "esconde" && yo.k && cam.d > 0.9) visibles.push({ ...yo, giro: yo.girado, piso: yo.piso ? yo.y : 0, brinca: yo.brinca });
  mundo.objetos(visibles, [...vivos.filter((v) => v.fuera && JUGUETES[v.i].root.visible), ...(rol === "esconde" && !yo.k && YO.root.visible ? [{ x: yo.x, y: yo.y, z: yo.z }] : []), ...(sugar && SUGAR.root.visible ? [sugar] : [])]); mundo.late(dt); stage.pintar(dt);
}

// ---------- Botones ----------
const pantalla = () => { S.abrir(); if (!mira.tactil) return; document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.("landscape")).catch(() => {}).finally?.(() => setTimeout(mira.mide, 300)); };
$("busca").onclick = () => { pantalla(); empieza("busca"); }; $("esconde").onclick = () => { pantalla(); empieza("esconde"); }; $("salir").onclick = () => acaba(false); const pintaQuietos = () => { $("libres").setAttribute("aria-pressed", !quietos); $("quietos").setAttribute("aria-pressed", quietos); }; for (const [b, q] of [["libres", false], ["quietos", true]]) $(b).onclick = () => { quietos = q; localStorage.setItem("ohara-dressrosa-quietos", q ? 1 : 0); pintaQuietos(); }; pintaQuietos(); const pintaSens = () => { $("sens").value = sens; $("sensn").textContent = sens.toFixed(1); }; $("sens").oninput = (e) => { sens = Number(e.target.value); localStorage.setItem("ohara-mira-sens", sens); pintaSens(); }; pintaSens();
document.addEventListener("pointerlockchange", () => {}); despierta(S.abrir);
globalThis.ohara = { yo, stage, mira, get fase() { return fase; }, get vivos() { return vivos; }, get objetos() { return objetos; }, get sugar() { return sugar; }, get sobre() { return sobre; }, get red() { return red; }, pide, empieza, acaba, fps: 0, get fin() { return fin; } };
await Promise.race([Promise.all([...JUGUETES, YO, SUGAR].map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); mira.mide(); encuadra(); objetos = acomoda(7, TIPOS); mundo.objetos(objetos); await stage.calienta(crew, [...JUGUETES, YO, SUGAR]); $("bar").style.width = "100%"; $("load").hidden = true; fase = "menu"; S.ponte("calma"); $("menu").hidden = false; if (HASH.get("modo")) empieza(HASH.get("modo")); cuadro();
