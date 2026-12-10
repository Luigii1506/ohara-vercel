"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClaimCardState, ClaimsView, OwnerClaimOp } from "@/lib/lists/claims";

/**
 * Apartados de una carpeta desde el navegador.
 *
 * Sin cuenta, el navegador guarda una llave aleatoria (localStorage) que se
 * manda en `x-claim-key`: así quien apartó sigue viendo y puede cancelar lo
 * suyo aunque refresque o vuelva otro día. Para otro dispositivo: el link
 * personal `?apartados=<llave>` (se guarda y se quita de la URL).
 *
 * Se refresca cada 5 s mientras la pestaña está visible, para que en pleno
 * stream todos vean al momento qué ya se apartó.
 */

const KEY_STORAGE = "ohara-claim-key";
const PROFILE_STORAGE = "ohara-claim-profile";
const RECOVERY_PARAM = "apartados";
const POLL_MS = 5000;
const KEY_RE = /^[A-Za-z0-9_-]{20,100}$/;

export type ClaimProfile = { name: string; contact: string };

const randomKey = () => {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};

function readKey(): string {
  try {
    const saved = localStorage.getItem(KEY_STORAGE);
    if (saved && KEY_RE.test(saved)) return saved;
    const key = randomKey();
    localStorage.setItem(KEY_STORAGE, key);
    return key;
  } catch {
    return randomKey(); // modo privado sin storage: dura lo que la pestaña
  }
}

function readProfile(): ClaimProfile {
  try {
    const raw = JSON.parse(localStorage.getItem(PROFILE_STORAGE) || "{}");
    return { name: typeof raw.name === "string" ? raw.name : "", contact: typeof raw.contact === "string" ? raw.contact : "" };
  } catch {
    return { name: "", contact: "" };
  }
}

/** Toma la llave del link personal (?apartados=…), la guarda y limpia la URL. */
function adoptRecoveryKey(): boolean {
  try {
    const url = new URL(window.location.href);
    const key = url.searchParams.get(RECOVERY_PARAM);
    if (!key) return false;
    url.searchParams.delete(RECOVERY_PARAM);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    if (!KEY_RE.test(key)) return false;
    localStorage.setItem(KEY_STORAGE, key);
    return true;
  } catch {
    return false;
  }
}

