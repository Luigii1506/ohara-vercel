/**
 * Clientes VIP del stream: sus órdenes se saltan la fila (ver orderQueue.ts).
 * Entre VIPs, va primero el que compró primero.
 *
 * Identifica a cada VIP por su `userId` de Palmstreet (no cambia aunque el
 * cliente se cambie el nombre). Lo ves en /admin/live-stream → toca una orden
 * del cliente → «User ID (Palmstreet)». El `username` es solo para que sepas quién es; si una
 * entrada no trae `userId`, se compara por nombre (sin mayúsculas ni @).
 *
 * Al agregar o quitar a alguien, sus órdenes en la fila se reacomodan solas.
 */

export type LiveStreamVip = { userId?: string; username: string };

export const LIVE_STREAM_VIPS: LiveStreamVip[] = [
  // { userId: "abc123", username: "maria_tcg" },
];

const normalizeName = (value: string) => value.trim().replace(/^@/, "").toLowerCase();

const VIP_IDS = new Set(LIVE_STREAM_VIPS.filter((vip) => vip.userId).map((vip) => String(vip.userId)));
const VIP_NAMES = new Set(
  LIVE_STREAM_VIPS.filter((vip) => !vip.userId).map((vip) => normalizeName(vip.username))
);

export function isLiveStreamVip(buyer: { userId?: string | null; username?: string | null }): boolean {
  if (buyer.userId && VIP_IDS.has(buyer.userId)) return true;
  return Boolean(buyer.username && VIP_NAMES.has(normalizeName(buyer.username)));
}
