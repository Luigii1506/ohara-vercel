import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  CART_HOLD_MS,
  CART_PRESENCE_MS,
  ClaimError,
  applyOwnerOp,
  cartBlockedReason,
  cartLines,
  expireClaims,
  holdCart,
  priceOf,
  releaseCartHolds,
  reviveExpiredForPayment,
  type ClaimViewer,
  type ClaimsView,
} from "@/lib/lists/claims";
import { getUsdMxnRate } from "@/lib/fx/usdMxn";
import {
  createPreference,
  getPayment,
  grossUpForFee,
  isMercadoPagoConfigured,
  searchPaymentsByReference,
  type MercadoPagoPayment,
} from "@/lib/payments/mercadopago";
import {
  type CartQuote,
  type CheckoutItem,
  type CheckoutQuote,
  type CheckoutSettings,
  type CheckoutStatus,
  type CheckoutSummary,
  type PublicCheckout,
} from "@/lib/lists/checkoutTypes";

/**
 * Cobro de apartados (link de pago).
 *
 *   1. El dueño toca "Link de pago" en un comprador: se congela un cobro con
 *      sus cartas apartadas, el precio de cada una (USD), el tipo de cambio del
 *      día y el total en pesos. Vence en 72 h. Uno pendiente por comprador
 *      (generar otro cancela el anterior).
 *   2. El comprador abre /pago/<token>: ve cartas, USD, tipo de cambio, total
 *      MXN y paga con Mercado Pago (Checkout Pro).
 *   3. Mercado Pago avisa (webhook) → volvemos a pedir el pago a su API y, si
 *      está aprobado por el total, el cobro queda PAID y sus apartados pagados
 *      (la carta queda vendida, igual que el botón "Pagó todo").
 *
 * El comprador también puede generarlo él mismo desde "Mis apartados"
 * (checkoutForViewer): reutiliza su link pendiente si sigue igual.
 *
 * Carrito (checkoutCart, con o sin cuenta): «Pagar» bloquea sus cartas unos
 * minutos (claims.ts → holdCart) y crea un cobro `kind: "cart"` que vence a la
 * vez; solo pago inmediato (tarjeta o saldo, sin OXXO) para que no quede una
 * carta bloqueada días esperando un pago en efectivo.
 *
 * Mercado Pago cobra a la cuenta de MERCADOPAGO_ACCESS_TOKEN, así que solo se
 * ofrece en carpetas de un ADMIN.
 * Si un apartado del cobro se libera o se cancela, el cobro pendiente se
 * cancela (claims.ts → voidPendingCheckouts).
 */

export const CHECKOUT_TTL_MS = 72 * 60 * 60 * 1000;
const REF_PREFIX = "chk_";
const round2 = (n: number) => Math.round(n * 100) / 100;
const num = (value: Prisma.Decimal | number | null | undefined) => (value === null || value === undefined ? 0 : Number(value));

type CheckoutRow = Prisma.UserListCheckoutGetPayload<object>;

const isExpired = (row: Pick<CheckoutRow, "status" | "expiresAt">, now = Date.now()) =>
  row.status === "PENDING" && row.expiresAt.getTime() <= now;

export function toSummary(row: CheckoutRow): CheckoutSummary {
  return {
    id: row.id,
    token: row.token,
    status: row.status as CheckoutStatus,
    expired: isExpired(row),
    kind: row.kind === "cart" ? "cart" : "claims",
    totalMxn: num(row.totalMxn),
    itemCount: row.claimIds.length,
    claimIds: row.claimIds,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    paidAt: row.paidAt?.toISOString() ?? null,
    paidVia: row.paidVia,
    mpStatus: row.mpStatus,
    note: row.note,
  };
}

/** Mercado Pago solo para carpetas del admin (el dinero llega a la cuenta del token). */
export function mercadoPagoFor(ownerRole: string | null | undefined): { ok: boolean; reason: string | null } {
  if (!isMercadoPagoConfigured()) return { ok: false, reason: "Falta configurar MERCADOPAGO_ACCESS_TOKEN" };
  if (ownerRole !== "ADMIN") return { ok: false, reason: "Mercado Pago solo está disponible en carpetas de Ohara" };
  return { ok: true, reason: null };
}

