/**
 * Envíos hechos por fuera de Ohara (Skydropx) → PastDelivery: sirven para saber la colonia de quien no la escribió
 * (lib/shipping/coloniaFinder.ts). Un renglón por envío: `nombre|C.P.|colonia`. Se puede repetir (no duplica).
 *   npm run shipping:import-deliveries -- --file=/ruta/envios.txt [--dry]
 * El archivo trae datos de clientes: NUNCA al repo.
 */
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

async function main() {
  const file = arg("file");
  if (!file) throw new Error("Falta --file=/ruta/envios.txt");
  const rows = readFileSync(file, "utf8")
    .split("\n")
    .map((line) => line.split("|").map((cell) => cell.trim()))
    .filter(([name, cp, colonia]) => name && /^\d{5}$/.test(cp ?? "") && colonia)
    .map(([recipientName, postalCode, colonia]) => ({ source: "skydropx", recipientName, postalCode, colonia }));
  console.log(`${rows.length} envíos en el archivo`);
  if (process.argv.includes("--dry")) return;
  const { count } = await prisma.pastDelivery.createMany({ data: rows, skipDuplicates: true });
  console.log(`${count} nuevos guardados`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
