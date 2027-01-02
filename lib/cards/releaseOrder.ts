/**
 * Orden «más nuevas primero» (dueño 2027-01-01): los sets del más nuevo al más viejo por su fecha de salida, y al final las
 * promos, los DON!! y todo lo demás. Puro. La base guarda el resultado en `Card.releaseRank` (mayor = más nuevo, 0 = al
 * final) y lo mantiene al día `lib/cards/releaseOrderSync.ts`.
 */

/** Fechas de https://onepiece.limitlesstcg.com/cards (1 ene 2027). Es el respaldo: la tarea de cada hora lee las de ese momento. */
export const SET_RELEASES: Record<string, string> = {
  OP01: "2022-12-02", OP02: "2023-03-10", OP03: "2023-06-30", OP04: "2023-09-22", OP05: "2023-12-08", OP06: "2024-03-15",
  OP07: "2024-06-28", OP08: "2024-09-13", OP09: "2024-12-13", OP10: "2025-03-21", OP11: "2025-06-06", OP12: "2025-08-22",
  OP13: "2025-11-07", OP14: "2026-01-16", OP15: "2026-04-03", OP16: "2026-06-12", OP17: "2026-08-28", OP18: "2026-11-20",
  EB01: "2024-05-03", EB02: "2025-05-09", EB03: "2026-02-20", EB05: "2026-10-30",
  PRB01: "2024-11-08", PRB02: "2025-10-03",
  ST01: "2022-12-02", ST02: "2022-12-02", ST03: "2022-12-02", ST04: "2022-12-02", ST05: "2023-02-03", ST06: "2023-03-10",
  ST07: "2023-06-30", ST08: "2023-08-11", ST09: "2023-08-11", ST10: "2023-11-10", ST11: "2024-02-02", ST12: "2024-03-15",
  ST13: "2024-04-19", ST14: "2024-08-16", ST15: "2024-10-25", ST16: "2024-10-25", ST17: "2024-10-25", ST18: "2024-10-25",
  ST19: "2024-10-25", ST20: "2024-10-25", ST21: "2025-03-14", ST22: "2025-09-05", ST23: "2025-06-06", ST24: "2025-06-06",
  ST25: "2025-06-06", ST26: "2025-06-06", ST27: "2025-06-06", ST28: "2025-06-06", ST29: "2026-01-16", ST30: "2026-06-12",
  ST31: "2026-07-31", ST32: "2026-07-31", ST33: "2026-07-31", ST34: "2026-07-31", ST35: "2026-07-31", ST36: "2026-07-31",
  ST37: "2026-12-18", ST38: "2026-12-18",
};

/** En inglés EB04 no salió solo: venía dentro de OP14 (OP14-EB04). */
const SAME_DATE: Record<string, string> = { EB04: "OP14" };

const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_DAY = Date.UTC(2020, 0, 1);
/** Un set que todavía no tiene fecha y va después del último conocido (OP19): es lo más nuevo que hay. */
const UNRELEASED = 9999;

/** El mismo día van primero los boosters, luego extra, premium y mazos de inicio. */
const SERIES: Record<string, number> = { OP: 3, EB: 2, PRB: 1, ST: 0 };
const SET_RE = /^(OP|EB|PRB|ST)(\d{2})$/;

/** «OP18-001» → «OP18»; las promos (P-001) y lo que no es un set → null. */
export const setOfCode = (code: string): string | null => code.toUpperCase().match(/^((?:OP|EB|PRB|ST)\d{2})-/)?.[1] ?? null;

const dayOf = (date: string) => Math.round((Date.parse(`${date}T00:00:00Z`) - FIRST_DAY) / DAY_MS);

/** Qué tan nuevo es un set (mayor = más nuevo); 0 = no es un set. */
export function releaseRankOfSet(set: string, releases: Record<string, string> = SET_RELEASES): number {
  const match = set.match(SET_RE);
  if (!match) return 0;
  const [, series, digits] = match;
  const number = Number(digits);
  const known = releases[set] ?? releases[SAME_DATE[set]];

  let day = known ? dayOf(known) : UNRELEASED;
  if (!known) {
    // Sin fecha y hay uno posterior de su serie: se queda junto al anterior.
    const others = Object.keys(releases)
      .map((code) => code.match(SET_RE))
      .filter((m): m is RegExpMatchArray => m?.[1] === series)
      .map((m) => Number(m[2]))
      .sort((a, b) => a - b);
    if (others.some((n) => n > number)) {
      const before = others.filter((n) => n < number).pop();
      day = before === undefined ? 1 : dayOf(releases[`${series}${String(before).padStart(2, "0")}`]);
    }
  }
  return day * 1000 + SERIES[series] * 100 + number;
}

/** Las fechas de la página de sets de Limitless («OP18 | The Dominance of God | 20 Nov 26»). */
export function parseLimitlessReleases(rows: string[][]): Record<string, string> {
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const releases: Record<string, string> = {};
  for (const [code, , date] of rows) {
    const parts = date?.trim().match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{2})$/);
    const month = parts ? months.indexOf(parts[2].toLowerCase()) : -1;
    if (!SET_RE.test(code?.trim() ?? "") || !parts || month < 0) continue;
    releases[code.trim()] = `20${parts[3]}-${String(month + 1).padStart(2, "0")}-${parts[1].padStart(2, "0")}`;
  }
  return releases;
}
