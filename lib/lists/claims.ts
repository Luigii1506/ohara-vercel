import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { CheckoutQuote, CheckoutSettings, CheckoutSummary } from "@/lib/lists/checkoutTypes";
import { customerHrefForClaim, customerHrefForViewer } from "@/lib/customers/links";

/**
 * Apartados y carrito de una carpeta de venta (se comparte en el stream).
 *
 * - APARTAR es solo con cuenta. El primero se queda con la carta (ACTIVE) por
 *   72 h; los demás quedan en espera (WAITING) por orden de llegada. Si no paga
 *   a tiempo vence (EXPIRED) y sube el siguiente, con sus propias 72 h. Quien
 *   apartó la puede quitar (CANCELLED); el dueño la marca pagada (PAID → la
 *   carta queda vendida), la libera (RELEASED) o le da 72 h más.
 * - CARRITO (con o sin cuenta): junta cartas sin apartarlas; al tocar «Pagar»
 *   se bloquean (ACTIVE, `kind: "cart"`) unos minutos mientras paga con
 *   Mercado Pago (lib/lists/checkout.ts). Si no paga, se sueltan solas.
 * - Lo vencido se suelta al leer la carpeta (`expireClaims`) y con el cron
 *   /api/cron/list-claims. Nada vence si su pago ya está en proceso.
 * - Una carta con `quantity` N admite N apartados a la vez.
 * - Sin cuenta: el navegador guarda una llave aleatoria y aquí solo vive su
 *   sha256 (`guestKey`): con ella ve su carrito en pago y lo pagado.
 * - Con cuenta: por `userId` (y también lo que hizo antes como invitado en
 *   ese navegador).
 * - Reserva del dueño (p. ej. cartas del pool de Mystery Pack): un apartado
 *   ACTIVE con `guestKey` que empieza con `reserved:` (no es un sha256, así que
 *   ningún navegador lo puede reclamar ni pagar). Mientras exista, nadie más la
 *   aparta ni se anota en la espera. El dueño la libera o la marca pagada.
 */

export const CLAIM_STATUSES = ["ACTIVE", "WAITING", "PAID", "CANCELLED", "RELEASED", "EXPIRED"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];
/** Estados que ocupan la carta (cuentan contra la cantidad). */
const HOLDING: ClaimStatus[] = ["ACTIVE", "PAID"];
/** Estados abiertos (el comprador todavía la quiere y no ha pagado). */
const OPEN: ClaimStatus[] = ["ACTIVE", "WAITING"];

export const CLAIM_NAME_MAX = 40;

/** Un apartado dura esto sin pagarse (y lo mismo al subir desde la espera). */
export const CLAIM_TTL_MS = 72 * 60 * 60 * 1000;
/** Tope del link de pago del carrito (y de lo que puede seguir bloqueado mientras se paga). */
export const CART_HOLD_MS = 30 * 60 * 1000;
/**
 * Lo que el carrito bloquea sus cartas de entrada: la página de pago lo va
 * renovando mientras el comprador sigue ahí (checkout.ts → touchCartPresence).
 * Si se va sin pagar, se sueltan solas en unos minutos.
 */
export const CART_PRESENCE_MS = 5 * 60 * 1000;
export const CART_MAX_ITEMS = 60;
export type ClaimKind = "claim" | "cart";
/** Pago en proceso en Mercado Pago: lo suyo no vence mientras tanto. */
const PAYMENT_IN_PROGRESS = ["pending", "in_process", "authorized"];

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
  /** Unidades bloqueadas porque alguien la está pagando ahorita (carrito). */
  paying?: number;
  /** Lo del que mira: su estado y, en espera, su lugar. */
  mine?: { id: number; status: ClaimStatus; position: number | null; kind: ClaimKind; expiresAt: string | null };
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
  kind: ClaimKind;
  /** Si no se paga para esta hora, se suelta (null = no vence). */
  expiresAt: string | null;
  /** Cuándo se pagó / canceló / liberó. */
  closedAt: string | null;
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

