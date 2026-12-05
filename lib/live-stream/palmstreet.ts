import type { NormalizedLiveEvent } from "./types";

/**
 * Parser de los frames del WebSocket de Palmstreet (socket.io v4 sobre
 * wss://wss.palmstreet.com). La extensión manda el frame tal cual; aquí se
 * interpreta, así que mejorar el parser NO requiere reinstalar la extensión.
 *
 * Formato socket.io: `42["Evento", payload]` (evento) · `43<id>[...]` (ack) ·
 * `2`/`3` (ping/pong). Eventos conocidos (de su bundle):
 *   RoomChatMessagesBroadcast  → mensajes del chat (txt o custom)
 *   LiveRoomBroadcastMessage   → avisos del cuarto
 *   LiveRoomMemberJoin / Leave → entradas y salidas
 *   LiveRoomMemberCountUpdate  → { count, roomId }
 *
 * Un mensaje de chat tiene la forma (al enviarlo):
 *   { roomId, type: "txt", body: { msg }, message_id, ext }
 *   { roomId, type: "custom", customEvent, customExts, body?, ext }
 * El remitente viene en campos que no conocemos con certeza, por eso se busca
 * de forma tolerante (from / sender / user / ext…).
 */

// Solo se ignoran ecos de nuestras propias peticiones. MetadataUpdate y demás
// eventos desconocidos se guardan como "raw" para estudiarlos (Depurar).
const IGNORED_EVENTS = new Set(["Join", "Leave", "GetMetadata"]);

/** "el_primo purchased “Sobre Test”" · "el_primo purchased 2x “Sobre”". */
const PURCHASE_TEXT_RE =
  /^\s*(.+?)\s+(?:purchased|bought|compr[oó])\s+(?:(\d+)\s*[x×]\s*)?[“"'«](.+?)[”"'»]\s*$/i;

export function parsePurchaseText(
  text: string
): { username: string; productName: string; quantity: number } | null {
  const match = PURCHASE_TEXT_RE.exec(text);
  if (!match) return null;
  return {
    username: match[1].trim(),
    productName: match[3].trim(),
    quantity: match[2] ? Math.max(1, Number(match[2])) : 1,
  };
}

/** Separa un frame socket.io en [evento, ...args]. null si no es un evento. */
export function decodeSocketIoFrame(frame: string): { event: string; args: unknown[] } | null {
  // 42 / 42/namespace, / 42<ackId>  — solo EVENT (2); los ACK (3) no traen nombre.
  const match = /^42(?:\/[^,]*,)?\d*(\[[\s\S]*\])$/.exec(frame);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[1]);
    if (!Array.isArray(parsed) || typeof parsed[0] !== "string") return null;
    return { event: parsed[0], args: parsed.slice(1) };
  } catch {
    return null;
  }
}

type Obj = Record<string, unknown>;
const isObj = (value: unknown): value is Obj =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Primer string no vacío en `keys`, buscando en obj y sus sub-objetos (prof. 3). */
function pick(obj: unknown, keys: string[], depth = 3): string | null {
  if (!isObj(obj) || depth < 0) return null;
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  for (const value of Object.values(obj)) {
    if (isObj(value)) {
      const found = pick(value, keys, depth - 1);
      if (found) return found;
    }
  }
  return null;
}

/** Sub-objeto que describe al remitente, si existe. */
function senderOf(msg: Obj): Obj | null {
  for (const key of ["from", "sender", "user", "fromUser", "senderInfo", "userInfo", "author", "member"]) {
    if (isObj(msg[key])) return msg[key] as Obj;
  }
  if (isObj(msg.ext)) {
    const ext = msg.ext as Obj;
    for (const key of ["user", "sender", "from", "userInfo"]) {
      if (isObj(ext[key])) return ext[key] as Obj;
    }
    return ext;
  }
  return null;
}

const NAME_KEYS = ["username", "userName", "user_name", "nickname", "nickName", "nick_name", "displayName", "display_name", "name"];
const USER_ID_KEYS = ["userId", "user_id", "uid", "id", "fromUserId", "senderId"];
const AVATAR_KEYS = ["avatar", "avatarUrl", "avatar_url", "photoURL", "photoUrl", "profileImage", "image", "headUrl"];

function readSender(msg: Obj) {
  const sender = senderOf(msg);
  const username =
    pick(sender, NAME_KEYS, 1) ??
    pick(msg, ["username", "userName", "nickname", "nickName", "fromName", "senderName"], 0);
  const userId =
    pick(sender, USER_ID_KEYS, 1) ??
    pick(msg, ["userId", "user_id", "uid", "from", "fromUserId", "senderId"], 0);
  const avatarUrl = pick(sender, AVATAR_KEYS, 1) ?? pick(msg, AVATAR_KEYS, 0);
  return { username, userId, avatarUrl };
}

