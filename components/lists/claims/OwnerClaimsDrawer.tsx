"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Hand,
  Loader2,
  RotateCcw,
  Search,
  Settings2,
  ShoppingCart,
  TimerReset,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { customerHref } from "@/lib/customers/links";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { Switch } from "@/components/ui/switch";
import type { ClaimBuyer, ClaimItem } from "@/lib/lists/claims";
import { timeLeft, type ListClaimsApi } from "./useListClaims";
import { BuyerCheckout, CheckoutSettingsCard } from "./CheckoutPanel";

type Money = (value: number, currency?: string | null) => string;
type Tab = "active" | "waiting" | "paid" | "settings";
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
 * Panel del dueño, por pestañas para no perderse:
 *  Por cobrar — apartadas (y «Pagando» del carrito) por comprador: link de pago, +72 h, pagó, liberar.
 *  En espera  — por CARTA: quién la tiene ahora y la fila en orden (1 = el siguiente).
 *  Pagadas    — por comprador: cuánto y cuándo pagó (Mercado Pago o marcado a mano), deshacer.
 *  Ajustes    — vender desde la carpeta y cobro con Mercado Pago.
 */
export function OwnerClaimsDrawer({
  isOpen,
  onClose,
  claims,
  listName,
  formatMoney,
}: {
  isOpen: boolean;
  onClose: () => void;
  claims: ListClaimsApi;
  listName: string;
  formatMoney: Money;
}) {
  const view = claims.view;
  const buyers = useMemo(() => view?.buyers ?? [], [view?.buyers]);
  const summary = view?.summary;
  const currency = buyers.flatMap((b) => b.claims).find((c) => c.currency)?.currency ?? "USD";
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab | null>(null);

  const counts = {
    active: summary?.active ?? 0,
    waiting: summary?.waiting ?? 0,
    paid: summary?.paid ?? 0,
  };
  // Al abrir: la primera pestaña con algo (no se mueve sola después).
  const firstTab: Tab = counts.active ? "active" : counts.waiting ? "waiting" : counts.paid ? "paid" : "settings";
  const current = tab ?? firstTab;
  useEffect(() => {
    if (!isOpen) setTab(null);
  }, [isOpen]);

  const q = norm(query.trim());
  const matchItem = (buyer: ClaimBuyer, item: Item) =>
    !q || norm(`${buyer.name} ${buyer.contact ?? ""} ${item.card.name} ${item.card.code}`).includes(q);

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: "active", label: "Por cobrar", count: counts.active },
    { key: "waiting", label: "En espera", count: counts.waiting },
    { key: "paid", label: "Pagadas", count: counts.paid },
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
                <Hand className="h-5 w-5 text-amber-500" /> Apartados
              </h2>
              <p className="text-xs text-slate-500">
                {summary
                  ? `Por cobrar ${formatMoney(summary.activeTotal, currency)} · cobrado ${formatMoney(summary.paidTotal, currency)}`
                  : "Cargando…"}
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
                          ? "bg-amber-100 text-amber-800"
                          : t.key === "waiting"
                            ? "bg-sky-100 text-sky-700"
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
          {current === "active" ? (
            <ActiveTab buyers={buyers} claims={claims} listName={listName} formatMoney={formatMoney} matchItem={matchItem} enabled={Boolean(view?.enabled)} onJump={setTab} />
          ) : current === "waiting" ? (
            <WaitingTab buyers={buyers} claims={claims} formatMoney={formatMoney} matchItem={matchItem} />
          ) : current === "paid" ? (
            <PaidTab buyers={buyers} claims={claims} formatMoney={formatMoney} matchItem={matchItem} onJump={setTab} />
          ) : (
            <SettingsTab claims={claims} />
          )}
        </div>
      </div>
    </BaseDrawer>
  );
}

// ─── Por cobrar ────────────────────────────────────────────────────────────

