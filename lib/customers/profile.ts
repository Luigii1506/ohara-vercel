import { Prisma } from "@prisma/client";
import { needsPacking, toPackCards } from "@/lib/sales/packing";
import prisma from "@/lib/prisma";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { isVipActive, listVips, normalizeVipName, type LiveStreamVipRow } from "@/lib/live-stream/vips";

import { loadSales, type Sale } from "@/lib/sales/center";
import { berryStatement } from "@/lib/berries";
import { debtsOfCustomer } from "@/lib/debts";
import { platformBuyerKeys, platformHistoryOf } from "@/lib/palmstreet/orderExport";
import { CustomerError, ensureCustomers, kindOf, type IdentityKind } from "./index";
import { customerFacts, notSameKeys, type WebAccount } from "./facts";
import { handTypedOnly } from "./handTyped";
import { supportOf, tipTotals, type SupportTotals } from "./support";
import { areNotSame, cluesBetween, NO_FACTS, weightOf, type Clue, type CustomerFacts } from "./matching";
import { normalizeViewerProfile } from "@/lib/live-assistant/types";
import { TIKTOK } from "@/lib/tiktok/liveLog";
import { tiktokIdentityKey, tiktokPeople, tiktokUserIdsOf } from "@/lib/tiktok/people";
import type { AddressInput } from "@/lib/shipping/address";
import { pickAddress } from "@/lib/shipping/links";
import { chosenAddress, effectivePostalCode, palmstreetAddress, palmstreetFirst } from "@/lib/shipping/merge";
import { lookupPostalCode, matchColonia } from "@/lib/shipping/postal";

/**
 * Lo que la app sabe de cada cliente, de todas sus cuentas juntas: compras
 * (lib/sales/center), chat (Palmstreet y TikTok), perfil de Muse (LiveViewer), VIP, dirección y guías.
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
    toPack: real.filter(needsPacking).length,
    // Solo cartas de Mystery y Carpeta que siguen por empacar (empacadas o del stream no cuentan).
    toShip: toPackCards(real),
    lastSaleAt: real[0]?.at ?? null,
  };
};

export type CustomerListItem = {
  id: number;
  name: string;
  avatarUrl: string | null;
  identities: { key: string; label: string; kind: IdentityKind }[];
  stats: CustomerStats;
  /** Propinas de Palmstreet y regalos de TikTok (lib/customers/support.ts). */
  support: SupportTotals;
  /** Ha comprado algo: en Ohara o en el historial de Palmstreet (lo de antes del 5 dic). */
  bought: boolean;
  vip: boolean;
  hasAddress: boolean;
  hasMuse: boolean;
  messages: number;
  lastSeenAt: string | null;
  hasNotes: boolean;
  /** Muse (Comunidad): resumen de su perfil, lives con chat, tus notas para Muse, !olvidame. */
  museSummary: string | null;
  museNotes: boolean;
  lives: number;
  firstSeenAt: string | null;
  optOut: boolean;
  /** Sus datos para buscarla y para saber si tiene otra cuenta (lib/customers/matching.ts). */
  facts: CustomerFacts;
};

export type CustomerVip = {
  id: number;
  userId: string | null;
  username: string;
  until: string | null;
  createdBy: string | null;
  active: boolean;
  /** Cliente de ese VIP (para abrir su ficha), si ya lo vimos. */
  customerId: number | null;
};

/**
 * Versión ligera para buscadores rápidos (ej. MergeDrawer: «¿Quién más es…?»)
 * sin cargar todo el historial de ventas ni perfiles de Muse.
 */
