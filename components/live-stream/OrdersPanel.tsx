"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Bell,
  BellOff,
  Check,
  Crown,
  GripVertical,
  MessageSquare,
  Package,
  PackageOpen,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Plus,
  RotateCcw,
  ShoppingBag,
  X,
} from "lucide-react";
import OrderDetailDialog from "@/components/live-stream/OrderDetailDialog";
import { Avatar, EmptyState, IconButton, money, timeOf } from "@/components/live-stream/ui";
import { playOverlaySfx, unlockOverlayAudio } from "@/lib/live-overlay/sfx";
import {
  LIVE_STREAM_ORDER_STATUS_LABEL,
  isPlatformVoided,
  type LiveStreamOrderStatusValue,
} from "@/lib/live-stream/types";

/**
 * Órdenes del stream y su fila (quién sigue para despachar su orden): controles de
 * la fila, vista del overlay (oculta/mini/lista), lista completa con filtros,
 * despachar/rechazar/regresar a la fila, orden manual, VIPs (agregar/quitar) y
 * acomodar la fila a mano (arrastrar ⠿).
 *
 *   OrdersTab        → la pestaña "Compras" de /admin/live-stream (recibe los datos)
 *   LiveOrdersPanel  → lo mismo, autónomo (consulta cada 2 s): pestaña del Live Desk
 */

export type Order = {
  id: number;
  username: string;
  userId: string | null;
  avatarUrl: string | null;
  productName: string;
  quantity: number;
  status: LiveStreamOrderStatusValue;
  note: string | null;
  externalOrderId: string | null;
  priceCents: number | null;
  currency: string | null;
  firstPurchase: boolean | null;
  /** "live" (aviso en vivo), "backfill" (recuperada de la lista) o "manual". */
  origin: string;
  orderNumber: string | null;
  platformStatus: string | null;
  paymentStatus: string | null;
  /** Sobres ya abiertos (0..packs). */
  openedCount: number;
  /** Sobres de la orden (cantidad × "(N Sobres)" del producto). */
  packs: number;
  /** Cliente VIP (tabla LiveStreamVip): se salta la fila. */
  vip: boolean;
  /** Acomodada a mano en la fila (arrastrada). */
  manual?: boolean;
  /** Lugar en la fila del live actual (1 = la que se abre ahora) o null. */
  queuePosition: number | null;
  createdAt: string;
};

export type QueueInfo = {
  liveId: string | null;
  total: number;
  view: "off" | "mini" | "list" | "avatars" | null;
  /** Lado de la columna (lista / avatares) en el overlay. */
  side?: "left" | "right";
  /** Franja mini arriba o abajo. */
  strip?: "top" | "bottom";
  /** Hasta cuándo se ve el tablero "fila completa" en el stream (ISO) o null. */
  boardUntil?: string | null;
  /** Hay órdenes acomodadas a mano. */
  manual?: boolean;
};

export type Vip = {
  id: number;
  userId: string | null;
  username: string;
  /** Cancelada con acceso hasta (ISO) o null. */
  until: string | null;
  createdBy: string | null;
  /** Vigente (sin `until` o antes de esa fecha). */
  active: boolean;
};

const STATUS_STYLE: Record<LiveStreamOrderStatusValue, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  OPENED: "bg-emerald-100 text-emerald-800",
  REJECTED: "bg-slate-200 text-slate-500 line-through",
};

export const ACTIVE_STATUSES: LiveStreamOrderStatusValue[] = ["PENDING"];


export type Act = (payload: Record<string, unknown>, key: string) => Promise<boolean>;

const ORDER_FILTERS = [
  ["active", "En fila"],
  ["OPENED", "Despachadas"],
  ["REJECTED", "Rechazadas"],
  ["all", "Todas"],
] as const;

/** En fila: en el orden real (VIP → el que compró primero, salvo lo acomodado a mano). */
const byQueue = (a: Order, b: Order) =>
  (a.queuePosition ?? Number.MAX_SAFE_INTEGER) - (b.queuePosition ?? Number.MAX_SAFE_INTEGER) ||
  a.createdAt.localeCompare(b.createdAt) ||
  a.id - b.id;