function ActiveTab({
  buyers,
  claims,
  listName,
  formatMoney,
  matchItem,
  enabled,
  onJump,
}: {
  buyers: ClaimBuyer[];
  claims: ListClaimsApi;
  listName: string;
  formatMoney: Money;
  matchItem: (buyer: ClaimBuyer, item: Item) => boolean;
  enabled: boolean;
  onJump: (tab: Tab) => void;
}) {
  const rows = buyers
    .map((buyer) => ({ buyer, items: buyer.claims.filter((c) => c.status === "ACTIVE" && matchItem(buyer, c)) }))
    .filter((row) => row.items.length);
  if (!rows.length) {
    return <Empty text={enabled ? "Nadie te debe nada ahorita." : "La venta está apagada: préndela en Ajustes."} />;
  }
  return (
    <>
      {rows.map(({ buyer, items }) => (
        <ActiveBuyer key={buyer.key} buyer={buyer} items={items} claims={claims} listName={listName} formatMoney={formatMoney} onJump={onJump} />
      ))}
    </>
  );
}

function ActiveBuyer({
  buyer,
  items,
  claims,
  listName,
  formatMoney,
  onJump,
}: {
  buyer: ClaimBuyer;
  items: Item[];
  claims: ListClaimsApi;
  listName: string;
  formatMoney: Money;
  onJump: (tab: Tab) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, COLLAPSE_AFTER);
  const active = buyer.claims.filter((c) => c.status === "ACTIVE");
  const currency = active.find((c) => c.currency)?.currency ?? "USD";
  const bulkKey = (op: string) => `${op}-buyer-${buyer.key}`;
  const reserved = buyer.key.startsWith("g:reserved:");

  const copyMessage = async () => {
    const lines = active.map((c) => `• ${c.card.code} ${c.card.name}${c.price !== null ? ` — ${formatMoney(c.price, c.currency)}` : ""}`);
    const text = [`¡Hola ${buyer.name}! 🙌 Estas son tus cartas apartadas de “${listName}”:`, ...lines, `Total: ${formatMoney(buyer.activeTotal, currency)}`].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin portapapeles */
    }
  };

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
      <BuyerHeader
        buyer={buyer}
        right={
          <span className="flex flex-col items-end">
            <span className="text-lg font-black tabular-nums text-amber-600">{formatMoney(buyer.activeTotal, currency)}</span>
            <span className="text-[11px] text-slate-500">
              por cobrar · {active.length} carta{active.length === 1 ? "" : "s"}
            </span>
          </span>
        }
        extra={[
          buyer.waitingCount ? { label: `${buyer.waitingCount} en espera`, tab: "waiting" } : null,
          buyer.paidCount ? { label: `${buyer.paidCount} ya pagada${buyer.paidCount === 1 ? "" : "s"}`, tab: "paid" } : null,
        ]}
        onJump={onJump}
      />

      <div className="flex flex-col gap-1.5">
        {shown.map((item) => {
          const busy = claims.busy?.endsWith(`-${item.id}`) ?? false;
          const paying = item.kind === "cart";
          return (
            <CardRow
              key={item.id}
              item={item}
              formatMoney={formatMoney}
              status={
                paying ? (
                  <StatusLine tone="sky" icon={<ShoppingCart className="h-3.5 w-3.5" />} text="Pagando ahora (carrito)" />
                ) : (
                  <StatusLine
                    tone="amber"
                    icon={<Hand className="h-3.5 w-3.5" />}
                    text={item.expiresAt ? `Apartada · se libera en ${timeLeft(item.expiresAt)}` : "Apartada"}
                  />
                )
              }
              actions={
                <>
                  {!paying && item.expiresAt ? (
                    <IconAction title="+72 h para pagar" busy={busy} onClick={() => claims.ownerOp("extend", [item.id], `extend-${item.id}`)}>
                      <TimerReset className="h-4 w-4" />
                    </IconAction>
                  ) : null}
                  <IconAction title="Marcar pagada (queda vendida)" busy={busy} onClick={() => claims.ownerOp("paid", [item.id], `paid-${item.id}`)}>
                    <Check className="h-4 w-4" />
                  </IconAction>
                  <IconAction title="Liberar (pasa al siguiente en espera)" danger busy={busy} onClick={() => claims.ownerOp("release", [item.id], `release-${item.id}`)}>
                    <X className="h-4 w-4" />
                  </IconAction>
                </>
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

      {/* Reserva del dueño (Mystery Pack…): no se le cobra a nadie. */}
      {reserved ? null : <BuyerCheckout buyer={buyer} claims={claims} listName={listName} />}

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {reserved ? null : (
          <button
            type="button"
            onClick={copyMessage}
            className="col-span-2 flex h-10 items-center justify-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copiado" : "Copiar resumen (sin link)"}
          </button>
        )}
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
            if (window.confirm(`¿Liberar las ${active.length} cartas apartadas de ${buyer.name}? Pasan al siguiente en espera.`)) {
              void claims.ownerOp("release", active.map((c) => c.id), bulkKey("release"));
            }
          }}
          className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-red-600 ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-50"
        >
          <X className="h-4 w-4" /> Liberar todo
        </button>
      </div>
    </div>
  );
}

