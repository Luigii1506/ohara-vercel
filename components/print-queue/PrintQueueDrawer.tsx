"use client";

import { Printer, RotateCcw, Minus, Plus, Trash2, X } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/button";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { useMediaQuery } from "@/hooks/use-media-query";
import { usePrintQueueStore } from "@/store/printQueueStore";
import { generateProxySheetPdf } from "@/lib/print/generateProxySheetPdf";
import PrintLanguageToggle from "./PrintLanguageToggle";
import { useI18n } from "@/components/i18n/I18nProvider";

interface PrintQueueDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const PrintQueueDrawer: React.FC<PrintQueueDrawerProps> = ({
  isOpen,
  onClose,
}) => {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const { tx } = useI18n();
  const items = usePrintQueueStore((state) => state.items);
  const updateQuantity = usePrintQueueStore((state) => state.updateQuantity);
  const removeCard = usePrintQueueStore((state) => state.removeCard);
  const clearQueue = usePrintQueueStore((state) => state.clearQueue);
  const printLanguage = usePrintQueueStore((state) => state.printLanguage);
  const setPrintLanguage = usePrintQueueStore(
    (state) => state.setPrintLanguage
  );

  const totalCards = items.reduce((total, item) => total + item.quantity, 0);

  const handlePrintNow = () => {
    onClose();
    setTimeout(
      () => generateProxySheetPdf(items, { language: printLanguage }),
      350
    );
  };

  const content = (
    <>
      {/* Header */}
      <div className="sticky top-0 z-10 border-b border-oh-border/70 bg-oh-raised px-4 pb-4 pt-1 font-oh-sans text-oh-ink">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-oh-gold-soft">
                <Printer className="h-6 w-6 text-oh-gold-ink" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-oh-display text-xl font-semibold tracking-[-0.01em] text-oh-ink">
                  {tx("Cola de impresión", "Print queue")}
                </h2>
                <p className="text-xs text-oh-subtle">
                  {tx(
                    `${totalCards} ${totalCards === 1 ? "carta" : "cartas"}`,
                    `${totalCards} ${totalCards === 1 ? "card" : "cards"}`,
                  )}
                </p>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="oh-press flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-oh-border bg-oh-surface text-oh-subtle transition-colors hover:text-oh-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Stats Bar */}
        <div className="mt-3 flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-oh-badge bg-oh-gold-soft px-3 py-1.5">
            <Printer className="h-4 w-4 text-oh-gold-ink" aria-hidden />
            <span className="font-oh-mono text-sm font-bold tabular-nums text-oh-gold-ink">
              {totalCards}
            </span>
            <span className="text-xs text-oh-gold-ink/80">{tx("cartas", "cards")}</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-oh-badge bg-oh-muted px-3 py-1.5">
            <span className="font-oh-mono text-sm font-bold tabular-nums text-oh-ink">
              {Math.ceil(totalCards / 9)}
            </span>
            <span className="text-xs text-oh-subtle">
              {Math.ceil(totalCards / 9) === 1 ? tx("hoja", "sheet") : tx("hojas", "sheets")}
            </span>
          </div>
        </div>
        <PrintLanguageToggle
          value={printLanguage}
          onChange={setPrintLanguage}
          className="mt-3"
        />
      </div>

      {/* Scrollable Content */}
      <div
        className="overflow-y-auto overflow-x-hidden px-4 pb-4"
        style={{ maxHeight: "calc(92vh - 250px)" }}
      >
        {items.length === 0 ? (
          <div className="flex items-center justify-center py-8">
            <div className="max-w-sm mx-auto text-center p-8">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-oh-card bg-oh-gold-soft">
                <Printer className="h-6 w-6 text-oh-gold-ink" aria-hidden />
              </div>
              <h3 className="mb-2 font-oh-display text-2xl font-semibold text-oh-ink">
                {tx("Cola vacía", "Queue is empty")}
              </h3>
              <p className="text-[15px] leading-relaxed text-oh-subtle">
                {tx(
                  "Agrega cartas a la cola de impresión desde el modal de detalle en la lista de cartas.",
                  "Add cards to the print queue from the card detail window in the card list.",
                )}
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {items.map((item) => (
              <div
                key={item.cardId}
                className="relative rounded-xl border border-oh-border bg-oh-surface p-1.5 transition-shadow hover:shadow-oh-card"
              >
                <div className="aspect-[3/4] relative overflow-hidden rounded-lg">
                  <img
                    src={getOptimizedImageUrl(item.src, "small")}
                    alt={item.name}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <button
                    onClick={() => removeCard(item.cardId)}
                    className="oh-press absolute right-1 top-1 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-oh-surface/90 text-oh-live shadow-oh-xs backdrop-blur hover:bg-oh-surface"
                    aria-label={tx("Quitar carta de la cola", "Remove card from the queue")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-1.5">
                  <div className="flex items-center justify-between rounded-full bg-oh-primary px-1 py-1 text-oh-on-primary">
                    <button
                      onClick={() =>
                        updateQuantity(item.cardId, item.quantity - 1)
                      }
                      className="oh-press flex h-8 w-8 items-center justify-center rounded-full bg-oh-on-primary/15 hover:bg-oh-on-primary/25"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="font-oh-mono text-base font-bold tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() =>
                        updateQuantity(item.cardId, item.quantity + 1)
                      }
                      className="oh-press flex h-8 w-8 items-center justify-center rounded-full bg-oh-on-primary/15 hover:bg-oh-on-primary/25"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer with action buttons */}
      <div className="oh-safe-b sticky bottom-0 border-t border-oh-border/70 bg-oh-raised p-4">
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="lg"
            type="button"
            className="oh-press h-12 flex-1 rounded-full border border-oh-border bg-oh-surface font-semibold text-oh-live hover:bg-oh-live-soft"
            onClick={clearQueue}
            disabled={items.length === 0}
          >
            <RotateCcw className="h-4 w-4 mr-1.5" />
            {tx("Vaciar cola", "Clear queue")}
          </Button>

          <Button
            onClick={handlePrintNow}
            disabled={items.length === 0}
            size="lg"
            className="oh-press h-12 flex-1 rounded-full bg-oh-primary font-semibold text-oh-on-primary hover:bg-oh-primary hover:opacity-90 disabled:opacity-50"
          >
            <Printer className="h-4 w-4 mr-1.5" />
            {tx("Imprimir ahora", "Print now")}
          </Button>
        </div>
      </div>
    </>
  );

  // Desktop: a real, non-draggable modal (Radix Dialog composed directly,
  // not BaseDrawer's desktopModal mode) — BaseDrawer's drag-to-dismiss
  // handling captures the pointer on mousedown anywhere in its container,
  // which swallowed clicks on the close button for mouse users.
  if (isDesktop) {
    return (
      <DialogPrimitive.Root
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[6px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content
            className="fixed left-1/2 top-1/2 z-50 flex w-full max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[24px] border border-oh-border bg-oh-raised font-oh-sans text-oh-ink shadow-oh-pop data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
            style={{ maxHeight: "85vh" }}
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            <DialogPrimitive.Title className="sr-only">
              {tx("Cola de impresión", "Print queue")}
            </DialogPrimitive.Title>
            {content}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    );
  }

  return (
    <BaseDrawer isOpen={isOpen} onClose={onClose} maxHeight="92vh">
      {content}
    </BaseDrawer>
  );
};

export default PrintQueueDrawer;
