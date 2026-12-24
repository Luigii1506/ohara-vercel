import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { deliver, pushConfigured, PUSH_TARGET_SELECT } from "@/lib/push/send";
import {
  BODY_MAX,
  cleanPushImage,
  cleanPushUrl,
  messageFor,
  TITLE_MAX,
  type PushAudience,
} from "@/lib/push/rules";

/**
 * Studio → Notificaciones (solo ADMIN): el dueño escribe un mensaje y elige a quién. Cada envío queda en
 * `PushCampaign` con cuántos llegaron, fallaron y la abrieron. El recordatorio de Berries también deja su fila.
 */

export class CampaignError extends Error {}

/** A quién le llega cada audiencia (todas = quien tiene prendidas las «Novedades»). */
function audienceWhere(audience: PushAudience, adminId: number): Prisma.PushSubscriptionWhereInput {
  if (audience === "test") return { userId: adminId };
  if (audience === "accounts") return { topics: { has: "news" }, userId: { not: null } };
  return { topics: { has: "news" } };
}

export type PushOverview = {
  configured: boolean;
  stats: {
    total: number;
    accounts: number;
    ios: number;
    android: number;
    desktop: number;
    standalone: number;
    news: number;
    berries: number;
  };
  audiences: Record<PushAudience, number>;
  campaigns: {
    id: number;
    kind: string;
    title: string;
    body: string;
    url: string;
    audience: string;
    status: string;
    targeted: number;
    sent: number;
    failed: number;
    removed: number;
    clicks: number;
    createdAt: string;
    finishedAt: string | null;
  }[];
};

export async function pushOverview(adminId: number): Promise<PushOverview> {
  const count = (where: Prisma.PushSubscriptionWhereInput) => prisma.pushSubscription.count({ where });
  const [total, accounts, ios, android, desktop, standalone, news, berries, all, withAccount, mine, campaigns] = await Promise.all([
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
  ]);
  return {
    configured: pushConfigured(),
    stats: { total, accounts, ios, android, desktop, standalone, news, berries },
    audiences: { all, accounts: withAccount, test: mine },
    campaigns: campaigns.map((c) => ({
      id: c.id,
      kind: c.kind,
      title: c.title,
      body: c.body,
      url: c.url,
      audience: c.audience,
      status: c.status,
      targeted: c.targeted,
      sent: c.sent,
      failed: c.failed,
      removed: c.removed,
      clicks: c.clicks,
      createdAt: c.createdAt.toISOString(),
      finishedAt: c.finishedAt?.toISOString() ?? null,
    })),
  };
}

export type SendInput = {
  title?: unknown;
  body?: unknown;
  titleEn?: unknown;
  bodyEn?: unknown;
  url?: unknown;
  image?: unknown;
  audience?: unknown;
};

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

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
  const audience: PushAudience = input.audience === "accounts" || input.audience === "test" ? input.audience : "all";

  const targets = await prisma.pushSubscription.findMany({ where: audienceWhere(audience, adminId), select: PUSH_TARGET_SELECT });
  if (!targets.length)
    throw new CampaignError(audience === "test" ? "No tienes teléfonos con las notificaciones activadas (actívalas en tu perfil)" : "Nadie las tiene activadas todavía");

  const campaign = await prisma.pushCampaign.create({
    data: { kind: "manual", title, body, titleEn, bodyEn, url, image, audience, createdById: adminId, targeted: targets.length },
  });
  try {
    const result = await deliver(
      targets,
      (target) => ({ ...messageFor(target.lang, { title, body, titleEn, bodyEn }), url, image, tag: `c${campaign.id}`, c: campaign.id }),
      { ttlSec: 24 * 60 * 60 },
    );
    return prisma.pushCampaign.update({
      where: { id: campaign.id },
      data: { ...result, status: "sent", finishedAt: new Date() },
    });
  } catch (error) {
    await prisma.pushCampaign.update({ where: { id: campaign.id }, data: { status: "failed", finishedAt: new Date() } });
    throw error;
  }
}
