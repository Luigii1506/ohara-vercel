export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { searchCatalogByText } from "@/lib/services/tcgCatalogSearch";

/** Búsqueda por texto sobre el catálogo local (mirror de tcgcsv). */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const searchText =
      typeof body?.searchText === "string" ? body.searchText.trim() : "";
    if (!searchText) {
      return NextResponse.json(
        { error: "Search text is required" },
        { status: 400 }
      );
    }

    const limit =
      typeof body.limit === "number" && body.limit > 0 && body.limit <= 50
        ? body.limit
        : 50;
    const offset =
      typeof body.offset === "number" && body.offset >= 0 ? body.offset : 0;

    const result = await searchCatalogByText(searchText, { limit, offset });
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("[admin/tcgplayer/search-by-name] Error:", error);
    return NextResponse.json(
      { error: "Failed to search TCGplayer catalog" },
      { status: 500 }
    );
  }
}
