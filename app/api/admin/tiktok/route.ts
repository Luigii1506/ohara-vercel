import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { getTikTokStatus, watchTikTok } from "@/lib/live-overlay/tiktokControl";
import { tiktokCaptureSummary } from "@/lib/tiktok/sellerCapture";
import { tiktokStatusWithDefault } from "@/lib/tiktok/defaultAccount";

export const dynamic = "force-dynamic";

/**
 * Studio → Ajustes → TikTok (dueño 2026-12-24). GET: estado de la conexión del worker con TikTok. POST
 * `{ op: "watch", username, enabled }` = conectarse solo cuando la cuenta entre en vivo (y revisar ya). Los lives y
 * comentarios guardados se ven en Historial de lives (platform "tiktok"). GET también trae `capture`: lo que la
 * extensión guardó de TikTok Shop en «modo aprender» (lib/tiktok/sellerCapture).
 */

const requireAdmin = async (request: NextRequest) => {
  const session = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
  return !!session?.email && session.role === "ADMIN";
};

async function connection() {
  const token = getLiveOverlayToken();
  if (!token) return { ok: false, connected: false, username: null, error: "Falta LIVE_OVERLAY_TOKEN" };
  try {
    // Nunca configurada → se prende sola con @ohara.tcg (lib/tiktok/defaultAccount).
    return (await tiktokStatusWithDefault()) ?? (await getTikTokStatus(token));
  } catch (error) {
    return { ok: false, connected: false, username: null, error: String(error) };
  }
}

export async function GET(request: NextRequest) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [status, capture] = await Promise.all([connection(), tiktokCaptureSummary().catch(() => null)]);
  return NextResponse.json({ status, capture });
}

export async function POST(request: NextRequest) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { op?: string; username?: string; enabled?: boolean };
  if (body.op !== "watch") return NextResponse.json({ error: "Operación desconocida" }, { status: 400 });

  const username = String(body.username ?? "").trim().replace(/^@+/, "");
  const enabled = body.enabled !== false;
  if (enabled && !/^[A-Za-z0-9._]{2,24}$/.test(username)) {
    return NextResponse.json({ error: "Escribe tu @ de TikTok" }, { status: 400 });
  }
  const token = getLiveOverlayToken();
  if (!token) return NextResponse.json({ error: "Falta LIVE_OVERLAY_TOKEN" }, { status: 500 });
  try {
    await watchTikTok(token, username, enabled);
  } catch (error) {
    const message = String(error).includes("404")
      ? "El worker de Cloudflare es la versión vieja: despliégalo (cloudflare-live → npm run deploy)"
      : `No se pudo hablar con el worker: ${String(error)}`;
    return NextResponse.json({ error: message }, { status: 502 });
  }
  return NextResponse.json({ ok: true, status: await connection() });
}
