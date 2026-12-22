/**
 * Quita los Berries de compras de ANTES de que arrancaran (dueño 2026-12-21: «no se deben tomar las compras pasadas, se
 * contarán a partir de hoy»). Al principio contaban las compras desde el 21 nov; ahora `PURCHASES_SINCE` es el 21 dic.
 * Borra las filas `purchase` (y sus `purchase_void`) de compras anteriores: no quedan en el estado de cuenta del cliente.
 * Lo demás (vincular, dirección, diario, lives) se queda. Se niega si alguien ya canjeó algo.
 *
 *   npx tsx --env-file=.env.local --tsconfig tsconfig.scripts.json scripts/berries-drop-old-purchases.ts [--dry]
 */
import { prisma } from "@/lib/prisma";
import { PURCHASES_SINCE, PURCHASE_HOLD_DAYS } from "@/lib/berries/rules";

const DRY = process.argv.includes("--dry");
const DAY_MS = 864e5;

/** Cuándo fue la compra: `meta.at`, o la fecha en que se liberan menos los días de espera. */
function saleAt(row: { meta: unknown; availableAt: Date }) {
  const at = (row.meta as { at?: unknown } | null)?.at;
  if (typeof at === "string" && !Number.isNaN(Date.parse(at))) return new Date(at);
  return new Date(row.availableAt.getTime() - PURCHASE_HOLD_DAYS * DAY_MS);
}

async function main() {
  const redeemed = await prisma.berryRedemption.count();
  if (redeemed > 0 && !process.argv.includes("--force")) {
    throw new Error(`Ya hay ${redeemed} canjes: revisar a mano antes de quitar Berries (o --force).`);
  }
  const rows = await prisma.berryEntry.findMany({
    where: { kind: { in: ["purchase", "purchase_void"] } },
    select: { id: true, customerId: true, kind: true, amount: true, sourceKey: true, meta: true, availableAt: true },
  });
  const oldSales = new Set(rows.filter((r) => r.kind === "purchase" && saleAt(r) < PURCHASES_SINCE).map((r) => r.sourceKey.slice(5)));
  const drop = rows.filter((r) =>
    r.kind === "purchase" ? oldSales.has(r.sourceKey.slice(5)) : oldSales.has(r.sourceKey.replace(/^void:/, "")),
  );
  const keep = rows.filter((r) => !drop.includes(r));
  const per = new Map<number, number>();
  for (const r of drop) per.set(r.customerId, (per.get(r.customerId) ?? 0) + r.amount);
  console.log(`Compras desde ${PURCHASES_SINCE.toISOString()}. Se quitan ${drop.length} filas (${[...per.values()].reduce((a, b) => a + b, 0)} ฿) de ${per.size} clientes; se quedan ${keep.length} de compras nuevas.`);
  for (const [customerId, amount] of per) console.log(`  cliente ${customerId}: −${amount} ฿`);
  if (DRY || drop.length === 0) {
    console.log(DRY ? "Simulación: no se cambió nada." : "Nada que quitar.");
    return;
  }
  const res = await prisma.berryEntry.deleteMany({ where: { id: { in: drop.map((r) => r.id) } } });
  console.log(`Listo: ${res.count} filas borradas.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
