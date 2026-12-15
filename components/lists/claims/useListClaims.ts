"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClaimCardState, ClaimsView, OwnerClaimOp } from "@/lib/lists/claims";
import type { CartQuote } from "@/lib/lists/checkoutTypes";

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
 *
 * Carrito (con o sin cuenta): las cartas que quiero pagar al momento viven en
 * este navegador (`ohara-cart-<carpeta>`); el servidor solo las bloquea al
 * tocar «Pagar». Al pagar se recuerda qué había (`ohara-cart-pay-<carpeta>`):
 * si regresa a la carpeta sin pagar, ese pago se cancela, las cartas se
 * sueltan y vuelven a su carrito, como estaba.
 */

const KEY_STORAGE = "ohara-claim-key";
const PROFILE_STORAGE = "ohara-claim-profile";
const RECOVERY_PARAM = "apartados";
const POLL_MS = 5000;
const KEY_RE = /^[A-Za-z0-9_-]{20,100}$/;
const CART_STORAGE = (listId: number) => `ohara-cart-${listId}`;
const CART_MAX = 60;
const CART_PAY_STORAGE = (listId: number) => `ohara-cart-pay-${listId}`;

type CartPayment = { token: string; ids: number[] };

/** El carrito que está pagando (o el token solo, formato viejo). */
function readCartPayment(listId: number): CartPayment | null {
  try {
    const raw = localStorage.getItem(CART_PAY_STORAGE(listId));
    if (!raw) return null;
    if (/^[A-Za-z0-9_-]{16,64}$/.test(raw)) return { token: raw, ids: [] };
    const parsed = JSON.parse(raw);
    if (typeof parsed?.token !== "string" || !/^[A-Za-z0-9_-]{16,64}$/.test(parsed.token)) return null;
    const ids = Array.isArray(parsed.ids) ? parsed.ids.filter((n: unknown) => Number.isInteger(n) && (n as number) > 0) : [];
    return { token: parsed.token, ids: ids.slice(0, CART_MAX) };
  } catch {
    return null;
  }
}

function clearCartPayment(listId: number) {
  try {
    localStorage.removeItem(CART_PAY_STORAGE(listId));
  } catch {
    /* sin storage */
  }
}

