"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Calculator, Loader2, Settings2 } from "lucide-react";
import { Badge, Button, Price, ResponsiveModal, Segmented } from "@/components/oh";
import { Switch } from "@/components/ui/switch";
import { PRICE_SOURCES, type ListPriceSource } from "@/lib/lists/pricing";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Precio de venta de la carpeta (solo ADMIN). Se elige aquí y NADA cambia hasta
 * «Aceptar» (dueño 2026-12-19); «Cancelar» lo descarta. Un admin que no es el
 * dueño solo lo prueba en su pantalla. «Calcular Blend» guarda los Blend de las
 * cartas (no cambia el precio de venta) y no deja cerrar mientras corre.
 */
export type SalePricingStats = {
  /** Total de lo que sigue a la venta con cada precio (y el mínimo que se está eligiendo), ya formateado. */
  totalsWith: (min: number | null) => Record<ListPriceSource, string>;
  /** Cuántas cartas suben a ese mínimo con esa fuente. */
  flooredWith: (source: ListPriceSource, min: number | null) => number;
  /** Cartas con Blend calculado / cartas con producto de TCGplayer. */
  withBlend: number;
  withProduct: number;
};

type Condition = "Near Mint" | "Lightly Played" | "Combined";

const CONDITIONS: { value: Condition; label: string; labelEn: string }[] = [
  { value: "Near Mint", label: "Near Mint", labelEn: "Near Mint" },
  { value: "Lightly Played", label: "Lightly Played", labelEn: "Lightly Played" },
  { value: "Combined", label: "Todas", labelEn: "All" },
];

/** Una tanda tarda ~1–15 s; si en 75 s no respondió, algo se atoró. */
const BATCH_TIMEOUT_MS = 75_000;

