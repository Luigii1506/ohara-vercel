export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { listCan } from "@/lib/lists/access";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { CLAIMS_ADMIN_ONLY, ClaimError, claimsAllowedFor, hashGuestKey, type ClaimViewer } from "@/lib/lists/claims";
import { checkoutCart } from "@/lib/lists/checkout";
import { FxUnavailableError } from "@/lib/fx/usdMxn";
import { langFromRequest } from "@/lib/i18n/server";
import { buyerMessage } from "@/app/api/lists/buyerMessages";

/**
 * Carrito de una carpeta de venta (con o sin cuenta): pagar al momento.
 *
 *   POST { listCardIds, name, contact? } → bloquea esas cartas unos minutos y
 *        devuelve el token de su link de pago (/pago/<token>). Todo o nada:
 *        409 si alguna ya no está libre (dice cuál).
 *
 * Sin cuenta: header `x-claim-key` con la llave del navegador.
 */
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const lang = langFromRequest(request);
  try {
    const listId = Number(params.id);
    if (!Number.isInteger(listId) || listId <= 0) throw new ClaimError("ID de carpeta inválido", 400);
    const auth = await getAuthenticatedUser();
    const userId = auth.success && auth.user ? auth.user.id : null;
    const list = await prisma.userList.findUnique({
      where: { id: listId },
      select: { id: true, userId: true, isPublic: true, claimsEnabled: true, user: { select: { role: true } } },
    });
    const isOwner = Boolean(list && userId !== null && list.userId === userId);
    // Privada: solo quien tiene acceso (dueño o compartida, lib/lists/access.ts).
    if (!list || (!list.isPublic && !(await listCan(list.id, userId, "view")))) throw new ClaimError("Carpeta no encontrada", 404);
    if (!claimsAllowedFor(list.user?.role)) throw new ClaimError(CLAIMS_ADMIN_ONLY, 403);
    if (isOwner) throw new ClaimError("Es tu carpeta: no puedes comprarte a ti mismo", 409);
    const viewer: ClaimViewer = { userId, guestKey: hashGuestKey(request.headers.get("x-claim-key")) };
    const body = await request.json().catch(() => ({}));
    const checkout = await checkoutCart(
      { id: list.id, claimsEnabled: list.claimsEnabled, ownerRole: list.user?.role ?? null },
      viewer,
      body.listCardIds,
      { name: body.name, contact: body.contact }
    );
    return NextResponse.json({ ok: true, token: checkout.token }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof ClaimError || error instanceof FxUnavailableError) {
      const status = error instanceof ClaimError ? error.status : 503;
      return NextResponse.json({ error: buyerMessage(lang, error.message) }, { status, headers: NO_STORE });
    }
    console.error("[list-cart]", error);
    return NextResponse.json({ error: buyerMessage(lang, "Error del servidor") }, { status: 500, headers: NO_STORE });
  }
}
