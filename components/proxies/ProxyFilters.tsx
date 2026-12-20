"use client";

import React from "react";
import { FilterX, X } from "lucide-react";
import FiltersSidebar from "@/components/FiltersSidebar";
import { Button, IconButton, Sheet } from "@/components/oh";

/**
 * Filtros del catálogo de proxies (Noir & Oro, F4). Mismos filtros (FiltersSidebar «inline», compartido), dos formas:
 *   · Celular: hoja de pantalla completa con «Ver N cartas» fijo abajo.
 *   · Escritorio: columna lateral fija a la izquierda del catálogo.
 * FiltersSidebar es compartido: aquí solo se le quita su fondo blanco y su borde para que tome el de la superficie.
 */

type FiltersSidebarProps = React.ComponentProps<typeof FiltersSidebar>;
export type ProxyFilterValues = Omit<
  FiltersSidebarProps,
  "variant" | "hideHeader" | "contentClassName" | "isOpen" | "setIsOpen" | "ref"
>;

const NEUTRALIZE = "[&>div]:border-r-0 [&>div]:bg-transparent";

export function ProxyFiltersSheet({
  open,
  onOpenChange,
  filters,
  totalFilters,
  totalResults,
  onClear,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filters: ProxyFilterValues;
  totalFilters: number;
  totalResults: number;
  onClear: () => void;
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      full
      title="Filtros"
      description={totalFilters > 0 ? `${totalFilters} ${totalFilters === 1 ? "filtro activo" : "filtros activos"}` : undefined}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" onClick={onClear} disabled={totalFilters === 0} className="flex-1">
            <FilterX className="h-[18px] w-[18px]" aria-hidden />
            Quitar
          </Button>
          <Button size="lg" onClick={() => onOpenChange(false)} className="flex-[1.6]">
            Ver <span className="font-oh-mono tabular-nums">{totalResults.toLocaleString()}</span>{" "}
            {totalResults === 1 ? "carta" : "cartas"}
          </Button>
        </div>
      }
    >
      <div className={NEUTRALIZE}>
        <FiltersSidebar
          {...filters}
          variant="inline"
          hideHeader
          isOpen={open}
          setIsOpen={onOpenChange}
          contentClassName="flex flex-col gap-2 pb-2"
        />
      </div>
    </Sheet>
  );
}

export function ProxyFiltersPanel({
  filters,
  totalFilters,
  onClear,
  onClose,
}: {
  filters: ProxyFilterValues;
  totalFilters: number;
  onClear: () => void;
  onClose: () => void;
}) {
  return (
    <aside
      aria-label="Filtros"
      className="oh-fade hidden h-full w-[300px] shrink-0 flex-col border-r border-oh-border bg-oh-surface md:flex"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-oh-border px-5 py-4">
        <div className="flex min-w-0 flex-col">
          <span className="font-oh-display text-[22px] leading-tight text-oh-ink">Filtros</span>
          <span className="text-xs text-oh-subtle">
            {totalFilters > 0 ? `${totalFilters} ${totalFilters === 1 ? "activo" : "activos"}` : "Sin filtros"}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {totalFilters > 0 ? (
            <Button variant="ghost" size="sm" onClick={onClear}>
              <FilterX className="h-4 w-4" aria-hidden />
              Quitar
            </Button>
          ) : null}
          <IconButton aria-label="Cerrar filtros" tone="ghost" size="sm" onClick={onClose}>
            <X className="h-[18px] w-[18px]" aria-hidden />
          </IconButton>
        </div>
      </div>
      <div className={`min-h-0 flex-1 ${NEUTRALIZE}`}>
        <FiltersSidebar
          {...filters}
          variant="inline"
          hideHeader
          isOpen
          setIsOpen={(open) => {
            if (!open) onClose();
          }}
          contentClassName="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-2"
        />
      </div>
    </aside>
  );
}
