"use client";

import { Printer, RotateCcw } from "lucide-react";
import type { DeckCard } from "@/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/oh";
import type { PrintLanguage } from "@/store/printQueueStore";
import {
  PrintLanguageSegmented,
  ProxySelectedRow,
  cardsLabel,
  sheetsLabel,
} from "./ProxySelectedList";

const STEPS = [
  { title: "Elige cartas", text: "Haz clic en una carta del catálogo para sumarla. Cada clic es una copia más." },
  { title: "Elige el idioma", text: "Inglés o español: así salen impresas." },
  { title: "Genera el PDF", text: "9 cartas por hoja tamaño carta, listas para recortar." },
];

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
        <h2 className="text-[22px] font-bold leading-tight text-oh-heading">Tu hoja</h2>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-oh-subtle">Idioma de impresión</span>
          <PrintLanguageSegmented value={printLanguage} onChange={onPrintLanguageChange} full />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {empty ? (
          // Vacío = cómo se usa en 3 pasos (más útil que un ícono con «Arma tus proxies»).
          <ol className="flex flex-col gap-4 px-2 py-6">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-oh-control border border-oh-border-strong bg-oh-bg text-[13px] font-bold tabular-nums text-oh-heading">
                  {i + 1}
                </span>
                <span className="flex min-w-0 flex-col gap-0.5 pt-0.5">
                  <span className="text-[15px] font-semibold text-oh-heading">{step.title}</span>
                  <span className="text-[13px] leading-snug text-oh-subtle">{step.text}</span>
                </span>
              </li>
            ))}
          </ol>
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
            <dd className="font-bold tabular-nums text-oh-ink">{cardsLabel(totalCards)}</dd>
          </div>
          <div className="flex flex-col items-end">
            <dt className="text-xs text-oh-subtle">Se imprimen en</dt>
            <dd className="font-bold tabular-nums text-oh-ink">{sheetsLabel(totalCards)}</dd>
          </div>
        </dl>
        <Button size="lg" block onClick={onGenerate} disabled={empty}>
          <Printer className="h-[18px] w-[18px]" aria-hidden />
          Generar PDF
        </Button>
        {empty ? (
          <p className="text-center text-[13px] text-oh-subtle">Agrega al menos una carta para generar el PDF.</p>
        ) : (
          <Button variant="ghost" size="sm" onClick={onClear} className="self-center text-oh-subtle">
            <RotateCcw className="h-4 w-4" aria-hidden />
            Vaciar la hoja
          </Button>
        )}
      </div>
    </aside>
  );
}
