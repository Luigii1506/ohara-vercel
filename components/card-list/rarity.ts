import { BLOCK_X } from "@/lib/cards/legality";

/**
 * Rareza y bloque «gritando» en la lista de cartas (dueño 2026-12-21). Puro: sigla + color de cada rareza (colores del
 * juego, no del tema) y cómo se escribe el bloque. Vive en components/ para que Tailwind vea sus clases.
 */

type RarityStyle = { short: string; label: string; className: string };

const RARITIES: Record<string, RarityStyle> = {
  common: { short: "C", label: "Common", className: "bg-slate-500 text-white" },
  uncommon: { short: "UC", label: "Uncommon", className: "bg-emerald-600 text-white" },
  rare: { short: "R", label: "Rare", className: "bg-sky-600 text-white" },
  "super rare": { short: "SR", label: "Super Rare", className: "bg-violet-600 text-white" },
  "secret rare": { short: "SEC", label: "Secret Rare", className: "bg-oh-gold text-oh-on-gold" },
  leader: { short: "L", label: "Leader", className: "bg-orange-600 text-white" },
  promo: { short: "P", label: "Promo", className: "bg-oh-navy text-white" },
  "special card": { short: "SP", label: "Special", className: "bg-fuchsia-600 text-white" },
  "treasure rare": { short: "TR", label: "Treasure Rare", className: "bg-amber-600 text-white" },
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
