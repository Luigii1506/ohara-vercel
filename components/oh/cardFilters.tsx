"use client";

import React from "react";
import {
  Boxes,
  Coins,
  Eye,
  Layers,
  Palette,
  Shapes,
  ShieldCheck,
  Sparkles,
  Swords,
  Tag,
  Users,
  Zap,
} from "lucide-react";
import {
  altArtOptions,
  atributeOptions,
  blockOptions,
  categoryOptions,
  colorOptions,
  costOptions,
  counterOptions,
  effectsOptions,
  powerOptions,
  rarityOptions,
  setCodesOptions,
  setOptions,
  triggerOptions,
  typesOptions,
} from "@/helpers/constants";
import { getColors } from "@/helpers/functions";
import { Chip } from "@/components/oh/primitives";
import {
  FilterChoice,
  FilterDropdown,
  FilterMultiChoice,
  FilterPanel,
  FilterSection,
  type ActiveFilterChip,
  type FilterOption,
} from "@/components/oh/filters";

/**
 * Filtros de CARTAS, iguales en toda la web pública (dueño 2026-12-20: «la forma de filtrar tiene que ser la misma
 * tanto en mobile como en desktop»): /card-list, /proxies, /intercambios. Mismas piezas que /lists
 * (`FilterPanel` + `FilterSection` + pastillas + `ActiveFilterChips`): celular = hoja completa, escritorio = panel
 * a la derecha. Lo que es de la página («Solo base», precio) entra arriba con `before`; el orden va en `SortButton`.
 */

type Setter<T> = (value: T) => void;

export type CardFilterValues = {
  selectedColors: string[];
  setSelectedColors: Setter<string[]>;
  selectedRarities: string[];
  setSelectedRarities: Setter<string[]>;
  selectedCategories: string[];
  setSelectedCategories: Setter<string[]>;
  selectedCounter: string;
  setSelectedCounter: Setter<string>;
  selectedTrigger: string;
  setSelectedTrigger: Setter<string>;
  selectedEffects: string[];
  setSelectedEffects: Setter<string[]>;
  selectedTypes: string[];
  setSelectedTypes: Setter<string[]>;
  selectedSets: string[];
  setSelectedSets: Setter<string[]>;
  selectedCosts: string[];
  setSelectedCosts: Setter<string[]>;
  selectedPower: string[];
  setSelectedPower: Setter<string[]>;
  selectedAttributes: string[];
  setSelectedAttributes: Setter<string[]>;
  selectedAltArts: string[];
  setSelectedAltArts: Setter<string[]>;
  selectedCodes: string[];
  setSelectedCodes: Setter<string[]>;
  selectedBlocks?: string[];
  setSelectedBlocks?: Setter<string[]>;
  standardLegalOnly?: boolean;
  setStandardLegalOnly?: Setter<boolean>;
  disabledColors?: string[];
  disabledTypes?: string[];
};

type Opt = { value: string; label: string };

/** «Costo 3» → «3», «Poder 5000» → «5000»: dentro de su sección el prefijo sobra. */
const shortLabel = (options: Opt[], prefix: RegExp) =>
  options.map((option) => ({ value: option.value, label: option.label.replace(prefix, ""), search: option.label }));

const COST_SHORT = shortLabel(costOptions, /^Costo\s*/i);
const POWER_SHORT = shortLabel(powerOptions, /^Poder\s*/i);
const BLOCK_SHORT = shortLabel(blockOptions, /^Bloque\s*/i);

const ANY = "__any__";
const withAny = (options: Opt[]): FilterOption<string>[] => [{ value: ANY, label: "Cualquiera" }, ...options];

