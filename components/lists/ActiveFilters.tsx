"use client";

import React from "react";
import { Button, Chip } from "@/components/oh";

interface ActiveFiltersProps {
  searchTerm: string;
  selectedType: string;
  selectedPurpose: string;
  selectedVisibility: string;
  selectedStatus: string;
  selectedColors: string[];
  selectedCardsRange: string;
  sortBy: string;
  onClearSearch: () => void;
  onClearType: () => void;
  onClearPurpose: () => void;
  onClearVisibility: () => void;
  onClearStatus: () => void;
  onClearColor: (color: string) => void;
  onClearCardsRange: () => void;
  onClearSort: () => void;
  onClearAll: () => void;
}

// Colores de las carpetas (datos, no tema): la muestra del chip.
const colorMap: Record<string, { label: string; color: string }> = {
  red: { label: "Rojo", color: "#ef4444" },
  blue: { label: "Azul", color: "#3b82f6" },
  green: { label: "Verde", color: "#10b981" },
  yellow: { label: "Amarillo", color: "#f59e0b" },
  purple: { label: "Púrpura", color: "#8b5cf6" },
  pink: { label: "Rosa", color: "#ec4899" },
  orange: { label: "Naranja", color: "#f97316" },
  gray: { label: "Gris", color: "#6b7280" },
};

const typeLabels: Record<string, string> = {
  folder: "Carpetas",
  list: "Listas",
};

const visibilityLabels: Record<string, string> = {
  public: "Públicas",
  private: "Privadas",
};

const purposeLabels: Record<string, string> = {
  GENERAL: "General",
  INVENTORY: "Venta",
};

const statusLabels: Record<string, string> = {
  "with-cards": "Con cartas",
  empty: "Vacías",
};

const cardsRangeLabels: Record<string, string> = {
  empty: "0 cartas",
  "1-10": "1-10 cartas",
  "11-50": "11-50 cartas",
  "51-100": "51-100 cartas",
  "100+": "100+ cartas",
};

const sortLabels: Record<string, string> = {
  "name-asc": "Nombre A-Z",
  "name-desc": "Nombre Z-A",
  "date-desc": "Más reciente",
  "date-asc": "Más antiguo",
  "cards-desc": "Más cartas",
  "cards-asc": "Menos cartas",
  "pages-desc": "Más páginas",
  "pages-asc": "Menos páginas",
};

export const ActiveFilters: React.FC<ActiveFiltersProps> = ({
  searchTerm,
  selectedType,
  selectedPurpose,
  selectedVisibility,
  selectedStatus,
  selectedColors,
  selectedCardsRange,
  sortBy,
  onClearSearch,
  onClearType,
  onClearPurpose,
  onClearVisibility,
  onClearStatus,
  onClearColor,
  onClearCardsRange,
  onClearSort,
  onClearAll,
}) => {
  const hasActiveFilters =
    searchTerm.trim() !== "" ||
    selectedType !== "all" ||
    selectedPurpose !== "all" ||
    selectedVisibility !== "all" ||
    selectedStatus !== "all" ||
    selectedColors.length > 0 ||
    selectedCardsRange !== "all" ||
    sortBy !== "date-desc";

  if (!hasActiveFilters) return null;

  const chip = (key: string, label: React.ReactNode, onRemove: () => void, swatch?: string) => (
    <Chip key={key} active onRemove={onRemove} title="Quitar filtro">
      {swatch ? <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: swatch }} /> : null}
      {label}
    </Chip>
  );

  // Celular: una fila que se desliza. Escritorio: se acomodan en varias filas.
  return (
    <div className="oh-fade mb-5 flex items-center gap-2">
      <div className="oh-scroll-x -mx-4 flex min-w-0 flex-1 items-center gap-2 px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
        {searchTerm.trim() !== "" &&
          chip("search", `Buscar: ${searchTerm.length > 20 ? `${searchTerm.slice(0, 20)}…` : searchTerm}`, onClearSearch)}
        {selectedType !== "all" && chip("type", typeLabels[selectedType] || selectedType, onClearType)}
        {selectedPurpose !== "all" && chip("purpose", purposeLabels[selectedPurpose] || selectedPurpose, onClearPurpose)}
        {selectedVisibility !== "all" &&
          chip("visibility", visibilityLabels[selectedVisibility] || selectedVisibility, onClearVisibility)}
        {selectedStatus !== "all" && chip("status", statusLabels[selectedStatus] || selectedStatus, onClearStatus)}
        {selectedColors.map((color) =>
          chip(`color-${color}`, colorMap[color]?.label || color, () => onClearColor(color), colorMap[color]?.color),
        )}
        {selectedCardsRange !== "all" &&
          chip("range", cardsRangeLabels[selectedCardsRange] || selectedCardsRange, onClearCardsRange)}
        {sortBy !== "date-desc" && chip("sort", `Orden: ${sortLabels[sortBy] || sortBy}`, onClearSort)}
      </div>
      <Button variant="ghost" size="sm" onClick={onClearAll} className="h-10 shrink-0 text-oh-live hover:bg-oh-live-soft">
        Limpiar todo
      </Button>
    </div>
  );
};

export default ActiveFilters;
