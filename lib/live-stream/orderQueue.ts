import { createHash, randomUUID } from "node:crypto";
import { sandboxLiveId } from "./sandbox";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import {
  LIVE_OVERLAY_QUEUE_MAX_NEXT,
  LIVE_OVERLAY_QUEUE_BOARD_MAX,
  LIVE_OVERLAY_QUEUE_VIEWS,
  queueBoardDurationMs,
  type LiveOverlayQueueBoard,
  type LiveOverlayOrderQueue,
  type LiveOverlayQueueAnnounce,
  type LiveOverlayShoutout,
  type LiveOverlayRankMoment,
  LIVE_OVERLAY_SHOUTOUT_WINDOW_MS,
  LIVE_OVERLAY_RANK_MOMENT_WINDOW_MS,
  type LiveOverlayQueueItem,
  type LiveOverlayQueueLane,
  type LiveOverlayQueueOther,
  type LiveOverlayQueuePosition,
  type LiveOverlayQueueSide,
  type LiveOverlayQueueStrip,
  type LiveOverlayQueueView,
} from "@/lib/live-overlay/types";
import { isLiveOnline, isPlatformVoided, packsOf, queueBuyerKey, type LiveStreamOrderStatusValue } from "./types";
import { getVipMatcher, invalidateVipCache, normalizeVipName, parseVipUntil } from "./vips";
import { rankPacks } from "./topPacks";
import { viewerKeyOf } from "@/lib/live-assistant/chat";
import { parseColorBreakProduct } from "@/lib/live-overlay/colorBreak";

/**
 * Fila virtual de órdenes del stream: quién sigue para abrir su sobre.
 *
 *   Entran: órdenes del live actual en PENDING (no canceladas en Palmstreet).
 *   Orden:  1° el Rey de los Piratas, 2° los Yonko (ranking de la semana pasada, lib/tienda/ranking.ts),
 *           3° VIPs (tabla LiveStreamVip, ver vips.ts), 4° los demás; en cada grupo, del que compró primero
 *           …salvo las que se acomodaron a mano (arrastrar en el panel): esas
 *           guardan su lugar en `queueKey` (misma escala que la llave automática,
 *           así las órdenes nuevas se siguen acomodando solas alrededor).
 *   Juntas: todas las órdenes de una persona van seguidas (dueño 2026-12-22): la persona toma el lugar de su primera
 *           orden (o el que le diste a mano), sus órdenes van en el orden en que compró, una compra nueva se forma
 *           detrás de las suyas y moverla mueve todas (`queueGroups`, `moveQueueOrder`).
 *
 * Se despacha POR ORDEN COMPLETA: aunque el producto diga "(3 Sobres)", la
 * orden es un solo turno. "Despachar" la pasa a OPENED y sale de la fila.
 *
 * Las órdenes del break de colores ("Break Rojo"…) no entran: compran un
 * lugar en el juego, no un turno (ver colorBreak.ts).
 *
 * Fuente de verdad: LiveStreamOrder. En LiveOverlayState.orderQueue solo vive
 * el control de la vista: { view, lastView, announce, undo, fichas, sobres }.
 *
 * La fila de fichas (quién sigue para jugar, dueño 2026-12-29) es otra fila con las mismas vistas y su propio interruptor:
 * sale de la Sala (lib/chests/sala.ts) y comparte el lugar en pantalla con esta (lib/live-overlay/queueLanes.ts). Igual el top de sobres (dueño
 * 2027-01-01): quién lleva más en este live, de mayor a menor (topPacks.ts).
 */

const PLATFORM = "palmstreet";
/** Pasos que se pueden deshacer. */
const UNDO_MAX = 30;

export class OrderQueueError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "OrderQueueError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// ─── Live actual ──────────────────────────────────────────────────────────

type LiveRow = { liveId: string; lastSeenAt: Date; lastFrameAt: Date | null; endedAt?: Date | null };

/**
 * El live que está recibiendo chat ahora (último frame real entre los que
 * tienen latido); si ninguno está en línea, el último que se vio.
 * `lives` debe venir ordenado por lastSeenAt descendente.
 */
export function pickCurrentLive<T extends LiveRow>(lives: T[]): T | null {
  const now = Date.now();
  const online = lives.filter((row) => isLiveOnline(row, now));
  return (
    [...online].sort((a, b) => (b.lastFrameAt?.getTime() ?? 0) - (a.lastFrameAt?.getTime() ?? 0))[0] ??
    lives[0] ??
    null
  );
}

export async function getCurrentLiveId(platform = PLATFORM): Promise<string | null> {
  // Sandbox local: la fila es la de prueba (ver sandbox.ts).
  const sandbox = sandboxLiveId();
  if (sandbox) return sandbox;
  const lives = await prisma.liveStreamLive.findMany({
    where: { platform },
    orderBy: { lastSeenAt: "desc" },
    take: 10,
    select: { liveId: true, lastSeenAt: true, lastFrameAt: true, endedAt: true },
  });
  return pickCurrentLive(lives)?.liveId ?? null;
}

// ─── Orden de la fila ─────────────────────────────────────────────────────

/** Lugar del ranking de la semana pasada (lib/tienda/ranking.ts): Rey de los Piratas o Yonko. */
export type QueueRank = "king" | "yonko";

type Rankable = { id: number; createdAt: Date; vip: boolean; rank?: QueueRank | null; queueKey?: number | null };

/**
 * Quién se brinca a quién (dueño 2026-12-21): Rey de los Piratas → Yonko → VIP → los demás; dentro de cada grupo, el
 * que compró primero. Cada nivel resta un offset mucho mayor que cualquier fecha en ms.
 */
const VIP_OFFSET = 1e13;
export const queueLevel = (row: { vip: boolean; rank?: QueueRank | null }) =>
  row.rank === "king" ? 3 : row.rank === "yonko" ? 2 : row.vip ? 1 : 0;
/** Separación al poner una orden al principio o al final a mano. */
const MANUAL_GAP = 1000;

/** Llave automática: Rey → Yonko → VIP → el que compró primero (ms). Menor = antes. */
export const autoQueueKey = (row: { createdAt: Date; vip: boolean; rank?: QueueRank | null }) =>
  row.createdAt.getTime() - queueLevel(row) * VIP_OFFSET;

