import { useEffect, useMemo, useState } from "react";
import { fillTanda, type TandaPlace } from "@/lib/chests/tanda";

const KEY = "ohara-tanda";

export type Who = { customerId: number; name: string; avatarUrl: string | null };
type Draft = {
  /** De qué live es: en otro se empieza de cero. */
  live: string | null;
  places: TandaPlace[];
  /** A quién quité: no vuelve hasta la siguiente tanda. */
  out: number[];
  /** Los que puse yo, con su nombre: pueden no estar en la fila. */
  hand: Who[];
};
const empty = (live: string | null): Draft => ({ live, places: [], out: [], hand: [] });

function read(): Draft | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Draft> | null;
    return saved && Array.isArray(saved.places) && Array.isArray(saved.out) && Array.isArray(saved.hand) ? { live: saved.live ?? null, places: saved.places, out: saved.out, hand: saved.hand } : null;
  } catch {
    return null;
  }
}

/**
 * La tanda que se está armando (dueño 2026-12-27): se llena sola con los primeros de la fila y los sigue cuando la fila se mueve
 * (lib/chests/tanda.ts). Lo que acomoda el dueño se recuerda en este navegador hasta «Darles acceso»; el servidor la vuelve a acomodar ahí.
 */
export function useTanda(live: string | null, line: number[], size: number) {
  const [saved, setSaved] = useState<Draft>(() => read() ?? empty(live));
  const lineKey = line.join();
  const draft = useMemo(() => {
    const base = saved.live === live ? saved : empty(live);
    return { ...base, places: fillTanda({ places: base.places, line: lineKey ? lineKey.split(",").map(Number) : [], out: base.out, size }) };
  }, [saved, live, lineKey, size]);
  // Lo que se movió solo también se guarda: quien ya estaba no cambia de lugar cuando la fila se vuelve a mover.
  const text = JSON.stringify(draft);
  useEffect(() => {
    setSaved((prev) => (JSON.stringify(prev) === text ? prev : (JSON.parse(text) as Draft)));
    try {
      localStorage.setItem(KEY, text);
    } catch {
      // Sin espacio o en privado: solo no se recuerda al recargar.
    }
  }, [text]);

  const { places, out, hand } = draft;
  const change = (next: Partial<Draft>) => setSaved({ ...draft, ...next });
  return {
    places,
    out,
    hand,
    /** ¿Se ve distinta a como la llenó la fila? */
    touched: out.length > 0 || places.some((p) => p?.keep),
    reset: () => setSaved(empty(live)),
    /** Los intercambia (o lo pasa a un lugar libre). */
    swap: (from: number, to: number) => {
      const next = [...places];
      [next[from], next[to]] = [next[to], next[from]];
      change({ places: next });
    },
    /** Lo pone el dueño: la fila no lo mueve. Quien estaba ahí queda fuera de esta tanda. */
    put: (color: number, who: Who) => {
      const before = places[color];
      change({
        places: places.map((p, i) => (i === color ? { id: who.customerId, keep: true } : p)),
        out: [...out.filter((id) => id !== who.customerId), ...(before ? [before.id] : [])],
        hand: [...hand.filter((h) => h.customerId !== who.customerId), who],
      });
    },
    /** Lo quita: entra el que sigue. Regresa cómo deshacerlo. */
    skip: (color: number) => {
      const before = draft;
      const gone = places[color];
      if (!gone) return () => {};
      change({ places: places.map((p, i) => (i === color ? null : p)), out: [...out, gone.id] });
      return () => setSaved(before);
    },
  };
}
