"use client";

import { useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PENDING_REWARDS_KEY } from "@/components/oh/shell/PendingRewards";
import type { LinkStatus, StartInitial } from "@/lib/start/types";

/** Con el id de la cuenta: si alguien más entra en este teléfono nunca ve lo de otra persona. */
const linkStatusKey = (userId: string | null) => ["perfil-vincular", userId] as const;

/**
 * En qué paso va. Arranca con lo que ya sabía el servidor y luego manda la sesión del navegador (al entrar con Google en la
 * ventanita, el paso 1 se marca solo). Esperando su «!cuenta» pregunta seguido: cada 4 s con la ventana abierta.
 */
export function useStart(initial: StartInitial, watching: boolean) {
  const { data: session, status } = useSession();
  const queryClient = useQueryClient();
  const known = status === "loading" ? Boolean(initial) : Boolean(session?.user);
  const query = useQuery({
    queryKey: linkStatusKey(session?.user?.id ?? null),
    queryFn: async () => {
      const res = await fetch("/api/perfil/vincular", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      return (await res.json()) as LinkStatus;
    },
    enabled: status === "authenticated",
    initialData: initial?.status,
    staleTime: 30_000,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: (q) => (q.state.data?.pending ? (watching ? 4_000 : 30_000) : false),
    retry: 1,
  });
  const link = known ? (query.data ?? null) : null;

  // Acaba de quedar vinculada: el punto dorado del menú y /perfil se ponen al día.
  const linked = Boolean(link?.linked);
  const before = useRef(linked);
  useEffect(() => {
    if (linked && !before.current) void queryClient.invalidateQueries({ queryKey: PENDING_REWARDS_KEY });
    before.current = linked;
  }, [linked, queryClient]);

  const name = (session?.user?.name ?? initial?.name ?? "").trim().split(/\s+/)[0] ?? "";
  return { account: known, name, link, refresh: async () => void (await query.refetch()) };
}

export type StartState = ReturnType<typeof useStart>;