/** Llaves de comprador del que mira (las mismas que usa el panel del dueño). */
const viewerBuyerKeys = (viewer: ClaimViewer) => [
  ...(viewer.userId !== null ? [`u:${viewer.userId}`] : []),
  ...(viewer.guestKey ? [`g:${viewer.guestKey}`] : []),
];

function buyerWhere(buyerKey: string): Prisma.UserListClaimWhereInput {
  const [kind, ...rest] = buyerKey.split(":");
  const value = rest.join(":");
  if (kind === "u" && /^\d+$/.test(value)) return { userId: Number(value) };
  if (kind === "g" && /^[a-f0-9]{64}$/.test(value)) return { userId: null, guestKey: value };
  throw new ClaimError("Comprador inválido", 400);
}

// ─── Vista: pegar los cobros a los apartados ──────────────────────────────

/** Agrega a la vista de apartados: el cobro de cada comprador (dueño), el mío y los ajustes. */
export async function withCheckouts(
  view: ClaimsView,
  list: { id: number; ownerRole?: string | null },
  viewer: ClaimViewer,
  isOwner: boolean
): Promise<ClaimsView> {
  const keys = viewerBuyerKeys(viewer);
  const rows = await prisma.userListCheckout.findMany({
    where: isOwner
      ? { listId: list.id, status: { in: ["PENDING", "PAID"] } }
      : { listId: list.id, buyerKey: { in: keys.length ? keys : ["-"] }, status: { in: ["PENDING", "PAID"] } },
    orderBy: { createdAt: "desc" },
    take: isOwner ? 500 : 5,
  });
  // El más reciente de cada comprador (pendiente gana a pagado si es más nuevo).
  const latest = new Map<string, CheckoutRow>();
  for (const row of rows) if (!latest.has(row.buyerKey)) latest.set(row.buyerKey, row);

  const mine = keys.map((k) => latest.get(k)).filter(Boolean) as CheckoutRow[];
  mine.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const next: ClaimsView = { ...view, myCheckout: mine[0] ? toSummary(mine[0]) : null };
  if (!isOwner) next.myQuote = await quoteFor(view, list);

  if (isOwner) {
    next.buyers = view.buyers?.map((buyer) => {
      const row = latest.get(buyer.key);
      return { ...buyer, checkout: row ? toSummary(row) : null };
    });
    next.checkoutSettings = await getCheckoutSettings(list.id, list.ownerRole ?? null);
  }
  return next;
}

/** "Mis apartados" como carrito: mis cartas apartadas en pesos, con el dólar de hoy y la comisión. */
async function quoteFor(view: ClaimsView, list: { id: number; ownerRole?: string | null }): Promise<CheckoutQuote | null> {
  // El carrito en pago (kind cart) tiene su propio link: aquí solo los apartados.
  const active = view.mine.filter((claim) => claim.status === "ACTIVE" && claim.kind === "claim");
  if (!active.length) return null;
  const priced = active.map((claim) => ({ price: claim.price, currency: (claim.currency || "USD").toUpperCase() }));
  const complete = priced.every((p) => p.price !== null && p.price > 0 && (p.currency === "USD" || p.currency === "MXN"));
  const subtotalUsd = round2(priced.filter((p) => p.currency === "USD").reduce((sum, p) => sum + (p.price ?? 0), 0));
  let rate: number | null = subtotalUsd > 0 ? null : 1;
  if (subtotalUsd > 0) {
    try {
      rate = (await getUsdMxnRate()).rate;
    } catch {
      rate = null;
    }
  }
  let subtotalMxn: number | null = null;
  let feeMxn: number | null = null;
  let totalMxn: number | null = null;
  if (complete && rate !== null) {
    subtotalMxn = round2(priced.reduce((sum, p) => sum + round2(p.currency === "USD" ? (p.price ?? 0) * rate! : p.price ?? 0), 0));
    const settings = await prisma.userList.findUnique({ where: { id: list.id }, select: { checkoutPassFee: true } });
    feeMxn = settings?.checkoutPassFee ?? true ? round2(grossUpForFee(subtotalMxn) - subtotalMxn) : 0;
    totalMxn = round2(subtotalMxn + feeMxn);
  }
  return {
    count: active.length,
    subtotalUsd,
    rate: subtotalUsd > 0 ? rate : null,
    subtotalMxn,
    feeMxn,
    totalMxn,
    canPay: mercadoPagoFor(list.ownerRole).ok && totalMxn !== null,
  };
}

