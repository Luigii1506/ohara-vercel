/**
 * Reloj del overlay corregido con el del servidor. Los mystery packs tienen
 * hora exacta de revelado (la pone el servidor): si la compu de OBS tiene el
 * reloj adelantado o atrasado, sin esto se saltaría o cortaría revelados.
 * Solo vive en el navegador (en el servidor el desfase es 0).
 */

let offsetMs = 0;
let bestRtt = Number.POSITIVE_INFINITY;
let sampledAt = 0;

/** Muestra de un pedido: hora del servidor y cuándo salió/llegó el pedido. */
export function noteServerTime(serverNow: unknown, sentAt: number, receivedAt: number) {
  if (typeof serverNow !== "number" || !Number.isFinite(serverNow)) return;
  const rtt = receivedAt - sentAt;
  if (rtt < 0 || rtt > 10_000) return;
  // Gana la muestra más rápida (menos incertidumbre); cada 10 min se acepta
  // una nueva aunque sea más lenta (el reloj de la compu puede moverse).
  if (rtt <= bestRtt || receivedAt - sampledAt > 10 * 60_000) {
    bestRtt = rtt;
    sampledAt = receivedAt;
    offsetMs = serverNow - (sentAt + rtt / 2);
  }
}

/** "Ahora" según el servidor. */
export const overlayNow = () => Date.now() + offsetMs;
