// «Kizaru dispara»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en kizaru-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&yo=2][&ver=1][&solo=1][&d=2][&lag=160][&bucle=1][&ya=1][&kizarus=2][&rondas=3][&vidas=0][&balas=15][&dura=60][&disparo=2][&a=@kizaru,@uno,@dos,…]   en este aparato, sin guardar nada (el primero es Kizaru; con `kizarus=2`, los dos primeros)
// Quien corre: palanca (o WASD / flechas) y un botón, Barrida (Espacio). Kizaru: arrastra para apuntar y suelta (con ratón, un clic). Con los tres rayos, tres botones para cambiar (o 1, 2, 3 y clic derecho).
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`R.cuenta`): por eso lo tuyo se ve al instante. A quién le dio la luz y quién
// pasó solo se enseña cuando la sala ya lo dijo o ya pasó `SEGURO`: nadie vuela y luego «se desvuela».
import * as THREE from "three";
import * as R from "./kizaru-reglas.js";
import * as audio from "./kizaru-audio.js";
import { crearCorredor, crearKizaru, crearBots } from "./kizaru-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { acercar, pegado, volar } from "../motor/golpe.js";
import { calm, crearEscena } from "../motor/escena.js";
import { ayudaRaton, crearAtras, enPantalla } from "../motor/atras.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { estilo as estiloMalo } from "../motor/maldad.js";
import { avisos, entrar } from "../motor/sala.js";
import { alto, crearMundo, GRANDE } from "./mundo.js";

const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; }, uno = (l) => l[Math.floor(Math.random() * l.length)];
const CONFETI = ["#ffc53a", "#ff7a45", "#5ad1ff", "#8ee06a", "#ffffff"], ORO = "#d4a72c", CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>', CORAZON = '<svg viewBox="0 0 24 24"><path d="M12 21C5 16 2 12.500 2 8.500A5.300 5.300 0 0 1 12 6a5.300 5.300 0 0 1 10 2.500C22 12.500 19 16 12 21z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera, brillos } = stage, SIZE = 0.72, { hacia } = R;
let mundo, crew, guys = [], podio = [], shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], fichas = [], ended = false, seenPhase = "", vivo = false, quieto = false, countdown = 9;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `ensayo` = la práctica mientras esperas. */
let base = null, eco = null, mios = [], qn = 0, ensayo = null; const dichos = new Set();
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
/** Quiénes son Kizaru, el de la izquierda primero: uno, o dos si así se escogió y hay gente (lo mismo que `create`). Ya jugando lo dice la partida. */
/** Cómo dispara: 1 = con aviso · 2 = al instante · 3 = los tres rayos. */
const modo = () => (room?.view ?? room)?.disparo ?? 1, rapida = () => modo() === 2, tres = () => modo() === 3;
const jefes = () => { const v = room?.view; if (v) return R.jefes(v); const l = (room?.seats ?? []).map((_, i) => i).sort((a, b) => room.seats[a].color - room.seats[b].color); return l.length ? l.slice(0, room.kizarus === 2 && l.length >= R.PARA_DOS ? 2 : 1) : [0]; };
const esK = (i) => jefes().includes(i), soyK = () => propio() >= 0 && esK(propio()), /** Cuántos corren. */ corredores = () => room.seats.length - jefes().length, reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t);
const color = (i) => (esK(i) ? ORO : COLORES[((room.seats[i]?.color ?? i + 1) + 7) % 8]), arroba = (i) => room.seats[i]?.name ?? T("Alguien", "Someone");
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
function cuenta(t) {
  if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); return eco;
}
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };
/** Al final: todos juntos de frente, quien ganó adelante. */
const enFoto = (v) => v?.phase === "fin", ladoFoto = (n) => [Math.ceil(n / 2), n > 5 ? 1 : 1.1], lugarFoto = (v, i) => { const l = v.players.flatMap((p, k) => (p.jefe || k === v.gana ? [] : [k])), k = l.indexOf(i), [m, d] = ladoFoto(l.length); return i === v.gana ? { x: 0, z: 4.6 } : { x: k < m ? 0.15 - (m - k) * d : (k - m + 1) * d - 0.15, z: 2.7 + (k % 2) * 0.25 }; }; // quien ganó, adelante; los demás a los lados, nadie justo detrás
const SEGURO = 280, seguro = (h, t, muestra) => muestra || ensayo || t - h.t >= SEGURO || Boolean(base?.hechos.some((q) => q.key === h.key));
const copia = (x) => JSON.parse(JSON.stringify(x));

// ---------- La gente ----------
const carbones = new Map();
/** El mismo material, tostado: negro con los ojos blancos. */
function carbon(m, cara) {
  const k = `${m.uuid}${cara}`; if (!carbones.has(k)) { const n = m.clone(), antes = m.onBeforeCompile, k0 = m.customProgramCacheKey?.() ?? ""; n.onBeforeCompile = (s, r) => { antes?.call(m, s, r); s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n { float l = dot(diffuseColor.rgb, vec3(.3, .59, .11)); diffuseColor.rgb = ${cara ? "mix(vec3(1.), vec3(.10, .08, .11), smoothstep(.12, .5, l))" : "mix(vec3(.07, .055, .08), vec3(.27, .23, .28), l)"}; }`); }; n.customProgramCacheKey = () => `carbon${cara ? 1 : 0}${k0}`; carbones.set(k, n); } return carbones.get(k);
}
function tuesta(g, on) { if (g.tostado === on || !g.mallas.length) return; g.tostado = on; for (const o of g.mallas) o.material = on ? carbon(o.userData.real, o === g.rostro) : o.userData.real; }
const mueveCuerpo = (g, dt) => { g.update(dt); if (g.tostado && g.rostro) g.rostro.material.map = g.rostro.userData.real.map; };
const listo = (g) => { g.mallas = []; g.root.traverse((o) => { if (!o.isMesh || o.material.side === THREE.BackSide) return; o.userData.real = o.material; g.mallas.push(o); if (o.name === "face" && !g.rostro) g.rostro = o; }); };
function muneco(i, c, kiz) {
  const g = crew.crear({ color: kiz ? "#ffd95e" : c, ropa: TRAJES[kiz ? "kizaru" : "visitante"].ropa, traje: room.seats[i]?.traje }); g.root.scale.setScalar(kiz ? GRANDE : SIZE); scene.add(g.root); g.sombra = mundo.sombra(kiz ? 1.2 : 0.5); g.disco = mundo.disco(c, i === propio()); g.pompa = mundo.burbuja(1.15); scene.add(g.sombra, g.disco); g.disco.visible = false;
  Object.assign(g, { i, kiz, giro: 0, incl: 0, puff: 0, lejos: true, visto: {}, vuelo: null, tostado: false, mallas: [], rostro: null }); g.lista.then(() => listo(g)); return g;
}
const vacia = (g) => { g.sombra.visible = g.disco.visible = g.pompa.visible = false; };
/** Cuántos muñecos hay: los de la mesa y, para practicar o para la muestra, al menos dos que corran. */
const cuantos = () => Math.max(3, room.seats.length);
/** 1.º, 2.º, 3.º. */
const ORD = (n) => (EN ? ["", "1st", "2nd", "3rd"][n] ?? `${n}th` : `${n}.º`);
function seats() {
  const J = jefes(), key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me() + J; if (seats.key === key) return; seats.key = key;
  for (const g of guys) scene.remove(g.root, g.sombra, g.disco, g.pompa); for (const id of ["tags", "marca"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null; $("marca").className = `m${corredores()}`; $("tags").className = room.seats.length > 6 ? "muchos" : "";
  for (let i = 0; i < cuantos(); i++) guys.push(muneco(i, color(i), J.includes(i)));
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i), kiz = J.includes(i), t = el("div", { className: `tag${own ? " me" : ""}${kiz ? " kiz" : ""}`, innerHTML: kiz ? CORONA : "" }); t.append(nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}`, innerHTML: "" }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("i", { className: "pips" }), el("span", { textContent: "0" })); f.style.setProperty("--c", c); fichas.push(f); if (!kiz) $("marca").append(f);
  });
  $("jn").replaceChildren(...[...J].sort((a, b) => (b === me()) - (a === me())).map((j, k) => { const b = nombre(j === me() ? T("TÚ", "YOU") : (room.seats[j]?.name ?? "Kizaru")), s = document.createElement("span"); if (!k) return b; s.append(T("y", "&"), b); return s; })); $("jefe").classList.toggle("dos", J.length > 1); $("jefe").classList.toggle("me", J.includes(me())); document.body.classList.toggle("kizaru", soyK()); $("corre").textContent = CORRE[soyK() ? 1 : 0];
}
/** El camino se arma con su tamaño (crece con cuánta gente corre). Si Ohara cambia la mesa mientras esperan, se quita el anterior. */
let armada = "", base0 = null;
function arma(n) {
  const f = R.campo(Math.max(1, n - jefes().length)), k = `${f.a}`; if (k === armada) return; if (armada) { for (const o of [...scene.children]) if (!base0.has(o)) scene.remove(o); seats.key = ""; ESTRELLAS.length = 0; } else base0 = new Set(scene.children); armada = k; mundo = crearMundo(stage, f);
}

// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, clase = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.className = clase; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => enPantalla(camera, box.copy(p));
const techoAlto = () => (innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine") ? ($("jefe").hidden ? (u !== null ? entra.libre.top : 8) : $("jefe").getBoundingClientRect().bottom) : $("marca").getBoundingClientRect().bottom);
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 14) $("pops").firstChild.remove(); }
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x0, y] = project(at); g.hidden = x0 < -9000; const w = g.offsetWidth / 2 + 5, tope = techoAlto() + g.offsetHeight + 4, x = y < tope ? x0 + (x0 < innerWidth * 0.56 ? 1 : -1) * (w + 26 + innerWidth * 0.03) : x0; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(tope, y)}px) translate(-50%,-100%)`); } // si arriba no cabe, a un lado de su cabeza
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error, soyK(), jefes(), modo()]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: soyK() ? tres() ? T(`Cambia de rayo cuando quieras: el rápido cae al instante y agarra poquito, el normal avisa y agarra más, el grande agarra muchísimo y gasta ${R.GASTA}. ${jefes().length > 1 ? "Son dos Kizarus y comparten los rayos. " : ""}${tactil ? "Arrastra y suelta para disparar." : "Cambias con 1, 2 y 3."}`, `Switch shots anytime: quick lands instantly with a tiny circle, normal warns and covers more, huge covers a lot and uses ${R.GASTA}. ${jefes().length > 1 ? "There are two Kizarus, sharing the same shots. " : ""}${tactil ? "Drag and release to fire." : "Switch with 1, 2 and 3."}`) : jefes().length > 1 ? T("Son dos Kizarus y comparten los rayos. Arrastra para apuntar y suelta para disparar; a quien esté en tu sombra no le das. Practica mientras empieza.", "There are two Kizarus, sharing the same shots. Drag to aim, release to fire; you can't hit anyone in your shade. Practice while you wait.") : T("Tú eres Kizaru: arrastra para apuntar y suelta para disparar. A quien esté en la sombra no le das. Practica mientras empieza.", "You are Kizaru: drag to aim, release to fire. You can't hit anyone in the shade. Practice while you wait.") : `${corredores() > 2 ? (corredores() > 3 ? T("Los 3 primeros en cruzar la línea del fondo ganan 3, 2 y 1 puntos.", "The first 3 to cross the far line get 3, 2 and 1 points.") : T("Los 2 primeros en cruzar la línea del fondo ganan 3 y 2 puntos.", "The first 2 to cross the far line get 3 and 2 points.")) : T("Quien cruza primero la línea del fondo gana 3 puntos.", "The first one across the far line gets 3 points.")} ${rapida() ? T("¡Su luz cae al instante! No te quedes a descubierto.", "His light lands instantly! Don't stay in the open.") + " " : tres() ? T("Tiene tres rayos: la luz de su dedo dice cuál trae.", "He has three shots: the light on his finger shows which one.") + " " : ""}${jefes().length > 1 ? T("Hay dos Kizarus: a salvo de los dos estás donde se juntan las sombras, pegado al refugio. Practica mientras empieza.", "There are two Kizarus: you're safe from both where the shadows overlap, right behind the cover. Practice while you wait.") : T("En la sombra de un refugio la luz no te toca. Practica mientras empieza.", "The light can't touch you in a cover's shade. Practice while you wait.")}` })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const v = room.view, n = rank.length, list = el("div", { id: "lista", className: `${n > 4 ? "muchos" : ""}${n > 6 ? " dos" : ""}` }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], nadie = !won.score;
  const cuantas = (p) => { const n = esK(p.seat) ? v.players[p.seat].score : p.score; return esK(p.seat) ? T(`Kizaru · ${n} ${n === 1 ? "acierto" : "aciertos"}`, `Kizaru · ${n} ${n === 1 ? "hit" : "hits"}`) : T(`${n} ${n === 1 ? "punto" : "puntos"}`, `${n} ${n === 1 ? "point" : "points"}`); };
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: esK(p.seat) ? "" : p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: cuantas(p) }, ...(b[p.place - 1] ? [el("span", { textContent: ` · +${b[p.place - 1]} ฿` })] : []))); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = !nadie && !esK(rank[1]?.seat) && rank[1]?.score === won.score, malo = v.players.map((p, i) => ({ i, n: p.mal ?? 0 })).filter((q) => !esK(q.i)).sort((x, y) => y.n - x.n)[0];
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(nadie || igual ? [el("p", { textContent: nadie ? T("Nadie pasó: gana quien llegó más lejos", "Nobody made it: whoever got the farthest wins") : T("Con los mismos puntos gana quien llegó primero a ese número", "Same points: whoever got there first wins") })] : []), list, ...(malo?.n > 0 ? [estiloMalo(), el("div", { className: "malvado" }, el("span", { textContent: T("😈 El más malo:", "😈 Meanest:") }), el("b", { textContent: arroba(malo.i) }), el("span", { textContent: T(`sacó a ${malo.n} a la luz`, `shoved ${malo.n} into the light`) }))].filter(Boolean) : []), ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big", "jefe", "reloj", "cargas", "balas"]) $(id).hidden = true; $("panel").hidden = false; said = ""; peligro(0); entra.destello("#fff0b0", 0.7); view = null; mundo.limpia(); mundo.ponAgua(null); mundo.luz(1, 0, 9); mundo.ponRefugios([], [], 1); for (const k of [0, 1]) mundo.ponLuz(k, V(), V(), 0, -1, 0, false); mundo.mano.visible = false; for (const e of ESTRELLAS) e.visible = false;
  // Los tres primeros en sus tarimas; los demás atrás, parejos y siempre a la vista.
  const Z0 = 3, atras = n - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.22); if (atras > 0) { const largo = atras > 1 ? 2 * (1 + ((atras - 1) >> 1) * 1.22) + 1.4 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.61 : 0, d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(largo, 2.5, 1.3).translate(centro, 1.25, Z0 - 2.4), mundo.toon("#a9713e"), 0.035); mundo.pon(d, new THREE.BoxGeometry(largo + 0.1, 0.12, 1.4).translate(centro, 2.5, Z0 - 2.4), mundo.toon("#7fb552"), 0.02); scene.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], kiz = esK(p.seat), c = color(p.seat), h = k < 3 ? [1.25, 0.8, 0.5][k] : 2.56, x = k < 3 ? [0, -1.85, 1.85][k] : lugar(k - 3), z = Z0 + (k < 3 ? 0.7 : -2.3); if (k < 3) { const d = new THREE.Group(); mundo.pon(d, new THREE.CylinderGeometry(0.72, 0.8, h, 32).translate(0, h / 2, 0), mundo.toon(c), 0.03); mundo.pon(d, new THREE.CylinderGeometry(0.8, 0.8, 0.09, 32).translate(0, h - 0.04, 0), mundo.toon("#ffe9b0"), 0.02); d.position.set(x, 0, z); scene.add(d); podio.push(d); }
    vacia(g); tuesta(g, false); g.podio = V(x, h, z); g.sube = k > 2 && n > 6 && k % 4 > 1; g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(kiz ? SIZE * 1.18 : SIZE); g.root.rotation.set(0, k < 3 ? [0, 0.25, -0.25][k] : 0, 0); if (k > 2) tags[p.seat].classList.add("mini"); g.anima(k === 0 ? "dance" : kiz ? "sit" : k < 3 ? "wave" : k === n - 1 ? "sit" : "idle"); g.cara(k === 0 ? "happy" : kiz || k === n - 1 ? "cry" : "open");
  }); guys.slice(room.seats.length).forEach((g) => { g.root.visible = false; vacia(g); });
  audio.ponte("calma"); audio.volumen(0.14); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, 3.2, Z0 + 1.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}

// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!crew) return; const otra = armada; arma(m.seats.length); const antesK = seats.key; seats(); if (vivo && (otra !== armada || antesK !== seats.key)) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.pompas(p.clone().setY(0.8), 8); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); if (seenPhase !== v.phase) { const antes = seenPhase; seenPhase = v.phase; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. `l` = hacia dónde apunta el Kizaru `i`. */
function pedacito({ m, l, i = jefes()[0], k }) {
  if (!playing() || base?.phase !== "play") return; if (l) { for (const v of [base, eco]) if (v?.players[i]) { v.players[i].mira = { x: l[0], z: l[1] }; if (k) v.players[i].bala = k; } return; }
  const p = base.players[m.i]; if (!p || m.q <= p.q) return; p.q = m.q; R.forma(base, m); eco = null; if (m.i === me()) { qn = Math.max(qn, m.q); mios = mios.filter((q) => q.q > m.q); }
}
/** Nada de lo de antes cuenta: se ve como si apenas llegáramos. */
function olvida() { mundo.limpia(); mios = []; base = eco = null; dichos.clear(); suena.clear(); for (const g of guys) { g.lejos = true; g.visto = {}; g.root.visible = true; } }
function pausa() { quieto = paused(); $("pausa").hidden = !room.pausedAt || ended; $("big").hidden = true; audio.volumen(paused() ? 0.06 : 0.3); mios = []; }
function phase(v, antes) {
  countdown = 9; mios = []; tags.forEach((t) => t.classList.remove("out")); if (v.phase === "intro") { audio.ponte("calma"); audio.volumen(0.3); }
  if (v.phase === "play") { suena.clear(); dichos.clear(); view = null; mundo.limpia(); for (const g of guys) { g.lejos = true; g.visto = {}; } audio.volumen(0.3); } if (v.phase === "fin") { suena.clear(); audio.ponte("nada"); }
  if (v.phase === "over") { ended = true; setTimeout(podium, antes ? 300 : 0); } controles();
}

// ---------- Lo que acaba de pasar: se ve y se oye una vez ----------
const CORRE = [T("¡CORRE!", "RUN!"), T("Recarga", "Reloading")];
const DICHOS_K = () => [T("Uuuy… qué miedooo", "Ooooh… scaryyy"), T("¿A dónde vaaan?", "Where are you goiiing?"), T("Qué lentos sooon", "Sooo slow"), T("Ya te vi, ya te viii", "I seeee you")], AYES = () => [T("¡Ayyy!", "Owww!"), T("¡Quemaaa!", "Hot hot hot!"), T("¡Mi gorra!", "My hat!"), T("¡Otra vez nooo!", "Not agaaain!"), T("¡Mamáaa!", "Mommyyy!")];
let habla = null; /** Lo dice cualquiera de los Kizarus. */ const dice = (text, ms = 1500) => (habla = { text, i: uno(jefes()), hasta: performance.now() + ms });
/** Apuntando, al otro Kizaru lo ves más chico y en la orilla: a tu lado te tapaba la pista. */
const tamK = (i) => (enMano() && i !== me() ? GRANDE * 0.6 : GRANDE);
const cabezaK = (i) => { const g = guys[i]; return V(g.root.position.x, g.root.position.y + 1.62 * tamK(i), g.root.position.z); };
/** La punta de su dedo: de ahí sale la luz. En su propia pantalla, la de su mano. */
const dedo = (i = jefes()[0]) => { if (enMano() && i === me()) return mundo.mano.userData.punta.clone().applyMatrix4(mundo.mano.matrixWorld); const g = guys[i], a = g.giro, s = tamK(i); return V(g.root.position.x + Math.sin(a) * 0.95 * s - Math.cos(a) * 0.42 * s, g.root.position.y + 0.98 * s, g.root.position.z + Math.cos(a) * 0.95 * s + Math.sin(a) * 0.42 * s); };
/** Al instante no hay aviso: Kizaru ya está volteando hacia donde cae y su mano da el tirón en ese momento. */
function alTiro(h, at) { const g = guys[h.i]; if (!g) return; (g.miraA ??= V()).copy(at); g.giro = Math.atan2(at.x - donK(h.i), at.z - mundo.ZK); if (h.i === me()) tironMano = 1; mundo.dibujo("luz", dedo(h.i), { de: 0.6, a: 2.6, vida: 0.2, orden: 10 }); }
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio(), K = !muestra && soyK();
  for (const h of v.hechos) {
    const key = muestra + h.key, nuevo = !dichos.has(key), pronto = vivo && t - h.t < 900, mio = K && (h.i ?? yo) === yo; // `mio` = lo tiré yo
    if (h.h === "cae") {
      const at = V(h.x, 0, h.z), cerca = yo >= 0 && !K ? clamp(1.25 - guys[yo].root.position.distanceTo(at) / 9, 0.25, 1) : 0.85;
      if (nuevo) { dichos.add(key); if (pronto) { mundo.rayo(dedo(h.i), at, { r: h.r, y: 0.1 }); audio.efecto("rayo", cerca); if (h.k === 3) audio.efecto("grande", cerca); if (h.k === 2) { audio.efecto("rapido", cerca); alTiro(h, at); } shake = Math.max(shake, cerca * (h.k === 3 ? 1.1 : 0.75)); if (h.id) { audio.efecto("pega", cerca); mundo.golpea(h.id); } } }
      if (mio && !dichos.has(`${key}s`) && (h.k === 2 || seguro(h, t, muestra))) { dichos.add(`${key}s`); if (pronto) for (const [i, id] of h.tapa ?? []) { const p = guys[i]?.root.position; if (p) pop(id ? T("¡Lo tapó!", "Blocked!") : T("En su burbuja", "In their bubble"), p.clone().setY(2.1), "chico", "#9fd0ff"); } } // por qué no le dio: se dice arriba de quien se salvó
      if (h.m.length && !dichos.has(`${key}m`) && ((mio && h.k === 2) || seguro(h, t, muestra))) {
        dichos.add(`${key}m`); if (!pronto) continue; audio.efecto("vuela", h.m.includes(yo) ? 1 : 0.7); if (mio) { audio.efecto("punto"); if (h.m.length > 1) big(h.m.length === 2 ? T("¡Doble!", "Double!") : T(`¡${h.m.length} de un tiro!`, `${h.m.length} in one shot!`), 1.1); navigator.vibrate?.([20, 30, 60]); }
        h.m.forEach((i, k) => { const p = guys[i]?.root.position; if (!p) return; brillos(p.clone().setY(0.9), 12, ["#ffffff", "#ffe04a", "#ff9a1e"], { up: 4, spread: 3.4, size: 0.32, life: 0.6 }); pop(i === yo ? T("¡ZAS!", "ZAP!") : uno(AYES()), p.clone().setY(2), i === yo ? "malo" : mio ? "yo" : "", i === yo ? null : color(i)); const c = h.por[k]; if (i === yo) { const q = h.v?.[k] ?? -1; shake = 1.1; navigator.vibrate?.([140, 50, 90]); audio.efecto("tedio"); big(c >= 0 ? T(`¡${arroba(c)} te sacó de la sombra!`, `${arroba(c)} shoved you into the light!`) : ensayo || q < 0 ? T("¡Te dio la luz!", "The light got you!") : !q ? T("¡Quedaste fuera!", "You're out!") : q === 1 ? T("¡Te queda 1 vida!", "1 life left!") : T(`¡Te quedan ${q} vidas!`, `${q} lives left!`), 1.4, "mal"); } else if (yo >= 0 && c === yo) { big(T(`¡Sacaste a ${arroba(i)}!`, `You got ${arroba(i)} zapped!`), 1.1); audio.efecto("malo"); } });
      }
      continue;
    }
    if (!nuevo || ((h.h === "pasa" || (h.h === "moja" && !h.m.includes(yo))) && !seguro(h, t, muestra))) continue; dichos.add(key); if (!pronto) continue; const mia = h.i === yo || h.j === yo, k = mia || yo < 0 ? 1 : 0.4, p = guys[h.i]?.root.position;
    if (h.h === "apunta") { audio.efecto("carga", K || yo < 0 ? (K && !mio ? 0.4 : 0.8) : 1); if (p) mundo.dibujo("luz", dedo(h.i), { de: 0.4, a: h.k === 3 ? 4.5 : 2, vida: h.k === 3 ? 0.34 : 0.2, orden: 10 }); }
    if (h.h === "barre") { audio.efecto("barre", k * 0.9); mundo.humo(p.clone().setY(0.1), 4, { tipo: "polvo", size: 0.55, spread: 0.9, vida: 0.4 }); }
    if (h.h === "topa") { const at = V(h.x, 0.8, h.z); mundo.dibujo("pega", at, { de: 0.5, a: 1.7, vida: 0.25 }); audio.efecto("topa", k); shake = Math.max(shake, mia ? 0.7 : 0.2); if (h.j === yo) { big(T(`¡${arroba(h.i)} te barrió!`, `${arroba(h.i)} slid into you!`), 1, "mal"); navigator.vibrate?.([80, 40, 80]); } else if (h.i === yo) pop(T("¡Con permiso!", "Coming through!"), at.clone().setY(2), "yo"); }
    if (h.h === "moja") { for (const i of h.m) { const q = guys[i]?.root.position; if (q) mundo.chapuzon(q); } audio.efecto("chapuzon", h.m.includes(yo) || yo < 0 ? 1 : 0.5); if (h.m.includes(yo)) { big(T("¡Te llevó el agua!", "The water got you!"), 1.4, "agua"); navigator.vibrate?.([90, 40, 90]); } }
    if (h.h === "listo") { audio.efecto("listo", 0.9); if (K) navigator.vibrate?.(25); else if (!muestra && Math.random() < 0.5) dice(uno(DICHOS_K()), 1300); }
    if (h.h === "pasa") { const at = V(h.x, 0.9, -mundo.B); brillos(at, 26, CONFETI, { up: 5, spread: 3.4, size: 0.36, life: 1 }); mundo.onda(V(h.x, 0.05, -mundo.B - 0.4), { r: 2.2, color: "#ffe04a" }); audio.efecto(h.i === yo ? "gana" : "punto", k); if (h.n) pop(`+${h.n}`, at.clone().setY(2.3), h.i === yo ? "yo" : "", h.i === yo ? "#ffe04a" : color(h.i)); if (!muestra) { big(h.i !== yo ? T(`¡${arroba(h.i)} llegó ${ORD(h.k)}!`, `${arroba(h.i)} is ${ORD(h.k)}!`) : ensayo ? T("¡PASASTE!", "YOU MADE IT!") : T(`¡LLEGASTE ${ORD(h.k)}!`, `YOU'RE ${ORD(h.k)}!`), h.i === yo ? 1.5 : 1.1, h.i === yo ? "oro" : "paso"); if (h.i === yo) navigator.vibrate?.([30, 30, 140]); if (Math.random() < 0.6) dice(uno([T("Uy, se me fueee", "Oops, missed that ooone"), T("Qué rápidooo", "So faaast"), T("Ese no contabaaa", "That one didn't couuunt")]), 1500); } }
    if (h.h === "brilla") { mundo.destello(0); audio.efecto("destello"); entra.destello("#fffbe0", 0.95); shake = 1; if (!muestra) { big(T("¡Se acabó el tiempo!", "Time's up!"), 1.4, "mal"); dice(T("Se tardarooon", "Too sloooow"), 1500); } if (h.m.includes(yo)) navigator.vibrate?.([60, 30, 60]); }
  }
}

