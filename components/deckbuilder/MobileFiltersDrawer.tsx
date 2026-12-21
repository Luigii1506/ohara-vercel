"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  X,
  ChevronRight,
  ChevronLeft,
  Check,
  FilterX,
  SlidersHorizontal,
} from "lucide-react";
import {
  Button as OhButton,
  Chip,
  IconButton,
  SearchField,
} from "@/components/oh/primitives";
import { getColors } from "@/helpers/functions";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { useI18n } from "@/components/i18n/I18nProvider";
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
  altArtOptions,
  setCodesOptions,
  allRegions,
  blockOptions,
} from "@/helpers/constants";

interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

interface FilterConfig {
  id: string;
  label: string;
  options: FilterOption[];
  isMulti: boolean;
  isColor?: boolean;
  isSearchable?: boolean;
}

interface MobileFiltersDrawerProps {
  isOpen: boolean;
  onClose: () => void;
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
  selectedSets: string[];
  setSelectedSets: (sets: string[]) => void;
  selectedCosts: string[];
  setSelectedCosts: (costs: string[]) => void;
  selectedPower: string[];
  setSelectedPower: (power: string[]) => void;
  selectedAttributes: string[];
  setSelectedAttributes: (attributes: string[]) => void;
  selectedAltArts: string[];
  setSelectedAltArts: (altArts: string[]) => void;
  selectedCodes: string[];
  setSelectedCodes: (codes: string[]) => void;
  selectedRegion?: string;
  setSelectedRegion?: (region: string) => void;
  disabledColors?: string[];
  disabledTypes?: string[];
  // Bloque de regulación y legalidad Standard (opcionales).
  selectedBlocks?: string[];
  setSelectedBlocks?: (blocks: string[]) => void;
  standardLegalOnly?: boolean;
  setStandardLegalOnly?: (value: boolean) => void;
}

