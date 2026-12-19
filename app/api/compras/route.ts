export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { hashGuestKey } from "@/lib/lists/claims";
import { purchasesForUsername, purchasesForViewer } from "@/lib/purchases/folderPurchases";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * /compras — cartas compradas en las carpetas.
 *   GET            → las mías (sesión + llave de invitado `x-claim-key` de este navegador), con montos.
 *   GET ?usuario=x → las de ese usuario EXACTO, sin montos ni guía (con freno por IP).
 */
export async function GET(request: NextRequest) {
  try {
    const username = request.nextUrl.searchParams.get("usuario");
    if (username !== null) {
      if (rateLimited(`compras:${clientIp(request.headers)}`, 20, 60_000)) {
        return NextResponse.json({ error: "Muchas búsquedas seguidas: espera un minuto." }, { status: 429, headers: NO_STORE });
      }
      const result = await purchasesForUsername(username);
      return NextResponse.json({ result }, { headers: NO_STORE });
    }
    const auth = await getAuthenticatedUser();
    const userId = auth.success && auth.user ? (auth.user.id as number) : null;
    const guestKey = hashGuestKey(request.headers.get("x-claim-key"));
    const result = await purchasesForViewer({ userId, guestKey });
    return NextResponse.json({ result, loggedIn: userId !== null }, { headers: NO_STORE });
  } catch (error) {
    console.error("[compras]", error);
    return NextResponse.json({ error: "No pudimos cargar las compras" }, { status: 500, headers: NO_STORE });
  }
}
