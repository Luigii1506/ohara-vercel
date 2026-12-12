import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { archivedPlaylist, verifyPlayback } from "@/lib/live-stream/recordingArchive";

/**
 * Playlist del respaldo en R2 de la repetición de un live. Link firmado
 * (`signedPlaybackPath`, 24 h): lo usan el reproductor del panel y los
 * comandos de ffmpeg. Cada segmento sale como link prefirmado de R2.
 */

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: { liveId: string } }) {
  const liveId = params.liveId;
  const exp = request.nextUrl.searchParams.get("exp");
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(liveId) || !verifyPlayback(liveId, exp, request.nextUrl.searchParams.get("sig"))) {
    return NextResponse.json({ error: "Link vencido o inválido" }, { status: 403 });
  }
  const row = await prisma.liveStreamRecording.findUnique({
    where: { platform_liveId: { platform: "palmstreet", liveId } },
    select: { archiveKey: true, archivedAt: true },
  });
  if (!row?.archiveKey || !row.archivedAt) return NextResponse.json({ error: "Sin respaldo" }, { status: 404 });

  const ttl = Number(exp) - Math.floor(Date.now() / 1000);
  const playlist = await archivedPlaylist(row.archiveKey, ttl);
  return new NextResponse(playlist, {
    headers: {
      "Content-Type": "application/vnd.apple.mpegurl",
      "Cache-Control": "private, no-store",
    },
  });
}
