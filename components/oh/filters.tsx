"use client";

import React from "react";
import * as RD from "@radix-ui/react-dialog";
import * as RP from "@radix-ui/react-popover";
import { ArrowUpDown, Check, ChevronDown, FilterX, Search, SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button, Chip, DisplayTitle, IconButton, SearchField } from "@/components/oh/primitives";
import { ActionMenu, Sheet } from "@/components/oh/overlays";
import { useIsDesktop } from "@/components/oh/useMedia";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Filtros estándar de la web pública (dueño 2026-12-20: «los de /lists son hermosos, estandarízalos»).
 * Las mismas piezas en /lists y en la carpeta (/lists/[id]):
 *  - `FiltersButton`: junto al buscador. Celular = botón redondo con el número; escritorio = «Filtros N».
 *  - `FilterPanel`: celular = hoja de pantalla completa; escritorio = panel a la derecha. Abajo «Limpiar» + «Ver N».
 *  - `FilterSection` (ícono + título) con `FilterChoice` (pastillas, una elegida).
 *  - `ActiveFilterChips`: lo que está prendido, cada uno con su ×, y «Limpiar todo».
 *  - `SortButton`: el orden es SU PROPIO botón junto a «Filtros» (dueño 2026-12-21), nunca dentro del panel.
 *  - `FilterDropdown`: un filtro importante A LA VISTA (p. ej. «Código» en cartas): menú en escritorio, hoja en celular.
 */

export const FILTER_INPUT =
  "h-12 w-full min-w-0 rounded-oh-control border border-oh-border-strong bg-oh-surface px-4 text-base text-oh-ink outline-none transition-colors placeholder:text-oh-faint focus:border-oh-primary focus:ring-2 focus:ring-oh-primary/15";

