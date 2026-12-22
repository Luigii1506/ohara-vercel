"use client";

import React, { forwardRef } from "react";
import { useUser } from "@/app/context/UserContext";
import { Check, Folder, List, Globe, Lock, Package, Palette, Layers } from "lucide-react";
import { FilterChoice, FilterPanel, FilterSection as Section, type FilterOption } from "@/components/oh";
import { cn } from "@/lib/utils";
import {
  getCreatableListPurposesForRole,
  type ListPurpose,
} from "@/lib/lists/purpose";
import { useI18n } from "@/components/i18n/I18nProvider";
import { purposeLabelOf } from "@/components/lists/purposeText";

// Colores de las carpetas (datos, no tema): la muestra de cada opción.
const colorOptions = [
  { value: "red", label: "Rojo", labelEn: "Red", color: "#ef4444" },
  { value: "blue", label: "Azul", labelEn: "Blue", color: "#3b82f6" },
  { value: "green", label: "Verde", labelEn: "Green", color: "#10b981" },
  { value: "yellow", label: "Amarillo", labelEn: "Yellow", color: "#f59e0b" },
  { value: "purple", label: "Púrpura", labelEn: "Purple", color: "#8b5cf6" },
  { value: "pink", label: "Rosa", labelEn: "Pink", color: "#ec4899" },
  { value: "orange", label: "Naranja", labelEn: "Orange", color: "#f97316" },
  { value: "gray", label: "Gris", labelEn: "Gray", color: "#6b7280" },
];

/** Orden de /lists: va en su propio botón (`SortButton`), no en el panel. */
export const LIST_SORT_OPTIONS = [
  { value: "name-asc", label: "Nombre (A-Z)", labelEn: "Name (A-Z)" },
  { value: "name-desc", label: "Nombre (Z-A)", labelEn: "Name (Z-A)" },
  { value: "date-desc", label: "Más reciente", labelEn: "Newest" },
  { value: "date-asc", label: "Más antiguo", labelEn: "Oldest" },
  { value: "cards-desc", label: "Más cartas", labelEn: "Most cards" },
  { value: "cards-asc", label: "Menos cartas", labelEn: "Fewest cards" },
  { value: "pages-desc", label: "Más páginas", labelEn: "Most pages" },
  { value: "pages-asc", label: "Menos páginas", labelEn: "Fewest pages" },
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
      lockedPurpose,
      resultCount,
    },
    ref
  ) => {
    const { role } = useUser();
    const { tx, lang } = useI18n();
    const creatablePurposes = getCreatableListPurposesForRole(role);
    const purposeBaseline = lockedPurpose ?? "all";
    const hasActiveFilters =
      selectedType !== "all" ||
      selectedPurpose !== purposeBaseline ||
      selectedVisibility !== "all" ||
      selectedStatus !== "all" ||
      selectedColors.length > 0 ||
      selectedCardsRange !== "all";

    const clearAllFilters = () => {
      setSelectedType("all");
      setSelectedPurpose(purposeBaseline);
      setSelectedVisibility("all");
      setSelectedStatus("all");
      setSelectedColors([]);
      setSelectedCardsRange("all");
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
        <Section icon={<Folder className="h-4 w-4" />} label={tx("Tipo de lista", "Folder type")}>
          {choice(
            [
              { value: "all", label: tx("Todos", "All") },
              { value: "folder", label: tx("Carpetas", "Folders"), icon: <Folder className="h-3.5 w-3.5" aria-hidden /> },
              { value: "list", label: tx("Listas", "Lists"), icon: <List className="h-3.5 w-3.5" aria-hidden /> },
            ],
            selectedType,
            setSelectedType,
          )}
        </Section>

        <Section icon={<Package className="h-4 w-4" />} label={tx("Uso", "Purpose")}>
          {choice(
            [
              { value: "all", label: tx("Todos", "All") },
              ...creatablePurposes.map((purpose) => ({
                value: purpose as string,
                label: purposeLabelOf(purpose as ListPurpose, lang),
                disabled: Boolean(lockedPurpose),
              })),
            ],
            selectedPurpose,
            setSelectedPurpose,
          )}
          {lockedPurpose ? (
            <p className="text-[13px] text-oh-subtle">
              {tx("Esta vista está fija en", "This view is locked to")} {purposeLabelOf(lockedPurpose, lang)}.
            </p>
          ) : null}
        </Section>

        <Section icon={<Globe className="h-4 w-4" />} label={tx("Visibilidad", "Visibility")}>
          {choice(
            [
              { value: "all", label: tx("Todas", "All") },
              { value: "public", label: tx("Públicas", "Public"), icon: <Globe className="h-3.5 w-3.5" aria-hidden /> },
              { value: "private", label: tx("Privadas", "Private"), icon: <Lock className="h-3.5 w-3.5" aria-hidden /> },
            ],
            selectedVisibility,
            setSelectedVisibility,
          )}
        </Section>

        <Section icon={<Package className="h-4 w-4" />} label={tx("Estado del contenido", "Contents")}>
          {choice(
            [
              { value: "all", label: tx("Todas", "All") },
              { value: "with-cards", label: tx("Con cartas", "With cards") },
              { value: "empty", label: tx("Vacías", "Empty") },
            ],
            selectedStatus,
            setSelectedStatus,
          )}
        </Section>

        <Section icon={<Palette className="h-4 w-4" />} label={tx("Color de la carpeta", "Folder color")}>
          <div className="flex flex-wrap gap-2.5">
            {colorOptions.map((color) => {
              const active = selectedColors.includes(color.value);
              return (
                <button
                  key={color.value}
                  type="button"
                  aria-pressed={active}
                  aria-label={tx(color.label, color.labelEn)}
                  title={tx(color.label, color.labelEn)}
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
                .map((value) => {
                  const c = colorOptions.find((option) => option.value === value);
                  return c ? tx(c.label, c.labelEn) : undefined;
                })
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}
        </Section>

        <Section icon={<Layers className="h-4 w-4" />} label={tx("Rango de cartas", "Card count")}>
          {choice(
            [
              { value: "all", label: tx("Todas", "All") },
              { value: "empty", label: tx("Vacías (0)", "Empty (0)") },
              { value: "1-10", label: "1-10" },
              { value: "11-50", label: "11-50" },
              { value: "51-100", label: "51-100" },
              { value: "100+", label: "100+" },
            ],
            selectedCardsRange,
            setSelectedCardsRange,
          )}
        </Section>

      </div>
    );

    return (
      <FilterPanel
        open={isOpen}
        onOpenChange={setIsOpen}
        title={tx("Filtros", "Filters")}
        description={tx("Personaliza tu vista de binders, carpetas temáticas y venta", "Customize your view of binders, themed folders and sale folders")}
        onClear={clearAllFilters}
        canClear={hasActiveFilters}
        applyLabel={
          resultCount !== undefined
            ? tx(
                `Ver ${resultCount} ${resultCount === 1 ? "carpeta" : "carpetas"}`,
                `Show ${resultCount} ${resultCount === 1 ? "folder" : "folders"}`
              )
            : tx("Aplicar filtros", "Apply filters")
        }
      >
        {content}
      </FilterPanel>
    );
  }
);

ListsFiltersSidebar.displayName = "ListsFiltersSidebar";

export default ListsFiltersSidebar;
