"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, Check, CheckCircle2, Clock, CreditCard, Loader2, Lock, Package, RotateCcw, Search, Settings2, ShoppingCart, User, X } from "lucide-react";
import Link from "next/link";
import { customerHref } from "@/lib/customers/links";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { Switch } from "@/components/ui/switch";
import type { ClaimBuyer, ClaimItem, ToPackItem } from "@/lib/lists/claims";
import { timeLeft, type ListClaimsApi } from "./useListClaims";
import { CheckoutSettingsCard } from "./CheckoutPanel";
import { PaymentLogCard } from "./PaymentLogCard";

type Money = (value: number, currency?: string | null) => string;
/** Suma precios de varias monedas en USD (un mínimo de $50 MXN no se suma como US$50). */
type SumUsd = (items: Item[]) => number;
type Tab = "active" | "paid" | "pack" | "settings";
type Item = ClaimItem & { contact: string | null };

const mxn = (value: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 }).format(value);
const when = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) : "";

/** Un comprador con muchas cartas: se ven estas y «Ver N más». */
const COLLAPSE_AFTER = 4;

const norm = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Panel del dueño (ya no hay apartados, dueño 2026-12-18), por pestañas:
 *  En proceso — por comprador: carritos pagándose ahorita y reservas (Mystery): pagó, soltar.
 *  Vendidas   — por comprador: cuánto y cuándo pagó (Mercado Pago o marcado a mano), deshacer.
 *  Ajustes    — vender desde la carpeta, cobro con Mercado Pago y registro de pagos.
 */