/**
 * La fila por persona: cada quien con TODAS sus órdenes juntas (en el orden en que compró). Lugar de la persona: lo que se
 * le dio a mano (la menor de sus `queueKey`; así una compra nueva no la regresa a donde estaba) o, si no, su primera
 * orden con la llave automática (Rey → Yonko → VIP → el que compró primero).
 */
export function queueGroups<T extends Rankable & { userId?: string | null; username?: string | null }>(rows: T[]) {
  const byBuyer = new Map<string, T[]>();
  for (const row of rows) {
    const key = queueBuyerKey(row);
    const list = byBuyer.get(key);
    if (list) list.push(row);
    else byBuyer.set(key, [row]);
  }
  return Array.from(byBuyer.entries())
    .map(([buyer, list]) => {
      const manual = list.map((row) => row.queueKey).filter((key): key is number => key != null);
      return {
        buyer,
        key: manual.length ? Math.min(...manual) : Math.min(...list.map((row) => autoQueueKey(row))),
        firstId: Math.min(...list.map((row) => row.id)),
        rows: list.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id),
      };
    })
    .sort((a, b) => a.key - b.key || a.firstId - b.firstId);
}

const QUEUE_SELECT = {
  id: true,
  username: true,
  userId: true,
  avatarUrl: true,
  productName: true,
  quantity: true,
  openedCount: true,
  queueKey: true,
  createdAt: true,
  platformStatus: true,
  paymentStatus: true,
} satisfies Prisma.LiveStreamOrderSelect;

type QueueRow = Prisma.LiveStreamOrderGetPayload<{ select: typeof QUEUE_SELECT }> & { vip: boolean; rank: QueueRank | null };

type Buyer = { userId?: string | null; username?: string | null };
export type QueueRankMatcher = (buyer: Buyer) => QueueRank | null;
const NO_RANK: QueueRankMatcher = () => null;

/**
 * Rey y Yonko de la ÚLTIMA semana completa (los mismos de /tienda y del overlay), reconocidos por TODAS sus cuentas
 * unidas de Palmstreet. Caché del ranking: 5 min. Si el ranking falla, nadie tiene lugar (la fila sigue con VIP).
 */
export async function getQueueRankMatcher(): Promise<QueueRankMatcher> {
  try {
    const { getRankingSeats } = await import("@/lib/tienda/ranking");
    const { seats } = await getRankingSeats();
    if (!seats.length) return NO_RANK;
    const byKey = new Map<string, QueueRank>();
    seats.forEach((seat, index) => {
      for (const key of seat.viewerKeys) if (!byKey.has(key)) byKey.set(key, index === 0 ? "king" : "yonko");
    });
    return (buyer) => {
      const name = (buyer.username ?? "").trim().replace(/^@+/, "").toLowerCase();
      return (buyer.userId ? byKey.get(buyer.userId) : undefined) ?? (name ? byKey.get(`name:${name}`) : undefined) ?? null;
    };
  } catch (error) {
    console.error("[order-queue] ranking", error);
    return NO_RANK;
  }
}

export type QueueOrderInput = Prisma.LiveStreamOrderGetPayload<{ select: typeof QUEUE_SELECT }> & {
  status?: string;
};

/** Arma y ordena la fila en memoria a partir de órdenes ya leídas (evita consultar 2 veces). */
export function buildOrderQueueFromRows(
  rows: QueueOrderInput[],
  isVip: (buyer: Buyer) => boolean,
  rankOf: QueueRankMatcher = NO_RANK
): QueueRow[] {
  const queued = rows
    .filter((row) => (row.status === undefined || row.status === "PENDING") && !isPlatformVoided(row) && !parseColorBreakProduct(row.productName))
    .map((row) => ({ ...row, vip: isVip(row), rank: rankOf(row) }));
  return queueGroups(queued).flatMap((group) => group.rows);
}

/** La fila completa del live actual, ya ordenada. */
export async function loadOrderQueue(platform = PLATFORM, knownLiveId?: string | null): Promise<{ liveId: string | null; rows: QueueRow[] }> {
  const liveId = knownLiveId !== undefined ? knownLiveId : await getCurrentLiveId(platform);
  if (!liveId) return { liveId: null, rows: [] };
  const [rows, isVip, rankOf] = await Promise.all([
    prisma.liveStreamOrder.findMany({
      where: { platform, liveId, status: "PENDING" },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 500,
      select: QUEUE_SELECT,
    }),
    getVipMatcher(),
    getQueueRankMatcher(),
  ]);
  return {
    liveId,
    rows: buildOrderQueueFromRows(rows, isVip, rankOf),
  };
}

/** Posición en la fila (1 = la actual) por id de orden, para el panel. */
export async function queuePositions(platform = PLATFORM): Promise<Map<number, number>> {
  const { rows } = await loadOrderQueue(platform);
  return new Map(rows.map((row, index) => [row.id, index + 1]));
}

const toItem = (row: QueueRow): LiveOverlayQueueItem => ({
  orderId: row.id,
  username: row.username,
  avatarUrl: row.avatarUrl,
  productName: row.productName,
  quantity: Math.max(1, row.quantity),
  // Lo que el teclado devuelve para el candado anti doble clic (no se pinta).
  opened: row.openedCount,
  vip: row.vip,
  rank: row.rank,
  createdAt: row.createdAt.toISOString(),
});

// ─── Control de la vista (LiveOverlayState.orderQueue) ────────────────────

type UndoEntry = {
  orderId: number;
  prevOpened: number;
  prevStatus: LiveStreamOrderStatusValue;
  prevLastOpenedAt: string | null;
  at: string;
};

