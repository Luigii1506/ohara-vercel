export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import {
  ClaimError,
  OWNER_CLAIM_OPS,
  applyOwnerOp,
  createClaim,
  getClaimsView,
  hashGuestKey,
  CLAIMS_ADMIN_ONLY,
  claimsAllowedFor,
  type ClaimViewer,
  type OwnerClaimOp,
} from "@/lib/lists/claims";
import { parseCheckoutSettings, withCheckouts } from "@/lib/lists/checkout";

/**
 * Apartados de una carpeta de venta.
 *
 *   GET    → estado de los apartados (público: quién tiene qué + lo mío;
 *            dueño: además compradores con contacto y totales)
 *   POST   { listCardId, name, contact? } → apartar (o entrar a la espera)
 *   PATCH  (dueño) { claimsEnabled?, claimGuestLimit? } → ajustes
 *          (dueño) { op: "paid"|"unpaid"|"release", ids: number[] }
 *          (dueño) { checkoutPassFee? } → sumar la comisión de Mercado Pago al comprador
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
  const isOwner = Boolean(list && userId !== null && list.userId === userId);
  if (!list || (!list.isPublic && !isOwner)) throw new ClaimError("Carpeta no encontrada", 404);
  if (!claimsAllowedFor(list.user?.role)) throw new ClaimError(CLAIMS_ADMIN_ONLY, 403);
  const viewer: ClaimViewer = { userId, guestKey: hashGuestKey(request.headers.get("x-claim-key")) };
  return { list, isOwner, viewer };
}

type Ctx = Awaited<ReturnType<typeof context>>;

/** Vista de apartados + links de pago. */
const viewOf = async ({ list, isOwner, viewer }: Ctx, fresh?: { claimsEnabled: boolean; claimGuestLimit: number | null }) =>
  withCheckouts(
    await getClaimsView({ ...list, ...(fresh ?? {}) }, viewer, isOwner),
    { id: list.id, ownerRole: list.user?.role ?? null },
    viewer,
    isOwner
  );

const fail = (error: unknown) => {
  if (error instanceof ClaimError) {
    return NextResponse.json({ error: error.message }, { status: error.status, headers: NO_STORE });
  }
  console.error("[list-claims]", error);
  return NextResponse.json({ error: "Error del servidor" }, { status: 500, headers: NO_STORE });
};

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const ctx = await context(request, params.id);
    return NextResponse.json(await viewOf(ctx), { headers: NO_STORE });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const ctx = await context(request, params.id);
    const body = await request.json().catch(() => ({}));
    const listCardId = Number(body.listCardId);
    if (!Number.isInteger(listCardId) || listCardId <= 0) throw new ClaimError("Falta la carta", 400);
    const claim = await createClaim(ctx.list, listCardId, ctx.viewer, { name: body.name, contact: body.contact });
    const view = await viewOf(ctx);
    return NextResponse.json({ ok: true, claim, view }, { headers: NO_STORE });
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const ctx = await context(request, params.id);
    const { list, isOwner } = ctx;
    if (!isOwner) throw new ClaimError("Solo el dueño de la carpeta", 403);
    const body = await request.json().catch(() => ({}));

    if (body.op !== undefined) {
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
    const checkoutData = parseCheckoutSettings(body);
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
