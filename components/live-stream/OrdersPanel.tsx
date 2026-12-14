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
  ListOrdered,
  MessageSquare,
  MoreHorizontal,
  PackageOpen,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Plus,
  ReceiptText,
  RotateCcw,
  ShoppingBag,
  Undo2,
  X,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import OrderDetailDialog from "@/components/live-stream/OrderDetailDialog";
import { customerHrefForViewer } from "@/lib/customers/links";
import { Avatar, EmptyState, money, timeOf } from "@/components/live-stream/ui";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { playOverlaySfx, unlockOverlayAudio } from "@/lib/live-overlay/sfx";
import {
  LIVE_STREAM_ORDER_STATUS_LABEL,
  isPlatformVoided,
  type LiveStreamOrderStatusValue,
} from "@/lib/live-stream/types";

/**
 * Órdenes del stream y su fila: tarjeta «Ahora» (Despachar / Deshacer y cómo se ve
 * la fila en el stream), lista con filtros, ⋯ por orden (rechazar, regresar, VIP,
 * nota), orden manual, VIPs (cajón) y acomodar la fila a mano (arrastrar ⠿).
 * Los avisos 📣 Turno / 👀 Prepárate / 🔥 Hit solo van por el teclado (queue_announce).
 *
 *   OrdersTab        → la pestaña "Compras" de /studio/en-vivo/stream (recibe los datos)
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

export const ACTIVE_STATUSES: LiveStreamOrderStatusValue[] = ["PENDING"];

export type Act = (payload: Record<string, unknown>, key: string) => Promise<boolean>;

const ORDER_FILTERS = [
  ["active", "En fila"],
  ["OPENED", "Despachadas"],
  ["all", "Todas"],
] as const;

/** En fila: en el orden real (VIP → el que compró primero, salvo lo acomodado a mano). */
const byQueue = (a: Order, b: Order) =>
  (a.queuePosition ?? Number.MAX_SAFE_INTEGER) - (b.queuePosition ?? Number.MAX_SAFE_INTEGER) ||
  a.createdAt.localeCompare(b.createdAt) ||
  a.id - b.id;