type QueueControl = {
  view: LiveOverlayQueueView;
  /** Última vista visible (para volver a ella al prender). */
  lastView: Exclude<LiveOverlayQueueView, "off">;
  /** Lado de la columna (lista / avatares). */
  side: LiveOverlayQueueSide;
  /** Franja mini arriba o abajo del escenario. */
  strip: LiveOverlayQueueStrip;
  announce: LiveOverlayQueueAnnounce | null;
  /** Tablero "fila completa" lanzado (vigente hasta at + durationMs). */
  board: LiveOverlayQueueBoard | null;
  /** Agradecimientos (suscripción / propina), los últimos SHOUTOUTS_MAX. */
  shoutouts: LiveOverlayShoutout[];
  /** Momentos del ranking (Rey / Yonko compró o entró), los últimos RANK_MOMENTS_MAX. */
  rankMoments: LiveOverlayRankMoment[];
  /** Vista de la fila de fichas y del top de sobres; `side` y `strip` son los mismos para todas. */
  fichas: LiveOverlayQueueView;
  sobres: LiveOverlayQueueView;
  undo: UndoEntry[];
};

const SHOUTOUTS_MAX = 12;
const recentShoutouts = (list: LiveOverlayShoutout[], now = Date.now()) =>
  list.filter((item) => now - Date.parse(item.at) < LIVE_OVERLAY_SHOUTOUT_WINDOW_MS);

const RANK_MOMENTS_MAX = 8;
const recentRankMoments = (list: LiveOverlayRankMoment[], now = Date.now()) =>
  list.filter((item) => now - Date.parse(item.at) < LIVE_OVERLAY_RANK_MOMENT_WINDOW_MS);

const boardActive = (board: LiveOverlayQueueBoard | null, now = Date.now()): board is LiveOverlayQueueBoard =>
  Boolean(board && now < Date.parse(board.at) + board.durationMs);

const isView = (value: unknown): value is LiveOverlayQueueView =>
  LIVE_OVERLAY_QUEUE_VIEWS.includes(value as LiveOverlayQueueView);

export function normalizeQueueControl(raw: unknown): QueueControl {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const announce = r.announce && typeof r.announce === "object" ? (r.announce as LiveOverlayQueueAnnounce) : null;
  return {
    // Sin configurar: franja mini (se oculta sola si la fila está vacía).
    view: isView(r.view) ? r.view : "mini",
    lastView: isView(r.lastView) && r.lastView !== "off" ? r.lastView : "mini",
    // Sin elegir: la columna va a la derecha.
    side: r.side === "left" ? "left" : "right",
    strip: r.strip === "bottom" ? "bottom" : "top",
    announce: announce && typeof announce.id === "string" ? announce : null,
    board:
      r.board && typeof r.board === "object" && typeof (r.board as LiveOverlayQueueBoard).id === "string"
        ? (r.board as LiveOverlayQueueBoard)
        : null,
    shoutouts: Array.isArray(r.shoutouts)
      ? (r.shoutouts as LiveOverlayShoutout[]).filter((x) => x && typeof x.id === "string" && typeof x.at === "string")
      : [],
    rankMoments: Array.isArray(r.rankMoments)
      ? (r.rankMoments as LiveOverlayRankMoment[]).filter((x) => x && typeof x.id === "string" && typeof x.at === "string")
      : [],
    fichas: isView(r.fichas) ? r.fichas : "off",
    sobres: isView(r.sobres) ? r.sobres : "off",
    undo: Array.isArray(r.undo) ? (r.undo as UndoEntry[]).filter((u) => u && typeof u.orderId === "number") : [],
  };
}

async function readControl(token: string): Promise<QueueControl> {
  const row = await prisma.liveOverlayState.findUnique({ where: { token }, select: { orderQueue: true } });
  return normalizeQueueControl(row?.orderQueue);
}

/**
 * Lee → cambia → guarda el control SIN pisar otra escritura: el UPDATE solo
 * aplica si la fila del overlay no cambió desde que la leímos (`updatedAt`);
 * si cambió (otra acción, una compra VIP, un contador…), reintenta desde una
 * lectura fresca. `mutate` puede correr más de una vez: que solo toque `control`.
 */
async function updateControl(token: string, mutate: (control: QueueControl) => void): Promise<QueueControl> {
  for (let attempt = 0; ; attempt += 1) {
    const row = await prisma.liveOverlayState.findUnique({
      where: { token },
      select: { orderQueue: true, updatedAt: true },
    });
    const control = normalizeQueueControl(row?.orderQueue);
    mutate(control);
    control.undo = control.undo.slice(-UNDO_MAX);
    const json = control as unknown as Prisma.InputJsonValue;
    if (!row || attempt >= 6) {
      // Sin fila todavía, o mucha contención: escritura directa.
      await prisma.liveOverlayState.upsert({
        where: { token },
        create: { token, counters: [] as unknown as Prisma.InputJsonValue, orderQueue: json },
        update: { orderQueue: json },
      });
      return control;
    }
    const written = await prisma.liveOverlayState.updateMany({
      where: { token, updatedAt: row.updatedAt },
      data: { orderQueue: json },
    });
    if (written.count > 0) return control;
    await new Promise((resolve) => setTimeout(resolve, 10 + Math.random() * 40));
  }
}

/** Vista actual de la fila en el overlay (para el panel). */
export type QueueLayout = {
  view: LiveOverlayQueueView;
  side: LiveOverlayQueueSide;
  strip: LiveOverlayQueueStrip;
  /** Hasta cuándo se ve el tablero de la fila completa (ISO) o null. */
  boardUntil: string | null;
  /** La fila de fichas y el top de sobres. */
  fichas: { view: LiveOverlayQueueView; boardUntil: string | null };
  sobres: { view: LiveOverlayQueueView; boardUntil: string | null };
};

/** Hasta cuándo se ve el tablero de esa fila (ISO) o null. */
const boardUntilOf = (control: QueueControl, of?: LiveOverlayQueueOther) =>
  boardActive(control.board) && control.board.of === of
    ? new Date(Date.parse(control.board.at) + control.board.durationMs).toISOString()
    : null;

const layoutOf = (control: QueueControl): QueueLayout => ({
  view: control.view,
  side: control.side,
  strip: control.strip,
  boardUntil: boardUntilOf(control),
  fichas: { view: control.fichas, boardUntil: boardUntilOf(control, "fichas") },
  sobres: { view: control.sobres, boardUntil: boardUntilOf(control, "sobres") },
});