const MobileFiltersDrawer: React.FC<MobileFiltersDrawerProps> = ({
  isOpen,
  onClose,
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
  selectedSets,
  setSelectedSets,
  selectedCosts,
  setSelectedCosts,
  selectedPower,
  setSelectedPower,
  selectedAttributes,
  setSelectedAttributes,
  selectedAltArts,
  setSelectedAltArts,
  selectedCodes,
  setSelectedCodes,
  selectedRegion,
  setSelectedRegion,
  disabledColors = [],
  disabledTypes = [],
  selectedBlocks,
  setSelectedBlocks,
  standardLegalOnly,
  setStandardLegalOnly,
}) => {
  const { t } = useI18n();
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Focus search input when entering a filter sub-view
  useEffect(() => {
    if (activeFilter && searchInputRef.current) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [activeFilter]);

  // Reset when closing
  useEffect(() => {
    if (!isOpen) {
      setActiveFilter(null);
      setSearchQuery("");
    }
  }, [isOpen]);

  // Reset search when going back
  useEffect(() => {
    if (!activeFilter) {
      setSearchQuery("");
    }
  }, [activeFilter]);

  // Filter configurations
  const filters: FilterConfig[] = [
    {
      id: "codes",
      label: t("filters.codes"),
      options: setCodesOptions,
      isMulti: true,
      isSearchable: true,
    },
    {
      id: "sets",
      label: t("filters.sets"),
      options: setOptions,
      isMulti: true,
      isSearchable: true,
    },

    {
      id: "altArts",
      label: t("filters.altArts"),
      options: altArtOptions,
      isMulti: true,
      isSearchable: true,
    },
    {
      id: "categories",
      label: t("filters.categories"),
      options: categoryOptions,
      isMulti: true,
    },
    {
      id: "colors",
      label: t("filters.colors"),
      options: colorOptions,
      isMulti: true,
      isColor: true,
    },
    { id: "rarity", label: t("filters.rarity"), options: rarityOptions, isMulti: true },

    { id: "costs", label: t("filters.costs"), options: costOptions, isMulti: true },
    ...(setSelectedBlocks
      ? [{ id: "block", label: "Bloque", options: blockOptions, isMulti: true }]
      : []),
    ...(setStandardLegalOnly
      ? [
          {
            id: "legal",
            label: "Legalidad",
            options: [{ value: "true", label: "Solo legal (Standard)" }],
            isMulti: false,
          },
        ]
      : []),
    {
      id: "power",
      label: t("filters.power"),
      options: powerOptions,
      isMulti: true,
      isSearchable: true,
    },
    {
      id: "effects",
      label: t("filters.effects"),
      options: effectsOptions,
      isMulti: true,
      isSearchable: true,
    },
    {
      id: "counter",
      label: t("filters.counter"),
      options: counterOptions,
      isMulti: false,
    },

    {
      id: "trigger",
      label: t("filters.trigger"),
      options: triggerOptions,
      isMulti: false,
    },

    {
      id: "types",
      label: t("filters.types"),
      options: typesOptions,
      isMulti: true,
      isSearchable: true,
    },
    {
      id: "attributes",
      label: t("filters.attributes"),
      options: atributeOptions,
      isMulti: true,
    },
  ];
  if (setSelectedRegion) {
    filters.push({
      id: "region",
      label: t("filters.region"),
      options: allRegions,
      isMulti: false,
      isSearchable: true,
    });
  }

  const getSelectedValues = (filterId: string): string[] => {
    switch (filterId) {
      case "colors":
        return selectedColors;
      case "rarity":
        return selectedRarities;
      case "categories":
        return selectedCategories;
      case "counter":
        return selectedCounter ? [selectedCounter] : [];
      case "trigger":
        return selectedTrigger ? [selectedTrigger] : [];
      case "effects":
        return selectedEffects;
      case "types":
        return selectedTypes;
      case "sets":
        return selectedSets;
      case "costs":
        return selectedCosts;
      case "power":
        return selectedPower;
      case "attributes":
        return selectedAttributes;
      case "altArts":
        return selectedAltArts;
      case "codes":
        return selectedCodes;
      case "region":
        return selectedRegion ? [selectedRegion] : [];
      case "block":
        return selectedBlocks ?? [];
      case "legal":
        return standardLegalOnly ? ["true"] : [];
      default:
        return [];
    }
  };

  const toggleSelection = (
    filterId: string,
    value: string,
    isMulti: boolean
  ) => {
    const currentSelected = getSelectedValues(filterId);

    if (isMulti) {
      const newSelected = currentSelected.includes(value)
        ? currentSelected.filter((v) => v !== value)
        : [...currentSelected, value];

      switch (filterId) {
        case "colors":
          setSelectedColors(newSelected);
          break;
        case "rarity":
          setSelectedRarities(newSelected);
          break;
        case "categories":
          setSelectedCategories(newSelected);
          break;
        case "effects":
          setSelectedEffects(newSelected);
          break;
        case "types":
          setSelectedTypes(newSelected);
          break;
        case "sets":
          setSelectedSets(newSelected);
          break;
        case "costs":
          setSelectedCosts(newSelected);
          break;
        case "power":
          setSelectedPower(newSelected);
          break;
        case "attributes":
          setSelectedAttributes(newSelected);
          break;
        case "altArts":
          setSelectedAltArts(newSelected);
          break;
        case "codes":
          setSelectedCodes(newSelected);
          break;
        case "block":
          setSelectedBlocks?.(newSelected);
          break;
      }
    } else {
      const newValue = currentSelected.includes(value) ? "" : value;
      switch (filterId) {
        case "counter":
          setSelectedCounter(newValue);
          break;
        case "trigger":
          setSelectedTrigger(newValue);
          break;
        case "region":
          setSelectedRegion?.(newValue);
          break;
        case "legal":
          setStandardLegalOnly?.(newValue === "true");
          break;
      }
    }
  };

  const clearFilter = (filterId: string) => {
    switch (filterId) {
      case "colors":
        setSelectedColors([]);
        break;
      case "rarity":
        setSelectedRarities([]);
        break;
      case "categories":
        setSelectedCategories([]);
        break;
      case "counter":
        setSelectedCounter("");
        break;
      case "trigger":
        setSelectedTrigger("");
        break;
      case "effects":
        setSelectedEffects([]);
        break;
      case "types":
        setSelectedTypes([]);
        break;
      case "sets":
        setSelectedSets([]);
        break;
      case "costs":
        setSelectedCosts([]);
        break;
      case "power":
        setSelectedPower([]);
        break;
      case "attributes":
        setSelectedAttributes([]);
        break;
      case "altArts":
        setSelectedAltArts([]);
        break;
      case "codes":
        setSelectedCodes([]);
        break;
      case "region":
        setSelectedRegion?.("");
        break;
      case "block":
        setSelectedBlocks?.([]);
        break;
      case "legal":
        setStandardLegalOnly?.(false);
        break;
    }
  };

  const getDisabledOptions = (filterId: string): string[] => {
    switch (filterId) {
      case "colors":
        return disabledColors;
      case "categories":
        return disabledTypes;
      default:
        return [];
    }
  };

  const clearAllFilters = () => {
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
    setSelectedAltArts([]);
    setSelectedCodes([]);
    setSelectedRegion?.("");
    setSelectedBlocks?.([]);
    setStandardLegalOnly?.(false);
  };

  const hasActiveFilters =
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
    selectedAltArts.length > 0 ||
    selectedCodes.length > 0 ||
    (selectedRegion ?? "") !== "";

  const totalActiveFilters =
    selectedColors.length +
    selectedRarities.length +
    selectedCategories.length +
    (selectedCounter ? 1 : 0) +
    (selectedTrigger ? 1 : 0) +
    selectedEffects.length +
    selectedTypes.length +
    selectedSets.length +
    selectedCosts.length +
    selectedPower.length +
    selectedAttributes.length +
    selectedAltArts.length +
    selectedCodes.length +
    ((selectedRegion ?? "") !== "" ? 1 : 0) +
    (selectedBlocks?.length ?? 0) +
    (standardLegalOnly ? 1 : 0);

  const activeFilterConfig = filters.find((f) => f.id === activeFilter);

  const filteredOptions = useMemo(() => {
    if (!activeFilterConfig) return [];
    if (!searchQuery.trim()) return activeFilterConfig.options;

    const query = searchQuery.toLowerCase();
    return activeFilterConfig.options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(query) ||
        opt.value.toLowerCase().includes(query)
    );
  }, [activeFilterConfig, searchQuery]);

  const eyebrow =
    "text-[11px] font-bold uppercase tracking-[0.14em] text-oh-subtle";

  return (
    <BaseDrawer isOpen={isOpen} onClose={onClose}>
      {/* Content - Switch between main view and filter detail */}
      {!activeFilter ? (
        /* Main View - Filter List */
        <div
          className="flex flex-col font-oh-sans text-oh-ink"
          style={{ maxHeight: "calc(92vh - 24px)" }}
        >
          {/* Header */}
          <div className="sticky top-0 z-10 border-b border-oh-border bg-oh-raised px-5 pb-4 pt-1">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-oh-card bg-oh-gold-soft text-oh-gold-ink">
                  <SlidersHorizontal className="h-5 w-5" aria-hidden />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className="font-oh-display text-[26px] leading-none tracking-[-0.01em] text-oh-ink">
                    {t("filters.title")}
                  </h2>
                  {totalActiveFilters > 0 && (
                    <p className="text-[13px] text-oh-subtle">
                      {t("filters.applied", {
                        count: totalActiveFilters,
                      })}
                    </p>
                  )}
                </div>
              </div>
              <IconButton
                aria-label="Cerrar"
                tone="ghost"
                className="bg-oh-muted text-oh-ink"
                onClick={onClose}
              >
                <X className="h-5 w-5" aria-hidden />
              </IconButton>
            </div>
          </div>

          {/* Filter List - Scrollable */}
          <div className="flex-1 overflow-y-auto overscroll-contain">
            {filters.map((filter) => {
              const selected = getSelectedValues(filter.id);
              const hasSelection = selected.length > 0;

              return (
                <div
                  key={filter.id}
                  className="border-b border-oh-border/70 last:border-b-0"
                >
                  {/* Filter row - clickable to open detail */}
                  <button
                    type="button"
                    onClick={() => setActiveFilter(filter.id)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors duration-200 active:bg-oh-muted"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`text-[15px] text-oh-ink ${
                          hasSelection ? "font-semibold" : "font-medium"
                        }`}
                      >
                        {filter.label}
                      </span>
                      {hasSelection && (
                        <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-oh-gold-soft px-2 font-oh-mono text-xs font-bold tabular-nums text-oh-gold-ink">
                          {selected.length}
                        </span>
                      )}
                    </div>
                    <ChevronRight
                      className="h-5 w-5 shrink-0 text-oh-faint"
                      aria-hidden
                    />
                  </button>

                  {/* Selected values as removable chips (scroll horizontal) */}
                  {hasSelection && (
                    <div className="oh-scroll-x -mt-1 flex gap-2 px-5 pb-3.5">
                      {selected.map((value) => (
                        <Chip
                          key={value}
                          active
                          onRemove={() =>
                            toggleSelection(filter.id, value, filter.isMulti)
                          }
                          className="h-9 px-3 text-[13px]"
                        >
                          {filter.isColor && (
                            <span
                              className="h-3.5 w-3.5 rounded-full ring-1 ring-oh-gold-ink/30"
                              style={{ backgroundColor: getColors(value) }}
                            />
                          )}
                          <span className="max-w-[140px] truncate">
                            {value}
                          </span>
                        </Chip>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Footer */}
          <div className="oh-safe-b sticky bottom-0 shrink-0 border-t border-oh-border bg-oh-raised px-5 pt-3">
            <div className="flex gap-2 pb-3">
              {hasActiveFilters && (
                <OhButton
                  variant="secondary"
                  size="lg"
                  className="flex-1 px-4"
                  onClick={clearAllFilters}
                >
                  <FilterX className="h-4 w-4" aria-hidden />
                  {t("common.clear")}
                </OhButton>
              )}
              <OhButton
                variant="primary"
                size="lg"
                className={`${hasActiveFilters ? "flex-[1.4]" : "w-full"} px-4`}
                onClick={onClose}
              >
                {t("common.showResults")}
              </OhButton>
            </div>
          </div>
        </div>
      ) : (
        /* Filter Detail View */
        <div
          className="flex flex-col font-oh-sans text-oh-ink"
          style={{ maxHeight: "calc(92vh - 24px)" }}
        >
          {/* Header */}
          <div className="sticky top-0 z-10 border-b border-oh-border bg-oh-raised px-5 pb-4 pt-1">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <IconButton
                  aria-label="Volver"
                  tone="ghost"
                  className="-ml-1 bg-oh-muted text-oh-ink"
                  onClick={() => setActiveFilter(null)}
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden />
                </IconButton>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className="truncate font-oh-display text-[24px] leading-none tracking-[-0.01em] text-oh-ink">
                    {activeFilterConfig?.label}
                  </h2>
                  {getSelectedValues(activeFilter).length > 0 && (
                    <p className="text-[13px] text-oh-subtle">
                      {t("filters.selected", {
                        count: getSelectedValues(activeFilter).length,
                      })}
                    </p>
                  )}
                </div>
              </div>
              {getSelectedValues(activeFilter).length > 0 && (
                <button
                  type="button"
                  onClick={() => clearFilter(activeFilter)}
                  className="oh-press flex h-10 shrink-0 items-center rounded-oh-control px-4 text-sm font-semibold text-oh-live transition-colors duration-200 active:bg-oh-live-soft"
                >
                  {t("common.clear")}
                </button>
              )}
            </div>

            {/* Search (if searchable) */}
            {activeFilterConfig?.isSearchable && (
              <SearchField
                ref={searchInputRef}
                placeholder={`${t("common.searchPlaceholder")}`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onClear={() => setSearchQuery("")}
                wrapperClassName="mt-3 h-11 border-transparent bg-oh-muted shadow-none"
              />
            )}
          </div>

          {/* Selected items pills */}
          {getSelectedValues(activeFilter).length > 0 && (
            <div className="border-b border-oh-border bg-oh-muted/50 py-3">
              <p className={`${eyebrow} mb-2 px-5`}>Elegidos</p>
              <div className="oh-scroll-x flex gap-2 px-5">
                {getSelectedValues(activeFilter).map((value) => (
                  <Chip
                    key={value}
                    active
                    onRemove={() =>
                      toggleSelection(
                        activeFilter,
                        value,
                        activeFilterConfig?.isMulti ?? true
                      )
                    }
                  >
                    {activeFilterConfig?.isColor && (
                      <span
                        className="h-3.5 w-3.5 rounded-full ring-1 ring-oh-gold-ink/30"
                        style={{ backgroundColor: getColors(value) }}
                      />
                    )}
                    <span className="max-w-[180px] truncate">{value}</span>
                  </Chip>
                ))}
              </div>
            </div>
          )}

          {/* Options List - Scrollable */}
          <div className="flex-1 overflow-y-auto overscroll-contain">
            {filteredOptions.length === 0 ? (
              <div className="px-5 py-12 text-center text-[15px] text-oh-subtle">
                {t("filters.noResults")}
              </div>
            ) : (
              filteredOptions.map((option) => {
                const isSelected = getSelectedValues(activeFilter).includes(
                  option.value
                );
                const isDisabled = getDisabledOptions(activeFilter).includes(
                  option.value
                );

                return (
                  <button
                    type="button"
                    key={option.value}
                    aria-pressed={isSelected}
                    onClick={() => {
                      if (!isDisabled) {
                        toggleSelection(
                          activeFilter,
                          option.value,
                          activeFilterConfig?.isMulti ?? true
                        );
                      }
                    }}
                    disabled={isDisabled}
                    className={`flex min-h-[52px] w-full items-center justify-between gap-3 border-b border-oh-border/70 px-5 py-3 text-left transition-colors duration-200 ${
                      isDisabled
                        ? "cursor-not-allowed opacity-40"
                        : isSelected
                        ? "bg-oh-gold-soft/60 active:bg-oh-gold-soft"
                        : "active:bg-oh-muted"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {activeFilterConfig?.isColor && (
                        <span
                          className="h-6 w-6 shrink-0 rounded-full shadow-oh-xs ring-1 ring-oh-border"
                          style={{
                            backgroundColor: getColors(option.value),
                          }}
                        />
                      )}
                      <span
                        className={`text-[15px] ${
                          isSelected
                            ? "font-semibold text-oh-gold-ink"
                            : "text-oh-ink"
                        }`}
                      >
                        {option.label}
                      </span>
                    </div>
                    <span
                      aria-hidden
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${
                        isSelected
                          ? "bg-oh-gold text-oh-on-gold"
                          : "border-2 border-oh-border"
                      }`}
                    >
                      {isSelected && <Check className="h-4 w-4" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Done Button */}
          <div className="oh-safe-b sticky bottom-0 shrink-0 border-t border-oh-border bg-oh-raised px-5 pt-3">
            <div className="pb-3">
              <OhButton
                variant="primary"
                size="lg"
                block
                onClick={() => setActiveFilter(null)}
              >
                {t("common.done")}
                {getSelectedValues(activeFilter).length > 0 && (
                  <span className="font-oh-mono tabular-nums opacity-80">
                    ({getSelectedValues(activeFilter).length})
                  </span>
                )}
              </OhButton>
            </div>
          </div>
        </div>
      )}
    </BaseDrawer>
  );
};

export default MobileFiltersDrawer;
