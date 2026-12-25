import { randomInt, randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { ChestError } from "@/lib/chests/errors";
import { chestsOnAir, chestsStarted } from "@/lib/chests/obs";
import { ensureCustomers, liveCustomerId } from "@/lib/customers";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { matchesMysteryProduct } from "@/lib/live-overlay/mystery";
import { getCurrentLiveId } from "@/lib/live-stream/orderQueue";
import { LIVE_SANDBOX_LIVE_ID } from "@/lib/live-stream/sandbox";
import { isLiveOnline, isPlatformVoided } from "@/lib/live-stream/types";
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  isChestModel,
  isGiftSource,
  isPlayingNow,
  normalizeCode,
  playsPerUnit,
  rankPlays,
  readLog,
  type ChestModel,
  type ChestPick,
  type ChestSource,
  type ChestStatus,
} from "@/lib/chests/rules";

/**
 * «Los dos cofres» en la web (dueño 2026-12-25).
 *
 *   1. Compra en Palmstreet el producto del juego → `issuePlaysForOrders` (lib/live-stream/ingest.ts) crea UNA partida por
 *      unidad, con un código de un solo uso, a nombre de su cliente. Sale en /perfil y /cofres si vinculó su Palmstreet; si
 *      no, el dueño le manda el link desde Studio → Cofres.
 *   2. Juega en public/juegos/cofres. El teléfono NUNCA sabe dónde está la llave: `pickChest` lo sortea DESPUÉS de elegir y
 *      lo guarda. Si se le va el internet, vuelve a entrar y sigue en la misma ronda.
 *   3. Studio ve la partida en vivo o repetida: es el mismo juego leyendo `ChestPlay.log`.
 */

const PALMSTREET = "palmstreet";
const LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PER_ORDER = 60;
const MAX_WAIT_S = 999;

export { ChestError };

/** El producto normal del dueño: «(1 Sobre) Sobre de One Piece TCG», «(3 Sobres) …». Se cambia en Ajustes. */
const DEFAULT_PRODUCT = "Sobre de One Piece TCG";

export const getChestSettings = async () => {
  const row = await prisma.chestGameSettings.findUnique({ where: { id: 1 } });
  return {
    enabled: row?.enabled ?? false,
    enabledAt: row?.enabledAt?.toISOString() ?? null,
    productMatch: row?.productMatch || DEFAULT_PRODUCT,
    model: (isChestModel(row?.model) ? row!.model : "nueva") as ChestModel,
  };
};
export type ChestSettings = Awaited<ReturnType<typeof getChestSettings>>;

export async function saveChestSettings(input: Record<string, unknown>) {
  const current = await getChestSettings();
  const productMatch = typeof input.productMatch === "string" ? input.productMatch.trim().slice(0, 80) : current.productMatch;
  const enabled = typeof input.enabled === "boolean" ? input.enabled : current.enabled;
  if (enabled && productMatch.length < 3) throw new ChestError("Escribe primero el nombre del producto (3 letras o más).");
  const productChanged = productMatch !== current.productMatch;
  // Al apagar o cambiar de producto, lo que se compró mientras estaba prendido todavía recibe su partida.
  if (current.enabled && (!enabled || productChanged)) await issuePlaysForOrders();
  const data = {
    productMatch,
    enabled,
    model: isChestModel(input.model) ? input.model : current.model,
    // Solo cuentan las compras de aquí en adelante (dueño 2026-12-25): nunca las que ya se habían hecho.
    ...(enabled && (!current.enabled || productChanged) ? { enabledAt: new Date() } : {}),
  };
  await prisma.chestGameSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  return getChestSettings();
}

/** Qué productos de los últimos 30 días atrapa ese texto (para no escribir uno que atrape de más). */
export async function previewProduct(text: string) {
  const match = text.trim();
  if (match.length < 3) return [];
  const rows = await prisma.liveStreamOrder.groupBy({
    by: ["productName"],
    where: {
      platform: PALMSTREET,
      createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      productName: { contains: match, mode: "insensitive" },
      OR: [{ liveId: null }, { liveId: { not: LIVE_SANDBOX_LIVE_ID } }],
    },
    _count: { _all: true },
    orderBy: { _count: { productName: "desc" } },
    take: 5,
  });
  return rows.map((row) => ({ name: row.productName, orders: row._count._all, plays: playsPerUnit(row.productName) }));
}

const newCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

type NewPlay = { customerId: number; name: string; source: ChestSource; sourceKey: string; orderId?: number; liveId: string | null };

