import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import {
  COLOR_BREAK_BOX_SIZE,
  COLOR_BREAK_COLORS,
  COLOR_BREAK_META,
  countPacks,
  describePack,
  isColorBreakColor,
  leadersOf,
  parseColorBreakProduct,
  type ColorBreakColor,
  type ColorBreakEvent,
  type ColorBreakPack,
  type LiveOverlayColorBreak,
} from "@/lib/live-overlay/colorBreak";
import { getCurrentLiveId } from "./orderQueue";
import { recordGameResult } from "./gameLog";
import { isPlatformVoided } from "./types";

/**
 * Break de colores (servidor). Vive en LiveOverlayState.colorBreak (JSON):
 *
 *   seats         quién tiene cada color (orden de Palmstreet o puesto a mano)
 *   packs         sobres abiertos, en orden (de ahí salen contadores y racha)
 *   usedOrderIds  órdenes que ya ocuparon un lugar en un break anterior o que
 *                 se liberaron a mano: no vuelven a tomar lugar solas
 *
 * Lugares automáticos: las órdenes "Break Rojo", "Break Verde"… del live
 * actual. La primera de cada color se queda con el lugar (una orden extra del
 * mismo color no hace nada). Esas órdenes no entran a la fila de sobres (ver
 * loadOrderQueue).
 */

const PLATFORM = "palmstreet";
const USED_ORDERS_MAX = 300;

export class ColorBreakError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
    this.name = "ColorBreakError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

type SeatControl = { username: string; avatarUrl: string | null; orderId: number | null; at: string };

type BreakControl = {
  active: boolean;
  seats: Partial<Record<ColorBreakColor, SeatControl>>;
  packs: ColorBreakPack[];
  boxSize: number;
  fullAt: string | null;
  event: ColorBreakEvent | null;
  round: string;
  usedOrderIds: number[];
};

const newId = () => randomUUID().slice(0, 12);
const clip = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

function normalizeControl(raw: unknown): BreakControl {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const seatsRaw = r.seats && typeof r.seats === "object" ? (r.seats as Record<string, unknown>) : {};
  const seats: BreakControl["seats"] = {};
  for (const color of COLOR_BREAK_COLORS) {
    const seat = seatsRaw[color] as Partial<SeatControl> | undefined;
    if (seat && typeof seat.username === "string" && seat.username) {
      seats[color] = {
        username: seat.username,
        avatarUrl: typeof seat.avatarUrl === "string" ? seat.avatarUrl : null,
        orderId: typeof seat.orderId === "number" ? seat.orderId : null,
        at: typeof seat.at === "string" ? seat.at : new Date(0).toISOString(),
      };
    }
  }
  return {
    active: r.active === true,
    seats,
    packs: Array.isArray(r.packs)
      ? (r.packs as ColorBreakPack[]).filter((p) => p && typeof p.id === "string" && isColorBreakColor(p.color))
      : [],
    boxSize: typeof r.boxSize === "number" && r.boxSize > 0 ? r.boxSize : COLOR_BREAK_BOX_SIZE,
    fullAt: typeof r.fullAt === "string" ? r.fullAt : null,
    event: r.event && typeof r.event === "object" ? (r.event as ColorBreakEvent) : null,
    round: typeof r.round === "string" && r.round ? r.round : newId(),
    usedOrderIds: Array.isArray(r.usedOrderIds) ? (r.usedOrderIds as unknown[]).filter((n): n is number => typeof n === "number") : [],
  };
}

const seatedCount = (control: BreakControl) => COLOR_BREAK_COLORS.filter((c) => control.seats[c]).length;

/** Después de tocar lugares: marca (o quita) la hora de "mesa completa". */
function syncFull(control: BreakControl) {
  const full = seatedCount(control) === COLOR_BREAK_COLORS.length;
  if (full && !control.fullAt) control.fullAt = new Date().toISOString();
  if (!full) control.fullAt = null;
}

async function readControl(token: string): Promise<{ control: BreakControl; exists: boolean }> {
  const row = await prisma.liveOverlayState.findUnique({ where: { token }, select: { colorBreak: true } });
  return { control: normalizeControl(row?.colorBreak), exists: Boolean(row?.colorBreak) };
}

/**
 * Lee → cambia → guarda sin pisar otra escritura (mismo esquema que la fila de
 * órdenes): el UPDATE solo aplica si la fila no cambió desde la lectura; si
 * cambió, reintenta. `mutate` puede correr más de una vez: que solo toque `control`.
 */
