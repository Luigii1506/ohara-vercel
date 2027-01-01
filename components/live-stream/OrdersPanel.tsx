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
  ArrowDownToLine,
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
  Printer,
  PrinterCheck,
  ReceiptText,
  RotateCcw,
  ShoppingBag,
  Ticket,
  Undo2,
  X,
  UserRound,
} from "lucide-react";
import { LabelMenu, LabelNoticeLine, OrderPrintButton } from "@/components/live-stream/labels/LabelControls";
import {
  LabelPrinterProvider,
  fichaPrintedKey,
  useAutoLabels,
  useLabelPrinter,
  useLabelPrinterState,
} from "@/components/live-stream/labels/useLabelPrinter";
import Link from "next/link";
import OrderDetailDialog from "@/components/live-stream/OrderDetailDialog";
import VipDrawer from "@/components/customers/VipDrawer";
import { customerHrefForViewer } from "@/lib/customers/links";
import { personHint, personTitle, useFindPeople, useListCursor, type FoundPerson } from "@/components/customers/useFindPeople";
import { Avatar, EmptyState, money, timeOf } from "@/components/live-stream/ui";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  StudioBanner,
  StudioButton,
  StudioIconButton,
  StudioChips,
  StudioInput,
} from "@/components/studio/ui";
import { playOverlaySfx, unlockOverlayAudio } from "@/lib/live-overlay/sfx";
import {
  LIVE_STREAM_ORDER_STATUS_LABEL,
  isPlatformVoided,
  queueBuyerKey,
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
  /** Fichas que da esa compra. */
  fichas: number;
  /** Cliente VIP (tabla LiveStreamVip): se salta la fila. */
  vip: boolean;
  /** Rey de los Piratas / Yonko de la semana pasada: se brinca a los VIP (Rey → Yonko → VIP → los demás). */
  rank?: "king" | "yonko" | null;
  /** Acomodada a mano en la fila (arrastrada). */
  manual?: boolean;
  /** Lugar en la fila del live actual (1 = la que se abre ahora) o null. */
  queuePosition: number | null;
  createdAt: string;
};

