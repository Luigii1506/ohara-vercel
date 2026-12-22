"use client";

import React, { useEffect, useState } from "react";
import { Check, CreditCard, DollarSign, Loader2, Tag } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button, Segmented, Skeleton } from "@/components/oh";
import { PRICE_SOURCES, type ListPriceSource } from "@/lib/lists/pricing";
import { useI18n } from "@/components/i18n/I18nProvider";
import { tx as txLang, type Lang } from "@/lib/i18n/lang";

/**
 * Moneda y precio de venta de la carpeta (solo ADMIN), igual en crear y editar.
 * Lo que guarda lo lee lib/lists/pricing.ts (carpeta, carrito y cobro).
 */
export type ListPricingValue = {
  displayCurrency: "USD" | "MXN";
  exchangeRate: string;
  exchangeRateAuto: boolean;
  priceSource: ListPriceSource;
  minPriceOn: boolean;
  minPrice: string;
  /** Cuenta de Mercado Pago que recibe el dinero (null = la principal). */
  mpAccount: string | null;
};

export const DEFAULT_LIST_PRICING: ListPricingValue = {
  displayCurrency: "USD",
  exchangeRate: "",
  exchangeRateAuto: false,
  priceSource: "median",
  minPriceOn: false,
  minPrice: "",
  mpAccount: null,
};

/** Lo que va al body de POST/PUT /api/lists. */
export function pricingPayload(value: ListPricingValue) {
  return {
    displayCurrency: value.displayCurrency,
    exchangeRate: value.exchangeRate,
    exchangeRateAuto: value.displayCurrency === "MXN" && value.exchangeRateAuto,
    priceSource: value.priceSource,
    minPrice: value.minPriceOn && Number(value.minPrice) > 0 ? Number(value.minPrice) : null,
    mpAccount: value.mpAccount,
  };
}

/** Error que impide guardar (null = bien). */
export function pricingError(value: ListPricingValue, lang: Lang = "es"): string | null {
  if (value.displayCurrency !== "USD" && !value.exchangeRateAuto && !(Number(value.exchangeRate) > 0)) {
    return txLang(lang, "Ingresa un tipo de cambio válido", "Enter a valid exchange rate");
  }
  if (value.minPriceOn && !(Number(value.minPrice) > 0))
    return txLang(lang, "Escribe el precio mínimo (o apágalo)", "Enter the minimum price (or turn it off)");
  return null;
}

const HINT: Record<ListPriceSource, string> = {
  median: "Listed Median de TCGplayer (el de siempre).",
  market: "Market Price de TCGplayer.",
  blend: "Promedio de las últimas ventas + el más barato de un vendedor Gold Star (como el reporte). Se calcula en la carpeta con «Calcular Blend»; mientras, usa Listed Median.",
};

const HINT_EN: Record<ListPriceSource, string> = {
  median: "TCGplayer Listed Median (the usual one).",
  market: "TCGplayer Market Price.",
  blend: "Average of recent sales + the cheapest from a Gold Star seller (like the report). It's calculated in the folder with “Calculate Blend”; until then, Listed Median is used.",
};

