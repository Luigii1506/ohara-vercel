import prisma from "@/lib/prisma";
import { getCurrentLiveId } from "@/lib/live-stream/orderQueue";
import { sandboxLiveId } from "@/lib/live-stream/sandbox";
import { isLiveOnline } from "@/lib/live-stream/types";

/** Los juegos solo se juegan durante el live, de Palmstreet o de TikTok (dueño 2026-12-25). */
export async function gamesOnline() {
  if (sandboxLiveId()) return true;
  const lives = await prisma.liveStreamLive.findMany({
    where: { endedAt: null },
    orderBy: { lastSeenAt: "desc" },
    take: 5,
    select: { lastSeenAt: true, endedAt: true },
  });
  return lives.some((live) => isLiveOnline(live));
}

/** El live en el que cuenta lo que se juega ahorita. */
export const liveNow = getCurrentLiveId;
