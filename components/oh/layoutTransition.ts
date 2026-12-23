"use client";

import { flushSync } from "react-dom";

/**
 * Reacomodo animado (p. ej. una carpeta favorita que sube al principio): View Transitions toma una foto antes y
 * después y cada elemento con `view-transition-name` se desliza a su lugar nuevo en la GPU. Lo demás cambia al
 * instante (sin fundido de toda la página: clase `oh-vt-reorder` en globals.css).
 *
 * Sin soporte (Firefox viejo) o con «reducir movimiento», el cambio es inmediato.
 */
export function animateLayout(update: () => void) {
  const doc = typeof document !== "undefined" ? (document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } }) : null;
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!doc?.startViewTransition || reduce) {
    update();
    return;
  }
  const root = doc.documentElement;
  root.classList.add("oh-vt-reorder");
  try {
    const transition = doc.startViewTransition(() => flushSync(update));
    transition.finished.finally(() => root.classList.remove("oh-vt-reorder"));
  } catch {
    root.classList.remove("oh-vt-reorder");
    update();
  }
}
