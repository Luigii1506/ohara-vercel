"use client";

import { Eye, Images, Minus, Plus } from "lucide-react";
import type { DeckCard } from "@/types";
import { cn } from "@/lib/utils";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import { Segmented } from "@/components/oh";
import type { PrintLanguage } from "@/store/printQueueStore";
import { useProxyPrintStore } from "@/store/proxyPrintStore";
import { COLUMNS, sheetsFor } from "@/lib/print/proxyLayout";

/**
 * Piezas compartidas de la lista de proxies elegidas (Noir & Oro, F4): la usan el panel lateral de escritorio
 * (ProxySelectedPanel) y la hoja de celular (ProxiesDrawer). Misma forma en los dos: solo cambian de tamaño.
 */

/** Cuántas cartas caben por hoja y en qué papel: lo dicen los ajustes de impresión (se guardan en el navegador). */
export function useSheetInfo() {
  const settings = useProxyPrintStore((state) => state.settings);
  const perPage = COLUMNS * settings.rows;
  const paper = settings.paper === "a4" ? "A4" : "tamaño carta";
  return {
    perPage,
    sheetsLabel: (totalCards: number) => {
      const sheets = sheetsFor(totalCards, perPage);
      return `${sheets} ${sheets === 1 ? "hoja" : "hojas"} ${paper}`;
    },
  };
}

export function cardsLabel(totalCards: number): string {
  return `${totalCards} ${totalCards === 1 ? "carta" : "cartas"}`;
}

/** Idioma en el que se imprimen las cartas (mismo valor que el store de la cola de impresión). */
export function PrintLanguageSegmented({
  value,
  onChange,
  size = "sm",
  full,
  className,
  onBar,
}: {
  value: PrintLanguage;
  onChange: (value: PrintLanguage) => void;
  size?: "sm" | "md";
  full?: boolean;
  className?: string;
  onBar?: boolean;
}) {
  return (
    <Segmented<PrintLanguage>
      ariaLabel="Idioma de las cartas impresas"
      onBar={onBar}
      size={size}
      full={full}
      value={value}
      onChange={onChange}
      className={className}
      options={[
        { value: "en", label: "English" },
        { value: "es", label: "Español" },
      ]}
    />
  );
}

/** Fila de una carta elegida: miniatura (ver en grande), código + nombre (abre «Elige el arte») y −/N/+. */
export function ProxySelectedRow({
  proxy,
  index = 0,
  touch,
  onOpen,
  onPreview,
  onQuantityChange,
}: {
  proxy: DeckCard;
  index?: number;
  /** Celular: botones de 44 px. */
  touch?: boolean;
  onOpen: () => void;
  onPreview: () => void;
  onQuantityChange: (cardId: number, quantity: number) => void;
}) {
  const stepSize = touch ? "h-11 w-11" : "h-9 w-9";
  return (
    <li
      className="oh-rise flex items-center gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-2 pr-2.5 transition-colors hover:border-oh-border-strong"
      style={{ "--i": index } as React.CSSProperties}
    >
      <button
        type="button"
        onClick={onPreview}
        aria-label={`Ver ${proxy.name} en grande`}
        className="group/thumb oh-press oh-sheen relative w-12 shrink-0 overflow-hidden rounded-[6px] bg-oh-muted outline-none focus-visible:ring-2 focus-visible:ring-oh-primary"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={getOptimizedImageUrl(proxy.src, "small")}
          alt=""
          className="aspect-[5/7] w-full object-cover"
          loading={index < 12 ? "eager" : "lazy"}
          draggable={false}
        />
        <span className="absolute inset-0 flex items-center justify-center bg-oh-ink/0 text-oh-bg opacity-0 transition-all duration-200 group-hover/thumb:bg-oh-ink/35 group-hover/thumb:opacity-100">
          <Eye className="h-4 w-4" aria-hidden />
        </span>
      </button>

      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left outline-none focus-visible:underline"
      >
        <span className="text-xs font-medium tabular-nums text-oh-subtle">{proxy.code}</span>
        <span className="line-clamp-1 text-[15px] font-semibold leading-snug text-oh-ink md:text-sm">{proxy.name}</span>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-oh-gold-ink">
          <Images className="h-3.5 w-3.5" aria-hidden />
          Cambiar arte
        </span>
      </button>

      <div className="flex shrink-0 items-center gap-0.5 rounded-oh-control border border-oh-border-strong bg-oh-bg p-0.5">
        <button
          type="button"
          onClick={() => onQuantityChange(proxy.cardId, Math.max(0, proxy.quantity - 1))}
          aria-label={proxy.quantity <= 1 ? `Quitar ${proxy.name}` : `Una copia menos de ${proxy.name}`}
          className={cn(
            "oh-press flex items-center justify-center rounded-md text-oh-heading outline-none hover:bg-oh-surface focus-visible:ring-2 focus-visible:ring-oh-primary",
            stepSize,
          )}
        >
          <Minus className="h-4 w-4" aria-hidden />
        </button>
        <span
          key={proxy.quantity}
          aria-live="polite"
          className="min-w-[1.75rem] text-center text-sm font-bold tabular-nums text-oh-ink animate-in fade-in zoom-in-75 duration-200 motion-reduce:animate-none"
        >
          {proxy.quantity}
        </span>
        <button
          type="button"
          onClick={() => onQuantityChange(proxy.cardId, proxy.quantity + 1)}
          aria-label={`Una copia más de ${proxy.name}`}
          className={cn(
            // Neutro como el «−»: el ÚNICO botón principal del panel es «Generar PDF».
            "oh-press flex items-center justify-center rounded-md text-oh-heading outline-none hover:bg-oh-surface focus-visible:ring-2 focus-visible:ring-oh-primary",
            stepSize,
          )}
        >
          <Plus className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </li>
  );
}
