#!/usr/bin/env -S npx tsx
//
// Scrapea el BLOQUE (regulation mark) y la legalidad Standard de cada carta desde
// las páginas de set de limitlesstcg (?display=full) y las guarda en la DB.
// Qué se muestra como legal lo decide lib/cards/legality.ts con el bloque (no la
// columna standardLegal, que es solo el dato de Limitless para comparar).
//
// Uso:
//   npm run sync:card-legality -- --dry-run   (solo muestra)
//   npm run sync:card-legality                (actualiza la DB)
//   npm run sync:card-legality -- --only=op16 (un solo set)
//
// Cada .card-profile de la página trae: .card-text-id (código), .regulation-mark
// ("Block N" o "Block X") y los .card-legality-badge (Standard/Extra → legal/not-legal).
// Los sets se descubren solos (boosters, extra, mazos de inicio y promos).

import "dotenv/config";
import axios from "axios";
import * as cheerio from "cheerio";
import { PrismaClient } from "@prisma/client";
import { BLOCK_X, blockFromCode, isStandardLegal } from "../lib/cards/legality";

const prisma = new PrismaClient();

const BASE = "https://onepiece.limitlesstcg.com";
const UA = "Mozilla/5.0 (compatible; ohara-legality-scraper)";
// Páginas que solo agrupan (no traen cartas).
const NOT_SETS = new Set(["advanced", "promos"]);

