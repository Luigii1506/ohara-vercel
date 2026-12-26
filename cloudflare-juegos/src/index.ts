/**
 * ohara-juegos — las mesas de los juegos de Ohara chan (dueño 2026-12-25). Aparte de ohara-live-worker para que un error de
 * los juegos nunca toque el overlay del stream.
 *
 * Postgres (Ohara) sabe QUIÉN juega, con qué ficha y qué se gana. La sala solo lleva la partida: cada juego es un módulo de
 * reglas (GAMES) que también usa el teléfono. La sala le avisa a Ohara cuando empieza (se usan las fichas) y cuando
 * termina (lugares), y no suelta el resultado hasta que Ohara contesta que ya lo guardó.
 *
 *   PUT  /mesa/:key          { id, game, seats: [{ k, name, avatar, color }], seed, hook }  arma la mesa o cambia lugares
 *   POST /mesa/:key/stakes   lo que se gana (Berries por lugar y premios): solo para enseñarlo
 *   POST /mesa/:key/start    empezar con los que ya entraron (mínimo del juego)
 *   POST /mesa/:key/cancel   se quita la mesa
 *   GET  /mesa/:key          quién está, en qué va                       (estas cinco: Authorization: Bearer <secreto>)
 *   GET  /mesa/:key/ws?t=…   WebSocket del jugador o de quien solo mira. t = <datos>.<HMAC>, lo firma lib/chests/room.ts
 *   GET  /lobby/ws           WebSocket público: «algo cambió, vuelve a preguntar» (sin datos)
 *   POST /lobby              Ohara avisa que algo cambió (Bearer)
 *
 * Mensajes: teléfono → { t: "m", d } jugada · { t: "p", c } reloj.   Sala → { t: "s", … } todo lo que se ve · { t: "p", c, s }.
 */
import * as dice from "../../public/juegos/dice/dice-reglas.js";

export interface Env {
  MESA: DurableObjectNamespace;
  LOBBY: DurableObjectNamespace;
  LIVE_BROADCAST_SECRET: string;
}

type Place = { seat: number; place: number; score: number };
/** Lo que cumple cada juego. `state` es JSON puro: si la sala se reinicia, sigue donde iba. */
interface Rules {
  MIN: number;
  MAX: number;
  create(count: number, seed: number, now: number): any;
  wakeAt(state: any): number | null;
  move(state: any, seat: number, data: any, now: number): boolean;
  advance(state: any, now: number): void;
  view(state: any): unknown;
  places(state: any): Place[] | null;
}
const GAMES: Record<string, Rules> = { dice: dice as unknown as Rules };

type Seat = { k: string; name: string; avatar: string | null; color: number };
type Status = "waiting" | "starting" | "playing" | "done" | "cancelled";
type Room = {
  /** Lo que se gana, tal cual lo mandó Ohara; la sala no lo usa. */
  stakes: unknown;
  id: number;
  game: string;
  seats: Seat[];
  seed: number;
  hook: string;
  status: Status;
  places: Place[] | null;
  /** Ohara ya guardó el resultado. */
  saved: boolean;
  tries: number;
  error: string | null;
};
type Who = { k: string };

const MAX_SOCKETS = 60;
const RETRY_MS = 3000;
const FORGET_MS = 2 * 3600_000;

const json = (body: unknown, status = 200) => Response.json(body, { status });
const sameText = (a: string, b: string) => {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % Math.max(1, b.length));
  return diff === 0;
};

async function readToken(token: string, secret: string): Promise<{ r: string; k: string; e: number } | null> {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`mesa:${body}`)));
  const hex = Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
  if (!sameText(hex, sig)) return null;
  try {
    const data = JSON.parse(atob(body.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof data.e === "number" && data.e > Date.now() ? data : null;
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const [area, key, action] = url.pathname.split("/").filter(Boolean);
    const isSocket = request.headers.get("Upgrade") === "websocket";
    const trusted = Boolean(env.LIVE_BROADCAST_SECRET) && sameText(request.headers.get("Authorization") ?? "", `Bearer ${env.LIVE_BROADCAST_SECRET}`);
    if (area === "health") return new Response("OK");
    if (area === "lobby" && (key === "ws" ? isSocket : trusted && request.method === "POST")) return env.LOBBY.get(env.LOBBY.idFromName("lobby")).fetch(request);
    if (area === "mesa" && key) {
      const stub = env.MESA.get(env.MESA.idFromName(key));
      if (action === "ws" && isSocket) {
        const token = await readToken(url.searchParams.get("t") ?? "", env.LIVE_BROADCAST_SECRET);
        if (!token || token.r !== key) return new Response("Forbidden", { status: 403 });
        const headers = new Headers(request.headers);
        headers.set("x-seat", token.k);
        return stub.fetch(new Request(request.url, { headers }));
      }
      return trusted ? stub.fetch(request) : new Response("Forbidden", { status: 403 });
    }
    return new Response("Not found", { status: 404 });
  },
};

/** Un canal público sin datos: quien lo oye le vuelve a preguntar a Ohara. */
export class Lobby {
  constructor(private ctx: DurableObjectState) {}
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") === "websocket") {
      if (this.ctx.getWebSockets().length > 2000) return new Response("Full", { status: 503 });
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send("changed");
      } catch {
        // Se fue.
      }
    }
    return json({ ok: true });
  }
  webSocketMessage() {}
  webSocketClose(ws: WebSocket) {
    ws.close();
  }
}

