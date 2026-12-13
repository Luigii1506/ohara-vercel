import prisma from "@/lib/prisma";

/**
 * Stock de los productos de la tienda en Palmstreet (lista de Listings del
 * portal del vendedor). Lo lee la extensión con la sesión de la página (solo
 * lectura, cada pocos minutos) y aquí se guarda tal cual. Se usa para avisar
 * cuando la cantidad en Palmstreet no cuadra con el pool de mystery.
 */

export type ProductStockInput = {
  productId?: unknown;
  groupId?: unknown;
  title?: unknown;
  quantity?: unknown;
  availability?: unknown;
  visibility?: unknown;
  priceCents?: unknown;
};

export type ProductStockBody = { complete?: unknown; products?: unknown };

const ID_RE = /^[A-Za-z0-9_-]{1,120}$/;
const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim().slice(0, max) : null);
const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

/** Guarda una lectura. Si vino completa, borra los productos que ya no aparecen. */
export async function saveProductStock(platform: string, body: ProductStockBody) {
  const raw = Array.isArray(body?.products) ? (body.products as ProductStockInput[]).slice(0, 2000) : [];
  const now = new Date();
  const rows = new Map<string, { productId: string; groupId: string | null; title: string; quantity: number; availability: string | null; visibility: string | null; priceCents: number | null }>();
  for (const p of raw) {
    const productId = typeof p?.productId === "string" && ID_RE.test(p.productId) ? p.productId : null;
    const quantity = int(p?.quantity);
    if (!productId || quantity === null || quantity < 0) continue;
    rows.set(productId, {
      productId,
      groupId: typeof p.groupId === "string" && ID_RE.test(p.groupId) ? p.groupId : null,
      title: str(p.title, 200) ?? "(sin nombre)",
      quantity: Math.min(quantity, 10_000_000),
      availability: str(p.availability, 30),
      visibility: str(p.visibility, 30),
      priceCents: int(p.priceCents),
    });
  }
  // Una lectura vacía casi seguro es un error de la API: no borrar nada.
  if (!rows.size) return { saved: 0, removed: 0 };

  await prisma.$transaction(
    Array.from(rows.values()).map((row) =>
      prisma.platformProductStock.upsert({
        where: { platform_productId: { platform, productId: row.productId } },
        create: { platform, ...row, seenAt: now },
        update: { ...row, seenAt: now },
      })
    )
  );
  let removed = 0;
  if (body.complete === true) {
    removed = (await prisma.platformProductStock.deleteMany({ where: { platform, seenAt: { lt: now } } })).count;
  }
  return { saved: rows.size, removed };
}

export const listProductStock = (platform: string) =>
  prisma.platformProductStock.findMany({ where: { platform }, orderBy: { title: "asc" } });
