import { SHOP_TZ } from "@/lib/time/shopZone";
import prisma from "@/lib/prisma";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { packMysteryDraws } from "@/lib/live-stream/mystery";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { isMysteryProduct } from "@/lib/live-overlay/mystery";
import { isPlatformVoided } from "@/lib/live-stream/types";
import { RESERVED_KEY_PREFIX } from "@/lib/lists/claims";
import { shippingForCustomers, type BuyerShipping } from "@/lib/shipping/salesShipping";
import {
  CustomerError,
  ensureCustomers,
  kindOf,
  mergeCustomers,
  splitIdentity,
} from "@/lib/customers";

/**
 * Centro de ventas (/studio/pedidos): junta lo vendido por los tres caminos y su
 * empaque/envío.
 *
 *   stream  → LiveStreamOrder de Palmstreet (producto), sin las de Mystery
 *   mystery → LiveStreamOrder con sorteos (MysteryDraw): una venta por orden, con sus cartas
 *   folder  → UserListClaim PAID de una carpeta (apartado o carrito), sin las reservas del pool
 *   game    → GamePrize WON (carta ganada en un juego de Ohara chan): sin monto, se empaca y envía igual
 *   reward  → BerryRedemption ACTIVE (canje de Berries): sin monto, se empaca y envía igual
 *
 * Empacado: SaleFulfillment.packedAt (Mystery: MysteryDraw.packedAt, el mismo dato
 * que la pestaña Empaque de /studio/mystery). Enviado: SaleFulfillment.shippedAt.
 * Compradores: cada venta trae la identidad del canal ("ps:…", "u:…", "g:…") y se
 * agrupa por su Cliente (lib/customers): `buyerKey` = "c:<customerId>".
 */

/** reward = canje de Berries (lib/berries/rewards.ts): se empaca y envía como Mystery y Carpeta. */
/** game = premio físico ganado en un juego (lib/chests/prizes.ts): igual que un canje. */
export type SaleChannel = "stream" | "mystery" | "folder" | "reward" | "game";

export type SaleItem = {
  name: string;
  code: string | null;
  imageUrl: string | null;
  valueMxn: number | null;
  tier?: string;
  packed: boolean;
  /** Dónde está en la carpeta ("Pág 9 · F2 · C1"), para sacarla al empacar. */
  spot: string | null;
  /** Mystery: cada carta se empaca sola (`draw:<id>` en `setPacked`). */
  drawId?: number;
  /** Premio que no es carta (sobre sellado, caja…): en la lista por carta va al final. */
  product?: boolean;
  packedAt?: string | null;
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
  ref: { orderId?: number; claimId?: number; listId?: number; liveId?: string | null; drawIds?: number[]; redemptionId?: number; prizeId?: number };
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
  identities: { key: string; label: string; kind: "ps" | "u" | "g" | "tt" }[];
  /** Dirección y guía abierta (lib/shipping/salesShipping): Pedidos manda link, arma la guía y la marca enviada. */
  shipping: BuyerShipping | null;
};

const PALMSTREET = "palmstreet";
const MS_DAY = 24 * 60 * 60 * 1000;

export class SalesError extends Error {}

const psKey = (row: { userId: string | null; username: string }) => `ps:${viewerKeyOf(row)}`;
/** Venta a mano (`buyerKey`, a quien el dueño se la vendió) → cuenta web → invitado. */
const folderBuyerKey = (claim: { userId: number | null; guestKey: string | null; buyerKey: string | null }) =>
  claim.buyerKey ?? (claim.userId ? `u:${claim.userId}` : `g:${claim.guestKey ?? "?"}`);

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
  `Live ${new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: SHOP_TZ })
    .format(date)
    .replace(".", "")}`;

