"use client";

import { useState } from "react";
import { Check, CheckCircle2, Clock, Link2, ShoppingBag, X } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import type { ClaimItem } from "@/lib/lists/claims";
import { timeLeft, type ListClaimsApi } from "./useListClaims";

type Money = (value: number, currency?: string | null) => string;

/** Junto a pesos, los dólares van como "US$" para no confundirlos. */
const usd = (value: number) =>
  `US${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(value)}`;

/** Pago en proceso en Mercado Pago (revisión). */
const IN_PROGRESS = new Set(["pending", "in_process", "authorized"]);

/**
 * "Mis compras" de esta carpeta: lo que estoy pagando ahorita (carrito) y lo
 * que ya pagué. Ya no hay apartados (dueño 2026-12-18). Sin cuenta: link
 * personal para ver sus compras en otro dispositivo.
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
  const view = claims.view;
  const mine = view?.mine ?? [];
  const payingNow = mine.filter((c) => c.status === "ACTIVE");
  const paid = mine.filter((c) => c.status === "PAID");
  const checkout = view?.myCheckout ?? null;
  // En revisión aunque ya pasó su tiempo: Mercado Pago puede tardar horas y las cartas siguen guardadas.
  const inProgress = checkout?.status === "PENDING" && IN_PROGRESS.has(checkout.mpStatus ?? "");
  const rejected = checkout?.status === "PENDING" && !checkout.expired && checkout.mpStatus === "rejected";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(claims.recoveryLink());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin portapapeles */
    }
  };

  const priceOf = (item: ClaimItem) => {
    if (item.price === null) return "—";
    const currency = (item.currency || "USD").toUpperCase();
    return currency === "USD" ? usd(item.price) : formatMoney(item.price, currency);
  };

  return (
    <BaseDrawer isOpen={isOpen} onClose={onClose} desktopModal desktopMaxWidth="max-w-md" maxHeight="85vh">
      <div
        className="flex max-h-[calc(90dvh-2.25rem)] flex-col md:max-h-[calc(85vh-1rem)]"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-2">
          <div className="flex flex-col gap-0.5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <ShoppingBag className="h-5 w-5 text-emerald-500" /> Mis compras
            </h2>
            <p className="text-xs text-slate-500">Lo que pagaste en esta carpeta.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {checkout?.status === "PAID" ? (
            <div className="flex gap-3 rounded-2xl bg-emerald-50 p-3 text-emerald-900 ring-1 ring-emerald-200">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="flex flex-col">
                <span className="text-sm font-bold">¡Pago recibido!</span>
                <span className="text-xs">El vendedor ya lo ve y te contactará para el envío.</span>
                <a href={`/pago/${checkout.token}`} className="mt-1 text-xs font-semibold underline">
                  Ver mi comprobante
                </a>
              </div>
            </div>
          ) : null}

          {inProgress && checkout ? (
            <a href={`/pago/${checkout.token}`} className="flex gap-3 rounded-2xl bg-amber-50 p-3 text-amber-900 ring-1 ring-amber-200">
              <Clock className="mt-0.5 h-5 w-5 shrink-0" />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-bold">Mercado Pago está revisando tu pago</span>
                <span className="text-xs">
                  <b>No pagues otra vez.</b> Si lo aprueba, tus cartas quedan pagadas solas; si lo rechaza, no se te cobra y
                  las cartas vuelven a la venta. Normalmente tarda unos minutos, a veces hasta 2 días. Mientras, nadie más
                  puede comprarlas.
                </span>
                <span className="text-xs font-semibold underline">Ver mi pago</span>
              </span>
            </a>
          ) : rejected && checkout ? (
            <a href={`/pago/${checkout.token}`} className="flex gap-3 rounded-2xl bg-red-50 p-3 text-red-900 ring-1 ring-red-200">
              <Clock className="mt-0.5 h-5 w-5 shrink-0" />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-bold">Tu tarjeta fue rechazada</span>
                <span className="text-xs">
                  No se te cobró nada. Tus cartas siguen guardadas {timeLeft(checkout.expiresAt) ?? "unos minutos"}: vuelve al
                  pago e intenta con otra tarjeta o con tu saldo de Mercado Pago.
                </span>
                <span className="text-xs font-semibold underline">Volver al pago</span>
              </span>
            </a>
          ) : null}

          {payingNow.length ? (
            <div className="flex flex-col gap-1.5 rounded-2xl bg-sky-50 p-3 ring-1 ring-sky-200">
              <span className="text-sm font-bold text-sky-900">
                Pagando ahora · {payingNow.length} carta{payingNow.length === 1 ? "" : "s"}
              </span>
              <span className="text-xs text-sky-900">
                {inProgress
                  ? "Te las guardamos hasta que Mercado Pago termine de revisar tu pago."
                  : timeLeft(payingNow[0].expiresAt) === "vencido"
                    ? "Estamos confirmando con Mercado Pago si alcanzó a pagarse."
                    : `Te las guardamos ${timeLeft(payingNow[0].expiresAt) ?? "unos minutos"} más mientras terminas el pago.`}
              </span>
              {claims.cartToken && !inProgress ? (
                <a href={`/pago/${claims.cartToken}`} className="self-start rounded-lg bg-[#009EE3] px-3 py-1.5 text-xs font-bold text-white">
                  Volver al pago
                </a>
              ) : null}
            </div>
          ) : null}

          {paid.length ? (
            <div className="flex flex-col gap-1.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Pagadas · {paid.length}</h3>
              <ul className="flex flex-col gap-1.5">
                {paid.map((item) => (
                  <li key={item.id} className="flex items-start gap-3 rounded-xl bg-white p-2 ring-1 ring-slate-200">
                    <button type="button" onClick={() => onOpenCard?.(item)} className="shrink-0" title="Ver carta">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={item.card.src} alt="" className="h-14 w-10 rounded object-cover" />
                    </button>
                    <div className="flex min-w-0 flex-1 flex-col gap-1 py-0.5">
                      <span className="line-clamp-2 break-words text-sm font-semibold leading-snug text-slate-900">{item.card.name}</span>
                      <div className="flex items-end justify-between gap-2">
                        <span className="whitespace-nowrap font-mono text-[11px] text-slate-500">
                          {item.card.code}
                          {item.card.page ? ` · pág. ${item.card.page}` : ""}
                        </span>
                        <span className="whitespace-nowrap text-sm font-bold tabular-nums text-slate-900">{priceOf(item)}</span>
                      </div>
                    </div>
                    <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                  </li>
                ))}
              </ul>
            </div>
          ) : !payingNow.length ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl bg-slate-50 px-4 py-8 text-center">
              <ShoppingBag className="h-8 w-8 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">Todavía no compras nada aquí</p>
              <p className="text-xs text-slate-500">Toca una carta, agrégala al carrito y págala al momento.</p>
            </div>
          ) : null}

          {!isLoggedIn ? (
            <div className="flex flex-col gap-2 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
              <p className="text-xs text-amber-900">
                Sin cuenta, tus compras viven en este navegador. Para verlas en otro celular o computadora, guarda tu link
                personal (no lo compartas).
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

          <a
            href="/compras"
            className="flex h-10 items-center justify-center rounded-xl text-xs font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
          >
            Ver todas mis compras de todas las carpetas →
          </a>

          {claims.error ? <p className="text-center text-xs font-semibold text-red-600">{claims.error}</p> : null}
        </div>
      </div>
    </BaseDrawer>
  );
}
