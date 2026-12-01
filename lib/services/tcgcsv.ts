
/**
 * Precios de TCGplayer vía tcgcsv.com (espejo público y gratuito de la API de
 * TCGplayer). Perdimos acceso a la API oficial; tcgcsv publica una vez al día
 * (~20:00 UTC) los precios de cada grupo (set) con el MISMO formato que
 * `/pricing/product` de la API, así que el resto del sync no cambia.
 *
 * No hay endpoint por productId: se baja todo One Piece (~90 grupos, una
 * petición por grupo) y se arma un mapa productId → precio en memoria.
 */

/** Una fila de precios de TCGplayer (mismo formato que su API /pricing). */
export interface PricingEntry {
  productId: number;
  marketPrice?: number | null;
  midPrice?: number | null;
  lowPrice?: number | null;
  highPrice?: number | null;
  directLowPrice?: number | null;
  subTypeName?: string | null;
}

/**
 * Un producto puede traer varias variantes (Normal / Foil). Nos quedamos con
 * la que traiga más precios, prefiriendo Normal.
 */
export const scorePricingEntry = (entry: PricingEntry | undefined) => {
  if (!entry) return -Infinity;
  const defined = [
    entry.marketPrice,
    entry.midPrice,
    entry.lowPrice,
    entry.highPrice,
    entry.directLowPrice,
  ].filter((value) => typeof value === "number" && Number.isFinite(value)).length;
  const subtype = entry.subTypeName?.toLowerCase() ?? "";
  const normalBonus = subtype === "normal" ? 2 : 0;
  const foilPenalty = subtype.includes("foil") ? -1 : 0;
  return defined * 10 + normalBonus + foilPenalty;
};

const TCGCSV_BASE_URL = "https://tcgcsv.com";
export const ONE_PIECE_CATEGORY_ID = 68;

const REQUEST_TIMEOUT_MS = 20_000;
const MAX_ATTEMPTS = 3;
const CONCURRENCY = 6;
// Si fallan más grupos que esto, abortamos: preferimos no actualizar nada a
// dejar el catálogo medio actualizado sin darnos cuenta.
const MAX_FAILED_GROUP_RATIO = 0.1;

// User-Agent honesto: tcgcsv responde 401 a los que se hacen pasar por
// navegador ("Mozilla/5.0 ...").
const HEADERS = {
  Accept: "application/json",
  "User-Agent": "tcg-price-sync/1.0",
};

type TcgcsvResponse<T> = {
  success: boolean;
  errors: unknown[];
  results: T[];
};

type TcgcsvGroup = {
  groupId: number;
  name: string;
  abbreviation: string | null;
};

export type TcgcsvPriceMap = Map<number, PricingEntry>;

export type TcgcsvPriceSnapshot = {
  prices: TcgcsvPriceMap;
  /** Momento en que tcgcsv generó los datos (null si no se pudo leer). */
  sourceUpdatedAt: Date | null;
  groupsTotal: number;
  groupsFailed: { groupId: number; name: string; error: string }[];
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(url: string): Promise<Response> {
  let lastError: Error = new Error(`Sin respuesta de ${url}`);
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (attempt > 1) await sleep(500 * 2 ** (attempt - 2));
    let response: Response;
    try {
      response = await fetch(url, {
        headers: HEADERS,
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      // Red caída / timeout → reintentar.
      lastError = error instanceof Error ? error : new Error(String(error));
      continue;
    }
    if (response.ok) return response;
    lastError = new Error(`HTTP ${response.status} ${url}`);
    // 4xx (salvo 429) no se arregla reintentando.
    if (response.status < 500 && response.status !== 429) throw lastError;
  }
  throw lastError;
}

async function fetchResults<T>(path: string): Promise<T[]> {
  const response = await fetchWithRetry(`${TCGCSV_BASE_URL}${path}`);
  const data = (await response.json()) as TcgcsvResponse<T>;
  if (!data.success || !Array.isArray(data.results)) {
    throw new Error(`tcgcsv respondió success=false en ${path}`);
  }
  return data.results;
}

async function fetchSourceUpdatedAt(): Promise<Date | null> {
  try {
    const response = await fetchWithRetry(`${TCGCSV_BASE_URL}/last-updated.txt`);
    const date = new Date((await response.text()).trim());
    return Number.isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
}

/** Ejecuta `worker` sobre `items` con un máximo de `limit` en paralelo. */
async function mapWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>
) {
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      await worker(item);
    }
  });
  await Promise.all(runners);
}

type GroupFailure = { groupId: number; name: string; error: string };

/**
 * Baja `/{groupId}/{kind}` de TODOS los grupos de One Piece. Los grupos que
 * fallan se reportan; si fallan demasiados se lanza error.
 */
