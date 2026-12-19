/**
 * Intercambios (dueño 2026-12-19): un cliente le DA cartas a otro (regalo o
 * venta entre ellos en el live). Tipos compartidos por la página, la API y
 * Studio. Sin imports de servidor.
 */

export const TRANSFER_STATUSES = ["PENDING", "ACCEPTED", "PACKED", "REJECTED", "CANCELLED"] as const;
export type TransferStatus = (typeof TRANSFER_STATUSES)[number];

export const TRANSFER_STATUS_LABEL: Record<TransferStatus, string> = {
  PENDING: "Pendiente",
  ACCEPTED: "Aceptado",
  PACKED: "Empacado",
  REJECTED: "Rechazado",
  CANCELLED: "Cancelado",
};

/** Abiertos = todavía le toca algo al dueño. */
export const OPEN_TRANSFER_STATUSES: TransferStatus[] = ["PENDING", "ACCEPTED"];

export const TRANSFER_MAX_ITEMS = 30;
export const TRANSFER_MAX_QTY = 20;

export type TransferItem = { cardId: number | null; code: string; name: string; src: string; quantity: number };

export type TransferRow = {
  id: number;
  source: "web" | "chat";
  status: TransferStatus;
  from: { customerId: number; name: string; avatarUrl: string | null };
  to: { customerId: number; name: string; avatarUrl: string | null };
  items: TransferItem[];
  note: string | null;
  createdAt: string;
  acceptedAt: string | null;
  packedAt: string | null;
  closedAt: string | null;
};

/** Para el dueño (Studio): + nota privada y el live. */
export type OwnerTransferRow = TransferRow & { ownerNote: string | null; liveId: string | null };

/** Sugerencia del buscador de «¿A quién se la das?». */
export type TransferRecipient = { customerId: number; handle: string; avatarUrl: string | null };
