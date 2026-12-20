import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { CheckoutSettings, CheckoutSummary } from "@/lib/lists/checkoutTypes";
import { listRate, salePrice, type ListPricing } from "@/lib/lists/pricing";
import { customerHrefForClaim, customerHrefForViewer } from "@/lib/customers/links";

/**
 * Venta desde una carpeta (se comparte en el stream). SOLO se vende: ya no hay
 * apartados de 72 h ni lista de espera (decisión del dueño 2026-12-18; lo que
 * quedaba apartado o esperando se suelta solo en `expireClaims`).
 *
 * - CARRITO (con o sin cuenta): junta cartas en el navegador; al tocar «Pagar»
 *   se bloquean (ACTIVE, `kind: "cart"`) unos minutos mientras paga con
 *   Mercado Pago (lib/lists/checkout.ts). Si no paga, se sueltan solas. El
 *   dueño puede marcarla pagada (PAID → la carta queda vendida) o soltarla.
 * - Lo vencido se suelta al leer la carpeta (`expireClaims`) y con el cron
 *   /api/cron/list-claims. Nada vence si su pago ya está en proceso.
 * - Una carta con `quantity` N admite N bloqueos a la vez.
 * - Sin cuenta: el navegador guarda una llave aleatoria y aquí solo vive su
 *   sha256 (`guestKey`): con ella ve su carrito en pago y lo pagado.
 * - Con cuenta: por `userId` (y también lo que hizo antes como invitado en
 *   ese navegador).
 * - Reserva del dueño (p. ej. cartas del pool de Mystery Pack): un bloqueo
 *   ACTIVE con `guestKey` que empieza con `reserved:` (no es un sha256, así que
 *   ningún navegador lo puede reclamar ni pagar). Mientras exista, nadie más la
 *   compra. El dueño la libera o la marca pagada.
 */

export const CLAIM_STATUSES = ["ACTIVE", "WAITING", "PAID", "CANCELLED", "RELEASED", "EXPIRED"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];
/** Estados que ocupan la carta (cuentan contra la cantidad). */
const HOLDING: ClaimStatus[] = ["ACTIVE", "PAID"];
/** Estados abiertos (todavía no se paga). WAITING ya no se crea: solo filas viejas. */
const OPEN: ClaimStatus[] = ["ACTIVE", "WAITING"];

export const CLAIM_NAME_MAX = 40;

/** Tope del link de pago del carrito (y de lo que puede seguir bloqueado mientras se paga). */
export const CART_HOLD_MS = 30 * 60 * 1000;
/**
 * Lo que el carrito bloquea sus cartas de entrada: la página de pago lo va
 * renovando mientras el comprador sigue ahí (checkout.ts → touchCartPresence).
 * Si se va sin pagar, se sueltan solas en unos minutos.
 */
export const CART_PRESENCE_MS = 5 * 60 * 1000;
export const CART_MAX_ITEMS = 60;
export type ClaimKind = "claim" | "cart" | "manual";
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

/** Lo que necesita priceOf de la carpeta (precio de venta, mínimo y tipo de cambio). */
export const LIST_PRICING_SELECT = {
  priceSource: true,
  minPrice: true,
  displayCurrency: true,
  exchangeRate: true,
} as const;

/**
 * Precio de venta (lib/lists/pricing.ts): precio propio, si no el que eligió la
 * carpeta (Median / Market / Blend) con el mínimo de la carpeta.
 */
export function priceOf(listCard: {
  customPrice: Prisma.Decimal | null;
  customCurrency: string | null;
  blendPrice?: Prisma.Decimal | null;
  card: { midPrice: Prisma.Decimal | null; marketPrice: Prisma.Decimal | null; priceCurrency: string | null };
  list?: ListPricing | null;
}) {
  const { price, currency } = salePrice(listCard, listCard.list);
  return { price, currency };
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
        blendPrice: true;
        list: { select: typeof LIST_PRICING_SELECT };
        card: {
          select: { id: true; name: true; code: true; src: true; midPrice: true; marketPrice: true; priceCurrency: true };
        };
      };
    };
  };
}>;