function readText(msg: Obj): string | null {
  if (isObj(msg.body)) {
    const body = msg.body as Obj;
    for (const key of ["msg", "text", "content", "message"]) {
      if (typeof body[key] === "string") return body[key] as string;
    }
  }
  if (typeof msg.body === "string") return msg.body;
  for (const key of ["msg", "text", "content", "contentText", "message"]) {
    if (typeof msg[key] === "string") return msg[key] as string;
  }
  return null;
}

const readId = (msg: Obj) =>
  pick(msg, ["message_id", "messageId", "msgId", "msg_id", "id", "_id"], 0);

const readTime = (msg: Obj): number | null => {
  for (const key of ["timestamp", "ts", "time", "createdAt", "created_at", "sentAt"]) {
    const value = msg[key];
    if (typeof value === "number") return value < 1e12 ? value * 1000 : value;
    if (typeof value === "string") {
      const parsed = Date.parse(value);
      if (!Number.isNaN(parsed)) return parsed;
    }
  }
  return null;
};

/** Datos de compra en un mensaje custom (customEvent ~ purchase/order). */
function readCustomPurchase(msg: Obj): { productName: string; quantity: number } | null {
  const customEvent = String(msg.customEvent ?? msg.custom_event ?? msg.event ?? "");
  if (!/purchas|order|buy|sold|checkout/i.test(customEvent)) return null;
  const exts = (isObj(msg.customExts) ? msg.customExts : isObj(msg.custom_exts) ? msg.custom_exts : msg) as Obj;
  const productName = pick(exts, ["productName", "product_name", "listingName", "listing_name", "title", "name", "itemName"], 2);
  if (!productName) return null;
  const qty = Number(pick(exts, ["quantity", "qty", "count", "amount"], 2) ?? 1);
  return { productName, quantity: Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 1 };
}

/** Normaliza UN mensaje del chat (txt o custom). */
function parseChatMessage(msg: Obj): NormalizedLiveEvent {
  return { ...parseChatMessageInner(msg), roomId: pick(msg, ["roomId", "room_id", "channelId"], 0) };
}

function parseChatMessageInner(msg: Obj): NormalizedLiveEvent {
  const { username, userId, avatarUrl } = readSender(msg);
  const text = readText(msg);
  const externalId = readId(msg);
  const at = readTime(msg);

  // SEGURIDAD: un mensaje de texto ("txt") lo escribe una persona en el chat.
  // Aunque diga "X purchased “Y”" NO es una compra (cualquiera podría pegarlo).
  // Solo cuentan los mensajes estructurados que manda la plataforma
  // (type custom/system con customEvent de compra).
  const type = String(msg.type ?? "").toLowerCase();
  const isUserText = type === "" || type === "txt" || type === "text";
  const customPurchase = isUserText ? null : readCustomPurchase(msg);
  const textPurchase = !isUserText && text ? parsePurchaseText(text) : null;
  if (customPurchase || textPurchase) {
    return {
      kind: "purchase",
      source: "ws",
      externalId,
      username: username ?? textPurchase?.username ?? null,
      userId,
      avatarUrl,
      text,
      purchase: customPurchase ?? {
        productName: textPurchase!.productName,
        quantity: textPurchase!.quantity,
      },
      payload: msg,
      at,
    };
  }

  return {
    kind: !isUserText && !text ? "system" : "chat",
    source: "ws",
    externalId,
    username,
    userId,
    avatarUrl,
    text,
    payload: msg,
    at,
  };
}

/** Lista de mensajes en un payload (puede ser 1 objeto, array o {messages:[…]}). */
function messagesIn(payload: unknown): Obj[] {
  if (Array.isArray(payload)) return payload.flatMap(messagesIn);
  if (!isObj(payload)) return [];
  for (const key of ["messages", "msgs", "list", "items", "data"]) {
    const value = payload[key];
    if (Array.isArray(value)) return value.filter(isObj);
    if (key === "data" && isObj(value)) return messagesIn(value);
  }
  return [payload];
}

/**
 * Avisos OFICIALES del cuarto (los manda el servidor de Palmstreet, no un
 * usuario). Forma real capturada:
 *
 *   ["LiveRoomBroadcastMessage", { channel_name: <liveId>, payload: "<JSON>" }]
 *   payload = { message_type, message_id, timestamp, payload: {...} }
 *
 * message_type "live_checkout_order_created" (el aviso con la bolsa):
 *   { order_id, product_id, product_title, quantity, order_price_amount (centavos),
 *     currency, first_purchase, customer: { user_id, name, photoURL }, sold, … }
 *
 * Es la ÚNICA fuente de órdenes: el texto "X purchased “Y”" que aparece en el
 * chat es un mensaje txt enviado desde la cuenta del comprador y cualquiera
 * podría escribirlo igual.
 */
