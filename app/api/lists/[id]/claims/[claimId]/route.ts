export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { CLAIMS_ADMIN_ONLY, ClaimError, cancelClaim, claimsAllowedFor, getClaimsView, hashGuestKey, type ClaimViewer } from "@/lib/lists/claims";
import { withCheckouts } from "@/lib/lists/checkout";

/**
 * DELETE → quien apartó cancela su apartado (o sale de la espera). Si estaba
 * apartada, sube el siguiente en espera. Invitados: header `x-claim-key`.
 */
export async function DELETE(request: NextRequest, { params }: { params: { id: string; claimId: string } }) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const listId = Number(params.id);
    const claimId = Number(params.claimId);
    if (!Number.isInteger(listId) || !Number.isInteger(claimId)) throw new ClaimError("ID inválido", 400);
    const auth = await getAuthenticatedUser();
    const userId = auth.success && auth.user ? auth.user.id : null;
    const viewer: ClaimViewer = { userId, guestKey: hashGuestKey(request.headers.get("x-claim-key")) };
    const list = await prisma.userList.findUnique({
      where: { id: listId },
      select: {
        id: true,
        userId: true,
        isPublic: true,
        claimsEnabled: true,
        claimGuestLimit: true,
        user: { select: { role: true } },
      },
    });
    const isOwner = Boolean(list && userId !== null && list.userId === userId);
    if (!list || (!list.isPublic && !isOwner)) throw new ClaimError("Carpeta no encontrada", 404);
    if (!claimsAllowedFor(list.user?.role)) throw new ClaimError(CLAIMS_ADMIN_ONLY, 403);
    await cancelClaim(list.id, claimId, viewer);
    const view = await withCheckouts(
      await getClaimsView(list, viewer, isOwner),
      { id: list.id, ownerRole: list.user?.role ?? null },
      viewer,
      isOwner
    );
    return NextResponse.json({ ok: true, view }, { headers });
  } catch (error) {
    if (error instanceof ClaimError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    console.error("[list-claims] cancel", error);
    return NextResponse.json({ error: "Error del servidor" }, { status: 500, headers });
  }
}
