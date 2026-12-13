"use client";

import { useEffect, useState } from "react";
import { Check, Clock, Hand, Loader2, Lock, X } from "lucide-react";
import type { ClaimCardState } from "@/lib/lists/claims";
import type { ClaimProfile, ListClaimsApi } from "./useListClaims";

/**
 * Debajo del precio en el visor de la carta: apartar, anotarse en la espera
 * o quitar el apartado. Ya apartada: "Pagar" (todo lo que tengo apartado) ahí mismo. La primera vez pide nombre (y contacto opcional); el
 * navegador lo recuerda para las siguientes.
 */
export function ClaimPanel({
  listCardId,
  isSold,
  claims,
  isLoggedIn,
}: {
  listCardId: number;
  isSold: boolean;
  claims: ListClaimsApi;
  isLoggedIn: boolean;
}) {
  const view = claims.view;
  const state: ClaimCardState | undefined = claims.stateOf(listCardId);
  const [form, setForm] = useState<ClaimProfile | null>(null);

  useEffect(() => {
    setForm(null);
    claims.clearError();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listCardId]);

  if (!view || isSold) return null;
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
          {state.names.length ? `Apartada por ${state.names.join(", ")}` : "Sin apartar"}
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

  if (mine) {
    const waiting = mine.status === "WAITING";
    return (
      <Box>
        <p className={`flex items-center justify-center gap-2 text-base font-bold ${waiting ? "text-sky-300" : "text-emerald-300"}`}>
          {waiting ? <Clock className="h-5 w-5" /> : <Check className="h-5 w-5" />}
          {waiting ? `Estás #${mine.position ?? "?"} en la lista de espera` : "La tienes apartada"}
        </p>
        {!waiting && quote?.canPay && quote.totalMxn != null ? (
          <button
            type="button"
            disabled={paying}
            onClick={pay}
            className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#009EE3] text-base font-bold text-white shadow-lg hover:bg-[#008ACB] disabled:opacity-70"
          >
            {paying ? <Loader2 className="h-5 w-5 animate-spin" /> : <Lock className="h-4 w-4" />}
            Pagar {quote.count > 1 ? `mis ${quote.count} cartas` : "ahora"} ·{" "}
            {new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(quote.totalMxn)} MXN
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

  if (state?.reserved && !mine) {
    return (
      <Box>
        <p className="flex items-center justify-center gap-2 text-sm font-semibold text-amber-200">
          <Lock className="h-4 w-4" /> Reservada para {state.names[0] ?? "el dueño"} · no se puede apartar
        </p>
      </Box>
    );
  }

  const startClaim = () => {
    if (claims.profile.name.trim()) void claims.claim(listCardId, claims.profile);
    else setForm({ ...claims.profile });
  };

  return (
    <Box>
      {!available && state ? (
        <p className="mb-2 text-sm text-amber-200">
          Apartada por <b>{state.names.join(", ") || "alguien"}</b>
          {state.waiting ? ` · ${state.waiting} en espera` : ""}
        </p>
      ) : null}

      {form ? (
        <form
          className="flex w-full flex-col gap-2 text-left"
          onSubmit={(event) => {
            event.preventDefault();
            if (!form.name.trim()) return;
            void claims.claim(listCardId, { name: form.name.trim(), contact: form.contact.trim() }).then((ok) => {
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
          {!isLoggedIn && view.guestLimit ? (
            <p className="text-[11px] text-white/60">
              Sin cuenta puedes apartar hasta {view.guestLimit} cartas. Este navegador recuerda tus apartados.
            </p>
          ) : null}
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
              {available ? "Apartar" : "Anotarme"}
            </button>
          </div>
        </form>
      ) : (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={startClaim}
            className={`inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 text-base font-black uppercase tracking-wide shadow-lg disabled:opacity-60 ${
              available ? "bg-amber-400 text-slate-950 hover:bg-amber-300" : "bg-sky-500 text-white hover:bg-sky-400"
            }`}
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : available ? <Hand className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
            {available ? "Apartar esta carta" : "Anotarme en la lista de espera"}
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
      )}
      <ErrorLine message={claims.error} />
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
