import type { Prisma, Card } from "@prisma/client";
import { standardLegalWhere } from "@/lib/cards/legality";
import prisma from "@/lib/prisma";
import type {
  CardsFilters,
  CardsPage,
  FetchAllCardsOptions,
  FetchCardsPageOptions,
} from "./types";
import type { CardWithCollectionData } from "@/types";
import { DEFAULT_REGION } from "@/lib/regions";
import { parseSearchTokens, hasStructuredSearchSignals } from "./searchTokens";
import {
  resolveSearchSetMatch,
  SET_SEARCH_MARKERS,
  shouldForceEmptyForUnresolvedSetSearch,
  tokenizeSetSearchText,
} from "./setSearch";
import { clientSearchOf, isCodeInTwoWords, splitSetQuery } from "./setQuery";
import { getTcgSetGroups, searchSetGroup } from "@/lib/cards/tcgSetGroups";

type AlternateRelation = {
  id: number;
  type?: string;
  color?: string;
  effect?: string;
  condition?: string;
  text?: string;
};

type AlternateWithRelations = {
  id: number;
  src: string | null;
  name: string;
  code: string;
  alias: string | null;
  order: string | null;
  alternateArt: string | null;
  rarity: string | null;
  illustrator: string | null;
  attribute: string | null;
  cost: string | null;
  power: string | null;
  triggerCard: string | null;
  isFirstEdition: boolean;
  tcgUrl: string | null;
  tcgplayerProductId?: string | null;
  tcgplayerLinkStatus?: boolean | null;
  marketPrice?: any;
  midPrice?: any;
  lowPrice?: any;
  highPrice?: any;
  priceCurrency?: string | null;
  priceUpdatedAt?: Date | null;
  isPro: boolean;
  region: string | null;
  setCode: string;
  baseCardId: number | null;
  types?: AlternateRelation[];
  colors?: AlternateRelation[];
  effects?: AlternateRelation[];
  texts?: AlternateRelation[];
  sets?: {
    set: {
      id: number;
      title: string;
      code?: string | null;
    };
  }[];
};

export type BaseCardWithRelations = Card & {
  alternates: AlternateWithRelations[];
  numOfVariations?: number;
  types?: AlternateRelation[];
  colors?: AlternateRelation[];
  effects?: AlternateRelation[];
  conditions?: AlternateRelation[];
  texts?: AlternateRelation[];
  sets?: {
    set: {
      id: number;
      title: string;
      code?: string | null;
    };
  }[];
  rulings?: {
    id: number;
    question: string;
    answer: string;
  }[];
};

const prefixIndexCache: Record<string, number> = {};

function getPrefixIndex(code: string): number {
  if (prefixIndexCache[code]) return prefixIndexCache[code];

  let index = 4;
  if (code.startsWith("OP")) index = 0;
  else if (code.startsWith("EB")) index = 1;
  else if (code.startsWith("ST")) index = 2;
  else if (code.startsWith("P")) index = 3;

  prefixIndexCache[code] = index;
  return index;
}

function getAliasNumber(value: string | null): number {
  if (!value) return 0;
  const match = value.trim().match(/^\d+/);
  return match ? parseInt(match[0], 10) : 0;
}

const splitParam = (value: string | null | undefined) =>
  value
    ?.split(",")
    .map((item) => item.trim())
    .filter(Boolean) ?? [];

const normalizeSetCodesParam = (value: string | null | undefined) =>
  splitParam(value).map((code) =>
    code.toUpperCase() === "PROMO" ? "P-" : code
  );

// `filters.region` sigue siendo un string (para no romper el tipo de
// CardsFilters), pero ahora puede traer varios códigos separados por coma
// (ej. "US,JP") — el selector de región del sitio permite elegir más de
// una a la vez. normalizeRegionParam solo recorta/pone el default al
// construir ese string desde query params; normalizeRegions lo separa en
// lista al momento de armar el where de Prisma.
const normalizeRegionParam = (value?: string | null): string =>
  value && value.trim() ? value.trim() : DEFAULT_REGION;

const normalizeRegions = (value?: string | null): string[] => {
  const parsed = splitParam(value);
  return parsed.length ? parsed : [DEFAULT_REGION];
};

// La región por defecto (US) es la única que también debe mostrar cartas de
// otras regiones cuando están marcadas isRegionalExclusive (p.ej. una alterna
// china exclusiva que Bandai nunca imprimió en US). Cualquier otra región
// solo ve sus propias cartas. Con varias regiones seleccionadas, cada una
// aporta su propia condición exacta (unidas por OR).
const buildRegionScopeCondition = (
  regions: string[]
): Prisma.CardWhereInput => {
  const conditions: Prisma.CardWhereInput[] = regions.map((region) => ({
    region,
  }));
  if (regions.includes(DEFAULT_REGION)) {
    conditions.push(
      { region: null },
      { region: "" },
      { isRegionalExclusive: true }
    );
  }
  return { OR: conditions };
};

const buildStrictRegionScopeCondition = (
  regions: string[]
): Prisma.CardWhereInput => {
  const conditions: Prisma.CardWhereInput[] = regions.map((region) => ({
    region,
  }));
  if (regions.includes(DEFAULT_REGION)) {
    conditions.push({ region: null }, { region: "" });
  }
  return { OR: conditions };
};

const buildBaseRegionCondition = (
  regions: string[]
): Prisma.CardWhereInput => {
  const conditions: Prisma.CardWhereInput[] = regions.map((region) => ({
    region,
  }));
  if (regions.includes(DEFAULT_REGION)) {
    conditions.push(
      { region: null },
      { region: "" },
      { isRegionalExclusive: true }
    );
  }
  return { OR: conditions };
};

/** «Más nuevas primero»: por set y, dentro de cada set, por código. */
const NEWEST_ORDER: Prisma.CardOrderByWithRelationInput[] = [
  { releaseRank: "desc" },
  { collectionOrder: "asc" },
  { code: "asc" },
  { id: "asc" },
];

const VALID_SORT_VALUES = [
  "price_high",
  "price_low",
  "code_asc",
  "code_desc",
  "name_asc",
  "name_desc",
  "newest",
  "collection",
] as const;

export const buildFiltersFromSearchParams = (
  params: URLSearchParams
): CardsFilters => {
  const sortByParam = params.get("sortBy");
  const sortBy = VALID_SORT_VALUES.includes(sortByParam as any)
    ? (sortByParam as CardsFilters["sortBy"])
    : undefined;

  return {
    search: params.get("search") ?? undefined,
    searchSetId: params.get("searchSetId")
      ? Number.parseInt(params.get("searchSetId") as string, 10)
      : undefined,
    sets: splitParam(params.get("sets")),
    setCodes: normalizeSetCodesParam(params.get("codes")),
    exactCodes: splitParam(params.get("exact"))
      ?.map((code) => code.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, 200),
    colors: splitParam(params.get("colors")),
    colorsAll: params.get("colorsAll") === "true" ? true : undefined,
    rarities: splitParam(params.get("rarities")),
    categories: splitParam(params.get("categories")),
    excludeCategories: splitParam(params.get("excludeCategories")),
    costs: splitParam(params.get("costs")),
    power: splitParam(params.get("power")),
    attributes: splitParam(params.get("attributes")),
    types: splitParam(params.get("types")),
    effects: splitParam(params.get("effects")),
    altArts: splitParam(params.get("altArts")),
    region: normalizeRegionParam(params.get("region")),
    counter: params.get("counter") ?? undefined,
    trigger: params.get("trigger") ?? undefined,
    regulationMarks: splitParam(params.get("blocks"))
      ?.map((v) => parseInt(v, 10))
      .filter((n) => !Number.isNaN(n)),
    standardLegal: params.get("standardLegal") === "true" ? true : undefined,
    sortBy,
    baseOnly: params.get("baseOnly") === "true" ? true : undefined,
  };
};

