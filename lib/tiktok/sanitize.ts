/**
 * Limpia lo que la extensión copia del Seller Center de TikTok Shop («modo aprender», dueño 2026-12-24) ANTES de
 * guardarlo: Ohara solo necesita la FORMA de las órdenes y del live (ids, @, producto, cantidad, precio, estado, hora)
 * para construir después el lector de compras. Nunca dirección, teléfono, correo, pagos ni sesión.
 * La extensión (integrations/chrome-extension/tiktok-hook.js) aplica las MISMAS reglas; aquí se repiten por si acaso.
 * Puro: sin base ni red.
 */

/** Llaves que se tiran completas (con todo lo que traen dentro). */
export const SENSITIVE_KEY_RE =
  /(address|addr_|street|zip|postal|post_code|postcode|district|town|city|state_name|province|region_name|geo|latitude|longitude|lat_lng|phone|mobile|tel_|telephone|email|e_mail|mail_addr|recipient|receiver|consignee|contact|real_name|full_name|first_name|last_name|id_number|id_card|identity|passport|tax|rfc|curp|card|bank|iban|clabe|account_no|payment_method|pay_method|cvv|cookie|token|secret|password|passwd|signature|csrf|authorization|ip_addr|device_id)/i;

/** Rutas que nunca se leen (sesión, pagos, finanzas). */
export const BLOCKED_PATH_RE = /(login|logout|passport|auth|captcha|verify|account|security|payment|finance|bank|wallet|settle|payout|withdraw|tax|invoice|kyc)/i;
/** Rutas que sí interesan (órdenes y live). */
export const CAPTURE_PATH_RE = /(order|live|room|stream|product|sku|fulfil|package|trade|showcase|campaign)/i;

const EMAIL_VALUE_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// +52 664 123 4567, (664) 123-4567… (no toca ids largos sin separadores: las órdenes son números de 18 dígitos).
const PHONE_VALUE_RE = /(\+\d{1,3}[\s-]?)?\(?\d{2,3}\)?[\s-]\d{3,4}[\s-]\d{4}/g;

export const CAPTURE_LIMITS = { depth: 9, arrayItems: 40, stringChars: 300, totalChars: 40_000 } as const;

/** Solo la ruta (sin ?query: ahí viajan tokens). null = no se captura. */
export function capturePath(url: string): string | null {
  let path: string;
  try {
    path = new URL(url, "https://seller.tiktok.invalid").pathname;
  } catch {
    return null;
  }
  path = path.slice(0, 200);
  if (BLOCKED_PATH_RE.test(path) || !CAPTURE_PATH_RE.test(path)) return null;
  return path;
}

function cleanString(value: string) {
  return value.replace(EMAIL_VALUE_RE, "[correo]").replace(PHONE_VALUE_RE, "[tel]").slice(0, CAPTURE_LIMITS.stringChars);
}

/** Copia limpia del JSON. */
export function sanitizeCapture(value: unknown, depth = 0): unknown {
  if (value == null || typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "string") return cleanString(value);
  if (depth >= CAPTURE_LIMITS.depth) return "[…]";
  if (Array.isArray(value)) {
    const items = value.slice(0, CAPTURE_LIMITS.arrayItems).map((item) => sanitizeCapture(item, depth + 1));
    if (value.length > CAPTURE_LIMITS.arrayItems) items.push(`[+${value.length - CAPTURE_LIMITS.arrayItems} más]`);
    return items;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(key)) continue;
      out[key.slice(0, 80)] = sanitizeCapture(inner, depth + 1);
    }
    return out;
  }
  return null;
}

/** Limpio + recortado a un tamaño razonable. null = no vale la pena guardarlo. */
export function boundedCapture(value: unknown): unknown | null {
  const clean = sanitizeCapture(value);
  const text = JSON.stringify(clean ?? null);
  if (!text || text === "null" || text === "{}" || text === "[]") return null;
  if (text.length <= CAPTURE_LIMITS.totalChars) return clean;
  return { truncated: true, preview: text.slice(0, CAPTURE_LIMITS.totalChars) };
}
