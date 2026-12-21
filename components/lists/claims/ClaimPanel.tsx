"use client";

import { useEffect, useState } from "react";
import { Check, Clock, HandCoins, Lock, ShoppingCart, Undo2, X } from "lucide-react";
import type { ClaimCardState, SoldBuyer } from "@/lib/lists/claims";
import { timeLeft, type ListClaimsApi } from "./useListClaims";
import { SellToForm } from "./SellToForm";
import { Badge, Button, Eyebrow } from "@/components/oh";

/**
 * Debajo del precio en el visor de la carta. Solo se vende (ya no hay
 * apartados, dueño 2026-12-18): «Agregar al carrito» y pagar al momento, con
 * o sin cuenta. Si la está pagando o ya la pagó, lo dice. El dueño ve si está
 * reservada / pagándose y, ya vendida, a quién se le vendió.
 */
export function ClaimPanel({
  listCardId,
  isSold,
  claims,
  onOpenCart,
  currency = "USD",
  onSoldChange,
}: {
  listCardId: number;
  isSold: boolean;
  claims: ListClaimsApi;
  onOpenCart: () => void;
  /** Moneda de la carpeta (el precio de una venta a mano se escribe en ella). */
  currency?: string;
  /** La carta cambió de vendida / a la venta (venta a mano o «Quitar venta»): la carpeta se repinta. */
  onSoldChange?: (listCardId: number, sold: boolean) => void;
}) {
  const view = claims.view;
  const state: ClaimCardState | undefined = claims.stateOf(listCardId);
  const [selling, setSelling] = useState(false);

  useEffect(() => {
    claims.clearError();
    setSelling(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listCardId]);

  if (!view) return null;

  // Dueño: vender a mano (pagó por fuera de Mercado Pago, dueño 2026-12-20).
  const sell = async (buyer: string | number, price: number | null) => {
    const ok = await claims.sellCard(listCardId, buyer, price);
    if (ok) {
      setSelling(false);
      onSoldChange?.(listCardId, true);
    }
  };
  const unsell = async (claimId: number, name: string) => {
    if (!window.confirm(`¿Quitar la venta a ${name}? La carta vuelve a estar a la venta.`)) return;
    const ok = await claims.ownerOp("unpaid", [claimId], `unsell-${claimId}`);
    if (ok) onSoldChange?.(listCardId, false);
  };

  if (isSold) {
    if (!view.isOwner) return null;
    const buyers = view.sold?.[listCardId] ?? [];
    const noBuyer = buyers.length === 1 && buyers[0].via === "mano" && !buyers[0].claimId;
    return (
      <Box>
        {selling ? (
          <SellToForm
            title="¿A quién se la vendiste?"
            submitLabel="Guardar comprador"
            busy={claims.busy === `sell-${listCardId}`}
            currency={currency}
            onSubmit={sell}
            onCancel={() => setSelling(false)}
          />
        ) : (
          <>
            <SoldBox buyers={buyers} busy={claims.busy} onUnsell={unsell} />
            {noBuyer ? (
              <Button variant="secondary" size="sm" onClick={() => setSelling(true)} className="mt-1 self-start">
                <HandCoins className="h-4 w-4" aria-hidden /> ¿A quién se la vendiste?
              </Button>
            ) : null}
          </>
        )}
        <ErrorLine message={claims.error} />
      </Box>
    );
  }
  const mine = state?.mine;
  const available = (state?.held ?? 0) < (state?.quantity ?? 1);

  if (view.isOwner) {
    const free = !state?.reserved && !state?.paying && !state?.review;
    return (
      <Box>
        {selling ? (
          <SellToForm
            title="Vendida a…"
            submitLabel="Marcar vendida"
            busy={claims.busy === `sell-${listCardId}`}
            currency={currency}
            onSubmit={sell}
            onCancel={() => setSelling(false)}
          />
        ) : (
          <>
            <p className="text-[15px] text-oh-ink">
              {state?.reserved
                ? `Reservada para ${state.names[0] ?? "ti"}`
                : state?.review
                  ? "Pagada: Mercado Pago está revisando el pago (no se suelta hasta que lo apruebe o lo rechace)"
                  : state?.paying
                    ? "Alguien la está pagando ahorita"
                    : "A la venta"}
            </p>
            {free ? (
              <Button variant="secondary" size="sm" onClick={() => setSelling(true)} className="self-start">
                <HandCoins className="h-4 w-4" aria-hidden /> Vendida a…
              </Button>
            ) : null}
          </>
        )}
        <ErrorLine message={claims.error} />
      </Box>
    );
  }

  if (mine?.status === "PAID") {
    return (
      <Box>
        <p className="flex items-center gap-2 text-base font-semibold text-oh-ok">
          <Check className="h-5 w-5" aria-hidden /> Pagada · ¡es tuya!
        </p>
      </Box>
    );
  }

  // Mi pago quedó en revisión en Mercado Pago: que no pague otra vez.
  if (mine?.status === "ACTIVE" && state?.review) {
    const token = claims.cartToken ?? view.myCheckout?.token ?? null;
    return (
      <Box>
        <p className="flex items-center gap-2 text-base font-semibold text-oh-warn">
          <Clock className="h-5 w-5" aria-hidden /> Tu pago está en revisión
        </p>
        <p className="text-sm leading-relaxed text-oh-subtle">
          <b>No pagues otra vez.</b> Si Mercado Pago lo aprueba, la carta es tuya; si lo rechaza, no se te cobra y vuelve
          a la venta. Mientras, nadie más puede comprarla.
        </p>
        {token ? (
          <a href={`/pago/${token}`} className="self-start text-sm font-semibold text-oh-ink underline underline-offset-4">
            Ver mi pago
          </a>
        ) : null}
      </Box>
    );
  }

  // La estoy pagando (carrito): se guarda unos minutos.
  if (mine?.status === "ACTIVE") {
    const left = timeLeft(mine.expiresAt);
    const overdue = left === "vencido";
    return (
      <Box>
        <p className="flex items-center gap-2 text-base font-semibold text-oh-ok">
          <Lock className="h-5 w-5" aria-hidden /> Te la guardamos mientras pagas
        </p>
        {overdue ? (
          <p className="text-sm text-oh-subtle">Estamos confirmando con Mercado Pago si alcanzó a pagarse.</p>
        ) : left ? (
          <p className="text-sm text-oh-subtle">
            Quedan <span className="font-oh-mono tabular-nums text-oh-ink">{left}</span>; si no se paga, se libera.
          </p>
        ) : null}
        {claims.cartToken ? (
          <a
            href={`/pago/${claims.cartToken}`}
            className="oh-press mt-1 flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-oh-primary text-base font-semibold text-oh-on-primary hover:brightness-110"
          >
            <Lock className="h-4 w-4" aria-hidden /> Volver al pago
          </a>
        ) : null}
      </Box>
    );
  }

  if (!view.enabled) return null;

  if (state?.reserved) {
    return (
      <Box>
        <p className="flex items-center gap-2 text-[15px] font-semibold text-oh-warn">
          <Lock className="h-4 w-4" aria-hidden /> Reservada · no está a la venta
        </p>
      </Box>
    );
  }

  const inCart = claims.inCart(listCardId);

  // Otro la está pagando ahorita: si no termina, se suelta sola en minutos.
  if (!available) {
    return (
      <Box>
        <p className="text-[15px] leading-relaxed text-oh-warn">
          {state?.review
            ? "Alguien ya la pagó y Mercado Pago está revisando el pago. Si no lo aprueba, vuelve a la venta."
            : "Alguien la está pagando ahorita. Si no termina, se libera en unos minutos."}
        </p>
        {inCart ? (
          <button
            type="button"
            onClick={() => claims.removeFromCart(listCardId)}
            className="self-start text-sm font-semibold text-oh-subtle underline-offset-4 hover:text-oh-ink hover:underline"
          >
            Quitar de mi carrito
          </button>
        ) : null}
      </Box>
    );
  }

  return (
    <Box>
      {inCart ? (
        <div className="flex w-full gap-2">
          <Button size="lg" onClick={onOpenCart} className="flex-[2] px-4">
            <ShoppingCart className="h-5 w-5" aria-hidden />
            Ver carrito <span className="font-oh-mono tabular-nums">({claims.cart.length})</span>
          </Button>
          <Button variant="secondary" size="lg" onClick={() => claims.removeFromCart(listCardId)} className="flex-1 px-4">
            <X className="h-4 w-4" aria-hidden /> Quitar
          </Button>
        </div>
      ) : (
        <Button size="lg" block onClick={() => claims.addToCart(listCardId)} disabled={claims.cart.length >= 60}>
          <ShoppingCart className="h-5 w-5" aria-hidden /> Agregar al carrito
        </Button>
      )}
      <p className="text-xs text-oh-subtle">Pagas al momento con tarjeta o saldo de Mercado Pago.</p>
      <ErrorLine message={claims.error} />
    </Box>
  );
}

const VIA_LABEL: Record<SoldBuyer["via"], string> = {
  mystery: "Mystery",
  carpeta: "Pagó en la carpeta",
  mano: "Vendida a mano",
};

const money = (price: number | null, currency: string | null) =>
  price == null
    ? null
    : new Intl.NumberFormat("es-MX", { style: "currency", currency: currency === "MXN" ? "MXN" : "USD" }).format(price);

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
    : null;

/** Solo el dueño: a quién se le vendió (o le salió en Mystery) esta carta. */
function SoldBox({
  buyers,
  busy,
  onUnsell,
}: {
  buyers: SoldBuyer[];
  busy: string | null;
  onUnsell: (claimId: number, name: string) => void;
}) {
  return (
    <>
      <Eyebrow>{buyers.length > 1 ? `Vendida ${buyers.length} veces` : "Vendida a"}</Eyebrow>
      {buyers.length ? (
        <div className="flex w-full flex-col divide-y divide-oh-border">
          {buyers.map((buyer, i) => {
            const meta = [
              buyer.via === "mystery" && buyer.poolId ? `Mystery · pool #${buyer.poolId}` : VIA_LABEL[buyer.via],
              when(buyer.at),
              money(buyer.price, buyer.currency),
            ].filter(Boolean);
            const packing =
              buyer.packing === "pending"
                ? { text: "Por empacar", tone: "warn" as const }
                : buyer.packing === "packed"
                  ? { text: "Empacada", tone: "neutral" as const }
                  : buyer.packing === "shipped"
                    ? { text: "Enviada", tone: "ok" as const }
                    : null;
            return (
              <div key={i} className="flex flex-col items-start gap-1 py-2.5 first:pt-1 last:pb-0">
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                  {buyer.href ? (
                    <a href={buyer.href} className="text-base font-semibold text-oh-ink underline-offset-4 hover:underline">
                      {buyer.name}
                    </a>
                  ) : (
                    <span className="text-base font-semibold text-oh-ink">{buyer.name}</span>
                  )}
                  {packing ? <Badge tone={packing.tone}>{packing.text}</Badge> : null}
                </div>
                <span className="text-[13px] text-oh-subtle">{meta.join(" · ")}</span>
                {/* Solo la venta a mano se quita aquí (la pagada con Mercado Pago se maneja en «Ventas»). */}
                {buyer.via === "mano" && buyer.claimId ? (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => onUnsell(buyer.claimId!, buyer.name)}
                    className="oh-press -ml-2 inline-flex h-9 items-center gap-1.5 rounded-oh-control px-3 text-sm font-semibold text-oh-subtle hover:bg-oh-muted hover:text-oh-ink disabled:opacity-40"
                  >
                    <Undo2 className="h-4 w-4" aria-hidden /> Quitar venta
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-oh-subtle">Cargando…</p>
      )}
      {buyers.length > 1 ? (
        <p className="text-sm font-semibold text-oh-warn">Ojo: la carpeta tiene esta fila una vez.</p>
      ) : null}
    </>
  );
}

function Box({ children }: { children: React.ReactNode }) {
  return (
    // El visor se cierra al tocar el fondo: aquí no.
    <div
      className="flex w-full flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4 text-left shadow-oh-xs"
      onClick={(event) => event.stopPropagation()}
    >
      {children}
    </div>
  );
}

function ErrorLine({ message }: { message: string | null }) {
  return message ? <p className="rounded-xl bg-oh-live-soft px-3 py-2 text-sm font-semibold text-oh-live">{message}</p> : null;
}
