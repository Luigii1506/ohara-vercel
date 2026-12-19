import { getUsdMxnRate } from "@/lib/fx/usdMxn";
import { normalizePriceSource } from "@/lib/lists/pricing";
import { mpAccounts, normalizeMpAccount, storedMpAccount } from "@/lib/payments/mercadopago";

/**
 * Moneda, tipo de cambio y precio de venta de una carpeta (crear y editar).
 *
 *   · displayCurrency + exchangeRate: como siempre (fuera de USD pide tipo de cambio).
 *   · exchangeRateAuto (solo ADMIN, solo MXN): el tipo de cambio del día; no hace
 *     falta escribirlo (se guarda el de hoy y se refresca solo, lib/lists/listRate.ts).
 *   · priceSource y minPrice (solo ADMIN): precio de venta (lib/lists/pricing.ts).
 *   · mpAccount (solo ADMIN): cuenta de Mercado Pago que recibe el dinero (solo cuentas con token).
 *
 * `partial` (editar): solo lo que venga en el body.
 */
export type PricingSettingsData = {
  displayCurrency?: string;
  exchangeRate?: number | null;
  exchangeRateAuto?: boolean;
  priceSource?: string;
  minPrice?: number | null;
  /** Cuenta de Mercado Pago que recibe el dinero (null = la principal). */
  mpAccount?: string | null;
};

export async function parsePricingSettings(
  body: Record<string, unknown>,
  role: string | null | undefined,
  partial: boolean
): Promise<{ data: PricingSettingsData } | { error: string }> {
  const isAdmin = role === "ADMIN";
  const data: PricingSettingsData = {};

  if (body.displayCurrency !== undefined || !partial) {
    const currency =
      typeof body.displayCurrency === "string" && body.displayCurrency.trim()
        ? body.displayCurrency.trim().toUpperCase()
        : "USD";
    data.displayCurrency = currency;
    const auto = isAdmin && currency === "MXN" && body.exchangeRateAuto === true;
    data.exchangeRateAuto = auto;
    if (currency === "USD") {
      data.exchangeRate = null;
    } else {
      let rate = Number(body.exchangeRate);
      if (auto) {
        try {
          rate = (await getUsdMxnRate()).rate;
        } catch {
          // Sin API: se queda el que escribió (si escribió uno).
        }
      }
      if (!Number.isFinite(rate) || rate <= 0) {
        return {
          error: auto
            ? "No se pudo obtener el tipo de cambio del día: escribe uno por ahora"
            : "Se requiere un tipo de cambio válido para usar una moneda distinta a USD",
        };
      }
      data.exchangeRate = Math.round(rate * 10000) / 10000;
    }
  }

  if (isAdmin) {
    if (body.priceSource !== undefined || !partial) data.priceSource = normalizePriceSource(body.priceSource);
    if (body.minPrice !== undefined || !partial) {
      if (body.minPrice === null || body.minPrice === "" || body.minPrice === undefined) {
        data.minPrice = null;
      } else {
        const min = Number(body.minPrice);
        if (!Number.isFinite(min) || min < 0 || min > 100000) return { error: "Precio mínimo inválido" };
        data.minPrice = min > 0 ? Math.round(min * 100) / 100 : null;
      }
    }
  }
  if (isAdmin && body.mpAccount !== undefined) {
    const key = normalizeMpAccount(body.mpAccount);
    // La principal siempre se puede elegir (es la de siempre); una extra solo si tiene token en Vercel.
    const stored = storedMpAccount(key);
    const ready = key && (stored === null || mpAccounts().some((account) => account.key === key && account.token));
    if (!ready) return { error: "Esa cuenta de Mercado Pago no está configurada en Vercel" };
    data.mpAccount = stored;
  }
  return { data };
}
