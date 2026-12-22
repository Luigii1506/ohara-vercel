import prisma from "@/lib/prisma";
import { isUploadedAvatar } from "./avatar";
import { getUsdMxnRate } from "@/lib/fx/usdMxn";
import { ensureCustomers } from "@/lib/customers";
import { getVipMatcher, listVips, normalizeVipName } from "@/lib/live-stream/vips";
import { loadSales, type Sale } from "@/lib/sales/center";
import { getRankingSeats } from "@/lib/tienda/ranking";
import {
  award,
  berryStatement,
  dailyState,
  addressCheck,
  palmstreetAccounts,
  syncLiveBerries,
  syncPurchaseBerries,
  type BerryMove,
  type LiveStreak,
} from "@/lib/berries";
import { DAILY_STREAK_BONUS, LINK_BONUS, LIVE_STREAK_BONUS, nextStreakBonus, PURCHASE_RATE } from "@/lib/berries/rules";
import { expireIfInactive, redemptionsOf, type MyRedemption } from "@/lib/berries/rewards";
import type { LinkMissing } from "@/lib/shipping/links";
import { existingWebCustomerId, LINK_TTL_MS, pendingLinkOf, takenLinkOf, type WebUser } from "./link";

/**
 * /perfil (dueño 2026-12-21): todo lo de una persona, visto por ella misma. Sale de su sesión; con Palmstreet
 * vinculado (lib/profile/link.ts) suma todo lo de sus cuentas unidas en Clientes. Solo SUS datos: nunca los de
 * otros, ni notas del dueño, ni lo que Muse piensa de ella (el perfil de la IA trae «carrilla» y «no tocar»).
 */

const PALMSTREET = "palmstreet";

export type ProfileCard = { name: string; code: string | null; imageUrl: string | null; valueMxn: number | null; tier: string | null };
export type ProfilePurchase = {
  key: string;
  channel: Sale["channel"];
  title: string;
  origin: string;
  at: string;
  amountMxn: number | null;
  quantity: number;
  imageUrl: string | null;
  cards: number;
};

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
    lives: LiveStreak & { next: { at: number; berries: number } | null };
  };
  stats: {
    spentMxn: number;
    orders: number;
    cards: number;
    mysteryPacks: number;
    hits: number;
    lives: number;
    messages: number;
  };
  best: ProfileCard[];
  recent: ProfilePurchase[];
  redemptions: MyRedemption[];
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

export async function getMyProfile(user: WebUser): Promise<MyProfile> {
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
    // Los canjes de Berries no son compras: van aparte («Tus canjes»).
    customer
      ? loadSales(null, { customerId: customer.id, includeShipping: false }).then((r) => r.sales.filter((sale) => sale.channel !== "reward"))
      : Promise.resolve([] as Sale[]),
    getVipMatcher(),
    listVips(),
    getRankingSeats().catch(() => null),
  ]);

  const vipActive = ps.userIds.some((userId) => vipMatcher({ userId })) || ps.names.some((username) => vipMatcher({ username }));
  const myVips = vips.filter((vip) => (vip.userId ? ps.userIds.includes(vip.userId) : ps.names.includes(normalizeVipName(vip.username))));

  // Berries: compras siempre (las de su cuenta web también cuentan); lives solo con Palmstreet.
  let lives: LiveStreak = { streak: 0, attended: 0, onAirNow: false, attendedNow: false };
  if (customer) {
    const [, , live] = await Promise.all([
      // Vinculados a mano en Clientes (antes del perfil) también reciben el bono de vincular, una vez por cuenta.
      linkedIdentity
        ? award(customer.id, {
            amount: LINK_BONUS,
            kind: "link",
            sourceKey: `link:${linkedIdentity.key.slice(3)}`,
            label: `Vinculaste @${linkedIdentity.label}`,
          }).catch(() => false)
        : Promise.resolve(false),
      syncPurchaseBerries(customer.id, sales, vipActive).catch((error) => console.error("[perfil] compras→berries", error)),
      linkedIdentity ? syncLiveBerries(customer.id, ps).catch(() => null) : Promise.resolve(null),
    ]);
    if (live) lives = live;
  }
  if (customer) await expireIfInactive(customer.id).catch(() => 0);
  const [statement, daily, addressInfo, redemptions] = await Promise.all([
    customer ? berryStatement(customer.id) : Promise.resolve(null),
    customer ? dailyState(customer.id) : Promise.resolve(null),
    linkedIdentity ? addressCheck(ps) : Promise.resolve({ complete: false, missing: [] as LinkMissing[] }),
    customer ? redemptionsOf(customer.id) : Promise.resolve([] as MyRedemption[]),
  ]);

  // Números: todo lo comprado (cualquier fecha), en pesos.
  const usd = sales.some((sale) => sale.amountMxn === null && sale.amountUsd);
  const fx = usd ? await getUsdMxnRate().then((r) => r.rate).catch(() => null) : null;
  const mxnOf = (sale: Sale) => sale.amountMxn ?? (sale.amountUsd && fx ? Math.round(sale.amountUsd * fx * 100) / 100 : null);
  const valid = sales.filter((sale) => sale.flag !== "no_card");
  const items = valid.flatMap((sale) => sale.items.map((item) => ({ ...item, channel: sale.channel })));
  const best = items
    .filter((item) => item.valueMxn && item.channel !== "stream")
    .sort((a, b) => (b.valueMxn ?? 0) - (a.valueMxn ?? 0))
    .slice(0, 8)
    .map((item): ProfileCard => ({ name: item.name, code: item.code, imageUrl: item.imageUrl, valueMxn: item.valueMxn, tier: item.tier ?? null }));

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
      lives: { ...lives, next: nextStreakBonus(lives.streak, LIVE_STREAK_BONUS) },
    },
    stats: {
      spentMxn: Math.round(valid.reduce((sum, sale) => sum + (mxnOf(sale) ?? 0), 0)),
      orders: valid.length,
      cards: items.filter((item) => item.channel !== "stream").length,
      mysteryPacks: items.filter((item) => item.channel === "mystery").length,
      hits: items.filter((item) => item.tier === "hit").length,
      lives: viewers.reduce((max, v) => Math.max(max, v.livesCount), 0),
      messages: viewers.reduce((sum, v) => sum + v.messageCount, 0),
    },
    best,
    redemptions,
    recent: valid
      .slice()
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 12)
      .map((sale) => ({
        key: sale.key,
        channel: sale.channel,
        title: sale.title,
        origin: sale.origin,
        at: sale.at,
        amountMxn: mxnOf(sale),
        quantity: sale.quantity,
        imageUrl: sale.imageUrl ?? sale.items.find((item) => item.imageUrl)?.imageUrl ?? null,
        cards: sale.channel === "stream" ? 0 : sale.items.length,
      })),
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

