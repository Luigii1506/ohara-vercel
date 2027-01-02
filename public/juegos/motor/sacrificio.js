// El sacrificio en pantalla (dueño 2026-12-26), igual para todos los juegos de mesa: el botón (se MANTIENE, para que nadie se sacrifique sin
// querer; en la cuerda, un toque) y la animación: se enciende, el destino escoge a un rival al azar, brinca a abrazarlo, salen volando (cohete, remolino o pateando el aire)
// y explotan en el cielo. Las reglas están en sacrificio-reglas.js; aquí no se decide nada. Todo dibujado con código.
//   const sacri = crearSacrificio({ stage, T, room, me, guys, tags, real, jugada, big, mira, mueve, suelta, esconde })
//   now = () => sacri.hora(reloj)   el reloj del juego se queda quieto mientras vuelan   ·   sacri.activo() cuenta como pausa
//   sacri.pinta(dt)                 en cada cuadro: después de mover a la gente y antes de `stage.pintar`
import * as THREE from "three";
import { calm } from "./escena.js";
import { crearSonido, despierta } from "./sonido.js";
import { activos, puede, sale, volando } from "./sacrificio-reglas.js";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V(1), Y = V(0, 1), Z = V(0, 0, 1), INK = "#14110f";
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };
/** Segundos de cada parte (terminan antes de DURA): se enciende · la ruleta · brinca a abrazarlo · se agachan · vuelan · ¡pum! */
const RULETA = 1.05, BRINCA = 2.45, ABRAZA = 2.9, VUELA = 3.2, PUM = 4.45, MANTEN = 650, VISTO = "ohara-sacrificio-visto";