const buildInsensitiveListCondition = (
  values: string[],
  build: (value: string) => Prisma.CardWhereInput
): Prisma.CardWhereInput => {
  if (values.length === 1) {
    return build(values[0]);
  }
  return {
    OR: values.map((value) => build(value)),
  };
};

const buildContainsAllCondition = (
  values: string[],
  build: (value: string) => Prisma.CardWhereInput
): Prisma.CardWhereInput => {
  if (values.length === 1) {
    return build(values[0]);
  }
  return {
    AND: values.map((value) => build(value)),
  };
};

type SearchScope = "broad" | "name-first" | "in-set";

const hasSpecificStructuredSearch = (filters: CardsFilters) => {
  if (!filters.search) return false;
  const parsed = parseSearchTokens(filters.search);
  return parsed.textTokens.length > 0 && hasStructuredSearchSignals(parsed);
};

const shouldSkipSearchTokenConditions = (filters: CardsFilters) =>
  Boolean(filters.searchSetIds?.length && filters.searchSetOnly);

const shouldIgnoreRegionForSearch = (filters: CardsFilters) =>
  Boolean(filters.skipRegionScope);

const shouldUseStrictRegionScope = (filters: CardsFilters) =>
  Boolean(filters.searchSetIds?.length);

const buildTokenSearchCondition = (
  search: string,
  scope: SearchScope = "broad"
): Prisma.CardWhereInput => {
  if (scope === "in-set") {
    // Dentro de un set ya elegido: todo lo de la carta, menos el nombre del set (todas lo cumplirían).
    return {
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { code: { contains: search, mode: "insensitive" } },
        { types: { some: { type: { contains: search, mode: "insensitive" } } } },
        { effects: { some: { effect: { contains: search, mode: "insensitive" } } } },
      ],
    };
  }

  const baseConditions: Prisma.CardWhereInput[] =
    scope === "name-first"
      ? [
          // Búsqueda compuesta (nombre + poder/color/…): el texto matchea SOLO
          // nombre y código, NO el título del set (si no, cartas en un set con
          // el término — ej. "EX Luffy & Ace" — colaban por "ace").
          { name: { contains: search, mode: "insensitive" } },
          { code: { contains: search, mode: "insensitive" } },
        ]
      : [
          { name: { contains: search, mode: "insensitive" } },
          { code: { contains: search, mode: "insensitive" } },
          { rarity: { contains: search, mode: "insensitive" } },
          {
            sets: {
              some: {
                set: {
                  OR: [
                    { title: { contains: search, mode: "insensitive" } },
                    { code: { contains: search, mode: "insensitive" } },
                  ],
                },
              },
            },
          },
        ];

  if (scope === "broad") {
    baseConditions.push({
      effects: {
        some: { effect: { contains: search, mode: "insensitive" } },
      },
    });
  }

  return { OR: baseConditions };
};

const buildExactPhraseSearchCondition = (
  phrase: string
): Prisma.CardWhereInput => ({
  OR: [
    { name: { contains: phrase, mode: "insensitive" } },
    {
      effects: {
        some: { effect: { contains: phrase, mode: "insensitive" } },
      },
    },
    {
      texts: {
        some: { text: { contains: phrase, mode: "insensitive" } },
      },
    },
  ],
});

const hasAltArtSearch = (filters: CardsFilters) => {
  if (filters.altArts?.length) return true;
  if (!filters.search) return false;
  const parsed = parseSearchTokens(filters.search);
  return parsed.altArts.length > 0 || parsed.illustratorTokens.length > 0;
};

type EnrichedSearch = { enrichedFilters: CardsFilters; forceEmpty: boolean };

/** El set ya elegido + lo demás que se escribió, buscado dentro de él. */
const withinSet = (filters: CardsFilters, ids: number[], rest: string): CardsFilters => ({
  ...filters,
  search: rest || undefined,
  searchSetIds: ids,
  searchSetOnly: !rest,
  searchSetAnyRegion: true,
  searchInSet: Boolean(rest),
  searchResolved: true,
});

/** «op18 god», «eb05 booster»: lo que sobra es parte del nombre del set, no algo que buscar. */
const isSetNameRest = (rest: string, groupName: string) => {
  const nameWords = tokenizeSetSearchText(groupName);
  return tokenizeSetSearchText(rest).every(
    (word) => SET_SEARCH_MARKERS.has(word) || nameWords.some((nameWord) => nameWord.startsWith(word))
  );
};

/** «eb05 sp», «op05 luffy rojo»: un código de set y algo más (también «eb05» con el filtro SP prendido). */
const resolveSetPlusSearch = async (filters: CardsFilters): Promise<CardsFilters | null> => {
  const search = filters.search?.trim();
  if (!search || (!/\s/.test(search) && !filters.altArts?.length)) return null;

  const { groups } = await getTcgSetGroups();
  const split = splitSetQuery(search, groups);
  if (!split) return null;

  const { group, rest } = split;
  const byCode: CardsFilters = { ...filters, searchResolved: true };
  if (isCodeInTwoWords(rest)) return byCode;

  const inSet = withinSet(filters, group.setIds, rest);
  if (!rest && !filters.altArts?.length) return inSet;
  if ((await prisma.card.count({ where: buildDirectWhere(inSet) })) > 0) return inSet;

  if (rest && isSetNameRest(rest, group.name)) return withinSet(filters, group.setIds, "");
  // «op01 sp»: en OP01 no salió ninguna SP; se enseñan las SP con código OP01 (salieron en otros sets).
  return byCode;
};