export class Mesa {
  private room: Room | null = null;
  private state: any = null;
  private pace = new WeakMap<WebSocket, { at: number; n: number }>();

  constructor(private ctx: DurableObjectState, private env: Env) {
    ctx.blockConcurrencyWhile(async () => {
      this.room = (await ctx.storage.get<Room>("room")) ?? null;
      this.state = (await ctx.storage.get("state")) ?? null;
    });
  }

  private get rules() {
    return GAMES[this.room!.game];
  }
  private keyOf = (ws: WebSocket) => ((ws.deserializeAttachment() as Who | null)?.k ?? "");
  private seatOf = (ws: WebSocket) => {
    const k = this.keyOf(ws);
    return k ? (this.room?.seats.findIndex((s) => s.k === k) ?? -1) : -1;
  };
  private here(except?: WebSocket) {
    const keys = new Set(this.ctx.getWebSockets().filter((ws) => ws !== except && ws.readyState === WebSocket.OPEN).map(this.keyOf));
    return this.room!.seats.map((s) => keys.has(s.k));
  }
  private save = () => this.ctx.storage.put({ room: this.room, state: this.state });

  private summary(except?: WebSocket) {
    const room = this.room!;
    const here = this.here(except);
    return {
      status: room.status,
      game: room.game,
      error: room.error,
      seats: room.seats.map(({ k, ...seat }, i) => ({ ...seat, here: here[i] })),
      view: this.state ? this.rules.view(this.state) : null,
      places: room.places,
      stakes: room.stakes,
    };
  }
  private tellAll(except?: WebSocket) {
    if (!this.room) return;
    const all = this.summary(except);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      try {
        ws.send(JSON.stringify({ t: "s", now: Date.now(), me: this.seatOf(ws), ...all }));
      } catch {
        // Se fue.
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const action = new URL(request.url).pathname.split("/").filter(Boolean)[2];
    if (action === "ws") return this.join(request);
    if (request.method === "PUT") return this.setup(await request.json());
    if (!this.room) return json({ error: "Esa mesa no existe." }, 404);
    if (action === "stakes") {
      this.room.stakes = await request.json();
      await this.save();
      this.tellAll();
      return json({ ok: true });
    }
    if (action === "start") return this.start(true);
    if (action === "cancel") {
      if (this.room.status === "playing" || this.room.status === "starting") return json({ error: "La partida ya empezó." }, 409);
      if (this.room.status === "waiting") {
        this.room.status = "cancelled";
        await this.save();
        await this.ctx.storage.setAlarm(Date.now() + FORGET_MS);
        this.tellAll();
      }
      return json({ ok: true });
    }
    return json(this.summary());
  }

  /** Arma la mesa o le cambia lugares, solo antes de empezar. */
  private async setup(body: any): Promise<Response> {
    const rules = GAMES[body?.game];
    if (!rules || !Array.isArray(body.seats) || body.seats.length < rules.MIN || body.seats.length > rules.MAX) return json({ error: "Mesa inválida." }, 400);
    if (this.room && this.room.status !== "waiting") return json({ error: "La partida ya empezó." }, 409);
    this.room = { id: body.id, game: body.game, seats: body.seats, seed: body.seed >>> 0, hook: body.hook, stakes: body.stakes ?? null, status: "waiting", places: null, saved: false, tries: 0, error: null };
    await this.save();
    await this.ctx.storage.setAlarm(Date.now() + FORGET_MS);
    this.tellAll();
    return this.start(false);
  }

  private async join(request: Request): Promise<Response> {
    if (!this.room) return new Response("Not found", { status: 404 });
    const k = request.headers.get("x-seat") ?? "";
    const sockets = this.ctx.getWebSockets();
    if (sockets.length >= MAX_SOCKETS) return new Response("Full", { status: 503 });
    // El mismo jugador en otra pestaña o teléfono: manda la nueva.
    if (k) for (const ws of sockets) if (this.keyOf(ws) === k) ws.close(4001, "moved");
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ k } satisfies Who);
    this.tellAll();
    await this.start(false);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /** Empieza sola con la mesa llena y todos presentes; el dueño puede empezar con los que haya. */
  private async start(force: boolean): Promise<Response> {
    const room = this.room!;
    if (room.status !== "waiting") return json(force ? { error: "La partida ya empezó." } : { ok: true }, force ? 409 : 200);
    const here = this.here();
    const present = room.seats.filter((_, i) => here[i]);
    if (!force && (present.length < room.seats.length || present.length < this.rules.MAX)) return json({ ok: true });
    if (present.length < this.rules.MIN) return json({ error: `Faltan jugadores: se necesitan ${this.rules.MIN}.` }, 409);
    room.seats = present;
    room.status = "starting";
    room.error = null;
    room.tries = 0;
    await this.save();
    this.tellAll();
    await this.begin();
    return room.error ? json({ error: room.error }, 409) : json({ ok: true });
  }

