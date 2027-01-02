import axios from "axios";
import * as cheerio from "cheerio";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { parseLimitlessReleases, releaseRankOfSet, SET_RELEASES } from "@/lib/cards/releaseOrder";

const LIMITLESS_SETS = "https://onepiece.limitlesstcg.com/cards";

async function limitlessReleases(): Promise<Record<string, string>> {
  const { data } = await axios.get<string>(LIMITLESS_SETS, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; release-order-sync)" },
    timeout: 20000,
  });
  const $ = cheerio.load(data);
  const rows = $("tr")
    .toArray()
    .map((row) =>
      $(row)
        .find("td")
        .toArray()
        .map((cell) => $(cell).text().replace(/\s+/g, " ").trim())
    );
  return parseLimitlessReleases(rows);
}

/**
 * Pone `Card.releaseRank` según la fecha de salida del set (Limitless; si no contesta, las del archivo). Solo escribe las
 * cartas que cambian: las nuevas entran con 0 (hasta el final) y suben a su lugar en la siguiente corrida.
 */
export async function syncReleaseOrder({ dryRun = false }: { dryRun?: boolean } = {}) {
  let live: Record<string, string> = {};
  let error: string | null = null;
  try {
    live = await limitlessReleases();
    if (!Object.keys(live).length) error = "Limitless no trajo ninguna fecha";
  } catch (cause) {
    error = cause instanceof Error ? cause.message : String(cause);
  }
  const releases = { ...SET_RELEASES, ...live };

  const sets = await prisma.$queryRaw<{ set: string }[]>`
    SELECT DISTINCT substring(upper(code) from '^((?:OP|EB|PRB|ST)[0-9]{2})-') AS set
    FROM "Card" WHERE upper(code) ~ '^(OP|EB|PRB|ST)[0-9]{2}-'`;
  // Sin respuesta de Limitless no se toca un set que el archivo no conoce: podría ya tener su fecha buena.
  const ranks = sets
    .filter(({ set }) => !error || set in SET_RELEASES)
    .map(({ set }) => ({ set, rank: releaseRankOfSet(set, releases) }))
    .sort((a, b) => b.rank - a.rank);

  let updated = 0;
  if (!dryRun && ranks.length) {
    updated = await prisma.$executeRaw`
      UPDATE "Card" c SET "releaseRank" = v.rank
      FROM (VALUES ${Prisma.join(ranks.map((r) => Prisma.sql`(${r.set}, ${r.rank}::int)`))}) AS v(set, rank)
      WHERE upper(c.code) LIKE v.set || '-%' AND c.category <> 'DON' AND c."releaseRank" <> v.rank`;
    // Un DON!! va siempre al final.
    updated += await prisma.$executeRaw`UPDATE "Card" SET "releaseRank" = 0 WHERE category = 'DON' AND "releaseRank" <> 0`;
  }
  return { updated, error, order: ranks.map((r) => r.set), newDates: Object.keys(live).filter((set) => live[set] !== SET_RELEASES[set]) };
}