// ---------- Dibujos ----------
const lienzo = (w, h, fn) => { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d"); x.lineJoin = x.lineCap = "round"; fn(x); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const nube = (color, sombra) => lienzo(160, 160, (x) => { const b = [[80, 86, 44], [46, 96, 28], [114, 98, 29], [60, 60, 30], [102, 60, 31]]; x.fillStyle = INK; for (const [a, c, r] of b) { x.beginPath(); x.arc(a, c, r + 7, 0, 7); x.fill(); } x.fillStyle = sombra; for (const [a, c, r] of b) { x.beginPath(); x.arc(a, c, r, 0, 7); x.fill(); } x.fillStyle = color; for (const [a, c, r] of b) { x.beginPath(); x.arc(a - 4, c - 8, r * 0.82, 0, 7); x.fill(); } });
const pico = (x, n, r0, r1, giro = 0) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * 6.2832 + giro, r = i % 2 ? r1 : r0 * (0.86 + ((i * 7) % 5) * 0.05); x[i ? "lineTo" : "moveTo"](256 + Math.cos(a) * r, 256 + Math.sin(a) * r); } x.closePath(); };
function dibujos() {
  return {
    humo: nube("#ffffff", "#c9d3e2"), hollin: nube("#6a6272", "#453f4e"),
    pum: lienzo(512, 512, (x) => { pico(x, 14, 236, 150); x.lineWidth = 20; x.strokeStyle = INK; x.stroke(); x.fillStyle = "#ff5a24"; x.fill(); pico(x, 14, 196, 122, 0.1); x.fillStyle = "#ffb62e"; x.fill(); pico(x, 12, 146, 90, 0.2); x.fillStyle = "#ffee7a"; x.fill(); x.beginPath(); x.arc(256, 256, 72, 0, 7); x.fillStyle = "#fffdf0"; x.fill(); }),
    aro: lienzo(256, 256, (x) => { x.lineWidth = 13; x.strokeStyle = "#fff"; x.beginPath(); x.arc(128, 128, 112, 0, 7); x.stroke(); }),
    brasa: lienzo(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, "#fff"); g.addColorStop(0.35, "#ffffffaa"); g.addColorStop(1, "#ffffff00"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }),
    flecha: lienzo(200, 220, (x) => { x.beginPath(); for (const [i, [a, b]] of [[66, 18], [134, 18], [134, 98], [180, 98], [100, 202], [20, 98], [66, 98]].entries()) x[i ? "lineTo" : "moveTo"](a, b); x.closePath(); x.lineWidth = 26; x.strokeStyle = INK; x.stroke(); x.lineWidth = 9; x.strokeStyle = "#fff"; x.stroke(); x.fillStyle = "#e23a2e"; x.fill(); }),
    paja: lienzo(200, 130, (x) => { x.lineWidth = 9; x.strokeStyle = INK; x.fillStyle = "#e9b84a"; x.beginPath(); x.ellipse(100, 88, 90, 30, 0, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.moveTo(48, 84); x.bezierCurveTo(46, 8, 154, 8, 152, 84); x.bezierCurveTo(130, 98, 70, 98, 48, 84); x.fill(); x.stroke(); x.strokeStyle = "#d3302a"; x.lineWidth = 15; x.beginPath(); x.moveTo(53, 74); x.quadraticCurveTo(100, 94, 147, 74); x.stroke(); }),
  };
}
const BOMBA = '<svg viewBox="0 0 32 32"><circle cx="14" cy="19" r="9.500" fill="#fff"/><path d="m20 12 2.600-2.600M22.600 9.400c1.600-2.700 3.800-3 5-1.600" fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/><path d="m28.500 3.500.6 2 2 .6-2 .7-.6 2-.7-2-2-.7 2-.6z" fill="#ffc53a"/><path d="M14 24.500c-3.300-2.300-4.800-4-4.800-5.900a2.500 2.500 0 0 1 4.800-1.100 2.500 2.500 0 0 1 4.800 1.100c0 1.900-1.500 3.600-4.800 5.900z" fill="#e23a2e"/></svg>';
const CSS = `#sacri{position:fixed;z-index:3;right:calc(9px + env(safe-area-inset-right));top:calc(var(--sacri-top,70px) + var(--sat,env(safe-area-inset-top)));width:56px;display:grid;justify-items:center;gap:3px;padding:0;border:0;background:none;color:#fff;cursor:pointer;touch-action:none;font:800 11px/1 "Plus Jakarta Sans",sans-serif;text-shadow:0 1px 3px #000c,0 0 2px #000;-webkit-user-select:none;user-select:none}
#sacri i{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(closest-side,#241017e6 80%,#0000 82%),conic-gradient(#ff4a36 calc(var(--k,0)*1turn),#ffffff66 0);transition:transform .12s}#sacri svg{width:27px;display:block}
#sacri.on i{transform:scale(1.18)}#sacri.aun svg{opacity:.4;filter:grayscale(1)}#sacri.aun i{background:radial-gradient(closest-side,#241017b0 80%,#0000 82%),conic-gradient(#ffffffb0 calc(var(--k,0)*1turn),#ffffff2e 0)}#sacri.ya i{animation:sacri-ya .5s}@keyframes sacri-ya{40%{transform:scale(1.28)}}#sacri:focus-visible{outline:3px solid #fff;outline-offset:3px;border-radius:12px}
#sacri-dice{position:fixed;z-index:3;right:calc(70px + env(safe-area-inset-right));top:calc(var(--sacri-top,70px) + 5px + var(--sat,env(safe-area-inset-top)));max-width:190px;padding:7px 11px;border-radius:11px;background:#1a0f14e6;color:#fff;font:700 13px/1.25 "Plus Jakarta Sans",sans-serif;pointer-events:none}#sacri-dice.corta{max-width:96px;font-size:12px;text-align:center}
.sacri-elige{outline:4px solid #e23a2e;outline-offset:3px;z-index:2!important}
body.sacri #pad,body.sacri #palanca,body.sacri #cruz,body.sacri-fuera #pad,body.sacri-fuera #cruz,.sacri-ido{visibility:hidden!important}
@media(max-height:480px){#sacri{top:calc(var(--sacri-top-bajo,56px) + var(--sat,env(safe-area-inset-top)))}#sacri i{width:42px;height:42px}#sacri-dice{top:calc(var(--sacri-top-bajo,56px) + 4px + var(--sat,env(safe-area-inset-top)))}}`;

/** En la prueba (Studio): `&k=0` = sin kamikaze · `&k=15` = a los 15 s. */
export const sacDePrueba = () => { const k = new URLSearchParams(location.hash.slice(1)).get("k"); return k === null ? undefined : { on: k !== "0", sec: Number(k) }; };

/**
 * `room()`, `me()`, `guys()` y `tags()` (sus etiquetas en pantalla) = lo del juego · `real()` = la hora de la sala (o la de la pausa) · `mira` = OBS o muestra: sin
 * botón · `mueve` = en pausa el juego no mueve a nadie, hay que hacerlo aquí · `suelta(i)` = van a despegar: que deje lo que trae en las manos ·
 * `esconde(i)` = ya no está (en cada cuadro): quitar su sombra, su aro… · `lejos` = mapa grande donde la cámara va y viene (ver `foco`): los dos voltean a la
 * cámara y en la ruleta la flecha se ve grande y brilla el nombre señalado (`"ruedo"` = el juego los junta de cerca: la flecha va más pegada) · `regreso()` = solo mueren en esta ronda: qué se le dice a quien voló ("" = ya no
 * hay otra)
 */