export async function searchCustomersList(): Promise<{ customers: CustomerListItem[]; notSame: string[] }> {
  const [everyone, viewers] = await Promise.all([
    prisma.customer.findMany({
      // Sin cuentas = un link de juego sin usuario (lib/chests): no es un cliente.
      where: { mergedIntoId: null, identities: { some: {} } },
      select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } },
    }),
    prisma.liveViewer.findMany({
      where: { platform: PALMSTREET },
      select: { viewerKey: true, avatarUrl: true, messageCount: true, lastSeenAt: true },
    }),
  ]);
  const typed = await handTypedOnly(everyone);
  const customers = everyone.filter((c) => !typed.has(c.id));
  const [{ facts }, notSame] = await Promise.all([customerFacts(customers), notSameKeys()]);
  const viewerBy = new Map(viewers.map((v) => [v.viewerKey, v]));
  const support: SupportTotals = { tips: 0, tipsMxn: 0, gifts: 0, coins: 0 };
  const emptyStats: CustomerStats = { salesCount: 0, totalMxn: 0, toPack: 0, toShip: 0, lastSaleAt: null };
  return {
    notSame,
    customers: customers.map((customer) => {
      const ps = palmstreetOf(customer.identities);
      let messages = 0;
      let avatarUrl = customer.avatarUrl;
      let lastSeen = 0;
      for (const key of ps.viewerKeys) {
        const v = viewerBy.get(key);
        if (!v) continue;
        messages += v.messageCount;
        if (!avatarUrl && v.avatarUrl) avatarUrl = v.avatarUrl;
        const ts = v.lastSeenAt.getTime();
        if (ts > lastSeen) lastSeen = ts;
      }
      return {
        id: customer.id,
        name: customer.name,
        avatarUrl,
        identities: customer.identities.map((i) => ({ ...i, kind: kindOf(i.key) })),
        stats: emptyStats,
        support,
        bought: false,
        vip: false,
        hasAddress: false,
        hasMuse: false,
        messages,
        lastSeenAt: lastSeen ? new Date(lastSeen).toISOString() : null,
        hasNotes: false,
        museSummary: null,
        museNotes: false,
        lives: 0,
        firstSeenAt: null,
        optOut: false,
        facts: facts.get(customer.id) ?? NO_FACTS,
      };
    }),
  };
}

/**
 * Todos los clientes con sus números. Ventas crea al cliente de cada comprador;
 * aquí también se crea el de cada espectador del chat (la Comunidad de Muse vive
 * en Clientes), así que una persona que solo platica también tiene ficha.
 */
