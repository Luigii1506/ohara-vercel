"use client";

import { useEffect, useRef, useState } from "react";
import { chestApi, errorText } from "@/components/juegos/studio/shared";
import { isTableGame } from "@/lib/chests/rules";
import type { MesaView, SalaBoard } from "@/lib/chests/sala";

/** Lo que se espera a que su propio juego cargue. */
const LOAD_MS = 25_000;
const LOOK_MS = 600;

type Act = (body: Record<string, unknown>) => Promise<SalaBoard | true | null>;
/** El lugar del dueño, en la mesa donde dijo que él también juega. */
export const hostSeat = (table: MesaView) => table.seats.find((s) => s.host) ?? null;

/**
 * El dueño juega desde Studio (dueño 2026-12-29): al empezar, su juego se abre aquí mismo y la partida arranca en cuanto termina de cargar, para que
 * nadie empiece sin él. Si ya lo tiene abierto en su teléfono (/juegos), se empieza y ya. `game` = lo que tiene abierto aquí.
 */
export function useHostGame(board: SalaBoard | null, act: Act, load: () => Promise<unknown>, setError: (text: string | null) => void) {
  const [game, setGame] = useState<{ id: number; href: string } | null>(null);
  const [starting, setStarting] = useState(false);
  const latest = useRef({ board, game });
  latest.current = { board, game };
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);

  const open = (table: MesaView) => {
    const me = hostSeat(table);
    if (me?.href) setGame({ id: table.id, href: me.href });
  };
  const close = () => setGame(null);

  const start = async (table: MesaView) => {
    const me = hostSeat(table);
    // Los de una persona no tienen sala: se empieza y luego se abre.
    if (!me || me.ready || !isTableGame(table.game)) {
      const now = await act({ op: "table_start", id: table.id });
      if (me && !me.ready && now && now !== true) now.playing.filter((t) => t.id === table.id).forEach(open);
      return;
    }
    setStarting(true);
    setError(null);
    open(table);
    try {
      for (const until = Date.now() + LOAD_MS; ; ) {
        await new Promise((done) => window.setTimeout(done, LOOK_MS));
        // Lo cerró antes de empezar.
        if (!alive.current || latest.current.game?.id !== table.id) return;
        await load();
        const now = latest.current.board?.waiting.find((t) => t.id === table.id);
        // Empezó sola en cuanto entró, o se canceló.
        if (!now) return;
        if (hostSeat(now)?.ready) break;
        if (Date.now() > until) {
          close();
          return setError("Tu juego no terminó de cargar. Intenta otra vez.");
        }
      }
      if (await act({ op: "table_start", id: table.id })) return;
      // Las que empiezan solas pudieron arrancar en este mismo momento.
      const { sala } = await chestApi<{ sala: SalaBoard }>();
      if (sala.playing.some((t) => t.id === table.id)) setError(null);
      else close();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setStarting(false);
    }
  };

  return { game, starting, start, open, close };
}
