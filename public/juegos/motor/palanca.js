// La palanca en pantalla de los juegos donde se camina (La carta enterrada, Bombazo). Una sola, para que nunca se quede trabada (dueño 2026-12-28, en pleno live:
// «es como si no les sirviera el joystick a veces»). Lo que cuida:
//   · Un dedo que se fue sin que el celular avisara (pasa en iPhone) no la deja ocupada: el siguiente toque la toma, y sin dedos en la pantalla se suelta sola.
//   · SIEMPRE está en el mismo lugar (dueño 2027-01-01: «necesito que siempre en todos los juegos el joystick sea estático»): ni nace donde pones el dedo ni lo persigue.
//     El rumbo es del centro de la palanca a tu dedo; ya tomada, el dedo puede irse tan lejos como quiera.
//   · No hay que atinarle: se toma desde `ZONA` veces su tamaño, y tocar una orilla ya camina para allá. Más lejos no hace nada, pero la palanca brinca tantito para decir dónde está; si
//     el dedo se desliza hasta ella, la toma.
//   · Si se soltó a medias (un aviso, un cambio de pantalla) y el dedo sigue ahí, en cuanto se mueve la vuelve a tomar.
//   · También con el ratón.
/**
 * `nodo` = #palanca · `R` = hasta dónde llega el centro · `casa()` = [x, y] donde está, siempre · `sirve()` = ¿puede
 * caminar ahorita? · `cambia()` = cambió: leer `dx`, `dy` · `suelto()` = ya no hay ningún dedo en la pantalla (soltar también los botones)
 * El juego llama `abajo(e)` con cada toque que no fue en un botón, y `suelta()` si el toque es el único (`isPrimary`): lo de antes ya se fue.
 */
const ZONA = 3, TOPE = 176;
export function crearPalanca({ nodo, R, casa, sirve, cambia, suelto = () => {} }) {
  const dedos = new Set(), pon = (k, v) => nodo.style.setProperty(`--${k}`, `${v}px`); let base = null;
  const dibuja = () => { const { dx, dy } = base, l = Math.hypot(dx, dy), k = l > R ? R / l : 1; pon("x", base.x); pon("y", base.y); pon("dx", dx * k); pon("dy", dy * k); };
  const reposo = () => { const [x, y] = casa(); pon("x", x); pon("y", y); pon("dx", 0); pon("dy", 0); nodo.classList.remove("on"); };
  const suelta = () => { if (!base) return; base = null; reposo(); cambia(); };
  const cerca = (e) => { const [x, y] = casa(); return Math.hypot(e.clientX - x, e.clientY - y) < Math.min(TOPE, R * ZONA); };
  const aqui = () => nodo.animate?.([{ scale: 1 }, { scale: 1.14 }, { scale: 1 }], { duration: 260, easing: "ease-out" });
  function toma(e) { base = { id: e.pointerId, x: 0, y: 0, dx: 0, dy: 0 }; nodo.hidden = false; nodo.classList.add("on"); mueve(e); }
  function mueve(e) {
    [base.x, base.y] = casa(); base.dx = e.clientX - base.x; base.dy = e.clientY - base.y; dibuja(); cambia(); // `casa` cada vez: si giran el teléfono, sigue en su lugar
  }
  addEventListener("pointermove", (e) => { if (base?.id === e.pointerId) return mueve(e); if (!base && dedos.has(e.pointerId) && sirve() && cerca(e)) toma(e); }, { passive: true });
  for (const n of ["pointerup", "pointercancel"]) addEventListener(n, (e) => { dedos.delete(e.pointerId); if (base?.id === e.pointerId) suelta(); });
  // El respaldo: si ya no hay dedos en la pantalla, nada puede seguir apretado.
  for (const n of ["touchend", "touchcancel"]) addEventListener(n, (e) => { if (e.touches.length) return; dedos.clear(); suelta(); suelto(); }, { passive: true, capture: true });
  addEventListener("resize", () => !base && reposo());
  return {
    get puesta() { return Boolean(base); }, get dx() { return base?.dx ?? 0; }, get dy() { return base?.dy ?? 0; }, reposo, suelta() { dedos.clear(); suelta(); },
    abajo(e) { if (e.isPrimary) dedos.clear(); dedos.add(e.pointerId); if (!sirve()) return; if (cerca(e)) toma(e); else if (!base) aqui(); },
  };
}
