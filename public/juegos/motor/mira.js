// Controles de juego en 3D con el teléfono ACOSTADO, como CoD Mobile o PUBG (dueño 2026-12-30: «con uno te mueves y con otro, donde sea que toques la pantalla, mueves la puntería»):
//   · Mitad izquierda: la palanca nace donde pones el dedo y lo sigue si te pasas.
//   · Mitad derecha: TODA mueve la mira, también encima de los botones (aprietas y sigues apuntando con el mismo dedo).
//   · Giro parejo, sin aceleración: la misma pasada del dedo siempre gira lo mismo. Media vuelta = una pasada del pulgar.
//   · Si el teléfono está parado (o con el giro bloqueado) el juego se acuesta solo: `caja` se gira y los dedos se traducen.
//   · En computadora: WASD, clic para atrapar el ratón, y sus teclas.
export function crearMira({ caja, palanca, R = 54, sirve = () => true, aprieta = () => {}, suelta = () => {}, teclas = {} }) {
  const pon = (k, v) => palanca.style.setProperty(`--${k}`, `${v}px`), tactil = matchMedia("(pointer: coarse)").matches; let base = null, mira = null, gx = 0, gy = 0, girado = false, W = innerWidth, H = innerHeight; const vivos = new Map(), teclasOn = new Set(), dejados = new Set();
  function mide() { girado = tactil && innerHeight > innerWidth; W = girado ? innerHeight : innerWidth; H = girado ? innerWidth : innerHeight; Object.assign(caja.style, { width: `${W}px`, height: `${H}px`, transformOrigin: "0 0", transform: girado ? `translateX(${innerWidth}px) rotate(90deg)` : "none" }); if (!base) reposo(); }
  const en = (e) => (girado ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY]);
  function reposo() { pon("x", Math.max(92, W * 0.13)); pon("y", H - Math.max(88, H * 0.27)); pon("dx", 0); pon("dy", 0); palanca.classList.remove("on", "corre"); }
  function dibuja() { const l = Math.hypot(base.dx, base.dy), k = l > R ? R / l : 1; pon("x", base.x); pon("y", base.y); pon("dx", base.dx * k); pon("dy", base.dy * k); palanca.classList.toggle("corre", l > R * 0.92); }
  function camina(x, y) { base.dx = x - base.x; base.dy = y - base.y; const l = Math.hypot(base.dx, base.dy), max = R * 1.3; if (l > max) { const k = (l - max) / l; base.x += base.dx * k; base.y += base.dy * k; base.dx = x - base.x; base.dy = y - base.y; } dibuja(); }
  /** `real` = de verdad levantó el dedo (no se perdió la ventana ni lo soltó el juego): `suelta(botón, real)`. */
  const fuera = (id, real = false) => { const b = vivos.get(id); vivos.delete(id); if (b) suelta(b, real); if (base?.id === id) { base = null; reposo(); } if (mira?.id === id) mira = null; };
  addEventListener("pointerdown", (e) => {
    if (e.target.closest?.("[data-ui]")) return; const b = e.target.closest?.("[data-b]"), [x, y] = en(e); if (!sirve()) return; if (e.pointerType === "mouse") { if (document.pointerLockElement) { vivos.set(e.pointerId, "uno"); aprieta("uno"); } else if (!b) caja.requestPointerLock?.(); else { vivos.set(e.pointerId, b.dataset.b); aprieta(b.dataset.b); } return; }
    e.preventDefault(); if (e.isPrimary) { for (const id of [...vivos.keys()]) fuera(id); base = mira = null; } // un dedo que se fue sin avisar no deja nada trabado
    vivos.set(e.pointerId, b?.dataset.b ?? ""); if (b) aprieta(b.dataset.b); if (!b && x < W * 0.44) { if (!base) { base = { id: e.pointerId, x, y, dx: 0, dy: 0 }; palanca.classList.add("on"); dibuja(); } } else mira = { id: e.pointerId, x, y };
  }, { passive: false });
  addEventListener("pointermove", (e) => {
    if (document.pointerLockElement && e.pointerType === "mouse") { gx += e.movementX * 0.55; gy += e.movementY * 0.55; return; } const [x, y] = en(e);
    if (base?.id === e.pointerId) camina(x, y); else if (mira?.id === e.pointerId) { gx += x - mira.x; gy += y - mira.y; mira.x = x; mira.y = y; }
  }, { passive: true });
  for (const n of ["pointerup", "pointercancel"]) addEventListener(n, (e) => fuera(e.pointerId, n === "pointerup")); for (const n of ["touchend", "touchcancel"]) addEventListener(n, (e) => { if (!e.touches.length) for (const id of [...vivos.keys()]) fuera(id, n === "touchend"); }, { passive: true });
  addEventListener("touchmove", (e) => { if (e.cancelable && !e.target.closest?.("[data-ui]")) e.preventDefault(); }, { passive: false }); addEventListener("contextmenu", (e) => e.preventDefault());
  addEventListener("keydown", (e) => { if (e.repeat || !sirve()) return; teclasOn.add(e.code); const b = teclas[e.code]; if (b) { e.preventDefault(); aprieta(b); } }); addEventListener("keyup", (e) => { teclasOn.delete(e.code); const b = teclas[e.code]; if (b) suelta(b, true); }); addEventListener("blur", () => { teclasOn.clear(); for (const id of [...vivos.keys()]) fuera(id); });
  addEventListener("resize", mide); addEventListener("orientationchange", () => setTimeout(mide, 250)); mide(); void dejados;
  return {
    get W() { return W; }, get H() { return H; }, get girado() { return girado; }, tactil, mide, soltar() { for (const id of [...vivos.keys()]) fuera(id); gx = gy = 0; if (document.pointerLockElement) document.exitPointerLock(); },
    /** Hacia dónde camina: [derecha, adelante], de 0 a 1. Con más de la mitad de la palanca ya va a todo. */
    get anda() { const t = (a, b) => (teclasOn.has(a) || teclasOn.has(b) ? 1 : 0); let x = t("KeyD", "ArrowRight") - t("KeyA", "ArrowLeft"), y = t("KeyW", "ArrowUp") - t("KeyS", "ArrowDown"); if (base) { x = base.dx / R; y = -base.dy / R; } const l = Math.hypot(x, y); if (l < 0.14) return [0, 0]; const v = Math.min(1, l * 1.25); return [(x / l) * v, (y / l) * v]; },
    /** Cuánto se movió la mira desde la última vez, en radianes. `s` = sensibilidad (1 = media vuelta con una pasada de 42 % de la pantalla). */
    toma(s = 1) { const k = (Math.PI / (tactil ? W * 0.42 : 900)) * s, r = [gx * k, gy * k * 0.78]; gx = gy = 0; return r; },
  };
}