  /** Ohara usa las fichas. Repetir el aviso no hace nada dos veces. */
  private async begin() {
    const room = this.room!;
    await this.ctx.storage.setAlarm(Date.now() + RETRY_MS * 2);
    const answer = await this.callHome({ op: "begin", id: room.id, seats: room.seats.map((s) => s.k) });
    if (room.status !== "starting") return;
    if (answer.ok) {
      room.status = "playing";
      this.state = this.rules.create(room.seats.length, room.seed, Date.now());
      await this.save();
      await this.schedule();
    } else if (answer.final || ++room.tries >= 4) {
      room.status = "waiting";
      room.error = answer.error ?? "No se pudo empezar. Intenta otra vez.";
      await this.save();
      await this.ctx.storage.setAlarm(Date.now() + FORGET_MS);
    }
    this.tellAll();
  }

  private async callHome(body: unknown): Promise<{ ok: boolean; final?: boolean; error?: string }> {
    try {
      const res = await fetch(this.room!.hook, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.env.LIVE_BROADCAST_SECRET}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: res.ok, final: res.status === 409, error: data.error };
    } catch {
      return { ok: false };
    }
  }

  private async schedule() {
    const at = this.state ? this.rules.wakeAt(this.state) : null;
    if (at !== null) await this.ctx.storage.setAlarm(Math.max(at, Date.now() + 1));
  }

  async alarm() {
    const room = this.room;
    if (!room) return;
    if (room.status === "starting") return this.begin();
    if (room.status === "playing") {
      const now = Date.now();
      for (let i = 0; i < 50; i++) {
        const at = this.rules.wakeAt(this.state);
        if (at === null || at > now) break;
        this.rules.advance(this.state, now);
      }
      room.places = this.rules.places(this.state);
      if (room.places) room.status = "done";
      await this.save();
      this.tellAll();
      if (room.status !== "done") return this.schedule();
    }
    if (room.status === "done" && !room.saved) {
      const answer = await this.callHome({ op: "finish", id: room.id, seats: room.seats.map((s) => s.k), places: room.places });
      room.saved = answer.ok || answer.final === true;
      room.tries += 1;
      await this.save();
      // Ohara caído: se insiste cada vez más espaciado; el resultado sigue guardado aquí.
      return this.ctx.storage.setAlarm(Date.now() + (room.saved ? FORGET_MS : Math.min(300_000, RETRY_MS * 2 ** Math.min(7, room.tries))));
    }
    // Ya nadie la usa.
    for (const ws of this.ctx.getWebSockets()) ws.close(1000, "closed");
    this.room = this.state = null;
    await this.ctx.storage.deleteAll();
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== "string" || raw.length > 500) return;
    const now = Date.now();
    // Nadie toca 40 veces por segundo.
    const pace = this.pace.get(ws);
    if (!pace || now - pace.at > 1000) this.pace.set(ws, { at: now, n: 1 });
    else if (++pace.n > 40) return;
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg?.t === "p") return ws.send(JSON.stringify({ t: "p", c: msg.c, s: now }));
    if (msg?.t !== "m" || this.room?.status !== "playing") return;
    const seat = this.seatOf(ws);
    if (seat < 0 || !this.rules.move(this.state, seat, msg.d, now)) return;
    this.tellAll();
    await this.schedule();
  }

  webSocketClose(ws: WebSocket) {
    ws.close();
    this.tellAll(ws);
  }
  webSocketError(ws: WebSocket) {
    this.tellAll(ws);
  }
}