export async function getQueueLayout(token: string): Promise<QueueLayout> {
  return layoutOf(await readControl(token));
}

const describe = (row: { quantity: number; productName: string }) =>
  `${row.quantity > 1 ? `${row.quantity}× ` : ""}${row.productName}`;

const makeAnnounce = (
  kind: LiveOverlayQueueAnnounce["kind"],
  row: { username: string; avatarUrl: string | null; quantity: number; productName: string; vip: boolean; rank?: QueueRank | null }
): LiveOverlayQueueAnnounce => ({
  id: randomUUID().slice(0, 12),
  kind,
  username: row.username,
  avatarUrl: row.avatarUrl,
  vip: row.vip,
  rank: row.rank ?? null,
  detail: describe(row),
  at: new Date().toISOString(),
});

// ─── Las otras filas: fichas y top de sobres ──────────────────────────────

type OtherItem = Pick<LiveOverlayQueueItem, "orderId" | "username" | "avatarUrl" | "quantity" | "vip" | "rank">;

/** Quién tiene fichas, en el orden en que le toca jugar. `import()`: la sala también usa este archivo. */
const loadFichas = async (): Promise<OtherItem[]> =>
  (await (await import("@/lib/chests/sala")).fichaLine()).map((turn) => ({
    orderId: turn.customerId,
    username: turn.name,
    avatarUrl: turn.avatarUrl,
    quantity: turn.fichas,
    vip: turn.level === 1,
    rank: turn.level === 3 ? "king" : turn.level === 2 ? "yonko" : null,
  }));

/**
 * Quién lleva más sobres en este live (si se cayó y volvió a empezar, cuenta como el mismo: lib/chests/night.ts), de mayor a menor. Cuentan también los ya despachados; no, las
 * compras rechazadas, canceladas o reembolsadas. Las cuentas unidas en Clientes suman juntas.
 */
async function loadTopPacks(): Promise<OtherItem[]> {
  const [{ nightNow }, { readSala }, liveId] = await Promise.all([import("@/lib/chests/onair"), import("@/lib/chests/plan"), getCurrentLiveId()]);
  const [{ ids }, { products }] = await Promise.all([nightNow(liveId), readSala()]);
  if (!ids.length) return [];
  const [rows, isVip, rankOf] = await Promise.all([
    prisma.liveStreamOrder.findMany({
      where: { platform: PLATFORM, liveId: { in: ids }, status: { not: "REJECTED" } },
      orderBy: { id: "asc" },
      take: 3000,
      select: { id: true, userId: true, username: true, avatarUrl: true, productName: true, quantity: true, createdAt: true, platformStatus: true, paymentStatus: true },
    }),
    getVipMatcher(),
    getQueueRankMatcher(),
  ]);
  const keyOf = (row: Buyer) => `ps:${viewerKeyOf({ userId: row.userId ?? null, username: row.username ?? "" })}`;
  const owners = new Map(
    (await prisma.customerIdentity.findMany({ where: { key: { in: Array.from(new Set(rows.map(keyOf))) } }, select: { key: true, customerId: true } })).map((i) => [i.key, i.customerId])
  );
  return rankPacks(rows.filter((row) => !isPlatformVoided(row)), (row) => owners.get(keyOf(row)) ?? keyOf(row), products).map(({ packs, orders }) => {
    const last = orders[orders.length - 1];
    const ranks = orders.map(rankOf);
    return {
      // Su primera compra: no cambia aunque compre más, así su renglón se mueve sin volver a aparecer.
      orderId: orders[0].id,
      username: last.username,
      avatarUrl: last.avatarUrl ?? orders.find((o) => o.avatarUrl)?.avatarUrl ?? null,
      quantity: packs,
      vip: orders.some(isVip),
      rank: ranks.includes("king") ? "king" : ranks.includes("yonko") ? "yonko" : null,
    };
  });
}

const OTHERS: Record<LiveOverlayQueueOther, { load: () => Promise<OtherItem[]>; unit: [one: string, many: string]; empty: string }> = {
  fichas: { load: loadFichas, unit: ["ficha", "fichas"], empty: "Nadie tiene fichas" },
  sobres: { load: loadTopPacks, unit: ["sobre", "sobres"], empty: "Nadie ha comprado sobres en este live" },
};

/** Esa fila como la pinta el overlay; null = oculta. Si falla, la de compras sigue igual. */
async function otherLane(control: QueueControl, of: LiveOverlayQueueOther): Promise<LiveOverlayQueueLane | null> {
  const board = boardActive(control.board) && control.board.of === of;
  if (control[of] === "off" && !board) return null;
  try {
    const { load, unit } = OTHERS[of];
    const items = (await load()).map(
      (item): LiveOverlayQueueItem => ({ ...item, productName: `${item.quantity} ${unit[item.quantity === 1 ? 0 : 1]}`, opened: 0, createdAt: "" })
    );
    return {
      view: control[of],
      side: control.side,
      strip: control.strip,
      current: items[0] ?? null,
      next: items.slice(1, 1 + LIVE_OVERLAY_QUEUE_MAX_NEXT),
      total: items.length,
      vipCount: items.filter((item) => item.vip).length,
      full: board || control[of] === "carousel" ? items.slice(0, LIVE_OVERLAY_QUEUE_BOARD_MAX) : [],
    };
  } catch (error) {
    console.error(`[order-queue] fila de ${of}`, error);
    return null;
  }
}

/** Vista de la fila de fichas o del top de sobres en el overlay. */
export const setOtherView = async (token: string, of: LiveOverlayQueueOther, view: LiveOverlayQueueView): Promise<QueueLayout> =>
  layoutOf(
    await updateControl(token, (control) => {
      control[of] = view;
    })
  );

// ─── Snapshot para el overlay / teclado ───────────────────────────────────

/**
 * La fila tal como la pinta el overlay + una firma corta (entra en el
 * `updatedAt` del estado para que el polling condicional note cualquier cambio).
 */
