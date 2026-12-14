import prisma from "@/lib/prisma";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { packMysteryDraws } from "@/lib/live-stream/mystery";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { isPlatformVoided } from "@/lib/live-stream/types";
import { RESERVED_KEY_PREFIX } from "@/lib/lists/claims";
import { shippingForCustomers, type BuyerShipping } from "@/lib/shipping/salesShipping";
import {
  CustomerError,
  ensureCustomers,
  kindOf,
  mergeCustomers,
  splitIdentity,
  viewerKeyOfIdentity,
} from "@/lib/customers";

/**
 * Centro de ventas (/studio/pedidos): junta lo vendido por los tres caminos y su
 * empaque/envío.
 *
 *   stream  → LiveStreamOrder de Palmstreet (producto), sin las de Mystery
 *   mystery → LiveStreamOrder con sorteos (MysteryDraw): una venta por orden, con sus cartas
 *   folder  → UserListClaim PAID de una carpeta (apartado o carrito), sin las reservas del pool
 *
 * Empacado: SaleFulfillment.packedAt (Mystery: MysteryDraw.packedAt, el mismo dato
 * que la pestaña Empaque de /studio/mystery). Enviado: SaleFulfillment.shippedAt.
 * Compradores: cada venta trae la identidad del canal ("ps:…", "u:…", "g:…") y se
 * agrupa por su Cliente (lib/customers): `buyerKey` = "c:<customerId>".
 */

export type SaleChannel = "stream" | "mystery" | "folder";

export type SaleItem = {
  name: string;
  code: string | null;
  imageUrl: string | null;
  valueMxn: number | null;
  tier?: string;
  packed: boolean;
  /** Dónde está en la carpeta ("Pág 9 · F2 · C1"), para sacarla al empacar. */
  spot: string | null;
};

/** Cómo se vendió: subasta / precio fijo / regalo (giveaway) del stream; carrito / apartado de la carpeta. */
export type SaleKind = "auction" | "fixed" | "giveaway" | "manual" | "cart" | "claim";

export type Sale = {
  key: string;
  channel: SaleChannel;
  buyerKey: string;
  /** Llave del canal (antes de unir compradores). */
  sourceBuyerKey: string;
  at: string;
  title: string;
  /** De dónde: "Live 12 dic" / nombre de la carpeta. */
  origin: string;
  quantity: number;
  amountMxn: number | null;
  /** Precio en dólares cuando no hay pesos (carpeta marcada pagada a mano). */
  amountUsd: number | null;
  imageUrl: string | null;
  items: SaleItem[];
  packedAt: string | null;
  shippedAt: string | null;
  trackingNumber: string | null;
  kind: SaleKind | null;
  /** Número de orden de Palmstreet. */
  orderNumber: string | null;
  /** Cuándo la despachaste en el live (abriste el sobre / la mostraste). */
  dispatchedAt: string | null;
  note: string | null;
  /** Hay repetición del live (se puede ver el clip del despacho). */
  hasVideo: boolean;
  /** Carpeta: lugar y condición de la carta; cómo pagó. */
  spot: string | null;
  condition: string | null;
  paidVia: "mercadopago" | "manual" | null;
  /** Aviso: Mystery sin carta (reembolso) o sigue en la fila del live. */
  flag: "no_card" | "in_queue" | null;
  ref: { orderId?: number; claimId?: number; listId?: number; liveId?: string | null; drawIds?: number[] };
};

export type SaleBuyer = {
  /** "c:<customerId>". */
  key: string;
  customerId: number;
  name: string;
  avatarUrl: string | null;
  /** WhatsApp / usuario que dejó en la carpeta. */
  contact: string | null;
  /** Ciudad, estado de su dirección de envío (si la dejó en /envio). */
  address: string | null;
  /** Sus cuentas (Palmstreet, web, invitado); con 2+ se puede «Separar». */
  identities: { key: string; label: string; kind: "ps" | "u" | "g" }[];
  /** Dirección y guía abierta (lib/shipping/salesShipping): Pedidos manda link, arma la guía y la marca enviada. */
  shipping: BuyerShipping | null;
};

const PALMSTREET = "palmstreet";
const MS_DAY = 24 * 60 * 60 * 1000;

export class SalesError extends Error {}

