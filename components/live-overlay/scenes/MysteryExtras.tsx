"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  MYSTERY_VIDEO_SLOTS,
  isMysteryImage,
  mysteryVideoAt,
  type LiveOverlayMystery,
  type MysteryShowcaseCard,
  type MysteryVideoSlot,
} from "@/lib/live-overlay/mystery";
import { PALM, outlinedText, stickerShadow } from "@/components/live-overlay/overlayTheme";
import { useRevealClock } from "@/components/live-overlay/scenes/MysteryReveal";

// ─── Carrusel "puedes ganar" ────────────────────────────────────────────────

/** Alto del carrusel en la columna de la zona segura. */
export const MYSTERY_SHOWCASE_H = 250;
const CARD_W = 118;
const CARD_H = 165;
const GAP = 16;
/** Segundos por carta en la banda (más cartas = vuelta más larga, misma velocidad). */
const SEC_PER_CARD = 2.4;

/**
 * Banda infinita con TODAS las cartas distintas del pool (las que ya salieron
 * siguen, en gris y con "Ya salió", para no prometer lo que no hay): se desliza
 * sin fin y cada carta da una vuelta completa de vez en cuando (escalonadas).
 * Los hits llevan borde dorado y etiqueta. Dentro de un panel de tinta con
 * bordes duros: nada semitransparente sobre el chroma.
 */
