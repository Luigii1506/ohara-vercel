import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { coloniaInputKey, type ColoniaCheckView, type ColoniaConfidence, type ColoniaEvidence, type ColoniaStatus } from "./coloniaEvidence";
import { addressPrint, olderOwnerAddresses, ownerAddressOf } from "./merge";

/**
 * Lo guardado de cada colonia que buscó Ohara (AddressColoniaCheck). Aparte de coloniaFinder.ts para que links.ts y
 * platformImport.ts puedan soltar una colonia automática sin importar el buscador.
 */

const PLATFORM = "palmstreet";

type Row = Prisma.AddressColoniaCheckGetPayload<object>;

export const checkView = (row: Row): ColoniaCheckView => ({
  status: row.status as ColoniaStatus,
  confidence: row.confidence as ColoniaConfidence,
  colonia: row.colonia,
  alternatives: row.alternatives,
  reason: row.reason,
  sources: Array.isArray(row.sources) ? (row.sources as unknown as ColoniaEvidence[]) : [],
  at: row.updatedAt.toISOString(),
});

export async function coloniaChecks(buyerKeys?: string[]) {
  const rows = await prisma.addressColoniaCheck
    .findMany({ where: { platform: PLATFORM, ...(buyerKeys ? { buyerKey: { in: buyerKeys } } : {}) } })
    .catch(() => [] as Row[]);
  return new Map(rows.map((row) => [row.buyerKey, row]));
}

/** Solo si sigue siendo la misma calle y C.P.: una ya puesta, si la guía de verdad usa esa colonia; una duda, si le sigue faltando. */
export function currentCheck(row: Row | undefined, destination: { address: { street: string; postalCode: string; colonia: string } | null; missing: string[] }): ColoniaCheckView | null {
  const address = destination.address;
  if (!row || !address || row.inputKey !== coloniaInputKey(address)) return null;
  const applied = row.status === "auto" || row.status === "accepted";
  if (applied ? row.colonia !== address.colonia : !destination.missing.includes("colonia")) return null;
  return checkView(row);
}

/**
 * El comprador cambió su dirección (en Palmstreet, en su link o en /envio): la que Ohara completó con la colonia se suelta
 * y vuelve a mandar lo suyo. Si el dueño la editó después, ya es del dueño y no se toca.
 */
export async function releaseColonia(buyerKey: string) {
  const check = await prisma.addressColoniaCheck.findUnique({ where: { platform_buyerKey: { platform: PLATFORM, buyerKey } } }).catch(() => null);
  if (!check?.appliedPrint || (check.status !== "auto" && check.status !== "accepted")) return false;
  const where = { platform_buyerKey: { platform: PLATFORM, buyerKey } };
  const row = await prisma.shippingAddress.findUnique({ where });
  if (row?.useAddress !== "owner" || addressPrint(ownerAddressOf(row.ownerAddress)) !== check.appliedPrint) return false;
  // Las que el dueño escribió antes se quedan (AddressDesk las enseña).
  const antes = olderOwnerAddresses(row.ownerAddress);
  await prisma.shippingAddress.update({
    where,
    data: { useAddress: null, useChosenPs: null, ownerAddress: antes.length ? ({ antes } as unknown as Prisma.InputJsonValue) : Prisma.DbNull },
  });
  return true;
}
