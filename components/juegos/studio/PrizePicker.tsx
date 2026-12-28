"use client";

import Link from "next/link";
import { Gift, X } from "lucide-react";
import { StudioButton, StudioEmpty, StudioIconButton } from "@/components/studio/ui";
import BaseDrawer from "@/components/ui/BaseDrawer";
import type { PrizeGroup } from "@/lib/chests/prizes";

export function PrizeThumb({ src }: { src: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" loading="lazy" className="h-14 w-10 shrink-0 rounded-[3px] bg-st-muted object-contain" /> : <span className="grid h-14 w-10 shrink-0 place-items-center rounded-[3px] bg-st-muted text-st-subtle"><Gift className="h-4 w-4" /></span>;
}

/** Elegir uno de los premios que ya están en Studio → Juegos → Premios: para una mesa o para quien ganó el live. */
export function PrizePicker({ title, stock, busy, onPick, onClose }: { title: string | null; stock: PrizeGroup[]; busy: boolean; onPick: (prizeId: number) => void; onClose: () => void }) {
  return (
    <BaseDrawer isOpen={title !== null} onClose={onClose} desktopModal desktopMaxWidth="max-w-lg">
      <div className="flex max-h-[80vh] flex-col gap-3 overflow-y-auto p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold text-st-ink">{title}</h2>
          <StudioIconButton label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" />
          </StudioIconButton>
        </div>
        <PrizeList stock={stock} busy={busy} onPick={onPick} />
      </div>
    </BaseDrawer>
  );
}

export function PrizeList({ stock, busy, onPick }: { stock: PrizeGroup[]; busy: boolean; onPick: (prizeId: number) => void }) {
  const free = stock.filter((g) => g.free.length);
  return free.length ? (
    <ul className="divide-y divide-st-border-soft">
      {free.map((group) => (
        <li key={group.key} className="flex items-center gap-3 py-2.5">
          <PrizeThumb src={group.card.image} />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-medium text-st-ink">{group.card.name}</span>
            <span className="text-xs text-st-subtle">{[group.card.code, `${group.free.length} libre${group.free.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}</span>
          </div>
          <StudioButton size="sm" disabled={busy} onClick={() => onPick(group.free[0])}>
            Elegir
          </StudioButton>
        </li>
      ))}
    </ul>
  ) : (
    <StudioEmpty
      icon={Gift}
      title="No hay premios libres"
      description="Agrega cartas o productos primero."
      action={
        <Link href="/studio/juegos/todos?ver=premios" className="font-semibold text-st-ink underline underline-offset-2">
          Ir a Premios
        </Link>
      }
    />
  );
}
