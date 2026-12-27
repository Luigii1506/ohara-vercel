import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";
import { ensureCustomers, unifyPalmstreetNames } from "./index";

/**
 * Quién es quién en Palmstreet aunque cambie de usuario (dueño 2026-12-26: «necesitamos tener blindado este tema»).
 * Lo que nunca cambia es el id de su cuenta (`ps:<userId>`); el @ es solo cómo se llama hoy. Dos caminos:
 *   · al instante: `registerPalmstreetPeople`, con cada lote del live (escribió, entró o compró) y con la lista de envíos;
 *   · de respaldo: `syncPalmstreetNames`, revisa a todos (cada minuto con live y al leer los envíos).
 */

const cleanName = (raw: string | null | undefined) => (raw ?? "").trim().replace(/^@+/, "").slice(0, 120);

export type SeenPerson = {
  userId: string | null | undefined;
  username: string | null | undefined;
  avatarUrl?: string | null;
  at?: Date;
  /** Escribió o compró = ya es cliente. Quien solo entró no se crea, pero si ya lo conocemos sí se le cambia el nombre. */
  create: boolean;
};

/** Un nombre visto hace más de esto (reconexión, reintento) puede ser el de antes: lo decide `syncPalmstreetNames`. */
const FRESH_MS = 10 * 60_000;

/** Pone el nombre nuevo donde estaba el de antes. El nombre del cliente que puso el dueño a mano se queda. */
const renameSql = (changed: Prisma.Sql) => Prisma.sql`
  WITH changed AS (${changed}), customers AS (
    UPDATE "Customer" c SET name = changed.now, "updatedAt" = now()
    FROM changed WHERE c.id = changed."customerId" AND c.name = changed.old
  ), plays AS (
    UPDATE "ChestPlay" p SET name = changed.now
    FROM changed WHERE p."customerId" = changed."customerId" AND p.name = changed.old
  ), viewers AS (
    UPDATE "LiveViewer" v SET username = changed.now, "updatedAt" = now(),
      aliases = ARRAY(SELECT DISTINCT unnest(v.aliases || ARRAY[v.username, changed.old, changed.now]::text[]))
    FROM changed WHERE v.platform = 'palmstreet' AND v."viewerKey" = substr(changed.key, 4)
  )
  UPDATE "CustomerIdentity" i SET label = changed.now FROM changed WHERE i.id = changed.id
`;

/** Lo que acaba de pasar en el live: crea a quien no conocíamos y le cambia el nombre a quien ya se llama distinto. */
export async function registerPalmstreetPeople(seen: SeenPerson[]): Promise<{ created: number; renamed: number }> {
  const people = new Map<string, { key: string; userId: string; name: string; avatarUrl: string | null; at: number; create: boolean }>();
  for (const row of seen) {
    const name = cleanName(row.username);
    if (!row.userId || !name || row.userId === PALMSTREET_SELLER_ID) continue;
    const at = row.at?.getTime() ?? Date.now();
    const prev = people.get(row.userId);
    const latest = !prev || at >= prev.at;
    people.set(row.userId, {
      key: `ps:${row.userId}`,
      userId: row.userId,
      name: latest ? name : prev.name,
      avatarUrl: (latest ? row.avatarUrl || prev?.avatarUrl : prev.avatarUrl || row.avatarUrl) || null,
      at: latest ? at : prev.at,
      create: row.create || Boolean(prev?.create),
    });
  }
  if (!people.size) return { created: 0, renamed: 0 };

  const list = Array.from(people.values());
  const known = new Map(
    (await prisma.customerIdentity.findMany({ where: { key: { in: list.map((p) => p.key) } }, select: { key: true, label: true } })).map((row) => [row.key, row.label])
  );
  const fresh = list.filter((p) => p.create && !known.has(p.key));
  const renamed = list.filter((p) => known.has(p.key) && known.get(p.key) !== p.name && Date.now() - p.at < FRESH_MS);
  if (fresh.length) await ensureCustomers(fresh.map((p) => ({ key: p.key, label: p.name, avatarUrl: p.avatarUrl })));
  if (renamed.length) {
    await prisma.$executeRaw(renameSql(Prisma.sql`
      SELECT i.id, i.key, i."customerId", i.label AS old, n.now
      FROM "CustomerIdentity" i
      JOIN (VALUES ${Prisma.join(renamed.map((p) => Prisma.sql`(${p.key}::text, ${p.name}::text)`))}) AS n(key, now) ON n.key = i.key
      WHERE i.label <> n.now
    `));
  }
  // Compras viejas guardadas solo con su nombre: la misma persona.
  if (fresh.length || renamed.length) {
    await unifyPalmstreetNames([
      ...[...fresh, ...renamed].map((p) => ({ userId: p.userId, username: p.name })),
      ...renamed.map((p) => ({ userId: p.userId, username: known.get(p.key) ?? null })),
    ]);
  }
  return { created: fresh.length, renamed: renamed.length };
}

