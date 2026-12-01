#!/usr/bin/env -S npx tsx

/**
 * Script para crear cartas "4th Anniversary" en la base de datos.
 * - A diferencia del 1st/2nd/3rd Anniversary, TCGplayer no publicó un grupo
 *   dedicado de "4th Anniversary Tournament Cards": el 4to aniversario cae
 *   sobre el "Release Event" normal de OP17 ("The World's Strongest
 *   Warriors Release Event Cards"), así que tomamos ESE grupo pero
 *   etiquetamos las alternas como "4th Anniversary" en vez de "Release event".
 * - Trae las cartas del set desde la API OFICIAL de TCGplayer (el scraping web
 *   dejó de funcionar por el anti-bot, ver process-release-event-set.ts).
 * - Busca la carta base (isFirstEdition: true) por código+región y crea una
 *   alterna con alternateArt="4th Anniversary", ya vinculada a TCGplayer
 *   (tcgUrl / tcgplayerProductId / tcgplayerLinkStatus).
 * - Sube las variantes de imagen a R2 y relaciona la carta con el set objetivo.
 *
 * Uso:
 *   npx tsx scripts/process-anniversary-set-4th.ts --dry-run
 *   npx tsx scripts/process-anniversary-set-4th.ts
 */

import "dotenv/config";
import { tcgplayerFetch } from "../lib/services/tcgplayerClient";
import {
  PrismaClient,
  type Card,
  type CardColor,
  type CardCondition,
  type CardEffect,
  type CardText,
  type CardType,
} from "@prisma/client";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import sharp from "sharp";

type ApiCard = {
  code: string;
  title: string;
  image: string;
  productId: number;
  url: string | null;
};

type CliArgs = {
  groupId: number;
  region: string;
  dryRun: boolean;
};

const ORIGIN = "https://www.tcgplayer.com";
const CODE_PATTERN = /#?\b([A-Z]{1,5}(?:-\d{1,4}|\d{1,4})[A-Z0-9-]*)\b/;
const ONE_PIECE_CATEGORY_ID = 68;

const TARGET_GROUP_ID_DEFAULT = 24775; // "The World's Strongest Warriors Release Event Cards" (OP17 RE)
const TARGET_SET_TITLE = "The World's Strongest Warriors Release Event Cards";
const ALTERNATE_ART_LABEL = "4th Anniversary";

const REQUIRED_ENV = [
  "DATABASE_URL",
  "CLOUDFLARE_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "R2_PUBLIC_URL",
] as const;