export async function getOverlayOrderQueue(
  token: string,
  preloadedControlRaw?: unknown
): Promise<{ queue: LiveOverlayOrderQueue; signature: string }> {
  const reading = preloadedControlRaw !== undefined ? Promise.resolve(normalizeQueueControl(preloadedControlRaw)) : readControl(token);
  const [control, { rows }, fichas, sobres] = await Promise.all([
    reading,
    loadOrderQueue(),
    reading.then((c) => otherLane(c, "fichas")),
    reading.then((c) => otherLane(c, "sobres")),
  ]);
  const board = boardActive(control.board) ? control.board : null;
  const queue: LiveOverlayOrderQueue = {
    view: control.view,
    side: control.side,
    strip: control.strip,
    current: rows[0] ? toItem(rows[0]) : null,
    next: rows.slice(1, 1 + LIVE_OVERLAY_QUEUE_MAX_NEXT).map(toItem),
    total: rows.length,
    vipCount: rows.filter((row) => row.vip).length,
    announce: control.announce,
    fichas,
    sobres,
    // Toda la fila solo mientras su tablero está en pantalla o con el carrusel (no engorda el estado).
    board,
    full:
      (board && !board.of) || control.view === "carousel"
        ? rows.slice(0, LIVE_OVERLAY_QUEUE_BOARD_MAX).map(toItem)
        : [],
    shoutouts: recentShoutouts(control.shoutouts),
    rankMoments: recentRankMoments(control.rankMoments),
  };
  const signature = createHash("sha1").update(JSON.stringify(queue)).digest("hex").slice(0, 10);
  return { queue, signature };
}

// ─── Acciones (teclado / panel) ───────────────────────────────────────────

type Expect = { orderId?: number | null; opened?: number | null };

const historyOf = (raw: Prisma.JsonValue | null) => (Array.isArray(raw) ? raw : []);

/**
 * Despacha la orden actual (la orden completa, sin importar cuántos sobres
 * traiga el producto): pasa a OPENED, sale de la fila y avisa "¡Tu turno!" al
 * siguiente.
 *
 * A prueba de doble clic: el teclado manda la orden que veía (`expect`). Si ya
 * no es la cabeza de la fila (el primer clic ya la despachó), no hace nada y
 * responde 409. El UPDATE además es condicional (compare-and-set).
 */
/** Sin decir qué orden mostraba (pedal, atajo), un 2.º despacho tan seguido es un doble pisotón. */
export const BLIND_DISPATCH_GAP_MS = 2_000;

export async function dispatchCurrentOrder(token: string, expect: Expect = {}, by = "Fila") {
  if (expect.orderId == null) {
    const recent = await prisma.liveStreamOrder.count({
      where: { status: "OPENED", lastOpenedAt: { gte: new Date(Date.now() - BLIND_DISPATCH_GAP_MS) } },
    });
    if (recent) throw new OrderQueueError("Ya despachaste hace un momento (¿doble pisotón?)", 409);
  }
  const { rows } = await loadOrderQueue();
  const head = rows[0];
  if (!head) throw new OrderQueueError("La fila está vacía", 404);
  if (
    (expect.orderId != null && expect.orderId !== head.id) ||
    (expect.opened != null && expect.opened !== head.openedCount)
  ) {
    throw new OrderQueueError("La fila cambió: revisa quién sigue", 409);
  }

  const now = new Date();
  const current = await prisma.liveStreamOrder.findUnique({
    where: { id: head.id },
    select: { statusHistory: true, lastOpenedAt: true },
  });
  const history = historyOf(current?.statusHistory ?? null);
  const written = await prisma.liveStreamOrder.updateMany({
    where: { id: head.id, openedCount: head.openedCount, status: "PENDING" },
    data: {
      openedCount: packsOf(head),
      lastOpenedAt: now,
      status: "OPENED",
      statusHistory: [
        ...history,
        { from: "PENDING", status: "OPENED", at: now.toISOString(), by },
      ].slice(-50) as Prisma.InputJsonValue,
    },
  });
  if (written.count === 0) throw new OrderQueueError("La fila cambió: revisa quién sigue", 409);

  // Sus demás órdenes se quedan en SU lugar (dueño 2026-12-22): sin esto, al despachar la primera, el lugar de la persona
  // pasaba a ser la hora de su siguiente compra y alguien que compró en medio se le metía entre sus órdenes.
  const group = queueGroups(rows)[0];
  const rest = group && group.rows[0]?.id === head.id ? group.rows.slice(1).map((row) => row.id) : [];
  if (rest.length) {
    await prisma.liveStreamOrder.updateMany({ where: { id: { in: rest }, status: "PENDING" }, data: { queueKey: group.key } });
  }

  const following = rows[1];
  const turn = following ? makeAnnounce("turn", following) : null;
  await updateControl(token, (control) => {
    control.undo.push({
      orderId: head.id,
      prevOpened: head.openedCount,
      prevStatus: "PENDING",
      prevLastOpenedAt: current?.lastOpenedAt?.toISOString() ?? null,
      at: now.toISOString(),
    });
    if (turn) control.announce = turn;
  });

  return { orderId: head.id, username: head.username, done: true };
}

/**
 * Despacha UNA orden por id (no tiene que ser la cabeza de la fila): la usa el
 * duelo 1vs1 al terminar, porque sus peleadores quedaron fijos aunque un VIP
 * se haya metido antes en la fila. Si la orden ya no está pendiente (la
 * despacharon a mano), no hace nada. Queda en el "deshacer" de la fila.
 */
export async function dispatchOrderById(token: string, orderId: number, by = "Duelo") {
  const order = await prisma.liveStreamOrder.findUnique({
    where: { id: orderId },
    select: { id: true, status: true, quantity: true, productName: true, openedCount: true, statusHistory: true, lastOpenedAt: true },
  });
  if (!order || order.status !== "PENDING") return false;
  const now = new Date();
  const written = await prisma.liveStreamOrder.updateMany({
    where: { id: order.id, status: "PENDING" },
    data: {
      openedCount: packsOf(order),
      lastOpenedAt: now,
      status: "OPENED",
      statusHistory: [
        ...historyOf(order.statusHistory),
        { from: "PENDING", status: "OPENED", at: now.toISOString(), by },
      ].slice(-50) as Prisma.InputJsonValue,
    },
  });
  if (written.count === 0) return false;
  await updateControl(token, (control) => {
    control.undo.push({
      orderId: order.id,
      prevOpened: order.openedCount,
      prevStatus: "PENDING",
      prevLastOpenedAt: order.lastOpenedAt?.toISOString() ?? null,
      at: now.toISOString(),
    });
  });
  return true;
}

