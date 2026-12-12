import { NextRequest, NextResponse } from "next/server";
import { prepareDownload } from "@/lib/live-stream/recordingDownload";

/**
 * Descargar un tramo de la repetición en mp4 (el middleware exige ADMIN).
 *   POST { liveId, from, to, name } → { url } (link de descarga, 1 h)
 * Ver lib/live-stream/recordingDownload.ts.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { liveId?: string; from?: number; to?: number; name?: string } | null;
  const liveId = String(body?.liveId ?? "");
  const from = Number(body?.from);
  const to = Number(body?.to);
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(liveId) || !Number.isFinite(from) || !Number.isFinite(to)) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  try {
    const result = await prepareDownload({ liveId, from, to, name: String(body?.name ?? `ohara-${liveId}`) });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[live-recordings] download failed:", error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
