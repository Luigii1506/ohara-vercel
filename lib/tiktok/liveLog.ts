/**
 * Registro de los lives de TikTok (dueño 2026-12-24: «guardar todos los comentarios de TikTok» y distinguir en la base y
 * en las vistas qué es de TikTok y qué de Palmstreet). El worker (cloudflare-live, Eulerstream) manda cada evento a
 * /api/live-overlay/tiktok-event; aquí se guarda ANTES de pintar el overlay, en las MISMAS tablas que Palmstreet con
 * `platform: "tiktok"`: LiveStreamLive (liveId = roomId de TikTok) y LiveStreamEvent (externalId = msgId).
 * Todo lo de Palmstreet filtra `platform: "palmstreet"`, así que no se mezcla.
 */
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";

/** Lo que el worker agrega a cada evento (worker nuevo; el viejo no lo manda). */
export type TikTokEventMeta = {
  roomId?: string | number | null;
  msgId?: string | number | null;
  userId?: string | number | null;
  nickname?: string | null;
  /** ms epoch de TikTok (createTime). */
  at?: number | string | null;
  /** @ de la cuenta que transmite. */
  streamer?: string | null;
};

export type TikTokLoggedEvent = TikTokEventMeta & {
  type: string;
  user?: string;
  userAvatar?: string;
  text?: string;
  giftName?: string;
  giftId?: string | number;
  diamondCount?: number;
  repeatCount?: number;
  total?: number;
  count?: number;
  state?: "live" | "ended";
  title?: string;
  webcastType?: string;
  data?: unknown;
};

export const TIKTOK = "tiktok";

/** Stats del live de TikTok (LiveStreamLive.stats). */
export type TikTokLiveStats = { streamer?: string | null; title?: string | null; viewerPeak?: number; likeTotal?: number };

/** Sin nada en este tiempo, el live cuenta como terminado (y otro evento sin roomId abre uno nuevo). */
export const TIKTOK_LIVE_IDLE_MS = 20 * 60_000;
const TOUCH_EVERY_MS = 30_000;
const MAX_PAYLOAD_CHARS = 12_000;

const clean = (value: unknown, max = 500) => {
  const text = value == null ? "" : String(value).trim();
  return text ? text.slice(0, max) : null;
};

const idOf = (value: unknown) => {
  const text = clean(value, 80);
  return text && text !== "0" ? text : null;
};

function eventDate(at: unknown) {
  const ms = Number(at);
  if (!Number.isFinite(ms) || ms <= 0) return new Date();
  const date = new Date(ms < 1e12 ? ms * 1000 : ms);
  return Math.abs(date.getTime() - Date.now()) < 24 * 3600_000 ? date : new Date();
}

/** JSON acotado: un mensaje crudo enorme no debe llenar la base. */
function boundedJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined) return undefined;
  try {
    const text = JSON.stringify(value);
    if (!text) return undefined;
    if (text.length <= MAX_PAYLOAD_CHARS) return JSON.parse(text) as Prisma.InputJsonValue;
    return { truncated: true, preview: text.slice(0, MAX_PAYLOAD_CHARS) };
  } catch {
    return undefined;
  }
}

// Por instancia: cada cuánto se toca TikTokLive (no un UPDATE por comentario).
const touched = new Map<string, number>();

/** roomId del evento; el worker viejo no lo manda → el live abierto más reciente o uno nuevo «sin-id». */
async function resolveRoomId(event: TikTokLoggedEvent): Promise<string> {
  const roomId = idOf(event.roomId);
  if (roomId) return roomId;
  const open = await prisma.liveStreamLive.findFirst({
    where: { platform: TIKTOK, endedAt: null, lastSeenAt: { gte: new Date(Date.now() - TIKTOK_LIVE_IDLE_MS) } },
    orderBy: { lastSeenAt: "desc" },
    select: { liveId: true },
  });
  return open?.liveId ?? `sin-id-${Date.now()}`;
}

const statsOf = (value: Prisma.JsonValue | null): TikTokLiveStats =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as TikTokLiveStats) : {};

