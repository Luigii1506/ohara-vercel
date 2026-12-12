import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import prisma from "@/lib/prisma";

/**
 * Respaldo de las repeticiones en R2 (Palmstreet las borra a los ~71 días).
 *
 * - Se copian los segmentos .ts TAL CUAL + el playlist (index.m3u8), sin
 *   recomprimir: el reproductor, los tramos (anchors) y los clips del despacho
 *   siguen igual, solo cambia de dónde sale el video.
 * - Privado: el Worker público de imágenes no sirve .ts/.m3u8. Se reproduce con
 *   un link firmado de Ohara (/api/live/recording/<liveId>?exp&sig) que arma el
 *   playlist con links prefirmados de R2 (el bucket ya tiene CORS GET para el sitio).
 * - Lo corre el cron cada 5 min (`archiveStep`): retoma donde se quedó.
 */

const PREFIX = "live-archive";
const CONCURRENCY = 6;
const SEGMENT_TIMEOUT_MS = 30_000;
/** Esperar a que el live termine de verdad antes de copiar. */
const SETTLE_MS = 30 * 60_000;
const LOCK_MS = 6 * 60_000;
/** Link firmado del playlist: vale 24 h (también para ffmpeg). */
export const PLAYBACK_TTL_S = 24 * 3600;

let client: S3Client | null = null;
export function r2() {
  if (!process.env.CLOUDFLARE_ACCOUNT_ID || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
    throw new Error("Falta config de R2 (CLOUDFLARE_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY)");
  }
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
  });
  return client;
}
export const r2Bucket = () => process.env.R2_BUCKET_NAME || "ohara";
const BUCKET = r2Bucket;

type Segment = { name: string; line: number };

function segmentsOf(playlist: string): Segment[] {
  const out: Segment[] = [];
  playlist.split("\n").forEach((raw, line) => {
    const name = raw.trim();
    if (name && !name.startsWith("#")) out.push({ name, line });
  });
  return out;
}

const SEGMENT_NAME_RE = /^[A-Za-z0-9_.-]{1,200}\.ts$/;

