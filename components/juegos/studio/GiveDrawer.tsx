"use client";

import { useEffect, useState } from "react";
import { Ticket } from "lucide-react";
import { ensurePerson } from "@/components/customers/useFindPeople";
import { DrawerFrame } from "@/components/juegos/studio/DrawerFrame";
import { PersonOption, nobody, usePeople, type Pick } from "@/components/juegos/studio/people";
import { errorText, fichasLabel } from "@/components/juegos/studio/shared";
import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { StudioBanner, StudioButton, StudioChips, StudioSearchInput } from "@/components/studio/ui";
import { FICHA_DAYS } from "@/lib/chests/rules";

const COUNTS = [1, 2, 3, 5, 10];

/**
 * Dar fichas a quien sea (dueño 2026-12-29: «quiero poder agregar fichas a cualquier usuario y la conserve»). No es lo mismo que sentarlo en una
 * mesa: esa ficha es para esa mesa y se va si lo quitas; estas son suyas.
 */
export function GiveDrawer({ open, sala, onClose }: { open: boolean; sala: SalaState; onClose: () => void }) {
  const { board, busy, act, error, setError } = sala;
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Pick[]>([]);
  const [count, setCount] = useState(1);
  const [saving, setSaving] = useState(false);
  const { line, found } = usePeople(board, query, open);
  useEffect(() => {
    if (!open) return;
    setError(null);
    setQuery("");
    setPicked([]);
    setCount(1);
  }, [open, setError]);

  const toggle = (p: Pick) => setPicked((now) => (now.some((x) => x.key === p.key) ? now.filter((x) => x.key !== p.key) : [...now, p]));
  const listed = found ?? [...picked.filter((p) => !line.some((l) => l.key === p.key)), ...line];
  const many = picked.length > 1;
  const who = many ? `${picked.length} personas` : `@${picked[0]?.name}`;

  const go = async () => {
    setSaving(true);
    try {
      const customerIds = await Promise.all(picked.map((p) => p.customerId ?? ensurePerson({ key: p.key, customerId: null, name: p.name })));
      const text = many ? `Le diste ${fichasLabel(count)} a cada quien: ${picked.map((p) => `@${p.name}`).join(", ")}.` : `Le diste ${fichasLabel(count)} a ${who}.`;
      if (await act({ op: "ficha_give", customerIds, count }, (res) => ({ text, undo: { op: "ficha_take", ids: res.ids } }))) onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DrawerFrame
      open={open}
      title="Dar fichas"
      onClose={onClose}
      footer={
        <>
          {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-st-text">{many ? "Cuántas a cada quien" : "Cuántas"}</span>
            <StudioChips label="Cuántas fichas" value={count} onChange={setCount} options={COUNTS.map((n) => ({ value: n, label: String(n) }))} />
          </div>
          <StudioButton variant="primary" size="lg" className="h-12 w-full text-base" disabled={busy || saving || !picked.length} onClick={() => void go()}>
            <Ticket className="h-5 w-5 shrink-0" />
            <span className="truncate">{saving ? "Dando…" : picked.length ? `Dar ${fichasLabel(count)} a ${who}` : "Elige a alguien"}</span>
          </StudioButton>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <p className="text-[13px] text-st-subtle">Son suyas por {FICHA_DAYS} días, para cualquier juego: se guardan aunque hoy no juegue.</p>
        {/* En el teléfono no: el teclado taparía la lista. */}
        <StudioSearchInput autoFocus={typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches} value={query} onChange={setQuery} placeholder="Buscar a cualquiera por su @usuario" />
        <ul className="flex flex-col gap-1">
          {listed.map((p) => (
            <PersonOption key={p.key} person={p} on={picked.some((x) => x.key === p.key)} onClick={() => toggle(p)} />
          ))}
          {listed.length ? null : nobody(found !== null)}
        </ul>
      </div>
    </DrawerFrame>
  );
}
