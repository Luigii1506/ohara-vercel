/**
 * Qué ventas se EMPACAN aquí (decisión del dueño 2026-12-17): solo Mystery y Carpeta, que se venden por Ohara.
 * Lo del stream se vende y se prepara en el momento (por fuera): aquí es solo informativo y queda listo para la guía,
 * así que nunca está «por empacar». Puro (sin BD): lo usan el panel y el servidor.
 */
export type PackingChannel = "stream" | "mystery" | "folder" | "reward" | "game";

/** Lo que se regala (canje de Berries, carta ganada en un juego) se empaca y envía, pero no es una compra. */
export const isPurchase = (sale: { channel: PackingChannel }) => sale.channel !== "reward" && sale.channel !== "game";

export const tracksPacking = (channel: PackingChannel) => channel !== "stream";

/** Falta empacarla: se lleva control de su empacado, no está empacada ni enviada. */
/** Cuántas cartas faltan por empacar en estas ventas del tablero de J&T (aviso al preparar la caja; no bloquea). */
export const unpackedOf = (sales: { unpacked: number }[]) => sales.reduce((n, sale) => n + sale.unpacked, 0);

export const needsPacking = (sale: { channel: PackingChannel; packedAt: string | null; shippedAt: string | null }) =>
  tracksPacking(sale.channel) && !sale.packedAt && !sale.shippedAt;

/** Cartas de una venta (un sobre de Mystery = sus cartas; una de Carpeta = 1). */
export const cardsOf = (sale: { items: unknown[]; quantity?: number | null }) => sale.items.length || sale.quantity || 1;

/**
 * «Por enviar» (dueño 2026-12-20, Generar guía y Clientes): SOLO cartas de Mystery y Carpeta que siguen en «Por empacar»
 * (como en Empaque), contadas por CARTA. Ya empacada (aunque falte enviarla) NO cuenta, ni lo del stream (la tienda).
 * Mystery va carta por carta (`items[].packed`); Carpeta, por venta (`packedAt`).
 */
export const unpackedCardsOf = (sale: {
  channel: PackingChannel;
  packedAt?: string | null;
  shippedAt?: string | null;
  items: { packed?: boolean }[];
  quantity?: number | null;
}) => {
  if (!tracksPacking(sale.channel) || sale.shippedAt) return 0;
  if (sale.channel === "mystery") return sale.items.filter((item) => !item.packed).length;
  return sale.packedAt ? 0 : cardsOf(sale);
};

export const toPackCards = (sales: Parameters<typeof unpackedCardsOf>[0][]) =>
  sales.reduce((n, sale) => n + unpackedCardsOf(sale), 0);
