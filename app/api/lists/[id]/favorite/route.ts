export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, handleAuthError } from "@/lib/auth-helpers";
import { getListAccess, ListAccessError } from "@/lib/lists/access";

/**
 * ★ Carpeta favorita (dueño 2026-12-22): PUT { favorite: boolean }. Solo carpetas que salen en MI /lists: las mías,
 * las que me compartieron (aceptadas) y las Master Set si soy ADMIN. Una pública ajena no (no sale en /lists).
 * Repetir la misma petición no cambia nada.
 */
export async function PUT(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireAuth();
    const listId = Number(params.id);
    const access = await getListAccess(listId, user.id);
    if (!access.list || !access.role) throw new ListAccessError("Lista no encontrada o sin permisos", 404);

    const body = await request.json().catch(() => ({}));
    if (typeof body.favorite !== "boolean") throw new ListAccessError("Falta «favorite»", 400);

    if (body.favorite) {
      await prisma.userListFavorite.upsert({
        where: { userId_listId: { userId: user.id, listId } },
        create: { userId: user.id, listId },
        update: {},
      });
    } else {
      await prisma.userListFavorite.deleteMany({ where: { userId: user.id, listId } });
    }
    return NextResponse.json({ favorite: body.favorite }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAuthError(error);
  }
}
