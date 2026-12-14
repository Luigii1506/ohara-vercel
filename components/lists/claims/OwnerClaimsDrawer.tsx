"use client";

import { useState } from "react";
import { Check, ChevronDown, Clock, Copy, Hand, Loader2, RotateCcw, ShoppingCart, TimerReset, User, X } from "lucide-react";
import Link from "next/link";
import { customerHref } from "@/lib/customers/links";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { Switch } from "@/components/ui/switch";
import type { ClaimBuyer } from "@/lib/lists/claims";
import { timeLeft, type ListClaimsApi } from "./useListClaims";
import { BuyerCheckout, CheckoutSettingsCard } from "./CheckoutPanel";

type Money = (value: number, currency?: string | null) => string;

/**
 * Panel del dueño: prender/apagar los apartados y el resumen para cobrar por
 * comprador (cartas, total, cuánto le queda a cada apartado de sus 72 h, +72 h,
 * link de pago con Mercado Pago, copiar mensaje, marcar pagado → la carta
 * queda vendida, liberar → pasa al siguiente en espera). Las que alguien está
 * pagando desde el carrito salen como "Pagando".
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
  const [showPaid, setShowPaid] = useState(false);

  const summary = view?.summary;
  const buyers = view?.buyers ?? [];
  const open = buyers.filter((b) => b.activeCount + b.waitingCount > 0);
  const paidOnly = buyers.filter((b) => b.activeCount + b.waitingCount === 0 && b.paidCount > 0);
  const currency = buyers.flatMap((b) => b.claims).find((c) => c.currency)?.currency ?? "USD";

  return (
    <BaseDrawer isOpen={isOpen} onClose={onClose} desktopModal desktopMaxWidth="max-w-2xl" maxHeight="90vh">
      {/* Un solo scroll para todo el panel: BaseDrawer solo limita la altura
          (su contenedor no tiene alto fijo, así que un scroll interno nunca se activa). */}
      <div className="flex max-h-[calc(90dvh-2.25rem)] flex-col gap-4 overflow-y-auto overscroll-contain px-5 pb-6 md:max-h-[calc(85vh-1rem)]" onPointerDown={(event) => event.stopPropagation()}>
        <div className="sticky top-0 z-10 -mx-5 flex items-start justify-between gap-3 bg-white px-5 pb-2 pt-2">
          <div className="flex flex-col">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Hand className="h-5 w-5 text-amber-500" /> Apartados
            </h2>
            <p className="text-xs text-slate-500">Quién apartó qué, cuánto te deben y quién sigue en espera. Se actualiza solo.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Ajustes */}
        <div className="flex flex-col gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
          <label className="flex items-center justify-between gap-3">
            <span className="flex flex-col">
              <span className="text-sm font-semibold text-slate-900">Vender desde esta carpeta</span>
              <span className="text-xs text-slate-500">
                Carrito para todos (paga al momento) y apartar 72 h solo con cuenta. Apagarlo no borra lo apartado.
              </span>
            </span>
            <Switch
              checked={Boolean(view?.enabled)}
              disabled={!view || claims.busy === "settings"}
              onCheckedChange={(on) => claims.updateSettings({ claimsEnabled: on })}
            />
          </label>
        </div>

        {view?.checkoutSettings ? <CheckoutSettingsCard claims={claims} settings={view.checkoutSettings} /> : null}

        {summary ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Apartadas" value={String(summary.active)} />
            <Stat label="Por cobrar" value={formatMoney(summary.activeTotal, currency)} strong />
            <Stat label="En espera" value={String(summary.waiting)} />
            <Stat label="Cobrado" value={formatMoney(summary.paidTotal, currency)} />
          </div>
        ) : null}

        {claims.error ? <p className="text-sm font-semibold text-red-600">{claims.error}</p> : null}

        <div className="flex flex-col gap-3">
          {open.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
              {view?.enabled ? "Nadie ha apartado todavía." : "Prende “Permitir apartar” y comparte el link en el stream."}
            </p>
          ) : (
            open.map((buyer) => (
              <BuyerCard key={buyer.key} buyer={buyer} claims={claims} listName={listName} formatMoney={formatMoney} />
            ))
          )}

          {paidOnly.length ? (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setShowPaid((on) => !on)}
                className="flex items-center gap-1 self-start text-xs font-bold uppercase tracking-wide text-slate-500"
              >
                <ChevronDown className={`h-4 w-4 transition-transform ${showPaid ? "" : "-rotate-90"}`} /> Ya pagaron ·{" "}
                {paidOnly.length}
              </button>
              {showPaid
                ? paidOnly.map((buyer) => (
                    <BuyerCard key={buyer.key} buyer={buyer} claims={claims} listName={listName} formatMoney={formatMoney} />
                  ))
                : null}
            </div>
          ) : null}
        </div>
      </div>
    </BaseDrawer>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex flex-col rounded-xl bg-white px-3 py-2 ring-1 ring-slate-200">
      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>
      <span className={`truncate tabular-nums ${strong ? "text-base font-black text-emerald-600" : "text-base font-bold text-slate-900"}`}>
        {value}
      </span>
    </div>
  );
}