const enrichFiltersWithResolvedSearchSet = async (filters: CardsFilters): Promise<EnrichedSearch> => {
  if (filters.searchResolved) return { enrichedFilters: filters, forceEmpty: false };

  if (typeof filters.searchSetId === "number" && Number.isInteger(filters.searchSetId)) {
    // El set elegido en el buscador = todo su set de TCGplayer (p. ej. «OP10 Pre-release» junta sus sets de evento).
    const { ids, group } = await searchSetGroup(filters.searchSetId);
    const rest = group && filters.search ? splitSetQuery(filters.search, [group])?.rest ?? "" : "";
    return { enrichedFilters: withinSet(filters, ids, rest), forceEmpty: false };
  }

  const setPlusSearch = await resolveSetPlusSearch(filters).catch((error) => {
    console.error("cards: no se pudo separar el set de la búsqueda", error);
    return null;
  });
  if (setPlusSearch) return { enrichedFilters: setPlusSearch, forceEmpty: false };

  const resolvedSearchSet = await resolveSearchSetMatch(filters.search);
  const forceEmpty =
    !resolvedSearchSet &&
    shouldForceEmptyForUnresolvedSetSearch(filters.search);

  return {
    enrichedFilters: resolvedSearchSet?.ids?.length
      ? {
          ...filters,
          searchSetIds: resolvedSearchSet.ids,
          searchSetOnly: resolvedSearchSet.exclusive,
          searchSetAnyRegion: resolvedSearchSet.exclusive,
          searchResolved: true,
        }
      : { ...filters, searchResolved: true },
    forceEmpty,
  };
};

const buildWhere = (
  filters: CardsFilters,
  includeAlternates: boolean = false
): Prisma.CardWhereInput => {
  const ignoreRegion = shouldIgnoreRegionForSearch(filters);
  const selectedRegion = normalizeRegions(filters.region);
  const strictRegionScope = shouldUseStrictRegionScope(filters);
  const alternateRegionCondition = ignoreRegion
    ? {}
    : strictRegionScope
      ? buildStrictRegionScopeCondition(selectedRegion)
      : buildRegionScopeCondition(selectedRegion);
  const where: Prisma.CardWhereInput = {
    // Solo filtrar por baseCardId: null si NO incluimos alternativas
    // o si el caller solicita solo cartas base.
    ...(includeAlternates ? {} : { baseCardId: null }),
    ...(filters.baseOnly ? { baseCardId: null } : {}),
    AND: [],
  };

  const andConditions = where.AND as Prisma.CardWhereInput[];

  if (!ignoreRegion) {
    andConditions.push(buildBaseRegionCondition(selectedRegion));
  }

  const withAlternates = (
    baseCondition: Prisma.CardWhereInput,
    alternateCondition?: Prisma.CardWhereInput
  ): Prisma.CardWhereInput => ({
    OR: [
      baseCondition,
      {
        alternateCards: {
          some: {
            AND: [alternateRegionCondition, alternateCondition ?? baseCondition],
          },
        },
      },
    ],
  });

  if (filters.search) {
    const search = filters.search.trim();
    if (search.length) {
      const parsed = parseSearchTokens(search);
      if (!shouldSkipSearchTokenConditions(filters)) {
        const tokenSearchScope: SearchScope = filters.searchInSet
          ? "in-set"
          : hasStructuredSearchSignals(parsed)
            ? "name-first"
            : "broad";

        parsed.textTokens.forEach((token) => {
          andConditions.push({
            OR: [
              buildTokenSearchCondition(token, tokenSearchScope),
              {
                alternateCards: {
                  some: buildTokenSearchCondition(token, tokenSearchScope),
                },
              },
            ],
          });
        });

        parsed.exactPhrases.forEach((phrase) => {
          andConditions.push({
            OR: [
              buildExactPhraseSearchCondition(phrase),
              {
                alternateCards: {
                  some: buildExactPhraseSearchCondition(phrase),
                },
              },
            ],
          });
        });

        if (parsed.categories.length > 0) {
          andConditions.push(
            withAlternates(
              buildInsensitiveListCondition(parsed.categories, (value) => ({
                category: { equals: value, mode: "insensitive" },
              }))
            )
          );
        }

        if (parsed.rarities.length > 0) {
          andConditions.push(
            withAlternates(
              buildInsensitiveListCondition(parsed.rarities, (value) => ({
                rarity: { equals: value, mode: "insensitive" },
              }))
            )
          );
        }

        if (parsed.colors.length > 0) {
          andConditions.push(
            withAlternates(
              buildInsensitiveListCondition(parsed.colors, (value) => ({
                colors: {
                  some: { color: { equals: value, mode: "insensitive" } },
                },
              }))
            )
          );
        }

        if (parsed.costs.length > 0) {
          const costVariants = parsed.costs.flatMap((value) => [
            `${value} Cost`,
            value,
          ]);
          andConditions.push(
            withAlternates({
              OR: costVariants.map((value) => ({ cost: value })),
            })
          );
        }

        if (parsed.powers.length > 0) {
          const powerVariants = parsed.powers.flatMap((value) => [
            `${value} Power`,
            value,
          ]);
          andConditions.push(
            withAlternates({
              OR: powerVariants.map((value) => ({ power: value })),
            })
          );
        }

        if (parsed.altArts.length > 0) {
          andConditions.push(
            withAlternates(
              buildInsensitiveListCondition(parsed.altArts, (value) => ({
                alternateArt: { equals: value, mode: "insensitive" },
              }))
            )
          );
        }

        if (parsed.triggers.length > 0) {
          const normalizedTriggers = Array.from(new Set(parsed.triggers));
          normalizedTriggers.forEach((trigger) => {
            if (trigger === "No trigger") {
              andConditions.push(
                withAlternates({
                  triggerCard: null,
                })
              );
            } else {
              // Same fix as the dropdown filter below: "Trigger" here is
              // always the SEARCH_TRIGGER_MAP label, not real card text.
              andConditions.push(
                withAlternates({
                  triggerCard: { not: null, notIn: [""] },
                })
              );
            }
          });
        }

        if (parsed.codeTokens.length > 0) {
          andConditions.push(
            withAlternates(
              buildInsensitiveListCondition(parsed.codeTokens, (value) => ({
                code: parsed.exactCodeTokens.includes(value)
                  ? { equals: value, mode: "insensitive" }
                  : { contains: value, mode: "insensitive" },
              }))
            )
          );
        }

        if (parsed.codeSuffixTokens.length > 0) {
          andConditions.push(
            withAlternates(
              buildInsensitiveListCondition(parsed.codeSuffixTokens, (value) => ({
                code: { endsWith: value, mode: "insensitive" },
              }))
            )
          );
        }

        if (parsed.illustratorTokens.length > 0) {
          andConditions.push(
            withAlternates(
              buildContainsAllCondition(parsed.illustratorTokens, (value) => ({
                illustrator: { contains: value, mode: "insensitive" },
              }))
            )
          );
        }
      }
    }
  }

  if (filters.searchSetIds?.length) {
    andConditions.push({
      OR: [
        { sets: { some: { setId: { in: filters.searchSetIds } } } },
        {
          alternateCards: {
            some: {
              AND: [
                alternateRegionCondition,
                { sets: { some: { setId: { in: filters.searchSetIds } } } },
              ],
            },
          },
        },
      ],
    });
  }

  if (filters.sets?.length) {
    andConditions.push({
      OR: [
        { sets: { some: { set: { code: { in: filters.sets } } } } },
        {
          alternateCards: {
            some: {
              AND: [
                alternateRegionCondition,
                {
                  OR: [
                    { sets: { some: { set: { code: { in: filters.sets } } } } },
                  ],
                },
              ],
            },
          },
        },
      ],
    });
  }

  if (filters.exactCodes?.length) {
    // Las alternas comparten el código de su base: basta con la base (las alternas llegan con `include`).
    andConditions.push({ code: { in: filters.exactCodes } });
  }

  if (filters.setCodes?.length) {
    andConditions.push({
      OR: filters.setCodes.map((code) => ({
        OR: [
          { code: { contains: code, mode: "insensitive" } },
          {
            alternateCards: {
              some: {
                AND: [
                  alternateRegionCondition,
                  { code: { contains: code, mode: "insensitive" } },
                ],
              },
            },
          },
        ],
      })),
    });
  }

  if (filters.colors?.length) {
    const hasColor = (value: string): Prisma.CardWhereInput => ({
      colors: {
        some: { color: { equals: value, mode: "insensitive" } },
      },
    });
    andConditions.push(
      withAlternates(
        // «Rojo y Azul»: la carta trae TODOS los colores elegidos; si no, basta uno.
        filters.colorsAll && filters.colors.length > 1
          ? { AND: filters.colors.map(hasColor) }
          : buildInsensitiveListCondition(filters.colors, hasColor)
      )
    );
  }

  if (filters.rarities?.length) {
    andConditions.push(
      withAlternates(
        buildInsensitiveListCondition(filters.rarities, (value) => ({
          rarity: { equals: value, mode: "insensitive" },
        }))
      )
    );
  }

  if (filters.categories?.length) {
    andConditions.push(
      withAlternates(
        buildInsensitiveListCondition(filters.categories, (value) => ({
          category: { equals: value, mode: "insensitive" },
        }))
      )
    );
  }

  if (filters.costs?.length) {
    andConditions.push(
      withAlternates({
        cost: { in: filters.costs },
      })
    );
  }

  if (filters.power?.length) {
    andConditions.push(
      withAlternates({
        power: { in: filters.power },
      })
    );
  }

  if (filters.attributes?.length) {
    andConditions.push(
      withAlternates({
        attribute: { in: filters.attributes },
      })
    );
  }

  if (filters.types?.length) {
    andConditions.push(
      withAlternates({
        types: { some: { type: { in: filters.types } } },
      })
    );
  }

  if (filters.effects?.length) {
    andConditions.push(
      withAlternates({
        effects: { some: { effect: { in: filters.effects } } },
      })
    );
  }

  if (filters.regulationMarks?.length) {
    andConditions.push(
      withAlternates({
        regulationMark: { in: filters.regulationMarks },
      })
    );
  }

  if (filters.standardLegal) {
    // Lo que se juega HOY (bloque vs fecha + baneadas + listas de Bandai): lib/cards/legality.ts. Todas las
    // impresiones de una carta comparten código y bloque, así que basta con la base.
    andConditions.push(standardLegalWhere());
  }

  if (filters.altArts?.length) {
    andConditions.push(
      withAlternates(
        buildInsensitiveListCondition(filters.altArts, (value) => ({
          alternateArt: { equals: value, mode: "insensitive" },
        }))
      )
    );
  }

  if (filters.counter) {
    if (filters.counter === "No counter") {
      andConditions.push(
        withAlternates({
          counter: null,
        })
      );
    } else {
      andConditions.push(
        withAlternates({
          counter: { contains: filters.counter },
        })
      );
    }
  }

  if (filters.trigger) {
    if (filters.trigger === "No trigger") {
      andConditions.push(
        withAlternates({
          triggerCard: null,
        })
      );
    } else {
      // "Trigger" is a UI label, not real card text — triggerCard stores the
      // actual trigger effect (free text), so "has a trigger" means non-null
      // (and non-empty), never an exact/contains match against the label.
      andConditions.push(
        withAlternates({
          triggerCard: { not: null, notIn: [""] },
        })
      );
    }
  }

  // Exclude categories (e.g., DON cards)
  if (filters.excludeCategories?.length) {
    andConditions.push({
      NOT: {
        category: { in: filters.excludeCategories },
      },
    });
  }

  // Base cards only (exclude alternates)
  if (filters.baseOnly) {
    andConditions.push({
      baseCardId: null, // Base cards have null baseCardId
    });
  }

  if (Array.isArray(where.AND) && where.AND.length === 0) {
    delete where.AND;
  }

  return where;
};

