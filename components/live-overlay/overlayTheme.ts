import type { CSSProperties } from "react";

/**
 * Tema visual del overlay de stream — estilo "Palmstreet": lima + tinta negra
 * + blanco, look de sticker (borde negro grueso, borde blanco y sombra dura
 * desplazada) y texto pesado en itálica con contorno.
 *
 * CHROMA: el lienzo va sobre magenta #FF00FF que OBS/TikTok vuelven
 * transparente. El lima es un poco más AMARILLO que el de la marca para
 * quedar lejos del verde del key (misma distancia que el cian que ya se
 * usaba); el borde negro/blanco mantiene la forma aunque el key se coma algo.
 * Evita verdes/teales puros en cualquier pieza nueva.
 */

export const PALM = {
  lime: "#E0FF1A",
  ink: "#0E0E0E",
  white: "#FFFFFF",
  yellow: "#FFE600",
  red: "#FF3B3B",
} as const;

/**
 * ZONA SEGURA: nada del HUD (contadores, letreros, banner, carta, avisos) puede
 * ir a menos de 32px de ningún borde del lienzo 710×1265. En Tailwind = `8`
 * (top-8 / left-8 / inset-x-8 / bottom-8). Las escenas a pantalla completa
 * (confeti, batalla, bracket, video) quedan fuera de esta regla.
 */
export const SAFE_INSET_PX = 32;

/** Sticker: borde de tinta + borde blanco + sombra dura desplazada. */
export const stickerShadow = (offset = 8) =>
  `0 0 0 4px ${PALM.white}, ${offset}px ${offset}px 0 4px ${PALM.ink}`;

/** Contorno grueso de texto estilo cómic (funciona en cualquier navegador/OBS). */
export const outlinedText = (width = 3, drop = 5): CSSProperties => {
  const w = width;
  const c = PALM.ink;
  return {
    textShadow: [
      `${w}px 0 0 ${c}`,
      `-${w}px 0 0 ${c}`,
      `0 ${w}px 0 ${c}`,
      `0 -${w}px 0 ${c}`,
      `${w}px ${w}px 0 ${c}`,
      `-${w}px ${w}px 0 ${c}`,
      `${w}px -${w}px 0 ${c}`,
      `-${w}px -${w}px 0 ${c}`,
      `${drop}px ${drop + 1}px 0 ${c}`,
    ].join(", "),
  };
};
