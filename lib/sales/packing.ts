/**
 * Qué ventas se EMPACAN aquí (decisión del dueño 2026-12-17): solo Mystery y Carpeta, que se venden por Ohara.
 * Lo del stream se vende y se prepara en el momento (por fuera): aquí es solo informativo y queda listo para la guía,
 * así que nunca está «por empacar». Puro (sin BD): lo usan el panel y el servidor.
 */
export type PackingChannel = "stream" | "mystery" | "folder";

export const tracksPacking = (channel: PackingChannel) => channel !== "stream";

/** Falta empacarla: se lleva control de su empacado, no está empacada ni enviada. */
/** Cuántas cartas faltan por empacar en estas ventas del tablero de J&T (aviso al preparar la caja; no bloquea). */
export const unpackedOf = (sales: { unpacked: number }[]) => sales.reduce((n, sale) => n + sale.unpacked, 0);

export const needsPacking = (sale: { channel: PackingChannel; packedAt: string | null; shippedAt: string | null }) =>
  tracksPacking(sale.channel) && !sale.packedAt && !sale.shippedAt;

/** Cartas de una venta (un sobre de Mystery = sus cartas; una de Carpeta = 1). */
export const cardsOf = (sale: { items: unknown[]; quantity?: number | null }) => sale.items.length || sale.quantity || 1;

/**
 * «Por enviar» (dueño 2026-12-20, Generar guía y Clientes): SOLO lo que se empaca aquí (Mystery y Carpeta) y aún no
 * se envía, contado por CARTA, como en Empaque. Lo que compran en el stream (la tienda) NO cuenta.
 */
export const toShipCards = (
  sales: { channel: PackingChannel; shippedAt?: string | null; items: unknown[]; quantity?: number | null }[]
) => sales.reduce((n, sale) => (tracksPacking(sale.channel) && !sale.shippedAt ? n + cardsOf(sale) : n), 0);
