import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { DEFAULT_PERSONA, getAssistantConfig, revokeConnectorKey, rotateConnectorKey } from "@/lib/live-assistant/config";
import { cardPrice, communityList, gossip, liveNow, searchChat, whatISaid, whoIs } from "@/lib/live-assistant/context";
import { digestBacklog } from "@/lib/live-assistant/digest";
import { LIVE_ASSISTANT_MODEL } from "@/lib/live-assistant/llm";
import { countPendingProfiles, refreshViewerProfiles } from "@/lib/live-assistant/profiles";
import { currentLive, finishLive, runLiveAssistant } from "@/lib/live-assistant/run";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { optOutKeys, SHIPPING_CODE_RE, viewerKeyOf } from "@/lib/live-assistant/chat";
import { isLiveOnline, isPlatformVoided } from "@/lib/live-stream/types";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { ASSISTANT_PLATFORM as P, ASSISTANT_VOICE_USERNAME, LORE_KINDS, normalizeDigestData, normalizeViewerProfile } from "@/lib/live-assistant/types";
import { purchaseStats, syncViewerStats } from "@/lib/live-assistant/viewers";

/** Panel del asistente del live (/admin/live-assistant). Solo ADMIN (middleware). */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * URL del conector con el dominio con el que se abrió el panel (www.oharatcg.com):
 * oharatcg.com redirige a www y en esa redirección el cliente MCP suelta la llave.
 */
function mcpUrl(request: NextRequest) {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  const base = host ? `${proto}://${host}` : process.env.NEXTAUTH_URL?.replace(/\/$/, "") || request.nextUrl.origin;
  return `${base}/api/mcp`;
}

/**
 * La transmisión de cada live: de los bloques de 10 min con ≥5 mensajes, el
 * tramo continuo (cortes de hasta 1 h) con más mensajes. Así no cuentan los
 * mensajes sueltos de antes del stream ni los latidos del día siguiente.
 */