function readCart(listId: number): number[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CART_STORAGE(listId)) || "[]");
    return Array.isArray(raw) ? raw.filter((n) => Number.isInteger(n) && n > 0).slice(0, CART_MAX) : [];
  } catch {
    return [];
  }
}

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
  const [cart, setCartState] = useState<number[]>([]);
  /** El último link de pago del carrito (solo si el pago sigue en proceso en Mercado Pago). */
  const [cartToken, setCartToken] = useState<string | null>(null);
  /** Sube cada vez que un pago abandonado regresa sus cartas al carrito (para abrirlo). */
  const [cartRestored, setCartRestored] = useState(0);
  const keyRef = useRef<string>("");
  const refreshRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    setRecovered(adoptRecoveryKey());
    keyRef.current = readKey();
    setProfileState(readProfile());
  }, []);

  // Carrito de esta carpeta (y al día si se cambia en otra pestaña).
  useEffect(() => {
    if (!listId) return;
    setCartState(readCart(listId));
    const payment = readCartPayment(listId);
    setCartToken(payment?.token ?? null);
    if (payment) {
      // Regresó sin pagar: se cancela ese pago, se sueltan las cartas y vuelven al carrito.
      void fetch(`/api/pago/${payment.token}/presence`, {
        method: "POST",
        cache: "no-store",
        body: JSON.stringify({ state: "cancel" }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { result?: string; listCardIds?: number[] } | null) => {
          if (!json?.result) return; // sin red: se intenta la próxima vez
          if (json.result === "paying") return; // pago en revisión: "Volver al pago" sigue a la mano
          clearCartPayment(listId);
          setCartToken(null);
          if (json.result === "released") {
            const back = payment.ids.length ? payment.ids : json.listCardIds ?? [];
            if (back.length) {
              const merged = Array.from(new Set([...back, ...readCart(listId)])).slice(0, CART_MAX);
              setCartState(merged);
              try {
                localStorage.setItem(CART_STORAGE(listId), JSON.stringify(merged));
              } catch {
                /* sin storage */
              }
              setCartRestored((n) => n + 1);
            }
          }
          void refreshRef.current();
        })
        .catch(() => {});
    }
    const onStorage = (event: StorageEvent) => event.key === CART_STORAGE(listId) && setCartState(readCart(listId));
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [listId]);

  const setCart = useCallback(
    (next: number[]) => {
      const clean = Array.from(new Set(next)).slice(0, CART_MAX);
      setCartState(clean);
      try {
        if (listId) localStorage.setItem(CART_STORAGE(listId), JSON.stringify(clean));
      } catch {
        /* sin storage */
      }
    },
    [listId]
  );
  const inCart = useCallback((listCardId: number) => cart.includes(listCardId), [cart]);
  const addToCart = useCallback((listCardId: number) => setCart([...cart, listCardId]), [cart, setCart]);
  const removeFromCart = useCallback((listCardId: number) => setCart(cart.filter((id) => id !== listCardId)), [cart, setCart]);
  const clearCart = useCallback(() => setCart([]), [setCart]);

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
  refreshRef.current = refresh;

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

  /** El carrito en pesos y qué se puede comprar (no bloquea nada). */
  const quoteCart = useCallback(
    async (ids: number[]): Promise<CartQuote | null> => {
      if (!listId || !ids.length) return null;
      const res = await fetch(`/api/lists/${listId}/cart/quote`, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "x-claim-key": keyRef.current || readKey() },
        body: JSON.stringify({ listCardIds: ids }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || `Error ${res.status}`);
      return json as CartQuote;
    },
    [listId]
  );

  /** «Pagar» del carrito: bloquea las cartas unos minutos y devuelve el token del link de pago. */
  const payCart = useCallback(
    async (who: ClaimProfile) => {
      setProfile(who);
      let token: string | null = null;
      const ok = await run("pay-cart", async () => {
        const res = await fetch(`/api/lists/${listId}/cart`, {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json", "x-claim-key": keyRef.current || readKey() },
          body: JSON.stringify({ listCardIds: cart, name: who.name, contact: who.contact }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) throw new Error(json?.error || `Error ${res.status}`);
        token = json?.token ?? null;
        return {};
      });
      if (ok && token) {
        // Ya quedaron bloqueadas a su nombre: el carrito se vacía, pero se recuerda
        // qué tenía para regresárselo si vuelve sin pagar.
        const payment: CartPayment = { token, ids: cart };
        setCart([]);
        setCartToken(token);
        try {
          localStorage.setItem(CART_PAY_STORAGE(listId as number), JSON.stringify(payment));
        } catch {
          /* sin storage */
        }
      }
      return ok ? token : null;
    },
    [cart, listId, run, setProfile, setCart]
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
    cart,
    inCart,
    addToCart,
    removeFromCart,
    clearCart,
    quoteCart,
    payCart,
    cartToken,
    cartRestored,
  };
}

export type ListClaimsApi = ReturnType<typeof useListClaims>;

/** Etiqueta para pintar sobre la carta (carpeta, cuadrícula, tabla). */
export type ClaimBadge = { label: string; tone: "held" | "mine" | "waiting" | "cart" };

export function claimBadgeOf(state: ClaimCardState | undefined, inCart = false): ClaimBadge | null {
  if (state?.mine?.status === "PAID") return { label: "Tuya", tone: "mine" };
  if (state?.mine?.status === "ACTIVE") return { label: state.mine.kind === "cart" ? "Pagando" : "Tuya", tone: "mine" };
  if (state?.mine?.status === "WAITING") return { label: `Espera #${state.mine.position ?? "?"}`, tone: "waiting" };
  if (state && state.held >= state.quantity) {
    return { label: (state.paying ?? 0) >= state.quantity ? "Vendiéndose" : "Apartada", tone: "held" };
  }
  if (inCart) return { label: "En tu carrito", tone: "cart" };
  return null;
}

/** "71 h", "3 h 20 min", "12 min": cuánto le queda a un apartado o a un carrito. */
export function timeLeft(expiresAt: string | null | undefined, now = Date.now()): string | null {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - now;
  if (!Number.isFinite(ms)) return null;
  if (ms <= 0) return "vencido";
  const min = Math.ceil(ms / 60_000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h >= 10) return `${h} h`;
  const rest = min % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}