export function ListPricingFields({
  value,
  onChange,
}: {
  value: ListPricingValue;
  onChange: (next: ListPricingValue) => void;
}) {
  const { tx, lang } = useI18n();
  const set = (patch: Partial<ListPricingValue>) => onChange({ ...value, ...patch });
  const [today, setToday] = useState<{ rate: number; source: string; date: string | null } | null>(null);
  const [loadingRate, setLoadingRate] = useState(false);
  const [accounts, setAccounts] = useState<
    { key: string; value: string | null; label: string; ready: boolean; webhookSecret: boolean }[] | null
  >(null);

  // Cuentas de Mercado Pago configuradas en Vercel (solo nombres, nunca tokens).
  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/mercadopago/accounts")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.accounts)) setAccounts(data.accounts);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, []);

  // Tipo de cambio del día (para «Automático» y como sugerencia).
  useEffect(() => {
    if (value.displayCurrency !== "MXN" || today) return;
    let cancelled = false;
    setLoadingRate(true);
    fetch("/api/admin/fx/usd-mxn")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.rate) setToday(data);
      })
      .catch(() => null)
      .finally(() => !cancelled && setLoadingRate(false));
    return () => {
      cancelled = true;
    };
  }, [value.displayCurrency, today]);

  const currencyLabel = value.displayCurrency === "MXN" ? "MXN" : "USD";

  return (
    <div className="space-y-6 font-oh-sans">
      {/* Moneda */}
      <section className="space-y-3">
        <SectionTitle icon={DollarSign}>{tx("Moneda de precios", "Price currency")}</SectionTitle>
        <Segmented
          full
          ariaLabel={tx("Moneda de precios", "Price currency")}
          value={value.displayCurrency}
          onChange={(cur) => set({ displayCurrency: cur })}
          options={[
            { value: "USD", label: tx("Dólares (USD)", "Dollars (USD)") },
            { value: "MXN", label: tx("Pesos (MXN)", "Pesos (MXN)") },
          ]}
        />

        {value.displayCurrency === "MXN" ? (
          <div className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4">
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
              <span className="flex min-w-0 flex-col">
                <span className="text-sm font-semibold text-oh-ink">{tx("Tipo de cambio automático", "Automatic exchange rate")}</span>
                <span className="text-xs text-oh-subtle">
                  {loadingRate
                    ? tx("Buscando el de hoy…", "Getting today's rate…")
                    : today
                      ? tx(
                          `Hoy: 1 USD = $${today.rate.toFixed(4)} MXN. Se actualiza solo cada día.`,
                          `Today: 1 USD = $${today.rate.toFixed(4)} MXN. Updates automatically every day.`
                        )
                      : tx("El del día (se actualiza solo).", "Today's rate (updates automatically).")}
                </span>
              </span>
              <Switch
                className={SWITCH}
                checked={value.exchangeRateAuto}
                onCheckedChange={(checked) => set({ exchangeRateAuto: checked })}
              />
            </label>
            {value.exchangeRateAuto ? null : (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="list-fx-rate" className="text-sm font-medium text-oh-ink">
                  {tx("Tipo de cambio (1 USD = ? MXN)", "Exchange rate (1 USD = ? MXN)")}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="list-fx-rate"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    placeholder={tx("Ej. 18.50", "E.g. 18.50")}
                    value={value.exchangeRate}
                    onChange={(e) => set({ exchangeRate: e.target.value })}
                    className={INPUT}
                  />
                  {today ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-11 shrink-0"
                      onClick={() => set({ exchangeRate: today.rate.toFixed(2) })}
                    >
                      {tx("Usar el de hoy", "Use today's")}
                    </Button>
                  ) : loadingRate ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-oh-faint" />
                  ) : null}
                </div>
                <span className="text-xs text-oh-subtle">
                  {tx(
                    "Los precios (en USD) se muestran y se cobran en pesos con este tipo de cambio.",
                    "Prices (in USD) are shown and charged in pesos at this exchange rate."
                  )}
                </span>
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* Precio de venta */}
      <section className="space-y-3">
        <SectionTitle icon={Tag}>{tx("Precio de venta", "Sale price")}</SectionTitle>
        <div className="grid grid-cols-3 gap-2">
          {PRICE_SOURCES.map((source) => {
            const active = value.priceSource === source.value;
            return (
              <button
                key={source.value}
                type="button"
                aria-pressed={active}
                onClick={() => set({ priceSource: source.value })}
                className={`oh-press min-h-12 rounded-oh-card border px-2 py-2 text-xs font-semibold leading-tight transition-colors sm:text-sm ${
                  active
                    ? "border-oh-gold bg-oh-gold-soft text-oh-gold-ink"
                    : "border-oh-border bg-oh-surface text-oh-ink hover:bg-oh-muted"
                }`}
              >
                {source.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-oh-subtle">
          {lang === "en" ? HINT_EN[value.priceSource] : HINT[value.priceSource]}{" "}
          {tx("Las cartas con precio propio se quedan con el suyo.", "Cards with their own price keep it.")}
        </p>

        <div className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4">
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-semibold text-oh-ink">{tx("Precio mínimo", "Minimum price")}</span>
              <span className="text-xs text-oh-subtle">
                {tx(
                  "Las cartas que valgan menos se venden a este precio. No cambia su Market ni su Median.",
                  "Cards worth less sell at this price. Their Market and Median don't change."
                )}
              </span>
            </span>
            <Switch
              className={SWITCH}
              checked={value.minPriceOn}
              onCheckedChange={(checked) => set({ minPriceOn: checked })}
            />
          </label>
          {value.minPriceOn ? (
            <div className="flex items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                aria-label={tx("Precio mínimo", "Minimum price")}
                placeholder={value.displayCurrency === "MXN" ? tx("Ej. 50", "E.g. 50") : tx("Ej. 3", "E.g. 3")}
                value={value.minPrice}
                onChange={(e) => set({ minPrice: e.target.value })}
                className={INPUT}
              />
              <span className="shrink-0 font-oh-mono text-sm font-semibold text-oh-subtle">{currencyLabel}</span>
            </div>
          ) : null}
        </div>
      </section>

      {/* Cuenta de Mercado Pago */}
      <section className="space-y-3">
        <SectionTitle icon={CreditCard}>{tx("Cuenta de Mercado Pago", "Mercado Pago account")}</SectionTitle>
        {accounts === null ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Skeleton className="h-14 rounded-oh-card" />
            <Skeleton className="hidden h-14 rounded-oh-card sm:block" />
            <span className="sr-only">{tx("Cargando cuentas…", "Loading accounts…")}</span>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {accounts
                .filter((account) => account.ready || account.value === value.mpAccount)
                .map((account) => {
                  const active = (value.mpAccount ?? null) === account.value;
                  return (
                    <button
                      key={account.key}
                      type="button"
                      aria-pressed={active}
                      disabled={!account.ready}
                      onClick={() => set({ mpAccount: account.value })}
                      className={`oh-press flex min-h-14 items-center justify-between gap-3 rounded-oh-card border px-4 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                        active
                          ? "border-oh-gold bg-oh-gold-soft"
                          : "border-oh-border bg-oh-surface hover:bg-oh-muted"
                      }`}
                    >
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className={`truncate text-sm font-semibold ${active ? "text-oh-gold-ink" : "text-oh-ink"}`}>
                          {account.label}
                        </span>
                        <span
                          className={`text-[11px] ${
                            !account.ready || !account.webhookSecret ? "text-oh-warn" : "text-oh-subtle"
                          }`}
                        >
                          {!account.ready
                            ? tx("Sin token en Vercel", "No token in Vercel")
                            : account.webhookSecret
                              ? account.value
                                ? tx(`Cuenta ${account.key}`, `Account ${account.key}`)
                                : tx("Principal", "Main")
                              : tx("Falta la clave del webhook", "Webhook secret missing")}
                        </span>
                      </span>
                      {active ? <Check className="h-4 w-4 shrink-0 text-oh-gold-ink" aria-hidden /> : null}
                    </button>
                  );
                })}
            </div>
            <p className="text-xs text-oh-subtle">
              {tx(
                "El dinero de las ventas de esta carpeta llega a esta cuenta. Los cobros que ya se crearon se quedan con la cuenta con la que se hicieron.",
                "Money from this folder's sales goes to this account. Charges already created stay with the account they were made with."
              )}
            </p>
          </>
        )}
      </section>
    </div>
  );
}

const INPUT =
  "h-11 w-full min-w-0 rounded-oh-control border border-oh-border bg-oh-surface px-4 font-oh-mono text-base tabular-nums text-oh-ink placeholder:text-oh-faint focus:border-oh-gold focus:outline-none focus:ring-2 focus:ring-oh-gold/30";

const SWITCH = "data-[state=checked]:bg-oh-primary data-[state=unchecked]:bg-oh-muted";

function SectionTitle({ icon: Icon, children }: { icon: typeof Tag; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-oh-gold-soft text-oh-gold-ink">
        <Icon className="h-3.5 w-3.5" aria-hidden />
      </span>
      <h3 className="text-sm font-semibold text-oh-ink">{children}</h3>
    </div>
  );
}