export function MysteryShowcase({ cards, width }: { cards: MysteryShowcaseCard[]; width: number }) {
  const inner = width - 24;
  // Repetir la lista hasta llenar el ancho, y duplicarla para que el bucle no se note.
  const track = useMemo(() => {
    const unit = CARD_W + GAP;
    const reps = Math.max(1, Math.ceil(inner / (cards.length * unit)));
    const base = Array.from({ length: reps }, (_, r) => cards.map((c) => ({ ...c, slot: `${r}-${c.key}` }))).flat();
    return { items: [...base, ...base.map((c) => ({ ...c, slot: `b-${c.slot}` }))], seconds: base.length * SEC_PER_CARD };
  }, [cards, inner]);
  const hits = cards.filter((c) => c.tier === "hit").reduce((a, c) => a + c.left, 0);

  return (
    <div className="flex shrink-0 flex-col gap-2" style={{ width, height: MYSTERY_SHOWCASE_H - 10 }}>
      <ShowcaseKeyframes />
      <div className="flex items-center gap-2">
        <span
          className="rounded-[12px] px-3 py-1 text-[22px] uppercase italic leading-none"
          style={{ background: PALM.lime, color: PALM.ink, boxShadow: stickerShadow(4) }}
        >
          🎁 Puedes ganar
        </span>
        {hits ? (
          <span className="rounded-[12px] px-2.5 py-1 text-[18px] uppercase leading-none" style={{ background: PALM.red, color: PALM.white, boxShadow: stickerShadow(4) }}>
            🔥 {hits} hit{hits === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>
      <div
        className="relative min-h-0 flex-1 overflow-hidden rounded-[20px]"
        style={{ background: PALM.ink, boxShadow: stickerShadow(6) }}
      >
        <div
          className="absolute left-0 top-1/2 flex"
          style={{ gap: GAP, paddingLeft: 12, animation: `ms-marquee ${track.seconds}s linear infinite`, marginTop: -CARD_H / 2 - 6 }}
        >
          {track.items.map((card, i) => (
            <ShowcaseCard key={card.slot} card={card} delay={(i % 7) * 1.3} />
          ))}
        </div>
      </div>
    </div>
  );
}

function ShowcaseCard({ card, delay }: { card: MysteryShowcaseCard; delay: number }) {
  const out = card.left <= 0;
  const [broken, setBroken] = useState(false);
  const ring = out ? "#6B7280" : card.tier === "hit" ? PALM.yellow : card.tier === "good" ? "#A855F7" : PALM.white;
  return (
    <div className="relative shrink-0" style={{ width: CARD_W, height: CARD_H + 12, perspective: 700 }}>
      <div
        className="absolute left-0 top-1.5"
        style={{ width: CARD_W, height: CARD_H, transformStyle: "preserve-3d", animation: `ms-spin 9s ease-in-out ${delay}s infinite` }}
      >
        <div
          className="absolute inset-0 overflow-hidden rounded-[10px]"
          style={{ backfaceVisibility: "hidden", boxShadow: `0 0 0 ${card.tier === "normal" || out ? 2 : 4}px ${ring}`, filter: out ? "grayscale(1) brightness(.6)" : undefined }}
        >
          {card.imageUrl && !broken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.imageUrl} alt="" onError={() => setBroken(true)} className="h-full w-full object-cover" loading="eager" />
          ) : (
            <div className="flex h-full w-full items-center justify-center p-2 text-center text-[16px]" style={{ background: "#2E1065", color: PALM.white }}>
              {card.name}
            </div>
          )}
        </div>
        <div
          className="absolute inset-0 flex items-center justify-center rounded-[10px]"
          style={{
            backfaceVisibility: "hidden",
            transform: "rotateY(180deg)",
            background: "radial-gradient(circle at 50% 40%, #3B0764 0%, #1E0538 70%)",
            boxShadow: `0 0 0 2px ${PALM.white}`,
          }}
        >
          <span className="text-[64px] leading-none" style={{ color: PALM.yellow, ...outlinedText(3, 4) }}>
            ?
          </span>
        </div>
      </div>
      {out ? (
        <span
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 whitespace-nowrap rounded-[8px] px-2 py-1 text-[17px] uppercase italic leading-none"
          style={{ background: PALM.ink, color: PALM.white, boxShadow: `0 0 0 3px ${PALM.white}` }}
        >
          Ya salió
        </span>
      ) : null}
      {!out && card.tier !== "normal" ? (
        <span
          className="absolute -top-0.5 left-1 rounded-[8px] px-1.5 py-0.5 text-[13px] uppercase italic leading-none"
          style={{ background: card.tier === "hit" ? PALM.red : "#A855F7", color: PALM.white, boxShadow: `0 0 0 2px ${PALM.ink}` }}
        >
          {card.tier === "hit" ? "Hit" : "Buena"}
        </span>
      ) : null}
      {card.left > 1 ? (
        <span
          className="absolute bottom-0 right-1 rounded-full px-1.5 py-0.5 text-[13px] leading-none"
          style={{ background: PALM.white, color: PALM.ink, boxShadow: `0 0 0 2px ${PALM.ink}` }}
        >
          ×{card.left}
        </span>
      ) : null}
    </div>
  );
}

function ShowcaseKeyframes() {
  return (
    <style>{`
      @keyframes ms-marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
      @keyframes ms-spin {
        0%, 78% { transform: rotateY(0deg); }
        92% { transform: rotateY(360deg) scale(1.06); }
        100% { transform: rotateY(360deg); }
      }
    `}</style>
  );
}

// ─── Videos de Ohara chan ──────────────────────────────────────────────────

/**
 * Capa de videos a pantalla completa (detrás de todo el HUD): el reposo (video
 * en bucle o imagen fija) y, con cada compra, «venta» → «apertura» → la
 * reacción según lo que salió (tiempos de cada sobre: lib/live-overlay/mystery.ts).
 * Todos se montan y precargan desde el principio para cambiar sin parpadeo.
 * Un video que termina antes que su parte se queda en su último cuadro (las
 * reacciones terminan en la pose de reposo) hasta que toca el siguiente o
 * acaba el sobre; así nunca se ve un brinco al reposo entre «venta» y
 * «apertura». Cada cambio es un fundido corto (VIDEO_FADE_MS): si un video no
 * empieza exacto en el cuadro en que terminó el anterior, no se nota el brinco.
 * Si el overlay se recarga a la mitad, arranca en el segundo que toca.
 */
const VIDEO_FADE_MS = 350;
export function MysteryVideoLayer({ mystery }: { mystery: LiveOverlayMystery | null }) {
  const videos = mystery?.videos ?? null;
  const now = useRevealClock(videos ? mystery : null, 150);
  const want = mysteryVideoAt(mystery, now);
  // Video que no carga (link roto, R2 caído): se oculta y se sigue sin él
  // (nunca pantalla negra ni un video congelado tapando el stream).
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const markFailed = (url: string) => setFailed((prev) => (prev.has(url) ? prev : new Set(prev).add(url)));
  const usable = (slot: MysteryVideoSlot) => {
    const url = videos?.[slot]?.url;
    return url && !failed.has(url) ? url : null;
  };
  const active = want && usable(want.slot) ? want : null;
  const refs = useRef<Partial<Record<MysteryVideoSlot, HTMLVideoElement | null>>>({});

  useEffect(() => {
    const target = active ? refs.current[active.slot] : null;
    for (const slot of MYSTERY_VIDEO_SLOTS) {
      const el = refs.current[slot];
      if (slot === "idle" || !el || el === target) continue;
      el.pause();
    }
    if (!active || !target) return;
    const offset = active.offsetMs / 1000;
    target.currentTime = offset > 0.4 && Number.isFinite(target.duration) ? Math.min(offset, Math.max(0, target.duration - 0.1)) : 0;
    target.muted = false;
    target.play().catch(() => {
      // Sin permiso de audio (navegador normal): igual se ve, sin sonido.
      target.muted = true;
      target.play().catch(() => {});
    });
    // Solo cuando cambia el video que toca.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.key]);

  if (!videos) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-[-1] overflow-hidden">
      {usable("idle") ? (
        isMysteryImage(videos.idle!.url) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={videos.idle!.url}
            src={videos.idle!.url}
            alt=""
            onError={() => markFailed(videos.idle!.url)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <video
            key={videos.idle!.url}
            src={videos.idle!.url}
            onError={() => markFailed(videos.idle!.url)}
            className="absolute inset-0 h-full w-full object-cover"
            autoPlay
            loop
            muted
            playsInline
          />
        )
      ) : null}
      {MYSTERY_VIDEO_SLOTS.filter((slot) => slot !== "idle").map((slot) => {
        const video = videos[slot];
        if (!video || !usable(slot)) return null;
        const shown = active?.slot === slot;
        return (
          <video
            key={`${slot}:${video.url}`}
            ref={(el) => {
              refs.current[slot] = el;
            }}
            src={video.url}
            className="absolute inset-0 h-full w-full object-cover"
            style={{ opacity: shown ? 1 : 0, transition: `opacity ${VIDEO_FADE_MS}ms ease-in-out` }}
            preload="auto"
            playsInline
            onError={() => markFailed(video.url)}
          />
        );
      })}
    </div>
  );
}
