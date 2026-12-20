"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Film, Link2, Loader2 } from "lucide-react";
import Link from "next/link";
import { customerHrefForViewer } from "@/lib/customers/links";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import RecordingPlayer, { type VideoMark } from "@/components/live-stream/RecordingPlayer";
import { isPlayable, type RecordingView } from "@/lib/live-stream/recordingTime";
import {
  LIVE_STREAM_ORDER_STATUS_LABEL,
  isPlatformVoided,
  type LiveStreamOrderStatusValue,
  type PlatformOrder,
} from "@/lib/live-stream/types";

/**
 * Detalle de una orden del stream: qué compró, cuándo, por cuánto, quién, el
 * historial de estados, lo que escribió en el chat y el aviso original de la
 * plataforma (live_checkout_order_created) tal cual llegó.
 */

type HistoryEntry = { from?: string; status: LiveStreamOrderStatusValue; at: string; by?: string | null };

type Detail = {
  order: {
    id: number;
    username: string;
    userId: string | null;
    avatarUrl: string | null;
    productName: string;
    productId: string | null;
    quantity: number;
    priceCents: number | null;
    currency: string | null;
    externalOrderId: string | null;
    firstPurchase: boolean | null;
    origin: string;
    orderNumber: string | null;
    platformStatus: string | null;
    paymentStatus: string | null;
    saleType: string | null;
    platformData: PlatformOrder | null;
    platformSyncedAt: string | null;
    status: LiveStreamOrderStatusValue;
    statusHistory: HistoryEntry[] | null;
    note: string | null;
    liveId: string | null;
    createdAt: string;
  };
  platformPayload: Record<string, unknown> | null;
  eventSource: string | null;
  buyer: {
    totals: {
      ordersAllTime: number;
      spentAllTimeCents: number;
      ordersThisLive: number;
      spentThisLiveCents: number;
      firstOrderAt: string | null;
      lives: number;
    };
    orders: {
      id: number;
      liveId: string | null;
      productName: string;
      quantity: number;
      priceCents: number | null;
      currency: string | null;
      status: LiveStreamOrderStatusValue;
      createdAt: string;
    }[];
    chat: { id: number; text: string | null; createdAt: string }[];
  };
  /** Repetición del live: dónde ver la compra y la apertura del sobre. */
  video: {
    recording: RecordingView | null;
    /** Cuándo la marcaste como despachada (null = todavía no). */
    dispatchedAt?: string | null;
    purchaseSec?: number | null;
    openFromSec?: number | null;
    openToSec?: number | null;
  } | null;
};

const money = (cents: number | null | undefined, currency?: string | null) =>
  cents === null || cents === undefined
    ? "—"
    : `$${(cents / 100).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${currency ? ` ${currency}` : ""}`;

const fullDate = (value: string | number | Date) =>
  new Date(value).toLocaleString("es-MX", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

const shortTime = (value: string) =>
  new Date(value).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });

const STATUS_STYLE: Record<LiveStreamOrderStatusValue, string> = {
  PENDING: "bg-st-warn-soft text-st-warn-ink",
  OPENED: "bg-st-ok-soft text-st-ok-ink",
  REJECTED: "bg-st-border text-st-subtle",
};

/** Estados que ya no existen pero siguen en historiales viejos. */
const LEGACY_STATUS_LABEL: Record<string, string> = { ACCEPTED: "Aceptada", DONE: "Entregada" };

