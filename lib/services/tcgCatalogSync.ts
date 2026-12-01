import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import {
  fetchOnePieceProducts,
  type TcgcsvProduct,
} from "./tcgcsv";

/**
 * Mirror local del catálogo de One Piece de TCGplayer (`TcgCatalogProduct`).
 *
 * Fuente: tcgcsv.com (ya no tenemos la API oficial). Se baja el catálogo
 * completo (~90 grupos) y se hace upsert en bloque. Las columnas de vínculo
 * (linkedCardId, linkedProductId, linkedAt, linkedById) NUNCA se tocan aquí.
 *
 * Este mirror alimenta el TCG Linker, la reconciliación de catálogo y la
 * detección de cartas nuevas del mercado US.
 */

const UPSERT_CHUNK = 500;
const PRODUCT_LINE_NAME = "One Piece Card Game";

export interface CatalogSyncOptions {
  /** Procesa solo los primeros N productos (pruebas). No marca removidos. */
  limit?: number;
  logger?: (message: string, meta?: Record<string, unknown>) => void;
  /** Por defecto lee TCG_CATALOG_DRY_RUN (dry-run salvo que valga "0"). */
  dryRun?: boolean;
}

export interface CatalogSyncResult {
  processed: number;
  removedCount: number;
  reportedTotal?: number | null;
  syncTimestamp: Date;
  dryRun: boolean;
  groupsFailed: { groupId: number; name: string; error: string }[];
}

export async function syncTcgCatalog(
  options: CatalogSyncOptions = {}
): Promise<CatalogSyncResult> {
  const logger = options.logger ?? (() => {});
  const syncTimestamp = new Date();
  const dryRun =
    options.dryRun ?? (process.env.TCG_CATALOG_DRY_RUN ?? "1") !== "0";

  logger("catalogSync:start", { limit: options.limit, dryRun });

  const snapshot = await fetchOnePieceProducts();

  // Un producto por productId (ON CONFLICT no admite dos veces la misma fila
  // en un mismo INSERT).
  const unique = Array.from(
    new Map(snapshot.products.map((p) => [p.productId, p])).values()
  );
  const products =
    typeof options.limit === "number" ? unique.slice(0, options.limit) : unique;

  logger("catalogSync:fetched", {
    products: products.length,
    groupsTotal: snapshot.groupsTotal,
    groupsFailed: snapshot.groupsFailed.length,
  });

  if (dryRun) {
    logger("catalogSync:preview", {
      sample: products.slice(0, 5).map((p) => ({
        productId: p.productId,
        name: p.name,
        number: getExtendedValue(p, "Number"),
        rarity: getExtendedValue(p, "Rarity"),
        isSealed: isSealedProduct(p),
        groupName: p.groupName,
      })),
    });
  } else {
    for (let i = 0; i < products.length; i += UPSERT_CHUNK) {
      await upsertProducts(products.slice(i, i + UPSERT_CHUNK), syncTimestamp);
      logger("catalogSync:saved", {
        processed: Math.min(i + UPSERT_CHUNK, products.length),
      });
    }
  }

  // Solo marcamos "removed" con un barrido COMPLETO: si faltó algún grupo o se
  // limitó la corrida, sus productos se marcarían como borrados por error.
  const isFullSweep =
    typeof options.limit !== "number" && snapshot.groupsFailed.length === 0;
  const removedCount =
    !dryRun && isFullSweep ? await markRemovedProducts(syncTimestamp) : 0;

  logger("catalogSync:finished", {
    processed: products.length,
    removedCount,
    dryRun,
  });

  return {
    processed: products.length,
    removedCount,
    reportedTotal: unique.length,
    syncTimestamp,
    dryRun,
    groupsFailed: snapshot.groupsFailed,
  };
}

async function upsertProducts(products: TcgcsvProduct[], syncTimestamp: Date) {
  const rows = products.map((product) => {
    const number = getExtendedValue(product, "Number");
    const cleanName = product.cleanName?.trim() || product.name?.trim() || null;
    return Prisma.sql`(
      ${product.productId}::int,
      ${product.name?.trim() || cleanName || `Product ${product.productId}`},
      ${cleanName},
      ${PRODUCT_LINE_NAME},
      ${product.url || `https://www.tcgplayer.com/product/${product.productId}`},
      ${product.imageUrl ?? null},
      ${JSON.stringify(product)}::jsonb,
      ${number ? number.toUpperCase().trim() : null},
      ${getExtendedValue(product, "CardType")},
      ${getExtendedValue(product, "Rarity")},
      ${isSealedProduct(product)},
      ${syncTimestamp},
      'active',
      ${syncTimestamp},
      ${syncTimestamp}
    )`;
  });

  await prisma.$executeRaw`
    INSERT INTO "TcgCatalogProduct" (
      "productId", "name", "cleanName", "productLineName", "url", "imageUrl",
      "metadata", "number", "cardType", "rarity", "isSealed", "lastSyncedAt",
      "productStatus", "createdAt", "updatedAt"
    )
    VALUES ${Prisma.join(rows)}
    ON CONFLICT ("productId") DO UPDATE SET
      "name" = EXCLUDED."name",
      "cleanName" = EXCLUDED."cleanName",
      "productLineName" = EXCLUDED."productLineName",
      "url" = EXCLUDED."url",
      "imageUrl" = EXCLUDED."imageUrl",
      "metadata" = EXCLUDED."metadata",
      "number" = EXCLUDED."number",
      "cardType" = EXCLUDED."cardType",
      "rarity" = EXCLUDED."rarity",
      "isSealed" = EXCLUDED."isSealed",
      "lastSyncedAt" = EXCLUDED."lastSyncedAt",
      "productStatus" = 'active',
      "updatedAt" = EXCLUDED."updatedAt"`;
}

async function markRemovedProducts(syncTimestamp: Date) {
  const result = await prisma.tcgCatalogProduct.updateMany({
    where: {
      productStatus: { not: "removed" },
      OR: [{ lastSyncedAt: { lt: syncTimestamp } }, { lastSyncedAt: null }],
    },
    data: { productStatus: "removed" },
  });
  return result.count;
}

export function getExtendedValue(
  product: Pick<TcgcsvProduct, "extendedData">,
  key: string
) {
  const entry = product.extendedData?.find((item) => item.name === key);
  if (entry?.value === null || entry?.value === undefined) return null;
  const value = String(entry.value).trim();
  return value.length ? value : null;
}

function isSealedProduct(product: TcgcsvProduct) {
  if (getExtendedValue(product, "CardType")) return false;
  const name = (product.name ?? product.cleanName ?? "").toLowerCase();
  const keywords = [
    "booster",
    "deck",
    "box",
    "pack",
    "case",
    "starter",
    "campaign",
    "release",
    "promo pack",
    "treasure",
  ];
  return keywords.some((keyword) => name.includes(keyword));
}
