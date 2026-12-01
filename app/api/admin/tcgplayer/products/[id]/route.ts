export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import {
  getCatalogProduct,
  getCatalogProductPricing,
} from "@/lib/services/tcgCatalogSearch";

/** Detalle de un producto del catálogo local (+ precio actual de tcgcsv). */
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const productId = Number(params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
  }

  try {
    const product = await getCatalogProduct(productId);
    if (!product) {
      return NextResponse.json(
        { error: "Product not found in the TCGplayer catalog" },
        { status: 404 }
      );
    }

    const includePricing =
      req.nextUrl.searchParams.get("includePricing") === "true";
    const pricing = includePricing
      ? await getCatalogProductPricing(product)
      : null;

    return NextResponse.json({ product, pricing }, { status: 200 });
  } catch (error) {
    console.error("[admin/tcgplayer/products] Error:", error);
    return NextResponse.json(
      { error: "Failed to fetch product details" },
      { status: 500 }
    );
  }
}
