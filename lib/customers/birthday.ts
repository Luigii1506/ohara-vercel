import { SHOP_TZ } from "@/lib/time/shopZone";

/**
 * Cumpleaños de los clientes (dueño 2026-12-18: «estaría bien actualizar las fechas del cumpleaños»). Solo día y mes:
 * el año NUNCA se guarda aunque lo escriban. Puro (sin BD): lo usan el ingest, el backfill, la ficha y Muse.
 *
 * Del chat salen frases como «Mi cumpleaños es el 18 de diciembre», «Cumplo años el 3 de mayo», «yo también cumplo el
 * 2 de enero», «my birthday is december 18» o «hoy es mi cumpleaños» (= el día del mensaje, hora de México). Se ignora
 * lo que es de otra persona («el cumple de mi hijo», «Soy X, mi cumpleaños…» escrito desde otra cuenta), aniversarios
 * («cumplo 3 meses comprando»), mensajes con dos fechas distintas y fechas imposibles («31 de febrero»).
 */

export type Birthday = { month: number; day: number };
export type ParsedBirthday = Birthday & { today: boolean };

const TZ = SHOP_TZ;

const MONTHS: Record<string, number> = {
  enero: 1, ene: 1, january: 1, jan: 1,
  febrero: 2, feb: 2, february: 2,
  marzo: 3, mar: 3, march: 3,
  abril: 4, abr: 4, april: 4, apr: 4,
  mayo: 5, may: 5,
  junio: 6, jun: 6, june: 6,
  julio: 7, jul: 7, july: 7,
  agosto: 8, ago: 8, august: 8, aug: 8,
  septiembre: 9, setiembre: 9, sept: 9, sep: 9, september: 9,
  octubre: 10, oct: 10, october: 10,
  noviembre: 11, nov: 11, november: 11,
  diciembre: 12, dic: 12, december: 12, dec: 12,
};
const MONTH_ALT = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");

export const MONTH_NAMES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MONTH_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Pre-filtro barato (antes de parsear cada mensaje del chat). */
export const BIRTHDAY_HINT_RE = /cumple|cumplo|naci|nací|birthday|bday/i;

const SELF_RE = /\b(mi\s+cumple\w*|cumplo|naci|my\s+birthday|my\s+bday)\b/;
const TODAY_RE =
  /(\bhoy\s+(es\s+)?mi\s+cumple\w*|\bhoy\s+cumplo|\bes\s+mi\s+cumple\w*\s+hoy|(^|\b(si|hola|tio|oye|ya)\s+)(tio\s+)?es\s+mi\s+cumple\w*\b(?!\s+(el|es|sera|seria|fue|en|cuando))|\btoday\s+(is\s+)?my\s+(birthday|bday)|\bits\s+my\s+(birthday|bday)\s+today)/;
/** De otra persona o no es un cumpleaños. */
const OTHER_RE =
  /\b(soy\s+@?\w+|el\s+cumple\w*\s+de|(hijo|hija|esposa|esposo|novia|novio|mama|papa|hermano|hermana|bebe|abuel[oa]|amig[oa]|herman[oa])\s+cumple|cumple\s+mi\s+\w+|meses|semanas|comprando|casad[oa]s?|novios|aniversario|viendo)\b/;
const NAMED_DATE_RE = new RegExp(`\\b(\\d{1,2})\\s*(?:de\\s+)?(${MONTH_ALT})\\b`, "g");
const NAMED_DATE_EN_RE = new RegExp(`\\b(${MONTH_ALT})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, "g");
/** dd/mm (México); dd/mm/aa también, el año se tira. */
const NUMERIC_DATE_RE = /\b(\d{1,2})\s*[/\-.]\s*(\d{1,2})(?:\s*[/\-.]\s*\d{2,4})?\b/g;

export const validBirthday = (month: number, day: number) =>
  Number.isInteger(month) && Number.isInteger(day) && month >= 1 && month <= 12 && day >= 1 && day <= DAYS_IN[month - 1];

/** Día y mes de una fecha en la hora de México. */
export function mexicoMonthDay(at: Date): Birthday {
  const [month, day] = new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "numeric", day: "numeric" })
    .format(at)
    .split("/")
    .map(Number);
  return { month, day };
}

/** El cumpleaños que alguien dice de SÍ MISMO en un mensaje (o null). `at` = cuándo lo escribió (para «hoy»). */
export function parseBirthday(raw: string | null | undefined, at: Date): ParsedBirthday | null {
  if (!raw || !BIRTHDAY_HINT_RE.test(raw)) return null;
  const text = fold(raw).replace(/@\S+/g, " ");
  if (!SELF_RE.test(text) && !TODAY_RE.test(text)) return null;
  if (OTHER_RE.test(text)) return null;

  const found = new Map<string, Birthday>();
  const add = (month: number, day: number) => {
    if (validBirthday(month, day)) found.set(`${month}-${day}`, { month, day });
    else found.set(`bad-${month}-${day}`, { month: 0, day: 0 });
  };
  for (const m of Array.from(text.matchAll(NAMED_DATE_RE))) add(MONTHS[m[2]], Number(m[1]));
  for (const m of Array.from(text.matchAll(NAMED_DATE_EN_RE))) add(MONTHS[m[1]], Number(m[2]));
  if (!found.size) for (const m of Array.from(text.matchAll(NUMERIC_DATE_RE))) add(Number(m[2]), Number(m[1]));

  if (found.size === 1) {
    const only = Array.from(found.values())[0];
    return only.month ? { ...only, today: false } : null;
  }
  if (found.size > 1) return null;
  if (TODAY_RE.test(text)) return { ...mexicoMonthDay(at), today: true };
  return null;
}

/** «18 de diciembre». */
export const birthdayLabel = (b: Birthday) => `${b.day} de ${MONTH_NAMES[b.month - 1]}`;
/** «18 dic». */
export const birthdayShort = (b: Birthday) => `${b.day} ${MONTH_SHORT[b.month - 1]}`;

/** Días que faltan para su próximo cumpleaños (0 = hoy), en días de calendario de México. */
export function daysUntilBirthday(b: Birthday, now: Date): number {
  const today = mexicoMonthDay(now);
  const year = Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric" }).format(now));
  const base = Date.UTC(year, today.month - 1, today.day);
  // 29 de febrero en año no bisiesto → 28 de febrero.
  const dayIn = (y: number) => (b.month === 2 && b.day === 29 && new Date(Date.UTC(y, 1, 29)).getUTCMonth() !== 1 ? 28 : b.day);
  let next = Date.UTC(year, b.month - 1, dayIn(year));
  if (next < base) next = Date.UTC(year + 1, b.month - 1, dayIn(year + 1));
  return Math.round((next - base) / 86_400_000);
}

/** «hoy», «mañana», «en 5 días» o null si falta más de `within` días. */
export function birthdaySoon(b: Birthday, now: Date, within = 7): string | null {
  const days = daysUntilBirthday(b, now);
  if (days > within) return null;
  return days === 0 ? "hoy" : days === 1 ? "mañana" : `en ${days} días`;
}