// ─── En espera (por carta) ─────────────────────────────────────────────────

function WaitingTab({
  buyers,
  claims,
  formatMoney,
  matchItem,
}: {
  buyers: ClaimBuyer[];
  claims: ListClaimsApi;
  formatMoney: Money;
  matchItem: (buyer: ClaimBuyer, item: Item) => boolean;
}) {
  const groups = useMemo(() => {
    const byCard = new Map<number, { card: Item; holders: { buyer: ClaimBuyer; item: Item }[]; queue: { buyer: ClaimBuyer; item: Item }[] }>();
    for (const buyer of buyers) {
      for (const item of buyer.claims) {
        if (item.status !== "WAITING" && item.status !== "ACTIVE") continue;
        const group = byCard.get(item.listCardId) ?? { card: item, holders: [], queue: [] };
        if (item.status === "ACTIVE") group.holders.push({ buyer, item });
        else group.queue.push({ buyer, item });
        byCard.set(item.listCardId, group);
      }
    }
    return Array.from(byCard.values())
      .filter((g) => g.queue.length)
      .map((g) => ({ ...g, queue: g.queue.sort((a, b) => (a.item.position ?? 99) - (b.item.position ?? 99)) }));
  }, [buyers]);

  const visible = groups.filter((g) => [...g.queue, ...g.holders].some(({ buyer, item }) => matchItem(buyer, item)));
  if (!visible.length) return <Empty text="Nadie está esperando una carta." />;

  return (
    <>
      <p className="text-xs text-slate-500">
        Cartas que alguien ya apartó y otros están esperando. Si quien la tiene no paga (o la liberas), pasa sola al #1.
      </p>
      {visible.map((group) => (
        <div key={group.card.listCardId} className="flex flex-col gap-2.5 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
          <CardRow item={group.card} formatMoney={formatMoney} />
          <div className="flex flex-col gap-1 rounded-xl bg-amber-50 px-3 py-2 ring-1 ring-amber-200">
            <span className="text-[10px] font-bold uppercase tracking-wide text-amber-800">La tiene ahora</span>
            {group.holders.length ? (
              group.holders.map(({ buyer, item }) => (
                <span key={item.id} className="flex flex-wrap items-center gap-x-2 text-sm text-amber-950">
                  <b>{buyer.name}</b>
                  <span className="text-xs text-amber-800">
                    {item.kind === "cart" ? "pagando ahora" : item.expiresAt ? `apartada · se libera en ${timeLeft(item.expiresAt)}` : "apartada"}
                  </span>
                </span>
              ))
            ) : (
              <span className="text-xs text-amber-800">Nadie (se vendió o se liberó)</span>
            )}
          </div>
          <ol className="flex flex-col gap-1">
            {group.queue.map(({ buyer, item }) => {
              const busy = claims.busy?.endsWith(`-${item.id}`) ?? false;
              return (
                <li key={item.id} className="flex items-center gap-2.5 rounded-xl bg-sky-50 px-3 py-2 ring-1 ring-sky-100">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sky-600 text-xs font-black text-white">
                    {item.position ?? "?"}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold text-slate-900">{buyer.name}</span>
                    <span className="text-[11px] text-sky-800">
                      {item.position === 1 ? "Es el siguiente" : `Espera #${item.position ?? "?"}`} · desde {when(item.createdAt)}
                    </span>
                  </span>
                  <IconAction title="Quitar de la espera" danger busy={busy} onClick={() => claims.ownerOp("release", [item.id], `release-${item.id}`)}>
                    <X className="h-4 w-4" />
                  </IconAction>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </>
  );
}

// ─── Pagadas ───────────────────────────────────────────────────────────────

function PaidTab({
  buyers,
  claims,
  formatMoney,
  matchItem,
  onJump,
}: {
  buyers: ClaimBuyer[];
  claims: ListClaimsApi;
  formatMoney: Money;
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
  if (!rows.length) return <Empty text="Todavía nadie ha pagado." />;

  return (
    <>
      {rows.map(({ buyer, items }) => {
        const currency = items.find((c) => c.currency)?.currency ?? "USD";
        const total = items.reduce((sum, c) => sum + (c.price ?? 0), 0);
        const paidCheckout = buyer.checkout?.status === "PAID" ? buyer.checkout : null;
        return (
          <div key={buyer.key} className="flex flex-col gap-2.5 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
            <BuyerHeader
              buyer={buyer}
              right={
                <span className="flex flex-col items-end">
                  <span className="text-lg font-black tabular-nums text-emerald-600">{formatMoney(total, currency)}</span>
                  <span className="text-[11px] text-slate-500">
                    {items.length} carta{items.length === 1 ? "" : "s"} pagada{items.length === 1 ? "" : "s"}
                  </span>
                </span>
              }
              extra={[
                buyer.activeCount ? { label: `${buyer.activeCount} por cobrar`, tab: "active" } : null,
                buyer.waitingCount ? { label: `${buyer.waitingCount} en espera`, tab: "waiting" } : null,
              ]}
              onJump={onJump}
            />
            <div className="flex flex-col gap-1.5">
              {items.map((item) => {
                const busy = claims.busy?.endsWith(`-${item.id}`) ?? false;
                const viaMp = paidCheckout?.claimIds.includes(item.id);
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
                      <IconAction title="Deshacer pagado (vuelve a la venta)" busy={busy} onClick={() => claims.ownerOp("unpaid", [item.id], `unpaid-${item.id}`)}>
                        <RotateCcw className="h-4 w-4" />
                      </IconAction>
                    }
                  />
                );
              })}
            </div>
            {paidCheckout && items.some((c) => paidCheckout.claimIds.includes(c.id)) ? (
              <div className="flex flex-col gap-0.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900 ring-1 ring-emerald-200">
                <span className="flex items-center gap-1.5 font-semibold">
                  <CreditCard className="h-4 w-4" /> Pagó {mxn(paidCheckout.totalMxn)}
                  {paidCheckout.paidVia === "mercadopago" ? " con Mercado Pago" : ""}
                  {paidCheckout.paidAt ? ` · ${when(paidCheckout.paidAt)}` : ""}
                </span>
                <span className="text-[11px] text-emerald-800">Incluye la comisión de Mercado Pago si se la cobras al comprador.</span>
                {paidCheckout.note ? <span className="text-amber-800">{paidCheckout.note}</span> : null}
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
            <span className="text-xs text-slate-500">Carrito para todos (paga al momento) y apartar 72 h solo con cuenta. Apagarlo no borra lo apartado.</span>
          </span>
          <Switch
            checked={Boolean(view?.enabled)}
            disabled={!view || claims.busy === "settings"}
            onCheckedChange={(on) => claims.updateSettings({ claimsEnabled: on })}
          />
        </label>
      </div>
      {view?.checkoutSettings ? <CheckoutSettingsCard claims={claims} settings={view.checkoutSettings} /> : null}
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

