import prisma from "@/lib/prisma";
import { getCurrentLiveId } from "@/lib/live-stream/orderQueue";
import { sandboxLiveId } from "@/lib/live-stream/sandbox";
import { isLiveOnline } from "@/lib/live-stream/types";
import { nightOf, type Night } from "@/lib/chests/night";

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

let night: { at: number; liveId: string | null; value: Night } | null = null;
/** Ese live y dónde empieza: de ahí sale qué fichas son de hoy (lib/chests/night.ts). */
export async function nightNow(liveId: string | null): Promise<Night> {
  if (night && night.liveId === liveId && Date.now() - night.at < 30_000) return night.value;
  const lives = await prisma.liveStreamLive.findMany({ where: { platform: "palmstreet" }, orderBy: { firstSeenAt: "desc" }, take: 20, select: { liveId: true, firstSeenAt: true, lastSeenAt: true, endedAt: true } });
  night = { at: Date.now(), liveId, value: nightOf(lives, liveId) };
  return night.value;
}
