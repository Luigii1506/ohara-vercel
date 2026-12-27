/**
 * ohara-juegos — las mesas de los juegos de Ohara chan (dueño 2026-12-25). Aparte de ohara-live-worker para que un error de
 * los juegos nunca toque el overlay del stream.
 *
 * Postgres (Ohara) sabe QUIÉN juega, con qué ficha y qué se gana. La sala solo lleva la partida: cada juego es un módulo de
 * reglas (GAMES) que también usa el teléfono. La sala le avisa a Ohara cuando empieza (se usan las fichas) y cuando
 * termina (lugares), y no suelta el resultado hasta que Ohara contesta que ya lo guardó.
 *
 *   PUT  /mesa/:key          { id, game, seats: [{ k, name, avatar, color }], seed, hook, options, auto }  arma la mesa o cambia lugares
 *   POST /mesa/:key/stakes   lo que se gana (Berries por lugar y premios): solo para enseñarlo
 *   POST /mesa/:key/start    { options, auto } empezar con los que ya entraron (mínimo del juego); el dueño manda cuándo, salvo `auto`
 *   POST /mesa/:key/pause    todo se queda quieto · /resume sigue (cuenta 3, 2, 1)
 *   POST /mesa/:key/end      se termina a medias, sin ganador (Ohara regresa las fichas)
 *   POST /mesa/:key/free     { k } suelta un lugar: sale el teléfono que lo tenía y entra el primero que abra el link
 *   POST /mesa/:key/cancel   se quita una mesa que no ha empezado
 *   GET  /mesa/:key          quién está, en qué va                       (todas estas: Authorization: Bearer <secreto>)
 *   GET  /mesa/:key/ws?t=…   WebSocket del jugador o de quien solo mira. t = <datos>.<HMAC>, lo firma lib/chests/room.ts;
 *                            d = qué teléfono es. Ya jugando, el lugar es del teléfono que entró: otro recibe el cierre 4003. Mientras se
 *                            espera, otro entra si el de antes ya no está
 *   GET  /lobby/ws           WebSocket público: «algo cambió, vuelve a preguntar» (sin datos)
 *   POST /lobby              Ohara avisa que algo cambió (Bearer)
 *
 * Mensajes: teléfono → { t: "m", d } jugada · { t: "p", c } reloj.   Sala → { t: "s", … } todo lo que se ve · { t: "p", c, s }.
 */
import * as dice from "../../public/juegos/dice/dice-reglas.js";
import * as lluvia from "../../public/juegos/lluvia/lluvia-reglas.js";
import * as haki from "../../public/juegos/haki/haki-reglas.js";
import * as domino from "../../public/juegos/domino/domino-reglas.js";
import * as cuerda from "../../public/juegos/cuerda/cuerda-reglas.js";
import { conSacrificio } from "../../public/juegos/motor/sacrificio-reglas.js";

export interface Env {
  MESA: DurableObjectNamespace;
  LOBBY: DurableObjectNamespace;
  JUEGOS_SECRET: string;
}

type Place = { seat: number; place: number; score: number };
/** Lo que cumple cada juego. `state` es JSON puro: si la sala se reinicia, sigue donde iba. */
interface Rules {
  MIN: number;
  MAX: number;
  create(count: number, seed: number, now: number, options?: unknown): any;
  wakeAt(state: any): number | null;
  move(state: any, seat: number, data: any, now: number): boolean;
  advance(state: any, now: number): void;
  resume(state: any, now: number, pausedAt: number): void;
  view(state: any): unknown;
  places(state: any): Place[] | null;
}
/** Todos con el sacrificio encima (motor/sacrificio-reglas.js): lo mismo que hace cada teléfono. */
const mesa = (game: unknown) => conSacrificio(game) as unknown as Rules;
const GAMES: Record<string, Rules> = { dice: mesa(dice), lluvia: mesa(lluvia), haki: mesa(haki), domino: mesa(domino), cuerda: mesa(cuerda) };

