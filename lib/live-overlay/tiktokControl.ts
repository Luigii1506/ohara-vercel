/**
 * Proxy server-to-server hacia las rutas /tiktok/:token/* del worker
 * (ohara-live-worker), que mantiene la conexión al WebSocket de Eulerstream.
 * Usa el MISMO secreto que ya protege /broadcast (LIVE_BROADCAST_SECRET).
 */

export type TikTokStatus = {
  ok: boolean;
  connected: boolean;
  username: string | null;
  /** Conexión sola al entrar en vivo (worker nuevo; el viejo no lo manda). */
  watch?: boolean;
  roomId?: string | null;
  connectedSince?: number | null;
  lastMessageAt?: number | null;
  lastCheckAt?: number | null;
  /** api = pregunta a Eulerstream si estás en vivo (cada 2 min) · socket = intenta conectarse (cada 15 min, plan gratis). */
  checkMode?: "api" | "socket" | null;
};

const workerFetch = async (path: string, init?: RequestInit) => {
  const baseUrl = process.env.LIVE_WORKER_BROADCAST_URL;
  const secret = process.env.LIVE_BROADCAST_SECRET;
  if (!baseUrl || !secret) {
    throw new Error("Live worker no configurado (LIVE_WORKER_BROADCAST_URL/LIVE_BROADCAST_SECRET)");
  }
  const response = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, {
    ...init,
    headers: {
      ...(init?.headers || {}),
      Authorization: `Bearer ${secret}`,
    },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    throw new Error(`Worker respondió ${response.status}`);
  }
  return response.json();
};

export const connectTikTok = (token: string, username: string) =>
  workerFetch(`/tiktok/${encodeURIComponent(token)}/connect`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username }),
  });

export const disconnectTikTok = (token: string) =>
  workerFetch(`/tiktok/${encodeURIComponent(token)}/disconnect`, {
    method: "POST",
  });

export const getTikTokStatus = (token: string): Promise<TikTokStatus> =>
  workerFetch(`/tiktok/${encodeURIComponent(token)}/status`, { method: "GET" });

/** Conectarse SOLO cuando la cuenta entre en vivo (dueño 2026-12-24); enabled=false lo apaga. */
export const watchTikTok = (token: string, username: string, enabled: boolean) =>
  workerFetch(`/tiktok/${encodeURIComponent(token)}/watch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, enabled }),
  });
