export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { requireAuth, handleAuthError } from "@/lib/auth-helpers";
import { ListAccessError } from "@/lib/lists/access";
import { acceptInvite, pendingInvitesFor, removeMember } from "@/lib/lists/sharing";

/**
 * Mis invitaciones a carpetas compartidas (lib/lists/sharing.ts).
 *   GET                              → las que no he contestado
 *   POST { listId, accept: boolean } → aceptar (me sale en /lists) o rechazar (se borra)
 */
export async function GET() {
  try {
    const user = await requireAuth();
    return NextResponse.json({ invites: await pendingInvitesFor(user.id) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAuthError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json().catch(() => ({}));
    const listId = Number(body.listId);
    if (!Number.isInteger(listId) || listId <= 0) throw new ListAccessError("Carpeta inválida", 400);
    if (body.accept === true) await acceptInvite(listId, user.id);
    else await removeMember(listId, user.id);
    return NextResponse.json({ ok: true, invites: await pendingInvitesFor(user.id) });
  } catch (error) {
    return handleAuthError(error);
  }
}
