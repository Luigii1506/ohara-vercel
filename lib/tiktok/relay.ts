/**
 * Comentarios de TikTok → chat de Palmstreet (dueño 2026-12-24: «que las dos plataformas se lean»; eligió que escriba
 * la cuenta de la TIENDA, todos los comentarios con freno). La extensión, en la página del broadcast del Seller Hub,
 * pregunta cada ~3.5 s qué toca mandar (POST /api/live/stream/relay) y lo escribe en el chat como «🎵 @usuario: texto».
 *
 * - Sin repetir aunque haya dos pestañas o dos compus: cada comentario se APARTA con una fila `kind: "relay"`
 *   (externalId `relay:<id del comentario>`, único por plataforma) → `INSERT … ON CONFLICT DO NOTHING RETURNING`.
 *   Esa fila es también el registro de lo que se pasó (se borra a los 3 días).
 * - Freno: un mensaje cada 2/4/8 s (`relayGapSec`, lo elige el dueño; 2 por defecto); si llegaron varios, se juntan en uno («@a: hola · @b: ¿precio?») y si no
 *   caben, se quedan los más nuevos. Solo comentarios de los últimos 45 s (prenderlo a la mitad no suelta lo viejo).
 * - Nunca pasa votos ni comandos (en el chat de Palmstreet contarían como de la tienda).
 * - El eco: Palmstreet nos regresa ese mensaje como chat de la tienda; `isRelayEcho` lo saca del chat en pantalla y del
 *   chat de Studio (ya salió el original de TikTok). Muse, rankings y juegos ya ignoran a la tienda.
 */
import prisma from "@/lib/prisma";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { passesChatFilter, unifiedChatFromScenes } from "@/lib/live-overlay/unifiedChat";
import type { LiveOverlayScene } from "@/lib/live-overlay/types";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { TIKTOK } from "./liveLog";

export const RELAY_PREFIX = "🎵";
export const RELAY_KIND = "relay";
/** Cada cuánto pregunta la extensión cuando no hay freno pendiente. */
export const RELAY_POLL_MS = 1_500;
const RELAY_WINDOW_MS = 45_000;
/** Largo máximo del mensaje en el chat de Palmstreet (conservador). */
export const RELAY_MAX_CHARS = 200;
const RELAY_KEEP_MS = 3 * 86_400_000;
const SEPARATOR = "  ·  ";

/** ¿Este chat de Palmstreet es nuestro propio mensaje de TikTok de regreso? */
export function isRelayEcho(userId: string | null | undefined, text: string | null | undefined): boolean {
  if (!text || !text.startsWith(`${RELAY_PREFIX} @`)) return false;
  return !userId || userId === PALMSTREET_SELLER_ID;
}

const clean = (value: string) => value.replace(/\s+/g, " ").trim();

/** Un comentario como renglón del chat de Palmstreet. */
export function relayLine(user: string, text: string): string {
  const name = clean(user).replace(/^@+/, "").slice(0, 30) || "tiktok";
  return `@${name}: ${clean(text)}`;
}

/** Junta los renglones (en orden) en UN mensaje que quepa; si no caben todos, se quedan los más nuevos. Puro. */
export function composeRelayMessage(lines: string[], maxChars = RELAY_MAX_CHARS): string | null {
  const prefix = `${RELAY_PREFIX} `;
  const kept: string[] = [];
  let used = prefix.length;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    const cost = line.length + (kept.length ? SEPARATOR.length : 0);
    if (used + cost <= maxChars) {
      kept.unshift(line);
      used += cost;
    } else if (!kept.length) {
      kept.unshift(`${line.slice(0, maxChars - prefix.length - 1).trimEnd()}…`);
      break;
    } else break;
  }
  return kept.length ? prefix + kept.join(SEPARATOR) : null;
}

export type RelayTake = { enabled: boolean; message: string | null; waitMs: number };

