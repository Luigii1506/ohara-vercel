"use client";

import React from "react";
import { ActiveFilterChips, type ActiveFilterChip } from "@/components/oh";
import { useI18n } from "@/components/i18n/I18nProvider";

interface ActiveFiltersProps {
  searchTerm: string;
  selectedType: string;
  selectedPurpose: string;
  selectedVisibility: string;
  selectedStatus: string;
  selectedColors: string[];
  selectedCardsRange: string;
  onClearSearch: () => void;
  onClearType: () => void;
  onClearPurpose: () => void;
  onClearVisibility: () => void;
  onClearStatus: () => void;
  onClearColor: (color: string) => void;
  onClearCardsRange: () => void;
  onClearAll: () => void;
}

// Colores de las carpetas (datos, no tema): la muestra del chip.
const colorMap: Record<string, { label: string; labelEn: string; color: string }> = {
  red: { label: "Rojo", labelEn: "Red", color: "#ef4444" },
  blue: { label: "Azul", labelEn: "Blue", color: "#3b82f6" },
  green: { label: "Verde", labelEn: "Green", color: "#10b981" },
  yellow: { label: "Amarillo", labelEn: "Yellow", color: "#f59e0b" },
  purple: { label: "Púrpura", labelEn: "Purple", color: "#8b5cf6" },
  pink: { label: "Rosa", labelEn: "Pink", color: "#ec4899" },
  orange: { label: "Naranja", labelEn: "Orange", color: "#f97316" },
  gray: { label: "Gris", labelEn: "Gray", color: "#6b7280" },
};

type Bi = { es: string; en: string };

const typeLabels: Record<string, Bi> = {
  folder: { es: "Carpetas", en: "Folders" },
  list: { es: "Listas", en: "Lists" },
};

const visibilityLabels: Record<string, Bi> = {
  public: { es: "Públicas", en: "Public" },
  private: { es: "Privadas", en: "Private" },
};

const purposeLabels: Record<string, Bi> = {
  GENERAL: { es: "General", en: "General" },
  INVENTORY: { es: "Venta", en: "For sale" },
};

const statusLabels: Record<string, Bi> = {
  "with-cards": { es: "Con cartas", en: "With cards" },
  empty: { es: "Vacías", en: "Empty" },
};

const cardsRangeLabels: Record<string, Bi> = {
  empty: { es: "0 cartas", en: "0 cards" },
  "1-10": { es: "1-10 cartas", en: "1-10 cards" },
  "11-50": { es: "11-50 cartas", en: "11-50 cards" },
  "51-100": { es: "51-100 cartas", en: "51-100 cards" },
  "100+": { es: "100+ cartas", en: "100+ cards" },
};

export const ActiveFilters: React.FC<ActiveFiltersProps> = ({
  searchTerm,
  selectedType,
  selectedPurpose,
  selectedVisibility,
  selectedStatus,
  selectedColors,
  selectedCardsRange,
  onClearSearch,
  onClearType,
  onClearPurpose,
  onClearVisibility,
  onClearStatus,
  onClearColor,
  onClearCardsRange,
  onClearAll,
}) => {
  const { tx } = useI18n();
  const pick = (map: Record<string, Bi>, key: string) => (map[key] ? tx(map[key].es, map[key].en) : key);
  const hasActiveFilters =
    searchTerm.trim() !== "" ||
    selectedType !== "all" ||
    selectedPurpose !== "all" ||
    selectedVisibility !== "all" ||
    selectedStatus !== "all" ||
    selectedColors.length > 0 ||
    selectedCardsRange !== "all";

  if (!hasActiveFilters) return null;

  const chips: ActiveFilterChip[] = [];
  const chip = (key: string, label: React.ReactNode, onRemove: () => void, swatch?: string) =>
    chips.push({ key, label, onRemove, swatch });

  if (searchTerm.trim() !== "")
    chip("search", `${tx("Buscar", "Search")}: ${searchTerm.length > 20 ? `${searchTerm.slice(0, 20)}…` : searchTerm}`, onClearSearch);
  if (selectedType !== "all") chip("type", pick(typeLabels, selectedType), onClearType);
  if (selectedPurpose !== "all") chip("purpose", pick(purposeLabels, selectedPurpose), onClearPurpose);
  if (selectedVisibility !== "all")
    chip("visibility", pick(visibilityLabels, selectedVisibility), onClearVisibility);
  if (selectedStatus !== "all") chip("status", pick(statusLabels, selectedStatus), onClearStatus);
  for (const color of selectedColors)
    chip(`color-${color}`, (colorMap[color] ? tx(colorMap[color].label, colorMap[color].labelEn) : color), () => onClearColor(color), colorMap[color]?.color);
  if (selectedCardsRange !== "all")
    chip("range", pick(cardsRangeLabels, selectedCardsRange), onClearCardsRange);

  return <ActiveFilterChips chips={chips} onClearAll={onClearAll} className="mb-5" />;
};

export default ActiveFilters;
