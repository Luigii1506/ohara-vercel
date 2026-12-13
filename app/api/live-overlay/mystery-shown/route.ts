import { NextRequest, NextResponse } from "next/server";
import { isLiveOverlayTokenValid } from "@/lib/live-overlay/token";
import { markMysteryRevealShown } from "@/lib/live-stream/mystery";

/**
 * El overlay de OBS avisa que mostró un mystery pack (hasta que salió la
 * carta). Lo que nunca se confirma se vuelve a poner en fila solo.
 *   POST { token, id }
 */
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { token?: unknown; id?: unknown };
  const token = typeof body.token === "string" ? body.token : null;
  if (!isLiveOverlayTokenValid(token)) return NextResponse.json({ error: "Invalid overlay token" }, { status: 401 });
  const id = Math.trunc(Number(body.id));
  if (!Number.isFinite(id) || id <= 0) return NextResponse.json({ error: "Falta el id" }, { status: 400 });
  try {
    await markMysteryRevealShown(id, token!.endsWith("-sandbox"));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[overlay] mystery shown failed:", error);
    return NextResponse.json({ error: "No se pudo" }, { status: 500 });
  }
}
