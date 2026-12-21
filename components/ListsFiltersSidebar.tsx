"use client";

import React, { forwardRef } from "react";
import { useUser } from "@/app/context/UserContext";
import { Check, Folder, List, Globe, Lock, Package, Palette, Layers, ArrowUpDown } from "lucide-react";
import { FilterChoice, FilterPanel, FilterSection as Section, type FilterOption } from "@/components/oh";
import { cn } from "@/lib/utils";
import {
  getCreatableListPurposesForRole,
  LIST_PURPOSE_LABELS,
  type ListPurpose,
} from "@/lib/lists/purpose";

// Colores de las carpetas (datos, no tema): la muestra de cada opción.
const colorOptions = [
  { value: "red", label: "Rojo", color: "#ef4444" },
  { value: "blue", label: "Azul", color: "#3b82f6" },
  { value: "green", label: "Verde", color: "#10b981" },
  { value: "yellow", label: "Amarillo", color: "#f59e0b" },
  { value: "purple", label: "Púrpura", color: "#8b5cf6" },
  { value: "pink", label: "Rosa", color: "#ec4899" },
  { value: "orange", label: "Naranja", color: "#f97316" },
  { value: "gray", label: "Gris", color: "#6b7280" },
];

// Sort options
const sortOptions = [
  { value: "name-asc", label: "Nombre (A-Z)" },
  { value: "name-desc", label: "Nombre (Z-A)" },
  { value: "date-desc", label: "Más reciente" },
  { value: "date-asc", label: "Más antiguo" },
  { value: "cards-desc", label: "Más cartas" },
  { value: "cards-asc", label: "Menos cartas" },
  { value: "pages-desc", label: "Más páginas" },
  { value: "pages-asc", label: "Menos páginas" },
];

interface ListsFiltersSidebarProps {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;

  // Search
  searchTerm: string;
  setSearchTerm: (term: string) => void;

  // Type filter
  selectedType: string; // "all", "folder", "list"
  setSelectedType: (type: string) => void;

  selectedPurpose: string;
  setSelectedPurpose: (purpose: string) => void;

  // Visibility filter
  selectedVisibility: string; // "all", "public", "private"
  setSelectedVisibility: (visibility: string) => void;

  // Status filter
  selectedStatus: string; // "all", "with-cards", "empty"
  setSelectedStatus: (status: string) => void;

  // Color filter
  selectedColors: string[];
  setSelectedColors: (colors: string[]) => void;

  // Cards range (simplified to preset ranges)
  selectedCardsRange: string; // "all", "empty", "1-10", "11-50", "51-100", "100+"
  setSelectedCardsRange: (range: string) => void;

  // Sort
  sortBy: string;
  setSortBy: (sort: string) => void;
  lockedPurpose?: string | null;
  /** Cuántas carpetas quedan con estos filtros: el botón dice «Ver N carpetas». */
  resultCount?: number;
}

const ListsFiltersSidebar = forwardRef<
  HTMLDivElement,
  ListsFiltersSidebarProps
