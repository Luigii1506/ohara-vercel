"use client";

import React, { forwardRef } from "react";
import { X } from "lucide-react";
import { Button as OhButton, IconButton } from "@/components/oh/primitives";
import MultiSelect, { Option } from "./MultiSelect";
import { oneLabel } from "./filterLabel";
import SingleSelect from "./SingleSelect";
import { FilterX, Check } from "lucide-react";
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
  blockOptions,
} from "@/helpers/constants";

interface FiltersSidebarProps {
  // "overlay" (default): panel flotante de pantalla completa con backdrop, tal
  // como se usa hoy en el resto de la app. "inline": columna persistente sin
  // backdrop ni botón de cerrar, para incrustar dentro de otro layout (ej. el
  // modal de Agregar cartas).
  variant?: "overlay" | "inline";
  // Solo "inline": sin el encabezado «Filters / Clear» (quien lo usa pone el suyo) y
  // clases para la lista de filtros (ej. dos columnas en escritorio).
  hideHeader?: boolean;
  contentClassName?: string;
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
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
  selectedSets: string[];
  setSelectedSets: (sets: string[]) => void;
  selectedCosts: string[];
  setSelectedCosts: (costs: string[]) => void;
  selectedPower: string[];
  setSelectedPower: (power: string[]) => void;
  selectedAttributes: string[];
  setSelectedAttributes: (attributes: string[]) => void;
  disabledColors?: string[];
  disabledTypes?: string[];
  selectedAltArts: string[];
  setSelectedAltArts: (altArts: string[]) => void;
  selectedCodes: string[];
  setSelectedCodes: (codes: string[]) => void;
  // Bloque de regulación (1-5) y legalidad Standard — opcionales.
  selectedBlocks?: string[];
  setSelectedBlocks?: (blocks: string[]) => void;
  standardLegalOnly?: boolean;
  setStandardLegalOnly?: (value: boolean) => void;
}

