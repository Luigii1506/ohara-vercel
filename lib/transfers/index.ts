import { prisma } from "@/lib/prisma";
import { ensureCustomers, liveCustomerId } from "@/lib/customers";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { announceShoutout, getCurrentLiveId } from "@/lib/live-stream/orderQueue";
import { pushOverlayState } from "@/lib/live-stream/overlayPush";
import type { TransferCommand } from "./command";
import {
  TRANSFER_MAX_ITEMS,
  TRANSFER_MAX_QTY,
  TRANSFER_STATUSES,
  type OwnerTransferRow,
  type TransferItem,
  type TransferRecipient,
  type TransferRow,
  type TransferStatus,
} from "./types";

/**
 * Intercambios (dueño 2026-12-19): un cliente le DA cartas a otro, por la
 * página /intercambios (con sesión) o con «!cambio OP12-004 @usuario» en el
 * chat del live. El que recibe no confirma. Solo se le puede dar a un cliente
 * que ya tenemos (Clientes, con cuenta de Palmstreet). Cada intercambio sale
 * unos segundos en el overlay y el dueño lo lleva en Studio → Pedidos →
 * Intercambios (Pendiente → Aceptado → Empacado, o Rechazado).
 */

export class TransferError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "TransferError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const clean = (value: string) => value.trim().replace(/^@+/, "").trim();

// ─── Clientes ─────────────────────────────────────────────────────────────

/** Cómo se ve un cliente aquí: su @ de Palmstreet si tiene, si no su nombre. */
async function handlesOf(customerIds: number[]) {
  const ids = Array.from(new Set(customerIds));
  const map = new Map<number, { name: string; avatarUrl: string | null }>();
  if (!ids.length) return map;
  const [customers, ps] = await Promise.all([
    prisma.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, avatarUrl: true } }),
    prisma.customerIdentity.findMany({
      where: { customerId: { in: ids }, key: { startsWith: "ps:" } },
      orderBy: { id: "asc" },
      select: { customerId: true, label: true },
    }),
  ]);
  const psName = new Map<number, string>();
  for (const row of ps) if (!psName.has(row.customerId)) psName.set(row.customerId, row.label);
  for (const row of customers) map.set(row.id, { name: psName.get(row.id) ?? row.name, avatarUrl: row.avatarUrl });
  return map;
}

/**
 * «¿A quién se la das?»: clientes con cuenta de Palmstreet cuyo @ (o nombre)
 * contiene lo escrito. Solo @ y foto (lo mismo que ya se ve en el chat).
 */
export async function searchRecipients(raw: string, excludeCustomerIds: number[] = []): Promise<TransferRecipient[]> {
  const q = clean(raw);
  if (q.length < 2 || q.length > 40) return [];
  const rows = await prisma.customerIdentity.findMany({
    where: {
      key: { startsWith: "ps:" },
      customer: { mergedIntoId: null },
      OR: [{ label: { contains: q, mode: "insensitive" } }, { customer: { name: { contains: q, mode: "insensitive" } } }],
    },
    take: 60,
    select: { customerId: true, label: true, customer: { select: { avatarUrl: true } } },
  });
  const exclude = new Set(excludeCustomerIds);
  const lower = q.toLowerCase();
  const seen = new Set<number>();
  const list: (TransferRecipient & { rank: number })[] = [];
  for (const row of rows) {
    if (exclude.has(row.customerId) || seen.has(row.customerId)) continue;
    seen.add(row.customerId);
    const label = row.label.toLowerCase();
    const rank = label === lower ? 0 : label.startsWith(lower) ? 1 : label.includes(lower) ? 2 : 3;
    list.push({ customerId: row.customerId, handle: row.label, avatarUrl: row.customer.avatarUrl, rank });
  }
  return list
    .sort((a, b) => a.rank - b.rank || a.handle.length - b.handle.length || a.handle.localeCompare(b.handle))
    .slice(0, 8)
    .map(({ rank: _rank, ...rest }) => rest);
}

/** El cliente de una cuenta web (lo crea si no existía) y todas sus cuentas unidas. */
export async function customerOfUser(user: { id: number; name?: string | null; image?: string | null }) {
  const key = `u:${user.id}`;
  const map = await ensureCustomers([{ key, label: user.name || "Cliente", avatarUrl: user.image ?? null }]);
  const customerId = map.get(key) ?? null;
  return { key, customerId };
}

/** Un cliente que puede recibir: existe, no está unido a otro y tiene cuenta de Palmstreet. */
async function recipientById(id: number) {
  const current = await liveCustomerId(id);
  if (!current) return null;
  const ps = await prisma.customerIdentity.findFirst({ where: { customerId: current, key: { startsWith: "ps:" } }, select: { id: true } });
  return ps ? current : null;
}