export function useListClaims(listId: number | null) {
  const [view, setView] = useState<ClaimsView | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfileState] = useState<ClaimProfile>({ name: "", contact: "" });
  const [recovered, setRecovered] = useState(false);
  const keyRef = useRef<string>("");

  useEffect(() => {
    setRecovered(adoptRecoveryKey());
    keyRef.current = readKey();
    setProfileState(readProfile());
  }, []);

  const request = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const res = await fetch(`/api/lists/${listId}/claims${path}`, {
        ...init,
        cache: "no-store",
        headers: {
          ...(init.body ? { "Content-Type": "application/json" } : {}),
          "x-claim-key": keyRef.current || readKey(),
        },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || `Error ${res.status}`);
      return json;
    },
    [listId]
  );

  const refresh = useCallback(async () => {
    if (!listId) return;
    try {
      setView(await request(""));
    } catch {
      // sin red / carpeta privada: se queda lo último que vimos
    }
  }, [listId, request]);

  useEffect(() => {
    if (!listId) return;
    void refresh();
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [listId, refresh]);

  /** Corre una acción y adopta la vista que devuelve. true si salió bien. */
  const run = useCallback(
    async (key: string, fn: () => Promise<{ view?: ClaimsView }>) => {
      setBusy(key);
      setError(null);
      try {
        const json = await fn();
        if (json?.view) setView(json.view);
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : "Algo salió mal");
        void refresh(); // lo que haya cambiado mientras (alguien la apartó primero)
        return false;
      } finally {
        setBusy(null);
      }
    },
    [refresh]
  );

  const setProfile = useCallback((next: ClaimProfile) => {
    setProfileState(next);
    try {
      localStorage.setItem(PROFILE_STORAGE, JSON.stringify(next));
    } catch {
      /* sin storage */
    }
  }, []);

  const claim = useCallback(
    (listCardId: number, who: ClaimProfile) => {
      setProfile(who);
      return run(`claim-${listCardId}`, () =>
        request("", { method: "POST", body: JSON.stringify({ listCardId, name: who.name, contact: who.contact }) })
      );
    },
    [request, run, setProfile]
  );

  const cancel = useCallback(
    (claimId: number) => run(`cancel-${claimId}`, () => request(`/${claimId}`, { method: "DELETE" })),
    [request, run]
  );

  const ownerOp = useCallback(
    (op: OwnerClaimOp, ids: number[], key = `${op}-${ids.join(",")}`) =>
      run(key, () => request("", { method: "PATCH", body: JSON.stringify({ op, ids }) })),
    [request, run]
  );

  const updateSettings = useCallback(
    (
      data: {
        claimsEnabled?: boolean;
        claimGuestLimit?: number | null;
        checkoutPassFee?: boolean;
      },
      key = "settings"
    ) => run(key, () => request("", { method: "PATCH", body: JSON.stringify(data) })),
    [request, run]
  );

  /** Dueño: link de pago con lo apartado de un comprador (reemplaza el pendiente). */
  const createCheckout = useCallback(
    async (buyerKey: string) => {
      let token: string | null = null;
      const ok = await run(`checkout-${buyerKey}`, async () => {
        const res = await fetch(`/api/lists/${listId}/checkouts`, {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json", "x-claim-key": keyRef.current || readKey() },
          body: JSON.stringify({ buyerKey }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) throw new Error(json?.error || `Error ${res.status}`);
        token = json?.checkout?.token ?? null;
        return json;
      });
      return ok ? token : null;
    },
    [listId, run]
  );

  /** Comprador: mi link de pago con lo que tengo apartado (lo reutiliza si sigue igual). */
  const payMine = useCallback(async () => {
    let token: string | null = null;
    const ok = await run("pay-mine", async () => {
      const res = await fetch(`/api/lists/${listId}/claims/checkout`, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "x-claim-key": keyRef.current || readKey() },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || `Error ${res.status}`);
      token = json?.token ?? null;
      return {};
    });
    return ok ? token : null;
  }, [listId, run]);

  /** Dueño: cancelar un link de pago. */
  const checkoutOp = useCallback(
    (checkoutId: number, op: "cancel") =>
      run(`checkout-${op}-${checkoutId}`, async () => {
        const res = await fetch(`/api/lists/${listId}/checkouts/${checkoutId}`, {
          method: "PATCH",
          cache: "no-store",
          headers: { "Content-Type": "application/json", "x-claim-key": keyRef.current || readKey() },
          body: JSON.stringify({ op }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) throw new Error(json?.error || `Error ${res.status}`);
        return json;
      }),
    [listId, run]
  );

  /** Link para ver estos apartados en otro dispositivo (lleva la llave). */
  const recoveryLink = useCallback(() => {
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set(RECOVERY_PARAM, keyRef.current || readKey());
    return url.toString();
  }, []);

  const stateOf = useCallback(
    (listCardId: number | null | undefined): ClaimCardState | undefined =>
      listCardId ? view?.cards[listCardId] : undefined,
    [view]
  );

  return {
    view,
    busy,
    error,
    clearError: () => setError(null),
    profile,
    setProfile,
    recovered,
    claim,
    cancel,
    ownerOp,
    updateSettings,
    createCheckout,
    payMine,
    checkoutOp,
    refresh,
    recoveryLink,
    stateOf,
  };
}

export type ListClaimsApi = ReturnType<typeof useListClaims>;

/** Etiqueta para pintar sobre la carta (carpeta, cuadrícula, tabla). */
export type ClaimBadge = { label: string; tone: "held" | "mine" | "waiting" };

export function claimBadgeOf(state: ClaimCardState | undefined): ClaimBadge | null {
  if (!state) return null;
  if (state.mine?.status === "ACTIVE" || state.mine?.status === "PAID") return { label: "Tuya", tone: "mine" };
  if (state.mine?.status === "WAITING") return { label: `Espera #${state.mine.position ?? "?"}`, tone: "waiting" };
  if (state.held >= state.quantity) return { label: "Apartada", tone: "held" };
  return null;
}
