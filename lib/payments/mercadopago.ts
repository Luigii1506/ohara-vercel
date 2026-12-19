import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Mercado Pago (México) — Checkout Pro por REST, sin SDK.
 *
 *   MERCADOPAGO_ACCESS_TOKEN    credencial de producción (APP_USR-…) de la app
 *                               en mercadopago.com.mx/developers → Tus integraciones
 *   MERCADOPAGO_WEBHOOK_SECRET  "clave secreta" de Webhooks (firma x-signature)
 *   MERCADOPAGO_LABEL           (opcional) nombre de esa cuenta en el panel
 *
 * Más cuentas (cada carpeta elige cuál recibe su dinero, `UserList.mpAccount`):
 *   MERCADOPAGO_ACCOUNT_2_TOKEN / _SECRET / _LABEL   … hasta la 5.
 * Cada cobro guarda su cuenta (`UserListCheckout.mpAccount`) y TODO lo de ese
 * cobro usa esa cuenta; el aviso llega con `?cuenta=<llave>`.
 *
 * Una cuenta de México cobra en pesos (currency_id "MXN"). Nunca confiamos en
 * lo que diga el aviso: siempre se vuelve a pedir el pago a la API con nuestro
 * token (no se puede falsificar). La firma es una capa extra.
 */

const API = "https://api.mercadopago.com";

export class MercadoPagoError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

// ─── Cuentas ──────────────────────────────────────────────────────────────

/** Llave de la cuenta principal (en la base se guarda como null). */
export const MP_MAIN = "principal";
const EXTRA_KEYS = ["2", "3", "4", "5"] as const;

export type MpAccount = { key: string; label: string; token: string | null; secret: string | null };

const env = (name: string) => process.env[name]?.trim() || null;

/** Todas las cuentas configuradas en Vercel (la principal primero). Los tokens NUNCA salen al navegador. */
export function mpAccounts(): MpAccount[] {
  const main: MpAccount = {
    key: MP_MAIN,
    label: env("MERCADOPAGO_LABEL") || "Principal",
    token: env("MERCADOPAGO_ACCESS_TOKEN"),
    secret: env("MERCADOPAGO_WEBHOOK_SECRET"),
  };
  const extra = EXTRA_KEYS.map((key) => ({
    key,
    label: env(`MERCADOPAGO_ACCOUNT_${key}_LABEL`) || `Cuenta ${key}`,
    token: env(`MERCADOPAGO_ACCOUNT_${key}_TOKEN`),
    secret: env(`MERCADOPAGO_ACCOUNT_${key}_SECRET`),
  })).filter((account) => account.token);
  return [main, ...extra];
}

/** Normaliza lo guardado (null / "principal" / "2"…) a una llave conocida, o null si no existe. */
export function normalizeMpAccount(value: unknown): string | null {
  if (value === null || value === undefined || value === "" || value === MP_MAIN) return MP_MAIN;
  const key = String(value);
  return (EXTRA_KEYS as readonly string[]).includes(key) ? key : null;
}

/** La cuenta de una carpeta o cobro (null = principal). Una llave que ya no existe en Vercel = sin token. */
export function mpAccount(value: string | null | undefined): MpAccount {
  const key = normalizeMpAccount(value);
  const found = key ? mpAccounts().find((account) => account.key === key) : null;
  return found ?? { key: String(value ?? MP_MAIN), label: `Cuenta ${value ?? ""}`.trim(), token: null, secret: null };
}

/** Lo que se guarda en la base: null para la principal. */
export const storedMpAccount = (key: string | null | undefined) => (!key || key === MP_MAIN ? null : key);

/** ¿Hay al menos una cuenta (o la de esa llave) lista para cobrar? */
export const isMercadoPagoConfigured = (account?: string | null) =>
  account === undefined ? mpAccounts().some((a) => a.token) : Boolean(mpAccount(account).token);

/** Parámetro del aviso para cuentas que no son la principal (`?cuenta=2`). */
export const webhookQuery = (account: string | null | undefined) => {
  const key = storedMpAccount(account);
  return key ? `?cuenta=${encodeURIComponent(key)}` : "";
};

async function call<T>(
  path: string,
  init: RequestInit & { idempotencyKey?: string; account?: string | null } = {}
): Promise<T> {
  const { account: accountKey, ...restInit } = init;
  const account = mpAccount(accountKey ?? null);
  const token = account.token;
  if (!token) throw new MercadoPagoError(`Mercado Pago no está configurado (${account.label})`, 503);
  init = restInit;
  const { idempotencyKey, ...rest } = init;
  const res = await fetch(`${API}${path}`, {
    ...rest,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "X-Idempotency-Key": idempotencyKey } : {}),
    },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    console.error("[mercadopago]", path, res.status, json);
    throw new MercadoPagoError(json?.message || `Mercado Pago respondió ${res.status}`, res.status >= 500 ? 502 : 400);
  }
  return json as T;
}

// ─── Comisión ─────────────────────────────────────────────────────────────

/**
 * Tarifa pública de Mercado Pago México (Link de pago / Checkout, dinero al
 * instante): 3.49 % + $4.00 por venta, más IVA (16 %) sobre ambos. Si en tu
 * cuenta eliges recibir el dinero en 7 o 30 días la comisión baja; ajusta aquí.
 */
