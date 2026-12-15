"use client";

import { useState } from "react";
import { Check, CheckCircle2, Clock, Hand, Link2, Loader2, Lock, ShoppingBag, X } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import type { ClaimItem } from "@/lib/lists/claims";
import { timeLeft, type ListClaimsApi } from "./useListClaims";

type Money = (value: number, currency?: string | null) => string;

/** Pesos sin el código (para los totales grandes, que ponen "MXN" aparte). */
const mxnAmount = (value: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 }).format(value);
/** Pesos con "MXN" al final: junto a dólares, "$" solo se confunde. */
const mxn = (value: number) => `${mxnAmount(value)} MXN`;
/** Total grande: el monto y "MXN" más chico. */
const BigMxn = ({ value }: { value: number }) => (
  <span className="tabular-nums">
    {mxnAmount(value)}
    <span className="ml-1 text-[0.5em] font-bold text-slate-500">MXN</span>
  </span>
);
/** Junto a pesos, los dólares van como "US$" para no confundirlos. */
const usd = (value: number) =>
  `US${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(value)}`;

/** Pago en proceso en Mercado Pago (OXXO esperando, revisión). */
const IN_PROGRESS = new Set(["pending", "in_process", "authorized"]);

/**
 * "Mis apartados" como carrito: lo que aparté en esta carpeta, el total en
 * pesos (dólar de hoy + comisión) y "Pagar" abajo, siempre a la vista. Pagar
 * genera (o reutiliza) mi link de pago y me lleva al checkout. Las esperas no
 * se cobran. Cada apartado dura 72 h sin pagarse; lo que estoy pagando desde
 * el carrito sale aparte ("Pagando ahora"). Sin cuenta: link personal para
 * ver sus compras en otro dispositivo.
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
  const [going, setGoing] = useState(false);
  const view = claims.view;
  const mine = view?.mine ?? [];
  const active = mine.filter((c) => c.status === "ACTIVE" && c.kind !== "cart");
  const payingNow = mine.filter((c) => c.status === "ACTIVE" && c.kind === "cart");
  const waiting = mine.filter((c) => c.status === "WAITING");
  const paid = mine.filter((c) => c.status === "PAID");
  const quote = view?.myQuote ?? null;
  const checkout = view?.myCheckout ?? null;
  const inProgress = checkout?.status === "PENDING" && !checkout.expired && IN_PROGRESS.has(checkout.mpStatus ?? "");
  const pendingLink = checkout?.status === "PENDING" && !checkout.expired ? checkout : null;
  const usdTotal = active.reduce((sum, c) => sum + (c.currency === "USD" || !c.currency ? c.price ?? 0 : 0), 0);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(claims.recoveryLink());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin portapapeles */
    }
  };

  const pay = async () => {
    setGoing(true);
    const token = await claims.payMine();
    if (token) {
      window.location.href = `/pago/${token}`;
      return; // se queda cargando hasta que cambie la página
    }
    setGoing(false);
  };

  /** Precio de una carta en pesos (con el dólar de hoy) y en su moneda. */
  const priceOf = (item: ClaimItem) => {
    if (item.price === null) return { main: "—", sub: null as string | null };
    const currency = (item.currency || "USD").toUpperCase();
    if (currency === "MXN") return { main: mxn(item.price), sub: null };
    if (quote?.rate) return { main: mxn(item.price * quote.rate), sub: usd(item.price) };
    return { main: currency === "USD" ? usd(item.price) : formatMoney(item.price, currency), sub: null };
  };

  return (
    <BaseDrawer isOpen={isOpen} onClose={onClose} desktopModal desktopMaxWidth="max-w-md" maxHeight="85vh">
      {/* Columna con alto máximo: lista con su propio scroll y el total + "Pagar" fijos abajo. */}
      <div
        className="flex max-h-[calc(90dvh-2.25rem)] flex-col md:max-h-[calc(85vh-1rem)]"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-2">
          <div className="flex flex-col gap-0.5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <ShoppingBag className="h-5 w-5 text-amber-500" /> Mis apartados
            </h2>
            <p className="text-xs text-slate-500">
              {active.length
                ? "Tienes 72 h para pagar cada una; si no, se liberan solas."
                : isLoggedIn
                  ? "Toca una carta de la carpeta y luego “Apartar 72 h”."
                  : "Para apartar necesitas iniciar sesión. Sin cuenta, usa el carrito."}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 pb-4">
          {checkout?.status === "PAID" && !active.length ? (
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

          {inProgress && pendingLink ? (
            <a
              href={`/pago/${pendingLink.token}`}
              className="flex gap-3 rounded-2xl bg-sky-50 p-3 text-sky-900 ring-1 ring-sky-200"
            >
              <Clock className="mt-0.5 h-5 w-5 shrink-0" />
              <span className="flex flex-col">
                <span className="text-sm font-bold">Tienes un pago en proceso</span>
                <span className="text-xs">
                  Por ejemplo en OXXO. Cuando Mercado Pago lo confirme, tus cartas quedan pagadas solas. Toca para verlo.
                </span>
              </span>
            </a>
          ) : null}

          {mine.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl bg-slate-50 px-4 py-8 text-center">
              <Hand className="h-8 w-8 text-amber-400" />
              <p className="text-sm font-semibold text-slate-700">Todavía no apartas nada</p>
              <p className="text-xs text-slate-500">
                {isLoggedIn ? (
                  <>
                    Abre una carta y toca <b>Apartar 72 h</b>. Aquí verás tu total para pagar.
                  </>
                ) : (
                  <>Apartar es solo con cuenta. Sin cuenta puedes agregar cartas al carrito y pagarlas al momento.</>
                )}
              </p>
            </div>
          ) : (
            <>
              {payingNow.length ? (
                <div className="flex flex-col gap-1.5 rounded-2xl bg-sky-50 p-3 ring-1 ring-sky-200">
                  <span className="text-sm font-bold text-sky-900">
                    Pagando ahora · {payingNow.length} carta{payingNow.length === 1 ? "" : "s"}
                  </span>
                  <span className="text-xs text-sky-900">
                    Te las guardamos {timeLeft(payingNow[0].expiresAt) ?? "unos minutos"} más mientras terminas el pago.
                  </span>
                  {claims.cartToken ? (
                    <a href={`/pago/${claims.cartToken}`} className="self-start rounded-lg bg-[#009EE3] px-3 py-1.5 text-xs font-bold text-white">
                      Volver al pago
                    </a>
                  ) : null}
                </div>
              ) : null}
              <Section title="Apartadas" items={active} claims={claims} priceOf={priceOf} onOpenCard={onOpenCard} />
              <Section
                title="En lista de espera"
                hint="No se cobran: si te toca, pasan a apartadas."
                items={waiting}
                claims={claims}
                priceOf={priceOf}
                onOpenCard={onOpenCard}
              />
              <Section title="Pagadas" items={paid} claims={claims} priceOf={priceOf} onOpenCard={onOpenCard} />
            </>
          )}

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
        </div>

        {/* Total y pagar: siempre a la vista */}
        {active.length ? (
          <div className="shrink-0 border-t border-slate-200 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.18)]">
            {quote?.totalMxn != null ? (
              <div className="flex flex-col gap-1">
                <Line
                  label={`${active.length} carta${active.length === 1 ? "" : "s"}`}
                  value={mxn(quote.subtotalMxn ?? 0)}
                  hint={quote.subtotalUsd > 0 ? usd(quote.subtotalUsd) : undefined}
                />
                {quote.feeMxn ? <Line label="Comisión de pago" value={mxn(quote.feeMxn)} /> : null}
                <div className="flex items-end justify-between gap-3 pt-1">
                  <span className="flex flex-col">
                    <span className="text-sm font-bold text-slate-900">Total</span>
                    {quote.rate ? (
                      <span className="text-[11px] text-slate-500">Dólar hoy: {mxn(quote.rate)}</span>
                    ) : null}
                  </span>
                  <span className="text-2xl font-black text-slate-900"><BigMxn value={quote.totalMxn} /></span>
                </div>
              </div>
            ) : (
              <div className="flex items-end justify-between gap-3">
                <span className="text-sm font-bold text-slate-900">
                  {active.length} carta{active.length === 1 ? "" : "s"}
                </span>
                <span className="text-2xl font-black tabular-nums text-slate-900">{usd(usdTotal)}</span>
              </div>
            )}

            {quote?.canPay ? (
              <button
                type="button"
                onClick={pay}
                disabled={going || claims.busy === "pay-mine"}
                className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#009EE3] text-base font-bold text-white shadow-sm transition hover:bg-[#008ACB] active:scale-[0.99] disabled:opacity-70"
              >
                {going || claims.busy === "pay-mine" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Lock className="h-4 w-4" />}
                {quote.totalMxn != null ? `Pagar ${mxn(quote.totalMxn)}` : "Pagar"}
              </button>
            ) : pendingLink ? (
              <a
                href={`/pago/${pendingLink.token}`}
                className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#009EE3] text-base font-bold text-white shadow-sm hover:bg-[#008ACB]"
              >
                <Lock className="h-4 w-4" /> Pagar {mxn(pendingLink.totalMxn)}
              </a>
            ) : (
              <p className="mt-2 text-center text-xs text-slate-500">El vendedor te mandará tu link de pago.</p>
            )}
            {quote?.canPay || pendingLink ? (
              <p className="mt-1.5 text-center text-[11px] text-slate-500">
                Tarjeta, saldo Mercado Pago u OXXO · Pago seguro
              </p>
            ) : null}
            {claims.error ? <p className="mt-1.5 text-center text-xs font-semibold text-red-600">{claims.error}</p> : null}
          </div>
        ) : claims.error ? (
          <p className="shrink-0 px-5 pb-4 text-center text-xs font-semibold text-red-600">{claims.error}</p>
        ) : null}
      </div>
    </BaseDrawer>
  );
}