const STATUS_LABEL = { ACTIVE: "Apartada", WAITING: "En espera", PAID: "Pagada" } as const;
const STATUS_TONE = {
  ACTIVE: "bg-amber-100 text-amber-800",
  WAITING: "bg-sky-100 text-sky-700",
  PAID: "bg-emerald-100 text-emerald-700",
} as const;

function BuyerCard({
  buyer,
  claims,
  listName,
  formatMoney,
}: {
  buyer: ClaimBuyer;
  claims: ListClaimsApi;
  listName: string;
  formatMoney: Money;
}) {
  const [copied, setCopied] = useState(false);
  const active = buyer.claims.filter((c) => c.status === "ACTIVE");
  const currency = buyer.claims.find((c) => c.currency)?.currency ?? "USD";
  const order = { ACTIVE: 0, WAITING: 1, PAID: 2 } as Record<string, number>;
  const items = [...buyer.claims].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));

  const copyMessage = async () => {
    const lines = active.map(
      (c) => `• ${c.card.code} ${c.card.name}${c.price !== null ? ` — ${formatMoney(c.price, c.currency)}` : ""}`
    );
    const text = [
      `¡Hola ${buyer.name}! 🙌 Estas son tus cartas apartadas de “${listName}”:`,
      ...lines,
      `Total: ${formatMoney(buyer.activeTotal, currency)}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin portapapeles */
    }
  };

  const bulkKey = (op: string) => `${op}-buyer-${buyer.key}`;

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <span className="flex items-center gap-1.5 truncate text-base font-bold text-slate-900">
            <User className="h-4 w-4 shrink-0 text-slate-400" />{" "}
            {/^(u:\d+|g:[0-9a-f]{64})$/.test(buyer.key) ? (
              <Link href={`${customerHref(buyer.key)}?name=${encodeURIComponent(buyer.name)}`} className="truncate hover:underline">
                {buyer.name}
              </Link>
            ) : (
              buyer.name
            )}
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                buyer.isGuest ? "bg-slate-100 text-slate-500" : "bg-indigo-100 text-indigo-700"
              }`}
            >
              {buyer.isGuest ? "sin cuenta" : "con cuenta"}
            </span>
          </span>
          {buyer.contact ? <span className="truncate text-xs text-slate-500">{buyer.contact}</span> : null}
        </div>
        <div className="flex flex-col items-end">
          <span className="text-lg font-black tabular-nums text-emerald-600">{formatMoney(buyer.activeTotal, currency)}</span>
          <span className="text-[11px] text-slate-500">
            {buyer.activeCount} apartada{buyer.activeCount === 1 ? "" : "s"}
            {buyer.waitingCount ? ` · ${buyer.waitingCount} en espera` : ""}
            {buyer.paidCount ? ` · ${buyer.paidCount} pagada${buyer.paidCount === 1 ? "" : "s"}` : ""}
          </span>
        </div>
      </div>

      <ul className="flex flex-col gap-1">
        {items.map((item) => {
          const busy = claims.busy?.endsWith(`-${item.id}`) ?? false;
          return (
            <li key={item.id} className="flex gap-2.5 rounded-xl bg-slate-50 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.card.src} alt="" className="h-[72px] w-[52px] shrink-0 rounded-md object-cover" />
              <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-semibold text-slate-900">{item.card.name}</span>
                    <span className="truncate font-mono text-[11px] text-slate-500">
                      {item.card.code}
                      {item.card.page ? ` · pág. ${item.card.page}` : ""}
                    </span>
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-slate-800">
                    {item.price !== null ? formatMoney(item.price, item.currency) : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 flex-col items-start gap-0.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        item.status === "ACTIVE" && item.kind === "cart"
                          ? "bg-sky-100 text-sky-700"
                          : STATUS_TONE[item.status as keyof typeof STATUS_TONE]
                      }`}
                    >
                      {item.status === "WAITING" ? (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" /> Espera #{item.position ?? "?"}
                        </span>
                      ) : item.status === "ACTIVE" && item.kind === "cart" ? (
                        <span className="flex items-center gap-1">
                          <ShoppingCart className="h-3 w-3" /> Pagando
                        </span>
                      ) : (
                        STATUS_LABEL[item.status as keyof typeof STATUS_LABEL]
                      )}
                    </span>
                    {item.status === "ACTIVE" && item.expiresAt ? (
                      <span className="text-[10px] font-semibold text-slate-500">Se libera en {timeLeft(item.expiresAt)}</span>
                    ) : null}
                  </span>
                  <span className="flex items-center gap-1.5">
                    {item.status === "ACTIVE" && item.kind !== "cart" && item.expiresAt ? (
                      <IconAction title="+72 h para pagar" busy={busy} onClick={() => claims.ownerOp("extend", [item.id], `extend-${item.id}`)}>
                        <TimerReset className="h-4 w-4" />
                      </IconAction>
                    ) : null}
                    {item.status === "ACTIVE" ? (
                      <IconAction title="Marcar pagada (queda vendida)" busy={busy} onClick={() => claims.ownerOp("paid", [item.id], `paid-${item.id}`)}>
                        <Check className="h-4 w-4" />
                      </IconAction>
                    ) : null}
                    {item.status === "PAID" ? (
                      <IconAction title="Deshacer pagado" busy={busy} onClick={() => claims.ownerOp("unpaid", [item.id], `unpaid-${item.id}`)}>
                        <RotateCcw className="h-4 w-4" />
                      </IconAction>
                    ) : (
                      <IconAction
                        title={item.status === "WAITING" ? "Quitar de la espera" : "Liberar (pasa al siguiente en espera)"}
                        danger
                        busy={busy}
                        onClick={() => claims.ownerOp("release", [item.id], `release-${item.id}`)}
                      >
                        <X className="h-4 w-4" />
                      </IconAction>
                    )}
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Reserva del dueño (Mystery Pack…): no se le cobra a nadie. */}
      {buyer.key.startsWith("g:reserved:") ? null : <BuyerCheckout buyer={buyer} claims={claims} listName={listName} />}

      {active.length ? (
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button
            type="button"
            onClick={copyMessage}
            className="col-span-2 flex h-10 items-center justify-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copiado" : "Copiar resumen (sin link)"}
          </button>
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
      ) : null}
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
        danger
          ? "bg-white text-slate-400 ring-slate-200 hover:bg-red-50 hover:text-red-600"
          : "bg-white text-emerald-600 ring-emerald-200 hover:bg-emerald-50"
      }`}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : children}
    </button>
  );
}
