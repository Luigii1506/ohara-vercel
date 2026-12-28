// La palanca en pantalla de los juegos donde se camina (La carta enterrada, Bombazo). Una sola, para que nunca se quede trabada (dueño 2026-12-28, en pleno live:
// «es como si no les sirviera el joystick a veces»). Lo que cuida:
//   · Un dedo que se fue sin que el celular avisara (pasa en iPhone) no la deja ocupada: el siguiente toque la toma, y sin dedos en la pantalla se suelta sola.
//   · Sirve en cualquier parte que no sea un botón; si hay dos dedos, manda el último que se puso en la mitad izquierda.
//   · Tocar la palanca dibujada en una orilla ya camina para allá, sin arrastrar. En otro lado, nace donde pones el dedo.
//   · Si se soltó a medias (un aviso, un cambio de pantalla) y el dedo sigue ahí, en cuanto se mueve la vuelve a tomar.
//   · También con el ratón.
/**
 * `nodo` = #palanca · `R` = hasta dónde llega el centro · `sigue` = a cuántas R empieza a seguir al dedo · `casa()` = [x, y] donde descansa · `sirve()` = ¿puede
 * caminar ahorita? · `cambia()` = cambió: leer `dx`, `dy` · `suelto()` = ya no hay ningún dedo en la pantalla (soltar también los botones)
 * El juego llama `abajo(e)` con cada toque que no fue en un botón, y `suelta()` si el toque es el único (`isPrimary`): lo de antes ya se fue.
 */
export function crearPalanca({ nodo, R, sigue = 1.25, casa, sirve, cambia, suelto = () => {} }) {
  const dedos = new Set(), pon = (k, v) => nodo.style.setProperty(`--${k}`, `${v}px`); let base = null;
  const dibuja = () => { const { dx, dy } = base, l = Math.hypot(dx, dy), k = l > R ? R / l : 1; pon("x", base.x); pon("y", base.y); pon("dx", dx * k); pon("dy", dy * k); };
  const reposo = () => { const [x, y] = casa(); pon("x", x); pon("y", y); pon("dx", 0); pon("dy", 0); nodo.classList.remove("on"); };
  const suelta = () => { if (!base) return; base = null; reposo(); cambia(); };
  function toma(e) {
    const [x, y] = casa(), encima = Math.hypot(e.clientX - x, e.clientY - y) < R * 1.35; base = { id: e.pointerId, x: encima ? x : e.clientX, y: encima ? y : e.clientY, dx: 0, dy: 0 };
    nodo.hidden = false; nodo.classList.add("on"); mueve(e);
  }
  function mueve(e) {
    base.dx = e.clientX - base.x; base.dy = e.clientY - base.y; const l = Math.hypot(base.dx, base.dy), max = R * sigue; // si se pasa, lo sigue: cambiar de rumbo siempre es rápido
    if (l > max) { const k = (l - max) / l; base.x += base.dx * k; base.y += base.dy * k; base.dx = e.clientX - base.x; base.dy = e.clientY - base.y; } dibuja(); cambia();
  }
  addEventListener("pointermove", (e) => { if (base?.id === e.pointerId) return mueve(e); if (!base && dedos.has(e.pointerId) && sirve()) toma(e); }, { passive: true });
  for (const n of ["pointerup", "pointercancel"]) addEventListener(n, (e) => { dedos.delete(e.pointerId); if (base?.id === e.pointerId) suelta(); });
  // El respaldo: si ya no hay dedos en la pantalla, nada puede seguir apretado.
  for (const n of ["touchend", "touchcancel"]) addEventListener(n, (e) => { if (e.touches.length) return; dedos.clear(); suelta(); suelto(); }, { passive: true, capture: true });
  addEventListener("resize", () => !base && reposo());
  return {
    get puesta() { return Boolean(base); }, get dx() { return base?.dx ?? 0; }, get dy() { return base?.dy ?? 0; }, reposo, suelta() { dedos.clear(); suelta(); },
    abajo(e) { if (e.isPrimary) dedos.clear(); dedos.add(e.pointerId); if (sirve() && (!base || e.isPrimary || e.clientX < innerWidth * 0.62)) toma(e); },
  };
}
