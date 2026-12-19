import { listRate, salePrice, type ListPriceSource, type ListPricing, type PricedListCard } from "@/lib/lists/pricing";
import type { SalePricingStats } from "@/components/lists/SalePricingDrawer";

type StatCard = PricedListCard & {
  quantity?: number | null;
  isSold?: boolean | null;
  isMissing?: boolean | null;
  card: PricedListCard["card"] & { tcgplayerProductId?: string | null };
};

const num = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/**
 * Números del panel «Precio de venta» para cualquier combinación de fuente y
 * mínimo (así el panel enseña el resultado ANTES de «Aceptar»). `valueOf`
 * regresa el precio en el número que entiende `formatUsd` (USD, o el precio
 * propio en su moneda, igual que en la página).
 */
export function pricingStatsFor(
  cards: StatCard[],
  base: ListPricing | null,
  valueOf: (card: StatCard, settings: ListPricing | null) => number | null,
  formatUsd: (usd: number) => string
): SalePricingStats {
  const forSale = cards.filter((c) => c?.card && !c.isSold && !c.isMissing);
  const settingsFor = (source: ListPriceSource, min: number | null): ListPricing | null =>
    base ? { ...base, priceSource: source, minPrice: min } : null;
  return {
    totalsWith: (min) => {
      const total = (source: ListPriceSource) => {
        const settings = settingsFor(source, min);
        const rate = listRate(settings);
        let sum = 0;
        for (const c of forSale) {
          const v = valueOf(c, settings);
          if (v === null) continue;
          const cur = (c.customCurrency || c.card.priceCurrency || "USD").toUpperCase();
          // Precio propio en pesos (raro): se pasa a USD para sumarlo con lo demás.
          sum += (num(c.customPrice) !== null && cur === "MXN" && rate ? v / rate : v) * (c.quantity || 1);
        }
        return formatUsd(sum);
      };
      return { median: total("median"), market: total("market"), blend: total("blend") };
    },
    flooredWith: (source, min) => {
      const settings = settingsFor(source, min);
      return forSale.filter((c) => salePrice(c, settings).from === "min").length;
    },
    withBlend: forSale.filter((c) => num(c.blendPrice) !== null).length,
    withProduct: forSale.filter((c) => Boolean(c.card.tcgplayerProductId)).length,
  };
}
