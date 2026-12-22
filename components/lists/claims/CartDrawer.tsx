"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, Lock, ShoppingCart, Trash2, X } from "lucide-react";
import { Button, EmptyState, Price, ResponsiveModal, Skeleton } from "@/components/oh";
import type { CartQuote } from "@/lib/lists/checkoutTypes";
import type { ListClaimsApi } from "./useListClaims";
import { useI18n } from "@/components/i18n/I18nProvider";

/** Por qué ya no se puede comprar (en inglés; el español lo manda el servidor en `line.blocked`). */
const BLOCKED_EN: Record<string, string> = {
  held: "someone else is paying for it",
  sold: "it already sold",
  reserved: "it's reserved",
  missing: "it's not available",
  gone: "it's no longer in the folder",
};

const mxnAmount = (value: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 }).format(value);
const mxn = (value: number) => `${mxnAmount(value)} MXN`;
const usd = (value: number) =>
  `US${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(value)}`;

/** Lo que la carpeta ya sabe de cada carta (para pintar antes de que llegue el total). */
export type CartCardInfo = {
  listCardId: number;
  name: string;
  code: string;
  src: string;
  page?: number | null;
  /** El precio que ya enseña la carpeta (mismo que se cobra): se pinta al instante mientras llega el total. */
  priceLabel?: string | null;
};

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
  const { tx, lang } = useI18n();
  const [quote, setQuote] = useState<CartQuote | null>(null);
  // De qué carrito es el total que tenemos: se pide en cuanto cambia el carrito (aunque esté cerrado), así al abrirlo
  // ya está; si no coincide con el carrito de ahora, no se enseña un total viejo.
  const [quoteKey, setQuoteKey] = useState<string | null>(null);
  const [nameError, setNameError] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const [, setLoading] = useState(false);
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
      setQuoteKey(null);
      setQuoteError(null);
      return;
    }
    setLoading(true);
    try {
      const next = await claims.quoteCart(cart);
      if (mySeq === seq.current) {
        setQuote(next);
        setQuoteKey(cartKey);
        setQuoteError(null);
      }
    } catch (error) {
      if (mySeq === seq.current) setQuoteError(error instanceof Error ? error.message : tx("No se pudo calcular el total", "Couldn't calculate the total"));
    } finally {
      if (mySeq === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey, claims.quoteCart]);

  // En cuanto cambia el carrito (aunque esté cerrado: el total ya está listo al abrir) y, abierto, al abrir y cada
  // 20 s (otra persona pudo apartar algo).
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 250);
    return () => window.clearTimeout(timer);
  }, [load]);
  // La recarga de cada 20 s usa SIEMPRE el carrito de ahora (con la función de cuando se abrió, pedía el viejo).
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    if (!isOpen) return;
    void loadRef.current();
    const timer = window.setInterval(() => void loadRef.current(), 20_000);
    return () => window.clearInterval(timer);
  }, [isOpen]);
  useEffect(() => {
    if (name.trim()) setNameError(false);
  }, [name]);

  // Un total de OTRO carrito (antes de quitar/agregar) no se enseña: solo las líneas que siguen sirven.
  const fresh = quoteKey === cartKey ? quote : null;
  const lineOf = (listCardId: number) => quote?.lines.find((l) => l.listCardId === listCardId) ?? null;
  const blockedIds = (quote?.lines ?? []).filter((l) => l.blocked && cart.includes(l.listCardId)).map((l) => l.listCardId);

  const pay = async () => {
    // Sin nombre: el botón no se queda gris sin decir por qué; te lleva al campo.
    if (!name.trim()) {
      setNameError(true);
      nameRef.current?.focus();
      nameRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    setGoing(true);
    const token = await claims.payCart({ name: name.trim(), contact: contact.trim() });
    if (token) {
      window.location.href = `/pago/${token}`;
      return;
    }
    setGoing(false);
    void load();
  };

  const paying = going || claims.busy === "pay-cart";
  // Todo listo para pagar salvo (quizá) el nombre: el botón se ve activo y, sin nombre, lleva al campo.
  const payReady = Boolean(fresh?.canPay) && !paying;
  const payUnavailable = Boolean(fresh && !fresh.canPay && fresh.totalMxn != null && !blockedIds.length);

  const footer = cart.length ? (
    <div className="flex flex-col gap-3">
      {fresh?.totalMxn != null ? (
        <div className="flex flex-col gap-1">
          <Line
            label={tx(`${fresh.count} carta${fresh.count === 1 ? "" : "s"}`, `${fresh.count} card${fresh.count === 1 ? "" : "s"}`)}
            value={mxn(fresh.subtotalMxn ?? 0)}
          />
          {fresh.feeMxn ? <Line label={tx("Comisión de pago", "Payment fee")} value={mxn(fresh.feeMxn)} /> : null}
          <div className="flex items-end justify-between gap-3 pt-1">
            <span className="flex flex-col">
              <span className="text-sm font-semibold text-oh-ink">{tx("Total", "Total")}</span>
              {fresh.rate ? (
                <span className="text-xs text-oh-subtle">
                  {tx("Dólar hoy:", "Dollar today:")} <span className="font-oh-mono tabular-nums">{mxn(fresh.rate)}</span>
                </span>
              ) : null}
            </span>
            <Price key={fresh.totalMxn} className="oh-fade text-[26px] leading-none text-oh-ink">
              {mxnAmount(fresh.totalMxn)}
              <span className="ml-1 text-[0.5em] font-semibold text-oh-subtle">MXN</span>
            </Price>
          </div>
        </div>
      ) : quoteError ? (
        <p className="text-center text-sm font-semibold text-oh-live">{quoteError}</p>
      ) : fresh && !blockedIds.length ? (
        <p className="text-center text-sm text-oh-subtle">
          {tx("Alguna carta no tiene precio: pregúntale al vendedor.", "A card has no price: ask the seller.")}
        </p>
      ) : !fresh ? (
        // Mismo alto que el total: nada brinca cuando llega.
        <div className="flex flex-col gap-1.5" aria-busy="true">
          <div className="flex justify-between">
            <Skeleton className="h-4 w-16 rounded-full" />
            <Skeleton className="h-4 w-24 rounded-full" />
          </div>
          <div className="flex items-end justify-between pt-1">
            <span className="flex items-center gap-1.5 text-sm text-oh-subtle">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> {tx("Calculando total…", "Calculating total…")}
            </span>
            <Skeleton className="h-7 w-32 rounded-oh-control" />
          </div>
        </div>
      ) : null}

      <Button
        variant="gold"
        size="lg"
        block
        onClick={pay}
        disabled={!payReady}
        className="h-14 text-[17px]"
      >
        {paying ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />}
        {fresh?.totalMxn != null ? (
          <>
            {tx("Pagar ahora", "Pay now")} <span className="font-oh-mono tabular-nums">{mxn(fresh.totalMxn)}</span>
          </>
        ) : (
          tx("Pagar ahora", "Pay now")
        )}
      </Button>
      <p className={`text-center text-xs leading-relaxed ${nameError || payUnavailable ? "font-semibold text-oh-warn" : "text-oh-subtle"}`}>
        {payUnavailable
          ? tx(
              "El pago en línea no está disponible en este momento. Escríbele al vendedor.",
              "Online payment isn't available right now. Message the seller."
            )
          : nameError
            ? tx("Escribe tu nombre o usuario para pagar.", "Enter your name or username to pay.")
            : tx(
                "Tarjeta o saldo de Mercado Pago · Te las guardamos mientras pagas",
                "Card or Mercado Pago balance · We hold them while you pay"
              )}
      </p>
      {claims.error ? <p className="text-center text-sm font-semibold text-oh-live">{claims.error}</p> : null}
    </div>
  ) : undefined;

  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={tx("Mi carrito", "My cart")}
      description={tx("Se paga al momento. Las cartas no se guardan hasta que pagas.", "You pay right away. Cards aren't held until you pay.")}
      footer={footer}
      size="md"
      fullOnMobile
    >
      <div className="flex flex-col gap-3 pt-1">
        {claims.paymentNotice === "released" ? (
          <div className="flex items-start gap-3 rounded-oh-card bg-oh-warn-soft p-3.5 text-oh-warn">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span className="flex flex-1 flex-col gap-1 text-sm leading-relaxed text-oh-ink">
              <b className="font-semibold text-oh-warn">{tx("Tu pago no se completó", "Your payment didn't go through")}</b>
              {lang === "en" ? (
                <span>
                  You weren&apos;t charged. Your cards are back in your cart: if they&apos;re still available, tap{" "}
                  <b>Pay now</b> to try again (you can use another card or your Mercado Pago balance).
                </span>
              ) : (
                <span>
                  No se te cobró nada. Tus cartas regresaron a tu carrito: si siguen libres, toca <b>Pagar ahora</b> para
                  intentar otra vez (puedes usar otra tarjeta o tu saldo de Mercado Pago).
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={claims.clearPaymentNotice}
              aria-label={tx("Cerrar aviso", "Dismiss notice")}
              className="oh-press -mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-oh-surface/60"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ) : null}
        {!cart.length ? (
          <EmptyState
            icon={<ShoppingCart className="h-6 w-6" aria-hidden />}
            title={tx("Tu carrito está vacío", "Your cart is empty")}
            description={
              lang === "en" ? (
                <>
                  Open a card from the folder and tap <b className="text-oh-ink">Add to cart</b>.
                </>
              ) : (
                <>
                  Abre una carta de la carpeta y toca <b className="text-oh-ink">Agregar al carrito</b>.
                </>
              )
            }
            className="py-10"
          />
        ) : (
          <>
            {blockedIds.length ? (
              <div className="flex items-start gap-3 rounded-oh-card bg-oh-warn-soft p-3.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-oh-warn" aria-hidden />
                <div className="flex flex-1 flex-col gap-2">
                  <span className="text-sm text-oh-ink">
                    {blockedIds.length === 1
                      ? tx("Una carta ya no se puede comprar.", "One card can no longer be bought.")
                      : tx(
                          `${blockedIds.length} cartas ya no se pueden comprar.`,
                          `${blockedIds.length} cards can no longer be bought.`
                        )}{" "}
                    {tx("Quítalas para pagar el resto.", "Remove them to pay for the rest.")}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => blockedIds.forEach((id) => claims.removeFromCart(id))}
                    className="self-start"
                  >
                    {tx("Quitarlas", "Remove them")}
                  </Button>
                </div>
              </div>
            ) : null}

            <ul className="flex flex-col gap-2">
              {cart.map((listCardId, index) => {
                const info = cardInfo(listCardId);
                const line = lineOf(listCardId);
                const title = info?.name ?? line?.name ?? tx("Carta", "Card");
                const code = info?.code ?? line?.code ?? "";
                const src = info?.src ?? line?.src ?? "";
                return (
                  <li
                    key={listCardId}
                    className={`oh-rise flex items-start gap-3 rounded-oh-card border bg-oh-surface p-2.5 ${
                      line?.blocked ? "border-oh-warn/50" : "border-oh-border"
                    }`}
                    style={{ "--i": index } as React.CSSProperties}
                  >
                    <button type="button" onClick={() => onOpenCard?.(listCardId)} className="oh-press shrink-0" title={tx("Ver carta", "View card")}>
                      {src ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={src}
                          alt=""
                          className={`h-[70px] w-[50px] rounded-[8px] object-cover ${line?.blocked ? "opacity-40 grayscale" : ""}`}
                        />
                      ) : (
                        <span className="block h-[70px] w-[50px] rounded-[8px] bg-oh-muted" />
                      )}
                    </button>
                    {/* Nombre a lo ancho (hasta 2 líneas); abajo código a la izquierda y precio a la derecha. */}
                    <div className="flex min-w-0 flex-1 flex-col gap-1 py-0.5">
                      <span className="line-clamp-2 break-words text-[15px] font-semibold leading-snug text-oh-ink">{title}</span>
                      <div className="flex items-end justify-between gap-2">
                        <div className="flex min-w-0 flex-col">
                          <span className="whitespace-nowrap font-oh-mono text-xs tabular-nums text-oh-subtle">
                            {code}
                            {info?.page ? ` · ${tx("pág.", "pg.")} ${info.page}` : ""}
                          </span>
                          {line?.blocked ? (
                            <span className="text-xs font-semibold leading-tight text-oh-warn">
                              {tx("Ya no:", "Not anymore:")}{" "}
                              {lang === "en" ? BLOCKED_EN[line.status] ?? line.blocked : line.blocked}
                            </span>
                          ) : line?.status === "mine" ? (
                            <span className="text-xs font-semibold leading-tight text-oh-ok">{tx("Ya la estás pagando", "You're already paying for it")}</span>
                          ) : null}
                        </div>
                        <span className={`flex shrink-0 flex-col items-end whitespace-nowrap ${line?.blocked ? "opacity-50" : ""}`}>
                          {line ? (
                            <>
                              <Price className="text-sm">
                                {line.mxn != null ? mxn(line.mxn) : line.price != null ? usd(line.price) : tx("Sin precio", "No price")}
                              </Price>
                              {line.mxn != null && line.price != null && (line.currency ?? "USD").toUpperCase() === "USD" ? (
                                <span className="font-oh-mono text-[11px] tabular-nums text-oh-subtle">{usd(line.price)}</span>
                              ) : null}
                            </>
                          ) : info?.priceLabel ? (
                            <Price className="text-sm">{info.priceLabel}</Price>
                          ) : (
                            <Skeleton className="h-4 w-16 rounded-full" />
                          )}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={tx("Quitar del carrito", "Remove from cart")}
                      title={tx("Quitar del carrito", "Remove from cart")}
                      onClick={() => claims.removeFromCart(listCardId)}
                      className="oh-press -mr-1 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-oh-subtle hover:bg-oh-live-soft hover:text-oh-live"
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>

            <button
              type="button"
              onClick={claims.clearCart}
              className="oh-press -ml-2 flex h-10 items-center gap-1.5 self-start rounded-oh-control px-3 text-sm font-semibold text-oh-subtle hover:bg-oh-live-soft hover:text-oh-live"
            >
              <Trash2 className="h-4 w-4" aria-hidden /> {tx("Vaciar carrito", "Empty cart")}
            </button>

            <div className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-muted/60 p-3.5">
              <label className="flex flex-col gap-1.5 text-sm font-semibold text-oh-ink">
                {tx("Tu nombre o usuario del stream", "Your name or stream username")}
                <input
                  ref={nameRef}
                  value={name}
                  maxLength={40}
                  autoComplete="nickname"
                  autoCapitalize="none"
                  enterKeyHint="next"
                  aria-invalid={nameError || undefined}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={tx("Ej. luffy_23", "e.g. luffy_23")}
                  className={nameError ? INPUT_ERROR : INPUT}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-semibold text-oh-ink">
                <span>
                  {tx("WhatsApp o usuario de Palmstreet", "WhatsApp or Palmstreet username")}{" "}
                  <span className="font-normal text-oh-subtle">{tx("(opcional)", "(optional)")}</span>
                </span>
                <input
                  value={contact}
                  maxLength={80}
                  enterKeyHint="done"
                  onChange={(event) => setContact(event.target.value)}
                  placeholder={tx("Para coordinar el envío", "To coordinate shipping")}
                  className={INPUT}
                />
              </label>
            </div>
          </>
        )}
      </div>
    </ResponsiveModal>
  );
}

const INPUT_BASE =
  "h-12 w-full rounded-oh-control border bg-oh-surface px-4 text-base font-normal text-oh-ink outline-none placeholder:text-oh-subtle";
const INPUT = `${INPUT_BASE} border-oh-border focus:border-oh-gold focus:ring-2 focus:ring-oh-gold/30`;
/** Falta el dato: borde de aviso también con el foco (el dorado del foco lo tapaba). */
const INPUT_ERROR = `${INPUT_BASE} border-oh-warn ring-2 ring-oh-warn/30`;

function Line({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-oh-subtle">{label}</span>
      <span className="flex items-baseline gap-1.5 font-oh-mono tabular-nums">
        {hint ? <span className="text-[11px] text-oh-subtle">{hint}</span> : null}
        <span className="font-semibold text-oh-ink">{value}</span>
      </span>
    </div>
  );
}
