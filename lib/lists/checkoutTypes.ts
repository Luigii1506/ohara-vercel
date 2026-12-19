/** Tipos del cobro de la carpeta que también usa el navegador (ver lib/lists/checkout.ts). */

export type CheckoutStatus = "PENDING" | "PAID" | "CANCELLED";

/** Lo que el panel del dueño y "Mis compras" ven de un cobro. */
export type CheckoutSummary = {
  id: number;
  token: string;
  status: CheckoutStatus;
  /** Vencido sin pagar (carrito: minutos; los viejos de apartados: 72 h). */
  expired: boolean;
  /** cart = carrito pagado al momento · claims = cobro de apartados (ya no se crean). */
  kind: "claims" | "cart";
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
  /** Nombre de la cuenta de Mercado Pago que recibe el dinero de esta carpeta. */
  accountLabel?: string;
  /** Tipo de cambio del día (null si la API no respondió). */
  rate: { rate: number; source: string; date: string | null } | null;
};

export type CheckoutItem = {
  claimId: number;
  listCardId: number;
  code: string;
  name: string;
  src: string;
  /** Precio congelado y su moneda. */
  price: number;
  currency: string;
  /** En pesos (con el tipo de cambio del cobro). */
  mxn: number;
};

/** Carrito (pagar al momento): disponibilidad y total en pesos de lo que lleva. */
export type CartQuote = {
  lines: {
    listCardId: number;
    status: "ok" | "mine" | "held" | "sold" | "reserved" | "missing" | "gone";
    /** Por qué no se puede comprar (null = sí se puede). */
    blocked: string | null;
    code: string | null;
    name: string | null;
    src: string | null;
    price: number | null;
    currency: string | null;
    mxn: number | null;
  }[];
  count: number;
  subtotalUsd: number;
  rate: number | null;
  subtotalMxn: number | null;
  feeMxn: number | null;
  totalMxn: number | null;
  canPay: boolean;
  /** Minutos que se bloquean las cartas mientras paga. */
  holdMinutes: number;
};

/** Lo que ve el comprador en /pago/<token>. */
export type PublicCheckout = {
  token: string;
  kind: "claims" | "cart";
  /** Número de pedido para el comprador (#00042). */
  reference: string;
  status: CheckoutStatus;
  expired: boolean;
  /** Alguna carta ya no está bloqueada (liberada / cancelada): hay que pedir otro link. */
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
