import { createHmac } from "node:crypto";
import { ChestError } from "@/lib/chests/errors";
import { siteUrl } from "@/lib/lists/checkout";
import { passesChatFilter, type ChatPlatform } from "@/lib/live-overlay/unifiedChat";
import type { IncomingChat } from "@/lib/live-overlay/unifiedChatServer";

/**
 * Hablar con las salas de los juegos de mesa (cloudflare-juegos/, dueño 2026-12-25). `JUEGOS_URL` = la dirección de ese worker;
 * comparten JUEGOS_SECRET. Sin eso configurado no hay mesas y lo demás sigue igual.
 */

const config = () => {
  const base = (process.env.JUEGOS_URL || "").replace(/\/+$/, "");
  const secret = process.env.JUEGOS_SECRET;
  return /^https?:\/\//.test(base) && secret ? { base, secret } : null;
};
export const roomsReady = () => config() !== null;
/** Para el navegador: ws(s)://… (la dirección no es secreta). */
export const roomsSocketUrl = () => config()?.base.replace(/^http/, "ws") ?? null;
/** ¿Esta petición viene de la sala? */
export const isFromRoom = (authorization: string | null) => {
  const c = config();
  return Boolean(c) && authorization === `Bearer ${c!.secret}`;
};

const TOKEN_MS = 12 * 60 * 60_000;
/** Para `eye`: ve las cartas de todos (póker y ocho loco en OBS). Lo mismo que TODAS en cloudflare-juegos/src/index.ts y en poker-reglas.js / ocho-reglas.js. */
export const SEES_ALL = -2;
/** La llave de un jugador (`k` = su lugar) o de quien solo mira (`k` vacío). `own` = la pidió con su cuenta: puede cambiar de teléfono solo. `eye` = quien mira (OBS) ve lo mismo que la persona de ese color. */
export function roomToken(key: string, k = "", { own = false, test = false, eye = -1 } = {}, now = Date.now()) {
  const c = config();
  if (!c) return "";
  const body = Buffer.from(JSON.stringify({ r: key, k, e: now + TOKEN_MS, ...(own ? { o: 1 } : {}), ...(test ? { p: 1 } : {}), ...(eye >= 0 || eye === SEES_ALL ? { c: eye } : {}) })).toString("base64url");
  return `${body}.${createHmac("sha256", c.secret).update(`mesa:${body}`).digest("hex")}`;
}

/** La llave con la que Studio pone la voz del dueño en los juegos (cloudflare-juegos/src/vivo.ts). Dura poco: se pide al conectar. */
export function voiceToken(now = Date.now()) {
  const c = config();
  if (!c) return "";
  const body = Buffer.from(JSON.stringify({ e: now + 5 * 60_000 })).toString("base64url");
  return `${body}.${createHmac("sha256", c.secret).update(`vivo:${body}`).digest("hex")}`;
}

export type RoomSeat = { k: string; name: string; avatar: string | null; color: number; /** Su traje propio (lib/chests/trajes.ts); los juegos lo dibujan. */ traje?: string };
export type RoomPlace = { seat: number; place: number; score: number; /** Había entrado a la sala, pero no estuvo en la partida. */ out?: boolean };
export type RoomState = {
  status: "waiting" | "starting" | "playing" | "done" | "cancelled";
  error: string | null;
  seats: { name: string; here: boolean; /** Ya entró alguna vez: aunque se salga, su lugar lo espera. */ taken?: boolean }[];
  /** Las llaves de los lugares que tiene la sala. */
  keys?: string[];
  places: RoomPlace[] | null;
  pausedAt: number | null;
  /** Lo que se ve de la partida; cada juego trae lo suyo. */
  view: { level?: number; heat?: number; vidas?: number; players?: { lives?: number }[] } | null;
};
/** Cómo se juega (lo entiende el juego) y si empieza sola al estar todos. */
export type RoomRules = { options: unknown; auto: boolean };

