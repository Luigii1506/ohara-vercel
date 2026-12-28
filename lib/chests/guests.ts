import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { GUEST_MODE, GUEST_MS } from "@/lib/chests/rules";

/** Ya empezada, nunca dura tanto: si sigue «jugándose», es que se perdió. */
const PLAYING_MS = 3 * 3600_000;

/** Las salas privadas que siguen vivas (lib/chests/invita.ts). Va aparte porque lo preguntan la sala, la puerta y toda la web. */
export const guestsWhere = (now = Date.now()): Prisma.GameTableWhereInput => ({
  mode: GUEST_MODE,
  test: false,
  OR: [
    { status: "WAITING", createdAt: { gte: new Date(now - GUEST_MS) } },
    { status: "PLAYING", startedAt: { gte: new Date(now - PLAYING_MS) } },
  ],
});
export const openGuests = () => prisma.gameTable.findMany({ where: guestsWhere(), orderBy: { id: "asc" } });
/** De qué admin es la sala (se guarda en `mesaId`). */
export const hostKey = (userId: number) => `u:${userId}`;
