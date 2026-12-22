"use client";

import React from "react";
import {
  Coins,
  Eye,
  FilterX,
  Layers,
  Palette,
  Shapes,
  ShieldCheck,
  Sparkles,
  Swords,
  Tag,
  Users,
  X,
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
import { Button, Chip } from "@/components/oh/primitives";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";
import {
  CategoryPicker,
  CodePicker,
  ColorPicker,
  CostPad,
  EffectPicker,
  RarityPicker,
  ShowOptions,
  cardOptionLabel,
  localizeCardOptions,
  type CardOptionKind,
  colorSummary,
  showSummary,
  type ShowToggle,
} from "@/components/oh/cardFilterPickers";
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
  /** Con 2+ colores: «Rojo y Azul» (la carta trae todos) en vez de «Rojo o Azul». */
  colorsAll?: boolean;
  setColorsAll?: Setter<boolean>;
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
  /** «Solo legales» (Standard). Con `useCardQuick()` es un interruptor en la fila de filtros, no en el panel. */
  standardLegalOnly?: boolean;
  setStandardLegalOnly?: Setter<boolean>;
  disabledColors?: string[];
  disabledTypes?: string[];
};

type Opt = { value: string; label: string };

/** «Costo 3» → «3», «Poder 5000» → «5000»: dentro de su sección el prefijo sobra. */
const shortLabel = (options: Opt[], prefix: RegExp) =>
  options.map((option) => ({ value: option.value, label: option.label.replace(prefix, ""), search: option.label }));

const POWER_SHORT = shortLabel(powerOptions, /^Poder\s*/i);
const BLOCK_SHORT = shortLabel(blockOptions, /^Bloque\s*/i);

const ANY = "__any__";
const withAny = (options: Opt[], anyLabel = "Cualquiera"): FilterOption<string>[] => [{ value: ANY, label: anyLabel }, ...options];

/** Texto en el idioma de la página dentro de algo que no es componente (las pastillas de `cardFilterChips`). */
function Tx({ es, en }: { es: string; en: string }) {
  const { tx } = useI18n();
  return <>{tx(es, en)}</>;
}

/**
 * Qué filtros van A LA VISTA (`CardQuickFilters`) y por eso no se repiten en el panel, las pastillas ni el número de
 * «Filtros». Los más importantes según el dueño (2026-12-21): código, color, tipo, costo, rareza y efecto; igual en
 * celular (fila que se desliza) y escritorio. Usar `useCardQuick()`.
 */
export type CardQuick = { quick?: boolean };
type QuickKey = "code" | "color" | "category" | "cost" | "rarity" | "effect";
const quickHas = ({ quick }: CardQuick, _key: QuickKey) => !!quick;

const QUICK_ON: CardQuick = { quick: true };
/** Para las páginas que muestran `CardQuickFilters`. */
export function useCardQuick(): CardQuick {
  return QUICK_ON;
}

/** Cuántos filtros de carta hay prendidos (cada grupo cuenta 1). */
export function countCardFilters(
  f: CardFilterValues,
  /** Con `CardQuickFilters`, lo que ya se ve no cuenta en el número de «Filtros». */
  quick: CardQuick = {},
): number {
  return [
    !quickHas(quick, "color") && f.selectedColors.length > 0,
    !quickHas(quick, "rarity") && f.selectedRarities.length > 0,
    !quickHas(quick, "category") && f.selectedCategories.length > 0,
    f.selectedCounter !== "",
    f.selectedTrigger !== "",
    !quickHas(quick, "effect") && f.selectedEffects.length > 0,
    f.selectedTypes.length > 0,
    f.selectedSets.length > 0,
    !quickHas(quick, "cost") && f.selectedCosts.length > 0,
    f.selectedPower.length > 0,
    f.selectedAttributes.length > 0,
    f.selectedAltArts.length > 0,
    !quickHas(quick, "code") && f.selectedCodes.length > 0,
    (f.selectedBlocks?.length ?? 0) > 0,
    !quick.quick && !!f.standardLegalOnly,
  ].filter(Boolean).length;
}

