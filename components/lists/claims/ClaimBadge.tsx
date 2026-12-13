import type { ClaimBadge } from "./useListClaims";

const TONE: Record<ClaimBadge["tone"], string> = {
  held: "bg-amber-400 text-slate-950",
  mine: "bg-emerald-500 text-white",
  waiting: "bg-sky-500 text-white",
  cart: "bg-fuchsia-500 text-white",
};

/** Franja a media carta (carpeta / cuadrícula): no choca con el precio ni las esquinas. */
export function ClaimRibbon({ badge }: { badge: ClaimBadge }) {
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 truncate px-1 py-1 text-center text-[10px] font-black uppercase leading-none tracking-[0.12em] shadow-md ${TONE[badge.tone]}`}
    >
      {badge.label}
    </div>
  );
}

/** Chip chico (tabla / filas). */
export function ClaimChip({ badge }: { badge: ClaimBadge }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${TONE[badge.tone]}`}>
      {badge.label}
    </span>
  );
}