const buildAlternateSelect = (includeRelations: boolean) => ({
  id: true,
  src: true,
  name: true,
  code: true,
  alias: true,
  order: true,
  alternateArt: true,
  disclaimer: true,
  rarity: true,
  regulationMark: true,
  illustrator: true,
  attribute: true,
  cost: true,
  power: true,
  triggerCard: true,
  isFirstEdition: true,
  tcgUrl: true,
  tcgplayerProductId: true,
  tcgplayerLinkStatus: true,
  marketPrice: true,
  midPrice: true,
  lowPrice: true,
  highPrice: true,
  priceCurrency: true,
  priceUpdatedAt: true,
  isPro: true,
  region: true,
  setCode: true,
  baseCardId: true,
  ...(includeRelations && {
    types: { select: { id: true, type: true } },
    colors: { select: { id: true, color: true } },
    effects: { select: { id: true, effect: true } },
    texts: { select: { id: true, text: true } },
    localizations: {
      where: { language: "es" },
      select: {
        id: true,
        language: true,
        contentType: true,
        sourceKey: true,
        sourceRecordId: true,
        sourceOrder: true,
        translatedText: true,
        status: true,
        translationSource: true,
      },
    },
    sets: {
      select: {
        set: {
          select: {
            id: true,
            title: true,
            code: true,
            region: true,
          },
        },
      },
    },
  }),
});

const buildInclude = (
  includeRelations: boolean,
  includeAlternates: boolean,
  region?: string,
  ignoreRegion: boolean = false
): Prisma.CardInclude | undefined => {
  const include: Prisma.CardInclude = {};
  const selectedRegion = normalizeRegions(region);
  const alternateRegionCondition = ignoreRegion
    ? {}
    : buildRegionScopeCondition(selectedRegion);

  if (includeRelations) {
    include.types = { select: { id: true, type: true } };
    include.colors = { select: { id: true, color: true } };
    include.effects = { select: { id: true, effect: true } };
    include.conditions = { select: { id: true, condition: true } };
    include.texts = { select: { id: true, text: true } };
    include.localizations = {
      where: { language: "es" },
      select: {
        id: true,
        language: true,
        contentType: true,
        sourceKey: true,
        sourceRecordId: true,
        sourceOrder: true,
        translatedText: true,
        status: true,
        translationSource: true,
      },
    };
    include.sets = {
      select: {
        set: {
          select: {
            id: true,
            title: true,
            code: true,
            region: true,
          },
        },
      },
    };
    include.rulings = {
      select: {
        id: true,
        question: true,
        answer: true,
      },
    };
  }

  if (includeAlternates) {
    include.alternateCards = {
      where: alternateRegionCondition,
      orderBy: { order: "asc" },
      select: buildAlternateSelect(includeRelations),
    };
  }

  return Object.keys(include).length ? include : undefined;
};

