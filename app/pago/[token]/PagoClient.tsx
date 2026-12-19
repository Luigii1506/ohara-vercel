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
const usd = (value: number) =>
  `US${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(value)}`;
const money = (value: number, currency: string) => (currency === "MXN" ? mxn(value) : usd(value));
const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
const day = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

const SOURCE_LABEL: Record<string, string> = {
  "open-er-api": "ExchangeRate-API",
  "banxico-fix": "FIX de Banxico",
  folder: "tipo de cambio de la carpeta",
  "folder-auto": "tipo de cambio del día",
};
const IN_PROGRESS = new Set(["pending", "in_process", "authorized"]);

/** "Vence en 2 d 5 h" (se calcula en el navegador para no chocar con el render del servidor). */
function useTimeLeft(iso: string) {
  const [left, setLeft] = useState<string | null>(null);
  useEffect(() => {
    const update = () => {
      const ms = new Date(iso).getTime() - Date.now();
      if (ms <= 0) return setLeft("ya venció");
      const h = Math.floor(ms / 3600e3);
      const m = Math.floor((ms % 3600e3) / 60e3);
      setLeft(h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : h >= 1 ? `${h} h ${m} min` : `${Math.max(1, m)} min`);
    };
    update();
    const tick = window.setInterval(update, 30_000);
    return () => window.clearInterval(tick);
  }, [iso]);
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
  const [checkout, setCheckout] = useState(initial);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returned, setReturned] = useState(false);
  const polls = useRef(0);
  const timeLeft = useTimeLeft(checkout.expiresAt);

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
      if (!res.ok || !json?.url) throw new Error(json?.error || "No pude abrir Mercado Pago");
      goingToMp.current = true;
      window.location.href = json.url;
    } catch (e) {
      goingToMp.current = false;
      setError(e instanceof Error ? e.message : "No pude abrir Mercado Pago");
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
  const payLabel = inProgress ? "Pagar de otra forma" : `Pagar ${mxn(checkout.totalMxn)}`;

  const payButton = (className = "") => (
    <button
      type="button"
      onClick={pay}
      disabled={paying}
      className={`flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#009EE3] text-base font-bold text-white shadow-lg shadow-sky-500/20 transition hover:bg-[#008ACB] active:scale-[0.99] disabled:opacity-70 ${className}`}
    >
      {paying ? <Loader2 className="h-5 w-5 animate-spin" /> : <Lock className="h-4 w-4" />}
      {paying ? "Abriendo Mercado Pago…" : payLabel}
    </button>
  );

  return (
    // El layout del sitio pone la página dentro de una fila flex con scroll: ocupar todo el ancho y crecer con el contenido.
    <div className="min-h-full w-full min-w-0 shrink-0 self-start bg-slate-100 text-slate-900">
      <main
        className={`mx-auto grid w-full max-w-5xl gap-4 px-4 pt-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6 lg:pt-8 ${
          canPay ? "pb-36 lg:pb-12" : "pb-12"
        }`}
      >
        {/* Columna principal */}
        <div className="flex min-w-0 flex-col gap-4">
          {paid ? (
            <section className="flex flex-col items-center gap-2 rounded-3xl bg-white px-5 py-7 text-center ring-1 ring-slate-200">
              <span className="grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-9 w-9" />
              </span>
              <h1 className="text-2xl font-black">¡Gracias, {checkout.buyerName}!</h1>
              <p className="max-w-sm text-sm text-slate-600">
                Recibimos tu pago de <b className="text-slate-900">{mxn(checkout.totalMxn)}</b>. El vendedor ya lo ve y te
                contactará para el envío.
              </p>
              <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>
                  Pedido <b className="font-mono text-slate-700">{checkout.reference}</b>
                </span>
                {checkout.paidAt ? <span>{dateTime(checkout.paidAt)}</span> : null}
                <span>Mercado Pago</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">Guarda esta página: es tu comprobante.</p>
            </section>
          ) : (
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Pedido <span className="font-mono">{checkout.reference}</span> · {checkout.listName}
                </span>
                <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  <ShieldCheck className="h-3.5 w-3.5" /> Pago seguro
                </span>
              </div>
              <h1 className="text-2xl font-black sm:text-3xl">Hola {checkout.buyerName}, este es tu pedido</h1>
              <p className="text-sm text-slate-600">Revisa tus cartas y el total. Pagas en Mercado Pago y listo.</p>
            </div>
          )}

          {/* Avisos */}
          {dead ? (
            <Notice tone="bad" icon={<AlertTriangle className="h-5 w-5" />} title="Este link ya no es válido">
              <span>
                {checkout.kind === "cart"
                  ? "Saliste del pago o se acabó el tiempo, así que las cartas se liberaron."
                  : checkout.expired
                    ? "Venció (los links duran 72 horas)."
                  : checkout.stale
                    ? "Tu pedido cambió: una de las cartas ya no está disponible."
                    : "Se reemplazó por un link más nuevo o el vendedor lo canceló."}{" "}
                {checkout.kind === "cart" ? (
                  <>
                    En la carpeta las tienes otra vez en tu <b>carrito</b>: si siguen libres, toca <b>Pagar ahora</b>.
                  </>
                ) : (
                  <>
                    Abre la carpeta, agrega tus cartas al <b>carrito</b> y toca <b>Pagar ahora</b>.
                  </>
                )}
              </span>
              <a
                href={folderHref}
                className="mt-2 inline-flex h-10 items-center justify-center gap-2 self-start rounded-xl bg-white px-4 text-sm font-bold text-red-900 ring-1 ring-red-200"
              >
                <ArrowLeft className="h-4 w-4" /> {checkout.kind === "cart" ? "Volver a mi carrito" : "Ir a la carpeta"}
              </a>
            </Notice>
          ) : !paid && waiting ? (
            <Notice tone="wait" icon={<Loader2 className="h-5 w-5 animate-spin" />} title={inProgress ? "Tu pago está en proceso" : "Confirmando tu pago…"}>
              {inProgress
                ? checkout.kind === "cart"
                  ? "Mercado Pago está revisando tu pago. No pagues otra vez: si lo aprueba, se marca aquí solo y las cartas son tuyas; si lo rechaza, no se te cobra. Normalmente tarda unos minutos, a veces hasta 2 días. Tus cartas siguen guardadas."
                  : "Si pagaste en OXXO o tu pago está en revisión, se marcará aquí solo en cuanto Mercado Pago lo confirme. Tus cartas siguen guardadas."
                : "Estamos revisando con Mercado Pago. Puede tardar unos segundos; no cierres esta página."}
            </Notice>
          ) : !paid && checkout.mpStatus === "rejected" ? (
            <Notice tone="bad" icon={<AlertTriangle className="h-5 w-5" />} title="El pago no pasó">
              Mercado Pago lo rechazó y no se te cobró. Tus cartas siguen guardadas unos minutos: toca <b>Pagar</b> otra vez e
              intenta con otra tarjeta o con tu saldo de Mercado Pago.
            </Notice>
          ) : null}

          {/* Cartas */}
          <section className="flex flex-col rounded-3xl bg-white ring-1 ring-slate-200">
            <h2 className="flex items-center justify-between px-4 pb-2 pt-4 text-sm font-bold">
              <span>Tus cartas</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                {count} {count === 1 ? "carta" : "cartas"}
              </span>
            </h2>
            <ul className="flex flex-col divide-y divide-slate-100 px-2 pb-2">
              {checkout.items.map((item) => (
                <li key={item.claimId} className="flex items-center gap-3 px-2 py-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.src}
                    alt=""
                    loading="lazy"
                    className="h-[84px] w-[60px] shrink-0 rounded-lg object-cover shadow-sm ring-1 ring-slate-200"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="line-clamp-2 text-sm font-semibold leading-snug">{item.name}</span>
                    <span className="font-mono text-[11px] text-slate-500">{item.code}</span>
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    <span className="text-sm font-bold tabular-nums">{mxn(item.mxn)}</span>
                    {item.currency !== "MXN" ? (
                      <span className="text-[11px] tabular-nums text-slate-500">{money(item.price, item.currency)}</span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Cómo se calcula */}
          {checkout.subtotalUsd > 0 ? (
            <details className="group rounded-2xl bg-white px-4 py-3 text-sm ring-1 ring-slate-200">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold text-slate-700">
                ¿Cómo se calcula el total?
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition group-open:rotate-180" />
              </summary>
              <div className="mt-2 flex flex-col gap-1.5 text-slate-600">
                <p>
                  Las cartas tienen precio en dólares ({usd(checkout.subtotalUsd)} en total). Las pasamos a pesos con el
                  dólar del día: <b className="text-slate-900">{mxn(checkout.fxRate)}</b>
                  {checkout.fxSource !== "none" ? (
                    <>
                      {" "}
                      ({[SOURCE_LABEL[checkout.fxSource] ?? checkout.fxSource, checkout.fxDate ? day(checkout.fxDate) : null]
                        .filter(Boolean)
                        .join(", ")}
                      )
                    </>
                  ) : null}
                  .
                </p>
                {checkout.feeMxn > 0 ? (
                  <p>La comisión de pago es lo que cobra Mercado Pago por procesar tu pago.</p>
                ) : null}
                <p>El total queda fijo en este link hasta que vence.</p>
              </div>
            </details>
          ) : null}

          <a href={folderHref} className="flex items-center gap-1.5 self-start text-sm font-semibold text-slate-500 hover:text-slate-800">
            <ArrowLeft className="h-4 w-4" />
            {checkout.kind === "cart" && !paid ? "Volver a mi carrito (cancela este pago)" : "Volver a la carpeta"}
          </a>
        </div>

        {/* Resumen (derecha en computadora) */}
        <aside className="flex flex-col gap-3 lg:sticky lg:top-6 lg:self-start">
          <section className="flex flex-col gap-2.5 rounded-3xl bg-white p-5 ring-1 ring-slate-200">
            <h2 className="text-sm font-bold">Resumen</h2>
            <Row label={`Cartas (${count})`} value={mxn(checkout.subtotalMxn)} hint={checkout.subtotalUsd > 0 ? usd(checkout.subtotalUsd) : undefined} />
            {checkout.feeMxn > 0 ? <Row label="Comisión de pago" value={mxn(checkout.feeMxn)} /> : null}
            {checkout.subtotalUsd > 0 ? <Row label="Dólar del día" value={mxn(checkout.fxRate)} muted /> : null}
            <div className="mt-1 flex items-end justify-between gap-3 border-t border-dashed border-slate-200 pt-3">
              <span className="text-sm font-bold">{paid ? "Total pagado" : "Total a pagar"}</span>
              <span className="text-3xl font-black"><BigMxn value={checkout.totalMxn} /></span>
            </div>
            {paid ? (
              <span className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" /> Pagado
              </span>
            ) : !dead && timeLeft ? (
              <span className="flex items-center gap-1.5 text-xs text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                {checkout.kind === "cart"
                  ? "Te guardamos las cartas mientras pagas. Si te sales sin pagar, regresan a tu carrito."
                  : `El link vence en ${timeLeft} (${dateTime(checkout.expiresAt)})`}
              </span>
            ) : null}
            {canPay ? <div className="hidden pt-1 lg:block">{payButton()}</div> : null}
          </section>

          {canPay ? (
            <section className="flex flex-col gap-2 rounded-2xl bg-white p-4 text-xs text-slate-600 ring-1 ring-slate-200">
              <span className="font-semibold text-slate-700">Formas de pago</span>
              <div className="flex flex-wrap gap-1.5">
                <Chip icon={<CreditCard className="h-3.5 w-3.5" />}>Tarjeta de crédito o débito</Chip>
                <Chip icon={<Wallet className="h-3.5 w-3.5" />}>Saldo de Mercado Pago</Chip>
                {checkout.kind === "cart" ? null : <Chip icon={<Store className="h-3.5 w-3.5" />}>Efectivo en OXXO</Chip>}
              </div>
              <span className="flex items-start gap-1.5 text-slate-500">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Pagas en la página de Mercado Pago. Nosotros nunca vemos los datos de tu tarjeta.
              </span>
            </section>
          ) : !paid && !dead && !checkout.mercadoPago ? (
            <p className="rounded-2xl bg-white p-4 text-center text-sm text-slate-500 ring-1 ring-slate-200">
              El pago en línea no está disponible por ahora. Escríbele al vendedor.
            </p>
          ) : null}

          {error ? <p className="text-center text-sm font-semibold text-red-600">{error}</p> : null}
        </aside>
      </main>

      {/* Celular: total y pagar fijos abajo */}
      {canPay ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-10px_30px_-15px_rgba(15,23,42,0.3)] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-lg flex-col gap-2">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-slate-600">
                Total · {count} {count === 1 ? "carta" : "cartas"}
              </span>
              <span className="text-xl font-black"><BigMxn value={checkout.totalMxn} /></span>
            </div>
            {payButton()}
            {error ? <p className="text-center text-xs font-semibold text-red-600">{error}</p> : null}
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
    bad: "bg-red-50 text-red-900 ring-red-200",
    wait: "bg-sky-50 text-sky-900 ring-sky-200",
  }[tone];
  return (
    <div className={`flex gap-3 rounded-2xl p-4 ring-1 ${styles}`}>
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
      <span className={muted ? "text-slate-400" : "text-slate-600"}>{label}</span>
      <span className="flex items-baseline gap-1.5 text-right tabular-nums">
        {hint ? <span className="text-[11px] text-slate-400">{hint}</span> : null}
        <span className={muted ? "text-slate-500" : "font-semibold text-slate-900"}>{value}</span>
      </span>
    </div>
  );
}

function Chip({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
      {icon}
      {children}
    </span>
  );
}