/** «@ozen» del chat → cliente que ya conocemos (Clientes o alguien que ya escribió en el chat). */
async function recipientByHandle(raw: string): Promise<number | null> {
  const name = clean(raw);
  if (name.length < 2) return null;
  const identity = await prisma.customerIdentity.findFirst({
    where: { key: { startsWith: "ps:" }, label: { equals: name, mode: "insensitive" } },
    orderBy: { id: "asc" },
    select: { customerId: true },
  });
  if (identity) return liveCustomerId(identity.customerId);
  // Escribió en el chat pero aún no tiene ficha: se crea con su cuenta del chat.
  // Solo Palmstreet: también hay espectadores de TikTok (con su propia llave) y esto crea una cuenta `ps:`.
  const viewer = await prisma.liveViewer.findFirst({
    where: { platform: "palmstreet", username: { equals: name, mode: "insensitive" } },
    orderBy: { lastSeenAt: "desc" },
    select: { viewerKey: true, username: true, avatarUrl: true },
  });
  if (!viewer) return null;
  const key = `ps:${viewer.viewerKey}`;
  const map = await ensureCustomers([{ key, label: viewer.username, avatarUrl: viewer.avatarUrl }]);
  const id = map.get(key);
  return id ? liveCustomerId(id) : null;
}

// ─── Cartas ───────────────────────────────────────────────────────────────

const CARD_SELECT = { id: true, code: true, name: true, src: true, region: true, alternateArt: true } as const;

async function itemsFromCardIds(input: { cardId: number; quantity: number }[]): Promise<TransferItem[]> {
  const qty = new Map<number, number>();
  for (const row of input) {
    const id = Number(row.cardId);
    if (!Number.isInteger(id) || id <= 0) continue;
    const n = Math.max(1, Math.min(TRANSFER_MAX_QTY, Math.floor(Number(row.quantity) || 1)));
    qty.set(id, Math.min(TRANSFER_MAX_QTY, (qty.get(id) ?? 0) + n));
  }
  if (!qty.size) throw new TransferError("Elige al menos una carta.");
  if (qty.size > TRANSFER_MAX_ITEMS) throw new TransferError(`Máximo ${TRANSFER_MAX_ITEMS} cartas distintas por intercambio.`);
  const cards = await prisma.card.findMany({ where: { id: { in: Array.from(qty.keys()) } }, select: CARD_SELECT });
  if (cards.length !== qty.size) throw new TransferError("Alguna carta ya no existe: vuelve a elegirla.");
  const byId = new Map(cards.map((card) => [card.id, card]));
  return Array.from(qty, ([id, quantity]) => {
    const card = byId.get(id)!;
    return { cardId: card.id, code: card.code, name: card.name, src: card.src, quantity };
  });
}

/** Del chat solo llega el código: la versión normal (sin alterna), de preferencia la de EE.UU. */
async function itemsFromCodes(codes: TransferCommand["codes"]): Promise<TransferItem[]> {
  const cards = await prisma.card.findMany({
    where: { OR: codes.map((row) => ({ code: { equals: row.code, mode: "insensitive" as const } })) },
    select: CARD_SELECT,
  });
  const score = (card: (typeof cards)[number]) =>
    (card.alternateArt ? 10 : 0) + (card.region && card.region !== "US" ? 5 : 0) + card.id / 1e9;
  const items: TransferItem[] = [];
  for (const row of codes) {
    const best = cards
      .filter((card) => card.code.toUpperCase() === row.code.toUpperCase())
      .sort((a, b) => score(a) - score(b))[0];
    // Código que no existe: igual queda anotado (el dueño lo revisa).
    items.push(
      best
        ? { cardId: best.id, code: best.code, name: best.name, src: best.src, quantity: row.quantity }
        : { cardId: null, code: row.code, name: row.code, src: "", quantity: row.quantity }
    );
  }
  return items;
}

// ─── Crear ────────────────────────────────────────────────────────────────

type CreateInput = {
  source: "web" | "chat";
  fromKey: string;
  fromCustomerId: number;
  toCustomerId: number;
  items: TransferItem[];
  note?: string | null;
  liveId?: string | null;
  externalId?: string | null;
};

async function createTransfer(input: CreateInput) {
  if (input.fromCustomerId === input.toCustomerId) throw new TransferError("No te puedes dar cartas a ti mismo.");
  const people = await handlesOf([input.fromCustomerId, input.toCustomerId]);
  const from = people.get(input.fromCustomerId);
  const to = people.get(input.toCustomerId);
  if (!from || !to) throw new TransferError("No encontramos a esa persona.", 404);
  const created = await prisma.cardTransfer.create({
    data: {
      source: input.source,
      fromCustomerId: input.fromCustomerId,
      fromKey: input.fromKey,
      fromName: from.name,
      fromAvatarUrl: from.avatarUrl,
      toCustomerId: input.toCustomerId,
      toName: to.name,
      toAvatarUrl: to.avatarUrl,
      liveId: input.liveId ?? null,
      externalId: input.externalId ?? null,
      note: input.note?.trim().slice(0, 300) || null,
      items: { create: input.items },
    },
    include: { items: true },
  });
  return created;
}