export async function listCustomers(): Promise<{ customers: CustomerListItem[]; vips: CustomerVip[]; web: WebAccount[]; notSame: string[] }> {
  const [{ sales }, vips, addresses, viewers, tiktok, historyKeys, tips] = await Promise.all([
    loadSales(null, { includeShipping: false }),
    listVips(),
    prisma.shippingAddress.findMany({ where: { platform: PALMSTREET }, select: { buyerKey: true } }),
    prisma.liveViewer.findMany({
      where: { platform: PALMSTREET },
      select: {
        viewerKey: true,
        username: true,
        avatarUrl: true,
        messageCount: true,
        livesCount: true,
        firstSeenAt: true,
        lastSeenAt: true,
        profile: true,
        optOut: true,
        ownerNotes: true,
      },
    }),
    tiktokPeople(),
    platformBuyerKeys(),
    tipTotals(),
  ]);
  await ensureCustomers([
    ...viewers.map((row) => ({ key: `ps:${row.viewerKey}`, label: row.username, avatarUrl: row.avatarUrl })),
    // La gente de TikTok LIVE (comentó o regaló): su propia identidad, con su ícono.
    ...tiktok.map((row) => ({ key: tiktokIdentityKey(row.userId), label: row.username, avatarUrl: row.avatarUrl })),
  ]);
  const everyone = await prisma.customer.findMany({
    where: { mergedIntoId: null, identities: { some: {} } },
    select: { id: true, name: true, avatarUrl: true, ownerNotes: true, identities: { select: { key: true, label: true } } },
  });
  const typed = await handTypedOnly(everyone);
  const customers = everyone.filter((c) => !typed.has(c.id));
  const [{ facts, web }, notSame] = await Promise.all([customerFacts(customers), notSameKeys()]);
  const salesBy = new Map<string, Sale[]>();
  for (const sale of sales) {
    const list = salesBy.get(sale.buyerKey);
    if (list) list.push(sale);
    else salesBy.set(sale.buyerKey, [sale]);
  }
  const withAddress = new Set(addresses.map((row) => row.buyerKey));
  const viewerBy = new Map(viewers.map((row) => [row.viewerKey, row]));
  const tiktokBy = new Map(tiktok.map((row) => [row.userId, row]));

  // Índices O(1) para cruzar VIPs contra clientes sin bucles cuadráticos.
  const vipsByUserId = new Map<string, LiveStreamVipRow[]>();
  const vipsByName = new Map<string, LiveStreamVipRow[]>();
  const activeVipIds = new Set<number>();
  for (const vip of vips) {
    if (isVipActive(vip)) activeVipIds.add(vip.id);
    if (vip.userId) {
      const list = vipsByUserId.get(vip.userId);
      if (list) list.push(vip);
      else vipsByUserId.set(vip.userId, [vip]);
    } else {
      const name = normalizeVipName(vip.username);
      if (name) {
        const list = vipsByName.get(name);
        if (list) list.push(vip);
        else vipsByName.set(name, [vip]);
      }
    }
  }
  const customerOfVip = new Map<number, number>();

  const list = customers
    .map((customer) => {
      const ps = palmstreetOf(customer.identities);
      let isVip = false;
      for (const uid of ps.userIds) {
        for (const vip of vipsByUserId.get(uid) ?? []) {
          customerOfVip.set(vip.id, customer.id);
          if (activeVipIds.has(vip.id)) isVip = true;
        }
      }
      for (const name of ps.names) {
        for (const vip of vipsByName.get(name) ?? []) {
          customerOfVip.set(vip.id, customer.id);
          if (activeVipIds.has(vip.id)) isVip = true;
        }
      }
      const seen = ps.viewerKeys
        .map((key) => viewerBy.get(key))
        .filter((row): row is NonNullable<typeof row> => Boolean(row))
        .sort((a, b) => b.messageCount - a.messageCount);
      const onTiktok = tiktokUserIdsOf(customer.identities)
        .map((userId) => tiktokBy.get(userId))
        .filter((row): row is NonNullable<typeof row> => Boolean(row));
      const seenAt = [...seen, ...onTiktok];
      const lastSeen = seenAt.map((row) => row.lastSeenAt.getTime()).sort((a, b) => b - a)[0];
      const firstSeen = seenAt.map((row) => row.firstSeenAt.getTime()).sort((a, b) => a - b)[0];
      const optOut = seen.some((row) => row.optOut);
      const summary = optOut ? null : seen.map((row) => normalizeViewerProfile(row.profile)?.summary).find(Boolean) ?? null;
      const stats = statsOf(salesBy.get(`c:${customer.id}`) ?? []);
      return {
        id: customer.id,
        name: customer.name,
        avatarUrl: customer.avatarUrl ?? seenAt.find((row) => row.avatarUrl)?.avatarUrl ?? null,
        identities: customer.identities.map((i) => ({ ...i, kind: kindOf(i.key) })),
        stats,
        support: {
          tips: ps.userIds.reduce((sum, id) => sum + (tips.get(id)?.tips ?? 0), 0),
          tipsMxn: ps.userIds.reduce((sum, id) => sum + (tips.get(id)?.tipsMxn ?? 0), 0),
          gifts: onTiktok.reduce((sum, row) => sum + row.gifts, 0),
          coins: onTiktok.reduce((sum, row) => sum + row.coins, 0),
        },
        bought: stats.salesCount > 0 || ps.viewerKeys.some((key) => historyKeys.has(key)),
        vip: isVip,
        hasAddress: ps.viewerKeys.some((key) => withAddress.has(key)),
        hasMuse: Boolean(summary),
        messages: seen.reduce((sum, row) => sum + row.messageCount, 0) + onTiktok.reduce((sum, row) => sum + row.messages, 0),
        lastSeenAt: lastSeen ? new Date(lastSeen).toISOString() : null,
        hasNotes: Boolean(customer.ownerNotes),
        museSummary: summary,
        museNotes: seen.some((row) => row.ownerNotes),
        // Lives de Palmstreet y de TikTok son distintos: se suman.
        lives: seen.reduce((max, row) => Math.max(max, row.livesCount), 0) + onTiktok.reduce((max, row) => Math.max(max, row.lives), 0),
        firstSeenAt: firstSeen ? new Date(firstSeen).toISOString() : null,
        optOut,
        facts: facts.get(customer.id) ?? NO_FACTS,
      };
    })
    .sort((a, b) => {
      const at = (item: CustomerListItem) => Math.max(item.stats.lastSaleAt ? Date.parse(item.stats.lastSaleAt) : 0, item.lastSeenAt ? Date.parse(item.lastSeenAt) : 0);
      return at(b) - at(a);
    });

  return {
    customers: list,
    web,
    notSame,
    vips: vips.map((vip) => ({
      id: vip.id,
      userId: vip.userId,
      username: vip.username,
      until: vip.until?.toISOString() ?? null,
      createdBy: vip.createdBy,
      active: isVipActive(vip),
      customerId: customerOfVip.get(vip.id) ?? null,
    })),
  };
}

