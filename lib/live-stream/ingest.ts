import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { parsePalmstreetFrame, parsePurchaseText } from "./palmstreet";
import {
  matchPollOption,
  normalizeVoter,
  type IngestBody,
  type LiveStreamPollOption,
  type NormalizedLiveEvent,
} from "./types";

/**
 * Ingesta de frames que manda la extensión de Chrome.
 *
 *   frames → parser de la plataforma → eventos normalizados
 *     → LiveStreamEvent (dedupe por externalId)
 *     → procesadores: cola de compras, votos de encuesta activa
 *     → LiveStreamConnection (heartbeat / espectadores)
 *
 * Los procesadores solo corren para eventos NUEVOS (si el insert chocó con el
 * unique de externalId, el evento ya se había procesado).
 */

const MAX_FRAMES_PER_BATCH = 500;
const MAX_FRAME_LENGTH = 64_000;
const MAX_TEXT = 2_000;

/** Ventana para descartar un evento "dom" que ya llegó por "ws". */
const DOM_DEDUPE_WINDOW_MS = 3 * 60_000;

export type IngestResult = {
  received: number;
  stored: number;
  orders: number;
  votes: number;
  raw: number;
};

const clip = (value: string | null | undefined, max = MAX_TEXT) =>
  value ? value.slice(0, max) : null;

function parseFrames(body: IngestBody): NormalizedLiveEvent[] {
  const frames = (body.frames ?? []).slice(0, MAX_FRAMES_PER_BATCH);
  const events: NormalizedLiveEvent[] = [];
  for (const frame of frames) {
    if (!frame || typeof frame !== "object") continue;
    if (frame.type === "ws" && typeof frame.data === "string") {
      if (frame.data.length > MAX_FRAME_LENGTH) continue;
      if (body.platform === "palmstreet") {
        for (const event of parsePalmstreetFrame(frame.data)) {
          events.push({ ...event, at: event.at ?? frame.t });
        }
      }
    } else if (frame.type === "dom" && typeof frame.text === "string") {
      // La pantalla es solo texto: no se puede distinguir un aviso real de
      // alguien que pegó "X purchased “Y”". Se guarda como pista, NUNCA crea orden.
      const purchase = parsePurchaseText(frame.text);
      events.push({
        kind: "purchase_hint",
        source: "dom",
        username: purchase?.username ?? frame.username ?? null,
        text: frame.text,
        at: frame.t,
      });
    }
  }
  return events;
}

/** ¿Ya existe un evento (de cualquier fuente) con el mismo usuario+texto reciente? */
async function isDomDuplicate(platform: string, event: NormalizedLiveEvent) {
  if (!event.text) return true;
  const since = new Date(Date.now() - DOM_DEDUPE_WINDOW_MS);
  const existing = await prisma.liveStreamEvent.findFirst({
    where: {
      platform,
      text: clip(event.text),
      username: event.username ?? undefined,
      createdAt: { gte: since },
    },
    select: { id: true },
  });
  return Boolean(existing);
}

async function activePolls(platform: string) {
  const polls = await prisma.liveStreamPoll.findMany({
    where: { platform, status: "ACTIVE" },
    select: { id: true, options: true, allowChange: true },
  });
  return polls.map((poll) => ({
    ...poll,
    options: (Array.isArray(poll.options) ? poll.options : []) as LiveStreamPollOption[],
  }));
}

export async function ingestLiveStreamBatch(body: IngestBody): Promise<IngestResult> {
  const platform = body.platform;
  const liveId = body.liveId ? String(body.liveId).slice(0, 120) : null;
  const events = parseFrames(body);
  const result: IngestResult = { received: events.length, stored: 0, orders: 0, votes: 0, raw: 0 };

  let viewerCount: number | null = null;
  let polls: Awaited<ReturnType<typeof activePolls>> | null = null;

  for (const event of events) {
    if (typeof event.viewerCount === "number") viewerCount = event.viewerCount;
    if (event.ephemeral) continue;
    if (event.source === "dom" && (await isDomDuplicate(platform, event))) continue;

    let stored;
    try {
      stored = await prisma.liveStreamEvent.create({
        data: {
          platform,
          liveId,
          source: event.source,
          kind: event.kind,
          externalId: event.externalId ? `${event.source}:${event.externalId}`.slice(0, 200) : null,
          username: clip(event.username, 120),
          userId: clip(event.userId, 120),
          avatarUrl: clip(event.avatarUrl, 1000),
          text: clip(event.text),
          payload:
            event.payload === undefined
              ? Prisma.JsonNull
              : (event.payload as Prisma.InputJsonValue),
          createdAt: event.at ? new Date(Math.min(event.at, Date.now())) : undefined,
        },
      });
    } catch (error) {
      // Duplicado (mismo externalId) → ya procesado antes.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") continue;
      throw error;
    }
    result.stored += 1;
    if (event.kind === "raw") result.raw += 1;

    // ── Procesador: cola de compras ─────────────────────────────────────────
    if (event.kind === "purchase" && event.purchase) {
      await prisma.liveStreamOrder.create({
        data: {
          platform,
          liveId,
          eventId: stored.id,
          username: clip(event.username, 120) ?? "(desconocido)",
          userId: clip(event.userId, 120),
          avatarUrl: clip(event.avatarUrl, 1000),
          productName: clip(event.purchase.productName, 300) ?? "(producto)",
          quantity: event.purchase.quantity,
          externalOrderId: clip(event.purchase.orderId, 120),
          productId: clip(event.purchase.productId, 120),
          priceCents: event.purchase.priceCents ?? null,
          currency: clip(event.purchase.currency, 10),
          firstPurchase: event.purchase.firstPurchase ?? null,
        },
      }).then(
        () => (result.orders += 1),
        (error) => {
          // Misma orden ya registrada (order_id repetido) → ignorar.
          if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
        }
      );
    }

    // ── Procesador: votos de encuestas activas ──────────────────────────────
    if (event.kind === "chat" && event.text && event.username) {
      polls ??= await activePolls(platform);
      for (const poll of polls) {
        const option = matchPollOption(poll.options, event.text);
        if (!option) continue;
        const voter = normalizeVoter(event.username);
        const data = {
          username: event.username,
          userId: event.userId ?? null,
          optionKey: option.key,
          text: clip(event.text, 300),
          eventId: stored.id,
        };
        if (poll.allowChange) {
          await prisma.liveStreamPollVote.upsert({
            where: { pollId_voter: { pollId: poll.id, voter } },
            create: { pollId: poll.id, voter, ...data },
            update: data,
          });
        } else {
          await prisma.liveStreamPollVote
            .create({ data: { pollId: poll.id, voter, ...data } })
            .catch((error) => {
              if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) {
                throw error;
              }
            });
        }
        result.votes += 1;
      }
    }
  }

  await prisma.liveStreamConnection.upsert({
    where: { platform },
    create: {
      platform,
      liveId,
      viewerCount,
      extVersion: body.extVersion?.slice(0, 40) ?? null,
      stats: (body.stats ?? undefined) as Prisma.InputJsonValue | undefined,
      lastSeenAt: new Date(),
    },
    update: {
      liveId: liveId ?? undefined,
      ...(viewerCount !== null ? { viewerCount } : {}),
      extVersion: body.extVersion?.slice(0, 40) ?? undefined,
      stats: (body.stats ?? undefined) as Prisma.InputJsonValue | undefined,
      lastSeenAt: new Date(),
    },
  });

  return result;
}
