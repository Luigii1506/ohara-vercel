import prisma from "@/lib/prisma";
import { optOutKeys, SHIPPING_CODE_RE, viewerKeyOf } from "@/lib/live-assistant/chat";
import { ASSISTANT_VOICE_USERNAME, normalizeDigestData } from "@/lib/live-assistant/types";
import { customerHrefForViewer } from "@/lib/customers/links";
import { getRecording, orderWindow } from "@/lib/live-stream/recordings";
import { videoSecondAt, type RecordingView } from "@/lib/live-stream/recordingTime";
import { isPlatformVoided } from "@/lib/live-stream/types";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import type { LivePlatform } from "@/lib/live-stream/platform";
import type { TikTokLiveStats } from "@/lib/tiktok/liveLog";

/**
 * «Revisar live» (/studio/historial/<liveId>): todo lo de un live para el dueño, alineado al video.
 *
 *  - feed: chat + tu voz (+ lo que leíste de Ohara chan) + compras, cada uno con su segundo del video. El chat va a la
 *    hora en que llegó (como lo vieron en el live); la voz a `payload.spokenAt` (cuando lo dijiste en cámara).
 *  - orders: cada orden con su momento (compra / apertura del sobre), estado en Palmstreet, despacho, empacado,
 *    envío + guía y las cartas de Mystery. Lives sin órdenes nuestras (antes del 5 dic): las del export de Palmstreet
 *    en el horario del live.
 *  - kpis y el resumen de Muse (digest).
 *  - TikTok (dueño 2026-12-24, `?platform=tiktok`): chat + regalos, follows, compartidos y avisos de la tienda; sin video,
 *    órdenes ni resumen de Muse (eso es solo Palmstreet por ahora).
 */

const MAX_EVENTS = 15_000;

export type ReviewFeedItem = {
  id: number;
  kind: "chat" | "voice" | "assistant" | "purchase" | "gift" | "follow" | "share" | "shop";
  sec: number | null;
  at: string;
  username: string | null;
  avatarUrl: string | null;
  text: string;
  mine: boolean;
};

export type ReviewOrder = {
  key: string;
  orderNumber: string | null;
  username: string;
  avatarUrl: string | null;
  customerHref: string | null;
  product: string;
  quantity: number;
  priceMxn: number | null;
  saleType: string | null;
  /** "Cancelada" | "Reembolsada" (Palmstreet). */
  voided: string | null;
  at: string;
  sec: number | null;
  openFromSec: number | null;
  openToSec: number | null;
  dispatchedAt: string | null;
  packedAt: string | null;
  shippedAt: string | null;
  tracking: string | null;
  mystery: { name: string; code: string | null; imageUrl: string | null; tier: string; packed: boolean; returned: boolean }[];
  /** Solo del export (lives sin órdenes nuestras): no hay despacho ni empacado. */
  fromExport: boolean;
};

export type LiveReview = {
  liveId: string;
  platform: LivePlatform;
  title: string | null;
  startedAt: string;
  endedAt: string;
  recording: RecordingView | null;
  kpis: {
    salesMxn: number | null;
    orders: number;
    buyers: number;
    tipsMxn: number | null;
    giveaways: number;
    voided: number;
    unshipped: number;
    mysteryPacks: number;
    chats: number;
    chatters: number;
    voiceLines: number;
  };
  /** Solo TikTok. */
  tiktok: {
    streamer: string | null;
    gifts: number;
    diamonds: number;
    follows: number;
    shares: number;
    joins: number;
    shop: number;
    viewerPeak: number | null;
    likeTotal: number | null;
  } | null;
  feed: ReviewFeedItem[];
  orders: ReviewOrder[];
  topChatters: { username: string; n: number }[];
  topBuyers: { username: string; orders: number; mxn: number }[];
  digest: {
    summary: string;
    updatedAt: string;
    consolidatedAt: string | null;
    data: ReturnType<typeof normalizeDigestData>;
  } | null;
};

