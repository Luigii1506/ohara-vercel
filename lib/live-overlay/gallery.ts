/**
 * Carrusel de fotos (Live Desk → Efectos; dueño 2026-12-22): fotos con el @ de quien sale, en una esquina del overlay,
 * pasando solas una por una. El dueño elige la esquina, el tamaño, la forma y cada cuánto cambia. No respeta la zona
 * segura (decisión del dueño): va donde él diga, con la separación que él diga.
 *
 * Vive como la escena "gallery" de `LiveOverlayState.scenes` (sin columna nueva): `props` = este estado, `visible` = en
 * pantalla. Qué foto toca sale de la HORA del servidor (`startedAt` + intervalo): todas las pantallas van igual y pasar
 * de foto no escribe nada. Puro: lo usan el servidor, el panel y el overlay.
 */

export const GALLERY_SCENE_ID = "gallery";
export const GALLERY_MAX = 150;
export const GALLERY_USERNAME_MAX = 30;

/** Lienzo del overlay (px). */
export const OVERLAY_W = 710;
export const OVERLAY_H = 1265;

export const GALLERY_SIZE_MIN = 120;
export const GALLERY_SIZE_MAX = 480;
export const GALLERY_SIZES = [
  { label: "Chica", px: 170 },
  { label: "Mediana", px: 230 },
  { label: "Grande", px: 300 },
  { label: "Enorme", px: 380 },
] as const;

export const GALLERY_INTERVALS = [4, 6, 8, 12, 20] as const;
export const GALLERY_INTERVAL_MIN = 3;
export const GALLERY_INTERVAL_MAX = 60;
export const GALLERY_OFFSET_MAX = 400;

export type GalleryCorner = "tl" | "tr" | "bl" | "br";
export const GALLERY_CORNERS: { id: GalleryCorner; label: string }[] = [
  { id: "tl", label: "Arriba a la izquierda" },
  { id: "tr", label: "Arriba a la derecha" },
  { id: "bl", label: "Abajo a la izquierda" },
  { id: "br", label: "Abajo a la derecha" },
];

export type GalleryShape = "square" | "portrait" | "landscape";
export const GALLERY_SHAPES: { id: GalleryShape; label: string; ratio: number }[] = [
  { id: "square", label: "Cuadrada", ratio: 1 },
  { id: "portrait", label: "Vertical", ratio: 5 / 4 },
  { id: "landscape", label: "Horizontal", ratio: 9 / 16 },
];
/** Alto / ancho de la foto. */
export const shapeRatio = (shape: GalleryShape) => GALLERY_SHAPES.find((s) => s.id === shape)?.ratio ?? 1;

export type GalleryItem = { id: string; url: string; username: string };

export type GalleryState = {
  items: GalleryItem[];
  corner: GalleryCorner;
  /** Ancho de la tarjeta en px del overlay. */
  size: number;
  shape: GalleryShape;
  intervalSec: number;
  /** Separación de la orilla (px del overlay): de lado y de arriba/abajo. */
  offsetX: number;
  offsetY: number;
  showLabel: boolean;
  /** Desde cuándo cuenta la rotación (hora del servidor). «Mostrar esta» la mueve. */
  startedAt: string;
};

export type LiveOverlayGallery = GalleryState & { visible: boolean; shownAt: string | null };

export const createDefaultGallery = (): GalleryState => ({
  items: [],
  corner: "tr",
  size: 230,
  shape: "portrait",
  intervalSec: 6,
  offsetX: 24,
  offsetY: 24,
  showLabel: true,
  startedAt: new Date(0).toISOString(),
});

const clamp = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};

export const cleanUsername = (raw: unknown) =>
  String(raw ?? "")
    .replace(/^\s*@+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, GALLERY_USERNAME_MAX);

/** Solo links https (o del mismo sitio). */
export const cleanImageUrl = (raw: unknown) => {
  const url = String(raw ?? "").trim();
  if (url.startsWith("/") && !url.startsWith("//")) return url.slice(0, 600);
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.toString().slice(0, 600) : null;
  } catch {
    return null;
  }
};

