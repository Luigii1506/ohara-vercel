import { isPurchase } from "@/lib/sales/packing";
import { playsOfCustomer, type MyChestPlay } from "@/lib/chests";
import prisma from "@/lib/prisma";
import { isUploadedAvatar } from "./avatar";
import { ensureCustomers } from "@/lib/customers";
import { getVipMatcher, listVips, normalizeVipName } from "@/lib/live-stream/vips";
import { loadSales, type Sale } from "@/lib/sales/center";
import { getRankingSeats } from "@/lib/tienda/ranking";
import {
  berryStatement,
  dailyState,
  addressCheck,
  palmstreetAccounts,
  liveStreakOf,
  syncPurchaseBerries,
  type BerryMove,
  type LiveStreak,
} from "@/lib/berries";
import { DAILY_STREAK_BONUS, LIVE_STREAK_BONUS, nextStreakBonus, PURCHASE_RATE } from "@/lib/berries/rules";
import { expireIfInactive, redemptionsOf, type MyRedemption } from "@/lib/berries/rewards";
import type { LinkMissing } from "@/lib/shipping/links";
import { existingWebCustomerId, LINK_TTL_MS, pendingLinkOf, takenLinkOf, type WebUser } from "./link";
import { purchaseHistoryOf, type PurchaseHistory } from "./purchases";

/**
 * /perfil (dueño 2026-12-21): todo lo de una persona, visto por ella misma. Sale de su sesión; con Palmstreet
 * vinculado (lib/profile/link.ts) suma todo lo de sus cuentas unidas en Clientes. Solo SUS datos: nunca los de
 * otros, ni notas del dueño, ni lo que Muse piensa de ella (el perfil de la IA trae «carrilla» y «no tocar»).
 */

const PALMSTREET = "palmstreet";

/** Sin precio (dueño 2026-12-21: en el perfil no se enseña dinero; el valor solo ordena «mejores cartas»). */
export type ProfileCard = { name: string; code: string | null; imageUrl: string | null; tier: string | null };

export type MyProfile = {
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  avatarOptions: { source: "google" | "palmstreet" | "upload"; url: string }[];
  since: string | null;
  linked: { username: string; avatarUrl: string | null } | null;
  pending: { username: string; avatarUrl: string | null; code: string; expiresAt: string; ttlMs: number } | null;
  /** Pidió código para una cuenta de Palmstreet que vinculó primero otra cuenta web. */
  taken: { username: string } | null;
  vip: { active: boolean; until: string | null } | null;
  rank: { title: "king" | "yonko"; place: number } | null;
  birthday: { month: number; day: number } | null;
  berries: {
    balance: number;
    pending: number;
    earned: number;
    moves: BerryMove[];
    rate: number;
  };
  tasks: {
    daily: { claimedToday: boolean; streak: number; week: { day: string; done: boolean }[]; next: { at: number; berries: number } | null };
    address: "claimed" | "ready" | "missing";
    /** Qué le falta a su dirección para la guía (vacío = no tenemos nada suyo). */
    addressMissing: LinkMissing[];
    link: boolean;
    /** Bono de vincular: «ready» = ya vinculó y falta tocar «Reclamar». */
    linkBonus: "claimed" | "ready" | null;
    lives: LiveStreak & { next: { at: number; berries: number } | null };
  };
  stats: {
    orders: number;
    cards: number;
    mysteryPacks: number;
    hits: number;
    lives: number;
    messages: number;
  };
  best: ProfileCard[];
  /** Todo lo que se llevó, por día y sin dinero (lib/profile/purchases.ts). */
  purchases: PurchaseHistory;
  redemptions: MyRedemption[];
  /** Mis partidas de los juegos (lib/chests). */
  chests: MyChestPlay[];
};

const weekOf = (today: string, days: Set<string>) => {
  const out: { day: string; done: boolean }[] = [];
  const base = new Date(`${today}T12:00:00Z`);
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() - i);
    const day = d.toISOString().slice(0, 10);
    out.push({ day, done: days.has(day) });
  }
  return out;
};

