export const dynamic = "force-dynamic";
export const maxDuration = 120;

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { CampaignError, pushOverview, sendCampaign } from "@/lib/push/campaigns";

/**
 * Studio → Notificaciones (solo ADMIN, lo cuida middleware.ts).
 *   GET  → teléfonos suscritos, cuántos por audiencia e historial de envíos
 *   POST { op: "send", title, body, titleEn?, bodyEn?, url, image?, audience: all | accounts | test }
 */

const NO_STORE = { "Cache-Control": "no-store" };

async function adminId(): Promise<number | null> {
  const auth = await getAuthenticatedUser();
  return auth.success && auth.user?.role === "ADMIN" ? (auth.user.id as number) : null;
}

export async function GET() {
  const id = await adminId();
  if (!id) return NextResponse.json({ error: "Solo ADMIN" }, { status: 403, headers: NO_STORE });
  try {
    return NextResponse.json(await pushOverview(id), { headers: NO_STORE });
  } catch (error) {
    console.error("[admin/push]", error);
    return NextResponse.json({ error: "Algo falló" }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(request: NextRequest) {
  const id = await adminId();
  if (!id) return NextResponse.json({ error: "Solo ADMIN" }, { status: 403, headers: NO_STORE });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || body.op !== "send") return NextResponse.json({ error: "Operación inválida" }, { status: 400, headers: NO_STORE });
  try {
    const campaign = await sendCampaign(body, id);
    return NextResponse.json({ ok: true, campaign: { id: campaign.id, sent: campaign.sent, failed: campaign.failed, removed: campaign.removed } }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof CampaignError) return NextResponse.json({ error: error.message }, { status: 409, headers: NO_STORE });
    console.error("[admin/push] send", error);
    return NextResponse.json({ error: "No se pudo mandar" }, { status: 500, headers: NO_STORE });
  }
}
