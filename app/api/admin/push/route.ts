export const dynamic = "force-dynamic";
export const maxDuration = 120;

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { CampaignError, pushOverview, pushPeople, pushPerson, sendBerryTest, sendCampaign } from "@/lib/push/campaigns";
import { savePushSettings } from "@/lib/push/settings";

/**
 * Studio → Notificaciones (solo ADMIN, lo cuida middleware.ts).
 *   GET                         → teléfonos, salud de lo mandado, audiencias, historial y ajustes
 *   GET ?view=people&q=         → personas con notificaciones (y cuántos teléfonos sin cuenta)
 *   GET ?view=person&userId=N   → sus teléfonos, lo que le llegó y su recordatorio de Berries de ahorita
 *   POST op: send { title, body, titleEn?, bodyEn?, url, image?, audience: all | accounts | test | user, userId? }
 *            berry_test { userId } · settings { berries?, game?, prompt? }
 */

const NO_STORE = { "Cache-Control": "no-store" };

async function adminId(): Promise<number | null> {
  const auth = await getAuthenticatedUser();
  return auth.success && auth.user?.role === "ADMIN" ? (auth.user.id as number) : null;
}

const fail = (error: unknown, label: string) => {
  if (error instanceof CampaignError) return NextResponse.json({ error: error.message }, { status: 409, headers: NO_STORE });
  console.error(`[admin/push] ${label}`, error);
  return NextResponse.json({ error: "Algo falló" }, { status: 500, headers: NO_STORE });
};

export async function GET(request: NextRequest) {
  const id = await adminId();
  if (!id) return NextResponse.json({ error: "Solo ADMIN" }, { status: 403, headers: NO_STORE });
  const view = request.nextUrl.searchParams.get("view");
  try {
    if (view === "people") return NextResponse.json(await pushPeople(request.nextUrl.searchParams.get("q") ?? ""), { headers: NO_STORE });
    if (view === "person") {
      const userId = Number(request.nextUrl.searchParams.get("userId"));
      if (!Number.isInteger(userId) || userId <= 0) return NextResponse.json({ error: "Falta userId" }, { status: 400, headers: NO_STORE });
      return NextResponse.json(await pushPerson(userId), { headers: NO_STORE });
    }
    return NextResponse.json(await pushOverview(id), { headers: NO_STORE });
  } catch (error) {
    return fail(error, view ?? "overview");
  }
}

export async function POST(request: NextRequest) {
  const id = await adminId();
  if (!id) return NextResponse.json({ error: "Solo ADMIN" }, { status: 403, headers: NO_STORE });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  try {
    if (body?.op === "settings") return NextResponse.json({ ok: true, settings: await savePushSettings(body) }, { headers: NO_STORE });
    if (body?.op === "send" || body?.op === "berry_test") {
      const campaign = body.op === "send" ? await sendCampaign(body, id) : await sendBerryTest(body.userId, id);
      return NextResponse.json(
        { ok: true, campaign: { id: campaign.id, sent: campaign.sent, failed: campaign.failed, removed: campaign.removed } },
        { headers: NO_STORE },
      );
    }
    return NextResponse.json({ error: "Operación inválida" }, { status: 400, headers: NO_STORE });
  } catch (error) {
    return fail(error, String(body?.op));
  }
}
