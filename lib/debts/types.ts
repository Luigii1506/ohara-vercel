/**
 * Deudas (dueño 2026-12-30): lo que cada persona escribe con «!debo …» en el chat. Tipos compartidos por la API y
 * Studio. Sin imports de servidor.
 */

export const DEBT_STATUSES = ["OPEN", "PAID", "DISCARDED"] as const;
export type DebtStatus = (typeof DEBT_STATUSES)[number];

export const DEBT_STATUS_LABEL: Record<DebtStatus, string> = {
  OPEN: "Por cobrar",
  PAID: "Pagada",
  DISCARDED: "Descartada",
};

export type DebtRow = {
  id: number;
  /** Lo que escribió después de «!debo». */
  text: string;
  /** Precio en centavos; null = todavía sin precio. */
  amountCents: number | null;
  status: DebtStatus;
  platform: "palmstreet" | "tiktok";
  customer: { id: number; name: string; avatarUrl: string | null };
  createdAt: string;
};

/** Lo que se ve en la ficha del cliente (solo informa). */
export type CustomerDebts = {
  /** Cómo sale en Studio → Pedidos → Deudas (para abrirla ya buscando a esa persona). */
  name: string;
  count: number;
  totalCents: number;
  unpriced: number;
  latest: { id: number; text: string; amountCents: number | null }[];
};
