// «Barbanegra en Banaro»: dibujo, controles y sonido. Las reglas (las mismas de la sala) están en banaro-reglas.js; la conexión, en ../motor/.
//   index.html#m=TOKEN                  jugar o mirar una mesa (el token dice qué lugar es; lo firma lib/chests/room.ts)
//   index.html#m=TOKEN&obs=…[&s=1]      dentro del overlay de OBS
//   index.html#prueba=1[&yo=2][&ver=1][&solo=1][&d=2][&lag=160][&bucle=1][&ya=1][&rondas=3][&balas=15][&dura=60][&espera=1][&a=@barbanegra,@uno,@dos,…]   en este aparato, sin guardar nada (el primero es Barbanegra)
// Quien corre: palanca (o WASD / flechas) y un botón, Brincar (Espacio). Barbanegra: arrastra para apuntar y suelta (con ratón, un clic); escoge barril o casa con sus dos botones (1 y 2, o clic derecho).
// `eco` = lo que mandó la sala + lo que todavía no cuenta, contado aquí con la MISMA cuenta (`R.cuenta`): por eso lo tuyo se ve al instante. A quién le dio y quién pasó solo se enseña
// cuando la sala ya lo dijo o ya pasó `SEGURO`: nadie sale rodando y luego «se desrueda».
// Todo se piensa plano, como en las reglas: `mundo.cuesta` inclina el dibujo y `deAlto` sube la cámara y los letreros. La foto final y el podio son en lo parejo, afuera del arco (`llano`).
import * as THREE from "three";
import * as R from "./banaro-reglas.js";
import * as audio from "./banaro-audio.js";
import { crearBarbanegra, crearBots, crearCorredor } from "./banaro-bot.js";
import { AVATAR, cargar, COLORES } from "../motor/avatar.js";
import { cuida, enPodio, nombre } from "../motor/nombre.js";
import { botonera } from "../motor/botonera.js";
import { crearEntrada, paso } from "../motor/entrada.js";
import { acercar, volar } from "../motor/golpe.js";
import { calm, crearEscena } from "../motor/escena.js";
import { acuesta } from "../motor/acostado.js";
import { crearPalanca } from "../motor/palanca.js";
import { TRAJES } from "../motor/ropa.js";
import { avisos, entrar } from "../motor/sala.js";
import { crearMundo, GRANDE, ROCA, SUBE } from "./mundo.js";
const $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), TOKEN = HASH.get("m"), OBS = HASH.get("obs"), DEMO = !TOKEN, MIRA = Boolean(OBS) || HASH.has("bucle"), SOLO = HASH.has("solo");
if (DEMO && !HASH.has("prueba") && /oharatcg\.com$/.test(location.hostname)) location.replace("/juegos");
const EN = !OBS && /(?:^|; )ohara-lang=en/.test(document.cookie), T = (es, en) => (EN ? en : es);
if (DEMO && !MIRA && HASH.has("lado")) acuesta(true, T); // «Acostado en el teléfono» (Studio → Juegos → Reglas); en las partidas lo dice la sala (`room.lado`)
if (EN) { document.documentElement.lang = "en"; for (const e of document.querySelectorAll("[data-en]")) e.textContent = e.dataset.en; for (const e of document.querySelectorAll("[data-en-label]")) e.setAttribute("aria-label", e.dataset.enLabel); }
const tell = (juego) => OBS && parent.postMessage({ juego }, location.origin);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), PI = Math.PI, TAU = PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, brinco = (x) => { const k = clamp(x); return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; }, uno = (l) => l[Math.floor(Math.random() * l.length)];
const CONFETI = ["#ffc53a", "#ff7a45", "#5ad1ff", "#8ee06a", "#ffffff"], ORO = "#c9a13a", CORONA = '<svg class="corona" viewBox="0 0 24 24" stroke-linejoin="round"><path d="M2.500 7.500 7 11l5-7.500 5 7.500 4.500-3.500-2 12h-15z"/></svg>';
addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Escena ----------
const stage = crearEscena($("c")), { scene, camera } = stage, SIZE = 0.74, { hacia, BARRIL, CASA } = R;
let mundo, crew, guys = [], podio = [], shake = 0;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
const corre = (a, b, k) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * k; };

/** Lo parejo, afuera del arco: ahí son la foto final y el podio. */
const LLANO = -1.2; let plana = false; const deAlto = (z) => (plana ? LLANO : mundo.piso(z)), brillos = (at, ...r) => stage.brillos(V(at.x, at.y + deAlto(at.z), at.z), ...r);
const plaza = new THREE.Group(); plaza.position.y = LLANO; scene.add(plaza);
function llano(on) { if (plana === on) return; plana = on; if (!on && trono) trono.visible = false; view = null; for (const g of guys) (on ? plaza : mundo.cuesta).add(g.root, g.sombra, g.disco); }
// ---------- Estado ----------
let room = null, sala = null, real = () => Date.now(), now = () => real(), tags = [], fichas = [], ended = false, seenPhase = "", vivo = false, quieto = false, countdown = 9;
/** `base` = lo último de la sala · `mios` = lo que mandé y la sala no me confirma · `eco` = todo eso contado hasta ahorita · `ensayo` = la práctica mientras esperas. */
let base = null, eco = null, mios = [], qn = 0, ensayo = null; const dichos = new Set();
const paused = () => Boolean(room?.pausedAt), me = () => room?.me ?? -1, playing = () => room && (room.status === "playing" || room.status === "done") && room.view, propio = () => (SOLO || MIRA ? -1 : me());
/** Quién es Barbanegra (lo mismo que `create`). Ya jugando lo dice la partida. */
const jefe = () => { const v = room?.view; if (v) return v.jefe; const l = (room?.seats ?? []).map((s) => s.color); return l.length ? l.indexOf(Math.min(...l)) : 0; };
const esB = (i) => i === jefe(), soyB = () => propio() >= 0 && esB(propio()), /** Cuántos corren. */ corredores = () => room.seats.length - 1, reloj = (v, t) => (v?.phase === "play" && t < v.wait ? v.wait : t);
const color = (i) => (esB(i) ? ORO : COLORES[((room.seats[i]?.color ?? i + 1) + 7) % 8]), arroba = (i) => room.seats[i]?.name ?? T("Alguien", "Someone");
const suena = new Set(); /** true UNA vez al llegar a ese momento (nunca si llegó tarde). */
const al = (k, e, ms = 0, tarde = 500) => { if (e < ms || suena.has(k)) return false; suena.add(k); return vivo && e - ms < tarde; };
function cuenta(t) {
  if (!base) return null; if (!eco) { eco = structuredClone(base); if (eco.phase === "play") for (const m of mios) R.forma(eco, { ...m }); } if (eco.phase === "play") R.cuenta(eco, t); return eco;
}
const deLaSala = (v) => { base = v; eco = null; const i = me(); if (i >= 0 && v.players[i]) { qn = Math.max(qn, v.players[i].q); mios = mios.filter((m) => m.q > v.players[i].q && now() - m.t < 1800); } };
/** Al final: todos juntos de frente, quien ganó adelante. */
const enFoto = (v) => v?.phase === "fin", ladoFoto = (n) => [Math.ceil(n / 2), n > 5 ? 1 : 1.1], lugarFoto = (v, i) => { const l = v.players.flatMap((p, k) => (p.jefe || k === v.gana ? [] : [k])), k = l.indexOf(i), [m, d] = ladoFoto(l.length); return i === v.gana ? { x: 0, z: mundo.B + 10.6 } : { x: k < m ? 0.15 - (m - k) * d : (k - m + 1) * d - 0.15, z: mundo.B + 8.7 + (k % 2) * 0.25 }; }; // quien ganó, adelante; los demás a los lados, nadie justo detrás
const SEGURO = 280, seguro = (h, t, muestra) => muestra || ensayo || t - h.t >= SEGURO || Boolean(base?.hechos.some((q) => q.key === h.key));
const copia = (x) => JSON.parse(JSON.stringify(x));

