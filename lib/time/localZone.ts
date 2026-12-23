"use client";

import { SHOP_TZ, zoneOr } from "@/lib/time/shopZone";

/**
 * La zona de ESTA persona (la de su teléfono/compu). Lo personal se ve y se cuenta en su hora local
 * (`lib/time/shopZone.ts`). En el servidor no se sabe: ahí vale la de la tienda.
 */
export function browserTimeZone(): string {
  if (typeof window === "undefined") return SHOP_TZ;
  try {
    return zoneOr(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return SHOP_TZ;
  }
}

/** Encabezado para las rutas que cuentan días de la persona (diario de Berries, «Tus compras»). */
export const timeZoneHeaders = (): Record<string, string> => ({ "x-tz": browserTimeZone() });