export function normalizeGalleryItems(raw: unknown): GalleryItem[] {
  const items: GalleryItem[] = [];
  const used = new Set<string>();
  const list: unknown[] = Array.isArray(raw) ? raw : [];
  for (let i = 0; i < list.length; i += 1) {
    const entry = list[i];
    if (!entry || typeof entry !== "object") continue;
    const r = entry as Record<string, unknown>;
    const url = cleanImageUrl(r.url);
    if (!url) continue;
    let id = typeof r.id === "string" && r.id ? r.id.slice(0, 24) : `g${i + 1}`;
    if (used.has(id)) id = `${id}-${i}`;
    used.add(id);
    items.push({ id, url, username: cleanUsername(r.username) });
    if (items.length >= GALLERY_MAX) break;
  }
  return items;
}

export function normalizeGallery(raw: unknown): GalleryState {
  const base = createDefaultGallery();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;
  return {
    items: normalizeGalleryItems(r.items),
    corner: GALLERY_CORNERS.some((c) => c.id === r.corner) ? (r.corner as GalleryCorner) : base.corner,
    size: clamp(r.size, GALLERY_SIZE_MIN, GALLERY_SIZE_MAX, base.size),
    shape: GALLERY_SHAPES.some((s) => s.id === r.shape) ? (r.shape as GalleryShape) : base.shape,
    intervalSec: clamp(r.intervalSec, GALLERY_INTERVAL_MIN, GALLERY_INTERVAL_MAX, base.intervalSec),
    offsetX: clamp(r.offsetX, 0, GALLERY_OFFSET_MAX, base.offsetX),
    offsetY: clamp(r.offsetY, 0, GALLERY_OFFSET_MAX, base.offsetY),
    showLabel: r.showLabel !== false,
    startedAt: typeof r.startedAt === "string" && Number.isFinite(Date.parse(r.startedAt)) ? r.startedAt : base.startedAt,
  };
}

export function normalizeGallerySnapshot(raw: unknown): LiveOverlayGallery | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  return { ...normalizeGallery(raw), visible: r.visible === true, shownAt: typeof r.shownAt === "string" ? r.shownAt : null };
}

/** Qué foto toca ahora, cuántas vueltas lleva (para animar cada cambio) y qué tanto lleva mostrada (0–1). */
export function galleryFrame(state: Pick<GalleryState, "items" | "intervalSec" | "startedAt">, now: number) {
  const count = state.items.length;
  if (!count) return { index: -1, cycle: 0, progress: 0 };
  const period = state.intervalSec * 1000;
  const elapsed = Math.max(0, now - Date.parse(state.startedAt));
  const cycle = Math.floor(elapsed / period);
  return { index: cycle % count, cycle, progress: (elapsed % period) / period };
}

/** `startedAt` para que la foto `index` salga JUSTO ahora (y de ahí siga el orden). */
export const startedAtFor = (index: number, intervalSec: number, now: number) => new Date(now - index * intervalSec * 1000).toISOString();

/** Lugar de la tarjeta en el lienzo (px), según la esquina y la separación. */
export function galleryBox(state: Pick<GalleryState, "corner" | "size" | "shape" | "offsetX" | "offsetY" | "showLabel">) {
  const BORDER = 4;
  const width = state.size; // ancho TOTAL de la tarjeta (con borde)
  const pad = Math.max(6, Math.round(width * 0.035));
  const imageW = width - pad * 2 - BORDER * 2;
  const imageH = Math.round(imageW * shapeRatio(state.shape));
  const labelH = state.showLabel ? Math.round(Math.max(26, width * 0.13)) : 0;
  const height = imageH + pad * 2 + (labelH ? Math.round(labelH * 0.55) : 0) + BORDER * 2;
  const left = state.corner === "tl" || state.corner === "bl" ? state.offsetX : OVERLAY_W - state.offsetX - width;
  const top = state.corner === "tl" || state.corner === "tr" ? state.offsetY : OVERLAY_H - state.offsetY - height;
  return { left, top, width, height, imageH, pad, labelH };
}