const psKey = (row: { userId: string | null; username: string }) => `ps:${viewerKeyOf(row)}`;
const folderBuyerKey = (claim: { userId: number | null; guestKey: string | null }) =>
  claim.userId ? `u:${claim.userId}` : `g:${claim.guestKey ?? "?"}`;

const spotOf = (card: { page: number | null; row: number | null; column: number | null } | null | undefined) =>
  card?.page ? `Pág ${card.page}${card.row ? ` · F${card.row}` : ""}${card.column ? ` · C${card.column}` : ""}` : null;

const KIND_OF_SALE_TYPE: Record<string, SaleKind> = { auction: "auction", normal: "fixed", giveaway: "giveaway" };

/** Cuándo pasó a despachada (último cambio a OPENED del historial). */
const dispatchedAtOf = (history: unknown) => {
  if (!Array.isArray(history)) return null;
  const last = [...history].reverse().find((entry) => entry && (entry as { status?: string }).status === "OPENED") as
    | { at?: string }
    | undefined;
  return typeof last?.at === "string" ? last.at : null;
};

const liveLabel = (date: Date) =>
  `Live ${new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "America/Mexico_City" })
    .format(date)
    .replace(".", "")}`;

const num = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** Todo lo vendido desde `days` días atrás (null = todo). */
export async function loadSales(days: number | null) {
  const since = days ? new Date(Date.now() - days * MS_DAY) : undefined;

  const [orders, claims] = await Promise.all([
    prisma.liveStreamOrder.findMany({
      where: {
        platform: PALMSTREET,
        NOT: { liveId: LIVE_SANDBOX_LIVE_ID },
        status: { not: "REJECTED" },
        ...(since ? { createdAt: { gte: since } } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 3000,
    }),
    prisma.userListClaim.findMany({
      where: {
        status: "PAID",
        NOT: { guestKey: { startsWith: RESERVED_KEY_PREFIX } },
        ...(since ? { closedAt: { gte: since } } : {}),
      },
      include: {
        list: { select: { id: true, name: true } },
        listCard: {
          select: { page: true, row: true, column: true, condition: true, card: { select: { name: true, code: true, src: true } } },
        },
        user: { select: { name: true, image: true } },
      },
      orderBy: { closedAt: "desc" },
      take: 3000,
    }),
  ]);

  const liveOrders = orders.filter((order) => !isPlatformVoided(order));
  const orderIds = liveOrders.map((order) => order.id);
  const liveIds = Array.from(new Set(liveOrders.map((order) => order.liveId).filter((id): id is string => Boolean(id))));

  const [draws, lives, checkouts, recordings] = await Promise.all([
    orderIds.length
      ? prisma.mysteryDraw.findMany({ where: { orderId: { in: orderIds } }, orderBy: [{ orderId: "asc" }, { packIndex: "asc" }] })
      : Promise.resolve([]),
    liveIds.length
      ? prisma.liveStreamLive.findMany({ where: { platform: PALMSTREET, liveId: { in: liveIds } }, select: { liveId: true, firstSeenAt: true } })
      : Promise.resolve([]),
    claims.length
      ? prisma.userListCheckout.findMany({
          where: { status: "PAID", claimIds: { hasSome: claims.map((claim) => claim.id) } },
          select: { claimIds: true, items: true, paidAt: true },
        })
      : Promise.resolve([]),
    // Repeticiones que todavía se pueden ver (respaldadas o aún en Palmstreet).
    liveIds.length
      ? prisma.liveStreamRecording.findMany({
          where: { platform: PALMSTREET, liveId: { in: liveIds }, OR: [{ archivedAt: { not: null } }, { goneAt: null }] },
          select: { liveId: true },
        })
      : Promise.resolve([]),
  ]);
  const withVideo = new Set(recordings.map((row) => row.liveId));
  // Lugar en la carpeta de cada carta de Mystery.
  const poolCardIds = draws.map((draw) => draw.poolCardId).filter((id): id is number => id !== null);
  const poolSpots = new Map(
    (poolCardIds.length
      ? await prisma.mysteryPoolCard.findMany({
          where: { id: { in: poolCardIds } },
          select: { id: true, listCard: { select: { page: true, row: true, column: true } } },
        })
      : []
    ).map((row) => [row.id, spotOf(row.listCard)])
  );

  // Mismo usuario de Palmstreet con y sin userId (órdenes viejas): una sola llave.
  const userIdByName = new Map<string, string>();
  for (const order of liveOrders) {
    if (order.userId) userIdByName.set(order.username.toLowerCase(), order.userId);
  }
  const sourceKeyOf = (row: { userId: string | null; username: string }) =>
    psKey({ userId: row.userId ?? userIdByName.get(row.username.toLowerCase()) ?? null, username: row.username });

  const drawsByOrder = new Map<number, typeof draws>();
  for (const draw of draws) drawsByOrder.set(draw.orderId, [...(drawsByOrder.get(draw.orderId) ?? []), draw]);
  const liveStart = new Map(lives.map((live) => [live.liveId, live.firstSeenAt]));

  const saleKeys = [
    ...liveOrders.map((order) => `${drawsByOrder.has(order.id) ? "mystery" : "stream"}:${order.id}`),
    ...claims.map((claim) => `folder:${claim.id}`),
  ];
  const fulfillments = saleKeys.length
    ? await prisma.saleFulfillment.findMany({ where: { saleKey: { in: saleKeys } } })
    : [];
  const fulfillment = new Map(fulfillments.map((row) => [row.saleKey, row]));

  const sales: Sale[] = [];
  const buyerInfo = new Map<string, { name: string; avatarUrl: string | null; contact: string | null; at: number }>();
  const noteBuyer = (key: string, info: { name: string; avatarUrl: string | null; contact: string | null }, at: Date) => {
    const prev = buyerInfo.get(key);
    // El dato más nuevo manda (cambios de nombre / avatar).
    if (!prev || at.getTime() > prev.at) {
      buyerInfo.set(key, {
        name: info.name,
        avatarUrl: info.avatarUrl ?? prev?.avatarUrl ?? null,
        contact: info.contact ?? prev?.contact ?? null,
        at: at.getTime(),
      });
    }
  };

  for (const order of liveOrders) {
    // Sin las devueltas (orden cancelada) ni los "sin carta" ya reembolsados.
    const orderDraws = (drawsByOrder.get(order.id) ?? []).filter((draw) => !draw.returnedAt);
    const isMystery = drawsByOrder.has(order.id);
    // Mystery cancelada o reembolsada completa: ya no es venta.
    if (isMystery && !orderDraws.length) continue;
    const sourceBuyerKey = sourceKeyOf(order);
    noteBuyer(sourceBuyerKey, { name: order.username, avatarUrl: order.avatarUrl, contact: null }, order.createdAt);
    const key = `${isMystery ? "mystery" : "stream"}:${order.id}`;
    const f = fulfillment.get(key);
    const started = order.liveId ? liveStart.get(order.liveId) : null;
    const withCard = orderDraws.filter((draw) => draw.poolCardId !== null);
    const items: SaleItem[] = withCard.map((draw) => ({
      name: draw.cardName ?? "Carta",
      code: draw.cardCode,
      imageUrl: draw.imageUrl,
      valueMxn: draw.valueMxn,
      tier: draw.tier,
      packed: Boolean(draw.packedAt),
      spot: draw.poolCardId ? poolSpots.get(draw.poolCardId) ?? null : null,
    }));
    const packedAt = isMystery
      ? withCard.length && withCard.every((draw) => draw.packedAt)
        ? new Date(Math.max(...withCard.map((draw) => draw.packedAt!.getTime()))).toISOString()
        : null
      : f?.packedAt?.toISOString() ?? null;

    sales.push({
      key,
      channel: isMystery ? "mystery" : "stream",
      buyerKey: sourceBuyerKey,
      sourceBuyerKey,
      at: order.createdAt.toISOString(),
      // Mystery: la carta que le salió (o cuántas); el producto ya lo dice la etiqueta.
      title: isMystery ? (withCard.length === 1 ? items[0].name : `${withCard.length} cartas`) : order.productName,
      origin: started ? liveLabel(started) : order.liveId ? "Live" : "Manual",
      quantity: order.quantity,
      amountMxn: order.priceCents !== null && (order.currency ?? "MXN") === "MXN" ? order.priceCents / 100 : null,
      amountUsd: null,
      imageUrl: items[0]?.imageUrl ?? null,
      items,
      packedAt,
      shippedAt: f?.shippedAt?.toISOString() ?? null,
      trackingNumber: f?.trackingNumber ?? null,
      kind: order.origin === "manual" ? "manual" : order.saleType ? KIND_OF_SALE_TYPE[order.saleType] ?? null : null,
      orderNumber: order.orderNumber,
      dispatchedAt: dispatchedAtOf(order.statusHistory),
      note: order.note,
      hasVideo: Boolean(order.liveId && withVideo.has(order.liveId)),
      spot: null,
      condition: null,
      paidVia: null,
      flag:
        isMystery && withCard.length < orderDraws.length
          ? "no_card"
          : order.status === "PENDING" && !isMystery
            ? "in_queue"
            : null,
      ref: { orderId: order.id, liveId: order.liveId, drawIds: isMystery ? withCard.map((draw) => draw.id) : undefined },
    });
  }

  for (const claim of claims) {
    const sourceBuyerKey = folderBuyerKey(claim);
    const at = claim.closedAt ?? claim.updatedAt;
    noteBuyer(
      sourceBuyerKey,
      { name: claim.name || claim.user?.name || "Comprador", avatarUrl: claim.user?.image ?? null, contact: claim.contact },
      at
    );
    const key = `folder:${claim.id}`;
    const f = fulfillment.get(key);
    // Lo que pagó en pesos (foto del link de Mercado Pago), si pagó por link.
    const checkout = checkouts.find((row) => row.claimIds.includes(claim.id));
    const paidItem = Array.isArray(checkout?.items)
      ? (checkout!.items as { claimId?: number; mxn?: unknown }[]).find((item) => item.claimId === claim.id)
      : undefined;
    const card = claim.listCard?.card;
    sales.push({
      key,
      channel: "folder",
      buyerKey: sourceBuyerKey,
      sourceBuyerKey,
      at: at.toISOString(),
      title: card ? `${card.name}` : "Carta",
      origin: claim.list.name,
      quantity: 1,
      amountMxn: num(paidItem?.mxn),
      amountUsd: paidItem ? null : num(claim.price),
      imageUrl: card?.src ?? null,
      items: card
        ? [{ name: card.name, code: card.code, imageUrl: card.src, valueMxn: null, packed: Boolean(f?.packedAt), spot: spotOf(claim.listCard) }]
        : [],
      packedAt: f?.packedAt?.toISOString() ?? null,
      shippedAt: f?.shippedAt?.toISOString() ?? null,
      trackingNumber: f?.trackingNumber ?? null,
      kind: claim.kind === "cart" ? "cart" : "claim",
      orderNumber: null,
      dispatchedAt: null,
      note: null,
      hasVideo: false,
      spot: spotOf(claim.listCard),
      condition: claim.listCard?.condition ?? null,
      paidVia: checkout ? "mercadopago" : "manual",
      flag: null,
      ref: { claimId: claim.id, listId: claim.listId },
    });
  }

  sales.sort((a, b) => b.at.localeCompare(a.at));

  // Cliente de cada comprador (se crea la primera vez) y ventas agrupadas por cliente.
  const customerOf = await ensureCustomers(
    Array.from(buyerInfo.entries()).map(([key, info]) => ({ key, label: info.name, avatarUrl: info.avatarUrl }))
  );
  for (const sale of sales) {
    const id = customerOf.get(sale.sourceBuyerKey);
    if (id) sale.buyerKey = `c:${id}`;
  }
  const customerIds = Array.from(new Set(Array.from(customerOf.values())));
  const customers = customerIds.length
    ? await prisma.customer.findMany({
        where: { id: { in: customerIds } },
        select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } },
      })
    : [];

  // Dirección de envío de cualquiera de sus cuentas de Palmstreet.
  const viewerKeys = customers.flatMap((c) =>
    c.identities.map((i) => viewerKeyOfIdentity(i.key)).filter((k): k is string => Boolean(k))
  );
  const addresses = viewerKeys.length
    ? await prisma.shippingAddress.findMany({
        where: { platform: PALMSTREET, buyerKey: { in: viewerKeys } },
        select: { buyerKey: true, city: true, state: true },
      })
    : [];
  const addressOf = new Map(addresses.map((row) => [`ps:${row.buyerKey}`, `${row.city}, ${row.state}`]));
  const shippingOf = await shippingForCustomers(
    customers.map((c) => ({ customerId: c.id, identities: c.identities }))
  ).catch((error) => {
    console.error("[sales] shipping:", error);
    return new Map<number, BuyerShipping>();
  });

  const buyers: SaleBuyer[] = customers.map((customer) => {
    const infos = customer.identities
      .map((i) => buyerInfo.get(i.key))
      .filter((info): info is NonNullable<typeof info> => Boolean(info));
    return {
      key: `c:${customer.id}`,
      customerId: customer.id,
      name: customer.name,
      avatarUrl: customer.avatarUrl ?? infos.find((info) => info.avatarUrl)?.avatarUrl ?? null,
      contact: infos.find((info) => info.contact)?.contact ?? null,
      address: customer.identities.map((i) => addressOf.get(i.key)).find(Boolean) ?? null,
      identities: customer.identities.map((i) => ({ key: i.key, label: i.label, kind: kindOf(i.key) })),
      shipping: shippingOf.get(customer.id) ?? null,
    };
  });

  return { sales, buyers, days };
}

