import prisma from "@/lib/prisma";
import { loadSales, type SaleChannel } from "@/lib/sales/center";
import { cleanDeclared, declaredTotal, guideRemarks, type AddressInput, type DeclaredLine, type Parcel } from "./address";
import { jtOrderIdOf, type CarrierStatus } from "./board";
import { PLATFORM } from "./links";
import { getShippingSettings } from "./shipments";

/**
 * Pedidos → Aduanas (dueño 2026-12-21: «una sección para aduanas con todas mis guías ya impresas»): cada guía de
 * J&T que ya salió (`Shipment.status = "created"`: impresa / recogida, o con guía a mano) con lo que se declaró
 * («50 Cartas» × $150…), la dirección CONGELADA con la que se mandó a J&T, el paquete y las ventas que lleva.
 * Solo lectura: lo declarado se cambia antes de la guía, en Envíos J&T.
 */

export type CustomsAddress = Pick<
  AddressInput,
  "recipientName" | "phone" | "email" | "postalCode" | "state" | "city" | "colonia" | "street" | "interior" | "references"
>;

export type CustomsSale = {
  key: string;
  channel: SaleChannel;
  title: string;
  origin: string;
  quantity: number;
  amountMxn: number | null;
  at: string;
  orderNumber: string | null;
  items: { name: string; code: string | null; valueMxn: number | null }[];
};

export type CustomsGuide = {
  id: number;
  jtOrderId: string;
  trackingNumber: string | null;
  carrierStatus: CarrierStatus | null;
  /** Cuándo salió: impresa en J&T → recogida → la última vez que cambió (guía a mano). */
  shippedAt: string;
  printedAt: string | null;
  pickedAt: string | null;
  /** Última vez que la extensión leyó la guía en J&T. */
  syncedAt: string | null;
  createdAt: string;
  freightMxn: number | null;
  /** Guía suelta (Studio → Generar guía) o de Envíos J&T. */
  direct: boolean;
  customerId: number | null;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  address: CustomsAddress | null;
  parcel: {
    label: string | null;
    packaging: string | null;
    weightKg: number | null;
    lengthCm: number | null;
    widthCm: number | null;
    heightCm: number | null;
    pieces: number;
    itemType: string | null;
    content: string | null;
    insured: string | null;
    service: string | null;
  };
  declared: DeclaredLine[];
  declaredTotal: number;
  /** Cuántas unidades declaradas (p. ej. 11 sobres). */
  declaredUnits: number;
  /** Lo que J&T recibe en «Observaciones» (y lo que imprime la etiqueta). */
  remarks: string;
  sales: CustomsSale[];
  soldTotal: number;
};

const num = (value: unknown) => {
  const n = Number(value);
  return value != null && value !== "" && Number.isFinite(n) ? n : null;
};

const text = (value: unknown) => {
  const s = typeof value === "string" ? value.trim() : "";
  return s || null;
};

function addressOf(raw: unknown): CustomsAddress | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  if (!text(a.street) && !text(a.postalCode) && !text(a.recipientName)) return null;
  return {
    recipientName: text(a.recipientName) ?? "",
    phone: text(a.phone) ?? "",
    email: text(a.email),
    postalCode: text(a.postalCode) ?? "",
    state: text(a.state) ?? "",
    city: text(a.city) ?? "",
    colonia: text(a.colonia) ?? "",
    street: text(a.street) ?? "",
    interior: text(a.interior),
    references: text(a.references),
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export async function loadCustomsLog(): Promise<{ guides: CustomsGuide[] }> {
  const rows = await prisma.shipment.findMany({
    where: { platform: PLATFORM, status: "created" },
    orderBy: { id: "desc" },
  });
  if (!rows.length) return { guides: [] };

  const customerIds = Array.from(new Set(rows.map((r) => r.customerId).filter((id): id is number => id != null)));
  const [settings, customers, { sales }] = await Promise.all([
    getShippingSettings(),
    customerIds.length
      ? prisma.customer.findMany({
          where: { id: { in: customerIds } },
          select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } },
        })
      : Promise.resolve([]),
    // La tienda abrió el 18 nov 2026: todas las ventas caben. Sin direcciones (no se usan aquí).
    loadSales(null, { includeShipping: false }),
  ]);
  const customerById = new Map(customers.map((c) => [c.id, c]));
  const presetByKey = new Map(settings.presets.map((p) => [p.key, p]));
  const saleByKey = new Map(sales.map((s) => [s.key, s]));

  const guides = rows.map((row): CustomsGuide => {
    const parcel = (row.parcel ?? {}) as Partial<Parcel> & { packaging?: string };
    const preset = parcel.presetKey ? presetByKey.get(parcel.presetKey) : undefined;
    const declared = cleanDeclared(parcel.declared);
    const customer = row.customerId != null ? customerById.get(row.customerId) : undefined;
    const ps = customer?.identities.find((i) => i.key.startsWith("ps:"));
    const guideSales = row.saleKeys.map((key): CustomsSale => {
      const sale = saleByKey.get(key);
      if (!sale) {
        return { key, channel: key.split(":")[0] as SaleChannel, title: key, origin: "", quantity: 1, amountMxn: null, at: row.createdAt.toISOString(), orderNumber: null, items: [] };
      }
      return {
        key,
        channel: sale.channel,
        title: sale.title,
        origin: sale.origin,
        quantity: sale.quantity,
        amountMxn: sale.amountMxn,
        at: sale.at,
        orderNumber: sale.orderNumber,
        items: sale.items.map((item) => ({ name: item.name, code: item.code, valueMxn: item.valueMxn })),
      };
    });
    const shippedAt = row.printedAt ?? row.pickedAt ?? row.updatedAt;
    return {
      id: row.id,
      jtOrderId: jtOrderIdOf(row.id),
      trackingNumber: row.trackingNumber,
      carrierStatus: (row.carrierStatus as CarrierStatus | null) ?? null,
      shippedAt: shippedAt.toISOString(),
      printedAt: row.printedAt?.toISOString() ?? null,
      pickedAt: row.pickedAt?.toISOString() ?? null,
      syncedAt: row.carrierSyncedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      freightMxn: row.freightMxn,
      direct: row.origin === "direct",
      customerId: row.customerId,
      name: customer?.name ?? row.username,
      username: ps?.label.replace(/^@+/, "") || (row.username || null),
      avatarUrl: customer?.avatarUrl ?? null,
      address: addressOf(row.address),
      parcel: {
        label: preset?.label ?? null,
        packaging: text(parcel.packaging) ?? preset?.packaging ?? null,
        weightKg: num(parcel.weightKg),
        lengthCm: num(parcel.lengthCm),
        widthCm: num(parcel.widthCm),
        heightCm: num(parcel.heightCm),
        pieces: num(parcel.pieces) ?? 1,
        itemType: text(parcel.itemType),
        content: text(parcel.sentContent) ?? text(parcel.content),
        insured: text(parcel.insured),
        service: text(parcel.service),
      },
      declared,
      declaredTotal: declaredTotal(declared),
      declaredUnits: declared.reduce((sum, line) => sum + line.qty, 0),
      remarks: guideRemarks({ declared }).text,
      sales: guideSales,
      soldTotal: round2(guideSales.reduce((sum, s) => sum + (s.amountMxn ?? 0), 0)),
    };
  });

  guides.sort((a, b) => b.shippedAt.localeCompare(a.shippedAt));
  return { guides };
}
