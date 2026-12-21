"use client";

import React from "react";
import { Check, Plus } from "lucide-react";
import LazyImage from "@/components/LazyImage";
import { cn } from "@/lib/utils";
import { blockLabel, rarityStyle } from "@/components/card-list/rarity";
import type { StandardStatus } from "@/lib/cards/legality";

/**
 * Mosaico de carta Noir & Oro (docs/DESIGN_NOIR_ORO.md F2). Misma FORMA en celular y escritorio (solo cambia
 * de tamaño): arte con esquinas suaves, nombre, precio en mono oro y código. Escritorio: se levanta y le cruza
 * un brillo al pasar el mouse. Celular: se hunde al tocarla.
 * Abajo a la izquierda del arte, GRANDE (dueño 2026-12-21: «que esté gritando»): la rareza con su color (C, UC, R, SR,
 * SEC, L, P…) y el bloque en un círculo como el de la carta (1–5 o X); en rojo si ya no se juega.
 * La que no se juega en Standard: el arte en gris (vuelve a color al pasar el mouse) y una banda en la esquina
 * «Rotada» / «Baneada» (dueño 2026-12-21: «que se note que no son legales, vistoso y elegante»).
 */

/** Etiqueta corta de la versión (AA, Manga, SP…) para la esquina del arte. */
export function versionTag(alternateArt?: string | null): string | null {
  if (!alternateArt) return null;
  const value = alternateArt.toLowerCase();
  if (value.includes("manga")) return "Manga";
  if (value.includes("alternate")) return "AA";
  if (value.includes("special")) return "SP";
  if (value.includes("treasure")) return "TR";
  if (value.includes("serial")) return "Serial";
  if (value.includes("reprint")) return "Reprint";
  if (value.includes("winner")) return "Winner";
  if (value.includes("anniversary")) return "Aniv.";
  return alternateArt.split(" ")[0] ?? null;
}

export type CardTileProps = {
  src?: string | null;
  name?: string | null;
  code?: string | null;
  price?: string | null;
  tag?: string | null;
  /** «Common», «Super Rare»… (se pinta su sigla con su color). */
  rarity?: string | null;
  /** `Card.regulationMark` (99 = Block X). */
  block?: number | null;
  /** ¿Se juega en Standard? «rotated» / «banned» = la carta sale marcada. */
  status?: StandardStatus | null;
  priority?: boolean;
  imageSize?: React.ComponentProps<typeof LazyImage>["size"];
  inCollection?: boolean;
  onToggleCollection?: (event: React.MouseEvent) => void;
  onClick?: () => void;
  onMouseEnter?: () => void;
  onTouchStart?: () => void;
  onTouchEnd?: () => void;
  /** Para escalonar la entrada (oh-rise). */
  index?: number;
  className?: string;
};

