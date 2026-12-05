import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import {
  EMOJI_RE,
  LIVE_STREAM_ORDER_STATUSES,
  LIVE_STREAM_PLATFORMS,
  splitPollTokens,
  type LiveStreamOrderStatusValue,
  type LiveStreamPollOption,
} from "@/lib/live-stream/types";

/**
 * Panel /admin/live-stream (el middleware ya exige rol ADMIN en /api/admin/*).
 *
 *   GET  ?platform=palmstreet&liveId=<id|all>&afterEventId=<n>&kinds=chat,purchase
 *        → conexión de la extensión, compras, eventos recientes, encuestas.
 *   POST { action, ... } → ver ACTIONS abajo.
 */

export const dynamic = "force-dynamic";

const EVENT_PAGE = 200;
const ONLINE_MS = 45_000;

const platformOf = (value: string | null) =>
  value && (LIVE_STREAM_PLATFORMS as readonly string[]).includes(value) ? value : "palmstreet";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const platform = platformOf(params.get("platform"));
  const afterEventId = Number(params.get("afterEventId") ?? 0) || 0;
  const kinds = (params.get("kinds") ?? "")
    .split(",")
    .map((kind) => kind.trim())
    .filter(Boolean);

  const connection = await prisma.liveStreamConnection.findUnique({ where: { platform } });
  const requestedLive = params.get("liveId");
  // Por defecto: el live que la extensión está leyendo ahora.
  const liveId =
    requestedLive === "all" ? null : requestedLive || connection?.liveId || null;
  const liveWhere = liveId ? { liveId } : {};

  const [orders, events, polls, recentLives, rawCount] = await Promise.all([
    prisma.liveStreamOrder.findMany({
      where: { platform, ...liveWhere },
      orderBy: [{ createdAt: "asc" }],
      take: 500,
    }),
    prisma.liveStreamEvent.findMany({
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
    prisma.liveStreamPoll.findMany({
      where: { platform },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: {
        votes: {
          orderBy: { updatedAt: "desc" },
          select: { username: true, optionKey: true, text: true, updatedAt: true },
        },
      },
    }),
    prisma.liveStreamEvent.groupBy({
      by: ["liveId"],
      where: { platform, liveId: { not: null } },
      _max: { createdAt: true },
      orderBy: { _max: { createdAt: "desc" } },
      take: 10,
    }),
    prisma.liveStreamEvent.count({ where: { platform, kind: "raw", ...liveWhere } }),
  ]);

  return NextResponse.json({
    ok: true,
    platform,
    liveId,
    connection: connection
      ? {
          ...connection,
          online: Date.now() - connection.lastSeenAt.getTime() < ONLINE_MS,
        }
      : null,
    lives: recentLives.map((row) => ({ liveId: row.liveId, lastAt: row._max.createdAt })),
    orders,
    events: events.reverse(),
    rawCount,
    polls: polls.map((poll) => {
      const options = (Array.isArray(poll.options) ? poll.options : []) as LiveStreamPollOption[];
      return {
        ...poll,
        options: options.map((option) => {
          const voters = poll.votes.filter((vote) => vote.optionKey === option.key);
          return { ...option, count: voters.length, voters };
        }),
        totalVotes: poll.votes.length,
        votes: undefined,
      };
    }),
  });
}

type Body = Record<string, unknown> & { action?: string };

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
        select: { status: true, statusHistory: true },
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
      const order = await prisma.liveStreamOrder.update({
        where: { id },
        data: { status, statusHistory: [...history, entry].slice(-50) as Prisma.InputJsonValue },
      });
      return NextResponse.json({ ok: true, order });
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
      const order = await prisma.liveStreamOrder.create({
        data: {
          platform,
          liveId: str(body.liveId, 120) || null,
          username,
          productName,
          quantity,
        },
      });
      return NextResponse.json({ ok: true, order });
    }

    case "delete_order": {
      const id = Number(body.orderId);
      if (!id) return bad("orderId inválido");
      await prisma.liveStreamOrder.delete({ where: { id } });
      return NextResponse.json({ ok: true });
    }

    case "create_poll": {
      const question = str(body.question, 200);
      const options = sanitizeOptions(body.options);
      if (!question) return bad("Escribe la pregunta");
      if (!options) return bad("Se necesitan al menos 2 opciones con emoji o palabra");
      // Una sola encuesta activa a la vez: cerrar las anteriores.
      await prisma.liveStreamPoll.updateMany({
        where: { platform, status: "ACTIVE" },
        data: { status: "CLOSED", closedAt: new Date() },
      });
      const poll = await prisma.liveStreamPoll.create({
        data: {
          platform,
          liveId: str(body.liveId, 120) || null,
          question,
          options,
          allowChange: body.allowChange !== false,
        },
      });
      return NextResponse.json({ ok: true, poll });
    }

    case "close_poll":
    case "reopen_poll": {
      const id = Number(body.pollId);
      if (!id) return bad("pollId inválido");
      if (body.action === "reopen_poll") {
        await prisma.liveStreamPoll.updateMany({
          where: { platform, status: "ACTIVE", NOT: { id } },
          data: { status: "CLOSED", closedAt: new Date() },
        });
      }
      const poll = await prisma.liveStreamPoll.update({
        where: { id },
        data:
          body.action === "close_poll"
            ? { status: "CLOSED", closedAt: new Date() }
            : { status: "ACTIVE", closedAt: null },
      });
      return NextResponse.json({ ok: true, poll });
    }

    case "reset_poll_votes": {
      const id = Number(body.pollId);
      if (!id) return bad("pollId inválido");
      await prisma.liveStreamPollVote.deleteMany({ where: { pollId: id } });
      return NextResponse.json({ ok: true });
    }

    case "delete_poll": {
      const id = Number(body.pollId);
      if (!id) return bad("pollId inválido");
      await prisma.liveStreamPoll.delete({ where: { id } });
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
