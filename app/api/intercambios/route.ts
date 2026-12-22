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
import { langFromRequest } from "@/lib/i18n/server";
import type { Lang } from "@/lib/i18n/lang";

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

/** Lo que ve la persona en /intercambios, en el idioma de la página (lo que no está aquí sale tal cual). */
const MESSAGES_EN: Record<string, string> = {
  "Inicia sesión para hacer intercambios.": "Sign in to make trades.",
  "Muchas búsquedas seguidas: espera un minuto.": "Too many searches in a row: wait a minute.",
  "Muchos intercambios seguidos: espera un minuto.": "Too many trades in a row: wait a minute.",
  "No pudimos cargar los intercambios": "We couldn’t load the trades",
  "No pudimos guardar el intercambio": "We couldn’t save the trade",
  "Elige al menos una carta.": "Choose at least one card.",
  "Alguna carta ya no existe: vuelve a elegirla.": "A card no longer exists: choose it again.",
  "No te puedes dar cartas a ti mismo.": "You can’t give cards to yourself.",
  "No encontramos a esa persona.": "We couldn’t find that person.",
  "No pudimos encontrar tu cuenta.": "We couldn’t find your account.",
  "Esa persona no está registrada: no le puedes dar cartas todavía.": "That person isn’t registered: you can’t give them cards yet.",
  "Ese intercambio ya no se puede cancelar (el dueño ya lo tomó).": "That trade can’t be cancelled anymore (the owner already took it).",
  "No existe ese intercambio.": "That trade doesn’t exist.",
};

function msg(lang: Lang, text: string) {
  if (lang !== "en") return text;
  const max = /^Máximo (\d+) cartas distintas por intercambio\.$/.exec(text);
  if (max) return `Up to ${max[1]} different cards per trade.`;
  return MESSAGES_EN[text] ?? text;
}

const unauthorized = (lang: Lang) =>
  NextResponse.json({ error: msg(lang, "Inicia sesión para hacer intercambios.") }, { status: 401, headers: NO_STORE });

export async function GET(request: NextRequest) {
  const lang = langFromRequest(request);
  try {
    const user = await sessionUser();
    if (!user) return unauthorized(lang);
    const q = request.nextUrl.searchParams.get("q");
    if (q !== null) {
      if (rateLimited(`intercambios:q:${user.id}:${clientIp(request.headers)}`, 90, 60_000)) {
        return NextResponse.json({ error: msg(lang, "Muchas búsquedas seguidas: espera un minuto.") }, { status: 429, headers: NO_STORE });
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
    return NextResponse.json({ error: msg(lang, "No pudimos cargar los intercambios") }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(request: NextRequest) {
  const lang = langFromRequest(request);
  try {
    const user = await sessionUser();
    if (!user) return unauthorized(lang);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (body.op === "cancel") {
      await cancelOwnTransfer(user, Number(body.id));
      return NextResponse.json({ ok: true }, { headers: NO_STORE });
    }
    if (rateLimited(`intercambios:create:${user.id}`, 10, 60_000)) {
      return NextResponse.json({ error: msg(lang, "Muchos intercambios seguidos: espera un minuto.") }, { status: 429, headers: NO_STORE });
    }
    const transfer = await createWebTransfer(user, {
      toCustomerId: body.toCustomerId,
      items: body.items,
      note: body.note,
    });
    return NextResponse.json({ transfer }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof TransferError) {
      return NextResponse.json({ error: msg(lang, error.message) }, { status: error.status, headers: NO_STORE });
    }
    console.error("[intercambios] POST", error);
    return NextResponse.json({ error: msg(lang, "No pudimos guardar el intercambio") }, { status: 500, headers: NO_STORE });
  }
}