export function crearSacrificio({ stage, T, room, me, guys, tags, real, jugada, big, mira = false, mueve = false, suelta = () => {}, esconde = () => {}, lejos = false, regreso = null, tramo = ["de esta carta", "for this card"] }) {
  const { scene, camera, brillos } = stage, $ = (id) => document.getElementById(id), HASH = new URLSearchParams(location.hash.slice(1)), son = crearSonido();
  const vista = () => (room()?.view && (room().status === "playing" || room().status === "done") ? room().view : null), sac = () => vista()?.sac ?? null, activo = () => volando(vista());
  const nombre = (i) => room().seats[i]?.name ?? "", ido = (i) => { const s = sac(); return Boolean(s) && (i === s.a || i === s.b) && (s.fin || (real() - s.at) / 1000 >= PUM); };

  // ---------- Dibujitos que vuelan ----------
  let arte = null, turno = 0; const pool = [];
  function pon(tipo, at, { de = 1, a = de, vida = 0.5, vel = null, grav = 0, color = "#ffffff", alpha = 1, giro = Math.random() * 6.28, vuelta = 0, suma = false, orden = 60, alto = 1, vaiven = 0 } = {}) {
    let p = pool.find((q) => !q.s.visible); if (!p) { if (pool.length < 70) { p = { s: new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false, toneMapped: false })) }; p.s.frustumCulled = false; p.s.userData.fijo = true; scene.add(p.s); pool.push(p); } else p = pool[turno++ % pool.length]; }
    const m = p.s.material; m.map = arte[tipo]; m.color.set(color); m.blending = suma ? THREE.AdditiveBlending : THREE.NormalBlending; m.rotation = giro; m.opacity = alpha; m.needsUpdate = true;
    p.s.renderOrder = orden; p.s.position.copy(at); p.s.visible = true; Object.assign(p, { t: 0, de, a, vida, vel: vel?.clone() ?? V(), grav, alpha, vuelta, alto, vaiven, x0: Math.random() * 6 }); p.s.scale.set(de, de * alto, 1); return p;
  }
  function vuelan(dt) {
    for (const p of pool) {
      if (!p.s.visible) continue; p.t += dt; const k = p.t / p.vida; if (k >= 1) { p.s.visible = false; continue; }
      p.vel.y -= p.grav * dt; p.s.position.addScaledVector(p.vel, dt); if (p.vaiven) p.s.position.addScaledVector(der, Math.cos(p.t * 4.5 + p.x0) * p.vaiven * dt);
      const e = 1 - (1 - k) ** 3, z = p.de + (p.a - p.de) * e; p.s.scale.set(z, z * p.alto, 1); p.s.material.rotation = p.vaiven ? Math.sin(p.t * 4.5 + p.x0) * 0.45 : p.s.material.rotation + p.vuelta * dt; p.s.material.opacity = p.alpha * (k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45);
    }
  }

  // ---------- Sonido (aparte de la música del juego) ----------
  if (!HASH.has("obs")) despierta(() => son.abrir());
  function suena(name) {
    if (!son.listo || $("mute")?.classList.contains("off")) return; const t = son.hora, { nota, soplo, hz } = son;
    if (name === "enciende") { nota(90, t, 1.05, 0.2, "sawtooth", undefined, 330); soplo(t, 1.05, 0.12, 500, 4200); }
    if (name === "tic") { nota(920, t, 0.05, 0.12, "square"); nota(1380, t, 0.04, 0.05, "triangle"); }
    if (name === "cae") [76, 71].forEach((n, i) => nota(hz(n), t + i * 0.1, 0.26, 0.17, "square"));
    if (name === "brinca") soplo(t, 0.4, 0.24, 500, 3000);
    if (name === "abraza") { nota(170, t, 0.16, 0.34, "sine", undefined, 80); nota(hz(84), t + 0.03, 0.12, 0.08, "triangle"); }
    if (name === "vuela") { nota(420, t, PUM - VUELA, 0.12, "sine", undefined, 1900); soplo(t, PUM - VUELA, 0.24, 500, 5200); }
    if (name === "patada") { nota(240, t, 0.12, 0.2, "sine", undefined, 90); soplo(t, 0.1, 0.16, 1800, 700); }
    if (name === "pum") { nota(130, t, 1, 0.62, "sine", undefined, 28); soplo(t, 0.25, 0.5, 5200, 900); soplo(t + 0.04, 1.2, 0.42, 900, 70); [96, 100, 103, 108].forEach((n, i) => nota(hz(n), t + 0.35 + i * 0.07, 0.3, 0.045)); }
  }

  // ---------- El botón ----------
  document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
  const boton = Object.assign(document.createElement("button"), { id: "sacri", type: "button", hidden: true, innerHTML: `<i>${BOMBA}</i><span>${T("Sacrificio", "Sacrifice")}</span>` }), nota = Object.assign(document.createElement("div"), { id: "sacri-dice", hidden: true });
  boton.setAttribute("aria-label", T("Sacrificio: mantén presionado", "Sacrifice: press and hold")); document.body.append(boton, nota); const letra = boton.lastChild; let desde = 0, listo = 0, quita = 0, ofrecido = false;
  const explica = (ms, corta = false) => { const uno = vista()?.toque; nota.textContent = corta ? (uno ? T("Un toque y explotas", "One tap and boom") : T("Mantén presionado", "Press and hold")) : uno ? T("Un toque: agarras a un rival al azar y explotan juntos", "One tap: you grab a random rival and blow up together") : T("Mantén presionado: agarras a un rival al azar y explotan juntos", "Press and hold: you grab a random rival and blow up together"); nota.classList.toggle("corta", corta); // al empezar, chiquita: no tapa el juego
    nota.hidden = false; clearTimeout(quita); quita = setTimeout(() => (nota.hidden = true), ms); };
  const lanza = (ms) => { desde = 0; listo = ms + 900; navigator.vibrate?.(40); jugada({ x: 1 }); };
  const empieza = (e) => { e.preventDefault(); e.stopPropagation(); if (e.repeat || (e.pointerType === "mouse" && e.button)) return; if (!desde && !boton.classList.contains("aun")) { if (vista()?.toque) return lanza(performance.now()); desde = performance.now(); } try { if (e.pointerId !== undefined) boton.setPointerCapture(e.pointerId); } catch { /* el dedo ya se fue */ } };
  const deja = (e) => { e.stopPropagation(); if (boton.classList.contains("aun") || (desde && performance.now() - desde < MANTEN)) explica(3200); desde = 0; };
  boton.addEventListener("pointerdown", empieza); for (const t of ["pointerup", "pointercancel"]) boton.addEventListener(t, deja);
  for (const [t, fn] of [["keydown", empieza], ["keyup", deja]]) boton.addEventListener(t, (e) => (e.code === "Space" || e.code === "Enter") && fn(e));
  addEventListener("blur", () => (desde = 0));
  function pintaBoton() {
    const v = vista(), ms = performance.now(), t = real(), va = !mira && !room()?.pausedAt && ms > listo && Boolean(v) && v.libre !== null && sale(v, me(), t), aun = va && !puede(v, me(), t), falta = aun ? v.libre - t : 0; if (boton.hidden === va) { boton.hidden = !va; if (!va) { desde = 0; nota.hidden = true; } }
    if (va && boton.classList.contains("aun") !== aun) { boton.classList.toggle("ya", !aun); boton.classList.toggle("aun", aun); boton.setAttribute("aria-disabled", String(aun)); boton.setAttribute("aria-label", v.toque ? T("Sacrificio", "Sacrifice") : T("Sacrificio: mantén presionado", "Sacrifice: press and hold")); }
    if (va) { const txt = aun ? `${Math.ceil(falta / 1000)} s` : T("Sacrificio", "Sacrifice"); if (letra.textContent !== txt) letra.textContent = txt; }
    if (va && !aun && !ofrecido) { ofrecido = true; try { const n = Number(localStorage.getItem(VISTO)) || 0; if (n < 3) { explica(3000, true); localStorage.setItem(VISTO, String(n + 1)); } } catch { /* sin guardar */ } }
    const k = aun ? 1 - clamp(falta / v.espera) : desde ? clamp((ms - desde) / MANTEN) : 0; boton.style.setProperty("--k", k); boton.classList.toggle("on", !aun && k > 0); if (!aun && k >= 1) lanza(ms);
  }

  // ---------- La animación ----------
  const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion(), qa = new THREE.Quaternion(), der = V(1), haz = V(0, 0, 1), arr = V(0, 1), tmp = V(), medio = V(), suelo = V(), cielo = V(); let k = null, tiembla = 0;
  /** Gira un hueso visto desde el cuerpo (después de `update`, que lo regresa en cada cuadro). */
  function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }
  /** Todo se mide con la cámara de cada juego: hacia dónde es la derecha, hacia dónde está quien mira y cuánto cabe. */
  function ejes() { der.setFromMatrixColumn(camera.matrixWorld, 0); arr.setFromMatrixColumn(camera.matrixWorld, 1); haz.setFromMatrixColumn(camera.matrixWorld, 2).setY(0).normalize(); }
  const cabe = (at) => { const d = tmp.copy(at).sub(camera.position).length(), h = 2 * d * Math.tan((camera.fov * Math.PI) / 360); return Math.min(h, h * camera.aspect * 1.15); };
  function arma(s) {
    ejes(); const gs = guys(), rivales = activos(vista()).filter((i) => i !== s.a), fin = rivales.indexOf(s.b); let n = rivales.length > 1 ? 7 : 1; while (n % rivales.length !== fin) n++;
    const alto = (g) => { const b = new THREE.Box3().setFromObject(g.root, true); return b.max.y - g.root.position.y; }, A = gs[s.a], B = gs[s.b], H = clamp(alto(B), 0.8, 3.2);
    k = { id: s.t0, s, n, rivales, H, casa: A.root.position.clone(), casaB: B.root.position.clone(), qa: A.root.quaternion.clone(), qb: B.root.quaternion.clone(), lado: tmp.copy(A.root.position).sub(B.root.position).dot(der) < 0 ? -1 : 1, paso: -1, hop: -1, humo: 0, soltaron: false, golpe: -1, S: A.root.scale.x / (A.tam ?? 1) };
    const S = sprites(); S.flecha.scale.set(H * 0.34, H * 0.374, 1);
  }
  let fijos = null; const sprites = () => (fijos ??= Object.fromEntries([["flecha", 62, false], ["brasa", -1, true]].map(([n, orden, suma]) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: arte[n], transparent: true, depthWrite: false, depthTest: !suma ? false : true, toneMapped: false, blending: suma ? THREE.AdditiveBlending : THREE.NormalBlending })); s.renderOrder = orden; s.visible = false; s.userData.fijo = true; scene.add(s); return [n, s]; })));
  const DICHO = [
    [0, "enciende", () => { big(T("¡Sacrificio!", "Sacrifice!"), 1.5); if (k.s.a === me()) navigator.vibrate?.([40, 60, 40, 60, 40]); }],
    [BRINCA, "brinca", () => { const own = k.s.b === me(); if (own) navigator.vibrate?.([80, 40, 160]); big(own ? T("¡Te agarró!", "It's you!") : k.s.a === me() ? T(`¡A ${nombre(k.s.b)}!`, `${nombre(k.s.b)}!`) : T(`¡Agarró a ${nombre(k.s.b)}!`, `Grabbed ${nombre(k.s.b)}!`), 1.5, own); }],
    [ABRAZA, "abraza", () => { for (const i of [-1, 1]) pon("humo", tmp.copy(k.casaB).addScaledVector(der, i * 0.35).setY(k.casaB.y + 0.1), { de: k.H * 0.2, a: k.H * 0.38, vida: 0.4, vel: V(der.x * i, 0.4, der.z * i), alpha: 0.9 }); }],
    [VUELA, "vuela", () => { suelta(k.s.a); suelta(k.s.b); for (let i = 0; i < (calm ? 4 : 9); i++) { const a = (i / 9) * 6.28, d = V(der.x * Math.cos(a), 0.25, der.z * Math.cos(a)).addScaledVector(haz, Math.sin(a)); pon("humo", tmp.copy(suelo).addScaledVector(d, 0.3), { de: k.H * 0.22, a: k.H * 0.5, vida: 0.7, vel: d.multiplyScalar(k.H * 1.1), alpha: 0.95 }); } }],
    [PUM, "pum", pum],
  ];
  function pum() {
    const at = medio.clone(), z = cabe(at) * 0.5, own = k.s.a === me() || k.s.b === me(); tiembla = 1; navigator.vibrate?.(own ? [250] : 90);
    pon("brasa", at, { de: z * 0.6, a: z * 2.3, vida: 0.3, color: "#ffe9a8", suma: true, alpha: 0.9 }); pon("pum", at, { de: z * 0.28, a: z, vida: 0.42, orden: 64, vuelta: 0.5 }); pon("aro", at, { de: z * 0.3, a: z * 1.85, vida: 0.5, color: "#fff3c4", alpha: 0.9 });
    const n = calm ? 6 : 13; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + Math.random() * 0.3, f = z * (Math.sin(a) < 0 ? 0.35 : 0.6) * (0.8 + Math.random() * 0.9); pon(i % 3 ? "humo" : "hollin", at, { de: z * 0.2, a: z * (0.26 + Math.random() * 0.18), vida: 0.65 + Math.random() * 0.55, vel: V().addScaledVector(der, Math.cos(a) * f).addScaledVector(arr, Math.sin(a) * f), grav: 0.8, vuelta: (Math.random() - 0.5) * 2, orden: 58, alpha: 0.95 }); }
    brillos(at, 60, ["#ffd23a", "#ff7a2e", "#ffffff", ...[k.s.a, k.s.b].map((i) => getComputedStyle(tags()[i] ?? document.body).getPropertyValue("--c").trim() || "#ffffff")], { up: z * 1.1, spread: z * 1.1, size: z * 0.11, life: 1.3, grav: z * 0.9 });
    for (const i of [-1, 1]) pon("paja", tmp.copy(at).addScaledVector(der, i * z * 0.1), { de: z * 0.17, vida: 3, vel: V().addScaledVector(der, i * z * 0.16).addScaledVector(arr, z * 0.42), grav: z * 0.34, alto: 0.65, vaiven: z * 0.3, giro: 0, orden: 61 }); // solo regresan los sombreros
    const left = k.s.vivos; if (regreso) big(T("¡Volaron los dos!", "Both blown up!"), 1.2); else big(left.length === 1 ? (left[0] === me() ? T("¡Quedas tú!", "You're the last one!") : T(`¡Queda ${nombre(left[0])}!`, `${nombre(left[0])} remains!`)) : T(`¡Quedan ${left.length}!`, `${left.length} left!`), 1.2);
  }
  /** Por dónde vuelan (0–1): cohete derechito, remolino, o pateando el aire de un lado al otro. */
  function ruta(u) {
    const H = k.H, e = u * u * (1.6 - 0.6 * u); medio.copy(suelo).setY(suelo.y + H * 0.5).lerp(cielo, e); let ladeo = 0, giro = 0; const env = Math.sin(Math.PI * clamp(u * 1.05));
    if (k.s.v === 0) { medio.addScaledVector(der, Math.sin(u * 34) * 0.05 * H * (1 - u)); ladeo = Math.sin(u * 30) * 0.09; giro = u * 3; }
    if (k.s.v === 1) { const a = u * 15.7; medio.addScaledVector(der, Math.sin(a) * H * 0.62 * env).addScaledVector(haz, Math.cos(a) * H * 0.4 * env); giro = a * 1.3; ladeo = Math.cos(a) * 0.3 * env; }
    if (k.s.v === 2) { const z = u * 5, i = Math.floor(z), f = z - i, dir = i % 2 ? -1 : 1, x = dir * (1 - 2 * suave(f)) * -1; medio.addScaledVector(der, x * H * 0.62 * Math.min(1, u * 5) * (1 - u ** 4)); ladeo = -dir * 0.42 * Math.sin(Math.PI * f); if (i !== k.golpe && u < 0.97) { k.golpe = i; if (i) { suena("patada"); const p = tmp.copy(medio).addScaledVector(arr, -H * 0.55); pon("aro", p, { de: H * 0.2, a: H * 0.95, vida: 0.28, alto: 0.42, giro: 0, alpha: 0.9 }); pon("humo", p, { de: H * 0.2, a: H * 0.42, vida: 0.4 }); } } }
    return { ladeo, giro };
  }
  function abrazados(ladeo, giro, junta) {
    const gs = guys(), base = qa.setFromAxisAngle(Y, Math.atan2(haz.x, haz.z)), todo = new THREE.Quaternion().setFromAxisAngle(haz, ladeo).multiply(base).multiply(new THREE.Quaternion().setFromAxisAngle(Y, giro)), H = k.H;
    for (const [i, lado] of [[k.s.a, k.lado], [k.s.b, -k.lado]]) { const g = gs[i], c = V(lado * H * (0.2 + 0.05 * (1 - junta)), -H * 0.5, i === k.s.a ? 0.02 : -0.02).applyQuaternion(todo); g.root.position.copy(medio).add(c); g.root.quaternion.copy(todo).multiply(new THREE.Quaternion().setFromAxisAngle(Y, -lado * 1.12 * junta)); }
  }
  const frente = () => qa.setFromAxisAngle(Y, Math.atan2(haz.x, haz.z));
  function gente(e, dt) {
    const { s, H } = k, gs = guys(), A = gs[s.a], B = gs[s.b], ms = performance.now();
    for (const g of [A, B]) g.update(mueve ? dt : 0); // deja el cuerpo como estaba antes de la pose del juego
    // Ella se enciende; los rivales tiemblan cuando los señalan.
    if (e < BRINCA) { const f = suave(e / RULETA); A.anima("stand"); A.cara("cat"); A.root.position.copy(k.casa).addScaledVector(der, calm ? 0 : Math.sin(ms / 17) * 0.022 * f * H).setY(k.casa.y + Math.abs(Math.sin(e * 9)) * 0.04 * f * H); A.root.quaternion.copy(k.qa); if (lejos) A.root.quaternion.slerp(frente(), suave(e / 0.45)); turn(A, "upperL", Z, 0.62 * f); turn(A, "upperR", Z, -0.62 * f); turn(A, "foreL", Z, -1.1 * f); turn(A, "foreR", Z, 1.1 * f); turn(A, "head", X, 0.12 * f); if (!calm && Math.random() < dt * 26) brillos(tmp.copy(k.casa).setY(k.casa.y + H * 0.15), 1, ["#ffd23a", "#ff6a2e"], { up: H * 1.5, spread: 0.5, size: 0.24, life: 0.55, grav: -0.6 }); }
    if (e >= RULETA && e < BRINCA) { const u = clamp((e - RULETA) / (BRINCA - RULETA - 0.3)), i = Math.min(k.n, Math.floor(k.n * u ** 0.58 + 0.0001)); if (i !== k.hop) { k.hop = i; const g = gs[k.rivales[i % k.rivales.length]]; g?.cara("ouch", 0.3); suena(i === k.n ? "cae" : "tic"); if (i === k.n) { B.anima("panic"); B.cara("ouch", 2); } } }
    const señala = e >= RULETA && e < ABRAZA, f = fijos.flecha; f.visible = señala; if (señala) { const g = gs[k.rivales[Math.max(0, k.hop) % k.rivales.length]], fijo = k.hop === k.n; f.position.copy(g.root.position).setY(g.root.position.y + H * (1.24 + Math.abs(Math.sin(e * (fijo ? 13 : 8))) * 0.09)).addScaledVector(haz, 0.3); const z = H * (fijo ? 0.42 : 0.34); f.scale.set(z, z * 1.1, 1); if (lejos) { const c = cabe(g.root.position), y = Math.max(z, c * 0.1); f.scale.set(y, y * 1.1, 1); if (e < BRINCA - 0.36) f.position.addScaledVector(arr, c * (lejos === "ruedo" ? 0.028 : 0.115)); } }
    if (lejos) tags().forEach((t, i) => t.classList.toggle("sacri-elige", señala && e < BRINCA && i === k.rivales[Math.max(0, k.hop) % k.rivales.length]));
    if (e >= RULETA && e < VUELA) { B.root.position.copy(k.casaB); B.root.quaternion.copy(k.qb); if (lejos) B.root.quaternion.slerp(frente(), suave((e - BRINCA + 0.36) / 0.3)); if (k.hop === k.n && !calm) B.root.position.addScaledVector(der, Math.sin(ms / 15) * 0.02 * H); }
    // Brinca a abrazarlo
    suelo.copy(k.casaB).addScaledVector(der, k.lado * H * 0.2).addScaledVector(haz, 0.35);
    if (e >= BRINCA && e < VUELA) {
      const u = clamp((e - BRINCA) / (ABRAZA - BRINCA)), j = suave((e - ABRAZA + 0.1) / 0.18), a = tmp.copy(suelo).addScaledVector(der, k.lado * H * 0.22).clone(); A.cara("happy"); A.anima("stand");
      A.root.position.lerpVectors(k.casa, a, suave(u)).setY(k.casa.y + (a.y - k.casa.y) * u + Math.sin(Math.PI * u) * (H * 0.55 + (lejos ? 1 : 0) * Math.max(0, k.casa.distanceTo(k.casaB) - 3) * 0.2)); // de lejos, brinca más alto
      const gira = q1.setFromAxisAngle(Y, Math.atan2(haz.x, haz.z) - k.lado * 1.12).clone(); A.root.quaternion.copy(lejos ? frente() : k.qa).slerp(gira, suave(u * 1.4)); turn(A, "upperL", X, -1.15 * u); turn(A, "upperR", X, -1.15 * u); turn(A, "spine", X, 0.25 * Math.sin(Math.PI * u));
      if (j > 0) { medio.copy(suelo).setY(suelo.y + H * 0.5); const p = [A, B].map((g) => [g.root.position.clone(), g.root.quaternion.clone()]); abrazados(0, 0, 1); [A, B].forEach((g, i) => { g.root.position.lerpVectors(p[i][0], g.root.position, j); g.root.quaternion.copy(p[i][1].slerp(g.root.quaternion, j)); }); }
    }
    // Y vuelan
    if (e >= VUELA) {
      const u = clamp((e - VUELA) / (PUM - VUELA)); if (!k.soltaron) { k.soltaron = true; tmp.copy(suelo).project(camera); const cx = tmp.x * 0.35, hondo = suelo.clone().sub(camera.position).length() * 0.74; cielo.set(cx, 0.46, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(hondo).add(camera.position); }
      const { ladeo, giro } = ruta(u); abrazados(ladeo, giro, 1); A.cara("happy"); B.cara("cry"); B.anima("panic");
      if (ms > k.humo && u < 0.98) { k.humo = ms + (calm ? 120 : 42); const p = tmp.copy(medio).addScaledVector(arr, -H * 0.55); pon("humo", p, { de: H * 0.3, a: H * 0.12, vida: 0.6, vel: V(0, -0.5, 0), orden: 20, alpha: 0.92 }); brillos(p, 2, ["#ffd23a", "#ff7a2e"], { up: -1.2, spread: 0.9, size: 0.3, life: 0.4 }); }
    }
    if (e >= ABRAZA - 0.05) { turn(A, "upperL", X, -1.2); turn(A, "upperR", X, -1.2); turn(A, "foreL", Y, -0.5); turn(A, "foreR", Y, 0.5); const w = Math.sin(e * 24) * 0.35; turn(B, "upperL", Z, 0.95 + w); turn(B, "upperR", Z, -0.95 + w); turn(B, "thighL", X, -0.3 + w); turn(B, "thighR", X, -0.3 - w); }
    // La mecha: late cada vez más rápido.
    const b = fijos.brasa, c = e < ABRAZA ? tmp.copy(A.root.position).setY(A.root.position.y + H * 0.5) : tmp.copy(medio), late = 0.5 + 0.5 * Math.sin(e * (6 + e * 7)); b.visible = true; b.position.copy(c).addScaledVector(haz, -0.45); const z = H * (1.5 + 0.35 * late) * suave(e / 0.5); b.scale.set(z, z, 1); b.material.color.set(late > 0.5 ? "#ff8a3a" : "#ff3a24"); b.material.opacity = 0.4 + 0.3 * late;
  }
  const idos = new Set();
  function pinta(dt) {
    pintaBoton(); const v = vista(), s = v?.sac, va = volando(v); document.body.classList.toggle("sacri", va); if (s && !guys().length) return;
    if (!s && idos.size) { for (const i of idos) { const g = guys()[i]; if (g) g.root.visible = true; tags()[i]?.classList.remove("sacri-ido"); } idos.clear(); document.body.classList.remove("sacri-fuera"); } // otra ronda: ya volvieron
    if (s) {
      arte ??= dibujos(); if (va && k?.id !== s.t0) arma(s);
      if (va && k) {
        k.s = s; ejes(); const e = Math.max(0, (real() - s.at) / 1000), quieto = Boolean(room().pausedAt); if (e < PUM) gente(e, quieto ? 0 : dt); else if (!k.soltaron) { k.soltaron = true; medio.copy(k.casaB).setY(k.casaB.y + k.H * 2); } // entró cuando ya habían despegado
        DICHO.forEach(([at, son2, fn], i) => { if (e >= at && k.paso < i) { k.paso = i; if (e - at < 0.5) { suena(son2); fn(); } } });
      }
      if ((ido(s.a) || !va) && fijos) fijos.flecha.visible = fijos.brasa.visible = false;
      for (const i of [s.a, s.b]) if (ido(i)) { const g = guys()[i]; if (g) g.root.visible = false; idos.add(i); esconde(i); tags()[i]?.classList.add("sacri-ido"); }
      document.body.classList.toggle("sacri-fuera", ido(me()));
    }
    if (arte) vuelan(dt); if (tiembla > 0) { tiembla = Math.max(0, tiembla - dt * 2.2); if (!calm) { const q = tiembla * tiembla * 0.09, ms = performance.now(); camera.position.addScaledVector(der, Math.sin(ms / 14) * q).addScaledVector(arr, Math.sin(ms / 11) * q); camera.updateMatrixWorld(); } }
  }
  return {
    /** Para los juegos donde no se ve a todos (mapa grande): a quién debe ver la cámara ahorita. `de` = "a" (se enciende) · "todos" (la ruleta) · "b" (el
     *  abrazo, el vuelo y la explosión; aquí la cámara ya no se mueve, el cielo se mide con ella) · `at` = dónde está parado. null = nadie se sacrifica. */
    foco() { const s = sac(); if (!s || s.fin || !guys().length) return null; const e = (real() - s.at) / 1000, de = e < RULETA - 0.1 ? "a" : e < BRINCA - 0.36 ? "todos" : "b", listo = k?.id === s.t0; return { de, at: de === "a" ? (listo ? k.casa : guys()[s.a].root.position) : listo ? k.casaB : guys()[s.b].root.position, gente: activos(vista()) }; },
    pinta, activo, ido, hora: (t) => { const s = sac(); return s && !s.fin ? Math.min(t, s.t0) : t; },
    /** Lo que se lee arriba mientras vuelan. */
    frase() { const s = sac(), e = (real() - s.at) / 1000, yo = me(); if (regreso && e >= PUM) return s.a === yo || s.b === yo ? T(`Quedaste fuera ${tramo[0]}`, `You're out ${tramo[1]}`) : T(`${nombre(s.a)} y ${nombre(s.b)}: fuera ${tramo[0]}`, `${nombre(s.a)} and ${nombre(s.b)}: out ${tramo[1]}`); return e < RULETA ? (s.a === yo ? T("¡Te sacrificas!", "You're sacrificing yourself!") : T(`${nombre(s.a)} se sacrifica`, `${nombre(s.a)} goes all in`)) : e < BRINCA - 0.3 ? T("¿A quién se lleva?", "Who's going down too?") : s.b === yo ? T(`Te lleva ${nombre(s.a)}`, `${nombre(s.a)} got you`) : T(`Se lleva a ${nombre(s.b)}`, `Taking ${nombre(s.b)}`); },
    /** Lo que se lee si TÚ ya explotaste (null = no fue así). */
    mirando() { const s = sac(); return !s || !ido(me()) ? null : regreso?.() ? regreso() : s.a === me() ? T("Te sacrificaste · mirando", "You sacrificed · watching") : T("Te llevaron · mirando", "Taken out · watching"); },
    /** Solo en la prueba: `&sacri=1` = ese lugar se sacrifica solo en cuanto se puede. */
    prueba(R, s, t) { const i = HASH.get("sacri"); return i !== null && !s.sac && s.phase === "play" && R.move(s, Number(i), { x: 1 }, t); },
  };
}
