"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createStore, del, entries, set, type UseStore } from "idb-keyval";

/**
 * «Usar mi imagen» en /proxies (dueño 2026-12-22, pedido de un cliente que mejora las imágenes con upscale): cada
 * persona puede poner SU imagen a una carta de su hoja. NUNCA se sube a Ohara: vive solo en este navegador
 * (IndexedDB) y es temporal: se borra al quitar la carta de la hoja (o cambiarle el arte), con «Quitar mi imagen» o
 * sola a los 30 días.
 *
 * Al guardarla se recorta a la forma de la carta (63×88) y se deja en máx. 1488 px de ancho (600 ppp a tamaño real):
 * así una imagen mejorada se imprime con todo su detalle y no llena el navegador.
 */

export const CUSTOM_ART_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** 600 ppp a 63×88 mm. */
export const CUSTOM_ART_MAX_WIDTH = 1488;
/** 300 ppp: menos que esto se ve igual o peor que nuestra imagen. */
export const CUSTOM_ART_GOOD_WIDTH = 744;
const MAX_FILE_BYTES = 40 * 1024 * 1024;
const CARD_RATIO = 88 / 63;

type StoredArt = {
  blob: Blob;
  width: number;
  height: number;
  /** Tamaño de la imagen que subió (antes de recortar). */
  sourceWidth: number;
  sourceHeight: number;
  fileName: string;
  addedAt: number;
};

export type CustomArt = Omit<StoredArt, "blob"> & {
  /** Cambia con cada imagen nueva (para la caché del PDF). */
  id: string;
  /** `blob:` de este navegador. */
  url: string;
  /** Más chica que 300 ppp. */
  lowRes: boolean;
};

export type CustomArtError = "type" | "size" | "decode";

let idb: UseStore | null = null;
const db = () => (idb ??= createStore("ohara-proxy-art", "art"));

const EMPTY = new Map<number, CustomArt>();
let arts = new Map<number, CustomArt>();
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  arts = new Map(arts);
  listeners.forEach((listener) => listener());
}

function toArt(cardId: number, stored: StoredArt): CustomArt {
  const { blob, ...rest } = stored;
  return {
    ...rest,
    id: `${cardId}-${stored.addedAt}`,
    url: URL.createObjectURL(blob),
    lowRes: stored.width < CUSTOM_ART_GOOD_WIDTH,
  };
}

function drop(cardId: number) {
  const current = arts.get(cardId);
  if (!current) return false;
  URL.revokeObjectURL(current.url);
  arts.delete(cardId);
  return true;
}

/** Lee lo guardado (una vez) y borra lo que ya pasó de 30 días. */
function ensureLoaded(): Promise<void> {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") return Promise.resolve();
  loading ??= (async () => {
    try {
      const now = Date.now();
      for (const [key, value] of await entries<IDBValidKey, StoredArt>(db())) {
        const cardId = Number(key);
        if (!value?.blob || !Number.isFinite(cardId) || now - value.addedAt > CUSTOM_ART_TTL_MS) {
          await del(key, db()).catch(() => undefined);
          continue;
        }
        if (!arts.has(cardId)) arts.set(cardId, toArt(cardId, value));
      }
      emit();
    } catch {
      /* modo privado sin IndexedDB: simplemente no hay imágenes propias */
    }
  })();
  return loading;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void ensureLoaded();
  return () => listeners.delete(listener);
}

/** Todas las imágenes propias de la persona (cardId → imagen). */
export function useCustomArts(): Map<number, CustomArt> {
  return useSyncExternalStore(
    subscribe,
    () => arts,
    () => EMPTY,
  );
}

export function useCustomArt(cardId: number | null | undefined): CustomArt | null {
  const all = useCustomArts();
  return cardId == null ? null : (all.get(cardId) ?? null);
}

function decode(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode"));
    };
    img.src = url;
  });
}

/**
 * Guarda la imagen de la persona para esa carta (reemplaza la anterior). Recorta al centro a la forma de la carta
 * (una imagen de carta ya trae esa forma: no se corta nada) y la deja en máx. 1488 px de ancho.
 */
