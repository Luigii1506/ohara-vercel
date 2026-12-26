import { isPurchase } from "@/lib/sales/packing";
import prisma from "@/lib/prisma";
import { loadSales } from "@/lib/sales/center";
import { getVipMatcher } from "@/lib/live-stream/vips";
import { palmstreetAccounts, syncPurchaseBerries } from "./index";
import { PURCHASES_SINCE } from "./rules";

/**
 * Compras → Berries sin esperar a que el cliente abra /perfil (dueño 2026-12-22: belze_deuz compró 5 veces en el live y
 * Saldos solo tenía 2, porque las compras se registraban al abrir su perfil). Lo corre el cron cada 5 min:
 *   1. quién compró en los últimos días (live, Mystery, carpetas);
 *   2. de ellos, los que tienen cuenta en la web (los únicos que ven Berries, como en /perfil);
 *   3. a cada uno, EXACTAMENTE lo mismo que hace /perfil: todas sus compras (`loadSales` de ese cliente) → `syncPurchaseBerries`.
 * Idempotente por `sourceKey`: correrlo dos veces (o abrir el perfil a la vez) nunca da dos veces lo mismo.
 */

/** Días hacia atrás para encontrar compras nuevas (con margen por si el cron no corrió un rato). */
const RECENT_DAYS = 3;

export async function syncRecentPurchaseBerries(options: { dryRun?: boolean } = {}) {
  const { sales } = await loadSales(RECENT_DAYS, { includeShipping: false });
  // Compras que cuentan, por cliente (la llave de su Berry es `sale:<key>`).
  const recentKeys = new Map<number, string[]>();
  for (const sale of sales) {
    if (!isPurchase(sale) || !sale.buyerKey.startsWith("c:")) continue;
    if (new Date(sale.at) < PURCHASES_SINCE || sale.flag === "no_card") continue;
    // Regalos del live ($0) nunca llevan Berry: no hacen falta revisarlos cada vez.
    if (!(sale.amountMxn || sale.amountUsd)) continue;
    const id = Number(sale.buyerKey.slice(2));
    if (!Number.isInteger(id) || id <= 0) continue;
    recentKeys.set(id, [...(recentKeys.get(id) ?? []), `sale:${sale.key}`]);
  }
  // Solo quien tiene alguna compra SIN su Berry (lo demás ya está; las canceladas las ve /perfil al abrirlo).
  const done = new Set(
    (
      await prisma.berryEntry.findMany({
        where: { sourceKey: { in: Array.from(recentKeys.values()).flat() } },
        select: { sourceKey: true },
      })
    ).map((row) => row.sourceKey)
  );
  const buyerIds = new Set<number>();
  recentKeys.forEach((keys, id) => {
    if (keys.some((key) => !done.has(key))) buyerIds.add(id);
  });
  if (!buyerIds.size) return { buyers: 0, customers: 0, added: 0, berries: 0, people: [] as { customerId: number; added: number; berries: number }[] };

  const customers = await prisma.customer.findMany({
    where: { id: { in: Array.from(buyerIds) }, mergedIntoId: null, identities: { some: { key: { startsWith: "u:" } } } },
    select: { id: true, identities: { select: { key: true, label: true } } },
  });
  const vipMatcher = await getVipMatcher();

  const people: { customerId: number; added: number; berries: number }[] = [];
  let added = 0;
  let berries = 0;
  for (const customer of customers) {
    try {
      const ps = palmstreetAccounts(customer.identities);
      const vip = ps.userIds.some((userId) => vipMatcher({ userId })) || ps.names.some((username) => vipMatcher({ username }));
      const mine = await loadSales(null, { customerId: customer.id, includeShipping: false }).then((r) =>
        r.sales.filter(isPurchase)
      );
      const result = await syncPurchaseBerries(customer.id, mine, vip, options);
      if (result.added || result.berries) people.push({ customerId: customer.id, ...result });
      added += result.added;
      berries += result.berries;
    } catch (error) {
      console.error("[berries] compras de", customer.id, error);
    }
  }
  return { buyers: buyerIds.size, customers: customers.length, added, berries, people };
}
