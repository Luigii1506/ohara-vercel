export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { ClaimError, hashGuestKey, type ClaimViewer } from "@/lib/lists/claims";
import { checkoutForViewer } from "@/lib/lists/checkout";
import { FxUnavailableError } from "@/lib/fx/usdMxn";

/**
 * POST → el comprador paga lo que tiene apartado: devuelve su link de pago
 * (reutiliza el pendiente si sigue igual). Con cuenta o, sin cuenta, con el
 * header `x-claim-key` de su navegador.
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
      select: { id: true, userId: true, isPublic: true, user: { select: { role: true } } },
    });
    const isOwner = Boolean(list && userId !== null && list.userId === userId);
    if (!list || (!list.isPublic && !isOwner)) throw new ClaimError("Carpeta no encontrada", 404);
    const viewer: ClaimViewer = { userId, guestKey: hashGuestKey(request.headers.get("x-claim-key")) };
    const checkout = await checkoutForViewer({ id: list.id, ownerRole: list.user?.role ?? null }, viewer);
    return NextResponse.json({ ok: true, token: checkout.token }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof ClaimError || error instanceof FxUnavailableError) {
      const status = error instanceof ClaimError ? error.status : 503;
      return NextResponse.json({ error: error.message }, { status, headers: NO_STORE });
    }
    console.error("[list-checkout] buyer", error);
    return NextResponse.json({ error: "Error del servidor" }, { status: 500, headers: NO_STORE });
  }
}
