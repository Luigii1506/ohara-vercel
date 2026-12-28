"use client";

import { useEffect, useMemo, useState } from "react";
import { Zap } from "lucide-react";
import { ensurePerson } from "@/components/customers/useFindPeople";
import { DrawerFrame } from "@/components/juegos/studio/DrawerFrame";
import { GamePick, Group, LevelPick, SizePick, Switch } from "@/components/juegos/studio/parts";
import { PersonOption, nobody, usePeople, type Pick } from "@/components/juegos/studio/people";
import { errorText } from "@/components/juegos/studio/shared";
import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { StudioBanner, StudioButton, StudioSearchInput, StudioSegmented } from "@/components/studio/ui";
import { sizesOf, type GameKey, type GameLevel } from "@/lib/chests/rules";

/**
 * Juego rápido (dueño 2026-12-27: «una persona de la mesa 4 ya se quiere ir y me pidió gastar su ficha en un juego de 1»): sale antes que las
 * mesas y no mueve a nadie. Tú eliges quién, o lo ofreces en el stream y entran los más rápidos.
 */
export function QuickDrawer({ open, who, sala, onClose }: { open: boolean; /** Ya elegida al abrir (se tocó su nombre). */ who: number | null; sala: SalaState; onClose: () => void }) {
  const { board, busy, act, error, setError } = sala;
  const [game, setGame] = useState<GameKey>("cofres");
  const [level, setLevel] = useState<GameLevel | null>(null);
  const [how, setHow] = useState<"pick" | "fast">("pick");
  const [size, setSize] = useState(1);
  const [spend, setSpend] = useState(true);
  const [picked, setPicked] = useState<Pick[]>([]);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const { line, found } = usePeople(board, query, open && how === "pick");
  const start = useMemo(() => line.find((p) => p.customerId === who) ?? null, [line, who]);
  useEffect(() => {
    if (!open) return;
    setError(null);
    setQuery("");
    setLevel(null);
    setSpend(true);
    setPicked(start ? [start] : []);
    setHow("pick");
    // Solo al abrirlo: mientras está abierto, la fila se mueve y no debe borrar lo elegido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, who]);

  const max = sizesOf(game).at(-1)!;
  const min = sizesOf(game)[0];
  const choose = (next: GameKey) => {
    setGame(next);
    setLevel(null);
    const sizes = sizesOf(next);
    setSize(sizes.at(-1)!);
    setPicked((now) => now.slice(0, sizes.at(-1)));
  };
  const toggle = (p: Pick) => setPicked((now) => (now.some((x) => x.key === p.key) ? now.filter((x) => x.key !== p.key) : max === 1 ? [p] : now.length < max ? [...now, p] : now));

  const listed = found ?? [...picked.filter((p) => !line.some((l) => l.key === p.key)), ...line];
  const broke = spend ? picked.filter((p) => !p.fichas) : [];
  const few = how === "pick" && picked.length < min;

  const go = async () => {
    setSaving(true);
    try {
      const ids = how === "pick" ? await Promise.all(picked.map((p) => p.customerId ?? ensurePerson({ key: p.key, customerId: null, name: p.name }))) : [];
      if (await act({ op: "quick", game, level, free: !spend, ...(how === "pick" ? { people: ids } : { size }) })) onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DrawerFrame
      open={open}
      title="Juego rápido"
      onClose={onClose}
      width="max-w-xl"
      footer={
        <>
          {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
          {broke.length ? <span className="text-[13px] text-st-warn-ink">{`${broke.map((p) => `@${p.name}`).join(", ")} no ${broke.length > 1 ? "tienen" : "tiene"} fichas. Apaga «Gasta su ficha» para regalarle el juego.`}</span> : null}
          <StudioButton variant="primary" size="lg" className="h-12 w-full text-base" disabled={busy || saving || few || broke.length > 0} onClick={() => void go()}>
            <Zap className="h-5 w-5" />
            {how === "fast" ? "Ofrecerlo en el stream" : few ? (min === 1 ? "Elige a alguien" : `Elige de ${min} a ${max}`) : "Preparar juego"}
          </StudioButton>
        </>
      }
    >
      <GamePick value={game} onChange={choose} />
      <Group label="¿Quién juega?">
        <StudioSegmented
          fullWidth
          value={how}
          onChange={setHow}
          options={[
            { value: "pick", label: "Tú eliges" },
            { value: "fast", label: "Los más rápidos" },
          ]}
        />
      </Group>
      {how === "fast" ? (
        <>
          <p className="text-[13px] text-st-subtle">Sale «¿Quién juega?» en el stream y en el teléfono de todos. {max === 1 ? "Juega la primera persona que lo toque." : "Entran los primeros que lo toquen."}</p>
          <SizePick game={game} value={size} onChange={setSize} />
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <StudioSearchInput value={query} onChange={setQuery} placeholder="Buscar @usuario" />
          <ul className="flex flex-col gap-1">
            {listed.map((p) => {
              const on = picked.some((x) => x.key === p.key);
              return <PersonOption key={p.key} person={p} on={on} disabled={!on && max > 1 && picked.length >= max} onClick={() => toggle(p)} />;
            })}
            {listed.length ? null : nobody(found !== null)}
          </ul>
        </div>
      )}
      <LevelPick key={game} game={game} value={level} onChange={setLevel} />
      <Switch label="Gasta su ficha" hint={spend ? "Usa una de sus fichas y gana Berries." : "Es un regalo: conserva sus fichas y su lugar. No da Berries."} checked={spend} onChange={setSpend} />
    </DrawerFrame>
  );
}
