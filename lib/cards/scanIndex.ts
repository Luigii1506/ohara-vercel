import { randomUUID } from "node:crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { r2, r2Bucket } from "@/lib/live-stream/recordingArchive";
import { SCAN_EMBED_DIM, SCAN_EMBED_MODEL, type ScanIndexCard } from "./scanEmbedding";
import { boosterSetsOfGroup } from "./scanVersions";

/** Cambia si cambia lo que trae cada carta en el JSON del índice (el ETag no lo vería: no cambia ninguna huella). */
const INDEX_FORMAT = 2;

/**
 * Servidor del escáner por huella: el índice (cartas US + sus huellas) y el registro de lecturas
 * (`CardScanSample`) para medir contra Claude. Las huellas las calcula el NAVEGADOR (mismo modelo y mismo
 * preprocesado que la cámara) y las manda aquí; solo cartas región US con imagen real.
 */

const US_CARD = { region: "US", pendingImage: false } as const;
const MAX_SAMPLE_BYTES = 3 * 1024 * 1024;

/** El índice en binario (ver `decodeScanIndex`). `version` cambia cuando cambia cualquier huella. */
export async function buildScanIndex(model = SCAN_EMBED_MODEL) {
  const rows = await prisma.cardEmbedding.findMany({
    where: { model, card: US_CARD },
    select: {
      vector: true,
      card: {
        select: { id: true, code: true, setCode: true, name: true, alternateArt: true, src: true, tcgplayerProductId: true },
      },
    },
    orderBy: { cardId: "asc" },
  });
  const cards: ScanIndexCard[] = [];
  const good = rows.filter((r) => r.vector.length === SCAN_EMBED_DIM);
  // De qué booster sale cada carta: el grupo de su producto en el catálogo de TCGplayer (tcgcsv).
  const productIds = Array.from(
    new Set(good.map((r) => Number(r.card.tcgplayerProductId)).filter((n) => Number.isInteger(n) && n > 0))
  );
  const groups = await prisma.$queryRaw<{ productId: number; groupName: string | null }[]>`
    SELECT "productId", metadata->>'groupName' AS "groupName" FROM "TcgCatalogProduct" WHERE "productId" = ANY(${productIds})`;
  const groupOf = new Map(groups.map((g) => [g.productId, g.groupName]));
  for (const r of good) cards.push({
      id: r.card.id,
      code: r.card.code,
      setCode: r.card.setCode,
      name: r.card.name,
      alt: r.card.alternateArt,
      src: r.card.src.trim(),
      pack: groupOf.has(Number(r.card.tcgplayerProductId)) ? boosterSetsOfGroup(groupOf.get(Number(r.card.tcgplayerProductId))) : null,
    });
  const json = Buffer.from(JSON.stringify({ model, dim: SCAN_EMBED_DIM, cards }));
  const pad = (4 - ((4 + json.length) % 4)) % 4;
  const out = Buffer.alloc(4 + json.length + pad + good.length * SCAN_EMBED_DIM);
  out.writeUInt32LE(json.length, 0);
  json.copy(out, 4);
  let off = 4 + json.length + pad;
  for (const r of good) {
    Buffer.from(r.vector).copy(out, off);
    off += SCAN_EMBED_DIM;
  }
  return out;
}

/** Versión barata del índice (para el ETag): cuántas y la última modificada. */
export async function scanIndexVersion(model = SCAN_EMBED_MODEL) {
  const agg = await prisma.cardEmbedding.aggregate({ where: { model, card: US_CARD }, _count: true, _max: { updatedAt: true } });
  return `${model}:f${INDEX_FORMAT}:${agg._count}:${agg._max.updatedAt?.getTime() ?? 0}`;
}

/**
 * Cartas US sin huella (o con otra imagen desde que se calculó), de la más nueva a la más vieja. `before` = seguir
 * debajo de ese id (así una imagen que no carga no frena a las demás). `total` = las que faltan desde ahí.
 */
export async function missingScanEmbeddings(model = SCAN_EMBED_MODEL, limit = 200, before?: number) {
  const rows = await prisma.$queryRaw<{ id: number; src: string; total: bigint }[]>`
    SELECT c.id, c.src, count(*) OVER () AS total
    FROM "Card" c
    LEFT JOIN "CardEmbedding" e ON e."cardId" = c.id AND e.model = ${model}
    WHERE c.region = 'US' AND c."pendingImage" = false AND c.src LIKE 'http%'
      AND (e."cardId" IS NULL OR e.src <> c.src)
      ${before ? Prisma.sql`AND c.id < ${before}` : Prisma.empty}
    ORDER BY c.id DESC
    LIMIT ${limit}`;
  return { total: Number(rows[0]?.total ?? 0), cards: rows.map((r) => ({ id: r.id, src: r.src })) };
}