export async function saveCustomArt(
  cardId: number,
  file: File,
): Promise<{ ok: true; art: CustomArt } | { ok: false; error: CustomArtError }> {
  if (!file.type.startsWith("image/")) return { ok: false, error: "type" };
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: "size" };

  let img: HTMLImageElement;
  try {
    img = await decode(file);
  } catch {
    return { ok: false, error: "decode" };
  }
  const sourceWidth = img.naturalWidth;
  const sourceHeight = img.naturalHeight;
  if (!sourceWidth || !sourceHeight) return { ok: false, error: "decode" };

  // Recorte al centro con la forma de la carta.
  let cropW = sourceWidth;
  let cropH = Math.round(sourceWidth * CARD_RATIO);
  if (cropH > sourceHeight) {
    cropH = sourceHeight;
    cropW = Math.round(sourceHeight / CARD_RATIO);
  }
  const cropX = Math.round((sourceWidth - cropW) / 2);
  const cropY = Math.round((sourceHeight - cropH) / 2);
  const width = Math.min(CUSTOM_ART_MAX_WIDTH, cropW);
  const height = Math.round(width * CARD_RATIO);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { ok: false, error: "decode" };
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) return { ok: false, error: "decode" };

  const stored: StoredArt = {
    blob,
    width,
    height,
    sourceWidth,
    sourceHeight,
    fileName: file.name,
    addedAt: Date.now(),
  };
  await ensureLoaded();
  try {
    await set(cardId, stored, db());
  } catch {
    /* sin IndexedDB (modo privado viejo): vale solo mientras la pestaña siga abierta */
  }
  drop(cardId);
  const art = toArt(cardId, stored);
  arts.set(cardId, art);
  emit();
  return { ok: true, art };
}

export async function removeCustomArt(cardId: number): Promise<void> {
  await ensureLoaded();
  await del(cardId, db()).catch(() => undefined);
  if (drop(cardId)) emit();
}

/** Borra las imágenes de cartas que ya no están en la hoja (la quitaste o le cambiaste el arte). */
export async function pruneCustomArts(keep: Set<number>): Promise<void> {
  await ensureLoaded();
  let changed = false;
  for (const cardId of Array.from(arts.keys())) {
    if (keep.has(cardId)) continue;
    await del(cardId, db()).catch(() => undefined);
    changed = drop(cardId) || changed;
  }
  if (changed) emit();
}

/** La hoja cambió: lo que ya no está en ella deja de tener imagen propia. Espera a que la hoja se haya leído. */
export function usePruneCustomArts(cardIds: number[], ready: boolean) {
  const key = Array.from(new Set(cardIds)).sort((a, b) => a - b).join(",");
  useEffect(() => {
    if (!ready) return;
    void pruneCustomArts(new Set(key ? key.split(",").map(Number) : []));
  }, [key, ready]);
}

/** Baja la imagen de una carta (la original, sin achicar) con su nombre de archivo. */
export async function downloadCardImage(src: string, fallbackName: string): Promise<boolean> {
  const fileName = (() => {
    try {
      const last = new URL(src, window.location.origin).pathname.split("/").pop() ?? "";
      return /\.[a-z0-9]{3,4}$/i.test(last) ? decodeURIComponent(last) : `${fallbackName}.webp`;
    } catch {
      return `${fallbackName}.webp`;
    }
  })();
  const fetchBlob = async (url: string) => {
    const response = await fetch(url, { mode: "cors" });
    if (!response.ok) throw new Error(String(response.status));
    return response.blob();
  };
  try {
    // Dominios viejos sin CORS pasan por nuestro proxy de imágenes (el mismo que usa el PDF).
    const blob = await fetchBlob(src).catch(() => fetchBlob(`/api/proxy-image?url=${encodeURIComponent(src)}`));
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  } catch {
    // Sin CORS: se abre en otra pestaña (clic derecho → Guardar).
    window.open(src, "_blank", "noopener");
    return false;
  }
}