export function OwnerClaimsDrawer({
  isOpen,
  onClose,
  claims,
  formatMoney,
  toUsd,
  onOpenCard,
}: {
  isOpen: boolean;
  onClose: () => void;
  claims: ListClaimsApi;
  formatMoney: Money;
  /** Abre la carta en el visor de la carpeta (desde «Por empacar»). */
  onOpenCard?: (listCardId: number) => void;
  /** Pasa un precio a USD con el tipo de cambio de la carpeta (para sumar). Sin él se suma tal cual. */
  toUsd?: (value: number, currency?: string | null) => number;
}) {
  const view = claims.view;
  const buyers = useMemo(() => view?.buyers ?? [], [view?.buyers]);
  const summary = view?.summary;
  const sumUsd: SumUsd = (items) =>
    items.reduce((sum, c) => (c.price === null ? sum : sum + (toUsd ? toUsd(c.price, c.currency) : c.price)), 0);
  const paidUsd = sumUsd(buyers.flatMap((b) => b.claims).filter((c) => c.status === "PAID"));
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab | null>(null);

  const toPack = useMemo(() => view?.toPack ?? [], [view?.toPack]);
  const counts = {
    active: summary?.active ?? 0,
    paid: summary?.paid ?? 0,
    pack: toPack.length,
  };
  // Al abrir: la primera pestaña con algo (no se mueve sola después).
  const firstTab: Tab = counts.active ? "active" : counts.paid ? "paid" : "settings";
  const current = tab ?? firstTab;
  useEffect(() => {
    if (!isOpen) setTab(null);
  }, [isOpen]);

  const q = norm(query.trim());
  const matchItem = (buyer: ClaimBuyer, item: Item) =>
    !q || norm(`${buyer.name} ${buyer.contact ?? ""} ${item.card.name} ${item.card.code}`).includes(q);

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: "active", label: "En proceso", count: counts.active },
    { key: "paid", label: "Vendidas", count: counts.paid },
    { key: "pack", label: "Por empacar", count: counts.pack },
    { key: "settings", label: "Ajustes" },
  ];

  return (
    <BaseDrawer isOpen={isOpen} onClose={onClose} desktopModal desktopMaxWidth="max-w-2xl" maxHeight="90vh">
      {/* Un solo scroll; el encabezado con las pestañas se queda arriba. */}
      <div
        className="flex h-[calc(90dvh-2.25rem)] flex-col overflow-y-auto overscroll-contain md:h-[calc(85vh-1rem)]"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex flex-col gap-3 border-b border-slate-200 bg-white px-5 pb-3 pt-2">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <ShoppingCart className="h-5 w-5 text-emerald-600" /> Ventas
              </h2>
              <p className="text-xs text-slate-500">
                {summary ? `Vendido ${formatMoney(paidUsd, "USD")}` : "Cargando…"}
                {view && !view.enabled ? " · venta apagada" : ""}
              </p>
            </div>
            <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`flex h-9 items-center justify-center gap-1.5 rounded-lg px-1 text-xs font-semibold transition-colors ${
                  current === t.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {t.key === "settings" ? <Settings2 className="h-3.5 w-3.5" /> : null}
                <span className="truncate">{t.label}</span>
                {t.count !== undefined ? (
                  <span
                    className={`rounded-full px-1.5 text-[10px] tabular-nums ${
                      t.count
                        ? t.key === "active"
                          ? "bg-sky-100 text-sky-700"
                          : t.key === "pack"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-100 text-emerald-700"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    {t.count}
                  </span>
                ) : null}
              </button>
            ))}
          </div>

          {current !== "settings" ? (
            <label className="flex h-9 items-center gap-2 rounded-lg bg-white px-3 ring-1 ring-slate-200 focus-within:ring-slate-400">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar comprador o carta…"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
              {query ? (
                <button type="button" onClick={() => setQuery("")} aria-label="Borrar búsqueda" className="text-slate-400 hover:text-slate-700">
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </label>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 px-5 pb-6 pt-4">
          {claims.error ? <p className="text-sm font-semibold text-red-600">{claims.error}</p> : null}
          {view?.alerts?.length ? (
            <div className="flex flex-col gap-2 rounded-2xl bg-red-50 p-3 ring-1 ring-red-200">
              <span className="flex items-center gap-1.5 text-sm font-bold text-red-800">
                <AlertTriangle className="h-4 w-4" /> Pagos por revisar
              </span>
              {view.alerts.map((alert) => (
                <div key={alert.checkoutId} className="flex flex-col text-xs text-red-900">
                  <span className="font-semibold">
                    {alert.buyerName} · {mxn(alert.totalMxn)} · {when(alert.at)} · cobro #{alert.checkoutId}
                  </span>
                  <span>{alert.note}</span>
                </div>
              ))}
            </div>
          ) : null}
          {current === "active" ? (
            <ActiveTab buyers={buyers} claims={claims} formatMoney={formatMoney} sumUsd={sumUsd} matchItem={matchItem} enabled={Boolean(view?.enabled)} onJump={setTab} />
          ) : current === "paid" ? (
            <PaidTab buyers={buyers} claims={claims} formatMoney={formatMoney} sumUsd={sumUsd} matchItem={matchItem} onJump={setTab} />
          ) : current === "pack" ? (
            <PackTab
              items={toPack.filter((item) => !q || norm(`${item.buyer} ${item.name} ${item.code}`).includes(q))}
              total={toPack.length}
              onOpenCard={onOpenCard}
            />
          ) : (
            <SettingsTab claims={claims} />
          )}
        </div>
      </div>
    </BaseDrawer>
  );
}

// ─── En proceso ────────────────────────────────────────────────────────────

function ActiveTab({
  buyers,
  claims,
  formatMoney,
  sumUsd,
  matchItem,
  enabled,
  onJump,
}: {
  buyers: ClaimBuyer[];
  claims: ListClaimsApi;
  formatMoney: Money;
  sumUsd: SumUsd;
  matchItem: (buyer: ClaimBuyer, item: Item) => boolean;
  enabled: boolean;
  onJump: (tab: Tab) => void;
}) {
  const rows = buyers
    .map((buyer) => ({ buyer, items: buyer.claims.filter((c) => c.status === "ACTIVE" && matchItem(buyer, c)) }))
    .filter((row) => row.items.length);
  if (!rows.length) {
    return <Empty text={enabled ? "Nadie está pagando ahorita." : "La venta está apagada: préndela en Ajustes."} />;
  }
  return (
    <>
      {rows.map(({ buyer, items }) => (
        <ActiveBuyer key={buyer.key} buyer={buyer} items={items} claims={claims} formatMoney={formatMoney} sumUsd={sumUsd} onJump={onJump} />
      ))}
    </>
  );
}

function ActiveBuyer({
  buyer,
  items,
  claims,
  formatMoney,
  sumUsd,
  onJump,
}: {
  buyer: ClaimBuyer;
  items: Item[];
  claims: ListClaimsApi;
  formatMoney: Money;
  sumUsd: SumUsd;
  onJump: (tab: Tab) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, COLLAPSE_AFTER);
  const active = buyer.claims.filter((c) => c.status === "ACTIVE");
  const bulkKey = (op: string) => `${op}-buyer-${buyer.key}`;
  const reserved = buyer.key.startsWith("g:reserved:");

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
      <BuyerHeader
        buyer={buyer}
        right={
          <span className="flex flex-col items-end">
            <span className="text-lg font-black tabular-nums text-sky-700">{formatMoney(sumUsd(active), "USD")}</span>
            <span className="text-[11px] text-slate-500">
              {reserved ? "reservada" : "pagando"} · {active.length} carta{active.length === 1 ? "" : "s"}
            </span>
          </span>
        }
        extra={[buyer.paidCount ? { label: `${buyer.paidCount} ya pagada${buyer.paidCount === 1 ? "" : "s"}`, tab: "paid" } : null]}
        onJump={onJump}
      />

      <div className="flex flex-col gap-1.5">
        {shown.map((item) => {
          const busy = claims.busy?.endsWith(`-${item.id}`) ?? false;
          const paying = item.kind === "cart";
          const co = buyer.checkout;
          const inReview =
            co?.status === "PENDING" && co.claimIds.includes(item.id) && ["pending", "in_process", "authorized"].includes(co.mpStatus ?? "");
          return (
            <CardRow
              key={item.id}
              item={item}
              formatMoney={formatMoney}
              status={
                paying && inReview ? (
                  <StatusLine tone="amber" icon={<Clock className="h-3.5 w-3.5" />} text="Pago en revisión de Mercado Pago · no se suelta solo" />
                ) : paying ? (
                  <StatusLine
                    tone="sky"
                    icon={<ShoppingCart className="h-3.5 w-3.5" />}
                    text={item.expiresAt ? `Pagando ahora · ${timeLeft(item.expiresAt)}` : "Pagando ahora"}
                  />
                ) : (
                  <StatusLine tone="amber" icon={<Lock className="h-3.5 w-3.5" />} text="Reservada" />
                )
              }
              actions={
                reserved ? undefined : (
                <>
                  <IconAction title="Marcar pagada (queda vendida)" busy={busy} onClick={() => claims.ownerOp("paid", [item.id], `paid-${item.id}`)}>
                    <Check className="h-4 w-4" />
                  </IconAction>
                  <IconAction
                    title="Soltar (vuelve a la venta)"
                    danger
                    busy={busy}
                    onClick={() => {
                      if (inReview && !window.confirm("Mercado Pago está revisando el pago de este comprador: si lo aprueba después, la carta ya estaría a la venta (o vendida a alguien más). Mejor cancela el pago en Mercado Pago y se suelta sola. ¿Soltarla de todos modos?")) return;
                      void claims.ownerOp("release", [item.id], `release-${item.id}`);
                    }}
                  >
                    <X className="h-4 w-4" />
                  </IconAction>
                </>
                )
              }
            />
          );
        })}
        {items.length > COLLAPSE_AFTER ? (
          <button
            type="button"
            onClick={() => setExpanded((on) => !on)}
            className="h-9 rounded-lg text-xs font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
          >
            {expanded ? "Ver menos" : `Ver ${items.length - COLLAPSE_AFTER} más`}
          </button>
        ) : null}
      </div>

      {/* Reserva del Mystery: se maneja en el pool (soltarla aquí la vendería dos veces). */}
      {reserved ? (
        <Link
          href="/studio/mystery"
          className="flex h-10 items-center justify-center rounded-lg bg-slate-50 px-3 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
        >
          Son del Mystery: se manejan en Studio → Mystery
        </Link>
      ) : (
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <button
          type="button"
          disabled={claims.busy === bulkKey("paid")}
          onClick={() => claims.ownerOp("paid", active.map((c) => c.id), bulkKey("paid"))}
          className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {claims.busy === bulkKey("paid") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Pagó todo ({active.length})
        </button>
        <button
          type="button"
          disabled={claims.busy === bulkKey("release")}
          onClick={() => {
            const co = buyer.checkout;
            const review = co?.status === "PENDING" && ["pending", "in_process", "authorized"].includes(co.mpStatus ?? "");
            const warn = review ? "\n\nMercado Pago está revisando el pago de este comprador: si lo aprueba después, la carta ya estaría a la venta (o vendida a alguien más). Mejor cancela el pago en Mercado Pago y se suelta sola." : "";
            if (window.confirm(`¿Soltar las ${active.length} cartas de ${buyer.name}? Vuelven a la venta.${warn}`)) {
              void claims.ownerOp("release", active.map((c) => c.id), bulkKey("release"));
            }
          }}
          className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-red-600 ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-50"
        >
          <X className="h-4 w-4" /> Soltar todo
        </button>
      </div>
      )}
    </div>
  );
}

// ─── Por empacar ───────────────────────────────────────────────────────────

/**
 * Vendidas de ESTA carpeta que faltan por empacar (carpeta y Mystery), en el orden en que se sacan:
 * página → fila → columna. Solo se ve: empacar se hace en Pedidos → Empaque (un solo lugar).
 */
function PackTab({
  items,
  total,
  onOpenCard,
}: {
  items: ToPackItem[];
  total: number;
  onOpenCard?: (listCardId: number) => void;
}) {
  if (!total) return <Empty text="Todo lo vendido de esta carpeta ya está empacado." />;
  const pages = new Map<string, ToPackItem[]>();
  for (const item of items) {
    const key = item.page ? `Página ${item.page}` : "Sin lugar en la carpeta";
    pages.set(key, [...(pages.get(key) ?? []), item]);
  }
  return (
    <>
      <div className="flex items-start justify-between gap-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
        <span>
          <b>{total}</b> carta{total === 1 ? "" : "s"} vendida{total === 1 ? "" : "s"} sin empacar, en el orden de la carpeta.
          Se marcan empacadas en Pedidos.
        </span>
        <Link
          href="/studio/pedidos"
          className="flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 font-semibold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100"
        >
          Empaque <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      {!items.length ? <Empty text="Nada coincide con la búsqueda." /> : null}
      {Array.from(pages.entries()).map(([page, rows]) => (
        <div key={page} className="flex flex-col gap-1.5">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
            <Package className="h-3.5 w-3.5" /> {page} · {rows.length}
          </h3>
          {rows.map((item, i) => (
            <button
              key={`${item.listCardId}-${i}`}
              type="button"
              onClick={() => onOpenCard?.(item.listCardId)}
              className="flex items-center gap-3 rounded-xl bg-white p-2 text-left ring-1 ring-slate-200 hover:bg-slate-50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.src} alt="" className="h-14 w-10 shrink-0 rounded object-cover" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-sm font-semibold text-slate-900">{item.name}</span>
                <span className="truncate text-[11px] text-slate-500">
                  <span className="font-mono">{item.code}</span> · {item.buyer}
                  {item.at ? ` · ${when(item.at)}` : ""}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className="rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">
                  {item.row ? `F${item.row}` : "—"}
                  {item.column ? ` · C${item.column}` : ""}
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    item.via === "mystery" ? "bg-fuchsia-50 text-fuchsia-700" : "bg-emerald-50 text-emerald-700"
                  }`}
                >
                  {item.via === "mystery" ? "Mystery" : "Carpeta"}
                </span>
              </span>
            </button>
          ))}
        </div>
      ))}
    </>
  );
}

// ─── Vendidas ──────────────────────────────────────────────────────────────

function PaidTab({
  buyers,
  claims,
  formatMoney,
  sumUsd,
  matchItem,
  onJump,
}: {
  buyers: ClaimBuyer[];
  claims: ListClaimsApi;
  formatMoney: Money;
  sumUsd: SumUsd;
  matchItem: (buyer: ClaimBuyer, item: Item) => boolean;
  onJump: (tab: Tab) => void;
}) {
  const rows = buyers
    .map((buyer) => {
      const items = buyer.claims.filter((c) => c.status === "PAID" && matchItem(buyer, c));
      const last = items.reduce((max, c) => ((c.closedAt ?? "") > max ? c.closedAt ?? "" : max), "");
      return { buyer, items, last };
    })
    .filter((row) => row.items.length)
    .sort((a, b) => b.last.localeCompare(a.last));
  if (!rows.length) return <Empty text="Todavía no se vende nada." />;

  return (
    <>
      {rows.map(({ buyer, items }) => {
        const total = sumUsd(items);
        // Cada carrito pagado es un cobro aparte: se enseñan todos los que cubren
        // cartas de esta lista (antes solo salía el último y parecía que faltaba dinero).
        const allPaid = buyer.paidCheckouts ?? (buyer.checkout?.status === "PAID" ? [buyer.checkout] : []);
        const paidCheckouts = allPaid
          .filter((co) => items.some((c) => co.claimIds.includes(c.id)))
          .sort((a, b) => (a.paidAt ?? a.createdAt).localeCompare(b.paidAt ?? b.createdAt));
        const paidMxnTotal = Math.round(paidCheckouts.reduce((sum, co) => sum + co.totalMxn, 0) * 100) / 100;
        return (
          <div key={buyer.key} className="flex flex-col gap-2.5 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
            <BuyerHeader
              buyer={buyer}
              right={
                <span className="flex flex-col items-end">
                  <span className="text-lg font-black tabular-nums text-emerald-600">{formatMoney(total, "USD")}</span>
                  <span className="text-[11px] text-slate-500">
                    {items.length} carta{items.length === 1 ? "" : "s"} pagada{items.length === 1 ? "" : "s"}
                  </span>
                </span>
              }
              extra={[buyer.activeCount ? { label: `${buyer.activeCount} en proceso`, tab: "active" } : null]}
              onJump={onJump}
            />
            <div className="flex flex-col gap-1.5">
              {items.map((item) => {
                const busy = claims.busy?.endsWith(`-${item.id}`) ?? false;
                const viaMp = paidCheckouts.some((co) => co.paidVia === "mercadopago" && co.claimIds.includes(item.id));
                return (
                  <CardRow
                    key={item.id}
                    item={item}
                    formatMoney={formatMoney}
                    status={
                      <StatusLine
                        tone="emerald"
                        icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        text={`Pagada${viaMp ? " con Mercado Pago" : ""}${item.closedAt ? ` · ${when(item.closedAt)}` : ""}`}
                      />
                    }
                    actions={
                      buyer.key.startsWith("g:reserved:") ? undefined : (
                      <IconAction title="Deshacer pagado (vuelve a la venta)" busy={busy} onClick={() => claims.ownerOp("unpaid", [item.id], `unpaid-${item.id}`)}>
                        <RotateCcw className="h-4 w-4" />
                      </IconAction>
                      )
                    }
                  />
                );
              })}
            </div>
            {paidCheckouts.length ? (
              <div className="flex flex-col gap-1 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900 ring-1 ring-emerald-200">
                {paidCheckouts.length > 1 ? (
                  <span className="flex items-center gap-1.5 font-semibold">
                    <CreditCard className="h-4 w-4" /> Pagó {mxn(paidMxnTotal)} en {paidCheckouts.length} pagos
                  </span>
                ) : null}
                {paidCheckouts.map((co) => (
                  <span key={co.id} className="flex flex-col gap-0.5">
                    <span className={paidCheckouts.length > 1 ? "flex items-center gap-1.5 pl-5" : "flex items-center gap-1.5 font-semibold"}>
                      {paidCheckouts.length > 1 ? null : <CreditCard className="h-4 w-4" />}
                      {paidCheckouts.length > 1 ? "" : "Pagó "}
                      {mxn(co.totalMxn)}
                      {co.paidVia === "mercadopago" ? " con Mercado Pago" : ""}
                      {co.paidAt ? ` · ${when(co.paidAt)}` : ""}
                      {paidCheckouts.length > 1 ? ` · ${co.itemCount} carta${co.itemCount === 1 ? "" : "s"}` : ""}
                    </span>
                    {co.note ? <span className="pl-5 text-amber-800">{co.note}</span> : null}
                  </span>
                ))}
                <span className="text-[11px] text-emerald-800">Incluye la comisión de Mercado Pago si se la cobras al comprador.</span>
              </div>
            ) : null}
          </div>
        );
      })}
    </>
  );
}

// ─── Ajustes ───────────────────────────────────────────────────────────────

function SettingsTab({ claims }: { claims: ListClaimsApi }) {
  const view = claims.view;
  return (
    <>
      <div className="flex flex-col gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
        <label className="flex items-center justify-between gap-3">
          <span className="flex flex-col">
            <span className="text-sm font-semibold text-slate-900">Vender desde esta carpeta</span>
            <span className="text-xs text-slate-500">Carrito para todos: pagan al momento con Mercado Pago. Apagarlo no toca lo vendido.</span>
          </span>
          <Switch
            checked={Boolean(view?.enabled)}
            disabled={!view || claims.busy === "settings"}
            onCheckedChange={(on) => claims.updateSettings({ claimsEnabled: on })}
          />
        </label>
      </div>
      {view?.checkoutSettings ? <CheckoutSettingsCard claims={claims} settings={view.checkoutSettings} /> : null}
      {view?.checkoutSettings ? <PaymentLogCard /> : null}
    </>
  );
}

// ─── Piezas ────────────────────────────────────────────────────────────────

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">{text}</p>;
}

function BuyerHeader({
  buyer,
  right,
  extra,
  onJump,
}: {
  buyer: ClaimBuyer;
  right: React.ReactNode;
  extra: ({ label: string; tab: Tab } | null)[];
  onJump: (tab: Tab) => void;
}) {
  const more = extra.filter((x): x is { label: string; tab: Tab } => Boolean(x));
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex min-w-0 flex-col">
        <span className="flex items-center gap-1.5 truncate text-base font-bold text-slate-900">
          <User className="h-4 w-4 shrink-0 text-slate-400" />
          {/^(u:\d+|g:[0-9a-f]{64})$/.test(buyer.key) ? (
            <Link href={`${customerHref(buyer.key)}?name=${encodeURIComponent(buyer.name)}`} className="truncate hover:underline">
              {buyer.name}
            </Link>
          ) : (
            <span className="truncate">{buyer.name}</span>
          )}
          <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${buyer.isGuest ? "bg-slate-100 text-slate-500" : "bg-indigo-100 text-indigo-700"}`}>
            {buyer.isGuest ? "sin cuenta" : "con cuenta"}
          </span>
        </span>
        {buyer.contact ? <span className="truncate text-xs text-slate-500">{buyer.contact}</span> : null}
        {more.length ? (
          <span className="flex flex-wrap items-center gap-1 text-[11px] text-slate-400">
            También:
            {more.map((x) => (
              <button key={x.tab} type="button" onClick={() => onJump(x.tab)} className="font-semibold text-slate-600 underline-offset-2 hover:underline">
                {x.label}
              </button>
            ))}
          </span>
        ) : null}
      </div>
      {right}
    </div>
  );
}

const TONE = {
  amber: "bg-amber-100 text-amber-800",
  sky: "bg-sky-100 text-sky-700",
  emerald: "bg-emerald-100 text-emerald-700",
} as const;

function StatusLine({ tone, icon, text }: { tone: keyof typeof TONE; icon: React.ReactNode; text: string }) {
  return (
    <span className={`inline-flex max-w-full items-center gap-1 self-start rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONE[tone]}`}>
      {icon}
      <span className="truncate">{text}</span>
    </span>
  );
}

function CardRow({ item, formatMoney, status, actions }: { item: Item; formatMoney: Money; status?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex gap-2.5 rounded-xl bg-slate-50 p-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={item.card.src} alt="" className="h-[64px] w-[46px] shrink-0 rounded-md object-cover" />
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold text-slate-900">{item.card.name}</span>
            <span className="truncate font-mono text-[11px] text-slate-500">
              {item.card.code}
              {item.card.page ? ` · pág. ${item.card.page}` : ""}
            </span>
          </div>
          <span className="shrink-0 text-sm font-bold tabular-nums text-slate-800">{item.price !== null ? formatMoney(item.price, item.currency) : "—"}</span>
        </div>
        {status || actions ? (
          <div className="flex items-center justify-between gap-2">
            {status ?? <span />}
            {actions ? <span className="flex items-center gap-1.5">{actions}</span> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function IconAction({
  title,
  onClick,
  busy,
  danger,
  children,
}: {
  title: string;
  onClick: () => void;
  busy?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={busy}
      onClick={onClick}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 disabled:opacity-40 ${
        danger ? "bg-white text-slate-400 ring-slate-200 hover:bg-red-50 hover:text-red-600" : "bg-white text-emerald-600 ring-emerald-200 hover:bg-emerald-50"
      }`}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : children}
    </button>
  );
}

