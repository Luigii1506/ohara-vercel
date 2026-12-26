import { isPurchase } from "@/lib/sales/packing";
import { dayIn } from "@/lib/time/shopZone";
import prisma from "@/lib/prisma";
import type { Sale } from "@/lib/sales/center";
import type { PalmstreetAccounts } from "@/lib/berries";

/**
 * «Tus compras» de /perfil (dueño 2026-12-21: «quiero ver mis compras de la Palmera… sin mostrar dinero»): TODO lo que
 * se llevó —lives de Palmstreet (también lo de antes de que Ohara leyera el live, del export de órdenes), Mystery y
 * carpetas— agrupado por día. Solo QUÉ es: nunca precios, totales ni valores de cartas.
 */

export type PurchaseChannel = "palmstreet" | "mystery" | "folder";

export type PurchaseCard = { name: string; code: string | null; imageUrl: string | null; hit: boolean };

export type PurchaseLine = {
  key: string;
  channel: PurchaseChannel;
  /** Palmstreet: el producto · Mystery: «Mystery pack» · Carpeta: el nombre de la carpeta. */
  title: string;
  /** Piezas (sobres, productos o cartas). */
  quantity: number;
  /** Órdenes que se juntaron en esta línea (mismo producto el mismo día). */
  orders: number;
  /** Subasta / regalo del live. */
  tag: "auction" | "giveaway" | null;
  /** Mystery y carpetas: las cartas que se llevó. */
  cards: PurchaseCard[];
  imageUrl: string | null;
};

export type PurchaseDay = { day: string; lines: PurchaseLine[] };

export type PurchaseHistory = {
  days: PurchaseDay[];
  counts: { palmstreet: number; mystery: number; folder: number };
  /** Órdenes distintas en total (para «Tus números»). */
  orders: number;
};

const norm = (s: string) => s.trim().replace(/\s+/g, " ");

const MAX_CARDS_PER_LINE = 40;

/** `timeZone` = la de la persona: cada compra cae en SU día (hora local). */
export async function purchaseHistoryOf(sales: Sale[], ps: PalmstreetAccounts, timeZone?: string | null): Promise<PurchaseHistory> {
  const dayOf = (at: string | Date) => dayIn(at, timeZone);
  // Export de Palmstreet: solo lo que NO vimos en vivo (lo visto ya viene en `sales`, con sus cartas) y sin canceladas.
  const seenOrders = new Set(sales.map((sale) => sale.orderNumber).filter((n): n is string => Boolean(n)));
  const rows =
    ps.viewerKeys.length || ps.names.length
      ? await prisma.platformOrderRecord.findMany({
          where: {
            platform: "palmstreet",
            liveOrderId: null,
            OR: [
              ...(ps.viewerKeys.length ? [{ buyerKey: { in: ps.viewerKeys } }] : []),
              ...(ps.names.length ? [{ username: { in: ps.names, mode: "insensitive" as const } }] : []),
            ],
          },
          select: { orderNumber: true, orderedAt: true, itemTitle: true, quantity: true, status: true },
          take: 2000,
        })
      : [];

  type Draft = PurchaseLine & { at: string; orderSet: Set<string> };
  const byDay = new Map<string, Map<string, Draft>>();
  const lineFor = (day: string, id: string, at: string, make: () => PurchaseLine) => {
    const lines = byDay.get(day) ?? new Map<string, Draft>();
    byDay.set(day, lines);
    let line = lines.get(id);
    if (!line) {
      line = { ...make(), at, orderSet: new Set() };
      lines.set(id, line);
    }
    if (at > line.at) line.at = at;
    return line;
  };

  const counts = { palmstreet: 0, mystery: 0, folder: 0 };
  const allOrders = new Set<string>();
  const palmstreetOrders = new Set<string>();

  for (const sale of sales) {
    if (sale.flag === "no_card" || !isPurchase(sale)) continue;
    const day = dayOf(sale.at);
    const orderId = sale.orderNumber ?? sale.key;
    allOrders.add(orderId);
    if (sale.channel === "stream") {
      const title = norm(sale.title);
      const tag = sale.kind === "auction" || sale.kind === "giveaway" ? sale.kind : null;
      const line = lineFor(day, `p:${title}:${tag ?? ""}`, sale.at, () => ({
        key: `${day}:p:${title}:${tag ?? ""}`,
        channel: "palmstreet",
        title,
        quantity: 0,
        orders: 0,
        tag,
        cards: [],
        imageUrl: sale.imageUrl,
      }));
      line.quantity += Math.max(1, sale.quantity);
      line.orderSet.add(orderId);
      palmstreetOrders.add(orderId);
      continue;
    }
    const isMystery = sale.channel === "mystery";
    const id = isMystery ? "m" : `f:${sale.ref.listId ?? sale.origin}`;
    const line = lineFor(day, id, sale.at, () => ({
      key: `${day}:${id}`,
      channel: isMystery ? "mystery" : "folder",
      title: isMystery ? "Mystery pack" : sale.origin || "Carpeta",
      quantity: 0,
      orders: 0,
      tag: null,
      cards: [],
      imageUrl: null,
    }));
    line.orderSet.add(orderId);
    for (const item of sale.items) {
      line.quantity += 1;
      if (isMystery) counts.mystery += 1;
      else counts.folder += 1;
      if (line.cards.length < MAX_CARDS_PER_LINE) {
        line.cards.push({ name: item.name, code: item.code, imageUrl: item.imageUrl, hit: item.tier === "hit" });
      }
    }
    if (!sale.items.length) line.quantity += Math.max(1, sale.quantity);
    if (!line.imageUrl) line.imageUrl = sale.imageUrl ?? sale.items.find((item) => item.imageUrl)?.imageUrl ?? null;
  }

  for (const row of rows) {
    if (seenOrders.has(row.orderNumber)) continue;
    if ((row.status ?? "").toLowerCase().startsWith("cancel")) continue;
    const at = row.orderedAt.toISOString();
    const day = dayOf(row.orderedAt);
    const title = norm(row.itemTitle);
    const line = lineFor(day, `p:${title}:`, at, () => ({
      key: `${day}:p:${title}:`,
      channel: "palmstreet",
      title,
      quantity: 0,
      orders: 0,
      tag: null,
      cards: [],
      imageUrl: null,
    }));
    line.quantity += Math.max(1, row.quantity);
    line.orderSet.add(row.orderNumber);
    palmstreetOrders.add(row.orderNumber);
    allOrders.add(row.orderNumber);
  }

  counts.palmstreet = palmstreetOrders.size;
  const ORDER: Record<PurchaseChannel, number> = { mystery: 0, folder: 1, palmstreet: 2 };
  const days = Array.from(byDay.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([day, lines]) => ({
      day,
      lines: Array.from(lines.values())
        .sort((a, b) => ORDER[a.channel] - ORDER[b.channel] || b.quantity - a.quantity || a.title.localeCompare(b.title))
        .map(({ at: _at, orderSet, ...line }) => ({ ...line, orders: orderSet.size })),
    }));

  return { days, counts, orders: allOrders.size };
}