export function clearCardFilters(f: CardFilterValues) {
  f.setSelectedColors([]);
  f.setColorsAll?.(false);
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

/** Foto de los filtros (para «Deshacer» después de «Limpiar»). */
export type CardFilterSnapshot = {
  colors: string[];
  colorsAll: boolean;
  rarities: string[];
  categories: string[];
  counter: string;
  trigger: string;
  effects: string[];
  types: string[];
  sets: string[];
  costs: string[];
  power: string[];
  attributes: string[];
  altArts: string[];
  codes: string[];
  blocks: string[];
  legal: boolean;
};

export function snapshotCardFilters(f: CardFilterValues): CardFilterSnapshot {
  return {
    colors: f.selectedColors,
    colorsAll: f.colorsAll ?? false,
    rarities: f.selectedRarities,
    categories: f.selectedCategories,
    counter: f.selectedCounter,
    trigger: f.selectedTrigger,
    effects: f.selectedEffects,
    types: f.selectedTypes,
    sets: f.selectedSets,
    costs: f.selectedCosts,
    power: f.selectedPower,
    attributes: f.selectedAttributes,
    altArts: f.selectedAltArts,
    codes: f.selectedCodes,
    blocks: f.selectedBlocks ?? [],
    legal: f.standardLegalOnly ?? false,
  };
}

/** Regresa los filtros a como estaban en la foto. */
export function restoreCardFilters(f: CardFilterValues, s: CardFilterSnapshot) {
  f.setSelectedColors(s.colors);
  f.setColorsAll?.(s.colorsAll);
  f.setSelectedRarities(s.rarities);
  f.setSelectedCategories(s.categories);
  f.setSelectedCounter(s.counter);
  f.setSelectedTrigger(s.trigger);
  f.setSelectedEffects(s.effects);
  f.setSelectedTypes(s.types);
  f.setSelectedSets(s.sets);
  f.setSelectedCosts(s.costs);
  f.setSelectedPower(s.power);
  f.setSelectedAttributes(s.attributes);
  f.setSelectedAltArts(s.altArts);
  f.setSelectedCodes(s.codes);
  f.setSelectedBlocks?.(s.blocks);
  f.setStandardLegalOnly?.(s.legal);
}

/** Las pastillas de lo que está filtrado (cada una con su ×), para `ActiveFilterChips`. */
export function cardFilterChips(
  f: CardFilterValues,
  /** Con `CardQuickFilters` a la vista, lo que ya se ve ahí no se repite aquí. */
  quick: CardQuick = {},
): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];
  const multi = (
    group: string,
    values: string[],
    options: Opt[],
    set: Setter<string[]>,
    format: (label: string, en: boolean) => string = (label) => label,
    swatch?: (value: string) => string | undefined,
    kind: CardOptionKind = "plain",
  ) => {
    for (const value of values) {
      const option = options.find((item) => item.value === value);
      const label = option?.label ?? value;
      const labelEn = option ? cardOptionLabel(kind, option, "en") : value;
      chips.push({
        key: `${group}:${value}`,
        label: <Tx es={format(label, false)} en={format(labelEn, true)} />,
        swatch: swatch?.(value),
        onRemove: () => set(values.filter((item) => item !== value)),
      });
    }
  };
  if (!quickHas(quick, "category")) multi("cat", f.selectedCategories, categoryOptions, f.setSelectedCategories, undefined, undefined, "category");
  if (!quickHas(quick, "color")) multi("color", f.selectedColors, colorOptions, f.setSelectedColors, undefined, (value) => getColors(value), "color");
  multi("set", f.selectedSets, setOptions, f.setSelectedSets);
  if (!quickHas(quick, "code")) multi("code", f.selectedCodes, setCodesOptions, f.setSelectedCodes);
  if (!quickHas(quick, "rarity")) multi("rarity", f.selectedRarities, rarityOptions, f.setSelectedRarities, (label, en) => (en ? `Rarity ${label}` : `Rareza ${label}`));
  multi("alt", f.selectedAltArts, altArtOptions, f.setSelectedAltArts);
  if (!quickHas(quick, "cost")) multi("cost", f.selectedCosts, costOptions, f.setSelectedCosts, undefined, undefined, "cost");
  multi("power", f.selectedPower, powerOptions, f.setSelectedPower, undefined, undefined, "power");
  if (f.selectedCounter) {
    const option = counterOptions.find((item) => item.value === f.selectedCounter);
    const label = option?.label ?? f.selectedCounter;
    const labelEn = option ? cardOptionLabel("counter", option, "en") : f.selectedCounter;
    const fmt = (text: string) => (text.startsWith("+") ? `Counter ${text}` : text);
    chips.push({ key: "counter", label: <Tx es={fmt(label)} en={fmt(labelEn)} />, onRemove: () => f.setSelectedCounter("") });
  }
  if (f.selectedTrigger) {
    const option = triggerOptions.find((item) => item.value === f.selectedTrigger);
    const label = option?.label ?? f.selectedTrigger;
    const labelEn = option ? cardOptionLabel("trigger", option, "en") : f.selectedTrigger;
    chips.push({ key: "trigger", label: <Tx es={label} en={labelEn} />, onRemove: () => f.setSelectedTrigger("") });
  }
  if (!quickHas(quick, "effect")) multi("effect", f.selectedEffects, effectsOptions, f.setSelectedEffects, undefined, undefined, "effect");
  multi("type", f.selectedTypes, typesOptions, f.setSelectedTypes);
  multi("attr", f.selectedAttributes, atributeOptions, f.setSelectedAttributes, undefined, undefined, "attribute");
  if (f.setSelectedBlocks && f.selectedBlocks?.length) {
    multi("block", f.selectedBlocks, blockOptions, f.setSelectedBlocks, undefined, undefined, "block");
  }
  if (!quick.quick && f.setStandardLegalOnly && f.standardLegalOnly) {
    const set = f.setStandardLegalOnly;
    chips.push({ key: "legal", label: <Tx es="Solo legales" en="Legal only" />, onRemove: () => set(false) });
  }
  return chips;
}

