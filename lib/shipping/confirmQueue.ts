import prisma from "@/lib/prisma";
import { loadSales } from "@/lib/sales/center";
import { isExtrasDraft, pickAddress, PLATFORM } from "./links";
import type { AddressInput } from "./address";
import { palmstreetAddress } from "./merge";
import { needsReview } from "./review";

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
    loadSales(90, { includeShipping: false }),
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
  const nameKeys = allKeys.filter((k) => k.startsWith("name:")).map((k) => k.slice(5));
  const [addresses, snaps, allLinks, orderIds] = await Promise.all([
    prisma.shippingAddress.findMany({ where: { platform: PLATFORM, buyerKey: { in: allKeys } } }),
    prisma.platformShippingSnapshot.findMany({ where: { platform: PLATFORM, buyerKey: { in: allKeys } } }),
    // Un solo query de ShippingLink cubre tanto los links personales (code: null) como extras confirmados.
    prisma.shippingLink.findMany({
      where: {
        platform: PLATFORM,
        buyerKey: { in: allKeys },
        OR: [{ code: null }, { code: { not: null }, confirmedAt: { not: null } }],
      },
      orderBy: { createdAt: "desc" },
      select: {
        buyerKey: true,
        code: true,
        createdAt: true,
        expiresAt: true,
        openCount: true,
        lastOpenedAt: true,
        revokedAt: true,
        confirmedAt: true,
        draft: true,
      },
    }),
    // userId de Palmstreet (para abrir su chat) desde sus compras, si la llave es por nombre.
    nameKeys.length
      ? prisma.liveStreamOrder.findMany({
          where: { platform: PLATFORM, userId: { not: null }, username: { in: nameKeys, mode: "insensitive" } },
          select: { username: true, userId: true },
          distinct: ["username"],
        })
      : Promise.resolve([]),
  ]);

  const addressByKey = new Map<string, (typeof addresses)[number]>();
  for (const a of addresses) {
    const prev = addressByKey.get(a.buyerKey);
    if (!prev || +a.updatedAt > +prev.updatedAt) addressByKey.set(a.buyerKey, a);
  }
  const snapByKey = new Map<string, (typeof snaps)[number]>();
  for (const s of snaps) {
    const prev = snapByKey.get(s.buyerKey);
    if (!prev || +s.seenAt > +prev.seenAt) snapByKey.set(s.buyerKey, s);
  }
  const personalLinkByKey = new Map<string, (typeof allLinks)[number]>();
  const extrasByKey = new Map<string, Date>();
  for (const l of allLinks) {
    if (!l.buyerKey) continue;
    if (l.code === null) {
      if (!personalLinkByKey.has(l.buyerKey)) personalLinkByKey.set(l.buyerKey, l);
    } else if (l.confirmedAt && isExtrasDraft(l.draft)) {
      const prev = extrasByKey.get(l.buyerKey);
      if (!prev || +l.confirmedAt > +prev) extrasByKey.set(l.buyerKey, l.confirmedAt);
    }
  }
  const orderUserIdByName = new Map<string, string>();
  for (const o of orderIds) {
    if (o.userId && o.username) orderUserIdByName.set(o.username.toLowerCase(), o.userId);
  }

  const now = Date.now();
  const rows: ConfirmRow[] = [];
  for (const candidate of Array.from(candidates.values())) {
    const keys = candidate.psKeys;
    let saved: (typeof addresses)[number] | null = null;
    let snap: (typeof snaps)[number] | null = null;
    let link: (typeof allLinks)[number] | null = null;
    for (const k of keys) {
      const a = addressByKey.get(k);
      if (a && (!saved || +a.updatedAt > +saved.updatedAt)) saved = a;
      const s = snapByKey.get(k);
      if (s && (!snap || +s.seenAt > +snap.seenAt)) snap = s;
      const l = personalLinkByKey.get(k);
      if (l && (!link || +l.createdAt > +link.createdAt)) link = l;
    }
    if (saved && !needsReview(saved, pickAddress(saved) as AddressInput, snap ? palmstreetAddress(snap) : null)) continue; // ya está
    // Llave del link: la que tiene id de Palmstreet (si hay).
    const buyerKey = keys.find((k) => !k.startsWith("name:")) ?? saved?.buyerKey ?? snap?.buyerKey ?? keys[0];
    const nameKey = buyerKey.startsWith("name:") ? buyerKey.slice(5) : null;
    const userId = !buyerKey.startsWith("name:")
      ? buyerKey
      : snap?.userId ?? (nameKey ? orderUserIdByName.get(nameKey) ?? null : null);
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
            missing: [...(snap.phone ? [] : ["phone"]), ...(snap.coloniaGuess ? [] : ["colonia"])],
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
        const at = keys.map((k) => extrasByKey.get(k)).find(Boolean);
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
