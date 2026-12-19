/**
 * Avg + Low Blend de TCGplayer (lo usan el reporte de la carpeta y «Calcular
 * Blend»): promedio de las últimas ventas reales en inglés (sin gradeadas, de la
 * condición elegida) + el listado más barato de un vendedor Gold Star.
 * Movido tal cual de app/api/lists/[id]/sales-report/route.ts.
 */
import type { TCGSaleRecord, ReportConditionFilter } from "@/types";

// ============================================================================
// TCGPlayer API Configuration
// ============================================================================

const TCGPLAYER_API_BASE = "https://mpapi.tcgplayer.com/v2/product";

const TCGPLAYER_HEADERS = {
  Accept: "application/json",
  "Content-Type": "application/json",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  Origin: "https://www.tcgplayer.com",
  Referer: "https://www.tcgplayer.com/",
  "Sec-Ch-Ua":
    '"Chromium";v="122", "Not(A:Brand";v="24", "Google Chrome";v="122"',
  "Sec-Ch-Ua-Mobile": "?0",
  "Sec-Ch-Ua-Platform": '"Windows"',
};

// Indicators for filtering out Japanese versions
const JAPANESE_INDICATORS = [
  "japanese",
  "japanere",
  "jp ver",
  "jpn ver",
  "japan ver",
];

// Indicators for filtering out Chinese versions (simplified or traditional)
const CHINESE_INDICATORS = [
  "chinese",
  "china ver",
  "chn ver",
  "cn ver",
  "tc ver",
  "traditional chinese",
  "simplified chinese",
];

const NON_ENGLISH_INDICATORS = [...JAPANESE_INDICATORS, ...CHINESE_INDICATORS];

// Indicadores de graded. Las siglas de la casa calificadora (PSA/BGS/CGC/SGC)
// exigen un número de grado pegado al lado (ej. "PSA 10", "BGS-9.5") en vez
// de un simple `.includes("psa ")` — visto en producción con una venta real
// de "Monkey.D.Luffy (PSA Magazine)", una variante promocional OFICIAL de
// One Piece TCG sin nada que ver con grading, que el `.includes` anterior
// descartaba por error solo por tener "PSA" en el nombre.
const GRADED_INDICATORS: RegExp[] = [
  /\bpsa[\s-]*\d/i,
  /\bbgs[\s-]*\d/i,
  /\bcgc[\s-]*\d/i,
  /\bsgc[\s-]*\d/i,
  /\bbeckett\b/i,
  /\bgraded\b/i,
  /\bgem mint\b/i,
];

function hasGradedIndicator(text: string): boolean {
  return GRADED_INDICATORS.some((pattern) => pattern.test(text));
}

// ============================================================================
// TCGPlayer API Functions
// ============================================================================

interface TCGPlayerSale {
  condition: string;
  variant: string;
  language: string;
  quantity: number;
  title: string;
  listingType: string;
  purchasePrice: number;
  shippingPrice: number;
  orderDate: string;
}

interface TCGPlayerLatestSalesResponse {
  previousPage: string;
  nextPage: string;
  resultCount: number;
  totalResults: number;
  data: TCGPlayerSale[];
}

// Un reporte grande dispara cientos de requests seguidos a TCGPlayer (2 por
// carta, una lista de 193 cartas = ~386) — visto en producción: TCGPlayer
// falla intermitentemente bajo esa ráfaga (probable rate limiting), y sin
// reintento esa carta quedaba marcada "sin ventas" aunque sí tuviera ventas
// reales (ej. Trafalgar Law SP, product 516554 — funciona aislado pero
// fallaba dentro del loop completo del reporte).
export async function fetchLatestSales(
  productId: number,
  attempt: number = 1
): Promise<TCGPlayerLatestSalesResponse | null> {
  try {
    const url = `${TCGPLAYER_API_BASE}/${productId}/latestsales`;

    const response = await fetch(url, {
      method: "POST",
      headers: TCGPLAYER_HEADERS,
      body: JSON.stringify({}),
    });

    if (!response.ok) {
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
        return fetchLatestSales(productId, attempt + 1);
      }
      console.error(
        `TCGPlayer API error for product ${productId}: ${response.status}`
      );
      return null;
    }

    return response.json();
  } catch (error) {
    if (attempt < 3) {
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
      return fetchLatestSales(productId, attempt + 1);
    }
    console.error(`Error fetching sales for product ${productId}:`, error);
    return null;
  }
}

// ============================================================================
// TCGPlayer Active Listings (para "Low Listed" filtrado por condición +
// Gold Star Seller — https://mp-search-api.tcgplayer.com, la misma API
// interna que usa la propia página de producto para su grid de listados)
// ============================================================================