// ---------- La gente ----------
function muneco(i, c, jefe) {
  const g = crew.crear({ color: jefe ? "#ffc93c" : c, ropa: TRAJES[jefe ? "barbanegra" : "vaquero"].ropa, traje: room.seats[i]?.traje }); g.root.scale.setScalar(jefe ? GRANDE : SIZE); g.sombra = mundo.sombra(jefe ? 1.9 : 0.5); g.disco = mundo.disco(c, i === propio()); (plana ? plaza : mundo.cuesta).add(g.root, g.sombra, g.disco); g.disco.visible = false; if (!jefe) { g.barril = mundo.barril(); g.barril.scale.setScalar(1.35); g.barril.visible = false; mundo.cuesta.add(g.barril); }
  return Object.assign(g, { i, jefe, giro: 0, incl: 0, puff: 0, lejos: true, visto: {}, vuelo: null });
}
const vacia = (g) => { g.sombra.visible = g.disco.visible = false; if (g.barril) g.barril.visible = false; };
/** Cuántos muñecos hay: los de la mesa y, para practicar o para la muestra, al menos dos que corran. */
const cuantos = () => Math.max(3, room.seats.length);
/** 1.º, 2.º, 3.º. */
const ORD = (n) => (EN ? ["", "1st", "2nd", "3rd"][n] ?? `${n}th` : `${n}.º`);
function seats() {
  const J = jefe(), key = room.seats.map((s) => `${s.name}·${s.color}`).join("|") + me() + J; if (seats.key === key) return; seats.key = key;
  for (const g of guys) { g.root.removeFromParent(); g.sombra.removeFromParent(); g.disco.removeFromParent(); g.barril?.removeFromParent(); } for (const id of ["tags", "marca"]) $(id).replaceChildren(); guys = []; tags = []; fichas = []; ensayo = null; $("marca").className = `m${corredores()}`; $("tags").className = room.seats.length > 6 ? "muchos" : "";
  for (let i = 0; i < cuantos(); i++) guys.push(muneco(i, color(i), i === J));
  room.seats.forEach((s, i) => {
    const own = i === me(), c = color(i), j = i === J, t = el("div", { className: `tag${own ? " me" : ""}${j ? " jefe" : ""}`, innerHTML: j ? CORONA : "" }); t.append(nombre(own ? T("TÚ", "YOU") : s.name)); t.style.setProperty("--c", c); $("tags").append(cuida(t)); tags.push(t);
    const f = el("div", { className: `ficha${own ? " me" : ""}` }); f.append(nombre(own ? T("TÚ", "YOU") : s.name), el("i", { className: "pips" }), el("span", { textContent: "0" })); f.style.setProperty("--c", c); fichas.push(f); if (!j) $("marca").append(f);
  });
  $("jn").replaceChildren(nombre(J === me() ? T("TÚ", "YOU") : (room.seats[J]?.name ?? "Barbanegra"))); $("jefe").classList.toggle("me", J === me()); document.body.classList.toggle("teach", soyB()); $("corre").textContent = CORRE[soyB() ? 1 : 0];
}
/** La cuesta se arma con su tamaño (crece con cuánta gente corre). Si Ohara cambia la mesa mientras esperan, se quita la anterior. */
let armada = "", base0 = null;
function arma(n) {
  const f = R.campo(Math.max(1, n - 1)), k = `${f.a}`; if (k === armada) return; if (armada) { for (const o of [...scene.children]) if (!base0.has(o)) scene.remove(o); seats.key = ""; ESTRELLAS.length = 0; } else base0 = new Set(scene.children); armada = k; mundo = crearMundo(stage, f); trono = mundo.barril(); trono.userData.rueda.rotation.z = PI / 2; trono.userData.rueda.position.y = 0.5; trono.visible = false; plaza.add(trono); PLANO.set(TMP.set(0, 1, SUBE), -(f.b * SUBE + 0.5)); PLANO.normalize();
}
// ---------- Textos ----------
let said = ""; function say(text, small = "") { const k = text + small; if (k === said) return; said = k; $("say").hidden = !text; $("say").children[0].textContent = text; $("say").children[1].textContent = small; }
let bigT; function big(text, secs = 1.3, clase = "") { const b = $("big"); clearTimeout(bigT); b.hidden = false; b.textContent = text; b.className = clase; b.style.fontSize = ""; if (b.scrollWidth > b.clientWidth) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * b.clientWidth * 0.95) / b.scrollWidth}px`; b.style.setProperty("--t", `${secs}s`); void b.offsetWidth; b.classList.add("show"); bigT = setTimeout(() => (b.hidden = true), secs * 1000); }
const box = V(), project = (p) => { box.set(p.x, p.y + deAlto(p.z), p.z).project(camera); return [((box.x + 1) / 2) * innerWidth, ((1 - box.y) / 2) * innerHeight]; };
const techoAlto = () => (innerWidth >= innerHeight || $("marca").hidden || document.documentElement.classList.contains("cine") ? ($("jefe").hidden ? (u !== null ? entra.libre.top : 8) : $("jefe").getBoundingClientRect().bottom) : $("marca").getBoundingClientRect().bottom);
function pop(text, at, clase = "", c = null) { const [x, y] = project(at); if (x < -40 || x > innerWidth + 40 || y < -40 || y > innerHeight + 40) return; const p = el("div", { className: `pop ${clase}`, textContent: text }); $("pops").append(p); const w = p.offsetWidth / 2 + 6; p.style.setProperty("--x", `${Math.min(innerWidth - w, Math.max(w, x))}px`); p.style.setProperty("--y", `${Math.max(techoAlto() + 34, y)}px`); if (c) p.style.setProperty("--c", c); p.addEventListener("animationend", () => p.remove()); while ($("pops").children.length > 14) $("pops").firstChild.remove(); }
const globos = new Map(); let pedidos = []; const globo = (key, text, at, clase = "") => pedidos.push({ key: key + text, text, at: at.clone(), clase });
function pintaGlobos() {
  const usados = new Set(); for (const { key, text, at, clase } of pedidos) { let g = globos.get(key); if (!g) { g = el("div", { className: `globo ${clase}` }, el("span", { textContent: text })); $("globos").append(g); globos.set(key, g); } usados.add(key); const [x0, y] = project(at), w = g.offsetWidth / 2 + 5, tope = techoAlto() + g.offsetHeight + 4, x = y < tope ? x0 + (x0 < innerWidth * 0.56 ? 1 : -1) * (w + 26 + innerWidth * 0.03) : x0; g.style.setProperty("--at", `translate(${Math.min(innerWidth - w, Math.max(w, x))}px,${Math.max(tope, y)}px) translate(-50%,-100%)`); } // si arriba no cabe, a un lado de su cabeza
  for (const [k, g] of globos) if (!usados.has(k)) { g.remove(); globos.delete(k); } pedidos = [];
}
const prizes = (list) => (list ?? []).slice(0, 2).map((p) => el("div", { className: "premio" }, ...(p.image ? [el("img", { src: p.image, alt: "" })] : []), el("span", { textContent: T(`El 1.º gana: ${p.name}`, `1st place wins: ${p.name}`) })));

function waiting() {
  const missing = room.seats.filter((s) => !s.here), names = missing.map((s) => s.name), wait = $("espera");
  say(room.error ? T("No se pudo empezar", "Couldn't start") : room.status === "starting" ? T("¡Ya casi!", "Almost there!") : !missing.length ? T("¡Listos!", "All set!") : names.length > 1 ? T(`Faltan ${names.length}`, `${names.length} missing`) : T(`Falta ${names[0]}`, `Waiting for ${names[0]}`), room.status === "starting" ? "" : !missing.length ? T("Ohara ya casi empieza", "Ohara is about to start") : `${room.seats.length - missing.length}/${room.seats.length}`);
  const key = JSON.stringify([room.stakes, room.error, soyB(), jefe()]); if (wait.dataset.k === key) return; wait.dataset.k = key; const b = (room.stakes?.berries ?? []).slice(0, room.seats.length).filter(Boolean);
  const line = b.slice(0, 4).map((n, i) => `${i + 1}.º +${n}`).join(" · ") + " Berries", wins = prizes(room.stakes?.prizes);
  if (OBS) { wins.splice(1); if (!wins.length && b.length) wins.push(el("div", { className: "premio", textContent: line })); wins.unshift(el("div", { className: "premio", textContent: "Entra a oharatcg.com\u200b/juegos" })); }
  else if (b.length) { if (wins.length) wins.at(-1).lastChild.append(el("br"), line); else wins.push(el("div", { className: "premio", textContent: line })); }
  const gana = corredores() > 3 ? T("Los 3 primeros en llegar arriba ganan 3, 2 y 1 puntos.", "The first 3 to the top get 3, 2 and 1 points.") : corredores() > 2 ? T("Los 2 primeros en llegar arriba ganan 3 y 2 puntos.", "The first 2 to the top get 3 and 2 points.") : T("Quien llega primero arriba gana 3 puntos.", "The first one to the top gets 3 points.");
  wait.replaceChildren(...wins, ...(room.error ? [el("div", { className: "premio", textContent: room.error })] : []), ...(me() >= 0 && !room.error ? [el("div", { className: "premio", textContent: soyB() ? T("Tú eres Barbanegra: arrastra para apuntar y suelta. El barril es rápido pero se brinca; la casa es ancha y no se brinca, pero hay hoyos. Practica mientras empieza.", "You are Blackbeard: drag to aim and release. Barrels are fast but can be jumped; houses are wide and can't, but there are pits. Practice while you wait.") : `${gana} ${T("El barril se brinca. La casa no: rodéala o métete a un hoyo. Practica mientras empieza.", "Jump the barrels. You can't jump a house: go around it or drop into a pit. Practice while you wait.")}` })] : []));
}
function podium() {
  const rank = room.places ?? R.places(room.view); if (!rank) return; const v = room.view, n = rank.length, list = el("div", { id: "lista", className: `${n > 4 ? "muchos" : ""}${n > 6 ? " dos" : ""}` }), won = rank[0], own = rank.find((p) => p.seat === me()), b = room.stakes?.berries ?? [], nadie = !won.score;
  const cuantas = (p) => { const n = esB(p.seat) ? v.players[p.seat].score : p.score; return esB(p.seat) ? T(`Tumbó a ${n}`, `${n} knocked down`) : T(`${n} ${n === 1 ? "punto" : "puntos"}`, `${n} ${n === 1 ? "point" : "points"}`); };
  for (const p of rank) { const s = room.seats[p.seat], row = el("div", { className: `row${p.seat === me() ? " me" : ""}` }, el("em", { textContent: esB(p.seat) ? "" : p.place }), s.avatar ? el("img", { src: s.avatar, alt: "" }) : el("span", { className: "a", textContent: s.name.replace("@", "").slice(0, 1).toUpperCase() }), nombre(s.name, true), el("small", { textContent: cuantas(p) }, ...(b[p.place - 1] ? [el("span", { textContent: ` · +${b[p.place - 1]} ฿` })] : []))); row.style.setProperty("--c", color(p.seat)); list.append(row); }
  const win = room.stakes?.prizes?.length ? prizes(room.stakes.prizes) : []; win.forEach((w, i) => (w.lastChild.textContent = T(`${arroba(won.seat)} se lleva: `, `${arroba(won.seat)} takes home: `) + room.stakes.prizes[i].name)); const igual = !nadie && !esB(rank[1]?.seat) && rank[1]?.score === won.score;
  $("panel").replaceChildren(el("h2", { textContent: own?.place === 1 ? T("¡Ganaste!", "You won!") : T(`¡Gana ${arroba(won.seat)}!`, `${arroba(won.seat)} wins!`) }), ...(nadie || igual ? [el("p", { textContent: nadie ? T("Nadie llegó arriba: gana quien subió más", "Nobody made it: whoever climbed the most wins") : T("Con los mismos puntos gana quien llegó primero a ese número", "Same points: whoever got there first wins") })] : []), list, ...win, ...(MIRA ? [] : [DEMO ? el("button", { className: "main", textContent: T("Jugar otra vez", "Play again"), onclick: () => location.reload() }) : el("a", { className: "main", href: "/juegos", textContent: T("Volver a Ohara", "Back to Ohara") })]));
  for (const id of ["pad", "palanca", "teclas", "say", "marca", "big", "jefe", "reloj", "armas"]) $(id).hidden = true; $("panel").hidden = false; said = ""; trono.visible = false; peligro(0); entra.destello("#ffe2a0", 0.7); llano(true); view = null; mundo.limpia(); mundo.ponOscuro(null); mundo.ponHoyos([]); mundo.telon.visible = mundo.roquedal.visible = true; for (const e of ESTRELLAS) e.visible = false;
  // Los tres primeros en sus tarimas; los demás atrás, parejos y siempre a la vista.
  const Z0 = mundo.B + 9, atras = n - 3, lugar = (k) => (k % 2 ? 1 : -1) * (1 + (k >> 1) * 1.22); if (atras > 0) { const largo = atras > 1 ? 2 * (1 + ((atras - 1) >> 1) * 1.22) + 1.4 : 1.7, centro = atras === 1 ? -1 : atras % 2 ? -0.61 : 0, d = new THREE.Group(); mundo.pon(d, new THREE.BoxGeometry(largo, 2.5, 1.3).translate(centro, 1.25, Z0 - 2.4), mundo.TABLA, 0.035); mundo.pon(d, new THREE.BoxGeometry(largo + 0.1, 0.12, 1.4).translate(centro, 2.5, Z0 - 2.4), mundo.toon("#e8b06c"), 0.02); plaza.add(d); podio.push(d); }
  rank.forEach((p, k) => {
    const g = guys[p.seat], j = esB(p.seat), c = color(p.seat), h = k < 3 ? [1.25, 0.8, 0.5][k] : 2.56, x = k < 3 ? [0, -1.85, 1.85][k] : lugar(k - 3), z = Z0 + (k < 3 ? 0.7 : -2.3); if (k < 3) { const d = mundo.barril(); d.userData.rueda.rotation.z = PI / 2; d.userData.rueda.position.y = 0.5; d.scale.set(1.5, h, 1.5); d.position.set(x, 0, z); plaza.add(d); podio.push(d); const a = new THREE.Group(); mundo.pon(a, new THREE.CylinderGeometry(0.84, 0.84, 0.1, 30).translate(0, h, 0), mundo.toon(c), 0.022); a.position.set(x, 0, z); plaza.add(a); podio.push(a); }
    vacia(g); g.podio = V(x, h + (k < 3 ? 0.05 : 0), z); g.sube = k > 2 && n > 6 && k % 4 > 1; g.root.visible = true; g.root.position.copy(g.podio); g.root.scale.setScalar(j ? SIZE * 1.18 : SIZE); g.root.rotation.set(0, k < 3 ? [0, 0.25, -0.25][k] : 0, 0); if (k > 2) tags[p.seat].classList.add("mini"); g.anima(k === 0 ? "dance" : j ? "sit" : k < 3 ? "wave" : k === n - 1 ? "sit" : "idle"); g.cara(k === 0 ? "happy" : j || k === n - 1 ? "cry" : "open");
  }); guys.slice(room.seats.length).forEach((g) => { g.root.visible = false; vacia(g); });
  audio.ponte("calma"); audio.volumen(0.14); audio.efecto("gana"); for (let k = 0; k < 7; k++) setTimeout(() => brillos(V((k % 3) - 1, 3.2, Z0 + 1.2), 26, CONFETI, { up: 5, spread: 3, size: 0.4, life: 1.6 }), k * 420);
  if (OBS) setTimeout(() => tell("done"), 11000);
  if (HASH.has("bucle")) setTimeout(() => location.reload(), 9000);
}
// ---------- Lo que manda la sala ----------
function estado(m) {
  const before = room; room = m; if (!MIRA && !DEMO) acuesta(Boolean(m.lado), T); if (!crew) return; const otra = armada; arma(m.seats.length); const antesK = seats.key; seats(); if (vivo && (otra !== armada || antesK !== seats.key)) calienta();
  if (m.status === "cancelled") { sala?.salir(); if (OBS) return tell("done"); return stop(T("Esta partida se canceló. Tu turno sigue guardado.", "This game was cancelled. Your turn is safe.")); }
  if (before?.me >= 0 && m.me < 0) { sala?.salir(); return stop(T("Ohara le dio tu lugar a otra persona. Tu turno sigue guardado.", "Ohara gave your seat to someone else. Your turn is safe.")); }
  controles();
  if (!playing()) { if (before) m.seats.forEach((s, i) => { if (s.here && before.seats[i]?.here === false) { audio.efecto("entra"); const p = guys[i]?.root.position; if (p) mundo.humo(p.clone().setY(0.4), 6, { size: 0.8, spread: 1.4 }); } }); $("espera").hidden = false; waiting(); if (!ensayo) practica(); return m.seats.forEach((s, i) => tags[i].classList.toggle("out", !s.here)); }
  if (ensayo) { ensayo = null; olvida(); } $("espera").hidden = true; const v = m.view; if (paused() !== quieto) pausa(); deLaSala(v); if (seenPhase !== v.phase) { const antes = seenPhase; seenPhase = v.phase; phase(v, antes); }
}
/** Llegó solo lo que hizo alguien: se cuenta aquí igual que en la sala. `l` = hacia dónde apunta Barbanegra y con qué. */
function pedacito({ m, l }) {
  if (!playing() || base?.phase !== "play") return; if (l) { for (const v of [base, eco]) if (v) v.mira = { x: l[0], z: l[1], k: l[2] }; return; }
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
const CORRE = [T("¡SUBE!", "CLIMB!"), T("Tragando…", "Swallowing…")];
const RISAS = () => [T("¡Zehahahaha!", "Zehahahaha!"), T("¡Todo el pueblo es mío!", "The whole town is mine!"), T("¡Aquí les va otra!", "Here comes another!"), T("¡Rueden, rueden!", "Roll, roll!")], AYES = () => [T("¡Ayyy!", "Owww!"), T("¡Mi sombrero!", "My hat!"), T("¡Otra vez nooo!", "Not agaaain!"), T("¡Paren eso!", "Make it stop!"), T("¡Me mareooo!", "I'm dizzyyy!")];
let habla = null; const dice = (text, ms = 1500) => (habla = { text, hasta: performance.now() + ms });
const cabeza = () => { const g = guys[jefe()].root.position; return V(g.x, g.y + 1.75 * GRANDE, g.z); };
let tiron = 0;
function novedades(v, t, muestra = "") {
  const yo = muestra ? -1 : propio(), B = !muestra && soyB(); let tumbo = 0;
  for (const h of v.hechos) {
    const key = muestra + h.key; if (dichos.has(key) || (["pega", "pasa", "hunde"].includes(h.h) && !(h.h === "hunde" && h.m.includes(yo)) && !seguro(h, t, muestra))) continue; dichos.add(key); if (!(vivo && t - h.t < 900)) continue;
    const mia = h.i === yo, k = mia || yo < 0 ? 1 : 0.4, g = guys[h.i]?.root.position;
    if (h.h === "suelta") { tiron = 1; audio.efecto(h.k ? "casa" : "barril", 0.9); mundo.humo(V(0, 0.6, mundo.ZB), h.k ? 7 : 4, { tipo: "sombra", size: h.k ? 1.5 : 1, spread: 2.4, up: 1.6 }); if (!muestra && Math.random() < 0.09) dice(uno(RISAS()), 1300); }
    if (h.h === "traga") { audio.efecto("traga", 1); if (!B && !muestra) big(T("¡Está tragando!", "He's swallowing!"), 1, "traga"); if (yo >= 0) navigator.vibrate?.(30); }
    if (h.h === "listo") { audio.efecto("listo", 0.9); if (B) navigator.vibrate?.(25); else if (!muestra && Math.random() < 0.6) dice(uno(RISAS()), 1300); }
    if (h.h === "brinca") { audio.efecto("brinca", k * 0.8); mundo.humo(g.clone().setY(0.1), 3, { size: 0.5, spread: 1, vida: 0.4 }); }
    if (h.h === "pega") {
      const at = V(h.x, 0.8, h.z), cerca = yo >= 0 && !B ? clamp(1.25 - guys[yo].root.position.distanceTo(at) / 10, 0.3, 1) : 0.85; mundo.dibujo("pega", at, { de: 0.8, a: h.k ? 3.4 : 2.4, vida: 0.26, orden: 11 }); audio.efecto(h.k ? "aplasta" : "pega", mia ? 1 : cerca); shake = Math.max(shake, mia ? 1.1 : cerca * 0.5); tumbo++;
      pop(mia ? T("¡PUM!", "WHAM!") : uno(AYES()), at.clone().setY(2.1), mia ? "malo" : B ? "yo" : "", mia ? null : color(h.i)); if (mia) { navigator.vibrate?.([140, 50, 90]); audio.efecto("tedio"); big(h.k ? T("¡Te llevó la casa!", "The house got you!") : T("¡Te dio el barril!", "The barrel got you!"), 1.1, "mal"); } if (B) navigator.vibrate?.([20, 30, 60]);
    }
    if (h.h === "rompe") { mundo.rompe({ x: h.x, z: h.z }); audio.efecto("rompe", 0.6); }
    if (h.h === "hunde") { for (const i of h.m) { const q = guys[i]?.root.position; if (q) mundo.hunde(q); } const yoSi = h.m.includes(yo); audio.efecto("hunde", yoSi || yo < 0 ? 1 : 0.5); if (yoSi) { big(T("¡Te tragó la oscuridad!", "The darkness got you!"), 1.4, "oscuro"); navigator.vibrate?.([90, 40, 90]); } }
    if (h.h === "pasa") { const at = V(h.x, 0.9, -mundo.B); brillos(at, 26, CONFETI, { up: 5, spread: 3.4, size: 0.36, life: 1 }); mundo.onda(V(h.x, 0.05, -mundo.B - 0.4), { r: 2.2, color: "#ffe04a" }); audio.efecto(mia ? "gana" : "punto", k); if (h.n) pop(`+${h.n}`, at.clone().setY(2.3), mia ? "yo" : "", mia ? "#ffe04a" : color(h.i)); if (!muestra) { big(!mia ? T(`¡${arroba(h.i)} llegó ${ORD(h.k)}!`, `${arroba(h.i)} is ${ORD(h.k)}!`) : ensayo ? T("¡LLEGASTE!", "YOU MADE IT!") : T(`¡LLEGASTE ${ORD(h.k)}!`, `YOU'RE ${ORD(h.k)}!`), mia ? 1.5 : 1.1, mia ? "oro" : "paso"); if (mia) navigator.vibrate?.([30, 30, 140]); if (Math.random() < 0.6) dice(uno([T("¡Bah! ¡Suerte!", "Bah! Lucky!"), T("¿¡Cómo pasó!?", "How'd you get past?!"), T("¡Bájate de ahí!", "Get down from there!")]), 1500); } }
    if (h.h === "corta") { for (const c of h.l) { const w = sueltas.get(c.id); if (w) mundo.rompe(w, c.k); } }
    if (h.h === "todos") { audio.efecto("traga", 1); entra.destello("#0c1230", 0.9); shake = 1; for (const i of h.m) { const q = guys[i]?.root.position; if (q) mundo.hunde(q); } if (!muestra) { big(T("¡Se acabó el tiempo!", "Time's up!"), 1.4, "mal"); dice(T("¡Zehahahaha!", "Zehahahaha!"), 1700); } if (h.m.includes(yo)) navigator.vibrate?.([60, 30, 60]); }
  }
  if (B && tumbo > 1) big(tumbo === 2 ? T("¡Doble!", "Double!") : tumbo === 3 ? T("¡Triple!", "Triple!") : T(`¡${tumbo} de un jalón!`, `${tumbo} at once!`), 1.1, "oro"); if (B && tumbo) audio.efecto("punto");
}
/** Dónde iba cada cosa en el último cuadro: al acabarse la ronda se rompen ahí. */
const sueltas = new Map(); const apunta = (v, t) => { if (!v?.cosas?.length) return; sueltas.clear(); for (const c of v.cosas) { const o = R.va(v, c, t); sueltas.set(c.id, { x: o.x, z: o.z }); } };