export function OrdersTab({
  orders,
  queue,
  vips = [],
  counts,
  act,
  busy,
  liveId,
  onOpen,
}: {
  orders: Order[];
  queue: QueueInfo;
  vips?: Vip[];
  counts: Record<string, number>;
  act: Act;
  busy: string | null;
  liveId: string | null;
  onOpen: (orderId: number) => void;
}) {
  const [filter, setFilter] = useState<(typeof ORDER_FILTERS)[number][0]>("active");
  const [byBuyer, setByBuyer] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showVips, setShowVips] = useState(false);

  const sold = orders.filter((order) => order.status !== "REJECTED" && !isPlatformVoided(order));
  const totalCents = sold.reduce((sum, order) => sum + (order.priceCents ?? 0), 0);
  const currency = sold.find((order) => order.currency)?.currency ?? null;

  const visible = orders.filter((order) =>
    filter === "all" ? true : filter === "active" ? ACTIVE_STATUSES.includes(order.status) : order.status === filter
  );
  if (filter === "active") visible.sort(byQueue);
  const head = orders.find((order) => order.queuePosition === 1) ?? null;
  const following = orders.find((order) => order.queuePosition === 2) ?? null;

  const groups = useMemo(() => {
    const map = new Map<string, Order[]>();
    for (const order of visible) {
      const key = order.username.toLowerCase();
      map.set(key, [...(map.get(key) ?? []), order]);
    }
    return Array.from(map.values());
  }, [visible]);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {ORDER_FILTERS.map(([key, label]) => {
          const count = key === "all" ? orders.length : counts[key] ?? 0;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                filter === key ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"
              }`}
            >
              {label}
              <span className="opacity-60">{count}</span>
            </button>
          );
        })}
        <div className="ml-auto flex gap-1.5">
          <button
            type="button"
            onClick={() => setByBuyer((on) => !on)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              byBuyer ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"
            }`}
          >
            Por comprador
          </button>
          <button
            type="button"
            onClick={() => setShowVips((on) => !on)}
            className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
              showVips ? "bg-amber-400 text-amber-950" : "bg-white text-slate-600 ring-1 ring-slate-200"
            }`}
          >
            <Crown className="h-3.5 w-3.5" /> VIPs
            <span className="opacity-60">{vips.filter((vip) => vip.active).length}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((on) => !on)}
            className="flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200"
          >
            <Plus className="h-3.5 w-3.5" /> Manual
          </button>
        </div>
      </div>

      <div className="grid grid-cols-[1fr_1.7fr_1fr] gap-2">
        {[
          ["Órdenes", String(sold.length)],
          ["Vendido", money(totalCents, currency)],
          ["En fila", String(queue.total)],
        ].map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white px-3 py-2">
            <span className="text-xs text-slate-500">{label}</span>
            <span className="truncate text-base font-black tabular-nums text-slate-900 sm:text-lg">{value}</span>
          </div>
        ))}
      </div>

      <QueueControls queue={queue} head={head} following={following} act={act} busy={busy} />

      {showVips && <VipManager vips={vips} act={act} busy={busy} />}

      {showAdd && <AddOrderForm act={act} busy={busy} liveId={liveId} onDone={() => setShowAdd(false)} />}

      {filter === "active" && !byBuyer && queue.total > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <GripVertical className="h-3.5 w-3.5" /> Arrastra para cambiar el orden de la fila
          </span>
          {queue.manual ? (
            <button
              type="button"
              disabled={busy === "queue-reset-order"}
              onClick={() => act({ action: "queue_reset_order" }, "queue-reset-order")}
              className="flex items-center gap-1 rounded-full bg-white px-3 py-1 font-semibold text-slate-600 ring-1 ring-slate-200 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Orden automático
            </button>
          ) : null}
        </div>
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="Sin compras aquí"
          text="Cuando alguien compre en el live («X purchased “…”») aparecerá en esta cola."
        />
      ) : byBuyer ? (
        <div className="grid gap-3 md:grid-cols-2">
          {groups.map((group) => (
            <div key={group[0].username} className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3">
              <div className="flex items-center gap-2">
                <Avatar name={group[0].username} url={group[0].avatarUrl} />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-bold text-slate-900">{group[0].username}</span>
                  <span className="text-xs text-slate-500">
                    {group.reduce((sum, order) => sum + order.quantity, 0)} artículo(s)
                  </span>
                </div>
              </div>
              {group.map((order) => (
                <OrderRow key={order.id} order={order} act={act} busy={busy} onOpen={onOpen} compact />
              ))}
            </div>
          ))}
        </div>
      ) : filter === "active" ? (
        <>
          <SortableQueue
            orders={visible.filter((order) => order.queuePosition !== null)}
            act={act}
            busy={busy}
            onOpen={onOpen}
          />
          {/* En PENDING pero fuera de la fila (ej. cancelada en Palmstreet): no se arrastran. */}
          {visible.some((order) => order.queuePosition === null) ? (
            <ol className="flex flex-col gap-2">
              {visible
                .filter((order) => order.queuePosition === null)
                .map((order) => (
                  <li key={order.id}>
                    <OrderRow order={order} act={act} busy={busy} onOpen={onOpen} />
                  </li>
                ))}
            </ol>
          ) : null}
        </>
      ) : (
        <ol className="flex flex-col gap-2">
          {visible.map((order, index) => (
            <li key={order.id}>
              <OrderRow order={order} act={act} busy={busy} onOpen={onOpen} position={index + 1} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

const QUEUE_VIEWS = [
  ["off", "Oculta"],
  ["mini", "Mini"],
  ["list", "Lista"],
  ["avatars", "Avatares"],
] as const;

const QUEUE_SIDE_POSITIONS = [
  ["left", "Izquierda", PanelLeft],
  ["right", "Derecha", PanelRight],
] as const;

const QUEUE_STRIP_POSITIONS = [
  ["top", "Arriba", PanelTop],
  ["bottom", "Abajo", PanelBottom],
] as const;

/** Fila del stream: quién va, despachar / deshacer, avisos y vista del overlay. */
function QueueControls({
  queue,
  head,
  following,
  act,
  busy,
}: {
  queue: QueueInfo;
  head: Order | null;
  following: Order | null;
  act: Act;
  busy: string | null;
}) {
  const loading = busy?.startsWith("queue") ?? false;
  const boardOn = Boolean(queue.boardUntil && Date.parse(queue.boardUntil) > Date.now());
  const small =
    "flex h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200 disabled:opacity-40";
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Fila del stream</span>
          <span className="text-xs text-slate-400">VIP primero; luego el que compró primero (o como la acomodes ⠿).</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
            {QUEUE_VIEWS.map(([view, label]) => (
              <button
                key={view}
                type="button"
                disabled={loading || queue.view === null}
                onClick={() => act({ action: "queue_view", view }, `queue-view-${view}`)}
                className={`rounded-lg px-3 py-1 text-xs font-bold ${
                  queue.view === view ? "bg-slate-900 text-white" : "text-slate-600"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {/* Dónde va: columna izquierda/derecha, o franja arriba/abajo */}
          {queue.view && queue.view !== "off" ? (
            <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
              {(queue.view === "mini" ? QUEUE_STRIP_POSITIONS : QUEUE_SIDE_POSITIONS).map(([position, label, Icon]) => {
                const active = queue.view === "mini" ? (queue.strip ?? "top") === position : (queue.side ?? "right") === position;
                return (
                  <button
                    key={position}
                    type="button"
                    disabled={loading}
                    title={label}
                    onClick={() => act({ action: "queue_position", position }, `queue-pos-${position}`)}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${
                      active ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200" : "text-slate-500"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>

      {head ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Avatar name={head.username} url={head.avatarUrl} size={40} />
            <div className="flex min-w-0 flex-col">
              <span className="text-xs font-semibold uppercase text-slate-500">Ahora</span>
              <span className="truncate font-black text-slate-900">
                {head.vip && "👑 "}
                {head.username}
              </span>
              <span className="truncate text-sm text-slate-600">
                {head.quantity > 1 ? `${head.quantity}× ` : ""}
                {head.productName}
              </span>
              {following && (
                <span className="truncate text-xs text-slate-400">
                  Sigue: {following.vip && "👑 "}
                  {following.username}
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {/* La orden se despacha completa (aunque el producto traiga varios sobres). */}
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                act({ action: "queue_dispatch", orderId: head.id, opened: head.openedCount }, "queue-dispatch")
              }
              className="flex h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white active:bg-slate-800 disabled:opacity-40"
            >
              <PackageOpen className="h-4 w-4" /> Despachar orden
            </button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-400">La fila está vacía.</p>
      )}

      <div className="flex flex-wrap gap-1.5">
        <button type="button" disabled={loading} onClick={() => act({ action: "queue_undo" }, "queue-undo")} className={small}>
          <RotateCcw className="h-3.5 w-3.5" /> Deshacer
        </button>
        <button
          type="button"
          disabled={loading || !head}
          onClick={() => act({ action: "queue_announce", kind: "turn" }, "queue-turn")}
          className={small}
        >
          📣 Turno
        </button>
        <button
          type="button"
          disabled={loading || !following}
          onClick={() => act({ action: "queue_announce", kind: "next" }, "queue-next")}
          className={small}
        >
          👀 Prepárate
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => act({ action: "queue_announce", kind: "hit" }, "queue-hit")}
          className={small}
        >
          🔥 Hit
        </button>
        {/* Toda la fila en el stream (páginas), para que la gente vea cuándo le toca. */}
        <button
          type="button"
          disabled={loading || (!head && !boardOn)}
          onClick={() => act({ action: "queue_board", show: !boardOn }, "queue-board")}
          className={`${small} ${boardOn ? "!bg-slate-900 !text-white !ring-slate-900" : ""}`}
        >
          📋 {boardOn ? "Ocultar fila completa" : "Mostrar fila completa"}
        </button>
      </div>
    </div>
  );
}

function OrderRow({
  order,
  act,
  busy,
  position,
  compact,
  onOpen,
  dragHandle,
}: {
  order: Order;
  act: Act;
  busy: string | null;
  position?: number;
  compact?: boolean;
  onOpen: (orderId: number) => void;
  /** Agarradera para arrastrar (solo en la fila). */
  dragHandle?: React.ReactNode;
}) {
  const [editingNote, setEditingNote] = useState(false);
  const [note, setNote] = useState(order.note ?? "");
  const loading = busy?.startsWith(`order-${order.id}`) ?? false;
  const setStatus = (status: LiveStreamOrderStatusValue) =>
    act({ action: "set_order_status", orderId: order.id, status }, `order-${order.id}-${status}`);

  const next: { status: LiveStreamOrderStatusValue; label: string; icon: typeof Check } | null =
    order.status === "PENDING" ? { status: "OPENED", label: "Despachar", icon: PackageOpen } : null;

  return (
    <div
      className={`flex flex-col gap-2 rounded-2xl border bg-white p-3 sm:flex-row sm:items-center ${
        order.status === "PENDING" ? "border-amber-300" : "border-slate-200"
      } ${compact ? "border-slate-100 bg-slate-50 p-2" : ""}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
      {dragHandle}
      <div
        role="button"
        tabIndex={0}
        title="Ver detalle de la orden"
        onClick={() => onOpen(order.id)}
        onKeyDown={(event) => {
          if (event.key === "Enter") onOpen(order.id);
        }}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl hover:bg-slate-50"
      >
        {position !== undefined && (
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-black text-slate-600">
            {position}
          </span>
        )}
        {!compact && <Avatar name={order.username} url={order.avatarUrl} />}
        <div className="flex min-w-0 flex-col">
          {!compact && <span className="truncate font-bold text-slate-900">{order.username}</span>}
          <span className="truncate text-sm text-slate-700">
            {order.quantity > 1 && <b>{order.quantity}× </b>}
            {order.productName}
            {order.priceCents !== null && (
              <span className="text-slate-500"> · {money(order.priceCents, order.currency)}</span>
            )}
          </span>
          <span className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
            <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS_STYLE[order.status]}`}>
              {LIVE_STREAM_ORDER_STATUS_LABEL[order.status]}
            </span>
            {order.vip && (
              <span className="rounded-full bg-amber-300 px-2 py-0.5 font-black text-amber-950">👑 VIP</span>
            )}
            {order.manual && (
              <span className="rounded-full bg-indigo-100 px-2 py-0.5 font-semibold text-indigo-700" title="Movida a mano en la fila">
                movida a mano
              </span>
            )}
            {order.firstPurchase && (
              <span className="rounded-full bg-pink-100 px-2 py-0.5 font-semibold text-pink-700">1ª compra</span>
            )}
            {!order.externalOrderId && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-500" title="Sin order_id de la plataforma">
                manual / sin verificar
              </span>
            )}
            {order.origin === "backfill" && (
              <span
                className="rounded-full bg-sky-100 px-2 py-0.5 font-semibold text-sky-700"
                title="No llegó el aviso en vivo (la extensión no estaba leyendo); se recuperó de la lista de órdenes de Palmstreet"
              >
                recuperada
              </span>
            )}
            {isPlatformVoided(order) && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700" title={`Palmstreet: ${[order.platformStatus, order.paymentStatus].filter(Boolean).join(" / ")}`}>
                cancelada en Palmstreet
              </span>
            )}
            {timeOf(order.createdAt)}
            {order.note && !editingNote && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setEditingNote(true);
                }}
                className="italic text-slate-500"
              >
                “{order.note}”
              </button>
            )}
          </span>
          {editingNote && (
            <form
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
              className="mt-1 flex gap-1"
              onSubmit={async (event) => {
                event.preventDefault();
                if (await act({ action: "set_order_note", orderId: order.id, note }, `order-${order.id}-note`)) {
                  setEditingNote(false);
                }
              }}
            >
              <input
                autoFocus
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Nota (ej. pagó envío)"
                className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 px-2 text-sm"
              />
              <button type="submit" className="rounded-lg bg-slate-900 px-2 text-xs font-bold text-white">
                Guardar
              </button>
            </form>
          )}
        </div>
      </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {next && (
          <button
            type="button"
            disabled={loading}
            onClick={() => setStatus(next.status)}
            className="flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-sm font-bold text-white active:bg-slate-800 disabled:opacity-40"
          >
            <next.icon className="h-4 w-4" />
            {next.label}
          </button>
        )}
        {order.status !== "PENDING" && (
          <IconButton title="Regresar a la fila" disabled={loading} onClick={() => setStatus("PENDING")}>
            <RotateCcw className="h-4 w-4" />
          </IconButton>
        )}
        {order.status === "PENDING" && (
          <IconButton title="Rechazar" disabled={loading} onClick={() => setStatus("REJECTED")}>
            <X className="h-4 w-4" />
          </IconButton>
        )}
        <IconButton
          title={order.vip ? "Quitar de VIPs" : "Hacer VIP (sus órdenes se saltan la fila)"}
          disabled={busy?.startsWith("vip") ?? false}
          onClick={() =>
            act(
              order.vip
                ? { action: "vip_remove", userId: order.userId, username: order.username }
                : { action: "vip_add", userId: order.userId, username: order.username },
              `vip-${order.id}`
            )
          }
        >
          <Crown className={`h-4 w-4 ${order.vip ? "fill-amber-400 text-amber-500" : ""}`} />
        </IconButton>
        {!editingNote && (
          <IconButton title="Nota" disabled={loading} onClick={() => setEditingNote(true)}>
            <MessageSquare className="h-4 w-4" />
          </IconButton>
        )}
      </div>
    </div>
  );
}

