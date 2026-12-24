import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { liveStatsFor } from "@/lib/palmstreet/liveStats";
import { DEFAULT_PERSONA, getAssistantConfig, revokeConnectorKey, rotateConnectorKey } from "@/lib/live-assistant/config";
import { cardPrice, communityList, gossip, liveNow, searchChat, whatISaid, whoIs } from "@/lib/live-assistant/context";
import { LIVE_ASSISTANT_MODEL } from "@/lib/live-assistant/llm";
import { countPendingProfiles, refreshViewerProfiles } from "@/lib/live-assistant/profiles";
import { currentLive, finishLive, runLiveAssistant } from "@/lib/live-assistant/run";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { ASSISTANT_EVENT_KINDS, optOutKeys, SHIPPING_CODE_RE, viewerKeyOf } from "@/lib/live-assistant/chat";
import { isLiveOnline, isPlatformVoided } from "@/lib/live-stream/types";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { ASSISTANT_PLATFORM as P, ASSISTANT_VOICE_USERNAME, LORE_KINDS, normalizeDigestData, normalizeViewerProfile } from "@/lib/live-assistant/types";
import { purchaseStats, syncViewerStats } from "@/lib/live-assistant/viewers";
import { tiktokHistoryRows } from "@/lib/tiktok/liveHistory";

