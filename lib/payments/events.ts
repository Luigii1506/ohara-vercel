import { mpAccount } from "@/lib/payments/mercadopago";
import { prisma } from "@/lib/prisma";

/**
 * Registro de dinero de Mercado Pago (dueño 2026-12-18: «si es de dinero, quiero
 * registro»). Guarda cada aviso (webhook) que llega —aceptado, ignorado o
 * rechazado— y cada vez que Ohara confirma o anota un pago por otro camino.
 * Así se sabe si los avisos llegan y por dónde se confirmó cada pago.
 *
 * Nunca guarda firmas, llaves, tokens ni datos del comprador: solo ids, estados,
 * montos y la razón. Escribir aquí NUNCA rompe un pago (los errores se tragan).
 */

export type PaymentEventSource = "webhook" | "return" | "leave" | "cron" | "recheck";
/**
 * paid = este paso marcó el cobro pagado · noted = cambió su estado sin pagarlo
 * (en revisión, rechazado, pagó de menos…) · seen = aviso de algo que ya se sabía
 * (p. ej. ya se había confirmado al regresar a /pago) · ignored = aviso que no es
 * de un pago nuestro · rejected = firma inválida · error = no se pudo procesar.
 */
export type PaymentEventOutcome = "paid" | "noted" | "seen" | "ignored" | "rejected" | "error";

export type PaymentEventInput = {
  source: PaymentEventSource;
  outcome: PaymentEventOutcome;
  topic?: string | null;
  action?: string | null;
  signature?: "ok" | "none" | "bad" | null;
  httpStatus?: number | null;
  paymentId?: string | null;
  mpStatus?: string | null;
  amount?: number | null;
  checkoutId?: number | null;
  /** Cuenta de Mercado Pago (null o "principal" = la principal). */
  account?: string | null;
  detail?: string | null;
};

const clip = (value: string | null | undefined, max: number) => (value ? value.slice(0, max) : null);

/** Avisos basura (cualquiera puede llamar al webhook): máximo 20 por minuto de cada tipo. */
const NOISY: PaymentEventOutcome[] = ["ignored", "rejected", "error"];
const NOISY_PER_MINUTE = 20;

export async function logPaymentEvent(input: PaymentEventInput) {
  try {
    if (NOISY.includes(input.outcome)) {
      const recent = await prisma.paymentEvent.count({
        where: { outcome: input.outcome, createdAt: { gte: new Date(Date.now() - 60_000) } },
      });
      if (recent >= NOISY_PER_MINUTE) return;
    }
    await prisma.paymentEvent.create({
      data: {
        source: input.source,
        outcome: input.outcome,
        topic: clip(input.topic, 60),
        action: clip(input.action, 60),
        signature: input.signature ?? null,
        httpStatus: input.httpStatus ?? null,
        paymentId: clip(input.paymentId, 40),
        mpStatus: clip(input.mpStatus, 40),
        amount: input.amount ?? null,
        checkoutId: input.checkoutId ?? null,
        account: input.account && input.account !== "principal" ? clip(input.account, 20) : null,
        detail: clip(input.detail, 300),
      },
    });
  } catch (error) {
    console.error("[payment-events] no se pudo guardar", error);
  }
}

/** Se guarda 180 días. */
const KEEP_MS = 180 * 24 * 3600_000;

export async function prunePaymentEvents(now = new Date()) {
  const { count } = await prisma.paymentEvent.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - KEEP_MS) } } });
  return count;
}

// ─── Para el panel («Ventas» → Ajustes) ───────────────────────────────────

export type PaymentEventRow = {
  id: number;
  at: string;
  source: PaymentEventSource;
  outcome: PaymentEventOutcome;
  topic: string | null;
  action: string | null;
  signature: string | null;
  httpStatus: number | null;
  paymentId: string | null;
  mpStatus: string | null;
  amount: number | null;
  checkoutId: number | null;
  /** Nombre de la cuenta de Mercado Pago si no es la principal. */
  accountLabel: string | null;
  detail: string | null;
};

/**
 * ok = llegan avisos de pagos · rejected = llegan pero con firma inválida (la clave
 * secreta no coincide) · wrong_topic = llegan avisos, pero de otro tipo (no «Pagos»)
 * · missing = hubo pagos y ningún aviso · unknown = todavía no hay pagos registrados.
 */
