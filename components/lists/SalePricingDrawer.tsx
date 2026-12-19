"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Calculator, Loader2, Settings2, Tag, X } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { Switch } from "@/components/ui/switch";
import { PRICE_SOURCES, type ListPriceSource } from "@/lib/lists/pricing";

/**
 * Precio de venta de la carpeta (solo ADMIN). El dueño lo cambia aquí y se
 * guarda solo (lo que ve y paga la gente: lib/lists/pricing.ts). Un admin que
 * no es el dueño solo lo prueba en su pantalla.
 */
export type SalePricingStats = {
  /** Total de lo que sigue a la venta con cada precio, ya formateado. */
  totals: Record<ListPriceSource, string>;
  /** Cartas que hoy suben al mínimo. */
  floored: number;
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

const when = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

export function SalePricingDrawer({
  isOpen,
  onClose,
  listId,
  isOwner,
  priceSource,
  minPrice,
  displayCurrency,
  exchangeRate,
  exchangeRateAuto,
  blendCondition,
  blendUpdatedAt,
  stats,
  onChange,
  onBlendDone,
}: {
  isOpen: boolean;
  onClose: () => void;
  listId: number;
  isOwner: boolean;
  priceSource: ListPriceSource;
  minPrice: number | null;
  displayCurrency: string;
  exchangeRate: number | null;
  exchangeRateAuto: boolean;
  blendCondition: string | null;
  blendUpdatedAt: string | null;
  stats: SalePricingStats;
  onChange: (patch: { priceSource?: ListPriceSource; minPrice?: number | null }) => void;
  onBlendDone: () => void;
}) {
  const currency = (displayCurrency || "USD").toUpperCase();
  const [minOn, setMinOn] = useState(Boolean(minPrice));
  const [minText, setMinText] = useState(minPrice ? String(minPrice) : "");
  const [condition, setCondition] = useState<Condition>(
    blendCondition === "Lightly Played" || blendCondition === "Combined" ? blendCondition : "Near Mint"
  );
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setMinOn(Boolean(minPrice));
    setMinText(minPrice ? String(minPrice) : "");
    // Solo al abrir: mientras escribe no se le pisa el texto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Mínimo: se guarda solo 0.8 s después de escribir.
  const queueMin = (on: boolean, text: string) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const n = Number(text);
      onChange({ minPrice: on && n > 0 ? Math.round(n * 100) / 100 : null });
    }, 800);
  };

  const calculateBlend = async () => {
    setResult(null);
    setProgress({ done: 0, total: stats.withProduct });
    let offset = 0;
    let totals = { updated: 0, noSales: 0, failed: 0 };
    try {
      for (let guard = 0; guard < 500; guard++) {
        const res = await fetch(`/api/lists/${listId}/blend-prices`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ condition, offset }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) throw new Error(data?.error || "No se pudo calcular");
        totals = {
          updated: totals.updated + data.updated,
          noSales: totals.noSales + data.noSales,
          failed: totals.failed + data.failed,
        };
        setProgress({ done: data.next, total: data.total });
        offset = data.next;
        if (data.done) break;
      }
      setResult(
        `${totals.updated} con Blend · ${totals.noSales} sin ventas recientes (usan Listed Median)` +
          (totals.failed ? ` · ${totals.failed} sin respuesta de TCGplayer: vuelve a calcular` : "")
      );
      onBlendDone();
    } catch (error) {
      setResult(error instanceof Error ? error.message : "No se pudo calcular");
    } finally {
      setProgress(null);
    }
  };

  return (
    <BaseDrawer isOpen={isOpen} onClose={onClose} maxHeight="90vh" desktopModal desktopMaxWidth="520px">
      <div className="flex flex-col gap-5 px-4 pb-6 pt-2 sm:px-6">
        <div className="flex items-start justify-between gap-3">
          <span className="flex flex-col">
            <span className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Tag className="h-5 w-5 text-sky-600" /> Precio de venta
            </span>
            <span className="text-xs text-slate-500">
              {isOwner
                ? "Lo que ve y paga la gente. Se guarda solo. Las cartas con precio propio no cambian."
                : "Solo vista: no es tu carpeta, el cambio es solo en tu pantalla."}
            </span>
          </span>
          <button onClick={onClose} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Cerrar">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Fuente */}
        <div className="flex flex-col gap-2">
          {PRICE_SOURCES.map((source) => {
            const active = priceSource === source.value;
            return (
              <button
                key={source.value}
                type="button"
                onClick={() => onChange({ priceSource: source.value })}
                className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left ring-1 transition ${
                  active ? "bg-sky-600 text-white ring-sky-600" : "bg-white text-slate-800 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                <span className="flex flex-col">
                  <span className="text-sm font-semibold">{source.label}</span>
                  {source.value === "blend" ? (
                    <span className={`text-[11px] ${active ? "text-sky-100" : "text-slate-500"}`}>
                      {stats.withBlend}/{stats.withProduct} cartas con Blend · las demás usan Listed Median
                    </span>
                  ) : null}
                </span>
                <span className="flex flex-col items-end">
                  <span className={`text-[10px] uppercase tracking-wide ${active ? "text-sky-100" : "text-slate-400"}`}>
                    Total a la venta
                  </span>
                  <span className="text-sm font-bold tabular-nums">{stats.totals[source.value]}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Blend */}
        {isOwner ? (
          <div className="flex flex-col gap-2.5 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <span className="flex flex-col">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <Calculator className="h-4 w-4 text-slate-600" /> Avg + Low Blend
              </span>
              <span className="text-xs text-slate-500">
                Como el reporte: promedio de las últimas 3 ventas + el más barato de un vendedor Gold Star.
                {blendUpdatedAt ? ` Último cálculo: ${when(blendUpdatedAt)} (${blendCondition ?? "Near Mint"}).` : " Aún no se calcula."}
              </span>
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {CONDITIONS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  disabled={Boolean(progress)}
                  onClick={() => setCondition(c.value)}
                  className={`h-9 rounded-lg text-xs font-semibold ring-1 ${
                    condition === c.value ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-200"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={Boolean(progress) || stats.withProduct === 0}
              onClick={calculateBlend}
              className="flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {progress ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Calculando {progress.done}/{progress.total}…
                </>
              ) : blendUpdatedAt ? (
                "Volver a calcular Blend"
              ) : (
                "Calcular Blend"
              )}
            </button>
            {progress ? (
              <span className="text-[11px] text-slate-500">
                Pregunta a TCGplayer carta por carta (~1 s cada una). No cierres esta ventana.
              </span>
            ) : null}
            {result ? <span className="text-xs text-slate-700">{result}</span> : null}
          </div>
        ) : null}

        {/* Mínimo */}
        <div className="flex flex-col gap-2.5 rounded-xl p-3 ring-1 ring-slate-200">
          <label className="flex items-center justify-between gap-3">
            <span className="flex flex-col">
              <span className="text-sm font-semibold text-slate-900">Precio mínimo</span>
              <span className="text-xs text-slate-500">
                Lo que valga menos se vende a este precio (no cambia su Market ni su Median).
                {minPrice ? ` Hoy suben ${stats.floored} carta${stats.floored === 1 ? "" : "s"}.` : ""}
              </span>
            </span>
            <Switch
              checked={minOn}
              disabled={!isOwner}
              onCheckedChange={(checked) => {
                setMinOn(checked);
                queueMin(checked, minText);
              }}
            />
          </label>
          {minOn ? (
            <div className="flex items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                disabled={!isOwner}
                placeholder={currency === "MXN" ? "Ej. 50" : "Ej. 3"}
                value={minText}
                onChange={(e) => {
                  setMinText(e.target.value);
                  queueMin(true, e.target.value);
                }}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums outline-none focus:border-slate-400"
              />
              <span className="shrink-0 text-sm font-semibold text-slate-700">{currency}</span>
            </div>
          ) : null}
        </div>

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
      </div>
    </BaseDrawer>
  );
}