export type ClaimCardState = {
  /** Unidades ocupadas (pagándose, reservadas o pagadas). */
  held: number;
  quantity: number;
  /** Nombres de las reservas del dueño (Mystery Pack…). */
  names: string[];
  /** Reservada por el dueño (Mystery Pack…): no está a la venta. */
  reserved?: boolean;
  /** Unidades bloqueadas porque alguien la está pagando ahorita (carrito). */
  paying?: number;
  /**
   * De esas, cuántas ya tienen un pago que Mercado Pago está revisando (en revisión,
   * pendiente): no se sueltan hasta que lo apruebe o lo rechace (puede tardar horas).
   * Lo agrega lib/lists/checkout.ts.
   */
  review?: number;
  /** Lo del que mira: la está pagando o ya la pagó. */
  mine?: { id: number; status: ClaimStatus; kind: ClaimKind; expiresAt: string | null };
};

export type ClaimItem = {
  id: number;
  listCardId: number;
  status: ClaimStatus;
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
  /** En proceso: pagándose ahorita (carrito) o reservadas por el dueño. */
  activeCount: number;
  /** Último cobro (link de pago) de este comprador. Lo agrega lib/lists/checkout.ts. */
  checkout?: CheckoutSummary | null;
  /** TODOS sus cobros pagados, del más nuevo al más viejo (cada carrito es un cobro aparte). */
  paidCheckouts?: CheckoutSummary[];
  activeTotal: number;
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
  /** Venta de la carpeta (pagada aquí o a mano): para «Quitar venta». */
  claimId?: number;
  /**
   * Empaque (misma regla que Pedidos → Empaque, lib/sales/packing.ts): pending = falta empacar ·
   * packed = empacada · shipped = ya se envió. Sin valor = vendida a mano (no se empaca aquí).
   */
  packing?: "pending" | "packed" | "shipped";
};

/** Carta vendida que falta empacar (solo el dueño), en el orden de la carpeta. */
export type ToPackItem = {
  listCardId: number;
  name: string;
  code: string;
  src: string;
  page: number | null;
  row: number | null;
  column: number | null;
  buyer: string;
  via: "mystery" | "carpeta";
  at: string | null;
};

export type ClaimsView = {
  enabled: boolean;
  guestLimit: number | null;
  isOwner: boolean;
  cards: Record<number, ClaimCardState>;
  mine: ClaimItem[];
  /** Mi link de pago pendiente (o el último pagado). Lo agrega lib/lists/checkout.ts. */
  myCheckout?: CheckoutSummary | null;
  /** Solo el dueño. */
  buyers?: ClaimBuyer[];
  /** Solo el dueño: quién compró cada carta vendida (por id de la fila). */
  sold?: Record<number, SoldBuyer[]>;
  /** Solo el dueño: vendidas que faltan por empacar, ordenadas por página / fila / columna. */
  toPack?: ToPackItem[];
  checkoutSettings?: CheckoutSettings;
  /** Solo el dueño: cobros que hay que revisar (pagó tarde y una carta ya no estaba, pagó de menos…). */
  alerts?: { checkoutId: number; buyerName: string; totalMxn: number; note: string; at: string }[];
  summary?: { active: number; paid: number; activeTotal: number; paidTotal: number; buyers: number };
};

/**
 * Precio congelado al bloquear (no cambia si TCGplayer sube o baja). Si en ese
 * momento la carta no tenía precio, el actual.
 */
const claimPrice = (row: ClaimRow) => {
  const saved = toNumber(row.price);
  if (saved !== null) return { price: saved, currency: row.currency };
  return priceOf(row.listCard);
};

