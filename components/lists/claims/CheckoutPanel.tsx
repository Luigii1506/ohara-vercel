"use client";

import { useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Copy, CreditCard, ExternalLink, Loader2, RefreshCw, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import type { ClaimBuyer } from "@/lib/lists/claims";
import type { CheckoutSettings } from "@/lib/lists/checkoutTypes";
import type { ListClaimsApi } from "./useListClaims";

const mxn = (value: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 }).format(value);
const when = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/** Comisión pública de Mercado Pago (dinero al instante): 3.49 % + $4, más IVA. */
const feeOf = (total: number) => Math.round((total * 0.0349 + 4) * 1.16 * 100) / 100;

/**
 * Ajustes de cobro de la carpeta: estado de Mercado Pago, tipo de cambio del
 * día y si la comisión se suma al comprador.
 */
export function CheckoutSettingsCard({ claims, settings }: { claims: ListClaimsApi; settings: CheckoutSettings }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
      <div className="flex items-start justify-between gap-3">
        <span className="flex flex-col">
          <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <CreditCard className="h-4 w-4 text-[#009EE3]" /> Cobro con link de pago
          </span>
          <span className="text-xs text-slate-500">
            {settings.mercadoPago ? "Mercado Pago listo: al pagar, las cartas se marcan pagadas solas." : settings.mercadoPagoReason}
          </span>
        </span>
        {settings.rate ? (
          <span className="flex shrink-0 flex-col items-end">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Dólar hoy</span>
            <span className="text-sm font-bold tabular-nums text-slate-900">{mxn(settings.rate.rate)}</span>
          </span>
        ) : (
          <span className="text-xs font-semibold text-amber-700">Sin tipo de cambio</span>
        )}
      </div>

      <label className="flex items-center justify-between gap-3">
        <span className="flex flex-col">
          <span className="text-sm font-semibold text-slate-900">Cobrar la comisión al comprador</span>
          <span className="text-xs text-slate-500">
            Mercado Pago cobra 3.49 % + $4 + IVA (en $1,000: {mxn(feeOf(1000))}).{" "}
            {settings.passFee ? "Se suma al total del comprador." : "La absorbes tú."}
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

/**
 * Link de pago de un comprador: generarlo, copiar el mensaje con el link,
 * ver si ya pagó o cancelarlo.
 */
export function BuyerCheckout({ buyer, claims, listName }: { buyer: ClaimBuyer; claims: ListClaimsApi; listName: string }) {
  const [copied, setCopied] = useState(false);
  const checkout = buyer.checkout ?? null;
  const activeIds = buyer.claims.filter((c) => c.status === "ACTIVE").map((c) => c.id);
  const pending = checkout?.status === "PENDING" && !checkout.expired ? checkout : null;
  const paid = checkout?.status === "PAID" ? checkout : null;
  // Apartó (o le quitaron) cartas después de generar el link.
  const outdated = pending ? activeIds.some((id) => !pending.claimIds.includes(id)) : false;
  const creating = claims.busy === `checkout-${buyer.key}`;
  const linkOf = (token: string) => `${window.location.origin}/pago/${token}`;

  const copyMessage = async (token: string, total: number, count: number) => {
    const text = [
      `¡Hola ${buyer.name}! 🙌 Aquí está tu link para pagar tus ${count} carta${count === 1 ? "" : "s"} de “${listName}”:`,
      linkOf(token),
      `Total: ${mxn(total)} MXN (puedes pagar con Mercado Pago). El link vence en 72 horas.`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copia el link:", linkOf(token));
    }
  };

  if (paid && !activeIds.length) {
    return (
      <div className="flex flex-col gap-1 rounded-xl bg-emerald-50 p-2.5 text-xs text-emerald-900 ring-1 ring-emerald-200">
        <span className="flex items-center gap-1.5 font-semibold">
          <CheckCircle2 className="h-4 w-4" /> Pagó {mxn(paid.totalMxn)}
          {paid.paidVia === "mercadopago" ? " con Mercado Pago" : ""}
          {paid.paidAt ? ` · ${when(paid.paidAt)}` : ""}
        </span>
        {paid.note ? <span className="text-amber-800">{paid.note}</span> : null}
      </div>
    );
  }

  if (!activeIds.length) return null;

  if (!pending) {
    return (
      <div className="flex flex-col gap-1.5">
        {checkout && checkout.status === "PENDING" && checkout.expired ? (
          <span className="text-xs text-slate-500">El link anterior venció sin pagarse.</span>
        ) : null}
        <button
          type="button"
          disabled={creating}
          onClick={async () => {
            const token = await claims.createCheckout(buyer.key);
            if (token) setCopied(false);
          }}
          className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#009EE3] px-3 text-xs font-bold text-white hover:bg-[#008ACB] disabled:opacity-50"
        >
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
          Generar link de pago ({activeIds.length})
        </button>
      </div>
    );
  }

  const mpPending = pending.mpStatus === "pending" || pending.mpStatus === "in_process";
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-sky-50 p-2.5 ring-1 ring-sky-200">
      <div className="flex items-start justify-between gap-2">
        <span className="flex flex-col">
          <span className="text-xs font-bold text-sky-900">
            Link de pago · {mxn(pending.totalMxn)} · {pending.itemCount} carta{pending.itemCount === 1 ? "" : "s"}
          </span>
          <span className="text-[11px] text-sky-800">
            {mpPending
              ? "Pago pendiente en Mercado Pago (p. ej. OXXO)"
              : pending.mpStatus === "rejected"
                ? "Mercado Pago rechazó un intento de pago"
                : `Esperando pago · vence ${when(pending.expiresAt)}`}
          </span>
        </span>
        <a
          href={`/pago/${pending.token}`}
          target="_blank"
          rel="noreferrer"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-sky-700 ring-1 ring-sky-200"
          title="Abrir link"
          aria-label="Abrir link"
        >
          <ExternalLink className="h-4 w-4" />
        </a>
      </div>
      {outdated ? (
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
          <AlertTriangle className="h-3.5 w-3.5" /> Apartó más cartas después del link: genera uno nuevo.
        </span>
      ) : null}
      {pending.note ? <span className="text-[11px] text-amber-800">{pending.note}</span> : null}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => copyMessage(pending.token, pending.totalMxn, pending.itemCount)}
          className="col-span-2 flex h-9 items-center justify-center gap-1.5 rounded-lg bg-white text-xs font-semibold text-slate-800 ring-1 ring-slate-300"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copiado" : "Copiar mensaje con el link"}
        </button>
        <button
          type="button"
          disabled={creating}
          onClick={() => claims.createCheckout(buyer.key)}
          className="col-span-2 flex h-9 items-center justify-center gap-1.5 rounded-lg bg-white text-xs font-semibold text-slate-700 ring-1 ring-slate-300 disabled:opacity-50"
        >
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Nuevo link (con el dólar de hoy)
        </button>
        <button
          type="button"
          disabled={claims.busy === `checkout-cancel-${pending.id}`}
          onClick={() => claims.checkoutOp(pending.id, "cancel")}
          className="col-span-2 flex h-8 items-center justify-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-red-600 disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" /> Cancelar link
        </button>
      </div>
    </div>
  );
}
