"use client";

import { useEffect, useState } from "react";
import { Check, Clock, Hand, Loader2, Lock, LogIn, ShoppingCart, X } from "lucide-react";
import type { ClaimCardState, SoldBuyer } from "@/lib/lists/claims";
import { timeLeft, type ClaimProfile, type ListClaimsApi } from "./useListClaims";

const mxn = (value: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(value);

/**
 * Debajo del precio en el visor de la carta.
 *
 *   - Todos (con o sin cuenta): «Agregar al carrito» y pagar al momento.
 *   - Con cuenta, además: «Apartar 72 h» (o anotarse en la espera). Si no se
 *     paga en 72 h el apartado se suelta solo.
 *   - Sin cuenta: link para iniciar sesión y apartar.
 *
 * Ya apartada: "Pagar" (todo lo que tengo apartado) ahí mismo. La primera vez
 * que aparta pide nombre (y contacto opcional); el navegador lo recuerda.
 */
export function ClaimPanel({
  listCardId,
  isSold,
  claims,
  isLoggedIn,
  onOpenCart,
}: {
  listCardId: number;
  isSold: boolean;
  claims: ListClaimsApi;
  isLoggedIn: boolean;
  onOpenCart: () => void;
}) {
  const view = claims.view;
  const state: ClaimCardState | undefined = claims.stateOf(listCardId);
  const [form, setForm] = useState<ClaimProfile | null>(null);

  useEffect(() => {
    setForm(null);
    claims.clearError();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listCardId]);

  if (!view) return null;
  if (isSold) return view.isOwner ? <SoldBox buyers={view.sold?.[listCardId] ?? []} /> : null;
  const mine = state?.mine;
  const held = state?.held ?? 0;
  const quantity = state?.quantity ?? 1;
  const available = held < quantity;
  const busy = claims.busy === `claim-${listCardId}` || (mine ? claims.busy === `cancel-${mine.id}` : false);
  const quote = view.myQuote;
  const paying = claims.busy === "pay-mine";
  const pay = async () => {
    const token = await claims.payMine();
    if (token) window.location.href = `/pago/${token}`;
  };

  if (view.isOwner) {
    if (!state) return null;
    return (
      <Box>
        <p className="text-sm text-white/90">
          {state.names.length ? `Apartada por ${state.names.join(", ")}` : state.paying ? "Alguien la está pagando" : "Sin apartar"}
          {state.waiting ? ` · ${state.waiting} en espera` : ""}
        </p>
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

  // La estoy pagando (carrito): se guarda unos minutos.
  if (mine?.status === "ACTIVE" && mine.kind === "cart") {
    const left = timeLeft(mine.expiresAt);
    return (
      <Box>
        <p className="flex items-center justify-center gap-2 text-base font-bold text-emerald-300">
          <Lock className="h-5 w-5" /> Te la guardamos mientras pagas
        </p>
        {left ? <p className="mt-0.5 text-xs text-white/70">Quedan {left}; si no se paga, se libera.</p> : null}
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

  if (mine) {
    const waiting = mine.status === "WAITING";
    const left = waiting ? null : timeLeft(mine.expiresAt);
    return (
      <Box>
        <p className={`flex items-center justify-center gap-2 text-base font-bold ${waiting ? "text-sky-300" : "text-emerald-300"}`}>
          {waiting ? <Clock className="h-5 w-5" /> : <Check className="h-5 w-5" />}
          {waiting ? `Estás #${mine.position ?? "?"} en la lista de espera` : "La tienes apartada"}
        </p>
        {left ? (
          <p className="mt-0.5 text-xs text-white/70">
            Págala en <b className="text-white">{left}</b> o se libera sola.
          </p>
        ) : null}
        {!waiting && quote?.canPay && quote.totalMxn != null ? (
          <button
            type="button"
            disabled={paying}
            onClick={pay}
            className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#009EE3] text-base font-bold text-white shadow-lg hover:bg-[#008ACB] disabled:opacity-70"
          >
            {paying ? <Loader2 className="h-5 w-5 animate-spin" /> : <Lock className="h-4 w-4" />}
            Pagar {quote.count > 1 ? `mis ${quote.count} cartas` : "ahora"} · {mxn(quote.totalMxn)} MXN
          </button>
        ) : null}
        <button
          type="button"
          disabled={busy}
          onClick={() => claims.cancel(mine.id)}
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/25 hover:bg-white/20 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
          {waiting ? "Salir de la espera" : "Quitar apartado"}
        </button>
        <ErrorLine message={claims.error} />
      </Box>
    );
  }

  if (!view.enabled) return null;

  if (state?.reserved) {
    return (
      <Box>
        <p className="flex items-center justify-center gap-2 text-sm font-semibold text-amber-200">
          <Lock className="h-4 w-4" /> Reservada para {state.names[0] ?? "el dueño"} · no está a la venta
        </p>
      </Box>
    );
  }

  const loginHref = `/login?callbackUrl=${encodeURIComponent(
    typeof window === "undefined" ? "/" : `${window.location.pathname}${window.location.search}`
  )}`;
  const inCart = claims.inCart(listCardId);
  const startClaim = () => {
    if (claims.profile.name.trim()) void claims.claim(listCardId, claims.profile);
    else setForm({ ...claims.profile });
  };

  // Ocupada por otro: con cuenta se puede esperar; sin cuenta, solo verla.
  if (!available) {
    const payingNow = (state?.paying ?? 0) > 0 && !state?.names.length;
    return (
      <Box>
        <p className="text-sm text-amber-200">
          {payingNow ? (
            <>Alguien la está pagando ahorita. Si no termina, se libera en unos minutos.</>
          ) : (
            <>
              Apartada por <b>{state?.names.join(", ") || "alguien"}</b>
              {state?.waiting ? ` · ${state.waiting} en espera` : ""}
            </>
          )}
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
        {isLoggedIn ? (
          form ? (
            <NameForm form={form} setForm={setForm} busy={busy} label="Anotarme" onSubmit={(who) => claims.claim(listCardId, who)} />
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={startClaim}
              className="mt-2 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 text-sm font-black uppercase tracking-wide text-white shadow-lg hover:bg-sky-400 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clock className="h-4 w-4" />}
              Anotarme en la lista de espera
            </button>
          )
        ) : (
          <a href={loginHref} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 hover:underline">
            <LogIn className="h-3.5 w-3.5" /> Inicia sesión para anotarte en la espera
          </a>
        )}
        <ErrorLine message={claims.error} />
      </Box>
    );
  }

  return (
    <Box>
      {form ? (
        <NameForm form={form} setForm={setForm} busy={busy} label="Apartar 72 h" onSubmit={(who) => claims.claim(listCardId, who)} />
      ) : (
        <>
          {/* Carrito: para todos, se paga al momento. */}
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

          {/* Apartar: solo con cuenta. */}
          {isLoggedIn ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={startClaim}
                className="mt-2.5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 text-sm font-black uppercase tracking-wide text-slate-950 shadow-lg hover:bg-amber-300 disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Hand className="h-4 w-4" />}
                Apartar 72 h · pagar después
              </button>
              {claims.profile.name ? (
                <button
                  type="button"
                  onClick={() => setForm({ ...claims.profile })}
                  className="mt-1.5 block w-full text-center text-xs text-white/60 underline-offset-2 hover:underline"
                >
                  Como <b>{claims.profile.name}</b> · cambiar
                </button>
              ) : null}
            </>
          ) : (
            <a
              href={loginHref}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white ring-1 ring-white/20 hover:bg-white/20"
            >
              <LogIn className="h-3.5 w-3.5" /> ¿Pagar después? Inicia sesión para apartarla 72 h
            </a>
          )}
        </>
      )}
      <ErrorLine message={claims.error} />
    </Box>
  );
}

function NameForm({
  form,
  setForm,
  busy,
  label,
  onSubmit,
}: {
  form: ClaimProfile;
  setForm: (next: ClaimProfile | null) => void;
  busy: boolean;
  label: string;
  onSubmit: (who: ClaimProfile) => Promise<boolean>;
}) {
  return (
    <form
      className="flex w-full flex-col gap-2 text-left"
      onSubmit={(event) => {
        event.preventDefault();
        if (!form.name.trim()) return;
        void onSubmit({ name: form.name.trim(), contact: form.contact.trim() }).then((ok) => {
          if (ok) setForm(null);
        });
      }}
    >
      <label className="text-xs font-semibold text-white/80">
        Tu nombre o usuario del stream
        <input
          autoFocus
          value={form.name}
          maxLength={40}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
          placeholder="Ej. luffy_23"
          className="mt-1 h-11 w-full rounded-lg border border-white/20 bg-white px-3 text-base text-slate-900"
        />
      </label>
      <label className="text-xs font-semibold text-white/80">
        WhatsApp o usuario de Palmstreet <span className="font-normal text-white/50">(opcional)</span>
        <input
          value={form.contact}
          maxLength={80}
          onChange={(event) => setForm({ ...form, contact: event.target.value })}
          placeholder="Para avisarte cuando la cobremos"
          className="mt-1 h-11 w-full rounded-lg border border-white/20 bg-white px-3 text-base text-slate-900"
        />
      </label>
      <p className="text-[11px] text-white/60">Tienes 72 horas para pagarla; si no, se libera sola para alguien más.</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setForm(null)}
          className="h-11 flex-1 rounded-lg bg-white/10 text-sm font-semibold text-white ring-1 ring-white/25"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={!form.name.trim() || busy}
          className="flex h-11 flex-[2] items-center justify-center gap-2 rounded-lg bg-amber-400 text-sm font-black uppercase tracking-wide text-slate-950 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Hand className="h-4 w-4" />}
          {label}
        </button>
      </div>
    </form>
  );
}

const VIA_LABEL: Record<SoldBuyer["via"], string> = {
  mystery: "Mystery",
  carpeta: "Pagó en la carpeta",
  mano: "Marcada vendida a mano",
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
function SoldBox({ buyers }: { buyers: SoldBuyer[] }) {
  return (
    <Box>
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
    </Box>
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
