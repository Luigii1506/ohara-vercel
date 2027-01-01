import { NextRequest, NextResponse } from "next/server";
import { sandboxLiveId } from "@/lib/live-stream/sandbox";
import { getToken } from "next-auth/jwt";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { palmstreetAccountNamed } from "@/lib/customers/search";
import { fichasOf } from "@/lib/chests/fichaProducts";
import { voidCancelledPlays } from "@/lib/chests/fichas";
import { readSala } from "@/lib/chests/plan";
import { queueChanged, syncSala } from "@/lib/chests/sala";
import {
  EMOJI_RE,
  LIVE_STREAM_EXT_LATEST,
  LIVE_STREAM_ORDER_STATUSES,
  LIVE_STREAM_PLATFORMS,
  isLiveOnline,
  isPlatformVoided,
  packsOf,
  queueBuyerKey,
  splitPollTokens,
  type LiveStreamOrderStatusValue,
  type LiveStreamPollOption,
} from "@/lib/live-stream/types";
import {
  POLL_DURATIONS_SEC,
  POLL_MAX_DURATION_SEC,
  POLL_REVEAL_MS,
  settleExpiredPolls,
} from "@/lib/live-stream/polls";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { TIKTOK } from "@/lib/tiktok/liveLog";
import { isRelayEcho } from "@/lib/tiktok/relay";
import { getVipMatcher, isVipActive, listVips } from "@/lib/live-stream/vips";
import { LIVE_OVERLAY_QUEUE_OTHERS, LIVE_OVERLAY_QUEUE_POSITIONS, LIVE_OVERLAY_QUEUE_VIEWS } from "@/lib/live-overlay/types";
import {
  OrderQueueError,
  announceQueue,
  buildOrderQueueFromRows,
  getQueueRankMatcher,
  getQueueLayout,
  attendedBuyer,
  loadOrderQueue,
  dispatchCurrentOrder,
  pickCurrentLive,
  recordQueueStep,
  addVip,
  announceShoutout,
  moveQueueOrder,
  moveQueueOrderToEnd,
  removeVip,
  resetQueueOrder,
  setQueueBoard,
  setQueuePosition,
  setOtherView,
  setQueueView,
  undoLastPack,
} from "@/lib/live-stream/orderQueue";

/**
 * Panel /studio/en-vivo/stream (el middleware ya exige rol ADMIN en /api/admin/*).
 *
 *   GET  ?platform=palmstreet&liveId=<id|all>&afterEventId=<n>&kinds=chat,purchase
 *        → conexión de la extensión, compras, eventos recientes, encuestas.
 *        &view=orders → solo compras + fila (la pestaña Órdenes del Live Desk).
 *   POST { action, ... } → ver ACTIONS abajo.
 */

export const dynamic = "force-dynamic";

const EVENT_PAGE = 200;

const platformOf = (value: string | null) =>
  value && (LIVE_STREAM_PLATFORMS as readonly string[]).includes(value) ? value : "palmstreet";


const LIVE_SELECT = {
  platform: true,
  liveId: true,
  firstSeenAt: true,
  lastSeenAt: true,
  lastFrameAt: true,
  endedAt: true,
  viewerCount: true,
  tabCount: true,
  tabsDiscarded: true,
  extVersion: true,
  platformOrderCount: true,
  platformGmvCents: true,
  platformOrdersAt: true,
  platformSummary: true,
  platformSummaryAt: true,
} satisfies Prisma.LiveStreamLiveSelect;