// ---------- Correr, apuntar y el botón ----------
let rumboD = -1, pegaYa = 0, mandado = 0, apunto = null, tirarYa = null, miraMandada = [0, 0, 0], falla = 0, tiros = 0, trae = BARRIL;
/** `apunto` = Barbanegra: { x, y: pantalla, id, desde, movio, raton } mientras está apuntando · `trae` = barril o casa. */
function manda(m) { mandado = performance.now(); if (ensayo) { R.move(ensayo, me(), m, Math.max(m.t ?? 0, Math.ceil(ensayo.ya))); return deLaSala(copia(R.view(ensayo))); } if (!m.a) { const { q, t, d, g, f, k } = m; mios.push({ i: me(), q, t, ...(f ? { f, k } : { d, ...(g ? { g } : {}) }) }); eco = null; } sala.jugada(m); }
/** En cada cuadro: manda lo que cambió. */
function juega(v, t) {
  const p = propio() >= 0 ? v?.players[me()] : null; if (!p || v.phase !== "play" || paused() || real() < v.wait || t >= v.until || ended) { pegaYa = 0; tirarYa = null; return; } const ms = performance.now();
  if (p.jefe) {
    const a = blancoMio(); if (tirarYa) { const f = tirarYa; if (R.dispone(v, t)) { tirarYa = null; miraMandada = [...f, trae]; if (++tiros > 3) $("armas").classList.add("sabe"); manda({ q: ++qn, t: Math.round(t), f: [f[0], f[1]], k: trae }); return; } if (ms - f.desde > (v.balas ? (trae ? 720 : 330) : 120)) { tirarYa = null; falla = ms; audio.efecto("click"); } }
    const w = a ?? miraMandada; if (ms - mandado > 90 && (Math.hypot(w[0] - miraMandada[0], w[1] - miraMandada[1]) > 0.15 || trae !== miraMandada[2])) { miraMandada = [w[0], w[1], trae]; manda({ q: ++qn, a: [w[0], w[1]], k: trae }); } return;
  }
  if (pegaYa) { if (R.puede(v, p, t)) { pegaYa = 0; return manda({ q: ++qn, t: Math.round(t), d: rumboD, g: 1 }); } if (ms - pegaYa > 260) pegaYa = 0; } if (rumboD !== p.d && ms - mandado > (rumboD < 0 ? 25 : 70)) manda({ q: ++qn, t: Math.round(t), d: rumboD });
}
const rayoC = new THREE.Raycaster(), PLANO = new THREE.Plane(Y.clone(), -0.5), punto = V(), TMP = V();
/** De la pantalla al camino. Se apunta a la altura del cuerpo: tocas a la persona y le apuntas a ella. */
function alSuelo(x, y) { rayoC.setFromCamera({ x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 }, camera); if (!rayoC.ray.intersectPlane(PLANO, punto)) return null; return [Math.round(clamp(punto.x, -mundo.A - 0.4, mundo.A + 0.4) * 100) / 100, Math.round(clamp(punto.z, -mundo.B - 0.4, mundo.B + 0.4) * 100) / 100]; }
/** Con el dedo, la mira se asoma arriba de él mientras arrastras (un toque rápido cae donde tocaste). */
const levanta = () => (!apunto || apunto.raton ? 0 : 52 * suave(((apunto.movio ? 1 : 0) * 120 + performance.now() - apunto.desde - 150) / 170));
const blancoMio = () => (apunto && soyB() ? alSuelo(apunto.x, apunto.y - levanta()) : null);
/** Mientras espera a los demás: si eres Barbanegra, suben contra ti; si corres, Barbanegra tira con calma. */
let bots = null;
function practica() {
  if (me() < 0 || MIRA) return; const t = now(), n = Math.max(2, guys.length); ensayo = R.create(n, (Math.random() * 2 ** 32) >>> 0, t, { level: 1, lugares: Array.from({ length: n }, (_, i) => room.seats[i]?.color ?? 50 + i) }); R.advance(ensayo, t); ensayo.hasta = 0;
  bots = ensayo.players.map((p, i) => (i === me() ? null : p.jefe ? crearBarbanegra(i, 0.1) : crearCorredor(i, 0.4))); olvida(); deLaSala(copia(R.view(ensayo)));
}
function practican(t) { if (!ensayo || !base || base.phase !== "play") return; let hubo = false; for (const p of ensayo.players) if (p.paso && t - p.paso > 1700) { Object.assign(p, { paso: 0, lug: 0, x: 0, z: ensayo.b - 0.75, t: ensayo.ya, d: -1, f: 24, inm: t + R.PARPADEA }); hubo = true; } const v = cuenta(t); bots.forEach((b, i) => { const d = b?.(v, t); if (d) hubo = R.move(ensayo, i, { ...d, q: ensayo.players[i].q + 1, t }, t) || hubo; }); let w; while (ensayo && (w = R.wakeAt(ensayo)) !== null && w <= t) { R.advance(ensayo, t); hubo = true; if (ensayo.phase !== "play") return practica(); } if (hubo) deLaSala(copia(R.view(ensayo))); }
let tactil = matchMedia("(pointer: coarse)").matches; const teclas = new Set(), deDedo = new Set();
const palo = crearPalanca({ nodo: $("palanca"), R: 58, casa: () => { const k = innerHeight < 480 ? 86 : 92; return [k, innerHeight - k - (innerHeight < 480 ? 4 : 22)]; }, sirve: () => me() >= 0 && !ended && !soyB(), cambia: () => { rumbea(); if (!palo.puesta) controles(); }, suelto: () => sinDedos() });
function controles() {
  const juegan = me() >= 0 && propio() >= 0 && !ended && u === null, corro = juegan && !soyB(); $("pad").hidden = !corro; $("palanca").hidden = !corro || (!tactil && !palo.puesta); $("teclas").hidden = !corro || tactil; $("armas").hidden = !juegan || !soyB(); // Barbanegra: cómo se juega va junto a sus dos botones, nunca en dos letreros
  $("armas").querySelector("small").textContent = tactil ? T("Arrastra para apuntar y suelta", "Drag to aim and release") : T("Clic para soltar · clic derecho cambia", "Click to throw · right-click to switch"); if (!tactil) $("teclas").innerHTML = T("<kbd>WASD</kbd> o <kbd>flechas</kbd> correr · <kbd>Espacio</kbd> brincar", "<kbd>WASD</kbd> or <kbd>arrows</kbd> run · <kbd>Space</kbd> jump"); if (corro && !palo.puesta) palo.reposo();
}
/** Hacia dónde apunta el dedo o las teclas. */
function rumbea() {
  if (palo.puesta) { rumboD = Math.hypot(palo.dx, palo.dy) < 9 ? -1 : R.rumbo(palo.dx, palo.dy); return; }
  const h = (a, b) => (teclas.has(a) || teclas.has(b) ? 1 : 0), x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"), y = h("KeyS", "ArrowDown") - h("KeyW", "ArrowUp"); rumboD = x || y ? R.rumbo(x, y) : -1;
}
const golpea = (on) => { $("pega").classList.toggle("on", on); if (on) pegaYa = performance.now(); };
/** Ya no hay dedos en la pantalla: el botón no puede seguir apretado. */
function sinDedos() { if (deDedo.size) golpea(false); deDedo.clear(); if (apunto && !apunto.raton) apunto = null; }
const suelta = () => { const f = blancoMio(); if (f) { tirarYa = f; f.desde = performance.now(); } };
const escoge = (k) => { if (!soyB() || ended) return; if (trae !== k) audio.efecto("tic", 1); trae = k; };
addEventListener("pointerdown", (e) => {
  if (e.target.closest?.("#mute,a,#panel,#load,#sonidos")) return; if (e.pointerType === "mouse" && e.button) { if (e.button === 2 && soyB()) escoge(trae ? BARRIL : CASA); return; } audio.abrir(); e.preventDefault(); if (e.pointerType === "touch" && !tactil) { tactil = true; controles(); } window.focus();
  if (soyB()) { const b = e.target.closest?.("#armas button"); if (b) return escoge(Number(b.dataset.k)); if (ended) return; const raton = e.pointerType === "mouse"; if (apunto && !raton && !apunto.raton) return; apunto = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, id: e.pointerId, desde: performance.now(), movio: false, raton }; if (raton) suelta(); return; }
  if (e.isPrimary) { sinDedos(); palo.suelta(); } if (!e.target.closest?.("#pega")) return palo.abajo(e); if (me() < 0 || ended) return; deDedo.add(e.pointerId); golpea(true);
}, { passive: false });
addEventListener("pointermove", (e) => { if (!soyB()) return; if (e.pointerType === "mouse") { apunto = { ...(apunto ?? { desde: 0, movio: true }), x: e.clientX, y: e.clientY, id: e.pointerId, raton: true }; return; } if (apunto?.id !== e.pointerId) return; apunto.x = e.clientX; apunto.y = e.clientY; if (Math.hypot(e.clientX - apunto.x0, e.clientY - apunto.y0) > 12) apunto.movio = true; }, { passive: true });
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (e) => { if (deDedo.delete(e.pointerId)) golpea(false); if (apunto && !apunto.raton && apunto.id === e.pointerId) { if (type === "pointerup") suelta(); apunto = null; } });
const GOLPE = new Set(["Space", "KeyJ", "Enter", "KeyE"]);
addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey) return; if (soyB() && /^(Digit|Numpad)[12]$/.test(e.code)) return escoge(Number(e.code.at(-1)) - 1); const a = GOLPE.has(e.code), m = /^(Key[WASD]|Arrow)/.test(e.code); if (!a && !m) return; if (e.target.closest?.("#sonidos,#panel") && (e.code === "Space" || e.code === "Enter")) return; e.preventDefault(); if (e.repeat || me() < 0) return; audio.abrir(); if (soyB()) { if (a) suelta(); return; } if (a) golpea(true); else { teclas.add(e.code); rumbea(); } });
addEventListener("keyup", (e) => { if (GOLPE.has(e.code)) golpea(false); if (teclas.delete(e.code)) rumbea(); });
addEventListener("blur", () => { teclas.clear(); rumbea(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { teclas.clear(); sinDedos(); palo.suelta(); pegaYa = 0; apunto = null; rumbea(); } }); // perder el foco solo suelta las teclas: los dedos siguen ahí

// ---------- La entrada ----------
/** Tomas (ms desde que empieza): Banaro con el nombre · Barbanegra se traga el pueblo · una jugada de muestra y 3, 2, 1. */
const E = { barba: R.TOMAS.lugar, muestra: R.TOMAS.lugar + R.TOMAS.barba }, MFIN = 5900, entra = crearEntrada(); let u = null;
/** La muestra son las reglas de verdad con un guion: A brinca un barril y luego se lo lleva una casa; B se mete a un hoyo, y mientras traga, llega. */
const muestra = { s: null, m: 0 };
function guion(m) {
  const M = muestra, n = guys.length, J = jefe(), D = -mundo.B, [A, B] = guys.map((_, i) => i).filter((i) => i !== J);
  if (!M.s || m < M.m) {
    M.m = 0; M.q = Array(n).fill(0); M.hizo = new Set(); const s = (M.s = R.view(R.create(n, 7, 0, { level: 2, lugares: guys.map((_, i) => (i === J ? 0 : i + 1)) }))); Object.assign(s, { phase: "play", at: -3000, sale: -3000, until: 1e9, hasta: 0, ya: 0, wait: 0, balas: 7, hechos: [], cosas: [], cola: [] });
    s.hoyos = [[901, 2.2, 6.4], [902, -3.4, 12.5], [903, -0.6, 2.6], [904, 3.6, 15]].map(([id, x, z]) => ({ id, x, z: z + D }));
    s.players.forEach((p, i) => { if (!p.jefe) Object.assign(p, { x: i === A ? -1.4 : i === B ? 2.2 : (i % 2 ? -1 : 1) * (1 + (i % 4)) * 0.8, z: i === A ? 10.2 + D : i === B ? 9.2 + D : mundo.B - 1.2, t: 0, d: -1, f: 24, quieto: 0, inm: 0, k: null, v: null }); });
  }
  const s = M.s, haz = (i, d) => R.forma(s, { i, q: ++M.q[i], t: M.m + 1, ...d }), una = (k, at, f) => { if (M.m >= at && !M.hizo.has(k)) { M.hizo.add(k); f(); } };
  while (M.m < m) {
    una("f1", 250, () => haz(J, { f: [-1.4, 9.4 + D], k: 0 })); una("b1", 500, () => haz(B, { d: 24 })); una("b2", 1330, () => haz(B, { d: -1 }));
    const c = s.cosas.find((q) => q.k === 0); if (c && M.m >= c.at && R.va(s, c, M.m).z > s.players[A].z - 2.5) una("a1", 0, () => haz(A, { d: -1, g: 1 }));
    una("f2", 1500, () => haz(J, { f: [2.0, 6.4 + D], k: 1 })); una("f3", 2300, () => haz(J, { f: [-1.4, 9.8 + D], k: 1 })); una("b3", 3900, () => haz(B, { d: 24 })); M.m += R.PASO; R.cuenta(s, M.m);
  }
  return s;
}
function entrada(v, t) {
  const antes = u; u = entra.va(v, t, R.INTRO); if ((antes === null) !== (u === null)) controles(); if (u === null) return; const J = jefe();
  entra.pinta(u, { cine: E.muestra, titulo: { de: 250, a: E.barba - 80, chico: T("Isla Banaro", "Banaro Island"), grande: T("Barbanegra en Banaro", "Blackbeard at Banaro") }, fichas: [{ de: E.barba + 1500, a: E.muestra - 80, chico: T(`Lo juega ${arroba(J)}`, `Played by ${arroba(J)}`), grande: T("Barbanegra", "Blackbeard") }] });
  if (entra.pasa("lugar", u, 100)) audio.efecto("viento"); if (entra.pasa("traga", u, E.barba + 100)) { audio.efecto("traga", 1); shake = 0.8; } if (entra.pasa("risa", u, E.barba + 2000)) { audio.efecto("risa"); shake = 0.7; } if (entra.pasa("listo", u, E.barba + 3500)) audio.efecto("listo");
  if (entra.pasa("muestra", u, E.muestra)) { entra.destello("#ffe2a0", 0.8); dichos.clear(); habla = null; for (const g of guys) { g.lejos = true; g.visto = {}; } muestra.s = null; view = null; mundo.limpia(); }
  if (entra.pasa("fuera", u, E.muestra + MFIN)) { entra.destello("#ffffff", 0.6); habla = null; for (const g of guys) { g.lejos = true; g.visto = {}; } mundo.limpia(); view = null; }
  for (let k = 0; k < 3; k++) if (entra.pasa(`c${k}`, u, R.INTRO - 1900 + k * 630)) { big(String(3 - k), 0.6); audio.efecto("cuenta"); }
}

// ---------- La gente en cada cuadro ----------
const ESTRELLAS = [];
function estrella(k, pos, a, up = 1.72) { let s = ESTRELLAS[k]; if (!s) { s = ESTRELLAS[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.DIBUJOS.estrellita, transparent: true, depthWrite: false })); s.scale.setScalar(0.26); s.renderOrder = 10; mundo.cuesta.add(s); } s.visible = true; s.position.set(pos.x + Math.cos(a) * 0.55, pos.y + up + Math.sin(a * 2) * 0.04, pos.z + Math.sin(a) * 0.36); }
const QX = new THREE.Quaternion(), QZ = new THREE.Quaternion(), CEN = V();
/** Lo pone girado alrededor de su panza (no de sus pies): `a` = cuánto rodó cuesta abajo, `acostado` = de lado, adentro del barril. */
function rueda(g, x, y, z, a, acostado = 0) { g.root.quaternion.copy(QX.setFromAxisAngle(X, a)).multiply(QZ.setFromAxisAngle(Z, acostado)); g.root.position.set(x, y, z).sub(CEN.set(0, 0.78 * SIZE, 0).applyQuaternion(g.root.quaternion)); }
const suelo = (g, pos) => { const y = pos.y; g.sombra.visible = g.root.visible && y > -0.3 && y < 7 && Math.abs(pos.x) < mundo.A + 6; g.sombra.position.set(pos.x, 0.03, pos.z); g.sombra.scale.setScalar(0.5 * (1 - clamp(y / 8) * 0.6)); };
function gente(v, t, ms, dt, esMuestra) {
  let mareos = 0; const yo = esMuestra ? -1 : propio(), jugando = v.phase === "play", J = jefe(), ya = (i, a, q) => esMuestra || ensayo || i === yo || t - a >= SEGURO || Boolean(base?.players[i]?.[q]), junta = enFoto(v); llano(junta);
  guys.forEach((g, i) => {
    if (i === J) return; const p = v.players[i], pos = g.root.position, own = i === yo; if (!p || (u !== null && u >= E.barba && u < E.muestra)) { g.root.visible = false; g.lejos = true; return vacia(g); }
    g.barril.visible = false; g.root.visible = true; g.disco.visible = true; const d = g.disco, alFin = (x = pos.x, z = pos.z) => { d.position.set(x, 0.045, z); if (own) d.rotation.y = -g.giro + PI; suelo(g, pos); };
    if (p.v && jugando && (t < p.v.u || p.muere) && ya(i, p.v.a, "v")) { // se lo tragó la oscuridad… y lo escupe
      if (g.visto.va !== p.v.a) { g.visto.va = p.v.a; g.visto.desde = t - p.v.a > 700 ? p.v.a : t; g.visto.fuera = false; } const e = t - g.visto.desde, baja = p.v.u - t; g.disco.visible = false; g.lejos = true; g.vuelo = null; g.root.scale.setScalar(SIZE); g.anima("panic"); g.cara("ouch");
      if (e < 850) { const k = e / 850; pos.set(p.v.x0 + Math.sin(k * 9) * 0.25, 0.5 * Math.sin(k * PI) - 2.1 * k * k, p.v.z0); g.root.rotation.set(0, k * 11, 0.25); g.root.scale.setScalar(SIZE * (1 - k * 0.35)); } else if (p.muere || baja > 800) { g.root.visible = false; }
      else { const k = clamp(1 - baja / 800); if (!g.visto.fuera) { g.visto.fuera = true; mundo.hunde(V(p.x, 0, p.z + 2)); audio.efecto("escupe", own ? 0.9 : 0.25); } pos.set(p.x, Math.sin(k * PI) * 3 + (k - 1) * 0.6, p.z + (1 - k) * 2.2); g.root.rotation.set(-k * TAU, PI, 0); g.cara("stars"); }
      g.update(dt); return suelo(g, pos);
    }
    if (p.k && t < p.k.u && jugando && ya(i, p.k.a, "k")) { // ¡rodando!
      const dura = R.RUEDA[p.k.c], w = volar(g, p.k, t, dt, dura), k = w.e, x = pos.x, z = pos.z, e = clamp(k), m = p.k.m; g.giro = PI; g.root.scale.setScalar(SIZE); g.visto.rodo = p.k.a;
      if (k < 1) {
        const gira = e * (2 - e) * TAU * (p.k.c ? 4 : 3); g.anima("panic"); g.cara("ouch"); g.update(dt); if (ms > g.puff) { g.puff = ms + 55; mundo.humo(V(x, 0.12, z - 0.3), 1, { size: 0.7, up: 0.5, spread: 0.6, vida: 0.45 }); }
        if (m === "barril") { g.anima("wave"); g.barril.visible = true; g.barril.position.set(x, 0.02 + Math.abs(Math.sin(e * 14)) * 0.25 * (1 - e), z); g.barril.rotation.y = 0; g.barril.userData.rueda.rotation.x = gira; rueda(g, x, 0.7 + g.barril.position.y, z, gira, PI / 2); }
        else if (m === "trompo") { pos.set(x + Math.sin(e * 16) * 0.35, Math.abs(Math.sin(e * 12)) * 0.2, z); g.root.rotation.set(0.28, e * 46, 0.2); }
        else if (m === "papel") { const q = clamp((e - 0.72) / 0.28); pos.set(x + Math.sin(e * 17) * 0.3, 0.07 + q * 0.4 + Math.abs(Math.sin(e * 15)) * 0.18, z); g.root.rotation.set(-PI / 2 * (1 - q) + Math.sin(e * 24) * 0.16, 0, Math.sin(e * 11) * 0.5); g.root.scale.set(SIZE * 1.35, SIZE * 1.25, SIZE * mix(0.07, 0.6, q)); }
        else rueda(g, x, 0.62 + Math.abs(Math.sin(e * 9)) * 0.7 * (1 - e), z, gira);
        g.sombra.visible = true; g.sombra.position.set(x, 0.03, z); g.sombra.scale.setScalar(0.55); g.disco.position.set(x, 0.045, z); g.visto.cayo = false; g.visto.px = x; g.visto.pz = z; return;
      }
      if (!g.visto.cayo) { g.visto.cayo = true; mundo.humo(V(x, 0.1, z), 5, { size: 0.8, up: 0.7, spread: 1.6, vida: 0.45 }); if (m === "barril") mundo.rompe({ x, z }); audio.efecto("cae", own || yo < 0 ? 1 : 0.4); } g.root.rotation.set(0, g.giro + Math.sin(ms / 160) * 0.1, 0); pos.y = 0; g.anima("sit"); g.cara("stars"); if (mareos < 18) for (let q = 0; q < 3; q++) estrella(mareos++, pos, ms / 260 + (q * TAU) / 3); g.update(dt); return alFin();
    }
    if (g.vuelo) { g.vuelo = null; g.root.rotation.set(0, g.giro, 0); if (g.visto.pz !== undefined) { pos.x = g.visto.px; pos.z = g.visto.pz; } }
    if (junta && !g.visto.foto) { g.visto.foto = true; g.lejos = true; } const at = junta ? lugarFoto(v, i) : p.v && t < p.v.u ? { x: p.v.x0, z: p.v.z0 } : p.k && t < p.k.u ? { x: p.k.x0, z: p.k.z0 } : R.donde(v, p, t), paso = jugando && Boolean(p.paso || p.ve), h = hacia(p.f), y = jugando ? R.altura(p, t) : 0, brinca = y > 0, camina = jugando && p.d >= 0 && !paused() && !R.atado(p, t), hoyo = jugando && !paso && !brinca && R.hoyo(v, at.x, at.z);
    if (g.lejos || Math.hypot(at.x - pos.x, at.z - pos.z) > 7) { pos.set(at.x, 0, at.z); g.lejos = false; g.giro = Math.atan2(h.x, h.z); } acercar(pos, at, dt, own ? 30 : 15, R.VEL);
    let anim = "idle", cara = "open", giro = Math.atan2(h.x, h.z), inclina = camina ? 0.12 : 0; const teme = jugando && !paso && peligra(v, p, at, t) > 0;
    if (junta) { anim = i === v.gana ? "dance" : "cheer"; cara = "happy"; giro = i === v.gana ? 0 : Math.sin(ms / 900 + i) * 0.3; }
    else if (paso) { const dx = at.x - pos.x, dz = at.z - pos.z, va = Math.hypot(dx, dz) > 0.12; anim = va ? "run" : ["dance", "cheer", "wave"][i % 3]; cara = "happy"; giro = va ? Math.atan2(dx, dz) : 0; } // ya llegó: festeja junto a Barbanegra
    else if (camina) { anim = "run"; if (ms > g.puff && !brinca) { g.puff = ms + 170; mundo.humo(V(pos.x - h.x * 0.28, 0.06, pos.z - h.z * 0.28), 1, { size: 0.32, up: 0.4, spread: 0.3, vida: 0.32, cerca: 0.06, alpha: 0.85 }); } } else if (u !== null && u < E.muestra) { anim = i % 3 ? "cheer" : "wave"; giro = PI; } else if (jugando && v.corte) { anim = "sit"; cara = "cry"; } else if (jugando && t < p.quieto) anim = "stand";
    if (teme) cara = "ouch"; if (brinca) { anim = "cheer"; cara = "happy"; inclina = 0.1; } if (hoyo) { inclina = 0; if (!camina) anim = "sit"; }
    g.hondo = mix(g.hondo ?? 0, hoyo ? -0.55 : 0, Math.min(1, dt * 18)); g.giro = corre(g.giro, giro, Math.min(1, dt * 16)); g.incl = mix(g.incl ?? 0, inclina, Math.min(1, dt * 26)); g.root.rotation.set(g.incl, g.giro, 0, "YXZ"); g.root.scale.setScalar(SIZE); if (t < p.inm && jugando && !paso && !v.corte) g.root.visible = Math.sin(ms / 38) > -0.45; g.anima(anim); g.cara(cara); g.update(camina ? dt * 1.2 : dt); pos.y = y + g.hondo; alFin(); if (hoyo) g.sombra.visible = false;
    if (y === 0 && g.visto.aire) mundo.humo(V(pos.x, 0.08, pos.z), 2, { size: 0.5, spread: 1, vida: 0.35 }); g.visto.aire = brinca;
  });
  for (let k = mareos; k < ESTRELLAS.length; k++) ESTRELLAS[k].visible = false;
}
/** ¿Le va a caer algo? 0 = no · 1 = viene un barril (brinca) · 2 = viene una casa (quítate). Y en cuánto (segundos), en `peligra.en`. */
function peligra(v, p, at, t) {
  let que = 0, en = 9; if (t < p.inm) return 0; for (const c of v.cosas) { const o = R.va(v, c, Math.max(t, c.at)), falta = Math.max(0, c.at - t) / 1000 + (at.z - o.z) / (c.dz * c.v + (p.d >= 0 ? -hacia(p.d).z * R.VEL : 0) || 1); if (falta < -0.05 || falta > 1.5 || falta > en) continue; const q = R.va(v, c, t + falta * 1000), x = at.x + (p.d >= 0 ? hacia(p.d).x * R.VEL * falta : 0); if (Math.abs(q.x - x) > R.ANCHO[c.k] + 0.35 || (c.k && R.hoyo(v, at.x, at.z))) continue; que = c.k + 1; en = falta; } peligra.en = en; return que;
}

