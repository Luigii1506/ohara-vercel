"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Loader2, ShieldCheck } from "lucide-react";
import type { PublicCheckout } from "@/lib/lists/checkoutTypes";

const mxn = (value: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 }).format(value);
const usd = (value: number) =>
  `US${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(value)}`;
const money = (value: number, currency: string) => (currency === "MXN" ? mxn(value) : usd(value));
const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
const day = (iso: string) => new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

const SOURCE_LABEL: Record<string, string> = {
  "open-er-api": "ExchangeRate-API",
  "banxico-fix": "FIX de Banxico",
};

/**
 * Link de pago: las cartas apartadas con su precio en dólares, el tipo de
 * cambio del día, el total en pesos y el botón de Mercado Pago.
 * Al regresar de Mercado Pago confirma el pago con su API y se queda revisando
 * unos minutos hasta que se apruebe.
 */
export default function PagoClient({ initial }: { initial: PublicCheckout }) {
  const [checkout, setCheckout] = useState(initial);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returned, setReturned] = useState(false);
  const polls = useRef(0);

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
  const waiting = checkout.status === "PENDING" && (returned || checkout.mpStatus === "pending" || checkout.mpStatus === "in_process");
  useEffect(() => {
    if (!waiting) return;
    const tick = window.setInterval(() => {
      polls.current += 1;
      if (polls.current > 36) return window.clearInterval(tick);
      void load(true);
    }, 5000);
    return () => window.clearInterval(tick);
  }, [waiting, load]);

  const pay = async () => {
    setPaying(true);
    setError(null);
    try {
      const res = await fetch(`/api/pago/${checkout.token}/mercadopago`, { method: "POST" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.url) throw new Error(json?.error || "No pude abrir Mercado Pago");
      window.location.href = json.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pude abrir Mercado Pago");
      setPaying(false);
      void load(false);
    }
  };

  const paid = checkout.status === "PAID";
  const dead = !paid && (checkout.status === "CANCELLED" || checkout.expired || checkout.stale);
  const canPay = !paid && !dead;

  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-16 pt-6 sm:pt-10">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
        <header className="flex flex-col gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{checkout.listName}</span>
          <h1 className="text-2xl font-black text-slate-900">Hola {checkout.buyerName} 👋</h1>
          <p className="text-sm text-slate-600">
            Estas son tus cartas apartadas. Revisa el total y paga aquí.
          </p>
        </header>

        {/* Estado */}
        {paid ? (
          <Notice tone="ok" icon={<CheckCircle2 className="h-5 w-5" />} title="¡Pago recibido!">
            {checkout.paidAt ? `Pagado el ${dateTime(checkout.paidAt)}. ` : ""}El vendedor ya lo ve y te contactará para el envío.
          </Notice>
        ) : dead ? (
          <Notice tone="bad" icon={<AlertTriangle className="h-5 w-5" />} title="Este link ya no es válido">
            {checkout.expired
              ? "Venció (los links duran 72 horas)."
              : checkout.stale
                ? "Tu pedido cambió: una de las cartas ya no está apartada."
                : "El vendedor lo canceló o generó uno nuevo."}{" "}
            Pídele un link nuevo al vendedor.
          </Notice>
        ) : waiting ? (
          <Notice tone="wait" icon={<Loader2 className="h-5 w-5 animate-spin" />} title="Confirmando tu pago…">
            {checkout.mpStatus === "pending" || checkout.mpStatus === "in_process"
              ? "Tu pago está pendiente (por ejemplo, en OXXO). En cuanto Mercado Pago lo confirme se marcará aquí solo."
              : "Estamos revisando con Mercado Pago. Puede tardar unos segundos; no cierres esta página."}
          </Notice>
        ) : checkout.mpStatus === "rejected" ? (
          <Notice tone="bad" icon={<AlertTriangle className="h-5 w-5" />} title="El pago no pasó">
            Mercado Pago lo rechazó. Intenta con otra tarjeta o método.
          </Notice>
        ) : null}

        {/* Cartas */}
        <section className="flex flex-col gap-2 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
          <h2 className="px-1 text-xs font-bold uppercase tracking-wide text-slate-500">
            Tus cartas · {checkout.items.length}
          </h2>
          <ul className="flex flex-col gap-1.5">
            {checkout.items.map((item) => (
              <li key={item.claimId} className="flex items-center gap-3 rounded-xl bg-slate-50 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.src} alt="" className="h-[68px] w-[49px] shrink-0 rounded-md object-cover" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold text-slate-900">{item.name}</span>
                  <span className="font-mono text-[11px] text-slate-500">{item.code}</span>
                </div>
                <div className="flex shrink-0 flex-col items-end">
                  <span className="text-sm font-bold tabular-nums text-slate-900">{mxn(item.mxn)}</span>
                  {item.currency !== "MXN" ? (
                    <span className="text-[11px] tabular-nums text-slate-500">{money(item.price, item.currency)}</span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Totales */}
        <section className="flex flex-col gap-2 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
          {checkout.subtotalUsd > 0 ? (
            <>
              <Row label="Total en dólares" value={usd(checkout.subtotalUsd)} />
              <Row
                label="Tipo de cambio"
                value={`${mxn(checkout.fxRate)} por dólar`}
                hint={[SOURCE_LABEL[checkout.fxSource] ?? checkout.fxSource, checkout.fxDate ? day(checkout.fxDate) : null]
                  .filter(Boolean)
                  .join(" · ")}
              />
            </>
          ) : null}
          {checkout.feeMxn > 0 ? (
            <>
              <Row label="Cartas" value={mxn(checkout.subtotalMxn)} />
              <Row label="Comisión de pago" value={mxn(checkout.feeMxn)} />
            </>
          ) : null}
          <div className="mt-1 flex items-end justify-between gap-3 border-t border-slate-200 pt-3">
            <span className="text-sm font-bold text-slate-900">Total a pagar</span>
            <span className="text-3xl font-black tabular-nums text-slate-900">{mxn(checkout.totalMxn)}</span>
          </div>
          {canPay ? (
            <span className="flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="h-3.5 w-3.5" /> Este link vence el {dateTime(checkout.expiresAt)}
            </span>
          ) : null}
        </section>

        {/* Pagar */}
        {canPay && checkout.mercadoPago ? (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={pay}
              disabled={paying}
              className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-[#009EE3] text-base font-bold text-white shadow-sm transition hover:bg-[#008ACB] disabled:opacity-60"
            >
              {paying ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
              Pagar {mxn(checkout.totalMxn)} con Mercado Pago
            </button>
            <span className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5" /> Tarjeta, saldo de Mercado Pago u OXXO. El pago se procesa en Mercado Pago.
            </span>
          </div>
        ) : null}

        {error ? <p className="text-center text-sm font-semibold text-red-600">{error}</p> : null}

        {canPay && !checkout.mercadoPago ? (
          <p className="text-center text-sm text-slate-500">El pago con Mercado Pago no está disponible por ahora. Escríbele al vendedor.</p>
        ) : null}
      </div>
    </main>
  );
}

function Notice({
  tone,
  icon,
  title,
  children,
}: {
  tone: "ok" | "bad" | "wait";
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  const styles = {
    ok: "bg-emerald-50 text-emerald-900 ring-emerald-200",
    bad: "bg-red-50 text-red-900 ring-red-200",
    wait: "bg-sky-50 text-sky-900 ring-sky-200",
  }[tone];
  return (
    <div className={`flex gap-3 rounded-2xl p-4 ring-1 ${styles}`}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-bold">{title}</span>
        <span className="text-sm">{children}</span>
      </div>
    </div>
  );
}

function Row({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="flex flex-col">
        <span className="text-sm text-slate-600">{label}</span>
        {hint ? <span className="text-[11px] text-slate-400">{hint}</span> : null}
      </span>
      <span className="text-right text-sm font-semibold tabular-nums text-slate-900">{value}</span>
    </div>
  );
}
