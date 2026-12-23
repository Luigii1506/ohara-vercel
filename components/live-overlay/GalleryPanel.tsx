"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Link2, Loader2, Play, X } from "lucide-react";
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

/** Achica la foto en el navegador (lado largo 1080 px, WebP) para que el overlay cargue rápido. */
async function shrinkImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
  if (!blob) throw new Error("No se pudo preparar la foto");
  return blob;
}

/** Sube una foto a R2 (link firmado del overlay) y regresa su link público. */
async function uploadPhoto(file: File): Promise<string> {
  if (!/^image\//.test(file.type)) throw new Error("Solo fotos (JPG, PNG o WebP)");
  const blob = await shrinkImage(file);
  const res = await fetch("/api/admin/live-overlay/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename: `carrusel-${file.name}`, contentType: "image/webp" }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? "No se pudo firmar la subida");
  const put = await fetch(data.uploadUrl, { method: "PUT", headers: { "Content-Type": "image/webp" }, body: blob }).catch(() => null);
  if (!put?.ok) throw new Error("R2 rechazó la subida (en localhost no se puede: súbela desde oharatcg.com o pega un link)");
  return data.publicUrl as string;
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
  const dirty = useRef(false);
  const timer = useRef<number | null>(null);
  const serverKey = JSON.stringify(gallery.items);
  useEffect(() => {
    if (!dirty.current) setItems(JSON.parse(serverKey) as GalleryItem[]);
  }, [serverKey]);

  const send = async (list: GalleryItem[]) => {
    await act({ action: "gallery_items", items: list.map((i) => ({ ...i, username: cleanUsername(i.username) })) }, "gallery-items");
    dirty.current = false;
  };
  const saveItems = (next: GalleryItem[], now = false) => {
    dirty.current = true;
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
    await send(items);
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
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    const room = GALLERY_MAX - items.length;
    const list = Array.from(files).slice(0, Math.max(0, room));
    if (!list.length) return setError(`Llegaste al máximo (${GALLERY_MAX} fotos)`);
    setError(null);
    setUploading({ done: 0, total: list.length });
    const added: GalleryItem[] = [];
    for (const file of list) {
      try {
        added.push({ id: localId(), url: await uploadPhoto(file), username: "" });
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo subir");
        break;
      } finally {
        setUploading((u) => (u ? { ...u, done: u.done + 1 } : u));
      }
    }
    setUploading(null);
    if (fileRef.current) fileRef.current.value = "";
    if (added.length) saveItems([...items, ...added], true);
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

      <div className="grid gap-5 p-4 md:grid-cols-[auto_minmax(0,1fr)]">
        {/* Vista previa: así queda en la pantalla del stream */}
        <div className="flex flex-col items-center gap-2 md:sticky md:top-4 md:self-start">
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

        <div className="flex min-w-0 flex-col gap-5">
          {/* Fotos */}
          <section className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-st-ink">
                Fotos <span className="font-normal text-st-subtle">· {items.length} / {GALLERY_MAX}</span>
              </h3>
              <StudioButton size="sm" variant="primary" disabled={Boolean(uploading) || items.length >= GALLERY_MAX} onClick={() => fileRef.current?.click()}>
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <ImagePlus className="h-3.5 w-3.5" aria-hidden />}
                {uploading ? `Subiendo ${uploading.done}/${uploading.total}…` : "Subir fotos"}
              </StudioButton>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => upload(e.target.files)} />
            </div>

            {items.length ? (
              <ul className="flex flex-col gap-1.5">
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
                      <img src={item.url} alt="" className="h-12 w-12 shrink-0 rounded-md border border-st-border object-cover" />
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
                Sube fotos (se achican solas) o pega su link. A cada una le puedes poner el @ de quien sale.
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

              <div className="grid gap-3 sm:grid-cols-2">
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
