import { broadcastLiveOverlayState } from "@/lib/live-overlay/broadcast";
import { getLiveOverlayState } from "@/lib/live-overlay/store";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";

/**
 * Empuja el estado del overlay (con la encuesta al día) por el WebSocket del
 * worker para que los votos se vean al instante. Sin socket configurado no
 * hace nada: el overlay lo verá en su siguiente polling. Nunca lanza.
 */
export async function pushOverlayState(token: string | null = getLiveOverlayToken()): Promise<void> {
  if (!token || !process.env.LIVE_WORKER_BROADCAST_URL || !process.env.LIVE_BROADCAST_SECRET) return;
  try {
    const state = await getLiveOverlayState(token);
    await broadcastLiveOverlayState(token, state);
  } catch (error) {
    console.error("[live-stream] overlay push failed:", error);
  }
}