/** `timeZone` = la del navegador de la persona (días del diario y de «Tus compras» en su hora local). */
export async function getMyProfile(user: WebUser, timeZone?: string | null): Promise<MyProfile> {
  const customerId = await existingWebCustomerId(user.id);
  const customer = customerId
    ? await prisma.customer.findUnique({
        where: { id: customerId },
        select: {
          id: true,
          name: true,
          avatarUrl: true,
          createdAt: true,
          birthMonth: true,
          birthDay: true,
          identities: { select: { key: true, label: true, createdAt: true }, orderBy: { createdAt: "asc" } },
        },
      })
    : null;
  const identities = customer?.identities ?? [];
  const ps = palmstreetAccounts(identities);
  const linkedIdentity =
    identities.find((i) => i.key.startsWith("ps:") && !i.key.startsWith("ps:name:")) ?? identities.find((i) => i.key.startsWith("ps:"));

  const [viewers, pending, taken, sales, vipMatcher, vips, seats] = await Promise.all([
    ps.viewerKeys.length
      ? prisma.liveViewer.findMany({
          where: { platform: PALMSTREET, viewerKey: { in: ps.viewerKeys } },
          select: { avatarUrl: true, messageCount: true, livesCount: true, firstSeenAt: true },
        })
      : Promise.resolve([]),
    linkedIdentity ? Promise.resolve(null) : pendingLinkOf(user.id),
    linkedIdentity ? Promise.resolve(null) : takenLinkOf(user.id),
    // Los canjes de Berries y las cartas ganadas jugando no son compras: van aparte («Tus canjes»).
    customer
      ? loadSales(null, { customerId: customer.id, includeShipping: false }).then((r) => r.sales.filter(isPurchase))
      : Promise.resolve([] as Sale[]),
    getVipMatcher(),
    listVips(),
    getRankingSeats().catch(() => null),
  ]);

  const vipActive = ps.userIds.some((userId) => vipMatcher({ userId })) || ps.names.some((username) => vipMatcher({ username }));
  const myVips = vips.filter((vip) => (vip.userId ? ps.userIds.includes(vip.userId) : ps.names.includes(normalizeVipName(vip.username))));

  // Berries: las compras se suman solas; lo demás (vincular, dirección, diario, lives) se RECLAMA aquí (dueño 2026-12-21).
  let lives: LiveStreak = { streak: 0, attended: 0, onAirNow: false, attendedNow: false, claimable: null };
  if (customer) {
    const [, live] = await Promise.all([
      syncPurchaseBerries(customer.id, sales, vipActive).catch((error) => console.error("[perfil] compras→berries", error)),
      linkedIdentity ? liveStreakOf(customer.id, ps).catch(() => null) : Promise.resolve(null),
    ]);
    if (live) lives = live;
  }
  if (customer) await expireIfInactive(customer.id).catch(() => 0);
  const [statement, daily, addressInfo, redemptions, chests] = await Promise.all([
    customer ? berryStatement(customer.id) : Promise.resolve(null),
    customer ? dailyState(customer.id, new Date(), timeZone) : Promise.resolve(null),
    linkedIdentity ? addressCheck(ps) : Promise.resolve({ complete: false, missing: [] as LinkMissing[] }),
    customer ? redemptionsOf(customer.id) : Promise.resolve([] as MyRedemption[]),
    customer ? playsOfCustomer(customer.id).catch(() => [] as MyChestPlay[]) : Promise.resolve([] as MyChestPlay[]),
  ]);

  const purchases = await purchaseHistoryOf(sales, ps, timeZone).catch((error) => {
    console.error("[perfil] compras", error);
    return { days: [], counts: { palmstreet: 0, mystery: 0, folder: 0 }, orders: 0 } satisfies PurchaseHistory;
  });
  const valid = sales.filter((sale) => sale.flag !== "no_card");
  const items = valid.flatMap((sale) => sale.items.map((item) => ({ ...item, channel: sale.channel })));
  const best = items
    .filter((item) => item.valueMxn && item.channel !== "stream")
    .sort((a, b) => (b.valueMxn ?? 0) - (a.valueMxn ?? 0))
    .slice(0, 8)
    .map((item): ProfileCard => ({ name: item.name, code: item.code, imageUrl: item.imageUrl, tier: item.tier ?? null }));

  const seatIndex = seats?.seats.findIndex((seat) => customer && seat.customerKey === `c:${customer.id}`) ?? -1;
  const psAvatar = viewers.find((v) => v.avatarUrl)?.avatarUrl ?? null;
  const avatarOptions: MyProfile["avatarOptions"] = [
    ...(user.image ? [{ source: "google" as const, url: user.image }] : []),
    ...(psAvatar ? [{ source: "palmstreet" as const, url: psAvatar }] : []),
    // La que subió desde el perfil (si es la que tiene puesta).
    ...(isUploadedAvatar(customer?.avatarUrl) ? [{ source: "upload" as const, url: customer!.avatarUrl! }] : []),
  ];
  const firstSale = valid.reduce<string | null>((min, sale) => (!min || sale.at < min ? sale.at : min), null);
  const firstSeen = viewers.reduce<Date | null>((min, v) => (!min || v.firstSeenAt < min ? v.firstSeenAt : min), null);
  const since = [firstSale, firstSeen?.toISOString() ?? null].filter((v): v is string => Boolean(v)).sort()[0] ?? null;

  return {
    name: linkedIdentity?.label ?? user.name ?? "Tú",
    handle: linkedIdentity ? linkedIdentity.label : null,
    avatarUrl: customer?.avatarUrl ?? user.image ?? psAvatar,
    avatarOptions,
    since,
    linked: linkedIdentity ? { username: linkedIdentity.label, avatarUrl: psAvatar } : null,
    pending: pending
      ? {
          username: pending.username,
          avatarUrl: pending.avatarUrl,
          code: pending.code,
          expiresAt: pending.expiresAt.toISOString(),
          ttlMs: LINK_TTL_MS,
        }
      : null,
    taken,
    vip: myVips.length
      ? {
          active: vipActive,
          until: myVips.map((vip) => vip.until?.toISOString() ?? null).sort().reverse()[0] ?? null,
        }
      : vipActive
        ? { active: true, until: null }
        : null,
    rank: seatIndex >= 0 ? { title: seatIndex === 0 ? "king" : "yonko", place: seatIndex + 1 } : null,
    birthday: customer?.birthMonth && customer.birthDay ? { month: customer.birthMonth, day: customer.birthDay } : null,
    berries: {
      balance: statement?.balance ?? 0,
      pending: statement?.pending ?? 0,
      earned: statement?.earned ?? 0,
      moves: statement?.moves ?? [],
      rate: vipActive ? PURCHASE_RATE.vip : PURCHASE_RATE.normal,
    },
    tasks: {
      daily: {
        claimedToday: daily?.claimedToday ?? false,
        streak: daily?.streak ?? 0,
        week: daily ? weekOf(daily.today, daily.days) : [],
        next: nextStreakBonus(daily?.streak ?? 0, DAILY_STREAK_BONUS),
      },
      address: statement?.claimed.address ? "claimed" : addressInfo.complete ? "ready" : "missing",
      addressMissing: addressInfo.missing,
      link: Boolean(linkedIdentity),
      linkBonus: !linkedIdentity ? null : statement?.claimed.link ? "claimed" : "ready",
      lives: { ...lives, next: nextStreakBonus(lives.streak, LIVE_STREAK_BONUS) },
    },
    stats: {
      // Con el historial de Palmstreet (export): también lo de antes de que Ohara leyera el live.
      orders: Math.max(valid.length, purchases.orders),
      cards: items.filter((item) => item.channel !== "stream").length,
      mysteryPacks: items.filter((item) => item.channel === "mystery").length,
      hits: items.filter((item) => item.tier === "hit").length,
      lives: viewers.reduce((max, v) => Math.max(max, v.livesCount), 0),
      messages: viewers.reduce((sum, v) => sum + v.messageCount, 0),
    },
    best,
    redemptions,
    chests,
    purchases,
  };
}

