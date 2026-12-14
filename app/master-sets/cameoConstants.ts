/** Constantes de Cameos que usan el servidor y el navegador. */

export type PriceField = "marketPrice" | "midPrice";

export const REGIONS = [
  { value: "US", label: "Inglés" },
  { value: "JP", label: "Japonés" },
  { value: "all", label: "Todas" },
  { value: "KR", label: "Coreano" },
  { value: "CN", label: "Chino" },
  { value: "FR", label: "Francés" },
  { value: "TH", label: "Tailandés" },
] as const;
