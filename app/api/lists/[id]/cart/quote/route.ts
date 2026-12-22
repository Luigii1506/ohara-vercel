export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { listCan } from "@/lib/lists/access";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { CLAIMS_ADMIN_ONLY, ClaimError, claimsAllowedFor, hashGuestKey, type ClaimViewer } from "@/lib/lists/claims";
import { quoteCart } from "@/lib/lists/checkout";
import { langFromRequest } from "@/lib/i18n/server";
import { buyerMessage } from "@/app/api/lists/buyerMessages";

/**
 * POST { listCardIds } → el carrito en pesos: cuáles se pueden comprar (y por
 * qué no las otras), el dólar de hoy, la comisión y el total. No bloquea nada.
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
      select: { id: true, userId: true, isPublic: true, user: { select: { role: true } } },
    });
    const isOwner = Boolean(list && userId !== null && list.userId === userId);
    // Privada: solo quien tiene acceso (dueño o compartida, lib/lists/access.ts).
    if (!list || (!list.isPublic && !(await listCan(list.id, userId, "view")))) throw new ClaimError("Carpeta no encontrada", 404);
    if (!claimsAllowedFor(list.user?.role)) throw new ClaimError(CLAIMS_ADMIN_ONLY, 403);
    const viewer: ClaimViewer = { userId, guestKey: hashGuestKey(request.headers.get("x-claim-key")) };
    const body = await request.json().catch(() => ({}));
    const quote = await quoteCart({ id: list.id, ownerRole: list.user?.role ?? null }, viewer, body.listCardIds);
    return NextResponse.json(quote, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof ClaimError)
      return NextResponse.json({ error: buyerMessage(lang, error.message) }, { status: error.status, headers: NO_STORE });
    console.error("[list-cart] quote", error);
    return NextResponse.json({ error: buyerMessage(lang, "Error del servidor") }, { status: 500, headers: NO_STORE });
  }
}