// ─── Acciones ─────────────────────────────────────────────────────────────

const KEY_RE = /^(stream|mystery|folder):\d+$/;

function parseKeys(value: unknown) {
  const keys = Array.isArray(value) ? value.filter((key): key is string => typeof key === "string" && KEY_RE.test(key)) : [];
  if (!keys.length) throw new SalesError("Elige qué ventas");
  if (keys.length > 500) throw new SalesError("Demasiadas a la vez");
  return Array.from(new Set(keys));
}

/** Empacado sí/no. Mystery = sus cartas (mismo dato que /studio/mystery → Empaque). */
export async function setPacked(rawKeys: unknown, packed: boolean) {
  const keys = parseKeys(rawKeys);
  const mysteryOrders = keys.filter((key) => key.startsWith("mystery:")).map((key) => Number(key.split(":")[1]));
  const others = keys.filter((key) => !key.startsWith("mystery:"));
  let count = 0;
  if (mysteryOrders.length) {
    const draws = await prisma.mysteryDraw.findMany({
      where: { orderId: { in: mysteryOrders }, poolCardId: { not: null }, returnedAt: null },
      select: { id: true },
    });
    if (draws.length) count += await packMysteryDraws(draws.map((draw) => draw.id), packed);
  }
  for (const saleKey of others) {
    await prisma.saleFulfillment.upsert({
      where: { saleKey },
      create: { saleKey, packedAt: packed ? new Date() : null },
      // Si ya estaba empacada no se mueve la hora.
      update: packed ? {} : { packedAt: null },
    });
    if (packed) {
      await prisma.saleFulfillment.updateMany({ where: { saleKey, packedAt: null }, data: { packedAt: new Date() } });
    }
    count += 1;
  }
  return count;
}