const card = "overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-900/5";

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
  const activeVips = vips.filter((vip) => vip.active).length;
  // La fila (y "Ahora") es SIEMPRE la del live actual: viendo un live pasado solo van sus números.
  const isCurrentLive = !liveId || !queue.liveId || liveId === queue.liveId;
  const totalLabel = totalCents > 0 ? money(totalCents, currency) : null;
  // En un live pasado ya nadie está en fila: abrir en "Todas".
  useEffect(() => {
    setFilter(isCurrentLive ? "active" : "all");
  }, [isCurrentLive]);

  return (
    <section className="flex flex-col gap-3">
      {isCurrentLive ? (
        <NowCard
          queue={queue}
          head={head}
          following={following}
          act={act}
          busy={busy}
          stats={{ orders: sold.length, total: totalLabel }}
        />
      ) : (
        <p className="flex items-baseline gap-3 px-1 text-sm text-slate-500">
          <span>
            <b className="tabular-nums text-slate-900">{sold.length}</b> órdenes
          </span>
          {totalLabel && <b className="tabular-nums text-slate-900">{totalLabel}</b>}
          <span className="text-xs text-slate-400">· live pasado</span>
        </p>
      )}

      <div className="flex items-center gap-2">
        <div className="flex min-w-0 items-center gap-0.5 rounded-full bg-slate-900/5 p-1">
          {ORDER_FILTERS.map(([key, label]) => {
            const count = key === "all" ? orders.length : counts[key] ?? 0;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  filter === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {label}
                <span className="tabular-nums opacity-50">{count}</span>
              </button>
            );
          })}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {filter === "active" && queue.manual ? (
            <button
              type="button"
              disabled={busy === "queue-reset-order"}
              onClick={() => act({ action: "queue_reset_order" }, "queue-reset-order")}
              title="La acomodaste a mano: regresar al orden automático (VIP → el que compró primero)"
              className="flex h-9 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-slate-500 hover:bg-white disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Orden automático</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setShowVips(true)}
            title="VIPs: sus compras se saltan la fila"
            className="flex h-9 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-slate-600 hover:bg-white"
          >
            <Crown className="h-4 w-4 text-amber-500" />
            <span className="tabular-nums">{activeVips}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((on) => !on)}
            title="Agregar una orden a mano"
            aria-label="Agregar una orden a mano"
            className={`grid h-9 w-9 place-items-center rounded-full ${showAdd ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-white"}`}
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showAdd && <AddOrderForm act={act} busy={busy} liveId={liveId} onDone={() => setShowAdd(false)} />}

      {visible.length === 0 ? (
        <div className={`${card} py-2`}>
          <EmptyState
            icon={ShoppingBag}
            title={filter === "active" ? "Nadie en fila" : "Nada por aquí"}
            text="Las compras del live entran solas."
          />
        </div>
      ) : filter === "active" ? (
        <div className={card}>
          <SortableQueue
            orders={visible.filter((order) => order.queuePosition !== null)}
            act={act}
            busy={busy}
            onOpen={onOpen}
          />
          {/* En PENDING pero fuera de la fila (ej. cancelada en Palmstreet): no se arrastran. */}
          {visible.some((order) => order.queuePosition === null) ? (
            <ol className="divide-y divide-slate-100 border-t border-slate-100">
              {visible
                .filter((order) => order.queuePosition === null)
                .map((order) => (
                  <li key={order.id}>
                    <OrderRow order={order} act={act} busy={busy} onOpen={onOpen} />
                  </li>
                ))}
            </ol>
          ) : null}
        </div>
      ) : (
        <ol className={`${card} divide-y divide-slate-100`}>
          {visible.map((order) => (
            <li key={order.id}>
              <OrderRow order={order} act={act} busy={busy} onOpen={onOpen} showStatus={filter === "all"} />
            </li>
          ))}
        </ol>
      )}

      <VipDrawer open={showVips} onClose={() => setShowVips(false)} vips={vips} act={act} busy={busy} />
    </section>
  );
}

const QUEUE_VIEWS = [
  ["off", "Oculta"],
  ["mini", "Mini"],
  ["list", "Lista"],
  ["avatars", "Avatares"],
] as const;

/**
 * Quién va ahora + Despachar (la orden completa, aunque traiga varios sobres),
 * Deshacer y cómo se ve la fila en el stream.
 */
