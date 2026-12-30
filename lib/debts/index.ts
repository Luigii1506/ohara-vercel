import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { ensureCustomers } from "@/lib/customers";
import type { DebtCommand } from "./command";
import { formatPesos, DEBT_MAX_CENTS, parsePesos } from "./money";
import { DEBT_STATUSES, type CustomerDebts, type DebtRow, type DebtStatus } from "./types";

/**
 * Deudas (dueño 2026-12-30): «!debo una caja» en el chat (Palmstreet o TikTok) queda guardado en la ficha de quien lo
 * escribió. El dueño le pone precio a cada una en Studio → Pedidos → Deudas y la marca pagada (o la descarta si era
 * broma). Nada se borra. No sale en el overlay ni lo lee Muse.
 */

export class DebtError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "DebtError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Todas las que siguen por cobrar caben siempre; de las cerradas, las últimas. */
const CLOSED_LIMIT = 500;

/** Chat del live. Debe quien lo escribe. Regresa false si ese mensaje ya estaba guardado (reintento). */
export async function saveDebtFromChat(
  author: { identityKey: string; username: string; avatarUrl: string | null },
  command: DebtCommand,
  meta: { eventId: number | null; liveId: string | null }
): Promise<boolean> {
  const map = await ensureCustomers([{ key: author.identityKey, label: author.username, avatarUrl: author.avatarUrl }]);
  const customerId = map.get(author.identityKey);
  if (!customerId) throw new Error(`sin cliente para ${author.identityKey}`);
  try {
    await prisma.customerDebt.create({
      data: {
        customerId,
        identityKey: author.identityKey,
        text: command.text,
        amountCents: command.amountCents,
        liveId: meta.liveId,
        externalId: meta.eventId ? `evt:${meta.eventId}` : null,
      },
    });
    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
    throw error;
  }
}

/** Cómo se ve la persona: su @ de Palmstreet, si no el de TikTok, si no su nombre (igual que en Intercambios). */
async function peopleOf(customerIds: number[]) {
  const rows = await prisma.customer.findMany({
    where: { id: { in: Array.from(new Set(customerIds)) } },
    select: { id: true, name: true, avatarUrl: true, identities: { orderBy: { id: "asc" }, select: { key: true, label: true } } },
  });
  return new Map(
    rows.map((row) => {
      const labelOf = (prefix: string) => row.identities.find((i) => i.key.startsWith(prefix))?.label;
      return [row.id, { id: row.id, name: labelOf("ps:") ?? labelOf("tt:") ?? row.name, avatarUrl: row.avatarUrl }];
    })
  );
}

export async function listDebts(): Promise<DebtRow[]> {
  const [open, closed] = await Promise.all([
    prisma.customerDebt.findMany({ where: { status: "OPEN" }, orderBy: { id: "desc" } }),
    prisma.customerDebt.findMany({ where: { status: { not: "OPEN" } }, orderBy: { id: "desc" }, take: CLOSED_LIMIT }),
  ]);
  const rows = [...open, ...closed];
  const people = await peopleOf(rows.map((row) => row.customerId));
  return rows.map((row) => ({
    id: row.id,
    text: row.text,
    amountCents: row.amountCents,
    status: row.status as DebtStatus,
    platform: row.identityKey.startsWith("tt:") ? "tiktok" : "palmstreet",
    customer: people.get(row.customerId) ?? { id: row.customerId, name: "Cliente", avatarUrl: null },
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Para la ficha del cliente: cuánto debe hoy. */
export async function debtsOfCustomer(customerId: number): Promise<CustomerDebts> {
  const [rows, people] = await Promise.all([
    prisma.customerDebt.findMany({
      where: { customerId, status: "OPEN" },
      orderBy: { id: "desc" },
      select: { id: true, text: true, amountCents: true },
    }),
    peopleOf([customerId]),
  ]);
  return {
    name: people.get(customerId)?.name ?? "",
    count: rows.length,
    totalCents: rows.reduce((sum, row) => sum + (row.amountCents ?? 0), 0),
    unpriced: rows.filter((row) => row.amountCents === null).length,
    latest: rows.slice(0, 6),
  };
}

const orMissing = (count: number) => {
  if (!count) throw new DebtError("No existe esa deuda.", 404);
};

/** Pone, cambia o quita (vacío) el precio. Regresa lo que quedó guardado. */
export async function setDebtPrice(id: number, raw: unknown): Promise<number | null> {
  const written = typeof raw === "string" ? raw.trim() : "";
  const amountCents = written ? parsePesos(written) : null;
  if (written && amountCents === null) {
    throw new DebtError(`«${written.slice(0, 40)}» no es un precio. Escribe solo el número, hasta ${formatPesos(DEBT_MAX_CENTS)}.`);
  }
  orMissing((await prisma.customerDebt.updateMany({ where: { id }, data: { amountCents } })).count);
  return amountCents;
}

/** Siempre se puede corregir: «Regresar» = otra vez por cobrar. */
export async function setDebtStatus(id: number, status: unknown) {
  if (!(DEBT_STATUSES as readonly unknown[]).includes(status)) throw new DebtError("Estado inválido.");
  const data = { status: status as DebtStatus, closedAt: status === "OPEN" ? null : new Date() };
  orMissing((await prisma.customerDebt.updateMany({ where: { id }, data })).count);
}
