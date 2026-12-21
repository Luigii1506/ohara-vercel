"use client";

import React from "react";
import { ActiveFilterChips, type ActiveFilterChip } from "@/components/oh";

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

  const chips: ActiveFilterChip[] = [];
  const chip = (key: string, label: React.ReactNode, onRemove: () => void, swatch?: string) =>
    chips.push({ key, label, onRemove, swatch });

  if (searchTerm.trim() !== "")
    chip("search", `Buscar: ${searchTerm.length > 20 ? `${searchTerm.slice(0, 20)}…` : searchTerm}`, onClearSearch);
  if (selectedType !== "all") chip("type", typeLabels[selectedType] || selectedType, onClearType);
  if (selectedPurpose !== "all") chip("purpose", purposeLabels[selectedPurpose] || selectedPurpose, onClearPurpose);
  if (selectedVisibility !== "all")
    chip("visibility", visibilityLabels[selectedVisibility] || selectedVisibility, onClearVisibility);
  if (selectedStatus !== "all") chip("status", statusLabels[selectedStatus] || selectedStatus, onClearStatus);
  for (const color of selectedColors)
    chip(`color-${color}`, colorMap[color]?.label || color, () => onClearColor(color), colorMap[color]?.color);
  if (selectedCardsRange !== "all")
    chip("range", cardsRangeLabels[selectedCardsRange] || selectedCardsRange, onClearCardsRange);
  if (sortBy !== "date-desc") chip("sort", `Orden: ${sortLabels[sortBy] || sortBy}`, onClearSort);

  return <ActiveFilterChips chips={chips} onClearAll={onClearAll} className="mb-5" />;
};

export default ActiveFilters;
