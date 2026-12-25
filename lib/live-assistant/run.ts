import prisma from "@/lib/prisma";
import { pickCurrentLive } from "@/lib/live-stream/orderQueue";
import { isLiveOnline } from "@/lib/live-stream/types";
import { digestBacklog, refreshLiveDigest, type DigestRunResult } from "./digest";
import { consolidateLiveLore } from "./lore";
import { refreshViewerProfiles, type ProfileRunResult } from "./profiles";
import { ASSISTANT_PLATFORM } from "./types";
import { syncViewerStats } from "./viewers";

/**
 * Lo que corre el cron cada minuto (/api/cron/live-assistant):
 *  - en vivo: resumen al día (cada ~3 min si hay chat nuevo) + perfiles de
 *    quien lleva varios mensajes nuevos;
 *  - lives terminados: termina su resumen, todos sus perfiles y el lore.
 * Sin live y sin pendientes casi no hace nada (un par de consultas).
 */

/** Cada 3 min (el conector también lo refresca a los 3 min si Muse pregunta): cada minuto costaba el triple. */
const DIGEST_EVERY_MS = 3 * 60 * 1000;
/** Un live se da por terminado tras este tiempo sin latido de la extensión… */
const ENDED_AFTER_MS = 20 * 60 * 1000;
/** …o este tiempo después del aviso "live_end" de Palmstreet (aunque la pestaña siga abierta). */
const ENDED_SIGNAL_GRACE_MS = 3 * 60 * 1000;
const ENDED_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;

export type AssistantRunReport = {
  liveId: string | null;
  online: boolean;
  digest?: DigestRunResult;
  profiles?: ProfileRunResult;
  ended?: { liveId: string; digest: DigestRunResult; profiles?: ProfileRunResult; lore?: unknown; done: boolean };
};

export async function currentLive(platform = ASSISTANT_PLATFORM) {
  const lives = await prisma.liveStreamLive.findMany({
    where: { platform },
    orderBy: { lastSeenAt: "desc" },
    take: 10,
    select: { liveId: true, lastSeenAt: true, lastFrameAt: true, viewerCount: true, firstSeenAt: true, endedAt: true },
  });
  const live = pickCurrentLive(lives);
  return live ? { ...live, online: isLiveOnline(live) } : null;
}

/** Pone al día el resumen del live en curso si toca (lo usa también el conector). */
export async function refreshCurrentDigestIfStale(platform: string, liveId: string, { staleMs = DIGEST_EVERY_MS, deadline = Infinity } = {}) {
  const digest = await prisma.liveStreamDigest.findUnique({ where: { platform_liveId: { platform, liveId } } });
  if (digest && Date.now() - digest.updatedAt.getTime() < staleMs) return null;
  if (!(await digestBacklog(platform, liveId))) return null;
  // Si se juntó mucho (p. ej. el cron estuvo apagado) se pone al día en varias rondas.
  return refreshLiveDigest(platform, liveId, { maxRounds: 4, deadline });
}

/** Termina un live: resumen completo, perfiles de todos los que escribieron y lore. */
export async function finishLive(platform: string, liveId: string, deadline: number) {
  const digest = await refreshLiveDigest(platform, liveId, { maxRounds: 30, deadline });
  const backlog = await digestBacklog(platform, liveId);
  if (backlog || digest.error || digest.skipped) return { liveId, digest, done: false };
  await syncViewerStats(platform);
  const profiles = await refreshViewerProfiles(platform, { minNew: 1, maxViewers: 60, liveId, deadline });
  if (Date.now() > deadline) return { liveId, digest, profiles, done: false };
  const lore = await consolidateLiveLore(platform, liveId);
  return { liveId, digest, profiles, lore, done: true };
}

export async function runLiveAssistant({ budgetMs = 240_000, platform = ASSISTANT_PLATFORM } = {}): Promise<AssistantRunReport> {
  const deadline = Date.now() + budgetMs;
  const live = await currentLive(platform);
  const report: AssistantRunReport = { liveId: live?.liveId ?? null, online: Boolean(live?.online) };

  if (live?.online) {
    // Un live que se abre horas antes «termina» vacío; al empezar de verdad vuelve a estar pendiente su pasada final.
    await prisma.liveStreamDigest.updateMany({ where: { platform, liveId: live.liveId, consolidatedAt: { not: null } }, data: { consolidatedAt: null } });
    report.digest = (await refreshCurrentDigestIfStale(platform, live.liveId, { deadline })) ?? undefined;
    await syncViewerStats(platform);
    report.profiles = await refreshViewerProfiles(platform, { minNew: 8, maxViewers: 10, liveId: live.liveId, deadline });
    return report;
  }

  // Lives que ya terminaron y no tienen su pasada final.
  const now = Date.now();
  const ended = await prisma.liveStreamLive.findMany({
    where: {
      platform,
      lastSeenAt: { gt: new Date(now - ENDED_LOOKBACK_MS) },
      OR: [{ lastSeenAt: { lt: new Date(now - ENDED_AFTER_MS) } }, { endedAt: { lt: new Date(now - ENDED_SIGNAL_GRACE_MS) } }],
    },
    orderBy: { lastSeenAt: "asc" },
    select: { liveId: true, endedAt: true },
  });
  if (!ended.length) return report;
  const done = await prisma.liveStreamDigest.findMany({
    where: { platform, liveId: { in: ended.map((l) => l.liveId) }, consolidatedAt: { not: null } },
    select: { liveId: true, consolidatedAt: true },
  });
  const doneAt = new Map(done.map((d) => [d.liveId, d.consolidatedAt!]));
  // Hecha ANTES de que terminara de verdad (caso 2026-12-25: se quedó sin resumir desde las 2:28 am) = falta.
  const next = ended.find((l) => {
    const at = doneAt.get(l.liveId);
    return !at || (l.endedAt !== null && at < l.endedAt);
  });
  if (next) report.ended = await finishLive(platform, next.liveId, deadline);
  return report;
}
