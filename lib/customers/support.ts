import prisma from "@/lib/prisma";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { parseTip, TIP_MAX } from "@/lib/live-stream/vips";
import { TIKTOK } from "@/lib/tiktok/liveLog";
import { readGift } from "@/lib/tiktok/people";

/**
 * Lo que cada cliente nos ha dado en los lives (dueño 2027-01-01: «que en los clientes guardemos regalos o donaciones»): propinas de
 * Palmstreet (pesos) y regalos de TikTok (monedas de TikTok: nunca se suman con los pesos). Cada uno ya queda guardado como evento del
 * live; aquí solo se junta por persona, con todas sus cuentas. Solo informa: una propina no es una compra (ni Berries ni «Gastado»).
 */
export type SupportTotals = { tips: number; tipsMxn: number; gifts: number; coins: number };
export type SupportRow = { id: number; platform: "palmstreet" | "tiktok"; liveId: string | null; at: string } & (
  | { kind: "tip"; amountMxn: number }
  | { kind: "gift"; gift: string; count: number; coins: number }
);

const PALMSTREET = "palmstreet";
const ROWS = 500;

/** Propinas de todos, por userId de Palmstreet (las mismas reglas que `parseTip`). Los regalos vienen en `tiktokPeople`. */
export async function tipTotals(): Promise<Map<string, { tips: number; tipsMxn: number }>> {
  const rows = await prisma.$queryRaw<{ userId: string; tips: number; total: number }[]>`
    SELECT t."userId", count(*)::int AS tips, sum(t.amount)::float AS total FROM (
      SELECT "userId", CASE WHEN payload->'ext'->>'amount' ~ '^[0-9]+([.][0-9]+)?$' THEN (payload->'ext'->>'amount')::numeric ELSE 0 END AS amount
      FROM "LiveStreamEvent"
      WHERE platform = ${PALMSTREET} AND kind = 'system' AND "userId" IS NOT NULL AND payload->'body'->>'customEvent' = 'send_tip'
        AND coalesce(payload->'ext'->>'user_id', "userId") = "userId" AND "liveId" IS DISTINCT FROM ${LIVE_SANDBOX_LIVE_ID}
    ) t WHERE t.amount > 0 AND t.amount <= ${TIP_MAX} GROUP BY 1`;
  return new Map(rows.map((row) => [row.userId, { tips: row.tips, tipsMxn: row.total }]));
}

/** Todo lo de una persona, lo más nuevo primero. null = nunca ha dado nada. */
export async function supportOf(palmstreetIds: string[], tiktokIds: string[]): Promise<(SupportTotals & { rows: SupportRow[] }) | null> {
  const select = { id: true, liveId: true, payload: true, createdAt: true } as const;
  const [tips, gifts] = await Promise.all([
    palmstreetIds.length
      ? prisma.liveStreamEvent.findMany({
          where: {
            platform: PALMSTREET,
            kind: "system",
            userId: { in: palmstreetIds },
            payload: { path: ["body", "customEvent"], equals: "send_tip" },
            OR: [{ liveId: null }, { liveId: { not: LIVE_SANDBOX_LIVE_ID } }],
          },
          select,
        })
      : [],
    tiktokIds.length ? prisma.liveStreamEvent.findMany({ where: { platform: TIKTOK, kind: "gift", userId: { in: tiktokIds } }, select }) : [],
  ]);
  const rows: SupportRow[] = [
    ...tips.flatMap((row) => {
      const tip = parseTip(row.payload);
      return tip ? [{ id: row.id, platform: "palmstreet" as const, liveId: row.liveId, at: row.createdAt.toISOString(), kind: "tip" as const, amountMxn: tip.amount }] : [];
    }),
    ...gifts.map((row) => ({ id: row.id, platform: "tiktok" as const, liveId: row.liveId, at: row.createdAt.toISOString(), kind: "gift" as const, ...readGift(row.payload) })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  if (!rows.length) return null;
  const total: SupportTotals = { tips: 0, tipsMxn: 0, gifts: 0, coins: 0 };
  for (const row of rows) {
    if (row.kind === "tip") {
      total.tips += 1;
      total.tipsMxn += row.amountMxn;
    } else {
      total.gifts += row.count;
      total.coins += row.coins;
    }
  }
  return { ...total, rows: rows.slice(0, ROWS) };
}
