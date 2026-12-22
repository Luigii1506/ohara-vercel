"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, HelpCircle, Loader2, RefreshCw, XCircle } from "lucide-react";
import type { PaymentEventOutcome, PaymentEventRow, PaymentEventSource, PaymentEventsSummary } from "@/lib/payments/events";
import { useI18n } from "@/components/i18n/I18nProvider";
import { tx as txLang, type Lang } from "@/lib/i18n/lang";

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

const SOURCE_EN: Record<PaymentEventSource, string> = {
  webhook: "Mercado Pago notice",
  return: "On returning to /pago",
  leave: "On returning to the folder",
  cron: "Automatic check",
  recheck: "Cancelled check",
};

const OUTCOME: Record<PaymentEventOutcome, { label: string; className: string }> = {
  paid: { label: "Pagado", className: "bg-oh-ok-soft text-oh-ok" },
  noted: { label: "Anotado", className: "bg-oh-gold-soft text-oh-gold-ink" },
  seen: { label: "Ya se sabía", className: "bg-oh-muted text-oh-subtle" },
  ignored: { label: "Ignorado", className: "bg-oh-muted text-oh-subtle" },
  rejected: { label: "Rechazado", className: "bg-oh-live-soft text-oh-live" },
  error: { label: "Error", className: "bg-oh-live-soft text-oh-live" },
};

const OUTCOME_EN: Record<PaymentEventOutcome, string> = {
  paid: "Paid",
  noted: "Noted",
  seen: "Already known",
  ignored: "Ignored",
  rejected: "Rejected",
  error: "Error",
};

const dateTime = (iso: string, locale = "es-MX") =>
  new Date(iso).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function ago(iso: string, lang: Lang = "es") {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return txLang(lang, "hace un momento", "just now");
  if (min < 60) return txLang(lang, `hace ${min} min`, `${min} min ago`);
  const h = Math.round(min / 60);
  if (h < 48) return txLang(lang, `hace ${h} h`, `${h} h ago`);
  return txLang(lang, `hace ${Math.round(h / 24)} días`, `${Math.round(h / 24)} days ago`);
}