function StatusBadge({ status }: { status: LiveStreamOrderStatusValue }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[status] ?? "bg-st-muted text-st-subtle"}`}>
      {LIVE_STREAM_ORDER_STATUS_LABEL[status] ?? LEGACY_STATUS_LABEL[status] ?? status}
    </span>
  );
}

/** Etiqueta arriba, valor abajo. */
function Field({ label, children, copy }: { label: string; children: React.ReactNode; copy?: string | null }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl bg-st-hover px-3 py-2">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-st-subtle">{label}</span>
      <span className="flex min-w-0 items-center gap-1.5 break-all text-sm font-semibold text-st-ink">
        {children}
        {copy && (
          <button
            type="button"
            title="Copiar"
            onClick={() => {
              navigator.clipboard.writeText(copy).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1200);
              });
            }}
            className="shrink-0 text-st-subtle hover:text-st-text"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        )}
      </span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h3 className="text-sm font-black text-st-ink">{title}</h3>
      {children}
    </section>
  );
}

const str = (value: unknown) =>
  value === null || value === undefined || value === "" ? null : String(value);

export default function OrderDetailDialog({
  orderId,
  onClose,
  refreshKey,
  onOpenOrder,
}: {
  orderId: number | null;
  onClose: () => void;
  /** Cambia cuando el panel recarga (para reflejar cambios de estado). */
  refreshKey: unknown;
  onOpenOrder: (id: number) => void;
}) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!orderId) return;
    try {
      const res = await fetch(`/api/admin/live-stream/orders/${orderId}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? `HTTP ${res.status}`);
      setDetail(json as Detail);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }, [orderId]);

  useEffect(() => {
    setDetail(null);
    load();
  }, [load]);

  // Refresca cuando el panel trae datos nuevos (p. ej. cambió el estado).
  useEffect(() => {
    if (orderId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  const order = detail?.order;
  const payload = detail?.platformPayload ?? null;
  const data = (payload && typeof payload.payload === "object" ? payload.payload : {}) as Record<string, unknown>;
  const platformTime = typeof payload?.timestamp === "number" ? payload.timestamp : null;
  const history = Array.isArray(order?.statusHistory) ? order!.statusHistory! : [];
  const items = order?.platformData?.items ?? [];
  // Precio por unidad solo si es un solo producto (no "sobre + envío").
  const unitCents =
    order?.priceCents !== null && order?.priceCents !== undefined && order.quantity > 1 && items.length <= 1
      ? Math.round(order.priceCents / order.quantity)
      : null;
  const coupons = Array.isArray(data.applied_coupons) ? data.applied_coupons : null;
  const voided = order ? isPlatformVoided(order) : false;
  const platformState = order ? [order.platformStatus, order.paymentStatus].filter(Boolean).join(" / ") : "";
  const saleType = order?.saleType ?? str(data.sale_type);

  return (
    <Dialog open={orderId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto overflow-x-hidden p-4 sm:w-full sm:p-6">
        <DialogTitle className="sr-only">Detalle de la orden</DialogTitle>
        {error ? (
          <p className="text-sm text-st-live-ink">{error}</p>
        ) : !order || !detail ? (
          <p className="py-10 text-center text-sm text-st-subtle">Cargando…</p>
        ) : (
          <div className="flex min-w-0 flex-col gap-5">
            {/* Encabezado */}
            <header className="flex items-center gap-3">
              {order.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={order.avatarUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
              ) : (
                <span className="grid h-12 w-12 place-items-center rounded-full bg-st-primary text-lg font-black uppercase text-st-on-primary">
                  {order.username.slice(0, 1)}
                </span>
              )}
              <div className="flex min-w-0 flex-col gap-1">
                <Link
                  href={customerHrefForViewer(order)}
                  title="Ver ficha del cliente"
                  className="truncate text-xl font-black text-st-ink hover:underline"
                >
                  {order.username}
                </Link>
                <span className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={order.status} />
                  {order.firstPurchase && (
                    <span className="rounded-full bg-st-gold-soft px-2 py-0.5 text-xs font-semibold text-st-gold-ink">
                      1ª compra con nosotros
                    </span>
                  )}
                  {voided && (
                    <span className="rounded-full bg-st-live-soft px-2 py-0.5 text-xs font-semibold text-st-live-ink">
                      Cancelada en Palmstreet ({platformState})
                    </span>
                  )}
                  {order.origin === "backfill" && (
                    <span
                      className="rounded-full bg-st-info-soft px-2 py-0.5 text-xs font-semibold text-st-info-ink"
                      title="No llegó el aviso en vivo; se recuperó de la lista de órdenes de Palmstreet"
                    >
                      Recuperada de la lista
                    </span>
                  )}
                  {order.externalOrderId ? (
                    <span className="rounded-full bg-st-ok-soft px-2 py-0.5 text-xs font-semibold text-st-ok-ink">
                      ✓ Verificada por Palmstreet
                    </span>
                  ) : (
                    <span className="rounded-full bg-st-muted px-2 py-0.5 text-xs font-semibold text-st-subtle">
                      Manual / sin verificar
                    </span>
                  )}
                </span>
              </div>
            </header>

            {/* Video: el clip de cuando la despachaste */}
            <OrderVideo video={detail.video} username={order.username} orderNumber={order.orderNumber ?? String(order.id)} />

            {/* Compra */}
            <Section title="Compra">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="col-span-2 sm:col-span-3">
                  <Field label="Producto">{order.productName}</Field>
                </div>
                {items.length > 1 && (
                  <div className="col-span-2 flex flex-col gap-1 sm:col-span-3">
                    {items.map((item, index) => (
                      <div key={index} className="flex items-center justify-between gap-2 rounded-xl bg-st-hover px-3 py-1.5 text-sm">
                        <span className="min-w-0 truncate">
                          {(item.quantity ?? 1) > 1 && <b>{item.quantity}× </b>}
                          {item.title ?? "(producto)"}
                        </span>
                        <span className="shrink-0 font-semibold">{money(item.totalCents ?? null, order.currency)}</span>
                      </div>
                    ))}
                  </div>
                )}
                <Field label="Cantidad">{order.quantity}</Field>
                <Field label="Monto">{money(order.priceCents, order.currency)}</Field>
                {unitCents !== null && <Field label="Por unidad">{money(unitCents, order.currency)}</Field>}
                <div className="col-span-2 sm:col-span-3">
                  <Field label="Hora de la compra">{fullDate(platformTime ?? order.createdAt)}</Field>
                </div>
                {order.externalOrderId && (
                  <div className="col-span-2 sm:col-span-3">
                    <Field label="Order ID (Palmstreet)" copy={order.externalOrderId}>
                      <code className="font-mono text-xs">{order.externalOrderId}</code>
                    </Field>
                  </div>
                )}
                {order.orderNumber && (
                  <Field label="Número de orden" copy={order.orderNumber}>
                    <code className="font-mono text-xs">{order.orderNumber}</code>
                  </Field>
                )}
                {platformState && (
                  <Field label="Estado en Palmstreet">
                    <span className={voided ? "text-st-live-ink" : ""}>{platformState}</span>
                  </Field>
                )}
                {order.productId && (
                  <Field label="Product ID" copy={order.productId}>
                    <code className="font-mono text-xs">{order.productId}</code>
                  </Field>
                )}
                {saleType && <Field label="Tipo de venta">{saleType}</Field>}
                {str(data.payment_count) && <Field label="Pagos">{str(data.payment_count)}</Field>}
                {str(data.set_quantity) && <Field label="Stock del listing">{str(data.set_quantity)}</Field>}
                {typeof data.sold === "boolean" && <Field label="Agotado">{data.sold ? "Sí" : "No"}</Field>}
                {coupons && <Field label="Cupones">{coupons.length ? coupons.map(String).join(", ") : "Ninguno"}</Field>}
              </div>
            </Section>

            {/* Comprador */}
            <Section title="Comprador">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Field label="En este live">
                  {detail.buyer.totals.ordersThisLive} · {money(detail.buyer.totals.spentThisLiveCents, order.currency)}
                </Field>
                <Field label="Total con nosotros">
                  {detail.buyer.totals.ordersAllTime} · {money(detail.buyer.totals.spentAllTimeCents, order.currency)}
                </Field>
                <Field label="Lives en que compró">{detail.buyer.totals.lives}</Field>
                {detail.buyer.totals.firstOrderAt && (
                  <Field label="Cliente desde">{new Date(detail.buyer.totals.firstOrderAt).toLocaleDateString("es-MX")}</Field>
                )}
                {order.userId && (
                  <div className="col-span-2">
                    <Field label="User ID (Palmstreet)" copy={order.userId}>
                      <code className="font-mono text-xs">{order.userId}</code>
                    </Field>
                  </div>
                )}
              </div>
            </Section>

            <ShippingLinkButton username={order.username} userId={order.userId} />

            {/* Historial */}
            <Section title="Historial">
              <ol className="flex flex-col gap-1.5 border-l-2 border-st-border pl-3">
                <li className="flex flex-col">
                  <span className="text-sm font-semibold text-st-ink">
                    {order.origin === "backfill" ? "Compra (recuperada de la lista de Palmstreet)" : "Compra registrada"}
                  </span>
                  <span className="text-xs text-st-subtle">{fullDate(order.createdAt)}</span>
                </li>
                {history.map((entry, index) => (
                  <li key={index} className="flex flex-col">
                    {entry.from === entry.status ? (
                      // Cambio en la plataforma que no movió la cola.
                      <span className="text-sm font-semibold text-st-ink">Cambio en Palmstreet</span>
                    ) : (
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-st-ink">
                        → <StatusBadge status={entry.status} />
                      </span>
                    )}
                    <span className="text-xs text-st-subtle">
                      {fullDate(entry.at)}
                      {entry.by ? ` · ${entry.by}` : ""}
                    </span>
                  </li>
                ))}
              </ol>
              {order.note && <Field label="Nota">{order.note}</Field>}
            </Section>

            {/* Otras compras */}
            {detail.buyer.orders.length > 1 && (
              <Section title={`Compras de ${order.username}`}>
                <ul className="flex flex-col gap-1">
                  {detail.buyer.orders.map((row) => (
                    <li key={row.id}>
                      <button
                        type="button"
                        onClick={() => onOpenOrder(row.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm ${
                          row.id === order.id ? "bg-st-primary text-st-on-primary" : "bg-st-hover text-st-text hover:bg-st-muted"
                        }`}
                      >
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate font-semibold">
                            {row.quantity > 1 ? `${row.quantity}× ` : ""}
                            {row.productName}
                          </span>
                          <span className="text-xs opacity-70">
                            {new Date(row.createdAt).toLocaleDateString("es-MX")} {shortTime(row.createdAt)}
                            {row.liveId !== order.liveId ? " · otro live" : ""}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end">
                          <span className="font-semibold">{money(row.priceCents, row.currency)}</span>
                          <span className="text-xs opacity-70">{LIVE_STREAM_ORDER_STATUS_LABEL[row.status]}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {/* Chat */}
            <Section title="Lo que escribió en este live">
              {detail.buyer.chat.length === 0 ? (
                <p className="text-sm text-st-subtle">No escribió nada en el chat.</p>
              ) : (
                <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto rounded-xl bg-st-hover p-2">
                  {detail.buyer.chat.map((message) => (
                    <li key={message.id} className="flex gap-2 text-sm">
                      <span className="shrink-0 text-xs text-st-subtle">{shortTime(message.createdAt)}</span>
                      <span className="break-words text-st-text">{message.text}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            {/* Datos originales */}
            {payload && (
              <details className="rounded-xl border border-st-border p-2">
                <summary className="cursor-pointer text-sm font-semibold text-st-subtle">
                  Aviso en vivo de Palmstreet
                </summary>
                <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-st-primary p-2 text-[11px] text-st-on-primary">
                  {JSON.stringify(payload, null, 2)}
                </pre>
              </details>
            )}
            {order.platformData && (
              <details className="rounded-xl border border-st-border p-2">
                <summary className="cursor-pointer text-sm font-semibold text-st-subtle">
                  Lista de órdenes de Palmstreet
                  {order.platformSyncedAt && (
                    <span className="font-normal text-st-subtle"> · actualizada {fullDate(order.platformSyncedAt)}</span>
                  )}
                </summary>
                <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-st-primary p-2 text-[11px] text-st-on-primary">
                  {JSON.stringify(order.platformData, null, 2)}
                </pre>
              </details>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * El clip de la orden: cuando la marcaste como despachada. El sobre se abre
 * antes de marcarla, así que arranca en el despacho anterior y termina unos
 * segundos después de este.
 */
function OrderVideo({ video, username, orderNumber }: { video: Detail["video"]; username: string; orderNumber: string }) {
  const [open, setOpen] = useState(false);
  const recording = video?.recording ?? null;
  if (!recording) {
    return (
      <Section title="Video">
        <p className="rounded-xl bg-st-hover px-3 py-2 text-xs text-st-subtle">
          Aún no tenemos la repetición de este live. Abre tus lives pasados en el portal de Palmstreet con la extensión 0.5.0
          (la trae sola) o pega el link de «Ver repetición» en Live Assistant → Lives.
        </p>
      </Section>
    );
  }
  if (!isPlayable(recording)) {
    return (
      <Section title="Video">
        <p className="rounded-xl bg-st-hover px-3 py-2 text-xs text-st-subtle">La repetición ya caducó en Palmstreet (~71 días).</p>
      </Section>
    );
  }

  if (!video?.dispatchedAt) {
    return (
      <Section title="Video">
        <p className="rounded-xl bg-st-hover px-3 py-2 text-xs text-st-subtle">
          El clip sale cuando la marcas como despachada (abriste su sobre).
        </p>
      </Section>
    );
  }
  const marks: VideoMark[] = [];
  if (video.openFromSec != null) marks.push({ label: "Inicio", sec: video.openFromSec });
  if (video.openToSec != null) marks.push({ label: "Despacho", sec: Math.max(0, video.openToSec - 15) });
  const start = video.openFromSec ?? null;
  const clip =
    video.openFromSec != null && video.openToSec != null
      ? { from: video.openFromSec, to: video.openToSec, label: "el clip del despacho" }
      : null;
  const dispatchedClock = new Date(video.dispatchedAt).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
  const safeName = `${username}-${orderNumber}`.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 60);

  return (
    <Section title="Video">
      {start === null ? (
        <p className="rounded-xl bg-st-hover px-3 py-2 text-xs text-st-subtle">El despacho cae fuera de la grabación.</p>
      ) : open ? (
        <RecordingPlayer liveId={recording.liveId} url={recording.playUrl} startSec={start} marks={marks} clip={clip} fileBase={`ohara-${safeName}`} />
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center justify-center gap-2 rounded-xl bg-st-primary px-3 py-2.5 text-sm font-bold text-st-on-primary hover:bg-st-primary-hover"
        >
          <Film className="h-4 w-4" />
          Ver el clip del despacho ({dispatchedClock})
        </button>
      )}
    </Section>
  );
}

/** Link personal para que el comprador llene su dirección de envío (ver Envíos). */
function ShippingLinkButton({ username, userId }: { username: string; userId: string | null }) {
  const [state, setState] = useState<"idle" | "busy" | "copied" | "error">("idle");
  const copy = async () => {
    setState("busy");
    try {
      const res = await fetch("/api/admin/shipping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "link", username, userId }),
      });
      const json = await res.json();
      if (!json.url) throw new Error();
      await navigator.clipboard.writeText(`¡Hola @${username}! Para enviarte tu pedido de Ohara TCG, llena tus datos aquí: ${json.url}`);
      setState("copied");
    } catch {
      setState("error");
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      disabled={state === "busy"}
      className="flex items-center justify-center gap-2 rounded-xl bg-st-warn-soft px-3 py-2 text-sm font-bold text-st-warn-ink ring-1 ring-st-warn-line hover:bg-st-warn-soft disabled:opacity-60"
    >
      {state === "busy" ? <Loader2 className="h-4 w-4 animate-spin" /> : state === "copied" ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
      {state === "copied" ? "Link copiado: pégalo en el chat" : state === "error" ? "No se pudo, intenta otra vez" : "Copiar link de envío para este comprador"}
    </button>
  );
}