/** Aviso en el overlay del live (unos segundos, en cola con los demás agradecimientos). */
async function announceTransfer(
  transfer: { fromName: string; fromAvatarUrl: string | null; toName: string; toAvatarUrl: string | null; items: TransferItem[] },
  token: string | null = getLiveOverlayToken(),
  push = true
) {
  if (!token) return;
  try {
    await announceShoutout(token, {
      kind: "trade",
      username: transfer.fromName,
      avatarUrl: transfer.fromAvatarUrl,
      to: transfer.toName,
      toAvatarUrl: transfer.toAvatarUrl,
      cards: transfer.items.slice(0, 3).map((item) => ({ code: item.code, name: item.name, src: item.src, quantity: item.quantity })),
      cardCount: transfer.items.reduce((sum, item) => sum + item.quantity, 0),
    });
    if (push) await pushOverlayState(token);
  } catch (error) {
    console.error("[transfers] overlay announce failed:", error);
  }
}

/** Página /intercambios (con sesión). */
export async function createWebTransfer(
  user: { id: number; name?: string | null; image?: string | null },
  body: { toCustomerId: unknown; items: unknown; note?: unknown }
) {
  const { key, customerId } = await customerOfUser(user);
  if (!customerId) throw new TransferError("No pudimos encontrar tu cuenta.", 500);
  const fromCustomerId = (await liveCustomerId(customerId)) ?? customerId;
  const toCustomerId = await recipientById(Number(body.toCustomerId));
  if (!toCustomerId) throw new TransferError("Esa persona no está registrada: no le puedes dar cartas todavía.", 404);
  const raw = Array.isArray(body.items) ? (body.items as { cardId: number; quantity: number }[]) : [];
  const items = await itemsFromCardIds(raw);
  const liveId = await getCurrentLiveId().catch(() => null);
  const created = await createTransfer({
    source: "web",
    fromKey: key,
    fromCustomerId,
    toCustomerId,
    items,
    note: typeof body.note === "string" ? body.note : null,
    liveId,
  });
  await announceTransfer({ ...created, items });
  return toRow(created);
}

/**
 * Chat del live: «!cambio OP12-004 @ozen». Lo da quien lo escribe; solo si el
 * @ es alguien que ya conocemos. Regresa si creó (para el aviso del overlay,
 * que `ingest.ts` manda con el resto del lote).
 */
export async function createChatTransfer(
  author: { userId: string | null; username: string; avatarUrl: string | null },
  command: TransferCommand,
  meta: { eventId: number; liveId: string | null; text: string; token: string | null }
): Promise<boolean> {
  const fromKey = `ps:${viewerKeyOf({ userId: author.userId, username: author.username })}`;
  const map = await ensureCustomers([{ key: fromKey, label: author.username, avatarUrl: author.avatarUrl }]);
  const fromId = map.get(fromKey);
  if (!fromId) return false;
  const fromCustomerId = (await liveCustomerId(fromId)) ?? fromId;
  const toCustomerId = await recipientByHandle(command.to);
  if (!toCustomerId || toCustomerId === fromCustomerId) return false;
  const items = await itemsFromCodes(command.codes);
  try {
    const created = await createTransfer({
      source: "chat",
      fromKey,
      fromCustomerId,
      toCustomerId,
      items,
      note: meta.text,
      liveId: meta.liveId,
      externalId: `evt:${meta.eventId}`,
    });
    await announceTransfer({ ...created, items }, meta.token, false);
    return true;
  } catch (error) {
    if (error instanceof TransferError) return false;
    // El mismo mensaje otra vez (reintento de la extensión): ya está.
    if ((error as { code?: string })?.code === "P2002") return false;
    throw error;
  }
}

// ─── Leer ─────────────────────────────────────────────────────────────────

type DbTransfer = Awaited<ReturnType<typeof createTransfer>>;