>(
  (
    {
      isOpen,
      setIsOpen,
      searchTerm,
      setSearchTerm,
      selectedType,
      setSelectedType,
      selectedPurpose,
      setSelectedPurpose,
      selectedVisibility,
      setSelectedVisibility,
      selectedStatus,
      setSelectedStatus,
      selectedColors,
      setSelectedColors,
      selectedCardsRange,
      setSelectedCardsRange,
      sortBy,
      setSortBy,
      lockedPurpose,
      resultCount,
    },
    ref
  ) => {
    const { role } = useUser();
    const creatablePurposes = getCreatableListPurposesForRole(role);
    const purposeBaseline = lockedPurpose ?? "all";
    const hasActiveFilters =
      selectedType !== "all" ||
      selectedPurpose !== purposeBaseline ||
      selectedVisibility !== "all" ||
      selectedStatus !== "all" ||
      selectedColors.length > 0 ||
      selectedCardsRange !== "all" ||
      sortBy !== "date-desc";

    const clearAllFilters = () => {
      setSelectedType("all");
      setSelectedPurpose(purposeBaseline);
      setSelectedVisibility("all");
      setSelectedStatus("all");
      setSelectedColors([]);
      setSelectedCardsRange("all");
      setSortBy("date-desc");
    };

    const handleColorToggle = (colorValue: string) => {
      if (selectedColors.includes(colorValue)) {
        setSelectedColors(selectedColors.filter((c) => c !== colorValue));
      } else {
        setSelectedColors([...selectedColors, colorValue]);
      }
    };

    const choice = <T extends string>(options: FilterOption<T>[], value: string, onChange: (next: T) => void) => (
      <FilterChoice options={options} value={value} onChange={onChange} />
    );

    const content = (
      <div ref={ref} className="contents">
        <Section icon={<Folder className="h-4 w-4" />} label="Tipo de lista">
          {choice(
            [
              { value: "all", label: "Todos" },
              { value: "folder", label: "Carpetas", icon: <Folder className="h-3.5 w-3.5" aria-hidden /> },
              { value: "list", label: "Listas", icon: <List className="h-3.5 w-3.5" aria-hidden /> },
            ],
            selectedType,
            setSelectedType,
          )}
        </Section>

        <Section icon={<Package className="h-4 w-4" />} label="Uso">
          {choice(
            [
              { value: "all", label: "Todos" },
              ...creatablePurposes.map((purpose) => ({
                value: purpose as string,
                label: LIST_PURPOSE_LABELS[purpose as ListPurpose],
                disabled: Boolean(lockedPurpose),
              })),
            ],
            selectedPurpose,
            setSelectedPurpose,
          )}
          {lockedPurpose ? (
            <p className="text-[13px] text-oh-subtle">
              Esta vista está fija en {LIST_PURPOSE_LABELS[lockedPurpose as ListPurpose]}.
            </p>
          ) : null}
        </Section>

        <Section icon={<Globe className="h-4 w-4" />} label="Visibilidad">
          {choice(
            [
              { value: "all", label: "Todas" },
              { value: "public", label: "Públicas", icon: <Globe className="h-3.5 w-3.5" aria-hidden /> },
              { value: "private", label: "Privadas", icon: <Lock className="h-3.5 w-3.5" aria-hidden /> },
            ],
            selectedVisibility,
            setSelectedVisibility,
          )}
        </Section>

        <Section icon={<Package className="h-4 w-4" />} label="Estado del contenido">
          {choice(
            [
              { value: "all", label: "Todas" },
              { value: "with-cards", label: "Con cartas" },
              { value: "empty", label: "Vacías" },
            ],
            selectedStatus,
            setSelectedStatus,
          )}
        </Section>

        <Section icon={<Palette className="h-4 w-4" />} label="Color de la carpeta">
          <div className="flex flex-wrap gap-2.5">
            {colorOptions.map((color) => {
              const active = selectedColors.includes(color.value);
              return (
                <button
                  key={color.value}
                  type="button"
                  aria-pressed={active}
                  aria-label={color.label}
                  title={color.label}
                  onClick={() => handleColorToggle(color.value)}
                  className={cn(
                    "oh-press flex h-11 w-11 items-center justify-center rounded-full outline-none ring-offset-2 ring-offset-oh-raised focus-visible:ring-2 focus-visible:ring-oh-gold",
                    active ? "ring-2 ring-oh-ink" : "ring-1 ring-oh-border",
                  )}
                  style={{ backgroundColor: color.color }}
                >
                  {active ? <Check className="h-4 w-4 text-white" strokeWidth={3} aria-hidden /> : null}
                </button>
              );
            })}
          </div>
          {selectedColors.length > 0 ? (
            <p className="text-[13px] text-oh-subtle">
              {selectedColors
                .map((value) => colorOptions.find((c) => c.value === value)?.label)
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}
        </Section>

        <Section icon={<Layers className="h-4 w-4" />} label="Rango de cartas">
          {choice(
            [
              { value: "all", label: "Todas" },
              { value: "empty", label: "Vacías (0)" },
              { value: "1-10", label: "1-10" },
              { value: "11-50", label: "11-50" },
              { value: "51-100", label: "51-100" },
              { value: "100+", label: "100+" },
            ],
            selectedCardsRange,
            setSelectedCardsRange,
          )}
        </Section>

        <Section icon={<ArrowUpDown className="h-4 w-4" />} label="Ordenar por">
          {choice(sortOptions, sortBy, setSortBy)}
        </Section>
      </div>
    );

    return (
      <FilterPanel
        open={isOpen}
        onOpenChange={setIsOpen}
        title="Filtros"
        description="Personaliza tu vista de binders, carpetas temáticas y venta"
        onClear={clearAllFilters}
        canClear={hasActiveFilters}
        applyLabel={
          resultCount !== undefined
            ? `Ver ${resultCount} ${resultCount === 1 ? "carpeta" : "carpetas"}`
            : "Aplicar filtros"
        }
      >
        {content}
      </FilterPanel>
    );
  }
);

ListsFiltersSidebar.displayName = "ListsFiltersSidebar";

export default ListsFiltersSidebar;
