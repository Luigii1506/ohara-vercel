export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import type { WebUser } from "@/lib/profile/link";
import { addMyAddress, completeMyAddress, getMyAddresses, MyAddressError, useMyAddress } from "@/lib/shipping/myAddresses";
import { rateLimited } from "@/lib/shipping/rateLimit";
import { buyerErrors, buyerMessage } from "@/lib/shipping/address";
import { tx } from "@/lib/i18n/lang";
import { langFromRequest } from "@/lib/i18n/server";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * «Mis direcciones» de /envio (lib/shipping/myAddresses.ts). SOLO con sesión: cada quien ve las suyas, completas.
 *   GET                         → { state: "anon" } | { state: "unlinked" } | { state: "linked", … }
 *   POST op: complete { … }     → llenar lo que le falta a la que se usa (directo)
 *        op: add { address }    → otra dirección (la aprueba Ohara)
 *        op: use { key }        → usar otra de las suyas (la aprueba Ohara)
 */
async function webUser(): Promise<WebUser | null> {
  const auth = await getAuthenticatedUser();
  if (!auth.success || !auth.user) return null;
  return { id: auth.user.id as number, name: auth.user.name ?? null, image: auth.user.image ?? null };
}

export async function GET(request: NextRequest) {
  const lang = langFromRequest(request);
  const user = await webUser();
  if (!user) return NextResponse.json({ state: "anon" }, { headers: NO_STORE });
  try {
    return NextResponse.json(await getMyAddresses(user), { headers: NO_STORE });
  } catch (error) {
    console.error("[envio/mias]", error);
    return NextResponse.json(
      { error: tx(lang, "No pudimos cargar tus direcciones", "We couldn't load your addresses") },
      { status: 500, headers: NO_STORE },
    );
  }
}

export async function POST(request: NextRequest) {
  const lang = langFromRequest(request);
  const user = await webUser();
  if (!user) return NextResponse.json({ error: tx(lang, "Inicia sesión", "Sign in") }, { status: 401, headers: NO_STORE });
  if (rateLimited(`envio-mias:${user.id}`, 20, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: tx(lang, "Demasiados cambios seguidos. Espera unos minutos.", "Too many changes in a row. Wait a few minutes.") },
      { status: 429, headers: NO_STORE },
    );
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: tx(lang, "Datos inválidos", "Invalid data") }, { status: 400, headers: NO_STORE });
  try {
    const result =
      body.op === "complete"
        ? await completeMyAddress(user, body)
        : body.op === "add"
          ? await addMyAddress(user, (body.address ?? {}) as Record<string, unknown>)
          : body.op === "use"
            ? await useMyAddress(user, body.key)
            : null;
    if (!result) return NextResponse.json({ error: "op: complete | add | use" }, { status: 400, headers: NO_STORE });
    if (!result.ok) {
      return NextResponse.json(
        { error: buyerMessage(lang, result.error ?? "Revisa los campos marcados."), errors: buyerErrors(lang, result.errors) },
        { status: 422, headers: NO_STORE },
      );
    }
    return NextResponse.json(await getMyAddresses(user), { headers: NO_STORE });
  } catch (error) {
    if (error instanceof MyAddressError)
      return NextResponse.json({ error: buyerMessage(lang, error.message) }, { status: 409, headers: NO_STORE });
    console.error("[envio/mias]", error);
    return NextResponse.json({ error: tx(lang, "No se pudo guardar", "Couldn't save") }, { status: 500, headers: NO_STORE });
  }
}
