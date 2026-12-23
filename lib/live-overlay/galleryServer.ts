import { randomUUID } from "node:crypto";
import { updateLiveOverlayScene } from "@/lib/live-overlay/store";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import {
  GALLERY_CORNERS,
  GALLERY_INTERVAL_MAX,
  GALLERY_INTERVAL_MIN,
  GALLERY_MAX,
  GALLERY_OFFSET_MAX,
  GALLERY_SCENE_ID,
  GALLERY_SHAPES,
  GALLERY_SIZE_MAX,
  GALLERY_SIZE_MIN,
  cleanImageUrl,
  cleanUsername,
  galleryFrame,
  normalizeGallery,
  startedAtFor,
  type GalleryCorner,
  type GalleryItem,
  type GalleryShape,
  type GalleryState,
} from "@/lib/live-overlay/gallery";

/**
 * Carrusel de fotos (servidor). Reglas en lib/live-overlay/gallery.ts. Vive en la escena "gallery" del overlay:
 * `props` = GalleryState, `visible` = en pantalla, `triggeredAt` = cuándo apareció (su entrada se anima una vez).
 */

export class GalleryError extends Error {
  readonly status = 400;
  constructor(message: string) {
    super(message);
    this.name = "GalleryError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const newId = () => randomUUID().slice(0, 10);

function updateGallery(token: string, mutate: (game: GalleryState, scene: { visible: boolean }) => void) {
  return updateLiveOverlayScene(token, GALLERY_SCENE_ID, (existing) => {
    const gallery = normalizeGallery(existing?.props);
    const wasVisible = existing?.visible === true;
    const view = { visible: wasVisible };
    mutate(gallery, view);
    const scene: LiveOverlayScene = {
      id: GALLERY_SCENE_ID,
      type: "gallery",
      z: 25,
      visible: view.visible,
      props: gallery as unknown as Record<string, unknown>,
      triggeredAt: view.visible && !wasVisible ? new Date().toISOString() : (existing?.triggeredAt ?? null),
      ttlMs: null,
    };
    return scene;
  });
}

const intIn = (v: unknown, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : null;
};

export function setGalleryVisible(token: string, visible: boolean | "toggle") {
  return updateGallery(token, (gallery, view) => {
    view.visible = visible === "toggle" ? !view.visible : visible;
    // Al mostrarlo arranca por la primera foto.
    if (view.visible && gallery.items.length) gallery.startedAt = new Date().toISOString();
  });
}

export function setGallerySettings(token: string, patch: Record<string, unknown>) {
  return updateGallery(token, (gallery) => {
    if (GALLERY_CORNERS.some((c) => c.id === patch.corner)) gallery.corner = patch.corner as GalleryCorner;
    if (GALLERY_SHAPES.some((s) => s.id === patch.shape)) gallery.shape = patch.shape as GalleryShape;
    const size = intIn(patch.size, GALLERY_SIZE_MIN, GALLERY_SIZE_MAX);
    if (size != null) gallery.size = size;
    const offsetX = intIn(patch.offsetX, 0, GALLERY_OFFSET_MAX);
    if (offsetX != null) gallery.offsetX = offsetX;
    const offsetY = intIn(patch.offsetY, 0, GALLERY_OFFSET_MAX);
    if (offsetY != null) gallery.offsetY = offsetY;
    if (typeof patch.showLabel === "boolean") gallery.showLabel = patch.showLabel;
    const interval = intIn(patch.intervalSec, GALLERY_INTERVAL_MIN, GALLERY_INTERVAL_MAX);
    if (interval != null && interval !== gallery.intervalSec) {
      // Cambiar el ritmo no brinca de foto: la que está se queda y de ahí sigue.
      const { index } = galleryFrame(gallery, Date.now());
      gallery.intervalSec = interval;
      if (index >= 0) gallery.startedAt = startedAtFor(index, interval, Date.now());
    }
  });
}

/** Reemplaza la lista (el panel manda la lista completa: subir, quitar, ordenar, poner el @). */
export function setGalleryItems(token: string, raw: unknown) {
  if (!Array.isArray(raw)) throw new GalleryError("Lista de fotos inválida");
  if (raw.length > GALLERY_MAX) throw new GalleryError(`Máximo ${GALLERY_MAX} fotos`);
  return updateGallery(token, (gallery) => {
    const now = Date.now();
    const current = galleryFrame(gallery, now);
    const currentId = current.index >= 0 ? gallery.items[current.index]?.id : null;
    const used = new Set<string>();
    const items: GalleryItem[] = [];
    for (const entry of raw) {
      if (!entry || typeof entry !== "object") continue;
      const r = entry as Record<string, unknown>;
      const url = cleanImageUrl(r.url);
      if (!url) continue;
      let id = typeof r.id === "string" && r.id ? r.id.slice(0, 24) : newId();
      if (used.has(id)) id = newId();
      used.add(id);
      items.push({ id, url, username: cleanUsername(r.username) });
    }
    gallery.items = items;
    // La que se estaba viendo sigue en pantalla aunque cambie su lugar en la lista.
    const keep = currentId ? items.findIndex((i) => i.id === currentId) : -1;
    if (keep >= 0) gallery.startedAt = startedAtFor(keep, gallery.intervalSec, now - current.progress * gallery.intervalSec * 1000);
  });
}

/** «Mostrar esta»: esa foto sale ya y de ahí sigue el orden. */
export function showGalleryItem(token: string, itemId: unknown) {
  return updateGallery(token, (gallery, view) => {
    const index = gallery.items.findIndex((i) => i.id === itemId);
    if (index < 0) throw new GalleryError("Esa foto ya no está");
    gallery.startedAt = startedAtFor(index, gallery.intervalSec, Date.now());
    view.visible = true;
  });
}
