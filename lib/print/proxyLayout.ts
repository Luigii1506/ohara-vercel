/**
 * Geometría de la hoja de proxies (pura, todo en milímetros). La usan la vista previa, el PDF y la hoja de prueba:
 * lo que se ve en pantalla es EXACTAMENTE lo que sale impreso.
 *
 * Idea (petición de un cliente con una Epson ET-8500 por la bandeja trasera, 2026-12-22): cada impresora deja un
 * margen distinto; por la alimentación manual algunas no imprimen la parte de abajo. Se puede mover TODA la cuadrícula
 * (arriba/abajo, izquierda/derecha), cambiar el espacio entre cartas y corregir la escala, y se guarda en el navegador.
 */

export type PaperId = "letter" | "a4";
export type CardSizeId = "standard" | "compact";
export type CutGuides = "none" | "corners" | "lines";

export type ProxyPrintSettings = {
  paper: PaperId;
  cardSize: CardSizeId;
  /** Filas por hoja: 3 (9 cartas) o 2 (6 cartas, para impresoras que necesitan mucho margen). */
  rows: 2 | 3;
  /** Mueve la cuadrícula entera. + = derecha / abajo. */
  offsetX: number;
  offsetY: number;
  /** Espacio entre cartas. */
  gap: number;
  /** Corrección de escala (%), por si la impresora achica o agranda un poco. */
  scale: number;
  guides: CutGuides;
};

export const PAPERS: Record<PaperId, { label: string; labelEn: string; detail: string; width: number; height: number }> = {
  letter: { label: "Carta", labelEn: "Letter", detail: "216 × 279 mm", width: 215.9, height: 279.4 },
  a4: { label: "A4", labelEn: "A4", detail: "210 × 297 mm", width: 210, height: 297 },
};

export const CARD_SIZES: Record<CardSizeId, { label: string; labelEn: string; detail: string; width: number; height: number }> = {
  // Tamaño oficial de las cartas de One Piece (caben en las mismas micas que las originales).
  standard: { label: "Tamaño real", labelEn: "Actual size", detail: "63 × 88 mm", width: 63, height: 88 },
  // El que usaba Ohara antes del 2026-12-22: un poco más chica, entra en micas con la carta original.
  compact: { label: "Compacta", labelEn: "Compact", detail: "62 × 87 mm", width: 62, height: 87 },
};

export const COLUMNS = 3;

export const DEFAULT_PRINT_SETTINGS: ProxyPrintSettings = {
  paper: "letter",
  cardSize: "standard",
  rows: 3,
  offsetX: 0,
  offsetY: 0,
  gap: 0,
  scale: 100,
  guides: "corners",
};

export const LIMITS = {
  offset: 40,
  gap: { min: 0, max: 6 },
  scale: { min: 90, max: 110 },
} as const;

/** Debajo de esto, muchas impresoras de casa ya no imprimen (y una carta cortada no sirve). */
export const SAFE_MARGIN_MM = 3;

const round = (value: number, step: number) => Math.round(value / step) * step;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Limpia lo que venga del navegador (versiones viejas, valores a mano). */
export function sanitizeSettings(raw: Partial<ProxyPrintSettings> | null | undefined): ProxyPrintSettings {
  const value = { ...DEFAULT_PRINT_SETTINGS, ...(raw ?? {}) };
  const num = (input: unknown, fallback: number) => (typeof input === "number" && Number.isFinite(input) ? input : fallback);
  return {
    paper: value.paper in PAPERS ? value.paper : DEFAULT_PRINT_SETTINGS.paper,
    cardSize: value.cardSize in CARD_SIZES ? value.cardSize : DEFAULT_PRINT_SETTINGS.cardSize,
    rows: value.rows === 2 ? 2 : 3,
    offsetX: clamp(round(num(value.offsetX, 0), 0.5), -LIMITS.offset, LIMITS.offset),
    offsetY: clamp(round(num(value.offsetY, 0), 0.5), -LIMITS.offset, LIMITS.offset),
    gap: clamp(round(num(value.gap, 0), 0.5), LIMITS.gap.min, LIMITS.gap.max),
    scale: clamp(round(num(value.scale, 100), 0.1), LIMITS.scale.min, LIMITS.scale.max),
    guides: (["none", "corners", "lines"] as const).includes(value.guides) ? value.guides : "corners",
  };
}

export type SlotRect = { x: number; y: number; width: number; height: number };

export type SheetLayout = {
  page: { width: number; height: number };
  card: { width: number; height: number };
  gap: number;
  columns: number;
  rows: number;
  perPage: number;
  /** Cuadrícula completa (sin escala de la impresora: la escala se aplica a las medidas de cada carta). */
  grid: SlotRect;
  slots: SlotRect[];
  /** Blanco que queda a cada lado de la cuadrícula (negativo = se sale de la hoja). */
  margins: { top: number; bottom: number; left: number; right: number };
  /** Cuánto se puede mover sin salirse de la hoja (para los botones). */
  range: { minX: number; maxX: number; minY: number; maxY: number };
  /** Lo que conviene avisar. */
  issues: { offPage: boolean; tight: Array<"top" | "bottom" | "left" | "right"> };
};

