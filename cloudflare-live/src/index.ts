/**
 * ohara-live-worker — Realtime del overlay de stream (Cloudflare Worker + Durable Object)
 *
 * ARQUITECTURA
 * ------------
 * - Postgres (Neon) sigue siendo la FUENTE DE VERDAD del estado del overlay.
 *   Este worker NO almacena nada crítico: solo hace el fan-out instantáneo.
 * - Un Durable Object `OverlayRoom` por token de overlay mantiene las conexiones
 *   WebSocket y hace broadcast. Usa la Hibernation API → costo casi cero en reposo.
 * - La MISMA sala puede además mantener una conexión saliente al WebSocket en
 *   la nube de Eulerstream (TikTok LIVE), y reenviar cada evento (chat/gift/
 *   follow/like) a Next.js, que decide qué escena disparar y persiste en
 *   Postgres — este worker nunca inventa estado de overlay por su cuenta.
 *
 * RUTAS
 * -----
 *   GET  /overlay/:token           → upgrade a WebSocket. El cliente (overlay /
 *                                    Live Desk) SOLO ESCUCHA. Al conectar recibe
 *                                    el último estado.
 *   POST /broadcast/:token         → lo llama Next.js (server-to-server) tras
 *                                    persistir en Postgres. Requiere
 *                                    `Authorization: Bearer <LIVE_BROADCAST_SECRET>`.
 *                                    El body es el JSON del estado; se reenvía a todos.
 *   POST /tiktok/:token/connect    → body {username}. Abre la conexión a Eulerstream
 *                                    para ese usuario. Mismo secreto que /broadcast.
 *   POST /tiktok/:token/disconnect → cierra la conexión a Eulerstream.
 *   GET  /tiktok/:token/status     → {connected, username, watch, watchOff, roomId, lastCheckAt, checkMode}.
 *                                    watchOff = el dueño la apagó a propósito (Next.js no la vuelve a prender sola).
 *   POST /tiktok/:token/watch      → body {username, enabled}. Conexión SOLA (dueño 2026-12-24): revisa si la
 *                                    cuenta está en vivo (API de Eulerstream cada 2 min; si el plan no la deja,
 *                                    intenta el socket cada 20 min) y se conecta. enabled=false lo apaga.
 *   POST /tiktok/:token/check      → body {live:true, username, roomId}: el plugin de Chrome VIO que la cuenta está
 *                                    en vivo (le pregunta a TikTok cada minuto) → conectarse YA (máx. un intento por
 *                                    minuto). Sin body = «a lo mejor ya empezó» (inicio del live de Palmstreet, de
 *                                    respaldo): revisa ya y cada 3 min por 15 min, una ventana por hora como mucho.
 *
 * Cada evento que se reenvía a Next.js lleva roomId, msgId, userId, nickname, at (createTime) y streamer: Next lo
 * guarda en LiveStreamEvent con platform "tiktok". También: "join" (entró), "session" (live empezó / terminó), "shop"
 * (avisos de TikTok Shop) y "raw" (tipos que aún no conocemos, los 3 primeros de cada uno por conexión).
 *   GET  /relay/:token?exp=&sig=  → WebSocket de la extensión de Chrome (comentarios de TikTok → chat de Palmstreet,
 *                                    dueño 2026-12-24). sig = HMAC-SHA256(LIVE_BROADCAST_SECRET, "relay:<token>:<exp>")
 *                                    en hex, lo firma Next.js (lib/tiktok/relayPush.ts). Cada comentario de TikTok se
 *                                    le avisa AL MOMENTO como {type:"relay", id, message}, con el freno (2/4/8 s) y
 *                                    juntando los que lleguen en medio. Solo a UNA conexión (dos pestañas no repiten).
 *                                    Prendido y velocidad salen del estado del overlay (escena "chat": relay, relayGapSec).
 *   GET  /health                  → healthcheck.
 */

export interface Env {
  OVERLAY_ROOM: DurableObjectNamespace;
  LIVE_BROADCAST_SECRET: string;
  EULERSTREAM_API_KEY: string;
  NEXTJS_TIKTOK_EVENT_URL: string;
  TIKTOK_EVENT_SECRET: string;
}

const routeToRoom = (
  request: Request,
  env: Env,
  token: string
): Promise<Response> => {
  const id = env.OVERLAY_ROOM.idFromName(token);
  const stub = env.OVERLAY_ROOM.get(id);
  return stub.fetch(request);
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return new Response("OK", { status: 200 });
    }

    const parts = url.pathname.split("/").filter(Boolean);

    // ["overlay"|"broadcast", token]
    if (
      parts.length === 2 &&
      (parts[0] === "overlay" || parts[0] === "broadcast") &&
      parts[1]
    ) {
      return routeToRoom(request, env, parts[1]);
    }

    // ["relay", token] → WebSocket de la extensión (comentarios de TikTok → chat de Palmstreet)
    if (parts.length === 2 && parts[0] === "relay" && parts[1]) {
      return routeToRoom(request, env, parts[1]);
    }

    // ["tiktok", token, "connect"|"disconnect"|"status"]
    if (parts.length === 3 && parts[0] === "tiktok" && parts[1]) {
      return routeToRoom(request, env, parts[1]);
    }

    return new Response("Not found", { status: 404 });
  },
};

type TikTokWebcastMessage = { type?: string; data?: Record<string, unknown> };

/** Tipos que ya se traducen (o que no sirven guardar crudos). */
const KNOWN_TIKTOK_TYPES = new Set([
  "roomInfo",
  "WebcastChatMessage",
  "WebcastLikeMessage",
  "WebcastSocialMessage",
  "WebcastGiftMessage",
  "WebcastRoomUserSeqMessage",
  "WebcastMemberMessage",
  "WebcastControlMessage",
]);
/** Avisos de la tienda (producto anclado, compras, subastas…): siempre se guardan crudos. */
const TIKTOK_SHOP_RE = /oec|shop|product|goods|ecom|commerce|order|cart|mall|auction|purchase/i;
const RAW_SAMPLES_PER_TYPE = 3;

