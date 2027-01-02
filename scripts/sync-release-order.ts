// Orden «más nuevas primero»: npm run sync:release-order [-- --dry-run]
import "dotenv/config";
import prisma from "../lib/prisma";
import { syncReleaseOrder } from "../lib/cards/releaseOrderSync";

(async () => {
  const dryRun = process.argv.includes("--dry-run");
  const { updated, error, order, newDates } = await syncReleaseOrder({ dryRun });
  if (error) console.log("Limitless no contestó, se usaron las fechas del archivo:", error);
  console.log(order.join(" → "));
  if (newDates.length) console.log("Fechas nuevas o distintas a las del archivo:", newDates.join(", "));
  console.log(dryRun ? "(solo se vio, no se guardó nada)" : `${updated} cartas actualizadas`);
  await prisma.$disconnect();
})();
