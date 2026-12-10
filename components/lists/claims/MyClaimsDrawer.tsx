"use client";

import { useState } from "react";
import { Check, CheckCircle2, Clock, CreditCard, Hand, Link2, Loader2, X } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import type { ClaimItem } from "@/lib/lists/claims";
import type { ListClaimsApi } from "./useListClaims";

type Money = (value: number, currency?: string | null) => string;

/**
 * "Mis apartados": lo que aparté en esta carpeta, cuánto llevo, mi lugar en
 * las esperas y quitar lo que ya no quiero. Sin cuenta: link personal para
 * verlos en otro dispositivo.
 */
export function MyClaimsDrawer({
  isOpen,
  onClose,
  claims,
  formatMoney,
  isLoggedIn,
  onOpenCard,
}: {
  isOpen: boolean;
  onClose: () => void;
  claims: ListClaimsApi;
  formatMoney: Money;
  isLoggedIn: boolean;
  onOpenCard?: (item: ClaimItem) => void;
}) {
  const [copied, setCopied] = useState(false);
  const mine = claims.view?.mine ?? [];
  const active = mine.filter((c) => c.status === "ACTIVE");
  const waiting = mine.filter((c) => c.status === "WAITING");
  const paid = mine.filter((c) => c.status === "PAID");
  const total = (items: ClaimItem[]) => items.reduce((sum, c) => sum + (c.price ?? 0), 0);
  const currency = mine.find((c) => c.currency)?.currency ?? "USD";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(claims.recoveryLink());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin portapapeles */
    }
  };

  return (
    <BaseDrawer isOpen={isOpen} onClose={onClose} desktopModal desktopMaxWidth="max-w-md" maxHeight="85vh">
      {/* Un solo scroll para todo el panel: BaseDrawer solo limita la altura
          (su contenedor no tiene alto fijo, así que un scroll interno nunca se activa). */}
      <div className="flex max-h-[calc(90dvh-2.25rem)] flex-col gap-4 overflow-y-auto overscroll-contain px-5 pb-6 md:max-h-[calc(85vh-1rem)]" onPointerDown={(event) => event.stopPropagation()}>
        <div className="sticky top-0 z-10 -mx-5 flex items-start justify-between gap-3 bg-white px-5 pb-2 pt-2">
          <div className="flex flex-col">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Hand className="h-5 w-5 text-amber-500" /> Mis apartados
            </h2>
            <p className="text-xs text-slate-500">
              Toca una carta de la carpeta para apartarla. El vendedor te manda tu link de pago y aparece aquí.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Link de pago que generó el vendedor */}
        {claims.view?.myCheckout?.status === "PENDING" && !claims.view.myCheckout.expired ? (
          <a
            href={`/pago/${claims.view.myCheckout.token}`}
            className="flex items-center justify-between gap-3 rounded-2xl bg-[#009EE3] p-3 text-white shadow-sm hover:bg-[#008ACB]"
          >
            <span className="flex flex-col">
              <span className="flex items-center gap-1.5 text-sm font-bold">
                <CreditCard className="h-4 w-4" /> Pagar mis cartas
              </span>
              <span className="text-xs text-white/85">
                {claims.view.myCheckout.itemCount} carta{claims.view.myCheckout.itemCount === 1 ? "" : "s"} · Mercado Pago
              </span>
            </span>
            <span className="text-lg font-black tabular-nums">
              {new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(claims.view.myCheckout.totalMxn)}
            </span>
          </a>
        ) : claims.view?.myCheckout?.status === "PAID" ? (
          <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900 ring-1 ring-emerald-200">
            <CheckCircle2 className="h-5 w-5" /> ¡Pago recibido! El vendedor te contactará para el envío.
          </div>
        ) : null}

        <div className="grid grid-cols-3 gap-2">
          <Stat label="Apartadas" value={String(active.length)} />
          <Stat label="Por pagar" value={formatMoney(total(active), currency)} strong />
          <Stat label="En espera" value={String(waiting.length)} />
        </div>

        {mine.length === 0 ? (
          <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            Todavía no apartas nada. Abre una carta y toca <b>Apartar</b>.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            <Section title="Apartadas" items={active} claims={claims} formatMoney={formatMoney} onOpenCard={onOpenCard} />
            <Section title="En lista de espera" items={waiting} claims={claims} formatMoney={formatMoney} onOpenCard={onOpenCard} />
            <Section title="Pagadas" items={paid} claims={claims} formatMoney={formatMoney} onOpenCard={onOpenCard} />
          </div>
        )}

        {claims.error ? <p className="text-sm font-semibold text-red-600">{claims.error}</p> : null}

        {!isLoggedIn ? (
          <div className="flex flex-col gap-2 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
            <p className="text-xs text-amber-900">
              Sin cuenta, tus apartados viven en este navegador: aunque recargues, siguen aquí. Para verlos en otro
              celular o computadora, guarda tu link personal (no lo compartas).
            </p>
            <button
              type="button"
              onClick={copyLink}
              className="flex h-10 items-center justify-center gap-2 rounded-lg bg-white text-sm font-semibold text-amber-900 ring-1 ring-amber-300"
            >
              {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
              {copied ? "¡Link copiado!" : "Copiar mi link personal"}
            </button>
          </div>
        ) : null}
      </div>
    </BaseDrawer>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex flex-col rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>
      <span className={`truncate tabular-nums ${strong ? "text-base font-black text-emerald-600" : "text-base font-bold text-slate-900"}`}>
        {value}
      </span>
    </div>
  );
}

function Section({
  title,
  items,
  claims,
  formatMoney,
  onOpenCard,
}: {
  title: string;
  items: ClaimItem[];
  claims: ListClaimsApi;
  formatMoney: Money;
  onOpenCard?: (item: ClaimItem) => void;
}) {
  if (!items.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
        {title} · {items.length}
      </h3>
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3 rounded-xl bg-white p-2 ring-1 ring-slate-200">
            <button type="button" onClick={() => onOpenCard?.(item)} className="shrink-0" title="Ver carta">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.card.src} alt="" className="h-14 w-10 rounded object-cover" />
            </button>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold text-slate-900">{item.card.name}</span>
              <span className="font-mono text-[11px] text-slate-500">
                {item.card.code}
                {item.card.page ? ` · pág. ${item.card.page}` : ""}
              </span>
              {item.status === "WAITING" ? (
                <span className="flex items-center gap-1 text-[11px] font-semibold text-sky-600">
                  <Clock className="h-3 w-3" /> #{item.position ?? "?"} en espera
                </span>
              ) : null}
            </div>
            <span className="shrink-0 text-sm font-bold tabular-nums text-slate-800">
              {item.price !== null ? formatMoney(item.price, item.currency) : "—"}
            </span>
            {item.status !== "PAID" ? (
              <button
                type="button"
                aria-label={item.status === "WAITING" ? "Salir de la espera" : "Quitar apartado"}
                title={item.status === "WAITING" ? "Salir de la espera" : "Quitar apartado"}
                disabled={claims.busy === `cancel-${item.id}`}
                onClick={() => claims.cancel(item.id)}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
              >
                {claims.busy === `cancel-${item.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
              </button>
            ) : (
              <Check className="h-4 w-4 shrink-0 text-emerald-500" />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

