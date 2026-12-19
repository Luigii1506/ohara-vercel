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
  LIST_PRICING_SELECT,
  priceOf,
  releaseCartHolds,
  reviveExpiredForPayment,
  type ClaimViewer,
  type ClaimsView,
} from "@/lib/lists/claims";
import { getUsdMxnRate } from "@/lib/fx/usdMxn";
import { refreshAutoRate } from "@/lib/lists/listRate";
import { listRate } from "@/lib/lists/pricing";
import {
  createPreference,
  expirePreference,
  getPayment,
  grossUpForFee,
  isMercadoPagoConfigured,
  mpAccount,
  searchPaymentsByReference,
  storedMpAccount,
  webhookQuery,
  type MercadoPagoPayment,
} from "@/lib/payments/mercadopago";
import {
  type CartQuote,
  type CheckoutItem,
  type CheckoutSettings,
  type CheckoutStatus,
  type CheckoutSummary,
  type PublicCheckout,
} from "@/lib/lists/checkoutTypes";
import { logPaymentEvent, type PaymentEventSource } from "@/lib/payments/events";

/**
 * Cobro de la carpeta (link de pago). SOLO carrito: ya no hay apartados
 * (dueño 2026-12-18), así que tampoco links del dueño por comprador ni
 * «Pagar mis apartados». Los cobros viejos `kind: "claims"` se siguen leyendo
 * (historial, comprobante en /pago/<token>, pago que llegue tarde).
 *
 * Carrito (checkoutCart, con o sin cuenta): «Pagar» bloquea sus cartas unos
 * minutos (claims.ts → holdCart) y crea un cobro `kind: "cart"` que vence a la
 * vez; solo pago inmediato (tarjeta o saldo, sin OXXO) para que no quede una
 * carta bloqueada días esperando un pago en efectivo. El comprador paga en
 * /pago/<token> (Checkout Pro). Mercado Pago avisa (webhook) → volvemos a pedir
 * el pago a su API y, si está aprobado por el total, el cobro queda PAID y sus
 * cartas pagadas (la carta queda vendida).
 *
 * Mercado Pago cobra a la cuenta de MERCADOPAGO_ACCESS_TOKEN, así que solo se
 * ofrece en carpetas de un ADMIN. Si una carta del cobro se suelta, el cobro
 * pendiente se cancela (claims.ts → voidPendingCheckouts).
 */

const REF_PREFIX = "chk_";
const HOUR_MS = 60 * 60 * 1000;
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

/**
 * Tipo de cambio con el que se cobra: una carpeta en pesos cobra con SU tipo de
 * cambio (fijo, o el del día si es automático), el mismo con el que enseña los
 * precios; una en dólares, con el del día (como siempre).
 */
export async function saleFxFor(listId: number): Promise<{ rate: number; source: string; date: string | null }> {
  await refreshAutoRate(listId);
  const list = await prisma.userList.findUnique({
    where: { id: listId },
    select: { displayCurrency: true, exchangeRate: true, exchangeRateAuto: true },
  });
  const folderRate = listRate(list);
  if (folderRate) return { rate: folderRate, source: list?.exchangeRateAuto ? "folder-auto" : "folder", date: null };
  return getUsdMxnRate();
}

/**
 * Mercado Pago solo para carpetas del admin (el dinero llega a la cuenta del token).
 * `account` = la cuenta de la carpeta o del cobro (null = la principal).
 */
export function mercadoPagoFor(
  ownerRole: string | null | undefined,
  account: string | null = null
): { ok: boolean; reason: string | null } {
  if (!isMercadoPagoConfigured(account)) {
    return {
      ok: false,
      reason: account
        ? `Falta el token de «${mpAccount(account).label}» en Vercel (MERCADOPAGO_ACCOUNT_${account}_TOKEN)`
        : "Falta configurar MERCADOPAGO_ACCESS_TOKEN",
    };
  }
  if (ownerRole !== "ADMIN") return { ok: false, reason: "Mercado Pago solo está disponible en carpetas de Ohara" };
  return { ok: true, reason: null };
}

/** Cuenta de Mercado Pago de una carpeta (null = la principal). */
async function listMpAccount(listId: number): Promise<string | null> {
  const row = await prisma.userList.findUnique({ where: { id: listId }, select: { mpAccount: true } });
  return storedMpAccount(row?.mpAccount ?? null);
}

