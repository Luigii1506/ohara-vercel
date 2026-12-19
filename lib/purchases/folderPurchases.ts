import { prisma } from "@/lib/prisma";
import { ensureCustomers, siblingKeys } from "@/lib/customers";
import { RESERVED_KEY_PREFIX } from "@/lib/lists/claims";

/**
 * /compras — lo que un cliente nos compró en las carpetas (dueño 2026-12-19).
 *
 * Un cliente = todas sus cuentas unidas en Clientes (`CustomerIdentity`): su
 * cuenta web (`u:`), los navegadores donde compró sin cuenta (`g:`) y su
 * usuario de Palmstreet (`ps:`). Se llega por:
 *  - su sesión (ve también precio y número de guía),
 *  - la llave de invitado de su navegador (lo mismo),
 *  - o escribiendo EXACTAMENTE su usuario (sin montos ni guía: lo puede escribir cualquiera).
 *    SOLO encuentra a quien NO tiene cuenta web (dueño 2026-12-19: «así protejo a mis usuarios»):
 *    si alguna de sus cuentas unidas es `u:`, responde igual que «no existe» y debe iniciar sesión.
 * Nunca sale contacto, dirección ni pagos de otros.
 */

export type PurchaseCard = {
  id: number;
  name: string;
  code: string;
  src: string;
  rarity: string | null;
  boughtAt: string;
  /** packed = empacada · shipped = enviada · paid = pagada, por preparar. */
  stage: "paid" | "packed" | "shipped";
  /** Solo para el dueño de la cuenta (no en búsqueda por usuario). */
  priceMxn?: number | null;
  priceUsd?: number | null;
  tracking?: string | null;
};

export type PurchaseFolder = {
  id: number;
  name: string;
  cards: PurchaseCard[];
  lastAt: string;
};

export type PurchasesResult = {
  /** Cómo se llama el cliente (su nombre en Clientes). */
  name: string | null;
  avatarUrl: string | null;
  /** private = su sesión o su navegador (con montos) · public = búsqueda por usuario. */
  view: "private" | "public";
  folders: PurchaseFolder[];
  totals: { cards: number; folders: number; shipped: number; packed: number; spentMxn: number | null; spentUsd: number | null };
};

const SELECT = {
  id: true,
  listId: true,
  closedAt: true,
  updatedAt: true,
  price: true,
  currency: true,
  list: { select: { id: true, name: true } },
  listCard: { select: { card: { select: { name: true, code: true, src: true, rarity: true } } } },
} as const;

/**
 * Los compradores de carpeta sin cliente todavía (Ventas los crea al abrirse):
 * se crean aquí también, para que la búsqueda por usuario los encuentre.
 */
async function ensureFolderBuyers() {
  const rows = await prisma.userListClaim.findMany({
    where: { status: "PAID", OR: [{ guestKey: null }, { NOT: { guestKey: { startsWith: RESERVED_KEY_PREFIX } } }] },
    distinct: ["userId", "guestKey"],
    select: { userId: true, guestKey: true, name: true, user: { select: { name: true, image: true } } },
  });
  const inputs = rows
    .filter((row) => row.userId !== null || row.guestKey)
    .map((row) => ({
      key: row.userId !== null ? `u:${row.userId}` : `g:${row.guestKey}`,
      label: row.name || row.user?.name || "Cliente",
      avatarUrl: row.user?.image ?? null,
    }));
  const known = new Set(
    (await prisma.customerIdentity.findMany({ where: { key: { in: inputs.map((i) => i.key) } }, select: { key: true } })).map(
      (row) => row.key
    )
  );
  const missing = inputs.filter((input) => !known.has(input.key));
  if (missing.length) await ensureCustomers(missing);
}

const normName = (value: string) => value.trim().replace(/^@+/, "").trim();

/** Todas las llaves del cliente de esta(s) cuenta(s). */
async function keysOf(seed: string[]): Promise<{ keys: string[]; customerIds: number[] }> {
  const siblings = await siblingKeys(seed);
  const keys = Array.from(new Set(Array.from(siblings.values()).flat()));
  const ids = await prisma.customerIdentity.findMany({ where: { key: { in: keys } }, select: { customerId: true } });
  return { keys, customerIds: Array.from(new Set(ids.map((row) => row.customerId))) };
}

/**
 * Llaves de quien tiene EXACTAMENTE ese usuario (sin importar mayúsculas ni la @).
 * Primero el de Palmstreet (único); si no hay, el nombre del cliente o de una de sus cuentas.
 */
async function keysForUsername(raw: string) {
  const name = normName(raw);
  if (name.length < 2 || name.length > 60) return null;
  await ensureFolderBuyers();
  const byLabel = await prisma.customerIdentity.findMany({
    where: { label: { equals: name, mode: "insensitive" } },
    select: { key: true, customerId: true },
  });
  const ps = byLabel.filter((row) => row.key.startsWith("ps:"));
  let customerIds = Array.from(new Set((ps.length ? ps : byLabel).map((row) => row.customerId)));
  if (!customerIds.length) {
    const customers = await prisma.customer.findMany({
      where: { name: { equals: name, mode: "insensitive" }, mergedIntoId: null },
      select: { id: true },
    });
    customerIds = customers.map((row) => row.id);
  }
  if (!customerIds.length) return null;
  const all = await prisma.customerIdentity.findMany({ where: { customerId: { in: customerIds } }, select: { key: true } });
  // Con cuenta web no se busca: lo ve iniciando sesión (nadie más ve sus compras).
  if (all.some((row) => row.key.startsWith("u:"))) return null;
  return { keys: all.map((row) => row.key), customerIds };
}

