import type { Prisma } from "@prisma/client";

/**
 * Qué cartas se juegan en Standard (dueño 2026-12-21: «no quiero mostrar las cartas que no son legales»). Puro: lo usan
 * la consulta de cartas (`standardLegalWhere`) y el sync de bloques (`scripts/scrape-limitless-legality.ts`).
 *
 * Reglas oficiales de Bandai (en.onepiece-cardgame.com/rules/blockicon-card/ y /rules/restriction/, revisadas el
 * 2026-12-21):
 *  - El número de abajo a la derecha de la carta es su BLOQUE. Cada 1 de abril sale el más viejo: abr 2026–mar 2027 se
 *    juegan ②–⑤ (el ① ya rotó), abr 2027–mar 2028 ③–⑥…
 *  - Una carta reimpresa con un bloque más nuevo hace legales TODAS sus impresiones viejas (cuenta por número de carta):
 *    `Card.regulationMark` guarda el bloque MÁS ALTO entre todas las impresiones de ese código.
 *  - «Block X» (Súper Paralelas y las que comparten su número) no rota: se guarda como `BLOCK_X`.
 *  - 15 cartas del bloque ① se tratan como ④ (legales del 1 abr 2026 al 31 mar 2029).
 *  - Baneadas: no se juegan en ningún mazo. Las PAREJAS prohibidas no esconden cartas (cada una sola es legal).
 * Sin bloque conocido (`regulationMark` null: DON!!, promos que Limitless no tiene) = se muestra: solo se esconde lo
 * que SABEMOS que no se juega. Al cambiar la lista de Bandai, actualizar aquí y correr `npm run sync:card-legality`.
 */

/** «Block X»: nunca rota. */
export const BLOCK_X = 99;

/** Baneadas (lista de EE. UU. vigente desde el 27 nov 2026). */
export const STANDARD_BANNED: readonly string[] = ["OP03-040", "OP06-047", "OP06-086", "OP06-116", "OP14-020", "ST10-001"];

/** Súper Paralelas de la lista oficial: su número es Block X aunque la impresión diga otro bloque. */
export const BLOCK_X_CODES: readonly string[] = [
  "EB01-006", "EB02-061", "EB03-061", "EB04-044", "EB05-014",
  "OP01-016", "OP01-120", "OP02-013", "OP03-122", "OP04-083",
  "OP05-069", "OP05-074", "OP05-119", "OP06-118", "OP06-119",
  "OP07-051", "OP08-118", "OP09-004", "OP09-051", "OP09-093",
  "OP09-118", "OP09-119", "OP10-119", "OP11-118", "OP12-118",
  "OP13-118", "OP13-119", "OP13-120", "OP14-119", "OP15-118",
  "OP16-063", "OP16-065", "OP16-073", "OP17-005", "OP17-022",
  "OP17-062", "OP17-112", "OP17-118", "OP18-031", "OP18-065",
];

/** Bloque ① que se trata como ④ (hasta el 31 mar 2029, cuando rota el ④). */
export const TREATED_AS_BLOCK_4: readonly string[] = [
  "OP01-039", "OP01-055", "OP02-005", "OP02-068", "OP03-008",
  "OP03-044", "OP03-048", "OP03-072", "OP03-097", "OP04-016",
  "OP04-077", "OP04-096", "ST01-011", "ST02-007", "ST06-008",
];

/** El bloque más viejo que todavía se juega (cambia cada 1 de abril, hora de Japón ≈ el día anterior en México). */
export function standardMinBlock(now: Date = new Date()): number {
  const season = now.getUTCFullYear() - (now.getUTCMonth() < 3 ? 1 : 0);
  return Math.max(1, season - 2024);
}

/** El bloque con el que cuenta un código (lo guardado + las listas oficiales). */
export function effectiveBlock(code: string, regulationMark: number | null | undefined): number | null {
  if (BLOCK_X_CODES.includes(code)) return BLOCK_X;
  const treated = TREATED_AS_BLOCK_4.includes(code) ? 4 : null;
  if (regulationMark == null) return treated;
  return Math.max(regulationMark, treated ?? 0);
}

/** ¿Se juega hoy en Standard? `null` = no sabemos su bloque (no se esconde). */
export function isStandardLegal(code: string, regulationMark: number | null | undefined, now: Date = new Date()): boolean | null {
  if (STANDARD_BANNED.includes(code)) return false;
  const block = effectiveBlock(code, regulationMark);
  return block == null ? null : block >= standardMinBlock(now);
}

export type StandardStatus = "legal" | "rotated" | "banned";

/** Por qué se juega o no (para marcar la carta): null = no sabemos su bloque. */
export function standardStatus(code: string, regulationMark: number | null | undefined, now: Date = new Date()): StandardStatus | null {
  if (STANDARD_BANNED.includes(code)) return "banned";
  const legal = isStandardLegal(code, regulationMark, now);
  return legal == null ? null : legal ? "legal" : "rotated";
}

/** Condición de Prisma: solo lo que se juega hoy (o cuyo bloque no conocemos). Todas las impresiones comparten código. */
export function standardLegalWhere(now: Date = new Date()): Prisma.CardWhereInput {
  const minBlock = standardMinBlock(now);
  const always = [...BLOCK_X_CODES, ...(minBlock <= 4 ? TREATED_AS_BLOCK_4 : [])];
  return {
    AND: [
      { code: { notIn: [...STANDARD_BANNED] } },
      { OR: [{ regulationMark: { gte: minBlock } }, { regulationMark: null }, { code: { in: always } }] },
    ],
  };
}

/**
 * Bloque por el código, para lo que Limitless no trae (solo boosters y extra boosters: OP01–04 = ①, OP05–08 = ②,
 * OP09–12 = ③, OP13–15 = ④ y desde OP16 = ⑤, lo que salió desde abril 2026; impreso así). Mazos de inicio y promos NO:
 * su bloque no sale del número. De más = se muestra, así que para lo nuevo es seguro.
 */
export function blockFromCode(code: string): number | null {
  const op = /^OP(\d{2})-\d{3}$/.exec(code);
  if (op) {
    const n = Number(op[1]);
    return n <= 12 ? Math.ceil(n / 4) : n <= 15 ? 4 : 5;
  }
  const eb = /^EB(\d{2})-\d{3}$/.exec(code);
  if (eb) return ({ 1: 2, 2: 3, 3: 4, 4: 4, 5: 5 } as Record<number, number>)[Number(eb[1])] ?? null;
  return null;
}
