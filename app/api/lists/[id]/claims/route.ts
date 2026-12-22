export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import {
  ClaimError,
  OWNER_CLAIM_OPS,
  applyOwnerOp,
  getClaimsView,
  hashGuestKey,
  sellManually,
  CLAIMS_ADMIN_ONLY,
  claimsAllowedFor,
  type ClaimViewer,
  type OwnerClaimOp,
} from "@/lib/lists/claims";
import { parseCheckoutSettings, withCheckouts } from "@/lib/lists/checkout";
import { IDENTITY_KEY_RE, liveCustomerId, resolveCustomerRef } from "@/lib/customers";
import { getListAccess, type ListCan } from "@/lib/lists/access";
import { langFromRequest } from "@/lib/i18n/server";
import type { Lang } from "@/lib/i18n/lang";
import { buyerMessage } from "@/app/api/lists/buyerMessages";

/**
 * Venta desde una carpeta (ya no hay apartados: solo carrito y pagar).
 *
 *   GET    → estado de la venta (público: qué está ocupado + lo mío;
 *            dueño: además compradores con contacto, totales y quién compró)
 *   PATCH  (dueño) { claimsEnabled?, claimGuestLimit? } → ajustes
 *          (dueño) { op: "paid"|"unpaid"|"release", ids: number[] }
 *          (dueño) { checkoutPassFee? } → sumar la comisión de Mercado Pago al comprador
 *          (dueño) { op: "sell", listCardId, buyer, price? } → vendida a mano a un cliente (pagó por fuera)
 *
 * La vista trae también los links de pago (lib/lists/checkout.ts): el de cada
 * comprador (dueño), el mío y los ajustes de cobro.
 *
 * Invitados (sin cuenta): header `x-claim-key` con la llave de su navegador.
 */

const NO_STORE = { "Cache-Control": "no-store" };

async function context(request: NextRequest, listIdParam: string) {
  const listId = Number(listIdParam);
  if (!Number.isInteger(listId) || listId <= 0) throw new ClaimError("ID de carpeta inválido", 400);
  const auth = await getAuthenticatedUser();
  const userId = auth.success && auth.user ? auth.user.id : null;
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
  // «Dueño» de la venta = el dueño o alguien a quien le compartió con ventas (lib/lists/access.ts).
  const access = list ? await getListAccess(list.id, userId) : null;
  const can = access?.can;
  const isOwner = Boolean(can?.viewSales);
  if (!list || !can?.view) throw new ClaimError("Carpeta no encontrada", 404);
  if (!claimsAllowedFor(list.user?.role)) throw new ClaimError(CLAIMS_ADMIN_ONLY, 403);
  const viewer: ClaimViewer = { userId, guestKey: hashGuestKey(request.headers.get("x-claim-key")) };
  return { list, isOwner, viewer, can: can as ListCan };
}

type Ctx = Awaited<ReturnType<typeof context>>;

/** Vista de la venta + links de pago. */
const viewOf = async ({ list, isOwner, viewer }: Ctx, fresh?: { claimsEnabled: boolean; claimGuestLimit: number | null }) =>
  withCheckouts(
    await getClaimsView({ ...list, ...(fresh ?? {}) }, viewer, isOwner),
    { id: list.id, ownerRole: list.user?.role ?? null },
    viewer,
    isOwner
  );