// ---------- Barbanegra ----------
/** ¿Esta pantalla ve desde los ojos de Barbanegra? (no en la entrada, ni al final) */
const enMano = () => !MIRA && me() >= 0 && esB(me()) && !ended && !plana && (u === null || u >= E.muestra + MFIN);
const APUNTA = V(); let trono = null;
function barbanegra(v, t, ms, dt, esMuestra) {
  const g = guys[jefe()]; if (!g) return; const pos = g.root.position, mio = enMano(), jug = v && (v.phase === "play" || esMuestra), rec = jug && v.rec && t < v.rec ? clamp(1 - (v.rec - t) / R.traga(v)) : -1; let anim = "idle", cara = "open", giro = 0, brazos = 0, traga = rec >= 0 ? 1 : 0, ver = true, y = ROCA;
  if (plana) { g.root.visible = true; const l = v.players.length; pos.set(0, l > 2 ? 1.25 : 0.4, mundo.B + 6.6); if (l < 3) pos.x = -2.1; g.root.rotation.set(0, 0, 0); g.root.scale.setScalar(1.35); g.anima("sit"); g.cara("cry"); g.update(dt); g.sombra.visible = false; trono.visible = true; trono.position.set(pos.x, 0, pos.z); trono.scale.set(2.2, pos.y, 2.2); g.disco.visible = false; mundo.ponBoca(0, dt); mundo.ponPedazos(-1); mundo.ponListo(0, { dx: 0, dz: 1 }, false, t); mundo.telon.visible = true; return; }
  if (u !== null && u < E.muestra) { const m = u - E.barba; ver = m > -900; if (m > 0) { traga = m < 1900 ? 1 : 0; anim = m < 1900 ? "cheer" : m < 3300 ? "cheer" : "idle"; cara = m > 1900 ? "happy" : "open"; brazos = m < 1900 ? 0 : m > 3400 ? 1 : 0; y = ROCA - 3.4 * (1 - suave((m + 500) / 900)); if (m > 1900) globo("k", m < 3400 ? T("¡Zehahahaha!", "Zehahahaha!") : T("¡Se los regreso!", "You can have it back!"), cabeza().setY(y + 1.9 * GRANDE).setX(GRANDE * 1.25), "grande"); } else y = ROCA - 3.4; }
  else if (jug) { const w = v.mira; APUNTA.x += (w.x - APUNTA.x) * Math.min(1, dt * 12); APUNTA.z += (w.z - APUNTA.z) * Math.min(1, dt * 12); const q = R.tiro(v, APUNTA.x, APUNTA.z); giro = Math.atan2(q.dx, q.dz); brazos = traga ? 0 : 1; anim = traga ? "cheer" : "stand"; cara = traga ? "ouch" : tiron > 0.3 ? "happy" : "open"; if (v.corte) { traga = 0; brazos = 0; giro = 0; anim = v.players.some((p) => p.paso) ? "idle" : "dance"; cara = anim === "dance" ? "happy" : "open"; } }
  tiron = Math.max(0, tiron - dt * 3.6); g.root.visible = ver && !mio; pos.set(0, y + (traga ? Math.sin(ms / 45) * 0.05 : 0), mundo.ZK); g.giro = corre(g.giro, giro, Math.min(1, dt * 12)); g.root.rotation.set(traga ? -0.12 : tiron * 0.22, g.giro, 0, "YXZ"); g.root.scale.setScalar(GRANDE); g.anima(anim); g.cara(cara); g.update(dt); if (brazos) for (const s of ["R", "L"]) { turn(g, `upper${s}`, X, -1.25 * brazos - tiron * 0.5); }
  g.disco.visible = false; g.sombra.visible = false; mundo.telon.visible = !mio && ver; mundo.roquedal.visible = !mio; mundo.telon.material.uniforms.k.value += ((mio ? 0 : u !== null && u < E.barba - 900 ? 0.4 : 1) - mundo.telon.material.uniforms.k.value) * Math.min(1, dt * 4);
  mundo.ponBoca(traga, dt); mundo.ponPedazos(traga && (rec >= 0 || u !== null) ? 0 : -1, dt, t); if (habla && ms < habla.hasta && !mio && u === null) globo("k", habla.text, cabeza().setY(y + 2.2 * GRANDE));
}
/** Las flechas de por dónde se iría, lo que trae listo y todo lo que va bajando. */
function cuestaAbajo(v, t, dt, esMuestra) {
  const jug = v && (v.phase === "play" || esMuestra) && !plana; mundo.ponCosas(jug ? v : null, t, dt, (c, o) => { mundo.humo(V(o.x, 0.5, o.z), 3, { size: 0.8, spread: 1.4 }); audio.efecto("rebota", 0.35); });
  if (jug && !v.corte && t >= v.sale - 400) { const mio = enMano(), a = mio ? blancoMio() : null, k = mio && !esMuestra ? trae : v.mira.k, w = a ? { x: a[0], z: a[1] } : v.mira, cual = R.cual(v, k), dir = R.tiro(v, w.x, w.z), vacio = v.rec && t < v.rec; if (!vacio && ((mio && (a || !tactil)) || (OBS && !esMuestra))) mundo.ponMira(R.camino(v, w.x, w.z, cual, cual ? 1.8 : 1.35), cual, R.dispone(v, t), dir.dz); mundo.ponListo(cual, dir, !vacio && v.balas > 0 && t >= (v.players[v.jefe]?.lis ?? 0) - 120, t); } else mundo.ponListo(0, { dx: 0, dz: 1 }, false, t);
  mundo.pintaFlechas();
}

