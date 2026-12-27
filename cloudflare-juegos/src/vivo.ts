/**
 * El live dentro de los juegos (dueño 2026-12-26: «que no se sientan incomunicados… que puedan leer comentarios y escuchar el stream»):
 * quien está en /juegos o jugando lee el chat (Palmstreet y TikTok) y oye la voz de Ohara. Solo se lee y se oye: de aquí nadie escribe.
 *
 *   GET  /vivo/ws        WebSocket público. Con ?t=<llave> es Studio, que pone la voz (la firma lib/chests/room.ts)
 *   POST /vivo/chat      { items: [{ user, avatar, text, platform }] } comentarios nuevos (Bearer)
 *   POST /vivo/fin       se acabó el live: se corta la voz y se limpia el chat (Bearer)
 *
 * La voz viaja por WebRTC con el SFU de Cloudflare Realtime: Studio la sube UNA vez y Cloudflare la reparte. Aquí solo se pasan los saludos
 * (SDP), para que la llave del SFU nunca llegue a un navegador. Sin REALTIME_APP_ID y REALTIME_APP_SECRET hay chat, pero no voz.
 *
 * Teléfono → { t: "oir" } · { t: "resp", sdp } · { t: "callo" } · { t: "sigo" }.   Studio → { t: "pub", sdp, mid } · { t: "aire" } · { t: "habla", on }.
 * Sala → { t: "hola", chat, voz, habla } · { t: "c", items } · { t: "v", voz } · { t: "h", on } · { t: "of", sdp } · { t: "oyes" } ·
 *        { t: "pub", sdp } · { t: "no", error } · a Studio, { t: "n", oyen, leen }.   «p» → «p» = sigo aquí.
 */
export interface VivoEnv {
  REALTIME_APP_ID?: string;
  REALTIME_APP_SECRET?: string;
  /** Solo para probar aquí con un SFU de mentiras. */
  REALTIME_API?: string;
}

type Comment = { id: string; user: string; avatar: string; text: string; platform: string; at: number };
/** `s` = su sesión en el SFU. `pub` = Studio; `on` = su voz ya está al aire. */
type Who = { pub?: true; s?: string; on?: boolean; habla?: boolean; oye?: boolean };
type Sdp = { type: string; sdp: string };

const TRACK = "voz";
const KEEP = 40;
const OLD_MS = 45 * 60_000;
const MAX_SOCKETS = 3000;
const MAX_LISTENERS = 800;

export class EnVivo {
  private chat: Comment[] = [];
  private pace = new WeakMap<WebSocket, { at: number; n: number }>();