/** Panel del asistente del live (/studio/muse). Solo ADMIN (middleware). */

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
    const [config, viewerStatsRows, lore, digestStatsRows, pending, live] = await Promise.all([
      getAssistantConfig(P),
      prisma.$queryRaw<{ viewers: number; profiled: number; optOut: number }[]>`
        SELECT
          count(*)::int AS viewers,
          count(*) FILTER (WHERE profile IS NOT NULL)::int AS profiled,
          count(*) FILTER (WHERE "optOut" = true)::int AS "optOut"
        FROM "LiveViewer"
        WHERE platform = ${P}`,
      prisma.liveCommunityLore.count({ where: { platform: P, hidden: false } }),
      prisma.$queryRaw<{ digests: number; updatedAt: Date | null }[]>`
        SELECT count(*)::int AS digests, max("updatedAt") AS "updatedAt"
        FROM "LiveStreamDigest"
        WHERE platform = ${P}`,
      countPendingProfiles(P),
      currentLive(P),
    ]);
    const vs = viewerStatsRows[0] ?? { viewers: 0, profiled: 0, optOut: 0 };
    const ds = digestStatsRows[0] ?? { digests: 0, updatedAt: null };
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
      stats: { viewers: vs.viewers, profiled: vs.profiled, optOut: vs.optOut, lore, digests: ds.digests, pendingProfiles: pending },
      live: live
        ? { liveId: live.liveId, online: live.online, startedAt: live.firstSeenAt, lastSeenAt: live.lastSeenAt, viewerCount: live.viewerCount }
        : null,
      memoryUpdatedAt: ds.updatedAt,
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
        // No jalamos payload para todos los chats (ahorra MB en páginas de 300-600 eventos); solo se pide si hay speech.
        select: { id: true, kind: true, text: true, username: true, userId: true, avatarUrl: true, createdAt: true },
      }),
      optOutKeys(P),
      prisma.liveStreamEvent.groupBy({ by: ["kind"], where: { platform: P, liveId, kind: { in: ["speech", "chat", "purchase"] } }, _count: true }),
    ]);
    const page = rows.slice(0, limit);
    const speechIds = page.filter((r) => r.kind === "speech").map((r) => r.id);
    const speechPayloads = speechIds.length
      ? new Map(
          (
            await prisma.liveStreamEvent.findMany({
              where: { id: { in: speechIds } },
              select: { id: true, payload: true },
            })
          ).map((r) => [r.id, r.payload])
        )
      : new Map<number, unknown>();
    const items = page.flatMap((row) => {
      const text = (row.text ?? "").trim();
      if (!text) return [];
      if (row.kind === "chat") {
        // Quien pidió !olvidame no aparece; los códigos de envío son ruido.
        if (optOut.has(viewerKeyOf({ userId: row.userId, username: row.username }))) return [];
        if (SHIPPING_CODE_RE.test(text)) return [];
      }
      const voice = row.kind === "speech" ? ((speechPayloads.get(row.id) ?? {}) as { spokenAt?: string; durationMs?: number }) : null;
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
    // 1) Top 40 lives recientes; todo lo demás se acota a esos liveIds (sin escanear el historial entero).
    const spans = await prisma.$queryRaw<{ liveId: string; firstAt: Date; lastAt: Date; chats: number; chatters: number }[]>`
      SELECT "liveId", min("createdAt") AS "firstAt", max("createdAt") AS "lastAt",
        count(*) FILTER (WHERE kind = 'chat')::int AS chats,
        count(DISTINCT coalesce("userId", lower(username))) FILTER (WHERE kind = 'chat')::int AS chatters
      FROM "LiveStreamEvent"
      WHERE platform = ${P} AND "liveId" IS NOT NULL AND "liveId" <> ${LIVE_SANDBOX_LIVE_ID} AND kind IN ('chat', 'purchase')
      GROUP BY "liveId" ORDER BY min("createdAt") DESC LIMIT 200`;

    // 2) Todos los lives con video (Palmstreet), aunque no tengan chat: los primeros (18 nov – 4 dic) fueron antes
    //    de conectar la extensión y solo tienen repetición + ventas del export de órdenes.
    const recordings = await prisma.liveStreamRecording.findMany({
      where: { platform: P },
      select: {
        liveId: true, title: true, startedAt: true, endedAt: true, videoStartAt: true, durationSec: true, createdAt: true,
        expiresAt: true, goneAt: true, archivedAt: true, archivedSegments: true, archiveTotal: true, archiveBytes: true, archiveError: true,
      },
    });
    const recordingOf = new Map(recordings.map((r) => [r.liveId, r]));
    const spanIds = new Set(spans.map((s) => s.liveId));
    for (const r of recordings) {
      if (spanIds.has(r.liveId)) continue;
      const firstAt = r.startedAt ?? r.videoStartAt ?? r.createdAt;
      const lastAt = r.endedAt ?? new Date(firstAt.getTime() + (r.durationSec ?? 0) * 1000);
      spans.push({ liveId: r.liveId, firstAt, lastAt, chats: 0, chatters: 0 });
    }
    // Los de TikTok van en la misma lista con su ícono (dueño 2026-12-24).
    const tiktokRows = await tiktokHistoryRows().catch((error) => {
      console.error("[historial] lives de TikTok", String(error));
      return [];
    });
    if (!spans.length) return NextResponse.json({ lives: tiktokRows });

    const liveIds = spans.map((s) => s.liveId);
    const liveIdsSql = Prisma.join(liveIds);
    const [statsOf, windows, digests, lives, buyers, talkers, backlogRows] = await Promise.all([
      // Números de Palmstreet de cada live (vistas, seguidores, comisiones…; extensión 0.11.0).
      liveStatsFor(liveIds, P),
      prisma.$queryRaw<{ liveId: string; bucket: Date; n: number }[]>`
        SELECT "liveId", date_bin('10 minutes', "createdAt", timestamp '2000-01-01') AS bucket, count(*)::int AS n
        FROM "LiveStreamEvent"
        WHERE platform = ${P} AND "liveId" IN (${liveIdsSql}) AND kind IN ('chat', 'purchase')
        GROUP BY 1, 2 HAVING count(*) >= 5 ORDER BY 1, 2`,
      prisma.liveStreamDigest.findMany({ where: { platform: P, liveId: { in: liveIds } } }),
      prisma.liveStreamLive.findMany({
        where: { platform: P, liveId: { in: liveIds } },
        select: { liveId: true, lastSeenAt: true, endedAt: true, platformOrderCount: true, platformGmvCents: true, platformSummary: true },
      }),
      prisma.liveStreamOrder.findMany({
        where: { platform: P, liveId: { in: liveIds }, status: { not: "REJECTED" } },
        select: { id: true, liveId: true, username: true, quantity: true, platformStatus: true, paymentStatus: true },
      }),
      prisma.$queryRaw<{ liveId: string; username: string; n: number }[]>`
        SELECT "liveId", username, n FROM (
          SELECT "liveId", max(username) AS username, count(*)::int AS n,
            row_number() OVER (PARTITION BY "liveId" ORDER BY count(*) DESC) AS rk
          FROM "LiveStreamEvent"
          WHERE platform = ${P} AND kind = 'chat' AND "liveId" IN (${liveIdsSql}) AND username IS NOT NULL
            AND coalesce("userId", '') <> ${PALMSTREET_SELLER_ID}
            AND length(btrim(text)) >= 2 AND text !~ '^[0-9[:space:][:punct:]]+$'
          GROUP BY "liveId", coalesce("userId", lower(username))
        ) t WHERE rk <= 5 ORDER BY "liveId", n DESC`,
      // Un solo query para el backlog de todos los lives no consolidados (reemplaza 2N queries secuenciales).
      prisma.$queryRaw<{ liveId: string; n: number }[]>`
        SELECT e."liveId", count(*)::int AS n
        FROM "LiveStreamEvent" e
        LEFT JOIN "LiveStreamDigest" d
          ON d.platform = e.platform AND d."liveId" = e."liveId"
        WHERE e.platform = ${P}
          AND e."liveId" IN (${liveIdsSql})
          AND d."consolidatedAt" IS NULL
          AND e.kind IN (${Prisma.join(ASSISTANT_EVENT_KINDS)})
          AND e.id > coalesce(d."throughEventId", 0)
        GROUP BY e."liveId"`,
    ]);
    const digestOf = new Map(digests.map((d) => [d.liveId, d]));
    const liveOf = new Map(lives.map((l) => [l.liveId, l]));
    const windowOf = mainWindows(windows);
    const backlogOf = new Map(backlogRows.map((b) => [b.liveId, b.n]));
    const talkersOf = new Map<string, { username: string; n: number }[]>();
    for (const t of talkers) {
      const list = talkersOf.get(t.liveId);
      if (list) list.push({ username: t.username, n: t.n });
      else talkersOf.set(t.liveId, [{ username: t.username, n: t.n }]);
    }
    // Órdenes de cada live que aún no se envían (Mystery = `mystery:<id>`, lo demás `stream:<id>`).
    const validOrders = buyers.filter((o) => o.liveId && !isPlatformVoided(o));
    const validIds = validOrders.map((o) => o.id);
    const [mysteryRows, shippedRows] = validIds.length
      ? await Promise.all([
          prisma.mysteryDraw.findMany({ where: { orderId: { in: validIds } }, select: { orderId: true }, distinct: ["orderId"] }),
          prisma.saleFulfillment.findMany({
            where: { saleKey: { in: validIds.flatMap((id) => [`stream:${id}`, `mystery:${id}`]) }, shippedAt: { not: null } },
            select: { saleKey: true },
          }),
        ])
      : [[], []];
    const mysteryIds = new Set(mysteryRows.map((r) => r.orderId));
    const shippedKeys = new Set(shippedRows.map((r) => r.saleKey));
    const unshippedOf = new Map<string, number>();
    const buyerNamesOf = new Map<string, Set<string>>();
    for (const o of validOrders) {
      const key = `${mysteryIds.has(o.id) ? "mystery" : "stream"}:${o.id}`;
      if (!shippedKeys.has(key)) unshippedOf.set(o.liveId!, (unshippedOf.get(o.liveId!) ?? 0) + 1);
      const names = buyerNamesOf.get(o.liveId!) ?? new Set<string>();
      names.add((o.username ?? "").toLowerCase());
      buyerNamesOf.set(o.liveId!, names);
    }

    const buysOf = new Map<string, { orders: number; units: number }>();
    for (const o of buyers) {
      if (!o.liveId || isPlatformVoided(o)) continue;
      const acc = buysOf.get(o.liveId) ?? { orders: 0, units: 0 };
      acc.orders += 1;
      acc.units += o.quantity || 1;
      buysOf.set(o.liveId, acc);
    }
    // Ventas del export de Palmstreet (todas desde el primer live) por ventana del live: para los lives sin resumen.
    const minAt = Math.min(...spans.map((s) => s.firstAt.getTime()));
    const exported = await prisma.platformOrderRecord.findMany({
      where: { platform: P, orderedAt: { gte: new Date(minAt - 10 * 60_000) } },
      select: { orderNumber: true, orderedAt: true, priceCents: true, quantity: true, status: true, username: true },
    });
    const exportSales = (from: Date, to: Date) => {
      const a = from.getTime() - 10 * 60_000;
      const b = to.getTime() + 30 * 60_000;
      const rows = exported.filter((row) => row.orderedAt.getTime() >= a && row.orderedAt.getTime() <= b);
      if (!rows.length) return null;
      const mxn = rows.filter((row) => !/cancel|refund/i.test(row.status ?? "")).reduce((sum, row) => sum + row.priceCents * row.quantity, 0) / 100;
      return { orders: new Set(rows.map((row) => row.orderNumber)).size, mxn, buyers: new Set(rows.map((row) => row.username.toLowerCase())).size };
    };

    const now = Date.now();
    const result = spans.map((span) => {
      const d = digestOf.get(span.liveId);
      const l = liveOf.get(span.liveId);
      const w = windowOf.get(span.liveId);
      const rec = recordingOf.get(span.liveId);
      const online = Boolean(l && isLiveOnline(l, now));
      // Con repetición: el horario oficial de Palmstreet. Sin ella: el tramo con chat (o primer/último mensaje).
      const startedAt = rec?.startedAt ?? (w ? (w.startedAt > span.firstAt ? w.startedAt : span.firstAt) : span.firstAt);
      const endedAt = online
        ? new Date(now)
        : rec?.endedAt ?? (w ? (w.endedAt < span.lastAt ? w.endedAt : span.lastAt) : span.lastAt);
      const fromExport = exportSales(startedAt, endedAt);
      const stats = statsOf.get(span.liveId) ?? null;
      const sales =
        l?.platformOrderCount != null
          ? { orders: l.platformOrderCount, mxn: l.platformGmvCents ? l.platformGmvCents / 100 : fromExport?.mxn ?? null }
          : stats?.orders != null && !stats.isLive
            ? { orders: stats.orders, mxn: stats.totalSales }
            : fromExport;
      const summary = (l?.platformSummary ?? null) as { buyerCount?: number; tipsAmount?: number } | null;
      return {
        platform: "palmstreet" as const,
        tiktok: null,
        title: rec?.title ?? null,
        buyers: summary?.buyerCount ?? stats?.buyers ?? buyerNamesOf.get(span.liveId)?.size ?? fromExport?.buyers ?? null,
        tipsMxn: summary?.tipsAmount ?? stats?.tipsAmount ?? null,
        /** Lo que cuenta Palmstreet (vistas, pico, seguidores nuevos, likes, comisiones, neto); null = aún no llega. */
        palmstreet: stats,
        unshipped: buyerNamesOf.has(span.liveId) ? unshippedOf.get(span.liveId) ?? 0 : null,
        recording: rec
          ? {
              durationSec: rec.durationSec,
              archived: Boolean(rec.archivedAt),
              archiveGb: rec.archiveBytes ? Math.round(rec.archiveBytes / 1e8) / 10 : null,
              archivePct: rec.archiveTotal ? Math.round((rec.archivedSegments / rec.archiveTotal) * 100) : null,
              archiveError: rec.archiveError,
              gone: Boolean(rec.goneAt),
              expiresAt: rec.expiresAt,
            }
          : null,
        sales,
        liveId: span.liveId,
        startedAt,
        endedAt,
        online,
        chats: span.chats,
        chatters: span.chatters,
        orders: buysOf.get(span.liveId)?.orders ?? 0,
        units: buysOf.get(span.liveId)?.units ?? 0,
        topChatters: talkersOf.get(span.liveId) ?? [],
        digest: d
          ? { summary: d.summary, updatedAt: d.updatedAt, consolidatedAt: d.consolidatedAt, data: normalizeDigestData(d.data) }
          : null,
        backlog: d?.consolidatedAt ? 0 : backlogOf.get(span.liveId) ?? 0,
      };
    });
    const all = [...result, ...tiktokRows];
    all.sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
    return NextResponse.json({ lives: all });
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