/** Todos los sets de Limitless: los de /cards (boosters, extra, mazos de inicio) + los de /cards/promos. */
async function discoverSets(): Promise<string[]> {
  const slugs = new Set<string>();
  for (const page of ["/cards", "/cards/promos"]) {
    const { data } = await axios.get<string>(`${BASE}${page}`, { headers: { "User-Agent": UA }, timeout: 30000 });
    const $ = cheerio.load(data);
    $('a[href^="/cards/"]').each((_, a) => {
      const slug = ($(a).attr("href") ?? "").replace(/^\/cards\//, "").split(/[?#]/)[0];
      if (/^[a-z0-9-]+$/.test(slug) && !NOT_SETS.has(slug)) slugs.add(slug);
    });
    await sleep(700);
  }
  return Array.from(slugs).sort();
}

interface Parsed {
  code: string;
  regulationMark: number | null;
  standardLegal: boolean | null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function scrapeSet(slug: string): Promise<Parsed[]> {
  const url = `${BASE}/cards/${slug}?display=full`;
  const { data } = await axios.get<string>(url, {
    headers: { "User-Agent": UA },
    timeout: 30000,
  });
  const $ = cheerio.load(data);
  const out: Parsed[] = [];

  $(".card-profile").each((_, el) => {
    const $el = $(el);
    const code = $el.find(".card-text-id").first().text().trim();
    if (!code) return;

    // Bloque: "Block 5" → 5 · "Block X" (no rota) → BLOCK_X
    const markText = $el.find(".regulation-mark").first().text().trim();
    const markMatch = markText.match(/Block\s+(\d+|X)\b/i);
    const regulationMark = !markMatch ? null : /^x$/i.test(markMatch[1]) ? BLOCK_X : parseInt(markMatch[1], 10);

    // Legalidad Standard: badge cuyo primer <div> dice "Standard".
    let standardLegal: boolean | null = null;
    $el.find(".card-legality-badge").each((__, badge) => {
      const $badge = $(badge);
      const label = $badge.children("div").first().text().trim();
      if (/^Standard$/i.test(label)) {
        const statusText = $badge.children("div").last().text().trim().toLowerCase();
        standardLegal = statusText === "legal";
      }
    });

    out.push({ code, regulationMark, standardLegal });
  });

  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const onlyArg = args.find((a) => a.startsWith("--only="))?.split("=")[1];
  const all = await discoverSets();
  const sets = onlyArg ? all.filter((s) => s.startsWith(onlyArg)) : all;

  console.log(`${dryRun ? "[DRY-RUN] " : ""}Scrapeando ${sets.length} set(s)…\n`);

  // Una carta puede tener VARIOS printings (reprints) repartidos entre sets, cada uno
  // con su propia regulation mark. Agregamos por código:
  //   - regulationMark = la marca MÁS ALTA (el printing más nuevo → estado actual)
  //   - standardLegal  = legal si CUALQUIER printing es legal (nivel carta)
  const agg = new Map<string, { mark: number | null; legal: boolean | null }>();
  let totalProfiles = 0;

  for (const slug of sets) {
    let parsed: Parsed[];
    try {
      parsed = await scrapeSet(slug);
    } catch (e) {
      console.log(`  ❌ ${slug}: ${e instanceof Error ? e.message : e}`);
      continue;
    }
    const blocks = new Set(parsed.map((p) => p.regulationMark));
    console.log(
      `  ${slug}: ${parsed.length} printings · bloque(s) ${Array.from(blocks).join(",")} · ${
        parsed.filter((p) => p.standardLegal).length
      } legal Standard`
    );
    totalProfiles += parsed.length;

    for (const p of parsed) {
      const cur = agg.get(p.code) ?? { mark: null, legal: null };
      // marca más alta entre printings
      if (p.regulationMark != null) {
        cur.mark = cur.mark == null ? p.regulationMark : Math.max(cur.mark, p.regulationMark);
      }
      // legal si algún printing es legal (OR, tratando null como desconocido)
      if (p.standardLegal != null) {
        cur.legal = cur.legal ? true : p.standardLegal;
      }
      agg.set(p.code, cur);
    }
    await sleep(700); // cortesía entre requests
  }

  const reprintsLegalB1 = Array.from(agg.values()).filter(
    (v) => v.mark === 1 && v.legal === true
  ).length;
  console.log(
    `\n${totalProfiles} printings → ${agg.size} cartas únicas` +
      ` · ${reprintsLegalB1} bloque-1 legales (reimpresas)`
  );

  // Lo que Limitless no tiene: el bloque por el código (solo OP/EB, ver blockFromCode).
  const dbCodes = (await prisma.card.findMany({ distinct: ["code"], select: { code: true, regulationMark: true } }));
  const fallback = new Map<string, number>();
  for (const { code, regulationMark } of dbCodes) {
    if (agg.has(code) || regulationMark != null) continue;
    const block = blockFromCode(code);
    if (block != null) fallback.set(code, block);
  }
  console.log(`${fallback.size} códigos sin Limitless con bloque por su código: ${Array.from(fallback.keys()).join(", ")}`);
  const noMarkIllegal = Array.from(agg).filter(([, v]) => v.mark == null && v.legal === false).map(([code]) => code);
  console.log(`${noMarkIllegal.length} sin bloque y NO legales en Limitless (se verían): ${noMarkIllegal.join(", ")}`);

  // Comparar nuestra regla con lo que dice Limitless (deberían coincidir).
  const differ = Array.from(agg)
    .filter(([code, v]) => v.legal != null && isStandardLegal(code, v.mark) != null && isStandardLegal(code, v.mark) !== v.legal)
    .map(([code, v]) => `${code} (bloque ${v.mark}, Limitless ${v.legal ? "legal" : "no legal"})`);
  console.log(`${differ.length} difieren de Limitless${differ.length ? ": " + differ.slice(0, 40).join(", ") : ""}`);

  if (dryRun) {
    await prisma.$disconnect();
    return;
  }

  let updated = 0;
  let notFound = 0;
  for (const [code, v] of Array.from(agg)) {
    const res = await prisma.card.updateMany({
      where: { code },
      data: { regulationMark: v.mark, standardLegal: v.legal },
    });
    if (res.count > 0) updated += res.count;
    else notFound += 1;
  }
  for (const [code, block] of Array.from(fallback)) {
    const res = await prisma.card.updateMany({ where: { code, regulationMark: null }, data: { regulationMark: block } });
    updated += res.count;
  }

  console.log(`Actualizadas ${updated} filas · ${notFound} códigos de Limitless sin fila en DB`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
