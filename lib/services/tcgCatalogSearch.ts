import { Prisma, type TcgCatalogProduct } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { classifyAlternateArt } from "./tcgplayerCardData";
import { fetchProductPricing } from "./tcgcsv";
import type { PricingEntry } from "./tcgplayerClient";

/**
 * Búsquedas del TCG Linker sobre el mirror local `TcgCatalogProduct`
 * (sincronizado desde tcgcsv). Sustituye a las búsquedas de la API oficial de
 * TCGplayer, que ya no tenemos. Devuelve el mismo formato que esperaba el UI.
 */

type ExtendedEntry = { name: string; value: string };
type CatalogMetadata = {
  groupId?: number;
  groupName?: string;
  extendedData?: ExtendedEntry[];
} | null;

export type CatalogSearchResult = {
  productId: number;
  name: string;
  cleanName: string | null;
  imageUrl: string | null;
  url: string | null;
  groupId: number | null;
  groupName: string | null;
  number: string | null;
  rarity: string | null;
  cardType: string | null;
  isSealed: boolean;
  extendedData: ExtendedEntry[];
};

export type CatalogSearchResponse = {
  results: CatalogSearchResult[];
  totalResults: number;
  nextOffset: number | null;
};

export type CatalogSearchFilter = { name: string; values: string[] };

type Page = { limit: number; offset: number };

const ACTIVE: Prisma.TcgCatalogProductWhereInput = {
  NOT: { productStatus: "removed" },
};

const metadataOf = (row: TcgCatalogProduct) => row.metadata as CatalogMetadata;

export function toSearchResult(row: TcgCatalogProduct): CatalogSearchResult {
  const metadata = metadataOf(row);
  return {
    productId: row.productId,
    name: row.name,
    cleanName: row.cleanName,
    imageUrl: row.imageUrl,
    url: row.url,
    groupId: typeof metadata?.groupId === "number" ? metadata.groupId : null,
    groupName: metadata?.groupName ?? null,
    number: row.number,
    rarity: row.rarity,
    cardType: row.cardType,
    isSealed: row.isSealed,
    extendedData: metadata?.extendedData ?? [],
  };
}

const paginate = (
  results: CatalogSearchResult[],
  total: number,
  { offset }: Page,
): CatalogSearchResponse => ({
  results,
  totalResults: total,
  nextOffset: offset + results.length < total ? offset + results.length : null,
});

/**
 * Búsqueda por texto libre: cada palabra debe aparecer en el nombre o en el
 * código (Number). "luffy op13" → nombre con "luffy" Y código con "op13".
 */
export async function searchCatalogByText(
  text: string,
  page: Page,
): Promise<CatalogSearchResponse> {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  const where: Prisma.TcgCatalogProductWhereInput = {
    ...ACTIVE,
    AND: tokens.map((token) => ({
      OR: [
        { name: { contains: token, mode: "insensitive" } },
        { cleanName: { contains: token, mode: "insensitive" } },
        { number: { contains: token, mode: "insensitive" } },
      ],
    })),
  };

  const [total, rows] = await Promise.all([
    prisma.tcgCatalogProduct.count({ where }),
    prisma.tcgCatalogProduct.findMany({
      where,
      orderBy: [{ isSealed: "asc" }, { number: "asc" }, { name: "asc" }],
      skip: page.offset,
      take: page.limit,
    }),
  ]);

  return paginate(rows.map(toSearchResult), total, page);
}

// Filtros que viven en columnas → se resuelven en SQL.
const COLUMN_FILTERS: Record<string, "name" | "rarity" | "cardType"> = {
  productname: "name",
  rarity: "rarity",
  "card type": "cardType",
  cardtype: "cardType",
};

// Filtros que viven en metadata.extendedData → se resuelven en memoria.
const EXTENDED_FILTERS: Record<string, string> = {
  color: "Color",
  cost: "Cost",
  power: "Power",
  counter: "Counterplus",
  counterplus: "Counterplus",
  attribute: "Attribute",
};

const norm = (value: string) => value.trim().toLowerCase();

/**
 * Búsqueda por filtros con los mismos nombres que usaba la API de TCGplayer
 * (ProductName, Color, Rarity, Card Type, Cost, Power, Counter, Attribute).
 * Igual que la API: varios valores de un filtro = OR; varios filtros = AND.
 * "Language" y filtros desconocidos se ignoran.
 */