/** Fichas que pueden ser la misma persona que `id` (aviso en su ficha; se comparan y se unen en Clientes). */
export async function customerTwins(id: number): Promise<{ id: number; name: string; clues: Clue[] }[]> {
  const { customers, notSame } = await searchCustomersList();
  const me = customers.find((c) => c.id === id);
  if (!me) return [];
  const skip = new Set(notSame);
  return customers
    .filter((c) => c.id !== id && !areNotSame(me, c, skip))
    .map((c) => ({ id: c.id, name: c.name, clues: cluesBetween(me, c) }))
    .filter((c) => c.clues.length)
    .sort((a, b) => weightOf(b.clues) - weightOf(a.clues))
    .slice(0, 6);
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
      birthMonth: true,
      birthDay: true,
      birthdaySource: true,
      birthdayText: true,
      birthdayAt: true,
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
  const tiktokIds = tiktokUserIdsOf(customer.identities);
  const tiktokChatWhere = { platform: TIKTOK, kind: "chat", userId: { in: tiktokIds } };

  const [{ sales: mine }, vips, viewers, addresses, shipments, psChat, chatCount, users, ttChat, ttChatCount, ttPeople] = await Promise.all([
    loadSales(null, { customerId: customer.id, includeShipping: false }),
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
          select: { id: true, status: true, trackingNumber: true, carrier: true, createdAt: true, orderIds: true, saleKeys: true },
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
    tiktokIds.length
      ? prisma.liveStreamEvent.findMany({
          where: tiktokChatWhere,
          orderBy: { id: "desc" },
          take: 300,
          select: { id: true, liveId: true, username: true, text: true, createdAt: true },
        })
      : Promise.resolve([]),
    tiktokIds.length ? prisma.liveStreamEvent.count({ where: tiktokChatWhere }) : Promise.resolve(0),
    tiktokPeople(tiktokIds),
  ]);
  // Chat de las dos plataformas en una sola lista (lo más nuevo primero), cada mensaje con la suya.
  const chat = [
    ...psChat.map((row) => ({ ...row, platform: PALMSTREET as "palmstreet" | "tiktok" })),
    ...ttChat.map((row) => ({ ...row, platform: TIKTOK as "palmstreet" | "tiktok" })),
  ]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 300);

  const myVips = vipsOf(vips, ps);
  // Sus Berries (/perfil): solo para ver; dar o quitar va en Studio → Berries → Saldos.
  const berries = await berryStatement(customer.id, new Date(), 6).catch(() => null);
  // Lo que debe (lib/debts): solo para ver; precio y pagada van en Studio → Pedidos → Deudas.
  const debts = await debtsOfCustomer(customer.id);
  // Propinas y regalos en los lives, de todas sus cuentas.
  const support = await supportOf(ps.userIds, tiktokIds);
  // Historial completo de Palmstreet (export de órdenes): desde antes de que Ohara leyera el live.
  const platformHistory = await platformHistoryOf(ps);
  const liveIdsOf = (platform: string) =>
    Array.from(new Set(chat.filter((row) => row.platform === platform).map((row) => row.liveId).filter((v): v is string => Boolean(v))));
  const livePairs = [
    { platform: PALMSTREET, liveId: { in: liveIdsOf(PALMSTREET) } },
    { platform: TIKTOK, liveId: { in: liveIdsOf(TIKTOK) } },
  ].filter((pair) => pair.liveId.in.length);
  const lives = livePairs.length
    ? await prisma.liveStreamLive.findMany({ where: { OR: livePairs }, select: { platform: true, liveId: true, firstSeenAt: true } })
    : [];
  const liveStart = new Map(lives.map((row) => [`${row.platform}:${row.liveId}`, row.firstSeenAt.toISOString()]));

  const viewer = viewers.sort((a, b) => b.messageCount - a.messageCount)[0] ?? null;
  const address = addresses[0] ?? null;
  // La dirección con la que sale la guía: Palmstreet manda (lib/shipping/merge.ts), igual que el tablero.
  const snapshot = ps.viewerKeys.length
    ? await prisma.platformShippingSnapshot.findFirst({ where: { platform: PALMSTREET, buyerKey: { in: ps.viewerKeys } }, orderBy: { seenAt: "desc" } })
    : null;
  const savedAddress = address ? (pickAddress(address) as AddressInput) : null;
  let guideAddress: AddressInput | null = chosenAddress(savedAddress) ?? savedAddress;
  let coloniaOfficial: boolean | null = null;
  if (snapshot) {
    const catalog = (await lookupPostalCode(effectivePostalCode(snapshot.postalCode, savedAddress)).catch(() => null))?.colonias ?? [];
    guideAddress = palmstreetFirst(palmstreetAddress(snapshot), savedAddress, catalog);
    coloniaOfficial = catalog.length ? Boolean(matchColonia(catalog, guideAddress.colonia)) : null;
  } else if (guideAddress) {
    const catalog = (await lookupPostalCode(guideAddress.postalCode).catch(() => null))?.colonias ?? [];
    coloniaOfficial = catalog.length ? Boolean(matchColonia(catalog, guideAddress.colonia)) : null;
  }

  return {
    id: customer.id,
    name: customer.name,
    avatarUrl: customer.avatarUrl ?? viewer?.avatarUrl ?? users.find((u) => u.image)?.image ?? null,
    ownerNotes: customer.ownerNotes,
    createdAt: customer.createdAt.toISOString(),
    berries: berries ? { balance: berries.balance, pending: berries.pending, earned: berries.earned, moves: berries.moves } : null,
    debts,
    support,
    birthday:
      customer.birthMonth && customer.birthDay
        ? {
            month: customer.birthMonth,
            day: customer.birthDay,
            source: customer.birthdaySource === "owner" ? ("owner" as const) : ("chat" as const),
            text: customer.birthdayText,
            at: customer.birthdayAt?.toISOString() ?? null,
          }
        : null,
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
    /** Cuenta de TikTok principal (la de más mensajes). */
    tiktok: (() => {
      const best = [...ttPeople].sort((a, b) => b.messages - a.messages)[0];
      const identity = best
        ? customer.identities.find((i) => i.key === tiktokIdentityKey(best.userId))
        : customer.identities.find((i) => i.key.startsWith("tt:"));
      if (!identity) return null;
      return { userId: identity.key.slice(3), username: identity.label };
    })(),
    stats: {
      ...statsOf(mine),
      messages: chatCount + ttChatCount,
      lives: viewers.reduce((max, row) => Math.max(max, row.livesCount), 0) + ttPeople.reduce((max, row) => Math.max(max, row.lives), 0),
    },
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
          /** LiveViewer principal (el de más mensajes) y todos los suyos (para !olvidame). */
          id: viewer.id,
          viewerIds: viewers.map((row) => row.id),
          viewerKey: viewer.viewerKey,
          username: viewer.username,
          aliases: viewer.aliases,
          messageCount: viewers.reduce((sum, row) => sum + row.messageCount, 0),
          livesCount: viewer.livesCount,
          firstSeenAt: viewer.firstSeenAt.toISOString(),
          lastSeenAt: viewer.lastSeenAt.toISOString(),
          optOut: viewers.some((row) => row.optOut),
          profile: viewers.some((row) => row.optOut) ? null : normalizeViewerProfile(viewer.profile),
          ownerNotes: viewer.ownerNotes,
          profiledAt: viewer.profiledAt?.toISOString() ?? null,
        }
      : null,
    /** Con la que sale la guía (Palmstreet + teléfono/correo guardados). Solo informativo en la ficha. */
    guideAddress: guideAddress
      ? {
          ...guideAddress,
          source: snapshot ? (address ? "palmstreet+saved" : "palmstreet") : "saved",
          coloniaOfficial,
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
    platformHistory,
    chat: chat.map((row) => ({
      id: row.id,
      platform: row.platform,
      liveId: row.liveId,
      liveStartedAt: row.liveId ? liveStart.get(`${row.platform}:${row.liveId}`) ?? null : null,
      username: row.username,
      text: row.text,
      at: row.createdAt.toISOString(),
    })),
  };
}

