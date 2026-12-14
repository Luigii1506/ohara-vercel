import prisma from "@/lib/prisma";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { isVipActive, listVips, normalizeVipName, type LiveStreamVipRow } from "@/lib/live-stream/vips";
import type { LiveViewerProfile } from "@/lib/live-assistant/types";
import { loadSales, type Sale } from "@/lib/sales/center";
import { kindOf, type IdentityKind } from "./index";

/**
 * Lo que la app sabe de cada cliente, de todas sus cuentas juntas: compras
 * (lib/sales/center), chat, perfil de Muse (LiveViewer), VIP, dirección y guías.
 * Solo ADMIN. La dirección y el contacto nunca salen hacia Muse.
 */

const PALMSTREET = "palmstreet";

type IdentityRow = { key: string; label: string };

/** Cuentas de Palmstreet de un cliente: ids, nombres y llaves de espectador. */
function palmstreetOf(identities: IdentityRow[]) {
  const viewerKeys: string[] = [];
  const userIds: string[] = [];
  const names = new Set<string>();
  for (const identity of identities) {
    if (!identity.key.startsWith("ps:")) continue;
    const viewerKey = identity.key.slice(3);
    viewerKeys.push(viewerKey);
    if (viewerKey.startsWith("name:")) names.add(viewerKey.slice(5));
    else userIds.push(viewerKey);
    names.add(normalizeVipName(identity.label));
  }
  return { viewerKeys, userIds, names: Array.from(names).filter(Boolean) };
}

/** VIPs de la lista que son de este cliente (por id, o por nombre si el VIP no tiene id). */
function vipsOf(vips: LiveStreamVipRow[], ps: ReturnType<typeof palmstreetOf>) {
  return vips.filter((vip) =>
    vip.userId ? ps.userIds.includes(vip.userId) : ps.names.includes(normalizeVipName(vip.username))
  );
}

export type CustomerStats = {
  salesCount: number;
  totalMxn: number;
  toPack: number;
  toShip: number;
  lastSaleAt: string | null;
};

const statsOf = (sales: Sale[]): CustomerStats => {
  const real = sales.filter((sale) => !(sale.channel === "mystery" && sale.items.length === 0));
  return {
    salesCount: real.length,
    totalMxn: real.reduce((sum, sale) => sum + (sale.amountMxn ?? 0), 0),
    toPack: real.filter((sale) => !sale.packedAt && !sale.shippedAt).length,
    toShip: real.filter((sale) => !sale.shippedAt).length,
    lastSaleAt: real[0]?.at ?? null,
  };
};

export type CustomerListItem = {
  id: number;
  name: string;
  avatarUrl: string | null;
  identities: { key: string; label: string; kind: IdentityKind }[];
  stats: CustomerStats;
  vip: boolean;
  hasAddress: boolean;
  hasMuse: boolean;
  messages: number;
  lastSeenAt: string | null;
  hasNotes: boolean;
};

