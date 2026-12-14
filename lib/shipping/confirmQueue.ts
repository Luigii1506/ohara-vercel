import prisma from "@/lib/prisma";
import { loadSales } from "@/lib/sales/center";
import { pickAddress, PLATFORM, waitingExtras } from "./links";
import type { AddressInput } from "./address";

/**
 * «Por confirmar» (panel de Envíos): a quién hay que mandarle su link de /envio.
 * Entra quien tiene algo por enviar (Ventas, últimos 90 días) o sale en
 * «Ready to ship» de Palmstreet (lectura de la extensión de los últimos 2 días),
 * y además: no tiene dirección guardada, o la cambió por link y falta revisarla.
 * Solo ADMIN: trae la dirección completa para la revisión.
 */

const DAY = 24 * 60 * 60 * 1000;
const SNAPSHOT_FRESH_MS = 2 * DAY;

export type ConfirmStatus = "none" | "palmstreet" | "review";

export type ConfirmRow = {
  customerId: number | null;
  name: string;
  avatarUrl: string | null;
  /** Cuenta de Palmstreet para el link y el chat. */
  buyerKey: string;
  username: string;
  userId: string | null;
  status: ConfirmStatus;
  toShip: number;
  oldestAt: string | null;
  palmstreet: { city: string; state: string; pendingOrders: number; missing: string[]; seenAt: string } | null;
  review: { current: AddressInput; previous: AddressInput | null; changedAt: string } | null;
  /** Ya dio teléfono/colonia en /envio y lo confirmó; falta su dirección de Palmstreet para juntarlo. */
  extrasAt: string | null;
  link: {
    createdAt: string;
    expiresAt: string;
    openCount: number;
    lastOpenedAt: string | null;
    alive: boolean;
    used: boolean;
  } | null;
};

