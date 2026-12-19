"use client";

import { useEffect, useState } from "react";
import { CreditCard, DollarSign, Loader2, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PRICE_SOURCES, type ListPriceSource } from "@/lib/lists/pricing";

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
export function pricingError(value: ListPricingValue): string | null {
  if (value.displayCurrency !== "USD" && !value.exchangeRateAuto && !(Number(value.exchangeRate) > 0)) {
    return "Ingresa un tipo de cambio válido";
  }
  if (value.minPriceOn && !(Number(value.minPrice) > 0)) return "Escribe el precio mínimo (o apágalo)";
  return null;
}

const HINT: Record<ListPriceSource, string> = {
  median: "Listed Median de TCGplayer (el de siempre).",
  market: "Market Price de TCGplayer.",
  blend: "Promedio de las últimas ventas + el más barato de un vendedor Gold Star (como el reporte). Se calcula en la carpeta con «Calcular Blend»; mientras, usa Listed Median.",
};

export function ListPricingFields({
  value,
  onChange,
}: {
  value: ListPricingValue;
  onChange: (next: ListPricingValue) => void;
}) {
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
    <div className="space-y-5">
      {/* Moneda */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-emerald-600" />
          <h3 className="font-medium text-gray-900">Moneda de precios</h3>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {(["USD", "MXN"] as const).map((cur) => (
            <Button
              key={cur}
              type="button"
              variant={value.displayCurrency === cur ? "default" : "outline"}
              onClick={() => set({ displayCurrency: cur })}
              className={`h-12 ${
                value.displayCurrency === cur ? "bg-emerald-600 text-white hover:bg-emerald-700" : "text-gray-700 hover:bg-gray-50"
              }`}
            >
              {cur === "USD" ? "Dólares (USD)" : "Pesos (MXN)"}
            </Button>
          ))}
        </div>

        {value.displayCurrency === "MXN" ? (
          <div className="flex flex-col gap-3 rounded-lg border border-gray-200 p-3">
            <label className="flex items-center justify-between gap-3">
              <span className="flex flex-col">
                <span className="text-sm font-medium text-gray-900">Tipo de cambio automático</span>
                <span className="text-xs text-gray-500">
                  {loadingRate
                    ? "Buscando el de hoy…"
                    : today
                      ? `Hoy: 1 USD = $${today.rate.toFixed(4)} MXN. Se actualiza solo cada día.`
                      : "El del día (se actualiza solo)."}
                </span>
              </span>
              <Switch checked={value.exchangeRateAuto} onCheckedChange={(checked) => set({ exchangeRateAuto: checked })} />
            </label>
            {value.exchangeRateAuto ? null : (
              <div className="flex flex-col gap-1">
                <Label className="text-sm font-medium text-gray-700">Tipo de cambio (1 USD = ? MXN)</Label>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    placeholder="Ej. 18.50"
                    value={value.exchangeRate}
                    onChange={(e) => set({ exchangeRate: e.target.value })}
                  />
                  {today ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="shrink-0 text-xs"
                      onClick={() => set({ exchangeRate: today.rate.toFixed(2) })}
                    >
                      Usar el de hoy
                    </Button>
                  ) : loadingRate ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin self-center text-gray-400" />
                  ) : null}
                </div>
                <span className="text-xs text-gray-500">
                  Los precios (en USD) se muestran y se cobran en pesos con este tipo de cambio.
                </span>
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* Precio de venta */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Tag className="h-4 w-4 text-sky-600" />
          <h3 className="font-medium text-gray-900">Precio de venta</h3>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {PRICE_SOURCES.map((source) => (
            <Button
              key={source.value}
              type="button"
              variant={value.priceSource === source.value ? "default" : "outline"}
              onClick={() => set({ priceSource: source.value })}
              className={`h-auto min-h-12 whitespace-normal px-2 py-2 text-xs leading-tight sm:text-sm ${
                value.priceSource === source.value ? "bg-sky-600 text-white hover:bg-sky-700" : "text-gray-700 hover:bg-gray-50"
              }`}
            >
              {source.label}
            </Button>
          ))}
        </div>
        <p className="text-xs text-gray-500">
          {HINT[value.priceSource]} Las cartas con precio propio se quedan con el suyo.
        </p>

        <div className="flex flex-col gap-3 rounded-lg border border-gray-200 p-3">
          <label className="flex items-center justify-between gap-3">
            <span className="flex flex-col">
              <span className="text-sm font-medium text-gray-900">Precio mínimo</span>
              <span className="text-xs text-gray-500">
                Las cartas que valgan menos se venden a este precio. No cambia su Market ni su Median.
              </span>
            </span>
            <Switch checked={value.minPriceOn} onCheckedChange={(checked) => set({ minPriceOn: checked })} />
          </label>
          {value.minPriceOn ? (
            <div className="flex items-center gap-2">
              <Input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder={value.displayCurrency === "MXN" ? "Ej. 50" : "Ej. 3"}
                value={value.minPrice}
                onChange={(e) => set({ minPrice: e.target.value })}
              />
              <span className="shrink-0 text-sm font-semibold text-gray-700">{currencyLabel}</span>
            </div>
          ) : null}
        </div>
      </div>

      {/* Cuenta de Mercado Pago */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-[#009EE3]" />
          <h3 className="font-medium text-gray-900">Cuenta de Mercado Pago</h3>
        </div>
        {accounts === null ? (
          <p className="text-xs text-gray-500">Cargando cuentas…</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {accounts
                .filter((account) => account.ready || account.value === value.mpAccount)
                .map((account) => {
                  const active = (value.mpAccount ?? null) === account.value;
                  return (
                    <Button
                      key={account.key}
                      type="button"
                      variant={active ? "default" : "outline"}
                      disabled={!account.ready}
                      onClick={() => set({ mpAccount: account.value })}
                      className={`h-auto min-h-12 flex-col items-start gap-0.5 whitespace-normal px-3 py-2 text-left ${
                        active ? "bg-[#009EE3] text-white hover:bg-[#0089c7]" : "text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      <span className="text-sm font-semibold">{account.label}</span>
                      <span className={`text-[11px] font-normal ${active ? "text-sky-100" : "text-gray-500"}`}>
                        {!account.ready
                          ? "Sin token en Vercel"
                          : account.webhookSecret
                            ? account.value
                              ? `Cuenta ${account.key}`
                              : "Principal"
                            : "Falta la clave del webhook"}
                      </span>
                    </Button>
                  );
                })}
            </div>
            <p className="text-xs text-gray-500">
              El dinero de las ventas de esta carpeta llega a esta cuenta. Los cobros que ya se crearon se quedan
              con la cuenta con la que se hicieron.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
