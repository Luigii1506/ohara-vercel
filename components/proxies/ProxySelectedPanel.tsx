"use client";

import { ClipboardPaste, Printer, RotateCcw } from "lucide-react";
import type { DeckCard } from "@/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/oh";
import type { PrintLanguage } from "@/store/printQueueStore";
import {
  PrintLanguageSegmented,
  ProxySelectedRow,
  cardsLabel,
  useSheetInfo,
} from "./ProxySelectedList";
import { useI18n } from "@/components/i18n/I18nProvider";

const STEPS = [
  {
    title: "Elige cartas",
    titleEn: "Pick cards",
    text: "Haz clic en una carta del catálogo para sumarla, o pega la lista de tu mazo.",
    textEn: "Click a card in the catalog to add it, or paste your deck list.",
  },
  {
    title: "Elige el arte",
    titleEn: "Choose the art",
    text: "Toca una carta de tu hoja para ver todas sus versiones.",
    textEn: "Tap a card in your sheet to see all its versions.",
  },
  {
    title: "Ajusta y descarga",
    titleEn: "Adjust and download",
    text: "Mueve las cartas para tu impresora y descarga el PDF listo para recortar.",
    textEn: "Move the cards to fit your printer and download the PDF ready to cut.",
  },
];

/**
 * Panel lateral de escritorio (Noir & Oro, F4): lo elegido («Pegar lista», tocar = «Elige el arte»), idioma, totales
 * y el gran «Imprimir / PDF» (abre el diálogo con la vista previa y los ajustes de la impresora).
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
  onPasteList,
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
  onPasteList: () => void;
  className?: string;
}) {
  const empty = proxies.length === 0;
  const { sheetsLabel } = useSheetInfo();
  const { tx, lang } = useI18n();
  return (
    <aside
      aria-label={tx("Tu hoja de proxies", "Your proxy sheet")}
      className={cn(
        "h-full w-[340px] shrink-0 flex-col border-l border-oh-border bg-oh-surface lg:w-[380px] xl:w-[400px]",
        className,
      )}
    >
      <div className="flex shrink-0 flex-col gap-4 border-b border-oh-border px-6 pb-5 pt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[22px] font-bold leading-tight text-oh-heading">{tx("Tu hoja", "Your sheet")}</h2>
          <Button variant="secondary" size="sm" onClick={onPasteList}>
            <ClipboardPaste className="h-4 w-4" aria-hidden />
            {tx("Pegar lista", "Paste list")}
          </Button>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-oh-subtle">{tx("Idioma de impresión", "Card language")}</span>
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
                  <span className="text-[15px] font-semibold text-oh-heading">{tx(step.title, step.titleEn)}</span>
                  <span className="text-[13px] leading-snug text-oh-subtle">{tx(step.text, step.textEn)}</span>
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
            <dd className="font-bold tabular-nums text-oh-ink">{cardsLabel(totalCards, lang)}</dd>
          </div>
          <div className="flex flex-col items-end">
            <dt className="text-xs text-oh-subtle">{tx("Se imprimen en", "Prints on")}</dt>
            <dd className="font-bold tabular-nums text-oh-ink">{sheetsLabel(totalCards)}</dd>
          </div>
        </dl>
        <Button size="lg" block onClick={onGenerate} disabled={empty}>
          <Printer className="h-[18px] w-[18px]" aria-hidden />
          {tx("Imprimir / PDF", "Print / PDF")}
        </Button>
        {empty ? (
          <p className="text-center text-[13px] text-oh-subtle">
            {tx("Agrega al menos una carta para generar el PDF.", "Add at least one card to create the PDF.")}
          </p>
        ) : (
          <Button variant="ghost" size="sm" onClick={onClear} className="self-center text-oh-subtle">
            <RotateCcw className="h-4 w-4" aria-hidden />
            {tx("Vaciar la hoja", "Clear the sheet")}
          </Button>
        )}
      </div>
    </aside>
  );
}
