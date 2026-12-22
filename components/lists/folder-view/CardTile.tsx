"use client";

import TcgplayerLogo from "@/components/Icons/TcgplayerLogo";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";
import { CardStatusBadges, needsPacking, type CardSaleState } from "./CardStatusBadges";

/**
 * Mosaico de carta de la carpeta (cuadrícula). Misma forma en celular y escritorio, solo cambia el tamaño:
 * arte con esquinas de 10 px, insignias de estado arriba, cantidad ×N, precio en mono oro.
 * Escritorio: sube y brilla al pasar el mouse (oh-lift + oh-sheen). Celular: se hunde al tocar (oh-press).
 */
export function CardTile({
  name,
  code,
  src,
  quantity,
  state,
  priceLabel,
  pricePrefix,
  tcgUrl,
  onOpen,
  index = 0,
}: {
  name: string;
  code: string;
  src: string;
  quantity: number;
  state: CardSaleState;
  /** Precio ya formateado (null = sin precio). */
  priceLabel: string | null;
  /** «Vendida en » / «Objetivo » / "". */
  pricePrefix?: string;
  tcgUrl?: string | null;
  onOpen: () => void;
  index?: number;
}) {
  const packing = needsPacking(state);
  const { tx } = useI18n();
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
      className="oh-rise group flex min-w-0 cursor-pointer flex-col gap-2 rounded-[14px] outline-none focus-visible:ring-2 focus-visible:ring-oh-gold"
      style={{ "--i": index } as React.CSSProperties}
    >
      <div
        className={cn(
          "oh-press oh-lift oh-sheen relative aspect-[63/88] w-full rounded-[10px] bg-oh-muted shadow-oh-xs",
          packing && "ring-2 ring-oh-warn ring-offset-2 ring-offset-oh-bg",
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={name}
          loading="lazy"
          className={cn("h-full w-full rounded-[10px] object-cover", state.isSold && "opacity-45 grayscale")}
        />
        <CardStatusBadges state={state} className="absolute left-1.5 top-1.5 z-10 max-w-[calc(100%-2.75rem)]" />
        {quantity > 1 ? (
          <span className="absolute right-1.5 top-1.5 z-10 flex h-6 min-w-6 items-center justify-center rounded-full bg-oh-gold px-1.5 font-oh-mono text-[11px] font-semibold tabular-nums text-oh-on-gold shadow-oh-xs">
            ×{quantity}
          </span>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-col gap-0.5 px-0.5">
        <span className="truncate text-[13px] font-semibold leading-snug text-oh-ink md:text-sm">{name}</span>
        <div className="flex min-w-0 items-center justify-between gap-1.5">
          <span className="truncate font-oh-mono text-[11px] tabular-nums text-oh-subtle md:text-xs">{code}</span>
          {tcgUrl ? (
            <a
              href={tcgUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(event) => event.stopPropagation()}
              title={tx("Ver en TCGplayer", "View on TCGplayer")}
              aria-label={tx("Ver en TCGplayer", "View on TCGplayer")}
              className="oh-press flex h-6 shrink-0 items-center gap-1 rounded-full border border-oh-border bg-oh-surface px-1.5 text-[11px] font-semibold text-oh-subtle hover:text-oh-ink"
            >
              <TcgplayerLogo className="h-3 w-auto" />
              <span className="hidden lg:inline">TCGplayer</span>
            </a>
          ) : null}
        </div>
        {priceLabel ? (
          <span
            className={cn(
              "truncate font-oh-mono text-[13px] font-semibold tabular-nums md:text-sm",
              state.isSold ? "text-oh-subtle" : state.isMissing ? "text-oh-warn" : "text-oh-gold-ink",
            )}
          >
            {pricePrefix}
            {priceLabel}
          </span>
        ) : (
          <span className="text-xs text-oh-faint">{tx("Sin precio", "No price")}</span>
        )}
      </div>
    </div>
  );
}