function parseRoomBroadcast(payload: unknown): NormalizedLiveEvent[] {
  if (!isObj(payload)) return [];
  let inner: unknown = payload.payload ?? payload;
  if (typeof inner === "string") {
    try {
      inner = JSON.parse(inner);
    } catch {
      return [{ kind: "raw", source: "ws", text: "LiveRoomBroadcastMessage", payload }];
    }
  }
  if (!isObj(inner)) return [];

  const messageType = String(inner.message_type ?? inner.type ?? "");
  const data = isObj(inner.payload) ? (inner.payload as Obj) : {};
  const at = readTime(inner);
  const messageId = pick(inner, ["message_id", "messageId"], 0);

  if (messageType === "live_checkout_order_created") {
    const customer = isObj(data.customer) ? (data.customer as Obj) : {};
    const orderId = pick(data, ["order_id"], 0);
    const productName = pick(data, ["product_title", "title"], 0) ?? "(producto)";
    const qty = Number(data.quantity ?? 1);
    const quantity = Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : 1;
    const price = Number(data.order_price_amount);
    const username = pick(customer, ["name", "username"], 0);
    return [
      {
        kind: "purchase",
        source: "ws",
        // Dedupe por orden: aunque el aviso llegue dos veces, es 1 orden.
        externalId: orderId ? `order:${orderId}` : messageId,
        username,
        userId: pick(customer, ["user_id", "userId", "uid"], 0),
        avatarUrl: pick(customer, ["photoURL", "avatar"], 0),
        text: `${username ?? "Alguien"} compró ${quantity > 1 ? `${quantity}× ` : ""}${productName}`,
        purchase: {
          productName,
          quantity,
          orderId,
          productId: pick(data, ["product_id"], 0),
          priceCents: Number.isFinite(price) ? Math.round(price) : null,
          currency: pick(data, ["currency"], 0),
          firstPurchase: typeof data.first_purchase === "boolean" ? data.first_purchase : null,
        },
        payload: inner,
        at,
      },
    ];
  }

  // Otros avisos (subastas, giveaways, pagos…): se guardan para estudiarlos.
  return [
    {
      kind: "broadcast",
      source: "ws",
      externalId: messageId,
      username: isObj(data.customer) ? pick(data.customer, ["name"], 0) : null,
      text: messageType || "LiveRoomBroadcastMessage",
      payload: inner,
      at,
    },
  ];
}

/** Cuarto del frame (roomId / channel_name / channelId del payload). */
export function frameRoomId(frame: string): string | null {
  const decoded = decodeSocketIoFrame(frame);
  const payload = decoded?.args[0];
  return isObj(payload) ? pick(payload, ["roomId", "channel_name", "channelId", "room_id"], 0) : null;
}

/**
 * Convierte un frame del WebSocket en eventos normalizados.
 * Devuelve [] si el frame no interesa (pings, acks, joins propios).
 * Un evento desconocido se devuelve como kind "raw" para poder estudiarlo.
 *
 * Con `liveId`, descarta lo que pertenezca a OTRO cuarto: el socket del
 * vendedor también recibe su cuarto personal (inbox: entradas, mensajes
 * privados), que no es del live.
 */
export function parsePalmstreetFrame(frame: string, liveId?: string | null): NormalizedLiveEvent[] {
  const containerRoom = frameRoomId(frame);
  return parsePalmstreetFrameInner(frame)
    .map((event) => ({ ...event, roomId: event.roomId ?? containerRoom }))
    .filter((event) => !liveId || !event.roomId || event.roomId === liveId);
}

function parsePalmstreetFrameInner(frame: string): NormalizedLiveEvent[] {
  if (!frame || frame === "2" || frame === "3" || frame.startsWith("0") || frame.startsWith("40")) {
    return [];
  }
  const decoded = decodeSocketIoFrame(frame);
  if (!decoded) return [];
  const { event, args } = decoded;
  const payload = args[0];

  if (IGNORED_EVENTS.has(event)) return [];

  switch (event) {
    case "RoomChatMessagesBroadcast":
      return messagesIn(payload).map(parseChatMessage);

    case "LiveRoomMemberCountUpdate": {
      const count = isObj(payload) ? Number(payload.count) : NaN;
      return Number.isFinite(count)
        ? [{ kind: "system", source: "ws", viewerCount: count, ephemeral: true }]
        : [];
    }

    case "LiveRoomMemberJoin":
    case "LiveRoomMemberLeave": {
      const obj = isObj(payload) ? payload : {};
      const { username, userId, avatarUrl } = readSender(obj);
      const user = isObj(obj.member) ? (obj.member as Obj) : isObj(obj.user) ? (obj.user as Obj) : obj;
      return [
        {
          kind: event === "LiveRoomMemberJoin" ? "join" : "leave",
          source: "ws",
          username: username ?? pick(user, NAME_KEYS, 1),
          userId: userId ?? pick(user, USER_ID_KEYS, 1),
          avatarUrl: avatarUrl ?? pick(user, AVATAR_KEYS, 1),
          payload,
        },
      ];
    }

    case "LiveRoomBroadcastMessage":
      return parseRoomBroadcast(payload);

    default:
      return [{ kind: "raw", source: "ws", text: event, payload: { event, args } }];
  }
}