const ICON = "h-4 w-4";

/** Las secciones (siempre en el mismo orden). `before` = lo propio de la página, arriba de todo. */
export function CardFilterSections({
  filters: f,
  before,
  after,
  quick = {},
}: {
  filters: CardFilterValues;
  before?: React.ReactNode;
  /** Lo de la página que va al final (p. ej. «Precio que se muestra», dueño 2026-12-21: «ponlo más abajo»). */
  after?: React.ReactNode;
  quick?: CardQuick;
}) {
  const { tx, lang } = useI18n();
  return (
    <>
      {before}
      {quickHas(quick, "category") ? null : (
        <FilterSection icon={<Shapes className={ICON} />} label={tx("Tipo de carta", "Card type")}>
          <CategoryPicker selected={f.selectedCategories} onChange={f.setSelectedCategories} disabled={f.disabledTypes} />
        </FilterSection>
  
      )}
      {quickHas(quick, "color") ? null : (
        <FilterSection icon={<Palette className={ICON} />} label="Color">
          <ColorPicker
            selected={f.selectedColors}
            onChange={f.setSelectedColors}
            disabled={f.disabledColors}
            matchAll={f.colorsAll}
            onMatchAllChange={f.setColorsAll}
          />
        </FilterSection>
      )}
      {quickHas(quick, "code") ? null : (
        <FilterSection icon={<Tag className={ICON} />} label={tx("Código", "Code")}>
          <CodePicker selected={f.selectedCodes} onChange={f.setSelectedCodes} />
        </FilterSection>
      )}
      {quickHas(quick, "rarity") ? null : (
        <FilterSection icon={<Sparkles className={ICON} />} label={tx("Rareza", "Rarity")}>
          <RarityPicker selected={f.selectedRarities} onChange={f.setSelectedRarities} />
        </FilterSection>
      )}
      <FilterSection icon={<Layers className={ICON} />} label={tx("Versión", "Version")}>
        <FilterMultiChoice
          options={altArtOptions}
          selected={f.selectedAltArts}
          onChange={f.setSelectedAltArts}
          searchable
          searchPlaceholder={tx("Buscar versión…", "Search version…")}
          limit={8}
        />
      </FilterSection>
      {quickHas(quick, "cost") ? null : (
        <FilterSection icon={<Coins className={ICON} />} label={tx("Costo", "Cost")}>
          <CostPad selected={f.selectedCosts} onChange={f.setSelectedCosts} />
        </FilterSection>
  
      )}
      <FilterSection icon={<Swords className={ICON} />} label={tx("Poder", "Power")}>
        <FilterMultiChoice options={POWER_SHORT} selected={f.selectedPower} onChange={f.setSelectedPower} />
      </FilterSection>
      <FilterSection icon={<ShieldCheck className={ICON} />} label="Counter">
        <FilterChoice
          options={withAny(localizeCardOptions(counterOptions, "counter", lang), tx("Cualquiera", "Any"))}
          value={f.selectedCounter || ANY}
          onChange={(value) => f.setSelectedCounter(value === ANY ? "" : value)}
        />
      </FilterSection>
      <FilterSection icon={<Zap className={ICON} />} label={tx("Activador (Trigger)", "Trigger")}>
        <FilterChoice
          options={withAny(localizeCardOptions(triggerOptions, "trigger", lang), tx("Cualquiera", "Any"))}
          value={f.selectedTrigger || ANY}
          onChange={(value) => f.setSelectedTrigger(value === ANY ? "" : value)}
        />
      </FilterSection>
      {quickHas(quick, "effect") ? null : (
        <FilterSection icon={<Eye className={ICON} />} label={tx("Efectos", "Effects")}>
          <EffectPicker selected={f.selectedEffects} onChange={f.setSelectedEffects} />
        </FilterSection>
  
      )}
      <FilterSection icon={<Users className={ICON} />} label={tx("Familia", "Type")}>
        <FilterMultiChoice
          options={typesOptions}
          selected={f.selectedTypes}
          onChange={f.setSelectedTypes}
          searchable
          searchPlaceholder={tx("Buscar familia (Straw Hat Crew…)", "Search type (Straw Hat Crew…)")}
          limit={10}
        />
      </FilterSection>
      <FilterSection icon={<Swords className={ICON} />} label={tx("Atributo", "Attribute")}>
        <FilterMultiChoice options={localizeCardOptions(atributeOptions, "attribute", lang)} selected={f.selectedAttributes} onChange={f.setSelectedAttributes} />
      </FilterSection>
      {f.setSelectedBlocks || f.setStandardLegalOnly ? (
        <FilterSection icon={<ShieldCheck className={ICON} />} label={tx("Formato", "Format")}>
          <div className="flex flex-col gap-3">
            {f.setStandardLegalOnly && !quick.quick ? (
              <FilterChoice
                options={[
                  { value: "all", label: tx("Todas", "All") },
                  { value: "legal", label: tx("Solo legales (Standard)", "Legal only (Standard)") },
                ]}
                value={f.standardLegalOnly ? "legal" : "all"}
                onChange={(value) => f.setStandardLegalOnly?.(value === "legal")}
              />
            ) : null}
            {f.setSelectedBlocks ? (
              <FilterMultiChoice
                options={BLOCK_SHORT.map((option) => ({
                  ...option,
                  label: tx(`Bloque ${option.label}`, `Block ${option.label.replace(/\(rotado\)/i, "(rotated)")}`),
                }))}
                selected={f.selectedBlocks ?? []}
                onChange={f.setSelectedBlocks}
              />
            ) : null}
          </div>
        </FilterSection>
      ) : null}
      {after}
    </>
  );
}

