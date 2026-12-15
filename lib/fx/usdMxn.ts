/**
 * Tipo de cambio USD → MXN del día, de una API gratuita.
 *
 *   · open.er-api.com (ExchangeRate-API, sin llave): se actualiza una vez al
 *     día (~00:00 UTC). Es la fuente principal.
 *   · Si existe BANXICO_TOKEN (gratis en banxico.org.mx/SieAPIRest), se usa el
 *     FIX oficial de Banxico (serie SF43718), también diario.
 *
 * La respuesta se guarda en la caché de datos de Next unas horas, así que
 * todos los cobros de un mismo día usan el mismo tipo de cambio. Cada cobro
 * guarda el que usó (no cambia después).
 */

export type UsdMxnRate = {
  /** Pesos por 1 dólar. */
  rate: number;
  source: "open-er-api" | "banxico-fix";
  /** Día que reporta la fuente (YYYY-MM-DD). */
  date: string | null;
};

export class FxUnavailableError extends Error {}

const REVALIDATE_S = 3 * 60 * 60;
const MEMORY_TTL_MS = REVALIDATE_S * 1000;
const FETCH_TIMEOUT_MS = 4500;
const USER_AGENT = "OharaTCG/1.0 (+https://www.oharatcg.com)";

const sane = (rate: number) => Number.isFinite(rate) && rate > 5 && rate < 60;

async function fromBanxico(token: string): Promise<UsdMxnRate | null> {
  const res = await fetch("https://www.banxico.org.mx/SieAPIRest/service/v1/series/SF43718/datos/oportuno", {
    headers: { "Bmx-Token": token, Accept: "application/json", "User-Agent": USER_AGENT },
    next: { revalidate: REVALIDATE_S },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) return null;
  const json = await res.json().catch(() => null);
  const dato = json?.bmx?.series?.[0]?.datos?.[0];
  const rate = Number(String(dato?.dato ?? "").replace(/,/g, ""));
  if (!sane(rate)) return null;
  // Banxico manda la fecha como dd/mm/yyyy.
  const [d, m, y] = String(dato?.fecha ?? "").split("/");
  return { rate, source: "banxico-fix", date: y && m && d ? `${y}-${m}-${d}` : null };
}

async function fromOpenErApi(): Promise<UsdMxnRate | null> {
  const res = await fetch("https://open.er-api.com/v6/latest/USD", {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    next: { revalidate: REVALIDATE_S },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) return null;
  const json = await res.json().catch(() => null);
  const rate = Number(json?.rates?.MXN);
  if (json?.result !== "success" || !sane(rate)) return null;
  const unix = Number(json?.time_last_update_unix);
  return {
    rate,
    source: "open-er-api",
    date: Number.isFinite(unix) ? new Date(unix * 1000).toISOString().slice(0, 10) : null,
  };
}

let memoryCache: { value: UsdMxnRate; expiresAt: number } | null = null;
let inFlight: Promise<UsdMxnRate> | null = null;

async function fetchUsdMxnRate(): Promise<UsdMxnRate> {
  const banxicoToken = process.env.BANXICO_TOKEN?.trim();
  const sources = [
    ...(banxicoToken ? [() => fromBanxico(banxicoToken)] : []),
    fromOpenErApi,
  ];
  for (const source of sources) {
    try {
      const rate = await source();
      if (rate) {
        memoryCache = { value: rate, expiresAt: Date.now() + MEMORY_TTL_MS };
        return rate;
      }
    } catch (error) {
      console.error("[fx] fuente de tipo de cambio falló:", error);
    }
  }
  if (memoryCache) return memoryCache.value;
  throw new FxUnavailableError("No pude obtener el tipo de cambio del día. Intenta en un momento.");
}

export async function getUsdMxnRate(): Promise<UsdMxnRate> {
  if (memoryCache && Date.now() < memoryCache.expiresAt) return memoryCache.value;
  if (!inFlight) {
    inFlight = fetchUsdMxnRate().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}