const FiltersSidebar = forwardRef<HTMLDivElement, FiltersSidebarProps>(
  (
    {
      variant = "overlay",
      hideHeader = false,
      contentClassName,
      isOpen,
      setIsOpen,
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
      selectedSets,
      setSelectedSets,
      selectedCosts,
      setSelectedCosts,
      selectedPower,
      setSelectedPower,
      selectedAttributes,
      setSelectedAttributes,
      disabledColors,
      disabledTypes,
      selectedAltArts,
      setSelectedAltArts,
      selectedCodes,
      setSelectedCodes,
      selectedBlocks,
      setSelectedBlocks,
      standardLegalOnly,
      setStandardLegalOnly,
    },
    ref
  ) => {
    const hasActiveFilters =
      selectedColors.length > 0 ||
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
      selectedCodes.length > 0;

    const clearAll = () => {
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
      setSelectedBlocks?.([]);
      setStandardLegalOnly?.(false);
    };

    const filtersContent = (
      <>
        <MultiSelect
              options={setCodesOptions}
              selected={selectedCodes}
              setSelected={setSelectedCodes}
              displaySelectedAs={(selected) =>
                oneLabel(selected, setCodesOptions, "Códigos")
              }
              searchPlaceholder="Buscar código…"
              isSearchable={true}
              isSolid={true}
            />

            <MultiSelect
              options={setOptions}
              selected={selectedSets}
              setSelected={setSelectedSets}
              displaySelectedAs={(selected) =>
                oneLabel(selected, setOptions, "Sets")
              }
              searchPlaceholder="Buscar set…"
              isSearchable={true}
              isSolid={true}
            />

            <MultiSelect
              options={altArtOptions}
              selected={selectedAltArts}
              setSelected={setSelectedAltArts}
              displaySelectedAs={(selected) =>
                oneLabel(selected, altArtOptions, "Versiones")
              }
              searchPlaceholder="Buscar versión…"
              isSolid={true}
            />

            <MultiSelect
              options={rarityOptions}
              selected={selectedRarities}
              setSelected={setSelectedRarities}
              displaySelectedAs={(selected) =>
                oneLabel(selected, rarityOptions, "Rareza")
              }
              searchPlaceholder="Buscar rareza…"
              isSolid={true}
            />

            {setSelectedBlocks && (
              <MultiSelect
                options={blockOptions}
                selected={selectedBlocks ?? []}
                setSelected={setSelectedBlocks}
                displaySelectedAs={(selected) =>
                  selected.length === 1
                    ? `Bloque ${selected[0]}`
                    : "Bloque"
                }
                searchPlaceholder="Bloque..."
                isSolid={true}
              />
            )}

            {setStandardLegalOnly && (
              <button
                type="button"
                aria-pressed={!!standardLegalOnly}
                onClick={() => setStandardLegalOnly(!standardLegalOnly)}
                className={
                  "oh-press flex h-11 items-center gap-2.5 rounded-oh-control border px-4 text-sm font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-oh-gold " +
                  (standardLegalOnly
                    ? "border-transparent bg-oh-primary text-oh-on-primary hover:brightness-95"
                    : "border-oh-border bg-oh-surface text-oh-ink hover:border-oh-ink/30 hover:bg-oh-muted/60")
                }
              >
                <span
                  className={
                    "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors duration-200 " +
                    (standardLegalOnly
                      ? "border-oh-primary bg-oh-primary text-oh-on-primary"
                      : "border-oh-border bg-oh-surface")
                  }
                >
                  {standardLegalOnly ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
                </span>
                Solo legal (Standard)
              </button>
            )}

            <MultiSelect
              options={categoryOptions}
              selected={selectedCategories}
              setSelected={setSelectedCategories}
              displaySelectedAs={(selected) =>
                oneLabel(selected, categoryOptions, "Tipo")
              }
              searchPlaceholder="Buscar tipo…"
              isSolid={true}
              disabledOptions={disabledTypes}
            />

            <MultiSelect
              options={colorOptions}
              selected={selectedColors}
              setSelected={setSelectedColors}
              buttonLabel="Color"
              searchPlaceholder="Buscar color"
              displaySelectedAs={(selected) =>
                oneLabel(selected, colorOptions, "Color")
              }
              isColor={true}
              isSolid={true}
              disabledOptions={disabledColors}
            />

            <MultiSelect
              options={costOptions}
              selected={selectedCosts}
              setSelected={setSelectedCosts}
              displaySelectedAs={(selected) =>
                oneLabel(selected, costOptions, "Costo")
              }
              searchPlaceholder="Buscar costo…"
              isSearchable={true}
              isSolid={true}
            />
            <MultiSelect
              options={powerOptions}
              selected={selectedPower}
              setSelected={setSelectedPower}
              displaySelectedAs={(selected) =>
                oneLabel(selected, powerOptions, "Poder")
              }
              searchPlaceholder="Buscar poder…"
              isSearchable={true}
              isSolid={true}
            />

            <SingleSelect
              options={counterOptions}
              selected={selectedCounter}
              setSelected={setSelectedCounter}
              buttonLabel="Counter"
              isColor={false}
              isSolid={true}
            />
            <MultiSelect
              options={effectsOptions}
              selected={selectedEffects}
              setSelected={setSelectedEffects}
              displaySelectedAs={(selected) =>
                oneLabel(selected, effectsOptions, "Efectos")
              }
              searchPlaceholder="Buscar efecto…"
              isSearchable={true}
              isSolid={true}
            />

            <SingleSelect
              options={triggerOptions}
              selected={selectedTrigger}
              setSelected={setSelectedTrigger}
              buttonLabel="Activador"
              isColor={false}
              isSolid={true}
            />

            <MultiSelect
              options={typesOptions}
              selected={selectedTypes}
              setSelected={setSelectedTypes}
              displaySelectedAs={(selected) =>
                oneLabel(selected, typesOptions, "Familia")
              }
              searchPlaceholder="Buscar familia…"
              isSearchable={true}
              isSolid={true}
            />

            <MultiSelect
              options={atributeOptions}
              selected={selectedAttributes}
              setSelected={setSelectedAttributes}
              displaySelectedAs={(selected) =>
                oneLabel(selected, atributeOptions, "Atributo")
              }
              searchPlaceholder="Buscar atributo…"
              isSolid={true}
            />
      </>
    );

    if (variant === "inline") {
      return (
        <div
          className="flex h-full w-full flex-col border-r border-oh-border bg-oh-surface font-oh-sans text-oh-ink"
          ref={ref}
        >
          {hideHeader ? null : (
          <div className="flex h-12 flex-shrink-0 items-center justify-between border-b border-oh-border px-4">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-oh-subtle">Filtros</h2>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAll}
                className="oh-press -mr-2 flex h-8 items-center gap-1.5 rounded-oh-control px-3 text-xs font-semibold text-oh-live transition-colors duration-200 hover:bg-oh-live-soft"
              >
                <FilterX className="h-3.5 w-3.5" aria-hidden />
                Quitar
              </button>
            )}
          </div>
          )}
          <div className={contentClassName ?? "flex-1 overflow-y-auto p-3 flex flex-col gap-2"}>
            {filtersContent}
          </div>
        </div>
      );
    }

    return (
      <div
        className="oh-fade fixed inset-0 z-[99999] flex w-screen items-center justify-center bg-black/40 p-4 backdrop-blur-[4px]"
        ref={ref}
        onClick={() => setIsOpen(false)}
      >
        <div
          className="fixed inset-y-0 left-0 flex w-full max-w-[350px] flex-col border-r border-oh-border bg-oh-raised font-oh-sans text-oh-ink shadow-oh-pop"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-oh-border px-5 pb-4 pt-5">
            <h2 className="font-oh-display text-[26px] leading-none tracking-[-0.01em] text-oh-ink">
              Filtros
            </h2>
            <IconButton
              aria-label="Cerrar"
              tone="ghost"
              size="sm"
              className="bg-oh-muted text-oh-ink"
              onClick={() => setIsOpen(false)}
            >
              <X className="h-[18px] w-[18px]" aria-hidden />
            </IconButton>
          </div>

          {/* Contenedor de filtros con scroll */}
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-4 py-4">
            {filtersContent}
          </div>

          {/* Footer fijo */}
          <div className="flex shrink-0 gap-2 border-t border-oh-border bg-oh-raised px-4 py-4">
            <OhButton
              variant="secondary"
              className={`flex-1 ${
                hasActiveFilters
                  ? "text-oh-live"
                  : "cursor-not-allowed opacity-45"
              }`}
              onClick={clearAll}
            >
              <FilterX className="h-4 w-4" aria-hidden />
              Quitar filtros
            </OhButton>
            <OhButton
              variant="primary"
              className="flex-1"
              onClick={() => setIsOpen(false)}
            >
              Cerrar
            </OhButton>
          </div>
        </div>
      </div>
    );
  }
);

export default FiltersSidebar;
