/**
 * La gente de TikTok LIVE en Clientes (dueño 2026-12-24: «ver mis clientes con un ícono de TikTok para identificar qué
 * es de TikTok y qué de Palmstreet»). Cada persona = identidad `tt:<userId de TikTok>` (el id no cambia aunque cambie su
 * @). Sale de lo que el worker guarda en LiveStreamEvent con `platform: "tiktok"`: tiene ficha quien comentó o mandó un
 * regalo (entrar al live o dar like no cuenta: serían miles de desconocidos). Unir con su cuenta de Palmstreet = a mano
 * en Clientes, como siempre.
 */
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { ensureCustomers } from "@/lib/customers";
import { TIKTOK } from "./liveLog";

/** Identidad de Clientes de un userId de TikTok. */
export const tiktokIdentityKey = (userId: string) => `tt:${userId}`;

/** userIds de TikTok de las identidades de un cliente. */
export function tiktokUserIdsOf(identities: { key: string }[]): string[] {
  return identities.filter((i) => i.key.startsWith("tt:")).map((i) => i.key.slice(3));
}

/** Un regalo guardado (`kind: "gift"`): cuántos mandó de una vez y cuántas monedas de TikTok suman. */
export function readGift(payload: unknown): { gift: string; count: number; coins: number } {
  const gift = (payload ?? {}) as { giftName?: string | null; diamondCount?: number; repeatCount?: number };
  const count = Math.max(1, Math.round(Number(gift.repeatCount) || 1));
  return { gift: gift.giftName || "Regalo", count, coins: Math.max(0, Math.round(Number(gift.diamondCount) || 0)) * count };
}

// Por instancia: a quién ya se guardó y cómo se llama (no dos consultas por comentario).
const registered = new Map<string, string>();

/**
 * Quien comenta o regala en TikTok ya es cliente en ese momento, con su @ de hoy (igual que Palmstreet; antes su ficha nacía hasta abrir
 * Clientes). El nombre que puso el dueño a mano se queda.
 */
export async function registerTikTokPerson(seen: { userId: unknown; username: string; avatarUrl?: string | null; streamer?: string | null }): Promise<void> {
  const userId = seen.userId == null ? "" : String(seen.userId).trim();
  const name = seen.username.trim().replace(/^@+/, "").slice(0, 120);
  if (!userId || userId === "0" || !name || name.toLowerCase() === seen.streamer?.trim().replace(/^@+/, "").toLowerCase()) return;
  if (registered.get(userId) === name) return;
  const key = tiktokIdentityKey(userId);
  const known = await prisma.customerIdentity.findUnique({ where: { key }, select: { label: true, customerId: true } });
  if (!known) await ensureCustomers([{ key, label: name, avatarUrl: seen.avatarUrl || null }]);
  else if (known.label !== name) {
    await prisma.$transaction([
      prisma.customerIdentity.update({ where: { key }, data: { label: name } }),
      prisma.customer.updateMany({ where: { id: known.customerId, name: known.label }, data: { name } }),
    ]);
  }
  if (registered.size > 5000) registered.clear();
  registered.set(userId, name);
}

export type TikTokPerson = {
  userId: string;
  username: string;
  avatarUrl: string | null;
  messages: number;
  gifts: number;
  /** Monedas de TikTok de todos sus regalos. */
  coins: number;
  lives: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
};

type PersonRow = {
  userId: string;
  username: string | null;
  avatarUrl: string | null;
  messages: bigint;
  gifts: bigint;
  coins: bigint;
  lives: bigint;
  firstSeenAt: Date;
  lastSeenAt: Date;
};

/**
 * Todos los que comentaron o regalaron en un live de TikTok, con sus números (una consulta, sobre el índice
 * platform+kind+userId). `userIds` = solo esos.
 */
export async function tiktokPeople(userIds?: string[]): Promise<TikTokPerson[]> {
  if (userIds && !userIds.length) return [];
  const rows = await prisma.$queryRaw<PersonRow[]>`
    SELECT "userId",
      (array_agg(username ORDER BY id DESC) FILTER (WHERE username IS NOT NULL))[1] AS username,
      (array_agg("avatarUrl" ORDER BY id DESC) FILTER (WHERE "avatarUrl" IS NOT NULL))[1] AS "avatarUrl",
      COUNT(*) FILTER (WHERE kind = 'chat') AS messages,
      COALESCE(SUM(GREATEST(1, COALESCE((payload->>'repeatCount')::numeric, 1))) FILTER (WHERE kind = 'gift'), 0)::bigint AS gifts,
      COALESCE(SUM(COALESCE((payload->>'diamondCount')::numeric, 0) * GREATEST(1, COALESCE((payload->>'repeatCount')::numeric, 1))) FILTER (WHERE kind = 'gift'), 0)::bigint AS coins,
      COUNT(DISTINCT "liveId") AS lives,
      MIN("createdAt") AS "firstSeenAt",
      MAX("createdAt") AS "lastSeenAt"
    FROM "LiveStreamEvent"
    WHERE platform = ${TIKTOK} AND kind IN ('chat', 'gift') AND "userId" IS NOT NULL
      ${userIds ? Prisma.sql`AND "userId" = ANY(${userIds})` : Prisma.empty}
    GROUP BY "userId"`;
  return rows.map((row) => ({
    userId: row.userId,
    username: row.username ?? row.userId,
    avatarUrl: row.avatarUrl,
    messages: Number(row.messages),
    gifts: Number(row.gifts),
    coins: Number(row.coins),
    lives: Number(row.lives),
    firstSeenAt: row.firstSeenAt,
    lastSeenAt: row.lastSeenAt,
  }));
}
