import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import type { LiveStreamPollOption } from "./types";

/**
 * Votos de encuestas: los usan el chat de Palmstreet (ingest.ts) y el de TikTok (lib/tiktok/chatGames.ts). Las encuestas
 * se crean con la plataforma del live de Palmstreet; los votos de TikTok entran a esas mismas con votante `tt:<usuario>`
 * (nunca se juntan con alguien de Palmstreet que se llame igual).
 */

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

export async function activePolls(platform: string) {
  // Las vencidas por temporizador ya no aceptan votos (aunque nadie las haya
  // cerrado todavía: el cierre es perezoso, al leer).
  const polls = await prisma.liveStreamPoll.findMany({
    where: { platform, status: "ACTIVE", OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] },
    select: { id: true, options: true, allowChange: true },
  });
  return polls.map((poll) => ({
    ...poll,
    options: (Array.isArray(poll.options) ? poll.options : []) as LiveStreamPollOption[],
  }));
}

/** Registra un voto. Tolera la carrera de dos lotes con el mismo votante. */
export async function recordVote(
  poll: { id: number; allowChange: boolean },
  voter: string,
  data: {
    username: string;
    userId: string | null;
    avatarUrl: string | null;
    optionKey: string;
    text: string | null;
    eventId: number | null;
  }
) {
  if (!poll.allowChange) {
    try {
      await prisma.liveStreamPollVote.create({ data: { pollId: poll.id, voter, ...data } });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error; // ya había votado: cuenta el primero
    }
    return;
  }
  const where = { pollId_voter: { pollId: poll.id, voter } };
  try {
    await prisma.liveStreamPollVote.upsert({ where, create: { pollId: poll.id, voter, ...data }, update: data });
  } catch (error) {
    // Dos upserts simultáneos pueden chocar en el create: el otro ya creó la fila.
    if (!isUniqueViolation(error)) throw error;
    await prisma.liveStreamPollVote.update({ where, data });
  }
}
