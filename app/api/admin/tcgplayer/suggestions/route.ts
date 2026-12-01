export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSuggestionsForCard } from "@/lib/services/tcgCatalogSearch";

/**
 * GET /api/admin/tcgplayer/suggestions?cardId=123
 * Productos del catálogo con el mismo código que la carta (link en 1 clic).
 */
export async function GET(req: NextRequest) {
  const cardId = Number(req.nextUrl.searchParams.get("cardId"));
  if (!Number.isInteger(cardId) || cardId <= 0) {
    return NextResponse.json({ error: "Invalid card id" }, { status: 400 });
  }

  try {
    const card = await prisma.card.findUnique({
      where: { id: cardId },
      select: { id: true, code: true, alternateArt: true, region: true },
    });
    if (!card) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }

    const results = await getSuggestionsForCard(card);
    return NextResponse.json({ region: card.region, results }, { status: 200 });
  } catch (error) {
    console.error("[admin/tcgplayer/suggestions] Error:", error);
    return NextResponse.json(
      { error: "Failed to load suggestions" },
      { status: 500 }
    );
  }
}
