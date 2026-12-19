"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, Lock, ShoppingCart, Trash2, X } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import type { CartQuote } from "@/lib/lists/checkoutTypes";
import type { ListClaimsApi } from "./useListClaims";

const mxnAmount = (value: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 }).format(value);
const mxn = (value: number) => `${mxnAmount(value)} MXN`;
const usd = (value: number) =>
  `US${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(value)}`;

/** Lo que la carpeta ya sabe de cada carta (para pintar antes de que llegue el total). */
export type CartCardInfo = { listCardId: number; name: string; code: string; src: string; page?: number | null };

/**
 * Carrito de la carpeta (con o sin cuenta): cartas que quiero pagar AL MOMENTO.
 * El total sale del servidor (dólar de hoy + comisión) y dice cuáles ya no se
 * pueden comprar. «Pagar ahora» las guarda unos minutos a mi nombre y me
 * lleva a Mercado Pago (tarjeta o saldo; sin OXXO porque tarda días).
 */
export function CartDrawer({
  isOpen,
  onClose,
  claims,
  cardInfo,
  onOpenCard,
}: {
  isOpen: boolean;
  onClose: () => void;
  claims: ListClaimsApi;
  cardInfo: (listCardId: number) => CartCardInfo | null;
  onOpenCard?: (listCardId: number) => void;
}) {
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [loading, setLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [going, setGoing] = useState(false);
  const seq = useRef(0);
  const cart = claims.cart;
  const cartKey = cart.join(",");

  useEffect(() => {
    if (!isOpen) return;
    setName((current) => current || claims.profile.name);
    setContact((current) => current || claims.profile.contact);
    claims.clearError();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const load = useCallback(async () => {
    const mySeq = ++seq.current;
    if (!cart.length) {
      setQuote(null);
      setQuoteError(null);
      return;
    }
    setLoading(true);
    try {
      const next = await claims.quoteCart(cart);
      if (mySeq === seq.current) {
        setQuote(next);
        setQuoteError(null);
      }
    } catch (error) {
      if (mySeq === seq.current) setQuoteError(error instanceof Error ? error.message : "No se pudo calcular el total");
    } finally {
      if (mySeq === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey, claims.quoteCart]);

  // Al abrir, al cambiar el carrito y cada 20 s (otra persona pudo apartar algo).
  useEffect(() => {
    if (!isOpen) return;
    void load();
    const timer = window.setInterval(() => void load(), 20_000);
    return () => window.clearInterval(timer);
  }, [isOpen, load]);

  const lineOf = (listCardId: number) => quote?.lines.find((l) => l.listCardId === listCardId) ?? null;
  const blockedIds = (quote?.lines ?? []).filter((l) => l.blocked && cart.includes(l.listCardId)).map((l) => l.listCardId);

  const pay = async () => {
    if (!name.trim()) return;
    setGoing(true);
    const token = await claims.payCart({ name: name.trim(), contact: contact.trim() });
    if (token) {
      window.location.href = `/pago/${token}`;
      return;
    }
    setGoing(false);
    void load();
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
              <ShoppingCart className="h-5 w-5 text-fuchsia-500" /> Mi carrito
            </h2>
            <p className="text-xs text-slate-500">Se paga al momento. Las cartas no se guardan hasta que pagas.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-5 pb-4">
          {claims.paymentNotice === "released" ? (
            <div className="flex items-start gap-2 rounded-xl bg-sky-50 p-3 text-sky-900 ring-1 ring-sky-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="flex flex-1 flex-col gap-0.5 text-xs">
                <b className="text-sm">Tu pago no se completó</b>
                No se te cobró nada. Tus cartas regresaron a tu carrito: si siguen libres, toca <b>Pagar ahora</b> para
                intentar otra vez (puedes usar otra tarjeta o tu saldo de Mercado Pago).
              </span>
              <button type="button" onClick={claims.clearPaymentNotice} aria-label="Cerrar aviso" className="text-sky-700">
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : null}
          {!cart.length ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl bg-slate-50 px-4 py-8 text-center">
              <ShoppingCart className="h-8 w-8 text-fuchsia-400" />
              <p className="text-sm font-semibold text-slate-700">Tu carrito está vacío</p>
              <p className="text-xs text-slate-500">
                Abre una carta de la carpeta y toca <b>Agregar al carrito</b>.
              </p>
            </div>
          ) : (
            <>
              {blockedIds.length ? (
                <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-amber-900 ring-1 ring-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="flex flex-1 flex-col gap-1.5">
                    <span className="text-xs">
                      {blockedIds.length === 1 ? "Una carta ya no se puede comprar." : `${blockedIds.length} cartas ya no se pueden comprar.`}{" "}
                      Quítalas para pagar el resto.
                    </span>
                    <button
                      type="button"
                      onClick={() => blockedIds.forEach((id) => claims.removeFromCart(id))}
                      className="self-start rounded-lg bg-white px-3 py-1.5 text-xs font-semibold ring-1 ring-amber-300"
                    >
                      Quitarlas
                    </button>
                  </div>
                </div>
              ) : null}

              <ul className="flex flex-col gap-1.5">
                {cart.map((listCardId) => {
                  const info = cardInfo(listCardId);
                  const line = lineOf(listCardId);
                  const title = info?.name ?? line?.name ?? "Carta";
                  const code = info?.code ?? line?.code ?? "";
                  const src = info?.src ?? line?.src ?? "";
                  return (
                    <li
                      key={listCardId}
                      className={`flex items-start gap-3 rounded-xl bg-white p-2 ring-1 ${line?.blocked ? "ring-amber-300" : "ring-slate-200"}`}
                    >
                      <button type="button" onClick={() => onOpenCard?.(listCardId)} className="shrink-0" title="Ver carta">
                        {src ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={src} alt="" className={`h-14 w-10 rounded object-cover ${line?.blocked ? "opacity-40 grayscale" : ""}`} />
                        ) : (
                          <span className="block h-14 w-10 rounded bg-slate-100" />
                        )}
                      </button>
                      {/* Nombre a lo ancho (hasta 2 líneas); abajo código a la izquierda y precio a la derecha. */}
                      <div className="flex min-w-0 flex-1 flex-col gap-1 py-0.5">
                        <span className="line-clamp-2 break-words text-sm font-semibold leading-snug text-slate-900">{title}</span>
                        <div className="flex items-end justify-between gap-2">
                          <div className="flex min-w-0 flex-col">
                            <span className="whitespace-nowrap font-mono text-[11px] text-slate-500">
                              {code}
                              {info?.page ? ` · pág. ${info.page}` : ""}
                            </span>
                            {line?.blocked ? (
                              <span className="text-[11px] font-semibold leading-tight text-amber-700">Ya no: {line.blocked}</span>
                            ) : line?.status === "mine" ? (
                              <span className="text-[11px] font-semibold leading-tight text-emerald-600">Ya la estás pagando</span>
                            ) : null}
                          </div>
                          <span className={`flex shrink-0 flex-col items-end whitespace-nowrap ${line?.blocked ? "opacity-50" : ""}`}>
                            {line ? (
                              <>
                                <span className="text-sm font-bold tabular-nums text-slate-900">
                                  {line.mxn != null ? mxn(line.mxn) : line.price != null ? usd(line.price) : "Sin precio"}
                                </span>
                                {line.mxn != null && line.price != null && (line.currency ?? "USD").toUpperCase() === "USD" ? (
                                  <span className="text-[11px] tabular-nums text-slate-500">{usd(line.price)}</span>
                                ) : null}
                              </>
                            ) : (
                              <span className="h-4 w-16 animate-pulse rounded bg-slate-100" />
                            )}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Quitar del carrito"
                        title="Quitar del carrito"
                        onClick={() => claims.removeFromCart(listCardId)}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>

              <button
                type="button"
                onClick={claims.clearCart}
                className="flex items-center gap-1.5 self-start text-xs text-slate-500 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" /> Vaciar carrito
              </button>

              <div className="flex flex-col gap-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
                <label className="text-xs font-semibold text-slate-700">
                  Tu nombre o usuario del stream
                  <input
                    value={name}
                    maxLength={40}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Ej. luffy_23"
                    className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  WhatsApp o usuario de Palmstreet <span className="font-normal text-slate-400">(opcional)</span>
                  <input
                    value={contact}
                    maxLength={80}
                    onChange={(event) => setContact(event.target.value)}
                    placeholder="Para coordinar el envío"
                    className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900"
                  />
                </label>
              </div>

            </>
          )}
        </div>

        {cart.length ? (
          <div className="shrink-0 border-t border-slate-200 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.18)]">
            {quote?.totalMxn != null ? (
              <div className="flex flex-col gap-1">
                <Line
                  label={`${quote.count} carta${quote.count === 1 ? "" : "s"}`}
                  value={mxn(quote.subtotalMxn ?? 0)}
                  hint={quote.subtotalUsd > 0 ? usd(quote.subtotalUsd) : undefined}
                />
                {quote.feeMxn ? <Line label="Comisión de pago" value={mxn(quote.feeMxn)} /> : null}
                <div className="flex items-end justify-between gap-3 pt-1">
                  <span className="flex flex-col">
                    <span className="text-sm font-bold text-slate-900">Total</span>
                    {quote.rate ? <span className="text-[11px] text-slate-500">Dólar hoy: {mxn(quote.rate)}</span> : null}
                  </span>
                  <span className="text-2xl font-black tabular-nums text-slate-900">
                    {mxnAmount(quote.totalMxn)}
                    <span className="ml-1 text-[0.5em] font-bold text-slate-500">MXN</span>
                  </span>
                </div>
              </div>
            ) : loading ? (
              <div className="flex h-14 items-center justify-center text-sm text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Calculando total…
              </div>
            ) : quoteError ? (
              <p className="text-center text-xs font-semibold text-red-600">{quoteError}</p>
            ) : quote && !blockedIds.length ? (
              <p className="text-center text-xs text-slate-500">Alguna carta no tiene precio: pregúntale al vendedor.</p>
            ) : null}

            <button
              type="button"
              onClick={pay}
              disabled={!quote?.canPay || !name.trim() || going || claims.busy === "pay-cart"}
              className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#009EE3] text-base font-bold text-white shadow-sm transition hover:bg-[#008ACB] active:scale-[0.99] disabled:opacity-50"
            >
              {going || claims.busy === "pay-cart" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Lock className="h-4 w-4" />}
              {quote?.totalMxn != null ? `Pagar ahora ${mxn(quote.totalMxn)}` : "Pagar ahora"}
            </button>
            <p className="mt-1.5 text-center text-[11px] text-slate-500">
              {!name.trim() && quote?.canPay
                ? "Escribe tu nombre para pagar."
                : "Tarjeta o saldo de Mercado Pago · Te las guardamos mientras pagas; si te sales, regresan aquí"}
            </p>
            {claims.error ? <p className="mt-1.5 text-center text-xs font-semibold text-red-600">{claims.error}</p> : null}
          </div>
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
