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
 * ZONA SEGURA (Palmstreet): la app hace zoom y pone su UI encima del stream
 * (barra del sistema y controles arriba, chat/botones/comentario abajo). Lo
 * único que siempre se ve es el "área segura principal" de OBS (lienzo
 * 1080×1920): X 120–960 / Y 360–1020 (840×660).
 *
 * Este overlay (710×1265) se escala ×1.52 en OBS, así que esa área es
 * ~x 79–631 / y 237–670 del overlay. TODO el HUD (meta, carta, contadores,
 * banner) vive en esta caja; deja a la derecha/abajo un margen para las
 * sombras sticker. Las escenas a pantalla completa (confeti, batalla,
 * bracket, video) y los sellos/alertas centrados quedan fuera de esta regla.
 */
export const SAFE_ZONE = { left: 82, top: 240, width: 538, height: 414 } as const;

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

/** La ventana de un juego en OBS (scenes/Chests.tsx y «Ver en OBS» de /juegos): de orilla a orilla no lleva marco. */
export const gameFrame = (fromEdgeToEdge: boolean): CSSProperties => ({
  boxSizing: "border-box",
  borderRadius: fromEdgeToEdge ? 0 : 20,
  border: fromEdgeToEdge ? 0 : `5px solid ${PALM.ink}`,
  background: PALM.ink,
  boxShadow: fromEdgeToEdge ? undefined : stickerShadow(7),
  overflow: "hidden",
});
