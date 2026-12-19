"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Calculator, Loader2, Settings2, Tag, X } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { Switch } from "@/components/ui/switch";
import { PRICE_SOURCES, type ListPriceSource } from "@/lib/lists/pricing";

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

const CONDITIONS: { value: Condition; label: string }[] = [
  { value: "Near Mint", label: "Near Mint" },
  { value: "Lightly Played", label: "Lightly Played" },
  { value: "Combined", label: "Todas" },
];

/** Una tanda tarda ~1–15 s; si en 75 s no respondió, algo se atoró. */
const BATCH_TIMEOUT_MS = 75_000;

const when = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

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
          throw new Error(data?.error || `El servidor respondió ${res.status}`);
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
        `Listo: ${c.updated} con Blend · ${c.noSales} sin ventas recientes (usan Listed Median)` +
          (c.failed ? ` · ${c.failed} sin respuesta de TCGplayer: vuelve a calcular` : "")
      );
      onBlendDone();
    } catch (error) {
      const aborted = error instanceof DOMException && error.name === "AbortError";
      setBlendError({
        message: aborted ? "TCGplayer tardó demasiado en esta tanda" : error instanceof Error ? error.message : "No se pudo calcular",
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
    <BaseDrawer
      isOpen={isOpen}
      onClose={safeClose}
      preventClose={busy}
      maxHeight="90vh"
      desktopModal
      desktopMaxWidth="max-w-lg"
    >
      <div className="flex flex-col gap-5 px-4 pb-4 pt-2 sm:px-6">
        <div className="flex items-start justify-between gap-3">
          <span className="flex flex-col">
            <span className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Tag className="h-5 w-5 text-sky-600" /> Precio de venta
            </span>
            <span className="text-xs text-slate-500">
              {isOwner
                ? "Lo que ve y paga la gente. Nada cambia hasta que tocas «Aceptar». Las cartas con precio propio no cambian."
                : "No es tu carpeta: «Aceptar» solo cambia la vista en tu pantalla."}
            </span>
          </span>
          <button
            onClick={safeClose}
            disabled={busy}
            className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Fuente */}
        <div className="flex flex-col gap-2">
          {PRICE_SOURCES.map((option) => {
            const active = source === option.value;
            return (
              <button
                key={option.value}
                type="button"
                disabled={busy}
                onClick={() => setSource(option.value)}
                className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left ring-1 transition disabled:opacity-60 ${
                  active ? "bg-sky-600 text-white ring-sky-600" : "bg-white text-slate-800 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                <span className="flex flex-col">
                  <span className="text-sm font-semibold">
                    {option.label}
                    {priceSource === option.value ? (
                      <span className={`ml-1.5 text-[10px] font-semibold uppercase ${active ? "text-sky-100" : "text-emerald-600"}`}>
                        · actual
                      </span>
                    ) : null}
                  </span>
                  {option.value === "blend" ? (
                    <span className={`text-[11px] ${active ? "text-sky-100" : "text-slate-500"}`}>
                      {stats.withBlend}/{stats.withProduct} cartas con Blend · las demás usan Listed Median
                    </span>
                  ) : null}
                </span>
                <span className="flex flex-col items-end">
                  <span className={`text-[10px] uppercase tracking-wide ${active ? "text-sky-100" : "text-slate-400"}`}>
                    Total a la venta
                  </span>
                  <span className="text-sm font-bold tabular-nums">{totals[option.value]}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Mínimo */}
        <div className="flex flex-col gap-2.5 rounded-xl p-3 ring-1 ring-slate-200">
          <label className="flex items-center justify-between gap-3">
            <span className="flex flex-col">
              <span className="text-sm font-semibold text-slate-900">Precio mínimo</span>
              <span className="text-xs text-slate-500">
                Lo que valga menos se vende a este precio (no cambia su Market ni su Median).
                {draftMin ? ` Suben ${floored} carta${floored === 1 ? "" : "s"}.` : ""}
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
                placeholder={currency === "MXN" ? "Ej. 50" : "Ej. 3"}
                value={minText}
                onChange={(e) => setMinText(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums outline-none focus:border-slate-400"
              />
              <span className="shrink-0 text-sm font-semibold text-slate-700">{currency}</span>
            </div>
          ) : null}
        </div>

        {/* Blend */}
        {isOwner ? (
          <div className="flex flex-col gap-2.5 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <span className="flex flex-col">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <Calculator className="h-4 w-4 text-slate-600" /> Calcular Avg + Low Blend
              </span>
              <span className="text-xs text-slate-500">
                Como el reporte: promedio de las últimas 3 ventas + el más barato de un vendedor Gold Star. Se guarda
                en cada carta; no cambia el precio de venta.
                {blendUpdatedAt ? ` Último cálculo: ${when(blendUpdatedAt)} (${blendCondition ?? "Near Mint"}).` : " Aún no se calcula."}
              </span>
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {CONDITIONS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  disabled={busy}
                  onClick={() => setCondition(c.value)}
                  className={`h-9 rounded-lg text-xs font-semibold ring-1 disabled:opacity-60 ${
                    condition === c.value ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-200"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {running ? (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {progress.total === null
                      ? "Empezando…"
                      : `${progress.done} de ${progress.total} productos`}
                  </span>
                  <span className="tabular-nums text-slate-500">{elapsed} s</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full bg-slate-900 transition-all ${progress.total === null ? "w-1/12 animate-pulse" : ""}`}
                    style={progress.total ? { width: `${Math.max(4, (progress.done / progress.total) * 100)}%` } : undefined}
                  />
                </div>
                <span className="text-[11px] text-slate-500">
                  {counts.current.updated} con Blend · {counts.current.noSales} sin ventas. No cierres esta ventana.
                </span>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy || stats.withProduct === 0}
                onClick={() => void runBlend(0)}
                className="flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {blendUpdatedAt ? "Volver a calcular Blend" : "Calcular Blend"}
              </button>
            )}

            {blendError ? (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-rose-50 px-2.5 py-2 text-xs text-rose-800 ring-1 ring-rose-200">
                <span>
                  {blendError.message}
                  {blendError.offset > 0 ? ` (iba en ${blendError.offset}; lo calculado sí se guardó)` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => void runBlend(blendError.offset)}
                  className="shrink-0 rounded-md bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-700"
                >
                  Reintentar
                </button>
              </div>
            ) : null}
            {result ? <span className="text-xs font-medium text-emerald-700">{result}</span> : null}
          </div>
        ) : null}

        {/* Moneda */}
        <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
          <span>
            {currency === "MXN" && exchangeRate
              ? `Pesos · 1 USD = $${exchangeRate.toFixed(2)} MXN ${exchangeRateAuto ? "(automático, del día)" : "(fijo)"}`
              : "Dólares (USD)"}
          </span>
          {isOwner ? (
            <Link href={`/lists/${listId}/edit`} className="flex items-center gap-1 font-semibold text-sky-700 hover:underline">
              <Settings2 className="h-3.5 w-3.5" /> Moneda
            </Link>
          ) : null}
        </div>

        {/* Aceptar / Cancelar */}
        <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-slate-100 bg-white px-4 pt-3 sm:-mx-6 sm:px-6">
          <button
            type="button"
            onClick={safeClose}
            disabled={busy}
            className="h-11 flex-1 rounded-lg bg-white text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void apply()}
            disabled={busy || !dirty || minInvalid}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-sky-600 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {minInvalid ? "Escribe el mínimo" : dirty ? "Aceptar" : "Sin cambios"}
          </button>
        </div>
      </div>
    </BaseDrawer>
  );
}
