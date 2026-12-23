"use client";

import { useEffect, useMemo, useState } from "react";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import { PALM, stickerShadow } from "@/components/live-overlay/overlayTheme";
import { overlayNow } from "@/lib/live-overlay/clock";
import { galleryBox, galleryFrame, normalizeGallerySnapshot, type GalleryState, type LiveOverlayGallery } from "@/lib/live-overlay/gallery";

/**
 * Carrusel de fotos en una esquina (Live Desk → Efectos → Carrusel de fotos). No respeta la zona segura: va donde el
 * dueño diga (esquina + separación). Cada foto entra con un fundido y un zoom lento («Ken Burns»), con el @ de quien sale
 * abajo y una barrita que se llena hasta la siguiente. Qué foto toca sale de la hora del servidor: recargar OBS sigue
 * igual. Fondo chroma magenta: todo opaco y nada verde.
 */

export function galleryFromScenes(scenes: LiveOverlayScene[]): LiveOverlayGallery | null {
  const scene = scenes.find((s) => s.id === "gallery" && s.type === "gallery");
  if (!scene) return null;
  return normalizeGallerySnapshot({ ...scene.props, visible: scene.visible, shownAt: scene.triggeredAt ?? null });
}

const IN = "gallery-photo-in";
const ZOOM = "gallery-photo-zoom";
const FILL = "gallery-progress";
const ENTER_L = "gallery-enter-left";
const ENTER_R = "gallery-enter-right";

export function GalleryKeyframes() {
  return (
    <style>{`
      @keyframes ${IN} { from { opacity: 0; } to { opacity: 1; } }
      @keyframes ${ZOOM} { from { transform: scale(1.1); } to { transform: scale(1.02); } }
      @keyframes ${FILL} { from { transform: scaleX(0); } to { transform: scaleX(1); } }
      @keyframes ${ENTER_L} { 0% { transform: translateX(-120%) rotate(-6deg); } 70% { transform: translateX(6%) rotate(1.5deg); } 100% { transform: translateX(0) rotate(0); } }
      @keyframes ${ENTER_R} { 0% { transform: translateX(120%) rotate(6deg); } 70% { transform: translateX(-6%) rotate(-1.5deg); } 100% { transform: translateX(0) rotate(0); } }
    `}</style>
  );
}

/** Cambia de foto con la hora (`now` = reloj del overlay o del panel). Revisa 4 veces por segundo. */
export function useGalleryCycle(state: Pick<GalleryState, "items" | "intervalSec" | "startedAt"> | null, clock: () => number) {
  const [now, setNow] = useState(() => clock());
  const frame = state ? galleryFrame(state, now) : null;
  const cycle = frame?.cycle ?? 0;
  useEffect(() => {
    if (!state || state.items.length < 2) return;
    const t = window.setInterval(() => {
      const n = clock();
      if (galleryFrame(state, n).cycle !== cycle) setNow(n);
    }, 250);
    return () => window.clearInterval(t);
  }, [state, cycle, clock]);
  useEffect(() => {
    setNow(clock());
  }, [state?.startedAt, state?.intervalSec, state?.items.length, clock, state]);
  return { frame, now };
}

