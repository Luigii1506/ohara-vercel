import prisma from "@/lib/prisma";
import { loadShippingBoard, type BoardDestination, type BoardShipment } from "./board";
import { guideStateOf } from "./guideStatus";
import { isExtrasDraft, PLATFORM } from "./links";

/**
 * Pedidos → Direcciones (la libreta, estilo Skydropx): cada comprador con algo por enviar
 * (Por preparar, Preparadas o En J&T del tablero) con el estado de su dirección y de su link.
 * El destino es EL MISMO que usa el tablero (guardada > la de Palmstreet sin teléfono).
 * Solo ADMIN: trae la dirección completa.
 */

export type AddressBookStatus = "complete" | "missing" | "none" | "review";

export type AddressBookRow = {
  customerId: number;
  name: string;
  avatarUrl: string | null;
  palmstreet: { buyerKey: string; username: string; userId: string | null } | null;
  destination: BoardDestination;
  status: AddressBookStatus;
  /** Dónde va en el tablero: lo más avanzado que tenga. */
  stage: "todo" | "prepared" | "opened";
  toShip: number;
  totalMxn: number;
  newestAt: string;
  link: {
    createdAt: string;
    expiresAt: string;
    openCount: number;
    lastOpenedAt: string | null;
    confirmedAt: string | null;
    alive: boolean;
  } | null;
  /** Dio teléfono/colonia en el formulario abierto /envio. */
  formAt: string | null;
  /**
   * Sin cuenta de Palmstreet (compró en la carpeta web): el cliente de Palmstreet con el mismo
   * nombre, para que el dueño los una a mano («Unir»). Nunca se une solo.
   */
  sameAs: { customerId: number; name: string; username: string } | null;
};

const squash = (text: string) => text.replace(/^@+/, "").normalize("NFD").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();

const STATUS = { ready: "complete", review: "review", missing: "missing", none: "none" } as const;
const statusOf = (d: BoardDestination): AddressBookStatus =>
  STATUS[guideStateOf(d)];

const RANK: Record<AddressBookStatus, number> = { review: 0, none: 1, missing: 2, complete: 3 };

export async function loadAddressBook(): Promise<AddressBookRow[]> {
  const board = await loadShippingBoard();

  const rows = new Map<number, AddressBookRow>();
  for (const buyer of board.todo) {
    rows.set(buyer.customerId, {
      customerId: buyer.customerId,
      name: buyer.name,
      avatarUrl: buyer.avatarUrl,
      palmstreet: buyer.palmstreet,
      destination: buyer.destination,
      status: statusOf(buyer.destination),
      stage: "todo",
      toShip: buyer.sales.length,
      totalMxn: buyer.totalMxn,
      newestAt: buyer.newestAt,
      link: null,
      formAt: null,
      sameAs: null,
    });
  }
  const active = board.shipments.filter((s): s is BoardShipment & { customerId: number } => s.status !== "created" && s.customerId != null);
  for (const shipment of active) {
    const prev = rows.get(shipment.customerId);
    const newestAt = shipment.sales.reduce((max, sale) => (sale.at > max ? sale.at : max), shipment.createdAt);
    // La dirección del envío manda (puede ser «escrita para este envío»).
    rows.set(shipment.customerId, {
      customerId: shipment.customerId,
      name: shipment.name,
      avatarUrl: shipment.avatarUrl,
      palmstreet: shipment.palmstreet ?? prev?.palmstreet ?? null,
      destination: shipment.destination,
      status: statusOf(shipment.destination),
      stage: prev?.stage === "opened" || shipment.status === "opened" ? "opened" : "prepared",
      toShip: (prev?.toShip ?? 0) + shipment.sales.length,
      totalMxn: Math.round(((prev?.totalMxn ?? 0) + shipment.totalMxn) * 100) / 100,
      newestAt: prev && prev.newestAt > newestAt ? prev.newestAt : newestAt,
      link: null,
      formAt: null,
      sameAs: null,
    });
  }

  await matchWebBuyers(Array.from(rows.values()));

  // Links personales y formulario abierto, por su cuenta de Palmstreet.
  const keys = Array.from(new Set(Array.from(rows.values()).flatMap((r) => (r.palmstreet ? [r.palmstreet.buyerKey] : []))));
  const links = keys.length
    ? await prisma.shippingLink.findMany({
        where: {
          platform: PLATFORM,
          buyerKey: { in: keys },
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
      })
    : [];
  const personal = new Map<string, (typeof links)[number]>();
  const form = new Map<string, Date>();
  for (const link of links) {
    if (!link.buyerKey) continue;
    if (link.code === null) {
      if (!personal.has(link.buyerKey)) personal.set(link.buyerKey, link);
    } else if (link.confirmedAt && isExtrasDraft(link.draft)) {
      const prev = form.get(link.buyerKey);
      if (!prev || +link.confirmedAt > +prev) form.set(link.buyerKey, link.confirmedAt);
    }
  }

  const now = Date.now();
  for (const row of Array.from(rows.values())) {
    const key = row.palmstreet?.buyerKey;
    if (!key) continue;
    const link = personal.get(key);
    if (link) {
      row.link = {
        createdAt: link.createdAt.toISOString(),
        expiresAt: link.expiresAt.toISOString(),
        openCount: link.openCount,
        lastOpenedAt: link.lastOpenedAt?.toISOString() ?? null,
        confirmedAt: link.confirmedAt?.toISOString() ?? null,
        alive: !link.revokedAt && +link.expiresAt > now,
      };
    }
    row.formAt = form.get(key)?.toISOString() ?? null;
  }

  return Array.from(rows.values()).sort((a, b) => RANK[a.status] - RANK[b.status] || b.newestAt.localeCompare(a.newestAt));
}

/** Cuentas web sin Palmstreet: busca un cliente de Palmstreet con el mismo nombre (sin espacios ni signos). */
async function matchWebBuyers(rows: AddressBookRow[]) {
  const web = rows.filter((row) => !row.palmstreet);
  const names = Array.from(new Set(web.map((row) => squash(row.name)).filter((n) => n.length >= 3)));
  if (!names.length) return;
  const found = await prisma.$queryRaw<{ customerId: number; name: string; label: string; key: string }[]>`
    SELECT c.id AS "customerId", c.name, i.label, i.key
    FROM "CustomerIdentity" i
    JOIN "Customer" c ON c.id = i."customerId"
    WHERE i.key LIKE 'ps:%'
      AND c."mergedIntoId" IS NULL
      AND lower(regexp_replace(i.label, '[^a-zA-Z0-9]', '', 'g')) = ANY(${names})
  `;
  const byName = new Map<string, (typeof found)[number]>();
  for (const hit of found) {
    const key = squash(hit.label);
    if (!byName.has(key) || !hit.key.startsWith("ps:name:")) byName.set(key, hit);
  }
  for (const row of web) {
    const hit = byName.get(squash(row.name));
    if (hit && hit.customerId !== row.customerId) {
      row.sameAs = { customerId: hit.customerId, name: hit.name, username: hit.label.replace(/^@+/, "") };
    }
  }
}