/** Enviado sí/no (con número de guía opcional, el mismo para todo el paquete). */
export async function setShipped(rawKeys: unknown, shipped: boolean, trackingNumber?: unknown) {
  const keys = parseKeys(rawKeys);
  const tracking =
    typeof trackingNumber === "string" && trackingNumber.trim() ? trackingNumber.trim().slice(0, 80) : null;
  const now = new Date();
  await prisma.$transaction(
    keys.map((saleKey) =>
      prisma.saleFulfillment.upsert({
        where: { saleKey },
        create: { saleKey, shippedAt: shipped ? now : null, trackingNumber: shipped ? tracking : null },
        update: shipped ? { shippedAt: now, ...(tracking ? { trackingNumber: tracking } : {}) } : { shippedAt: null, trackingNumber: null },
      })
    )
  );
  return keys.length;
}

const CUSTOMER_KEY_RE = /^c:(\d+)$/;
const customerIdOf = (value: unknown) => {
  const match = typeof value === "string" ? CUSTOMER_KEY_RE.exec(value) : null;
  if (!match) throw new SalesError("Cliente inválido");
  return Number(match[1]);
};

/** «Es la misma persona»: el cliente `from` se une a `into` (en toda la app). */
export async function mergeBuyers(from: unknown, into: unknown) {
  try {
    await mergeCustomers(customerIdOf(from), customerIdOf(into));
  } catch (error) {
    if (error instanceof CustomerError) throw new SalesError(error.message);
    throw error;
  }
}

/** Separa una cuenta ("ps:…", "u:…", "g:…") de su cliente. */
export async function unmergeBuyer(key: unknown) {
  try {
    await splitIdentity(String(key ?? ""));
  } catch (error) {
    if (error instanceof CustomerError) throw new SalesError(error.message);
    throw error;
  }
}