// ── Comentarios de TikTok → chat de Palmstreet (mismas reglas que lib/tiktok/relay.ts de Next.js) ──
const RELAY_TAG = "relay";
const RELAY_PREFIX = "🎵";
const RELAY_MAX_CHARS = 200;
const RELAY_SEPARATOR = "  ·  ";
const RELAY_MAX_AGE_MS = 45_000;
const RELAY_SPEEDS_SEC = [2, 4, 8];
const RELAY_SIG_MAX_MS = 48 * 3600_000;
const PRIVATE_COMMAND_RE = /^\s*!\s*(cuenta|envio|envío|olvidame|olvídame|recuerdame|recuérdame)\b/i;
const NUMBER_ONLY_RE = /^\s*[#x]?\s*(\d{1,4}|[a-dA-D])\s*[.)!]?\s*$|^\s*(\d\uFE0F?\u20E3\s*)+$/;

/** ¿Este comentario se pasa a Palmstreet? Nunca votos ni comandos. */
const relayPasses = (text: string) => {
  const t = text.trim();
  return Boolean(t) && !t.startsWith("!") && !PRIVATE_COMMAND_RE.test(t) && !NUMBER_ONLY_RE.test(t);
};

/** Junta los renglones (en orden) en UN mensaje que quepa; si no caben todos, se quedan los más nuevos. */
const composeRelay = (lines: string[]): string | null => {
  const prefix = `${RELAY_PREFIX} `;
  const kept: string[] = [];
  let used = prefix.length;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const cost = lines[i].length + (kept.length ? RELAY_SEPARATOR.length : 0);
    if (used + cost <= RELAY_MAX_CHARS) {
      kept.unshift(lines[i]);
      used += cost;
    } else if (!kept.length) {
      kept.unshift(`${lines[i].slice(0, RELAY_MAX_CHARS - prefix.length - 1).trimEnd()}…`);
      break;
    } else break;
  }
  return kept.length ? prefix + kept.join(RELAY_SEPARATOR) : null;
};

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

/** Firma de la URL del socket de la extensión (la misma que arma Next.js). */
async function relaySignature(secret: string, token: string, exp: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`relay:${token}:${exp}`)));
}

const safeEqual = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

/**
 * Una "sala" por token de overlay. Mantiene las conexiones WS y reenvía el
 * estado. Guarda el último estado para entregarlo al conectar (así un overlay
 * recién abierto pinta de inmediato sin esperar el siguiente comando).
 */
export class OverlayRoom {
  private static readonly TIKTOK_HEALTH_CHECK_MS = 20000; // chequeo de rutina cuando todo anda bien
  private static readonly TIKTOK_STALE_MS = 45000; // sin mensajes en esto = asumir socket zombie
  // Conexión sola: preguntar a la API cada 2 min; sin API (plan gratis) intentar el socket cada 20 min
  // (cada intento puede contar como «live room» del día: el plan gratis da 100; 20 min = 72 al día).
  private static readonly TIKTOK_WATCH_API_MS = 2 * 60_000;
  private static readonly TIKTOK_WATCH_SOCKET_MS = 20 * 60_000;
  // Se cayó en pleno live (no fue fin): reconectar directo un rato, sin esperar la revisión.
  private static readonly TIKTOK_RECENT_LIVE_MS = 10 * 60_000;
  // Aviso de «a lo mejor ya empezó» (/check): revisar seguido un rato (máx. 5 intentos extra por aviso).
  private static readonly TIKTOK_HINT_GAP_MS = 3 * 60_000;
  private static readonly TIKTOK_HINT_WINDOW_MS = 15 * 60_000;
  // Una ventana por hora como mucho (una página de TikTok abierta todo el día no gasta el plan gratis).
  private static readonly TIKTOK_HINT_COOLDOWN_MS = 60 * 60_000;
  // El plugin confirmó que está en vivo: un intento por minuto como mucho.
  private static readonly TIKTOK_LIVE_RETRY_MS = 60_000;

  private state: DurableObjectState;
  private env: Env;
  private lastState: string | null = null;