type Seat = { k: string; name: string; avatar: string | null; color: number };
type Status = "waiting" | "starting" | "playing" | "done" | "cancelled";
type Room = {
  /** Lo que se gana, tal cual lo mandó Ohara; la sala no lo usa. */
  stakes: unknown;
  /** Dificultad, corazones…: solo lo entiende el juego. */
  options?: unknown;
  /** Empieza sola cuando ya entraron todos. */
  auto?: boolean;
  /** En pausa desde esta hora: los relojes de todos se quedan ahí. */
  pausedAt?: number | null;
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
  /** Qué teléfono tiene cada lugar (llave del lugar → teléfono). Nunca sale de aquí. */
  locks?: Record<string, string>;
};
/** `at` = la última vez que dijo que sigue ahí (manda su reloj cada 8 s mientras se ve). */
type Who = { k: string; at?: number };

const MAX_SOCKETS = 60;
const RETRY_MS = 3000;
/** Sin dar señales este rato = ya no lo está viendo, aunque la conexión parezca abierta. */
const AWAY_MS = 20_000;
const FORGET_MS = 2 * 3600_000;

const json = (body: unknown, status = 200) => Response.json(body, { status });
const sameText = (a: string, b: string) => {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % Math.max(1, b.length));
  return diff === 0;
};

