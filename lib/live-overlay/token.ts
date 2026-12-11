const OVERLAY_TOKEN_ENV_KEY = "LIVE_OVERLAY_TOKEN";

export const getLiveOverlayToken = () => {
  const token = process.env[OVERLAY_TOKEN_ENV_KEY]?.trim();
  if (!token) return null;
  // Sandbox local (lib/live-stream/sandbox.ts): otro overlay, el real no se toca.
  const sandbox =
    process.env.LIVE_SANDBOX === "1" && process.env.NODE_ENV !== "production" && !process.env.VERCEL;
  return sandbox ? `${token}-sandbox` : token;
};

export const isLiveOverlayTokenValid = (token?: string | null) => {
  const configuredToken = getLiveOverlayToken();
  if (!configuredToken || !token) return false;
  return token.trim() === configuredToken;
};

export const getLiveOverlayTokenEnvKey = () => OVERLAY_TOKEN_ENV_KEY;
