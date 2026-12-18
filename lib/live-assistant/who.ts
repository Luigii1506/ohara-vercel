import type { LiveViewer } from "@prisma/client";
import prisma from "@/lib/prisma";
import { siblingKeys, viewerKeyOfIdentity } from "@/lib/customers";
import { ASSISTANT_PLATFORM } from "./types";

/** Quién es quién en el chat: búsqueda por nombre (como se oye por voz) y todas las cuentas de una persona. */

const P = ASSISTANT_PLATFORM;

export const squash = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

export function similarity(a: string, b: string) {
  if (!a || !b) return 0;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1)
    for (let j = 1; j <= b.length; j += 1)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return 1 - dp[a.length][b.length] / Math.max(a.length, b.length);
}

/** Busca a alguien por nombre tal como lo dijo Ohara por voz ("no soy yo" → nosoyyo). */
export async function matchViewers(name: string, limit = 3) {
  const q = squash(name);
  if (!q) return [];
  // Solo columnas livianas para el matching (sin traer 3000 blobs JSON de profile); luego jala las top N filas completas.
  const candidates = await prisma.liveViewer.findMany({
    where: { platform: P },
    orderBy: { lastSeenAt: "desc" },
    take: 3000,
    select: { id: true, username: true, aliases: true, messageCount: true },
  });
  const top = candidates
    .map((v) => {
      const names = [v.username, ...v.aliases].map(squash);
      const score = Math.max(
        ...names.map((n) => (n === q ? 1 : n.startsWith(q) || q.startsWith(n) ? 0.9 : n.includes(q) ? 0.8 : similarity(n, q)))
      );
      return { id: v.id, score: score + Math.min(v.messageCount, 500) / 50000 };
    })
    .filter((m) => m.score >= 0.6)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  if (!top.length) return [];
  const full = await prisma.liveViewer.findMany({ where: { id: { in: top.map((m) => m.id) } } });
  const byId = new Map(full.map((v) => [v.id, v]));
  return top
    .map((m) => ({ viewer: byId.get(m.id)!, score: m.score }))
    .filter((m) => Boolean(m.viewer));
}


export type Who = { userIds: string[]; names: string[]; viewerKeys: string[] };

/** Todas las cuentas de Palmstreet de la persona (las unidas a mano en Clientes incluidas). */
export async function whoOf(viewer: LiveViewer): Promise<Who> {
  const self = `ps:${viewer.viewerKey}`;
  const siblings = (await siblingKeys([self]).catch(() => new Map<string, string[]>())).get(self) ?? [self];
  const viewerKeys = Array.from(new Set([viewer.viewerKey, ...siblings.map(viewerKeyOfIdentity).filter((k): k is string => Boolean(k))]));
  const others = viewerKeys.filter((k) => k !== viewer.viewerKey);
  const otherViewers = others.length
    ? await prisma.liveViewer.findMany({ where: { platform: P, viewerKey: { in: others } }, select: { username: true, aliases: true, userId: true } })
    : [];
  const userIds = new Set<string>();
  const names = new Set<string>();
  for (const v of [viewer, ...otherViewers]) {
    if (v.userId) userIds.add(v.userId);
    for (const n of [v.username, ...v.aliases]) if (n) names.add(n.replace(/^@+/, "").toLowerCase());
  }
  for (const k of viewerKeys) {
    if (k.startsWith("name:")) names.add(k.slice(5));
    else userIds.add(k);
  }
  return { userIds: Array.from(userIds), names: Array.from(names), viewerKeys };
}

/** Filtro «es esta persona» (sirve para órdenes y eventos: los dos tienen userId + username). */
export const personFilter = (who: Who) => [
  ...(who.userIds.length ? [{ userId: { in: who.userIds } }] : []),
  ...(who.names.length ? [{ username: { in: who.names, mode: "insensitive" as const } }] : []),
];


/** Llaves de persona como en SQL: `coalesce("userId", 'name:' || lower(username))`. */
export const whoKeys = (who: Who) => Array.from(new Set([...who.userIds, ...who.names.map((n) => `name:${n}`)]));

/** ¿Este jugador/comprador es la persona? */
export const isWho = (who: Who, p: { userId?: string | null; username?: string | null }) =>
  Boolean((p.userId && who.userIds.includes(p.userId)) || (p.username && who.names.includes(p.username.replace(/^@+/, "").toLowerCase())));
