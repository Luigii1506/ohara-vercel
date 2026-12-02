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
 * ZONA SEGURA (Palmstreet): la app hace zoom sobre el stream y recorta los
 * bordes. En OBS el lienzo es 1080×1920 y este overlay (710×1265) se escala
 * ×1.52; el área segura del 10% es 108px a los lados y 192px arriba/abajo.
 * Traducido al lienzo del overlay, con algo de aire:
 *   - lados:        80px  (≈122px en OBS)
 *   - arriba/abajo: 128px (≈195px en OBS)
 * Nada del HUD (contadores, letreros, meta, carta, banner, avisos) sale de la
 * caja x 80–630 / y 128–1137. Las sombras sticker caen abajo-derecha, por eso
 * las cajas usan right 92px y el banner bottom 140px (la sombra queda dentro). Las escenas a pantalla completa (confeti,
 * batalla, bracket, video) quedan fuera de esta regla.
 */
export const SAFE_ZONE = { x: 80, y: 128 } as const;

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
