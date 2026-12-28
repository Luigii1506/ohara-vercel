import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { handTypedOnly } from "./handTyped";
import { foldName, nameRank } from "./names";

/**
 * Buscar a CUALQUIER persona por su nombre, directo en la base con cada letra (etiqueta del live, fichas y mesas de los juegos, Berries,
 * «Vendida a…»). Encuentra por el @ de hoy, por los que tuvo antes, por el nombre de su ficha o de su cuenta web, y también a quien solo
 * ha entrado al live (todavía sin ficha: `customerId` null; se crea al elegirlo, POST /api/admin/customers).
 */
export type FoundPerson = {
  /** Su cuenta (`ps:<userId>`, `u:`, `tt:`…). Si la persona tiene varias, la que coincidió. */
  key: string;
  customerId: number | null;
  /** Cómo se llama hoy. */
  name: string;
  /** Un nombre que tuvo antes. */
  was: string | null;
  /** El nombre de su ficha o de su cuenta web, si es otro. */
  aka: string | null;
  avatarUrl: string | null;
  messages: number;
  lastSeenAt: string | null;
};

const LIMIT = 20;
const VISITORS = 60;

export async function searchPeople(raw: string): Promise<FoundPerson[]> {
  const q = foldName(raw.slice(0, 60));
  if (q.length < 2) return [];
  // Lo mismo que foldName, en SQL.
  const plain = /^[a-z0-9]+$/.test(q);
  const has = (col: Prisma.Sql) =>
    plain
      ? Prisma.sql`position(${q} in regexp_replace(translate(lower(${col}), 'áéíóúüñàèìòùâêîôûäëïöç', 'aeiouunaeiouaeiouaeioc'), '[^a-z0-9]', '', 'g')) > 0`
      : Prisma.sql`position(${q} in lower(${col})) > 0`;

  const hits = await prisma.$queryRaw<{ key: string; names: string[]; at: Date | null }[]>`
    SELECT h.key, array_agg(DISTINCT h.name) AS names, max(h.at) AS at FROM (
      SELECT i.key, i.label AS name, NULL::timestamp AS at FROM "CustomerIdentity" i WHERE ${has(Prisma.sql`i.label`)}
      UNION ALL
      SELECT i.key, c.name, NULL FROM "Customer" c JOIN "CustomerIdentity" i ON i."customerId" = c.id
        WHERE c."mergedIntoId" IS NULL AND ${has(Prisma.sql`c.name`)}
      UNION ALL
      SELECT 'ps:' || v."viewerKey", n, v."lastSeenAt" FROM "LiveViewer" v, unnest(v.aliases || v.username) n
        WHERE v.platform = 'palmstreet' AND ${has(Prisma.sql`n`)}
      UNION ALL
      SELECT 'ps:' || e."userId", e.username, max(e."createdAt") FROM "LiveStreamEvent" e
        WHERE e.platform = 'palmstreet' AND e."userId" IS NOT NULL AND e.username IS NOT NULL
          AND (e."liveId" IS NULL OR e."liveId" <> ${LIVE_SANDBOX_LIVE_ID})
          AND (e.kind IN ('join', 'purchase') OR (e.kind = 'chat' AND e."createdAt" > now() - interval '1 day'))
          AND ${has(Prisma.sql`e.username`)}
        GROUP BY 1, 2
    ) h WHERE h.key <> ${`ps:${PALMSTREET_SELLER_ID}`} GROUP BY h.key
  `;
  if (!hits.length) return [];

  const owners = await prisma.customerIdentity.findMany({ where: { key: { in: hits.map((h) => h.key) } }, select: { key: true, customerId: true } });
  const ownerOf = new Map(owners.map((row) => [row.key, row.customerId]));
  const customers = await prisma.customer.findMany({
    where: { id: { in: Array.from(new Set(owners.map((row) => row.customerId))) } },
    select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true }, orderBy: { id: "asc" } } },
  });
  // Quien solo ha entrado: los que mejor coinciden, y entre iguales los más recientes.
  const best = (names: string[]) => Math.min(...names.map((n) => nameRank(n, q) ?? 9));
  const visitors = hits
    .filter((h) => !ownerOf.has(h.key) && h.key.startsWith("ps:"))
    .sort((a, b) => best(a.names) - best(b.names) || (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0))
    .slice(0, VISITORS);
  const viewerKeys = [
    ...customers.flatMap((c) => c.identities.filter((i) => i.key.startsWith("ps:")).map((i) => i.key.slice(3))),
    ...visitors.map((h) => h.key.slice(3)),
  ];
  const visitorIds = visitors.map((h) => h.key.slice(3));
  const [viewers, latest] = await Promise.all([
    prisma.liveViewer.findMany({
      where: { platform: "palmstreet", viewerKey: { in: viewerKeys } },
      select: { viewerKey: true, username: true, aliases: true, avatarUrl: true, messageCount: true, lastSeenAt: true },
    }),
    visitorIds.length
      ? prisma.$queryRaw<{ userId: string; username: string; avatarUrl: string | null }[]>`
          SELECT DISTINCT ON (e."userId") e."userId", e.username, e."avatarUrl" FROM "LiveStreamEvent" e
          WHERE e.platform = 'palmstreet' AND e.kind IN ('chat', 'join', 'purchase') AND e."userId" IN (${Prisma.join(visitorIds)}) AND coalesce(e.username, '') <> ''
          ORDER BY e."userId", e.id DESC`
      : [],
  ]);
  const viewerOf = new Map(viewers.map((v) => [`ps:${v.viewerKey}`, v]));
  const hitOf = new Map(hits.map((h) => [h.key, h]));
  const latestOf = new Map(latest.map((row) => [`ps:${row.userId}`, row]));

  const cardNames = new Map(customers.flatMap((c) => c.identities.map((i) => [i.key, [c.name]] as const)));

  /** De los nombres que tuvo, el que coincide con lo escrito; si coincide el de hoy, cualquiera de los de antes. */
  const wasOf = (key: string, name: string) => {
    // Los nombres de los avisos valen aunque nunca haya escrito; el de su ficha (puede ser el que puso el dueño) se descarta en `skip`.
    const skip = new Set((cardNames.get(key) ?? []).map(foldName));
    const heard = (hitOf.get(key)?.names ?? []).filter((n) => !skip.has(foldName(n)));
    const olds = Array.from(new Set([...(viewerOf.get(key)?.aliases ?? []), ...heard])).filter((old) => foldName(old) !== foldName(name));
    return olds.find((old) => nameRank(old, q) !== null) ?? olds[0] ?? null;
  };
  const rankOf = (person: Pick<FoundPerson, "name" | "was" | "aka">) => {
    const now = nameRank(person.name, q);
    const other = [person.was, person.aka].map((n) => (n ? nameRank(n, q) : null)).filter((n): n is 0 | 1 | 2 => n !== null);
    return Math.min(now ?? 9, ...other.map((n) => n + 0.5));
  };

  const found: FoundPerson[] = customers.map((c) => {
    const ps = c.identities
      .filter((i) => i.key.startsWith("ps:"))
      .sort((a, b) => Number(a.key.startsWith("ps:name:")) - Number(b.key.startsWith("ps:name:")));
    const matched = [...ps].sort((a, b) => (nameRank(a.label, q) ?? 9) - (nameRank(b.label, q) ?? 9));
    const old = ps.find((i) => (hitOf.get(i.key)?.names ?? []).some((n) => nameRank(n, q) !== null) && wasOf(i.key, i.label) !== null);
    const mine = matched[0] && nameRank(matched[0].label, q) !== null ? matched[0] : old ?? ps[0] ?? c.identities[0];
    const name = ps.length ? mine.label : c.name;
    const seen = ps.map((i) => viewerOf.get(i.key)).filter((v): v is NonNullable<typeof v> => Boolean(v));
    const lastSeen = Math.max(0, ...seen.map((v) => v.lastSeenAt.getTime()), ...ps.map((i) => hitOf.get(i.key)?.at?.getTime() ?? 0));
    const others = [c.name, ...c.identities.filter((i) => i.key !== mine.key).map((i) => i.label)].filter((n) => foldName(n) !== foldName(name));
    return {
      key: mine.key,
      customerId: c.id,
      name,
      was: ps.length ? wasOf(mine.key, name) : null,
      aka: others.find((n) => nameRank(n, q) !== null) ?? null,
      avatarUrl: c.avatarUrl ?? seen.find((v) => v.avatarUrl)?.avatarUrl ?? null,
      messages: seen.reduce((sum, v) => sum + v.messageCount, 0),
      lastSeenAt: lastSeen ? new Date(lastSeen).toISOString() : null,
    };
  });
  for (const hit of visitors) {
    const viewer = viewerOf.get(hit.key);
    const last = latestOf.get(hit.key);
    const name = (last?.username ?? viewer?.username ?? hit.names[0]).replace(/^@+/, "");
    found.push({
      key: hit.key,
      customerId: null,
      name,
      was: wasOf(hit.key, name),
      aka: null,
      avatarUrl: last?.avatarUrl || viewer?.avatarUrl || null,
      messages: viewer?.messageCount ?? 0,
      lastSeenAt: hit.at?.toISOString() ?? null,
    });
  }
  const seenAt = (p: FoundPerson) => (p.lastSeenAt ? Date.parse(p.lastSeenAt) : 0);
  return found
    .filter((p) => rankOf(p) < 9)
    .sort((a, b) => rankOf(a) - rankOf(b) || Number(b.customerId !== null) - Number(a.customerId !== null) || seenAt(b) - seenAt(a) || b.messages - a.messages)
    .slice(0, LIMIT);
}

