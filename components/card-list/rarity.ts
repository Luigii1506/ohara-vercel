import { BLOCK_X } from "@/lib/cards/legality";

/**
 * Rareza y bloque «gritando» en la lista de cartas (dueño 2026-12-21). Puro: sigla + color (de texto) de cada rareza (colores del
 * juego, no del tema) y cómo se escribe el bloque. Vive en components/ para que Tailwind vea sus clases.
 */

type RarityStyle = { short: string; label: string; className: string };

const RARITIES: Record<string, RarityStyle> = {
  common: { short: "C", label: "Common", className: "text-slate-600" },
  uncommon: { short: "UC", label: "Uncommon", className: "text-emerald-600" },
  rare: { short: "R", label: "Rare", className: "text-sky-600" },
  "super rare": { short: "SR", label: "Super Rare", className: "text-violet-600" },
  "secret rare": { short: "SEC", label: "Secret Rare", className: "text-amber-600" },
  leader: { short: "L", label: "Leader", className: "text-orange-600" },
  promo: { short: "P", label: "Promo", className: "text-[#102642]" },
  "special card": { short: "SP", label: "Special", className: "text-fuchsia-600" },
  "treasure rare": { short: "TR", label: "Treasure Rare", className: "text-amber-700" },
};

/** Sigla y color de la rareza (null = sin rareza conocida: no se pinta). */
export function rarityStyle(rarity?: string | null): RarityStyle | null {
  if (!rarity) return null;
  return RARITIES[rarity.trim().toLowerCase()] ?? null;
}

/** «4», «X» o null. */
export function blockLabel(regulationMark?: number | null): string | null {
  if (regulationMark == null) return null;
  return regulationMark === BLOCK_X ? "X" : String(regulationMark);
}
