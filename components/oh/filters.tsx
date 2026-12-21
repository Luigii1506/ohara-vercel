"use client";

import React from "react";
import * as RD from "@radix-ui/react-dialog";
import { FilterX, SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button, Chip, DisplayTitle, IconButton } from "@/components/oh/primitives";
import { Sheet } from "@/components/oh/overlays";
import { useIsDesktop } from "@/components/oh/useMedia";

/**
 * Filtros estándar de la web pública (dueño 2026-12-20: «los de /lists son hermosos, estandarízalos»).
 * Las mismas piezas en /lists y en la carpeta (/lists/[id]):
 *  - `FiltersButton`: junto al buscador. Celular = botón redondo con el número; escritorio = «Filtros N».
 *  - `FilterPanel`: celular = hoja de pantalla completa; escritorio = panel a la derecha. Abajo «Limpiar» + «Ver N».
 *  - `FilterSection` (ícono + título) con `FilterChoice` (pastillas, una elegida).
 *  - `ActiveFilterChips`: lo que está prendido, cada uno con su ×, y «Limpiar todo».
 */

export const FILTER_INPUT =
  "h-12 w-full min-w-0 rounded-full border border-oh-border bg-oh-surface px-4 text-base text-oh-ink outline-none transition-colors placeholder:text-oh-faint focus:border-oh-gold focus:ring-2 focus:ring-oh-gold/30";

export function FiltersButton({
  count,
  onClick,
  className,
}: {
  count: number;
  onClick: () => void;
  className?: string;
}) {
  return (
    <>
      <IconButton
        aria-label={count > 0 ? `Filtros (${count})` : "Filtros"}
        onClick={onClick}
        className={cn(
          "relative h-12 w-12 shrink-0 md:hidden",
          count > 0 ? "border-transparent bg-oh-gold-soft text-oh-gold-ink" : "",
          className,
        )}
      >
        <SlidersHorizontal className="h-[18px] w-[18px]" />
        {count > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-oh-primary px-1 font-oh-mono text-[11px] font-semibold tabular-nums text-oh-on-primary">
            {count}
          </span>
        ) : null}
      </IconButton>
      <Button
        variant={count > 0 ? "primary" : "secondary"}
        onClick={onClick}
        className={cn("hidden h-12 shrink-0 md:inline-flex", className)}
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden />
        Filtros
        {count > 0 ? <span className="font-oh-mono text-xs tabular-nums opacity-80">{count}</span> : null}
      </Button>
    </>
  );
}

export function FilterSection({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-oh-ink">
        <span className="text-oh-subtle" aria-hidden>
          {icon}
        </span>
        {label}
      </h3>
      {children}
    </section>
  );
}

export type FilterOption<T extends string> = {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  count?: number;
  disabled?: boolean;
};

export function FilterChoice<T extends string>({
  options,
  value,
  onChange,
}: {
  options: FilterOption<T>[];
  value: string;
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <Chip
          key={option.value}
          active={value === option.value}
          disabled={option.disabled}
          onClick={() => onChange(option.value)}
          className="disabled:opacity-45"
        >
          {option.icon}
          {option.label}
          {option.count !== undefined ? (
            <span className="font-oh-mono text-xs tabular-nums opacity-70">{option.count}</span>
          ) : null}
        </Chip>
      ))}
    </div>
  );
}

export function FilterPanel({
  open,
  onOpenChange,
  title = "Filtros",
  description,
  onClear,
  canClear,
  applyLabel = "Aplicar filtros",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  onClear: () => void;
  canClear: boolean;
  /** Botón de abajo: «Ver 12 carpetas», «Ver 40 cartas»… */
  applyLabel?: string;
  children: React.ReactNode;
}) {
  const desktop = useIsDesktop();
  const content = <div className="flex flex-col gap-7 pb-2">{children}</div>;
  const footer = (
    <div className="flex gap-3">
      <Button variant="secondary" onClick={onClear} disabled={!canClear} className="flex-1">
        <FilterX className="h-4 w-4" aria-hidden />
        Limpiar
      </Button>
      <Button onClick={() => onOpenChange(false)} className="flex-[1.4]">
        {applyLabel}
      </Button>
    </div>
  );

  // Celular: hoja de pantalla completa con el botón fijo abajo. Escritorio: panel lateral a la derecha.
  if (!desktop) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange} title={title} description={description} footer={footer} full>
        {content}
      </Sheet>
    );
  }

  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="oh-overlay fixed inset-0 z-50 bg-black/30 backdrop-blur-[3px]" />
        <RD.Content className="fixed inset-y-3 right-3 z-50 flex w-[420px] max-w-[calc(100vw-1.5rem)] flex-col rounded-3xl border border-oh-border bg-oh-raised font-oh-sans text-oh-ink shadow-oh-pop outline-none duration-300 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:slide-out-to-right-8 data-[state=open]:slide-in-from-right-8">
          <div className="flex shrink-0 items-start justify-between gap-4 px-6 pb-4 pt-6">
            <div className="flex min-w-0 flex-col gap-1.5">
              <RD.Title asChild>
                <DisplayTitle as="h2" className="text-[28px]">
                  {title}
                </DisplayTitle>
              </RD.Title>
              {description ? (
                <RD.Description className="text-sm leading-relaxed text-oh-subtle">{description}</RD.Description>
              ) : (
                <RD.Description className="sr-only">{title}</RD.Description>
              )}
            </div>
            <RD.Close
              aria-label="Cerrar"
              className="oh-press -mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
            >
              <X className="h-5 w-5" aria-hidden />
            </RD.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">{content}</div>
          <div className="shrink-0 border-t border-oh-border px-6 py-4">{footer}</div>
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}

export type ActiveFilterChip = {
  key: string;
  label: React.ReactNode;
  onRemove: () => void;
  /** Muestra de color (filtro por color de carpeta). */
  swatch?: string;
};

/** Lo que está filtrado, cada uno con su ×. Celular: una fila que se desliza; escritorio: varias filas. */
export function ActiveFilterChips({
  chips,
  onClearAll,
  className,
}: {
  chips: ActiveFilterChip[];
  onClearAll: () => void;
  className?: string;
}) {
  if (chips.length === 0) return null;
  return (
    <div className={cn("oh-fade flex items-center gap-2", className)}>
      <div className="oh-scroll-x -mx-4 flex min-w-0 flex-1 items-center gap-2 px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
        {chips.map((chip) => (
          <Chip key={chip.key} active onRemove={chip.onRemove} title="Quitar filtro">
            {chip.swatch ? (
              <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: chip.swatch }} />
            ) : null}
            {chip.label}
          </Chip>
        ))}
      </div>
      <Button variant="ghost" size="sm" onClick={onClearAll} className="h-10 shrink-0 text-oh-live hover:bg-oh-live-soft">
        Limpiar todo
      </Button>
    </div>
  );
}