async function loadPurchases(keys: string[], customerIds: number[], view: "private" | "public"): Promise<PurchasesResult> {
  const userIds = keys.filter((k) => k.startsWith("u:")).map((k) => Number(k.slice(2))).filter((n) => Number.isInteger(n));
  const guestKeys = keys.filter((k) => k.startsWith("g:")).map((k) => k.slice(2)).filter((k) => !k.startsWith(RESERVED_KEY_PREFIX));
  const or = [
    ...(userIds.length ? [{ userId: { in: userIds } }] : []),
    ...(guestKeys.length ? [{ guestKey: { in: guestKeys } }] : []),
  ];

  const customer = customerIds.length
    ? await prisma.customer.findFirst({
        where: { id: { in: customerIds } },
        orderBy: { id: "asc" },
        select: { name: true, avatarUrl: true },
      })
    : null;

  const claims = or.length
    ? await prisma.userListClaim.findMany({
        where: { status: "PAID", OR: or },
        orderBy: [{ closedAt: "desc" }, { id: "desc" }],
        take: 2000,
        select: SELECT,
      })
    : [];

  const saleKeys = claims.map((claim) => `folder:${claim.id}`);
  const [fulfillment, checkouts] = await Promise.all([
    saleKeys.length
      ? prisma.saleFulfillment.findMany({ where: { saleKey: { in: saleKeys } } })
      : Promise.resolve([]),
    view === "private" && claims.length
      ? prisma.userListCheckout.findMany({
          where: { status: "PAID", claimIds: { hasSome: claims.map((c) => c.id) } },
          select: { items: true },
        })
      : Promise.resolve([]),
  ]);
  const stateOf = new Map(fulfillment.map((row) => [row.saleKey, row]));
  const paidMxn = new Map<number, number>();
  for (const row of checkouts) {
    for (const item of (row.items as { claimId?: number; mxn?: unknown }[]) ?? []) {
      const mxn = Number(item?.mxn);
      if (item?.claimId && Number.isFinite(mxn)) paidMxn.set(item.claimId, mxn);
    }
  }

  const folders = new Map<number, PurchaseFolder>();
  let shipped = 0;
  let packed = 0;
  let spent = 0;
  let spentUsd = 0;
  for (const claim of claims) {
    const card = claim.listCard?.card;
    if (!card) continue;
    const f = stateOf.get(`folder:${claim.id}`);
    const stage: PurchaseCard["stage"] = f?.shippedAt ? "shipped" : f?.packedAt ? "packed" : "paid";
    if (stage === "shipped") shipped += 1;
    else if (stage === "packed") packed += 1;
    const at = (claim.closedAt ?? claim.updatedAt).toISOString();
    const item: PurchaseCard = { id: claim.id, name: card.name, code: card.code, src: card.src, rarity: card.rarity ?? null, boughtAt: at, stage };
    if (view === "private") {
      const mxn = paidMxn.get(claim.id) ?? (claim.currency?.toUpperCase() === "MXN" && claim.price ? Number(claim.price) : null);
      item.priceMxn = mxn;
      item.priceUsd = mxn === null && claim.price && claim.currency?.toUpperCase() !== "MXN" ? Number(claim.price) : null;
      item.tracking = f?.shippedAt ? f.trackingNumber ?? null : null;
      if (mxn !== null) spent += mxn;
      else if (item.priceUsd) spentUsd += item.priceUsd;
    }
    const folder = folders.get(claim.list.id) ?? { id: claim.list.id, name: claim.list.name, cards: [], lastAt: at };
    folder.cards.push(item);
    if (at > folder.lastAt) folder.lastAt = at;
    folders.set(claim.list.id, folder);
  }

  const list = Array.from(folders.values()).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  const cards = list.reduce((sum, folder) => sum + folder.cards.length, 0);
  return {
    name: customer?.name ?? null,
    avatarUrl: customer?.avatarUrl ?? null,
    view,
    folders: list,
    totals: { cards, folders: list.length, shipped, packed, spentMxn: view === "private" ? Math.round(spent * 100) / 100 : null,
      spentUsd: view === "private" ? Math.round(spentUsd * 100) / 100 : null,
    },
  };
}

/** Con sesión y/o la llave de invitado de este navegador: todas las cuentas unidas, con montos. */
export async function purchasesForViewer(viewer: { userId: number | null; guestKey: string | null }) {
  const seed = [
    ...(viewer.userId !== null ? [`u:${viewer.userId}`] : []),
    ...(viewer.guestKey ? [`g:${viewer.guestKey}`] : []),
  ];
  if (!seed.length) return null;
  const { keys, customerIds } = await keysOf(seed);
  return loadPurchases(Array.from(new Set([...seed, ...keys])), customerIds, "private");
}

/** Escribiendo su usuario exacto: cartas, carpeta, fecha y estado (sin montos ni guía). */
export async function purchasesForUsername(username: string) {
  const found = await keysForUsername(username);
  if (!found) return null;
  return loadPurchases(found.keys, found.customerIds, "public");
}
