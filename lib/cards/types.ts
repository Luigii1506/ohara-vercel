import { CardWithCollectionData } from "@/types";

export type CardsSortBy =
  | "price_high"
  | "price_low"
  | "code_asc"
  | "code_desc"
  | "name_asc"
  | "name_desc"
  | "newest" // los sets del más nuevo al más viejo; promos y lo demás al final (lib/cards/releaseOrder.ts)
  | "collection"; // default sort by collection order

export type CardsFilters = {
  search?: string;
  searchSetId?: number; // explicit set id selected from autocomplete
  searchSetIds?: number[]; // internal: resolved set/product matches from smart search
  searchSetOnly?: boolean; // internal: the raw search resolves to a specific set title/code
  searchSetAnyRegion?: boolean; // internal: exact set searches can bypass the active region
  searchInSet?: boolean; // internal: `search` es lo que se busca DENTRO de searchSetIds («eb05 sp» → «sp»)
  searchResolved?: boolean; // internal: ya se separó el set del texto (no volver a hacerlo)
  skipRegionScope?: boolean; // internal: no aplicar el scope de región por defecto (ej. Mi Colección, que muestra todas las regiones salvo filtro explícito)
  sets?: string[];
  setCodes?: string[];
  /** Códigos EXACTOS (OP01-016, ST01-001): «Pegar lista» y «Cambiar arte» de /proxies. */
  exactCodes?: string[];
  colors?: string[];
  colorsAll?: boolean; // con varios colores: la carta debe tener TODOS («Rojo y Azul»); sin esto basta uno
  rarities?: string[];
  categories?: string[];
  excludeCategories?: string[];
  costs?: string[];
  power?: string[];
  attributes?: string[];
  types?: string[];
  effects?: string[];
  altArts?: string[];
  region?: string;
  counter?: string;
  trigger?: string;
  regulationMarks?: number[]; // filtrar por bloque(s) de regulación (1-5)
  standardLegal?: boolean; // solo lo que se juega hoy en Standard (lib/cards/legality.ts)
  sortBy?: CardsSortBy;
  baseOnly?: boolean; // When true, only return base cards (no alternates)
};

export type CardsPage = {
  items: CardWithCollectionData[];
  nextCursor: number | null;
  hasMore: boolean;
  totalCount: number;
};

export const mergeFiltersWithSetCode = (
  filters: CardsFilters,
  setCode: string | null
): CardsFilters => {
  if (!setCode) return filters;

  const sets = new Set(filters.sets ?? []);
  sets.add(setCode);

  return {
    ...filters,
    sets: Array.from(sets),
  };
};

export type FetchCardsPageOptions = {
  filters: CardsFilters;
  limit: number;
  cursor?: number | null;
  includeRelations?: boolean;
  includeAlternates?: boolean;
  includeCounts?: boolean;
};

export type FetchAllCardsOptions = {
  filters: CardsFilters;
  includeRelations?: boolean;
  includeAlternates?: boolean;
  includeCounts?: boolean;
  limit?: number | null;
};
