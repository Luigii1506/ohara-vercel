// La cámara que va atrás y arriba de ti, como en Fall Guys (El hielo de Aokiji, Kizaru dispara, Akainu en Marineford, La carta enterrada). Una sola, para que se maneje igual en
// todos (dueño 2027-01-01). Es puro dibujo: a la sala le llega el rumbo de siempre, porque `mundo(x, y)` ya lo voltea según hacia dónde ve.
//   · Computadora: el primer clic atrapa el ratón; moverlo la gira y el clic también aprieta el botón del juego. Esc lo suelta. Si el navegador no deja atraparlo, se arrastra.
//   · Teléfono: se gira deslizando del lado derecho.
//   · Sin tocarla se acomoda sola: a donde corres (`base` null) o siempre hacia la meta (`base` = ángulo; −PI/2 = el fondo), para que en una carrera nunca pierdas de vista lo que viene.
import * as THREE from "three";
import { calm } from "./escena.js";

const PI = Math.PI, TAU = PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), vuelta = (d) => d - TAU * Math.round(d / TAU);
/** `sirve()` = ¿se puede girar ahorita? (jugando y con la cámara atrás) · `golpe(on)` = el clic con el ratón atrapado · `otro(on)` = el clic derecho · `sube` = cuánto se puede inclinar. */
export function crearAtras({ camera, sirve, golpe, otro = null, base = null, sube = [-0.36, 0.7] }) {
  const c = { yaw: base ?? -PI / 2, sube: 0, mano: -9e9, lista: false, centro: new THREE.Vector3(), /** Dónde está la cámara, sin temblor. */ pos: new THREE.Vector3() }, ve = new THREE.Vector3(), va = new THREE.Vector3(); let voltea = null, sinLock = false;
  const atrapado = () => Boolean(document.pointerLockElement), gira = (dx, dy, k) => { c.yaw = (c.yaw + dx * k) % TAU; c.sube = clamp(c.sube + dy * k * 0.8, ...sube); c.mano = performance.now(); };
  addEventListener("pointermove", (e) => { if (atrapado()) { if (e.pointerType === "mouse") gira(e.movementX, e.movementY, 0.0026); return; } if (voltea?.id !== e.pointerId) return; gira(e.clientX - voltea.x, e.clientY - voltea.y, 0.0075); voltea.x = e.clientX; voltea.y = e.clientY; }, { passive: true });
  for (const n of ["pointerup", "pointercancel"]) addEventListener(n, (e) => { if (voltea?.id === e.pointerId) voltea = null; });
  addEventListener("mousedown", (e) => { if (!atrapado() || !sirve()) return; if (!e.button) golpe(true); else if (e.button === 2) otro?.(true); }); addEventListener("mouseup", (e) => { if (!atrapado()) return; if (!e.button) golpe(false); else if (e.button === 2) otro?.(false); });
  addEventListener("contextmenu", (e) => { if (atrapado()) e.preventDefault(); });
  document.addEventListener("pointerlockchange", () => { voltea = null; document.body.classList.toggle("raton", atrapado()); if (!atrapado()) golpe(false); });
  return Object.assign(c, {
    atrapado, suelta: () => { if (atrapado()) document.exitPointerLock(); }, sinDedos: () => { voltea = null; },
    /** Un toque que no fue en un botón. true = es para girar la cámara (no para la palanca). */
    abajo(e) {
      if (!sirve()) return false; const raton = e.pointerType === "mouse"; if (!raton && e.clientX <= innerWidth * 0.56) return false;
      if (raton && !sinLock) document.body.requestPointerLock?.()?.catch?.(() => (sinLock = true)); voltea = { id: e.pointerId, x: e.clientX, y: e.clientY }; return true;
    },
    /** De lo que pide la palanca o las teclas (x = derecha, y = para acá) a hacia dónde es eso en el juego. Sin la cámara atrás, igual que siempre. */
    mundo(x, y) { if (!c.lista) return [x, y]; const k = Math.cos(c.yaw), s = Math.sin(c.yaw); return [-k * y - s * x, -s * y + k * x]; },
    /** Ya no va atrás de ti: la siguiente vez empieza de nuevo. */
    fuera() { if (c.lista) camera.near = 0.5; c.lista = false; },
    /**
     * En cada cuadro. `x, y, z` = los pies de quien sigue · `corre` = hacia dónde va (ángulo; null = parado) · `nace` = hacia dónde ve al empezar · `L` = qué tan lejos · `inclina` = desde qué tan
     * arriba · `mira` = cuánto levanta la vista para que se vea lo de adelante · `fov` · `sigue` / `alto` = qué tan pegada va · `piso` = de ahí no baja · `tiembla` en metros
     */
    pon(dt, { x, y, z, corre = null, nace = base ?? -PI / 2, L, inclina, mira = 0, fov = 58, sigue = 14, alto = 7, piso = -1e9, tiembla = 0 }) {
      const ms = performance.now(), libre = !atrapado() && !voltea; if (!c.lista) { c.yaw = nace; c.sube = 0; }
      if (base !== null) { if (libre && ms - c.mano > 1300) { const k = 1 - Math.exp(-dt * 2.4); c.yaw += vuelta(base - c.yaw) * k; c.sube *= 1 - k; } }
      else if (libre && corre !== null && ms - c.mano > 1100) { c.yaw += clamp(Math.sin(corre - c.yaw) * 1.3, -1, 1) * 1.7 * dt; if (ms - c.mano > 2600) c.sube *= Math.exp(-dt * 1.6); }
      if (!c.lista) { c.centro.set(x, y, z); c.lista = true; } else { const k = 1 - Math.exp(-dt * sigue); c.centro.x += (x - c.centro.x) * k; c.centro.z += (z - c.centro.z) * k; c.centro.y += (y - c.centro.y) * (1 - Math.exp(-dt * alto)); }
      const e = clamp(inclina + c.sube, 0.14, 1.25), k = Math.cos(c.yaw), s = Math.sin(c.yaw), D = L * Math.cos(e), h = e - mira * clamp(1 - Math.abs(c.sube), 0.3, 1), q = calm ? 0 : tiembla; c.pos.set(c.centro.x - k * D, Math.max(piso, c.centro.y + 0.9 + L * Math.sin(e)), c.centro.z - s * D);
      camera.clearViewOffset(); camera.fov = fov; camera.aspect = innerWidth / innerHeight; camera.near = 0.2; camera.position.set(c.pos.x + Math.sin(ms / 13) * q, c.pos.y + Math.sin(ms / 17) * q, c.pos.z); camera.lookAt(va.set(k * Math.cos(h), -Math.sin(h), s * Math.cos(h)).add(camera.position)); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    },
    /** ¿Algo de radio `r` parado en (x, z) queda entre la cámara y tú? */
    tapa(x, z, r = 1, hasta = 0.9) { if (!c.lista) return false; const dx = c.centro.x - c.pos.x, dz = c.centro.z - c.pos.z, u = clamp(((x - c.pos.x) * dx + (z - c.pos.z) * dz) / (dx * dx + dz * dz || 1), -0.15, hasta); return Math.hypot(c.pos.x + dx * u - x, c.pos.z + dz * u - z) < r; },
  });
}
/** Dónde cae un punto en la pantalla, en pixeles. Lo que queda atrás de la cámara sale muy lejos: así nadie pinta su letrero volteado. */
export const enPantalla = (camera, v) => { v.project(camera); return v.z > 1 ? [-9999, -9999] : [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; };
/** Lo que dice la ayuda de las teclas en computadora: cómo se gira y qué hace el clic (`es`/`en` = «brinca» / «jumps»). */
export function ayudaRaton(T, es, en) {
  if (!document.getElementById("raton-css")) { const s = document.createElement("style"); s.id = "raton-css"; s.textContent = "#teclas .usa,#teclas .esc{display:block;margin-top:5px;color:#ffd44a}.raton #teclas .usa,body:not(.raton) #teclas .esc{display:none}"; document.head.append(s); }
  return `<span class="usa">${T("Haz clic para mover la cámara con el ratón", "Click to look around with the mouse")}</span><span class="esc">${T(`El <kbd>clic</kbd> también ${es} · <kbd>Esc</kbd> suelta el ratón`, `<kbd>Click</kbd> also ${en} · <kbd>Esc</kbd> frees the mouse`)}</span>`;
}
