export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import {
  searchCatalogByFilters,
  type CatalogSearchFilter,
} from "@/lib/services/tcgCatalogSearch";

/** Búsqueda por filtros sobre el catálogo local (mirror de tcgcsv). */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawFilters = body?.filters as CatalogSearchFilter[] | undefined;

    const filters = (rawFilters ?? [])
      .map((filter) => ({
        name: typeof filter?.name === "string" ? filter.name.trim() : "",
        values: Array.isArray(filter?.values)
          ? filter.values.map((value) => String(value).trim()).filter(Boolean)
          : [],
      }))
      .filter(
        (filter) =>
          filter.name &&
          filter.values.length &&
          filter.name.toLowerCase() !== "language"
      );

    if (!filters.length) {
      return NextResponse.json(
        { error: "At least one filter is required" },
        { status: 400 }
      );
    }

    const limit =
      typeof body.limit === "number" && body.limit > 0 && body.limit <= 50
        ? body.limit
        : 50;
    const offset =
      typeof body.offset === "number" && body.offset >= 0 ? body.offset : 0;

    const result = await searchCatalogByFilters(filters, { limit, offset });
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("[admin/tcgplayer/search] Error:", error);
    return NextResponse.json(
      { error: "Failed to search TCGplayer catalog" },
      { status: 500 }
    );
  }
}
