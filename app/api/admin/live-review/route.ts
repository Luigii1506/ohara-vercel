import { NextRequest, NextResponse } from "next/server";
import { loadLiveReview } from "@/lib/live-stream/liveReview";

/** «Revisar live» (el middleware exige ADMIN): GET ?liveId=… → video, chat/voz con su segundo, órdenes, números y resumen. */
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const liveId = request.nextUrl.searchParams.get("liveId") ?? "";
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(liveId)) return NextResponse.json({ error: "liveId inválido" }, { status: 400 });
  const review = await loadLiveReview(liveId);
  if (!review) return NextResponse.json({ error: "No encontré ese live" }, { status: 404 });
  return NextResponse.json(review);
}