/** Llaves de comprador del que mira (las mismas que usa el panel del dueño). */
const viewerBuyerKeys = (viewer: ClaimViewer) => [
  ...(viewer.userId !== null ? [`u:${viewer.userId}`] : []),
  ...(viewer.guestKey ? [`g:${viewer.guestKey}`] : []),
];

// ─── Vista: pegar los cobros a lo vendido ─────────────────────────────────

/** Agrega a la vista de la carpeta: el cobro de cada comprador (dueño), el mío y los ajustes. */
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
  // Todos los pagados de cada comprador: quien paga dos carritos tiene dos cobros
  // y «Vendidas» debe enseñar los dos (antes solo salía el último).
  const paidByBuyer = new Map<string, CheckoutRow[]>();
  for (const row of rows) {
    if (row.status !== "PAID") continue;
    const list = paidByBuyer.get(row.buyerKey) ?? [];
    list.push(row);
    paidByBuyer.set(row.buyerKey, list);
  }

  const mine = keys.map((k) => latest.get(k)).filter(Boolean) as CheckoutRow[];
  mine.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const next: ClaimsView = { ...view, myCheckout: mine[0] ? toSummary(mine[0]) : null };

  // Cartas con un pago en revisión de Mercado Pago: todos ven por qué siguen «Vendiéndose»
  // (y su comprador, que no debe pagar otra vez). Sin nombres ni montos.
  const reviewing = await prisma.userListCheckout.findMany({
    where: { listId: list.id, status: "PENDING", mpStatus: { in: Array.from(IN_PROGRESS) } },
    select: { items: true, claimIds: true },
  });
  if (reviewing.length) {
    const cards = { ...next.cards };
    for (const row of reviewing) {
      for (const item of row.items as unknown as CheckoutItem[]) {
        const state = cards[item.listCardId];
        if (!state || !row.claimIds.includes(item.claimId)) continue;
        cards[item.listCardId] = { ...state, review: Math.min((state.review ?? 0) + 1, state.paying ?? state.held) };
      }
    }
    next.cards = cards;
  }

  if (isOwner) {
    next.buyers = view.buyers?.map((buyer) => {
      const row = latest.get(buyer.key);
      return {
        ...buyer,
        checkout: row ? toSummary(row) : null,
        paidCheckouts: (paidByBuyer.get(buyer.key) ?? []).map(toSummary),
      };
    });
    next.checkoutSettings = await getCheckoutSettings(list.id, list.ownerRole ?? null);
    // Pagos que necesitan al dueño (últimos 14 días): pagó y alguna carta ya no
    // estaba, pagó de menos o en otra moneda. Se quedan a la vista.
    const problems = await prisma.userListCheckout.findMany({
      where: {
        listId: list.id,
        mpStatus: "approved",
        note: { not: null },
        updatedAt: { gte: new Date(Date.now() - 14 * 24 * HOUR_MS) },
      },
      orderBy: { updatedAt: "desc" },
      take: 20,
    });
    next.alerts = problems
      .filter((row) => row.status !== "PAID" || /ya eran de alguien/i.test(row.note ?? ""))
      .map((row) => ({
        checkoutId: row.id,
        buyerName: row.buyerName,
        totalMxn: num(row.totalMxn),
        note: row.note ?? "",
        at: (row.paidAt ?? row.updatedAt).toISOString(),
      }));
  }
  return next;
}

export async function getCheckoutSettings(listId: number, ownerRole: string | null): Promise<CheckoutSettings> {
  const list = await prisma.userList.findUnique({
    where: { id: listId },
    select: { checkoutPassFee: true, mpAccount: true },
  });
  const account = storedMpAccount(list?.mpAccount ?? null);
  const mp = mercadoPagoFor(ownerRole, account);
  let rate: CheckoutSettings["rate"] = null;
  try {
    rate = await saleFxFor(listId);
  } catch {
    rate = null;
  }
  return {
    passFee: list?.checkoutPassFee ?? true,
    mercadoPago: mp.ok,
    mercadoPagoReason: mp.reason,
    accountLabel: mpAccount(account).label,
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

/** Congela un cobro con las cartas ACTIVE que cumplan `where` (uno pendiente por comprador y tipo). */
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
          blendPrice: true,
          list: { select: LIST_PRICING_SELECT },
          card: { select: { name: true, code: true, src: true, midPrice: true, marketPrice: true, priceCurrency: true } },
        },
      },
    },
  });
  if (!claims.length) throw new ClaimError("No hay cartas por cobrar", 409);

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

  const fx = priced.some((p) => p.currency === "USD") ? await saleFxFor(list.id) : null;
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

  const settings = await prisma.userList.findUnique({ where: { id: list.id }, select: { checkoutPassFee: true, mpAccount: true } });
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
        // La cuenta que recibe ESTE cobro (se queda aunque la carpeta cambie de cuenta).
        mpAccount: storedMpAccount(settings?.mpAccount ?? null),
        expiresAt: new Date(Date.now() + opts.ttlMs),
      },
    });
    return toSummary(row);
  });
}

