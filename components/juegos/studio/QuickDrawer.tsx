"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Zap } from "lucide-react";
import { ensurePerson, personHint, useFindPeople } from "@/components/customers/useFindPeople";
import { DrawerFrame } from "@/components/juegos/studio/DrawerFrame";
import { GamePick, Group, LevelPick, SizePick, Switch } from "@/components/juegos/studio/parts";
import { errorText, fichasLabel } from "@/components/juegos/studio/shared";
import type { SalaState } from "@/components/juegos/studio/useSalaBoard";
import { Avatar } from "@/components/live-stream/ui";
import { STUDIO_FOCUS, StudioBanner, StudioButton, StudioSearchInput, StudioSegmented } from "@/components/studio/ui";
import { sizesOf, type GameKey, type GameLevel } from "@/lib/chests/rules";
import { foldName } from "@/lib/customers/names";
import { cn } from "@/lib/utils";

type Pick = { key: string; name: string; avatarUrl: string | null; customerId: number | null; hint: string; here: boolean; fichas: number };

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
  const { people } = useFindPeople(query, open && how === "pick");

  const line = useMemo(
    () => (board?.line ?? []).map((t): Pick => ({ key: `c${t.customerId}`, customerId: t.customerId, name: t.name, avatarUrl: t.avatarUrl, here: t.here === "here", fichas: t.fichas, hint: [fichasLabel(t.fichas), t.here === "here" ? "adentro" : "no ha llegado"].join(" · ") })).sort((a, b) => Number(b.here) - Number(a.here)),
    [board],
  );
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

  // Escribiendo se busca a cualquiera; sin escribir, la fila.
  const q = foldName(query.replace(/^@+/, "").trim());
  const listed = q
    ? [
        ...line.filter((p) => foldName(p.name).includes(q)),
        ...people.filter((p) => !line.some((l) => l.customerId === p.customerId)).slice(0, 8).map((p): Pick => ({ key: p.customerId ? `c${p.customerId}` : p.key, customerId: p.customerId ?? null, name: p.name, avatarUrl: p.avatarUrl, here: false, fichas: 0, hint: `sin fichas · ${personHint(p)}` })),
      ]
    : [...picked.filter((p) => !line.some((l) => l.key === p.key)), ...line];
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
              return (
                <li key={p.key}>
                  <button type="button" aria-pressed={on} disabled={!on && max > 1 && picked.length >= max} onClick={() => toggle(p)} className={cn("flex w-full items-center gap-3 rounded-st border px-3 py-2 text-left disabled:opacity-45", STUDIO_FOCUS, on ? "border-st-gold bg-st-gold-soft" : "border-transparent hover:bg-st-hover")}>
                    <Avatar url={p.avatarUrl} name={p.name} size={32} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium text-st-ink">@{p.name}</span>
                      <span className={cn("truncate text-xs", p.here ? "text-st-ok-ink" : "text-st-subtle")}>{p.hint}</span>
                    </span>
                    {on ? <Check className="h-5 w-5 shrink-0 text-st-gold-ink" aria-hidden /> : null}
                  </button>
                </li>
              );
            })}
            {listed.length ? null : <li className="py-3 text-[13px] text-st-subtle">{q ? "Nadie con ese nombre." : "Todavía nadie tiene fichas. Búscalo por su usuario."}</li>}
          </ul>
        </div>
      )}
      <LevelPick key={game} game={game} value={level} onChange={setLevel} />
      <Switch label="Gasta su ficha" hint={spend ? "Usa una de sus fichas y gana Berries." : "Es un regalo: conserva sus fichas y su lugar. No da Berries."} checked={spend} onChange={setSpend} />
    </DrawerFrame>
  );
}