export type QueueInfo = {
  liveId: string | null;
  total: number;
  view: "off" | "mini" | "list" | "avatars" | "carousel" | null;
  /** Lado de la columna (lista / avatares) en el overlay. */
  side?: "left" | "right";
  /** Franja mini arriba o abajo. */
  strip?: "top" | "bottom";
  /** Hasta cuándo se ve el tablero "fila completa" en el stream (ISO) o null. */
  boardUntil?: string | null;
  /** La fila de fichas (quién sigue para jugar) en el overlay; null = falta configurarlo. */
  fichas?: { view: "off" | "mini" | "list" | "avatars" | "carousel"; boardUntil: string | null } | null;
  /** El top de sobres (quién lleva más en este live) en el overlay. */
  sobres?: { view: "off" | "mini" | "list" | "avatars" | "carousel"; boardUntil: string | null } | null;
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

const card = "overflow-hidden rounded-st-lg border border-st-border bg-st-surface shadow-st-xs";

export function OrdersTab({
  orders,
  queue,
  vips = [],
  counts,
  act,
  busy,
  liveId,
  onOpen,
  compact = false,
}: {
  orders: Order[];
  queue: QueueInfo;
  vips?: Vip[];
  counts: Record<string, number>;
  act: Act;
  busy: string | null;
  liveId: string | null;
  onOpen: (orderId: number) => void;
  /** Panel angosto (riel de /studio/en-vivo): renglones más compactos y los botones debajo de los filtros. */
  compact?: boolean;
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

  // Etiquetas (Zebra 2 × 1 in): la fila en su orden y la impresión sola, solo en el live actual.
  // En el riel del live la impresora la pone el riel (la comparte con el buscador de etiquetas de arriba) y él imprime solo, también mientras se ve el chat.
  const shared = useLabelPrinter();
  const own = useLabelPrinterState();
  const printer = shared ?? own;
  const queueIds = useMemo(
    () => orders.filter((order) => order.queuePosition !== null).sort(byQueue).map((order) => order.id),
    [orders]
  );
  useAutoLabels(printer, shared ? null : orders, queue.liveId, isCurrentLive);

  return (
    <LabelPrinterProvider value={printer}>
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
        <p className="flex items-baseline gap-3 px-1 text-sm text-st-subtle">
          <span>
            <b className="tabular-nums text-st-ink">{sold.length}</b> órdenes
          </span>
          {totalLabel && <b className="tabular-nums text-st-ink">{totalLabel}</b>}
          <span className="text-xs text-st-subtle">· live pasado</span>
        </p>
      )}

      {/* Filtros y, con nombre, lo que se puede hacer (en el riel angosto, debajo de los filtros). */}
      <div className={compact ? "flex flex-col gap-2" : "flex flex-wrap items-center gap-2"}>
        <StudioChips
          label="Filtrar órdenes"
          value={filter}
          onChange={setFilter}
          options={ORDER_FILTERS.map(([key, label]) => ({
            value: key,
            label,
            count: key === "all" ? orders.length : counts[key] ?? 0,
          }))}
        />
        <div className={`flex flex-wrap items-center gap-1.5 ${compact ? "" : "ml-auto"}`}>
          {isCurrentLive ? <LabelMenu queueIds={queueIds} /> : null}
          <StudioButton variant="secondary" size="sm" onClick={() => setShowVips(true)} title="VIPs: sus compras se saltan la fila">
            <Crown className="h-3.5 w-3.5 text-st-warn-ink" />
            VIPs
            <span className="font-st-mono text-[11px] tabular-nums text-st-subtle">{activeVips}</span>
          </StudioButton>
          <StudioButton
            variant={showAdd ? "gold" : "secondary"}
            size="sm"
            onClick={() => setShowAdd((on) => !on)}
            title="Agregar una orden a mano (alguien que pagó por fuera)"
          >
            <Plus className="h-3.5 w-3.5" /> Orden
          </StudioButton>
          {filter === "active" && queue.manual ? (
            <StudioButton
              variant="ghost"
              size="sm"
              disabled={busy === "queue-reset-order"}
              onClick={() => act({ action: "queue_reset_order" }, "queue-reset-order")}
              title="La acomodaste a mano: regresar al orden automático (Rey → Yonko → VIP → el que compró primero)"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Orden automático
            </StudioButton>
          ) : null}
        </div>
      </div>

      {shared ? null : <LabelNoticeLine printer={printer} />}

      {showAdd && <AddOrderForm act={act} busy={busy} liveId={liveId} onDone={() => setShowAdd(false)} />}

      {visible.length === 0 ? (
        <div className={`${card} py-2`}>
          <EmptyState
            icon={ShoppingBag}
            title={filter === "active" ? "Nadie en fila" : "Nada por aquí"}
            text={
              filter === "active"
                ? "Las compras del live entran solas. Aquí las despachas (✓), las acomodas arrastrando ⠿ e imprimes su etiqueta (🖨)."
                : "Las compras del live entran solas."
            }
          />
        </div>
      ) : filter === "active" ? (
        <div className={card}>
          <SortableQueue
            orders={visible.filter((order) => order.queuePosition !== null)}
            act={act}
            busy={busy}
            onOpen={onOpen}
            compact={compact}
          />
          {/* En PENDING pero fuera de la fila (ej. cancelada en Palmstreet): no se arrastran. */}
          {visible.some((order) => order.queuePosition === null) ? (
            <ol className="divide-y divide-st-border-soft border-t border-st-border-soft">
              {visible
                .filter((order) => order.queuePosition === null)
                .map((order) => (
                  <li key={order.id}>
                    <OrderRow order={order} act={act} busy={busy} onOpen={onOpen} compact={compact} />
                  </li>
                ))}
            </ol>
          ) : null}
        </div>
      ) : (
        <ol className={`${card} divide-y divide-st-border-soft`}>
          {visible.map((order) => (
            <li key={order.id}>
              <OrderRow order={order} act={act} busy={busy} onOpen={onOpen} showStatus={filter === "all"} compact={compact} />
            </li>
          ))}
        </ol>
      )}

      <VipDrawer
        open={showVips}
        onClose={() => setShowVips(false)}
        vips={vips}
        act={act}
        busy={busy}
        footer={
          <>
            Probar anuncio en el stream:
            <button
              type="button"
              disabled={busy === "shoutout-sub"}
              onClick={() => act({ action: "shoutout_test", kind: "sub" }, "shoutout-sub")}
              className="font-semibold text-st-subtle hover:text-st-ink disabled:opacity-40"
            >
              ⭐ Suscripción
            </button>
            <button
              type="button"
              disabled={busy === "shoutout-tip"}
              onClick={() => act({ action: "shoutout_test", kind: "tip" }, "shoutout-tip")}
              className="font-semibold text-st-subtle hover:text-st-ink disabled:opacity-40"
            >
              💸 Propina
            </button>
          </>
        }
      />
    </section>
    </LabelPrinterProvider>
  );
}