// ---------- Correr, apuntar y el botón ----------
let rumboD = -1, pegaYa = 0, mandado = 0, apunto = null, porTirar = [], miraMandada = [0, 0], falla = 0, tiros = 0;
/** `apunto` = Kizaru: { x, y: pantalla, id, desde, movio, raton } mientras está apuntando. */
function manda(m) { mandado = performance.now(); if (ensayo) { R.move(ensayo, me(), m, Math.max(m.t ?? 0, Math.ceil(ensayo.ya))); return deLaSala(copia(R.view(ensayo))); } if (!m.a) { const { q, t, d, g, f, w, v, k } = m; mios.push({ i: me(), q, t, ...(f ? { f, ...(k ? { k } : {}), ...(v ? { v } : {}) } : v ? { w, v } : { d, ...(g ? { g } : {}) }) }); eco = null; } sala.jugada(m); }
/** Lo que Kizaru ve es lo que cuenta: al caer cada rayo suyo le dice a la sala a quiénes tenía adentro del aro (y un poquito antes, por si el internet va lento). */
const dije = new Map();
function miraQuien(v, t) {
  for (const w of v.tiros) { if (w.i !== me() || t < w.at - R.ANTES) continue; const l = R.dentro(v, w.x, w.z, w.at, w.i, w.k).da; // y a quien todavía se VE adentro, aunque ya se sepa que se movió (la sala revisa que sea posible)
    v.players.forEach((p, i) => { const o = guys[i]?.root.position; if (!l.includes(i) && !R.ausente(p, t) && t >= p.inm && Math.hypot(o.x - w.x, o.z - w.z) < R.alcance(w.k) + R.ROCE && !R.salvo(v, o.x, o.z, t, w.i)) l.push(i); }); const k = l.join(); if ((dije.get(w.id) ?? "") !== k) manda({ q: ++qn, t: Math.round(t), w: w.id, v: l }); dije.set(w.id, k); }
  if (dije.size > 12) dije.delete(dije.keys().next().value);
}
/** A quiénes se VE adentro del aro en este instante: los que dicen las reglas y los que todavía se dibujan ahí. */
function veo(v, t, x, z, i) { const l = R.dentro(v, x, z, t, i, 2).da; v.players.forEach((p, k) => { const o = guys[k]?.root.position; if (!l.includes(k) && !R.ausente(p, t) && t >= p.inm && Math.hypot(o.x - x, o.z - z) < R.FINO + R.ROCE && !R.salvo(v, o.x, o.z, t, i)) l.push(k); }); return l; }
/** En cada cuadro: manda lo que cambió. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || t >= v.until || ended) { pegaYa = 0; porTirar = []; return; } const ms = performance.now();
  if (p.jefe) {
    miraQuien(v, t); const a = blancoMio(), espera = (f) => ms - f.desde <= (f.k === 2 ? 130 : (v.balas || (v.rec && v.rec - t < 330) ? 330 : 120) + (f.sigue ? R.ENTRE : 0)); // el tiro que sigue espera a que salga el de antes; al instante casi no: para entonces la persona ya va en otro lado
    if (porTirar.length) { if (R.dispone(v, t, me())) { const f = porTirar.shift(), k = R.bala(v, me(), f.k); miraMandada = f; if (++tiros > 3) $("cargas").classList.add("sabe"); manda({ q: ++qn, t: Math.round(t), f: [f[0], f[1]], ...(tres() ? { k: f.k } : {}), ...(k === 2 ? { v: veo(v, t, f[0], f[1], me()) } : {}) }); return; } const n = porTirar.length; porTirar = porTirar.filter(espera); if (porTirar.length < n) { falla = ms; audio.efecto("click"); } }
    if (a && ms - mandado > 90 && Math.hypot(a[0] - miraMandada[0], a[1] - miraMandada[1]) > 0.15) { miraMandada = a; manda({ q: ++qn, a, ...(tres() ? { k: miTipo() } : {}) }); } return;
  }
  rumbea(); if (pegaYa) { if (R.puede(v, p, t)) { pegaYa = 0; return manda({ q: ++qn, t: Math.round(t), d: rumboD, g: 1 }); } if (ms - pegaYa > 260) pegaYa = 0; } if (rumboD !== p.d && ms - mandado > (rumboD < 0 ? 25 : 70)) manda({ q: ++qn, t: Math.round(t), d: rumboD });
}
/** Con los tres rayos: el que traigo escogido (1 normal · 2 rápido · 3 grande) y el orden de los botones. Al cambiar se le dice a la sala, para que los demás vean la luz de mi dedo. */
let miBala = 1; const FILA = [2, 1, 3], miTipo = () => (tres() ? miBala : modo());
function escoge(k) { if (!tres() || !soyK() || ended || miBala === k) return; miBala = k; audio.efecto("cambia", k); navigator.vibrate?.(12); if (base?.phase === "play" && !paused()) { const m = R.miraDe(base, me()); manda({ q: ++qn, a: blancoMio() ?? [m.x, m.z], k }); } pintaBalas(eco ?? base); }
let balasK = ""; /** Encendido = el que va a salir. El grande se apaga si ya no alcanzan los rayos: ahí sale el normal. */
function pintaBalas(v) { const n = v?.balas ?? 99, va = v ? R.bala(v, me(), miBala) : miBala, key = `${va}|${miBala}|${n >= R.GASTA}`; if (key === balasK) return; balasK = key; for (const b of $("balas").querySelectorAll("button")) { const k = Number(b.dataset.k); b.classList.toggle("on", k === va); b.classList.toggle("quiero", k === miBala && k !== va); b.classList.toggle("no", k === 3 && n < R.GASTA); b.setAttribute("aria-pressed", k === miBala); } }
for (const b of $("balas").querySelectorAll("button")) b.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); audio.abrir(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); } escoge(Number(b.dataset.k)); });
const rayoC = new THREE.Raycaster(), PLANO = new THREE.Plane(Y, -0.5), punto = V();
/** De la pantalla al camino. Se apunta a la altura del cuerpo: tocas a la persona y le apuntas a ella. */
function alSuelo(x, y) { rayoC.setFromCamera({ x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 }, camera); if (!rayoC.ray.intersectPlane(PLANO, punto)) return null; return [Math.round(clamp(punto.x, -mundo.A - 0.4, mundo.A + 0.4) * 100) / 100, Math.round(clamp(punto.z, -mundo.B - 0.4, mundo.B + 0.4) * 100) / 100]; }
/** Con el dedo, la mira se asoma arriba de él SOLO si lo arrastras: un toque, aunque sea lento, cae donde tocaste. Acostado sube menos: ahí 52 px eran más de 10 metros. */
const levanta = () => (!apunto || apunto.raton || !apunto.movio ? 0 : Math.min(52, innerHeight * 0.085) * suave((performance.now() - Math.max(apunto.movio, apunto.desde + 140)) / 170));
/** Al levantar el dedo se resbala tantito: si casi no se movía, vale a donde apuntaba hace `TEMBLOR` ms. */
const TEMBLOR = 60;
function firme() { const a = apunto; if (!a || a.raton) return; const h = performance.now() - TEMBLOR, q = a.huella.findLast((o) => o.t <= h) ?? a.huella[0]; if (q && Math.hypot(a.x - q.x, a.y - q.y) < 14) { a.x = q.x; a.y = q.y; } }
const blancoMio = () => (apunto && soyK() ? alSuelo(apunto.x, apunto.y - levanta()) : null);
/** Mientras espera a los demás: si eres Kizaru, corren contra ti; si corres, Kizaru dispara con calma. */
let bots = null;
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = Math.max(2, guys.length); ensayo = R.create(n, (Math.random() * 2 ** 32) >>> 0, t, { level: 1, kizarus: jefes().length, disparo: modo(), lugares: Array.from({ length: n }, (_, i) => room.seats[i]?.color ?? 50 + i) }); R.advance(ensayo, t); ensayo.hasta = 0;
  bots = ensayo.players.map((p, i) => (i === me() ? null : p.jefe ? crearKizaru(i, 0.15) : crearCorredor(i, 0.3))); olvida(); deLaSala(copia(R.view(ensayo)));
}
function practican(t) { if (!ensayo || !base || base.phase !== "play") return; let hubo = false; for (const p of ensayo.players) if (p.paso && t - p.paso > 1700) { Object.assign(p, { paso: 0, lug: 0, x: 0, z: ensayo.b - 0.75, t: ensayo.ya, d: -1, f: 24, inm: t + R.PARPADEA }); hubo = true; } const v = cuenta(t); bots.forEach((b, i) => { const d = b?.(v, t); if (d) hubo = R.move(ensayo, i, { ...d, q: ensayo.players[i].q + 1, t }, t) || hubo; }); let w; while (ensayo && (w = R.wakeAt(ensayo)) !== null && w <= t) { R.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") return practica(); } if (hubo) deLaSala(copia(R.view(ensayo))); }
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Set();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended && !soyK(), cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() {
  const juegan = me() >= 0 && propio() >= 0 && !ended && u === null, corro = juegan && !soyK(); $("pad").hidden = !corro; $("palanca").hidden = !corro || (!tactil && !palo.puesta); $("teclas").hidden = !corro || tactil; $("cargas").hidden = !juegan || !soyK() || tres(); $("balas").hidden = !juegan || !soyK() || !tres(); /* con los tres rayos, sus botones: cuántos quedan ya sale arriba y así el camino se ve más grande */ // Kizaru: cómo se juega va en su cajita de luces, nunca en dos letreros
  $("cargas").querySelector("small").textContent = tactil ? T("Arrastra para apuntar, suelta para disparar", "Drag to aim, release to fire") : T("Mueve el ratón para apuntar, clic para disparar", "Move the mouse to aim, click to fire"); if (!tactil) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr · <kbd>Espacio</kbd> barrida", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run · <kbd>Space</kbd> slide") + ayudaRaton(T, "es barrida", "slides"); if (corro && !palo.puesta) palo.reposo();
}
/** Hacia dónde apunta el dedo o las teclas, visto desde la cámara. */
function rumbea() {
  if (palo.puesta) { rumboD = Math.hypot(palo.dx, palo.dy) < 9 ? -1 : R.rumbo(...atras.mundo(palo.dx, palo.dy)); return; }
  const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0), x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"), y = h("KeyS", "ArrowDown") - h("KeyW", "ArrowUp"); rumboD = x || y ? R.rumbo(...atras.mundo(x, y)) : -1;
}
const golpea = (on) => { $("pega").classList.toggle("on", on); if (on) pegaYa = performance.now(); };
/** Ya no hay dedos en la pantalla: el botón no puede seguir apretado. */
function sinDedos() { if (deDedo.size) golpea(false); deDedo.clear(); dedos.clear(); atras.sinDedos(); if (apunto && !apunto.raton) apunto = null; }
/** Cada dedo apunta y tira al soltarse: con dos pulgares no se pierde ninguno. Se ve la mira del último. */
const dedos = new Map(), suelta = () => { firme(); const f = blancoMio(); if (f) { f.desde = performance.now(); f.k = miTipo(); f.sigue = porTirar.length > 0; porTirar = [...porTirar.slice(-1), f]; } };
/** Quien corre lo ve desde atrás y arriba de su personaje, siempre hacia la meta (motor/atras.js). */
const atras = crearAtras({ camera, sirve: () => me() >= 0 && !ended && !soyK() && !$("pad").hidden, golpe: golpea, base: -PI / 2, sube: [-0.3, 0.6] });
addEventListener("pointerdown", (e) => {
  if (atras.atrapado()) return; if (e.pointerType === "mouse" && e.button === 2 && soyK() && tres()) return escoge(FILA[(FILA.indexOf(miBala) + 1) % 3]); if (e.target.closest?.("#mute,a,#panel,#load,#sonidos") || (e.pointerType === "mouse" && e.button)) return; audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); } window.focus();
  if (soyK()) { if (ended) return; const raton = e.pointerType === "mouse", ms = performance.now(); if (e.isPrimary) dedos.clear(); apunto = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, id: e.pointerId, desde: ms, movio: 0, raton, huella: [{ t: ms, x: e.clientX, y: e.clientY }] }; if (raton) suelta(); else dedos.set(e.pointerId, apunto); return; }
  if (e.isPrimary) { sinDedos(); palo.suelta(); } if (!e.target.closest?.("#pega")) return void (atras.abajo(e) || palo.abajo(e)); if (me() < 0 || ended) return; deDedo.add(e.pointerId); golpea(true);
}, { passive: false });
addEventListener("pointermove", (e) => { if (!soyK()) return; if (e.pointerType === "mouse") { apunto = { ...(apunto ?? { desde: 0, movio: 1 }), x: e.clientX, y: e.clientY, id: e.pointerId, raton: true }; return; } const a = dedos.get(e.pointerId); if (!a) return; a.x = e.clientX; a.y = e.clientY; const ms = performance.now(); a.huella.push({ t: ms, x: a.x, y: a.y }); if (a.huella.length > 24) a.huella.shift(); if (!a.movio && Math.hypot(a.x - a.x0, a.y - a.y0) > 14) a.movio = ms; }, { passive: true });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { if (deDedo.delete(e.pointerId)) golpea(false); const a = dedos.get(e.pointerId); if (!a) return; dedos.delete(e.pointerId); const otro = apunto; apunto = a; if (type === "pointerup") suelta(); apunto = otro === a ? [...dedos.values()].at(-1) ?? null : otro; });
const GOLPE = new Set(["Space", "KeyJ", "Enter", "KeyE"]);
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey) return; const n = /^(?:Digit|Numpad)([123])$/.exec(e.code); if (n) return escoge(FILA[n[1] - 1]); const a = GOLPE.has(e.code), m = /^(Key[WASD]|Arrow)/.test(e.code); if (!a && !m) return; if (e.target.closest?.("#sonidos,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (soyK()) { if (a) suelta(); return; } if (a) golpea(true); else { teclas.add(e.code); rumbea(); } });
addEventListener("keyup", (e) => { if (GOLPE.has(e.code)) golpea(false); if (teclas.delete(e.code)) rumbea(); });
addEventListener("blur", () => { teclas.clear(); rumbea(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); sinDedos(); palo.suelta(); pegaYa = 0; apunto = null; rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): Sabaody con el nombre · Kizaru llega como un rayo · una jugada de muestra y 3, 2, 1. */
const E = { kizaru: R.TOMAS.lugar, muestra: R.TOMAS.lugar + R.TOMAS.kizaru }, MFIN = 5700, entra = crearEntrada(); let u = null;
/** La muestra son las reglas de verdad con un guion: a uno le da la luz, la sombra salva al otro y, mientras recarga, pasa. */
const muestra = { s: null, m: 0 };
function guion(m) {
  const M = muestra, ya = rapida(), n = guys.length, [J, J2 = J] = jefes(), D = 12 - mundo.B, dos = J2 !== J, [A, B] = guys.map((_, i) => i).filter((i) => !esK(i)), za = dos ? -6.35 : -5.6; // con dos, pegado al refugio: ahí se juntan las sombras
  if (!M.s || m < M.m) {
    M.m = 0; M.q = Array(n).fill(0); M.hizo = new Set(); const s = (M.s = R.view(R.create(n, 7, 0, { level: 2, kizarus: dos ? 2 : 1, disparo: modo(), lugares: guys.map((_, i) => (i === J ? 0 : i === J2 ? 1 : i + 2)) }))); Object.assign(s, { phase: "play", at: -3000, sale: -3000, until: 1e9, hasta: 0, ya: 0, wait: 0, balas: 3, hechos: [], tiros: [], cola: [] });
    s.refugios = [[901, -1.5, -7.6, 1], [902, 1.9, -3.4, 2], [903, 0.4, 2.2, 0], [904, -2.6, -1.4, 3], [905, 4.6, -7.2, 0], [906, -5, -4.4, 2], [907, 4.9, 0.4, 3]].map(([id, x, z, v]) => ({ id, x, z: z + D, r: R.REFUGIO, v }));
    s.players.forEach((p, i) => { if (!p.jefe) Object.assign(p, { x: i === A ? -1.5 : i === B ? 2.4 : (i % 2 ? -1 : 1) * (1 + (i % 4)) * 0.8, z: i === A ? za + D : i === B ? -5.2 + D : mundo.B - 1.2, t: 0, d: -1, f: 24, quieto: 0, inm: 0, k: null, v: null }); });
  }
  const s = M.s, haz = (i, d) => R.forma(s, { i, q: ++M.q[i], t: M.m + 1, ...d }), una = (k, at, f) => { if (M.m >= at && !M.hizo.has(k)) { M.hizo.add(k); f(); } };
  while (M.m < m) {
    una("b1", 250, () => haz(B, { d: 24 })); una("f1", ya ? 950 : 500, () => { const p = R.donde(s, s.players[B], M.m); haz(J, { f: [p.x, p.z - (ya ? 0 : 1.75)] }); }); una("f2", ya ? 1620 : 1700, () => haz(J2, { f: [-1.5, za - 0.1 + D] })); una("f3", ya ? 2280 : 2500, () => haz(J, { f: [-1.5, za - 0.1 + D] })); una("a1", 2350, () => haz(A, { d: 31 })); una("a2", 2800, () => haz(A, { d: 24 })); una("a3", 3500, () => haz(A, { d: 24, g: 1 }));
    M.m += R.PASO; R.cuenta(s, M.m);
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, R.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return; const J = jefes();
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.kizaru - 80, chico: T("Archipiélago Sabaody", "Sabaody Archipelago"), grande: T("Kizaru dispara", "Kizaru Fires") }, fichas: [{ de: E.kizaru + 750, a: E.muestra - 80, chico: J.length > 1 ? T(`Lo juegan ${J.map(arroba).join(" y ")}`, `Played by ${J.map(arroba).join(" & ")}`) : T(`Lo juega ${arroba(J[0])}`, `Played by ${arroba(J[0])}`), grande: J.length > 1 ? T("Dos Kizarus", "Two Kizarus") : T("Almirante Kizaru", "Admiral Kizaru") }] });
  if (entra.pasa("lugar", u, 100)) audio.efecto("pompas"); if (entra.pasa("llega", u, E.kizaru + 60)) audio.efecto("viaja");
  if (entra.pasa("aqui", u, E.kizaru + 520)) { audio.efecto("rayo"); entra.destello("#fff6c0", 0.9); shake = 1.2; for (const j of J) { const x = donK(j), p = V(x, alto(x), mundo.ZK + 0.6); mundo.onda(p, { r: 5, color: "#ffd23a", vida: 0.6, y: p.y }); mundo.humo(p.clone().setY(p.y + 0.3), 9, { size: 1.3, spread: 3 }); } }
  if (entra.pasa("risa", u, E.kizaru + 1100)) audio.efecto("risa"); if (entra.pasa("carga", u, E.kizaru + 2900)) audio.efecto("carga");
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#fff6c0", 0.8); dichos.clear(); habla = null; for (const g of guys) { g.lejos = true; g.visto = {}; } muestra.s = null; view = null; }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.6); habla = null; for (const g of guys) { g.lejos = true; g.visto = {}; tuesta(g, false); } mundo.limpia(); view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, R.INTRO - 1900 + k * 630)) { big(String(3 - k), 0.6); audio.efecto("cuenta"); }
}

// ---------- La gente en cada cuadro ----------
const ESTRELLAS = [];
function estrella(k, pos, a, up = 1.72) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.scale.setScalar(0.26); s.renderOrder = 10; scene.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.55, pos.y + up + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.36); }
const F = V(), DER = V(), ARR = V(), VA = V();
/** Un punto pegado al vidrio de la cámara: `x`, `y` de −1 a 1. */
const vidrio = (x, y, d) => { camera.updateMatrixWorld(); F.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize(); return VA.copy(camera.position).addScaledVector(F, d / Math.max(0.2, F.dot(camera.getWorldDirection(DER)))); };
/** Le dio la luz: sale volando de una de seis formas (o se lo lleva el agua) y regresa a la salida en una burbuja. `e` = ms desde que se ve volar (a los demás se les ve un poco después: `SEGURO`). */
function vuelo(g, p, i, t, ms, dt, own) {
  if (g.visto.va !== p.v.a) { const mismo = Math.abs((g.visto.va ?? 0) - p.v.a) < 500; g.visto.va = p.v.a; if (!mismo) g.visto.desde = t - p.v.a > 700 ? p.v.a : t; } const w = p.v, e = t - g.visto.desde, pos = g.root.position, R0 = g.root.rotation, dx = w.dx || (i % 2 ? 1 : -1), baja = w.u - t; g.disco.visible = false; g.root.visible = true; g.pompa.visible = false; g.lejos = false; g.vuelo = null; const escala = (k) => g.root.scale.setScalar(SIZE * k), humea = (tipo = "humo", cada = 40) => { if (ms > g.puff) { g.puff = ms + cada; mundo.humo(pos.clone(), 1, { tipo, size: 0.6, up: 0.2, spread: 0.3, vida: 0.5, cerca: 0.1 }); } };
  if (p.muere && baja < 900) { g.root.visible = false; g.sombra.visible = false; return; } // sin vidas ya no regresa en esta ronda
  if (baja < 900) { // de regreso, en su burbuja
    const k = clamp(baja / 900), y = k * k * 7; if (g.visto.fuera !== w.a) { g.visto.fuera = w.a; tuesta(g, false); audio.efecto("pompas", own ? 0.7 : 0.2); } pos.set(p.x, y, p.z); escala(1); R0.set(0, PI + Math.sin(ms / 300) * 0.4, Math.sin(ms / 230) * 0.2); g.giro = PI; g.anima("sit"); g.cara("stars"); g.pompa.visible = baja > 60; g.pompa.position.set(p.x, y + 0.72, p.z); g.visto.bur = true; mueveCuerpo(g, dt); return suelo(g, pos);
  }
  const m = w.m, k = e / 1000; g.cara(m === "tostado" ? "open" : "ouch"); g.anima(m === "tostado" ? "stand" : "panic"); const brilla = () => { if (g.visto.brilla !== w.a) { g.visto.brilla = w.a; mundo.dibujo("chispa", pos.clone(), { de: 0.4, a: 3, vida: 0.5, giro: 0, gira: 2, orden: 12 }); audio.efecto("ting", own ? 0.9 : 0.4); } g.root.visible = false; };
  if (m === "agua") { // el agua lo sube en su burbuja
    const y = 0.35 + 1.2 * k + 7 * k * k * k; pos.set(w.x0 + Math.sin(k * 5) * 0.3, y, w.z0 + k * 0.6); R0.set(0, k * 7, Math.sin(ms / 120) * 0.3); escala(1); g.pompa.visible = k > 0.25; g.pompa.position.set(pos.x, y + 0.72, pos.z); if (ms > g.puff) { g.puff = ms + 70; mundo.dibujo("gota", pos.clone(), { de: 0.24, a: 0.1, vida: 0.5, giro: 0, v: V((Math.random() - 0.5) * 2, -0.5, (Math.random() - 0.5) * 2), cae: 9, orden: 8 }); } if (k > 1.15) { if (g.visto.poof !== w.a) { g.visto.poof = w.a; mundo.pompas(pos.clone().setY(y + 0.7), 8); } g.pompa.visible = g.root.visible = false; } }
  else if (m === "cohete") { pos.set(w.x0 + Math.sin(k * 9) * 0.35, 0.3 + 5 * k + 22 * k * k, w.z0); R0.set(0, k * 22, 0); escala(1); humea("humo", 26); if (k > 1.05) brilla(); }
  else if (m === "tostado") { tuesta(g, true); pos.set(w.x0, 0, w.z0); R0.set(0, PI * 0.0 + Math.sin(ms / 26) * 0.05, Math.sin(ms / 20) * 0.03); escala(1); humea("negro", 90); if (k > 0.95) { if (g.visto.poof !== w.a) { g.visto.poof = w.a; mundo.humo(pos.clone().setY(0.6), 9, { tipo: "negro", size: 0.9, spread: 1.6, up: 1 }); audio.efecto("poof", own ? 0.9 : 0.4); } g.root.visible = false; } }
  else if (m === "rebote") { const q = k / 1.3, b = [0, 0.42, 0.74, 1], j = q < b[1] ? 0 : q < b[2] ? 1 : 2, r = clamp((q - b[j]) / (b[j + 1] - b[j])), y = [3.4, 2.2, 1.3][j] * 4 * r * (1 - r); pos.set(w.x0 + dx * k * 7.5, y, w.z0 + k * 1.6); R0.set(0, 0, -dx * k * 17); escala(1); if (g.visto.rebota !== `${w.a}${j}`) { g.visto.rebota = `${w.a}${j}`; if (j) { mundo.onda(pos, { r: 1.2, color: "#ffffff" }); mundo.humo(pos.clone().setY(0.1), 3, { tipo: "polvo", size: 0.6, spread: 1.2 }); audio.efecto("rebota", own ? 0.9 : 0.4); } } if (q > 1) { if (g.visto.poof !== w.a) { g.visto.poof = w.a; mundo.pompas(pos.clone(), 8); } g.root.visible = false; } }
  else if (m === "trompo") { const q = clamp(k / 0.7), s = Math.max(0, k - 0.7); pos.set(w.x0 + Math.sin(k * 8) * 0.7 * q, s * s * 34, w.z0 + Math.cos(k * 8) * 0.7 * q - 0.7 * q); R0.set(0.25, k * (14 + k * 26), 0.2, "YXZ"); escala(1); humea("polvo", 50); if (k > 1.35) brilla(); }
  else if (m === "estrella") { const q = k / 1.15; pos.set(w.x0 + dx * (3 * q + 26 * q * q), 0.5 + 15 * q - 2 * q * q, w.z0 - 6 * q - 30 * q * q); R0.set(k * 13, 0, k * 8); escala(1 - q * 0.45); humea("humo", 34); if (q > 1) brilla(); }
  else { // «pantalla»: se estampa en el vidrio
    const lado = own ? 0 : (dx * 0.62), yv = own ? 0.12 : 0.34, D = own ? 4.2 : 6.6, at = vidrio(lado, yv - Math.max(0, k - 0.45) ** 2 * 0.5, D), q = clamp(k / 0.36), cae = Math.max(0, k - 1.05); if (q < 1) { pos.lerpVectors(VA.clone().set(w.x0, 0.4, w.z0), at, q * q); pos.y += Math.sin(PI * q) * 1.4; R0.set(k * 16, 0, k * 6); escala(1); }
    else { if (g.visto.vidrio !== w.a) { g.visto.vidrio = w.a; audio.efecto("vidrio", own ? 1 : 0.6); shake = Math.max(shake, 0.5); mundo.dibujo("pega", at.clone(), { de: 1, a: 3.4, vida: 0.22, orden: 6 }); } pos.copy(at); g.root.quaternion.copy(camera.quaternion); g.root.rotateZ(dx * (0.12 + Math.max(0, k - 0.45) * 0.2)); pos.addScaledVector(ARR.set(0, 1, 0).applyQuaternion(camera.quaternion), -0.85 * SIZE - cae * cae * 40); g.root.scale.set(SIZE * 1.18, SIZE * 1.06, SIZE * 0.3); g.anima("panic"); g.cara("ouch"); if (cae > 0.42) g.root.visible = false; } }
  mueveCuerpo(g, dt); suelo(g, pos);
}
const suelo = (g, pos) => { const y = pos.y; g.sombra.visible = g.root.visible && y > -0.5 && y < 7 && Math.abs(pos.x) < mundo.A + 0.9; g.sombra.position.set(pos.x, 0.03, pos.z); g.sombra.scale.setScalar(0.5 * (1 - clamp(y / 8) * 0.6)); };
function gente(v, t, ms, dt, esMuestra) {
  let mareos = 0; const yo = esMuestra ? -1 : propio(), jugando = v.phase === "play", J = jefes(), ya = (i, a, q) => esMuestra || ensayo || i === yo || t - a >= SEGURO || (q === "v" && soyK() && v.players[i].v?.k === 2 && v.players[i].v.j === yo) || Boolean(base?.players[i]?.[q]);
  guys.forEach((g, i) => {
    if (J.includes(i)) return; const fue = g.fue; g.fue = null; const p = v.players[i], pos = g.root.position, own = i === yo; if (!p || (u !== null && u >= E.kizaru && u < E.muestra)) { g.root.visible = false; g.lejos = true; return vacia(g); }
    if (p.v && t < p.v.u && jugando && ya(i, p.v.a, "v")) return vuelo(g, p, i, t, ms, dt, own);
    if (jugando && p.muere && ya(i, p.muere, "muere")) { g.root.visible = false; g.lejos = true; g.visto.bur = false; return vacia(g); } // fuera de esta ronda
    if (g.visto.bur) { g.visto.bur = false; g.pompa.visible = false; mundo.pompas(pos.clone().setY(0.8), 9); audio.efecto("pompa", own ? 0.8 : 0.25); }
    tuesta(g, false); g.root.visible = true; g.pompa.visible = false; g.disco.visible = true; const d = g.disco; const alFin = () => { d.position.set(pos.x, 0.045, pos.z); if (own) d.rotation.y = -g.giro + PI; suelo(g, pos); };
    if (p.k && t < p.k.u && jugando) { // lo sacaron de una barrida
      const w = volar(g, p.k, t, dt, R.VUELO), k = w.e; g.giro = Math.atan2(p.k.x0 - p.k.x1, p.k.z0 - p.k.z1); g.root.scale.setScalar(SIZE);
      if (k < 1) { pos.y = Math.sin(PI * clamp(k)) * 1.1; g.root.rotation.set(0, g.giro, 0); g.root.rotateX(-k * 6.283); g.anima("panic"); mueveCuerpo(g, dt); g.visto.cayo = false; return alFin(); }
      if (!g.visto.cayo) { g.visto.cayo = true; mundo.humo(V(pos.x, 0.1, pos.z), 4, { tipo: "polvo", size: 0.7, up: 0.7, spread: 1.4, vida: 0.45 }); audio.efecto("cae", own || yo < 0 ? 1 : 0.4); } g.root.rotation.set(0, g.giro, 0); pos.y = 0; g.anima("sit"); g.cara("stars"); if (mareos < 18) for (let q = 0; q < 3; q++) estrella(mareos++, pos, ms / 260 + (q * TAU) / 3); mueveCuerpo(g, dt); return alFin();
    }
    g.vuelo = null; const junta = enFoto(v); if (junta && !g.visto.foto) { g.visto.foto = true; g.lejos = true; } const at = junta ? lugarFoto(v, i) : p.v && t < p.v.u ? { x: p.v.x0, z: p.v.z0 } : R.donde(v, p, t), paso = jugando && Boolean(p.paso || p.ve), h = hacia(p.f), s = p.s && jugando && t < p.s.u ? p.s : null, camina = jugando && p.d >= 0 && !paused() && !R.atado(p, t) && !s;
    if (g.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 6) { pos.set(at.x, 0, at.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); } if (junta || paso || !jugando) acercar(pos, at, dt, own ? 30 : 15, R.VEL); else g.fue = pegado(pos, at, fue, dt, s ? 10 : R.VEL); pos.y = 0;
    if (jugando && t < p.inm && !paso && !junta && pos.z < R.borde(v, t) - R.SALIDA && p.inm - t < R.PARPADEA) { g.pompa.visible = true; g.pompa.position.set(pos.x, 0.72, pos.z); } // recién regresó: mientras trae su burbuja no le pueden dar
    let anim = "idle", cara = "open", giro = Math.atan2(s ? s.dx : h.x, s ? s.dz : h.z), inclina = camina ? 0.12 : 0; const teme = jugando && v.tiros.some((w) => Math.hypot(w.x - pos.x, w.z - pos.z) < R.alcance(w.k) + 0.5 && !R.salvo(v, pos.x, pos.z, t, w.i));
    if (v.phase === "fin") { anim = i === v.gana ? "dance" : "cheer"; cara = "happy"; giro = i === v.gana ? 0 : Math.sin(ms / 900 + i) * 0.3; }
    else if (paso) { const dx = at.x - pos.x, dz = at.z - pos.z, va = Math.hypot(dx, dz) > 0.12; anim = va ? "run" : ["dance", "cheer", "wave"][i % 3]; cara = "happy"; giro = va ? Math.atan2(dx, dz) : 0; } // a salvo, festejando
    else if (camina) { anim = "run"; if (ms > g.puff) { g.puff = ms + 180; mundo.humo(V(pos.x - h.x * 0.28, 0.06, pos.z - h.z * 0.28), 1, { tipo: "polvo", size: 0.3, up: 0.4, spread: 0.3, vida: 0.32, cerca: 0.06, alpha: 0.85 }); } } else if (u !== null && u < E.muestra) { anim = i % 3 ? "cheer" : "wave"; giro = 0; } else if (jugando && v.corte) { anim = "sit"; cara = "cry"; } else if (jugando && t < p.quieto) anim = "stand";
    if (teme) cara = "ouch"; if (s) { inclina = t < s.c ? -1.02 : -0.4; anim = "fly"; cara = "happy"; pos.y = t < s.c ? 0.3 : 0.14; if (ms > g.puff) { g.puff = ms + 32; mundo.humo(pos.clone().setY(0.08), 1, { tipo: "polvo", size: 0.45, up: 0.3, spread: 0.5, vida: 0.38, cerca: 0.1 }); } }
    g.giro = corre(g.giro, giro, Math.min(1, dt * (s ? 40 : 16))); g.incl = mix(g.incl ?? 0, inclina, Math.min(1, dt * 26)); g.root.rotation.set(g.incl, g.giro, 0, "YXZ"); g.root.scale.setScalar(SIZE); g.anima(anim); g.cara(cara); mueveCuerpo(g, camina ? dt * 1.2 : dt); alFin(); pos.y = 0; if (s) g.root.position.y = t < s.c ? 0.3 : 0.14;
  });
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}