async function updateBreak(token: string, mutate: (control: BreakControl) => void): Promise<BreakControl> {
  for (let attempt = 0; ; attempt += 1) {
    const row = await prisma.liveOverlayState.findUnique({
      where: { token },
      select: { colorBreak: true, updatedAt: true },
    });
    const control = normalizeControl(row?.colorBreak);
    mutate(control);
    control.usedOrderIds = control.usedOrderIds.slice(-USED_ORDERS_MAX);
    const json = control as unknown as Prisma.InputJsonValue;
    if (!row || attempt >= 6) {
      await prisma.liveOverlayState.upsert({
        where: { token },
        create: { token, counters: [] as unknown as Prisma.InputJsonValue, colorBreak: json },
        update: { colorBreak: json },
      });
      return control;
    }
    const written = await prisma.liveOverlayState.updateMany({
      where: { token, updatedAt: row.updatedAt },
      data: { colorBreak: json },
    });
    if (written.count > 0) return control;
    await new Promise((resolve) => setTimeout(resolve, 10 + Math.random() * 40));
  }
}

function toSnapshot(control: BreakControl): LiveOverlayColorBreak {
  const counts = countPacks(control.packs);
  return {
    active: control.active,
    seats: COLOR_BREAK_COLORS.map((color) => {
      const seat = control.seats[color];
      return {
        color,
        username: seat?.username ?? null,
        avatarUrl: seat?.avatarUrl ?? null,
        claimedAt: seat?.at ?? null,
        count: counts[color],
      };
    }),
    packs: control.packs,
    boxSize: control.boxSize,
    fullAt: control.fullAt,
    event: control.event,
    round: control.round,
  };
}

/** El break tal como lo pinta el overlay (+ firma para el polling), o null si nunca se usó. */
export async function getOverlayColorBreak(
  token: string,
  preloadedRaw?: unknown
): Promise<{ colorBreak: LiveOverlayColorBreak; signature: string } | null> {
  const { control, exists } =
    preloadedRaw !== undefined
      ? { control: normalizeControl(preloadedRaw), exists: Boolean(preloadedRaw) }
      : await readControl(token);
  if (!exists) return null;
  const colorBreak = toSnapshot(control);
  const signature = createHash("sha1").update(JSON.stringify(colorBreak)).digest("hex").slice(0, 10);
  return { colorBreak, signature };
}

// ─── Acciones (Live Desk / teclado) ───────────────────────────────────────

export async function setColorBreakActive(token: string, active: boolean | "toggle") {
  return toSnapshot(
    await updateBreak(token, (control) => {
      control.active = active === "toggle" ? !control.active : active;
    })
  );
}

/** +1 sobre al color que salió. */
export async function addColorBreakPack(token: string, color: ColorBreakColor) {
  const control = await updateBreak(token, (c) => {
    if (c.packs.length >= c.boxSize) {
      throw new ColorBreakError(`La caja ya terminó (${c.boxSize}/${c.boxSize}). Deshaz o empieza un break nuevo.`, 409);
    }
    const at = new Date().toISOString();
    const info = describePack(c.packs, color, c.boxSize);
    c.packs = [...c.packs, { id: newId(), color, at }];
    c.event = { id: newId(), kind: "pack", color, at, ...info };
  });
  return toSnapshot(control);
}

/** Deshace el último sobre (te equivocaste de color). */
export async function undoColorBreakPack(token: string) {
  const control = await updateBreak(token, (c) => {
    const last = c.packs[c.packs.length - 1];
    if (!last) throw new ColorBreakError("No hay sobres que deshacer", 409);
    c.packs = c.packs.slice(0, -1);
    c.event = { id: newId(), kind: "undo", color: last.color, at: new Date().toISOString() };
  });
  return toSnapshot(control);
}

/** Quita el último sobre de ESE color (botón − del panel). */
export async function removeColorBreakPack(token: string, color: ColorBreakColor) {
  const control = await updateBreak(token, (c) => {
    const index = c.packs.map((p) => p.color).lastIndexOf(color);
    if (index < 0) throw new ColorBreakError(`${COLOR_BREAK_META[color].label} no tiene sobres`, 409);
    c.packs = c.packs.filter((_, i) => i !== index);
    c.event = { id: newId(), kind: "undo", color, at: new Date().toISOString() };
  });
  return toSnapshot(control);
}

/** Pone a alguien en un color a mano, o lo libera (who = null). */
export async function setColorBreakSeat(
  token: string,
  color: ColorBreakColor,
  who: { username: unknown; avatarUrl?: unknown } | null
) {
  const username = who ? clip(who.username, 60).replace(/^@+/, "") : "";
  if (who && !username) throw new ColorBreakError("Escribe el nombre de quien tomó el color");
  const control = await updateBreak(token, (c) => {
    const current = c.seats[color];
    if (current?.orderId) c.usedOrderIds = [...c.usedOrderIds, current.orderId];
    if (who) {
      const avatar = clip(who.avatarUrl, 1000);
      c.seats[color] = {
        username,
        avatarUrl: /^https?:\/\//.test(avatar) ? avatar : null,
        orderId: null,
        at: new Date().toISOString(),
      };
    } else {
      delete c.seats[color];
    }
    syncFull(c);
  });
  return toSnapshot(control);
}