export const CardTile = React.memo(function CardTile({
  src,
  name,
  code,
  price,
  tag,
  rarity,
  block,
  status,
  priority,
  imageSize,
  inCollection,
  onToggleCollection,
  onClick,
  onMouseEnter,
  onTouchStart,
  onTouchEnd,
  index,
  className,
}: CardTileProps) {
  const out = status === "rotated" || status === "banned";
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={[name, code, price, status === "banned" ? "baneada" : status === "rotated" ? "rotada" : null].filter(Boolean).join(" · ")}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick?.();
        }
      }}
      onMouseEnter={onMouseEnter}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
      onContextMenu={(event) => event.preventDefault()}
      className={cn(
        "group oh-press flex w-full min-w-0 cursor-pointer flex-col gap-2 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-oh-gold focus-visible:ring-offset-2 focus-visible:ring-offset-oh-bg",
        index !== undefined && index < 24 && "oh-rise",
        className,
      )}
      style={index !== undefined && index < 24 ? ({ "--i": index % 12 } as React.CSSProperties) : undefined}
    >
      <div className="oh-lift oh-sheen relative overflow-hidden rounded-[10px] bg-oh-muted shadow-oh-xs ring-1 ring-oh-border/70">
        <LazyImage
          src={src ?? undefined}
          fallbackSrc="/assets/images/backcard.webp"
          alt={name ?? code ?? "Carta"}
          className={cn(
            "w-full transition-[filter,opacity] duration-300",
            out && "opacity-75 grayscale-[0.85] group-hover:opacity-100 group-hover:grayscale-0",
          )}
          priority={priority}
          size={imageSize}
        />
        {out ? <OutRibbon banned={status === "banned"} /> : null}
        {tag ? (
          <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-oh-badge bg-oh-gold px-2 py-0.5 text-[10.5px] font-bold leading-4 text-oh-on-gold shadow-oh-xs">
            {tag}
          </span>
        ) : null}
        <RarityBlock rarity={rarity} block={block} out={out} />
        {onToggleCollection ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onToggleCollection(event);
            }}
            aria-label={inCollection ? "En tu colección" : "Agregar a tu colección"}
            aria-pressed={inCollection}
            className={cn(
              "oh-press absolute bottom-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full shadow-oh-card backdrop-blur",
              inCollection ? "bg-oh-ok text-oh-bg" : "bg-oh-surface/90 text-oh-ink hover:bg-oh-surface",
            )}
          >
            {inCollection ? <Check className="h-4 w-4" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
          </button>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-0.5 px-0.5">
        {name ? <span className="truncate text-[13px] font-semibold leading-tight text-oh-ink md:text-sm">{name}</span> : null}
        <span className="flex min-w-0 flex-col font-oh-mono tabular-nums lg:flex-row lg:items-baseline lg:justify-between lg:gap-1.5">
          <span className={cn("text-[13px] font-semibold leading-tight", price ? "text-oh-gold-ink" : "text-oh-faint")}>
            {price ?? "—"}
          </span>
          {code ? <span className="truncate text-[11.5px] leading-tight text-oh-subtle">{code}</span> : null}
        </span>
      </div>
    </div>
  );
});

/** Rareza + bloque, abajo a la izquierda del arte. */
function RarityBlock({ rarity, block, out }: { rarity?: string | null; block?: number | null; out?: boolean }) {
  const style = rarityStyle(rarity);
  const label = blockLabel(block);
  if (!style && !label) return null;
  return (
    <span className="pointer-events-none absolute bottom-1.5 left-1.5 flex items-center gap-1 md:bottom-2 md:left-2 md:gap-1.5">
      {style ? (
        <span
          title={style.label}
          className={cn(
            "flex h-6 min-w-6 items-center justify-center rounded-oh-badge px-1.5 text-xs font-black leading-none tracking-wide shadow-[0_2px_6px_rgb(0_0_0/0.45)] ring-2 ring-white md:h-7 md:min-w-7 md:px-2 md:text-[13px]",
            style.className,
          )}
        >
          {style.short}
        </span>
      ) : null}
      {label ? (
        <span
          title={out ? `Bloque ${label} · ya no se juega en Standard` : `Bloque ${label}`}
          className={cn(
            "flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-black leading-none shadow-[0_2px_6px_rgb(0_0_0/0.45)] ring-2 ring-white md:h-7 md:px-2.5 md:text-[12px] md:uppercase md:tracking-wide",
            out ? "bg-red-600 text-white" : "bg-neutral-900 text-white",
          )}
        >
          <span className="hidden md:inline">Bloque&nbsp;</span>
          {label}
        </span>
      ) : null}
    </span>
  );
}

/** Banda diagonal en la esquina de arriba a la derecha: «Rotada» (rojo vino) o «Baneada» (negro con filo rojo). */
function OutRibbon({ banned }: { banned: boolean }) {
  return (
    <span aria-hidden className="pointer-events-none absolute right-0 top-0 h-20 w-20 overflow-hidden md:h-24 md:w-24">
      <span
        className={cn(
          "absolute right-[-30px] top-[16px] w-[120px] rotate-45 py-[3px] text-center text-[9px] font-black uppercase leading-none tracking-[0.18em] text-white shadow-[0_2px_8px_rgb(0_0_0/0.45)] md:right-[-34px] md:top-[20px] md:w-[140px] md:py-1 md:text-[10.5px]",
          banned ? "border-y border-red-500 bg-neutral-950" : "bg-red-700",
        )}
      >
        {banned ? "Baneada" : "Rotada"}
      </span>
    </span>
  );
}