/** Quién se llevó una carta vendida de la carpeta (solo lo ve el dueño). */
export type SoldBuyer = {
  name: string;
  /** mystery = le salió en un sobre · carpeta = la pagó aquí · mano = el dueño la marcó vendida. */
  via: "mystery" | "carpeta" | "mano";
  at: string | null;
  price: number | null;
  currency: string | null;
  /** Ficha del cliente en Studio. */
  href: string | null;
  /** Mystery: número de pool. */
  poolId?: number;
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
  /** Solo el dueño: quién compró cada carta vendida (por id de la fila). */
  sold?: Record<number, SoldBuyer[]>;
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
  kind: row.kind === "cart" ? "cart" : "claim",
  expiresAt: row.expiresAt?.toISOString() ?? null,
  closedAt: row.closedAt?.toISOString() ?? null,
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
  // Lo vencido se suelta antes de mostrar (sube el siguiente en espera).
  await expireClaims(list.id).catch((error) => console.error("[list-claims] expire", error));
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
    if (row.status === "ACTIVE" && row.kind === "cart") state.paying = (state.paying ?? 0) + 1;
    else if (row.status === "ACTIVE") state.names.push(row.name);
    if (row.status === "ACTIVE" && isReservedKey(row.guestKey)) state.reserved = true;
    if (row.status === "WAITING") state.waiting += 1;
    if (isMine(row, viewer)) {
      const position = waitingRank.get(row.id) ?? null;
      // Si tiene varias en la misma carta, gana la mejor (apartada > pagada > espera).
      if (!state.mine || state.mine.status === "WAITING") {
        state.mine = {
          id: row.id,
          status: row.status as ClaimStatus,
          position,
          kind: (row.kind === "cart" ? "cart" : "claim") as ClaimKind,
          expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
        };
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
  if (isOwner) {
    view.sold = await soldBuyersOf(list.id).catch((error) => {
      console.error("[list-claims] sold", error);
      return {};
    });
  }
  return view;
}

/**
 * Quién compró cada carta vendida: el sorteo de Mystery (sin devueltos, sin
 * pruebas ni sandbox), el pago en la carpeta, o «a mano» si no hay registro.
 */
export async function soldBuyersOf(listId: number): Promise<Record<number, SoldBuyer[]>> {
  const rows = await prisma.userListCard.findMany({
    where: { listId, isSold: true },
    select: {
      id: true,
      soldAt: true,
      soldPrice: true,
      customCurrency: true,
      claims: {
        where: { status: "PAID" },
        select: { name: true, userId: true, guestKey: true, closedAt: true, price: true, currency: true },
      },
      mysteryCard: {
        select: {
          poolId: true,
          draws: {
            where: {
              returnedAt: null,
              platform: { notIn: ["test", "test-obs"] },
              OR: [{ liveId: null }, { liveId: { not: "sandbox-local" } }],
            },
            select: { username: true, userId: true, createdAt: true, valueMxn: true },
          },
        },
      },
    },
  });
  const out: Record<number, SoldBuyer[]> = {};
  for (const row of rows) {
    const buyers: SoldBuyer[] = [];
    for (const draw of row.mysteryCard?.draws ?? []) {
      buyers.push({
        name: `@${draw.username}`,
        via: "mystery",
        at: draw.createdAt.toISOString(),
        price: draw.valueMxn,
        currency: draw.valueMxn != null ? "MXN" : null,
        href: customerHrefForViewer(draw),
        poolId: row.mysteryCard!.poolId,
      });
    }
    for (const claim of row.claims) {
      // La reserva del pool ya salió arriba con el sorteo.
      if (isReservedKey(claim.guestKey)) continue;
      buyers.push({
        name: claim.name,
        via: "carpeta",
        at: claim.closedAt ? claim.closedAt.toISOString() : null,
        price: toNumber(claim.price),
        currency: claim.currency,
        href: customerHrefForClaim(claim),
      });
    }
    if (!buyers.length) {
      buyers.push({
        name: "Sin comprador registrado",
        via: "mano",
        at: row.soldAt ? row.soldAt.toISOString() : null,
        price: toNumber(row.soldPrice),
        currency: row.soldPrice != null ? row.customCurrency || "USD" : null,
        href: null,
      });
    }
    out[row.id] = buyers;
  }
  return out;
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
  const now = Date.now();
  await tx.userListClaim.updateMany({
    where: { id: { in: next.map((c) => c.id) } },
    data: { status: "ACTIVE", activatedAt: new Date(now), expiresAt: new Date(now + CLAIM_TTL_MS) },
  });
}

/**
 * Suelta lo que venció sin pagarse (apartados de 72 h y carritos que no se
 * pagaron) y sube al siguiente en espera. Sin `listId`: todas las carpetas
 * (cron). Nada vence si su link de pago ya tiene un pago en proceso
 * (tarjeta en revisión, OXXO): Mercado Pago decide. Devuelve cuántos.
 */
export async function expireClaims(listId?: number) {
  const now = new Date();
  // Los que esperaban una carta que ya se vendió nunca van a subir: se cierran
  // (venta a mano, Mystery o pago; antes se quedaban «Es el siguiente» para siempre).
  await prisma.userListClaim.updateMany({
    where: { status: "WAITING", listCard: { isSold: true }, ...(listId ? { listId } : {}) },
    data: { status: "RELEASED", closedAt: now },
  });
  const due = await prisma.userListClaim.findMany({
    where: { status: "ACTIVE", expiresAt: { lte: now }, ...(listId ? { listId } : {}) },
    select: { id: true, listId: true },
    take: 500,
  });
  if (!due.length) return 0;
  const busy = await prisma.userListCheckout.findMany({
    where: {
      status: "PENDING",
      mpStatus: { in: PAYMENT_IN_PROGRESS },
      claimIds: { hasSome: due.map((c) => c.id) },
    },
    select: { claimIds: true },
  });
  const paying = new Set(busy.flatMap((c) => c.claimIds));
  const ids = due.filter((c) => !paying.has(c.id)).map((c) => c.id);
  if (!ids.length) return 0;
  return prisma.$transaction(
    async (tx) => {
      const rows = await tx.userListClaim.findMany({
        where: { id: { in: ids }, status: "ACTIVE", expiresAt: { lte: now } },
        select: { id: true, listId: true, listCardId: true },
      });
      for (const row of rows) await lockListCard(tx, row.listCardId);
      await tx.userListClaim.updateMany({
        where: { id: { in: rows.map((r) => r.id) }, status: "ACTIVE" },
        data: { status: "EXPIRED", closedAt: now },
      });
      const byList = new Map<number, number[]>();
      for (const row of rows) byList.set(row.listId, [...(byList.get(row.listId) ?? []), row.id]);
      for (const [id, claimIds] of Array.from(byList)) await voidPendingCheckouts(tx, id, claimIds, "Venció sin pagarse");
      for (const listCardId of Array.from(new Set(rows.map((r) => r.listCardId)))) await promoteWaiting(tx, listCardId);
      return rows.length;
    },
    { maxWait: 20_000, timeout: 30_000 }
  );
}

export async function createClaim(
  list: { id: number; claimsEnabled: boolean; claimGuestLimit: number | null },
  listCardId: number,
  viewer: ClaimViewer,
  input: { name: unknown; contact: unknown }
) {
  if (!list.claimsEnabled) throw new ClaimError("Esta carpeta no está aceptando apartados", 403);
  // Apartar es solo con cuenta (sin cuenta: carrito y pagar al momento).
  if (viewer.userId === null) throw new ClaimError("Inicia sesión para apartar. Sin cuenta puedes agregarla al carrito y pagar al momento.", 401);
  const name = clean(input.name, CLAIM_NAME_MAX);
  if (!name) throw new ClaimError("Escribe tu nombre para apartar", 400);
  const contact = clean(input.contact, CLAIM_CONTACT_MAX) || null;
  const who = viewerWhere(viewer)!;

  // Validaciones sin candado (fallan rápido sin hacer fila detrás de la carta).
  const [listCard, already, reservation] = await Promise.all([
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
          kind: "claim",
          activatedAt: status === "ACTIVE" ? new Date() : null,
          expiresAt: status === "ACTIVE" ? new Date(Date.now() + CLAIM_TTL_MS) : null,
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

export const OWNER_CLAIM_OPS = ["paid", "unpaid", "release", "extend"] as const;
export type OwnerClaimOp = (typeof OWNER_CLAIM_OPS)[number];

/**
 * paid: apartada → pagada (si ya se pagaron todas las unidades, la carta queda
 *   vendida al precio apartado).
 * unpaid: deshace un pagado (la carta vuelve a estar a la venta).
 * release: suelta un apartado o una espera; sube el siguiente.
 * extend: le da 72 h más a un apartado (desde ahora o desde que vencía, lo que sea después).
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
            // Vendida: los que esperaban ya no la van a recibir.
            await tx.userListClaim.updateMany({
              where: { listCardId: claim.listCardId, status: "WAITING" },
              data: { status: "RELEASED", closedAt: new Date() },
            });
          }
          changed += 1;
        } else if (op === "unpaid" && claim.status === "PAID") {
          // Vuelve a estar apartada, con 72 h para pagar (las reservas del dueño no vencen).
          await tx.userListClaim.update({
            where: { id: claim.id },
            data: {
              status: "ACTIVE",
              closedAt: null,
              expiresAt: isReservedKey(claim.guestKey) ? null : new Date(Date.now() + CLAIM_TTL_MS),
            },
          });
          await tx.userListCard.update({
            where: { id: claim.listCardId },
            data: { isSold: false, soldAt: null, soldPrice: null },
          });
          changed += 1;
        } else if (op === "extend" && claim.status === "ACTIVE" && claim.expiresAt) {
          const from = Math.max(Date.now(), claim.expiresAt.getTime());
          await tx.userListClaim.update({
            where: { id: claim.id },
            data: { expiresAt: new Date(from + CLAIM_TTL_MS), kind: "claim" },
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

// ─── Carrito (pagar al momento, con o sin cuenta) ─────────────────────────

export type CartLineStatus = "ok" | "mine" | "held" | "sold" | "reserved" | "missing" | "gone";
export type CartLine = {
  listCardId: number;
  status: CartLineStatus;
  price: number | null;
  currency: string | null;
  code: string | null;
  name: string | null;
  src: string | null;
};

const CART_BLOCKED: Record<Exclude<CartLineStatus, "ok" | "mine">, string> = {
  held: "ya la apartó alguien",
  sold: "ya se vendió",
  reserved: "está reservada",
  missing: "no está disponible",
  gone: "ya no está en la carpeta",
};
export const cartBlockedReason = (status: CartLineStatus) => (status === "ok" || status === "mine" ? null : CART_BLOCKED[status]);

const cleanIds = (ids: unknown) =>
  Array.from(new Set((Array.isArray(ids) ? ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))).slice(0, CART_MAX_ITEMS);

/** ¿Se puede comprar cada carta del carrito? (sin bloquear nada; para mostrar el total). */
export async function cartLines(listId: number, viewer: ClaimViewer, rawIds: unknown): Promise<CartLine[]> {
  const ids = cleanIds(rawIds);
  if (!ids.length) return [];
  const rows = await prisma.userListCard.findMany({
    where: { id: { in: ids }, listId },
    select: {
      id: true,
      quantity: true,
      isSold: true,
      isMissing: true,
      customPrice: true,
      customCurrency: true,
      card: { select: { name: true, code: true, src: true, midPrice: true, marketPrice: true, priceCurrency: true } },
      claims: { where: { status: { in: HOLDING } }, select: { userId: true, guestKey: true, status: true, price: true, currency: true } },
    },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => {
    const row = byId.get(id);
    if (!row) return { listCardId: id, status: "gone", price: null, currency: null, code: null, name: null, src: null };
    const mine = row.claims.find((c) => c.status === "ACTIVE" && isMine(c, viewer));
    const saved = mine && mine.price !== null ? { price: Number(mine.price), currency: mine.currency } : null;
    const { price, currency } = saved ?? priceOf(row);
    let status: CartLineStatus = "ok";
    if (mine) status = "mine";
    else if (row.isSold) status = "sold";
    else if (row.isMissing) status = "missing";
    else if (row.claims.some((c) => c.status === "ACTIVE" && isReservedKey(c.guestKey))) status = "reserved";
    else if (row.claims.length >= Math.max(1, row.quantity)) status = "held";
    return { listCardId: id, status, price, currency, code: row.card.code, name: row.card.name, src: row.card.src };
  });
}

/**
 * «Pagar» del carrito: bloquea sus cartas (ACTIVE, `kind: "cart"`) por
 * CART_PRESENCE_MS (lo renueva la página de pago mientras sigue ahí). Todo o nada: si alguna ya no está libre, no
 * bloquea ninguna y dice cuáles. Lo que el comprador ya tiene apartado entra
 * tal cual. Un carrito nuevo suelta el anterior que no se pagó.
 */
export async function holdCart(
  list: { id: number; claimsEnabled: boolean },
  viewer: ClaimViewer,
  rawIds: unknown,
  input: { name: unknown; contact: unknown }
) {
  if (!list.claimsEnabled) throw new ClaimError("Esta carpeta no está vendiendo ahorita", 403);
  if (viewer.userId === null && !viewer.guestKey) throw new ClaimError("Falta la llave del navegador: recarga la página", 400);
  const ids = cleanIds(rawIds).sort((a, b) => a - b); // siempre el mismo orden de candados
  if (!ids.length) throw new ClaimError("Tu carrito está vacío", 400);
  // Lo vencido (otro carrito que se fue sin pagar) se suelta antes de revisar.
  await expireClaims(list.id).catch((error) => console.error("[list-cart] expire", error));
  const name = clean(input.name, CLAIM_NAME_MAX);
  if (!name) throw new ClaimError("Escribe tu nombre o usuario del stream", 400);
  const contact = clean(input.contact, CLAIM_CONTACT_MAX) || null;
  const who = viewerWhere(viewer)!;

  // El carrito anterior que no se pagó (y no tiene un pago en proceso) se suelta.
  const previous = await prisma.userListClaim.findMany({
    where: { listId: list.id, status: "ACTIVE", kind: "cart", ...who },
    select: { id: true },
  });
  if (previous.length) {
    const busy = await prisma.userListCheckout.findMany({
      where: { listId: list.id, status: "PENDING", mpStatus: { in: PAYMENT_IN_PROGRESS }, claimIds: { hasSome: previous.map((c) => c.id) } },
      select: { claimIds: true },
    });
    const paying = new Set(busy.flatMap((c) => c.claimIds));
    const drop = previous.filter((c) => !paying.has(c.id)).map((c) => c.id);
    if (drop.length) {
      await prisma.$transaction(async (tx) => {
        await tx.userListClaim.updateMany({ where: { id: { in: drop }, status: "ACTIVE" }, data: { status: "CANCELLED", closedAt: new Date() } });
        await voidPendingCheckouts(tx, list.id, drop, "Lo reemplazó un carrito nuevo");
        const cards = await tx.userListClaim.findMany({ where: { id: { in: drop } }, select: { listCardId: true } });
        for (const listCardId of Array.from(new Set(cards.map((c) => c.listCardId)))) await promoteWaiting(tx, listCardId);
      });
    }
  }

  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "UserListCard" WHERE id IN (${Prisma.join(ids)}) AND "listId" = ${list.id} ORDER BY id FOR UPDATE`;
      const lines = await cartLinesTx(tx, list.id, viewer, ids);
      const blocked = lines.filter((l) => l.status !== "ok" && l.status !== "mine");
      if (blocked.length) {
        const detail = blocked.map((l) => `${l.code ?? "Una carta"} ${cartBlockedReason(l.status)}`).join(" · ");
        throw new ClaimError(`No se pudo: ${detail}. Quítala del carrito e inténtalo otra vez.`, 409);
      }
      const now = Date.now();
      const claimIds: number[] = [];
      for (const line of lines) {
        if (line.status === "mine" && line.mineId) {
          claimIds.push(line.mineId);
          continue;
        }
        const created = await tx.userListClaim.create({
          data: {
            listId: list.id,
            listCardId: line.listCardId,
            userId: viewer.userId,
            guestKey: viewer.guestKey,
            name,
            contact,
            status: "ACTIVE",
            kind: "cart",
            price: line.price === null ? null : new Prisma.Decimal(line.price),
            currency: line.currency,
            activatedAt: new Date(now),
            expiresAt: new Date(now + CART_PRESENCE_MS),
          },
          select: { id: true },
        });
        claimIds.push(created.id);
      }
      return { claimIds, name };
    },
    { maxWait: 20_000, timeout: 30_000 }
  );
}

/** cartLines dentro de la transacción (con las cartas ya bloqueadas) + el id de lo que ya es mío. */
async function cartLinesTx(tx: Tx, listId: number, viewer: ClaimViewer, ids: number[]) {
  const rows = await tx.userListCard.findMany({
    where: { id: { in: ids }, listId },
    select: {
      id: true,
      quantity: true,
      isSold: true,
      isMissing: true,
      customPrice: true,
      customCurrency: true,
      card: { select: { name: true, code: true, src: true, midPrice: true, marketPrice: true, priceCurrency: true } },
      claims: { where: { status: { in: HOLDING } }, select: { id: true, userId: true, guestKey: true, status: true } },
    },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => {
    const row = byId.get(id);
    if (!row) return { listCardId: id, status: "gone" as CartLineStatus, price: null, currency: null, code: null, mineId: null };
    const mine = row.claims.find((c) => c.status === "ACTIVE" && isMine(c, viewer));
    const { price, currency } = priceOf(row);
    let status: CartLineStatus = "ok";
    if (mine) status = "mine";
    else if (row.isSold) status = "sold";
    else if (row.isMissing) status = "missing";
    else if (row.claims.some((c) => c.status === "ACTIVE" && isReservedKey(c.guestKey))) status = "reserved";
    else if (row.claims.length >= Math.max(1, row.quantity)) status = "held";
    return { listCardId: id, status, price, currency, code: row.card.code, mineId: mine?.id ?? null };
  });
}

/** Si la creación del cobro falla después de bloquear, se sueltan las del carrito. */
export async function releaseCartHolds(claimIds: number[]) {
  if (!claimIds.length) return;
  await prisma.$transaction(async (tx) => {
    const rows = await tx.userListClaim.findMany({ where: { id: { in: claimIds }, kind: "cart", status: "ACTIVE" }, select: { id: true, listCardId: true } });
    await tx.userListClaim.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { status: "CANCELLED", closedAt: new Date() } });
    for (const listCardId of Array.from(new Set(rows.map((r) => r.listCardId)))) await promoteWaiting(tx, listCardId);
  });
}

/**
 * Se pagó (Mercado Pago aprobado) pero algún apartado ya había vencido: si la
 * carta sigue libre, vuelve a ser suya para marcarla pagada. Devuelve cuántas
 * ya eran de alguien más (el dueño tiene que resolverlo).
 */
export async function reviveExpiredForPayment(claimIds: number[]) {
  if (!claimIds.length) return 0;
  return prisma.$transaction(
    async (tx) => {
      const rows = await tx.userListClaim.findMany({
        where: { id: { in: claimIds }, status: { in: ["EXPIRED", "CANCELLED", "RELEASED"] } },
        select: { id: true, listCardId: true },
        orderBy: { listCardId: "asc" },
      });
      let lost = 0;
      for (const row of rows) {
        await lockListCard(tx, row.listCardId);
        const card = await tx.userListCard.findUnique({ where: { id: row.listCardId }, select: { quantity: true, isSold: true } });
        const held = await tx.userListClaim.count({ where: { listCardId: row.listCardId, status: { in: HOLDING } } });
        if (card && !card.isSold && held < Math.max(1, card.quantity)) {
          await tx.userListClaim.update({ where: { id: row.id }, data: { status: "ACTIVE", closedAt: null } });
        } else lost += 1;
      }
      return lost;
    },
    { maxWait: 20_000, timeout: 30_000 }
  );
}
