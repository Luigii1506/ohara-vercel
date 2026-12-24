import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { pendingRewardsFor } from "@/lib/berries/pending";
import { zoneOr } from "@/lib/time/shopZone";
import { deliver, pushConfigured, PUSH_TARGET_SELECT } from "@/lib/push/send";
import { getPushSettings } from "@/lib/push/settings";
import {
  BODY_MAX,
  berryReminder,
  cleanPushImage,
  cleanPushUrl,
  hourIn,
  messageFor,
  TITLE_MAX,
  type PushAudience,
  type PushSettings,
} from "@/lib/push/rules";

/**
 * Studio → Notificaciones (solo ADMIN): mandar (a todos, con cuenta, una persona o mis teléfonos), personas con sus
 * teléfonos y lo que les llegó (PushDelivery), ajustes y el historial. El recordatorio de Berries deja su fila también.
 */

export class CampaignError extends Error {}

const DAY = 24 * 60 * 60 * 1000;

function audienceWhere(audience: PushAudience, adminId: number, userId?: number | null): Prisma.PushSubscriptionWhereInput {
  if (audience === "test") return { userId: adminId };
  // A una persona le llega aunque tenga apagadas las «Novedades»: es un mensaje para ella.
  if (audience === "user") return { userId: userId ?? -1 };
  if (audience === "accounts") return { topics: { has: "news" }, userId: { not: null } };
  return { topics: { has: "news" } };
}

// ─────────────── Resumen + historial ───────────────

export type PushCampaignRow = {
  id: number;
  kind: string;
  title: string;
  body: string;
  url: string;
  audience: string;
  targetName: string | null;
  status: string;
  targeted: number;
  sent: number;
  failed: number;
  removed: number;
  received: number;
  clicked: number;
  createdAt: string;
};

export type PushOverview = {
  configured: boolean;
  stats: { total: number; accounts: number; ios: number; android: number; desktop: number; standalone: number; news: number; berries: number };
  /** De lo mandado los últimos 30 días: aceptadas, llegaron al teléfono y abiertas. */
  health: { sent: number; received: number; clicked: number; failed: number; gone: number };
  audiences: Record<Exclude<PushAudience, "user">, number>;
  campaigns: PushCampaignRow[];
  settings: PushSettings;
};

async function countsByCampaign(ids: number[]) {
  if (!ids.length) return { received: new Map<number, number>(), clicked: new Map<number, number>() };
  const [received, clicked] = await Promise.all([
    prisma.pushDelivery.groupBy({ by: ["campaignId"], where: { campaignId: { in: ids }, receivedAt: { not: null } }, _count: { _all: true } }),
    prisma.pushDelivery.groupBy({ by: ["campaignId"], where: { campaignId: { in: ids }, clickedAt: { not: null } }, _count: { _all: true } }),
  ]);
  return {
    received: new Map(received.map((r) => [r.campaignId, r._count._all])),
    clicked: new Map(clicked.map((r) => [r.campaignId, r._count._all])),
  };
}

async function userNames(ids: number[]): Promise<Map<number, string>> {
  if (!ids.length) return new Map();
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } });
  return new Map(users.map((u) => [u.id, u.name || u.email]));
}

export async function pushOverview(adminId: number): Promise<PushOverview> {
  const count = (where: Prisma.PushSubscriptionWhereInput) => prisma.pushSubscription.count({ where });
  const since = new Date(Date.now() - 30 * DAY);
  const [total, accounts, ios, android, desktop, standalone, news, berries, all, withAccount, mine, campaigns, byStatus, received, clicked, settings] =
    await Promise.all([
      count({}),
      count({ userId: { not: null } }),
      count({ device: "ios" }),
      count({ device: "android" }),
      count({ device: "desktop" }),
      count({ standalone: true }),
      count({ topics: { has: "news" } }),
      count({ topics: { has: "berries" }, userId: { not: null } }),
      count(audienceWhere("all", adminId)),
      count(audienceWhere("accounts", adminId)),
      count(audienceWhere("test", adminId)),
      prisma.pushCampaign.findMany({ orderBy: { createdAt: "desc" }, take: 40 }),
      prisma.pushDelivery.groupBy({ by: ["status"], where: { createdAt: { gte: since } }, _count: { _all: true } }),
      prisma.pushDelivery.count({ where: { createdAt: { gte: since }, receivedAt: { not: null } } }),
      prisma.pushDelivery.count({ where: { createdAt: { gte: since }, clickedAt: { not: null } } }),
      getPushSettings(),
    ]);
  const status = (s: string) => byStatus.find((r) => r.status === s)?._count._all ?? 0;
  const counts = await countsByCampaign(campaigns.map((c) => c.id));
  const names = await userNames(campaigns.flatMap((c) => (c.targetUserId ? [c.targetUserId] : [])));
  return {
    configured: pushConfigured(),
    stats: { total, accounts, ios, android, desktop, standalone, news, berries },
    health: { sent: status("sent"), received, clicked, failed: status("failed"), gone: status("gone") },
    audiences: { all, accounts: withAccount, test: mine },
    campaigns: campaigns.map((c) => ({
      id: c.id,
      kind: c.kind,
      title: c.title,
      body: c.body,
      url: c.url,
      audience: c.audience,
      targetName: c.targetUserId ? names.get(c.targetUserId) ?? `#${c.targetUserId}` : null,
      status: c.status,
      targeted: c.targeted,
      sent: c.sent,
      failed: c.failed,
      removed: c.removed,
      received: counts.received.get(c.id) ?? 0,
      clicked: counts.clicked.get(c.id) ?? 0,
      createdAt: c.createdAt.toISOString(),
    })),
    settings,
  };
}