const normalizeAlternates = (
  alternates: AlternateWithRelations[] | undefined
) => {
  if (!alternates?.length) return [];

  const mapped = alternates.map((alternate) => ({
    ...alternate,
    order: alternate.order ?? "0",
  }));

  return mapped.sort((a, b) => {
    const numA = getAliasNumber(a.order);
    const numB = getAliasNumber(b.order);
    if (numA !== numB) return numA - numB;
    return a.order.localeCompare(b.order);
  });
};

export const mapCard = (
  card: Card & { alternateCards?: AlternateWithRelations[] },
  includeAlternates: boolean,
  includeCounts: boolean
): BaseCardWithRelations => {
  const { alternateCards, ...rest } = card;

  const alternates = includeAlternates
    ? normalizeAlternates(alternateCards)
    : [];

  const mapped: BaseCardWithRelations = {
    ...rest,
    alternates,
  };

  if (includeCounts) {
    mapped.numOfVariations = alternates.length;
  }

  return mapped;
};

// Función especial para ordenamiento por precio (incluye base + alternativas)
// Muestra TODAS las cartas (base y alternativas) como items individuales, ordenadas por precio
// Usa offset-based pagination porque cursor-based no funciona correctamente con orderBy precio
const fetchCardsPageByPrice = async (
  options: FetchCardsPageOptions
): Promise<CardsPage> => {
  const {
    filters,
    limit,
    cursor = null, // En este caso, cursor actúa como offset (número de items a saltar)
    includeRelations = false,
    includeAlternates = true,
  } = options;
  const { enrichedFilters, forceEmpty } =
    await enrichFiltersWithResolvedSearchSet(filters);

  if (forceEmpty) {
    return {
      items: [],
      nextCursor: null,
      hasMore: false,
      totalCount: 0,
    };
  }

  // Para ordenamiento por precio, usamos buildDirectWhere que NO usa withAlternates
  // Esto asegura que solo traemos cartas que coinciden directamente con los filtros
  // (ej: solo Leaders, no cartas cuyas alternativas sean Leaders)
  const priceWhere = buildDirectWhere(enrichedFilters);
  const take = Math.min(Math.max(limit, 1), 200);
  const isHighToLow = enrichedFilters.sortBy === "price_high";

  // Ordenar por precio directamente en la consulta
  // Para ambos casos (high to low y low to high), los nulls van al final
  const orderBy: Prisma.CardOrderByWithRelationInput[] = [];
  if (isHighToLow) {
    // High to low: precio más alto primero, nulls al final
    orderBy.push({ marketPrice: { sort: "desc", nulls: "last" } });
  } else {
    // Low to high: precio más bajo primero, nulls al final
    // Usamos nulls: "last" para que las cartas sin precio no aparezcan primero
    orderBy.push({ marketPrice: { sort: "asc", nulls: "last" } });
  }
  orderBy.push({ id: "asc" }); // Desempate por ID

  // Calcular offset: cursor representa cuántos items ya se han cargado
  const offset = cursor ? cursor : 0;

  const args: Prisma.CardFindManyArgs = {
    where: priceWhere,
    orderBy,
    take: take + 1, // +1 para saber si hay más páginas
    skip: offset,
    include: {
      ...(includeRelations && {
        types: { select: { id: true, type: true } },
        colors: { select: { id: true, color: true } },
        effects: { select: { id: true, effect: true } },
        conditions: { select: { id: true, condition: true } },
        texts: { select: { id: true, text: true } },
        localizations: {
          where: { language: "es" },
          select: {
            id: true,
            language: true,
            contentType: true,
            sourceKey: true,
            sourceRecordId: true,
            sourceOrder: true,
            translatedText: true,
            status: true,
            translationSource: true,
          },
        },
        sets: {
          select: {
            set: {
              select: {
                id: true,
                title: true,
                code: true,
              },
            },
          },
        },
        rulings: {
          select: {
            id: true,
            question: true,
            answer: true,
          },
        },
      }),
      // Incluir la referencia a la carta base para alternativas
      baseCard: includeAlternates
        ? {
            select: {
              id: true,
              name: true,
              code: true,
              src: true,
              category: true,
              rarity: true,
              marketPrice: true,
              lowPrice: true,
              highPrice: true,
              priceCurrency: true,
              tcgUrl: true,
              tcgplayerProductId: true,
              tcgplayerLinkStatus: true,
            },
          }
        : false,
    },
  };

  // Debug log para verificar query
  console.log("[fetchCardsPageByPrice] filters:", {
    sortBy: filters.sortBy,
    categories: filters.categories,
    baseOnly: filters.baseOnly,
  });
  console.log("[fetchCardsPageByPrice] orderBy:", JSON.stringify(orderBy));

  const [allCards, totalCount] = await Promise.all([
    prisma.card.findMany(args),
    prisma.card.count({ where: priceWhere }),
  ]);

  // Debug: ver los primeros 5 resultados con sus precios
  console.log(
    "[fetchCardsPageByPrice] first 5 results:",
    allCards.slice(0, 5).map((c: any) => ({
      name: c.name,
      code: c.code,
      marketPrice: c.marketPrice,
      category: c.category,
    }))
  );

  const hasMore = allCards.length > take;
  const trimmed = hasMore ? allCards.slice(0, take) : allCards;

  // Mapear las cartas - cada carta es independiente (base o alternativa)
  const mapped = trimmed.map((card) => ({
    ...card,
    alternates: [], // Sin alternativas anidadas en modo precio
    numOfVariations: 0,
  })) as unknown as CardWithCollectionData[];

  // El siguiente "cursor" es el nuevo offset (items actuales + nuevos)
  const nextCursor = hasMore ? offset + take : null;

  return {
    items: mapped,
    nextCursor,
    hasMore,
    totalCount,
  };
};