export const MP_FEE = { pct: 0.0349, fixed: 4, iva: 0.16 } as const;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Lo que cobra Mercado Pago por una venta de `total` pesos. */
export function mercadoPagoFee(total: number) {
  return round2((total * MP_FEE.pct + MP_FEE.fixed) * (1 + MP_FEE.iva));
}

/** Total a cobrar para que al vendedor le lleguen `net` pesos limpios. */
export function grossUpForFee(net: number) {
  const k = 1 + MP_FEE.iva;
  return Math.ceil(((net + MP_FEE.fixed * k) / (1 - MP_FEE.pct * k)) * 100) / 100;
}

// ─── Preferencias (link de pago de Checkout Pro) ──────────────────────────

export type PreferenceItem = { id: string; title: string; quantity: number; unit_price: number; picture_url?: string };

export async function createPreference(input: {
  externalReference: string;
  items: PreferenceItem[];
  backUrl: string;
  /** https obligatorio; vacío = sin avisos. */
  notificationUrl: string;
  expiresAt: Date;
  payerName?: string;
  /** Sin efectivo (OXXO, cajeros): pago al momento. */
  instantOnly?: boolean;
  /** Cuenta que recibe el dinero (null = principal). */
  account?: string | null;
}) {
  const body = {
    items: input.items.map((item) => ({ ...item, currency_id: "MXN", category_id: "others" })),
    external_reference: input.externalReference,
    ...(input.notificationUrl ? { notification_url: input.notificationUrl } : {}),
    back_urls: { success: input.backUrl, pending: input.backUrl, failure: input.backUrl },
    auto_return: "approved",
    expires: true,
    expiration_date_to: input.expiresAt.toISOString(),
    statement_descriptor: "OHARATCG",
    ...(input.payerName ? { payer: { name: input.payerName } } : {}),
    ...(input.instantOnly
      ? { payment_methods: { excluded_payment_types: [{ id: "ticket" }, { id: "atm" }] } }
      : {}),
  };
  const pref = await call<{ id: string; init_point: string }>("/checkout/preferences", {
    method: "POST",
    body: JSON.stringify(body),
    idempotencyKey: `pref-${input.externalReference}`,
    account: input.account ?? null,
  });
  if (!pref?.id || !pref?.init_point) throw new MercadoPagoError("Mercado Pago no devolvió el link de pago");
  return { id: pref.id, initPoint: pref.init_point };
}

/**
 * Cierra un link de Checkout Pro: desde ahora Mercado Pago ya no acepta pagos
 * ahí. Se usa al cancelar un cobro, para que nadie pague cartas que ya se
 * soltaron.
 */
export async function expirePreference(id: string, account: string | null = null) {
  await call<unknown>(`/checkout/preferences/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify({ expires: true, expiration_date_to: new Date().toISOString() }),
    account,
  });
}

// ─── Pagos ────────────────────────────────────────────────────────────────

export type MercadoPagoPayment = {
  id: number | string;
  status: string;
  status_detail?: string;
  external_reference?: string | null;
  transaction_amount?: number;
  currency_id?: string;
  date_approved?: string | null;
};

export const getPayment = (id: string | number, account: string | null = null) =>
  call<MercadoPagoPayment>(`/v1/payments/${encodeURIComponent(String(id))}`, { account });

/** Pagos de una referencia (más reciente primero): respaldo si el aviso se tarda. */
export async function searchPaymentsByReference(externalReference: string, account: string | null = null) {
  const qs = new URLSearchParams({ external_reference: externalReference, sort: "date_created", criteria: "desc" });
  const json = await call<{ results?: MercadoPagoPayment[] }>(`/v1/payments/search?${qs}`, { account });
  return json.results ?? [];
}

// ─── Firma de los avisos (webhooks) ───────────────────────────────────────

/**
 * Valida `x-signature` ("ts=…,v1=…"): HMAC-SHA256 (hex) con la clave secreta
 * sobre "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" (se omiten las
 * partes que no vengan; data.id alfanumérico va en minúsculas).
 *   true = válida · false = inválida · null = no hay clave configurada.
 */
export function verifyWebhookSignature(input: {
  signature: string | null;
  requestId: string | null;
  dataId: string | null;
  /** Cuenta del aviso (`?cuenta=`): cada app de Mercado Pago tiene su clave. */
  account?: string | null;
}): boolean | null {
  const secret = mpAccount(input.account ?? null).secret;
  if (!secret) return null;
  if (!input.signature) return false;
  const parts = Object.fromEntries(
    input.signature.split(",").map((part) => {
      const [k, ...v] = part.split("=");
      return [k.trim(), v.join("=").trim()];
    })
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return false;
  const id = input.dataId ? (/^[a-z0-9]+$/i.test(input.dataId) ? input.dataId.toLowerCase() : input.dataId) : null;
  let manifest = "";
  if (id) manifest += `id:${id};`;
  if (input.requestId) manifest += `request-id:${input.requestId};`;
  manifest += `ts:${ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(v1);
  return a.length === b.length && timingSafeEqual(a, b);
}
