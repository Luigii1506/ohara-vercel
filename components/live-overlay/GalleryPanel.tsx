"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, FolderOpen, ImagePlus, Link2, Loader2, Play, Shuffle, Trash2, Upload, X } from "lucide-react";
import type { CounterActionResult } from "@/components/live-overlay/LiveCountersManager";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import {
  GALLERY_CORNERS,
  GALLERY_INTERVALS,
  GALLERY_MAX,
  GALLERY_OFFSET_MAX,
  GALLERY_SHAPES,
  GALLERY_SIZES,
  GALLERY_SIZE_MAX,
  GALLERY_SIZE_MIN,
  OVERLAY_H,
  OVERLAY_W,
  cleanImageUrl,
  cleanUsername,
  createDefaultGallery,
  galleryBox,
  type GalleryCorner,
  type GalleryItem,
  type GalleryShape,
  type GalleryState,
} from "@/lib/live-overlay/gallery";
import {
  GALLERY_AT_SOURCES,
  GALLERY_SCAN_LIMIT,
  GALLERY_UPLOAD_PARALLEL,
  comparePaths,
  isHeic,
  isPhotoFile,
  photoKey,
  usernameForPath,
  type GalleryAtSource,
} from "@/lib/live-overlay/galleryUpload";
import { GalleryCard, GalleryKeyframes, galleryFromScenes, useGalleryCycle } from "@/components/live-overlay/scenes/Gallery";
import { StudioBadge, StudioBanner, StudioButton, StudioCard, StudioIconButton, StudioInput, StudioSegmented } from "@/components/studio/ui";
import { cn } from "@/lib/utils";

/**
 * Carrusel de fotos (Live Desk → Efectos; dueño 2026-12-22): sube fotos (o pega su link), ponle a cada una el @ de quien
 * sale y elige esquina, tamaño, forma y cada cuánto cambia. Va donde digas (no respeta la zona segura). Todo se guarda solo.
 */

type RunAction = (payload: Record<string, unknown>, loadingKey: string) => Promise<CounterActionResult>;

const SAVE_DELAY_MS = 600;
const PREVIEW_W = 190;
const MAX_SIDE = 1080;

let seq = 0;
const localId = () => `p${Date.now().toString(36)}${(seq += 1)}`;

const R2_LOCAL_ERROR = "R2 rechazó la subida (en localhost no se puede: súbelas desde oharatcg.com o pega un link)";
const MEMORY_KEY = "ohara-gallery-uploaded";
const MEMORY_MAX = 600;
const AT_SOURCE_KEY = "ohara-gallery-at-source";

/** Una foto elegida con la ruta dentro de lo que se arrastró («Carpeta/sub/foto.jpg»). */
type PickedPhoto = { file: File; path: string };
type UploadRun = { done: number; total: number };
type UploadReport = { added: number; failed: { name: string; reason: string }[]; skipped: number; repeated: number; over: number; notTried: number };

