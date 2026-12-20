"use client";

import React, { forwardRef } from "react";
import { useUser } from "@/app/context/UserContext";
import * as RD from "@radix-ui/react-dialog";
import { X, FilterX, Check, Folder, List, Globe, Lock, Package, Palette, Layers, ArrowUpDown } from "lucide-react";
import { Button, Chip, DisplayTitle, Sheet, useIsDesktop } from "@/components/oh";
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
    const desktop = useIsDesktop();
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

    const choice = <T extends string>(
      options: { value: T; label: React.ReactNode; icon?: React.ReactNode; disabled?: boolean }[],
      value: string,
      onChange: (next: T) => void,
    ) => (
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
          </Chip>
        ))}
      </div>
    );

    const content = (
      <div ref={ref} className="flex flex-col gap-7 pb-2">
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

    const footer = (
      <div className="flex gap-3">
        <Button variant="secondary" onClick={clearAllFilters} disabled={!hasActiveFilters} className="flex-1">
          <FilterX className="h-4 w-4" aria-hidden />
          Limpiar
        </Button>
        <Button onClick={() => setIsOpen(false)} className="flex-[1.4]">
          {resultCount !== undefined
            ? `Ver ${resultCount} ${resultCount === 1 ? "carpeta" : "carpetas"}`
            : "Aplicar filtros"}
        </Button>
      </div>
    );

    const title = "Filtros";
    const description = "Personaliza tu vista de binders, carpetas temáticas y venta";

    // Celular: hoja de pantalla completa con el botón fijo abajo. Escritorio: panel lateral a la derecha.
    if (!desktop) {
      return (
        <Sheet open={isOpen} onOpenChange={setIsOpen} title={title} description={description} footer={footer} full>
          {content}
        </Sheet>
      );
    }

    return (
      <RD.Root open={isOpen} onOpenChange={setIsOpen}>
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
                <RD.Description className="text-sm leading-relaxed text-oh-subtle">{description}</RD.Description>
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
);

function Section({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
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

ListsFiltersSidebar.displayName = "ListsFiltersSidebar";

export default ListsFiltersSidebar;