async function relaySettings(): Promise<{ on: boolean; gapMs: number }> {
  const token = getLiveOverlayToken();
  if (!token) return { on: false, gapMs: 0 };
  const row = await prisma.liveOverlayState.findUnique({ where: { token }, select: { scenes: true } });
  const scenes = Array.isArray(row?.scenes) ? (row!.scenes as unknown as LiveOverlayScene[]) : [];
  const chat = unifiedChatFromScenes(scenes);
  return { on: chat.relay, gapMs: chat.relayGapSec * 1000 };
}

/**
 * Lo que la extensión debe escribir ahora en el chat de Palmstreet (o nada). `pushedUntil` = hora del último mensaje que le
 * llegó por el aviso instantáneo del worker (`/relay`): los comentarios de antes ya salieron por ahí y no se repiten.
 */
export async function takeRelayMessage(opts: { pushedUntil?: number | null } = {}): Promise<RelayTake> {
  const { on, gapMs } = await relaySettings();
  if (!on) return { enabled: false, message: null, waitMs: 30_000 };

  const last = await prisma.liveStreamEvent.findFirst({
    where: { platform: TIKTOK, kind: RELAY_KIND },
    orderBy: { id: "desc" },
    select: { createdAt: true },
  });
  const sinceLast = last ? Date.now() - last.createdAt.getTime() : Infinity;
  if (sinceLast < gapMs) return { enabled: true, message: null, waitMs: gapMs - sinceLast };

  const pushed = Number(opts.pushedUntil);
  const sinceMs = Math.max(
    Date.now() - RELAY_WINDOW_MS,
    Number.isFinite(pushed) ? Math.min(pushed, Date.now()) : 0
  );
  // Se compara con la hora de TikTok del comentario (antes de llegar al worker): lo que el aviso ya empujó queda antes.
  const since = new Date(sinceMs);
  const pending = await prisma.$queryRaw<{ id: number; username: string | null; text: string | null }[]>`
    SELECT e.id, e.username, e.text
    FROM "LiveStreamEvent" e
    WHERE e.platform = ${TIKTOK} AND e.kind = 'chat' AND e."createdAt" >= ${since}
      AND NOT EXISTS (
        SELECT 1 FROM "LiveStreamEvent" r
        WHERE r.platform = ${TIKTOK} AND r."externalId" = 'relay:' || e.id::text
      )
    ORDER BY e.id ASC
    LIMIT 40`;
  const wanted = pending.filter(
    (row) => row.text && passesChatFilter({ text: row.text }, { platforms: "both", hideNumbers: true, hideCommands: true })
  );
  if (!wanted.length) return { enabled: true, message: null, waitMs: RELAY_POLL_MS };

  // Apartar (atómico): lo que otra pestaña ya apartó no regresa.
  const ids = wanted.map((row) => row.id);
  const claimed = await prisma.$queryRaw<{ externalId: string }[]>`
    INSERT INTO "LiveStreamEvent" (platform, source, kind, "externalId", username, text, "createdAt")
    SELECT ${TIKTOK}, 'ohara', ${RELAY_KIND}, 'relay:' || e.id::text, e.username, e.text, NOW()
    FROM "LiveStreamEvent" e
    WHERE e.id = ANY(${ids}::int[])
    ON CONFLICT (platform, "externalId") DO NOTHING
    RETURNING "externalId"`;
  const mine = new Set(claimed.map((row) => Number(row.externalId.slice("relay:".length))));
  const lines = wanted.filter((row) => mine.has(row.id)).map((row) => relayLine(row.username ?? "", row.text ?? ""));

  await prisma.liveStreamEvent.deleteMany({
    where: { platform: TIKTOK, kind: RELAY_KIND, createdAt: { lt: new Date(Date.now() - RELAY_KEEP_MS) } },
  });

  return { enabled: true, message: composeRelayMessage(lines), waitMs: gapMs };
}
