import { Prisma } from "@prisma/client";
import { syncPalmstreetNames } from "@/lib/customers/palmstreetNames";
import prisma from "@/lib/prisma";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { isPlatformVoided } from "@/lib/live-stream/types";
import { MEANINGFUL_SQL, NOT_SANDBOX_SQL, viewerKeyOf } from "./chat";

/**
 * Espectadores (LiveViewer): números sacados del chat guardado (mensajes,
 * lives, primera/última vez) + el perfil de la IA (profiles.ts).
 */

/** Recalcula los números de todos los espectadores con una sola consulta. */
export async function syncViewerStats(platform: string): Promise<number> {
  // Primero los nombres (también cuentan entrar y comprar): el del chat puede ser el de antes.
  if (platform === "palmstreet") await syncPalmstreetNames().catch((error) => console.error("[clientes] nombres", error));
  const count = await prisma.$executeRaw`
    INSERT INTO "LiveViewer" (platform, "viewerKey", "userId", username, aliases, "avatarUrl",
      "firstSeenAt", "lastSeenAt", "messageCount", "livesCount", "updatedAt")
    SELECT ${platform}, k.key, max(k."userId"),
      (array_agg(k.username ORDER BY k.id DESC))[1],
      array_agg(DISTINCT k.username),
      (array_agg(k."avatarUrl" ORDER BY k.id DESC) FILTER (WHERE coalesce(k."avatarUrl", '') <> ''))[1],
      min(k."createdAt"), max(k."createdAt"), count(*)::int, count(DISTINCT k."liveId")::int, now()
    FROM (
      SELECT e.*, coalesce(e."userId", 'name:' || lower(e.username)) AS key
      FROM "LiveStreamEvent" e
      WHERE e.platform = ${platform} AND e.kind = 'chat' AND e.username IS NOT NULL
        AND coalesce(e."userId", '') <> ${PALMSTREET_SELLER_ID} AND ${NOT_SANDBOX_SQL}
    ) k
    GROUP BY k.key
    ON CONFLICT (platform, "viewerKey") DO UPDATE SET
      "userId" = coalesce(excluded."userId", "LiveViewer"."userId"),
      username = coalesce(
        (SELECT i.label FROM "CustomerIdentity" i WHERE excluded.platform = 'palmstreet' AND i.key = 'ps:' || excluded."viewerKey"),
        excluded.username),
      aliases = ARRAY(SELECT DISTINCT unnest("LiveViewer".aliases || excluded.aliases)),
      "avatarUrl" = coalesce(excluded."avatarUrl", "LiveViewer"."avatarUrl"),
      "firstSeenAt" = excluded."firstSeenAt",
      "lastSeenAt" = excluded."lastSeenAt",
      "messageCount" = excluded."messageCount",
      "livesCount" = excluded."livesCount",
      "updatedAt" = now()
  `;
  return count;
}

export type PendingViewer = { id: number; viewerKey: string; username: string; pending: number; maxId: number };

/**
 * Espectadores con mensajes nuevos (con contenido) que la IA no ha leído.
 * `liveId` limita a quienes escribieron en ese live.
 */
export async function pendingProfileViewers(
  platform: string,
  { minNew = 5, limit = 12, liveId = null as string | null } = {}
): Promise<PendingViewer[]> {
  const liveFilter = liveId ? Prisma.sql`AND e."liveId" = ${liveId}` : Prisma.empty;
  return prisma.$queryRaw<PendingViewer[]>`
    SELECT v.id, v."viewerKey", v.username, count(e.id)::int AS pending, max(e.id)::int AS "maxId"
    FROM "LiveViewer" v
    JOIN "LiveStreamEvent" e
      ON e.platform = v.platform AND e.kind = 'chat'
     AND coalesce(e."userId", 'name:' || lower(e.username)) = v."viewerKey"
     AND e.id > v."profiledThroughId"
    WHERE v.platform = ${platform} AND v."optOut" = false
      AND ${MEANINGFUL_SQL} AND ${NOT_SANDBOX_SQL} ${liveFilter}
    GROUP BY v.id
    HAVING count(e.id) >= ${minNew}
    ORDER BY count(e.id) DESC
    LIMIT ${limit}
  `;
}

/** "!olvidame" / "!recuerdame" desde el chat (o el panel). */
export async function setViewerOptOut(
  platform: string,
  who: { userId: string | null; username: string },
  optOut: boolean
) {
  const viewerKey = viewerKeyOf(who);
  const now = new Date();
  await prisma.liveViewer.upsert({
    where: { platform_viewerKey: { platform, viewerKey } },
    create: {
      platform,
      viewerKey,
      userId: who.userId,
      username: who.username.replace(/^@+/, ""),
      firstSeenAt: now,
      lastSeenAt: now,
      optOut,
    },
    update: optOut ? { optOut: true, profile: Prisma.DbNull, profiledAt: null } : { optOut: false },
  });
}

const OPT_OUT_RE = /^\s*!\s*olv[ií]dame\b/i;
const OPT_IN_RE = /^\s*!\s*recu[eé]rdame\b/i;

/** Comando de privacidad en un mensaje del chat: true = olvidar, false = volver a recordar. */
export function parsePrivacyCommand(text: string | null | undefined): boolean | null {
  if (!text) return null;
  if (OPT_OUT_RE.test(text)) return true;
  if (OPT_IN_RE.test(text)) return false;
  return null;
}

/** Compras de una persona (todas las lives): cuántas, sobres y lo último. */
export async function purchaseStats(platform: string, who: { userId: string | null; username: string }) {
  const where: Prisma.LiveStreamOrderWhereInput = who.userId
    ? { platform, userId: who.userId }
    : { platform, username: { equals: who.username, mode: "insensitive" } };
  const orders = await prisma.liveStreamOrder.findMany({
    where: { ...where, status: { not: "REJECTED" } },
    orderBy: { createdAt: "desc" },
    select: { productName: true, quantity: true, createdAt: true, liveId: true, platformStatus: true, paymentStatus: true },
    take: 300,
  }).then((rows) => rows.filter((o) => !isPlatformVoided(o)));
  return {
    orders: orders.length,
    units: orders.reduce((sum, o) => sum + (o.quantity || 1), 0),
    lives: new Set(orders.map((o) => o.liveId)).size,
    recent: orders.slice(0, 4).map((o) => `${o.quantity > 1 ? `${o.quantity}× ` : ""}${o.productName}`),
    lastAt: orders[0]?.createdAt ?? null,
  };
}