function mainWindows(buckets: { liveId: string; bucket: Date; n: number }[]) {
  const GAP_MS = 60 * 60 * 1000;
  const SLOT_MS = 10 * 60 * 1000;
  const best = new Map<string, { startedAt: Date; endedAt: Date; n: number }>();
  let run: { liveId: string; startedAt: Date; endedAt: Date; n: number } | null = null;
  const close = () => {
    if (!run) return;
    const prev = best.get(run.liveId);
    if (!prev || run.n > prev.n) best.set(run.liveId, { startedAt: run.startedAt, endedAt: run.endedAt, n: run.n });
  };
  for (const b of buckets) {
    const end = new Date(b.bucket.getTime() + SLOT_MS);
    if (run && run.liveId === b.liveId && b.bucket.getTime() - run.endedAt.getTime() <= GAP_MS) {
      run.endedAt = end;
      run.n += b.n;
    } else {
      close();
      run = { liveId: b.liveId, startedAt: b.bucket, endedAt: end, n: b.n };
    }
  }
  close();
  return best;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const view = params.get("view") ?? "overview";

  if (view === "overview") {
    const [config, viewers, profiled, optOut, lore, digests, pending, live, lastDigest] = await Promise.all([
      getAssistantConfig(P),
      prisma.liveViewer.count({ where: { platform: P } }),
      prisma.liveViewer.count({ where: { platform: P, profile: { not: Prisma.DbNull } } }),
      prisma.liveViewer.count({ where: { platform: P, optOut: true } }),
      prisma.liveCommunityLore.count({ where: { platform: P, hidden: false } }),
      prisma.liveStreamDigest.count({ where: { platform: P } }),
      countPendingProfiles(P),
      currentLive(P),
      prisma.liveStreamDigest.findFirst({ where: { platform: P }, orderBy: { updatedAt: "desc" }, select: { updatedAt: true } }),
    ]);
    return NextResponse.json({
      config: {
        persona: config.persona,
        defaultPersona: DEFAULT_PERSONA,
        keyHint: config.connectorKeyHint,
        keyAt: config.connectorKeyAt,
        envKey: Boolean(process.env.LIVE_ASSISTANT_KEY),
        lastCallAt: config.lastCallAt,
        lastTool: config.lastTool,
        callCount: config.callCount,
        lastRejectAt: config.lastRejectAt,
        lastReject: config.lastReject,
      },
      ai: {
        model: LIVE_ASSISTANT_MODEL,
        claude: Boolean(process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_KEY),
        deepseek: Boolean(process.env.DEEPSEEK_API_KEY),
      },
      stats: { viewers, profiled, optOut, lore, digests, pendingProfiles: pending },
      live: live
        ? { liveId: live.liveId, online: live.online, startedAt: live.firstSeenAt, lastSeenAt: live.lastSeenAt, viewerCount: live.viewerCount }
        : null,
      memoryUpdatedAt: lastDigest?.updatedAt ?? null,
      mcpUrl: mcpUrl(request),
    });
  }

  // Conversación de un live: lo que dijo Ohara en voz + el chat + compras, en
  // orden. Por páginas (cursor = createdAt|id). `only=voice` = solo su voz.
  if (view === "conversation") {
    const liveId = params.get("liveId");
    if (!liveId) return bad("Falta el live");
    const only = params.get("only") === "voice" ? "voice" : "all";
    const q = (params.get("q") ?? "").trim().slice(0, 80);
    const limit = Math.min(Math.max(Number(params.get("limit")) || 300, 20), 600);
    const cursor = params.get("cursor");
    const [cAt, cId] = cursor ? cursor.split("|") : [];
    const from = params.get("from");
    const where: Prisma.LiveStreamEventWhereInput = {
      platform: P,
      liveId,
      kind: { in: only === "voice" ? ["speech"] : ["speech", "chat", "purchase"] },
      ...(q
        ? { OR: [{ text: { contains: q, mode: "insensitive" } }, { username: { contains: q.replace(/^@+/, ""), mode: "insensitive" } }] }
        : {}),
      ...(cAt && cId
        ? { AND: [{ OR: [{ createdAt: { gt: new Date(cAt) } }, { createdAt: new Date(cAt), id: { gt: Number(cId) } }] }] }
        : from
          ? { createdAt: { gte: new Date(from) } }
          : {}),
    };
    const [rows, optOut, totals] = await Promise.all([
      prisma.liveStreamEvent.findMany({
        where,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: limit + 1,
        select: { id: true, kind: true, text: true, username: true, userId: true, avatarUrl: true, createdAt: true, payload: true },
      }),
      optOutKeys(P),
      prisma.liveStreamEvent.groupBy({ by: ["kind"], where: { platform: P, liveId, kind: { in: ["speech", "chat", "purchase"] } }, _count: true }),
    ]);
    const page = rows.slice(0, limit);
    const items = page.flatMap((row) => {
      const text = (row.text ?? "").trim();
      if (!text) return [];
      if (row.kind === "chat") {
        // Quien pidió !olvidame no aparece; los códigos de envío son ruido.
        if (optOut.has(viewerKeyOf({ userId: row.userId, username: row.username }))) return [];
        if (SHIPPING_CODE_RE.test(text)) return [];
      }
      const voice = row.kind === "speech" ? ((row.payload ?? {}) as { spokenAt?: string; durationMs?: number }) : null;
      const spokenAt = voice?.spokenAt ?? null;
      // Una frase es un trozo de ~20 s guardado con la hora en que empezó; para
      // leerla en orden va al FINAL del trozo (primero lo que preguntó el chat,
      // luego la respuesta).
      const at = voice ? new Date(row.createdAt.getTime() + Math.min(Math.max(Number(voice.durationMs) || 0, 0), 60_000)) : row.createdAt;
      return [
        {
          id: row.id,
          kind: row.kind as "speech" | "chat" | "purchase",
          text,
          username: row.username,
          avatarUrl: row.kind === "chat" ? row.avatarUrl : null,
          mine: row.kind === "speech" || (row.kind === "chat" && row.userId === PALMSTREET_SELLER_ID),
          // Respuesta de la IA que Ohara leyó en voz.
          assistant: row.kind === "speech" && row.username === ASSISTANT_VOICE_USERNAME,
          at,
          spokenAt,
        },
      ];
    });
    items.sort((a, b) => a.at.getTime() - b.at.getTime() || a.id - b.id);
    const last = page[page.length - 1];
    const count = (kind: string) => totals.find((t) => t.kind === kind)?._count ?? 0;
    return NextResponse.json({
      items,
      nextCursor: rows.length > limit && last ? `${last.createdAt.toISOString()}|${last.id}` : null,
      totals: { speech: count("speech"), chat: count("chat"), purchase: count("purchase") },
    });
  }

  if (view === "viewers") {
    const q = (params.get("q") ?? "").trim().replace(/^@+/, "");
    const sort = params.get("sort") ?? "active";
    const filter = params.get("filter") ?? "all";
    const where: Prisma.LiveViewerWhereInput = {
      platform: P,
      ...(q ? { OR: [{ username: { contains: q, mode: "insensitive" } }, { aliases: { has: q } }] } : {}),
      ...(filter === "notes" ? { ownerNotes: { not: null } } : {}),
      ...(filter === "optout" ? { optOut: true } : {}),
      ...(filter === "noprofile" ? { profile: { equals: Prisma.DbNull }, optOut: false } : {}),
    };
    const orderBy: Prisma.LiveViewerOrderByWithRelationInput[] =
      sort === "recent"
        ? [{ lastSeenAt: "desc" }]
        : sort === "new"
          ? [{ firstSeenAt: "desc" }]
          : sort === "loyal"
            ? [{ livesCount: "desc" }, { messageCount: "desc" }]
            : [{ messageCount: "desc" }];
    const [rows, total] = await Promise.all([prisma.liveViewer.findMany({ where, orderBy, take: 300 }), prisma.liveViewer.count({ where })]);
    return NextResponse.json({
      total,
      viewers: rows.map((v) => ({
        id: v.id,
        username: v.username,
        avatarUrl: v.avatarUrl,
        livesCount: v.livesCount,
        messageCount: v.messageCount,
        firstSeenAt: v.firstSeenAt,
        lastSeenAt: v.lastSeenAt,
        optOut: v.optOut,
        hasNotes: Boolean(v.ownerNotes),
        summary: normalizeViewerProfile(v.profile)?.summary ?? null,
      })),
    });
  }

  if (view === "viewer") {
    const viewer = await prisma.liveViewer.findUnique({ where: { id: Number(params.get("id")) } });
    if (!viewer) return bad("No existe", 404);
    const who = viewer.userId ? { userId: viewer.userId } : { username: { equals: viewer.username, mode: "insensitive" as const } };
    const [messages, buys, lore, preview] = await Promise.all([
      viewer.optOut
        ? Promise.resolve([])
        : prisma.liveStreamEvent.findMany({
            where: { platform: P, kind: "chat", ...who, NOT: { liveId: LIVE_SANDBOX_LIVE_ID } },
            orderBy: { id: "desc" },
            take: 25,
            select: { id: true, text: true, createdAt: true, liveId: true },
          }),
      purchaseStats(P, viewer),
      prisma.liveCommunityLore.findMany({
        where: { platform: P, hidden: false, usernames: { has: viewer.username } },
        select: { id: true, kind: true, title: true },
        take: 8,
      }),
      whoIs(viewer.username),
    ]);
    return NextResponse.json({
      viewer: { ...viewer, profile: normalizeViewerProfile(viewer.profile) },
      messages,
      purchases: { orders: buys.orders, units: buys.units, lives: buys.lives, recent: buys.recent, lastAt: buys.lastAt },
      lore,
      preview,
    });
  }

  if (view === "lore") {
    const lore = await prisma.liveCommunityLore.findMany({
      where: { platform: P },
      orderBy: [{ hidden: "asc" }, { pinned: "desc" }, { updatedAt: "desc" }],
      take: 500,
    });
    return NextResponse.json({ lore });
  }

  if (view === "lives") {
    // Horario real de cada live: los bloques de 10 min con chat de verdad (la
    // extensión manda latidos y eventos sueltos aunque no haya transmisión).
    const [spans, windows, digests, lives, buyers, talkers] = await Promise.all([
      prisma.$queryRaw<{ liveId: string; firstAt: Date; lastAt: Date; chats: number; chatters: number }[]>`
        SELECT "liveId", min("createdAt") AS "firstAt", max("createdAt") AS "lastAt",
          count(*) FILTER (WHERE kind = 'chat')::int AS chats,
          count(DISTINCT coalesce("userId", lower(username))) FILTER (WHERE kind = 'chat')::int AS chatters
        FROM "LiveStreamEvent"
        WHERE platform = ${P} AND "liveId" IS NOT NULL AND "liveId" <> ${LIVE_SANDBOX_LIVE_ID} AND kind IN ('chat', 'purchase')
        GROUP BY "liveId" ORDER BY min("createdAt") DESC LIMIT 40`,
      prisma.$queryRaw<{ liveId: string; bucket: Date; n: number }[]>`
        SELECT "liveId", date_bin('10 minutes', "createdAt", timestamp '2000-01-01') AS bucket, count(*)::int AS n
        FROM "LiveStreamEvent"
        WHERE platform = ${P} AND "liveId" IS NOT NULL AND "liveId" <> ${LIVE_SANDBOX_LIVE_ID} AND kind IN ('chat', 'purchase')
        GROUP BY 1, 2 HAVING count(*) >= 5 ORDER BY 1, 2`,
      prisma.liveStreamDigest.findMany({ where: { platform: P } }),
      prisma.liveStreamLive.findMany({ where: { platform: P }, select: { liveId: true, lastSeenAt: true, endedAt: true } }),
      prisma.liveStreamOrder.findMany({
        where: { platform: P, liveId: { not: null }, status: { not: "REJECTED" } },
        select: { liveId: true, quantity: true, platformStatus: true, paymentStatus: true },
      }),
      prisma.$queryRaw<{ liveId: string; username: string; n: number }[]>`
        SELECT "liveId", username, n FROM (
          SELECT "liveId", max(username) AS username, count(*)::int AS n,
            row_number() OVER (PARTITION BY "liveId" ORDER BY count(*) DESC) AS rk
          FROM "LiveStreamEvent"
          WHERE platform = ${P} AND kind = 'chat' AND "liveId" IS NOT NULL AND username IS NOT NULL
            AND coalesce("userId", '') <> ${PALMSTREET_SELLER_ID}
            AND length(btrim(text)) >= 2 AND text !~ '^[0-9[:space:][:punct:]]+$'
          GROUP BY "liveId", coalesce("userId", lower(username))
        ) t WHERE rk <= 5 ORDER BY "liveId", n DESC`,
    ]);
    const digestOf = new Map(digests.map((d) => [d.liveId, d]));
    const liveOf = new Map(lives.map((l) => [l.liveId, l]));
    const windowOf = mainWindows(windows);
    const buysOf = new Map<string, { orders: number; units: number }>();
    for (const o of buyers) {
      if (!o.liveId || isPlatformVoided(o)) continue;
      const acc = buysOf.get(o.liveId) ?? { orders: 0, units: 0 };
      acc.orders += 1;
      acc.units += o.quantity || 1;
      buysOf.set(o.liveId, acc);
    }
    const now = Date.now();
    const result = await Promise.all(
      spans.map(async (span) => {
        const d = digestOf.get(span.liveId);
        const l = liveOf.get(span.liveId);
        const w = windowOf.get(span.liveId);
        const online = Boolean(l && isLiveOnline(l, now));
        // Sin ventana activa (live de prueba con 3 mensajes): primer y último mensaje.
        const startedAt = w ? (w.startedAt > span.firstAt ? w.startedAt : span.firstAt) : span.firstAt;
        const endedAt = online ? new Date(now) : w ? (w.endedAt < span.lastAt ? w.endedAt : span.lastAt) : span.lastAt;
        return {
          liveId: span.liveId,
          startedAt,
          endedAt,
          online,
          chats: span.chats,
          chatters: span.chatters,
          orders: buysOf.get(span.liveId)?.orders ?? 0,
          units: buysOf.get(span.liveId)?.units ?? 0,
          topChatters: talkers.filter((t) => t.liveId === span.liveId).map((t) => ({ username: t.username, n: t.n })),
          digest: d
            ? { summary: d.summary, updatedAt: d.updatedAt, consolidatedAt: d.consolidatedAt, data: normalizeDigestData(d.data) }
            : null,
          backlog: d?.consolidatedAt ? 0 : await digestBacklog(P, span.liveId),
        };
      })
    );
    return NextResponse.json({ lives: result });
  }

  if (view === "preview") {
    const tool = params.get("tool");
    const arg = params.get("arg") ?? "";
    const text =
      tool === "quien_es"
        ? await whoIs(arg)
        : tool === "buscar_chat"
          ? await searchChat({ texto: arg, todo: true })
          : tool === "que_dije"
            ? await whatISaid({ texto: arg || undefined, todo: true })
            : tool === "comunidad"
              ? await communityList({ detalle: arg === "lista" ? "lista" : undefined })
        : tool === "chisme"
          ? await gossip({ tema: arg || undefined })
          : tool === "precio_carta"
            ? await cardPrice({ nombre: arg })
            : await liveNow();
    return NextResponse.json({ text, chars: text.length });
  }

  return bad("Vista desconocida");
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const op = String(body.op ?? "");

  switch (op) {
    case "save_persona": {
      const persona = String(body.persona ?? "").slice(0, 6000);
      await prisma.liveAssistantConfig.upsert({ where: { platform: P }, create: { platform: P, persona }, update: { persona } });
      return NextResponse.json({ ok: true });
    }
    case "rotate_key":
      // La llave solo se devuelve esta vez.
      return NextResponse.json({ key: await rotateConnectorKey(P) });
    case "revoke_key":
      await revokeConnectorKey(P);
      return NextResponse.json({ ok: true });

    case "viewer": {
      const id = Number(body.id);
      const data: Prisma.LiveViewerUpdateInput = {};
      if (typeof body.ownerNotes === "string") data.ownerNotes = body.ownerNotes.trim().slice(0, 1500) || null;
      if (typeof body.optOut === "boolean") {
        data.optOut = body.optOut;
        if (body.optOut) {
          data.profile = Prisma.DbNull;
          data.profiledAt = null;
        }
      }
      if (body.resetProfile) {
        // Se rehace desde cero en la próxima pasada.
        data.profile = Prisma.DbNull;
        data.profiledAt = null;
        data.profiledThroughId = 0;
      }
      const viewer = await prisma.liveViewer.update({ where: { id }, data }).catch(() => null);
      if (!viewer) return bad("No existe", 404);
      return NextResponse.json({ ok: true });
    }

    case "lore_save": {
      const kind = LORE_KINDS.includes(body.kind) ? body.kind : "fact";
      const title = String(body.title ?? "").trim().slice(0, 120);
      const text = String(body.text ?? "").trim().slice(0, 500);
      const usernames = (Array.isArray(body.usernames) ? body.usernames : String(body.usernames ?? "").split(/[,\s]+/))
        .map((u: unknown) => String(u).replace(/^@+/, "").trim())
        .filter(Boolean)
        .slice(0, 8);
      const flags = {
        ...(typeof body.pinned === "boolean" ? { pinned: body.pinned } : {}),
        ...(typeof body.hidden === "boolean" ? { hidden: body.hidden } : {}),
      };
      if (body.id) {
        const data = body.flagsOnly ? flags : { kind, title, text, usernames, ...flags };
        await prisma.liveCommunityLore.update({ where: { id: Number(body.id) }, data });
      } else {
        if (!title || !text) return bad("Falta título y texto");
        // Lo que agrega el dueño queda fijado.
        await prisma.liveCommunityLore.create({ data: { platform: P, kind, title, text, usernames, pinned: true, ...flags } });
      }
      return NextResponse.json({ ok: true });
    }
    case "lore_delete":
      await prisma.liveCommunityLore.delete({ where: { id: Number(body.id) } }).catch(() => null);
      return NextResponse.json({ ok: true });

    case "run": {
      const what = String(body.what ?? "now");
      const deadline = Date.now() + 80_000;
      if (what === "finish" && body.liveId) return NextResponse.json({ report: await finishLive(P, String(body.liveId), deadline) });
      if (what === "profiles") {
        await syncViewerStats(P);
        return NextResponse.json({ report: await refreshViewerProfiles(P, { minNew: 1, maxViewers: 20, concurrency: 4, deadline }) });
      }
      return NextResponse.json({ report: await runLiveAssistant({ budgetMs: 80_000 }) });
    }
  }
  return bad("Operación desconocida");
}
