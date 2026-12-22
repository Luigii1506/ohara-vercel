"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Loader2,
  Lock,
  ShieldCheck,
  Store,
  Wallet,
} from "lucide-react";
import type { PublicCheckout } from "@/lib/lists/checkoutTypes";
import { useI18n } from "@/components/i18n/I18nProvider";

/** Pesos sin el código (para los totales grandes, que ponen "MXN" aparte). */
const mxnAmount = (value: number, locale = "es-MX") =>
  new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "MXN",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 2,
  }).format(value);
/** Pesos con "MXN" al final: junto a dólares, "$" solo se confunde. */
const mxnFmt = (value: number, locale = "es-MX") => `${mxnAmount(value, locale)} MXN`;
/** Total grande: el monto y "MXN" más chico. */
const BigMxn = ({ value }: { value: number }) => {
  const { locale } = useI18n();
  return (
    <span className="tabular-nums">
      {mxnAmount(value, locale)}
      <span className="ml-1 text-[0.5em] font-bold text-oh-subtle">MXN</span>
    </span>
  );
};
const usd = (value: number) =>
  `US${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(value)}`;
const dateTimeFmt = (iso: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
const dayFmt = (iso: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

const SOURCE_LABEL: Record<string, { es: string; en: string }> = {
  "open-er-api": { es: "ExchangeRate-API", en: "ExchangeRate-API" },
  "banxico-fix": { es: "FIX de Banxico", en: "Banxico FIX rate" },
  folder: { es: "tipo de cambio de la carpeta", en: "the folder's exchange rate" },
  "folder-auto": { es: "tipo de cambio del día", en: "today's exchange rate" },
};
const IN_PROGRESS = new Set(["pending", "in_process", "authorized"]);

/** "Vence en 2 d 5 h" (se calcula en el navegador para no chocar con el render del servidor). */
function useTimeLeft(iso: string, expiredText: string) {
  const [left, setLeft] = useState<string | null>(null);
  useEffect(() => {
    const update = () => {
      const ms = new Date(iso).getTime() - Date.now();
      if (ms <= 0) return setLeft(expiredText);
      const h = Math.floor(ms / 3600e3);
      const m = Math.floor((ms % 3600e3) / 60e3);
      setLeft(h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : h >= 1 ? `${h} h ${m} min` : `${Math.max(1, m)} min`);
    };
    update();
    const tick = window.setInterval(update, 30_000);
    return () => window.clearInterval(tick);
  }, [iso, expiredText]);
  return left;
}

/**
 * Checkout del carrito de una carpeta: resumen del pedido (cartas, dólar del día,
 * comisión, total en pesos) y pagar con Mercado Pago. En el celular el total y
 * "Pagar" quedan fijos abajo; en computadora, el resumen va a la derecha.
 * Al regresar de Mercado Pago confirma el pago con su API y se queda revisando
 * unos minutos hasta que se apruebe; pagado, la página es el comprobante.
 */
export default function PagoClient({ initial }: { initial: PublicCheckout }) {
  const { tx, lang, locale } = useI18n();
  const mxn = (value: number) => mxnFmt(value, locale);
  const money = (value: number, currency: string) => (currency === "MXN" ? mxn(value) : usd(value));
  const dateTime = (iso: string) => dateTimeFmt(iso, locale);
  const day = (iso: string) => dayFmt(iso, locale);
  const [checkout, setCheckout] = useState(initial);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returned, setReturned] = useState(false);
  const polls = useRef(0);
  const timeLeft = useTimeLeft(checkout.expiresAt, tx("ya venció", "already expired"));

  const load = useCallback(
    async (sync: boolean, paymentId?: string | null) => {
      const qs = new URLSearchParams();
      if (sync) qs.set("sync", "1");
      if (paymentId) qs.set("payment_id", paymentId);
      const query = qs.toString();
      const res = await fetch(`/api/pago/${checkout.token}${query ? `?${query}` : ""}`, { cache: "no-store" });
      if (res.ok) setCheckout(await res.json());
    },
    [checkout.token]
  );

  // Regreso de Mercado Pago (?payment_id=…&status=…): confirmar y limpiar la URL.
  // Se recuerda 10 min en sessionStorage (limpiar la URL puede volver a montar la página).
  useEffect(() => {
    const key = `ohara-pago-${checkout.token}`;
    const url = new URL(window.location.href);
    const paymentId = url.searchParams.get("payment_id") || url.searchParams.get("collection_id");
    const came = Boolean(paymentId || url.searchParams.get("status") || url.searchParams.get("collection_status"));
    if (came) {
      try {
        sessionStorage.setItem(key, String(Date.now()));
      } catch {
        /* sin storage */
      }
      window.history.replaceState(window.history.state, "", url.pathname);
      void load(true, paymentId && paymentId !== "null" ? paymentId : null);
    }
    let at = came ? Date.now() : 0;
    try {
      at = Math.max(at, Number(sessionStorage.getItem(key) || 0));
    } catch {
      /* sin storage */
    }
    if (Date.now() - at < 10 * 60 * 1000) setReturned(true);
  }, [load, checkout.token]);

  // Mientras no se confirme (regresó de Mercado Pago o pago pendiente): revisar cada 5 s, hasta ~3 min.
  const inProgress = IN_PROGRESS.has(checkout.mpStatus ?? "");
  const waiting = checkout.status === "PENDING" && (returned || inProgress);
  useEffect(() => {
    if (!waiting) return;
    const tick = window.setInterval(() => {
      polls.current += 1;
      if (polls.current > 36) return window.clearInterval(tick);
      void load(true);
    }, 5000);
    return () => window.clearInterval(tick);
  }, [waiting, load]);

  // Carrito: las cartas se guardan solo mientras sigue aquí (o en Mercado Pago).
  // Cada minuto avisa que sigue; al irse (cerrar, atrás, otra página) avisa que se
  // fue y, si no vuelve en unos segundos, se sueltan y regresan a su carrito.
  const goingToMp = useRef(false);
  const holding = checkout.kind === "cart" && checkout.status === "PENDING" && !checkout.expired && !checkout.stale && !inProgress;
  useEffect(() => {
    if (!holding) return;
    const url = `/api/pago/${checkout.token}/presence`;
    const here = () => {
      if (document.visibilityState !== "visible") return;
      void fetch(url, { method: "POST", body: JSON.stringify({ state: "here" }), keepalive: true, cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (json && json.held === false) void load(false); // ya se soltaron: mostrarlo
        })
        .catch(() => {});
    };
    const leave = () => {
      if (goingToMp.current) return;
      const body = JSON.stringify({ state: "left" });
      if (!navigator.sendBeacon?.(url, body)) void fetch(url, { method: "POST", body, keepalive: true }).catch(() => {});
    };
    here();
    const tick = window.setInterval(here, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        goingToMp.current = false; // regresó (p. ej. desde Mercado Pago con "atrás")
        here();
        void load(false);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pagehide", leave);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pagehide", leave);
    };
  }, [holding, checkout.token, load]);

  // Al volver con "atrás" desde Mercado Pago la página puede salir de la caché: retomar.
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      goingToMp.current = false;
      setPaying(false);
      void load(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [load]);

  const pay = async () => {
    setPaying(true);
    setError(null);
    try {
      const res = await fetch(`/api/pago/${checkout.token}/mercadopago`, { method: "POST" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.url) throw new Error(json?.error || tx("No pude abrir Mercado Pago", "Couldn't open Mercado Pago"));
      goingToMp.current = true;
      window.location.href = json.url;
    } catch (e) {
      goingToMp.current = false;
      setError(e instanceof Error ? e.message : tx("No pude abrir Mercado Pago", "Couldn't open Mercado Pago"));
      setPaying(false);
      void load(false);
    }
  };

  const paid = checkout.status === "PAID";
  const dead = !paid && (checkout.status === "CANCELLED" || checkout.expired || checkout.stale);
  // Carrito con un pago en revisión: no se ofrece pagar otra vez (se cobraría dos veces).
  const canPay = !paid && !dead && checkout.mercadoPago && !(checkout.kind === "cart" && inProgress);
  const count = checkout.items.length;
  const folderHref = `/lists/${checkout.listId}`;
  const payLabel = inProgress
    ? tx("Pagar de otra forma", "Pay another way")
    : tx(`Pagar ${mxn(checkout.totalMxn)}`, `Pay ${mxn(checkout.totalMxn)}`);

  // Azul de Mercado Pago a propósito: la gente reconoce su botón al pagar.
  const payButton = (className = "") => (
    <button
      type="button"
      onClick={pay}
      disabled={paying}
      className={`oh-press flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#009EE3] text-base font-semibold text-white shadow-oh-card transition-colors hover:bg-[#008ACB] disabled:opacity-70 ${className}`}
    >
      {paying ? <Loader2 className="h-5 w-5 animate-spin" /> : <Lock className="h-4 w-4" />}
      {paying ? tx("Abriendo Mercado Pago…", "Opening Mercado Pago…") : payLabel}
    </button>
  );

  return (
    // El layout del sitio pone la página dentro de una fila flex con scroll: ocupar todo el ancho y crecer con el contenido.
    <div className="min-h-full w-full min-w-0 shrink-0 self-start bg-oh-bg text-oh-ink">
      <main
        className={`mx-auto grid w-full max-w-5xl gap-4 px-4 pt-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6 lg:pt-8 ${
          canPay ? "pb-36 lg:pb-12" : "pb-12"
        }`}
      >
        {/* Columna principal */}
        <div className="flex min-w-0 flex-col gap-4">
          {paid ? (
            <section className="flex flex-col items-center gap-2 rounded-oh-modal bg-oh-surface px-5 py-7 text-center ring-1 ring-oh-border">
              <span className="grid h-16 w-16 place-items-center rounded-full bg-oh-ok-soft text-oh-ok">
                <CheckCircle2 className="h-9 w-9" />
              </span>
              <h1 className="font-oh-display text-3xl font-semibold tracking-[-0.01em]">
                {tx(`¡Gracias, ${checkout.buyerName}!`, `Thank you, ${checkout.buyerName}!`)}
              </h1>
              <p className="max-w-sm text-sm text-oh-subtle">
                {lang === "en" ? (
                  <>
                    We received your payment of <b className="text-oh-ink">{mxn(checkout.totalMxn)}</b>. The seller can
                    already see it and will contact you about shipping.
                  </>
                ) : (
                  <>
                    Recibimos tu pago de <b className="text-oh-ink">{mxn(checkout.totalMxn)}</b>. El vendedor ya lo ve y te
                    contactará para el envío.
                  </>
                )}
              </p>
              <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-oh-subtle">
                <span>
                  {tx("Pedido", "Order")} <b className="font-oh-mono text-oh-ink">{checkout.reference}</b>
                </span>
                {checkout.paidAt ? <span>{dateTime(checkout.paidAt)}</span> : null}
                <span>Mercado Pago</span>
              </div>
              <p className="mt-1 text-[11px] text-oh-faint">
                {tx("Guarda esta página: es tu comprobante.", "Save this page: it's your receipt.")}
              </p>
            </section>
          ) : (
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-oh-subtle">
                  {tx("Pedido", "Order")} <span className="font-oh-mono">{checkout.reference}</span> · {checkout.listName}
                </span>
                <span className="flex items-center gap-1 rounded-full bg-oh-ok-soft px-2 py-0.5 text-[11px] font-semibold text-oh-ok ring-1 ring-oh-ok/30">
                  <ShieldCheck className="h-3.5 w-3.5" /> {tx("Pago seguro", "Secure payment")}
                </span>
              </div>
              <h1 className="font-oh-display text-[28px] font-semibold leading-tight tracking-[-0.01em] sm:text-4xl">
                {tx(`Hola ${checkout.buyerName}, este es tu pedido`, `Hi ${checkout.buyerName}, here's your order`)}
              </h1>
              <p className="text-sm text-oh-subtle">
                {tx(
                  "Revisa tus cartas y el total. Pagas en Mercado Pago y listo.",
                  "Check your cards and the total. Pay with Mercado Pago and you're done."
                )}
              </p>
            </div>
          )}

          {/* Avisos */}
          {dead ? (
            <Notice tone="bad" icon={<AlertTriangle className="h-5 w-5" />} title={tx("Este link ya no es válido", "This link is no longer valid")}>
              <span>
                {checkout.kind === "cart"
                  ? tx(
                      "Saliste del pago o se acabó el tiempo, así que las cartas se liberaron.",
                      "You left checkout or time ran out, so the cards were released."
                    )
                  : checkout.expired
                    ? tx("Venció (los links duran 72 horas).", "It expired (links last 72 hours).")
                  : checkout.stale
                    ? tx(
                        "Tu pedido cambió: una de las cartas ya no está disponible.",
                        "Your order changed: one of the cards is no longer available."
                      )
                    : tx(
                        "Se reemplazó por un link más nuevo o el vendedor lo canceló.",
                        "It was replaced by a newer link or the seller canceled it."
                      )}{" "}
                {checkout.kind === "cart" ? (
                  lang === "en" ? (
                    <>
                      They're back in your <b>cart</b> in the folder: if they're still available, tap <b>Pay now</b>.
                    </>
                  ) : (
                    <>
                      En la carpeta las tienes otra vez en tu <b>carrito</b>: si siguen libres, toca <b>Pagar ahora</b>.
                    </>
                  )
                ) : lang === "en" ? (
                  <>
                    Open the folder, add your cards to the <b>cart</b> and tap <b>Pay now</b>.
                  </>
                ) : (
                  <>
                    Abre la carpeta, agrega tus cartas al <b>carrito</b> y toca <b>Pagar ahora</b>.
                  </>
                )}
              </span>
              <a
                href={folderHref}
                className="mt-2 inline-flex h-10 items-center justify-center gap-2 self-start rounded-oh-control bg-oh-surface px-4 text-sm font-semibold text-oh-live ring-1 ring-oh-live/30"
              >
                <ArrowLeft className="h-4 w-4" /> {checkout.kind === "cart" ? tx("Volver a mi carrito", "Back to my cart") : tx("Ir a la carpeta", "Go to the folder")}
              </a>
            </Notice>
          ) : !paid && waiting ? (
            <Notice tone="wait" icon={<Loader2 className="h-5 w-5 animate-spin" />} title={inProgress ? tx("Tu pago está en proceso", "Your payment is processing") : tx("Confirmando tu pago…", "Confirming your payment…")}>
              {inProgress
                ? checkout.kind === "cart"
                  ? tx(
                      "Mercado Pago está revisando tu pago. No pagues otra vez: si lo aprueba, se marca aquí solo y las cartas son tuyas; si lo rechaza, no se te cobra. Normalmente tarda unos minutos, a veces hasta 2 días. Tus cartas siguen guardadas.",
                      "Mercado Pago is reviewing your payment. Don't pay again: if it's approved, it shows up here automatically and the cards are yours; if it's declined, you won't be charged. It usually takes a few minutes, sometimes up to 2 days. Your cards are still on hold."
                    )
                  : tx(
                      "Si pagaste en OXXO o tu pago está en revisión, se marcará aquí solo en cuanto Mercado Pago lo confirme. Tus cartas siguen guardadas.",
                      "If you paid at OXXO or your payment is under review, it will show up here automatically as soon as Mercado Pago confirms it. Your cards are still on hold."
                    )
                : tx(
                    "Estamos revisando con Mercado Pago. Puede tardar unos segundos; no cierres esta página.",
                    "We're checking with Mercado Pago. It may take a few seconds; don't close this page."
                  )}
            </Notice>
          ) : !paid && checkout.mpStatus === "rejected" ? (
            <Notice tone="bad" icon={<AlertTriangle className="h-5 w-5" />} title={tx("El pago no pasó", "The payment didn't go through")}>
              {lang === "en" ? (
                <>
                  Mercado Pago declined it and you weren't charged. Your cards are still on hold for a few minutes: tap{" "}
                  <b>Pay</b> again and try another card or your Mercado Pago balance.
                </>
              ) : (
                <>
                  Mercado Pago lo rechazó y no se te cobró. Tus cartas siguen guardadas unos minutos: toca <b>Pagar</b> otra vez e
                  intenta con otra tarjeta o con tu saldo de Mercado Pago.
                </>
              )}
            </Notice>
          ) : null}

          {/* Cartas */}
          <section className="flex flex-col rounded-oh-modal bg-oh-surface ring-1 ring-oh-border">
            <h2 className="flex items-center justify-between px-4 pb-2 pt-4 text-sm font-bold">
              <span>{tx("Tus cartas", "Your cards")}</span>
              <span className="rounded-oh-badge bg-oh-muted px-2 py-0.5 font-oh-mono text-xs font-semibold text-oh-subtle">
                {count} {count === 1 ? tx("carta", "card") : tx("cartas", "cards")}
              </span>
            </h2>
            <ul className="flex flex-col divide-y divide-oh-border/70 px-2 pb-2">
              {checkout.items.map((item) => (
                <li key={item.claimId} className="flex items-center gap-3 px-2 py-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.src}
                    alt=""
                    loading="lazy"
                    className="h-[84px] w-[60px] shrink-0 rounded-lg object-cover shadow-sm ring-1 ring-oh-border"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="line-clamp-2 text-sm font-semibold leading-snug">{item.name}</span>
                    <span className="font-oh-mono text-[11px] text-oh-subtle">{item.code}</span>
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    <span className="font-oh-mono text-sm font-semibold tabular-nums text-oh-gold-ink">{mxn(item.mxn)}</span>
                    {item.currency !== "MXN" ? (
                      <span className="text-[11px] tabular-nums text-oh-subtle">{money(item.price, item.currency)}</span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Cómo se calcula */}
          {checkout.subtotalUsd > 0 ? (
            <details className="group rounded-oh-card bg-oh-surface px-4 py-3 text-sm ring-1 ring-oh-border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold text-oh-ink">
                {tx("¿Cómo se calcula el total?", "How is the total calculated?")}
                <ChevronDown className="h-4 w-4 shrink-0 text-oh-faint transition group-open:rotate-180" />
              </summary>
              <div className="mt-2 flex flex-col gap-1.5 text-oh-subtle">
                <p>
                  {lang === "en" ? (
                    <>
                      Cards are priced in US dollars ({usd(checkout.subtotalUsd)} total). We convert them to pesos at
                      today's dollar rate: <b className="text-oh-ink">{mxn(checkout.fxRate)}</b>
                    </>
                  ) : (
                    <>
                      Las cartas tienen precio en dólares ({usd(checkout.subtotalUsd)} en total). Las pasamos a pesos con el
                      dólar del día: <b className="text-oh-ink">{mxn(checkout.fxRate)}</b>
                    </>
                  )}
                  {checkout.fxSource !== "none" ? (
                    <>
                      {" "}
                      ({[SOURCE_LABEL[checkout.fxSource]?.[lang] ?? checkout.fxSource, checkout.fxDate ? day(checkout.fxDate) : null]
                        .filter(Boolean)
                        .join(", ")}
                      )
                    </>
                  ) : null}
                  .
                </p>
                {checkout.feeMxn > 0 ? (
                  <p>
                    {tx(
                      "La comisión de pago es lo que cobra Mercado Pago por procesar tu pago.",
                      "The payment fee is what Mercado Pago charges to process your payment."
                    )}
                  </p>
                ) : null}
                <p>{tx("El total queda fijo en este link hasta que vence.", "The total stays locked on this link until it expires.")}</p>
              </div>
            </details>
          ) : null}

          <a href={folderHref} className="flex items-center gap-1.5 self-start text-sm font-semibold text-oh-subtle hover:text-oh-ink">
            <ArrowLeft className="h-4 w-4" />
            {checkout.kind === "cart" && !paid
              ? tx("Volver a mi carrito (cancela este pago)", "Back to my cart (cancels this payment)")
              : tx("Volver a la carpeta", "Back to the folder")}
          </a>
        </div>

        {/* Resumen (derecha en computadora) */}
        <aside className="flex flex-col gap-3 lg:sticky lg:top-6 lg:self-start">
          <section className="flex flex-col gap-2.5 rounded-oh-modal bg-oh-surface p-5 ring-1 ring-oh-border">
            <h2 className="text-sm font-bold">{tx("Resumen", "Summary")}</h2>
            <Row label={tx(`Cartas (${count})`, `Cards (${count})`)} value={mxn(checkout.subtotalMxn)} hint={checkout.subtotalUsd > 0 ? usd(checkout.subtotalUsd) : undefined} />
            {checkout.feeMxn > 0 ? <Row label={tx("Comisión de pago", "Payment fee")} value={mxn(checkout.feeMxn)} /> : null}
            {checkout.subtotalUsd > 0 ? <Row label={tx("Dólar del día", "Today's dollar rate")} value={mxn(checkout.fxRate)} muted /> : null}
            <div className="mt-1 flex items-end justify-between gap-3 border-t border-dashed border-oh-border pt-3">
              <span className="text-sm font-bold">{paid ? tx("Total pagado", "Total paid") : tx("Total a pagar", "Total to pay")}</span>
              <span className="font-oh-mono text-3xl font-semibold text-oh-gold-ink"><BigMxn value={checkout.totalMxn} /></span>
            </div>
            {paid ? (
              <span className="flex items-center gap-1.5 rounded-xl bg-oh-ok-soft px-3 py-2 text-xs font-semibold text-oh-ok">
                <CheckCircle2 className="h-4 w-4" /> {tx("Pagado", "Paid")}
              </span>
            ) : !dead && timeLeft ? (
              <span className="flex items-center gap-1.5 text-xs text-oh-subtle">
                <Clock className="h-3.5 w-3.5" />
                {checkout.kind === "cart"
                  ? tx(
                      "Te guardamos las cartas mientras pagas. Si te sales sin pagar, regresan a tu carrito.",
                      "We hold your cards while you pay. If you leave without paying, they go back to your cart."
                    )
                  : tx(
                      `El link vence en ${timeLeft} (${dateTime(checkout.expiresAt)})`,
                      `This link expires in ${timeLeft} (${dateTime(checkout.expiresAt)})`
                    )}
              </span>
            ) : null}
            {canPay ? <div className="hidden pt-1 lg:block">{payButton()}</div> : null}
          </section>

          {canPay ? (
            <section className="flex flex-col gap-2 rounded-oh-card bg-oh-surface p-4 text-xs text-oh-subtle ring-1 ring-oh-border">
              <span className="font-semibold text-oh-ink">{tx("Formas de pago", "Payment methods")}</span>
              <div className="flex flex-wrap gap-1.5">
                <Chip icon={<CreditCard className="h-3.5 w-3.5" />}>{tx("Tarjeta de crédito o débito", "Credit or debit card")}</Chip>
                <Chip icon={<Wallet className="h-3.5 w-3.5" />}>{tx("Saldo de Mercado Pago", "Mercado Pago balance")}</Chip>
                {checkout.kind === "cart" ? null : <Chip icon={<Store className="h-3.5 w-3.5" />}>{tx("Efectivo en OXXO", "Cash at OXXO")}</Chip>}
              </div>
              <span className="flex items-start gap-1.5 text-oh-subtle">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {tx(
                  "Pagas en la página de Mercado Pago. Nosotros nunca vemos los datos de tu tarjeta.",
                  "You pay on Mercado Pago's page. We never see your card details."
                )}
              </span>
            </section>
          ) : !paid && !dead && !checkout.mercadoPago ? (
            <p className="rounded-oh-card bg-oh-surface p-4 text-center text-sm text-oh-subtle ring-1 ring-oh-border">
              {tx(
                "El pago en línea no está disponible por ahora. Escríbele al vendedor.",
                "Online payment isn't available right now. Message the seller."
              )}
            </p>
          ) : null}

          {error ? <p className="text-center text-sm font-semibold text-oh-live">{error}</p> : null}
        </aside>
      </main>

      {/* Celular: total y pagar fijos abajo */}
      {canPay ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-oh-border bg-oh-surface/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-oh-pop backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-lg flex-col gap-2">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-oh-subtle">
                Total · {count} {count === 1 ? tx("carta", "card") : tx("cartas", "cards")}
              </span>
              <span className="font-oh-mono text-xl font-semibold text-oh-gold-ink"><BigMxn value={checkout.totalMxn} /></span>
            </div>
            {payButton()}
            {error ? <p className="text-center text-xs font-semibold text-oh-live">{error}</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Notice({
  tone,
  icon,
  title,
  children,
}: {
  tone: "bad" | "wait";
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  const styles = {
    bad: "bg-oh-live-soft text-oh-live ring-oh-live/30",
    wait: "bg-oh-gold-soft text-oh-gold-ink ring-oh-gold/40",
  }[tone];
  return (
    <div className={`flex gap-3 rounded-oh-card p-4 ring-1 ${styles}`}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-bold">{title}</span>
        <span className="flex flex-col text-sm">{children}</span>
      </div>
    </div>
  );
}

function Row({ label, value, hint, muted }: { label: string; value: string; hint?: string; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className={muted ? "text-oh-faint" : "text-oh-subtle"}>{label}</span>
      <span className="flex items-baseline gap-1.5 text-right tabular-nums">
        {hint ? <span className="text-[11px] text-oh-faint">{hint}</span> : null}
        <span className={muted ? "text-oh-subtle" : "font-semibold text-oh-ink"}>{value}</span>
      </span>
    </div>
  );
}

function Chip({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-oh-badge bg-oh-muted px-2.5 py-1 font-medium text-oh-ink">
      {icon}
      {children}
    </span>
  );
}