export async function getCheckoutSettings(listId: number, ownerRole: string | null): Promise<CheckoutSettings> {
  const list = await prisma.userList.findUnique({
    where: { id: listId },
    select: { checkoutPassFee: true },
  });
  const mp = mercadoPagoFor(ownerRole);
  let rate: CheckoutSettings["rate"] = null;
  try {
    rate = await getUsdMxnRate();
  } catch {
    rate = null;
  }
  return {
    passFee: list?.checkoutPassFee ?? true,
    mercadoPago: mp.ok,
    mercadoPagoReason: mp.reason,
    rate,
  };
}

/** Ajustes de cobro (dueño): sumar o no la comisión de Mercado Pago al comprador. */
export function parseCheckoutSettings(body: Record<string, unknown>) {
  const data: Prisma.UserListUpdateInput = {};
  if (typeof body.checkoutPassFee === "boolean") data.checkoutPassFee = body.checkoutPassFee;
  return data;
}

// ─── Crear un cobro ───────────────────────────────────────────────────────

export async function createCheckout(list: { id: number }, buyerKey: string) {
  return createCheckoutFor(list, buyerKey, { kind: "claim", ...buyerWhere(buyerKey) }, { kind: "claims", ttlMs: CHECKOUT_TTL_MS });
}

/** Congela un cobro con los apartados ACTIVE que cumplan `where` (uno pendiente por comprador y tipo). */
async function createCheckoutFor(
  list: { id: number },
  buyerKey: string,
  where: Prisma.UserListClaimWhereInput,
  opts: { kind: "claims" | "cart"; ttlMs: number }
) {
  const claims = await prisma.userListClaim.findMany({
    where: { listId: list.id, status: "ACTIVE", ...where },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      listCard: {
        select: {
          id: true,
          customPrice: true,
          customCurrency: true,
          card: { select: { name: true, code: true, src: true, midPrice: true, marketPrice: true, priceCurrency: true } },
        },
      },
    },
  });
  if (!claims.length) throw new ClaimError("Ese comprador no tiene cartas apartadas por cobrar", 409);

  const priced = claims.map((claim) => {
    const saved = claim.price === null ? null : Number(claim.price);
    const { price, currency } = saved !== null ? { price: saved, currency: claim.currency || "USD" } : priceOf(claim.listCard);
    if (price === null || !(price > 0)) {
      throw new ClaimError(`${claim.listCard.card.code} no tiene precio: ponle precio antes de cobrar`, 409);
    }
    const cur = (currency || "USD").toUpperCase();
    if (cur !== "USD" && cur !== "MXN") throw new ClaimError(`${claim.listCard.card.code} tiene precio en ${cur}: solo USD o MXN`, 409);
    return { claim, price, currency: cur };
  });

  const fx = priced.some((p) => p.currency === "USD") ? await getUsdMxnRate() : null;
  const rate = fx ? fx.rate : 1;
  const items: CheckoutItem[] = priced.map(({ claim, price, currency }) => ({
    claimId: claim.id,
    listCardId: claim.listCardId,
    code: claim.listCard.card.code,
    name: claim.listCard.card.name,
    src: claim.listCard.card.src,
    price,
    currency,
    mxn: round2(currency === "USD" ? price * rate : price),
  }));
  const subtotalUsd = round2(priced.filter((p) => p.currency === "USD").reduce((sum, p) => sum + p.price, 0));
  const subtotalMxn = round2(items.reduce((sum, item) => sum + item.mxn, 0));

  const settings = await prisma.userList.findUnique({ where: { id: list.id }, select: { checkoutPassFee: true } });
  // La comisión de Mercado Pago la paga el comprador (salvo que el dueño lo apague en la carpeta).
  const feeMxn = settings?.checkoutPassFee ?? true ? round2(grossUpForFee(subtotalMxn) - subtotalMxn) : 0;
  const totalMxn = round2(subtotalMxn + feeMxn);
  const buyerName = claims[claims.length - 1].name;

  return prisma.$transaction(async (tx) => {
    // Uno pendiente por comprador (de cada tipo): el nuevo reemplaza al anterior.
    await tx.userListCheckout.updateMany({
      where: { listId: list.id, buyerKey, status: "PENDING", kind: opts.kind },
      data: { status: "CANCELLED", note: "Reemplazado por un link nuevo" },
    });
    const row = await tx.userListCheckout.create({
      data: {
        listId: list.id,
        token: randomBytes(18).toString("base64url"),
        buyerKey,
        buyerName,
        claimIds: items.map((item) => item.claimId),
        items: items as unknown as Prisma.InputJsonValue,
        subtotalUsd: new Prisma.Decimal(subtotalUsd),
        fxRate: new Prisma.Decimal(rate),
        fxSource: fx ? fx.source : "none",
        fxDate: fx?.date ?? null,
        subtotalMxn: new Prisma.Decimal(subtotalMxn),
        feeMxn: new Prisma.Decimal(feeMxn),
        totalMxn: new Prisma.Decimal(totalMxn),
        kind: opts.kind,
        expiresAt: new Date(Date.now() + opts.ttlMs),
      },
    });
    return toSummary(row);
  });
}

