import { LIST_PURPOSE_LABELS, normalizeListPurpose, type ListPurpose } from "@/lib/lists/purpose";
import type { Lang } from "@/lib/i18n/lang";

/** Nombre del tipo de carpeta en inglés (el español sale de `LIST_PURPOSE_LABELS`). */
const LIST_PURPOSE_LABELS_EN: Record<ListPurpose, string> = {
  GENERAL: "General",
  PERSONAL_COLLECTION: "Collection",
  INVENTORY: "For sale",
  WISHLIST: "General",
};

/** Tipo de carpeta en el idioma de la página. */
export function purposeLabelOf(value: unknown, lang: Lang): string {
  const purpose = normalizeListPurpose(value);
  return lang === "en" ? LIST_PURPOSE_LABELS_EN[purpose] : LIST_PURPOSE_LABELS[purpose];
}
