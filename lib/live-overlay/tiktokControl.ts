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
  /** El dueño la apagó a propósito (no se vuelve a prender sola con la cuenta por defecto). */
  watchOff?: boolean;
  roomId?: string | null;
  connectedSince?: number | null;
  lastMessageAt?: number | null;
  lastCheckAt?: number | null;
  /** api = pregunta a Eulerstream si estás en vivo (cada 2 min) · socket = intenta conectarse (cada 20 min, plan gratis). */
  checkMode?: "api" | "socket" | null;
  /** Hasta cuándo revisa cada 3 min por un aviso de «a lo mejor ya empezó» (ms epoch). */
  hintUntil?: number | null;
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

/**
 * «A lo mejor ya empezó el live de TikTok»: lo manda el inicio del live de Palmstreet (multistream), de respaldo por si
 * el plugin no pudo preguntarle a TikTok. El worker revisa ya y luego cada 3 min por 15 min (una vez por hora como
 * mucho), y solo si «Conectar sola» está prendido. Nunca truena: es solo una pista.
 */
const HINT_EVERY_MS = 2 * 60_000;
let lastHintAt = 0;

export async function hintTikTokLive(token: string | null | undefined): Promise<void> {
  if (!token || Date.now() - lastHintAt < HINT_EVERY_MS) return;
  lastHintAt = Date.now();
  try {
    await workerFetch(`/tiktok/${encodeURIComponent(token)}/check`, { method: "POST" });
  } catch (error) {
    // Worker viejo (404) o sin configurar: la revisión de cada 20 min sigue.
    console.warn("[tiktok] aviso de live al worker falló:", String(error));
  }
}

/**
 * El plugin de Chrome VIO que la cuenta está en vivo (le pregunta a TikTok cada minuto desde el navegador del dueño;
 * dueño 2026-12-24: «que todo sea automático con el plugin»). El worker se conecta ya, sin esperar ni límites (solo
 * si «Conectar sola» está prendido y es la misma cuenta). Nunca truena.
 */
const LIVE_EVERY_MS = 30_000;
let lastLiveAt = 0;

export async function confirmTikTokLive(token: string | null | undefined, username: string, roomId: string | null): Promise<void> {
  if (!token || Date.now() - lastLiveAt < LIVE_EVERY_MS) return;
  lastLiveAt = Date.now();
  try {
    await workerFetch(`/tiktok/${encodeURIComponent(token)}/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ live: true, username, roomId }),
    });
  } catch (error) {
    console.warn("[tiktok] aviso de «en vivo» al worker falló:", String(error));
  }
}