/** Pago en proceso en Mercado Pago (OXXO esperando, revisión): no se reemplaza ese link. */
const IN_PROGRESS = new Set(["pending", "in_process", "authorized"]);
/** Un link pendiente con las mismas cartas se reutiliza si es de las últimas 12 h (mismo dólar, más o menos). */
const REUSE_MS = 12 * 60 * 60 * 1000;

/**
 * El comprador toca "Pagar" en Mis apartados: su link con lo que tiene
 * apartado. Reutiliza el pendiente si tiene las mismas cartas (o si ya hay un
 * pago en proceso, para no cobrar dos veces); si no, crea uno nuevo.
 */
export async function checkoutForViewer(list: { id: number; ownerRole?: string | null }, viewer: ClaimViewer) {
  const mp = mercadoPagoFor(list.ownerRole ?? null);
  if (!mp.ok) throw new ClaimError("El pago en línea no está disponible en esta carpeta: escríbele al vendedor", 503);

  let buyerKey: string | null = null;
  let activeIds: number[] = [];
  for (const key of viewerBuyerKeys(viewer)) {
    const rows = await prisma.userListClaim.findMany({
      where: { listId: list.id, status: "ACTIVE", kind: "claim", ...buyerWhere(key) },
      select: { id: true },
    });
    if (rows.length) {
      buyerKey = key;
      activeIds = rows.map((row) => row.id);
      break;
    }
  }
  if (!buyerKey) throw new ClaimError("No tienes cartas apartadas por pagar", 409);

  const pending = await prisma.userListCheckout.findFirst({
    where: { listId: list.id, buyerKey, status: "PENDING", kind: "claims" },
    orderBy: { createdAt: "desc" },
  });
  if (pending && !isExpired(pending)) {
    if (pending.mpStatus && IN_PROGRESS.has(pending.mpStatus)) return toSummary(pending);
    const same =
      pending.claimIds.length === activeIds.length && activeIds.every((id) => pending.claimIds.includes(id));
    if (same && Date.now() - pending.createdAt.getTime() < REUSE_MS) return toSummary(pending);
  }
  return createCheckout(list, buyerKey);
}

// ─── Carrito: pagar al momento (con o sin cuenta) ─────────────────────────

const viewerBuyerKey = (viewer: ClaimViewer) =>
  viewer.userId !== null ? `u:${viewer.userId}` : viewer.guestKey ? `g:${viewer.guestKey}` : null;

