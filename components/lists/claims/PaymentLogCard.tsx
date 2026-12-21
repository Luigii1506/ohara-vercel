"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, HelpCircle, Loader2, RefreshCw, XCircle } from "lucide-react";
import type { PaymentEventOutcome, PaymentEventRow, PaymentEventSource, PaymentEventsSummary } from "@/lib/payments/events";

/**
 * Registro de dinero de Mercado Pago en «Ventas» → Ajustes: ¿llegan los avisos?,
 * ¿por dónde se confirmó cada pago? y los últimos movimientos. Solo lectura.
 */

const SOURCE: Record<PaymentEventSource, string> = {
  webhook: "Aviso de Mercado Pago",
  return: "Al regresar a /pago",
  leave: "Al volver a la carpeta",
  cron: "Revisión automática",
  recheck: "Revisión de cancelados",
};

const OUTCOME: Record<PaymentEventOutcome, { label: string; className: string }> = {
  paid: { label: "Pagado", className: "bg-oh-ok-soft text-oh-ok" },
  noted: { label: "Anotado", className: "bg-oh-gold-soft text-oh-gold-ink" },
  seen: { label: "Ya se sabía", className: "bg-oh-muted text-oh-subtle" },
  ignored: { label: "Ignorado", className: "bg-oh-muted text-oh-subtle" },
  rejected: { label: "Rechazado", className: "bg-oh-live-soft text-oh-live" },
  error: { label: "Error", className: "bg-oh-live-soft text-oh-live" },
};

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function ago(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} días`;
}

const pesos = (n: number) => `$${n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Health({ data }: { data: PaymentEventsSummary }) {
  const paid = Object.values(data.paidBy).reduce((a, b) => a + b, 0);
  const box = (tone: string, icon: React.ReactNode, title: string, text: string) => (
    <div className={`flex gap-2.5 rounded-oh-card p-3.5 ${tone}`}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-sm text-oh-ink">{text}</span>
      </span>
    </div>
  );
  switch (data.health) {
    case "ok":
      return box(
        "bg-oh-ok-soft text-oh-ok",
        <CheckCircle2 className="h-4 w-4" />,
        "Los avisos llegan bien",
        `Último aviso de un pago: ${data.lastWebhookOk ? `${ago(data.lastWebhookOk)} (${dateTime(data.lastWebhookOk)})` : "—"}.`
      );
    case "rejected":
      return box(
        "bg-oh-live-soft text-oh-live",
        <XCircle className="h-4 w-4" />,
        "Los avisos llegan, pero se rechazan",
        `${data.lastRejected?.detail ?? "Firma inválida"}. Último: ${data.lastRejected ? dateTime(data.lastRejected.at) : "—"}. Los pagos se siguen confirmando por la revisión automática.`
      );
    case "wrong_topic":
      return box(
        "bg-oh-warn-soft text-oh-warn",
        <AlertTriangle className="h-4 w-4" />,
        "Llegan avisos, pero no de «Pagos»",
        `Llegó un aviso de tipo «${data.lastIgnored?.topic ?? "?"}». En Mercado Pago → Tus integraciones → Webhooks marca el evento «Pagos».`
      );
    case "missing":
      return box(
        "bg-oh-warn-soft text-oh-warn",
        <AlertTriangle className="h-4 w-4" />,
        "No está llegando ningún aviso",
        `Hubo ${paid} pago${paid === 1 ? "" : "s"} y Mercado Pago no mandó aviso. Revisa en Mercado Pago → Webhooks que la URL lleve www: https://www.oharatcg.com/api/payments/mercadopago/webhook. Mientras, la revisión automática los confirma en máx. 2 min.`
      );
    default:
      return box(
        "bg-oh-muted text-oh-ink",
        <HelpCircle className="h-4 w-4" />,
        "Todavía no hay pagos en el registro",
        "En cuanto entre el primer pago aquí se ve si llegó el aviso de Mercado Pago."
      );
  }
}

/**
 * Copia del aviso en el formato viejo de Mercado Pago (IPN, `?topic=…&id=…`): llega junto a cada aviso nuevo y se firma
 * distinto. Antes se rechazaba (401, «la firma no coincide») y parecía que la clave estaba mal; no lo está.
 */
const isLegacyCopy = (e: PaymentEventRow) =>
  e.source === "webhook" && ((e.topic ?? "").startsWith("ipn:") || (e.outcome === "rejected" && !e.action));

const LEGACY = { label: "Copia (formato viejo)", className: "bg-oh-muted text-oh-subtle" };

function EventRow({ e }: { e: PaymentEventRow }) {
  const legacy = isLegacyCopy(e);
  const o = legacy ? LEGACY : OUTCOME[e.outcome] ?? OUTCOME.seen;
  return (
    <li className="flex flex-col gap-1 rounded-xl bg-oh-muted/70 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold text-oh-ink">{SOURCE[e.source] ?? e.source}</span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${o.className}`}>{o.label}</span>
      </div>
      <div className="flex flex-wrap gap-x-2 gap-y-0.5 font-oh-mono text-[11px] tabular-nums text-oh-subtle">
        <span>{dateTime(e.at)}</span>
        {e.checkoutId ? <span>cobro #{e.checkoutId}</span> : null}
        {e.accountLabel ? <span className="font-semibold text-oh-gold-ink">{e.accountLabel}</span> : null}
        {e.amount !== null ? <span>{pesos(e.amount)}</span> : null}
        {e.mpStatus ? <span>MP: {e.mpStatus}</span> : null}
        {e.source === "webhook" && e.topic && e.topic !== "payment" ? <span>tipo: {e.topic.replace(/^ipn:/, "")}</span> : null}
        {e.httpStatus && e.httpStatus !== 200 && !legacy ? <span>respondimos {e.httpStatus}</span> : null}
      </div>
      {legacy ? (
        <span className="text-xs text-oh-subtle">Mercado Pago manda cada aviso dos veces; esta copia no se usa (el aviso nuevo sí).</span>
      ) : e.detail ? (
        <span className="text-xs text-oh-subtle">{e.detail}</span>
      ) : null}
    </li>
  );
}

export function PaymentLogCard() {
  const [data, setData] = useState<PaymentEventsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/payments/events", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "No pude leer el registro");
      setData(json as PaymentEventsSummary);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const events = data?.events ?? [];
  const shown = showAll ? events : events.slice(0, 8);
  const auto = data ? data.paidBy.cron + data.paidBy.recheck : 0;

  return (
    <div className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-3.5">
      <div className="flex items-start justify-between gap-3">
        <span className="flex flex-col gap-0.5">
          <span className="text-[15px] font-semibold text-oh-ink">Registro de pagos de Mercado Pago</span>
          <span className="text-sm text-oh-subtle">Avisos que llegan y cómo se confirmó cada pago (últimos 30 días, todas las carpetas).</span>
        </span>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          aria-label="Actualizar"
          className="oh-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-oh-subtle hover:bg-oh-muted hover:text-oh-ink disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
        </button>
      </div>

      {error ? <p className="text-sm font-semibold text-oh-live">{error}</p> : null}
      {!data && !error ? <Loader2 className="h-4 w-4 animate-spin self-center text-oh-subtle" /> : null}

      {data ? (
        <>
          <Health data={data} />

          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Por aviso", value: data.paidBy.webhook },
              { label: "Al regresar", value: data.paidBy.return + data.paidBy.leave },
              { label: "Automático", value: auto },
            ].map((s) => (
              <div key={s.label} className="flex flex-col rounded-xl bg-oh-muted/70 px-3 py-2">
                <span className="font-oh-mono text-lg font-semibold tabular-nums text-oh-ink">{s.value}</span>
                <span className="text-xs text-oh-subtle">{s.label}</span>
              </div>
            ))}
          </div>
          <p className="-mt-1 text-xs text-oh-subtle">Pagos confirmados según el camino que llegó primero.</p>

          {events.length ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-[0.16em] text-oh-subtle">Movimientos</span>
              <ul className="flex flex-col gap-1.5">
                {shown.map((e) => (
                  <EventRow key={e.id} e={e} />
                ))}
              </ul>
              {events.length > shown.length || showAll ? (
                <button type="button" onClick={() => setShowAll((v) => !v)} className="self-start py-2 text-sm font-semibold text-oh-ink underline underline-offset-4">
                  {showAll ? "Ver menos" : `Ver los ${events.length}`}
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
