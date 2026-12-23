/**
 * La hora de la tienda (dueño 2026-12-22: «todo pasa aquí en Tijuana»; antes todo era hora del centro de México y
 * el diario, el ranking y los lives cambiaban 2 horas antes). UNA sola zona para todo: días, semanas y fechas que se
 * ven. Tijuana sí cambia de horario (como California): UTC−8 en invierno, UTC−7 en verano, así que NUNCA usar un
 * desfase fijo: siempre estas funciones.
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
