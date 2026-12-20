"use client";

import { useEffect, useState } from "react";

/** Mismo corte que Tailwind `md`: a partir de aquí cambia la FORMA (docs/DESIGN_NOIR_ORO.md §1). */
export const DESKTOP_QUERY = "(min-width: 768px)";

export function useMediaQuery(query: string, initial = false): boolean {
  const [matches, setMatches] = useState(initial);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

/**
 * ¿Escritorio? Para lo que se ABRE al tocar (modales, hojas, menús): elige la versión al abrir.
 * Lo que se ve al cargar la página NO usa esto: renderiza las dos y esconde una con `md:hidden` / `hidden md:flex`.
 */
export function useIsDesktop(): boolean {
  return useMediaQuery(DESKTOP_QUERY, false);
}

/** Pantalla con mouse (para efectos de hover que no deben pasar en táctil). */
export function useCanHover(): boolean {
  return useMediaQuery("(hover: hover)", false);
}
