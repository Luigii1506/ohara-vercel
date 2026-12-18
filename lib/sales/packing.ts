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