function ensureEnvVars() {
  const missing = REQUIRED_ENV.filter(
    (key) => !process.env[key] || process.env[key]!.trim().length === 0
  );
  if (missing.length) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`
    );
  }
}

ensureEnvVars();

const prisma = new PrismaClient();

const s3Client = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME!;
const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL!;

const IMAGE_SIZES = {
  tiny: { width: 20, height: 28, quality: 40, suffix: "-tiny" },
  xs: { width: 100, height: 140, quality: 60, suffix: "-xs" },
  thumb: { width: 200, height: 280, quality: 70, suffix: "-thumb" },
  small: { width: 300, height: 420, quality: 75, suffix: "-small" },
  medium: { width: 600, height: 840, quality: 80, suffix: "-medium" },
  large: { width: 800, height: 1120, quality: 85, suffix: "-large" },
  original: { width: null, height: null, quality: 90, suffix: "" },
} as const;

function parseCliArgs(): CliArgs {
  const raw = process.argv.slice(2);
  const parsed: Partial<CliArgs> = {};

  let dryRun = false;
  raw.forEach((entry) => {
    if (!entry.startsWith("--")) return;
    if (entry === "--dry-run") {
      dryRun = true;
      return;
    }
    const [key, ...rest] = entry.split("=");
    const normalized = key.replace(/^--/, "");
    const value = rest.join("=");
    if (normalized === "groupId") {
      const num = Number(value);
      if (Number.isFinite(num) && num > 0) parsed.groupId = num;
    } else if (normalized === "region") {
      parsed.region = value.trim().toUpperCase();
    }
  });

  return {
    groupId: parsed.groupId ?? TARGET_GROUP_ID_DEFAULT,
    // Este set viene del catálogo US de TCGplayer, así que la base
    // (y por tanto la alterna) SIEMPRE debe ser la versión US salvo override.
    region: parsed.region?.length ? parsed.region : "US",
    dryRun,
  };
}

const cli = parseCliArgs();
const TARGET_REGION = cli.region;

function extractCode(text?: string | null) {
  if (!text) return "";
  const match = text.match(CODE_PATTERN);
  return match ? match[1].toUpperCase() : "";
}

function deduplicateApiCards(cards: ApiCard[]) {
  const byCode = new Map<string, ApiCard>();
  let duplicates = 0;

  for (const card of cards) {
    const code = card.code.trim();
    if (!code) continue;
    if (byCode.has(code)) {
      duplicates += 1;
      continue;
    }
    byCode.set(code, card);
  }

  if (duplicates) {
    console.log(`[aggregate] Removed ${duplicates} duplicate entries by code.`);
  }

  return Array.from(byCode.values());
}

// Trae las cartas del set desde la API OFICIAL de TCGplayer (code + imagen + url).
async function fetchCardsFromApi(groupId: number): Promise<ApiCard[]> {
  console.log(`[api] grupo id=${groupId}`);
  const out: ApiCard[] = [];
  for (let offset = 0; offset < 5000; offset += 100) {
    const res: any = await tcgplayerFetch(
      `/catalog/products?categoryId=${ONE_PIECE_CATEGORY_ID}&groupId=${groupId}&getExtendedFields=true&limit=100&offset=${offset}`
    );
    const products = res?.results ?? [];
    if (!products.length) break;
    for (const p of products) {
      const numberField = (p.extendedData ?? []).find((e: any) =>
        /^number$/i.test(e.name)
      )?.value;
      const code = (numberField || extractCode(p.name || p.cleanName)).toUpperCase();
      if (!code) continue;
      // _200w → _400w (mejor resolución disponible en el CDN).
      const image = String(p.imageUrl || "").replace(/_200w\.(jpg|png)/i, "_400w.$1");
      out.push({
        code,
        title: p.name || p.cleanName || code,
        image,
        productId: p.productId,
        url: p.url ?? null,
      });
    }
    if (products.length < 100) break;
  }
  return out;
}

function buildCreateData(
  baseCard: Card & {
    types: CardType[];
    colors: CardColor[];
    effects: CardEffect[];
    conditions: CardCondition[];
    texts: CardText[];
  },
  imageUrl: string,
  apiCard: ApiCard
) {
  return {
    name: baseCard.name,
    code: baseCard.code,
    setCode: baseCard.setCode,
    src: imageUrl,
    imageKey: null,
    cost: baseCard.cost,
    power: baseCard.power,
    attribute: baseCard.attribute,
    counter: baseCard.counter,
    category: baseCard.category,
    life: baseCard.life,
    rarity: baseCard.rarity,
    illustrator: baseCard.illustrator,
    alternateArt: ALTERNATE_ART_LABEL,
    status: baseCard.status,
    triggerCard: baseCard.triggerCard,
    tcgUrl: apiCard.url,
    tcgplayerProductId: apiCard.productId ? String(apiCard.productId) : null,
    tcgplayerLinkStatus: apiCard.productId ? true : null,
    marketPrice: null,
    lowPrice: null,
    highPrice: null,
    priceCurrency: null,
    priceUpdatedAt: null,
    alias: baseCard.alias,
    order: baseCard.order,
    collectionOrder: baseCard.collectionOrder,
    isFirstEdition: false,
    isPro: baseCard.isPro,
    region: baseCard.region,
    baseCardId: baseCard.id,
    types: baseCard.types.length
      ? { create: baseCard.types.map((t) => ({ type: t.type })) }
      : undefined,
    colors: baseCard.colors.length
      ? { create: baseCard.colors.map((c) => ({ color: c.color })) }
      : undefined,
    effects: baseCard.effects.length
      ? { create: baseCard.effects.map((e) => ({ effect: e.effect })) }
      : undefined,
    conditions: baseCard.conditions.length
      ? { create: baseCard.conditions.map((c) => ({ condition: c.condition })) }
      : undefined,
    texts: baseCard.texts.length
      ? { create: baseCard.texts.map((t) => ({ text: t.text })) }
      : undefined,
  };
}

async function downloadImage(url: string): Promise<Buffer> {
  console.log(`[download] Fetching image: ${url}`);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download image (${response.statusText})`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  console.log(
    `[download] Completed (${Math.round(buffer.length / 1024)}KB downloaded)`
  );
  return buffer;
}

function sanitizeCodeForFilename(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function buildUniqueImageKey(code: string): string {
  const safeCode = sanitizeCodeForFilename(code) || "ANNIVERSARY";
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 8);
  return `${safeCode}-${timestamp}-${random}`;
}

async function uploadImageVariants(filename: string, buffer: Buffer) {
  console.log(`[upload] Uploading image variants for ${filename}`);

  for (const [sizeName, config] of Object.entries(IMAGE_SIZES)) {
    const r2Key = `cards/${filename}${config.suffix}.webp`;
    let transformer = sharp(buffer);

    if (config.width || config.height) {
      transformer = transformer.resize({
        width: config.width || undefined,
        height: config.height || undefined,
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      });
    }

    const transformed = await transformer
      .webp({ quality: config.quality, effort: 6 })
      .toBuffer();

    const command = new PutObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: r2Key,
      Body: transformed,
      ContentType: "image/webp",
      CacheControl: "public, max-age=31536000, immutable",
    });

    await s3Client.send(command);
    console.log(
      `  [upload:${sizeName}] ${r2Key} (${Math.round(
        transformed.length / 1024
      )}KB)`
    );
  }

  console.log(`[upload] All variants uploaded for ${filename}.`);
  return `${R2_PUBLIC_URL}/cards/${filename}.webp`;
}

