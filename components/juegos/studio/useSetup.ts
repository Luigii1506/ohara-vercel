import { useCallback, useEffect, useRef, useState } from "react";
import { chestApi, errorText } from "@/components/juegos/studio/shared";
import type { ChestSettings } from "@/lib/chests";
import type { chestsOnAir } from "@/lib/chests/obs";

export type GamesOnAir = NonNullable<Awaited<ReturnType<typeof chestsOnAir>>>;
type Setup = { settings: ChestSettings; onAir: GamesOnAir | null };

/** Ajustes de los juegos y cómo salen en OBS: «Reglas» y «En el stream». Se ve el cambio al instante y se guarda solo. */
export function useSetup() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Guardando: lo que llega del servidor en ese momento es viejo. */
  const saving = useRef(0);

  const load = useCallback(async () => {
    try {
      const next = await chestApi<Setup>("?setup=1");
      if (!saving.current) setSetup(next);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => document.visibilityState === "visible" && !saving.current && void load(), 10_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const send = async (change: (prev: Setup) => Setup, body: Record<string, unknown>) => {
    setSetup((prev) => prev && change(prev));
    saving.current += 1;
    let failed: string | null = null;
    try {
      await chestApi("", body);
    } catch (e) {
      failed = errorText(e);
    }
    saving.current -= 1;
    if (!saving.current) await load();
    setError(failed);
  };
  return {
    setup,
    error,
    save: (patch: Partial<ChestSettings>) => send((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }), { op: "settings", ...patch }),
    obs: (patch: Partial<Pick<GamesOnAir, "auto" | "sound" | "box">> & { playId?: null }) =>
      send((prev) => ({ ...prev, onAir: prev.onAir && { ...prev.onAir, ...patch, ...("playId" in patch ? { tableId: null } : {}) } }), { op: "obs", ...patch }),
  };
}
