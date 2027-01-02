import prisma from "@/lib/prisma";
import { TIKTOK } from "@/lib/tiktok/liveLog";
import { isRelayEcho } from "@/lib/tiktok/relay";
import { getVipMatcher } from "./vips";

/**
 * El chat junto (Palmstreet + TikTok) que el plugin de Chrome pone dentro de la página del live de Palmstreet
 * (integrations/chrome-extension/ps-chat.js; dueño 2027-01-02). Lo mismo que el chat de Studio: los comentarios de ese live y
 * los de TikTok desde que empezó, sin el eco de los que la tienda pasó de TikTok a Palmstreet.
 */
export type PluginChatItem = { id: number; p: "palmstreet" | "tiktok"; user: string; avatar: string | null; text: string; at: string; vip: boolean };

const PALMSTREET = "palmstreet";
const FIRST = 80;
const PAGE = 200;
const AROUND_MS = 10 * 60_000;
const SELECT = { id: true, platform: true, username: true, userId: true, avatarUrl: true, text: true, createdAt: true } as const;

/** `after` = el id más alto que ya tiene el plugin (0 = lo último). En orden, del más viejo al más nuevo. */
export async function readPluginChat(liveId: string, after: number): Promise<PluginChatItem[]> {
  const live = await prisma.liveStreamLive.findUnique({
    where: { platform_liveId: { platform: PALMSTREET, liveId } },
    select: { firstSeenAt: true, endedAt: true },
  });
  const from = new Date((live?.firstSeenAt.getTime() ?? Date.now()) - AROUND_MS);
  const until = live?.endedAt ? new Date(live.endedAt.getTime() + AROUND_MS) : null;
  const page = { orderBy: { id: after > 0 ? ("asc" as const) : ("desc" as const) }, take: after > 0 ? PAGE : FIRST, select: SELECT };
  const newer = { id: { gt: after } };
  const [palmstreet, tiktok, isVip] = await Promise.all([
    prisma.liveStreamEvent.findMany({ where: { platform: PALMSTREET, liveId, kind: "chat", ...newer }, ...page }),
    prisma.liveStreamEvent.findMany({
      where: { platform: TIKTOK, kind: "chat", createdAt: { gte: from, ...(until ? { lte: until } : {}) }, ...newer },
      ...page,
    }),
    getVipMatcher(),
  ]);
  const rows = [...palmstreet, ...tiktok].sort((a, b) => a.id - b.id);
  // Lo primero: los últimos de las dos. Después: si una viene llena, no pasar de ahí, para no brincarse los de la otra.
  const full = after > 0 ? [palmstreet, tiktok].filter((list) => list.length === PAGE).map((list) => list[list.length - 1].id) : [];
  const shown = after > 0 ? (full.length ? rows.filter((row) => row.id <= Math.min(...full)) : rows) : rows.slice(-FIRST);
  return shown.flatMap((row) => {
    const text = row.text?.trim();
    if (!text || (row.platform === PALMSTREET && isRelayEcho(row.userId, text))) return [];
    return [
      {
        id: row.id,
        p: row.platform === TIKTOK ? ("tiktok" as const) : ("palmstreet" as const),
        user: (row.username ?? "").replace(/^@+/, "") || "alguien",
        avatar: row.avatarUrl && /^https:\/\//.test(row.avatarUrl) ? row.avatarUrl : null,
        text: text.slice(0, 1000),
        at: row.createdAt.toISOString(),
        vip: row.platform === PALMSTREET && isVip({ userId: row.userId, username: row.username }),
      },
    ];
  });
}
