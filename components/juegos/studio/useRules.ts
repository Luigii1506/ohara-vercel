"use client";

import { useRef, useState } from "react";
import type { Rules } from "@/components/juegos/studio/MesaRules";
import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { notRules, type GameKey } from "@/lib/chests/rules";

const NONE: Rules = { level: null, own: {} };

/**
 * Cambiar las reglas de un juego desde una mesa o un juego rápido: se ven al instante y quedan guardadas para siempre y para todos los admins (dueño 2026-12-31).
 * `mine` = lo que esa mesa ya traía distinto (las de antes de ese día): al tocar algo se guarda junto, para que quede lo que se está viendo.
 */
export function useRules({ act }: Pick<SalaState, "act">, game: GameKey, mine: Rules = NONE) {
  const [draft, setDraft] = useState<(Rules & { game: GameKey }) | null>(null);
  const latest = useRef(draft);
  /** Uno por uno y en orden; dice si se pudo guardar. */
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const now = draft?.game === game ? draft : null;
  const people = Object.keys(notRules(game, mine.own));
  const own = Object.fromEntries(Object.entries(mine.own).filter(([key]) => !people.includes(key)));
  const shown: Rules = now ?? { level: mine.level, own };

  const put = ({ level, own: changed = {} }: Partial<Rules>) => {
    const before = latest.current?.game === game ? latest.current : shown;
    // El tren guarda una dificultad por cada forma de manejar: al cambiar de forma sale la suya.
    const next = { game, level: level !== undefined ? level : changed.mode ? null : before.level, own: { ...before.own, ...changed } };
    latest.current = next;
    setDraft(next);
    queue.current = queue.current.then(async () => {
      const ok = (await act({ op: "rules_set", ...next })) !== null;
      if (latest.current === next) {
        setDraft((latest.current = null));
        queue.current = Promise.resolve(true); // si no se pudo, ya se ve lo que sí está guardado
      }
      return ok;
    });
  };
  return { shown, put, /** Espera a que se guarde lo último; false = no se pudo. */ saved: () => queue.current };
}
