import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { pickCurrentLive } from "@/lib/live-stream/orderQueue";
import { isLiveSandbox, LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { isLiveOnline, isOlderVersion, LIVE_STREAM_EXT_LATEST } from "@/lib/live-stream/types";

export const dynamic = "force-dynamic";

const PLATFORM = "palmstreet";

/**
 * Encabezado de Ohara Studio: ¿hay live?, ¿la extensión sigue leyendo?, ¿OBS
 * tiene abierto el overlay? Solo ADMIN (middleware de /api/admin). Barato: tres
 * lecturas por índice, el shell lo pide cada 20 s.
 */
export async function GET() {
  const sandbox = isLiveSandbox();
  const overlayToken = getLiveOverlayToken();
  const [lives, stock, overlay] = await Promise.all([
    prisma.liveStreamLive.findMany({
      where: { platform: PLATFORM, liveId: { not: LIVE_SANDBOX_LIVE_ID } },
      orderBy: { lastSeenAt: "desc" },
      take: 10,
      select: { liveId: true, lastSeenAt: true, lastFrameAt: true, endedAt: true, viewerCount: true, extVersion: true },
    }),
    // La extensión también lee el stock en el Seller Hub sin live: cuenta como «viva».
    prisma.platformProductStock.findFirst({
      where: { platform: PLATFORM },
      orderBy: { seenAt: "desc" },
      select: { seenAt: true },
    }),
    overlayToken
      ? prisma.liveOverlayState.findUnique({ where: { token: overlayToken }, select: { mainSeenAt: true } })
      : Promise.resolve(null),
  ]);

  const now = Date.now();
  const current = pickCurrentLive(lives);
  const online = current ? isLiveOnline(current, now) : false;
  // Puede haber dos compus (o una pestaña vieja olvidada): se muestra la versión más
  // nueva de los últimos 10 min y se avisa si alguna otra sigue con una vieja.
  const recent = lives.filter((row) => row.extVersion && now - row.lastSeenAt.getTime() < 10 * 60_000).map((row) => row.extVersion!);
  const pool = recent.length ? recent : lives.flatMap((row) => (row.extVersion ? [row.extVersion] : [])).slice(0, 1);
  const version = pool.reduce<string | null>((best, v) => (!best || isOlderVersion(best, v) ? v : best), null);
  const olderAlso = recent.find((v) => isOlderVersion(v, LIVE_STREAM_EXT_LATEST)) ?? null;
  const extSeen = Math.max(lives[0]?.lastSeenAt.getTime() ?? 0, stock?.seenAt.getTime() ?? 0);

  return NextResponse.json({
    now: new Date(now).toISOString(),
    sandbox,
    live: current
      ? {
          liveId: current.liveId,
          online,
          viewerCount: online ? current.viewerCount : null,
          lastSeenAt: current.lastSeenAt.toISOString(),
          endedAt: current.endedAt?.toISOString() ?? null,
        }
      : null,
    extension: {
      version,
      latest: LIVE_STREAM_EXT_LATEST,
      outdated: isOlderVersion(version, LIVE_STREAM_EXT_LATEST),
      /** Otra compu o pestaña mandando con una versión vieja (aunque la principal esté al día). */
      olderAlso: olderAlso && olderAlso !== version ? olderAlso : null,
      seenAt: extSeen ? new Date(extSeen).toISOString() : null,
    },
    obs: { seenAt: overlay?.mainSeenAt?.toISOString() ?? null },
  });
}