/** Deshace el último paso: la orden vuelve a la fila (o el último cambio del panel). */
export async function undoLastPack(token: string, by = "Fila") {
  let step: UndoEntry | undefined;
  await updateControl(token, (control) => {
    step = control.undo.pop();
    // El aviso de turno que disparó ese paso ya no aplica.
    if (step) control.announce = null;
  });
  if (!step) throw new OrderQueueError("No hay nada que deshacer", 404);
  const order = await prisma.liveStreamOrder.findUnique({
    where: { id: step.orderId },
    select: { status: true, statusHistory: true, username: true },
  });
  if (order) {
    const statusChanged = order.status !== step.prevStatus;
    await prisma.liveStreamOrder.update({
      where: { id: step.orderId },
      data: {
        openedCount: step.prevOpened,
        lastOpenedAt: step.prevLastOpenedAt ? new Date(step.prevLastOpenedAt) : null,
        status: step.prevStatus,
        ...(statusChanged
          ? {
              statusHistory: [
                ...historyOf(order.statusHistory),
                { from: order.status, status: step.prevStatus, at: new Date().toISOString(), by: `${by} (deshacer)` },
              ].slice(-50) as Prisma.InputJsonValue,
            }
          : {}),
      },
    });
  }
  return { orderId: step.orderId, username: order?.username ?? null, opened: step.prevOpened };
}

/**
 * Aviso grande en el overlay:
 *   turn → "Turno de" la orden actual · next → "Prepárate" al siguiente
 *   hit  → "¡Hit!" para quien era el último sobre abierto (aunque su orden ya
 *          haya salido de la fila al abrir el último sobre)
 */
export async function announceQueue(token: string, kind: "turn" | "next" | "hit") {
  let target:
    | { username: string; avatarUrl: string | null; quantity: number; productName: string; vip: boolean; rank?: QueueRank | null }
    | undefined;
  if (kind === "hit") {
    // El hit es de la orden que estás abriendo AHORA (la cabeza de la fila);
    // si la fila ya está vacía, de la última que despachaste.
    target = (await loadOrderQueue()).rows[0];
    if (!target) {
      const liveId = await getCurrentLiveId();
      const last = liveId
        ? await prisma.liveStreamOrder.findFirst({
            where: { platform: PLATFORM, liveId, lastOpenedAt: { not: null }, status: { not: "REJECTED" } },
            orderBy: { lastOpenedAt: "desc" },
            select: QUEUE_SELECT,
          })
        : null;
      if (last) target = { ...last, vip: (await getVipMatcher())(last), rank: (await getQueueRankMatcher())(last) };
    }
  } else {
    const { rows } = await loadOrderQueue();
    target = kind === "turn" ? rows[0] : rows[1];
  }
  if (!target) {
    throw new OrderQueueError(kind === "next" ? "No hay nadie después" : "La fila está vacía", 404);
  }
  const announce = makeAnnounce(kind, target);
  await updateControl(token, (control) => {
    control.announce = announce;
  });
  return announce;
}

/**
 * Vista de la fila en el overlay:
 *   "off" | "mini" | "list" | "avatars" | "carousel" → esa vista
 *   "toggle" → oculta / vuelve a la última visible
 *   "cycle"  → mini → lista → avatares → carrusel → mini (y la prende si estaba oculta)
 */
const QUEUE_VIEW_CYCLE: Record<Exclude<LiveOverlayQueueView, "off">, Exclude<LiveOverlayQueueView, "off">> = {
  mini: "list",
  list: "avatars",
  avatars: "carousel",
  carousel: "mini",
};

export async function setQueueView(token: string, view: LiveOverlayQueueView | "toggle" | "cycle") {
  let next: LiveOverlayQueueView = "off";
  await updateControl(token, (control) => {
    if (view === "toggle") next = control.view === "off" ? control.lastView : "off";
    else if (view === "cycle") next = QUEUE_VIEW_CYCLE[control.view === "off" ? control.lastView : control.view];
    else next = view;
    control.view = next;
    if (next !== "off") control.lastView = next;
  });
  return next;
}

/**
 * Dónde va la fila en el overlay:
 *   "left" | "right"  → lado de la columna (lista / avatares)
 *   "top" | "bottom"  → franja mini arriba / abajo
 *   "flip"            → voltea lo que se esté viendo (o la última vista visible)
 */
export async function setQueuePosition(
  token: string,
  position: LiveOverlayQueuePosition | "flip"
): Promise<QueueLayout> {
  const control = await updateControl(token, (c) => {
    if (position === "left" || position === "right") c.side = position;
    else if (position === "top" || position === "bottom") c.strip = position;
    else if ((c.view !== "off" ? c.view : c.fichas !== "off" ? c.fichas : c.sobres !== "off" ? c.sobres : c.lastView) === "mini") c.strip = c.strip === "top" ? "bottom" : "top";
    else c.side = c.side === "left" ? "right" : "left";
  });
  return layoutOf(control);
}

/**
 * Tablero "fila completa" en el stream (toda la fila en páginas, para que la
 * gente vea cuándo le toca). show: true lo lanza (o reinicia), false lo quita,
 * "toggle" alterna. Dura una pasada por todas las páginas y se oculta solo.
 * `of` = el de la fila de fichas o el top de sobres; solo cabe uno: el que se pide quita al otro.
 */
export async function setQueueBoard(token: string, show: boolean | "toggle", of?: LiveOverlayQueueOther): Promise<QueueLayout> {
  const total = of ? (await OTHERS[of].load()).length : (await loadOrderQueue()).rows.length;
  let wanted = false;
  const control = await updateControl(token, (c) => {
    wanted = show === "toggle" ? !boardUntilOf(c, of) : show;
    // Fila vacía: no hay nada que mostrar.
    c.board =
      wanted && total
        ? { id: randomUUID().slice(0, 12), at: new Date().toISOString(), durationMs: queueBoardDurationMs(total), ...(of ? { of } : {}) }
        : null;
  });
  if (wanted && !total) throw new OrderQueueError(of ? OTHERS[of].empty : "La fila está vacía", 404);
  return layoutOf(control);
}

