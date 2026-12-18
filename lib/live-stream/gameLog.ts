import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { getCurrentLiveId } from "./orderQueue";

/**
 * Resultados de los juegos del live (duelo 1vs1, break de colores, «Adivina la palabra») como `LiveStreamEvent`
 * `kind: "game"` del live en curso. El estado de cada juego vive en `LiveOverlayState` y se pisa con el siguiente:
 * esto es lo que queda para la historia (rivalidades, apuestas de Ohara chan, quién gana más).
 *
 * Solo el overlay de OBS cuenta (la vista previa `-sandbox` en producción no deja rastro). Nunca rompe el juego: si
 * falla, solo se registra en el log.
 */

export const GAME_EVENT_KIND = "game";

export type GamePlayer = { username: string; userId: string | null };

export type GameResult =
  | {
      game: "duel";
      number: number;
      /** null = empate. */
      winner: GamePlayer | null;
      players: (GamePlayer & { side: "a" | "b"; target: number | null; score: number })[];
    }
  | {
      game: "break";
      round: string;
      winners: GamePlayer[];
      seats: (GamePlayer & { color: string; count: number })[];
      packs: number;
    }
  | {
      game: "word";
      title: string;
      winner: GamePlayer | null;
      podium: (GamePlayer & { points: number; words: number })[];
      words: number;
    };

const GAME_LABEL: Record<GameResult["game"], string> = { duel: "Duelo", break: "Break de colores", word: "Adivina la palabra" };

export function describeGameResult(result: GameResult): string {
  const at = (p: GamePlayer) => `@${p.username}`;
  if (result.game === "duel") {
    const [a, b] = result.players;
    const vs = `${a ? `${at(a)} (número ${a.target ?? "?"}, sacó ${a.score})` : "?"} vs ${b ? `${at(b)} (número ${b.target ?? "?"}, sacó ${b.score})` : "?"}`;
    return `Duelo #${result.number}: ${vs} → ${result.winner ? `ganó ${at(result.winner)}` : "empate"}`;
  }
  if (result.game === "break") {
    const seats = [...result.seats].sort((x, y) => y.count - x.count).map((s) => `${at(s)} ${s.color} ${s.count}`);
    return `Break de colores (${result.packs} sobres): ${seats.join(", ")} → ${result.winners.length ? `ganó ${result.winners.map(at).join(" y ")}` : "sin ganador"}`;
  }
  const podium = result.podium.map((p, i) => `${i + 1}. ${at(p)} ${p.points} pts`);
  return `${result.title || GAME_LABEL.word} (${result.words} palabras): ${podium.join(", ") || "nadie sumó"} → ${result.winner ? `ganó ${at(result.winner)}` : "sin ganador"}`;
}

/** Guarda un resultado (idempotente por `id`). */
export async function recordGameResult(token: string | null | undefined, id: string, result: GameResult, platform = "palmstreet") {
  try {
    if (!token || token !== getLiveOverlayToken()) return;
    const liveId = await getCurrentLiveId(platform);
    if (!liveId) return;
    const winner = result.game === "break" ? result.winners[0] ?? null : result.winner;
    await prisma.liveStreamEvent.upsert({
      where: { platform_externalId: { platform, externalId: `game:${result.game}:${liveId}:${id}` } },
      create: {
        platform,
        liveId,
        source: "ohara",
        kind: GAME_EVENT_KIND,
        externalId: `game:${result.game}:${liveId}:${id}`,
        username: winner?.username ?? null,
        userId: winner?.userId ?? null,
        text: describeGameResult(result).slice(0, 500),
        payload: result as unknown as Prisma.InputJsonValue,
      },
      update: {
        username: winner?.username ?? null,
        userId: winner?.userId ?? null,
        text: describeGameResult(result).slice(0, 500),
        payload: result as unknown as Prisma.InputJsonValue,
      },
    });
  } catch (error) {
    console.error("[game-log] no se pudo guardar el resultado", error);
  }
}

/** Lee `payload` de un evento de juego (o null si no es uno válido). */
export function readGameResult(payload: unknown): GameResult | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const game = (payload as { game?: unknown }).game;
  return game === "duel" || game === "break" || game === "word" ? (payload as GameResult) : null;
}