export function FiltersButton({
  count,
  onClick,
  label: labelProp,
  className,
}: {
  count: number;
  onClick: () => void;
  /** Escritorio: «Filtros» o «Más filtros» (cuando los importantes ya están a la vista). */
  label?: string;
  className?: string;
}) {
  const { tx } = useI18n();
  const label = labelProp ?? tx("Filtros", "Filters");
  return (
    <>
      <IconButton
        aria-label={count > 0 ? `${label} (${count})` : label}
        onClick={onClick}
        className={cn(
          "relative h-12 w-12 shrink-0 md:hidden",
          count > 0 ? "border-transparent bg-oh-primary text-oh-on-primary" : "",
          className,
        )}
      >
        <SlidersHorizontal className="h-[18px] w-[18px]" />
        {count > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-oh-gold px-1 font-oh-mono text-[11px] font-bold tabular-nums text-oh-on-gold">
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
        {label}
        {count > 0 ? <span className="font-oh-mono text-xs tabular-nums opacity-80">{count}</span> : null}
      </Button>
    </>
  );
}

/**
 * «Ordenar»: botón propio junto a «Filtros» (dueño 2026-12-21: «no me gusta que esté dentro de Filtros»).
 * Celular = botón cuadrado con ícono; escritorio = «Ordenar» o el orden elegido. Abre menú (escritorio) u hoja (celular)
 * con palomita en el actual. Con un orden distinto al de siempre se pinta como «Filtros» con algo prendido.
 */
export function SortButton<T extends string>({
  options,
  value,
  onChange,
  defaultValue,
  chip,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** El orden de siempre: con él el botón dice solo «Ordenar». */
  defaultValue?: T;
  /** Como pastilla (h-10), para ir en la fila de `CardQuickFilters` en celular. */
  chip?: boolean;
  className?: string;
}) {
  const { tx } = useI18n();
  const current = options.find((option) => option.value === value);
  const changed = defaultValue !== undefined && value !== defaultValue;
  const sortWord = tx("Ordenar", "Sort");
  const text = changed && current ? current.label : sortWord;
  const sortedBy = current ? tx(`Ordenar: ${current.label}`, `Sort: ${current.label}`) : sortWord;
  if (chip) {
    return (
      <ActionMenu
        title={tx("Ordenar por", "Sort by")}
        items={options.map((option) => ({
          label: option.label,
          selected: option.value === value,
          onSelect: () => onChange(option.value),
        }))}
        trigger={
          <Chip active={changed} aria-label={sortedBy} className={className}>
            <ArrowUpDown className="h-4 w-4" aria-hidden />
            <span className="max-w-[130px] truncate">{text}</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden />
          </Chip>
        }
      />
    );
  }
  return (
    <ActionMenu
      title={tx("Ordenar por", "Sort by")}
      items={options.map((option) => ({
        label: option.label,
        selected: option.value === value,
        onSelect: () => onChange(option.value),
      }))}
      trigger={
        <Button
          type="button"
          variant={changed ? "primary" : "secondary"}
          aria-label={sortedBy}
          title={sortedBy}
          className={cn("h-12 w-12 shrink-0 px-0 md:w-auto md:max-w-[240px] md:px-4", className)}
        >
          <ArrowUpDown className="h-[18px] w-[18px] shrink-0 md:h-4 md:w-4" aria-hidden />
          <span className="hidden truncate md:inline">{text}</span>
        </Button>
      }
    />
  );
}

/**
 * Filtro importante a la vista, fuera del panel (dueño 2026-12-21: «visibles los filtros más importantes, como el código»).
 * Botón con lo elegido («Código» · «OP01» · «OP01 +2»); escritorio = menú bajo el botón, celular = hoja con «Listo».
 * Adentro va la MISMA pieza del panel (p. ej. `FilterMultiChoice`).
 */
export function FilterDropdown({
  label,
  icon,
  summary,
  active,
  onClear,
  applyLabel: applyLabelProp,
  children,
  className,
}: {
  label: string;
  icon?: React.ReactNode;
  /** Lo elegido, en corto. Vacío = solo `label`. */
  summary?: React.ReactNode;
  active: boolean;
  onClear?: () => void;
  /** Botón de la hoja en celular: «Listo» o «Ver 240 cartas». */
  applyLabel?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { tx } = useI18n();
  const applyLabel = applyLabelProp ?? tx("Listo", "Done");
  const desktop = useIsDesktop();
  const [open, setOpen] = React.useState(false);
  const trigger = (
    // En escritorio el que abre es `RP.Trigger` (un onClick propio lo volvería a cerrar); en celular, este.
    <Chip active={active} aria-haspopup="dialog" aria-expanded={open} className={className} onClick={desktop ? undefined : () => setOpen(true)}>
      {icon}
      {active && summary ? summary : label}
      <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden />
    </Chip>
  );
  const clear =
    active && onClear ? (
      <button
        type="button"
        onClick={onClear}
        className="text-sm font-semibold text-oh-gold-ink underline-offset-4 hover:underline"
      >
        {tx("Quitar", "Clear")}
      </button>
    ) : null;

  if (desktop) {
    return (
      <RP.Root open={open} onOpenChange={setOpen}>
        <RP.Trigger asChild>{trigger}</RP.Trigger>
        <RP.Portal>
          <RP.Content
            align="start"
            sideOffset={8}
            collisionPadding={16}
            className="oh-fade z-50 flex max-h-[min(70vh,520px)] w-[380px] flex-col gap-3 overflow-y-auto rounded-oh-card border border-oh-border bg-oh-raised p-4 font-oh-sans text-oh-ink shadow-oh-pop outline-none"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-oh-ink">{label}</span>
              {clear}
            </div>
            {children}
          </RP.Content>
        </RP.Portal>
      </RP.Root>
    );
  }
  return (
    <>
      {trigger}
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={label}
        footer={
          <div className="flex items-center justify-between gap-3">
            {clear ?? <span />}
            <Button onClick={() => setOpen(false)} className="px-6">
              {applyLabel}
            </Button>
          </div>
        }
      >
        {children}
      </Sheet>
    </>
  );
}

/**
 * La barra de TODAS las páginas con filtros: buscador + «Filtros». Busca mientras escribes; con `debounceMs` espera
 * a que dejes de escribir (búsquedas que van al servidor). Enter busca al instante.
 */
export function SearchFilterBar({
  value,
  onChange,
  placeholder,
  count,
  onOpenFilters,
  debounceMs,
  sort,
  filtersLabel,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  count: number;
  onOpenFilters: () => void;
  debounceMs?: number;
  /** «Más filtros» cuando los importantes ya están a la vista. */
  filtersLabel?: string;
  /** `SortButton` de la página: va entre el buscador y «Filtros». */
  sort?: React.ReactNode;
  className?: string;
}) {
  const [draft, setDraft] = React.useState(value);
  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;
  React.useEffect(() => setDraft(value), [value]);
  React.useEffect(() => {
    if (!debounceMs || draft === value) return;
    const timer = window.setTimeout(() => onChangeRef.current(draft), debounceMs);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, debounceMs]);

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        onChange(draft);
      }}
      className={cn("flex min-w-0 items-center gap-2", className)}
    >
      <SearchField
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          if (!debounceMs) onChange(event.target.value);
        }}
        onClear={() => {
          setDraft("");
          onChange("");
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        enterKeyHint="search"
        autoComplete="off"
        wrapperClassName="min-w-0 flex-1"
      />
      {sort}
      <FiltersButton count={count} onClick={onOpenFilters} label={filtersLabel} />
    </form>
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

/**
 * Varias elegidas (pastillas). Listas largas (sets, familias…): buscador propio + las primeras `limit` y «Ver todas».
 * Lo elegido siempre se ve aunque esté más abajo de la lista.
 */
export function FilterMultiChoice({
  options,
  selected,
  onChange,
  searchable,
  searchPlaceholder: searchPlaceholderProp,
  limit,
  disabledValues,
  swatchOf,
}: {
  options: { value: string; label: React.ReactNode; search?: string }[];
  selected: string[];
  onChange: (next: string[]) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  limit?: number;
  disabledValues?: string[];
  swatchOf?: (value: string) => string | undefined;
}) {
  const { tx } = useI18n();
  const searchPlaceholder = searchPlaceholderProp ?? tx("Buscar…", "Search…");
  const [query, setQuery] = React.useState("");
  const [showAll, setShowAll] = React.useState(false);
  const q = query.trim().toLowerCase();
  const matches = q
    ? options.filter((option) =>
        (option.search ?? (typeof option.label === "string" ? option.label : option.value)).toLowerCase().includes(q) ||
        option.value.toLowerCase().includes(q),
      )
    : options;
  const cut = !q && !showAll && limit !== undefined && matches.length > limit;
  let visible = cut ? matches.slice(0, limit) : matches;
  if (cut) {
    const hidden = matches.filter((option) => selected.includes(option.value) && !visible.includes(option));
    visible = [...hidden, ...visible];
  }
  const toggle = (value: string) =>
    onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);

  return (
    <div className="flex flex-col gap-3">
      {searchable ? (
        <label className="flex h-10 items-center gap-2 rounded-oh-control border border-oh-border-strong bg-oh-surface px-3 text-oh-subtle focus-within:border-oh-primary focus-within:ring-2 focus-within:ring-oh-primary/15">
          <Search className="h-4 w-4 shrink-0" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={searchPlaceholder}
            className="h-full min-w-0 flex-1 bg-transparent text-sm text-oh-ink outline-none placeholder:text-oh-subtle [&::-webkit-search-cancel-button]:hidden"
          />
        </label>
      ) : null}
      {visible.length === 0 ? (
        <p className="text-sm text-oh-subtle">{tx(`Nada con «${query}».`, `Nothing matches “${query}”.`)}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {visible.map((option) => {
            const swatch = swatchOf?.(option.value);
            return (
              <Chip
                key={option.value}
                active={selected.includes(option.value)}
                disabled={disabledValues?.includes(option.value)}
                onClick={() => toggle(option.value)}
                className="disabled:opacity-45"
              >
                {swatch ? (
                  <span aria-hidden className="h-3 w-3 rounded-full ring-1 ring-black/10" style={{ backgroundColor: swatch }} />
                ) : null}
                {option.label}
              </Chip>
            );
          })}
        </div>
      )}
      {cut || (showAll && !q && limit !== undefined && matches.length > limit) ? (
        <button
          type="button"
          onClick={() => setShowAll((value) => !value)}
          className="self-start text-sm font-semibold text-oh-gold-ink underline-offset-4 hover:underline"
        >
          {showAll ? tx("Ver menos", "Show less") : tx(`Ver todas (${matches.length})`, `Show all (${matches.length})`)}
        </button>
      ) : null}
    </div>
  );
}

/** Interruptor dentro del panel (p. ej. «Solo cartas base»): renglón con casilla. */
export function FilterToggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: React.ReactNode;
  hint?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="oh-press flex min-h-12 w-full items-center gap-3 rounded-oh-control border border-oh-border-strong bg-oh-surface px-4 py-2.5 text-left outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-gold"
    >
      <span
        aria-hidden
        className={cn(
          "flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors",
          checked ? "border-oh-primary bg-oh-primary text-oh-on-primary" : "border-oh-border-strong bg-oh-surface",
        )}
      >
        {checked ? <Check className="h-3.5 w-3.5" /> : null}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-semibold text-oh-ink">{label}</span>
        {hint ? <span className="text-xs text-oh-subtle">{hint}</span> : null}
      </span>
    </button>
  );
}