const fetchCardsPageWithAlternates = async (
  options: FetchCardsPageOptions
): Promise<CardsPage> => {
  const { filters, limit, cursor = null, includeRelations = false } = options;
  const { enrichedFilters, forceEmpty } =
    await enrichFiltersWithResolvedSearchSet(filters);

  if (forceEmpty) {
    return {
      items: [],
      nextCursor: null,
      hasMore: false,
      totalCount: 0,
    };
  }

  const where = buildDirectWhere(enrichedFilters);
  const take = Math.min(Math.max(limit, 1), 200);

  const orderBy: Prisma.CardOrderByWithRelationInput[] = [];
  switch (enrichedFilters.sortBy) {
    case "code_asc":
      orderBy.push({ code: "asc" }, { id: "asc" });
      break;
    case "code_desc":
      orderBy.push({ code: "desc" }, { id: "asc" });
      break;
    case "name_asc":
      orderBy.push({ name: "asc" }, { id: "asc" });
      break;
    case "name_desc":
      orderBy.push({ name: "desc" }, { id: "asc" });
      break;
    case "newest":
      orderBy.push(...NEWEST_ORDER);
      break;
    default:
      orderBy.push({ collectionOrder: "asc" }, { code: "asc" }, { id: "asc" });
      break;
  }

  const args: Prisma.CardFindManyArgs = {
    where,
    orderBy,
    include: {
      ...(includeRelations && {
        types: { select: { id: true, type: true } },
        colors: { select: { id: true, color: true } },
        effects: { select: { id: true, effect: true } },
        conditions: { select: { id: true, condition: true } },
        texts: { select: { id: true, text: true } },
        localizations: {
          where: { language: "es" },
          select: {
            id: true,
            language: true,
            contentType: true,
            sourceKey: true,
            sourceRecordId: true,
            sourceOrder: true,
            translatedText: true,
            status: true,
            translationSource: true,
          },
        },
        sets: {
          select: {
            set: {
              select: {
                id: true,
                title: true,
                code: true,
              },
            },
          },
        },
        rulings: {
          select: {
            id: true,
            question: true,
            answer: true,
          },
        },
      }),
      baseCard: {
        select: {
          id: true,
          name: true,
          code: true,
          src: true,
          category: true,
          rarity: true,
          marketPrice: true,
          lowPrice: true,
          highPrice: true,
          priceCurrency: true,
          tcgUrl: true,
          tcgplayerProductId: true,
          tcgplayerLinkStatus: true,
        },
      },
    },
  };

  if (take) {
    args.take = take + 1;
  }

  if (cursor) {
    args.cursor = { id: cursor };
    args.skip = 1;
  }

  const [cards, totalCount] = await Promise.all([
    prisma.card.findMany(args),
    prisma.card.count({ where }),
  ]);

  const hasMore = cards.length > take;
  const trimmed = hasMore ? cards.slice(0, take) : cards;
  const mapped = trimmed.map((card) => ({
    ...card,
    alternates: [],
    numOfVariations: 0,
  })) as unknown as CardWithCollectionData[];

  const nextCursor =
    hasMore && trimmed.length ? trimmed[trimmed.length - 1].id : null;

  return {
    items: mapped,
    nextCursor,
    hasMore,
    totalCount,
  };
};

// Las alternas exclusivas se enganchan (baseCardId) a la base de su propia
// región (p.ej. la base china de un código), no a la base US — por eso el
// include.alternateCards de buildInclude (una relación estricta padre→hijo)
// nunca las alcanza aunque isRegionalExclusive sea true: su padre natural
// jamás aparece en la vista US. Este paso las busca por código en un query
// aparte y las agrega al array de alternas de la carta base que corresponda,
// sin depender de a qué base estén enganchadas.
async function mergeCrossRegionExclusiveAlternates(
  items: CardWithCollectionData[],
  filters: CardsFilters,
  includeAlternates: boolean,
  includeRelations: boolean
): Promise<void> {
  if (!includeAlternates) return;
  const onlyRegions = normalizeRegions(filters.region);
  if (onlyRegions.length !== 1 || onlyRegions[0] !== DEFAULT_REGION) return;
  if (filters.searchSetId || filters.searchSetIds?.length) return;
  // «eb05 sp»: el servidor ya trae justo lo pedido, sin agregar otras versiones.
  if (filters.search && !clientSearchOf(filters.search, Boolean(filters.altArts?.length))) return;
  if (!items.length) return;

  const codes = Array.from(
    new Set(items.map((item) => item.code).filter((code): code is string => Boolean(code)))
  );
  if (!codes.length) return;

  const excludedIds = new Set<number>();
  for (const item of items) {
    // item.id se declara string en CardWithCollectionData pero en runtime,
    // antes del cast final, sigue siendo el number crudo de Prisma.
    excludedIds.add(Number(item.id));
    for (const alt of (item as unknown as BaseCardWithRelations).alternates ?? []) {
      excludedIds.add(alt.id);
    }
  }

  const extras = (await prisma.card.findMany({
    where: {
      code: { in: codes },
      isRegionalExclusive: true,
      id: { notIn: Array.from(excludedIds) },
    },
    orderBy: { order: "asc" },
    select: buildAlternateSelect(includeRelations),
  })) as unknown as AlternateWithRelations[];

  if (!extras.length) return;

  const extrasByCode = new Map<string, AlternateWithRelations[]>();
  for (const extra of extras) {
    const list = extrasByCode.get(extra.code) ?? [];
    list.push(extra);
    extrasByCode.set(extra.code, list);
  }

  for (const item of items as unknown as BaseCardWithRelations[]) {
    const codeExtras = extrasByCode.get(item.code);
    if (!codeExtras?.length) continue;
    item.alternates = normalizeAlternates([...(item.alternates ?? []), ...codeExtras]);
    if (item.numOfVariations !== undefined) {
      item.numOfVariations = item.alternates.length;
    }
  }
}

export const fetchCardsPageFromDb = async (
  options: FetchCardsPageOptions
): Promise<CardsPage> => {
  const page = await fetchCardsPageFromDbCore(options);
  await mergeCrossRegionExclusiveAlternates(
    page.items,
    options.filters,
    options.includeAlternates ?? true,
    options.includeRelations ?? false
  );
  return page;
};

const fetchCardsPageFromDbCore = async (
  options: FetchCardsPageOptions
): Promise<CardsPage> => {
  const {
    filters,
    limit,
    cursor = null,
    includeRelations = false,
    includeAlternates = true,
    includeCounts = false,
  } = options;
  const { enrichedFilters, forceEmpty } =
    await enrichFiltersWithResolvedSearchSet(filters);

  if (forceEmpty) {
    return {
      items: [],
      nextCursor: null,
      hasMore: false,
      totalCount: 0,
    };
  }

  const isPriceSorting =
    enrichedFilters.sortBy === "price_high" || enrichedFilters.sortBy === "price_low";
  const hasResolvedSearchSet = Boolean(enrichedFilters.searchSetIds?.length);
  const shouldUngroupSearchResults = hasSpecificStructuredSearch(enrichedFilters);

  // Para ordenamiento por precio, necesitamos traer base + alternativas juntas
  if (isPriceSorting) {
    return fetchCardsPageByPrice({ ...options, filters: enrichedFilters });
  }

  if (
    hasResolvedSearchSet ||
    hasAltArtSearch(enrichedFilters) ||
    shouldUngroupSearchResults
  ) {
    return fetchCardsPageWithAlternates({ ...options, filters: enrichedFilters });
  }

  // Ordenamiento normal (solo cartas base)
  const where = buildWhere(enrichedFilters);
  const include = buildInclude(
    includeRelations,
    includeAlternates,
    enrichedFilters.region,
    shouldIgnoreRegionForSearch(enrichedFilters)
  );

  const take = Math.min(Math.max(limit, 1), 200);

  // Build orderBy based on sortBy filter
  const orderBy: Prisma.CardOrderByWithRelationInput[] = [];

  switch (enrichedFilters.sortBy) {
    case "code_asc":
      orderBy.push({ code: "asc" }, { id: "asc" });
      break;
    case "code_desc":
      orderBy.push({ code: "desc" }, { id: "desc" });
      break;
    case "name_asc":
      orderBy.push({ name: "asc" }, { id: "asc" });
      break;
    case "name_desc":
      orderBy.push({ name: "desc" }, { id: "desc" });
      break;
    case "newest":
      orderBy.push(...NEWEST_ORDER);
      break;
    case "collection":
    default:
      // Default: collection order
      orderBy.push({ collectionOrder: "asc" }, { code: "asc" }, { id: "asc" });
      break;
  }

  const args: Prisma.CardFindManyArgs = {
    where,
    orderBy,
    include,
  };

  if (take) {
    args.take = take + 1;
  }

  if (cursor) {
    args.cursor = { id: cursor };
    args.skip = 1;
  }

  const [cards, totalCount] = await Promise.all([
    prisma.card.findMany(args),
    prisma.card.count({ where }),
  ]);

  const hasMore = cards.length > take;
  const trimmed = hasMore ? cards.slice(0, take) : cards;
  const mapped = trimmed.map((card) =>
    mapCard(card, includeAlternates, includeCounts)
  );

  const nextCursor =
    hasMore && trimmed.length ? trimmed[trimmed.length - 1].id : null;

  return {
    items: mapped as unknown as CardWithCollectionData[],
    nextCursor,
    hasMore,
    totalCount,
  };
};

