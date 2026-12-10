/** Tipos del cobro de apartados que también usa el navegador (ver lib/lists/checkout.ts). */

export type CheckoutStatus = "PENDING" | "PAID" | "CANCELLED";

/** Lo que el panel del dueño y "Mis apartados" ven de un cobro. */
export type CheckoutSummary = {
  id: number;
  token: string;
  status: CheckoutStatus;
  /** Vencido sin pagar (72 h). */
  expired: boolean;
  totalMxn: number;
  itemCount: number;
  claimIds: number[];
  expiresAt: string;
  createdAt: string;
  paidAt: string | null;
  paidVia: string | null;
  mpStatus: string | null;
  note: string | null;
};

/** Ajustes de cobro de la carpeta (solo el dueño). */
export type CheckoutSettings = {
  passFee: boolean;
  /** Mercado Pago disponible para esta carpeta (configurado y carpeta del admin). */
  mercadoPago: boolean;
  mercadoPagoReason: string | null;
  /** Tipo de cambio del día (null si la API no respondió). */
  rate: { rate: number; source: string; date: string | null } | null;
};

export type CheckoutItem = {
  claimId: number;
  listCardId: number;
  code: string;
  name: string;
  src: string;
  /** Precio apartado y su moneda. */
  price: number;
  currency: string;
  /** En pesos (con el tipo de cambio del cobro). */
  mxn: number;
};

/** Lo que ve el comprador en /pago/<token>. */
export type PublicCheckout = {
  token: string;
  status: CheckoutStatus;
  expired: boolean;
  /** Algún apartado ya no está (liberado / cancelado): hay que pedir otro link. */
  stale: boolean;
  buyerName: string;
  listName: string;
  listId: number;
  items: CheckoutItem[];
  subtotalUsd: number;
  fxRate: number;
  fxSource: string;
  fxDate: string | null;
  subtotalMxn: number;
  feeMxn: number;
  totalMxn: number;
  expiresAt: string;
  paidAt: string | null;
  paidVia: string | null;
  mpStatus: string | null;
  mercadoPago: boolean;
};
