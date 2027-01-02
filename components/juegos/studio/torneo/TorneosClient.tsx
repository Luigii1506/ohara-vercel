"use client";

import { useState } from "react";
import { DoorOpen, Plus, Swords, Trophy } from "lucide-react";
import { Builder } from "@/components/juegos/studio/torneo/Builder";
import { Running } from "@/components/juegos/studio/torneo/Running";
import { useTorneos, type TorneosState } from "@/components/juegos/studio/torneo/useTorneos";
import { dayLabel } from "@/components/juegos/studio/shared";
import { STUDIO_FOCUS, StudioBadge, StudioBanner, StudioButton, StudioCard, StudioChips, StudioEmpty, StudioPage, StudioToolbar } from "@/components/studio/ui";
import { formatText } from "@/lib/chests/torneo/bracket";
import { cn } from "@/lib/utils";

/**
 * Studio → Juegos → Torneos (dueño 2027-01-01): armar uno con la gente que compró fichas en un live, jugarlo y ver los de antes. Todo se guarda solo.
 */
export default function TorneosClient() {
  const torneos = useTorneos();
  const { board, error, act, view, busy } = torneos;
  const [past, setPast] = useState(false);
  if (!board) return <StudioPage>{error ? <StudioBanner tone="danger">{error}</StudioBanner> : <div className="h-64 animate-pulse rounded-st-lg bg-st-muted" />}</StudioPage>;

  const { open } = board;
  const now = board.list.filter((t) => t.status !== "DONE" || t.id === open?.id);
  const done = board.list.filter((t) => t.status === "DONE");
  const create = (open: boolean) => void act("new", { open }).then((ok) => ok && setPast(false));
  const tab = past || !open ? "past" : open.id;
  return (
    <StudioPage>
      <StudioToolbar
        className="max-sm:flex-col-reverse max-sm:flex-nowrap max-sm:items-stretch"
        left={
          board.list.length ? (
            <StudioChips<number | string>
              label="Torneos"
              value={tab}
              onChange={(next) => {
                setPast(next === "past");
                if (next !== "past") view(Number(next));
              }}
              options={[...now.map((t) => ({ value: t.id, label: `${t.name}${t.status === "ACTIVE" ? " · jugándose" : t.status === "DRAFT" ? " · por empezar" : ""}` })), ...(done.length || !open ? [{ value: "past", label: "Pasados", count: done.length }] : [])]}
            />
          ) : null
        }
        right={
          <span className="flex flex-wrap gap-2">
            <StudioButton disabled={busy} title="Empieza vacío: entra quien escriba !torneo en el chat y tenga ficha" onClick={() => create(true)}>
              <DoorOpen className="h-4 w-4" /> Torneo abierto
            </StudioButton>
            <StudioButton variant={open?.status === "DRAFT" || open?.status === "ACTIVE" ? "secondary" : "primary"} disabled={busy} title="Con la gente que compró fichas en el último live" onClick={() => create(false)}>
              <Plus className="h-4 w-4" /> Nuevo torneo
            </StudioButton>
          </span>
        }
      />
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      {!board.ready ? <StudioBanner tone="danger">Falta conectar las mesas (JUEGOS_URL).</StudioBanner> : null}
      {tab === "past" ? (
        <Past
          torneos={torneos}
          onOpen={(id) => {
            view(id);
            setPast(false);
          }}
        />
      ) : open!.status === "DRAFT" ? (
        <Builder key={open!.id} torneos={torneos} open={open!} />
      ) : (
        <Running key={open!.id} torneos={torneos} open={open!} />
      )}
    </StudioPage>
  );
}

function Past({ torneos, onOpen }: { torneos: TorneosState; onOpen: (id: number) => void }) {
  const done = torneos.board!.list.filter((t) => t.status === "DONE");
  return (
    <StudioCard>
      {done.length ? (
        <ul className="divide-y divide-st-border-soft">
          {done.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => onOpen(t.id)} className={cn("flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-st-hover", STUDIO_FOCUS)}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-st-gold-soft text-st-gold-ink">
                  <Trophy className="h-4 w-4" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold text-st-ink">{t.name}</span>
                  <span className="truncate text-[13px] text-st-subtle">{`${dayLabel(t.at)} · ${t.people} personas · ${formatText(t.size, t.team).es}`}</span>
                </span>
                {t.champions.length ? <StudioBadge tone="gold" title={t.champions.map((name) => `@${name}`).join(", ")}>{t.champions.length > 1 ? `@${t.champions[0]} y ${t.champions.length - 1} más` : `@${t.champions[0]}`}</StudioBadge> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <StudioEmpty icon={Swords} title="Todavía no hay torneos" description="Crea uno con «Nuevo torneo»: la gente que compró fichas en el live ya viene puesta. Con «Torneo abierto» empieza vacío y entran con !torneo." />
      )}
    </StudioCard>
  );
}