/** Copia un poco del siguiente live pendiente. Para el cron. */
export async function archiveStep({ budgetMs = 240_000, platform = "palmstreet" } = {}) {
  const started = Date.now();
  const now = new Date();
  const row = await prisma.liveStreamRecording.findFirst({
    where: {
      platform,
      archivedAt: null,
      goneAt: null,
      archiveError: null,
      OR: [{ archiveLockUntil: null }, { archiveLockUntil: { lt: now } }],
      AND: [{ OR: [{ endedAt: { lt: new Date(now.getTime() - SETTLE_MS) } }, { endedAt: null, createdAt: { lt: new Date(now.getTime() - SETTLE_MS) } }] }],
    },
    // Primero el que caduca antes.
    orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
  });
  if (!row) return { idle: true };

  // Candado (si otra corrida lo tomó entre medio, no hace nada).
  const locked = await prisma.liveStreamRecording.updateMany({
    where: { platform, liveId: row.liveId, OR: [{ archiveLockUntil: null }, { archiveLockUntil: { lt: now } }] },
    data: { archiveLockUntil: new Date(now.getTime() + LOCK_MS) },
  });
  if (!locked.count) return { idle: true, busy: row.liveId };

  const where = { platform_liveId: { platform, liveId: row.liveId } };
  try {
    const res = await fetch(row.url, { cache: "no-store", signal: AbortSignal.timeout(SEGMENT_TIMEOUT_MS) });
    if (res.status === 404 || res.status === 403) {
      await prisma.liveStreamRecording.update({ where, data: { goneAt: new Date(), archiveError: "Palmstreet ya la borró antes del respaldo", archiveLockUntil: null } });
      return { liveId: row.liveId, gone: true };
    }
    if (!res.ok) throw new Error(`Playlist HTTP ${res.status}`);
    const playlist = await res.text();
    if (!playlist.includes("#EXT-X-ENDLIST")) {
      await prisma.liveStreamRecording.update({ where, data: { archiveLockUntil: null, checkedAt: new Date() } });
      return { liveId: row.liveId, waiting: "el video aún no está completo" };
    }
    const segments = segmentsOf(playlist);
    if (!segments.length || segments.some((s) => !SEGMENT_NAME_RE.test(s.name))) throw new Error("Playlist con segmentos inesperados");

    const key = row.archiveKey ?? `${PREFIX}/${row.liveId}-${randomBytes(8).toString("hex")}`;
    if (!row.archiveKey) await prisma.liveStreamRecording.update({ where, data: { archiveKey: key, archiveTotal: segments.length } });
    const base = row.url.slice(0, row.url.lastIndexOf("/") + 1);

    let done = Math.min(row.archivedSegments, segments.length);
    let bytes = row.archiveBytes ?? 0;
    while (done < segments.length && Date.now() - started < budgetMs) {
      const batch = segments.slice(done, done + CONCURRENCY);
      const sizes = await Promise.all(
        batch.map(async (segment) => {
          const seg = await fetch(base + segment.name, { cache: "no-store", signal: AbortSignal.timeout(SEGMENT_TIMEOUT_MS) });
          if (seg.status === 404 || seg.status === 403) throw new GoneError();
          if (!seg.ok) throw new Error(`Segmento HTTP ${seg.status}`);
          const body = Buffer.from(await seg.arrayBuffer());
          await r2().send(new PutObjectCommand({ Bucket: BUCKET(), Key: `${key}/${segment.name}`, Body: body, ContentType: "video/mp2t" }));
          return body.length;
        })
      );
      done += batch.length;
      bytes += sizes.reduce((a, b) => a + b, 0);
      await prisma.liveStreamRecording.update({
        where,
        data: { archivedSegments: done, archiveBytes: bytes, archiveTotal: segments.length, archiveLockUntil: new Date(Date.now() + LOCK_MS) },
      });
    }

    if (done >= segments.length) {
      await r2().send(
        new PutObjectCommand({ Bucket: BUCKET(), Key: `${key}/index.m3u8`, Body: playlist, ContentType: "application/vnd.apple.mpegurl" })
      );
      await prisma.liveStreamRecording.update({ where, data: { archivedAt: new Date(), archiveLockUntil: null } });
    } else {
      await prisma.liveStreamRecording.update({ where, data: { archiveLockUntil: null } });
    }
    return { liveId: row.liveId, segments: `${done}/${segments.length}`, mb: Math.round(bytes / 1e6), done: done >= segments.length };
  } catch (error) {
    if (error instanceof GoneError) {
      await prisma.liveStreamRecording.update({ where, data: { goneAt: new Date(), archiveError: "Palmstreet la borró a medio respaldo", archiveLockUntil: null } });
      return { liveId: row.liveId, gone: true };
    }
    await prisma.liveStreamRecording.update({ where, data: { archiveLockUntil: null } });
    throw error;
  }
}

class GoneError extends Error {}

// ── Reproducir el respaldo ────────────────────────────────────────────────

const secret = () => {
  const value = process.env.NEXTAUTH_SECRET;
  if (!value) throw new Error("NEXTAUTH_SECRET no configurado");
  return value;
};
const sign = (liveId: string, exp: number) => createHmac("sha256", secret()).update(`live-recording:${liveId}:${exp}`).digest("hex");

/** Ruta firmada del playlist del respaldo (vale 24 h; sirve también para ffmpeg). */
export function signedPlaybackPath(liveId: string, now = Date.now()) {
  // Redondeado a la hora: el link no cambia en cada carga (caché del navegador).
  const exp = Math.ceil(now / 3_600_000) * 3600 + PLAYBACK_TTL_S;
  return `/api/live/recording/${encodeURIComponent(liveId)}?exp=${exp}&sig=${sign(liveId, exp)}`;
}

export function verifyPlayback(liveId: string, exp: string | null, sig: string | null) {
  const expNum = Number(exp);
  if (!expNum || !sig || expNum * 1000 < Date.now()) return false;
  const expected = Buffer.from(sign(liveId, expNum));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** El playlist del respaldo con cada segmento como link prefirmado de R2. */
export async function archivedPlaylist(archiveKey: string, ttlSeconds: number) {
  const object = await r2().send(new GetObjectCommand({ Bucket: BUCKET(), Key: `${archiveKey}/index.m3u8` }));
  const playlist = (await object.Body?.transformToString()) ?? "";
  const lines = playlist.split("\n");
  const expiresIn = Math.max(60, Math.min(ttlSeconds, 7 * 86400));
  await Promise.all(
    segmentsOf(playlist).map(async (segment) => {
      lines[segment.line] = await getSignedUrl(r2(), new GetObjectCommand({ Bucket: BUCKET(), Key: `${archiveKey}/${segment.name}` }), {
        expiresIn,
      });
    })
  );
  return lines.join("\n");
}
