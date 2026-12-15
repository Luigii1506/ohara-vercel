import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getRecording, orderWindow, videoSecondAt } from "@/lib/live-stream/recordings";

/**
 * Detalle de una orden del stream (el middleware exige ADMIN en /api/admin/*).
 *
 * Devuelve la orden, el aviso original de la plataforma (payload completo de
 * live_checkout_order_created), lo que el comprador escribió en el chat de ese
 * live y su historial de compras con nosotros.
 */

export const dynamic = "force-dynamic";

/**
 * Los eventos guardados antes del parser oficial tienen la envoltura del socket
 * ({ channel_name, payload: "<JSON string>" }); los nuevos ya traen el objeto
 * interno. Devuelve siempre el interno.
 */
function normalizePlatformPayload(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw ?? null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.payload === "string" && !("message_type" in obj)) {
    try {
      return JSON.parse(obj.payload);
    } catch {
      return raw;
    }
  }
  return raw;
}

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!id) return NextResponse.json({ error: "id inválido" }, { status: 400 });

  const order = await prisma.liveStreamOrder.findUnique({
    where: { id },
    include: {
      event: { select: { id: true, payload: true, createdAt: true, source: true, kind: true } },
    },
  });
  if (!order) return NextResponse.json({ error: "No existe" }, { status: 404 });

  // El comprador se identifica por su id en la plataforma; si no hay (orden
  // manual), por nombre.
  const buyerWhere = order.userId
    ? { platform: order.platform, userId: order.userId }
    : { platform: order.platform, username: { equals: order.username, mode: "insensitive" as const } };

  const [buyerOrders, chat, video] = await Promise.all([
    prisma.liveStreamOrder.findMany({
      where: buyerWhere,
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        liveId: true,
        productName: true,
        quantity: true,
        priceCents: true,
        currency: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.liveStreamEvent.findMany({
      where: { ...buyerWhere, liveId: order.liveId, kind: "chat" },
      orderBy: { id: "desc" },
      take: 50,
      select: { id: true, text: true, createdAt: true },
    }),
    orderVideo(order).catch((error) => {
      console.error("[live-stream] order video failed:", error);
      return null;
    }),
  ]);

  const paid = buyerOrders.filter((row) => row.status !== "REJECTED");
  const sameLive = paid.filter((row) => row.liveId === order.liveId);
  const sum = (rows: typeof paid) => rows.reduce((total, row) => total + (row.priceCents ?? 0), 0);

  return NextResponse.json({
    ok: true,
    order: { ...order, event: undefined },
    /** Aviso original de la plataforma ({ message_type, timestamp, payload }). */
    platformPayload: normalizePlatformPayload(order.event?.payload),
    eventSource: order.event?.source ?? null,
    buyer: {
      username: order.username,
      userId: order.userId,
      avatarUrl: order.avatarUrl,
      totals: {
        ordersAllTime: paid.length,
        spentAllTimeCents: sum(paid),
        ordersThisLive: sameLive.length,
        spentThisLiveCents: sum(sameLive),
        firstOrderAt: paid.length ? paid[paid.length - 1].createdAt : null,
        lives: new Set(paid.map((row) => row.liveId)).size,
      },
      orders: buyerOrders,
      chat: chat.reverse(),
    },
    video,
  });
}

/**
 * El clip de la orden en la repetición: cuando la marcaste como despachada.
 * El sobre se abre ANTES de marcarla, así que va desde el despacho anterior
 * hasta unos segundos después de este.
 */
async function orderVideo(order: { platform: string; liveId: string | null; createdAt: Date; lastOpenedAt: Date | null; quantity: number }) {
  if (!order.liveId) return null;
  const [recording, previous] = await Promise.all([
    getRecording(order.platform, order.liveId),
    order.lastOpenedAt
      ? prisma.liveStreamOrder.findFirst({
          where: { platform: order.platform, liveId: order.liveId, lastOpenedAt: { lt: order.lastOpenedAt } },
          orderBy: { lastOpenedAt: "desc" },
          select: { lastOpenedAt: true },
        })
      : Promise.resolve(null),
  ]);
  if (!recording) return { recording: null };
  const span = orderWindow(order, previous?.lastOpenedAt ?? null);
  const second = (at: Date | null) => (at && recording.durationSec ? videoSecondAt(recording.anchors, recording.durationSec, at) : null);
  return {
    recording,
    dispatchedAt: order.lastOpenedAt?.toISOString() ?? null,
    purchaseSec: second(span.purchaseAt),
    openFromSec: second(span.openFrom),
    openToSec: second(span.openTo),
  };
}