/** Crea el live la primera vez que se ve y lo mantiene «vivo». Regresa si es nuevo. */
async function touchLive(roomId: string, event: TikTokLoggedEvent, now: Date): Promise<boolean> {
  const last = touched.get(roomId) ?? 0;
  if (event.type !== "session" && Date.now() - last < TOUCH_EVERY_MS) return false;
  touched.set(roomId, Date.now());
  const streamer = clean(event.streamer, 80)?.replace(/^@/, "") ?? null;
  const title = clean(event.title, 200);
  const key = { platform_liveId: { platform: TIKTOK, liveId: roomId } };
  const existing = await prisma.liveStreamLive.findUnique({ where: key, select: { stats: true } });
  if (!existing) {
    try {
      await prisma.liveStreamLive.create({
        data: {
          platform: TIKTOK,
          liveId: roomId,
          firstSeenAt: now,
          lastSeenAt: now,
          lastFrameAt: now,
          stats: { streamer, title } satisfies TikTokLiveStats,
        },
      });
      return true;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    }
  }
  const stats = statsOf(existing?.stats ?? null);
  await prisma.liveStreamLive.update({
    where: key,
    data: {
      lastSeenAt: now,
      lastFrameAt: now,
      // Si siguen llegando cosas después del aviso de fin, el live sigue.
      ...(event.type === "session" && event.state === "ended" ? {} : { endedAt: null }),
      ...((streamer && streamer !== stats.streamer) || (title && title !== stats.title)
        ? { stats: { ...stats, ...(streamer ? { streamer } : {}), ...(title ? { title } : {}) } }
        : {}),
    },
  });
  return false;
}

const LOGGED_KINDS: Record<string, string> = {
  chat: "chat",
  gift: "gift",
  follow: "follow",
  share: "share",
  join: "join",
  shop: "shop",
  raw: "raw",
};

/**
 * Guarda el evento. `newLive` = es la primera vez que se ve ese live (el overlay arranca su ranking en cero).
 * Nunca debe tumbar el overlay: quien llama atrapa el error.
 */
export type RecordedTikTokEvent = {
  roomId: string;
  newLive: boolean;
  /** Fila guardada (para votos); null si no se guardó o ya estaba. */
  eventId?: number | null;
  /** Ya estaba guardado (reintento del worker): no se vuelve a procesar. */
  duplicate?: boolean;
};

export async function recordTikTokEvent(event: TikTokLoggedEvent): Promise<RecordedTikTokEvent> {
  const now = new Date();
  const roomId = await resolveRoomId(event);
  const newLive = await touchLive(roomId, event, now);

  if (event.type === "session") {
    if (event.state === "ended") {
      await prisma.liveStreamLive.updateMany({ where: { platform: TIKTOK, liveId: roomId, endedAt: null }, data: { endedAt: now } });
      touched.delete(roomId);
    }
    return { roomId, newLive };
  }

  if (event.type === "viewerCount") {
    const count = Math.max(0, Math.round(Number(event.count) || 0));
    await prisma.$executeRaw`
      UPDATE "LiveStreamLive" SET "viewerCount" = ${count},
        stats = jsonb_set(COALESCE(stats, '{}'::jsonb), '{viewerPeak}',
          to_jsonb(GREATEST(COALESCE((stats->>'viewerPeak')::int, 0), ${count}::int)))
      WHERE platform = ${TIKTOK} AND "liveId" = ${roomId}`;
    return { roomId, newLive };
  }

  if (event.type === "like") {
    const total = Math.max(0, Math.round(Number(event.total) || 0));
    if (total > 0) {
      await prisma.$executeRaw`
        UPDATE "LiveStreamLive" SET
          stats = jsonb_set(COALESCE(stats, '{}'::jsonb), '{likeTotal}',
            to_jsonb(GREATEST(COALESCE((stats->>'likeTotal')::int, 0), ${total}::int)))
        WHERE platform = ${TIKTOK} AND "liveId" = ${roomId}`;
    }
    return { roomId, newLive };
  }

  const kind = LOGGED_KINDS[event.type];
  if (!kind) return { roomId, newLive };
  // Comentario vacío (TikTok lo manda cuando lo moderan): nada que guardar.
  if (kind === "chat" && !clean(event.text)) return { roomId, newLive };

  const nickname = clean(event.nickname, 120);
  const payload =
    kind === "gift"
      ? boundedJson({
          nickname,
          giftName: clean(event.giftName, 120),
          giftId: idOf(event.giftId),
          diamondCount: Number(event.diamondCount) || 0,
          repeatCount: Number(event.repeatCount) || 1,
        })
      : kind === "shop" || kind === "raw"
        ? boundedJson({ nickname, webcastType: clean(event.webcastType, 120), data: event.data })
        : nickname
          ? { nickname }
          : undefined;

  try {
    const row = await prisma.liveStreamEvent.create({
      select: { id: true },
      data: {
        platform: TIKTOK,
        liveId: roomId,
        source: "euler",
        kind,
        externalId: idOf(event.msgId),
        userId: idOf(event.userId),
        username: clean(event.user, 80)?.replace(/^@/, "") ?? null,
        avatarUrl: clean(event.userAvatar, 1000),
        text: kind === "chat" ? clean(event.text, 2000) : null,
        payload,
        createdAt: eventDate(event.at),
      },
    });
    return { roomId, newLive, eventId: row.id };
  } catch (error) {
    // Mismo mensaje dos veces (reintento del worker): ya está guardado.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    return { roomId, newLive, eventId: null, duplicate: true };
  }
}