async function fetchAllGroups<T>(kind: "prices" | "products") {
  const groups = await fetchResults<TcgcsvGroup>(
    `/tcgplayer/${ONE_PIECE_CATEGORY_ID}/groups`
  );
  if (!groups.length) {
    throw new Error("tcgcsv no devolvió grupos para One Piece");
  }

  const byGroup: { group: TcgcsvGroup; results: T[] }[] = [];
  const groupsFailed: GroupFailure[] = [];

  await mapWithConcurrency(groups, CONCURRENCY, async (group) => {
    try {
      const results = await fetchResults<T>(
        `/tcgplayer/${ONE_PIECE_CATEGORY_ID}/${group.groupId}/${kind}`
      );
      byGroup.push({ group, results });
    } catch (error) {
      groupsFailed.push({
        groupId: group.groupId,
        name: group.name,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  if (groupsFailed.length / groups.length > MAX_FAILED_GROUP_RATIO) {
    throw new Error(
      `tcgcsv: fallaron ${groupsFailed.length}/${groups.length} grupos de ${kind}; se aborta para no dejar datos a medias`
    );
  }

  return { byGroup, groupsTotal: groups.length, groupsFailed };
}

/** Normal sobre Foil / la variante que traiga más precios (igual que la API). */
function keepBestEntry(map: TcgcsvPriceMap, entry: PricingEntry) {
  const current = map.get(entry.productId);
  if (!current || scorePricingEntry(entry) >= scorePricingEntry(current)) {
    map.set(entry.productId, entry);
  }
}

/**
 * Descarga los precios actuales de TODO One Piece desde tcgcsv.
 *
 * Lanza error si no se puede leer la lista de grupos, si no llega ningún
 * precio o si fallan demasiados grupos.
 */
export async function fetchOnePiecePrices(): Promise<TcgcsvPriceSnapshot> {
  const [{ byGroup, groupsTotal, groupsFailed }, sourceUpdatedAt] =
    await Promise.all([
      fetchAllGroups<PricingEntry>("prices"),
      fetchSourceUpdatedAt(),
    ]);

  const prices: TcgcsvPriceMap = new Map();
  for (const { results } of byGroup) {
    for (const entry of results) keepBestEntry(prices, entry);
  }
  if (!prices.size) {
    throw new Error("tcgcsv no devolvió precios para One Piece");
  }

  return { prices, sourceUpdatedAt, groupsTotal, groupsFailed };
}

let groupsCache: { at: number; groups: TcgcsvGroup[] } | null = null;
const GROUPS_CACHE_MS = 60 * 60 * 1000;

/** Todos los grupos (sets) de One Piece. Cacheado 1h. */
export async function fetchOnePieceGroups(): Promise<TcgcsvGroup[]> {
  if (!groupsCache || Date.now() - groupsCache.at > GROUPS_CACHE_MS) {
    const groups = await fetchResults<TcgcsvGroup>(
      `/tcgplayer/${ONE_PIECE_CATEGORY_ID}/groups`
    );
    groupsCache = { at: Date.now(), groups };
  }
  return groupsCache.groups;
}

/** Nombre y abreviatura de un grupo (set) de One Piece. */
export async function getOnePieceGroup(
  groupId: number
): Promise<TcgcsvGroup | null> {
  const groups = await fetchOnePieceGroups();
  return groups.find((g) => g.groupId === groupId) ?? null;
}

/** Productos (con extendedData) de UN grupo. */
export async function fetchGroupProducts(
  groupId: number
): Promise<Omit<TcgcsvProduct, "groupName">[]> {
  return fetchResults<Omit<TcgcsvProduct, "groupName">>(
    `/tcgplayer/${ONE_PIECE_CATEGORY_ID}/${groupId}/products`
  );
}

/** Precio de UN producto: baja solo los precios de su grupo (1 petición). */
export async function fetchProductPricing(
  productId: number,
  groupId: number
): Promise<PricingEntry | null> {
  const entries = await fetchResults<PricingEntry>(
    `/tcgplayer/${ONE_PIECE_CATEGORY_ID}/${groupId}/prices`
  );
  const map: TcgcsvPriceMap = new Map();
  for (const entry of entries) {
    if (entry.productId === productId) keepBestEntry(map, entry);
  }
  return map.get(productId) ?? null;
}

/** Producto del catálogo tal como lo publica tcgcsv (= formato de la API). */
export type TcgcsvProduct = {
  productId: number;
  name: string;
  cleanName: string | null;
  imageUrl: string | null;
  categoryId: number;
  groupId: number;
  url: string | null;
  modifiedOn?: string | null;
  extendedData?: { name: string; displayName?: string; value: string }[];
  presaleInfo?: unknown;
  /** Nombre del grupo (set) — lo agregamos nosotros desde /groups. */
  groupName: string;
};

export type TcgcsvCatalogSnapshot = {
  products: TcgcsvProduct[];
  groupsTotal: number;
  groupsFailed: GroupFailure[];
};

/** Descarga el catálogo completo de One Piece (cartas + sellados). */
export async function fetchOnePieceProducts(): Promise<TcgcsvCatalogSnapshot> {
  const { byGroup, groupsTotal, groupsFailed } = await fetchAllGroups<
    Omit<TcgcsvProduct, "groupName">
  >("products");

  const products: TcgcsvProduct[] = [];
  for (const { group, results } of byGroup) {
    for (const product of results) {
      if (typeof product.productId !== "number") continue;
      products.push({ ...product, groupName: group.name });
    }
  }
  if (!products.length) {
    throw new Error("tcgcsv no devolvió productos para One Piece");
  }

  return { products, groupsTotal, groupsFailed };
}
