import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { DEFAULT_PERSONA, getAssistantConfig, revokeConnectorKey, rotateConnectorKey } from "@/lib/live-assistant/config";
import { cardPrice, gossip, liveNow, whoIs } from "@/lib/live-assistant/context";
import { digestBacklog } from "@/lib/live-assistant/digest";
import { LIVE_ASSISTANT_MODEL } from "@/lib/live-assistant/llm";
import { countPendingProfiles, refreshViewerProfiles } from "@/lib/live-assistant/profiles";
import { finishLive, runLiveAssistant } from "@/lib/live-assistant/run";
import { ASSISTANT_PLATFORM as P, LORE_KINDS, normalizeDigestData, normalizeViewerProfile } from "@/lib/live-assistant/types";
import { syncViewerStats } from "@/lib/live-assistant/viewers";

/** Panel del asistente del live (/admin/live-assistant). Solo ADMIN (middleware). */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

function mcpUrl(request: NextRequest) {
  const base = process.env.NEXTAUTH_URL?.replace(/\/$/, "") || request.nextUrl.origin;
  return `${base}/api/mcp`;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const view = params.get("view") ?? "overview";

  if (view === "overview") {
    const [config, viewers, profiled, optOut, lore, digests, pending] = await Promise.all([
      getAssistantConfig(P),
      prisma.liveViewer.count({ where: { platform: P } }),
      prisma.liveViewer.count({ where: { platform: P, profile: { not: Prisma.DbNull } } }),
      prisma.liveViewer.count({ where: { platform: P, optOut: true } }),
      prisma.liveCommunityLore.count({ where: { platform: P, hidden: false } }),
      prisma.liveStreamDigest.count({ where: { platform: P } }),
      countPendingProfiles(P),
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
      },
      ai: {
        model: LIVE_ASSISTANT_MODEL,
        claude: Boolean(process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_KEY),
        deepseek: Boolean(process.env.DEEPSEEK_API_KEY),
      },
      stats: { viewers, profiled, optOut, lore, digests, pendingProfiles: pending },
      mcpUrl: mcpUrl(request),
    });
  }

  if (view === "viewers") {
    const q = (params.get("q") ?? "").trim().replace(/^@+/, "");
    const rows = await prisma.liveViewer.findMany({
      where: { platform: P, ...(q ? { OR: [{ username: { contains: q, mode: "insensitive" } }, { aliases: { has: q } }] } : {}) },
      orderBy: [{ messageCount: "desc" }],
      take: 300,
    });
    return NextResponse.json({
      viewers: rows.map((v) => ({
        id: v.id,
        username: v.username,
        avatarUrl: v.avatarUrl,
        livesCount: v.livesCount,
        messageCount: v.messageCount,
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
    return NextResponse.json({
      viewer: { ...viewer, profile: normalizeViewerProfile(viewer.profile) },
      preview: await whoIs(viewer.username),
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
    const digests = await prisma.liveStreamDigest.findMany({ where: { platform: P }, orderBy: { createdAt: "desc" }, take: 40 });
    const lives = await Promise.all(
      digests.map(async (d) => ({
        liveId: d.liveId,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
        messageCount: d.messageCount,
        summary: d.summary,
        consolidatedAt: d.consolidatedAt,
        data: normalizeDigestData(d.data),
        backlog: await digestBacklog(P, d.liveId),
      }))
    );
    return NextResponse.json({ lives });
  }

  if (view === "preview") {
    const tool = params.get("tool");
    const arg = params.get("arg") ?? "";
    const text =
      tool === "quien_es"
        ? await whoIs(arg)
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