const ORDER_LIST_SELECT = {
  id: true,
  platform: true,
  liveId: true,
  eventId: true,
  username: true,
  userId: true,
  avatarUrl: true,
  productName: true,
  quantity: true,
  externalOrderId: true,
  productId: true,
  priceCents: true,
  currency: true,
  firstPurchase: true,
  origin: true,
  orderNumber: true,
  platformStatus: true,
  paymentStatus: true,
  saleType: true,
  platformSyncedAt: true,
  status: true,
  note: true,
  position: true,
  openedCount: true,
  lastOpenedAt: true,
  queueKey: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.LiveStreamOrderSelect;

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const platform = platformOf(params.get("platform"));
  const afterEventId = Number(params.get("afterEventId") ?? 0) || 0;
  // Solo compras + fila: sin chat, encuestas ni depuración (se pide cada 2 s).
  const ordersOnly = params.get("view") === "orders";
  const includeEvents = !ordersOnly && params.get("includeEvents") !== "0";
  const includePolls = !ordersOnly && params.get("includePolls") !== "0";
  const includeRaw = !ordersOnly && params.get("includeRaw") !== "0";
  const includeTemplates = !ordersOnly && params.get("includeTemplates") !== "0";
  const kinds = (params.get("kinds") ?? "")
    .split(",")
    .map((kind) => kind.trim())
    .filter(Boolean);

  const overlayToken = getLiveOverlayToken();

  // Ronda 1 (en paralelo): cerrar encuestas vencidas, leer lives, layout de fila, VIPs y matcher.
  const [closedPolls, liveRows, queueLayout, vips, isVip] = await Promise.all([
    includePolls ? settleExpiredPolls() : Promise.resolve(0),
    prisma.liveStreamLive.findMany({
      where: { platform },
      orderBy: { lastSeenAt: "desc" },
      take: 15,
      select: LIVE_SELECT,
    }),
    overlayToken ? getQueueLayout(overlayToken) : Promise.resolve(null),
    listVips(platform),
    getVipMatcher(),
  ]);
  if (closedPolls > 0) await pushOverlayState();

  const lives = liveRows.map((row) => ({ ...row, online: isLiveOnline(row) }));
  const onlineLives = lives.filter((row) => row.online);
  // "Live actual": el que está recibiendo chat ahora (último frame real); si
  // ninguno está en línea, el último que se vio. Es el live de la fila.
  const current = pickCurrentLive(lives);
  const currentQueueLiveId = sandboxLiveId() || current?.liveId || null;

  const requestedLive = params.get("liveId");
  const liveId = requestedLive === "all" ? null : requestedLive || currentQueueLiveId;
  const liveWhere = liveId ? { liveId } : {};
  const selected = liveId ? lives.find((row) => row.liveId === liveId) ?? null : null;
  const reuseOrdersForQueue = Boolean(liveId && currentQueueLiveId && liveId === currentQueueLiveId);

  // Ronda 2 (en paralelo): órdenes (sin platformData/statusHistory), eventos, encuestas, conteo raw y cola si es otro live.
  // Chat unificado (dueño 2026-12-24, transmite en las dos a la vez): en el live ACTUAL de Palmstreet también salen los
  // comentarios de TikTok desde que empezó, con su plataforma. Los ids son de la misma tabla: el cursor sirve igual.
  const tiktokSince =
    includeEvents && platform === "palmstreet" && selected && liveId === currentQueueLiveId && (!kinds.length || kinds.includes("chat"))
      ? new Date(new Date(selected.firstSeenAt).getTime() - 10 * 60_000)
      : null;
  const [orders, events, polls, rawCount, templates, separateQueue, tiktokEvents] = await Promise.all([
    prisma.liveStreamOrder.findMany({
      where: { platform, ...liveWhere },
      orderBy: [{ createdAt: "asc" }],
      take: 500,
      select: ORDER_LIST_SELECT,
    }),
    !includeEvents
      ? Promise.resolve([])
      : prisma.liveStreamEvent.findMany({
          where: {
            platform,
            ...liveWhere,
            ...(afterEventId ? { id: { gt: afterEventId } } : {}),
            ...(kinds.length ? { kind: { in: kinds } } : {}),
          },
          orderBy: { id: "desc" },
          take: EVENT_PAGE,
          select: {
            id: true,
            kind: true,
            source: true,
            username: true,
            userId: true,
            avatarUrl: true,
            text: true,
            createdAt: true,
            // El payload completo solo para raw (depurar el parser).
            payload: kinds.length === 1 && kinds[0] === "raw",
          },
        }),
    !includePolls
      ? Promise.resolve([])
      : prisma.liveStreamPoll.findMany({
          where: { platform },
          orderBy: { createdAt: "desc" },
          take: 30,
          include: {
            votes: {
              orderBy: { updatedAt: "desc" },
              select: { username: true, avatarUrl: true, optionKey: true, text: true, updatedAt: true },
            },
          },
        }),
    !includeRaw ? Promise.resolve(0) : prisma.liveStreamEvent.count({ where: { platform, kind: "raw", ...liveWhere } }),
    !includeTemplates ? Promise.resolve([]) : listTemplates(),
    reuseOrdersForQueue ? Promise.resolve(null) : loadOrderQueue(platform, currentQueueLiveId),
    !tiktokSince
      ? Promise.resolve([])
      : prisma.liveStreamEvent.findMany({
          where: {
            platform: TIKTOK,
            kind: "chat",
            createdAt: { gte: tiktokSince },
            ...(afterEventId ? { id: { gt: afterEventId } } : {}),
          },
          orderBy: { id: "desc" },
          take: EVENT_PAGE,
          select: { id: true, kind: true, source: true, username: true, userId: true, avatarUrl: true, text: true, createdAt: true },
        }),
  ]);

  const sala = await readSala();
  const queue = reuseOrdersForQueue
    ? { liveId: currentQueueLiveId, rows: buildOrderQueueFromRows(orders, isVip, await getQueueRankMatcher()) }
    : (separateQueue ?? { liveId: currentQueueLiveId, rows: [] });
  // Posición en la fila (1 = la que se abre ahora). Solo órdenes del live actual.
  const queuePosition = new Map(queue.rows.map((row, index) => [row.id, index + 1]));
  const queueRank = new Map(queue.rows.map((row) => [row.id, "rank" in row ? row.rank : null]));
  // A quién estás atendiendo: sus órdenes guardan su lugar (no cuentan como «acomodadas a mano»).
  const attended = queue.liveId && queue.rows.some((row) => row.queueKey !== null) ? await attendedBuyer(queue.liveId) : null;
  const keepsPlace = (row: { createdAt: Date; userId?: string | null; username?: string | null }) =>
    Boolean(attended?.buyer && attended.last?.lastOpenedAt && queueBuyerKey(row) === attended.buyer && row.createdAt <= attended.last.lastOpenedAt);

  // Conciliación contra la plataforma. Preferida: la lista de órdenes (orden
  // por orden, la extensión rellena las que falten). Si aún no hay lista
  // (extensión vieja), el resumen de ventas.
  let reconciliation: null | {
    source: "orders" | "summary";
    platformTotalCents: number | null;
    oharaTotalCents: number;
    platformCount: number | null;
    oharaCount: number | null;
    currency: string | null;
    at: Date | null;
  } = null;
  // Lo que la plataforma cobró: órdenes con order_id, sin importar el estado en
  // la cola de Ohara, salvo las que la plataforma canceló/reembolsó.
  const charged = orders.filter((order) => order.externalOrderId && !isPlatformVoided(order));
  const chargedCents = charged.reduce((sum, order) => sum + (order.priceCents ?? 0), 0);
  const summary = selected?.platformSummary as Record<string, unknown> | null | undefined;
  if (selected?.platformOrdersAt && selected.platformOrderCount !== null) {
    reconciliation = {
      source: "orders",
      platformTotalCents: selected.platformGmvCents,
      oharaTotalCents: chargedCents,
      platformCount: selected.platformOrderCount,
      // La plataforma cuenta también las canceladas: comparar contra todas.
      oharaCount: orders.filter((order) => order.externalOrderId).length,
      currency: charged[0]?.currency ?? (typeof summary?.currency === "string" ? summary.currency : null),
      at: selected.platformOrdersAt,
    };
  } else if (summary && typeof summary.totalSales === "number") {
    reconciliation = {
      source: "summary",
      platformTotalCents: Math.round(summary.totalSales * 100),
      oharaTotalCents: chargedCents,
      platformCount: null,
      oharaCount: null,
      currency: typeof summary.currency === "string" ? summary.currency : null,
      at: selected?.platformSummaryAt ?? null,
    };
  }

  return NextResponse.json({
    ok: true,
    platform,
    liveId,
    extLatest: LIVE_STREAM_EXT_LATEST,
    live: selected ? (({ platformSummary: _ps, ...rest }) => rest)(selected) : null,
    currentLiveId: current?.liveId ?? null,
    lives: lives.map(({ platformSummary: _ps, ...row }) => row),
    onlineLiveIds: onlineLives.map((row) => row.liveId),
    reconciliation,
    orders: orders.map((order) => ({
      ...order,
      /** Cuántas fichas da: al llegar se imprime solo su ticket. */
      fichas: isPlatformVoided(order) ? 0 : fichasOf(order, sala.products),
      vip: isVip(order),
      /** Acomodada a mano en la fila (arrastrada en el panel). */
      manual: order.status === "PENDING" && order.queueKey !== null,
      packs: packsOf(order),
      queuePosition: queuePosition.get(order.id) ?? null,
      /** Rey de los Piratas / Yonko de la semana pasada (se brincan a los VIP). */
      rank: queueRank.get(order.id) ?? null,
    })),
    queue: {
      liveId: queue.liveId,
      total: queue.rows.length,
      view: queueLayout?.view ?? null,
      side: queueLayout?.side ?? "right",
      strip: queueLayout?.strip ?? "top",
      boardUntil: queueLayout?.boardUntil ?? null,
      /** La fila de fichas en el stream (null = falta configurar el overlay). */
      fichas: queueLayout?.fichas ?? null,
      /** El top de sobres en el stream. */
      sobres: queueLayout?.sobres ?? null,
      /** Hay órdenes acomodadas a mano (para el botón "Orden automático"). */
      manual: queue.rows.some((row) => row.queueKey !== null && !keepsPlace(row)),
    },
    vips: vips.map((vip) => ({ ...vip, active: isVipActive(vip) })),
    events: [
      // Con TikTok junto, el eco de lo que la tienda pasó de TikTok saldría dos veces.
      ...events
        .filter((event) => !(tiktokEvents.length && event.kind === "chat" && isRelayEcho(event.userId, event.text)))
        .map((event) => ({ ...event, platform })),
      ...tiktokEvents.map((event) => ({ ...event, platform: TIKTOK })),
    ]
      .sort((a, b) => b.id - a.id)
      .slice(0, EVENT_PAGE)
      .reverse(),
    rawCount,
    templates,
    pollDurations: POLL_DURATIONS_SEC,
    serverNow: new Date().toISOString(),
    polls: polls.map((poll) => {
      const options = (Array.isArray(poll.options) ? poll.options : []) as LiveStreamPollOption[];
      const votesByOption = new Map<string, typeof poll.votes>();
      for (const vote of poll.votes) {
        let bucket = votesByOption.get(vote.optionKey);
        if (!bucket) {
          bucket = [];
          votesByOption.set(vote.optionKey, bucket);
        }
        bucket.push(vote);
      }
      return {
        ...poll,
        options: options.map((option) => {
          const voters = votesByOption.get(option.key) ?? [];
          return { ...option, count: voters.length, voters };
        }),
        totalVotes: poll.votes.length,
        votes: undefined,
      };
    }),
  });
}

