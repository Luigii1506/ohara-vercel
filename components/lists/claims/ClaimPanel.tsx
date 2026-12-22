"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { Check, Clock, HandCoins, Lock, ShoppingCart, Undo2, X } from "lucide-react";
import type { ClaimCardState, SoldBuyer } from "@/lib/lists/claims";
import { timeLeft, type ListClaimsApi } from "./useListClaims";
import { SellToForm } from "./SellToForm";
import { Badge, Button, Eyebrow } from "@/components/oh";
import { useI18n } from "@/components/i18n/I18nProvider";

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
  bare = false,
}: {
  listCardId: number;
  isSold: boolean;
  claims: ListClaimsApi;
  onOpenCart: () => void;
  /** Moneda de la carpeta (el precio de una venta a mano se escribe en ella). */
  currency?: string;
  /** La carta cambió de vendida / a la venta (venta a mano o «Quitar venta»): la carpeta se repinta. */
  onSoldChange?: (listCardId: number, sold: boolean) => void;
  /** Sin el recuadro: va en la barra fija de abajo del visor (CardViewer `stickyActions`). */
  bare?: boolean;
}) {
  return (
    <BareContext.Provider value={bare}>
      <ClaimPanelBody
        listCardId={listCardId}
        isSold={isSold}
        claims={claims}
        onOpenCart={onOpenCart}
        currency={currency}
        onSoldChange={onSoldChange}
      />
    </BareContext.Provider>
  );
}

const BareContext = createContext(false);

