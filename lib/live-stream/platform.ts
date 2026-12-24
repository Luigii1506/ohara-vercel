/**
 * Plataformas de los lives (columna `platform` de LiveStreamLive / LiveStreamEvent / LiveStreamOrder). Palmstreet llega
 * por la extensión de Chrome; TikTok por el worker de Cloudflare (Eulerstream, `lib/tiktok/liveLog.ts`). Sin imports de
 * servidor: lo usan las vistas y las rutas.
 */
export type LivePlatform = "palmstreet" | "tiktok";

export const PLATFORM_LABEL: Record<LivePlatform, string> = { palmstreet: "Palmstreet", tiktok: "TikTok" };

export const isLivePlatform = (value: unknown): value is LivePlatform => value === "palmstreet" || value === "tiktok";