/** Lo que el navegador ya subió (llave del archivo → link), para no subir dos veces la misma foto. */
function readMemory(): Record<string, string> {
  try {
    return JSON.parse(window.localStorage.getItem(MEMORY_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}
function writeMemory(memory: Record<string, string>) {
  try {
    const entries = Object.entries(memory).slice(-MEMORY_MAX);
    window.localStorage.setItem(MEMORY_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* sin espacio: no pasa nada, solo se volvería a subir */
  }
}

/** Achica la foto en el navegador (lado largo 1080 px, WebP; JPG si el navegador no hace WebP). */
async function shrinkImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(isHeic(file.name, file.type) ? "HEIC: Chrome no lo abre (expórtala como JPG o súbela desde Safari)" : "No se pudo abrir la foto");
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const encode = async (type: string, quality: number): Promise<Blob | null> => {
    if (typeof OffscreenCanvas !== "undefined") {
      const canvas = new OffscreenCanvas(w, h);
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
      return canvas.convertToBlob({ type, quality }).catch(() => null);
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
    return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  };
  try {
    let blob = await encode("image/webp", 0.84);
    if (!blob || blob.type !== "image/webp") blob = await encode("image/jpeg", 0.86);
    if (!blob) throw new Error("No se pudo preparar la foto");
    return blob;
  } finally {
    bitmap.close();
  }
}

/** Sube una foto a R2 (link firmado del overlay) y regresa su link público. */
async function uploadPhoto(file: File): Promise<string> {
  const blob = await shrinkImage(file);
  const res = await fetch("/api/admin/live-overlay/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename: `carrusel-${file.name}`, contentType: blob.type }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? "No se pudo firmar la subida");
  const put = await fetch(data.uploadUrl, { method: "PUT", headers: { "Content-Type": blob.type }, body: blob }).catch(() => null);
  if (!put?.ok) throw new Error(R2_LOCAL_ERROR);
  return data.publicUrl as string;
}

/** Todo lo que se soltó: fotos sueltas o carpetas completas (con sus subcarpetas). */
function photosFromDrop(dt: DataTransfer): Promise<PickedPhoto[]> {
  // webkitGetAsEntry SOLO funciona durante el evento: se lee todo antes del primer await.
  const entries = Array.from(dt.items)
    .filter((i) => i.kind === "file")
    .map((i) => i.webkitGetAsEntry?.() ?? null);
  const loose = Array.from(dt.files);
  if (!entries.some(Boolean)) return Promise.resolve(loose.map((file) => ({ file, path: file.name })));
  const out: PickedPhoto[] = [];
  const walk = async (entry: FileSystemEntry): Promise<void> => {
    if (out.length >= GALLERY_SCAN_LIMIT) return;
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
      out.push({ file, path: entry.fullPath.replace(/^\/+/, "") || file.name });
      return;
    }
    if (!entry.isDirectory) return;
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // readEntries da de 100 en 100: se repite hasta que regresa vacío.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
      if (!batch.length) break;
      for (const child of batch) await walk(child).catch(() => undefined);
    }
  };
  return (async () => {
    for (const entry of entries) if (entry) await walk(entry).catch(() => undefined);
    return out;
  })();
}

export default function GalleryPanel({
  scenes,
  runAction,
  actionLoading,
}: {
  scenes: LiveOverlayScene[];
  runAction: RunAction;
  actionLoading: string | null;
}) {
  const live = useMemo(() => galleryFromScenes(scenes), [scenes]);
  const gallery = live ?? { ...createDefaultGallery(), visible: false, shownAt: null };
  const [error, setError] = useState<string | null>(null);

  const act = async (payload: Record<string, unknown>, key: string) => {
    setError(null);
    const result = await runAction(payload, key);
    if (!result.ok) setError(result.error ?? "No se pudo guardar el cambio");
    return result.ok;
  };

  // ── Fotos: se editan aquí y se guardan solas (la lista completa) ──
  const [items, setItems] = useState<GalleryItem[]>(gallery.items);
  /** La lista más nueva (la subida masiva agrega fotos entre renders). */
  const itemsRef = useRef<GalleryItem[]>(gallery.items);
  const dirty = useRef(false);
  const inflight = useRef(0);
  const uploadingRef = useRef(false);
  const timer = useRef<number | null>(null);
  const serverKey = JSON.stringify(gallery.items);
  useEffect(() => {
    if (dirty.current) return;
    const next = JSON.parse(serverKey) as GalleryItem[];
    itemsRef.current = next;
    setItems(next);
  }, [serverKey]);

  const send = async (list: GalleryItem[]) => {
    inflight.current += 1;
    try {
      await act({ action: "gallery_items", items: list.map((i) => ({ ...i, username: cleanUsername(i.username) })) }, "gallery-items");
    } finally {
      inflight.current -= 1;
      // Mientras falte guardar algo, lo que llega del servidor es viejo: no pisa la lista de aquí.
      if (!inflight.current && !timer.current && !uploadingRef.current) dirty.current = false;
    }
  };
  const saveItems = (next: GalleryItem[], now = false) => {
    dirty.current = true;
    itemsRef.current = next;
    setItems(next);
    if (timer.current) window.clearTimeout(timer.current);
    if (now) {
      timer.current = null;
      void send(next);
      return;
    }
    timer.current = window.setTimeout(() => {
      timer.current = null;
      void send(next);
    }, SAVE_DELAY_MS);
  };
  const flush = async () => {
    if (!timer.current) return;
    window.clearTimeout(timer.current);
    timer.current = null;
    await send(itemsRef.current);
  };

  const move = (index: number, dir: -1 | 1) => {
    const to = index + dir;
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    [next[index], next[to]] = [next[to], next[index]];
    saveItems(next, true);
  };

  // ── Subir / pegar link ──
  const fileRef = useRef<HTMLInputElement | null>(null);
  const folderRef = useRef<HTMLInputElement | null>(null);
  const cancelRef = useRef(false);
  const [uploading, setUploading] = useState<UploadRun | null>(null);
  const [report, setReport] = useState<UploadReport | null>(null);
  const [atSource, setAtSourceState] = useState<GalleryAtSource>("none");
  useEffect(() => {
    const saved = window.localStorage.getItem(AT_SOURCE_KEY);
    if (saved === "file" || saved === "folder" || saved === "none") setAtSourceState(saved);
  }, []);
  const setAtSource = (value: GalleryAtSource) => {
    setAtSourceState(value);
    window.localStorage.setItem(AT_SOURCE_KEY, value);
  };

  /**
   * Sube muchas de un golpe: en el orden de la carpeta, 4 a la vez, y van entrando al carrusel conforme terminan (en
   * orden) sin esperar a las demás. La misma foto no se sube dos veces (ni en la misma tanda ni si ya está en la lista).
   */
  const uploadMany = async (picked: PickedPhoto[]) => {
    if (uploadingRef.current || !picked.length) return;
    setError(null);
    setReport(null);
    const photos = picked.filter((p) => isPhotoFile(p.file.name, p.file.type)).sort((a, b) => comparePaths(a.path, b.path));
    const skipped = picked.length - photos.length;
    const memory = readMemory();
    const inList = new Set(itemsRef.current.map((i) => i.url));
    const seen = new Set<string>();
    const todo: { photo: PickedPhoto; key: string }[] = [];
    let repeated = 0;
    for (const photo of photos) {
      const key = photoKey(photo.file);
      if (seen.has(key) || (memory[key] && inList.has(memory[key]))) {
        repeated += 1;
        continue;
      }
      seen.add(key);
      todo.push({ photo, key });
    }
    const room = Math.max(0, GALLERY_MAX - itemsRef.current.length);
    const queue = todo.slice(0, room);
    const over = todo.length - queue.length;
    if (!queue.length) {
      setReport({ added: 0, failed: [], skipped, repeated, over, notTried: 0 });
      return;
    }

    uploadingRef.current = true;
    cancelRef.current = false;
    dirty.current = true;
    setUploading({ done: 0, total: queue.length });
    const results: (GalleryItem | null)[] = new Array(queue.length).fill(null);
    const finished: boolean[] = new Array(queue.length).fill(false);
    const failed: UploadReport["failed"] = [];
    let cursor = 0;
    let committed = 0;
    let added = 0;
    let doneCount = 0;
    let sinceCommit = 0;

    // Agrega al carrusel lo que ya terminó, respetando el orden de la carpeta.
    const commit = (force: boolean) => {
      if (!force && sinceCommit < 6) return;
      const batch: GalleryItem[] = [];
      while (committed < queue.length && finished[committed]) {
        const item = results[committed];
        if (item) batch.push(item);
        committed += 1;
      }
      sinceCommit = 0;
      if (!batch.length) return;
      added += batch.length;
      saveItems([...itemsRef.current, ...batch], true);
    };

    const worker = async () => {
      while (!cancelRef.current && cursor < queue.length) {
        const index = cursor;
        cursor += 1;
        const { photo, key } = queue[index];
        try {
          const url = memory[key] ?? (await uploadPhoto(photo.file));
          memory[key] = url;
          results[index] = { id: localId(), url, username: usernameForPath(photo.path, atSource) };
        } catch (e) {
          const reason = e instanceof Error ? e.message : "No se pudo subir";
          failed.push({ name: photo.path, reason });
          // Si las primeras fallan todas igual (sin R2, sin sesión), no tiene caso seguir.
          if (failed.length >= 3 && doneCount + 1 === failed.length) cancelRef.current = true;
        } finally {
          finished[index] = true;
          doneCount += 1;
          sinceCommit += 1;
          setUploading({ done: doneCount, total: queue.length });
          commit(false);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(GALLERY_UPLOAD_PARALLEL, queue.length) }, worker));
    writeMemory(memory);
    uploadingRef.current = false;
    commit(true);
    if (!inflight.current && !timer.current) dirty.current = false;
    setUploading(null);
    setReport({ added, failed, skipped, repeated, over, notTried: queue.length - doneCount });
    if (fileRef.current) fileRef.current.value = "";
    if (folderRef.current) folderRef.current.value = "";
  };

  const fromInput = (files: FileList | null) => {
    if (!files?.length) return;
    void uploadMany(Array.from(files).map((file) => ({ file, path: file.webkitRelativePath || file.name })));
  };

  // Arrastrar: fotos sueltas o carpetas completas sobre todo el panel.
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const hasFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
  const dropProps = {
    onDragEnter: (e: React.DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current += 1;
      setDragging(true);
    },
    onDragOver: (e: React.DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (!dragDepth.current) setDragging(false);
    },
    onDrop: (e: React.DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      if (uploadingRef.current) return setError("Espera a que terminen las que se están subiendo");
      const pending = photosFromDrop(e.dataTransfer);
      void pending.then(uploadMany);
    },
  };

  // «Quitar todas» pide un segundo toque.
  const [confirmClear, setConfirmClear] = useState(false);
  useEffect(() => {
    if (!confirmClear) return;
    const t = window.setTimeout(() => setConfirmClear(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirmClear]);
  const clearAll = async () => {
    setConfirmClear(false);
    saveItems([], true);
    if (gallery.visible) await act({ action: "gallery_visible", visible: false }, "gallery-visible");
  };
  const shuffle = () => {
    const next = [...items];
    for (let i = next.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    saveItems(next, true);
  };

  const [link, setLink] = useState("");
  const [linkUser, setLinkUser] = useState("");
  const addLink = () => {
    const url = cleanImageUrl(link);
    if (!url) return setError("Pega un link que empiece con https://");
    if (items.length >= GALLERY_MAX) return setError(`Llegaste al máximo (${GALLERY_MAX} fotos)`);
    saveItems([...items, { id: localId(), url, username: cleanUsername(linkUser) }], true);
    setLink("");
    setLinkUser("");
  };

  // ── Ajustes (los deslizadores esperan a que sueltes) ──
  const [draft, setDraft] = useState<Partial<GalleryState>>({});
  const settingsTimer = useRef<number | null>(null);
  const pending = useRef<Partial<GalleryState>>({});
  const setting = (patch: Partial<GalleryState>, delay = 0) => {
    setDraft((d) => ({ ...d, ...patch }));
    pending.current = { ...pending.current, ...patch };
    if (settingsTimer.current) window.clearTimeout(settingsTimer.current);
    settingsTimer.current = window.setTimeout(async () => {
      settingsTimer.current = null;
      const toSend = pending.current;
      pending.current = {};
      await act({ action: "gallery_settings", settings: toSend }, "gallery-settings");
      if (!Object.keys(pending.current).length) setDraft({});
    }, delay);
  };
  const view: GalleryState = { ...gallery, ...draft, items };

  // ── Vista previa (el lienzo completo, chiquito) ──
  const clock = useMemo(() => () => Date.now(), []);
  const { frame, now } = useGalleryCycle(view.items.length ? view : null, clock);
  const scale = PREVIEW_W / OVERLAY_W;
  const box = galleryBox(view);
  const currentId = frame && frame.index >= 0 ? view.items[frame.index]?.id : null;

  return (
    <div className="relative w-full" {...dropProps}>
    {dragging ? (
      <div className="pointer-events-none absolute inset-0 z-20 rounded-st-lg border-2 border-dashed border-st-gold bg-st-surface/90 py-16">
        <span className="sticky top-[35vh] flex flex-col items-center gap-2 text-center">
          <Upload className="h-7 w-7 text-st-gold-ink" aria-hidden />
          <span className="text-sm font-semibold text-st-ink">Suelta las fotos o la carpeta aquí</span>
          <span className="text-xs text-st-subtle">Se achican y se suben solas, {GALLERY_UPLOAD_PARALLEL} a la vez</span>
        </span>
      </div>
    ) : null}
    <StudioCard className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-st-border-soft px-4 py-3.5">
        <div className="flex min-w-0 flex-col">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-st-ink">Carrusel de fotos</h2>
            <StudioBadge tone={gallery.visible ? "success" : "neutral"} dot>
              {gallery.visible ? "En pantalla" : "Oculto"}
            </StudioBadge>
          </div>
          <span className="truncate text-xs text-st-subtle">
            {items.length} {items.length === 1 ? "foto" : "fotos"} · cambian cada {view.intervalSec} s en la esquina que elijas
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={gallery.visible}
          disabled={actionLoading === "gallery-visible" || (!gallery.visible && !items.length)}
          onClick={async () => {
            await flush();
            await act({ action: "gallery_visible", visible: !gallery.visible }, "gallery-visible");
          }}
          className={`flex items-center gap-3 rounded-lg border px-3 py-1.5 text-left transition-colors disabled:opacity-50 ${
            gallery.visible ? "border-st-ok-line bg-st-ok-soft/70" : "border-st-border bg-st-hover hover:border-st-subtle/40"
          }`}
        >
          <span className="text-xs font-medium text-st-text">{gallery.visible ? "Visible en OBS" : "Mostrar en OBS"}</span>
          <span aria-hidden className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${gallery.visible ? "bg-st-ok-strong" : "bg-st-faint/50"}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-st-surface shadow-sm transition-all ${gallery.visible ? "left-[18px]" : "left-0.5"}`} />
          </span>
        </button>
      </div>

      {error ? (
        <div className="px-4 pt-3">
          <StudioBanner tone="danger">{error}</StudioBanner>
        </div>
      ) : null}

      {/* Junto a los ajustes si caben; si la mesa de control quedó angosta, arriba de ellos. */}
      <div className="flex flex-wrap gap-5 p-4">
        {/* Vista previa: así queda en la pantalla del stream */}
        <div className="mx-auto shrink-0">
        <div className="flex flex-col items-center gap-2 md:sticky md:top-4">
          <div
            className="relative overflow-hidden rounded-lg border border-st-border bg-st-muted"
            style={{ width: PREVIEW_W, height: OVERLAY_H * scale }}
            aria-label="Vista previa de la pantalla"
          >
            <GalleryKeyframes />
            {frame && frame.index >= 0 ? (
              <div style={{ position: "absolute", left: 0, top: 0, width: OVERLAY_W, height: OVERLAY_H, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
                <div style={{ position: "absolute", left: box.left, top: box.top }}>
                  <GalleryCard state={view} frame={frame} now={now} />
                </div>
              </div>
            ) : (
              <span className="absolute inset-0 grid place-items-center px-4 text-center text-xs text-st-subtle">Sube fotos para ver cómo quedan</span>
            )}
          </div>
          <span className="text-[11px] text-st-subtle">Así se ve en la pantalla</span>
        </div>
        </div>

        <div className="flex min-w-[min(100%,360px)] flex-1 flex-col gap-5">
          {/* Fotos */}
          <section className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-st-ink">
                Fotos <span className="font-normal text-st-subtle">· {items.length} / {GALLERY_MAX}</span>
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {items.length > 1 ? (
                  <StudioButton size="sm" variant="ghost" disabled={Boolean(uploading)} onClick={shuffle}>
                    <Shuffle className="h-3.5 w-3.5" aria-hidden />
                    Mezclar
                  </StudioButton>
                ) : null}
                {items.length ? (
                  <StudioButton
                    size="sm"
                    variant={confirmClear ? "danger" : "ghost"}
                    disabled={Boolean(uploading)}
                    onClick={() => (confirmClear ? void clearAll() : setConfirmClear(true))}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    {confirmClear ? `¿Quitar las ${items.length}?` : "Quitar todas"}
                  </StudioButton>
                ) : null}
                <StudioButton size="sm" disabled={Boolean(uploading) || items.length >= GALLERY_MAX} onClick={() => folderRef.current?.click()}>
                  <FolderOpen className="h-3.5 w-3.5" aria-hidden />
                  Elegir carpeta
                </StudioButton>
                <StudioButton size="sm" variant="primary" disabled={Boolean(uploading) || items.length >= GALLERY_MAX} onClick={() => fileRef.current?.click()}>
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden />
                  Subir fotos
                </StudioButton>
              </div>
              <input ref={fileRef} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => fromInput(e.target.files)} />
              <input
                ref={(el) => {
                  folderRef.current = el;
                  // React no conoce el atributo: elegir una carpeta completa (con subcarpetas).
                  if (el) el.setAttribute("webkitdirectory", "");
                }}
                type="file"
                multiple
                hidden
                onChange={(e) => fromInput(e.target.files)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-st-text">El @ de cada foto sale de</span>
              <StudioSegmented<GalleryAtSource>
                size="xs"
                value={atSource}
                onChange={setAtSource}
                options={GALLERY_AT_SOURCES.map((s) => ({ value: s.id, label: s.label }))}
              />
              <span className="text-[11px] text-st-subtle">{GALLERY_AT_SOURCES.find((s) => s.id === atSource)?.hint}</span>
            </div>

            {uploading ? (
              <div className="flex items-center gap-3 rounded-lg border border-st-border-soft bg-st-hover px-3 py-2">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-st-subtle" aria-hidden />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="text-xs font-medium text-st-text">
                    Subiendo {uploading.done} de {uploading.total}… <span className="font-normal text-st-subtle">van entrando al carrusel solas</span>
                  </span>
                  <div className="h-1.5 overflow-hidden rounded-full bg-st-border-soft">
                    <div className="h-full rounded-full bg-st-gold transition-[width]" style={{ width: `${(uploading.done / uploading.total) * 100}%` }} />
                  </div>
                </div>
                <StudioButton size="xs" variant="ghost" onClick={() => (cancelRef.current = true)}>
                  Detener
                </StudioButton>
              </div>
            ) : null}

            {report ? <UploadSummary report={report} onClose={() => setReport(null)} /> : null}

            {items.length ? (
              <ul className="flex max-h-[420px] flex-col gap-1.5 overflow-y-auto pr-1">
                {items.map((item, i) => {
                  const onAir = gallery.visible && item.id === currentId;
                  return (
                    <li
                      key={item.id}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border p-1.5",
                        onAir ? "border-st-gold bg-st-gold-soft/40" : "border-st-border-soft"
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={item.url} alt="" loading="lazy" decoding="async" className="h-12 w-12 shrink-0 rounded-md border border-st-border object-cover" />
                      <div className="flex min-w-0 flex-1 items-center gap-1">
                        <span className="text-sm text-st-subtle">@</span>
                        <StudioInput
                          controlSize="sm"
                          value={item.username}
                          maxLength={30}
                          placeholder="usuario (opcional)"
                          aria-label={`Usuario de la foto ${i + 1}`}
                          onChange={(e) => saveItems(items.map((x) => (x.id === item.id ? { ...x, username: e.target.value.replace(/^@+/, "") } : x)))}
                        />
                      </div>
                      {onAir ? <StudioBadge tone="gold">En pantalla</StudioBadge> : null}
                      <StudioIconButton
                        label="Mostrar esta ahora"
                        onClick={async () => {
                          await flush();
                          await act({ action: "gallery_show", itemId: item.id }, "gallery-show");
                        }}
                      >
                        <Play className="h-4 w-4" aria-hidden />
                      </StudioIconButton>
                      <StudioIconButton label="Subir" disabled={i === 0} onClick={() => move(i, -1)}>
                        <ArrowUp className="h-4 w-4" aria-hidden />
                      </StudioIconButton>
                      <StudioIconButton label="Bajar" disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                        <ArrowDown className="h-4 w-4" aria-hidden />
                      </StudioIconButton>
                      <StudioIconButton label="Quitar foto" variant="danger-ghost" onClick={() => saveItems(items.filter((x) => x.id !== item.id), true)}>
                        <X className="h-4 w-4" aria-hidden />
                      </StudioIconButton>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed border-st-border px-3 py-4 text-center text-xs text-st-subtle">
                Arrastra aquí tus fotos o una carpeta completa (o usa «Subir fotos» / «Elegir carpeta»). Se achican y se suben
                solas; a cada una le puedes poner el @ de quien sale.
              </p>
            )}

            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                addLink();
              }}
            >
              <div className="relative min-w-[200px] flex-[2]">
                <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-st-subtle" aria-hidden />
                <StudioInput controlSize="sm" className="pl-8" value={link} onChange={(e) => setLink(e.target.value)} placeholder="O pega el link de una foto (https://…)" />
              </div>
              <StudioInput controlSize="sm" className="min-w-[120px] flex-1" value={linkUser} maxLength={30} onChange={(e) => setLinkUser(e.target.value)} placeholder="@usuario" />
              <StudioButton type="submit" size="sm" disabled={!link.trim()}>
                Agregar
              </StudioButton>
            </form>
          </section>

          {/* Ajustes */}
          <section className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)]">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-st-text">Esquina</span>
              <CornerPicker value={view.corner} onChange={(corner) => setting({ corner })} />
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="flex items-center justify-between text-xs font-medium text-st-text">
                  Tamaño <span className="font-mono text-st-subtle">{view.size} px</span>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {GALLERY_SIZES.map((s) => (
                    <StudioButton key={s.px} size="xs" variant={view.size === s.px ? "gold" : "secondary"} onClick={() => setting({ size: s.px })}>
                      {s.label}
                    </StudioButton>
                  ))}
                </div>
                <input
                  type="range"
                  min={GALLERY_SIZE_MIN}
                  max={GALLERY_SIZE_MAX}
                  step={5}
                  value={view.size}
                  onChange={(e) => setting({ size: Number(e.target.value) }, 350)}
                  className="w-full accent-st-gold"
                  aria-label="Tamaño en píxeles"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-st-text">Forma</span>
                <StudioSegmented<GalleryShape>
                  value={view.shape}
                  onChange={(shape) => setting({ shape })}
                  options={GALLERY_SHAPES.map((s) => ({ value: s.id, label: s.label }))}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-st-text">Cambia cada</span>
                <StudioSegmented<number>
                  value={view.intervalSec}
                  onChange={(intervalSec) => setting({ intervalSec })}
                  options={GALLERY_INTERVALS.map((s) => ({ value: s, label: `${s} s` }))}
                />
              </div>

              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,150px),1fr))] gap-3">
                <Slider label="Separación de lado" value={view.offsetX} onChange={(offsetX) => setting({ offsetX }, 350)} />
                <Slider
                  label={view.corner === "tl" || view.corner === "tr" ? "Separación de arriba" : "Separación de abajo"}
                  value={view.offsetY}
                  onChange={(offsetY) => setting({ offsetY }, 350)}
                />
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={view.showLabel}
                onClick={() => setting({ showLabel: !view.showLabel })}
                className="flex items-center justify-between gap-3 rounded-lg border border-st-border-soft px-3 py-2 text-left hover:bg-st-hover"
              >
                <span className="flex flex-col">
                  <span className="text-sm font-medium text-st-text">Mostrar el @usuario</span>
                  <span className="text-xs text-st-subtle">La etiqueta abajo de cada foto (si le pusiste usuario).</span>
                </span>
                <span aria-hidden className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${view.showLabel ? "bg-st-ok-strong" : "bg-st-faint/50"}`}>
                  <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-st-surface shadow-sm transition-all ${view.showLabel ? "left-[18px]" : "left-0.5"}`} />
                </span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </StudioCard>
    </div>
  );
}

/** Cómo terminó la subida: cuántas entraron y qué se quedó fuera (y por qué). */
function UploadSummary({ report, onClose }: { report: UploadReport; onClose: () => void }) {
  const notes: string[] = [];
  if (report.repeated) notes.push(`${report.repeated} ya estaban (no se subieron otra vez)`);
  if (report.skipped) notes.push(`${report.skipped} no eran fotos`);
  if (report.over) notes.push(`${report.over} no cupieron (máximo ${GALLERY_MAX})`);
  if (report.notTried) notes.push(`${report.notTried} sin subir (se detuvo)`);
  if (report.failed.length) notes.push(`${report.failed.length} fallaron`);
  const tone = report.failed.length ? (report.added ? "warning" : "danger") : "success";
  const reasons = Array.from(new Set(report.failed.map((f) => f.reason)));
  return (
    <StudioBanner tone={tone} onDismiss={onClose}>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="font-medium">
          {report.added ? `Listo: ${report.added} ${report.added === 1 ? "foto nueva" : "fotos nuevas"} en el carrusel` : "No entró ninguna foto nueva"}
        </span>
        {notes.length ? <span className="text-xs">{notes.join(" · ")}</span> : null}
        {reasons.map((reason) => {
          const names = report.failed.filter((f) => f.reason === reason).map((f) => f.name.split("/").pop());
          return (
            <span key={reason} className="text-xs">
              {reason}: {names.slice(0, 4).join(", ")}
              {names.length > 4 ? ` y ${names.length - 4} más` : ""}
            </span>
          );
        })}
      </div>
    </StudioBanner>
  );
}

/** La pantalla (9:16) con un botón en cada esquina. */
function CornerPicker({ value, onChange }: { value: GalleryCorner; onChange: (c: GalleryCorner) => void }) {
  const pos: Record<GalleryCorner, string> = { tl: "left-1.5 top-1.5", tr: "right-1.5 top-1.5", bl: "bottom-1.5 left-1.5", br: "bottom-1.5 right-1.5" };
  return (
    <div className="relative h-[148px] w-[84px] rounded-lg border-2 border-st-border bg-st-hover">
      {GALLERY_CORNERS.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-label={c.label}
          aria-pressed={value === c.id}
          title={c.label}
          onClick={() => onChange(c.id)}
          className={cn(
            "absolute h-9 w-7 rounded-md border-2 transition-colors",
            pos[c.id],
            value === c.id ? "border-st-gold bg-st-gold-soft shadow-st-xs" : "border-st-border bg-st-surface hover:border-st-subtle/50"
          )}
        />
      ))}
    </div>
  );
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-center justify-between text-xs font-medium text-st-text">
        {label} <span className="font-mono text-st-subtle">{value} px</span>
      </span>
      <input
        type="range"
        min={0}
        max={GALLERY_OFFSET_MAX}
        step={2}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-st-gold"
      />
    </label>
  );
}
