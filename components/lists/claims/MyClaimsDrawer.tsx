"use client";

import { useState } from "react";
import { ArrowRight, Check, CheckCircle2, Clock, Link2, ShoppingBag } from "lucide-react";
import { Badge, Button, EmptyState, Eyebrow, Price, ResponsiveModal } from "@/components/oh";
import type { ClaimItem } from "@/lib/lists/claims";
import { timeLeft, type ListClaimsApi } from "./useListClaims";

type Money = (value: number, currency?: string | null) => string;

/** Junto a pesos, los dólares van como "US$" para no confundirlos. */
const usd = (value: number) =>
  `US${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(value)}`;

/** Pago en proceso en Mercado Pago (revisión). */
const IN_PROGRESS = new Set(["pending", "in_process", "authorized"]);

/**
 * "Mis compras" de esta carpeta: lo que estoy pagando ahorita (carrito) y lo
 * que ya pagué. Ya no hay apartados (dueño 2026-12-18). Sin cuenta: link
 * personal para ver sus compras en otro dispositivo.
 */
export function MyClaimsDrawer({
  isOpen,
  onClose,
  claims,
  formatMoney,
  isLoggedIn,
  onOpenCard,
}: {
  isOpen: boolean;
  onClose: () => void;
  claims: ListClaimsApi;
  formatMoney: Money;
  isLoggedIn: boolean;
  onOpenCard?: (item: ClaimItem) => void;
}) {
  const [copied, setCopied] = useState(false);
  const view = claims.view;
  const mine = view?.mine ?? [];
  const payingNow = mine.filter((c) => c.status === "ACTIVE");
  const paid = mine.filter((c) => c.status === "PAID");
  const checkout = view?.myCheckout ?? null;
  // En revisión aunque ya pasó su tiempo: Mercado Pago puede tardar horas y las cartas siguen guardadas.
  const inProgress = checkout?.status === "PENDING" && IN_PROGRESS.has(checkout.mpStatus ?? "");
  const rejected = checkout?.status === "PENDING" && !checkout.expired && checkout.mpStatus === "rejected";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(claims.recoveryLink());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin portapapeles */
    }
  };

  const priceOf = (item: ClaimItem) => {
    if (item.price === null) return "—";
    const currency = (item.currency || "USD").toUpperCase();
    return currency === "USD" ? usd(item.price) : formatMoney(item.price, currency);
  };

  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Mis compras"
      description="Lo que pagaste en esta carpeta."
      size="md"
      fullOnMobile
    >
      <div className="flex flex-col gap-4 pt-1">
        {checkout?.status === "PAID" ? (
          <div className="flex gap-3 rounded-oh-card bg-oh-ok-soft p-3.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-oh-ok" aria-hidden />
            <div className="flex flex-col gap-0.5">
              <span className="text-[15px] font-semibold text-oh-ok">¡Pago recibido!</span>
              <span className="text-sm text-oh-ink">El vendedor ya lo ve y te contactará para el envío.</span>
              <a href={`/pago/${checkout.token}`} className="mt-1 self-start text-sm font-semibold text-oh-ink underline underline-offset-4">
                Ver mi comprobante
              </a>
            </div>
          </div>
        ) : null}

        {inProgress && checkout ? (
          <a href={`/pago/${checkout.token}`} className="oh-press flex gap-3 rounded-oh-card bg-oh-warn-soft p-3.5">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-oh-warn" aria-hidden />
            <span className="flex flex-col gap-1">
              <span className="text-[15px] font-semibold text-oh-warn">Mercado Pago está revisando tu pago</span>
              <span className="text-sm leading-relaxed text-oh-ink">
                <b>No pagues otra vez.</b> Si lo aprueba, tus cartas quedan pagadas solas; si lo rechaza, no se te cobra y
                las cartas vuelven a la venta. Normalmente tarda unos minutos, a veces hasta 2 días. Mientras, nadie más
                puede comprarlas.
              </span>
              <span className="text-sm font-semibold text-oh-ink underline underline-offset-4">Ver mi pago</span>
            </span>
          </a>
        ) : rejected && checkout ? (
          <a href={`/pago/${checkout.token}`} className="oh-press flex gap-3 rounded-oh-card bg-oh-live-soft p-3.5">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-oh-live" aria-hidden />
            <span className="flex flex-col gap-1">
              <span className="text-[15px] font-semibold text-oh-live">Tu tarjeta fue rechazada</span>
              <span className="text-sm leading-relaxed text-oh-ink">
                No se te cobró nada. Tus cartas siguen guardadas {timeLeft(checkout.expiresAt) ?? "unos minutos"}: vuelve al
                pago e intenta con otra tarjeta o con tu saldo de Mercado Pago.
              </span>
              <span className="text-sm font-semibold text-oh-ink underline underline-offset-4">Volver al pago</span>
            </span>
          </a>
        ) : null}

        {payingNow.length ? (
          <div className="flex flex-col gap-2 rounded-oh-card border border-oh-gold/40 bg-oh-gold-soft p-3.5">
            <span className="text-[15px] font-semibold text-oh-gold-ink">
              Pagando ahora · <span className="font-oh-mono tabular-nums">{payingNow.length}</span> carta
              {payingNow.length === 1 ? "" : "s"}
            </span>
            <span className="text-sm text-oh-ink">
              {inProgress
                ? "Te las guardamos hasta que Mercado Pago termine de revisar tu pago."
                : timeLeft(payingNow[0].expiresAt) === "vencido"
                  ? "Estamos confirmando con Mercado Pago si alcanzó a pagarse."
                  : `Te las guardamos ${timeLeft(payingNow[0].expiresAt) ?? "unos minutos"} más mientras terminas el pago.`}
            </span>
            {claims.cartToken && !inProgress ? (
              <a
                href={`/pago/${claims.cartToken}`}
                className="oh-press inline-flex h-11 items-center justify-center self-start rounded-oh-control bg-oh-primary px-5 text-[15px] font-semibold text-oh-on-primary hover:brightness-110"
              >
                Volver al pago
              </a>
            ) : null}
          </div>
        ) : null}

        {paid.length ? (
          <div className="flex flex-col gap-2">
            <Eyebrow>
              Pagadas · <span className="font-oh-mono tabular-nums">{paid.length}</span>
            </Eyebrow>
            <ul className="flex flex-col gap-2">
              {paid.map((item, index) => (
                <li
                  key={item.id}
                  className="oh-rise flex items-start gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-2.5"
                  style={{ "--i": index } as React.CSSProperties}
                >
                  <button type="button" onClick={() => onOpenCard?.(item)} className="oh-press shrink-0" title="Ver carta">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.card.src} alt="" className="h-[70px] w-[50px] rounded-[8px] object-cover" />
                  </button>
                  <div className="flex min-w-0 flex-1 flex-col gap-1 py-0.5">
                    <span className="line-clamp-2 break-words text-[15px] font-semibold leading-snug text-oh-ink">{item.card.name}</span>
                    <div className="flex items-end justify-between gap-2">
                      <span className="whitespace-nowrap font-oh-mono text-xs tabular-nums text-oh-subtle">
                        {item.card.code}
                        {item.card.page ? ` · pág. ${item.card.page}` : ""}
                      </span>
                      <Price className="whitespace-nowrap text-sm">{priceOf(item)}</Price>
                    </div>
                  </div>
                  <Badge tone="ok" className="shrink-0 px-1.5" aria-label="Pagada">
                    <Check className="h-3.5 w-3.5" aria-hidden />
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        ) : !payingNow.length ? (
          <EmptyState
            icon={<ShoppingBag className="h-6 w-6" aria-hidden />}
            title="Todavía no compras nada aquí"
            description="Toca una carta, agrégala al carrito y págala al momento."
            className="py-10"
          />
        ) : null}

        {!isLoggedIn ? (
          <div className="flex flex-col gap-3 rounded-oh-card bg-oh-warn-soft p-3.5">
            <p className="text-sm leading-relaxed text-oh-ink">
              Sin cuenta, tus compras viven en este navegador. Para verlas en otro celular o computadora, guarda tu link
              personal (no lo compartas).
            </p>
            <Button variant="secondary" block onClick={copyLink}>
              {copied ? <Check className="h-4 w-4" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
              {copied ? "¡Link copiado!" : "Copiar mi link personal"}
            </Button>
          </div>
        ) : null}

        <a
          href="/compras"
          className="oh-press flex h-12 items-center justify-center gap-1.5 rounded-full border border-oh-border bg-oh-surface text-sm font-semibold text-oh-ink hover:border-oh-ink/30"
        >
          Ver todas mis compras de todas las carpetas
          <ArrowRight className="h-4 w-4" aria-hidden />
        </a>

        {claims.error ? <p className="text-center text-sm font-semibold text-oh-live">{claims.error}</p> : null}
      </div>
    </ResponsiveModal>
  );
}