type Body = Record<string, unknown> & { action?: string };

// ── Encuestas ──────────────────────────────────────────────────────────────

/** Plantillas que se crean la primera vez (luego el usuario las edita/borra). */
const DEFAULT_TEMPLATES = [
  {
    name: "¿Otro sobre?",
    question: "¿Abro otro sobre?",
    options: [
      { key: "opt1", label: "Sí", emojis: ["🔥"], keywords: ["si", "sí", "yes", "dale"] },
      { key: "opt2", label: "No", emojis: ["🌶️"], keywords: ["no", "nel"] },
    ],
    durationSec: 60,
  },
  {
    name: "¿Cuál sobre?",
    question: "¿Cuál sobre abrimos?",
    options: [
      { key: "opt1", label: "Sobre 1", emojis: ["1️⃣"], keywords: [] },
      { key: "opt2", label: "Sobre 2", emojis: ["2️⃣"], keywords: [] },
      { key: "opt3", label: "Sobre 3", emojis: ["3️⃣"], keywords: [] },
    ],
    durationSec: 60,
  },
  {
    name: "¿Cuál set sigue?",
    question: "¿Qué set abrimos después?",
    options: [
      { key: "opt1", label: "OP-13", emojis: ["🏴‍☠️"], keywords: ["op13"] },
      { key: "opt2", label: "OP-12", emojis: ["⚓"], keywords: ["op12"] },
      { key: "opt3", label: "EB-02", emojis: ["⭐"], keywords: ["eb02"] },
    ],
    durationSec: 120,
  },
  {
    name: "¿Pull bueno?",
    question: "¿Qué tan bueno fue ese pull?",
    options: [
      { key: "opt1", label: "Brutal", emojis: ["🔥"], keywords: ["brutal"] },
      { key: "opt2", label: "Meh", emojis: ["😐"], keywords: ["meh"] },
      { key: "opt3", label: "Malo", emojis: ["💩"], keywords: ["malo"] },
    ],
    durationSec: 30,
  },
];