function toRow(row: DbTransfer): TransferRow {
  return {
    id: row.id,
    source: row.source === "chat" ? "chat" : "web",
    status: (TRANSFER_STATUSES as readonly string[]).includes(row.status) ? (row.status as TransferStatus) : "PENDING",
    from: { customerId: row.fromCustomerId, name: row.fromName, avatarUrl: row.fromAvatarUrl },
    to: { customerId: row.toCustomerId, name: row.toName, avatarUrl: row.toAvatarUrl },
    items: row.items
      .sort((a, b) => a.id - b.id)
      .map((item) => ({ cardId: item.cardId, code: item.code, name: item.name, src: item.src, quantity: item.quantity })),
    note: row.source === "web" ? row.note : null,
    createdAt: row.createdAt.toISOString(),
    acceptedAt: row.acceptedAt?.toISOString() ?? null,
    packedAt: row.packedAt?.toISOString() ?? null,
    closedAt: row.closedAt?.toISOString() ?? null,
  };
}

/** Todos los ids (viejos incluidos) que hoy son este cliente. */
async function customerIdsOf(customerId: number) {
  const merged = await prisma.customer.findMany({ where: { mergedIntoId: customerId }, select: { id: true } });
  const ids = [customerId, ...merged.map((row) => row.id)];
  // Uniones encadenadas (A → B → C): un nivel más basta en la práctica.
  if (merged.length) {
    const deeper = await prisma.customer.findMany({ where: { mergedIntoId: { in: merged.map((row) => row.id) } }, select: { id: true } });
    ids.push(...deeper.map((row) => row.id));
  }
  return Array.from(new Set(ids));
}

/** «Mis intercambios» de la página: los que di y los que me dieron. */
export async function transfersForUser(user: { id: number; name?: string | null; image?: string | null }) {
  const { customerId } = await customerOfUser(user);
  if (!customerId) return { customerId: null, sent: [], received: [] };
  const current = (await liveCustomerId(customerId)) ?? customerId;
  const ids = await customerIdsOf(current);
  const rows = await prisma.cardTransfer.findMany({
    where: { OR: [{ fromCustomerId: { in: ids } }, { toCustomerId: { in: ids } }] },
    orderBy: { id: "desc" },
    take: 200,
    include: { items: true },
  });
  const mine = new Set(ids);
  return {
    customerId: current,
    sent: rows.filter((row) => mine.has(row.fromCustomerId)).map(toRow),
    received: rows.filter((row) => mine.has(row.toCustomerId) && !mine.has(row.fromCustomerId)).map(toRow),
  };
}

/** El que lo dio lo puede cancelar mientras siga pendiente. */
export async function cancelOwnTransfer(user: { id: number; name?: string | null; image?: string | null }, transferId: number) {
  const { customerId } = await customerOfUser(user);
  if (!customerId) throw new TransferError("No pudimos encontrar tu cuenta.", 500);
  const ids = await customerIdsOf((await liveCustomerId(customerId)) ?? customerId);
  const done = await prisma.cardTransfer.updateMany({
    where: { id: transferId, fromCustomerId: { in: ids }, status: "PENDING" },
    data: { status: "CANCELLED", closedAt: new Date() },
  });
  if (!done.count) throw new TransferError("Ese intercambio ya no se puede cancelar (el dueño ya lo tomó).", 409);
}

// ─── Dueño (Studio) ───────────────────────────────────────────────────────

export async function listTransfersForOwner(opts: { days?: number | null } = {}) {
  const since = opts.days ? new Date(Date.now() - opts.days * 86_400_000) : null;
  const rows = await prisma.cardTransfer.findMany({
    where: since ? { OR: [{ createdAt: { gte: since } }, { status: { in: ["PENDING", "ACCEPTED"] } }] } : {},
    orderBy: { id: "desc" },
    take: 1000,
    include: { items: true },
  });
  return rows.map(
    (row): OwnerTransferRow => ({
      ...toRow(row),
      note: row.note,
      ownerNote: row.ownerNote,
      liveId: row.liveId,
    })
  );
}

/** Cambia el estado (siempre se puede corregir: «Regresar» = a Pendiente). */
export async function setTransferStatus(id: number, status: TransferStatus) {
  if (!(TRANSFER_STATUSES as readonly string[]).includes(status)) throw new TransferError("Estado inválido.");
  const row = await prisma.cardTransfer.findUnique({ where: { id }, select: { acceptedAt: true } });
  if (!row) throw new TransferError("No existe ese intercambio.", 404);
  const now = new Date();
  const data =
    status === "PENDING"
      ? { status, acceptedAt: null, packedAt: null, closedAt: null }
      : status === "ACCEPTED"
        ? { status, acceptedAt: row.acceptedAt ?? now, packedAt: null, closedAt: null }
        : status === "PACKED"
          ? { status, acceptedAt: row.acceptedAt ?? now, packedAt: now, closedAt: null }
          : { status, closedAt: now };
  await prisma.cardTransfer.update({ where: { id }, data });
}

export async function setTransferOwnerNote(id: number, note: unknown) {
  const value = typeof note === "string" ? note.trim().slice(0, 500) : "";
  await prisma.cardTransfer.update({ where: { id }, data: { ownerNote: value || null } });
}