const TCGPLAYER_LISTINGS_API_BASE =
  "https://mp-search-api.tcgplayer.com/v1/product";

interface TCGPlayerListing {
  price: number;
  shippingPrice: number;
  condition: string;
  language: string;
  sellerName: string;
  sellerRating: number;
  /** Insignia "Gold Star Seller" de TCGplayer (feedback >= 99.5%) — ya viene calculada por ellos. */
  goldSeller: boolean;
  quantity: number;
  listingType: string;
  /**
   * Nota libre del vendedor en listados "custom" — aquí es donde se cuela
   * "Japanese"/"Chinese" cuando el vendedor vende una versión no-inglesa
   * bajo la página del producto en inglés: el campo estructurado `language`
   * de ese listado puede seguir diciendo "English" (dato mal cargado por el
   * vendedor), así que no basta con filtrar por `language` en la request.
   */
  customData?: { title?: string; description?: string };
}

interface TCGPlayerListingsResponse {
  errors: unknown[];
  results: Array<{ totalResults: number; results: TCGPlayerListing[] }>;
}

/**
 * Precio más bajo actualmente listado, restringido a vendedores Gold Star
 * (feedback TCGplayer >= 99.5%, el mismo criterio que la insignia dorada de
 * su sitio) y a la condición seleccionada. Pide más resultados de los
 * necesarios (size=50) ordenados por precio ascendente porque los primeros
 * N listados más baratos no siempre son de un Gold Seller — se filtra
 * localmente y se toma el primero que sí lo sea.
 */