function ClaimPanelBody({
  listCardId,
  isSold,
  claims,
  onOpenCart,
  currency,
  onSoldChange,
}: {
  listCardId: number;
  isSold: boolean;
  claims: ListClaimsApi;
  onOpenCart: () => void;
  currency: string;
  onSoldChange?: (listCardId: number, sold: boolean) => void;
}) {
  const view = claims.view;
  const state: ClaimCardState | undefined = claims.stateOf(listCardId);
  const [selling, setSelling] = useState(false);
  const { tx, lang } = useI18n();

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
    if (
      !window.confirm(
        tx(
          `¿Quitar la venta a ${name}? La carta vuelve a estar a la venta.`,
          `Remove the sale to ${name}? The card goes back on sale.`
        )
      )
    )
      return;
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
            title={tx("¿A quién se la vendiste?", "Who did you sell it to?")}
            submitLabel={tx("Guardar comprador", "Save buyer")}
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
                <HandCoins className="h-4 w-4" aria-hidden /> {tx("¿A quién se la vendiste?", "Who did you sell it to?")}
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
            title={tx("Vendida a…", "Sold to…")}
            submitLabel={tx("Marcar vendida", "Mark sold")}
            busy={claims.busy === `sell-${listCardId}`}
            currency={currency}
            onSubmit={sell}
            onCancel={() => setSelling(false)}
          />
        ) : (
          <>
            <p className="text-[15px] text-oh-ink">
              {state?.reserved
                ? tx(`Reservada para ${state.names[0] ?? "ti"}`, `Reserved for ${state.names[0] ?? "you"}`)
                : state?.review
                  ? tx(
                      "Pagada: Mercado Pago está revisando el pago (no se suelta hasta que lo apruebe o lo rechace)",
                      "Paid: Mercado Pago is reviewing the payment (it isn't released until it's approved or declined)"
                    )
                  : state?.paying
                    ? tx("Alguien la está pagando ahorita", "Someone is paying for it right now")
                    : tx("A la venta", "For sale")}
            </p>
            {free ? (
              <Button variant="secondary" size="sm" onClick={() => setSelling(true)} className="self-start">
                <HandCoins className="h-4 w-4" aria-hidden /> {tx("Vendida a…", "Sold to…")}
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
          <Check className="h-5 w-5" aria-hidden /> {tx("Pagada · ¡es tuya!", "Paid · it's yours!")}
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
          <Clock className="h-5 w-5" aria-hidden /> {tx("Tu pago está en revisión", "Your payment is in review")}
        </p>
        <p className="text-sm leading-relaxed text-oh-subtle">
          <b>{tx("No pagues otra vez.", "Don't pay again.")}</b>{" "}
          {tx(
            "Si Mercado Pago lo aprueba, la carta es tuya; si lo rechaza, no se te cobra y vuelve a la venta. Mientras, nadie más puede comprarla.",
            "If Mercado Pago approves it, the card is yours; if it's declined, you're not charged and it goes back on sale. Meanwhile, no one else can buy it."
          )}
        </p>
        {token ? (
          <a href={`/pago/${token}`} className="self-start text-sm font-semibold text-oh-ink underline underline-offset-4">
            {tx("Ver mi pago", "View my payment")}
          </a>
        ) : null}
      </Box>
    );
  }

  // La estoy pagando (carrito): se guarda unos minutos.
  if (mine?.status === "ACTIVE") {
    const left = timeLeft(mine.expiresAt, undefined, lang);
    const overdue = timeLeft(mine.expiresAt) === "vencido";
    return (
      <Box>
        <p className="flex items-center gap-2 text-base font-semibold text-oh-ok">
          <Lock className="h-5 w-5" aria-hidden /> {tx("Te la guardamos mientras pagas", "We're holding it while you pay")}
        </p>
        {overdue ? (
          <p className="text-sm text-oh-subtle">
            {tx("Estamos confirmando con Mercado Pago si alcanzó a pagarse.", "We're checking with Mercado Pago whether the payment went through.")}
          </p>
        ) : left ? (
          <p className="text-sm text-oh-subtle">
            {tx("Quedan", "")} <span className="font-oh-mono tabular-nums text-oh-ink">{left}</span>
            {tx("; si no se paga, se libera.", " left; if it isn't paid, it's released.")}
          </p>
        ) : null}
        {claims.cartToken ? (
          <a
            href={`/pago/${claims.cartToken}`}
            className="oh-press mt-1 flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-oh-primary text-base font-semibold text-oh-on-primary hover:brightness-110"
          >
            <Lock className="h-4 w-4" aria-hidden /> {tx("Volver al pago", "Back to payment")}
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
          <Lock className="h-4 w-4" aria-hidden /> {tx("Reservada · no está a la venta", "Reserved · not for sale")}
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
            ? tx(
                "Alguien ya la pagó y Mercado Pago está revisando el pago. Si no lo aprueba, vuelve a la venta.",
                "Someone already paid for it and Mercado Pago is reviewing the payment. If it's not approved, it goes back on sale."
              )
            : tx(
                "Alguien la está pagando ahorita. Si no termina, se libera en unos minutos.",
                "Someone is paying for it right now. If they don't finish, it's released in a few minutes."
              )}
        </p>
        {inCart ? (
          <button
            type="button"
            onClick={() => claims.removeFromCart(listCardId)}
            className="self-start text-sm font-semibold text-oh-subtle underline-offset-4 hover:text-oh-ink hover:underline"
          >
            {tx("Quitar de mi carrito", "Remove from my cart")}
          </button>
        ) : null}
      </Box>
    );
  }

  // Comprar = dorado (Tema Ohara: el dorado es para las acciones de dinero). Al agregarla, los botones cambian con una
  // entrada suave (dueño 2026-12-22: «súper limpia… que vaya súper profesional»).
  return (
    <Box>
      {inCart ? (
        // «En tu carrito» ya lo dice la etiqueta junto al código: aquí solo cambian los botones (con entrada suave).
        <div key="in-cart" className="oh-rise flex w-full flex-col gap-2">
          <div className="flex w-full gap-2">
            <Button variant="gold" size="lg" onClick={onOpenCart} className="min-w-0 flex-[2] px-4">
              <ShoppingCart className="h-5 w-5 shrink-0" aria-hidden />
              <span className="truncate">{tx("Ver carrito", "View cart")}</span>
              <span className="font-oh-mono tabular-nums">({claims.cart.length})</span>
            </Button>
            <Button variant="secondary" size="lg" onClick={() => claims.removeFromCart(listCardId)} className="flex-1 px-4">
              <X className="h-4 w-4" aria-hidden /> {tx("Quitar", "Remove")}
            </Button>
          </div>
        </div>
      ) : (
        <div key="add" className="flex w-full flex-col gap-2">
          <Button
            variant="gold"
            size="lg"
            block
            onClick={() => claims.addToCart(listCardId)}
            disabled={claims.cart.length >= 60}
          >
            <ShoppingCart className="h-5 w-5" aria-hidden /> {tx("Agregar al carrito", "Add to cart")}
          </Button>
          <p className="text-center text-xs text-oh-subtle">
            {tx("Pagas al momento con tarjeta o saldo de Mercado Pago.", "Pay right away with a card or Mercado Pago balance.")}
          </p>
        </div>
      )}
      <ErrorLine message={claims.error} />
    </Box>
  );
}

const VIA_LABEL: Record<SoldBuyer["via"], { es: string; en: string }> = {
  mystery: { es: "Mystery", en: "Mystery" },
  carpeta: { es: "Pagó en la carpeta", en: "Paid in the folder" },
  mano: { es: "Vendida a mano", en: "Sold by hand" },
};

const money = (price: number | null, currency: string | null, locale = "es-MX") =>
  price == null
    ? null
    : new Intl.NumberFormat(locale, { style: "currency", currency: currency === "MXN" ? "MXN" : "USD" }).format(price);

const when = (iso: string | null, locale = "es-MX") =>
  iso
    ? new Date(iso).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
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
  const { tx, locale } = useI18n();
  return (
    <>
      <Eyebrow>
        {buyers.length > 1
          ? tx(`Vendida ${buyers.length} veces`, `Sold ${buyers.length} times`)
          : tx("Vendida a", "Sold to")}
      </Eyebrow>
      {buyers.length ? (
        <div className="flex w-full flex-col divide-y divide-oh-border">
          {buyers.map((buyer, i) => {
            const meta = [
              buyer.via === "mystery" && buyer.poolId
                ? `Mystery · pool #${buyer.poolId}`
                : tx(VIA_LABEL[buyer.via].es, VIA_LABEL[buyer.via].en),
              when(buyer.at, locale),
              money(buyer.price, buyer.currency, locale),
            ].filter(Boolean);
            const packing =
              buyer.packing === "pending"
                ? { text: tx("Por empacar", "To pack"), tone: "warn" as const }
                : buyer.packing === "packed"
                  ? { text: tx("Empacada", "Packed"), tone: "neutral" as const }
                  : buyer.packing === "shipped"
                    ? { text: tx("Enviada", "Shipped"), tone: "ok" as const }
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
                    <Undo2 className="h-4 w-4" aria-hidden /> {tx("Quitar venta", "Remove sale")}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-oh-subtle">{tx("Cargando…", "Loading…")}</p>
      )}
      {buyers.length > 1 ? (
        <p className="text-sm font-semibold text-oh-warn">
          {tx("Ojo: la carpeta tiene esta fila una vez.", "Heads up: the folder has this row only once.")}
        </p>
      ) : null}
    </>
  );
}

function Box({ children }: { children: React.ReactNode }) {
  const bare = useContext(BareContext);
  return (
    // El visor se cierra al tocar el fondo: aquí no.
    <div
      className={
        bare
          ? "flex w-full flex-col gap-2.5 text-left"
          : "flex w-full flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4 text-left shadow-oh-xs"
      }
      onClick={(event) => event.stopPropagation()}
    >
      {children}
    </div>
  );
}

function ErrorLine({ message }: { message: string | null }) {
  return message ? <p className="rounded-xl bg-oh-live-soft px-3 py-2 text-sm font-semibold text-oh-live">{message}</p> : null;
}