  // --- Ingesta de TikTok LIVE (Eulerstream) ---
  private token: string | null = null;
  private tiktokWs: WebSocket | null = null;
  private tiktokUsername: string | null = null;
  private tiktokStopped = true;
  private tiktokReconnectAttempts = 0;
  private giftCatalog: Map<number, { name: string; diamondCount: number; combo: boolean }> | null = null;
  // Cola de reenvío a Next.js: procesa un evento a la vez, EN ORDEN, aunque
  // lleguen varias tandas de mensajes casi juntas. Evita que dos escrituras
  // concurrentes a la misma fila de Postgres (leer→sumar→guardar) se pisen
  // entre sí y se pierda una suma — sin bloquear la lectura del socket.
  private tiktokForwardQueue: Promise<void> = Promise.resolve();
  // --- Salud de la conexión (diagnóstico) ---
  private tiktokConnectedAt: number | null = null;
  private tiktokLastMessageAt: number | null = null;
  private tiktokReconnectCount = 0;
  // --- Conexión sola + datos del live ---
  private tiktokWatch = false;
  /** El dueño APAGÓ «Conectar sola» a propósito (Next.js no la vuelve a prender sola con la cuenta por defecto). */
  private tiktokWatchOff = false;
  private tiktokRoomId: string | null = null;
  private tiktokTitle: string | null = null;
  private tiktokSessionAnnounced = false;
  private tiktokEndedAnnounced = false;
  private tiktokLiveSeenAt: number | null = null;
  private tiktokLastCheckAt: number | null = null;
  private tiktokLastSocketTryAt = 0;
  /** Hasta cuándo vale el último aviso de /check (revisar cada 3 min en vez de 20). */
  private tiktokHintUntil = 0;
  private tiktokHintStartedAt = 0;
  private tiktokCheckMode: "api" | "socket" | null = null;
  private tiktokRawSeen = new Map<string, number>();
  // --- Comentarios de TikTok → chat de Palmstreet (extensión por /relay) ---
  private relayPending: { line: string; at: number }[] = [];
  private relayLastSentAt = 0;
  private relayTimer: ReturnType<typeof setTimeout> | null = null;
  private relaySeq = 0;

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
    // Si Cloudflare recicla este Durable Object (poco frecuente pero pasa),
    // los campos en memoria (tiktokUsername, token, etc.) se pierden — pero
    // el Alarm que programamos SÍ sobrevive y va a disparar `alarm()` en la
    // instancia nueva. Sin esto, esa instancia nueva no sabría a quién debía
    // estar reconectándose. blockConcurrencyWhile pausa cualquier fetch()
    // entrante hasta que termine de restaurar el estado.
    this.state.blockConcurrencyWhile(async () => {
      const [savedToken, savedUsername, savedWatch, savedOff, savedState] = await Promise.all([
        this.state.storage.get<string>("tiktokToken"),
        this.state.storage.get<string>("tiktokUsername"),
        this.state.storage.get<boolean>("tiktokWatch"),
        this.state.storage.get<boolean>("tiktokWatchOff"),
        this.state.storage.get<string>("lastState"),
      ]);
      // El último estado del overlay (también trae si «pasar TikTok a Palmstreet» está prendido).
      if (savedState && this.lastState === null) this.lastState = savedState;
      this.tiktokWatchOff = Boolean(savedOff);
      if (savedToken) this.token = savedToken;
      if (savedUsername) {
        this.tiktokUsername = savedUsername;
        this.tiktokStopped = false;
      }
      this.tiktokWatch = Boolean(savedWatch && savedUsername);
    });
  }

  /**
   * Disparado por Cloudflare cuando llega la hora del Alarm programado (ver
   * scheduleTikTokReconnect / connectTikTok). A diferencia de setTimeout/
   * setInterval, esto se garantiza que corre aunque el Durable Object haya
   * sido reciclado en el medio — es el único mecanismo que realmente
   * sobrevive, así que TODA la lógica de reconexión pasa por acá.
   */
  async alarm() {
    if (!this.tiktokUsername) return;
    // Conexión sola sin socket abierto: revisar si ya está en vivo (o reconectar si se cayó en pleno live).
    if (this.tiktokWatch && !this.tiktokWs) {
      await this.watchTick();
      return;
    }
    if (this.tiktokStopped) return;

    const isMissing = !this.tiktokWs;
    const isStale =
      !!this.tiktokLastMessageAt &&
      Date.now() - this.tiktokLastMessageAt > OverlayRoom.TIKTOK_STALE_MS;

    if (isMissing || isStale) {
      console.error("[tiktok] alarm detectó problema, reconectando", { isMissing, isStale });
      const result = await this.connectTikTok(this.tiktokUsername).catch((err) => ({
        connected: false,
        error: String(err),
      }));
      if (!result.connected) {
        // connectTikTok ya programó el próximo alarm (con backoff) si falló.
        return;
      }
    }

    // Todo bien (o se acaba de reconectar): programa el próximo chequeo de rutina.
    if (!this.tiktokStopped && this.tiktokUsername) {
      await this.state.storage.setAlarm(Date.now() + OverlayRoom.TIKTOK_HEALTH_CHECK_MS);
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const parts = url.pathname.split("/").filter(Boolean);
    const action = parts[0];

    // ---- Suscripción WebSocket (read-only) ----
    if (action === "overlay") {
      if (request.headers.get("Upgrade") !== "websocket") {
        return new Response("Expected websocket", { status: 426 });
      }

      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];

      // Hibernation API: el runtime puede hibernar el DO sin cerrar el socket.
      this.state.acceptWebSocket(server);

      if (this.lastState === null) {
        const stored = await this.state.storage.get<string>("lastState");
        if (stored) this.lastState = stored;
      }
      if (this.lastState) {
        try {
          server.send(this.lastState);
        } catch {
          // ignore
        }
      }

      return new Response(null, { status: 101, webSocket: client });
    }

    // ---- Extensión de Chrome: comentarios de TikTok → chat de Palmstreet ----
    if (action === "relay") {
      if (request.headers.get("Upgrade") !== "websocket") {
        return new Response("Expected websocket", { status: 426 });
      }
      const token = parts[1] || "";
      const exp = url.searchParams.get("exp") || "";
      const sig = url.searchParams.get("sig") || "";
      const expMs = Number(exp) * 1000;
      if (
        !this.env.LIVE_BROADCAST_SECRET ||
        !/^\d{9,11}$/.test(exp) ||
        !Number.isFinite(expMs) ||
        expMs < Date.now() ||
        expMs > Date.now() + RELAY_SIG_MAX_MS ||
        !safeEqual(sig, await relaySignature(this.env.LIVE_BROADCAST_SECRET, token, exp))
      ) {
        return new Response("Unauthorized", { status: 401 });
      }
      const pair = new WebSocketPair();
      this.state.acceptWebSocket(pair[1], [RELAY_TAG]);
      try {
        pair[1].send(JSON.stringify({ type: "relay_hello", ...this.relaySettings() }));
      } catch {
        // ignore
      }
      return new Response(null, { status: 101, webSocket: pair[0] });
    }

    // ---- Broadcast (server-to-server, autenticado) ----
    if (action === "broadcast") {
      if (!this.isAuthorized(request)) {
        return new Response("Unauthorized", { status: 401 });
      }

      const body = await request.text();
      this.lastState = body;
      await this.state.storage.put("lastState", body);

      const sockets = this.state.getWebSockets();
      let delivered = 0;
      for (const ws of sockets) {
        if (this.state.getTags(ws).includes(RELAY_TAG)) continue; // la extensión no necesita el estado completo
        try {
          ws.send(body);
          delivered += 1;
        } catch {
          // socket muerto; el runtime lo limpiará
        }
      }

      return new Response(JSON.stringify({ ok: true, clients: delivered }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // ---- TikTok LIVE ingest (server-to-server, autenticado) ----
    if (action === "tiktok") {
      const token = parts[1];
      const subAction = parts[2];

      if (!this.isAuthorized(request)) {
        return new Response("Unauthorized", { status: 401 });
      }

      if (subAction === "connect") {
        const body = (await request.json().catch(() => ({}))) as {
          username?: string;
        };
        const username = String(body?.username || "").trim();
        if (!username) {
          return new Response("username required", { status: 400 });
        }
        this.token = token;
        await this.state.storage.put("tiktokToken", token);
        await this.state.storage.put("tiktokUsername", username);
        const result = await this.connectTikTok(username);
        return new Response(
          JSON.stringify({ ok: result.connected, username, error: result.error }),
          {
            status: result.connected ? 200 : 502,
            headers: { "Content-Type": "application/json" },
          }
        );
      }

      if (subAction === "watch") {
        const body = (await request.json().catch(() => ({}))) as { username?: string; enabled?: boolean };
        const username = String(body?.username || "").trim().replace(/^@+/, "");
        if (body?.enabled === false) {
          await this.disconnectTikTok();
          this.tiktokWatchOff = true;
          await this.state.storage.put("tiktokWatchOff", true);
        } else {
          if (!username) return new Response("username required", { status: 400 });
          if (username !== this.tiktokUsername && this.tiktokWs) await this.disconnectTikTok();
          this.token = token;
          this.tiktokUsername = username;
          this.tiktokWatch = true;
          this.tiktokStopped = false;
          this.tiktokWatchOff = false;
          await this.state.storage.put({ tiktokToken: token, tiktokUsername: username, tiktokWatch: true, tiktokWatchOff: false });
          // «Revisar ahora»: sin esperar el turno (lo pide el dueño a mano).
          this.tiktokLastSocketTryAt = 0;
          if (!this.tiktokWs) await this.watchTick();
        }
        return new Response(JSON.stringify(this.statusBody()), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (subAction === "check") {
        // Sin conexión sola prendida no hace nada (el dueño no la pidió).
        const body = (await request.json().catch(() => ({}))) as { live?: boolean; username?: string; roomId?: string };
        const now = Date.now();
        const sameUser =
          !!this.tiktokUsername &&
          String(body?.username || "").replace(/^@+/, "").toLowerCase() === this.tiktokUsername.toLowerCase();
        if (body?.live === true) {
          if (this.tiktokWatch && sameUser && !this.tiktokWs && now - this.tiktokLastSocketTryAt >= OverlayRoom.TIKTOK_LIVE_RETRY_MS) {
            if (body.roomId && /^\d{1,30}$/.test(String(body.roomId))) this.tiktokRoomId = String(body.roomId);
            // Sabemos que está en vivo: watchTick se conecta directo (sin preguntar ni esperar turno).
            this.tiktokLiveSeenAt = now;
            this.tiktokLastSocketTryAt = now;
            await this.watchTick();
          }
        } else if (this.tiktokWatch && !this.tiktokWs && now - this.tiktokHintStartedAt >= OverlayRoom.TIKTOK_HINT_COOLDOWN_MS) {
          this.tiktokHintStartedAt = now;
          this.tiktokHintUntil = now + OverlayRoom.TIKTOK_HINT_WINDOW_MS;
          const since = Date.now() - this.tiktokLastSocketTryAt;
          if (since >= OverlayRoom.TIKTOK_HINT_GAP_MS) {
            this.tiktokLastSocketTryAt = 0;
            await this.watchTick();
          } else {
            await this.scheduleWatch(OverlayRoom.TIKTOK_HINT_GAP_MS - since);
          }
        }
        return new Response(JSON.stringify(this.statusBody()), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (subAction === "disconnect") {
        await this.disconnectTikTok();
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (subAction === "status") {
        return new Response(JSON.stringify(this.statusBody()), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response("Not found", { status: 404 });
    }

    return new Response("Not found", { status: 404 });
  }

  private statusBody() {
    return {
      ok: true,
      connected: !!this.tiktokWs,
      username: this.tiktokUsername,
      watch: this.tiktokWatch,
      watchOff: this.tiktokWatchOff,
      roomId: this.tiktokRoomId,
      connectedSince: this.tiktokConnectedAt,
      lastMessageAt: this.tiktokLastMessageAt,
      lastCheckAt: this.tiktokLastCheckAt,
      checkMode: this.tiktokCheckMode,
      hintUntil: this.tiktokHintUntil > Date.now() ? this.tiktokHintUntil : null,
      reconnectCount: this.tiktokReconnectCount,
    };
  }

  private isAuthorized(request: Request): boolean {
    const auth = request.headers.get("Authorization") || "";
    return (
      !!this.env.LIVE_BROADCAST_SECRET &&
      auth === `Bearer ${this.env.LIVE_BROADCAST_SECRET}`
    );
  }

  // --- Handlers de la Hibernation API (clientes del overlay) ---
  // Los clientes son suscriptores read-only; solo respondemos a un "ping" para
  // keep-alive. Cualquier otro mensaje se ignora.
  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (message === "ping") {
      try {
        ws.send("pong");
      } catch {
        // ignore
      }
    }
  }

  async webSocketClose(
    ws: WebSocket,
    code: number,
    _reason: string,
    _wasClean: boolean
  ) {
    try {
      ws.close(code >= 1000 && code < 5000 ? code : 1000, "closing");
    } catch {
      // ignore
    }
    // Se fue la última extensión: lo que esperaba su turno lo recoge ella preguntándole a Ohara (es posterior al último
    // mensaje que le llegó, su `pushedUntil`); guardarlo aquí lo mandaría dos veces al reconectar.
    if (this.state.getTags(ws).includes(RELAY_TAG) && !this.relaySockets().some((other) => other !== ws)) {
      if (this.relayTimer) clearTimeout(this.relayTimer);
      this.relayTimer = null;
      this.relayPending = [];
    }
  }

  async webSocketError(_ws: WebSocket, _error: unknown) {
    // ignore; el runtime limpia el socket
  }

  // ===========================================================================
  // TikTok LIVE ingest (Eulerstream cloud WebSocket)
  // ---------------------------------------------------------------------------
  // Conexión SALIENTE (no usa la Hibernation API — se mantiene mientras el
  // socket esté abierto). Cada evento normalizado se reenvía a Next.js, que es
  // quien decide qué escena disparar y persiste en Postgres (fuente de verdad).
  // TODA la reconexión (backoff Y el chequeo de "¿sigo vivo?") pasa por
  // Alarms de Cloudflare (ver alarm() arriba), no por setTimeout/setInterval,
  // así sobrevive aunque el Durable Object se recicle en el medio.
  // ===========================================================================

  private async disconnectTikTok() {
    this.tiktokStopped = true;
    this.tiktokWatch = false;
    await this.announceEnded();
    await this.state.storage.deleteAlarm();
    await this.state.storage.delete(["tiktokToken", "tiktokUsername", "tiktokWatch"]);
    if (this.tiktokWs) {
      try {
        this.tiktokWs.close();
      } catch {
        // ignore
      }
      this.tiktokWs = null;
    }
    this.tiktokUsername = null;
    this.tiktokConnectedAt = null;
    this.tiktokLastMessageAt = null;
    this.tiktokReconnectCount = 0;
  }

  /** Próxima revisión de «¿ya está en vivo?» (conexión sola). */
  private async scheduleWatch(ms: number) {
    if (!this.tiktokWatch) return;
    await this.state.storage.setAlarm(Date.now() + ms);
  }

  /**
   * ¿La cuenta está en vivo? API de Eulerstream `/webcast/anchors/{usuario}/room_id`. "unavailable" = el plan no la
   * incluye (401/402/403) → se revisa intentando el socket. "error" = falló esta vez.
   */
  private async checkIsLive(username: string): Promise<boolean | "unavailable" | "error"> {
    const key = this.env.EULERSTREAM_API_KEY;
    if (!key) return "error";
    try {
      const resp = await fetch(
        `https://api.eulerstream.com/webcast/anchors/${encodeURIComponent(username)}/room_id?apiKey=${encodeURIComponent(key)}`,
        { headers: { "x-api-key": key } }
      );
      const json = (await resp.json().catch(() => null)) as { code?: number; is_live?: boolean; room_id?: string | number } | null;
      const code = Number(json?.code ?? resp.status);
      if ([401, 402, 403].includes(resp.status) || [401, 402, 403].includes(code)) return "unavailable";
      if (!resp.ok || !json) return "error";
      if (json.room_id && String(json.room_id) !== "0") this.tiktokRoomId = String(json.room_id);
      return json.is_live === true;
    } catch (err) {
      console.error("[tiktok] revisar si está en vivo falló:", String(err));
      return "error";
    }
  }

  /** Conexión sola: revisa y, si está en vivo, se conecta. Siempre deja programada la próxima revisión. */
  private async watchTick() {
    const username = this.tiktokUsername;
    if (!this.tiktokWatch || !username || this.tiktokWs) return;
    this.tiktokLastCheckAt = Date.now();
    const recentLive = !!this.tiktokLiveSeenAt && Date.now() - this.tiktokLiveSeenAt < OverlayRoom.TIKTOK_RECENT_LIVE_MS;

    if (!recentLive && this.tiktokCheckMode !== "socket") {
      const live = await this.checkIsLive(username);
      if (live === false || live === "error") {
        this.tiktokCheckMode = live === false ? "api" : this.tiktokCheckMode;
        await this.scheduleWatch(OverlayRoom.TIKTOK_WATCH_API_MS);
        return;
      }
      if (live === "unavailable") this.tiktokCheckMode = "socket";
      else this.tiktokCheckMode = "api";
    }

    if (!recentLive && this.tiktokCheckMode === "socket") {
      const wait = this.socketGap() - (Date.now() - this.tiktokLastSocketTryAt);
      if (wait > 0) {
        await this.scheduleWatch(wait);
        return;
      }
      this.tiktokLastSocketTryAt = Date.now();
    }

    const result = await this.connectTikTok(username).catch((err) => ({ connected: false, error: String(err) }));
    if (!result.connected) {
      await this.scheduleWatch(
        recentLive ? 15_000 : this.tiktokCheckMode === "socket" ? this.socketGap() : OverlayRoom.TIKTOK_WATCH_API_MS
      );
    }
  }

  /** Cada cuánto intentar el socket: 3 min mientras vale un aviso de /check, si no 20 min. */
  private socketGap() {
    return Date.now() < this.tiktokHintUntil ? OverlayRoom.TIKTOK_HINT_GAP_MS : OverlayRoom.TIKTOK_WATCH_SOCKET_MS;
  }

  /** Avisa a Next.js que el live terminó (una vez por conexión). */
  private async announceEnded() {
    if (!this.tiktokSessionAnnounced || this.tiktokEndedAnnounced) return;
    this.tiktokEndedAnnounced = true;
    this.queueTikTokForward({ type: "session", state: "ended", roomId: this.tiktokRoomId, streamer: this.tiktokUsername });
    await this.tiktokForwardQueue;
  }

  /** Programa el próximo intento de reconexión (backoff exponencial) vía Alarm. */
  private async scheduleTikTokReconnect() {
    if (this.tiktokStopped || !this.tiktokUsername) return;
    this.tiktokReconnectAttempts += 1;
    this.tiktokReconnectCount += 1;
    const delay = Math.min(
      30000,
      2000 * Math.pow(2, Math.min(this.tiktokReconnectAttempts, 4))
    );
    await this.state.storage.setAlarm(Date.now() + delay);
  }

  private async connectTikTok(
    username: string
  ): Promise<{ connected: boolean; error?: string }> {
    this.tiktokStopped = false;
    this.tiktokUsername = username;
    if (this.tiktokWs) {
      try {
        this.tiktokWs.close();
      } catch {
        // ignore
      }
      this.tiktokWs = null;
    }

    if (!this.env.EULERSTREAM_API_KEY) {
      const error = "EULERSTREAM_API_KEY no configurada en el worker";
      console.error("[tiktok]", error);
      return { connected: false, error };
    }

    await this.ensureGiftCatalog();

    const wsUrl = `https://ws.eulerstream.com?uniqueId=${encodeURIComponent(
      username
    )}&apiKey=${encodeURIComponent(this.env.EULERSTREAM_API_KEY)}`;

    let resp: Response;
    try {
      resp = await fetch(wsUrl, { headers: { Upgrade: "websocket" } });
    } catch (err) {
      const error = `fetch a Eulerstream falló: ${String(err)}`;
      console.error("[tiktok]", error);
      await this.scheduleTikTokReconnect();
      return { connected: false, error };
    }

    const ws = (resp as unknown as { webSocket?: WebSocket }).webSocket;
    if (!ws) {
      let bodyText = "";
      try {
        bodyText = await resp.text();
      } catch {
        // ignore
      }
      const error = `Eulerstream no devolvió upgrade a WebSocket (status ${resp.status}): ${bodyText.slice(0, 300)}`;
      console.error("[tiktok]", error);
      await this.scheduleTikTokReconnect();
      return { connected: false, error };
    }

    ws.accept();
    this.tiktokWs = ws;
    this.tiktokReconnectAttempts = 0;
    // Datos por conexión: el live (roomId) llega con el primer mensaje (roomInfo).
    this.tiktokSessionAnnounced = false;
    this.tiktokEndedAnnounced = false;
    this.tiktokRawSeen = new Map();
    this.tiktokConnectedAt = Date.now();
    // Sembramos lastMessageAt al conectar: si nunca llega ni un mensaje, el
    // próximo chequeo de rutina (alarm) lo detecta igual como silencio.
    this.tiktokLastMessageAt = Date.now();
    await this.state.storage.setAlarm(Date.now() + OverlayRoom.TIKTOK_HEALTH_CHECK_MS);
    console.log("[tiktok] conectado a Eulerstream para", username);

    ws.addEventListener("message", (evt: MessageEvent) => {
      this.tiktokLastMessageAt = Date.now();
      this.handleTikTokMessage(String(evt.data)).catch((err) => {
        console.error("[tiktok] error procesando mensaje:", String(err));
      });
    });

    ws.addEventListener("close", (evt: CloseEvent) => {
      console.log("[tiktok] socket cerrado", evt.code, evt.reason);
      if (this.tiktokWs === ws) this.tiktokWs = null;

      // Eulerstream cierra con este motivo cuando el live YA TERMINÓ — no es
      // un corte transitorio, así que no tiene sentido seguir reintentando
      // en loop (eso solo hacía parpadear el estado a "conectado" un
      // instante en cada intento). Queda desconectado limpio.
      const streamEnded =
        evt.code === 4404 || /not currently live/i.test(evt.reason || "");
      if (streamEnded) {
        // Conexión sola: avisar que terminó y volver a esperar el próximo live.
        if (this.tiktokWatch) {
          console.log("[tiktok] no está en vivo / el live terminó — esperando el próximo");
          this.tiktokLiveSeenAt = null;
          this.tiktokConnectedAt = null;
          this.announceEnded()
            .then(() =>
              this.scheduleWatch(this.tiktokCheckMode === "socket" ? this.socketGap() : OverlayRoom.TIKTOK_WATCH_API_MS)
            )
            .catch((err) => console.error("[tiktok] error tras fin de live:", String(err)));
          return;
        }
        console.log("[tiktok] el live terminó — no se reintenta más");
        this.disconnectTikTok().catch((err) => {
          console.error("[tiktok] error limpiando tras fin de live:", String(err));
        });
        return;
      }
      // Demasiadas conexiones (4429): esperar más antes de reintentar.
      if (evt.code === 4429 && this.tiktokWatch) {
        this.scheduleWatch(OverlayRoom.TIKTOK_WATCH_SOCKET_MS).catch(() => {});
        return;
      }

      this.scheduleTikTokReconnect().catch((err) => {
        console.error("[tiktok] no se pudo programar la reconexión:", String(err));
      });
    });

    ws.addEventListener("error", () => {
      try {
        ws.close();
      } catch {
        // ignore
      }
    });

    return { connected: true };
  }

  /**
   * Catálogo GLOBAL de regalos de TikTok (id → nombre + valor en diamantes),
   * gratis vía la API de Eulerstream (no requiere plan Business). Se cachea en
   * memoria una sola vez por conexión — no cambia seguido.
   */
  private async ensureGiftCatalog(): Promise<void> {
    if (this.giftCatalog) return;
    try {
      const listResp = await fetch(
        `https://api.eulerstream.com/webcast/gifts?apiKey=${encodeURIComponent(
          this.env.EULERSTREAM_API_KEY
        )}`
      );
      const listJson = (await listResp.json()) as { url?: string };
      if (!listJson.url) return;

      const fileResp = await fetch(listJson.url);
      const file = (await fileResp.json()) as {
        data?: { gifts?: Array<{ id: number; name: string; diamond_count: number; combo?: boolean }> };
      };
      const gifts = file.data?.gifts ?? [];
      const map = new Map<number, { name: string; diamondCount: number; combo: boolean }>();
      for (const g of gifts) {
        if (typeof g.id === "number") {
          map.set(g.id, {
            name: g.name || "",
            diamondCount: g.diamond_count || 0,
            // Los regalos "combo" se pueden mandar en racha (ej. GG, Rose):
            // TikTok manda un mensaje inicial con repeatCount:1/repeatEnd:0
            // y luego el mensaje final con el repeatCount TOTAL real y
            // repeatEnd:1 — solo ese último cuenta. Los que NO son combo
            // (ej. "Heart Me") mandan un único mensaje con repeatEnd:0 y
            // JAMÁS un repeatEnd:1 (confirmado en producción) — para esos
            // ese único mensaje ES el envío completo.
            combo: g.combo !== false,
          });
        }
      }
      this.giftCatalog = map;
      console.log("[tiktok] catálogo de regalos cacheado:", map.size, "regalos");
    } catch (err) {
      console.error("[tiktok] no se pudo cargar el catálogo de regalos:", String(err));
    }
  }

  /** Extrae la primera URL de avatar disponible, sin importar la forma exacta del campo. */
  private extractAvatar(user: Record<string, any> | undefined): string {
    if (!user) return "";
    const pic = user.profilePicture;
    if (typeof pic === "string") return pic;
    if (Array.isArray(pic?.url) && pic.url[0]) return pic.url[0];
    if (Array.isArray(pic?.urlList) && pic.urlList[0]) return pic.urlList[0];
    if (Array.isArray(user.avatarThumb?.urlList) && user.avatarThumb.urlList[0]) {
      return user.avatarThumb.urlList[0];
    }
    return "";
  }

  private async handleTikTokMessage(raw: string) {
    let parsed: { messages?: TikTokWebcastMessage[] };
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    const messages = Array.isArray(parsed?.messages) ? parsed.messages : [];
    console.log(
      "[tiktok] recibidos",
      messages.length,
      "mensajes:",
      messages.map((m) => m.type).join(",")
    );
    for (const m of messages) {
      const meta = this.metaOf(m);
      if (meta.roomId) this.tiktokRoomId = meta.roomId;
      if (m.type === "roomInfo") {
        const info = ((m.data as any)?.roomInfo ?? m.data ?? {}) as Record<string, any>;
        const id = info.id ?? info.roomId ?? info.id_str;
        if (id && String(id) !== "0") this.tiktokRoomId = String(id);
        if (typeof info.title === "string" && info.title.trim()) this.tiktokTitle = info.title.trim();
      }
      this.tiktokLiveSeenAt = Date.now();
      if (!this.tiktokSessionAnnounced) {
        this.tiktokSessionAnnounced = true;
        this.tiktokHintUntil = 0;
        this.queueTikTokForward({
          type: "session",
          state: "live",
          roomId: this.tiktokRoomId,
          streamer: this.tiktokUsername,
          title: this.tiktokTitle,
        });
      }
      // Fin del live por aviso de TikTok (control action 3); el socket también se cierra después.
      if (m.type === "WebcastControlMessage" && Number((m.data as any)?.action) === 3) {
        this.announceEnded().catch(() => {});
        continue;
      }
      const event = this.mapTikTokEvent(m) ?? this.mapExtraEvent(m);
      if (event && event.type === "chat") this.relayChat(String(event.user || ""), String(event.text || ""));
      if (event) {
        this.queueTikTokForward({
          ...event,
          roomId: meta.roomId ?? this.tiktokRoomId,
          msgId: meta.msgId,
          userId: meta.userId,
          nickname: meta.nickname,
          at: meta.at,
          streamer: this.tiktokUsername,
        });
      }
    }
  }

  /** Ids del mensaje (Eulerstream: data.common.{msgId,roomId,createTime}; usuario en data.user). */
  private metaOf(m: TikTokWebcastMessage) {
    const data = (m?.data ?? {}) as Record<string, any>;
    const common = (data.common ?? {}) as Record<string, any>;
    const str = (value: unknown) => (value === undefined || value === null || String(value) === "" || String(value) === "0" ? null : String(value));
    return {
      roomId: str(common.roomId ?? data.roomId),
      msgId: str(common.msgId ?? data.msgId),
      at: str(common.createTime ?? data.createTime),
      userId: str(data.user?.userId ?? data.user?.id),
      nickname: typeof data.user?.nickname === "string" ? data.user.nickname : null,
    };
  }

  /** Entradas, avisos de la tienda y tipos desconocidos (estos solo los primeros de cada uno). */
  private mapExtraEvent(m: TikTokWebcastMessage): Record<string, unknown> | null {
    const type = String(m?.type ?? "");
    const data = m?.data as Record<string, any> | undefined;
    if (!type || !data) return null;
    if (type === "WebcastMemberMessage") {
      return { type: "join", user: data.user?.uniqueId || "", userAvatar: this.extractAvatar(data.user) };
    }
    if (TIKTOK_SHOP_RE.test(type)) {
      return { type: "shop", webcastType: type, user: data.user?.uniqueId || "", userAvatar: this.extractAvatar(data.user), data };
    }
    if (KNOWN_TIKTOK_TYPES.has(type)) return null;
    const seen = this.tiktokRawSeen.get(type) ?? 0;
    if (seen >= RAW_SAMPLES_PER_TYPE) return null;
    this.tiktokRawSeen.set(type, seen + 1);
    return { type: "raw", webcastType: type, data };
  }

  /**
   * Encola el reenvío a Next.js sin bloquear la lectura del socket: cada
   * llamada se ejecuta recién cuando la anterior terminó, así los writes a
   * Postgres quedan en orden estricto (uno a la vez) en vez de competir.
   */
  private queueTikTokForward(event: Record<string, unknown>) {
    this.tiktokForwardQueue = this.tiktokForwardQueue.then(() =>
      this.forwardTikTokEvent(event)
    );
  }

  // ===========================================================================
  // Comentarios de TikTok → chat de Palmstreet (extensión conectada por /relay)
  // ---------------------------------------------------------------------------
  // Prendido y velocidad salen del último estado del overlay que mandó Next.js (escena "chat"). Un comentario se
  // avisa al momento si ya pasó el freno; si no, se junta con los que lleguen y sale al cumplirse (setTimeout: la sala
  // sigue despierta mientras el socket de TikTok esté abierto). Solo a UNA conexión de la extensión.
  // ===========================================================================

  private relaySettings(): { enabled: boolean; gapMs: number } {
    try {
      const state = this.lastState ? (JSON.parse(this.lastState) as { scenes?: unknown }) : null;
      const scenes = Array.isArray(state?.scenes) ? (state!.scenes as Record<string, any>[]) : [];
      const chat = scenes.find((scene) => scene?.id === "chat" && scene?.type === "chat");
      const props = (chat?.props ?? {}) as Record<string, unknown>;
      const gap = Number(props.relayGapSec);
      return { enabled: props.relay === true, gapMs: (RELAY_SPEEDS_SEC.includes(gap) ? gap : 2) * 1000 };
    } catch {
      return { enabled: false, gapMs: 2000 };
    }
  }

  private relaySockets(): WebSocket[] {
    return this.state.getWebSockets(RELAY_TAG);
  }

  private relayChat(user: string, text: string) {
    if (!relayPasses(text) || !this.relaySockets().length) return;
    const { enabled, gapMs } = this.relaySettings();
    if (!enabled) return;
    const name = user.replace(/^@+/, "").replace(/\s+/g, " ").trim().slice(0, 30) || "tiktok";
    this.relayPending.push({ line: `@${name}: ${text.replace(/\s+/g, " ").trim()}`, at: Date.now() });
    if (this.relayPending.length > 40) this.relayPending.splice(0, this.relayPending.length - 40);
    const wait = this.relayLastSentAt + gapMs - Date.now();
    if (wait <= 0) this.relayFlush();
    else if (!this.relayTimer) this.relayTimer = setTimeout(() => this.relayFlush(), wait);
  }

  private relayFlush() {
    if (this.relayTimer) clearTimeout(this.relayTimer);
    this.relayTimer = null;
    const now = Date.now();
    const lines = this.relayPending.filter((p) => now - p.at <= RELAY_MAX_AGE_MS).map((p) => p.line);
    this.relayPending = [];
    const message = composeRelay(lines);
    if (!message) return;
    const payload = JSON.stringify({ type: "relay", id: `${now}-${(this.relaySeq += 1)}`, message });
    // La conexión más nueva primero (la pestaña que se abrió al último suele ser la buena).
    for (const ws of this.relaySockets().reverse()) {
      try {
        ws.send(payload);
        this.relayLastSentAt = now;
        return;
      } catch {
        // socket muerto: probar el siguiente
      }
    }
  }

  /** Traduce un mensaje crudo de Eulerstream a un evento normalizado, o null si se ignora. */
  private mapTikTokEvent(
    m: TikTokWebcastMessage
  ): Record<string, unknown> | null {
    const data = m?.data as Record<string, any> | undefined;
    if (!data) return null;

    switch (m.type) {
      case "WebcastChatMessage":
        return {
          type: "chat",
          user: data.user?.uniqueId || "",
          userAvatar: this.extractAvatar(data.user),
          text: data.comment || "",
        };

      case "WebcastLikeMessage": {
        const uniqueId = data.user?.uniqueId || "";
        // DEBUG temporal (quitar después de diagnosticar): log de CADA
        // WebcastLikeMessage, no solo cuando falta el usuario. Objetivo:
        // (a) confirmar si likeCount es un delta por mensaje o un
        // acumulado por usuario en la sesión — afecta si sumar likeCount
        // entre mensajes es correcto o duplica; (b) ver si un usuario que
        // deja de sumar (ej. muito.jueginho estancado en 4428 mientras el
        // total seguía subiendo) sigue mandando eventos que simplemente no
        // se procesan, o si TikTok deja de mandarlos por completo (throttle
        // anti-spam del lado de TikTok, fuera de nuestro control).
        console.log(
          "[tiktok][debug-like]",
          JSON.stringify({
            uniqueId: uniqueId || null,
            hasUser: !!data.user,
            userKeys: data.user ? Object.keys(data.user) : null,
            likeCount: data.likeCount,
            totalLikeCount: data.totalLikeCount,
          })
        );
        return {
          type: "like",
          total: Number(data.totalLikeCount) || 0,
          user: uniqueId,
          userAvatar: this.extractAvatar(data.user),
          count: Number(data.likeCount) || 0,
        };
      }

      case "WebcastSocialMessage": {
        const avatar = this.extractAvatar(data.user);
        // action "1" = follow (confirmado empíricamente). Un share no trae
        // followCount pero sí shareCount/shareType distinto de "0".
        if (String(data.action) === "1") {
          return { type: "follow", user: data.user?.uniqueId || "", userAvatar: avatar };
        }
        if (Number(data.shareCount) > 0 || String(data.shareType ?? "0") !== "0") {
          return { type: "share", user: data.user?.uniqueId || "", userAvatar: avatar };
        }
        return null;
      }

      case "WebcastGiftMessage": {
        const repeatCount = Number(data.repeatCount) || 1;
        const repeatEnd = Number(data.repeatEnd);
        const giftId = Number(data.giftId) || 0;
        const catalogEntry = this.giftCatalog?.get(giftId);
        // BUG real corregido: antes se esperaba el streak completo solo si
        // `repeatCount > 1`, pero el PRIMER mensaje de cualquier combo ya
        // llega con repeatCount:1/repeatEnd:0 (indistinguible de un regalo
        // no-combo) — ese primer mensaje pasaba el filtro y se contaba
        // solo, y LUEGO se contaba otra vez completo con el repeatCount
        // final → cada combo se pasaba de más por el valor de 1 tap extra.
        // Ahora se decide por el flag `combo` del catálogo: si el regalo
        // ES combo, se espera SIEMPRE el repeatEnd:1 (sin importar
        // repeatCount); si NO es combo (ej. "Heart Me"), se procesa el
        // único mensaje que manda (nunca llega un repeatEnd:1 para esos,
        // confirmado en producción). Sin catálogo (giftId nuevo/regional
        // que no tenemos cacheado) se asume combo=true — más seguro contra
        // doble conteo que contra perder el regalo por completo.
        const isComboGift = catalogEntry?.combo ?? true;
        if (isComboGift && repeatEnd !== 1) return null;
        const uniqueId = data.user?.uniqueId || "";
        // DEBUG temporal (quitar después de diagnosticar): log de CADA
        // regalo que pasa el filtro de combo. Objetivo: confirmar si el
        // "user" viene vacío en algunos regalos (visto en producción: 4
        // regalos reenviados con éxito — 200 OK — sin mover el tally ni un
        // diamante, solo posible si `user` llegó vacío) y si el giftId
        // siempre está en el catálogo cacheado (catalogHit) o a veces no.
        console.log(
          "[tiktok][debug-gift]",
          JSON.stringify({
            uniqueId: uniqueId || null,
            hasUser: !!data.user,
            userKeys: data.user ? Object.keys(data.user) : null,
            giftId,
            catalogHit: !!catalogEntry,
            catalogName: catalogEntry?.name ?? null,
            catalogDiamonds: catalogEntry?.diamondCount ?? null,
            isComboGift,
            repeatCount,
            repeatEnd: data.repeatEnd,
          })
        );
        return {
          type: "gift",
          user: uniqueId,
          userAvatar: this.extractAvatar(data.user),
          giftName: catalogEntry?.name || data.gift?.name || "",
          giftId: data.giftId || "",
          diamondCount: catalogEntry?.diamondCount ?? 0,
          repeatCount,
        };
      }

      case "roomInfo": {
        const viewers = Number((data as any).roomInfo?.currentViewers);
        if (!Number.isFinite(viewers)) return null;
        return { type: "viewerCount", count: viewers };
      }

      case "WebcastRoomUserSeqMessage": {
        const viewers = Number(data.total);
        if (!Number.isFinite(viewers)) return null;
        return { type: "viewerCount", count: viewers };
      }

      default:
        return null;
    }
  }

  /**
   * Reenvía un evento a Next.js con reintentos cortos: una red lenta o un
   * cold start de Vercel no debería perder el evento en silencio. No
   * reintenta indefinidamente (el orden de la cola no debe trabarse mucho
   * tiempo por un solo evento problemático).
   */
  private async forwardTikTokEvent(event: Record<string, unknown>) {
    if (
      !this.token ||
      !this.env.NEXTJS_TIKTOK_EVENT_URL ||
      !this.env.TIKTOK_EVENT_SECRET
    ) {
      console.error(
        "[tiktok] forward abortado: falta token/NEXTJS_TIKTOK_EVENT_URL/TIKTOK_EVENT_SECRET",
        { hasToken: !!this.token }
      );
      return;
    }

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const resp = await fetch(this.env.NEXTJS_TIKTOK_EVENT_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.env.TIKTOK_EVENT_SECRET}`,
          },
          body: JSON.stringify({ token: this.token, ...event }),
        });
        if (resp.ok) {
          console.log("[tiktok] forward", event.type, "->", resp.status);
          return;
        }
        console.error(
          "[tiktok] forward respondió",
          resp.status,
          `(intento ${attempt}/${maxAttempts})`,
          event.type
        );
      } catch (err) {
        console.error(
          `[tiktok] forward falló (intento ${attempt}/${maxAttempts}):`,
          String(err)
        );
      }
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
      }
    }
    console.error("[tiktok] forward ABANDONADO tras", maxAttempts, "intentos:", event.type);
  }
}
