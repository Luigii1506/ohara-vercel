import { useMemo } from "react";
import { FolderDimensions } from "@/components/folder/types";

interface WindowSize {
  width: number;
  height: number;
}

export const useFolderDimensions = (
  rows: number,
  columns: number,
  windowSize: WindowSize,
  isEditingMode: boolean = false
): FolderDimensions => {
  return useMemo(() => {
    const viewport = {
      width: windowSize.width,
      height: windowSize.height,
    };

    const isMobile = viewport.width < 768;

    // Constants for the algorithm
    const BINDER_ASPECT_RATIO = 1.478; // 1055/713.7 from original
    const CARD_ASPECT_RATIO = 1.4; // Height/Width ratio for cards
    const MOBILE_MARGIN = 20; // Total margin to achieve 370px on 390px screen
    const DESKTOP_MARGIN = 140; // Total margin on desktop (increased more to make cards smaller)
    const SPINE_WIDTH = 8; // Width of binder spine
    const MOBILE_PAGE_PADDING = 28; // Padding to achieve 114px cards (370-342=28)
    const DESKTOP_PAGE_PADDING = 56; // Padding inside each page (increased more to make cards smaller)

    // Calculate available space
    const availableWidth =
      viewport.width - (isMobile ? MOBILE_MARGIN : DESKTOP_MARGIN);
    const availableHeight =
      viewport.height - (isMobile ? MOBILE_MARGIN : DESKTOP_MARGIN);

    // Calculate binder size - prioritize width on mobile
    let binderWidth, binderHeight;

    if (isMobile) {
      // Mobile: Use almost all available width
      binderWidth = availableWidth;

      // Mobile uses single page, so don't use binder aspect ratio
      // Calculate height based on card requirements and grid
      const tempPageWidth = binderWidth - MOBILE_PAGE_PADDING;
      const tempGap = 0; // No gap on mobile
      const tempCardWidth = tempPageWidth / columns;
      const tempCardHeight = tempCardWidth * CARD_ASPECT_RATIO;
      const tempTotalHeight = tempCardHeight * rows + MOBILE_PAGE_PADDING;

      binderHeight = tempTotalHeight;

      // If height is too much, adjust by available height
      if (binderHeight > availableHeight) {
        binderHeight = availableHeight;
      }
    } else {
      // Desktop: Use original algorithm adapted for single page in editing mode
      if (isEditingMode) {
        // For editing mode (add-cards), use single page calculation
        const binderWidthByWidth = availableWidth;
        const binderHeightByWidth = binderWidthByWidth / BINDER_ASPECT_RATIO;

        const binderHeightByHeight = availableHeight;
        const binderWidthByHeight = binderHeightByHeight * BINDER_ASPECT_RATIO;

        if (binderHeightByWidth <= availableHeight) {
          binderWidth = binderWidthByWidth;
          binderHeight = binderHeightByWidth;
        } else {
          binderWidth = binderWidthByHeight;
          binderHeight = binderHeightByHeight;
        }
      } else {
        // For viewing mode (page.tsx), use dual page calculation
        const binderWidthByWidth = availableWidth;
        const binderHeightByWidth = binderWidthByWidth / BINDER_ASPECT_RATIO;

        const binderHeightByHeight = availableHeight;
        const binderWidthByHeight = binderHeightByHeight * BINDER_ASPECT_RATIO;

        if (binderHeightByWidth <= availableHeight) {
          binderWidth = binderWidthByWidth;
          binderHeight = binderHeightByWidth;
        } else {
          binderWidth = binderWidthByHeight;
          binderHeight = binderHeightByHeight;
        }
      }
    }

    // Calculate dimensions for each page
    const pagesCount = isMobile ? 1 : isEditingMode ? 1 : 2;

    // Real padding from FolderPage.tsx - considering hole positions
    // pl-10 pr-6 = 40px + 24px = 64px for odd pages
    // pl-3 pr-12 = 12px + 48px = 60px for even pages
    // py-6 = 24px + 24px = 48px for both
    const ACTUAL_HORIZONTAL_PADDING = isMobile ? 28 : 64; // Use higher padding for safety
    const ACTUAL_VERTICAL_PADDING = isMobile ? 28 : 48;

    const pageWidth = isMobile
      ? binderWidth - MOBILE_PAGE_PADDING
      : isEditingMode
      ? binderWidth - ACTUAL_HORIZONTAL_PADDING
      : (binderWidth - SPINE_WIDTH) / 2 - ACTUAL_HORIZONTAL_PADDING;
    const pageHeight =
      binderHeight - (isMobile ? MOBILE_PAGE_PADDING : ACTUAL_VERTICAL_PADDING);

    // Dynamic gap calculation
    const gap = isMobile ? 0 : 6; // Fixed 6px gap for desktop

    // Calculate card dimensions based on available space
    const totalGapWidth = (columns - 1) * gap;
    const totalGapHeight = (rows - 1) * gap;

    // No additional buffer needed since we're using real padding values
    const availableCardWidth = pageWidth - totalGapWidth;
    const availableCardHeight = pageHeight - totalGapHeight;

    // Calculate card size by width constraint
    const cardWidthByWidth = availableCardWidth / columns;
    const cardHeightByWidth = cardWidthByWidth * CARD_ASPECT_RATIO;

    // Calculate card size by height constraint
    const cardHeightByHeight = availableCardHeight / rows;
    const cardWidthByHeight = cardHeightByHeight / CARD_ASPECT_RATIO;

    // Use the smaller option (what fits better) with additional safety margin
    let cardWidth, cardHeight;
    if (cardHeightByWidth * rows + totalGapHeight <= availableCardHeight) {
      cardWidth = cardWidthByWidth;
      cardHeight = cardHeightByWidth;
    } else {
      cardWidth = cardWidthByHeight;
      cardHeight = cardHeightByHeight;
    }

    // Apply a small reduction to ensure cards fit comfortably
    cardWidth = cardWidth * 0.96; // 4% reduction for safety
    cardHeight = cardHeight * 0.96; // 4% reduction for safety

    // Ensure minimum sizes for usability
    cardWidth = Math.max(cardWidth, 30);
    cardHeight = Math.max(cardHeight, 42);

    // Final binder dimensions
    let finalBinderWidth, finalBinderHeight;

    if (isMobile) {
      // Mobile: Keep the desired width, don't recalculate
      finalBinderWidth = binderWidth;
      finalBinderHeight = binderHeight;
    } else {
      // Desktop: Recalculate to prevent empty space using real padding
      const actualPageWidth =
        columns * cardWidth + totalGapWidth + ACTUAL_HORIZONTAL_PADDING;
      const actualPageHeight =
        rows * cardHeight + totalGapHeight + ACTUAL_VERTICAL_PADDING;

      if (isEditingMode) {
        // For single page view, we don't multiply by 2 and don't add SPINE_WIDTH
        finalBinderWidth = actualPageWidth;
        finalBinderHeight = actualPageHeight;
      } else {
        // For dual page view
        finalBinderWidth = actualPageWidth * 2 + SPINE_WIDTH;
        finalBinderHeight = actualPageHeight;
      }
    }

    return {
      binderWidth: finalBinderWidth,
      binderHeight: finalBinderHeight,
      cardWidth,
      cardHeight,
      gap,
      isMobile,
      showSinglePage: isMobile || isEditingMode, // Force single page in editing mode
    };
  }, [rows, columns, windowSize.width, windowSize.height, isEditingMode]);
};

