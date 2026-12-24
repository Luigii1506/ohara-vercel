/**
 * Los lives de TikTok para Historial de lives (dueño 2026-12-24): misma forma que los de Palmstreet (`LiveItem`) +
 * `platform: "tiktok"` y sus números (regalos, follows…). Sin video, órdenes ni resumen de Muse (por ahora).
 */
import prisma from "@/lib/prisma";
import { TIKTOK, TIKTOK_LIVE_IDLE_MS, type TikTokLiveStats } from "@/lib/tiktok/liveLog";

export type TikTokHistoryStats = {
  streamer: string | null;
  gifts: number;
  diamonds: number;
  follows: number;
  shares: number;
  joins: number;
  shop: number;
  viewerPeak: number | null;
  likeTotal: number | null;
};

type Counts = { liveId: string; kind: string; n: number; people: number; diamonds: number; firstAt: Date; lastAt: Date };

export async function tiktokHistoryRows(limit = 200) {
  const lives = await prisma.liveStreamLive.findMany({
    where: { platform: TIKTOK },
    orderBy: { firstSeenAt: "desc" },
    take: limit,
    select: { liveId: true, firstSeenAt: true, lastSeenAt: true, endedAt: true, viewerCount: true, stats: true },
  });
  if (!lives.length) return [];
  const ids = lives.map((live) => live.liveId);
  const [counts, talkers] = await Promise.all([
    prisma.$queryRaw<Counts[]>`
      SELECT "liveId", kind, count(*)::int AS n, count(DISTINCT coalesce("userId", lower(username)))::int AS people,
        COALESCE(sum(CASE WHEN kind = 'gift'
          THEN COALESCE((payload->>'diamondCount')::int, 0) * COALESCE((payload->>'repeatCount')::int, 1) ELSE 0 END), 0)::int AS diamonds,
        min("createdAt") AS "firstAt", max("createdAt") AS "lastAt"
      FROM "LiveStreamEvent" WHERE platform = ${TIKTOK} AND "liveId" = ANY(${ids})
      GROUP BY 1, 2`,
    prisma.$queryRaw<{ liveId: string; username: string; n: number }[]>`
      SELECT "liveId", username, n FROM (
        SELECT "liveId", max(username) AS username, count(*)::int AS n,
          row_number() OVER (PARTITION BY "liveId" ORDER BY count(*) DESC) AS rk
        FROM "LiveStreamEvent"
        WHERE platform = ${TIKTOK} AND kind = 'chat' AND "liveId" = ANY(${ids}) AND username IS NOT NULL
        GROUP BY "liveId", coalesce("userId", lower(username))
      ) t WHERE rk <= 5 ORDER BY "liveId", n DESC`,
  ]);
  const now = Date.now();
  return lives.map((live) => {
    const mine = counts.filter((c) => c.liveId === live.liveId);
    const of = (kind: string) => mine.find((c) => c.kind === kind);
    const stats = (live.stats ?? {}) as TikTokLiveStats;
    const online = !live.endedAt && now - live.lastSeenAt.getTime() < TIKTOK_LIVE_IDLE_MS;
    const tiktok: TikTokHistoryStats = {
      streamer: stats.streamer ?? null,
      gifts: of("gift")?.n ?? 0,
      diamonds: of("gift")?.diamonds ?? 0,
      follows: of("follow")?.n ?? 0,
      shares: of("share")?.n ?? 0,
      joins: of("join")?.n ?? 0,
      shop: of("shop")?.n ?? 0,
      viewerPeak: stats.viewerPeak ?? live.viewerCount ?? null,
      likeTotal: stats.likeTotal ?? null,
    };
    return {
      platform: "tiktok" as const,
      tiktok,
      title: stats.title ?? null,
      buyers: null,
      tipsMxn: null,
      palmstreet: null,
      unshipped: null,
      recording: null,
      sales: null,
      liveId: live.liveId,
      startedAt: live.firstSeenAt,
      endedAt: online ? new Date(now) : live.endedAt ?? live.lastSeenAt,
      online,
      chats: of("chat")?.n ?? 0,
      chatters: of("chat")?.people ?? 0,
      orders: 0,
      units: 0,
      topChatters: talkers.filter((t) => t.liveId === live.liveId).map((t) => ({ username: t.username, n: t.n })),
      digest: null,
      backlog: 0,
    };
  });
}