/**
 * Revisa a TODOS: cada cuenta se queda con el último nombre con el que la vimos (escribió, entró, compró o salió en la lista de envíos),
 * y las fichas que solo tenían el nombre se juntan con su cuenta si ese nombre ha sido de UNA sola. Devuelve cuántos cambiaron.
 */
export async function syncPalmstreetNames(): Promise<number> {
  // Por hora, no por orden de llegada: un mensaje viejo que se reenvía tarde no le regresa el nombre de antes.
  const lastEvent = (kind: string) => Prisma.sql`
    (SELECT r.username, r.at FROM (
       SELECT e.username, e."createdAt" AS at FROM "LiveStreamEvent" e
       WHERE e.platform = 'palmstreet' AND e.kind = ${kind} AND e."userId" = substr(i.key, 4) AND coalesce(e.username, '') <> ''
       ORDER BY e.id DESC LIMIT 50
     ) r ORDER BY r.at DESC LIMIT 1)`;
  const renamed = await prisma.$executeRaw(renameSql(Prisma.sql`
    SELECT i.id, i.key, i."customerId", i.label AS old, left(ltrim(btrim(n.username), '@'), 120) AS now
    FROM "CustomerIdentity" i
    CROSS JOIN LATERAL (
      SELECT s.username FROM (
        ${lastEvent("chat")} UNION ALL ${lastEvent("join")} UNION ALL ${lastEvent("purchase")}
        UNION ALL (SELECT p.username, p."seenAt" AS at FROM "PlatformShippingSnapshot" p WHERE p.platform = 'palmstreet' AND p."buyerKey" = substr(i.key, 4))
      ) s ORDER BY s.at DESC LIMIT 1
    ) n
    WHERE i.key LIKE 'ps:%' AND i.key NOT LIKE 'ps:name:%'
      AND ltrim(btrim(n.username), '@') <> '' AND i.label <> left(ltrim(btrim(n.username), '@'), 120)
  `));

  const loose = await prisma.$queryRaw<{ username: string; userId: string }[]>`
    SELECT substr(i.key, 9) AS username, min(a."userId") AS "userId"
    FROM "CustomerIdentity" i
    JOIN (
      SELECT v."userId", lower(n) AS name FROM "LiveViewer" v, unnest(v.aliases || v.username) n WHERE v.platform = 'palmstreet' AND v."userId" IS NOT NULL
      UNION SELECT p."userId", lower(p.username) FROM "PlatformShippingSnapshot" p WHERE p.platform = 'palmstreet' AND p."userId" IS NOT NULL
      UNION SELECT o."userId", lower(o.username) FROM "LiveStreamOrder" o WHERE o.platform = 'palmstreet' AND o."userId" IS NOT NULL
    ) a ON a.name = substr(i.key, 9)
    JOIN "CustomerIdentity" k ON k.key = 'ps:' || a."userId"
    WHERE i.key LIKE 'ps:name:%'
    GROUP BY i.id, i.key, i."customerId"
    HAVING count(DISTINCT a."userId") = 1 AND min(k."customerId") <> i."customerId"
  `;
  const merged = loose.length ? await unifyPalmstreetNames(loose) : 0;
  return renamed + merged;
}
