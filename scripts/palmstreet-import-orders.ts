/**
 * Export de órdenes de Palmstreet (Seller Hub → Orders → Export, .xlsx) → historial, teléfonos y
 * direcciones (lib/palmstreet/orderExport.ts). La extensión 0.10.0 lo hace sola; esto es para un
 * archivo bajado a mano.
 *
 *   npm run palmstreet:import-orders -- --file=/ruta/export.xlsx [--dry]
 *
 * Se puede correr las veces que sea: no duplica; actualiza estados y teléfonos.
 * El archivo trae teléfonos y direcciones de todos: NO va al repo.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import prisma from "@/lib/prisma";
import { importOrderExport, parseOrderExport } from "@/lib/palmstreet/orderExport";

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const dry = process.argv.includes("--dry");

async function main() {
  const file = arg("file");
  if (!file) throw new Error("Falta --file=/ruta/export.xlsx");
  const rows = parseOrderExport(readFileSync(file));
  const report = await importOrderExport(rows, { dry });
  console.log(dry ? "— PRUEBA: no se guardó nada —" : "— Guardado —");
  console.log(`Filas: ${report.rows} · órdenes: ${report.orders} · de ${report.from?.slice(0, 10)} a ${report.to?.slice(0, 10)}`);
  console.log(`Historial: ${report.created} nuevas · ${report.updated} cambiaron · ${report.unchanged} iguales`);
  console.log(`Compradores: ${report.buyers} (${report.newCustomers} clientes nuevos) · órdenes que también vimos en el live: ${report.matchedLive}`);
  console.log(`Teléfonos en su dirección de Palmstreet: ${report.phones.saved} nuevos · ${report.phones.changed} cambiaron · ${report.phones.same} iguales`);
  console.log(`Direcciones de Palmstreet creadas (no teníamos ninguna): ${report.snapshotsCreated}`);
  if (report.phoneConflicts.length) {
    console.log(`\nTeléfono guardado distinto al de Palmstreet (la guía usa el guardado) (${report.phoneConflicts.length}):\n  ${report.phoneConflicts.join("\n  ")}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