const toItem = (row: ClaimRow): ClaimItem => ({
  id: row.id,
  listCardId: row.listCardId,
  status: row.status as ClaimStatus,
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
 * Venta desde la carpeta: solo en carpetas de un ADMIN (las ventas del stream
 * de Ohara). Una carpeta de otro usuario —aunque sea copia importada de una de
 * Ohara— no puede prenderla, ni vender, ni mostrar el panel.
 */
export const CLAIMS_ADMIN_ONLY = "La venta solo está disponible en carpetas de Ohara";
export const claimsAllowedFor = (ownerRole: string | null | undefined) => ownerRole === "ADMIN";

/** Última limpieza por carpeta en esta instancia del servidor (ver getClaimsView). */
const lastExpire = new Map<number, number>();
const EXPIRE_EVERY_MS = 4000;

export async function getClaimsView(
  list: { id: number; claimsEnabled: boolean; claimGuestLimit: number | null },
  viewer: ClaimViewer,
  isOwner: boolean
): Promise<ClaimsView> {
  // Lo vencido (carritos que no se pagaron) se suelta antes de mostrar. Con mucha
  // gente mirando (cada uno pregunta cada 5 s) basta una vez cada pocos segundos.
  const last = lastExpire.get(list.id) ?? 0;
  if (Date.now() - last > EXPIRE_EVERY_MS) {
    lastExpire.set(list.id, Date.now());
    await expireClaims(list.id).catch((error) => console.error("[list-claims] expire", error));
  }
  const rows: ClaimRow[] = await prisma.userListClaim.findMany({
    where: {
      listId: list.id,
      status: { in: ["ACTIVE", "PAID"] },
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
          blendPrice: true,
          list: { select: LIST_PRICING_SELECT },
          card: {
            select: { id: true, name: true, code: true, src: true, midPrice: true, marketPrice: true, priceCurrency: true },
          },
        },
      },
    },
  });

  const cards: Record<number, ClaimCardState> = {};
  const mine: ClaimItem[] = [];
  for (const row of rows) {
    const state = (cards[row.listCardId] ??= {
      held: 0,
      quantity: Math.max(1, row.listCard.quantity),
      names: [],
    });
    state.held += 1;
    if (row.status === "ACTIVE" && row.kind === "cart") state.paying = (state.paying ?? 0) + 1;
    else if (row.status === "ACTIVE") state.names.push(row.name);
    if (row.status === "ACTIVE" && isReservedKey(row.guestKey)) state.reserved = true;
    if (isMine(row, viewer)) {
      // Si tiene varias en la misma carta, se queda la primera (pagándola > pagada).
      if (!state.mine) {
        state.mine = {
          id: row.id,
          status: row.status as ClaimStatus,
          kind: (row.kind === "cart" ? "cart" : "claim") as ClaimKind,
          expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
        };
      }
      mine.push(toItem(row));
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
      const key = row.buyerKey ?? (row.userId !== null ? `u:${row.userId}` : `g:${row.guestKey ?? `claim-${row.id}`}`);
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
      } else if (row.status === "PAID") {
        buyer.paidCount += 1;
        buyer.paidTotal += price;
      }
      buyer.claims.push({ ...toItem(row), contact: row.contact });
    }
    const list = Array.from(buyers.values()).sort(
      (a, b) => b.activeCount - a.activeCount || b.activeTotal - a.activeTotal || a.name.localeCompare(b.name)
    );
    view.buyers = list;
    view.summary = {
      active: rows.filter((r) => r.status === "ACTIVE").length,
      paid: rows.filter((r) => r.status === "PAID").length,
      activeTotal: list.reduce((sum, b) => sum + b.activeTotal, 0),
      paidTotal: list.reduce((sum, b) => sum + b.paidTotal, 0),
      buyers: list.filter((b) => b.activeCount > 0).length,
    };
  }
  if (isOwner) {
    const sold = await soldBuyersOf(list.id).catch((error) => {
      console.error("[list-claims] sold", error);
      return null;
    });
    view.sold = sold?.byCard ?? {};
    view.toPack = sold?.toPack ?? [];
  }
  return view;
}

/**
 * Quién compró cada carta vendida: el sorteo de Mystery (sin devueltos, sin
 * pruebas ni sandbox), el pago en la carpeta, o «a mano» si no hay registro.
 */
