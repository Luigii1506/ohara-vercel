"use client";

import React from "react";
import { Check } from "lucide-react";
import MultiSelect, { Option } from "../MultiSelect";
import { oneLabel } from "../filterLabel";
import DropdownSearch, { type DropdownSearchHandle } from "../DropdownSearch";
import SingleSelect from "../SingleSelect";
import {
  rarityOptions,
  typesOptions,
  categoryOptions,
  effectsOptions,
  counterOptions,
  triggerOptions,
  colorOptions,
  setOptions,
  costOptions,
  powerOptions,
  atributeOptions,
  setCodesOptions,
  altArtOptions,
  blockOptions,
} from "@/helpers/constants";

import ClearFiltersButton from "../ClearFiltersButton";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useI18n } from "@/components/i18n/I18nProvider";
import { localizeCardOptions } from "@/components/oh/cardFilterPickers";

interface SearchFiltersProps {
  search: string;
  setSearch: (value: string) => void;
  selectedColors: string[];
  setSelectedColors: (colors: string[]) => void;
  selectedRarities: string[];
  setSelectedRarities: (rarities: string[]) => void;
  selectedCategories: string[];
  setSelectedCategories: (categories: string[]) => void;
  selectedCounter: string;
  setSelectedCounter: (value: string) => void;
  selectedTrigger: string;
  setSelectedTrigger: (value: string) => void;
  selectedEffects: string[];
  setSelectedEffects: (effects: string[]) => void;
  selectedTypes: string[];
  setSelectedTypes: (types: string[]) => void;
  setViewSelected: (view: "grid" | "list" | "alternate" | "text") => void;
  selectedSets: string[];
  setSelectedSets: (sets: string[]) => void;
  selectedCosts: string[];
  setSelectedCosts: (costs: string[]) => void;
  selectedPower: string[];
  setSelectedPower: (power: string[]) => void;
  selectedAttributes: string[];
  setSelectedAttributes: (attributes: string[]) => void;
  isInputClear?: boolean;
  setIsInputClear?: (value: boolean) => void;
  selectedCodes: string[];
  setSelectedCodes: (codes: string[]) => void;
  selectedAltArts: string[];
  setSelectedAltArts: (altArts: string[]) => void;
  selectedRegion?: string;
  setSelectedRegion?: (region: string) => void;
  isProVersion?: boolean;
  suggestionsEndpoint?: string;
  onSearchSuggestionSelect?: (suggestionId: number | string) => void;
  onSearchInputChange?: (value: string) => void;
  // Bloque de regulación y legalidad Standard (opcionales).
  selectedBlocks?: string[];
  setSelectedBlocks?: (blocks: string[]) => void;
  standardLegalOnly?: boolean;
  setStandardLegalOnly?: (value: boolean) => void;
  searchInputRef?: React.Ref<DropdownSearchHandle>;
}