/** Disponibilidad y total en pesos del carrito (no bloquea nada). */
export async function quoteCart(list: { id: number; ownerRole?: string | null }, viewer: ClaimViewer, listCardIds: unknown): Promise<CartQuote> {
  // Un carrito ajeno que se fue sin pagar ya no debe verse como "apartada".
  await expireClaims(list.id).catch((error) => console.error("[list-cart] expire", error));
  const lines = await cartLines(list.id, viewer, listCardIds);
  const buyable = lines.filter((l) => l.status === "ok" || l.status === "mine");
  const priced = buyable.map((l) => ({ price: l.price, currency: (l.currency || "USD").toUpperCase() }));
  const complete = priced.length > 0 && priced.every((p) => p.price !== null && p.price > 0 && (p.currency === "USD" || p.currency === "MXN"));
  const subtotalUsd = round2(priced.filter((p) => p.currency === "USD").reduce((sum, p) => sum + (p.price ?? 0), 0));
  let rate: number | null = null;
  try {
    rate = (await getUsdMxnRate()).rate;
  } catch {
    rate = null;
  }
  const toMxn = (price: number | null, currency: string | null) => {
    if (price === null) return null;
    const cur = (currency || "USD").toUpperCase();
    if (cur === "MXN") return round2(price);
    return cur === "USD" && rate ? round2(price * rate) : null;
  };
  let subtotalMxn: number | null = null;
  let feeMxn: number | null = null;
  let totalMxn: number | null = null;
  if (complete && (rate !== null || subtotalUsd === 0)) {
    subtotalMxn = round2(buyable.reduce((sum, l) => sum + (toMxn(l.price, l.currency) ?? 0), 0));
    const settings = await prisma.userList.findUnique({ where: { id: list.id }, select: { checkoutPassFee: true } });
    feeMxn = settings?.checkoutPassFee ?? true ? round2(grossUpForFee(subtotalMxn) - subtotalMxn) : 0;
    totalMxn = round2(subtotalMxn + feeMxn);
  }
  return {
    lines: lines.map((l) => ({ ...l, blocked: cartBlockedReason(l.status), mxn: toMxn(l.price, l.currency) })),
    count: buyable.length,
    subtotalUsd,
    rate: subtotalUsd > 0 ? rate : null,
    subtotalMxn,
    feeMxn,
    totalMxn,
    canPay: mercadoPagoFor(list.ownerRole).ok && totalMxn !== null && buyable.length === lines.length,
    holdMinutes: Math.round(CART_HOLD_MS / 60_000),
  };
}

/**
 * «Pagar» del carrito: bloquea las cartas (todo o nada) y crea su link de pago,
 * que vence junto con el bloqueo. Si el link no se puede crear (sin tipo de
 * cambio, carta sin precio) se sueltan otra vez.
 */
export async function checkoutCart(
  list: { id: number; claimsEnabled: boolean; ownerRole?: string | null },
  viewer: ClaimViewer,
  listCardIds: unknown,
  who: { name: unknown; contact: unknown }
) {
  const mp = mercadoPagoFor(list.ownerRole ?? null);
  if (!mp.ok) throw new ClaimError("El pago en línea no está disponible en esta carpeta: escríbele al vendedor", 503);
  const buyerKey = viewerBuyerKey(viewer);
  if (!buyerKey) throw new ClaimError("Falta la llave del navegador: recarga la página", 400);
  const { claimIds } = await holdCart(list, viewer, listCardIds, who);
  try {
    return await createCheckoutFor(list, buyerKey, { id: { in: claimIds } }, { kind: "cart", ttlMs: CART_HOLD_MS });
  } catch (error) {
    await releaseCartHolds(claimIds).catch(() => {});
    throw error;
  }
}

// ─── Carrito: mientras paga, y si se va sin pagar ────────────────────────

/**
 * Dónde anda el comprador de un carrito: en la página de pago (`here`, se
 * renueva cada minuto), en Mercado Pago (`mp`) o se acaba de ir (`left`: unos
 * segundos por si solo recargó). Lo bloqueado dura eso; si no vuelve, se
 * suelta solo (expireClaims) y la carpeta le regresa su carrito.
 */
const PRESENCE_MS = { here: CART_PRESENCE_MS, mp: 15 * 60 * 1000, left: 45 * 1000 } as const;
export type CartPresence = keyof typeof PRESENCE_MS;
export const isCartPresence = (value: unknown): value is CartPresence =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(PRESENCE_MS, value);

