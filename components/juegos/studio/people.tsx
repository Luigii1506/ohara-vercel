"use client";

import { useMemo } from "react";
import { Check } from "lucide-react";
import { personHint, useFindPeople } from "@/components/customers/useFindPeople";
import { fichasLabel } from "@/components/juegos/studio/shared";
import { Avatar } from "@/components/live-stream/ui";
import { STUDIO_FOCUS } from "@/components/studio/ui";
import type { SalaBoard } from "@/lib/chests/sala";
import { foldName } from "@/lib/customers/names";
import { cn } from "@/lib/utils";

export type Pick = { key: string; name: string; avatarUrl: string | null; customerId: number | null; hint: string; here: boolean; fichas: number };

/** Para elegir gente: la fila de juegos (primero quien está adentro) y, escribiendo, cualquiera, aunque no tenga fichas. */
export function usePeople(board: SalaBoard | null, query: string, open: boolean) {
  const { people } = useFindPeople(query, open);
  const line = useMemo(
    () => (board?.line ?? []).map((t): Pick => ({ key: `c${t.customerId}`, customerId: t.customerId, name: t.name, avatarUrl: t.avatarUrl, here: t.here === "here", fichas: t.fichas, hint: [fichasLabel(t.fichas), t.here === "here" ? "adentro" : "no ha llegado", ...(t.rest ? ["en espera"] : [])].join(" · ") })).sort((a, b) => Number(b.here) - Number(a.here)),
    [board],
  );
  const q = foldName(query.replace(/^@+/, "").trim());
  const found = q
    ? [
        ...line.filter((p) => foldName(p.name).includes(q)),
        ...people.filter((p) => !line.some((l) => l.customerId === p.customerId)).slice(0, 8).map((p): Pick => ({ key: p.customerId ? `c${p.customerId}` : p.key, customerId: p.customerId ?? null, name: p.name, avatarUrl: p.avatarUrl, here: false, fichas: 0, hint: ["sin fichas", personHint(p)].filter(Boolean).join(" · ") })),
      ]
    : null;
  return { line, /** null = no ha escrito nada. */ found };
}

export function PersonOption({ person, on, hint = person.hint, disabled, className, onClick }: { person: Pick; on: boolean; hint?: string; disabled?: boolean; className?: string; onClick: () => void }) {
  return (
    <li className={className}>
      <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick} className={cn("flex w-full items-center gap-3 rounded-st border px-3 py-2 text-left disabled:opacity-45", STUDIO_FOCUS, on ? "border-st-gold bg-st-gold-soft" : "border-transparent hover:bg-st-hover")}>
        <Avatar url={person.avatarUrl} name={person.name} size={32} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium text-st-ink">@{person.name}</span>
          <span className={cn("truncate text-xs", person.here ? "text-st-ok-ink" : "text-st-subtle")}>{hint}</span>
        </span>
        {on ? <Check className="h-5 w-5 shrink-0 text-st-gold-ink" aria-hidden /> : null}
      </button>
    </li>
  );
}
export const nobody = (typed: boolean) => <li className="py-3 text-[13px] text-st-subtle">{typed ? "Nadie con ese nombre." : "Todavía nadie tiene fichas. Búscalo por su usuario."}</li>;
