import { NextRequest, NextResponse } from "next/server";
import { getMasterSetViewerId } from "@/lib/master-sets/viewer";
import { getMasterSetDetail } from "@/lib/master-sets/query";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const userId = await getMasterSetViewerId();

    const variantMode = searchParams.get("variantMode") === "all" ? "all" : "base";
    const region = searchParams.get("region") || "all";

    const detail = await getMasterSetDetail(params.slug, {
      userId,
      variantMode,
      region,
    });

    if (!detail) {
      return NextResponse.json(
        { error: "Master set not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(detail);
  } catch (error) {
    console.error("[master-sets/detail] failed", error);
    return NextResponse.json(
      { error: "Failed to load master set detail" },
      { status: 500 }
    );
  }
}