export const fetchAllCardsFromDb = async (
  options: FetchAllCardsOptions
): Promise<CardWithCollectionData[]> => {
  const {
    filters,
    includeRelations = false,
    includeAlternates = true,
    includeCounts = false,
    limit = null,
  } = options;
  const { enrichedFilters, forceEmpty } =
    await enrichFiltersWithResolvedSearchSet(filters);

  if (forceEmpty) {
    return [];
  }

  const hasResolvedSearchSet = Boolean(enrichedFilters.searchSetIds?.length);
  const shouldUngroupSearchResults = hasSpecificStructuredSearch(enrichedFilters);

  if (
    hasResolvedSearchSet ||
    hasAltArtSearch(enrichedFilters) ||
    shouldUngroupSearchResults
  ) {
    const where = buildDirectWhere(enrichedFilters);
    const args: Prisma.CardFindManyArgs = {
      where,
      orderBy: [{ collectionOrder: "asc" }, { code: "asc" }, { id: "asc" }],
      include: {
        ...(includeRelations && {
          types: { select: { id: true, type: true } },
          colors: { select: { id: true, color: true } },
          effects: { select: { id: true, effect: true } },
          conditions: { select: { id: true, condition: true } },
          texts: { select: { id: true, text: true } },
          localizations: {
            where: { language: "es" },
            select: {
              id: true,
              language: true,
              contentType: true,
              sourceKey: true,
              sourceRecordId: true,
              sourceOrder: true,
              translatedText: true,
              status: true,
              translationSource: true,
            },
          },
          sets: {
            select: {
              set: {
                select: {
                  id: true,
                  title: true,
                  code: true,
                },
              },
            },
          },
          rulings: {
            select: {
              id: true,
              question: true,
              answer: true,
            },
          },
        }),
        baseCard: {
          select: {
            id: true,
            name: true,
            code: true,
            src: true,
            category: true,
            rarity: true,
            marketPrice: true,
            lowPrice: true,
            highPrice: true,
            priceCurrency: true,
            tcgUrl: true,
            tcgplayerProductId: true,
            tcgplayerLinkStatus: true,
          },
        },
      },
    };

    if (limit && Number.isFinite(limit)) {
      args.take = Math.min(Math.max(limit, 1), 5000);
    }

    const cards = await prisma.card.findMany(args);

    return cards.map((card) => ({
      ...card,
      alternates: [],
      numOfVariations: 0,
    })) as unknown as CardWithCollectionData[];
  }

  const where = buildWhere(enrichedFilters);
  const include = buildInclude(
    includeRelations,
    includeAlternates,
    enrichedFilters.region,
    shouldIgnoreRegionForSearch(enrichedFilters)
  );

  const args: Prisma.CardFindManyArgs = {
    where,
    orderBy: [{ collectionOrder: "asc" }, { code: "asc" }, { id: "asc" }],
    include,
  };

  if (limit && Number.isFinite(limit)) {
    args.take = Math.min(Math.max(limit, 1), 5000);
  }

  const cards = await prisma.card.findMany(args);

  const mapped = cards.map((card) =>
    mapCard(card, includeAlternates, includeCounts)
  );

  return mapped as unknown as CardWithCollectionData[];
};

