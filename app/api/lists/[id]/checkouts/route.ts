export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { ClaimError, getClaimsView, hashGuestKey, type ClaimViewer } from "@/lib/lists/claims";
import { createCheckout, withCheckouts } from "@/lib/lists/checkout";
import { FxUnavailableError } from "@/lib/fx/usdMxn";

/**
 * POST (dueño) { buyerKey } → link de pago con las cartas apartadas de ese
 * comprador (reemplaza el pendiente anterior). Devuelve el cobro y la vista.
 */
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const listId = Number(params.id);
    if (!Number.isInteger(listId) || listId <= 0) throw new ClaimError("ID de carpeta inválido", 400);
    const auth = await getAuthenticatedUser();
    const userId = auth.success && auth.user ? auth.user.id : null;
    const list = await prisma.userList.findUnique({
      where: { id: listId },
      select: { id: true, userId: true, claimsEnabled: true, claimGuestLimit: true, user: { select: { role: true } } },
    });
    if (!list || userId === null || list.userId !== userId) throw new ClaimError("Solo el dueño de la carpeta", 403);
    const body = await request.json().catch(() => ({}));
    const buyerKey = typeof body.buyerKey === "string" ? body.buyerKey : "";
    const checkout = await createCheckout(list, buyerKey);
    const viewer: ClaimViewer = { userId, guestKey: hashGuestKey(request.headers.get("x-claim-key")) };
    const view = await withCheckouts(
      await getClaimsView(list, viewer, true),
      { id: list.id, ownerRole: list.user?.role ?? null },
      viewer,
      true
    );
    return NextResponse.json({ ok: true, checkout, view }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof ClaimError || error instanceof FxUnavailableError) {
      const status = error instanceof ClaimError ? error.status : 503;
      return NextResponse.json({ error: error.message }, { status, headers: NO_STORE });
    }
    console.error("[list-checkout] create", error);
    return NextResponse.json({ error: "Error del servidor" }, { status: 500, headers: NO_STORE });
  }
}