export function computeSheetLayout(input: ProxyPrintSettings): SheetLayout {
  const settings = sanitizeSettings(input);
  const paper = PAPERS[settings.paper];
  const factor = settings.scale / 100;
  const card = {
    width: CARD_SIZES[settings.cardSize].width * factor,
    height: CARD_SIZES[settings.cardSize].height * factor,
  };
  const gap = settings.gap;
  const columns = COLUMNS;
  const rows = settings.rows;
  const gridWidth = columns * card.width + (columns - 1) * gap;
  const gridHeight = rows * card.height + (rows - 1) * gap;

  // Centrada en la hoja y luego movida por la persona.
  const x = (paper.width - gridWidth) / 2 + settings.offsetX;
  const y = (paper.height - gridHeight) / 2 + settings.offsetY;

  const slots: SlotRect[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      slots.push({
        x: x + col * (card.width + gap),
        y: y + row * (card.height + gap),
        width: card.width,
        height: card.height,
      });
    }
  }

  const margins = {
    top: y,
    bottom: paper.height - (y + gridHeight),
    left: x,
    right: paper.width - (x + gridWidth),
  };
  const halfFreeX = (paper.width - gridWidth) / 2;
  const halfFreeY = (paper.height - gridHeight) / 2;
  const tight = (Object.keys(margins) as Array<keyof typeof margins>).filter(
    (side) => margins[side] < SAFE_MARGIN_MM - 0.01,
  );

  return {
    page: { width: paper.width, height: paper.height },
    card,
    gap,
    columns,
    rows,
    perPage: columns * rows,
    grid: { x, y, width: gridWidth, height: gridHeight },
    slots,
    margins,
    range: { minX: -halfFreeX, maxX: halfFreeX, minY: -halfFreeY, maxY: halfFreeY },
    issues: { offPage: Object.values(margins).some((m) => m < -0.01), tight },
  };
}

/** Las líneas de corte: van FUERA de las cartas (en el margen) para no ensuciar el arte. */
export type GuideSegment = { x1: number; y1: number; x2: number; y2: number };

export function cutGuideSegments(layout: SheetLayout, guides: CutGuides): GuideSegment[] {
  if (guides === "none") return [];
  const { grid, page, card, gap, columns, rows } = layout;
  const xs: number[] = [];
  for (let col = 0; col < columns; col += 1) {
    const left = grid.x + col * (card.width + gap);
    xs.push(left, left + card.width);
  }
  const ys: number[] = [];
  for (let row = 0; row < rows; row += 1) {
    const top = grid.y + row * (card.height + gap);
    ys.push(top, top + card.height);
  }
  const uniq = (values: number[]) =>
    values.filter((value, index) => values.findIndex((other) => Math.abs(other - value) < 0.05) === index);

  const segments: GuideSegment[] = [];
  const outside = 1; // 1 mm de aire entre la carta y la línea
  const top = grid.y;
  const bottom = grid.y + grid.height;
  const left = grid.x;
  const right = grid.x + grid.width;
  const markLength = guides === "corners" ? 5 : Infinity;

  for (const x of uniq(xs)) {
    // arriba y abajo de la cuadrícula, verticales
    segments.push({ x1: x, y1: Math.max(0, top - outside - markLength), x2: x, y2: top - outside });
    segments.push({ x1: x, y1: bottom + outside, x2: x, y2: Math.min(page.height, bottom + outside + markLength) });
  }
  for (const y of uniq(ys)) {
    segments.push({ x1: Math.max(0, left - outside - markLength), y1: y, x2: left - outside, y2: y });
    segments.push({ x1: right + outside, y1: y, x2: Math.min(page.width, right + outside + markLength), y2: y });
  }
  // Solo lo que cae dentro de la hoja y tiene largo.
  return segments.filter(
    (s) => Math.abs(s.x2 - s.x1) + Math.abs(s.y2 - s.y1) > 0.5 && s.x1 >= 0 && s.y1 >= 0 && s.x2 <= page.width && s.y2 <= page.height,
  );
}

export function sheetsFor(totalCards: number, perPage: number): number {
  return totalCards > 0 ? Math.ceil(totalCards / perPage) : 0;
}

/** «4.5 mm» con coma o punto según el navegador; sin «-0». */
export function formatMm(value: number, locale = "es-MX"): string {
  const rounded = Math.round(value * 10) / 10;
  return `${(Object.is(rounded, -0) ? 0 : rounded).toLocaleString(locale, { maximumFractionDigits: 1 })} mm`;
}