/**
 * Tras registrar órdenes nuevas: si un VIP, Yonko o el Rey se saltó a alguien que compró
 * antes, aviso «se adelanta» (con su título y color). Devuelve true si avisó.
 */
export async function announceVipJumps(token: string, newOrderIds: number[]): Promise<boolean> {
  if (!newOrderIds.length) return false;
  const { rows } = await loadOrderQueue();
  const jumped = rows.filter(
    (row) =>
      queueLevel(row) > 0 &&
      newOrderIds.includes(row.id) &&
      // Se saltó a alguien que esperaba (la orden que ya estás abriendo no cuenta): Rey > Yonko > VIP > el resto.
      rows.some(
        (other) => queueLevel(other) < queueLevel(row) && other.openedCount === 0 && other.createdAt.getTime() < row.createdAt.getTime()
      )
  );
  const latest = jumped[jumped.length - 1];
  if (!latest) return false;
  const announce = makeAnnounce("vip", latest);
  await updateControl(token, (control) => {
    control.announce = announce;
  });
  return true;
}

/**
 * Anuncio de agradecimiento en el overlay (suscripción con confeti, propina).
 * Se encola: el overlay los muestra uno por uno.
 */
export async function announceShoutout(
  token: string,
  input: Omit<LiveOverlayShoutout, "id" | "at" | "amount" | "plan"> & { amount?: number | null; plan?: string | null }
) {
  const shoutout: LiveOverlayShoutout = {
    id: randomUUID().slice(0, 12),
    kind: input.kind,
    username: input.username,
    avatarUrl: input.avatarUrl || null,
    amount: input.amount ?? null,
    plan: input.plan ?? null,
    ...(input.kind === "trade"
      ? { to: input.to ?? null, toAvatarUrl: input.toAvatarUrl ?? null, cards: input.cards ?? [], cardCount: input.cardCount ?? 0 }
      : {}),
    at: new Date().toISOString(),
  };
  await updateControl(token, (control) => {
    control.shoutouts = [...recentShoutouts(control.shoutouts), shoutout].slice(-SHOUTOUTS_MAX);
  });
  return shoutout;
}

/**
 * Momento del ranking en el overlay (Rey de los Piratas / Yonko compró o entró; ver lib/ranking/momentsServer.ts).
 * Se encola: el overlay los muestra uno por uno.
 */
export async function announceRankMoment(token: string, input: Omit<LiveOverlayRankMoment, "id" | "at">) {
  const moment: LiveOverlayRankMoment = { ...input, id: randomUUID().slice(0, 12), at: new Date().toISOString() };
  await updateControl(token, (control) => {
    control.rankMoments = [...recentRankMoments(control.rankMoments), moment].slice(-RANK_MOMENTS_MAX);
  });
  return moment;
}

/**
 * Guarda un cambio hecho a mano en el panel (Despachar / Regresar a la fila /
 * Rechazar) para que "Deshacer" también lo revierta.
 */
export async function recordQueueStep(
  token: string,
  step: { orderId: number; prevOpened: number; prevStatus: LiveStreamOrderStatusValue; prevLastOpenedAt: Date | null }
) {
  await updateControl(token, (control) => {
    control.undo.push({
      orderId: step.orderId,
      prevOpened: step.prevOpened,
      prevStatus: step.prevStatus,
      prevLastOpenedAt: step.prevLastOpenedAt?.toISOString() ?? null,
      at: new Date().toISOString(),
    });
  });
}

// ─── Acomodar a mano (arrastrar en el panel) ──────────────────────────────

/**
 * Mueve a la PERSONA de esa orden (todas sus órdenes juntas) justo después de la persona de `afterOrderId` (null = al
 * principio). Guarda su lugar en `queueKey` de todas sus órdenes, a la mitad entre las personas vecinas: lo demás no se
 * toca y las órdenes nuevas se siguen acomodando solas (Rey → Yonko → VIP → el que compró primero) alrededor.
 */
export async function moveQueueOrder(orderId: number, afterOrderId: number | null) {
  const { rows } = await loadOrderQueue();
  const groups = queueGroups(rows);
  const moved = groups.find((group) => group.rows.some((row) => row.id === orderId));
  if (!moved) throw new OrderQueueError("Esa orden ya no está en la fila", 404);
  const position = () => rows.findIndex((row) => row.id === moved.rows[0].id) + 1;
  // Soltarla junto a sus propias órdenes = no se mueve.
  if (afterOrderId != null && moved.rows.some((row) => row.id === afterOrderId)) return { orderId, position: position() };
  const rest = groups.filter((group) => group !== moved);
  const index = afterOrderId == null ? 0 : rest.findIndex((group) => group.rows.some((row) => row.id === afterOrderId)) + 1;
  if (afterOrderId != null && index === 0) throw new OrderQueueError("La fila cambió: vuelve a intentarlo", 409);
  const prevKey = rest[index - 1]?.key ?? null;
  const nextKey = rest[index]?.key ?? null;
  const key =
    prevKey !== null && nextKey !== null
      ? (prevKey + nextKey) / 2
      : prevKey !== null
        ? prevKey + MANUAL_GAP
        : nextKey !== null
          ? nextKey - MANUAL_GAP
          : moved.key;
  const newPosition = rest.slice(0, index).reduce((n, group) => n + group.rows.length, 0) + 1;

  if ((prevKey !== null && key <= prevKey) || (nextKey !== null && key >= nextKey)) {
    // Sin espacio entre los vecinos (misma llave): renumera a todas las personas.
    const ordered = [...rest.slice(0, index), moved, ...rest.slice(index)];
    const base = ordered[0].key;
    await prisma.$transaction(
      ordered.map((group, i) =>
        prisma.liveStreamOrder.updateMany({
          where: { id: { in: group.rows.map((row) => row.id) } },
          data: { queueKey: base + i * MANUAL_GAP },
        })
      )
    );
    return { orderId, position: newPosition };
  }
  await prisma.liveStreamOrder.updateMany({ where: { id: { in: moved.rows.map((row) => row.id) } }, data: { queueKey: key } });
  return { orderId, position: newPosition };
}

