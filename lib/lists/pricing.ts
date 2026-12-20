/**
 * Precio de VENTA de una carta de la carpeta (puro: lo usan el servidor —carrito,
 * cobro— y la página de la carpeta, así lo que se ve es lo que se cobra).
 *
 *   1. Precio propio de la carta (`customPrice`): manda siempre, sin mínimo.
 *   2. Si no, el precio que eligió el dueño para la carpeta (`priceSource`):
 *        median → Listed Median · market → Market Price · blend → Avg + Low Blend
 *      (si a la carta le falta ese precio, se cae al siguiente: blend → median → market).
 *   3. Precio mínimo (`minPrice`, en la moneda de la carpeta): si el precio de 2
 *      queda abajo, se vende al mínimo. En una carpeta en pesos el mínimo sale en
 *      MXN exactos (no pasa por dólares).
 *
 * Nada de esto cambia los precios guardados de la carta (Market, Median, Blend).
 */

export type ListPriceSource = "median" | "market" | "blend";

export const PRICE_SOURCES: { value: ListPriceSource; label: string; short: string }[] = [
  { value: "median", label: "Listed Median", short: "Median" },
  { value: "market", label: "Market Price", short: "Market" },
  { value: "blend", label: "Avg + Low Blend", short: "Blend" },
];

export const normalizePriceSource = (value: unknown): ListPriceSource =>
  value === "market" || value === "blend" ? value : "median";

type Num = number | string | { toString(): string } | null | undefined;

const toNum = (value: Num): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value));
  return Number.isFinite(n) ? n : null;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Lo que la carpeta decide del precio (UserList). */
export type ListPricing = {
  priceSource?: string | null;
  minPrice?: Num;
  displayCurrency?: string | null;
  exchangeRate?: Num;
};

/** Lo que trae cada carta de la carpeta (UserListCard + su Card). */
export type PricedListCard = {
  customPrice?: Num;
  customCurrency?: string | null;
  blendPrice?: Num;
  card: { midPrice?: Num; marketPrice?: Num; priceCurrency?: string | null };
};

export type SalePrice = {
  price: number | null;
  currency: string;
  /** De dónde salió: precio propio, el de la carpeta o el mínimo. */
  from: "custom" | ListPriceSource | "min" | "none";
  /** El precio de TCGplayer (USD) antes del mínimo, si se subió al mínimo. */
  belowMin: number | null;
};

/**
 * Precio que VALE para una carpeta según su dueño (decisión del dueño 2026-12-20): elegir
 * Median / Blend y el mínimo es SOLO de las carpetas de un ADMIN; las de cualquier otra
 * persona usan SIEMPRE Market Price y sin mínimo, aunque la fila guarde otra cosa (la
 * columna nace en «median»). Lo aplica el servidor antes de responder (/api/lists y
 * /api/lists/[id]), así todas las páginas lo heredan.
 */
export function ownerPricing<T extends ListPricing>(list: T, ownerIsAdmin: boolean): T {
  return ownerIsAdmin ? list : { ...list, priceSource: "market", minPrice: null };
}

/** Precio de TCGplayer (USD) según la fuente elegida, con respaldo si falta. */
export function tcgPrice(listCard: PricedListCard, source: ListPriceSource): { price: number | null; from: ListPriceSource | "none" } {
  const median = toNum(listCard.card.midPrice);
  const market = toNum(listCard.card.marketPrice);
  const blend = toNum(listCard.blendPrice);
  const order: [ListPriceSource, number | null][] =
    source === "blend"
      ? [["blend", blend], ["median", median], ["market", market]]
      : source === "market"
        ? [["market", market], ["median", median]]
        : [["median", median], ["market", market]];
  for (const [from, price] of order) if (price !== null && price > 0) return { price, from };
  return { price: null, from: "none" };
}

/** Tipo de cambio válido de la carpeta (solo si está en pesos). */
export function listRate(list: ListPricing | null | undefined): number | null {
  if ((list?.displayCurrency || "USD").toUpperCase() === "USD") return null;
  const rate = toNum(list?.exchangeRate);
  return rate !== null && rate > 0 ? rate : null;
}

