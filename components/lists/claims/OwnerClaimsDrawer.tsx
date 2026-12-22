"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, Check, CheckCircle2, Clock, CreditCard, Loader2, Lock, Package, RotateCcw, Settings2, ShoppingCart, User, X } from "lucide-react";
import Link from "next/link";
import { customerHref } from "@/lib/customers/links";
import { Badge, Button, Price, ResponsiveModal, SearchField, Segmented } from "@/components/oh";
import { Switch } from "@/components/ui/switch";
import type { ClaimBuyer, ClaimItem, ToPackItem } from "@/lib/lists/claims";
import { timeLeft, type ListClaimsApi } from "./useListClaims";
import { CheckoutSettingsCard } from "./CheckoutPanel";
import { PaymentLogCard } from "./PaymentLogCard";
import { useI18n } from "@/components/i18n/I18nProvider";

type Money = (value: number, currency?: string | null) => string;
/** Suma precios de varias monedas en USD (un mínimo de $50 MXN no se suma como US$50). */
type SumUsd = (items: Item[]) => number;
type Tab = "active" | "paid" | "pack" | "settings";
type Item = ClaimItem & { contact: string | null };

const mxn = (value: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 }).format(value);
const when = (iso: string | null | undefined, locale = "es-MX") =>
  iso ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) : "";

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
  const { tx, locale } = useI18n();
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
    { key: "active", label: tx("En proceso", "In progress"), count: counts.active },
    { key: "paid", label: tx("Vendidas", "Sold"), count: counts.paid },
    { key: "pack", label: tx("Por empacar", "To pack"), count: counts.pack },
    { key: "settings", label: tx("Ajustes", "Settings") },
  ];

  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={tx("Ventas", "Sales")}
      description={
        <>
          {summary ? (
            <>
              {tx("Vendido", "Sold")} <span className="font-oh-mono font-semibold tabular-nums text-oh-gold-ink">{formatMoney(paidUsd, "USD")}</span>
            </>
          ) : (
            tx("Cargando…", "Loading…")
          )}
          {view && !view.enabled ? tx(" · venta apagada", " · sales off") : ""}
        </>
      }
      size="lg"
      fullOnMobile
    >
      {/* Un solo scroll; las pestañas y el buscador se quedan arriba. */}
      <div className="sticky top-0 z-10 -mx-5 flex flex-col gap-3 border-b border-oh-border bg-oh-raised px-5 pb-3 pt-1 md:-mx-7 md:px-7">
        <div className="oh-scroll-x -mx-1 px-1">
          <Segmented<Tab>
            ariaLabel={tx("Ventas", "Sales")}
            value={current}
            onChange={setTab}
            className="min-w-max"
            options={tabs.map((t) => ({
              value: t.key,
              label: (
                <span className="flex items-center gap-1.5">
                  {t.key === "settings" ? <Settings2 className="h-3.5 w-3.5" aria-hidden /> : null}
                  {t.label}
                  {t.count !== undefined && t.count > 0 ? (
                    <span
                      className={`rounded-full px-1.5 font-oh-mono text-[11px] tabular-nums ${
                        current === t.key
                          ? "bg-oh-on-primary/15"
                          : t.key === "pack"
                            ? "bg-oh-warn-soft text-oh-warn"
                            : t.key === "active"
                              ? "bg-oh-gold-soft text-oh-gold-ink"
                              : "bg-oh-ok-soft text-oh-ok"
                      }`}
                    >
                      {t.count}
                    </span>
                  ) : t.count !== undefined ? (
                    <span className="font-oh-mono text-[11px] tabular-nums opacity-60">0</span>
                  ) : null}
                </span>
              ),
            }))}
          />
        </div>

        {current !== "settings" ? (
          <SearchField
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onClear={() => setQuery("")}
            placeholder={tx("Buscar comprador o carta…", "Search buyer or card…")}
            wrapperClassName="h-11 shadow-none"
          />
        ) : null}
      </div>

      <div className="flex flex-col gap-3 pt-4">
        {claims.error ? <p className="rounded-xl bg-oh-live-soft px-3 py-2 text-sm font-semibold text-oh-live">{claims.error}</p> : null}
        {view?.alerts?.length ? (
          <div className="flex flex-col gap-2 rounded-oh-card bg-oh-live-soft p-3.5">
            <span className="flex items-center gap-1.5 text-[15px] font-semibold text-oh-live">
              <AlertTriangle className="h-4 w-4" aria-hidden /> {tx("Pagos por revisar", "Payments to review")}
            </span>
            {view.alerts.map((alert) => (
              <div key={alert.checkoutId} className="flex flex-col text-sm text-oh-ink">
                <span className="font-semibold">
                  {alert.buyerName} · <span className="font-oh-mono tabular-nums">{mxn(alert.totalMxn)}</span> · {when(alert.at, locale)} · {tx("cobro", "charge")} #
                  {alert.checkoutId}
                </span>
                <span className="text-oh-subtle">{alert.note}</span>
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
    </ResponsiveModal>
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
  const { tx } = useI18n();
  const rows = buyers
    .map((buyer) => ({ buyer, items: buyer.claims.filter((c) => c.status === "ACTIVE" && matchItem(buyer, c)) }))
    .filter((row) => row.items.length);
  if (!rows.length) {
    return <Empty
        text={
          enabled
            ? tx("Nadie está pagando ahorita.", "No one is paying right now.")
            : tx("La venta está apagada: préndela en Ajustes.", "Sales are off: turn them on in Settings.")
        }
      />;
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
  const { tx, lang } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, COLLAPSE_AFTER);
  const active = buyer.claims.filter((c) => c.status === "ACTIVE");
  const bulkKey = (op: string) => `${op}-buyer-${buyer.key}`;
  const reserved = buyer.key.startsWith("g:reserved:");

  return (
    <div className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-3.5 shadow-oh-xs">
      <BuyerHeader
        buyer={buyer}
        right={
          <span className="flex flex-col items-end">
            <Price className="text-lg">{formatMoney(sumUsd(active), "USD")}</Price>
            <span className="text-xs text-oh-subtle">
              {reserved ? tx("reservada", "reserved") : tx("pagando", "paying")} ·{" "}
              {tx(`${active.length} carta${active.length === 1 ? "" : "s"}`, `${active.length} card${active.length === 1 ? "" : "s"}`)}
            </span>
          </span>
        }
        extra={[
          buyer.paidCount
            ? {
                label: tx(
                  `${buyer.paidCount} ya pagada${buyer.paidCount === 1 ? "" : "s"}`,
                  `${buyer.paidCount} already paid`
                ),
                tab: "paid",
              }
            : null,
        ]}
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
                  <StatusLine tone="warn" icon={<Clock className="h-3.5 w-3.5" />} text={tx("Pago en revisión de Mercado Pago · no se suelta solo", "Payment under review by Mercado Pago · won't be released automatically")} />
                ) : paying ? (
                  <StatusLine
                    tone="gold"
                    icon={<ShoppingCart className="h-3.5 w-3.5" />}
                    text={item.expiresAt ? `${tx("Pagando ahora", "Paying now")} · ${timeLeft(item.expiresAt, undefined, lang)}` : tx("Pagando ahora", "Paying now")}
                  />
                ) : (
                  <StatusLine tone="warn" icon={<Lock className="h-3.5 w-3.5" />} text={tx("Reservada", "Reserved")} />
                )
              }
              actions={
                reserved ? undefined : (
                <>
                  <IconAction title={tx("Marcar pagada (queda vendida)", "Mark paid (stays sold)")} busy={busy} onClick={() => claims.ownerOp("paid", [item.id], `paid-${item.id}`)}>
                    <Check className="h-4 w-4" />
                  </IconAction>
                  <IconAction
                    title={tx("Soltar (vuelve a la venta)", "Release (back on sale)")}
                    danger
                    busy={busy}
                    onClick={() => {
                      if (
                        inReview &&
                        !window.confirm(
                          tx(
                            "Mercado Pago está revisando el pago de este comprador: si lo aprueba después, la carta ya estaría a la venta (o vendida a alguien más). Mejor cancela el pago en Mercado Pago y se suelta sola. ¿Soltarla de todos modos?",
                            "Mercado Pago is reviewing this buyer's payment: if it's approved later, the card would already be on sale (or sold to someone else). It's better to cancel the payment in Mercado Pago and it releases on its own. Release it anyway?"
                          )
                        )
                      )
                        return;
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
            className="oh-press h-10 rounded-full border border-oh-border text-sm font-semibold text-oh-subtle hover:text-oh-ink"
          >
            {expanded ? tx("Ver menos", "Show less") : tx(`Ver ${items.length - COLLAPSE_AFTER} más`, `Show ${items.length - COLLAPSE_AFTER} more`)}
          </button>
        ) : null}
      </div>

      {/* Reserva del Mystery: se maneja en el pool (soltarla aquí la vendería dos veces). */}
      {reserved ? (
        <Link
          href="/studio/mystery"
          className="oh-press flex min-h-11 items-center justify-center rounded-oh-control bg-oh-muted px-4 text-center text-sm font-semibold text-oh-subtle hover:text-oh-ink"
        >
          {tx("Son del Mystery: se manejan en Studio → Mystery", "These are from Mystery: manage them in Studio → Mystery")}
        </Link>
      ) : (
      <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap">
        <Button
          size="sm"
          disabled={claims.busy === bulkKey("paid")}
          onClick={() => claims.ownerOp("paid", active.map((c) => c.id), bulkKey("paid"))}
          className="h-11 md:h-10"
        >
          {claims.busy === bulkKey("paid") ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
          {tx("Pagó todo", "Paid all")} (<span className="font-oh-mono tabular-nums">{active.length}</span>)
        </Button>
        <Button
          variant="danger"
          size="sm"
          className="h-11 md:h-10"
          disabled={claims.busy === bulkKey("release")}
          onClick={() => {
            const co = buyer.checkout;
            const review = co?.status === "PENDING" && ["pending", "in_process", "authorized"].includes(co.mpStatus ?? "");
            const warn = review
              ? tx(
                  "\n\nMercado Pago está revisando el pago de este comprador: si lo aprueba después, la carta ya estaría a la venta (o vendida a alguien más). Mejor cancela el pago en Mercado Pago y se suelta sola.",
                  "\n\nMercado Pago is reviewing this buyer's payment: if it's approved later, the card would already be on sale (or sold to someone else). It's better to cancel the payment in Mercado Pago and it releases on its own."
                )
              : "";
            if (
              window.confirm(
                tx(
                  `¿Soltar las ${active.length} cartas de ${buyer.name}? Vuelven a la venta.${warn}`,
                  `Release ${buyer.name}'s ${active.length} cards? They go back on sale.${warn}`
                )
              )
            ) {
              void claims.ownerOp("release", active.map((c) => c.id), bulkKey("release"));
            }
          }}
        >
          <X className="h-4 w-4" aria-hidden /> {tx("Soltar todo", "Release all")}
        </Button>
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
  const { tx, locale } = useI18n();
  if (!total) return <Empty text={tx("Todo lo vendido de esta carpeta ya está empacado.", "Everything sold from this folder is already packed.")} />;
  const pages = new Map<string, ToPackItem[]>();
  for (const item of items) {
    const key = item.page ? tx(`Página ${item.page}`, `Page ${item.page}`) : tx("Sin lugar en la carpeta", "No spot in the folder");
    pages.set(key, [...(pages.get(key) ?? []), item]);
  }
  return (
    <>
      <div className="flex items-start justify-between gap-3 rounded-oh-card bg-oh-warn-soft p-3.5 text-sm text-oh-ink">
        <span>
          <b>{total}</b>{" "}
          {tx(
            `carta${total === 1 ? "" : "s"} vendida${total === 1 ? "" : "s"} sin empacar, en el orden de la carpeta. Se marcan empacadas en Pedidos.`,
            `sold card${total === 1 ? "" : "s"} not packed yet, in folder order. They're marked packed in Orders.`
          )}
        </span>
        <Link
          href="/studio/pedidos"
          className="oh-press flex h-10 shrink-0 items-center gap-1 rounded-oh-control bg-oh-surface px-3.5 font-semibold text-oh-ink shadow-oh-xs hover:brightness-95"
        >
          {tx("Empaque", "Packing")} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>
      {!items.length ? <Empty text={tx("Nada coincide con la búsqueda.", "Nothing matches your search.")} /> : null}
      {Array.from(pages.entries()).map(([page, rows]) => (
        <div key={page} className="flex flex-col gap-1.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-oh-subtle">
            <Package className="h-3.5 w-3.5" aria-hidden /> {page} · <span className="font-oh-mono">{rows.length}</span>
          </h3>
          {rows.map((item, i) => (
            <button
              key={`${item.listCardId}-${i}`}
              type="button"
              onClick={() => onOpenCard?.(item.listCardId)}
              className="oh-press flex items-center gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-2.5 text-left hover:border-oh-ink/30"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.src} alt="" className="h-[64px] w-[46px] shrink-0 rounded-[8px] object-cover" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[15px] font-semibold text-oh-ink">{item.name}</span>
                <span className="truncate text-xs text-oh-subtle">
                  <span className="font-oh-mono">{item.code}</span> · {item.buyer}
                  {item.at ? ` · ${when(item.at, locale)}` : ""}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className="rounded-full bg-oh-primary px-2 py-0.5 font-oh-mono text-[11px] font-semibold text-oh-on-primary">
                  {item.row ? tx(`F${item.row}`, `R${item.row}`) : "—"}
                  {item.column ? ` · C${item.column}` : ""}
                </span>
                <Badge tone={item.via === "mystery" ? "gold" : "neutral"} className="h-5 px-2 text-[10.5px]">
                  {item.via === "mystery" ? "Mystery" : tx("Carpeta", "Folder")}
                </Badge>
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
  const { tx, locale } = useI18n();
  const rows = buyers
    .map((buyer) => {
      const items = buyer.claims.filter((c) => c.status === "PAID" && matchItem(buyer, c));
      const last = items.reduce((max, c) => ((c.closedAt ?? "") > max ? c.closedAt ?? "" : max), "");
      return { buyer, items, last };
    })
    .filter((row) => row.items.length)
    .sort((a, b) => b.last.localeCompare(a.last));
  if (!rows.length) return <Empty text={tx("Todavía no se vende nada.", "Nothing sold yet.")} />;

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
          <div key={buyer.key} className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-3.5 shadow-oh-xs">
            <BuyerHeader
              buyer={buyer}
              right={
                <span className="flex flex-col items-end">
                  <Price className="text-lg">{formatMoney(total, "USD")}</Price>
                  <span className="text-xs text-oh-subtle">
                    {tx(
                      `${items.length} carta${items.length === 1 ? "" : "s"} pagada${items.length === 1 ? "" : "s"}`,
                      `${items.length} paid card${items.length === 1 ? "" : "s"}`
                    )}
                  </span>
                </span>
              }
              extra={[buyer.activeCount ? { label: tx(`${buyer.activeCount} en proceso`, `${buyer.activeCount} in progress`), tab: "active" } : null]}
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
                        tone="ok"
                        icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        text={`${tx("Pagada", "Paid")}${viaMp ? tx(" con Mercado Pago", " with Mercado Pago") : ""}${
                          item.closedAt ? ` · ${when(item.closedAt, locale)}` : ""
                        }`}
                      />
                    }
                    actions={
                      buyer.key.startsWith("g:reserved:") ? undefined : (
                      <IconAction title={tx("Deshacer pagado (vuelve a la venta)", "Undo paid (back on sale)")} busy={busy} onClick={() => claims.ownerOp("unpaid", [item.id], `unpaid-${item.id}`)}>
                        <RotateCcw className="h-4 w-4" />
                      </IconAction>
                      )
                    }
                  />
                );
              })}
            </div>
            {paidCheckouts.length ? (
              <div className="flex flex-col gap-1 rounded-xl bg-oh-ok-soft px-3 py-2.5 text-sm text-oh-ink">
                {paidCheckouts.length > 1 ? (
                  <span className="flex items-center gap-1.5 font-semibold">
                    <CreditCard className="h-4 w-4" />{" "}
                    {tx(
                      `Pagó ${mxn(paidMxnTotal)} en ${paidCheckouts.length} pagos`,
                      `Paid ${mxn(paidMxnTotal)} in ${paidCheckouts.length} payments`
                    )}
                  </span>
                ) : null}
                {paidCheckouts.map((co) => (
                  <span key={co.id} className="flex flex-col gap-0.5">
                    <span className={paidCheckouts.length > 1 ? "flex items-center gap-1.5 pl-5" : "flex items-center gap-1.5 font-semibold"}>
                      {paidCheckouts.length > 1 ? null : <CreditCard className="h-4 w-4" />}
                      {paidCheckouts.length > 1 ? "" : tx("Pagó ", "Paid ")}
                      {mxn(co.totalMxn)}
                      {co.paidVia === "mercadopago" ? tx(" con Mercado Pago", " with Mercado Pago") : ""}
                      {co.paidAt ? ` · ${when(co.paidAt, locale)}` : ""}
                      {paidCheckouts.length > 1
                        ? tx(
                            ` · ${co.itemCount} carta${co.itemCount === 1 ? "" : "s"}`,
                            ` · ${co.itemCount} card${co.itemCount === 1 ? "" : "s"}`
                          )
                        : ""}
                    </span>
                    {co.note ? <span className="pl-5 text-oh-warn">{co.note}</span> : null}
                  </span>
                ))}
                <span className="text-xs text-oh-subtle">{tx("Incluye la comisión de Mercado Pago si se la cobras al comprador.", "Includes the Mercado Pago fee if you charge it to the buyer.")}</span>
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
  const { tx } = useI18n();
  const view = claims.view;
  return (
    <>
      <div className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-3.5">
        <label className="flex items-center justify-between gap-3">
          <span className="flex flex-col gap-0.5">
            <span className="text-[15px] font-semibold text-oh-ink">{tx("Vender desde esta carpeta", "Sell from this folder")}</span>
            <span className="text-sm text-oh-subtle">{tx("Carrito para todos: pagan al momento con Mercado Pago. Apagarlo no toca lo vendido.", "Cart for everyone: they pay right away with Mercado Pago. Turning it off doesn't affect what's sold.")}</span>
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
  return <p className="rounded-oh-card bg-oh-muted px-4 py-10 text-center text-[15px] text-oh-subtle">{text}</p>;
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
  const { tx } = useI18n();
  const more = extra.filter((x): x is { label: string; tab: Tab } => Boolean(x));
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex min-w-0 flex-col">
        <span className="flex items-center gap-1.5 truncate text-base font-semibold text-oh-ink">
          <User className="h-4 w-4 shrink-0 text-oh-subtle" aria-hidden />
          {/^(u:\d+|g:[0-9a-f]{64})$/.test(buyer.key) ? (
            <Link href={`${customerHref(buyer.key)}?name=${encodeURIComponent(buyer.name)}`} className="truncate hover:underline">
              {buyer.name}
            </Link>
          ) : (
            <span className="truncate">{buyer.name}</span>
          )}
          <Badge tone={buyer.isGuest ? "neutral" : "gold"} className="h-5 shrink-0 px-2 text-[10.5px]">
            {buyer.isGuest ? tx("sin cuenta", "no account") : tx("con cuenta", "has account")}
          </Badge>
        </span>
        {buyer.contact ? <span className="truncate text-sm text-oh-subtle">{buyer.contact}</span> : null}
        {more.length ? (
          <span className="flex flex-wrap items-center gap-1 text-xs text-oh-subtle">
            {tx("También:", "Also:")}
            {more.map((x) => (
              <button key={x.tab} type="button" onClick={() => onJump(x.tab)} className="font-semibold text-oh-ink underline-offset-2 hover:underline">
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
  warn: "bg-oh-warn-soft text-oh-warn",
  gold: "bg-oh-gold-soft text-oh-gold-ink",
  ok: "bg-oh-ok-soft text-oh-ok",
} as const;

function StatusLine({ tone, icon, text }: { tone: keyof typeof TONE; icon: React.ReactNode; text: string }) {
  return (
    <span className={`inline-flex min-w-0 max-w-full items-center gap-1 self-start rounded-oh-badge px-2 py-0.5 text-[11.5px] font-semibold ${TONE[tone]}`}>
      {icon}
      <span className="truncate">{text}</span>
    </span>
  );
}

function CardRow({ item, formatMoney, status, actions }: { item: Item; formatMoney: Money; status?: React.ReactNode; actions?: React.ReactNode }) {
  const { tx } = useI18n();
  return (
    <div className="flex gap-3 rounded-xl bg-oh-muted/70 p-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={item.card.src} alt="" className="h-[64px] w-[46px] shrink-0 rounded-[8px] object-cover" />
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold text-oh-ink">{item.card.name}</span>
            <span className="truncate font-oh-mono text-xs tabular-nums text-oh-subtle">
              {item.card.code}
              {item.card.page ? tx(` · pág. ${item.card.page}`, ` · p. ${item.card.page}`) : ""}
            </span>
          </div>
          <Price className="shrink-0 text-sm">{item.price !== null ? formatMoney(item.price, item.currency) : "—"}</Price>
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
      className={`oh-press grid h-10 w-10 shrink-0 place-items-center rounded-full border bg-oh-surface disabled:opacity-40 ${
        danger ? "border-oh-border text-oh-subtle hover:bg-oh-live-soft hover:text-oh-live" : "border-oh-ok/40 text-oh-ok hover:bg-oh-ok-soft"
      }`}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : children}
    </button>
  );
}

