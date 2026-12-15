import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getRecording, orderWindow, parseRecordingUrl, recordingView, saveRecordings, videoSecondAt } from "@/lib/live-stream/recordings";

/**
 * Repeticiones de los lives (el middleware exige ADMIN en /api/admin/*).
 *
 *   GET  ?liveId=…  → { recording, orders: [{ …, openFromSec, openToSec }] } (por hora de despacho)
 *   GET            → { recordings: [...] } (las más recientes)
 *   POST { url }   → guarda un link pegado a mano («Ver repetición» de Palmstreet)
 */

export const dynamic = "force-dynamic";

const PLATFORM = "palmstreet";

export async function GET(request: NextRequest) {
  const liveId = request.nextUrl.searchParams.get("liveId");
  if (!liveId) {
    const rows = await prisma.liveStreamRecording.findMany({
      where: { platform: PLATFORM },
      orderBy: [{ startedAt: "desc" }, { createdAt: "desc" }],
      take: 100,
      select: {
        liveId: true,
        url: true,
        title: true,
        startedAt: true,
        endedAt: true,
        videoStartAt: true,
        durationSec: true,
        expiresAt: true,
        goneAt: true,
        archivedAt: true,
        archivedSegments: true,
        archiveTotal: true,
        archiveError: true,
      },
    });
    return NextResponse.json({ recordings: rows.map((r) => recordingView({ ...r, anchors: null })) });
  }
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(liveId)) return NextResponse.json({ error: "liveId inválido" }, { status: 400 });

  const [recording, orders] = await Promise.all([
    getRecording(PLATFORM, liveId),
    prisma.liveStreamOrder.findMany({
      where: { platform: PLATFORM, liveId, status: { not: "REJECTED" } },
      orderBy: { createdAt: "asc" },
      select: { id: true, username: true, avatarUrl: true, productName: true, quantity: true, orderNumber: true, createdAt: true, lastOpenedAt: true },
    }),
  ]);
  if (!recording) return NextResponse.json({ recording: null, orders: [] });
  // Despachos en orden: la apertura de cada sobre va desde el despacho anterior.
  const dispatches = orders
    .map((o) => o.lastOpenedAt?.getTime() ?? 0)
    .filter(Boolean)
    .sort((a, b) => a - b);
  const second = (at: Date | null) => (at && recording.durationSec ? videoSecondAt(recording.anchors, recording.durationSec, at) : null);

  // En el orden en que las despachaste (el clip es de ese momento); sin despachar al final.
  const byDispatch = [...orders].sort(
    (a, b) => (a.lastOpenedAt?.getTime() ?? Infinity) - (b.lastOpenedAt?.getTime() ?? Infinity) || a.createdAt.getTime() - b.createdAt.getTime()
  );

  return NextResponse.json({
    recording,
    orders: byDispatch.map((order) => {
      const opened = order.lastOpenedAt?.getTime() ?? 0;
      const prev = opened ? [...dispatches].reverse().find((t) => t < opened) : undefined;
      const span = orderWindow(order, prev ? new Date(prev) : null);
      return {
        id: order.id,
        username: order.username,
        avatarUrl: order.avatarUrl,
        productName: order.productName,
        quantity: order.quantity,
        orderNumber: order.orderNumber,
        createdAt: order.createdAt.toISOString(),
        openedAt: order.lastOpenedAt?.toISOString() ?? null,
        purchaseSec: second(span.purchaseAt),
        openFromSec: second(span.openFrom),
        openToSec: second(span.openTo),
      };
    }),
  });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { url?: string } | null;
  const url = String(body?.url ?? "").trim();
  const parsed = parseRecordingUrl(url);
  if (!parsed) {
    return NextResponse.json(
      { error: "Ese no es un link de repetición de Palmstreet (https://media.palmstreet.com/live/recordings/…/….m3u8)" },
      { status: 400 }
    );
  }
  await saveRecordings(PLATFORM, [{ url }]);
  const recording = await getRecording(PLATFORM, parsed.liveId);
  return NextResponse.json({ ok: true, recording });
}
