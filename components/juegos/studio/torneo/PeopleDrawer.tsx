"use client";

import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { ensurePerson } from "@/components/customers/useFindPeople";
import { DrawerFrame } from "@/components/juegos/studio/DrawerFrame";
import { PersonOption, usePeople, type Pick } from "@/components/juegos/studio/people";
import { errorText } from "@/components/juegos/studio/shared";
import { StudioBanner, StudioButton, StudioSearchInput } from "@/components/studio/ui";

/** Buscar a quien sea, haya comprado o no: varias para agregarlas, o una (`one`) para que entre en lugar de alguien. */
export function PeopleDrawer({ open, title, taken, room, one, onPick, onClose }: { open: boolean; title: string; /** Ya están. */ taken: number[]; room: number; one?: boolean; onPick: (customerIds: number[], people: { id: number; name: string; avatarUrl: string | null }[]) => Promise<void>; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Pick[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { found } = usePeople(null, query, open);
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setPicked([]);
    setError(null);
  }, [open]);

  const toggle = (p: Pick) => setPicked((now) => (now.some((x) => x.key === p.key) ? now.filter((x) => x.key !== p.key) : one ? [p] : [...now, p].slice(0, room)));
  const listed = (found ?? picked).filter((p) => p.customerId === null || !taken.includes(p.customerId));
  const already = (found ?? []).filter((p) => p.customerId !== null && taken.includes(p.customerId));
  const go = async () => {
    setSaving(true);
    try {
      const ids = await Promise.all(picked.map((p) => p.customerId ?? ensurePerson({ key: p.key, customerId: null, name: p.name })));
      await onPick(ids, picked.map((p, i) => ({ id: ids[i], name: p.name, avatarUrl: p.avatarUrl })));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <DrawerFrame
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
          <StudioButton variant="primary" size="lg" className="h-12 w-full text-base" disabled={saving || !picked.length} onClick={() => void go()}>
            <UserPlus className="h-5 w-5 shrink-0" />
            <span className="truncate">{!picked.length ? "Elige a alguien" : picked.length === 1 ? `${one ? "Que entre" : "Agregar a"} @${picked[0].name}` : `Agregar a ${picked.length} personas`}</span>
          </StudioButton>
        </>
      }
    >
      <div className="flex min-h-[240px] flex-col gap-2">
        {/* En el teléfono no: el teclado taparía la lista. */}
        <StudioSearchInput autoFocus={typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches} value={query} onChange={setQuery} placeholder="Buscar a cualquiera por su @usuario" />
        <ul className="flex flex-col gap-1">
          {listed.map((p) => (
            <PersonOption key={p.key} person={p} on={picked.some((x) => x.key === p.key)} hint={p.hint.replace(/^sin fichas( · )?/, "") || "Cliente"} onClick={() => toggle(p)} />
          ))}
          {already.map((p) => (
            <PersonOption key={p.key} person={p} on={false} disabled hint="Ya está en el torneo" onClick={() => undefined} />
          ))}
          {found && !found.length ? <li className="py-3 text-[13px] text-st-subtle">Nadie con ese nombre.</li> : null}
        </ul>
      </div>
    </DrawerFrame>
  );
}