export async function searchCatalogByFilters(
  filters: CatalogSearchFilter[],
  page: Page,
): Promise<CatalogSearchResponse> {
  const and: Prisma.TcgCatalogProductWhereInput[] = [];
  const extended: { key: string; values: string[] }[] = [];

  for (const filter of filters) {
    const key = norm(filter.name);
    const values = filter.values.map((v) => v.trim()).filter(Boolean);
    if (!values.length) continue;

    const column = COLUMN_FILTERS[key];
    if (column === "name") {
      and.push({
        OR: values.flatMap((value) => [
          { name: { contains: value, mode: "insensitive" as const } },
          { cleanName: { contains: value, mode: "insensitive" as const } },
        ]),
      });
    } else if (column) {
      and.push({
        OR: values.map((value) => ({
          [column]: { equals: value, mode: "insensitive" as const },
        })),
      });
    } else if (EXTENDED_FILTERS[key]) {
      extended.push({ key: EXTENDED_FILTERS[key], values: values.map(norm) });
    }
  }

  const where: Prisma.TcgCatalogProductWhereInput = { ...ACTIVE, AND: and };
  const orderBy: Prisma.TcgCatalogProductOrderByWithRelationInput[] = [
    { isSealed: "asc" },
    { number: "asc" },
    { name: "asc" },
  ];

  if (!extended.length) {
    const [total, rows] = await Promise.all([
      prisma.tcgCatalogProduct.count({ where }),
      prisma.tcgCatalogProduct.findMany({
        where,
        orderBy,
        skip: page.offset,
        take: page.limit,
      }),
    ]);
    return paginate(rows.map(toSearchResult), total, page);
  }

  // Con filtros de extendedData traemos los candidatos y filtramos en memoria
  // (el catálogo completo son ~8k filas; con nombre son unas pocas decenas).
  const rows = await prisma.tcgCatalogProduct.findMany({ where, orderBy });
  const matches = rows.map(toSearchResult).filter((product) =>
    extended.every(({ key, values }) => {
      const raw = product.extendedData.find((e) => e.name === key)?.value;
      if (raw === undefined || raw === null) return false;
      const productValues = String(raw).split(";").map(norm);
      return values.some((value) => productValues.includes(value));
    }),
  );

  return paginate(
    matches.slice(page.offset, page.offset + page.limit),
    matches.length,
    page,
  );
}

export async function getCatalogProduct(productId: number) {
  const row = await prisma.tcgCatalogProduct.findUnique({
    where: { productId },
  });
  return row ? toSearchResult(row) : null;
}

/**
 * Precio actual de un producto vía tcgcsv (1 petición: los precios de su
 * grupo). Devuelve null si no hay grupo o tcgcsv falla — el precio llega de
 * todos modos con el sync diario.
 */
export async function getCatalogProductPricing(
  product: Pick<CatalogSearchResult, "productId" | "groupId">,
): Promise<PricingEntry | null> {
  if (!product.groupId) return null;
  try {
    return await fetchProductPricing(product.productId, product.groupId);
  } catch (error) {
    console.warn("[tcgCatalogSearch] pricing lookup failed", error);
    return null;
  }
}

export type CatalogSuggestion = CatalogSearchResult & {
  /** Carta que ya usa este producto (null = libre). */
  linkedCardId: number | null;
  /** true si el nombre del producto encaja con el alternateArt de la carta. */
  variantMatch: boolean;
};

/**
 * Paréntesis que describen una VARIANTE ("(Alternate Art)", "(Box Topper)"…).
 * Se ignoran los que solo repiten el número/código: "Nami (061)",
 * "Monkey.D.Luffy (OP13-001)".
 */
const variantTags = (name: string) =>
  Array.from(name.matchAll(/\(([^)]+)\)/g))
    .map((m) => m[1].trim())
    .filter((tag) => !/^(\d+|[A-Z]{1,4}\d{0,2}-?\d+)$/i.test(tag));

function matchesCardVariant(
  productName: string,
  rarity: string | null,
  alternateArt: string | null,
) {
  const tags = variantTags(productName);
  if (!alternateArt) return tags.length === 0;
  if (!tags.length) return false;
  if (alternateArt === "Alternate Art") {
    return tags.some((tag) => /alternate art|parallel/i.test(tag));
  }
  return classifyAlternateArt(productName, null, rarity) === alternateArt;
}

/**
 * Productos del catálogo con el MISMO código que la carta, para linkear con
 * un clic. Primero los libres y los que encajan con su variante.
 */
export async function getSuggestionsForCard(card: {
  id: number;
  code: string;
  alternateArt: string | null;
}): Promise<CatalogSuggestion[]> {
  const rows = await prisma.tcgCatalogProduct.findMany({
    where: {
      ...ACTIVE,
      isSealed: false,
      number: { equals: card.code.trim(), mode: "insensitive" },
    },
  });
  if (!rows.length) return [];

  // El vínculo real vive en Card.tcgplayerProductId (único).
  const linkedCards = await prisma.card.findMany({
    where: { tcgplayerProductId: { in: rows.map((r) => String(r.productId)) } },
    select: { id: true, tcgplayerProductId: true },
  });
  const linkedBy = new Map(
    linkedCards.map((c) => [Number(c.tcgplayerProductId), c.id]),
  );

  const suggestions = rows.map((row) => {
    const product = toSearchResult(row);
    const variantMatch = matchesCardVariant(
      product.name,
      product.rarity,
      card.alternateArt,
    );
    return {
      ...product,
      linkedCardId: linkedBy.get(product.productId) ?? null,
      variantMatch,
    };
  });

  const rank = (s: CatalogSuggestion) =>
    (s.linkedCardId === null || s.linkedCardId === card.id ? 0 : 2) +
    (s.variantMatch ? 0 : 1);
  return suggestions.sort(
    (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name),
  );
}
