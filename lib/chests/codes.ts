import { randomInt } from "crypto";
import prisma from "@/lib/prisma";
import { CODE_ALPHABET, CODE_LENGTH } from "@/lib/chests/rules";

export const newCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

/** Cuánto se recuerda qué teléfono entró por el chat (lib/chests/door.ts), para poder quitárselo. */
export const DOOR_KEEP_MS = 24 * 3600_000;
/** Quiénes entraron por el chat: ya no hay que mandarles su código. */
export async function enteredByChat(customerIds: number[]) {
  const rows = customerIds.length ? await prisma.gameDoor.findMany({ where: { customerId: { in: customerIds }, usedAt: { gte: new Date(Date.now() - DOOR_KEEP_MS) } }, select: { customerId: true } }) : [];
  return new Set(rows.map((r) => r.customerId!));
}