// ─────────────── Mandar ───────────────

export type SendInput = {
  title?: unknown;
  body?: unknown;
  titleEn?: unknown;
  bodyEn?: unknown;
  url?: unknown;
  image?: unknown;
  audience?: unknown;
  userId?: unknown;
};

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const AUDIENCES: PushAudience[] = ["all", "accounts", "test", "user"];

export async function sendCampaign(input: SendInput, adminId: number) {
  if (!pushConfigured()) throw new CampaignError("Faltan las llaves VAPID en Vercel");
  const title = text(input.title, TITLE_MAX);
  const body = text(input.body, BODY_MAX);
  if (!title || !body) throw new CampaignError("Escribe el título y el texto");
  const titleEn = text(input.titleEn, TITLE_MAX) || null;
  const bodyEn = text(input.bodyEn, BODY_MAX) || null;
  const url = cleanPushUrl(input.url);
  if (!url) throw new CampaignError("El link debe ser una página de Ohara (por ejemplo /tienda)");
  const image = input.image ? cleanPushImage(input.image) : null;
  if (input.image && !image) throw new CampaignError("La imagen debe ser un link https");
  const audience: PushAudience = AUDIENCES.includes(input.audience as PushAudience) ? (input.audience as PushAudience) : "all";
  const userId = audience === "user" ? Number(input.userId) : null;
  if (audience === "user" && !(Number.isInteger(userId) && userId! > 0)) throw new CampaignError("Elige a la persona");

  const targets = await prisma.pushSubscription.findMany({ where: audienceWhere(audience, adminId, userId), select: PUSH_TARGET_SELECT });
  if (!targets.length) {
    throw new CampaignError(
      audience === "test"
        ? "No tienes teléfonos con las notificaciones activadas (actívalas en tu perfil)"
        : audience === "user"
          ? "Esa persona no tiene las notificaciones activadas"
          : "Nadie las tiene activadas todavía",
    );
  }

  const campaign = await prisma.pushCampaign.create({
    data: { kind: "manual", title, body, titleEn, bodyEn, url, image, audience, targetUserId: userId, createdById: adminId, targeted: targets.length },
  });
  return finish(campaign.id, () =>
    deliver(campaign.id, targets, (target) => ({ ...messageFor(target.lang, { title, body, titleEn, bodyEn }), url, image, tag: `c${campaign.id}` }), {
      ttlSec: 24 * 60 * 60,
    }),
  );
}

async function finish(campaignId: number, run: () => Promise<{ sent: number; failed: number; removed: number }>) {
  try {
    const result = await run();
    return prisma.pushCampaign.update({ where: { id: campaignId }, data: { ...result, status: "sent", finishedAt: new Date() } });
  } catch (error) {
    await prisma.pushCampaign.update({ where: { id: campaignId }, data: { status: "failed", finishedAt: new Date() } });
    throw error;
  }
}

