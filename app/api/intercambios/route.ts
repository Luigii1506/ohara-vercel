export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { clientIp, rateLimited } from "@/lib/shipping/rateLimit";
import {
  TransferError,
  cancelOwnTransfer,
  createWebTransfer,
  customerOfUser,
  searchRecipients,
  transfersForUser,
} from "@/lib/transfers";
import { liveCustomerId } from "@/lib/customers";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * /intercambios — dar cartas a otro cliente (dueño 2026-12-19). Solo con sesión.
 *   GET           → mis intercambios (los que di y los que me dieron).
 *   GET ?q=texto  → «¿A quién se la das?» (clientes con cuenta de Palmstreet).
 *   POST { op: "create", toCustomerId, items: [{cardId, quantity}], note? } · { op: "cancel", id }
 */
async function sessionUser() {
  const auth = await getAuthenticatedUser();
  if (!auth.success || !auth.user) return null;
  return auth.user as { id: number; name: string | null; image: string | null };
}

const unauthorized = () =>
  NextResponse.json({ error: "Inicia sesión para hacer intercambios." }, { status: 401, headers: NO_STORE });

export async function GET(request: NextRequest) {
  try {
    const user = await sessionUser();
    if (!user) return unauthorized();
    const q = request.nextUrl.searchParams.get("q");
    if (q !== null) {
      if (rateLimited(`intercambios:q:${user.id}:${clientIp(request.headers)}`, 90, 60_000)) {
        return NextResponse.json({ error: "Muchas búsquedas seguidas: espera un minuto." }, { status: 429, headers: NO_STORE });
      }
      const { customerId } = await customerOfUser(user);
      const me = customerId ? (await liveCustomerId(customerId)) ?? customerId : null;
      const recipients = await searchRecipients(q, me ? [me] : []);
      return NextResponse.json({ recipients }, { headers: NO_STORE });
    }
    const data = await transfersForUser(user);
    return NextResponse.json(data, { headers: NO_STORE });
  } catch (error) {
    console.error("[intercambios] GET", error);
    return NextResponse.json({ error: "No pudimos cargar los intercambios" }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await sessionUser();
    if (!user) return unauthorized();
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (body.op === "cancel") {
      await cancelOwnTransfer(user, Number(body.id));
      return NextResponse.json({ ok: true }, { headers: NO_STORE });
    }
    if (rateLimited(`intercambios:create:${user.id}`, 10, 60_000)) {
      return NextResponse.json({ error: "Muchos intercambios seguidos: espera un minuto." }, { status: 429, headers: NO_STORE });
    }
    const transfer = await createWebTransfer(user, {
      toCustomerId: body.toCustomerId,
      items: body.items,
      note: body.note,
    });
    return NextResponse.json({ transfer }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof TransferError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: NO_STORE });
    }
    console.error("[intercambios] POST", error);
    return NextResponse.json({ error: "No pudimos guardar el intercambio" }, { status: 500, headers: NO_STORE });
  }
}
