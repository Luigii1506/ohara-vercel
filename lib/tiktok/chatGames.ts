import { activePolls, recordVote } from "@/lib/live-stream/pollVotes";
import { bumpPolls } from "@/lib/live-stream/polls";
import { matchPollOption, normalizeVoter } from "@/lib/live-stream/types";
import { applyWordGuesses } from "@/lib/live-stream/wordGame";
import { parsePrivacyCommand, setViewerOptOut } from "@/lib/live-assistant/viewers";
import { DEFAULT_TIKTOK_USERNAME } from "./defaultAccount";

/**
 * El chat de TikTok también juega (dueño 2026-12-24: «que los votos de TikTok cuenten para las encuestas y los juegos»):
 * cada comentario vota en la encuesta activa (la misma que la de Palmstreet) y puede atinar en «Adivina la palabra».
 *
 * Para no juntar a dos personas distintas que se llaman igual en las dos plataformas, todo lo de TikTok va con `tt:`
 * (votante `tt:<usuario>`, jugador `tt:<id>`). La cuenta que transmite no vota ni juega. El duelo no entra aquí: sus
 * peleadores son compradores de la fila, así que llega con las compras de TikTok.
 *
 * También «!olvidame» / «!recuerdame» (Muse lee el chat de TikTok): se guarda en LiveViewer con plataforma "tiktok".
 */

/** Prefijo de lo que viene de TikTok en votantes y jugadores. */
export const TIKTOK_KEY_PREFIX = "tt:";

export type TikTokChatInput = {
  user: string;
  userId?: string | number | null;
  avatar?: string | null;
  text: string;
  /** Fila de LiveStreamEvent (para el voto). */
  eventId?: number | null;
  /** @ de la cuenta que transmite (no juega). */
  streamer?: string | null;
};

const handle = (value: string | null | undefined) => String(value ?? "").replace(/^@+/, "").trim().toLowerCase();

/** Lo hace el comentario; regresa si cambió algo que el overlay debe ver. */
export async function applyTikTokChat(token: string, input: TikTokChatInput): Promise<boolean> {
  const user = handle(input.user);
  const text = String(input.text ?? "").trim();
  if (!user || !text) return false;
  if (user === handle(input.streamer) || user === handle(DEFAULT_TIKTOK_USERNAME)) return false;
  const userId = input.userId != null && String(input.userId).trim() ? String(input.userId).trim() : null;
  const avatarUrl = input.avatar && /^https:\/\//.test(input.avatar) ? input.avatar.slice(0, 1000) : null;
  let changed = false;

  // Privacidad del asistente: quien escribe «!olvidame» en TikTok tampoco sale en Muse.
  const optOut = parsePrivacyCommand(text);
  if (optOut !== null) {
    await setViewerOptOut("tiktok", { userId, username: user }, optOut).catch((error) => {
      console.error("[tiktok-chat] !olvidame falló", String(error));
    });
    return false;
  }

  // Encuestas (las de Palmstreet: una sola encuesta para las dos audiencias).
  let voted = false;
  try {
    const polls = await activePolls("palmstreet");
    const votedIds: number[] = [];
    for (const poll of polls) {
      const option = matchPollOption(poll.options, text);
      if (!option) continue;
      await recordVote(poll, `${TIKTOK_KEY_PREFIX}${normalizeVoter(user)}`, {
        username: user,
        userId,
        avatarUrl,
        optionKey: option.key,
        text: text.slice(0, 300),
        eventId: input.eventId ?? null,
      });
      votedIds.push(poll.id);
    }
    if (votedIds.length) {
      voted = true;
      await bumpPolls(votedIds);
      changed = true;
    }
  } catch (error) {
    console.error("[tiktok-chat] voto falló", String(error));
  }

  // «Adivina la palabra» (un voto como «1» nunca es una respuesta: las respuestas son de 4+ letras).
  if (!voted) {
    try {
      const who = `${TIKTOK_KEY_PREFIX}${userId ?? user}`;
      if (await applyWordGuesses(token, [{ userId: who, username: user, avatarUrl, text }])) changed = true;
    } catch (error) {
      console.error("[tiktok-chat] palabra falló", String(error));
    }
  }
  return changed;
}
