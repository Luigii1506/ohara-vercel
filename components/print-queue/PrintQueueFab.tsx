"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Printer, Eye, Trash2 } from "lucide-react";
import { usePrintQueueStore } from "@/store/printQueueStore";
import { generateProxySheetPdf } from "@/lib/print/generateProxySheetPdf";
import PrintQueueDrawer from "./PrintQueueDrawer";
import { useI18n } from "@/components/i18n/I18nProvider";

const PrintQueueFab = () => {
  const items = usePrintQueueStore((state) => state.items);
  const clearQueue = usePrintQueueStore((state) => state.clearQueue);
  const printLanguage = usePrintQueueStore((state) => state.printLanguage);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { tx } = useI18n();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  // En /proxies (celular) la página trae su propia barra de abajo: el botón se iría encima.
  const onProxies = (usePathname() ?? "").startsWith("/proxies");

  const totalCards = items.reduce((total, item) => total + item.quantity, 0);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isMenuOpen]);

  useEffect(() => {
    if (totalCards === 0) {
      setIsMenuOpen(false);
    }
  }, [totalCards]);

  if (totalCards === 0) return null;

  return (
    <>
      <div
        ref={containerRef}
        className={cn(
          "fixed bottom-[calc(var(--oh-tabbar-h)+16px+env(safe-area-inset-bottom))] left-4 z-50 font-oh-sans md:bottom-8 md:left-8",
          onProxies && "hidden md:block",
        )}
      >
        {isMenuOpen && (
          <div className="oh-fade absolute bottom-[calc(100%+12px)] left-0 w-60 overflow-hidden rounded-oh-card border border-oh-border bg-oh-raised text-oh-ink shadow-oh-pop">
            <button
              onClick={() => {
                setIsMenuOpen(false);
                generateProxySheetPdf(items, { language: printLanguage });
              }}
              className="flex min-h-[48px] w-full items-center gap-3 px-4 text-sm font-semibold text-oh-ink transition-colors hover:bg-oh-muted"
            >
              <Printer className="h-4 w-4 text-oh-gold-ink" aria-hidden />
              {tx("Imprimir ahora", "Print now")}
            </button>
            <button
              onClick={() => {
                setIsMenuOpen(false);
                setIsDrawerOpen(true);
              }}
              className="flex min-h-[48px] w-full items-center gap-3 border-t border-oh-border/70 px-4 text-sm font-semibold text-oh-ink transition-colors hover:bg-oh-muted"
            >
              <Eye className="h-4 w-4 text-oh-subtle" aria-hidden />
              {tx(`Ver cola (${totalCards})`, `View queue (${totalCards})`)}
            </button>
            <button
              onClick={() => {
                setIsMenuOpen(false);
                clearQueue();
              }}
              className="flex min-h-[48px] w-full items-center gap-3 border-t border-oh-border/70 px-4 text-sm font-semibold text-oh-live transition-colors hover:bg-oh-live-soft"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
              {tx("Eliminar cola", "Delete queue")}
            </button>
          </div>
        )}

        <button
          onClick={() => setIsMenuOpen((prev) => !prev)}
          className="oh-press oh-rise relative flex h-14 w-14 items-center justify-center rounded-full bg-oh-primary text-oh-on-primary shadow-oh-pop transition-opacity hover:opacity-90"
          aria-label={tx("Cola de impresión", "Print queue")}
        >
          <Printer className="h-6 w-6" aria-hidden />
          <div className="absolute -right-1 -top-1 flex h-6 min-w-[24px] items-center justify-center rounded-full border-2 border-oh-bg bg-oh-gold px-1 font-oh-mono text-[11px] font-bold text-oh-on-gold">
            {totalCards}
          </div>
        </button>
      </div>

      <PrintQueueDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
      />
    </>
  );
};

export default PrintQueueFab;