/** Crea la partida; null = esa compra ya tenía la suya (dos lotes a la vez). */
async function createPlay(input: NewPlay) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.chestPlay.create({ data: { ...input, code: newCode() } });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
      if (await prisma.chestPlay.findUnique({ where: { sourceKey: input.sourceKey }, select: { id: true } })) return null;
      // Chocó el código (rarísimo): otro.
    }
  }
  throw new ChestError("No se pudo crear el código. Intenta otra vez.");
}

/** Una partida por cada sobre comprado del producto del juego (`playsPerUnit`). Se puede repetir: nunca crea dos por lo mismo. */
export async function issuePlaysForOrders() {
  const settings = await getChestSettings();
  if (!settings.enabled || !settings.enabledAt || settings.productMatch.length < 3) return 0;
  const orders = await prisma.liveStreamOrder.findMany({
    where: {
      platform: PALMSTREET,
      createdAt: { gte: new Date(Math.max(new Date(settings.enabledAt).getTime(), Date.now() - LOOKBACK_MS)) },
      productName: { contains: settings.productMatch, mode: "insensitive" },
      OR: [{ liveId: null }, { liveId: { not: LIVE_SANDBOX_LIVE_ID } }],
    },
    select: { id: true, liveId: true, username: true, userId: true, avatarUrl: true, productName: true, quantity: true, platformStatus: true, paymentStatus: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 5000,
  });
  const units = orders
    .filter((o) => !isPlatformVoided(o) && matchesMysteryProduct(o.productName, settings.productMatch))
    .flatMap((order) => Array.from({ length: Math.min(MAX_PER_ORDER, Math.max(1, order.quantity) * playsPerUnit(order.productName)) }, (_, n) => ({ order, sourceKey: `order:${order.id}:${n}` })));
  if (!units.length) return 0;
  const done = new Set(
    (await prisma.chestPlay.findMany({ where: { orderId: { in: Array.from(new Set(units.map((u) => u.order.id))) } }, select: { sourceKey: true } })).map((p) => p.sourceKey),
  );
  const todo = units.filter((u) => !done.has(u.sourceKey));
  if (!todo.length) return 0;

  const customers = await ensureCustomers(todo.map(({ order }) => ({ key: `ps:${viewerKeyOf(order)}`, label: order.username, avatarUrl: order.avatarUrl })));
  let made = 0;
  for (const { order, sourceKey } of todo) {
    const customerId = customers.get(`ps:${viewerKeyOf(order)}`);
    if (!customerId) continue;
    const name = order.username.replace(/^@+/, "");
    if (await createPlay({ customerId, name, source: "purchase", sourceKey, orderId: order.id, liveId: order.liveId })) made += 1;
  }
  return made;
}

/** Compra cancelada o reembolsada en Palmstreet: su partida ya no se juega ni cuenta. */
export async function voidCancelledPlays() {
  const plays = await prisma.chestPlay.findMany({
    where: { orderId: { not: null }, voidedAt: null, createdAt: { gte: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000) } },
    select: { id: true, orderId: true },
  });
  if (!plays.length) return 0;
  const orders = await prisma.liveStreamOrder.findMany({
    where: { id: { in: Array.from(new Set(plays.map((p) => p.orderId!))) } },
    select: { id: true, platformStatus: true, paymentStatus: true },
  });
  const voided = new Set(orders.filter(isPlatformVoided).map((o) => o.id));
  const ids = plays.filter((p) => voided.has(p.orderId!)).map((p) => p.id);
  if (!ids.length) return 0;
  return (await prisma.chestPlay.updateMany({ where: { id: { in: ids } }, data: { voidedAt: new Date() } })).count;
}

// ─── La persona ───────────────────────────────────────────────────────────

export type MyChestPlay = { code: string; source: ChestSource; status: ChestStatus; keys: number; createdAt: string };

/** Mis partidas: las que faltan primero y luego las más nuevas. */
export async function playsOfCustomer(customerId: number): Promise<MyChestPlay[]> {
  const plays = await prisma.chestPlay.findMany({ where: { customerId, voidedAt: null }, orderBy: { id: "desc" }, take: 60 });
  return plays
    .map((p) => ({ code: p.code, source: p.source as ChestSource, status: p.status as ChestStatus, keys: p.keys, createdAt: p.createdAt.toISOString() }))
    .sort((a, b) => Number(a.status === "DONE") - Number(b.status === "DONE"));
}

