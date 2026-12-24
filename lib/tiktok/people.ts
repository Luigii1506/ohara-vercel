/**
 * La gente de TikTok LIVE en Clientes (dueño 2026-12-24: «ver mis clientes con un ícono de TikTok para identificar qué
 * es de TikTok y qué de Palmstreet»). Cada persona = identidad `tt:<userId de TikTok>` (el id no cambia aunque cambie su
 * @). Sale de lo que el worker guarda en LiveStreamEvent con `platform: "tiktok"`: tiene ficha quien comentó o mandó un
 * regalo (entrar al live o dar like no cuenta: serían miles de desconocidos). Unir con su cuenta de Palmstreet = a mano
 * en Clientes, como siempre.
 */
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { TIKTOK } from "./liveLog";

/** Identidad de Clientes de un userId de TikTok. */
export const tiktokIdentityKey = (userId: string) => `tt:${userId}`;

/** userIds de TikTok de las identidades de un cliente. */
export function tiktokUserIdsOf(identities: { key: string }[]): string[] {
  return identities.filter((i) => i.key.startsWith("tt:")).map((i) => i.key.slice(3));
}

export type TikTokPerson = {
  userId: string;
  username: string;
  avatarUrl: string | null;
  messages: number;
  gifts: number;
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
      COUNT(*) FILTER (WHERE kind = 'gift') AS gifts,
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
    lives: Number(row.lives),
    firstSeenAt: row.firstSeenAt,
    lastSeenAt: row.lastSeenAt,
  }));
}