/** Prueba de Studio: el recordatorio de Berries REAL de esa persona, ahora (sin ventana de hora ni «una al día»). */
export async function sendBerryTest(userIdRaw: unknown, adminId: number) {
  if (!pushConfigured()) throw new CampaignError("Faltan las llaves VAPID en Vercel");
  const userId = Number(userIdRaw);
  if (!Number.isInteger(userId) || userId <= 0) throw new CampaignError("Elige a la persona");
  const targets = await prisma.pushSubscription.findMany({ where: { userId }, select: { ...PUSH_TARGET_SELECT, timeZone: true }, orderBy: { updatedAt: "desc" } });
  if (!targets.length) throw new CampaignError("Esa persona no tiene las notificaciones activadas");
  const timeZone = zoneOr(targets[0].timeZone);
  const now = new Date();
  const pending = await pendingRewardsFor(userId, now, timeZone);
  if (!pending.linked) throw new CampaignError("No ha vinculado su Palmstreet: no puede reclamar Berries");
  const reminder = berryReminder(pending, hourIn(timeZone, now), now.getTime(), targets[0].lang, undefined, true);
  if (!reminder) throw new CampaignError("Ahorita no tiene Berries por reclamar");
  const campaign = await prisma.pushCampaign.create({
    data: {
      kind: "berries",
      title: reminder.title,
      body: reminder.body,
      url: "/perfil#ganar",
      audience: "user",
      targetUserId: userId,
      createdById: adminId,
      targeted: targets.length,
    },
  });
  return finish(campaign.id, () =>
    deliver(campaign.id, targets, () => ({ title: reminder.title, body: reminder.body, url: "/perfil#ganar", tag: "berries" }), { ttlSec: 6 * 60 * 60 }),
  );
}

// ─────────────── Personas ───────────────

export type PushPerson = {
  userId: number;
  name: string;
  email: string;
  palmstreet: string | null;
  avatar: string | null;
  devices: { ios: number; android: number; desktop: number };
  installed: boolean;
  news: boolean;
  berries: boolean;
  lastSentAt: string | null;
  /** Últimos 30 días. */
  sent: number;
  received: number;
  clicked: number;
};

async function palmstreetOf(userIds: number[]) {
  const own = await prisma.customerIdentity.findMany({
    where: { key: { in: userIds.map((id) => `u:${id}`) } },
    select: { key: true, customerId: true, customer: { select: { avatarUrl: true } } },
  });
  const customerIds = own.map((o) => o.customerId);
  const ps = customerIds.length
    ? await prisma.customerIdentity.findMany({ where: { customerId: { in: customerIds }, key: { startsWith: "ps:" } }, select: { customerId: true, label: true } })
    : [];
  const map = new Map<number, { palmstreet: string | null; avatar: string | null; customerId: number }>();
  for (const o of own) {
    const userId = Number(o.key.slice(2));
    map.set(userId, { palmstreet: ps.find((p) => p.customerId === o.customerId)?.label ?? null, avatar: o.customer.avatarUrl, customerId: o.customerId });
  }
  return map;
}

async function deliveryStats(where: Prisma.PushDeliveryWhereInput, by: "userId" | "subscriptionId") {
  const [sent, received, clicked] = await Promise.all([
    prisma.pushDelivery.groupBy({ by: [by], where: { ...where, status: "sent" }, _count: { _all: true } }),
    prisma.pushDelivery.groupBy({ by: [by], where: { ...where, receivedAt: { not: null } }, _count: { _all: true } }),
    prisma.pushDelivery.groupBy({ by: [by], where: { ...where, clickedAt: { not: null } }, _count: { _all: true } }),
  ]);
  const toMap = (rows: { _count: { _all: number } }[]) =>
    new Map(rows.map((r) => [(r as unknown as Record<string, number>)[by], r._count._all]));
  return { sent: toMap(sent), received: toMap(received), clicked: toMap(clicked) };
}

