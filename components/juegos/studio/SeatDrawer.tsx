"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { ensurePerson, personHint, personTitle, useFindPeople, type FoundPerson } from "@/components/customers/useFindPeople";
import { LeaveOptions } from "@/components/juegos/studio/RemoveDrawer";
import { turnNote } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { StudioButton, StudioIconButton, StudioSearchInput } from "@/components/studio/ui";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { SEAT_COLORS } from "@/lib/chests/rules";
import { foldName } from "@/lib/customers/names";
import type { Turn } from "@/lib/chests/tables";

export type SeatSpot = { color: number; who: { customerId: number; name: string; avatarUrl: string | null } | null };
type Spot = { group: string; color: number | null; turn?: Turn };

/**
 * Todo lo que se puede hacer con un lugar de la tanda, sin arrastrar (celular): cambiarlo con otro, poner a alguien de la fila, meter a
 * quien no está en ella (se le da 1 ficha) o dejarlo libre. Con `turn` es al revés: alguien de la fila quiere entrar y se elige por quién.
 */
export function SeatDrawer({
  spot,
  spots,
  queue,
  busy,
  onClose,
  onSwap,
  onPlace,
  onRemove,
  onExpel,
  onGive,
}: {
  spot: Spot | null;
  spots: SeatSpot[];
  queue: Turn[];
  busy: boolean;
  onClose: () => void;
  onSwap: (from: number, to: number) => void;
  onPlace: (color: number, customerId: number) => void;
  onRemove: (color: number) => void;
  /** Fuera de la fila: se queda sin fichas. */
  onExpel: (who: { customerId: number; name: string }) => void;
  /** No está en la fila: darle una ficha y sentarlo ahí. */
  onGive: (color: number, customerId: number) => void;
}) {
  const open = spot !== null;
  // Al cerrarse sigue enseñando lo mismo hasta que termina de irse.
  const last = useRef<{ spot: Spot; spots: SeatSpot[] } | null>(null);
  if (spot) last.current = { spot, spots };
  const shown = last.current;
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { people, ready, failed } = useFindPeople(query, open && spot.turn === undefined);
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setError(null);
  }, [open]);

  const color = shown?.spot.color ?? null;
  const turn = shown?.spot.turn;
  const who = color === null ? null : shown!.spots[color]?.who;
  const seated = useMemo(() => new Set((shown?.spots ?? []).flatMap((s) => (s.who ? [s.who.customerId] : []))), [shown]);
  const waiting = queue.filter((t) => !seated.has(t.customerId));
  const inQueue = waiting.filter((t) => !query.trim() || foldName(t.name).includes(foldName(query)) || people.some((p) => p.customerId === t.customerId));
  const listed = new Set([...Array.from(seated), ...waiting.map((t) => t.customerId)]);
  const others = people.filter((p) => p.customerId === null || !listed.has(p.customerId)).slice(0, 8);
  const done = (run: () => void) => () => {
    run();
    onClose();
  };
  // Puede que solo haya entrado al live: primero se le crea su ficha.
  const give = async (person: FoundPerson) => {
    setAdding(true);
    setError(null);
    try {
      onGive(color!, await ensurePerson(person));
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo");
    } finally {
      setAdding(false);
    }
  };
  const row = "flex items-center gap-2.5 px-5 py-2.5";

  return (
    <BaseDrawer isOpen={open} onClose={onClose} desktopModal desktopMaxWidth="max-w-md">
      <div className="flex max-h-[80vh] flex-col gap-4 overflow-y-auto py-5">
        <div className="flex items-start justify-between gap-3 px-5">
          <h2 className="text-lg font-semibold text-st-ink">{turn ? `¿Por quién entra @${turn.name}?` : who ? `@${who.name}` : "¿Quién entra?"}</h2>
          <StudioIconButton label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>

        {turn || who ? (
          <section className="flex flex-col gap-2 px-5">
            {turn ? null : <h3 className="text-[13px] font-semibold text-st-text">Cambiar de lugar con</h3>}
            <div className="grid grid-cols-2 gap-2">
              {shown!.spots
                .filter((s) => s.color !== color)
                .map((s) => (
                  <button
                    key={s.color}
                    type="button"
                    disabled={busy}
                    onClick={done(() => (turn ? onPlace(s.color, turn.customerId) : onSwap(color!, s.color)))}
                    className="flex min-h-12 min-w-0 items-center gap-2 rounded-st-md border border-st-border px-2.5 py-1.5 text-left text-sm font-medium text-st-ink transition-colors hover:border-st-gold hover:bg-st-hover"
                  >
                    <i className="h-7 w-1.5 shrink-0 rounded-full" style={{ background: SEAT_COLORS[s.color] }} />
                    {s.who ? <Avatar url={s.who.avatarUrl} name={s.who.name} size={24} /> : null}
                    <span className="truncate">{s.who ? `@${s.who.name}` : "Lugar libre"}</span>
                  </button>
                ))}
            </div>
          </section>
        ) : null}

        {turn ? null : (
          <section className="flex flex-col gap-2">
            <div className="flex flex-col gap-2 px-5">
              {who ? <h3 className="text-[13px] font-semibold text-st-text">Que entre otra persona</h3> : null}
              <StudioSearchInput value={query} onChange={setQuery} placeholder="Busca a cualquiera por su @usuario" />
            </div>
            <ol className="divide-y divide-st-border-soft">
              {inQueue.map((t) => (
                <li key={t.customerId} className={row}>
                  <Avatar url={t.avatarUrl} name={t.name} size={28} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium text-st-ink">@{t.name}</span>
                    <span className="truncate text-xs text-st-subtle">{turnNote(t)}</span>
                  </div>
                  <StudioButton size="sm" disabled={busy} onClick={done(() => onPlace(color!, t.customerId))}>
                    Elegir
                  </StudioButton>
                </li>
              ))}
              {others.map((p) => (
                <li key={p.key} className={row}>
                  <Avatar url={p.avatarUrl} name={p.name} size={28} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium text-st-ink">{personTitle(p)}</span>
                    <span className="truncate text-xs text-st-subtle">{personHint(p) || "No tiene ficha"}</span>
                  </div>
                  <StudioButton size="sm" disabled={busy || adding} onClick={() => void give(p)}>
                    Darle ficha y elegir
                  </StudioButton>
                </li>
              ))}
            </ol>
            {inQueue.length || others.length ? null : (
              <p className="px-5 text-[13px] text-st-subtle">{query.trim().length < 2 ? "No hay nadie más en la fila. Busca a quien quieras y le das su ficha aquí mismo." : failed ? "Sin conexión. Reintentando…" : ready ? "Nadie con ese nombre ha entrado al live." : "Buscando…"}</p>
            )}
            {error ? <p className="px-5 text-[13px] text-st-live-ink">{error}</p> : null}
          </section>
        )}

        {who ? (
          <section className="flex flex-col gap-2 border-t border-st-border-soft px-5 pt-4">
            <h3 className="text-[13px] font-semibold text-st-text">Quitar a @{who.name}</h3>
            <LeaveOptions busy={busy} onSkip={done(() => onRemove(color!))} onExpel={done(() => onExpel(who))} />
          </section>
        ) : null}
      </div>
    </BaseDrawer>
  );
}