/** Todos los clientes con sus números (Ventas los crea al verlos por primera vez). */
export async function listCustomers(): Promise<CustomerListItem[]> {
  const { sales } = await loadSales(null);
  const [customers, vips, addresses, viewers] = await Promise.all([
    prisma.customer.findMany({
      where: { mergedIntoId: null },
      select: { id: true, name: true, avatarUrl: true, ownerNotes: true, identities: { select: { key: true, label: true } } },
    }),
    listVips(),
    prisma.shippingAddress.findMany({ where: { platform: PALMSTREET }, select: { buyerKey: true } }),
    prisma.liveViewer.findMany({
      where: { platform: PALMSTREET },
      select: { viewerKey: true, messageCount: true, lastSeenAt: true, profile: true, optOut: true },
    }),
  ]);
  const salesBy = new Map<string, Sale[]>();
  for (const sale of sales) salesBy.set(sale.buyerKey, [...(salesBy.get(sale.buyerKey) ?? []), sale]);
  const withAddress = new Set(addresses.map((row) => row.buyerKey));
  const viewerBy = new Map(viewers.map((row) => [row.viewerKey, row]));
  const activeVips = vips.filter((vip) => isVipActive(vip));

  return customers
    .map((customer) => {
      const ps = palmstreetOf(customer.identities);
      const seen = ps.viewerKeys.map((key) => viewerBy.get(key)).filter((row): row is NonNullable<typeof row> => Boolean(row));
      const lastSeen = seen.map((row) => row.lastSeenAt.getTime()).sort((a, b) => b - a)[0];
      return {
        id: customer.id,
        name: customer.name,
        avatarUrl: customer.avatarUrl,
        identities: customer.identities.map((i) => ({ ...i, kind: kindOf(i.key) })),
        stats: statsOf(salesBy.get(`c:${customer.id}`) ?? []),
        vip: vipsOf(activeVips, ps).length > 0,
        hasAddress: ps.viewerKeys.some((key) => withAddress.has(key)),
        hasMuse: seen.some((row) => row.profile && !row.optOut),
        messages: seen.reduce((sum, row) => sum + row.messageCount, 0),
        lastSeenAt: lastSeen ? new Date(lastSeen).toISOString() : null,
        hasNotes: Boolean(customer.ownerNotes),
      };
    })
    .sort((a, b) => {
      const at = (item: CustomerListItem) => Math.max(item.stats.lastSaleAt ? Date.parse(item.stats.lastSaleAt) : 0, item.lastSeenAt ? Date.parse(item.lastSeenAt) : 0);
      return at(b) - at(a);
    });
}

export type CustomerProfile = Awaited<ReturnType<typeof customerProfile>>;

