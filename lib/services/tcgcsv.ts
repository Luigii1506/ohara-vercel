import { scorePricingEntry, type PricingEntry } from "./tcgplayerClient";

/**
 * Precios de TCGplayer vía tcgcsv.com (espejo público y gratuito de la API de
 * TCGplayer). Perdimos acceso a la API oficial; tcgcsv publica una vez al día
 * (~20:00 UTC) los precios de cada grupo (set) con el MISMO formato que
 * `/pricing/product` de la API, así que el resto del sync no cambia.
 *
 * No hay endpoint por productId: se baja todo One Piece (~90 grupos, una
 * petición por grupo) y se arma un mapa productId → precio en memoria.
 */

const TCGCSV_BASE_URL = "https://tcgcsv.com";
export const ONE_PIECE_CATEGORY_ID = 68;

const REQUEST_TIMEOUT_MS = 20_000;
const MAX_ATTEMPTS = 3;
const CONCURRENCY = 6;
// Si fallan más grupos que esto, abortamos: preferimos no actualizar nada a
// dejar el catálogo medio actualizado sin darnos cuenta.
const MAX_FAILED_GROUP_RATIO = 0.1;

const HEADERS = {
  Accept: "application/json",
  "User-Agent": "Mozilla/5.0 (compatible; price-sync/1.0)",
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

/**
 * Descarga los precios actuales de TODO One Piece desde tcgcsv.
 *
 * Por producto se queda con una sola variante (Normal sobre Foil, la que traiga
 * más precios), igual que hacía el cliente de la API.
 *
 * Lanza error si no se puede leer la lista de grupos, si no llega ningún
 * precio o si fallan demasiados grupos.
 */
export async function fetchOnePiecePrices(): Promise<TcgcsvPriceSnapshot> {
  const [groups, sourceUpdatedAt] = await Promise.all([
    fetchResults<TcgcsvGroup>(`/tcgplayer/${ONE_PIECE_CATEGORY_ID}/groups`),
    fetchSourceUpdatedAt(),
  ]);

  if (!groups.length) {
    throw new Error("tcgcsv no devolvió grupos para One Piece");
  }

  const prices: TcgcsvPriceMap = new Map();
  const groupsFailed: TcgcsvPriceSnapshot["groupsFailed"] = [];

  await mapWithConcurrency(groups, CONCURRENCY, async (group) => {
    try {
      const entries = await fetchResults<PricingEntry>(
        `/tcgplayer/${ONE_PIECE_CATEGORY_ID}/${group.groupId}/prices`
      );
      for (const entry of entries) {
        const current = prices.get(entry.productId);
        if (!current || scorePricingEntry(entry) >= scorePricingEntry(current)) {
          prices.set(entry.productId, entry);
        }
      }
    } catch (error) {
      groupsFailed.push({
        groupId: group.groupId,
        name: group.name,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  if (!prices.size) {
    throw new Error("tcgcsv no devolvió precios para One Piece");
  }
  if (groupsFailed.length / groups.length > MAX_FAILED_GROUP_RATIO) {
    throw new Error(
      `tcgcsv: fallaron ${groupsFailed.length}/${groups.length} grupos; se aborta el sync para no dejar precios a medias`
    );
  }

  return { prices, sourceUpdatedAt, groupsTotal: groups.length, groupsFailed };
}