/** Pago en proceso en Mercado Pago (OXXO esperando, revisión): no se reemplaza ese link. */
const IN_PROGRESS = new Set(["pending", "in_process", "authorized"]);

// ─── Carrito: pagar al momento (con o sin cuenta) ─────────────────────────

const viewerBuyerKey = (viewer: ClaimViewer) =>
  viewer.userId !== null ? `u:${viewer.userId}` : viewer.guestKey ? `g:${viewer.guestKey}` : null;

/** Disponibilidad y total en pesos del carrito (no bloquea nada). */
export async function quoteCart(list: { id: number; ownerRole?: string | null }, viewer: ClaimViewer, listCardIds: unknown): Promise<CartQuote> {
  // Un carrito ajeno que se fue sin pagar ya no debe verse como ocupada.
  await expireClaims(list.id).catch((error) => console.error("[list-cart] expire", error));
  const lines = await cartLines(list.id, viewer, listCardIds);
  const buyable = lines.filter((l) => l.status === "ok" || l.status === "mine");
  const priced = buyable.map((l) => ({ price: l.price, currency: (l.currency || "USD").toUpperCase() }));
  const complete = priced.length > 0 && priced.every((p) => p.price !== null && p.price > 0 && (p.currency === "USD" || p.currency === "MXN"));
  const subtotalUsd = round2(priced.filter((p) => p.currency === "USD").reduce((sum, p) => sum + (p.price ?? 0), 0));
  let rate: number | null = null;
  try {
    rate = (await saleFxFor(list.id)).rate;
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
    canPay: mercadoPagoFor(list.ownerRole, await listMpAccount(list.id)).ok && totalMxn !== null && buyable.length === lines.length,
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
  const mp = mercadoPagoFor(list.ownerRole ?? null, await listMpAccount(list.id));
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
  // Ya abrió Mercado Pago: ese link acepta pagos hasta `expiresAt`, así que las
  // cartas se guardan hasta entonces (nunca menos), aunque cierre esta página.
  // Si no, podría pagar cartas que ya se soltaron (Jesus17686, 2026-12-17).
  const untilMs = row.mpPreferenceId || state === "mp" ? row.expiresAt.getTime() : Math.min(row.expiresAt.getTime(), Date.now() + PRESENCE_MS[state]);
  const until = new Date(untilMs);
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
 * que bloqueó el carrito. Antes se
 * pregunta a Mercado Pago por si sí pagó. Devuelve las cartas para volver a
 * ponerlas en su carrito.
 */
export async function abandonCart(token: string): Promise<CartAbandonResult> {
  let row = await loadByToken(token);
  if (!row || row.kind !== "cart") return { result: "gone", listCardIds: [] };
  const listCardIds = (row.items as unknown as CheckoutItem[]).map((item) => item.listCardId);
  if (row.status === "PENDING" && row.mpPreferenceId) {
    try {
      // Primero se cierra el link en Mercado Pago (ya no acepta pagos nuevos) y
      // luego se pregunta si alcanzó a pagar.
      await expirePreference(row.mpPreferenceId, row.mpAccount);
      await syncCheckoutFromMercadoPago(token, null, "leave");
    } catch (error) {
      // Sin poder confirmar con Mercado Pago no se suelta nada: el cron lo revisa.
      console.error("[pago] abandon sync", error);
      return { result: "paying", listCardIds };
    }
    row = (await loadByToken(token)) ?? row;
  }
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

/** Marca PAID una sola vez (avisos repetidos / carreras) y paga sus cartas. */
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
  if (!updated.count) return { paid: false, lost: 0 };
  // Pagó tarde (su tiempo ya había vencido): si la carta sigue libre vuelve a ser suya.
  const lost = await reviveExpiredForPayment(row.claimIds);
  if (lost) {
    await prisma.userListCheckout.update({
      where: { id: row.id },
      data: { note: `Pagó, pero ${lost} carta(s) ya eran de alguien más cuando llegó el pago: reembolsa esa parte o arréglalo con el comprador.` },
    });
  }
  // Solo las que siguen bloqueadas pasan a pagadas (applyOwnerOp ignora lo demás).
  await applyOwnerOp(row.listId, row.claimIds, "paid");
  return { paid: true, lost };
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

/** ¿Siguen bloqueadas todas las cartas del cobro? (si no, hay que pedir otro link). */
async function isStale(row: CheckoutRow) {
  if (row.status !== "PENDING") return false;
  const active = await prisma.userListClaim.count({ where: { id: { in: row.claimIds }, status: "ACTIVE" } });
  return active < row.claimIds.length;
}

export async function getPublicCheckout(token: string): Promise<PublicCheckout | null> {
  const row = await loadByToken(token);
  if (!row) return null;
  const stale = await isStale(row);
  const mp = mercadoPagoFor(row.list.user?.role, row.mpAccount);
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
  // oharatcg.com (sin www) responde 307 hacia www y Mercado Pago NO sigue
  // redirecciones: TODOS los avisos de pago se perdían (2026-12-18, Vercel: POST
  // oharatcg.com/api/payments/mercadopago/webhook → 307; en Mercado Pago «502»).
  return raw.replace(/\/+$/, "").replace(/^https?:\/\/oharatcg\.com(?=$|[/:])/i, "https://www.oharatcg.com");
}

/** El comprador toca "Pagar con Mercado Pago": crea (o reutiliza) la preferencia y devuelve su link. */
export async function startMercadoPago(token: string, origin?: string) {
  const row = await loadByToken(token);
  if (!row) throw new ClaimError("Ese link de pago no existe", 404);
  if (row.status === "PAID") throw new ClaimError("Este pedido ya está pagado", 409);
  const again = "vuelve a la carpeta y paga tu carrito otra vez";
  if (row.status === "CANCELLED") throw new ClaimError(`Este link ya no es válido: ${again}`, 410);
  if (isExpired(row)) throw new ClaimError(`Este link venció: ${again}`, 410);
  if (await isStale(row)) {
    await prisma.userListCheckout.updateMany({
      where: { id: row.id, status: "PENDING" },
      data: { status: "CANCELLED", note: "Una carta ya no está disponible" },
    });
    throw new ClaimError(`Tu pedido cambió (una carta ya no está disponible): ${again}`, 409);
  }
  const mp = mercadoPagoFor(row.list.user?.role, row.mpAccount);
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
    // `?cuenta=2`: el aviso se valida con la clave de esa cuenta y el pago se pide con su token.
    notificationUrl: base.startsWith("https://") ? `${base}/api/payments/mercadopago/webhook${webhookQuery(row.mpAccount)}` : "",
    expiresAt: row.expiresAt,
    payerName: row.buyerName,
    // Carrito: solo pago inmediato (una carta no se queda bloqueada días esperando OXXO).
    instantOnly: row.kind === "cart",
    account: row.mpAccount,
  });
  await prisma.userListCheckout.update({
    where: { id: row.id },
    data: { mpPreferenceId: pref.id, mpInitPoint: pref.initPoint },
  });
  return { url: pref.initPoint };
}

// ─── Pagos de Mercado Pago ────────────────────────────────────────────────

type ApplyResult =
  | { handled: false; reason: string; checkoutId?: number }
  | { handled: true; paid: boolean; changed: boolean; checkoutId: number; reason: string | null };

/**
 * Aplica un pago (ya pedido a la API de Mercado Pago, nunca el del aviso).
 * Aprobado por el total en MXN → cobro pagado. Idempotente. Queda en el
 * registro de dinero (`PaymentEvent`): todo aviso, y de los otros caminos solo
 * lo que cambió algo.
 */
export async function applyMercadoPagoPayment(
  payment: MercadoPagoPayment,
  source: PaymentEventSource,
  account: string | null = null,
  /** Solo avisos: si la firma cuadró (ok) o no hay clave para revisarla (none). */
  signature: "ok" | "none" | null = null
) {
  const result = await applyPaymentCore(payment, storedMpAccount(account));
  const outcome = !result.handled ? "ignored" : result.paid ? "paid" : result.changed ? "noted" : "seen";
  if (source === "webhook" || outcome === "paid" || outcome === "noted") {
    await logPaymentEvent({
      source,
      outcome,
      topic: "payment",
      signature,
      paymentId: String(payment.id),
      mpStatus: payment.status ?? null,
      amount: Number.isFinite(Number(payment.transaction_amount)) ? Number(payment.transaction_amount) : null,
      checkoutId: result.checkoutId ?? null,
      account: storedMpAccount(account),
      detail: result.reason,
    });
  }
  return result;
}

async function applyPaymentCore(payment: MercadoPagoPayment, account: string | null): Promise<ApplyResult> {
  const ref = payment.external_reference ?? "";
  if (!ref.startsWith(REF_PREFIX)) return { handled: false, reason: "Pago de otra cosa (no es de una carpeta)" };
  const id = Number(ref.slice(REF_PREFIX.length));
  if (!Number.isInteger(id) || id <= 0) return { handled: false, reason: "Referencia inválida" };
  const row = await prisma.userListCheckout.findUnique({ where: { id } });
  if (!row) return { handled: false, reason: `Cobro #${id} no encontrado`, checkoutId: id };
  // El pago se pidió con el token de `account`: solo vale para un cobro de esa misma cuenta.
  if ((row.mpAccount ?? null) !== account) {
    return {
      handled: false,
      reason: `El pago es de «${mpAccount(account).label}» y el cobro #${id} es de «${mpAccount(row.mpAccount).label}»`,
      checkoutId: id,
    };
  }

  const paymentId = String(payment.id);
  const status = payment.status;
  const amount = Number(payment.transaction_amount ?? 0);
  const total = num(row.totalMxn);
  const changed = row.mpStatus !== status || row.mpPaymentId !== paymentId;

  if (status === "approved") {
    if (payment.currency_id && payment.currency_id !== "MXN") {
      const note = `Pago en ${payment.currency_id}: revisar`;
      await prisma.userListCheckout.update({ where: { id }, data: { mpStatus: status, mpPaymentId: paymentId, note } });
      return { handled: true, paid: false, changed, checkoutId: id, reason: note };
    }
    if (amount + 0.01 < total) {
      const note = `Pagó $${amount.toFixed(2)} de $${total.toFixed(2)}: revisar`;
      await prisma.userListCheckout.update({ where: { id }, data: { mpStatus: status, mpPaymentId: paymentId, note } });
      return { handled: true, paid: false, changed, checkoutId: id, reason: note };
    }
    const { paid, lost } = await settlePaid(row, {
      via: "mercadopago",
      paymentId,
      mpStatus: status,
      note: row.status === "CANCELLED" ? "Se pagó después de cancelarse el link: revisa las cartas" : null,
    });
    const reason = !paid
      ? null
      : lost
        ? `${lost} carta(s) ya eran de alguien más: reembolsa esa parte`
        : row.status === "CANCELLED"
          ? "Pagó después de cancelarse el link"
          : null;
    return { handled: true, paid, changed, checkoutId: id, reason };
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
  return {
    handled: true,
    paid: false,
    changed,
    checkoutId: id,
    reason: row.status === "PAID" && refunded ? `Ya estaba pagado y Mercado Pago dice: ${status}` : null,
  };
}

/** Avisos (webhook): llega solo el id; se pide el pago a la API. */
export async function handleMercadoPagoPaymentId(
  paymentId: string,
  account: string | null = null,
  signature: "ok" | "none" | null = null
) {
  const payment = await getPayment(paymentId, account);
  return applyMercadoPagoPayment(payment, "webhook", account, signature);
}

/**
 * Al regresar de Mercado Pago (o al refrescar el link): confirma con su API sin
 * esperar al aviso. Con `paymentId` (viene en la URL de regreso) o buscando
 * por la referencia del cobro.
 */
export async function syncCheckoutFromMercadoPago(
  token: string,
  paymentId?: string | null,
  source: Extract<PaymentEventSource, "return" | "leave"> = "return"
) {
  const row = await loadByToken(token);
  if (!row || row.status === "PAID" || !mercadoPagoFor(row.list.user?.role, row.mpAccount).ok) return;
  const ref = `${REF_PREFIX}${row.id}`;
  if (paymentId && /^\d{1,24}$/.test(paymentId)) {
    const payment = await getPayment(paymentId, row.mpAccount);
    if (payment.external_reference === ref) await applyMercadoPagoPayment(payment, source, row.mpAccount);
    return;
  }
  if (!row.mpPreferenceId) return; // nunca abrió Mercado Pago
  const payments = await searchPaymentsByReference(ref, row.mpAccount);
  const best = payments.find((p) => p.status === "approved") ?? payments[0];
  if (best) await applyMercadoPagoPayment(best, source, row.mpAccount);
}

// ─── Pagos cuyo aviso no llegó ────────────────────────────────────────────

/** Busca en Mercado Pago el pago de un cobro (por su referencia) y lo aplica. true si quedó pagado. */
async function reconcileCheckout(
  id: number,
  source: Extract<PaymentEventSource, "cron" | "recheck">,
  account: string | null
) {
  if (!isMercadoPagoConfigured(account)) return false;
  const payments = await searchPaymentsByReference(`${REF_PREFIX}${id}`, account);
  const best = payments.find((p) => p.status === "approved") ?? payments[0];
  if (!best) return false;
  const result = await applyMercadoPagoPayment(best, source, account);
  return result.handled && result.paid;
}


/**
 * Cron, ANTES de soltar carritos: a cada carrito que abrió Mercado Pago y ya
 * vence se le pregunta a Mercado Pago si pagó. El aviso (webhook) puede no
 * llegar y el comprador puede no regresar a /pago (Jesus17686, 2026-12-17:
 * pagó $327.30 y el sistema soltó sus 14 cartas). Devuelve cuántos quedaron pagados.
 */
export async function syncDueCartCheckouts(now = new Date()) {
  if (!isMercadoPagoConfigured()) return 0;
  const rows = await prisma.userListCheckout.findMany({
    where: { status: "PENDING", mpPreferenceId: { not: null }, createdAt: { gte: new Date(now.getTime() - 48 * HOUR_MS) } },
    select: { id: true, claimIds: true, expiresAt: true, mpAccount: true },
    orderBy: { createdAt: "asc" },
    take: 25,
  });
  if (!rows.length) return 0;
  const dueClaims = await prisma.userListClaim.findMany({
    where: { id: { in: rows.flatMap((r) => r.claimIds) }, status: "ACTIVE", expiresAt: { lte: now } },
    select: { id: true },
  });
  const due = new Set(dueClaims.map((c) => c.id));
  let paid = 0;
  for (const row of rows) {
    if (row.expiresAt > now && !row.claimIds.some((id) => due.has(id))) continue;
    try {
      if (await reconcileCheckout(row.id, "cron", row.mpAccount)) paid += 1;
    } catch (error) {
      console.error("[list-claims] mp sync", row.id, error);
    }
  }
  return paid;
}

/**
 * Cron, DESPUÉS de soltar: los cobros cancelados que sí abrieron Mercado Pago
 * se revisan otra vez por si el pago llegó tarde (cada corrida las primeras
 * 2 h, luego una vez por hora hasta 48 h). Si pagó, sus cartas vuelven a ser
 * suyas si siguen libres; si no, el cobro queda con nota para el dueño.
 */
export async function recheckCancelledCheckouts(now = new Date()) {
  if (!isMercadoPagoConfigured()) return 0;
  const hourly = now.getUTCMinutes() < 2;
  const rows = await prisma.userListCheckout.findMany({
    where: {
      status: "CANCELLED",
      mpPreferenceId: { not: null },
      paidAt: null,
      createdAt: { gte: new Date(now.getTime() - (hourly ? 48 : 2) * HOUR_MS) },
      OR: [{ mpStatus: null }, { mpStatus: { notIn: ["approved", "refunded", "charged_back", "cancelled"] } }],
    },
    select: { id: true, mpPreferenceId: true, updatedAt: true, mpAccount: true },
    orderBy: { createdAt: "desc" },
    take: 25,
  });
  let paid = 0;
  for (const row of rows) {
    try {
      // Recién cancelado (carrito nuevo, el dueño lo soltó…): se cierra el link en
      // Mercado Pago para que ya no se pueda pagar. Se repite unas veces por si falla.
      if (row.mpPreferenceId && now.getTime() - row.updatedAt.getTime() < 10 * 60 * 1000) {
        await expirePreference(row.mpPreferenceId, row.mpAccount).catch((error) => console.error("[list-claims] mp close", row.id, error));
      }
      if (await reconcileCheckout(row.id, "recheck", row.mpAccount)) paid += 1;
    } catch (error) {
      console.error("[list-claims] mp recheck", row.id, error);
    }
  }
  return paid;
}
