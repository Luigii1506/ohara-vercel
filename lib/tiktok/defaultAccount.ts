/**
 * La cuenta de TikTok de la tienda, prendida por defecto (dueño 2026-12-24: «¿esto no lo podemos tener siempre
 * prendido?» → https://www.tiktok.com/@ohara.tcg). Si «Conectar sola» nunca se configuró, Ohara la prende sola con
 * esta cuenta; si el dueño la APAGÓ en Ajustes → TikTok (`watchOff` del worker), se respeta. Otra cuenta:
 * `TIKTOK_USERNAME` en Vercel o cambiarla en Ajustes.
 */
import { getLiveOverlayToken } from "@/lib/live-overlay/token";
import { getTikTokStatus, watchTikTok, type TikTokStatus } from "@/lib/live-overlay/tiktokControl";

export const DEFAULT_TIKTOK_USERNAME = (process.env.TIKTOK_USERNAME || "ohara.tcg").trim().replace(/^@+/, "");

// Si el worker no responde, no preguntar en cada llamada.
const RETRY_MS = 5 * 60_000;
let lastTryAt = 0;

/**
 * Estado del worker, prendiendo la cuenta por defecto si nunca se configuró. Worker viejo (sin `watchOff`) = no toca
 * nada. Nunca truena: regresa el estado como esté.
 */
export async function tiktokStatusWithDefault(): Promise<TikTokStatus | null> {
  const token = getLiveOverlayToken();
  if (!token) return null;
  const status = await getTikTokStatus(token);
  const neverConfigured = status.ok && status.watch === false && status.watchOff === false && !status.connected;
  if (!neverConfigured || !DEFAULT_TIKTOK_USERNAME || Date.now() - lastTryAt < RETRY_MS) return status;
  lastTryAt = Date.now();
  try {
    await watchTikTok(token, DEFAULT_TIKTOK_USERNAME, true);
    return await getTikTokStatus(token);
  } catch (error) {
    console.warn("[tiktok] no se pudo prender la cuenta por defecto:", String(error));
    return status;
  }
}