const fail = (error: unknown, lang: Lang = "es") => {
  if (error instanceof ClaimError) {
    return NextResponse.json({ error: buyerMessage(lang, error.message) }, { status: error.status, headers: NO_STORE });
  }
  console.error("[list-claims]", error);
  return NextResponse.json({ error: buyerMessage(lang, "Error del servidor") }, { status: 500, headers: NO_STORE });
};

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const ctx = await context(request, params.id);
    return NextResponse.json(await viewOf(ctx), { headers: NO_STORE });
  } catch (error) {
    return fail(error, langFromRequest(request));
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const ctx = await context(request, params.id);
    const { list, isOwner, can } = ctx;
    if (!isOwner) throw new ClaimError("Solo el dueño de la carpeta", 403);
    const body = await request.json().catch(() => ({}));
    const need = (perm: keyof ListCan, message: string) => {
      if (!can[perm]) throw new ClaimError(message, 403);
    };

    if (body.op === "sell") {
      need("manageSales", "Tu permiso en esta carpeta no deja manejar las ventas");
      const listCardId = Number(body.listCardId);
      if (!Number.isInteger(listCardId) || listCardId <= 0) throw new ClaimError("Carta inválida", 400);
      const buyer = await buyerOf(body.buyer);
      let price: number | null = null;
      if (body.price !== undefined && body.price !== null && body.price !== "") {
        price = Number(body.price);
        if (!Number.isFinite(price) || price < 0 || price > 1_000_000) throw new ClaimError("Precio inválido", 400);
        price = Math.round(price * 100) / 100;
      }
      const result = await sellManually(list.id, { listCardId, ...buyer, price });
      const view = await viewOf(ctx);
      return NextResponse.json({ ok: true, ...result, view }, { headers: NO_STORE });
    }

    if (body.op !== undefined) {
      need("manageSales", "Tu permiso en esta carpeta no deja manejar las ventas");
      if (!OWNER_CLAIM_OPS.includes(body.op)) throw new ClaimError("Acción inválida", 400);
      const ids = Array.isArray(body.ids) ? body.ids.map(Number) : [];
      const result = await applyOwnerOp(list.id, ids, body.op as OwnerClaimOp);
      const view = await viewOf(ctx);
      return NextResponse.json({ ok: true, ...result, view }, { headers: NO_STORE });
    }

    const data: { claimsEnabled?: boolean; claimGuestLimit?: number | null } = {};
    if (typeof body.claimsEnabled === "boolean") data.claimsEnabled = body.claimsEnabled;
    if (body.claimGuestLimit !== undefined) {
      if (body.claimGuestLimit === null || body.claimGuestLimit === "") data.claimGuestLimit = null;
      else {
        const limit = Math.floor(Number(body.claimGuestLimit));
        if (!Number.isFinite(limit) || limit < 1 || limit > 500) throw new ClaimError("Límite inválido (1–500)", 400);
        data.claimGuestLimit = limit;
      }
    }
    if (Object.keys(data).length) need("editSettings", "Tu permiso en esta carpeta no deja cambiar sus ajustes");
    const checkoutData = parseCheckoutSettings(body);
    if (Object.keys(checkoutData).length) need("payments", "Solo el dueño maneja el cobro de la carpeta");
    if (!Object.keys(data).length && !Object.keys(checkoutData).length) throw new ClaimError("Nada que cambiar", 400);
    const updated = await prisma.userList.update({
      where: { id: list.id },
      data: { ...data, ...checkoutData },
      select: { id: true, claimsEnabled: true, claimGuestLimit: true },
    });
    const view = await viewOf(ctx, updated);
    return NextResponse.json({ ok: true, view }, { headers: NO_STORE });
  } catch (error) {
    return fail(error);
  }
}

const USERNAME_RE = /^[\w.\-\u00C0-\u00FF]{2,40}$/;
const KEY_ORDER = ["ps:", "u:", "g:"];

/**
 * A quién se le vendió: un cliente de Studio (su id), una de sus cuentas ("ps:…") o un usuario de Palmstreet
 * que todavía no es cliente (se crea como `ps:name:<usuario>`, igual que sus compras del live).
 */
async function buyerOf(raw: unknown): Promise<{ buyerKey: string; name: string }> {
  const value = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (!value) throw new ClaimError("Elige a quién se la vendiste", 400);
  let customerId: number | null = null;
  if (/^\d+$/.test(value)) customerId = await liveCustomerId(Number(value));
  else if (IDENTITY_KEY_RE.test(value)) customerId = await resolveCustomerRef(value);
  else {
    const username = value.replace(/^@+/, "");
    if (!USERNAME_RE.test(username)) throw new ClaimError("Escribe su usuario de Palmstreet (sin espacios)", 400);
    customerId = await resolveCustomerRef(`ps:name:${username.toLowerCase()}`, username);
  }
  if (!customerId) throw new ClaimError("No encontré a ese cliente", 404);
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { name: true, identities: { select: { key: true, label: true }, orderBy: { id: "asc" } } },
  });
  if (!customer?.identities.length) throw new ClaimError("No encontré a ese cliente", 404);
  // Palmstreet primero (así lo ve en el live y en Pedidos), luego cuenta web, luego invitado.
  const identity = [...customer.identities].sort(
    (a, b) => KEY_ORDER.findIndex((p) => a.key.startsWith(p)) - KEY_ORDER.findIndex((p) => b.key.startsWith(p))
  )[0];
  const label = identity.key.startsWith("ps:") ? `@${identity.label.replace(/^@+/, "")}` : customer.name;
  return { buyerKey: identity.key, name: label || customer.name };
}