async function holdCartWhile(row: CheckoutRow, state: CartPresence) {
  if (row.kind !== "cart" || row.status !== "PENDING" || isExpired(row)) return false;
  // Pago en proceso (revisión): no se toca, expireClaims tampoco lo suelta.
  if (row.mpStatus && IN_PROGRESS.has(row.mpStatus)) return true;
  const until = new Date(Math.min(row.expiresAt.getTime(), Date.now() + PRESENCE_MS[state]));
  const updated = await prisma.userListClaim.updateMany({
    where: { id: { in: row.claimIds }, kind: "cart", status: "ACTIVE" },
    data: { expiresAt: until },
  });
  return updated.count > 0;
}

/** La página de pago avisa que el comprador sigue ahí / se fue a Mercado Pago / se salió. */
export async function touchCartPresence(token: string, state: CartPresence) {
  const row = await loadByToken(token);
  return row ? holdCartWhile(row, state) : false;
}

export type CartAbandonResult = { result: "released" | "paid" | "paying" | "gone"; listCardIds: number[] };

/**
 * Regresó a la carpeta sin pagar: se cancela el link y se sueltan las cartas
 * que bloqueó el carrito (lo que ya tenía apartado sigue apartado). Antes se
 * pregunta a Mercado Pago por si sí pagó. Devuelve las cartas para volver a
 * ponerlas en su carrito.
 */
export async function abandonCart(token: string): Promise<CartAbandonResult> {
  let row = await loadByToken(token);
  if (!row || row.kind !== "cart") return { result: "gone", listCardIds: [] };
  if (row.status === "PENDING" && row.mpPreferenceId) {
    await syncCheckoutFromMercadoPago(token).catch((error) => console.error("[pago] abandon sync", error));
    row = (await loadByToken(token)) ?? row;
  }
  const listCardIds = (row.items as unknown as CheckoutItem[]).map((item) => item.listCardId);
  if (row.status === "PAID") return { result: "paid", listCardIds };
  if (row.status === "PENDING" && row.mpStatus && IN_PROGRESS.has(row.mpStatus)) return { result: "paying", listCardIds };
  if (row.status === "PENDING") {
    await prisma.userListCheckout.updateMany({
      where: { id: row.id, status: "PENDING" },
      data: { status: "CANCELLED", note: "El comprador regresó a su carrito sin pagar" },
    });
  }
  await releaseCartHolds(row.claimIds);
  return { result: "released", listCardIds };
}

// ─── Acciones del dueño sobre un cobro ────────────────────────────────────

export async function cancelCheckout(listId: number, checkoutId: number) {
  const updated = await prisma.userListCheckout.updateMany({
    where: { id: checkoutId, listId, status: "PENDING" },
    data: { status: "CANCELLED", note: "Cancelado por el vendedor" },
  });
  if (!updated.count) throw new ClaimError("Ese link ya no está pendiente", 409);
}

/** Marca PAID una sola vez (avisos repetidos / carreras) y paga los apartados. */
async function settlePaid(row: CheckoutRow, input: { via: "mercadopago"; note: string | null; paymentId?: string; mpStatus?: string }) {
  const updated = await prisma.userListCheckout.updateMany({
    where: { id: row.id, status: { not: "PAID" } },
    data: {
      status: "PAID",
      paidAt: new Date(),
      paidVia: input.via,
      ...(input.paymentId ? { mpPaymentId: input.paymentId } : {}),
      ...(input.mpStatus ? { mpStatus: input.mpStatus } : {}),
      // Borra avisos viejos ("pagó de menos…") si ya se pagó completo.
      note: input.note,
    },
  });
  if (!updated.count) return false;
  // Pagó tarde (su tiempo ya había vencido): si la carta sigue libre vuelve a ser suya.
  const lost = await reviveExpiredForPayment(row.claimIds);
  if (lost) {
    await prisma.userListCheckout.update({
      where: { id: row.id },
      data: { note: `Pagó, pero ${lost} carta(s) ya eran de alguien más cuando llegó el pago: reembolsa esa parte o arréglalo con el comprador.` },
    });
  }
  // Solo los que siguen apartados pasan a pagados (applyOwnerOp ignora lo demás).
  await applyOwnerOp(row.listId, row.claimIds, "paid");
  return true;
}

// ─── Link público (/pago/<token>) ─────────────────────────────────────────

