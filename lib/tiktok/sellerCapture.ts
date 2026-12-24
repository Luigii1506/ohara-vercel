/**
 * Lo que la extensión ve en TikTok Shop / TikTok Studio (dueño 2026-12-24: «obtener los productos» y compras a la fila).
 *
 * - **En vivo** (`tiktokLive`): el plugin le preguntó a TikTok y la cuenta está en vivo → el worker se conecta ya
 *   (lib/live-overlay/tiktokControl `confirmTikTokLive`), sin esperar su vuelta de 20 min del plan gratis.
 * - **Modo aprender** (`tiktokCapture`): respuestas JSON de órdenes y del live, LIMPIAS (lib/tiktok/sanitize), para
 *   construir el lector de compras de TikTok con datos reales después del primer live. Se guardan en LiveStreamEvent
 *   (`platform: "tiktok"`, `source: "seller"`, `kind: "capture"`), sin repetir (externalId = huella del contenido),
 *   y se borran a los 30 días.
 */
import { createHash } from "crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { confirmTikTokLive } from "@/lib/live-overlay/tiktokControl";
import { tiktokStatusWithDefault } from "./defaultAccount";
import { TIKTOK, TIKTOK_LIVE_IDLE_MS } from "./liveLog";
import { boundedCapture, capturePath } from "./sanitize";

export const CAPTURE_KIND = "capture";
const CAPTURE_SOURCE = "seller";
const KEEP_DAYS = 30;
const MAX_PER_BATCH = 30;
const ALLOWED_HOST_RE = /^(seller(-[a-z]{2})?\.tiktok\.com|seller\.tiktokglobalshop\.com|seller\.tiktokshop\.com|shop\.tiktok\.com|livecenter\.tiktok\.com|www\.tiktok\.com)$/;

/** El plugin vio que la cuenta está en vivo. */
export async function tiktokLiveSeen(input: unknown): Promise<{ ok: boolean }> {
  const value = (input && typeof input === "object" ? input : {}) as { username?: unknown; roomId?: unknown };
  const username = typeof value.username === "string" ? value.username.trim().replace(/^@+/, "") : "";
  if (!/^[A-Za-z0-9._]{2,24}$/.test(username)) return { ok: false };
  const roomId = typeof value.roomId === "string" && /^\d{1,30}$/.test(value.roomId) ? value.roomId : null;
  await confirmTikTokLive(getLiveOverlayToken(), username, roomId);
  return { ok: true };
}

/** Para el plugin: tu @ de TikTok y si «Conectar sola» está prendido (lo guarda el worker). */
export async function tiktokPluginConfig(): Promise<{ username: string | null; watch: boolean } | null> {
  try {
    const status = await tiktokStatusWithDefault();
    if (!status) return null;
    return { username: status.username ?? null, watch: Boolean(status.watch) };
  } catch {
    return null;
  }
}

type CaptureInput = { host?: unknown; url?: unknown; at?: unknown; data?: unknown };

/** Guarda lo que mandó la extensión (ya limpio allá; se vuelve a limpiar aquí). */
export async function saveTikTokCaptures(items: unknown): Promise<{ saved: number; skipped: number }> {
  const list = (Array.isArray(items) ? items : []).slice(0, MAX_PER_BATCH) as CaptureInput[];
  const open = await prisma.liveStreamLive.findFirst({
    where: { platform: TIKTOK, endedAt: null, lastSeenAt: { gte: new Date(Date.now() - TIKTOK_LIVE_IDLE_MS) } },
    orderBy: { lastSeenAt: "desc" },
    select: { liveId: true },
  });
  let saved = 0;
  let skipped = 0;
  for (const item of list) {
    const host = typeof item.host === "string" ? item.host.toLowerCase().slice(0, 80) : "";
    const path = typeof item.url === "string" ? capturePath(item.url) : null;
    const data = path && ALLOWED_HOST_RE.test(host) ? boundedCapture(item.data) : null;
    if (!path || data == null) {
      skipped++;
      continue;
    }
    const json = JSON.stringify(data);
    const externalId = `cap:${createHash("sha256").update(`${host}${path}${json}`).digest("hex").slice(0, 40)}`;
    const at = Number(item.at);
    try {
      await prisma.liveStreamEvent.create({
        data: {
          platform: TIKTOK,
          liveId: open?.liveId ?? null,
          source: CAPTURE_SOURCE,
          kind: CAPTURE_KIND,
          externalId,
          text: `${host}${path}`.slice(0, 300),
          payload: { host, path, data } as Prisma.InputJsonValue,
          createdAt: Number.isFinite(at) && Math.abs(at - Date.now()) < 3600_000 ? new Date(at) : new Date(),
        },
      });
      saved++;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
      skipped++;
    }
  }
  if (saved) {
    await prisma.liveStreamEvent.deleteMany({
      where: { platform: TIKTOK, kind: CAPTURE_KIND, createdAt: { lt: new Date(Date.now() - KEEP_DAYS * 86_400_000) } },
    });
  }
  return { saved, skipped };
}

export type TikTokCaptureSummary = {
  count: number;
  lastAt: string | null;
  /** Rutas distintas que se han visto (las más recientes primero). */
  paths: { path: string; count: number; lastAt: string }[];
};

/** Para Ajustes → TikTok: ¿la extensión ya está viendo TikTok Shop? */
export async function tiktokCaptureSummary(): Promise<TikTokCaptureSummary> {
  const [count, rows] = await Promise.all([
    prisma.liveStreamEvent.count({ where: { platform: TIKTOK, kind: CAPTURE_KIND } }),
    prisma.$queryRaw<{ path: string; count: bigint; lastAt: Date }[]>`
    SELECT text AS path, COUNT(*) AS count, MAX("createdAt") AS "lastAt"
    FROM "LiveStreamEvent"
    WHERE platform = ${TIKTOK} AND kind = ${CAPTURE_KIND}
    GROUP BY text
    ORDER BY MAX("createdAt") DESC
    LIMIT 12`,
  ]);
  return {
    count,
    lastAt: rows[0]?.lastAt.toISOString() ?? null,
    paths: rows.map((row) => ({ path: row.path, count: Number(row.count), lastAt: row.lastAt.toISOString() })),
  };
}