/**
 * Carpeta que cabe EXACTO en un área medida (la de /lists/[id]): la carta más grande posible con su
 * proporción real (1.4), limitada por el ancho Y por el alto, sin la proporción fija del binder
 * (con 4 columnas esa proporción dejaba la carpeta chica y media pantalla vacía). Cada casilla mide
 * la carta + su borde: nada se estira.
 *
 * UNA sola fuente: estos números son los que pintan BookFlipContainer (px-5 / py-2, página = binderWidth − 8),
 * CardGrid (border-2) y FolderPage (su padding sale de `pagePadding`, no de una clase). Si se cambia allá, aquí.
 */
export const FOLDER_FIT = {
  CARD_RATIO: 1.4,
  CELL_BORDER: 4, // CardGrid: border-2 por casilla
  DESKTOP_GAP: 6,
  DESKTOP_PAGE_PAD: 48, // FolderPage: 24 px por lado (dimensions.pagePadding)
  MOBILE_PAGE_PAD: 8, // FolderPage: 4 px por lado (dimensions.pagePadding)
  SPINE: 8, // BookFlipContainer: binderWidth - 8 entre las dos páginas
  MOBILE_PAGE_TRIM: 8, // BookFlipContainer (una página): página = binderWidth - 8
  DESKTOP_WRAP_X: 40, // BookFlipContainer: px-5
  WRAP_Y: 16, // BookFlipContainer: py-2
  DESKTOP_ARROWS: 32, // flechas (-left-8/-right-8, 56 px): lo que salen del marco, por los dos lados
  /** Dos páginas solo si sus cartas miden al menos esto de las de una página (dueño 2026-12-22: «que se vea mejor en
   *  todas partes»). Laptop/iPad horizontal ≈ 0.88–0.91 → dos páginas; iPad vertical ≈ 0.4 → una página grande. */
  TWO_PAGES_MIN_RATIO: 0.8,
  /** Tablet/escritorio con UNA página: la barra de páginas de abajo (FolderSaleBar: py-2 + botón h-11 + borde). */
  SINGLE_NAV_BAR_H: 61,
} as const;