const when = (iso: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

export function SalePricingDrawer({
  isOpen,
  onClose,
  listId,
  isOwner,
  priceSource,
  initialSource,
  minPrice,
  displayCurrency,
  exchangeRate,
  exchangeRateAuto,
  blendCondition,
  blendUpdatedAt,
  stats,
  onApply,
  onBlendDone,
}: {
  isOpen: boolean;
  onClose: () => void;
  listId: number;
  isOwner: boolean;
  /** El precio con el que vende hoy la carpeta. */
  priceSource: ListPriceSource;
  /** Abrir ya con otra opción marcada (desde el menú), sin guardarla. */
  initialSource?: ListPriceSource | null;
  minPrice: number | null;
  displayCurrency: string;
  exchangeRate: number | null;
  exchangeRateAuto: boolean;
  blendCondition: string | null;
  blendUpdatedAt: string | null;
  stats: SalePricingStats;
  /** «Aceptar»: guarda (dueño) o cambia la vista (otro admin). Regresa false si no se pudo. */
  onApply: (next: { priceSource: ListPriceSource; minPrice: number | null }) => Promise<boolean>;
  onBlendDone: () => void;
}) {
  const { tx, lang, locale } = useI18n();
  const currency = (displayCurrency || "USD").toUpperCase();
  const [source, setSource] = useState<ListPriceSource>(priceSource);
  const [minOn, setMinOn] = useState(Boolean(minPrice));
  const [minText, setMinText] = useState(minPrice ? String(minPrice) : "");
  const [saving, setSaving] = useState(false);
  const [condition, setCondition] = useState<Condition>(
    blendCondition === "Lightly Played" || blendCondition === "Combined" ? blendCondition : "Near Mint"
  );
  // Cálculo del Blend: avance, segundos, y desde dónde reintentar si falla.
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number | null }>({ done: 0, total: null });
  const [elapsed, setElapsed] = useState(0);
  const [blendError, setBlendError] = useState<{ message: string; offset: number } | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const counts = useRef({ updated: 0, noSales: 0, failed: 0 });

  // Cada vez que se abre: lo guardado (o lo que eligió en el menú), sin cambios pendientes.
  useEffect(() => {
    if (!isOpen) return;
    setSource(initialSource ?? priceSource);
    setMinOn(Boolean(minPrice));
    setMinText(minPrice ? String(minPrice) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialSource]);

  useEffect(() => {
    if (!running) return;
    const started = Date.now();
    setElapsed(0);
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [running]);

  const draftMin = minOn && Number(minText) > 0 ? Math.round(Number(minText) * 100) / 100 : null;
  const minInvalid = minOn && !(Number(minText) > 0);
  const dirty = source !== priceSource || draftMin !== (minPrice || null);
  const totals = stats.totalsWith(draftMin);
  const floored = stats.flooredWith(source, draftMin);

  const runBlend = async (startOffset: number) => {
    setRunning(true);
    setBlendError(null);
    setResult(null);
    if (startOffset === 0) {
      counts.current = { updated: 0, noSales: 0, failed: 0 };
      setProgress({ done: 0, total: null });
    }
    let offset = startOffset;
    try {
      for (let guard = 0; guard < 500; guard++) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), BATCH_TIMEOUT_MS);
        let res: Response;
        try {
          res = await fetch(`/api/lists/${listId}/blend-prices`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ condition, offset }),
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timer);
        }
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) {
          throw new Error(data?.error || tx(`El servidor respondió ${res.status}`, `The server responded ${res.status}`));
        }
        counts.current = {
          updated: counts.current.updated + data.updated,
          noSales: counts.current.noSales + data.noSales,
          failed: counts.current.failed + data.failed,
        };
        offset = data.next;
        setProgress({ done: data.next, total: data.total });
        if (data.done) break;
      }
      const c = counts.current;
      setResult(
        tx(
          `Listo: ${c.updated} con Blend · ${c.noSales} sin ventas recientes (usan Listed Median)`,
          `Done: ${c.updated} with Blend · ${c.noSales} with no recent sales (using Listed Median)`
        ) +
          (c.failed
            ? tx(
                ` · ${c.failed} sin respuesta de TCGplayer: vuelve a calcular`,
                ` · ${c.failed} with no answer from TCGplayer: calculate again`
              )
            : "")
      );
      onBlendDone();
    } catch (error) {
      const aborted = error instanceof DOMException && error.name === "AbortError";
      setBlendError({
        message: aborted
          ? tx("TCGplayer tardó demasiado en esta tanda", "TCGplayer took too long on this batch")
          : error instanceof Error
            ? error.message
            : tx("No se pudo calcular", "Couldn't calculate"),
        offset,
      });
      // Lo que ya se calculó sí quedó guardado.
      if (offset > 0) onBlendDone();
    } finally {
      setRunning(false);
    }
  };

  const apply = async () => {
    if (minInvalid) return;
    setSaving(true);
    const ok = await onApply({ priceSource: source, minPrice: draftMin });
    setSaving(false);
    if (ok) onClose();
  };

  const busy = running || saving;
  // Mientras calcula o guarda, NADA cierra el panel (dueño 2026-12-19).
  const safeClose = () => {
    if (!busy) onClose();
  };

  // Recargar o salir de la página a mitad del cálculo lo cortaría: el navegador pregunta antes.
  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) safeClose();
      }}
      title={tx("Precio de venta", "Sale price")}
      description={
        isOwner
          ? tx(
              "Lo que ve y paga la gente. Nada cambia hasta que tocas «Aceptar». Las cartas con precio propio no cambian.",
              "What people see and pay. Nothing changes until you tap “Accept”. Cards with their own price don't change."
            )
          : tx(
              "No es tu carpeta: «Aceptar» solo cambia la vista en tu pantalla.",
              "Not your folder: “Accept” only changes the view on your screen."
            )
      }
      size="md"
      fullOnMobile
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" onClick={safeClose} disabled={busy} className="flex-1">
            {tx("Cancelar", "Cancel")}
          </Button>
          <Button onClick={() => void apply()} disabled={busy || !dirty || minInvalid} className="flex-1">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {minInvalid ? tx("Escribe el mínimo", "Enter the minimum") : dirty ? tx("Aceptar", "Accept") : tx("Sin cambios", "No changes")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5 pt-1">
        {/* Fuente */}
        <div className="flex flex-col gap-2" role="radiogroup" aria-label={tx("Precio de venta", "Sale price")}>
          {PRICE_SOURCES.map((option) => {
            const active = source === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={busy}
                onClick={() => setSource(option.value)}
                className={`oh-press flex min-h-[60px] items-center justify-between gap-3 rounded-oh-card border px-4 py-3 text-left disabled:opacity-60 ${
                  active ? "border-oh-gold bg-oh-gold-soft" : "border-oh-border bg-oh-surface hover:border-oh-ink/30"
                }`}
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-1.5 text-[15px] font-semibold text-oh-ink">
                    {option.label}
                    {priceSource === option.value ? (
                      <Badge tone="ok" className="h-5 px-2 text-[10.5px] uppercase">
                        {tx("actual", "current")}
                      </Badge>
                    ) : null}
                  </span>
                  {option.value === "blend" ? (
                    <span className="text-xs text-oh-subtle">
                      <span className="font-oh-mono tabular-nums">
                        {stats.withBlend}/{stats.withProduct}
                      </span>{" "}
                      {tx("cartas con Blend · las demás usan Listed Median", "cards with Blend · the rest use Listed Median")}
                    </span>
                  ) : null}
                </span>
                <span className="flex shrink-0 flex-col items-end">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-oh-subtle">{tx("Total a la venta", "Total for sale")}</span>
                  <Price className="text-sm">{totals[option.value]}</Price>
                </span>
              </button>
            );
          })}
        </div>

        {/* Mínimo */}
        <div className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4">
          <label className="flex items-center justify-between gap-3">
            <span className="flex flex-col gap-0.5">
              <span className="text-[15px] font-semibold text-oh-ink">{tx("Precio mínimo", "Minimum price")}</span>
              <span className="text-sm text-oh-subtle">
                {tx(
                  "Lo que valga menos se vende a este precio (no cambia su Market ni su Median).",
                  "Anything worth less sells at this price (its Market and Median don't change)."
                )}
                {draftMin
                  ? tx(
                      ` Suben ${floored} carta${floored === 1 ? "" : "s"}.`,
                      ` ${floored} card${floored === 1 ? " goes" : "s go"} up.`
                    )
                  : ""}
              </span>
            </span>
            <Switch checked={minOn} disabled={busy} onCheckedChange={setMinOn} />
          </label>
          {minOn ? (
            <div className="flex items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                disabled={busy}
                placeholder={currency === "MXN" ? tx("Ej. 50", "E.g. 50") : tx("Ej. 3", "E.g. 3")}
                value={minText}
                onChange={(e) => setMinText(e.target.value)}
                className="h-12 w-full rounded-oh-control border border-oh-border bg-oh-surface px-4 font-oh-mono text-base tabular-nums text-oh-ink outline-none placeholder:font-oh-sans placeholder:text-oh-subtle focus:border-oh-gold focus:ring-2 focus:ring-oh-gold/30"
              />
              <span className="shrink-0 font-oh-mono text-sm font-semibold text-oh-subtle">{currency}</span>
            </div>
          ) : null}
        </div>

        {/* Blend */}
        {isOwner ? (
          <div className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-muted/60 p-4">
            <span className="flex flex-col gap-0.5">
              <span className="flex items-center gap-1.5 text-[15px] font-semibold text-oh-ink">
                <Calculator className="h-4 w-4 text-oh-gold-ink" aria-hidden /> {tx("Calcular Avg + Low Blend", "Calculate Avg + Low Blend")}
              </span>
              <span className="text-sm leading-relaxed text-oh-subtle">
                {tx(
                  "Como el reporte: promedio de las últimas 3 ventas + el más barato de un vendedor Gold Star. Se guarda en cada carta; no cambia el precio de venta.",
                  "Like the report: average of the last 3 sales + the cheapest from a Gold Star seller. It's saved on each card; it doesn't change the sale price."
                )}
                {blendUpdatedAt
                  ? tx(
                      ` Último cálculo: ${when(blendUpdatedAt, locale)} (${blendCondition ?? "Near Mint"}).`,
                      ` Last calculated: ${when(blendUpdatedAt, locale)} (${blendCondition ?? "Near Mint"}).`
                    )
                  : tx(" Aún no se calcula.", " Not calculated yet.")}
              </span>
            </span>
            <Segmented<Condition>
              ariaLabel={tx("Condición", "Condition")}
              full
              value={condition}
              onChange={(value) => {
                if (!busy) setCondition(value);
              }}
              options={CONDITIONS.map((c) => ({ value: c.value, label: lang === "en" ? c.labelEn : c.label }))}
            />

            {running ? (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-sm font-semibold text-oh-ink">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    {progress.total === null ? (
                      tx("Empezando…", "Starting…")
                    ) : (
                      <span>
                        <span className="font-oh-mono tabular-nums">
                          {progress.done} {tx("de", "of")} {progress.total}
                        </span>{" "}
                        {tx("productos", "products")}
                      </span>
                    )}
                  </span>
                  <span className="font-oh-mono tabular-nums text-oh-subtle">{elapsed} s</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-oh-border">
                  <div
                    className={`h-full rounded-full bg-oh-gold transition-all ${progress.total === null ? "w-1/12 animate-pulse" : ""}`}
                    style={progress.total ? { width: `${Math.max(4, (progress.done / progress.total) * 100)}%` } : undefined}
                  />
                </div>
                <span className="text-xs text-oh-subtle">
                  {tx(
                    `${counts.current.updated} con Blend · ${counts.current.noSales} sin ventas. No cierres esta ventana.`,
                    `${counts.current.updated} with Blend · ${counts.current.noSales} with no sales. Don't close this window.`
                  )}
                </span>
              </div>
            ) : (
              <Button block disabled={busy || stats.withProduct === 0} onClick={() => void runBlend(0)}>
                {blendUpdatedAt ? tx("Volver a calcular Blend", "Recalculate Blend") : tx("Calcular Blend", "Calculate Blend")}
              </Button>
            )}

            {blendError ? (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-oh-live-soft px-3 py-2.5 text-sm text-oh-live">
                <span>
                  {blendError.message}
                  {blendError.offset > 0
                    ? tx(
                        ` (iba en ${blendError.offset}; lo calculado sí se guardó)`,
                        ` (stopped at ${blendError.offset}; what was calculated was saved)`
                      )
                    : ""}
                </span>
                <Button variant="danger" size="sm" onClick={() => void runBlend(blendError.offset)} className="shrink-0">
                  {tx("Reintentar", "Retry")}
                </Button>
              </div>
            ) : null}
            {result ? <span className="text-sm font-medium text-oh-ok">{result}</span> : null}
          </div>
        ) : null}

        {/* Moneda */}
        <div className="flex items-center justify-between gap-3 text-sm text-oh-subtle">
          <span>
            {currency === "MXN" && exchangeRate
              ? tx(
                  `Pesos · 1 USD = $${exchangeRate.toFixed(2)} MXN ${exchangeRateAuto ? "(automático, del día)" : "(fijo)"}`,
                  `Pesos · 1 USD = $${exchangeRate.toFixed(2)} MXN ${exchangeRateAuto ? "(automatic, today's)" : "(fixed)"}`
                )
              : tx("Dólares (USD)", "Dollars (USD)")}
          </span>
          {isOwner ? (
            <Link
              href={`/lists/${listId}/edit`}
              className="oh-press flex h-10 items-center gap-1.5 rounded-oh-control px-3 font-semibold text-oh-ink hover:bg-oh-muted"
            >
              <Settings2 className="h-4 w-4" aria-hidden /> {tx("Moneda", "Currency")}
            </Link>
          ) : null}
        </div>
      </div>
    </ResponsiveModal>
  );
}
