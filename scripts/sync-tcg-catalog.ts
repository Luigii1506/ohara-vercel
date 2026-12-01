#!/usr/bin/env -S ts-node --project tsconfig.scripts.json

/**
 * Sincroniza el mirror local del catálogo de One Piece (TcgCatalogProduct)
 * desde tcgcsv.com y después los precios.
 *
 * Uso:
 *   npm run sync:tcg-catalog                 # dry-run (default)
 *   npm run sync:tcg-catalog -- --dryRun=0   # escribe en la DB
 *   npm run sync:tcg-catalog -- --dryRun=0 --limit=100
 */

import fs from "node:fs";
import path from "node:path";
import { config as loadEnv } from "dotenv";
import { syncTcgCatalog } from "../lib/services/tcgCatalogSync";
import { syncAllPrices } from "../lib/services/tcgplayerPriceSync";

interface CliOptions {
  limit?: number;
  dryRun?: boolean;
}

function loadEnvFiles() {
  for (const file of [".env", ".env.local"]) {
    const fullPath = path.resolve(process.cwd(), file);
    if (fs.existsSync(fullPath)) {
      loadEnv({ path: fullPath, override: true });
    }
  }
}

function parseCliOptions(): CliOptions {
  const options: CliOptions = {};
  for (const arg of process.argv.slice(2)) {
    if (!arg.startsWith("--")) continue;
    const [key, value = ""] = arg.substring(2).split("=");
    switch (key) {
      case "limit": {
        const parsed = Number(value);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          throw new Error("--limit must be a positive number");
        }
        options.limit = parsed;
        break;
      }
      case "dryRun":
        options.dryRun = value !== "0";
        break;
      default:
        console.warn(`Unknown argument ignored: ${arg}`);
    }
  }
  return options;
}

const log = (message: string, meta?: unknown) =>
  meta === undefined
    ? console.log(`[sync-tcg-catalog] ${message}`)
    : console.log(`[sync-tcg-catalog] ${message}`, meta);

async function main() {
  loadEnvFiles();
  if (!process.env.DATABASE_URL) {
    throw new Error("Missing required environment variable: DATABASE_URL");
  }
  const options = parseCliOptions();

  log("Starting sync", options);
  const started = Date.now();
  const result = await syncTcgCatalog({
    ...options,
    logger: (message, meta) => log(message, meta),
  });
  const duration = ((Date.now() - started) / 1000).toFixed(2);
  log("Sync completed", { ...result, duration });

  if (!result.dryRun) {
    log("Starting price sync");
    const priceResult = await syncAllPrices();
    log("Price sync completed", priceResult);
  }
}

main().catch((error) => {
  console.error("sync-tcg-catalog failed", error);
  process.exitCode = 1;
});
