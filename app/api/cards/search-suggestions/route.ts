import { NextRequest, NextResponse } from "next/server";
import { rankTcgSetSuggestions, TCG_SET_KIND_LABEL, TCG_SET_KIND_LABEL_EN } from "@/lib/cards/tcgSetGroups";
import { langFromRequest } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const query = req.nextUrl.searchParams.get("query")?.trim() ?? "";
    const limitParam = Number.parseInt(
      req.nextUrl.searchParams.get("limit") ?? "8",
      10
    );
    const limit = Number.isNaN(limitParam)
      ? 8
      : Math.min(Math.max(limitParam, 1), 12);

    if (query.length < 2) {
      return NextResponse.json({ suggestions: [] }, { status: 200 });
    }

    // Solo los sets «como TCGplayer» (boosters, mazos, pre-release, promos…), con su código; ver lib/cards/tcgSetGroups.ts.
    const suggestions = await rankTcgSetSuggestions(query, limit);

    return NextResponse.json(
      {
        suggestions: suggestions.map((item) => ({
          // El id de nuestro set principal: el servidor lo expande a todo su set de TCGplayer (`setIdsForSearchSet`).
          id: item.primarySetId,
          value: item.code ? `${item.code} ${item.name}` : item.name,
          label: item.name,
          code: item.code,
          kind: (langFromRequest(req) === "en" ? TCG_SET_KIND_LABEL_EN : TCG_SET_KIND_LABEL)[item.kind],
        })),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error building card search suggestions:", error);
    return NextResponse.json(
      { error: "Failed to build search suggestions" },
      { status: 500 }
    );
  }
}