export async function confirmQueue(): Promise<ConfirmRow[]> {
  const [{ sales, buyers }, snapshots] = await Promise.all([
    loadSales(90),
    prisma.platformShippingSnapshot.findMany({
      where: { platform: PLATFORM, seenAt: { gte: new Date(Date.now() - SNAPSHOT_FRESH_MS) } },
    }),
  ]);

  // Clientes con algo por enviar (canales de Palmstreet: stream y mystery).
  const pending = new Map<string, { toShip: number; oldestAt: string | null }>();
  for (const sale of sales) {
    if (sale.shippedAt || sale.channel === "folder") continue;
    if (sale.channel === "mystery" && sale.items.length === 0) continue;
    const row = pending.get(sale.buyerKey) ?? { toShip: 0, oldestAt: null };
    row.toShip += 1;
    if (!row.oldestAt || sale.at < row.oldestAt) row.oldestAt = sale.at;
    pending.set(sale.buyerKey, row);
  }

  type Candidate = {
    customerId: number | null;
    name: string;
    avatarUrl: string | null;
    psKeys: string[];
    toShip: number;
    oldestAt: string | null;
  };
  const candidates = new Map<string, Candidate>();
  for (const buyer of buyers) {
    const p = pending.get(buyer.key);
    if (!p) continue;
    const psKeys = buyer.identities.filter((i) => i.kind === "ps").map((i) => i.key.slice(3));
    if (!psKeys.length) continue;
    candidates.set(`c:${buyer.customerId}`, { customerId: buyer.customerId, name: buyer.name, avatarUrl: buyer.avatarUrl, psKeys, ...p });
  }

  // Los de «Ready to ship» que Ventas no tiene por enviar (lo viejo marcado como enviado, etc.).
  const known = new Set(Array.from(candidates.values()).flatMap((c) => c.psKeys));
  const extraSnaps = snapshots.filter((snap) => !known.has(snap.buyerKey));
  if (extraSnaps.length) {
    const identities = await prisma.customerIdentity.findMany({
      where: { key: { in: extraSnaps.map((s) => `ps:${s.buyerKey}`) } },
      select: { key: true, customer: { select: { id: true, name: true, avatarUrl: true, mergedIntoId: true } } },
    });
    const byKey = new Map(identities.map((row) => [row.key.slice(3), row.customer]));
    for (const snap of extraSnaps) {
      const customer = byKey.get(snap.buyerKey);
      const id = customer && !customer.mergedIntoId ? `c:${customer.id}` : `ps:${snap.buyerKey}`;
      const prev = candidates.get(id);
      if (prev) {
        prev.psKeys = Array.from(new Set([...prev.psKeys, snap.buyerKey]));
        continue;
      }
      candidates.set(id, {
        customerId: customer && !customer.mergedIntoId ? customer.id : null,
        name: customer?.name ?? snap.username,
        avatarUrl: customer?.avatarUrl ?? null,
        psKeys: [snap.buyerKey],
        toShip: 0,
        oldestAt: snap.oldestOrderAt?.toISOString() ?? null,
      });
    }
  }

  const allKeys = Array.from(new Set(Array.from(candidates.values()).flatMap((c) => c.psKeys)));
  if (!allKeys.length) return [];
  const [addresses, snaps, links, orderIds, extras] = await Promise.all([
    prisma.shippingAddress.findMany({ where: { platform: PLATFORM, buyerKey: { in: allKeys } } }),
    prisma.platformShippingSnapshot.findMany({ where: { platform: PLATFORM, buyerKey: { in: allKeys } } }),
    prisma.shippingLink.findMany({
      where: { platform: PLATFORM, buyerKey: { in: allKeys }, code: null },
      orderBy: { createdAt: "desc" },
    }),
    // userId de Palmstreet (para abrir su chat) desde sus compras, si la llave es por nombre.
    prisma.liveStreamOrder.findMany({
      where: { platform: PLATFORM, userId: { not: null }, username: { in: allKeys.filter((k) => k.startsWith("name:")).map((k) => k.slice(5)), mode: "insensitive" } },
      select: { username: true, userId: true },
      distinct: ["username"],
    }),
    waitingExtras(allKeys),
  ]);

  const now = Date.now();
  const rows: ConfirmRow[] = [];
  for (const candidate of Array.from(candidates.values())) {
    const keys = candidate.psKeys;
    const saved = addresses.filter((a) => keys.includes(a.buyerKey)).sort((a, b) => +b.updatedAt - +a.updatedAt)[0] ?? null;
    if (saved && !saved.pendingReview) continue; // ya está
    const snap = snaps.filter((s) => keys.includes(s.buyerKey)).sort((a, b) => +b.seenAt - +a.seenAt)[0] ?? null;
    const link = links.find((l) => keys.includes(l.buyerKey ?? "")) ?? null;
    // Llave del link: la que tiene id de Palmstreet (si hay).
    const buyerKey = keys.find((k) => !k.startsWith("name:")) ?? saved?.buyerKey ?? snap?.buyerKey ?? keys[0];
    const nameKey = buyerKey.startsWith("name:") ? buyerKey.slice(5) : null;
    const userId = !buyerKey.startsWith("name:")
      ? buyerKey
      : snap?.userId ?? orderIds.find((o) => o.username.toLowerCase() === nameKey)?.userId ?? null;
    rows.push({
      customerId: candidate.customerId,
      name: candidate.name,
      avatarUrl: candidate.avatarUrl,
      buyerKey,
      username: saved?.username ?? snap?.username ?? nameKey ?? candidate.name,
      userId,
      status: saved ? "review" : snap ? "palmstreet" : "none",
      toShip: candidate.toShip,
      oldestAt: candidate.oldestAt,
      palmstreet: snap
        ? {
            city: snap.city,
            state: snap.state,
            pendingOrders: snap.pendingOrders,
            missing: ["phone", ...(snap.coloniaGuess ? [] : ["colonia"])],
            seenAt: snap.seenAt.toISOString(),
          }
        : null,
      review: saved
        ? {
            current: pickAddress(saved) as AddressInput,
            previous: (saved.previous as AddressInput | null) ?? null,
            changedAt: saved.updatedAt.toISOString(),
          }
        : null,
      extrasAt: (() => {
        const at = keys.map((k) => extras.get(k)).find(Boolean);
        return at ? at.toISOString() : null;
      })(),
      link: link
        ? {
            createdAt: link.createdAt.toISOString(),
            expiresAt: link.expiresAt.toISOString(),
            openCount: link.openCount,
            lastOpenedAt: link.lastOpenedAt?.toISOString() ?? null,
            alive: !link.revokedAt && +link.expiresAt > now && !link.confirmedAt,
            used: Boolean(link.confirmedAt),
          }
        : null,
    });
  }

  // Primero lo que hay que revisar, luego quien lleva más esperando.
  const rank = (row: ConfirmRow) => (row.status === "review" ? 0 : 1);
  return rows.sort(
    (a, b) => rank(a) - rank(b) || (a.oldestAt ?? "9").localeCompare(b.oldestAt ?? "9") || b.toShip - a.toShip
  );
}
