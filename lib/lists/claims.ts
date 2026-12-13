import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { CheckoutQuote, CheckoutSettings, CheckoutSummary } from "@/lib/lists/checkoutTypes";

/**
 * Apartados de una carpeta de venta (se comparte en el stream).
 *
 * - El primero que aparta se queda con la carta (ACTIVE); los demás quedan en
 *   espera (WAITING) por orden de llegada. Si se libera o la cancela quien la
 *   apartó, sube el siguiente en espera.
 * - Una carta con `quantity` N admite N apartados a la vez.
 * - No vence: el dueño la marca pagada (PAID → la carta queda vendida) o la
 *   libera (RELEASED). Quien apartó puede cancelarla (CANCELLED).
 * - Sin cuenta: el navegador guarda una llave aleatoria y aquí solo vive su
 *   sha256 (`guestKey`). Con esa llave ve y cancela lo suyo, aunque refresque;
 *   el link personal (?apartados=<llave>) la recupera en otro dispositivo.
 * - Con cuenta: por `userId` (y también lo que apartó antes como invitado en
 *   ese navegador).
 * - Reserva del dueño (p. ej. cartas del pool de Mystery Pack): un apartado
 *   ACTIVE con `guestKey` que empieza con `reserved:` (no es un sha256, así que
 *   ningún navegador lo puede reclamar ni pagar). Mientras exista, nadie más la
 *   aparta ni se anota en la espera. El dueño la libera o la marca pagada.
 */

export const CLAIM_STATUSES = ["ACTIVE", "WAITING", "PAID", "CANCELLED", "RELEASED"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];
/** Estados que ocupan la carta (cuentan contra la cantidad). */
const HOLDING: ClaimStatus[] = ["ACTIVE", "PAID"];
/** Estados abiertos (el comprador todavía la quiere y no ha pagado). */
const OPEN: ClaimStatus[] = ["ACTIVE", "WAITING"];

export const CLAIM_NAME_MAX = 40;

/** `guestKey` de las reservas del dueño (ver arriba). */
export const RESERVED_KEY_PREFIX = "reserved:";
export const isReservedKey = (key: string | null | undefined) => !!key && key.startsWith(RESERVED_KEY_PREFIX);
export const CLAIM_CONTACT_MAX = 80;

export class ClaimError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export type ClaimViewer = { userId: number | null; guestKey: string | null };

/** Llave del navegador → hash guardado. null si no viene o no tiene forma de llave. */
export function hashGuestKey(raw: string | null | undefined): string | null {
  const key = raw?.trim();
  if (!key || !/^[A-Za-z0-9_-]{20,100}$/.test(key)) return null;
  return createHash("sha256").update(key).digest("hex");
}

const isMine = (claim: { userId: number | null; guestKey: string | null }, viewer: ClaimViewer) =>
  (viewer.userId !== null && claim.userId === viewer.userId) ||
  (viewer.guestKey !== null && claim.guestKey === viewer.guestKey);

const viewerWhere = (viewer: ClaimViewer): Prisma.UserListClaimWhereInput | null => {
  const or: Prisma.UserListClaimWhereInput[] = [];
  if (viewer.userId !== null) or.push({ userId: viewer.userId });
  if (viewer.guestKey) or.push({ guestKey: viewer.guestKey });
  return or.length ? { OR: or } : null;
};