// ---------- Cámara ----------
let view = null, last = performance.now(); const POS = V(), LOOK = V(), ancha = () => suave((innerWidth / innerHeight - 0.62) / 0.95), INV = new THREE.Matrix4();
/** Todas las tomas dicen: desde dónde, hacia dónde y QUÉ PUNTOS tienen que caber en lo libre de la pantalla. Así sirve igual parado, acostado o en OBS. Se piensan en plano: `alza` las sube con la cuesta. */
const caja3 = (x, y0, y1, z, w) => [[x - w, y0, z], [x + w, y0, z], [x - w, y1, z], [x + w, y1, z]], sube = ([x, y, z]) => [x, y + deAlto(z), z], alza = (s) => ({ ...s, p: sube(s.p), l: sube(s.l), pts: s.pts.map(sube) });
const ALTOK = ROCA + 2.35 * GRANDE;
function deTodos(v, t) { // OBS y quien solo mira: de quien va más atrás hasta Barbanegra
  const A = mundo.A, B = mundo.B, k = ancha(); if (!v) return { p: [0, 13, B + 11], l: [0, 1, -4], pts: [[-A * 0.95, 0, B - 0.4], [A * 0.95, 0, B - 0.4], [0, ALTOK, mundo.ZK]], e: 4 }; let z1 = -4; guys.forEach((g, i) => { const p = v?.players[i]; if (!p || R.ausente(p, t)) return; z1 = Math.max(z1, g.root.position.z); }); z1 = Math.min(B, z1 + 1.4);
  return { p: [0, mix(17, 13, k), z1 + mix(9, 8, k)], l: [0, 0, mix(-5, -4, k) + z1 * 0.2], pts: [[-A - 0.2, 0, z1], [A + 0.2, 0, z1], [-A * 0.9, 0, -B], [A * 0.9, 0, -B], ...caja3(0, 0, ALTOK, mundo.ZK, 2.6)], e: 2.4 };
}
function toma(v, t) {
  const k = ancha(), B = mundo.B, A = mundo.A;
  if (ended) { const n = room.seats.length, w = n > 7 ? 4.5 : n > 5 ? 3.8 : n > 3 ? 3.4 : 3, z = B + 9; return { p: [0, 3.4, z + 14], l: [0, 1.8, z], pts: caja3(0, -0.1, n > 3 ? 4.7 : 3.6, z, w), e: 9 }; }
  if (plana) { const [m, d] = ladoFoto(corredores() - 1), w = Math.max(2, m * d + 0.55); return { p: [0, 2.6, B + 22], l: [0, 1, B + 9.5], pts: [...caja3(0, -0.15, 2.5, B + 10.6, 1.6), ...caja3(0, 0, 3, B + 8.8, w), [corredores() > 1 ? 0 : -2.1, corredores() > 1 ? 4.9 : 4.3, B + 6.6], [corredores() > 1 ? 0 : -4.1, 1, B + 6.6]], e: 9, corte: t - v.at < 120 }; }
  const yo = me(); if (yo < 0 || (OBS || MIRA)) return deTodos(v, t);
  if (esB(yo)) return { p: [0, mix(26, 17, k), mundo.ZB - mix(9, 21, k)], l: [0, 0, mix(-6, -2, k)], pts: [[-A - 0.2, 0, -B - 0.4], [A + 0.2, 0, -B - 0.4], [-A * 0.8, 0, B], [A * 0.8, 1.4, B], [0, 0, mundo.ZB - mix(1.2, 0.6, k)]], e: 5 };
  const p = v?.players[yo], g = guys[yo].root.position; if (p && v.phase === "play" && (p.ve || (p.paso && t - p.paso > 1600))) return deTodos(v, t); // ya terminó su ronda: ve a los demás
  let x = g.x, z = g.z; if (p?.v && t < p.v.u) { const e = t - p.v.a; x = e < 950 ? p.v.x0 : p.x; z = e < 950 ? p.v.z0 : p.z; } if (p?.k && t < p.k.u) { x = g.visto?.px ?? x; }
  const w = mix(2.9, 5.4, k), cx = clamp(x * 0.92, -A + w * 0.66, A - w * 0.66), cz = Math.min(z, B - 0.5); return { p: [cx * 0.86, mix(11.4, 9.4, k), cz + mix(7.6, 7.4, k)], l: [cx * 0.8, 0.4, cz - mix(5, 5.6, k)], pts: [[cx - w, 0, cz + 1.3], [cx + w, 0, cz + 1.3], [cx, 0, cz + 1.5], [cx * 0.25, ALTOK + 0.2, mundo.ZK]], e: 6 };
}
/** Las tomas de la entrada (null = la de la partida). */
function plano() {
  if (u === null || u >= E.muestra + MFIN) return null; const libre = entra.libre, k = ancha(), B = mundo.B, A = mundo.A;
  if (u < E.barba) { const q = calm ? 0.7 : paso(u, 0, E.barba); return { p: [mix(11, 3, q), mix(9, 10, q), B + mix(17, 12, q)], l: [mix(-2, 0, q), 3, -4], pts: [[-A, 0, B + 1], [A, 0, B + 1], [0, 5.4, B + 1.5], [0, mix(6, ALTOK, q), mundo.ZK]], libre }; }
  if (u < E.muestra) { const m = u - E.barba, q = calm ? 0.6 : paso(m, 300, 3900); return { p: [mix(-6, 1.8, q), mix(8, 5, q), mundo.ZK + mix(20, 14, q)], l: [0, ROCA + 1.6, mundo.ZK], pts: [...caja3(0, mix(-0.5, 0.6, q), ALTOK + mix(1.8, 0.6, q), mundo.ZK, mix(5, 3, q))], libre }; }
  const m = u - E.muestra, q = calm ? 1 : suave((m - 1200) / 2200), D = -B; return { p: [mix(3.4, 1.4, q), 10.4, mix(19.5, 18.5, q) + D], l: [0.2, 0.6, 6 + D], pts: [[-3.4, 0, 14.6 + D], [3.6, 0, 14.6 + D], ...caja3(0, 0, ALTOK - 0.6, mundo.ZK, 2.2)] };
}
function frameCamera(dt, v, t, vm, tm) {
  const W = innerWidth, H = innerHeight, wide = W >= H, shown = (id) => !$(id).hidden && $(id).getBoundingClientRect(), pnl = shown("panel"), marca = shown("marca"), esp = shown("espera"), jef = shown("jefe"), carga = shown("armas"), dicho = (v?.phase === "fin" || (u !== null && u >= E.muestra)) && shown("say"), top = Math.max(marca ? marca.bottom : 0, jef ? jef.bottom : 0, esp ? esp.bottom : 0);
  const free = { top: ended ? 24 : Math.max(dicho ? dicho.bottom + 4 : 0, wide ? (jef ? jef.bottom + 2 : esp ? 60 : 10) : top ? top + 6 : 90), bottom: pnl && !wide ? H - pnl.top + 34 : ended ? 60 : wide ? 12 : carga ? 14 : !$("pad").hidden ? 150 : 16, left: 6, right: wide && pnl ? W - pnl.left + 14 : 6 };
  const goal = toma(vm, tm), pl = plano(), s = alza(pl ?? goal), f = { ...free, ...(pl?.libre ?? {}) }, corte = !view || pl || goal.corte; stage.encuadre({ at: LOOK, width: 1, height: 1, dist: 10 }, f); camera.clearViewOffset(); if (!view) view = { p: V(...s.p), l: V(...s.l), k: 0, cx: 0, cy: 0 };
  const q = corte ? 1 : 1 - Math.exp(-(calm ? 20 : goal.e) * dt); view.p.lerp(TMP.set(...s.p), q); view.l.lerp(TMP.set(...s.l), q); camera.position.copy(view.p); camera.lookAt(view.l); camera.updateMatrixWorld(); INV.copy(camera.matrixWorld).invert(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const a of s.pts) { TMP.set(...a).applyMatrix4(INV); const d = Math.max(0.5, -TMP.z), x = TMP.x / d, y = TMP.y / d; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const fw = Math.max(80, W - f.left - f.right), fh = Math.max(80, H - f.top - f.bottom), k = Math.min(fw / Math.max(0.01, x1 - x0), fh / Math.max(0.01, y1 - y0)), n = corte || !view.k ? 1 : 1 - Math.exp(-(calm ? 20 : goal.e + 1) * dt); view.k = view.k ? mix(view.k, k, n) : k; view.cx = mix(view.cx, (x0 + x1) / 2, n); view.cy = mix(view.cy, (y0 + y1) / 2, n); view.fx = view.fx === undefined || corte ? f.left + fw / 2 : mix(view.fx, f.left + fw / 2, n); view.fy = view.fy === undefined || corte ? f.top + fh / 2 : mix(view.fy, f.top + fh / 2, n);
  shake = Math.max(0, shake - dt * 3); const z = calm ? 0 : Math.min(1.3, shake * shake) * H * 0.012, ms = performance.now(); camera.aspect = W / H; camera.fov = (2 * Math.atan(H / 2 / view.k) * 180) / PI; camera.setViewOffset(W, H, W / 2 + view.cx * view.k - view.fx + Math.sin(ms / 13) * z, H / 2 - view.cy * view.k - view.fy + Math.sin(ms / 17) * z, W, H); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}
/** Los nombres sobre cada quien: completos, sin encimarse ni meterse detrás de los letreros. */
const LETREROS = ["marca", "espera", "say", "jefe", "mute", "reloj"], letreros = () => LETREROS.map((id) => $(id)).filter((e) => e && !e.hidden).map((e) => e.getBoundingClientRect()).filter((b) => b.width), CAM = V();
function etiquetas(t) {
  const W = innerWidth, H = innerHeight, puestos = [], arriba = ended ? [] : letreros().filter((b) => b.top < H * 0.4), cine = u !== null && u < E.muestra, techo = (x, w) => arriba.reduce((y, b) => (b.left < x + w / 2 + 4 && b.right > x - w / 2 - 4 ? Math.max(y, b.bottom + 4) : y), 4), lista = [];
  tags.forEach((g, i) => {
    const w = guys[i], kiz = esB(i); g.hidden = cine || !w.root.visible; if (g.hidden) return; const o = w.root.position; if (ended && w.podio) { const [x, y] = project(CAM.set(o.x, o.y, o.z + 0.5)), q = enPodio(g, x, y); if (q) lista.push({ g, x: q[0], y: q[1] + (w.sube ? -26 : 0), w: g.offsetWidth, h: g.offsetHeight, podio: true, orden: 0 }); return; }
    const [x, y] = project(kiz && !plana ? CAM.set(o.x, o.y - 0.35, o.z + 1.4) : CAM.set(o.x, Math.max(0, o.y) + (kiz ? 3.35 : 1.72), o.z)), a = g.offsetWidth, h = g.offsetHeight; if (x < -a / 2 || x > W + a / 2 || y < -10 || y > H + 60 || (!kiz && o.y > 5) ) { g.hidden = true; return; } lista.push({ g, x: clamp(x, a / 2 + 4, W - a / 2 - 4), y: kiz ? y : y - h, w: a, h, orden: i === me() ? 0 : kiz ? 1 : 2 });
  });
  lista.sort((a, b) => a.orden - b.orden || b.y - a.y).forEach((q) => {
    const choca = () => puestos.find((o) => Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 4 && q.y < o.y + o.h + 3 && o.y < q.y + q.h + 3); if (!q.podio) { for (let n = 0; n < 9; n++) { const o = choca(); if (!o) break; q.y = o.y - q.h - 4; } const tope = techo(q.x, q.w); if (q.y < tope) { q.y = tope; for (let n = 0; n < 9; n++) { const o = choca(); if (!o) break; q.y = o.y + o.h + 4; } } }
    puestos.push(q); q.g.style.setProperty("--at", `translate(${q.x}px,${q.y}px) translateX(-50%)`);
  });
}

// ---------- Lo que se lee ----------
const pon = (e, text) => { if (e.textContent !== text) e.textContent = text; };
let peliK = ""; const peligro = (k) => { const s = k.toFixed(2); if (s === peliK) return; peliK = s; $("peligro").style.opacity = s; };
/** Arriba: Barbanegra con el pueblo que le queda, la ronda y su reloj; abajo, los puntos de cada quien y cómo va en esta ronda. Al terminar es EXACTAMENTE el resultado. */
let hudK = "";
function marcador(v, t, esMuestra) {
  const on = Boolean(v) && !esMuestra && !ended && (v.phase === "play" || v.phase === "fin") && !ensayo; $("jefe").hidden = !on && !esMuestra; $("marca").hidden = !on; if (!on && !esMuestra && !(ensayo && v)) return; const b = esMuestra ? v : (base ?? v), rec = v.rec && t < v.rec && !v.corte ? 1 - (v.rec - t) / R.traga(v) : -1, corran = v.phase === "play" && rec >= 0, quedan = v.phase === "play" && !b.corte && !b.duelo ? R.cupo(b) - R.llegaron(b) : 0, cual = R.cual(v, soyB() && !esMuestra ? trae : v.mira.k), key = `${b.ronda}|${b.rondas}|${b.duelo}|${v.balas}|${v.max}|${corran}|${quedan}|${cual}|${trae}`;
  if (key !== hudK) { hudK = key; pon($("ronda"), esMuestra ? "" : b.duelo ? T("Desempate", "Tiebreaker") : [b.rondas > 1 ? T(`Ronda ${b.ronda}/${b.rondas}`, `Round ${b.ronda}/${b.rondas}`) : "", quedan > 0 ? T(`${quedan} ${quedan === 1 ? "lugar" : "lugares"}`, `${quedan} ${quedan === 1 ? "spot" : "spots"}`) : ""].filter(Boolean).join(" · ")); for (const e of [$("luces"), $("cl")]) e.querySelector("b").textContent = v.balas; $("jefe").classList.toggle("corran", corran); $("armas").classList.toggle("vacia", corran); for (const e of $("armas").querySelectorAll("button")) { const k = Number(e.dataset.k); e.classList.toggle("on", k === trae); e.classList.toggle("no", v.balas < R.COSTO[k]); } $("cl").style.setProperty("--n", clamp(v.balas / v.max).toFixed(3)); }
  if (corran) for (const e of [$("jefe"), $("armas")]) e.style.setProperty("--k", clamp(rec).toFixed(3)); if (!on) return; const top = Math.max(...b.players.map((p) => (p.jefe ? 0 : p.score)));
  b.players.forEach((p, i) => {
    const f = fichas[i]; if (!f || p.jefe) return; const n = f.lastChild, k = `${p.paso ? p.lug : 0}|${p.ve}`; if (Number(n.textContent) !== p.score) { pon(n, String(p.score)); n.className = ""; void n.offsetWidth; n.className = p.score ? "sube" : ""; } f.classList.toggle("va", top > 0 && p.score === top);
    if (f.dataset.k !== k) { f.dataset.k = k; f.children[1].textContent = p.paso ? ORD(p.lug) : ""; f.classList.toggle("paso", Boolean(p.paso)); f.classList.toggle("ve", p.ve); }
  });
}
let sayY = ""; const sayDebajo = () => { const y = $("jefe").hidden ? "" : `${Math.round(techoAlto() + 8)}px`; if (y !== sayY) { sayY = y; y ? $("say").style.setProperty("--say", y) : $("say").style.removeProperty("--say"); } };
let relojes = 0;
function script(v, t, mv, m) {
  marcador(mv ?? v, mv ? m : t, Boolean(mv)); sayDebajo(); const r = $("reloj"), corriendo = v?.phase === "play" && !ended && u === null && !ensayo, own = v?.players[propio()], e = v ? t - v.at : 0, left = v ? Math.ceil((v.hasta - Math.max(t, v.sale)) / 1000) : 0, B = soyB(); r.hidden = !corriendo || Boolean(v.corte); if (corriendo) { pon(r, String(Math.max(0, left))); r.classList.toggle("ya", left <= 10); }
  if (ensayo && v?.phase === "play") audio.ponte("calma"); if (!v || ended || ensayo) return; if (paused()) return say(room.pausedAt ? T("Pausa", "Paused") : "", "");
  if (v.phase === "intro") { if (!mv) { if (u !== null && u >= E.muestra + MFIN) return say(v.rondas > 1 ? T(`${v.rondas} rondas`, `${v.rondas} rounds`) : T("Una sola ronda", "Just one round"), T("Si te da, ruedas y sigues", "If you get hit you roll back and keep going")); return say(""); } return m < 1500 ? say(T("El barril se brinca", "Jump the barrels"), "") : m < 3500 ? say(T("La casa no se brinca", "You can't jump a house"), T("Rodéala o métete a un hoyo", "Go around it or drop into a pit")) : m < 4700 ? say(T("¡Está tragando pueblo! ¡Sube!", "He's swallowing the town! Climb!"), "") : say(T("¡El primero gana 3 puntos!", "First one gets 3 points!"), [T("Solo cuenta quien llega primero", "Only the first one counts"), T("El segundo 2 y los demás nada", "Second gets 2, the rest nothing"), T("El segundo 2, el tercero 1", "Second gets 2, third gets 1")][R.cupo(v) - 1]); }
  if (v.phase === "play") {
    const falta = Math.ceil((v.wait - real()) / 1000); if (falta > 0) { if (falta !== countdown) { big(String(falta), 0.9); audio.efecto("cuenta"); } countdown = falta; return say(T("¡Seguimos!", "Back to it!"), ""); }
    if (v.ronda > 1 && al(`ro${v.ronda}`, t, v.sale - R.SALEN + 60, 900)) { entra.destello("#ffe2a0", 0.7); big(v.duelo ? T("¡Desempate!", "Tiebreaker!") : v.ronda === v.rondas ? T("¡Última ronda!", "Last round!") : T(`Ronda ${v.ronda}`, `Round ${v.ronda}`), 1.4, "oro"); audio.efecto("cuenta"); } if (al(`as${v.ronda}`, t, v.sale, 900)) { big(B ? T("¡Que no suban!", "Don't let them up!") : T("¡Suban!", "Climb!"), 1); audio.efecto("ya"); }
    audio.ponte(v.corte ? "calma" : v.rec && t < v.rec ? "corre" : left <= 20 ? "final" : "juego"); if (!v.corte && left <= 10 && left > 0 && left !== relojes) { relojes = left; audio.efecto("tic", left <= 5 ? 2 : 1); } if (!v.corte && left === 20 && al(`m${v.ronda}`, 0)) big(T("¡20 segundos!", "20 seconds!"), 1.1);
    if (!v.corte && al(`ag${v.ronda}`, t, R.subeDesde(v), 900)) { big(T("¡Sube la oscuridad!", "The darkness is rising!"), 1.4, "oscuro"); audio.efecto("hunde"); } const ya = Math.max(0, ...v.players.map((p) => p.paso)); if (!v.corte && ya && !v.duelo && R.cupo(v) - R.llegaron(v) === 1 && al(`uno${v.ronda}`, t, ya + 1250, 1200)) big(T("¡Queda 1 lugar!", "1 spot left!"), 1.1, "oro");
    if (v.corte && v.players.some((p) => !p.jefe && !p.ve && !p.paso && !p.muere)) { if (al(`ll${v.ronda}`, t, v.quieta + 350, 900)) audio.efecto("fin"); if (own && !own.paso && !own.ve && !own.jefe && al(`no${v.ronda}`, t, v.quieta + 1150, 900)) big(T("¡Ya no alcanzaste!", "Too late!"), 1.2, "mal"); }
    const sigue = v.ronda < v.rondas ? T(`Regresas en la ronda ${v.ronda + 1}`, `You're back in round ${v.ronda + 1}`) : ""; if (v.corte && t > v.corte - (R.sigue(v) ? R.DESCANSO : R.ULTIMA) + 700) { const l = v.players.map((_, i) => i).filter((i) => v.players[i].paso).sort((a, b) => v.players[a].lug - v.players[b].lug), otro = R.sigue(v) && v.ronda >= v.rondas; if (v.duelo && l.length) return say(T(`¡${arroba(l[0])} ganó el desempate!`, `${arroba(l[0])} wins the tiebreaker!`), ""); return say(l.length ? T(`Llegó primero ${arroba(l[0])}`, `${arroba(l[0])} was first`) : T("Nadie llegó arriba", "Nobody made it"), !otro ? l.slice(1).map((i, k) => `${ORD(k + 2)} ${arroba(i)}`).join(" · ") : !v.duelo ? T("¡Hay empate! Sigue el desempate", "It's a tie! Tiebreaker next") : T("Otro desempate, más fácil", "Another tiebreaker, an easier one")); }
    if (v.duelo && !v.corte && (own?.ve || t < v.sale + 2600)) { const l = v.players.flatMap((p, i) => (p.jefe || p.ve ? [] : [arroba(i)])); return say(T("El primero que llegue gana", "First one up wins"), l.length > 3 ? T(`${l.length} empatados`, `${l.length} tied`) : l.join(T(" contra ", " vs "))); }
    if (!v.duelo && !v.corte && v.ronda > 1 && v.ronda < 5 && t > v.sale - R.SALEN + 300 && t < v.sale + 1500) return say(T("Menos hoyos", "Fewer pits"), T("y todo baja más rápido", "and everything rolls faster"));
    if (own?.paso && t - own.paso > 1600) return say(T(`Llegaste ${ORD(own.lug)}`, `You came ${ORD(own.lug)}`), sigue); return say("");
  }
  if (v.phase === "fin") { if (al("fin", e, 0, 1200)) { entra.destello("#ffe2a0", 0.8); audio.efecto("gana"); for (let k = 0; k < 4; k++) setTimeout(() => brillos(V((k - 1.5) * 0.9, 2.2, mundo.B + 10.4), 20, CONFETI, { up: 5, spread: 3, size: 0.36, life: 1.3 }), 250 + k * 330); } const n = v.players[v.gana].score; return say(T(`¡Gana ${arroba(v.gana)}!`, `${arroba(v.gana)} wins!`), n ? T(`${n} ${n === 1 ? "punto" : "puntos"}`, `${n} ${n === 1 ? "point" : "points"}`) : T("Fue quien subió más", "Climbed the most")); }
}
/** El botón y el aviso de que te va a caer algo: con un barril, el botón brinca; con una casa, la orilla se prende. */
function guia(v, t, ms) {
  const p = v?.players[propio()], va = Boolean(p) && v.phase === "play" && !ended && !paused() && u === null; $("armas").classList.toggle("falla", ms - falla < 260); if (soyB() || !p) return peligro(0); const libre = va && !R.atado(p, t), o = libre ? R.donde(v, p, t) : null, k = libre && !v.corte ? peligra(v, p, o, t) : 0, en = peligra.en;
  if (k && !peligro.antes) navigator.vibrate?.(18); peligro.antes = k; peligro(k ? clamp(1.25 - en) * (0.75 + Math.sin(ms / 40) * 0.25) : 0); const b = $("pega"); b.classList.toggle("no", va && !libre); b.classList.toggle("ya", k === 1 && en < 0.42 && R.puede(v, p, t)); if (v?.phase === "play" && !ensayo && t - v.at > 9000) $("teclas").hidden = true;
}
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms; requestAnimationFrame(loop); if (!room || !crew || !mundo) return; if (ensayo) practican(now());
  const t = reloj(base, now()); let v = base ? cuenta(t) : null; if (playing() && !v) return; if (v) juega(v, t); if (v && !eco) v = cuenta(t);
  entrada(playing() ? v : null, t); const m = u === null ? -1 : u - E.muestra, mv = m >= 0 && m < MFIN ? guion(m) : null, [w, h] = mv ? [mv, m] : [v, t]; script(v, t, mv, m); const parado = paused() ? 0 : dt;
  if (w && !paused() && !ended) { novedades(w, h, mv ? "m" : ""); gente(w, h, ms, dt, Boolean(mv)); apunta(w, h); } else if (!w && !ended) guys.forEach((g, i) => { if (esB(i)) return; const n = room.seats.length; g.root.visible = i < n; if (i >= n) return vacia(g); const q = n < 3 ? 0 : (i - n / 2) / (n - 1); g.root.position.set(q * mundo.A * 1.7, 0, mundo.B - 1.6 - (i % 2) * 1.2); g.root.rotation.set(0, 0, 0); g.anima("idle"); g.update(dt); suelo(g, g.root.position); }); else if (ended || paused()) guys.forEach((g) => g.update(dt));
  mundo.arco.visible = u !== null && u < E.muestra; frameCamera(dt, v, t, w, h); if (!ended) { mundo.ponOscuro(w?.phase === "play" ? R.borde(w, h) : null, parado); barbanegra(w, h, ms, parado, Boolean(mv)); mundo.ponHoyos(w && !plana ? w.hoyos : []); cuestaAbajo(w, h, parado, Boolean(mv)); } etiquetas(h); pintaGlobos();
  guia(v, t, ms); mundo.mueve(parado); stage.pintar(dt); vivo = true;
}
// ---------- Arranque ----------
function stop(text) { ended = true; $("load").classList.remove("bye"); $("bar").hidden = true; $("lt").textContent = text; $("back").hidden = Boolean(OBS); }
if (!OBS) botonera({ T, abrir: audio.abrir, efectos: (on) => audio.callar(!on) }); else if (HASH.has("s")) audio.abrir(); else audio.callar(true);
const progress = (p) => ($("bar").firstChild.style.width = `${p}%`);
/** Todo lo que puede salir se dibuja una vez mientras carga: así nada se traba a media partida. */
async function calienta() { mundo.llena(); estrella(0, V(0, 1, 0), 0); for (const g of guys) g.root.visible = true; await stage.calienta(crew, guys, mundo.DIBUJOS); mundo.limpia(); ESTRELLAS[0].visible = false; for (const g of guys) vacia(g); view = null; }
/** En este aparato, sin internet: las mismas reglas y los demás juegan solos. `ohara.ritmo = 0.2` = cámara lenta para revisar. El reloj arranca cuando ya cargó. */
let ritmo = 0, horaBase = Date.now(), horaVista = Date.now(); const hora = () => { const t = Date.now(); horaBase += (t - horaVista) * ritmo; horaVista = t; return horaBase; };
function demo() {
  const own = HASH.has("ver") || HASH.has("bucle") ? -1 : Number(HASH.get("yo") ?? 1) - 1, level = Number(HASH.get("d")) || 2, lag = Number(HASH.get("lag")) || 0, luego = (f) => (lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.2) : f()), names = (HASH.get("a") ?? "@ohara,@luna,@roy,@ana,@beto,@max").split(",").slice(0, R.MAX), m = { t: "s", me: own, level, status: "waiting", error: null, places: null, pausedAt: null, stakes: { berries: [50, 25, 15, 10, 5, 5, 5, 5, 5], prizes: [] }, seats: names.map((name, i) => ({ name, avatar: null, color: i, here: true })), view: null };
  if (HASH.has("espera")) { if (names.length > 1) m.seats.at(-1).here = false; sala = { jugada() {}, ahora: () => Date.now(), salir() {} }; return estado(m); }
  const s = R.create(names.length, Number(HASH.get("seed")) || (Math.random() * 2 ** 32) >>> 0, Math.round(hora()) + 300 - (HASH.has("ya") ? R.INTRO : 0), { level, ...Object.fromEntries(["rondas", "balas", "dura"].map((k) => [k, Number(HASH.get(k))])), lugares: m.seats.map((q) => q.color) }), send = () => { m.status = s.over ? "done" : "playing"; const x = { ...m, view: copia(R.view(s)), places: R.places(s) }; luego(() => estado(x)); }, entraJ = (i, d) => { if (m.pausedAt || !R.move(s, i, d, Math.round(hora()))) return; const bit = R.ligero(s, i, d); if (bit) { const c = copia(bit); luego(() => pedacito(c)); } else send(); }; globalThis.__s = s;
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
if (DEMO || location.hostname === "localhost") globalThis.ohara = { get room() { return room; }, get eco() { return eco; }, get base() { return base; }, get guys() { return guys; }, stage, project, R, get mundo() { return mundo; }, get view() { return view; }, set trae(k) { trae = k; }, set ritmo(k) { hora(); ritmo = k; } };
