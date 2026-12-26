import { createHash, randomBytes, randomInt } from "crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { DOOR_KEEP_MS as KEEP_MS, newCode } from "@/lib/chests/codes";
import { pingLobby } from "@/lib/chests/room";
import { DOOR_CODE_RE } from "@/lib/chests/rules";
import { rekeySeat } from "@/lib/chests/tables";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { PALMSTREET_SELLER_ID } from "@/lib/live-stream/vips";

/**
 * Entrar a los juegos desde el chat, sin cuenta ni código (dueño 2026-12-25): el teléfono enseña un número y la persona escribe
 * «!jugar 4821» en Palmstreet. Palmstreet dice quién lo escribió, así que ese teléfono es de esa persona.
 *
 *   · El lugar es de la cuenta que compró: quien no tiene ficha escribe el número y no pasa nada (el teléfono se lo dice).
 *   · El número va ligado al teléfono que lo enseña (`keyHash`): copiarlo del chat no sirve. Dura 10 minutos y se usa una vez.
 *   · Si alguien cayó y escribió el número de otro, escribe el suyo y RECUPERA su lugar: sus códigos y su asiento cambian y el
 *     teléfono de antes se queda sin nada.
 */

const NUMBER_MS = 10 * 60_000;
const hash = (key: string) => createHash("sha256").update(key).digest("hex");

export type Door =
  | { state: "waiting"; key: string; number: string; expiresAt: string; /** Lo escribió alguien que todavía no tiene ficha. */ tried: string | null }
  | { state: "in"; code: string };

/** Con su llave: cómo va su número. Sin llave, o si ya venció: uno nuevo. */
export async function openDoor(rawKey: unknown): Promise<Door> {
  const key = typeof rawKey === "string" && /^[\w-]{20,60}$/.test(rawKey) ? rawKey : null;
  const now = new Date();
  const mine = key ? await prisma.gameDoor.findUnique({ where: { keyHash: hash(key) } }) : null;
  if (key && mine) {
    if (mine.number && mine.expiresAt > now) return { state: "waiting", key, number: mine.number, expiresAt: mine.expiresAt.toISOString(), tried: mine.tried };
    const code = mine.customerId && mine.expiresAt > now ? await codeOf(mine.customerId) : null;
    if (code) return { state: "in", code };
  }
  await prisma.gameDoor.deleteMany({ where: { OR: [{ number: { not: null }, expiresAt: { lt: now } }, { usedAt: { lt: new Date(now.getTime() - KEEP_MS) } }] } });
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const next = randomBytes(18).toString("base64url");
    const number = String(randomInt(1000, 10_000));
    const expiresAt = new Date(now.getTime() + NUMBER_MS);
    try {
      await prisma.gameDoor.create({ data: { keyHash: hash(next), number, expiresAt } });
      return { state: "waiting", key: next, number, expiresAt: expiresAt.toISOString(), tried: null };
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error; // ese número lo tiene otro
    }
  }
  throw new Error("No quedan números libres");
}

/** La ficha con la que entra: la que está en una tanda, la que juega, o la primera sin usar. */
async function codeOf(customerId: number) {
  const plays = await prisma.chestPlay.findMany({ where: { customerId, voidedAt: null, status: { not: "DONE" } }, orderBy: { id: "asc" }, select: { code: true, status: true, tableId: true } });
  return (plays.find((p) => p.tableId !== null) ?? plays.find((p) => p.status === "PLAYING") ?? plays[0])?.code ?? null;
}

export const parseDoorNumber = (text: string | null | undefined) => String(text ?? "").match(DOOR_CODE_RE)?.[1] ?? null;

/** Chat: alguien escribió «!jugar 4821». true = ese teléfono ya es suyo. */
export async function claimDoorFromChat(author: { userId: string | null; username: string }, number: string, at: Date) {
  if (author.userId && author.userId === PALMSTREET_SELLER_ID) return false;
  const door = await prisma.gameDoor.findUnique({ where: { number } });
  // Un mensaje viejo que llegó tarde no es para el número de ahorita.
  if (!door || door.expiresAt < new Date() || at.getTime() < door.createdAt.getTime() - 60_000) return false;
  const name = author.username.replace(/^@+/, "");
  const accounts = await prisma.customerIdentity.findMany({ where: { key: { in: [`ps:${viewerKeyOf(author)}`, `ps:${viewerKeyOf({ userId: null, username: name })}`] } }, select: { key: true, customerId: true } });
  // Primero su cuenta con id; la que solo tiene nombre es de una compra vieja.
  const customerId = accounts.sort((a, b) => Number(a.key.startsWith("ps:name:")) - Number(b.key.startsWith("ps:name:")))[0]?.customerId;
  if (!customerId || !(await prisma.chestPlay.count({ where: { customerId, voidedAt: null, status: { not: "DONE" } } }))) {
    await prisma.gameDoor.updateMany({ where: { id: door.id, number }, data: { tried: name.slice(0, 60) } });
    await pingLobby();
    return false;
  }
  const now = new Date();
  const claimed = await prisma.gameDoor.updateMany({ where: { id: door.id, number }, data: { number: null, customerId, usedAt: now, expiresAt: new Date(now.getTime() + NUMBER_MS) } });
  if (!claimed.count) return false;
  // Otro teléfono ya había entrado como esta persona: manda el último que ELLA escribió.
  const before = await prisma.gameDoor.deleteMany({ where: { customerId, id: { not: door.id } } });
  if (before.count) await lockOut(customerId);
  await pingLobby();
  return true;
}

/** Los códigos y el asiento de antes dejan de servir. */
async function lockOut(customerId: number) {
  const plays = await prisma.chestPlay.findMany({ where: { customerId, voidedAt: null, OR: [{ status: { not: "DONE" } }, { endedAt: { gte: new Date(Date.now() - KEEP_MS) } }] }, select: { id: true } });
  for (const { id } of plays) await prisma.chestPlay.update({ where: { id }, data: { code: newCode() } });
  await prisma.pushSubscription.updateMany({ where: { customerId }, data: { customerId: null } });
  await rekeySeat(customerId).catch((error) => console.error("[juegos] cambiar llave del lugar", error));
}