const toNumber = (value: Prisma.Decimal | number | string | null | undefined) => {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** Precio que ve el público: precio propio, si no Listed Median, si no Market Price. */
export function priceOf(listCard: {
  customPrice: Prisma.Decimal | null;
  customCurrency: string | null;
  card: { midPrice: Prisma.Decimal | null; marketPrice: Prisma.Decimal | null; priceCurrency: string | null };
}) {
  const custom = toNumber(listCard.customPrice);
  if (custom !== null) return { price: custom, currency: listCard.customCurrency || "USD" };
  const tcg = toNumber(listCard.card.midPrice) ?? toNumber(listCard.card.marketPrice);
  return { price: tcg, currency: listCard.card.priceCurrency || "USD" };
}

const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

// ─── Vista (público / dueño) ──────────────────────────────────────────────

type ClaimRow = Prisma.UserListClaimGetPayload<{
  include: {
    listCard: {
      select: {
        id: true;
        page: true;
        row: true;
        column: true;
        quantity: true;
        isSold: true;
        customPrice: true;
        customCurrency: true;
        card: {
          select: { id: true; name: true; code: true; src: true; midPrice: true; marketPrice: true; priceCurrency: true };
        };
      };
    };
  };
}>;

export type ClaimCardState = {
  /** Unidades ocupadas (apartadas + pagadas). */
  held: number;
  quantity: number;
  /** Nombres de quienes la tienen apartada. */
  names: string[];
  waiting: number;
  /** Reservada por el dueño (Mystery Pack…): no se puede apartar ni esperar. */
  reserved?: boolean;
  /** Lo del que mira: su estado y, en espera, su lugar. */
  mine?: { id: number; status: ClaimStatus; position: number | null };
};

export type ClaimItem = {
  id: number;
  listCardId: number;
  status: ClaimStatus;
  /** En espera: su lugar en la fila de esa carta (1 = el siguiente). */
  position: number | null;
  name: string;
  price: number | null;
  currency: string | null;
  createdAt: string;
  card: { id: number; name: string; code: string; src: string; page: number | null; row: number | null; column: number | null };
};

export type ClaimBuyer = {
  key: string;
  name: string;
  contact: string | null;
  isGuest: boolean;
  claims: (ClaimItem & { contact: string | null })[];
  /** Por cobrar (apartadas). */
  activeCount: number;
  /** Último cobro (link de pago) de este comprador. Lo agrega lib/lists/checkout.ts. */
  checkout?: CheckoutSummary | null;
  activeTotal: number;
  waitingCount: number;
  paidCount: number;
  paidTotal: number;
};

export type ClaimsView = {
  enabled: boolean;
  guestLimit: number | null;
  isOwner: boolean;
  cards: Record<number, ClaimCardState>;
  mine: ClaimItem[];
  /** Mi link de pago pendiente (o el último pagado). Lo agrega lib/lists/checkout.ts. */
  myCheckout?: CheckoutSummary | null;
  /** Lo que llevo apartado en pesos (carrito). Lo agrega lib/lists/checkout.ts. */
  myQuote?: CheckoutQuote | null;
  /** Solo el dueño. */
  buyers?: ClaimBuyer[];
  checkoutSettings?: CheckoutSettings;
  summary?: { active: number; waiting: number; paid: number; activeTotal: number; paidTotal: number; buyers: number };
};

/**
 * Precio del apartado: el de cuando se apartó (no cambia si TCGplayer sube o
 * baja). Si en ese momento la carta no tenía precio, el actual.
 */
const claimPrice = (row: ClaimRow) => {
  const saved = toNumber(row.price);
  if (saved !== null) return { price: saved, currency: row.currency };
  return priceOf(row.listCard);
};

const toItem = (row: ClaimRow, position: number | null): ClaimItem => ({
  id: row.id,
  listCardId: row.listCardId,
  status: row.status as ClaimStatus,
  position,
  name: row.name,
  ...claimPrice(row),
  createdAt: row.createdAt.toISOString(),
  card: {
    id: row.listCard.card.id,
    name: row.listCard.card.name,
    code: row.listCard.card.code,
    src: row.listCard.card.src,
    page: row.listCard.page,
    row: row.listCard.row,
    column: row.listCard.column,
  },
});

/**
 * Apartados: solo en carpetas de un ADMIN (las ventas del stream de Ohara).
 * Una carpeta de otro usuario —aunque sea copia importada de una de Ohara— no
 * puede prenderlos, ni recibir apartados, ni mostrar el panel.
 */
export const CLAIMS_ADMIN_ONLY = "Los apartados solo están disponibles en carpetas de Ohara";
export const claimsAllowedFor = (ownerRole: string | null | undefined) => ownerRole === "ADMIN";

export async function getClaimsView(
  list: { id: number; claimsEnabled: boolean; claimGuestLimit: number | null },
  viewer: ClaimViewer,
  isOwner: boolean
): Promise<ClaimsView> {
  const rows: ClaimRow[] = await prisma.userListClaim.findMany({
    where: {
      listId: list.id,
      status: { in: ["ACTIVE", "WAITING", "PAID"] },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      listCard: {
        select: {
          id: true,
          page: true,
          row: true,
          column: true,
          quantity: true,
          isSold: true,
          customPrice: true,
          customCurrency: true,
          card: {
            select: { id: true, name: true, code: true, src: true, midPrice: true, marketPrice: true, priceCurrency: true },
          },
        },
      },
    },
  });

  // Lugar en la espera de cada carta (por orden de llegada).
  const waitingRank = new Map<number, number>();
  const waitingSeen = new Map<number, number>();
  for (const row of rows) {
    if (row.status !== "WAITING") continue;
    const n = (waitingSeen.get(row.listCardId) ?? 0) + 1;
    waitingSeen.set(row.listCardId, n);
    waitingRank.set(row.id, n);
  }

  const cards: Record<number, ClaimCardState> = {};
  const mine: ClaimItem[] = [];
  for (const row of rows) {
    const state = (cards[row.listCardId] ??= {
      held: 0,
      quantity: Math.max(1, row.listCard.quantity),
      names: [],
      waiting: 0,
    });
    if (row.status === "ACTIVE" || row.status === "PAID") state.held += 1;
    if (row.status === "ACTIVE") state.names.push(row.name);
    if (row.status === "ACTIVE" && isReservedKey(row.guestKey)) state.reserved = true;
    if (row.status === "WAITING") state.waiting += 1;
    if (isMine(row, viewer)) {
      const position = waitingRank.get(row.id) ?? null;
      // Si tiene varias en la misma carta, gana la mejor (apartada > pagada > espera).
      if (!state.mine || state.mine.status === "WAITING") {
        state.mine = { id: row.id, status: row.status as ClaimStatus, position };
      }
      mine.push(toItem(row, position));
    }
  }

  const view: ClaimsView = {
    enabled: list.claimsEnabled,
    guestLimit: list.claimGuestLimit,
    isOwner,
    cards,
    mine,
  };

  if (isOwner) {
    const buyers = new Map<string, ClaimBuyer>();
    for (const row of rows) {
      const key = row.userId !== null ? `u:${row.userId}` : `g:${row.guestKey ?? `claim-${row.id}`}`;
      const buyer =
        buyers.get(key) ??
        ({
          key,
          name: row.name,
          contact: null,
          isGuest: row.userId === null,
          claims: [],
          activeCount: 0,
          activeTotal: 0,
          waitingCount: 0,
          paidCount: 0,
          paidTotal: 0,
        } satisfies ClaimBuyer);
      buyers.set(key, buyer);
      // El nombre / contacto más reciente que usó.
      buyer.name = row.name;
      if (row.contact) buyer.contact = row.contact;
      const price = claimPrice(row).price ?? 0;
      if (row.status === "ACTIVE") {
        buyer.activeCount += 1;
        buyer.activeTotal += price;
      } else if (row.status === "WAITING") buyer.waitingCount += 1;
      else if (row.status === "PAID") {
        buyer.paidCount += 1;
        buyer.paidTotal += price;
      }
      buyer.claims.push({ ...toItem(row, waitingRank.get(row.id) ?? null), contact: row.contact });
    }
    const list = Array.from(buyers.values()).sort(
      (a, b) => b.activeCount - a.activeCount || b.activeTotal - a.activeTotal || a.name.localeCompare(b.name)
    );
    view.buyers = list;
    view.summary = {
      active: rows.filter((r) => r.status === "ACTIVE").length,
      waiting: rows.filter((r) => r.status === "WAITING").length,
      paid: rows.filter((r) => r.status === "PAID").length,
      activeTotal: list.reduce((sum, b) => sum + b.activeTotal, 0),
      paidTotal: list.reduce((sum, b) => sum + b.paidTotal, 0),
      buyers: list.filter((b) => b.activeCount + b.waitingCount > 0).length,
    };
  }
  return view;
}

// ─── Apartar ──────────────────────────────────────────────────────────────

type Tx = Prisma.TransactionClient;

/** Bloquea la carta hasta el final de la transacción (dos apartados a la vez se forman). */
const lockListCard = (tx: Tx, listCardId: number) =>
  tx.$queryRaw`SELECT id FROM "UserListCard" WHERE id = ${listCardId} FOR UPDATE`;

/**
 * Un link de pago cubre apartados exactos: si alguno se libera o se cancela,
 * el link pendiente ya no sirve (el dueño genera otro).
 */
async function voidPendingCheckouts(tx: Tx, listId: number, claimIds: number[], note: string) {
  if (!claimIds.length) return;
  await tx.userListCheckout.updateMany({
    where: { listId, status: "PENDING", claimIds: { hasSome: claimIds } },
    data: { status: "CANCELLED", note },
  });
}

/** Mientras haya lugar, sube a los que esperan (el más antiguo primero). */
async function promoteWaiting(tx: Tx, listCardId: number) {
  const card = await tx.userListCard.findUnique({ where: { id: listCardId }, select: { quantity: true, isSold: true } });
  if (!card || card.isSold) return;
  const held = await tx.userListClaim.count({ where: { listCardId, status: { in: HOLDING } } });
  const free = Math.max(1, card.quantity) - held;
  if (free <= 0) return;
  const next = await tx.userListClaim.findMany({
    where: { listCardId, status: "WAITING" },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: free,
    select: { id: true },
  });
  if (!next.length) return;
  await tx.userListClaim.updateMany({
    where: { id: { in: next.map((c) => c.id) } },
    data: { status: "ACTIVE", activatedAt: new Date() },
  });
}

export async function createClaim(
  list: { id: number; claimsEnabled: boolean; claimGuestLimit: number | null },
  listCardId: number,
  viewer: ClaimViewer,
  input: { name: unknown; contact: unknown }
) {
  if (!list.claimsEnabled) throw new ClaimError("Esta carpeta no está aceptando apartados", 403);
  if (viewer.userId === null && !viewer.guestKey) throw new ClaimError("Falta la llave del navegador: recarga la página", 400);
  const name = clean(input.name, CLAIM_NAME_MAX);
  if (!name) throw new ClaimError("Escribe tu nombre para apartar", 400);
  const contact = clean(input.contact, CLAIM_CONTACT_MAX) || null;
  const who = viewerWhere(viewer)!;

  // Validaciones sin candado (fallan rápido sin hacer fila detrás de la carta).
  const [listCard, already, guestOpen, reservation] = await Promise.all([
    prisma.userListCard.findFirst({
      where: { id: listCardId, listId: list.id },
      select: {
        id: true,
        isSold: true,
        isMissing: true,
        customPrice: true,
        customCurrency: true,
        card: { select: { midPrice: true, marketPrice: true, priceCurrency: true } },
      },
    }),
    prisma.userListClaim.findFirst({
      where: { listCardId, status: { in: OPEN }, ...who },
      select: { status: true },
    }),
    viewer.userId === null && list.claimGuestLimit !== null
      ? prisma.userListClaim.count({ where: { listId: list.id, guestKey: viewer.guestKey, status: { in: OPEN } } })
      : Promise.resolve(0),
    prisma.userListClaim.findFirst({
      where: { listCardId, status: "ACTIVE", guestKey: { startsWith: RESERVED_KEY_PREFIX } },
      select: { name: true },
    }),
  ]);
  if (!listCard) throw new ClaimError("Esa carta ya no está en la carpeta", 404);
  if (reservation) throw new ClaimError(`Esta carta está reservada para ${reservation.name}`, 409);
  if (listCard.isSold) throw new ClaimError("Esa carta ya se vendió", 409);
  if (listCard.isMissing) throw new ClaimError("Esa carta no está disponible", 409);
  if (already) {
    throw new ClaimError(already.status === "ACTIVE" ? "Ya la tienes apartada" : "Ya estás en la lista de espera", 409);
  }
  if (viewer.userId === null && list.claimGuestLimit !== null && guestOpen >= list.claimGuestLimit) {
    throw new ClaimError(
      `Sin cuenta puedes apartar hasta ${list.claimGuestLimit} cartas. Inicia sesión para apartar más.`,
      429
    );
  }
  const { price, currency } = priceOf(listCard);

  // Con la carta bloqueada: 3 viajes a la base (bloquear+leer, contar, crear).
  // Si llegan muchos a la vez se forman en orden; el primero se la queda.
  return prisma.$transaction(
    async (tx) => {
      const [locked] = await tx.$queryRaw<{ quantity: number; isSold: boolean }[]>`
        SELECT quantity, "isSold" FROM "UserListCard" WHERE id = ${listCardId} AND "listId" = ${list.id} FOR UPDATE`;
      if (!locked) throw new ClaimError("Esa carta ya no está en la carpeta", 404);
      if (locked.isSold) throw new ClaimError("Esa carta ya se vendió", 409);
      const [counts] = await tx.$queryRaw<{ held: number; mine: number; reserved: number }[]>`
        SELECT
          COUNT(*) FILTER (WHERE status IN ('ACTIVE', 'PAID'))::int AS held,
          COUNT(*) FILTER (WHERE status = 'ACTIVE' AND "guestKey" LIKE 'reserved:%')::int AS reserved,
          COUNT(*) FILTER (
            WHERE status IN ('ACTIVE', 'WAITING')
              AND (("userId" IS NOT NULL AND "userId" = ${viewer.userId}) OR ("guestKey" IS NOT NULL AND "guestKey" = ${viewer.guestKey}))
          )::int AS mine
        FROM "UserListClaim" WHERE "listCardId" = ${listCardId}`;
      // Doble toque: el primero ya la apartó.
      if (counts.mine > 0) throw new ClaimError("Ya la tienes apartada", 409);
      if (counts.reserved > 0) throw new ClaimError("Esta carta está reservada", 409);
      const status: ClaimStatus = counts.held < Math.max(1, locked.quantity) ? "ACTIVE" : "WAITING";
      return tx.userListClaim.create({
        data: {
          listId: list.id,
          listCardId,
          userId: viewer.userId,
          // Con cuenta también se guarda la llave: si cierra sesión lo sigue viendo en ese navegador.
          guestKey: viewer.guestKey,
          name,
          contact,
          status,
          price: price === null ? null : new Prisma.Decimal(price),
          currency,
          activatedAt: status === "ACTIVE" ? new Date() : null,
        },
        select: { id: true, status: true },
      });
    },
    { maxWait: 20_000, timeout: 20_000 }
  );
}

// ─── Cancelar (quien apartó) ──────────────────────────────────────────────

export async function cancelClaim(listId: number, claimId: number, viewer: ClaimViewer) {
  return prisma.$transaction(async (tx) => {
    const claim = await tx.userListClaim.findFirst({ where: { id: claimId, listId } });
    if (!claim || !isMine(claim, viewer)) throw new ClaimError("Ese apartado no es tuyo", 404);
    if (!OPEN.includes(claim.status as ClaimStatus)) throw new ClaimError("Ese apartado ya no se puede cancelar", 409);
    await lockListCard(tx, claim.listCardId);
    await tx.userListClaim.update({ where: { id: claim.id }, data: { status: "CANCELLED", closedAt: new Date() } });
    await voidPendingCheckouts(tx, listId, [claim.id], "El comprador quitó una carta");
    if (claim.status === "ACTIVE") await promoteWaiting(tx, claim.listCardId);
    return { id: claim.id, status: "CANCELLED" as const };
  }, { maxWait: 20_000, timeout: 20_000 });
}

// ─── Acciones del dueño ───────────────────────────────────────────────────

export const OWNER_CLAIM_OPS = ["paid", "unpaid", "release"] as const;
export type OwnerClaimOp = (typeof OWNER_CLAIM_OPS)[number];

/**
 * paid: apartada → pagada (si ya se pagaron todas las unidades, la carta queda
 *   vendida al precio apartado).
 * unpaid: deshace un pagado (la carta vuelve a estar a la venta).
 * release: suelta un apartado o una espera; sube el siguiente.
 */
export async function applyOwnerOp(listId: number, claimIds: number[], op: OwnerClaimOp) {
  const ids = Array.from(new Set(claimIds.filter((id) => Number.isInteger(id) && id > 0))).slice(0, 500);
  if (!ids.length) throw new ClaimError("No hay apartados que cambiar", 400);
  return prisma.$transaction(
    async (tx) => {
      const claims = await tx.userListClaim.findMany({
        where: { id: { in: ids }, listId },
        orderBy: { id: "asc" },
      });
      const touched = new Set<number>();
      let changed = 0;
      for (const claim of claims) {
        await lockListCard(tx, claim.listCardId);
        if (op === "paid" && claim.status === "ACTIVE") {
          const card = await tx.userListCard.findUnique({
            where: { id: claim.listCardId },
            select: {
              quantity: true,
              customPrice: true,
              customCurrency: true,
              card: { select: { midPrice: true, marketPrice: true, priceCurrency: true } },
            },
          });
          // Se apartó sin precio: se cobra (y queda guardado) el precio actual.
          let price = claim.price;
          let currency = claim.currency;
          if (price === null && card) {
            const now = priceOf(card);
            price = now.price === null ? null : new Prisma.Decimal(now.price);
            currency = now.price === null ? currency : now.currency;
          }
          await tx.userListClaim.update({
            where: { id: claim.id },
            data: { status: "PAID", closedAt: new Date(), price, currency },
          });
          const paid = await tx.userListClaim.count({ where: { listCardId: claim.listCardId, status: "PAID" } });
          if (card && paid >= Math.max(1, card.quantity)) {
            await tx.userListCard.update({
              where: { id: claim.listCardId },
              data: { isSold: true, soldAt: new Date(), soldPrice: price },
            });
          }
          changed += 1;
        } else if (op === "unpaid" && claim.status === "PAID") {
          await tx.userListClaim.update({ where: { id: claim.id }, data: { status: "ACTIVE", closedAt: null } });
          await tx.userListCard.update({
            where: { id: claim.listCardId },
            data: { isSold: false, soldAt: null, soldPrice: null },
          });
          changed += 1;
        } else if (op === "release" && OPEN.includes(claim.status as ClaimStatus)) {
          await tx.userListClaim.update({ where: { id: claim.id }, data: { status: "RELEASED", closedAt: new Date() } });
          if (claim.status === "ACTIVE") touched.add(claim.listCardId);
          changed += 1;
        }
      }
      if (op === "release") await voidPendingCheckouts(tx, listId, claims.map((c) => c.id), "Se liberó una carta");
      for (const listCardId of Array.from(touched)) await promoteWaiting(tx, listCardId);
      return { changed };
    },
    { maxWait: 20_000, timeout: 30_000 }
  );
}