export async function fetchGoldSellerLowPrice(
  productId: number,
  condition: ReportConditionFilter,
  attempt: number = 1
): Promise<number | null> {
  try {
    const body = {
      filters: {
        term: {
          sellerStatus: "Live",
          channelId: 0,
          language: ["English"],
          ...(condition !== "Combined" ? { condition: [condition] } : {}),
        },
        range: { quantity: { gte: 1 } },
        exclude: { channelExclusion: 0 },
      },
      from: 0,
      size: 50,
      sort: { field: "price+shipping", order: "asc" },
      context: { shippingCountry: "US", cart: {} },
    };

    const response = await fetch(
      `${TCGPLAYER_LISTINGS_API_BASE}/${productId}/listings?mpfev=5496`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/plain, */*",
          "User-Agent": TCGPLAYER_HEADERS["User-Agent"],
          Origin: "https://www.tcgplayer.com",
          Referer: `https://www.tcgplayer.com/product/${productId}`,
        },
        body: JSON.stringify(body),
      }
    );

    if (!response.ok) {
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
        return fetchGoldSellerLowPrice(productId, condition, attempt + 1);
      }
      return null;
    }

    const data: TCGPlayerListingsResponse = await response.json();
    const listings = data.results?.[0]?.results ?? [];
    const eligibleListings = listings.filter(
      (l) => !isNonEnglishListing(l) && !isGradedListing(l)
    );
    const goldListing = eligibleListings.find((l) => l.goldSeller);
    return goldListing ? goldListing.price : null;
  } catch (error) {
    if (attempt < 3) {
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
      return fetchGoldSellerLowPrice(productId, condition, attempt + 1);
    }
    console.error(`Error fetching gold-seller listings for product ${productId}:`, error);
    return null;
  }
}

// Nota libre del vendedor en listados "custom" (con foto) — confirmado con
// datos reales de producción, ej. un listado con
// customData.title = "Gol.D.Roger gold manga BGS 9.5 JAPANESE". Los listados
// sin foto no traen customData.title/description, así que el string queda
// vacío y ningún indicador matchea (no hay falsos positivos por eso).
function listingFreeText(listing: TCGPlayerListing): string {
  return `${listing.customData?.title ?? ""} ${listing.customData?.description ?? ""}`.toLowerCase();
}

// El filtro `language: ["English"]` de la request no alcanza: un listado
// "custom" puede traer el campo estructurado `language` en "English" (mal
// cargado por el vendedor) mientras la nota libre del propio vendedor dice
// "Japanese Version"/"Chinese" o similar — visto en producción con listados
// Gold Seller reales. Se revisa ese texto libre además del campo estructurado
// antes de aceptar un listado.
function isNonEnglishListing(listing: TCGPlayerListing): boolean {
  if (listing.language && listing.language !== "English") return true;
  const freeText = listingFreeText(listing);
  return NON_ENGLISH_INDICATORS.some((indicator) => freeText.includes(indicator));
}

// No queremos cartas gradeadas (PSA/BGS/CGC/SGC) en el "Low Listed": no hay
// campo estructurado para esto en el endpoint de listados activos, así que
// se revisa la misma nota libre del vendedor que ya se usa para idioma.
function isGradedListing(listing: TCGPlayerListing): boolean {
  return hasGradedIndicator(listingFreeText(listing));
}

// TCGPlayer devuelve la condición como texto libre ("Near Mint", "NM",
// "Lightly Played", "LP"...) según el endpoint/momento — se normaliza a un
// puñado de alias conocidos en vez de comparar el string tal cual, para no
// perder ventas reales solo por una abreviatura distinta.
const CONDITION_ALIASES: Record<ReportConditionFilter, string[]> = {
  "Near Mint": ["near mint", "nm", "mint"],
  "Lightly Played": ["lightly played", "lp", "light play", "light played"],
  Combined: [],
};

function matchesCondition(
  saleCondition: string | undefined,
  filter: ReportConditionFilter
): boolean {
  if (filter === "Combined") return true;
  const normalized = (saleCondition || "").trim().toLowerCase();
  return CONDITION_ALIASES[filter].some((alias) => normalized === alias);
}

export function filterSales(
  sales: TCGPlayerSale[],
  language: string = "English",
  condition: ReportConditionFilter = "Combined"
): TCGPlayerSale[] {
  return sales.filter((sale) => {
    const titleLower = (sale.title || "").toLowerCase();

    // Always exclude graded cards
    if (hasGradedIndicator(titleLower)) return false;

    if (!matchesCondition(sale.condition, condition)) return false;

    // For English, exclude Japanese AND Chinese version indicators in title.
    // Bug real visto en producción: esta rama solo miraba JAPANESE_INDICATORS,
    // así que una venta china con `sale.language` mal cargado como "English"
    // (ej. título "*Chinese* MINT MonkeyDLuffy 003...") pasaba sin filtrar.
    if (language === "English") {
      const hasNonEnglishInTitle = NON_ENGLISH_INDICATORS.some((indicator) =>
        titleLower.includes(indicator)
      );
      return sale.language === language && !hasNonEnglishInTitle;
    }

    // For Japanese, include if language=Japanese OR has Japanese indicators
    if (language === "Japanese") {
      const hasJapaneseInTitle = JAPANESE_INDICATORS.some((indicator) =>
        titleLower.includes(indicator)
      );
      return sale.language === language || hasJapaneseInTitle;
    }

    // For other languages, just filter by language field
    return sale.language === language;
  });
}

export function calculateTop3Average(sales: TCGPlayerSale[]): number | null {
  if (sales.length === 0) return null;

  const topSales = sales.slice(0, 3);
  const total = topSales.reduce((sum, sale) => sum + sale.purchasePrice, 0);
  return total / topSales.length;
}

// Promedio de los valores no nulos que vengan; si ambos faltan, null. Evita
// que "(A + null) / 2" castigue el valor cuando solo tenemos uno de los dos.
export function blendValues(...values: Array<number | null>): number | null {
  const present = values.filter((v): v is number => v != null);
  if (present.length === 0) return null;
  return present.reduce((a, b) => a + b, 0) / present.length;
}


/** El Blend de un producto, como lo calcula el reporte (sin ventas = null). */
export async function blendForProduct(
  productId: number,
  condition: ReportConditionFilter,
  opts: { language?: string; salesToAverage?: number; fallbackLow?: number | null } = {}
): Promise<{
  top3Average: number | null;
  lowPrice: number | null;
  blended: number | null;
  sales: TCGSaleRecord[];
  fetchFailed: boolean;
}> {
  const language = opts.language ?? "English";
  const salesToAverage = opts.salesToAverage ?? 3;
  const salesResponse = await fetchLatestSales(productId);
  let sales: TCGSaleRecord[] = [];
  let top3Average: number | null = null;
  if (salesResponse?.data) {
    const filtered = filterSales(salesResponse.data, language, condition);
    sales = filtered.slice(0, salesToAverage).map((sale) => ({
      condition: sale.condition,
      variant: sale.variant,
      language: sale.language,
      purchasePrice: sale.purchasePrice,
      orderDate: sale.orderDate,
      title: sale.title,
    }));
    top3Average = calculateTop3Average(filtered);
  }
  // Como el reporte: el low agregado de la carta solo vale en "Combined" (mezcla condiciones).
  const goldLow = await fetchGoldSellerLowPrice(productId, condition);
  const lowPrice = goldLow ?? (condition === "Combined" ? opts.fallbackLow ?? null : null);
  return {
    top3Average,
    lowPrice,
    // Igual que el reporte: sin ventas reales el Blend sería solo el listado → no cuenta.
    blended: top3Average === null ? null : blendValues(top3Average, lowPrice),
    sales,
    fetchFailed: salesResponse === null,
  };
}