const QUEUE_VIEW_LABELS: Record<string, string> = {
  off: "Oculta",
  mini: "Mini",
  list: "Lista",
  avatars: "Avatares",
};

/**
 * Quién va ahora + Despachar (la orden completa, aunque traiga varios sobres) y
 * Deshacer. Los controles de cómo se ve en OBS viven centralizados en «En OBS».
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
  const printer = useLabelPrinter();
  const view = queue.view ?? "off";
  const boardOn = Boolean(queue.boardUntil && Date.parse(queue.boardUntil) > Date.now());
  const obsLabel = boardOn ? "Tablero completo" : QUEUE_VIEW_LABELS[view] ?? "Oculta";

  return (
    <div className={card}>
      <div className="flex flex-col gap-3 p-4">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-st-gold-ink">Ahora</span>
        {head ? (
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={head.username} url={head.avatarUrl} size={44} />
            <div className="flex min-w-0 flex-col">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[17px] font-semibold tracking-tight text-st-ink">{head.username}</span>
                <RankMark order={head} />
              </span>
              <span className="truncate text-[13px] text-st-subtle">
                {head.quantity > 1 && <b className="font-semibold text-st-text">{head.quantity}× </b>}
                {head.productName}
                <span className="font-st-mono text-xs"> · {timeOf(head.createdAt).slice(0, 5)}</span>
              </span>
            </div>
          </div>
        ) : (
          <span className="text-[17px] font-semibold tracking-tight text-st-subtle">Fila vacía</span>
        )}
        <div className="flex items-center gap-2 [container-type:inline-size]">
          {head ? (
            <>
              <StudioButton
                variant="primary"
                size="lg"
                disabled={loading}
                onClick={() => act({ action: "queue_dispatch", orderId: head.id, opened: head.openedCount }, "queue-dispatch")}
                className="h-11 min-w-0 flex-1 text-[15px]"
              >
                <PackageOpen className="h-4 w-4" /> Despachar
              </StudioButton>
              {printer ? (
                <StudioButton
                  variant="secondary"
                  size="lg"
                  onClick={() => printer.printOrders([head.id])}
                  title={printer.printed[head.id] ? "Ya la imprimiste · imprimir otra vez" : "Imprimir la etiqueta de esta orden"}
                  aria-label="Imprimir etiqueta"
                  className="h-11 px-3"
                >
                  {printer.printed[head.id] ? <PrinterCheck className="h-4 w-4 text-st-ok-ink" /> : <Printer className="h-4 w-4" />}
                  <span className="hidden [@container(min-width:300px)]:inline">Etiqueta</span>
                </StudioButton>
              ) : null}
            </>
          ) : (
            <span className="flex-1 text-xs text-st-subtle">Cuando alguien compre, sale aquí.</span>
          )}
          <StudioIconButton
            label="Deshacer el último despacho"
            variant="secondary"
            size="icon"
            disabled={loading}
            onClick={() => act({ action: "queue_undo" }, "queue-undo")}
            className="h-11 w-11"
          >
            <Undo2 className="h-4 w-4" />
          </StudioIconButton>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-st-border-soft bg-st-muted/40 px-4 py-2 text-xs text-st-subtle">
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
          {following ? (
            <span className="truncate">
              Sigue <b className="font-semibold text-st-text">{following.username}</b>
            </span>
          ) : null}
          <span>
            <b className="font-semibold tabular-nums text-st-ink">{queue.total}</b> en fila
          </span>
          <span>
            <b className="font-semibold tabular-nums text-st-ink">{stats.orders}</b> órdenes
          </span>
          {stats.total && <b className="font-semibold tabular-nums text-st-ink">{stats.total}</b>}
        </span>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-st-subtle" title="Cambia la vista de la fila desde el botón «En OBS» arriba">
          <span className={`h-1.5 w-1.5 rounded-full ${view !== "off" || boardOn ? "bg-st-ok-dot" : "bg-st-faint/50"}`} />
          OBS: {obsLabel}
        </span>
      </div>
    </div>
  );
}

const STATUS_TEXT: Record<LiveStreamOrderStatusValue, string> = {
  PENDING: "text-st-warn-ink",
  OPENED: "text-st-ok-ink",
  REJECTED: "text-st-subtle",
};

function OrderRow({
  order,
  act,
  busy,
  position,
  onOpen,
  dragHandle,
  showStatus,
  compact = false,
}: {
  order: Order;
  act: Act;
  busy: string | null;
  position?: number;
  onOpen: (orderId: number) => void;
  /** Agarradera para arrastrar (solo en la fila). */
  dragHandle?: React.ReactNode;
  showStatus?: boolean;
  /** Riel angosto: hora y precio dentro del renglón (sin columna aparte) y botones más chicos. */
  compact?: boolean;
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
      <div className={compact ? "flex items-center gap-1 py-2 pl-1 pr-2" : "flex items-center gap-1.5 py-2.5 pl-1.5 pr-2.5 sm:gap-2 sm:pl-2 sm:pr-3"}>
        {dragHandle ?? <span className="w-1" />}
        {position !== undefined && (
          <span
            className={`w-5 shrink-0 text-center text-xs font-bold tabular-nums ${position === 1 ? "text-st-ok-ink" : "text-st-subtle"}`}
          >
            {position}
          </span>
        )}
        <button
          type="button"
          onClick={() => onOpen(order.id)}
          title="Ver la orden"
          className={`flex min-w-0 flex-1 items-center rounded-xl py-0.5 text-left ${compact ? "gap-2" : "gap-3"}`}
        >
          <Avatar name={order.username} url={order.avatarUrl} size={compact ? 30 : 36} />
          {compact ? (
            <CompactOrderText order={order} price={price} voided={voided} showStatus={showStatus} hideNote={editingNote} />
          ) : (
          <span className="flex min-w-0 flex-col">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className={`truncate font-semibold text-st-ink ${order.status === "REJECTED" ? "line-through" : ""}`}>
                {order.username}
              </span>
              <RankMark order={order} />
              {voided && (
                <span
                  className="shrink-0 text-[11px] font-semibold text-st-live-ink"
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
            <span className="truncate text-sm text-st-subtle">
              {order.quantity > 1 && <b className="font-semibold text-st-text">{order.quantity}× </b>}
              {order.productName}
              {price && <span className="sm:hidden"> · {price}</span>}
            </span>
            {order.note && !editingNote && <span className="truncate text-xs italic text-st-subtle">“{order.note}”</span>}
          </span>
          )}
        </button>
        {!compact && (
          <span className="hidden shrink-0 flex-col items-end sm:flex">
            {price && <span className="text-sm font-semibold tabular-nums text-st-text">{price}</span>}
            <span className="text-xs tabular-nums text-st-subtle">{timeOf(order.createdAt).slice(0, 5)}</span>
          </span>
        )}
        <OrderPrintButton orderId={order.id} username={order.username} className={compact ? "h-8 w-8" : undefined} />
        {order.status === "PENDING" && (
          <button
            type="button"
            disabled={loading}
            onClick={() => setStatus("OPENED")}
            title="Despachar esta orden"
            aria-label={`Despachar la orden de ${order.username}`}
            className={`grid shrink-0 place-items-center rounded-full text-st-subtle ring-1 ring-st-border hover:bg-st-ok-soft hover:text-st-ok-ink hover:ring-st-ok-line disabled:opacity-40 ${compact ? "h-8 w-8" : "h-9 w-9"}`}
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
          onMoveEnd={
            order.status === "PENDING"
              ? () => act({ action: "queue_move_end", orderId: order.id }, `order-${order.id}-end`)
              : undefined
          }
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
          <StudioInput
            autoFocus
            value={note}
            onChange={(event) => setNote(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setEditingNote(false);
            }}
            placeholder="Nota (ej. pagó envío)"
            className="min-w-0 flex-1"
          />
          <StudioButton type="submit" variant="primary" size="md" disabled={loading}>
            Guardar
          </StudioButton>
        </form>
      )}
    </div>
  );
}