async function loadByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  return prisma.userListCheckout.findUnique({
    where: { token },
    include: {
      list: {
        select: {
          id: true,
          name: true,
          user: { select: { role: true } },
        },
      },
    },
  });
}

/** ¿Siguen apartados todos los del cobro? (si no, hay que pedir otro link). */
async function isStale(row: CheckoutRow) {
  if (row.status !== "PENDING") return false;
  const active = await prisma.userListClaim.count({ where: { id: { in: row.claimIds }, status: "ACTIVE" } });
  return active < row.claimIds.length;
}

export async function getPublicCheckout(token: string): Promise<PublicCheckout | null> {
  const row = await loadByToken(token);
  if (!row) return null;
  const stale = await isStale(row);
  const mp = mercadoPagoFor(row.list.user?.role);
  return {
    token: row.token,
    kind: row.kind === "cart" ? "cart" : "claims",
    reference: `#${String(row.id).padStart(5, "0")}`,
    status: row.status as CheckoutStatus,
    expired: isExpired(row),
    stale,
    buyerName: row.buyerName,
    listName: row.list.name,
    listId: row.list.id,
    items: row.items as unknown as CheckoutItem[],
    subtotalUsd: num(row.subtotalUsd),
    fxRate: num(row.fxRate),
    fxSource: row.fxSource,
    fxDate: row.fxDate,
    subtotalMxn: num(row.subtotalMxn),
    feeMxn: num(row.feeMxn),
    totalMxn: num(row.totalMxn),
    expiresAt: row.expiresAt.toISOString(),
    paidAt: row.paidAt?.toISOString() ?? null,
    paidVia: row.paidVia,
    mpStatus: row.mpStatus,
    mercadoPago: mp.ok,
  };
}

/** URL pública del sitio (para los regresos y avisos de Mercado Pago). */
export function siteUrl(fallbackOrigin?: string) {
  const raw = process.env.NEXT_PUBLIC_BASE_URL || process.env.NEXTAUTH_URL || fallbackOrigin || "https://www.oharatcg.com";
  return raw.replace(/\/+$/, "");
}

/** El comprador toca "Pagar con Mercado Pago": crea (o reutiliza) la preferencia y devuelve su link. */
export async function startMercadoPago(token: string, origin?: string) {
  const row = await loadByToken(token);
  if (!row) throw new ClaimError("Ese link de pago no existe", 404);
  if (row.status === "PAID") throw new ClaimError("Este pedido ya está pagado", 409);
  const again = row.kind === "cart" ? "vuelve a la carpeta y paga tu carrito otra vez" : "genera uno nuevo desde Mis apartados";
  if (row.status === "CANCELLED") throw new ClaimError(`Este link ya no es válido: ${again}`, 410);
  if (isExpired(row)) throw new ClaimError(`Este link venció: ${again}`, 410);
  if (await isStale(row)) {
    await prisma.userListCheckout.updateMany({
      where: { id: row.id, status: "PENDING" },
      data: { status: "CANCELLED", note: "Una carta ya no está apartada" },
    });
    throw new ClaimError(`Tu pedido cambió (una carta ya no está apartada): ${again}`, 409);
  }
  const mp = mercadoPagoFor(row.list.user?.role);
  if (!mp.ok) throw new ClaimError("Este vendedor no acepta Mercado Pago", 503);
  // Carrito: mientras está en Mercado Pago se le guardan más minutos.
  await holdCartWhile(row, "mp").catch((error) => console.error("[pago] hold mp", error));
  if (row.mpInitPoint) return { url: row.mpInitPoint };

  const base = siteUrl(origin);
  const items = row.items as unknown as CheckoutItem[];
  const fee = num(row.feeMxn);
  const pref = await createPreference({
    externalReference: `${REF_PREFIX}${row.id}`,
    items: [
      ...items.map((item) => ({
        id: String(item.claimId),
        title: `${item.code} ${item.name}`.slice(0, 250),
        quantity: 1,
        unit_price: item.mxn,
        ...(item.src?.startsWith("https://") ? { picture_url: item.src } : {}),
      })),
      ...(fee > 0 ? [{ id: "fee", title: "Comisión de pago", quantity: 1, unit_price: fee }] : []),
    ],
    backUrl: `${base}/pago/${row.token}`,
    // Mercado Pago exige https: en local (http) no hay avisos; el regreso confirma el pago.
    notificationUrl: base.startsWith("https://") ? `${base}/api/payments/mercadopago/webhook` : "",
    expiresAt: row.expiresAt,
    payerName: row.buyerName,
    // Carrito: solo pago inmediato (una carta no se queda bloqueada días esperando OXXO).
    instantOnly: row.kind === "cart",
  });
  await prisma.userListCheckout.update({
    where: { id: row.id },
    data: { mpPreferenceId: pref.id, mpInitPoint: pref.initPoint },
  });
  return { url: pref.initPoint };
}

