import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { signedPlaybackPath } from "./recordingArchive";
import type { Anchor, RecordingView } from "./recordingTime";

export { ffmpegCommand, videoSecondAt, type Anchor, type RecordingView } from "./recordingTime";

/**
 * Repeticiones de los lives (Palmstreet): HLS público en media.palmstreet.com,
 * segmentos de ~16 s nombrados con la hora real (UTC) en que empiezan:
 *   <hash>_<liveId>_<YYYYMMDDHHMMSSmmm>.ts
 * Con eso una hora real (compra, apertura de sobre, frase) se convierte en el
 * segundo exacto del video, aunque el live se haya cortado a la mitad.
 */

export const RECORDING_TTL_DAYS = 71;
const PLAYLIST_TIMEOUT_MS = 15_000;
/** Un hueco de más de esto entre segmentos = el live se cortó (nuevo tramo). */
const GAP_TOLERANCE_MS = 2_000;

const RECORDING_RE = /^https:\/\/media\.palmstreet\.com\/live\/recordings\/v2\/(\d{8})\/([A-Za-z0-9_-]{1,120})\/[a-f0-9]{16,64}_\2\.m3u8$/;
const SEGMENT_RE = /_(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{3})\.ts$/;

export type RecordingInput = {
  url: string;
  title?: string | null;
  startedAt?: string | null;
  endedAt?: string | null;
};

/** liveId del link, o null si no es una repetición de Palmstreet. */
export function parseRecordingUrl(url: string): { liveId: string; day: string } | null {
  const match = RECORDING_RE.exec(String(url ?? "").trim());
  return match ? { liveId: match[2], day: match[1] } : null;
}

const dateOrNull = (value: unknown) => {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

type Timeline = { videoStartAt: Date; durationSec: number; anchors: Anchor[]; complete: boolean };

/** Lee el playlist y arma los tramos. null = ya no existe. */
export async function readTimeline(url: string): Promise<Timeline | null> {
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(PLAYLIST_TIMEOUT_MS) });
  if (res.status === 404 || res.status === 403 || res.status === 410) return null;
  if (!res.ok) throw new Error(`Playlist HTTP ${res.status}`);
  const text = await res.text();

  const anchors: Anchor[] = [];
  let duration = 0;
  let pending: number | null = null;
  let expectedWall: number | null = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("#EXTINF:")) {
      pending = Number.parseFloat(line.slice(8));
      continue;
    }
    if (!line || line.startsWith("#")) continue;
    const m = SEGMENT_RE.exec(line);
    const seg = pending !== null && Number.isFinite(pending) ? pending : 0;
    pending = null;
    if (!m) {
      duration += seg;
      continue;
    }
    const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7]);
    if (expectedWall === null || Math.abs(wall - expectedWall) > GAP_TOLERANCE_MS) {
      anchors.push([wall, Math.round(duration * 1000) / 1000]);
    }
    duration += seg;
    expectedWall = wall + seg * 1000;
  }
  if (!anchors.length) throw new Error("El playlist no trae segmentos con hora");
  return {
    videoStartAt: new Date(anchors[0][0]),
    durationSec: Math.round(duration * 1000) / 1000,
    anchors,
    complete: text.includes("#EXT-X-ENDLIST"),
  };
}

/** Guarda los links que mandó la extensión (o que se pegaron a mano). */
export async function saveRecordings(platform: string, items: RecordingInput[]) {
  let saved = 0;
  for (const item of items.slice(0, 100)) {
    const parsed = parseRecordingUrl(item.url);
    if (!parsed) continue;
    const startedAt = dateOrNull(item.startedAt);
    const endedAt = dateOrNull(item.endedAt);
    const title = typeof item.title === "string" ? item.title.trim().slice(0, 200) || null : null;
    const existing = await prisma.liveStreamRecording.findUnique({
      where: { platform_liveId: { platform, liveId: parsed.liveId } },
      select: { url: true, anchors: true },
    });
    const urlChanged = existing?.url !== item.url;
    await prisma.liveStreamRecording.upsert({
      where: { platform_liveId: { platform, liveId: parsed.liveId } },
      create: {
        platform,
        liveId: parsed.liveId,
        url: item.url,
        title,
        startedAt,
        endedAt,
        expiresAt: expiryFor(startedAt, parsed.day),
      },
      update: {
        url: item.url,
        ...(title ? { title } : {}),
        ...(startedAt ? { startedAt, expiresAt: expiryFor(startedAt, parsed.day) } : {}),
        ...(endedAt ? { endedAt } : {}),
        // Otro link: volver a leer el playlist.
        ...(urlChanged ? { anchors: Prisma.DbNull, videoStartAt: null, durationSec: null, goneAt: null, checkedAt: null } : {}),
      },
    });
    if (urlChanged || !existing?.anchors) await refreshTimeline(platform, parsed.liveId).catch(() => null);
    saved += 1;
  }
  return saved;
}