export async function soldBuyersOf(
  listId: number
): Promise<{ byCard: Record<number, SoldBuyer[]>; toPack: ToPackItem[] }> {
  const rows = await prisma.userListCard.findMany({
    where: { listId, isSold: true },
    select: {
      id: true,
      soldAt: true,
      soldPrice: true,
      customCurrency: true,
      page: true,
      row: true,
      column: true,
      card: { select: { name: true, code: true, src: true } },
      claims: {
        where: { status: "PAID" },
        select: { id: true, name: true, userId: true, guestKey: true, buyerKey: true, kind: true, closedAt: true, price: true, currency: true },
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
            select: { username: true, userId: true, createdAt: true, valueMxn: true, orderId: true, packedAt: true },
          },
        },
      },
    },
  });
  // Empacada / enviada: igual que Pedidos (carpeta = SaleFulfillment folder:<claim>; Mystery = la carta del
  // sorteo, `MysteryDraw.packedAt`, y la orden enviada = SaleFulfillment mystery:<orden>).
  const saleKeys = rows.flatMap((row) => [
    ...row.claims.filter((c) => !isReservedKey(c.guestKey)).map((c) => `folder:${c.id}`),
    ...(row.mysteryCard?.draws ?? []).map((d) => `mystery:${d.orderId}`),
  ]);
  const fulfillment = saleKeys.length
    ? await prisma.saleFulfillment.findMany({
        where: { saleKey: { in: Array.from(new Set(saleKeys)) } },
        select: { saleKey: true, packedAt: true, shippedAt: true },
      })
    : [];
  const stateOf = new Map(fulfillment.map((f) => [f.saleKey, f]));

  const out: Record<number, SoldBuyer[]> = {};
  const toPack: ToPackItem[] = [];
  for (const row of rows) {
    const buyers: SoldBuyer[] = [];
    const spot = { listCardId: row.id, ...row.card, page: row.page, row: row.row, column: row.column };
    for (const draw of row.mysteryCard?.draws ?? []) {
      const packing = stateOf.get(`mystery:${draw.orderId}`)?.shippedAt ? "shipped" : draw.packedAt ? "packed" : "pending";
      if (packing === "pending") {
        toPack.push({ ...spot, buyer: `@${draw.username}`, via: "mystery", at: draw.createdAt.toISOString() });
      }
      buyers.push({
        packing,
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
      const f = stateOf.get(`folder:${claim.id}`);
      const packing = f?.shippedAt ? "shipped" : f?.packedAt ? "packed" : "pending";
      if (packing === "pending") {
        toPack.push({ ...spot, buyer: claim.name, via: "carpeta", at: claim.closedAt ? claim.closedAt.toISOString() : null });
      }
      buyers.push({
        packing,
        name: claim.name,
        via: claim.kind === "manual" ? "mano" : "carpeta",
        claimId: claim.id,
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
  // Como se sacan de la carpeta: página → fila → columna (sin lugar, al final).
  const big = Number.MAX_SAFE_INTEGER;
  toPack.sort(
    (a, b) =>
      (a.page ?? big) - (b.page ?? big) ||
      (a.row ?? big) - (b.row ?? big) ||
      (a.column ?? big) - (b.column ?? big) ||
      a.code.localeCompare(b.code)
  );
  return { byCard: out, toPack };
}

// ─── Apartar ──────────────────────────────────────────────────────────────

type Tx = Prisma.TransactionClient;

/** Bloquea la carta hasta el final de la transacción (dos compras a la vez se forman). */
const lockListCard = (tx: Tx, listCardId: number) =>
  tx.$queryRaw`SELECT id FROM "UserListCard" WHERE id = ${listCardId} FOR UPDATE`;

/**
 * Un link de pago cubre cartas exactas: si alguna se libera o se cancela, el
 * link pendiente ya no sirve.
 */
async function voidPendingCheckouts(tx: Tx, listId: number, claimIds: number[], note: string) {
  if (!claimIds.length) return;
  await tx.userListCheckout.updateMany({
    where: { listId, status: "PENDING", claimIds: { hasSome: claimIds } },
    data: { status: "CANCELLED", note },
  });
}

/**
 * Suelta lo que venció sin pagarse (carritos que no se pagaron). Sin `listId`:
 * todas las carpetas (cron). Nada vence si su link de pago ya tiene un pago en
 * proceso (tarjeta en revisión, OXXO): Mercado Pago decide. Devuelve cuántos.
 *
 * Ya no hay apartados ni espera (dueño 2026-12-18): lo que quedaba apartado
 * (`kind: "claim"` que no es reserva del dueño) o esperando se libera aquí.
 *
 * Un carrito que ya abrió Mercado Pago (`mpPreferenceId`) puede haber pagado
 * sin que llegara el aviso (Jesus17686, 2026-12-17: pagó y se soltaron sus
 * cartas). Eso solo lo suelta el cron, DESPUÉS de preguntarle a Mercado Pago
 * (`mpChecked`, ver checkout.ts → syncDueCartCheckouts).
 */
export async function expireClaims(listId?: number, opts: { mpChecked?: boolean } = {}) {
  const now = new Date();
  const scope = listId ? { listId } : {};
  const leftovers = await prisma.userListClaim.findMany({
    where: {
      ...scope,
      OR: [
        { status: "WAITING" },
        {
          status: "ACTIVE",
          kind: "claim",
          // OJO: guestKey null (con cuenta) también es apartado, no reserva.
          OR: [{ guestKey: null }, { NOT: { guestKey: { startsWith: RESERVED_KEY_PREFIX } } }],
        },
      ],
    },
    select: { id: true, listId: true },
    take: 500,
  });
  const due = await prisma.userListClaim.findMany({
    where: { status: "ACTIVE", expiresAt: { lte: now }, ...scope },
    select: { id: true, listId: true },
    take: 500,
  });
  if (!leftovers.length && !due.length) return 0;
  const busy = await prisma.userListCheckout.findMany({
    where: {
      status: "PENDING",
      claimIds: { hasSome: [...leftovers, ...due].map((c) => c.id) },
      OR: [
        { mpStatus: { in: PAYMENT_IN_PROGRESS } },
        // Ya abrió Mercado Pago: primero hay que preguntarle (solo el cron).
        ...(opts.mpChecked ? [] : [{ mpPreferenceId: { not: null } }]),
      ],
    },
    select: { claimIds: true },
  });
  const paying = new Set(busy.flatMap((c) => c.claimIds));
  const free = leftovers.filter((c) => !paying.has(c.id)).map((c) => c.id);
  const ids = due.filter((c) => !paying.has(c.id) && !free.includes(c.id)).map((c) => c.id);
  if (!free.length && !ids.length) return 0;
  /** Cancela los links pendientes que cubrían esas cartas (agrupados por carpeta). */
  const voidAll = async (tx: Tx, rows: { id: number; listId: number }[], note: string) => {
    const byList = new Map<number, number[]>();
    for (const row of rows) byList.set(row.listId, [...(byList.get(row.listId) ?? []), row.id]);
    for (const [id, claimIds] of Array.from(byList)) await voidPendingCheckouts(tx, id, claimIds, note);
  };
  return prisma.$transaction(
    async (tx) => {
      let changed = 0;
      if (free.length) {
        const rows = await tx.userListClaim.findMany({
          where: { id: { in: free }, status: { in: OPEN } },
          select: { id: true, listId: true },
        });
        const { count } = await tx.userListClaim.updateMany({
          where: { id: { in: rows.map((r) => r.id) }, status: { in: OPEN } },
          data: { status: "RELEASED", closedAt: now },
        });
        changed += count;
        await voidAll(tx, rows, "Ya no hay apartados");
      }
      if (ids.length) {
        const rows = await tx.userListClaim.findMany({
          where: { id: { in: ids }, status: "ACTIVE", expiresAt: { lte: now } },
          select: { id: true, listId: true, listCardId: true },
        });
        for (const row of rows) await lockListCard(tx, row.listCardId);
        const { count } = await tx.userListClaim.updateMany({
          where: { id: { in: rows.map((r) => r.id) }, status: "ACTIVE" },
          data: { status: "EXPIRED", closedAt: now },
        });
        changed += count;
        await voidAll(tx, rows, "Venció sin pagarse");
      }
      return changed;
    },
    { maxWait: 20_000, timeout: 30_000 }
  );
}

// ─── Acciones del dueño ───────────────────────────────────────────────────

export const OWNER_CLAIM_OPS = ["paid", "unpaid", "release"] as const;
export type OwnerClaimOp = (typeof OWNER_CLAIM_OPS)[number];

/**
 * paid: en proceso (carrito pagándose) → pagada (si ya se pagaron
 *   todas las unidades, la carta queda vendida a ese precio).
 * unpaid: deshace un pagado: la carta vuelve a la venta.
 * Las reservas del Mystery (`reserved:`) se rechazan: las maneja el pool.
 * release: suelta lo que está en proceso (la carta vuelve a la venta).
 */
export async function applyOwnerOp(listId: number, claimIds: number[], op: OwnerClaimOp) {
  const ids = Array.from(new Set(claimIds.filter((id) => Number.isInteger(id) && id > 0))).slice(0, 500);
  if (!ids.length) throw new ClaimError("No hay cartas que cambiar", 400);
  return prisma.$transaction(
    async (tx) => {
      const claims = await tx.userListClaim.findMany({
        where: { id: { in: ids }, listId },
        orderBy: { id: "asc" },
      });
      // Las reservas del Mystery las maneja el pool (quitar la carta, regresar a la
      // carpeta, devolver un sobre). Soltarla aquí la dejaría a la venta mientras
      // sigue en el pool: se vendería dos veces.
      const reserved = claims.find((claim) => isReservedKey(claim.guestKey));
      if (reserved) throw new ClaimError("Esa carta es del Mystery: manéjala en Studio → Mystery", 409);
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
              blendPrice: true,
              list: { select: LIST_PRICING_SELECT },
              card: { select: { midPrice: true, marketPrice: true, priceCurrency: true } },
            },
          });
          // Se bloqueó sin precio: se cobra (y queda guardado) el precio actual.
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
          // Vuelve a la venta (las reservas del Mystery no llegan aquí).
          await tx.userListClaim.update({
            where: { id: claim.id },
            data: { status: "RELEASED", closedAt: new Date() },
          });
          await tx.userListCard.update({
            where: { id: claim.listCardId },
            data: { isSold: false, soldAt: null, soldPrice: null },
          });
          changed += 1;
        } else if (op === "release" && OPEN.includes(claim.status as ClaimStatus)) {
          await tx.userListClaim.update({ where: { id: claim.id }, data: { status: "RELEASED", closedAt: new Date() } });
          changed += 1;
        }
      }
      if (op === "release") await voidPendingCheckouts(tx, listId, claims.map((c) => c.id), "Se liberó una carta");
      return { changed };
    },
    { maxWait: 20_000, timeout: 30_000 }
  );
}

