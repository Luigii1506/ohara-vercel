"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * ‹ 3 / 22 › de la carpeta en celular, dentro de la barra de abajo (FolderSaleBar), junto a la venta. Antes iba en su
 * propio renglón debajo de la carpeta y le quitaba ~56 px de alto (dueño 2026-12-22: «las cartas se ven más pequeñas»).
 * Página 0 = cubierta. También se cambia deslizando la carpeta.
 */
export function FolderPageNav({
  page,
  totalPages,
  onPrev,
  onNext,
  className,
}: {
  page: number;
  totalPages: number;
  onPrev: () => void;
  onNext: () => void;
  className?: string;
}) {
  const { tx } = useI18n();
  const arrow =
    "oh-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-oh-control border border-oh-border-strong bg-oh-surface text-oh-ink outline-none hover:text-oh-gold-ink focus-visible:ring-2 focus-visible:ring-oh-gold disabled:pointer-events-none disabled:opacity-35";
  return (
    <div className={cn("flex shrink-0 items-center gap-1", className)}>
      <button type="button" onClick={onPrev} disabled={page <= 0} aria-label={tx("Página anterior", "Previous page")} className={arrow}>
        <ChevronLeft className="h-5 w-5" strokeWidth={2.25} aria-hidden />
      </button>
      <span className="min-w-[3.75rem] whitespace-nowrap text-center font-oh-mono text-[13px] tabular-nums text-oh-subtle" aria-live="polite">
        {page <= 0 ? (
          tx("Cubierta", "Cover")
        ) : (
          <>
            <span className="font-semibold text-oh-ink">{page}</span> / {totalPages}
          </>
        )}
      </span>
      <button
        type="button"
        onClick={onNext}
        disabled={page >= totalPages}
        aria-label={tx("Página siguiente", "Next page")}
        className={arrow}
      >
        <ChevronRight className="h-5 w-5" strokeWidth={2.25} aria-hidden />
      </button>
    </div>
  );
}