async function main() {
  console.log(
    `Processing 4th Anniversary set (groupId=${cli.groupId}, region=${TARGET_REGION})`
  );

  const cards = deduplicateApiCards(await fetchCardsFromApi(cli.groupId));
  console.log(
    `${cli.dryRun ? "[DRY-RUN] " : ""}Obtenidas ${cards.length} cartas únicas desde la API de TCGplayer.`
  );

  let targetSet = await prisma.set.findFirst({
    where: {
      title: {
        equals: TARGET_SET_TITLE,
        mode: "insensitive",
      },
    },
  });

  if (!targetSet) {
    if (cli.dryRun) {
      console.log(`[DRY-RUN][set] Se crearía el set "${TARGET_SET_TITLE}".`);
    } else {
      console.log(
        `[set] Set "${TARGET_SET_TITLE}" not found. Creating it now...`
      );
      targetSet = await prisma.set.create({
        data: {
          title: TARGET_SET_TITLE,
          code: null,
          image: "",
          releaseDate: new Date(),
          isOpen: false,
          version: null,
        },
      });
      console.log(
        `[set] Created new set "${TARGET_SET_TITLE}" (ID ${targetSet.id}).`
      );
    }
  }

  if (!cli.dryRun && !targetSet) {
    throw new Error(
      `No se pudo resolver ni crear el set "${TARGET_SET_TITLE}".`
    );
  }

  const stats = {
    processed: 0,
    created: 0,
    skippedExisting: 0,
    skippedNoBase: 0,
    skippedNoImage: 0,
    failed: 0,
  };

  for (let index = 0; index < cards.length; index += 1) {
    const card = cards[index];
    stats.processed += 1;
    console.log(
      `\n===== [${index + 1}/${cards.length}] Processing ${card.code} =====`
    );

    try {
      const baseCard = await prisma.card.findFirst({
        where: {
          code: card.code,
          isFirstEdition: true,
          region: TARGET_REGION,
        },
        include: {
          types: true,
          colors: true,
          effects: true,
          conditions: true,
          texts: true,
        },
      });

      if (!baseCard) {
        console.log(
          `[skip][no-base] No base card found with isFirstEdition=true region=${TARGET_REGION} for ${card.code}`
        );
        stats.skippedNoBase += 1;
        continue;
      }

      const existingAlternate = await prisma.card.findFirst({
        where: {
          code: card.code,
          region: TARGET_REGION,
          alternateArt: {
            equals: ALTERNATE_ART_LABEL,
            mode: "insensitive",
          },
        },
      });

      if (existingAlternate) {
        console.log(
          `[skip][existing] Card with code ${card.code} already has an ${ALTERNATE_ART_LABEL} alternate (ID ${existingAlternate.id}).`
        );
        stats.skippedExisting += 1;
        continue;
      }

      if (!card.image) {
        console.log("[skip][no-image] Missing usable image URL from API");
        stats.skippedNoImage += 1;
        continue;
      }

      if (cli.dryRun) {
        console.log(
          `[DRY-RUN][create] ${card.code} → crearía alterna "${ALTERNATE_ART_LABEL}" (base ${baseCard.id}) tcgUrl=${card.url ?? "—"}`
        );
        stats.created += 1;
        continue;
      }

      const imageBuffer = await downloadImage(card.image);
      const imageKey = buildUniqueImageKey(card.code);
      const publicUrl = await uploadImageVariants(imageKey, imageBuffer);

      const createData = buildCreateData(baseCard, publicUrl, card);
      const createdCard = await prisma.card.create({
        data: {
          ...createData,
          sets: {
            create: {
              setId: targetSet!.id,
            },
          },
        },
      });

      console.log(
        `[create] Created ${ALTERNATE_ART_LABEL} card ${createdCard.id} (${createdCard.code})`
      );
      stats.created += 1;
    } catch (error) {
      console.error(`[error] Failed processing ${card.code}:`, error);
      stats.failed += 1;
    }
  }

  console.log("\n========== Summary ==========");
  console.log(`Processed: ${stats.processed}`);
  console.log(`Created: ${stats.created}`);
  console.log(`Skipped (existing alternate): ${stats.skippedExisting}`);
  console.log(`Skipped (no base card): ${stats.skippedNoBase}`);
  console.log(`Skipped (no image): ${stats.skippedNoImage}`);
  console.log(`Failed: ${stats.failed}`);
  console.log("================================\n");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