/**
 * Break nuevo: lugares y sobres en cero. Las órdenes del break que termina no
 * vuelven a tomar lugar: las que tenían lugar y también las "extra" (un
 * segundo "Break Rojo" que no alcanzó) hechas hasta el último lugar tomado.
 * Las que llegaron con la mesa ya llena (para el break siguiente) sí entran.
 */
export async function resetColorBreak(token: string, platform = PLATFORM) {
  const { control: before } = await readControl(token);
  const lastClaim = COLOR_BREAK_COLORS.map((color) => before.seats[color]?.at)
    .filter((at): at is string => Boolean(at))
    .sort()
    .pop();
  const liveId = lastClaim ? await getCurrentLiveId(platform) : null;
  const extras =
    lastClaim && liveId
      ? await prisma.liveStreamOrder.findMany({
          where: {
            platform,
            liveId,
            productName: { contains: "break", mode: "insensitive" },
            createdAt: { lte: new Date(lastClaim) },
          },
          select: { id: true, productName: true },
          take: 200,
        })
      : [];
  const extraIds = extras.filter((o) => parseColorBreakProduct(o.productName)).map((o) => o.id);

  // Lo que termina queda en la historia (quién ganó el break).
  if (before.packs.length) {
    const counts = countPacks(before.packs);
    const leaders = leadersOf(counts);
    const seats = COLOR_BREAK_COLORS.flatMap((color) => {
      const seat = before.seats[color];
      return seat ? [{ color: COLOR_BREAK_META[color].label, username: seat.username, userId: null, count: counts[color] }] : [];
    });
    const winners = leaders.flatMap((color) => {
      const seat = before.seats[color];
      return seat && counts[color] > 0 ? [{ username: seat.username, userId: null }] : [];
    });
    await recordGameResult(token, before.round, { game: "break", round: before.round, winners, seats, packs: before.packs.length }, platform);
  }

  const control = await updateBreak(token, (c) => {
    const seatedOrders = COLOR_BREAK_COLORS.map((color) => c.seats[color]?.orderId).filter(
      (id): id is number => typeof id === "number"
    );
    c.usedOrderIds = Array.from(new Set([...c.usedOrderIds, ...seatedOrders, ...extraIds]));
    c.seats = {};
    c.packs = [];
    c.fullAt = null;
    c.round = newId();
    c.event = { id: newId(), kind: "reset", color: null, at: new Date().toISOString() };
  });
  return toSnapshot(control);
}

// ─── Lugares automáticos (órdenes de Palmstreet) ──────────────────────────

/**
 * Las órdenes "Break <color>" del live actual toman los lugares vacíos (la
 * primera de cada color). Idempotente: se puede llamar en cada lote de la
 * extensión. Devuelve cuántos lugares se tomaron.
 */
export async function claimColorBreakSeatsFromOrders(
  token: string,
  platform = PLATFORM,
  /** El live del lote (la ingesta lo sabe aunque aún no esté registrado como "actual"). */
  batchLiveId: string | null = null
): Promise<number> {
  const liveId = batchLiveId ?? (await getCurrentLiveId(platform));
  if (!liveId) return 0;
  const orders = await prisma.liveStreamOrder.findMany({
    where: { platform, liveId, productName: { contains: "break", mode: "insensitive" } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 200,
    select: { id: true, username: true, avatarUrl: true, productName: true, createdAt: true, platformStatus: true, paymentStatus: true },
  });
  const candidates = orders
    .filter((order) => !isPlatformVoided(order))
    .map((order) => ({ ...order, color: parseColorBreakProduct(order.productName) }))
    .filter((order): order is typeof order & { color: ColorBreakColor } => order.color !== null);
  if (!candidates.length) return 0;

  // Revisión rápida sin escribir: ¿hay algo que tomar?
  const { control: current } = await readControl(token);
  const pending = (control: BreakControl) => {
    const used = new Set(control.usedOrderIds);
    const seatedOrders = new Set(COLOR_BREAK_COLORS.map((c) => control.seats[c]?.orderId).filter(Boolean));
    return candidates.filter((order) => !used.has(order.id) && !seatedOrders.has(order.id) && !control.seats[order.color]);
  };
  if (!pending(current).length) return 0;

  let claimed = 0;
  await updateBreak(token, (control) => {
    claimed = 0;
    for (const order of pending(control)) {
      if (control.seats[order.color]) continue; // dos del mismo color en el lote: gana la primera
      control.seats[order.color] = {
        username: order.username.replace(/^@+/, ""),
        avatarUrl: order.avatarUrl,
        orderId: order.id,
        at: new Date().toISOString(),
      };
      claimed += 1;
    }
    syncFull(control);
  });
  return claimed;
}