const SearchFilters: React.FC<SearchFiltersProps> = ({
  search,
  setSearch,
  selectedColors,
  setSelectedColors,
  selectedRarities,
  setSelectedRarities,
  selectedCategories,
  setSelectedCategories,
  selectedCounter,
  setSelectedCounter,
  selectedTrigger,
  setSelectedTrigger,
  selectedEffects,
  setSelectedEffects,
  selectedTypes,
  setSelectedTypes,
  setViewSelected,
  selectedSets,
  setSelectedSets,
  selectedCosts,
  setSelectedCosts,
  selectedPower,
  setSelectedPower,
  selectedAttributes,
  setSelectedAttributes,
  isInputClear,
  setIsInputClear,
  selectedCodes,
  setSelectedCodes,
  selectedAltArts,
  setSelectedAltArts,
  selectedRegion,
  setSelectedRegion,
  isProVersion,
  suggestionsEndpoint,
  onSearchSuggestionSelect,
  onSearchInputChange,
  selectedBlocks,
  setSelectedBlocks,
  standardLegalOnly,
  setStandardLegalOnly,
  searchInputRef,
}) => {
  const { t, tx, lang } = useI18n();
  // Opciones con su etiqueta en el idioma de la página (en español, las de siempre).
  const categoryOpts = React.useMemo(() => localizeCardOptions(categoryOptions, "category", lang), [lang]);
  const colorOpts = React.useMemo(() => localizeCardOptions(colorOptions, "color", lang), [lang]);
  const costOpts = React.useMemo(() => localizeCardOptions(costOptions, "cost", lang), [lang]);
  const powerOpts = React.useMemo(() => localizeCardOptions(powerOptions, "power", lang), [lang]);
  const counterOpts = React.useMemo(() => localizeCardOptions(counterOptions, "counter", lang), [lang]);
  const effectOpts = React.useMemo(() => localizeCardOptions(effectsOptions, "effect", lang), [lang]);
  const triggerOpts = React.useMemo(() => localizeCardOptions(triggerOptions, "trigger", lang), [lang]);
  const blockOpts = React.useMemo(() => localizeCardOptions(blockOptions, "block", lang), [lang]);
  const attributeOpts = React.useMemo(() => localizeCardOptions(atributeOptions, "attribute", lang), [lang]);
  // Detectar si es desktop (1024px+) para habilitar búsqueda
  // En tablets/iPads (< 1024px) se deshabilita para evitar el teclado
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  return (
    <div className={"flex items-center justify-center w-full"}>
      {/* Search bars */}
      <div
        className={
          "w-full flex flex-row justify-center flex-wrap md:flex-nowrap gap-4"
        }
      >
        {/* Search bar container */}
        <div
          className={
            "flex flex-row w-full gap-10 md:gap-4 items-start flex-wrap"
          }
        >
          <div
            className={"flex h-full flex-wrap items-center justify-start gap-2 font-oh-sans text-oh-ink"}
          >
            {/* Code */}

            <div className={"hidden md:flex justify-center min-w-[350px]"}>
              <DropdownSearch
                ref={searchInputRef}
                search={search}
                setSearch={setSearch}
                placeholder={t("common.searchPlaceholder")}
                isInputClear={isInputClear}
                setIsInputClear={setIsInputClear}
                suggestionsEndpoint={suggestionsEndpoint}
                onSuggestionSelect={(suggestion) =>
                  onSearchSuggestionSelect?.(suggestion.id)
                }
                onSearchInputChange={onSearchInputChange}
              />
            </div>

            <ClearFiltersButton
              clearFilters={() => {
                setSelectedColors([]);
                setSelectedRarities([]);
                setSelectedCategories([]);
                setSelectedCounter("");
                setSelectedTrigger("");
                setSelectedEffects([]);
                setSelectedTypes([]);
                setSelectedSets([]);
                setSelectedCosts([]);
                setSelectedPower([]);
                setSelectedAttributes([]);
                setSelectedCodes([]);
                setSelectedAltArts([]);
                setSelectedRegion?.("");
                setSelectedBlocks?.([]);
                setStandardLegalOnly?.(false);
              }}
              isTouchable={
                selectedColors.length > 0 ||
                (selectedBlocks?.length ?? 0) > 0 ||
                standardLegalOnly === true ||
                selectedRarities.length > 0 ||
                selectedCategories.length > 0 ||
                selectedCounter !== "" ||
                selectedTrigger !== "" ||
                selectedEffects.length > 0 ||
                selectedTypes.length > 0 ||
                selectedSets.length > 0 ||
                selectedCosts.length > 0 ||
                selectedPower.length > 0 ||
                selectedAttributes.length > 0 ||
                selectedCodes.length > 0 ||
                selectedAltArts.length > 0 ||
                (selectedRegion ?? "") !== ""
              }
            />

            <MultiSelect
              options={setCodesOptions}
              selected={selectedCodes}
              setSelected={setSelectedCodes}
              displaySelectedAs={(selected) =>
                oneLabel(selected, setCodesOptions, tx("Códigos", "Codes"))
              }
              searchPlaceholder={tx("Buscar código…", "Search code…")}
              isSearchable={isDesktop}
            />

            <MultiSelect
              options={setOptions}
              selected={selectedSets}
              setSelected={setSelectedSets}
              displaySelectedAs={(selected) =>
                oneLabel(selected, setOptions, "Sets")
              }
              searchPlaceholder={tx("Buscar set…", "Search set…")}
              isSearchable={isDesktop}
            />
            <MultiSelect
              options={altArtOptions}
              selected={selectedAltArts}
              setSelected={setSelectedAltArts}
              displaySelectedAs={(selected) =>
                oneLabel(selected, altArtOptions, tx("Versiones", "Versions"))
              }
              searchPlaceholder={tx("Buscar versión…", "Search version…")}
              isSearchable={isDesktop}
            />

            <MultiSelect
              options={categoryOpts}
              selected={selectedCategories}
              setSelected={setSelectedCategories}
              displaySelectedAs={(selected) =>
                oneLabel(selected, categoryOpts, tx("Tipo", "Card type"))
              }
              searchPlaceholder={tx("Buscar tipo…", "Search card type…")}
            />

            <MultiSelect
              options={colorOpts}
              selected={selectedColors}
              setSelected={setSelectedColors}
              buttonLabel="Color"
              searchPlaceholder={tx("Buscar color", "Search color")}
              displaySelectedAs={(selected) =>
                selected.length === 1
                  ? selected[0] // Si es un solo elemento, mostrar el valor seleccionado
                  : "Color"
              }
              isColor={true}
            />
            <MultiSelect
              options={costOpts}
              selected={selectedCosts}
              setSelected={setSelectedCosts}
              displaySelectedAs={(selected) =>
                oneLabel(selected, costOpts, tx("Costo", "Cost"))
              }
              searchPlaceholder={tx("Buscar costo…", "Search cost…")}
              isSearchable={isDesktop}
            />

            <MultiSelect
              options={powerOpts}
              selected={selectedPower}
              setSelected={setSelectedPower}
              displaySelectedAs={(selected) =>
                oneLabel(selected, powerOpts, tx("Poder", "Power"))
              }
              searchPlaceholder={tx("Buscar poder…", "Search power…")}
              isSearchable={isDesktop}
            />

            <SingleSelect
              options={counterOpts}
              selected={selectedCounter}
              setSelected={setSelectedCounter}
              buttonLabel="Counter"
              isColor={false}
            />

            <MultiSelect
              options={effectOpts}
              selected={selectedEffects}
              setSelected={setSelectedEffects}
              displaySelectedAs={(selected) =>
                oneLabel(selected, effectOpts, tx("Efectos", "Effects"))
              }
              searchPlaceholder={tx("Buscar efecto…", "Search effect…")}
              isSearchable={isDesktop}
            />

            <SingleSelect
              options={triggerOpts}
              selected={selectedTrigger}
              setSelected={setSelectedTrigger}
              buttonLabel={tx("Activador", "Trigger")}
              isColor={false}
            />
            <MultiSelect
              options={rarityOptions}
              selected={selectedRarities}
              setSelected={setSelectedRarities}
              displaySelectedAs={(selected) =>
                oneLabel(selected, rarityOptions, tx("Rareza", "Rarity"))
              }
              searchPlaceholder={tx("Buscar rareza…", "Search rarity…")}
            />

            {setSelectedBlocks && (
              <MultiSelect
                options={blockOpts}
                selected={selectedBlocks ?? []}
                setSelected={setSelectedBlocks}
                displaySelectedAs={(selected) =>
                  selected.length === 1
                    ? tx(`Bloque ${selected[0]}`, `Block ${selected[0]}`)
                    : tx("Bloque", "Block")
                }
                searchPlaceholder={tx("Bloque...", "Block...")}
              />
            )}

            {setStandardLegalOnly && (
              <button
                type="button"
                aria-pressed={!!standardLegalOnly}
                onClick={() => setStandardLegalOnly(!standardLegalOnly)}
                className={
                  "oh-press flex h-10 items-center gap-2 rounded-oh-control border px-4 text-sm font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-oh-gold " +
                  (standardLegalOnly
                    ? "border-transparent bg-oh-primary text-oh-on-primary hover:brightness-95"
                    : "border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30 hover:bg-oh-muted/60")
                }
              >
                <span
                  className={
                    "flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors duration-200 " +
                    (standardLegalOnly
                      ? "border-oh-primary bg-oh-primary text-oh-on-primary"
                      : "border-oh-border bg-oh-surface")
                  }
                >
                  {standardLegalOnly ? <Check className="h-3 w-3" aria-hidden /> : null}
                </span>
                {tx("Solo legal", "Legal only")}
              </button>
            )}

            <MultiSelect
              options={typesOptions}
              selected={selectedTypes}
              setSelected={setSelectedTypes}
              displaySelectedAs={(selected) =>
                oneLabel(selected, typesOptions, tx("Familia", "Type"))
              }
              searchPlaceholder={tx("Buscar familia…", "Search type…")}
              isSearchable={isDesktop}
            />

            <MultiSelect
              options={attributeOpts}
              selected={selectedAttributes}
              setSelected={setSelectedAttributes}
              displaySelectedAs={(selected) =>
                oneLabel(selected, attributeOpts, tx("Atributo", "Attribute"))
              }
              searchPlaceholder={tx("Buscar atributo…", "Search attribute…")}
            />

          </div>
        </div>
      </div>
    </div>
  );
};
export default SearchFilters;