// Build WHERE conditions for direct matching (without the "withAlternates" OR logic)
// Used for counting individual cards that match filters
export const buildDirectWhere = (filters: CardsFilters): Prisma.CardWhereInput => {
  const ignoreRegion = shouldIgnoreRegionForSearch(filters);
  const selectedRegion = normalizeRegions(filters.region);
  const strictRegionScope = shouldUseStrictRegionScope(filters);
  const regionCondition = ignoreRegion
    ? {}
    : strictRegionScope
      ? buildStrictRegionScopeCondition(selectedRegion)
      : buildRegionScopeCondition(selectedRegion);
  const where: Prisma.CardWhereInput = {
    AND: [],
  };

  const andConditions = where.AND as Prisma.CardWhereInput[];

  if (!ignoreRegion) {
    andConditions.push(regionCondition);
  }

  if (filters.search) {
    const search = filters.search.trim();
    if (search.length) {
      const parsed = parseSearchTokens(search);
      if (!shouldSkipSearchTokenConditions(filters)) {
        const tokenSearchScope: SearchScope = filters.searchInSet
          ? "in-set"
          : hasStructuredSearchSignals(parsed)
            ? "name-first"
            : "broad";

        parsed.textTokens.forEach((token) => {
          andConditions.push(buildTokenSearchCondition(token, tokenSearchScope));
        });

        parsed.exactPhrases.forEach((phrase) => {
          andConditions.push(buildExactPhraseSearchCondition(phrase));
        });

        if (parsed.categories.length > 0) {
          andConditions.push(
            buildInsensitiveListCondition(parsed.categories, (value) => ({
              category: { equals: value, mode: "insensitive" as const },
            }))
          );
        }

        if (parsed.rarities.length > 0) {
          andConditions.push(
            buildInsensitiveListCondition(parsed.rarities, (value) => ({
              rarity: { equals: value, mode: "insensitive" as const },
            }))
          );
        }

        if (parsed.colors.length > 0) {
          andConditions.push(
            buildInsensitiveListCondition(parsed.colors, (value) => ({
              colors: {
                some: { color: { equals: value, mode: "insensitive" as const } },
              },
            }))
          );
        }

        if (parsed.costs.length > 0) {
          const costVariants = parsed.costs.flatMap((value) => [
            `${value} Cost`,
            value,
          ]);
          andConditions.push({
            OR: costVariants.map((value) => ({ cost: value })),
          });
        }

        if (parsed.powers.length > 0) {
          const powerVariants = parsed.powers.flatMap((value) => [
            `${value} Power`,
            value,
          ]);
          andConditions.push({
            OR: powerVariants.map((value) => ({ power: value })),
          });
        }

        if (parsed.altArts.length > 0) {
          andConditions.push(
            buildInsensitiveListCondition(parsed.altArts, (value) => ({
              alternateArt: { equals: value, mode: "insensitive" as const },
            }))
          );
        }

        if (parsed.triggers.length > 0) {
          const normalizedTriggers = Array.from(new Set(parsed.triggers));
          normalizedTriggers.forEach((trigger) => {
            if (trigger === "No trigger") {
              andConditions.push({ triggerCard: null });
            } else {
              // "Trigger" is the SEARCH_TRIGGER_MAP label, not real card
              // text — "has a trigger" means non-null/non-empty triggerCard.
              andConditions.push({ triggerCard: { not: null, notIn: [""] } });
            }
          });
        }

        if (parsed.codeTokens.length > 0) {
          andConditions.push(
            buildInsensitiveListCondition(parsed.codeTokens, (value) => ({
              code: parsed.exactCodeTokens.includes(value)
                ? { equals: value, mode: "insensitive" as const }
                : { contains: value, mode: "insensitive" as const },
            }))
          );
        }

        if (parsed.codeSuffixTokens.length > 0) {
          andConditions.push(
            buildInsensitiveListCondition(parsed.codeSuffixTokens, (value) => ({
              code: { endsWith: value, mode: "insensitive" as const },
            }))
          );
        }

        if (parsed.illustratorTokens.length > 0) {
          andConditions.push(
            buildContainsAllCondition(parsed.illustratorTokens, (value) => ({
              illustrator: { contains: value, mode: "insensitive" as const },
            }))
          );
        }
      }
    }
  }

  if (filters.searchSetIds?.length) {
    andConditions.push({
      sets: { some: { setId: { in: filters.searchSetIds } } },
    });
  }

  if (filters.sets?.length) {
    andConditions.push({
      OR: [
        { sets: { some: { set: { code: { in: filters.sets } } } } },
      ],
    });
  }

  if (filters.setCodes?.length) {
    andConditions.push({
      OR: filters.setCodes.map((code) => ({
        code: { contains: code, mode: "insensitive" as const },
      })),
    });
  }

  if (filters.exactCodes?.length) {
    andConditions.push({ code: { in: filters.exactCodes } });
  }

  if (filters.colors?.length) {
    const colorConditions = filters.colors.map((value) => ({
      colors: {
        some: { color: { equals: value, mode: "insensitive" as const } },
      },
    }));
    andConditions.push(
      filters.colorsAll && filters.colors.length > 1
        ? { AND: colorConditions }
        : { OR: colorConditions }
    );
  }

  if (filters.rarities?.length) {
    andConditions.push({
      OR: filters.rarities.map((value) => ({
        rarity: { equals: value, mode: "insensitive" as const },
      })),
    });
  }

  if (filters.categories?.length) {
    andConditions.push({
      OR: filters.categories.map((value) => ({
        category: { equals: value, mode: "insensitive" as const },
      })),
    });
  }

  if (filters.costs?.length) {
    andConditions.push({ cost: { in: filters.costs } });
  }

  if (filters.power?.length) {
    andConditions.push({ power: { in: filters.power } });
  }

  if (filters.attributes?.length) {
    andConditions.push({ attribute: { in: filters.attributes } });
  }

  if (filters.types?.length) {
    andConditions.push({
      types: { some: { type: { in: filters.types } } },
    });
  }

  if (filters.effects?.length) {
    andConditions.push({
      effects: { some: { effect: { in: filters.effects } } },
    });
  }

  if (filters.altArts?.length) {
    andConditions.push({
      OR: filters.altArts.map((value) => ({
        alternateArt: { equals: value, mode: "insensitive" as const },
      })),
    });
  }

  if (filters.counter) {
    if (filters.counter === "No counter") {
      andConditions.push({ counter: null });
    } else {
      andConditions.push({ counter: { contains: filters.counter } });
    }
  }

  if (filters.trigger) {
    if (filters.trigger === "No trigger") {
      andConditions.push({ triggerCard: null });
    } else {
      // Same fix as buildWhere above: "Trigger" is a UI label, not real
      // card text — has-a-trigger means non-null/non-empty triggerCard.
      andConditions.push({ triggerCard: { not: null, notIn: [""] } });
    }
  }

  // Bloque y «solo lo que se juega»: el mismo criterio que la lista (si no, el contador y el valor no cuadran).
  if (filters.regulationMarks?.length) {
    andConditions.push({ regulationMark: { in: filters.regulationMarks } });
  }
  if (filters.standardLegal) {
    andConditions.push(standardLegalWhere());
  }

  // Exclude categories (e.g., DON cards)
  if (filters.excludeCategories?.length) {
    andConditions.push({
      NOT: {
        category: { in: filters.excludeCategories },
      },
    });
  }

  // Base cards only (exclude alternates)
  if (filters.baseOnly) {
    andConditions.push({
      baseCardId: null, // Base cards have null baseCardId
    });
  }

  if (Array.isArray(where.AND) && where.AND.length === 0) {
    delete where.AND;
  }

  return where;
};

export const countCardsByFilters = async (
  filters: CardsFilters
): Promise<number> => {
  const { enrichedFilters, forceEmpty } =
    await enrichFiltersWithResolvedSearchSet(filters);
  if (forceEmpty) return 0;
  // Mismo criterio que sumCardsValueByFilters: con baseOnly, colapsar a
  // cartas base únicas (como se ven las tiles del grid); sin baseOnly,
  // contar cada fila que matchea directo (bases + alternas), para que el
  // contador y el valor total siempre describan la misma población.
  // Dentro de un set la lista ya va carta por carta (buildDirectWhere), también con baseOnly.
  const shouldCountBaseOnly = Boolean(enrichedFilters.baseOnly) && !enrichedFilters.searchSetIds?.length;

  const where = shouldCountBaseOnly
    ? buildWhere(enrichedFilters, false)
    : buildDirectWhere(enrichedFilters);

  return prisma.card.count({ where });
};

/** Suma el marketPrice de las cartas que matchean el filtro (mismo where que
 *  el conteo). Devuelve el total en USD y cuántas tienen precio. */
export const sumCardsValueByFilters = async (
  filters: CardsFilters,
  priceField: "marketPrice" | "midPrice" = "marketPrice"
): Promise<{ value: number; withPrice: number }> => {
  const { enrichedFilters, forceEmpty } =
    await enrichFiltersWithResolvedSearchSet(filters);
  if (forceEmpty) {
    return { value: 0, withPrice: 0 };
  }
  const shouldCountBaseOnly = Boolean(filters.baseOnly) && !enrichedFilters.searchSetIds?.length;
  const where = shouldCountBaseOnly
    ? buildWhere(enrichedFilters, false)
    : buildDirectWhere(enrichedFilters);

  const agg = await prisma.card.aggregate({
    where,
    _sum: {
      marketPrice: true,
      midPrice: true,
    },
    _count: {
      marketPrice: true,
      midPrice: true,
    },
  });

  return {
    value: Number(
      priceField === "midPrice" ? agg._sum.midPrice ?? 0 : agg._sum.marketPrice ?? 0
    ),
    withPrice:
      priceField === "midPrice"
        ? agg._count.midPrice ?? 0
        : agg._count.marketPrice ?? 0,
  };
};
