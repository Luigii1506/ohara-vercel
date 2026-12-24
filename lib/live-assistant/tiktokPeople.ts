import prisma from "@/lib/prisma";
import { EVENT_SELECT, TIKTOK_PLATFORM, ago, at, dayLabel, lineForMuse, toLines } from "./chat";

/**
 * Gente de TikTok para Muse (`quien_es`, `buscar_chat`). No tienen perfil de IA ni compras (eso es de Palmstreet): solo lo
 * que escribieron, cuándo vinieron y sus regalos. Quien pidió «!olvidame» desde TikTok no sale.
 */

const clean = (name: string) => name.replace(/^@+/, "").trim();

/** El @ de TikTok con ese nombre exacto (sin importar mayúsculas), con su id si lo tiene. */
export async function findTikTokPerson(name: string): Promise<{ username: string; userId: string | null; optOut: boolean } | null> {
  const wanted = clean(name);
  if (wanted.length < 2) return null;
  const row = await prisma.liveStreamEvent.findFirst({
    where: { platform: TIKTOK_PLATFORM, kind: "chat", username: { equals: wanted, mode: "insensitive" } },
    orderBy: { id: "desc" },
    select: { username: true, userId: true },
  });
  if (!row?.username) return null;
  const viewerKey = row.userId ?? `name:${row.username.toLowerCase()}`;
  const viewer = await prisma.liveViewer.findUnique({
    where: { platform_viewerKey: { platform: TIKTOK_PLATFORM, viewerKey } },
    select: { optOut: true },
  });
  return { username: row.username, userId: row.userId, optOut: Boolean(viewer?.optOut) };
}

/** Dónde buscar sus mensajes (por id si lo tiene: así sigue aunque cambie de @). */
export const tiktokPersonWhere = (person: { username: string; userId: string | null }) =>
  person.userId ? { platform: TIKTOK_PLATFORM, userId: person.userId } : { platform: TIKTOK_PLATFORM, username: { equals: person.username, mode: "insensitive" as const } };

/** Ficha corta de alguien de TikTok, o null si no hay nadie con ese @. */
export async function tiktokPersonLines(name: string, { alsoPalmstreet = false } = {}): Promise<string[] | null> {
  const person = await findTikTokPerson(name);
  if (!person) return null;
  const head = alsoPalmstreet
    ? `## En TikTok también hay un ${at(person.username)} (puede ser otra persona: nadie los unió)`
    : `# 🎵 ${at(person.username)} (de TikTok)`;
  if (person.optOut) return [head, "Pidió que no lo recuerdes (!olvidame). No tengo nada de esa persona."];

  const where = tiktokPersonWhere(person);
  const [stats, gifts, rows] = await Promise.all([
    prisma.liveStreamEvent.aggregate({
      where: { ...where, kind: "chat" },
      _count: { _all: true },
      _min: { createdAt: true },
      _max: { createdAt: true },
    }),
    prisma.liveStreamEvent.findMany({ where: { ...where, kind: "gift" }, select: { payload: true } }),
    prisma.liveStreamEvent.findMany({ where: { ...where, kind: "chat" }, orderBy: { id: "desc" }, take: 30, select: EVENT_SELECT }),
  ]);
  const lives = await prisma.liveStreamEvent.findMany({ where: { ...where, kind: "chat" }, distinct: ["liveId"], select: { liveId: true } });
  const diamonds = gifts.reduce((sum, g) => {
    const p = (g.payload ?? {}) as { diamondCount?: number; repeatCount?: number };
    return sum + (Number(p.diamondCount) || 0) * (Number(p.repeatCount) || 1);
  }, 0);
  const now = new Date();
  const out = [head];
  const first = stats._min.createdAt;
  const last = stats._max.createdAt;
  out.push(
    `${stats._count._all} comentarios en ${lives.length} live${lives.length === 1 ? "" : "s"} de TikTok${first ? `, desde ${dayLabel(first)}` : ""}${last ? `; última vez ${ago(last, now)}` : ""}.` +
      (gifts.length ? ` Regalos: ${gifts.length}${diamonds ? ` (💎${diamonds})` : ""}.` : "")
  );
  out.push("No tiene perfil ni compras en Ohara (eso es de Palmstreet); si es la misma persona que alguien de Palmstreet, Ohara los une en Clientes.");
  const lines = toLines(rows.reverse(), new Set()).slice(-8);
  if (lines.length) out.push("", "Lo último que escribió:", ...lines.map((l) => lineForMuse(l, now)));
  return out;
}
