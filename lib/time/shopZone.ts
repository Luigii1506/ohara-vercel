/**
 * Dos relojes (dueño 2026-12-22):
 *   · Lo PERSONAL va en la hora local de cada quien (su navegador manda su zona en `x-tz`, `lib/time/localZone.ts`):
 *     el diario de Berries, «Tus compras» por día, las fechas y horas que ve. Usa `dayIn(fecha, zona)`.
 *   · Lo que es UNO para todos (ranking Rey/Yonko, Berries de la semana, fin de día de un VIP, lo que no sabe de quién es
 *     —un «hoy es mi cumple» del chat—) cierra con la hora de la tienda: `SHOP_TZ` (la del dueño, Tijuana). Antes todo
 *     era hora del centro de México y cambiaba 2 h antes para el dueño.
 * Tijuana sí cambia de horario (UTC−8 invierno / UTC−7 verano): NUNCA un desfase fijo ni «semana = 7 × 24 h».
 *
 * Puro (sin servidor): lo usan también los componentes.
 */

export const SHOP_TZ = "America/Tijuana";

const ymdFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: SHOP_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: SHOP_TZ,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** «2026-12-21» en la hora de la tienda. */
export const shopDay = (date: Date | number) => ymdFormatter.format(typeof date === "number" ? new Date(date) : date);

/** ¿Es una zona IANA que este motor conoce? («America/Mexico_City», «Europe/Madrid»…) */
export function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || !value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** La zona si es válida; si no, la de la tienda. */
export const zoneOr = (value: unknown) => (isTimeZone(value) ? value : SHOP_TZ);

const dayFormatters = new Map<string, Intl.DateTimeFormat>();
/** «2026-12-21» en la zona de esa persona (sin zona válida = hora de la tienda). */
export function dayIn(date: Date | number | string, timeZone?: string | null): string {
  const zone = zoneOr(timeZone);
  let formatter = dayFormatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
    dayFormatters.set(zone, formatter);
  }
  return formatter.format(new Date(date));
}

/** Cuánto va la hora de la tienda adelante de UTC en ese instante (negativo: −8 h en invierno). */
export function shopOffsetMs(at: Date | number): number {
  const ms = typeof at === "number" ? at : at.getTime();
  const parts: Record<string, number> = {};
  for (const part of partsFormatter.formatToParts(new Date(ms))) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/** 00:00 hora de la tienda de ese día (año, mes 1–12, día; el día puede pasarse del mes: Date.UTC lo acomoda). */
export function shopMidnight(year: number, month: number, day: number): Date {
  const guess = Date.UTC(year, month - 1, day);
  let utc = guess - shopOffsetMs(guess);
  // Cambio de horario entre la medianoche UTC y la local: con el desfase de ese instante queda exacto.
  utc = guess - shopOffsetMs(utc);
  return new Date(utc);
}

/** 00:00 hora de la tienda del día de `at`. */
export function startOfShopDay(at: Date | number = Date.now()): Date {
  const [y, m, d] = shopDay(at).split("-").map(Number);
  return shopMidnight(y, m, d);
}

/** Lunes 00:00 hora de la tienda de la semana de `at`. */
export function shopWeekStart(at: Date | number = Date.now()): Date {
  const [y, m, d] = shopDay(at).split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const sinceMonday = (weekday + 6) % 7;
  return shopMidnight(y, m, d - sinceMonday);
}

/** «YYYY-MM-DD» → 23:59:59 de ese día en la hora de la tienda. */
export function endOfShopDay(day: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim());
  if (!match) return null;
  const next = shopMidnight(Number(match[1]), Number(match[2]), Number(match[3]) + 1);
  return new Date(next.getTime() - 1000);
}
