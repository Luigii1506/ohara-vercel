"use client";

import { CreditCard } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import type { CheckoutSettings } from "@/lib/lists/checkoutTypes";
import type { ListClaimsApi } from "./useListClaims";
import { useI18n } from "@/components/i18n/I18nProvider";

const mxn = (value: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 }).format(value);

/** Comisión pública de Mercado Pago (dinero al instante): 3.49 % + $4, más IVA. */
const feeOf = (total: number) => Math.round((total * 0.0349 + 4) * 1.16 * 100) / 100;

/**
 * Ajustes de cobro de la carpeta: estado de Mercado Pago, tipo de cambio del
 * día y si la comisión se suma al comprador.
 */
export function CheckoutSettingsCard({ claims, settings }: { claims: ListClaimsApi; settings: CheckoutSettings }) {
  const { tx } = useI18n();
  return (
    <div className="flex flex-col gap-4 rounded-oh-card border border-oh-border bg-oh-surface p-3.5">
      <div className="flex items-start justify-between gap-3">
        <span className="flex flex-col gap-0.5">
          <span className="flex items-center gap-1.5 text-[15px] font-semibold text-oh-ink">
            <CreditCard className="h-4 w-4 text-oh-gold-ink" aria-hidden /> {tx("Cobro con Mercado Pago", "Mercado Pago checkout")}
          </span>
          <span className="text-sm text-oh-subtle">
            {settings.mercadoPago
              ? tx(
                  "Mercado Pago listo: al pagar, las cartas se marcan pagadas solas.",
                  "Mercado Pago is ready: when someone pays, the cards are marked paid automatically."
                )
              : settings.mercadoPagoReason}
            {settings.accountLabel ? (
              <>
                {" "}
                {tx("El dinero llega a", "The money goes to")}{" "}
                <span className="font-semibold text-oh-ink">{settings.accountLabel}</span>{" "}
                {tx("(se cambia en «Editar carpeta»).", "(change it in “Edit folder”).")}
              </>
            ) : null}
          </span>
        </span>
        {settings.rate ? (
          <span className="flex shrink-0 flex-col items-end">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-oh-subtle">{settings.rate.source === "folder" ? tx("Dólar de la carpeta", "Folder dollar rate") : tx("Dólar hoy", "Dollar today")}</span>
            <span className="font-oh-mono text-sm font-semibold tabular-nums text-oh-ink">{mxn(settings.rate.rate)}</span>
          </span>
        ) : (
          <span className="text-sm font-semibold text-oh-warn">{tx("Sin tipo de cambio", "No exchange rate")}</span>
        )}
      </div>

      <label className="flex items-center justify-between gap-3">
        <span className="flex flex-col gap-0.5">
          <span className="text-[15px] font-semibold text-oh-ink">{tx("Cobrar la comisión al comprador", "Charge the fee to the buyer")}</span>
          <span className="text-sm text-oh-subtle">
            {tx("Mercado Pago cobra 3.49 % + $4 + IVA (en $1,000:", "Mercado Pago charges 3.49% + $4 + VAT (on $1,000:")}{" "}
            {mxn(feeOf(1000))}).{" "}
            {settings.passFee
              ? tx("Se suma al total del comprador.", "It's added to the buyer's total.")
              : tx("La absorbes tú.", "You cover it.")}
          </span>
        </span>
        <Switch
          checked={settings.passFee}
          disabled={claims.busy === "settings-fee"}
          onCheckedChange={(on) => claims.updateSettings({ checkoutPassFee: on }, "settings-fee")}
        />
      </label>

    </div>
  );
}