function NowCard({
  queue,
  head,
  following,
  act,
  busy,
  stats,
}: {
  queue: QueueInfo;
  head: Order | null;
  following: Order | null;
  act: Act;
  busy: string | null;
  stats: { orders: number; total: string | null };
}) {
  const loading = busy?.startsWith("queue") ?? false;
  const boardOn = Boolean(queue.boardUntil && Date.parse(queue.boardUntil) > Date.now());
  const view = queue.view;
  // Franja mini: arriba/abajo. Lista/avatares: columna izquierda/derecha.
  const position =
    view === "mini"
      ? (queue.strip ?? "top") === "top"
        ? { icon: PanelTop, label: "Arriba", other: "bottom" }
        : { icon: PanelBottom, label: "Abajo", other: "top" }
      : (queue.side ?? "right") === "right"
        ? { icon: PanelRight, label: "Derecha", other: "left" }
        : { icon: PanelLeft, label: "Izquierda", other: "right" };

  return (
    <div className={card}>
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
        {head ? (
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <Avatar name={head.username} url={head.avatarUrl} size={52} />
            <div className="flex min-w-0 flex-col">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-600">Ahora</span>
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-xl font-black tracking-tight text-slate-900">{head.username}</span>
                {head.vip && <Crown className="h-4 w-4 shrink-0 fill-amber-400 text-amber-500" />}
              </span>
              <span className="truncate text-sm text-slate-500">
                {head.quantity > 1 && <b className="text-slate-700">{head.quantity}× </b>}
                {head.productName}
              </span>
              {following && (
                <span className="mt-0.5 truncate text-xs text-slate-400">
                  Sigue <b className="font-semibold text-slate-600">{following.username}</b>
                  {following.vip && " 👑"}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">Ahora</span>
            <span className="text-xl font-black tracking-tight text-slate-300">Fila vacía</span>
          </div>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => act({ action: "queue_undo" }, "queue-undo")}
            title="Deshacer el último despacho"
            aria-label="Deshacer el último despacho"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-40"
          >
            <Undo2 className="h-5 w-5" />
          </button>
          {head && (
            <button
              type="button"
              disabled={loading}
              onClick={() => act({ action: "queue_dispatch", orderId: head.id, opened: head.openedCount }, "queue-dispatch")}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 text-base font-bold text-white shadow-sm active:bg-slate-800 disabled:opacity-40 sm:flex-none"
            >
              <PackageOpen className="h-5 w-5" /> Despachar
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 sm:px-5">
        <span className="flex items-baseline gap-3 text-sm text-slate-500">
          <span>
            <b className="tabular-nums text-slate-900">{queue.total}</b> en fila
          </span>
          <span>
            <b className="tabular-nums text-slate-900">{stats.orders}</b> órdenes
          </span>
          {stats.total && <b className="tabular-nums text-slate-900">{stats.total}</b>}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="hidden text-xs text-slate-400 sm:inline">En el stream</span>
          <div className="flex items-center rounded-full bg-white p-0.5 ring-1 ring-slate-200">
            {QUEUE_VIEWS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                disabled={loading || view === null}
                onClick={() => act({ action: "queue_view", view: key }, `queue-view-${key}`)}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                  view === key ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {view && view !== "off" ? (
            <button
              type="button"
              disabled={loading}
              onClick={() => act({ action: "queue_position", position: position.other }, `queue-pos-${position.other}`)}
              title={`${position.label} · tocar para cambiar de lado`}
              aria-label={`Posición: ${position.label}. Cambiar de lado`}
              className="grid h-7 w-7 place-items-center rounded-full bg-white text-slate-600 ring-1 ring-slate-200 disabled:opacity-40"
            >
              <position.icon className="h-3.5 w-3.5" />
            </button>
          ) : null}
          {/* Toda la fila en el stream (en páginas) para que la gente vea cuándo le toca. */}
          <button
            type="button"
            disabled={loading || (!head && !boardOn)}
            onClick={() => act({ action: "queue_board", show: !boardOn }, "queue-board")}
            title={boardOn ? "Ocultar la fila completa del stream" : "Mostrar la fila completa en el stream"}
            className={`flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold ring-1 disabled:opacity-40 ${
              boardOn ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-600 ring-slate-200"
            }`}
          >
            <ListOrdered className="h-3.5 w-3.5" /> Toda
          </button>
        </div>
      </div>
    </div>
  );
}

const STATUS_TEXT: Record<LiveStreamOrderStatusValue, string> = {
  PENDING: "text-amber-600",
  OPENED: "text-emerald-600",
  REJECTED: "text-slate-400",
};

function OrderRow({
  order,
  act,
  busy,
  position,
  onOpen,
  dragHandle,
  showStatus,
}: {
  order: Order;
  act: Act;
  busy: string | null;
  position?: number;
  onOpen: (orderId: number) => void;
  /** Agarradera para arrastrar (solo en la fila). */
  dragHandle?: React.ReactNode;
  showStatus?: boolean;
}) {
  const [editingNote, setEditingNote] = useState(false);
  const [note, setNote] = useState(order.note ?? "");
  const loading = busy?.startsWith(`order-${order.id}`) ?? false;
  const setStatus = (status: LiveStreamOrderStatusValue) =>
    act({ action: "set_order_status", orderId: order.id, status }, `order-${order.id}-${status}`);
  const voided = isPlatformVoided(order);
  const price = order.priceCents !== null ? money(order.priceCents, order.currency) : null;

  return (
    <div className={`flex flex-col ${order.status === "REJECTED" ? "opacity-50" : ""}`}>
      <div className="flex items-center gap-1.5 py-2.5 pl-1.5 pr-2.5 sm:gap-2 sm:pl-2 sm:pr-3">
        {dragHandle ?? <span className="w-1" />}
        {position !== undefined && (
          <span
            className={`w-5 shrink-0 text-center text-xs font-bold tabular-nums ${position === 1 ? "text-emerald-600" : "text-slate-400"}`}
          >
            {position}
          </span>
        )}
        <button
          type="button"
          onClick={() => onOpen(order.id)}
          title="Ver la orden"
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-0.5 text-left"
        >
          <Avatar name={order.username} url={order.avatarUrl} size={36} />
          <span className="flex min-w-0 flex-col">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className={`truncate font-semibold text-slate-900 ${order.status === "REJECTED" ? "line-through" : ""}`}>
                {order.username}
              </span>
              {order.vip && <Crown className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500" />}
              {voided && (
                <span
                  className="shrink-0 text-[11px] font-semibold text-red-600"
                  title={`Palmstreet: ${[order.platformStatus, order.paymentStatus].filter(Boolean).join(" / ")}`}
                >
                  cancelada
                </span>
              )}
              {showStatus && (
                <span className={`shrink-0 text-[11px] font-semibold ${STATUS_TEXT[order.status]}`}>
                  {LIVE_STREAM_ORDER_STATUS_LABEL[order.status].toLowerCase()}
                </span>
              )}
            </span>
            <span className="truncate text-sm text-slate-500">
              {order.quantity > 1 && <b className="font-semibold text-slate-700">{order.quantity}× </b>}
              {order.productName}
              {price && <span className="sm:hidden"> · {price}</span>}
            </span>
            {order.note && !editingNote && <span className="truncate text-xs italic text-slate-400">“{order.note}”</span>}
          </span>
        </button>
        <span className="hidden shrink-0 flex-col items-end sm:flex">
          {price && <span className="text-sm font-semibold tabular-nums text-slate-700">{price}</span>}
          <span className="text-xs tabular-nums text-slate-400">{timeOf(order.createdAt).slice(0, 5)}</span>
        </span>
        {order.status === "PENDING" && (
          <button
            type="button"
            disabled={loading}
            onClick={() => setStatus("OPENED")}
            title="Despachar esta orden"
            aria-label={`Despachar la orden de ${order.username}`}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-400 ring-1 ring-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:ring-emerald-200 disabled:opacity-40"
          >
            <Check className="h-4 w-4" />
          </button>
        )}
        <RowMenu
          order={order}
          disabled={loading}
          vipBusy={busy?.startsWith("vip") ?? false}
          onStatus={setStatus}
          onNote={() => setEditingNote(true)}
          onOpen={() => onOpen(order.id)}
          onVip={() =>
            act(
              order.vip
                ? { action: "vip_remove", userId: order.userId, username: order.username }
                : { action: "vip_add", userId: order.userId, username: order.username },
              `vip-${order.id}`
            )
          }
        />
      </div>
      {editingNote && (
        <form
          className="flex gap-1.5 px-3 pb-3 sm:pl-[4.5rem]"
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
            onKeyDown={(event) => {
              if (event.key === "Escape") setEditingNote(false);
            }}
            placeholder="Nota (ej. pagó envío)"
            className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm"
          />
          <button type="submit" disabled={loading} className="rounded-xl bg-slate-900 px-3 text-xs font-bold text-white disabled:opacity-40">
            Guardar
          </button>
        </form>
      )}
    </div>
  );
}

/** ⋯ de cada orden: lo que se usa poco. */
function RowMenu({
  order,
  disabled,
  vipBusy,
  onStatus,
  onNote,
  onOpen,
  onVip,
}: {
  order: Order;
  disabled: boolean;
  vipBusy: boolean;
  onStatus: (status: LiveStreamOrderStatusValue) => void;
  onNote: () => void;
  onOpen: () => void;
  onVip: () => void;
}) {
  const [open, setOpen] = useState(false);
  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  const item =
    "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-40";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Más opciones de la orden de ${order.username}`}
          className="grid h-9 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-52 rounded-2xl p-1.5">
        {order.status === "PENDING" ? (
          <button type="button" disabled={disabled} onClick={run(() => onStatus("REJECTED"))} className={item}>
            <X className="h-4 w-4 text-slate-400" /> Rechazar
          </button>
        ) : (
          <button type="button" disabled={disabled} onClick={run(() => onStatus("PENDING"))} className={item}>
            <RotateCcw className="h-4 w-4 text-slate-400" /> Regresar a la fila
          </button>
        )}
        <button type="button" disabled={vipBusy} onClick={run(onVip)} className={item}>
          <Crown className={`h-4 w-4 ${order.vip ? "fill-amber-400 text-amber-500" : "text-slate-400"}`} />
          {order.vip ? "Quitar VIP" : "Hacer VIP"}
        </button>
        <button type="button" disabled={disabled} onClick={run(onNote)} className={item}>
          <MessageSquare className="h-4 w-4 text-slate-400" /> {order.note ? "Editar nota" : "Agregar nota"}
        </button>
        <button type="button" onClick={run(onOpen)} className={item}>
          <ReceiptText className="h-4 w-4 text-slate-400" /> Ver la orden
        </button>
        <Link href={customerHrefForViewer(order)} className={item}>
          <UserRound className="h-4 w-4 text-slate-400" /> Ver cliente
        </Link>
      </PopoverContent>
    </Popover>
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
        <ol className="divide-y divide-slate-100">
          {ids.map((id, index) => (
            <SortableOrderRow
              key={id}
              order={byId.get(id)!}
              position={index + 1}
              act={act}
              busy={busy}
              onOpen={onOpen}
              draggable={ids.length > 1}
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
  draggable,
}: {
  order: Order;
  position: number;
  act: Act;
  busy: string | null;
  onOpen: (orderId: number) => void;
  draggable: boolean;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: order.id,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`bg-white ${isDragging ? "relative z-10 rounded-2xl shadow-xl ring-1 ring-slate-900/10" : ""}`}
    >
      <OrderRow
        order={order}
        act={act}
        busy={busy}
        onOpen={onOpen}
        position={position}
        dragHandle={
          draggable ? (
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              {...listeners}
              aria-label={`Mover la orden de ${order.username}`}
              title="Arrastra para mover"
              className="grid h-9 w-6 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-slate-300 hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing"
            >
              <GripVertical className="h-4 w-4" />
            </button>
          ) : undefined
        }
      />
    </li>
  );
}

const vipUntilLabel = (until: string) =>
  new Date(until).toLocaleDateString("es-MX", { day: "numeric", month: "short", timeZone: "America/Mexico_City" });

/** VIPs (suscriptores): agregar por nombre (con fecha opcional) y quitar. */
function VipDrawer({
  open,
  onClose,
  vips,
  act,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  vips: Vip[];
  act: Act;
  busy: string | null;
}) {
  const [username, setUsername] = useState("");
  const [until, setUntil] = useState("");
  const [query, setQuery] = useState("");
  const sorted = [...vips]
    .filter((vip) => !query || vip.username.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.username.localeCompare(b.username, "es", { sensitivity: "base" }));
  const active = vips.filter((vip) => vip.active).length;

  return (
    <BaseDrawer isOpen={open} onClose={onClose} desktopModal desktopMaxWidth="max-w-lg" maxHeight="90vh">
      <div className="flex max-h-[calc(90dvh-2.25rem)] flex-col md:max-h-[calc(85vh-1rem)]" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-2">
          <div className="flex flex-col">
            <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
              <Crown className="h-5 w-5 fill-amber-400 text-amber-500" /> VIPs
              <span className="text-sm font-semibold tabular-nums text-slate-400">{active}</span>
            </h2>
            <span className="text-xs text-slate-500">Sus compras se saltan la fila. Quien se suscribe en el live entra solo.</span>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          className="flex shrink-0 flex-col gap-2 px-5 pb-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await act({ action: "vip_add", username, until: until || null }, "vip-add")) {
              setUsername("");
              setUntil("");
            }
          }}
        >
          <div className="flex gap-2">
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Usuario de Palmstreet"
              className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm"
            />
            <button
              type="submit"
              disabled={!username.trim() || busy === "vip-add"}
              className="h-11 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-30"
            >
              Agregar
            </button>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-500">
            Solo si canceló, tiene acceso hasta
            <input
              type="date"
              value={until}
              onChange={(event) => setUntil(event.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800"
            />
          </label>
        </form>

        {vips.length > 8 && (
          <div className="shrink-0 px-5 pb-2">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar…"
              className="h-9 w-full rounded-xl bg-slate-100 px-3 text-sm outline-none placeholder:text-slate-400"
            />
          </div>
        )}

        <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto px-5">
          {sorted.map((vip) => (
            <li
              key={vip.id}
              className="flex items-center gap-2 py-2.5"
              title={vip.userId ? `userId ${vip.userId}` : "Sin cuenta todavía: se reconoce por el nombre"}
            >
              <span className={`min-w-0 flex-1 truncate text-sm font-semibold ${vip.active ? "text-slate-900" : "text-slate-400 line-through"}`}>
                {vip.username}
              </span>
              <span className="shrink-0 text-xs text-slate-400">
                {[
                  vip.until ? `hasta ${vipUntilLabel(vip.until)}` : null,
                  vip.createdBy?.startsWith("Palmstreet") ? "auto" : null,
                  !vip.userId ? "por nombre" : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <button
                type="button"
                aria-label={`Quitar a ${vip.username} de VIPs`}
                disabled={busy === `vip-del-${vip.id}`}
                onClick={() => act({ action: "vip_remove", id: vip.id }, `vip-del-${vip.id}`)}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-300 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>

        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
          Probar anuncio en el stream:
          <button
            type="button"
            disabled={busy === "shoutout-sub"}
            onClick={() => act({ action: "shoutout_test", kind: "sub" }, "shoutout-sub")}
            className="font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-40"
          >
            ⭐ Suscripción
          </button>
          <button
            type="button"
            disabled={busy === "shoutout-tip"}
            onClick={() => act({ action: "shoutout_test", kind: "tip" }, "shoutout-tip")}
            className="font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-40"
          >
            💸 Propina
          </button>
        </div>
      </div>
    </BaseDrawer>
  );
}

function AddOrderForm({ act, busy, liveId, onDone }: { act: Act; busy: string | null; liveId: string | null; onDone: () => void }) {
  const [username, setUsername] = useState("");
  const [productName, setProductName] = useState("");
  const [quantity, setQuantity] = useState(1);
  return (
    <form
      className={`${card} flex flex-col gap-2 p-3 sm:flex-row`}
      onSubmit={async (event) => {
        event.preventDefault();
        if (await act({ action: "add_order", username, productName, quantity, liveId }, "add-order")) onDone();
      }}
    >
      <input autoFocus value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Usuario" className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm" />
      <input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Producto" className="h-10 min-w-0 flex-[2] rounded-xl border border-slate-200 px-3 text-sm" />
      <div className="flex gap-2">
        <input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} aria-label="Cantidad" className="h-10 w-20 rounded-xl border border-slate-200 px-3 text-sm" />
        <button
          type="submit"
          disabled={busy === "add-order" || !username.trim() || !productName.trim()}
          className="h-10 flex-1 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-30"
        >
          Agregar
        </button>
      </div>
    </form>
  );
}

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
