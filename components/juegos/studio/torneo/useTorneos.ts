"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorText } from "@/components/juegos/studio/shared";
import type { TorneoBoard, TorneoOpen } from "@/lib/chests/torneo";
import { remake, withoutPeople, type TorneoConfig } from "@/lib/chests/torneo/bracket";

type Body = Record<string, unknown>;
const BUSY_MS = 2000;
const IDLE_MS = 8000;

async function api(query: string, body?: Body): Promise<TorneoBoard> {
  const res = await fetch(`/api/admin/torneos${query}`, { cache: "no-store", ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error || "Algo falló");
  return json as TorneoBoard;
}

/** Los torneos para Studio. Cada cambio se guarda al momento y uno tras otro: tocar rápido no deja uno encima de otro. */
export function useTorneos() {
  const [board, setBoard] = useState<TorneoBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  /** El que se está viendo; null = el que toque. */
  const wanted = useRef<number | null>(null);
  const turn = useRef(0);
  const line = useRef<Promise<unknown>>(Promise.resolve());
  /** Cuántos cambios faltan de guardarse: solo el último dice cómo quedó, para que lo que se acaba de quitar no regrese un momento. */
  const left = useRef(0);

  const load = useCallback(async () => {
    const mine = turn.current;
    try {
      const next = await api(wanted.current ? `?id=${wanted.current}` : "");
      if (mine !== turn.current) return;
      setBoard(next);
      setError(null);
    } catch (e) {
      if (mine === turn.current) setError(errorText(e));
    }
  }, []);

  // Jugándose o pasando lista: cada rato llega alguien.
  const live = board?.open?.status === "ACTIVE" || Boolean(board?.open?.status === "DRAFT" && board.open.config.roll?.open);
  useEffect(() => {
    const again = () => document.visibilityState === "visible" && void load();
    again();
    const timer = window.setInterval(again, live ? BUSY_MS : IDLE_MS);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
    };
  }, [load, live]);

  /** true = quedó. */
  const act = useCallback((op: string, body: Body = {}) => {
    turn.current += 1;
    left.current += 1;
    setPending((n) => n + 1);
    const run = line.current.then(async () => {
      try {
        const next = await api("", { op, id: wanted.current, ...body });
        turn.current += 1;
        wanted.current = next.open?.id ?? null;
        if (left.current === 1) setBoard(next);
        setError(null);
        return true;
      } catch (e) {
        setError(errorText(e));
        turn.current += 1;
        void load();
        return false;
      } finally {
        left.current -= 1;
        setPending((n) => n - 1);
      }
    });
    line.current = run;
    return run;
  }, [load]);

  const openId = board?.open?.id ?? null;
  useEffect(() => {
    if (openId !== null) wanted.current = openId;
  }, [openId]);

  /** Los ajustes se ven cambiados desde que se tocan. */
  const set = useCallback(
    (config: Partial<TorneoConfig>, name?: string) => {
      setBoard((now) => (now?.open ? { ...now, open: { ...now.open, name: name ?? now.open.name, config: { ...now.open.config, ...config } } } : now));
      return act("set", { config, ...(name === undefined ? {} : { name }) });
    },
    [act],
  );
  /** Sacar gente: la llave se ve rehecha desde que se toca, también si se toca a varias seguidas. */
  const drop = useCallback(
    (ids: number[]) => {
      setBoard((now) => (now?.open ? { ...now, open: remake(withoutPeople(now.open, ids), (n) => Math.floor(Math.random() * n)) } : now));
      return act("drop", { customerIds: ids });
    },
    [act],
  );
  const view = useCallback(
    (id: number | null) => {
      turn.current += 1;
      wanted.current = id;
      void load();
    },
    [load],
  );
  return { board, error, setError, busy: pending > 0, act, set, drop, view };
}
export type TorneosState = ReturnType<typeof useTorneos>;
export type { TorneoOpen };
