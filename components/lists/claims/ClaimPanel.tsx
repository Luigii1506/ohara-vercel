"use client";

import { useEffect, useState } from "react";
import { Check, Clock, HandCoins, Lock, ShoppingCart, Undo2, X } from "lucide-react";
import type { ClaimCardState, SoldBuyer } from "@/lib/lists/claims";
import { timeLeft, type ListClaimsApi } from "./useListClaims";
import { SellToForm } from "./SellToForm";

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
              <button
                type="button"
                onClick={() => setSelling(true)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/20"
              >
                <HandCoins className="h-4 w-4" /> ¿A quién se la vendiste?
              </button>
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
            <p className="text-sm text-white/90">
              {state?.reserved
                ? `Reservada para ${state.names[0] ?? "ti"}`
                : state?.review
                  ? "Pagada: Mercado Pago está revisando el pago (no se suelta hasta que lo apruebe o lo rechace)"
                  : state?.paying
                    ? "Alguien la está pagando ahorita"
                    : "A la venta"}
            </p>
            {free ? (
              <button
                type="button"
                onClick={() => setSelling(true)}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/20"
              >
                <HandCoins className="h-4 w-4" /> Vendida a…
              </button>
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
        <p className="flex items-center justify-center gap-2 text-base font-bold text-emerald-300">
          <Check className="h-5 w-5" /> Pagada · ¡es tuya!
        </p>
      </Box>
    );
  }

  // Mi pago quedó en revisión en Mercado Pago: que no pague otra vez.
  if (mine?.status === "ACTIVE" && state?.review) {
    const token = claims.cartToken ?? view.myCheckout?.token ?? null;
    return (
      <Box>
        <p className="flex items-center justify-center gap-2 text-base font-bold text-amber-200">
          <Clock className="h-5 w-5" /> Tu pago está en revisión
        </p>
        <p className="mt-0.5 text-xs text-white/80">
          <b>No pagues otra vez.</b> Si Mercado Pago lo aprueba, la carta es tuya; si lo rechaza, no se te cobra y vuelve
          a la venta. Mientras, nadie más puede comprarla.
        </p>
        {token ? (
          <a href={`/pago/${token}`} className="mt-2 inline-block text-xs font-semibold text-white underline">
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
        <p className="flex items-center justify-center gap-2 text-base font-bold text-emerald-300">
          <Lock className="h-5 w-5" /> Te la guardamos mientras pagas
        </p>
        {overdue ? (
          <p className="mt-0.5 text-xs text-white/70">Estamos confirmando con Mercado Pago si alcanzó a pagarse.</p>
        ) : left ? (
          <p className="mt-0.5 text-xs text-white/70">Quedan {left}; si no se paga, se libera.</p>
        ) : null}
        {claims.cartToken ? (
          <a
            href={`/pago/${claims.cartToken}`}
            className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#009EE3] text-base font-bold text-white shadow-lg hover:bg-[#008ACB]"
          >
            <Lock className="h-4 w-4" /> Volver al pago
          </a>
        ) : null}
      </Box>
    );
  }

  if (!view.enabled) return null;

  if (state?.reserved) {
    return (
      <Box>
        <p className="flex items-center justify-center gap-2 text-sm font-semibold text-amber-200">
          <Lock className="h-4 w-4" /> Reservada · no está a la venta
        </p>
      </Box>
    );
  }

  const inCart = claims.inCart(listCardId);

  // Otro la está pagando ahorita: si no termina, se suelta sola en minutos.
  if (!available) {
    return (
      <Box>
        <p className="text-sm text-amber-200">
          {state?.review
            ? "Alguien ya la pagó y Mercado Pago está revisando el pago. Si no lo aprueba, vuelve a la venta."
            : "Alguien la está pagando ahorita. Si no termina, se libera en unos minutos."}
        </p>
        {inCart ? (
          <button
            type="button"
            onClick={() => claims.removeFromCart(listCardId)}
            className="mt-2 text-xs text-white/70 underline-offset-2 hover:underline"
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
          <button
            type="button"
            onClick={onOpenCart}
            className="flex h-12 flex-[2] items-center justify-center gap-2 rounded-xl bg-fuchsia-500 text-base font-black text-white shadow-lg hover:bg-fuchsia-400"
          >
            <ShoppingCart className="h-5 w-5" />
            Ver carrito ({claims.cart.length})
          </button>
          <button
            type="button"
            onClick={() => claims.removeFromCart(listCardId)}
            className="flex h-12 flex-1 items-center justify-center gap-1 rounded-xl bg-white/10 text-sm font-semibold text-white ring-1 ring-white/25 hover:bg-white/20"
          >
            <X className="h-4 w-4" /> Quitar
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => claims.addToCart(listCardId)}
          disabled={claims.cart.length >= 60}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-fuchsia-500 text-base font-black uppercase tracking-wide text-white shadow-lg hover:bg-fuchsia-400 disabled:opacity-50"
        >
          <ShoppingCart className="h-5 w-5" /> Agregar al carrito
        </button>
      )}
      <p className="mt-1 text-[11px] text-white/55">Pagas al momento con tarjeta o saldo de Mercado Pago.</p>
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
      <p className="text-xs font-semibold uppercase tracking-widest text-white/50">
        {buyers.length > 1 ? `Vendida ${buyers.length} veces` : "Vendida a"}
      </p>
      {buyers.length ? (
        <div className="mt-2 flex w-full flex-col gap-2">
          {buyers.map((buyer, i) => {
            const meta = [
              buyer.via === "mystery" && buyer.poolId ? `Mystery · pool #${buyer.poolId}` : VIA_LABEL[buyer.via],
              when(buyer.at),
              money(buyer.price, buyer.currency),
            ].filter(Boolean);
            const packing =
              buyer.packing === "pending"
                ? { text: "Por empacar", cls: "bg-amber-400/20 text-amber-200 ring-amber-300/40" }
                : buyer.packing === "packed"
                  ? { text: "Empacada", cls: "bg-sky-400/20 text-sky-200 ring-sky-300/40" }
                  : buyer.packing === "shipped"
                    ? { text: "Enviada", cls: "bg-emerald-400/20 text-emerald-200 ring-emerald-300/40" }
                    : null;
            return (
              <div key={i} className="flex flex-col items-center gap-0.5">
                {buyer.href ? (
                  <a href={buyer.href} className="text-base font-bold text-white underline-offset-4 hover:underline">
                    {buyer.name}
                  </a>
                ) : (
                  <span className="text-base font-bold text-white/80">{buyer.name}</span>
                )}
                <span className="text-xs text-white/60">{meta.join(" · ")}</span>
                {packing ? (
                  <span className={`mt-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${packing.cls}`}>{packing.text}</span>
                ) : null}
                {/* Solo la venta a mano se quita aquí (la pagada con Mercado Pago se maneja en «Ventas»). */}
                {buyer.via === "mano" && buyer.claimId ? (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => onUnsell(buyer.claimId!, buyer.name)}
                    className="mt-1.5 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-white/60 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
                  >
                    <Undo2 className="h-3.5 w-3.5" /> Quitar venta
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-1 text-sm text-white/70">Cargando…</p>
      )}
      {buyers.length > 1 ? (
        <p className="mt-2 text-xs font-semibold text-amber-300">Ojo: la carpeta tiene esta fila una vez.</p>
      ) : null}
    </>
  );
}

function Box({ children }: { children: React.ReactNode }) {
  return (
    // El visor se cierra al tocar el fondo: aquí no.
    <div
      className="mt-3 flex w-full max-w-sm flex-col items-center rounded-xl bg-black/40 p-3 text-center ring-1 ring-white/15"
      onClick={(event) => event.stopPropagation()}
    >
      {children}
    </div>
  );
}

function ErrorLine({ message }: { message: string | null }) {
  return message ? <p className="mt-2 text-sm font-semibold text-red-300">{message}</p> : null;
}