  constructor(private ctx: DurableObjectState, private env: VivoEnv) {
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("p", "p"));
    ctx.blockConcurrencyWhile(async () => {
      this.chat = (await ctx.storage.get<Comment[]>("chat")) ?? [];
    });
  }

  private who = (ws: WebSocket) => (ws.deserializeAttachment() as Who | null) ?? {};
  private set = (ws: WebSocket, patch: Partial<Who>) => ws.serializeAttachment({ ...this.who(ws), ...patch } satisfies Who);
  private open = () => this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN);
  /** Studio con la voz al aire. */
  private onAir = (except?: WebSocket) => this.open().find((ws) => ws !== except && this.who(ws).pub && this.who(ws).on);
  private send(ws: WebSocket, body: unknown) {
    try {
      ws.send(JSON.stringify(body));
    } catch {
      // Se fue.
    }
  }
  private tellAll(body: unknown) {
    for (const ws of this.open()) if (!this.who(ws).pub) this.send(ws, body);
  }
  private tellCount(except?: WebSocket) {
    const all = this.open().filter((ws) => ws !== except);
    const people = all.filter((ws) => !this.who(ws).pub);
    const count = { t: "n", oyen: people.filter((ws) => this.who(ws).oye).length, leen: people.length };
    for (const ws of all) if (this.who(ws).pub) this.send(ws, count);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const action = url.pathname.split("/").filter(Boolean)[1];
    if (action === "ws") return this.join(request.headers.get("x-pub") === "1");
    if (action === "chat") {
      const body = (await request.json().catch(() => null)) as { items?: Partial<Comment>[] } | null;
      const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
      const items = (body?.items ?? [])
        .slice(0, 60)
        .map((c) => ({ id: crypto.randomUUID().slice(0, 8), user: text(c.user, 60), avatar: text(c.avatar, 600), text: text(c.text, 300), platform: c.platform === "tiktok" ? "tiktok" : "palmstreet", at: Date.now() }))
        .filter((c) => c.user && c.text);
      if (items.length) {
        this.chat = [...this.chat, ...items].slice(-KEEP);
        await this.ctx.storage.put("chat", this.chat);
        this.tellAll({ t: "c", items });
      }
      return Response.json({ ok: true });
    }
    if (action === "fin") {
      this.chat = [];
      await this.ctx.storage.delete("chat");
      for (const ws of this.open()) if (this.who(ws).pub) ws.close(4002, "ended");
      this.tellAll({ t: "v", voz: null });
      return Response.json({ ok: true });
    }
    return new Response("Not found", { status: 404 });
  }

  private join(pub: boolean): Response {
    if (!pub && this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response("Full", { status: 503 });
    // La voz se pone desde UN lugar: manda la pestaña de Studio más nueva.
    if (pub) for (const ws of this.open()) if (this.who(ws).pub) ws.close(4001, "moved");
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment((pub ? { pub: true } : {}) satisfies Who);
    const air = pub ? undefined : this.onAir();
    if (!pub) this.send(pair[1], { t: "hola", chat: this.chat.filter((c) => Date.now() - c.at < OLD_MS), voz: air ? this.who(air).s : null, habla: Boolean(air && this.who(air).habla) });
    this.tellCount();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  private async sfu(path: string, method: "POST" | "PUT", body?: unknown): Promise<any> {
    const { REALTIME_APP_ID: id, REALTIME_APP_SECRET: secret } = this.env;
    if (!id || !secret) throw new Error("sin-llaves");
    const res = await fetch(`${this.env.REALTIME_API || "https://rtc.live.cloudflare.com/v1"}/apps/${id}/sessions/${path}`, {
      method,
      headers: { Authorization: `Bearer ${secret}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json().catch(() => ({}))) as any;
    const bad = data.errorCode || data.tracks?.[0]?.errorCode;
    if (!res.ok || bad) {
      console.error("[vivo] sfu", path.replace(/^[^/]{12,}/, "…"), res.status, bad ?? "");
      throw new Error(res.status === 401 || res.status === 403 ? "llaves-mal" : "sfu");
    }
    return data;
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== "string" || raw.length > 40_000) return;
    // Nadie necesita más de 20 mensajes cada 10 segundos (Studio avisa cada vez que habla).
    const now = Date.now(), pace = this.pace.get(ws);
    if (!pace || now - pace.at > 10_000) this.pace.set(ws, { at: now, n: 1 });
    else if (++pace.n > 20) return;
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    const me = this.who(ws);
    try {
      if (me.pub) await this.studio(ws, msg);
      else await this.listener(ws, me, msg);
    } catch (error) {
      this.send(ws, { t: "no", error: (error as Error).message });
    }
  }

  private async studio(ws: WebSocket, msg: any) {
    if (msg.t === "pub") {
      const { sessionId } = await this.sfu("new", "POST");
      const answer = await this.sfu(`${sessionId}/tracks/new`, "POST", { sessionDescription: { type: "offer", sdp: String(msg.sdp) }, tracks: [{ location: "local", mid: String(msg.mid), trackName: TRACK }] });
      this.set(ws, { s: sessionId, on: false });
      return this.send(ws, { t: "pub", sdp: (answer.sessionDescription as Sdp).sdp });
    }
    const { s } = this.who(ws);
    if (msg.t === "aire" && s) {
      this.set(ws, { on: true });
      return this.tellAll({ t: "v", voz: s });
    }
    if (msg.t === "habla") {
      this.set(ws, { habla: msg.on === true });
      if (this.who(ws).on) this.tellAll({ t: "h", on: msg.on === true });
    }
  }

  private async listener(ws: WebSocket, me: Who, msg: any) {
    if (msg.t === "oir") {
      const air = this.onAir();
      if (!air) return this.send(ws, { t: "v", voz: null });
      if (!me.oye && this.open().filter((other) => this.who(other).oye).length >= MAX_LISTENERS) throw new Error("lleno");
      const { sessionId } = await this.sfu("new", "POST");
      const offer = await this.sfu(`${sessionId}/tracks/new`, "POST", { tracks: [{ location: "remote", sessionId: this.who(air).s, trackName: TRACK }] });
      this.set(ws, { s: sessionId, oye: false });
      return this.send(ws, { t: "of", sdp: (offer.sessionDescription as Sdp).sdp });
    }
    if (msg.t === "resp" && me.s) {
      await this.sfu(`${me.s}/renegotiate`, "PUT", { sessionDescription: { type: "answer", sdp: String(msg.sdp) } });
      this.set(ws, { oye: true });
      this.send(ws, { t: "oyes" });
      return this.tellCount();
    }
    // «sigo» = se le cayó este canal, pero la voz le siguió sonando.
    if (msg.t === "callo" || msg.t === "sigo") {
      this.set(ws, { s: undefined, oye: msg.t === "sigo" });
      this.tellCount();
    }
  }

  private left(ws: WebSocket) {
    if (this.who(ws).pub && this.who(ws).on && !this.onAir(ws)) this.tellAll({ t: "v", voz: null });
    this.tellCount(ws);
  }
  webSocketClose(ws: WebSocket) {
    ws.close();
    this.left(ws);
  }
  webSocketError(ws: WebSocket) {
    this.left(ws);
  }
}
