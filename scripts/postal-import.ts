/**
 * Carga el Catálogo Nacional de Códigos Postales de Correos de México (SEPOMEX) en PostalSettlement.
 *
 *   1. Descarga: correosdemexico.gob.mx → Código Postal → «Descarga» (Todos, formato TXT) → CPdescarga.txt
 *   2. npm run postal:import -- --file=/ruta/CPdescarga.txt [--dry]
 *
 * El archivo NO va en el repo (su licencia no deja redistribuirlo). Reemplaza la tabla completa:
 * se puede volver a correr cuando Correos lo actualice. Viene en Latin-1, separado por «|».
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import prisma from "@/lib/prisma";

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const dry = process.argv.includes("--dry");

async function main() {
  const file = arg("file");
  if (!file) throw new Error("Falta --file=/ruta/CPdescarga.txt");
  const text = new TextDecoder("latin1").decode(readFileSync(file));
  const lines = text.split(/\r?\n/);
  const headerAt = lines.findIndex((l) => l.startsWith("d_codigo|"));
  if (headerAt < 0) throw new Error("No encontré el encabezado d_codigo|… (¿es el TXT de Correos?)");
  const header = lines[headerAt].split("|");
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`Falta la columna ${name}`);
    return i;
  };
  const C = {
    cp: col("d_codigo"),
    name: col("d_asenta"),
    kind: col("d_tipo_asenta"),
    municipality: col("D_mnpio"),
    state: col("d_estado"),
    city: col("d_ciudad"),
  };

  const rows: { postalCode: string; name: string; kind: string; municipality: string; state: string; city: string | null }[] = [];
  for (const line of lines.slice(headerAt + 1)) {
    if (!line.trim()) continue;
    const f = line.split("|");
    const postalCode = (f[C.cp] ?? "").trim();
    const name = (f[C.name] ?? "").replace(/\s+/g, " ").trim();
    if (!/^\d{5}$/.test(postalCode) || !name) continue;
    rows.push({
      postalCode,
      name,
      kind: (f[C.kind] ?? "").trim(),
      municipality: (f[C.municipality] ?? "").trim(),
      state: (f[C.state] ?? "").trim(),
      city: (f[C.city] ?? "").trim() || null,
    });
  }
  const cps = new Set(rows.map((r) => r.postalCode)).size;
  console.log(`Catálogo: ${rows.length} colonias en ${cps} códigos postales.`);
  // Candado: un archivo cortado o equivocado no reemplaza la tabla.
  if (rows.length < 100_000 || cps < 25_000) throw new Error("El archivo se ve incompleto: no toqué la tabla.");
  if (dry) return;

  await prisma.postalSettlement.deleteMany({});
  const BATCH = 5000;
  for (let i = 0; i < rows.length; i += BATCH) {
    await prisma.postalSettlement.createMany({ data: rows.slice(i, i + BATCH) });
    process.stdout.write(`\r${Math.min(i + BATCH, rows.length)} / ${rows.length}`);
  }
  console.log(`\nListo: ${await prisma.postalSettlement.count()} filas.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