const voidLabel = (status: string | null | undefined, payment?: string | null) => {
  const text = `${status ?? ""} ${payment ?? ""}`;
  if (/refund/i.test(text)) return "Reembolsada";
  if (/cancel/i.test(text)) return "Cancelada";
  return null;
};

type Summary = { totalSales?: number; buyerCount?: number; orderCount?: number; tipsAmount?: number };

/** Renglón del feed para un evento de TikTok que no es chat. */
function tiktokLine(kind: string, payload: unknown): string {
  const p = (payload ?? {}) as { giftName?: string; diamondCount?: number; repeatCount?: number; webcastType?: string };
  if (kind === "gift") {
    const n = Number(p.repeatCount) || 1;
    const diamonds = (Number(p.diamondCount) || 0) * n;
    return `regaló ${p.giftName || "un regalo"}${n > 1 ? ` ×${n}` : ""}${diamonds ? ` · ${diamonds} 💎` : ""}`;
  }
  if (kind === "follow") return "te siguió";
  if (kind === "share") return "compartió el live";
  return `Tienda: ${p.webcastType ?? "aviso"}`;
}

export async function loadLiveReview(liveId: string, platform: LivePlatform = "palmstreet"): Promise<LiveReview | null> {
  const P = platform;
  const tiktok = P === "tiktok";
  const [recording, live, digest] = await Promise.all([
    tiktok ? Promise.resolve(null) : getRecording(P, liveId),
    prisma.liveStreamLive.findUnique({
      where: { platform_liveId: { platform: P, liveId } },
      select: { firstSeenAt: true, lastSeenAt: true, endedAt: true, platformSummary: true, viewerCount: true, stats: true },
    }),
    tiktok ? Promise.resolve(null) : prisma.liveStreamDigest.findUnique({ where: { platform_liveId: { platform: P, liveId } } }),
  ]);

  const [events, voice, optOut] = await Promise.all([
    prisma.liveStreamEvent.findMany({
      where: { platform: P, liveId, kind: { in: tiktok ? ["chat", "gift", "follow", "share", "shop"] : ["chat", "purchase"] } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: MAX_EVENTS,
      select: { id: true, kind: true, text: true, username: true, userId: true, avatarUrl: true, createdAt: true, payload: true },
    }),
    tiktok
      ? Promise.resolve([])
      : prisma.liveStreamEvent.findMany({
          where: { platform: P, liveId, kind: "speech" },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: 3000,
          select: { id: true, text: true, username: true, createdAt: true, payload: true },
        }),
    tiktok ? Promise.resolve(new Set<string>()) : optOutKeys(P),
  ]);
  if (!recording && !live && !events.length) return null;

  const startedAt =
    (recording?.startedAt ? new Date(recording.startedAt) : null) ?? events[0]?.createdAt ?? live?.firstSeenAt ?? new Date();
  const endedAt =
    (recording?.endedAt ? new Date(recording.endedAt) : null) ??
    live?.endedAt ??
    events[events.length - 1]?.createdAt ??
    live?.lastSeenAt ??
    startedAt;
  const secAt = (at: Date | null) =>
    at && recording?.durationSec ? videoSecondAt(recording.anchors, recording.durationSec, at) : null;

  // ── Chat + voz ───────────────────────────────────────────────────────
  const feed: ReviewFeedItem[] = [];
  const talk = new Map<string, { username: string; n: number }>();
  const chatters = new Set<string>();
  let chats = 0;
  const tk = { gifts: 0, diamonds: 0, follows: 0, shares: 0, shop: 0 };
  for (const row of events) {
    if (tiktok && row.kind !== "chat") {
      const p = (row.payload ?? {}) as { diamondCount?: number; repeatCount?: number };
      if (row.kind === "gift") {
        tk.gifts += 1;
        tk.diamonds += (Number(p.diamondCount) || 0) * (Number(p.repeatCount) || 1);
      } else if (row.kind === "follow") tk.follows += 1;
      else if (row.kind === "share") tk.shares += 1;
      else if (row.kind === "shop") tk.shop += 1;
      feed.push({
        id: row.id,
        kind: row.kind as ReviewFeedItem["kind"],
        sec: null,
        at: row.createdAt.toISOString(),
        username: row.username,
        avatarUrl: row.avatarUrl,
        text: tiktokLine(row.kind, row.payload),
        mine: false,
      });
      continue;
    }
    const text = (row.text ?? "").trim();
    if (!text) continue;
    if (row.kind === "chat") {
      const key = viewerKeyOf({ userId: row.userId, username: row.username });
      if (optOut.has(key) || SHIPPING_CODE_RE.test(text)) continue;
      const mine = !tiktok && row.userId === PALMSTREET_SELLER_ID;
      chats += 1;
      if (!mine) {
        chatters.add(key);
        if (row.username && text.length >= 2 && !/^[\d\s.,;:!?¡¿()+\-*#@'"]+$/.test(text)) {
          const t = talk.get(key) ?? { username: row.username, n: 0 };
          t.n += 1;
          talk.set(key, t);
        }
      }
    }
    feed.push({
      id: row.id,
      kind: row.kind === "purchase" ? "purchase" : "chat",
      sec: secAt(row.createdAt),
      at: row.createdAt.toISOString(),
      username: row.username,
      avatarUrl: row.avatarUrl,
      text,
      mine: !tiktok && row.userId === PALMSTREET_SELLER_ID,
    });
  }
  for (const row of voice) {
    const text = (row.text ?? "").trim();
    if (!text) continue;
    const payload = (row.payload ?? {}) as { spokenAt?: string };
    const spoken = payload.spokenAt ? new Date(payload.spokenAt) : row.createdAt;
    const assistant = row.username === ASSISTANT_VOICE_USERNAME;
    feed.push({
      id: row.id,
      kind: assistant ? "assistant" : "voice",
      sec: secAt(Number.isNaN(spoken.getTime()) ? row.createdAt : spoken),
      at: (Number.isNaN(spoken.getTime()) ? row.createdAt : spoken).toISOString(),
      username: assistant ? "Ohara chan" : "Tú",
      avatarUrl: null,
      text,
      mine: true,
    });
  }
  feed.sort((a, b) => a.at.localeCompare(b.at) || a.id - b.id);
  // «Chat en vivo» avanza por segundo del video y se detenía en el primer renglón
  // sin segundo: la voz que se prende antes de que arranque el video (o lo dicho en
  // un corte) dejaba toda la voz sin salir (2026-12-18). Sin segundo = el del renglón
  // anterior (antes del video = 0:00).
  let carry = 0;
  // Sin video (TikTok): cada renglón con su hora, sin segundo.
  if (!tiktok) for (const item of feed) {
    if (item.sec === null) item.sec = carry;
    else carry = item.sec;
  }

  // ── Órdenes ──────────────────────────────────────────────────────────
  // TikTok: sin órdenes por ahora (y nunca el export de Palmstreet de ese horario).
  const liveOrders = await prisma.liveStreamOrder.findMany({
    where: { platform: P, liveId, status: { not: "REJECTED" } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true, username: true, userId: true, avatarUrl: true, productName: true, quantity: true, orderNumber: true,
      priceCents: true, saleType: true, platformStatus: true, paymentStatus: true, createdAt: true, lastOpenedAt: true,
    },
  });

  let orders: ReviewOrder[];
  if (liveOrders.length) {
    const ids = liveOrders.map((o) => o.id);
    const [draws, fulfillment, exported] = await Promise.all([
      prisma.mysteryDraw.findMany({
        where: { orderId: { in: ids } },
        orderBy: [{ orderId: "asc" }, { packIndex: "asc" }],
        select: { orderId: true, poolCardId: true, cardName: true, cardCode: true, imageUrl: true, tier: true, packedAt: true, returnedAt: true },
      }),
      prisma.saleFulfillment.findMany({
        where: { saleKey: { in: ids.flatMap((id) => [`stream:${id}`, `mystery:${id}`]) } },
      }),
      prisma.platformOrderRecord.findMany({
        where: { platform: P, orderNumber: { in: liveOrders.map((o) => o.orderNumber).filter((n): n is string => Boolean(n)) } },
        select: { orderNumber: true, priceCents: true, quantity: true },
      }),
    ]);
    const drawsOf = new Map<number, typeof draws>();
    for (const d of draws) drawsOf.set(d.orderId, [...(drawsOf.get(d.orderId) ?? []), d]);
    const fOf = new Map(fulfillment.map((f) => [f.saleKey, f]));
    const exportMxn = new Map<string, number>();
    for (const row of exported) exportMxn.set(row.orderNumber, (exportMxn.get(row.orderNumber) ?? 0) + (row.priceCents * row.quantity) / 100);
    const dispatches = liveOrders.map((o) => o.lastOpenedAt?.getTime() ?? 0).filter(Boolean).sort((a, b) => a - b);

    orders = liveOrders.map((o) => {
      const mysteryDraws = drawsOf.get(o.id) ?? [];
      const isMystery = mysteryDraws.length > 0;
      const f = fOf.get(`${isMystery ? "mystery" : "stream"}:${o.id}`);
      const opened = o.lastOpenedAt?.getTime() ?? 0;
      const prev = opened ? [...dispatches].reverse().find((t) => t < opened) : undefined;
      const span = orderWindow(o, prev ? new Date(prev) : null);
      const withCard = mysteryDraws.filter((d) => d.poolCardId !== null);
      const packedAt = isMystery
        ? withCard.length && withCard.every((d) => d.packedAt || d.returnedAt)
          ? withCard.map((d) => d.packedAt).filter(Boolean).sort().pop()?.toISOString() ?? null
          : null
        : f?.packedAt?.toISOString() ?? null;
      return {
        key: `order:${o.id}`,
        orderNumber: o.orderNumber,
        username: o.username ?? "?",
        avatarUrl: o.avatarUrl,
        customerHref: customerHrefForViewer({ userId: o.userId, username: o.username }),
        product: o.productName ?? "Orden",
        quantity: o.quantity || 1,
        priceMxn: o.priceCents ? o.priceCents / 100 : o.orderNumber && exportMxn.has(o.orderNumber) ? exportMxn.get(o.orderNumber)! : o.saleType === "giveaway" ? 0 : null,
        saleType: o.saleType,
        voided: isPlatformVoided(o) ? voidLabel(o.platformStatus, o.paymentStatus) ?? "Cancelada" : null,
        at: o.createdAt.toISOString(),
        sec: secAt(span.purchaseAt),
        openFromSec: secAt(span.openFrom),
        openToSec: secAt(span.openTo),
        dispatchedAt: o.lastOpenedAt?.toISOString() ?? null,
        packedAt,
        shippedAt: f?.shippedAt?.toISOString() ?? null,
        tracking: f?.trackingNumber ?? null,
        mystery: withCard.map((d) => ({
          name: d.cardName ?? "Carta",
          code: d.cardCode,
          imageUrl: d.imageUrl,
          tier: d.tier,
          packed: Boolean(d.packedAt),
          returned: Boolean(d.returnedAt),
        })),
        fromExport: false,
      };
    });
  } else if (tiktok) {
    orders = [];
  } else {
    // Antes de conectar la extensión: el export de Palmstreet en el horario del live.
    const rows = await prisma.platformOrderRecord.findMany({
      where: {
        platform: P,
        orderedAt: { gte: new Date(startedAt.getTime() - 10 * 60_000), lte: new Date(endedAt.getTime() + 30 * 60_000) },
      },
      orderBy: { orderedAt: "asc" },
      select: { orderNumber: true, itemTitle: true, username: true, buyerKey: true, orderedAt: true, quantity: true, priceCents: true, status: true },
    });
    const byOrder = new Map<string, typeof rows>();
    for (const r of rows) byOrder.set(r.orderNumber, [...(byOrder.get(r.orderNumber) ?? []), r]);
    orders = Array.from(byOrder.entries()).map(([orderNumber, items]) => {
      const first = items[0];
      const voided = items.every((i) => voidLabel(i.status)) ? voidLabel(first.status) : null;
      return {
        key: `export:${orderNumber}`,
        orderNumber,
        username: first.username,
        avatarUrl: null,
        customerHref: `/studio/clientes/${encodeURIComponent(`ps:${first.buyerKey}`)}`,
        product: items.map((i) => (i.quantity > 1 ? `${i.itemTitle} ×${i.quantity}` : i.itemTitle)).join(" · "),
        quantity: items.reduce((n, i) => n + i.quantity, 0),
        priceMxn: items.reduce((sum, i) => sum + (i.priceCents * i.quantity) / 100, 0),
        saleType: null,
        voided,
        at: first.orderedAt.toISOString(),
        sec: secAt(first.orderedAt),
        openFromSec: null,
        openToSec: null,
        dispatchedAt: null,
        packedAt: null,
        shippedAt: null,
        tracking: null,
        mystery: [],
        fromExport: true,
      };
    });
  }

  // ── Números ──────────────────────────────────────────────────────────
  const summary = (live?.platformSummary ?? null) as Summary | null;
  const valid = orders.filter((o) => !o.voided);
  const buyerMap = new Map<string, { username: string; orders: number; mxn: number }>();
  for (const o of valid) {
    const k = o.username.toLowerCase();
    const b = buyerMap.get(k) ?? { username: o.username, orders: 0, mxn: 0 };
    b.orders += 1;
    b.mxn += o.priceMxn ?? 0;
    buyerMap.set(k, b);
  }
  const sum = valid.reduce((s, o) => s + (o.priceMxn ?? 0), 0);

  const tiktokStats = (tiktok ? live?.stats ?? {} : {}) as TikTokLiveStats;
  return {
    liveId,
    platform: P,
    title: recording?.title ?? (tiktok ? tiktokStats.title ?? null : null),
    startedAt: startedAt.toISOString(),
    endedAt: endedAt.toISOString(),
    recording,
    kpis: {
      salesMxn: summary?.totalSales ?? (sum || null),
      orders: summary?.orderCount ?? valid.length,
      buyers: summary?.buyerCount ?? buyerMap.size,
      tipsMxn: summary?.tipsAmount ?? null,
      giveaways: valid.filter((o) => o.saleType === "giveaway").length,
      voided: orders.length - valid.length,
      unshipped: orders.some((o) => !o.fromExport) ? valid.filter((o) => !o.shippedAt).length : 0,
      mysteryPacks: orders.reduce((n, o) => n + o.mystery.length, 0),
      chats,
      chatters: chatters.size,
      voiceLines: voice.length,
    },
    tiktok: tiktok
      ? {
          streamer: tiktokStats.streamer ?? null,
          ...tk,
          joins: await prisma.liveStreamEvent.count({ where: { platform: P, liveId, kind: "join" } }),
          viewerPeak: tiktokStats.viewerPeak ?? live?.viewerCount ?? null,
          likeTotal: tiktokStats.likeTotal ?? null,
        }
      : null,
    feed,
    orders,
    topChatters: Array.from(talk.values()).sort((a, b) => b.n - a.n).slice(0, 8),
    topBuyers: Array.from(buyerMap.values()).sort((a, b) => b.mxn - a.mxn || b.orders - a.orders).slice(0, 8),
    digest: digest
      ? {
          summary: digest.summary,
          updatedAt: digest.updatedAt.toISOString(),
          consolidatedAt: digest.consolidatedAt?.toISOString() ?? null,
          data: normalizeDigestData(digest.data),
        }
      : null,
  };
}