export type WebhookHealth = "ok" | "rejected" | "wrong_topic" | "missing" | "unknown";

export type PaymentEventsSummary = {
  health: WebhookHealth;
  days: number;
  /** Último aviso de un pago que sí procesamos (pagado, anotado o ya sabido). */
  lastWebhookOk: string | null;
  lastRejected: { at: string; detail: string | null } | null;
  lastIgnored: { at: string; topic: string | null; detail: string | null } | null;
  lastError: { at: string; detail: string | null } | null;
  /** Cobros pagados en el periodo, por el camino que los confirmó primero. */
  paidBy: Record<PaymentEventSource, number>;
  events: PaymentEventRow[];
};

const SUMMARY_DAYS = 30;
const ACCEPTED: PaymentEventOutcome[] = ["paid", "noted", "seen"];

export async function paymentEventsSummary(): Promise<PaymentEventsSummary> {
  const since = new Date(Date.now() - SUMMARY_DAYS * 24 * 3600_000);
  const webhook = { source: "webhook", createdAt: { gte: since } } as const;
  const [okRow, rejectedRow, ignoredRow, errorRow, paidGroups, events] = await Promise.all([
    prisma.paymentEvent.findFirst({ where: { ...webhook, outcome: { in: ACCEPTED } }, orderBy: { createdAt: "desc" } }),
    // Copias en formato viejo (IPN: sin `action`, antes se rechazaban por firma) no cuentan: no son la clave mal.
    prisma.paymentEvent.findFirst({ where: { ...webhook, outcome: "rejected", action: { not: null } }, orderBy: { createdAt: "desc" } }),
    prisma.paymentEvent.findFirst({
      where: { ...webhook, outcome: "ignored", NOT: { topic: { startsWith: "ipn:" } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.paymentEvent.findFirst({ where: { ...webhook, outcome: "error" }, orderBy: { createdAt: "desc" } }),
    prisma.paymentEvent.groupBy({ by: ["source"], where: { outcome: "paid", createdAt: { gte: since } }, _count: true }),
    prisma.paymentEvent.findMany({ where: { createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 40 }),
  ]);

  const paidBy = { webhook: 0, return: 0, leave: 0, cron: 0, recheck: 0 } as PaymentEventsSummary["paidBy"];
  for (const g of paidGroups) if (g.source in paidBy) paidBy[g.source as PaymentEventSource] = g._count;
  const paidTotal = Object.values(paidBy).reduce((a, b) => a + b, 0);

  // Lo más reciente manda: un rechazo después del último aviso bueno = algo cambió.
  const t = (row: { createdAt: Date } | null) => row?.createdAt.getTime() ?? 0;
  let health: WebhookHealth;
  if (rejectedRow && t(rejectedRow) > t(okRow)) health = "rejected";
  else if (okRow) health = "ok";
  else if (ignoredRow) health = "wrong_topic";
  else if (paidTotal > 0) health = "missing";
  else health = "unknown";

  return {
    health,
    days: SUMMARY_DAYS,
    lastWebhookOk: okRow?.createdAt.toISOString() ?? null,
    lastRejected: rejectedRow ? { at: rejectedRow.createdAt.toISOString(), detail: rejectedRow.detail } : null,
    lastIgnored: ignoredRow ? { at: ignoredRow.createdAt.toISOString(), topic: ignoredRow.topic, detail: ignoredRow.detail } : null,
    lastError: errorRow ? { at: errorRow.createdAt.toISOString(), detail: errorRow.detail } : null,
    paidBy,
    events: events.map((e) => ({
      id: e.id,
      at: e.createdAt.toISOString(),
      source: e.source as PaymentEventSource,
      outcome: e.outcome as PaymentEventOutcome,
      topic: e.topic,
      action: e.action,
      signature: e.signature,
      httpStatus: e.httpStatus,
      paymentId: e.paymentId,
      mpStatus: e.mpStatus,
      amount: e.amount === null ? null : Number(e.amount),
      checkoutId: e.checkoutId,
      accountLabel: e.account ? mpAccount(e.account).label : null,
      detail: e.detail,
    })),
  };
}
