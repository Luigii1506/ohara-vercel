import { ROLE_HINT, ROLE_LABEL, type ListMemberRole, type ListRole } from "@/lib/lists/roles";
import type { Lang } from "@/lib/i18n/lang";

/** Nombre de cada permiso en inglés (el español sale de `ROLE_LABEL`). */
const ROLE_LABEL_EN: Record<ListRole, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  EDIT: "Editor",
  SALES: "Sales",
  VIEW: "Viewer",
};

const ROLE_HINT_EN: Record<ListMemberRole, string> = {
  VIEW: "Sees everything, changes nothing",
  SALES: "Sees and manages sales, doesn't touch cards",
  EDIT: "Adds, moves and removes cards; prices and pages",
  ADMIN: "All of the above + folder settings",
};

/** Nombre del permiso en el idioma de la página. Sin rol conocido, regresa el texto que mandó el servidor. */
export function roleLabelOf(role: ListRole | null | undefined, lang: Lang, fallback?: string | null): string {
  if (!role || !(role in ROLE_LABEL)) return fallback ?? "";
  return lang === "en" ? ROLE_LABEL_EN[role] : ROLE_LABEL[role];
}

export function roleHintOf(role: ListMemberRole, lang: Lang): string {
  return lang === "en" ? ROLE_HINT_EN[role] : ROLE_HINT[role];
}