/** Cuántas le faltan (sin jugar o a medias): el aviso del menú. */
export const pendingPlaysOf = (customerId: number) =>
  prisma.chestPlay.count({ where: { customerId, voidedAt: null, status: { not: "DONE" } } });

async function playByCode(raw: unknown) {
  const code = normalizeCode(raw);
  return code ? prisma.chestPlay.findFirst({ where: { code, voidedAt: null } }) : null;
}

/** Lo que el juego necesita para arrancar, seguir o repetir. Solo lee. */
export async function openPlay(rawCode: unknown) {
  const [play, settings] = await Promise.all([playByCode(rawCode), getChestSettings()]);
  return play ? { name: play.name, status: play.status, log: readLog(play.log), model: settings.model } : null;
}

/** «Jugar»: desde aquí el código está usado (se puede seguir la partida, no empezar otra). */
export async function startPlay(rawCode: unknown) {
  const play = await playByCode(rawCode);
  if (!play) return false;
  const now = new Date();
  const started = await prisma.chestPlay.updateMany({ where: { id: play.id, status: "READY" }, data: { status: "PLAYING", startedAt: now, seenAt: now } });
  if (started.count) await chestsStarted().catch((error) => console.error("[cofres] OBS", error));
  return true;
}

/** Sigue con el juego abierto («Jugando ahora» en Studio). */
export async function touchPlay(rawCode: unknown) {
  const code = normalizeCode(rawCode);
  if (code) await prisma.chestPlay.updateMany({ where: { code, status: "PLAYING", voidedAt: null }, data: { seenAt: new Date() } });
}

/**
 * Elegir un cofre. La llave se sortea AQUÍ, después de elegir. Repetir la misma ronda (se cortó el internet, dos
 * pestañas) devuelve lo que ya salió: nunca se vuelve a sortear.
 */
export async function pickChest(rawCode: unknown, round: number, chest: 0 | 1, wait: number): Promise<ChestPick> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const play = await playByCode(rawCode);
    if (!play) throw new ChestError("not_found");
    const log = readLog(play.log);
    if (round >= 1 && round <= log.length) return log[round - 1];
    if (play.status === "DONE" || round !== log.length + 1) throw new ChestError("out_of_step");
    const side = randomInt(2) as 0 | 1;
    const pick: ChestPick = { i: chest, side, wait: Math.round(Math.min(MAX_WAIT_S, Math.max(0, wait || 0)) * 10) / 10 };
    const now = new Date();
    const saved = await prisma.chestPlay.updateMany({
      // `picks` es el candado: si otra petición jugó esta ronda antes, aquí no se guarda nada y se lee la suya.
      where: { id: play.id, picks: log.length, status: { not: "DONE" }, voidedAt: null },
      data: {
        log: [...log, pick],
        picks: log.length + 1,
        seenAt: now,
        startedAt: play.startedAt ?? now,
        ...(side === chest ? { keys: play.keys + 1, status: "PLAYING" } : { status: "DONE", endedAt: now }),
      },
    });
    if (saved.count) return pick;
  }
  throw new ChestError("out_of_step");
}

// ─── Studio ───────────────────────────────────────────────────────────────

/** Una partida para verla (en vivo o repetida). */
export async function watchPlay(id: number) {
  const [play, settings] = await Promise.all([prisma.chestPlay.findUnique({ where: { id } }), getChestSettings()]);
  return play ? { name: play.name, status: play.status, log: readLog(play.log), model: settings.model, here: isPlayingNow(play) } : null;
}

export type OwnerChestPlay = {
  id: number;
  code: string;
  customerId: number;
  name: string;
  source: ChestSource;
  status: ChestStatus;
  keys: number;
  createdAt: string;
  startedAt: string | null;
  seenAt: string | null;
  endedAt: string | null;
};
export type ChestPerson = {
  id: number;
  name: string;
  avatarUrl: string | null;
  /** Tiene cuenta de Ohara unida: la partida ya le sale en su perfil. */
  hasAccount: boolean;
  /** Para abrir su chat de Palmstreet con la extensión. */
  palmstreet: { userId: string; username: string } | null;
};

