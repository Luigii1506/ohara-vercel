import { createHmac } from "node:crypto";
import { getLiveOverlayToken } from "@/lib/live-overlay/token";

/**
 * Aviso al instante de los comentarios de TikTok a la extensión (dueño 2026-12-24: «¿no puede ser instantáneo?»).
 * El worker de Cloudflare recibe cada comentario de TikTok y, si la extensión está conectada a su canal `/relay`, se lo
 * avisa al momento para escribirlo en el chat de Palmstreet (sin pasar por Vercel). Aquí se firma la dirección del canal
 * (HMAC con LIVE_BROADCAST_SECRET, el mismo secreto que comparten Ohara y el worker; vale 24 h y la extensión la renueva
 * cada vez que habla con Ohara). Sin worker configurado = null y la extensión sigue preguntando (lib/tiktok/relay.ts).
 */
const RELAY_URL_TTL_SEC = 24 * 3600;

export function relayPushUrl(now = Date.now()): string | null {
  const base = (process.env.NEXT_PUBLIC_LIVE_WS_URL || "").replace(/\/+$/, "");
  const secret = process.env.LIVE_BROADCAST_SECRET;
  const token = getLiveOverlayToken();
  if (!base || !secret || !token || !/^wss?:\/\//.test(base)) return null;
  const exp = String(Math.floor(now / 1000) + RELAY_URL_TTL_SEC);
  const sig = createHmac("sha256", secret).update(`relay:${token}:${exp}`).digest("hex");
  return `${base}/relay/${encodeURIComponent(token)}?exp=${exp}&sig=${sig}`;
}