const pesos = (n: number) => `$${n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Health({ data }: { data: PaymentEventsSummary }) {
  const { tx, lang, locale } = useI18n();
  const dt = (iso: string) => dateTime(iso, locale);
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
        tx("Los avisos llegan bien", "Notices are arriving fine"),
        `${tx("Último aviso de un pago", "Last payment notice")}: ${data.lastWebhookOk ? `${ago(data.lastWebhookOk, lang)} (${dt(data.lastWebhookOk)})` : "—"}.`
      );
    case "rejected":
      return box(
        "bg-oh-live-soft text-oh-live",
        <XCircle className="h-4 w-4" />,
        tx("Los avisos llegan, pero se rechazan", "Notices arrive, but are rejected"),
        tx(
          `${data.lastRejected?.detail ?? "Firma inválida"}. Último: ${data.lastRejected ? dt(data.lastRejected.at) : "—"}. Los pagos se siguen confirmando por la revisión automática.`,
          `${data.lastRejected?.detail ?? "Invalid signature"}. Last: ${data.lastRejected ? dt(data.lastRejected.at) : "—"}. Payments are still being confirmed by the automatic check.`
        )
      );
    case "wrong_topic":
      return box(
        "bg-oh-warn-soft text-oh-warn",
        <AlertTriangle className="h-4 w-4" />,
        tx("Llegan avisos, pero no de «Pagos»", "Notices arrive, but not for “Payments”"),
        tx(
          `Llegó un aviso de tipo «${data.lastIgnored?.topic ?? "?"}». En Mercado Pago → Tus integraciones → Webhooks marca el evento «Pagos».`,
          `A “${data.lastIgnored?.topic ?? "?"}” notice arrived. In Mercado Pago → Your integrations → Webhooks, check the “Payments” event.`
        )
      );
    case "missing":
      return box(
        "bg-oh-warn-soft text-oh-warn",
        <AlertTriangle className="h-4 w-4" />,
        tx("No está llegando ningún aviso", "No notices are arriving"),
        tx(
          `Hubo ${paid} pago${paid === 1 ? "" : "s"} y Mercado Pago no mandó aviso. Revisa en Mercado Pago → Webhooks que la URL lleve www: https://www.oharatcg.com/api/payments/mercadopago/webhook. Mientras, la revisión automática los confirma en máx. 2 min.`,
          `There ${paid === 1 ? "was 1 payment" : `were ${paid} payments`} and Mercado Pago sent no notice. In Mercado Pago → Webhooks, check that the URL has www: https://www.oharatcg.com/api/payments/mercadopago/webhook. Meanwhile, the automatic check confirms them within 2 min.`
        )
      );
    default:
      return box(
        "bg-oh-muted text-oh-ink",
        <HelpCircle className="h-4 w-4" />,
        tx("Todavía no hay pagos en el registro", "No payments in the log yet"),
        tx(
          "En cuanto entre el primer pago aquí se ve si llegó el aviso de Mercado Pago.",
          "As soon as the first payment comes in, you'll see here whether the Mercado Pago notice arrived."
        )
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
  const { tx, lang, locale } = useI18n();
  const legacy = isLegacyCopy(e);
  const o = legacy ? LEGACY : OUTCOME[e.outcome] ?? OUTCOME.seen;
  const oLabel =
    lang === "en"
      ? legacy
        ? "Copy (old format)"
        : OUTCOME_EN[e.outcome] ?? OUTCOME_EN.seen
      : o.label;
  return (
    <li className="flex flex-col gap-1 rounded-xl bg-oh-muted/70 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold text-oh-ink">{(lang === "en" ? SOURCE_EN[e.source] : SOURCE[e.source]) ?? e.source}</span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${o.className}`}>{oLabel}</span>
      </div>
      <div className="flex flex-wrap gap-x-2 gap-y-0.5 font-oh-mono text-[11px] tabular-nums text-oh-subtle">
        <span>{dateTime(e.at, locale)}</span>
        {e.checkoutId ? <span>{tx("cobro", "charge")} #{e.checkoutId}</span> : null}
        {e.accountLabel ? <span className="font-semibold text-oh-gold-ink">{e.accountLabel}</span> : null}
        {e.amount !== null ? <span>{pesos(e.amount)}</span> : null}
        {e.mpStatus ? <span>MP: {e.mpStatus}</span> : null}
        {e.source === "webhook" && e.topic && e.topic !== "payment" ? <span>{tx("tipo", "type")}: {e.topic.replace(/^ipn:/, "")}</span> : null}
        {e.httpStatus && e.httpStatus !== 200 && !legacy ? <span>{tx("respondimos", "we answered")} {e.httpStatus}</span> : null}
      </div>
      {legacy ? (
        <span className="text-xs text-oh-subtle">{tx("Mercado Pago manda cada aviso dos veces; esta copia no se usa (el aviso nuevo sí).", "Mercado Pago sends every notice twice; this copy isn't used (the new notice is).")}</span>
      ) : e.detail ? (
        <span className="text-xs text-oh-subtle">{e.detail}</span>
      ) : null}
    </li>
  );
}

export function PaymentLogCard() {
  const { tx } = useI18n();
  const [data, setData] = useState<PaymentEventsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/payments/events", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || tx("No pude leer el registro", "Couldn't read the log"));
      setData(json as PaymentEventsSummary);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [tx]);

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
          <span className="text-[15px] font-semibold text-oh-ink">{tx("Registro de pagos de Mercado Pago", "Mercado Pago payment log")}</span>
          <span className="text-sm text-oh-subtle">{tx("Avisos que llegan y cómo se confirmó cada pago (últimos 30 días, todas las carpetas).", "Incoming notices and how each payment was confirmed (last 30 days, all folders).")}</span>
        </span>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          aria-label={tx("Actualizar", "Refresh")}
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
              { label: tx("Por aviso", "By notice"), value: data.paidBy.webhook },
              { label: tx("Al regresar", "On return"), value: data.paidBy.return + data.paidBy.leave },
              { label: tx("Automático", "Automatic"), value: auto },
            ].map((s) => (
              <div key={s.label} className="flex flex-col rounded-xl bg-oh-muted/70 px-3 py-2">
                <span className="font-oh-mono text-lg font-semibold tabular-nums text-oh-ink">{s.value}</span>
                <span className="text-xs text-oh-subtle">{s.label}</span>
              </div>
            ))}
          </div>
          <p className="-mt-1 text-xs text-oh-subtle">{tx("Pagos confirmados según el camino que llegó primero.", "Confirmed payments by whichever path arrived first.")}</p>

          {events.length ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-[0.16em] text-oh-subtle">{tx("Movimientos", "Activity")}</span>
              <ul className="flex flex-col gap-1.5">
                {shown.map((e) => (
                  <EventRow key={e.id} e={e} />
                ))}
              </ul>
              {events.length > shown.length || showAll ? (
                <button type="button" onClick={() => setShowAll((v) => !v)} className="self-start py-2 text-sm font-semibold text-oh-ink underline underline-offset-4">
                  {showAll ? tx("Ver menos", "Show less") : tx(`Ver los ${events.length}`, `Show all ${events.length}`)}
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
