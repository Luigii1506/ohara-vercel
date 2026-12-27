"use client";

import { useEffect, useRef, useState } from "react";
import type { FoundPerson } from "@/lib/customers/search";

/**
 * Buscar a cualquiera por su nombre de hoy o por uno que tuvo antes, directo en la base (lib/customers/search.ts). Nada de listas guardadas:
 * mientras el buscador está abierto se vuelve a preguntar solo, así quien acaba de escribir en el chat aparece sin borrar ni recargar.
 */
export type { FoundPerson };

const TYPE_MS = 120;
const AGAIN_MS = 2500;

export function useFindPeople(query: string, open = true) {
  const q = query.replace(/^@+/, "").trim();
  const active = open && q.length >= 2;
  const [state, setState] = useState<{ q: string; people: FoundPerson[] } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!active) {
      setState(null);
      setFailed(false);
      return;
    }
    const abort = new AbortController();
    let timer = 0;
    const ask = async () => {
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch(`/api/admin/customers?mode=find&q=${encodeURIComponent(q)}`, { cache: "no-store", signal: abort.signal });
          if (!res.ok) throw new Error();
          const json = (await res.json()) as { people: FoundPerson[] };
          if (abort.signal.aborted) return;
          setState({ q, people: json.people });
          setFailed(false);
        } catch {
          if (abort.signal.aborted) return;
          setFailed(true);
        }
      }
      timer = window.setTimeout(ask, AGAIN_MS);
    };
    timer = window.setTimeout(ask, TYPE_MS);
    return () => {
      abort.abort();
      window.clearTimeout(timer);
    };
  }, [q, active]);

  return {
    people: active ? state?.people ?? [] : [],
    /** Ya contestó para ESTO que está escrito (antes de eso, lo que se ve es de la letra anterior). */
    ready: active && state?.q === q,
    failed: active && failed,
  };
}

/** Su cliente; si solo había entrado al live, se le crea su ficha. */
export async function ensurePerson(person: Pick<FoundPerson, "key" | "customerId" | "name">): Promise<number> {
  if (person.customerId) return person.customerId;
  const res = await fetch("/api/admin/customers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key: person.key, name: person.name }),
  });
  const json = (await res.json().catch(() => null)) as { customerId?: number; error?: string } | null;
  if (!res.ok || !json?.customerId) throw new Error(json?.error ?? "No se pudo guardar a esa persona");
  return json.customerId;
}

const agoOf = (iso: string) => {
  const min = Math.floor((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return "ahorita";
  if (min < 60) return `hace ${min} min`;
  if (min < 24 * 60) return `hace ${Math.floor(min / 60)} h`;
  const days = Math.floor(min / (24 * 60));
  return days === 1 ? "ayer" : `hace ${days} días`;
};

/** Con @ solo si es su usuario del live (una cuenta web o de carpeta es un nombre). */
export const personTitle = (person: Pick<FoundPerson, "key" | "name">) => (/^(ps|tt):/.test(person.key) ? `@${person.name}` : person.name);

/** Lo que ayuda a saber que es la persona correcta: «Antes @viejo · en el live hace 2 min». */
export function personHint(person: FoundPerson): string {
  return [
    person.was ? `Antes @${person.was}` : null,
    person.aka,
    person.lastSeenAt ? `en el live ${agoOf(person.lastSeenAt)}` : null,
    person.customerId ? null : "solo ha entrado",
  ]
    .filter(Boolean)
    .join(" · ")
    .replace(/^./, (c) => c.toUpperCase());
}

/** El elegido con las flechas; se queda en la misma persona aunque la lista se vuelva a pedir. */
export function useListCursor(keys: string[], resetOn: string) {
  const [cursor, setCursor] = useState<string | null>(null);
  const last = useRef(resetOn);
  if (last.current !== resetOn) {
    last.current = resetOn;
    if (cursor !== null) setCursor(null);
  }
  const index = Math.max(0, cursor ? keys.indexOf(cursor) : 0);
  const move = (step: 1 | -1) => keys.length && setCursor(keys[(index + step + keys.length) % keys.length]);
  return { index, move, point: setCursor };
}