// ---------- Kizaru ----------
/** ¿Esta pantalla ve desde los ojos de Kizaru? (no en la entrada, ni al final) */
const enMano = () => !MIRA && me() >= 0 && esK(me()) && !ended && (u === null || u >= E.muestra + MFIN) && !fueraDeMi; let fueraDeMi = false;
/** A qué altura del árbol está parado ese Kizaru: en medio o, si son dos, uno de cada lado. */
const donK = (i) => R.foco({ jefes: jefes(), b: mundo.B }, i).x * (enMano() && i !== me() ? 1.65 : 1);
const almirantes = (v, t, ms, dt, esMuestra) => { const l = jefes(); l.forEach((i, k) => almirante(i, k, v, t, ms, dt, esMuestra)); if (l.length < 2) mundo.ponLuz(1, V(), V(), 0, -1, 0, false); };
function almirante(J, cual, v, t, ms, dt, esMuestra) {
  const g = guys[J]; if (!g) return; const miraA = (g.miraA ??= V(0, 0, 0)), pos = g.root.position, x = donK(J), y = alto(x), lado = Math.sign(x) || -1; let anim = "idle", cara = "open", giro = 0, apunta = 0, ver = true;
  if (!enMano()) for (const m of mundo.atras) m.visible = true; if (u !== null && u < E.muestra) { ver = u >= E.kizaru + 500; const m = u - E.kizaru; if (m > 0 && m < 520) { const k = m / 520, p = V(mix(x + 14 * lado, x, k), mix(26, y + 1.6, k), mix(mundo.ZK - 20, mundo.ZK, k)); mundo.dibujo("luz", p, { de: 2.6, a: 0.5, vida: 0.22, orden: 11 }); mundo.dibujo("chispa", p, { de: 1, a: 0.2, vida: 0.3, orden: 11 }); } if (m > 520) { anim = m < 1000 ? "cheer" : m < 2700 ? "wave" : "stand"; apunta = suave((m - 2700) / 300); if (m > 900 && (m < 2700 ? !cual : cual === jefes().length - 1)) globo("k", m < 2700 ? T("¿Alguna vez les han disparado a la velocidad de la luuuz?", "Ever been shot at the speed of liiight?") : T("Ahora corran…", "Now run…"), cabezaK(J).setY(y + 2.55 * GRANDE), "grande"); if (al(`brillak${cual}`, m, 3050, 900)) { mundo.dibujo("luz", dedo(J), { de: 1, a: 7, vida: 0.7, orden: 11 }); } } }
  else if (v && (v.phase === "play" || esMuestra)) {
    const tiro = v.tiros.findLast((w) => (w.i ?? J) === J), m = tiro ?? R.miraDe(v, J); miraA.x += (m.x - miraA.x) * Math.min(1, dt * 14); miraA.z += (m.z - miraA.z) * Math.min(1, dt * 14); giro = Math.atan2(miraA.x - x, miraA.z - mundo.ZK); apunta = v.balas || tiro ? 1 : 0; anim = v.balas || tiro ? "stand" : "idle"; if (!v.balas && !tiro) { cara = "blink"; }
    if (v.corte) { apunta = 0; anim = v.players.some((p) => p.paso) ? "idle" : "dance"; giro = 0; }
  } else if (v?.phase === "fin") anim = "wave";
  const mio = enMano() && J === me(); if (mio) for (const m of mundo.atras) m.visible = false; g.root.visible = ver && !mio; pos.set(x, y, mundo.ZK); g.giro = corre(g.giro, giro, Math.min(1, dt * 12)); g.root.rotation.set(0, g.giro, 0); g.root.scale.setScalar(tamK(J)); g.anima(anim); if (cara !== "blink") g.cara(cara); else g.cara("open"); mueveCuerpo(g, dt); if (apunta) { turn(g, "upperR", X, -1.5 * apunta); turn(g, "foreR", X, -0.12 * apunta); }
  g.disco.visible = false; g.sombra.visible = g.root.visible; g.sombra.position.set(x, y + 0.02, mundo.ZK); g.sombra.scale.setScalar(1.15); const jug = v && (v.phase === "play" || esMuestra), rec = jug && v.rec && t < v.rec ? clamp(1 - (v.rec - t) / R.recarga(v)) : -1;
  mundo.ponLuz(cual, cabezaK(J), dedo(J), jug ? v.balas : 0, rec, t, g.root.visible && Boolean(jug), jug && v.disparo === 3 ? R.bala(v, J) : 0); if (habla?.i === J && ms < habla.hasta && !mio && u === null) globo("k", habla.text, cabezaK(J).setY(y + 2.55 * GRANDE)); if (!cual) mundo.luz(jug ? (v.balas || v.tiros.length ? 1 : 0) : 1, 0, dt);
}
/** Rojo = ahí da la luz · azul = a quien está ahí lo tapa su refugio (o, si no hay nadie, ese punto está en la sombra). */
const tono = (v, x, z, t, j, b) => { const { da, tapa } = R.dentro(v, x, z, t, j, b); return da.length ? 0 : tapa.length || R.cubre(v, x, z, t, j) ? 1 : 0; };
/** Hacia dónde apunta otro. */
const ajena = (v, t, j, cual, k) => { const m = R.miraDe(v, j), b = R.bala(v, j); mundo.ponMira(m.x, m.z, tono(v, m.x, m.z, t, j, b), k, cual, R.alcance(b)); };
/** Lo de su propia pantalla: la mano que apunta y la mira. */
let tironMano = 0; const haciaM = V(0, 0, 0);
function miMano(v, t, dt) {
  const va = enMano() && Boolean(v) && v.phase === "play" && !paused(); mundo.mano.visible = va; document.body.classList.toggle("apunta", va && Boolean(apunto?.raton)); /* con ratón el aro ES el puntero: la flecha se veía hasta 27 px arriba de donde caía la luz */ if (!va) { if (!OBS || !v || v.phase !== "play" || v.corte || (!v.balas && !v.tiros.length)) return void (mundo.mira.visible = mundo.mira2.visible = false); return jefes().forEach((j, k) => ajena(v, t, j, k ? mundo.mira2 : mundo.mira, 0.55)); } // en OBS se ve hacia dónde apunta cada uno
  const otro = jefes().find((j) => j !== me()); if (otro === undefined || v.corte || !v.balas) mundo.mira2.visible = false; else ajena(v, t, otro, mundo.mira2, 0.3); // la del otro Kizaru, tenue: para no tirarle los dos al mismo
  const a = blancoMio(), yo = me(), mia = R.miraDe(v, yo), puede = R.dispone(v, t, yo), at = a ?? [mia.x, mia.z], b = R.bala(v, yo, miTipo()), m0 = puede ? tono(v, at[0], at[1], t, yo, b) : 2; pintaBalas(v); mundo.ponMira(at[0], at[1], m0, a || !tactil ? (puede ? 1 : apunto?.raton ? 0.85 : 0.6) : 0.35, mundo.mira, R.alcance(b));
  haciaM.x += (at[0] - haciaM.x) * Math.min(1, dt * 18); haciaM.z += (at[1] - haciaM.z) * Math.min(1, dt * 18); tironMano = Math.max(0, tironMano - dt * 5); const w = v.tiros.findLast((q) => (q.i ?? yo) === yo); if (w && al(`tiron${w.id}`, t - w.a, 0)) tironMano = 1; const alta = innerHeight / innerWidth > 1.2, d = 6.2, m = vidrio(alta ? 0.62 : 0.4, alta ? -0.74 : -0.8, d); mundo.mano.position.copy(m); CAM.set(haciaM.x, 0.4, haciaM.z).project(camera); const q = vidrio(CAM.x, CAM.y, d).clone().sub(m).normalize().addScaledVector(camera.getWorldDirection(DER), 0.75).add(m); mundo.mano.lookAt(q.x, q.y, q.z); mundo.mano.rotateY(PI); mundo.mano.rotateX(tironMano * 0.35 + (v.balas ? 0 : -0.35)); mundo.mano.translateZ(tironMano * 0.5); mundo.mano.scale.setScalar((alta ? 0.95 : 1.15) * (Math.tan((camera.fov * PI) / 360) / 0.59)); mundo.mano.updateMatrixWorld();
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const POS = V(), LOOK = V(), ancha = () => suave((innerWidth / innerHeight - 0.62) / 0.95), TMP = V(), INV = new THREE.Matrix4();
/** Todas las tomas dicen: desde dónde, hacia dónde y QUÉ PUNTOS tienen que caber en lo libre de la pantalla. Así sirve igual parado, acostado o en OBS. */
const caja3 = (x, y0, y1, z, w) => [[x - w, y0, z], [x + w, y0, z], [x - w, y1, z], [x + w, y1, z]];
const aLos = () => (jefes().length > 1 ? R.SEPARA : 0); // con dos, lo que se abren
function deTodos(v, t) { // OBS y quien solo mira: del que va más atrás hasta Kizaru
  const A = mundo.A; if (!v) return { p: [0, 5.2, mundo.B + 9], l: [0, 2, -4], pts: [[-A * 0.9, 0, mundo.B - 0.6], [A * 0.9, 0, mundo.B - 0.6], [0, alto(0) + 4.4, mundo.ZK]], e: 4 }; let z1 = -4; guys.forEach((g, i) => { const p = v?.players[i]; if (!p || R.ausente(p, t)) return; z1 = Math.max(z1, g.root.position.z); }); const o = R.borde(v, t); z1 = Math.min(mundo.B, z1 + (o < mundo.B ? clamp(o - z1 + 0.7, 1.1, 2.4) : 1.1)); const k = ancha(); return { p: [0, mix(16, 13, k), z1 + mix(9, 8, k)], l: [0, 0, mix(-6, -5, k) + z1 * 0.2], pts: [[-A - 0.3, 0, z1], [A + 0.3, 0, z1], [-A - 0.3, 0, -mundo.B], [A + 0.3, 0, -mundo.B], ...caja3(0, alto(0), alto(0) + 4, mundo.ZK, 1.7 + aLos())], e: 2.4 };
}
/** Cuánto baja el marcador en un teléfono parado (0–0.2): con mucha gente la cámara levanta la vista para que el almirante salga debajo y no atrás. */
const bajoMarca = () => ($("marca").hidden ? 0 : clamp(($("marca").getBoundingClientRect().bottom - 90) / innerHeight, 0, 0.2));
function toma(v, t) {
  const k = ancha(), B = mundo.B, A = mundo.A; fueraDeMi = false;
  if (ended) { const n = room.seats.length, w = n > 7 ? 4.5 : n > 5 ? 3.8 : n > 3 ? 3.4 : 3; return { p: [0, 3.4, 17], l: [0, 1.8, 3], pts: caja3(0, -0.1, n > 3 ? 4.7 : 3.6, 3, w), e: 9 }; }
  if (enFoto(v)) { fueraDeMi = true; const [m, d] = ladoFoto(corredores() - 1), w = Math.max(2, m * d + 0.55); return { p: [0, 2.6, 16], l: [0, 1, 3.5], pts: [...caja3(0, -0.15, 2.5, 4.6, 1.6), ...caja3(0, 0, 3, 2.8, w)], e: 9, corte: t - v.at < 120 }; }
  const yo = me(); if (yo < 0 || (OBS || MIRA)) return deTodos(v, t);
  // Kizaru parado (como mejor se juega, dueño 2026-12-31): mientras más larga la pantalla, más desde arriba. Así lo de lejos no se aplasta y se apunta fino.
  const larga = clamp((innerHeight / innerWidth - 1.45) / 0.45), alta = mix(20, 31, larga); if (esK(yo)) return { p: [0, mix(alta, 12.5, k), mundo.ZK - mix(mix(15, 11, larga), 13, k)], l: [0, 0, mix(mix(-3, -1, larga), -2, k)], pts: [[-A - 0.2, 0, -B - 0.9], [A + 0.2, 0, -B - 0.9], [-A, 0, B], [A, 0, B], [0, 1.6, B]], e: 5 };
  const p = v?.players[yo], g = guys[yo].root.position; if (p && v.phase === "play" && (p.ve || (p.paso && t - p.paso > 1600) || (p.muere && t - p.muere > 1500))) return deTodos(v, t); // ya terminó su ronda: ve a los demás
  let x = g.x, z = g.z; if (p?.v && t < p.v.u) { const e = t - p.v.a; x = e < 950 ? p.v.x0 : p.x; z = e < 950 ? p.v.z0 : p.z; }
  // Quien corre: atrás y arriba de ti, con Kizaru al fondo. Si el agua ya viene cerca, se alza para que se vea su orilla.
  const o = v?.phase === "play" ? R.borde(v, t) : B + 9, agua = suave(1 - (o - z - 0.8) / 4), parado = innerHeight > innerWidth, tel = !parado && innerHeight < 480;
  return { atras: { x, y: 0, z, L: (parado ? 8 : tel ? 6.6 : 7.4) + agua * 1.1, inclina: (parado ? 0.56 : 0.47) + agua * 0.14, mira: parado ? 0.3 + bajoMarca() * 0.5 : 0.22, fov: parado ? 64 : 54, sigue: p?.v ? 5 : 14 } };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancha(), y = alto(0);
  if (u < E.kizaru) { const q = calm ? 0.7 : paso(u, 0, E.kizaru); return { p: [mix(9, 3, q), mix(9.5, 7, q), mix(21, 15, q)], l: [mix(-3.5, -1, q), mix(4.5, 3.5, q), -14], pts: [[-5, 0, 0], [5, 0, 0], [mix(-15, -9, q), 1, -40], [6, mix(20, 14, q), -30]], libre }; }
  if (u < E.muestra) { const m = u - E.kizaru, q = calm ? 0.6 : paso(m, 400, 3900); return { p: [mix(-4.5, 1.6, q), y + mix(0.2, 1.8, q), mundo.ZK + 12], l: [0, y + 1.9, mundo.ZK], pts: caja3(0, y - 0.3, y + mix(5.6, 4.6, q), mundo.ZK, mix(3, 2.2, q) + aLos()), libre }; }
  const m = u - E.muestra, q = calm ? 1 : suave((m - 1200) / 2200), D = 12 - mundo.B; return { p: [mix(4.5, 3, q), 7.2, mix(3.4, 1.2, q) + D], l: [0.2, 1.1, -9 + D], pts: [[-3.1, 0, -3.2 + D], [3.3, 0, -3.2 + D], ...caja3(0, y, y + 3.7, mundo.ZK, 1.6 + aLos() * 0.8)] };
}
function frameCamera(dt, v, t, vm, tm) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (id) => !$(id).hidden && $(id).getBoundingClientRect(), pnl = shown("panel"), marca = shown("marca"), esp = shown("espera"), jef = shown("jefe"), carga = shown("cargas"), botones = shown("balas"), dicho = (v?.phase === "fin" || (u !== null && u >= E.muestra)) && shown("say"), top = Math.max(marca ? marca.bottom : 0, jef ? jef.bottom : 0, esp ? esp.bottom : 0);
  // Lo de abajo no depende de cuánto mide la cajita de los rayos: al quitarse su texto la cámara se acomodaba y le movía la puntería a Kizaru.
  const free = { top: ended ? 24 : Math.max(dicho ? dicho.bottom + 4 : 0, wide ? (jef ? jef.bottom + 2 : esp ? 60 : 10) : top ? top + 6 : 90), bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : wide ? 12 : botones ? H - botones.top + 8 : carga ? H - carga.bottom + 66 : !$("pad").hidden ? 150 : 16, left: 6, right: wide && pnl ? W - pnl.left + 14 : 6 };
  const goal = toma(vm, tm), pl = plano(); if (goal.atras && !pl) { shake = Math.max(0, shake - dt * 3); stage.mide(); atras.pon(dt, { ...goal.atras, tiembla: Math.min(1.3, shake * shake) * 0.12 }); return void (view = null); } atras.fuera(); if (ended) atras.suelta();
  const s = pl ?? goal, f = { ...free, ...(pl?.libre ?? {}) }, corte = !view || pl || goal.corte || view.fuera !== fueraDeMi; stage.encuadre({ at: LOOK, width: 1, height: 1, dist: 10 }, f); camera.clearViewOffset(); if (!view || view.fuera !== fueraDeMi) view = { p: V(...s.p), l: V(...s.l), k: 0, cx: 0, cy: 0, fuera: fueraDeMi };
  const q = corte ? 1 : 1 - Math.exp(-(calm ? 20 : goal.e) * dt); view.p.lerp(TMP.set(...s.p), q); view.l.lerp(TMP.set(...s.l), q); camera.position.copy(view.p); camera.lookAt(view.l); camera.updateMatrixWorld(); INV.copy(camera.matrixWorld).invert(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const a of s.pts) { TMP.set(...a).applyMatrix4(INV); const d = Math.max(0.5, -TMP.z), x = TMP.x / d, y = TMP.y / d; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const fw = Math.max(80, W - f.left - f.right), fh = Math.max(80, H - f.top - f.bottom), k = Math.min(fw / Math.max(0.01, x1 - x0), fh / Math.max(0.01, y1 - y0)), n = corte || !view.k ? 1 : 1 - Math.exp(-(calm ? 20 : goal.e + 1) * dt); view.k = view.k ? mix(view.k, k, n) : k; view.cx = mix(view.cx, (x0 + x1) / 2, n); view.cy = mix(view.cy, (y0 + y1) / 2, n); view.fx = view.fx === undefined || corte ? f.left + fw / 2 : mix(view.fx, f.left + fw / 2, n); view.fy = view.fy === undefined || corte ? f.top + fh / 2 : mix(view.fy, f.top + fh / 2, n);
  shake = Math.max(0, shake - dt * 3); const z = calm ? 0 : Math.min(1.3, shake * shake) * H * 0.012, ms = performance.now(); camera.aspect = W / H; camera.fov = (2 * Math.atan(H / 2 / view.k) * 180) / PI; camera.setViewOffset(W, H, W / 2 + view.cx * view.k - view.fx + Math.sin(ms / 13) * z, H / 2 - view.cy * view.k - view.fy + Math.sin(ms / 17) * z, W, H); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}
/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "jefe", "mute", "reloj"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width), CAM = V();
/** Quien queda justo entre la cámara y tú se quita: con su sombrero te tapaba completo. */
function estorban() { if (atras.lista) guys.forEach((g, i) => { if (i !== me() && !esK(i) && g.root.visible && atras.tapa(g.root.position.x, g.root.position.z, 0.75, 0.93)) g.root.visible = g.sombra.visible = g.disco.visible = false; }); }
function etiquetas(t) {
  const W = innerWidth, H = innerHeight, puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra, techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i], kiz = esK(i); g.hidden = cine || !w.root.visible; if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(CAM.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1] + (w.sube ? -26 : 0), w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    const [x, y] = project(kiz ? CAM.set(o.x, o.y - 0.12, o.z + 0.9) : CAM.set(o.x, Math.max(0, o.y) + 1.72, o.z)), a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 60 || (!kiz && o.y > 5)) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: kiz ? y : y - h, w: a, h, orden: i === me() ? 0 : kiz ? 1 : 2 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!q.podio) { for (let n = 0; n < 9; n++) { const o = choca(); if (!o) break; q.y = o.y - q.h - 4; } const tope = techo(q.x, q.w); if (q.y < tope) { q.y = tope; for (let n = 0; n < 9; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
let peliK = ""; const peligro = (k) => { const s = k.toFixed(2); if (s === peliK) return; peliK = s; $("peligro").style.opacity = s; };
/** Arriba: Kizaru con sus rayos, la ronda y su reloj; abajo, los puntos de cada quien y cómo va en esta ronda. Al terminar es EXACTAMENTE el resultado. */
let hudK = ""; const vidasDe = (n, max) => Array.from({ length: max }, (_, i) => `<i class="${i < n ? "" : "no"}">${CORAZON}</i>`).join("");
function marcador(v, t, esMuestra) {
  const on = Boolean(v) && !esMuestra && !ended && (v.phase === "play" || v.phase === "fin") && !ensayo; $("jefe").hidden = !on && !esMuestra; $("marca").hidden = !on; $("mias").hidden = !on; if (!on && !esMuestra && !(ensayo && v)) return; const b = esMuestra ? v : (base ?? v), rec = v.rec && t < v.rec && v.balas === 0 && !v.corte ? 1 - (v.rec - t) / R.recarga(v) : -1, corran = v.phase === "play" && rec >= 0, quedan = v.phase === "play" && !b.corte && !b.duelo ? R.cupo(b) - R.llegaron(b) : 0, key = `${b.ronda}|${b.rondas}|${b.duelo}|${v.balas}|${corran}|${quedan}`;
  if (key !== hudK) { hudK = key; pon($("ronda"), esMuestra ? "" : b.duelo ? T("Desempate", "Tiebreaker") : [b.rondas > 1 ? T(`Ronda ${b.ronda}/${b.rondas}`, `Round ${b.ronda}/${b.rondas}`) : "", quedan > 0 ? T(`${quedan} ${quedan === 1 ? "lugar" : "lugares"}`, `${quedan} ${quedan === 1 ? "spot" : "spots"}`) : ""].filter(Boolean).join(" · ")); for (const e of [$("luces"), $("cl")]) e.querySelector("b").textContent = v.balas; $("jefe").classList.toggle("corran", corran); for (const id of ["cargas", "balas"]) $(id).classList.toggle("vacia", corran); }
  if (corran) for (const e of [$("jefe"), $("cargas"), $("balas")]) e.style.setProperty("--k", clamp(rec).toFixed(3)); if (!on) return; const top = Math.max(...b.players.map((p) => (p.jefe ? 0 : p.score)));
  b.players.forEach((p, i) => {
    const f = fichas[i]; if (!f || p.jefe) return; const n = f.lastChild, k = `${p.vida}|${p.paso ? p.lug : 0}|${p.ve}|${b.vidas}`; if (Number(n.textContent) !== p.score) { pon(n, String(p.score)); n.className = ""; void n.offsetWidth; n.className = p.score ? "sube" : ""; } f.classList.toggle("va", top > 0 && p.score === top);
    if (f.dataset.k !== k) { f.dataset.k = k; f.children[1].innerHTML = p.paso ? ORD(p.lug) : p.ve ? "" : vidasDe(p.vida, b.vidas); f.classList.toggle("paso", Boolean(p.paso)); f.classList.toggle("muere", Boolean(p.muere)); f.classList.toggle("ve", p.ve); if (i === propio()) $("mias").innerHTML = p.paso || p.ve ? "" : vidasDe(p.vida, b.vidas); }
  });
}
let sayY = ""; const sayDebajo = () => { const y = $("jefe").hidden ? "" : `${Math.round(techoAlto() + 8)}px`; if (y !== sayY) { sayY = y; y ? $("say").style.setProperty("--say", y) : $("say").style.removeProperty("--say"); } };
let relojes = 0;
function script(v, t, mv, m) {
  marcador(mv ?? v, mv ? m : t, Boolean(mv)); sayDebajo(); const r = $("reloj"), corriendo = v?.phase === "play" && !ended && u === null && !ensayo, own = v?.players[propio()], e = v ? t - v.at : 0, left = v ? Math.ceil((v.hasta - Math.max(t, v.sale)) / 1000) : 0, K = soyK(); r.hidden = !corriendo || Boolean(v.corte); if (corriendo) { pon(r, String(Math.max(0, left))); r.classList.toggle("ya", left <= 10); }
  if (ensayo && v?.phase === "play") audio.ponte("calma"); if (!v || ended || ensayo) return; if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : "", "");
  if (v.phase === "intro") { if (!mv) { if (u !== null && u >= E.muestra + MFIN) return say(v.rondas > 1 ? T(`${v.rondas} rondas`, `${v.rondas} rounds`) : T("Una sola ronda", "Just one round"), !v.vidas ? T("Vidas sin límite", "Unlimited lives") : v.vidas > 1 ? T(`${v.vidas} vidas en cada una`, `${v.vidas} lives in each`) : T("Una sola vida", "Just one life")); return say(""); } return m < 1500 ? say(T("Si te da la luz, vuelves a empezar", "If the light gets you, you start over"), v.vidas ? T("Y pierdes una vida", "And lose a life") : rapida() ? T("¡Y cae al instante!", "And it lands instantly!") : tres() ? T("Tiene tres rayos distintos", "He has three different shots") : "") : m < 3000 ? say(jefes().length > 1 ? T("Donde se juntan las sombras no te tocan", "Where the shadows overlap you're safe") : T("En la sombra no te toca", "The shade keeps you safe"), T("Avanza de refugio en refugio", "Move from cover to cover")) : m < 4300 ? say(jefes().length > 1 ? T("¡Están recargando! ¡Corre!", "They're reloading! Run!") : T("¡Está recargando! ¡Corre!", "He's reloading! Run!"), "") : say(T("¡El primero gana 3 puntos!", "First one gets 3 points!"), [T("Solo cuenta quien llega primero", "Only the first one counts"), T("El segundo 2 y los demás nada", "Second gets 2, the rest nothing"), T("El segundo 2, el tercero 1", "Second gets 2, third gets 1")][R.cupo(v) - 1]); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), ""); }
    if (v.ronda > 1 && al(`ro${v.ronda}`, t, v.sale - R.SALEN + 60, 900)) { entra.destello("#fff6c0", 0.7); big(v.duelo ? T("¡Desempate!", "Tiebreaker!") : v.ronda === v.rondas ? T("¡Última ronda!", "Last round!") : T(`Ronda ${v.ronda}`, `Round ${v.ronda}`), 1.4, "oro"); audio.efecto("cuenta"); } if (al(`as${v.ronda}`, t, v.sale, 900)) { big(K ? T("¡Que no pasen!", "Don't let them through!") : T("¡Corran!", "Run!"), 1); audio.efecto("ya"); }
    audio.ponte(v.corte ? "calma" : v.rec && t < v.rec && !v.balas ? "corre" : left <= 20 ? "final" : "juego"); if (!v.corte && left <= 10 && left > 0 && left !== relojes) { relojes = left; audio.efecto("tic", left <= 5 ? 2 : 1); } if (!v.corte && left === 20 && al(`m${v.ronda}`, 0)) big(T("¡20 segundos!", "20 seconds!"), 1.1);
    if (!v.corte && al(`ag${v.ronda}`, t, R.subeDesde(v), 900)) { big(T("¡Sube el agua!", "The water's rising!"), 1.4, "agua"); audio.efecto("agua"); } const ya = Math.max(0, ...v.players.map((p) => p.paso)); if (!v.corte && ya && !v.duelo && R.cupo(v) - R.llegaron(v) === 1 && al(`uno${v.ronda}`, t, ya + 1250, 1200)) big(T("¡Queda 1 lugar!", "1 spot left!"), 1.1, "oro");
    if (v.corte && v.players.some((p) => !p.jefe && !p.ve && !p.paso && !p.muere)) { if (al(`ll${v.ronda}`, t, v.quieta + 350, 900)) audio.efecto("fin"); if (own && !own.paso && !own.ve && !own.jefe && al(`no${v.ronda}`, t, v.quieta + 1150, 900)) big(T("¡Ya no alcanzaste!", "Too late!"), 1.2, "mal"); }
    const sigue = v.ronda < v.rondas ? T(`Regresas en la ronda ${v.ronda + 1}`, `You're back in round ${v.ronda + 1}`) : ""; if (v.corte && t > v.corte - (R.sigue(v) ? R.DESCANSO : R.ULTIMA) + 700) { const l = v.players.map((_, i) => i).filter((i) => v.players[i].paso).sort((a, b) => v.players[a].lug - v.players[b].lug), otro = R.sigue(v) && v.ronda >= v.rondas, vidas = Math.min(R.MAS, v.vidas + 1); if (v.duelo && l.length) return say(T(`¡${arroba(l[0])} ganó el desempate!`, `${arroba(l[0])} wins the tiebreaker!`), ""); return say(l.length ? T(`Llegó primero ${arroba(l[0])}`, `${arroba(l[0])} was first`) : T("Nadie pasó", "Nobody made it"), !otro ? l.slice(1).map((i, k) => `${ORD(k + 2)} ${arroba(i)}`).join(" · ") : !v.duelo ? T("¡Hay empate! Sigue el desempate", "It's a tie! Tiebreaker next") : v.vidas ? T(`Otro desempate, con ${vidas} vidas`, `Another tiebreaker, with ${vidas} lives`) : T("Otro desempate, más fácil", "Another tiebreaker, an easier one")); }
    if (v.duelo && !v.corte && (own?.ve || t < v.sale + 2600)) { const l = v.players.flatMap((p, i) => (p.jefe || p.ve ? [] : [arroba(i)])); return say(T("El primero que pase gana", "First one across wins"), l.length > 3 ? T(`${l.length} empatados`, `${l.length} tied`) : l.join(T(" contra ", " vs "))); }
    if (!v.duelo && !v.corte && v.ronda > 1 && v.ronda < 5 && t > v.sale - R.SALEN + 300 && t < v.sale + 1500) return say(T("Menos refugios", "Fewer covers"), rapida() ? T("y dispara más seguido", "and faster shots") : tres() ? T("y Kizaru dispara más rápido", "and Kizaru fires faster") : T("y la luz cae más rápido", "and the light falls faster"));
    if (own && !own.jefe && !own.muere && !v.corte && R.volando(own, t) && t - own.v.a > 900) return say(T(`Regresas en ${Math.ceil((own.v.u - t) / 1000)}`, `Back in ${Math.ceil((own.v.u - t) / 1000)}`), "");
    if (own?.muere && t - own.muere > 1600) return say(T("Quedaste fuera de esta ronda", "You're out for this round"), sigue); if (own?.paso && t - own.paso > 1600) return say(T(`Llegaste ${ORD(own.lug)}`, `You came ${ORD(own.lug)}`), sigue); return say("");
  }
  if (v.phase === "fin") { if (al("fin", e, 0, 1200)) { entra.destello("#fff6c0", 0.8); audio.efecto("gana"); for (let k = 0; k < 4; k++) setTimeout(() => brillos(V((k - 1.5) * 0.9, 2.2, 4.4), 20, CONFETI, { up: 5, spread: 3, size: 0.36, life: 1.3 }), 250 + k * 330); } const n = v.players[v.gana].score; return say(T(`¡Gana ${arroba(v.gana)}!`, `${arroba(v.gana)} wins!`), n ? T(`${n} ${n === 1 ? "punto" : "puntos"}`, `${n} ${n === 1 ? "point" : "points"}`) : T("Fue quien llegó más lejos", "Got the farthest")); }
}
/** El botón y el aviso de que te va a caer. */
function guia(v, t, ms) {
  const p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !ended && !paused() && u === null; for (const id of ["cargas", "balas"]) $(id).classList.toggle("falla", ms - falla < 260); if (soyK()) return peligro(0); const libre = va && !R.atado(p, t), pos = guys[me()]?.root.position; let k = 0;
  if (libre && t >= p.inm) for (const w of v.tiros) if (Math.hypot(w.x - pos.x, w.z - pos.z) < R.alcance(w.k) + 0.35 && !R.salvo(v, pos.x, pos.z, t, w.i)) k = 1; if (k && !peligro.antes) navigator.vibrate?.(18); peligro.antes = k; peligro(k * (0.75 + Math.sin(ms / 40) * 0.25));
  const b = $("pega"); b.classList.toggle("no", va && !libre); b.classList.toggle("ya", Boolean(k) && R.puede(v, p, t)); b.style.setProperty("--k", libre && p.g ? clamp((p.g + R.OTRA - t) / R.OTRA) : 0); if (v?.phase === "play" && !ensayo && t - v.at > 9000) $("teclas").hidden = true;
}
/** En qué sombra estoy: su orilla se prende. */
const miSombra = (v, t) => { const i = propio(), p = v?.players[i]; if (!p || p.jefe || R.atado(p, t)) return 0; const o = guys[i].root.position; return R.sombra(v, o.x, o.z)?.id ?? 0; };
const VACIO = { refugios: [], tiros: [] };
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return; if (ensayo) practican(now());
  const t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null, [w, h] = mv ? [mv, m] : [v, t]; script(v, t, mv, m); const parado = paused() ? 0 : dt;
  if (w && !paused() && !ended) { novedades(w, h, mv ? "m" : ""); gente(w, h, ms, dt, Boolean(mv)); if (!mv) estorban(); } else if (!w && !ended) guys.forEach((g, i) => { if (esK(i)) return; const n = room.seats.length; g.root.visible = i < n; if (i >= n) return vacia(g); const q = n < 3 ? 0 : (i - n / 2) / (n - 1); g.root.position.set(q * mundo.A * 1.7, 0, mundo.B - 1.6 - (i % 2) * 1.2); g.root.rotation.set(0, 0, 0); g.anima("idle"); mueveCuerpo(g, dt); suelo(g, g.root.position); }); else if (ended || paused()) guys.forEach((g) => mueveCuerpo(g, dt));
  frameCamera(dt, v, t, w, h); mundo.salida.visible = !ended && !enFoto(w); if (!ended) { mundo.ponAgua(w?.phase === "play" ? R.borde(w, h) : null, parado); almirantes(w, h, ms, parado, Boolean(mv)); const q = w && !enFoto(w) ? w : VACIO; if (w) { mundo.ponRefugios(q.refugios, (soyK() && !mv ? [me()] : jefes()).map((j) => R.foco(w, j)), dt, /* cada Kizaru ve solo su sombra: es donde él no da */ mv ? 0 : miSombra(v, t), (x, z) => atras.tapa(x, z, 1.1)); mundo.ponTiros(w.phase === "play" || mv ? q.tiros : [], h, dedo); } miMano(mv ? null : v, t, dt); } etiquetas(h); pintaGlobos();
  guia(v, t, ms); mundo.mueve(parado); stage.pintar(dt); vivo = true;
}

// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. También tostados. */
async function calienta() {
  mundo.llena(); estrella(0, V(0, 1, 0), 0); for (const g of guys) { g.root.visible = true; if (!g.mallas.length) listo(g); } for (const on of [true, false]) { for (const g of guys) if (!g.kiz) tuesta(g, on); await stage.calienta(crew, guys, mundo.DIBUJOS); } mundo.limpia(); mundo.mano.visible = false; ESTRELLAS[0].visible = false; for (const g of guys) vacia(g); view = null;
}

/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. El reloj arranca cuando ya cargó. */
let ritmo = 0, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@ohara,@luna,@roy,@ana,@beto,@max").split(",").slice(0, R.MAX), m = { t: "s", me: own, level, status: "waiting", kizarus: Number(HASH.get("kizarus")) || 1, disparo: Number(HASH.get("disparo")) || 1, error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { if (names.length > 1) m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, ...Object.fromEntries(["kizarus", "rondas", "vidas", "balas", "dura", "disparo"].map((k) => [k, Number(HASH.get(k))])), lugares: m.seats.map((q) => q.color) }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
  const L = Number(HASH.get("bot")) || undefined, solos = crearBots(s.players.map((_, i) => i).filter((i) => i !== own || SOLO), L === undefined ? undefined : s.players.map(() => L)); real = () => m.pausedAt ?? hora(); sala = { jugada: (d) => luego(() => entraJ(own, d)), ahora: hora, salir() {} };
  globalThis.__pausa = () => { if (m.pausedAt) { R.resume(s, Math.round(hora()), m.pausedAt); m.pausedAt = null; } else m.pausedAt = Math.round(hora()); send(); }; globalThis.__manda = send;
  setInterval(() => { if (m.pausedAt) return; const t = Math.round(hora()); let any = false, w; while ((w = R.wakeAt(s)) !== null && w <= t) { R.advance(s, t); any = true; } if (any) send(); solos(s, t, entraJ); }, 16);
  estado({ ...m, status: "playing", view: copia(R.view(s)) });
}
(async () => {
  try {
    progress(20); const c = await cargar(stage.grad, AVATAR); progress(60); await Promise.race([Promise.all(['60px "Lilita One"', '800 16px "Plus Jakarta Sans"'].map((f) => document.fonts?.load(f))), new Promise((f) => setTimeout(f, 4000))]).catch(() => {}); progress(75);
    if (!DEMO) { sala = await entrar(TOKEN, { estado, ligero: pedacito, aviso: avisos({ T, stop, fuera: OBS ? () => tell("done") : null }) }); if (!sala) return; real = () => room?.pausedAt ?? sala.ahora(); while (!room) await new Promise((f) => setTimeout(f, 50)); }
    crew = c; document.body.classList.toggle("ver", MIRA); if (DEMO) demo(); else estado(room); await Promise.race([Promise.all(guys.map((g) => g.lista)), new Promise((f) => setTimeout(f, 6000))]); progress(88); await calienta(); if (DEMO) { hora(); ritmo = 1; } requestAnimationFrame(loop); progress(100); setTimeout(() => { $("load").classList.add("bye"); tell("ready"); }, 250);
  } catch (e) { console.error(e); stop(T("El juego no cargó. Revisa tu internet y vuelve a entrar.", "The game didn't load. Check your connection and try again.")); if (OBS) tell("done"); }
})();
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, set ritmo(k) { hora(); ritmo = k; } };