async function call(path: string, init: { method: string; body?: unknown }, timeout = 6000) {
  const c = config();
  if (!c) throw new ChestError("Faltan conectar las mesas (JUEGOS_URL).");
  const res = await fetch(`${c.base}${path}`, {
    method: init.method,
    headers: { Authorization: `Bearer ${c.secret}`, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(timeout),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  return { ok: res.ok, status: res.status, json };
}

async function must(path: string, init: { method: string; body?: unknown }, timeout?: number) {
  const res = await call(path, init, timeout).catch((error) => {
    if (error instanceof ChestError) throw error;
    console.error("[juegos] sala", error);
    throw new ChestError("Las mesas no contestan. Intenta otra vez.");
  });
  if (!res.ok) throw new ChestError(res.json.error || "Las mesas no contestan. Intenta otra vez.");
}

/** Lo que se gana en la mesa, para enseñarlo en el juego. */
export type RoomStakes = { /** Póker: con cuántos Berries entra cada quien. */ entrada?: number; berries: number[]; prizes: { name: string; image: string | null }[] };
export const setupRoom = (table: { id: number; key: string; game: string }, seats: RoomSeat[], seed: number, stakes: RoomStakes | null, rules: RoomRules) =>
  must(`/mesa/${table.key}`, { method: "PUT", body: { id: table.id, game: table.game, seats, seed, stakes, ...rules, hook: `${siteUrl()}/api/juegos/sala` } });
export const showStakes = (key: string, stakes: RoomStakes) => must(`/mesa/${key}/stakes`, { method: "POST", body: stakes });
export const setRoomRules = (key: string, rules: RoomRules) => must(`/mesa/${key}/options`, { method: "POST", body: rules }, 15_000);
export const startRoom = (key: string, rules: RoomRules) => must(`/mesa/${key}/start`, { method: "POST", body: rules }, 15_000);
export const pauseRoom = (key: string, stop: boolean) => must(`/mesa/${key}/${stop ? "pause" : "resume"}`, { method: "POST", body: {} });
/** cancel = una que espera; end = una que ya se juega. */
export const closeRoom = (key: string, how: "cancel" | "end") => must(`/mesa/${key}/${how}`, { method: "POST", body: {} });

/** Suelta el lugar: sale el teléfono que lo tenía y se lo queda el primero que abra el link. */
export const freeRoomSeat = (key: string, k: string) => must(`/mesa/${key}/free`, { method: "POST", body: { k } });

/** Cómo va la sala; null = ya no existe. "down" = no contestó. */
export async function readRoom(key: string): Promise<RoomState | null | "down"> {
  try {
    const res = await call(`/mesa/${key}`, { method: "GET" }, 4000);
    // Una respuesta que llegó cortada también es «no contestó».
    if (res.ok) return Array.isArray((res.json as Partial<RoomState>).seats) ? (res.json as unknown as RoomState) : "down";
    return res.status === 404 ? null : "down";
  } catch {
    return "down";
  }
}

/** Con qué entra un teléfono a la sala de juegos: quién es (cliente) y qué teléfono (`door`, vacío = con su cuenta). */
export function salaToken(customerId: number, door = "", now = Date.now()) {
  const c = config();
  if (!c) return "";
  const body = Buffer.from(JSON.stringify({ c: customerId, d: door, e: now + TOKEN_MS })).toString("base64url");
  return `${body}.${createHmac("sha256", c.secret).update(`sala:${body}`).digest("hex")}`;
}

export type Presence = { /** La están viendo ahorita. */ here: Set<number>; /** Se salieron hace un momento: su lugar los espera. */ away: Set<number> };
let presenceCache: { at: number; value: Promise<Presence | null> } | null = null;
/** Quién está adentro; null = no contestó. */
export function readPresence(fresh = false): Promise<Presence | null> {
  if (!roomsReady()) return Promise.resolve(null);
  if (fresh || !presenceCache || Date.now() - presenceCache.at > 500)
    presenceCache = {
      at: Date.now(),
      value: call("/lobby", { method: "GET" }, 3000)
        .then((res) => (res.ok ? { here: new Set((res.json as { here?: number[] }).here ?? []), away: new Set((res.json as { away?: number[] }).away ?? []) } : null))
        .catch(() => null),
    };
  return presenceCache.value;
}

/** «Algo cambió»: los teléfonos en la sala vuelven a preguntar (con la misma `sig` de antes, nadie). Si no sale, preguntan solos cada rato. */
export async function pingLobby(sig?: string) {
  if (!roomsReady()) return;
  await call("/lobby", { method: "POST", body: { hook: `${siteUrl()}/api/juegos/sala`, sig } }, 1500).catch(() => null);
}
/** Los demás teléfonos que entraron como esta persona ya no son ella. */
export async function kickOut(customerId: number, exceptDoor: string) {
  if (roomsReady()) await call("/lobby/fuera", { method: "POST", body: { c: customerId, d: exceptDoor } }, 1500).catch(() => null);
}

/**
 * El chat del live para quien está en /juegos o jugando (dueño 2026-12-26). Palmstreet y TikTok, sin votos sueltos ni comandos, los mismos
 * filtros que el chat en pantalla pero sin depender de que esté prendido. Nunca lanza: los juegos no pueden tumbar la lectura del live.
 */
export async function pushLiveChat(platform: ChatPlatform, items: IncomingChat[]) {
  if (!roomsReady()) return;
  const rows = items
    .map((item) => ({
      user: String(item.user ?? "").replace(/^@+/, "").trim(),
      avatar: typeof item.avatar === "string" && item.avatar.startsWith("https://") ? item.avatar : "",
      text: String(item.text ?? ""),
      platform,
    }))
    .filter((item) => passesChatFilter(item, { platforms: "both", hideNumbers: true, hideCommands: true }));
  if (rows.length) await call("/vivo/chat", { method: "POST", body: { items: rows } }, 1500).catch(() => null);
}

/** Terminó el live: se corta la voz al instante y se limpia el chat. */
export async function endLiveRoom() {
  if (roomsReady()) await call("/vivo/fin", { method: "POST", body: {} }, 2500).catch(() => null);
}
