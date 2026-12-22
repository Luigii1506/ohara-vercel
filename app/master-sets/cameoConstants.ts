/** Constantes de Cameos que usan el servidor y el navegador. */

export type PriceField = "marketPrice" | "midPrice";

export const REGIONS = [
  { value: "US", label: "Inglés", labelEn: "English" },
  { value: "JP", label: "Japonés", labelEn: "Japanese" },
  { value: "all", label: "Todas", labelEn: "All" },
  { value: "KR", label: "Coreano", labelEn: "Korean" },
  { value: "CN", label: "Chino", labelEn: "Chinese" },
  { value: "FR", label: "Francés", labelEn: "French" },
  { value: "TH", label: "Tailandés", labelEn: "Thai" },
] as const;

/** Nombre del idioma en el idioma de la página. */
export const regionLabel = (region: string, lang: "es" | "en" = "es") => {
  const item = REGIONS.find((r) => r.value === region);
  return item ? (lang === "en" ? item.labelEn : item.label) : region;
};