export function FilterPanel({
  open,
  onOpenChange,
  title: titleProp,
  description,
  onClear,
  canClear,
  applyLabel: applyLabelProp,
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
  const { tx } = useI18n();
  const title = titleProp ?? tx("Filtros", "Filters");
  const applyLabel = applyLabelProp ?? tx("Aplicar filtros", "Apply filters");
  const desktop = useIsDesktop();
  const content = <div className="flex flex-col gap-7 pb-2">{children}</div>;
  const footer = (
    <div className="flex gap-3">
      <Button variant="secondary" onClick={onClear} disabled={!canClear} className="flex-1">
        <FilterX className="h-4 w-4" aria-hidden />
        {tx("Limpiar", "Clear")}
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
        <RD.Content className="fixed inset-y-3 right-3 z-50 flex w-[420px] max-w-[calc(100vw-1.5rem)] flex-col rounded-oh-modal border border-oh-border bg-oh-raised font-oh-sans text-oh-ink shadow-oh-pop outline-none duration-300 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:slide-out-to-right-8 data-[state=open]:slide-in-from-right-8">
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
              aria-label={tx("Cerrar", "Close")}
              className="oh-press -mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-oh-control text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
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
  hideClear,
  className,
}: {
  chips: ActiveFilterChip[];
  onClearAll: () => void;
  /** «Limpiar» ya está en otro lado (p. ej. al final de `CardQuickFilters`): no repetirlo. */
  hideClear?: boolean;
  className?: string;
}) {
  const { tx } = useI18n();
  if (chips.length === 0) return null;
  return (
    <div className={cn("oh-fade flex items-center gap-2", className)}>
      <div className="oh-scroll-x -mx-4 flex min-w-0 flex-1 items-center gap-2 px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
        {chips.map((chip) => (
          <Chip key={chip.key} active onRemove={chip.onRemove} title={tx("Quitar filtro", "Remove filter")}>
            {chip.swatch ? (
              <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: chip.swatch }} />
            ) : null}
            {chip.label}
          </Chip>
        ))}
      </div>
      {hideClear ? null : (
        <Button variant="ghost" size="sm" onClick={onClearAll} className="h-10 shrink-0 text-oh-live hover:bg-oh-live-soft">
          {tx("Limpiar todo", "Clear all")}
        </Button>
      )}
    </div>
  );
}