/**
 * «Mandar al final de la fila» (⋯ de la orden, dueño 2026-12-23): la persona de esa orden (con todas sus órdenes) queda
 * detrás de la última persona de la fila. Las compras que lleguen después se siguen acomodando solas (una normal queda
 * detrás; Rey, Yonko o VIP se adelantan como siempre).
 */
export async function moveQueueOrderToEnd(orderId: number) {
  const { rows } = await loadOrderQueue();
  const groups = queueGroups(rows);
  const moved = groups.find((group) => group.rows.some((row) => row.id === orderId));
  if (!moved) throw new OrderQueueError("Esa orden ya no está en la fila", 404);
  const last = groups.filter((group) => group !== moved).at(-1);
  if (!last) return { orderId, position: 1 };
  return moveQueueOrder(orderId, last.rows[last.rows.length - 1].id);
}

/**
 * Quita todo lo acomodado a mano en el live actual: vuelve al orden automático. Menos a la persona que estás atendiendo
 * (dueño 2026-12-22): si ya le despachaste una orden y le quedan otras que compró antes, siguen en el lugar de su primera
 * orden (la automática de la despachada), así «Orden automático» no la separa.
 */
/** La última orden despachada del live (= a quién estás atendiendo) y su comprador. */
export async function attendedBuyer(liveId: string) {
  const last = await prisma.liveStreamOrder.findFirst({
    where: { platform: PLATFORM, liveId, status: "OPENED", lastOpenedAt: { not: null } },
    orderBy: { lastOpenedAt: "desc" },
    select: { userId: true, username: true, createdAt: true, lastOpenedAt: true },
  });
  return { last, buyer: last ? queueBuyerKey(last) : null };
}

export async function resetQueueOrder() {
  const liveId = await getCurrentLiveId();
  if (!liveId) return { count: 0 };
  const { last, buyer } = await attendedBuyer(liveId);
  const pending = await prisma.liveStreamOrder.findMany({
    where: { platform: PLATFORM, liveId, status: "PENDING" },
    select: { id: true, userId: true, username: true, createdAt: true, queueKey: true },
  });
  const keep =
    last?.lastOpenedAt && buyer
      ? pending.filter((row) => queueBuyerKey(row) === buyer && row.createdAt <= last.lastOpenedAt!).map((row) => row.id)
      : [];
  const { count } = await prisma.liveStreamOrder.updateMany({
    where: { platform: PLATFORM, liveId, status: "PENDING", queueKey: { not: null }, id: { notIn: keep } },
    data: { queueKey: null },
  });
  if (last && keep.length) {
    const [isVip, rankOf] = await Promise.all([getVipMatcher(), getQueueRankMatcher()]);
    const key = autoQueueKey({ createdAt: last.createdAt, vip: isVip(last), rank: rankOf(last) });
    await prisma.liveStreamOrder.updateMany({ where: { id: { in: keep } }, data: { queueKey: key } });
  }
  return { count };
}

// ─── VIPs (panel) ─────────────────────────────────────────────────────────

/** userIds con los que se ha visto ese nombre (órdenes y chat), del más usado al menos. */
async function userIdsForName(username: string): Promise<string[]> {
  const where = { platform: PLATFORM, username: { equals: username, mode: "insensitive" as const }, userId: { not: null } };
  const [orders, events] = await Promise.all([
    prisma.liveStreamOrder.groupBy({ by: ["userId"], where, _count: true }),
    prisma.liveStreamEvent.groupBy({ by: ["userId"], where, _count: true }),
  ]);
  const counts = new Map<string, number>();
  for (const row of [...orders, ...events]) {
    if (row.userId) counts.set(row.userId, (counts.get(row.userId) ?? 0) + row._count);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
}

/**
 * Agrega un VIP. Sin `userId`, lo busca por el nombre en las órdenes y el chat
 * guardados: si hay uno, lo usa; si no aparece, queda por nombre; si el nombre
 * lo usaron varias cuentas, pide elegir (409).
 */
export async function addVip(input: { username: string; userId?: string | null; until?: unknown; by?: string }) {
  const username = input.username.trim().replace(/^@/, "");
  if (!username) throw new OrderQueueError("Falta el nombre", 400);
  let userId = input.userId?.trim() || null;
  if (!userId) {
    const ids = await userIdsForName(username);
    if (ids.length > 1) {
      throw new OrderQueueError(`Varias cuentas se han llamado “${username}”: agrégalo desde una de sus órdenes`, 409);
    }
    userId = ids[0] ?? null;
  }
  const until = parseVipUntil(input.until);
  const existing = await prisma.liveStreamVip.findFirst({
    where: userId
      ? { platform: PLATFORM, userId }
      : { platform: PLATFORM, userId: null, username: { equals: username, mode: "insensitive" } },
  });
  const vip = existing
    ? await prisma.liveStreamVip.update({ where: { id: existing.id }, data: { username, until } })
    : await prisma.liveStreamVip.create({
        data: { platform: PLATFORM, userId, username, until, createdBy: input.by ?? null },
      });
  invalidateVipCache();
  return vip;
}

/** Quita un VIP (por id, o por la cuenta/nombre de una orden). */
export async function removeVip(input: { id?: number | null; userId?: string | null; username?: string | null }) {
  const name = input.username ? normalizeVipName(input.username) : null;
  const rows = await prisma.liveStreamVip.findMany({ where: { platform: PLATFORM } });
  const targets = rows.filter((vip) =>
    input.id
      ? vip.id === input.id
      : (input.userId && vip.userId === input.userId) ||
        (name !== null && (!vip.userId || !input.userId) && normalizeVipName(vip.username) === name)
  );
  if (!targets.length) throw new OrderQueueError("No está en la lista de VIPs", 404);
  await prisma.liveStreamVip.deleteMany({ where: { id: { in: targets.map((vip) => vip.id) } } });
  invalidateVipCache();
  return { removed: targets.length };
}