/** Elegir foto: la de Google o la de Palmstreet (crea su cliente si aún no tenía). */
export async function setProfileAvatar(user: WebUser, source: unknown) {
  const profile = await getAvatarOptions(user);
  const option = profile.find((o) => o.source === source);
  if (!option) throw new Error("Esa foto no está disponible");
  const ids = await ensureCustomers([{ key: `u:${user.id}`, label: user.name || "Cliente", avatarUrl: user.image }]);
  const customerId = ids.get(`u:${user.id}`);
  if (!customerId) throw new Error("No pudimos guardar la foto");
  await prisma.customer.update({ where: { id: customerId }, data: { avatarUrl: option.url } });
  return option.url;
}

async function getAvatarOptions(user: WebUser) {
  const customerId = await existingWebCustomerId(user.id);
  const current = customerId ? (await prisma.customer.findUnique({ where: { id: customerId }, select: { avatarUrl: true } }))?.avatarUrl : null;
  const ps = customerId
    ? palmstreetAccounts(
        await prisma.customerIdentity.findMany({ where: { customerId, key: { startsWith: "ps:" } }, select: { key: true, label: true } })
      )
    : null;
  const viewer = ps?.viewerKeys.length
    ? await prisma.liveViewer.findFirst({
        where: { platform: PALMSTREET, viewerKey: { in: ps.viewerKeys }, avatarUrl: { not: null } },
        select: { avatarUrl: true },
      })
    : null;
  return [
    ...(user.image ? [{ source: "google" as const, url: user.image }] : []),
    ...(viewer?.avatarUrl ? [{ source: "palmstreet" as const, url: viewer.avatarUrl }] : []),
    ...(isUploadedAvatar(current) ? [{ source: "upload" as const, url: current! }] : []),
  ];
}