function expiryFor(startedAt: Date | null, day: string) {
  const base = startedAt ?? new Date(Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8)));
  return new Date(base.getTime() + RECORDING_TTL_DAYS * 86_400_000);
}

/** Lee el playlist y guarda los tramos (una vez completo ya no cambia). */
export async function refreshTimeline(
  platform: string,
  liveId: string,
  preloaded?: { url: string; goneAt: Date | null } | null
) {
  const row = preloaded ?? (await prisma.liveStreamRecording.findUnique({ where: { platform_liveId: { platform, liveId } } }));
  if (!row) return null;
  const timeline = await readTimeline(row.url);
  if (!timeline) {
    return prisma.liveStreamRecording.update({
      where: { platform_liveId: { platform, liveId } },
      data: { goneAt: row.goneAt ?? new Date(), checkedAt: new Date() },
    });
  }
  return prisma.liveStreamRecording.update({
    where: { platform_liveId: { platform, liveId } },
    data: {
      videoStartAt: timeline.videoStartAt,
      durationSec: timeline.durationSec,
      // Mientras siga al aire el playlist crece: getRecording lo vuelve a leer.
      anchors: timeline.anchors,
      goneAt: null,
      checkedAt: new Date(),
    },
  });
}

export function recordingView(row: {
  liveId: string;
  url: string;
  title: string | null;
  startedAt: Date | null;
  endedAt: Date | null;
  videoStartAt: Date | null;
  durationSec: number | null;
  anchors: unknown;
  expiresAt: Date | null;
  goneAt: Date | null;
  archivedAt?: Date | null;
  archivedSegments?: number;
  archiveTotal?: number | null;
  archiveError?: string | null;
}): RecordingView {
  const archived = Boolean(row.archivedAt);
  return {
    liveId: row.liveId,
    url: row.url,
    title: row.title,
    startedAt: row.startedAt?.toISOString() ?? null,
    endedAt: row.endedAt?.toISOString() ?? null,
    videoStartAt: row.videoStartAt?.toISOString() ?? null,
    durationSec: row.durationSec,
    anchors: Array.isArray(row.anchors) ? (row.anchors as Anchor[]) : [],
    expiresAt: row.expiresAt?.toISOString() ?? null,
    gone: Boolean(row.goneAt),
    archived,
    // Respaldado: siempre del respaldo (no depende de que Palmstreet lo tenga).
    playUrl: archived ? signedPlaybackPath(row.liveId) : row.url,
    archive: {
      done: row.archivedSegments ?? 0,
      total: row.archiveTotal ?? null,
      error: row.archiveError ?? null,
    },
  };
}

/** La repetición de un live con sus tramos listos (los lee si faltan). */
export async function getRecording(platform: string, liveId: string): Promise<RecordingView | null> {
  let row = await prisma.liveStreamRecording.findUnique({ where: { platform_liveId: { platform, liveId } } });
  if (!row) return null;
  const now = Date.now();
  const checked = row.checkedAt?.getTime() ?? 0;
  const stale = now - checked > 5 * 60_000;
  const videoEnd = row.videoStartAt && row.durationSec ? row.videoStartAt.getTime() + row.durationSec * 1000 : 0;
  // El video seguía creciendo la última vez (live al aire) o ya debió caducar.
  const growing = videoEnd > 0 && checked - videoEnd < 20 * 60_000;
  const expired = Boolean(row.expiresAt && row.expiresAt.getTime() < now);
  if (!row.goneAt && (!row.anchors || (stale && (growing || expired)))) {
    row = (await refreshTimeline(platform, liveId, row).catch(() => null)) ?? row;
  }
  return recordingView(row);
}

/** Cuánto antes del despacho empieza la apertura (dueño 2026-12-17: 1 minuto, antes eran hasta 3 por sobre). */
export const OPEN_BEFORE_MS = 60_000;

/**
 * Ventana de video de una orden. La apertura del sobre pasa ANTES de que se
 * despache (el sobre se abre y luego se pasa al siguiente): va desde 1 minuto
 * antes del despacho (o desde el despacho anterior, si fue más reciente) hasta
 * unos segundos después del de esta orden.
 */
export function orderWindow(
  order: { createdAt: Date; lastOpenedAt: Date | null; quantity: number | null },
  previousOpenedAt: Date | null
): { purchaseAt: Date; openFrom: Date | null; openTo: Date | null } {
  if (!order.lastOpenedAt) return { purchaseAt: order.createdAt, openFrom: null, openTo: null };
  const opened = order.lastOpenedAt.getTime();
  const longest = OPEN_BEFORE_MS;
  const prev = previousOpenedAt?.getTime() ?? 0;
  const from = Math.min(opened - 20_000, Math.max(prev - 5_000, opened - longest));
  return { purchaseAt: order.createdAt, openFrom: new Date(from), openTo: new Date(opened + 15_000) };
}