/**
 * Lo que Muse sabe de un cliente (antes en Muse → Comunidad): tus notas para Muse
 * (en su cuenta de Palmstreet con más mensajes), rehacer el perfil y !olvidame
 * (en TODAS sus cuentas: olvidar a la persona). Nunca toca compras ni envíos.
 */
export async function updateCustomerMuse(
  id: number,
  input: { ownerNotes?: unknown; optOut?: unknown; resetProfile?: unknown }
) {
  const identities = await prisma.customerIdentity.findMany({
    where: { customerId: id, key: { startsWith: "ps:" } },
    select: { key: true },
  });
  const viewers = identities.length
    ? await prisma.liveViewer.findMany({
        where: { platform: PALMSTREET, viewerKey: { in: identities.map((i) => i.key.slice(3)) } },
        orderBy: { messageCount: "desc" },
        select: { id: true },
      })
    : [];
  if (!viewers.length) throw new CustomerError("Muse aún no conoce a esta persona (no ha escrito en el chat).");
  const all = { id: { in: viewers.map((v) => v.id) } };
  if (typeof input.ownerNotes === "string") {
    await prisma.liveViewer.update({
      where: { id: viewers[0].id },
      data: { ownerNotes: input.ownerNotes.trim().slice(0, 1500) || null },
    });
  }
  if (typeof input.optOut === "boolean") {
    await prisma.liveViewer.updateMany({
      where: all,
      data: input.optOut ? { optOut: true, profile: Prisma.DbNull, profiledAt: null } : { optOut: false },
    });
  }
  if (input.resetProfile === true) {
    // Se rehace desde cero en la próxima pasada del asistente.
    await prisma.liveViewer.updateMany({ where: all, data: { profile: Prisma.DbNull, profiledAt: null, profiledThroughId: 0 } });
  }
}
