const OVERLAY_TOKEN_ENV_KEY = "LIVE_OVERLAY_TOKEN";

const rawOverlayToken = () => process.env[OVERLAY_TOKEN_ENV_KEY]?.trim() || null;

export const getLiveOverlayToken = () => {
  const token = rawOverlayToken();
  if (!token) return null;
  // Sandbox local (lib/live-stream/sandbox.ts): otro overlay, el real no se toca.
  const sandbox =
    process.env.LIVE_SANDBOX === "1" && process.env.NODE_ENV !== "production" && !process.env.VERCEL;
  return sandbox ? `${token}-sandbox` : token;
};

/**
 * Overlay de VISTA PREVIA (`<token>-sandbox`), también en producción: lo usa la
 * pestaña Overlay de /studio/mystery para las compras de prueba. Solo ve el
 * mundo de prueba (los sorteos de `sandbox-local`), nunca toca el de OBS.
 */
export const getLiveOverlayPreviewToken = () => {
  const token = rawOverlayToken();
  return token ? `${token}-sandbox` : null;
};

export const isLiveOverlayTokenValid = (token?: string | null) => {
  const configuredToken = getLiveOverlayToken();
  if (!configuredToken || !token) return false;
  const value = token.trim();
  return value === configuredToken || value === getLiveOverlayPreviewToken();
};

export const getLiveOverlayTokenEnvKey = () => OVERLAY_TOKEN_ENV_KEY;