/** Para los buscadores de Studio: sin los nombres que solo se escribieron a mano en la fila (lib/customers/handTyped.ts). */
export async function searchRealPeople(raw: string): Promise<FoundPerson[]> {
  const people = await searchPeople(raw);
  const typed = await handTypedOnly(people.flatMap((p) => (p.customerId && p.key.startsWith("ps:name:") ? [{ id: p.customerId, identities: [{ key: p.key }] }] : [])));
  return typed.size ? people.filter((p) => !p.customerId || !typed.has(p.customerId)) : people;
}

/**
 * La cuenta de Palmstreet de quien el dueño mete a mano en la fila: la que eligió de la lista o, si solo la escribió, la que se llama
 * EXACTAMENTE así (sin contar mayúsculas ni signos). null = nadie con ese nombre, o es de varios: se queda como la escribió.
 */
export async function palmstreetAccountNamed(username: string): Promise<{ userId: string; username: string; avatarUrl: string | null } | null> {
  const q = foldName(username);
  const same = (await searchPeople(username)).filter((p) => p.key.startsWith("ps:") && !p.key.startsWith("ps:name:") && foldName(p.name) === q);
  return same.length === 1 ? { userId: same[0].key.slice(3), username: same[0].name, avatarUrl: same[0].avatarUrl } : null;
}
