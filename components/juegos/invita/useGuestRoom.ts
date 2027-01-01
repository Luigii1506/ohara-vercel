"use client";

import { useCallback, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ask } from "@/components/juegos/useSala";
import type { GuestBoard } from "@/lib/chests/invita";

const URL = "/api/admin/juegos/invita";
const KEY = ["juego-privada"] as const;
/** Con una sala abierta se ve al momento quién llegó. */
const POLL_MS = 2000;

/** La sala privada del admin (lib/chests/invita.ts). `on` = es un admin. */
export function useGuestRoom(on: boolean) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Lo que se pidió antes de un cambio ya no cuenta. */
  const turn = useRef(0);
  const { data } = useQuery({
    queryKey: KEY,
    enabled: on,
    queryFn: async () => {
      const mine = turn.current;
      const board = await ask<GuestBoard>({}, URL);
      return mine === turn.current ? board : (queryClient.getQueryData<GuestBoard>(KEY) ?? board);
    },
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => (query.state.data?.room && query.state.data.room.status !== "DONE" ? POLL_MS : false),
    retry: 1,
  });
  /** Hace algo y enseña cómo quedó. false = no se pudo (`error` dice por qué). */
  const act = useCallback(
    async (body: Record<string, unknown>) => {
      setBusy(true);
      setError(null);
      turn.current += 1;
      try {
        const board = await ask<GuestBoard>(body, URL);
        turn.current += 1;
        queryClient.setQueryData(KEY, board);
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        void queryClient.invalidateQueries({ queryKey: KEY });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [queryClient],
  );
  const look = useCallback(async () => {
    const board = await ask<GuestBoard>({}, URL);
    queryClient.setQueryData(KEY, board);
    return board;
  }, [queryClient]);
  return { board: data ?? null, busy, error, setError, act, look };
}
export type GuestRoomState = ReturnType<typeof useGuestRoom>;
