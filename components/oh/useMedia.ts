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

/**
 * ¿Escritorio? leído AL MONTAR, para listas largas que SOLO se dibujan en el navegador (datos de un fetch): así se
 * dibuja una sola forma (tabla o tarjetas) en vez de las dos con una escondida por CSS (el doble de filas e imágenes).
 * No usar en lo que viene del servidor (el HTML no coincidiría): ahí va `useIsDesktopAfterMount`.
 */
export function useIsDesktopNow(): boolean {
  return useMediaQuery(DESKTOP_QUERY, typeof window !== "undefined" && window.matchMedia(DESKTOP_QUERY).matches);
}

/**
 * Para listas que SÍ vienen del servidor: null hasta montar (dibuja las dos formas, igual que el HTML del servidor) y
 * después solo la de esta pantalla.
 */
export function useIsDesktopAfterMount(): boolean | null {
  const [value, setValue] = useState<boolean | null>(null);
  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => setValue(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return value;
}