/** Hora y precio a la derecha del renglón: solo si cabe. */
const WIDE_ROW = "hidden [@container(min-width:190px)]:inline";

/**
 * Texto del renglón en el riel angosto: arriba usuario (+ marca) y la hora a la derecha; abajo qué compró y el precio a
 * la derecha. Si ni así cabe (Despacho y Sala juntas), hora y precio bajan a un tercer renglón y el nombre se lee completo.
 */
function CompactOrderText({
  order,
  price,
  voided,
  showStatus,
  hideNote,
}: {
  order: Order;
  price: string | null;
  voided: boolean;
  showStatus?: boolean;
  hideNote: boolean;
}) {
  const time = timeOf(order.createdAt).slice(0, 5);
  const cost = price?.replace(/\s?MXN$/, "") ?? null;
  return (
    <span className="flex min-w-0 flex-1 flex-col [container-type:inline-size]">
      <span className="flex min-w-0 items-center gap-1.5">
        <span className={`truncate text-[13px] font-semibold text-st-ink ${order.status === "REJECTED" ? "line-through" : ""}`}>
          {order.username}
        </span>
        <RankMark order={order} />
        {voided && <span className="shrink-0 text-[11px] font-semibold text-st-live-ink">cancelada</span>}
        {showStatus && (
          <span className={`shrink-0 text-[11px] font-semibold ${STATUS_TEXT[order.status]}`}>
            {LIVE_STREAM_ORDER_STATUS_LABEL[order.status].toLowerCase()}
          </span>
        )}
        <span className={`ml-auto shrink-0 pl-1 font-st-mono text-[11px] tabular-nums text-st-subtle ${WIDE_ROW}`}>{time}</span>
      </span>
      <span className="flex min-w-0 items-baseline gap-1.5 text-xs text-st-subtle">
        <span className="truncate">
          {order.quantity > 1 && <b className="font-semibold text-st-text">{order.quantity}× </b>}
          {order.productName}
        </span>
        {cost && <span className={`ml-auto shrink-0 pl-1 font-semibold tabular-nums text-st-text ${WIDE_ROW}`}>{cost}</span>}
      </span>
      <span className="truncate text-[11px] tabular-nums text-st-subtle [@container(min-width:190px)]:hidden">{[time, cost].filter(Boolean).join(" · ")}</span>
      {order.note && !hideNote && <span className="truncate text-[11px] italic text-st-subtle">“{order.note}”</span>}
    </span>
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
  onMoveEnd,
}: {
  order: Order;
  disabled: boolean;
  vipBusy: boolean;
  onStatus: (status: LiveStreamOrderStatusValue) => void;
  onNote: () => void;
  onOpen: () => void;
  onVip: () => void;
  /** Solo en la fila (PENDING): la persona con todas sus órdenes pasa al final. */
  onMoveEnd?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const printer = useLabelPrinter();
  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  const item =
    "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-st-text hover:bg-st-muted disabled:opacity-40";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Más opciones de la orden de ${order.username}`}
          className="grid h-9 w-7 shrink-0 place-items-center rounded-full text-st-subtle hover:bg-st-muted hover:text-st-text"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-52 rounded-2xl p-1.5">
        {order.status === "PENDING" ? (
          <button type="button" disabled={disabled} onClick={run(() => onStatus("REJECTED"))} className={item}>
            <X className="h-4 w-4 text-st-subtle" /> Rechazar
          </button>
        ) : (
          <button type="button" disabled={disabled} onClick={run(() => onStatus("PENDING"))} className={item}>
            <RotateCcw className="h-4 w-4 text-st-subtle" /> Regresar a la fila
          </button>
        )}
        {onMoveEnd ? (
          <button type="button" disabled={disabled} onClick={run(onMoveEnd)} className={item}>
            <ArrowDownToLine className="h-4 w-4 text-st-subtle" /> Mandar al final de la fila
          </button>
        ) : null}
        <button type="button" disabled={vipBusy} onClick={run(onVip)} className={item}>
          <Crown className={`h-4 w-4 ${order.vip ? "fill-st-warn-dot text-st-warn-ink" : "text-st-subtle"}`} />
          {order.vip ? "Quitar VIP" : "Hacer VIP"}
        </button>
        <button type="button" disabled={disabled} onClick={run(onNote)} className={item}>
          <MessageSquare className="h-4 w-4 text-st-subtle" /> {order.note ? "Editar nota" : "Agregar nota"}
        </button>
        <button type="button" onClick={run(onOpen)} className={item}>
          <ReceiptText className="h-4 w-4 text-st-subtle" /> Ver la orden
        </button>
        {printer ? (
          <button type="button" onClick={run(() => printer.printOrders([order.id]))} className={item}>
            <Printer className="h-4 w-4 text-st-subtle" /> {printer.printed[order.id] ? "Imprimir etiqueta otra vez" : "Imprimir etiqueta"}
          </button>
        ) : null}
        {printer && order.fichas ? (
          <button type="button" onClick={run(() => printer.printFichas([order.id]))} className={item}>
            <Ticket className="h-4 w-4 text-st-subtle" /> {printer.printed[fichaPrintedKey(order.id)] ? "Otra vez su ticket" : "Su ticket"} de {order.fichas === 1 ? "ficha" : `${order.fichas} fichas`}
          </button>
        ) : null}
        <Link href={customerHrefForViewer(order)} className={item}>
          <UserRound className="h-4 w-4 text-st-subtle" /> Ver cliente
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
  compact = false,
}: {
  orders: Order[];
  act: Act;
  busy: string | null;
  onOpen: (orderId: number) => void;
  compact?: boolean;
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

  // Cada persona con todas sus órdenes juntas (dueño 2026-12-22): mover una mueve todas; se acomoda después de la
  // persona que quedó antes (nunca a la mitad de las órdenes de otra).
  const buyerOf = (id: number) => queueBuyerKey(byId.get(id) ?? {});
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const activeId = Number(active.id);
    const buyer = buyerOf(activeId);
    const dropped = arrayMove(ids, ids.indexOf(activeId), ids.indexOf(Number(over.id)));
    let after: number | null = null;
    for (let i = dropped.indexOf(activeId) - 1; i >= 0; i--) {
      if (buyerOf(dropped[i]) !== buyer) {
        after = dropped[i];
        break;
      }
    }
    const group = ids.filter((id) => buyerOf(id) === buyer);
    const rest = ids.filter((id) => buyerOf(id) !== buyer);
    let insertAt = 0;
    if (after !== null) {
      const afterBuyer = buyerOf(after);
      rest.forEach((id, i) => {
        if (buyerOf(id) === afterBuyer) insertAt = i + 1;
      });
      after = rest[insertAt - 1] ?? null;
    }
    const next = [...rest.slice(0, insertAt), ...group, ...rest.slice(insertAt)];
    if (next.every((id, i) => id === ids[i])) return;
    setPendingIds(next);
    void act({ action: "queue_move", orderId: activeId, afterOrderId: after }, "queue-move").finally(() => setPendingIds(null));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="divide-y divide-st-border-soft">
          {ids.map((id, index) => (
            <SortableOrderRow
              key={id}
              order={byId.get(id)!}
              position={index + 1}
              act={act}
              busy={busy}
              onOpen={onOpen}
              draggable={ids.length > 1}
              compact={compact}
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
  compact = false,
}: {
  order: Order;
  position: number;
  act: Act;
  busy: string | null;
  onOpen: (orderId: number) => void;
  draggable: boolean;
  compact?: boolean;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: order.id,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`bg-st-surface ${isDragging ? "relative z-10 rounded-2xl shadow-xl ring-1 ring-st-focus/10" : ""}`}
    >
      <OrderRow
        order={order}
        act={act}
        busy={busy}
        onOpen={onOpen}
        position={position}
        compact={compact}
        dragHandle={
          draggable ? (
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              {...listeners}
              aria-label={`Mover la orden de ${order.username}`}
              title="Arrastra para mover"
              className={`grid h-9 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-st-faint hover:bg-st-muted hover:text-st-subtle active:cursor-grabbing ${compact ? "w-5" : "w-6"}`}
            >
              <GripVertical className="h-4 w-4" />
            </button>
          ) : undefined
        }
      />
    </li>
  );
}

/**
 * Agregar a mano: escribes y eliges a la persona, así la orden queda en SU cuenta (dueño 2026-12-28: «BigMOm» se volvía un cliente aparte).
 * Quien no sale en la lista también se puede agregar: solo cuenta para la fila y su ficha, no crea cliente en Studio.
 */
function AddOrderForm({ act, busy, liveId, onDone }: { act: Act; busy: string | null; liveId: string | null; onDone: () => void }) {
  const [username, setUsername] = useState("");
  const [person, setPerson] = useState<FoundPerson | null>(null);
  const [open, setOpen] = useState(false);
  const [productName, setProductName] = useState("");
  const [quantity, setQuantity] = useState(1);
  const product = useRef<HTMLInputElement>(null);
  const { people, ready } = useFindPeople(username, open && !person);
  // Solo gente de Palmstreet: la fila es de ese live.
  const shown = people.filter((p) => p.key.startsWith("ps:")).slice(0, 6);
  const cursor = useListCursor(shown.map((p) => p.key), username);
  const typed = username.replace(/^@+/, "").trim();
  const listing = open && !person && typed.length >= 2 && (ready || shown.length > 0);
  const choose = (picked: FoundPerson) => {
    setPerson(picked);
    setUsername(picked.name);
    setOpen(false);
    product.current?.focus();
  };
  const userId = person && !person.key.startsWith("ps:name:") ? person.key.slice(3) : undefined;
  return (
    <form
      // La lista de personas sale de la tarjeta: sin el recorte de `card`. El nombre va en su renglón: el riel del live es angosto.
      className={`${card.replace("overflow-hidden", "")} relative z-20 flex flex-col gap-2 p-3`}
      onSubmit={async (event) => {
        event.preventDefault();
        if (await act({ action: "add_order", username, userId, avatarUrl: userId ? person?.avatarUrl : undefined, productName, quantity, liveId }, "add-order")) onDone();
      }}
    >
      <div className="relative">
        <StudioInput
          autoFocus
          value={username}
          onChange={(e) => {
            setUsername(e.target.value);
            setPerson(null);
            setOpen(true);
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={(event) => {
            if (!listing || !shown.length) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              cursor.move(event.key === "ArrowDown" ? 1 : -1);
            } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (ready && shown[cursor.index]) choose(shown[cursor.index]);
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          }}
          placeholder="¿Quién? Escribe su usuario"
          aria-label="Quién compró"
          role="combobox"
          aria-expanded={listing}
          aria-controls="add-order-people"
          autoComplete="off"
          spellCheck={false}
          className={`w-full ${person ? "pl-10" : ""}`}
        />
        {person ? (
          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2">
            <Avatar url={person.avatarUrl} name={person.name} size={24} />
          </span>
        ) : null}
        {listing ? (
          <ul id="add-order-people" role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-st-md border border-st-border bg-st-surface py-1 shadow-st-pop">
            {shown.map((p, i) => (
              <li key={p.key} role="option" aria-selected={i === cursor.index}>
                <button
                  type="button"
                  tabIndex={-1}
                  // El toque no le quita el foco al campo (si no, la lista se cerraría antes de elegir).
                  onPointerDown={(event) => event.preventDefault()}
                  onPointerMove={() => cursor.point(p.key)}
                  onClick={() => choose(p)}
                  className={`flex min-h-11 w-full items-center gap-2.5 px-3 py-1.5 text-left ${i === cursor.index ? "bg-st-hover" : ""}`}
                >
                  <Avatar url={p.avatarUrl} name={p.name} size={28} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium text-st-ink">{personTitle(p)}</span>
                    {personHint(p) ? <span className="truncate text-xs text-st-subtle">{personHint(p)}</span> : null}
                  </span>
                </button>
              </li>
            ))}
            {shown.length ? null : <li className="px-3 py-2.5 text-[13px] text-st-subtle">Nadie se llama así. Puedes agregarlo de todos modos: solo sale en la fila.</li>}
          </ul>
        ) : null}
      </div>
      <div className="flex gap-2">
        <StudioInput ref={product} value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Producto" className="min-w-0 flex-1" />
        <StudioInput type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} aria-label="Cantidad" className="w-16 shrink-0" />
        <StudioButton type="submit" variant="primary" size="md" disabled={busy === "add-order" || !typed || !productName.trim()} className="shrink-0">
          Agregar
        </StudioButton>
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
  const soundOnRef = useRef(false);
  soundOnRef.current = soundOn;
  const [detailOrderId, setDetailOrderId] = useState<number | null>(null);
  const knownOrderIds = useRef<Set<number> | null>(null);
  const inFlight = useRef(false);

  const load = useCallback(async (force = false) => {
    if (inFlight.current && !force) return;
    inFlight.current = true;
    try {
      const res = await fetch(`/api/admin/live-stream?platform=${PLATFORM}&view=orders`, { cache: "no-store" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`);
      const json = (await res.json()) as OrdersSnapshot;
      setData({ liveId: json.liveId, orders: json.orders, queue: json.queue, vips: json.vips ?? [] });
      setError(null);
      // Compra nueva → sonido (no en la primera carga).
      const ids = new Set(json.orders.map((order) => order.id));
      if (knownOrderIds.current && soundOnRef.current && json.orders.some((order) => !knownOrderIds.current!.has(order.id))) {
        playOverlaySfx("coin");
      }
      knownOrderIds.current = ids;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar");
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    load(true);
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
        await load(true);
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
        <span className="text-xs text-st-subtle">
          {data?.queue.liveId ? `Live ${data.queue.liveId.slice(0, 10)}…` : "Sin live detectado"}
        </span>
        <button
          type="button"
          onClick={() => {
            unlockOverlayAudio();
            setSoundOn((on) => !on);
          }}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            soundOn ? "bg-st-primary text-st-on-primary" : "bg-st-surface text-st-subtle ring-1 ring-st-border"
          }`}
        >
          {soundOn ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
          Sonido de compra
        </button>
      </div>
      {error && (
        <StudioBanner tone="danger" onDismiss={() => setError(null)}>
          {error}
        </StudioBanner>
      )}
      {!data ? (
        <p className="py-10 text-center text-sm text-st-subtle">Cargando órdenes…</p>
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
        refreshKey={(() => {
          const o = detailOrderId ? data?.orders.find((row) => row.id === detailOrderId) : null;
          return o ? `${o.id}:${o.status}:${o.openedCount}:${o.note ?? ""}:${o.platformStatus ?? ""}:${o.paymentStatus ?? ""}` : null;
        })()}
        onOpenOrder={setDetailOrderId}
      />
    </div>
  );
}

/** Por qué va adelante: Rey de los Piratas (rojo), Yonko (azul) o VIP (corona), como en el overlay. */
function RankMark({ order }: { order: Pick<Order, "vip" | "rank"> }) {
  if (order.rank === "king") {
    return (
      <span className="shrink-0 rounded-st-sm bg-st-live-soft px-1.5 py-px text-[10px] font-semibold text-st-live-ink" title="Rey de los Piratas: va primero en la fila">
        Rey
      </span>
    );
  }
  if (order.rank === "yonko") {
    return (
      <span className="shrink-0 rounded-st-sm bg-st-info-soft px-1.5 py-px text-[10px] font-semibold text-st-info-ink" title="Yonko: se brinca a los VIP">
        Yonko
      </span>
    );
  }
  return order.vip ? <Crown className="h-3.5 w-3.5 shrink-0 fill-st-warn-dot text-st-warn-ink" /> : null;
}