/** La tarjeta (sin posición): la usan el overlay y la vista previa del panel. */
export function GalleryCard({
  state,
  frame,
  now,
  entering,
  fromLeft,
  className,
}: {
  state: GalleryState;
  frame: { index: number; cycle: number; progress: number };
  now: number;
  entering?: boolean;
  fromLeft?: boolean;
  className?: string;
}) {
  const box = galleryBox(state);
  const count = state.items.length;
  const item = frame.index >= 0 ? state.items[frame.index] : null;
  const prev = count > 1 ? state.items[(frame.index - 1 + count) % count] : null;
  const next = count > 1 ? state.items[(frame.index + 1) % count] : null;
  const period = state.intervalSec * 1000;
  // Retraso negativo: la animación va por donde va el tiempo (recargar no la reinicia).
  const delay = `-${Math.round(frame.progress * period)}ms`;
  const [broken, setBroken] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!next) return;
    const img = new Image();
    img.src = next.url;
  }, [next?.url, next]);

  if (!item) return null;
  const radius = Math.round(box.width * 0.06);
  const inner = Math.max(6, radius - 4);
  const labelSize = Math.round(Math.max(14, box.width * 0.075));

  return (
    <div
      className={className}
      style={{
        width: box.width,
        boxSizing: "border-box",
        padding: box.pad,
        paddingBottom: box.labelH ? box.pad + Math.round(box.labelH * 0.55) : box.pad,
        background: PALM.white,
        border: `4px solid ${PALM.ink}`,
        borderRadius: radius,
        boxShadow: stickerShadow(6),
        position: "relative",
        animation: entering ? `${fromLeft ? ENTER_L : ENTER_R} .8s cubic-bezier(.2,.9,.25,1.15) both` : undefined,
      }}
    >
      <div style={{ position: "relative", width: "100%", height: box.imageH, borderRadius: inner, overflow: "hidden", background: PALM.ink }}>
        {prev && prev.id !== item.id && !broken[prev.id] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={prev.url} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: "scale(1.02)" }} />
        ) : null}
        {broken[item.id] ? (
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: PALM.white, fontSize: box.width * 0.18 }}>📷</div>
        ) : (
          <div key={`${item.id}-${frame.cycle}`} style={{ position: "absolute", inset: 0, animation: count > 1 ? `${IN} .7s ease both` : undefined }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.url}
              alt=""
              onError={() => setBroken((b) => ({ ...b, [item.id]: true }))}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                animation: `${ZOOM} ${period}ms linear both`,
                animationDelay: delay,
              }}
            />
          </div>
        )}
        {count > 1 ? (
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: Math.max(4, Math.round(box.width * 0.018)), background: PALM.ink }}>
            <div
              key={`bar-${frame.cycle}`}
              style={{ height: "100%", background: PALM.lime, transformOrigin: "left", animation: `${FILL} ${period}ms linear both`, animationDelay: delay }}
            />
          </div>
        ) : null}
      </div>

      {box.labelH && item.username ? (
        <div
          style={{
            position: "absolute",
            left: "50%",
            bottom: Math.round(box.pad * 0.6),
            transform: "translateX(-50%)",
            maxWidth: box.width - box.pad * 2,
            height: box.labelH,
            padding: `0 ${Math.round(box.labelH * 0.45)}px`,
            display: "flex",
            alignItems: "center",
            background: PALM.ink,
            color: PALM.lime,
            border: `3px solid ${PALM.white}`,
            borderRadius: 999,
            boxShadow: `0 0 0 2px ${PALM.ink}`,
            fontSize: labelSize,
            fontWeight: 900,
            fontStyle: "italic",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          <span key={`u-${item.id}-${frame.cycle}`} style={{ animation: count > 1 ? `${IN} .5s ease both` : undefined, overflow: "hidden", textOverflow: "ellipsis" }}>
            @{item.username}
          </span>
        </div>
      ) : null}
      {/* `now` solo para que la vista previa se vuelva a pintar con su reloj */}
      <span hidden data-now={now} />
    </div>
  );
}

export default function GalleryScene({ scenes, className }: { scenes: LiveOverlayScene[]; className?: string }) {
  const gallery = useMemo(() => galleryFromScenes(scenes), [scenes]);
  const { frame, now } = useGalleryCycle(gallery, overlayNow);
  if (!gallery?.visible || !frame || frame.index < 0) return null;
  const box = galleryBox(gallery);
  const entering = Boolean(gallery.shownAt && now - Date.parse(gallery.shownAt) < 1200);
  const fromLeft = gallery.corner === "tl" || gallery.corner === "bl";
  return (
    <div className={className} style={{ position: "absolute", left: box.left, top: box.top, zIndex: 14, pointerEvents: "none" }}>
      <GalleryKeyframes />
      <GalleryCard state={gallery} frame={frame} now={now} entering={entering} fromLeft={fromLeft} />
    </div>
  );
}