/**
 * Lo más usado A LA VISTA, bajo el buscador (dueño 2026-12-21, diseño «A + Mostrar»): «Mostrar» (Solo legales · Solo
 * cartas base) y los 6 importantes (Código, Color, Tipo, Costo, Rareza, Efecto), cada uno con su forma propia adentro
 * (`cardFilterPickers`): menú en escritorio, hoja en celular con «Ver N cartas». Sin íconos en las pastillas (el espacio
 * es para lo elegido). «Limpiar» (borra TODO, también lo del panel) sale cuando hay algo prendido: en celular es una ✕
 * roja AL PRINCIPIO de la fila; en escritorio, texto al final. Va con `useCardQuick()` para no repetir esto en el
 * panel, las pastillas ni el número de «Más filtros».
 */
export function CardQuickFilters({
  filters: f,
  canClear,
  onClearAll,
  baseOnly,
  totalResults,
  className,
}: {
  filters: CardFilterValues;
  /** «Solo cartas base» dentro de «Mostrar», junto a «Solo legales»: esconde las alternas. */
  baseOnly?: ShowToggle;
  /** Para el botón de la hoja en celular: «Ver 240 cartas». */
  totalResults?: number;
  /** ¿Hay algo filtrado (aquí o en el panel)? Prende «Limpiar». */
  canClear: boolean;
  onClearAll: () => void;
  className?: string;
}) {
  const { tx, lang, locale } = useI18n();
  const summary = (options: Opt[], values: string[], kind: CardOptionKind = "plain") => {
    const first = (value: string) => {
      const option = options.find((item) => item.value === value);
      return option ? cardOptionLabel(kind, option, lang) : value;
    };
    return values.length === 0 ? undefined : values.length === 1 ? first(values[0]) : `${first(values[0])} +${values.length - 1}`;
  };
  const swatches = (values: string[]) => (
    <span className="flex items-center -space-x-1" aria-hidden>
      {values.slice(0, 3).map((value) => (
        <span key={value} className="h-3 w-3 rounded-full ring-2 ring-oh-primary" style={{ backgroundColor: getColors(value) }} />
      ))}
    </span>
  );
  const legal: ShowToggle | undefined = f.setStandardLegalOnly
    ? { on: !!f.standardLegalOnly, onChange: f.setStandardLegalOnly }
    : undefined;
  const applyLabel =
    typeof totalResults === "number"
      ? tx(
          `Ver ${totalResults.toLocaleString(locale)} ${totalResults === 1 ? "carta" : "cartas"}`,
          `Show ${totalResults.toLocaleString(locale)} ${totalResults === 1 ? "card" : "cards"}`,
        )
      : tx("Listo", "Done");
  const showText = showSummary(legal, baseOnly, lang);
  return (
    // Celular: fila que se desliza, con la orilla derecha desvanecida (máscara, no color) para que se note que hay más.
    <div
      className={`-mx-4 flex items-center gap-2 overflow-x-auto pl-4 pr-10 scrollbar-hide [mask-image:linear-gradient(to_right,black_calc(100%-48px),transparent)] md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:[mask-image:none] ${className ?? ""}`}
    >
      {canClear ? (
        <button
          type="button"
          onClick={onClearAll}
          aria-label={tx("Limpiar todos los filtros", "Clear all filters")}
          title={tx("Limpiar todos los filtros", "Clear all filters")}
          className="oh-press oh-fade flex h-10 w-10 shrink-0 items-center justify-center rounded-oh-control border border-oh-live/30 bg-oh-live-soft text-oh-live outline-none focus-visible:ring-2 focus-visible:ring-oh-gold md:hidden"
        >
          <X className="h-[18px] w-[18px]" strokeWidth={2.5} aria-hidden />
        </button>
      ) : null}
      {/* Escritorio: «Solo legales» y «Solo cartas base» sueltos, como interruptores (dueño 2026-12-21: «en desktop déjalo
          separado como antes, solo en mobile se juntan»). Celular: juntos en «Mostrar». */}
      {legal ? (
        <ToggleChip
          on={legal.on}
          onChange={legal.onChange}
          icon={<ShieldCheck className={ICON} aria-hidden />}
          label={tx("Solo legales", "Legal only")}
          title={tx("Solo las que se juegan en Standard", "Only cards playable in Standard")}
        />
      ) : null}
      {baseOnly ? (
        <ToggleChip
          on={baseOnly.on}
          onChange={baseOnly.onChange}
          icon={<Layers className={ICON} aria-hidden />}
          label={tx("Solo cartas base", "Base cards only")}
          title={tx("Esconde las alternas: solo la versión normal de cada carta", "Hides alt arts: only the regular version of each card")}
        />
      ) : null}
      {legal || baseOnly ? (
        <FilterDropdown
          className="md:hidden"
          label={tx("Mostrar", "Show")}
          summary={showText}
          active={!!showText}
          onClear={() => {
            legal?.onChange(false);
            baseOnly?.onChange(false);
          }}
          applyLabel={applyLabel}
        >
          <ShowOptions legal={legal} baseOnly={baseOnly} />
        </FilterDropdown>
      ) : null}
      <FilterDropdown
        label={tx("Código", "Code")}
        summary={summary(setCodesOptions, f.selectedCodes)}
        active={f.selectedCodes.length > 0}
        onClear={() => f.setSelectedCodes([])}
        applyLabel={applyLabel}
      >
        <CodePicker selected={f.selectedCodes} onChange={f.setSelectedCodes} />
      </FilterDropdown>
      <FilterDropdown
        label="Color"
        icon={f.selectedColors.length > 0 ? swatches(f.selectedColors) : undefined}
        summary={colorSummary(f.selectedColors, f.colorsAll, lang)}
        active={f.selectedColors.length > 0}
        onClear={() => {
          f.setSelectedColors([]);
          f.setColorsAll?.(false);
        }}
        applyLabel={applyLabel}
      >
        <ColorPicker
          selected={f.selectedColors}
          onChange={f.setSelectedColors}
          disabled={f.disabledColors}
          matchAll={f.colorsAll}
          onMatchAllChange={f.setColorsAll}
        />
      </FilterDropdown>
      <FilterDropdown
        label={tx("Tipo", "Card type")}
        summary={summary(categoryOptions, f.selectedCategories, "category")}
        active={f.selectedCategories.length > 0}
        onClear={() => f.setSelectedCategories([])}
        applyLabel={applyLabel}
      >
        <CategoryPicker selected={f.selectedCategories} onChange={f.setSelectedCategories} disabled={f.disabledTypes} />
      </FilterDropdown>
      <FilterDropdown
        label={tx("Costo", "Cost")}
        summary={summary(costOptions, f.selectedCosts, "cost")}
        active={f.selectedCosts.length > 0}
        onClear={() => f.setSelectedCosts([])}
        applyLabel={applyLabel}
      >
        <CostPad selected={f.selectedCosts} onChange={f.setSelectedCosts} />
      </FilterDropdown>
      <FilterDropdown
        label={tx("Rareza", "Rarity")}
        summary={summary(rarityOptions, f.selectedRarities)}
        active={f.selectedRarities.length > 0}
        onClear={() => f.setSelectedRarities([])}
        applyLabel={applyLabel}
      >
        <RarityPicker selected={f.selectedRarities} onChange={f.setSelectedRarities} />
      </FilterDropdown>
      <FilterDropdown
        label={tx("Efecto", "Effect")}
        summary={summary(EFFECT_KEYWORDS, f.selectedEffects)}
        active={f.selectedEffects.length > 0}
        onClear={() => f.setSelectedEffects([])}
        applyLabel={applyLabel}
      >
        <EffectPicker selected={f.selectedEffects} onChange={f.setSelectedEffects} />
      </FilterDropdown>
      {canClear ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={onClearAll}
          className="hidden h-10 shrink-0 text-oh-live hover:bg-oh-live-soft md:inline-flex"
        >
          <FilterX className="h-4 w-4" aria-hidden />
          {tx("Limpiar", "Clear")}
        </Button>
      ) : null}
    </div>
  );
}

