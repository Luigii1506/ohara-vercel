import prisma from "@/lib/prisma";
import {
  LIVE_OVERLAY_POLL_MAX_RECENT,
  type LiveOverlayPoll,
  type LiveOverlayPollOption,
} from "@/lib/live-overlay/types";
import type { LiveStreamPollOption } from "./types";

/**
 * Encuestas del chat ↔ overlay del stream.
 *
 * - Fuente de verdad: LiveStreamPoll / LiveStreamPollVote. El overlay NO
 *   guarda la encuesta en su fila: getLiveOverlayState le pega la foto que
 *   arma getOverlayPoll() al leer.
 * - Temporizador sin cron: cualquier lectura (overlay, panel, ingesta) cierra
 *   las encuestas vencidas con settleExpiredPolls() — idempotente.
 * - Al cerrarse, la encuesta sigue en pantalla REVEAL_MS (revelación del
 *   ganador) y luego se oculta sola (overlayUntil).
 */

/** Cuánto se queda el ganador en pantalla al cerrar. */
export const POLL_REVEAL_MS = 12_000;

export const POLL_DURATIONS_SEC = [30, 60, 120, 300] as const;
export const POLL_MAX_DURATION_SEC = 30 * 60;

export const pollOptionsOf = (raw: unknown) =>
  (Array.isArray(raw) ? raw : []) as LiveStreamPollOption[];

/** Cierra las encuestas cuyo temporizador ya venció. Devuelve cuántas. */
export async function settleExpiredPolls(now = new Date()): Promise<number> {
  const expired = await prisma.liveStreamPoll.findMany({
    where: { status: "ACTIVE", endsAt: { lte: now } },
    select: { id: true },
  });
  let closed = 0;
  for (const poll of expired) {
    // Condicional: si dos lecturas llegan juntas, solo una la cierra.
    const { count } = await prisma.liveStreamPoll.updateMany({
      where: { id: poll.id, status: "ACTIVE" },
      data: {
        status: "CLOSED",
        closedAt: now,
        overlayUntil: new Date(now.getTime() + POLL_REVEAL_MS),
        version: { increment: 1 },
      },
    });
    closed += count;
  }
  return closed;
}

/** Marca encuestas como cambiadas (votos nuevos) para el overlay. */
export async function bumpPolls(ids: number[]) {
  if (!ids.length) return;
  await prisma.liveStreamPoll.updateMany({
    where: { id: { in: ids } },
    data: { version: { increment: 1 } },
  });
}

/** Porcentajes enteros que suman 100 (método del mayor residuo). */
function percentages(counts: number[]): number[] {
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (!total) return counts.map(() => 0);
  const exact = counts.map((n) => (n * 100) / total);
  const floors = exact.map(Math.floor);
  let left = 100 - floors.reduce((sum, n) => sum + n, 0);
  const order = exact
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest);
  for (const { index } of order) {
    if (left <= 0) break;
    floors[index] += 1;
    left -= 1;
  }
  return floors;
}

const firstEmoji = (option: LiveStreamPollOption) => option.emojis?.[0] ?? null;

/** Foto de la encuesta que debe verse en el overlay (o null). */
export async function getOverlayPoll(): Promise<LiveOverlayPoll | null> {
  const now = new Date();
  await settleExpiredPolls(now);
  const poll = await prisma.liveStreamPoll.findFirst({
    where: {
      showOnOverlay: true,
      OR: [{ status: "ACTIVE" }, { overlayUntil: null }, { overlayUntil: { gt: now } }],
    },
    orderBy: { updatedAt: "desc" },
  });
  if (!poll) return null;

  const [grouped, recent] = await Promise.all([
    prisma.liveStreamPollVote.groupBy({
      by: ["optionKey"],
      where: { pollId: poll.id },
      _count: { _all: true },
    }),
    prisma.liveStreamPollVote.findMany({
      where: { pollId: poll.id },
      orderBy: { updatedAt: "desc" },
      take: LIVE_OVERLAY_POLL_MAX_RECENT,
      select: { username: true, avatarUrl: true, optionKey: true, updatedAt: true },
    }),
  ]);

  const definitions = pollOptionsOf(poll.options);
  const counts = definitions.map(
    (option) => grouped.find((row) => row.optionKey === option.key)?._count._all ?? 0
  );
  const pcts = percentages(counts);
  const total = counts.reduce((sum, n) => sum + n, 0);
  const options: LiveOverlayPollOption[] = definitions.map((option, index) => ({
    key: option.key,
    label: option.label,
    emoji: firstEmoji(option),
    votes: counts[index],
    pct: pcts[index],
  }));
  const max = Math.max(0, ...counts);
  const closed = poll.status === "CLOSED";

  return {
    id: poll.id,
    question: poll.question,
    status: closed ? "CLOSED" : "ACTIVE",
    options,
    total,
    endsAt: !closed && poll.endsAt ? poll.endsAt.toISOString() : null,
    durationSec: poll.durationSec,
    closedAt: poll.closedAt ? poll.closedAt.toISOString() : null,
    winnerKeys: closed && max > 0 ? options.filter((option) => option.votes === max).map((option) => option.key) : [],
    recent: recent.map((vote) => ({
      username: vote.username,
      avatarUrl: vote.avatarUrl,
      optionKey: vote.optionKey,
      at: vote.updatedAt.toISOString(),
    })),
    position: poll.overlayPosition === "bottom" ? "bottom" : "top",
    hideAt: closed && poll.overlayUntil ? poll.overlayUntil.toISOString() : null,
    version: poll.version,
    updatedAt: poll.updatedAt.toISOString(),
  };
}
