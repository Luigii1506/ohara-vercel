#!/usr/bin/env -S ts-node --project tsconfig.scripts.json

/**
 * Rellena huecos del historial de precios (CardPriceLog, tipo MARKET) con los
 * archivos diarios de tcgcsv.com (https://tcgcsv.com/archive/tcgplayer/).
 *
 * - Un punto MARKET por carta y por día (lo único que leen gráficas, stats
 *   7d/30d/90d y alertas). LOW/HIGH no se rellenan: nadie los lee.
 * - Solo Market Price real (nunca el Listed Median), igual que el sync diario.
 * - Idempotente: salta los días que ya tienen puntos MARKET.
 * - Requiere el binario `7z` (brew install p7zip) para abrir los archivos.
 * - Al final recalcula CardPriceStat.
 *
 * Uso:
 *   npm run backfill:price-history -- --from=2026-10-16 --to=2026-11-29 --dry-run
 *   npm run backfill:price-history -- --from=2026-10-16 --to=2026-11-29
 */

import "dotenv/config";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import {
  ONE_PIECE_CATEGORY_ID,
  scorePricingEntry,
  type PricingEntry,
} from "../lib/services/tcgcsv";
import { computeCardPriceStats } from "../lib/services/market/cardPriceStats";

const ARCHIVE_URL = (day: string) =>
  `https://tcgcsv.com/archive/tcgplayer/prices-${day}.ppmd.7z`;
// tcgcsv publica ~20:00 UTC; usamos esa hora como momento del punto.
const SNAPSHOT_HOUR_UTC = "T20:00:00.000Z";
const LOG_CHUNK = 1000;

function parseArgs() {
  const get = (key: string) =>
    process.argv.find((a) => a.startsWith(`--${key}=`))?.split("=")[1];
  const from = get("from");
  const to = get("to");
  const isDay = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (!isDay(from) || !isDay(to)) {
    throw new Error("Uso: --from=YYYY-MM-DD --to=YYYY-MM-DD [--dry-run]");
  }
  return { from: from!, to: to!, dryRun: process.argv.includes("--dry-run") };
}

function daysBetween(from: string, to: string) {
  const days: string[] = [];
  for (
    let d = new Date(`${from}T00:00:00Z`);
    d <= new Date(`${to}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

/** Descarga y abre el archivo de un día; devuelve productId → mejor precio. */
async function loadDayPrices(day: string) {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), `tcgcsv-${day}-`));
  try {
    const response = await fetch(ARCHIVE_URL(day), {
      headers: { "User-Agent": "tcg-price-sync/1.0" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} (${day})`);
    const archive = path.join(workDir, "prices.7z");
    fs.writeFileSync(archive, Buffer.from(await response.arrayBuffer()));

    // Solo extraemos One Piece (categoría 68).
    execFileSync(
      "7z",
      ["x", "-y", archive, `-o${workDir}`, `*/${ONE_PIECE_CATEGORY_ID}/*`],
      { stdio: "ignore" }
    );

    const categoryDir = path.join(workDir, day, String(ONE_PIECE_CATEGORY_ID));
    if (!fs.existsSync(categoryDir)) {
      throw new Error(`El archivo de ${day} no trae la categoría One Piece`);
    }

    const best = new Map<number, PricingEntry>();
    for (const groupId of fs.readdirSync(categoryDir)) {
      const file = path.join(categoryDir, groupId, "prices");
      if (!fs.existsSync(file)) continue;
      const { results } = JSON.parse(fs.readFileSync(file, "utf8")) as {
        results: PricingEntry[];
      };
      for (const entry of results ?? []) {
        const current = best.get(entry.productId);
        if (!current || scorePricingEntry(entry) >= scorePricingEntry(current)) {
          best.set(entry.productId, entry);
        }
      }
    }
    return best;
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

async function dayAlreadyHasHistory(day: string) {
  const start = new Date(`${day}T00:00:00Z`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const existing = await prisma.cardPriceLog.findFirst({
    where: { priceType: "MARKET", collectedAt: { gte: start, lt: end } },
    select: { id: true },
  });
  return existing !== null;
}

async function main() {
  const { from, to, dryRun } = parseArgs();
  console.log(`[backfill] ${from} → ${to}${dryRun ? " (dry-run)" : ""}`);

  const linked = await prisma.card.findMany({
    where: { tcgplayerProductId: { not: null } },
    select: { id: true, tcgplayerProductId: true },
  });
  const cardsByProduct = new Map<number, number[]>();
  for (const card of linked) {
    const pid = Number(card.tcgplayerProductId);
    if (!Number.isInteger(pid)) continue;
    cardsByProduct.set(pid, [...(cardsByProduct.get(pid) ?? []), card.id]);
  }

  let totalInserted = 0;
  for (const day of daysBetween(from, to)) {
    if (await dayAlreadyHasHistory(day)) {
      console.log(`[backfill] ${day}: ya tiene historial, se salta`);
      continue;
    }

    const prices = await loadDayPrices(day);
    const collectedAt = new Date(`${day}${SNAPSHOT_HOUR_UTC}`);
    const logs: Prisma.CardPriceLogCreateManyInput[] = [];
    for (const [productId, cardIds] of Array.from(cardsByProduct)) {
      const market = prices.get(productId)?.marketPrice;
      if (typeof market !== "number" || !Number.isFinite(market)) continue;
      const price = new Prisma.Decimal(
        (Math.round((market + Number.EPSILON) * 100) / 100).toFixed(2)
      );
      for (const cardId of cardIds) {
        logs.push({
          cardId,
          priceType: "MARKET",
          price,
          collectedAt,
          source: "TCGplayer",
        });
      }
    }

    if (!dryRun) {
      for (let i = 0; i < logs.length; i += LOG_CHUNK) {
        await prisma.cardPriceLog.createMany({
          data: logs.slice(i, i + LOG_CHUNK),
        });
      }
    }
    totalInserted += logs.length;
    console.log(
      `[backfill] ${day}: ${prices.size} precios en el archivo → ${logs.length} puntos MARKET${dryRun ? " (no guardados)" : ""}`
    );
  }

  console.log(`[backfill] total: ${totalInserted} puntos`);
  if (!dryRun && totalInserted > 0) {
    console.log("[backfill] recalculando CardPriceStat…");
    console.log(await computeCardPriceStats());
  }
}

main()
  .catch((error) => {
    console.error("[backfill] falló:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