/** Interruptor a la vista, solo en escritorio («Solo legales», «Solo cartas base»); en celular van dentro de «Mostrar». */
function ToggleChip({
  on,
  onChange,
  icon,
  label,
  title,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
  icon: React.ReactNode;
  label: string;
  title: string;
}) {
  return (
    <Chip active={on} role="switch" aria-checked={on} onClick={() => onChange(!on)} title={title} className="hidden md:inline-flex">
      {icon}
      {label}
      <span
        aria-hidden
        className={cn(
          "relative ml-0.5 inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors duration-200",
          on ? "bg-oh-gold" : "bg-oh-border-strong",
        )}
      >
        <span
          className={cn(
            "absolute left-0.5 h-3.5 w-3.5 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.3)] transition-transform duration-200 ease-oh",
            on && "translate-x-3.5",
          )}
        />
      </span>
    </Chip>
  );
}

/** Efectos con el nombre que trae la carta (Blocker, Rush, On Play…); se buscan también en español. */
const EFFECT_KEYWORDS = (effectsOptions as Opt[]).map((option) => ({
  value: option.value,
  label: option.value,
  search: `${option.value} ${option.label}`,
}));

/** El panel completo: el mismo de /lists con los filtros de carta. */
export function CardFiltersPanel({
  open,
  onOpenChange,
  filters,
  totalResults,
  before,
  after,
  quick,
  extraCount = 0,
  onClearExtra,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filters: CardFilterValues;
  /** Para «Ver N cartas». */
  totalResults?: number;
  before?: React.ReactNode;
  after?: React.ReactNode;
  /** Lo que ya está a la vista (`useCardQuick()`) no sale en el panel. */
  quick?: CardQuick;
  /** Filtros propios de la página que también cuentan para «Limpiar» (p. ej. «Solo base»). */
  extraCount?: number;
  onClearExtra?: () => void;
}) {
  const { tx, locale } = useI18n();
  // Lo que está a la vista (`quick`) no cuenta aquí: el panel no lo enseña.
  const count = countCardFilters(filters, quick) + extraCount;
  return (
    <FilterPanel
      open={open}
      onOpenChange={onOpenChange}
      title={quick?.quick ? tx("Más filtros", "More filters") : tx("Filtros", "Filters")}
      canClear={count > 0}
      onClear={() => {
        clearCardFilters(filters);
        onClearExtra?.();
      }}
      description={
        count > 0
          ? tx(`${count} ${count === 1 ? "filtro activo" : "filtros activos"}`, `${count} ${count === 1 ? "active filter" : "active filters"}`)
          : undefined
      }
      applyLabel={
        typeof totalResults === "number"
          ? tx(
              `Ver ${totalResults.toLocaleString(locale)} ${totalResults === 1 ? "carta" : "cartas"}`,
              `Show ${totalResults.toLocaleString(locale)} ${totalResults === 1 ? "card" : "cards"}`,
            )
          : tx("Ver cartas", "Show cards")
      }
    >
      <CardFilterSections filters={filters} before={before} after={after} quick={quick} />
    </FilterPanel>
  );
}