/** Mínimo de la carpeta en su moneda (null = apagado o sin tipo de cambio para compararlo). */
export function minPriceOf(list: ListPricing | null | undefined): { amount: number; currency: string } | null {
  const amount = toNum(list?.minPrice);
  if (amount === null || !(amount > 0)) return null;
  const currency = (list?.displayCurrency || "USD").toUpperCase();
  if (currency !== "USD" && listRate(list) === null) return null;
  return { amount, currency };
}

export function salePrice(listCard: PricedListCard, list: ListPricing | null | undefined): SalePrice {
  const custom = toNum(listCard.customPrice);
  if (custom !== null) {
    return { price: custom, currency: (listCard.customCurrency || "USD").toUpperCase(), from: "custom", belowMin: null };
  }
  const currency = (listCard.card.priceCurrency || "USD").toUpperCase();
  const { price, from } = tcgPrice(listCard, normalizePriceSource(list?.priceSource));
  const min = minPriceOf(list);
  // Sin precio de TCGplayer NO se le pone el mínimo: puede ser una carta cara sin
  // producto (japonesa, promo); se queda sin precio hasta que el dueño le ponga uno.
  if (!min || currency !== "USD" || price === null) return { price, currency, from, belowMin: null };
  if (min.currency === "USD") {
    return price < min.amount
      ? { price: round2(min.amount), currency: "USD", from: "min", belowMin: price }
      : { price, currency, from, belowMin: null };
  }
  const rate = listRate(list)!;
  return round2(price * rate) < min.amount
    ? { price: round2(min.amount), currency: min.currency, from: "min", belowMin: price }
    : { price, currency, from, belowMin: null };
}

/** Un precio (en su moneda) llevado a la moneda en que se muestra la carpeta. */
export function toListCurrency(price: number, currency: string | null | undefined, list: ListPricing | null | undefined) {
  const from = (currency || "USD").toUpperCase();
  const to = (list?.displayCurrency || "USD").toUpperCase();
  const rate = listRate(list);
  if (from === to) return { value: price, currency: to };
  if (from === "USD" && rate) return { value: round2(price * rate), currency: to };
  if (to === "USD" && rate) return { value: round2(price / rate), currency: "USD" };
  return { value: price, currency: from };
}

/**
 * Un precio llevado a USD para SUMAR o COMPARAR cartas (totales, ordenar): un precio
 * propio en pesos se divide entre el tipo de cambio de la carpeta. Sin tipo de
 * cambio se queda igual (carpeta en dólares con un precio en pesos: no hay con qué).
 */
export function usdForTotals(value: number, currency: string | null | undefined, list: ListPricing | null | undefined): number {
  const cur = (currency || "USD").toUpperCase();
  if (cur === "USD") return value;
  const rate = listRate(list);
  return cur === "MXN" && rate ? value / rate : value;
}

/**
 * Valor total de la carpeta en USD, con el MISMO precio que enseña la carpeta por dentro
 * (precio propio → `priceSource` → mínimo; lo de `app/lists/[id]/page.tsx`). Lo usa la
 * tarjeta de `/lists` para que el número de afuera sea el de adentro (antes sumaba
 * siempre Market Price aunque la carpeta estuviera en Median).
 */
export function listTotalUsd(cards: (PricedListCard & { quantity?: number | null })[], list: ListPricing | null | undefined): number {
  let total = 0;
  for (const listCard of cards) {
    const sale = salePrice(listCard, list);
    if (sale.price === null) continue;
    // El mínimo en pesos se regresa a USD con el tipo de cambio de la carpeta (como saleValueOf).
    const rate = listRate(list);
    const value =
      sale.from === "min" && sale.currency !== "USD"
        ? rate
          ? sale.price / rate
          : sale.price
        : usdForTotals(sale.price, listCard.customCurrency || listCard.card.priceCurrency, list);
    total += value * (listCard.quantity || 1);
  }
  // Sin redondear: la tarjeta lo convierte a pesos y redondea al mostrarlo (igual que la carpeta).
  return total;
}