const num = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** Todo lo vendido desde `days` días atrás (null = todo). */
export async function loadSales(
  days: number | null,
  options?: { customerId?: number; includeShipping?: boolean }
) {
  const since = days ? new Date(Date.now() - days * MS_DAY) : undefined;
  const includeShipping = options?.includeShipping !== false;
  const scopedCustomerId = options?.customerId;

  // Si solo queremos un cliente (ficha o ?customer=), acotamos los queries en SQL a sus identidades.
  let orderScope: Record<string, unknown> | null = null;
  let claimScope: Record<string, unknown> | null = null;
  let skipOrders = false;
  let skipClaims = false;
  let redemptionScope: Record<string, unknown> | null = null;
  if (scopedCustomerId) {
    const identities = await prisma.customerIdentity.findMany({
      where: { customerId: scopedCustomerId },
      select: { key: true, label: true },
    });
    const psUserIds: string[] = [];
    const psNames = new Set<string>();
    const webUserIds: number[] = [];
    const guestKeys: string[] = [];
    for (const identity of identities) {
      if (identity.key.startsWith("ps:")) {
        const vk = identity.key.slice(3);
        if (vk.startsWith("name:")) psNames.add(vk.slice(5));
        else psUserIds.push(vk);
        const cleanLabel = identity.label.trim().replace(/^@+/, "");
        if (cleanLabel) psNames.add(cleanLabel);
      } else if (identity.key.startsWith("u:")) {
        const uid = Number(identity.key.slice(2));
        if (Number.isInteger(uid) && uid > 0) webUserIds.push(uid);
      } else if (identity.key.startsWith("g:")) {
        guestKeys.push(identity.key.slice(2));
      }
    }
    const orderOr = [
      ...(psUserIds.length ? [{ userId: { in: psUserIds } }] : []),
      ...(psNames.size ? [{ username: { in: Array.from(psNames), mode: "insensitive" as const } }] : []),
    ];
    if (orderOr.length) orderScope = { OR: orderOr };
    else skipOrders = true;

    const claimOr = [
      ...(webUserIds.length ? [{ userId: { in: webUserIds } }] : []),
      ...(guestKeys.length ? [{ guestKey: { in: guestKeys } }] : []),
      { buyerKey: { in: identities.map((identity) => identity.key) } },
    ];
    if (claimOr.length) claimScope = { OR: claimOr };
    else skipClaims = true;
    redemptionScope = { OR: [{ customerId: scopedCustomerId }, { buyerKey: { in: identities.map((identity) => identity.key) } }] };
  }

  const [orders, claims, redemptions, prizes] = await Promise.all([
    skipOrders
      ? Promise.resolve([])
      : prisma.liveStreamOrder.findMany({
          where: {
            platform: PALMSTREET,
            NOT: { liveId: LIVE_SANDBOX_LIVE_ID },
            status: { not: "REJECTED" },
            // Lo que el dueño mete a mano en la fila es solo para el live: no es una compra (la de verdad llega sola de Palmstreet).
            origin: { not: "manual" },
            ...(since ? { createdAt: { gte: since } } : {}),
            ...(orderScope ?? {}),
          },
          select: {
            id: true,
            liveId: true,
            userId: true,
            username: true,
            avatarUrl: true,
            productName: true,
            quantity: true,
            priceCents: true,
            currency: true,
            status: true,
            orderNumber: true,
            statusHistory: true,
            note: true,
            origin: true,
            saleType: true,
            platformStatus: true,
            paymentStatus: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 3000,
        }),
    skipClaims
      ? Promise.resolve([])
      : prisma.userListClaim.findMany({
          where: {
            status: "PAID",
            NOT: { guestKey: { startsWith: RESERVED_KEY_PREFIX } },
            ...(since ? { closedAt: { gte: since } } : {}),
            ...(claimScope ?? {}),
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
    prisma.berryRedemption.findMany({
      where: { status: "ACTIVE", ...(since ? { createdAt: { gte: since } } : {}), ...(redemptionScope ?? {}) },
      orderBy: { createdAt: "desc" },
      take: 3000,
    }),
    prisma.gamePrize.findMany({
      where: { status: "WON", customerId: scopedCustomerId ?? { not: null }, ...(since ? { wonAt: { gte: since } } : {}) },
      orderBy: { wonAt: "desc" },
      take: 3000,
    }),
  ]);

  const liveOrders = orders.filter((order) => !isPlatformVoided(order));
  const orderIds = liveOrders.map((order) => order.id);
  const liveIds = Array.from(new Set(liveOrders.map((order) => order.liveId).filter((id): id is string => Boolean(id))));

  const [draws, lives, checkouts, recordings] = await Promise.all([
    orderIds.length
      ? prisma.mysteryDraw.findMany({
          where: { orderId: { in: orderIds } },
          select: {
            id: true,
            orderId: true,
            poolCardId: true,
            cardName: true,
            cardCode: true,
            imageUrl: true,
            valueMxn: true,
            tier: true,
            rarity: true,
            packedAt: true,
            returnedAt: true,
          },
          orderBy: [{ orderId: "asc" }, { packIndex: "asc" }],
        })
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

  // Mismo usuario de Palmstreet con y sin userId (órdenes viejas): una sola llave.
  const userIdByName = new Map<string, string>();
  for (const order of liveOrders) {
    if (order.userId) userIdByName.set(order.username.toLowerCase(), order.userId);
  }
  const sourceKeyOf = (row: { userId: string | null; username: string }) =>
    psKey({ userId: row.userId ?? userIdByName.get(row.username.toLowerCase()) ?? null, username: row.username });

  const drawsByOrder = new Map<number, (typeof draws)[number][]>();
  for (const draw of draws) {
    const list = drawsByOrder.get(draw.orderId);
    if (list) list.push(draw);
    else drawsByOrder.set(draw.orderId, [draw]);
  }
  const liveStart = new Map(lives.map((live) => [live.liveId, live.firstSeenAt]));
  const checkoutByClaim = new Map<number, (typeof checkouts)[number]>();
  for (const row of checkouts) {
    for (const cid of row.claimIds) {
      if (!checkoutByClaim.has(cid)) checkoutByClaim.set(cid, row);
    }
  }

  // Lugar en la carpeta de cada carta de Mystery + estados de empaque/envío en paralelo.
  const poolCardIds = Array.from(new Set(draws.map((draw) => draw.poolCardId).filter((id): id is number => id !== null)));
  const saleKeys = [
    ...liveOrders.map((order) => `${drawsByOrder.has(order.id) ? "mystery" : "stream"}:${order.id}`),
    ...claims.map((claim) => `folder:${claim.id}`),
    ...redemptions.map((row) => `reward:${row.id}`),
    ...prizes.map((row) => `game:${row.id}`),
  ];
  const [poolCardRows, fulfillments] = await Promise.all([
    poolCardIds.length
      ? prisma.mysteryPoolCard.findMany({
          where: { id: { in: poolCardIds } },
          select: { id: true, listCard: { select: { page: true, row: true, column: true } } },
        })
      : Promise.resolve([]),
    saleKeys.length
      ? prisma.saleFulfillment.findMany({ where: { saleKey: { in: saleKeys } } })
      : Promise.resolve([]),
  ]);
  const poolSpots = new Map(poolCardRows.map((row) => [row.id, spotOf(row.listCard)]));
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
      drawId: draw.id,
      packedAt: draw.packedAt?.toISOString() ?? null,
      ...(isMysteryProduct(draw) ? { product: true } : {}),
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
    const checkout = checkoutByClaim.get(claim.id);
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
      // Con link de Mercado Pago: lo que pagó en pesos. Sin link (venta a mano): su precio en su moneda.
      amountMxn: paidItem ? num(paidItem.mxn) : claim.currency?.toUpperCase() === "MXN" ? num(claim.price) : null,
      amountUsd: paidItem || claim.currency?.toUpperCase() === "MXN" ? null : num(claim.price),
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

  // Canjes de Berries: el premio se empaca y se envía como cualquier venta (sin monto: lo pagó con puntos).
  if (redemptions.length) {
    const labels = await prisma.customerIdentity.findMany({
      where: { key: { in: Array.from(new Set(redemptions.map((row) => row.buyerKey))) } },
      select: { key: true, label: true, customer: { select: { avatarUrl: true } } },
    });
    const labelOf = new Map(labels.map((row) => [row.key, row]));
    for (const row of redemptions) {
      const identity = labelOf.get(row.buyerKey);
      noteBuyer(row.buyerKey, { name: identity?.label ?? "Cliente", avatarUrl: identity?.customer.avatarUrl ?? null, contact: null }, row.createdAt);
      const key = `reward:${row.id}`;
      const f = fulfillment.get(key);
      sales.push({
        key,
        channel: "reward",
        buyerKey: row.buyerKey,
        sourceBuyerKey: row.buyerKey,
        at: row.createdAt.toISOString(),
        title: row.name,
        origin: "Canje de Berries",
        quantity: 1,
        amountMxn: null,
        amountUsd: null,
        imageUrl: row.imageUrl,
        items: [{ name: row.name, code: null, imageUrl: row.imageUrl, valueMxn: null, packed: Boolean(f?.packedAt), spot: null, product: true }],
        packedAt: f?.packedAt?.toISOString() ?? null,
        shippedAt: f?.shippedAt?.toISOString() ?? null,
        trackingNumber: f?.trackingNumber ?? null,
        kind: null,
        orderNumber: null,
        dispatchedAt: null,
        note: `${row.cost.toLocaleString("es-MX")} Berries`,
        hasVideo: false,
        spot: null,
        condition: null,
        paidVia: null,
        flag: null,
        ref: { redemptionId: row.id },
      });
    }
  }

  // Cartas ganadas jugando: a nombre de cualquiera de sus cuentas (de preferencia la de Palmstreet).
  if (prizes.length) {
    const winners = await prisma.customer.findMany({
      where: { id: { in: Array.from(new Set(prizes.map((row) => row.customerId!))) } },
      select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } },
    });
    const winnerOf = new Map(winners.map((row) => [row.id, row]));
    for (const row of prizes) {
      const winner = winnerOf.get(row.customerId!);
      const identity = winner?.identities.find((i) => i.key.startsWith("ps:")) ?? winner?.identities[0];
      if (!winner || !identity) continue;
      const at = row.wonAt ?? row.createdAt;
      noteBuyer(identity.key, { name: identity.label || winner.name, avatarUrl: winner.avatarUrl, contact: null }, at);
      const key = `game:${row.id}`;
      const f = fulfillment.get(key);
      sales.push({
        key,
        channel: "game",
        buyerKey: identity.key,
        sourceBuyerKey: identity.key,
        at: at.toISOString(),
        title: row.name,
        origin: "Premio de un juego",
        quantity: 1,
        amountMxn: null,
        amountUsd: null,
        imageUrl: row.imageUrl,
        items: [{ name: row.name, code: row.code || null, imageUrl: row.imageUrl, valueMxn: null, packed: Boolean(f?.packedAt), spot: null, ...(row.cardId ? {} : { product: true }) }],
        packedAt: f?.packedAt?.toISOString() ?? null,
        shippedAt: f?.shippedAt?.toISOString() ?? null,
        trackingNumber: f?.trackingNumber ?? null,
        kind: null,
        orderNumber: null,
        dispatchedAt: null,
        note: null,
        hasVideo: false,
        spot: null,
        condition: null,
        paidVia: null,
        flag: null,
        ref: { prizeId: row.id },
      });
    }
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

  // Dirección y guía de cada cliente (se omite cuando el llamador no usa shipping).
  const shippingOf =
    includeShipping && customers.length
      ? await shippingForCustomers(
          customers.map((c) => ({ customerId: c.id, identities: c.identities }))
        ).catch((error) => {
          console.error("[sales] shipping:", error);
          return new Map<number, BuyerShipping>();
        })
      : new Map<number, BuyerShipping>();

  const buyers: SaleBuyer[] = customers.map((customer) => {
    const infos = customer.identities
      .map((i) => buyerInfo.get(i.key))
      .filter((info): info is NonNullable<typeof info> => Boolean(info));
    const ship = shippingOf.get(customer.id) ?? null;
    const addr = ship?.address;
    return {
      key: `c:${customer.id}`,
      customerId: customer.id,
      name: customer.name,
      avatarUrl: customer.avatarUrl ?? infos.find((info) => info.avatarUrl)?.avatarUrl ?? null,
      contact: infos.find((info) => info.contact)?.contact ?? null,
      address: addr ? `${addr.city}, ${addr.state}` : null,
      identities: customer.identities.map((i) => ({ key: i.key, label: i.label, kind: kindOf(i.key) })),
      shipping: ship,
    };
  });

  if (scopedCustomerId) {
    const targetKey = `c:${scopedCustomerId}`;
    return {
      sales: sales.filter((s) => s.buyerKey === targetKey),
      buyers: buyers.filter((b) => b.key === targetKey),
      days,
    };
  }

  return { sales, buyers, days };
}

// ─── Acciones ─────────────────────────────────────────────────────────────

const KEY_RE = /^(stream|mystery|folder|reward|game):\d+$/;
/** Solo para empacar: una carta de un Mystery (`draw:<MysteryDraw.id>`). */
const DRAW_KEY_RE = /^draw:\d+$/;

function parseKeys(value: unknown, allowDraw = false) {
  const valid = (key: string) => KEY_RE.test(key) || (allowDraw && DRAW_KEY_RE.test(key));
  const keys = Array.isArray(value) ? value.filter((key): key is string => typeof key === "string" && valid(key)) : [];
  if (!keys.length) throw new SalesError("Elige qué ventas");
  if (keys.length > 500) throw new SalesError("Demasiadas a la vez");
  return Array.from(new Set(keys));
}

/** Empacado sí/no. Mystery = sus cartas (mismo dato que /studio/mystery → Empaque). */
export async function setPacked(rawKeys: unknown, packed: boolean) {
  const keys = parseKeys(rawKeys, true);
  const mysteryOrders = keys.filter((key) => key.startsWith("mystery:")).map((key) => Number(key.split(":")[1]));
  const drawIds = keys.filter((key) => key.startsWith("draw:")).map((key) => Number(key.split(":")[1]));
  const others = keys.filter((key) => !key.startsWith("mystery:") && !key.startsWith("draw:"));
  let count = 0;
  // Carta por carta (Empaque): `packMysteryDraws` solo toca cartas que siguen siendo de un sorteo (no devueltas).
  if (drawIds.length) count += await packMysteryDraws(drawIds, packed);
  if (mysteryOrders.length) {
    const draws = await prisma.mysteryDraw.findMany({
      where: { orderId: { in: mysteryOrders }, poolCardId: { not: null }, returnedAt: null },
      select: { id: true },
    });
    if (draws.length) count += await packMysteryDraws(draws.map((draw) => draw.id), packed);
  }
  if (others.length) {
    const now = new Date();
    if (packed) {
      // Crea las faltantes con packedAt = now y solo rellena las que aún estaban null (sin pisar horas previas).
      await prisma.saleFulfillment.createMany({
        data: others.map((saleKey) => ({ saleKey, packedAt: now })),
        skipDuplicates: true,
      });
      await prisma.saleFulfillment.updateMany({
        where: { saleKey: { in: others }, packedAt: null },
        data: { packedAt: now },
      });
    } else {
      await prisma.saleFulfillment.updateMany({
        where: { saleKey: { in: others } },
        data: { packedAt: null },
      });
    }
    count += others.length;
  }
  return count;
}

/** Enviado sí/no (con número de guía opcional, el mismo para todo el paquete). */
export async function setShipped(rawKeys: unknown, shipped: boolean, trackingNumber?: unknown) {
  const keys = parseKeys(rawKeys);
  const tracking =
    typeof trackingNumber === "string" && trackingNumber.trim() ? trackingNumber.trim().slice(0, 80) : null;
  const now = new Date();
  if (shipped) {
    await prisma.saleFulfillment.createMany({
      data: keys.map((saleKey) => ({ saleKey, shippedAt: now, trackingNumber: tracking })),
      skipDuplicates: true,
    });
    await prisma.saleFulfillment.updateMany({
      where: { saleKey: { in: keys } },
      data: { shippedAt: now, ...(tracking ? { trackingNumber: tracking } : {}) },
    });
  } else {
    await prisma.saleFulfillment.updateMany({
      where: { saleKey: { in: keys } },
      data: { shippedAt: null, trackingNumber: null },
    });
  }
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