// Nunca menos que esto: react-pageflip truena con anchos/altos de 0 o negativos («Invalid width or height»).
const MIN_CARD_W = 24;

/** Una página (celular, tablet en vertical, ventana angosta). */
function fitOnePage(r: number, c: number, area: { width: number; height: number }, phone: boolean): FolderDimensions {
  const F = FOLDER_FIT;
  const maxBinderW = Math.max(0, area.width);
  const maxBinderH = Math.max(0, area.height - F.WRAP_Y);
  const byWidth = (maxBinderW - F.MOBILE_PAGE_TRIM - F.MOBILE_PAGE_PAD) / c - F.CELL_BORDER;
  const byHeight = ((maxBinderH - F.MOBILE_PAGE_PAD) / r - F.CELL_BORDER) / F.CARD_RATIO;
  const cardWidth = Math.max(MIN_CARD_W, Math.floor(Math.min(byWidth, byHeight)));
  const cardHeight = Math.floor(cardWidth * F.CARD_RATIO);
  return {
    binderWidth: c * (cardWidth + F.CELL_BORDER) + F.MOBILE_PAGE_PAD + F.MOBILE_PAGE_TRIM,
    binderHeight: r * (cardHeight + F.CELL_BORDER) + F.MOBILE_PAGE_PAD,
    cardWidth,
    cardHeight,
    gap: 0,
    isMobile: phone,
    showSinglePage: true,
    pagePadding: F.MOBILE_PAGE_PAD / 2,
  };
}

/** Dos páginas lado a lado (escritorio, iPad horizontal). */
function fitTwoPages(r: number, c: number, area: { width: number; height: number }): FolderDimensions {
  const F = FOLDER_FIT;
  const gap = F.DESKTOP_GAP;
  const maxBinderW = Math.max(0, area.width - F.DESKTOP_WRAP_X - F.DESKTOP_ARROWS);
  const maxBinderH = Math.max(0, area.height - F.WRAP_Y);
  const pageInnerW = (maxBinderW - F.SPINE) / 2 - F.DESKTOP_PAGE_PAD;
  const pageInnerH = maxBinderH - F.DESKTOP_PAGE_PAD;
  const byWidth = (pageInnerW - (c - 1) * gap) / c - F.CELL_BORDER;
  const byHeight = ((pageInnerH - (r - 1) * gap) / r - F.CELL_BORDER) / F.CARD_RATIO;
  const cardWidth = Math.max(MIN_CARD_W, Math.floor(Math.min(byWidth, byHeight)));
  const cardHeight = Math.floor(cardWidth * F.CARD_RATIO);
  const pageW = c * (cardWidth + F.CELL_BORDER) + (c - 1) * gap + F.DESKTOP_PAGE_PAD;
  const pageH = r * (cardHeight + F.CELL_BORDER) + (r - 1) * gap + F.DESKTOP_PAGE_PAD;
  return {
    binderWidth: pageW * 2 + F.SPINE,
    binderHeight: pageH,
    cardWidth,
    cardHeight,
    gap,
    isMobile: false,
    showSinglePage: false,
    pagePadding: F.DESKTOP_PAGE_PAD / 2,
  };
}

/**
 * `phone` (< 768 px) = siempre una página. Si no, se calculan las dos formas y gana la que deja las cartas más
 * grandes: dos páginas solo si sus cartas miden ≥ TWO_PAGES_MIN_RATIO de las de una (ver el doble vale un poco de
 * tamaño, no la mitad). Antes el corte era fijo a 768 px y en un iPad vertical las cartas salían a menos de la mitad.
 *
 * Fuera del celular, `area` es el alto SIN la barra de páginas (la que sale solo con una página): una página la
 * descuenta y dos no. Así la decisión no cambia al aparecer o irse la barra (si no, iba y venía entre las dos).
 */
export function fitFolderToArea(
  rows: number,
  columns: number,
  area: { width: number; height: number },
  phone: boolean
): FolderDimensions {
  const r = Math.max(1, rows);
  const c = Math.max(1, columns);
  if (phone) return fitOnePage(r, c, area, true);
  const one = fitOnePage(r, c, { width: area.width, height: area.height - FOLDER_FIT.SINGLE_NAV_BAR_H }, false);
  const two = fitTwoPages(r, c, area);
  return two.cardWidth >= one.cardWidth * FOLDER_FIT.TWO_PAGES_MIN_RATIO ? two : one;
}
