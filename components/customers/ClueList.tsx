import { AtSign, Mail, MapPin, Phone, UserRound } from "lucide-react";
import type { Clue, ClueKind } from "@/lib/customers/matching";

const ICON: Record<ClueKind, typeof Mail> = { email: Mail, phone: Phone, address: MapPin, person: UserRound, account: AtSign };

/** Lo que comparten dos fichas: «Misma dirección · Cluster isla blanca 42…». */
export default function ClueList({ clues }: { clues: Clue[] }) {
  return (
    <ul className="flex min-w-0 flex-col gap-0.5">
      {clues.map((clue) => {
        const Icon = ICON[clue.kind];
        return (
          <li key={clue.kind} className="flex min-w-0 items-center gap-1.5 text-xs text-st-subtle">
            <Icon className="h-3.5 w-3.5 shrink-0 text-st-info-ink" />
            <b className="shrink-0 font-medium text-st-text">{clue.label}</b>
            <span className="truncate" title={clue.detail}>
              {clue.detail}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