function Line({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-slate-600">{label}</span>
      <span className="flex items-baseline gap-1.5 tabular-nums">
        {hint ? <span className="text-[11px] text-slate-400">{hint}</span> : null}
        <span className="font-semibold text-slate-900">{value}</span>
      </span>
    </div>
  );
}

function Section({
  title,
  hint,
  items,
  claims,
  priceOf,
  onOpenCard,
}: {
  title: string;
  hint?: string;
  items: ClaimItem[];
  claims: ListClaimsApi;
  priceOf: (item: ClaimItem) => { main: string; sub: string | null };
  onOpenCard?: (item: ClaimItem) => void;
}) {
  if (!items.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-col">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
          {title} · {items.length}
        </h3>
        {hint ? <span className="text-[11px] text-slate-400">{hint}</span> : null}
      </div>
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => {
          const price = priceOf(item);
          return (
            <li key={item.id} className="flex items-start gap-3 rounded-xl bg-white p-2 ring-1 ring-slate-200">
              <button type="button" onClick={() => onOpenCard?.(item)} className="shrink-0" title="Ver carta">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.card.src} alt="" className="h-14 w-10 rounded object-cover" />
              </button>
              {/* Nombre a lo ancho (hasta 2 líneas); abajo código y estado a la izquierda, precio a la derecha. */}
              <div className="flex min-w-0 flex-1 flex-col gap-1 py-0.5">
                <span className="line-clamp-2 break-words text-sm font-semibold leading-snug text-slate-900">{item.card.name}</span>
                <div className="flex items-end justify-between gap-2">
                  <div className="flex min-w-0 flex-col">
                    <span className="whitespace-nowrap font-mono text-[11px] text-slate-500">
                      {item.card.code}
                      {item.card.page ? ` · pág. ${item.card.page}` : ""}
                    </span>
                    {item.status === "WAITING" ? (
                      <span className="flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-sky-600">
                        <Clock className="h-3 w-3 shrink-0" /> #{item.position ?? "?"} en espera
                      </span>
                    ) : item.status === "ACTIVE" && item.expiresAt ? (
                      <span className="flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-amber-600">
                        <Clock className="h-3 w-3 shrink-0" /> Se libera en {timeLeft(item.expiresAt)}
                      </span>
                    ) : null}
                  </div>
                  <span className={`flex shrink-0 flex-col items-end whitespace-nowrap ${item.status === "ACTIVE" ? "" : "opacity-60"}`}>
                    <span className="text-sm font-bold tabular-nums text-slate-900">{price.main}</span>
                    {price.sub ? <span className="text-[11px] tabular-nums text-slate-500">{price.sub}</span> : null}
                  </span>
                </div>
              </div>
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
          );
        })}
      </ul>
    </div>
  );
}