// ─── Venta a mano (dueño 2026-12-20: «me la compró de otra manera que no es Mercado Pago») ──

export const MANUAL_KEY_PREFIX = "manual:";

/**
 * El dueño marca una carta vendida A ALGUIEN (pagó por fuera de Mercado Pago). Queda como un cobro pagado
 * (`kind: "manual"`) con la cuenta del cliente en `buyerKey`: sale en Pedidos → Empaque, en su ficha y en
 * sus «Mis compras» igual que si la hubiera pagado aquí. `guestKey` nunca va vacío (Prisma con NOT y null).
 *
 * Una carta ya marcada vendida «sin comprador» acepta comprador (así se le pone a las de antes). No se puede si
 * alguien la está pagando, si está reservada para el Mystery o si ya tiene comprador.
 */
export async function sellManually(
  listId: number,
  input: { listCardId: number; buyerKey: string; name: string; price: number | null }
) {
  return prisma.$transaction(
    async (tx) => {
      await lockListCard(tx, input.listCardId);
      const card = await tx.userListCard.findFirst({
        where: { id: input.listCardId, listId },
        select: {
          id: true,
          quantity: true,
          isSold: true,
          isMissing: true,
          customPrice: true,
          customCurrency: true,
          blendPrice: true,
          list: { select: LIST_PRICING_SELECT },
          card: { select: { midPrice: true, marketPrice: true, priceCurrency: true } },
          claims: { where: { status: { in: ["ACTIVE", "PAID"] } }, select: { status: true, kind: true, guestKey: true, name: true } },
          mysteryCard: { select: { draws: { where: { returnedAt: null, platform: { notIn: ["test", "test-obs"] } }, select: { id: true } } } },
        },
      });
      if (!card) throw new ClaimError("Esa carta ya no está en la carpeta", 404);
      if (card.isMissing) throw new ClaimError("Esa carta está marcada como faltante", 409);
      const reserved = card.claims.find((c) => c.status === "ACTIVE" && isReservedKey(c.guestKey));
      if (reserved) throw new ClaimError("Esa carta está en el Mystery: sácala del pool primero", 409);
      const paying = card.claims.find((c) => c.status === "ACTIVE");
      if (paying) throw new ClaimError(`${paying.name} la está pagando ahorita: espera a que termine o se libere`, 409);
      const paid = card.claims.filter((c) => c.status === "PAID").length + (card.mysteryCard?.draws.length ?? 0);
      if (paid >= Math.max(1, card.quantity)) throw new ClaimError("Esa carta ya tiene comprador", 409);

      // Precio escrito = en la moneda de la carpeta; vacío = su precio de venta de ahora.
      const now = priceOf(card);
      const price = input.price ?? now.price;
      const currency = input.price !== null ? (card.list?.displayCurrency || "USD").toUpperCase() : now.currency;
      // La carpeta enseña `soldPrice` en USD (o en la moneda propia de la carta).
      const rate = listRate(card.list);
      const soldPrice =
        price === null
          ? null
          : currency === "USD" || currency === (card.customCurrency || "USD").toUpperCase()
            ? price
            : rate
              ? Math.round((price / rate) * 100) / 100
              : null;
      const claim = await tx.userListClaim.create({
        data: {
          listId,
          listCardId: card.id,
          guestKey: `${MANUAL_KEY_PREFIX}${createHash("sha256").update(`${card.id}:${Date.now()}:${Math.random()}`).digest("hex").slice(0, 24)}`,
          buyerKey: input.buyerKey,
          name: input.name.slice(0, 120),
          kind: "manual",
          status: "PAID",
          price: price === null ? null : new Prisma.Decimal(price),
          currency: price === null ? null : currency,
          activatedAt: new Date(),
          closedAt: new Date(),
        },
        select: { id: true },
      });
      if (paid + 1 >= Math.max(1, card.quantity)) {
        await tx.userListCard.update({
          where: { id: card.id },
          data: card.isSold
            ? { soldPrice: soldPrice === null ? undefined : new Prisma.Decimal(soldPrice) }
            : { isSold: true, soldAt: new Date(), soldPrice: soldPrice === null ? null : new Prisma.Decimal(soldPrice) },
        });
      }
      return { claimId: claim.id };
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
  held: "alguien más la está pagando",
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
      blendPrice: true,
      list: { select: LIST_PRICING_SELECT },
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
 * bloquea ninguna y dice cuáles. Lo que ya está pagando (pago en proceso)
 * entra tal cual. Un carrito nuevo suelta el anterior que no se pagó.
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
      blendPrice: true,
      list: { select: LIST_PRICING_SELECT },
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
    await tx.userListClaim.updateMany({
      where: { id: { in: claimIds }, kind: "cart", status: "ACTIVE" },
      data: { status: "CANCELLED", closedAt: new Date() },
    });
  });
}

/**
 * Se pagó (Mercado Pago aprobado) pero alguna carta ya se había soltado: si la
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
