export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { ClaimError, getClaimsView, hashGuestKey, type ClaimViewer } from "@/lib/lists/claims";
import { cancelCheckout, withCheckouts } from "@/lib/lists/checkout";

/** PATCH (dueño) { op: "cancel" } → el link deja de servir. */
const NO_STORE = { "Cache-Control": "no-store" };

export async function PATCH(request: NextRequest, { params }: { params: { id: string; checkoutId: string } }) {
  try {
    const listId = Number(params.id);
    const checkoutId = Number(params.checkoutId);
    if (!Number.isInteger(listId) || !Number.isInteger(checkoutId)) throw new ClaimError("ID inválido", 400);
    const auth = await getAuthenticatedUser();
    const userId = auth.success && auth.user ? auth.user.id : null;
    const list = await prisma.userList.findUnique({
      where: { id: listId },
      select: { id: true, userId: true, claimsEnabled: true, claimGuestLimit: true, user: { select: { role: true } } },
    });
    if (!list || userId === null || list.userId !== userId) throw new ClaimError("Solo el dueño de la carpeta", 403);
    const body = await request.json().catch(() => ({}));
    if (body.op === "cancel") await cancelCheckout(list.id, checkoutId);
    else throw new ClaimError("Acción inválida", 400);
    const viewer: ClaimViewer = { userId, guestKey: hashGuestKey(request.headers.get("x-claim-key")) };
    const view = await withCheckouts(
      await getClaimsView(list, viewer, true),
      { id: list.id, ownerRole: list.user?.role ?? null },
      viewer,
      true
    );
    return NextResponse.json({ ok: true, view }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof ClaimError) return NextResponse.json({ error: error.message }, { status: error.status, headers: NO_STORE });
    console.error("[list-checkout] patch", error);
    return NextResponse.json({ error: "Error del servidor" }, { status: 500, headers: NO_STORE });
  }
}