/** La ficha completa de un cliente vigente. */
export async function customerProfile(id: number) {
  const customer = await prisma.customer.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      avatarUrl: true,
      ownerNotes: true,
      createdAt: true,
      identities: { select: { key: true, label: true, createdAt: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!customer) return null;
  const ps = palmstreetOf(customer.identities);
  const webUserIds = customer.identities
    .filter((i) => i.key.startsWith("u:"))
    .map((i) => Number(i.key.slice(2)))
    .filter((n) => Number.isInteger(n));

  const chatWhere = {
    platform: PALMSTREET,
    kind: "chat",
    OR: [{ liveId: null }, { liveId: { not: LIVE_SANDBOX_LIVE_ID } }],
    AND: [
      {
        OR: [
          ...(ps.userIds.length ? [{ userId: { in: ps.userIds } }] : []),
          ...(ps.names.length ? [{ userId: null, username: { in: ps.names, mode: "insensitive" as const } }] : []),
        ],
      },
    ],
  };
  const hasPs = ps.userIds.length > 0 || ps.names.length > 0;

  const [{ sales }, vips, viewers, addresses, shipments, chat, chatCount, users] = await Promise.all([
    loadSales(null),
    listVips(),
    ps.viewerKeys.length
      ? prisma.liveViewer.findMany({ where: { platform: PALMSTREET, viewerKey: { in: ps.viewerKeys } } })
      : Promise.resolve([]),
    ps.viewerKeys.length
      ? prisma.shippingAddress.findMany({ where: { platform: PALMSTREET, buyerKey: { in: ps.viewerKeys } }, orderBy: { updatedAt: "desc" } })
      : Promise.resolve([]),
    ps.viewerKeys.length
      ? prisma.shipment.findMany({
          where: { platform: PALMSTREET, buyerKey: { in: ps.viewerKeys } },
          orderBy: { createdAt: "desc" },
          take: 20,
          select: { id: true, status: true, trackingNumber: true, carrier: true, createdAt: true, orderIds: true },
        })
      : Promise.resolve([]),
    hasPs
      ? prisma.liveStreamEvent.findMany({
          where: chatWhere,
          orderBy: { id: "desc" },
          take: 300,
          select: { id: true, liveId: true, username: true, text: true, createdAt: true },
        })
      : Promise.resolve([]),
    hasPs ? prisma.liveStreamEvent.count({ where: chatWhere }) : Promise.resolve(0),
    webUserIds.length
      ? prisma.user.findMany({ where: { id: { in: webUserIds } }, select: { id: true, name: true, image: true } })
      : Promise.resolve([]),
  ]);

  const mine = sales.filter((sale) => sale.buyerKey === `c:${customer.id}`);
  const myVips = vipsOf(vips, ps);
  const liveIds = Array.from(new Set(chat.map((row) => row.liveId).filter((v): v is string => Boolean(v))));
  const lives = liveIds.length
    ? await prisma.liveStreamLive.findMany({ where: { liveId: { in: liveIds } }, select: { liveId: true, firstSeenAt: true } })
    : [];
  const liveStart = new Map(lives.map((row) => [row.liveId, row.firstSeenAt.toISOString()]));

  const viewer = viewers.sort((a, b) => b.messageCount - a.messageCount)[0] ?? null;
  const address = addresses[0] ?? null;

  return {
    id: customer.id,
    name: customer.name,
    avatarUrl: customer.avatarUrl ?? viewer?.avatarUrl ?? users.find((u) => u.image)?.image ?? null,
    ownerNotes: customer.ownerNotes,
    createdAt: customer.createdAt.toISOString(),
    identities: customer.identities.map((i) => ({
      key: i.key,
      label: i.label,
      kind: kindOf(i.key),
      // Para la cuenta web: su nombre en Ohara.
      webName: i.key.startsWith("u:") ? users.find((u) => `u:${u.id}` === i.key)?.name ?? null : null,
    })),
    /** Cuenta de Palmstreet principal (la que tiene id; si no, la primera). */
    palmstreet: (() => {
      const identity =
        customer.identities.find((i) => i.key.startsWith("ps:") && !i.key.startsWith("ps:name:")) ??
        customer.identities.find((i) => i.key.startsWith("ps:"));
      if (!identity) return null;
      const viewerKey = identity.key.slice(3);
      return { userId: viewerKey.startsWith("name:") ? null : viewerKey, username: identity.label };
    })(),
    stats: { ...statsOf(mine), messages: chatCount, lives: viewers.reduce((max, row) => Math.max(max, row.livesCount), 0) },
    vip: myVips.length
      ? {
          active: myVips.some((vip) => isVipActive(vip)),
          until: myVips.map((vip) => vip.until?.toISOString() ?? null).sort().reverse()[0] ?? null,
          note: myVips.map((vip) => vip.note).filter(Boolean).join(" · ") || null,
          since: myVips.map((vip) => vip.createdAt.toISOString()).sort()[0],
        }
      : null,
    muse: viewer
      ? {
          viewerKey: viewer.viewerKey,
          username: viewer.username,
          aliases: viewer.aliases,
          messageCount: viewers.reduce((sum, row) => sum + row.messageCount, 0),
          livesCount: viewer.livesCount,
          firstSeenAt: viewer.firstSeenAt.toISOString(),
          lastSeenAt: viewer.lastSeenAt.toISOString(),
          optOut: viewers.some((row) => row.optOut),
          profile: viewers.some((row) => row.optOut) ? null : ((viewer.profile as LiveViewerProfile | null) ?? null),
          ownerNotes: viewer.ownerNotes,
          profiledAt: viewer.profiledAt?.toISOString() ?? null,
        }
      : null,
    address: address
      ? {
          recipientName: address.recipientName,
          phone: address.phone,
          email: address.email,
          street: address.street,
          interior: address.interior,
          colonia: address.colonia,
          city: address.city,
          state: address.state,
          postalCode: address.postalCode,
          references: address.references,
          verifiedBy: address.verifiedBy,
          updatedAt: address.updatedAt.toISOString(),
          username: address.username,
        }
      : null,
    shipments: shipments.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    chat: chat.map((row) => ({
      id: row.id,
      liveId: row.liveId,
      liveStartedAt: row.liveId ? liveStart.get(row.liveId) ?? null : null,
      username: row.username,
      text: row.text,
      at: row.createdAt.toISOString(),
    })),
  };
}
