import { NextRequest, NextResponse } from "next/server";
import { syncReleaseOrder } from "@/lib/cards/releaseOrderSync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Cada hora: fecha de salida de cada set → orden «más nuevas primero» (`Card.releaseRank`). */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await syncReleaseOrder();
    if (result.error) console.error("[release-order] Limitless:", result.error);
    return NextResponse.json(result);
  } catch (error) {
    console.error("[release-order]", error);
    return NextResponse.json({ error: "No se pudo ordenar" }, { status: 500 });
  }
}