async function listTemplates() {
  const rows = await prisma.liveStreamPollTemplate.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }] });
  if (rows.length) return rows;
  await prisma.liveStreamPollTemplate.createMany({
    data: DEFAULT_TEMPLATES.map((template, position) => ({ ...template, position })),
  });
  return prisma.liveStreamPollTemplate.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }] });
}

const durationOf = (value: unknown) => {
  const seconds = Math.floor(Number(value));
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, POLL_MAX_DURATION_SEC) : null;
};

const positionOf = (value: unknown) => (value === "bottom" ? "bottom" : "top");

/** Lanza una encuesta: cierra la activa y quita del overlay las demás. */
async function launchPoll(
  platform: string,
  data: {
    question: string;
    options: LiveStreamPollOption[];
    allowChange: boolean;
    durationSec: number | null;
    showOnOverlay: boolean;
    overlayPosition: string;
    liveId: string | null;
  }
) {
  const now = new Date();
  await prisma.liveStreamPoll.updateMany({
    where: { platform, status: "ACTIVE" },
    data: { status: "CLOSED", closedAt: now, endsAt: null, overlayUntil: now },
  });
  if (data.showOnOverlay) {
    await prisma.liveStreamPoll.updateMany({ where: { showOnOverlay: true }, data: { showOnOverlay: false } });
  }
  return prisma.liveStreamPoll.create({
    data: {
      platform,
      ...data,
      options: data.options as unknown as Prisma.InputJsonValue,
      endsAt: data.durationSec ? new Date(now.getTime() + data.durationSec * 1000) : null,
    },
  });
}

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