/** Cuántos filtros de carta hay prendidos (cada grupo cuenta 1). */
export function countCardFilters(
  f: CardFilterValues,
  /** Con `CardQuickFilters`, color y código ya se ven: el número de «Filtros» cuenta solo lo de adentro. */
  { quick = false }: { quick?: boolean } = {},
): number {
  return [
    !quick && f.selectedColors.length > 0,
    f.selectedRarities.length > 0,
    f.selectedCategories.length > 0,
    f.selectedCounter !== "",
    f.selectedTrigger !== "",
    f.selectedEffects.length > 0,
    f.selectedTypes.length > 0,
    f.selectedSets.length > 0,
    f.selectedCosts.length > 0,
    f.selectedPower.length > 0,
    f.selectedAttributes.length > 0,
    f.selectedAltArts.length > 0,
    !quick && f.selectedCodes.length > 0,
    (f.selectedBlocks?.length ?? 0) > 0,
    !!f.standardLegalOnly,
  ].filter(Boolean).length;
}

export function clearCardFilters(f: CardFilterValues) {
  f.setSelectedColors([]);
  f.setSelectedRarities([]);
  f.setSelectedCategories([]);
  f.setSelectedCounter("");
  f.setSelectedTrigger("");
  f.setSelectedEffects([]);
  f.setSelectedTypes([]);
  f.setSelectedSets([]);
  f.setSelectedCosts([]);
  f.setSelectedPower([]);
  f.setSelectedAttributes([]);
  f.setSelectedAltArts([]);
  f.setSelectedCodes([]);
  f.setSelectedBlocks?.([]);
  f.setStandardLegalOnly?.(false);
}

/** Las pastillas de lo que está filtrado (cada una con su ×), para `ActiveFilterChips`. */
export function cardFilterChips(
  f: CardFilterValues,
  /** Con `CardQuickFilters` a la vista, color y código ya se ven ahí: no se repiten aquí. */
  { quick = false }: { quick?: boolean } = {},
): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];
  const multi = (
    group: string,
    values: string[],
    options: Opt[],
    set: Setter<string[]>,
    format: (label: string) => string = (label) => label,
    swatch?: (value: string) => string | undefined,
  ) => {
    for (const value of values) {
      const label = options.find((option) => option.value === value)?.label ?? value;
      chips.push({
        key: `${group}:${value}`,
        label: format(label),
        swatch: swatch?.(value),
        onRemove: () => set(values.filter((item) => item !== value)),
      });
    }
  };
  multi("cat", f.selectedCategories, categoryOptions, f.setSelectedCategories);
  if (!quick) multi("color", f.selectedColors, colorOptions, f.setSelectedColors, undefined, (value) => getColors(value));
  multi("set", f.selectedSets, setOptions, f.setSelectedSets);
  if (!quick) multi("code", f.selectedCodes, setCodesOptions, f.setSelectedCodes);
  multi("rarity", f.selectedRarities, rarityOptions, f.setSelectedRarities, (label) => `Rareza ${label}`);
  multi("alt", f.selectedAltArts, altArtOptions, f.setSelectedAltArts);
  multi("cost", f.selectedCosts, costOptions, f.setSelectedCosts);
  multi("power", f.selectedPower, powerOptions, f.setSelectedPower);
  if (f.selectedCounter) {
    const label = counterOptions.find((option) => option.value === f.selectedCounter)?.label ?? f.selectedCounter;
    chips.push({ key: "counter", label: label.startsWith("+") ? `Counter ${label}` : label, onRemove: () => f.setSelectedCounter("") });
  }
  if (f.selectedTrigger) {
    const label = triggerOptions.find((option) => option.value === f.selectedTrigger)?.label ?? f.selectedTrigger;
    chips.push({ key: "trigger", label, onRemove: () => f.setSelectedTrigger("") });
  }
  multi("effect", f.selectedEffects, effectsOptions, f.setSelectedEffects);
  multi("type", f.selectedTypes, typesOptions, f.setSelectedTypes);
  multi("attr", f.selectedAttributes, atributeOptions, f.setSelectedAttributes);
  if (f.setSelectedBlocks && f.selectedBlocks?.length) {
    multi("block", f.selectedBlocks, blockOptions, f.setSelectedBlocks);
  }
  if (f.standardLegalOnly && f.setStandardLegalOnly) {
    const set = f.setStandardLegalOnly;
    chips.push({ key: "legal", label: "Solo legal (Standard)", onRemove: () => set(false) });
  }
  return chips;
}

const ICON = "h-4 w-4";

