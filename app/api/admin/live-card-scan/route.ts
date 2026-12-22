export const dynamic = "force-dynamic";
export const maxDuration = 30;

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  findCandidates,
  parseScanSets,
  pickVariant,
  preprocessImage,
  recognizeCard,
  variantGroup,
  type CardCandidate,
} from "@/lib/cards/scanIdentify";
import { getUsdMxnRate } from "@/lib/fx/usdMxn";
import { createScanSample } from "@/lib/cards/scanIndex";

/**
 * Escáner en vivo (/studio/en-vivo/escaner). Dos pasos para que la etiqueta salga rápido:
 *
 * - `mode=read` file=<recorte de la cámara> → Claude lee la carta. Devuelve la
 *   carta si no hay duda, o las versiones a comparar (`versions`). Sin carta →
 *   `card: null, versions: []`.
 * - `mode=pick` file=<mismo recorte> ids=1,2,3 → Claude compara el arte contra
 *   esas versiones y devuelve la que es.
 * - `sets=OP18,EB05` (opcional): solo busca en esos sets (lo que se está abriendo);
 *   si nada convence ahí, busca en todo.
 *
 * - GET `?ids=` → cartas por id (la huella ya decidió; sin Claude).
 *
 * Las cartas vienen con la forma de `show_card` del overlay.
 *
 * Cada `mode=read` guarda la foto del recuadro (R2 privado) como `CardScanSample` (`sampleId` en la respuesta,
 * en paralelo con Claude: no suma tiempo) para medir la huella de imagen contra Claude.
 */
const MAX_FILE_SIZE_BYTES = 6 * 1024 * 1024;
const NO_STORE = { "Cache-Control": "no-store" };

const toOverlayCard = (c: CardCandidate) => ({
  id: String(c.id),
  name: c.name,
  code: c.code,
  imageUrl: c.src,
  rarity: c.rarity,
  setTitle: c.setTitle,
  alternateArt: c.alternateArt,
  // Market por defecto; la página pone el que eligió el dueño (Market o Median) antes de mandarla.
  price: c.marketPrice,
  marketPrice: c.marketPrice,
  medianPrice: c.midPrice,
  priceCurrency: c.priceCurrency ?? "USD",
  region: c.region,
});

export type LiveScanCard = ReturnType<typeof toOverlayCard>;

const CARD_SELECT = {
  id: true, name: true, code: true, setCode: true, rarity: true, region: true,
  language: true, src: true, alternateArt: true, marketPrice: true, midPrice: true, priceCurrency: true,
  sets: { take: 1, select: { set: { select: { title: true } } } },
} as const;

/** Cartas por id, en ese orden, con la forma del overlay (la huella ya decidió cuál es). */
async function cardsById(ids: number[]): Promise<CardCandidate[]> {
  const cards = await prisma.card.findMany({ where: { id: { in: ids } }, select: CARD_SELECT });
  return ids
    .map((id) => cards.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .map((c) => ({
      ...c,
      src: c.src.trim(),
      setTitle: c.sets[0]?.set.title ?? null,
      marketPrice: c.marketPrice === null ? null : Number(c.marketPrice),
      midPrice: c.midPrice === null ? null : Number(c.midPrice),
      confidence: 0,
      reasons: [],
    }));
}

/**
 * GET `?ids=1,2,3` → esas cartas (la primera = la que eligió la huella; las demás, sus versiones) + USD/MXN.
 * Es lo que usa «Huella primero»: sin Claude, solo la BD (~100 ms).
 */
export async function GET(request: NextRequest) {
  const ids = String(request.nextUrl.searchParams.get("ids") ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 16);
  if (!ids.length) return NextResponse.json({ error: "Faltan las cartas" }, { status: 400, headers: NO_STORE });
  const [cards, rate] = await Promise.all([cardsById(ids), getUsdMxnRate().catch(() => null)]);
  return NextResponse.json({ cards: cards.map(toOverlayCard), usdMxn: rate?.rate ?? null }, { headers: NO_STORE });
}

async function readImage(form: FormData) {
  const file = form.get("file");
  if (!(file instanceof File) || !file.type.startsWith("image/")) throw new BadInput("Falta la imagen");
  if (file.size > MAX_FILE_SIZE_BYTES) throw new BadInput("Imagen muy grande");
  const original = Buffer.from(await file.arrayBuffer());
  return { ...(await preprocessImage(original)), original };
}

class BadInput extends Error {}

export async function POST(request: NextRequest) {
  const started = Date.now();
  try {
    const form = await request.formData();
    const mode = form.get("mode") === "pick" ? "pick" : "read";
    const image = await readImage(form);

    if (mode === "pick") {
      const ids = String(form.get("ids") ?? "")
        .split(",")
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0)
        .slice(0, 16);
      if (ids.length < 2) throw new BadInput("Faltan las versiones");
      const options = await cardsById(ids);
      const pick = await pickVariant(image.buffer, options);
      const chosen = options.find((o) => o.id === pick.cardId) ?? null;
      return NextResponse.json(
        {
          card: chosen ? toOverlayCard(chosen) : null,
          confidence: pick.confidence,
          timings: { totalMs: Date.now() - started },
        },
        { headers: NO_STORE }
      );
    }

    const rateP = getUsdMxnRate().catch(() => null);
    const scope = { sets: parseScanSets(form.get("sets")) };
    const source = String(form.get("source") ?? "") || null;
    const sampleP = createScanSample({ image: image.original, sets: scope.sets ?? [], source });
    const recognition = await recognizeCard(image.buffer, scope);
    const candidates = await findCandidates(recognition, 40, scope);
    const group = variantGroup(candidates, recognition);
    const [rate, sampleId] = await Promise.all([rateP, sampleP]);
    return NextResponse.json(
      {
        sampleId,
        // Una sola opción: ya es la carta. Varias: hay que comparar (mode=pick).
        card: group.length === 1 ? toOverlayCard(group[0]) : null,
        versions: group.map(toOverlayCard),
        recognition,
        usdMxn: rate?.rate ?? null,
        timings: { totalMs: Date.now() - started },
      },
      { headers: NO_STORE }
    );
  } catch (error: any) {
    if (error instanceof BadInput) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE });
    }
    console.error("[live-card-scan]", error);
    return NextResponse.json(
      { error: error?.message || "No se pudo identificar la carta" },
      { status: 500, headers: NO_STORE }
    );
  }
}