const str = (value: unknown, max = 300) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

/** Arma opciones de encuesta: "🌶️ no nel" → emojis [🌶️], keywords [no, nel]. */
function sanitizeOptions(raw: unknown): LiveStreamPollOption[] | null {
  if (!Array.isArray(raw)) return null;
  const options: LiveStreamPollOption[] = [];
  raw.slice(0, 10).forEach((item, index) => {
    if (!item || typeof item !== "object") return;
    const obj = item as Record<string, unknown>;
    const label = str(obj.label, 60);
    const tokens = [
      ...(Array.isArray(obj.emojis) ? obj.emojis : []),
      ...(Array.isArray(obj.keywords) ? obj.keywords : []),
      ...(typeof obj.triggers === "string" ? splitPollTokens(obj.triggers) : []),
    ]
      .map((token) => String(token).trim().slice(0, 40))
      .filter(Boolean);
    const emojis = Array.from(new Set(tokens.filter((token) => EMOJI_RE.test(token))));
    const keywords = Array.from(new Set(tokens.filter((token) => !EMOJI_RE.test(token))));
    if (!label && emojis.length === 0 && keywords.length === 0) return;
    options.push({
      key: str(obj.key, 40) || `opt${index + 1}`,
      label: label || emojis[0] || keywords[0],
      emojis,
      keywords,
    });
  });
  return options.length >= 2 ? options : null;
}