/** Las secciones (siempre en el mismo orden). `before` = lo propio de la página, arriba de todo. */
export function CardFilterSections({ filters: f, before }: { filters: CardFilterValues; before?: React.ReactNode }) {
  return (
    <>
      {before}
      <FilterSection icon={<Shapes className={ICON} />} label="Tipo de carta">
        <FilterMultiChoice
          options={categoryOptions}
          selected={f.selectedCategories}
          onChange={f.setSelectedCategories}
          disabledValues={f.disabledTypes}
        />
      </FilterSection>
      <FilterSection icon={<Palette className={ICON} />} label="Color">
        <FilterMultiChoice
          options={colorOptions}
          selected={f.selectedColors}
          onChange={f.setSelectedColors}
          disabledValues={f.disabledColors}
          swatchOf={(value) => getColors(value)}
        />
      </FilterSection>
      <FilterSection icon={<Boxes className={ICON} />} label="Set">
        <FilterMultiChoice
          options={setOptions}
          selected={f.selectedSets}
          onChange={f.setSelectedSets}
          searchable
          searchPlaceholder="Buscar set (OP12, Romance Dawn…)"
          limit={8}
        />
      </FilterSection>
      <FilterSection icon={<Tag className={ICON} />} label="Código">
        <FilterMultiChoice
          options={setCodesOptions}
          selected={f.selectedCodes}
          onChange={f.setSelectedCodes}
          searchable
          searchPlaceholder="Buscar código…"
          limit={12}
        />
      </FilterSection>
      <FilterSection icon={<Sparkles className={ICON} />} label="Rareza">
        <FilterMultiChoice options={rarityOptions} selected={f.selectedRarities} onChange={f.setSelectedRarities} />
      </FilterSection>
      <FilterSection icon={<Layers className={ICON} />} label="Versión">
        <FilterMultiChoice
          options={altArtOptions}
          selected={f.selectedAltArts}
          onChange={f.setSelectedAltArts}
          searchable
          searchPlaceholder="Buscar versión…"
          limit={8}
        />
      </FilterSection>
      <FilterSection icon={<Coins className={ICON} />} label="Costo">
        <FilterMultiChoice options={COST_SHORT} selected={f.selectedCosts} onChange={f.setSelectedCosts} />
      </FilterSection>
      <FilterSection icon={<Swords className={ICON} />} label="Poder">
        <FilterMultiChoice options={POWER_SHORT} selected={f.selectedPower} onChange={f.setSelectedPower} />
      </FilterSection>
      <FilterSection icon={<ShieldCheck className={ICON} />} label="Counter">
        <FilterChoice
          options={withAny(counterOptions)}
          value={f.selectedCounter || ANY}
          onChange={(value) => f.setSelectedCounter(value === ANY ? "" : value)}
        />
      </FilterSection>
      <FilterSection icon={<Zap className={ICON} />} label="Activador (Trigger)">
        <FilterChoice
          options={withAny(triggerOptions)}
          value={f.selectedTrigger || ANY}
          onChange={(value) => f.setSelectedTrigger(value === ANY ? "" : value)}
        />
      </FilterSection>
      <FilterSection icon={<Eye className={ICON} />} label="Efectos">
        <FilterMultiChoice
          options={effectsOptions}
          selected={f.selectedEffects}
          onChange={f.setSelectedEffects}
          limit={10}
        />
      </FilterSection>
      <FilterSection icon={<Users className={ICON} />} label="Familia">
        <FilterMultiChoice
          options={typesOptions}
          selected={f.selectedTypes}
          onChange={f.setSelectedTypes}
          searchable
          searchPlaceholder="Buscar familia (Straw Hat Crew…)"
          limit={10}
        />
      </FilterSection>
      <FilterSection icon={<Swords className={ICON} />} label="Atributo">
        <FilterMultiChoice options={atributeOptions} selected={f.selectedAttributes} onChange={f.setSelectedAttributes} />
      </FilterSection>
      {f.setSelectedBlocks || f.setStandardLegalOnly ? (
        <FilterSection icon={<ShieldCheck className={ICON} />} label="Formato">
          <div className="flex flex-col gap-3">
            {f.setSelectedBlocks ? (
              <FilterMultiChoice
                options={BLOCK_SHORT.map((option) => ({ ...option, label: `Bloque ${option.label}` }))}
                selected={f.selectedBlocks ?? []}
                onChange={f.setSelectedBlocks}
              />
            ) : null}
            {f.setStandardLegalOnly ? (
              <FilterChoice
                options={[
                  { value: "all", label: "Todas" },
                  { value: "legal", label: "Solo legal (Standard)" },
                ]}
                value={f.standardLegalOnly ? "legal" : "all"}
                onChange={(value) => f.setStandardLegalOnly?.(value === "legal")}
              />
            ) : null}
          </div>
        </FilterSection>
      ) : null}
    </>
  );
}

