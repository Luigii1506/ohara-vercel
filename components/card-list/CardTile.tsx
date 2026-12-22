"use client";

import React from "react";
import { Check, Plus } from "lucide-react";
import LazyImage from "@/components/LazyImage";
import { cn } from "@/lib/utils";
import { blockLabel, rarityStyle } from "@/components/card-list/rarity";
import { BlockFruit } from "@/components/card-list/BlockFruit";
import type { StandardStatus } from "@/lib/cards/legality";
import { useI18n } from "@/components/i18n/I18nProvider";
import type { Lang } from "@/lib/i18n/lang";

/**
 * Mosaico de carta Noir & Oro (docs/DESIGN_NOIR_ORO.md F2). Misma FORMA en celular y escritorio (solo cambia
 * de tamaño): arte con esquinas suaves, nombre, precio en mono oro y código. Escritorio: se levanta y le cruza
 * un brillo al pasar el mouse. Celular: se hunde al tocarla.
 * Junto al nombre, debajo del arte (dueño 2026-12-21: «que esté gritando» pero sin tapar la carta): la sigla de la
 * rareza en su color (C, UC, R, SR, SEC, L, P…) y el bloque como la fruta del diablo de la carta (1–5 o X; roja si ya
 * no se juega).
 * La que no se juega en Standard: el arte en gris (vuelve a color al pasar el mouse) y una banda en la esquina
 * «Rotada» / «Baneada» (dueño 2026-12-21: «que se note que no son legales, vistoso y elegante»).
 */

/** Etiqueta corta de la versión (AA, Manga, SP…) para la esquina del arte. */
export function versionTag(alternateArt?: string | null, lang: Lang = "es"): string | null {
  if (!alternateArt) return null;
  const value = alternateArt.toLowerCase();
  if (value.includes("manga")) return "Manga";
  if (value.includes("alternate")) return "AA";
  if (value.includes("special")) return "SP";
  if (value.includes("treasure")) return "TR";
  if (value.includes("serial")) return "Serial";
  if (value.includes("reprint")) return "Reprint";
  if (value.includes("winner")) return "Winner";
  if (value.includes("anniversary")) return lang === "en" ? "Anniv." : "Aniv.";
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
  const { tx, lang } = useI18n();
  const out = status === "rotated" || status === "banned";
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={[name, code, price, status === "banned" ? tx("baneada", "banned") : status === "rotated" ? tx("rotada", "rotated") : null].filter(Boolean).join(" · ")}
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
          alt={name ?? code ?? tx("Carta", "Card")}
          className={cn(
            "w-full transition-[filter,opacity] duration-300",
            out && "opacity-75 grayscale-[0.85] group-hover:opacity-100 group-hover:grayscale-0",
          )}
          priority={priority}
          size={imageSize}
        />
        {out ? <OutRibbon banned={status === "banned"} lang={lang} /> : null}
        {tag ? (
          <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-oh-badge bg-oh-gold px-2 py-0.5 text-[10.5px] font-bold leading-4 text-oh-on-gold shadow-oh-xs">
            {tag}
          </span>
        ) : null}
        {onToggleCollection ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onToggleCollection(event);
            }}
            aria-label={inCollection ? tx("En tu colección", "In your collection") : tx("Agregar a tu colección", "Add to your collection")}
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
        <span className="flex min-w-0 items-center gap-1.5">
          {name ? <span className="min-w-0 flex-1 truncate text-[13px] font-semibold leading-tight text-oh-ink md:text-sm">{name}</span> : null}
          <RarityBlock rarity={rarity} block={block} out={out} lang={lang} />
        </span>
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

/**
 * Rareza + bloque junto al nombre, DEBAJO de la carta (dueño 2026-12-21: «que no cubran la carta»): la fruta del diablo
 * del bloque y la sigla de la rareza en su color.
 */
function RarityBlock({ rarity, block, out, lang }: { rarity?: string | null; block?: number | null; out?: boolean; lang: Lang }) {
  const style = rarityStyle(rarity);
  const label = blockLabel(block);
  if (!style && !label) return null;
  return (
    <span
      title={[
        style?.label,
        label
          ? lang === "en"
            ? `Block ${label}${out ? " · no longer legal" : ""}`
            : `Bloque ${label}${out ? " · ya no se juega" : ""}`
          : null,
      ]
        .filter(Boolean)
        .join(" · ")}
      className="ml-auto inline-flex shrink-0 items-center gap-1"
    >
      {style ? (
        <span className={cn("text-xs font-extrabold leading-none tracking-wide md:text-[13px]", style.className)}>{style.short}</span>
      ) : null}
      {label ? <BlockFruit label={label} out={out} lang={lang} className="h-5 w-5 md:h-[22px] md:w-[22px]" /> : null}
    </span>
  );
}

/** Banda diagonal en la esquina de arriba a la derecha: «Rotada» (rojo vino) o «Baneada» (negro con filo rojo). */
function OutRibbon({ banned, lang }: { banned: boolean; lang: Lang }) {
  return (
    <span aria-hidden className="pointer-events-none absolute right-0 top-0 h-20 w-20 overflow-hidden md:h-24 md:w-24">
      <span
        className={cn(
          "absolute right-[-30px] top-[16px] w-[120px] rotate-45 py-[3px] text-center text-[9px] font-black uppercase leading-none tracking-[0.18em] text-white shadow-[0_2px_8px_rgb(0_0_0/0.45)] md:right-[-34px] md:top-[20px] md:w-[140px] md:py-1 md:text-[10.5px]",
          banned ? "border-y border-red-500 bg-neutral-950" : "bg-red-700",
        )}
      >
        {banned ? (lang === "en" ? "Banned" : "Baneada") : lang === "en" ? "Rotated" : "Rotada"}
      </span>
    </span>
  );
}