export async function POST(request: NextRequest) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return bad("JSON inválido");
  }
  const platform = platformOf(str(body.platform) || null);

  switch (body.action) {
    case "set_order_status": {
      const id = Number(body.orderId);
      const status = str(body.status) as LiveStreamOrderStatusValue;
      if (!id || !LIVE_STREAM_ORDER_STATUSES.includes(status)) return bad("orderId/status inválido");
      const current = await prisma.liveStreamOrder.findUnique({
        where: { id },
        select: {
          status: true,
          statusHistory: true,
          quantity: true,
          productName: true,
          openedCount: true,
          lastOpenedAt: true,
        },
      });
      if (!current) return bad("La orden no existe", 404);
      if (current.status === status) return NextResponse.json({ ok: true });
      // Historial: quién cambió el estado y cuándo.
      const session = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
      const history = Array.isArray(current.statusHistory) ? current.statusHistory : [];
      const entry = {
        from: current.status,
        status,
        at: new Date().toISOString(),
        by: (session?.name as string | undefined) ?? null,
      };
      // Despachada = orden completa; de vuelta a la fila = desde cero.
      const opened =
        status === "OPENED"
          ? { openedCount: packsOf(current), lastOpenedAt: new Date() }
          : status === "PENDING"
            ? { openedCount: 0 }
            : {};
      const order = await prisma.liveStreamOrder.update({
        where: { id },
        data: { status, ...opened, statusHistory: [...history, entry].slice(-50) as Prisma.InputJsonValue },
      });
      // "Deshacer" (teclado / panel) también revierte este cambio.
      const overlayToken = getLiveOverlayToken();
      if (overlayToken) {
        await recordQueueStep(overlayToken, {
          orderId: id,
          prevOpened: current.openedCount,
          prevStatus: current.status,
          prevLastOpenedAt: current.lastOpenedAt,
        });
      }
      await pushOverlayState();
      return NextResponse.json({ ok: true, order });
    }

    // ── Fila de órdenes (lo mismo que la página "Fila" del teclado) ──────────
    case "queue_dispatch":
    case "queue_open_pack":
    case "queue_finish_order":
    case "queue_undo":
    case "queue_announce":
    case "queue_view":
    case "queue_position":
    case "queue_board": {
      const token = getLiveOverlayToken();
      if (!token) return bad("LIVE_OVERLAY_TOKEN no configurado", 503);
      const session = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
      const by = `Panel${session?.name ? ` (${session.name})` : ""}`;
      const expect = {
        orderId: Number.isInteger(Number(body.orderId)) && body.orderId != null ? Number(body.orderId) : null,
        opened: Number.isInteger(Number(body.opened)) && body.opened != null ? Number(body.opened) : null,
      };
      try {
        let result: unknown;
        if (body.action === "queue_dispatch" || body.action === "queue_open_pack" || body.action === "queue_finish_order") {
          result = await dispatchCurrentOrder(token, expect, by);
        } else if (body.action === "queue_undo") result = await undoLastPack(token, by);
        else if (body.action === "queue_announce") {
          const kind = str(body.kind);
          if (kind !== "turn" && kind !== "next" && kind !== "hit") return bad("kind inválido");
          result = await announceQueue(token, kind);
        } else if (body.action === "queue_board") {
          const show = body.show === undefined || body.show === "toggle" ? "toggle" : body.show === true;
          result = await setQueueBoard(token, show, LIVE_OVERLAY_QUEUE_OTHERS.find((of) => of === body.of));
        } else if (body.action === "queue_position") {
          const position = str(body.position);
          if (!(LIVE_OVERLAY_QUEUE_POSITIONS as readonly string[]).includes(position)) return bad("position inválida");
          result = await setQueuePosition(token, position as "flip");
        } else {
          const view = str(body.view);
          const of = LIVE_OVERLAY_QUEUE_OTHERS.find((x) => x === body.of);
          if (!(LIVE_OVERLAY_QUEUE_VIEWS as readonly string[]).includes(view) && (of || !["toggle", "cycle"].includes(view))) return bad("view inválida");
          if (of) result = await setOtherView(token, of, view as "off");
          else result = { view: await setQueueView(token, view as "off") };
        }
        await pushOverlayState();
        return NextResponse.json({ ok: true, result });
      } catch (error) {
        if (error instanceof OrderQueueError) return bad(error.message, error.status);
        throw error;
      }
    }

    // ── Acomodar la fila a mano (arrastrar) ──────────────────────────────────
    case "queue_move":
    case "queue_move_end":
    case "queue_reset_order": {
      try {
        let result: unknown;
        if (body.action === "queue_move_end") {
          const orderId = Number(body.orderId);
          if (!Number.isInteger(orderId)) return bad("orderId inválido");
          result = await moveQueueOrderToEnd(orderId);
        } else if (body.action === "queue_move") {
          const orderId = Number(body.orderId);
          if (!Number.isInteger(orderId)) return bad("orderId inválido");
          const after = body.afterOrderId == null ? null : Number(body.afterOrderId);
          if (after !== null && !Number.isInteger(after)) return bad("afterOrderId inválido");
          result = await moveQueueOrder(orderId, after);
        } else {
          result = await resetQueueOrder();
        }
        await pushOverlayState();
        await syncSala();
        return NextResponse.json({ ok: true, result });
      } catch (error) {
        if (error instanceof OrderQueueError) return bad(error.message, error.status);
        throw error;
      }
    }

    // ── Probar el anuncio de suscripción / propina (sale en el stream) ──────
    case "shoutout_test": {
      const token = getLiveOverlayToken();
      if (!token) return NextResponse.json({ error: "Falta LIVE_OVERLAY_TOKEN" }, { status: 500 });
      const kind = body.kind === "tip" ? "tip" : "sub";
      const shoutout = await announceShoutout(token, {
        kind,
        username: str(body.username) || "Ohara",
        avatarUrl: null,
        amount: kind === "tip" ? 20 : null,
        plan: kind === "sub" ? "Tripulación VIP" : null,
      });
      await pushOverlayState();
      return NextResponse.json({ ok: true, shoutout });
    }

    // ── VIPs (suscriptores) ──────────────────────────────────────────────────
    case "vip_add":
    case "vip_remove": {
      try {
        let result: unknown;
        if (body.action === "vip_add") {
          const session = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
          result = await addVip({
            username: str(body.username),
            userId: str(body.userId) || null,
            until: body.until,
            by: `Panel${session?.name ? ` (${session.name})` : ""}`,
          });
        } else {
          result = await removeVip({
            id: Number.isInteger(Number(body.id)) && body.id != null ? Number(body.id) : null,
            userId: str(body.userId) || null,
            username: str(body.username) || null,
          });
        }
        await pushOverlayState();
        await syncSala();
        return NextResponse.json({ ok: true, result });
      } catch (error) {
        if (error instanceof OrderQueueError) return bad(error.message, error.status);
        throw error;
      }
    }

    case "set_order_note": {
      const id = Number(body.orderId);
      if (!id) return bad("orderId inválido");
      const order = await prisma.liveStreamOrder.update({
        where: { id },
        data: { note: str(body.note, 500) || null },
      });
      return NextResponse.json({ ok: true, order });
    }

    case "add_order": {
      const username = str(body.username, 120);
      const productName = str(body.productName, 300);
      if (!username || !productName) return bad("Falta usuario o producto");
      const quantity = Math.max(1, Math.floor(Number(body.quantity) || 1));
      // A nombre de su cuenta de verdad: así su ficha es suya y no nace un cliente «BigMOm» sin nada.
      const picked = str(body.userId, 200);
      const account = picked ? { userId: picked, username, avatarUrl: str(body.avatarUrl, 1000) || null } : await palmstreetAccountNamed(username).catch(() => null);
      const order = await prisma.liveStreamOrder.create({
        data: {
          platform,
          liveId: str(body.liveId, 120) || null,
          username: account?.username ?? username,
          userId: account?.userId ?? null,
          avatarUrl: account?.avatarUrl ?? null,
          productName,
          quantity,
          origin: "manual",
        },
      });
      await pushOverlayState();
      await queueChanged();
      return NextResponse.json({ ok: true, order });
    }

    case "delete_order": {
      const id = Number(body.orderId);
      if (!id) return bad("orderId inválido");
      const target = await prisma.liveStreamOrder.findUnique({ where: { id }, select: { externalOrderId: true } });
      // Una orden de la plataforma volvería con la siguiente lectura de la lista.
      if (target?.externalOrderId) return bad("Las órdenes de Palmstreet no se borran: márcala como Rechazada");
      await prisma.liveStreamOrder.delete({ where: { id } });
      await pushOverlayState();
      await voidCancelledPlays();
      await syncSala();
      return NextResponse.json({ ok: true });
    }

    case "create_poll": {
      const question = str(body.question, 200);
      const options = sanitizeOptions(body.options);
      if (!question) return bad("Escribe la pregunta");
      if (!options) return bad("Se necesitan al menos 2 opciones con emoji o palabra");
      const poll = await launchPoll(platform, {
        question,
        options,
        allowChange: body.allowChange !== false,
        durationSec: durationOf(body.durationSec),
        showOnOverlay: body.showOnOverlay !== false,
        overlayPosition: positionOf(body.overlayPosition),
        liveId: str(body.liveId, 120) || null,
      });
      await pushOverlayState();
      return NextResponse.json({ ok: true, poll });
    }

    case "relaunch_poll":
    case "launch_template": {
      const source =
        body.action === "relaunch_poll"
          ? await prisma.liveStreamPoll.findUnique({ where: { id: Number(body.pollId) || 0 } })
          : await prisma.liveStreamPollTemplate.findUnique({ where: { id: Number(body.templateId) || 0 } });
      if (!source) return bad("No existe", 404);
      const options = sanitizeOptions(source.options);
      if (!options) return bad("Opciones inválidas");
      const poll = await launchPoll(platform, {
        question: source.question,
        options,
        allowChange: source.allowChange,
        durationSec: body.durationSec !== undefined ? durationOf(body.durationSec) : source.durationSec,
        showOnOverlay: body.showOnOverlay !== false,
        overlayPosition: positionOf(body.overlayPosition ?? ("overlayPosition" in source ? source.overlayPosition : "top")),
        liveId: str(body.liveId, 120) || null,
      });
      await pushOverlayState();
      return NextResponse.json({ ok: true, poll });
    }

    case "close_poll": {
      const id = Number(body.pollId);
      if (!id) return bad("pollId inválido");
      const now = new Date();
      // Revelación del ganador: queda en pantalla POLL_REVEAL_MS y se oculta sola.
      const poll = await prisma.liveStreamPoll.update({
        where: { id },
        data: {
          status: "CLOSED",
          closedAt: now,
          endsAt: null,
          overlayUntil: new Date(now.getTime() + POLL_REVEAL_MS),
          version: { increment: 1 },
        },
      });
      await pushOverlayState();
      return NextResponse.json({ ok: true, poll });
    }

    case "reopen_poll": {
      const id = Number(body.pollId);
      if (!id) return bad("pollId inválido");
      const durationSec = durationOf(body.durationSec);
      await prisma.liveStreamPoll.updateMany({
        where: { platform, status: "ACTIVE", NOT: { id } },
        data: { status: "CLOSED", closedAt: new Date(), endsAt: null },
      });
      const poll = await prisma.liveStreamPoll.update({
        where: { id },
        data: {
          status: "ACTIVE",
          closedAt: null,
          overlayUntil: null,
          durationSec,
          endsAt: durationSec ? new Date(Date.now() + durationSec * 1000) : null,
          version: { increment: 1 },
        },
      });
      await pushOverlayState();
      return NextResponse.json({ ok: true, poll });
    }

    case "extend_poll": {
      // +N s al temporizador (o arranca uno de N s si no tenía).
      const id = Number(body.pollId);
      const seconds = durationOf(body.seconds);
      if (!id || !seconds) return bad("Datos inválidos");
      const current = await prisma.liveStreamPoll.findUnique({ where: { id }, select: { status: true, endsAt: true } });
      if (!current || current.status !== "ACTIVE") return bad("La encuesta no está activa");
      const base = current.endsAt && current.endsAt.getTime() > Date.now() ? current.endsAt.getTime() : Date.now();
      const poll = await prisma.liveStreamPoll.update({
        where: { id },
        data: { endsAt: new Date(base + seconds * 1000), version: { increment: 1 } },
      });
      await pushOverlayState();
      return NextResponse.json({ ok: true, poll });
    }

    case "set_poll_timer": {
      // durationSec = null → sin temporizador (se cierra a mano).
      const id = Number(body.pollId);
      if (!id) return bad("pollId inválido");
      const durationSec = durationOf(body.durationSec);
      const poll = await prisma.liveStreamPoll.update({
        where: { id },
        data: {
          durationSec,
          endsAt: durationSec ? new Date(Date.now() + durationSec * 1000) : null,
          version: { increment: 1 },
        },
      });
      await pushOverlayState();
      return NextResponse.json({ ok: true, poll });
    }

    case "set_poll_overlay": {
      const id = Number(body.pollId);
      if (!id) return bad("pollId inválido");
      const show = body.show !== false;
      if (show) {
        await prisma.liveStreamPoll.updateMany({ where: { showOnOverlay: true, NOT: { id } }, data: { showOnOverlay: false } });
      }
      const poll = await prisma.liveStreamPoll.update({
        where: { id },
        data: {
          showOnOverlay: show,
          // Mostrarla a mano = se queda hasta ocultarla.
          ...(show ? { overlayUntil: null } : {}),
          ...(body.position !== undefined ? { overlayPosition: positionOf(body.position) } : {}),
          version: { increment: 1 },
        },
      });
      await pushOverlayState();
      return NextResponse.json({ ok: true, poll });
    }

    case "reset_poll_votes": {
      const id = Number(body.pollId);
      if (!id) return bad("pollId inválido");
      await prisma.liveStreamPollVote.deleteMany({ where: { pollId: id } });
      await prisma.liveStreamPoll.update({ where: { id }, data: { version: { increment: 1 } } });
      await pushOverlayState();
      return NextResponse.json({ ok: true });
    }

    case "delete_poll": {
      const id = Number(body.pollId);
      if (!id) return bad("pollId inválido");
      await prisma.liveStreamPoll.delete({ where: { id } });
      await pushOverlayState();
      return NextResponse.json({ ok: true });
    }

    case "save_template": {
      const name = str(body.name, 60);
      const question = str(body.question, 200);
      const options = sanitizeOptions(body.options);
      if (!question) return bad("Escribe la pregunta");
      if (!options) return bad("Se necesitan al menos 2 opciones con emoji o palabra");
      const data = {
        name: name || question.slice(0, 60),
        question,
        options: options as unknown as Prisma.InputJsonValue,
        allowChange: body.allowChange !== false,
        durationSec: durationOf(body.durationSec),
      };
      const id = Number(body.templateId) || 0;
      const template = id
        ? await prisma.liveStreamPollTemplate.update({ where: { id }, data })
        : await prisma.liveStreamPollTemplate.create({
            data: { ...data, position: (await prisma.liveStreamPollTemplate.count()) + 1 },
          });
      return NextResponse.json({ ok: true, template });
    }

    case "delete_template": {
      const id = Number(body.templateId);
      if (!id) return bad("templateId inválido");
      await prisma.liveStreamPollTemplate.delete({ where: { id } });
      return NextResponse.json({ ok: true });
    }

    case "clear_raw": {
      const { count } = await prisma.liveStreamEvent.deleteMany({
        where: { platform, kind: "raw" },
      });
      return NextResponse.json({ ok: true, deleted: count });
    }

    default:
      return bad("Acción desconocida");
  }
}