async function readToken(token: string, secret: string): Promise<{ r: string; k: string; e: number; o?: number } | null> {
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
    const trusted = Boolean(env.JUEGOS_SECRET) && sameText(request.headers.get("Authorization") ?? "", `Bearer ${env.JUEGOS_SECRET}`);
    if (area === "health") return new Response("OK");
    if (area === "lobby" && (key === "ws" ? isSocket : trusted && request.method === "POST")) return env.LOBBY.get(env.LOBBY.idFromName("lobby")).fetch(request);
    if (area === "mesa" && key) {
      const stub = env.MESA.get(env.MESA.idFromName(key));
      if (action === "ws" && isSocket) {
        const token = await readToken(url.searchParams.get("t") ?? "", env.JUEGOS_SECRET);
        if (!token || token.r !== key) return new Response("Forbidden", { status: 403 });
        const headers = new Headers(request.headers);
        headers.set("x-seat", token.k);
        // `o` = lo pidió con su cuenta: puede pasarse a otro de sus teléfonos.
        headers.set("x-own", token.o ? "1" : "");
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
      seats: room.seats.map(({ k, ...seat }, i) => ({ ...seat, here: here[i], taken: Boolean(room.locks?.[k]) })),
      view: this.state ? this.rules.view(this.state) : null,
      places: room.places,
      stakes: room.stakes,
      auto: room.auto === true,
      pausedAt: room.pausedAt ?? null,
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
    const body: any = request.method === "GET" ? null : await request.json().catch(() => null);
    if (request.method === "PUT") return this.setup(body);
    if (!this.room) return json({ error: "Esa mesa no existe." }, 404);
    if (action === "stakes") {
      this.room.stakes = body;
      await this.save();
      this.tellAll();
      return json({ ok: true });
    }
    if (action === "free") {
      const k = String(body?.k ?? "");
      if (this.room.locks) delete this.room.locks[k];
      await this.save();
      if (k) for (const ws of this.ctx.getWebSockets()) if (this.keyOf(ws) === k) ws.close(4004, "freed");
      this.tellAll();
      return json({ ok: true });
    }
    if (action === "start") return this.start(true, body);
    if (action === "pause" || action === "resume") return this.pause(action === "pause");
    if (action === "end") {
      if (this.room.status !== "playing") return json({ error: "Esa partida no está en juego." }, 409);
      await this.end();
      return json({ ok: true });
    }
    if (action === "options") {
      // Lo que se eligió en Studio mientras esperan; una partida que ya empezó sigue con lo suyo.
      if (this.room.status === "waiting") {
        this.room.options = body?.options;
        this.room.auto = body?.auto === true;
        await this.save();
        this.tellAll();
        await this.start(false);
      }
      return json({ ok: true });
    }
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
    const locks = Object.fromEntries(Object.entries(this.room?.locks ?? {}).filter(([k]) => body.seats.some((s: Seat) => s.k === k)));
    this.room = { locks, id: body.id, game: body.game, seats: body.seats, seed: body.seed >>> 0, hook: body.hook, stakes: body.stakes ?? null, options: body.options, auto: body.auto === true, status: "waiting", places: null, saved: false, tries: 0, error: null };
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
    // Un link, un teléfono (dueño 2026-12-26): ya jugando, el lugar es del que entró, también si se le va el internet; otro solo entra si
    // el dueño lo libera en Studio o si es la misma persona con su cuenta. Antes de empezar, salirse y entrar desde otro navegador no da
    // error (mismo día: «si se salen puedan entrar»): basta que en el de antes ya no esté abierto.
    const phone = (new URL(request.url).searchParams.get("d") ?? "").slice(0, 40);
    const holder = k ? this.room.locks?.[k] : undefined;
    const inUse = sockets.some((ws) => this.keyOf(ws) === k && ws.readyState === WebSocket.OPEN && Date.now() - ((ws.deserializeAttachment() as Who).at ?? 0) < AWAY_MS);
    if (holder && holder !== phone && !request.headers.get("x-own") && (this.room.status !== "waiting" || inUse)) {
      const no = new WebSocketPair();
      no[1].accept();
      no[1].close(4003, "taken");
      return new Response(null, { status: 101, webSocket: no[0] });
    }
    if (k && phone && holder !== phone) {
      this.room.locks = { ...this.room.locks, [k]: phone };
      await this.save();
    }
    // El mismo teléfono en otra pestaña (o su cuenta en otro teléfono): manda la nueva.
    if (k) for (const ws of sockets) if (this.keyOf(ws) === k) ws.close(4001, "moved");
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ k, at: Date.now() } satisfies Who);
    this.tellAll();
    await this.start(false);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /** La empieza el dueño con los que ya entraron. Sola, únicamente si así lo pidió (`auto`) y ya están todos. */
  private async start(force: boolean, body?: any): Promise<Response> {
    const room = this.room!;
    if (room.status !== "waiting") return json(force ? { error: "La partida ya empezó." } : { ok: true }, force ? 409 : 200);
    const here = this.here();
    const present = room.seats.filter((_, i) => here[i]);
    if (!force && (!room.auto || present.length < room.seats.length)) return json({ ok: true });
    if (present.length < this.rules.MIN) return json({ error: `Faltan jugadores: se necesitan ${this.rules.MIN}.` }, 409);
    if (body?.options) room.options = body.options;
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
      this.state = this.rules.create(room.seats.length, room.seed, Date.now(), room.options);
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

  private async pause(stop: boolean): Promise<Response> {
    const room = this.room!;
    if (room.status !== "playing") return json({ error: "Esa partida no está en juego." }, 409);
    if (stop === Boolean(room.pausedAt)) return json({ ok: true });
    const now = Date.now();
    if (stop) {
      room.pausedAt = now;
      await this.ctx.storage.setAlarm(now + FORGET_MS);
    } else {
      this.rules.resume(this.state, now, room.pausedAt!);
      room.pausedAt = null;
    }
    await this.save();
    if (!stop) await this.schedule();
    this.tellAll();
    return json({ ok: true });
  }

  private async end() {
    this.room!.status = "cancelled";
    await this.save();
    await this.ctx.storage.setAlarm(Date.now() + FORGET_MS);
    this.tellAll();
  }

  private async callHome(body: unknown): Promise<{ ok: boolean; final?: boolean; error?: string }> {
    try {
      const res = await fetch(this.room!.hook, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.env.JUEGOS_SECRET}` },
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
    if (room.status === "playing" && room.pausedAt) return this.end(); // pausa olvidada: Ohara regresa las fichas al verla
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
    if (msg?.t === "p") {
      if (this.room?.status === "waiting") ws.serializeAttachment({ k: this.keyOf(ws), at: now } satisfies Who);
      return ws.send(JSON.stringify({ t: "p", c: msg.c, s: now }));
    }
    if (msg?.t !== "m" || this.room?.status !== "playing" || this.room.pausedAt) return;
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