/** Guarda huellas que mandó el navegador. Solo cartas US con la MISMA imagen con la que se calcularon. */
export async function saveScanEmbeddings(model: string, items: { cardId: number; src: string; vector: string }[]) {
  if (model !== SCAN_EMBED_MODEL) throw new Error(`Modelo distinto: ${model}`);
  const ids = items.map((i) => i.cardId).filter(Number.isInteger);
  const cards = await prisma.card.findMany({ where: { id: { in: ids }, ...US_CARD }, select: { id: true, src: true } });
  const srcOf = new Map(cards.map((c) => [c.id, c.src]));
  let saved = 0;
  for (const item of items) {
    const vector = Buffer.from(item.vector, "base64");
    if (vector.length !== SCAN_EMBED_DIM || srcOf.get(item.cardId) !== item.src) continue;
    await prisma.cardEmbedding.upsert({
      where: { cardId_model: { cardId: item.cardId, model } },
      create: { cardId: item.cardId, model, vector, src: item.src },
      update: { vector, src: item.src },
    });
    saved += 1;
  }
  return saved;
}

// ─── Lecturas para medir (Fase 0) ────────────────────────────────────────────

/** Guarda la foto del recuadro (privada) y crea la lectura. Nunca rompe el escaneo: si falla, null. */
export async function createScanSample(input: { image: Buffer; sets: string[]; source: string | null }) {
  try {
    if (input.image.length > MAX_SAMPLE_BYTES) return null;
    const month = new Date().toISOString().slice(0, 7);
    const imageKey = `card-scans/${month}/${randomUUID()}.bin`;
    await r2().send(
      new PutObjectCommand({ Bucket: r2Bucket(), Key: imageKey, Body: input.image, ContentType: "image/jpeg" })
    );
    const row = await prisma.cardScanSample.create({
      data: { imageKey, sets: input.sets.join(",") || null, source: input.source },
      select: { id: true },
    });
    return row.id;
  } catch (error) {
    console.error("[card-scan-sample]", error);
    return null;
  }
}

export type ScanSamplePatch = {
  llmCardId?: number | null;
  llmMs?: number | null;
  embedTop?: { cardId: number; score: number; raw: number }[] | null;
  embedModel?: string | null;
  embedMs?: number | null;
  finalCardId?: number | null;
  verdict?: "ok" | "wrong" | null;
};

export async function updateScanSample(id: number, patch: ScanSamplePatch) {
  const data: Record<string, unknown> = {};
  const int = (v: unknown) => (v === null ? null : Number.isInteger(v) ? (v as number) : undefined);
  for (const key of ["llmCardId", "llmMs", "embedMs", "finalCardId"] as const) {
    const v = int(patch[key]);
    if (v !== undefined) data[key] = v;
  }
  if (patch.embedModel !== undefined) data.embedModel = patch.embedModel ? String(patch.embedModel).slice(0, 80) : null;
  if (patch.verdict !== undefined) data.verdict = patch.verdict === "ok" || patch.verdict === "wrong" ? patch.verdict : null;
  if (patch.embedTop !== undefined) {
    data.embedTop = Array.isArray(patch.embedTop)
      ? patch.embedTop.slice(0, 5).map((m) => ({ cardId: Number(m.cardId), score: Number(m.score), raw: Number(m.raw) }))
      : null;
  }
  if (!Object.keys(data).length) return;
  await prisma.cardScanSample.update({ where: { id }, data });
}

/** Cómo va la huella contra Claude: SOLO lecturas que el dueño revisó (✓ o eligió otra), si no Claude «acierta» siempre. */
export async function scanSampleStats(days = 30) {
  const since = new Date(Date.now() - days * 86_400_000);
  const rows = await prisma.cardScanSample.findMany({
    where: { createdAt: { gte: since }, finalCardId: { not: null }, verdict: { not: null } },
    select: { llmCardId: true, finalCardId: true, embedTop: true, verdict: true, embedMs: true },
  });
  let embedOk = 0;
  let llmOk = 0;
  let withEmbed = 0;
  for (const r of rows) {
    const top = Array.isArray(r.embedTop) ? (r.embedTop as { cardId: number }[]) : [];
    if (top.length) {
      withEmbed += 1;
      if (top[0].cardId === r.finalCardId) embedOk += 1;
    }
    if (r.llmCardId === r.finalCardId) llmOk += 1;
  }
  return { total: rows.length, withEmbed, embedOk, llmOk };
}