// ─── Pagos de Mercado Pago ────────────────────────────────────────────────

/**
 * Aplica un pago (ya pedido a la API de Mercado Pago, nunca el del aviso).
 * Aprobado por el total en MXN → cobro pagado. Idempotente.
 */
export async function applyMercadoPagoPayment(payment: MercadoPagoPayment) {
  const ref = payment.external_reference ?? "";
  if (!ref.startsWith(REF_PREFIX)) return { handled: false as const, reason: "referencia ajena" };
  const id = Number(ref.slice(REF_PREFIX.length));
  if (!Number.isInteger(id) || id <= 0) return { handled: false as const, reason: "referencia inválida" };
  const row = await prisma.userListCheckout.findUnique({ where: { id } });
  if (!row) return { handled: false as const, reason: "cobro no encontrado" };

  const paymentId = String(payment.id);
  const status = payment.status;
  const amount = Number(payment.transaction_amount ?? 0);
  const total = num(row.totalMxn);

  if (status === "approved") {
    if (payment.currency_id && payment.currency_id !== "MXN") {
      await prisma.userListCheckout.update({ where: { id }, data: { mpStatus: status, mpPaymentId: paymentId, note: `Pago en ${payment.currency_id}: revisar` } });
      return { handled: true as const, paid: false };
    }
    if (amount + 0.01 < total) {
      await prisma.userListCheckout.update({
        where: { id },
        data: { mpStatus: status, mpPaymentId: paymentId, note: `Pagó $${amount.toFixed(2)} de $${total.toFixed(2)}: revisar` },
      });
      return { handled: true as const, paid: false };
    }
    const paid = await settlePaid(row, {
      via: "mercadopago",
      paymentId,
      mpStatus: status,
      note: row.status === "CANCELLED" ? "Se pagó después de cancelarse el link: revisa las cartas" : null,
    });
    return { handled: true as const, paid };
  }

  // Pendiente (OXXO), rechazado, reembolsado…: solo se anota.
  const refunded = status === "refunded" || status === "charged_back" || status === "cancelled";
  await prisma.userListCheckout.update({
    where: { id },
    data: {
      mpStatus: status,
      mpPaymentId: paymentId,
      ...(row.status === "PAID" && refunded ? { note: `Mercado Pago: ${status}. Revisa el pedido.` } : {}),
    },
  });
  return { handled: true as const, paid: false };
}

/** Avisos (webhook): llega solo el id; se pide el pago a la API. */
export async function handleMercadoPagoPaymentId(paymentId: string) {
  const payment = await getPayment(paymentId);
  return applyMercadoPagoPayment(payment);
}

/**
 * Al regresar de Mercado Pago (o al refrescar el link): confirma con su API sin
 * esperar al aviso. Con `paymentId` (viene en la URL de regreso) o buscando
 * por la referencia del cobro.
 */
export async function syncCheckoutFromMercadoPago(token: string, paymentId?: string | null) {
  const row = await loadByToken(token);
  if (!row || row.status === "PAID" || !mercadoPagoFor(row.list.user?.role).ok) return;
  const ref = `${REF_PREFIX}${row.id}`;
  if (paymentId && /^\d{1,24}$/.test(paymentId)) {
    const payment = await getPayment(paymentId);
    if (payment.external_reference === ref) await applyMercadoPagoPayment(payment);
    return;
  }
  if (!row.mpPreferenceId) return; // nunca abrió Mercado Pago
  const payments = await searchPaymentsByReference(ref);
  const best = payments.find((p) => p.status === "approved") ?? payments[0];
  if (best) await applyMercadoPagoPayment(best);
}
