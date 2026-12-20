"use client";

import { Layers, Printer, RotateCcw } from "lucide-react";
import type { DeckCard } from "@/types";
import { cn } from "@/lib/utils";
import { Button, EmptyState, Eyebrow } from "@/components/oh";
import type { PrintLanguage } from "@/store/printQueueStore";
import {
  PrintLanguageSegmented,
  ProxySelectedRow,
  cardsLabel,
  sheetsLabel,
} from "./ProxySelectedList";

/**
 * Panel lateral de escritorio (Noir & Oro, F4): lo elegido, idioma, totales y el gran «Generar PDF».
 * En celular esto vive en la barra fija de abajo + la hoja ProxiesDrawer.
 */
export function ProxySelectedPanel({
  proxies,
  totalCards,
  printLanguage,
  onPrintLanguageChange,
  onOpen,
  onPreview,
  onQuantityChange,
  onClear,
  onGenerate,
  className,
}: {
  proxies: DeckCard[];
  totalCards: number;
  printLanguage: PrintLanguage;
  onPrintLanguageChange: (value: PrintLanguage) => void;
  onOpen: (proxy: DeckCard) => void;
  onPreview: (proxy: DeckCard) => void;
  onQuantityChange: (cardId: number, quantity: number) => void;
  onClear: () => void;
  onGenerate: () => void;
  className?: string;
}) {
  const empty = proxies.length === 0;
  return (
    <aside
      aria-label="Tu hoja de proxies"
      className={cn(
        "h-full w-[340px] shrink-0 flex-col border-l border-oh-border bg-oh-surface lg:w-[380px] xl:w-[400px]",
        className,
      )}
    >
      <div className="flex shrink-0 flex-col gap-4 border-b border-oh-border px-6 pb-5 pt-6">
        <div className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <Eyebrow>Tu hoja</Eyebrow>
            <span className="font-oh-display text-[28px] leading-none text-oh-ink">Elegidas</span>
          </div>
          <span className="pb-0.5 font-oh-mono text-sm tabular-nums text-oh-subtle">{cardsLabel(totalCards)}</span>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-oh-subtle">Idioma de impresión</span>
          <PrintLanguageSegmented value={printLanguage} onChange={onPrintLanguageChange} full />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {empty ? (
          <EmptyState
            icon={<Layers className="h-6 w-6" aria-hidden />}
            title="Arma tus proxies"
            description="Haz clic en cualquier carta del catálogo para sumarla a tu hoja de impresión."
            className="py-16"
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {proxies.map((proxy, index) => (
              <ProxySelectedRow
                key={proxy.cardId}
                proxy={proxy}
                index={index}
                onOpen={() => onOpen(proxy)}
                onPreview={() => onPreview(proxy)}
                onQuantityChange={onQuantityChange}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="flex shrink-0 flex-col gap-3 border-t border-oh-border px-6 pb-6 pt-4">
        <dl className="flex items-center justify-between gap-3 text-sm">
          <div className="flex flex-col">
            <dt className="text-xs text-oh-subtle">Total</dt>
            <dd className="font-oh-mono font-semibold tabular-nums text-oh-ink">{cardsLabel(totalCards)}</dd>
          </div>
          <div className="flex flex-col items-end">
            <dt className="text-xs text-oh-subtle">Se imprimen en</dt>
            <dd className="font-oh-mono font-semibold tabular-nums text-oh-ink">{sheetsLabel(totalCards)}</dd>
          </div>
        </dl>
        <Button size="lg" block onClick={onGenerate} disabled={empty}>
          <Printer className="h-[18px] w-[18px]" aria-hidden />
          Generar PDF
        </Button>
        <Button variant="ghost" size="sm" onClick={onClear} disabled={empty} className="self-center text-oh-subtle">
          <RotateCcw className="h-4 w-4" aria-hidden />
          Vaciar la hoja
        </Button>
      </div>
    </aside>
  );
}