/**
 * La fila en su orden real; se acomoda arrastrando la agarradera ⠿ (mouse,
 * dedo o teclado: espacio + flechas). Mientras se guarda, se queda como la
 * dejaste (no brinca de regreso con el siguiente refresco).
 */
function SortableQueue({
  orders,
  act,
  busy,
  onOpen,
}: {
  orders: Order[];
  act: Act;
  busy: string | null;
  onOpen: (orderId: number) => void;
}) {
  const [pendingIds, setPendingIds] = useState<number[] | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const byId = new Map(orders.map((order) => [order.id, order]));
  const ids = pendingIds
    ? [...pendingIds.filter((id) => byId.has(id)), ...orders.map((o) => o.id).filter((id) => !pendingIds.includes(id))]
    : orders.map((order) => order.id);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const next = arrayMove(ids, ids.indexOf(Number(active.id)), ids.indexOf(Number(over.id)));
    const index = next.indexOf(Number(active.id));
    setPendingIds(next);
    void act(
      { action: "queue_move", orderId: Number(active.id), afterOrderId: index > 0 ? next[index - 1] : null },
      "queue-move"
    ).finally(() => setPendingIds(null));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="flex flex-col gap-2">
          {ids.map((id, index) => (
            <SortableOrderRow
              key={id}
              order={byId.get(id)!}
              position={index + 1}
              act={act}
              busy={busy}
              onOpen={onOpen}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}

function SortableOrderRow({
  order,
  position,
  act,
  busy,
  onOpen,
}: {
  order: Order;
  position: number;
  act: Act;
  busy: string | null;
  onOpen: (orderId: number) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: order.id,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "relative z-10 rounded-2xl opacity-95 shadow-xl ring-2 ring-slate-900/20" : ""}
    >
      <OrderRow
        order={order}
        act={act}
        busy={busy}
        onOpen={onOpen}
        position={position}
        dragHandle={
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Mover la orden de ${order.username}`}
            title="Arrastra para mover"
            className="grid h-9 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing"
          >
            <GripVertical className="h-4 w-4" />
          </button>
        }
      />
    </li>
  );
}

const vipUntilLabel = (until: string) =>
  new Date(until).toLocaleDateString("es-MX", { day: "numeric", month: "short", timeZone: "America/Mexico_City" });

/** Lista de VIPs (suscriptores): agregar por nombre (con fecha opcional) y quitar. */
function VipManager({ vips, act, busy }: { vips: Vip[]; act: Act; busy: string | null }) {
  const [username, setUsername] = useState("");
  const [until, setUntil] = useState("");
  const sorted = [...vips].sort(
    (a, b) => Number(b.active) - Number(a.active) || a.username.localeCompare(b.username, "es", { sensitivity: "base" })
  );
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex min-w-0 flex-col">
        <span className="flex items-center gap-1.5 text-sm font-bold text-amber-950">
          <Crown className="h-4 w-4" /> VIPs · {vips.filter((vip) => vip.active).length} activos
        </span>
        <span className="text-xs text-amber-900/70">
          Sus órdenes se saltan la fila. Se reconocen por su cuenta de Palmstreet (aunque se cambien el nombre). Quien se
          suscribe en el live entra solo.
        </span>
      </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-900/60">Probar anuncio (sale en el stream)</span>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={busy === "shoutout-sub"}
              onClick={() => act({ action: "shoutout_test", kind: "sub" }, "shoutout-sub")}
              className="h-8 rounded-full bg-white px-3 text-xs font-semibold text-amber-900 ring-1 ring-amber-200 disabled:opacity-40"
            >
              ⭐ Suscripción
            </button>
            <button
              type="button"
              disabled={busy === "shoutout-tip"}
              onClick={() => act({ action: "shoutout_test", kind: "tip" }, "shoutout-tip")}
              className="h-8 rounded-full bg-white px-3 text-xs font-semibold text-amber-900 ring-1 ring-amber-200 disabled:opacity-40"
            >
              💸 Propina
            </button>
          </div>
        </div>
      </div>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await act({ action: "vip_add", username, until: until || null }, "vip-add")) {
            setUsername("");
            setUntil("");
          }
        }}
      >
        <input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="Usuario de Palmstreet (ej. muito.jueginho)"
          className="h-10 min-w-0 flex-1 rounded-lg border border-amber-200 bg-white px-3 text-sm"
        />
        <label className="flex h-10 items-center gap-2 rounded-lg border border-amber-200 bg-white px-3 text-xs text-slate-500">
          Hasta
          <input
            type="date"
            value={until}
            onChange={(event) => setUntil(event.target.value)}
            className="bg-transparent text-sm text-slate-800 outline-none"
            title="Solo si canceló y tiene acceso hasta una fecha"
          />
        </label>
        <button
          type="submit"
          disabled={!username.trim() || busy === "vip-add"}
          className="h-10 rounded-lg bg-amber-400 px-4 text-sm font-bold text-amber-950 disabled:opacity-40"
        >
          Agregar VIP
        </button>
      </form>
      <ul className="flex flex-wrap gap-1.5">
        {sorted.map((vip) => (
          <li
            key={vip.id}
            className={`flex items-center gap-1.5 rounded-full py-1 pl-3 pr-1 text-xs font-semibold ring-1 ${
              vip.active ? "bg-white text-slate-800 ring-amber-200" : "bg-slate-100 text-slate-400 ring-slate-200 line-through"
            }`}
            title={vip.userId ? `userId ${vip.userId}` : "Sin cuenta todavía: se reconoce por el nombre"}
          >
            {vip.username}
            {vip.until ? (
              <span className="rounded-full bg-amber-100 px-1.5 text-[10px] text-amber-800">hasta {vipUntilLabel(vip.until)}</span>
            ) : null}
            {!vip.userId ? <span className="rounded-full bg-slate-100 px-1.5 text-[10px] text-slate-500">por nombre</span> : null}
            {vip.createdBy?.startsWith("Palmstreet") ? (
              <span className="rounded-full bg-emerald-100 px-1.5 text-[10px] text-emerald-700" title="Se suscribió en el live">
                auto
              </span>
            ) : null}
            <button
              type="button"
              aria-label={`Quitar a ${vip.username} de VIPs`}
              disabled={busy === `vip-del-${vip.id}`}
              onClick={() => act({ action: "vip_remove", id: vip.id }, `vip-del-${vip.id}`)}
              className="grid h-5 w-5 place-items-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AddOrderForm({ act, busy, liveId, onDone }: { act: Act; busy: string | null; liveId: string | null; onDone: () => void }) {
  const [username, setUsername] = useState("");
  const [productName, setProductName] = useState("");
  const [quantity, setQuantity] = useState(1);
  return (
    <form
      className="flex flex-col gap-2 rounded-2xl border border-dashed border-slate-300 bg-white p-3 sm:flex-row"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await act({ action: "add_order", username, productName, quantity, liveId }, "add-order")) onDone();
      }}
    >
      <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Usuario" className="h-10 flex-1 rounded-lg border border-slate-200 px-3 text-sm" />
      <input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Producto" className="h-10 flex-[2] rounded-lg border border-slate-200 px-3 text-sm" />
      <input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="h-10 w-20 rounded-lg border border-slate-200 px-3 text-sm" />
      <button type="submit" disabled={busy === "add-order"} className="h-10 rounded-lg bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-40">
        Agregar
      </button>
    </form>
  );
}

// ─── Chat ─────────────────────────────────────────────────────────────────

/** Conteos por estado para los filtros ("active" = en fila). */
export function orderCounts(orders: Order[]): Record<string, number> {
  const result: Record<string, number> = { active: 0 };
  for (const order of orders) {
    result[order.status] = (result[order.status] ?? 0) + 1;
    if (ACTIVE_STATUSES.includes(order.status)) result.active += 1;
  }
  return result;
}

const POLL_MS = 2000;
const PLATFORM = "palmstreet";

type OrdersSnapshot = { liveId: string | null; orders: Order[]; queue: QueueInfo; vips: Vip[] };

/**
 * Órdenes + fila, autónomo: consulta /api/admin/live-stream?view=orders cada
 * 2 s (solo con la pestaña visible) y manda las acciones al mismo endpoint.
 * Lo usa la pestaña "📦 Órdenes" del Live Desk.
 */
export default function LiveOrdersPanel() {
  const [data, setData] = useState<OrdersSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const [detailOrderId, setDetailOrderId] = useState<number | null>(null);
  const knownOrderIds = useRef<Set<number> | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/live-stream?platform=${PLATFORM}&view=orders`, { cache: "no-store" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`);
      const json = (await res.json()) as OrdersSnapshot;
      setData({ liveId: json.liveId, orders: json.orders, queue: json.queue, vips: json.vips ?? [] });
      setError(null);
      // Compra nueva → sonido (no en la primera carga).
      const ids = new Set(json.orders.map((order) => order.id));
      if (knownOrderIds.current && soundOn && json.orders.some((order) => !knownOrderIds.current!.has(order.id))) {
        playOverlaySfx("coin");
      }
      knownOrderIds.current = ids;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar");
    }
  }, [soundOn]);

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  const act = useCallback<Act>(
    async (payload, key) => {
      setBusy(key);
      try {
        const res = await fetch("/api/admin/live-stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ platform: PLATFORM, ...payload }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          setError(json?.error ?? `HTTP ${res.status}`);
          return false;
        }
        setError(null);
        await load();
        return true;
      } finally {
        setBusy(null);
      }
    },
    [load]
  );

  const counts = useMemo(() => orderCounts(data?.orders ?? []), [data?.orders]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-500">
          {data?.queue.liveId ? `Live ${data.queue.liveId.slice(0, 10)}…` : "Sin live detectado"}
        </span>
        <button
          type="button"
          onClick={() => {
            unlockOverlayAudio();
            setSoundOn((on) => !on);
          }}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            soundOn ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"
          }`}
        >
          {soundOn ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
          Sonido de compra
        </button>
      </div>
      {error && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {!data ? (
        <p className="py-10 text-center text-sm text-slate-400">Cargando órdenes…</p>
      ) : (
        <OrdersTab
          orders={data.orders}
          queue={data.queue}
          vips={data.vips}
          counts={counts}
          act={act}
          busy={busy}
          liveId={data.liveId}
          onOpen={setDetailOrderId}
        />
      )}
      <OrderDetailDialog
        orderId={detailOrderId}
        onClose={() => setDetailOrderId(null)}
        refreshKey={data?.orders}
        onOpenOrder={setDetailOrderId}
      />
    </div>
  );
}