/**
 * Lo más usado A LA VISTA, bajo el buscador (dueño 2026-12-21: «visibles los filtros más importantes: el código como
 * OP01, color»): «Código» (menú con buscador) + los 6 colores (un toque). Lo demás sigue en «Filtros». Celular = una
 * fila que se desliza; escritorio = una fila. Con esto, `cardFilterChips(f, { quick: true })`.
 */
export function CardQuickFilters({ filters: f, className }: { filters: CardFilterValues; className?: string }) {
  const codes = f.selectedCodes;
  const codeSummary = codes.length === 0 ? undefined : codes.length === 1 ? labelOf(setCodesOptions, codes[0]) : `${labelOf(setCodesOptions, codes[0])} +${codes.length - 1}`;
  const toggleColor = (value: string) =>
    f.setSelectedColors(
      f.selectedColors.includes(value) ? f.selectedColors.filter((item) => item !== value) : [...f.selectedColors, value],
    );
  return (
    <div className={`-mx-4 flex items-center gap-2 overflow-x-auto px-4 scrollbar-hide md:mx-0 md:px-0 ${className ?? ""}`}>
      <FilterDropdown
        label="Código"
        icon={<Tag className={ICON} aria-hidden />}
        summary={codeSummary}
        active={codes.length > 0}
        onClear={() => f.setSelectedCodes([])}
      >
        <FilterMultiChoice
          options={setCodesOptions}
          selected={codes}
          onChange={f.setSelectedCodes}
          searchable
          searchPlaceholder="Buscar código (OP01, EB02…)"
        />
      </FilterDropdown>
      <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-oh-border" />
      {colorOptions.map((option: Opt) => (
        <Chip
          key={option.value}
          active={f.selectedColors.includes(option.value)}
          disabled={f.disabledColors?.includes(option.value)}
          onClick={() => toggleColor(option.value)}
          className="disabled:opacity-45"
        >
          <span aria-hidden className="h-3 w-3 rounded-full ring-1 ring-black/10" style={{ backgroundColor: getColors(option.value) }} />
          {option.label}
        </Chip>
      ))}
    </div>
  );
}

const labelOf = (options: Opt[], value: string) => options.find((option) => option.value === value)?.label ?? value;

/** El panel completo: el mismo de /lists con los filtros de carta. */
export function CardFiltersPanel({
  open,
  onOpenChange,
  filters,
  totalResults,
  before,
  extraCount = 0,
  onClearExtra,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filters: CardFilterValues;
  /** Para «Ver N cartas». */
  totalResults?: number;
  before?: React.ReactNode;
  /** Filtros propios de la página que también cuentan para «Limpiar» (p. ej. «Solo base»). */
  extraCount?: number;
  onClearExtra?: () => void;
}) {
  const count = countCardFilters(filters) + extraCount;
  return (
    <FilterPanel
      open={open}
      onOpenChange={onOpenChange}
      canClear={count > 0}
      onClear={() => {
        clearCardFilters(filters);
        onClearExtra?.();
      }}
      description={count > 0 ? `${count} ${count === 1 ? "filtro activo" : "filtros activos"}` : undefined}
      applyLabel={
        typeof totalResults === "number"
          ? `Ver ${totalResults.toLocaleString("es-MX")} ${totalResults === 1 ? "carta" : "cartas"}`
          : "Ver cartas"
      }
    >
      <CardFilterSections filters={filters} before={before} />
    </FilterPanel>
  );
}
