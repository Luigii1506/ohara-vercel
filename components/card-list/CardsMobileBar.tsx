"use client";

import React from "react";
import { ArrowUp, ArrowUpDown, Eye, LayoutGrid, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/oh/primitives";
import { ActionMenu, Sheet } from "@/components/oh/overlays";
import { ShowOptions, showSummary, type ShowToggle } from "@/components/oh/cardFilterPickers";
import { cn } from "@/lib/utils";

/**
 * Celular, al bajar por las cartas (dueño 2026-12-21, diseño «Al bajar»): arriba se esconde el título y los filtros para
 * que se vean más cartas —el BUSCADOR se queda flotando arriba (dueño 2026-12-22)— y abajo flota esta barra marina con lo
 * que se usa sin regresar: Arriba (al principio de la lista), Ordenar, Mostrar (Solo legales · Solo cartas base), Vista
 * (Imágenes · Alternas · Descripción) y Filtros (con su número). Solo en celular, encima de las pestañas de abajo
 * (`--oh-tabbar-h`).
 */
export function CardsMobileBar({
  visible,
  onTop,
  sortOptions,
  sortValue,
  sortDefault,
  onSortChange,
  legal,
  baseOnly,
  filterCount,
  onOpenFilters,
  totalResults,
  viewOptions,
  viewValue,
  onViewChange,
}: {
  visible: boolean;
  onTop: () => void;
  viewOptions: { value: string; label: string }[];
  viewValue: string;
  onViewChange: (value: string) => void;
  sortOptions: { value: string; label: string }[];
  sortValue: string;
  sortDefault: string;
  onSortChange: (value: string) => void;
  legal?: ShowToggle;
  baseOnly?: ShowToggle;
  /** Todo lo filtrado (a la vista y en el panel). */
  filterCount: number;
  onOpenFilters: () => void;
  totalResults?: number;
}) {
  const [showOpen, setShowOpen] = React.useState(false);
  const showOn = !!showSummary(legal, baseOnly);
  const sortChanged = sortValue !== sortDefault;
  const applyLabel =
    typeof totalResults === "number"
      ? `Ver ${totalResults.toLocaleString("es-MX")} ${totalResults === 1 ? "carta" : "cartas"}`
      : "Listo";

  return (
    <>
      <nav
        aria-label="Buscar y filtrar"
        aria-hidden={!visible || undefined}
        className={cn(
          "fixed inset-x-3 bottom-[calc(var(--oh-tabbar-h,64px)+env(safe-area-inset-bottom)+11px)] z-40 grid grid-cols-5 rounded-[14px] bg-oh-bar p-1 text-oh-on-bar shadow-[0_10px_30px_-8px_rgb(16_38_66/0.55),0_2px_6px_rgb(0_0_0/0.12)] transition-[transform,opacity] duration-300 ease-oh motion-reduce:transition-none md:hidden",
          visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-[calc(100%+24px)] opacity-0",
        )}
      >
        <BarButton icon={<ArrowUp className="h-5 w-5" aria-hidden />} label="Arriba" onClick={onTop} tabIndex={visible ? 0 : -1} />
        <ActionMenu
          title="Ordenar por"
          items={sortOptions.map((option) => ({
            label: option.label,
            selected: option.value === sortValue,
            onSelect: () => onSortChange(option.value),
          }))}
          trigger={
            <BarButton
              icon={<ArrowUpDown className="h-5 w-5" aria-hidden />}
              label="Ordenar"
              dot={sortChanged}
              tabIndex={visible ? 0 : -1}
            />
          }
        />
        {legal || baseOnly ? (
          <BarButton
            icon={<Eye className="h-5 w-5" aria-hidden />}
            label="Mostrar"
            dot={showOn}
            onClick={() => setShowOpen(true)}
            tabIndex={visible ? 0 : -1}
          />
        ) : (
          <span />
        )}
        <ActionMenu
          title="Vista"
          items={viewOptions.map((option) => ({
            label: option.label,
            selected: option.value === viewValue,
            onSelect: () => onViewChange(option.value),
          }))}
          trigger={
            <BarButton
              icon={<LayoutGrid className="h-5 w-5" aria-hidden />}
              label="Vista"
              dot={viewValue !== viewOptions[0]?.value}
              tabIndex={visible ? 0 : -1}
            />
          }
        />
        <BarButton
          icon={<SlidersHorizontal className="h-5 w-5" aria-hidden />}
          label="Filtros"
          badge={filterCount}
          onClick={onOpenFilters}
          tabIndex={visible ? 0 : -1}
        />
      </nav>
      <Sheet
        open={showOpen}
        onOpenChange={setShowOpen}
        title="Mostrar"
        footer={
          <div className="flex justify-end">
            <Button onClick={() => setShowOpen(false)} className="px-6">
              {applyLabel}
            </Button>
          </div>
        }
      >
        <ShowOptions legal={legal} baseOnly={baseOnly} />
      </Sheet>
    </>
  );
}

const BarButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: React.ReactNode; label: string; dot?: boolean; badge?: number }
>(function BarButton({ icon, label, dot, badge, className, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        "oh-press relative flex h-14 flex-col items-center justify-center gap-1 rounded-[10px] text-[11px] font-semibold text-oh-on-bar outline-none active:bg-white/10 focus-visible:ring-2 focus-visible:ring-oh-gold",
        className,
      )}
      {...props}
    >
      <span className="relative">
        {icon}
        {badge ? (
          <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-oh-gold px-1 text-[10px] font-bold tabular-nums text-oh-on-gold">
            {badge}
          </span>
        ) : dot ? (
          <span aria-hidden className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-oh-gold ring-2 ring-oh-bar" />
        ) : null}
      </span>
      {label}
    </button>
  );
});