export async function chestBoard(requested: string | null) {
  await issuePlaysForOrders().catch((error) => console.error("[cofres] compras", error));
  await voidCancelledPlays().catch((error) => console.error("[cofres] canceladas", error));
  const [settings, currentLiveId, grouped] = await Promise.all([
    getChestSettings(),
    getCurrentLiveId(),
    prisma.chestPlay.groupBy({ by: ["liveId"], where: { voidedAt: null }, _count: { _all: true }, _max: { createdAt: true } }),
  ]);
  const ids = Array.from(new Set([currentLiveId, ...grouped.map((g) => g.liveId)].filter((id): id is string => Boolean(id))));
  const liveRows = await prisma.liveStreamLive.findMany({
    where: { platform: PALMSTREET, liveId: { in: ids } },
    select: { liveId: true, firstSeenAt: true, lastSeenAt: true, lastFrameAt: true, endedAt: true },
  });
  const rowOf = new Map(liveRows.map((row) => [row.liveId, row]));
  const countOf = new Map(grouped.map((g) => [g.liveId, g._count._all]));
  const lives = ids
    .map((id) => {
      const row = rowOf.get(id);
      const last = grouped.find((g) => g.liveId === id)?._max.createdAt;
      return {
        id,
        at: (row?.firstSeenAt ?? last ?? new Date()).toISOString(),
        online: row ? isLiveOnline(row) : false,
        plays: countOf.get(id) ?? 0,
      };
    })
    .sort((a, b) => b.at.localeCompare(a.at));

  // El live elegido; si no, el que está al aire o el último con partidas.
  const liveId = lives.find((l) => l.id === requested)?.id ?? lives.find((l) => l.online)?.id ?? lives.find((l) => l.plays)?.id ?? lives[0]?.id ?? null;
  const plays = (
    await prisma.chestPlay.findMany({ where: { liveId, voidedAt: null }, orderBy: { id: "asc" }, take: 2000 })
  ).map(
    (p): OwnerChestPlay => ({
      id: p.id,
      code: p.code,
      customerId: p.customerId,
      name: p.name,
      source: p.source as ChestSource,
      status: p.status as ChestStatus,
      keys: p.keys,
      createdAt: p.createdAt.toISOString(),
      startedAt: p.startedAt?.toISOString() ?? null,
      seenAt: p.seenAt?.toISOString() ?? null,
      endedAt: p.endedAt?.toISOString() ?? null,
    }),
  );
  const customers = await prisma.customer.findMany({
    where: { id: { in: Array.from(new Set(plays.map((p) => p.customerId))) } },
    select: { id: true, name: true, avatarUrl: true, identities: { select: { key: true, label: true } } },
  });
  const people = customers.map((c): ChestPerson => {
    const ps = c.identities.find((i) => i.key.startsWith("ps:") && !i.key.startsWith("ps:name:"));
    return {
      id: c.id,
      name: c.name,
      avatarUrl: c.avatarUrl,
      hasAccount: c.identities.some((i) => i.key.startsWith("u:")),
      palmstreet: ps ? { userId: ps.key.slice(3), username: ps.label.replace(/^@+/, "") } : null,
    };
  });
  return { settings, lives, liveId, people, onAir: await chestsOnAir(), ...rankPlays(plays), serverNow: Date.now() };
}
export type ChestBoard = Awaited<ReturnType<typeof chestBoard>>;

/** Partidas regaladas a quien el dueño elija: extra (cuenta como cualquiera) o desempate. */
export async function giftPlays(input: { customerIds: unknown; source: unknown; liveId: unknown }) {
  if (!isGiftSource(input.source)) throw new ChestError("Elige si es partida extra o desempate.");
  const asked = Array.isArray(input.customerIds) ? input.customerIds.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
  const ids = Array.from(new Set((await Promise.all(asked.slice(0, 50).map((id) => liveCustomerId(id)))).filter((id): id is number => Boolean(id))));
  if (!ids.length) throw new ChestError("Elige a quién se la das.");
  const liveId = typeof input.liveId === "string" && input.liveId ? input.liveId : await getCurrentLiveId();
  const customers = await prisma.customer.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, identities: { where: { key: { startsWith: "ps:" } }, select: { label: true }, take: 1 } },
  });
  const made: { customerId: number; name: string; code: string }[] = [];
  for (const c of customers) {
    const name = (c.identities[0]?.label ?? c.name).replace(/^@+/, "");
    const play = await createPlay({ customerId: c.id, name, source: input.source, sourceKey: `gift:${randomUUID()}`, liveId });
    if (play) made.push({ customerId: c.id, name, code: play.code });
  }
  return made;
}

/** Quitar una partida regalada que nadie ha empezado. */
export async function removePlay(id: number) {
  const removed = await prisma.chestPlay.updateMany({
    where: { id, status: "READY", source: { in: ["extra", "tiebreak"] }, voidedAt: null },
    data: { voidedAt: new Date() },
  });
  if (!removed.count) throw new ChestError("Ya la empezó: no se puede quitar.");
}
