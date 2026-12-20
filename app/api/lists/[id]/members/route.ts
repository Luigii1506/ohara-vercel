export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { requireAuth, handleAuthError } from "@/lib/auth-helpers";
import { ListAccessError, requireListCan } from "@/lib/lists/access";
import { inviteToList, listMembers, lookupUserByEmail, removeMember, setMemberRole } from "@/lib/lists/sharing";

/**
 * Compartir la carpeta (lib/lists/sharing.ts). Solo el dueño:
 *   GET                                   → quién tiene acceso
 *   POST   { email, preview: true }       → ¿quién es? (nombre y foto, para confirmar antes de invitar)
 *   POST   { email, role }                → invitar (o cambiar el permiso de la invitación)
 *   PATCH  { userId, role }               → cambiar permiso
 *   DELETE ?userId=N | ?userId=self       → quitar acceso. La persona misma puede salir («self»).
 */

const NO_STORE = { "Cache-Control": "no-store" };
const idOf = (raw: string) => Number(raw);

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireAuth();
    const listId = idOf(params.id);
    await requireListCan(listId, user.id, "share");
    return NextResponse.json({ members: await listMembers(listId) }, { headers: NO_STORE });
  } catch (error) {
    return handleAuthError(error);
  }
}

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireAuth();
    const listId = idOf(params.id);
    await requireListCan(listId, user.id, "share");
    const body = await request.json().catch(() => ({}));
    if (body.preview) {
      const found = await lookupUserByEmail(body.email);
      if (found.id === user.id) throw new ListAccessError("Ese eres tú", 400);
      return NextResponse.json({ user: { name: found.name, image: found.image } }, { headers: NO_STORE });
    }
    const result = await inviteToList(listId, user.id, body.email, body.role);
    return NextResponse.json({ ok: true, ...result, members: await listMembers(listId) }, { headers: NO_STORE });
  } catch (error) {
    return handleAuthError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireAuth();
    const listId = idOf(params.id);
    await requireListCan(listId, user.id, "share");
    const body = await request.json().catch(() => ({}));
    await setMemberRole(listId, Number(body.userId), body.role);
    return NextResponse.json({ ok: true, members: await listMembers(listId) }, { headers: NO_STORE });
  } catch (error) {
    return handleAuthError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireAuth();
    const listId = idOf(params.id);
    const raw = request.nextUrl.searchParams.get("userId");
    const target = raw === "self" ? user.id : Number(raw);
    if (!Number.isInteger(target) || target <= 0) throw new ListAccessError("Falta a quién", 400);
    // Salir de una carpeta compartida (o rechazar) = tu propio userId; quitar a otro = solo el dueño.
    if (target !== user.id) await requireListCan(listId, user.id, "share");
    await removeMember(listId, target);
    const members = target === user.id ? [] : await listMembers(listId);
    return NextResponse.json({ ok: true, members }, { headers: NO_STORE });
  } catch (error) {
    return handleAuthError(error);
  }
}
