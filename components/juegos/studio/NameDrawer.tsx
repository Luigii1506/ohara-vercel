"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { ensurePerson, personHint, personTitle, useFindPeople, type FoundPerson } from "@/components/customers/useFindPeople";
import { Avatar } from "@/components/live-stream/ui";
import { StudioButton, StudioIconButton, StudioSearchInput } from "@/components/studio/ui";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { SEAT_COLORS, testName } from "@/lib/chests/rules";

export type NameTarget = { tableId: number; color: number; name: string };

/**
 * Mesa de prueba: de quién es cada lugar (dueño 2026-12-26: «elegir al usuario de mis clientes para que aparezca el nombre»). Solo cambia
 * lo que se ve, nombre y foto: no le da ficha ni cuenta como partida suya, y su link sigue siendo el mismo.
 */
export function NameDrawer({ target, busy, onClose, onPick }: { target: NameTarget | null; busy: boolean; onClose: () => void; onPick: (who: { customerId: number } | { name: string } | null) => void }) {
  const open = target !== null;
  // Al cerrarse sigue enseñando lo mismo hasta que termina de irse.
  const last = useRef<NameTarget | null>(null);
  if (target) last.current = target;
  const seat = last.current;
  const [query, setQuery] = useState("");
  const { people, failed } = useFindPeople(query, open);
  useEffect(() => {
    if (open) setQuery("");
  }, [open]);
  const found = people.slice(0, 8);
  const typed = query.replace(/^@+/, "").trim();
  const pick = (who: Parameters<typeof onPick>[0]) => () => {
    onPick(who);
    onClose();
  };
  // Si solo había entrado al live se le crea su ficha; si no se puede, al menos sale su nombre.
  const pickPerson = async (person: FoundPerson) => {
    const customerId = await ensurePerson(person).catch(() => null);
    pick(customerId ? { customerId } : { name: person.name })();
  };
  const row = "flex items-center gap-2.5 px-5 py-2.5";

  return (
    <BaseDrawer isOpen={open} onClose={onClose} desktopModal desktopMaxWidth="max-w-md">
      <div className="flex max-h-[80vh] flex-col gap-4 overflow-y-auto py-5">
        <div className="flex items-start justify-between gap-3 px-5">
          <div className="flex min-w-0 flex-col">
            <h2 className="flex min-w-0 items-center gap-2 text-lg font-semibold text-st-ink">
              <i className="h-3 w-3 shrink-0 rounded-full" style={{ background: SEAT_COLORS[seat?.color ?? 0] }} />
              <span className="truncate">¿Quién es {seat ? testName(seat.color) : ""}?</span>
            </h2>
            <p className="text-[13px] text-st-subtle">Solo cambia el nombre y la foto. Su link es el mismo y no gasta ficha.</p>
          </div>
          <StudioIconButton label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>
        <div className="px-5">
          <StudioSearchInput value={query} onChange={setQuery} placeholder="Busca en tus clientes o escribe un nombre" autoFocus />
        </div>
        {found.length || typed ? (
          <ul className="divide-y divide-st-border-soft">
            {found.map((p) => (
              <li key={p.key} className={row}>
                <Avatar url={p.avatarUrl} name={p.name} size={28} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-st-ink">{personTitle(p)}</span>
                  <span className="truncate text-xs text-st-subtle">{personHint(p)}</span>
                </div>
                <StudioButton size="sm" disabled={busy} onClick={() => void pickPerson(p)}>
                  Elegir
                </StudioButton>
              </li>
            ))}
            {typed ? (
              <li className={row}>
                <Avatar url={null} name={typed} size={28} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-st-ink">{typed}</span>
                  <span className="truncate text-xs text-st-subtle">Solo este nombre, sin ser cliente</span>
                </div>
                <StudioButton size="sm" disabled={busy} onClick={pick({ name: typed })}>
                  Usar
                </StudioButton>
              </li>
            ) : null}
          </ul>
        ) : null}
        {failed ? <p className="px-5 text-[13px] text-st-subtle">No se pudo buscar en tus clientes. Puedes escribir el nombre.</p> : null}
        {seat && seat.name !== testName(seat.color) ? (
          <div className="px-5">
            <StudioButton variant="danger-ghost" disabled={busy} onClick={pick(null)}>
              Quitar nombre
            </StudioButton>
          </div>
        ) : null}
      </div>
    </BaseDrawer>
  );
}
