import { activePolls, recordVote } from "@/lib/live-stream/pollVotes";
import { bumpPolls } from "@/lib/live-stream/polls";
import { matchPollOption, normalizeVoter } from "@/lib/live-stream/types";
import { applyWordGuesses } from "@/lib/live-stream/wordGame";
import { parsePrivacyCommand, setViewerOptOut } from "@/lib/live-assistant/viewers";
import { parseDebtCommand } from "@/lib/debts/command";
import { saveDebtFromChat } from "@/lib/debts";
import { isGiveawayCommand } from "@/lib/giveaway/rules";
import { enterGiveaway } from "@/lib/giveaway";
import { checkIn } from "@/lib/chests/torneo";
import { isTorneoCommand } from "@/lib/chests/torneo/bracket";
import { DEFAULT_TIKTOK_USERNAME } from "./defaultAccount";

/**
 * El chat de TikTok también juega (dueño 2026-12-24: «que los votos de TikTok cuenten para las encuestas y los juegos»):
 * cada comentario vota en la encuesta activa (la misma que la de Palmstreet) y puede atinar en «Adivina la palabra».
 *
 * Para no juntar a dos personas distintas que se llaman igual en las dos plataformas, todo lo de TikTok va con `tt:`
 * (votante `tt:<usuario>`, jugador `tt:<id>`). La cuenta que transmite no vota ni juega. El duelo no entra aquí: sus
 * peleadores son compradores de la fila, así que llega con las compras de TikTok.
 *
 * «!debo una caja» queda como deuda de su cuenta de TikTok (lib/debts), igual que en Palmstreet.
 *
 * «!ficha» entra al giveaway de fichas (lib/giveaway) si esa persona ya tiene unidas su cuenta de TikTok, la de Palmstreet y la de Ohara.
 *
 * «!torneo» confirma que está para el torneo del que se está pasando lista (lib/chests/torneo).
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
  /** Live donde se escribió (para la deuda). */
  liveId?: string | null;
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

  // «!debo …»: su deuda. Necesita el id de TikTok, que es como se reconoce a la persona en Clientes.
  const debt = parseDebtCommand(text);
  if (debt) {
    try {
      if (!userId) throw new Error(`@${user} llegó sin id de TikTok`);
      await saveDebtFromChat({ identityKey: `${TIKTOK_KEY_PREFIX}${userId}`, username: user, avatarUrl }, debt, {
        eventId: input.eventId ?? null,
        liveId: input.liveId ?? null,
      });
    } catch (error) {
      console.error("[tiktok-chat] !debo falló", String(error));
    }
    return false;
  }

  if (isGiveawayCommand(text)) {
    if (!userId) return false;
    return enterGiveaway({ identityKey: `${TIKTOK_KEY_PREFIX}${userId}`, username: user, avatarUrl }, new Date()).catch((error) => {
      console.error("[tiktok-chat] !ficha falló", String(error));
      return false;
    });
  }

  if (isTorneoCommand(text)) {
    if (!userId) return false;
    return checkIn({ identityKey: `${TIKTOK_KEY_PREFIX}${userId}`, username: user, avatarUrl }, new Date()).catch((error) => {
      console.error("[tiktok-chat] !torneo falló", String(error));
      return false;
    });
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