export async function pushPeople(query: string): Promise<{ people: PushPerson[]; anonymous: number }> {
  const [subs, anonymous] = await Promise.all([
    prisma.pushSubscription.findMany({
      where: { userId: { not: null } },
      select: { userId: true, device: true, standalone: true, topics: true, lastSentAt: true },
    }),
    prisma.pushSubscription.count({ where: { userId: null } }),
  ]);
  const ids = Array.from(new Set(subs.map((s) => s.userId!)));
  if (!ids.length) return { people: [], anonymous };
  const [users, ps, stats] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true, image: true } }),
    palmstreetOf(ids),
    deliveryStats({ userId: { in: ids }, createdAt: { gte: new Date(Date.now() - 30 * DAY) } }, "userId"),
  ]);
  const q = query.trim().toLowerCase().replace(/^@/, "");
  const people = users
    .map((user): PushPerson => {
      const mine = subs.filter((s) => s.userId === user.id);
      const extra = ps.get(user.id);
      const last = mine.map((s) => s.lastSentAt?.getTime() ?? 0).reduce((a, b) => Math.max(a, b), 0);
      return {
        userId: user.id,
        name: user.name || user.email,
        email: user.email,
        palmstreet: extra?.palmstreet ?? null,
        avatar: extra?.avatar ?? user.image ?? null,
        devices: {
          ios: mine.filter((s) => s.device === "ios").length,
          android: mine.filter((s) => s.device === "android").length,
          desktop: mine.filter((s) => s.device !== "ios" && s.device !== "android").length,
        },
        installed: mine.some((s) => s.standalone),
        news: mine.some((s) => s.topics.includes("news")),
        berries: mine.some((s) => s.topics.includes("berries")),
        lastSentAt: last ? new Date(last).toISOString() : null,
        sent: stats.sent.get(user.id) ?? 0,
        received: stats.received.get(user.id) ?? 0,
        clicked: stats.clicked.get(user.id) ?? 0,
      };
    })
    .filter((p) => !q || [p.name, p.email, p.palmstreet ?? ""].some((v) => v.toLowerCase().includes(q)))
    .sort((a, b) => (b.lastSentAt ?? "").localeCompare(a.lastSentAt ?? "") || a.name.localeCompare(b.name));
  return { people: people.slice(0, 200), anonymous };
}

export type PushPersonDetail = {
  person: Omit<PushPerson, "devices" | "installed" | "news" | "berries" | "lastSentAt" | "sent" | "received" | "clicked">;
  devices: {
    id: number;
    device: string | null;
    standalone: boolean;
    news: boolean;
    berries: boolean;
    lang: string;
    timeZone: string | null;
    createdAt: string;
    lastSentAt: string | null;
    failCount: number;
    sent: number;
    received: number;
    clicked: number;
  }[];
  deliveries: {
    id: number;
    campaignId: number;
    title: string;
    kind: string;
    device: string | null;
    status: string;
    error: string | null;
    createdAt: string;
    receivedAt: string | null;
    clickedAt: string | null;
  }[];
  berries: { linked: boolean; total: number; preview: { title: string; body: string } | null };
};

export async function pushPerson(userId: number): Promise<PushPersonDetail> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, image: true } });
  if (!user) throw new CampaignError("No existe esa cuenta");
  const [subs, deliveries, ps] = await Promise.all([
    prisma.pushSubscription.findMany({ where: { userId }, orderBy: { updatedAt: "desc" } }),
    prisma.pushDelivery.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 40 }),
    palmstreetOf([userId]),
  ]);
  const stats = await deliveryStats({ subscriptionId: { in: subs.map((s) => s.id) } }, "subscriptionId");
  const campaigns = await prisma.pushCampaign.findMany({
    where: { id: { in: Array.from(new Set(deliveries.map((d) => d.campaignId))) } },
    select: { id: true, title: true, kind: true },
  });
  const timeZone = zoneOr(subs[0]?.timeZone);
  const now = new Date();
  const pending = await pendingRewardsFor(userId, now, timeZone).catch(() => null);
  const preview = pending ? berryReminder(pending, hourIn(timeZone, now), now.getTime(), subs[0]?.lang ?? "es", undefined, true) : null;
  const extra = ps.get(userId);
  return {
    person: { userId, name: user.name || user.email, email: user.email, palmstreet: extra?.palmstreet ?? null, avatar: extra?.avatar ?? user.image ?? null },
    devices: subs.map((s) => ({
      id: s.id,
      device: s.device,
      standalone: s.standalone,
      news: s.topics.includes("news"),
      berries: s.topics.includes("berries"),
      lang: s.lang,
      timeZone: s.timeZone,
      createdAt: s.createdAt.toISOString(),
      lastSentAt: s.lastSentAt?.toISOString() ?? null,
      failCount: s.failCount,
      sent: stats.sent.get(s.id) ?? 0,
      received: stats.received.get(s.id) ?? 0,
      clicked: stats.clicked.get(s.id) ?? 0,
    })),
    deliveries: deliveries.map((d) => {
      const c = campaigns.find((x) => x.id === d.campaignId);
      return {
        id: d.id,
        campaignId: d.campaignId,
        title: c?.title ?? "(borrado)",
        kind: c?.kind ?? "manual",
        device: d.device,
        status: d.status,
        error: d.error,
        createdAt: d.createdAt.toISOString(),
        receivedAt: d.receivedAt?.toISOString() ?? null,
        clickedAt: d.clickedAt?.toISOString() ?? null,
      };
    }),
    berries: { linked: Boolean(pending?.linked), total: pending?.total ?? 0, preview: preview ? { title: preview.title, body: preview.body } : null },
  };
}
